// GENERATED-BY: DSH agent（workspace-host 作者反馈隔离测试）
// LAST-EDIT: 首版，核验真实只读绑定与宿主回调接线。
// PURPOSE: 不加载 profile、不派工；在独立 SQLite 库切换任期和负责人，检查请求投影。
// ORIGIN: workspace-host/index.mjs、tools/topic-binding.mjs、kernel/autoresearch/topic_binding.py。
// CUMULATIVE-DELTA: 仅替换子插件入口，使用实际宿主、账本、开关、Python 查询和 SQLite。
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const python = process.env.AR_TEST_PYTHON ?? execFileSync('python', ['-B','-c','import sys; print(sys.executable)'], {encoding:'utf8'}).trim()

async function loadHost() {
  const host = new URL('./index.mjs?isolated-author', import.meta.url).href
  const capture = 'export function apply(ctx, options) { ctx.options = options }'
  const sources = new Map([
    ['../plan-author/index.mjs', capture],
    ['../../../../adapters/dsh-source/dsh-work-round/index.mjs', capture],
  ])
  const hook = registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL === host && sources.has(specifier)) return {url:'data:text/javascript,'+encodeURIComponent(sources.get(specifier)),shortCircuit:true}
    return next(specifier, context)
  }})
  try { return await import(host) } finally { hook.deregister() }
}

test('负责人绑定随真实任期变更；异常不降级，反馈共用账本和作者开关', async t => {
  const {apply,serviceName} = await loadHost()
  const root = await fs.realpath(await fs.mkdtemp(path.join(here,'.test-author-')))
  t.after(async () => {
    assert.equal(path.dirname(root), await fs.realpath(here))
    assert.match(path.basename(root), /^\.test-author-[a-zA-Z0-9]{6}$/)
    await fs.rm(root,{recursive:true,force:true})
  })
  const databasePath = path.join(root,'fixture.sqlite')
  const sql = script => execFileSync(python,['-B','-c','import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.executescript(sys.argv[2]); c.close()',databasePath,script])
  const agent = {id:'root',session:{id:'session-a',header:{cwd:root}},ctx:{inject:()=>({dispose(){}})}}
  const services = new Map(), events = new Map(), configs = [], effects = []
  const ctx = {
    agents:{roots:()=>[agent],get:id=>id===agent.id?agent:null}, isolate(){return this},
    get:name=>services.get(name), provide(name,value){services.set(name,value)},
    on(name,fn){events.set(name,fn);return ()=>events.delete(name)}, effect(fn){effects.push(fn())},
    plugin(plugin,options){const sink={};plugin.apply(sink,options);configs.push(sink.options);return {dispose(){}}},
  }
  await apply(ctx,{projectRoot:root,frameworkRoot:root,profileDir:root,databasePath,pythonExecutable:python,
    pluginControls:true,kaggleModules:false,components:['plan-author','work-round']})
  const [author,round] = configs
  const resolve = author.resolveAuthorBinding
  assert.equal(typeof resolve,'function')
  assert.equal(author.checkAuthorPending,author.feedbackLedger.checkAuthorPending)
  assert.equal(round.onResearchFinished,author.feedbackLedger.onResearchFinished)
  const propose='propose_experiment_plan', report='report_experiment_outcome'
  const visible = async () => (await events.get('system-prompt/assemble')(null,{agent},async()=>({tools:[propose,report].map(name=>({name}))}))).tools.map(t=>t.name)
  await assert.rejects(resolve(agent),{code:'database-missing'})
  assert.deepEqual(await visible(),[propose])
  sql(`CREATE TABLE topics(id,status,generation,leader_generation,leader_session_id);
    CREATE TABLE topic_sessions(topic_id,session_id,generation,status,ended_at);
    INSERT INTO topics VALUES('x','active',2,2,'b');
    INSERT INTO topic_sessions VALUES('x','a',2,'open',NULL);`)
  assert.equal(await resolve(agent),null)
  sql("UPDATE topics SET leader_session_id='session-a'")
  assert.deepEqual(await resolve(agent),{topic:'x',generation:2,workspace:root})
  assert.deepEqual(await visible(),[propose,report])
  const binding = await resolve(agent)
  assert.equal(await author.checkAuthorPending({binding,agent}),'')
  assert.equal(round.resolveAuthorBinding,resolve)
  await round.onResearchFinished({agent,finishBinding:await round.resolveAuthorBinding(agent),roundId:'r1',exp:'run',evidenceSha256:'a'.repeat(64),
    link:{workflow_id:'wf',version:'v1',experiment:'exp',stage:'final'}})
  await assert.rejects(author.checkAuthorPending({binding,agent}),/FEEDBACK_PENDING.*r1/)
  const plugins = services.get(serviceName(root)).plugins
  for (const enabled of [false,true]) {
    await plugins.set({scope:'session',sessionId:agent.session.id,plugin:'plan-author',enabled})
    assert.deepEqual(await visible(),enabled?[propose,report]:[])
  }
  for (const change of ["UPDATE topic_sessions SET status='closed'", "UPDATE topic_sessions SET ended_at='done'", "UPDATE topic_sessions SET session_id='b'",'UPDATE topics SET generation=3',"UPDATE topics SET status='archived'"]) {
    sql(change)
    assert.equal(await resolve(agent),null,change)
    assert.deepEqual(await visible(),[propose])
    sql("UPDATE topic_sessions SET status='open',ended_at=NULL,session_id='a'; UPDATE topics SET generation=2,status='active'")
  }
  sql("INSERT INTO topics VALUES('y','active',1,1,'a'); INSERT INTO topic_sessions VALUES('y','session-a',1,'open',NULL)")
  await assert.rejects(resolve(agent),/多个专题/)
  assert.deepEqual(await visible(),[propose])
  await assert.rejects(resolve({...agent}),/活根/)
  for (const dispose of effects.reverse()) await dispose()
  await assert.rejects(resolve(agent),/活根/)
})
