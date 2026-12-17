// GENERATED-BY: DSH 子 agent（observer-handoff-wiring-round49，2026-12-10 +08:00，`Get-Date` 实测）
// LAST-EDIT: 2026-12-15（逻辑启停门）：新增可选 epoch 动态函数与入口/在途/迟到回执复核；停用或换代时
//           静默取消，不观察、不通知、不派修、不投递迟到失败提示；原 scope/绑定/child/会话路由判定不变。
// PREVIOUS-LAST-EDIT: 2026-12-15（repair 共用派修接线）：失败收口改走 repair-dispatch.mjs 的短有界提交回执（frameworkRepair.submit
//            wait:false 一次，失败/未确认不报成功不重派；有真实 requestId 只给 status 查询口径，ready 非 recovered）；
//            回执期间卸载/跨作用域/绑定代际或 goal 代际变化不再投递迟到失败提示；保留原 error、continue_at 与未送达措辞。
// LAST-EDIT: 2026-12-11（R101 handoff-lifecycle lane）：回执生命周期收口 ——
//   ① 通知阶段有界：notifierFactory / notifier 两次 await 各自受 notifyTimeoutMs 上界（默认取 config.timeoutMs，
//      provider 选项可显式覆盖），超时按 transport-timeout / notifier-factory-timeout 可见失败并 abort 发送信号；
//      notifier 接 signal（取消/卸载/已答时中止，生产侧 QUESTION_ABORTED* 可达）。
//   ② active 只放「在途」：终态（notified/failed/cancelled/answered）一律 release 出 active；
//      去重另存 receipts（本进程持久、不驱逐，保证已完成请求重复到达时同回执/零额外通知、不复活重发）。
//   ③ duplicate 回执是活视图：保留非枚举 status() 与 settle/cancel，不再用 spread 丢方法，也不再早于安装返回。
//   ④ settle/cancel 在任何 await 之前安装；入队前两次 await 返回后立即复核终态，已答/取消不再入队/观察/通知。
// PREVIOUS-LAST-EDIT: 2026-12-10 02:35 +08:00（`Get-Date` 实测）：scope 复用 question-handoff-scope 镜像（isRoot/matchedProject/sessionIdOf），
//            在任何 goal/DB/continuation 与 queue/发送前校验；generation 对齐安全非负整数；revalidate await 返回后 syncGuard。
// PURPOSE: 把「主会话提问 → 原观察者」做成 goal-observer 内部可复核的 provider：显式 enabled + continuable 全控模式才
//          提供 goalObserver.questionHandoffApi='1' / notifyQuestion；用**同一** turnQueue 与普通观察轮串行；排到后重核
//          绑定/goal/专题/原 child，只用严格 observe(allowReplacement:false, requireExistingSessionId) 一次；专用 policy/ACK；
//          ACK 通过才通知；失败对主 agent 可见并尝试 frameworkRepair.submit(wait:false)，不假装送达/修复。
// ORIGIN: 父 2026-12-10 任务（observer-handoff-wiring-round49）；FRAMEWORK_EXPECTATIONS §15.10；question-handoff-protocol.mjs；
//          observer-turn-queue.mjs；observer-continuation.mjs 的 canonicalTopicOf/continuationKey/pool entries。
// CUMULATIVE-DELTA-3（2026-12-15 逻辑启停门）：入口、revalidate/syncGuard、observe 返回后、notifier 前后与
//          repair 回执/迟到提示前复核 scope 与 epoch；停用/换代一律合理取消，不发送、不派修、不写迟到提示。
//          不改变原绑定条件、原 child 与会话路由，也不改变未注入 epoch 时的旧行为。
// CUMULATIVE-DELTA: 首版。无持久账；通知走注入的 notifierFactory（实际 transport 由 2cb 的 question-notifier.mjs 提供）。
// CUMULATIVE-DELTA-2（R101）：见 LAST-EDIT ①②③④；只改回执生命周期与通知阶段的上界，不改 scope/绑定/child/ACK 判定，
//          也不改出厂 enabled:false 与静默取消分类（后者仍由 owner 排期，本文件不假装已修）。
//
// ═══════════════════════ 责任边界 ═══════════════════════
//   1. 只登记/转交，不代答：不选选项、不写答案、不返回伪答案；GUI 答案原样返回。
//   2. ACK 只表示观察者已登记，不是送达/真人回答/批准。
//   3. 不新建观察者 child、不换人、不重置预算、不 recover/reset；找不到原 child 就可见失败。
//   4. 失败分类：缺 binding 服务/缺匹配行/缺原 child/ACK 非法/transport 失败/通知阶段超时 ⇒ 可见失败 + 尝试修复；
//      已答/绑定或 child 变化/卸载 ⇒ 合理取消，不派修、不发送。
//   5. 不真实发送：notifierFactory 未注入或 transport 失败都如实报；⛔ 不默认发、不伪造 messageId。
//   6. 通知阶段必须有界：factory 与 notifier 都不允许把回执永远挂在 running；超时只报「未确认送达」，不重试。
//   7. 去重是进程内持久账（receipts），在途活动表（active）只随终态释放；重复请求回同一个 receipt 视图，零额外通知。

import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { canonicalTopicOf, continuationKey } from './observer-continuation.mjs'
import {
  buildQuestionHandoffPrompt,
  parseQuestionHandoffAck,
} from './question-handoff-protocol.mjs'
import {
  isRoot,
  matchedProject,
  normalizeProjectRoots,
  sessionIdOf,
} from './question-handoff-scope.mjs'
import { createRepairDispatch, repairAutoLog, repairDispatchText } from './repair-dispatch.mjs'

export const QUESTION_HANDOFF_API = '1'
export const SERVICE_NAME = 'goalObserver'
export const FAILURE_SOURCE = 'question-handoff-error'

function text(value) {
  return typeof value === 'string' ? value : ''
}

function safeError(error) {
  return error instanceof Error ? error.message : String(error)
}

function sessionBare(id) {
  return text(id).replace(/^session-/, '')
}

function rowsMatch(rows, topicId, sessionId) {
  if (!Array.isArray(rows)) return []
  return rows.filter((row) => row && typeof row === 'object'
    && text(row.id) === topicId
    && (row.session_id === undefined || row.session_id === null || sessionBare(row.session_id) === sessionBare(sessionId)))
}

function generationOf(row) {
  // 与 tools/topic-binding.mjs 的 reader 校验对齐：安全非负整数；负数/非整数视为非法。
  return Number.isSafeInteger(row?.generation) && row.generation >= 0 ? row.generation : null
}

function receiptOf(base, parts) {
  const receipt = { ...base, ...parts }
  Object.defineProperties(receipt, {
    status: { value: () => receipt.state, enumerable: false },
  })
  return receipt
}

/** 通知阶段缺省上界：config.timeoutMs 缺失/非法时才用（正常配置永远走 config.timeoutMs）。 */
const DEFAULT_NOTIFICATION_TIMEOUT_MS = 60000

function positiveSafeInt(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null
}

/**
 * 重复请求的回执：与在案 receipt 同源**活视图**（字段按 getter 转发，status/state/settle/cancel 都随原 receipt 变），
 * 只额外带 duplicate:true；⛔ 不改原状态、⛔ 不重发、⛔ 不重新入队。
 * 用 getter 而不是 spread：`status` 是非枚举方法，spread 会丢；settle/cancel 在早期窗口也可能尚未赋值。
 */
function duplicateReceiptOf(receipt) {
  const view = {}
  for (const key of Object.keys(receipt)) {
    if (key === 'duplicate') continue
    Object.defineProperty(view, key, { get: () => receipt[key], enumerable: true, configurable: true })
  }
  Object.defineProperties(view, {
    duplicate: { value: true, enumerable: true },
    status: { value: () => receipt.state, enumerable: false },
  })
  return view
}

/**
 * 给一个 Promise 加上「上界 + 可中止」：abort 或超时都立即返回结构化标记，迟到的结果/拒绝被吞掉，不产生 unhandled。
 * @returns {Promise<{kind:'value'|'error'|'timeout'|'aborted', value?:any, error?:any}>}
 */
function bounded(promise, timeoutMs, signal) {
  return new Promise((resolve) => {
    let done = false
    let timer = null
    const finish = (result) => {
      if (done) return
      done = true
      if (timer) clearTimeout(timer)
      try { signal?.removeEventListener?.('abort', onAbort) } catch { /* 移除失败不影响已结算结果 */ }
      resolve(result)
    }
    const onAbort = () => finish({ kind: 'aborted' })
    if (signal?.aborted) { onAbort(); return }
    timer = setTimeout(() => finish({ kind: 'timeout' }), timeoutMs)
    try { signal?.addEventListener?.('abort', onAbort, { once: true }) } catch { /* 不支持的 signal 由超时兜底 */ }
    Promise.resolve(promise).then(
      (value) => finish({ kind: 'value', value }),
      (error) => finish({ kind: 'error', error }),
    )
  })
}

/**
 * 创建提问转交 provider。所有依赖都由 index 显式注入，便于离线测试。
 * @param {object} options
 * @param {object} options.ctx 宿主 ctx（agents/goals/get/followup 由 agent 提供）
 * @param {object} options.config normalizeSettings 结果（含 questionHandoff/objectivePrefix/timeoutMs/provider/model）
 * @param {object} options.queue observer-turn-queue 实例（index 唯一实例）
 * @param {()=>Promise<object>} options.ensureContinuation index 的懒建续接
 * @param {(agent:object)=>{provider?:string,model?:string,maxTokens?:number}} [options.agentOptionsFor] 模型参数
 * @param {()=>Promise<Function|null>} [options.notifierFactory] 返回 notifier({text,signal?})；null = transport 不可用
 * @param {number} [options.notifyTimeoutMs] 通知阶段上界（factory/notifier 各自）；省略取 config.timeoutMs
 * @param {object} [options.log] 日志器
 * @returns {{notifyQuestion:Function, dispose:Function, activeCount:Function}}
 */
export function createQuestionHandoffProvider(options) {
  const { ctx, config, queue } = options
  const log = options.log ?? { info() {}, warn() {} }
  const repairDispatch = createRepairDispatch({
    ctx, log, label: 'goal-observer/question-handoff',
    receiptWaitMs: options.repairReceiptWaitMs,
    version: 'goal-observer/question-handoff 0.1.0',
  })
  const agentOptionsFor = options.agentOptionsFor ?? (() => ({ provider: config.provider, model: config.model, maxTokens: config.maxTokens }))
  const inScope = options.scope ?? (() => true)
  const epochOf = typeof options.epoch === 'function'
    ? (agent) => {
        try { return options.epoch(agent) } catch { return null }
      }
    : () => 0
  const clock = options.clock ?? Date.now
  /** `${sessionId}\0${forwardingRequestId}` -> **在途** receipt。只在本进程内存；终态即 release。 */
  const active = new Map()
  /** `${sessionId}\0${forwardingRequestId}` -> 该请求的唯一 receipt（含终态）。进程内持久去重：不驱逐、不复活重发。 */
  const receipts = new Map()
  let closed = false

  const handoff = config.questionHandoff ?? {}
  const workspaceRoot = text(handoff.workspaceRoot)
  const bindingServiceName = text(handoff.bindingService) || 'topicBinding'
  const projectRoots = normalizeProjectRoots([workspaceRoot])
  // 通知阶段上界：显式 provider 选项 > config.timeoutMs（normalizeSettings 保证安全正整数）> 缺省常量。永远有界。
  const notifyTimeoutMs = positiveSafeInt(options.notifyTimeoutMs)
    ?? positiveSafeInt(config.timeoutMs)
    ?? DEFAULT_NOTIFICATION_TIMEOUT_MS

  /** 终态释放：只从在途表移除；去重表 receipts 保留（已完成请求重复到达仍回同一 receipt、零通知）。 */
  function release(receipt) {
    const key = receipt?.lifecycleKey
    if (typeof key === 'string' && key && active.get(key) === receipt) active.delete(key)
  }

  /** 中止发送信号：已答/取消/卸载/超时都要让等待中的 factory/notifier 尽快收尾（⛔ 不重发、不写已送达）。 */
  function abortSend(receipt) {
    try { receipt?.sendController?.abort?.() } catch { /* abort 失败不影响已结算状态 */ }
  }

  /** 复用 question-handoff-scope 的通用谓词：授权范围 ∧ 根会话 ∧ cwd 命中显式 workspaceRoot。读不到一律拒绝。 */
  function scopeAllowed(agent) {
    try {
      if (!inScope(agent)) return false
      if (!isRoot(ctx, agent)) return false
      return matchedProject(agent?.session?.header?.cwd, projectRoots) !== ''
    } catch {
      return false
    }
  }

  function safeGet(name) {
    try { return typeof ctx?.get === 'function' ? ctx.get(name, false) : undefined } catch { return undefined }
  }

  /**
   * 失败可见：经共用 repair-dispatch 提交一次（wait:false，短有界回执）后写一条 goal-observer-error + followup（有则用）。
   * ⛔ 不写「已送达」；repair 缺失/失败/未确认都如实说明，不报成功、不重派。delivery 只换「未送达 / 未确认送达」事实措辞。
   * 回执期间卸载/代际失效不再投递迟到提示；原 error 与 continue_at 原样进入派修输入。
   */
  async function reportFailure(agent, receipt, step, reason, { repair = true, delivery = '未送达' } = {}) {
    let requestEpoch = null
    try { requestEpoch = epochOf(agent) } catch { requestEpoch = null }
    const eligible = typeof receipt?.eligibleNow === 'function' ? receipt.eligibleNow : async () => {
      try {
        return !closed && epochOf(agent) === requestEpoch && scopeAllowed(agent) && ctx.agents?.get?.(agent.id) === agent
      } catch {
        return false
      }
    }
    let auto
    if (repair) {
      auto = await repairDispatch.dispatch({
        agent,
        eligible,
        input: {
          scope: `goal-observer:question-handoff:session-${text(receipt.sessionId).slice(0, 64)}`,
          capability: 'framework-defect',
          original_operation: `ask_user_question 转交原观察者（session=${receipt.sessionId}，topic=${receipt.topicId}，step=${step}）`,
          error_output: `${step}: ${reason}`,
          continue_at: '同一条提问事件重新触发并真实收到完整问题与选项',
          version: 'goal-observer/question-handoff 0.1.0',
          problem_key: `goal-observer-question-handoff:${step}:${receipt.sessionId}`,
        },
      })
    } else {
      let ok = false
      try { ok = (await eligible()) === true } catch { ok = false }
      if (!ok) return
    }
    if (auto && auto.current !== true) {
      log.warn?.(`question-handoff 派修回执到达时归属/代际已变化，不投递迟到失败提示 step=${step} auto=${repairAutoLog(auto)}`)
      return
    }
    // 回执/eligible 任何 await 返回后、真正 followup 前再同步核一次：停用或代际变化不投递迟到提示。
    try {
      if (closed || epochOf(agent) !== requestEpoch || !scopeAllowed(agent) || ctx.agents?.get?.(agent.id) !== agent) return
    } catch {
      return
    }
    const autoText = auto ? repairDispatchText(auto) : ''
    const textLine = `【提问转交失败 · ${delivery}】步骤=${step}；原因=${reason}；专题=${receipt.topicId || '(无)'}；观察者 child=${receipt.childId || '(无)'}；转交标识=${receipt.id || '(无)'}。\nGUI 弹窗照常显示，请直接在 GUI 回答。⛔ 没有代答、没有直发兜底；这条不是批准。${autoText ? `\n${autoText}` : ''}`
    const message = Object.freeze({
      id: randomUUID(), role: 'user',
      source: Object.freeze({ kind: FAILURE_SOURCE, sessionId: receipt.sessionId, topicId: receipt.topicId, forwardingRequestId: receipt.id, step }),
      content: Object.freeze([Object.freeze({ type: 'text', text: textLine })]),
    })
    try {
      if (typeof agent?.followup === 'function') agent.followup(message)
      else agent?.session?.append?.('user/message', message, { surfaceOp: 'append' })
    } catch (error) {
      log.warn?.(`question-handoff 失败提示投递失败：${safeError(error)}`)
    }
    if (auto) log.warn?.(`question-handoff 内部失败 step=${step} auto=${repairAutoLog(auto)}`)
  }

  function finishFailure(receipt, step, reason) {
    if (terminal(receipt)) return receipt
    receipt.state = 'failed'
    receipt.error = { step, reason }
    receipt.settleResolve?.({ status: 'failed', ok: false, step, reason })
    abortSend(receipt)
    release(receipt)
    return receipt
  }

  /**
   * 全新建一条 receipt：状态、settled、settle/cancel 都在**任何 await 之前**装好，
   * 这样入队前的绑定/续接 await 窗口里也能被真人答复或取消（不再出现「已答仍发通知」）。
   */
  function createReceipt(base) {
    const receipt = receiptOf(base, {})
    receipt.settled = new Promise((resolve) => { receipt.settleResolve = resolve })
    // 发送信号：非枚举内部字段（不改变回执可枚举形状；重复视图不需要它，取消走原 receipt）。
    const sendController = new AbortController()
    Object.defineProperty(receipt, 'sendController', { value: sendController, enumerable: false })

    receipt.settle = (answer) => {
      // 真人答复优先：终态后不再改写（⛔ 不把已送达/已失败重新标成 answered）。
      if (terminal(receipt)) return receipt
      receipt.state = 'answered'
      receipt.answer = answer
      receipt.settleResolve?.({ status: 'answered', ok: true })
      abortSend(receipt)
      release(receipt)
      try { receipt.handle?.cancel?.('answered') } catch { /* 已运行则只记录 */ }
      return receipt
    }
    receipt.cancel = (reason) => cancelReceipt(receipt, reason ?? 'cancelled')
    return receipt
  }

  /**
   * 受理一条提问转交：快速校验 + 入同一队列；返回内存 receipt（o k 只表示已受理入队）。
   */
  async function notifyQuestion(agent, payload) {
    if (!config.questionHandoff?.enabled) throw new Error('question-handoff 未显式启用')
    if (config.mode !== 'continuable' || config.observeOnly) throw new Error('question-handoff 只在 continuable 全控模式提供')
    const request = payload && typeof payload === 'object' ? payload : {}
    const forwardingRequestId = text(request.forwardingRequestId)
    const questions = Array.isArray(request.questions) ? request.questions : []
    const sessionId = sessionIdOf(agent)
    // 去重键：durable 会话标识 + 请求标识；跨 parent/scope 不串（不同 session 就是不同键，缺任一项不进账）。
    const dedupeKey = sessionId && forwardingRequestId && questions.length > 0
      ? `${sessionId}\u0000${forwardingRequestId}`
      : ''
    // 去重先于 closed：同一请求重复到达仍回同一 receipt 活视图（⛔ 不复活、不重发、零额外通知）。
    if (dedupeKey) {
      const known = receipts.get(dedupeKey)
      if (known) return duplicateReceiptOf(known)
    }
    if (closed) throw new Error('question-handoff provider 已关闭')
    // 失败收口/派修用的实时快照（在后续 await 过程中逐项填充）：用于证明回执到达时仍属同一作用域/代际/child。
    let snapshot
    let topicId = ''
    let bindingGeneration = null
    let key = ''
    let childId = ''
    let pool
    const base = {
      api: QUESTION_HANDOFF_API, ok: false, id: forwardingRequestId, duplicate: false,
      sessionId, topicId: '', generation: null, childId: '', state: 'new', at: clock(),
      error: null, settleResolve: null, settled: null,
    }
    // settle/cancel 在**任何 await 之前**装好：下面的绑定/续接 await 窗口里真人答复也能落地。
    const receipt = createReceipt(base)
    if (dedupeKey) Object.defineProperty(receipt, 'lifecycleKey', { value: dedupeKey, enumerable: false })
    if (!forwardingRequestId || questions.length === 0) {
      silentCancel(receipt, 'invalid-payload', 'forwardingRequestId/questions 缺失')
      return receipt
    }
    // 同步预占：任何 await 之前先占位，并发同 session+id 不会重复入队/计费；之后命中同一条 receipt。
    if (dedupeKey) {
      receipts.set(dedupeKey, receipt)
      active.set(dedupeKey, receipt)
    }

    if (!sessionId) { silentCancel(receipt, 'session-unavailable'); return receipt }
    if (!scopeAllowed(agent)) { silentCancel(receipt, 'scope-denied'); return receipt }
    const requestEpoch = epochOf(agent)
    if (requestEpoch === null) { silentCancel(receipt, 'scope-denied'); return receipt }
    let goal
    try { goal = ctx.goals.get(agent) } catch { goal = undefined }
    if (!goal) { silentCancel(receipt, 'goal-unavailable'); return receipt }
    snapshot = { id: goal.id, revision: goal.revision, phase: goal.phase, activation: goal.activation }
    topicId = canonicalTopicOf(goal.objective, config.objectivePrefix) ?? ''
    if (!topicId) { silentCancel(receipt, 'topic-unavailable'); return receipt }
    if (!path.isAbsolute(workspaceRoot)) { silentCancel(receipt, 'workspace-root-invalid'); return receipt }
    const binding = safeGet(bindingServiceName)
    const boundTopics = typeof binding === 'function' ? binding : binding?.boundTopics
    if (typeof boundTopics !== 'function') { silentCancel(receipt, 'binding-service-missing'); return receipt }
    const readRows = async () => Promise.resolve(boundTopics(workspaceRoot, sessionId))
    const unique = async () => {
      let rows
      try { rows = await readRows() } catch (error) { return { code: 'binding-read-failed', detail: safeError(error) } }
      const matched = rowsMatch(rows, topicId, sessionId)
      if (matched.length === 0) return { code: 'topic-unbound' }
      if (matched.length > 1) return { code: 'binding-ambiguous', detail: `matched=${matched.length}` }
      const generation = generationOf(matched[0])
      if (generation === null) return { code: 'generation-invalid' }
      return { code: '', row: matched[0], generation }
    }
    /** 派修/迟到失败提示的实时门槛：同一精确活 agent、同作用域/代际、同 goal/topic/绑定代际/child；卸载后一律拒绝。 */
    const receiptEligible = async () => {
      if (closed) return false
      if (epochOf(agent) !== requestEpoch) return false
      if (!scopeAllowed(agent)) return false
      try {
        if (ctx.agents?.get?.(agent.id) !== agent) return false
      } catch {
        return false
      }
      if (snapshot) {
        let nowGoal
        try { nowGoal = ctx.goals.get(agent) } catch { return false }
        if (!nowGoal || nowGoal.id !== snapshot.id || nowGoal.revision !== snapshot.revision
          || nowGoal.phase !== snapshot.phase || nowGoal.activation !== snapshot.activation) return false
        if (topicId && canonicalTopicOf(nowGoal.objective, config.objectivePrefix) !== topicId) return false
      }
      if (topicId && bindingGeneration !== null) {
        const again = await unique()
        if (again.code || again.generation !== bindingGeneration) return false
        // await 回来后重新核：期间可能已停用/换代/换 goal/换绑定/换 agent。
        if (closed || epochOf(agent) !== requestEpoch || !scopeAllowed(agent)) return false
        try {
          if (ctx.agents?.get?.(agent.id) !== agent) return false
          if (snapshot) {
            const nowGoal = ctx.goals.get(agent)
            if (!nowGoal || nowGoal.id !== snapshot.id || nowGoal.revision !== snapshot.revision
              || nowGoal.phase !== snapshot.phase || nowGoal.activation !== snapshot.activation) return false
            if (topicId && canonicalTopicOf(nowGoal.objective, config.objectivePrefix) !== topicId) return false
          }
        } catch {
          return false
        }
      }
      if (key && pool && childId) {
        const live = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
        if (text(live?.id) !== childId) return false
      }
      return true
    }
    Object.defineProperty(receipt, 'eligibleNow', { value: receiptEligible, enumerable: false })
    // 只查作用域/代际/精确活实例：停用、关闭或换代后一律合理取消，不进入失败/派修/迟到提示。
    const scopeStop = () => {
      if (closed) return 'closed'
      if (epochOf(agent) !== requestEpoch) return 'plugin-changed'
      try {
        if (!scopeAllowed(agent)) return 'scope-denied'
        if (ctx.agents?.get?.(agent.id) !== agent) return 'agent-gone'
      } catch {
        return 'agent-gone'
      }
      return ''
    }
    const accepted = await unique()
    // await 窗口里可能已被真人答复或取消：不再入队、不再观察、不再发送。
    if (terminal(receipt)) return receipt
    if (accepted.code) { silentCancel(receipt, accepted.code, accepted.detail); return receipt }
    {
      const stop = scopeStop()
      if (stop) { stopFor(stop); return receipt }
    }
    const { generation } = accepted
    bindingGeneration = generation
    let continuation
    try { continuation = await options.ensureContinuation() } catch (error) {
      if (terminal(receipt)) return receipt
      {
        const stop = scopeStop()
        if (stop) { stopFor(stop); return receipt }
      }
      finishFailure(receipt, 'continuation-unavailable', safeError(error))
      await reportFailure(agent, receipt, 'continuation-unavailable', safeError(error))
      return receipt
    }
    if (terminal(receipt)) return receipt
    {
      const stop = scopeStop()
      if (stop) { stopFor(stop); return receipt }
    }
    pool = continuation?.pool
    key = continuationKey(goal, config.objectivePrefix)
    const original = pool?.entries?.get?.(key) ?? pool?.durable?.get?.(key)
    childId = text(original?.id)
    if (!childId) {
      const stop = scopeStop()
      if (stop) { stopFor(stop); return receipt }
      finishFailure(receipt, 'observer-child-missing', '该专题没有在案观察者 child；按要求不新建/不换人')
      await reportFailure(agent, receipt, 'observer-child-missing', '该专题没有在案观察者 child')
      return receipt
    }
    if (terminal(receipt)) return receipt
    Object.assign(receipt, { topicId, generation, childId, ok: true, state: 'queued' })

    /** 任何发送前的同步/异步复核：agent/goal 快照/权威行/child/closed/receipt 状态。任一变化都 silent cancel。 */
    async function revalidate() {
      if (closed) return { code: 'closed' }
      if (receipt.state === 'answered' || receipt.state === 'cancelled' || receipt.state === 'failed' || receipt.state === 'notified') return { code: receipt.state }
      if (epochOf(agent) !== requestEpoch) return { code: 'plugin-changed' }
      if (!inScope(agent) || ctx.agents.get(agent.id) !== agent) return { code: 'agent-gone' }
      let nowGoal
      try { nowGoal = ctx.goals.get(agent) } catch { return { code: 'goal-unreadable' } }
      if (!nowGoal || nowGoal.id !== snapshot.id || nowGoal.revision !== snapshot.revision
        || nowGoal.phase !== snapshot.phase || nowGoal.activation !== snapshot.activation) return { code: 'goal-changed' }
      if (canonicalTopicOf(nowGoal.objective, config.objectivePrefix) !== topicId) return { code: 'topic-changed' }
      const again = await unique()
      if (again.code) return { code: again.code, detail: again.detail }
      // await 回来后必须再同步核一次：终态/closed/scope/goal 快照/child 可能已变。
      const afterAwait = syncGuard()
      if (afterAwait) return { code: afterAwait }
      if (again.generation !== generation) return { code: 'generation-changed' }
      const liveOriginal = pool?.entries?.get?.(key) ?? pool?.durable?.get?.(key)
      if (text(liveOriginal?.id) !== childId) return { code: 'child-changed' }
      return { code: '' }
    }

    /** 无 await 的同步门：closed/终态/scope/live agent/goal 快照/topic/原 child。 */
    function syncGuard() {
      if (closed) return 'closed'
      if (receipt.state === 'answered') return 'answered'
      if (receipt.state === 'cancelled') return 'cancelled'
      if (receipt.state === 'failed' || receipt.state === 'notified') return receipt.state
      if (epochOf(agent) !== requestEpoch) return 'plugin-changed'
      if (!scopeAllowed(agent) || ctx.agents.get(agent.id) !== agent) return 'agent-gone'
      let nowGoal
      try { nowGoal = ctx.goals.get(agent) } catch { return 'goal-unreadable' }
      if (!nowGoal || nowGoal.id !== snapshot.id || nowGoal.revision !== snapshot.revision
        || nowGoal.phase !== snapshot.phase || nowGoal.activation !== snapshot.activation) return 'goal-changed'
      if (canonicalTopicOf(nowGoal.objective, config.objectivePrefix) !== topicId) return 'topic-changed'
      const live = pool?.entries?.get?.(key) ?? pool?.durable?.get?.(key)
      if (text(live?.id) !== childId) return 'child-changed'
      return ''
    }

    function stopFor(code) {
      if (code === 'answered' || code === 'cancelled' || code === 'closed' || code === 'notified' || code === 'failed') return
      silentCancel(receipt, code)
    }

    const controller = new AbortController()
    let handle
    const task = async () => {
      if (closed || receipt.state === 'answered' || receipt.state === 'cancelled') return
      receipt.state = 'running'
      const queuedCheck = await revalidate()
      if (queuedCheck.code) { stopFor(queuedCheck.code); return }
      // revalidate 返回后、真正 observe 前同步再查一次（不留微任务窗口）。
      const beforeObserve = syncGuard()
      if (beforeObserve) { stopFor(beforeObserve); return }
      const prompt = buildQuestionHandoffPrompt({
        forwardingRequestId,
        questions,
        context: { sessionId, topicId, generation, observerKey: key, childId },
      })
      let out
      try {
        out = await continuation.observe({
          parent: agent,
          goal,
          prompt,
          signal: controller.signal,
          timeoutMs: config.timeoutMs,
          agentOptions: agentOptionsFor(agent),
          allowReplacement: false,
          requireExistingSessionId: childId,
        })
      } catch (error) {
        if (receipt.state === 'answered' || receipt.state === 'cancelled') return
        const stop = scopeStop()
        if (stop) { stopFor(stop); return }
        finishFailure(receipt, 'observe-failed', safeError(error))
        await reportFailure(agent, receipt, 'observe-failed', safeError(error))
        return
      }
      if (receipt.state === 'answered' || receipt.state === 'cancelled') return
      if (!out || out.status !== 'completed') {
        const stop = scopeStop()
        if (stop) { stopFor(stop); return }
        finishFailure(receipt, 'observe-not-completed', out?.code ?? out?.reason ?? 'not-completed')
        await reportFailure(agent, receipt, 'observe-not-completed', out?.code ?? out?.reason ?? 'not-completed')
        return
      }
      // observe 返回后先同步核：停用/换代/作用域或 goal/child 变化时不得再解析/通知/派修。
      const afterObserve = syncGuard()
      if (afterObserve) { stopFor(afterObserve); return }
      let ack
      try {
        ack = parseQuestionHandoffAck(String(out.output ?? ''), { forwardingRequestId, questions })
      } catch (error) {
        const stop = scopeStop()
        if (stop) { stopFor(stop); return }
        finishFailure(receipt, 'ack-invalid', safeError(error))
        await reportFailure(agent, receipt, 'ack-invalid', safeError(error))
        return
      }
      // 窗口 A：notifierFactory 可能悬挂；等它之前先同步核 closed/已答/取消/开关/作用域。
      const beforeFactory = syncGuard()
      if (beforeFactory) { stopFor(beforeFactory); return }
      let notifier = null
      if (typeof options.notifierFactory === 'function') {
        // factory 同步抛错沿用原语义：按 transport 不可用处理（visible），不升格成队列任务失败。
        let pendingFactory
        try { pendingFactory = options.notifierFactory() } catch { pendingFactory = null }
        const factoryOut = await bounded(pendingFactory, notifyTimeoutMs, receipt.sendController.signal)
        if (factoryOut.kind === 'aborted') return // 已答/取消/卸载：不再发送
        if (factoryOut.kind === 'timeout') {
          const stop = scopeStop()
          if (stop) { stopFor(stop); return }
          const reason = `notifierFactory 等待超过 notifyTimeoutMs=${notifyTimeoutMs}；没有发送、结果未知（不重试、不写已送达）`
          finishFailure(receipt, 'notifier-factory-timeout', reason)
          await reportFailure(agent, receipt, 'notifier-factory-timeout', reason, { delivery: '未确认送达' })
          return
        }
        // kind==='error' 与 factory 返回非函数都按 transport 不可用处理（下面统一可见失败）。
        notifier = factoryOut.kind === 'value' ? factoryOut.value : null
      }
      // 窗口 B：factory 等待期间状态/绑定/child/goal 都可能变；真正 spawn 前再核一次。
      const beforeSend = await revalidate()
      if (beforeSend.code) { stopFor(beforeSend.code); return }
      // revalidate 返回后、真正 notifier() 前同步再查一次（不留微任务窗口）。
      const beforeNotify = syncGuard()
      if (beforeNotify) { stopFor(beforeNotify); return }
      if (typeof notifier !== 'function') {
        finishFailure(receipt, 'transport-unavailable', 'question-notifier 未提供；不能声称已通知真人')
        await reportFailure(agent, receipt, 'transport-unavailable', 'question-notifier 未提供')
        return
      }
      const notifyText = notificationText(questions, receipt, ack)
      // notifier 阶段同样有界，并把发送信号交给 transport（取消/卸载/已答可中止，生产侧 QUESTION_ABORTED* 可达）。
      // 同步抛错沿用原语义：可见失败 transport-threw（不升格成队列任务失败）。
      let pendingSent
      try {
        pendingSent = notifier({ text: notifyText, signal: receipt.sendController.signal })
      } catch (error) {
        if (receipt.state === 'answered' || receipt.state === 'cancelled') { receipt.sendAttempted = true; return }
        const stop = scopeStop()
        if (stop) { receipt.sendAttempted = true; stopFor(stop); return }
        finishFailure(receipt, 'transport-threw', safeError(error))
        await reportFailure(agent, receipt, 'transport-threw', safeError(error))
        return
      }
      const sentOut = await bounded(pendingSent, notifyTimeoutMs, receipt.sendController.signal)
      if (sentOut.kind === 'aborted') {
        // 已答/取消/卸载：真实结果未知；只记录「已尝试发送」，⛔ 不写 messageId、⛔ 不改写已发生的事实。
        receipt.sendAttempted = true
        return
      }
      if (sentOut.kind === 'timeout') {
        receipt.sendAttempted = true
        const stop = scopeStop()
        if (stop) { stopFor(stop); return }
        const reason = `notifier 等待超过 notifyTimeoutMs=${notifyTimeoutMs}；结果未知（不重试、不写已送达）`
        finishFailure(receipt, 'transport-timeout', reason)
        await reportFailure(agent, receipt, 'transport-timeout', reason, { delivery: '未确认送达' })
        return
      }
      if (sentOut.kind === 'error') {
        if (receipt.state === 'answered' || receipt.state === 'cancelled') { receipt.sendAttempted = true; return }
        const stop = scopeStop()
        if (stop) { receipt.sendAttempted = true; stopFor(stop); return }
        finishFailure(receipt, 'transport-threw', safeError(sentOut.error))
        await reportFailure(agent, receipt, 'transport-threw', safeError(sentOut.error))
        return
      }
      const sent = sentOut.value
      if (receipt.state === 'answered' || receipt.state === 'cancelled') {
        // 已发送后真人答复/卸载：保留 answered/cancelled 事实，只记实际发送结果，不改写、不假撤回。
        receipt.sendAttempted = true
        if (sent?.ok === true) receipt.messageId = text(sent.messageId)
        return
      }
      if (!sent || sent.ok !== true || !text(sent.messageId)) {
        const stop = scopeStop()
        if (stop) { stopFor(stop); return }
        finishFailure(receipt, 'transport-failed', sent?.reason || 'transport 未确认送达')
        await reportFailure(agent, receipt, 'transport-failed', sent?.reason || 'transport 未确认送达')
        return
      }
      receipt.state = 'notified'
      receipt.messageId = sent.messageId
      receipt.settleResolve?.({ status: 'notified', ok: true, messageId: sent.messageId })
      release(receipt)
    }
    handle = queue.enqueue(key, task, { signal: controller.signal })
    receipt.handle = handle
    handle.promise.then((result) => {
      if (result.status === 'cancelled' || result.status === 'closed') cancelReceipt(receipt, result.reason || result.status)
      else if (result.status === 'failed') {
        if (receipt.state !== 'failed') {
          const stop = scopeStop()
          if (stop) { cancelReceipt(receipt, stop); return }
          finishFailure(receipt, 'queue-task-failed', safeError(result.error))
          void reportFailure(agent, receipt, 'queue-task-failed', safeError(result.error))
        }
      }
    })

    return receipt
  }

  /** 未绑定/读库失败/scope 不匹配等：技术日志 + 静默取消；不改用户可见文本、不 followup、不派修。 */
  function terminal(receipt) {
    return receipt.state === 'notified' || receipt.state === 'failed' || receipt.state === 'cancelled' || receipt.state === 'answered'
  }

  function silentCancel(receipt, code, detail) {
    if (terminal(receipt)) return receipt
    receipt.state = 'cancelled'
    receipt.cancelReason = code
    receipt.technical = detail ?? null
    log.info?.(`question-handoff 静默不转交：${code}${detail ? ` ${detail}` : ''}`)
    receipt.settleResolve?.({ status: 'cancelled', ok: false, reason: code })
    abortSend(receipt)
    release(receipt)
    return receipt
  }

  function cancelReceipt(receipt, reason) {
    if (terminal(receipt)) return receipt
    receipt.state = 'cancelled'
    receipt.cancelReason = reason
    receipt.settleResolve?.({ status: 'cancelled', ok: false, reason })
    abortSend(receipt)
    release(receipt)
    return receipt
  }

  function notificationText(questions, receipt, ack) {
    const lines = [`【观察者收到提问转交 · 待真人回答】专题 ${receipt.topicId}（generation ${receipt.generation ?? '未知'}；child ${receipt.childId}）`]
    questions.forEach((question, index) => {
      lines.push(`${index + 1}. ${text(question.question)}${question.header ? `（${question.header}）` : ''}${question.multiSelect === true ? '［多选］' : ''}`)
      if (text(question.detail)) {
        lines.push(`   详情（原文）：${question.detail}`)
      }
      if (Array.isArray(question.options)) {
        question.options.forEach((option, optionIndex) => {
          lines.push(`   ${optionIndex + 1}) ${text(option.label)}${text(option.description) ? ` — ${option.description}` : ''}`)
        })
      }
    })
    lines.push('以上是完整问题与全部选项；请回到 GUI 弹窗回答。观察者只登记，不代答、不批准；本通知不代表真人已答。')
    return lines.join('\n')
  }

  function dispose(reason = 'unloaded') {
    closed = true
    // 只收在途：取消 + abort 发送信号让悬挂的 factory/notifier 尽快收尾；receipts 去重账保留（重复请求仍同回执、零重发）。
    for (const receipt of [...active.values()]) cancelReceipt(receipt, reason)
    active.clear()
  }

  return {
    notifyQuestion,
    dispose,
    activeCount: () => active.size,
    api: QUESTION_HANDOFF_API,
  }
}
