// GENERATED-BY: DSH 子 agent（observer-handoff-wiring-round49，2026-12-10 +08:00，`Get-Date` 实测）
// LAST-EDIT: 2026-12-10 02:35 +08:00（`Get-Date` 实测）：scope 复用 question-handoff-scope 镜像（isRoot/matchedProject/sessionIdOf），
//            在任何 goal/DB/continuation 与 queue/发送前校验；generation 对齐安全非负整数；revalidate await 返回后 syncGuard。
// PURPOSE: 把「主会话提问 → 原观察者」做成 goal-observer 内部可复核的 provider：显式 enabled + continuable 全控模式才
//          提供 goalObserver.questionHandoffApi='1' / notifyQuestion；用**同一** turnQueue 与普通观察轮串行；排到后重核
//          绑定/goal/专题/原 child，只用严格 observe(allowReplacement:false, requireExistingSessionId) 一次；专用 policy/ACK；
//          ACK 通过才通知；失败对主 agent 可见并尝试 frameworkRepair.submit(wait:false)，不假装送达/修复。
// ORIGIN: 父 2026-12-10 任务（observer-handoff-wiring-round49）；FRAMEWORK_EXPECTATIONS §15.10；question-handoff-protocol.mjs；
//          observer-turn-queue.mjs；observer-continuation.mjs 的 canonicalTopicOf/continuationKey/pool entries。
// CUMULATIVE-DELTA: 首版。无持久账；通知走注入的 notifierFactory（实际 transport 由 2cb 的 question-notifier.mjs 提供）。
//
// ═══════════════════════ 责任边界 ═══════════════════════
//   1. 只登记/转交，不代答：不选选项、不写答案、不返回伪答案；GUI 答案原样返回。
//   2. ACK 只表示观察者已登记，不是送达/真人回答/批准。
//   3. 不新建观察者 child、不换人、不重置预算、不 recover/reset；找不到原 child 就可见失败。
//   4. 失败分类：缺 binding 服务/缺匹配行/缺原 child/ACK 非法/transport 失败 ⇒ 可见失败 + 尝试修复；
//      已答/绑定或 child 变化/卸载 ⇒ 合理取消，不派修、不发送。
//   5. 不真实发送：notifierFactory 未注入或 transport 失败都如实报；⛔ 不默认发、不伪造 messageId。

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

/**
 * 创建提问转交 provider。所有依赖都由 index 显式注入，便于离线测试。
 * @param {object} options
 * @param {object} options.ctx 宿主 ctx（agents/goals/get/followup 由 agent 提供）
 * @param {object} options.config normalizeSettings 结果（含 questionHandoff/objectivePrefix/timeoutMs/provider/model）
 * @param {object} options.queue observer-turn-queue 实例（index 唯一实例）
 * @param {()=>Promise<object>} options.ensureContinuation index 的懒建续接
 * @param {(agent:object)=>{provider?:string,model?:string,maxTokens?:number}} [options.agentOptionsFor] 模型参数
 * @param {()=>Promise<Function|null>} [options.notifierFactory] 返回 notifier({text,signal?})；null = transport 不可用
 * @param {object} [options.log] 日志器
 * @returns {{notifyQuestion:Function, dispose:Function, activeCount:Function}}
 */
export function createQuestionHandoffProvider(options) {
  const { ctx, config, queue } = options
  const log = options.log ?? { info() {}, warn() {} }
  const agentOptionsFor = options.agentOptionsFor ?? (() => ({ provider: config.provider, model: config.model, maxTokens: config.maxTokens }))
  const inScope = options.scope ?? (() => true)
  const clock = options.clock ?? Date.now
  /** `${sessionId}\0${forwardingRequestId}` -> 活动 receipt。只在本进程内存，不跨 session 混。 */
  const active = new Map()
  let closed = false

  const handoff = config.questionHandoff ?? {}
  const workspaceRoot = text(handoff.workspaceRoot)
  const bindingServiceName = text(handoff.bindingService) || 'topicBinding'
  const projectRoots = normalizeProjectRoots([workspaceRoot])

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

  function repairService() {
    const service = safeGet('frameworkRepair')
    return service && typeof service.submit === 'function' ? service : null
  }

  /**
   * 失败可见：写一条 goal-observer-error + followup（有则用），并尝试 frameworkRepair.submit(wait:false)。
   * ⛔ 不写「已送达」；repair 缺失也如实说明。
   */
  async function reportFailure(agent, receipt, step, reason, { repair = true } = {}) {
    const textLine = `【提问转交失败 · 未送达】步骤=${step}；原因=${reason}；专题=${receipt.topicId || '(无)'}；观察者 child=${receipt.childId || '(无)'}；转交标识=${receipt.id || '(无)'}。\nGUI 弹窗照常显示，请直接在 GUI 回答。⛔ 没有代答、没有直发兜底；这条不是批准。`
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
    if (!repair) return
    const service = repairService()
    if (!service) {
      log.warn?.('question-handoff 内部失败：宿主没有 frameworkRepair 服务，未派修（闭环仍未恢复）')
      return
    }
    try {
      await service.submit({
        parent: agent,
        input: {
          scope: `goal-observer:question-handoff:session-${text(receipt.sessionId).slice(0, 64)}`,
          capability: 'framework-defect',
          original_operation: `ask_user_question 转交原观察者（session=${receipt.sessionId}，topic=${receipt.topicId}，step=${step}）`,
          error_output: `${step}: ${reason}`,
          continue_at: '同一条提问事件重新触发并真实收到完整问题与选项',
          version: 'goal-observer/question-handoff 0.1.0',
          problem_key: `goal-observer-question-handoff:${step}:${receipt.sessionId}`,
        },
        wait: false,
      })
    } catch (error) {
      log.warn?.(`question-handoff frameworkRepair 提交失败（未宣称已修复）：${safeError(error)}`)
    }
  }

  function finishFailure(receipt, step, reason) {
    if (receipt.state === 'failed' || receipt.state === 'cancelled' || receipt.state === 'notified') return receipt
    receipt.state = 'failed'
    receipt.error = { step, reason }
    receipt.settleResolve?.({ status: 'failed', ok: false, step, reason })
    return receipt
  }

  /**
   * 受理一条提问转交：快速校验 + 入同一队列；返回内存 receipt（o k 只表示已受理入队）。
   */
  async function notifyQuestion(agent, payload) {
    if (closed) throw new Error('question-handoff provider 已关闭')
    if (!config.questionHandoff?.enabled) throw new Error('question-handoff 未显式启用')
    if (config.mode !== 'continuable' || config.observeOnly) throw new Error('question-handoff 只在 continuable 全控模式提供')
    const request = payload && typeof payload === 'object' ? payload : {}
    const forwardingRequestId = text(request.forwardingRequestId)
    const questions = Array.isArray(request.questions) ? request.questions : []
    const sessionId = sessionIdOf(agent)
    const base = {
      api: QUESTION_HANDOFF_API, ok: false, id: forwardingRequestId, duplicate: false,
      sessionId, topicId: '', generation: null, childId: '', state: 'new', at: clock(),
      error: null, settleResolve: null, settled: null,
    }
    const receipt = receiptOf(base, {})
    receipt.settled = new Promise(resolve => { receipt.settleResolve = resolve })
    if (!forwardingRequestId || questions.length === 0) {
      silentCancel(receipt, 'invalid-payload', 'forwardingRequestId/questions 缺失')
      return receipt
    }
    // 同步预占：任何 await 之前先占位，并发同 session+id 不会重复入队/计费。
    const dedupeKey = `${sessionId}\u0000${forwardingRequestId}`
    const existing = active.get(dedupeKey)
    if (existing) return { ...existing, duplicate: true }
    active.set(dedupeKey, receipt)

    if (!sessionId) { silentCancel(receipt, 'session-unavailable'); return receipt }
    if (!scopeAllowed(agent)) { silentCancel(receipt, 'scope-denied'); return receipt }
    let goal
    try { goal = ctx.goals.get(agent) } catch { goal = undefined }
    if (!goal) { silentCancel(receipt, 'goal-unavailable'); return receipt }
    const snapshot = { id: goal.id, revision: goal.revision, phase: goal.phase, activation: goal.activation }
    const topicId = canonicalTopicOf(goal.objective, config.objectivePrefix) ?? ''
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
    const accepted = await unique()
    if (accepted.code) { silentCancel(receipt, accepted.code, accepted.detail); return receipt }
    const { generation } = accepted
    let continuation
    try { continuation = await options.ensureContinuation() } catch (error) {
      finishFailure(receipt, 'continuation-unavailable', safeError(error))
      await reportFailure(agent, receipt, 'continuation-unavailable', safeError(error))
      return receipt
    }
    const pool = continuation?.pool
    const key = continuationKey(goal, config.objectivePrefix)
    const original = pool?.entries?.get?.(key) ?? pool?.durable?.get?.(key)
    const childId = text(original?.id)
    if (!childId) {
      finishFailure(receipt, 'observer-child-missing', '该专题没有在案观察者 child；按要求不新建/不换人')
      await reportFailure(agent, receipt, 'observer-child-missing', '该专题没有在案观察者 child')
      return receipt
    }
    Object.assign(receipt, { topicId, generation, childId, ok: true, state: 'queued' })

    /** 任何发送前的同步/异步复核：agent/goal 快照/权威行/child/closed/receipt 状态。任一变化都 silent cancel。 */
    async function revalidate() {
      if (closed) return { code: 'closed' }
      if (receipt.state === 'answered' || receipt.state === 'cancelled' || receipt.state === 'failed' || receipt.state === 'notified') return { code: receipt.state }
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
        finishFailure(receipt, 'observe-failed', safeError(error))
        await reportFailure(agent, receipt, 'observe-failed', safeError(error))
        return
      }
      if (receipt.state === 'answered' || receipt.state === 'cancelled') return
      if (!out || out.status !== 'completed') {
        finishFailure(receipt, 'observe-not-completed', out?.code ?? out?.reason ?? 'not-completed')
        await reportFailure(agent, receipt, 'observe-not-completed', out?.code ?? out?.reason ?? 'not-completed')
        return
      }
      let ack
      try {
        ack = parseQuestionHandoffAck(String(out.output ?? ''), { forwardingRequestId, questions })
      } catch (error) {
        finishFailure(receipt, 'ack-invalid', safeError(error))
        await reportFailure(agent, receipt, 'ack-invalid', safeError(error))
        return
      }
      // 窗口 A：notifierFactory 可能悬挂；等它之前先同步核 closed/已答/取消。
      if (closed || receipt.state === 'answered' || receipt.state === 'cancelled') return
      let notifier = null
      try { notifier = await options.notifierFactory?.() } catch { notifier = null }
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
      let sent
      try { sent = await notifier({ text: notifyText }) } catch (error) {
        if (receipt.state === 'answered' || receipt.state === 'cancelled') { receipt.sendAttempted = true; return }
        finishFailure(receipt, 'transport-threw', safeError(error))
        await reportFailure(agent, receipt, 'transport-threw', safeError(error))
        return
      }
      if (receipt.state === 'answered' || receipt.state === 'cancelled') {
        // 已发送后真人答复/卸载：保留 answered/cancelled 事实，只记实际发送结果，不改写、不假撤回。
        receipt.sendAttempted = true
        if (sent?.ok === true) receipt.messageId = text(sent.messageId)
        return
      }
      if (!sent || sent.ok !== true || !text(sent.messageId)) {
        finishFailure(receipt, 'transport-failed', sent?.reason || 'transport 未确认送达')
        await reportFailure(agent, receipt, 'transport-failed', sent?.reason || 'transport 未确认送达')
        return
      }
      receipt.state = 'notified'
      receipt.messageId = sent.messageId
      receipt.settleResolve?.({ status: 'notified', ok: true, messageId: sent.messageId })
    }
    handle = queue.enqueue(key, task, { signal: controller.signal })
    receipt.handle = handle
    handle.promise.then((result) => {
      if (result.status === 'cancelled' || result.status === 'closed') cancelReceipt(receipt, result.reason || result.status)
      else if (result.status === 'failed') {
        if (receipt.state !== 'failed') {
          finishFailure(receipt, 'queue-task-failed', safeError(result.error))
          void reportFailure(agent, receipt, 'queue-task-failed', safeError(result.error))
        }
      }
    })

    receipt.settle = (answer) => {
      if (receipt.state === 'notified' || receipt.state === 'failed' || receipt.state === 'cancelled') return
      receipt.state = 'answered'
      receipt.answer = answer
      receipt.settleResolve?.({ status: 'answered', ok: true })
      try { handle.cancel('answered') } catch { /* 已运行则只记录 */ }
    }
    receipt.cancel = (reason) => cancelReceipt(receipt, reason ?? 'cancelled')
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
    return receipt
  }

  function cancelReceipt(receipt, reason) {
    if (receipt.state === 'notified' || receipt.state === 'failed' || receipt.state === 'cancelled' || receipt.state === 'answered') return receipt
    receipt.state = 'cancelled'
    receipt.cancelReason = reason
    receipt.settleResolve?.({ status: 'cancelled', ok: false, reason })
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
