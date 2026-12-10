// GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
// LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
// PURPOSE: ask_user_question 事件（user-questions/request）的独立薄桥：当前有效绑定专题的根会话在事件发生时把
//   完整问题与完整选项交给原观察者（goalObserver.notifyQuestion，questionHandoffApi='1'），GUI 仍然立刻显示并原样返回真人答案。
//   ⚠️ 转交本身会让原观察者产生一次正常计费的回合（observer 开销）；本桥没有提示词/润色模型调用，也不把该开销归因为自己的用量。
// ORIGIN: install/dsh-communication/question-bridge.mjs（0.1.0 逐字语义迁移）+ topic-binding.mjs/core.mjs 的作用域判定
//   + observer 协调后的最终接口 goalObserver.questionHandoffApi/notifyQuestion(receipt)。
// CUMULATIVE-DELTA: 首版（源码插件 0.1.0，目标包 1.0.0）。
//   与源实现相比只有四处**接线**差异，语义未改：
//     a) 绑定查询由宿主服务注入（options.bindings），未注入/形状不符 ⇒ fail closed（完全不转交且只告警一次）；
//     b) 项目范围来自配置 projects 的**绝对路径**前缀（多项目、最长优先；相对路径丢弃，作用域不随运行 cwd 漂移）；
//     c) 观察者/修复服务名可配（observerService/repairService，缺省仍是 goalObserver/frameworkRepair）；
//     d) 绑定查询允许返回 Promise（权威实现可能要从服务/库异步取）：同步返回值走「判定后立刻 next()」的原有路径，
//        Promise 则在 bindingTimeoutMs 内**有界等待**（超时按未绑定处理并告警一次），⛔ 不让卡住的 provider 冻住 GUI。
//   保留不变：⓵只对「本项目 + 根会话 + 当前有效绑定专题」动手，其余完全 next() 无提示；
//   ⓶先启动转交、立刻调用 next() 且只调一次，返回 next() 的原始 answer 对象；⓷转交失败（服务缺失/API 不符/抛错）
//   走主 agent 可见的 followup + frameworkRepair.submit(wait:false)，不直发、不 append 冒充已送达、不建替代观察者；
//   ⓸legacy 无 callId 时用 WeakMap<原 request 对象, UUID> 生成 forwardingRequestId（同一实例去重，独立重问仍然区分）；
//   ⓹receipt.ok=false（观察者内部失败）由观察者自己反馈派修，桥不重复；真人答复/取消时对 receipt 调 settle/cancel；
//   ⓺完整问题与全部选项原顺序浅拷贝转交，不改原 request；⓻timed 超时/迟到答复按宿主原生 source.kind 结算，不把沉默当批准。
// CUMULATIVE-DELTA（r88-handoff，2026-12-10）：只补三处**接线判据**，转交/结算语义未改。
//   ①「真实提问请求」判据：宿主 `user-questions/request` 的 payload 里没有 source（实测 dsh-user-questions
//     `ask()` 只传 `{questions, signal, agent}`），所以来源只能取两处：request.source（若宿主以后带上，必须正好
//     是 'user'）或注入的 `options.turnSource(agent)`（生产接线读 `agent/pre-step` 进入批次里的
//     `message.source.kind`）。两处都拿不到证据 ⇒ fail closed（`turn-source-unavailable` / `turn-source-unknown`），
//     ⛔ 不把「没有证据」当成 user，也 ⛔ 不看问题正文猜来源；非 user 轮次静默跳过、不反馈、不派修。
//   ②绑定服务默认名改为 `topicBinding`（宿主只读 provider 的固定服务名），形状 `{ boundTopics(root, sessionId) }`；
//     调用参数是**命中的项目绝对根**与会话 ID，与 tools/topic-binding.mjs 的 reader 一致。⛔ 没有旧的
//     install/ 路径回退、没有第二条查询路径。
//   ③缺服务 / 读库失败 / 读超时不再被当成「没有绑定」：三种都必须**明确失败**且失败关闭——
//     不转交、GUI 照常 next 一次、主 agent 收到点名步骤的可见说明（`binding-service-missing` /
//     `binding-read-failed` / `binding-read-timeout`）；这几种属于部署/环境问题，**不自动派 frameworkRepair**
//     （修复服务是给代码缺陷用的），说明里如实写明「没有自动派工」。空行数组才是「未绑定」，静默不反馈。

import { randomUUID } from 'node:crypto'
import {
  USER_SOURCE_KIND, matchedProject, normalizeProjectRoots, sessionIdOf, isRoot, sourceKindOf, turnSourceOf,
} from './handoff-scope.mjs'

/** 本桥代码版本（只写进日志与修复输入，不参与判定）。 */
export const BRIDGE_VERSION = '1.0.0'
/** 宿主事件名：ask_user_question 的 service waterfall。 */
export const QUESTION_EVENT = 'user-questions/request'
/** 观察者要求的能力标记；不等 '1' 一律按接口不符处理。 */
export const HANDOFF_API = '1'
/** 观察者服务名（可被配置覆盖）。 */
export const OBSERVER_SERVICE = 'goalObserver'
/** 宿主注入的只读权威绑定服务名（可被配置覆盖）：固定为 topic-binding provider 的服务名。 */
export const BINDING_SERVICE = 'topicBinding'
/** 修复服务名（可被配置覆盖）。 */
export const REPAIR_SERVICE = 'frameworkRepair'
/** 失败反馈消息的 source.kind：不是 user、不是 goal，不触发 goal 轮次。 */
export const FAILURE_SOURCE = 'question-handoff-error'
/** 本轮来源取值：只有 'user' 才允许转交。 */
export const USER_TURN = 'user'
/** 绑定侧失败步骤（都属于「明确失败 + 失败关闭」，⛔ 不是「未绑定」）。 */
export const BINDING_FAILURE_STEPS = Object.freeze(['binding-service-missing', 'binding-read-failed', 'binding-read-timeout'])

const DEFAULT_RETENTION_MS = 30 * 60 * 1000
const DEFAULT_MAX_ENTRIES = 200
/** 异步绑定查询的有界等待：超时按未绑定处理，⛔ 不让 provider 卡住 GUI。 */
const DEFAULT_BINDING_TIMEOUT_MS = 2000
const LOG_LEVELS = ['debug', 'info', 'warn', 'error']

/** legacy 请求对象的转交标识：同一对象同一 UUID，不同对象（独立重问）不同 UUID。无跨重载持久化。 */
const legacyForwardingIds = new WeakMap()

/** 取非空字符串，否则回落默认值。 */
function textOr(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

/** 取安全整数，越界回落默认值。 */
function intOr(value, fallback, min) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.floor(value)
  return rounded >= min ? rounded : fallback
}

/**
 * 插件配置归一化：出厂一律「关 + 空范围」，⛔ 不猜项目、不猜绑定服务。
 * @param {unknown} raw Loader 传进来的 config。
 * @returns {{enabled:boolean,projects:string[],observerService:string,bindingService:string,repairService:string,retentionMs:number,maxEntries:number,bindingTimeoutMs:number,logLevel:string}} 归一化配置。
 */
export function normalizeConfig(raw) {
  const config = raw !== null && typeof raw === 'object' ? raw : {}
  return {
    // 必须显式 true；缺省 / false / "true" 都按关闭处理（不注册监听器）。
    enabled: config.enabled === true,
    projects: normalizeProjectRoots(config.projects),
    observerService: textOr(config.observerService, OBSERVER_SERVICE),
    bindingService: textOr(config.bindingService, BINDING_SERVICE),
    repairService: textOr(config.repairService, REPAIR_SERVICE),
    retentionMs: intOr(config.retentionMs, DEFAULT_RETENTION_MS, 1000),
    maxEntries: intOr(config.maxEntries, DEFAULT_MAX_ENTRIES, 1),
    bindingTimeoutMs: intOr(config.bindingTimeoutMs, DEFAULT_BINDING_TIMEOUT_MS, 50),
    logLevel: LOG_LEVELS.includes(config.logLevel) ? config.logLevel : 'info',
  }
}

/**
 * 逐字统计问题与选项，只用于失败反馈与审计；不改变内容。
 * @param {object} request user-questions/request 事件。
 * @returns {{count:number,textChars:number,optionCount:number}} 摘要。
 */
export function summarizeQuestions(request) {
  const questions = Array.isArray(request?.questions) ? request.questions : []
  let textChars = 0
  let optionCount = 0
  for (const question of questions) {
    textChars += String(question?.question ?? '').length
    optionCount += Array.isArray(question?.options) ? question.options.length : 0
  }
  return { count: questions.length, textChars, optionCount }
}

/**
 * 计算转交标识：优先 wait.callId，其次已有 forwardingRequestId/requestId/callId；
 * legacy 没有标识时按**原 request 实例**生成并缓存（不解析历史、不伪造 callId）。
 * @param {object} request 原请求对象。
 * @param {() => string} makeId 唯一 ID 生成器。
 * @returns {string} 稳定转交标识。
 */
export function forwardingRequestIdOf(request, makeId = randomUUID) {
  if (request === null || typeof request !== 'object') return `legacy-${makeId()}`
  const callId = request?.wait?.callId
  if (typeof callId === 'string' && callId.trim() !== '') return callId.trim()
  for (const key of ['forwardingRequestId', 'requestId', 'callId']) {
    const value = request?.[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  const cached = legacyForwardingIds.get(request)
  if (cached !== undefined) return cached
  const id = `legacy-${makeId()}`
  legacyForwardingIds.set(request, id)
  return id
}

/**
 * 失败文本：点名失败步骤、原因、专题与观察者身份，并说明 GUI/修复路径；⛔ 不写成「已转交」。
 * @param {object} decision 作用域判定结果。
 * @param {object} failure 失败详情。
 * @param {object} repair frameworkRepair 提交结果。
 * @returns {string} 给主 agent 的可见反馈正文。
 */
export function failureText(decision, failure, repair) {
  const counts = failure.counts ?? { count: 0, textChars: 0, optionCount: 0 }
  const repairLine = repair?.state === 'pending'
    ? '正在提交修复（frameworkRepair.submit，wait:false），尚未确认结果；若提交失败会再提示一次。'
    : repair?.state === 'submitted'
      ? `已把同一问题提交给宿主 frameworkRepair 服务（wait:false，只启动不等待；requestId=${repair.requestId || '(服务未返回)'}，状态=${repair.status || '未知'}）。`
      : repair?.state === 'failed'
        ? `自动提交 framework_repair 失败：${repair.reason}。请用宿主工具 framework_repair（action=submit）提交。`
        : repair?.state === 'skipped'
          ? `没有自动派工（${repair.reason || '这一步属于部署/环境问题，不是本桥代码缺陷'}）。请先按上面的步骤把宿主加载配置补齐，再用同一条提问事件复试；⛔ 不要用任意会话或旧安装路径顶替。`
          : `没有自动派工：${repair?.reason ?? 'frameworkRepair 服务不可用'}。请用宿主工具 framework_repair（action=submit）提交。`
  const title = repair?.state === 'skipped'
    ? '【提问转交未执行 · 宿主绑定不可用（本次未转交）】'
    : '【提问转交观察者失败 · 交主 agent 派独立修复子会话】'
  return `${title}主会话这一步用 ask_user_question 问人，插件应把完整问题与选项在事件发生时交给专题观察者，但这一步没有做到。
失败步骤：${failure.step || '未知'}。原因：${failure.reason || '未记录'}。
专题：${decision.topicId || '(未绑定)'}；观察者：${failure.observerKey || '(服务未加载，读不到身份)'}；观察者 childId：${failure.childId || '(未记录)'}；转交标识：${failure.forwardingRequestId || '(无)'}。
本次问题数 ${counts.count}、问题原文 ${counts.textChars} 字、选项 ${counts.optionCount} 个（原文未被本桥改写）。GUI 弹窗照常显示，请直接在那里回答——这条不影响你的回答。
${repairLine}
修复：修好后用同一条提问事件真实复试（能做到真转交给原观察者、且 GUI 答案原样返回才算恢复）。⛔ 本桥没有直发外部通知的兜底，没有代答、没有替代观察者；⛔ 这条不是批准，也不改变 goal 的暂停/armed 状态。`
}

/**
 * 判断这条提问请求是否来自**真人发起的轮次**（唯一放行判据 source.kind='user'）。
 * 取证据的顺序：
 *   ① `request.source`：宿主以后若在 payload 里带来源，必须正好是 'user'（带了但不是 user ⇒ 立即拒绝，不再往下猜）；
 *   ② 注入的 `options.turnSource(agent)`：生产接线由 `agent/pre-step` 进入批次推出 'user' / 'other'；
 *   ③ 两处都没有 ⇒ 拒绝（`turn-source-unavailable`）。
 * ⛔ 任何异常/未知形状都按拒绝处理；⛔ 不看问题正文。
 * @param {object} request user-questions/request 事件。
 * @param {Function|undefined} turnSource 来源提供者（agent → 'user'|'other'|undefined）。
 * @returns {{ok:boolean, origin:string, step:string}} 判定（ok=false 时 step 说明原因）。
 */
export function userTurnEvidence(request, turnSource) {
  const fromRequest = sourceKindOf(request?.source)
  if (fromRequest !== '') {
    return fromRequest === USER_SOURCE_KIND
      ? { ok: true, origin: 'request', step: '' }
      : { ok: false, origin: 'request', step: 'request-source-not-user' }
  }
  if (typeof turnSource !== 'function') {
    return { ok: false, origin: 'none', step: 'turn-source-unavailable' }
  }
  let value
  try {
    value = turnSource(request?.agent)
  } catch {
    return { ok: false, origin: 'turn', step: 'turn-source-unavailable' }
  }
  if (value === USER_TURN) return { ok: true, origin: 'turn', step: '' }
  return { ok: false, origin: 'turn', step: value === 'other' ? 'turn-source-not-user' : 'turn-source-unknown' }
}

/**
 * 把只读绑定查询抛出的错误描述成一行：保留结构化 code（topic-binding 的 TopicBindingReadError 带 `.code`），
 * ⛔ 不吞成「没有绑定」、⛔ 不伪造成功。
 * @param {unknown} error 抛出物。
 * @returns {string} 给失败说明用的原因文本。
 */
export function describeReadError(error) {
  const code = typeof error?.code === 'string' && error.code.trim() !== '' ? error.code.trim() : ''
  const name = typeof error?.name === 'string' && error.name.trim() !== '' ? error.name.trim() : 'Error'
  const message = typeof error?.message === 'string' && error.message.trim() !== '' ? error.message.trim() : String(error)
  return code === '' ? `只读绑定查询失败（${name}）：${message}` : `只读绑定查询失败（code=${code}）：${message}`
}

/**
 * 创建桥 handler；依赖宿主 ctx 与可注入的 projects/bindings，便于离线测试。
 * @param {object} ctx 宿主插件上下文。
 * @param {{projects?:string[], projectRoot?:string, bindings?:Function, query?:Function, observerService?:string,
 *   repairService?:string, bindingService?:string, turnSource?:Function, makeId?:Function, clock?:Function,
 *   retentionMs?:number, maxEntries?:number, bindingTimeoutMs?:number, pluginVersion?:string, logger?:object}} options 配置。
 * @returns {(request:object, next:Function)=>Promise<object>} waterfall handler。
 */
export function createQuestionBridgeHandler(ctx, options = {}) {
  const projectRoots = Array.isArray(options.projects)
    ? options.projects.filter(item => typeof item === 'string' && item !== '')
    : typeof options.projectRoot === 'string' && options.projectRoot !== ''
      ? [options.projectRoot]
      : []
  // bindings 是宿主注入的只读绑定查询；query 是迁移期的等价别名（源码实现用的就是这个名字）。
  const bindings = options.bindings ?? options.query
  const observerServiceName = textOr(options.observerService, OBSERVER_SERVICE)
  const repairServiceName = textOr(options.repairService, REPAIR_SERVICE)
  // 只用于日志/失败说明；真正取值仍走 ctx.get(bindingService)（见 index.js 的接线）。
  const bindingServiceName = textOr(options.bindingService, BINDING_SERVICE)
  // 本轮来源提供者（agent → 'user'|'other'|undefined）；生产接线由 index.js 用 agent/pre-step 记录。
  const turnSource = typeof options.turnSource === 'function' ? options.turnSource : undefined
  const makeId = options.makeId ?? randomUUID
  const clock = options.clock ?? Date.now
  const retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES
  const bindingTimeoutMs = intOr(options.bindingTimeoutMs, DEFAULT_BINDING_TIMEOUT_MS, 50)
  const pluginVersion = options.pluginVersion ?? BRIDGE_VERSION
  const logger = options.logger ?? ctx?.logger ?? {}
  /** forwardingRequestId -> { promise, at }；只在本进程内存，热重载后从零开始。 */
  const attempted = new Map()
  /** 已反馈过的 sessionId:step，避免同一故障反复打扰主 agent。 */
  const reported = new Map()
  /** 同一 receipt 只结算/取消一次（重复事件共享同一 receipt）。 */
  const finished = new WeakSet()
  /** 非真人轮次被跳过的原因只记一次 debug，避免每轮刷日志。 */
  const turnSkipped = new Set()
  /** 绑定函数缺失只告警一次，避免每次提问刷日志。 */
  let bindingWarned = false
  /** 异步绑定查询超时只告警一次。 */
  let bindingTimeoutWarned = false

  const safeGet = name => {
    try { return typeof ctx?.get === 'function' ? ctx.get(name, false) : undefined } catch { return undefined }
  }

  /**
   * 从判定结果里取主题：rows 必须是数组且非空；越界/坏形状一律未绑定。
   * @param {object} scope 作用域（agent/root/sessionId）。
   * @param {unknown} rows 绑定行。
   * @returns {object} 判定结果。
   */
  function finalize(scope, rows) {
    if (!Array.isArray(rows) || rows.length === 0) return { eligible: false }
    return { eligible: true, agent: scope.agent, root: scope.root, sessionId: scope.sessionId, topicId: rows[0]?.id ?? '', generation: rows[0]?.generation ?? '' }
  }

  /**
   * 有界等待异步绑定查询：只在 bindingTimeoutMs 内等，⛔ 不无限阻塞 GUI。
   * 拒绝 / 超时都返回**带步骤的失败**（不是「未绑定」）：读取失败与「确实没有绑定行」必须区分得开。
   * @param {Promise<unknown>} promise 绑定查询结果。
   * @returns {Promise<{ok:boolean, rows?:unknown, step?:string, reason?:string}>} 结果（ok=false 时带步骤）。
   */
  function awaitBindingsRows(promise) {
    return new Promise(resolve => {
      let settled = false
      const finish = value => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(value)
      }
      const timer = setTimeout(() => {
        if (!bindingTimeoutWarned) {
          bindingTimeoutWarned = true
          logger?.warn?.(`question-handoff：绑定查询超过 ${bindingTimeoutMs}ms 未返回，按读失败处理（不转交，GUI 不受影响）`)
        }
        finish({
          ok: false,
          step: 'binding-read-timeout',
          reason: `只读绑定服务 ${bindingServiceName} 超过 ${bindingTimeoutMs}ms 未返回`,
        })
      }, bindingTimeoutMs)
      // ⚠️ 定时器不 unref：handler 正在 await 这个 promise，unref 会让进程在没有其它句柄时先退出。
      Promise.resolve(promise).then(
        rows => finish({ ok: true, rows }),
        error => finish({ ok: false, step: 'binding-read-failed', reason: describeReadError(error) }),
      )
    })
  }

  /**
   * 作用域判定：本项目 + 根会话 + 真实真人提问 + 当前有效专题绑定；任何异常/缺注入/子会话/其它项目/非 user 轮次
   * 一律不合格（fail closed）。绑定侧缺服务或读失败返回**带步骤的 failure**（明确失败），与「未绑定」区分。
   * 同步绑定返回值走原路径（判定后立刻 next()）；Promise 返回值走有界等待。
   * @param {object} request 事件。
   * @returns {object|Promise<object>} 判定结果（可能为 Promise）。
   */
  function decide(request) {
    try {
      const agent = request?.agent
      if (agent === null || typeof agent !== 'object') return { eligible: false }
      if (projectRoots.length === 0) return { eligible: false }
      const sessionId = sessionIdOf(agent)
      if (sessionId === '') return { eligible: false }
      const root = matchedProject(agent?.session?.header?.cwd, projectRoots)
      if (root === '') return { eligible: false }
      if (!isRoot(ctx, agent)) return { eligible: false }
      // ⛔ 放行判据：只有「真人发起的轮次」里的提问才转交；自动轮（goal / 观察者 / 工具注入等）静默跳过。
      const evidence = userTurnEvidence(request, turnSource)
      if (!evidence.ok) {
        const key = `turn:${evidence.step}`
        if (!turnSkipped.has(key)) {
          turnSkipped.add(key)
          logger?.debug?.(`question-handoff：本次提问不是本人发起的轮次（${evidence.step}），按要求不转交、不反馈`)
        }
        return { eligible: false, skipped: evidence.step }
      }
      if (typeof bindings !== 'function') {
        if (!bindingWarned) {
          bindingWarned = true
          logger?.warn?.(`question-handoff：宿主没有注入只读绑定服务 ${bindingServiceName}（topic-binding provider 未加载），按 fail closed 处理：不转交任何提问`)
        }
        return {
          eligible: false,
          agent,
          sessionId,
          // 绑定没读到，专题未知：写 "(绑定未读)" 而不是 "(未绑定)"，避免把「读不到」误读成「没有绑定」。
          topicId: '(绑定未读)',
          failure: {
            step: 'binding-service-missing',
            reason: `宿主没有只读绑定服务 ${bindingServiceName}.boundTopics（topic-binding provider 未加载或配置不合法）`,
          },
        }
      }
      const scope = { agent, root, sessionId }
      let rows
      try {
        rows = bindings(root, sessionId)
      } catch (error) {
        // 接线层（index.js）用 code='binding-service-missing' 区分「服务没装」与「服务在但读不出来」；
        // 其余抛出物一律按读失败处理，⛔ 都不得降级成「未绑定」。
        const step = error?.code === 'binding-service-missing' ? 'binding-service-missing' : 'binding-read-failed'
        return {
          eligible: false,
          agent,
          sessionId,
          topicId: '(绑定未读)',
          failure: { step, reason: describeReadError(error) },
        }
      }
      if (rows !== null && typeof rows === 'object' && typeof rows.then === 'function') {
        return awaitBindingsRows(rows).then(
          result => (result.ok
            ? finalize(scope, result.rows)
            : { eligible: false, agent, sessionId, topicId: '(绑定未读)', failure: { step: result.step, reason: result.reason } }),
          () => ({ eligible: false, agent, sessionId, topicId: '(绑定未读)', failure: { step: 'binding-read-failed', reason: '只读绑定查询被拒绝' } }),
        )
      }
      return finalize(scope, rows)
    } catch {
      return { eligible: false }
    }
  }

  /**
   * 解析观察者服务与 API；缺失/方法缺失/API 不符都返回结构化不可用，不抛。
   * @returns {{ok:boolean, service?:object, step?:string, reason?:string}} 解析结果。
   */
  function resolveObserver() {
    const service = safeGet(observerServiceName)
    if (!service || typeof service.notifyQuestion !== 'function') {
      return { ok: false, step: 'service-missing', reason: `宿主没有 ${observerServiceName}.notifyQuestion 服务（观察者插件未加载或版本过旧）` }
    }
    if (service.questionHandoffApi !== HANDOFF_API) {
      return { ok: false, step: 'api-mismatch', reason: `${observerServiceName}.questionHandoffApi=${JSON.stringify(service.questionHandoffApi)}，需要 '${HANDOFF_API}'` }
    }
    return { ok: true, service }
  }

  /**
   * 启动转交（不等待回执）。同一 forwardingRequestId 复用同一个 promise，避免重复提交。
   * @param {object} decision 判定结果。
   * @param {object} request 原请求。
   * @returns {object} {kind:'unavailable'|'promise', ...}。
   */
  function beginHandoff(decision, request) {
    const forwardingRequestId = forwardingRequestIdOf(request, makeId)
    const resolved = resolveObserver()
    if (!resolved.ok) return { kind: 'unavailable', step: resolved.step, reason: resolved.reason, forwardingRequestId }
    const nowAt = clock()
    for (const [key, entry] of attempted) {
      if (nowAt - entry.at > retentionMs) attempted.delete(key)
    }
    if (attempted.size >= maxEntries) attempted.delete(attempted.keys().next().value)
    // 会话隔离：不同会话可能都有 call-1，key 必须带 sessionId，避免把 B 的答复 settle 到 A。
    const dedupeKey = `${decision.sessionId}\u0000${forwardingRequestId}`
    const existing = attempted.get(dedupeKey)
    if (existing !== undefined) return { kind: 'promise', promise: existing.promise, forwardingRequestId, duplicate: true }
    // 浅拷贝交给观察者：不改原 request，next() 仍拿原对象；问题数组与选项保持原顺序与全部值。
    const payload = { ...request, forwardingRequestId }
    let promise
    try {
      promise = Promise.resolve(resolved.service.notifyQuestion(decision.agent, payload))
    } catch (error) {
      promise = Promise.reject(error)
    }
    attempted.set(dedupeKey, { promise, at: nowAt })
    return { kind: 'promise', promise, forwardingRequestId, duplicate: false }
  }

  /**
   * goal 状态是否允许向主 agent 投递 followup：不存在 goal 或 active+armed 时允许；暂停/阻塞时不唤醒。
   * @param {object} agent 主会话 agent。
   * @returns {boolean} 是否允许。
   */
  function goalAllowsFollowup(agent) {
    try {
      const goals = safeGet('goals')
      if (!goals || typeof goals.get !== 'function') return true
      const goal = goals.get(agent)
      if (!goal) return true
      return goal.phase === 'active' && goal.activation === 'armed'
    } catch {
      return true
    }
  }

  /**
   * 把最终反馈交给主 agent：优先 followup（下一轮可见），没有 followup 或 goal 暂停时退回会话可见 notice。
   * ⛔ 两者不同时投递，避免同文显示两次。
   * @param {object} agent 主会话 agent。
   * @param {object} message 带 source 的 user/message。
   * @returns {'followup'|'append-only'|'dropped'} 实际通道。
   */
  function deliver(agent, message) {
    if (goalAllowsFollowup(agent) && typeof agent?.followup === 'function') {
      try {
        agent.followup(message)
        return 'followup'
      } catch (error) {
        logger?.warn?.(`question-handoff 提问桥 followup 失败：${error?.message ?? String(error)}`)
      }
    }
    try {
      if (typeof agent?.session?.append === 'function') {
        agent.session.append('user/message', message, { surfaceOp: 'append' })
        return 'append-only'
      }
    } catch (error) {
      logger?.warn?.(`question-handoff 提问桥写会话 notice 失败：${error?.message ?? String(error)}`)
    }
    logger?.warn?.('question-handoff 提问桥没有可用的反馈通道（followup 与 session.append 都不可用）')
    return 'dropped'
  }

  /**
   * 提交修复案件（wait:false，只启动不等待）；服务不可用/失败都如实返回，不抛。
   * @param {object} decision 判定结果。
   * @param {object} failure 失败详情。
   * @returns {Promise<object>} 提交结果。
   */
  async function submitRepair(decision, failure) {
    const service = safeGet(repairServiceName)
    if (!service || typeof service.submit !== 'function') {
      return { state: 'unavailable', reason: `宿主没有 ${repairServiceName} 服务（修复插件未部署或未加载）` }
    }
    const input = {
      scope: 'question-handoff · ask_user_question 转交观察者薄桥',
      capability: 'framework-defect',
      original_operation: `ask_user_question 事件转交观察者（root=${decision.root}，session=${decision.sessionId}，step=${failure.step}）`,
      error_output: `${failure.step}: ${failure.reason}`,
      continue_at: `同一提问事件以 ${observerServiceName}.questionHandoffApi=1 重放到 notifyQuestion`,
      version: `question-handoff/${pluginVersion}`,
      problem_key: `question-handoff:${failure.step}:${decision.sessionId}`,
    }
    try {
      const result = await service.submit({ parent: decision.agent, input, wait: false })
      return { state: 'submitted', requestId: result?.requestId ?? '', status: result?.status ?? '' }
    } catch (error) {
      return { state: 'failed', reason: error?.message ?? String(error) }
    }
  }

  /**
   * 反馈一次失败：**先立即投递**「正在提交修复/尚未确认」，再后台 submit；不能等修复服务返回才告诉主 agent。
   * 后台结果只另发一条**短**结果消息（失败/不可用时），成功只记日志，避免同文重复显示。
   * ⛔ 本函数同步返回，不 await 修复服务；反馈通道失败只记日志。
   * @param {object} decision 判定结果。
   * @param {object} failure 失败详情。
   * @param {{repair?:boolean}} [options] repair=false 时**不派修**（绑定侧缺服务/读失败属于部署问题），文本如实说明。
   * @returns {void}
   */
  function reportFailure(decision, failure, options = {}) {
    const repair = options.repair !== false
    const key = `${decision.sessionId}:${decision.topicId}:${decision.generation}:${failure.step}`
    if (reported.has(key)) return
    reported.set(key, clock())
    for (const [oldKey, at] of reported) {
      if (clock() - at > retentionMs) reported.delete(oldKey)
    }
    const pendingRepair = repair
      ? { state: 'pending' }
      : { state: 'skipped', reason: '绑定侧缺服务/读失败属于宿主加载配置或库可读性问题' }
    const message = {
      id: makeId(),
      role: 'user',
      source: {
        kind: FAILURE_SOURCE,
        sessionId: decision.sessionId,
        topicId: decision.topicId,
        forwardingRequestId: failure.forwardingRequestId,
        step: failure.step,
      },
      content: [{ type: 'text', text: failureText(decision, failure, pendingRepair) }],
    }
    const channel = deliver(decision.agent, message)
    logger?.warn?.(`question-handoff 提问桥转交失败：step=${failure.step} topic=${decision.topicId || '(未绑定)'} channel=${channel} repair=${repair ? 'pending' : 'skipped'}`)
    if (!repair) return
    void submitRepair(decision, failure).then(repairResult => {
      if (repairResult.state === 'submitted') {
        logger?.info?.(`question-handoff 提问桥：修复案件已提交 requestId=${repairResult.requestId || '(未返回)'} status=${repairResult.status || '未知'}`)
        return
      }
      const short = {
        id: makeId(),
        role: 'user',
        source: { kind: FAILURE_SOURCE, sessionId: decision.sessionId, topicId: decision.topicId, forwardingRequestId: failure.forwardingRequestId, step: `${failure.step}:repair` },
        content: [{ type: 'text', text: `【提问转交修复提交失败】失败步骤：${failure.step}。原因：${repairResult.reason || '未知'}。请用宿主工具 framework_repair（action=submit）提交；转交本身仍按上一条说明复试，不能写成已恢复。` }],
      }
      deliver(decision.agent, short)
      logger?.warn?.(`question-handoff 提问桥：修复提交未成功（${repairResult.state}）：${repairResult.reason || ''}`)
    }, error => {
      logger?.warn?.(`question-handoff 提问桥：修复提交异常：${error?.message ?? String(error)}`)
    })
  }

  /**
   * 从迟到的真人答复（user/message）里解析答案批次；解析不出返回 null。
   * @param {unknown} content 消息 content。
   * @returns {{answers:object[]}|null} 答案批次。
   */
  function parseAnswerBatch(content) {
    if (!Array.isArray(content)) return null
    const block = content.find(item => item !== null && typeof item === 'object' && item.type === 'text')
    if (!block || typeof block.text !== 'string') return null
    try {
      const parsed = JSON.parse(block.text)
      const answers = parsed?.answers
      if (!Array.isArray(answers)) return null
      const normalized = []
      for (const item of answers) {
        if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || !Array.isArray(item.selected)) return null
        normalized.push({
          id: item.id,
          selected: item.selected.map(option => String(option)),
          ...(typeof item.custom === 'string' ? { custom: item.custom } : {}),
        })
      }
      return { answers: normalized }
    } catch {
      return null
    }
  }

  /**
   * timed 模式超时/迟答：下一步不是真人答复，不能 settle/cancel；等宿主原生
   * `source.kind='user-question-reply'` + `source.callId` + `source.outcome='answered'` 的 user/message
   * 到达再 settle（正文 JSON 里才是 kind='answer_to_pending_question' 与 answers）。
   * 超时只结束等待（cancel('expired')），⛔ 不把沉默当批准。
   * @param {object} receipt 观察者回执。
   * @param {object} agent 主会话 agent。
   * @param {string} callId 提问 callId。
   * @param {string} label 日志标签。
   * @returns {void}
   */
  function waitForLateReply(receipt, agent, callId, label) {
    const session = agent?.session
    if (!session || typeof ctx?.on !== 'function' || typeof callId !== 'string' || callId === '') {
      logger?.warn?.(`question-handoff 提问桥：${label} 无法等待迟到的真人答复（缺 session/callId），保留 receipt 不结算`)
      return
    }
    let closed = false
    let dispose
    const timer = setTimeout(() => close('expired'), retentionMs)
    timer.unref?.()
    try {
      dispose = ctx.on('session/event', (target, event) => {
        if (closed || target !== session || event?.type !== 'user/message') return
        const source = event.data?.source
        // 宿主原生签名：source 上是 user-question-reply；answer_to_pending_question 只在正文 JSON 里。
        if (!source || source.kind !== 'user-question-reply' || source.outcome !== 'answered') return
        if (String(source.callId ?? '') !== callId) return
        const batch = parseAnswerBatch(event.data?.content)
        if (batch === null) return
        close('answered')
        try { receipt?.settle?.(batch) } catch (error) { logger?.warn?.(`question-handoff 提问桥 ${label} settle 失败：${error?.message ?? String(error)}`) }
      })
    } catch (error) {
      logger?.warn?.(`question-handoff 提问桥 ${label} 订阅迟到答复失败：${error?.message ?? String(error)}`)
      return
    }
    function close(reason) {
      if (closed) return
      closed = true
      clearTimeout(timer)
      try { dispose?.() } catch { /* 释放失败不影响后续 */ }
      if (reason === 'expired') {
        try { receipt?.cancel?.('expired') } catch { /* 取消失败只影响观察者记录 */ }
        logger?.warn?.(`question-handoff 提问桥：${label} 在保留期内没有收到真人答复，已结束等待（不把沉默当批准）`)
      }
    }
  }

  /**
   * 绑定真人答复与 receipt：普通答复 settle；timed 的 pending/ASK_TIMED_OUT 等迟到答复再 settle；
   * ASK_ABORTED/ASK_CANCELLED/其它下游错误才 cancel。同一 receipt 只处理一次。
   * @param {object} receipt 观察者回执。
   * @param {Promise<object>} answerPromise next() 的结果。
   * @param {object} decision 判定结果。
   * @param {object} handoff beginHandoff 结果（取 forwardingRequestId 作 callId 兜底）。
   * @returns {void}
   */
  function settleWhenAnswered(receipt, answerPromise, decision, handoff) {
    if (finished.has(receipt)) return
    finished.add(receipt)
    try { Promise.resolve(receipt?.settled).catch(() => {}) } catch { /* settled 不是 promise 也不影响 */ }
    Promise.resolve(answerPromise).then(
      answer => {
        if (answer !== null && typeof answer === 'object' && answer.pending === true) {
          waitForLateReply(receipt, decision.agent, String(answer.callId ?? handoff?.forwardingRequestId ?? ''), 'timed-pending')
          return
        }
        try { receipt?.settle?.(answer) } catch (error) { logger?.warn?.(`question-handoff 提问桥 settle 失败：${error?.message ?? String(error)}`) }
      },
      error => {
        const code = error?.code
        if (code === 'ASK_TIMED_OUT') {
          // timed 倒计时 abort 不等于用户取消：保留转交，等真人迟到的回答再 settle。
          waitForLateReply(receipt, decision.agent, String(handoff?.forwardingRequestId ?? ''), 'timed-out')
          return
        }
        const reason = code === 'ASK_ABORTED' ? 'aborted' : code === 'ASK_CANCELLED' ? 'cancelled' : 'downstream-failed'
        try { receipt?.cancel?.(reason) } catch { /* 取消失败不改变已上抛的错误 */ }
      },
    )
  }

  /**
   * 观察转交结果：只有服务级失败由桥反馈；receipt.ok=false（内部失败）归 observer 自己反馈派修。
   * @param {object} decision 判定结果。
   * @param {object} request 原请求。
   * @param {object} handoff beginHandoff 结果。
   * @param {Promise<object>} answerPromise next() 的结果。
   * @returns {void}
   */
  function observe(decision, request, handoff, answerPromise) {
    const counts = summarizeQuestions(request)
    if (handoff.kind === 'unavailable') {
      void reportFailure(decision, { step: handoff.step, reason: handoff.reason, forwardingRequestId: handoff.forwardingRequestId, counts })
      return
    }
    Promise.resolve(handoff.promise).then(
      receipt => {
        if (receipt === null || typeof receipt !== 'object' || receipt.api !== HANDOFF_API) {
          void reportFailure(decision, {
            step: 'receipt-api-mismatch',
            reason: `notifyQuestion 回执 api=${JSON.stringify(receipt?.api)}，需要 '${HANDOFF_API}'`,
            forwardingRequestId: handoff.forwardingRequestId,
            counts,
            observerKey: receipt?.observerKey,
            childId: receipt?.childId,
          })
          return
        }
        if (receipt.ok !== true) {
          // 未绑定/读库失败/子会话等静默情形不打扰；内部失败由 observer 自己反馈并派修，桥不重复。
          logger?.info?.(`question-handoff 提问桥：观察者未受理（step=${receipt?.error?.step ?? '未知'} silent=${receipt?.error?.silent === true}），桥不重复反馈`)
          return
        }
        settleWhenAnswered(receipt, answerPromise, decision, handoff)
      },
      error => {
        void reportFailure(decision, {
          step: 'notify-threw',
          reason: error?.message ?? String(error),
          forwardingRequestId: handoff.forwardingRequestId,
          counts,
        })
      },
    )
  }

  /**
   * next() 同步抛错时，GUI 已经失败，但已启动的转交必须取消（receipt 到了再 cancel），不能留下悬空通知。
   * @param {object} handoff beginHandoff 结果。
   * @returns {void}
   */
  function cancelStartedHandoff(handoff) {
    if (handoff?.kind !== 'promise') return
    Promise.resolve(handoff.promise).then(receipt => {
      if (receipt === null || typeof receipt !== 'object' || receipt.api !== HANDOFF_API || receipt.ok !== true) return
      try { receipt.cancel?.('downstream-failed') } catch { /* 取消失败不影响已上抛的错误 */ }
    }, () => { /* 转交自身失败时 observe 未运行，这里不重复反馈 */ })
  }

  return async function questionBridge(request, next) {
    let decision = decide(request)
    // 异步绑定才需要等；同步绑定不 await ⇒ next() 仍在 handler 返回前同步调用一次（GUI 不等模型）。
    if (decision !== null && typeof decision === 'object' && typeof decision.then === 'function') {
      try { decision = await decision } catch { decision = { eligible: false } }
    }
    if (!decision || decision.eligible !== true) {
      // 绑定侧缺服务/读失败：**明确失败**且失败关闭（不转交、不派修、GUI 照常）。
      if (decision?.failure) {
        try {
          reportFailure(decision, {
            step: decision.failure.step,
            reason: decision.failure.reason,
            forwardingRequestId: '',
            counts: summarizeQuestions(request),
          }, { repair: false })
        } catch (error) {
          logger?.warn?.(`question-handoff 绑定失败反馈投递失败（不影响 GUI）：${error?.message ?? String(error)}`)
        }
      }
      return next()
    }
    // 先启动转交（同步发起，不 await），随后立刻调用且只调用一次 next()，GUI 不等待模型。
    let handoff
    try {
      handoff = beginHandoff(decision, request)
    } catch (error) {
      handoff = { kind: 'unavailable', step: 'bridge-error', reason: error?.message ?? String(error), forwardingRequestId: '' }
    }
    let answer
    try {
      answer = next()
    } catch (error) {
      // next() 同步抛错：GUI 已经没了，取消已启动的转交后原样上抛。
      cancelStartedHandoff(handoff)
      throw error
    }
    try {
      observe(decision, request, handoff, answer)
    } catch (error) {
      logger?.warn?.(`question-handoff 提问桥观察失败（不影响 GUI）：${error?.message ?? String(error)}`)
    }
    return answer
  }
}

/**
 * 注册桥：prepend 到全局 hooks，先于 Web answerer；卸载时释放监听。
 * @param {object} ctx 宿主插件上下文。
 * @param {object} options 同 createQuestionBridgeHandler。
 * @returns {{event:string, handler:Function, status:string}} 注册结果。
 */
export function registerQuestionBridge(ctx, options = {}) {
  const handler = createQuestionBridgeHandler(ctx, options)
  const listener = (request, next) => handler(request, next)
  let status = 'registered'
  try {
    const install = () => ctx.on(QUESTION_EVENT, listener, { prepend: true })
    if (typeof ctx.effect === 'function') ctx.effect(install, 'question-handoff.bridge')
    else install()
  } catch (error) {
    status = `failed: ${error?.message ?? String(error)}`
    ctx?.logger?.warn?.(`question-handoff 提问桥注册失败（不影响 GUI 提问）：${error?.message ?? String(error)}`)
  }
  return { event: QUESTION_EVENT, handler, status }
}
