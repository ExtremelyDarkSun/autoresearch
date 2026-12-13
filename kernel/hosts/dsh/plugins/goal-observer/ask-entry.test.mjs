// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-12（r324 ask-contract）：补「实际 apply 的 system schema / parse→pending 分类 / 120 秒结论只消费一次」。
// PURPOSE: 实际apply→模型输出→严格回执发送器→提问事件的离线接线验证。
// ORIGIN: 现有test-sim-host夹具；不调用真实模型或通知。
// CUMULATIVE-DELTA: 首版，三类回执与默认关闭/纯观察。
import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {apply,__setObserverSpawn,__setObserverClock,__setObserverTimers} from './index.mjs'
import {createSimHost,SIM_NOW} from './test-sim-host.mjs'
for(const mode of ['confirmed','unknown','disabled','observeOnly']) test(`实际入口提问接线：${mode}`,async()=>{
  const host=createSimHost(), agent=host.createAgent(), calls=[]
  const q='是否运行？最高费用100元', options=['no=否','yes=是，最高费用100元']
  __setObserverSpawn((exe,argv,opts)=>{
    calls.push({exe,argv,opts}); const child=new EventEmitter()
    child.stdout=new EventEmitter(); child.stderr=new EventEmitter(); child.unref=()=>{}
    queueMicrotask(()=>{
      const inner={ok:true,data:mode==='confirmed'?{message_id:'om_test'}:{}}
      child.stdout.emit('data',JSON.stringify({mode:'commit',sent:true,returncode:0,stdout:JSON.stringify(inner)}))
      child.emit('close',0)
    })
    return child
  })
  try {
    apply(host.ctx,{enabled:true,mode:'stateless',observeOnly:mode==='observeOnly',notification:{enabled:mode!=='disabled',command:[process.execPath,'fake-sender']}})
    host.installDriver()
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'继续本地核验',ask:[{q,options}]})})
    const decision=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:2})],signal:new AbortController().signal})
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    assert.equal(decision.kind,'enter'); assert.equal(host.goal().phase,'active')
    const events=agent.session.events.filter(e=>e.type==='goal-observer/ask-event')
    if(mode==='disabled'||mode==='observeOnly') {assert.equal(calls.length,0); assert.equal(events.length,0)}
    else {
      assert.equal(calls.length,1); assert.equal(calls[0].argv.at(-1),[q,...options].join('\n'))
      const sent=events.find(e=>e.data.type==='ask-send'); assert.ok(sent)
      assert.equal(sent.data.receipt.ok,mode==='confirmed')
      assert.equal(sent.data.receipt.messageId,mode==='confirmed'?'om_test':'')
      assert.equal(events.some(e=>e.data.type==='ask-timeout'),false)
      if(mode==='confirmed') {
        host.setGoal({roundsStarted:2})
        host.llm.push({text:JSON.stringify({action:'continue',instruction:'核对本地结果'})})
        const round=host.goalRoundMessage({round:3})
        const user={id:'human',role:'user',source:{kind:'user'},content:[{type:'text',text:'继续'}]}
        const stale={id:'stale',role:'user',source:{kind:'goal-observer-ask-timeout',askId:'old',instanceId:'old'},content:[]}
        const next=await host.dispatchPreStep({agent,messages:[round,user,stale],signal:new AbortController().signal})
        assert.ok(next.messages.includes(round)); assert.ok(next.messages.includes(user)); assert.equal(next.messages.includes(stale),false)
        const request=host.llm.calls.at(-1)
        const input=JSON.parse(request.userText)
        assert.equal(input.pendingAsks[0].q,q); assert.deepEqual(input.pendingAsks[0].options,options)
      }
    }
  } finally {host.dispose(); __setObserverSpawn(null)}
})
// ── r324 ask-contract：真实 apply 的 system schema / parse→pending 分类 / 120 秒结论只消费一次 ──
test('实际 apply：system 暴露 ask schema；submit/restart 进 pending；120 秒后各自 verdict 且只投递一次',async()=>{
  const host=createSimHost(), agent=host.createAgent(), spawns=[]
  let now=SIM_NOW
  const timers=[]
  __setObserverClock(()=>now)
  __setObserverTimers({setTimer:(fn,ms)=>{timers.push({fn,ms});return timers.length-1},clearTimer:()=>{}})
  __setObserverSpawn((exe,argv,opts)=>{
    spawns.push({exe,argv,opts}); const child=new EventEmitter()
    child.stdout=new EventEmitter(); child.stderr=new EventEmitter(); child.unref=()=>{}
    queueMicrotask(()=>{
      child.stdout.emit('data',JSON.stringify({mode:'commit',sent:true,returncode:0,stdout:JSON.stringify({ok:true,data:{message_id:`om_${spawns.length}`}})}))
      child.emit('close',0)
    })
    return child
  })
  try {
    apply(host.ctx,{enabled:true,mode:'stateless',notification:{enabled:true,command:[process.execPath,'fake-sender']}})
    host.installDriver()
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'登记两类提问',ask:[
      {q:'是否线上提交？',options:['yes=提交','no=不提交'],submit:true},
      {q:'是否重启服务？',options:['yes=重启','no=不重启'],restart:true,requiresHuman:true},
    ]})})
    const first=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:2})],signal:new AbortController().signal})
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    assert.equal(first.kind,'enter'); assert.equal(host.goal().phase,'active')
    const system=host.llm.calls[0].system
    assert.match(system,/"ask"/); assert.match(system,/"options"/)
    assert.match(system,/submit/); assert.match(system,/requiresHuman/)
    assert.doesNotMatch(system,/飞书|feishu|lark/i)
    assert.equal(spawns.length,2); assert.equal(timers.length,2); assert.equal(timers[0].ms,120000)
    const events=agent.session.events.filter(e=>e.type==='goal-observer/ask-event')
    const created=events.filter(e=>e.data.type==='ask-created')
    assert.equal(created.length,2)
    const submitCreated=created.find(e=>e.data.submit===true)
    const restartCreated=created.find(e=>e.data.restart===true)
    assert.ok(submitCreated&&restartCreated)
    assert.deepEqual(submitCreated.data.options,['yes=提交','no=不提交'])
    assert.equal(submitCreated.data.requiresHuman,false); assert.equal(restartCreated.data.requiresHuman,true)
    // 下一轮读 pendingAsks 投影：分类元数据 + delivery/window/remaining 都在。
    host.setGoal({roundsStarted:2})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'先看 pendingAsks'})})
    await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:3}),{id:'human-1',role:'user',source:{kind:'user'},content:[{type:'text',text:'继续'}]}],signal:new AbortController().signal})
    const input=JSON.parse(host.llm.calls.at(-1).userText)
    assert.equal(input.pendingAsks.length,2)
    const pendingSubmit=input.pendingAsks.find(p=>p.submit===true)
    const pendingRestart=input.pendingAsks.find(p=>p.restart===true)
    assert.ok(pendingSubmit&&pendingRestart)
    assert.equal(pendingSubmit.delivery,'delivered'); assert.equal(pendingSubmit.remainingMs,120000)
    assert.ok(pendingSubmit.windowEndsAt); assert.equal(pendingSubmit.goalEpoch,0)
    assert.equal(typeof pendingSubmit.instanceId,'string')
    // 120 秒后两条各自结算：submit 优先分类，restart 只是元数据；都 allowed=false 且只各投递一次。
    now+=120000
    await timers[0].fn(); await timers[1].fn()
    const notices=agent.session.events.filter(e=>e.type==='user/message'&&e.data?.source?.kind==='goal-observer-ask-timeout')
    assert.equal(notices.length,2)
    const submitNotice=notices.find(n=>n.data.source.verdict==='submit-denied')
    const restartNotice=notices.find(n=>n.data.source.verdict==='delegated-progress')
    assert.ok(submitNotice&&restartNotice)
    for(const notice of notices){
      assert.equal(notice.data.source.allowed,false)
      assert.equal(notice.data.source.continueWork,true)
      assert.equal(notice.data.source.selectedOption,null)
      assert.equal(notice.data.source.delivery,'delivered')
      assert.ok(notice.data.source.deliveryMessageId)
      assert.equal(typeof notice.data.source.goalEpoch,'number')
    }
    assert.match(submitNotice.data.content[0].text,/线上提交/)
    assert.match(submitNotice.data.content[0].text,/没有任何选项获得批准/)
    // pre-step 过滤：同一结论只消费一次，第二次同一批消息被移除。
    const asMessage=event=>({role:'user',source:event.data.source,content:event.data.content})
    const n1=asMessage(submitNotice), n2=asMessage(restartNotice)
    host.setGoal({roundsStarted:3})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'消费一次'})})
    const accepted=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:4}),n1,n2],signal:new AbortController().signal})
    assert.ok(accepted.messages.includes(n1)); assert.ok(accepted.messages.includes(n2))
    host.setGoal({roundsStarted:4})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'不应再被消费'})})
    const filtered=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:5}),n1,n2],signal:new AbortController().signal})
    assert.equal(filtered.messages.includes(n1),false)
    assert.equal(filtered.messages.includes(n2),false)
  } finally {host.dispose(); __setObserverSpawn(null); __setObserverTimers(null); __setObserverClock(null)}
})
// ── r345 H13：真实 index 接线 —— notifier 迟到 close 严格成功经 callback 落 ask-receipt-late 审计 ──
test('实际 apply：迟到 close 严格成功经真实 callback 落 ask-receipt-late 审计，不改结论',async()=>{
  const host=createSimHost(), agent=host.createAgent(), spawns=[]
  __setObserverSpawn(()=>{
    const child=new EventEmitter()
    child.stdout=new EventEmitter(); child.stderr=new EventEmitter(); child.unref=()=>{}
    spawns.push(child); return child
  })
  try {
    apply(host.ctx,{enabled:true,mode:'stateless',notification:{enabled:true,command:[process.execPath,'fake-sender']}})
    host.installDriver()
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'登记提问',ask:[{q:'q1',options:['a=1']}]})})
    await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:2})],signal:new AbortController().signal})
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    assert.equal(spawns.length,1)
    // 首个 close 非 0：首个 Promise 明确失败 → lifecycle 终态 delivery-failed + 一次 notice。
    spawns[0].emit('close',1)
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    const firstNotices=agent.session.events.filter(e=>e.type==='user/message'&&e.data?.source?.kind==='goal-observer-ask-timeout')
    assert.equal(firstNotices.length,1)
    // 迟到 close(0)+严格成功：notifier onReceipt → index send callback → lifecycle audit-only。
    spawns[0].stdout.emit('data',JSON.stringify({mode:'commit',sent:true,returncode:0,stdout:JSON.stringify({ok:true,data:{message_id:'om_late'}})}))
    spawns[0].emit('close',0)
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    const events=agent.session.events.filter(e=>e.type==='goal-observer/ask-event')
    const late=events.find(e=>e.data.type==='ask-receipt-late')
    assert.ok(late); assert.equal(late.data.receipt.ok,true); assert.equal(late.data.receipt.messageId,'om_late')
    const notices=agent.session.events.filter(e=>e.type==='user/message'&&e.data?.source?.kind==='goal-observer-ask-timeout')
    assert.equal(notices.length,1)
    assert.equal(events.some(e=>e.data.type==='ask-timeout'),false)
  } finally {host.dispose(); __setObserverSpawn(null)}
})
// ── r404 H12：真实入口的不可解析选项分类（发送原文 / pending 实值 / 最终 notice） ──
test('实际 apply：不可解析选项照原样发送，120 秒后 unparsed-conservative，source lossless 且真人消息原样',async()=>{
  const host=createSimHost(), agent=host.createAgent(), spawns=[]
  let now=SIM_NOW
  const timers=[]
  __setObserverClock(()=>now)
  __setObserverTimers({setTimer:(fn,ms)=>{timers.push({fn,ms});return timers.length-1},clearTimer:()=>{}})
  __setObserverSpawn((exe,argv,opts)=>{
    spawns.push({exe,argv,opts}); const child=new EventEmitter()
    child.stdout=new EventEmitter(); child.stderr=new EventEmitter(); child.unref=()=>{}
    queueMicrotask(()=>{
      child.stdout.emit('data',JSON.stringify({mode:'commit',sent:true,returncode:0,stdout:JSON.stringify({ok:true,data:{message_id:`om_${spawns.length}`}})}))
      child.emit('close',0)
    })
    return child
  })
  try {
    apply(host.ctx,{enabled:true,mode:'stateless',notification:{enabled:true,command:[process.execPath,'fake-sender']}})
    host.installDriver()
    const q='是否运行？最高费用100元', options=[null,'yes=运行，最高费用100元']
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'登记提问',ask:[{q,options}]})})
    await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:2})],signal:new AbortController().signal})
    for(let i=0;i<10;i++) await new Promise(resolve=>setImmediate(resolve))
    assert.equal(spawns.length,1)
    // 发送原文 = q + 每项原样字符串化（null 发送成 "null"，不等于丢选项）；不归一化、不截断。
    assert.equal(spawns[0].argv.at(-1),[q,'null','yes=运行，最高费用100元'].join('\n'))
    assert.equal(timers.length,1); assert.equal(timers[0].ms,120000)
    const created=agent.session.events.find(e=>e.data?.type==='ask-created')
    assert.equal(created.data.unparsedOptions,1)
    assert.deepEqual(created.data.options,options)
    // 下一轮 pendingAsks 给模型实际数：unparsedOptions=1 且 options 原样，不伪造 allowed。
    host.setGoal({roundsStarted:2})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'先看 pendingAsks'})})
    await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:3}),{id:'human-1',role:'user',source:{kind:'user'},content:[{type:'text',text:'继续'}]}],signal:new AbortController().signal})
    const input=JSON.parse(host.llm.calls.at(-1).userText)
    assert.equal(input.pendingAsks.length,1)
    assert.equal(input.pendingAsks[0].unparsedOptions,1)
    assert.deepEqual(input.pendingAsks[0].options,options)
    assert.equal(input.pendingAsks[0].allowed,undefined)
    // 120 秒后真实 lifecycle 结论：unparsed-conservative；source 是 lossless JSON。
    now+=120000
    await timers[0].fn()
    const notices=agent.session.events.filter(e=>e.type==='user/message'&&e.data?.source?.kind==='goal-observer-ask-timeout')
    assert.equal(notices.length,1)
    const source=notices[0].data.source
    assert.equal(source.verdict,'unparsed-conservative')
    assert.equal(source.unparsedOptions,1)
    assert.equal(source.allowed,false); assert.equal(source.continueWork,true); assert.equal(source.selectedOption,null)
    assert.equal('round' in source,false)
    assert.deepEqual(JSON.parse(JSON.stringify(source)),source)   // 不能含 undefined 键
    assert.deepEqual(JSON.parse(JSON.stringify(notices[0].data)),notices[0].data)
    const text=notices[0].data.content[0].text
    assert.match(text,/没有任何选项获得批准/)
    assert.match(text,/选项表达需修正/)
    assert.match(text,/继续其它已授权工作/)
    assert.match(text,/不补发原问题/)
    // 结论照旧只消费一次；真人消息原样保留；主轮 enter，goal 不暂停/不 block。
    const human={id:'human-2',role:'user',source:{kind:'user'},content:[{type:'text',text:'继续'}]}
    const noticeMsg={role:'user',source,content:notices[0].data.content}
    host.setGoal({roundsStarted:3})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'消费一次'})})
    const accepted=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:4}),noticeMsg,human],signal:new AbortController().signal})
    assert.equal(accepted.kind,'enter')
    assert.ok(accepted.messages.includes(noticeMsg)); assert.ok(accepted.messages.includes(human))
    host.setGoal({roundsStarted:4})
    host.llm.push({text:JSON.stringify({action:'continue',instruction:'不应再消费'})})
    const filtered=await host.dispatchPreStep({agent,messages:[host.goalRoundMessage({round:5}),noticeMsg,human],signal:new AbortController().signal})
    assert.equal(filtered.messages.includes(noticeMsg),false)
    assert.ok(filtered.messages.includes(human))
    assert.equal(host.goal().phase,'active'); assert.equal(host.goal().activation,'armed')
    assert.equal(host.goalCalls.pause.length,0); assert.equal(host.goalCalls.block.length,0)
  } finally {host.dispose(); __setObserverSpawn(null); __setObserverTimers(null); __setObserverClock(null)}
})
