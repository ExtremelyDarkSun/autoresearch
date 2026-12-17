<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:28 +08:00）
LAST-EDIT: DSH 子 agent，2026-12-04 +08:00：0.3.0 **离线实现、未部署** —— 新增提问转交薄桥（§15.10）；新增 entry-0.3.0.mjs、补丁 id 改 communication-question-bridge、包版本 0.3.0；沟通提示词与用量计量不变。未热加载、未真实取证，不写成已生效。
PURPOSE: 沟通插件的触发范围、安装、用量解释、验证与回滚入口；0.3.0 另含提问转交桥的实现边界与部署顺序。
ORIGIN: none。
CUMULATIVE-DELTA: 2026-12-04（0.3.0）：新增 question-bridge.mjs —— 当前有效绑定专题的主会话在 `user-questions/request` 事件发生时，把完整问题与完整选项（原顺序、全部可选值）交给原观察者 `goalObserver.notifyQuestion`（要求 `questionHandoffApi='1'`）；GUI 仍立刻 `next()` 一次并原样返回真人答案；服务缺失/API 不符/notify 抛错时用主 agent 可见的 followup + `frameworkRepair.submit(wait:false)` 反馈，⛔ 不直发飞书、⛔ 不代答；legacy 无 callId 用 WeakMap 生成 `forwardingRequestId`。**本节只记录离线实现与测试；未部署、未热加载、无真实事件取证。** 此前 2026-12-02（0.2.0 验收收尾）：部署状态改据实 —— 离线 5 文件 27/27、阶段 B 57/57、`setBundleEnabled` 一次 `application=applied`、Host active 入口改为 `include:communication-topic-gate`（旧 `include:communication` 已删）、wire `schema=2` / 检查点 `ver=2`；本会话无绑定 ⇒ `topicBound=false` / `eligible=false` / 界面 root=0，历史 `seq 1217` 注入与 turn 18–22 计数保留；入口 `communication-topic-gate` / `entry-0.2.0.mjs`；0.1.1 历史证据不改写。此前：2026-12-02（作用域收紧）：注入范围由「本项目所有主会话」收紧为「本项目 + 确认主会话 + 当前有效绑定专题」三者同时成立 —— 绑定复用 `install/dsh-status-review/binding.mjs` 的 `boundTopics`，每次请求装配重新查，无绑定或读库失败不注入、⛔ 不自动绑定专题；历史注入与用量证据保留、⛔ 不倒写成从未触发；安装段另写明**依赖仓库内相邻模块 `../dsh-status-review/binding.mjs`，迁移须连同 `install/dsh-status-review/` 一并保留，只拷贝本目录不算完整安装**；投影里的 `bound` / `topicBound` 只作**当前 DB 快照**（不当作历史事实、不作注入依据）。代码 `0.3.0`，提示词正文仍 `1.0.0`、注入估算仍 233、无新润色调用；0.2.0 / 0.1.1 的页面验收是各自版本的版本证据。
-->
# 主 agent 沟通插件

本插件让主 agent 使用当前会话背景决定何时沟通、先讲什么、需要补哪些背景。批准的行为要求以框架预期 §15.7（旧版引用，参见[公开版相关说明](<../../../contracts/framework_expectations.md>)）为准。这里仅维护实现与验收。

## 实现与范围

[提示词](<prompt.mjs>)通过 DSH 原生 `systemPrompt.section` 注册为一个固定贡献项。【读码与离线测试】注入条件是三者同时成立：**本项目**（bundle 补丁的 `config.projectRoot`）· **确认的主会话**（不是子会话、不是兄弟项目）· **该会话当前有效绑定的专题**。绑定直接复用 [binding.mjs](<../dsh-status-review/binding.mjs>) 的 `boundTopics`（精确 `sessionId` · leader / generation 为当前代际 · `open` 且未结束的任期 · 专题 `active` / `paused`），不另立一套；每轮请求装配都重新查 —— 绑定、解绑、交接随下一次请求生效，不沿用上一轮结论。无绑定、库不在项目内、读库或解析失败一律当作没有绑定：不注入，也不自动 `claim` / `recover`。其它项目、子会话、只在聊天里讨论过专题、有历史绑定但任期已结束或专题已关闭的会话都不触发。上下文判断由主 agent 完成，不重复读取规则文档，不另调模型改写，不在系统前缀内加入日期、轮数或用量。

当然，0.3.0 另有一个独立的[提问转交薄桥](<question-bridge.mjs>)：它不注入提示词、不润色，只在 `ask_user_question` 事件时把完整问题与选项交给原观察者。观察者收到后可能正常跑一次计费回合；那属于观察者开销，不是本插件新增的提示词/润色模型调用，本插件也不把它精确归因或显示成自己的用量。

DSH 没有最终答复提交前的改写接口。此实现依靠主 agent 遵守提示词，不强制删除消息，不伪装原生静默能力。模型是否持续做出符合要求的判断，仍需通过实际使用观察。

作用范围由 [bundle 补丁](<cordis.patch.yml>) 的 `config.projectRoot` 明确限定 —— 那只是项目层条件；项目之内还要满足上面的「主会话 + 当前有效绑定专题」才会注入。迁移到另一台机器时，先在仓库源补丁中改为新项目的绝对路径，再交管理器安装；不手改 profile。安装到本机其它路径不会自动扩大范围。

## 用量怎么看

每轮结束处的“沟通插件用量”默认折叠。以下口径分开显示：

| 项目 | 含义与限制 |
|---|---|
| 每次注入文本 token 估算 | 【读码】与 DSH 原生估算相同，按约 4 字符/token 的启发式；中文可能明显低估。只算文本，不含消息封装；不是选中模型的精确 tokenizer 结果，也不是独立账单，不乘步骤数凑累计费用 |
| 本轮相关请求原生计量 | 【读码】复用原生 `turn-tail` 的严格聚合：未缓存输入、输出、缓存读、缓存写、推理分别显示；缺项写未知，真实 0 保留。三项输入齐全才显示输入合计；整轮总量不能归因给本插件 |
| 注入证据与日志计数 | 只有 `system/message` 中确有完整插件正文才展示；证据前事件不计。模型响应、日志步骤、显式重试分别列出，步骤不等于已发出的请求 |
| 额外模型调用 | 仅指本插件的**沟通提示词/润色**路径：没有模型后端或润色请求，设计与代码均为 0；主 agent 正常请求仍会计费。⚠️ 0.3.0 的提问转交桥会把问题交给**原观察者**，观察者因此可能多出一次正常计费的回合——那是 observer 的开销，不是本插件的提示词或润色调用；本插件的用量界面不新增该项计量，也不把它精确归因到本插件 |
| 插件新增输出、缓存影响与金额 | 未做有无插件对照，无法精确归因，显示未知；缺模型定价时不估造人民币或美元 |

缺失用量显示未知，真实零值保留为 0。估算值不能证明节省比例。稳定提示词可能被供应商缓存，但本插件不能保证命中，也不能承诺零 token。

用量界面只注册原生 `conversation.chat.turnTail` 子插槽，通过标准 `useProjection` 读本插件投影、通过 `useChat` 取原生本轮 `tokenUsage`，保持原生回合按钮与其它尾部扩展。界面是只读视图，不把费用塞进研究报告正文，不新增会话日志事件类型。[用量投影](<usage-view.mjs>)按 session 独立初始化、按 turn 分行、按事件 seq 防止重复计数；provider 的 request/attempt 关联和冲突检查由 DSH 原生 `deriveTurnTokenUsage` 完成。客户端直接读其结果，不再累加 provider 字段；缺少可核验 usage 时保留未知。历史会话没有注入证据时不显示插件用量。

## 安装与验证

在现有应用的“插件”页安装本地 bundle，输入以下目录并启用：

```text
<WORKSPACE_ROOT>\install\dsh-communication
```

⚠️ **依赖仓库内的相邻模块**：绑定判据来自 [../dsh-status-review/binding.mjs](<../dsh-status-review/binding.mjs>)（`boundTopics`），本插件按仓库本地 link 安装、直接复用它。迁移或复制安装时必须**连同该模块所在的 `install/dsh-status-review/` 一起保留**；只拷贝 `install/dsh-communication/` 一个目录、或把它单独搬到别处，⛔ 不能称作完整安装 —— 缺该模块就无法完成绑定查询，此时不得按「没有绑定就全量注入」兜底（那等于悄悄退回旧范围）。

自动化安装使用同一公开管理器 `pluginManager/installBundle`；参数是命名对象（不是数组）：

```json
{
  "spec": "<LOCAL_ROOT>\\<WORKSPACE_NAME>\\install\\dsh-communication",
  "options": {
    "enabled": true,
    "registry": "https://registry.npmjs.org",
    "approvedBuilds": []
  }
}
```

安装后核对 `application=applied` 与插件项 active。`restart-required`、`failed`、`overridden` 均不能写成已生效。刷新现有 GUI 页面验证客户端；不启动另一个 Web 服务。

已安装 bundle 的启用与停用使用管理器 `pluginManager/setBundleEnabled`，参数为 `{ "name": "@local/dsh-communication", "enabled": true }`（停用改为 `false`），或使用“插件”页对应开关。重复安装同一已链接的本地包可能返回 `ambiguous-install`；该次操作不能记为更新成功。

离线检查：

```powershell
node --test install/dsh-communication/*.test.mjs
```

实际验收还要确认：目标主会话装配包含固定指令；子会话、其它项目以及**当前未绑定专题的主会话**没有该项（绑定判据见「实现与范围」）；真实页面能折叠/展开用量；缺失数据保持未知；刷新和重新打开会话不损坏日志。离线接线测试不能证明实际沟通质量改善。

## 部署与验收状态

### 0.3.0 提问转交桥（2026-12-04，已实现、已加载；真实送达未验证）

**状态（主会话实测）**：完整离线回归 46/46 通过，真实桥与真实观察者服务的离线联调通过（池、模型与发送器为替身）。先经公开自修入口加载观察者 `0.2.10-question-handoff` / API `1`，再由公开 `pluginManager/setBundleEnabled` 加载本桥；返回 `application=applied`，随后查询实际活动入口为 `include:communication-question-bridge` / `entry-0.3.0.mjs`，旧入口不再活动。**尚无真实绑定会话提问或飞书送达证据**；没有为验收自动绑定、制造提问或发送飞书。观察者自修判词为 `loaded-unproven`，不写成恢复。管理器仍报告既有 `remote-agent/remote_write` output schema 警告，未在此任务修复。原提示词与用量展示行为不变。

**做什么**：主会话调用 `ask_user_question` 时宿主发出 `user-questions/request`。本桥以 `{prepend:true}` 注册，先于 Web answerer：

1. 只对「本项目 + 主会话 + 当前有效绑定专题」动手（复用 `topic-binding.mjs` 的 `sessionIdOf` / `queryBoundTopics`，无 TTL、每次事件重查）。未绑定 / 读库失败 / 子会话 / 其它项目一律只调用 `next()`，不改文本、不拦截、不提示。
2. 先启动转交（不等待），随后**立刻且只调用一次** `next()`，并原样返回 `next()` 的结果对象：GUI 当场显示、真人答案逐字不变、不代答、不因超时批准。
3. 转交调用 `goalObserver.notifyQuestion(agent, payload)`：要求 `goalObserver.questionHandoffApi === '1'`；payload 是原请求的浅拷贝（`questions` 原顺序、全部选项、多选标记不动），另加 `forwardingRequestId`（优先 `request.wait.callId`/已有 id；legacy 无 id 时用 `WeakMap<原 request 对象, UUID>` 生成，同一实例去重、独立重问仍然区分）。
4. 回执 `receipt` 语义：`receipt.ok` 只表示**受理**，不等于送达；真人答复到达后调 `receipt.settle(answer)`，GUI 取消/拒绝时调 `receipt.cancel(reason)`，同一 receipt 只结算一次。
5. 只有**服务级**失败由本桥反馈：服务缺失、`notifyQuestion` 方法缺失、`questionHandoffApi` 不为 `'1'`、`notifyQuestion` 同步抛错/异步拒绝、回执 `api` 不符。反馈走主 agent 可见的 `agent.followup`（带 `source.kind='communication-question-error'`，不是 user、不触发 goal 轮次），并 `frameworkRepair.submit({wait:false})` 真派修复；followup 不可用或 goal 暂停时退化为会话内可见 notice（不 append 冒充已送达，也不唤醒暂停的 goal）。`receipt.ok=false` 属观察者内部失败，由观察者自己反馈派修，本桥不重复。
6. 边界：⛔ 不直发飞书、⛔ 不加第二个观察者池、⛔ 不自动绑定专题、⛔ 不把反馈写成「已转交」；失败反馈不改变真人答案，也不构成批准。

**接口依赖**：最终接口由观察者提供 —— `goalObserver.questionHandoffApi==='1'`，`async notifyQuestion(agent, request) => receipt`（快速受理，不等模型），receipt 至少含 `api/ok/duplicate/id/topicId/observerKey/childId/settled/settle/cancel`。**部署顺序：先更新观察者到提供该接口的版本，再启用本桥。** 旧观察者（0.2.9）没有该接口；先启新桥会在每次提问时判失败并派修，等于制造生产故障，所以观察者未更新前不启用桥，也不改维护闸或停别的 goal。

**版本与入口**：代码 `0.3.0`；入口 `entry-0.3.0.mjs`（`index.js?v=0.3.0`，core/usage-view/question-bridge 同版本 query，穿过 Host ESM cache）；补丁入口 id 改为 `communication-question-bridge`，一次 reconcile 删除旧 `communication-topic-gate`。沟通提示词正文、`policyVersion`、注入估算和用量投影均**不变**。

**离线证据**：[测试文件](<question-bridge.test.mjs>) 19 项 + 本目录既有 27 项，共 46/46 通过、0 失败、0 取消（命令 `node --test install/dsh-communication/*.test.mjs`，2026-12-04 实测）。覆盖：未绑定/读库失败/子会话/其它项目完全 `next()`；服务缺失/API 不符/同步抛错/异步拒绝的可见反馈与 `wait:false` 派修；修复服务挂住时先反馈「正在提交」不被阻塞；GUI 在 notify 未返回前已 `next()` 且只一次；答复先于/后于 receipt 都只 settle 一次；timed 的 `ASK_TIMED_OUT`/`{pending:true}` 都不当取消，等宿主原生 `source.kind='user-question-reply'`+`callId`+`outcome='answered'` 的迟到答复再 settle；`ASK_ABORTED`/`ASK_CANCELLED` 才 cancel；同 callId 去重、legacy 重问区分、跨会话同 callId 隔离；goal 暂停不 followup。**这些只证明离线接线与错误路径，不能证明真实转交成功**；真实验收要等观察者接口落地后按 §15.10.3 用真实事件取证。

**改前件**：archive/README_20261204_改前_提问转交桥.md（未收录的原项目材料：`archive/README_20261204_改前_提问转交桥.md`）（改前 6 个文件的逐字副本与 sha256；本轮起点的 0.2.0 字节）。

### 0.2.0 作用域收紧（主会话 + 当前有效绑定专题）

【实测·2026-12-02】0.2.0 已实现并部署验证；结果与限制如下，唯一证据来源是下面链接的原始产物，本节不复述过程。

- **离线**：5 个 0.2.0 测试文件 **27/27 通过 · 0 失败 · 0 取消**，exit 0；客户端显式要求 wire `schema=2` 且 `topicBound=true`，旧 v1 / 缺标记一律不显示（TAP 输出（未收录的原项目材料：`../../temp/communication_topic_binding_tests.tap`） · 测试证据 JSON（未收录的原项目材料：`../../temp/communication_topic_binding_test_evidence.json`），含源码逐文件 sha 与改前件 manifest）。
- **部署**：官方 `setBundleEnabled` **一次**返回 `application=applied`；Host 实际 active 入口为 `include:communication-topic-gate`，旧 `include:communication` 已被 reconcile 删除（`oldRow=null`）；`package.json` 版本 `0.2.0`，wire `schema=2`，持久检查点 `ver=2` / `state v=2`（manager 返回（未收录的原项目材料：`../../temp/communication_binding_verify_stageA_deploy_manager.json`） · 阶段 B 明细（未收录的原项目材料：`../../temp/communication_binding_verify_stageB_final.json`））。
- **本会话真实结果**：阶段 B **57/57 通过 · 0 失败 · 0 pending**；真实本主会话 `boundTopics=[]`，`wire.topicBound=false` / `eligible=false`。重载后 `seq 2386` 当前模型上下文的 `system/message`（8,924 字）**不含**插件完整正文或指令块；历史 `seq 1217`（turn 18）逐字 932 字正文仍在日志，旧 turn 18 / 19 计数保留（现为 18–22）。`injected=false` / `injectedEvidenceSeq=null` 是当前证据被 `replace` 后的正确结果，不能据此否认历史。
- **界面**：本轮无绑定，真实既有 GUI 刷新前后 `usage` 根容器都为 0，原生 turn-tail 与按钮各 1，`console error` / `pageError` / `slot entry crashed` 均为 0；服务端 wire 已是 v2，不是客户端拒绝旧 v1 造成的假阳性。
- **口径与限制**：绑定正例、解绑 / 重绑、子会话与其它项目排除来自**临时 SQLite 离线夹具**（夹具在系统临时目录、真实 `topics.sqlite` 字节未动），⛔ 不写成「全部真机正例实测」；本轮未给其它会话造请求、未改任何绑定。实际客户端响应已核实包含新显示条件（`schema=2` 且 `topicBound=true`），响应正文与磁盘 `client.js` 一致，仅多 Loader 追加的尾行，详见客户端响应证据（未收录的原项目材料：`../../temp/communication_client_served_verify.json`）。manager 返回里另有**既有** `remote-agent` 的 `remote_write` output schema 警告，原样留档、未处理 —— 不能笼统说整个 profile 健康。
- **提示词与计量**：正文仍 `policyVersion 1.0.0`、932 字、按启发式估算 233 token/次，`extraModelCalls=0`；代码版本 `0.2.0`。
- **入口**：宿主入口 id `communication-topic-gate`，模块入口 `entry-0.2.0.mjs`（导入带 `?v=0.2.0`，避开 ESM 旧模块缓存）；旧 `include:communication` 只留在 0.1.1 历史证据里，不改写。
- 不因本节新增审批、台账或研究设计；绑定只决定「要不要注入」。改前件（本轮起点）：archive/README_20261202_1825_改前_作用域限绑定专题.md（未收录的原项目材料：`archive/README_20261202_1825_改前_作用域限绑定专题.md`）（7,115 B · sha256 `30CD074688A6B3297A34128D7FC20E71351502CF4AA08B110643BBDC06B41B3C`，逐字副本，末尾只加一行 `SUPERSEDED-BY`）。

### 0.1.1（限制收紧之前）的验收 —— 此前版本证据

⚠️ 下面三条是**旧范围（本项目所有主会话）下的真实历史**：它们证明注入、用量块与页面交互确实发生过，不能被本轮收紧倒写成从未触发；它们也不是 0.2.0 的验收结论。

【实测·2026-12-02】官方管理器安装返回 `application=applied`，Host 项 `include:communication` 为 active；真实 Host 检查（未收录的原项目材料：`../../temp/communication_host_verify.json`）确认本主会话已出现完整指令的注入证据，文本 932 字符、按上述方法估算每次 233 token。最终离线回归 6/6 通过，覆盖固定贡献项与停用、主会话和项目范围、事件去重与轮次隔离、未知和零值、原生子插槽，以及真实 Turn 对象传参。

【实测·2026-12-02 18:02 +08:00】完整页面验收（未收录的原项目材料：`../../temp/communication_gui_verify_full.json`）通过：现有 GUI 加载客户端 rev `a5413a639896`，已完成轮次的用量块默认收起、可展开和再次收起，刷新并重新打开本会话后仍在且保持收起。原生回合尾部与按钮保留，`console error`、`pageError`、`slot entry crashed` 均为 0。客户端使用原生子插槽，并正确读取其传入的 Turn 对象中的轮号。

同次页面实测显示每次注入约 233 token 的启发式估算，原生本轮未缓存输入为 2,041,508、输出为 53,996；这两个数是整轮原生计量，不是插件增量。该轮原生聚合未提供缓存读、缓存写和推理项，界面均显示“未知”，没有根据其它总量补数。原生回合尾部在 `turn/end` 后生成；正在运行的轮次尚无该尾部时，不提前造用量块。

主会话真实注入已验证；子会话与其它项目的排除目前是离线测试证据。精确 tokenizer 计数、插件导致的输出或缓存变化与金额均未知。沟通质量改善仍待实际使用观察。上述均为 0.1.1 的读数；0.2.0 的绑定专题条件另见本节「0.2.0 作用域收紧」，两者不互相替代。

## 回滚

通过官方管理器停用 `@local/dsh-communication` bundle，再刷新页面。已进入会话历史的提示词仍可能留在模型上下文中，停用不撤销历史；新建会话才是干净的关闭对照。不直接删除用户会话，不改研究结果。
