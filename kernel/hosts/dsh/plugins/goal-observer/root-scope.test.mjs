// GENERATED-BY: DSH 子会话 session-61297eb7（observer-scope-round32，2026-12-09）
// LAST-EDIT: 2026-12-09（0.3.1 首版）：精确根范围 rootSessionIds + 共存卸载 disarmOnDispose 的离线验收。
// PURPOSE: 用假宿主 + fake 续接 facade 验证：未配置保全局、显式 [] 零匹配、精确双根/其它根零观察、
//          child 自己不算根、dispose 默认仅 scope 内 disarm、disarmOnDispose:false 零 disarm、
//          goal 事件对未授权根不触池、身份路径彼此隔离。⛔ 不加载真实 SDK、不建真实 child、不联网、不调模型。
// ORIGIN: kernel/hosts/dsh/plugins/goal-observer/{observer-core.mjs,index.mjs,test-sim-host.mjs}；
//         契约取自 agent/pre-step 瀑布与 ctx.agents/goals 的最小面（见 test-sim-host.mjs 文件头）。
// CUMULATIVE-DELTA: 首版。刻意把「空数组放大成全局」「未授权根仍读 goal/建池」「卸载连带 disarm 其它根」
//         三类回归固化成断言。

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
import {
  agentSessionIds,
  normalizeDisarmOnDispose,
  normalizeRootSessionIds,
  normalizeSettings,
  rootScopeAllows,
} from './observer-core.mjs'
import { SIM_NOW, createSimHost } from './test-sim-host.mjs'

const HOSTS = []
const ROOTS = []

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-scope-'))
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

function completed(sessionId, decision) {
  return { status: 'completed', key: 'fake-key', sessionId, output: JSON.stringify(decision), turn: 1, fresh: true }
}

/** fake 续接 facade：只记录调用，不建真实 child；pool.entries 用来让 isContinuationChild 认出 child。 */
function installFake(options = {}) {
  const calls = { factory: [], observe: [], park: [], persist: 0, dispose: 0, disposeParent: [] }
  const entries = new Map(options.entries ?? [])
  __setObserverContinuationFactory(async (context) => {
    calls.factory.push(context)
    const facade = {
      calls,
      async observe(args) {
        calls.observe.push(args)
        return completed('fake-child-1', { action: 'continue', instruction: 'scope 指令' })
      },
      async parkFor(goal) {
        calls.park.push(goal)
        return { key: 'fake-key', parked: true }
      },
      persist() {
        calls.persist++
        return true
      },
      pool: {
        entries,
        durable: new Map(),
        async disposeParent(parent) {
          calls.disposeParent.push(parent)
          return { detached: ['fake-key'] }
        },
      },
      async dispose() {
        calls.dispose++
        return { confirmed: [], unconfirmed: [], persisted: 'ok' }
      },
    }
    return facade
  })
  return { calls, entries }
}

async function until(predicate, label, tries = 400) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

function injected(decision) {
  return (decision?.messages ?? []).filter((message) => message?.source?.kind === 'goal-observer')
}

function injectedText(decision) {
  return injected(decision)
    .flatMap((message) => message.content ?? [])
    .filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('')
}

function teardown() {
  while (HOSTS.length > 0) {
    try {
      HOSTS.pop().dispose()
    } catch {
      /* 清理失败不影响结论 */
    }
  }
  while (ROOTS.length > 0) {
    try {
      rmSync(ROOTS.pop(), { recursive: true, force: true })
    } catch {
      /* 清理失败不影响结论 */
    }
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

// ── 纯函数：严格收口与统一谓词 ────────────────────────────────────────────
test('版本 0.3.10；rootSessionIds 省略=null、显式[]=空、严格拒绝非法形状', () => {
  assert.equal(PLUGIN_VERSION, '0.3.10')
  assert.equal(normalizeSettings({ enabled: true }).rootSessionIds, null)
  assert.equal(normalizeSettings({ enabled: true }).disarmOnDispose, true)
  const empty = normalizeSettings({ enabled: true, rootSessionIds: [] }).rootSessionIds
  assert.deepEqual(empty, [])
  assert.equal(rootScopeAllows(empty, { id: 'session-1' }), false, '显式 [] 必须匹配 0 个根，不能放大成全局')

  const kept = normalizeRootSessionIds([' s-1 ', 's-2', 's-1'])
  assert.deepEqual(kept, ['s-1', 's-2'], '去空白、去重、保序')
  assert.equal(Object.isFrozen(kept), true)

  // 只有省略才是「不启用」；显式 null 不得把错误配置放大成全局。
  assert.throws(() => normalizeRootSessionIds(null), /rootSessionIds/)
  assert.throws(() => normalizeSettings({ enabled: true, rootSessionIds: null }), /rootSessionIds/)
  for (const bad of ['session-1', 1, {}, [1], [''], ['  '], ['a\u0000b'], ['a\u001fb'], ['\nid\t'], [' id\n'], ['id\r']]) {
    assert.throws(() => normalizeRootSessionIds(bad), /rootSessionIds/, `应拒绝：${JSON.stringify(bad)}`)
  }
  assert.throws(() => normalizeSettings({ enabled: true, rootSessionIds: 'session-1' }), /rootSessionIds/)
  assert.throws(() => normalizeSettings({ enabled: true, rootSessionIds: [1] }), /rootSessionIds/)
  assert.throws(() => normalizeSettings({ enabled: true, rootSessionIds: [''] }), /rootSessionIds/)
  assert.throws(() => normalizeSettings({ enabled: true, rootSessionIds: ['a\nb'] }), /rootSessionIds/)
})

test('disarmOnDispose：只有省略取默认 true；显式 null/非布尔一律拒绝', () => {
  assert.equal(normalizeDisarmOnDispose(undefined), true)
  assert.equal(normalizeDisarmOnDispose(true), true)
  assert.equal(normalizeDisarmOnDispose(false), false)
  assert.throws(() => normalizeDisarmOnDispose(null), /disarmOnDispose/)
  assert.throws(() => normalizeDisarmOnDispose('false'), /disarmOnDispose/)
  assert.throws(() => normalizeDisarmOnDispose(0), /disarmOnDispose/)
  assert.throws(() => normalizeSettings({ enabled: true, disarmOnDispose: null }), /disarmOnDispose/)
})

test('rootScopeAllows：未配置全局放行；精确命中 agent.id 或 agent.session.id；显示名不命中', () => {
  assert.equal(rootScopeAllows(null, { id: 'any' }), true, '未配置保持原全局行为')
  assert.equal(rootScopeAllows(['session-a'], { id: 'session-a' }), true)
  assert.equal(rootScopeAllows(['session-a'], { id: 'session-b' }), false)
  assert.equal(rootScopeAllows(['session-a'], { id: 'display title', session: { id: 'session-a' } }), true, 'session.id 也是真实标识')
  assert.equal(rootScopeAllows(['session-a'], { id: 'display title' }), false, '不认显示名/标题')
  assert.deepEqual(agentSessionIds({ id: 'x', session: { id: 'x' } }), ['x'], '同一 id 不重复')
  assert.deepEqual(agentSessionIds({ session: { id: 'y' } }), ['y'], '缺 agent.id 时用 session.id')
})

// ── 接线：scope 收口 ─────────────────────────────────────────────────────
test('未配置 rootSessionIds：全局行为不变（任意会话都观察）', async () => {
  const fake = installFake()
  const h = setup({ goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-any' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(fake.calls.observe.length, 1)
  assert.equal(injected(decision).length, 1, '指令只在本轮 decision.messages 里追加一条')
  assert.match(injectedText(decision), /scope 指令/)
})

test('显式 rootSessionIds: []：零观察、零 goal 读取、零诊断、零池创建', async () => {
  const fake = installFake()
  const h = setup({ config: { rootSessionIds: [] }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'session-a' })
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(fake.calls.factory.length, 0, '未命中不得建续接包装')
  assert.equal(fake.calls.observe.length, 0)
  assert.equal(h.host.goalCalls.get, 0, '未命中不得读 goal')
  assert.equal(agent.session.events.length, 0, '未命中不得写诊断/记录')
})

test('精确双 root：两个授权根各一条指令；其它根零观察且会话不被写', async () => {
  const fake = installFake()
  const rootA = 'session-123c9ed1-d001-4395-89ed-68b01b98dbb2'
  const rootB = 'session-b4b386e8-e8be-4e9d-a815-98f423644053'
  const h = setup({ config: { rootSessionIds: [rootA, rootB] }, goal: { objective: '[观察者] 专题：santa-2026-improver。目标：甲' } })
  const a = h.host.createAgent({ id: rootA })
  const b = h.host.createAgent({ id: rootB })
  const c = h.host.createAgent({ id: 'session-other' })

  const da = await h.host.dispatchPreStep({ agent: a, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  const db = await h.host.dispatchPreStep({ agent: b, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  const observedBefore = fake.calls.observe.length
  const goalReadsBefore = h.host.goalCalls.get
  const dc = await h.host.dispatchPreStep({ agent: c, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })

  assert.equal(da.kind, 'enter')
  assert.equal(db.kind, 'enter')
  assert.equal(dc.kind, 'enter')
  assert.equal(injected(da).length, 1)
  assert.equal(injected(db).length, 1)
  assert.equal(injected(dc).length, 0, '未授权根不得注入指令')
  assert.equal(fake.calls.observe.length, observedBefore, '未授权根不得调用观察')
  assert.equal(h.host.goalCalls.get, goalReadsBefore, '未授权根不得读 goal')
  assert.equal(c.session.events.length, 0, '未授权根不得被写记录')
})

test('只命中 agent.session.id（agent.id 为另一个字符串）也属于授权根', async () => {
  const fake = installFake()
  const rootA = 'session-real-a'
  const h = setup({ config: { rootSessionIds: [rootA] }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const agent = h.host.createAgent({ id: 'agent-handle-1' })
  agent.session.id = rootA
  const decision = await h.host.dispatchPreStep({
    agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(fake.calls.observe.length, 1)
  assert.equal(injected(decision).length, 1, 'session.id 命中也要注入一条指令')
})

test('goal/changed 与 goal/activation-changed 对未授权根不读 goal、不 park 续接', async () => {
  const fake = installFake()
  const rootA = 'session-a'
  const h = setup({ config: { rootSessionIds: [rootA] }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const a = h.host.createAgent({ id: rootA })
  const other = h.host.createAgent({ id: 'session-other' })
  await h.host.dispatchPreStep({ agent: a, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  assert.equal(fake.calls.factory.length, 1)

  // 暂停后发事件：未授权根不得触发 park/读 goal。
  h.host.setGoal({ phase: 'paused', activation: 'disarmed' })
  const getBefore = h.host.goalCalls.get
  await h.host.emit('goal/changed', { agent: other })
  await h.host.emit('goal/activation-changed', { sessionId: other.id })
  await h.host.emit('agent/inbox/inserted', { agent: other, message: h.host.userMessage('插话') })
  assert.equal(fake.calls.park.length, 0, '未授权根不得 park 续接')
  assert.equal(h.host.goalCalls.get, getBefore, '未授权根不得读 goal')

  // 授权根走同一事件：应当 park。
  await h.host.emit('goal/changed', { agent: a })
  assert.equal(fake.calls.park.length, 1, '授权根的暂停仍要 park（原语义不变）')
})

test('dispose 默认（standalone）：只 disarm scope 内 agent，未授权根不被 disarm', async () => {
  const fake = installFake()
  const rootA = 'session-a'
  const h = setup({ config: { rootSessionIds: [rootA] }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const a = h.host.createAgent({ id: rootA })
  h.host.createAgent({ id: 'session-other' })
  await h.host.dispatchPreStep({ agent: a, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  assert.equal(fake.calls.factory.length, 1)

  h.host.dispose()
  assert.deepEqual(h.host.goalCalls.disarm.map((item) => item.agent), [rootA], '默认只 disarm scope 内根')
  await until(() => fake.calls.dispose >= 1, '续接 dispose 收尾')
})

test('disarmOnDispose:false（共存实例）：卸载 0 次 disarm，但收自己的续接', async () => {
  const fake = installFake()
  const rootA = 'session-a'
  const h = setup({ config: { rootSessionIds: [rootA], disarmOnDispose: false }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const a = h.host.createAgent({ id: rootA })
  await h.host.dispatchPreStep({ agent: a, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  assert.equal(fake.calls.factory.length, 1)

  h.host.dispose()
  assert.equal(h.host.goalCalls.disarm.length, 0, '共存实例卸载不得 disarm 任何 goal')
  assert.equal(h.host.goal().activation, 'armed', 'goal 仍 armed，交由另一观察者接管')
  await until(() => fake.calls.dispose >= 1, '共存实例只收自己的续接')
})

test('续接 child 自己不算根：即使 id 在 rootSessionIds 里也不纳入 tracking、不被 disarm', async () => {
  const childId = 'child-34846b64'
  const fake = installFake({ entries: [[`["goal-observer-topic","demo"]`, { id: childId }]] })
  const rootA = 'session-a'
  const h = setup({ config: { rootSessionIds: [rootA, childId] }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const a = h.host.createAgent({ id: rootA })
  await h.host.dispatchPreStep({ agent: a, messages: [h.host.goalRoundMessage({ round: 2 })], signal: h.controller.signal })
  assert.equal(fake.calls.factory.length, 1)

  const child = h.host.createAgent({ id: childId })
  await h.host.emit('agent/created', { agent: child })
  h.host.dispose()
  assert.deepEqual(h.host.goalCalls.disarm.map((item) => item.agent), [rootA], 'child 不得被当根 disarm')
})

test('身份路径彼此隔离：每个实例只拿到自己显式配置的 identityFile', async () => {
  const fake = installFake()
  const first = setup({ config: { rootSessionIds: ['session-a'], identityPath: path.join(tempRoot(), 'id-a.json') }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  const second = setup({ config: { rootSessionIds: ['session-b'], identityPath: path.join(tempRoot(), 'id-b.json') }, goal: { objective: '[观察者] 专题：demo。目标：甲' } })
  await first.host.dispatchPreStep({ agent: first.host.createAgent({ id: 'session-a' }), messages: [first.host.goalRoundMessage({ round: 2 })], signal: first.controller.signal })
  await second.host.dispatchPreStep({ agent: second.host.createAgent({ id: 'session-b' }), messages: [second.host.goalRoundMessage({ round: 2 })], signal: second.controller.signal })
  assert.equal(fake.calls.factory.length, 2)
  const paths = fake.calls.factory.map((context) => path.resolve(context.identityFile).toLowerCase())
  assert.equal(new Set(paths).size, 2, '两个实例的身份文件必须不同')
  assert.match(paths[0], /id-a\.json$/)
  assert.match(paths[1], /id-b\.json$/)
  assert.equal(paths[0].endsWith(path.join('temp', 'goal_observer_runtime', 'identity.json').toLowerCase()), false, '不得指向旧生产身份文件')
})
