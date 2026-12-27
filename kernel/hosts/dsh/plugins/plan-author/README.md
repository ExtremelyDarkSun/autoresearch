<!--
GENERATED-BY: plan-author 移植（agent，主会话指派）
LAST-EDIT: 2026-12-25 DSH 维护子会话。此前：首次移植版本
PURPOSE: 本目录的兼容接口、依赖、配置模板、离线测试结论与**明确未验证**项
ORIGIN: 上游 plan-author 插件真实源码 + 测试（整目录移植，见 §2 差异清单）
CUMULATIVE-DELTA: 2026-12-25 说明原作者局部改正的范围、预算、记录和失败行为。此前：首版。只写证据能支撑的：离线测试通过 ≠ 真实宿主已加载/已可用。
-->

# plugins/plan-author —— 持续方案作者子会话（模型工具 `propose_experiment_plan`）

主会话调一个工具，起一个**独立、只读、无工具**的方案作者子会话：同一 `workflow_id` 续接**同一 childId**，
版本逐轮 `v1、v2…` 递增，返回**完整研究框架正文**（研究问题/假设/对照/变量/样本/指标定义/判定边界/结果分支/
证据需求/研究约束）+ 变化/理由/未决/审阅处置/纠正处置/理解对齐（⛔ 不接受只给路径）。
作者只写研究框架，**不写实现**：代码、工具、argv、命令级顺序由主 agent 决定，但不得绕过既有授权入口。

> 状态：**源码 + 离线测试完成（`tests 86 / pass 85 / fail 0 / skipped 1`，见 §5）**；**真实宿主加载未验**（见 §6）。
> 出厂**关闭**：配置里 `enabled: true` 才会真的注册工具（与上游默认相反，见 §2）。
> 另有专门的多 agent 架构验收套件（`multi-agent.test.mjs`，13 例，见 §5.1）：证明「独立身份 / 同 workflow 原生续接 /
> 换 workflow 与换父会话不串 / 版本基线拒 / 子会话无工具 / 故障不伪造」，A13 另在真实 Cordis + 真实官方包下只做加载验收，
> ⛔ 仍不代表真实宿主 agent-loop 已跑过。

## 1. 兼容接口

| 项 | 值 |
|---|---|
| 导出 | `name = 'plan-author'` · `inject = ['agents', 'subagents']` · `apply(ctx, config, dependencies)` |
| 工具名 | `propose_experiment_plan`（唯一；子会话工具表为空数组） |
| 子会话 | 原生 `startContinuable`（provider `spawn`、`inheritsParentContext=false`）/ `sendMessage` 续接 / `interrupt`+`drain` 停止 |
| 同路续接键 | `[父会话 id, 'plan', workflow_id]` |

`config` 字段（全部可选）：

| 键 | 类型 | 说明 |
|---|---|---|
| `enabled` | boolean | **必须显式为 `true`** 才注册工具；缺省/`false` 直接返回 |
| `profileDir` | 绝对路径 | 解析 `@deepseek-ai/dsh-tools` 的根；缺省按 `profileContext.patchPath` 目录 → `DSH_PROFILE_DIR` 顺序 |
| `projectRoot` | 绝对路径 | **启用时必填**：缺/相对/不存在都直接抛错（⛔ 不退化到「对所有根会话放开」+ 诊断写宿主 cwd） |
| `diagnosticsDir` | 绝对路径 | 诊断目录（默认 `<projectRoot>/temp/plan_author`：`events.jsonl` + `loaded.json`） |
| `stateDir` | 绝对路径 | 工作流状态目录（默认 `<profile>/.plugin-manager/state/plan-author/<项目根哈希>/workflows`） |
| `timeoutMs` | 正整数 | 单轮超时，默认 `900000` |
| `maxTurnsPerWorkflow` | 正整数 | 单工作流轮数软上限，默认 `200`（超限报错要求显式开新线，⛔ 不换身份） |
| `maxWorkflowsPerSession` | 正整数 | 单父会话最多保留的设计身份，默认 `8` |
| `minPlanChars` | 正整数 | 正文最小长度（默认 400） |
| `maxPromptChars` | 正整数 | 单轮输入上限（默认 180000） |
| `agentOptions` | `{provider, model}` | 方案作者模型路由；两者必须同时给 |

`dependencies`（测试注入，生产不用）：`defineTool` · `continuationSdk`。

**输入**：顶层硬白名单 `design` / `facts` / `outcomes` / `review_feedback`，多键拒（`PLAN_INPUT_EXTRA_KEY`）；
`transcript|history|messages|…` 单独报 `PLAN_INPUT_FORBIDDEN_KEY`。事实必须带 `claim_kind`（fact/inference/unknown）
与 `source`，可 `corrects` / `retracts`；审阅必须带原文与 `id`，声明 `about_version` 时必须等于本轮 `baseline_version`。

**输出**：`version` · `plan` · `changes[]` · `rationale` · `open_questions[]` · `review_handling[]`
（`accepted|rejected|partial|deferred_to_main`） · `corrections[]` · `interpretation_check{}`（八键齐全才算交付）。

**原作者局部改正**：插件不自动重写方案。若 JSON 语法失败，仅识别顶层 `rationale` 与下一键 `open_questions` 之间用逗号错分的 2 至 16 段非空字符串。插件排除重复键并预验完整候选。只有原作者逐字返回绑定失败原稿 SHA-256、轮次和段数的 `join_rationale_lf` 操作，插件才按原顺序用换行连接各段，再完整校验。主会话不能提交操作或替换文本。

每次设计最多追加一次原作者确认。它占用原轮次预算，共用原截止时间，不单独计版。成功结果的 `syntax_repair` 和版本历史的 `syntaxRepair` 记录该操作。其他语法错误、拒绝或错误回执不生成版本。取消、超时、身份或路由异常仍按原失败流程处理。

**稳定错误码**：`PLAN_INPUT_*`（参数）· `PLAN_RESULT_*`（输出不合契约）· `PLAN_AUTHOR_BUSY`（单飞）·
`PLAN_AUTHOR_BASELINE_REQUIRED|MISMATCH`（版本）· `PLAN_RESTORE_REQUIRED`（身份恢复不了）·
`PLAN_AUTHOR_IDENTITY_CONFLICT`（迁移冲突）· `PLAN_AUTHOR_UNCONFIRMED_STOP`（停止未确认，**不支持自动解除**）·
`PLAN_AUTHOR_STATE_WRITE_FAILED`（落盘失败不当成功，正文附在错误里）。

## 2. 依赖与移植差异（只这几类）

- **续接池**：`continuable.mjs` 是**绑定依赖**，整文件随本插件交付（本仓库没有别的插件提供同一实现）。
  代码行未改，只脱敏注释里的会话 id / 本机路径 / 内部归档引用；上游那两个「借别的插件目录」的候选已收窄为只认同目录。
- **默认关闭**：上游 `enabled !== false` 就挂工具；这里反过来，只有 `enabled === true` 才挂（未验证的宿主接口不乐观启用）。
- **`projectRoot` fail closed**：启用时必填且必须是**存在**的绝对路径，否则直接抛错。上游缺省时 `undefined`
  会让「只给本项目注册」那层过滤整个失效（对所有根会话放开），诊断也会落到宿主 cwd。
- **`profileDir` 缺失**：明确报错（上游会把 `undefined` 拼进路径变成 TypeError）。
- **诊断目录**：挂载时一并 `mkdir`（默认就在 `<projectRoot>/temp/plan_author`，而状态在持久 profile 里）；
  不建它，末尾写 `loaded.json` 的 ENOENT 会把整个插件挂载打掉。
- 安装器（`install.mjs`）：release 哈希改为取**同目录** pool 字节；记录目录改 `PLAN_AUTHOR_OUT` 或系统临时目录；
  追加条目写 `enabled: false`；`--probe` 需要的 native 探针**未移植**，找不到文件会直接失败（不忽略、不假装成功）。
- **失败回传多一句判据（r95）**：失败时按宿主证据给 `identityMaterialized`（`agent/created` 记下的 childId
  或池里已挂上 child 对象才算物化）。没物化就明说「本轮不产生可续接身份，也不代表『停止未确认』；盘面原有身份
  原样保留、不被这次失败改写」，⛔ 不把宿主拒绝受理的那次说成已建立身份，也不留一份看起来能续接的盘面。
- **验收夹具按宿主契约收紧（r95，只在测试里）**：`testing-fixture.mjs` 现在会拒三件「看起来像续接」的事 ——
  陌生 `childId` 不冷恢复（宿主不会为不存在的会话凭空造一个）、跨父会话续接按 child 持久 header 的 `parentSession` 拒、
  同一 `childId` 重复 `startContinuable` 拒（且 `provider` 必须是 `spawn`）；并补上 `sessions` 注册表
  （`ctx.get('sessions')`），让「两份注册表都查不到 = 可证已停」这条宿主判据可被验证。⛔ 不改插件运行期语义。

## 3. 配置模板（⛔ 本目录不写 profile；由 `gen-profile-patch.mjs` 生成、人工复核后装载）

```yaml
- insert:
    - id: plan-author
      name: '<abs>/kernel/hosts/dsh/plugins/plan-author/index.mjs'
      config:
        enabled: false            # 复核后要启用才改成 true
        projectRoot: '<workspace>'
        profileDir: '<abs profile dir>'
        stateDir: '<abs profile dir>/.plugin-manager/state/plan-author'
        diagnosticsDir: '<workspace>/temp/plan_author'
        timeoutMs: 900000
        agentOptions: { provider: '<provider>', model: '<model>' }
```

生成器契约由 `gen-profile-patch.test.mjs` 覆盖（缺 `pluginPath` 拒、默认 `enabled:false`、目录自动补 `index.mjs`、
`enabled` 非布尔拒、`agentOptions` 必须成对、数值参数必须正整数、三个目录参数必须绝对路径）。

## 4. 文件

| 文件 | 内容 |
|---|---|
| `index.mjs` | 插件入口、工具定义、身份/版本/持久状态、系统提示投影、`loaded.json` |
| `prompt.mjs` · `result.mjs` | 输入校验与单轮提示词 / 输出解析与校验（纯函数，无 I/O） |
| `continuable.mjs` | 续接池实现（绑定依赖，见 §2） |
| `install.mjs` | 安装器：预览 / `--apply` / `--upgrade`（CAS + 回读核验） / `--rollback` |
| `cordis.patch.yml` | Loader 补丁**模板**：出厂 `enabled: false`，`name` 与各路径是占位符，不含实例值 |
| `testing-fixture.mjs` · `test-define-tool.mjs` | 离线假宿主（按原生 continuable 契约建模，见 §2）/ `defineTool` 替身（**测试专用**） |
| `multi-agent.test.mjs` | 多 agent 架构验收套件（A1–A13，见 §5.1；**测试专用**） |
| `verification/` | 离线测试的常驻输出 |

## 5. 离线测试：**通过**（可干净复现）

```powershell
node --test prompt.test.mjs result.test.mjs index.test.mjs multi-agent.test.mjs install.test.mjs gen-profile-patch.test.mjs
```

结果：`tests 86 / pass 85 / fail 0 / skipped 1`。跳过的那条是**可选对照**（用本机真实 `@deepseek-ai/dsh-tools`
再跑一轮），默认不跑：设 `PLAN_AUTHOR_REAL_DEFINE_TOOL=1` 且本机能解析到官方包才会执行。
（`multi-agent.test.mjs` 里的 A13 也会在同一台机器上跑真实 Cordis + 真实官方包的加载；解析不到就跳过并说明原因。）
证据：[verification/full-suite-after-r95.txt](verification/full-suite-after-r95.txt)（改后全量）·
[verification/offline-tests-port.txt](verification/offline-tests-port.txt)（r95 改前基线 73/72/1）。
反例覆盖：未启用不挂工具/不写 `loaded.json`、启用时缺或给相对 `projectRoot` 直接抛错、生成器缺 `pluginPath` 拒。

便携基线（有意约束）：`prompt/result/index/install/gen-profile-patch` 这五套与 A1–A12 **一律注入 `defineTool` 替身与
SDK 替身**，不探测本机 profile、不 import 本机 `@deepseek-ai/dsh-tools`、不联网、不调模型、不碰真实 profile；
夹具目录落系统临时目录（`PLAN_AUTHOR_TEST_ROOT` 可改）。**唯一例外是 A13**：它显式用本机真实 Cordis 与官方包做
加载验收（只读解析、只往临时目录写、不派工不调模型），解析不到就跳过。

## 5.1 多 agent 架构验收（`multi-agent.test.mjs`，13 例）

走**真实生产入口**（`apply()` + `propose_experiment_plan.execute`）+ 按原生 continuable 宿主契约建模的隔离假宿主；
最后一条（A13）另外用**真实 Cordis Context + 真实官方包**只做加载验收。⛔ 判据不是「有没有调 spawn 函数」，
而是**宿主侧到底发生了什么**：

| # | 证什么 | 看什么证据 |
|---|---|---|
| A1 | 宿主真的建出一个**独立**子会话 | `startContinuable` 的 `provider=spawn`；child 的 `parentSession` 是本父会话、`origin=subagent`、`delegationDepth=1`、`isSeeded=false`；父会话事件不在子会话里 |
| A2 | 同 workflow 第二轮**只 sendMessage 到同一 childId** | `startSpecs` 仍只有 1 条；`sendCalls=[{id: 同一 child}]`；child 自己的事件日志增长到 2 个 `user/message` + 2 个 `turn/end`；`children.size=1` |
| A3 | 换 workflow 不串 | 两个 childId、各自事件互不追加、版本各自 `v1`；回到 A 才涨到 `v2` |
| A4 | 换父会话不串 | 同一 `workflow_id` 在两个父会话里是两个 childId、两条 v1 线，各续各的 |
| A5 | 版本/基线不对就拒 | 缺基线 / 基线指错 / 模型仍回 v1 都拒；`startSpecs` 与 `sendCalls` **零增长** |
| A6 | 子会话确实**没有工具** | 宿主 `restrict({allow:[]})`、`guard` 拒 read/write/shell、模型请求的工具表为空 |
| A7 | 宿主拒绝 start 不伪造 | 不落 childId、不产出正文、`identityMaterialized=false`；同一 workflow 仍可**重建**（拿到的是新 childId） |
| A8 | 盘面有 id 但宿主没这会话 | 报错不假装续接；宿主**不会**凭空造 child；盘面身份不被改写、不产新版本 |
| A9 | 缺原生续接能力明报 | 四个接口各缺一个都直接抛错、不挂工具、不写 `loaded.json`（⛔ 不退回无状态模型调用） |
| A10 | 反例：只存 id 不能冒充 | 陌生 childId 拒、跨父会话拒、同 childId 重复 start 拒、`provider=fork` 拒 |
| A11 | 故障不伪造完整产物 | `stopReason=error` / 空输出 / 输出违契约都抛错；盘面没有 `version`、没有 `plan_text` |
| A12 | 查不到 ≠ 已停 | 宿主不提供 `sessions` 注册表时只能算不可判 ⇒ 保守拒绝重建，也不写「看起来可续接」的身份 |
| A13 | **真实 Cordis + 真实官方包**加载 | `ctx.plugin()` 按 `inject` 声明加载成功、工具与两个系统提示 section 真的挂上、真实 `defineTool` 归一出的顶层参数键**恰好**是 design/facts/outcomes/review_feedback、`loaded.json` 里 `identityRestore=park-restore`、`stateDir` 落在临时目录；全程 0 次派工 |

⚠️ A13 依赖本机 profile 能解析到 `@deepseek-ai/{cordis,dsh-tools,dsh-subagent,dsh-agent,dsh-sandbox-policy,dsh-scope}`；
解析不到时它**明确跳过**（不是通过）。本机实测：13/13 通过。
证据：[verification/multi-agent-results.txt](verification/multi-agent-results.txt)。

## 6. ⛔ 未验证（不要当成已可用）

- **真实宿主加载未验**：本仓库不随附 `@deepseek-ai/dsh-tools`，也**没有把插件挂进任何真实 profile**。
  A13 只在临时目录里用「本机 profile 解析到的官方包 + 真实 Cordis Context」做了加载验收，`loaded.json` 只在那个
  临时目录生成过；**真实 profile 里的生产项、真实工具调用与真实 agent-loop 一次都没跑过**。
- **真实模型两轮未跑**：Spawn 后的模型行为、`maxTokens` 截断、`stopReason=error` 等只在夹具里模拟。
- **冷恢复 / 压缩后重投影未验**：只有离线用例（热重载按盘面 `childId` 冷恢复同一身份）。
- **native 探针未移植**：`install.mjs --probe` 会因缺文件失败，这是有意保留的明确失败。
- **真实 Cordis 生命周期未验**：A1–A12 用的是按宿主契约建模的假宿主。真实 `ctx.subagents` 的
  `startContinuable`/`sendMessage`/`drainContinuableChildren` 拒绝形状、真实 `sessions` 注册表、真实
  `agent/created` 时序都**没有在真机上跑过**；假宿主证明的是「插件按契约用了原生接口」，不是「宿主已按契约答复」。
- **并发未验也未实现**：同一父会话里方案作者是**单飞**（`PLAN_AUTHOR_BUSY`），不同 `workflow_id` 也要排队；
  没有「多 API 并发」的验收，也没有跨 workflow 并行的实现。⛔ 不要据本目录说多 agent 并行已搭好。
- 上游 README 里那些**历史真机验收只对上游旧版成立**，不随本次移植搬运，也不作为本目录的证据。
