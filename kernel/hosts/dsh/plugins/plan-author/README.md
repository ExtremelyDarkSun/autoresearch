<!--
GENERATED-BY: plan-author 移植（agent，主会话指派）
LAST-EDIT: 首次移植版本
PURPOSE: 本目录的兼容接口、依赖、配置模板、离线测试结论与**明确未验证**项
ORIGIN: 上游 plan-author 插件真实源码 + 测试（整目录移植，见 §2 差异清单）
CUMULATIVE-DELTA: 首版。只写证据能支撑的：离线测试通过 ≠ 真实宿主已加载/已可用。
-->

# plugins/plan-author —— 持续方案作者子会话（模型工具 `propose_experiment_plan`）

主会话调一个工具，起一个**独立、只读、无工具**的方案作者子会话：同一 `workflow_id` 续接**同一 childId**，
版本逐轮 `v1、v2…` 递增，返回**完整研究框架正文**（研究问题/假设/对照/变量/样本/指标定义/判定边界/结果分支/
证据需求/研究约束）+ 变化/理由/未决/审阅处置/纠正处置/理解对齐（⛔ 不接受只给路径）。
作者只写研究框架，**不写实现**：代码、工具、argv、命令级顺序由主 agent 决定，但不得绕过既有授权入口。

> 状态：**源码 + 离线测试完成（`tests 73 / pass 72 / fail 0 / skipped 1`，见 §5）**；**真实宿主加载未验**（见 §6）。
> 出厂**关闭**：配置里 `enabled: true` 才会真的注册工具（与上游默认相反，见 §2）。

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
| `testing-fixture.mjs` · `test-define-tool.mjs` | 离线假宿主 / `defineTool` 替身（**测试专用**） |
| `verification/` | 离线测试的常驻输出 |

## 5. 离线测试：**通过**（可干净复现）

```powershell
node --test prompt.test.mjs result.test.mjs index.test.mjs install.test.mjs gen-profile-patch.test.mjs
```

结果：`tests 73 / pass 72 / fail 0 / skipped 1`。跳过的那条是**可选对照**（用本机真实 `@deepseek-ai/dsh-tools`
再跑一轮），默认不跑：设 `PLAN_AUTHOR_REAL_DEFINE_TOOL=1` 且本机能解析到官方包才会执行。
证据：[verification/offline-tests-port.txt](verification/offline-tests-port.txt)。
反例覆盖：未启用不挂工具/不写 `loaded.json`、启用时缺或给相对 `projectRoot` 直接抛错、生成器缺 `pluginPath` 拒。

便携基线（有意约束）：测试**一律注入 `defineTool` 替身与 SDK 替身**，不探测本机 profile、不 import 本机
`@deepseek-ai/dsh-tools`、不联网、不调模型、不碰真实 profile；夹具目录落系统临时目录（`PLAN_AUTHOR_TEST_ROOT` 可改）。

## 6. ⛔ 未验证（不要当成已可用）

- **真实宿主加载未验**：本仓库没有 `@deepseek-ai/dsh-tools`，没有把插件挂进任何真实 profile；`loaded.json` 从没在真机上生成过。
- **真实模型两轮未跑**：Spawn 后的模型行为、`maxTokens` 截断、`stopReason=error` 等只在夹具里模拟。
- **冷恢复 / 压缩后重投影未验**：只有离线用例（热重载按盘面 `childId` 冷恢复同一身份）。
- **native 探针未移植**：`install.mjs --probe` 会因缺文件失败，这是有意保留的明确失败。
- 上游 README 里那些**历史真机验收只对上游旧版成立**，不随本次移植搬运，也不作为本目录的证据。
