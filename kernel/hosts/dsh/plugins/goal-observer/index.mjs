// GENERATED-BY: portable synchronization (DSH agent, 2026-11-13 +08:00)
// CUMULATIVE-DELTA: 2026-12-18（framework-defect 修复，仅 error 回合一处）：续接调用以「子会话未完成：error ...
//   」失败（观察回合/模型失败）时，按 H6「观察者模型失败继续宿主原有自动轮」处理：本轮无观察者指令照常跑，
//   不计数失败、不派 frameworkRepair、不写 goal-observer-error 诊断；池的既有失败收尾（retire/换人）不变，
//   下一轮照常续接/新建。⛔ 不改权限、不改 completed/max-tokens/strict-hold 判据、不把 error 回合输出当回答。
// CUMULATIVE-DELTA-PREV: 2026-12-17（framework-defect 修复，仅空回答一处）：续接子会话正常结束但没有文本回答时，
//   在同一 child 上重问一次（重问提示写明空回答 / 写进 reasoning 通道）；仍为空则按「本轮无观察者指令」fail-open：
//   不计数失败、不派 frameworkRepair、不发飞书、不 append goal-observer-error、不 reset/换人。⛔ 不改权限、
//   不改 stopReason 判据、不把 reasoning 块当最终回答。
// LAST-EDIT: 2026-12-16（R003）：观察输入从根会话 cwd 的专题目录只读 STATUS.md / TOPIC.md 最新节，作为 topicState 提供给观察者；缺失/不可读时如实标 unavailable，不改变权限、goal 状态与插件控制面。
// PREVIOUS-LAST-EDIT: 2026-12-15（逻辑启停门）：通过 workspaceScope.isPluginEnabled 动态检查 goal-observer/communication；
//            在途结果按 pluginEpoch 作废，停用时中止观察、推进 generation、清 cache、作废等待中提问；
//            可选 workspaceScope.onPluginChange 在开关变化/撤销时立即复核在途状态（未注入则等检查点）；
//            不注入/不派修/不直发/不改 goal，next 仅一次，重新打开后新代恢复观察；旧式无动态函数的 workspaceScope 保持原行为。
// PREVIOUS-LAST-EDIT: 2026-12-15（repair 共用派修接线）：观察者内部故障仅在归属/作用域/active+armed/代际仍确认、非暂停/解绑/取消/关闭/空答/授权时，
//            经 repair-dispatch.mjs 调 frameworkRepair.submit({parent,input,wait:false}) 一次并短有界等提交回执；失败/未确认不报成功不重派，
//            有真实 requestId 只给 framework_repair action=status 查询口径（ready 不等于 recovered）；回执期间卸载/换代会话不再投递迟到记录；
//            next 仍恰好一次、fail-open、原 host 契约与人类控制不变，⛔ 不扩展权限/不恢复 goal。
// LAST-EDIT: 2026-12-12（r404 H12）：lifecycle 自按实际 options 复算 unparsed 分类并贯通 record/view/
//            事件/notice；askNotice 新增 unparsed-conservative 文本分支与 source.unparsedOptions（仅 >0）；
//            ⛔ 不做 payloadTruncated / card / text fallback，⛔ 不改发送器协议、submit 优先与 allowed=false，
//            普通 ask 旧 source/事件/投影形状不变。
// LAST-EDIT: 2026-12-12（r381 lossless JSON）：H15 聚合作废提示的 source 只**省略值 === undefined 的可选键**
//            （真实 `askNotice.source` 没有 `round`，缺戳/旧 source 也可能没有 goalId / revision）：真实 SDK
//            `session.append('user/message')` 用 `snapshotJsonValue` 做 lossless 校验，任一 undefined 键会让
//            整条提示被拒、turn 报错、提示进不了 provider request。已定义值（含 null / 字符串 / 数字 round）
//            原样保留，⛔ 不发明 goalId/revision 默认值，⛔ 不改 consume 资格、同步 commit 窗口、真人保真语义。
// LAST-EDIT: 2026-12-12（r345 H13）：ownAsks 的 send 薄接线第二个参数 onReceipt —— notifier 首个 Promise 结果
//            不变，settle 后的迟到 close/error 经显式 callback 交给 lifecycle 精确路由/本地记账/audit；
//            不改 submit/restart 策略、不改 card/fallback、不改 PLUGIN_VERSION（仍 0.3.5，父统一升 0.3.6）。
// LAST-EDIT: 2026-12-12（r350 H15）：队列消费前的超时结论过滤从「静默 drop」改为**消息级作废留痕** ——
//            失效的本插件 `goal-observer-ask-timeout` 逐条写 `ask-voided` 审计事件（复用既有
//            `agent.session.append('goal-observer/ask-event', …)`）+ 末尾追加一条聚合提示（source.kind 仍是
//            `goal-observer-error`，⛔ 不是真人消息/批准）；资格仍只认 `consumeTimeout(source)===true`，
//            ⛔ 不动 ownAsks / ask-lifecycle / notifier / instance-epoch 检查；事件 outcome 固定
//            `{allowed:false,continueWork:true,selectedOption:null}`，旧 allowed 只记 `originalAllowed`；
//            落盘失败只 warn 一次（不 throw/retry/声称已落盘），⛔ 不让审计异常放回 stale 原消息；
//            **同步 commit 窗口**：筛选 / consumeTimeout / 组装返回都在 `await next()` 之后的同步窗口完成，
//            审计 append 是 fire-and-forget（⛔ 不在 consume 与交付之间插入 await —— 否则期间真人输入 /
//            goal 换 revision 会让已 consume 的有效结论在交付时已失效却仍交给模型）；
//            真人/别来源消息一字不动；observeOnly / 未授权根零改动。⛔ 不 resume / 不重发。
// PREVIOUS-LAST-EDIT: 2026-12-12（r324 ask-contract）：ownAsks 把 ask 元数据（submit/restart/requiresHuman/kind）交给
//            ask-lifecycle，超时与送达失败结论的 source 显式带 verdict/allowed/continueWork/selectedOption/delivery，
//            通知文本按 verdict 区分；新增只用于离线测试的 __setObserverTimers（生产仍是 setTimeout）。
// PREVIOUS-LAST-EDIT: 2026-12-11（0.3.3）：PLUGIN_VERSION 升 0.3.3；DEFAULT_POLICY 代答边界随 observer-core 对齐现行裁定（只剩平台线上提交不能代答）。
// PREVIOUS-LAST-EDIT: 2026-12-11：接入严格文本回执、独立提问等待、待回答反馈和旧超时消费前过滤；仅离线验证。
// PREVIOUS-LAST-EDIT: 2026-12-10 02:35 +08:00（`Get-Date` 实测；scope-round51）：非 passive 的 goalObserver provide 冲突改为 fail closed
//            （清 provider/queue 后抛 GOAL_OBSERVER_SERVICE_CONFLICT，不注册 pre-step/goal 监听、不写 identity）。
//            （普通观察轮与提问转交轮按专题 FIFO；排到后重核）；continuationHold 补 DELIVERY_UNKNOWN；
//            卸载先取消/关闭队列再 closeContinuation。⛔ 不改 pool/wrapper/queue/protocol/notifier 的实现。
// LAST-EDIT: 2026-12-09（0.3.2 纯观察接入）：新增严格 boolean observeOnly。true 时仍做自己的续接/直调观察与身份续接，
//            但**只观察**：不注入指令、不 complete/pause、不写根会话诊断、不 notify、不 provide goalObserver、
//            不拒绝/覆盖下游 decision（next 只调一次，对象/异常原样返回）；卸载只停/挂自己的 child，绝不 disarm 根。
//            ⛔ 不发明共享仲裁、不改旧已加载模块、不改 native goal 预算；默认省略 = 旧控制行为不变。
// PREVIOUS-LAST-EDIT: 2026-12-09（0.3.1 精确根范围 + 共存卸载）：新增可选 rootSessionIds，用**同一条** scope 谓词
//            （rootScopeAllows）收口 pre-step / agent 跟踪 / goal 事件 / 通知可达性 / dispose；未配置保持原全局行为，
//            显式 [] 匹配 0 个根。新增 disarmOnDispose（缺省 true=standalone 仍 disarm scope 内 active goal；
//            共存实例显式 false ⇒ 卸载只收本实例续接，不碰任何 main goal、不清旧 identity）。
//            ⛔ 不按 objective/topic 猜根；不认显示名；child 自己永远不算根。
// PREVIOUS-LAST-EDIT: 默认续接入口接线（2026-12-07）：默认 mode=continuable，主链真正调用 observer-continuation 包装
//            observe()（独立无工具 child、按专题固定掉同一 child）；stateless 只在显式 mode 下保留旧直调；
//            续接不可用时给明确无观察者诊断 + 0 次无状态模型调用，原生 goal 轮照常继续。
// PURPOSE: DSH Host 插件 —— 从原生 goal 的后续自动轮介入，直接调用模型生成本轮具体指令；只追加独立来源消息，
//          不改 goal 轮正文、不改消息原件、不暂停/不 block、不冒充用户授权。
// ORIGIN: 部署模块 dsh-goal-observer-v013/index.mjs（2026-11-13 读码提取；飞书发送器、私有路径、聊天 ID、话题、
//          Python 解释器探测、ctx.get('notifier') 通道全部移除）
// CUMULATIVE-DELTA: 2026-12-15 逻辑启停门：仅新增可选 workspaceScope.isPluginEnabled / pluginEpoch 动态检查，
//   默认开启与旧调用行为不变；停用/换代时不注入、不派修、不直发、不改 goal、不投递等待中迟到结论；
//   提问转交另查 question-handoff 并沿用同一 epoch。⛔ 仅离线假宿主验证，真实宿主开关接线未验。
// 0.3.3 相对 0.3.2：DEFAULT_POLICY 代答边界按 2026-11-30 / 11-28 现行裁定收窄 ——
//   已获当前用户明确委托且在既有预算/边界内的继续做、不再逐项问人；缺权限只隔离该动作；只剩平台线上提交不能代答；
//   沉默不产生许可、不解除原生提问等待。⛔ 不改控制面、不新增授权机制、不解析代答前缀、不开 ask 渠道。
// 0.3.2。相对 0.3.1：
//   ① observeOnly（缺省 false）：true 时入口仍观察，但撤回**全部**控制面副作用 —— 无指令注入、无 complete/pause、
//      无 notify/appendRecord/根诊断、不 provide goalObserver（避免新先注册抢旧服务/丢 notifyQuestion）、
//      不 restoreClaimed/reject/覆盖下游 decision；next 只调一次，返回对象或异常原样传播。
//   ② dispose：observeOnly 为 true 时，无论 disarmOnDispose 取值都不读 goal、不 disarm 任何根；
//      只 closeContinuation（停/挂自己的 child）。范围外 root 本身仍由 rootSessionIds 收口。
// 0.3.1。相对 0.3.0：
//   ① 可选 rootSessionIds：未配置（null）⇒ 全局行为不变；显式 [] ⇒ 0 个根；只逐字比 agent.id / agent.session.id。
//      收口点：pre-step（未命中不读 goal、不建池、不写诊断、不读绑定）、agent/created、agent/inbox/inserted、
//      agent/disposed、goal/changed、goal/activation-changed、dispose。
//   ② disarmOnDispose：缺省 true 保持 standalone 语义（只 disarm **scope 内** active goal）；
//      共存/交接实例显式 false ⇒ 卸载不 disarm 任何 goal，只收本实例续接。
// 0.3.0 相对 0.2.0（pre-step 直接 ctx.llm.stream）：
//   ① 默认 mode=continuable：observe/generate 主链调用 createObserverContinuation().observe()，
//      沿用既有 provider/model/system/maxTokens/abort/timeout；失败/超时/取消语义仍由本文件 fail-open 收口。
//   ② stateless 只在显式 mode:'stateless' 时保留（旧行为）；⛔ 遇 SDK/服务/身份缺失绝不静默回落 stateless。
//   ③ goal/revision 在途失效不应用旧结果；pause/disarm 中止在途并 park 同专题 child；卸载保留可确认身份，
//      不无脑 dispose 后假称同 child（见 dispose 收尾）。
//   ④ 消息来源与诊断带 mode 与真实 observerSession（statseless 不造 childId）。
//
// 接线契约（升级宿主后要复核）：
//   · 原生 goal 状态与额度由 @deepseek-ai/dsh-goal 管；自动轮消息由 @deepseek-ai/dsh-goal-round-driver 生成，
//     其 invariant 要求 goal 轮正文与包内 prompt 完全一致 ⇒ 本插件**绝不修改** goal 消息，只追加 source.kind='goal-observer'。
//   · `agent/pre-step` 是瀑布：本插件默认注册（不 prepend）。无论排在 driver 前还是后，都先 await next() 再决定。
//   · 观察侧没有暂停权（部署方裁定）：观察者返回 pause、插件自身任何失败，一律 fail-open（本轮没有观察者指令照常跑）。
//     ⛔ 不调用 ctx.goals.pause / ctx.goals.block；这两个名字在本文件里只出现在注释和自检断言中。
//   · fail-open 只能 return next()；⛔ 不能 return {kind:'reject'}——driver 收到 reject 且 goal 仍是同一 active revision 时
//     会用 prompt-rejected 把 goal block 掉（比 paused 更难恢复）。只有在「goal 已不是同一 active revision」或
//     「完成已被宿主接受」时才返回 reject。
//   · 续接工具隔离不靠 prompt：真实池层已有 allow:[] + guard / llm-stream 过滤；本文件只传 provider/model/maxTokens，
//     ⛔ 不添加任何工具、不传 tools。

import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import {
  DEFAULT_POLICY,
  OBSERVER_ERROR_SOURCE,
  OBSERVER_SOURCE,
  buildObserverInput,
  goalKey,
  normalizeSettings,
  notificationArgv,
  parseDecision,
  retryFeedback,
  rootScopeAllows,
  sanitizeReason,
} from './observer-core.mjs'
import { createAskLifecycle } from './ask-lifecycle.mjs'
import { createQuestionNotifier } from './question-notifier.mjs'
import { createQuestionHandoffProvider } from './question-handoff-provider.mjs'
import { createRepairDispatch, repairAutoLog, repairDispatchText } from './repair-dispatch.mjs'
import { createTurnQueue } from './observer-turn-queue.mjs'
import { canonicalTopicOf, continuationKey } from './observer-continuation.mjs'

export const name = 'goal-observer'
// 只有 native goal 链依赖是**必需**的：缺 agents/goals/llm 插件无法工作。
// sessions/subagents 是续接主链运行时才需要的服务，⛔ 不能放进必需 inject —— 真实 Cordis（v4）对 inject 里的
// 每个服务都要求已 provide，否则 fiber 永远 PENDING、apply 根本不会跑（连显式 stateless + 诊断都做不到）。
// 缺这两个服务时由 apply 内的续接创建失败路径给出明确诊断（如 sdk-load-failed / continuation-create-failed），
// 0 次直调并让原生 goal 轮继续；真实 Cordis 加载层夹具见 evidence/round22/cordis-inject-fixture.mjs。
export const inject = ['agents', 'goals', 'llm']
export const PLUGIN_VERSION = '0.3.10'

// 只认本模块安装的实例；旧版、全局实例或不同模块副本不能据此声明范围互斥。
const scopeRecord = Symbol('observer.scopeRecord')
// 仅检测入口在模块求值与检查之间的磁盘变化；不证明编译字节、依赖或行为已恢复。
function entryDigest() {
  try { return createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex') }
  catch { return null }
}
const evaluationSha256 = entryDigest()
export function inspectObserverEntry(service) {
  if (!service?.[scopeRecord] || service.version !== PLUGIN_VERSION) return null
  const diskSha256 = entryDigest()
  const state = !evaluationSha256 || !diskSha256 ? 'unknown' : evaluationSha256 === diskSha256 ? 'unchanged' : 'drift'
  return { scope:'entry-only', state, evaluationSha256, diskSha256 }
}
export function independentScope(service, ids, agent) {
  const record = service?.[scopeRecord]
  if (!record || !Array.isArray(record.ids) || ids.some(id => record.ids.includes(id))) return null
  if (agent && rootScopeAllows(record.ids,agent)) return null
  return record.identityPath || null
}

// 测试用注入点：替换 spawn 和时钟，避免任何真实发送、避免真等 5 分钟。
// 生产路径永远是 node:child_process.spawn + Date.now。
let spawnImpl = spawn
let clock = () => Date.now()
export function __setObserverSpawn(fn) {
  spawnImpl = typeof fn === 'function' ? fn : spawn
}
export function __setObserverClock(fn) {
  clock = typeof fn === 'function' ? fn : () => Date.now()
}
// 测试用计时器注入点：只替换 createAskLifecycle 的 setTimer/clearTimer，避免真等 120 秒；
// 生产路径永远是 setTimeout/clearTimeout。传入 null/非对象即复位。
let askTimers = { setTimer: setTimeout, clearTimer: clearTimeout }
export function __setObserverTimers(fn) {
  askTimers = fn && typeof fn.setTimer === 'function'
    ? { setTimer: fn.setTimer, clearTimer: typeof fn.clearTimer === 'function' ? fn.clearTimer : clearTimeout }
    : { setTimer: setTimeout, clearTimer: clearTimeout }
}

function reasonOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function taggedError(message, code, cause) {
  const error = new Error(`${message}${cause !== undefined ? `：${reasonOf(cause)}` : ''}`)
  error.code = code
  error.type = code
  error.continuationUnavailable = true
  if (cause !== undefined) error.cause = cause
  return error
}

/**
 * 默认续接工厂：真实包装 + 真实 SDK（按显式 profileDir 解析宿主模块）。
 * ⛔ 失败只抛出可识别错误，由入口转成「明确无观察者诊断」，绝不回落 ctx.llm.stream。
 * sdk 不从 cwd / 真实 profile 猜：profileDir 必须由配置或 DSH_PROFILE_DIR 显式给出绝对路径。
 */
async function defaultContinuationFactory({ ctx, config, identityFile, profileDir }) {
  let createObserverContinuation
  let loadContinuationSdk
  try {
    ;({ createObserverContinuation } = await import('./observer-continuation.mjs'))
    ;({ loadContinuationSdk } = await import('./continuable.mjs'))
  } catch (error) {
    throw taggedError('续接模块不可用（observer-continuation.mjs / continuable.mjs 未能加载）', 'continuation-module-missing', error)
  }
  let sdk
  try {
    sdk = await loadContinuationSdk(profileDir)
  } catch (error) {
    throw taggedError(`续接 SDK 不可用（profileDir=${profileDir}）`, 'sdk-load-failed', error)
  }
  return createObserverContinuation({
    ctx,
    sdk,
    identityFile,
    maxTurns: config.maxTurns,
    maxHistoryChars: config.maxHistoryChars,
    // 包装新增的 objectivePrefix 传递：现有 export 名字不变；传入后专题键与接管前缀一致。
    objectivePrefix: config.objectivePrefix,
  })
}

// 续接包装工厂注入点：测试用 fake facade 替换；生产路径永远是 defaultContinuationFactory。
let continuationFactory = defaultContinuationFactory
export function __setObserverContinuationFactory(fn) {
  continuationFactory = typeof fn === 'function' ? fn : defaultContinuationFactory
}

export { normalizeSettings, parseDecision }

function makeLogger(ctx) {
  return {
    info(message) {
      try {
        ctx.logger?.info?.(message)
      } catch {
        /* 日志失败不影响本轮 */
      }
    },
    warn(message) {
      try {
        ctx.logger?.warn?.(message)
      } catch {
        /* 日志失败不影响本轮 */
      }
    },
  }
}

/**
 * 解析续接的持久状态根与身份文件（⛔ 不按 cwd 猜）：
 *  · 显式 identityPath（绝对路径）优先；
 *  · 没有 identityPath 时只接受显式 profileDir 或 DSH_PROFILE_DIR（绝对），身份落在 <根>/goal-observer/identity.json；
 *  · 两者都没有 ⇒ 明确不可用（入口转成诊断，0 次无状态调用）。
 */
function resolvePersistentRoot(config) {
  const explicitIdentity = config.identityPath
  let identityPath = ''
  if (explicitIdentity) {
    if (!path.isAbsolute(explicitIdentity)) {
      throw taggedError(`identityPath 必须是绝对路径（不按 cwd 猜身份位置）：${explicitIdentity}`, 'identity-path-not-absolute')
    }
    identityPath = explicitIdentity
  }
  const envRoot = typeof process.env.DSH_PROFILE_DIR === 'string' ? process.env.DSH_PROFILE_DIR.trim() : ''
  const rawProfile = config.profileDir || envRoot
  if (rawProfile && !path.isAbsolute(rawProfile)) {
    throw taggedError(`profileDir / DSH_PROFILE_DIR 必须是绝对路径：${rawProfile}`, 'profile-dir-not-absolute')
  }
  const profileDir = rawProfile || ''
  if (!identityPath) {
    if (!profileDir) {
      throw taggedError('没有可确证的持久身份路径：未配置 identityPath，也没有显式 profileDir / DSH_PROFILE_DIR（不按 cwd 猜）', 'no-identity-path')
    }
    identityPath = path.join(profileDir, 'goal-observer', 'identity.json')
  }
  if (!profileDir) {
    throw taggedError('缺少可确认的 profile 根（只有 identityPath 还不够：加载续接 SDK 需要显式 profileDir 或 DSH_PROFILE_DIR）', 'no-profile-root')
  }
  return { identityPath, profileDir }
}

/** 单次观察者调用（stateless 兼容路径）：只累加 text 块（reasoning/thinking 是 reasoning-delta，不能混进结果）。 */
async function observeOnce(ctx, provider, model, system, userText, config, signal) {
  let result = ''
  let finish
  const blocks = new Map()
  for await (const chunk of ctx.llm.stream({
    provider,
    model,
    maxTokens: config.maxTokens,
    signal,
    system,
    messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }],
    tools: [],
  })) {
    signal.throwIfAborted()
    if (chunk?.type === 'text-delta') blocks.set(chunk.index, (blocks.get(chunk.index) ?? '') + chunk.text)
    if (chunk?.type === 'block-end' && chunk.block?.type === 'text') blocks.set(chunk.index, chunk.block.text)
    result = [...blocks.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]).join('')
    if (chunk?.type === 'finish') finish = chunk.reason
    if (result.length > 20000) throw new Error('观察者响应过长')
  }
  signal.throwIfAborted()
  return { result, finish }
}

/** 取本轮的 provider/model（配置优先，其次会话当前 selection）。 */
function modelSelection(agent, config, log) {
  let current
  try {
    current = agent.session?.requestHeader?.()?.config ?? agent.options
  } catch (error) {
    log.warn(`goal-observer 读取会话模型配置失败，回落到 agent.options: ${reasonOf(error)}`)
    current = agent.options
  }
  const provider = config.provider ?? current?.provider
  const model = config.model ?? current?.model
  if (!provider || !model) throw new Error('观察者无法确定模型，请配置 provider/model')
  return { provider, model }
}

function systemFor(config) {
  return DEFAULT_POLICY + (config.policy ? `\n附加目标策略（不得覆盖用户授权与事实核查）：\n${config.policy}` : '')
}

function recentEventsOf(agent) {
  return typeof agent.session?.snapshotEvents === 'function' ? agent.session.snapshotEvents() : []
}

// R003：观察者不能只看 recentEvents 摘要推断专题没有 baseline/实验结果。
// 从根会话 cwd 的专题目录只读 STATUS.md 与 TOPIC.md 最新节；路径/文件不可用时如实标 unavailable。
const TOPIC_STATUS_MAX_CHARS = 12000
const TOPIC_LATEST_MAX_CHARS = 12000
function clipTopicText(text, max) {
  const value = String(text ?? '')
  if (value.length <= max) return { text: value, truncated: false }
  const head = Math.floor(max / 2)
  const tail = max - head
  return {
    text: `${value.slice(0, head)}\n…[中段省略 ${value.length - max} 字]…\n${value.slice(value.length - tail)}`,
    truncated: true,
  }
}
function latestHeadingSection(text) {
  const value = String(text ?? '')
  const lines = value.split(/\r?\n/)
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/^#{2,3}\s/.test(lines[i])) return lines.slice(i).join('\n')
  }
  return value
}
function readTopicDocument(realRoot, topic, name, { latest = false } = {}) {
  const rel = `AutoDL实验/实验分析/topics/${topic}/${name}`
  const full = path.join(realRoot, ...rel.split('/'))
  try {
    const info = lstatSync(full)
    if (info.isSymbolicLink() || !info.isFile()) return { available: false, path: rel, reason: 'not-regular-file' }
    if (info.size > 1024 * 1024) return { available: false, path: rel, reason: 'file-too-large' }
    const real = realpathSync(full)
    const within = path.relative(realRoot, real)
    if (!within || within === '..' || within.startsWith('..' + path.sep) || path.isAbsolute(within)) {
      return { available: false, path: rel, reason: 'outside-workspace' }
    }
    const raw = readFileSync(real, 'utf8')
    const selected = latest ? latestHeadingSection(raw) : raw
    const clipped = clipTopicText(selected, latest ? TOPIC_LATEST_MAX_CHARS : TOPIC_STATUS_MAX_CHARS)
    return {
      available: true,
      path: rel,
      bytes: info.size,
      truncated: clipped.truncated,
      text: clipped.text,
      ...(latest ? { selection: 'latest-heading-section' } : {}),
    }
  } catch (error) {
    return { available: false, path: rel, reason: error?.code === 'ENOENT' ? 'missing' : 'read-failed' }
  }
}
function topicStateFor(agent, goal, config) {
  const topic = canonicalTopicOf(goal?.objective, config.objectivePrefix)
  if (!topic) return undefined
  const root = agent?.session?.header?.cwd
  if (typeof root !== 'string' || !path.isAbsolute(root)) {
    return { topic, source: 'workspace-topic-docs', available: false, reason: 'workspace-root-unavailable' }
  }
  let realRoot
  try {
    realRoot = realpathSync(root)
    if (!statSync(realRoot).isDirectory()) throw new Error('not-directory')
  } catch {
    return { topic, source: 'workspace-topic-docs', available: false, reason: 'workspace-root-unavailable' }
  }
  const status = readTopicDocument(realRoot, topic, 'STATUS.md')
  const topicLatest = readTopicDocument(realRoot, topic, 'TOPIC.md', { latest: true })
  return {
    topic,
    source: 'workspace-topic-docs',
    available: Boolean(status.available || topicLatest.available),
    status,
    topicLatest,
  }
}

/** stateless 兼容路径：显式 mode:'stateless' 才走这里，行为与 0.2.0 一致。 */
async function generateStateless(ctx, agent, goal, source, messages, config, signal, log, pendingAsks = [], stillValid = undefined) {
  const { provider, model } = modelSelection(agent, config, log)
  const system = systemFor(config)
  const input = buildObserverInput({ goal, round: source.round, messages, events: recentEventsOf(agent), contextChars: config.contextChars, pendingAsks, topicState: topicStateFor(agent, goal, config) })
  let feedback = ''
  let lastError
  // 最多两次：第一次失败（max-tokens 截断 / JSON 不完整）就把失败原因与上次输出喂回去重问一次。
  for (let attempt = 1; attempt <= 2; attempt++) {
    signal.throwIfAborted()
    if (stillValid && !stillValid()) throw Object.assign(new Error('观察者已被停用，丢弃本次结果'), { code: 'GATE_CHANGED' })
    const { result, finish } = await observeOnce(
      ctx,
      provider,
      model,
      system,
      feedback ? `${input}\n\n${feedback}` : input,
      config,
      signal,
    )
    if (finish?.kind === 'max-tokens') {
      lastError = new Error('观察者未正常结束：max-tokens（输出被 maxTokens 截断）')
      log.warn(
        `goal-observer 输出被截断 attempt=${attempt}/2 maxTokens=${config.maxTokens} chars=${result.length} tail=${JSON.stringify(result.slice(-200))}`,
      )
      feedback = retryFeedback('上一次回答被 maxTokens 截断，JSON 没写完', result)
      continue
    }
    if (finish?.kind !== 'stop') {
      throw new Error(`观察者未正常结束：${finish?.kind ?? '无 finish'} ${finish?.failure?.message ?? ''}`)
    }
    try {
      return { decision: parseDecision(result), provider, model, mode: 'stateless' }
    } catch (error) {
      lastError = error
      log.warn(
        `goal-observer 解析失败 attempt=${attempt}/2 chars=${result.length} head=${JSON.stringify(result.slice(0, 200))} tail=${JSON.stringify(result.slice(-200))}`,
      )
      feedback = retryFeedback(reasonOf(error), result)
    }
  }
  throw lastError ?? new Error('观察者调用失败')
}

/** 观察者本轮正常结束但没有文本回答（带类型的空回答，不是框架故障）。 */
function isObserverEmptyOutput(error) {
  return error?.code === 'OBSERVER_EMPTY_OUTPUT' || error?.type === 'OBSERVER_EMPTY_OUTPUT'
    || error?.reason === 'observer-empty-output'
}

/** 观察者本轮子会话以 error 结束（观察回合/模型失败）：按 H6 继续宿主自动轮，不当框架故障派修。 */
function isObserverTurnError(error) {
  const message = reasonOf(error)
  return /子会话未完成：\s*error\b/.test(message) && !/释放状态：unconfirmed/.test(message)
}

/** 续接调用失败但属于「包装/服务/身份」缺口：由入口转成明确无观察者诊断，0 次无状态调用。 */
function continuationUnavailable(error) {
  return error?.continuationUnavailable === true
}

/** 停止未确认 / 换主会话未交接 / 上次调用结果未知：安全保持（不新建、不重试、不改用无状态调用）。 */
function continuationHold(error) {
  return error?.code === 'UNCONFIRMED_STOP' || error?.code === 'HANDOVER_HOLD' || error?.code === 'DELIVERY_UNKNOWN'
}

/**
 * 观察者内部故障是否属于可派修范围：取消/保持/未确认停止/空答/授权/关闭/解绑类都不派修。
 * 暂停/解绑/用户操作/作用域变化另由调用时的 active+armed、精确活 agent、generation 复核排除。
 */
function repairableObserverFailure(error, signal) {
  if (signal?.aborted) return false
  if (!error) return false
  if (error?.continuationUnavailable === true) return false
  if (continuationHold(error)) return false
  const code = typeof error?.code === 'string' ? error.code : ''
  if (['TURN_CANCELLED', 'ABORTED', 'NO_REPLACEMENT', 'plugin-closed', 'OBSERVER_EMPTY_OUTPUT',
    'UNCONFIRMED_STOP', 'HANDOVER_HOLD', 'DELIVERY_UNKNOWN'].includes(code)) return false
  const message = reasonOf(error)
  if (/观察者输出为空|子会话没有本轮最终回答|OBSERVER_EMPTY_OUTPUT|子会话未完成：\s*error\b/.test(message)) return false
  if (/\bunauthorized\b|\bforbidden\b|\b401\b|\b403\b|未授权|授权失败|权限不足|认证失败/i.test(message)) return false
  return true
}

/**
 * continuable 主链：一次 observe 就是同一个独立 child 的一轮；prompt 里带既有 system 策略与权威输入，
 * agentOptions 只传 provider/model/maxTokens（工具隔离由池的 allow:[] + guard/llm-stream 兜底）。
 * 只有包装返回 status:'completed' 才解析 output；unavailable 一律不再发第二次无状态请求。
 */
async function generateContinuable(ctx, agent, goal, source, messages, config, signal, continuation, log, pendingAsks = [], stillValid = undefined) {
  const { provider, model } = modelSelection(agent, config, log)
  const system = systemFor(config)
  const input = buildObserverInput({ goal, round: source.round, messages, events: recentEventsOf(agent), contextChars: config.contextChars, pendingAsks, topicState: topicStateFor(agent, goal, config) })
  let feedback = ''
  let lastError
  let lastEmpty = false
  for (let attempt = 1; attempt <= 2; attempt++) {
    signal.throwIfAborted()
    if (stillValid && !stillValid()) throw Object.assign(new Error('观察者已被停用，丢弃本次结果'), { code: 'GATE_CHANGED' })
    lastEmpty = false
    const prompt = `${system}\n\n本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n${feedback ? `${input}\n\n${feedback}` : input}`
    let out
    try {
      out = await continuation.observe({
        parent: agent,
        goal,
        prompt,
        signal,
        timeoutMs: config.timeoutMs,
        agentOptions: { provider, model, maxTokens: config.maxTokens },
      })
    } catch (error) {
      // 取消/换目标/超时：原样上抛，交给 pre-step 的既有失效判定（⛔ 不当成「续接不可用」去做别的调用）。
      if (signal?.aborted) throw signal.reason ?? error
      throw error
    }
    if (signal?.aborted) throw signal.reason ?? new Error('观察者调用已取消')
    if (!out || out.status !== 'completed') {
      const code = out?.code ?? 'continuation-failed'
      const detail = out?.error ?? out?.reason ?? 'unknown'
      if (out?.reason === 'aborted' || code === 'ABORTED' || /aborted|取消/i.test(detail)) {
        throw Object.assign(new Error(detail), { name: 'AbortError', reason: 'aborted', cause: out })
      }
      if (/max-tokens|max_tokens|未正常结束/i.test(`${code} ${detail}`)) {
        lastError = new Error('观察者未正常结束：max-tokens（续接 child 输出被 maxTokens 截断）')
        log.warn(
          `goal-observer 续接输出被截断 attempt=${attempt}/2 maxTokens=${config.maxTokens} chars=${String(out?.output ?? '').length}`,
        )
        feedback = retryFeedback('上一次回答被 maxTokens 截断，JSON 没写完', String(out?.output ?? ''))
        continue
      }
      const hold = code === 'UNCONFIRMED_STOP' || code === 'HANDOVER_HOLD'
      const error = new Error(`观察者续接${hold ? '保持' : '调用失败'}：${code} ${detail}`)
      error.code = code
      error.type = code
      error.sessionId = out?.sessionId ?? ''
      error.reason = out?.reason ?? 'unavailable'
      error.hold = hold
      throw error
    }
    const result = String(out.output ?? '')
    if (result.length > 20000) throw new Error('观察者响应过长')
    // 2026-12-09/12-10（framework-defect 修复）：子会话正常结束但没有文本回答 ⇒ 在**同一个 child** 上重问一次。
    // 旧行为：池直接抛「子会话没有本轮最终回答。」⇒ 整轮观察失败 + 派修 + 观察者身份被 retire（换人）。
    // 现在按「回答为空」重问（重问提示写明上次为空/写进了 reasoning），仍为空才抛带类型的 OBSERVER_EMPTY_OUTPUT，
    // 由入口按「本轮无观察者指令」fail-open —— 不计数失败、不派修、不发飞书、不 reset/换人。
    if (out.empty === true || !result.trim()) {
      lastEmpty = true
      const emptyWhy = out.emptyReason === 'reasoning-only'
        ? '上一次把回答写在了 reasoning（思考）通道里，正文没有任何文本'
        : '上一次回答为空（子会话正常结束，但没有任何可读文本）'
      log.warn(`goal-observer 本轮没有文本回答 attempt=${attempt}/2 reason=${out.emptyReason ?? 'unknown'}（同一观察者重问，不换人、不派修）`)
      lastError = Object.assign(new Error(`观察者本轮没有文本回答（${emptyWhy}）。`), {
        type: 'OBSERVER_EMPTY_OUTPUT', code: 'OBSERVER_EMPTY_OUTPUT', reason: 'observer-empty-output',
        emptyOutput: true, emptyReason: out.emptyReason,
      })
      feedback = retryFeedback(emptyWhy, '')
      continue
    }
    try {
      const decision = parseDecision(result)
      return {
        decision,
        provider,
        model,
        mode: 'continuable',
        observerSession: out.sessionId,
        observerTurn: out.turn,
        observerFresh: out.fresh,
      }
    } catch (error) {
      lastError = error
      log.warn(
        `goal-observer 解析失败 attempt=${attempt}/2 chars=${result.length} head=${JSON.stringify(result.slice(0, 200))} tail=${JSON.stringify(result.slice(-200))}`,
      )
      feedback = retryFeedback(reasonOf(error), result)
    }
  }
  // ⛔ 空回答不 reset（reset=retire=换人）：同一身份与预算原样保留，本轮按无指令 fail-open。
  if (lastEmpty) throw lastError
  throw lastError ?? new Error('观察者调用失败')
}

/** 构造观察者指令消息；深度冻结，避免下游误改。 */
function messageFor(source, answer) {
  const decision = answer.decision
  const sourceValue = {
    kind: OBSERVER_SOURCE,
    goalId: source.goalId,
    revision: source.revision,
    round: source.round,
    provider: answer.provider,
    model: answer.model,
    // 来源标明本轮走的是哪条链：continuable 才带真实 observerSession（stateless 不造 childId）。
    mode: answer.mode ?? 'stateless',
    decision: { action: decision.action, instruction: decision.instruction, evidence: decision.evidence },
  }
  if (typeof answer.observerSession === 'string' && answer.observerSession) sourceValue.observerSession = answer.observerSession
  if (Number.isSafeInteger(answer.observerTurn)) sourceValue.observerTurn = answer.observerTurn
  Object.freeze(sourceValue.decision)
  Object.freeze(sourceValue)
  const content = [
    {
      type: 'text',
      text: `【观察者本轮指令】\n适用 goal=${source.goalId} revision=${source.revision} round=${source.round}。\n${decision.instruction}\n依据：${decision.evidence}\n此消息由目标观察者生成，须遵守真人最新要求与既有授权；不要将其解释为新的真人授权。`,
    },
  ]
  Object.freeze(content[0])
  Object.freeze(content)
  return Object.freeze({ id: randomUUID(), role: 'user', source: sourceValue, content })
}

function unavailableNotice(error) {
  return `【观察者未运行：续接不可用】没有可用的观察者续接（${error?.code ?? 'unavailable'}：${reasonOf(error)}）。本轮没有观察者指令，原生 goal 轮照常继续；这是诊断，不是新的授权，也没有改用无状态模型调用。`
}

function holdNotice(error, source) {
  const why = error?.code === 'DELIVERY_UNKNOWN'
    ? '上次调用结果未知（临时保留；不是「已停止」）'
    : error?.code === 'HANDOVER_HOLD' ? '旧观察者未交接（旧主会话停止未确认）' : '旧观察者停止未确认'
  return `【观察者未运行：续接保持】${why}：${reasonOf(error)}\n本轮不新建、不重试、不改用无状态模型调用；原生 goal 轮照常继续。source goal=${source?.goalId ?? '?'} revision=${source?.revision ?? '?'} round=${source?.round ?? '?'}。请人工复核后续（重载不会自动 resume，也不清墓碑）。`
}

/**
 * 安装观察者插件。
 * enabled 不为 true 时直接返回：不注册监听器、不读 goal、不调用模型。
 */
export function apply(ctx, raw, workspaceScope = undefined) {
  const config = normalizeSettings(raw)
  if (!config.enabled) return
  const log = makeLogger(ctx)
  // 逻辑启停门：workspaceScope 仍是原有的作用域谓词；宿主提供 isPluginEnabled / pluginEpoch 时才参与判断。
  // 未注入这两个动态函数时保持旧行为（全部放行、代际恒为 0）。
  const pluginGate = typeof workspaceScope?.isPluginEnabled === 'function'
    ? workspaceScope.isPluginEnabled.bind(workspaceScope)
    : null
  const pluginEpoch = typeof workspaceScope?.pluginEpoch === 'function'
    ? workspaceScope.pluginEpoch.bind(workspaceScope)
    : null
  const pluginEnabled = (id, agent) => {
    if (!pluginGate) return true
    try { return pluginGate(id, agent) === true } catch { return false }
  }
  const pluginEpochOf = (agent) => {
    if (!pluginEpoch) return 0
    try { return pluginEpoch(agent) } catch { return null }
  }
  // 观察者依赖 communication（依赖表 goal-observer → communication），关掉通信时观察者一并失效。
  const goalGateEnabled = (agent) => pluginEnabled('goal-observer', agent) && pluginEnabled('communication', agent)
  const repairDispatch = createRepairDispatch({ ctx, log, label: 'goal-observer', version: PLUGIN_VERSION })
  // 同一 apply 内唯一 turnQueue：普通观察轮与提问转交轮共用同一 FIFO（按专题 key）。
  const turnQueue = createTurnQueue()
  const handoffEnabled = config.questionHandoff.enabled && !config.observeOnly && config.mode === 'continuable'
  const handoffProvider = createQuestionHandoffProvider({
    ctx,
    config,
    queue: turnQueue,
    ensureContinuation: () => ensureContinuation(),
    agentOptionsFor: (agent) => ({ ...modelSelection(agent, config, log), maxTokens: config.maxTokens }),
    scope: (agent) => handoffGate(agent),
    epoch: (agent) => pluginEpochOf(agent),
    notifierFactory: async () => {
      if (config.notification.enabled !== true) return null
      try {
        const module = await import('./question-notifier.mjs')
        if (typeof module.createQuestionNotifier !== 'function') return null
        // 冻结接口：createQuestionNotifier(...) 直接返回可调用 async send({text,signal})。
        const send = module.createQuestionNotifier({
          command: config.notification.command,
          cwd: config.notification.cwd,
          spawn: spawnImpl,
        })
        return typeof send === 'function' ? send : null
      } catch {
        return null
      }
    },
    log,
    clock,
  })
  if (config.questionHandoff.enabled && !handoffEnabled) {
    log.warn(`question-handoff 被配置为 enabled，但当前 observeOnly=${config.observeOnly} / mode=${config.mode}；按 fail closed 不提供 goalObserver 转交服务（不降级、不伪造）`)
  }
  // 纯观察不注册全局服务：否则新实例先装载会抢走旧实例的 goalObserver（旧模块 provide 抛错/丢 notifyQuestion）。
  if (!config.observeOnly) {
    try {
      const service = {
        version: PLUGIN_VERSION,
        mode: config.mode,
        identityPath: config.identityPath || null,
      }
      if (handoffEnabled) {
        service.questionHandoffApi = '1'
        service.notifyQuestion = (agent, payload) => handoffProvider.notifyQuestion(agent, payload)
      }
      Object.defineProperty(service,scopeRecord,{value:Object.freeze({ids:config.rootSessionIds,identityPath:config.identityPath})})
      ctx.provide?.('goalObserver', service)
    } catch (error) {
      // 非 passive 的第二全控实例：provide 冲突（尤其重复服务）必须 fail closed —— 不吞错、不继续
      // 注册 pre-step/goal 监听或写同 identity；清掉本实例未用的 provider/queue 后原样抛出加载失败。
      try { handoffProvider.dispose('provide-failed') } catch { /* 清收失败不改变失败事实 */ }
      try { turnQueue.close('provide-failed') } catch { /* 同上 */ }
      const failure = new Error(`goal-observer 无法提供 goalObserver 服务（可能已有实例在案）：${reasonOf(error)}`)
      failure.code = 'GOAL_OBSERVER_SERVICE_CONFLICT'
      failure.cause = error
      throw failure
    }
  }
  // 统一 scope 谓词：pre-step / tracking / goal 事件 / dispose 全用这一条。
  const states = new Map()
  let closed = false
  // 未配置 rootSessionIds ⇒ 全部放行（原全局行为）；显式 [] ⇒ 全部拒绝；否则逐字比 agent.id / agent.session.id。
  // baseScoped 只保留原有宿主作用域；插件开关与代际另由 gateStatus 统一收口。
  const baseScoped = (agent) => rootScopeAllows(config.rootSessionIds, agent) && (workspaceScope === undefined || workspaceScope(agent) === true)
  // 门状态第一手检查：插件启停/代际变化会中止在途观察、推进 generation、清 cache、作废等待中提问；
  // 返回 changed=true 的那一次调用让调用方知道“这一代已变”，不能把旧代结果当本轮结果。
  function gateStatus(agent) {
    let enabled = goalGateEnabled(agent)
    const epoch = pluginEpochOf(agent)
    if (epoch === null) enabled = false
    const state = states.get(agent)
    let changed = false
    if (state) {
      if (state.gateEpoch !== epoch || state.gateEnabled !== enabled) {
        changed = true
        state.gateEpoch = epoch
        state.gateEnabled = enabled
        state.generation++
        state.cache = undefined
        state.run?.abort()
        // 作废等待中的提问：即使随后重新打开，也不得投递旧代的迟到结论。
        state.gateInvalidating = true
        try { state.asks?.invalidate(enabled ? 'plugin-enabled' : 'plugin-disabled') } finally { state.gateInvalidating = false }
      }
    }
    return { enabled, epoch, changed }
  }
  const scoped = (agent) => {
    const gate = gateStatus(agent)
    if (!gate.enabled) return false
    return baseScoped(agent)
  }
  // 当前代是否仍可用于本次调用：插件开启、代际未变、原宿主作用域仍命中。
  const gateActive = (agent, expectedEpoch) => {
    const gate = gateStatus(agent)
    if (!gate.enabled || gate.epoch !== expectedEpoch) return false
    return baseScoped(agent)
  }
  // 提问转交另受 question-handoff 开关约束；goal-observer / communication 已由 scoped 覆盖。
  const handoffGate = (agent) => {
    if (!scoped(agent)) return false
    return pluginEnabled('question-handoff', agent)
  }
  // 宿主可选的即时通知通道：开关变化/撤销时立刻复核在途观察（中止 run、推进 generation、清缓存、作废等待提问），
  // 不等下一次 pre-step。未注入时保持旧行为（由各检查点自行发现变化）。
  const stopPluginWatch = typeof workspaceScope?.onPluginChange === 'function'
    ? (() => {
        try {
          const off = workspaceScope.onPluginChange(() => {
            for (const agent of [...states.keys()]) {
              try { gateStatus(agent) } catch { /* 单个会话异常不影响其它会话 */ }
            }
          })
          return typeof off === 'function' ? off : null
        } catch {
          return null
        }
      })()
    : null
  // 续接单例：同一个插件实例只建一个包装（按专题在包装内部固定同一 child），跨 goal/revision 沿用。
  let continuation
  let continuationCreation
  // 明确诊断去重：同一 agent+goal 的同一类缺口只写一条，避免每轮刷屏。
  const unavailableReported = new Set()
  const holdReported = new Set()
  // 通知节流按插件实例隔离：最近 100 个 reason 内同一 reason 只发一次（FIFO 去重）；不同 reason 至少隔 throttleMs。
  const lastSent = { seen: new Set(), at: null }

  log.info(
    `goal-observer loaded version=${PLUGIN_VERSION} mode=${config.mode} objectivePrefix=${JSON.stringify(config.objectivePrefix)} rootSessionIds=${config.rootSessionIds === null ? '(未配置：全局)' : JSON.stringify(config.rootSessionIds)} disarmOnDispose=${config.disarmOnDispose} observeOnly=${config.observeOnly} identityPath=${config.identityPath || '(未显式配置，按 profileDir/DSH_PROFILE_DIR 解析)'}`,
  )

  function stateFor(agent) {
    let state = states.get(agent)
    if (!state) {
      state = {
        generation: 0, run: undefined, cache: undefined, failures: 0,
        gateEpoch: pluginEpochOf(agent), gateEnabled: goalGateEnabled(agent), gateInvalidating: false,
      }
      states.set(agent, state)
    }
    return state
  }

  /**
   * 提问结论（正常超时 / 送达失败 / 送达未确认）的消息投影：source 显式带 verdict / allowed=false /
   * continueWork=true / selectedOption=null / delivery，正文按 verdict 区分，绝不暗示任何选项获批。
   * 这是给主 agent 的事实性结论，不是真人消息，也不是新的授权。
   */
  function askNotice(record) {
    const verdict = record?.verdict ?? 'delegated-progress'
    const delivery = record?.delivery ?? 'unknown'
    const reasonSuffix = record?.deliveryReason ? `（${String(record.deliveryReason).slice(0, 300)}）` : ''
    let head = '提问等待已结束。'
    let reason = '继续已有权限内的有效工作。'
    if (verdict === 'submit-denied') {
      head = '提问等待已结束（平台线上提交类）。'
      reason = '该事项永不代答、永不自动提交；线上提交需你本人逐次批准；继续其它已授权工作。'
    } else if (verdict === 'unparsed-conservative') {
      head = '提问等待已结束（选项无法解析）。'
      reason = '选项表达需修正，未批；继续其它已授权工作；这不等于可以改题自动重发，也不补发原问题。'
    } else if (verdict === 'delivery-failed') {
      head = '提问未能确认送达。'
      reason = `不自动补发；继续其它已授权工作；请主 agent 修通道${reasonSuffix}。`
    } else if (verdict === 'delivery-unknown') {
      head = '提问送达结果未知。'
      reason = `不重试、不写已送达；继续其它已授权工作；请主 agent 修通道${reasonSuffix}。`
    }
    const source = {
      kind: 'goal-observer-ask-timeout',
      goalId: record.goalId,
      revision: record.revision,
      askId: record.askId,
      instanceId: record.instanceId,
      goalEpoch: record.goalEpoch ?? record.epoch ?? 0,
      recordGeneration: record.recordGeneration ?? record.generation ?? 0,
      verdict,
      allowed: false,
      continueWork: true,
      selectedOption: null,
      delivery,
      deliveryMessageId: record.messageId || '',
    }
    if (record.deliveryReason) source.deliveryReason = String(record.deliveryReason).slice(0, 300)
    // H12：只有实际存在不可解析选项时才带条数（0 省略，普通 ask 的 source 旧形状不变）。
    if (Number.isSafeInteger(record.unparsedOptions) && record.unparsedOptions > 0) source.unparsedOptions = record.unparsedOptions
    const text = `${head}没有任何选项获得批准；${reason}此条不是真人消息、不是新的授权，也不代表任何选项获批。`
    return { source, text }
  }

  /**
   * 登记本轮观察者要求问人的事项：submit/restart/requiresHuman/kind 从 parseDecision 一路带到
   * lifecycle 的 record / ask-created 事件 / pendingAsks 投影；投递结论走 askNotice()。
   * 只有显式 notification.enabled 才有通道（出厂关闭）；通道不可用时不发、不伪造。
   */
  function ownAsks(agent, goal, questions) {
    if (closed || config.observeOnly || !config.notification.enabled || !Array.isArray(questions) || !questions.length) return
    if (!scoped(agent)) return
    const state = stateFor(agent)
    try {
      if (!state.asks) {
        const sendNotice = createQuestionNotifier({ command: config.notification.command, cwd: config.notification.cwd, spawn: spawnImpl })
        state.asks = createAskLifecycle({
          now: clock,
          setTimer: askTimers.setTimer,
          clearTimer: askTimers.clearTimer,
          isCurrent: record => {
            if (closed) return false
            const gate = gateStatus(agent)
            const state = states.get(agent)
            if (!gate.enabled || gate.changed || state?.gateInvalidating === true
              || !baseScoped(agent) || ctx.agents.get(agent.id) !== agent) return false
            const current = ctx.goals.get(agent)
            return current?.id === record.goalId && current?.revision === record.revision && current.phase === 'active' && current.activation === 'armed'
          },
          send: ({ q, options }, onReceipt) => sendNotice({
            text: [q, ...options.map(option => typeof option === 'string' ? option : JSON.stringify(option))].join('\n'),
            // 真实接线：notifier 只在首个 Promise 之后回报迟到 close/error；lifecycle 负责精确路由/本地记账。
            onReceipt: receipt => { try { onReceipt?.(receipt) } catch { /* 回调异常不影响发送结果 */ } },
          }),
          persist: async event => { await agent.session.append('goal-observer/ask-event', event) },
          deliver: async record => {
            if (closed || record?.invalidated === true) return
            const gate = gateStatus(agent)
            const state = states.get(agent)
            if (!gate.enabled || gate.changed || state?.gateInvalidating === true
              || !baseScoped(agent) || ctx.agents.get(agent.id) !== agent) return
            const notice = askNotice(record)
            const message = {
              id: randomUUID(), role: 'user',
              source: notice.source,
              content: [{ type: 'text', text: notice.text }],
            }
            if (typeof agent.followup === 'function') await agent.followup(message)
            else await agent.session.append('user/message', { role: message.role, content: message.content, source: message.source }, { surfaceOp: 'append' })
          },
        })
      }
      for (const question of questions) {
        const payload = {
          goalId: goal.id,
          revision: goal.revision,
          q: question.q,
          options: Array.isArray(question.options) ? question.options : [],
          submit: question.submit === true,
          restart: question.restart === true,
          requiresHuman: question.requiresHuman === true || question.humanOnly === true,
          kind: typeof question.kind === 'string' ? question.kind : '',
        }
        void state.asks.ask(payload)
          .then(record => {
            if (record && ['persist-failed', 'unknown', 'delivery-failed'].includes(record.state)) {
              log.warn(`goal-observer 提问未送达/记录失败（不批准、不重试）askId=${record.askId} state=${record.state}${record.deliveryReason ? ` reason=${record.deliveryReason}` : ''}`)
            }
          })
          .catch(error => log.warn(`goal-observer 提问失败（继续已有权限内工作）：${reasonOf(error)}`))
      }
    } catch (error) { log.warn(`goal-observer 提问通道不可用（不影响主执行）：${reasonOf(error)}`) }
  }

  async function ensureContinuation() {
    if (continuation) return continuation
    if (continuationCreation) return continuationCreation
    continuationCreation = (async () => {
      const resolved = resolvePersistentRoot(config)
      let created
      try {
        // 独立插件不能直接访问未声明的可选服务；仅向续接工厂提供同作用域的服务。
        const subagents = ctx.get?.('subagents', false)
        const continuationContext = subagents ? Object.create(ctx, { subagents: { value: subagents } }) : ctx
        created = await continuationFactory({
          ctx: continuationContext,
          config,
          identityFile: resolved.identityPath,
          profileDir: resolved.profileDir,
          log,
        })
      } catch (error) {
        if (error?.continuationUnavailable) throw error
        throw taggedError('续接包装创建失败', 'continuation-create-failed', error)
      }
      if (!created || typeof created.observe !== 'function') {
        throw taggedError('续接包装没有提供 observe()（拒绝把不可用包装当可用）', 'continuation-contract')
      }
      if (closed) {
        // 卸载竞态：工厂返回时插件已关闭 ⇒ 立即停止刚建的身份，⛔ 不在卸载后继续建 child。
        try {
          await created.dispose?.()
        } catch {
          /* 收尾失败由诊断说明，不假装已停止 */
        }
        throw taggedError('插件已关闭，拒绝在卸载后继续建立/续接观察者 child', 'plugin-closed')
      }
      continuation = created
      log.info(
        `goal-observer 续接包装就绪 mode=continuable identityPath=${resolved.identityPath} maxTurns=${config.maxTurns} maxHistoryChars=${config.maxHistoryChars}`,
      )
      return created
    })().finally(() => {
      continuationCreation = undefined
    })
    return continuationCreation
  }

  /** pause/disarm/complete 时把同专题 child 挂起（保留身份，不销毁、不新建）；异步不阻塞本轮。 */
  function parkContinuation(goal) {
    if (!continuation) return
    Promise.resolve()
      .then(() => continuation.parkFor(goal))
      .then((result) => {
        if (result?.parked === false) {
          log.warn(`goal-observer 续接挂起未确认（${result?.reason ?? 'unknown'}）goal=${goal?.id ?? '?'} revision=${goal?.revision ?? '?'}`)
        } else if (result?.persisted === false) {
          log.warn(
            `goal-observer 续接已挂起（内存），但身份未写盘（${result?.persistError ?? '包装未给出原因'}）：热重载后不保证同 child`,
          )
        }
      })
      .catch((error) => {
        log.warn(`goal-observer 续接挂起失败（不宣称已保留/已停止）goal=${goal?.id ?? '?'}: ${reasonOf(error)}`)
      })
  }

  /** 卸载/热重载的续接收尾：先用包装结论落盘/停止，再按结论说话；⛔ 不删身份、不假装同 child。 */
  async function closeContinuation() {
    const current = continuation
    if (!current) return
    try {
      if (typeof current.dispose === 'function') {
        const result = await current.dispose()
        const confirmed = Array.isArray(result?.confirmed) ? result.confirmed : []
        const unconfirmed = Array.isArray(result?.unconfirmed) ? result.unconfirmed : []
        const persisted = result?.persisted
        if (persisted === 'failed' || persisted === false || result?.persistError) {
          log.warn(
            `goal-observer 卸载：续接身份写盘未确认（${result?.persistError ?? persisted ?? '包装未给出原因'}），不宣称重载后能续同一 child`,
          )
        } else if (unconfirmed.length > 0) {
          log.warn(
            `goal-observer 卸载：${unconfirmed.length} 个观察者停止未确认，按包装结论保留（需人工复核；不自动重试、不新建）`,
          )
        } else {
          log.info(
            `goal-observer 卸载：观察者身份已保留（confirmed=${confirmed.length}），重载后按 identity 冷恢复同一 child`,
          )
        }
      } else if (typeof current.persist === 'function') {
        const ok = await Promise.resolve(current.persist())
        // 包装 persist 的结论是写入结果（written:true），不是字符串；兼容旧的布尔返回值。
        if (ok === false || ok?.written === false) {
          log.warn(`goal-observer 卸载：续接身份 persist 未确认写入（${ok?.error ?? ok?.code ?? '没写入'}），不宣称身份已保留`)
        } else {
          log.warn(
            'goal-observer 卸载：包装没有 dispose()，只落盘当前身份；子会话停止与未确认墓碑无法核验（未宣称同一 child 已停止）',
          )
        }
      } else {
        log.warn('goal-observer 卸载：包装没有 dispose()/persist()，续接身份保留无法确认')
      }
    } catch (error) {
      log.warn(`goal-observer 卸载：续接身份收尾失败（不宣称已保留/已停止）: ${reasonOf(error)}`)
    }
  }

  // 加载时就把已有 agent 纳入 states：否则「goal 轮已排队、还没进 pre-step 就卸载」时，
  // dispose 遍历不到这个 agent，带前缀的 active goal 会留在 armed 状态。
  // ctx.agents.list() 是宿主公开注册表 API（dsh-goal-round-driver 的 apply 也用它枚举已有 agent），不是猜的。
  // 配了 rootSessionIds 时只纳入 scope 内 agent：未授权根不跟踪、不 disarm、不读 goal。
  try {
    const existing = typeof ctx.agents.list === 'function' ? ctx.agents.list() : []
    for (const agent of Array.isArray(existing) ? existing : []) {
      if (!scoped(agent)) continue
      stateFor(agent)
    }
  } catch (error) {
    log.warn(`goal-observer 无法枚举已有 agent（卸载时可能漏 disarm）: ${reasonOf(error)}`)
  }

  /**
   * 判定这一轮是否仍属于「可接管的同一条 active goal」。
   * 返回三态，不能把「读不到」折成「已变化」：
   *  - active：可继续；
   *  - changed：读到了确定的 revision/phase/activation/round 变化（外层 driver 不会 block 这种情况）；
   *  - unknown：插件已关闭 / signal 中断 / agent 不再 live / 读 goal 抛错 —— 只能 fail-open，保持已消费的
   *    decision 原样返回，⛔ 不能 restore+reject（外层 driver 会把同一 active revision 判成 blocked）。
   */
  function inspect(agent, source, signal, expectedEpoch) {
    if (closed) return { state: 'unknown', why: 'plugin closed' }
    if (signal?.aborted) return { state: 'unknown', why: 'signal aborted' }
    try {
      const gate = gateStatus(agent)
      if (!gate.enabled || (expectedEpoch !== undefined && gate.epoch !== expectedEpoch) || !baseScoped(agent)) {
        return { state: 'unknown', why: 'plugin gate changed' }
      }
      if (ctx.agents.get(agent.id) !== agent) return { state: 'unknown', why: 'agent not live' }
      const goal = ctx.goals.get(agent)
      if (!goal) return { state: 'changed', why: 'no current goal' }
      if (goal.id !== source.goalId || goal.revision !== source.revision) {
        return { state: 'changed', why: `goal ref changed id=${goal.id} revision=${goal.revision}` }
      }
      if (goal.phase !== 'active' || goal.activation !== 'armed') {
        return { state: 'changed', why: `goal not active/armed phase=${goal.phase} activation=${goal.activation}` }
      }
      if (goal.roundsStarted + 1 !== source.round) {
        // 轮次前进不一定改 revision/phase；此时若 reject，外层 driver 仍可能把同一 active revision
        // 判 blocked。归到 unknown ⇒ 保持 decision 原样交给 driver 的 reservation 校验。
        return { state: 'unknown', why: `round moved roundsStarted=${goal.roundsStarted} sourceRound=${source.round}` }
      }
      return { state: 'active', goal }
    } catch (error) {
      log.warn(`goal-observer 无法读取 goal 状态（本轮 fail-open）: ${reasonOf(error)}`)
      return { state: 'unknown', why: reasonOf(error), error }
    }
  }

  /**
   * 普通观察轮也走同一 turnQueue：按专题 key 与提问转交轮串行；排到后**重核** live agent /
   * 当前 goal / revision / active+armed / round 后才真正 dispatch（⛔ 旧快照直接跑）。
   * 取消/关闭只结束尚未开始的任务；返回结构化错误，由 pre-step 按既有 fail-open 处理。
   */
  async function runQueuedGoalTurn(agent, goal, source, signal, run, expectedEpoch) {
    const key = continuationKey(goal, config.objectivePrefix)
    const handle = turnQueue.enqueue(key, async () => {
      const verdict = inspect(agent, source, signal, expectedEpoch)
      if (verdict.state !== 'active') return { cancelled: true, why: verdict.why }
      return { value: await run() }
    }, { signal })
    const result = await handle.promise
    if (result.status === 'done') {
      const value = result.value
      if (value?.cancelled) throw Object.assign(new Error(`观察者轮已取消：${value.why}`), { code: 'TURN_CANCELLED' })
      return value.value
    }
    if (result.status === 'cancelled') throw Object.assign(new Error(`观察者轮已取消：${result.reason ?? 'cancelled'}`), { code: 'TURN_CANCELLED' })
    if (result.status === 'closed') throw Object.assign(new Error('观察者轮队列已关闭；上次调用结果未知，按保持处理'), { code: 'DELIVERY_UNKNOWN' })
    throw result.error ?? new Error('观察者轮队列任务失败')
  }

  /** 追加一条给人看的会话记录（不是授权，也不进本轮 decision.messages）。 */
  function appendRecord(agent, source, text) {
    try {
      if (typeof agent?.session?.append !== 'function') return false
      agent.session.append(
        'user/message',
        {
          id: randomUUID(),
          role: 'user',
          source: { kind: OBSERVER_ERROR_SOURCE, goalId: source.goalId, revision: source.revision, round: source.round, mode: config.mode },
          content: [{ type: 'text', text }],
        },
        { surfaceOp: 'append' },
      )
      return true
    } catch (error) {
      log.warn(`goal-observer 写入提示记录失败 session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      return false
    }
  }

  /**
   * 叫醒真人：只有 notification.enabled === true 才 spawn。
   * 完全非阻塞：不 await、不读输出、detached + stdio:'ignore' + unref；任何失败只 warn，
   * 绝不升级成 pause/block，也绝不影响这一轮 goal。⛔ 不发任何会话身份/聊天 ID/话题 参数。
   */
  function notifyHuman(agent, source, reason) {
    const notification = config.notification
    if (!notification.enabled) {
      log.info(`goal-observer 通知未启用（notification.enabled=false），本次不发送 session=${agent.id} round=${source.round}`)
      return false
    }
    const text = sanitizeReason(reason) || '（观察者未给出理由）'
    if (lastSent.seen.has(text)) {
      log.warn(`goal-observer 通知节流：这条理由已经通知过，不再重发 session=${agent.id} round=${source.round}`)
      return false
    }
    const now = clock()
    if (lastSent.at !== null && now - lastSent.at < notification.throttleMs) {
      log.warn(`goal-observer 通知节流：距上次发送不足 ${notification.throttleMs}ms，本次跳过 session=${agent.id} round=${source.round}`)
      return false
    }
    const [file, ...fixed] = notification.command
    const argv = notificationArgv(fixed, text)
    let child
    try {
      child = spawnImpl(file, argv, {
        cwd: notification.cwd ?? undefined,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        shell: false,
      })
    } catch (error) {
      log.warn(`goal-observer 通知启动失败（不影响本轮继续）: ${reasonOf(error)}`)
      return false
    }
    // ⚠️ 必须挂 error 监听：没有监听时 spawn 失败（ENOENT 等）会抛 'error' 事件把整个进程带下去。
    if (child && typeof child.on === 'function') {
      child.on('error', (error) => log.warn(`goal-observer 通知执行失败（不影响本轮继续）: ${reasonOf(error)}`))
    }
    if (child && typeof child.unref === 'function') child.unref()
    // 最多记住 100 条理由，避免长期运行无限增长。
    if (lastSent.seen.size >= 100) lastSent.seen.delete(lastSent.seen.values().next().value)
    lastSent.seen.add(text)
    lastSent.at = now
    log.info(`goal-observer 已异步通知真人 session=${agent.id} round=${source.round}`)
    return true
  }

  /** 把下游已认领、但本轮被我们放弃的消息放回 next-step，避免真人输入丢失。 */
  function restoreClaimed(agent, messages) {
    if (!Array.isArray(messages) || typeof agent?.inbox?.prepend !== 'function') return
    for (const message of messages.toReversed()) {
      if (!message || typeof message.id !== 'string') continue
      const kind = message.source?.kind
      if (kind === 'goal' || kind === 'runtime-context' || kind === OBSERVER_SOURCE || kind === OBSERVER_ERROR_SOURCE) continue
      if (agent.inbox.nextStep.some((candidate) => candidate.id === message.id)
        || agent.inbox.nextTurn.some((candidate) => candidate.id === message.id)) continue
      agent.inbox.prepend('next-step', message)
    }
  }

  /** 写一条「完成」记录：只有宿主接受了 complete 才调用。 */
  function appendCompleted(agent, source, answer) {
    const record = {
      ...answer,
      decision: {
        ...answer.decision,
        // 只写动作；evidence 由 messageFor 的「依据：」写一次，避免同一段证据出现两遍。
        instruction: `观察者判定：${answer.decision.action}。`,
      },
    }
    try {
      if (typeof agent?.session?.append !== 'function') return false
      agent.session.append('user/message', messageFor(source, record), { surfaceOp: 'append' })
      return true
    } catch (error) {
      log.warn(`goal-observer 写入完成记录失败 session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      return false
    }
  }

  /** 是否是本插件续接池里的观察者 child（⛔ 不能把它当根 agent 去读/写 goal 或 disarm）。 */
  function isContinuationChild(agent) {
    const pool = continuation?.pool
    const id = agent?.id
    if (!pool || !id) return false
    for (const entry of pool.entries?.values?.() ?? []) if (entry?.id === id) return true
    for (const entry of pool.durable?.values?.() ?? []) if (entry?.id === id) return true
    return false
  }

  ctx.on('agent/created', ({ agent }) => {
    if (!agent) return
    // 未授权根：不跟踪、不读 goal、不进 dispose 的 disarm 范围。
    if (!scoped(agent)) return
    // 续接 child 不是 goal 载体：纳入 states 只会让卸载时对子会话读/写 goal。
    if (isContinuationChild(agent)) return
    stateFor(agent)
  })
  ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    // 即使是 goal 轮也要纳入 states：只排队、还没进 pre-step 就卸载时，dispose 仍要能看到这个 agent。
    if (!agent || !scoped(agent)) return
    const state = stateFor(agent)
    if (message?.source?.kind !== 'goal') state.generation++
    state.asks?.humanInput(message?.source)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    if (!agent || (!states.has(agent) && !scoped(agent))) return
    states.get(agent)?.run?.abort()
    states.get(agent)?.asks?.dispose('agent-disposed')
    states.delete(agent)
    // 父会话释放：把该父名下的续接身份转入挂起（保留同一 childId），由包装池的 detachOnParentGone 语义处理。
    if (config.mode === 'continuable' && continuation?.pool?.disposeParent) {
      Promise.resolve()
        .then(() => continuation.pool.disposeParent(agent))
        .catch((error) => log.warn(`goal-observer 父会话释放时挂起续接身份失败（不宣称已保留/已停止）: ${reasonOf(error)}`))
    }
  })
  ctx.on('goal/changed', ({ agent }) => {
    if (!agent || !scoped(agent)) {
      const previous = states.get(agent)
      if (previous) {
        previous.generation++
        previous.cache = undefined
        previous.asks?.invalidate('goal-changed')
        previous.run?.abort()
      }
      return
    }
    // goal 变化本身也要纳入 tracking，避免「创建了 goal 但没排过 goal 轮」的 agent 漏在卸载 disarm 之外。
    const state = stateFor(agent)
    state.generation++
    state.asks?.invalidate('goal-changed')
    state.cache = undefined
    state.run?.abort()
    if (config.mode !== 'continuable' || !continuation) return
    let goal
    try {
      goal = ctx.goals.get(agent)
    } catch (error) {
      log.warn(`goal-observer 无法读取变化后的 goal（不 park 续接）session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      return
    }
    // revision 变化但 goal 仍 active+armed：保留同一 child（在途结果由 inspect 判失效），不 park。
    if (!goal || (goal.phase === 'active' && goal.activation === 'armed')) return
    parkContinuation(goal)
  })
  // 真实宿主在解除 armed 时可能只发 activation-changed；同样中止在途并挂起同一 child（不 resume）。
  ctx.on('goal/activation-changed', ({ sessionId } = {}) => {
    const agent = ctx.agents.get(sessionId)
    if (!agent || !scoped(agent)) return
    states.get(agent)?.run?.abort()
    states.get(agent)?.asks?.invalidate('activation-changed')
    if (config.mode !== 'continuable' || !continuation) return
    let goal
    try {
      goal = ctx.goals.get(agent)
    } catch (error) {
      log.warn(`goal-observer 无法读取激活变化后的 goal（不 park 续接）session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      return
    }
    if (goal && goal.activation !== 'armed') parkContinuation(goal)
  })

  /**
   * H15：队列里失效的「超时放权」结论**逐条作废留痕**，并汇总**一条**非授权提示。
   *
   * 只处理本插件自己的 `goal-observer-ask-timeout`：资格**只认** `consumeTimeout(source) === true`
   * （instanceId / goalEpoch / goal / revision / 当前 active+armed / 未被消费过 的检查全在
   * `ask-lifecycle.consumeTimeout` 里），本层⛔ 不另判一套、⛔ 不自己构造授权。
   * 失效的：① 从本轮消息里移除；② 逐条写 `ask-voided` 审计事件（走既有
   * `agent.session.append('goal-observer/ask-event', …)`，不新落地文件体系）；③ 末尾追加一条聚合提示。
   * ⛔ 不吞真人 / 别来源消息（非本插件 timeout 一字不动、顺序不变），⛔ 不 reject 主轮，
   * ⛔ 不 resume / 不重启 goal / 不重发原问题；提示不是真人消息、不是批准。
   * 事件 outcome **固定** `{allowed:false, continueWork:true, selectedOption:null}`；旧 source 的
   * `allowed` 只记成 `originalAllowed`（审计原值），⛔ 不作为任何授权传播。
   *
   * ⚠️ **同步 commit 窗口（r350 竞态修复）**：本函数**不是 async** —— 筛选 / consume / 组装返回
   * 全在 `await next()` 之后的同步窗口里完成，中间⛔ 不 await。审计 append 是 **fire-and-forget**：
   * 若在这里 await 任意一条 stale 的审计落盘，期间到来的真人输入 / goal 换 revision 会让**已经
   * consume 过的有效 timeout** 在交付时已失效，却仍随 kept 交给模型（模型收到本应被滤掉的旧结论）。
   * 审计落盘也⛔ 需要等：best-effort 本来就不保证已落盘。落盘失败/拒绝只 warn 一次：同步 throw 用
   * try/catch、异步 reject 用 `.catch(...)`，⛔ 不 throw、⛔ 不 retry、⛔ 不 unhandled reject、
   * ⛔ 不因审计挂起阻塞主轮，也⛔ 不让有消息配 stale 时出现 DOS 式等待。
   *
   * ⚠️ **lossless JSON（r381）**：真实 SDK 的 `session.append('user/message', …)` 对 data 做
   * `snapshotJsonValue` 校验，任何值为 `undefined` 的键都会让**整条消息**被拒
   * （`session event "user/message" carries non-JSON-serializable data`），turn 直接报错、提示进不了
   * provider request。真实 `askNotice.source` 没有 `round`（缺戳/旧 source 也可能没有 goalId / revision），
   * 所以本提示的 source 只**省略值为 undefined 的可选键**：已定义的值（含 null、字符串、数字等原值）
   * 一律原样保留，⛔ 不发明 goalId / revision 默认值，也不改 consume 资格判据。
   */
  function losslessSource(fields) {
    const source = {}
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) source[key] = value
    }
    return source
  }

  function voidedTimeoutNotice(stale) {
    const first = stale[0]?.source ?? {}
    const asks = stale.map(message => (typeof message?.source?.askId === 'string' && message.source.askId) || '(未记录)')
    const shown = asks.slice(0, 8)
    const more = asks.length > shown.length ? ` 等 ${asks.length} 条` : ''
    const text = `【观察者问人超时结论已作废】goal 状态已变（暂停 / 解除 armed / 换 revision / 换 goal，或本实例已失效），队列里的下列超时结论（askId=${shown.join('、')}${more}）不再可执行、也不补批；它们不是真人消息、不是真人批准，也不代表任何选项获批。本次不执行任何默认，不 resume / 不重启 goal，也不重发原问题；继续既有权限内的工作。`
    return Object.freeze({
      id: randomUUID(),
      role: 'user',
      source: Object.freeze(losslessSource({
        kind: OBSERVER_ERROR_SOURCE,
        code: 'ask-timeout-voided',
        goalId: first.goalId,
        revision: first.revision,
        round: first.round,
        askIds: Object.freeze([...asks]),
      })),
      content: Object.freeze([Object.freeze({ type: 'text', text })]),
    })
  }

  function voidStaleTimeoutMessages(agent, messages) {
    const kept = []
    const stale = []
    for (const message of messages) {
      if (message?.source?.kind !== 'goal-observer-ask-timeout') {
        kept.push(message)
        continue
      }
      let eligible = false
      try {
        eligible = states.get(agent)?.asks?.consumeTimeout(message.source) === true
      } catch {
        eligible = false   // 消费判据自己抛错 ⇒ 不能证明仍有资格，按失效处理（fail closed）
      }
      if (eligible) kept.push(message)
      else stale.push(message)
    }
    if (!stale.length) return null
    for (const message of stale) {
      const source = message?.source ?? {}
      const event = {
        type: 'ask-voided',
        askId: typeof source.askId === 'string' ? source.askId : '',
        instanceId: typeof source.instanceId === 'string' ? source.instanceId : '',
        goalId: typeof source.goalId === 'string' ? source.goalId : '',
        revision: source.revision ?? '',
        round: source.round ?? null,
        goalEpoch: Number.isSafeInteger(source.goalEpoch) ? source.goalEpoch : 0,
        // 未来（1ff 合入后）source 带 recordGeneration 时只做**可选记录**，⛔ 不作为资格判据、
        // ⛔ 不因此让缺戳的旧消息通过。
        ...(Number.isSafeInteger(source.recordGeneration) ? { recordGeneration: source.recordGeneration } : {}),
        at: clock(),
        reason: 'message-consumed-stale-not-authoritative',
        verdict: source.verdict ?? null,
        delivery: source.delivery ?? null,
        // 固定结论：⛔ 不把旧 source.allowed=true 传播成任何授权。
        outcome: { allowed: false, continueWork: true, selectedOption: null },
        allowed: false,
        continueWork: true,
        selectedOption: null,
        originalAllowed: source.allowed === true,
      }
      // fire-and-forget：同步 throw 与异步 reject 都只 warn 一次，⛔ 不 await / 不 retry / 不阻塞主轮。
      try {
        if (typeof agent?.session?.append !== 'function') {
          log.warn(`goal-observer 作废留痕缺少会话写入接口（不重试、不声称已落盘）askId=${event.askId} session=${agent?.id ?? '?'}`)
          continue
        }
        Promise.resolve(agent.session.append('goal-observer/ask-event', event)).catch(error => {
          log.warn(`goal-observer 作废留痕落盘失败（best-effort 一次，不重试）askId=${event.askId} session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
        })
      } catch (error) {
        log.warn(`goal-observer 作废留痕落盘失败（best-effort 一次，不重试）askId=${event.askId} session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      }
    }
    log.warn(`goal-observer 队列里的问人超时结论已作废（不是批准，不执行默认、不 resume、不重发）session=${agent?.id ?? '?'} count=${stale.length}`)
    return { kept, notice: voidedTimeoutNotice(stale) }
  }

  // 队列消费前复核（H15）：失效的本插件超时结论逐条留 ask-voided 并汇总一条作废提示；
  // 其余消息一字不动、顺序不变，主轮照常 enter（⛔ 不 reject / 不 block）。
  // ⚠️ `await next()` 之后**只调用同步 helper**：consume 与交付之间⛔ 不插入 await（否则已 consume 的
  // 有效 timeout 可能在交付前失效却仍被交给模型）。审计落盘由 helper 内部 fire-and-forget。
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const result = await next()
    if (config.observeOnly || !scoped(agent) || result?.kind !== 'enter' || !Array.isArray(result.messages)) return result
    const voided = voidStaleTimeoutMessages(agent, result.messages)
    return voided ? { ...result, messages: [...voided.kept, voided.notice] } : result
  })

  // 原 goal 消息不变。先等观察者，再调用 next：任意注册顺序下，driver 的最终校验都在等待之后。
  ctx.on('agent/pre-step', async ({ agent, messages, signal }, next) => {
    // 未授权根在这里就返回：不读 goal、不建池、不写诊断、不读绑定。
    if (!scoped(agent)) return next()
    const runEpoch = pluginEpochOf(agent)
    const list = Array.isArray(messages) ? messages : []
    const submitted = list.find((message) => message?.source?.kind === 'goal' && message.source.round > 0)
    if (!submitted) return next()

    let goal
    try {
      goal = ctx.goals.get(agent)
    } catch (error) {
      log.warn(`goal-observer 读取 goal 失败，本轮不介入: ${reasonOf(error)}`)
      return next()
    }
    if (!goal || typeof goal.objective !== 'string' || !goal.objective.startsWith(config.objectivePrefix)) return next()
    const preflight = inspect(agent, submitted.source, signal, runEpoch)
    if (preflight.state !== 'active') return next()

    const state = stateFor(agent)
    const generation = state.generation
    const source = submitted.source
    const key = goalKey(goal, source.round)
    const controller = new AbortController()
    state.run = controller
    const timeout = AbortSignal.timeout(config.timeoutMs)
    // AbortSignal.any 从 Node 20.3 才有；package.json 的 engines 因此是 >=20.3，20.0/20.1/20.2 不可用。
    const fused = AbortSignal.any([signal, controller.signal, timeout])
    let entered = false
    // 只有观察阶段（尚未把控制权交给下游 next）的故障才可能派修；下游自己的异常不是观察者内部故障。
    let awaitingDownstream = false
    let decision

    try {
      let answer
      if (state.cache?.key === key && state.cache.generation === generation) {
        answer = state.cache.answer
      } else if (config.mode === 'stateless') {
        // 显式 stateless：只在这里保留旧直调路径；续接失败绝不落到这里。
        answer = await generateStateless(ctx, agent, goal, source, list, config, fused, log, state.asks?.pending() ?? [], () => gateActive(agent, runEpoch))
        state.cache = { key, generation, answer }
      } else {
        const activeContinuation = await ensureContinuation()
        if (!gateActive(agent, runEpoch)) {
          state.cache = undefined
          entered = true
          return await next()
        }
        answer = await runQueuedGoalTurn(agent, goal, source, fused, () => generateContinuable(ctx, agent, goal, source, list, config, fused, activeContinuation, log, state.asks?.pending() ?? [], () => gateActive(agent, runEpoch)), runEpoch)
        state.cache = { key, generation, answer }
      }
      if (signal?.aborted) fused.throwIfAborted()
      if (!gateActive(agent, runEpoch)) {
        state.cache = undefined
        entered = true
        return await next()
      }
      state.failures = 0
      fused.throwIfAborted()

      // 纯观察：观察已经发生（并已落自己的身份/缓存），此后**不碰控制面**。
      // next 只调一次；下游返回对象/异常原样传播（⛔ 不注入、不 complete、不 reject、不 restoreClaimed）。
      if (config.observeOnly) {
        entered = true
        awaitingDownstream = true
        return await next()
      }

      // 观察侧没有暂停权：观察者返回 pause ⇒ 不发指令、不改 goal 状态，只把理由报给人，本轮照常跑。
      if (answer.decision.action === 'pause') {
        const why = answer.decision.evidence || '（观察者未给出理由）'
        log.warn(`goal-observer 观察者想 pause，已按部署方规定拦下（观察侧无权暂停 goal，继续本轮）session=${agent.id} round=${source.round} 它原本的理由=${why}`)
        notifyHuman(agent, source, why)
        appendRecord(
          agent,
          source,
          `【观察者原本想暂停，已被拦下】按部署方规定观察侧无权暂停 goal，本轮照常继续。观察者给出的理由：${why}\n（这条是给真人看的提示，不是新的授权，也不改变本轮工作内容；要你拍板的事请直接回复。）`,
        )
        entered = true // 控制权已交给下游，catch 里不能再调一次 next()
        awaitingDownstream = true
        return next()
      }

      // 此后不再等待 I/O；下游 driver 因插话/改目标拒绝时保持其原有恢复输入逻辑。
      entered = true
      awaitingDownstream = true
      decision = await next()
      if (decision?.kind !== 'enter') return decision
      const verdict = inspect(agent, source, signal, runEpoch)
      if (verdict.state === 'changed') {
        restoreClaimed(agent, decision.messages)
        return { kind: 'reject' }
      }
      if (verdict.state === 'unknown') {
        // 读不到 / 已关闭 / signal 中断 / agent 不再 live：不能当成「已变化」去 reject，
        // 否则外层 driver 会把同一 active revision 判成 blocked。保持已消费的 decision 原样返回。
        log.warn(`goal-observer 无法确认 goal 状态，保持本轮 decision（fail-open）session=${agent.id} round=${source.round}: ${verdict.why}`)
        state.cache = undefined
        return decision
      }
      if (!Array.isArray(decision.messages) || !decision.messages.some((message) => message.id === submitted.id)) return decision
      if (state.generation !== generation) {
        state.cache = undefined
        return decision
      }
      if (decision.messages.some((message) => message.source?.kind === OBSERVER_SOURCE
        && message.source.goalId === goal.id
        && message.source.revision === goal.revision
        && message.source.round === source.round)) {
        return decision
      }
      // 同批次仍有新输入时先交给主 agent，避免停止判定吞掉真人内容。
      const pending = decision.messages.some((message) => !['goal', 'runtime-context', OBSERVER_SOURCE].includes(message.source?.kind))
      if (answer.decision.action !== 'continue' && pending) return decision
      if (answer.decision.action === 'continue') {
        ownAsks(agent, goal, answer.decision.ask)
        log.info(`goal-observer instruction session=${agent.id} round=${source.round} mode=${answer.mode ?? 'stateless'}`)
        return { ...decision, messages: [...decision.messages, messageFor(source, answer)] }
      }
      // 走到这里只可能是 complete（pause 已在上面被拦下并 fail-open）。
      if (answer.decision.action !== 'complete') {
        log.warn(`goal-observer 未知停止动作已忽略 session=${agent.id} round=${source.round} action=${answer.decision.action}`)
        return decision
      }
      // 完成需证据：解析层已保证非空；这里再兜一次，防以后有人改宽解析。
      if (!answer.decision.evidence) {
        log.warn(`goal-observer complete 缺证据，已忽略 session=${agent.id} round=${source.round}`)
        return decision
      }
      // 先让宿主落库成功，再写「观察者判定」记录：宿主若因过时 revision / 用户暂停拒绝，
      // 绝不留下一条看起来「已完成」的消息。
      let completed
      try {
        completed = ctx.goals.complete(agent, { id: goal.id, revision: goal.revision })
      } catch (error) {
        log.warn(`goal-observer complete 被宿主拒绝（本轮 fail-open，不写完成消息）session=${agent.id} round=${source.round}: ${reasonOf(error)}`)
        return decision
      }
      if (!completed || completed.phase !== 'complete') {
        log.warn(`goal-observer complete 未生效（phase=${completed?.phase ?? '?'}），不写完成消息 session=${agent.id} round=${source.round}`)
        return decision
      }
      appendCompleted(agent, source, answer)
      restoreClaimed(agent, decision.messages)
      return { kind: 'reject' }
    } catch (error) {
      if (signal?.aborted) throw error
      // 插件被停用或代际已变：迟到结果/迟到失败一律不注入、不派修、不改 goal；next 只补一次。
      if (!gateActive(agent, runEpoch)) {
        state.cache = undefined
        log.warn(`goal-observer 已停用或代际变化，丢弃本次观察结果（不注入、不派修、不改 goal）session=${agent.id} round=${source.round}`)
        if (decision) return decision
        if (!entered) {
          entered = true
          return next()
        }
        throw error
      }
      // 队列取消（排到前已答/绑定或 goal 变化/卸载）：没有 dispatch 就不补发、不派修，按原生轮继续。
      if (error?.code === 'TURN_CANCELLED') {
        if (entered && decision) return decision
        if (!entered) {
          entered = true
          return next()
        }
        return decision ?? next()
      }
      // 纯观察：失败/超时也**不写根会话**（不 appendRecord / 不 notify / 不 restoreClaimed / 不 reject）。
      // 只在本实例 logger 留 warn；next 没调过就补调一次，下游异常原样传播。
      if (config.observeOnly) {
        log.warn(`goal-observer 纯观察失败（不写根会话、不改 decision、不阻断本轮）session=${agent.id} round=${source.round}: ${reasonOf(error)}`)
        if (decision) return decision
        if (!entered) {
          entered = true
          return next()
        }
        throw error
      }
      // 停止未确认 / 换主会话未交接：安全保持（0 次新调用、不新建、不重试），只留一次明确诊断。
      if (continuationHold(error)) {
        const holdKey = `${agent.id}:${source.goalId}:${error.code}`
        if (!closed && !holdReported.has(holdKey)) {
          holdReported.add(holdKey)
          appendRecord(agent, source, holdNotice(error, source))
        }
        log.warn(
          `goal-observer 续接保持（不新建、不重试、不改用无状态调用）session=${agent.id} round=${source.round} code=${error.code}: ${reasonOf(error)}`,
        )
        if (!entered) return next()
        if (decision) return decision
        throw error
      }
      // 包装/服务/持久身份缺失：明确无观察者诊断 + 0 次无状态模型调用，原生 goal 轮照常继续。
      if (continuationUnavailable(error)) {
        const gapKey = `${agent.id}:${source.goalId}:${error.code ?? 'continuation-unavailable'}`
        if (!closed && !unavailableReported.has(gapKey)) {
          unavailableReported.add(gapKey)
          appendRecord(agent, source, unavailableNotice(error))
        }
        log.warn(
          `goal-observer 没有可用的观察者续接（本轮 0 次模型调用，原生 goal 轮照常继续）session=${agent.id} round=${source.round} code=${error.code ?? '?'}: ${reasonOf(error)}`,
        )
        if (!entered) return next()
        if (decision) return decision
        throw error
      }
      // 2026-12-09（framework-defect 修复）：观察者这一轮**正常结束**却没有任何文本回答 ——
      // 既不是框架故障（不计数失败、不派维修子会话、不发飞书），也不是停止未确认（不保留墓碑、不换观察者）。
      // 本轮按「没有观察者指令」fail-open：主 agent 照常 next() 继续，同一观察者身份/预算原样保留，下一轮照常再审。
      if (isObserverEmptyOutput(error)) {
        log.warn(`goal-observer 本轮无文本回答（正常结束、回答为空：本轮不注入任何观察者指令，保留同一观察者身份，不计失败、不派修）session=${agent.id} round=${source.round}`)
        if (!entered) return next()
        if (decision) return decision
        throw error
      }
      // 2026-12-18（framework-defect 修复）：观察者本轮子会话以 stopReason=error 结束（观察回合/模型失败）——
      // 不是框架故障（不计数失败、不派维修、不写 goal-observer-error 诊断）。
      // 按 H6「观察者模型失败继续宿主原有自动轮」：本轮不注入任何观察者指令、fail-open 继续；下一轮照常重试。
      // 停止未确认（释放状态：unconfirmed）不在此列，仍按既有路径保留墓碑与可见诊断。
      if (isObserverTurnError(error)) {
        log.warn(`goal-observer 本轮子会话以 error 结束（观察回合失败：本轮不注入任何观察者指令，不计失败、不派修）session=${agent.id} round=${source.round}`)
        if (!entered) return next()
        if (decision) return decision
        throw error
      }
      const reason = `观察者调用失败：${reasonOf(error)}`
      let stillMine = false
      try {
        stillMine = !closed && gateActive(agent, runEpoch) && ctx.agents.get(agent.id) === agent
      } catch {
        stillMine = false
      }
      const verdict = inspect(agent, source, signal, runEpoch)
      if (!closed && verdict.state === 'active') {
        // 派修回执/迟到提示只对同一精确活 agent、同一 generation、仍 active+armed 的同一轮有效；
        // 卸载、换目标、暂停/解绑或真人插话推进代际后绝不投递迟到记录（⛔ 不恢复 goal、不扩权）。
        const failureGeneration = state.generation
        const stillActive = () => {
          if (closed || signal?.aborted) return false
          if (state.generation !== failureGeneration) return false
          try {
            if (!gateActive(agent, runEpoch) || ctx.agents.get(agent.id) !== agent) return false
            const now = ctx.goals.get(agent)
            return !!now && now.id === source.goalId && now.revision === source.revision
              && now.phase === 'active' && now.activation === 'armed'
              && now.roundsStarted + 1 === source.round
          } catch {
            return false
          }
        }
        let auto
        if (stillMine && !awaitingDownstream && repairableObserverFailure(error, signal)) {
          try {
            auto = await repairDispatch.dispatch({
              agent,
              eligible: stillActive,
              input: {
                scope: `goal-observer:session-${String(agent.session?.id ?? agent.id ?? '').slice(0, 64)}`,
                capability: 'framework-defect',
                original_operation: `goal-observer 第 ${String(source.round)} 轮观察调用（goal ${String(source.goalId)} revision ${String(source.revision)}）`,
                error_output: reason,
                continue_at: '观察者下一轮调用（同一 goal/revision，active+armed）',
                version: PLUGIN_VERSION,
              },
            })
          } catch (dispatchError) {
            auto = {
              attempted: true, confirmedNotDispatched: false, ok: false, current: false,
              requestId: '', status: '',
              reason: `派修异常（未确认是否已派工）：${reasonOf(dispatchError)}`,
            }
          }
        }
        const current = !closed && (auto ? auto.current === true : stillActive())
        if (current) {
          state.failures = (state.failures ?? 0) + 1
          const autoText = auto ? repairDispatchText(auto) : ''
          if (stillMine) {
            appendRecord(agent, source, `${reason}${autoText ? `\n${autoText}` : ''}（本轮没有观察者指令，照常执行；此记录不是新的授权。）`)
          }
          log.warn(`goal-observer failed session=${agent.id} round=${source.round} 连续失败=${state.failures}（按部署方规定不因失败暂停 goal） repairAuto=${repairAutoLog(auto)}: ${reasonOf(error)}`)
        } else {
          log.warn(`goal-observer failed session=${agent.id} round=${source.round}；代际/归属/状态在派修回执期间已变化（不投递迟到记录） repairAuto=${repairAutoLog(auto)}: ${reasonOf(error)}`)
        }
        // 任何失败都 fail-open：这一轮没有观察者指令照常跑，只记 warn。
        // ⛔ 不能 return {kind:'reject'}：goal 仍是同一 active revision 时 driver 会 block 掉它。
        if (!entered) return next()
        if (decision) return decision
        throw error
      }
      log.warn(`goal-observer failed session=${agent.id}；状态不可判定/已变化（state=${verdict.state}: ${verdict.why}）: ${reasonOf(error)}`)
      if (verdict.state === 'changed') {
        // 确定的 revision/phase/activation 变化：driver 不会 block；把已认领的真人消息放回后拒绝本轮。
        if (decision) {
          restoreClaimed(agent, decision.messages)
          return { kind: 'reject' }
        }
        if (!entered) return next()
        throw error
      }
      // 读不到状态时既不能 restore 再 next（会把同一批真人消息投递两次），也不能 reject。
      // next 已经调用过就只返回已有 decision；没调用过就交给 next 一次。
      if (decision) return decision
      if (!entered) return next()
      throw error
    } finally {
      if (state.run === controller) state.run = undefined
    }
  })

  // 卸载：中止在途观察；是否 disarm 由 disarmOnDispose 决定。
  //  · true（缺省，standalone）：只 disarm **本实例 scope 内**带前缀的 active goal，避免留下无人接管的自动轮；
  //  · false（共存/交接实例）：⛔ 不读 goal、不 disarm 任何 goal（包括授权根），只收本实例续接与状态。
  //  · observeOnly=true：无论 disarmOnDispose 取什么值，都按 false 处理 —— 纯观察绝不 disarm 根。
  const skipDisarm = config.observeOnly || !config.disarmOnDispose
  const dispose = () => {
    closed = true
    try { stopPluginWatch?.() } catch { /* 退订失败不改变卸载事实 */ }
    for (const state of states.values()) state.asks?.dispose('plugin-dispose')
    // 先取消提问转交的在途/等待项并关闭共用队列（只取消 waiting；running 由下面的 abort 收尾）。
    // ⛔ 不 await drained：不能把卸载挂死；随后仍必须 closeContinuation 真停原 child。
    try { handoffProvider.dispose('unloaded') } catch { /* 取消失败不改变卸载事实 */ }
    try { turnQueue.close('plugin-dispose') } catch { /* 队列关闭失败不阻断续接收尾 */ }
    let unresolved = 0
    for (const [agent, state] of states) {
      state.run?.abort()
      if (isContinuationChild(agent)) continue
      // 纯观察/共存实例：不碰 main goal，⛔ 连读都不读（读失败会污染诊断，也没意义）。
      if (skipDisarm) continue
      try {
        const goal = ctx.goals.get(agent)
        if (!goal || goal.phase !== 'active' || typeof goal.objective !== 'string' || !goal.objective.startsWith(config.objectivePrefix)) continue
        const view = ctx.goals.disarm(agent)
        if (view?.activation !== 'disarmed') {
          unresolved++
          log.warn(`goal-observer 卸载时 disarm 未确认 session=${agent?.id ?? '?'} activation=${view?.activation ?? '?'}`)
        }
      } catch (error) {
        unresolved++
        // 读不到就不宣称已经 disarm：明确留下失败诊断，由人复核。
        log.warn(`goal-observer 卸载时无法读取/确认 goal（未宣称已 disarm）session=${agent?.id ?? '?'}: ${reasonOf(error)}`)
      }
    }
    states.clear()
    if (config.observeOnly) {
      log.info('goal-observer 卸载：observeOnly=true（纯观察），不读/不改任何 goal；只收本实例续接')
    } else if (!config.disarmOnDispose) {
      log.info('goal-observer 卸载：disarmOnDispose=false（共存/交接实例），不 disarm 任何 goal；只收本实例续接')
    } else if (unresolved > 0) {
      log.warn(`goal-observer 卸载：${unresolved} 个 agent 未能确认 disarm，需要人工复核`)
    }
    // 续接身份收尾：只按包装结论说话（可确认身份保留同一 childId；未确认保留墓碑），⛔ 不在这里清身份。
    return closeContinuation()
  }
  if (typeof ctx.effect === 'function') ctx.effect(() => dispose)
}
