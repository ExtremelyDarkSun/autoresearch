// GENERATED-BY: DSH agent, 2026-12-12（r350 H15）
// LAST-EDIT: 2026-12-12（r381）作废提示 source 去 undefined：真实 SDK `session.append('user/message')`
//            对 data 做 lossless JSON 校验，`round:undefined`（真实 askNotice source 无 round）会让整条
//            提示被拒、turn 报错、提示进不了 provider request。本文件新增「真实 lifecycle 无 round」与
//            「最小 stale source 缺 goalId/revision」两类 lossless 断言（JSON round-trip deepEqual）。
// PURPOSE: 真实 apply 的 pre-step 消费过滤：失效的本插件超时结论逐条写 ask-voided + 聚合一条作废提示，
//          其余消息原样保留、主轮照常 enter；不 resume / 不重发 / 不把旧结论当授权。
// ORIGIN: 源适配器 filterStaleTimeoutMessages（continuable-observer.mjs）行为；便携包既有 ask-event 通道。
// CUMULATIVE-DELTA: 首版。fake 宿主 + fake spawn/clock/timers，不调真实模型、不联网、不真等 120 秒。
import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { apply, __setObserverSpawn, __setObserverClock, __setObserverTimers } from './index.mjs'
import { createSimHost, SIM_NOW } from './test-sim-host.mjs'

const askEvents = agent => agent.session.events.filter(e => e.type === 'goal-observer/ask-event')
const voidedEvents = agent => askEvents(agent).filter(e => e.data?.type === 'ask-voided')
const errorNotices = decision => (decision.messages ?? []).filter(m => m?.source?.kind === 'goal-observer-error')
// 真实 SDK 的 append 只收 lossless JSON：JSON round-trip 后再 deepEqual 能直接抓到丢了 undefined 键的对象。
const assertLossless = (value, label = '') => {
  const roundTrip = JSON.parse(JSON.stringify(value))
  assert.deepEqual(roundTrip, value, `${label}：必须 lossless JSON（不能含 undefined 键）`)
  return roundTrip
}

const message = (id, kind, text, source = {}) => ({
  id, role: 'user', source: { kind, ...source }, content: [{ type: 'text', text }],
})
const staleMessage = (id, askId, source = {}) => message(id, 'goal-observer-ask-timeout', `旧放权结论 ${id}`, {
  askId, instanceId: 'old-instance', goalId: 'goal-1', revision: 1,
  verdict: 'delegated-progress', allowed: true, continueWork: true, selectedOption: null, ...source,
})
const noticeNotice = event => ({ role: 'user', source: event.data.source, content: event.data.content })

function boot(config = { enabled: true, mode: 'stateless', notification: { enabled: false } }) {
  const host = createSimHost()
  const agent = host.createAgent()
  apply(host.ctx, config)
  host.installDriver()
  return { host, agent }
}

test('stale 超时结论：逐条 ask-voided + 一条作废提示；其它消息原样、主轮 enter', async () => {
  const { host, agent } = boot()
  try {
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验' }) })
    const round = host.goalRoundMessage({ round: 2 })
    const stale = staleMessage('stale-1', 'ask-old-1')
    const human = message('human-1', 'user', '继续')
    const status = message('status-1', 'runtime-context', '运行时上下文')
    const other = message('other-1', 'goal-observer-other', '别的来源')
    const input = [round, stale, human, status, other]
    const originals = new Map(input.map(m => [m.id, JSON.stringify(m)]))
    const decision = await host.dispatchPreStep({ agent, messages: input, signal: new AbortController().signal })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))

    assert.equal(decision.kind, 'enter')                      // ⛔ 不 reject 主轮
    const out = decision.messages
    const ids = out.map(m => m.id)
    assert.equal(ids.includes('stale-1'), false)              // 失效结论不再进本轮
    for (const kept of [round, human, status, other]) {
      assert.ok(out.includes(kept), `必须保留 ${kept.id}`)     // 真人 / 状态 / 别的来源一字不动
      assert.equal(JSON.stringify(kept), originals.get(kept.id), kept.id)   // 未被改写
    }
    assert.deepEqual(ids.filter(id => [round.id, 'human-1', 'status-1', 'other-1'].includes(id)),
      [round.id, 'human-1', 'status-1', 'other-1'])            // 相对顺序不变

    const voided = voidedEvents(agent)
    assert.equal(voided.length, 1)                            // 每条 stale 一条事件
    const event = voided[0].data
    assert.equal(event.type, 'ask-voided')                    // 契合既有 ask-event shape（type）
    assert.equal(event.askId, 'ask-old-1')
    assert.equal(event.instanceId, 'old-instance')
    assert.equal(event.goalId, 'goal-1')
    assert.equal(event.revision, 1)
    assert.equal(typeof event.at, 'number')
    assert.match(event.reason, /stale/)
    assert.deepEqual(event.outcome, { allowed: false, continueWork: true, selectedOption: null })
    assert.equal(event.allowed, false)                        // ⛔ 不传播旧 allowed=true
    assert.equal(event.continueWork, true)
    assert.equal(event.selectedOption, null)
    assert.equal(event.originalAllowed, true)                 // 旧值只记成审计原值
    assertLossless(event, 'ask-voided 事件')

    const notices = errorNotices(decision)
    assert.equal(notices.length, 1)                           // 聚合只有一条
    assert.equal(out.at(-1), notices[0])                      // 追加在末尾
    assert.notEqual(notices[0].source.kind, 'user')           // ⛔ 不当真人消息
    assert.equal(notices[0].source.code, 'ask-timeout-voided')
    assert.deepEqual(notices[0].source.askIds, ['ask-old-1'])
    assert.equal('round' in notices[0].source, false)         // 真实 source 无 round ⇒ 提示也省略
    assertLossless(notices[0].source, 'notice.source')
    assertLossless(notices[0], 'notice message')
    const text = notices[0].content[0].text
    assert.match(text, /不是真人消息/)
    assert.match(text, /不代表任何选项获批/)
    assert.match(text, /不 resume/)
    assert.match(text, /不重发/)
    assert.doesNotMatch(text, /必须重新问人/)                  // ⛔ 不诱导重复 send

    assert.equal(host.goal().phase, 'active')                 // ⛔ 不隐式 resume / 不改 goal
    assert.equal(host.goal().activation, 'armed')
    assert.equal(host.goal().revision, 1)
    assert.equal(host.goalCalls.pause.length, 0)
    assert.equal(host.goalCalls.block.length, 0)
  } finally {
    host.dispose()
  }
})

test('多条 stale：每条一条事件、聚合仍只有一条提示', async () => {
  const { host, agent } = boot()
  try {
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验' }) })
    const round = host.goalRoundMessage({ round: 2 })
    const stale1 = staleMessage('stale-1', 'ask-old-1')
    const stale2 = staleMessage('stale-2', 'ask-old-2')
    const stale3 = staleMessage('stale-3', 'ask-old-3')
    const decision = await host.dispatchPreStep({ agent, messages: [round, stale1, stale2, stale3], signal: new AbortController().signal })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))

    assert.equal(decision.kind, 'enter')
    const voided = voidedEvents(agent)
    assert.deepEqual(voided.map(e => e.data.askId), ['ask-old-1', 'ask-old-2', 'ask-old-3'])
    for (const event of voided) assert.deepEqual(event.data.outcome, { allowed: false, continueWork: true, selectedOption: null })
    const notices = errorNotices(decision)
    assert.equal(notices.length, 1)
    assert.deepEqual(notices[0].source.askIds, ['ask-old-1', 'ask-old-2', 'ask-old-3'])
  } finally {
    host.dispose()
  }
})

test('仍有效的超时结论照旧消费、不作废（有资格才保留）', async () => {
  const host = createSimHost()
  const agent = host.createAgent()
  const spawns = []
  let now = SIM_NOW
  const timers = []
  __setObserverClock(() => now)
  __setObserverTimers({ setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1 }, clearTimer: () => {} })
  __setObserverSpawn((exe, argv) => {
    spawns.push({ exe, argv })
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => {
      child.stdout.emit('data', JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: JSON.stringify({ ok: true, data: { message_id: 'om_valid' } }) }))
      child.emit('close', 0)
    })
    return child
  })
  try {
    apply(host.ctx, { enabled: true, mode: 'stateless', notification: { enabled: true, command: [process.execPath, 'fake-sender'] } })
    host.installDriver()
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '登记提问', ask: [{ q: '要不要抬高上限', options: ['yes=抬高'] }] }) })
    await host.dispatchPreStep({ agent, messages: [host.goalRoundMessage({ round: 2 })], signal: new AbortController().signal })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    assert.equal(timers[0].ms, 120000)
    now += 120000
    await timers[0].fn()
    const produced = agent.session.events.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal-observer-ask-timeout')
    assert.equal(produced.length, 1)
    const valid = noticeNotice(produced[0])

    host.setGoal({ roundsStarted: 2 })
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续下一轮' }) })
    const accepted = await host.dispatchPreStep({
      agent, messages: [host.goalRoundMessage({ round: 3 }), valid], signal: new AbortController().signal,
    })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    assert.equal(accepted.kind, 'enter')
    assert.ok(accepted.messages.includes(valid))              // 有资格 ⇒ 保留
    assert.equal(voidedEvents(agent).length, 0)               // 不作废
    assert.equal(errorNotices(accepted).length, 0)            // 不追加作废提示
  } finally {
    host.dispose()
    __setObserverSpawn(null)
    __setObserverTimers(null)
    __setObserverClock(null)
  }
})

test('作废留痕落盘失败（同步 throw / 异步 reject）：只 warn 一次、不重试；stale 仍移除并给提示', async () => {
  for (const [label, makeFailure] of [
    ['sync-throw', () => { throw new Error('模拟同步落盘失败') }],
    ['async-reject', () => Promise.reject(new Error('模拟异步落盘失败'))],
  ]) {
    const { host, agent } = boot()
    const originalAppend = agent.session.append.bind(agent.session)
    let attempts = 0
    agent.session.append = (type, data, ...rest) => {
      if (type === 'goal-observer/ask-event' && data?.type === 'ask-voided') {
        attempts++
        return makeFailure()
      }
      return originalAppend(type, data, ...rest)
    }
    try {
      host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验' }) })
      const decision = await host.dispatchPreStep({
        agent, messages: [host.goalRoundMessage({ round: 2 }), staleMessage('stale-1', 'ask-old-1')],
        signal: new AbortController().signal,
      })
      for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
      assert.equal(decision.kind, 'enter', label)                      // ⛔ 不 reject 主轮、不 throw
      assert.equal(decision.messages.some(m => m?.id === 'stale-1'), false, label)   // 审计异常不放回 stale
      assert.equal(voidedEvents(agent).length, 0, label)               // 没有伪造已落盘
      assert.equal(errorNotices(decision).length, 1, label)            // 提示照常
      assert.equal(attempts, 1, `${label}：best-effort 一次，不重试`)   // 异步 reject 也已被 .catch 吃掉
      const warned = host.logs.warn.find(line => line.includes('作废留痕落盘失败'))
      assert.ok(warned, `${label}：${host.logs.warn.join('\n')}`)
      assert.match(warned, /不重试/, label)
      assert.doesNotMatch(warned, /成功|已持久化/, label)               // ⛔ 不声称已落盘
    } finally {
      host.dispose()
    }
  }
})

test('observeOnly / 未授权根：零效应（不改消息、不写事件、不追加提示）', async () => {
  for (const [label, config] of [
    ['observeOnly', { enabled: true, mode: 'stateless', observeOnly: true, notification: { enabled: false } }],
    ['unscoped', { enabled: true, mode: 'stateless', rootSessionIds: ['other-root'], notification: { enabled: false } }],
  ]) {
    const { host, agent } = boot(config)
    try {
      const stale = staleMessage('stale-1', 'ask-old-1')
      const decision = await host.dispatchPreStep({ agent, messages: [stale], signal: new AbortController().signal })
      assert.equal(decision.kind, 'enter', label)
      assert.ok(decision.messages.includes(stale), `${label}：消息原样返回`)
      assert.equal(voidedEvents(agent).length, 0, `${label}：不写 ask-voided`)
      assert.equal(errorNotices(decision).length, 0, `${label}：不追加提示`)
      assert.equal(host.logs.warn.some(line => line.includes('已作废')), false, `${label}：不写作废日志`)
    } finally {
      host.dispose()
    }
  }
})

test('异步审计挂起不阻塞 pre-step：consume 与交付之间无 await，之后的变化交给下一次自然 guard', async () => {
  const host = createSimHost()
  const agent = host.createAgent()
  let now = SIM_NOW
  const timers = []
  __setObserverClock(() => now)
  __setObserverTimers({ setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1 }, clearTimer: () => {} })
  __setObserverSpawn(() => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => {
      child.stdout.emit('data', JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: JSON.stringify({ ok: true, data: { message_id: 'om_race' } }) }))
      child.emit('close', 0)
    })
    return child
  })
  try {
    apply(host.ctx, { enabled: true, mode: 'stateless', notification: { enabled: true, command: [process.execPath, 'fake-sender'] } })
    host.installDriver()
    // 先产出一条**真实有效**的 120 秒结论（走真实 apply→生命周期→定时器）。
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '登记提问', ask: [{ q: '要不要抬高上限', options: ['yes=抬高'] }] }) })
    await host.dispatchPreStep({ agent, messages: [host.goalRoundMessage({ round: 2 })], signal: new AbortController().signal })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    now += 120000
    await timers[0].fn()
    const produced = agent.session.events.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal-observer-ask-timeout')
    const valid = noticeNotice(produced[0])

    // 审计 append 挂起：pre-step 必须同步交付，不得等审计。
    let releaseAudit
    let auditSettled = false
    const pendingAudit = new Promise(resolve => { releaseAudit = () => { auditSettled = true; resolve() } })
    let auditCalls = 0
    const originalAppend = agent.session.append.bind(agent.session)
    agent.session.append = (type, data, ...rest) => {
      if (type === 'goal-observer/ask-event' && data?.type === 'ask-voided') {
        auditCalls++
        return pendingAudit
      }
      return originalAppend(type, data, ...rest)
    }
    host.setGoal({ roundsStarted: 2 })
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续下一轮' }) })
    const decision = await host.dispatchPreStep({
      agent, messages: [host.goalRoundMessage({ round: 3 }), valid, staleMessage('stale-1', 'ask-old-1')],
      signal: new AbortController().signal,
    })
    assert.equal(auditSettled, false)                          // 审计仍挂起，pre-step 已返回
    assert.equal(auditCalls, 1)
    assert.equal(decision.kind, 'enter')
    assert.ok(decision.messages.includes(valid))               // consume 时有效 ⇒ 同步交付
    assert.equal(decision.messages.some(m => m?.id === 'stale-1'), false)
    assert.equal(errorNotices(decision).length, 1)
    const committed = decision.messages.map(m => m.id)

    // commit 之后才发生的 goal 变化 + 审计结算：不撤回、不改写已同步提交的 messages。
    host.setGoal({ revision: 2, roundsStarted: 3 })
    releaseAudit()
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    assert.deepEqual(decision.messages.map(m => m.id), committed)

    // 下一次自然 guard：同一条 valid 消息此刻已失效 ⇒ 被滤掉并留痕（不会变成一次性授权）。
    agent.session.append = originalAppend
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '再核一次' }) })
    const next = await host.dispatchPreStep({
      agent, messages: [host.goalRoundMessage({ round: 4 }), valid], signal: new AbortController().signal,
    })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    assert.equal(next.messages.includes(valid), false)
    assert.ok(voidedEvents(agent).length >= 1)
  } finally {
    host.dispose()
    __setObserverSpawn(null)
    __setObserverTimers(null)
    __setObserverClock(null)
  }
})

test('作废提示 source（真实 lifecycle 无 round）lossless 且保留 goalId/revision', async () => {
  const host = createSimHost()
  const agent = host.createAgent()
  let now = SIM_NOW
  const timers = []
  __setObserverClock(() => now)
  __setObserverTimers({ setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1 }, clearTimer: () => {} })
  __setObserverSpawn(() => {
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.unref = () => {}
    queueMicrotask(() => {
      child.stdout.emit('data', JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: JSON.stringify({ ok: true, data: { message_id: 'om_lossless' } }) }))
      child.emit('close', 0)
    })
    return child
  })
  try {
    apply(host.ctx, { enabled: true, mode: 'stateless', notification: { enabled: true, command: [process.execPath, 'fake-sender'] } })
    host.installDriver()
    // 真实 lifecycle 产出的 timeout user-message：其 source 无 round 字段（只有 goalId/revision 等）。
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '登记提问', ask: [{ q: '要不要抬高上限', options: ['yes=抬高'] }] }) })
    await host.dispatchPreStep({ agent, messages: [host.goalRoundMessage({ round: 2 })], signal: new AbortController().signal })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    now += 120000
    await timers[0].fn()
    const produced = agent.session.events.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal-observer-ask-timeout')
    const realNotice = noticeNotice(produced[0])
    assert.equal('round' in realNotice.source, false)          // 真实 source 确实没有 round

    // 让这条真实结论失效（goal 换 revision）后再走一次 pre-step：产生聚合作废提示。
    host.setGoal({ revision: 2, roundsStarted: 2 })
    host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续下一轮' }) })
    const decision = await host.dispatchPreStep({
      agent, messages: [host.goalRoundMessage({ round: 3 }), realNotice], signal: new AbortController().signal,
    })
    for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
    const notices = errorNotices(decision)
    assert.equal(notices.length, 1)
    const source = assertLossless(notices[0].source, 'notice.source（真实 lifecycle 无 round）')
    assert.deepEqual(Object.keys(source).sort(), ['askIds', 'code', 'goalId', 'kind', 'revision'])
    assert.equal(source.goalId, realNotice.source.goalId)      // 已定义值原样保留
    assert.equal(source.revision, realNotice.source.revision)
    assertLossless(notices[0], 'notice message（真实 lifecycle 无 round）')
    for (const event of voidedEvents(agent)) assertLossless(event.data, 'ask-voided 事件')
  } finally {
    host.dispose()
    __setObserverSpawn(null)
    __setObserverTimers(null)
    __setObserverClock(null)
  }
})

test('作废提示 source 只省略 undefined 的可选键：最小 stale 缺 goal/rev，已定义值（含 null/0）原样保留', async () => {
  // ① 最小 stale source（无 goalId / revision / round）：这三个键都不出现，只留 kind/code/askIds。
  {
    const { host, agent } = boot()
    try {
      host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验' }) })
      const minimal = message('stale-min', 'goal-observer-ask-timeout', '最小旧结论', { askId: 'ask-min' })
      const decision = await host.dispatchPreStep({
        agent, messages: [host.goalRoundMessage({ round: 2 }), minimal], signal: new AbortController().signal,
      })
      for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
      const notices = errorNotices(decision)
      assert.equal(notices.length, 1)
      const source = assertLossless(notices[0].source, 'notice.source（最小 stale）')
      assert.deepEqual(Object.keys(source).sort(), ['askIds', 'code', 'kind'])
      assert.deepEqual(source.askIds, ['ask-min'])
      assertLossless(notices[0], 'notice message（最小 stale）')
    } finally {
      host.dispose()
    }
  }
  // ② 已定义值（字符串 goalId / null revision / 数字 0 round）原样保留。
  {
    const { host, agent } = boot()
    try {
      host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '继续本地核验' }) })
      const defined = staleMessage('stale-defined', 'ask-defined', { goalId: 'goal-9', revision: null, round: 0 })
      const decision = await host.dispatchPreStep({
        agent, messages: [host.goalRoundMessage({ round: 2 }), defined], signal: new AbortController().signal,
      })
      for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve))
      const notices = errorNotices(decision)
      assert.equal(notices.length, 1)
      const source = assertLossless(notices[0].source, 'notice.source（已定义值）')
      assert.equal(source.goalId, 'goal-9')
      assert.equal(source.revision, null)
      assert.equal(source.round, 0)
      assert.deepEqual(Object.keys(source).sort(), ['askIds', 'code', 'goalId', 'kind', 'revision', 'round'])
    } finally {
      host.dispose()
    }
  }
})
