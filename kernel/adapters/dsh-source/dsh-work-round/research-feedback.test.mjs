// GENERATED-BY: DSH 工作轮子会话；LAST-EDIT: 首版。
// ORIGIN: work-round and plan-author offline fixtures.
// PURPOSE: 本目录独立临时工程验证研究反馈；不依赖真实 profile、专题、Python 或网络。
// CUMULATIVE-DELTA: 真实 Host 参数及回执、异步投递、冷启动、任期和幂等回归。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { apply } from './index.mjs'
import { normalizeRequest, sha256Text } from './core.mjs'

const link = { workflow_id: 'workflow-1', version: 'v1', experiment: '对照实验', stage: 'milestone' }
const binding = { topic: 't', generation: 1, workspace: 'ws' }
const begin = { action: 'begin', work_type: 'research', exp: 'exp', workline: 'line' }
const finish = { action: 'finish', round_id: 'r', exp: 'exp', verdict: 'ended_unmet', summary: '本轮未达标' }
const call = (seq, callId, args) => ({ seq, type: 'tool/call', data: { name: 'work_round', callId, arguments: JSON.stringify(args) } })
const result = (seq, toolCallId, text) => ({ seq, type: 'tool/result', data: { message: { toolCallId, isError: false, content: [{ type: 'text', text }] } } })
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(import.meta.dirname, '.feedback-test-'))
  t.after(async () => {
    assert.equal(path.dirname(await fs.realpath(root)), await fs.realpath(import.meta.dirname))
    assert.ok(path.basename(root).startsWith('.feedback-test-'))
    await fs.rm(root, { recursive: true, force: true })
  })
  return root
}
async function host(root, events, onResearchFinished, generation = 1, compactionRetryDelayMs = 0, scope = binding) {
  let tool, prompt, scopes = 0
  const hooks = {}
  const agent = { session: { id: 's', header: { cwd: root }, snapshotEvents: () => events, surface: { nodes: [1, 3] } },
    ctx: { inject(_, fn) { fn({ tools: { register: x => { tool = x } }, systemPrompt: { section: x => { prompt = x } } }); return {} } } }
  const ctx = { on: (name, fn) => { hooks[name] = fn }, agents: { roots: () => [agent], list: () => [agent] },
    tools: { guard() {} }, effect() {}, provide() {} }
  await apply(ctx, { projectRoot: root, stateDir: root, preflightStatus: false, compactionRetryDelayMs, onResearchFinished,
    resolveAuthorBinding: async () => ({ ...scope, generation }) }, {
    defineTool: t => t, boundTopics: async () => { scopes++; return [] },
    runPython: async ({ argv }) => ({ response: argv[0] === 'begin' ? { ok: true, round_id: 'r', state: 'open' }
      : { ok: true, round_id: 'r', state: 'finished_awaiting_compaction', compaction: { pending: true, required: true, request_id: 'req' } } }),
  })
  return { agent, prompt, scopes: () => scopes,
    async run(args, id) { events.push(call(events.length, id, args)); return tool.execute(args, { agent, callId: id }) },
    step: () => hooks['agent/pre-step']({ agent }, async () => {}), idle: () => hooks['agent/status']({ agent, status: 'idle' }) }
}
const record = root => fs.readFile(path.join(root, 'research-feedback', sha256Text('s'), `${sha256Text('r')}.json`), 'utf8').then(JSON.parse)

test('拒绝额外字段、无效版本、非正式与绑定并用；兼容旧参数', () => {
  for (const extra of [{ stage: 'trial' }, { version: 1 }, { session_id: 'spoof' }, { experiment: '' }]) {
    assert.throws(() => normalizeRequest('finish', { ...finish, research_link: { ...link, ...extra } }))
  }
  assert.throws(() => normalizeRequest('begin', { ...begin, research_link: link, research_informal: 'prototype' }))
  assert.equal(normalizeRequest('finish', finish).researchLink, undefined)
})

test('只在配对成功后持久投递，未决钩子不阻塞压缩，重启不重复', async t => {
  const root = await fixture(t), events = [], calls = []
  const hold = Promise.withResolvers()
  const h = await host(root, events, async item => { calls.push(item); return hold.promise })
  const opened = await h.run(begin, 'b')
  assert.match(JSON.parse(opened).research_hint, /prototype/)
  assert.match(h.prompt.text({ agent: h.agent }), /research_link/)
  events.push(result(1, 'b', opened))
  const receipt = await h.run({ ...finish, research_link: link }, 'f')
  await h.step()
  assert.equal(calls.length, 0)
  const before = h.scopes()
  events.push(result(3, 'f', receipt))
  await Promise.all([h.step(), h.idle()])
  assert.ok(h.scopes() > before)
  assert.equal((await record(root)).status, 'pending')
  assert.deepEqual(calls, [{ agent: h.agent, link, roundId: 'r', exp: 'exp', summary: finish.summary,
    evidenceSha256: JSON.parse(receipt).pending.evidence_sha256, finishBinding: binding }])
  hold.resolve()
  await t.waitFor(async () => assert.equal((await record(root)).status, 'delivered'))
  await host(root, events, x => calls.push(x))
  assert.equal(calls.length, 1)
})

test('冷启动补记 begin 关联；拒绝错误回执、篡改摘要、跨任期投递；失败重启后可无历史补发', async t => {
  const root = await fixture(t), events = [], calls = []
  const h = await host(root, events)
  events.push(result(1, 'b', await h.run({ ...begin, research_link: { ...link, stage: 'final' } }, 'b')))
  const receipt = await h.run(finish, 'f')
  const bad = result(3, 'f', receipt)
  bad.data.message.isError = true
  await host(root, [...events, bad], x => calls.push(x))
  await host(root, [...events, result(3, 'f', receipt.replace(finish.summary, '伪造'))], x => calls.push(x))
  await assert.rejects(record(root), { code: 'ENOENT' })
  events.push(result(3, 'f', receipt))
  await host(root, events, x => calls.push(x), 2)
  assert.equal((await record(root)).status, 'pending')
  assert.equal(calls.length, 0)
  await host(root, [], () => { throw new Error('offline') })
  await t.waitFor(async () => assert.match(await fs.readFile(path.join(root, 'events.jsonl'), 'utf8'), /offline/))
  await host(root, [], x => calls.push(x))
  await t.waitFor(async () => assert.equal((await record(root)).status, 'delivered'))
  assert.equal(calls[0].link.stage, 'final')
})

test('成功轮核对真实工具证据；退避不阻断补记，暂停回执不触发', async t => {
  const root = await fixture(t), events = [], calls = []
  const h = await host(root, events, x => calls.push(x), 1, 60000)
  events.push(result(1, 'b', await h.run(begin, 'b')))
  const proof = call(2, 'proof', {})
  proof.data.name = 'pwsh'
  events.push(proof, result(3, 'proof', 'PASS'))
  const args = { ...finish, research_link: link, verdict: 'success',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'proof', tool: 'pwsh', code: 'PASS' }] }
  const text = await h.run(args, 'f')
  await h.step()
  const paused = JSON.parse(text)
  paused.verdict = 'paused'
  await host(root, [...events.slice(0, 4), call(4, 'f', { ...args, verdict: 'paused', pause_reason: '停机' }), result(5, 'f', JSON.stringify(paused))], x => calls.push(x))
  await assert.rejects(record(root), { code: 'ENOENT' })
  events.push(result(5, 'f', text))
  await h.idle()
  await t.waitFor(async () => assert.equal((await record(root)).status, 'delivered'))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].evidenceSha256, JSON.parse(text).evidence.sha256)
})

test('普通修复和明确非正式阶段不生成反馈', async t => {
  for (const extra of [{ work_type: 'framework_repair' }, { research_informal: 'prototype' }]) {
    const root = await fixture(t), events = [], calls = []
    const h = await host(root, events, x => calls.push(x))
    const opened = await h.run({ ...begin, ...extra }, 'b')
    assert.equal(JSON.parse(opened).research_hint, undefined)
    events.push(result(1, 'b', opened))
    events.push(result(3, 'f', await h.run(finish, 'f')))
    await h.step()
    await assert.rejects(record(root), { code: 'ENOENT' })
    assert.equal(calls.length, 0)
  }
})

test('跨插件闭环：配对工作轮结束 → 真实待办 → 回传并消除待办 → 新方案沿用原作者', async t => {
  const root=await fixture(t),events=[],scope={...binding,workspace:root}
  const {createFeedbackLedger}=await import('../../../hosts/dsh/plugins/plan-author/ledger.mjs')
  const {apply:authorApply}=await import('../../../hosts/dsh/plugins/plan-author/index.mjs')
  const {default:defineTool}=await import('../../../hosts/dsh/plugins/plan-author/test-define-tool.mjs')
  const {createHost,defaultPlan}=await import('../../../hosts/dsh/plugins/plan-author/testing-fixture.mjs')
  const resolveAuthorBinding=async a=>a.session.id==='s'?scope:null
  const ledger=createFeedbackLedger({projectRoot:root,resolveAuthorBinding})
  const h=await host(root,events,ledger.onResearchFinished,1,0,scope)
  const author=createHost({root,parentId:'s',planFor(prompt){
    if(!prompt.startsWith('这是上一轮研究反馈'))return defaultPlan(prompt)
    const {args,id}=JSON.parse(prompt.split('\n').at(-1))
    return {id,learning:[args.analysis],implications:['复测覆盖率'],revisions:[],unresolved:[],disagreements:[]}
  }})
  await authorApply(author.ctx,{enabled:true,projectRoot:root,diagnosticsDir:path.join(root,'diag'),stateDir:path.join(root,'authors'),resolveAuthorBinding,feedbackLedger:ledger,checkAuthorPending:ledger.checkAuthorPending},{defineTool,continuationSdk:author.sdk})
  const agent=author.parent, exec={agent,signal:new AbortController().signal}
  const design=async workflow_id=>{const a=author.args({outcomes:[],review_feedback:[]});a.design.workflow_id=workflow_id;return JSON.parse(await author.tool().execute(a,exec))}
  await design(link.workflow_id)
  events.push(result(1,'b',await h.run(begin,'b')))
  events.push(result(3,'f',await h.run({...finish,research_link:link},'f')))
  await h.step();await t.waitFor(async()=>assert.equal((await record(root)).status,'delivered'))
  const remind=()=>ledger.checkAuthorPending({binding:scope,agent,reminderOnly:true})
  assert.match(await remind(),/workflow-1/);await assert.rejects(design('workflow-2'),/FEEDBACK_PENDING/)
  const report={workflow_id:link.workflow_id,version:'v1',round_id:'r',result:'inconclusive',observations:'覆盖不足',analysis:'缺少独立样本',conclusions:'效果未知',evidence:'test-run'}
  const reportTool=author.definitions.get('report_experiment_outcome')
  const receipt=JSON.parse(await reportTool.execute(report,exec));assert.equal(receipt.turn,2)
  assert.equal(await remind(),'');await design('workflow-2')
  assert.equal(author.starts.length,1);assert.equal(author.sendCalls.length,2);assert.match(author.sendCalls[1].prompt,/缺少独立样本/)
  assert.match(await ledger.projectPlan(scope,'s'),/workflow-2/);assert.equal(await ledger.projectPlan({...scope,generation:2},'s'),'')
  const dispose=author.effects[0]?.();if(typeof dispose==='function')await dispose()
})
