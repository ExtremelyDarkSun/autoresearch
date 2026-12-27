// GENERATED-BY: DSH 子 agent（goal-observer repair 派工任务，2026-12-15）
// LAST-EDIT: 2026-12-15（首版定点 mock 回归：共用派修回执口径、失败/未确认不重派、requestId 状态查询、ready 非 recovered、
//            归属/代际/卸载/跨作用域失效不投递；观察故障与提问转交故障两处接线，空答/暂停不派修）。
// PURPOSE: repair-dispatch.mjs 的离线回归 + index.mjs / question-handoff-provider.mjs 的派修接线断言。
// ORIGIN: 父任务「共用派修函数」；referenced local continuable-observer.mjs 回执收口；framework-repair/index.mjs submit(wait:false)。
// BOUNDARY: 全部内存 fake（continuation/pool/binding/notifier/repair/agent）+ 自建 os.tmpdir 临时身份目录；无真实模型/网络/DB/profile/发送。
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { createRepairDispatch, repairDispatchText, repairAutoLog } from './repair-dispatch.mjs'
import { createQuestionHandoffProvider } from './question-handoff-provider.mjs'
import { createTurnQueue } from './observer-turn-queue.mjs'
import { continuationKey } from './observer-continuation.mjs'
import { apply, __setObserverClock, __setObserverContinuationFactory, __setObserverSpawn } from './index.mjs'
import { createSimHost, SIM_NOW } from './test-sim-host.mjs'

const roots = []
after(() => {
  for (const dir of roots.splice(0)) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* 清理失败不影响结论 */ }
  }
  __setObserverSpawn(null)
  __setObserverClock(() => Date.now())
  __setObserverContinuationFactory(null)
})

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const deferred = () => {
  const box = {}
  box.promise = new Promise(resolve => { box.resolve = resolve })
  return box
}
async function until(check, label, limit = 2000) {
  const start = Date.now()
  while (Date.now() - start < limit) {
    if (check()) return
    await sleep(2)
  }
  throw new Error(`等待超时：${label}`)
}
async function boundedWait(promise, ms, label) {
  let timer
  const guard = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 未在 ${ms}ms 内收尾`)), ms)
  })
  try {
    return await Promise.race([promise, guard])
  } finally {
    clearTimeout(timer)
  }
}
const tempRoot = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'qa-repair-goal-observer-'))
  roots.push(dir)
  return dir
}

const INPUT = Object.freeze({
  scope: 'goal-observer:test',
  capability: 'framework-defect',
  original_operation: '观察者第 2 轮观察调用',
  error_output: '观察者调用失败：原始错误原文',
  continue_at: '观察者下一轮调用（同一 goal/revision，active+armed）',
  version: '0.0.0-test',
})

function repairHarness({ submit, servicePresent = true, waitMs = 30 } = {}) {
  const agent = { id: 'session-repair-test', session: { id: 'session-repair-test' } }
  const calls = []
  const logs = []
  const service = servicePresent ? {
    submit: (...args) => {
      calls.push(args[0])
      return submit ? submit(...args) : Promise.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-0123456789ab' })
    },
  } : undefined
  const ctx = {
    agents: { get: id => (id === agent.id ? agent : undefined) },
    get: name => (name === 'frameworkRepair' ? service : undefined),
  }
  const log = {
    info: message => logs.push(['info', String(message)]),
    warn: message => logs.push(['warn', String(message)]),
  }
  const dispatch = createRepairDispatch({ ctx, log, receiptWaitMs: waitMs, label: 'test-repair' })
  return { agent, calls, logs, ctx, service, dispatch }
}

test('R1 派修提交：wait:false 一次、原 error/continue_at 原样保留；ready 只给 status 查询且不等于 recovered', async () => {
  const h = repairHarness({
    submit: async () => ({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-0123456789ab', dedupe: 'started', text: '待复试' }),
  })
  const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
  assert.equal(h.calls.length, 1, '同一次失败只提交一次')
  assert.equal(h.calls[0].parent, h.agent, 'parent 必须是精确活 agent')
  assert.equal(h.calls[0].wait, false, 'wait:false 不等待维修完成')
  assert.deepEqual(h.calls[0].input, INPUT, '原始 error_output 与 continue_at 原样保留')
  assert.equal(auto.attempted, true)
  assert.equal(auto.confirmedNotDispatched, false)
  assert.equal(auto.requestId, 'fr-0123456789ab')
  assert.equal(auto.status, 'ready-for-parent-retry')
  assert.equal(auto.current, true)
  const text = repairDispatchText(auto)
  assert.match(text, /framework_repair action=status request_id=fr-0123456789ab/, '有真实 requestId 只给 status 查询口径')
  assert.match(text, /只到待你用原失败操作复试，不等于已恢复/)
  assert.doesNotMatch(text, /服务记录为已恢复/, 'ready 不得报成 recovered')
  assert.doesNotMatch(text, /已修复|修复完成/)
  assert.match(repairAutoLog(auto), /requestId=fr-0123456789ab status=ready-for-parent-retry/)
})

test('R2 归属/作用域/代际未确认或服务缺失：不提交、不报成功', async () => {
  {
    const h = repairHarness()
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => false, input: INPUT })
    assert.equal(h.calls.length, 0, 'eligible=false 不提交')
    assert.equal(auto.attempted, false)
    assert.equal(auto.confirmedNotDispatched, true)
    assert.equal(auto.current, false)
    assert.match(repairDispatchText(auto), /没有自动派工/)
  }
  {
    const h = repairHarness()
    const other = { id: h.agent.id, session: h.agent.session }
    h.ctx.agents.get = id => (id === h.agent.id ? other : undefined)
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 0, '非注册表精确活 agent 不提交')
    assert.equal(auto.confirmedNotDispatched, true)
    assert.equal(auto.current, false)
  }
  {
    const h = repairHarness({ servicePresent: false })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 0)
    assert.equal(auto.attempted, false)
    assert.equal(auto.confirmedNotDispatched, true)
    assert.equal(auto.requestId, '')
    assert.match(repairDispatchText(auto), /没有自动派工：宿主没有 frameworkRepair 服务/)
    assert.doesNotMatch(repairDispatchText(auto), /已恢复|已修复/)
  }
})

test('R3 同步抛出/异步失败/超时/无真实 requestId：未确认不报成功、不重派，晚回执只记日志', async () => {
  {
    const h = repairHarness({ submit: () => { throw new Error('sync-boom') } })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 1)
    assert.equal(auto.attempted, true)
    assert.equal(auto.confirmedNotDispatched, false)
    assert.equal(auto.requestId, '')
    assert.match(auto.reason, /同步抛出.*sync-boom/)
    assert.match(repairDispatchText(auto), /不要当成已派工或已恢复/)
  }
  {
    const h = repairHarness({ submit: async () => { throw new Error('async-boom') } })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 1)
    assert.equal(auto.attempted, true)
    assert.equal(auto.confirmedNotDispatched, false)
    assert.match(auto.reason, /异步失败.*async-boom/)
    assert.match(repairDispatchText(auto), /不要当成已派工或已恢复/)
    assert.match(repairDispatchText(auto), /不要重复提交/)
  }
  {
    const gate = deferred()
    const h = repairHarness({ submit: () => gate.promise, waitMs: 20 })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 1, '超时不重派')
    assert.equal(auto.attempted, true)
    assert.equal(auto.confirmedNotDispatched, false)
    assert.equal(auto.requestId, '')
    assert.match(auto.reason, /20ms 内未返回（未确认是否已派工）/)
    assert.match(repairDispatchText(auto), /不要重复提交/)
    gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-late01234567' })
    await sleep(10)
    assert.ok(h.logs.some(([level, line]) => level === 'info' && line.includes('晚回执') && line.includes('fr-late01234567')), '晚回执只记既有日志')
    assert.equal(h.calls.length, 1, '晚回执不触发第二次提交')
  }
  {
    const h = repairHarness({ submit: async () => ({ ok: false, code: 'FR_DISPATCH_FAILED', text: 'blocked' }) })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 1)
    assert.equal(auto.confirmedNotDispatched, false, 'ok:false 无 id 不能证明没被调用')
    assert.equal(auto.requestId, '')
    assert.match(auto.reason, /FR_DISPATCH_FAILED/)
    assert.match(repairDispatchText(auto), /未确认/)
  }
  {
    const h = repairHarness({ submit: async () => ({ ok: true }) })
    const auto = await h.dispatch.dispatch({ agent: h.agent, eligible: () => true, input: INPUT })
    assert.equal(h.calls.length, 1)
    assert.equal(auto.requestId, '')
    assert.equal(auto.ok, false)
    assert.match(auto.reason, /缺少真实 requestId/)
  }
})

test('R4 回执等待期间归属/代际失效：提交结果仍返回，但 current=false 供调用方停止投递', async () => {
  let stillCurrent = true
  const gate = deferred()
  const h = repairHarness({ submit: () => gate.promise })
  const pending = h.dispatch.dispatch({ agent: h.agent, eligible: () => stillCurrent, input: INPUT })
  await until(() => h.calls.length === 1, 'submit 被调用')
  stillCurrent = false
  gate.resolve({ ok: true, status: 'blocked', requestId: 'fr-stale01234567' })
  const auto = await pending
  assert.equal(auto.requestId, 'fr-stale01234567')
  assert.equal(auto.current, false, '回执到达时归属/代际已失效')
  assert.equal(h.calls.length, 1)
})

test('R5 回执文案：blocked 未完成、recovered 仍需核验、仅明确未派工给 submit 手工入口', () => {
  assert.match(repairDispatchText({ requestId: 'fr-blocked00001', status: 'blocked' }), /blocked=未完成，不是已恢复/)
  const recovered = repairDispatchText({ requestId: 'fr-recovered001', status: 'recovered' })
  assert.match(recovered, /服务记录为已恢复，仍需用原失败操作核验实际结果/)
  assert.match(recovered, /action=status request_id=fr-recovered001/)
  const manual = repairDispatchText({ confirmedNotDispatched: true, reason: '宿主没有 frameworkRepair 服务' })
  assert.match(manual, /没有自动派工：宿主没有 frameworkRepair 服务/)
  assert.match(manual, /action=submit/)
  const unconfirmed = repairDispatchText({ reason: '超时' })
  assert.match(unconfirmed, /未确认/)
  assert.match(unconfirmed, /action=status request_id=实际值/)
  assert.match(unconfirmed, /不要当成已派工或已恢复/)
})

function makeGoal(extra = {}) {
  return { id: 'g1', revision: 1, phase: 'active', activation: 'armed', roundsStarted: 1, objective: '[观察者] 专题：t1。目标：测试', ...extra }
}
function records(agent, kind) {
  return agent.session.events.filter(event => event.type === 'user/message' && event.data?.source?.kind === kind)
}
const recordText = event => (event?.data?.content ?? []).filter(block => block?.type === 'text').map(block => block.text).join('')
const errorRecords = agent => records(agent, 'goal-observer-error')
const observerRecords = agent => records(agent, 'goal-observer')

function setupEntry({ root, repairService, observe } = {}) {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(async () => ({
    calls: [],
    async observe(args) {
      if (observe) return observe(args)
      return { status: 'completed', output: JSON.stringify({ action: 'continue', instruction: '测试指令' }), sessionId: 'fake-child', turn: 1, fresh: false }
    },
    async parkFor() { return { parked: true } },
    persist() { return true },
    async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
    pool: { entries: new Map(), durable: new Map(), async disposeParent() { return { detached: [] } } },
  }))
  const host = createSimHost({ goal: { id: 'g1', revision: 1, phase: 'active', activation: 'armed', roundsStarted: 1, objective: '[观察者] 专题：t1。目标：测试' } })
  const agent = host.createAgent()
  if (repairService !== undefined) {
    const baseGet = host.ctx.get.bind(host.ctx)
    host.ctx.get = (name, ...rest) => (name === 'frameworkRepair' ? repairService : baseGet(name, ...rest))
  }
  apply(host.ctx, { enabled: true, mode: 'continuable', identityPath: path.join(root, 'identity.json'), profileDir: root })
  return { host, agent, controller: new AbortController() }
}

test('R6 index：active/armed 观察者内部故障派修一次并保留 next 一次/fail-open/人类控制', async () => {
  const root = tempRoot()
  const calls = []
  const service = {
    submit: async args => {
      calls.push(args)
      return { ok: true, status: 'ready-for-parent-retry', requestId: 'fr-0123456789ab' }
    },
  }
  const h = setupEntry({ root, repairService: service, observe: async () => { throw new Error('模型调用崩溃原文') } })
  try {
    const decision = await h.host.dispatchPreStep({
      agent: h.agent,
      messages: [h.host.goalRoundMessage({ round: 2 })],
      signal: h.controller.signal,
    })
    assert.equal(decision.kind, 'enter', '失败仍 fail-open')
    assert.equal(h.host.calls.terminal, 1, 'next 恰好一次')
    assert.equal(calls.length, 1, '内部故障派修一次')
    assert.equal(calls[0].parent, h.agent)
    assert.equal(calls[0].wait, false)
    assert.equal(calls[0].input.capability, 'framework-defect')
    assert.match(calls[0].input.error_output, /模型调用崩溃原文/, '原 error 保留')
    assert.equal(calls[0].input.continue_at, '观察者下一轮调用（同一 goal/revision，active+armed）')
    const errors = errorRecords(h.agent)
    assert.equal(errors.length, 1)
    const text = recordText(errors[0])
    assert.match(text, /观察者调用失败/)
    assert.match(text, /framework_repair action=status request_id=fr-0123456789ab/)
    assert.match(text, /不等于已恢复/)
    assert.match(text, /不是新的授权/)
    assert.equal(observerRecords(h.agent).length, 0, '失败不得注入观察指令')
    assert.equal(h.host.goal().phase, 'active')
    assert.equal(h.host.goal().revision, 1)
    assert.equal(h.host.goalCalls.pause.length, 0)
    assert.equal(h.host.goalCalls.block.length, 0)
  } finally {
    h.host.dispose()
  }
})

test('R7 index：空答不派修也不写故障记录；暂停/解绑不派修；仍 fail-open 且 next 一次', async () => {
  {
    const root = tempRoot()
    let observes = 0
    const calls = []
    const h = setupEntry({
      root,
      repairService: { submit: async args => { calls.push(args); return { ok: true, status: 'blocked', requestId: 'fr-should-not-happen' } } },
      observe: async () => { observes++; return { status: 'completed', output: '', sessionId: 'fake-child', turn: 1, fresh: false } },
    })
    try {
      const decision = await h.host.dispatchPreStep({
        agent: h.agent,
        messages: [h.host.goalRoundMessage({ round: 2 })],
        signal: h.controller.signal,
      })
      assert.equal(decision.kind, 'enter')
      assert.equal(calls.length, 0, '空答不是可派修的内部故障')
      assert.equal(observes, 2, '仍按原逻辑重问一次')
      assert.equal(errorRecords(h.agent).length, 0, '空回答不是框架故障：不写 goal-observer-error / 维修记录')
      assert.equal(decision.messages.some((message) => message.source?.kind === 'goal-observer-error'), false)
      assert.equal(h.host.calls.terminal, 1)
    } finally {
      h.host.dispose()
    }
  }
  {
    const root = tempRoot()
    const calls = []
    const h = setupEntry({
      root,
      repairService: { submit: async args => { calls.push(args); return { ok: true } } },
      observe: async () => { throw new Error('不应被调用') },
    })
    h.host.setGoal({ phase: 'paused', activation: 'disarmed' })
    try {
      const decision = await h.host.dispatchPreStep({
        agent: h.agent,
        messages: [h.host.goalRoundMessage({ round: 2 })],
        signal: h.controller.signal,
      })
      assert.equal(decision.kind, 'enter')
      assert.equal(calls.length, 0, '暂停/解绑不派修')
      assert.equal(errorRecords(h.agent).length, 0)
      assert.equal(h.host.calls.terminal, 1)
    } finally {
      h.host.dispose()
    }
  }
})

test('R7b index：下游 next 自身抛错不是观察者内部故障，不派修', async () => {
  const root = tempRoot()
  const calls = []
  const downstreamError = new Error('下游驱动异常原文')
  const h = setupEntry({
    root,
    repairService: { submit: async args => { calls.push(args); return { ok: true, status: 'blocked', requestId: 'fr-downstream0001' } } },
    observe: async () => ({ status: 'completed', output: JSON.stringify({ action: 'continue', instruction: '正常观察' }), sessionId: 'fake-child', turn: 1, fresh: false }),
  })
  try {
    h.host.ctx.on('agent/pre-step', async () => { throw downstreamError })
    await assert.rejects(
      h.host.dispatchPreStep({
        agent: h.agent,
        messages: [h.host.goalRoundMessage({ round: 2 })],
        signal: h.controller.signal,
      }),
      error => error === downstreamError,
      '下游异常原样传播',
    )
    assert.equal(calls.length, 0, '下游自身异常不派修')
    assert.equal(h.host.calls.terminal, 0, '下游未到终点，不重复 next')
  } finally {
    h.host.dispose()
  }
})

test('R8 index：派修回执等待期间卸载或换代会话，不投递迟到记录且不重派', async () => {
  {
    const root = tempRoot()
    const gate = deferred()
    const calls = []
    const h = setupEntry({
      root,
      repairService: { submit: args => { calls.push(args); return gate.promise } },
      observe: async () => { throw new Error('内部故障-unload') },
    })
    const pending = h.host.dispatchPreStep({
      agent: h.agent,
      messages: [h.host.goalRoundMessage({ round: 2 })],
      signal: h.controller.signal,
    })
    await until(() => calls.length === 1, 'submit 调用')
    h.host.dispose('test-unload')
    gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-unloaded0001' })
    const decision = await boundedWait(pending, 1000, '卸载后 fail-open')
    assert.equal(decision.kind, 'enter')
    assert.equal(errorRecords(h.agent).length, 0, '卸载后不投递迟到失败记录')
    assert.equal(calls.length, 1, '不重派')
    assert.equal(h.host.calls.terminal, 1, 'next 恰好一次')
  }
  {
    const root = tempRoot()
    const gate = deferred()
    const calls = []
    const h = setupEntry({
      root,
      repairService: { submit: args => { calls.push(args); return gate.promise } },
      observe: async () => { throw new Error('内部故障-generation') },
    })
    try {
      const pending = h.host.dispatchPreStep({
        agent: h.agent,
        messages: [h.host.goalRoundMessage({ round: 2 })],
        signal: h.controller.signal,
      })
      await until(() => calls.length === 1, 'submit 调用')
      h.host.userPause()
      gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-stale0000001' })
      const decision = await boundedWait(pending, 1000, '换代会话后 fail-open')
      assert.equal(decision.kind, 'enter')
      assert.equal(errorRecords(h.agent).length, 0, '代际失效后不投递迟到记录')
      assert.equal(calls.length, 1)
      assert.equal(h.host.calls.terminal, 1)
      assert.equal(h.host.goal().phase, 'paused', '插件不得恢复已暂停 goal')
    } finally {
      h.host.dispose()
    }
  }
})

const PREFIX = '[观察者]'
const WS = path.resolve('repair-dispatch-isolated-ws')
const SESSION = 'session-provider-test'
const TOPIC = 't1'
const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', multiSelect: false, options: [{ label: 'A', description: '快' }, { label: 'B', description: '稳' }] },
  { id: 'q2', question: '还要一起做哪些？', multiSelect: true, options: [{ label: 'x', description: '先做 x' }] },
]

function setupProvider({ repairService, observe, rows, scope } = {}) {
  const goal = makeGoal()
  const queue = createTurnQueue()
  const repairs = []
  const followups = []
  const agent = {
    id: SESSION,
    session: { id: SESSION, header: { id: SESSION, cwd: WS }, append() {} },
    followup(message) { followups.push(message) },
  }
  const agents = [agent]
  const continuation = {
    pool: { entries: new Map(), durable: new Map() },
    async observe(args) {
      if (observe) return observe(args)
      return { status: 'completed', output: 'not-json', sessionId: 'child-1', turn: 1, fresh: false }
    },
  }
  continuation.pool.entries.set(continuationKey(goal, PREFIX), { id: 'child-1' })
  const services = {
    topicBinding: { boundTopics: (_root, sid) => Promise.resolve(rows ? rows() : [{ id: TOPIC, generation: 1, session_id: sid }]) },
    frameworkRepair: repairService === undefined ? {
      submit: async args => { repairs.push(args); return { ok: true, status: 'ready-for-parent-retry', requestId: 'fr-0123456789ab' } },
    } : repairService,
  }
  const ctx = {
    agents: { get: id => agents.find(item => item.id === id), roots: () => agents },
    get: name => (name === 'agents' ? ctx.agents : services[name]),
    goals: { get: () => goal },
  }
  const provider = createQuestionHandoffProvider({
    ctx,
    config: {
      mode: 'continuable', observeOnly: false, objectivePrefix: PREFIX, timeoutMs: 1000,
      provider: 'fake', model: 'fake', maxTokens: 128,
      questionHandoff: { enabled: true, workspaceRoot: WS, bindingService: 'topicBinding' },
    },
    queue,
    ensureContinuation: async () => continuation,
    scope: scope ?? (() => true),
    agentOptionsFor: () => ({ provider: 'fake', model: 'fake', maxTokens: 128 }),
    notifyTimeoutMs: 30,
    notifierFactory: async () => null,
    log: { info() {}, warn() {} },
  })
  return { goal, queue, agent, continuation, repairs, followups, provider }
}

const payload = () => ({ forwardingRequestId: 'r1', questions })

test('R9 提问转交失败：派修一次 wait:false、原 error/continue_at 保留、可见提示含真实 status 查询', async () => {
  const h = setupProvider({
    observe: async () => ({ status: 'completed', output: 'not-json', sessionId: 'child-1', turn: 1, fresh: false }),
  })
  try {
    const receipt = await h.provider.notifyQuestion(h.agent, payload())
    await until(() => receipt.status() === 'failed', 'failed')
    await until(() => h.followups.length === 1, 'failure followup')
    assert.equal(h.repairs.length, 1)
    assert.equal(h.repairs[0].parent, h.agent)
    assert.equal(h.repairs[0].wait, false)
    assert.match(h.repairs[0].input.error_output, /^ack-invalid: /)
    assert.equal(h.repairs[0].input.continue_at, '同一条提问事件重新触发并真实收到完整问题与选项')
    assert.equal(h.repairs[0].input.problem_key, 'goal-observer-question-handoff:ack-invalid:session-provider-test')
    assert.equal(h.repairs[0].input.capability, 'framework-defect')
    const text = h.followups[0].content[0].text
    assert.match(text, /未送达/)
    assert.match(text, /framework_repair action=status request_id=fr-0123456789ab/)
    assert.match(text, /不等于已恢复/)
    assert.match(text, /没有代答、没有直发兜底；这条不是批准/)
    assert.equal(h.provider.activeCount(), 0, '失败 receipt 已释放在途表，去重账仍保留')
  } finally {
    h.provider.dispose('test-end')
  }
})

test('R10 提问转交派修回执期间卸载：不投递迟到失败提示、不重派', async () => {
  const gate = deferred()
  const repairs = []
  const h = setupProvider({
    repairService: { submit: args => { repairs.push(args); return gate.promise } },
    observe: async () => ({ status: 'completed', output: 'not-json', sessionId: 'child-1', turn: 1, fresh: false }),
  })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => receipt.status() === 'failed', 'failed')
  await until(() => repairs.length === 1, 'submit 调用')
  h.provider.dispose('unloaded')
  gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-0123456789ab' })
  await sleep(20)
  assert.equal(repairs.length, 1, '不重派')
  assert.equal(h.followups.length, 0, '卸载后不投递迟到失败提示')
})

test('R11 提问转交派修回执期间跨作用域或绑定代际变化：不投递迟到失败提示、不重派', async () => {
  {
    const gate = deferred()
    const repairs = []
    let allowed = true
    const h = setupProvider({
      repairService: { submit: args => { repairs.push(args); return gate.promise } },
      scope: () => allowed,
      observe: async () => ({ status: 'completed', output: 'not-json', sessionId: 'child-1', turn: 1, fresh: false }),
    })
    const receipt = await h.provider.notifyQuestion(h.agent, payload())
    await until(() => receipt.status() === 'failed', 'failed')
    await until(() => repairs.length === 1, 'submit 调用')
    allowed = false
    gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-scope00000001' })
    await sleep(20)
    assert.equal(repairs.length, 1)
    assert.equal(h.followups.length, 0, '作用域失效后不投递')
  }
  {
    const gate = deferred()
    const repairs = []
    let generation = 1
    const h = setupProvider({
      repairService: { submit: args => { repairs.push(args); return gate.promise } },
      rows: () => [{ id: TOPIC, generation, session_id: SESSION }],
      observe: async () => ({ status: 'completed', output: 'not-json', sessionId: 'child-1', turn: 1, fresh: false }),
    })
    const receipt = await h.provider.notifyQuestion(h.agent, payload())
    await until(() => receipt.status() === 'failed', 'failed')
    await until(() => repairs.length === 1, 'submit 调用')
    generation = 2
    gate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-gen000000001' })
    await sleep(20)
    assert.equal(repairs.length, 1)
    assert.equal(h.followups.length, 0, '绑定代际失效后不投递')
  }
})
