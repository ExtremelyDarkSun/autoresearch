// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-11
// PURPOSE: 注入式提问状态；严格回执后独立等待120秒，沉默不批准。
// ORIGIN: 导出源观察者等待语义、现有question-notifier返回契约。
// CUMULATIVE-DELTA: r146公开记录、发送、落盘与投递均深拷贝；保持严格回执、120秒等待及失效重核。
import { createHash, randomUUID } from 'node:crypto'
const WINDOW_MS = 120000
const DEDUP_MS = 600000
const outcome = Object.freeze({allowed:false,continueWork:true,selectedOption:null})
const view = record => structuredClone({...record,timer:undefined})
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
  async function expire(record) {
    if(record.state!=='waiting') return
    if(!current(record)) {terminal(record,'cancelled'); await event(record,'ask-cancel'); return}
    const remaining=record.deadline-now()
    if(remaining>0) {record.timer=setTimer(()=>expire(record),remaining); return}
    // 先抢占终态，防止两个已排队回调重复投递。
    if(!terminal(record,'continued')) return
    if(!await event(record,'ask-timeout',{outcome})) {record.state='record-failed'; return}
    if(!current(record) || record.state!=='continued') return
    try {await deliver(view({...record,outcome,instanceId}))}
    catch {record.state='delivery-unknown'} // 投递结果未知不重试，不伪造成功。
  }
  async function ask(input) {
    if(!input || typeof input.goalId!=='string' || !input.goalId || !Number.isSafeInteger(input.revision)
      || typeof input.q!=='string' || !input.q.trim() || !Array.isArray(input.options)) throw new TypeError('提问身份、问题或选项非法')
    // 快照问题与完整有序选项；不截断、不接受模型提供的askId或授权结果。
    const options=JSON.parse(JSON.stringify(input.options)), q=input.q.trim()
    const askId=createHash('sha256').update(JSON.stringify([input.goalId,input.revision,q,options])).digest('hex')
    const old=records.get(askId)
    if(old && (old.terminalAt===undefined || now()-old.terminalAt<DEDUP_MS)) return view(old)
    const record={askId,goalId:input.goalId,revision:input.revision,q,options,state:'sending',epoch}
    records.set(askId,record)
    if(!current(record)) {terminal(record,'cancelled'); return view(record)}
    if(!await event(record,'ask-created',{q,options})) {terminal(record,'record-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    let receipt
    try {receipt=await send(structuredClone({q,options,askId}))} catch {receipt=null}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    // send 必须复用严格外层/内层回执适配器；ok本身不能替代exitCode与messageId。
    const confirmed=receipt?.ok===true && receipt.exitCode===0 && typeof receipt.messageId==='string' && receipt.messageId.trim()
    const confirmedAt=now()
    if(!await event(record,'ask-send',{receipt:receipt??null})) {terminal(record,'record-failed'); return view(record)}
    if(!current(record) || record.state!=='sending') {terminal(record,'cancelled'); return view(record)}
    if(!confirmed) {terminal(record,'unknown'); return view(record)}
    record.state='waiting'; record.messageId=receipt.messageId; record.deadline=confirmedAt+WINDOW_MS
    record.timer=setTimer(()=>expire(record),Math.max(0,record.deadline-now()))
    return view(record)
  }
  function humanInput(source) {
    if(source?.kind!=='user') return
    epoch++
    for(const record of records.values()) if(terminal(record,'handled')) void event(record,'ask-handled')
  }
  function dispose() {
    disposed=true
    for(const record of records.values()) if(terminal(record,'cancelled')) void event(record,'ask-cancel')
  }
  function invalidate() {
    for(const record of records.values()) if(!current(record)) {
      record.invalidated=true
      if(terminal(record,'cancelled')) void event(record,'ask-cancel')
    }
  }
  function consumeTimeout(source) {
    const record=records.get(source?.askId)
    if(source?.instanceId!==instanceId || !record || record.state!=='continued' || record.consumed
      || source.goalId!==record.goalId || source.revision!==record.revision || !current(record)) return false
    record.consumed=true
    return true
  }
  return {ask,humanInput,dispose,invalidate,consumeTimeout,pending:()=>[...records.values()].filter(r=>r.state==='sending'||r.state==='waiting').map(r=>view({...r,instanceId}))}
}
