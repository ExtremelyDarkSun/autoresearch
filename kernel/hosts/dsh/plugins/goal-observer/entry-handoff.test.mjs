// GENERATED-BY: DSH 子 agent（observer-handoff-wiring-round49，2026-12-10 +08:00）
// LAST-EDIT: 2026-12-10 02:15 +08:00（`Get-Date` 实测）：首版。
// PURPOSE: index.mjs 的提问转交接线断言：出厂 disabled / passive / stateless 不提供 goalObserver 转交服务；
//          显式 enabled + continuable 才提供 questionHandoffApi='1' 与 notifyQuestion；DELIVERY_UNKNOWN 走保持、
//          0 次无状态回退、文案是「上次调用结果未知」而不是「已停止」。
// ORIGIN: 父 2026-12-10 任务；observer-core.normalizeSettings；index.apply。
// BOUNDARY: 假宿主 + fake 续接；不加载真实 SDK / 不建 child / 不发通知 / 不碰 profile。
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { apply, __setObserverContinuationFactory } from './index.mjs'
import { normalizeSettings } from './observer-core.mjs'
import { createSimHost } from './test-sim-host.mjs'

const roots = []
const tempRoot = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-handoff-entry-'))
  roots.push(dir)
  return dir
}
after(() => {
  for (const dir of roots.splice(0)) {
    try { rmSync(dir, { recursive: true, force: true }) } catch { /* 清理失败不影响结论 */ }
  }
  __setObserverContinuationFactory(null)
})

function setup(config = {}, handoff = null) {
  const root = tempRoot()
  const host = createSimHost({ goal: { objective: '[观察者] 专题：t1。目标：测试', phase: 'active', activation: 'armed', roundsStarted: 0 } })
  const agent = host.createAgent()
  apply(host.ctx, {
    enabled: true,
    identityPath: path.join(root, 'identity.json'),
    profileDir: root,
    ...config,
    ...(handoff ? { questionHandoff: { ...handoff, workspaceRoot: handoff.workspaceRoot ?? root } } : {}),
  })
  return { host, agent, root, controller: new AbortController() }
}

const records = (agent, kind) => agent.session.events.filter(e => e.type === 'user/message' && e.data?.source?.kind === kind)
const textOf = e => (e?.data?.content ?? []).filter(b => b?.type === 'text').map(b => b.text).join('')

test('默认/未启用 questionHandoff：goalObserver 不暴露转交 API', () => {
  const { host } = setup()
  const service = host.provided.goalObserver
  assert.ok(service)
  assert.equal(service.questionHandoffApi, undefined)
  assert.equal(service.notifyQuestion, undefined)
})

test('observeOnly=true：不提供 goalObserver（passive 不暴露）', () => {
  const { host } = setup({ observeOnly: true, questionHandoff: { enabled: true, workspaceRoot: 'C:\\x' } })
  assert.equal(host.provided.goalObserver, undefined)
})

test('显式 enabled + continuable：暴露 api=1 与可调用 notifyQuestion', () => {
  const { host } = setup({}, { enabled: true })
  const service = host.provided.goalObserver
  assert.equal(service.questionHandoffApi, '1')
  assert.equal(typeof service.notifyQuestion, 'function')
})

test('stateless：enabled 也 fail closed，不暴露转交 API', () => {
  const { host } = setup({ mode: 'stateless' }, { enabled: true })
  const service = host.provided.goalObserver
  assert.equal(service.questionHandoffApi, undefined)
  assert.equal(service.notifyQuestion, undefined)
})

test('配置收口：默认关闭且 bindingService=topicBinding；enabled 时相对 workspaceRoot 装载期拒绝', () => {
  const cfg = normalizeSettings({ enabled: true })
  assert.equal(cfg.questionHandoff.enabled, false)
  assert.equal(cfg.questionHandoff.bindingService, 'topicBinding')
  assert.throws(() => setup({}, { enabled: true, workspaceRoot: 'relative/ws' }), /workspaceRoot 必须是绝对路径/)
})

test('DELIVERY_UNKNOWN：保持文案「上次调用结果未知」，0 次无状态回退、不说已停止', async () => {
  const root = tempRoot()
  __setObserverContinuationFactory(async () => ({
    async observe() { throw Object.assign(new Error('调用结果未知'), { code: 'DELIVERY_UNKNOWN' }) },
    async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
    persist() { return true },
  }))
  const host = createSimHost({ goal: { objective: '[观察者] 专题：t1。目标：测试', phase: 'active', activation: 'armed', roundsStarted: 0 } })
  const agent = host.createAgent()
  apply(host.ctx, { enabled: true, identityPath: path.join(root, 'identity.json'), profileDir: root })
  const before = host.llm.calls.length
  const decision = await host.dispatchPreStep({
    agent,
    messages: [host.goalRoundMessage({ round: 1 })],
    signal: new AbortController().signal,
  })
  assert.equal(decision.kind, 'enter')
  assert.equal(host.llm.calls.length, before, '⛔ 不得回退到无状态直调')
  const errors = records(agent, 'goal-observer-error')
  assert.ok(errors.length >= 1)
  const text = textOf(errors.at(-1))
  assert.match(text, /上次调用结果未知/)
  assert.match(text, /不是「已停止」/)
  assert.equal(agent.session.events.some(e => e.data?.source?.kind === 'goal-observer'), false, '无观察者指令注入')
})
