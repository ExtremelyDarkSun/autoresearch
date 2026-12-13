// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-12 r495：显式截断回执保留事实、原因与独立判词，迟到终态只审计。
// PREVIOUS-LAST-EDIT: 2026-12-12（r404 H12）：lifecycle 入口对**已 clone 的实际 options** 自行复算 unparsed 条数
//   （复用 observer-core 的同一纯 helper，依赖方向 core ← lifecycle 无环）；不信任调用方/模型传入的数字。
//   >0 才写入 record（0 保持普通 ask 旧形状）；ask-created / ask-timeout 事件、view/pending 投影与最终
//   notice 带同一实际数；verdict 在 submit 之后、delivery 之前判 `unparsed-conservative`；
//   allowed=false / continueWork=true / selectedOption=null、persist-failed 覆盖、askId（goal/revision +
//   q + 实际有序完整 options）、120 秒窗口与去重均不变。
// PREVIOUS-LAST-EDIT: 2026-12-12（r345 H13）：可注入 receipt transport 的最小复用实现 ——
//   notifier 首个 Promise 不变，显式 onReceipt 只回报 settle 后的迟到 close/error；lifecycle 的 send 拿到
//   第二个参数 onReceipt，同 ask/instance/epoch 精确路由，本地 now()/本地 seq 记账，deadline 只延不缩；
//   首个严格成功按“拿到首个结果时”的 now() 起算（不因 ask-send 慢落盘推后），时间戳 0 用 Number.isFinite 判定；
//   first unknown 已 resolve 后的 success 只 audit（口径 B），resolve 前已记录的 success 仍可用于等待；
//   timeout 结算期间保持 pending（settling 锁，不先终态 continued），稳定 persist chain，写前/await 后/
//   写超时事件后投递前三次 deadline+current/state 复核；receipt 改变版本时留 deferred 并重排，不复用旧 outcome；
//   recordGeneration 防同 askId 重建后的旧 notice 消费新 record；真正终态/handled/voided/unloaded 后的迟到
//   receipt 只 audit（ask-receipt-late），不改结论、不复活、不重发。
// PREVIOUS-LAST-EDIT: 2026-12-12（r324 ask-contract）：ask 元数据、submit 优先 verdict、persist-failed、
//   ask-voided、确认送达起 120 秒窗口、入口 deadline 复核；三处复核/迟到重排当时未实现（H13 partial）。
// PURPOSE: 注入式提问状态；严格回执后独立等待120秒，沉默不批准。
// ORIGIN: 导出源观察者等待语义、现有question-notifier返回契约。
// CUMULATIVE-DELTA: r495：严格布尔回执截断标记贯通record/pending/notice/原始事件；submit/unparsed优先，终态后只审计、不批准不补发。r146公开记录、发送、落盘与投递均深拷贝；保持严格回执、120秒等待及失效重核。
import { createHash, randomUUID } from 'node:crypto'
// H12：分类只按实际 options 复算；observer-core 是纯函数且不反向依赖本文件，无循环。
import { countUnparsedOptions } from './observer-core.mjs'
const WINDOW_MS = 120000
const DEDUP_MS = 600000
const TRUNCATED_REASON = '实际发出的文本或选项被截断，未发出的条件不算获批；交主 agent 修复通道。'
function markTruncation(record, receipt) {
  if (receipt?.payloadTruncated === true) {
    record.payloadTruncated = true
    record.deliveryReason = TRUNCATED_REASON
  }
}
const outcome = Object.freeze({allowed:false,continueWork:true,selectedOption:null})
// 只有这些返回码能被证明为「已知失败」：文本超限 / 发送前取消（0 spawn，未发出）与明确非零退出
// （进程失败，但可能已发送 —— 文案不得暗示可以重发）。QUESTION_SPAWN_ERROR 同时覆盖 pre-spawn 抛错、
// spawn 返回不可用对象、post-spawn 输出采集异常与异步 child error（child 可能已发送），不能证明未发送 ⇒
// 一律按「送达未确认」处理，不按 reason 中文字符串拆类。
const FAILED_RECEIPT_CODES = Object.freeze(['QUESTION_TEXT_TOO_LONG', 'QUESTION_ABORTED', 'QUESTION_EXIT_NONZERO'])
const PENDING_STATES = Object.freeze(['sending', 'waiting', 'settling'])
const clone = value => JSON.parse(JSON.stringify(value))
const deliveryOf = state => state === 'waiting' || state === 'settling' || state === 'continued' ? 'delivered'
  : state === 'delivery-failed' ? 'failed' : state === 'sending' ? 'sending' : 'unknown'
const goalEpochOf = record => Number.isSafeInteger(record?.epoch) ? record.epoch : 0
const view = record => {
  // persistChain 是 Promise，不能 structuredClone；timer 也不外泄。
  const { persistChain, timer, ...rest } = record
  const snapshot = structuredClone({ ...rest, timer: undefined, goalEpoch: goalEpochOf(record), recordGeneration: record.generation })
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
  // 平台线上提交优先；有效 q 的选项不可解析次之（保守分类先于送达分类）；restart / requiresHuman
  // 仍只是元数据，不产生独立批准或独立拒绝类别。
  if (record.submit === true) return 'submit-denied'
  if (Number.isSafeInteger(record.unparsedOptions) && record.unparsedOptions > 0) return 'unparsed-conservative'
  if (record.payloadTruncated === true) return 'payload-truncated'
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
// 严格送达：ok + exit0 + 非空 messageId；不接受人话/截断/自报时间。
function strictOk(receipt) {
  return receipt?.ok === true && receipt.exitCode === 0
    && typeof receipt.messageId === 'string' && receipt.messageId.trim().length > 0
}
export function createAskLifecycle({send,persist,deliver,isCurrent,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  for (const fn of [send,persist,deliver,isCurrent]) if(typeof fn!=='function') throw new TypeError('提问状态依赖必须是函数')
  const instanceId=randomUUID(), records=new Map()
  let disposed=false, epoch=0, generationSeq=0
  const current=record=>{
    try {return !disposed && !record.invalidated && record.epoch===epoch && isCurrent(record)===true} catch {return false}
  }
  // 每条 ask 的事件串行落盘：chain 解析为「至今所有 ask 事件都写成功」；任一失败都记 persistOk=false，
  // 后续超时结算不能拿旧成功值覆盖新失败。
  const queueEvent=(record,type,extra={})=>{
    const run=async okSoFar=>{
      let ok=false
      try {await persist(structuredClone({type,askId:record.askId,instanceId,goalId:record.goalId,revision:record.revision,at:now(),...extra})); ok=true} catch {}
      if(!ok) record.persistOk=false
      return okSoFar && ok
    }
    record.persistChain=(record.persistChain??Promise.resolve(true)).then(run,run).catch(()=>{record.persistOk=false;return false})
    return record.persistChain
  }
  // 等当前 chain 稳定：await 期间可能有新 receipt 再排队事件，必须等最新 chain 才算 outcome。
  const stablePersist=async record=>{
    let ok=false
    for(let guard=0;guard<8;guard++){
      const chain=record.persistChain
      ok=await Promise.resolve(chain).catch(()=>false)
      if(record.persistChain===chain) break
    }
    return ok===true && record.persistOk!==false
  }
  const schedule=(record,delay)=>{
    if(record.timer!==undefined) clearTimer(record.timer)
    record.timer=setTimer(()=>expire(record),Math.max(0,delay))
  }
  const terminal=(record,state)=>{
    if(!PENDING_STATES.includes(record.state)) return false
    record.state=state; record.terminalAt=now(); record.settling=false
    if(record.timer!==undefined) {clearTimer(record.timer); record.timer=undefined}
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
  // 迟到/更新回执入口：只由本 record 的 send 回调绑定调用；校验精确身份与单调 transport seq。
  function recordReceipt(record, receipt) {
    if(!record || records.get(record.askId)!==record) return {accepted:false,reason:'stale-record'}
    if(receipt?.askId!==undefined && receipt.askId!==record.askId) return {accepted:false,reason:'ask-mismatch'}
    if(receipt?.instanceId!==undefined && receipt.instanceId!==instanceId) return {accepted:false,reason:'instance-mismatch'}
    if(receipt?.goalEpoch!==undefined && receipt.goalEpoch!==goalEpochOf(record)) return {accepted:false,reason:'epoch-mismatch'}
    if(receipt?.recordGeneration!==undefined && receipt.recordGeneration!==record.generation) return {accepted:false,reason:'generation-mismatch'}
    // transport seq 只作单调去重；时间一律用本地 now()，不信 receipt.receivedAt/at。
    if(Number.isSafeInteger(receipt?.seq) && receipt.seq<=(record.lastTransportSeq??0)) return {accepted:false,reason:'duplicate-seq'}
    if(Number.isSafeInteger(receipt?.seq)) record.lastTransportSeq=receipt.seq
    const ok=strictOk(receipt)
    const item={
      ok,
      messageId: typeof receipt?.messageId==='string'?receipt.messageId:'',
      exitCode: Number.isSafeInteger(receipt?.exitCode)?receipt.exitCode:null,
      reason: typeof receipt?.reason==='string'?receipt.reason:'',
      code: typeof receipt?.code==='string'?receipt.code:'',
      ...(receipt?.payloadTruncated===true?{payloadTruncated:true}:{}),
      receivedAt: now(),
      seq: (record.receiptSeq=(record.receiptSeq??0)+1),
    }
    record.delivery=[...(record.delivery??[]),item]
    record.deliveryVersion=(record.deliveryVersion??0)+1
    // first unknown 已 resolve 且此前没有严格成功：之后到达的 success 只 audit，不复活、不延窗（口径 B）；
    // first strict success 或 resolve 前的 success 仍允许 pending 更新。
    const lateAfterFirstUnknown=record.firstResolved===true && record.firstOk===false && !Number.isFinite(record.deliveredConfirmedAt)
    const pending=PENDING_STATES.includes(record.state) && record.committed!==true && !lateAfterFirstUnknown
    if(pending) markTruncation(record,receipt)
    if(ok && pending){
      record.messageId=item.messageId
      record.deliveredConfirmedAt=item.receivedAt
      const deadline=item.receivedAt+WINDOW_MS
      if(!Number.isFinite(record.deadline) || deadline>record.deadline) record.deadline=deadline
      if(record.state==='waiting' && !record.settling) schedule(record,Math.max(1,record.deadline-now()))
    }
    const type=pending?'ask-receipt':'ask-receipt-late'
    void queueEvent(record,type,{receipt:item,stateAtReceipt:record.state,deliveryVersion:record.deliveryVersion,deadline:record.deadline??null})
    return {accepted:true,auditOnly:!pending,ok}
  }
  async function expire(record) {
    if(record.state!=='waiting' || record.settling) return
    if(!current(record)) {
      if(terminal(record,'voided')) void queueEvent(record,'ask-voided',{reason:'not-current',legacyType:'ask-cancel'})
      return
    }
    const remaining=record.deadline-now()
    if(remaining>0){ schedule(record,remaining); return }
    record.settling=true; record.state='settling'; record.timer=undefined
    try {
      // ① 进入复核（current 已核）后等稳定 persist chain；期间新 receipt 会改版本/延 deadline。
      const persisted=await stablePersist(record)
      // ② await 后复核 state/current/deadline。
      if(record.state!=='settling') return
      if(!current(record)) {
        if(terminal(record,'voided')) void queueEvent(record,'ask-voided',{reason:'not-current',legacyType:'ask-cancel'})
        return
      }
      if(now()<record.deadline){
        record.settling=false; record.state='waiting'
        schedule(record,Math.max(1,record.deadline-now()))
        return
      }
      const versionAtDecision=record.deliveryVersion
      const verdict=verdictOf(record)
      const wrote=await queueEvent(record,'ask-timeout',{outcome,verdict,delivery:deliveryOf(record.state),deadline:record.deadline,deliveryVersion:versionAtDecision,...(record.unparsedOptions>0?{unparsedOptions:record.unparsedOptions}:{}),...(record.payloadTruncated===true?{payloadTruncated:true,reason:TRUNCATED_REASON}:{})})
      // ③ 写超时事件后、投递前复核：state/current/版本/期限。
      if(record.state!=='settling') return
      if(!current(record)) {
        if(terminal(record,'voided')) void queueEvent(record,'ask-voided',{reason:'not-current',legacyType:'ask-cancel'})
        return
      }
      if(record.deliveryVersion!==versionAtDecision){
        void queueEvent(record,'ask-timeout-deferred',{reason:'delivery-changed-during-persist',deadline:record.deadline,deliveryVersion:record.deliveryVersion})
        record.settling=false; record.state='waiting'
        schedule(record,Math.max(1,(record.deadline??now())-now()))
        return
      }
      if(now()<record.deadline){
        void queueEvent(record,'ask-timeout-deferred',{reason:'late-delivery-extended-window',deadline:record.deadline})
        record.settling=false; record.state='waiting'
        schedule(record,Math.max(1,record.deadline-now()))
        return
      }
      // 落盘失败（含期间新 receipt 的落盘失败）⇒ persist-failed，不投递伪造的正常超时。
      if(!wrote || record.persistOk===false || !persisted){ record.state='persist-failed'; record.terminalAt=now(); return }
      if(record.state!=='settling' || !current(record)) return
      // 同步 commit-point：此后到达的 receipt 一律只 audit；deliver 的 await 不可撤回，
      // 后续真人输入/失效只让 consumeTimeout 拒绝，不承诺撤回已提交消息。
      record.state='continued'; record.terminalAt=now(); record.settling=false; record.committed=true
      await notify(record)
    } finally {
      if(record.state==='settling'){
        record.state='waiting'; record.settling=false
        if(record.timer===undefined) schedule(record,Math.max(1,(record.deadline??now())-now()))
      }
    }
  }
  async function ask(input) {
    if(!input || typeof input.goalId!=='string' || !input.goalId || !Number.isSafeInteger(input.revision)
      || typeof input.q!=='string' || !input.q.trim() || !Array.isArray(input.options)) throw new TypeError('提问身份、问题或选项非法')
    // 快照问题、完整有序选项与分类元数据；不截断、不接受模型提供的askId或授权结果。
    const options=clone(input.options), q=input.q.trim()
    const submit=input.submit===true, restart=input.restart===true
    const requiresHuman=input.requiresHuman===true || input.humanOnly===true
    const kind=typeof input.kind==='string' ? input.kind.slice(0,64) : ''
    // H12：只按 clone 后的**实际 options** 复算；调用方传入的数字（含模型自报）一律不作分类依据，
    // 0/全可读保持普通 ask 旧形状，不写字段。
    const unparsedOptions=countUnparsedOptions(options)
    const askId=createHash('sha256').update(JSON.stringify([input.goalId,input.revision,q,options])).digest('hex')
    const old=records.get(askId)
    if(old && (old.terminalAt===undefined || now()-old.terminalAt<DEDUP_MS)) return view(old)
    const record={
      askId,goalId:input.goalId,revision:input.revision,q,options,submit,restart,requiresHuman,kind,
      ...(unparsedOptions>0?{unparsedOptions}:{}),
      state:'sending',epoch,generation:++generationSeq,committed:false,firstResolved:false,delivery:[],deliveryVersion:0,receiptSeq:0,lastTransportSeq:0,
      persistChain:Promise.resolve(true),persistOk:true,settling:false,
    }
    records.set(askId,record)
    if(!current(record)) {terminal(record,'cancelled'); return view(record)}
    if(!await queueEvent(record,'ask-created',{q,options,submit,restart,requiresHuman,kind,...(unparsedOptions>0?{unparsedOptions}:{})})) {terminal(record,'persist-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    let receipt
    try {receipt=await send(clone({q,options,askId,submit,restart,requiresHuman}),value=>{try{recordReceipt(record,value)}catch{/* transport 回调异常不 crash 主链 */}})} catch {receipt=null}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    // 首个严格成功按“拿到首个结果时”的本地 now() 起算；ask-send 慢落盘不得把确认时刻推后。
    markTruncation(record,receipt)
    const firstOk=strictOk(receipt)
    const firstConfirmedAt=firstOk ? now() : null
    if(firstOk) record.deliveredConfirmedAt=Number.isFinite(record.deliveredConfirmedAt)
      ? Math.max(record.deliveredConfirmedAt,firstConfirmedAt) : firstConfirmedAt
    // 首个结果已 resolve：此后（ask-send 落盘期间）到达的 success 不再把 first unknown 复活（口径 B），只 audit；
    // resolve 之前已记录的 success 仍可用于等待。
    record.firstResolved=true; record.firstOk=firstOk
    if(!await queueEvent(record,'ask-send',{receipt:receipt??null,deliveryVersion:record.deliveryVersion})) {terminal(record,'persist-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    // 读最新 callback 记录（不是旧布尔快照）：resolve 前的 success 可等待；first unknown 后的 callback 已被 audit。
    const confirmed=firstOk || Number.isFinite(record.deliveredConfirmedAt)
    if(!confirmed) {
      const failure=failureOf(receipt)
      record.state=failure.state; record.deliveryReason=record.payloadTruncated===true?TRUNCATED_REASON:failure.reason; record.terminalAt=now()
      // 送达失败/未确认：不重试、不补发；只投递一次带 verdict 的结论（仍 allowed=false，不是已确认送达）。
      if(current(record)) await notify(record)
      return view(record)
    }
    record.state='waiting'
    record.messageId=record.messageId || (receipt?.messageId || '')
    const confirmedAt=Number.isFinite(record.deliveredConfirmedAt) ? record.deliveredConfirmedAt : (firstConfirmedAt ?? now())
    const deadline=confirmedAt+WINDOW_MS
    if(!Number.isFinite(record.deadline) || deadline>record.deadline) record.deadline=deadline
    schedule(record,Math.max(1,record.deadline-now()))
    return view(record)
  }
  function humanInput(source) {
    if(source?.kind!=='user') return
    epoch++
    for(const record of records.values()) if(terminal(record,'handled')) void queueEvent(record,'ask-handled')
  }
  function dispose(reason='unloaded') {
    disposed=true
    for(const record of records.values()) {
      if(terminal(record,'voided')) void queueEvent(record,'ask-voided',{reason,legacyType:'ask-cancel'})
      else record.invalidated=true
    }
  }
  function invalidate(reason='invalidated') {
    for(const record of records.values()) if(!current(record)) {
      record.invalidated=true
      if(terminal(record,'voided')) void queueEvent(record,'ask-voided',{reason,legacyType:'ask-cancel'})
    }
  }
  function consumeTimeout(source) {
    const record=records.get(source?.askId)
    if(source?.instanceId!==instanceId || !record || record.consumed) return false
    if(source.goalId!==record.goalId || source.revision!==record.revision) return false
    // 同 askId 去重过期后重建（epoch 未变）时，旧 queued notice 不得消费新 record；
    // 缺 recordGeneration 的旧 source 保守拒绝。H9 的稳定 askId/key 不变。
    if(!Number.isSafeInteger(source.recordGeneration) || source.recordGeneration!==record.generation) return false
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
      .filter(record=>PENDING_STATES.includes(record.state))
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
