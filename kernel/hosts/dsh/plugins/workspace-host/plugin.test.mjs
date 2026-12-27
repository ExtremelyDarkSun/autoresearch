// GENERATED-BY: session-fb38419a-ee19-4534-bdce-848d4337a396（DSH agent，2026-12-13 15:13 +08:00）。
// LAST-EDIT: 2026-12-26 核验负责人实际路由提示和工作区维修工具描述。此前：核验实验结果回报工具注册。此前：2026-12-16 六件角色派工路由实参。此前： 2026-12-16 保留外部观察者。此前： 2026-12-16（复核 ready 初次失败回收：补清理失败上抛、早期初始化失败、卸载并发回归）
// PURPOSE: 在真实 Cordis 中核验工作区封装并存、去重、释放和便携绑定，不加载实际 profile。
// ORIGIN: dsh-work-round/cordis-load.test.mjs 与 tools/topic-binding-sync.test.mjs。
// CUMULATIVE-DELTA: 2026-12-26 核验负责人实际路由提示和工作区维修工具描述。此前：增加负责人回报工具。此前：合成工具调用拦截三角色路由，不联网。此前： 独立六组件模式不接管观察者、提问桥和全局修复工具。此前： 临时工作区与真实 Python/SQLite；保留旧服务；拒绝重复或重叠项目及越界配置。2026-12-16：新增 ready 初次挂载失败、初始化早期失败、卸载并发的隔离回归；清理失败随原错误上抛，不吞并宣称恢复；只回收本次封装，持久开关文件、其它会话与全局观察者不变，失败后可重新挂载同一工作区。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as bundle from './index.mjs'
import * as workRound from '../../../../adapters/dsh-source/dsh-work-round/index.mjs'
import { dshHomeRoots, resolveHostModule, resolvePython } from '../../../../adapters/dsh-source/dsh-work-round/deps.mjs'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..')
const python = resolvePython({ explicit: process.env.AR_TEST_PYTHON ?? process.env.WORK_ROUND_PYTHON })
const hash = bytes => createHash('sha256').update(bytes).digest('hex')

test('workspace-host 配置生成：独立条目、显式范围与模型、拒绝混装和路径覆盖', async t => {
  const {dir, ws, profile} = await fixture(t)
  const generator = path.join(repo,'kernel/hosts/dsh/tools/gen-profile-patch.mjs')
  const run = (...args) => spawnSync(process.execPath,[generator,...args],{encoding:'utf8',cwd:dir})
  const sample = JSON.parse(run('--print-schema','--only','workspace-host').stdout)
  assert.deepEqual(Object.keys(sample.plugins),['workspace-host'])
  assert.equal(sample.plugins['workspace-host'].enabled,false)
  const config = {enabled:true,profileDir:profile,pythonExecutable:python,provider:'fixture',model:'offline',rootSessionIds:['session-ws']}
  let serial = 0
  async function generate(change, extra = {}, accepted = false) {
    const input = path.join(dir,`input-${++serial}.json`), output = path.join(dir,`out-${serial}.yml`)
    await fs.writeFile(input,JSON.stringify({workspace:ws,plugins:{'workspace-host':{...config,...change},...extra}}))
    const r = run('--deployment',input,'--out',output)
    if (!accepted) {
      assert.equal(r.status,1,r.stderr)
      await assert.rejects(fs.stat(output),{code:'ENOENT'})
      return r.stderr
    }
    assert.equal(r.status,0,r.stderr)
    return fs.readFile(output,'utf8')
  }
  for (const change of [{rootSessionIds:[]},{rootSessionIds:['*']},{rootSessionIds:['session-x','session-x']},{model:null},{provider:''},{frameworkRoot:dir},{pluginPath:dir},{enabled:'false'}]) await generate(change)
  await generate({}, {'goal-observer':{}})
  assert.match(await generate({enabled:false},{},true),/disabled: true/)
  await generate({})
  await generate({runtimeRoot:'.'})
  await generate({runtimeRoot:ws})
  const base = path.join(dir,'packages','compaction','compaction-basic')
  await fs.mkdir(path.join(base,'lib'),{recursive:true})
  const entry = path.join(base,'lib','index.js')
  await fs.writeFile(entry,"throw Error('generator must not import module')")
  await fs.writeFile(path.join(base,'package.json'),JSON.stringify({name:'other'}))
  config.runtimeRoot = dir
  await generate({})
  await fs.writeFile(path.join(base,'package.json'),JSON.stringify({name:'@deepseek-ai/dsh-compaction-basic'}))
  for (const source of [
    'export default class BasicCompactionEngine {}',
    '// export function runIncrementalCompaction() {}',
    "export const text = 'export function runIncrementalCompaction() {}'",
    'function runIncrementalCompaction() {}',
    'export const runIncrementalCompaction = 1',
    "export {runIncrementalCompaction} from 'missing'",
  ]) {
    await fs.writeFile(entry,source)
    assert.match(await generate({}),/cannot confirm exported function runIncrementalCompaction/)
  }
  await fs.writeFile(entry, `import {dependency} from 'missing'
    throw Error('generator must not import module')
    function runIncrementalCompaction(target,signal) { return dependency(target, signal) }
    export {runIncrementalCompaction}`)
  await generate({incrementalModule:entry})
  await generate({workRound:{incrementalModule:entry}})
  const db = path.join(ws,'.autoresearch','runtime.sqlite3')
  assert.match(await generate({}),/工作轮存储检查未通过/)
  await assert.rejects(fs.stat(db),{code:'ENOENT'})
  await fs.mkdir(path.dirname(db),{recursive:true})
  function setup(code) {
    const r = spawnSync(python,['-B','-X','utf8','-c',`import sys,sqlite3; from kernel.autoresearch.runtime.topics import _SCHEMA; from kernel.autoresearch.work_round import upgrade_round_storage; ${code}`,ws,db],{cwd:repo,encoding:'utf8'})
    assert.equal(r.status,0,r.stderr)
  }
  setup('c=sqlite3.connect(sys.argv[2]); [c.execute(q) for q in _SCHEMA]; c.commit(); c.close()')
  const before = hash(await fs.readFile(db))
  assert.match(await generate({}),/（missing）/)
  assert.equal(hash(await fs.readFile(db)),before)
  setup('assert upgrade_round_storage(sys.argv[1])["created"]')
  const ready = hash(await fs.readFile(db))
  const text = await generate({},{},true)
  assert.doesNotMatch(text,/installationNonce/)
  const installationNonce='0'.repeat(32), target='session-12345678-0000-4000-8000-000000000001'
  const install={installationNonce,rootSessionIds:[target]}
  const companion={keepObserver:true,pluginControls:true,rootSessionIds:[target]}
  const extra=await generate(companion,{},true)
  assert.match(extra,/externalObserver:/)
  assert.doesNotMatch(extra,/goalObserver:|goal-observer|self-repair/)
  for (const bad of [{installationNonce},{pluginControls:false},{rootSessionIds:[]},{keepObserver:'true'}]) await generate({...companion,...bad})
  assert.match(await generate(install,{},true),new RegExp(`installationNonce: '${installationNonce}'`))
  for (const override of [{installationNonce:null},{installationNonce:'A'.repeat(32)},{installationNonce:'0'.repeat(31)},
    {installationNonce:['0'.repeat(32)]},{enabled:false},{rootSessionIds:['session-ws']},{rootSessionIds:[target,'session-other']}]) {
    assert.match(await generate({...install,...override}),/invalid installationNonce/)
  }
  assert.equal(hash(await fs.readFile(db)),ready)
  setup('c=sqlite3.connect(sys.argv[2]); c.execute("DROP TRIGGER wr_acks_no_update"); c.commit(); c.close()')
  const partial = hash(await fs.readFile(db))
  assert.match(await generate({}),/（incompatible）/)
  assert.equal(hash(await fs.readFile(db)),partial)
  assert.ok(text.includes(`incrementalModule: '${await fs.realpath(entry)}'`))
  assert.match(text,/disabled: false/)
  assert.equal(text.match(/- insert:/g)?.length,1)
  assert.ok(text.includes(new URL('./index.mjs',import.meta.url).href))
  for (const value of ['session-ws','fixture','offline','goal-observer','self-repair','plan-author','status-review','communication','tool-catalog','framework-repair','work-round']) assert.ok(text.includes(`'${value}'`),value)
})

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ws-host-test-'))
  const main = path.join(dir, 'main'), ws = path.join(dir, 'ws')
  const profile = path.join(dshHomeRoots()[0], 'profiles')
  for (const target of [main, ws]) await fs.mkdir(target)
  const module = (await resolveHostModule('cordis', { profileDir: profile })).module
  const ctx = new module.Context()
  const guards = new Set(), definitions = new Map()
  const agent = (id, cwd, depth = 0) => {
    const tools = []
    definitions.set(id, tools)
    return {
      session: { id, header: { origin: depth === 0 ? 'user' : 'subagent', delegationDepth: depth, cwd }, snapshotEvents: () => [], surface: { nodes: [] } },
      ctx: {
        get: () => undefined,
        inject: (_names, fn) => {
          const owned = []
          fn({ tools: { guard: () => () => {}, register: definition => {
            tools.push(definition); owned.push(definition)
            return () => { const i = tools.indexOf(definition); if (i >= 0) tools.splice(i, 1) }
          } }, systemPrompt: { section: () => {} } })
          return { dispose: async () => { for (const definition of owned) { const i = tools.indexOf(definition); if (i >= 0) tools.splice(i, 1) } } }
        },
      },
    }
  }
  const mainAgent = agent('session-main', main), wsAgent = agent('session-ws', ws)
  const outside = agent('session-outside', dir), child = agent('session-child', ws, 1)
  const agents = [mainAgent, wsAgent, outside, child]
  for (const item of agents) item.id = item.session.id
  ctx.provide('agents', { get: id => agents.find(item => item.id === id), roots: () => agents.filter(item => item !== child), list: () => agents })
  ctx.provide('subagents', {
    startContinuable: () => { throw new Error('隔离测试禁止派发模型请求。') },
    sendMessage: () => { throw new Error('隔离测试禁止发送模型消息。') },
    drainContinuableChildren: async () => [], interrupt: async () => {},
  })
  ctx.provide('tools', { guard: fn => { guards.add(fn); return () => guards.delete(fn) }, register: () => () => {} })
  const fibers = []
  t.after(async () => {
    await Promise.allSettled([...fibers].reverse().map(fiber => fiber.dispose()))
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()))
    assert.ok(path.basename(dir).startsWith('ws-host-test-'))
    await fs.rm(dir, { recursive: true, force: true })
  })
  const old = ctx.plugin(workRound, { projectRoot: main, frameworkRoot: repo, pythonExe: python, profileDir: profile, stateDir: path.join(dir, 'main-state'), preflightStatus: false })
  fibers.push(old)
  await old.await()
  const original = ctx.get('workRound')
  assert.equal(definitions.get('session-main').length, 1,
    await fs.readFile(path.join(original.policy().stateDir, 'events.jsonl'), 'utf8').catch(() => '没有夹具诊断'))
  const config = {
    projectRoot: ws, frameworkRoot: repo, databasePath: path.join(ws, 'topics.sqlite'),
    profileDir: profile, pythonExecutable: python, components: ['work-round'], workRound: { preflightStatus: false, stateDir: path.join(dir, 'ws-state') },
  }
  const add = async options => {
    const fiber = ctx.plugin(bundle, options)
    fibers.push(fiber)
    await fiber.await()
    const api = ctx.get(bundle.serviceName(await fs.realpath(options.projectRoot)))
    await api.ready()
    return { fiber, api }
  }
  return { dir, main, ws, profile, ctx, config, add, original, fibers, guards, definitions, mainAgent, wsAgent }
}

test('八组件共存：保留父服务，子会话不获登记权限，卸载后旧引用不能写入', async t => {
  const h = await fixture(t)
  const { ctx, ws, wsAgent, mainAgent, definitions } = h
  const databasePath = await boundFixture(ws)
  const legacy = {version:'legacy'}, keys = new Set(['communicationUsage'])
  ctx.provide('frameworkRepair',legacy)
  ctx.provide('selfRepair',legacy)
  ctx.provide('sessionProjections',{register({key}){assert.ok(!keys.has(key));keys.add(key);return ()=>keys.delete(key)}})
  ctx.provide('systemPrompt',{section:()=>()=>{}})
  let objective='[观察者] 专题：demo。离线测试'
  ctx.provide('goals',{get:()=>({objective,id:'demo',phase:'active',activation:'armed',revision:1})})
  ctx.provide('llm',{stream:()=>assert.fail('禁止模型调用')})
  const route={provider:'fixture',model:'offline'}
  const config={...h.config,databasePath,components:['plan-author','work-round','status-review','framework-repair','communication','tool-catalog','goal-observer','self-repair'],
    frameworkRepair:{agentOptions:route},goalObserver:{...route,rootSessionIds:['session-ws']},
    planAuthor:{stateDir:path.join(h.dir,'author'),diagnosticsDir:path.join(h.dir,'diagnostics')},statusReview:{storeRelative:'temp/status-review'}}
  await assert.rejects(bundle.apply(ctx,{...config,frameworkRoot:h.dir}), /frameworkRoot mismatch for self-repair/)
  assert.equal(ctx.get('workspaceHost',false),undefined)
  assert.equal(ctx.get('selfRepair',false),legacy)
  assert.equal(keys.size,1)
  for (const key of ['planAuthor','statusReview','frameworkRepair']) {
    const wrong = structuredClone(config)
    wrong[key].agentOptions = {...route,model:'different'}
    await assert.rejects(bundle.apply(ctx,wrong), /route mismatch/)
    wrong[key].agentOptions = {...route,provider:'other'}
    await assert.rejects(bundle.apply(ctx,wrong), /route mismatch/)
    assert.equal(ctx.get('workspaceHost',false),undefined)
  }
  for (const extraEvidenceRoots of ['relative/path', [42], ['relative/path']]) {
    const wrongExtra = structuredClone(config)
    wrongExtra.frameworkRepair.extraEvidenceRoots = extraEvidenceRoots
    await assert.rejects(bundle.apply(ctx,wrongExtra), /extraEvidenceRoots/)
    assert.equal(ctx.get('workspaceHost',false),undefined)
  }
  const {fiber,api}=await h.add(config)
  wsAgent.options = route
  assert.equal(api.observerEligible('session-ws'),false)
  let selected = {...route,model:'other'}
  wsAgent.session.requestHeader = () => ({config:selected})
  assert.equal(api.observerEligible('session-ws'),false)
  selected = route
  assert.equal(api.observerEligible('session-ws'),true)
  selected = {...route,provider:'other'}
  assert.equal(api.observerEligible('session-ws'),false)
  selected = route
  assert.equal(api.observerEligible('session-ws'),true)
  const request = (agent,config) => ctx.waterfall('agent/request',{agent,turn:1,step:1,signal:new AbortController().signal},async()=>config)
  const changed = {...route,model:'different'}
  assert.equal(await request(wsAgent,route),route)
  assert.equal(await request(mainAgent,changed),changed)
  await assert.rejects(request(wsAgent,changed),/session route mismatch/)
  await assert.rejects(request(wsAgent,{}),/session route mismatch/)
  await assert.rejects(request(wsAgent,{...route,provider:'other'}),/session route mismatch/)
  const detach = ctx.on('agent/request',async (_payload,next)=>({...await next(),model:'switched'}))
  try { await assert.rejects(request(wsAgent,route),/session route mismatch/) } finally { detach() }
  assert.equal(await request(wsAgent,route),route)
  const globalObserver = ctx.plugin({name:'legacy-late',apply(parent) {
    parent.provide('goalObserver',{version:'0.2.10-question-handoff',questionHandoffApi:'1'})
  }})
  await globalObserver.await()
  assert.equal(ctx.get('goalObserver').version,'0.2.10-question-handoff')
  assert.equal(api.observerEligible('session-ws'),false,'late global observer must exclude ws observer')
  await assert.rejects(api.ready(),/existing observer/)
  assert.equal(await request(mainAgent,changed),changed)
  await assert.rejects(request(wsAgent,changed),/session route mismatch/)
  await globalObserver.dispose()
  assert.equal(api.observerEligible('session-ws'),true)
  await api.ready()
  const nativeObserver = await import('../goal-observer/index.mjs')
  const oldPath = path.join(h.main,'legacy-identity.json')
  for (const [ids,identityPath,allowed] of [
    [['session-main'],oldPath,true], [['session-ws'],oldPath,false],
    [['session-main'],path.join(ws,'.autoresearch','observer-identity.json'),false],
    [undefined,oldPath,false],
  ]) {
    const instance = ctx.plugin(nativeObserver,{enabled:true,mode:'continuable',disarmOnDispose:false,
      ...(ids ? {rootSessionIds:ids}:{}),identityPath,...route})
    try {
      await instance.await()
      assert.equal(ctx.get('goalObserver').version,nativeObserver.PLUGIN_VERSION)
      assert.equal(api.observerEligible('session-ws'),allowed)
      assert.equal(api.observerEligible('session-main'),false)
      if (allowed) await api.ready()
      else await assert.rejects(api.ready(),/existing observer/)
    } finally { await instance.dispose() }
    assert.equal(api.observerEligible('session-ws'),true)
  }
  objective='[观察者] 专题：other。离线测试'
  assert.equal(api.observerEligible('session-ws'),false)
  assert.ok(keys.has('workspaceCommunicationUsage'))
  const tools = new Map(definitions.get('session-ws').map(tool=>[tool.name,tool]))
  assert.deepEqual([...tools.keys()].sort(),['framework_repair','propose_experiment_plan','report_experiment_outcome','request_plan_audit','self_repair','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','work_round'])
  assert.equal(definitions.get('session-child').some(t=>t.name.startsWith('tool_catalog_')),false)
  assert.equal(definitions.get('session-outside').length,0)
  assert.equal(definitions.get('session-main').length,1)
  for (const [name,tool] of tools) {
    assert.equal(tool.parameters.type,'object',name)
    assert.ok(Object.keys(tool.parameters.properties).length,name)
  }
  const schema=tools.get('self_repair').parameters
  assert.deepEqual(schema.required,['action','targetId'])
  assert.deepEqual(schema.properties.action.enum,['inspect','status'])
  assert.deepEqual(schema.properties.targetId.enum,['observer'])
  assert.equal(schema.additionalProperties,false)
  const inspect = async action => JSON.parse(await tools.get('self_repair').execute({action,targetId:'observer'},{agent:wsAgent}))
  const inspected = await inspect('inspect')
  assert.equal(inspected.verdict,'service-observed')
  const entrySha = hash(await fs.readFile(new URL('../goal-observer/index.mjs',import.meta.url)))
  assert.deepEqual(inspected.entry,{scope:'entry-only', state:'unchanged', evaluationSha256:entrySha, diskSha256:entrySha})
  assert.equal(inspected.recovered,false)
  assert.equal(inspected.mutationAvailable,false)
  assert.equal((await inspect('apply')).refusedBy,'controlled-entry-required')
  const capability='runtime_change'
  const register = (agent,id) => tools.get('tool_catalog_scaffold').execute({id,capability,purpose:'offline only',mode:'new'},{agent})
  for (const other of [mainAgent,ctx.agents.get('session-child'),{...wsAgent}]) await assert.rejects(register(other,'wrong-root'),/foreign session/)
  assert.equal(JSON.parse(await register(wsAgent,'example-tool')).status,'experimental')
  const gap = JSON.parse(await tools.get('tool_catalog_gap').execute({capability},{agent:wsAgent}))
  assert.equal(gap.available,false);assert.equal(gap.tools.length,1)
  const registry=path.join(ws,'.autoresearch','tool_registry.json')
  const before=hash(await fs.readFile(registry))
  await fiber.dispose()
  assert.equal(await request(wsAgent,changed),changed)
  await assert.rejects(register(wsAgent,'after-dispose'),/inactive/)
  assert.equal(hash(await fs.readFile(registry)),before)
  assert.equal(definitions.get('session-ws').length,0)
  assert.equal(ctx.get('selfRepair'),legacy);assert.equal(ctx.get('frameworkRepair'),legacy)
  assert.deepEqual([...keys],['communicationUsage'])
})

test('真实 Cordis：旧项目和独立 ws 各挂一份工作轮，旧服务与守卫保留，非根会话不挂载', async t => {
  const h = await fixture(t)
  const { fiber, api } = await h.add(h.config)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.equal(h.original.policy().projectRoot, await fs.realpath(h.main))
  assert.equal(api.policy().projectRoot, await fs.realpath(h.ws))
  assert.equal(api.policy().frameworkRoot, await fs.realpath(repo))
  assert.equal(api.probe('session-ws').session, 'session-ws')
  assert.equal(api.probe('session-main').session, undefined)
  assert.equal(api.sessionView('session-ws').mounted, true)
  assert.equal(api.sessionView('session-main').mounted, false)
  assert.equal(h.definitions.get('session-main').length, 1)
  assert.equal(h.definitions.get('session-ws').length, 1)
  assert.equal(h.definitions.get('session-outside').length, 0)
  assert.equal(h.definitions.get('session-child').length, 0)
  assert.equal(h.guards.size, 2)
  const status = JSON.parse(await h.definitions.get('session-ws')[0].execute({ action: 'status', exp: 'exp-bundle-fixture' }, { agent: h.wsAgent }))
  assert.equal(status.tool, 'work_round')
  assert.equal(status.action, 'status')
  await fiber.dispose()
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.equal(h.definitions.get('session-main').length, 1)
  assert.equal(h.guards.size, 1)
  assert.equal(h.ctx.get(bundle.serviceName(h.ws)), undefined)
})

test('默认三个真实插件各注册一次，初始化不派发模型请求，释放后旧项目仍可用', async t => {
  const h = await fixture(t)
  const setup = "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.executescript(\"CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT); CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL);\"); c.commit(); c.close()"
  assert.equal(spawnSync(python, ['-X', 'utf8', '-B', '-c', setup, h.config.databasePath], { stdio: 'inherit', shell: false }).status, 0)
  const config = {
    ...h.config,
    planAuthor: { stateDir: path.join(h.dir, 'author-state'), diagnosticsDir: path.join(h.dir, 'author-diag') },
    statusReview: { storeRelative: 'temp/report-fixture' },
  }
  delete config.components
  const { fiber, api } = await h.add(config)
  assert.deepEqual(h.definitions.get('session-ws').map(tool => tool.name).sort(),
    ['propose_experiment_plan', 'report_experiment_outcome', 'submit_topic_report', 'work_round'])
  assert.deepEqual(api.components, ['plan-author', 'status-review', 'work-round'])
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  const second = h.ctx.plugin(bundle, { ...h.config, projectRoot: h.dir, components: ['work-round'] })
  h.fibers.push(second)
  await assert.rejects(second.await(), /范围重叠|registered/)
  await fiber.dispose()
  assert.equal(h.ctx.get('workspaceHost'), undefined)
  assert.deepEqual(h.definitions.get('session-ws').map(tool => tool.name), [])
  assert.equal(h.definitions.get('session-main').length, 1)
})

test('同一 canonical 工作区重复封装被拒，原服务与挂载不变', async t => {
  const h = await fixture(t)
  const { api } = await h.add(h.config)
  const duplicate = h.ctx.plugin(bundle, { ...h.config, projectRoot: path.join(h.ws, '.') })
  h.fibers.push(duplicate)
  await assert.rejects(duplicate.await(), /service .*registered/)
  assert.strictEqual(h.ctx.get(bundle.serviceName(h.ws)), api)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.equal(h.definitions.get('session-ws').length, 1)
})

test('与旧项目相同或嵌套的工作区拒绝，不能给同一会话注册两份工具', async t => {
  const h = await fixture(t)
  const nested = path.join(h.main, 'nested')
  await fs.mkdir(nested)
  for (const projectRoot of [h.main, nested, h.dir]) {
    const fiber = h.ctx.plugin(bundle, { ...h.config, projectRoot })
    h.fibers.push(fiber)
    await assert.rejects(fiber.await(), /范围重叠/)
  }
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.equal(h.definitions.get('session-main').length, 1)
  assert.equal(h.definitions.get('session-ws').length, 0)
})

test('固定组件与根配置校验：拒绝未知组件、重复项和子配置根覆盖', async t => {
  const h = await fixture(t)
  for (const extra of [{ components: ['other'] }, { components: [] }, { components: ['work-round', 'work-round'] },
    { workRound: { projectRoot: h.main } }, { statusReview: { databasePath: path.join(h.main, 'db') } },
    { planAuthor: [] }, { frameworkRoot: '.' }]) {
    const fiber = h.ctx.plugin(bundle, { ...h.config, ...extra })
    h.fibers.push(fiber)
    await assert.rejects(fiber.await())
  }
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
})

test('ready 初次挂载失败自动幂等回收子插件与开关，旧引用失效且不碰其它会话/持久开关/全局观察者', async t => {
  const h = await fixture(t)
  const setup = "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.executescript(\"CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT); CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL);\"); c.commit(); c.close()"
  assert.equal(spawnSync(python, ['-X', 'utf8', '-B', '-c', setup, h.config.databasePath], { stdio: 'inherit', shell: false }).status, 0)
  const stateFile = path.join(h.ws, '.autoresearch', 'plugin-switches.json')
  await fs.mkdir(path.dirname(stateFile), { recursive: true })
  const stateText = JSON.stringify({ schema: 'workspace-plugin-switches/v1', frozenDefaults: {}, workspace: { 'status-review': false } }, null, 2) + '\n'
  await fs.writeFile(stateFile, stateText, 'utf8')
  const stateBefore = hash(await fs.readFile(stateFile))
  const defaultsFile = path.join(h.dir, 'ws-defaults.json')
  const defaultsText = JSON.stringify({ 'plan-author': false }, null, 2) + '\n'
  await fs.writeFile(defaultsFile, defaultsText, 'utf8')
  const globalObserver = { version: 'global-fixture', questionHandoffApi: '1' }
  const globalFiber = h.ctx.plugin({ name: 'global-observer-fixture', apply(parent) { parent.provide('goalObserver', globalObserver) } })
  h.fibers.push(globalFiber)
  await globalFiber.await()
  const badConfig = {
    ...h.config,
    components: ['plan-author', 'status-review', 'work-round'],
    planAuthor: { stateDir: path.join(h.dir, 'author-fail'), diagnosticsDir: path.join(h.dir, 'diag-fail') },
    statusReview: { storeRelative: 'temp/status-review-fail' },
    workRound: { ...h.config.workRound, stateDir: path.join(h.dir, 'ws-state-fail'), attestKey: 'too-short' },
    pluginControls: true,
    pluginDefaultsPath: defaultsFile,
  }
  const fiber = h.ctx.plugin(bundle, badConfig)
  h.fibers.push(fiber)
  await fiber.await()
  const api = h.ctx.get(bundle.serviceName(await fs.realpath(h.ws)))
  assert.ok(api)
  // 先确认 plan-author 与 status-review 已部分加载，再让 work-round 启动失败触发 ready 拒绝。
  for (let i = 0; i < 1000; i++) {
    const names = (h.definitions.get('session-ws') ?? []).map(tool => tool.name)
    if (names.includes('propose_experiment_plan') && names.includes('submit_topic_report')) break
    if (i === 999) assert.fail('等待部分子插件挂载超时')
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  const oldControlTool = h.definitions.get('session-ws').find(tool => tool.name === 'workspace_plugins')
  assert.ok(oldControlTool)
  await assert.rejects(api.ready(), /拿不到持久压缩确认密钥|attestKey/)
  assert.equal(h.ctx.get(bundle.serviceName(await fs.realpath(h.ws)), false), undefined)
  assert.equal(h.ctx.get('workspaceHost', false), undefined)
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.deepEqual(h.definitions.get('session-main').map(tool => tool.name), ['work_round'])
  assert.equal(h.guards.size, 1)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.strictEqual(h.ctx.get('goalObserver'), globalObserver)
  assert.equal(hash(await fs.readFile(stateFile)), stateBefore)
  assert.equal(await fs.readFile(defaultsFile, 'utf8'), defaultsText)
  // 旧引用失效：再次 ready / 管理开关 / 代际 / 只读观测 / 指令入口都拒绝或返回无效值。
  await assert.rejects(api.ready(), error => {
    assert.equal(error?.code, 'E_WORKSPACE_HOST_DISPOSED')
    assert.match(error?.message ?? '', /已卸载|旧引用/)
    return true
  })
  assert.equal(api.isPluginEnabled('work-round', h.wsAgent), false)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsAgent.session.id), false)
  await assert.rejects(api.plugins.set({ scope: 'session', sessionId: h.wsAgent.session.id, plugin: 'plan-author', enabled: false }), /已卸载|旧引用/)
  assert.throws(() => api.plugins.state(h.wsAgent.session.id), /已卸载|旧引用/)
  assert.throws(() => api.plugins.onChange(() => {}), /已卸载|旧引用/)
  assert.equal(api.observerEpoch(h.wsAgent), null)
  assert.equal(api.pluginEpoch(h.wsAgent), null)
  assert.equal(api.observerEligible('session-ws'), false)
  assert.throws(() => api.policy(), /已卸载|旧引用/)
  assert.throws(() => api.boundTopics('session-ws'), /已卸载|旧引用/)
  await assert.rejects(oldControlTool.execute({ action: 'status' }, { agent: h.wsAgent }), /已卸载|旧引用/)
  await assert.rejects(api.installationObservation('session-ws'), /已卸载|旧引用/)
  await assert.rejects(api.loadInstructions(async () => {}, { projectRoot: h.ws }), /已卸载/)
  // 失败后可重新挂载同一工作区，持久工作区开关保留，旧引用仍失效。
  const goodConfig = {
    ...h.config,
    components: ['plan-author', 'status-review', 'work-round'],
    planAuthor: { stateDir: path.join(h.dir, 'author-ok'), diagnosticsDir: path.join(h.dir, 'diag-ok') },
    statusReview: { storeRelative: 'temp/status-review-ok' },
    workRound: { ...h.config.workRound, stateDir: path.join(h.dir, 'ws-state-ok') },
    pluginControls: true,
    pluginDefaultsPath: defaultsFile,
  }
  const retry = h.ctx.plugin(bundle, goodConfig)
  h.fibers.push(retry)
  await retry.await()
  const api2 = h.ctx.get(bundle.serviceName(await fs.realpath(h.ws)))
  assert.ok(api2)
  await api2.ready()
  assert.notStrictEqual(api2, api)
  assert.equal(api2.plugins.isEnabled('plan-author', h.wsAgent.session.id), true)
  assert.equal(api2.plugins.isEnabled('status-review', h.wsAgent.session.id), false)
  assert.equal(api.isPluginEnabled('plan-author', h.wsAgent), false)
  assert.equal(api2.isPluginEnabled('plan-author', h.wsAgent), true)
  assert.equal(hash(await fs.readFile(stateFile)), stateBefore)
  // 旧封装的后续卸载只回收旧实例，不影响新封装。
  await fiber.dispose()
  assert.strictEqual(h.ctx.get(bundle.serviceName(await fs.realpath(h.ws))), api2)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.equal(api2.plugins.isEnabled('plan-author', h.wsAgent.session.id), true)
  assert.deepEqual(h.definitions.get('session-ws').map(t => t.name).sort(),
    ['propose_experiment_plan', 'report_experiment_outcome', 'submit_topic_report', 'work_round', 'workspace_plugins'])
  assert.equal(hash(await fs.readFile(stateFile)), stateBefore)
})

test('初始化早期失败只回收本次封装，状态、父服务与全局观察者不变，可重新挂载', async t => {
  const h = await fixture(t)
  const setup = "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.executescript(\"CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT); CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL);\"); c.commit(); c.close()"
  assert.equal(spawnSync(python, ['-X', 'utf8', '-B', '-c', setup, h.config.databasePath], { stdio: 'inherit', shell: false }).status, 0)
  const stateFile = path.join(h.ws, '.autoresearch', 'plugin-switches.json')
  await fs.mkdir(path.dirname(stateFile), { recursive: true })
  const stateText = JSON.stringify({ schema: 'workspace-plugin-switches/v1', frozenDefaults: {}, workspace: { 'status-review': false } }, null, 2) + '\n'
  await fs.writeFile(stateFile, stateText, 'utf8')
  const stateBefore = hash(await fs.readFile(stateFile))
  const globalObserver = { version: 'global-fixture', questionHandoffApi: '1' }
  const globalFiber = h.ctx.plugin({ name: 'global-observer-fixture', apply(parent) { parent.provide('goalObserver', globalObserver) } })
  h.fibers.push(globalFiber)
  await globalFiber.await()
  const earlyConfig = {
    ...h.config,
    components: ['plan-author', 'status-review', 'work-round'],
    planAuthor: { stateDir: path.join(h.dir, 'author-early'), diagnosticsDir: path.join(h.dir, 'diag-early') },
    statusReview: { storeRelative: 'temp/status-review-early' },
    workRound: { ...h.config.workRound, stateDir: path.join(h.dir, 'ws-state-early') },
    pluginControls: true,
    installationNonce: '0'.repeat(32),
  }
  const failed = h.ctx.plugin(bundle, earlyConfig)
  h.fibers.push(failed)
  await assert.rejects(failed.await(), /installation: invalid scope/)
  assert.equal(h.ctx.get('workspaceHost', false), undefined)
  assert.equal(h.ctx.get(bundle.serviceName(await fs.realpath(h.ws)), false), undefined)
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.deepEqual(h.definitions.get('session-main').map(tool => tool.name), ['work_round'])
  assert.equal(h.guards.size, 1)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.strictEqual(h.ctx.get('goalObserver'), globalObserver)
  assert.equal(hash(await fs.readFile(stateFile)), stateBefore)
  const goodConfig = { ...earlyConfig }
  delete goodConfig.installationNonce
  const { api } = await h.add(goodConfig)
  await api.ready()
  assert.ok(h.definitions.get('session-ws').some(tool => tool.name === 'workspace_plugins'))
  assert.equal(hash(await fs.readFile(stateFile)), stateBefore)
})

test('ready 失败时清理失败随原错误上抛，不宣称已恢复，清理后可重新挂载', async t => {
  const h = await fixture(t)
  const globalObserver = { version: 'global-fixture', questionHandoffApi: '1' }
  const globalFiber = h.ctx.plugin({ name: 'global-observer-fixture', apply(parent) { parent.provide('goalObserver', globalObserver) } })
  h.fibers.push(globalFiber)
  await globalFiber.await()
  const slot = bundle.serviceName(await fs.realpath(h.ws))
  let failCleanup = false
  const wrapped = {
    name: bundle.name,
    inject: bundle.inject,
    apply(ctx, config) {
      const realProvide = ctx.provide.bind(ctx)
      const patched = ctx.extend({
        provide(name, value, check) {
          const dispose = realProvide(name, value, check)
          if (name !== 'workspaceHost') return dispose
          return async () => {
            if (failCleanup) throw new Error('fixture cleanup failure: workspaceHost')
            return dispose()
          }
        },
      })
      return bundle.apply(patched, config)
    },
  }
  const badConfig = {
    ...h.config,
    workRound: { ...h.config.workRound, stateDir: path.join(h.dir, 'ws-state-cleanup-fail'), attestKey: 'too-short' },
  }
  const fiber = h.ctx.plugin(wrapped, badConfig)
  h.fibers.push(fiber)
  await fiber.await()
  const api = h.ctx.get(slot)
  assert.ok(api)
  failCleanup = true
  await assert.rejects(api.ready(), error => {
    assert.equal(error?.name, 'AggregateError')
    assert.equal(error.errors?.length, 2)
    assert.match(error.errors[0]?.message ?? '', /拿不到持久压缩确认密钥|attestKey/)
    assert.match(error.errors[1]?.message ?? '', /fixture cleanup failure: workspaceHost/)
    assert.match(error.message, /回收失败/)
    return true
  })
  // 清理失败不能假装恢复：未释放的服务仍在，旧引用拒绝，其它服务不被回收。
  assert.ok(h.ctx.get('workspaceHost', false))
  assert.equal(h.ctx.get(slot, false), undefined)
  await assert.rejects(api.ready(), /已卸载|旧引用/)
  assert.equal(api.isPluginEnabled('work-round', h.wsAgent), false)
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.deepEqual(h.definitions.get('session-main').map(tool => tool.name), ['work_round'])
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.strictEqual(h.ctx.get('goalObserver'), globalObserver)
  failCleanup = false
  await fiber.dispose()
  assert.equal(h.ctx.get('workspaceHost', false), undefined)
  const { api: api2 } = await h.add(h.config)
  await api2.ready()
  assert.notStrictEqual(api2, api)
  assert.ok(api2.isPluginEnabled('work-round', h.wsAgent))
})

test('ready 初次失败与卸载并发时只回收本封装一次，可重新挂载', async t => {
  const h = await fixture(t)
  const globalObserver = { version: 'global-fixture', questionHandoffApi: '1' }
  const globalFiber = h.ctx.plugin({ name: 'global-observer-fixture', apply(parent) { parent.provide('goalObserver', globalObserver) } })
  h.fibers.push(globalFiber)
  await globalFiber.await()
  const fiber = h.ctx.plugin(bundle, {
    ...h.config,
    workRound: { ...h.config.workRound, stateDir: path.join(h.dir, 'ws-state-race'), attestKey: 'too-short' },
  })
  h.fibers.push(fiber)
  await fiber.await()
  const slot = bundle.serviceName(await fs.realpath(h.ws))
  const api = h.ctx.get(slot)
  assert.ok(api)
  const [readyResult, disposeResult] = await Promise.allSettled([api.ready(), fiber.dispose()])
  assert.equal(readyResult.status, 'rejected')
  assert.equal(disposeResult.status, 'fulfilled')
  assert.equal(h.ctx.get(slot, false), undefined)
  assert.equal(h.ctx.get('workspaceHost', false), undefined)
  assert.equal(h.definitions.get('session-ws').length, 0)
  assert.deepEqual(h.definitions.get('session-main').map(tool => tool.name), ['work_round'])
  assert.equal(h.guards.size, 1)
  assert.strictEqual(h.ctx.get('workRound'), h.original)
  assert.strictEqual(h.ctx.get('goalObserver'), globalObserver)
  const { api: api2 } = await h.add(h.config)
  await api2.ready()
  assert.ok(api2.isPluginEnabled('work-round', h.wsAgent))
})

test('封装复用真实便携绑定读取器：SQLite 哈希不变，交接即时生效，不回退到旧项目库', async t => {
  const h = await fixture(t)
  const database = h.config.databasePath
  const setup = "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.executescript(\"CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT); CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL); INSERT INTO topics VALUES('fixture','active',2,2,'session-ws'); INSERT INTO topic_sessions VALUES('fixture','session-ws',2,'open',NULL);\"); c.commit(); c.close()"
  assert.equal(spawnSync(python, ['-X', 'utf8', '-B', '-c', setup, database], { stdio: 'inherit', shell: false }).status, 0)
  const { api } = await h.add(h.config)
  const before = hash(await fs.readFile(database))
  assert.deepEqual(api.boundTopics('session-ws'), [{ id: 'fixture', generation: 2, session_id: 'session-ws' }])
  assert.deepEqual(api.boundTopics('session-main'), [])
  assert.equal(hash(await fs.readFile(database)), before)
  assert.equal((await fs.readdir(h.ws)).some(name => name.endsWith('-wal') || name.endsWith('-shm')), false)
  assert.equal(spawnSync(python, ['-X', 'utf8', '-B', '-c', "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute(\"UPDATE topic_sessions SET status='closed'\"); c.commit(); c.close()", database], { stdio: 'inherit', shell: false }).status, 0)
  assert.deepEqual(api.boundTopics('session-ws'), [])
})


async function boundFixture(ws) {
  const { DatabaseSync } = await import('node:sqlite')
  const databasePath = path.join(ws,'.autoresearch','runtime.sqlite3')
  await fs.mkdir(path.dirname(databasePath),{recursive:true})
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT);
      CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL);
      INSERT INTO topics VALUES ('demo','active',1,1,'session-ws');
      INSERT INTO topic_sessions VALUES ('demo','session-ws',1,'open',NULL);`)
  } finally { db.close() }
  return databasePath
}

test('保留已有观察者：不重复挂载、不抢提问、隔离修复入口，旧项目不变', async t => {
  const h = await fixture(t)
  const {ctx, ws, definitions} = h
  const route = {provider:'fixture',model:'offline'}
  const config = {...h.config, pluginControls:true, databasePath:await boundFixture(ws),
    components:['plan-author','status-review','communication','tool-catalog','framework-repair','work-round'],
    externalObserver:{...route,rootSessionIds:['session-ws']}, frameworkRepair:{agentOptions:route},
    planAuthor:{stateDir:path.join(h.dir,'author'),diagnosticsDir:path.join(h.dir,'diagnostics')}}
  await assert.rejects(bundle.apply(ctx, config), /external observer service missing/)
  const legacy = {version:'legacy'}
  ctx.provide('goalObserver',legacy)
  ctx.provide('frameworkRepair',legacy)
  ctx.provide('sessionProjections',{register:()=>()=>{}})
  ctx.provide('systemPrompt',{section:()=>()=>{}})
  await assert.rejects(bundle.apply(ctx,{...config,components:[...config.components,'goal-observer']}),/incompatible external/)
  const {fiber,api}=await h.add(config)
  assert.equal(api.observerEligible('session-ws'),false)
  assert.equal(api.plugins.state('session-ws').observed.externalObserver.questionBridgeInstalled,false)
  assert.deepEqual(definitions.get('session-ws').map(x=>x.name).sort(),['propose_experiment_plan','report_experiment_outcome','request_plan_audit','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','work_round','workspace_framework_repair','workspace_plugins'])
  const tools = definitions.get('session-ws')
  const packet = await ctx.waterfall('system-prompt/assemble', {}, {agent:h.wsAgent}, async()=>({tools,sections:[]}))
  const routing = packet.sections.find(s=>s.name==='workspace-research-routing').text
  assert.match(routing,/按需用 propose_experiment_plan.*独立作者.*设计机制.*比较方案.*转向/)
  assert.match(routing,/简单诊断可自行处理.*不必每轮委托.*完整可审/)
  assert.match(routing,/begin 或 finish.*research_link.*workflow_id、version、experiment、stage.*立即用 report_experiment_outcome/)
  assert.match(routing,/research_informal.*prototype、exploration、trial.*不得与 research_link 同传/)
  assert.doesNotMatch(routing,/finish 必须带 research_link|轻量对话/)
  assert.match(routing,/request_plan_audit.*待审问题.*按风险/)
  const repair = packet.tools.find(t=>t.name==='workspace_framework_repair').description
  assert.match(repair,/按证据做最小排查.*(?:可核查的新依据|新的可核查线索).*reuse_hint.*重复线索不触发续接/)
  assert.equal(definitions.get('session-child').length,0)
  assert.equal(definitions.get('session-main').length,1)
  assert.equal(definitions.get('session-outside').length,0)
  await fiber.dispose()
  assert.equal(ctx.get('goalObserver'),legacy)
  assert.equal(ctx.get('frameworkRepair'),legacy)
  assert.equal(ctx.get('workRound'),h.original)
  assert.equal(definitions.get('session-ws').length,0)
})


for (const requested of [false,true]) test(`六件父路由：${requested?'A 切 B':'首次请求前'}，截取三角色实际派工`,async t=>{
  const h=await fixture(t)
  const {ctx,ws,wsAgent:agent,definitions}=h
  const fixed={provider:'fixed',model:'stale'}, created={provider:'created',model:'initial'}, b={provider:'B',model:'model-b'}
  const events=[],calls=[]
  let current=requested?{provider:'A',model:'model-a'}:undefined
  agent.options=created
  agent.session.requestHeader=()=>current?{config:current}:undefined
  agent.session.ownEvents=agent.session.snapshotEvents=()=>events
  agent.steer=()=>{}
  ctx.provide('goalObserver',{version:'existing'})
  ctx.provide('sessionProjections',{register:()=>()=>{}})
  ctx.provide('systemPrompt',{section:()=>()=>{}})
  ctx.subagents.startContinuable=spec=>{
    calls.push({label:spec.label,route:spec.request.agentOptions})
    throw new Error('offline-stop-before-model')
  }
  const write=async (name,text)=>{const file=path.join(ws,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,text)}
  await write('AutoDL实验/实验分析/topics/demo/STATUS.md','# demo\n## §1 要求\n隔离测试\n')
  await write('AutoDL实验/框架/SCRIBE_STATUS_PROMPT.md','夹具作业书')
  await write('AutoDL实验/框架/roles/scribe.md','夹具角色说明')
  await write('input.md','离线路由测试')
  const {fiber}=await h.add({...h.config,pluginControls:true,databasePath:await boundFixture(ws),
    components:['tool-catalog','communication','framework-repair','plan-author','status-review','work-round'],
    externalObserver:{...fixed,rootSessionIds:[agent.id]},frameworkRepair:{agentOptions:fixed},
    planAuthor:{stateDir:path.join(h.dir,'author'),diagnosticsDir:path.join(h.dir,'diagnostics')}})
  if(requested)current=b
  const tools=new Map(definitions.get(agent.id).map(tool=>[tool.name,tool]))
  const exec={agent,signal:new AbortController().signal}
  const push=(type,data)=>events.push({type,data,seq:events.length+1,time:Date.now()})
  push('user/message',{role:'user',id:'focus-1',source:{kind:'user'},content:[{type:'text',text:'核对离线路由'}]})
  push('assistant/message',{message:{content:[{type:'text',text:'正在检查。'}]}})
  await ctx.parallel('agent/turn-stopping',exec)
  try {await tools.get('submit_topic_report').execute({topic:'demo',summary:'本次仅验证离线派工',evidence_paths:['input.md'],force_full:false},exec)}catch(e){t.diagnostic('scribe: '+e.message)}
  const repair=await tools.get('workspace_framework_repair').execute({action:'submit',scope:'kernel/hosts/dsh/plugins/framework-repair',original_operation:'python -B demo.py',error_output:'Exit code: 2'},exec)
  t.diagnostic(JSON.stringify({requested,fixed,calls,repair:JSON.parse(repair).code}))
  assert.equal(calls.length,3)
  assert.match(calls[0].label,/关注/);assert.match(calls[1].label,/报告/);assert.match(calls[2].label,/修复/)
  for(const {route} of calls)assert.deepEqual(route,requested?b:created)
  await fiber.dispose()
})
