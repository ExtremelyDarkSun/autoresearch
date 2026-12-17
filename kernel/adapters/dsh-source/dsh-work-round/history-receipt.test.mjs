// GENERATED-BY: DSH 独立修复子会话 2026-12-15
// LAST-EDIT: 2026-12-15 初版
// PURPOSE: 用合成事件核验历史回执与替换边界，不启动插件或执行真实操作。
// ORIGIN: none
// CUMULATIVE-DELTA: 覆盖精确替换、失败关闭和 Python 状态不匹配。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFacts, detectOverallCoverage } from './core.mjs'
import { replacedFinishReceipt } from './index.mjs'

function fixture() {
  const rows = []
  const push = (type, data, surfaceOp) => rows.push({ seq: rows.length, type, data, surfaceOp })
  const text = text => [{type: 'text', text}]
  const compress = (compactionId, shadowedSeqs) => {
    const start = shadowedSeqs[0], end = shadowedSeqs.at(-1)
    const content = text('This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context. ' + compactionId)
    push('compaction/start', {turn: 3, compactionId})
    push('compaction/summary', {compactionId, shadowedSeqs, shadowedRange: {start, end}, summary: structuredClone(content)})
    push('user/message', {source: {kind: 'compact-checkpoint', compactionId}, content}, {op: 'replace', startSeq: start, endSeq: end})
    push('compaction/end', {turn: 3, compactionId})
  }
  push('user/message', {}, 'append')
  compress('prior', [0])
  const args = {action: 'finish', exp: 'exp-a', round_id: 'round-a'}
  const pending = {exp: args.exp, round_id: args.round_id, request_id: 'req-a', session_id: 's', summary: 'summary', evidence_path: 'fixture'}
  const raw = JSON.stringify({tool: 'work_round', ok: true, status: 'finished_awaiting_compaction', action: 'finish', ...args, session: 's', pending})
  const callId = 'finish-call', step = {turn: 2, step: 1}
  push('assistant/message', {toolCalls: [{id: callId}]}, 'append')
  push('tool/call', {...step, callId, name: 'work_round', arguments: JSON.stringify(args)})
  const result = value => ({...step, message: {toolCallId: callId, source: {callId}, isError: false, content: text(value)}})
  push('tool/result', result(raw), 'append')
  push('user/message', {}, 'append')
  push('tool/result', result(raw.slice(0, 150)), {op: 'replace', startSeq: 7, endSeq: 7})
  compress('current', [3, 5, 9])
  const status = {ok: true, rounds: [{session: 's', exp: args.exp, round_id: args.round_id, compaction: {pending: true, request_id: pending.request_id}}]}
  return {rows, status, pending}
}
function recover({rows, status}) {
  const facts = readFacts(rows)
  return replacedFinishReceipt(rows, facts.calls.get('finish-call'), facts.results.get('finish-call'), 's', status)
}

test('唯一完整回执提供身份，替换结果仍为唯一覆盖边界', () => {
  const f = fixture(), snapshot = structuredClone(f)
  assert.deepEqual(recover(f), f.pending)
  assert.deepEqual(f, snapshot)
  const facts = readFacts(f.rows)
  assert.equal(facts.results.get('finish-call').seq, 9)
  assert.equal(detectOverallCoverage(facts, 9).covered, true)
  assert.equal(detectOverallCoverage(facts, 7).covered, false)
})

test('关联、覆盖或 Python 状态有歧义则不提供回执', () => {
  for (const change of [
    r => { r[9].surfaceOp.endSeq = 8 },
    r => { r[9].data.step++ },
    r => { r[9].data.message.source.callId = 'other' },
    r => { r[9].data.message.content[0].text = 'x'.repeat(150) },
    r => { r[9].data.message.content = r[7].data.message.content },
    r => { r[7].data.message.isError = true },
    r => { r[11].data.shadowedSeqs = [3, 9] },
    r => { r[12].data.content[0].text += 'changed' },
    r => { r[2].data.shadowedRange.end = 1 },
    r => { r[13].data.error = 'failed' },
    r => { r.push({...r[7], seq: r.length}) },
    r => { r.push({...r[9], seq: r.length, type: 'user/message'}) },
    r => { const other = structuredClone(r[7]); other.data.message.toolCallId = other.data.message.source.callId = 'another'; r.push({...other, seq: r.length}) },
    (_, s) => { s.rounds[0].compaction.pending = false },
    (_, s) => { s.rounds[0].compaction.request_id = 'other' },
    (_, s) => { s.rounds[0].session = 'other' },
  ]) {
    const f = fixture()
    change(f.rows, f.status)
    assert.equal(recover(f), undefined, String(change))
  }
})

test('Python 权威状态缺失、已确认或不匹配时不恢复', () => {
  const statuses = [
    undefined,
    null,
    { ok: true, pending_compaction: [] },
    { ok: true, rounds: [{ session: 's', exp: 'exp-a', round_id: 'round-a', compaction: { pending: false, request_id: 'req-a', acked_at: '2026-12-15T00:00:00Z', ack_scope: 'round', ack_trust: 'hmac' } }] },
    { ok: false, error: 'offline' },
    { ok: true, rounds: [{ session: 's', exp: 'other', round_id: 'round-a', compaction: { pending: true, request_id: 'req-a' } }] },
  ]
  for (const status of statuses) {
    const f = fixture()
    const facts = readFacts(f.rows)
    assert.equal(replacedFinishReceipt(f.rows, facts.calls.get('finish-call'), facts.results.get('finish-call'), 's', status), undefined)
  }
})

test('失败回执、非截短结果和重复历史不得当作成功', () => {
  const changes = [
    r => { const receipt = JSON.parse(r[7].data.message.content[0].text); receipt.ok = false; r[7].data.message.content[0].text = JSON.stringify(receipt) },
    r => { const receipt = JSON.parse(r[7].data.message.content[0].text); receipt.status = 'closed'; r[7].data.message.content[0].text = JSON.stringify(receipt) },
    r => { const receipt = JSON.parse(r[7].data.message.content[0].text); receipt.round_id = 'round-other'; r[7].data.message.content[0].text = JSON.stringify(receipt) },
    r => { r[9].data.message.content[0].text = r[7].data.message.content[0].text },
    r => { r[7].surfaceOp = 'replace' },
    r => { r[7].seq = 7; r[7].data.error = 'failed' },
    r => { r[7].data.message.source.callId = 'other' },
  ]
  for (const change of changes) {
    const f = fixture()
    change(f.rows)
    assert.equal(recover(f), undefined, String(change))
  }
})
