// GENERATED-BY: DSH 子 agent（goal-observer repair 派工任务，2026-12-15）
// LAST-EDIT: 2026-12-15（首版共用派修函数：短有界提交回执、不重派、真实 requestId 才给 status 查询、ready 非 recovered、
//            代际/卸载/跨作用域失效后不投递迟到提示；⛔ 不等维修完成、⛔ 不改 goal/权限）。
// PURPOSE: 观察者内部故障与提问转交故障共用的一处 frameworkRepair 派修接线：只对归属已确认且 eligible() 仍为真的
//          观察者调用 frameworkRepair.submit({parent,input,wait:false})，只等很短有界的提交回执并给出不夸大的回执口径。
// ORIGIN: 参照本地实现 continuable-observer.mjs 的自动派修回执收口（分类：无服务/同步抛出/异步失败/超时/ok:false/无 id/有 id），
//          按便携版插件独立作用域与 host 契约重新实现；不调用框架工具、不读 profile/DB/网络。
// CUMULATIVE-DELTA: 首版。无持久账；晚回执只走既有 logger；同一次失败只提交一次（⛔ 不自动重试/重派）。
//          调用方必须在 eligible() 里复核精确活 agent/作用域/代际，并在拿到 current=false 时不投递迟到可见说明。

const DEFAULT_REPAIR_RECEIPT_WAIT_MS = 1000

export const REPAIR_RECEIPT_WAIT_MS = DEFAULT_REPAIR_RECEIPT_WAIT_MS

function positiveWait(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : DEFAULT_REPAIR_RECEIPT_WAIT_MS
}

export function repairErrorText(error) {
  return error instanceof Error ? error.message : String(error)
}

/** 日志失败不影响派修回执；只走调用方既有 logger。 */
function safeLog(log, method, message) {
  try {
    log?.[method]?.(message)
  } catch {
    /* 日志失败不影响已结算回执 */
  }
}

/** 观察故障与提问转交共用的回执口径：有真实 id 只给 status 查询；未确认不报成功不重派；仅明确未派工给 submit 手工入口。 */
export function repairDispatchText(auto) {
  if (!auto) return ''
  if (auto.requestId) {
    const status = auto.status || '未知'
    const note = status === 'blocked' ? '（blocked=未完成，不是已恢复）'
      : status === 'ready-for-parent-retry' ? '（只到待你用原失败操作复试，不等于已恢复）'
      : status === 'recovered' ? '（服务记录为已恢复，仍需用原失败操作核验实际结果）'
      : ''
    return `宿主 frameworkRepair 已返回真实案件 id：请用 \`framework_repair action=status request_id=${auto.requestId}\` 查实时状态（回执 status=${status}${note}）；⛔ 不要重复提交。只有带真实配对工具结果的复试才可按 retry_result 规则登记，非 shell 复试不要假称已登记或已恢复。`
  }
  if (auto.confirmedNotDispatched === true) {
    return `本插件没有自动派工：${auto.reason || '未确认原因'}。请用 \`framework_repair action=submit\` 手工提交这次的原失败操作、错误原文与修复范围。`
  }
  return `自动派工未确认：${auto.reason || '未收到真实 requestId'}。⛔ 不要当成已派工或已恢复，也不要重复提交；先查既有日志里的晚回执/requestId，再按实际值用 \`framework_repair action=status request_id=实际值\` 核对。`
}

export function repairAutoLog(auto) {
  if (!auto) return 'skipped'
  if (auto.requestId) return `requestId=${auto.requestId} status=${auto.status || '未知'}`
  return `${auto.confirmedNotDispatched === true ? 'not-dispatched' : 'unconfirmed'}:${auto.reason || ''}`
}

/**
 * 有界等待提交回执（wait:false，不等维修完成）。超时后晚回执只经既有 logger 记录，不建新账本、不重派。
 * 计时器保持 referenced：等待中的有界回执需要它把事件循环撑到结算。
 */
function waitReceipt(pending, waitMs, log, label) {
  return new Promise((resolve) => {
    let done = false
    const timer = setTimeout(() => {
      if (done) return
      done = true
      resolve({ kind: 'timeout' })
    }, waitMs)
    Promise.resolve(pending).then(
      value => {
        if (done) {
          safeLog(log, 'info', `${label} framework_repair 晚回执（超时后）：requestId=${value?.requestId ?? '(无)'} status=${value?.status ?? '未知'} ok=${value?.ok === true}`)
          return
        }
        done = true
        clearTimeout(timer)
        resolve({ kind: 'value', value })
      },
      error => {
        if (done) {
          safeLog(log, 'warn', `${label} framework_repair 晚失败回执（超时后）：${repairErrorText(error)}`)
          return
        }
        done = true
        clearTimeout(timer)
        resolve({ kind: 'error', error })
      },
    )
  })
}

/**
 * @param {object} options
 * @param {object} options.ctx 宿主 ctx（get('frameworkRepair') / agents.get）
 * @param {object} [options.log] 日志器
 * @param {number} [options.receiptWaitMs] 提交回执上界（毫秒）；省略=1000
 * @param {string} [options.label] 日志前缀
 * @param {string} [options.version] 写进 input.version 的缺省版本（调用方也可显式给 input.version）
 */
export function createRepairDispatch(options = {}) {
  const { ctx, log = {}, label = 'goal-observer', version = '' } = options
  const receiptWaitMs = positiveWait(options.receiptWaitMs)

  async function eligibleNow(agent, eligible) {
    try {
      if (!agent || typeof agent !== 'object') return false
      if (typeof ctx?.agents?.get !== 'function') return false
      if (ctx.agents.get(agent.id) !== agent) return false
      if (typeof eligible !== 'function') return false
      return (await eligible()) === true
    } catch {
      return false
    }
  }

  function service() {
    try {
      const value = typeof ctx?.get === 'function' ? ctx.get('frameworkRepair', false) : undefined
      return value && typeof value.submit === 'function' ? value : null
    } catch {
      return null
    }
  }

  /**
   * 只提交一次：归属/代际/状态在提交前未确认 ⇒ 不提交；服务缺失/同步抛出/异步失败/超时/回执无真实 requestId
   * 一律不报成功、不自动重派。requestId 只取服务回执里的非空字符串，⛔ 不伪造。
   * @param {{agent:object, input:object, eligible:()=>boolean|Promise<boolean>}} args
   */
  async function dispatch({ agent, input, eligible } = {}) {
    if (!(await eligibleNow(agent, eligible))) {
      return {
        attempted: false, confirmedNotDispatched: true, ok: false, current: false,
        requestId: '', status: '', reason: '归属/代际/状态未确认或已失效，未派修',
      }
    }
    const repair = service()
    if (!repair) {
      return {
        attempted: false, confirmedNotDispatched: true, ok: false, current: true,
        requestId: '', status: '', reason: '宿主没有 frameworkRepair 服务（未部署或该插件未加载）',
      }
    }
    const requestInput = version && input && typeof input === 'object' && !input.version
      ? { ...input, version }
      : input
    let pending
    try {
      pending = repair.submit({ parent: agent, input: requestInput, wait: false })
    } catch (error) {
      return {
        attempted: true, confirmedNotDispatched: false, ok: false,
        current: await eligibleNow(agent, eligible),
        requestId: '', status: '',
        reason: `提交 framework_repair 同步抛出（未确认是否已派工）：${repairErrorText(error)}`,
      }
    }
    const settled = await waitReceipt(pending, receiptWaitMs, log, label)
    const current = await eligibleNow(agent, eligible)
    if (settled.kind === 'timeout') {
      return {
        attempted: true, confirmedNotDispatched: false, ok: false, current,
        requestId: '', status: '',
        reason: `framework_repair 提交回执在 ${receiptWaitMs}ms 内未返回（未确认是否已派工）`,
      }
    }
    if (settled.kind === 'error') {
      return {
        attempted: true, confirmedNotDispatched: false, ok: false, current,
        requestId: '', status: '',
        reason: `framework_repair 提交异步失败（未确认是否已派工）：${repairErrorText(settled.error)}`,
      }
    }
    const result = settled.value
    if (!result || typeof result !== 'object') {
      return {
        attempted: true, confirmedNotDispatched: false, ok: false, current,
        requestId: '', status: '',
        reason: 'framework_repair 提交回执为空或形状不对（未确认是否已派工）',
      }
    }
    const requestId = typeof result.requestId === 'string' ? result.requestId.trim() : ''
    const status = typeof result.status === 'string' ? result.status : ''
    const ok = result.ok === true
    if (requestId) {
      return {
        attempted: true, confirmedNotDispatched: false, ok, current,
        requestId, status: status || '未知', dedupe: result.dedupe ?? '', code: result.code ?? '',
        reason: typeof result.text === 'string' ? result.text : '',
      }
    }
    if (result.ok === false) {
      return {
        attempted: true, confirmedNotDispatched: false, ok: false, current,
        requestId: '', status,
        reason: `framework_repair 回执 ok:false 且缺少真实 requestId（未确认是否已派工${result.code ? ` code=${result.code}` : ''}${typeof result.text === 'string' && result.text ? `：${result.text}` : ''}）`,
      }
    }
    return {
      attempted: true, confirmedNotDispatched: false, ok: false, current,
      requestId: '', status,
      reason: 'framework_repair 回执缺少真实 requestId（未确认是否已派工）',
    }
  }

  return { dispatch, receiptWaitMs }
}
