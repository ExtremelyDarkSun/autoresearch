// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-11
// PURPOSE: 实际挂起persist验证失效窗口；检查公开快照不会改变内部问题与选项。
// ORIGIN: H8-H17及ask-lifecycle公开注入接口。
// CUMULATIVE-DELTA: 增加可控Promise屏障和引用隔离反例，不调用真实通道。
import test from 'node:test'
import assert from 'node:assert/strict'
import {createAskLifecycle} from './ask-lifecycle.mjs'
const input={goalId:'g',revision:1,q:'请选择',options:[{label:'继续既有任务',description:'不增加费用'}]}
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}}
for(const mode of ['user','pause','revision','dispose']) test(`persist未完成时${mode}使超时投递失效`,async()=>{
  const entered=deferred(), release=deferred(), deliveries=[], events=[]
  let now=0, valid=true, tick
  const manager=createAskLifecycle({now:()=>now,isCurrent:()=>valid,
    send:async()=>({ok:true,exitCode:0,messageId:'om'}),
    persist:async e=>{events.push(e);if(e.type==='ask-timeout'){entered.resolve();await release.promise}},
    deliver:async e=>deliveries.push(e),setTimer:fn=>{tick=fn},clearTimer:()=>{}})
  await manager.ask(input);now=120000
  const pending=tick();await entered.promise
  // 第二个回调必须在第一个仍await时就被抑制。
  await tick();assert.equal(events.filter(e=>e.type==='ask-timeout').length,1)
  if(mode==='user')manager.humanInput({kind:'user'})
  else if(mode==='dispose')manager.dispose()
  else {valid=false;manager.invalidate();valid=true}
  release.resolve();await pending
  assert.equal(deliveries.length,0)
})
test('返回记录和pending快照的嵌套选项不能改写内部问题',async()=>{
  const sends=[]
  const manager=createAskLifecycle({send:async r=>{sends.push(structuredClone(r));return {ok:true,exitCode:0,messageId:'om'}},
    persist:async()=>{},deliver:async()=>{},isCurrent:()=>true,setTimer:()=>0,clearTimer:()=>{}})
  const answer=await manager.ask(input)
  answer.options[0].description='擅自改成允许付费'
  const visible=manager.pending();visible[0].options[0].label='被改写'
  const duplicate=await manager.ask(input)
  assert.deepEqual(duplicate.options,input.options)
  assert.deepEqual(manager.pending()[0].options,input.options)
  assert.equal(sends.length,1)
})
test('persist和send的外部引用不能改写内部有序选项',async()=>{
  const manager=createAskLifecycle({send:async r=>{r.options[0].description='通道改写';return {ok:true,exitCode:0,messageId:'om'}},
    persist:async e=>{if(e.options)e.options[0].label='事件改写'},deliver:async()=>{},isCurrent:()=>true,
    setTimer:()=>0,clearTimer:()=>{}})
  const answer=await manager.ask(input)
  assert.deepEqual(answer.options,input.options)
})
