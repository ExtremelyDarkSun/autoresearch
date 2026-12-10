<!--
GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
PURPOSE: 提问转交薄桥（源码插件）的边界、依赖接口、配置、fail closed 行为、测试与启用顺序；并明确写出它现在为什么
        默认不能全链使用。
ORIGIN: install/dsh-communication/{question-bridge.mjs,topic-binding.mjs,question-bridge.test.mjs}（0.3.0 离线实现）
        + install/dsh-communication/README.md 的 §提问转交说明；移植时只改接线，不改语义。
CUMULATIVE-DELTA: 首版。⛔ 不含任何本机路径、实例项目名、聊天 ID 或历史读数；全部路径都相对本文件。
-->

# question-handoff —— 提问转交薄桥（Host 插件，源码交付、默认关闭）

在 `ask_user_question` 事件发生时，把**完整问题与全部选项**（原顺序、全部可选值）交给**原观察者**，
同时 GUI 仍然立刻弹出并**原样返回真人答案**；转交失败时把失败写明给主 agent 并派修。
本插件不注入提示词、不润色、不代答、不直发外部通知、不建第二个观察者。

> **状态：源码插件，出厂 `enabled: false`。**
> 它现在**已提供安装入口并通过离线自检，真实安装与加载未验；跨 lane 观察者接口未验前不能全链使用** —— 见下一节。⛔ 没有打开任何真实 profile，
> ⛔ 没有改现有插件注册器，⛔ 没有提交、没有联网。

## 一、装上前必须齐的三件事（缺一件就退化，但不会静默）

| 依赖 | 现状（本仓库实据） | 缺了会怎样 |
|---|---|---|
| ① 观察者接口 | 基线 `plugins/goal-observer` 只 `ctx.provide('goalObserver', { version })`，**没有** `questionHandoffApi` / `notifyQuestion`；跨 lane 新观察者服务尚待联合复试 | `questionHandoffApi !== '1'` ⇒ 真人提问时判 `service-missing`：主 agent 收到失败反馈 + 派修（**不阻断 GUI**）。这正是不能默认 enable 的原因 |
| ② 只读绑定 provider | `plugins/topic-binding` 已提供固定服务名 `topicBinding`（`{ boundTopics(root, sessionId) }`），需要显式 `workspaceRoot` / `databasePath` / `pythonExecutable` 三项绝对路径 | 服务缺失 ⇒ **明确失败** `binding-service-missing`（不转交、不派修、只告警一次）；**读库失败/超时** ⇒ `binding-read-failed` / `binding-read-timeout`。⛔ 都不当成「未绑定」，⛔ 不回退旧 install 路径 |
| ③ 真人来源判据 | 宿主 `user-questions/request` 的 payload **没有** `source` 字段（实测 dsh-user-questions 的 `ask()` 只传 `questions/signal/agent`），所以本插件用 `agent/pre-step` 进入批次里的 `message.source.kind` 推本轮来源 | 拿不到来源记录 ⇒ 桥 fail closed（不转交、不反馈）；自动轮（`goal` / 观察者指令 / 工具注入）里的提问一律跳过 |

所以正确的顺序是：**先有兼容观察者（`questionHandoffApi === '1'`）→ 再装载只读 provider → 才启用本插件。**
在此之前，本插件只作为源码与离线证据存在；生成器（`tools/gen-profile-patch.mjs`）对它的接线默认生成
`enabled: false` 模板（显式 `enabled: true` 会被**原样保留**，那是部署方的决定；见第五节）。

## 二、目录

| 文件 | 作用 |
|---|---|
| [`index.js`](<index.js>) | 插件入口：导出 `name` / `apply(ctx, config)`；只做接线（启用判定、日志、绑定服务取值、`agent/pre-step` 来源记录、注册监听） |
| [`handoff-core.mjs`](<handoff-core.mjs>) | 薄桥本体：作用域判定 + 来源判据、`notifyQuestion` 转交、receipt 结算/取消、失败反馈 + 派修、去重。纯接线，无模型调用 |
| [`handoff-scope.mjs`](<handoff-scope.mjs>) | 纯函数：会话 ID、根会话判定、项目路径前缀匹配、绑定服务解析、`source.kind` 读取与批次来源判定 |
| [`handoff-core.test.mjs`](<handoff-core.test.mjs>) | `node:test` 离线回归：源码用例逐条迁移 + fail closed / 配置归一化 / 作用域边界 / 绑定失败与未绑定区分 |
| [`r88-handoff-wiring.test.mjs`](<r88-handoff-wiring.test.mjs>) | **r88 专属接线回归**（假宿主）：真人提问→`topicBinding`→假 `goalObserver` 全链、来源判据、绑定失败三类、provider 失败关闭、生成器保留显式参数 |
| [`selftest-plugin.mjs`](<selftest-plugin.mjs>) | 接线自检（假宿主）：出厂关闭、空项目范围、缺绑定/读失败的明确失败、旧观察者的可见失败反馈与派修、可 JSON 安装的包结构 |
| [`selftest-gen-wiring.mjs`](<selftest-gen-wiring.mjs>) | 用**真实 CLI** 黑盒验证生成器接线：默认关模板、显式参数保留、缺/相对 `pluginPath` 被拒、目录自动补 `index.js` |
| [`cordis.patch.yml`](<cordis.patch.yml>) | Loader 补丁模板（出厂 `enabled: false` + `projects: []` 双保险 fail closed） |
| [`package.json`](<package.json>) / [`package.json.README.md`](<package.json.README.md>) | bundle manifest 与其文件头说明 |

## 三、事件语义（与源码实现一致，逐条可测）

1. **只在「本项目 + 根会话 + 真人轮次 + 当前有效绑定专题」动手**；其它会话/子会话/项目外/未绑定一律完全 `next()`，无提示、不改文本。
   绑定侧**缺服务/读失败/读超时**是例外：仍然完全 `next()`（GUI 不受影响），但会给出点名的可见失败说明，⛔ 不伪装成「未绑定」。
2. **GUI 优先且只一次**：同步绑定查询走原路径——判定完立刻调用且只调用一次 `next()`，并**原样返回** `next()` 的结果对象（含 `{pending:true}` 这种 timed 结构）；异步绑定（Promise）在 `bindingTimeoutMs` 内**有界等待**，超时按读超时失败处理（只告警一次），⛔ 不让卡住的 provider 冻住 GUI。GUI 不因转交失败而失败。
3. **完整问题与选项**：转交的是原请求的浅拷贝（`questions` 原顺序、全部选项、多选标记不动），另加 `forwardingRequestId`；⛔ 不改原 request。
4. **去重**：同一 `callId`（跨会话也隔离）只转交一次、只结算一次；legacy 无 id 时用 `WeakMap<原 request 对象, UUID>` 生成标识——同一实例稳定、独立重问仍然区分。
5. **答复/取消**：真人答复后对 receipt 调 `settle(answer)`（答案原样）；`ASK_ABORTED` / `ASK_CANCELLED` / 其它下游错误调 `cancel('aborted'|'cancelled'|'downstream-failed')` 并**原样上抛错误**，不吞成答案。
6. **timed 不等于取消**：`ASK_TIMED_OUT` 与 `{pending:true}` 都不当作用户取消，保留 receipt，等宿主原生 `source.kind='user-question-reply'` + `callId` + `outcome='answered'` 的迟到 `user/message` 再结算；保留期内没有真人答复则 `cancel('expired')`。⛔ 不把沉默当批准。
7. **失败才有反馈**：服务缺失、`notifyQuestion` 缺失、API 不符、同步抛错/异步拒绝、回执 `api` 不符 ⇒ 主 agent 可见 `followup`（`source.kind='question-handoff-error'`，不是 user、不触发 goal 轮次）+ `frameworkRepair.submit({wait:false})` 真派修；`followup` 不可用或 goal 暂停时退化为会话可见 notice，**不与 followup 同文双发**。⛔ 不写成「已转交」，⛔ 不 append 冒充已送达。
8. `receipt.ok === false`（观察者内部失败）由**观察者自己**反馈派修，本桥不重复。

## 四、依赖接口（三件，缺一件就退化，不会静默）

### 4.1 观察者：`config.observerService`（默认 `goalObserver`）

```js
ctx.provide('goalObserver', {
  questionHandoffApi: '1',                       // 不是 '1' 一律按接口不符处理
  async notifyQuestion(agent, payload) {         // 快速受理，不等模型
    return {
      api: '1', ok: true,
      id, sessionId, topicId, generation, observerKey, childId,
      settled, settle(answer) {}, cancel(reason) {},
    };
  },
});
```

`payload` = 原请求浅拷贝 + `forwardingRequestId`。转交本身会让观察者产生一次正常计费的回合——那是观察者开销，
本插件没有提示词/润色模型调用，也不把它归因成自己的用量。

### 4.2 只读绑定：`config.bindingService`（默认 `topicBinding`）——**只由宿主 provider 注入**

```js
// 本仓库 provider：plugins/topic-binding/index.mjs → ctx.provide('topicBinding', { boundTopics })
// boundTopics(root, sessionId) → [{ id, generation, session_id }]；读不出来就抛 TopicBindingReadError（带 .code）
ctx.provide('topicBinding', { boundTopics: (root, sessionId) => rows });

// 兼容的其它形状（函数本身 / bindTopics / bind / query 方法）也认，但缺省名就是 topicBinding。
```

- `root` = `config.projects` 里命中的那个项目根绝对路径；`sessionId` = 该会话 ID（provider 会校验 `root` 与它的 `workspaceRoot` canonical 相同）。
- 返回 `[]` = **未绑定**（静默不转交）；**抛错 / Promise 拒绝 / 超过 `bindingTimeoutMs`** = **读失败**（明确失败 + 失败关闭，⛔ 不降级成未绑定）。
  语义仍由 provider 拥有（谁生成 rows、怎么判代际/任期，本插件不猜、不复制 SQL）。
- **同步与异步都支持**：同步返回值 ⇒ 判定后立刻 `next()`（GUI 不等任何东西）；返回 Promise ⇒ 在 `bindingTimeoutMs`（默认 2000ms）内有界等待，超时告警一次。⛔ 不会无限阻塞 GUI。
- JSON 配置**不能携带函数**：`bindingService` 只能写服务名，函数/方法必须由某个插件或部署侧加载的模块 `ctx.provide`。
- 未提供 ⇒ 明确失败 `binding-service-missing`：完全 `next()`、不转交、只告警一次（不刷屏）、**不自动派修**。
  ⛔ 不兜底、不自己造绑定、不回退旧 install 路径、不加「加载任意模块」的配置面。

### 4.3 修复服务：`config.repairService`（默认 `frameworkRepair`）

`submit({ parent, input, wait:false })`；服务缺失或提交失败都如实反馈（第二条短消息），⛔ 不写死「已提交」。

## 五、配置字段（全部 JSON 可写；[`cordis.patch.yml`](<cordis.patch.yml>) 与生成器同此契约）

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `enabled` | boolean | `false` | 必须显式 `true`；`"true"`/`1` 一律按关闭处理 |
| `projects` | string[] | `[]` | 项目范围＝**绝对路径**前缀列表（可多个，最长前缀优先）。**相对路径（`.`、`..`、`sub/dir`）一律丢弃**：作用域不能随运行 cwd 漂移。**空 = fail closed：不注册监听器**，⛔ 不是「不限项目」 |
| `observerService` | string | `"goalObserver"` | 观察者服务名（见 4.1） |
| `bindingService` | string | `"topicBinding"` | 只读绑定服务名（见 4.2） |
| `repairService` | string | `"frameworkRepair"` | 修复服务名（见 4.3） |
| `retentionMs` | integer | `1800000` | 去重 / 反馈节流 / 迟到答复等待窗口；`<1000` 回落默认 |
| `maxEntries` | integer | `200` | 去重表上限；`<1` 回落默认 |
| `bindingTimeoutMs` | integer | `2000` | 异步绑定查询的有界等待上限；`<50` 回落默认。超时按读超时失败处理 |
| `logLevel` | `debug`\|`info`\|`warn`\|`error` | `"info"` | 只影响本插件日志 |

**三层 fail closed**：①未启用 ⇒ 不注册监听器；②启用但 `projects` 为空（或只有相对路径被丢弃）⇒ 不注册监听器（明确告警）；
③启用且有项目范围，但本轮不是真人发起的 / 绑定服务缺失 / 读失败 / 未绑定 ⇒ 不转交；其中真人轮次的绑定侧缺失与读失败会给出可见失败说明。

### 安装路径：优先生成器，⛔ 不按包名解析

本包是 `private`，**未打包、未发布**，所以「按包名装」在多数部署里解析不到。因此：

- **首选**：用 `tools/gen-profile-patch.mjs` 生成 —— 它按部署参数里的 `pluginPath`（本地源码**绝对路径**）写出该机器上真实的
  `name: '<绝对目录>/index.js'`；给目录时会自动补 `/index.js`。
- **手工装**：[`cordis.patch.yml`](<cordis.patch.yml>) 里的 `name: '<ABSOLUTE_PLUGIN_DIR>/index.js'` 是**占位符**，
  必须替换成这台机器上本插件目录的绝对路径；⛔ 不要把它当成可发布的包名，也不要照抄成 `@autoresearch/dsh-question-handoff`。
- 这条模板只用于人复核后由安装器装载，⛔ 不写 profile、⛔ 不自动生效。

### 生成器接线（`tools/gen-profile-patch.mjs`，本目录只当黑盒测试）

- 必须给 `plugins['question-handoff'].pluginPath` = **本地源码绝对路径**；给目录时生成器自动补 `/index.js`。
- 生成的 `name` 是该绝对路径（照顾到上面的私有包事实），不是包名。
- 缺省生成 `enabled: false` + `projects: [<deployment.workspace>]` + 三个默认服务名（`bindingService` 现在是 `topicBinding`）。
- **显式参数原样保留**（不再静默丢弃）：`projects` / `observerService` / `bindingService` / `repairService` / `retentionMs` /
  `maxEntries` / `bindingTimeoutMs` / `logLevel`；非法值（相对 `projects`、空服务名、过小阈值、非白名单 `logLevel`）直接 exit 1。
- 显式 `enabled: true` 会被**原样写进 patch**（是否启用是部署方的决定，人工复核后才装载）；缺省仍是 `false`，⛔ 生成器不替用户启用。
- 同批还会按需生成 `topic-binding` 条目（三项路径必须由部署方显式给绝对路径，出厂 `disabled: true`）与
  `goal-observer.questionHandoff`（缺省 `enabled: false`，`workspaceRoot` 显式、`bindingService` 默认 `topicBinding`）。
- 生成 ≠ 生效：生成器只输出给人复核的片段，⛔ 不写 profile、⛔ 不安装。

## 六、自检与离线测试（不联网、不花 token）

```powershell
node --test plugins\question-handoff\handoff-core.test.mjs     # 29 项：迁移用例 + fail closed/配置/作用域/绑定失败区分
node --test plugins\question-handoff\r88-handoff-wiring.test.mjs # 14 项：r88 假宿主全链 + 来源判据 + provider/生成器接线
node plugins\question-handoff\selftest-plugin.mjs              # 14 项：接线层（假宿主）
node plugins\question-handoff\selftest-gen-wiring.mjs          # 11 项：真实 CLI 生成器接线
```

覆盖要点：真人提问→`topicBinding`→观察者只转交一次且答案原样 settle；自动轮（`goal`）与无来源记录一律跳过且不打扰；
请求自带 `source` 时以它为准；未绑定静默、缺服务/读失败/读超时**明确失败且不派修**；不查旧 `questionHandoffBindings` 服务名；
provider 缺配置 0 次 provide、合法配置只 provide 一次且服务冻结只含 `boundTopics`；观察者旧版/API 不符/同步抛错/异步拒绝时
「GUI 答案原样 + 可见失败反馈 + `wait:false` 派修」；修复服务挂住时先反馈「正在提交」不被阻塞；`next()` 在 notify 返回前已调用且只一次；
答复先到/后到都只 settle 一次；`ASK_CANCELLED`/`ASK_ABORTED` 才 cancel；timed 超时不 cancel；同 callId 去重、legacy 独立重问区分、
跨会话同 callId 隔离；goal 暂停不 followup；服务名可配置；生成器默认关闭 + 保留显式工作区/模型/模式参数。

## 七、启用顺序与回滚

1. 观察者升级到提供 `questionHandoffApi === '1'` + `notifyQuestion` 的版本，并在目标环境验一次真实转交（跨 lane 联合复试）。
2. 装载 `plugins/topic-binding` provider，三项路径填**显式绝对路径**；先用只读查询核对它会返回哪些专题。
3. 在部署参数里填 `pluginPath` 与 `projects`（项目根绝对路径），用生成器产出 patch → 人复核 → 安装器装载 → 重启宿主。
4. 首次真实提问取证：GUI 弹窗正常、答案与工具返回值逐字一致、观察者收到完整问题与选项、receipt 结算；失败则按反馈修复，**不把反馈当「已恢复」**。

回滚：把该条目改回 `enabled: false`（或不装载）即可；本插件不写任何持久状态（去重表只在进程内存，重启即清）。

## 八、边界

⛔ 不直发任何外部通知、⛔ 不建替代观察者池、⛔ 不代答、⛔ 不改写问题与选项、⛔ 不把失败反馈写成「已转交」、
⛔ 不自动绑定专题、⛔ 不写 profile、⛔ 不改现有插件注册器、⛔ 不含本机路径或实例项目名。
