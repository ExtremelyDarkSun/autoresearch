// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-12（r324 ask-contract）：ask 元数据（submit/restart/requiresHuman/kind）从 parse 一路进 record /
//           ask-created 事件 / pendingAsks 投影 / 结论 source；超时与送达失败都产出显式 verdict（submit 优先），
//           固定 allowed=false / continueWork=true / selectedOption=null；落盘失败记 persist-failed 且不伪造正常超时；
//           失效改留 ask-voided（兼容旧 ask-cancel 字段）；确认送达才起 120 秒窗口；入口 deadline 复核保留，
//           await 后 / 投递前三处复核与迟到回执重排**未实现**（H13 仍 partial，别按已支持写）。
//           QUESTION_SPAWN_ERROR 因同码覆盖 pre/post-spawn，一律保守 unknown（不按 reason 拆类）。
// PREVIOUS-LAST-EDIT: 2026-12-11
// PURPOSE: 注入式提问状态；严格回执后独立等待120秒，沉默不批准。
// ORIGIN: 导出源观察者等待语义、现有question-notifier返回契约。
// CUMULATIVE-DELTA: r146公开记录、发送、落盘与投递均深拷贝；保持严格回执、120秒等待及失效重核。
import { createHash, randomUUID } from 'node:crypto'
const WINDOW_MS = 120000
const DEDUP_MS = 600000
const outcome = Object.freeze({allowed:false,continueWork:true,selectedOption:null})
// 只有这些返回码能被证明为「已知失败」：文本超限 / 发送前取消（0 spawn，未发出）与明确非零退出
// （进程失败，但可能已发送 —— 文案不得暗示可以重发）。QUESTION_SPAWN_ERROR 同时覆盖 pre-spawn 抛错、
// spawn 返回不可用对象、post-spawn 输出采集异常与异步 child error（child 可能已发送），不能证明未发送 ⇒
// 一律按「送达未确认」处理，不按 reason 中文字符串拆类。
const FAILED_RECEIPT_CODES = Object.freeze(['QUESTION_TEXT_TOO_LONG', 'QUESTION_ABORTED', 'QUESTION_EXIT_NONZERO'])
const clone = value => JSON.parse(JSON.stringify(value))
const deliveryOf = state => state === 'waiting' || state === 'continued' ? 'delivered'
  : state === 'delivery-failed' ? 'failed' : state === 'sending' ? 'sending' : 'unknown'
const goalEpochOf = record => Number.isSafeInteger(record?.epoch) ? record.epoch : 0
const view = record => {
  const snapshot = structuredClone({ ...record, timer: undefined, goalEpoch: goalEpochOf(record) })
  if (snapshot.state === 'persist-failed') {
    // 对外可见的失败分类只说明「该条记录失败」：不表示已落盘、不表示已投递，也不恢复任何投递。
    snapshot.verdict = 'persist-failed'
    snapshot.outcome = { allowed: false, continueWork: true, selectedOption: null }
    snapshot.allowed = false
    snapshot.continueWork = true
    snapshot.selectedOption = null
  }
  return snapshot
}
function verdictOf(record) {
  // 平台线上提交优先分类；restart / requiresHuman 只是元数据，不产生独立批准或独立拒绝类别。
  if (record.submit === true) return 'submit-denied'
  const delivery = deliveryOf(record.state)
  if (delivery === 'failed') return 'delivery-failed'
  if (delivery === 'unknown') return 'delivery-unknown'
  return 'delegated-progress'
}
function failureOf(receipt) {
  const code = typeof receipt?.code === 'string' ? receipt.code : ''
  const reason = typeof receipt?.reason === 'string' ? receipt.reason : ''
  if (FAILED_RECEIPT_CODES.includes(code)) return { state: 'delivery-failed', reason: reason || code }
  return { state: 'unknown', reason: reason || code || '发送结果未知' }
}
export function createAskLifecycle({send,persist,deliver,isCurrent,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  for (const fn of [send,persist,deliver,isCurrent]) if(typeof fn!=='function') throw new TypeError('提问状态依赖必须是函数')
  const instanceId=randomUUID(), records=new Map()
  let disposed=false, epoch=0
  const current=record=>{
    try {return !disposed && !record.invalidated && record.epoch===epoch && isCurrent(record)===true} catch {return false}
  }
  const event=async(record,type,extra={})=>{
    try {await persist(structuredClone({type,askId:record.askId,instanceId,goalId:record.goalId,revision:record.revision,at:now(),...extra})); return true}
    catch {return false}
  }
  const terminal=(record,state)=>{
    if(record.state!=='sending' && record.state!=='waiting') return false
    record.state=state; record.terminalAt=now()
    if(record.timer!==undefined) clearTimer(record.timer)
    return true
  }
  // 投递一条结论：始终 allowed=false / continueWork=true / selectedOption=null；成功/失败/未知各自带 verdict。
  // 投递失败只记 noticeDelivery，不改结论，也不重试。
  async function notify(record) {
    const verdict = verdictOf(record)
    const delivery = deliveryOf(record.state)
    const payload = view({ ...record, outcome, ...outcome, verdict, delivery, instanceId, goalEpoch: goalEpochOf(record), deliveryMessageId: record.messageId || '' })
    try { await deliver(payload) } catch { record.noticeDelivery = 'failed' }
    return verdict
  }
  async function expire(record) {
    if(record.state!=='waiting') return
    if(!current(record)) {terminal(record,'voided'); await event(record,'ask-voided',{reason:'not-current',legacyType:'ask-cancel'}); return}
    const remaining=record.deadline-now()
    if(remaining>0) {record.timer=setTimer(()=>expire(record),remaining); return}
    // 先抢占终态，防止两个已排队回调重复投递。
    if(!terminal(record,'continued')) return
    const verdict = verdictOf(record)
    // 落盘失败 ⇒ persist-failed，不投递伪造的「正常超时」结论（H14）。
    if(!await event(record,'ask-timeout',{outcome,verdict,delivery:deliveryOf(record.state)})) {record.state='persist-failed'; return}
    if(!current(record) || record.state!=='continued') return
    await notify(record)
  }
  async function ask(input) {
    if(!input || typeof input.goalId!=='string' || !input.goalId || !Number.isSafeInteger(input.revision)
      || typeof input.q!=='string' || !input.q.trim() || !Array.isArray(input.options)) throw new TypeError('提问身份、问题或选项非法')
    // 快照问题、完整有序选项与分类元数据；不截断、不接受模型提供的askId或授权结果。
    const options=clone(input.options), q=input.q.trim()
    const submit=input.submit===true, restart=input.restart===true
    const requiresHuman=input.requiresHuman===true || input.humanOnly===true
    const kind=typeof input.kind==='string' ? input.kind.slice(0,64) : ''
    const askId=createHash('sha256').update(JSON.stringify([input.goalId,input.revision,q,options])).digest('hex')
    const old=records.get(askId)
    if(old && (old.terminalAt===undefined || now()-old.terminalAt<DEDUP_MS)) return view(old)
    const record={askId,goalId:input.goalId,revision:input.revision,q,options,submit,restart,requiresHuman,kind,state:'sending',epoch}
    records.set(askId,record)
    if(!current(record)) {terminal(record,'cancelled'); return view(record)}
    if(!await event(record,'ask-created',{q,options,submit,restart,requiresHuman,kind})) {terminal(record,'persist-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    let receipt
    try {receipt=await send(clone({q,options,askId,submit,restart,requiresHuman}))} catch {receipt=null}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    // send 必须复用严格外层/内层回执适配器；ok本身不能替代exitCode与messageId。
    const confirmed=receipt?.ok===true && receipt.exitCode===0 && typeof receipt.messageId==='string' && receipt.messageId.trim()
    const confirmedAt=now()
    if(!await event(record,'ask-send',{receipt:receipt??null})) {terminal(record,'persist-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    if(!confirmed) {
      const failure=failureOf(receipt)
      record.state=failure.state; record.deliveryReason=failure.reason; record.terminalAt=now()
      // 送达失败/未确认：不重试、不补发；只投递一次带 verdict 的结论（仍 allowed=false，不是已确认送达）。
      if(current(record)) await notify(record)
      return view(record)
    }
    record.state='waiting'; record.messageId=receipt.messageId; record.deadline=confirmedAt+WINDOW_MS
    record.timer=setTimer(()=>expire(record),Math.max(0,record.deadline-now()))
    return view(record)
  }
  function humanInput(source) {
    if(source?.kind!=='user') return
    epoch++
    for(const record of records.values()) if(terminal(record,'handled')) void event(record,'ask-handled')
  }
  function dispose(reason='unloaded') {
    disposed=true
    for(const record of records.values()) {
      if(terminal(record,'voided')) void event(record,'ask-voided',{reason,legacyType:'ask-cancel'})
      else record.invalidated=true
    }
  }
  function invalidate(reason='invalidated') {
    for(const record of records.values()) if(!current(record)) {
      record.invalidated=true
      if(terminal(record,'voided')) void event(record,'ask-voided',{reason,legacyType:'ask-cancel'})
    }
  }
  function consumeTimeout(source) {
    const record=records.get(source?.askId)
    if(source?.instanceId!==instanceId || !record || record.consumed) return false
    if(source.goalId!==record.goalId || source.revision!==record.revision) return false
    // 旧 source 没有 goalEpoch 一律保守拒绝；epoch 已前进（真人输入 / 同 askId 的新 record 覆盖 Map）时，
    // 旧结论不能消费新 record。当前安全校验（instanceId/goalId/revision/state/current）一条不删。
    if(!Number.isSafeInteger(source.goalEpoch) || source.goalEpoch!==goalEpochOf(record)) return false
    // 正常超时（continued）与已知失败/未知送达（unknown / delivery-failed）各只消费一次；
    // 后者仍不是「已确认送达」，只是同一条受资格保护的结论。
    if(!['continued','unknown','delivery-failed'].includes(record.state)) return false
    if(!current(record)) return false
    record.consumed=true
    return true
  }
  function pending() {
    return [...records.values()]
      .filter(record=>record.state==='sending'||record.state==='waiting')
      .map(record=>{
        const remaining=Number.isSafeInteger(record.deadline) ? Math.max(0,record.deadline-now()) : null
        const projected=view(record)
        projected.instanceId=instanceId
        projected.goalEpoch=goalEpochOf(record)
        projected.delivery=deliveryOf(record.state)
        projected.remainingMs=remaining
        projected.windowEndsAt=Number.isSafeInteger(record.deadline) ? new Date(record.deadline).toISOString() : null
        return projected
      })
  }
  return {ask,humanInput,dispose,invalidate,consumeTimeout,pending}
}
