// PURPOSE: 回归「子会话正常结束但没有文本最终回答」——池不再把它当调用失败抛错/换人。
//   ORIGIN: 现场（第 77 轮观察调用）`completed` + 空 output ⇒ 旧池 `throw new Error('子会话没有本轮最终回答。')`，
//   导致失败计数 + 派修 + 飞书 + retire 该 child。现在的口径：返回 output:'' + empty:true（身份与预算照记），
//   并用 emptyReason（reasoning-only / no-assistant-text）说明为什么空。
//   ⛔ 只改空回答当数据，不改 stopReason 判据、不放宽权限核验、不把 reasoning 当最终回答。
//   ⛔ 假宿主 + 假 SDK（test-continuation-host.mjs）；不代表真实模型/真实宿主。
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createContinuationPool } from './continuable.mjs'
import { createObserverContinuation } from './observer-continuation.mjs'
import { makeHost } from './test-continuation-host.mjs'

async function poolWith(finalOutput) {
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  host.sdk.subagent.finalAssistantOutput = finalOutput
  const pool = await createContinuationPool(host.ctx, {
    sdk: host.sdk,
    allow: [],
    maxTurns: 9,
    maxHistoryChars: 1_000_000,
  })
  return { host, parent, pool }
}

test('空最终回答（正例）：不抛错、返回 empty:true、身份保留且预算照记（0 次 interrupt/drain）', async () => {
  const { host, parent, pool } = await poolWith(() => [])
  const first = await pool.run({ parent, key: 'k', prompt: 'p', timeoutMs: 1000, agentOptions: {} })
  assert.equal(first.stopReason, 'completed')
  assert.equal(first.output, '', '空回答如实返回空串')
  assert.equal(first.empty, true, '必须带 empty:true，调用方才能区分「空回答」与「有答案」')
  assert.equal(first.emptyReason, 'no-assistant-text', '没有任何 assistant 文本块时归因 no-assistant-text')
  assert.equal(host.calls.interrupts, 0, '空回答不是故障：不许 stop 掉观察者 child')
  assert.equal(host.calls.drains, 0, '空回答不是故障：不许 drain')
  assert.equal(pool.pendingStops.has('k'), false, '空回答不留停止墓碑')

  const second = await pool.run({ parent, key: 'k', prompt: 'q', timeoutMs: 1000, agentOptions: {} })
  assert.equal(second.sessionId, first.sessionId, '空回答之后仍复用同一 childId')
  assert.equal(second.turn, first.turn + 1, '空回答这一轮照记轮次预算，下一轮 turn 递增')
  assert.equal(second.empty, true)
  await pool.dispose()
})

test('空回答归因：只有 reasoning 块、正文 0 字符 ⇒ emptyReason=reasoning-only（仍不抛错、不退休）', async () => {
  const { host, parent, pool } = await poolWith(() => [{ type: 'reasoning', text: '{"action":"continue"}' }])
  const result = await pool.run({ parent, key: 'k', prompt: 'p', timeoutMs: 1000, agentOptions: {} })
  assert.equal(result.output, '', 'reasoning 块不得被当最终回答（正文仍然只认 text 块）')
  assert.equal(result.empty, true)
  assert.equal(result.emptyReason, 'reasoning-only')
  assert.equal(host.calls.interrupts, 0)
  assert.equal(pool.pendingStops.has('k'), false)
  await pool.dispose()
})

test('空回答对照：有文本回答时 empty=false、无 emptyReason、output 原样返回', async () => {
  const { parent, pool } = await poolWith(() => [{ type: 'text', text: '{"action":"continue","instruction":"推进"}' }])
  const result = await pool.run({ parent, key: 'k', prompt: 'p', timeoutMs: 1000, agentOptions: {} })
  assert.equal(result.empty, false, '有答案时不得标成空回答')
  assert.equal(result.emptyReason, undefined, '有回答时不许带归因字段')
  assert.equal(result.output, '{"action":"continue","instruction":"推进"}')
  await pool.dispose()
})

test('包装层 observe 透传 empty/emptyReason：status 仍是 completed，不判失败', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-empty-'))
  test.after(() => rmSync(dir, { recursive: true, force: true }))
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  host.sdk.subagent.finalAssistantOutput = () => []
  const continuation = await createObserverContinuation({
    ctx: host.ctx,
    sdk: host.sdk,
    identityFile: path.join(dir, 'identity.json'),
  })
  const out = await continuation.observe({
    parent,
    goal: { id: 'g1', revision: 1, objective: '[观察者] 专题：demo-topic。目标：甲' },
    prompt: 'p',
    timeoutMs: 1000,
  })
  assert.equal(out.status, 'completed')
  assert.equal(out.output, '')
  assert.equal(out.empty, true)
  assert.equal(out.emptyReason, 'no-assistant-text')
  assert.equal(host.calls.interrupts, 0)
  await continuation.dispose()
})
