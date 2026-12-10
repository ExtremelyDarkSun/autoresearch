// GENERATED-BY: DSH agent, 2026-12-11
// PURPOSE: 提问回执、独立等待及失效保护的离线正反测试。
// ORIGIN: H8-H17 与现有 createQuestionNotifier 返回契约。
// CUMULATIVE-DELTA: 首版；只用假发送器与假时钟。
import test from 'node:test'
import assert from 'node:assert/strict'
import { createAskLifecycle } from './ask-lifecycle.mjs'
function fixture(receipt = {ok:true,exitCode:0,messageId:'om_1'}) {
  let now=0, valid=true
  const timers=[], sends=[], deliveries=[], events=[]
  const manager=createAskLifecycle({
    now:()=>now, isCurrent:()=>valid,
    send:async input=>{sends.push(input); return receipt},
    persist:async event=>events.push(event), deliver:async event=>deliveries.push(event),
    setTimer:(fn,ms)=>{const timer={fn,ms}; timers.push(timer); return timer}, clearTimer:()=>{},
  })
  return {manager,timers,sends,deliveries,events,setNow:n=>now=n,invalidate:()=>valid=false}
}
const input={goalId:'g',revision:1,q:'选择，最高100元',options:['no=否','yes=是，最高100元']}
test('确认送达后才等待完整120秒，超时只继续权限内工作',async()=>{
  const f=fixture(); await f.manager.ask(input)
  assert.equal(f.timers[0].ms,120000)
  f.setNow(119999); await f.timers[0].fn(); assert.equal(f.deliveries.length,0)
  f.setNow(120000); await f.timers.at(-1).fn()
  assert.deepEqual(f.deliveries[0].outcome,{allowed:false,continueWork:true,selectedOption:null})
})
test('exit0缺messageId是未知，不计时不重试',async()=>{
  const f=fixture({ok:false,exitCode:0,messageId:'',code:'QUESTION_RECEIPT_INVALID'})
  assert.equal((await f.manager.ask(input)).state,'unknown')
  await f.manager.ask(input); assert.equal(f.sends.length,1); assert.equal(f.timers.length,0)
})
test('不同选项独立并存，同问题完整有序选项送到发送器',async()=>{
  const f=fixture(); const a=await f.manager.ask(input)
  const b=await f.manager.ask({...input,options:[...input.options].reverse()})
  assert.notEqual(a.askId,b.askId); assert.equal(f.timers.length,2)
  assert.deepEqual(f.sends[0].options,input.options)
})
test('自动来源不能取消，真人输入仅记handled不批准',async()=>{
  const f=fixture(); await f.manager.ask(input)
  f.manager.humanInput({kind:'plugin'}); assert.equal(f.manager.pending().length,1)
  f.manager.humanInput({kind:'user'}); assert.equal(f.manager.pending().length,0)
  f.setNow(120000); await f.timers[0].fn(); assert.equal(f.deliveries.length,0)
})
test('暂停或revision失效以及卸载使旧计时作废',async()=>{
  for (const mode of ['revision','dispose']) {
    const f=fixture(); await f.manager.ask(input)
    if(mode==='revision') f.invalidate(); else f.manager.dispose()
    f.setNow(120000); await f.timers[0].fn(); assert.equal(f.deliveries.length,0)
  }
})
test('事件写入失败不发送、不批准，也不抛给主执行链',async()=>{
  let sent=0
  const m=createAskLifecycle({send:async()=>{sent++},persist:async()=>{throw Error('disk')},deliver:async()=>{throw Error('不应投递')},isCurrent:()=>true})
  assert.equal((await m.ask(input)).state,'record-failed'); assert.equal(sent,0)
})
test('终态十分钟内去重，超过窗口才可重新发送',async()=>{
  const f=fixture(); await f.manager.ask(input); f.manager.humanInput({kind:'user'})
  f.setNow(599999); await f.manager.ask(input); assert.equal(f.sends.length,1)
  f.setNow(600000); await f.manager.ask(input); assert.equal(f.sends.length,2)
})
test('已排队超时只消费一次，真人插话或跨实例均拒绝',async()=>{
  const f=fixture(); await f.manager.ask(input); f.setNow(120000); await f.timers[0].fn()
  const source=f.deliveries[0]
  assert.equal(f.manager.consumeTimeout({...source,instanceId:'other'}),false)
  assert.equal(f.manager.consumeTimeout(source),true)
  assert.equal(f.manager.consumeTimeout(source),false)
  const g=fixture(); await g.manager.ask(input); g.setNow(120000); await g.timers[0].fn()
  g.manager.humanInput({kind:'user'}); assert.equal(g.manager.consumeTimeout(g.deliveries[0]),false)
})
test('排队后暂停再恢复不会复活旧结论',async()=>{
  let valid=true, now=0, callback, delivered
  const m=createAskLifecycle({now:()=>now,isCurrent:()=>valid,persist:async()=>{},send:async()=>({ok:true,exitCode:0,messageId:'om'}),deliver:async r=>{delivered=r},setTimer:fn=>{callback=fn},clearTimer:()=>{}})
  await m.ask(input); now=120000; await callback(); valid=false; m.invalidate(); valid=true
  assert.equal(m.consumeTimeout(delivered),false)
})
test('超时持久事件后、投递前再核当前身份，终态不被第二次回调改写',async()=>{
  const f=fixture(); await f.manager.ask(input); f.setNow(120000)
  await f.timers[0].fn(); await f.timers[0].fn(); assert.equal(f.deliveries.length,1)
})
