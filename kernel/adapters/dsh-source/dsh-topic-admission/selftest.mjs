// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 13:10 +08:00)
// LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 13:10 +08:00)
// PURPOSE: 假 ctx 离线自检 —— 覆盖 token/回环/来源、字段白名单、marker 边界、身份解析与每个 goal 状态分支。
// ORIGIN: none
// CUMULATIVE-DELTA: 首版；不连真实宿主、不读写真实会话，descriptor 写在系统临时目录。

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { apply, markerOf, sessionIdOf, settings, topicOf } from './index.js'

const PROJECT = process.platform === 'win32' ? '<LOCAL_ROOT>\\<WORKSPACE_NAME>' : '/work/<WORKSPACE_NAME>'
const CONFIG = { projectRoot: PROJECT, descriptorPath: process.platform === 'win32' ? 'C:\\tmp\\host.json' : '/tmp/host.json' }
const SESSION = 'session-<UUID>'
const OTHER_SESSION = 'session-<UUID>'
const TOPIC = 'combo-optimize'

const results = []
const createdDirs = []
function test(label, fn) {
  results.push({ label, fn })
}

function goalView(state) {
  if (!state) return undefined
  return {
    id: state.goal.id,
    revision: state.goal.revision,
    objective: state.goal.objective,
    phase: state.goal.phase,
    activation: state.activation,
    roundsStarted: state.roundsStarted,
    maxGoalRounds: state.goal.maxGoalRounds,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }
}

function makeCtx() {
  const agents = new Map()
  const goals = new Map()
  const routes = new Map()
  const services = new Map()
  const disposers = []
  const counters = { create: 0 }
  let seq = 0
  let readFailure
  const ctx = {
    agents: { get: (id) => agents.get(id) },
    goals: {
      get(agent) {
        if (readFailure !== undefined) throw new Error(readFailure)
        return goalView(goals.get(agent.id))
      },
      create(agent, request) {
        counters.create += 1
        const existing = goals.get(agent.id)
        if (existing !== undefined && existing.goal.phase !== 'complete') throw new Error(`goal "${existing.goal.id}" already exists`)
        const now = Date.now()
        const state = {
          goal: {
            id: `goal-${++seq}`,
            revision: 1,
            objective: request.objective.trim(),
            phase: 'active',
            maxGoalRounds: request.maxGoalRounds,
          },
          roundsStarted: 0,
          activation: 'armed',
          createdAt: now,
          updatedAt: now,
        }
        goals.set(agent.id, state)
        return goalView(state)
      },
    },
    webServer: {
      port: 19387,
      register(route) {
        routes.set(route.path, route)
        return () => routes.delete(route.path)
      },
    },
    provide(name, value) {
      services.set(name, value)
    },
    effect(fn) {
      const disposer = fn()
      if (typeof disposer === 'function') disposers.push(disposer)
    },
    logger: { info() {}, warn() {} },
  }
  return {
    ctx,
    agents,
    goals,
    routes,
    services,
    counters,
    addAgent(id = SESSION, cwd = PROJECT) {
      const agent = { id, session: { header: { cwd, id } } }
      agents.set(id, agent)
      return agent
    },
    state(id = SESSION) {
      return goals.get(id)
    },
    failReads(message) {
      readFailure = message
    },
    shutdown() {
      return Promise.all(disposers.map((disposer) => disposer()))
    },
  }
}

function request({ method = 'POST', path = '/topic-admission/ensure-goal', headers = {}, body, remote = '127.0.0.1' }) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)
  return {
    method,
    url: path,
    headers,
    socket: { remoteAddress: remote },
    async *[Symbol.asyncIterator]() {
      if (text.length > 0) yield Buffer.from(text)
    },
  }
}

function response() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      res.headers[name.toLowerCase()] = value
    },
    end(body) {
      res.body = body
    },
  }
  res.json = () => JSON.parse(res.body)
  return res
}

async function call(harness, options, token) {
  const route = harness.routes.get('/topic-admission')
  assert.ok(route, '路由未注册')
  const req = request(options)
  if (token !== undefined && options.headers?.authorization === undefined) {
    req.headers = { ...req.headers, authorization: `Bearer ${token}` }
  }
  const res = response()
  await route.handler(req, res)
  return res
}

async function boot(agentKey = SESSION, cwd = PROJECT) {
  const directory = await mkdtemp(join(tmpdir(), 'topic-admission-selftest-'))
  createdDirs.push(directory)
  const descriptorPath = join(directory, 'host.json')
  const harness = makeCtx()
  harness.addAgent(agentKey, cwd)
  await apply(harness.ctx, { projectRoot: PROJECT, descriptorPath })
  const descriptor = JSON.parse(await readFile(descriptorPath, 'utf8'))
  return { harness, descriptorPath, descriptor }
}

const marker = `[观察者] 专题：${TOPIC}。`
const objectiveOf = (topic = TOPIC) => `${markerOf(topic, settings(CONFIG))}把这一轮的假设台账补齐，并写清停止条件。`

test('settings 拒绝相对 projectRoot', () => {
  assert.throws(() => settings({ projectRoot: 'relative/path', descriptorPath: 'C:\\tmp\\h.json' }), /绝对路径/)
})

test('settings 拒绝非对象', () => {
  assert.throws(() => settings(null), /必须是对象/)
})

test('apply 写入 descriptor（protocol/endpoint/token/projectRoot）', async () => {
  const { harness, descriptor, descriptorPath } = await boot()
  assert.equal(descriptor.protocol, 1)
  assert.equal(descriptor.endpoint, 'http://127.0.0.1:19387/topic-admission')
  assert.equal(typeof descriptor.token, 'string')
  assert.ok(descriptor.token.length >= 32)
  assert.equal(descriptor.projectRoot, PROJECT)
  assert.ok(typeof descriptor.createdAt === 'string')
  assert.ok(descriptorPath.length > 0)
  await harness.shutdown()
})

test('marker 用中文句号做边界，abc 与 abc-def 不混淆', () => {
  const config = settings(CONFIG)
  assert.equal(topicOf(markerOf('abc', config), config), 'abc')
  assert.equal(topicOf(markerOf('abc-def', config), config), 'abc-def')
  assert.equal(topicOf(`${markerOf('abc', config)}尾巴`, config), 'abc')
  assert.equal(topicOf('[观察者] 专题：abc没有句号', config), undefined)
})

test('session id 归一化：裸 uuid 补 session- 前缀', () => {
  assert.equal(sessionIdOf('<UUID>'), SESSION)
  assert.equal(sessionIdOf(SESSION), SESSION)
  assert.equal(sessionIdOf('bad id'), undefined)
})

test('health：带 token 200', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, { method: 'GET', path: '/topic-admission/health' }, descriptor.token)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().ok, true)
  assert.equal(res.json().port ?? res.json().pid > 0, true)
  await harness.shutdown()
})

test('health：缺 token 401', async () => {
  const { harness } = await boot()
  const res = await call(harness, { method: 'GET', path: '/topic-admission/health' })
  assert.equal(res.statusCode, 401)
  assert.equal(res.json().code, 'unauthorized')
  await harness.shutdown()
})

test('health：错 token 401', async () => {
  const { harness } = await boot()
  const res = await call(harness, { method: 'GET', path: '/topic-admission/health' }, 'wrong-token-value-1234567890')
  assert.equal(res.statusCode, 401)
  await harness.shutdown()
})

test('非回环地址 403', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, { method: 'GET', path: '/topic-admission/health', remote: '10.0.0.9' }, descriptor.token)
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().code, 'non-loopback')
  await harness.shutdown()
})

test('浏览器 Origin 403', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'GET',
    path: '/topic-admission/health',
    headers: { origin: 'http://127.0.0.1:19387' },
  }, descriptor.token)
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().code, 'origin-forbidden')
  await harness.shutdown()
})

test('未知子路径 404', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, { method: 'POST', path: '/topic-admission/nope' }, descriptor.token)
  assert.equal(res.statusCode, 404)
  await harness.shutdown()
})

test('GET ensure-goal 405', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, { method: 'GET', path: '/topic-admission/ensure-goal' }, descriptor.token)
  assert.equal(res.statusCode, 405)
  await harness.shutdown()
})

test('非 JSON content-type 415', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: '{}',
  }, descriptor.token)
  assert.equal(res.statusCode, 415)
  await harness.shutdown()
})

test('坏 JSON 400', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{oops',
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  await harness.shutdown()
})

test('缺 topic 400', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  await harness.shutdown()
})

test('topic 非法字符 400', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: 'bad topic', objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  await harness.shutdown()
})

test('objective 缺规范 marker 400', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: '[观察者] 专题：别的。' },
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  assert.match(res.json().message, /规范标记/)
  await harness.shutdown()
})

test('请求 projectRoot 不一致 403', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf(), projectRoot: PROJECT + sep + 'elsewhere' },
  }, descriptor.token)
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().code, 'project-mismatch')
  await harness.shutdown()
})

test('session 不活 409', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: OTHER_SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'session-not-live')
  await harness.shutdown()
})

test('裸 uuid 注册键：带前缀请求命中，并回传注册表精确 id', async () => {
  const bare = '<UUID>'
  const { harness, descriptor } = await boot(bare)
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: `session-${bare}`, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().action, 'created')
  assert.equal(res.json().session, bare)
  await harness.shutdown()
})

test('带前缀注册键：裸 uuid 请求也命中', async () => {
  const { harness, descriptor } = await boot(SESSION)
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION.replace(/^session-/, ''), topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().session, SESSION)
  await harness.shutdown()
})

test('会话 cwd 不是 projectRoot 403', async () => {
  const { harness, descriptor } = await boot()
  harness.agents.get(SESSION).session.header.cwd = 'C:\\somewhere\\else'
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 403)
  assert.equal(res.json().code, 'project-mismatch')
  await harness.shutdown()
})

test('无 goal：创建并回读 armed（默认 20 轮）', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.ok, true)
  assert.equal(body.action, 'created')
  assert.equal(body.session, SESSION)
  assert.equal(body.topic, TOPIC)
  assert.equal(body.goal.phase, 'active')
  assert.equal(body.goal.activation, 'armed')
  assert.equal(body.goal.roundsStarted, 0)
  assert.equal(body.goal.maxGoalRounds, 20)
  assert.ok(body.goal.objective.startsWith(marker))
  await harness.shutdown()
})

test('未知字段一律拒绝（不做隐含授权）', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf(), maxGoalRounds: 999 },
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  assert.match(res.json().message, /未声明的字段/)
  await harness.shutdown()
})

test('session 不是完整 uuid：400', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: 'session-abc123', topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 400)
  await harness.shutdown()
})

test('同 marker 且 armed：沿用不重复创建', async () => {
  const { harness, descriptor } = await boot()
  const headers = { 'content-type': 'application/json' }
  const first = await call(harness, { method: 'POST', headers, body: { session: SESSION, topic: TOPIC, objective: objectiveOf() } }, descriptor.token)
  const second = await call(harness, { method: 'POST', headers, body: { session: SESSION, topic: TOPIC, objective: objectiveOf() } }, descriptor.token)
  assert.equal(first.json().action, 'created')
  assert.equal(second.json().action, 'reused')
  assert.equal(second.json().goal.id, first.json().goal.id)
  assert.equal(harness.counters.create, 1)
  await harness.shutdown()
})

test('别的专题占用：409 goal-conflict，不覆盖', async () => {
  const { harness, descriptor } = await boot()
  const headers = { 'content-type': 'application/json' }
  await call(harness, { method: 'POST', headers, body: { session: SESSION, topic: TOPIC, objective: objectiveOf() } }, descriptor.token)
  const res = await call(harness, {
    method: 'POST',
    headers,
    body: { session: SESSION, topic: 'sampling-params', objective: objectiveOf('sampling-params') },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'goal-conflict')
  assert.equal(harness.state().goal.objective.startsWith(marker), true)
  await harness.shutdown()
})

test('paused：409 goal-paused', async () => {
  const { harness, descriptor } = await boot()
  harness.goals.set(SESSION, {
    goal: { id: 'goal-x', revision: 2, objective: objectiveOf(), phase: 'paused', maxGoalRounds: 10 },
    roundsStarted: 3,
    activation: 'disarmed',
    createdAt: 1,
    updatedAt: 2,
  })
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'goal-paused')
  await harness.shutdown()
})

test('blocked：409 goal-blocked', async () => {
  const { harness, descriptor } = await boot()
  harness.goals.set(SESSION, {
    goal: { id: 'goal-x', revision: 2, objective: objectiveOf(), phase: 'blocked', maxGoalRounds: 10 },
    roundsStarted: 3,
    activation: 'disarmed',
    createdAt: 1,
    updatedAt: 2,
  })
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'goal-blocked')
  await harness.shutdown()
})

test('active 但 disarmed：409 goal-disarmed，不擅自恢复', async () => {
  const { harness, descriptor } = await boot()
  harness.goals.set(SESSION, {
    goal: { id: 'goal-x', revision: 2, objective: objectiveOf(), phase: 'active', maxGoalRounds: 10 },
    roundsStarted: 3,
    activation: 'disarmed',
    createdAt: 1,
    updatedAt: 2,
  })
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'goal-disarmed')
  assert.equal(harness.state().activation, 'disarmed')
  await harness.shutdown()
})

test('额度耗尽：409 goal-budget-exhausted', async () => {
  const { harness, descriptor } = await boot()
  harness.goals.set(SESSION, {
    goal: { id: 'goal-x', revision: 2, objective: objectiveOf(), phase: 'active', maxGoalRounds: 5 },
    roundsStarted: 5,
    activation: 'armed',
    createdAt: 1,
    updatedAt: 2,
  })
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 409)
  assert.equal(res.json().code, 'goal-budget-exhausted')
  await harness.shutdown()
})

test('已完成 goal：允许被新 goal 替换', async () => {
  const { harness, descriptor } = await boot()
  harness.goals.set(SESSION, {
    goal: { id: 'goal-old', revision: 4, objective: objectiveOf(), phase: 'complete', maxGoalRounds: 5 },
    roundsStarted: 2,
    activation: 'disarmed',
    createdAt: 1,
    updatedAt: 2,
  })
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().action, 'created')
  assert.notEqual(res.json().goal.id, 'goal-old')
  await harness.shutdown()
})

test('创建后回读不一致：500 readback-mismatch', async () => {
  const { harness, descriptor } = await boot()
  const originalCreate = harness.ctx.goals.create
  harness.ctx.goals.create = (agent, req) => {
    const view = originalCreate(agent, req)
    harness.state().activation = 'disarmed'
    return view
  }
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 500)
  assert.equal(res.json().code, 'readback-mismatch')
  await harness.shutdown()
})

test('goal 状态读取失败：500 goal-state-unavailable', async () => {
  const { harness, descriptor } = await boot()
  harness.failReads('projection broken')
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: { session: SESSION, topic: TOPIC, objective: objectiveOf() },
  }, descriptor.token)
  assert.equal(res.statusCode, 500)
  assert.equal(res.json().code, 'goal-state-unavailable')
  await harness.shutdown()
})

test('请求体过大 413', async () => {
  const { harness, descriptor } = await boot()
  const res = await call(harness, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session: SESSION, topic: TOPIC, objective: objectiveOf() + 'x'.repeat(70000) }),
  }, descriptor.token)
  assert.equal(res.statusCode, 413)
  await harness.shutdown()
})

test('认证只信内存 token：descriptor 被改也不放行新 token', async () => {
  const { harness, descriptorPath, descriptor } = await boot()
  await writeFile(descriptorPath, JSON.stringify({ ...descriptor, token: 'rotated-token-value-1234567890' }), 'utf8')
  const ok = await call(harness, { method: 'GET', path: '/topic-admission/health' }, descriptor.token)
  const bad = await call(harness, { method: 'GET', path: '/topic-admission/health' }, 'rotated-token-value-1234567890')
  assert.equal(ok.statusCode, 200)
  assert.equal(bad.statusCode, 401)
  await harness.shutdown()
})

test('卸载只删自己 token 的 descriptor', async () => {
  const first = await boot()
  await first.harness.shutdown()
  await assert.rejects(readFile(first.descriptorPath, 'utf8'))

  const second = await boot()
  await writeFile(second.descriptorPath, JSON.stringify({ ...second.descriptor, token: 'another-instance-token-123456' }), 'utf8')
  await second.harness.shutdown()
  const kept = JSON.parse(await readFile(second.descriptorPath, 'utf8'))
  assert.equal(kept.token, 'another-instance-token-123456')
  await rm(second.descriptorPath, { force: true })
})

test('卸载后路由被移除', async () => {
  const { harness } = await boot()
  assert.ok(harness.routes.get('/topic-admission'))
  await harness.shutdown()
  assert.equal(harness.routes.get('/topic-admission'), undefined)
})

test('expose topicAdmission 服务供进程内调用', async () => {
  const { harness } = await boot()
  const service = harness.services.get('topicAdmission')
  assert.ok(service)
  assert.equal(service.protocol, 1)
  assert.equal(typeof service.ensureGoal, 'function')
  await harness.shutdown()
})

let passed = 0
for (const { label, fn } of results) {
  try {
    await fn()
    passed += 1
    console.log(`ok ${passed} - ${label}`)
  } catch (error) {
    console.error(`FAIL - ${label}`)
    console.error(error)
    process.exitCode = 1
  }
}
console.log(`PASS ${passed}/${results.length}`)
for (const directory of createdDirs) await rm(directory, { recursive: true, force: true })
if (passed !== results.length) process.exitCode = 1
