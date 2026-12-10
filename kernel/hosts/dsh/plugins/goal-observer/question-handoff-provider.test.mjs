// GENERATED-BY: DSH 子 agent（observer-handoff-wiring-round49，2026-12-10 +08:00）
// LAST-EDIT: 首版。只新增本文件；不改 pool/wrapper/queue/protocol/notifier。
// PURPOSE: question-handoff-provider.mjs 的离线回归：同一 turnQueue 与普通轮 FIFO；排到后重核（generation/child/绑定）；
//          等待或 running 期间 GUI 先答取消未发通知；严格 ACK；非法 ACK 不重试；transport 失败可见；缺 binding/child 可见；
//          同 session+id 去重、跨 session 不混；dispose 取消 0 发送。
// ORIGIN: 父 2026-12-10 任务；FRAMEWORK_EXPECTATIONS §15.10；question-handoff-protocol.mjs；observer-turn-queue.mjs。
// BOUNDARY: 全部内存 fake（continuation/pool/binding/notifier/repair/agent）；无真实模型/网络/DB/profile/发送。
import assert from 'node:assert/strict'
import test from 'node:test'
import { createTurnQueue } from './observer-turn-queue.mjs'
import { continuationKey } from './observer-continuation.mjs'
import { createQuestionHandoffProvider } from './question-handoff-provider.mjs'

const PREFIX = '[观察者]'
const WS = 'C:\\Program Files\\agent\\kaggle_competition\\temp\\observer-handoff-wiring-round49\\ws'
const SESSION = 'session-a'
const TOPIC = 't1'

const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', multiSelect: false, options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
  { id: 'q2', question: '还要一起做哪些？', multiSelect: true, options: [{ label: 'x', description: '先做 x' }, { label: 'y', description: '再做 y' }] },
]
const ack = (id = 'r1') => JSON.stringify({ received: { requestId: id, questionIds: ['q1', 'q2'], count: 2 } })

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

function makeGoal() {
  return { id: 'g1', revision: 1, phase: 'active', activation: 'armed', roundsStarted: 0, objective: `[观察者] 专题：${TOPIC}。目标：测试` }
}

function setup(options = {}) {
  const goal = options.goal ?? makeGoal()
  const sessionId = options.sessionId ?? SESSION
  const queue = createTurnQueue()
  const observeCalls = []
  const notifications = []
  const repairs = []
  const followups = []
  const agent = {
    id: sessionId,
    session: { id: sessionId, header: { id: sessionId, cwd: options.cwd ?? WS }, append() {} },
    followup(message) { followups.push(message) },
  }
  const continuation = {
    pool: { entries: new Map(), durable: new Map() },
    async observe(args) {
      observeCalls.push(args)
      if (options.observe) return options.observe(args)
      return { status: 'completed', output: ack(options.requestId ?? 'r1'), sessionId: options.childId ?? 'child-1', turn: 1, fresh: false }
    },
  }
  if (options.entryId !== null) continuation.pool.entries.set(continuationKey(goal, PREFIX), { id: options.entryId ?? 'child-1' })
  const rows = typeof options.rows === 'function' ? options.rows : () => [{ id: TOPIC, generation: 1, session_id: sessionId }]
  const services = {
    topicBinding: options.noBinding ? undefined : { boundTopics: (root, sid) => Promise.resolve(rows(root, sid)) },
    frameworkRepair: { submit: async (args) => { repairs.push(args); return { requestId: 'fr-1' } } },
  }
  const ctx = {
    agents: { get: (id) => (id === agent.id ? agent : undefined), roots: () => [agent] },
    get: (name) => (name === 'agents' ? ctx.agents : services[name]),
    goals: { get: () => options.currentGoal ? options.currentGoal(goal) : goal },
  }
  const provider = createQuestionHandoffProvider({
    ctx,
    config: {
      mode: 'continuable', observeOnly: false, objectivePrefix: PREFIX, timeoutMs: 1000,
      provider: 'fake', model: 'fake', maxTokens: 128,
      questionHandoff: { enabled: true, workspaceRoot: options.workspaceRoot ?? WS, bindingService: options.bindingService ?? 'topicBinding' },
    },
    queue,
    ensureContinuation: async () => continuation,
    scope: options.scope ?? (() => true),
    agentOptionsFor: () => ({ provider: 'fake', model: 'fake', maxTokens: 128 }),
    notifierFactory: async () => {
      if (options.notifierGate) await options.notifierGate.promise
      if (options.noNotifier) return null
      return async ({ text }) => {
        notifications.push(text)
        return options.notifierResult ?? { ok: true, messageId: 'om_1', exitCode: 0, reason: '' }
      }
    },
    log: { info() {}, warn() {} },
  })
  return { goal, queue, agent, continuation, observeCalls, notifications, repairs, followups, provider }
}

const payload = (id = 'r1') => ({ forwardingRequestId: id, questions })

test('A 普通轮 → 提问轮共享同一 FIFO 与原 child', async () => {
  const h = setup()
  const key = continuationKey(h.goal, PREFIX)
  const gate = deferred()
  const order = []
  h.queue.enqueue(key, async () => { order.push('normal-start'); await gate.promise; order.push('normal-done') })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await sleep(10)
  assert.equal(h.observeCalls.length, 0, '普通轮未完成前提问轮不得 dispatch')
  gate.resolve()
  await until(() => h.observeCalls.length === 1, '提问轮 dispatch')
  assert.deepEqual(order.slice(0, 2), ['normal-start', 'normal-done'])
  assert.equal(h.observeCalls[0].allowReplacement, false)
  assert.equal(h.observeCalls[0].requireExistingSessionId, 'child-1', '只用原 child')
  await receipt.settled
  assert.equal(h.notifications.length, 1)
  assert.match(h.notifications[0], /选哪个方案？/)
  assert.match(h.notifications[0], /A（Recommended）.*快/)
  assert.match(h.notifications[0], /x.*先做 x/)
  assert.match(h.notifications[0], /请回到 GUI/, '只提示回 GUI 回答')
})

test('B 排到后 generation 改变：0 observe / 0 send / 不派修', async () => {
  const h = setup({ rows: (() => { let n = 0; return () => [{ id: TOPIC, generation: n++ === 0 ? 1 : 2, session_id: SESSION }] })() })
  const key = continuationKey(h.goal, PREFIX)
  const gate = deferred()
  h.queue.enqueue(key, async () => { await gate.promise })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  gate.resolve()
  await until(() => receipt.status() !== 'queued', 'receipt 终结')
  assert.equal(receipt.status(), 'cancelled')
  assert.equal(receipt.cancelReason, 'generation-changed')
  assert.equal(h.observeCalls.length, 0)
  assert.equal(h.notifications.length, 0)
  assert.equal(h.repairs.length, 0, '合理取消不派修')
})

test('C 等待期间 GUI 先答：取消未发通知；running 先答不 abort child、不通知', async () => {
  {
    const h = setup()
    const key = continuationKey(h.goal, PREFIX)
    const gate = deferred()
    h.queue.enqueue(key, async () => { await gate.promise })
    const receipt = await h.provider.notifyQuestion(h.agent, payload())
    const answer = { answers: [{ id: 'q1', selected: ['B'] }] }
    receipt.settle(answer)
    gate.resolve()
    await sleep(20)
    assert.equal(receipt.status(), 'answered')
    assert.equal(h.observeCalls.length, 0)
    assert.equal(h.notifications.length, 0)
  }
  {
    const gate = deferred()
    const h = setup({ observe: async (args) => { await gate.promise; return { status: 'completed', output: ack(), sessionId: 'child-1' } } })
    const receipt = await h.provider.notifyQuestion(h.agent, payload())
    await until(() => h.observeCalls.length === 1, 'running')
    receipt.settle({ answers: [] })
    gate.resolve()
    await until(() => receipt.status() === 'answered', 'answered')
    await sleep(20)
    assert.equal(h.observeCalls[0].signal.aborted, false, '模型已 send，不能用答案 abort 原 child')
    assert.equal(h.notifications.length, 0)
  }
})

test('D ACK 非法：不重试、不通知；可见失败 + 修复一次', async () => {
  const h = setup({ observe: async () => ({ status: 'completed', output: 'not-json', sessionId: 'child-1' }) })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => receipt.status() === 'failed', 'failed')
  assert.equal(h.observeCalls.length, 1, '⛔ 不重试')
  assert.equal(h.notifications.length, 0)
  assert.equal(h.repairs.length, 1, '内部失败派修一次')
  assert.equal(receipt.error.step, 'ack-invalid')
  assert.match(h.followups[0].content[0].text, /未送达/)
})

test('E transport 失败：可见失败 + 派修，不伪已送达', async () => {
  const h = setup({ notifierResult: { ok: false, reason: 'sender exit 1' } })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => receipt.status() === 'failed', 'failed')
  assert.equal(receipt.error.step, 'transport-failed')
  assert.equal(h.repairs.length, 1)
  assert.match(h.followups[0].content[0].text, /未送达/)
})

test('F 缺 binding 服务：静默取消（不 followup/不派修）；缺原 child：可见失败', async () => {
  const noBinding = setup({ noBinding: true })
  const r1 = await noBinding.provider.notifyQuestion(noBinding.agent, payload())
  assert.equal(r1.status(), 'cancelled')
  assert.equal(r1.cancelReason, 'binding-service-missing')
  assert.equal(noBinding.repairs.length, 0)
  assert.equal(noBinding.followups.length, 0)

  const noChild = setup({ entryId: null })
  const r2 = await noChild.provider.notifyQuestion(noChild.agent, payload())
  assert.equal(r2.status(), 'failed')
  assert.equal(r2.error.step, 'observer-child-missing')
  assert.equal(noChild.observeCalls.length, 0)
})

test('G 同 session+id 只一次；不同 session 不混', async () => {
  const h = setup({ requestId: 'same' })
  const first = await h.provider.notifyQuestion(h.agent, payload('same'))
  await until(() => h.observeCalls.length === 1, 'first')
  const second = await h.provider.notifyQuestion(h.agent, payload('same'))
  assert.equal(second.duplicate, true)
  await sleep(20)
  assert.equal(h.observeCalls.length, 1)

  const h2 = setup({ requestId: 'same', sessionId: 'session-b', goal: { ...makeGoal() } })
  const r2 = await h2.provider.notifyQuestion(h2.agent, payload('same'))
  await until(() => h2.observeCalls.length === 1, 'second session')
  await sleep(20)
  assert.equal(h2.notifications.length, 1, `r2=${r2.status()} err=${JSON.stringify(r2.error)}`)
})

test('I 并发同 session+id：同步预占，只入队/观察/通知一次（binding 悬挂也不重复）', async () => {
  const gate = deferred()
  const h = setup({ requestId: 'race', rows: () => gate.promise })
  const first = h.provider.notifyQuestion(h.agent, payload('race'))
  const second = await h.provider.notifyQuestion(h.agent, payload('race'))
  assert.equal(second.duplicate, true, '第二次在 binding 返回前就应命中 inflight receipt')
  gate.resolve([{ id: TOPIC, generation: 1, session_id: SESSION }])
  const receipt = await first
  await until(() => h.observeCalls.length === 1, 'observe')
  await until(() => h.notifications.length === 1, 'notify')
  assert.equal(receipt.duplicate, false)
})

test('J paused/disarmed 也可转交（准入不要求 active+armed），phase/activation 前后未变', async () => {
  const h = setup({ goal: { ...makeGoal(), phase: 'paused', activation: 'disarmed' } })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => h.notifications.length === 1, 'notify')
  assert.equal(receipt.status(), 'notified')
  assert.equal(h.observeCalls.length, 1)
})

test('K scope 拒绝：0 goal 读取/0 binding/0 observe/0 notify/0 followup/0 repair', async () => {
  let reads = 0
  const h = setup({ scope: () => false, rows: () => { reads++; return [] } })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  assert.equal(receipt.status(), 'cancelled')
  assert.equal(receipt.cancelReason, 'scope-denied')
  assert.equal(reads, 0)
  assert.equal(h.observeCalls.length, 0)
  assert.equal(h.followups.length, 0)
  assert.equal(h.repairs.length, 0)
})

test('L notifierFactory 悬挂中 GUI 先答：不发通知，保留 answered', async () => {
  const gate = deferred()
  const h = setup({ notifierGate: gate })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => h.observeCalls.length === 1, 'observe')
  await sleep(10) // 让 ACK 完成并卡在 notifierFactory
  receipt.settle({ answers: [{ id: 'q1', selected: ['A'] }] })
  gate.resolve()
  await sleep(30)
  assert.equal(h.notifications.length, 0, 'factory 悬挂期间已答，不得 spawn')
  assert.equal(receipt.status(), 'answered')
})

test('M notifierFactory 悬挂中 unload：不发通知、0 重放', async () => {
  const gate = deferred()
  const h = setup({ notifierGate: gate })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  await until(() => h.observeCalls.length === 1, 'observe')
  await sleep(10)
  h.provider.dispose('unloaded')
  gate.resolve()
  await sleep(30)
  assert.equal(h.notifications.length, 0)
  assert.equal(receipt.status(), 'cancelled')
  assert.equal(receipt.cancelReason, 'unloaded')
})

test('N 通知文本保留 detail 原文/多选/全部 option descriptions', async () => {
  const h = setup()
  const qs = [{ ...questions[0], detail: '整份计划原文：STEP-1 复制产物；STEP-2 核对 sha。' }, questions[1]]
  h.provider.notifyQuestion(h.agent, { forwardingRequestId: 'r1', questions: qs })
  await until(() => h.notifications.length === 1, 'notify')
  const text = h.notifications[0]
  assert.match(text, /整份计划原文：STEP-1 复制产物；STEP-2 核对 sha。/)
  assert.match(text, /\[多选\]|［多选］/)
  assert.match(text, /快/)
  assert.match(text, /先做 x/)
})

test('O binding 不唯一 / generation 非法：静默取消，不伪装空 rows、不派修', async () => {
  const ambiguous = setup({ rows: () => [
    { id: TOPIC, generation: 1, session_id: SESSION },
    { id: TOPIC, generation: 2, session_id: SESSION },
  ] })
  const r1 = await ambiguous.provider.notifyQuestion(ambiguous.agent, payload())
  assert.equal(r1.status(), 'cancelled')
  assert.equal(r1.cancelReason, 'binding-ambiguous')
  assert.equal(ambiguous.repairs.length, 0)
  assert.equal(ambiguous.followups.length, 0)

  const invalid = setup({ rows: () => [{ id: TOPIC, generation: null, session_id: SESSION }] })
  const r2 = await invalid.provider.notifyQuestion(invalid.agent, payload())
  assert.equal(r2.status(), 'cancelled')
  assert.equal(r2.cancelReason, 'generation-invalid')
  assert.equal(invalid.observeCalls.length, 0)
})

test('H dispose：等待项取消、0 发送、0 重放', async () => {
  const h = setup()
  const key = continuationKey(h.goal, PREFIX)
  const gate = deferred()
  h.queue.enqueue(key, async () => { await gate.promise })
  const receipt = await h.provider.notifyQuestion(h.agent, payload())
  h.provider.dispose('unloaded')
  gate.resolve()
  await sleep(20)
  assert.equal(receipt.status(), 'cancelled')
  assert.equal(receipt.cancelReason, 'unloaded')
  assert.equal(h.observeCalls.length, 0)
  assert.equal(h.notifications.length, 0)
})
