<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

# dsh-framework-repair：框架遇阻后的可执行修复闭环

> 预期来源：`AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md` §15.6（2026-12-02 用户裁定）。
> 实现状态（2026-12-02）：**新修复入口已部署，本地命令型故障真实闭环已验证**。独立子会话先搜索复用，证据通过后主 agent 逐字复试原命令，3 项检查通过，案件才记 `recovered`。固定测试与复用模块未改。证据：主会话独立验收（未收录的原项目材料：`../../temp/framework_repair_20261202/live-acceptance.json`）、原始案件副本（未收录的原项目材料：`../../temp/framework_repair_20261202/live-case-final.json`）。
>
> 本机最终验收使用部署配置显式指定的 `danger-full-access`（当前会话已授权）；`workspace-write` 下进程初始化曾失败，原因未诊断，未修改 Windows 文件权限。观察者自动故障派工与工具缺口提示的源码已通过离线测试，生产观察者及工具守卫未升级。尚未验证 finetune 原研究任务或远端训练、评测的恢复。

## 它解决什么

框架遇阻（缺工具 / 框架代码缺陷）时，不再只丢一条「请自己修」的提示，而是：

1. 主 agent 提交**原失败操作 + 错误原文 + 范围**；
2. 插件通过宿主公开子会话 API（`ctx.subagents.startContinuable` / `sendMessage`）派一个**真实独立子会话**：
   先搜仓库代码/工具/文档 → 复用优先 → 缺实现才改 → 真跑测试 → 结构化回传；
3. 插件独立核验证据（磁盘 sha256、真实 `tool/call`+`tool/result`、退出码、`job_output` 结果、
   搜索是否发生在改动之前、测试是否在最后一次改动之后）；
4. 证据齐 ⇒ 状态只到 `ready-for-parent-retry`（**不等于恢复**）；
5. 主 agent 用**原操作**复试，带真实工具结果，调 `retry_result` 才写 `recovered`；复试失败把新证据交回**同一 child**。

## 公开入口（已实现并部署）

宿主服务（`ctx.get('frameworkRepair')`）：

```js
const repair = ctx.get('frameworkRepair', false)
await repair.submit({ parent, wait: false, input: {
  scope: 'goal-observer:session-xxx',            // 必填：修复范围
  capability: 'framework-defect',                // 可选：缺口能力
  original_operation: 'node ... check.mjs',      // 必填：原失败操作（原样；复试按它逐字匹配）
  error_output: 'exit 1 ...',                    // 必填：原错误输出
  continue_at: '从第 3 步继续',                   // 建议：原操作继续位置
  version: 'release sha / 插件版本',              // 可选
  environment: '...',                            // 可选
  reuse_hint: 'install/xxx 里可能已有实现',        // 可选
  problem_key: '显式去重键',                      // 可选；同 key 不同原操作会被拒绝合并
} })
await repair.status({ parent, requestId })
await repair.retryResult({ parent, requestId, outcome: 'succeeded' | 'failed', operation, output, evidence })
await repair.list({ parent, status })
```

模型工具 `framework_repair`（只允许**根会话**调用；子会话 / 工作目录越界一律 `FR_SCOPE`）：

```
action=submit       scope, capability, original_operation, error_output, continue_at, version, environment, reuse_hint, problem_key
action=status       request_id
action=retry_result request_id, outcome, operation, output, evidence[]
```

返回值是 JSON 字符串：`{ok, requestId, status, childId, dedupe, lastIssues, replies[].evidence, original.continueAt, text}`。

## 状态语义（固定，不许改写）

| 状态 | 含义 | 谁能写 |
|---|---|---|
| `dispatched` | 已派工/正在修 | 插件 |
| `ready-for-parent-retry` | 子会话回传通过且证据已核，**等主 agent 复试** | 插件（证据核验后） |
| `blocked` | 未通过 / 证据不足 / 派工失败 | 插件 |
| `retry-failed` | 主 agent 复试仍失败，新证据已交回同一 child | 主 agent |
| `recovered` | 主 agent 用原操作复试成功且带真实工具结果证据 | 只有 `retry_result` |

⛔ 子会话自报「测试通过」永远不会直接产生 `recovered`。
⛔ 同问题（同 `problemKey`）复用同一 child；同 key 不同原操作返回 `FR_PROBLEM_KEY_CONFLICT`，不静默合并。
⛔ 盘面已有 childId 但本实例恢复不了 ⇒ `FR_RESTORE_REQUIRED`，不新建冒充续接；盘面「已派工但没物化身份」⇒ `FR_DISPATCH_IN_FLIGHT`，不自动重派。
⛔ 不改 profile、不动专题（`AutoDL实验/实验分析/topics/`）、不改框架预期文档、不连远端、不开机、不跑训练/评测。

### 工具白名单与真实部署

- `tools.restrict()` 的真实契约是 `agent.ctx.tools.view(agent).restrictableNames`（global + agent plane/preset 继承，
  不含 own layer）；全局 `ctx.tools.schemas()` 在 agent plane 存在时看不到这批工具。
  ⇒ 允许名单在**真实 child 的 `agent/created`** 里求交（共享池的 `resolveAllow(agent)`），再把同一份有效 allow
  交给 `restrict` / `guard` / `system-prompt/assemble` / `llm/stream`。
- **start 阶段不传 `toolFilter`**（仅在 resolveAllow 模式）：真实 SDK `child-agent.ts:218` 中「省略 = 不加 restrict」，
  由 child 自己的 `agent/created` 在首队列之前精确 restrict；⛔ 不用父 `restrictableNames` 给 child 预筛
  （父的 root presets 在 OWN 层，会被误判成 child 缺 read/write/shell）。默认只读池（无 resolveAllow）仍传静态 toolFilter。
- 必需能力实核：`read` + （`write` 或 `edit`）+（`pwsh` 或 `bash`）在真实 child 求 allow 时检查；缺任何一类就抛 `FR_TOOL_UNAVAILABLE`，
  本轮派工记为 `blocked`（不是插件加载失败），并列出有效 allow 与被过滤的名字；⛔ 不伪造（Windows 没有 bash 就不造 bash），
  ⛔ 不在插件 apply（无 scope）阶段宣判缺能力。
- 派工失败（首次/续接/复试后续修）：记录写 `blocked` + `lastIssues`（明确「未完成」）+ `lastError{sessionId,dispose,reason,code}`；
  池给 `dispose:'ok'`（已确认停止）或 `'dropped'`（从未物化）⇒ 清「派工中」标记，下一轮按 childId 收养/restore 继续**同一 child**；
  未确认 ⇒ 保留 childId 交给池墓碑闸门（`FR_RESTORE_REQUIRED`），⛔ 不新建冒充。
- 重载恢复：`restore` 用盘面保存的真实 `route`（本插件不传 agentOptions ⇒ `'{}'`）、`turns`、`historyChars`；
  ⛔ 不传 `route:''`（读码发现：会与真实路由不等被判定换代而换 child）。
- 旧 v1 案件（只有 `lastIssues` 文字、没有 `sessionId/dispose/childId`）保持「历史失败、不可续」：
  ⛔ 不解析旧字符串推断已停止，也不伪造身份迁移；新失败从真实 `error.sessionId/dispose` 起按上面规则保存。

## 证据核验规则（core.mjs）

- **命令只认执行类工具**（`bash`/`pwsh`/`run`…）的 `command` 字段，逐字相等；`read`/`grep` 参数里的同名字符串、`echo node --test …` 都不算。
- **结果必须是真实完成**：`tool/result` 不能 `isError`、不能带 `error` 元数据、不能是取消；
  pwsh 转后台（`[still running... moved to background] job id: N`）必须用 **同一 job id** 的 `job_output` 最终结果，仍未完成/错 job/取消都不算通过。
- **退出码**：能解析到就必须为 0；自报 `exitCode` 也必须为 0。
- **改动**：`changes[].path` 必须真实存在并核到 sha256；声明 `edit/new` 却没有 `write/edit` 调用 ⇒ 不认。
- **顺序**：搜索类调用（`glob`/`grep`/`read`，成功且有结果）必须发生在第一次改动之前；
  测试必须发生在**最后一次** `write/edit` 之后（不能拿旧测试证明最终源码）。
- **后台 job**：初始结果→job id→`job_output(job_id)`→最终退出码，整条链都核；父复试同理。
- **复试**：只认 `ready` 之后（父会话 seq 游标之后）的真实工具结果，且操作与存盘原操作**完全相等**（不做子串匹配）。

## 安装（由主会话执行，插件自己不改 profile）

```js
import { prepare, apply } from '<repo>/install/dsh-framework-repair/install.mjs'
const planned = await prepare({ profileDir: '<LOCAL_USER_ROOT>/.dsh/profiles/desktop' })   // 只读
await apply({ profileDir: '<LOCAL_USER_ROOT>/.dsh/profiles/desktop', apply: true })        // 落 release + 写 profile
```

- `prepare` 只算 release 哈希（池 `install/dsh-goal-observer/continuable.mjs` + `core.mjs` + `index.mjs` 的内容 sha256）、
  目标目录与 patch 片段，不写 profile、不落 release。`patchSnippet` 是**完整实际片段**：
  `profileDir` / `enabled: true` 两行由复用的 `appendEntry` 注入，`configLines` 只带 `projectRoot` / `repairSandboxMode`，
  避免实际 YAML 重复同键（`install.test.mjs` 用极简键名读取核「同键只一次 + 预览等于实际」）。
- `apply` 冻结 release（同哈希目录 + 字节复核），再复用 `install/dsh-plan-author/install.mjs` 的 `appendEntry`
  （改前实际字节归档 + CAS + 安装记录）写 profile；写后核对入口恰好一条。重复安装会被既有事务拒绝。
- 落盘位置：`install/dsh-framework-repair/releases/<sha256>/{index.mjs,core.mjs,continuable.mjs}`。
- 配置项：`projectRoot`（必填，绝对路径）、`profileDir`、`repairSandboxMode`（`workspace-write` 默认；
  要用 `self_repair.apply` 改 profile 必须显式给 `danger-full-access`）、`repairTools`、`timeoutMs`。
- 部署后核验：`loaded.json` 指向新入口、`framework_repair` 工具可调用一次 `action=status`、日志无注册失败。
  这些都只证明「加载了」，不证明原故障恢复。

## 测试（离线，主会话可独立重跑）

```powershell
& '<node>' --test install/dsh-framework-repair/core.test.mjs install/dsh-framework-repair/index.test.mjs `
  install/dsh-framework-repair/integration.test.mjs install/dsh-framework-repair/install.test.mjs
```

- `core.test.mjs`：匹配语义、指纹/冲突、证据核验（含 read 伪装 / echo 伪装 / error 元数据 / 后台 job 正反例 /
  先测后改 / 缺文件 / sha 不符 / continueAt 空）、状态机与复试游标。
- `index.test.mjs`：服务+工具接线、去重、blocked 不虚报、复试证据、复试失败回同一 child、作用域拒绝；
  真实 child 继承工具求交、缺能力时派工拒绝、派工失败→blocked/续同 child、非空 route 恢复、旧 v1 不可续。
- 冷恢复按当轮事件切片：旧轮成功与失败都不能替代本轮；续修提示包含上轮未通过原因，要求本轮核实现状和重跑测试。父复试真实退出码非零时不能写 `recovered`。
- `integration.test.mjs`：**真实续接池** + 假宿主子会话接口的端到端（submit→startContinuable→事件核验→ready→父复试→recovered、
  后台 job、失败分支、池默认只读未被放宽、`'{}'` route 冷恢复不换 child）。
- `install.test.mjs`：prepare 只读、release 冻结、apply 复用既有事务、重复安装拒绝、写出 config 同键只一次且等于预览。

### 夹具与真实 LLM 子会话的区别

`integration.test.mjs` 只模拟**子会话接口与事件流**（`startContinuable`/`sendMessage`/`tool/call`/`tool/result`），
不模拟模型行为：真实子会话会不会先搜、命令写对、文件真落盘、测试真跑，必须由线上真实 child + 磁盘 sha + 事件共同判定。
因此「离线全绿」只说明接线与判定逻辑正确，不说明线上修复能力已验证。

## 自动发现边界（本批）

- 已接线：`goal-observer` 自身故障 → `ctx.get('frameworkRepair').submit({wait:false})` 自动派工（不阻塞本轮，诊断落 `events.jsonl`）；
  `tool_catalog_gap` / `tool_catalog_scaffold` 出口返回 `repair` 字段（服务可用给提交模板，不可用如实说没服务；⛔ 不另建台账）。
- 未接线：其它框架缺陷（如自写脚本报错、宿主 API 变更）需要主 agent 显式调 `framework_repair action=submit`；
  本插件不做全局故障嗅探。
