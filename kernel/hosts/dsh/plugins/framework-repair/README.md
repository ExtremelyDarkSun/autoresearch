<!--
GENERATED-BY: 便携移植（DSH agent，2026-12-03）：从既有插件工程搬入的 framework-repair Host 插件
LAST-EDIT: 2026-12-11（r176）`cli.test.mjs` 由 1 字节空文件改为 9 项真实 CLI 正反测试并实跑；
  撤掉未经证实的「CLI 13 条单独重跑通过」，注明空文件不作为通过证据（历史 13 条在所查仓库历史/源码未找到）。
PURPOSE: 说明本插件的契约、安装入口、必需宿主服务、默认关闭与未验证边界
ORIGIN: kernel/contracts/research_core.md §5（修复闭环七步）；kernel/contracts/framework_expectations.md；
  现行加载配置生成器 kernel/hosts/dsh/tools/gen-profile-patch.mjs 的 framework-repair 分支
CUMULATIVE-DELTA: 首版。相对来源实现（0.2.0）只做四处改造：提示词参数化、默认关闭、能力分层、依赖收窄；
  判定语义、状态名与错误码一字未改。真实宿主加载与真实模型子会话**均未验证**（见第 9 节）。
  r176：`cli.test.mjs` 从 1 字节空文件改为 9 项真实 CLI 断言（默认值/拒绝/退出码），并撤掉「13 条已跑」的不可核说法。
-->

# framework-repair —— 框架遇阻后的可执行修复闭环

> 一句话：框架遇阻（缺工具 / 框架代码缺陷）时，主负责人不再只收到一句「请自己修」，
> 而是派一个**真实独立子会话**先搜现有实现、优先复用、缺实现才补、真跑测试并结构化回传；
> 插件独立核验证据后状态只到「等待主负责人复试」；主负责人用**原操作**复试成功才记为恢复。

**当前交付状态**：源码 + 离线测试（core 34 / plugin 15 / integration 10 已测；生成器接口 CLI 测试**本轮补齐 9 项并实跑**
—— 9 pass / 0 fail / 0 skip）。此前 `cli.test.mjs` 是**空文件**，空文件**不作为通过证据**，也不代表历史上跑过 13 条；
**默认关闭**，**未在任何真实宿主上加载**，**未跑过真实模型子会话**。⛔ 不要把离线测试当成生产恢复的证明（见第 9 节）。

## 1. 它解决什么

对应[研究核心契约 §5 修复闭环](<../../../../contracts/research_core.md>) 的七步：

| 契约步骤 | 本插件的实现落点 |
|---|---|
| ① 主负责人保存原失败操作、错误、版本、继续位置 | `framework_repair action=submit`（`original_operation` 逐字保存） |
| ② 修复者先搜现有代码/工具/文档 | 提示词第一步强制「先搜」，核验要求搜索事件发生在第一次改动之前 |
| ③ 优先复用，再补缺失 | 回传 `changes[].kind` 支持 `adopt`（复用）与 `edit/new`（新改） |
| ④ 跑针对性测试并保留输出 | 只认真实 `tool/call` + 配对 `tool/result` 的退出码，⛔ 不认自报 |
| ⑤ 通过后只到「等待主负责人复试」 | 状态 `ready-for-parent-retry`（⛔ 不是 recovered） |
| ⑥ 主负责人重做原操作、核实际输出 | `framework_repair action=retry_result`，按**逐字相等**匹配原操作 |
| ⑦ 复试失败交回同一工作流 | 新证据经 `sendMessage` 回到**同一 child**（不换人） |

## 2. 状态语义（固定，不许改写）

| 状态 | 含义 | 谁能写 |
|---|---|---|
| `dispatched` | 已派工 / 正在修 | 插件 |
| `ready-for-parent-retry` | 子会话回传已通过且证据已核，**等主负责人复试** | 插件（证据核验后） |
| `blocked` | 未通过 / 证据不足 / 派工失败 | 插件 |
| `retry-failed` | 主负责人复试仍失败，新证据已交回同一 child | 主负责人 |
| `recovered` | 主负责人用原操作复试成功且带真实工具结果证据 | 只有 `retry_result` |

⛔ 子会话自报「测试通过」永远不会直接产生 `recovered`。
⛔ 同问题（同 `problemKey`）复用同一 child；同 key 不同原操作返回 `FR_PROBLEM_KEY_CONFLICT`，不静默合并。
⛔ 盘面已有 `childId` 但本实例恢复不了 ⇒ `FR_RESTORE_REQUIRED`，不新建冒充续接；盘面「已派工但没物化身份」⇒
`FR_DISPATCH_IN_FLIGHT`，不自动重派。

## 3. 主入口契约

```js
export const name = 'framework-repair'
export const inject = ['agents', 'subagents', 'tools']   // 必需宿主服务
export async function apply(ctx, config = {}, dependencies = {})
```

服务面：`ctx.provide('frameworkRepair', api)`，`api` 含 `submit` / `status` / `retryResult` / `list` / `version` / `TOOL`。
模型工具：`framework_repair`（`action` = `submit` / `status` / `retry_result`），只允许**根会话**调用。

| config 键 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `enabled` | 想启用时必填 | 关闭 | **只认布尔 `true`**；省略 / `false` / `"true"` 都不注册服务与工具 |
| `projectRoot` | 是（启用时） | — | 绝对路径。工具只在这个根内可用，越界 `FR_SCOPE` |
| `extraEvidenceRoots` | 否 | `[]` | 额外允许的文件证据根（绝对路径数组，如 DSH 源码根与安装资源根）。用于维修子会话修改 DSH 核心/安装包后仍能核验 `changes` / `sources`；不放过根外路径 |
| `profileDir` | 否 | 由 `profileContext.patchPath` → `DSH_PROFILE_DIR` 推导 | 解析 `@deepseek-ai/dsh-tools` 与续接 SDK 用 |
| `stateDir` | 否 | `<profileDir>/.plugin-manager/state/framework-repair/<项目根哈希>` | 案件 JSON 与 `events.jsonl` |
| `repairSandboxMode` | 否 | `workspace-write` | 只接受该值或 `danger-full-access`（后者必须部署方另行核定） |
| `repairTools` | 否 | 见 `REPAIR_TOOLS` | 请求面白名单；实际 allow 由真实 child 求交决定 |
| `timeoutMs` | 否 | `900000` | 单轮派工与工具超时（正整数毫秒） |
| `searchHints` | 否 | `core.mjs` 的 `DEFAULT_SEARCH_HINTS` | 逐行替换修复提示里的「先搜」清单 |
| `policyText` | 否 | `DEFAULT_POLICY_LINE` | 逐行替换修复提示里的禁止清单 |

## 4. 安装入口（由部署方执行，本插件自己不装自己）

本插件**不提供安装器**、⛔ 不改 profile、⛔ 不重启宿主。安装是部署方的动作，入口有两个：

1. **推荐：用现行生成器产出片段**（只生成，供人复核）

   ```powershell
   $node = (Get-Command node).Source
   node kernel\hosts\dsh\tools\gen-profile-patch.mjs --deployment dep.json --out patch.yml --only framework-repair
   ```

   `dep.json` 形如：

   ```json
   {
     "workspace": "<项目根绝对路径>",
     "plugins": {
       "framework-repair": {
         "pluginPath": "<本插件目录绝对路径，或到 index.mjs 的绝对路径>",
         "enabled": false,
         "stateDir": "<可选的绝对路径>",
         "timeoutMs": 900000
       }
     }
   }
   ```

   生成器会：目录 → 拼 `<目录>/index.mjs`；`.mjs` 文件 → 原样；相对路径 / `enabled` 非布尔 / `timeoutMs` 非正整数
   → 退出码 1；`repairSandboxMode` 只出 `workspace-write`，要扩权直接判不合法（⛔ 生成器不悄悄扩权）；
   `--out` 指向 profile 形态路径 → 退出码 2 未执行。这条接口有回归测试（[cli.test.mjs](cli.test.mjs)）。

2. **手工片段**：[cordis.patch.yml](cordis.patch.yml) 是同一形状的模板（出厂 `enabled: false`，`name` 与
   `projectRoot` 是占位符，必须换成部署机真实绝对路径）。⛔ 不覆盖任何出货行。

装上之后仍然是**关闭**的：必须显式把 `enabled` 改成布尔 `true` 才会注册服务与工具。
装载与三层验收（配置已写 / 宿主已加载 / 目标会话已用）的通用口径不在本文件复述，见部署侧文档。

## 5. 必需宿主服务与可选能力

**必需宿主服务**（`inject`）：`agents`（注册表 / 根会话判定）、`subagents`（`startContinuable` / `sendMessage` /
`interrupt` / `drainContinuableChildren`）、`tools`（注册 `framework_repair`、按 scope 求 `restrictableNames`）。
可选：`profileContext.patchPath`（用于推导 profile 目录）。

**修复子会话的工具能力分两层**（`index.mjs` 的 `REQUIRED_CAPABILITIES` / `OPTIONAL_CAPABILITIES`）：

| 层 | 工具 | 缺失后果 |
|---|---|---|
| 必备 | `read` +（`write` 或 `edit`）+（`pwsh` 或 `bash`） | 派工时报 `FR_TOOL_UNAVAILABLE`，本轮记 `blocked`（⛔ 不伪造不存在的工具名，也不降级成不能读/改/测的子会话） |
| 可选 | `glob`、`grep`、`job_output`、`job_kill`、`self_repair`、`tool_catalog_gap`、`tool_catalog_scaffold` | 只从 allow 里过滤掉，**不阻断派工** |

**`self_repair` 是可选能力，且缺服务必须 fail closed**：本部署若没有该服务，或被当前文件策略拒绝，
修复子会话按提示词要求**如实记录并保持 blocked**；⛔ 不得改用「直接改 profile / 绕过 CAS 与回滚 / 伪造已修复」
来绕开它。本插件本身也从不调用 `self_repair` 写 controller 源码或改 profile —— 那是子会话在授权范围内的动作。

**续接池**：`continuable.mjs` 是随源码搬入的**真实池**（不是简化桩），提供 `createContinuationPool` 与
`loadContinuationSdk`。默认 `sandboxMode='read-only'`、`requireReadOnly=true`；只有本插件的修复 child 池显式传
`workspace-write` / `requireReadOnly:false`，其它池的默认只读不变。

## 6. scope 与 policy（本插件的硬边界）

- **只允许根会话**调用 `framework_repair`：`header.origin === 'subagent'` 或 `delegationDepth > 0` ⇒ `FR_SCOPE`。
- **工作目录必须在 `projectRoot` 内**，否则 `FR_SCOPE`；案件里的文件证据解析到 `projectRoot`，并接受显式配置的 `frameworkRoot` / `extraEvidenceRoots` 内的绝对路径；逃出所有允许根或非文件一律不认。
- `parent` 必须是本进程注册表里的**精确活 agent**，不接受 id 字符串冒充。
- ⛔ 不改 profile、不动专题与研究文档、不改框架契约、不连远端、不开机、不跑训练/评测、不提交代码。
- ⛔ 不自动重试、不自动 verify、不自动扩大权限或费用：派工失败/超时只记 `blocked` 与新证据，等主负责人决定。
- 修复回传 `restartRequired: true` 且 ready 后，插件调用注入的 `notifyHost(parent, text)` 通知观察者（workspace-host 接观察者的 `notifyText`，通过既有飞书通道发送单向文本），结果写入 `restartRequired` / `restartNotice`；插件仍不重启宿主，由用户重启后用原操作复试。
- 状态文件与 `events.jsonl` 落在 `stateDir`（默认在 profile 的 `.plugin-manager` 下），**不进仓库**。

## 7. 证据核验口径（core.mjs）

- **命令只认执行类工具**（`bash`/`pwsh`/`run`…）的 `command` 字段，逐字相等；`read`/`grep` 参数里的同名字符串、
  `echo node --test …` 都不算。
- **结果必须是真实完成**：`tool/result` 不能 `isError`、不能带 `error` 元数据、不能是取消；
  pwsh 转后台（`[still running... moved to background] job id: N`）必须用**同一 job id** 的 `job_output` 最终结果。
- **退出码**：能解析到就必须为 0；自报 `exitCode` 也必须为 0。
- **改动**：`changes[].path` 必须真实存在并核到 sha256；声明 `edit/new` 却没有 `write/edit` 调用 ⇒ 不认。
- **顺序**：搜索类调用（`glob`/`grep`/`read`，成功且有结果）必须发生在第一次改动之前；
  测试必须发生在**最后一次** `write/edit` 之后（不能拿旧测试证明最终源码）。
- **复试**：只认 `ready` 之后（父会话 seq 游标之后）的真实工具结果，且操作与存盘原操作**完全相等**（不做子串匹配），
  退出码可解析且非 0（含 `0xC0000142` / `3221225794`）一律不算恢复。

## 8. 来源与字节

- 来源实现：同一套 `framework-repair` 0.2.0（内核 `core.mjs` + 宿主接线 `index.mjs` + 真实续接池 + 离线测试）。
- 本目录 `continuable.mjs` 是**逐字节搬入**的续接池，仅重写文件头（移除来源工程的会话身份、机器路径、发布编号）
  与一处行内注释；逻辑未改。搬入后 `sha256 = DAF45C03F65DBE6945279FBAA178D8D9347F582A18C18F1CFA1BDBF982A247B8`
  （来源文件改写前为 `1E5637502E1C71B320117A77B22F1FF64EAA0BF810B8F35720E85B8BEDB7576B`，差异仅文件头与那行注释）。
- 相对来源实现，本移植版只改四处（逐条写在 `core.mjs` / `index.mjs` 的文件头）：
  ① 修复提示词参数化（`searchHints` / `policyText`），去掉写死的具体研究工程目录；
  ② 默认关闭（必须显式 `enabled: true`）；
  ③ 能力分层显式化（必备 / 可选，`self_repair` 明确为可选且 fail closed）；
  ④ 续接池候选收窄为同目录 `./continuable.mjs`。
  判定语义、状态名、错误码与测试断言一字未改，未删断言、未放宽门槛。
- 未搬入：来源工程的安装器（会写 profile）、机器特定验收物与私有配置。⛔ 本移植版不含真实会话身份、
  私有路径、频道 ID 或密钥；测试夹具全部用合成中性身份。

## 9. 测试与未验证边界

离线测试（不需要宿主、不联网、不花 token；在仓库根执行）：

```powershell
$node = (Get-Command node).Source
node --test kernel/hosts/dsh/plugins/framework-repair/core.test.mjs `
  kernel/hosts/dsh/plugins/framework-repair/plugin.test.mjs `
  kernel/hosts/dsh/plugins/framework-repair/integration.test.mjs `
  kernel/hosts/dsh/plugins/framework-repair/cli.test.mjs `
  kernel/hosts/dsh/plugins/framework-repair/parity.test.mjs
```

| 文件 | 覆盖 |
|---|---|
| [core.test.mjs](core.test.mjs) | 匹配语义、指纹/冲突、证据核验（read 伪装 / echo 伪装 / error 元数据 / 后台 job 正反例 / 先测后改 / 缺文件 / sha 不符）、状态机与复试游标、提示词参数化与 `self_repair` 可选口径 |
| [plugin.test.mjs](plugin.test.mjs) | 默认关闭（三种非 true 都不注册）、服务+工具接线、去重、blocked 不虚报、复试证据、复试失败回同一 child、作用域拒绝、真实 child 工具求交、缺必备工具 vs 缺可选能力、派工失败续同一 child、非空 route 恢复、旧版案不可续 |
| [integration.test.mjs](integration.test.mjs) | **真实续接池** + 假宿主子会话接口的端到端：submit→`startContinuable`→事件核验→ready→父复试→recovered、后台 job、失败分支、冷恢复事件切片、`'{}'` route 不换 child、池默认只读未被放宽 |
| [cli.test.mjs](cli.test.mjs) | 与现行 `gen-profile-patch.mjs` 的接口：绝对路径/目录与 `.mjs` 两种 `pluginPath`、默认 `enabled: false`、拒绝相对路径与扩权模式、拒绝写 profile 形态路径 |
| [parity.test.mjs](parity.test.mjs) | 本地已验收修复的移植回归：`installRepairProjection`、`FR_ARTIFACT_CHANGED` / `FR_NO_READY_CURSOR`、严格原 child 续派、ready 父事件游标核验、父会话归属，以及零取消统计/自报 blocked 原因保留 |

**这些只证明接线与判定逻辑正确，不证明生产可用。** 未验证：

- **未在真实 DSH 宿主加载过**：`ctx.tools.view(...).restrictableNames` 与 `@deepseek-ai/dsh-tools` 的解析都在
  真实宿主里才生效；本目录只做过离线夹具。
- **未跑过真实模型子会话**：真实子会话会不会先搜、命令写对、文件真落盘、测试真跑，必须由线上真实 child +
  磁盘 sha + 事件共同判定。夹具只模拟子会话接口与事件流。
- **未验证** `self_repair` 缺服务时的真实 fail closed 行为（只验证了 allow 会把它过滤掉、提示词要求不绕开）。
- **未验证**宿主升级后的续接池语义（`startContinuable` / `sendMessage` / 墓碑机制变化）。
- 生成器产出的片段**未实际写入任何 profile**，也未重启宿主；「生成成功 ≠ 已加载」。

## 10. 文件

| 文件 | 用途 |
|---|---|
| [index.mjs](index.mjs) | 宿主接线：默认关闭、服务与工具注册、派工/去重/复试、能力分层、诊断落盘。 |
| [core.mjs](core.mjs) | 纯函数内核：指纹、提示词、回传解析、证据核验、状态机；不依赖宿主。 |
| [continuable.mjs](continuable.mjs) | 真实续接池（搬入，见第 8 节字节）；默认只读，只有修复 child 显式放宽。 |
| [core.test.mjs](core.test.mjs) · [plugin.test.mjs](plugin.test.mjs) · [integration.test.mjs](integration.test.mjs) · [cli.test.mjs](cli.test.mjs) | 离线回归（见第 9 节）。 |
| [cordis.patch.yml](cordis.patch.yml) | 补丁模板（出厂关闭，占位符需部署方填）。 |
| [package.json](package.json) | 包元数据（`dsh.bundle.patch` 指向模板）。 |

运行环境：**Node >= 20.3**（续接池用 `AbortSignal.any`；20.0–20.2 会直接不可用，不是 fallback）。
