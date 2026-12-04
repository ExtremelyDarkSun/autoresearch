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
 */

import { normalizeConfig, registerQuestionBridge } from './handoff-core.mjs'
import { resolveBindingService } from './handoff-scope.mjs'

export const name = 'question-handoff'

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 }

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
   * 服务缺失 ⇒ 返回空数组（= 未绑定）并告警一次，⛔ 不抛给宿主、⛔ 不自己造绑定。
   * @param {string} root 命中的项目根。
   * @param {string} sessionId 会话 ID。
   * @returns {Array<object>} 绑定行。
   */
  function bindings(root, sessionId) {
    const query = resolveBindingService(safeGet(ctx, cfg.bindingService))
    if (typeof query !== 'function') {
      if (!warned.has('binding')) {
        warned.add('binding')
        logger.warn(`宿主没有注入权威有效绑定服务 ${cfg.bindingService}（函数或带 bindTopics 方法的对象），按 fail closed 处理：不转交任何提问`)
      }
      return []
    }
    return query(root, sessionId)
  }

  const bridge = registerQuestionBridge(ctx, {
    projects: cfg.projects,
    bindings,
    observerService: cfg.observerService,
    repairService: cfg.repairService,
    retentionMs: cfg.retentionMs,
    maxEntries: cfg.maxEntries,
    bindingTimeoutMs: cfg.bindingTimeoutMs,
    logger,
  })

  if (bridge.status === 'registered') {
    logger.info(`已注册：${bridge.event}（prepend）· 项目范围 ${cfg.projects.length} 项 · 观察者 ${cfg.observerService} · 绑定 ${cfg.bindingService}`)
  } else {
    logger.warn(`注册失败（不影响 GUI 提问）：${bridge.status}`)
  }
}
