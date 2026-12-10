// GENERATED-BY: DSH subagent（continuation-identity-round20，2026-12-07 13:35 +08:00）
// LAST-EDIT: 2026-12-07 14:20 +08:00（`Get-Date` 实测；round21 R4：drain 原生契约（成功 drain 后清 runtime、保留持久 store）
//            与 onDrain 观察点；不改既有默认行为，旧 20 项语义不变）
// PURPOSE: 续接接线层的**纯假宿主 + 假 SDK** fixture：只实现 `continuable.mjs` 真正调用的原生续接接口与事件
//          （startContinuable / sendMessage / drainContinuableChildren / interrupt / agent-created / system-prompt:assemble），
//          供本目录续接测试与后续 index 入口测试复用。⛔ 不注册 node:test（纯 helper）。
// ORIGIN: continuation.test.mjs 首版内联 makeHost（同一形状）；参考池 `continuable.mjs` 的 off/run 真实调用点。
// CUMULATIVE-DELTA: ①记录真实调用计数 calls.start/send/interrupts/drains；②冷恢复面按宿主真实语义建模：
//          `persisted` 是**持久 session store**（盘面会话仍在），`agents`/`sessions` 是**本进程运行时注册表**；
//          coldResume=true 且 persisted 有该 id 时，sendMessage 会真正冷恢复同一 childId 并发 agent/created
//          （守卫/restrict/权限核验仍走真实池的 agent/created 逻辑，⛔ 不注入 mock security、⛔ 不跳过 guard）；
//          ③每轮 assistant 输出带单调 nonce（`out-<id>#<n>`），用来证明「本轮拿到的是新答案，不是旧 answer」；
//          ④host.failTurn / host.failInterrupt 可在轮次之间翻转（模拟「先成功一轮、后失败」）；
//          ⑤drainDisposes=true 时按原生 drainChildren 契约在 drain 成功后清掉该 child 的 runtime（agents/sessions），
//            持久 store 保留（默认 false = 旧 fixture 的 no-op drain 对照模型）；onDrain 给测试一个 drain 后观察点
//            （例如模拟另一实例在本轮写盘前改了 identity 文件）。
// ⛔ 不模拟真实 SDK/网络/模型/磁盘会话格式；⛔ 不代表真实 host。

// 进程内每建一个假宿主就分配一个 tag：输出里带 tag 后，跨宿主冷恢复也能证明「拿到的不是旧 answer」。
let hostSequence = 0

export function makeHost({ failInterrupt = false, failTurn = false, coldResume = false, onStart = null, onDrain = null, drainDisposes = false, holdIdle = false } = {}) {
  const flags = {
    failInterrupt: Boolean(failInterrupt),
    failTurn: Boolean(failTurn),
    coldResume: Boolean(coldResume),
    onStart,
    onDrain,
    drainDisposes: Boolean(drainDisposes),
    holdIdle: Boolean(holdIdle),
    // 2026-12-07（§15.10 持久 hold）：onSend 在真正 sendMessage 之前调用（测试据此抓「发送时的盘面」）；
    // failSendSync=true 让 sendMessage 同步抛出，用于验证「同步抛也按未知已启动」。
    onSend: null,
    failSendSync: false,
  }
  // 依次放行所有「等 idle」的轮次（用于模拟 busy 与超时/取消进行中的一轮）。
  const idleWaiters = []
  function releaseIdle() {
    flags.holdIdle = false
    while (idleWaiters.length) idleWaiters.shift()()
  }
  const handlers = new Map()
  const agents = new Map()
  const sessions = new Map()
  // 持久 session store（盘面）与运行时注册表分开：宿主重启后盘面会话还在，但本进程没有活 Agent。
  const persisted = new Set()
  const calls = { start: [], send: [], interrupts: 0, drains: 0 }
  // 已被授权 interrupt 成功的 child：drainDisposes 时只有这些才会被真正回收（与原生 drainChildren 同判据）。
  const interruptOk = new Set()
  let seq = 0
  let saySeq = 0
  const hostTag = ++hostSequence
  const emit = (event, payload) => { for (const fn of handlers.get(event) ?? []) fn(payload) }

  const ctx = {
    logger: { info() {}, warn() {} },
    agents: { get: (id) => agents.get(id) },
    get: (name) => (name === 'sessions' ? { get: (id) => sessions.get(id) } : undefined),
    on(event, fn) {
      const list = handlers.get(event) ?? []
      list.push(fn)
      handlers.set(event, list)
      return () => handlers.set(event, (handlers.get(event) ?? []).filter((item) => item !== fn))
    },
    subagents: {
      async startContinuable({ childId }) {
        calls.start.push(childId)
        // 真实池在 beforeTurn（真激活前）落身份；onStart 在 child 物化前给测试一个盘面快照点。
        flags.onStart?.(childId)
        const child = materialize(childId)
        assemble(child)
        say(child)
        return child
      },
      async sendMessage(_parent, childId) {
        calls.send.push(childId)
        if (typeof flags.onSend === 'function') flags.onSend(childId)
        if (flags.failSendSync === true) throw new Error('宿主同步拒绝发送')
        let child = agents.get(childId)
        if (!child) {
          // 冷恢复：只有「宿主支持冷恢复」且该会话在持久 store 里时才把同一 childId 的 runtime 物化。
          if (!flags.coldResume) throw new Error(`没有可续接的 child：${childId}`)
          if (!persisted.has(childId)) throw new Error(`没有可冷恢复的持久会话：${childId}`)
          child = materialize(childId)
        }
        // 真实宿主每轮 assemble 都会发；池据此记本轮 modelTools（冷恢复与在驻两条路都要发）。
        assemble(child)
        say(child)
        return child
      },
      async drainContinuableChildren(_exact, ids) {
        calls.drains++
        const list = Array.isArray(ids) ? [...ids] : []
        const drained = []
        if (flags.drainDisposes) {
          // 原生 drainChildren 契约：只有**已被授权 interrupt 成功**的 child 才会被真正回收；
          // interrupt 失败（UNAUTHORIZED）时 drain 对它是空操作 —— 池的「非 resident 目标不能当确认停止」也基于这点。
          for (const id of list) {
            if (!interruptOk.has(id)) continue
            interruptOk.delete(id)
            agents.delete(id)
            sessions.delete(id)
            drained.push(id)
          }
        }
        if (typeof flags.onDrain === 'function') flags.onDrain({ ids: list, drained, agents, sessions, persisted })
        return {}
      },
      // 真实池是同步 try/catch 调 interrupt（不 await）：宿主必须同步抛，异步 reject 会变成未处理拒绝。
      interrupt(id) {
        calls.interrupts++
        if (flags.failInterrupt) throw new Error('UNAUTHORIZED')
        interruptOk.add(id)
        return {}
      },
    },
  }

  function materialize(id) {
    const child = makeChild(id)
    agents.set(id, child)
    sessions.set(id, { id })
    // 真实宿主在首条队列释放之前发 agent/created —— 池在这里装 restrict/guard/权限核验与 roundBaseline。
    emit('agent/created', { agent: child })
    return child
  }

  function assemble(child) {
    // 真实宿主在每轮 assemble 时会发 system-prompt/assemble；池据此记 modelTools。
    child.ctx.fire('system-prompt/assemble', { tools: [] }, {}, async () => ({ tools: [], system: '' }))
  }

  function say(child) {
    child.say(`out-${child.id}#${hostTag}.${++saySeq}`)
    child.events.push({ type: 'turn/end', seq: ++seq, time: seq, data: { reason: { kind: flags.failTurn ? 'error' : 'completed' } } })
  }

  function makeChild(id) {
    const events = [{ type: 'sandbox/mode', seq: ++seq, time: seq, data: { mode: 'read-only' } }]
    const child = {
      id,
      events,
      session: { id, ownEvents: () => events.slice(), requestHeader: () => ({ config: {} }) },
      inbox: { remove() {} },
      whenIdle: () => (flags.holdIdle ? new Promise((resolve) => { idleWaiters.push(resolve) }) : Promise.resolve()),
      say(text) {
        events.push({ type: 'assistant/message', seq: ++seq, time: seq,
          data: { message: { role: 'assistant', content: [{ type: 'text', text }] } } })
      },
      tools: {
        schemas: () => [], restrict() {}, presentAs() {},
        guard(fn) { child.execGuard = fn },
      },
    }
    child.ctx = { tools: child.tools, get() {}, __agent: child,
      handlers: new Map(),
      on(event, fn) { const list = child.ctx.handlers.get(event) ?? []; list.push(fn); child.ctx.handlers.set(event, list); return () => {} },
      async fire(event, ...args) { for (const fn of child.ctx.handlers.get(event) ?? []) await fn(...args) },
    }
    return child
  }

  // 只登记一个「宿主里已有活 runtime」的 child（不经过 startContinuable，不计入 calls.start）。
  function seedChild(id) {
    const child = makeChild(id)
    agents.set(id, child)
    sessions.set(id, { id })
    return child
  }

  const sdk = {
    scope: { scopeOf: (scope) => scope.__agent },
    sandboxPolicy: { setSandboxMode() {} },
    agent: { foldConsumedWork: (events) => ({ end: [...events].reverse().find((e) => e.type === 'turn/end') ?? null }) },
    subagent: { finalAssistantOutput: (events) => {
      const last = [...events].reverse().find((e) => e.type === 'assistant/message')
      return last?.data?.message?.content ?? []
    } },
  }
  return { ctx, sdk, agents, sessions, persisted, flags, calls, emit, seedChild, makeChild, releaseIdle }
}
