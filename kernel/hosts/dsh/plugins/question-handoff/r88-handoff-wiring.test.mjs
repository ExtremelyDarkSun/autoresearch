// GENERATED-BY: DSH 子会话（r88-handoff，2026-12-10 +08:00）
// LAST-EDIT: 2026-12-10（r88-handoff 首版）
// PURPOSE: 提问转交的真实接线回归 —— 用**假宿主**把「真人提问 → 当前有效专题绑定 → 已有观察者」这条链走通，并验证
//   ①只有 source.kind=user 的真人轮次里的提问才转交（自动轮 / 无来源记录一律 fail closed 且不打扰）；
//   ②绑定只来自显式只读服务 topicBinding：缺服务、读库失败、读超时都是**明确失败**且不转交，
//     ⛔ 不回退旧 install 服务名、⛔ 不把缺库当「未绑定」；
//   ③观察者接口按跨 lane 契约（questionHandoffApi='1' + notifyQuestion(agent, payload) + receipt）用独立假服务验，
//     观察者失败不阻断 GUI（答案原样返回、next 只一次）；
//   ④配置生成器保留显式工作区/模型/模式参数、默认关闭转交（⛔ 不替用户启用），topic-binding 条目要求显式绝对路径。
// ORIGIN: 复现验收（AR-R88 handoff lane）；接口形状取自
//   kernel/hosts/dsh/plugins/question-handoff（薄桥）、kernel/hosts/dsh/plugins/topic-binding（只读 provider）、
//   kernel/hosts/dsh/tools/gen-profile-patch.mjs；观察者侧契约来自参考仓 goal-observer 的 notifyQuestion 形状。
// 边界：全部夹具在内存/系统临时目录；⛔ 不联网、⛔ 不读真实 session/专题库、⛔ 不写 profile、⛔ 不调真实 ask_user_question。
//   provider 配置校验用真实模块（只构造 reader，不调库）；真实转交与真实库读取仍属联合复试。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { apply, recordTurnSource, turnSourceFor } from './index.js'
import { BINDING_SERVICE, FAILURE_SOURCE, HANDOFF_API, QUESTION_EVENT } from './handoff-core.mjs'
import { SERVICE_NAME as PROVIDER_SERVICE_NAME, apply as applyTopicBinding } from '../topic-binding/index.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GENERATOR = path.resolve(HERE, '..', '..', 'tools', 'gen-profile-patch.mjs')
// 中性绝对路径夹具：作用域要求绝对路径，⛔ 不含任何本机磁盘位置。
const ROOT = path.resolve('__fixture__', 'workspace')
const OTHER = path.resolve('__fixture__', 'workspace-b')

const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
  { id: 'q2', question: '要不要现在就提交？', multiSelect: true, options: [{ label: '提交' }, { label: '再等等' }] },
]

const tick = () => new Promise(resolve => setImmediate(resolve))

/** 等到条件成立或超时（只等异步反馈，不用固定 sleep）。 */
async function until(check, label = '条件', limit = 800) {
  for (let i = 0; i < limit; i++) {
    if (check()) return
    await tick()
  }
  throw new Error(`等待超时：${label}`)
}

/**
 * 造主会话 agent；session.append / followup 都可观测。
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
 * 造宿主 ctx：agents.roots 供 isRoot，services 按名提供，记录查询过的服务名与日志。
 * @param {{agents?:object[],services?:object,logger?:object}} [options] 配置。
 * @returns {{ctx:object,listeners:object[],queried:string[],logs:object[]}} 假宿主。
 */
function makeHost(options = {}) {
  const agents = options.agents ?? []
  const services = options.services ?? {}
  const listeners = []
  const queried = []
  const logs = []
  const push = kind => text => logs.push({ kind, text })
  const logger = options.logger ?? { debug: push('debug'), info: push('info'), warn: push('warn'), error: push('error') }
  const ctx = {
    get(name) {
      queried.push(name)
      return name === 'agents' ? { roots: () => agents } : services[name]
    },
    on(event, handler, opts) {
      listeners.push({ event, handler, options: opts })
      return () => {
        const index = listeners.findIndex(item => item.handler === handler)
        if (index >= 0) listeners.splice(index, 1)
      }
    },
    effect(fn) { fn() },
    logger,
  }
  return { ctx, listeners, queried, logs }
}

/**
 * 宿主 `agent/pre-step`：把进入批次交给插件注册的来源观察者（先 next()）。
 * @param {object[]} listeners 监听器记录。
 * @param {object} agent 主会话 agent。
 * @param {string} kind 本轮来源 kind。
 * @param {Function} [next] 下游 next。
 * @returns {unknown} next 的返回值。
 */
function preStep(listeners, agent, kind, next = () => ({ kind: 'enter', messages: [] })) {
  const hook = listeners.find(item => item.event === 'agent/pre-step')
  assert.ok(hook, '插件必须注册 agent/pre-step 来源观察者')
  return hook.handler({ agent, messages: [{ id: 'm-1', source: { kind } }], signal: new AbortController().signal }, next)
}

/**
 * 造一个**跨 lane 契约形状**的假观察者：questionHandoffApi='1' + notifyQuestion(agent, payload) → receipt。
 * @param {{calls?:object[],settled?:object[],cancelled?:object[],overrides?:object}} record 观测记录。
 * @returns {object} 假 goalObserver 服务。
 */
function fakeObserver(record) {
  const service = {
    version: '0.3.3-r88-fake',
    questionHandoffApi: HANDOFF_API,
    async notifyQuestion(agent, payload) {
      record.calls.push({ agent, payload })
      return {
        api: HANDOFF_API,
        ok: true,
        duplicate: false,
        id: payload?.forwardingRequestId ?? '',
        sessionId: agent?.session?.id ?? '',
        topicId: 'topic-a',
        generation: 1,
        observerKey: '[观察者] topic-a',
        childId: 'child-fake',
        settled: new Promise(() => {}),
        settle(answer) { record.settled.push(answer) },
        cancel(reason) { record.cancelled.push(reason) },
      }
    },
  }
  return Object.assign(service, record.overrides ?? {})
}

/** 造只读绑定 provider 的假服务：形状与 topic-binding/index.mjs 的 `{ boundTopics }` 一致。 */
function fakeBinding(readRows) {
  return { boundTopics: readRows }
}

/** 真人发起的请求：宿主真实用户输入的 source.kind 是 'user'。 */
const userAsk = (agent, extra = {}) => ({ agent, questions, source: { kind: 'user' }, ...extra })

/**
 * 跑一次生成器 CLI（黑盒）。
 * @param {object} deployment 部署参数。
 * @param {string[]} [extraArgs] 追加参数。
 * @returns {{status:number|null,stdout:string,stderr:string}} 进程结果。
 */
function runGenerator(deployment, extraArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r88-handoff-gen-'))
  const file = path.join(dir, 'deployment.json')
  fs.writeFileSync(file, JSON.stringify(deployment), 'utf8')
  const result = spawnSync(process.execPath, [GENERATOR, '--deployment', file, ...extraArgs], {
    encoding: 'utf8',
    cwd: HERE,
    windowsHide: true,
  })
  fs.rmSync(dir, { recursive: true, force: true })
  if (result.error) throw new Error(`生成器没跑起来：${result.error.message}`)
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

// ═════════════════════════════ 1. 正例：有绑定 + 真人提问 ⇒ 送一次 ═════════════════════════════
test('有绑定 + source.kind=user：完整问题按原顺序转交一次，GUI 答案原样返回并 settle 一次', async () => {
  const { agent, followups, notices } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const bindingCalls = []
  const host = makeHost({
    agents: [agent],
    services: {
      goalObserver: fakeObserver(observer),
      topicBinding: fakeBinding((root, sessionId) => {
        bindingCalls.push({ root, sessionId })
        return [{ id: 'topic-a', generation: 3, session_id: sessionId }]
      }),
    },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT] })
  preStep(host.listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['B'] }, { id: 'q2', selected: ['提交'], custom: '就这样' }] }
  let nextCalls = 0
  const request = userAsk(agent, { wait: { callId: 'call-r88-1' } })
  const listener = host.listeners.find(item => item.event === QUESTION_EVENT)
  const result = await listener.handler(request, () => { nextCalls++; return Promise.resolve(answer) })

  assert.equal(result, answer, 'GUI 答案必须原样返回')
  assert.equal(nextCalls, 1, 'next 只调一次')
  await until(() => observer.settled.length === 1, '真人答复后 settle 一次')
  assert.deepEqual(observer.settled[0], answer, 'settle 的必须是同一个答案对象内容')
  assert.equal(observer.cancelled.length, 0)
  assert.equal(observer.calls.length, 1, '只转交一次')
  assert.equal(observer.calls[0].agent, agent, '转交的是当前会话 agent')
  assert.deepEqual(observer.calls[0].payload.questions, questions, '完整问题与全部选项按原顺序')
  assert.equal(observer.calls[0].payload.forwardingRequestId, 'call-r88-1')
  assert.equal(request.forwardingRequestId, undefined, '⛔ 不得改原 request')
  assert.deepEqual(bindingCalls, [{ root: ROOT, sessionId: 'session-main' }], '绑定查询用命中的绝对项目根 + 会话 ID')
  assert.equal(followups.length, 0, '成功路径不产生失败反馈')
  assert.equal(notices.length, 0)

  // 同一 callId 重放：不得再转交一次（避免多花观察者回合）。
  await listener.handler(request, () => Promise.resolve(answer))
  await tick(); await tick()
  assert.equal(observer.calls.length, 1, '同一 callId 重放不得重复转交')
})

// ═════════════════════════════ 2. 未绑定：静默不送 ═════════════════════════════
test('未绑定（boundTopics 返回空数组）：不转交、不反馈，GUI 照常', async () => {
  const { agent, followups, notices } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const host = makeHost({
    agents: [agent],
    services: { goalObserver: fakeObserver(observer), topicBinding: fakeBinding(() => []) },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT] })
  preStep(host.listeners, agent, 'user')
  const answer = { answers: [] }
  let nextCalls = 0
  const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
    .handler(userAsk(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer)
  assert.equal(nextCalls, 1)
  await tick(); await tick()
  assert.equal(observer.calls.length, 0, '未绑定不得转交')
  assert.equal(followups.length, 0, '未绑定不是故障，不反馈')
  assert.equal(notices.length, 0)
})

// ═════════════════════════════ 3. 服务失败不阻 GUI ═════════════════════════════
test('观察者接口不符 / notify 抛错：GUI 答案原样 + next 一次 + 主 agent 可见失败反馈（不阻断提问）', async () => {
  for (const scenario of [
    { name: 'api-mismatch', service: () => ({ ...fakeObserver({ calls: [], settled: [], cancelled: [] }), questionHandoffApi: '0.9' }), step: /api-mismatch/ },
    {
      name: 'notify-throws',
      service: () => ({
        questionHandoffApi: HANDOFF_API,
        notifyQuestion: () => { throw new Error('fake observer down') },
      }),
      step: /notify-threw/,
    },
    {
      name: 'notify-rejects',
      service: () => ({
        questionHandoffApi: HANDOFF_API,
        notifyQuestion: () => Promise.reject(new Error('fake observer rejected')),
      }),
      step: /notify-threw/,
    },
  ]) {
    const { agent, followups } = makeAgent()
    const host = makeHost({
      agents: [agent],
      services: {
        goalObserver: scenario.service(),
        topicBinding: fakeBinding(() => [{ id: 'topic-a', generation: 1 }]),
      },
    })
    apply(host.ctx, { enabled: true, projects: [ROOT] })
    preStep(host.listeners, agent, 'user')
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    let nextCalls = 0
    const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
      .handler(userAsk(agent), () => { nextCalls++; return Promise.resolve(answer) })
    assert.equal(result, answer, `${scenario.name}：GUI 答案必须原样返回`)
    assert.equal(nextCalls, 1, `${scenario.name}：next 只一次`)
    await until(() => followups.length >= 1, `${scenario.name}：失败要有可见反馈`)
    assert.equal(followups[0].source.kind, FAILURE_SOURCE)
    assert.match(followups[0].content[0].text, scenario.step, `${scenario.name}：失败步骤要点名`)
    assert.match(followups[0].content[0].text, /GUI 弹窗照常显示/)
  }
})

// ═════════════════════════════ 4. 绑定侧明确失败（缺服务 / 读失败） ═════════════════════════════
test('缺 topicBinding 服务：明确失败 binding-service-missing，不转交、不派修、不回退旧服务名', async () => {
  const { agent, followups, notices } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const submits = []
  const host = makeHost({
    agents: [agent],
    services: {
      goalObserver: fakeObserver(observer),
      frameworkRepair: { submit: async args => { submits.push(args); return {} } },
    },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT] })
  preStep(host.listeners, agent, 'user')
  const answer = { answers: [] }
  const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
    .handler(userAsk(agent), () => Promise.resolve(answer))
  assert.equal(result, answer, 'GUI 答案原样返回')
  await until(() => followups.length === 1, '缺服务要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-service-missing/)
  assert.match(followups[0].content[0].text, /没有自动派工/)
  assert.equal(notices.length, 0)
  assert.equal(observer.calls.length, 0, '缺绑定服务不得转交')
  assert.equal(submits.length, 0, '绑定侧缺服务不派 frameworkRepair')
  // ⛔ 不回退旧 install 服务名：查询过的名字里没有旧名。
  assert.equal(host.queried.includes('questionHandoffBindings'), false, '不得回退旧绑定服务名')
  assert.equal(host.queried.some(name => /install/i.test(name)), false, '不得回退旧 install 路径上的服务')
  assert.ok(host.queried.includes(PROVIDER_SERVICE_NAME), '必须按 provider 的固定服务名查询')
})

test('读库失败（TopicBindingReadError 形状）：明确失败 binding-read-failed 且带结构化 code，与「未绑定」区分', async () => {
  const { agent, followups } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const host = makeHost({
    agents: [agent],
    services: {
      goalObserver: fakeObserver(observer),
      topicBinding: fakeBinding(() => {
        throw Object.assign(new Error('无法读取专题库：database missing'), { name: 'TopicBindingReadError', code: 'database-missing' })
      }),
    },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT] })
  preStep(host.listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
    .handler(userAsk(agent), () => Promise.resolve(answer))
  assert.equal(result, answer, 'GUI 答案原样返回')
  await until(() => followups.length === 1, '读失败要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-failed/)
  assert.match(followups[0].content[0].text, /code=database-missing/)
  assert.equal(observer.calls.length, 0, '读库失败不得转交')
})

test('读库超时（provider 一直不返回）：明确失败 binding-read-timeout，GUI 仍 next 一次', async () => {
  const { agent, followups } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const host = makeHost({
    agents: [agent],
    services: {
      goalObserver: fakeObserver(observer),
      topicBinding: fakeBinding(() => new Promise(() => {})),
    },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT], bindingTimeoutMs: 50 })
  preStep(host.listeners, agent, 'user')
  const answer = { answers: [] }
  let nextCalls = 0
  const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
    .handler(userAsk(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer)
  assert.equal(nextCalls, 1)
  await until(() => followups.length === 1, '读超时要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-timeout/)
  assert.equal(observer.calls.length, 0, '读超时不得转交')
})

// ═════════════════════════════ 5. source.kind=user 判据 ═════════════════════════════
test('来源判据：只有真人轮次的提问才转交；goal 轮次与「没有来源记录」都 fail closed 且不打扰', async () => {
  for (const scenario of [
    { name: 'goal 轮次', prepare: () => 'goal', forwarded: false },
    { name: '没有 pre-step 记录', prepare: () => '', forwarded: false },
    { name: 'user 轮次', prepare: () => 'user', forwarded: true },
  ]) {
    const { agent, followups, notices } = makeAgent()
    const observer = { calls: [], settled: [], cancelled: [] }
    const host = makeHost({
      agents: [agent],
      services: {
        goalObserver: fakeObserver(observer),
        topicBinding: fakeBinding(() => [{ id: 'topic-a', generation: 1 }]),
      },
    })
    apply(host.ctx, { enabled: true, projects: [ROOT] })
    const kind = scenario.prepare()
    if (kind !== '') preStep(host.listeners, agent, kind)
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    // 真实宿主 payload 没有 source（实测 dsh-user-questions）：来源只能靠 agent/pre-step 记录。
    const result = await host.listeners.find(item => item.event === QUESTION_EVENT)
      .handler({ agent, questions }, () => Promise.resolve(answer))
    assert.equal(result, answer, `${scenario.name}：GUI 答案必须原样返回`)
    await until(
      () => (scenario.forwarded ? observer.calls.length === 1 : followups.length === 0),
      `${scenario.name}：等待转交判定`,
      200,
    )
    await tick(); await tick()
    assert.equal(observer.calls.length, scenario.forwarded ? 1 : 0, `${scenario.name}：转交判定`)
    assert.equal(followups.length, 0, `${scenario.name}：跳过不是故障，不反馈`)
    assert.equal(notices.length, 0, `${scenario.name}：不得写会话 notice`)
  }
})

test('来源判据：请求自带 source 时以它为准（goal 请求不转交、user 请求转交），轮次记录不覆盖显式来源', async () => {
  const { agent } = makeAgent()
  const observer = { calls: [], settled: [], cancelled: [] }
  const host = makeHost({
    agents: [agent],
    services: {
      goalObserver: fakeObserver(observer),
      topicBinding: fakeBinding(() => [{ id: 'topic-a', generation: 1 }]),
    },
  })
  apply(host.ctx, { enabled: true, projects: [ROOT] })
  preStep(host.listeners, agent, 'user')
  const listener = host.listeners.find(item => item.event === QUESTION_EVENT)
  await listener.handler({ agent, questions, source: { kind: 'goal' } }, () => Promise.resolve({ answers: [] }))
  await tick(); await tick()
  assert.equal(observer.calls.length, 0, '显式 goal 来源不得转交（即使轮次记录是 user）')
  await listener.handler({ agent, questions, source: { kind: 'user' } }, () => Promise.resolve({ answers: [] }))
  await until(() => observer.calls.length === 1, '显式 user 来源照常转交')
})

test('来源判定纯函数：运行期记录按 agent 隔离，turnSourceFor 只返回已记录的值', () => {
  const a = { id: 'a' }
  const b = { id: 'b' }
  assert.equal(turnSourceFor(a), undefined, '没有记录返回 undefined（fail closed）')
  assert.equal(recordTurnSource(a, [{ source: { kind: 'user' } }]), 'user')
  assert.equal(turnSourceFor(a), 'user')
  assert.equal(turnSourceFor(b), undefined, '按 agent 隔离')
  assert.equal(recordTurnSource(a, [{ source: { kind: 'goal' } }]), 'other')
  assert.equal(turnSourceFor(a), 'other', '自动轮次覆盖为 other')
  assert.equal(recordTurnSource(a, [{ id: 'no-source' }]), '', '没有来源信息的批次不覆盖上次判定')
  assert.equal(turnSourceFor(a), 'other')
})

// ═════════════════════════════ 6. 跨 lane 契约：只读 provider ═════════════════════════════
test('契约对齐：薄桥默认绑定服务名 == topic-binding provider 的 SERVICE_NAME == topicBinding', () => {
  assert.equal(BINDING_SERVICE, 'topicBinding')
  assert.equal(PROVIDER_SERVICE_NAME, 'topicBinding')
  assert.equal(BINDING_SERVICE, PROVIDER_SERVICE_NAME, '两 lane 必须用同一个固定服务名，⛔ 不接受配置猜名字')
})

test('topic-binding provider 失败关闭：缺配置 / 路径非法 ⇒ apply 抛错且 0 次 provide（不回退旧路径）', () => {
  const provided = []
  const ctx = { provide: (name, service) => provided.push({ name, service }) }
  const badConfigs = [
    {},
    { workspaceRoot: ROOT, databasePath: path.join(ROOT, 'db.sqlite') },
    { workspaceRoot: ROOT, databasePath: 'relative/db.sqlite', pythonExecutable: process.execPath },
    { workspaceRoot: OTHER, databasePath: path.join(ROOT, 'db.sqlite'), pythonExecutable: process.execPath },
    { workspaceRoot: ROOT, databasePath: ROOT, pythonExecutable: process.execPath },
  ]
  for (const config of badConfigs) {
    assert.throws(() => applyTopicBinding(ctx, config), `非法配置必须失败关闭：${JSON.stringify(config)}`)
  }
  assert.equal(provided.length, 0, '配置不合法时一次都不能 provide（不建替代服务）')
})

test('topic-binding provider 正例：合法显式配置只 provide 一次，服务冻结且只含 boundTopics（就是 reader）', () => {
  const provided = []
  const ctx = { provide: (name, service) => provided.push({ name, service }) }
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'r88-binding-ws-'))
  try {
    const databasePath = path.join(workspaceRoot, 'topics.sqlite')
    assert.doesNotThrow(() => applyTopicBinding(ctx, { workspaceRoot, databasePath, pythonExecutable: process.execPath }))
    assert.equal(provided.length, 1)
    assert.equal(provided[0].name, 'topicBinding')
    const service = provided[0].service
    assert.ok(Object.isFrozen(service), '服务必须冻结（不给人改方法）')
    assert.deepEqual(Object.keys(service), ['boundTopics'])
    assert.equal(typeof service.boundTopics, 'function')
    assert.equal(service.boundTopics.length, 2, 'boundTopics(root, sessionId) 两个参数')
  } finally {
    fs.rmSync(workspaceRoot, { recursive: true, force: true })
  }
})

// ═════════════════════════════ 7. 配置生成器：保留显式参数、默认关闭 ═════════════════════════════
test('生成器：goal-observer 的 mode / provider+model / questionHandoff 显式工作区原样保留，转交默认关闭', () => {
  const workspaceRoot = path.resolve('__fixture__', 'workspace')
  const result = runGenerator({
    workspace: workspaceRoot,
    plugins: {
      'goal-observer': {
        enabled: true,
        mode: 'stateless',
        observeOnly: true,
        provider: 'fake-provider',
        model: 'fake-model',
        questionHandoff: { workspaceRoot, bindingService: 'topicBinding' },
      },
    },
  }, ['--only', 'goal-observer'])
  assert.equal(result.status, 0, result.stderr)
  const out = result.stdout
  assert.match(out, /^\s*mode: 'stateless'$/m, 'mode 必须原样保留')
  assert.match(out, /^\s*observeOnly: true$/m, 'observeOnly 必须原样保留')
  assert.match(out, /^\s*provider: 'fake-provider'$/m)
  assert.match(out, /^\s*model: 'fake-model'$/m)
  assert.match(out, /^\s*questionHandoff:$/m)
  // questionHandoff.enabled 缺省 false：⛔ 生成器不替用户启用转交。
  assert.match(out, /^\s*enabled: false$/m)
  assert.match(out, /^\s*bindingService: 'topicBinding'$/m)
  assert.ok(out.includes(workspaceRoot), 'questionHandoff.workspaceRoot 必须写成显式工作区')

  // 反例：显式 enabled:true 才写成 true；workspaceRoot 与 deployment.workspace 不同则报错（⛔ 不静默改写）。
  const enabled = runGenerator({
    workspace: workspaceRoot,
    plugins: { 'goal-observer': { questionHandoff: { enabled: true, workspaceRoot } } },
  }, ['--only', 'goal-observer'])
  assert.equal(enabled.status, 0, enabled.stderr)
  assert.match(enabled.stdout, /^\s*enabled: true$/m, '显式开启必须保留')
  const mismatch = runGenerator({
    workspace: workspaceRoot,
    plugins: { 'goal-observer': { questionHandoff: { workspaceRoot: path.resolve('__fixture__', 'other') } } },
  }, ['--only', 'goal-observer'])
  assert.equal(mismatch.status, 1, '显式工作区与 deployment.workspace 不一致必须报错')
  assert.match(mismatch.stderr, /questionHandoff\.workspaceRoot/)
  assert.equal(mismatch.stdout.trim(), '', '被拒时不得输出生成物')
})

test('生成器：question-handoff 与 topic-binding 条目默认关闭；topic-binding 缺显式绝对路径直接拒绝', () => {
  const workspaceRoot = path.resolve('__fixture__', 'workspace')
  const base = { workspace: workspaceRoot, plugins: { 'topic-binding': {} } }
  const missing = runGenerator(base, ['--only', 'topic-binding'])
  assert.equal(missing.status, 1, `缺路径必须拒绝，实际 ${missing.status}`)
  assert.match(missing.stderr, /topic-binding\.workspaceRoot 必填/)
  assert.equal(missing.stdout.trim(), '')

  const ok = runGenerator({
    workspace: workspaceRoot,
    plugins: {
      'topic-binding': {
        pluginPath: path.resolve(HERE, '..', 'topic-binding'),
        workspaceRoot,
        databasePath: path.join(workspaceRoot, 'topics.sqlite'),
        pythonExecutable: process.execPath,
      },
    },
  }, ['--only', 'topic-binding'])
  assert.equal(ok.status, 0, ok.stderr)
  assert.match(ok.stdout, /disabled: true/, '出厂必须 disabled（不替用户打开只读 provider）')
  assert.match(ok.stdout, /topic-binding\/index\.mjs/, '目录 pluginPath 要补 index.mjs')
  assert.match(ok.stdout, /^\s*pythonExecutable: /m, '三项路径都要写进配置')
})
