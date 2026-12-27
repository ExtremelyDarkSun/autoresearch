// GENERATED-BY: DSH subagent（default-continuable-round20，2026-12-07）
// PURPOSE: 默认观察者入口（index.mjs）的**离线接线测试**：默认 mode=continuable 时 pre-step 真调用续接包装
//          observe()、0 次 ctx.llm.stream；显式 mode=stateless 保留旧直调；SDK/身份缺失 ⇒ 明确无观察者诊断 +
//          0 次无状态调用 + 原生 goal 轮继续；同专题跨 goal/revision 沿用同一包装实例；goal 在途变更/pause/
//          用户停止/complete/卸载边界。
// ⚠️ 本文件用**假宿主 + fake 续接 facade**：不加载真实 SDK、不建真实 child、不读写真实 profile/ws/DB。
//    ⛔ 不证明真实 SDK/池/宿主通过；真实池端到端要等包装稳定后在 fake SDK + 真包装/真池上另测。
import { strict as assert } from 'node:assert'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  apply,
  inject,
  PLUGIN_VERSION,
  __setObserverClock,
  __setObserverContinuationFactory,
  __setObserverSpawn,
} from './index.mjs'
import { SIM_NOW, createSimHost } from './test-sim-host.mjs'

const hosts = []
const roots = []

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-entry-'))
  roots.push(dir)
  return dir
}

function setup({ config = {}, goal = {}, driver = 'after', agentOptions = {} } = {}) {
  const root = tempRoot()
  const host = createSimHost({ goal })
  const agent = host.createAgent(agentOptions)
  const controller = new AbortController()
  let driverStats
  if (driver === 'before') driverStats = host.installDriver()
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    ...config,
  })
  if (driver === 'after') driverStats = host.installDriver()
  hosts.push(host)
  return { host, agent, controller, driver: driverStats, root }
}

function completed(sessionId, decision, extra = {}) {
  return { status: 'completed', key: 'fake-key', sessionId, output: JSON.stringify(decision), turn: 1, fresh: true, ...extra }
}

/**
 * 安装 fake 续接 facade：记录工厂/observe/park/persist/dispose 调用，并允许测试控制 observe 的时序与结论。
 * 这些记录只证明入口把调用交给了包装，不证明真实 child 复用或真实模型输出。
 */
function installFake(options = {}) {
  const calls = { factory: [], observe: [], park: [], persist: 0, dispose: 0, disposeParent: [] }
  const control = {
    observe: options.observe,
    result: options.result,
    dispose: options.dispose,
    abortedAt: null,
  }
  __setObserverContinuationFactory(async (context) => {
    calls.factory.push(context)
    if (options.throwOnCreate) throw options.throwOnCreate
    const facade = {
      calls,
      control,
      async observe(args) {
        calls.observe.push(args)
        if (control.observe) return control.observe(args, control)
        return control.result ?? completed('fake-child-1', { action: 'continue', instruction: '续接指令' })
      },
      async parkFor(goal) {
        calls.park.push(goal)
        return { key: 'fake-key', parked: true }
      },
      persist() {
        calls.persist++
        return options.persistResult ?? true
      },
      pool: {
        entries: new Map(),
        durable: new Map(),
        async disposeParent(parent) {
          calls.disposeParent.push(parent)
          return { detached: ['fake-key'] }
        },
      },
    }
    if (!options.noDispose) {
      facade.dispose = async () => {
        calls.dispose++
        if (control.dispose) return control.dispose()
        return options.disposeResult ?? { confirmed: [], unconfirmed: [], persisted: 'ok' }
      }
    }
    return facade
  })
  return { calls, control }
}

async function until(predicate, label, tries = 400) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

function records(agent, kind) {
  return agent.session.events.filter((event) => event.type === 'user/message' && event.data?.source?.kind === kind)
}
const observerRecords = (agent) => records(agent, 'goal-observer')
const errorRecords = (agent) => records(agent, 'goal-observer-error')
const recordText = (event) => (event?.data?.content ?? []).filter((block) => block?.type === 'text').map((block) => block.text).join('')

function teardown() {
  while (hosts.length > 0) {
    try {
      hosts.pop().dispose()
    } catch {
      /* 清理失败不影响结论 */
    }
  }
  while (roots.length > 0) {
    try {
      rmSync(roots.pop(), { recursive: true, force: true })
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

test('版本/inject：0.3.x；inject 只要求 native 服务（sessions/subagents 不阻塞装载）', () => {
  assert.match(PLUGIN_VERSION, /^0\.3\./)
  // 真实 Cordis v4 对 inject 里每个服务都要求已 provide；sessions/subagents 是运行时依赖，不能放必需 inject。
  assert.deepEqual(inject, ['agents', 'goals', 'llm'])
})

test('独立加载：续接服务由同作用域公开查询提供，不要求宿主开放属性读取', async () => {
  const fake = installFake()
  const h = setup()
  const ctx = h.host.ctx
  const get = ctx.get?.bind(ctx)
  const service = Object.freeze({ marker: Symbol('scoped') })
  const queries = []
  ctx.get = (name, required) => {
    if (name !== 'subagents') return get?.(name, required)
    queries.push(required)
    return service
  }
  Object.defineProperty(ctx, 'subagents', { configurable: true, get() { throw Error('without inject') } })
  const decision = await h.host.dispatchPreStep({agent:h.agent, messages:[h.host.goalRoundMessage({round:2})], signal:h.controller.signal})
  assert.equal(decision.messages.at(-1).source.kind, 'goal-observer')
  assert.deepEqual(queries, [false])
  assert.equal(fake.calls.factory[0].ctx.subagents, service)
  assert.equal(fake.calls.factory[0].ctx.agents, ctx.agents)
  assert.throws(() => ctx.subagents, /without inject/)
  assert.equal(h.host.llm.calls.length, 0)
})

test('默认 mode=continuable：pre-step 真调用包装 observe，0 次 ctx.llm.stream；来源带 mode 与真实 observerSession', async () => {
  const fake = installFake()
  const h = setup({ config: { provider: 'cfg-p', model: 'cfg-m', maxTokens: 2048, timeoutMs: 120000, objectivePrefix: '[OBS]' }, goal: { objective: '[OBS] 专题：demo-topic。目标：甲' } })
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '核实产物并报数' })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter')
  assert.equal(h.host.llm.calls.length, 0, '默认模式不得直接调用 ctx.llm.stream')
  assert.equal(fake.calls.factory.length, 1, '应只建一个续接包装')
  assert.equal(fake.calls.observe.length, 1)
  const args = fake.calls.observe[0]
  assert.equal(args.parent, h.agent, 'observe 必须收到真实 parent agent（不伪造祖先）')
  assert.equal(args.goal.id, 'goal-1')
  assert.equal(args.timeoutMs, 120000)
  assert.equal(args.agentOptions.provider, 'cfg-p')
  assert.equal(args.agentOptions.model, 'cfg-m')
  assert.equal(args.agentOptions.maxTokens, 2048)
  assert.equal(args.agentOptions.tools, undefined, '⛔ 不得在入口给观察者加工具')
  assert.equal('allow' in args.agentOptions, false)
  assert.match(args.prompt, /本轮权威输入/, 'prompt 必须带权威输入段')
  assert.match(args.prompt, /不执行工具/, 'prompt 必须带既有系统策略')
  assert.match(args.prompt, /demo-topic/, 'prompt 必须带当前 goal')
  const factory = fake.calls.factory[0]
  assert.equal(path.isAbsolute(factory.identityFile), true, 'identityFile 必须是显式绝对路径')
  assert.equal(path.isAbsolute(factory.profileDir), true, 'profileDir 必须是显式绝对路径')
  assert.equal(factory.config.objectivePrefix, '[OBS]', 'objectivePrefix 必须沿 public 配置传给包装')
  assert.equal(factory.config.mode, 'continuable')

  const injected = decision.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.mode, 'continuable')
  assert.equal(injected.source.observerSession, 'fake-child-1')
  assert.match(injected.content[0].text, /核实产物并报数/)
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.provided.goalObserver.mode, 'continuable')
  assert.equal(h.host.calls.terminal, 1)
})

test('显式 mode=stateless 保留旧直调行为；不建包装、来源不造 childId', async () => {
  const fake = installFake()
  const h = setup({ config: { mode: 'stateless' } })
  h.host.llm.push({ text: JSON.stringify({ action: 'continue', instruction: '无状态旧行为' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(fake.calls.factory.length, 0, 'stateless 不得创建续接包装')
  assert.equal(fake.calls.observe.length, 0)
  assert.equal(h.host.llm.calls.length, 1, 'stateless 必须走既有 ctx.llm.stream 路径')
  assert.deepEqual(h.host.llm.calls[0].tools, [])
  const injected = decision.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.mode, 'stateless')
  assert.equal('observerSession' in injected.source, false, 'stateless 不得伪造 childId')
  assert.match(injected.content[0].text, /无状态旧行为/)
  assert.equal(h.host.provided.goalObserver.mode, 'stateless')
})

test('mode 只接受 continuable/stateless：legacy 等别名装载期拒绝（不静默回落）', () => {
  const host = createSimHost()
  hosts.push(host)
  assert.throws(() => apply(host.ctx, { enabled: true, mode: 'legacy' }), /mode 只支持 continuable、stateless/)
  assert.throws(() => apply(host.ctx, { enabled: true, mode: 3 }), /mode 只支持 continuable、stateless/)
})

test('续接包装/SDK 不可用 ⇒ 明确无观察者诊断、0 次无状态调用、原生 goal 轮照常继续', async () => {
  const fake = installFake({ throwOnCreate: new Error("Cannot find module '@deepseek-ai/dsh-subagent'") })
  const h = setup()
  const dispatch = () => h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  const first = await dispatch()
  assert.equal(first.kind, 'enter')
  assert.equal(first.messages.length, 1, '没有观察者指令时只保留原 goal 轮消息')
  assert.equal(h.host.llm.calls.length, 0, '续接不可用时 ⛔ 不得回落到 ctx.llm.stream')
  const diagnosis = errorRecords(h.agent).at(-1)
  assert.ok(diagnosis, '必须留下明确诊断')
  assert.match(recordText(diagnosis), /续接不可用/)
  assert.match(recordText(diagnosis), /没有改用无状态模型调用/)
  assert.match(h.host.logText(), /没有可用的观察者续接/)
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goal().revision, 1)

  // 第二轮仍然 0 次无状态调用；诊断按 agent+goal+code 去重，不刷屏。
  const second = await dispatch()
  assert.equal(second.kind, 'enter')
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(errorRecords(h.agent).length, 1, '同一缺口不重复刷屏')
  assert.equal(fake.calls.factory.length, 2, '每轮尝试建包装（失败不缓存成永久不可用）')
})

test('没有 identityPath / DSH_PROFILE_DIR ⇒ 明确持久身份缺口诊断、0 次调用、不建包装', async () => {
  const fake = installFake({ throwOnCreate: new Error('不应被调用') })
  const saved = process.env.DSH_PROFILE_DIR
  delete process.env.DSH_PROFILE_DIR
  try {
    const host = createSimHost()
    const agent = host.createAgent()
    hosts.push(host)
    apply(host.ctx, { enabled: true })
    const controller = new AbortController()
    const decision = await host.dispatchPreStep({
      agent,
      messages: [host.goalRoundMessage({ round: 2 })],
      signal: controller.signal,
    })
    assert.equal(decision.kind, 'enter')
    assert.equal(host.llm.calls.length, 0)
    assert.equal(fake.calls.factory.length, 0, '身份缺口必须在建包装之前拦下')
    const diagnosis = errorRecords(agent).at(-1)
    assert.ok(diagnosis)
    assert.match(recordText(diagnosis), /持久身份路径|identityPath|profileDir/)
    assert.match(recordText(diagnosis), /没有改用无状态模型调用/)
    assert.equal(host.goal().phase, 'active')
  } finally {
    if (saved === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = saved
  }
})

test('同专题跨 goal/revision：入口沿用同一包装实例，observe 每轮一次（child 复用由包装/池负责）', async () => {
  const fake = installFake()
  const h = setup({ goal: { objective: '[观察者] 专题：topic-x。目标：甲' } })
  fake.control.result = completed('fake-child-topic-x', { action: 'continue', instruction: '第一轮' })
  const first = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(first.messages.at(-1).source.observerSession, 'fake-child-topic-x')

  // 同一 objective 的新 revision（goal 变化由宿主推进，人没有暂停）。
  h.host.setGoal({ revision: 2 })
  fake.control.result = completed('fake-child-topic-x', { action: 'continue', instruction: '第二轮' })
  const second = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(fake.calls.factory.length, 1, '同专题跨 revision 不得重建包装')
  assert.equal(fake.calls.observe.length, 2)
  assert.equal(fake.calls.observe[1].goal.objective, '[观察者] 专题：topic-x。目标：甲')
  assert.equal(fake.calls.observe[1].goal.revision, 2)
  const injected = second.messages.at(-1)
  assert.equal(injected.source.revision, 2)
  assert.equal(injected.source.mode, 'continuable')
  assert.equal(injected.source.observerSession, 'fake-child-topic-x')
  assert.match(injected.content[0].text, /第二轮/)
  assert.equal(h.host.llm.calls.length, 0)
  // ⚠️ 这里只证明入口复用同一包装、把当轮 goal 交给它；真实 child 复用/冷恢复需真池测试。
})

test('在途 goal 改 revision：旧观察结果不应用，真人消息不丢，不触发 driver block', async () => {
  const fake = installFake()
  const h = setup({ driver: 'before' })
  fake.control.observe = async () => {
    // 与旧回归同形：静默改目标（不发 goal/changed），验证「已拿到的旧结果在 next 之后被 inspect 拦下」。
    h.host.userEdit('[观察者] 专题：demo-topic。新目标：乙', { silent: true })
    return completed('fake-child-1', { action: 'continue', instruction: '旧 revision 指令' })
  }
  const messages = [h.host.goalRoundMessage({ round: 2 }), h.host.userMessage('真人：改成新目标')]
  const decision = await h.host.dispatchPreStep({ agent: h.agent, messages, signal: h.controller.signal })

  assert.equal(decision.kind, 'reject', 'goal revision 已变：本轮不得投递旧结果')
  assert.equal(h.host.goal().revision, 2)
  assert.equal(observerRecords(h.agent).length, 0, '旧 revision 的观察结论不得落成指令')
  assert.ok(!(decision.messages ?? []).some((message) => message?.source?.kind === 'goal-observer'))
  assert.equal(h.driver.blocks, 0)
  assert.ok(h.agent.inbox.nextStep.some((message) => message.content?.[0]?.text === '真人：改成新目标'), '真人输入不能丢')
  assert.equal(fake.calls.park.length, 0, 'goal 仍 active+armed（仅 revision 变）时不 park，保留同一 child')
  assert.equal(h.host.llm.calls.length, 0)
})

test('pause：中止在途观察并 park 同专题 child；不注入、不改 goal、不新建', async () => {
  const fake = installFake()
  const h = setup({ driver: 'before' })
  fake.control.observe = (args, control) => new Promise((resolve, reject) => {
    const onAbort = () => {
      control.abortedAt = 'observe'
      reject(args.signal.reason ?? new Error('aborted'))
    }
    if (args.signal.aborted) onAbort()
    else args.signal.addEventListener('abort', onAbort, { once: true })
  })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => fake.calls.observe.length === 1, 'observe 开始')
  h.host.userPause()
  const decision = await pending
  await until(() => fake.calls.park.length === 1, 'park 落定')

  // 模拟 driver 在图瀑布末端按 reservation 拒绝（非生产证据）；关键是本轮不注入、不写 goal。
  assert.equal(decision.kind, 'reject')
  assert.equal(fake.control.abortedAt, 'observe', '必须中止在途续接观察')
  assert.equal(fake.calls.park.length, 1)
  assert.equal(fake.calls.park[0].phase, 'paused')
  assert.equal(observerRecords(h.agent).length, 0)
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(h.host.goal().phase, 'paused')
  assert.equal(h.host.goalCalls.pause.length, 0, '⛔ 观察侧不得 pause')
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(fake.calls.observe.length, 1, '⛔ 不得在 pause 后重试/新建第二次观察')
})

test('用户停止：原样传播 AbortSignal.reason，不写指令/诊断、不 park、不重试', async () => {
  const fake = installFake()
  const h = setup()
  fake.control.observe = (args) => new Promise((resolve, reject) => {
    const onAbort = () => reject(args.signal.reason ?? new Error('aborted'))
    if (args.signal.aborted) onAbort()
    else args.signal.addEventListener('abort', onAbort, { once: true })
  })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => fake.calls.observe.length === 1, 'observe 开始')
  const stopReason = new Error('真人停止（测试注入 reason）')
  h.controller.abort(stopReason)
  await assert.rejects(pending, (error) => {
    assert.equal(error, stopReason, '中止必须原样传播 reason')
    return true
  })
  assert.equal(observerRecords(h.agent).length, 0)
  assert.equal(errorRecords(h.agent).length, 0)
  assert.equal(fake.calls.park.length, 0, '用户停止不是 pause/disarm，不 park')
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.calls.terminal, 0)
})

test('complete：宿主接受后才写完成记录；来源带 mode=continuable 与 observerSession', async () => {
  const fake = installFake()
  const h = setup()
  fake.control.result = completed('fake-child-1', { action: 'complete', evidence: '三轮产物齐全且已核验' })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'reject')
  assert.equal(h.host.goal().phase, 'complete')
  assert.equal(h.host.goalCalls.complete.length, 1)
  const record = observerRecords(h.agent).at(-1)
  assert.ok(record, '宿主接受后才写完成记录')
  assert.equal(record.data.source.mode, 'continuable')
  assert.equal(record.data.source.observerSession, 'fake-child-1')
  assert.equal(record.data.source.decision.action, 'complete')
  assert.match(recordText(record), /观察者判定：complete/)
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(h.driver.blocks, 0)
})

test('卸载：先 disarm 再按包装结论报告身份保留；未确认停止不宣称已停止', async () => {
  const fake = installFake()
  const h = setup()
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '第一轮' })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  fake.control.dispose = async () => ({ confirmed: [{ key: 'fake-key', childId: 'fake-child-1' }], unconfirmed: [], persisted: 'ok' })
  h.host.dispose()
  await until(() => /观察者身份已保留/.test(h.host.logText()), 'dispose 收尾日志')

  assert.equal(h.host.goalCalls.disarm.length, 1, '卸载仍要 disarm 前缀 active goal')
  assert.equal(h.host.goal().activation, 'disarmed')
  assert.match(h.host.logText(), /观察者身份已保留/)
})

test('卸载：包装 dispose 返回写盘失败/未确认时不宣称身份已保留', async () => {
  const fake = installFake()
  const h = setup()
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '第一轮' })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  fake.control.dispose = async () => ({ confirmed: [], unconfirmed: [{ key: 'fake-key', childId: 'fake-child-1' }], persisted: 'failed' })
  h.host.dispose()
  await until(() => /写盘未确认/.test(h.host.logText()), 'dispose 收尾日志')

  assert.match(h.host.logText(), /写盘未确认/)
  assert.match(h.host.logText(), /不宣称重载后能续同一 child/)
})

test('卸载：包装没有 dispose() 时只落盘当前身份并明确 warn，未宣称同 child 已停止', async () => {
  const fake = installFake({ noDispose: true })
  const h = setup()
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '第一轮' })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  h.host.dispose()
  await until(() => /没有 dispose\(\)/.test(h.host.logText()), 'persist 收尾日志')

  assert.match(h.host.logText(), /没有 dispose\(\)/)
  assert.match(h.host.logText(), /未宣称同一 child 已停止/)
  assert.doesNotMatch(h.host.logText(), /观察者身份已保留（confirmed=/)
})

test('父会话释放（agent/disposed）：中止在途并把该父名下续接身份转入挂起（不新建、不删身份）', async () => {
  const fake = installFake()
  const h = setup()
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '第一轮' })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await h.host.emit('agent/disposed', { agent: h.agent })
  await until(() => fake.calls.disposeParent.length === 1, 'disposeParent 调用')

  assert.equal(fake.calls.disposeParent[0], h.agent, '必须按真实父 agent 挂起，不伪造祖先')
  assert.equal(fake.calls.observe.length, 1, '释放后不得再发起新的观察')
})

test('R003：观察输入带专题 STATUS 与 TOPIC 最新节，不能只凭 recentEvents 推断没有 baseline', async () => {
  const fake = installFake()
  const root = tempRoot()
  const topicDir = path.join(root, 'AutoDL实验', '实验分析', 'topics', 'demo-topic')
  mkdirSync(topicDir, { recursive: true })
  writeFileSync(path.join(topicDir, 'STATUS.md'), '# 现状\n\n## 2 一句话现状\n\n已有冻结 baseline（E5）与当前最优读数 297944。\n', 'utf8')
  writeFileSync(path.join(topicDir, 'TOPIC.md'), '# 主文档\n\n## 8 旧节\n\n旧内容。\n\n### 8.53 最新节\n\n最新节内容。\n', 'utf8')
  const h = setup({
    agentOptions: { header: { cwd: root } },
    goal: { objective: '[观察者] 专题：demo-topic。目标：继续改进' },
  })
  fake.control.result = completed('fake-child-1', { action: 'continue', instruction: '接着当前最优继续' })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  const prompt = fake.calls.observe[0].prompt
  const authority = prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]
  const input = JSON.parse(authority)
  assert.equal(input.topicState.topic, 'demo-topic')
  assert.equal(input.topicState.available, true)
  assert.match(input.topicState.status.text, /已有冻结 baseline（E5）/)
  assert.match(input.topicState.topicLatest.text, /最新节内容/)
  assert.doesNotMatch(input.topicState.topicLatest.text, /旧内容/, '只带 TOPIC 最新节，不带旧节')
  assert.match(prompt, /不能只凭它推断「尚无任何 baseline 或实验结果」/)
})

test('普通 goal（无前缀）不触发续接包装、也不直调模型', async () => {
  const fake = installFake()
  const h = setup({ goal: { objective: '普通目标，不归观察者管' } })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(fake.calls.factory.length, 0)
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(observerRecords(h.agent).length, 0)
})
