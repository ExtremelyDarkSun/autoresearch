// GENERATED-BY: maintenance integration
// LAST-EDIT: 2026-12-24
// PURPOSE: exercise the registered tools with isolated storage, no real models
// ORIGIN: testing-fixture.mjs
// CUMULATIVE-DELTA: closeout, restart, correction, cross-topic and version tests
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {apply} from './index.mjs'
import {createHost,defaultPlan} from './testing-fixture.mjs'
import defineTool from './test-define-tool.mjs'
import {createFeedbackLedger} from './ledger.mjs'
import {parseFeedback} from './feedback.mjs'
const ticket={roundId:'round-123',exp:'test',evidenceSha256:'a'.repeat(64),link:{workflow_id:'E01',version:'v1',experiment:'E01',stage:'final'}}
const data={workflow_id:'E01',version:'v1',round_id:ticket.roundId,result:'negative',observations:'覆盖失败',analysis:'样本不足',conclusions:'不能否定联合选择',evidence:'run1'}
async function harness() {
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'topic-feedback-')), stateDir=path.join(root,'state')
 let binding={workspace:root,topic:'topic-A',generation:1}
 const resolveAuthorBinding=async()=>binding, shared={persisted:new Map(),persistedOwners:new Map()}, prompts=[]
 async function start(){
  const host=createHost({root,...shared,planFor(prompt){
    prompts.push(prompt)
    if(!prompt.startsWith('这是上一轮研究反馈'))return defaultPlan(prompt)
    const {id,args}=JSON.parse(prompt.split('\n').at(-1))
    return {id,learning:[args.conclusions],revisions:[],unresolved:[],implications:['先验证覆盖'],disagreements:[]}
  }})
  const ledger=createFeedbackLedger({projectRoot:root,resolveAuthorBinding})
  await apply(host.ctx,{enabled:true,projectRoot:root,stateDir,diagnosticsDir:path.join(root,'diag'),resolveAuthorBinding,feedbackLedger:ledger,checkAuthorPending:ledger.checkAuthorPending},{continuationSdk:host.sdk,defineTool})
  const agent=host.parent,exec={agent,signal:new AbortController().signal}
  const feedback=async(args=data)=>JSON.parse(await host.definitions.get('report_experiment_outcome').execute(args,exec))
  const plan=async(id,version)=>{const a=host.args({outcomes:[],review_feedback:[]});Object.assign(a.design,{workflow_id:id,experiment:id,...(version?{baseline_version:version}:{})});return JSON.parse(await host.tool().execute(a,exec))}
  const finish=(x={})=>ledger.onResearchFinished({...ticket,agent,finishBinding:binding,...x})
  return {host,plan,feedback,finish,close:async()=>{const dispose=host.effects[0]?.();if(typeof dispose==='function')await dispose()}}
 }
 return {start,root,stateDir,prompts,setTopic:t=>binding={...binding,topic:t}}
}
test('同一作者：E01 失败回传、重放、重启 E02、独立版本、专题隔离',async()=>{
 const env=await harness(),a=await env.start()
 await a.plan('E01');await a.finish();await a.finish()
 await assert.rejects(a.plan('E02'),/FEEDBACK_PENDING/)
 await assert.rejects(a.feedback({...data,version:'v2'}),/MISMATCH/)
 const receipt=await a.feedback();assert.equal(receipt.child_session,a.host.starts[0]);assert.equal(receipt.turn,2)
 assert.equal((await a.feedback()).replayed,true);assert.equal(env.prompts.length,2)
 await assert.rejects(a.feedback({...data,analysis:'change'}),/CONFLICT/)
 await a.close();const b=await env.start();await b.plan('E02')
 assert.equal(b.host.starts.length,0);assert.equal(b.host.sendCalls[0].id,receipt.child_session);assert.match(env.prompts.at(-1),/不能否定联合选择/)
 const folder=path.join(env.stateDir,'topic-authors'),file=path.join(folder,(await fs.readdir(folder)).find(x=>x.endsWith('.json')))
 const disk=async()=>JSON.parse(await fs.readFile(file,'utf8'))
 assert.deepEqual((await disk()).workflows.map(r=>[r.workflowId,r.version]),[['E01','v1'],['E02','v1']]);assert.equal((await disk()).turns,3)
 await b.plan('E02','v1');assert.deepEqual((await disk()).workflows.map(r=>r.version),['v1','v2'])
 await b.feedback({...data,corrects:ticket.roundId,correction_id:'correction:1',conclusions:'纠正过的判断'})
 assert.equal((await disk()).turns,5);assert.equal((await disk()).workflows[0].version,'v1')
 env.setTopic('topic-B');await b.plan('E01');assert.equal(b.host.starts.length,1);assert.notEqual(receipt.child_session,b.host.starts[0]);assert.doesNotMatch(env.prompts.at(-1),/不能否定联合选择/)
 await assert.rejects(b.feedback(),/NO_BOUND_ROUND/);await b.close()
})
test('反馈不能伪装成设计稿或空回执',()=>{assert.throws(()=>parseFeedback('{"id":"a","plan":{}}','a'));assert.throws(()=>parseFeedback('{"id":"a","learning":[]}','a'))})
import {migrateAuthors} from './migrate-authors.mjs'
test('旧作者迁移：必须核实来源，预览不写，保留来源，重启续接所选身份',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'author-migration-')), stateDir=path.join(root,'state'),shared={root,persisted:new Map(),persistedOwners:new Map()}
 const host=createHost(shared),config={enabled:true,projectRoot:root,stateDir,diagnosticsDir:path.join(root,'diag')}
 await apply(host.ctx,config,{defineTool,continuationSdk:host.sdk})
 const agent=host.parent,exec={agent,signal:new AbortController().signal}
 for(const id of ['E01','E02']) {const a=host.args();a.design.workflow_id=id;await host.tool().execute(a,exec)}
 const dispose=host.effects[0]?.();if(typeof dispose==='function')await dispose()
 const resolveAuthorBinding=async()=>({topic:'A',workspace:root,generation:1}),selectedChildId=host.starts[1]
 const args={agent,stateDir,resolveAuthorBinding,selectedChildId,selection:['E01','E02'].map(workflowId=>({workflowId,summary:'历史教训-'+workflowId,evidence:'source-'+workflowId})),verifySource:async()=>true}
 await assert.rejects(migrateAuthors({...args,verifySource:async()=>false}),/UNVERIFIED/)
 const preview=await migrateAuthors(args);assert.equal(preview.preview,true);await assert.rejects(migrateAuthors({...args,expectedDigest:'bad'}),/CHANGED/)
 const committed=await migrateAuthors({...args,expectedDigest:preview.checksum});assert.equal(JSON.parse(await fs.readFile(committed.file)).workflows[0].originalChildId,host.starts[0]);assert.equal((await fs.readdir(stateDir)).filter(f=>f.endsWith('.json')).length,2)
 await assert.rejects(migrateAuthors({...args,expectedDigest:preview.checksum}),/EXISTS/)
 const h=createHost(shared);await apply(h.ctx,{...config,resolveAuthorBinding},{defineTool,continuationSdk:h.sdk})
 const a=h.args();a.design.workflow_id='E03';await h.tool().execute(a,{...exec,agent:h.parent});assert.equal(h.starts.length,0);assert.equal(h.sendCalls[0].id,selectedChildId);assert.match(h.sendCalls[0].prompt,/历史教训-E01/)
})

test('结果保存后回执异常：读取原回答恢复，不重发、不产生额外版本',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'feedback-receipt-'))
 const binding={workspace:root,topic:'t',generation:2},agent={session:{id:'p'}}
 const ledger=createFeedbackLedger({projectRoot:root,resolveAuthorBinding:async()=>binding})
 await ledger.onResearchFinished({...ticket,agent,finishBinding:binding})
 let triggered=0
 const args={binding,agent,record:{childId:'a',workflowId:'E01',version:'v1'},args:data,makePrompt:JSON.stringify,
  run:async()=>{triggered++;return {sessionId:'a',turn:2,output:JSON.stringify({id:ticket.roundId,learning:['观察'],revisions:[],unresolved:[],implications:[],disagreements:[]})}},parse:parseFeedback}
 await assert.rejects(ledger.deliver({...args,parse(){throw Error('interrupted')}}),/interrupted/)
 const r=await ledger.deliver(args);assert.equal(r.turn,2);assert.equal(triggered,1)
})

test('预算拒绝不占用反馈号，未知送达不盲目重发，换任期不接收',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'feedback-unknown-'))
 const binding={workspace:root,topic:'t',generation:2},agent={session:{id:'p'}}
 const ledger=createFeedbackLedger({projectRoot:root,resolveAuthorBinding:async()=>binding})
 await assert.rejects(ledger.onResearchFinished({...ticket,agent,finishBinding:{...binding,generation:1}}),/INVALID/)
 await ledger.onResearchFinished({...ticket,agent,finishBinding:binding})
 let triggers=0
 const args={binding,agent,record:{childId:'a',workflowId:'E01',version:'v1'},args:data,makePrompt:JSON.stringify,
  run:async()=>{triggers++;throw Error('unknown')},parse:parseFeedback}
 await assert.rejects(ledger.deliver({...args,checkBudget(){throw Error('limit')}}),/limit/)
 await assert.rejects(ledger.deliver(args),/unknown/);await assert.rejects(ledger.deliver(args),/UNCONFIRMED/)
 assert.equal(triggers,1);await assert.rejects(ledger.checkAuthorPending({binding,agent}),/PENDING/)
})
