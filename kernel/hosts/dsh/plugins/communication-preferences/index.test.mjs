import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import * as plugin from './index.mjs'
const cfg = { guidelines: 'GENERAL_STYLE', example: 'FALLBACK_STYLE', scenarios: [
  { match: ['题单'], example: 'SPECIFIC_STYLE' }, { match: ['故障'], example: 'OTHER_STYLE' },
] }

test('Only a live root receives one relevant example, never the request text', () => {
  let section
  const agent = { id: 'a', session: { header: { cwd: process.cwd() }, snapshotEvents: () => [
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{type:'text', text:'题单 SECRET'}] } },
  ] } }
  const ctx = { agents: { roots: () => [agent], get: () => agent }, effect: cb => cb(), systemPrompt: {section: s => { section = s }} }
  plugin.apply(ctx, cfg)
  const run = () => section.text({ agent })
  assert.match(run(), /SPECIFIC_STYLE/)
  assert.doesNotMatch(run(), /SECRET|OTHER_STYLE|FALLBACK_STYLE/)
  assert.equal(section.text({agent: {...agent}}), '')
  for (const extra of [{origin:'subagent'}, {parentSession:'leader'}, {delegationDepth:1}]) {
    agent.session.header = {cwd:process.cwd(), ...extra}; assert.equal(run(), '')
  }
  agent.session.header = {cwd:process.cwd()}
  plugin.apply(ctx, {...cfg, workspaces:[{root:process.cwd(),enabled:false}]})
  assert.equal(run(), '')
  plugin.apply(ctx, {...cfg, workspaces:[{root:process.cwd(),example:'LOCAL',scenarios:[]}]})
  assert.match(run(), /LOCAL/)
  assert.doesNotMatch(run(), /SPECIFIC_STYLE/)
  assert.equal(plugin.render({}, ''), '')
  assert.equal(plugin.render({ ...cfg, enabled:false }, '题单'), '')
})

const sdk = process.env.AUTORESEARCH_DSH_ROOT
test('DSH assembles a different system message on each turn and removes it on unload', {skip:!sdk}, async () => {
  const load = k => import(pathToFileURL(path.join(sdk,k,'lib/index.js')).href)
  const { Context } = await load('vendor/cordis')
  const { mountAgentLoopTestDependencies } = await load('packages/test-support/agent-loop-testkit')
  const { LlmAdapter } = await load('packages/llm/llm')
  const loop = await load('packages/core/agent-loop')
  const ctx = new Context(), packets = []
  class Offline extends LlmAdapter {
    async *stream(opts) {
      packets.push(JSON.stringify(opts.messages.filter(m=>m.role==='system')))
      yield {type:'block-start',index:0,blockType:'text'}
      yield {type:'text-delta',index:0,text:'OK'}
      yield {type:'block-end',index:0,block:{type:'text',text:'OK'}}
      yield {type:'usage',usage:{inputTokens:1,outputTokens:1}}
      yield {type:'finish',reason:{kind:'stop'}}
    }
  }
  try {
    await mountAgentLoopTestDependencies(ctx)
    await ctx.plugin(loop.default,{agents:[]})
    ctx.llm.registerAdapter(['offline'],new Offline())
    const fiber = ctx.plugin(plugin,cfg); await fiber.await()
    const agent = await ctx.agentLoop.create('session-'+randomUUID(),{provider:'offline',model:'offline'},{cwd:process.cwd()})
    const turn = async text => {
      agent.followup({id:randomUUID(),role:'user',source:{kind:'user'},content:[{type:'text',text}]})
      await agent.whenIdle()
    }
    await turn('当前题单'); await turn('简单问题'); await fiber.dispose(); await turn('故障')
    assert.equal(packets.length,3)
    assert.match(packets[0], /SPECIFIC_STYLE/)
    assert.match(packets[1], /FALLBACK_STYLE/)
    assert.doesNotMatch(packets[1], /SPECIFIC_STYLE/)
    assert.doesNotMatch(packets[2], /_STYLE/)
  } finally { await ctx.fiber.dispose() }
})
