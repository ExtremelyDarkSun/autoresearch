// GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
// LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
// PURPOSE: 提问转交薄桥的离线确定性回归：未绑定/读库失败/子会话/其它项目完全 next()；服务缺失或 API 不符时 GUI 不受影响且
//   主 agent 收到可见失败反馈 + frameworkRepair.submit(wait:false)；notify 抛错/拒绝也不静默；答复先到/后到只 settle 一次；
//   GUI 拒绝走 cancel；legacy 用 WeakMap 区分真实重问；goal 暂停时不 followup 唤醒；绑定函数未注入/projects 为空时 fail closed。
// ORIGIN: install/dsh-communication/question-bridge.test.mjs（19 项逐条迁移；夹具改为中性相对路径，绑定查询改为注入）
// CUMULATIVE-DELTA: 首版。①ROOT/OTHER 改为 path.resolve 的相对夹具，⛔ 不含任何本机路径；
//   ②绑定判定由「import 上游 boundTopics」改为「options.bindings 注入」，并补 fail-closed 用例；
//   ③新增 normalizeConfig / resolveBindingService / 子目录 cwd 的边界用例；
//   ④新增「相对路径配置不扩大作用域」与「异步绑定成功/拒绝/超时」用例（同步绑定仍保持 next() 同步一次）。
//   全部夹具在内存，不连远端、不发外部通知、不调用真实 ask_user_question、不读写真实数据库。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  BRIDGE_VERSION, FAILURE_SOURCE, HANDOFF_API, QUESTION_EVENT,
  createQuestionBridgeHandler, failureText, forwardingRequestIdOf, normalizeConfig, registerQuestionBridge, summarizeQuestions,
} from './handoff-core.mjs'
import { inProject, matchedProject, normalizeProjectRoots, resolveBindingService, sessionIdOf } from './handoff-scope.mjs'

// 中性夹具：绝对路径由相对路径解析而来，⛔ 不含任何本机磁盘位置。
const ROOT = path.resolve('__fixture__', 'project-a')
const CHILD = path.join(ROOT, 'src')
const OTHER = path.resolve('__fixture__', 'project-b')
const quiet = { info() {}, warn() {}, error() {}, debug() {} }
const bound = () => [{ id: 'topic-a' }]
const unbound = () => []
const tick = () => new Promise(resolve => setImmediate(resolve))
const deferred = () => {
  const box = {}
  box.promise = new Promise((resolve, reject) => { box.resolve = resolve; box.reject = reject })
  return box
}

/** 等到条件成立或超时；只用于等异步反馈，避免固定 sleep。 */
async function until(check, label = '条件', limit = 500) {
  for (let i = 0; i < limit; i++) {
    if (check()) return
    await tick()
  }
  throw new Error(`等待超时：${label}`)
}

/**
 * 造主会话 agent；followup 可选，session.append 始终可观测。
 * @param {{sessionId?:string,cwd?:string,parentSession?:string,followup?:boolean}} [options] 夹具配置。
 * @returns {{agent:object,followups:object[],notices:object[]}} agent 与两条反馈通道。
 */
function makeAgent(options = {}) {
  const followups = []
  const notices = []
  const header = { id: options.sessionId ?? 'session-main', cwd: options.cwd ?? ROOT }
  if (options.parentSession !== undefined) header.parentSession = options.parentSession
  const agent = {
    id: 'agent-main',
    session: {
      id: header.id,
      header,
      append: (type, message, opts) => { notices.push({ type, message, opts }) },
    },
  }
  if (options.followup !== false) agent.followup = message => { followups.push(message) }
  return { agent, followups, notices }
}

/**
 * 造宿主 ctx：agents.roots 用于 isRoot，services 按名提供。
 * @param {{roots?:object[],services?:object}} [options] 配置。
 * @returns {{ctx:object,listeners:object[]}} ctx 与 on 监听记录。
 */
function makeCtx(options = {}) {
  const listeners = []
  const services = options.services ?? {}
  const ctx = {
    get: name => name === 'agents' ? { roots: () => options.roots ?? [] } : services[name],
    on: (event, handler, opts) => {
      listeners.push({ event, handler, options: opts })
      return () => {
        const index = listeners.findIndex(item => item.handler === handler)
        if (index >= 0) listeners.splice(index, 1)
      }
    },
    effect: fn => fn(),
    logger: quiet,
  }
  return { ctx, listeners }
}

/** 构造一个符合最终接口的 receipt。 */
function makeReceipt(overrides = {}) {
  const record = { settled: 0, cancelled: 0, values: [] }
  const receipt = {
    api: HANDOFF_API,
    ok: true,
    duplicate: false,
    id: 'q-1',
    sessionId: 'session-main',
    topicId: 'topic-a',
    generation: 1,
    observerKey: '[观察者] topic-a',
    childId: 'child-1',
    received: { count: 1, textChars: 3, optionCount: 1 },
    status: () => 'queued',
    settled: new Promise(() => {}),
    settle(answer) { record.settled++; record.values.push(answer) },
    cancel(reason) { record.cancelled++; record.values.push(reason) },
  }
  return { receipt: { ...receipt, ...overrides }, record }
}

const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
]

/**
 * 造一条**真人发起**的提问请求：宿主真实用户输入的 source.kind 是 'user'，桥只放行这种请求。
 * 需要构造反例时显式覆盖 source（例如 { source: { kind: 'goal' } }）。
 * @param {object} agent 主会话 agent。
 * @param {object} [extra] 其它请求字段（wait / requestId 等）。
 * @returns {object} user-questions/request payload。
 */
function askUser(agent, extra = {}) {
  return { agent, questions, source: { kind: 'user' }, ...extra }
}

/** 宿主原生迟答结构：source 上是 user-question-reply；answer_to_pending_question 只在正文 JSON 里。 */
const lateReplyEvent = (callId, answers) => ({
  type: 'user/message',
  data: {
    source: { kind: 'user-question-reply', callId, outcome: 'answered' },
    content: [{
      type: 'text',
      text: JSON.stringify({ kind: 'answer_to_pending_question', tool: 'ask_user_question', callId, questions, answers }),
    }],
  },
})

test('未绑定 / 子会话 / 其它项目：完全 next()，不转交、不反馈、不改文本', async () => {
  for (const scenario of [
    { name: '未绑定', query: unbound, agentOptions: {} },
    { name: '子会话', query: bound, agentOptions: { parentSession: 'parent-1' } },
    { name: '其它项目', query: bound, agentOptions: { cwd: OTHER } },
  ]) {
    const { agent, followups, notices } = makeAgent(scenario.agentOptions)
    const { ctx } = makeCtx({ roots: [agent] })
    let notifyCalls = 0
    const services = { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } } }
    Object.assign(ctx, { get: name => name === 'agents' ? { roots: () => [agent] } : services[name] })
    const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: scenario.query })
    let nextCalls = 0
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    const result = await handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
    assert.equal(result, answer, `${scenario.name}：必须原样返回 next 的结果`)
    assert.equal(nextCalls, 1, `${scenario.name}：next 只能一次`)
    await tick()
    assert.equal(notifyCalls, 0, `${scenario.name}：不得转交`)
    assert.equal(followups.length, 0, `${scenario.name}：不得反馈`)
    assert.equal(notices.length, 0, `${scenario.name}：不得写会话 notice`)
  }
})

test('读库失败 ≠ 未绑定：明确失败（不转交、GUI 原样、可见说明点 step、不自动派修）', async () => {
  const { agent, followups, notices } = makeAgent()
  let notifyCalls = 0
  const submits = []
  const { ctx } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } },
      frameworkRepair: { submit: async args => { submits.push(args); return {} } },
    },
  })
  const error = Object.assign(new Error('无法读取专题库：数据库不存在'), { code: 'database-missing', name: 'TopicBindingReadError' })
  const handler = createQuestionBridgeHandler(ctx, {
    projects: [ROOT],
    bindings: () => { throw error },
  })
  let nextCalls = 0
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer, 'GUI 答案必须原样返回')
  assert.equal(nextCalls, 1, 'next 只一次')
  await until(() => followups.length === 1, '读库失败要有可见说明')
  await tick()
  assert.equal(notifyCalls, 0, '读库失败不得转交')
  assert.equal(notices.length, 0, 'followup 可用时不重复 append')
  assert.equal(followups[0].source.kind, FAILURE_SOURCE)
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-failed/)
  assert.match(followups[0].content[0].text, /code=database-missing/, '必须带结构化 code，而不是含糊的「未绑定」')
  assert.match(followups[0].content[0].text, /没有自动派工/, '绑定侧失败不自动派修，文本要如实说明')
  assert.equal(submits.length, 0, '读库失败属于部署/环境问题，不派 frameworkRepair')
})

test('读库失败与未绑定必须区分：同一会话先读失败再未绑定，只有前者产生说明', async () => {
  const { agent, followups } = makeAgent()
  let mode = 'fail'
  const { ctx } = makeCtx({ roots: [agent] })
  const handler = createQuestionBridgeHandler(ctx, {
    projects: [ROOT],
    bindings: () => {
      if (mode === 'fail') throw Object.assign(new Error('库被锁'), { code: 'database-locked' })
      return []
    },
  })
  await handler(askUser(agent), () => Promise.resolve({ answers: [] }))
  await until(() => followups.length === 1, '第一次读失败要有说明')
  mode = 'empty'
  await handler(askUser(agent), () => Promise.resolve({ answers: [] }))
  await tick(); await tick()
  assert.equal(followups.length, 1, '未绑定不得追加反馈（不能把缺库溶进「无绑定」里反复报）')
})

test('绑定函数未注入 / projects 为空：fail closed —— GUI 照常 next 一次、不转交', async () => {
  for (const scenario of [
    { name: '未注入绑定函数', options: { projects: [ROOT] } },
    { name: 'projects 为空', options: { projects: [], bindings: bound } },
  ]) {
    const { agent, followups, notices } = makeAgent()
    let notifyCalls = 0
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } } },
    })
    const handler = createQuestionBridgeHandler(ctx, scenario.options)
    let nextCalls = 0
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    const result = await handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
    assert.equal(result, answer, `${scenario.name}：答案原样返回`)
    assert.equal(nextCalls, 1, `${scenario.name}：next 只一次`)
    await tick()
    assert.equal(notifyCalls, 0, `${scenario.name}：不得转交`)
    if (scenario.name === '未注入绑定函数') {
      // 明确失败：注入的绑定服务不存在 ⇒ 可见说明（binding-service-missing），不是静默「无绑定」。
      await until(() => followups.length === 1, `${scenario.name}：要明确失败`)
      assert.match(followups[0].content[0].text, /失败步骤：binding-service-missing/)
      assert.equal(notices.length, 0)
    } else {
      assert.equal(followups.length, 0, `${scenario.name}：fail closed 不是故障`)
      assert.equal(notices.length, 0, `${scenario.name}：不得写 notice`)
    }
  }
})

test('子目录 cwd 属于已配置项目：照常转交（路径前缀判定，不是子串匹配）', async () => {
  const { agent } = makeAgent({ cwd: CHILD })
  let notifyCalls = 0
  const { receipt } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve(receipt) } } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  await handler(askUser(agent), () => Promise.resolve(answer))
  await until(() => notifyCalls === 1, '子目录也要转交')
})

test('项目范围只收绝对路径：相对配置（. / .. / ../x）不注册作用域，也不查绑定、不转交', async () => {
  const { agent, followups } = makeAgent()
  let bindingCalls = 0
  let notifyCalls = 0
  const { ctx } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } },
    },
  })
  // 关键反例：把 "." 配成项目范围，handler 必须把它当空作用域（⛔ 不能用 process.cwd() 兜底）。
  const relativeOnly = normalizeProjectRoots(['.', '..', '../x', 'sub/dir'])
  assert.deepEqual(relativeOnly, [])
  const handler = createQuestionBridgeHandler(ctx, { projects: relativeOnly, bindings: () => { bindingCalls++; return bound() } })
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  await tick()
  assert.equal(bindingCalls, 0, '没有绝对作用域就不得查绑定')
  assert.equal(notifyCalls, 0, '没有绝对作用域就不得转交')
  assert.equal(followups.length, 0, 'fail closed 不是故障，不反馈')
})

test('异步绑定：Promise 解析出绑定行后才转交一次，答案原样 settle', async () => {
  const { agent } = makeAgent()
  const { receipt, record } = makeReceipt()
  let notifyCalls = 0
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve(receipt) } } },
  })
  const handler = createQuestionBridgeHandler(ctx, {
    projects: [ROOT],
    bindings: async () => {
      await tick()
      return [{ id: 'topic-async', generation: 2 }]
    },
  })
  const answer = { answers: [{ id: 'q1', selected: ['B'] }] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer, '答案必须原样返回')
  await until(() => record.settled === 1, '异步绑定后 settle')
  assert.equal(notifyCalls, 1, '只转交一次')
  assert.deepEqual(record.values[0], answer)
})

test('异步绑定拒绝：跟同步抛出一样按**读失败**明确失败（不转交、可见说明、不派修、GUI 原样）', async () => {
  const { agent, followups, notices } = makeAgent()
  let notifyCalls = 0
  const submits = []
  const { ctx } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } },
      frameworkRepair: { submit: async args => { submits.push(args); return {} } },
    },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: () => Promise.reject(new Error('binding down')) })
  const answer = { answers: [] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  await until(() => followups.length === 1, '拒绝也要有可见说明')
  assert.equal(notifyCalls, 0, '不得转交')
  assert.equal(notices.length, 0)
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-failed/)
  assert.match(followups[0].content[0].text, /binding down/)
  assert.equal(submits.length, 0, '不自动派修')
})

test('异步绑定超时：bindingTimeoutMs 内没返回 ⇒ 明确失败（binding-read-timeout），GUI 仍 next 一次、不转交', async () => {
  const { agent } = makeAgent()
  const warns = []
  const followups = []
  let notifyCalls = 0
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }) } } },
  })
  const handler = createQuestionBridgeHandler(ctx, {
    projects: [ROOT],
    bindingTimeoutMs: 50,
    bindings: () => new Promise(() => {}),
    logger: { debug() {}, info() {}, warn: text => warns.push(text), error() {} },
  })
  // 反馈走 followup 以外的通道也能观测：这里直接给 agent.followup。
  agent.followup = message => followups.push(message)
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  let nextCalls = 0
  const result = await handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer, '超时也要原样返回 next 的答案')
  assert.equal(nextCalls, 1, 'next 只一次')
  assert.equal(notifyCalls, 0, '超时不得转交')
  assert.ok(warns.some(text => /绑定查询超过 50ms/.test(text)), `必须有超时告警，实际：${JSON.stringify(warns)}`)
  await until(() => followups.length === 1, '超时要有可见说明')
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-timeout/)
})

test('服务缺失：GUI 立刻 next 一次并原样返回答案；主 agent 收到点名失败 + frameworkRepair.submit(wait:false)', async () => {
  const { agent, followups, notices } = makeAgent()
  const submits = []
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: async args => { submits.push(args); return { requestId: 'fr-abc', status: 'dispatched' } } } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  let nextCalls = 0
  const answer = { answers: [{ id: 'q1', selected: ['B'] }] }
  const result = await handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer)
  assert.equal(nextCalls, 1)
  await until(() => followups.length === 1, '主 agent 收到失败反馈')
  assert.equal(notices.length, 0, 'followup 可用时不再 append 同文')
  assert.equal(followups[0].source.kind, FAILURE_SOURCE)
  assert.match(followups[0].content[0].text, /失败步骤：service-missing/)
  assert.match(followups[0].content[0].text, /专题：topic-a/)
  assert.match(followups[0].content[0].text, /GUI 弹窗照常显示/)
  assert.match(followups[0].content[0].text, /没有直发外部通知的兜底/)
  assert.equal(submits.length, 1, '必须真提交一次修复')
  assert.equal(submits[0].parent, agent)
  assert.equal(submits[0].wait, false, '只能 wait:false，不阻塞')
  assert.match(submits[0].input.problem_key, /question-handoff:service-missing:session-main/)
  assert.match(submits[0].input.original_operation, /session=session-main/)
})

test('观察者 API 不符 / notify 同步抛错 / notify 异步拒绝：都桥反馈，且 GUI 答案不受影响', async () => {
  for (const scenario of [
    {
      name: 'api-mismatch',
      service: { questionHandoffApi: '0.9', notifyQuestion: () => ({ api: '0.9', ok: true }) },
      step: 'api-mismatch',
    },
    {
      name: 'notify-threw',
      service: { questionHandoffApi: HANDOFF_API, notifyQuestion() { throw new Error('boom-sync') } },
      step: 'notify-threw',
    },
    {
      name: 'notify-rejected',
      service: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.reject(new Error('boom-async')) },
      step: 'notify-threw',
    },
    {
      name: 'observer-version-without-api',
      // 目标仓库已发布的观察者 0.2.0 就是这个形状：只 provide 了版本，没有 questionHandoffApi/notifyQuestion。
      service: { version: '0.2.0' },
      step: 'service-missing',
    },
  ]) {
    const { agent, followups } = makeAgent()
    const submits = []
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: scenario.service, frameworkRepair: { submit: async args => { submits.push(args); return { requestId: 'fr-1' } } } },
    })
    const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    const result = await handler(askUser(agent), () => Promise.resolve(answer))
    assert.equal(result, answer, `${scenario.name}：答案必须原样返回`)
    await until(() => followups.length === 1, `${scenario.name}：失败反馈`)
    assert.match(followups[0].content[0].text, new RegExp(`失败步骤：${scenario.step}`))
    assert.equal(submits.length, 1, `${scenario.name}：必须派修一次`)
  }
})

test('转交受理成功：不反馈、不派修；真人答复后 settle 一次且答案原样', async () => {
  const { agent, followups, notices } = makeAgent()
  let notifyPayload
  const { receipt, record } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: (_agent, payload) => { notifyPayload = payload; return Promise.resolve(receipt) } } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answer = { answers: [{ id: 'q1', selected: ['B'], custom: '就 B' }] }
  const request = askUser(agent, { wait: { callId: 'call-1' } })
  const result = await handler(request, () => Promise.resolve(answer))
  assert.equal(result, answer)
  await until(() => record.settled === 1, 'settle 一次')
  await tick()
  assert.equal(record.values[0], answer)
  assert.equal(record.cancelled, 0)
  assert.equal(followups.length, 0)
  assert.equal(notices.length, 0)
  assert.equal(notifyPayload.wait.callId, 'call-1')
  assert.equal(notifyPayload.forwardingRequestId, 'call-1')
  assert.deepEqual(notifyPayload.questions, questions, '完整问题与选项按原顺序转交')
  assert.equal(request.forwardingRequestId, undefined, '不得改原 request')
})

test('GUI 立刻 next：notify 尚未返回时 next 已经调用且只一次', async () => {
  const { agent } = makeAgent()
  const gate = deferred()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  let nextCalls = 0
  const pending = handler(askUser(agent), () => { nextCalls++; return Promise.resolve({ answers: [] }) })
  assert.equal(nextCalls, 1, 'next 必须在 handler 返回前同步调用；GUI 不等模型')
  await pending
  gate.resolve({ api: HANDOFF_API, ok: false, error: { step: 'busy', silent: false } })
  await tick()
})

test('真人答复先于 receipt：receipt 到达后仍然 settle 同一个答案', async () => {
  const { agent } = makeAgent()
  const gate = deferred()
  const { receipt, record } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  assert.equal(record.settled, 0, 'receipt 未到前不能 settle')
  gate.resolve(receipt)
  await until(() => record.settled === 1, 'receipt 到达后 settle')
  assert.equal(record.values[0], answer)
})

test('GUI 取消（ASK_CANCELLED）：receipt.cancel("cancelled")，桥原样上抛错误、不吞成答案', async () => {
  const { agent } = makeAgent()
  const { receipt, record } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const error = Object.assign(new Error('the user cancelled ask_user_question'), { code: 'ASK_CANCELLED' })
  await assert.rejects(handler(askUser(agent), () => Promise.reject(error)), item => item === error, '必须原样上抛')
  await until(() => record.cancelled === 1, 'cancel 一次')
  assert.equal(record.settled, 0)
  assert.equal(record.values[0], 'cancelled')
})

test('receipt.ok=false（观察者内部失败）：observer 自己反馈，桥不重复、不派修', async () => {
  const { agent, followups, notices } = makeAgent()
  const submits = []
  const { ctx } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve({ api: HANDOFF_API, ok: false, error: { step: 'internal', reason: 'x', silent: false } }) },
      frameworkRepair: { submit: async args => { submits.push(args); return {} } },
    },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answer = { answers: [] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  await tick(); await tick()
  assert.equal(followups.length, 0)
  assert.equal(notices.length, 0)
  assert.equal(submits.length, 0)
})

test('同一 callId 重复事件只转交一次、只 settle 一次；legacy 独立重问用 WeakMap 区分', async () => {
  const { agent } = makeAgent()
  let notifyCalls = 0
  const { receipt, record } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve(receipt) } } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const request = askUser(agent, { wait: { callId: 'same-call' } })
  const answer = { answers: [] }
  await handler(request, () => Promise.resolve(answer))
  await handler(request, () => Promise.resolve(answer))
  await until(() => record.settled === 1, '只 settle 一次')
  await tick()
  assert.equal(notifyCalls, 1, '同一 callId 只转交一次')
  assert.equal(record.settled, 1, '重复事件不得重复 settle')

  const legacyA = askUser(agent)
  const legacyB = askUser(agent)
  await handler(legacyA, () => Promise.resolve(answer))
  await handler(legacyB, () => Promise.resolve(answer))
  await until(() => notifyCalls === 3, 'legacy 两次独立重问各转交一次')
  assert.equal(notifyCalls, 3, '相同全文的独立重问不能被内容 hash 合并')
  assert.notEqual(forwardingRequestIdOf(legacyA), forwardingRequestIdOf(legacyB))
  assert.equal(forwardingRequestIdOf(legacyA), forwardingRequestIdOf(legacyA), '同一实例稳定')
})

test('followup 不可用时退化为会话可见 notice；goal 暂停时不 followup 唤醒', async () => {
  // followup 不可用
  {
    const { agent, followups, notices } = makeAgent({ followup: false })
    const { ctx } = makeCtx({ roots: [agent] })
    const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
    const answer = { answers: [] }
    await handler(askUser(agent), () => Promise.resolve(answer))
    await until(() => notices.length >= 1, 'append notice')
    // 服务缺失 ⇒ 后台派工也不可用，第二短消息如实说明；不能因为等它才发第一条。
    await until(() => notices.length >= 2, 'repair 不可用的第二条短消息')
    assert.equal(followups.length, 0)
    assert.equal(notices[0].message.source.kind, FAILURE_SOURCE)
    assert.match(notices[0].message.content[0].text, /失败步骤：service-missing/)
    assert.match(notices[0].message.content[0].text, /正在提交修复/)
    assert.match(notices[1].message.content[0].text, /修复提交失败/)
    assert.match(notices[1].message.content[0].text, /frameworkRepair/)
  }
  // goal 暂停：不 followup，只 append；仍派修
  {
    const { agent, followups, notices } = makeAgent()
    const submits = []
    const { ctx } = makeCtx({
      roots: [agent],
      services: {
        goals: { get: () => ({ phase: 'paused', activation: 'armed' }) },
        frameworkRepair: { submit: async args => { submits.push(args); return {} } },
      },
    })
    const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
    await handler(askUser(agent), () => Promise.resolve({ answers: [] }))
    await until(() => notices.length === 1, '暂停时写 notice')
    assert.equal(followups.length, 0, '不得唤醒暂停的 goal')
    assert.equal(submits.length, 1, '派修不受 goal 暂停影响')
  }
})

test('timed 超时（ASK_TIMED_OUT）不是取消：保留 receipt，等迟到的真人答复按 callId settle', async () => {
  const { agent } = makeAgent()
  const { receipt, record } = makeReceipt()
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const timeout = Object.assign(new Error('ask_user_question timed out before the user answered'), { code: 'ASK_TIMED_OUT' })
  await assert.rejects(handler(askUser(agent, { wait: { callId: 'c-timeout', timed: true } }), () => Promise.reject(timeout)))
  await until(() => listeners.some(item => item.event === 'session/event'), '订阅迟到答复')
  assert.equal(record.cancelled, 0, 'timed 倒计时 abort 不得当成用户取消')
  assert.equal(record.settled, 0, '超时不是真人答复')
  const listener = listeners.find(item => item.event === 'session/event')
  // 反证：把 JSON 里的 kind 当 source kind（旧误写）不得 settle。
  listener.handler(agent.session, {
    type: 'user/message',
    data: {
      source: { kind: 'answer_to_pending_question', callId: 'c-timeout' },
      content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['X'] }] }) }],
    },
  })
  await tick()
  assert.equal(record.settled, 0, 'JSON kind 不是 source kind，不能据此结算')
  listener.handler(agent.session, lateReplyEvent('c-timeout', [{ id: 'q1', selected: ['B'] }]))
  await until(() => record.settled === 1, '迟到答复 settle')
  assert.deepEqual(record.values[0], { answers: [{ id: 'q1', selected: ['B'] }] })
  assert.equal(record.cancelled, 0)
  assert.equal(listeners.some(item => item.event === 'session/event'), false, 'settle 后释放监听')
})

test('timed 返回 pending 结果：不 settle 不取消，迟到的 answer_to_pending_question 才 settle', async () => {
  const { agent } = makeAgent()
  const { receipt, record } = makeReceipt()
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const pending = { pending: true, callId: 'c-pending', message: 'still answerable' }
  const result = await handler(askUser(agent, { wait: { callId: 'c-pending', timed: true } }), () => Promise.resolve(pending))
  assert.equal(result, pending, 'pending 必须原样返回给工具')
  await until(() => listeners.some(item => item.event === 'session/event'), '订阅迟到答复')
  assert.equal(record.settled, 0)
  assert.equal(record.cancelled, 0)
  const listener = listeners.find(item => item.event === 'session/event')
  listener.handler(agent.session, lateReplyEvent('c-pending', [{ id: 'q1', selected: ['A'] }]))
  await until(() => record.settled === 1, 'pending 后迟到答复 settle')
  assert.deepEqual(record.values[0], { answers: [{ id: 'q1', selected: ['A'] }] })
})

test('真实 ASK_ABORTED / ASK_CANCELLED 才 cancel；其它下游错误也 cancel 但不吞错误', async () => {
  for (const scenario of [
    { code: 'ASK_ABORTED', reason: 'aborted' },
    { code: 'ASK_CANCELLED', reason: 'cancelled' },
    { code: 'E_DOWNSTREAM', reason: 'downstream-failed' },
  ]) {
    const { agent } = makeAgent()
    const { receipt, record } = makeReceipt()
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
    })
    const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
    const error = Object.assign(new Error(scenario.code), { code: scenario.code })
    await assert.rejects(handler(askUser(agent, { wait: { callId: `c-${scenario.code}` } }), () => Promise.reject(error)), item => item === error)
    await until(() => record.cancelled === 1, `${scenario.code} cancel`)
    assert.equal(record.values[0], scenario.reason)
    assert.equal(record.settled, 0)
  }
})

test('修复服务挂住：主 agent 立即收到「正在提交」，不被 submit 阻塞；成功后不重复同文', async () => {
  const { agent, followups } = makeAgent()
  const gate = deferred()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: () => gate.promise } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answer = { answers: [] }
  const result = await handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  await until(() => followups.length === 1, '先反馈再派工')
  assert.match(followups[0].content[0].text, /正在提交修复/)
  gate.resolve({ requestId: 'fr-hang', status: 'dispatched' })
  await tick(); await tick()
  assert.equal(followups.length, 1, '成功只记日志，不再发同文')
})

test('修复提交失败：第二条短消息如实说明，不把「已提交」写死', async () => {
  const { agent, followups } = makeAgent()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: async () => { throw new Error('repair service down') } } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  await handler(askUser(agent), () => Promise.resolve({ answers: [] }))
  await until(() => followups.length === 2, '失败补一条短消息')
  assert.match(followups[0].content[0].text, /正在提交修复/)
  assert.match(followups[1].content[0].text, /修复提交失败/)
  assert.match(followups[1].content[0].text, /repair service down/)
})

test('next() 同步抛错：取消已启动的转交后原样上抛，不留悬空通知', async () => {
  const { agent } = makeAgent()
  const { receipt, record } = makeReceipt()
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const boom = new Error('sync-next-throw')
  await assert.rejects(handler(askUser(agent, { wait: { callId: 'c-sync' } }), () => { throw boom }), item => item === boom)
  await until(() => record.cancelled === 1, '同步抛错也要 cancel')
  assert.equal(record.values[0], 'downstream-failed')
  assert.equal(record.settled, 0)
})

test('跨会话隔离：两个会话都叫 call-1，各自转交、各自 settle 自己的答案', async () => {
  const a = makeAgent({ sessionId: 'session-a' })
  const b = makeAgent({ sessionId: 'session-b' })
  const receiptA = makeReceipt()
  const receiptB = makeReceipt()
  let notifyCalls = 0
  const { ctx } = makeCtx({
    roots: [a.agent, b.agent],
    services: {
      goalObserver: {
        questionHandoffApi: HANDOFF_API,
        notifyQuestion: (_agent, payload) => {
          notifyCalls++
          return Promise.resolve(payload.forwardingRequestId === 'call-1' && notifyCalls === 1 ? receiptA.receipt : receiptB.receipt)
        },
      },
    },
  })
  const handler = createQuestionBridgeHandler(ctx, { projects: [ROOT], bindings: bound })
  const answerA = { answers: [{ id: 'q1', selected: ['A'] }] }
  const answerB = { answers: [{ id: 'q1', selected: ['B'] }] }
  await handler(askUser(a.agent, { wait: { callId: 'call-1' } }), () => Promise.resolve(answerA))
  await handler(askUser(b.agent, { wait: { callId: 'call-1' } }), () => Promise.resolve(answerB))
  await until(() => receiptA.record.settled === 1 && receiptB.record.settled === 1, '两个会话各自 settle')
  assert.equal(notifyCalls, 2, '不同会话同 callId 不得合并')
  assert.deepEqual(receiptA.record.values[0], answerA)
  assert.deepEqual(receiptB.record.values[0], answerB)
})

test('注册：prepend 到 user-questions/request，卸载时释放监听', () => {
  const { ctx, listeners } = makeCtx({ roots: [] })
  const bridge = registerQuestionBridge(ctx, { projects: [ROOT], bindings: unbound })
  assert.equal(bridge.event, QUESTION_EVENT)
  assert.equal(bridge.status, 'registered')
  assert.equal(listeners.length, 1)
  assert.deepEqual(listeners[0].options, { prepend: true })
  assert.equal(typeof bridge.handler, 'function')
})

test('工具函数：摘要只统计不改写；失败文本点名步骤/专题/观察者与修复结果', () => {
  assert.deepEqual(summarizeQuestions({ questions }), { count: 1, textChars: '选哪个方案？'.length, optionCount: 2 })
  const text = failureText(
    { topicId: 'topic-a' },
    { step: 'service-missing', reason: '未加载', forwardingRequestId: 'fid-1', counts: { count: 1, textChars: 6, optionCount: 2 } },
    { state: 'submitted', requestId: 'fr-1', status: 'dispatched' },
  )
  assert.match(text, /失败步骤：service-missing/)
  assert.match(text, /专题：topic-a/)
  assert.match(text, /requestId=fr-1/)
  assert.match(text, /同一条提问事件真实复试/)
  assert.equal(BRIDGE_VERSION, '1.0.0')
})

test('配置归一化：enabled 必须显式 true；projects 只收绝对路径；服务名缺省；logLevel 回落 info', () => {
  assert.equal(normalizeConfig(undefined).enabled, false)
  assert.equal(normalizeConfig({}).enabled, false)
  assert.equal(normalizeConfig({ enabled: 'true' }).enabled, false, '字符串 true 不算启用')
  assert.equal(normalizeConfig({ enabled: true }).enabled, true)
  const config = normalizeConfig({ enabled: true, projects: ['  ', ROOT] })
  assert.deepEqual(config.projects, [ROOT])
  assert.deepEqual(normalizeConfig({ enabled: true, projects: ['.', '..', '../x', 'sub/dir'] }).projects, [], '⛔ 相对路径一律丢弃')
  assert.deepEqual(normalizeConfig({ enabled: true, projects: [ROOT, '.', OTHER, '../y'] }).projects, [ROOT, OTHER], '混合时只留绝对路径')
  assert.equal(config.observerService, 'goalObserver')
  assert.equal(config.bindingService, 'topicBinding')
  assert.equal(config.repairService, 'frameworkRepair')
  assert.equal(config.bindingTimeoutMs, 2000)
  assert.equal(normalizeConfig({ bindingTimeoutMs: 1 }).bindingTimeoutMs, 2000, '越界回落默认')
  assert.equal(config.logLevel, 'info')
  assert.equal(normalizeConfig({ logLevel: 'shout' }).logLevel, 'info')
  assert.equal(normalizeConfig({ retentionMs: 1 }).retentionMs, 30 * 60 * 1000, '越界回落默认')
  assert.equal(normalizeConfig({ maxEntries: 0 }).maxEntries, 200)
})

test('作用域纯函数：项目前缀匹配、最长优先、子串不算命中；绑定服务两种注入形状；会话 ID 只认 session', () => {
  assert.equal(inProject(ROOT, ROOT), true)
  assert.equal(inProject(CHILD, ROOT), true)
  assert.equal(inProject(OTHER, ROOT), false)
  assert.equal(inProject(`${ROOT}-suffix`, ROOT), false, '前缀子串不是同一个项目')
  assert.equal(matchedProject(CHILD, [ROOT, path.join(ROOT, 'src')]), path.join(ROOT, 'src'), '最长前缀优先')
  assert.equal(matchedProject(OTHER, [ROOT]), '')
  assert.deepEqual(normalizeProjectRoots(['', ROOT, ROOT]), [ROOT], '去空去重')
  assert.deepEqual(normalizeProjectRoots(ROOT), [ROOT], '单字符串（绝对）也接受')
  // ⛔ 相对路径不参与作用域：否则 `.` / `..` 会随进程 cwd 改变监听范围。
  assert.deepEqual(normalizeProjectRoots(['.', '..', '../x', 'sub/dir']), [], '相对路径一律丢弃')
  assert.deepEqual(normalizeProjectRoots([ROOT, '.']), [ROOT], '混入相对路径不影响绝对项')
  assert.equal(matchedProject(process.cwd(), normalizeProjectRoots(['.'])), '', '进程 cwd 不会被相对配置扩大成作用域')

  const rows = [{ id: 'topic-a' }]
  assert.equal(resolveBindingService(rows) , undefined, '数组不是绑定服务')
  assert.equal(resolveBindingService(null), undefined)
  assert.equal(resolveBindingService({ version: '0.2.0' }), undefined, '只有版本号的服务不可用')
  const direct = (root, sessionId) => rows
  assert.equal(resolveBindingService(direct), direct)
  const viaMethod = resolveBindingService({ bindTopics: () => rows })
  assert.deepEqual(viaMethod(ROOT, 'session-main'), rows)

  assert.equal(sessionIdOf({ session: { header: { id: 's-header' } } }), 's-header')
  assert.equal(sessionIdOf({ session: { id: 's-id', header: {} } }), 's-id')
  assert.equal(sessionIdOf({ id: 'agent-id' }), '', '⛔ 不得用 agent.id 当会话 ID')
})
