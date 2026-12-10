// GENERATED-BY: DSH 子 agent（observer-handoff-wiring-round49，2026-12-10 +08:00）
// LAST-EDIT: 2026-12-10 02:15 +08:00（`Get-Date` 实测）：首版。
// PURPOSE: 同一 index 实例 + 真实 wrapper（observer-continuation.mjs）+ 真实池（continuable.mjs）+ 假 SDK：
//          先跑一次普通观察轮种下 child，再 notifyQuestion；证明 route 一致（含 maxTokens）、0 新 start、同 child。
// ORIGIN: 父 2026-12-10 指出 agentOptionsFor 缺 maxTokens 会 route-mismatch。
// BOUNDARY: 不真实 SDK/Agent/Host/DB/profile/网络；fake SDK 只实现 wrapper 真正调用的原生接口。
import { strict as assert } from 'node:assert'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { apply, __setObserverContinuationFactory } from './index.mjs'
import { createObserverContinuation } from './observer-continuation.mjs'
import { createSimHost } from './test-sim-host.mjs'
import { makeHost } from './test-continuation-host.mjs'

const roots = []
after(() => {
  for (const dir of roots.splice(0)) { try { rmSync(dir, { recursive: true, force: true }) } catch { /* 清理 */ } }
  __setObserverContinuationFactory(null)
})

test('普通轮种 child → notify：真实 wrapper route 一致（含 maxTokens）、0 新 start、同 child', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'obs-handoff-wrapper-'))
  roots.push(root)
  const host = makeHost()
  const sim = createSimHost({ goal: { objective: '[观察者] 专题：t1。目标：测试', phase: 'active', activation: 'armed', roundsStarted: 0 } })
  const agent = sim.createAgent()
  agent.session.id = agent.id
  agent.session.header = { id: agent.id, cwd: root }
  __setObserverContinuationFactory(async ({ config, identityFile }) => createObserverContinuation({
    ctx: host.ctx,
    sdk: host.sdk,
    identityFile,
    maxTurns: config.maxTurns,
    maxHistoryChars: config.maxHistoryChars,
    objectivePrefix: config.objectivePrefix,
  }))
  const baseGet = sim.ctx.get
  sim.ctx.get = (name, fallback) => (name === 'agents'
    ? sim.ctx.agents
    : name === 'topicBinding'
      ? { boundTopics: () => [{ id: 't1', generation: 1, session_id: agent.session.id }] }
      : baseGet(name, fallback))
  apply(sim.ctx, {
    enabled: true, provider: 'cfg-p', model: 'cfg-m', maxTokens: 777,
    identityPath: path.join(root, 'identity.json'), profileDir: root,
    questionHandoff: { enabled: true, workspaceRoot: root },
  })
  const signal = new AbortController().signal
  await sim.dispatchPreStep({ agent, messages: [sim.goalRoundMessage({ round: 1 })], signal })
  assert.equal(host.calls.start.length, 1, '普通轮应只 start 一次 child')
  const childId = host.calls.start[0]
  assert.ok(childId)

  const receipt = await sim.provided.goalObserver.notifyQuestion(agent, {
    forwardingRequestId: 'r1',
    questions: [{ id: 'q1', question: 'Q?', options: [{ label: 'A', description: 'd' }] }],
  })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(host.calls.start.length, 1, '提问轮不得新建 child')
  assert.ok(host.calls.send.filter(id => id === childId).length >= 2, `两轮都发到同一 child；receipt=${receipt.status()} reason=${receipt.cancelReason} err=${JSON.stringify(receipt.error)} sends=${JSON.stringify(host.calls.send)}`)
  assert.notEqual(receipt.error?.step, 'observe-failed', `不得 route-mismatch：${JSON.stringify(receipt.error)}`)
  assert.equal(receipt.error?.step, 'ack-invalid', '假 SDK 输出不是 ACK，应在 ACK 处失败（说明 route/child 已通过）')
  assert.equal(receipt.childId, childId)
})
