// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-12 r495：新增6项截断组件正反测试，保留既有39项断言。
// PREVIOUS-LAST-EDIT: 2026-12-12（r404 H12）：补 unparsed-conservative 分类（submit 优先、restart 只是元数据、
//           同题去重不弱化、persist-failed 覆盖、普通 ask 旧形状）。
// PREVIOUS-LAST-EDIT: 2026-12-12（r324 ask-contract）：补 submit/restart 分类、确认送达起算、送达失败/未知、
//           persist-failed 对外 view、ask-voided 与 consumeTimeout 的 source.goalEpoch 负例；原 120 秒/去重/去抖/可变引用测试保持。
// PURPOSE: 提问回执、独立等待及失效保护的离线正反测试。
// ORIGIN: H8-H17 与现有createQuestionNotifier返回契约。
// CUMULATIVE-DELTA: r495：新增6个截断正反用例，含120秒/不重发/submit与unparsed优先/旧形状/迟到只审计/persist-failed覆盖。首版只用假发送器与假时钟。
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
test('事件写入失败：对外 view 固定 persist-failed/outcome，不发送、不投递、不抛给主执行链',async()=>{
  let sent=0, deliveries=0
  const m=createAskLifecycle({send:async()=>{sent++},persist:async()=>{throw Error('disk')},deliver:async()=>{deliveries++},isCurrent:()=>true})
  const failed=await m.ask(input)
  assert.equal(failed.state,'persist-failed')
  assert.equal(failed.verdict,'persist-failed')
  assert.deepEqual(failed.outcome,{allowed:false,continueWork:true,selectedOption:null})
  assert.equal(failed.allowed,false); assert.equal(failed.continueWork,true); assert.equal(failed.selectedOption,null)
  assert.equal(sent,0); assert.equal(deliveries,0)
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
// ── r324 ask-contract：分类元数据 / 结论 source / 失败与作废 ──────────────────────────
test('submit 优先判 submit-denied：元数据贯通、allowed=false 且只投递一次',async()=>{
  const f=fixture(); const rec=await f.manager.ask({...input,submit:true,restart:true,requiresHuman:true})
  assert.equal(rec.submit,true); assert.equal(rec.restart,true); assert.equal(rec.requiresHuman,true)
  const projected=f.manager.pending()[0]
  assert.equal(projected.submit,true); assert.equal(projected.delivery,'delivered')
  assert.equal(projected.remainingMs,120000); assert.ok(projected.windowEndsAt)
  assert.equal(typeof projected.instanceId,'string'); assert.equal(projected.goalEpoch,0)
  assert.equal(f.sends[0].submit,true); assert.equal(f.sends[0].requiresHuman,true)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries.length,1)
  const one=f.deliveries[0]
  assert.equal(one.verdict,'submit-denied')
  assert.deepEqual(one.outcome,{allowed:false,continueWork:true,selectedOption:null})
  assert.equal(one.allowed,false); assert.equal(one.continueWork,true); assert.equal(one.selectedOption,null)
  assert.equal(one.delivery,'delivered'); assert.equal(one.deliveryMessageId,'om_1')
  assert.equal(f.manager.consumeTimeout(one),true)
  assert.equal(f.manager.consumeTimeout(one),false)
})
test('restart / requiresHuman 只是分类：普通确认送达超时仍是 delegated-progress',async()=>{
  const f=fixture(); await f.manager.ask({...input,restart:true,requiresHuman:true})
  const projected=f.manager.pending()[0]
  assert.equal(projected.restart,true); assert.equal(projected.submit,false)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'delegated-progress')
  assert.equal(f.deliveries[0].allowed,false)
})
test('120 秒从确认送达起算，不是从登记起算',async()=>{
  let now=1000, tick, delivered
  const m=createAskLifecycle({now:()=>now,isCurrent:()=>true,persist:async()=>{},deliver:async r=>{delivered=r},send:async()=>{now=31000;return {ok:true,exitCode:0,messageId:'om'}},setTimer:(fn,ms)=>{tick={fn,ms};return tick},clearTimer:()=>{}})
  await m.ask(input)
  assert.equal(tick.ms,120000)
  now=150999; await tick.fn(); assert.equal(delivered,undefined)
  now=151000; await tick.fn(); assert.equal(delivered.verdict,'delegated-progress')
})
test('已知发送失败记 delivery-failed 并只投递一次失败结论，不自动重试',async()=>{
  const f=fixture({ok:false,exitCode:2,messageId:'',code:'QUESTION_EXIT_NONZERO',reason:'发送进程 exit=2 不是 0'})
  const rec=await f.manager.ask(input)
  assert.equal(rec.state,'delivery-failed'); assert.equal(f.timers.length,0)
  assert.equal(f.deliveries.length,1)
  assert.equal(f.deliveries[0].verdict,'delivery-failed'); assert.equal(f.deliveries[0].delivery,'failed')
  assert.equal(f.deliveries[0].allowed,false)
  assert.equal(f.manager.consumeTimeout(f.deliveries[0]),true)
  assert.equal(f.manager.consumeTimeout(f.deliveries[0]),false)
  await f.manager.ask(input); assert.equal(f.sends.length,1)
})
test('exit0 缺 message_id 是送达未确认：投递一次 delivery-unknown、不计时、不重试',async()=>{
  const f=fixture({ok:false,exitCode:0,messageId:'',code:'QUESTION_RECEIPT_INVALID',reason:'内层 data.message_id 缺失'})
  const rec=await f.manager.ask(input)
  assert.equal(rec.state,'unknown'); assert.equal(f.timers.length,0)
  assert.equal(f.deliveries.length,1)
  assert.equal(f.deliveries[0].verdict,'delivery-unknown'); assert.equal(f.deliveries[0].delivery,'unknown')
  assert.equal(f.deliveries[0].allowed,false)
  assert.equal(f.manager.consumeTimeout(f.deliveries[0]),true)
  await f.manager.ask(input); assert.equal(f.sends.length,1)
})
test('超时事件落盘失败记 persist-failed：不投递伪造的正常超时',async()=>{
  let now=0, tick, deliveries=0
  const m=createAskLifecycle({now:()=>now,isCurrent:()=>true,persist:async e=>{if(e.type==='ask-timeout') throw Error('disk')},send:async()=>({ok:true,exitCode:0,messageId:'om'}),deliver:async()=>{deliveries++},setTimer:(fn,ms)=>{tick={fn,ms};return tick},clearTimer:()=>{}})
  await m.ask(input); now=120000; await tick.fn()
  assert.equal(deliveries,0)
  await tick.fn(); assert.equal(deliveries,0)
})
test('失效留 ask-voided（带 reason，兼容旧 ask-cancel 字段），不投递旧结论',async()=>{
  const f=fixture(); await f.manager.ask(input)
  f.invalidate(); f.manager.invalidate('goal-changed')
  await new Promise(resolve=>setImmediate(resolve))
  const voided=f.events.find(e=>e.type==='ask-voided')
  assert.ok(voided); assert.equal(voided.reason,'goal-changed'); assert.equal(voided.legacyType,'ask-cancel')
  f.setNow(120000); await f.timers[0].fn(); assert.equal(f.deliveries.length,0)
})
test('consumeTimeout 核 source.goalEpoch：旧 epoch/旧 source 不消费新 record，新 epoch 只消费一次',async()=>{
  const f=fixture()
  await f.manager.ask(input)                       // record @epoch0
  f.manager.humanInput({kind:'user'})               // epoch=1；旧 record handled
  f.setNow(600000)                                  // 过 10 分钟去重窗口
  await f.manager.ask(input)                        // 同 askId 新 record @epoch1
  f.setNow(720000); await f.timers.at(-1).fn()      // deadline=600000+120000
  const current=f.deliveries.at(-1)
  assert.equal(current.goalEpoch,1)
  // 同 askId/instanceId/goalId/revision，但旧 epoch（或旧 source 没有 epoch）不得消费新 record。
  assert.equal(f.manager.consumeTimeout({...current,goalEpoch:0}),false)
  assert.equal(f.manager.consumeTimeout({...current,goalEpoch:undefined}),false)
  // 新 epoch 只消费一次。
  assert.equal(f.manager.consumeTimeout(current),true)
  assert.equal(f.manager.consumeTimeout(current),false)
})
test('QUESTION_SPAWN_ERROR 无论 reason 都不猜：pre/post-spawn 一律 unknown/delivery-unknown',async()=>{
  // 同码覆盖：pre-spawn 抛错、spawn 返回不可用对象、post-spawn 采集异常、异步 child error；
  // child 可能已发送，不能按 reason 文本拆成「已知失败」。
  for (const reason of ['spawn 抛错：boom', 'spawn 返回对象不可用', '无法采集发送进程输出', '发送进程 error：boom']) {
    const f=fixture({ok:false,exitCode:null,messageId:'',code:'QUESTION_SPAWN_ERROR',reason})
    const rec=await f.manager.ask(input)
    assert.equal(rec.state,'unknown',reason)
    assert.equal(f.timers.length,0,reason)
    assert.equal(f.deliveries.length,1,reason)
    assert.equal(f.deliveries[0].verdict,'delivery-unknown',reason)
    assert.equal(f.deliveries[0].delivery,'unknown',reason)
    assert.equal(f.deliveries[0].allowed,false,reason)
    assert.equal(f.manager.consumeTimeout(f.deliveries[0]),true,reason)
    await f.manager.ask(input); assert.equal(f.sends.length,1,reason)
  }
})
test('0 spawn 的 TEXT_TOO_LONG / ABORTED 仍是已知失败；NONZERO 已有用例保持',async()=>{
  for (const code of ['QUESTION_TEXT_TOO_LONG', 'QUESTION_ABORTED']) {
    const f=fixture({ok:false,exitCode:null,messageId:'',code,reason:code})
    const rec=await f.manager.ask(input)
    assert.equal(rec.state,'delivery-failed',code)
    assert.equal(f.deliveries[0].verdict,'delivery-failed',code)
    assert.equal(f.deliveries[0].delivery,'failed',code)
    assert.equal(f.deliveries[0].allowed,false,code)
  }
})
// ── r345 H13：可注入 receipt transport（同 ask/instance/epoch、本地时间/seq、只延不缩、迟到 audit） ──
function receiptFixture({onPersist,onTimeoutPersist}={}) {
  let now=0, captured=null, release=null, valid=true, timeoutHook=null
  const gate=new Promise(resolve=>{release=resolve})
  const timers=[], events=[], deliveries=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>valid,
    send:async (input,onReceipt)=>{captured=onReceipt; return {ok:true,exitCode:0,messageId:'om_1'}},
    persist:async event=>{
      events.push(event)
      if(event.type==='ask-timeout'){ if(timeoutHook) timeoutHook(); await gate }
      await onPersist?.(event)
    },
    deliver:async record=>deliveries.push(record),
    setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  return {m,timers,events,deliveries,setNow:n=>now=n,release,captured:()=>captured,setTimeoutHook:fn=>{timeoutHook=fn},invalidate:()=>{valid=false}}
}
test('超时结算 await 期间迟到成功：只延不缩、不提前投递、新 deadline 只 1 条 notice',async()=>{
  const f=receiptFixture()
  await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  f.setNow(120000)
  f.setTimeoutHook(()=>f.captured()({ok:true,exitCode:0,messageId:'om_late',seq:1}))
  const settling=f.timers.at(-1).fn()
  const during=f.m.pending()[0]
  assert.equal(during.state,'settling'); assert.equal(during.delivery,'delivered')
  await new Promise(resolve=>setImmediate(resolve)) // 让 ask-timeout 落盘 await 内的 hook 先跑
  const after=f.m.pending()[0]
  assert.equal(after.deadline,240000); assert.equal(after.remainingMs,120000)
  f.release(); await settling
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,0)
  assert.ok(f.events.some(event=>event.type==='ask-timeout-deferred'))
  assert.equal(f.events.filter(event=>event.type==='ask-timeout').length,1)
  f.setNow(240000)
  await f.timers.at(-1).fn()
  assert.equal(f.deliveries.length,1)
  assert.equal(f.deliveries[0].verdict,'delegated-progress')
  assert.equal(f.deliveries[0].deadline,240000)
})
test('pending 重复成功只延不缩；旧 seq/错 ask/instance/epoch 均无影响',async()=>{
  let now=0, captured=null
  const timers=[], deliveries=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>true,
    send:async (input,onReceipt)=>{captured=onReceipt; return {ok:true,exitCode:0,messageId:'om_1'}},
    persist:async()=>{}, deliver:async record=>deliveries.push(record),
    setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  await m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  assert.equal(m.pending()[0].deadline,120000)
  now=10000; captured({ok:true,exitCode:0,messageId:'om_2',seq:1})
  assert.equal(m.pending()[0].deadline,130000)
  now=5000; captured({ok:true,exitCode:0,messageId:'om_3',seq:2})
  assert.equal(m.pending()[0].deadline,130000)      // 5000+120000 < 130000：不缩
  assert.equal(m.pending()[0].remainingMs,125000)
  captured({ok:true,exitCode:0,messageId:'om_4',seq:2})          // 重复 seq
  captured({ok:true,exitCode:0,messageId:'om_5',seq:1})          // 旧 seq
  captured({ok:true,exitCode:0,messageId:'om_6',askId:'wrong',seq:3})
  captured({ok:true,exitCode:0,messageId:'om_7',instanceId:'wrong',seq:4})
  captured({ok:true,exitCode:0,messageId:'om_8',goalEpoch:1,seq:5})
  assert.equal(m.pending()[0].deadline,130000)
  now=20000; captured({ok:true,exitCode:0,messageId:'om_9',seq:6})
  assert.equal(m.pending()[0].deadline,140000)
  assert.equal(deliveries.length,0)
})
test('真正终态后的迟到成功只 audit（ask-receipt-late），不改结论/不复活',async()=>{
  const f=receiptFixture()
  await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  f.setNow(120000)
  const settling=f.timers.at(-1).fn()
  f.release(); await settling
  assert.equal(f.deliveries.length,1)
  assert.equal(f.deliveries[0].committed,true)
  f.captured()({ok:true,exitCode:0,messageId:'om_late',seq:1})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,1)
  assert.equal(f.m.pending().length,0)
  const late=f.events.find(event=>event.type==='ask-receipt-late')
  assert.ok(late); assert.equal(late.receipt.ok,true); assert.equal(late.receipt.messageId,'om_late')
  assert.equal(f.events.filter(event=>event.type==='ask-timeout').length,1)
})
test('结算 await 期间真人输入/goal 失效仍优先抑制投递（不复活）',async()=>{
  for (const mode of ['human','goal']) {
    const f=receiptFixture()
    await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
    f.setNow(120000)
    const settling=f.timers.at(-1).fn()
    if(mode==='human') f.m.humanInput({kind:'user'})
    else { f.invalidate(); f.m.invalidate('goal-changed') }
    f.release(); await settling
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(f.deliveries.length,0,mode)
    assert.equal(f.events.some(event=>event.type==='ask-voided'),mode==='goal',mode)
    assert.equal(f.m.pending().length,0,mode)
  }
})
test('期间新 receipt 落盘失败不得被旧成功覆盖：persist-failed、不通知',async()=>{
  const f=receiptFixture({onPersist:async event=>{if(event.type==='ask-receipt') throw Error('disk')}})
  await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  f.setNow(120000)
  f.setTimeoutHook(()=>f.captured()({ok:true,exitCode:0,messageId:'om_late',seq:1}))
  const settling=f.timers.at(-1).fn()
  await new Promise(resolve=>setImmediate(resolve))
  f.release(); await settling
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,0)
  assert.ok(f.events.some(event=>event.type==='ask-timeout-deferred'))
  f.setNow(240000); await f.timers.at(-1).fn()
  assert.equal(f.deliveries.length,0)
  assert.equal(f.m.pending().length,0)
})
test('超时事件期间新失败：deferred 重排、不复用旧版本，最终只 1 条 notice',async()=>{
  const f=receiptFixture()
  await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  f.setNow(120000)
  f.setTimeoutHook(()=>f.captured()({ok:false,exitCode:2,messageId:'',code:'QUESTION_EXIT_NONZERO',seq:1}))
  const settling=f.timers.at(-1).fn()
  await new Promise(resolve=>setImmediate(resolve))
  f.release(); await settling
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,0)
  assert.ok(f.events.some(event=>event.type==='ask-timeout-deferred'))
  f.setNow(120001)
  await f.timers.at(-1).fn()
  assert.equal(f.deliveries.length,1)
  assert.equal(f.deliveries[0].verdict,'delegated-progress')
})
test('同 askId 重建后旧 notice 被 recordGeneration 拒；新 notice 通过；缺戳保守拒',async()=>{
  const f=fixture()
  await f.manager.ask(input)
  f.setNow(120000); await f.timers.at(-1).fn()
  const notice1=f.deliveries[0]
  f.setNow(720001); await f.manager.ask(input)   // 过 10 分钟去重窗口，同 askId 重建（epoch 未变）
  f.setNow(840001); await f.timers.at(-1).fn()
  const notice2=f.deliveries.at(-1)
  assert.notEqual(notice1.recordGeneration,notice2.recordGeneration)
  assert.equal(f.manager.consumeTimeout(notice1),false)
  assert.equal(f.manager.consumeTimeout({...notice2,recordGeneration:undefined}),false)
  assert.equal(f.manager.consumeTimeout(notice2),true)
  assert.equal(f.manager.consumeTimeout(notice2),false)
})
test('receipt 延窗与 timeout 落盘失败同时发生：先 deferred，下一轮 persist-failed，不投递正常超时',async()=>{
  const f=receiptFixture({onPersist:async event=>{if(event.type==='ask-timeout') throw Error('disk')}})
  await f.m.ask({goalId:'g',revision:1,q:'q',options:['a=1']})
  f.setNow(120000)
  f.setTimeoutHook(()=>f.captured()({ok:true,exitCode:0,messageId:'om_late',seq:1}))
  const settling=f.timers.at(-1).fn()
  await new Promise(resolve=>setImmediate(resolve))
  f.release(); await settling
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,0)
  assert.ok(f.events.some(event=>event.type==='ask-timeout-deferred'))
  f.setNow(240000); await f.timers.at(-1).fn()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,0)
  assert.equal(f.m.pending().length,0)
})
test('首个严格成功按收到时刻起算：ask-send 慢落盘不把 deadline 推后',async()=>{
  let now=1000
  const timers=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>true,
    send:async()=>({ok:true,exitCode:0,messageId:'om'}),
    persist:async event=>{if(event.type==='ask-send') now=31000},
    deliver:async()=>{}, setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  const rec=await m.ask(input)
  assert.equal(rec.deadline,121000)
  assert.equal(m.pending()[0].remainingMs,90000)
})
test('确认时刻 0 是合法时间戳：慢落盘仍 120000；多个 updates 只延不缩',async()=>{
  let now=0, captured=null
  const timers=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>true,
    send:async (input,onReceipt)=>{captured=onReceipt; return {ok:true,exitCode:0,messageId:'om'}},
    persist:async event=>{if(event.type==='ask-send') now=30000},
    deliver:async()=>{}, setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  const rec=await m.ask(input)
  assert.equal(rec.deadline,120000)
  assert.equal(m.pending()[0].remainingMs,90000)
  now=0; captured({ok:true,exitCode:0,messageId:'om_1',seq:1})
  assert.equal(m.pending()[0].deadline,120000)
  now=5000; captured({ok:true,exitCode:0,messageId:'om_2',seq:2})
  assert.equal(m.pending()[0].deadline,125000)
  now=1000; captured({ok:true,exitCode:0,messageId:'om_3',seq:3})
  assert.equal(m.pending()[0].deadline,125000)
  assert.equal(m.pending()[0].remainingMs,124000)
})
test('first unknown 已收到后，ask-send 落盘期间 success 只 audit：不复活、不延窗、只 1 条 notice',async()=>{
  let now=0, captured=null
  const timers=[], events=[], deliveries=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>true,
    send:async (input,onReceipt)=>{captured=onReceipt; return {ok:false,exitCode:0,messageId:'',code:'QUESTION_RECEIPT_INVALID'}},
    persist:async event=>{events.push(event); if(event.type==='ask-send'){ now=5000; captured({ok:true,exitCode:0,messageId:'om_late',seq:1}) }},
    deliver:async record=>deliveries.push(record),
    setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  const rec=await m.ask(input)
  assert.equal(rec.state,'unknown')
  assert.equal(rec.deadline,undefined)
  assert.equal(deliveries.length,1)
  assert.equal(deliveries[0].verdict,'delivery-unknown')
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(events.some(event=>event.type==='ask-receipt-late'))
  assert.equal(events.some(event=>event.type==='ask-receipt'),false)
})
test('首个结果 resolve 前的 success 可等待；不因 resolve 后 callback 复活',async()=>{
  let now=0
  const timers=[], deliveries=[]
  const m=createAskLifecycle({
    now:()=>now, isCurrent:()=>true,
    send:async (input,onReceipt)=>{onReceipt({ok:true,exitCode:0,messageId:'om_pre',seq:1}); return {ok:false,exitCode:0,messageId:'',code:'QUESTION_RECEIPT_INVALID'}},
    persist:async()=>{}, deliver:async record=>deliveries.push(record),
    setTimer:(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer}, clearTimer:()=>{},
  })
  const rec=await m.ask(input)
  assert.equal(rec.state,'waiting')
  assert.equal(rec.deadline,120000)
  assert.equal(deliveries.length,0)
})
// ── r404 H12：有效 q 的不可解析选项分类 ──────────────────────────────────────────────
test('unparsed 选项确认送达超时后判 unparsed-conservative：数/分类贯通 record/view/事件/notice',async()=>{
  const f=fixture()
  const options=[null,'yes=运行，最高费用100元']
  const rec=await f.manager.ask({...input,options,unparsedOptions:999})   // 自报 999 不作数
  assert.equal(rec.unparsedOptions,1)
  assert.deepEqual(rec.options,options)
  assert.deepEqual(f.sends[0].options,options)             // 原始有序选项照发，不归一化、不丢 detail
  assert.equal(f.events.find(e=>e.type==='ask-created').unparsedOptions,1)
  assert.equal(f.manager.pending()[0].unparsedOptions,1)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries.length,1)
  const notice=f.deliveries[0]
  assert.equal(notice.verdict,'unparsed-conservative')
  assert.deepEqual(notice.outcome,{allowed:false,continueWork:true,selectedOption:null})
  assert.equal(notice.allowed,false); assert.equal(notice.continueWork,true); assert.equal(notice.selectedOption,null)
  assert.equal(notice.unparsedOptions,1)
  assert.equal(f.events.find(e=>e.type==='ask-timeout').verdict,'unparsed-conservative')
  assert.equal(f.manager.consumeTimeout(notice),true)
})
test('直接 lifecycle 入口按实际 options 复算：漏传/0 仍分类，自报 999 不改变无异常项',async()=>{
  for(const extra of [{},{unparsedOptions:0},{unparsedOptions:999}]){
    const f=fixture()
    await f.manager.ask({...input,options:[null,'no=否'],...extra})
    f.setNow(120000); await f.timers[0].fn()
    assert.equal(f.deliveries[0].verdict,'unparsed-conservative')
    assert.equal(f.deliveries[0].unparsedOptions,1)          // 只按实际 raw options 计
  }
  const f=fixture()
  const rec=await f.manager.ask({...input,options:['a=1','b=2'],unparsedOptions:999})
  assert.equal('unparsedOptions' in rec,false)               // 全可读 ⇒ 不造异常
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'delegated-progress')
  assert.equal('unparsedOptions' in f.deliveries[0],false)
})
test('submit 优先于 unparsed：仍 submit-denied，allowed 恒 false',async()=>{
  const f=fixture()
  const rec=await f.manager.ask({...input,options:[null],submit:true,unparsedOptions:999})
  assert.equal(rec.submit,true); assert.equal(rec.unparsedOptions,1)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'submit-denied')
  assert.equal(f.deliveries[0].allowed,false)
})
test('restart/requiresHuman 元数据不新增授权或拒绝类别：漏传 unparsed 数仍按 unparsed-conservative',async()=>{
  const f=fixture()
  await f.manager.ask({...input,options:[null],restart:true,requiresHuman:true})
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'unparsed-conservative')
  assert.equal(f.deliveries[0].allowed,false)
})
test('同题重复登记保持同 askId/只发一次/不重置 120 秒窗口，分类不中途弱化',async()=>{
  const f=fixture()
  const ask={...input,options:[null,'no=否']}
  const first=await f.manager.ask(ask)
  f.setNow(30000)
  const second=await f.manager.ask({...ask,unparsedOptions:0})   // 后到调用方声称 0 也不改写旧记录
  assert.equal(first.askId,second.askId)
  assert.equal(f.sends.length,1)
  assert.equal(f.timers.length,1)                          // 没有新 timer，窗口不重置
  assert.equal(f.manager.pending()[0].remainingMs,90000)   // 仍按首次确认送达的 120 秒
  assert.equal(second.unparsedOptions,1)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'unparsed-conservative')
})
test('persist-failed 覆盖仍在：unparsed 记录写盘失败对外仍是 persist-failed',async()=>{
  const m=createAskLifecycle({send:async()=>{},persist:async()=>{throw Error('disk')},deliver:async()=>{},isCurrent:()=>true})
  const failed=await m.ask({...input,options:[null]})
  assert.equal(failed.state,'persist-failed')
  assert.equal(failed.verdict,'persist-failed')
  assert.equal(failed.allowed,false)
  assert.equal(failed.unparsedOptions,1)                   // 实际数仍保留，但分类被写盘失败覆盖
})
test('普通有效选项不引入 unparsedOptions 字段（旧 view/事件/notice 形状不变）',async()=>{
  const f=fixture()
  const rec=await f.manager.ask(input)
  assert.equal('unparsedOptions' in rec,false)
  assert.equal('unparsedOptions' in f.events.find(e=>e.type==='ask-created'),false)
  f.setNow(120000); await f.timers[0].fn()
  assert.equal(f.deliveries[0].verdict,'delegated-progress')
  assert.equal('unparsedOptions' in f.deliveries[0],false)
  assert.equal('unparsedOptions' in f.events.find(e=>e.type==='ask-timeout'),false)
})

test('回执明确截断：完整120秒后独立分类，保留标记与原因、不批准、不重发',async()=>{
  const f=fixture({ok:true,exitCode:0,messageId:'om_1',payloadTruncated:true})
  const first=await f.manager.ask(input)
  assert.equal(first.payloadTruncated,true)
  assert.equal(f.manager.pending()[0].payloadTruncated,true)
  f.setNow(119999); await f.timers[0].fn(); assert.equal(f.deliveries.length,0)
  f.setNow(120000); await f.timers.at(-1).fn()
  const notice=f.deliveries[0]
  assert.equal(notice.verdict,'payload-truncated'); assert.equal(notice.payloadTruncated,true)
  assert.match(notice.deliveryReason,/截断.*主 agent/)
  assert.deepEqual(notice.outcome,{allowed:false,continueWork:true,selectedOption:null})
  assert.equal(f.events.find(e=>e.type==='ask-timeout').payloadTruncated,true)
  await f.manager.ask(input); assert.equal(f.sends.length,1); assert.equal(f.deliveries.length,1)
})
test('截断但未确认送达：立即保守分类、不计时不补发；submit和不可解析选项仍优先',async()=>{
  for(const [extra,expected] of [[{},'payload-truncated'],[{submit:true},'submit-denied'],[{options:[null]},'unparsed-conservative']]) {
    const f=fixture({ok:false,exitCode:0,messageId:'',payloadTruncated:true})
    await f.manager.ask({...input,...extra})
    assert.equal(f.deliveries[0].verdict,expected)
    assert.equal(f.deliveries[0].payloadTruncated,true)
    assert.equal(f.deliveries[0].allowed,false)
    assert.equal(f.timers.length,0); assert.equal(f.sends.length,1)
  }
})
test('回执false或未带截断标记保持原行为，不信调用方自报截断',async()=>{
  for(const receipt of [{ok:true,exitCode:0,messageId:'om_1'},{ok:true,exitCode:0,messageId:'om_1',payloadTruncated:false}]){
    const f=fixture(receipt);await f.manager.ask({...input,payloadTruncated:true})
    f.setNow(120000);await f.timers[0].fn()
    assert.equal(f.deliveries[0].verdict,'delegated-progress')
    assert.equal('payloadTruncated' in f.deliveries[0],false)
    assert.equal('payloadTruncated' in f.events.find(e=>e.type==='ask-timeout'),false)
  }
})
test('pending回执截断标记不可被后续false清除，保留原始审计与完整窗口',async()=>{
  const f=receiptFixture();await f.m.ask(input)
  f.setNow(500)
  f.captured()({ok:true,exitCode:0,messageId:'om_2',seq:1,payloadTruncated:true})
  f.captured()({ok:true,exitCode:0,messageId:'om_3',seq:2,payloadTruncated:false})
  assert.equal(f.m.pending()[0].payloadTruncated,true)
  assert.equal(f.m.pending()[0].deadline,120500)
  f.release();f.setNow(120500);await f.timers.at(-1).fn()
  assert.equal(f.deliveries[0].verdict,'payload-truncated')
  assert.equal(f.events.find(e=>e.type==='ask-receipt').receipt.payloadTruncated,true)
})
test('终态后的截断回执只审计，不改变已投递结论或再发通知',async()=>{
  const f=receiptFixture();await f.m.ask(input);f.release();f.setNow(120000);await f.timers.at(-1).fn()
  f.captured()({ok:true,exitCode:0,messageId:'om_late',seq:1,payloadTruncated:true})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.deliveries.length,1);assert.equal(f.deliveries[0].verdict,'delegated-progress')
  assert.equal('payloadTruncated' in await f.m.ask(input),false)
  assert.equal(f.events.find(e=>e.type==='ask-receipt-late').receipt.payloadTruncated,true)
})
test('截断发送回执落盘失败：保留事实但persist-failed覆盖，不投递',async()=>{
  let delivered=0
  const m=createAskLifecycle({
    send:async()=>({ok:true,exitCode:0,messageId:'om_1',payloadTruncated:true}),
    persist:async event=>{if(event.type==='ask-send') throw Error('synthetic-disk')},
    deliver:async()=>{delivered++},isCurrent:()=>true,
  })
  const result=await m.ask(input)
  assert.equal(result.payloadTruncated,true)
  assert.equal(result.verdict,'persist-failed')
  assert.deepEqual(result.outcome,{allowed:false,continueWork:true,selectedOption:null})
  assert.equal(delivered,0);assert.equal(m.pending().length,0)
})
