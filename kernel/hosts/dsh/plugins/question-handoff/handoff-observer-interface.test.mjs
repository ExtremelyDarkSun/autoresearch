// GENERATED-BY: DSH 子 agent（r281 handoff-repro，2026-12-11 +08:00，`Get-Date` 实测）
// LAST-EDIT: 2026-12-11：首版。本文件只新增测试，不改任何产品源码。
// PURPOSE: 提问转交桥 ↔ 观察者接口的**实际入口**接口集成复现（正反例）：真实 `question-handoff` 的 `apply(ctx, config)`
//          → 真实 `user-questions/request` 钩子 → 真实 `goalObserver.notifyQuestion`（goal-observer 的 provider，不是假服务）
//          → 真 wrapper/真池（假 SDK 当模型）→ 通知生成的发送进程 → GUI 回执结算。并复现「观察者向人提问」通道
//          的**严格回执事件与真人插话取消**（120s 起算/到期不由本文件验证，见 CUMULATIVE-DELTA ③ 与 BOUNDARY）。
// ORIGIN: r281 提问转交与观察者接口便携迁移表现复现。复用已有测试宿主夹具：`goal-observer/test-sim-host.mjs`
//          （模拟宿主契约）、`goal-observer/test-continuation-host.mjs`（假 SDK 续接接口）。夹具口径与
//          `question-handoff-provider.wrapper.test.mjs` / `tools/r98-observer-handoff-joint.test.mjs` 一致。
// CUMULATIVE-DELTA: 首版。四类覆盖：①正例全链一次转交 + 通知原文完整 + 答案原样 settle + 迟到回执不改写 +
//          同一 callId 复用同一回执且观测窗内无第二次通知；②反例「问题缺 id」与「观察者回执不是 ACK」都失败关闭：
//          GUI 答案照常原样返回、0 通知、观测窗内无重试、主 agent 收到点名步骤的可见失败；③真人答复优先（入队前已答）；
//          ④观察者自己的提问通道：严格回执**事件**（ok + exitCode=0 + messageId）落盘、真人插话即结束且不产生任何
//          许可/选项。⚠️ 120s 起算与到期**不在**本文件：本文件不注入假时钟、不推进时间，那条由既有
//          `goal-observer/ask-lifecycle.test.mjs` 的假时钟用例覆盖（本文件不复述、不重复实现）。
// BOUNDARY（⛔ 不冒充真机）：
//   · 本文件是**模拟宿主 + 假 SDK + 假发送器**：不证明真实 Cordis 装载、真实 SDK、真实模型、真实专题库、真实送达；
//   · 发送器 argv 断言只证明「本插件按契约生成了完整原文并 spawn 一次」，⛔ 不代表真人已收到/已读；
//   · 绑定查询是本地桩（`boundTopics` 返回合成行），⛔ 不读任何真实库、不写 profile、不联网；
//   · 「不重发/不重试」类断言只在各自 **观测窗**（`sleep` 毫秒数写在各处）内成立，⛔ 不证明永不重试。
import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'

import { apply as applyBridge } from './index.js'
import {
  apply as applyObserver,
  __setObserverContinuationFactory,
  __setObserverSpawn,
} from '../goal-observer/index.mjs'
import { createObserverContinuation } from '../goal-observer/observer-continuation.mjs'
import { createSimHost } from '../goal-observer/test-sim-host.mjs'
import { makeHost } from '../goal-observer/test-continuation-host.mjs'

const ROOTS = []
after(() => {
  for (const dir of ROOTS.splice(0)) {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(tmpdir()), '只清理本测试在系统临时目录下建的目录')
    assert.ok(path.basename(dir).startsWith('handoff-iface-'), `拒绝清理非本测试自建的目录：${dir}`)
    rmSync(dir, { recursive: true, force: true })
  }
  __setObserverSpawn(null)
  __setObserverContinuationFactory(null)
})

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function until(check, label, limit = 5000) {
  const started = Date.now()
  while (Date.now() - started < limit) {
    if (check()) return
    await sleep(5)
  }
  throw new Error(`等待超时：${label}`)
}
function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const SESSION_ID = 'session-main'
const TOPIC_ID = 'alpha'
const QUESTIONS = [
  { id: 'q1', question: '选哪个方案？', header: '选择', multiSelect: false, options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
  { id: 'q2', question: '还要一起做哪些？', multiSelect: true, options: [{ label: 'x', description: '先做 x' }, { label: 'y', description: '再做 y' }] },
]
const ACK = JSON.stringify({ received: { requestId: 'call-1', questionIds: QUESTIONS.map((item) => item.id), count: QUESTIONS.length } })

/** 假发送器：记录 argv，按需真实回一条两段式回执（外层 commit + 内层 message_id）。⛔ 不发任何东西。 */
function installFakeSender(sink, { autoReceipt = true } = {}) {
  __setObserverSpawn((file, argv, options) => {
    const record = { file, argv, options }
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.stdout.unref = () => {}
    child.stderr.unref = () => {}
    child.unref = () => {}
    record.child = child
    sink.push(record)
    if (autoReceipt) setImmediate(() => emitReceipt(child, `om_${sink.length}`))
    return child
  })
}

function emitReceipt(child, messageId) {
  const inner = JSON.stringify({ ok: true, data: { message_id: messageId } })
  child.stdout.emit('data', Buffer.from(JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: inner }), 'utf8'))
  child.emit('close', 0)
}

/**
 * 建一条「真实插件入口」链：真 question-handoff apply + 真 goal-observer apply（真 provider/真 wrapper/真池）
 * + 假 SDK + 假发送器 + 本地绑定桩。
 */
function buildChain({ mode = 'continuable' } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'handoff-iface-'))
  ROOTS.push(root)
  const host = makeHost()
  const sim = createSimHost({
    goal: { objective: `[观察者] 专题：${TOPIC_ID}。目标：接口复现`, phase: 'active', activation: 'armed', roundsStarted: 0 },
  })
  const agent = sim.createAgent({ id: SESSION_ID, provider: 'cfg-p', model: 'cfg-m' })
  agent.session.header = { id: SESSION_ID, cwd: root }

  const notifications = []
  const visibleFailures = []
  const questionHooks = []
  const receipts = []

  // 主 agent 可见失败：followup 优先（与产品同口径）。
  agent.followup = (message) => { visibleFailures.push(message) }

  const originalOn = sim.ctx.on
  sim.ctx.on = (event, handler, options) => {
    if (event === 'user-questions/request') questionHooks.push(handler)
    return originalOn(event, handler, options)
  }
  const originalProvide = sim.ctx.provide
  sim.ctx.provide = (name, value) => {
    // 只观测回执：notifyQuestion 仍是真实 provider 实现，⛔ 不替换。
    if (name === 'goalObserver') {
      originalProvide(name, {
        ...value,
        notifyQuestion: async (target, payload) => {
          const receipt = await value.notifyQuestion(target, payload)
          receipts.push(receipt)
          return receipt
        },
      })
      return
    }
    originalProvide(name, value)
  }
  const baseGet = sim.ctx.get
  sim.ctx.get = (name, fallback) => {
    if (name === 'agents') return sim.ctx.agents
    if (name === 'topicBinding') {
      // 本地桩：合成一行「当前会话有效绑定」，⛔ 不读真实库。
      return { boundTopics: () => [{ id: TOPIC_ID, generation: 1, session_id: SESSION_ID }] }
    }
    if (name === 'sessions') return { get: (id) => host.agents.get(id) }
    const provided = sim.provided[name]
    if (provided !== undefined) return provided
    return baseGet(name, fallback)
  }

  // 假 SDK 的「模型输出」：观察轮默认给一条合法 continue；提问轮改成测试预先放好的 ACK/坏回执。
  let pendingSay = null
  const originalStart = host.ctx.subagents.startContinuable
  const originalSend = host.ctx.subagents.sendMessage
  host.ctx.subagents.startContinuable = async (request) => {
    const child = await originalStart(request)
    if (pendingSay !== null) { child.say(pendingSay); pendingSay = null }
    return child
  }
  host.ctx.subagents.sendMessage = async (target, childId, content, options) => {
    const child = await originalSend(target, childId, content, options)
    if (pendingSay !== null) { child.say(pendingSay); pendingSay = null }
    return child
  }

  __setObserverContinuationFactory(async ({ config, identityFile }) => createObserverContinuation({
    // 真包装 + 真池：SDK 用夹具假 SDK（⛔ 不是真实 SDK）。
    ctx: host.ctx,
    sdk: host.sdk,
    identityFile,
    maxTurns: config.maxTurns,
    maxHistoryChars: config.maxHistoryChars,
    objectivePrefix: config.objectivePrefix,
  }))

  // 先装桥再装观察者：桥每次事件都重新 `ctx.get('goalObserver')`，装载顺序不影响解析（与真实部署一致）。
  applyBridge(sim.ctx, {
    enabled: true,
    projects: [root],
    bindingService: 'topicBinding',
    observerService: 'goalObserver',
    bindingTimeoutMs: 2000,
    logLevel: 'error',
  })
  applyObserver(sim.ctx, {
    enabled: true,
    mode,
    provider: 'cfg-p',
    model: 'cfg-m',
    maxTokens: 512,
    timeoutMs: 5000,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    questionHandoff: { enabled: true, workspaceRoot: root, bindingService: 'topicBinding' },
    notification: { enabled: true, command: [process.execPath, 'fake-sender'], throttleMs: 0 },
  })

  return {
    root,
    host,
    sim,
    agent,
    notifications,
    visibleFailures,
    questionHooks,
    receipts,
    installFakeSender: (options) => installFakeSender(notifications, options),
    setPendingSay: (text) => { pendingSay = text },
    questionHook: () => {
      assert.ok(questionHooks.length >= 1, '桥必须注册 user-questions/request 钩子')
      return questionHooks.at(-1)
    },
    request: (callId, questions) => ({
      wait: { callId },
      questions,
      signal: new AbortController().signal,
      agent,
    }),
    userMessage: () => ({ id: 'm-human', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '继续' }] }),
    /** 先跑一轮普通观察轮，把该专题的观察者 child 种进真池（提问转交要求「原 child」，不新建）。 */
    async seedObserverChild() {
      const result = await sim.dispatchPreStep({
        agent,
        messages: [sim.goalRoundMessage({ round: 1 })],
        signal: new AbortController().signal,
      })
      assert.equal(result.kind, 'enter', '原生 goal 轮必须照常继续')
      return result
    },
    dispose() {
      try { sim.dispose() } catch { /* 清理失败不影响断言结果 */ }
    },
  }
}

test('正例：真实入口全链 —— 真人轮来源 → 真实 provider 一次转交原 child → 通知原文完整 → GUI 答案原样 settle → 迟到回执不改写 → 同 callId 复用同一回执且观测窗内无第二次通知', async () => {
  const chain = buildChain()
  try {
    chain.installFakeSender({ autoReceipt: false }) // 先挂住通知回执，让「GU 先答」这条时序可测
    await chain.seedObserverChild()
    assert.equal(chain.host.calls.start.length, 1, '首轮必须真 start 一个续接 child')
    const childId = chain.host.calls.start[0]

    // 宿主原生 user-questions/request payload 没有 source；来源由桥的 agent/pre-step 记录（真人轮）。
    await chain.sim.dispatchPreStep({ agent: chain.agent, messages: [chain.userMessage()], signal: new AbortController().signal })

    const answer = { answers: [{ id: 'q1', selected: ['B'] }, { id: 'q2', selected: ['x'] }] }
    const box = deferred()
    chain.setPendingSay(ACK)
    const request = chain.request('call-1', QUESTIONS)
    assert.equal(Object.hasOwn(request, 'source'), false, '真实请求 payload 不带 source')
    let nextCalls = 0
    const returned = chain.questionHook()(request, () => { nextCalls += 1; return box.promise })
    assert.equal(nextCalls, 1, '同步绑定：桥判定后立刻且只调用一次 next()（GUI 不等模型）')

    await until(() => chain.notifications.length === 1, '观察者回合跑到真实通知发送')
    const receipt = chain.receipts.at(-1)
    assert.equal(receipt.ok, true, `回执必须受理成功：${JSON.stringify(receipt.error)}`)
    assert.equal(receipt.topicId, TOPIC_ID)
    assert.equal(receipt.childId, childId, '必须转交给该专题的原 child，不新建、不换人')
    assert.equal(chain.host.calls.start.length, 1, '提问轮不得新建 child')
    assert.equal(chain.host.calls.send.filter((id) => id === childId).length, 2, '普通轮 + 提问轮都发给同一 child')
    assert.notEqual(receipt.status(), 'notified', '通知回执未确认前不得写成已送达')

    // 通知正文：完整问题与全部选项（原顺序、原文、多选标记）。
    const notifyText = chain.notifications[0].argv.at(-1)
    assert.match(notifyText, /选哪个方案？/)
    assert.match(notifyText, /A（Recommended）.*快/)
    assert.match(notifyText, /B.*稳/)
    assert.match(notifyText, /还要一起做哪些？.*［多选］/)
    assert.match(notifyText, /x.*先做 x/)
    assert.match(notifyText, /y.*再做 y/)
    assert.match(notifyText, /请回到 GUI 弹窗回答/)
    assert.match(notifyText, /不代表真人已答/)

    // GUI 先答：答案原样 settle（不复制、不改写、不代答）。
    box.resolve(answer)
    assert.equal(await returned, answer, 'GUI 必须拿到 next() 的原样答案对象')
    await until(() => receipt.state === 'answered', '回执被真人答复结算')
    assert.equal(receipt.answer, answer, 'settle 的答案必须是同一个对象（未复制/未改写）')
    assert.deepEqual(await receipt.settled, { status: 'answered', ok: true })

    // 迟到的发送确认只如实记「已尝试发送」，⛔ 不改写成已通知/已送达。
    emitReceipt(chain.notifications[0].child, 'om_late')
    await sleep(200)
    assert.equal(receipt.status(), 'answered', '迟到回执不得覆盖 answered')
    assert.equal(receipt.sendAttempted, true)
    assert.equal(chain.notifications.length, 1, '在本次 200ms 观测窗内没有第二次发送（快照，⛔ 不证明永不重发）')

    // 同一 callId 重放：不重复转交、不重复通知，GUI 答案仍原样返回。
    const replayBox = deferred()
    const replayAnswer = { answers: [{ id: 'q1', selected: ['A'] }] }
    const replayed = chain.questionHook()(chain.request('call-1', QUESTIONS), () => replayBox.promise)
    replayBox.resolve(replayAnswer)
    assert.equal(await replayed, replayAnswer, '重放的 GUI 答案仍原样返回')
    await sleep(200)
    assert.equal(chain.notifications.length, 1, '同一 callId 在本次 200ms 观测窗内没有第二次通知（快照）')
    assert.equal(chain.host.calls.send.filter((id) => id === childId).length, 2, '重放后观测点仍是普通轮 + 原提问轮两次发送（未再起回合；快照）')
    assert.equal(chain.receipts.length, 1, '同一 callId 复用同一回执')
  } finally {
    chain.dispose()
    __setObserverSpawn(null)
    __setObserverContinuationFactory(null)
  }
})

test('反例：问题缺 id —— 真实 provider 拒绝该回合（点名步骤的可见失败 + 0 通知 + 观测窗内无重试），GUI 答案照常原样返回', async () => {
  const chain = buildChain()
  try {
    chain.installFakeSender()
    await chain.seedObserverChild()
    await chain.sim.dispatchPreStep({ agent: chain.agent, messages: [chain.userMessage()], signal: new AbortController().signal })

    // 旧 dsh-source adapter 的 normalizeQuestions 会给缺 id 的问题合成 `q{index+1}`；
    // 便携 provider 的协议层要求 id 非空字符串（回执要逐字复制 id），因此这里必须失败关闭而不是猜 id。
    const noIdQuestions = [{ question: '没有 id 的问题？', options: [{ label: 'A', description: '' }] }]
    const box = deferred()
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    chain.setPendingSay(JSON.stringify({ received: { requestId: 'call-noid', questionIds: ['q1'], count: 1 } }))
    const returned = chain.questionHook()(chain.request('call-noid', noIdQuestions), () => box.promise)
    // ⛔ 不先答：先让这一回合真的走到失败，再给 GUI 答案（否则「真人答复优先」会先把回执结算成 answered）。
    await until(
      () => chain.receipts.length === 1 && chain.receipts[0].state === 'failed',
      `缺 id ⇒ 该回合失败关闭（receipts=${chain.receipts.length} state=${chain.receipts[0]?.state} `
        + `err=${JSON.stringify(chain.receipts[0]?.error)} send=${chain.host.calls.send.length} `
        + `notify=${chain.notifications.length} visible=${chain.visibleFailures.length}）`,
    )
    box.resolve(answer)
    assert.equal(await returned, answer, '转交失败不得影响 GUI：答案必须原样返回')
    const receipt = chain.receipts[0]
    assert.equal(receipt.ok, true, '受理阶段（入队）本身是成功的：失败发生在观察回合')
    assert.equal(receipt.error.step, 'queue-task-failed', `失败必须点名到队列回合：${JSON.stringify(receipt.error)}`)
    assert.equal(chain.notifications.length, 0, '缺 id 不得发送任何通知（不伪造转交）')
    assert.equal(chain.host.calls.send.filter((id) => id === chain.host.calls.start[0]).length, 1, '该失败时刻只有普通轮一次发送（快照，⛔ 不证明永不重试）')
    const notice = chain.visibleFailures.at(-1)
    assert.ok(notice, '主 agent 必须收到可见失败，而不是静默')
    assert.equal(notice.source.kind, 'question-handoff-error')
    assert.equal(notice.source.step, 'queue-task-failed')
    assert.match(notice.content[0].text, /没有代答/)
    await sleep(100)
    assert.equal(chain.notifications.length, 0, '失败后 100ms 观测窗内没有发送（快照，⛔ 不证明永不重试）')
  } finally {
    chain.dispose()
    __setObserverSpawn(null)
    __setObserverContinuationFactory(null)
  }
})

test('反例：观察者回执不是 ACK（模型输出 continue JSON）—— 0 通知、观测窗内无重问、可见失败点名 ack-invalid；GUI 答案原样', async () => {
  const chain = buildChain()
  try {
    chain.installFakeSender()
    await chain.seedObserverChild()
    await chain.sim.dispatchPreStep({ agent: chain.agent, messages: [chain.userMessage()], signal: new AbortController().signal })

    chain.setPendingSay(JSON.stringify({ action: 'continue', instruction: '我继续干活', evidence: '假模型输出' }))
    const box = deferred()
    const answer = { answers: [{ id: 'q1', selected: ['B'] }] }
    const returned = chain.questionHook()(chain.request('call-2', QUESTIONS), () => box.promise)
    await until(
      () => chain.receipts.length === 1 && chain.receipts[0].state === 'failed',
      `ACK 非法 ⇒ 失败关闭（receipts=${chain.receipts.length} state=${chain.receipts[0]?.state} `
        + `err=${JSON.stringify(chain.receipts[0]?.error)} send=${chain.host.calls.send.length} `
        + `notify=${chain.notifications.length} visible=${chain.visibleFailures.length}）`,
    )
    box.resolve(answer)
    assert.equal(await returned, answer, '回执不合法也不得影响 GUI')
    const receipt = chain.receipts[0]
    assert.equal(receipt.error.step, 'ack-invalid', `必须在 ACK 处失败，不得当成 continue 指令：${JSON.stringify(receipt.error)}`)
    assert.equal(chain.notifications.length, 0, 'ACK 不合法不得发送通知')
    const notice = chain.visibleFailures.at(-1)
    assert.equal(notice.source.step, 'ack-invalid')
    assert.equal(chain.host.calls.send.filter((id) => id === chain.host.calls.start[0]).length, 2, '该时刻仍是普通轮 + 本回合两次发送（未重问；快照，⛔ 不证明永不重试）')
  } finally {
    chain.dispose()
    __setObserverSpawn(null)
    __setObserverContinuationFactory(null)
  }
})

test('真人答复优先：GUI 先答 ⇒ 该回合在入队前被结算成 answered，观测窗内 0 观察回合 / 0 通知（取消与真人 hold 优先）', async () => {
  const chain = buildChain()
  try {
    chain.installFakeSender()
    await chain.seedObserverChild()
    await chain.sim.dispatchPreStep({ agent: chain.agent, messages: [chain.userMessage()], signal: new AbortController().signal })
    const sendBefore = chain.host.calls.send.length

    const box = deferred()
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] }
    const returned = chain.questionHook()(chain.request('call-3', QUESTIONS), () => box.promise)
    // 立刻答：回执在「入队前」的 await 窗口里被结算成 answered ⇒ 不再观察、不再发送。
    box.resolve(answer)
    assert.equal(await returned, answer, 'GUI 答案必须原样返回')
    await until(() => chain.receipts.length === 1 && chain.receipts[0].state === 'answered', '回执被真人答复结算')
    const receipt = chain.receipts[0]
    assert.equal(receipt.answer, answer)
    await sleep(200)
    assert.equal(chain.host.calls.send.length, sendBefore, '真人已答后 200ms 观测窗内未再起观察者回合（快照）')
    assert.equal(chain.notifications.length, 0, '真人已答后 200ms 观测窗内未发送通知（快照）')
    assert.equal(chain.visibleFailures.length, 0, '这不是失败，不得报错给主 agent')
  } finally {
    chain.dispose()
    __setObserverSpawn(null)
    __setObserverContinuationFactory(null)
  }
})

test('观察者向人提问通道：严格回执事件（ok+exitCode=0+messageId）落盘 → 真人插话即取消 → 不产生许可/选项（120s 起算与到期由 ask-lifecycle 假时钟用例覆盖，本文件不推进时钟）', async () => {
  const chain = buildChain({ mode: 'stateless' })
  try {
    chain.installFakeSender()
    const q = '是否运行这次实验？最高预算 100 元'
    const options = ['no=否', 'yes=是，最高预算 100 元']
    chain.sim.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验', ask: [{ q, options }] }) })
    const result = await chain.sim.dispatchPreStep({
      agent: chain.agent,
      messages: [chain.sim.goalRoundMessage({ round: 1 })],
      signal: new AbortController().signal,
    })
    assert.equal(result.kind, 'enter', '提问通道不得阻断本轮')

    await until(() => chain.notifications.length === 1, '观察者的提问走到真实发送进程')
    assert.equal(chain.notifications[0].argv.at(-1), [q, ...options].join('\n'), '送给人看的必须是完整问题与有序全部选项')

    const askEvents = () => chain.agent.session.events.filter((event) => event.type === 'goal-observer/ask-event')
    // 发送进程 close 之后才落 ask-send：等它真的落盘再断言严格回执。
    await until(() => askEvents().some((event) => event.data.type === 'ask-send'), '落 ask-send 事件')
    const created = askEvents().find((event) => event.data.type === 'ask-created')
    const sent = askEvents().find((event) => event.data.type === 'ask-send')
    assert.ok(created, '必须先落 ask-created')
    assert.equal(sent.data.receipt.ok, true, '严格回执事件：ok 为 true 时才记录 ask-send（送入等待与否由 ask-lifecycle 决定，本文件不推进时钟）')
    assert.equal(sent.data.receipt.exitCode, 0)
    assert.ok(typeof sent.data.receipt.messageId === 'string' && sent.data.receipt.messageId !== '', '必须有 messageId')
    assert.equal(askEvents().some((event) => event.data.type === 'ask-timeout'), false, '本文件不推进时钟：此刻不应已出现 ask-timeout（不证明 120s 起点/期限）')

    // 真人插话：结束等待，但**不**产生 ask-timeout 投递、不选中任何选项。
    const round = chain.sim.goalRoundMessage({ round: 2 })
    chain.sim.setGoal({ roundsStarted: 1 })
    chain.sim.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '核对本地结果' }) })
    const after = await chain.sim.dispatchPreStep({
      agent: chain.agent,
      messages: [round, chain.userMessage()],
      signal: new AbortController().signal,
    })
    assert.equal(after.kind, 'enter')
    const eventsAfter = askEvents()
    assert.equal(eventsAfter.some((event) => event.data.type === 'ask-timeout'), false, '真人插话后不得再投递超时结论（本文件未推进时钟，故也只证明此刻无该投递）')
    assert.equal(chain.notifications.length, 1, '真人插话不得再发一条提问通知')
    // 下一轮 prompt 里也看不到「已批准/已选中」这类结论（提问只在 pendingAsks 里）
    const lastPrompt = chain.sim.llm.calls.at(-1).userText
    assert.equal(/selectedOption|allowed":\s*true/.test(lastPrompt), false, '沉默/插话都不产生许可或已选选项')
  } finally {
    chain.dispose()
    __setObserverSpawn(null)
    __setObserverContinuationFactory(null)
  }
})
