// PURPOSE: 回归「观察者子会话本轮以 stopReason=error 结束」（现场：观察者调用失败：子会话未完成：error
//   已发停止信号，释放状态：ok。）—— 这是观察回合/模型失败，不是框架故障。
//   口径（H6）：观察者模型失败继续宿主原有自动轮；本轮不注入任何观察者指令、不计数失败、不派 frameworkRepair、
//   不写 goal-observer-error 诊断，next() 恰好一次（fail-open）。
//   ⛔ 本修复只改 index.mjs 的入口分类/落账：池的既有失败收尾（retire/换人）与权限、max-tokens、strict hold 判据不变；
//   ⛔ 不把 error 回合的输出当可用回答。
//   ⛔ 假宿主 + 假续接 facade（test-sim-host.mjs / test-continuation-host.mjs）；不代表真实模型/真实宿主。
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createObserverContinuation } from './observer-continuation.mjs'
import { makeHost } from './test-continuation-host.mjs'
import {
  apply,
  __setObserverClock,
  __setObserverContinuationFactory,
} from './index.mjs'
import { SIM_NOW, createSimHost } from './test-sim-host.mjs'

// 现场原文（子会话 error 回合经池/包装上抛后的错误消息）。
const LIVE_ERROR = '子会话未完成：error 已发停止信号，释放状态：ok。'

const hosts = []
const roots = []

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-turn-error-'))
  roots.push(dir)
  return dir
}

function teardown() {
  while (hosts.length > 0) {
    try { hosts.pop().dispose() } catch { /* 清理失败不影响结论 */ }
  }
  __setObserverContinuationFactory(null)
  __setObserverClock(() => SIM_NOW)
  while (roots.length > 0) {
    try { rmSync(roots.pop(), { recursive: true, force: true }) } catch { /* 同上 */ }
  }
}

test.beforeEach(() => {
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(null)
})
test.afterEach(teardown)

/**
 * 假续接 facade：返回现场同形的 unavailable 结果（池在 error 回合后的真实形状），
 * 以及一个正常 completed 结果作正对照。只记录调用，不建真实 child。
 */
function installFake(options = {}) {
  const calls = { factory: 0, observe: [] }
  __setObserverContinuationFactory(async () => {
    calls.factory++
    return {
      async observe(args) {
        calls.observe.push(args)
        if (options.observe) return options.observe(args, calls)
        return {
          status: 'unavailable', key: 'fake-key', code: 'continuation-failed', reason: 'error',
          error: LIVE_ERROR, sessionId: 'fake-child-1', dispose: 'ok', persisted: true, persistError: '',
        }
      },
      async parkFor() { return { key: 'fake-key', parked: true } },
      persist() { return { written: true } },
      async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
      pool: { entries: new Map(), durable: new Map(), async disposeParent() { return { detached: [] } } },
    }
  })
  return calls
}

function setup() {
  const root = tempRoot()
  const host = createSimHost({ goal: {} })
  hosts.push(host)
  const agent = host.createAgent()
  const controller = new AbortController()
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
  })
  return { host, agent, controller }
}

const records = (agent, kind) => agent.session.events
  .filter((event) => event.type === 'user/message' && event.data?.source?.kind === kind)

test('包装层对照：子会话以 error 结束 ⇒ observe 返回 unavailable + 现场同形 error（池既有收尾不变）', async () => {
  const dir = tempRoot()
  const parent = { id: 'p1' }
  const host = makeHost({ failTurn: true })
  host.agents.set('p1', parent)
  const continuation = await createObserverContinuation({
    ctx: host.ctx, sdk: host.sdk, identityFile: path.join(dir, 'identity.json'),
  })
  const goal = { id: 'g1', revision: 1, objective: '[观察者] 专题：demo-topic。目标：甲' }
  const out = await continuation.observe({ parent, goal, prompt: 'p', timeoutMs: 1000 })
  assert.equal(out.status, 'unavailable')
  assert.equal(out.reason, 'error')
  assert.match(out.error, /子会话未完成：error 已发停止信号，释放状态：ok。/, 'error 原文必须与现场一致（入口按它分类）')
  await continuation.dispose()
})

test('入口（H6）：子会话 error 回合 ⇒ fail-open 进入，不注入指令、不写诊断、不计失败、不派修', async () => {
  const calls = installFake()
  const h = setup()
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter', '必须按原生轮 fail-open 进入')
  assert.equal(decision.messages.length, 1, '本轮不注入任何观察者指令，只保留原 goal 轮消息')
  assert.equal(calls.observe.length, 1, 'unavailable 不是 max-tokens/空回答/解析失败：不在本轮重问')
  assert.equal(records(h.agent, 'goal-observer').length, 0)
  assert.equal(records(h.agent, 'goal-observer-error').length, 0,
    '观察回合失败不是框架故障：不写 goal-observer-error 诊断（不计数失败、不派修）')
  assert.match(h.host.logText(), /本轮子会话以 error 结束/, '只留 warn 说明')
  assert.doesNotMatch(h.host.logText(), /观察者调用失败/, '不再记录为观察者调用失败')
  assert.doesNotMatch(h.host.logText(), /framework_repair|frameworkRepair|自动派工/, '不派 frameworkRepair')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(h.host.llm.calls.length, 0, 'continuable 路径不回落 stateless 直调')
})

test('入口正对照：正常 completed 回答仍注入指令（error 分支没有吞掉成功路径）', async () => {
  const calls = installFake({
    observe: async () => ({
      status: 'completed', key: 'fake-key', sessionId: 'fake-child-1',
      output: JSON.stringify({ action: 'continue', instruction: '核实产物并报数', evidence: '正对照' }),
      turn: 1, fresh: true,
    }),
  })
  const h = setup()
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(calls.observe.length, 1)
  const injected = decision.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.mode, 'continuable')
  assert.equal(injected.source.observerSession, 'fake-child-1')
  assert.match(injected.content[0].text, /核实产物并报数/)
  assert.equal(records(h.agent, 'goal-observer-error').length, 0)
})
