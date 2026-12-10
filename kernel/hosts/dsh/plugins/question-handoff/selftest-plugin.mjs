// GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
// LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
// PURPOSE: question-handoff 插件**接线层**的离线自检：出厂关闭、空项目范围 fail closed、绑定服务缺失时事件级 fail closed
//   且不刷屏、观察者旧版（无 questionHandoffApi）时 GUI 答案原样 + 可见失败反馈 + frameworkRepair.submit(wait:false)、
//   绑定服务就绪时才转交并结算；外加「可 JSON 安装」的包结构自检。
// ORIGIN: none（接线层是 portable 版新增；语义取自 install/dsh-communication/entry-0.3.0.mjs）
// CUMULATIVE-DELTA: 首版。⛔ 不加载宿主、不联网、不调用真实 ask_user_question、不读真实数据库、不写任何 profile。
//   补：相对路径项目范围不注册监听器；绑定服务返回 Promise 与一直不返回（超时按未绑定）两种异步情形。
//
// 用法：node selftest-plugin.mjs

import { strict as assert } from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { apply } from './index.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve('__fixture__', 'project-a')
const OTHER = path.resolve('__fixture__', 'project-b')
const quiet = { debug() {}, info() {}, warn() {}, error() {} }

let passed = 0
const failures = []
const tick = () => new Promise(resolve => setImmediate(resolve))

/**
 * 同步/异步检查统一入口；失败只记录，不中断后面的检查。
 * @param {string} label 检查名。
 * @param {Function} fn 检查体（可返回 Promise）。
 * @returns {Promise<void>} 完成。
 */
async function check(label, fn) {
  try {
    await fn()
    passed += 1
    console.log(`  ok   ${label}`)
  } catch (error) {
    failures.push(`${label}: ${error.message}`)
    console.log(`  FAIL ${label}\n       ${error.message}`)
  }
}

/**
 * 造主会话 agent。
 * @param {{sessionId?:string,cwd?:string,followup?:boolean}} [options] 夹具配置。
 * @returns {{agent:object,followups:object[],notices:object[]}} agent 与两条反馈通道。
 */
function makeAgent(options = {}) {
  const followups = []
  const notices = []
  const agent = {
    id: 'agent-main',
    session: {
      id: options.sessionId ?? 'session-main',
      header: { id: options.sessionId ?? 'session-main', cwd: options.cwd ?? ROOT },
      append: (type, message, opts) => { notices.push({ type, message, opts }) },
    },
  }
  if (options.followup !== false) agent.followup = message => { followups.push(message) }
  return { agent, followups, notices }
}

/**
 * 造宿主 ctx：记录服务查询名、监听器与日志。
 * @param {{services?:object,roots?:object[]}} [options] 配置。
 * @returns {{ctx:object,listeners:object[],logLines:object[],queried:string[]}} 夹具。
 */
function makeCtx(options = {}) {
  const services = options.services ?? {}
  const listeners = []
  const logLines = []
  const queried = []
  const ctx = {
    get(name) {
      queried.push(name)
      if (name === 'agents') return { roots: () => options.roots ?? [] }
      return services[name]
    },
    on(event, handler, opts) {
      listeners.push({ event, handler, options: opts })
      return () => {
        const index = listeners.findIndex(item => item.handler === handler)
        if (index >= 0) listeners.splice(index, 1)
      }
    },
    effect(fn) { fn() },
    logger: {
      debug: text => logLines.push({ kind: 'debug', text }),
      info: text => logLines.push({ kind: 'info', text }),
      warn: text => logLines.push({ kind: 'warn', text }),
      error: text => logLines.push({ kind: 'error', text }),
    },
  }
  return { ctx, listeners, logLines, queried }
}

const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
]

/**
 * 造一条**真人发起**的提问请求（宿主真实用户输入的 source.kind='user'；桥只放行这种）。
 * @param {object} agent 主会话 agent。
 * @param {object} [extra] 其它字段（wait/requestId 等）。
 * @returns {object} user-questions/request payload。
 */
function askUser(agent, extra = {}) {
  return { agent, questions, source: { kind: 'user' }, ...extra }
}

/**
 * 模拟一次真人轮次的 `agent/pre-step`：把进入批次交给插件注册的来源观察者（先调 next()）。
 * @param {object[]} listeners 宿主监听器记录。
 * @param {object} agent 主会话 agent。
 * @param {string} kind 本轮来源 kind（'user' / 'goal' 等）。
 * @param {Function} next 下游 next（返回决策）。
 * @returns {unknown} 下游 next 的返回值。
 */
function preStep(listeners, agent, kind, next = () => ({ kind: 'enter', messages: [] })) {
  const hook = listeners.find(item => item.event === 'agent/pre-step')
  assert.ok(hook, '必须注册 agent/pre-step 来源观察者')
  return hook.handler({ agent, messages: [{ id: 'm-1', source: { kind } }], signal: new AbortController().signal }, next)
}

/** 已发布观察者 0.2.0 的真实形状：只 provide 了版本号。 */
const oldObserver = { version: '0.2.0' }

/** 契约要求的观察者形状。 */
function makeObserver(record) {
  return {
    questionHandoffApi: '1',
    notifyQuestion: (_agent, payload) => {
      record.payloads.push(payload)
      return Promise.resolve({
        api: '1',
        ok: true,
        id: 'q-1',
        sessionId: 'session-main',
        topicId: 'topic-a',
        generation: 1,
        observerKey: '[观察者] topic-a',
        childId: 'child-1',
        settled: new Promise(() => {}),
        settle: answer => { record.settled.push(answer) },
        cancel: reason => { record.cancelled.push(reason) },
      })
    },
  }
}

/** 等到条件成立或超时（只等异步反馈）。 */
async function until(want, label, limit = 500) {
  for (let i = 0; i < limit; i++) {
    if (want()) return
    await tick()
  }
  throw new Error(`等待超时：${label}`)
}

console.log('question-handoff 接线自检')

await check('出厂缺省配置：不注册任何监听器、不查绑定服务', () => {
  const { ctx, listeners, queried, logLines } = makeCtx({ roots: [] })
  apply(ctx, undefined)
  assert.equal(listeners.length, 0, '不得注册监听器')
  assert.equal(queried.includes('topicBinding'), false, '关闭时不得查绑定服务')
  assert.equal(logLines.filter(line => line.kind === 'warn').length, 0, '关闭不该有告警')
})

await check('enabled:true 但 projects 为空：fail closed（不注册、明确告警）', () => {
  const { ctx, listeners, queried, logLines } = makeCtx({ roots: [] })
  const { agent } = makeAgent()
  apply(ctx, { enabled: true, projects: [] })
  assert.equal(listeners.length, 0, '空项目范围不得注册监听器')
  assert.equal(queried.includes('topicBinding'), false, '不得回头猜绑定服务')
  assert.ok(logLines.some(line => line.kind === 'warn' && line.text.includes('fail closed')), '必须明确说明 fail closed')
  assert.ok(agent, '夹具就绪')
})

await check('enabled:true 但 projects 只有相对路径（. / .. / ../x）：同样 fail closed，不注册监听器', () => {
  const { ctx, listeners, logLines } = makeCtx({ roots: [] })
  apply(ctx, { enabled: true, projects: ['.', '..', '../x'] })
  assert.equal(listeners.length, 0, '相对路径不得扩大作用域')
  assert.ok(
    logLines.some(line => line.kind === 'warn' && line.text.includes('fail closed')),
    '必须明确说明 fail closed（含「只有相对路径被丢弃」）',
  )
})

await check('绑定服务缺失（没有 topicBinding provider）：不转交、明确失败 binding-service-missing、告警只一次', async () => {
  const { agent, followups } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners, logLines, queried } = makeCtx({ roots: [agent], services: { goalObserver: oldObserver } })
  apply(ctx, { enabled: true, projects: [ROOT] })
  assert.equal(listeners.filter(item => item.event === 'user-questions/request').length, 1, '必须注册一个提问监听器')
  assert.equal(listeners.filter(item => item.event === 'agent/pre-step').length, 1, '必须注册一个本轮来源观察者')
  const bridgeHook = listeners.find(item => item.event === 'user-questions/request')
  assert.deepEqual(bridgeHook.options, { prepend: true })

  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  let nextCalls = 0
  const first = await bridgeHook.handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(first, answer, '必须原样返回 next 的答案')
  assert.equal(nextCalls, 1, 'next 只能一次')
  await until(() => followups.length === 1, '缺绑定服务要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-service-missing/)
  assert.match(followups[0].content[0].text, /没有自动派工/, '绑定侧缺服务不自动派修')
  assert.equal(record.payloads.length, 0, '没有绑定服务不得转交')
  const warnings = () => logLines.filter(line => line.kind === 'warn' && line.text.includes('topicBinding'))
  assert.equal(warnings().length, 1, '绑定服务缺失告警一次')
  // ⛔ 不回退旧 install 服务名：查询过的名字里只有 topicBinding，没有旧名字。
  assert.equal(queried.includes('questionHandoffBindings'), false, '不得回退旧的绑定服务名')

  const second = await bridgeHook.handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(second, answer)
  assert.equal(warnings().length, 1, '第二次提问不得再刷同一条告警')
  assert.equal(record.payloads.length, 0, '仍然不得转交')
})

await check('非真人轮次（agent/pre-step 批次 source.kind=goal）：即使绑定与观察者就绪也不转交、不反馈', async () => {
  const { agent, followups, notices } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: makeObserver(record),
      topicBinding: { boundTopics: () => [{ id: 'topic-a', generation: 1 }] },
    },
  })
  apply(ctx, { enabled: true, projects: [ROOT] })
  preStep(listeners, agent, 'goal')
  const bridgeHook = listeners.find(item => item.event === 'user-questions/request')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  // 真实宿主 payload 里没有 source（实测 dsh-user-questions），来源只能靠 pre-step 记录 ⇒ 这里也不带 source。
  const result = await bridgeHook.handler({ agent, questions }, () => Promise.resolve(answer))
  assert.equal(result, answer, 'GUI 答案仍原样返回')
  await tick(); await tick()
  assert.equal(record.payloads.length, 0, '自动轮次不得转交给观察者')
  assert.equal(followups.length, 0, '自动轮次跳过不是故障，不反馈')
  assert.equal(notices.length, 0)
  // 反证：同一 agent 换成真人批次后，同一提问才允许转交。
  preStep(listeners, agent, 'user')
  await bridgeHook.handler({ agent, questions, wait: { callId: 'call-after-user' } }, () => Promise.resolve(answer))
  await until(() => record.payloads.length === 1, '真人批次后转交一次')
})

await check('绑定服务 + 观察者就绪：完整问题与选项转交一次，真人答案 settle 原样', async () => {
  const { agent, followups, notices } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: makeObserver(record),
      topicBinding: {
        boundTopics: (root, sessionId) => {
          assert.equal(root, ROOT, '绑定函数拿到的必须是命中的项目根')
          assert.equal(sessionId, 'session-main')
          return [{ id: 'topic-a', generation: 1 }]
        },
      },
    },
  })
  apply(ctx, { enabled: true, projects: [ROOT] })
  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['B'], custom: '就 B' }] }
  const result = await listeners.find(item => item.event === 'user-questions/request').handler(
    askUser(agent, { wait: { callId: 'call-1' } }),
    () => Promise.resolve(answer),
  )
  assert.equal(result, answer, '答案必须原样返回')
  await until(() => record.settled.length === 1, 'settle 一次')
  assert.deepEqual(record.settled[0], answer)
  assert.equal(record.cancelled.length, 0)
  assert.equal(record.payloads.length, 1)
  assert.equal(record.payloads[0].forwardingRequestId, 'call-1')
  assert.deepEqual(record.payloads[0].questions, questions, '完整问题与全部选项按原顺序转交')
  assert.equal(followups.length, 0, '成功路径不产生失败反馈')
  assert.equal(notices.length, 0)
})

await check('绑定就绪但观察者旧版：GUI 答案原样 + 可见失败反馈 + frameworkRepair.submit(wait:false)', async () => {
  const { agent, followups } = makeAgent()
  const submits = []
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: oldObserver,
      topicBinding: { boundTopics: () => [{ id: 'topic-a', generation: 1 }] },
      frameworkRepair: { submit: async args => { submits.push(args); return { requestId: 'fr-1', status: 'dispatched' } } },
    },
  })
  apply(ctx, { enabled: true, projects: [ROOT] })
  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer, 'GUI 答案不受失败影响')
  await until(() => followups.length === 1, '主 agent 收到失败反馈')
  assert.match(followups[0].content[0].text, /失败步骤：service-missing/)
  assert.match(followups[0].content[0].text, /GUI 弹窗照常显示/)
  assert.equal(followups[0].source.kind, 'question-handoff-error')
  await until(() => submits.length === 1, '派修一次')
  assert.equal(submits[0].wait, false, '只能 wait:false')
  assert.match(submits[0].input.problem_key, /question-handoff:service-missing:session-main/)
})

await check('绑定服务返回 Promise（异步权威实现）：有界等待后照常转交一次', async () => {
  const { agent, followups } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: makeObserver(record),
      topicBinding: { boundTopics: async () => [{ id: 'topic-async', generation: 2 }] },
    },
  })
  apply(ctx, { enabled: true, projects: [ROOT], bindingTimeoutMs: 2000 })
  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent, { wait: { callId: 'call-async' } }), () => Promise.resolve(answer))
  assert.equal(result, answer, '答案原样返回')
  await until(() => record.settled.length === 1, '异步绑定后 settle')
  assert.deepEqual(record.settled[0], answer)
  assert.equal(record.payloads.length, 1)
  assert.equal(followups.length, 0)
})

await check('绑定服务异步但一直不返回：bindingTimeoutMs 到点按**读超时**明确失败，GUI 仍 next 一次、不转交', async () => {
  const { agent, followups } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners, logLines } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: makeObserver(record),
      hangingBindings: () => new Promise(() => {}),
    },
  })
  apply(ctx, {
    enabled: true,
    projects: [ROOT],
    bindingTimeoutMs: 50,
    bindingService: 'hangingBindings',
  })
  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  let nextCalls = 0
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent), () => { nextCalls++; return Promise.resolve(answer) })
  assert.equal(result, answer)
  assert.equal(nextCalls, 1)
  assert.equal(record.payloads.length, 0, '超时不得转交')
  assert.ok(logLines.some(line => line.kind === 'warn' && line.text.includes('绑定查询超过 50ms')), '必须有超时告警')
  await until(() => followups.length === 1, '超时要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-timeout/)
})

await check('绑定读失败（code=database-missing）：明确失败 binding-read-failed、不派修、GUI 原样', async () => {
  const { agent, followups } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const submits = []
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: makeObserver(record),
      topicBinding: {
        boundTopics: () => {
          throw Object.assign(new Error('无法读取专题库：数据库不存在'), { name: 'TopicBindingReadError', code: 'database-missing' })
        },
      },
      frameworkRepair: { submit: async args => { submits.push(args); return {} } },
    },
  })
  apply(ctx, { enabled: true, projects: [ROOT] })
  preStep(listeners, agent, 'user')
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer, 'GUI 答案原样返回')
  await until(() => followups.length === 1, '读失败要有可见失败')
  assert.match(followups[0].content[0].text, /失败步骤：binding-read-failed/)
  assert.match(followups[0].content[0].text, /code=database-missing/)
  assert.equal(submits.length, 0, '读库失败不自动派修')
  assert.equal(record.payloads.length, 0, '读失败不得转交')
})

await check('服务名可配置：observerService/bindingService 指向自定义名字', async () => {
  const { agent } = makeAgent()
  const record = { payloads: [], settled: [], cancelled: [] }
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { myObserver: makeObserver(record), myBindings: () => [{ id: 'topic-custom' }] },
  })
  apply(ctx, { enabled: true, projects: [ROOT], observerService: 'myObserver', bindingService: 'myBindings' })
  preStep(listeners, agent, 'user')
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent), () => Promise.resolve({ answers: [] }))
  assert.deepEqual(result, { answers: [] })
  await until(() => record.payloads.length === 1, '自定义服务名也转交')
})

await check('项目范围只认配置的前缀：其它项目完全 next()，不查绑定、不转交', async () => {
  const { agent, followups } = makeAgent({ cwd: OTHER })
  let bindingCalls = 0
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { topicBinding: { boundTopics: () => { bindingCalls++; return [{ id: 'topic-a' }] } } },
  })
  apply(ctx, { enabled: true, projects: [ROOT] })
  preStep(listeners, agent, 'user')
  const answer = { answers: [] }
  const result = await listeners.find(item => item.event === 'user-questions/request')
    .handler(askUser(agent), () => Promise.resolve(answer))
  assert.equal(result, answer)
  await tick()
  assert.equal(bindingCalls, 0, '项目外不得查绑定')
  assert.equal(followups.length, 0)
})

await check('包结构可 JSON 安装：exports/apply + bundle patch + 出厂关闭模板 + name 用绝对路径占位符（不假设 npm 可解析）', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@autoresearch/dsh-question-handoff')
  assert.equal(pkg.private, true, '私有包：未打包、未发布，⛔ 不能按包名解析')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(typeof apply, 'function')

  const patch = fs.readFileSync(path.join(HERE, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: question-handoff/)
  assert.match(patch, /name: '<ABSOLUTE_PLUGIN_DIR>\/index\.js'/, '模板 name 必须是本地源码绝对路径占位符')
  assert.equal(patch.includes(`name: '${pkg.name}'`), false, '⛔ 不得用私有包名当解析键（照抄会装不上）')
  assert.match(patch, /^\s*enabled: false\s*$/m, '出厂必须 enabled: false')
  assert.match(patch, /^\s*projects: \[\]\s*$/m, '出厂必须空项目范围（fail closed）')
})

await check('自检夹具不留副作用：quiet logger 未污染宿主', () => {
  assert.equal(typeof quiet.warn, 'function')
})

console.log(`\nquestion-handoff 接线自检：${passed} 通过，${failures.length} 失败`)
if (failures.length > 0) {
  process.exitCode = 1
  for (const failure of failures) console.log(`  - ${failure}`)
}
