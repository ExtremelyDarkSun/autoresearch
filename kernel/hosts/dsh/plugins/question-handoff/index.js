/**
 * GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
 * LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
 * PURPOSE: question-handoff（Host 插件本体）—— 把 ask_user_question 的完整问题与完整选项在事件发生时交给原观察者，
 *          GUI 仍然立刻显示并原样返回真人答案。纯逻辑全在 `handoff-core.mjs` / `handoff-scope.mjs`，本文件只做接线。
 * ORIGIN: install/dsh-communication/entry-0.3.0.mjs + question-bridge.mjs 的注册路径（语义不变，接线改写）
 * CUMULATIVE-DELTA: 首版。①出厂 `enabled: false`：未显式启用时**一个监听器都不注册**；
 *   ②启用了但 `projects` 为空 ⇒ 同样不注册（fail closed，⛔ 不解释成「不限项目」）；
 *   ③权威有效绑定**只由宿主注入**（`config.bindingService` 指向的服务，函数或带绑定方法的对象）；
 *      服务缺失/形状不符 ⇒ 事件级 fail closed：完全 next()，只告警一次，⛔ 不猜、不兜底、不建替代；
 *   ④观察者缺失/`questionHandoffApi` 不为 '1'/通知抛错 ⇒ 主 agent 可见失败反馈 + frameworkRepair.submit(wait:false)；
 *   ⑤⛔ 不直发任何外部通知、⛔ 不代答、⛔ 不改写问题与选项、⛔ 不 append 冒充已送达。
 * CUMULATIVE-DELTA（r88-handoff，2026-12-10）：补两处真实接线，语义仍全部由 handoff-core 决定。
 *   ⑥「真实提问请求」来源：宿主 `user-questions/request` 的 payload **没有** source 字段（实测 dsh-user-questions
 *      `ask()` 只传 questions/signal/agent），所以本文件注册一个 `agent/pre-step` 观察者，把每次进入批次的
 *      `message.source.kind` 记成 'user' / 'other'（WeakMap，按 agent 隔离），再作为 `turnSource` 交给桥：
 *      只有真人发起的轮次里的提问才会转交，自动轮（goal / 观察者 / 工具注入）静默跳过；拿不到记录 ⇒ 桥 fail closed。
 *      ⛔ 不读会话历史、不解析正文、不猜来源；pre-step 只观察（先 next()，不改决策）。
 *   ⑦绑定服务默认名改为 `topicBinding`（topic-binding provider 的服务名）；⛔ 没有旧 install 路径回退。
 */

import { normalizeConfig, registerQuestionBridge } from './handoff-core.mjs'
import { resolveBindingService, turnSourceOf } from './handoff-scope.mjs'

export const name = 'question-handoff'

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 }

/** 本轮来源记录：agent -> 'user' | 'other'；只在本进程内存，⛔ 不落盘、不读历史。 */
const turnSources = new WeakMap()
/** 记录失败只告警一次（例如宿主 payload 形状变化）。 */
let turnSourceWarned = false

/**
 * 从一次 `agent/pre-step` 进入批次里记录本轮来源。
 * 规则：批次里至少一条消息带 `source.kind` 才更新记录（没有来源信息的批次不覆盖上次的判定）；
 *      任一条是 'user' ⇒ 'user'；只有别的来源 ⇒ 'other'。
 * @param {object} agent 宿主 agent。
 * @param {unknown} messages 进入批次。
 * @returns {'user'|'other'|''} 本次记录结果（'' = 没更新）。
 */
export function recordTurnSource(agent, messages) {
  if (agent === null || typeof agent !== 'object') return ''
  const value = turnSourceOf(messages)
  if (value === '') return ''
  turnSources.set(agent, value)
  return value
}

/**
 * 读取某个 agent 最近一次记录的本轮来源；没有记录返回 undefined（桥按 fail closed 处理）。
 * @param {object} agent 宿主 agent。
 * @returns {'user'|'other'|undefined} 本轮来源。
 */
export function turnSourceFor(agent) {
  if (agent === null || typeof agent !== 'object') return undefined
  return turnSources.get(agent)
}

/**
 * 带级别过滤的日志器：优先写宿主 ctx.logger（没有就退回 stdout/stderr），不依赖宿主 logger 的具体形状。
 * @param {string} level 最低级别。
 * @param {object} [sink] 可选日志接收端；有对应方法就优先调用。
 * @returns {{debug:Function,info:Function,warn:Function,error:Function}} 日志器。
 */
export function makeLogger(level, sink) {
  const threshold = LEVELS[level] ?? LEVELS.info
  const write = (kind, text) => {
    if ((LEVELS[kind] ?? LEVELS.info) < threshold) return
    try {
      if (sink && typeof sink[kind] === 'function') {
        sink[kind](text)
        return
      }
      const line = `[question-handoff] ${text}\n`
      if (kind === 'warn' || kind === 'error') process.stderr.write(line)
      else process.stdout.write(line)
    } catch { /* 日志失败不影响接线 */ }
  }
  return {
    debug: text => write('debug', text),
    info: text => write('info', text),
    warn: text => write('warn', text),
    error: text => write('error', text),
  }
}

/**
 * 安全读取宿主服务：没有 ctx.get / 抛错都当作「服务不可用」。
 * @param {object} ctx 宿主插件上下文。
 * @param {string} serviceName 服务名。
 * @returns {unknown} 服务值。
 */
function safeGet(ctx, serviceName) {
  try {
    return typeof ctx?.get === 'function' ? ctx.get(serviceName, false) : undefined
  } catch {
    return undefined
  }
}

/**
 * 插件入口。
 * @param {object} ctx 宿主插件上下文。
 * @param {unknown} rawConfig Loader 传进来的 config。
 * @returns {void}
 */
export function apply(ctx, rawConfig) {
  const cfg = normalizeConfig(rawConfig)
  const logger = makeLogger(cfg.logLevel, ctx?.logger)

  if (!cfg.enabled) {
    // 出厂路径：不注册任何监听器 ⇒ 不会有任何转交、不会有任何失败反馈。
    logger.debug('未启用（enabled 缺省为 false），不注册任何监听器')
    return
  }
  if (cfg.projects.length === 0) {
    // fail closed：没有**绝对路径**的项目范围就不知道该转交哪些会话，⛔ 不能解释成「所有项目」。
    logger.warn('已启用但没有可用的项目范围（config.projects 为空，或只有相对路径被丢弃），按 fail closed 处理：不注册监听器、不转交任何提问')
    return
  }

  const warned = new Set()

  /**
   * 事件级绑定解析：宿主可能晚于本插件加载，所以每次提问都重新取服务。
   * 服务缺失 / 形状不符 ⇒ 抛**带 code 的**错误（`binding-service-missing`），由桥映射成明确失败；
   * ⛔ 不返回空数组（那会被当成「没有绑定」），⛔ 不抛给宿主、⛔ 不自己造绑定、⛔ 不回退旧 install 路径。
   * @param {string} root 命中的项目根。
   * @param {string} sessionId 会话 ID。
   * @returns {Array<object>} 绑定行（由 topic-binding provider 的 boundTopics 返回）。
   */
  function bindings(root, sessionId) {
    const query = resolveBindingService(safeGet(ctx, cfg.bindingService))
    if (typeof query !== 'function') {
      if (!warned.has('binding')) {
        warned.add('binding')
        logger.warn(`宿主没有注入只读绑定服务 ${cfg.bindingService}（函数或带 boundTopics 方法的对象），按 fail closed 处理：不转交任何提问`)
      }
      const error = new Error(`宿主没有只读绑定服务 ${cfg.bindingService}.boundTopics（topic-binding provider 未加载或配置不合法）`)
      error.code = 'binding-service-missing'
      throw error
    }
    return query(root, sessionId)
  }

  const bridge = registerQuestionBridge(ctx, {
    projects: cfg.projects,
    bindings,
    observerService: cfg.observerService,
    repairService: cfg.repairService,
    bindingService: cfg.bindingService,
    // 本轮来源：只有真人发起的轮次里的提问才允许转交；没有记录 ⇒ undefined ⇒ 桥 fail closed。
    turnSource: agent => turnSourceFor(agent),
    retentionMs: cfg.retentionMs,
    maxEntries: cfg.maxEntries,
    bindingTimeoutMs: cfg.bindingTimeoutMs,
    logger,
  })

  // 只观察 agent/pre-step 的进入批次（先 next()，不改决策），把本轮来源记到 WeakMap；
  // 宿主 payload 形状异常只告警一次，不影响 GUI 与桥的 fail closed。
  try {
    const installTurnSource = () => ctx.on('agent/pre-step', (payload, next) => {
      try {
        recordTurnSource(payload?.agent, payload?.messages)
      } catch (error) {
        if (!turnSourceWarned) {
          turnSourceWarned = true
          logger.warn(`记录本轮来源失败（提问转交将按 fail closed 不转交）：${error?.message ?? String(error)}`)
        }
      }
      return typeof next === 'function' ? next() : undefined
    }, { prepend: true })
    if (typeof ctx.effect === 'function') ctx.effect(installTurnSource, 'question-handoff.turn-source')
    else installTurnSource()
  } catch (error) {
    logger.warn(`注册 agent/pre-step 来源观察失败（提问转交将按 fail closed 不转交）：${error?.message ?? String(error)}`)
  }

  if (bridge.status === 'registered') {
    logger.info(`已注册：${bridge.event}（prepend）· 项目范围 ${cfg.projects.length} 项 · 观察者 ${cfg.observerService} · 绑定 ${cfg.bindingService} · 只转交 source.kind=user 的提问`)
  } else {
    logger.warn(`注册失败（不影响 GUI 提问）：${bridge.status}`)
  }
}
