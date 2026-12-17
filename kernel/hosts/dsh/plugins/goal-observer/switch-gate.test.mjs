// GENERATED-BY: DSH agent（switch-gate 离线回归，2026-12-15）
// LAST-EDIT: 2026-12-15 首版：真实 index.apply 入口 + 假宿主/假续接的开关门、代际失效、重新打开与提问转交回归。
// PURPOSE: 验证 workspaceScope.isPluginEnabled / pluginEpoch 动态门：停用时不读 goal/不调用模型/不注入/不派修/不直发，
//          在途迟到结果与等待中提问结论不投递，停用后再打开可恢复工作，提问转交保留原绑定条件/会话路由。
// ORIGIN: index.mjs 的 apply(ctx, raw, workspaceScope) 真实入口；test-sim-host.mjs 的假宿主；
//         question-handoff-provider.mjs 的既有 scope/epoch 接线。
// CUMULATIVE-DELTA: 首版。全部为内存假宿主/假续接/假 spawn；不加载真实 SDK、不读写真实 profile/ws、不联网、不发真实通知。
import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  apply,
  __setObserverClock,
  __setObserverContinuationFactory,
  __setObserverSpawn,
  __setObserverTimers,
} from './index.mjs'
import { continuationKey } from './observer-continuation.mjs'
import { SIM_NOW, createSimHost } from './test-sim-host.mjs'

const hosts = []
const roots = []

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-switch-gate-'))
  roots.push(dir)
  return dir
}

function deferred() {
  const box = {}
  box.promise = new Promise((resolve, reject) => { box.resolve = resolve; box.reject = reject })
  return box
}

async function until(predicate, label, tries = 500) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

async function boundedWait(promise, ms, label) {
  let timer
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} 未在 ${ms}ms 内收尾`)), ms)
  })
  try {
    return await Promise.race([promise, guard])
  } finally {
    clearTimeout(timer)
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function completed(sessionId, decision) {
  return { status: 'completed', output: JSON.stringify(decision), sessionId, turn: 1, fresh: false }
}

const observerMessages = (decision) => (decision?.messages ?? []).filter((message) => message?.source?.kind === 'goal-observer')
const records = (agent, kind) => agent.session.events.filter((event) => event.type === 'user/message' && event.data?.source?.kind === kind)
const errorNotices = (agent) => records(agent, 'goal-observer-error')

function makeGate(overrides = {}) {
  const enabled = {
    'goal-observer': true,
    'communication': true,
    'question-handoff': true,
    ...overrides,
  }
  const state = { enabled, epoch: 1, calls: [] }
  const scope = () => true
  scope.isPluginEnabled = (id, agentOrSessionId) => {
    state.calls.push({ id, agentOrSessionId })
    return state.enabled[id] !== false
  }
  scope.pluginEpoch = (agentOrSessionId) => state.epoch
  state.scope = scope
  state.set = (id, value) => {
    if (state.enabled[id] === value) return
    state.enabled[id] = value
    state.epoch++
  }
  return state
}

function installFake(options = {}) {
  const calls = { factory: [], observe: [], park: [], dispose: [] }
  const entries = options.entries ?? new Map()
  const control = { observe: options.observe, result: options.result }
  __setObserverContinuationFactory(async (context) => {
    calls.factory.push(context)
    return {
      calls,
      control,
      async observe(args) {
        calls.observe.push(args)
        if (control.observe) return control.observe(args, control)
        return control.result ?? completed('fake-child-1', { action: 'continue', instruction: '默认指令' })
      },
      async parkFor(goal) { calls.park.push(goal); return { key: 'fake-key', parked: true } },
      persist() { return true },
      pool: {
        entries,
        durable: new Map(),
        async disposeParent() { return { detached: [] } },
      },
      async dispose() {
        calls.dispose.push(true)
        return { confirmed: [], unconfirmed: [], persisted: 'ok' }
      },
    }
  })
  return { calls, control, entries }
}

function setup(options = {}) {
  const root = tempRoot()
  const host = createSimHost({
    goal: {
      id: 'g1', revision: 1, phase: 'active', activation: 'armed', roundsStarted: 1,
      objective: '[观察者] 专题：t1。目标：测试',
      ...(options.goal ?? {}),
    },
  })
  const agent = host.createAgent({ id: options.sessionId ?? 'session-a' })
  const fake = installFake(options)
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    ...(options.config ?? {}),
  }, options.gate && typeof options.gate.scope === 'function' ? options.gate.scope : options.gate)
  hosts.push(host)
  return { host, agent, root, fake, controller: new AbortController() }
}

function installRepair(host, calls) {
  const baseGet = host.ctx.get.bind(host.ctx)
  host.ctx.get = (name, ...rest) => (name === 'frameworkRepair'
    ? { submit: async (args) => { calls.push(args); return { ok: true, status: 'ready-for-parent-retry', requestId: 'fr-switch-0001' } } }
    : baseGet(name, ...rest))
}

const handoffQuestions = [{ id: 'q1', question: '选哪个方案？', options: [{ label: 'A' }, { label: 'B' }] }]
const payload = (forwardingRequestId) => ({ forwardingRequestId, questions: handoffQuestions })

function requestIdOf(prompt) {
  return prompt.match(/forwardingRequestId，回执里必须逐字相等）："([^"]+)"/)?.[1] ?? 'r1'
}

function setupHandoff(options = {}) {
  const root = tempRoot()
  const host = createSimHost({
    goal: {
      id: 'g1', revision: 1, phase: 'active', activation: 'armed', roundsStarted: 1,
      objective: '[观察者] 专题：t1。目标：测试',
    },
  })
  const agent = host.createAgent({ id: 'session-a' })
  agent.session.id = 'session-a'
  agent.session.header = { id: 'session-a', cwd: root }
  const repairs = []
  const observations = []
  const spawnCalls = []
  const baseGet = host.ctx.get.bind(host.ctx)
  host.ctx.get = (name, ...rest) => {
    if (name === 'agents') return host.ctx.agents
    if (name === 'topicBinding') {
      return { boundTopics: async (_workspaceRoot, sid) => [{ id: 't1', generation: 1, session_id: sid }] }
    }
    if (name === 'frameworkRepair') {
      return { submit: async (args) => { repairs.push(args); return { requestId: 'fr-handoff', status: 'open', ok: true } } }
    }
    return baseGet(name, ...rest)
  }
  const entries = new Map()
  if (options.missingChild !== true) entries.set(continuationKey(host.goal(), '[观察者]'), { id: 'child-1' })
  const control = { observe: options.observe }
  let spawnSeq = 0
  __setObserverSpawn((file, argv, opts) => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.unref = () => {}
    spawnCalls.push({ file, argv, opts, child })
    if (options.notifierMode !== 'never') {
      setImmediate(() => {
        child.stdout.emit('data', JSON.stringify({
          mode: 'commit', sent: true, returncode: 0,
          stdout: JSON.stringify({ ok: true, data: { message_id: `om_fake_${++spawnSeq}` } }),
        }))
        child.emit('close', 0)
      })
    }
    return child
  })
  __setObserverContinuationFactory(async () => ({
    async observe(args) {
      observations.push(args)
      if (control.observe) return control.observe(args, control)
      const requestId = requestIdOf(args.prompt)
      return {
        status: 'completed', sessionId: 'child-1', turn: 1, fresh: false,
        output: JSON.stringify({ received: { requestId, questionIds: ['q1'], count: 1 } }),
      }
    },
    async parkFor() { return { key: 'fake-key', parked: true } },
    persist() { return true },
    pool: { entries, durable: new Map(), async disposeParent() { return { detached: [] } } },
    async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
  }))
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    questionHandoff: { enabled: true, workspaceRoot: root },
    notification: { enabled: true, command: [process.execPath, 'fake-sender'] },
  }, options.gate && typeof options.gate.scope === 'function' ? options.gate.scope : options.gate)
  hosts.push(host)
  return {
    host, agent, root, repairs, observations, spawnCalls, control,
    service: host.provided.goalObserver,
  }
}

test.beforeEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverTimers(null)
  __setObserverContinuationFactory(null)
})

test.afterEach(() => {
  while (hosts.length > 0) {
    try { hosts.pop().dispose() } catch { /* 清理失败不影响结论 */ }
  }
  while (roots.length > 0) {
    try { rmSync(roots.pop(), { recursive: true, force: true }) } catch { /* 清理失败不影响结论 */ }
  }
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverTimers(null)
  __setObserverContinuationFactory(null)
})

test('旧式 workspaceScope 函数未注入 isPluginEnabled/pluginEpoch：原行为不变', async () => {
  const plainScope = () => true
  const h = setup({ gate: plainScope })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(observerMessages(decision).length, 1)
  assert.equal(h.fake.calls.observe.length, 1)
  assert.equal(h.host.calls.terminal, 1)
})

test('goal-observer 关闭：不读 goal、不调用模型、不写会话，next 仅一次', async () => {
  const gate = makeGate({ 'goal-observer': false })
  const h = setup({ gate })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(decision.messages.length, 1)
  assert.equal(observerMessages(decision).length, 0)
  assert.equal(h.fake.calls.factory.length, 0)
  assert.equal(h.fake.calls.observe.length, 0)
  assert.equal(h.host.goalCalls.get, 0, '停用后不得读取 goal')
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(h.agent.session.events.length, 0, '停用后不得写诊断/记录')
  assert.equal(h.host.calls.terminal, 1, 'next 恰好一次')
})

test('communication 关闭：goal-observer 依赖联动失效，不观察、不读 goal、next 仅一次', async () => {
  const gate = makeGate({ communication: false })
  const h = setup({ gate })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(h.fake.calls.observe.length, 0)
  assert.equal(h.host.goalCalls.get, 0)
  assert.equal(h.agent.session.events.length, 0)
  assert.equal(h.host.calls.terminal, 1)
})

test('在途观察遇停用：迟到结果不注入、不派修、不改 goal；重新打开后恢复工作', async () => {
  const gate = makeGate()
  const first = deferred()
  let phase = 'first'
  const h = setup({
    gate,
    observe: async () => {
      if (phase === 'first') {
        await first.promise
        return completed('fake-child-1', { action: 'continue', instruction: '迟到旧指令' })
      }
      return completed('fake-child-1', { action: 'continue', instruction: '重新打开后的指令' })
    },
  })
  const repairs = []
  installRepair(h.host, repairs)

  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.fake.calls.observe.length === 1, 'observe 开始')
  gate.set('goal-observer', false)
  first.resolve()
  const decision = await boundedWait(pending, 1000, '停用后收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(observerMessages(decision).length, 0, '旧结果不得注入')
  assert.equal(h.agent.session.events.length, 0, '不得写迟到诊断/记录')
  assert.equal(h.host.goal().phase, 'active', '不得 complete/pause')
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(repairs.length, 0, '不得派维修')
  assert.equal(h.host.calls.terminal, 1, 'next 恰好一次')
  assert.equal(h.fake.calls.observe[0].signal.aborted, true, '停用应中止在途观察')

  gate.set('goal-observer', true)
  phase = 'second'
  const next = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(next.kind, 'enter')
  assert.equal(h.fake.calls.observe.length, 2, '重新打开后应再次观察')
  const injected = observerMessages(next)
  assert.equal(injected.length, 1)
  assert.match(injected[0].content[0].text, /重新打开后的指令/)
  assert.equal(h.host.calls.terminal, 2)
})

test('停用后再打开（ABA）：pluginEpoch 让在途旧结果作废，下一代重新观察', async () => {
  const gate = makeGate()
  const first = deferred()
  let phase = 'first'
  const h = setup({
    gate,
    observe: async () => {
      if (phase === 'first') {
        await first.promise
        return completed('fake-child-1', { action: 'continue', instruction: 'ABA 旧指令' })
      }
      return completed('fake-child-1', { action: 'continue', instruction: '新代指令' })
    },
  })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.fake.calls.observe.length === 1, 'observe 开始')
  gate.set('goal-observer', false)
  gate.set('goal-observer', true)
  first.resolve()
  const decision = await boundedWait(pending, 1000, 'ABA 收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(observerMessages(decision).length, 0, '旧代结果即使已重新启用也不得注入')
  assert.equal(h.agent.session.events.length, 0)
  assert.equal(h.host.calls.terminal, 1)

  phase = 'second'
  const next = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(h.fake.calls.observe.length, 2, '新一代应重新观察，不能复用旧代缓存')
  const injected = observerMessages(next)
  assert.equal(injected.length, 1)
  assert.match(injected[0].content[0].text, /新代指令/)
})

test('在途 complete 遇停用：不改 goal、不写完成记录、next 仅一次', async () => {
  const gate = makeGate()
  const first = deferred()
  const h = setup({
    gate,
    observe: async () => {
      await first.promise
      return completed('fake-child-1', { action: 'complete', evidence: '旧代证据' })
    },
  })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.fake.calls.observe.length === 1, 'observe 开始')
  gate.set('goal-observer', false)
  first.resolve()
  const decision = await boundedWait(pending, 1000, 'complete 停用收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(observerMessages(decision).length, 0)
  assert.equal(h.agent.session.events.length, 0)
  assert.equal(h.host.calls.terminal, 1)
})

test('在途 pause 遇停用：不通知、不写拦截记录、next 仅一次', async () => {
  const gate = makeGate()
  const first = deferred()
  const spawnCalls = []
  __setObserverSpawn((...args) => {
    spawnCalls.push(args)
    return { on() {}, unref() {} }
  })
  const h = setup({
    gate,
    config: { notification: { enabled: true, command: [path.resolve('fake-notifier.exe')] } },
    observe: async () => {
      await first.promise
      return completed('fake-child-1', { action: 'pause', evidence: '旧代暂停理由' })
    },
  })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.fake.calls.observe.length === 1, 'observe 开始')
  gate.set('goal-observer', false)
  first.resolve()
  const decision = await boundedWait(pending, 1000, 'pause 停用收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(spawnCalls.length, 0, '停用后不得直发通知')
  assert.equal(errorNotices(h.agent).length, 0, '不得写拦截记录')
  assert.equal(h.agent.session.events.length, 0)
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.calls.terminal, 1)
})

test('在途观察失败遇停用：不派修、不写失败记录、next 仅一次', async () => {
  const gate = makeGate()
  const first = deferred()
  const h = setup({
    gate,
    observe: async () => {
      await first.promise
      throw new Error('观察者内部失败原文')
    },
  })
  const repairs = []
  installRepair(h.host, repairs)
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.fake.calls.observe.length === 1, 'observe 开始')
  gate.set('goal-observer', false)
  first.reject(new Error('观察者内部失败原文'))
  const decision = await boundedWait(pending, 1000, '失败停用收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(repairs.length, 0, '停用后不得派维修')
  assert.equal(h.agent.session.events.length, 0, '停用后不得写失败记录')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.calls.terminal, 1)
})

test('派修回执等待期间停用：不投递迟到失败提示、不重派、next 仅一次', async () => {
  const gate = makeGate()
  const receiptGate = deferred()
  const repairs = []
  const h = setup({
    gate,
    observe: async () => { throw new Error('内部故障-等待派修回执') },
  })
  const baseGet = h.host.ctx.get.bind(h.host.ctx)
  h.host.ctx.get = (name, ...rest) => (name === 'frameworkRepair'
    ? { submit: (args) => { repairs.push(args); return receiptGate.promise } }
    : baseGet(name, ...rest))
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => repairs.length === 1, 'submit 调用')
  gate.set('goal-observer', false)
  receiptGate.resolve({ ok: true, status: 'ready-for-parent-retry', requestId: 'fr-late-switch' })
  const decision = await boundedWait(pending, 1000, '派修回执后收尾')

  assert.equal(decision.kind, 'enter')
  assert.equal(repairs.length, 1, '已提交的派修不重派')
  assert.equal(errorNotices(h.agent).length, 0, '停用后不得投递迟到失败提示')
  assert.equal(h.agent.session.events.length, 0)
  assert.equal(h.host.calls.terminal, 1)
})

test('等待中的提问超时结论遇停用：不投递迟到结果；重新打开后可登记新提问', async () => {
  const gate = makeGate()
  const root = tempRoot()
  const host = createSimHost()
  const agent = host.createAgent({ id: 'session-a' })
  const spawnCalls = []
  let now = SIM_NOW
  const timers = []
  __setObserverClock(() => now)
  __setObserverTimers({
    setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1 },
    clearTimer: () => {},
  })
  __setObserverSpawn((...args) => {
    spawnCalls.push(args)
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => {
      child.stdout.emit('data', JSON.stringify({
        mode: 'commit', sent: true, returncode: 0,
        stdout: JSON.stringify({ ok: true, data: { message_id: 'om_ask' } }),
      }))
      child.emit('close', 0)
    })
    return child
  })
  apply(host.ctx, {
    enabled: true, mode: 'stateless',
    identityPath: path.join(root, 'identity.json'), profileDir: root,
    notification: { enabled: true, command: [process.execPath, 'fake-sender'] },
  }, gate.scope)
  hosts.push(host)
  host.installDriver()
  const timeoutNotices = () => records(agent, 'goal-observer-ask-timeout')

  host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '登记提问', ask: [{ q: '要不要抬高上限', options: ['yes=抬高'] }] }) })
  await host.dispatchPreStep({ agent, messages: [host.goalRoundMessage({ round: 2 })], signal: new AbortController().signal })
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
  assert.ok(timers.length >= 1, '提问确认送达后应排定超时计时器')
  assert.equal(timeoutNotices().length, 0)

  gate.set('goal-observer', false)
  now += 120000
  await timers[0].fn()
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(timeoutNotices().length, 0, '停用后的迟到超时结论不得注入会话')

  gate.set('goal-observer', true)
  host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '重新打开后再登记', ask: [{ q: '另一个问题', options: ['a=甲'] }] }) })
  await host.dispatchPreStep({ agent, messages: [host.goalRoundMessage({ round: 2 })], signal: new AbortController().signal })
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve))
  assert.ok(timers.length >= 2, '重新打开后新提问应重新排定计时器')
  now += 120000
  await timers.at(-1).fn()
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(timeoutNotices().length, 1, '重新打开后新提问可正常产生超时结论')
})

test('question-handoff 启用：保留原绑定条件、原 child 与会话路由，通知一次', async () => {
  const gate = makeGate()
  const h = setupHandoff({ gate })
  const receipt = await h.service.notifyQuestion(h.agent, payload('r1'))
  await boundedWait(receipt.settled, 1000, '转交回执')
  assert.equal(receipt.status(), 'notified')
  assert.equal(receipt.childId, 'child-1')
  assert.equal(receipt.topicId, 't1')
  assert.equal(receipt.sessionId, 'session-a')
  assert.equal(h.observations.length, 1)
  assert.equal(h.observations[0].allowReplacement, false)
  assert.equal(h.observations[0].requireExistingSessionId, 'child-1')
  assert.equal(h.observations[0].parent, h.agent)
  assert.equal(h.spawnCalls.length, 1)
  assert.equal(h.repairs.length, 0)
})

test('question-handoff 入口受 goal-observer/communication/question-handoff 开关约束；禁用时 0 观察/0 通知/0 派修', async () => {
  for (const id of ['goal-observer', 'communication', 'question-handoff']) {
    const gate = makeGate({ [id]: false })
    const h = setupHandoff({ gate })
    const receipt = await h.service.notifyQuestion(h.agent, payload('r1'))
    assert.equal(receipt.status(), 'cancelled', `${id} 禁用后转交应取消`)
    assert.equal(h.observations.length, 0, `${id}：不得观察`)
    assert.equal(h.spawnCalls.length, 0, `${id}：不得直发通知`)
    assert.equal(h.repairs.length, 0, `${id}：不得派修`)
    assert.equal(h.agent.session.events.length, 0, `${id}：不得写迟到失败提示`)
    if (id === 'question-handoff') {
      // 只关转交不应误停 goal-observer 本体；真实入口仍可产生观察指令。
      h.control.observe = async () => completed('fake-child-1', { action: 'continue', instruction: '本体观察指令' })
      const decision = await h.host.dispatchPreStep({
        agent: h.agent,
        messages: [h.host.goalRoundMessage({ round: 2 })],
        signal: new AbortController().signal,
      })
      assert.equal(observerMessages(decision).length, 1, '关 question-handoff 不应停 goal-observer 本体')
      assert.equal(h.observations.length, 1)
    }
    h.host.dispose()
  }
})

test('question-handoff 在途停用：迟到结果不通知、不派修；重新打开后新请求可转交', async () => {
  const gate = makeGate()
  const first = deferred()
  let phase = 'first'
  const h = setupHandoff({
    gate,
    observe: async (args) => {
      if (phase === 'first') {
        phase = 'second'
        await first.promise
      }
      const requestId = requestIdOf(args.prompt)
      return {
        status: 'completed', sessionId: 'child-1', turn: 1, fresh: false,
        output: JSON.stringify({ received: { requestId, questionIds: ['q1'], count: 1 } }),
      }
    },
  })
  const receipt = await h.service.notifyQuestion(h.agent, payload('r1'))
  await until(() => h.observations.length === 1, 'handoff observe 开始')
  gate.set('goal-observer', false)
  first.resolve()
  await until(() => receipt.status() === 'cancelled', '停用后取消')
  await sleep(20)
  assert.equal(h.spawnCalls.length, 0, '停用后不得发送通知')
  assert.equal(h.repairs.length, 0, '停用后不得派修')
  assert.equal(records(h.agent, 'question-handoff-error').length, 0, '不投递迟到失败提示')

  gate.set('goal-observer', true)
  const second = await h.service.notifyQuestion(h.agent, payload('r2'))
  await boundedWait(second.settled, 1000, '重新打开后的转交')
  assert.equal(second.status(), 'notified')
  assert.equal(h.observations.length, 2)
  assert.equal(h.spawnCalls.length, 1)
  assert.equal(h.repairs.length, 0)
})

test('question-handoff 观察失败遇停用：不派修、不投递迟到失败提示', async () => {
  const gate = makeGate()
  const first = deferred()
  const h = setupHandoff({
    gate,
    observe: async () => {
      await first.promise
      throw new Error('转交观察失败原文')
    },
  })
  const receipt = await h.service.notifyQuestion(h.agent, payload('r1'))
  await until(() => h.observations.length === 1, 'handoff observe 开始')
  gate.set('communication', false)
  first.reject(new Error('转交观察失败原文'))
  await until(() => receipt.status() === 'cancelled', '失败停用后取消')
  await sleep(20)
  assert.equal(h.repairs.length, 0, '停用后不得派修')
  assert.equal(h.spawnCalls.length, 0)
  assert.equal(records(h.agent, 'question-handoff-error').length, 0)
})
