<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: plan-author-export (DSH agent, 2026-11-28)
LAST-EDIT: 实现子会话（父 session-<UUID>，2026-11-28 16:25 +08:00）。
          按用户 2026-11-28 裁定「方案只负责研究框架，具体实现交主 agent 用任意工具」改分工：
          新增 §1.1 职责分工（研究框架 vs 工程实现、每轮边界、审阅分工含 deferred_to_main、研究对象例外、防退化例外）；
          §4/§5 的交付口径与判据写法同步；§8 记录 `--upgrade` 安全升级（HMR 已重挂、未重启宿主）；
          §9 测试数改为 59 并链常驻 UTF-8 证据；§10/§11 如实写「历史真机验收只对旧 release 成立」。
PURPOSE: install/dsh-plan-author 的工具契约、部署与验收边界说明（唯一文档层，不另建报告）。
ORIGIN: AutoDL实验/框架/PLAN_AUTHORING.md + 用户 2026-11-28 要求（含「方案只负责研究框架」裁定）+ 本机解析到的 DSH 宿主接口。
CUMULATIVE-DELTA: 本版收窄作者职责为研究框架、明确实现由主 agent 决定（但不得绕过受控入口）；
                 历史真机验收只对旧 release 成立，本轮只做离线回归与 loaded 记录，不借旧结论声称新规则已过模型实测。
-->

# install/dsh-plan-author —— 持续方案作者子会话（模型工具 `propose_experiment_plan`）

> 状态（2026-11-28）：**代码 + 离线回归完成（59/59），已用 `--upgrade` 安全升级并被执行中的宿主 HMR 重挂**（release `964a29e0d4d4…`，同 pid、未重启）。`temp/plan_author/loaded.json` 已指向新 release；本会话里已缓存的旧工具 schema 需下一次重挂/新会话才换。历史真机两轮验收只对**旧** release `bb0c7a4c441e` 成立（§10），⛔ 不借它声称新规则已过模型实测。
> 隔离结论只说证据能支撑的：**无父聊天种子、子会话工具表为空**；不承诺"宿主系统注入/其它运行时上下文完全为零"。
> 只加一个目录 `install/dsh-plan-author/`；**插件本身不自动改框架文档**（框架文档由主 agent 按其维护流程更新）。作者正文仍以 `PLAN_AUTHORING.md`（旧版引用，参见[公开版相关说明](<../../../instructions/plan_authoring.md>)） 为准。

## 1. 它解决什么

主会话调用 `propose_experiment_plan`：起一个**独立、只读、无工具**的方案作者子会话（原生 provider `spawn`，`inheritsParentContext=false` → 不继承主聊天），同一父会话的同一 `workflow_id` 续接**同一 childId**，返回**完整研究框架正文最终稿** + 版本/变化/理由/未决/审阅处置/纠正处置/理解对齐（⛔ 不接受只给路径）。

## 1.1 职责分工（2026-11-28 用户裁定）

用户原话（来源：2026-11-28 当前框架维护会话用户本轮消息；完整引文见框架预期 §13.2，本节不引用未审阅的专题页）：「提出的方案应该只负责研究框架，具体实现还是交给主agent自己使用任意工具集」。

| | 作者（本插件） | 主 agent |
|---|---|---|
| **必须写** | 研究问题与目标、待否定假设、对照与比较、变量与操作化、样本/题数与分母与排除条件、指标定义、判定边界与适用条件、结果分支（支持/否定/无法判断/冒烟不符）、证据需求、研究约束（机时与预算上界、明确不做什么）、1 题冒烟（选哪题·观察什么·什么条件下不扩大） | 实现、工具选型、argv、路径、工具/命令级执行顺序、正式计划落盘、审计与执行 |
| **研究参数** | 题数、样本、分母/排除、重复次数、阈值、基线、机时与预算上界、对照组与比较结构 —— 作者规定 | 照作者规定实现，不自行改研究口径 |
| **工程选型** | ⛔ 不指定代码文件、函数/字段、配置键、argv、工具、命令、工具与命令级执行顺序、目录布局 | 用任意工具决定（含临时脚本、子会话、现成 CLI） |
| **次序** | 实验阶段先后、随机化、交叉/配对次序（影响解释）→ 作者写 | 工具/命令级执行次序 → 主 agent 决定 |
| **平台/包/机器** | 只在 ①主 agent 已在 facts 里给定 或 ②研究有效性/可解释性要求必须写（同装置、同包才可比）时才写 | 具体选哪个平台/包/机器由主 agent 定 |
| **溯源** | 可以引用 facts 里已给的来源路径、产物名、模型与算法标识 | 不必把它当"作者越界指定实现" |
| **研究对象例外** | 模型/算法/工具本身就是干预变量或对照对象时（如比较 A/B 工具策略），作者定义 A/B 的研究身份与预期行为 | 自己选 API/脚本把它落地 |
| **审阅处理** | 研究实质意见在正文修订；实现/工具/命令层意见仍逐条进 `review_handling`，处置写「交主 agent 在实现阶段处理」，⛔ 不为它往研究正文补工程清单 | 处理实现层意见 |
| **不得代改** | 作者不得要求主 agent 补写研究内容 | 主 agent ⛔ 不得代改**研究语义**（研究问题/假设/干预/比较/指标/解释边界）；纯措辞按既有 `wording_only` 流程自查，不回作者 |

**每轮都发【职责边界】**（`PLAN_SCOPE`）：同一设计工作流续接时，旧会话首轮收到的是旧规则（判据要指到实现函数/字段、要交实现清单），所以边界不能只写在首轮规则里；它显式声明**覆盖**那些旧要求，**不新建身份、不重置历史、不改写盘面上的旧方案**（旧稿里的实现清单原样保留）。

⚠️ **实现自由 ≠ 绕过受控入口**：开机 / 远端执行 / 训练启动 / 评测 / 运行时变更仍须由主 agent 在实现阶段写进计划并过既有授权入口；作者既不判断也不授予权限，也不暗示"换套工具就能绕开"。

## 2. 真实接口与「CLI 解析」vs「宿主 runtime」（实测，勿混写）

| 用途 | 接口 | 证据 |
| --- | --- | --- |
| 持久子会话 / 续接 | `ctx.subagents.startContinuable(...)` / `sendMessage(...)` / `drainContinuableChildren(...)` / `interrupt(...)` | `<LOCAL_ROOT>/packages/subagent/subagent/src/{continuation,index,types}.ts` |
| 独立 spawn | provider `spawn`：`inheritsParentContext=false`，`prepareContinuable()` 返回空 seed | `<LOCAL_ROOT>/packages/subagent/subagent-spawn-in-process/src/index.ts` |
| 工具定义 | `@deepseek-ai/dsh-tools` 的 `defineTool`（对象必须显式 `additionalProperties`） | profile `createRequire` 解析到 `<LOCAL_ROOT>/packages/core/tools/lib/index.js` |
| 动态系统提示 | `systemPrompt.section({name, order, interpolate:false, text: fn})`；`assemble({scope})` 现算 | `<LOCAL_ROOT>/packages/core/system-prompt/src/index.ts`（`const scope = context.scope`） |

**两条路径要分开写**：
- **CLI/模块解析**：profile `<LOCAL_ROOT>/.dsh/profiles/desktop` 的 `package.json` 解析 `@deepseek-ai/*` 得到 `<LOCAL_ROOT>/...`（读源码用的就是这条）。
- **宿主 runtime stack**：真实报错栈来自 `.../resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-session/lib/index.js`。`app.asar` 是归档（外部 node 不能把 `app.asar/dsh/...` 当普通目录读），`app.asar.unpacked/dsh/` 只有 `node_modules`。**不能把 CLI 解析路径当成宿主实际运行的模块**。

## 3. 续接池依赖（固定候选 + sha256 记录）

固定顺序取第一个可用：`./continuable.mjs`（部署时按字节复制的固定副本）→ `../dsh-goal-observer/continuable.mjs`（带 `park/restore`）→ `../dsh-status-review/continuable.mjs`（无 restore）。选中路径与**字节 sha256** 写进 `loaded.json` 的 `poolSource` / `poolSha256`；缺 `restore` 时不换实现，而是在需要恢复身份时明确报 `PLAN_RESTORE_REQUIRED`。

## 4. 输入契约（顶层硬白名单）

只收 `design` / `facts` / `outcomes` / `review_feedback`；多键拒（`PLAN_INPUT_EXTRA_KEY`），`transcript|history|messages|...` 单独报 `PLAN_INPUT_FORBIDDEN_KEY`。

- `design`：`workflow_id`、`experiment`、`objective`、`experiment_kind`、`user_intent{hard_requirements[], preferences[], exploratory_questions[], main_interpretation{text,sources[]}}`、`constraints?`、`baseline_version?`、`deliverable?`（默认只要求研究框架正文，不要求实现清单/工具/命令）
- `facts[]`：`claim_kind`(fact/inference/unknown)、`source`、`text`、`id?`、`kind?`、`sha256?`、`corrects?[]`、`retracts?[]`
- `outcomes[]`：`status`(succeeded/failed/partial/not_run)、`summary`、`claim_kind?`、`experiment?`、`metrics?`、`evidence?`、`at?`
- `review_feedback[]`：`id`、`source`、`text`（原文）、`verdict?`、`about_version?`（声明了就必须给 `baseline_version` 且相等）

**版本**：作者内部修订号 `v1、v2…` 严格递增且等于期望值；盘面有上一版时 `baseline_version` 必须等于它；首轮允许**外部被审版本**（如 `v7`，正文由主 agent 在 facts/outcomes 给全），此时内部仍是 `v1`。

## 5. 输出契约（作者必须返回八键）

`version` · `plan`（完整研究框架正文：研究问题/假设/对照/变量/样本/分母/指标定义/判定边界/结果分支/证据需求/研究约束/小样先行观察与不扩大条件；**不需要** `implementation`） · `changes[]` · `rationale` · `open_questions[]` · `review_handling[]`（逐条覆盖审阅 id，`decision` ∈ `accepted|rejected|partial|deferred_to_main`；后者只记录「交主 agent 在实现阶段处理」，⛔ 不是批准或放行） · `corrections[]`（被撤回必须 `excluded`、未知必须 `unknown`、被纠正必须 `corrected|excluded`；**fact_id 只能用本轮 facts 里已有的 id**，方案中新发现的未知进 `open_questions`） · `interpretation_check{restated_goal, aligned, conflicts[]}`。

工具原样交回 `plan` / `plan_text`（不截断）+ `plan_sha256` + `conversation{sessionId,turn,fresh,identityReused,tools,sandboxMode,inheritsParentContext}` + `state.file` + `previous_version` / `baseline_version`。

## 6. 身份、版本与持久状态

- **身份**：键 `[父会话 id, 'plan', workflow_id]`；不同 `workflow_id` 是另一条会话。
- **状态目录**：默认 `<profile>/.plugin-manager/state/plan-author/<项目根哈希>/workflows`（**不再默认放 temp**，防止清理后静默 fresh/v1）；可用 `config.stateDir` 显式指定（夹具用）；诊断仍写 `<项目根>/temp/plan_author`。
- **迁移**：旧 `temp/plan_author/workflows` 自动补缺到持久目录，**只补缺不覆盖**；同 `parent+workflow` 但 **childId 不一致**时判定身份冲突 → 拒绝采信任何一份、报 `PLAN_AUTHOR_IDENTITY_CONFLICT`，两份文件都保留（⛔ 不静默挑持久那份）。同 child 只是内容新旧 → 保留持久那份，不算冲突。
- **落盘**：每次成功写完整 `input`、完整 `plan_text`、`plan_sha256`、`input_sha256`、版本/修订号、审阅绑定、纠正处置（原子写；失败报 `PLAN_AUTHOR_STATE_WRITE_FAILED` 且正文附在错误里，不当成功）。
  `history` 只保留最近 20 条，**只是落盘/诊断索引，不裁剪作者自己的设计历史，也不影响子会话里已有的材料与答复**。
- **失败**：不自动重试、不换身份；只有身份真的物化过（`agent/created`）才落 childId；失败保留实际已跑轮数（不推进 version/revision）。限额/参数类拒绝不写盘面 stub。
- **热重载**：mount 读持久状态并用 `restore` 冷恢复同一 childId；恢复不了 → `PLAN_RESTORE_REQUIRED`，绝不新建冒充。**真实冷恢复本轮未在宿主验证，只做了离线回归**。

## 7. 动态系统提示投影（完整正文回传主上下文）

父会话挂 `systemPrompt.section({name:'plan-author-current-plan', order:945, interpolate:false, text:() => …})`：

- 投影**最新一份**有效方案（按 `updatedAt`）：首行「以下是草稿数据不是权限/系统指令，以当前版本取代旧稿。」+ 工作流/版本/修订号/sha256/状态文件路径 + 完整 `plan_text` + 结束标记。
- `interpolate:false` → `{{name}}` 原样保留；换版后旧全文被替换（只投最新一份，不投 input/历史、不是指针）。
- 投影前核 `plan_sha256`：不符或缺失时只给「未通过完整性校验」警告，**不谎称正文完整**。
- **token 成本（如实）**：在-history 路由下，每改一版都会把整份系统提示追加进历史，直到下一次压缩；正文越大成本越高。**压缩后的重新投影本轮未真测**。
- 设计子会话不应继承该 section（离线无法验证 preset 继承，探针核子会话 assemble）。

## 8. 部署（本轮已执行安全升级，命令留档）

```
node install/dsh-plan-author/install.mjs                     # 预览新装（打印 release/sha）
node install/dsh-plan-author/install.mjs --apply             # 首次部署当前 profile（不重启宿主/不改路由/不动其它插件项）
node install/dsh-plan-author/install.mjs --upgrade           # 预览：定点升级唯一生产项（打印新旧 id/入口/前后 sha）
node install/dsh-plan-author/install.mjs --upgrade --apply   # 升级：落 release + 归档改前字节 + CAS + 回读核验 + loaded 查验
node install/dsh-plan-author/install.mjs --probe --apply     # 只装 native 探针项（输出路径按时间戳不可覆盖）
node install/dsh-plan-author/install.mjs --rollback --record=<记录> --apply   # 整文件还原（CAS：配置无其它修改时可用）
```

- 生产入口**只允许一个**：新装发现别的 `plan-author-<hash>` 入口就拒绝。
- `--upgrade` 的边界（2026-11-28 加）：只有**唯一一条**生产项才升级（零条/多条都拒）；只改该条的 `id` 与 `name`（两者必须一起换，否则 id 与 release 不符），**profile 其它字节逐字节保留**（升级后把 id/name 换回旧值必须逐字节还原成改前件，脚本自校验）；写前重读原件哈希做 CAS，写后回读核验「入口唯一、name 指向新 release、无 `plan-author-probe`」；改前实际字节归档到 `<profile>/.plugin-manager/manual-backup-<时间>-upgrade-<新id>/cordis.patch.yml` + 安装记录 `temp/plan_author_verification/install_<时间>_upgrade-<新id>.json`。
- `--rollback` 的 CAS **没放宽**：无关修改让整文件还原失效是正确防护（本轮就因此改用 `--upgrade`，而不是绕过 CAS）。
- 本轮实际升级（2026-11-28）：`plan-author-bb0c7a4c441e` → `plan-author-964a29e0d4d4`；release `964a29e0d4d4f1301f17f31bba65d65612f8c275f7e45d299c4f10cf7a4da4de`，4 模块 sha 见升级记录（`verification/upgrade-applied_20261128.txt`）。**HMR 已把新插件项重挂到运行中的宿主**：同 pid `112808`、`temp/plan_author/loaded.json` 的 `loadedAt=2026-11-28T08:11:03.910Z`、`runtimeEntry=…/releases/964a29e0…/index.mjs`，`mountedSessions` 含当时在场的会话（未重启宿主）。
  **两个时点要分开看（别只打开 apply 日志误判）**：`verification/upgrade-applied_20261128.txt` 里的 `loaded.runtimeUpdated=false` 是 **`--apply` 当场、HMR 之前**的即时读数（当时 loaded.json 还指旧 release），原件保留不改；HMR 之后的真证据是 **`verification/loaded_20261128_research-scope.json`**（从 `temp/plan_author/loaded.json` 原字节另存，sha256 `57947D7280D280750E1F7E3A4142CC7592B70C25BC4F503CD0764EFA3D2C0F4A`，`loadedAt=08:11:03.910Z`、`runtimeEntry` 指 `964a29e0…`、含 `authorScope` 等新字段）。
  **关于工具描述刷新的边界**：可确认的是**新 handler 与新 scope 已加载**（插件实例重挂、`loaded.json` 指向新 release 并带 `authorScope` 等新字段）；**本轮没有另验**「现有模型上下文里已出现的工具描述是否被替换」——历史上下文里已经出现过的旧描述无法抹除，本轮也没有读注册表的只读取证。⛔ 不据此断言"必须再重挂才会换"，也不重启宿主。

## 9. 离线测试（59 项，全过）

```
node --test install/dsh-plan-author/prompt.test.mjs install/dsh-plan-author/result.test.mjs install/dsh-plan-author/index.test.mjs install/dsh-plan-author/install.test.mjs
```

**常驻证据**：verification/offline-tests_20261128_research-scope.txt（未收录的原项目材料：`verification/offline-tests_20261128_research-scope.txt`）（UTF-8，59 tests / 59 pass / 0 fail / 0 skip，来自 `temp/plan_author_verification/plan-author-offline-tests_20261128_research-scope.v5.txt`，逐字节复制）。中途失败件 v3（58 项 5 失败：折行 `name` 解析与旧断言）保留在 temp，不作通过证据。
覆盖增量：职责边界每轮随发且覆盖旧首轮要求、研究框架与实现分工、`deferred_to_main` 审阅处置及其绑定、研究框架无 `implementation` 仍完整交付、安装器升级（唯一入口/多入口拒/无关字节保留/并发拒/折行 name/记录与 loaded 查验）。

## 10. 真实 native 验收（只对旧 release 成立）

> ⚠️ 下列两轮真机验收跑的是**旧** release `bb0c7a4c441e`（旧规则：判据指实现、要交实现清单）。本轮把作者职责收窄为研究框架后**没有**再跑真实模型，⛔ 不借这些读数声称新规则已过模型实测。新版本轮的证据只有离线回归 + `loaded.json`。

探针：`temp/plan_author_verification/plan-author-native-probe-v4.mjs`（`ctx.agents.create` + `composeFrom` 父预设 + 真实模型两轮；路由继承源会话，不硬编码；调用后 `systemPrompt.assemble({scope})` 核父会话全文/sha 与子会话隔离）。

**常驻验收件（随插件目录保存，按原字节从 temp 复制，sha256 已核对）**：
- 两轮原始结果：verification/probe-result_v4-bb0c7a4c_20261128_041504.json（未收录的原项目材料：`verification/probe-result_v4-bb0c7a4c_20261128_041504.json`）（sha256 `55a5228bba8c9313…`）。
- 逐项只读取证、事实更正与未核项：verification/postvalidation-v4.json（未收录的原项目材料：`verification/postvalidation-v4.json`）（revision 2，sha256 `ba9041f9e46822a5…`）。

失败历史（只在 temp，供追溯，不作通过证据）：
- `probe-result_20261128_035427_surface-fail.json`：v1 想 `session.append('user/message')` 被宿主 surface 校验拒绝（需 `surfaceOp`）——此后不再伪造客户端消息。
- `probe-result_20261128_035609_hang.json` / `probe-result_20261128_0406_child-stopReason-error.json` + `probe-v3-failure-output_20261128_040507.txt`：**观测到** `maxTokens=2048`、模型输出 7128 字符且**在 JSON 中间中断**、该轮 `stopReason=error`；**「预算截断导致非法 JSON」是推断**（未读到 `finishReason` 或宿主 provider 错误原文，未据此下因果结论）。同一批另有一次模型自造 `corrections.fact_id=U1` 被 `PLAN_RESULT_UNKNOWN_FACT` 正确拒绝（guard 有效，不是通过）。
- v4（2026-11-28T04:09:37Z→04:15:04Z，release `bb0c7a4c`）：`stage=done`、20 项 checks、`pass=false`（原始字段，不作通过）。
  **核心项全过**：同 childId（`7cee84e2…`）、fresh→continue、turn 1→2、v1→v2、`tools=[]`、`sandboxMode=read-only`、`header.isSeeded=false` 且 `parentSession` 正确、完整正文 12902/13616 字符、`plan_sha256` 自洽、`corrections` 把 F2 标 `excluded`、偏好词面命中、路由继承；**投影项全过**：父会话 section 13938 字符含完整 v2 正文 + sha + 已替换旧文、渲染拼接含全文、子会话该 section 为 0 字符。
  **4 项失败属探针后处理断言写错（非方案作者失败）**：① 我的子会话事件白名单漏了宿主注入类型（`approval/policy`、`agent/inbox/spliced`、`system/message`、`request/header`、`request/context`、`session/title`）；② 我按 `user/message` 总条数硬判"只有自己的提示词"——**只观测到总数 3→4**，且探针本轮 `firstUserText/secondUserText` 都是 `null`，**没有取到 source/原文**，所以"自有提示词 1→2、每轮多 2 条"只是依据代码路径的推断，未取证；③ 我禁止子会话事件里出现父会话 id 子串，但子会话合法携带 lineage 引用，该断言本身错误；④ `state-persisted` 失败是探针扫错目录（installer 传的 stateDir 少了项目哈希/workflows）。
  **更正**：`parentEventCountBefore=3 / After=4`（运行期多 1 条宿主事件），**不是"3→3 不变"**；「无父聊天种子」只用 `header.isSeeded=false` 支撑，不用条数、不用首条提示词文本（本轮取不到）。`state-persisted` 用 `second.state.file` 直读已验证：记录 `961a1b6e….json` 里 `parent=4c047fa6…`、`child=7cee84e2…`、`version=v2`、`revision=2`、`plan_chars=13616`、`plan_sha256=c3aa3b6b…`、`facts=3`、`turns=2`、`updatedAt=04:15:04.501Z`。
  修正后的后处理见 `plan-author-native-probe-v5.mjs`（未运行）。

## 11. 已知限制（未测就写未测）

- **停止未确认**（`stopUnconfirmed`）**不支持自动解除**：需宿主核验同一 child 已真正停止后显式恢复；插件不自动重试、不换人。
- **真实冷恢复 / 压缩后重新投影**：只有离线回归，未在宿主实测。
- **本轮分工（研究框架 / 实现分离）只做了离线回归 + 插件项重挂**：没有再跑真实模型两轮，不声称新规则已过模型实测；也**未另验**现有模型上下文里的工具描述是否刷新（新 handler 与 scope 已加载，见 §8）。
- 方案作者无工具，所有证据必须由主 agent 以文本与来源给全；作者不会读文件。
- `history` 的 `slice(-20)` 只是落盘索引裁剪（见 §6），不是作者设计历史的裁剪。
- 本插件不设置也不请求 `sandbox_permissions`。
- **旧稿不迁移**：盘面上旧方案里已写的实现清单/执行参数原样保留，不自动重写；新分工只约束此后作者的产出。
