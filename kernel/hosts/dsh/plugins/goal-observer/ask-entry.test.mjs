// GENERATED-BY: DSH agent, 2026-12-11
// PURPOSE: 实际apply→模型输出→严格回执发送器→提问事件的离线接线验证。
// ORIGIN: 现有test-sim-host夹具；不调用真实模型或通知。
// CUMULATIVE-DELTA: 首版，三类回执与默认关闭/纯观察。
import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {apply,__setObserverSpawn} from './index.mjs'
import {createSimHost} from './test-sim-host.mjs'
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
