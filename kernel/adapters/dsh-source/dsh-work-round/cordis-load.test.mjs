// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。**真实 Cordis Context** 加载回归（不是 fake ctx）：用仓库里真实的
//   `vendor/cordis/lib/index.js` 建 Context，provide agents/tools 服务，按 Cordis 的 plugin 协议加载本插件，
//   验证 `export const inject = ['agents','tools']` 与属性访问（ctx.tools.guard / ctx.agents）在真实
//   「cannot get property without inject」规则下能通过、工具真的注册、服务真的 provide、dispose 真的释放。
// PURPOSE: 回答「真实宿主里 inject 够不够、会不会被 Cordis 拒绝」这类只在真 Context 才暴露的问题。
// ORIGIN: vendor/cordis/lib/index.js（property getter 的 inject 检查）；packages/core/tools（tools.guard 契约）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import fss from 'node:fs'
import { pathToFileURL } from 'node:url'

/** 找真实 Cordis 模块。 */
async function loadCordis() {
  const candidates = [
    process.env.CORDIS_MODULE,
    '<LOCAL_ROOT>/vendor/cordis/lib/index.js',
    path.join(process.env.USERPROFILE ?? '', '.dsh/profiles/node_modules/@deepseek-ai/cordis/lib/index.js'),
  ].filter(value => typeof value === 'string' && value !== '')
  const reasons = []
  for (const candidate of candidates) {
    try {
      const module = await import(pathToFileURL(candidate).href)
      if (typeof module.Context !== 'function') { reasons.push(`${candidate}: 没有 Context`); continue }
      return module
    } catch (error) {
      reasons.push(`${candidate}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(`需要真实 @deepseek-ai/cordis：${reasons.join('；')}`)
}

test('真实 Cordis Context 加载：inject 声明够用、工具注册、服务 provide、dispose 可释放', async () => {
  const cordis = await loadCordis()
  const plugin = await import('./index.mjs')
  const profileDir = path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-cordis-'))
  const projectRoot = path.join(dir, 'proj')
  await fs.mkdir(path.join(projectRoot, 'AutoDL实验', 'tool'), { recursive: true })
  await fs.writeFile(path.join(projectRoot, 'AutoDL实验', 'tool', 'work_round.py'), '# stub\n', 'utf8')

  const registered = []
  const guards = []
  const sections = []
  const events = [
    { seq: 0, time: 0, type: 'system/message', data: { turn: 1, step: 1, message: { role: 'system', content: [{ type: 'text', text: 'sys' }] } } },
  ]
  const agent = {
    session: {
      id: 'session-cordis1',
      header: { origin: 'user', delegationDepth: 0, cwd: projectRoot },
      snapshotEvents: () => events,
      surface: { nodes: [] },
    },
    ctx: {
      inject: (_deps, fn) => {
        fn({
          tools: { register: definition => { registered.push(definition); return () => {} } },
          systemPrompt: { section: section => sections.push(section) },
        })
        return { dispose: async () => {} }
      },
    },
  }

  const ctx = new cordis.Context()
  ctx.provide('agents', { roots: () => [agent], list: () => [agent] })
  ctx.provide('tools', {
    guard: fn => { guards.push(fn); return () => { guards.splice(guards.indexOf(fn), 1) } },
    register: definition => { registered.push(definition); return () => {} },
  })

  const fiber = ctx.plugin(plugin, {
    projectRoot, stateDir: path.join(dir, 'state'), diagnosticsDir: path.join(dir, 'diag'),
    profileDir, preflightStatus: false,
  })
  // 等插件 fiber 真正激活（真实 Cordis 是异步的）
  for (let i = 0; i < 100 && registered.length === 0; i += 1) await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(registered.length, 1, '真实 Context 下工具必须注册成功（inject 足够）')
  assert.equal(registered[0].name, 'work_round')
  assert.equal(guards.length, 1, '根级守卫必须挂上（由 tools 服务提供）')
  assert.equal(sections.length, 1)
  // loaded.json 真的落盘（无模型探针）：插件末尾异步写，等文件出现（最多 2s）
  const loadedPath = path.join(dir, 'diag', 'loaded.json')
  for (let i = 0; i < 100; i += 1) {
    if (await fs.access(loadedPath).then(() => true, () => false)) break
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  const loaded = JSON.parse(await fs.readFile(loadedPath, 'utf8'))
  assert.equal(loaded.tool, 'work_round')
  assert.equal(loaded.compactionCapability, 'missing-incremental')
  assert.equal(loaded.incremental.usable, false)
  assert.equal(loaded.attest.keyMaterialLogged, false, 'loaded.json 不能写密钥材料')
  assert.equal(loaded.policy.nonShrinkingPolicy.includes('IncrementalCompactionNoShrinkError'), true)
  // 守卫在缺 compaction 时只拦 work_round begin；其它工具放行
  const reason = guards[0]({ name: 'pwsh', arguments: { command: 'autodl.ps1 power_off' }, agent })
  assert.equal(reason, undefined)
  // dispose：服务撤销、守卫释放（不残留导致重复注册）
  await fiber.dispose()
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(ctx.get('workRound'), undefined, 'dispose 后服务必须撤销')
  assert.equal(guards.length, 0, 'dispose 后守卫必须释放')
})

test('真实 Cordis + 真实 built incrementalModule：helper 直接读 ctx.tokenMeter/llm/sessions 不触发 without-inject', async () => {
  const cordis = await loadCordis()
  const plugin = await import('./index.mjs')
  const realHelperPath = '<LOCAL_ROOT>/packages/compaction/compaction-basic/lib/index.js'
  const helper = await import(pathToFileURL(realHelperPath).href).catch(() => undefined)
  assert.ok(helper !== undefined && typeof helper.runIncrementalCompaction === 'function',
    '需要真实 built compaction-basic.runIncrementalCompaction（兄弟重建后应存在）')

  const meterCalls = []
  const fakeLlm = { resolveModelInfo: async () => { throw new Error('probe: llm reached') } }
  const fakeTokenMeter = { measure: () => { meterCalls.push(1); return { tokens: 10 } } }
  const fakeSessions = { flush: async () => true }
  const ctx = new cordis.Context()
  ctx.provide('llm', fakeLlm)
  ctx.provide('tokenMeter', fakeTokenMeter)
  ctx.provide('sessions', fakeSessions)

  // 经真实 Cordis 取服务组装的外观 ctx：属性读取不经过 inject 检查
  const helperCtx = plugin.buildHelperContext(ctx)
  assert.equal(helperCtx.tokenMeter, fakeTokenMeter)
  assert.equal(helperCtx.llm, fakeLlm)
  assert.equal(helperCtx.sessions, fakeSessions)
  assert.equal(helperCtx.compaction, undefined, '缺服务读属性也不能抛 without-inject')

  // 用真实 helper 的 turn 路径真的调用一次（服务是 fake，但经真实 Cordis getter 取到）
  const agent = {
    session: { id: 'session-helper1', surface: { nodes: [] }, snapshotEvents: () => [] },
  }
  let error
  try {
    await helper.runIncrementalCompaction({ ctx: helperCtx, agent, end: 5, owner: 'turn' })
  } catch (caught) { error = caught }
  // 只要不是 inject 报错，且 meter 真的被读到（说明 helper 确实拿到了服务）
  assert.ok(!String(error?.message ?? '').includes('without inject'), `不能出现 without inject：${error?.message}`)
  assert.ok(meterCalls.length >= 1 || String(error?.message ?? '').includes('probe:'), 'helper 必须真的读到 tokenMeter/llm（fake 服务）')
})

test('真实 Cordis 上 apply() 的模块兜底路径：把外观 ctx 传给增量 helper（不裸传插件 ctx）', async () => {
  const cordis = await loadCordis()
  const plugin = await import('./index.mjs')
  const dshTools = await import(pathToFileURL('<LOCAL_ROOT>/packages/core/tools/lib/index.js').href)
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-cordis-mod-'))
  const projectRoot = path.join(dir, 'proj')
  await fs.mkdir(path.join(projectRoot, 'AutoDL实验', 'tool'), { recursive: true })
  await fs.writeFile(path.join(projectRoot, 'AutoDL实验', 'tool', 'work_round.py'), '# stub\n', 'utf8')
  const captured = {}
  const modulePath = path.join(dir, 'probe-module.mjs')
  await fs.writeFile(modulePath, [
    'export async function runIncrementalCompaction({ ctx, agent, end, owner, after }) {',
    '  globalThis.__workRoundProbeCapture = { tokenMeter: ctx.tokenMeter, llm: ctx.llm, sessions: ctx.sessions, owner, end, after: after ?? null }',
    '  return { status: "skipped", reason: "empty-surface" }',
    '}',
  ].join('\n'), 'utf8')

  const fakeTokenMeter = { measure: () => ({ tokens: 1 }) }
  const fakeLlm = { resolveModelInfo: async () => ({}) }
  const fakeSessions = { flush: async () => true }
  const events = []
  const registered = []
  const agent = {
    session: {
      id: 'session-mod1',
      header: { origin: 'user', delegationDepth: 0, cwd: projectRoot },
      snapshotEvents: () => events,
      surface: { nodes: [0, 1, 3, 5] },
    },
    ctx: {
      inject: (_deps, fn) => {
        fn({ tools: { register: definition => { registered.push(definition); return () => {} } }, systemPrompt: { section: () => {} } })
        return { dispose: async () => {} }
      },
    },
  }
  const ctx = new cordis.Context()
  ctx.provide('agents', { roots: () => [agent], list: () => [agent] })
  ctx.provide('tools', { guard: () => () => {}, register: () => () => {} })
  ctx.provide('llm', fakeLlm)
  ctx.provide('tokenMeter', fakeTokenMeter)
  ctx.provide('sessions', fakeSessions)
  // 真实 agent.ctx 是作用域 context（有 get）；fixture 里让它代理到真实 Cordis ctx，
  // 这样 helper 的外观 ctx 经 agent 作用域也能读到同一批服务。
  agent.ctx.get = name => ctx.get(name)
  const states = { begin: 0 }
  const runPython = async spec => {
    const command = spec.argv[0]
    if (command === 'begin') {
      states.begin += 1
      return { response: { ok: true, round_id: states.begin === 1 ? 'r1' : 'r2', state: 'open', criteria: [{ id: 'c1', text: 'x' }] } }
    }
    if (command === 'finish') {
      const rid = spec.argv[spec.argv.indexOf('--round-id') + 1]
      return { response: { ok: true, round_id: rid, state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: `req-${rid}` } } }
    }
    if (command === 'status') return { response: { ok: true, pending_compaction: [] } }
    if (command === 'ack-compaction') return { response: { ok: true, acked: [states.round], scope: 'round', trust: 'hmac', hmac_verified: true } }
    return { response: { ok: true } }
  }
  await plugin.apply(ctx, {
    projectRoot, stateDir: path.join(dir, 'state'), diagnosticsDir: path.join(dir, 'diag'),
    profileDir: path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles'),
    preflightStatus: false, compactionRetryDelayMs: 0, incrementalModule: modulePath,
  }, {
    defineTool: dshTools.defineTool, runPython,
    attestKey: 'attest-secret-0123456789', evidenceKey: 'evidence-secret-0123456789',
    statFile: () => ({ exists: false, rel: '', sha256: '', reason: '无' }),
    // 轮末压缩范围门（本项目 + 根会话 + 当前有效专题绑定）：这里注入「已绑定」，专测模块兜底路径本身。
    boundTopics: () => [{ id: 'topic-cordis-mod', generation: 1 }],
  })
  assert.equal(registered.length, 1)
  const tool = registered[0]
  events.push(
    { seq: 0, time: 0, type: 'system/message', data: { turn: 1, step: 1, message: { role: 'system', content: [{ type: 'text', text: 'sys' }] } } },
    { seq: 1, time: 1000, type: 'user/message', data: { turn: 1, step: 1, message: { role: 'user', content: [{ type: 'text', text: 'u' }] } } },
    { seq: 3, time: 3000, type: 'tool/call', data: { turn: 1, step: 1, callId: 'call-begin', name: 'work_round', arguments: JSON.stringify({ action: 'begin', exp: 'e1', workline: 'w1' }) } },
    { seq: 4, time: 4000, type: 'tool/result', data: { turn: 1, step: 1, message: { role: 'toolResult', toolCallId: 'call-begin', content: [{ type: 'text', text: JSON.stringify({ ok: true, round_id: 'r1' }) }], isError: false } } },
    { seq: 5, time: 5000, type: 'tool/call', data: { turn: 1, step: 1, callId: 'call-pwsh', name: 'pwsh', arguments: JSON.stringify({ command: 'x' }) } },
    { seq: 6, time: 6000, type: 'tool/result', data: { turn: 1, step: 1, message: { role: 'toolResult', toolCallId: 'call-pwsh', content: [{ type: 'text', text: 'ALL TESTS PASS' }], isError: false } } },
  )
  const exec = { agent, callId: 'call-finish', signal: new AbortController().signal }
  const receipt = await tool.execute({
    action: 'finish', exp: 'e1', round_id: 'r1', verdict: 'success', summary: 's',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh', code: 'ALL TESTS PASS' }],
  }, exec)
  events.push(
    { seq: 7, time: 7000, type: 'tool/call', data: { turn: 1, step: 1, callId: 'call-finish', name: 'work_round', arguments: '{}' } },
    { seq: 8, time: 8000, type: 'tool/result', data: { turn: 1, step: 1, message: { role: 'toolResult', toolCallId: 'call-finish', content: [{ type: 'text', text: receipt }], isError: false } } },
    { seq: 9, time: 9000, type: 'user/message', data: { turn: 2, step: 1, message: { role: 'user', content: [{ type: 'text', text: 'next' }] } } },
  )
  agent.session.surface = { nodes: [0, 1, 4, 6, 8, 9] }
  await ctx.emit('agent/pre-step', { agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal }, async () => ({ kind: 'enter' }))
  // ⚠️ 真实 Cordis 的 emit 不会等 listener 的异步链走完（安全点是 async）：范围门→摘要→ack 都在 listener 内部，
  // 所以这里轮询等 helper 真的被调用，而不是在 emit 返回的下一个 tick 就断言（会误判「没调用」）。
  for (let i = 0; i < 200; i += 1) {
    if (globalThis.__workRoundProbeCapture !== undefined) break
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  const probe = globalThis.__workRoundProbeCapture
  assert.ok(probe !== undefined, '模块兜底路径必须真的被调用')
  assert.equal(probe.tokenMeter, fakeTokenMeter, 'helper 拿到的必须是经真实 Cordis 取到的服务')
  assert.equal(probe.llm, fakeLlm)
  assert.equal(probe.sessions, fakeSessions)
  assert.equal(probe.owner, 'turn')
  assert.equal(probe.end, 8, 'end 必须是 finish 的配对结果 seq')
})

test('真实 Cordis isolate(compaction) 组：basic 引擎与插件同 scope 才能读到引擎（root 看不到）', async () => {
  const cordis = await loadCordis()
  const plugin = await import('./index.mjs')
  const basic = await import(pathToFileURL('<LOCAL_ROOT>/packages/compaction/compaction-basic/lib/index.js').href)
  const Engine = basic.BasicCompactionEngine ?? basic.default
  assert.equal(typeof Engine, 'function', '需要真实 built BasicCompactionEngine')

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-isolate-'))
  const projectRoot = path.join(dir, 'proj')
  await fs.mkdir(path.join(projectRoot, 'AutoDL实验', 'tool'), { recursive: true })
  await fs.writeFile(path.join(projectRoot, 'AutoDL实验', 'tool', 'work_round.py'), '# stub\n', 'utf8')

  const fakeTokenMeter = { measure: () => ({ tokens: 1 }) }
  const fakeLlm = { resolveModelInfo: async () => ({}) }
  const fakeSessions = { flush: async () => true }
  const registered = []
  const agent = {
    session: {
      id: 'session-isolate1',
      header: { origin: 'user', delegationDepth: 0, cwd: projectRoot },
      snapshotEvents: () => [],
      surface: { nodes: [] },
    },
    ctx: {
      inject: (_deps, fn) => {
        fn({ tools: { register: definition => { registered.push(definition); return () => {} } }, systemPrompt: { section: () => {} } })
        return { dispose: async () => {} }
      },
    },
  }
  const ctx = new cordis.Context()
  ctx.provide('agents', { roots: () => [agent], list: () => [agent] })
  ctx.provide('tools', { guard: () => () => {}, register: () => () => {} })
  ctx.provide('llm', fakeLlm)
  ctx.provide('tokenMeter', fakeTokenMeter)
  ctx.provide('sessions', fakeSessions)
  agent.ctx.get = name => ctx.get(name)

  // 与真实 preset 一样：isolate 出 compaction 作用域，basic 与插件都装进这个组。
  const group = ctx.isolate('compaction')
  group.plugin(Engine, { auto: true, thresholdRatio: 1 })
  group.plugin(plugin, {
    projectRoot, stateDir: path.join(dir, 'state'), diagnosticsDir: path.join(dir, 'diag'),
    profileDir: path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles'), preflightStatus: false,
  })
  const loadedPath = path.join(dir, 'diag', 'loaded.json')
  for (let i = 0; i < 150; i += 1) {
    if (registered.length > 0 && fss.existsSync(loadedPath)) break
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  assert.equal(registered.length, 1, '插件必须能在 isolate 组内注册工具')
  assert.equal(ctx.get('compaction'), undefined, 'isolate 组内的服务不能从 root 读到')
  assert.ok(group.get('compaction') !== undefined, '同组里必须能读到 basic 引擎')
  const loaded = JSON.parse(await fs.readFile(loadedPath, 'utf8'))
  assert.equal(loaded.pluginCtxCompactionAvailable, true, '插件作用域里必须能看到 compaction')
  const session = loaded.sessions[0]
  assert.equal(session.compaction.scope, 'plugin-context')
  assert.match(session.compaction.constructorName, /Basic/)
  assert.equal(session.compaction.auto, true, '必须记录原引擎 auto=true')
  assert.equal(session.compaction.thresholdRatio, 1)
  assert.equal(session.incremental.serviceScope, 'plugin-context')
  assert.equal(session.incremental.usable, true)
  assert.deepEqual(session.incremental.helperMissing, [], 'llm/tokenMeter/sessions 都在时不能报缺')
})
