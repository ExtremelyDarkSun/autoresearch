<!--
GENERATED-BY: portable synchronization (DSH agent, 2026-11-13 +08:00)
LAST-EDIT: 2026-12-16（R003）：带专题 marker 的 goal，观察输入从根会话 cwd 只读专题 STATUS.md 与 TOPIC.md 最新节作为 topicState；文件缺失/不可读时如实标 unavailable，不能只凭 recentEvents 摘要推断没有 baseline。仅离线测试，真实宿主未验。
PREVIOUS-LAST-EDIT: 2026-12-15（二轮复核）：明确注入给观察者的 pluginEpoch 只需在该会话相关 gate（goal-observer/communication/question-handoff）有效值变化时推进；workspace-host 提供该过滤代际 observerEpoch，公共 pluginEpoch 保留兼容。停用/换代不注入、不派修、不直发、不改 goal、不投递等待中迟到结论，重新打开后新代恢复观察；旧式无动态函数的 workspaceScope 保持原行为。仅离线假宿主验证，真实宿主开关接线未验。
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.10 候选：显式截断事实经发送器回执、notifier 与 lifecycle 保留至最终分类；不批准、不自动补发。Windows 本地接线使用 ASCII 转义 JSON 回执，解析值不变，严格 UTF-8 校验不放宽。）
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.9 候选：通知回执按原始 Buffer 字节计数；close 后严格 UTF-8 解码。跨 data 事件的中文/表情不损坏消息编号；非法字节拒绝，不替换后认成功。64 KiB 限额、不重发与首个回执结论不变；仅本地测试，不代表真实通道/共享 Host 验收。）
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.8 本地 H12 最小分类：有效 q 的原始 options 中读不出可靠标签时记 `unparsedOptions`（只按实际 options 复算，不信自报；0 不写），超时结论文本/verdict 记 `unparsed-conservative`（submit 优先，仍 allowed=false / 不重发 / 不改计时去重）。）
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.7 本地最窄兼容：H15 作废提示 source 省略 `undefined` 可选键（`round` / `goalId` / `revision`），满足真实 SDK lossless JSON 的 strict `session.append`，避免 buildRequest 前 reject；不改 allow=false / 不重发 / 不新增状态，真实 SDK retry 结果待验。）
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.6 本地集成：H13 注入式 receipt transport —— 迟到 notifier callback 经显式 onReceipt 交给 lifecycle 精确路由/本地记账/audit（fake host 离线覆盖）；H15 消息级 ask-voided 审计 —— 失效超时结论逐条作废留痕 + 一条聚合提示，同步 commit 窗口消除 consume→交付 await 竞态（fake host 离线覆盖）。真实 card/fallback/真实 Host 通道与 H8–H17 等价仍 partial。）
PREVIOUS-LAST-EDIT: 2026-12-12（0.3.5 本地 followup：QUESTION_SPAWN_ERROR 一律保守 unknown；只补分类，不重跑整库/SDK）
PURPOSE: 说明观察者 Host 插件的分工、行为边界、配置、测试与未验证项。
ORIGIN: 部署模块 dsh-goal-observer-v013/index.mjs（2026-11-13 读码提取）与 docs/dsh.md 的装载/验收口径
CUMULATIVE-DELTA: 2026-12-15 逻辑启停门：仅增加可选动态门与代际失效，默认开启/旧调用不变；新增离线 switch-gate 回归覆盖停用、依赖联动、在途撤销、ABA 代际、迟到结果/提问/派修与提问转交路由，⛔ 不代表真实宿主开关接线或真实 SDK 验收。
  2026-12-12 0.3.10：显式截断回执的独立分类与原因贯通，非零退出仍失败但不丢标记；不扩大授权、不重发、不改计时与失效保护。只验证本地假后端，不代表真实平台截断自动识别或共享Host部署。
  2026-12-12 0.3.5：ask 的 QUESTION_SPAWN_ERROR 不再记 delivery-failed（同码既覆盖 pre-spawn
  抛错也覆盖 post-spawn 收集异常/异步 child error），一律保守 unknown、不重发；TEXT_TOO_LONG/ABORTED/NONZERO 仍 failed。
  真实 card 生成、fallback 通道与三处 deadline（迟到重排）仍 partial，不宣称 H8–H17 全等价，也不抹 0.3.3/0.3.4 历史。
  2026-12-12 0.3.4 本地构建版本声明：包含本轮 ask 分类/协议字段修复与离线覆盖；
  真实 card 生成、fallback 通道与三处 deadline（迟到重排）仍 partial，不宣称 H8–H17 全等价，也不抹 0.3.3 历史。
  2026-12-11 0.3.3 代答边界对齐：已获当前用户明确委托且在既有预算与边界内的继续做、不再逐项问人，
  缺权限只隔离该动作；代答不作数的只剩平台线上提交；沉默不产生许可，不解除原生提问等待。⛔ 不新增授权机制、不解析代答前缀。
  2026-12-09 0.3.2 新增 observeOnly（纯观察：仍观察/续接身份，但不注入、不 complete/pause、
  不写根诊断、不 notify、不 provide goalObserver、不覆盖下游 decision；卸载不 disarm 根）。它**不是**零成本：
  每轮仍多一次观察模型请求与延迟；也不证明两代控制面完全一致。默认省略 = 旧控制行为不变。
  2026-12-09 新增 rootSessionIds（精确根过滤，未配置=全局、显式[]=0 根）与
  disarmOnDispose（缺省 true 保持 standalone disarm；共存实例显式 false ⇒ 卸载不碰 main goal）。
  共存实例必须用**独立 identity 文件**，不复用/导入旧预算；这属于比较阶段，不等于原 child 保持。
  2026-12-07 默认入口改为 continuable（observer-continuation.mjs + continuable.mjs），
  stateless 仅在显式配置时保留；新增 identityPath/profileDir/maxTurns/maxHistoryChars 配置与续接诊断；
  未验证项显式保留，离线 fake facade 不计真实 SDK/池通过。
  2026-12-06 增加源预期驱动回归测试入口。未实现项显式跳过，不计通过，离线测试不证明工作区真实行为。
  首版。相对部署版明确四件事：通知默认关闭且完全参数化；不声称实现【代答】；
  失败继续不授权高风险动作；不绕过宿主 goal/driver invariant。
-->
# goal-observer —— 原生 goal 的观察者 Host 插件

> 一句话：带 `objectivePrefix` 的 goal 进入后续自动轮时，观察者模型只**决定这一轮做什么**；
> 插件把决定作为一条**独立来源**的消息追加进去。**默认**用按专题固定的独立无工具续接 child 观察
> （`mode: continuable`）；只有显式 `mode: stateless` 才回到单次 `ctx.llm.stream` 直调。它不改 goal 轮正文，
> 不暂停 goal，不替用户授权。

## 1. 它做什么 / 不做什么

**0.3.10 的复现范围**：本包保留后端明确报告的 `payloadTruncated=true`，最终结论为 `payload-truncated`，仍不批准、不自动补发。它不检测平台是否暗中截断。仓库侧 Python 兼容桥位于 `tools/notifications/feishu_observer_sender.py`，不在本插件包的文件清单内；使用该桥时须另行提供该脚本，并显式配置发送命令。通知默认关闭，不内置通道、密钥或宿主配置。

| 做 | 不做 |
|---|---|
| 在 `agent/pre-step` 认出 `source.kind === 'goal'` 的自动轮 | 不改 goal 轮正文或消息原件 |
| 默认调 `observer-continuation.mjs` 的 `observe()`（独立无工具 child，按专题固定） | 不在续接失败时静默回落 `ctx.llm.stream` |
| 显式 `mode: stateless` 时才调 `ctx.llm.stream` 生成 `{action, instruction, evidence}` | 不执行工具、不读网页（child 侧 `allow:[]` + guard/llm-stream 兜底） |
| `continue`：追加一条 `source.kind='goal-observer'` 的指令消息 | 不改 goal 轮消息（driver invariant 要求正文逐字一致） |
| `complete`：证据非空时调 `ctx.goals.complete(agent, 当前 ref)` | 不直接写 `goal/change`、不碰 session projection |
| `pause`：**拦下**，只写一条给人看的提示，本轮照常跑 | ⛔ 不调用 `ctx.goals.pause` / `ctx.goals.block` |
| 任何失败 / 超时 / 解析失败：fail-open，本轮没有指令照常跑 | 不把失败升级成暂停，不返回 `{kind:'reject'}` 去触发 driver block |
| 续接不可用 / 停止未确认：一次明确诊断 + 0 次直调 + goal 轮继续 | ⛔ 不新建、不重试、不把「读不到/没配好」当成已停止 |
| 通知：只有显式开启才 spawn 一个参数化命令 | 默认不发；不内置 聊天 ID、话题、私有路径、会话身份 |

**默认续接（0.3.0）**：`mode` 缺省 `continuable`。插件只建一个 `createObserverContinuation()` 包装实例，
每轮把 `{ parent, goal, prompt, signal, timeoutMs, agentOptions }` 交给它；包装内部按 canonical 专题键复用同一
child，`allow: []` 与 guard/llm-stream 保证观察侧无工具。入口只传 `provider/model/maxTokens`，⛔ 不添加工具。

**续接不可用时**（SDK/模块缺失、没有 `identityPath`/`profileDir`/`DSH_PROFILE_DIR`、包装创建失败）：
插件写一条明确诊断（`goal-observer-error`，含 `code` 与原因），**0 次**无状态模型调用，原生 goal 轮照常 `next()`。
⛔ 不存在「续接失败就悄悄改走 stateless」的路径。

**关于【代答】**：本插件**不实现**【代答】。它不接 `user-questions/request`，不能替用户回答等待中的提问。
遇到授权不足的事，观察者只把「需要人决定：<事项>」写进 `evidence`，
继续推进已获当前用户明确委托的那部分；受控执行入口、计划动作审计与安全停止纪律照旧，
代答不作数的只剩平台线上提交。公开模板不继承源工程的历史授权，
当前用户未明确委托时观察者只提供建议。

**失败继续不等于授权**：fail-open 只是「这一轮没有观察者指令」，不会放宽宿主审批、沙箱、工具限制，
也不会把观察者消息变成新的用户授权。观察者消息正文自带这句话，UI 也原样保留 goal 内容。

## 2. 接线契约（升级宿主后要复核）

- 原生 goal 状态与额度在 `@deepseek-ai/dsh-goal`；自动轮消息由 `@deepseek-ai/dsh-goal-round-driver` 生成。
- driver 的 invariant 要求 goal 轮正文与包内 prompt **完全一致** ⇒ 本插件只**追加**消息，绝不改原消息。
- `agent/pre-step` 是瀑布：本插件默认注册（不 `prepend`）。不管排在 driver 前还是后，都先 `await next()` 再决定。
- 只有在两种情况下返回 `{kind:'reject'}`：
  1) 读到确定的 goal id/revision/phase/activation 变化（用户暂停/改目标）；
  2) `complete` 已被宿主接受。
  其余情况（包括 `pause` 与所有失败）都 fail-open：没调用过 `next()` 就 `return next()`，已经调用过就
  原样返回已消费的 decision；避免 driver 用 `prompt-rejected` 把 goal block 掉。
- `inspect()` 是**三态**，读不到不等于已变化：
  - `active`：继续；
  - `changed`：确定 revision/phase/activation 变化，可 restore+reject（driver 不会 block）；
  - `unknown`：读 goal 失败、插件已关闭、signal 中断、agent 不再 live、round 已前进 —— 保持**已消费的 decision 原样返回**，
    ⛔ 不 restore+reject（否则外层 driver 会把同一 active revision 判 blocked），也⛔ 不在 catch 里 restore 后再 `next()`（同一批真人消息会投两次）。
- 卸载时：中止在途观察；`disarmOnDispose: true`（缺省，standalone）时**只** disarm 本实例 scope 内带前缀的
  active goal，避免留下无人接管的自动轮；`false`（共存/交接实例）时不读 goal、不 disarm 任何 goal。
  加载时已有 agent、收到 `agent/created`、收到任何 `agent/inbox/inserted`（包括 goal 轮）都会纳入 tracking，
  所以「goal 轮只排队、还没进 `pre-step` 就卸载」也能 disarm。卸载时逐个 agent 读 goal；读不到只报
  「未宣称已 disarm」，不假称成功。
- **精确根范围**（`rootSessionIds`，0.3.1）：省略 ⇒ 不启用，沿用原全局行为；显式 `[]` ⇒ 匹配 0 个根
  （⛔ 不放大成全局）；否则只逐字比 `agent.id` 与 `agent.session.id`（都是 durable session id，⛔ 不认显示名/标题，
  也⛔ 不按 objective/topic 猜根）。未命中根的 pre-step 直接 `next()`：不读 goal、不建池、不写诊断、不读绑定；
  `agent/created` / `agent/inbox/inserted` / `agent/disposed` / `goal/changed` / `goal/activation-changed` / `dispose`
  共用同一条谓词。续接 child 自己永远不算根。
- 续接身份与 goal armed 是**两层**：`pause` / `disarm` 只中止在途并把同专题 child `parkFor()` 挂起（保留身份），
  ⛔ 不自动 resume、不清墓碑、不改真人的恢复权限；恢复后再由宿主正常排轮时续同一 child。
- `inject` 只声明 `agents/goals/llm` 三个 native 必需服务；`sessions`/`subagents` 是运行时依赖，不进必需 inject
  （真实 Cordis v4 缺必需服务会让 fiber PENDING、apply 不跑）。缺它们时由续接诊断明确报不可用，而不是插件不加载。
- goal 仍 active+armed 的 **revision 变化**不 park（只让在途旧结果作废），避免换目标时丢掉同一观察者身份。
- 卸载/热重载的续接收尾只按包装结论说话：可确认的停止保留同一 childId 身份；未确认的停止保留墓碑并 warn；
  ⛔ 不「先 dispose 再假装同 child」，也⛔ 不删 identity 文件。
- 旧父停止未确认 / 换主会话未交接：包装抛 `UNCONFIRMED_STOP` / `HANDOVER_HOLD` ⇒ 本轮一次诊断 + 安全保持，
  ⛔ 不新建 child、不重试、不改用 stateless；人工复核后重载才可能恢复。

## 2.1 逻辑启停门（可选 workspaceScope 动态函数）

`apply(ctx, raw, workspaceScope)` 的第三个参数仍兼容旧式作用域函数；只有当该函数附带动态函数时才启用逻辑门：

- `workspaceScope.isPluginEnabled(id, agentOrSessionId)`：同步布尔。本插件核心按 `goal-observer` **且** `communication` 判定；提问转交入口另要求 `question-handoff`。调用方传真实 agent，提取会话标识由宿主负责。未注入该函数时保持旧行为（全部放行）。
- `workspaceScope.pluginEpoch(agentOrSessionId)`：同步返回当前代际值。每次进入 pre-step、派修回执与发送/交付前比较；代际变化（含停用后再打开）会中止在途观察、推进 `generation`、清 `cache`、作废等待中提问，旧代迟到结果/失败/通知一律不注入、不派修、不直发、不改 goal，且 `next()` 恰好一次。
- 停用期间 pre-step 直接 `next()`：不读 goal、不建续接/不调用模型、不写诊断/记录、不 dispatch 任何动作；重新打开后仅新代正常观察，旧的迟到结果不会复活。提问转交的在途/迟到失败提示同样按 scope 与 epoch 取消，不改走其他直发。
- ⚠️ 要覆盖「停用后立刻重新打开（ABA）」，宿主必须提供 `pluginEpoch`；只有 `isPluginEnabled` 而没有 `pluginEpoch` 时只能在检查点发现当前停用，不能识别停用→打开之间返回的旧代结果。`pluginEpoch` 属于任意开关变化都会推进的会话级代际时，相关代际变化按保守策略作废在途观察；workspace-host 给观察者注入的 `pluginEpoch` 只在该会话的 `goal-observer` / `communication` / `question-handoff` 有效值改变时推进（无关插件、defaults 或被会话覆盖抵消的工作区变更不打断观察）；公共服务的 `pluginEpoch` 保留任意会话/工作区变化推进的兼容行为，并提供只随相关 gate 变化的 `observerEpoch`。

## 3. 配置

`cordis.patch.yml` 是**模板**，出厂 `enabled: false`。安装后必须显式改 `true` 才接管。

| 键 | 默认 | 范围 / 说明 |
|---|---|---|
| `enabled` | `false` | 必须显式 `true`；其他值都不注册监听器。 |
| `mode` | `'continuable'` | 只接受 `continuable` / `stateless`。`stateless` 是显式退回单次直调；其他值（含旧名）装载期抛错。 |
| `objectivePrefix` | `'[观察者]'` | 只接管 objective 以此开头的 goal；同时透传给续接包装做专题键。 |
| `rootSessionIds` | 省略 | 可选、严格 `string[]`。**只有省略** = 不启用根过滤（原全局行为）；显式 `[]` = 匹配 **0** 个根；显式 `null` / 非数组 / 非字符串项 / 空串 / 控制字符装载期抛错（不静默忽略、不放大成全局）。只逐字比 `agent.id` / `agent.session.id`。 |
| `observeOnly` | `false` | 可选、严格布尔。**只有省略**才取 `false`（原控制行为）；显式 `null`/非布尔装载期抛错。`true` = 纯观察：仍做自己的续接/直调观察与身份续接，但不注入指令、不 complete/pause、不写根诊断、不 notify、不 `provide goalObserver`、不覆盖下游 decision（next 只一次、对象/异常原样）；卸载只停/挂自己的 child，绝不 disarm 根。⚠️ 不是零成本：每轮仍多一次观察模型请求与延迟。 |
| `disarmOnDispose` | `true` | 卸载时是否 disarm 本实例 scope 内 active goal。`false` 只用于**用户明确授权**的共存/交接环境：卸载只收本实例续接，不碰任何 main goal、不清旧 identity；操作者必须保证还有别的观察者接管。 |
| `provider` / `model` | 省略 | 必须同时给或同时省；省略则用会话当前 selection。 |
| `identityPath` | 省略 | 显式绝对路径的身份文件；⛔ 相对路径直接判不可用（不按 cwd 猜）。 |
| `profileDir` | 省略 | 显式绝对 profile 根：用于加载续接 SDK，并派生默认身份文件 `<根>/goal-observer/identity.json`。 |
| `maxTurns` | `48` | 1..1000；传给续接池的轮次预算（不改宿主 goal 额度）。 |
| `maxHistoryChars` | `3600000` | 2000..200000000；传给续接池的历史预算。 |
| `timeoutMs` | `60000` | 100..300000；两次观察调用共用。 |
| `maxTokens` | `1800` | 256..16000；thinking 与正文共用，偏小会 max-tokens。 |
| `contextChars` | `24000` | 2000..200000；历史输入上限。 |
| `policy` | `''` | 附加策略文本；不得覆盖用户授权与事实核查。 |
| `failureTolerance` | `1` | 旧键，**已失效**；保留只为兼容旧 yml。 |
| `notification.enabled` | `false` | 默认关闭。 |
| `notification.command` | `[]` | argv 前缀：`command[0]` 是可执行文件，其余是固定参数。 |
| `notification.cwd` | `null` | 可选工作目录。 |
| `notification.throttleMs` | `300000` | 0..86400000；最近 100 个 reason 内同 reason 只发一次，不同 reason 至少隔这么久。 |

**专题当前状态输入**（R003）：当 goal objective 带规范专题 marker 时，观察输入附带 `topicState`，内容来自根会话 `header.cwd` 下 `AutoDL实验/实验分析/topics/<topic>/STATUS.md`（全文，上限 12000 字符）与 `TOPIC.md` 最新节（最后一个二/三级标题起，上限 12000 字符）。文件缺失、不是普通文件、超出工作区或读取失败时标 `available:false` 与原因；不调用工具、不改 goal、不改身份。观察者必须据此判断已有 baseline/实验，不能只凭 `recentEvents` 摘要。
身份路径解析顺序（⛔ 与 cwd 无关）：`identityPath` → `profileDir` / `DSH_PROFILE_DIR`（必须绝对）。
两者都没有时，`mode: continuable` 判「没有可确证的持久身份路径」：写诊断、0 次直调、goal 轮继续。
SDK 加载同样只用显式 `profileDir` / `DSH_PROFILE_DIR`，不读真实 profile 内容、不联网。

**共存/比较实例**（0.3.1）：与既有实例并存时必须显式写 `rootSessionIds` 与 `disarmOnDispose: false`，
并给**独立** `identityPath`（0.3 只认 `{version:1, entries}`；旧 `{at,lastError,topics}` 文件会被判
`IDENTITY_UNAVAILABLE`，不复用、不导入旧 turns/historyChars 预算）。这样新实例有**自己的 child 与池预算**，
属于比较阶段，⛔ 不声称「原 child 保持/H2 单观察者」。两个实例都在 pre-step 时，同轮最多一条
`source.kind='goal-observer'` 指令（双方都有同判据去重），但两侧各调用一次模型观察（双份成本）。

**纯观察接入**（0.3.2，`observeOnly: true`）：用于「只验证新版判定、不接管控制面」的比较阶段。
它仍会按专题建立/复用**自己的** child、落**自己的** identity、每轮真实调用一次观察模型；但撤回全部控制面副作用：

- 不向根会话/收件箱 append 指令，不写 `goal-observer-error` 诊断，不 notify；
- 不调 `ctx.goals.complete`/`pause`/`block`/`disarm`（也不 `restoreClaimed`、不 reject）；
- 不 `provide('goalObserver')`（避免新实例先装载抢走旧服务、导致旧模块 provide 抛错或丢 `notifyQuestion`）；
- 下游 `next()` 只调一次，返回对象/异常原样传播；观察失败/超时只记本实例 warn，不阻断本轮；
- 卸载（无论 `disarmOnDispose` 取值）只停/挂自己的 child，绝不读/写 foreign child 或根 goal。

⚠️ 代价与边界：**不是零成本**——每轮仍多一次观察模型请求与延迟。它与控制实例的判定可以不同，因此
「纯观察跑通」**不等于**「两代控制面行为一致」；控制一致性仍需控制实例的验收，本模式不提供证明。

## 4. 通知：默认关闭、完全参数化

开启后，插件做的是：

```yaml
notification:
  enabled: true
  command: ['C:/path/to/notifier.exe', '--source', 'goal-observer']
  cwd: null
  throttleMs: 300000
```

- 实参 = `command[1..]` + **一个** `reason` argv；`reason` 会压成单行（换行/制表→空格、连续空白合并、≤500 字）。
- `shell: false` · `detached: true` · `stdio: 'ignore'` · `unref()`；不 `await`、不读输出。
- 启动失败/子进程 `error` 只记 `warn`，绝不影响本轮 goal。
- 去重窗口是**最近 100 个 reason**（FIFO）：窗口内同 reason 不重发；被挤出窗口的旧 reason 可能再次发送。
- ⛔ argv 里不带 goalId、sessionId、聊天 ID、话题；要发到哪个群/话题由**部署侧脚本自己决定**。
- 例：`command: ['C:/path/to/node.exe', 'C:/path/to/notifier-adapter.mjs']`，
  适配器从最后一个 argv 取理由，再自行查配置决定目标。

**本仓库的测试不会真的发送**：自检注入假 `spawn`，只断言 argv/选项与节流。

## 5. 文件

| 文件 | 用途 |
|---|---|
| [index.mjs](<index.mjs>) | Host 插件接线：pre-step、默认续接/显式 stateless、inspect 三态判定、message/complete、通知、卸载。 |
| [observer-core.mjs](<observer-core.mjs>) | 纯函数：配置收口（含 mode）、候选 JSON 解析、历史/输入、通知 argv。 |
| [observer-continuation.mjs](<observer-continuation.mjs>) | 续接接线层：按专题复用池、身份落盘/冷恢复、`observe`/`parkFor`/`persist`。 |
| [continuable.mjs](<continuable.mjs>) | 逐字节同源的续接池实现（原生 continuable 接口、无工具、park/restore/墓碑）。 |
| [selftest-core.mjs](<selftest-core.mjs>) | 纯函数自检（不碰宿主）。 |
| [test-sim-host.mjs](<test-sim-host.mjs>) | 假宿主：cordis 事件/effect、goal CAS、driver 瀑布、llm chunk 协议。 |
| [selftest-plugin.mjs](<selftest-plugin.mjs>) | 0.2.0 stateless 兼容路径的接线自检（显式 mode:'stateless'）。 |
| [entry-continuable.test.mjs](<entry-continuable.test.mjs>) | 默认 continuable 入口的 fake facade 测试：0 次直调、诊断、同专题沿用、pause/abort/complete/卸载边界。 |
| [entry-real-pool.test.mjs](<entry-real-pool.test.mjs>) | 默认入口 + **真** observer-continuation/真池（假 SDK/假宿主）端到端：completed、当轮新 nonce 进消息、0 次直调、同专题跨 revision 同 child 且 turn 递增、冷恢复完整成功；带 4 文件冻结 SHA 前后核验。 |
| [root-scope.test.mjs](<root-scope.test.mjs>) | 0.3.1 根范围/共存卸载测试（假宿主 + fake facade）：未配置保全局、显式 `[]` 零匹配、精确双根/其它根零观察、child 不算根、dispose 默认仅 scope 内 disarm、`disarmOnDispose:false` 零 disarm、goal 事件对未授权根不触池、身份路径隔离。 |
| [observe-only.test.mjs](<observe-only.test.mjs>) | 0.3.2 纯观察测试（假宿主 + fake facade）：continue/complete/pause/抛错/超时/下游 reject/下游抛错/消息对象不变/默认 control 仍生效/两种注册次序服务保留/卸载不 disarm/范围外 0 调用/身份隔离。 |
| [continuation.test.mjs](<continuation.test.mjs>) | 续接接线层的假宿主/假 SDK 测试（由包装维护者维护）。 |
| [expectations-regression.test.mjs](<expectations-regression.test.mjs>) | 按源预期编号验证失败、取消、额度字段不被改写和证据边界。未实现项显式跳过，不计通过。 |
| [cordis.patch.yml](<cordis.patch.yml>) | 补丁模板（出厂关闭）。 |
| [package.json](<package.json>) · [package.json.README.md](<package.json.README.md>) | 包元数据与字段说明。 |
| [PACKAGING.md](<PACKAGING.md>) · [pack.mjs](<pack.mjs>) | 可重建打包与清单校验。 |

运行环境：**Node >= 20.3**。`AbortSignal.any` 从 20.3 才加入；20.0/20.1/20.2 会直接不可用（不是 fallback）。

## 6. 自检（不需要宿主、不联网、不花 token）

```powershell
$node = (Get-Command node).Source
cd kernel\hosts\dsh\plugins\goal-observer
& $node selftest-core.mjs
& $node selftest-plugin.mjs
& $node --test entry-continuable.test.mjs
& $node --test entry-real-pool.test.mjs
& $node --test root-scope.test.mjs
& $node --test observe-only.test.mjs
& $node --test continuation.test.mjs
& $node --test expectations-regression.test.mjs
```

预期回归使用假宿主，不证明 AI 会自行建立 goal，也不证明真实宿主已加载观察者。
`entry-continuable.test.mjs` 用 **fake 续接 facade**：只证明入口默认把调用交给包装、0 次直调、诊断与边界；
⛔ 不加载真实 SDK、不建真实 child，**不代表真实池/宿主通过**。
`entry-real-pool.test.mjs` 用**假 SDK/假宿主 + 真** `observer-continuation.mjs`/`continuable.mjs`：它证明入口 +
真包装/真池在假 SDK 上的默认 pre-step 端到端（completed、当轮输出进消息、0 直调、同 child 跨 revision、turn 递增、
冷恢复），并在调用前后核验 4 个冻结文件的 SHA；⛔ 仍不加载真实 SDK、不连真实宿主，**不代表真实宿主/ws 通过**。
按专题续接观察者、H20 挂载四步与提问超时通道的**真实宿主**部分不在此旧架构插件中实现，测试会显式跳过。
统一入口 `python research.py selftest --plugins` 会发现这些测试（不跑 Python 阶段时请按上面命令逐个跑）。
Python 阶段失败时，插件阶段不会执行。

覆盖：正常 continue / complete（完成需证据）/ pause 拦截 / 失败继续 / 过时 revision / 用户暂停 / 用户改目标 /
用户停止 / 卸载 disarm / 不重复 `next` / 通知默认关闭与节流 / max-tokens 重问 / 同批次真人输入优先 /
已有观察者消息不重复 / 缓存 / 普通 goal 不介入 / 宿主读不到 goal 时 fail-open。
默认续接入口另有 fake facade 覆盖：默认走包装且 0 次直调、显式 stateless 旧行为、SDK/身份缺口诊断与 0 次数、
同专题跨 goal/revision 沿用同一包装、pause 中止在途并 park、用户停止原样传播、complete 先宿主后记录、卸载身份报告。

UI 插件的显示自检在 [`../goal-observer-ui/client.test.mjs`](<../goal-observer-ui/client.test.mjs>)。

## 7. 打包

见 [PACKAGING.md](<PACKAGING.md>)：`node pack.mjs` 生成 `dist/*.tgz` 与 `dist/manifest.json`；
`node pack.mjs --verify` 复核。⛔ 不提交 tgz，也不搬部署版的机器特定验收器。

## 8. 相对部署模块（0.1.3）的修正

读部署模块时发现并已用自检固化的问题：

| 问题 | 部署版行为 | 本版行为 |
|---|---|---|
| 解析候选提前放弃 | 第一个能解析成对象、但缺 `instruction` 的候选会立刻抛错，后面真正完整的候选不再尝试 | 失败记入 `lastError` 后继续尝试下一个候选 |
| 完成记录先于宿主落库 | 先 `session.append` 一条「观察者判定：complete」，再 `ctx.goals.complete`；宿主若因过时 revision/用户暂停拒绝，会留下看起来已完成的消息 | 先让 `ctx.goals.complete` 成功，再写完成记录；被拒绝时不写 |
| 通知节流是模块级、只记最后一条 reason | 多实例共享；A→B→A 会重发 A | 每个插件实例独立；最近 100 个 reason 内去重（FIFO），A→B→A 在 A 仍在窗口内时不会重发 |
| 通知带私有值 | 硬编码发送器路径、聊天 ID、话题、Python 解释器探测 | 完全参数化：`command` argv + 单一 `reason` argv；默认关闭；无私有值 |
| 后置读取失败被当成「已变化」 | 把读不到/关闭/abort 都折成 inactive，restore+reject；外层 driver 会把同一 active revision 判 blocked | `inspect()` 三态；`unknown` 保持已消费 decision 原样返回，只有确定 revision/phase/activation 变化才 reject |
| catch 里 restore 后再 next | 已认领的真人消息会再投递一次 | catch 不再 restore+next；读不到时返回已有 decision 或只 next 一次 |
| 卸载只跟踪非 goal 消息/进过 pre-step 的 agent | goal 轮只排队没进 pre-step 就卸载时 states 为空，前缀 active goal 留在 armed | 加载时用 `ctx.agents.list()`、`agent/created`、任何 `agent/inbox/inserted`（含 goal）都纳入 tracking；读 goal 失败明确报「未宣称已 disarm」 |
| complete 记录把 evidence 写两遍 | 指令里写一次、`依据：` 又写一次 | 指令只写「观察者判定：complete。」，evidence 只由 `依据：` 写一次 |
| 读取 goal 状态无兜底 | `ctx.goals.get` 抛错会冒泡成 pre-step 失败 | `inspect()`/初始 guard 包 try/catch，读不到就 fail-open |
| complete 缺二次证据检查 | 解析层保证，但后续改动可能放宽 | 调用 `complete` 前再检查一次非空 evidence |
| UI 缺原生渲染器直接 throw | 页面渲染崩掉 | 返回 `null` + 只 warn 一次 |
| UI 对畸形事件不设防 | `entries`/`data`/`content` 形状不对可能抛 | 全部形状容错 |

未搬入：部署版的飞书发送器、`live-probe*.mjs`、`integration-test-results.json` 等机器特定验收物。
需要安装包时用 `pack.mjs` 从源码重建（见 [PACKAGING.md](<PACKAGING.md>)）。

## 9. 未验证边界（⛔ 不要把自检当真实运行）

- **未在真实 DSH 宿主 + 真实模型上跑过**：本次交付环境把宿主与部署目录视为只读，且不联网。
- **默认 continuable 的真实链路未跑**：`entry-continuable.test.mjs` 用 fake 续接 facade，只证明入口把每轮
  交给包装、0 次直调、诊断/边界正确；`entry-real-pool.test.mjs` 用假 SDK/假宿主 + **真**包装/真池，证明默认
  pre-step 的 completed、当轮输出进消息、0 直调、同 child 跨 revision（turn 递增）与冷恢复，并在前后核验 4 文件
  冻结 SHA。它仍**不是**真实 SDK/真实宿主；真实 child 创建、同 childId 冷恢复、跨 pause/reload/父的真实行为
  尚未在真实池/宿主上验证。包装冻结后若需再改，必须先更新冻结 SHA 并重跑这条链。
- **纯观察模式未在真实宿主验证**（0.3.2）：`observe-only.test.mjs` 只证明该开关在假宿主上撤回了控制面副作用
  （不注入/不 complete/不写根诊断/不 provide/不覆盖 decision/卸载不 disarm）。它**不**证明真实 Cordis 里
  两代实例的注册顺序、真实 child 续接、真实模型延迟/成本、或「纯观察判定 = 控制实例判定」；
  `observeOnly` 每轮仍多一次观察模型请求，且**不能**作为完整控制一致性的证明。
- **共存/比较实例未在真实宿主验证**（0.3.1）：`root-scope.test.mjs` 只证明同一谓词在假宿主上收口了
  pre-step/tracking/goal 事件/dispose，以及 `disarmOnDispose:false` 不 disarm；它**不**证明两个真实实例在
  同一 `agent/pre-step` 瀑布里的注册顺序、哪一条指令最终生效、`identity` 双写竞态、或宿主刷新是否连带
  重载其它条目。共存实例必须独立 `identityPath`、不复用旧 `{at,lastError,topics}` 文件（会被判不可用）、
  不导入旧预算；这属于比较阶段，⛔ 不声称原 child 保持。
- **A3/H2 的源预期 skip 仍保留**：对应「真实宿主同 child、冷恢复、跨父」证据不足，不因入口接线就转正。
- 假宿主只复现本插件碰到的契约（事件顺序、CAS、chunk 协议、driver 瀑布），**不覆盖**真实 agent-loop 的
  取消传播、cordis scope 卸载排序、session 持久化/回放竞态。
- 通知**没有实际发送**（按约束不发送）；只验证了 argv、节流与失败不影响本轮。
- `complete` 成功后真实 driver 的 idle/checkpoint 行为未真机验证；自检只覆盖到 pre-step 返回 reject。
- **inject 只声明 native 必需服务**：`inject = ['agents', 'goals', 'llm']`。`sessions` / `subagents` 是续接运行时
  才需要的服务，**不放进必需 inject**——真实 Cordis（v4）对 inject 里每个服务都要求已 provide，缺任一就永远
  PENDING、apply 不跑（连显式 stateless 与诊断都做不到）。缺这两个服务时由续接创建失败路径给出明确诊断 +
  0 次直调并继续 goal 轮。真实 Cordis 加载层夹具见 evidence/round22（从已安装 app.asar 只读解出，不安装/不联网）。
- **卸载身份合并**：入口按包装 `dispose()` 返回的 `{confirmed, unconfirmed, settled, persisted, persistError}` 报告
  （`persisted` 是 `'ok'|'failed'`，`parkFor.persisted` 是 bool，不混用）；真实卸载/重载仍未跑。
- **配置生成器已接（此前的字段缺口已修，仍未在真实宿主验）**：`gen-profile-patch.mjs` 的 `buildObserver`
  现在透传 `identityPath`/`profileDir`/`maxTurns`/`maxHistoryChars`/`rootSessionIds`/`disarmOnDispose` 六项，
  并在 `mode=continuable` 且没给 `identityPath` 时默认写 `<workspace>/.autoresearch/goal-observer/identity.json`
  （绝对路径、项目隔离；⛔ 不落共享 profile、⛔ 不按 cwd/任意祖先/`DSH_PROFILE_DIR` 兜底）；
  `prepare_new_machine.py` 生成的条目也带同一份显式 `identityPath`，并可用 `--profile-dir` 透传 `profileDir`。
  但加载续接 SDK 仍必须显式绝对 `profileDir` / `DSH_PROFILE_DIR`；只有 `identityPath` 而没有 profile 根时保持
  `no-profile-root` 显式不可用（0 次直调 + 诊断，⛔ 不编造根）。**生成器/安装器仍未在真实 DSH 宿主上跑过**，
  所以「配置已生成」不等于「默认部署已整体可用」：默认身份根只证明有可确证的持久身份路径，不证明真实 child、
  真实 SDK 或真实模型（离线验收见 `tools/r98-observer-handoff-joint.test.mjs` 用例 A）。
- UI 只在 VM 里跑显示单测，**没有**在真实 Web GUI 里刷新验证 slot/CSS/交互。
- 宿主升级（`dsh-goal` / `dsh-goal-round-driver` / `agent/pre-step` 契约变化）后必须重跑自检并复核第 2 节。
