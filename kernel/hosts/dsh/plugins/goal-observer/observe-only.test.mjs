// GENERATED-BY: DSH 子会话 session-61297eb7（observer-observe-only-round37，2026-12-09）
// LAST-EDIT: 2026-12-09（0.3.2 首版）：observeOnly 纯观察契约的离线验收（红/绿两阶段都保留）。
// PURPOSE: 验证 observeOnly:true 时仍做自己的续接观察，但绝不改根会话/队列/goal：不注入指令、不 complete/pause、
//          不写错误诊断、不 notify、不提供 goalObserver 服务、不覆盖下游 decision、next 只调一次、异常原样传播；
//          并验证 disarmOnDispose 在 observeOnly 下也不 disarm、范围外 0 调用、身份文件彼此隔离。
// ORIGIN: 0.3.2 index.mjs/observer-core.mjs 契约；假宿主 test-sim-host.mjs；round36 真实 Cordis 组合器结论
//         （双决策面不能保留原研究行为 ⇒ 需要只观察接入）。⛔ 不加载真实 SDK、不建真实 child、不联网/不调模型。
// CUMULATIVE-DELTA: 首版。刻意把「只挡 complete」「pause 分支仍写记录」「catch 仍写根诊断」
//         「provide 抢旧服务」「unload 仍 disarm」五类回归固化成断言。

import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  apply,
  PLUGIN_VERSION,
  __setObserverClock,
  __setObserverContinuationFactory,
  __setObserverSpawn,
} from './index.mjs'
import { normalizeSettings } from './observer-core.mjs'
import { SIM_NOW, createSimHost, createSpawnSpy } from './test-sim-host.mjs'

const HOSTS = []
const ROOTS = []

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-observe-only-'))
  ROOTS.push(dir)
  return dir
}

function setup({ config = {}, goal = {} } = {}) {
  const root = tempRoot()
  const host = createSimHost({ goal })
  const controller = new AbortController()
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    ...config,
  })
  HOSTS.push(host)
  return { host, controller, root }
}

function completed(decision) {
  return { status: 'completed', sessionId: 'fake-child', output: JSON.stringify(decision), turn: 1, fresh: true }
}

/** fake 续接 facade：control.result / control.observe / control.hang 控制 observe 行为。 */
function installFake(options = {}) {
  const calls = { factory: [], observe: [], park: [], dispose: 0 }
  const control = { result: options.result, observe: options.observe, hang: options.hang === true }
  __setObserverContinuationFactory(async (context) => {
    calls.factory.push(context)
    return {
      calls,
      async observe(args) {
        calls.observe.push(args)
        if (control.observe) return control.observe(args)
        if (control.hang) {
          await new Promise((_, reject) => {
            args.signal?.addEventListener('abort', () => reject(args.signal.reason ?? new Error('aborted')), { once: true })
          })
        }
        return control.result ?? completed({ action: 'continue', instruction: '观察结果' })
      },
      async parkFor() {
        calls.park.push(1)
        return { parked: true }
      },
      persist() {
        return true
      },
      pool: { entries: new Map(), durable: new Map(), async disposeParent() { return {} } },
      async dispose() {
        calls.dispose++
        return { confirmed: [], unconfirmed: [], persisted: 'ok' }
      },
    }
  })
  return { calls, control }
}

function injected(decision) {
  return (decision?.messages ?? []).filter((message) => message?.source?.kind === 'goal-observer')
}

function records(agent) {
  return agent.session.events.filter((event) => event.type === 'user/message')
}

function events(agent) {
  return agent.session.events.length
}

async function until(predicate, label, tries = 400) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

function teardown() {
  while (HOSTS.length > 0) {
    try { HOSTS.pop().dispose() } catch { /* 清理失败不影响结论 */ }
  }
  while (ROOTS.length > 0) {
    try { rmSync(ROOTS.pop(), { recursive: true, force: true }) } catch { /* 忽略 */ }
  }
}

test.beforeEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(null)
})
test.afterEach(() => {
  teardown()
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(null)
})

// ── 配置收口 ────────────────────────────────────────────────────────────
test('版本 0.3.10；observeOnly 只有省略=false，其余非布尔/显式 null 拒绝', () => {
  assert.equal(PLUGIN_VERSION, '0.3.10')
  assert.equal(normalizeSettings({ enabled: true }).observeOnly, false)
  assert.equal(normalizeSettings({ enabled: true, observeOnly: false }).observeOnly, false)
  assert.equal(normalizeSettings({ enabled: true, observeOnly: true }).observeOnly, true)
  assert.throws(() => normalizeSettings({ enabled: true, observeOnly: null }), /observeOnly/)
  assert.throws(() => normalizeSettings({ enabled: true, observeOnly: 'true' }), /observeOnly/)
  assert.throws(() => normalizeSettings({ enabled: true, observeOnly: 1 }), /observeOnly/)
})

// ── 默认 control：行为不变 ───────────────────────────────────────────────
test('缺省（control）continue 仍注入 1 条指令，goal 不变', async () => {
  const fake = installFake()
  const h = setup({ goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const input = [h.host.goalRoundMessage({ round: 2 })]
  const decision = await h.host.dispatchPreStep({ agent, messages: input, signal: h.controller.signal })
  assert.equal(decision.kind, 'enter')
  assert.equal(fake.calls.observe.length, 1)
  assert.equal(injected(decision).length, 1, 'control 必须注入指令')
  assert.equal(decision.messages[0], input[0], '原 goal 消息引用不变')
  assert.equal(h.host.goalCalls.complete.length, 0)
})

test('显式 observeOnly:false 的 complete 仍走宿主 complete（默认控制行为不变）', async () => {
  const fake = installFake()
  fake.control.result = completed({ action: 'complete', evidence: '三轮输出齐全' })
  const h = setup({ config: { observeOnly: false }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'reject')
  assert.equal(h.host.goalCalls.complete.length, 1)
  assert.equal(h.host.goal().phase, 'complete')
})

// ── observeOnly：只观察，零副作用 ────────────────────────────────────────
test('observeOnly + continue：观察 1 次，但 0 注入、0 goal 调用、0 会话写入', async () => {
  const fake = installFake()
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const input = [h.host.goalRoundMessage({ round: 2 })]
  const decision = await h.host.dispatchPreStep({ agent, messages: input, signal: h.controller.signal })
  assert.equal(fake.calls.observe.length, 1, 'observeOnly 仍必须做自己的观察')
  assert.equal(injected(decision).length, 0, '⛔ 不得注入指令')
  assert.deepEqual(decision.messages, input, '消息数组内容不变')
  assert.equal(decision.messages[0], input[0], '消息对象引用不变')
  assert.equal(events(agent), 0, '⛔ 不得写任何根会话记录')
  assert.deepEqual(
    { get: h.host.goalCalls.get, complete: h.host.goalCalls.complete.length, pause: h.host.goalCalls.pause.length, block: h.host.goalCalls.block.length, disarm: h.host.goalCalls.disarm.length },
    { get: h.host.goalCalls.get, complete: 0, pause: 0, block: 0, disarm: 0 },
    '⛔ 不得调用 goal 变更 API',
  )
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goal().activation, 'armed')
})

test('observeOnly + complete：不调 ctx.goals.complete，goal 保持 active+armed', async () => {
  const fake = installFake()
  fake.control.result = completed({ action: 'complete', evidence: '三轮输出齐全' })
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(h.host.goalCalls.complete.length, 0, '⛔ 纯观察不得完成 goal')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(events(agent), 0)
})

test('observeOnly + pause：不 notify、不写「想暂停」记录、不阻断本轮', async () => {
  const fake = installFake()
  fake.control.result = completed({ action: 'pause', evidence: '需要人决定：付款' })
  const spy = createSpawnSpy()
  __setObserverSpawn(spy.spy)
  const h = setup({
    config: { observeOnly: true, notification: { enabled: true, command: ['notifier', '--flag'] } },
    goal: { objective: '[观察者] 专题：demo。目标：甲' },
  })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(spy.calls.length, 0, '⛔ 纯观察不得通知真人')
  assert.equal(events(agent), 0, '⛔ 不得写暂停提示/错误诊断')
  assert.equal(h.host.goalCalls.pause.length, 0)
})

test('observeOnly + 观察抛错：next 只一次、decision 原样、不写根诊断', async () => {
  const fake = installFake()
  fake.control.observe = async () => { throw new Error('fake observe boom') }
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const input = [h.host.goalRoundMessage({ round: 2 })]
  const decision = await h.host.dispatchPreStep({ agent, messages: input, signal: h.controller.signal })
  assert.equal(decision.kind, 'enter')
  assert.equal(injected(decision).length, 0)
  assert.equal(events(agent), 0, '⛔ 失败不得写 goal-observer-error 到根会话')
  assert.equal(fake.calls.observe.length, 1)
})

test('observeOnly + 观察超时：只观察不阻断，next 一次、0 注入', async () => {
  const fake = installFake({ hang: true })
  const h = setup({ config: { observeOnly: true, timeoutMs: 100 }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(injected(decision).length, 0)
  assert.equal(events(agent), 0)
  assert.equal(fake.calls.observe.length, 1)
})

test('observeOnly + 下游 reject：原样返回 reject，不覆盖、不注入', async () => {
  const fake = installFake()
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const reject = { kind: 'reject' }
  let downstream = 0
  h.host.ctx.on('agent/pre-step', async () => { downstream++; return reject })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision, reject, '下游对象必须原样返回')
  assert.equal(downstream, 1, 'next 只调一次')
  assert.equal(fake.calls.observe.length, 1)
  assert.equal(events(agent), 0)
})

test('observeOnly + 下游抛错：同一异常实例原样传播', async () => {
  installFake()
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const boom = new Error('downstream boom')
  let downstream = 0
  h.host.ctx.on('agent/pre-step', async () => { downstream++; throw boom })
  await assert.rejects(
    h.host.dispatchPreStep({ agent, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal }),
    (error) => error === boom,
  )
  assert.equal(downstream, 1, 'next 只调一次')
})

test('stateless 模式 + observeOnly：仍直调模型但 0 注入、0 goal 变更', async () => {
  const h = setup({ config: { observeOnly: true, mode: 'stateless' }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  h.host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '直调观察' }) })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(h.host.llm.calls.length, 1, 'stateless 观察仍直调一次')
  assert.equal(injected(decision).length, 0)
  assert.equal(events(agent), 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
})

// ── 服务与注册次序 ──────────────────────────────────────────────────────
test('observeOnly 不占用 goalObserver：新在前不抢，旧随后 provide 成功且保留 notifyQuestion', async () => {
  installFake()
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  assert.equal(h.host.provided.goalObserver, undefined, '⛔ 纯观察不得 provide 全局服务')
  const oldService = { version: '0.2.10-question-handoff', notifyQuestion: true }
  h.host.ctx.provide('goalObserver', oldService)
  assert.equal(h.host.provided.goalObserver, oldService)
  assert.equal(h.host.provided.goalObserver.notifyQuestion, true)
})

test('旧服务先注册：observeOnly 装载后服务对象与版本不变（不覆盖）', async () => {
  installFake()
  const h = createSimHost({ goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const oldService = { version: '0.2.10-question-handoff', notifyQuestion: true }
  h.ctx.provide('goalObserver', oldService)
  apply(h.ctx, { enabled: true, observeOnly: true, identityPath: path.join(tempRoot(), 'identity.json'), profileDir: tempRoot() })
  HOSTS.push(h)
  assert.equal(h.provided.goalObserver, oldService)
  assert.equal(h.provided.goalObserver.version, '0.2.10-question-handoff')
})

// ── dispose 与范围 ──────────────────────────────────────────────────────
test('observeOnly + disarmOnDispose:true：卸载仍 0 disarm，只收自己的 child', async () => {
  const fake = installFake()
  const h = setup({ config: { observeOnly: true }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  await h.host.dispatchPreStep({ agent, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  assert.equal(fake.calls.factory.length, 1, '应已建立自己的续接包装')
  h.host.dispose()
  assert.equal(h.host.goalCalls.disarm.length, 0, '⛔ 纯观察卸载不得 disarm 任何根')
  assert.equal(h.host.goal().activation, 'armed')
  await until(() => fake.calls.dispose >= 1, '自己的续接收尾')
})

test('observeOnly + rootSessionIds：范围外 0 观察/0 goal 读；两个实例身份文件独立', async () => {
  const fake = installFake()
  const first = setup({ config: { observeOnly: true, rootSessionIds: ['session-a'], identityPath: path.join(tempRoot(), 'id-a.json') }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const outsider = first.host.createAgent({ id: 'session-other' })
  await first.host.dispatchPreStep({ agent: outsider, messages: [first.host.goalRoundMessage({ round: 2 })], signal: first.controller.signal })
  assert.equal(fake.calls.observe.length, 0, '范围外不得观察')
  assert.equal(first.host.goalCalls.get, 0, '范围外不得读 goal')
  assert.equal(events(outsider), 0)
  // 同一实例的授权根仍观察（只观察，不改控制面）。
  await first.host.dispatchPreStep({ agent: first.host.createAgent({ id: 'session-a' }), messages: [first.host.goalRoundMessage({ round: 2 })], signal: first.controller.signal })
  assert.equal(fake.calls.observe.length, 1, '授权根必须观察')

  const second = setup({ config: { observeOnly: true, rootSessionIds: ['session-b'], identityPath: path.join(tempRoot(), 'id-b.json') }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  await second.host.dispatchPreStep({ agent: second.host.createAgent({ id: 'session-b' }), messages: [second.host.goalRoundMessage({ round: 2 })], signal: second.controller.signal })
  assert.equal(fake.calls.factory.length, 2)
  const paths = fake.calls.factory.map((context) => path.resolve(context.identityFile).toLowerCase())
  assert.equal(new Set(paths).size, 2, '两个实例身份文件必须不同')
})
