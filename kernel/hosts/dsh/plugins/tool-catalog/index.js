// GENERATED-BY: r106 command-guard（DSH agent，2026-12-10）
// LAST-EDIT: r106 command-guard（DSH agent，2026-12-10）
// PURPOSE: 可移植的 Host 命令分类守卫 —— 用公开的 `ctx.tools.guard` 在工具执行前只看 shell 命令，
//          仅拒绝可证明的直接高风险（直接 ssh/scp/paramiko、平台 power_on、自写启动脚本带启动旗标），
//          其余判不了就放行并记为 unknown；默认关闭（`enabled` 缺省 false ⇒ 一个 hook 都不注册）。
// ORIGIN: kernel/adapters/dsh-source/dsh-tool-catalog/index.js 的 guard 接线段（同样的
//         `tools.guard(exec => 拒绝文案 | undefined)` 形状与异常退让策略；分类主体见 classify-core.mjs）
// CUMULATIVE-DELTA: 首版（portable 移植）。①默认关闭：未显式 `enabled: true` 时既不挂 guard、也不监听轮末；
//   ②只对 SHELL_TOOLS 看命令参数，非 shell 工具（read/write/edit/…）零分类、零计数；
//   ③⛔ 不注册任何工具（gap/scaffold/register/verify/adopt 都不在本插件），不写台账文件、不调用模型、
//      不发外部通知；唯一的「通知」是同会话轮末最多一次 steer；
//   ④unknown 单独计数，轮末文案不会把它算成「高风险被拒」；guard 自身异常按放行处理并留日志。
// ⛔ 本插件只做「分类这一层拦不拦」，不宣称任何动作已审、已验证或可执行；权限仍由计划动作 +
//    tool_exec/launch_preflight 与实际审批链决定。

import { SHELL_TOOLS, classify, commandOf, turnReminderText } from './classify-core.mjs'

export const name = 'tool-catalog-command-guard'

/** 只依赖公开的 tools 服务（`ctx.tools.guard` 是公开 API；Cordis 没 inject 的属性访问会抛）。 */
export const inject = ['tools']

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 }

/**
 * 归一化配置。只有布尔 `true` 才算启用；缺省 / false / 字符串 "true" 一律关闭。
 * @param {unknown} rawConfig Loader 传入的 config。
 * @returns {{enabled: boolean, logLevel: string}} 归一化结果。
 */
export function normalizeConfig(rawConfig) {
  const config = rawConfig !== null && typeof rawConfig === 'object' ? rawConfig : {}
  const enabled = config.enabled === true
  const logLevel = typeof config.logLevel === 'string' && LEVELS[config.logLevel] !== undefined ? config.logLevel : 'info'
  return { enabled, logLevel }
}

/**
 * 带级别过滤的日志器：优先写宿主 ctx.logger（没有就退回 stdout/stderr）。
 * @param {string} level 最低级别。
 * @param {object} [sink] 可选日志接收端。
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
      const line = `[tool-catalog-command-guard] ${text}\n`
      if (kind === 'warn' || kind === 'error') process.stderr.write(line)
      else process.stdout.write(line)
    } catch {
      /* 日志失败不影响接线 */
    }
  }
  return {
    debug: (text) => write('debug', text),
    info: (text) => write('info', text),
    warn: (text) => write('warn', text),
    error: (text) => write('error', text),
  }
}

/**
 * 安全取 tools 服务：优先属性（已 inject），再退回 ctx.get；任何异常都当作不可用。
 * @param {object} ctx 宿主上下文。
 * @returns {object|undefined} tools 服务。
 */
function safeTools(ctx) {
  try {
    const direct = ctx?.tools
    if (direct && typeof direct === 'object') return direct
  } catch {
    /* Cordis 未 inject 时读属性会抛；本插件已声明 inject，这里只兜底 */
  }
  try {
    return typeof ctx?.get === 'function' ? ctx.get('tools', false) : undefined
  } catch {
    return undefined
  }
}

/**
 * 插件入口。
 * @param {object} ctx 宿主插件上下文。
 * @param {unknown} rawConfig Loader 传入的 config。
 * @returns {{registered: boolean, guardDisposer?: Function}} 注册结果（便于离线夹具核对）。
 */
export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)
  const logger = makeLogger(config.logLevel, ctx?.logger)

  if (!config.enabled) {
    // 出厂路径：不挂 guard、不监听轮末 ⇒ 不会分类任何命令，也不会产生任何提醒。
    logger.debug('未启用（enabled 缺省为 false），不注册 guard')
    return { registered: false }
  }

  const tools = safeTools(ctx)
  if (!tools || typeof tools.guard !== 'function') {
    // 缺公开 API 就如实退化成「不拦」，不假装守卫已安装；也不自己造执行通道。
    logger.warn('宿主没有提供 tools.guard（公开 Host API）：本插件不注册守卫，请在有该 API 的宿主上启用')
    return { registered: false }
  }

  // 按会话累计本回合计数（只存内存，不写任何持久台账）；拿不到会话 id 时用 '*' 兜底。
  const buckets = new Map()
  const bucketFor = (sessionId) => {
    const key = typeof sessionId === 'string' && sessionId !== '' ? sessionId : '*'
    let bucket = buckets.get(key)
    if (!bucket) {
      buckets.set(key, (bucket = { denied: 0, deniedClasses: {}, unknown: 0, controlled: 0, reminded: false }))
    }
    return bucket
  }

  const disposers = []
  const keep = (disposer) => {
    if (typeof disposer === 'function') disposers.push(disposer)
  }

  // 公开 Host guard：返回字符串 = 拒绝（字符串就是拒绝理由），返回 undefined = 放行。
  let guardDisposer
  try {
    guardDisposer = tools.guard((exec) => {
      try {
        // 非 shell 工具零分类：连命令字段都不读。
        if (!exec || !SHELL_TOOLS.has(exec.name)) return
        const command = commandOf(exec.arguments)
        if (command.trim() === '') return
        const verdict = classify(command)
        const bucket = bucketFor(exec?.agent?.session?.id)
        if (verdict.allow) {
          if (verdict.klass === 'controlled') bucket.controlled += 1
          else if (verdict.klass === 'unknown') bucket.unknown += 1
          return
        }
        const klass = verdict.klass ?? 'unknown'
        bucket.denied += 1
        bucket.deniedClasses[klass] = (bucket.deniedClasses[klass] ?? 0) + 1
        logger.debug(`拒绝 ${klass}（${verdict.why ?? ''}）`)
        return verdict.message
      } catch (error) {
        // 守卫自己坏了：放行并留日志，不能把会话卡死，也不能把异常抛给宿主。
        logger.warn(`guard 自身异常，按放行处理：${error instanceof Error ? error.message : String(error)}`)
      }
    })
  } catch (error) {
    logger.warn(`tools.guard 注册失败：${error instanceof Error ? error.message : String(error)}`)
    return { registered: false }
  }
  keep(guardDisposer)

  const stopHandler = async (payload = {}) => {
    const { agent, signal } = payload
    const sessionId = agent?.session?.id
    // 会话桶优先；guard 事件没带 agent 时落在 '*'，由该回合的轮末兜底消费（不让计数丢失）。
    const bucket = (sessionId !== undefined ? buckets.get(String(sessionId)) : undefined) ?? buckets.get('*')
    try {
      if (!bucket || signal?.aborted || bucket.reminded) return
      const text = turnReminderText(bucket)
      if (text === null) return
      // 同回合最多一次：先置位再 steer；下一次轮末（若还有残留计数）也不会重复发。
      bucket.reminded = true
      if (typeof agent?.steer === 'function') {
        agent.steer({
          id: `tool-catalog-command-guard-${Date.now()}`,
          role: 'user',
          content: [{ type: 'text', text }],
          // 会话格式 v4 只收生产者自有的 source.kind（与既有插件同口径）。
          source: { kind: 'plugin:tool-catalog-command-guard' },
        })
      }
      logger.debug(`轮末提醒：denied=${bucket.denied} unknown=${bucket.unknown} controlled=${bucket.controlled}`)
    } catch (error) {
      logger.warn(`轮末提醒失败（不影响会话）：${error instanceof Error ? error.message : String(error)}`)
    } finally {
      // 按轮清零（与既有 tool-catalog 同口径），避免把累计值说成「本回合」。
      if (bucket) {
        bucket.denied = 0
        bucket.deniedClasses = {}
        bucket.unknown = 0
        bucket.controlled = 0
        bucket.reminded = false
      }
    }
  }

  if (typeof ctx.on === 'function') {
    const off = ctx.on('agent/turn-stopping', stopHandler)
    if (typeof off === 'function') keep(off)
  }

  // 插件卸载时释放（Cordis 的 effect 约定：回调返回 disposer）。
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => () => {
      for (const dispose of disposers.splice(0)) {
        try {
          dispose()
        } catch {
          /* 释放失败不影响其它会话 */
        }
      }
    })
  }

  logger.debug('已注册：tools.guard + agent/turn-stopping（默认关闭时不会走到这里）')
  return { registered: true, guardDisposer }
}
