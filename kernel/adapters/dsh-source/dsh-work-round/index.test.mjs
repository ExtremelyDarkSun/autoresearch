// LAST-EDIT: 2026-12-14；区分历史覆盖与正式确认。
// CUMULATIVE-DELTA: 2026-12-14；整体压缩后复核检查点、证据与当前状态，未绑定仍不确认。
// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。Host 接线离线回归（假 ctx + 假 agent + 假 Python 调用面，真实 dsh-tools 校验工具 schema）：
//   ① 工具 schema 用**真实** @deepseek-ai/dsh-tools 的 defineTool 编译与校验（非法参数走 ToolArgsError）；
//   ② finish 只认真实 tool/call + 配对结果，证据被分域 HMAC 签名，回执里写明「不等于 scientific success」；
//   ③ 有 pending 时 begin 被拒、守卫只拦 work_round begin/resume（不拦其它工具）；
//   ④ 下一个 agent/pre-step 用真实 finish 结果 seq 调增量压缩；覆盖成立才 ack（scope=round + 证词）；
//   ⑤ 负例：skip / null / 无增量能力 / 普通错误 ⇒ 一律不 ack、轮不退回未结束、不 busy loop；
//   ⑥ 只有 typed 非收缩错误且覆盖边界才 retained ack；
//   ⑦ 工作线换标签（同 session 同 exp）被拒。
// PURPOSE: 无真实 Host 也能证明「不假 ack、不重做实验、身份不可伪造」。
// ORIGIN: @deepseek-ai/dsh-tools（defineTool 编译与参数校验，经 deps.mjs 显式发现）、
//         packages/core/agent/src/runtime-types.ts（pre-step 载荷）。
// CUMULATIVE-DELTA(r102, 2026-12-10): 范围门的默认接线不再靠测试注入证明。
//   ① harness 新增 defaultBinding：**两条注入都不给**，走 index.mjs 自己的默认公开布局发现；
//   ② 7 种绑定情形在「默认布局」下重跑一遍（另加一个别的会话的有效专题，证明未绑定不压别的 topic；
//      每次查询后断言 state 目录里只有 topics.sqlite，⛔ 不建 sidecar）；
//   ③ 新增纯函数单测：两种结构根都能解析真实模块、全缺/显式错路径/相对路径都清晰 fail-closed。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fss from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { apply, TOOL } from './index.mjs'
import { ATTEST_KEY_ENV, EVIDENCE_KEY_ENV, makeStatFile, verifyAttestation, verifyHostAttestedEntry } from './core.mjs'
import { dshHomeRoots, resolveHostModule } from './deps.mjs'

const KEY = 'attest-secret-0123456789'
const EVIDENCE_KEY = 'evidence-secret-0123456789'
const SESSION = 'session-test1'
/** 本目录（插件目录，按本文件位置算，不依赖 cwd）。 */
const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))
/** 兄弟适配器目录：`<…>/dsh-source`（迁移前后都是「本目录的上一级」）。 */
const SIBLING_ROOT = path.resolve(PLUGIN_DIR, '..')
/** 仓库里**真实**的专题绑定权威模块（范围门复用它，不复制 SQL）。 */
const REAL_BINDING_MODULE = path.join(SIBLING_ROOT, 'dsh-status-review', 'binding.mjs')
/** 仓库根（向上找带 `.git` / `research.py` 的目录；找不到不阻塞，仅用于诊断）。 */
const REPO_ROOT = (() => {
  let current = PLUGIN_DIR
  for (let depth = 0; depth < 10; depth += 1) {
    if (fss.existsSync(path.join(current, '.git')) || fss.existsSync(path.join(current, 'research.py'))) return current
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return SIBLING_ROOT
})()

/** 默认 profile 根：按 deps.mjs 的 DSH home 发现顺序算。 */
const profileRoot = path.join(dshHomeRoots()[0] ?? path.join(os.homedir(), '.dsh'), 'profiles')

/** 解析真实 @deepseek-ai/dsh-tools（工具 schema 的真实校验来源）。 */
async function loadRealTools() {
  const resolved = await resolveHostModule('tools', { profileDir: profileRoot })
  return resolved.module
}

const callEvent = (seq, callId, name, args) => ({ seq, time: seq * 1000, type: 'tool/call', data: { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) } })
const resultEvent = (seq, callId, text, isError = false) => ({
  seq, time: seq * 1000, type: 'tool/result',
  data: { turn: 1, step: 1, message: { role: 'toolResult', toolCallId: callId, content: [{ type: 'text', text }], isError } },
})
const userEvent = seq => ({ seq, time: seq * 1000, type: 'user/message', data: { turn: 1, step: 1, message: { role: 'user', content: [{ type: 'text', text: `u${seq}` }] } } })

/** 造一套真实 Project 目录 + 假 Host。 */
async function harness({
  compaction, agentCompaction, responses, events, surfaceSeqs, sessionId = SESSION, stateDir: stateDirOverride,
  // 轮末压缩范围门：默认注入「本会话已绑定一个有效专题」；传 unbound / 抛错 / 'module' 可测 fail-closed 与真实模块路径。
  // defaultBinding: true ⇒ **两条注入都不给**（不注入 boundTopics、也不给 topicBindingModule），
  // 走 index.mjs 自己的默认公开布局发现——这才是生产里的默认路径。
  boundTopics, topicBindingModule, defaultBinding = false, fixtureDir,
}) {
  const dir = fixtureDir ?? await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-index-'))
  const projectRoot = path.join(dir, 'proj')
  const toolDir = path.join(projectRoot, 'AutoDL实验', 'tool')
  await fs.mkdir(toolDir, { recursive: true })
  const scriptPath = path.join(toolDir, 'work_round.py')
  await fs.writeFile(scriptPath, '# stub\n', 'utf8')
  const stateDir = stateDirOverride ?? path.join(dir, 'state')
  await fs.mkdir(stateDir, { recursive: true })
  const handlers = new Map()
  const registered = []
  const sections = []
  const services = {}
  const effects = []
  let surface = surfaceSeqs
  const agent = {
    session: {
      id: sessionId,
      header: { origin: 'user', delegationDepth: 0, cwd: projectRoot },
      snapshotEvents: () => events,
      surface: { get nodes() { return surface } },
    },
    ctx: {
      inject: (_names, fn) => {
        fn({
          tools: { register: definition => { registered.push(definition); return () => {} } },
          systemPrompt: { section: section => sections.push(section) },
        })
        return { dispose: async () => {} }
      },
      // 真实 preset 的 compaction 是 agent 作用域（isolate），agent.ctx 才是权威读取点。
      get: name => (name === 'compaction' ? agentCompaction : undefined),
    },
  }
  const ctx = {
    on: (event, handler) => { handlers.set(event, [...(handlers.get(event) ?? []), handler]) },
    get: name => (name === 'compaction' ? compaction : undefined),
    tools: { guard: fn => { (ctx.guards ??= []).push(fn); return () => {} } },
    agents: { roots: () => [agent], list: () => [agent] },
    provide: (name, value) => { services[name] = value },
    effect: fn => { effects.push(fn) },
    emit: async (event, payload) => {
      for (const handler of handlers.get(event) ?? []) {
        if (event === 'agent/pre-step') await handler(payload, async () => ({ kind: 'enter' }))
        else await handler(payload)
      }
    },
  }
  ctx.guards = []
  const pythonCalls = []
  const runPython = async spec => {
    pythonCalls.push(spec)
    const response = responses(spec.argv[0], spec)
    return { response, stdout: JSON.stringify(response), stderr: '', spawn: { argv: spec.argv, exitCode: 0 } }
  }
  const realTools = await loadRealTools()
  const flushState = { fail: false, returns: true, calls: 0 }
  const sessions = {
    flush: async () => {
      flushState.calls += 1
      if (flushState.fail) throw new Error('disk full（模拟落盘失败）')
      return flushState.returns
    },
  }
  await apply(ctx, {
    projectRoot, stateDir, scriptPath, diagnosticsDir: path.join(stateDir, 'diag'),
    preflightStatus: false, compactionRetryDelayMs: 0, compactionMaxAttempts: 3,
    toolTimeoutMs: 60000,
    ...(topicBindingModule === undefined ? {} : { topicBindingModule }),
  }, {
    defineTool: realTools.defineTool, runPython, attestKey: KEY, evidenceKey: EVIDENCE_KEY, sessions,
    statFile: makeStatFile(projectRoot, { statSync: fss.statSync, readFileSync: fss.readFileSync }),
    // 范围门：注入（默认已绑定一个专题）或留给真实模块路径（topicBindingModule）；
    // defaultBinding=true 时两条都不给，交给 index.mjs 的默认发现。
    ...(defaultBinding === true
      ? {}
      : (topicBindingModule === undefined
        ? { boundTopics: boundTopics ?? (async () => [{ id: 'topic-w1', generation: 1 }]) }
        : {})),
  })
  return {
    dir, projectRoot, stateDir, agent, ctx, registered, sections, services, pythonCalls, flushState,
    setSurface: next => { surface = next },
    exec: callId => ({ agent, callId, signal: new AbortController().signal }),
    tool: () => registered[0],
    compactionEngine: () => compaction,
    ackCalls: () => pythonCalls.filter(spec => spec.argv[0] === 'ack-compaction'),
  }
}

/** 基础事件：begin 已开轮 r1，pwsh 有一条成功结果。 */
function baseEvents(extra = []) {
  return [
    { seq: 0, time: 0, type: 'system/message', data: { turn: 1, step: 1, message: { role: 'system', content: [{ type: 'text', text: 'sys' }] } } },
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1' })),
    callEvent(4, 'call-pwsh', 'pwsh', { command: 'run tests' }),
    resultEvent(5, 'call-pwsh', 'ALL TESTS PASS'),
    ...extra,
  ]
}

const baseResponses = command => {
  // 与真实 work_round.py 的输出形状对齐（begin 带 criteria、finish 的 request_id 在 compaction 里）。
  if (command === 'status') return { ok: true, pending_compaction: [] }
  if (command === 'begin') {
    return { ok: true, replayed: false, round_id: 'r1', state: 'open', exp: 'e1', workline: 'wl-w1', criteria: [{ id: 'c1', text: '测试通过' }] }
  }
  if (command === 'finish') {
    return { ok: true, round_id: 'r1', verdict: 'success', state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: 'req-1' } }
  }
  if (command === 'resume') return { ok: true, round_id: 'r1', state: 'open', replayed: false }
  if (command === 'ack-compaction') return { ok: true, replayed: false, acked: ['r1'], scope: 'round', trust: 'hmac', hmac_verified: true }
  return {}
}

const finishArgs = {
  action: 'finish', exp: 'e1', round_id: 'r1', verdict: 'success', summary: '做了 A，看到 B，没做 C',
  evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh', tool: 'pwsh', code: 'ALL TESTS PASS' }],
}

test('工具 schema 用真实 defineTool 编译：action 枚举与非法参数都会被真实校验拦住', async () => {
  const h = await harness({ compaction: {}, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5] })
  const tool = h.tool()
  assert.ok(tool !== undefined, '工具必须注册')
  assert.equal(tool.name, TOOL)
  assert.equal(tool.parameters.type, 'object')
  assert.deepEqual(tool.parameters.properties.action.enum, ['begin', 'finish', 'status', 'pause', 'resume'])
  assert.equal(h.sections.length, 1, '只注入一条简短系统提示')
  const prompt = h.sections[0].text({ agent: h.agent })
  assert.ok(prompt.includes('work_round'))
  assert.ok(prompt.includes('当前工作轮'))
  assert.ok(prompt.includes('round_id=r1'))
  assert.deepEqual(tool.parameters.properties.work_type.enum, ['diagnostic', 'environment_repair', 'data_preparation', 'framework_repair', 'apparatus_acceptance', 'research'])
  // 真实 schema 校验：非法 action 在进入 execute 之前就被 ToolArgsError 拦下
  await assert.rejects(tool.execute({ action: 'nope', exp: 'e1' }, h.exec('c1')), error => error.name === 'ToolArgsError')
  // 顶层额外键（隐式开放对象）由插件自己拒
  await assert.rejects(tool.execute({ action: 'status', exp: 'e1', session: 'forged' }, h.exec('c2')), error => error.code === 'WORK_ROUND_INPUT_SPOOF')
})

test('工作轮选择与上下文注入：无轮时提示选轮；开轮后系统提示显示本轮 work_type/目标/判据', async () => {
  const h = await harness({
    compaction: {},
    responses: (command, spec) => {
      if (command === 'begin') {
        const at = spec.argv.indexOf('--work-type')
        return {
          ok: true, replayed: false, round_id: 'r1', state: 'open', exp: 'e1',
          workline: spec.argv[spec.argv.indexOf('--workline') + 1],
          work_type: at >= 0 ? spec.argv[at + 1] : 'research',
          objective: '修复沟通注入并验证', criteria: [{ id: 'c1', text: '探针 exit 0' }],
        }
      }
      return baseResponses(command)
    },
    events: [], surfaceSeqs: [0, 1, 3, 5],
  })
  const tool = h.tool()
  const before = h.sections[0].text({ agent: h.agent })
  assert.match(before, /当前没有开放的工作轮/)
  assert.match(before, /diagnostic 诊断取证/)
  const result = JSON.parse(await tool.execute({
    action: 'begin', exp: 'e1', workline: 'w1', work_type: 'framework_repair',
    objective: '修复沟通注入并验证', criterion: ['探针 exit 0'],
  }, h.exec('call-begin-wt')))
  assert.equal(result.round_id, 'r1')
  assert.ok(result.next.includes('work_type=framework_repair'))
  const beginSpec = h.pythonCalls.find(spec => spec.argv[0] === 'begin')
  assert.equal(beginSpec.argv[beginSpec.argv.indexOf('--work-type') + 1], 'framework_repair')
  const open = h.sections[0].text({ agent: h.agent })
  assert.match(open, /当前工作轮/)
  assert.match(open, /round_id=r1/)
  assert.match(open, /work_type=framework_repair/)
  assert.match(open, /目标：修复沟通注入并验证/)
  assert.match(open, /探针 exit 0/)
})

test('finish：真实配对证据才 met；证据被签名；回执不声称 scientific success；有 pending 时不许开新轮', async () => {
  const h = await harness({ compaction: {}, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5] })
  const tool = h.tool()
  const result = JSON.parse(await tool.execute(finishArgs, h.exec('call-finish')))
  assert.equal(result.ok, true)
  assert.equal(result.status, 'finished_awaiting_compaction')
  assert.equal(result.pending.request_id, 'req-1')
  assert.equal(result.evidence.met, 1)
  assert.ok(/不等于 scientific success|不表示 scientific success/.test(result.verificationBoundary))
  // 证据文件里是 Host 签名的条目（host_attested 内部签名，模型改不动）
  const entries = JSON.parse(await fs.readFile(result.evidence.path, 'utf8'))
  assert.equal(entries.length, 1)
  assert.equal(verifyHostAttestedEntry(entries[0], EVIDENCE_KEY), true)
  assert.equal(entries[0].host_attested.protocol, 'work-round-evidence/1')
  assert.equal(entries[0].host_attested.round_id, 'r1')
  assert.equal(entries[0].host_attested.exp, 'e1')
  assert.equal(entries[0].host_attested.session, SESSION)
  assert.equal(entries[0].host_attested.criterion, 'c1')
  assert.equal(entries[0].host_attested.outcome, 'met')
  assert.ok(entries[0].path.startsWith('temp/work_round/evidence/'))
  assert.equal(entries[0].host_attested.path, entries[0].path)
  assert.equal(entries[0].host_attested.sha256, entries[0].sha256)
  assert.equal(verifyHostAttestedEntry(entries[0], KEY), false, '两把密钥不同域')
  // 有 pending ⇒ begin 被拒、守卫只拦 work_round begin（resume/status 不拦）
  await assert.rejects(tool.execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin2')), error => error.code === 'WORK_ROUND_PENDING')
  const guard = h.ctx.guards[0]
  assert.match(guard({ name: TOOL, arguments: { action: 'begin' }, agent: h.agent }), /未完成的轮末压缩/)
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'autodl.ps1 power_off' }, agent: h.agent }), undefined, '不拦安全停机')
  assert.equal(guard({ name: TOOL, arguments: { action: 'status' }, agent: h.agent }), undefined, '不拦读状态')
  assert.equal(guard({ name: TOOL, arguments: { action: 'resume' }, agent: h.agent }), undefined, '不拦合法 resume')
})

test('finish：criterion 含 Windows 非法字符（| 等）仍能落盘宿主证据，记录里的判据原文不变', async () => {
  const criterion = '5 秒快速链与 30 秒昂贵参考实现：六阶段预算与累计截断、接受条件为合法回放+峰值≤48+长度=|V|、昂贵参考从初始提案独立起跑'
  const h = await harness({ compaction: {}, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5] })
  const result = JSON.parse(await h.tool().execute({
    action: 'finish', exp: 'e1', round_id: 'r1', verdict: 'success', summary: '做了 A，看到 B，没做 C',
    evidence: [{ criterion, kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh', tool: 'pwsh', code: 'ALL TESTS PASS' }],
  }, h.exec('call-finish')))
  assert.equal(result.ok, true)
  const entries = JSON.parse(await fs.readFile(result.evidence.path, 'utf8'))
  const entry = entries[0]
  assert.equal(entry.criterion, criterion, '条目判据原文不变')
  assert.equal(entry.host_attested.criterion, criterion, '签名里的判据原文不变')
  assert.ok(entry.path.startsWith('temp/work_round/evidence/'))
  assert.ok(!/[<>:"|?*]/.test(entry.path), '证据文件相对路径不得含 Windows 非法字符')
  const record = JSON.parse(await fs.readFile(path.join(h.projectRoot, entry.path), 'utf8'))
  assert.equal(record.criterion, criterion, '落盘记录的判据原文不变')
  assert.equal(record.call_id, 'call-pwsh')
  assert.equal(verifyHostAttestedEntry(entry, EVIDENCE_KEY), true)
})

test('安全点：用真实 finish 结果 seq 调增量压缩；覆盖成立才 ack(scope=round) 且证词可验', async () => {
  const compactionCalls = []
  let surfaceRef
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async (agent, request, signal) => {
      compactionCalls.push({ agentId: agent.session.id, request, signal })
      const end = request.end
      assert.equal(end, 7, 'end 必须是 finish 的配对 tool/result seq（不是 surface 末尾 8）')
      // 模拟引擎：把 finish 之前的面板节点换成一个 summary 节点，finish 之后的消息保留
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const tool = h.tool()
  const receipt = await tool.execute(finishArgs, h.exec('call-finish'))
  // finish 之后才出现：finish 的 call/result 与下一轮用户消息
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(compactionCalls.length, 1)
  const ack = h.ackCalls()
  assert.equal(ack.length, 1, '覆盖成立后必须 ack 一次')
  const argv = ack[0].argv
  assert.deepEqual(argv.slice(0, 2), ['ack-compaction', '--exp'])
  assert.ok(argv.includes('--scope') && argv.includes('round'))
  assert.ok(argv.includes('--covers') && argv.includes('r1'))
  assert.equal(ack[0].extraEnv[ATTEST_KEY_ENV], KEY, 'Python 通过环境变量拿到压缩确认密钥')
  assert.equal(ack[0].extraEnv[EVIDENCE_KEY_ENV], EVIDENCE_KEY, '证据密钥同样注入（不同域）')
  const attestationPath = argv[argv.indexOf('--attestation') + 1]
  const document = JSON.parse(await fs.readFile(attestationPath, 'utf8'))
  assert.equal(document.protocol, 'work-round-compaction/1')
  assert.equal(document.attested_by, 'dsh-host-plugin/work-round')
  assert.equal(document.session, SESSION)
  assert.equal(document.scope, 'round')
  assert.equal(document.covers[0], 'r1')
  assert.equal(document.outcome, 'compacted')
  assert.equal(document.round_id, 'r1')
  assert.equal(document.summary_sha256.length, 64)
  assert.equal(verifyAttestation(document, KEY), true)
  // pending 已清
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
})

test('负例：skip / null / 无增量能力都不 ack，轮保持「已结束待压缩」且不 busy loop', async () => {
  for (const scenario of ['skip', 'null', 'missing']) {
    const events = baseEvents()
    let surfaceRef
    const compaction = scenario === 'missing'
      ? { constructor: { name: 'LegacyEngine' } }
      : {
        constructor: { name: 'FakeBasicCompactionEngine' },
        compactIncremental: async () => {
          if (scenario === 'null') return null
          return { status: 'skipped', reason: 'empty-surface' }
        },
      }
    const h = await harness({ compaction, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5] })
    surfaceRef = { setSurface: h.setSurface }
    const tool = h.tool()
    const receipt = await tool.execute(finishArgs, h.exec('call-finish'))
    events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
    events.push(resultEvent(7, 'call-finish', receipt))
    events.push(userEvent(8))
    h.setSurface([0, 1, 3, 5, 7, 8])
    for (let round = 0; round < 5; round += 1) {
      await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2 + round, step: 1, signal: new AbortController().signal })
    }
    assert.equal(h.ackCalls().length, 0, `${scenario}：⛔ 不能 ack`)
    const view = h.services.workRound.sessionView(SESSION)
    assert.notEqual(view.pending, null, `${scenario}：轮必须保持待压缩`)
    assert.ok(view.pending.attempts <= 3, `${scenario}：自动尝试要有上限（不 busy loop），实际 ${view.pending.attempts}`)
    assert.ok(view.pending.lastFailure !== null)
  }
})

test('typed 非收缩错误：只有覆盖本轮边界才 retained ack；普通错误一律不 ack', async () => {
  let mode = 'no-shrink'
  let surfaceRef
  const makeError = shadowed => {
    class IncrementalCompactionNoShrinkError extends Error {
      constructor(range, shadowedSeqs, shadowedTokenCount, summaryTokenCount) {
        super('summary is not smaller')
        this.name = 'IncrementalCompactionNoShrinkError'
        this.range = range
        this.shadowedSeqs = shadowedSeqs
        this.shadowedTokenCount = shadowedTokenCount
        this.summaryTokenCount = summaryTokenCount
      }
    }
    return new IncrementalCompactionNoShrinkError({ start: 1, end: 7 }, shadowed, 10, 20)
  }
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      if (mode === 'no-shrink') throw makeError([1, 3, 5, 7])
      if (mode === 'no-shrink-unrelated') throw makeError([1, 3])
      throw new Error('provider exploded')
    },
  }
  const h = await harness({ compaction, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const tool = h.tool()
  const receipt = await tool.execute(finishArgs, h.exec('call-finish'))
  h.agent.session.snapshotEvents = () => [
    ...baseEvents(),
    callEvent(6, 'call-finish', 'work_round', finishArgs),
    resultEvent(7, 'call-finish', receipt),
    userEvent(8),
  ]
  h.setSurface([0, 1, 3, 5, 7, 8])
  // 普通错误：不 ack
  mode = 'generic'
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 0)
  assert.notEqual(h.services.workRound.sessionView(SESSION).pending, null)
  // 非收缩但错误载荷不含本轮 end：不许 retained
  mode = 'no-shrink-unrelated'
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 0, '载荷不含 end 的 non-shrink 不能 retained')
  // 正确的 typed 非收缩：retained ack（scope=round, outcome=retained）
  mode = 'no-shrink'
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 4, step: 1, signal: new AbortController().signal })
  const ack = h.ackCalls()
  assert.equal(ack.length, 1)
  const attestationPath = ack[0].argv[ack[0].argv.indexOf('--attestation') + 1]
  const document = JSON.parse(await fs.readFile(attestationPath, 'utf8'))
  assert.equal(document.outcome, 'retained')
  assert.equal(document.scope, 'round')
  assert.equal(verifyAttestation(document, KEY), true)
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
})

test('工作线换标签：同 session 同 exp 换 workline 被拒（绑定来自真实会话历史）', async () => {
  const events = [
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1' })),
    callEvent(4, 'call-finish', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r1' }),
    resultEvent(5, 'call-finish', JSON.stringify({ ok: true, tool: 'work_round', status: 'finished_awaiting_compaction' })),
  ]
  const h = await harness({ compaction: {}, responses: baseResponses, events, surfaceSeqs: [1, 3, 5] })
  await assert.rejects(
    h.tool().execute({ action: 'begin', exp: 'e1', workline: 'w2' }, h.exec('call-new')),
    error => error.code === 'WORK_ROUND_WORKLINE_SWITCH',
  )
})

test('finish 与其它工具并发（call 在 finish 前、result 在 finish 后）：保持 pending，等真实整体覆盖才解除', async () => {
  const compactionCalls = []
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      compactionCalls.push(1)
      // 精确 finish 边界被跨边界的在途配对破坏 ⇒ 引擎如实 skip（不是短段、不许 retained）
      return { status: 'skipped', reason: 'unbalanced-boundary' }
    },
  }
  const events = [
    ...baseEvents(),
    callEvent(6, 'call-slow', 'pwsh', { command: 'still running' }), // 没有配对结果
  ]
  const h = await harness({ compaction, responses: cmd=>cmd==='status'?pendingStatusResponse():baseResponses(cmd), events, surfaceSeqs: [0, 1, 3, 5, 6] })
  const tool = h.tool()
  const receipt = await tool.execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(7, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(8, 'call-finish', receipt))
  events.push(userEvent(9))
  h.setSurface([0, 1, 3, 5, 6, 8, 9])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(compactionCalls.length, 1)
  assert.equal(h.ackCalls().length, 0, '配对被切断时⛔ 不能 ack（也不能强 retained）')
  assert.notEqual(h.services.workRound.sessionView(SESSION).pending, null, '轮必须保持待压缩')
  // 之后发生一次**成功的整体压缩**真实覆盖了 finish 结果（seq 8）⇒ 下一次安全点可解除 pending
  events.push({ seq: 10, time: 10_000, type: 'compaction/summary', data: { compactionId: 'auto-1', shadowedSeqs: [1, 3, 5, 6, 8], shadowedRange: { start: 1, end: 8 } } })
  for(const e of events)if([1,3,5,6,8].includes(e.seq))e.surfaceOp='append'
  events.push({seq:11,type:'user/message',data:{source:{kind:'compact-checkpoint',compactionId:'auto-1'}},surfaceOp:{op:'replace',startSeq:1,endSeq:8}})
  events.push({ seq: 12, time: 12_000, type: 'compaction/end', data: { compactionId: 'auto-1' } })
  h.setSurface([0, 11, 9])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  const ack = h.ackCalls()
  assert.equal(ack.length, 1, '被真实整体压缩覆盖后才允许 ack')
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
})

test('ack 前必须落盘：flush 抛错 / 返回 false 都保持 pending，flush=true 才 ack（compacted/overall/retained 一致）', async () => {
  let surfaceRef
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      // 模拟真实引擎：summary/end 事件 + 替代 surface 都在返回前落进会话日志（内存），再由 flush 落盘。
      surfaceRef.setSurface([0, 11, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses: cmd=>cmd==='status'?pendingStatusResponse():baseResponses(cmd), events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = {
    setSurface: next => {
      h.setSurface(next)
      // 真实引擎会追加 compaction/summary + compaction/end；没有这两个事件整体覆盖无法被证明。
      events.push({ seq: 10, time: 10_000, type: 'compaction/summary', data: { compactionId: 'c1', shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 } } })
      for(const e of events)if([1,3,5,7,8].includes(e.seq))e.surfaceOp='append'
      events.push({seq:11,type:'user/message',data:{source:{kind:'compact-checkpoint',compactionId:'c1'}},surfaceOp:{op:'replace',startSeq:1,endSeq:7}})
      events.push({ seq: 12, time: 12_000, type: 'compaction/end', data: { compactionId: 'c1' } })
    },
  }
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  // ① flush 抛错 ⇒ 不 ack
  h.flushState.fail = true
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 0, 'flush 抛错时⛔ 不能 ack')
  assert.equal(h.services.workRound.sessionView(SESSION).pending.lastFailure.code, 'WORK_ROUND_FLUSH_FAILED')
  // ② flush 返回 false（没有 durability listener）⇒ 仍不 ack
  h.flushState.fail = false
  h.flushState.returns = false
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 0, 'flush=false 时⛔ 不能 ack')
  assert.equal(h.services.workRound.sessionView(SESSION).pending.lastFailure.code, 'WORK_ROUND_FLUSH_NOT_CONFIRMED')
  // ③ flush=true 才 ack，且只 ack 一次
  h.flushState.returns = true
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 4, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1)
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 5, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1, 'ack 不能重复')
})

test('retained 前缀：记下真实 finishResultSeq，下一轮增量压缩请求带 after；整体覆盖后清掉', async () => {
  const requests = []
  let surfaceRef
  let mode = 'no-shrink'
  class IncrementalCompactionNoShrinkError extends Error {
    constructor(range, shadowedSeqs) {
      super('summary is not smaller')
      this.name = 'IncrementalCompactionNoShrinkError'
      this.range = range
      this.shadowedSeqs = shadowedSeqs
    }
  }
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async (agent, request) => {
      requests.push({ ...request })
      if (mode === 'no-shrink') throw new IncrementalCompactionNoShrinkError({ start: 1, end: 7 }, [1, 3, 5, 7])
      surfaceRef.setSurface([0, 20, 19])
      // 真实引擎会写 summary/end 事件；整体覆盖判定依赖它们
      events.push({ seq: 20, time: 20_000, type: 'compaction/summary', data: { compactionId: 'c2', shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 } } })
      events.push({ seq: 21, time: 21_000, type: 'compaction/end', data: { compactionId: 'c2' } })
      return { status: 'compacted', result: { compactionId: 'c2', startSeq: 22, summarySeq: 23, endSeq: 24, shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 }, shadowedTokenCount: 10 } }
    },
  }
  const responses = (command, spec) => {
    if (command === 'begin') {
      beginCount += 1
      return { ok: true, round_id: beginCount === 1 ? 'r1' : 'r2', state: 'open', criteria: [{ id: 'c1', text: 'x' }] }
    }
    if (command === 'finish') {
      const roundId = spec.argv[spec.argv.indexOf('--round-id') + 1]
      return { ok: true, round_id: roundId, verdict: 'success', state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: `req-${roundId}` } }
    }
    return baseResponses(command, spec)
  }
  let beginCount = 0
  const events = baseEvents()
  const h = await harness({ compaction, responses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const tool = h.tool()
  // 第一轮：typed 非收缩 ⇒ retained ack，并记下 after=7
  const receipt1 = await tool.execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt1))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1)
  const retainedFile = path.join(h.stateDir, 'retained-boundaries.json')
  const retained = JSON.parse(await fs.readFile(retainedFile, 'utf8'))
  assert.equal(Object.values(retained)[0].afterSeq, 7, 'retained 边界必须是真实 finish 结果 seq')
  // 第二轮：begin → 新的工具调用/结果 → finish；增量请求必须带 after=7
  await tool.execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin-r2'))
  events.push(callEvent(9, 'call-begin-r2', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }))
  events.push(resultEvent(10, 'call-begin-r2', JSON.stringify({ ok: true, round_id: 'r2' })))
  events.push(callEvent(11, 'call-pwsh2', 'pwsh', { command: 'run tests again' }))
  events.push(resultEvent(12, 'call-pwsh2', 'ALL TESTS PASS'))
  const receipt2 = await tool.execute({
    action: 'finish', exp: 'e1', round_id: 'r2', verdict: 'success', summary: '第二轮',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh2', tool: 'pwsh', code: 'ALL TESTS PASS' }],
  }, h.exec('call-finish2'))
  events.push(callEvent(13, 'call-finish2', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r2' }))
  events.push(resultEvent(17, 'call-finish2', receipt2))
  events.push(userEvent(19))
  h.setSurface([0, 1, 3, 5, 7, 8, 10, 12, 17, 19])
  mode = 'compacted'
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  const second = requests.at(-1)
  assert.equal(second.end, 17, 'end 仍是真实 finish 结果 seq')
  assert.equal(second.after, 7, '带 after=上一次 retained 边界，避免重复摘要已保留原文')
  // 整体压缩覆盖了 retained 边界 ⇒ 边界清掉（不重送旧原文）
  const retainedAfter = JSON.parse(await fs.readFile(retainedFile, 'utf8'))
  assert.equal(Object.keys(retainedAfter).length, 0, '成功压缩覆盖 retained 边界后必须清掉')
})

test('重载恢复只认配对成功回执：失败 begin 不绑定、失败 finish/pause 不假结束、成功 pause 恢复 paused', async () => {
  const failedBeginEvents = [
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: false, kind: 'safety', error: '工作线前轮未结束' })),
  ]
  const failedBegin = await harness({ compaction: {}, responses: baseResponses, events: failedBeginEvents, surfaceSeqs: [1] })
  const viewA = failedBegin.services.workRound.sessionView(SESSION)
  assert.equal(viewA.bound_workline ?? viewA.workline ?? null, null, '失败的 begin 不能绑定工作线')
  assert.equal(viewA.activeRoundId, null, '失败的 begin 不能算开轮')

  const failedFinishEvents = [
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1', state: 'open' })),
    callEvent(4, 'call-finish', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r1' }),
    resultEvent(5, 'call-finish', JSON.stringify({ ok: false, kind: 'safety', error: '结束判据不成立' })),
  ]
  const failedFinish = await harness({ compaction: {}, responses: baseResponses, events: failedFinishEvents, surfaceSeqs: [1] })
  const viewB = failedFinish.services.workRound.sessionView(SESSION)
  assert.equal(viewB.activeRoundId, 'r1', '失败的 finish 不能让轮假结束')
  assert.equal(viewB.paused, false)

  const pausedEvents = [
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1', state: 'open' })),
    callEvent(4, 'call-pause', 'work_round', { action: 'pause', exp: 'e1', round_id: 'r1' }),
    resultEvent(5, 'call-pause', JSON.stringify({ ok: true, round_id: 'r1', state: 'paused', paused: true, compaction: { required: false, pending: false } })),
  ]
  const pausedHarness = await harness({ compaction: {}, responses: baseResponses, events: pausedEvents, surfaceSeqs: [1] })
  const viewC = pausedHarness.services.workRound.sessionView(SESSION)
  assert.equal(viewC.activeRoundId, 'r1')
  assert.equal(viewC.paused, true, '成功 pause 回执必须恢复成 paused（同 round 可 resume）')

  const closedEvents = [
    userEvent(1),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1', state: 'open' })),
    callEvent(4, 'call-finish', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r1' }),
    resultEvent(5, 'call-finish', JSON.stringify({ ok: true, tool: 'work_round', status: 'finished_awaiting_compaction', pending: { request_id: 'req-1', round_id: 'r1', summary: 's', evidence_path: 'x' } })),
  ]
  const closedHarness = await harness({ compaction: {}, responses: baseResponses, events: closedEvents, surfaceSeqs: [1] })
  const viewD = closedHarness.services.workRound.sessionView(SESSION)
  assert.equal(viewD.activeRoundId, null, '成功 finish 回执后轮已结束（不是「未结束」）')
})

test('compaction 在 agent 作用域（root 缺失）：读 agent.ctx，loaded/probe 记实际 scope 与白名单 config', async () => {
  let calls = 0
  let surfaceRef
  const agentEngine = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    config: { auto: true, thresholdRatio: 1, secret: '<redacted>' },
    compactIncremental: async () => {
      calls += 1
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction: undefined, agentCompaction: agentEngine, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const probe = h.services.workRound.probe(SESSION)
  assert.equal(probe.compaction.scope, 'agent', 'compaction 必须从 agent 作用域读到')
  assert.equal(probe.incremental.serviceScope, 'agent')
  assert.equal(probe.incremental.usable, true)
  assert.equal(probe.incremental.engineAuto, true, '只记白名单 config：auto')
  assert.equal(probe.incremental.engineThresholdRatio, 1)
  assert.equal(JSON.stringify(probe).includes('must-not-be-recorded'), false, '⛔ 不能 dump 整个 config')
  const loaded = JSON.parse(await fs.readFile(path.join(h.stateDir, 'diag', 'loaded.json'), 'utf8'))
  assert.equal(loaded.pluginCtxCompactionAvailable, false, '插件作用域名下缺失只是该作用域事实')
  assert.equal(loaded.sessions[0].compaction.scope, 'agent')
  assert.equal(JSON.stringify(loaded).includes('must-not-be-recorded'), false)
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(calls, 1, 'turn 压缩必须用 agent 作用域引擎')
  assert.equal(h.ackCalls().length, 1)
})

test('身份不可伪造：exec.agent 不是挂载该工具的 agent 时直接拒', async () => {
  const h = await harness({ compaction: {}, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5] })
  const other = { session: { id: 'other' } }
  await assert.rejects(h.tool().execute({ action: 'status', exp: 'e1' }, { agent: other, callId: 'x', signal: new AbortController().signal }), error => error.code === 'WORK_ROUND_WRONG_AGENT')
})

test('pause/resume：走同名 Python 子命令；pause 不产生待压缩、保留当前轮；guard 不拦 resume', async () => {
  const responses = (command, spec) => {
    if (command === 'pause') return { ok: true, replayed: false, round_id: 'r1', state: 'paused', paused: true, compaction: { required: false, pending: false } }
    if (command === 'resume') return { ok: true, replayed: false, round_id: 'r1', state: 'open', paused: false }
    return baseResponses(command, spec)
  }
  const events = baseEvents()
  const h = await harness({ compaction: {}, responses, events, surfaceSeqs: [0, 1, 3, 5] })
  const tool = h.tool()
  // 先 begin 占住当前轮
  await tool.execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin2'))
  const paused = JSON.parse(await tool.execute({ action: 'pause', exp: 'e1', round_id: 'r1', pause_reason: '等审批' }, h.exec('call-pause')))
  assert.equal(paused.ok, true)
  assert.equal(paused.paused, true)
  assert.equal(paused.pending_compaction, false)
  const argv = h.pythonCalls.at(-1).argv
  assert.equal(argv[0], 'pause')
  assert.ok(argv.includes('--reason') && argv.includes('等审批'))
  const view = h.services.workRound.sessionView(SESSION)
  assert.equal(view.pending, null, 'pause 不写待压缩')
  assert.equal(view.activeRoundId, 'r1', 'pause 保留当前轮身份')
  // guard：pause 后 resume 允许、begin 拒绝、status 允许
  const guard = h.ctx.guards[0]
  assert.equal(guard({ name: TOOL, arguments: { action: 'resume' }, agent: h.agent }), undefined)
  assert.match(guard({ name: TOOL, arguments: { action: 'begin' }, agent: h.agent }), /还没结束/)
  assert.equal(guard({ name: TOOL, arguments: { action: 'status' }, agent: h.agent }), undefined)
  const resumed = JSON.parse(await tool.execute({ action: 'resume', exp: 'e1', round_id: 'r1' }, h.exec('call-resume')))
  assert.equal(resumed.ok, true)
  assert.equal(resumed.round_id, 'r1')
  assert.equal(h.pythonCalls.at(-1).argv[0], 'resume')
  assert.equal(h.services.workRound.sessionView(SESSION).paused, false)
})

test('begin 幂等重放：同冻结身份放行（交 Python 幂等），不同目标被拒', async () => {
  const events = baseEvents()
  const h = await harness({ compaction: {}, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5] })
  const tool = h.tool()
  const first = JSON.parse(await tool.execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin2')))
  assert.equal(first.round_id, 'r1')
  // 同一 (exp, workline, objective, plan, criterion) 重放 ⇒ 放行给 Python（它返回原 round_id）
  const replay = JSON.parse(await tool.execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin3')))
  assert.equal(replay.round_id, 'r1')
  assert.equal(h.pythonCalls.at(-1).argv[0], 'begin')
  // 不同目标 ⇒ 不允许用 begin 覆盖未结束轮
  await assert.rejects(
    tool.execute({ action: 'begin', exp: 'e1', workline: 'w1', objective: '换目标' }, h.exec('call-begin4')),
    error => error.code === 'WORK_ROUND_ROUND_OPEN',
  )
})

/** 造一个「总是 typed 非收缩」的引擎，并完成一轮 finish，返回 harness 与事件数组。 */
async function retainedScenario(responses = baseResponses) {
  let count = 0
  let surfaceRef
  class IncrementalCompactionNoShrinkError extends Error {
    constructor(range, shadowedSeqs) {
      super('summary is not smaller')
      this.name = 'IncrementalCompactionNoShrinkError'
      this.range = range
      this.shadowedSeqs = shadowedSeqs
      this.shadowedTokenCount = 10
      this.summaryTokenCount = 20
    }
  }
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      count += 1
      throw new IncrementalCompactionNoShrinkError({ start: 1, end: 7 }, [1, 3, 5, 7])
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  return { h, events, calls: () => count, surfaceRef }
}

test('retained 写证明失败：不 ack、轮保持待压缩（写失败不能靠内存记录绕过）', async () => {
  const { h } = await retainedScenario()
  const retainedFile = path.join(h.stateDir, 'retained-boundaries.json')
  // 用目录占住文件路径 ⇒ writeAtomic 必失败
  await fs.rm(retainedFile, { force: true })
  await fs.mkdir(retainedFile, { recursive: true })
  try {
    await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    assert.equal(h.ackCalls().length, 0, 'retained 证明写盘失败时⛔ 不能 ack')
    const view = h.services.workRound.sessionView(SESSION)
    assert.notEqual(view.pending, null, '轮必须保持待压缩')
    assert.equal(view.pending.lastFailure.code, 'WORK_ROUND_RETAINED_PERSIST_FAILED')
  } finally {
    await fs.rm(retainedFile, { recursive: true, force: true })
  }
})

test('retained ack 失败后：证明已落盘，下一次直接用它 ack，不重复跑摘要', async () => {
  const { h, calls } = await retainedScenario()
  // 第一次：证明写成功，但 flush 返回 false ⇒ ack 失败
  h.flushState.returns = false
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 0)
  const retainedFile = path.join(h.stateDir, 'retained-boundaries.json')
  const saved = JSON.parse(await fs.readFile(retainedFile, 'utf8'))
  const record = Object.values(saved)[0]
  assert.equal(record.afterSeq, 7)
  assert.equal(record.acked, false, 'ack 未成功时记录必须是 acked:false')
  assert.equal(calls(), 1, '第一次尝试跑了一次摘要')
  // 第二次：flush 正常 ⇒ 用已保存证明直接 ack，不再调引擎
  h.flushState.returns = true
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  assert.equal(calls(), 1, '⛔ 不能重复跑摘要（直接使用已保存证明）')
  assert.equal(h.ackCalls().length, 1)
  const after = JSON.parse(await fs.readFile(retainedFile, 'utf8'))
  assert.equal(Object.values(after)[0].acked, true)
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
})

test('清除 retained 边界的严格条件：缺 compaction/end 的 summary 不算成功覆盖，旧记录必须保留', async () => {
  const responses = (command, spec) => {
    if (command === 'begin') return { ok: true, round_id: 'r2', state: 'open', criteria: [{ id: 'c1', text: 'x' }] }
    if (command === 'finish') {
      const rid = spec.argv[spec.argv.indexOf('--round-id') + 1]
      return { ok: true, round_id: rid, state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: `req-${rid}` } }
    }
    return baseResponses(command, spec)
  }
  const { h, events, calls, surfaceRef } = await retainedScenario(responses)
  // 第一轮：retained ack 成功（flush 正常）
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1)
  const retainedFile = path.join(h.stateDir, 'retained-boundaries.json')
  assert.equal(Object.keys(JSON.parse(await fs.readFile(retainedFile, 'utf8'))).length, 1)
  // 第二轮：成功 compacted，但只追加 summary、缺 compaction/end ⇒ 不能清 retained
  let mode = 'no-shrink'
  h.compactionEngine().compactIncremental = async () => {
    if (mode === 'no-shrink') throw Object.assign(new Error('summary is not smaller'), {
      name: 'IncrementalCompactionNoShrinkError', range: { start: 1, end: 17 }, shadowedSeqs: [1, 3, 5, 7, 11, 17],
    })
    surfaceRef.setSurface([0, 20, 19])
    events.push({ seq: 20, time: 20_000, type: 'compaction/summary', data: { compactionId: 'c2', shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 } } })
    // ⚠️ 故意不追加 compaction/end
    return { status: 'compacted', result: { compactionId: 'c2', startSeq: 21, summarySeq: 22, endSeq: 23, shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 }, shadowedTokenCount: 10 } }
  }
  await h.tool().execute({ action: 'begin', exp: 'e1', workline: 'w1' }, h.exec('call-begin-r2'))
  events.push(callEvent(9, 'call-begin-r2', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }))
  events.push(resultEvent(10, 'call-begin-r2', JSON.stringify({ ok: true, round_id: 'r2', state: 'open' })))
  events.push(callEvent(11, 'call-pwsh2', 'pwsh', { command: 'again' }))
  events.push(resultEvent(12, 'call-pwsh2', 'ALL TESTS PASS'))
  const receipt2 = await h.tool().execute({
    action: 'finish', exp: 'e1', round_id: 'r2', verdict: 'success', summary: '第二轮',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh2', tool: 'pwsh', code: 'ALL TESTS PASS' }],
  }, h.exec('call-finish2'))
  events.push(callEvent(13, 'call-finish2', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r2' }))
  events.push(resultEvent(17, 'call-finish2', receipt2))
  events.push(userEvent(19))
  h.setSurface([0, 1, 3, 5, 7, 8, 10, 12, 17, 19])
  mode = 'compacted'
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  const saved = JSON.parse(await fs.readFile(retainedFile, 'utf8'))
  assert.equal(Object.keys(saved).length, 1, '缺 compaction/end 时⛔ 不能清掉旧 retained 记录')
  assert.equal(calls() >= 1, true)
})

test('retained 边界按 session 取所有工作线的最大 after：同 session 合法切到另一独立线也不重送旧原文', async () => {
  const responses = (command, spec) => {
    if (command === 'begin') return { ok: true, round_id: 'r2', state: 'open', criteria: [{ id: 'c1', text: 'x' }] }
    if (command === 'finish') {
      const rid = spec.argv[spec.argv.indexOf('--round-id') + 1]
      return { ok: true, round_id: rid, state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: `req-${rid}` } }
    }
    return baseResponses(command, spec)
  }
  const scenario = await retainedScenario(responses)
  const { h, events, surfaceRef } = scenario
  // 第一轮 retained 已 ack（记录 key 是 session + 当时 workline）
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1)
  let captured
  h.compactionEngine().compactIncremental = async (agent, request) => {
    captured = { ...request }
    surfaceRef.setSurface([0, 20, 19])
    events.push({ seq: 20, time: 20_000, type: 'compaction/summary', data: { compactionId: 'c3', shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 } } })
    events.push({ seq: 21, time: 21_000, type: 'compaction/end', data: { compactionId: 'c3' } })
    return { status: 'compacted', result: { compactionId: 'c3', startSeq: 22, summarySeq: 23, endSeq: 24, shadowedSeqs: [1, 3, 5, 7, 11, 17], shadowedRange: { start: 1, end: 17 }, shadowedTokenCount: 9 } }
  }
  // 同 session 合法切到另一 exp 的独立工作线（independent_of + 独立 objective）
  await h.tool().execute({ action: 'begin', exp: 'e2', workline: 'w2', independent_of: 'w1', objective: '独立目标' }, h.exec('call-begin-e2'))
  events.push(callEvent(9, 'call-begin-e2', 'work_round', { action: 'begin', exp: 'e2', workline: 'w2', independent_of: 'w1', objective: '独立目标' }))
  events.push(resultEvent(10, 'call-begin-e2', JSON.stringify({ ok: true, round_id: 'r2', state: 'open' })))
  events.push(callEvent(11, 'call-pwsh-e2', 'pwsh', { command: 'again' }))
  events.push(resultEvent(12, 'call-pwsh-e2', 'ALL TESTS PASS'))
  const receipt2 = await h.tool().execute({
    action: 'finish', exp: 'e2', round_id: 'r2', verdict: 'success', summary: '第二条工作线',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-pwsh-e2', tool: 'pwsh', code: 'ALL TESTS PASS' }],
  }, h.exec('call-finish-e2'))
  events.push(callEvent(13, 'call-finish-e2', 'work_round', { action: 'finish', exp: 'e2', round_id: 'r2' }))
  events.push(resultEvent(17, 'call-finish-e2', receipt2))
  events.push(userEvent(19))
  h.setSurface([0, 1, 3, 5, 7, 8, 10, 12, 17, 19])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  assert.ok(captured !== undefined, '第二条工作线也要走增量压缩')
  assert.equal(captured.after, 7, '同 session 另一工作线必须仍带 after（不重复摘要已 retained 原文）')
  assert.equal(captured.end, 17)
})

test('retained 边界不跨 session：另一个 session 用同一 state 目录也不继承 after', async () => {
  const first = await retainedScenario()
  await first.h.ctx.emit('agent/pre-step', { agent: first.h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(first.h.ackCalls().length, 1, '第一个 session 先完成 retained ack')
  let captured
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async (agent, request) => {
      captured = { ...request }
      return { status: 'skipped', reason: 'empty-surface' }
    },
  }
  const h2 = await harness({
    compaction, responses: baseResponses, events: baseEvents(), surfaceSeqs: [0, 1, 3, 5],
    sessionId: 'session-other', stateDir: first.h.stateDir,
  })
  const receipt = await h2.tool().execute(finishArgs, h2.exec('call-finish'))
  h2.agent.session.snapshotEvents = () => [
    ...baseEvents(),
    callEvent(6, 'call-finish', 'work_round', finishArgs),
    resultEvent(7, 'call-finish', receipt),
    userEvent(8),
  ]
  h2.setSurface([0, 1, 3, 5, 7, 8])
  await h2.ctx.emit('agent/pre-step', { agent: h2.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.ok(captured !== undefined)
  assert.equal(captured.after, undefined, '⛔ 不能把别的 session 的 retained 边界当自己的')
})

// ── 真实事故回归（round-202dcb843794dfa3：ack 成功后 status 又把同一 finish adopt 成 pending ⇒ 反复 ack-failed） ──

/** Python status 形状：该轮仍「已结束待压缩」。 */
const pendingStatusResponse = ({
  roundId = 'r1', exp = 'e1', session = SESSION, requestId = 'req-1', omitSession = false, omitRequest = false,
} = {}) => ({
  ok: true, exp, pending_compaction: [{ round_id: roundId, exp, workline: 'w1', session, request_id: requestId, verdict: 'success' }],
  rounds: [{
    ...(omitSession ? {} : { session }), round_id: roundId, exp, workline: 'w1', state: 'finished_awaiting_compaction',
    compaction: { required: true, pending: true, ...(omitRequest ? {} : { request_id: requestId }) },
  }],
})

/** Python status 形状：该轮已被 HMAC 证词确认（事故里真实的最终状态：ack_scope=round、trust=hmac）。 */
const ackedStatusResponse = ({
  roundId = 'r1', exp = 'e1', session = SESSION, requestId = 'req-1',
  trust = 'hmac', scope = 'round', ackedAt = '2026-12-03T03:43:19.000Z', withAck = true,
  omitSession = false, omitRequest = false, bareSession = false,
} = {}) => ({
  ok: true, exp, pending_compaction: [],
  rounds: [{
    ...(omitSession ? {} : { session: bareSession ? session.replace(/^session-/, '') : session }),
    round_id: roundId, exp, workline: 'w1', state: 'closed',
    compaction: {
      required: true, pending: false, ...(omitRequest ? {} : { request_id: requestId }),
      ...(withAck ? { acked_at: ackedAt, ack_scope: scope, ack_trust: trust } : {}),
    },
  }],
})

/** 一轮「已 finish 且已被 pre-step 压缩确认」的完整现场（返回 harness 与事件数组）。 */
async function finishedAndAckedScenario({ statusAfterAck = ackedStatusResponse, boundTopics } = {}) {
  let acked = false
  const compactionCalls = []
  let surfaceRef
  const responses = (command, spec) => {
    if (command === 'status') return acked ? statusAfterAck() : pendingStatusResponse()
    if (command === 'ack-compaction') {
      acked = true
      return { ok: true, replayed: false, acked: ['r1'], scope: 'round', trust: 'hmac', hmac_verified: true }
    }
    return baseResponses(command, spec)
  }
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      compactionCalls.push(1)
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses, events, boundTopics, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  return { h, events, receipt, calls: () => compactionCalls.length, finishReceipt: receipt }
}

test('事故回归：ack 成功后同进程 status 不再把同一 finish 重建为 pending、不再补 ack（整体覆盖事件也不触发）', async () => {
  const { h, events } = await finishedAndAckedScenario()
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1, '安全点先正常 ack 一次')
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
  // ① 事故复现点：ack 之后 4 秒那次 status（旧实现就是在这里 pending-adopted 复活同一 finish）
  const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status-1')))
  assert.equal(status.hostRound.pending, null, '⛔ 已确认的轮不得被 status 从历史回执重建为 pending')
  assert.equal(status.host_recovery.adopted_from_history, false, '不 adopt')
  assert.equal(status.host_recovery.reconciliation.verdict, 'no-pending')
  assert.equal(h.ackCalls().length, 1, '⛔ 不得再发第二次 ack-compaction')
  // ② 已确认账本落盘（重载后同样拒绝重建）
  const ledger = JSON.parse(await fs.readFile(path.join(h.stateDir, 'acked-rounds.json'), 'utf8'))
  assert.equal(Object.keys(ledger).length, 1)
  assert.equal(Object.values(ledger)[0].roundId, 'r1')
  // ③ 事故后半段：整体压缩的 summary/end 覆盖了 finish 结果（这就是当年被当成「要补确认」的诱因）
  events.push({ seq: 20, time: 20_000, type: 'compaction/summary', data: { compactionId: 'auto-2', shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 } } })
  events.push({ seq: 21, time: 21_000, type: 'compaction/end', data: { compactionId: 'auto-2' } })
  h.setSurface([0, 20, 8])
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  const after = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status-2')))
  assert.equal(after.hostRound.pending, null)
  assert.equal(h.ackCalls().length, 1, '⛔ 整体覆盖事件不得让已确认的轮再补确认（事故里的死循环）')
})

test('事故回归：会话重建后（历史里仍有 finish 回执 + Python 说已 acked）不 adopt、不压缩、不 ack', async () => {
  const first = await finishedAndAckedScenario()
  await first.h.ctx.emit('agent/pre-step', { agent: first.h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(first.h.ackCalls().length, 1)
  const ackedStatus = ackedStatusResponse()
  let compactionCalls = 0
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => { compactionCalls += 1; return { status: 'skipped', reason: 'empty-surface' } },
  }
  // 新 harness = 会话重建（同一 state 目录 + 同一条历史）；Python 侧已是「已 acked」。
  const rebuilt = await harness({
    compaction, responses: command => (command === 'status' ? ackedStatus : baseResponses(command)),
    events: first.events, surfaceSeqs: [0, 20, 8], stateDir: first.h.stateDir,
  })
  const status = JSON.parse(await rebuilt.tool().execute({ action: 'status', exp: 'e1' }, rebuilt.exec('call-status')))
  assert.equal(status.hostRound.pending, null, '⛔ 历史回执不得让已确认轮在重建会话里复活')
  assert.equal(status.host_recovery.adopted_from_history, false)
  await rebuilt.ctx.emit('agent/pre-step', { agent: rebuilt.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(compactionCalls, 0, '⛔ 已确认轮不得再调摘要模型')
  assert.equal(rebuilt.ackCalls().length, 0, '⛔ 已确认轮不得再 ack')

  // 对照：账本缺失（升级前的老现场）也靠 Python status 拒绝重建 —— 不靠空 pending 猜完成
  const noLedgerDir = path.join(path.dirname(first.h.stateDir), 'state-no-ledger')
  const orphan = await harness({
    compaction, responses: command => (command === 'status' ? ackedStatus : baseResponses(command)),
    events: first.events, surfaceSeqs: [0, 20, 8], stateDir: noLedgerDir,
  })
  const orphanStatus = JSON.parse(await orphan.tool().execute({ action: 'status', exp: 'e1' }, orphan.exec('call-status')))
  assert.equal(orphanStatus.hostRound.pending, null, '没有账本时也必须不 adopt（Python 说已 acked）')
  assert.equal(orphanStatus.host_recovery.reconciliation.verdict, 'no-pending')
  assert.equal(orphan.ackCalls().length, 0)
})

test('清 pending 的严格条件：只有 status 里逐字段匹配 + acked_at + ack_trust=hmac 才清；空/缺字段/不匹配一律保留', async () => {
  const scenarios = {
    // 正例：Python 明确 HMAC 确认（事故里真实的最终状态）⇒ 清
    'python-acked': { status: () => ackedStatusResponse(), expectCleared: true, expectVerdict: 'python-acked' },
    // 等价会话写法（Python 有时回显 session-xxx，有时回显裸 id）也算匹配
    'python-acked-bare-session': { status: () => ackedStatusResponse({ bareSession: true }), expectCleared: true, expectVerdict: 'python-acked' },
    // 负例：空 pending / 没有 ack 记录 / trust 不对 / 会话不符 / 缺 session / 缺 request / 请求不符 / status 崩
    'empty-no-rounds': { status: () => ({ ok: true, pending_compaction: [] }), expectCleared: false, expectVerdict: 'unknown' },
    'unconfirmed-closed': { status: () => ackedStatusResponse({ withAck: false }), expectCleared: false, expectVerdict: 'unconfirmed-closed' },
    'unsafe-fixture': { status: () => ackedStatusResponse({ trust: 'unsafe-fixture' }), expectCleared: false, expectVerdict: 'unconfirmed-closed' },
    'bad-scope': { status: () => ackedStatusResponse({ scope: 'nonsense' }), expectCleared: false, expectVerdict: 'unconfirmed-closed' },
    'session-mismatch': { status: () => ackedStatusResponse({ session: 'session-other' }), expectCleared: false, expectVerdict: 'mismatch' },
    'missing-session': { status: () => ackedStatusResponse({ omitSession: true }), expectCleared: false, expectVerdict: 'unknown' },
    'missing-request': { status: () => ackedStatusResponse({ omitRequest: true }), expectCleared: false, expectVerdict: 'unknown' },
    'request-mismatch': { status: () => ackedStatusResponse({ requestId: 'req-other' }), expectCleared: false, expectVerdict: 'mismatch' },
    'status-throws': { status: () => { throw new Error('Python status 崩了') }, expectCleared: false, expectVerdict: 'unknown' },
  }
  for (const [name, scenario] of Object.entries(scenarios)) {
    const events = baseEvents()
    const h = await harness({
      compaction: {},
      responses: (command, spec) => (command === 'status' ? scenario.status() : baseResponses(command, spec)),
      events, surfaceSeqs: [0, 1, 3, 5],
    })
    await h.tool().execute(finishArgs, h.exec('call-finish'))
    assert.notEqual(h.services.workRound.sessionView(SESSION).pending, null, `${name}: finish 之后必须有 pending`)
    const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')))
    const view = h.services.workRound.sessionView(SESSION)
    if (scenario.expectCleared) {
      assert.equal(status.hostRound.pending, null, `${name}: 严格确认后必须清 pending`)
      assert.equal(view.pending, null, `${name}: 内存 pending 也必须清`)
    } else {
      assert.notEqual(status.hostRound.pending, null, `${name}: ⛔ 不可判/不一致时不得清待压缩轮`)
      assert.notEqual(view.pending, null, `${name}: ⛔ 内存 pending 必须保留`)
    }
    if (scenario.expectCleared) continue
    const verdict = status.host_recovery.reconciliation.verdict
    assert.equal(verdict, scenario.expectVerdict, `${name}: 对账结论应为 ${scenario.expectVerdict}（实际 ${verdict}）`)
  }
})

test('重建 pending 的严格条件：Python status 缺 session / 缺 request / 不匹配 / pending 非 true 一律不 adopt', async () => {
  const first = await finishedAndAckedScenario({ statusAfterAck: () => pendingStatusResponse() })
  const scenarios = {
    // 正例对照
    'python-pending': { status: pendingStatusResponse(), expectAdopt: true },
    // 负例：形状不可判或不匹配 ⇒ 不重建（也不清任何东西）
    'missing-session': { status: pendingStatusResponse({ omitSession: true }), expectAdopt: false },
    'missing-request': { status: pendingStatusResponse({ omitRequest: true }), expectAdopt: false },
    'session-mismatch': { status: pendingStatusResponse({ session: 'session-other' }), expectAdopt: false },
    'request-mismatch': { status: pendingStatusResponse({ requestId: 'req-other' }), expectAdopt: false },
    'not-pending': { status: ackedStatusResponse({ withAck: false }), expectAdopt: false },
    'empty-pending': { status: { ok: true, pending_compaction: [] }, expectAdopt: false },
    'status-error': { status: { ok: false, error: '账读不出来' }, expectAdopt: false },
  }
  for (const [name, scenario] of Object.entries(scenarios)) {
    let compactionCalls = 0
    const rebuilt = await harness({
      compaction: {
        constructor: { name: 'FakeBasicCompactionEngine' },
        compactIncremental: async () => { compactionCalls += 1; return { status: 'skipped', reason: 'empty-surface' } },
      },
      responses: command => (command === 'status' ? scenario.status : baseResponses(command)),
      events: first.events, surfaceSeqs: [0, 1, 3, 5, 7, 8],
      stateDir: path.join(first.h.dir, `state-adopt-${name}`),
    })
    const status = JSON.parse(await rebuilt.tool().execute({ action: 'status', exp: 'e1' }, rebuilt.exec('call-status')))
    assert.equal(status.host_recovery.adopted_from_history, scenario.expectAdopt, `${name}: adopt 判定不符`)
    if (scenario.expectAdopt) {
      assert.equal(status.hostRound.pending.round_id, 'r1')
      continue
    }
    assert.equal(status.hostRound.pending, null, `${name}: ⛔ 不可判的形状不得重建 pending`)
    await rebuilt.ctx.emit('agent/pre-step', { agent: rebuilt.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    assert.equal(rebuilt.ackCalls().length, 0, `${name}: 不 adopt 就不会有 ack`)
    assert.equal(compactionCalls, 0, `${name}: 不 adopt 就不会调摘要模型`)
  }
})

test('截短回执：只恢复同一调用的原始证明，压缩仍按替换后的编号判断', async () => {
  const first = await finishedAndAckedScenario()
  for (const mode of ['valid', 'wrong-step', 'wrong-range', 'error', 'conflict']) {
    const events = []
    const push = (type, data, surfaceOp) => events.push({ seq: events.length, time: events.length * 1000, type, data, surfaceOp })
    const text = value => [{ type: 'text', text: value }]
    const compress = (compactionId, shadowedSeqs) => {
      const start = shadowedSeqs[0], end = shadowedSeqs.at(-1)
      const content = text('This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context. ' + compactionId)
      push('compaction/start', { turn: 1, compactionId })
      push('compaction/summary', { compactionId, shadowedSeqs, shadowedRange: { start, end }, summary: structuredClone(content) })
      push('user/message', { source: { kind: 'compact-checkpoint', compactionId }, content }, { op: 'replace', startSeq: start, endSeq: end })
      push('compaction/end', { turn: 1, compactionId })
    }
    push('user/message', {}, 'append')
    compress('prior', [0])
    push('assistant/message', { toolCalls: [{ id: 'call-finish' }] }, 'append')
    push('tool/call', { turn: 1, step: 1, callId: 'call-finish', name: 'work_round', arguments: JSON.stringify(finishArgs) })
    const result = value => ({ turn: 1, step: 1, message: { toolCallId: 'call-finish', source: { callId: 'call-finish' }, isError: false, content: text(value) } })
    const raw = first.receipt
    push('tool/result', result(raw), 'append')
    push('user/message', {}, 'append')
    const replacement = { ...result(mode === 'conflict' ? '{"ok":false}' : raw.slice(0, 128) + '\n[truncated]') }
    if (mode === 'wrong-step') replacement.step++
    if (mode === 'error') replacement.message.isError = true
    push('tool/result', replacement, { op: 'replace', startSeq: mode === 'wrong-range' ? 5 : 7, endSeq: 7 })
    compress('current', [3, 5, 9])
    const rebuilt = await harness({ events, surfaceSeqs: [0, 12], stateDir: path.join(first.h.dir, mode),
      responses: (cmd, spec) => cmd === 'status' ? pendingStatusResponse() : cmd === 'ack-compaction' ? { ok: true, acked: ['r1'], scope: 'overall', trust: 'hmac', hmac_verified: true } : baseResponses(cmd, spec) })
    const status = JSON.parse(await rebuilt.tool().execute({ action: 'status', exp: 'e1' }, rebuilt.exec('call-status')))
    assert.equal(status.host_recovery.adopted_from_history, mode === 'valid', mode)
    await rebuilt.ctx.emit('agent/pre-step', { agent: rebuilt.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    assert.equal(rebuilt.ackCalls().length, mode === 'valid' ? 1 : 0, mode)
  }
})

test('崩溃恢复：只有 Python status 说该轮仍待压缩才 adopt，然后照常压缩 + ack', async () => {
  const first = await finishedAndAckedScenario({ statusAfterAck: () => pendingStatusResponse() })
  // 不跑安全点：模拟「Python 已 finish，但 Host 进程没了」——内存里没有 pending，历史里有 finish 回执。
  const pendingStatus = pendingStatusResponse()
  const responses = (command, spec) => {
    if (command === 'status') return pendingStatus
    if (command === 'ack-compaction') return { ok: true, replayed: false, acked: ['r1'], scope: 'round', trust: 'hmac', hmac_verified: true }
    return baseResponses(command, spec)
  }
  let compactionCalls = 0
  let surfaceRef
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      compactionCalls += 1
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c9', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const rebuilt = await harness({
    compaction, responses, events: first.events, surfaceSeqs: [0, 1, 3, 5, 7, 8], stateDir: path.join(first.h.dir, 'state-recovery'),
  })
  surfaceRef = { setSurface: rebuilt.setSurface }
  const status = JSON.parse(await rebuilt.tool().execute({ action: 'status', exp: 'e1' }, rebuilt.exec('call-status')))
  assert.equal(status.host_recovery.adopted_from_history, true, 'Python 确认仍待压缩时应当恢复 pending')
  assert.equal(status.hostRound.pending.round_id, 'r1')
  await rebuilt.ctx.emit('agent/pre-step', { agent: rebuilt.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(compactionCalls, 1)
  assert.equal(rebuilt.ackCalls().length, 1, '恢复出来的 pending 照常压缩 + ack 一次')
  assert.equal(rebuilt.services.workRound.sessionView(SESSION).pending, null)
})

test('ack 并发：turn 安全点与 idle 安全点同时触发，只跑一次压缩、只发一次 ack', async () => {
  let compactionCalls = 0
  let surfaceRef
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      compactionCalls += 1
      await new Promise(resolve => setTimeout(resolve, 20))
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  await Promise.all([
    h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal }),
    h.ctx.emit('agent/status', { agent: h.agent, status: 'idle' }),
    h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')),
  ])
  assert.equal(compactionCalls, 1, '并发安全点只允许一次摘要调用')
  assert.equal(h.ackCalls().length, 1, '⛔ 同一轮绝不并发发两次 ack-compaction')
  assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
})

test('ack 被 Python 拒绝/失败但 status 严格确认已确认过：清 pending + 记账，不再无限补确认', async () => {
  let compactionCalls = 0
  let surfaceRef
  let acked = false
  const responses = (command, spec) => {
    if (command === 'ack-compaction') {
      // 复刻真实事故：Python 侧早已确认 ⇒ 退出码 2「covers 里的轮次不在待压缩状态」
      throw Object.assign(new Error('Python ack-compaction 退出码 2：covers 里的轮次不在「待压缩」状态'), { code: 'WORK_ROUND_PYTHON_FAILED' })
    }
    if (command === 'status') return acked ? ackedStatusResponse() : pendingStatusResponse()
    return baseResponses(command, spec)
  }
  const compaction = {
    constructor: { name: 'FakeBasicCompactionEngine' },
    compactIncremental: async () => {
      compactionCalls += 1
      surfaceRef.setSurface([0, 9, 8])
      return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
    },
  }
  const events = baseEvents()
  const h = await harness({ compaction, responses, events, surfaceSeqs: [0, 1, 3, 5] })
  surfaceRef = { setSurface: h.setSurface }
  const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
  events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
  events.push(resultEvent(7, 'call-finish', receipt))
  events.push(userEvent(8))
  h.setSurface([0, 1, 3, 5, 7, 8])
  acked = true // Python 侧其实已经确认过（事故现场）
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
  assert.equal(h.ackCalls().length, 1, '尝试补确认一次（因 Python 已确认而失败）')
  const view = h.services.workRound.sessionView(SESSION)
  assert.equal(view.pending, null, 'status 严格确认后必须清掉 pending（不再无限补确认）')
  const ledger = JSON.parse(await fs.readFile(path.join(h.stateDir, 'acked-rounds.json'), 'utf8'))
  assert.equal(Object.keys(ledger).length, 1)
  assert.equal(Object.values(ledger)[0].source, 'python-status-after-ack-failure')
  // 之后的安全点不再压缩、不再补 ack
  await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 3, step: 1, signal: new AbortController().signal })
  assert.equal(compactionCalls, 1, '⛔ 不再跑摘要')
  assert.equal(h.ackCalls().length, 1, '⛔ 不再补第二次 ack')
})

test('范围门：未绑定专题 / 绑定查询失败都不调摘要模型、不 ack、保留 pending，status 带 scope 诊断', async () => {
  for (const scenario of ['unbound', 'throws', 'module-missing']) {
    let compactionCalls = 0
    const compaction = {
      constructor: { name: 'FakeBasicCompactionEngine' },
      compactIncremental: async () => { compactionCalls += 1; return { status: 'skipped', reason: 'empty-surface' } },
    }
    const events = baseEvents()
    const boundTopics = scenario === 'unbound'
      ? async () => []
      : (scenario === 'throws' ? async () => { throw new Error('topics.sqlite 损坏') } : undefined)
    const h = await harness({
      compaction, responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5],
      ...(scenario === 'module-missing' ? { topicBindingModule: path.join(os.tmpdir(), 'no-such-binding-module.mjs') } : { boundTopics }),
    })
    const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
    events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
    events.push(resultEvent(7, 'call-finish', receipt))
    events.push(userEvent(8))
    h.setSurface([0, 1, 3, 5, 7, 8])
    await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    assert.equal(compactionCalls, 0, `${scenario}: 范围门不通过时⛔ 不得调用摘要模型`)
    assert.equal(h.ackCalls().length, 0, `${scenario}: 范围门不通过时⛔ 不得 ack`)
    const view = h.services.workRound.sessionView(SESSION)
    assert.notEqual(view.pending, null, `${scenario}: 轮必须保持「已结束待压缩」`)
    assert.equal(view.pending.lastFailure.stage, 'scope')
    assert.match(view.pending.lastFailure.reason, /专题绑定/)
    const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')))
    assert.equal(status.compaction_scope.ok, false)
    assert.equal(status.compaction_scope.projectRoot, h.projectRoot)
    assert.equal(status.compaction_scope.session, SESSION)
    assert.deepEqual(status.compaction_scope.topics, [])
    assert.equal(status.hostRound.pending.round_id, 'r1', 'status 不得因为范围不通过就清 pending')
  }
})

/** 真实 SQLite 专题库 fixture：建 topics / topic_sessions 两张表并插入一条绑定（可调代际/任期/损坏）。 */
async function writeTopicDatabase(projectRoot, {
  session = SESSION, topicId = 'topic-real-1', status = 'active',
  generation = 1, leaderGeneration = 1, topicSessionGeneration = 1,
  sessionStatus = 'open', endedAt = null, broken = false, extraTopics = [],
} = {}) {
  const stateDir = path.join(projectRoot, 'AutoDL实验', '框架', 'state')
  await fs.mkdir(stateDir, { recursive: true })
  const filename = path.join(stateDir, 'topics.sqlite')
  if (broken) {
    await fs.writeFile(filename, 'broken sqlite（不是真正的数据库文件）', 'utf8')
  } else {
    const { DatabaseSync } = await import('node:sqlite')
    const db = new DatabaseSync(filename)
    try {
      db.exec(`CREATE TABLE topics (id TEXT PRIMARY KEY, generation INTEGER, leader_generation INTEGER,
        leader_session_id TEXT, status TEXT)`)
      db.exec(`CREATE TABLE topic_sessions (topic_id TEXT, generation INTEGER, session_id TEXT,
        status TEXT, ended_at TEXT)`)
      db.prepare('INSERT INTO topics VALUES (?,?,?,?,?)').run(topicId, generation, leaderGeneration, session, status)
      db.prepare('INSERT INTO topic_sessions VALUES (?,?,?,?,?)')
        .run(topicId, topicSessionGeneration, session, sessionStatus, endedAt)
      // 其它专题（同库、别的会话/别的代际）：用来证明「未绑定不压其它 topic」。
      for (const extra of extraTopics) {
        db.prepare('INSERT INTO topics VALUES (?,?,?,?,?)')
          .run(extra.id, extra.generation ?? 1, extra.leaderGeneration ?? 1, extra.session, extra.status ?? 'active')
        db.prepare('INSERT INTO topic_sessions VALUES (?,?,?,?,?)')
          .run(extra.id, extra.topicSessionGeneration ?? (extra.leaderGeneration ?? 1), extra.session, extra.sessionStatus ?? 'open', extra.endedAt ?? null)
      }
    } finally { db.close() }
  }
  // 真实权威查询模块的绝对路径（冻结 release 里不做静态相对 import，运行时按 projectRoot/config 解析绝对路径动态 import）
  return { filename, modulePath: REAL_BINDING_MODULE }
}

test('范围门（真实模块 + 真实 SQLite fixture）：绑定正例压缩，代际失效/解绑/坏库一律不调摘要', async () => {
  const cases = [
    // 真实 boundTopics 的判据：当前代际（leader_generation==generation）+ open 任期 + 专题 active/paused
    { name: 'bound-current-generation', db: { generation: 1, leaderGeneration: 1 }, expectOk: true, expectCode: null, topics: ['topic-real-1'] },
    { name: 'paused-topic-still-bound', db: { status: 'paused' }, expectOk: true, expectCode: null, topics: ['topic-real-1'] },
    { name: 'stale-generation', db: { generation: 1, leaderGeneration: 2, topicSessionGeneration: 2 }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
    { name: 'unbound-other-session', db: { session: 'session-someone-else' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
    { name: 'ended-tenure', db: { endedAt: '2026-12-03T00:00:00.000Z' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
    { name: 'closed-topic', db: { status: 'closed' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
    { name: 'broken-database', db: { broken: true }, expectOk: false, expectCode: 'WORK_ROUND_TOPIC_BINDING_FAILED', topics: [] },
  ]
  for (const item of cases) {
    const events = baseEvents()
    let compactionCalls = 0
    let surfaceRef
    const h = await harness({
      compaction: {
        constructor: { name: 'FakeBasicCompactionEngine' },
        compactIncremental: async () => {
          compactionCalls += 1
          surfaceRef.setSurface([0, 9, 8])
          return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
        },
      },
      responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5],
      // 用仓库里**真实**的权威模块（boundTopics）解析，不注入 mock：证明我们复用同一套 SQL/代际/任期判据。
      topicBindingModule: REAL_BINDING_MODULE,
    })
    surfaceRef = { setSurface: h.setSurface }
    await writeTopicDatabase(h.projectRoot, item.db)
    const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
    events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
    events.push(resultEvent(7, 'call-finish', receipt))
    events.push(userEvent(8))
    h.setSurface([0, 1, 3, 5, 7, 8])
    const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')))
    assert.equal(status.compaction_scope.bindingAvailable, true, `${item.name}: 真实模块必须可用`)
    assert.equal(status.compaction_scope.ok, item.expectOk, `${item.name}: 范围门判定不符（${JSON.stringify(status.compaction_scope)}）`)
    if (item.expectOk) {
      assert.deepEqual(status.compaction_scope.topics, item.topics, `${item.name}: 必须读到真实绑定专题`)
      assert.equal(status.compaction_scope.code, null)
    } else {
      assert.equal(status.compaction_scope.code, item.expectCode, `${item.name}: 错误码不符`)
      assert.deepEqual(status.compaction_scope.topics, [], `${item.name}: 不得凭空得到绑定`)
    }
    await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    if (item.expectOk) {
      assert.equal(compactionCalls, 1, `${item.name}: 绑定成立才允许调摘要`)
      assert.equal(h.ackCalls().length, 1, `${item.name}: 绑定成立才允许 ack`)
      assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
    } else {
      assert.equal(compactionCalls, 0, `${item.name}: ⛔ 范围不通过不得调用摘要模型`)
      assert.equal(h.ackCalls().length, 0, `${item.name}: ⛔ 范围不通过不得 ack`)
      const view = h.services.workRound.sessionView(SESSION)
      assert.notEqual(view.pending, null, `${item.name}: 若有未确认轮次必须保留 pending`)
      assert.equal(view.pending.lastFailure.stage, 'scope')
    }
  }
})

/**
 * 范围门的 7 种绑定情形（同一组断言在「显式模块」与「默认公开布局」两种接线方式下都必须成立）。
 * 判据：当前代际（leader_generation==generation）+ open 任期 + 专题 active/paused。
 */
const BINDING_CASES = [
  { name: 'bound-current-generation', db: { generation: 1, leaderGeneration: 1 }, expectOk: true, expectCode: null, topics: ['topic-real-1'] },
  { name: 'paused-topic-still-bound', db: { status: 'paused' }, expectOk: true, expectCode: null, topics: ['topic-real-1'] },
  { name: 'stale-generation', db: { generation: 1, leaderGeneration: 2, topicSessionGeneration: 2 }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
  { name: 'unbound-other-session', db: { session: 'session-someone-else' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
  { name: 'ended-tenure', db: { endedAt: '2026-12-03T00:00:00.000Z' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
  { name: 'closed-topic', db: { status: 'closed' }, expectOk: false, expectCode: 'WORK_ROUND_NO_TOPIC_BINDING', topics: [] },
  { name: 'broken-database', db: { broken: true }, expectOk: false, expectCode: 'WORK_ROUND_TOPIC_BINDING_FAILED', topics: [] },
]

test('范围门（默认公开布局、⛔ 不注入 topicBindingModule）：默认就能发现真实模块；7 情形与显式接线一致', async () => {
  for (const item of BINDING_CASES) {
    const events = baseEvents()
    let compactionCalls = 0
    let surfaceRef
    const h = await harness({
      compaction: {
        constructor: { name: 'FakeBasicCompactionEngine' },
        compactIncremental: async () => {
          compactionCalls += 1
          surfaceRef.setSurface([0, 9, 8])
          return { status: 'compacted', result: { compactionId: 'c1', startSeq: 10, summarySeq: 11, endSeq: 12, shadowedSeqs: [1, 3, 5, 7], shadowedRange: { start: 1, end: 7 }, shadowedTokenCount: 42 } }
        },
      },
      responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5],
      // 关键：两条注入都不给 —— 默认路径必须自己找到仓库里真实的 boundTopics。
      defaultBinding: true,
    })
    surfaceRef = { setSurface: h.setSurface }
    // 同库另放一个「别的会话的有效专题」：未绑定本会话时 ⛔ 不得顺带压它。
    await writeTopicDatabase(h.projectRoot, {
      ...item.db,
      extraTopics: [{ id: 'topic-other-session', session: 'session-other', generation: 1, leaderGeneration: 1, status: 'active' }],
    })
    const receipt = await h.tool().execute(finishArgs, h.exec('call-finish'))
    events.push(callEvent(6, 'call-finish', 'work_round', finishArgs))
    events.push(resultEvent(7, 'call-finish', receipt))
    events.push(userEvent(8))
    h.setSurface([0, 1, 3, 5, 7, 8])
    const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')))
    assert.equal(status.compaction_scope.bindingAvailable, true, `${item.name}: 默认布局就必须能找到真实绑定模块`)
    assert.equal(status.compaction_scope.bindingSource, REAL_BINDING_MODULE, `${item.name}: 默认发现到的必须是仓库里那个真实模块`)
    assert.equal(status.compaction_scope.bindingOrigin, 'plugin-sibling', `${item.name}: 默认发现的来源应是插件同级源码布局`)
    assert.equal(status.compaction_scope.ok, item.expectOk, `${item.name}: 范围门判定不符（${JSON.stringify(status.compaction_scope)}）`)
    if (item.expectOk) {
      assert.deepEqual(status.compaction_scope.topics, item.topics, `${item.name}: 只允许本会话当前代际的有效绑定`)
      assert.equal(status.compaction_scope.code, null)
    } else {
      assert.equal(status.compaction_scope.code, item.expectCode, `${item.name}: 错误码不符`)
      assert.deepEqual(status.compaction_scope.topics, [], `${item.name}: 不得凭空得到绑定，也不得顺带压别的专题`)
    }
    // 只读库：⛔ 不创建 sidecar（-wal / -shm / -journal 都不许出现）。
    const stateDir = path.join(h.projectRoot, 'AutoDL实验', '框架', 'state')
    assert.deepEqual((await fs.readdir(stateDir)).sort(), ['topics.sqlite'], `${item.name}: 只读查询不得创建 sidecar 或其它文件`)
    await h.ctx.emit('agent/pre-step', { agent: h.agent, messages: [], turn: 2, step: 1, signal: new AbortController().signal })
    if (item.expectOk) {
      assert.equal(compactionCalls, 1, `${item.name}: 绑定成立才允许调摘要`)
      assert.equal(h.ackCalls().length, 1, `${item.name}: 绑定成立才允许 ack`)
      assert.equal(h.services.workRound.sessionView(SESSION).pending, null)
    } else {
      assert.equal(compactionCalls, 0, `${item.name}: ⛔ 范围不通过不得调用摘要模型`)
      assert.equal(h.ackCalls().length, 0, `${item.name}: ⛔ 范围不通过不得 ack`)
      const view = h.services.workRound.sessionView(SESSION)
      assert.notEqual(view.pending, null, `${item.name}: 若有未确认轮次必须保留 pending`)
      assert.equal(view.pending.lastFailure.stage, 'scope')
    }
  }
})

test('范围门（默认公开布局）：只读传入的 projectRoot，⛔ 不跨 scope 借用别的项目的绑定库', async () => {
  const events = baseEvents()
  const h = await harness({
    compaction: { constructor: { name: 'FakeBasicCompactionEngine' }, compactIncremental: async () => ({ status: 'skipped', reason: 'empty-surface' }) },
    responses: baseResponses, events, surfaceSeqs: [0, 1, 3, 5], defaultBinding: true,
  })
  // 兄弟目录里放一份**绑定本会话**的真实库：本项目根没有库 ⇒ 必须判「无绑定」，⛔ 不能去别处找。
  const sibling = path.join(path.dirname(h.projectRoot), 'other-project')
  await writeTopicDatabase(sibling, { session: SESSION })
  const status = JSON.parse(await h.tool().execute({ action: 'status', exp: 'e1' }, h.exec('call-status')))
  assert.equal(status.compaction_scope.bindingAvailable, true, '模块本身可用（不是「模块缺失」糊过去）')
  assert.equal(status.compaction_scope.ok, false)
  assert.equal(status.compaction_scope.code, 'WORK_ROUND_NO_TOPIC_BINDING', '本项目根没有库 ⇒ 无绑定，⛔ 不许借用别处')
  assert.deepEqual(status.compaction_scope.topics, [])
  // 兄弟库必须原样只读（没有新建任何文件）
  assert.deepEqual((await fs.readdir(path.join(sibling, 'AutoDL实验', '框架', 'state'))).sort(), ['topics.sqlite'])
})

test('默认绑定发现（真实模块 import + 临时目录）：项目 install 布局 / 插件同级布局都可解析；显式错路径与全缺都清晰 fail-closed', async () => {
  const { resolveTopicBindingModule } = await import('./index.mjs')
  const realBytes = await fs.readFile(REAL_BINDING_MODULE)
  const realSha = (await import('node:crypto')).createHash('sha256').update(realBytes).digest('hex')

  // ① 插件同级源码布局（本仓默认路径）：projectRoot 与它无关也能发现。
  const sourceLayout = await resolveTopicBindingModule({ projectRoot: path.join(os.tmpdir(), 'no-such-project-root'), pluginDir: PLUGIN_DIR })
  assert.equal(sourceLayout.available, true)
  assert.equal(sourceLayout.origin, 'plugin-sibling')
  assert.equal(sourceLayout.source, REAL_BINDING_MODULE)
  assert.equal(sourceLayout.sha256, realSha, 'sha256 必须等于真实模块字节哈希')
  assert.equal(typeof sourceLayout.fn, 'function')

  // ② 已部署项目布局 `<projectRoot>/install/dsh-status-review/binding.mjs`（真实字节拷贝，不是假模块）。
  const deployedRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-deployed-'))
  const deployedFile = path.join(deployedRoot, 'install', 'dsh-status-review', 'binding.mjs')
  await fs.mkdir(path.dirname(deployedFile), { recursive: true })
  await fs.copyFile(REAL_BINDING_MODULE, deployedFile)
  const emptyPlugin = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-noplugin-'))
  const deployed = await resolveTopicBindingModule({ projectRoot: deployedRoot, pluginDir: emptyPlugin })
  assert.equal(deployed.available, true)
  assert.equal(deployed.origin, 'project-install')
  assert.equal(deployed.source, deployedFile)
  assert.equal(deployed.sha256, realSha)

  // ③ 全缺：项目根与插件目录都没有 binding.mjs ⇒ 明确 fail-closed，列出试过的位置，⛔ 不假装 ready。
  const missingRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-empty-root-'))
  const nowhere = await resolveTopicBindingModule({ projectRoot: missingRoot, pluginDir: emptyPlugin })
  assert.equal(nowhere.available, false, '⛔ 找不到就是不可用')
  assert.equal(nowhere.fn, undefined)
  assert.equal(nowhere.tried.length, 2, '两条默认候选都要如实记录')
  for (const item of nowhere.tried) assert.ok(item.path.endsWith(path.join('dsh-status-review', 'binding.mjs')), `候选路径形状不对：${item.path}`)
  assert.match(nowhere.error, /dsh-status-review/, '错误必须点名缺什么、试过哪里')

  // ④ 显式配置错路径：只认这一条，⛔ 不偷偷回退到默认布局（否则「配置写错」会被静默掩盖）。
  const wrongExplicit = path.join(emptyPlugin, 'no-such-binding.mjs')
  const explicitBad = await resolveTopicBindingModule({ projectRoot: deployedRoot, pluginDir: PLUGIN_DIR, topicBindingModule: wrongExplicit })
  assert.equal(explicitBad.available, false)
  assert.equal(explicitBad.tried.length, 1, '显式来源不再叠加默认候选')
  assert.equal(explicitBad.tried[0].origin, 'config')
  // ⑤ 相对路径显式配置同样拒绝（⛔ 不按 cwd 解析）。
  const relative = await resolveTopicBindingModule({ projectRoot: deployedRoot, pluginDir: PLUGIN_DIR, topicBindingModule: 'install/dsh-status-review/binding.mjs' })
  assert.equal(relative.available, false)
  assert.match(relative.error, /绝对路径/)
})

test('未绑定且本地无缓存：以 Python 阻塞记录为准，不确认、不抹除', async () => {
  const h = await harness({ compaction: {}, boundTopics: async () => [], events: [], surfaceSeqs: [],
    responses: command => command === 'status' ? pendingStatusResponse() : baseResponses(command) })
  const status = JSON.parse(await h.tool().execute({ action:'status', exp:'e1' }, h.exec('status-only')))
  assert.equal(status.hostRound.pending, null)
  assert.equal(status.blocking_pending.length, 1)
  assert.equal(status.compaction_scope.code, 'WORK_ROUND_NO_TOPIC_BINDING')
  assert.equal(h.ackCalls().length, 0)
  assert.doesNotMatch(status.notes.join(' '), /当前没有待压缩的轮/)
  assert.match(status.notes.join(' '), /Python.*待压缩/)
})

test('historical diagnostic only',async()=>{
 const first=await finishedAndAckedScenario()
 for(const mode of ['covered','missing-end','wrong-checkpoint','still-visible','db-error','failed-end']){
   const events=structuredClone(first.events).filter(e=>e.seq<=7)
   events.find(e=>e.seq===7).surfaceOp='append'
   events.push({seq:10,type:'compaction/summary',data:{compactionId:'a',shadowedSeqs:[7]}},{seq:11,type:'user/message',data:{source:{kind:'compact-checkpoint',compactionId:mode==='wrong-checkpoint'?'b':'a'}},surfaceOp:{op:'replace',startSeq:7,endSeq:7}})
   if(mode!=='missing-end')events.push({seq:12,type:'compaction/end',data:{compactionId:'a',...(mode==='failed-end'?{error:'failed'}:{})}})
   let runs=0
   const h=await harness({events,compaction:{compactIncremental:async()=>{runs++;throw Error('forbidden')}},boundTopics:async()=>{if(mode==='db-error')throw Error('offline');return []},surfaceSeqs:mode==='still-visible'?[0,7]:[0,11],stateDir:path.join(first.h.dir,mode),responses:(cmd,spec)=>cmd==='status'?pendingStatusResponse():baseResponses(cmd,spec)})
   const status=JSON.parse(await h.tool().execute({action:'status',exp:'e1'},h.exec('call-status')))
   assert.equal(status.hostRound.pending.round_id,'r1');assert.deepEqual(status.host_recovery.historical_coverage,mode==='db-error'?null:{covered:mode==='covered',acknowledged:false,diagnostic_only:true},mode)
   await h.ctx.emit('agent/pre-step',{agent:h.agent,messages:[],turn:2,step:1,signal:new AbortController().signal})
   assert.equal(runs,0);assert.equal(h.ackCalls().length,0);assert.ok(h.services.workRound.sessionView(SESSION).pending)
 }
})
test('重建插件后只允许原专题和原任期继续确认，拒绝损坏指纹', async () => {
  const first = await finishedAndAckedScenario()
  const events = structuredClone(first.events).filter(e => e.seq <= 7)
  events.find(e => e.seq === 7).surfaceOp = 'append'
  events.push({seq:10,type:'compaction/summary',data:{compactionId:'a',shadowedSeqs:[7]}},
    {seq:11,type:'user/message',data:{source:{kind:'compact-checkpoint',compactionId:'a'}},surfaceOp:{op:'replace',startSeq:7,endSeq:7}},
    {seq:12,type:'compaction/end',data:{compactionId:'a'}})
  let fixtureDir, runs = 0
  async function rebuild(id, generation, flush) {
    const h = await harness({fixtureDir, events, surfaceSeqs:[0,11], boundTopics:async()=>[{id,generation}],
      compaction:{compactIncremental:async()=>{runs++;throw Error('unexpected')}},
      responses:(cmd,spec)=>cmd==='status'?pendingStatusResponse():cmd==='ack-compaction'?{ok:true,acked:['r1'],scope:'round',trust:'hmac',hmac_verified:true}:baseResponses(cmd,spec)})
    fixtureDir = h.dir
    h.flushState.returns = flush
    const status = JSON.parse(await h.tool().execute({action:'status',exp:'e1'},h.exec('call-status')))
    assert.equal(status.hostRound.pending.round_id,'r1')
    await h.ctx.emit('agent/pre-step',{agent:h.agent,messages:[],turn:2,step:1,signal:new AbortController().signal})
    return h
  }
  assert.match(JSON.parse(first.receipt).pending.binding_sha256, /^[a-f0-9]{64}$/)
  for (const [id, generation] of [['different',1],['topic-w1',2]]) {
    const early = await rebuild(id,generation,true)
    assert.equal(early.ackCalls().length,0)
    assert.equal(early.flushState.calls,0)
    assert.equal(early.services.workRound.sessionView(SESSION).pending.lastFailure.code,'WORK_ROUND_BINDING_CHANGED')
    await assert.rejects(fs.readdir(path.join(early.stateDir,'confirmation-bindings')), {code:'ENOENT'})
  }
  const original = await rebuild('topic-w1',1,false)
  assert.equal(original.ackCalls().length,0);assert.equal(original.flushState.calls,1)
  const dir = path.join(original.stateDir,'confirmation-bindings')
  const names = await fs.readdir(dir);assert.equal(names.length,1)
  const file = path.join(dir,names[0]), bytes = await fs.readFile(file,'utf8')
  assert.match(bytes,/^[a-f0-9]{64}$/)
  for (const [id,generation] of [['topic-other',1],['topic-w1',2]]) {
    const h = await rebuild(id,generation,true)
    assert.equal(h.ackCalls().length,0);assert.equal(h.services.workRound.sessionView(SESSION).pending.lastFailure.code,'WORK_ROUND_BINDING_CHANGED')
    assert.equal(await fs.readFile(file,'utf8'),bytes)
  }
  await fs.writeFile(file,'broken')
  const broken = await rebuild('topic-w1',1,true)
  assert.equal(broken.ackCalls().length,0);assert.equal(await fs.readFile(file,'utf8'),'broken')
  await fs.writeFile(file,bytes)
  const same = await rebuild('topic-w1',1,true)
  assert.equal(same.ackCalls().length,1);assert.equal(runs,0)
})

test('historical confirmation recheck',async()=>{
 const first=await finishedAndAckedScenario({boundTopics:async()=>[{id:'fixture',generation:1}]})
 const multi=await finishedAndAckedScenario({boundTopics:async()=>[{id:'fixture',generation:1},{id:'b',generation:2}]})
 for(const mode of ['covered','missing-end','wrong-checkpoint','still-visible','db-error','failed-end','bad-summary','bad-evidence','lost-binding','status-changed','topic','generation','malformed','foreign','duplicate','db-lost','reordered']){
   const events=structuredClone(mode==='reordered'?multi.events:first.events).filter(e=>e.seq<=7)
   events.find(e=>e.seq===7).surfaceOp='append'
   events.push({seq:10,type:'compaction/summary',data:{compactionId:'a',shadowedSeqs:[7]}},{seq:11,type:'user/message',data:{source:{kind:'compact-checkpoint',compactionId:mode==='wrong-checkpoint'?'b':'a'}},surfaceOp:{op:'replace',startSeq:7,endSeq:7}})
   if(mode!=='missing-end')events.push({seq:12,type:'compaction/end',data:{compactionId:'a',...(mode==='failed-end'?{error:'failed'}:{})}})
   let runs=0, revoked=false
   const boundTopics=async()=>{
     if(mode==='db-error'||(revoked&&mode==='db-lost'))throw Error('offline')
     if(revoked&&mode==='lost-binding')return []
     const row={id:'fixture', generation:1, session_id:SESSION}
     if(revoked){
       if(mode==='topic')row.id='other'
       if(mode==='generation')row.generation++
       if(mode==='malformed')delete row.generation
       if(mode==='foreign')row.session_id='other'
       if(mode==='duplicate')return [row,row]
     }
     if(mode==='reordered')return revoked?[{id:'b',generation:2},row]:[row,{id:'b',generation:2}]
     return [row]
   }
   const h=await harness({events,compaction:{compactIncremental:async()=>{runs++;throw Error('forbidden')}},boundTopics,surfaceSeqs:mode==='still-visible'?[0,7]:[0,11],stateDir:path.join(first.h.dir,mode),responses:(cmd,spec)=>cmd==='status'?pendingStatusResponse(revoked&&mode==='status-changed'?{requestId:'other'}:{}):cmd==='ack-compaction'?{ok:true,acked:['r1'],scope:'round',trust:'hmac',hmac_verified:true}:baseResponses(cmd,spec)})
   const status=JSON.parse(await h.tool().execute({action:'status',exp:'e1'},h.exec('call-status')))
   assert.equal(status.hostRound.pending.round_id,'r1')
   Object.defineProperty(h.flushState,'returns',{get(){revoked=true;return true}})
   if(mode==='bad-evidence')await fs.appendFile(status.hostRound.pending.evidence_path,'changed')
   if(mode==='bad-summary'){
     const list=(await fs.readdir(h.projectRoot,{recursive:true})).filter(x=>x.endsWith('r1.summary.txt'));assert.equal(list.length,1);await fs.appendFile(path.join(h.projectRoot,list[0]),'changed')
   }
   await h.ctx.emit('agent/pre-step',{agent:h.agent,messages:[],turn:2,step:1,signal:new AbortController().signal})
   const allowed=mode==='covered'||mode==='reordered'
   if(['topic','generation','malformed','foreign','duplicate','db-lost','lost-binding','status-changed','reordered'].includes(mode))assert.equal(revoked,true,mode)
   if(['topic','generation'].includes(mode)){
     assert.equal(h.ackCalls().length,0,mode)
     await h.ctx.emit('agent/pre-step',{agent:h.agent,messages:[],turn:3,step:1,signal:new AbortController().signal})
     assert.equal(h.services.workRound.sessionView(SESSION).pending.lastFailure.code,'WORK_ROUND_BINDING_CHANGED')
   }
   assert.equal(h.ackCalls().length,allowed?1:0,mode);assert.equal(Boolean(h.services.workRound.sessionView(SESSION).pending),!allowed,mode)
 }
})
