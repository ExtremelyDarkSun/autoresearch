// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。纯逻辑离线回归：参数防伪（证据里的 call_id 可以给、session/host_attested 不能给）、
//   证据核验（配对结果/本轮之后/错误结果/文件 sha 不一致/metric 降级）、finish 门（无 met 不算 success）、
//   边界定位（真实 finish 结果的 seq）、压缩覆盖判定（含负例：未含 end、压到 finish 之后）、
//   skip/null 一律不当 retained、严格 typed 非收缩判据、分域 HMAC 证据签名与压缩证词、工作线换标签防护。
// PURPOSE: 让 Host 侧机械核验在**没有真实 Host**的情况下也能被反复验证；全部离线、不联网、不碰真实 profile。
// ORIGIN: 宿主契约 packages/core/session/src/types.ts（tool/call、tool/result、compaction/summary）；
//         packages/compaction/compaction/src/index.ts（IncrementalCompactionOutcome / NoShrink 错误口径）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import {
  ACTIONS, EVIDENCE_FORBIDDEN_KEYS, FORBIDDEN_KEYS,
  ackLedgerKey, ackRejectionOf, bareSessionId, blockingPending, buildAttestation, checkWorklineSwitch, deriveWorklineBinding,
  detectOverallCoverage, evidenceBytes, finishGate, hostRecordFileName, isIncrementalNoShrinkError, locateFinishBoundary,
  makeStatFile, normalizeEvidenceItem, normalizeIncrementalOutcome, normalizeRequest, parsePythonEnvelope,
  pendingFromStatus, pythonArgv, readFacts, reconcileRoundFromStatus, requireFinishPending, requireRoundId, sha256Text,
  signHostAttestedEntry, verifyAttestation, verifyEvidence, verifyHostAttestedEntry, verifyIncrementalCoverage,
} from './core.mjs'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'work-round-core-'))

/** 造一条 tool/call 事件。 */
const callEvent = (seq, callId, name, args) => ({ seq, time: seq * 1000, type: 'tool/call', data: { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) } })
/** 造一条 tool/result 事件。 */
const resultEvent = (seq, callId, text, isError = false) => ({
  seq, time: seq * 1000, type: 'tool/result',
  data: { turn: 1, step: 1, message: { role: 'toolResult', toolCallId: callId, content: [{ type: 'text', text }], isError } },
})
/** 造一条 user/message 事件（surface 节点）。 */
const userEvent = seq => ({ seq, time: seq * 1000, type: 'user/message', data: { turn: 1, step: 1, message: { role: 'user', content: [{ type: 'text', text: `u${seq}` }] } } })

test('参数防伪：证据可引用 call_id，但 session/agent/host_attested 一律拒绝', () => {
  const base = { exp: 'e1', workline: 'w1' }
  // evidence.call_id 必须能通过（用真实调用做证据）
  const request = normalizeRequest('finish', {
    ...base, action: 'finish', round_id: 'r1', verdict: 'success', summary: 's',
    evidence: [{ criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-1', tool: 'pwsh', code: 'PASS' }],
  })
  assert.equal(request.evidence.length, 1)
  assert.equal(request.evidence[0].call_id, 'call-1')
  // 顶层身份键（含 call_id）拒绝
  for (const key of ['session', 'session_id', 'agent', 'call_id']) {
    assert.throws(() => normalizeRequest('status', { exp: 'e1', [key]: 'x' }), error => error.code === 'WORK_ROUND_INPUT_SPOOF')
  }
  // 证据里的 Host 专属字段拒绝
  for (const key of EVIDENCE_FORBIDDEN_KEYS) {
    if (key === 'session' || key === 'session_id' || key === 'sessionId' || key === 'agent' || key === 'agent_id') continue
    assert.throws(() => normalizeEvidenceItem({ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'c1', [key]: 'x' }, 0), error => error.code === 'WORK_ROUND_EVIDENCE_FORGED')
  }
  assert.ok(FORBIDDEN_KEYS.includes('call_id'), '顶层 call_id 属于伪造键')
})

test('证据核验：配对结果、本轮之后、非错误、code 命中才 met', () => {
  const events = [
    callEvent(0, 'call-old', 'pwsh', { command: 'x' }),
    resultEvent(1, 'call-old', 'OLD_PASS'),
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1' })),
    callEvent(4, 'call-new', 'pwsh', { command: 'y' }),
    resultEvent(7, 'call-new', 'ALL TESTS PASS'),
    callEvent(8, 'call-unpaired', 'pwsh', { command: 'z' }),
    callEvent(9, 'call-error', 'pwsh', { command: 'w' }),
    resultEvent(10, 'call-error', 'boom', true),
  ]
  const facts = readFacts(events)
  const statFile = () => ({ exists: false, reason: '无文件' })
  // 配对的、本轮之后的、非错误、code 命中 ⇒ met
  const ok = verifyEvidence({
    evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-new', tool: 'pwsh', code: 'ALL TESTS PASS' }],
    facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile,
  })
  assert.equal(ok.ok, true)
  assert.equal(ok.metCount, 1)
  assert.equal(ok.hostVerifiedCount, 1)
  assert.equal(ok.entries[0].source, 'host')
  assert.equal(ok.entries[0].pairing.result_seq, 7)
  // 未配对调用
  const unpaired = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-unpaired' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(unpaired.ok, false)
  assert.equal(unpaired.code, 'WORK_ROUND_EVIDENCE_RESULT_MISSING')
  // 早于本轮 begin 的调用
  const old = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-old' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(old.code, 'WORK_ROUND_EVIDENCE_BEFORE_ROUND')
  // 错误结果不能当 met 证据；但 not_met 需要保留「这次调用确实失败」的证据
  const error = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-error' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(error.code, 'WORK_ROUND_EVIDENCE_TOOL_ERROR')
  const failedEvidence = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'not_met', call_id: 'call-error' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(failedEvidence.ok, true, 'not_met 的错误配对结果应保留给 Python 核')
  assert.equal(failedEvidence.entries[0].pairing.is_error, true)
  // code 不在结果里
  const codeMiss = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-new', code: 'NOT_THERE' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(codeMiss.code, 'WORK_ROUND_EVIDENCE_CODE')
  // 工具名张冠李戴
  const toolMiss = verifyEvidence({ evidence: [{ criterion: 'c', kind: 'host_attested', outcome: 'met', call_id: 'call-new', tool: 'read' }], facts, beginResultSeq: 3, projectRoot: tmpRoot, statFile })
  assert.equal(toolMiss.code, 'WORK_ROUND_EVIDENCE_TOOL_MISMATCH')
})

test('证据核验：产物 sha256 必须与 Host 计算一致，metric 无路径要降级', () => {
  const file = path.join(tmpRoot, 'artifact.txt')
  fs.writeFileSync(file, 'hello work round')
  const realSha = sha256Text('hello work round')
  const statFile = makeStatFile(tmpRoot, fs)
  const facts = { calls: new Map(), results: new Map(), summaries: [], compactionEnds: new Map(), turnEnds: [], lastSeq: 0 }
  const good = verifyEvidence({
    evidence: [{ criterion: 'c', kind: 'artifact', outcome: 'met', path: 'artifact.txt', sha256: realSha }],
    facts, beginResultSeq: undefined, projectRoot: tmpRoot, statFile,
  })
  assert.equal(good.ok, true)
  assert.equal(good.entries[0].sha256, realSha)
  assert.equal(good.entries[0].source, 'file')
  const bad = verifyEvidence({
    evidence: [{ criterion: 'c', kind: 'artifact', outcome: 'met', path: 'artifact.txt', sha256: 'f'.repeat(64) }],
    facts, beginResultSeq: undefined, projectRoot: tmpRoot, statFile,
  })
  assert.equal(bad.code, 'WORK_ROUND_EVIDENCE_SHA_MISMATCH')
  const missing = verifyEvidence({
    evidence: [{ criterion: 'c', kind: 'test_result', outcome: 'met', path: 'nope.txt' }],
    facts, beginResultSeq: undefined, projectRoot: tmpRoot, statFile,
  })
  assert.equal(missing.code, 'WORK_ROUND_EVIDENCE_FILE')
  const metric = verifyEvidence({
    evidence: [{ criterion: 'c', kind: 'metric', outcome: 'met', value: 0.92 }],
    facts, beginResultSeq: undefined, projectRoot: tmpRoot, statFile,
  })
  assert.equal(metric.ok, true, '纯模型声明不致命，但必须降级')
  assert.equal(metric.entries[0].outcome, 'inconclusive')
  assert.equal(metric.metCount, 0)
  // 降级后的 metric 不能支撑 success
  const gate = finishGate({ verdict: 'success', summary: 's', verification: metric })
  assert.equal(gate.ok, false)
  assert.equal(gate.code, 'WORK_ROUND_EVIDENCE_INSUFFICIENT')
})

test('finish 门：success 必须有主机可核的 met 证据；summary 必填', () => {
  const verification = { ok: true, metCount: 0, entries: [], issues: [] }
  assert.equal(finishGate({ verdict: 'success', summary: 's', verification }).code, 'WORK_ROUND_EVIDENCE_INSUFFICIENT')
  assert.equal(finishGate({ verdict: 'ended_unmet', summary: 's', verification }).ok, true, '未达成允许无 met 证据')
  assert.equal(finishGate({ verdict: 'success', summary: '', verification: { ...verification, metCount: 1 } }).code, 'WORK_ROUND_SUMMARY_REQUIRED')
})

test('边界定位：finish 结果 seq（不是 surface 末尾），且 finish 之后的消息要保留', () => {
  const events = [
    callEvent(2, 'call-begin', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'call-begin', JSON.stringify({ ok: true, round_id: 'r1' })),
    callEvent(10, 'call-finish', 'work_round', { action: 'finish', exp: 'e1', round_id: 'r1' }),
    resultEvent(11, 'call-finish', JSON.stringify({ tool: 'work_round', status: 'finished_awaiting_compaction' })),
    userEvent(20),
  ]
  const facts = readFacts(events)
  const surface = [2, 3, 11, 20]
  const boundary = locateFinishBoundary({ facts, finishCallId: 'call-finish', surfaceNodes: surface })
  assert.equal(boundary.ok, true)
  assert.equal(boundary.end, 11)
  assert.deepEqual(boundary.afterNodes, [20])
  // finish 还没配对：不能在调用内压缩
  const factsNoResult = readFacts(events.filter(event => event.seq !== 11))
  const unpaired = locateFinishBoundary({ facts: factsNoResult, finishCallId: 'call-finish', surfaceNodes: [2, 3, 20] })
  assert.equal(unpaired.ok, false)
  assert.equal(unpaired.code, 'WORK_ROUND_BOUNDARY_UNPAIRED')
  // surface 读不到 ⇒ 不确认
  const unknown = locateFinishBoundary({ facts, finishCallId: 'call-finish', surfaceNodes: undefined })
  assert.equal(unknown.code, 'WORK_ROUND_SURFACE_UNKNOWN')
})

test('覆盖核验：shadowedSeqs 必须含 finish 结果，且不能压掉 finish 之后的消息', () => {
  const okResult = { compactionId: 'c1', shadowedSeqs: [2, 3, 11], shadowedRange: { start: 2, end: 11 } }
  assert.equal(verifyIncrementalCoverage({ result: okResult, end: 11, afterNodes: [20], afterSurface: [2, 3, 30, 20] }).ok, true)
  const notCovering = verifyIncrementalCoverage({ result: { shadowedSeqs: [2, 3] }, end: 11, afterNodes: [20], afterSurface: [2, 3, 20] })
  assert.equal(notCovering.ok, false)
  assert.equal(notCovering.code, 'WORK_ROUND_COMPACTION_NOT_COVERING')
  const overreach = verifyIncrementalCoverage({ result: okResult, end: 11, afterNodes: [20], afterSurface: [2, 3, 30] })
  assert.equal(overreach.ok, false)
  assert.equal(overreach.code, 'WORK_ROUND_COMPACTION_OVERREACH')
  assert.equal(verifyIncrementalCoverage({ result: null, end: 11 }).ok, false)
  assert.equal(verifyIncrementalCoverage({ result: { shadowedSeqs: [11] }, end: 11, afterNodes: [], afterSurface: undefined }).ok, true)
})

test('整体覆盖：只有成功结束的 compaction summary 覆盖 finish 才算', () => {
  const events = [
    { seq: 5, type: 'compaction/summary', data: { compactionId: 'c1', shadowedSeqs: [2, 3, 11], shadowedRange: { start: 2, end: 11 } } },
    { seq: 6, type: 'compaction/end', data: { compactionId: 'c1' } },
  ]
  const covered = detectOverallCoverage(readFacts(events), 11)
  assert.equal(covered.covered, true)
  const failedEnd = detectOverallCoverage(readFacts([
    ...events.slice(0, 1),
    { seq: 6, type: 'compaction/end', data: { compactionId: 'c1', error: 'boom' } },
  ]), 11)
  assert.equal(failedEnd.covered, false, '失败的 compaction 不能证明覆盖')
  assert.equal(detectOverallCoverage(readFacts([]), 11).covered, false)
})

test('增量返回规整 + 严格非收缩判据：skip/null 不 retained，typed 错误且覆盖边界才 retained', () => {
  assert.deepEqual(normalizeIncrementalOutcome(null), { kind: 'skipped', reason: 'no-outcome' })
  assert.deepEqual(normalizeIncrementalOutcome({ status: 'skipped', reason: 'unbalanced-boundary' }), { kind: 'skipped', reason: 'unbalanced-boundary' })
  assert.equal(normalizeIncrementalOutcome({ status: 'compacted', result: { compactionId: 'c1', shadowedSeqs: [11] } }).kind, 'compacted')
  assert.equal(normalizeIncrementalOutcome({ shadowedSeqs: [11] }).kind, 'compacted', '旧的裸 CompactionResult 仍能识别')
  assert.equal(normalizeIncrementalOutcome({ foo: 1 }).kind, 'unknown')

  class IncrementalCompactionNoShrinkError extends Error {
    constructor(range, shadowedSeqs, shadowedTokenCount, summaryTokenCount) {
      super('summary is not smaller')
      this.name = 'IncrementalCompactionNoShrinkError'
      this.range = range
      this.shadowedSeqs = shadowedSeqs
      this.shadowedTokenCount = shadowedTokenCount
      this.summaryTokenCount = summaryTokenCount
    }
  }
  const typed = new IncrementalCompactionNoShrinkError({ start: 2, end: 11 }, [2, 3, 11], 100, 200)
  assert.equal(isIncrementalNoShrinkError(typed, { end: 11 }).ok, true, 'typed 且覆盖边界 ⇒ 可 retained')
  assert.equal(isIncrementalNoShrinkError(typed, { end: 12 }).ok, false, '错误里的 shadowedSeqs 不含本轮 end ⇒ 不许 retained')
  const generic = Object.assign(new Error('summary is not smaller'), { code: 'summary' })
  assert.equal(isIncrementalNoShrinkError(generic, { end: 11 }).ok, false, '⛔ 不能按 message/code 猜成 retained')
  assert.equal(isIncrementalNoShrinkError(new Error('x'), {}).ok, false)
})

test('证据签名与压缩证词：与 Python 契约一致（host_attested 内部字段 + utf8 key）、确定性（重试逐字节相同）', () => {
  const evidenceKey = 'evidence-secret-0123456789'
  const attestKey = 'attest-secret-0123456789'
  const entry = signHostAttestedEntry({
    entry: {
      criterion: 'c1', kind: 'host_attested', outcome: 'met', call_id: 'call-1', tool: 'pwsh',
      path: 'temp/work_round/evidence/exp-1/round-1/c1-call-1.host.json', sha256: 'b'.repeat(64),
    },
    exp: 'exp-1', roundId: 'round-1', sessionId: 'session-1', secret: evidenceKey, issuedAt: '2026-12-02T00:00:00.000Z',
  })
  assert.equal(entry.host_attested.protocol, 'work-round-evidence/1')
  assert.equal(entry.host_attested.attested_by, 'dsh-host-plugin/work-round')
  assert.equal(entry.host_attested.exp, 'exp-1')
  assert.equal(entry.host_attested.round_id, 'round-1')
  assert.equal(entry.host_attested.session, 'session-1')
  assert.equal(entry.host_attested.criterion, 'c1')
  assert.equal(entry.host_attested.path, 'temp/work_round/evidence/exp-1/round-1/c1-call-1.host.json')
  assert.equal(entry.host_attested.sha256, 'b'.repeat(64))
  assert.equal(entry.host_attested.hmac.length, 64)
  assert.equal(verifyHostAttestedEntry(entry, evidenceKey), true)
  assert.equal(verifyHostAttestedEntry(entry, attestKey), false, '两把密钥不同域')
  const tampered = structuredClone(entry)
  tampered.outcome = 'not_met'
  assert.equal(verifyHostAttestedEntry(tampered, evidenceKey), false, '改条目字段必须验签失败')
  const tamperedPath = structuredClone(entry)
  tamperedPath.path = 'temp/other.json'
  assert.equal(verifyHostAttestedEntry(tamperedPath, evidenceKey), false, '改 path 必须验签失败')
  // 压缩证词：session/scope/covers/summary_sha256/nonce + 同一 utf8 key 约定
  const attestation = buildAttestation({
    roundId: 'round-1', covers: ['round-1'], scope: 'round', sessionId: 'session-1',
    summaryText: 'did work', summaryPath: 'temp/work_round/evidence/exp-1/round-1/round-1.summary.txt',
    outcome: 'compacted', secret: attestKey, issuedAt: '2026-12-02T00:00:00.000Z',
  })
  assert.equal(verifyAttestation(attestation.document, attestKey), true)
  assert.equal(verifyAttestation(attestation.document, evidenceKey), false)
  assert.equal(attestation.document.protocol, 'work-round-compaction/1')
  assert.equal(attestation.document.attested_by, 'dsh-host-plugin/work-round')
  assert.equal(attestation.document.session, 'session-1')
  assert.equal(attestation.document.summary_sha256, sha256Text('did work'))
  assert.ok(attestation.document.nonce.length >= 8)
  const again = buildAttestation({
    roundId: 'round-1', covers: ['round-1'], scope: 'round', sessionId: 'session-1',
    summaryText: 'did work', summaryPath: 'temp/work_round/evidence/exp-1/round-1/round-1.summary.txt',
    outcome: 'compacted', secret: attestKey, issuedAt: '2026-12-02T00:00:00.000Z',
  })
  assert.equal(again.bytes, attestation.bytes, '同输入重试必须逐字节一致（幂等 ack）')
})

test('工作线换标签防护：同 session 同 exp 不许换线，跨 exp 需 independent_of + 独立 objective', () => {
  const binding = { workline: 'w1', exp: 'e1' }
  assert.equal(checkWorklineSwitch({ binding, exp: 'e1', workline: 'w1' }).ok, true)
  const sameExp = checkWorklineSwitch({ binding, exp: 'e1', workline: 'w2' })
  assert.equal(sameExp.ok, false)
  assert.equal(sameExp.code, 'WORK_ROUND_WORKLINE_SWITCH')
  const noDecl = checkWorklineSwitch({ binding, exp: 'e2', workline: 'w2' })
  assert.equal(noDecl.code, 'WORK_ROUND_INDEPENDENT_REQUIRED')
  const wrongDecl = checkWorklineSwitch({ binding, exp: 'e2', workline: 'w2', independentOf: 'w9', objective: 'o' })
  assert.equal(wrongDecl.code, 'WORK_ROUND_INDEPENDENT_MISMATCH')
  const noObjective = checkWorklineSwitch({ binding, exp: 'e2', workline: 'w2', independentOf: 'w1' })
  assert.equal(noObjective.code, 'WORK_ROUND_INDEPENDENT_OBJECTIVE')
  assert.equal(checkWorklineSwitch({ binding, exp: 'e2', workline: 'w2', independentOf: 'w1', objective: 'independent' }).ok, true)
  // 绑定来自真实会话历史（begin 调用参数），不是本轮口头声明
  const events = [
    callEvent(2, 'b1', 'work_round', { action: 'begin', exp: 'e1', workline: 'w1' }),
    resultEvent(3, 'b1', JSON.stringify({ round_id: 'r1' })),
  ]
  assert.deepEqual(deriveWorklineBinding(events, 'e1'), { workline: 'w1', exp: 'e1', roundId: 'r1', seq: 2 })
  assert.equal(deriveWorklineBinding(events, 'e2'), undefined)
})

test('Python argv 固定化：无 shell、无拼接、可选参数顺序稳定（含 @证据文件 / pause / resume）', () => {
  assert.deepEqual(pythonArgv('begin', { exp: 'e1', sessionId: 's1', workline: 'w1', planPath: 'C:/p/plan.md', objective: 'o', criterions: ['c1', 'c2'] }),
    ['begin', '--exp', 'e1', '--session', 's1', '--workline', 'w1', '--plan', 'C:/p/plan.md', '--objective', 'o', '--criterion', 'c1', '--criterion', 'c2'])
  assert.deepEqual(pythonArgv('begin', { exp: 'e1', sessionId: 's1', workline: 'w1', workType: 'framework_repair', objective: 'o', criterions: ['c1'] }),
    ['begin', '--exp', 'e1', '--session', 's1', '--workline', 'w1', '--work-type', 'framework_repair', '--objective', 'o', '--criterion', 'c1'])
  assert.equal(normalizeRequest('begin', { exp: 'e1', workline: 'w1', work_type: 'framework_repair', objective: 'o', criterion: ['c1'] }).workType, 'framework_repair')
  assert.equal(normalizeRequest('begin', { exp: 'e1', workline: 'w1', objective: 'o', criterion: ['c1'] }).workType, undefined)
  assert.throws(() => normalizeRequest('begin', { exp: 'e1', workline: 'w1', work_type: 'nope', objective: 'o', criterion: ['c1'] }),
    error => error.code === 'WORK_ROUND_INPUT_WORK_TYPE')
  assert.throws(() => normalizeRequest('status', { exp: 'e1', work_type: 'research' }),
    error => error.code === 'WORK_ROUND_INPUT_WORK_TYPE')
  assert.deepEqual(pythonArgv('finish', { exp: 'e1', sessionId: 's1', roundId: 'r1', verdict: 'success', evidencePath: 'C:/e.json', summary: 'a; rm -rf /' }),
    ['finish', '--exp', 'e1', '--session', 's1', '--round-id', 'r1', '--verdict', 'success', '--evidence', '@C:/e.json', '--summary', 'a; rm -rf /', '--compaction-policy', 'required'])
  assert.deepEqual(pythonArgv('pause', { exp: 'e1', sessionId: 's1', roundId: 'r1', reason: '等审批', blocker: '外部' }),
    ['pause', '--exp', 'e1', '--session', 's1', '--round-id', 'r1', '--reason', '等审批', '--blocker', '外部'])
  assert.deepEqual(pythonArgv('resume', { exp: 'e1', sessionId: 's1', roundId: 'r1' }),
    ['resume', '--exp', 'e1', '--session', 's1', '--round-id', 'r1'])
  assert.deepEqual(pythonArgv('status', { exp: 'e1' }), ['status', '--exp', 'e1', '--compaction-policy', 'required'])
  assert.deepEqual(pythonArgv('ack-compaction', { exp: 'e1', sessionId: 's1', attestationPath: 'C:/a.json', scope: 'round', covers: ['r1'] }),
    ['ack-compaction', '--exp', 'e1', '--session', 's1', '--attestation', 'C:/a.json', '--scope', 'round', '--covers', 'r1', '--compaction-policy', 'required'])
  // Host 默认声明 required：Host 自己签压缩确认，⛔ 不能靠 Python 默认 none 的巧合；可显式覆盖。
  assert.deepEqual(pythonArgv('status', { exp: 'e1', compactionPolicy: 'none' }), ['status', '--exp', 'e1', '--compaction-policy', 'none'])
})

test('信封解析与 pending/ack 判定：空输出/非 JSON 不算成功（含 Python 实际嵌套字段）', () => {
  assert.deepEqual(parsePythonEnvelope('log line\n{"ok":true,"round_id":"r1"}'), { ok: true, round_id: 'r1' })
  assert.throws(() => parsePythonEnvelope(''), error => error.code === 'WORK_ROUND_PYTHON_EMPTY')
  assert.throws(() => parsePythonEnvelope('not json'), error => error.code === 'WORK_ROUND_PYTHON_SHAPE')
  // Python finish 把 request_id 放在 compaction 里
  assert.deepEqual(
    requireFinishPending({ ok: true, round_id: 'r1', state: 'finished_awaiting_compaction', compaction: { required: true, pending: true, request_id: 'cmp-1' } }, 'r1'),
    { requestId: 'cmp-1', roundId: 'r1' },
  )
  assert.throws(() => requireFinishPending({ ok: true, round_id: 'r1', compaction: { required: false, pending: false } }, 'r1'), error => error.code === 'WORK_ROUND_FINISH_SHAPE')
  assert.throws(() => requireFinishPending({ status: 'finished_awaiting_compaction' }, 'r1'), error => error.code === 'WORK_ROUND_FINISH_SHAPE')
  assert.equal(requireRoundId({ round_id: 'r1' }), 'r1')
  assert.throws(() => requireRoundId({ state: 'open' }), error => error.code === 'WORK_ROUND_BEGIN_SHAPE')
  // Python ack 实际形状：acked 是数组；unsafe-fixture 不算确认
  assert.equal(ackRejectionOf({ ok: true, acked: ['r1'], trust: 'hmac', hmac_verified: true }), undefined)
  assert.notEqual(ackRejectionOf({ ok: true, acked: [] }), undefined, 'acked 为空不算确认')
  assert.notEqual(ackRejectionOf({ ok: true, acked: ['r1'], trust: 'unsafe-fixture' }), undefined, 'unsafe-fixture 不算确认')
  assert.notEqual(ackRejectionOf({ ok: true }), undefined, '没有明确 ack 字段就不算接受')
  const pending = pendingFromStatus({ pending_compaction: [{ request_id: 'q1', round_id: 'r1', workline: 'w1' }] })
  assert.equal(pending.length, 1)
  assert.equal(blockingPending(pending, { sessionId: 's1', workline: 'w1' }).length, 1)
  assert.equal(blockingPending(pending, { sessionId: 's1', workline: 'w2' }).length, 0)
  const evidence = evidenceBytes([{ criterion: 'c', outcome: 'met' }])
  assert.ok(evidence.startsWith('['))
  assert.ok(ACTIONS.includes('pause'))
})

test('与 Python status 对账：只有逐字段匹配 + acked_at + ack_trust=hmac 才算已确认；空/缺字段一律不可判', () => {
  const round = (overrides = {}, compactionOverrides = {}) => ({
    round_id: 'r1', exp: 'e1', session: 'session-s1', state: 'closed',
    compaction: { required: true, pending: false, request_id: 'req-1', acked_at: '2026-12-03T03:43:19.000Z', ack_scope: 'round', ack_trust: 'hmac', ...compactionOverrides },
    ...overrides,
  })
  const status = (rounds, extra = {}) => ({ ok: true, exp: 'e1', pending_compaction: [], rounds, ...extra })
  const spec = { sessionId: 'session-s1', exp: 'e1', roundId: 'r1', requestId: 'req-1' }
  // 正例：HMAC 确认（round / overall 都算）
  assert.equal(reconcileRoundFromStatus(status([round()]), spec).verdict, 'python-acked')
  assert.equal(reconcileRoundFromStatus(status([round({}, { ack_scope: 'overall' })]), spec).verdict, 'python-acked')
  // 会话等价写法（session- 前缀）
  assert.equal(reconcileRoundFromStatus(status([round({ session: 's1' })]), spec).verdict, 'python-acked')
  assert.equal(bareSessionId('session-abc'), 'abc')
  assert.equal(bareSessionId('abc'), 'abc')
  assert.equal(bareSessionId(undefined), '')
  // 空 pending / 没有 rounds / ok=false 都不算确认
  assert.equal(reconcileRoundFromStatus({ ok: true, pending_compaction: [] }, spec).verdict, 'unknown')
  assert.equal(reconcileRoundFromStatus({ ok: false, error: '账读不出来' }, spec).verdict, 'unknown')
  assert.equal(reconcileRoundFromStatus(null, spec).verdict, 'unknown')
  assert.equal(reconcileRoundFromStatus(status([]), spec).verdict, 'unknown', 'status 里没有该轮 ⇒ 不可判')
  // 缺 ack 记录 / trust 不对 / scope 不对
  assert.equal(reconcileRoundFromStatus(status([round({}, { acked_at: undefined })]), spec).verdict, 'unconfirmed-closed')
  assert.equal(reconcileRoundFromStatus(status([round({}, { ack_trust: 'unsafe-fixture' })]), spec).verdict, 'unconfirmed-closed')
  assert.equal(reconcileRoundFromStatus(status([round({}, { ack_scope: 'whatever' })]), spec).verdict, 'unconfirmed-closed')
  // 身份不匹配 / 缺字段：都不得当确认
  assert.equal(reconcileRoundFromStatus(status([round({ session: 'session-other' })]), spec).verdict, 'mismatch')
  assert.equal(reconcileRoundFromStatus(status([round({ session: undefined })]), spec).verdict, 'unknown')
  assert.equal(reconcileRoundFromStatus(status([round({}, { request_id: 'req-other' })]), spec).verdict, 'mismatch')
  assert.equal(reconcileRoundFromStatus(status([round({}, { request_id: undefined })]), spec).verdict, 'unknown')
  // 仍待压缩：同样要求逐字段匹配；requireRequestId 对 pending/acked 两个分支都生效
  const pendingRound = round({ state: 'finished_awaiting_compaction' }, { pending: true, acked_at: undefined, ack_scope: undefined, ack_trust: undefined })
  assert.equal(reconcileRoundFromStatus(status([pendingRound]), spec).verdict, 'python-pending')
  assert.equal(reconcileRoundFromStatus(status([pendingRound]), { ...spec, requestId: 'req-other' }).verdict, 'mismatch')
  assert.equal(
    reconcileRoundFromStatus(status([pendingRound]), { ...spec, requestId: undefined, requireRequestId: true }).verdict,
    'unknown',
    'requireRequestId 且没有预期值 ⇒ 不可判（不据此重建 pending）',
  )
  assert.equal(
    reconcileRoundFromStatus(status([round({}, { request_id: undefined })]), { ...spec, requestId: undefined, requireRequestId: true }).verdict,
    'unknown',
    'requireRequestId 对 acked 分支同样生效',
  )
  // 账本键：session + round，不跨会话
  assert.equal(ackLedgerKey('session-s1', 'r1'), 'session-s1\nr1')
  assert.notEqual(ackLedgerKey('session-s1', 'r1'), ackLedgerKey('session-s2', 'r1'))
})

test('宿主证据文件名：判据原文含 Windows 非法字符也不进文件名，且确定可重试、不同判据不撞名', () => {
  const real = '5 秒快速链与 30 秒昂贵参考实现：六阶段预算与累计截断、接受条件为合法回放+峰值≤48+长度=|V|、昂贵参考从初始提案独立起跑'
  const callId = 'call_00_LRG834LD7L2r33YWwhCt5553'
  const name = hostRecordFileName(real, callId)
  assert.match(name, /^ev-[0-9a-f]{16}-call_00_LRG834LD7L2r33YWwhCt5553\.host\.json$/)
  assert.equal(hostRecordFileName(real, callId), name, '同一判据 + 调用 id 必须得到同一文件名（重试幂等）')
  assert.ok(name.length <= 96, '判据再长也不顶到文件名上限')
  assert.ok(!/[<>:"/\\|?*\u0000-\u001f]/.test(name), 'Windows 非法字符不得进入文件名')
  // 只在非法字符上不同的两条判据仍不得撞名（哈希取自判据原文）
  const a = hostRecordFileName('长度=|V|', callId)
  const b = hostRecordFileName('长度=?V?', callId)
  assert.notEqual(a, b)
  // 同一判据的不同调用 id 仍可区分；非法 call id 被安全替换
  assert.notEqual(hostRecordFileName(real, 'call-a'), hostRecordFileName(real, 'call-b'))
  assert.match(hostRecordFileName(real, 'call/../x'), /^ev-[0-9a-f]{16}-call_\.\._x\.host\.json$/)
  // 实际落盘路径长度（真实 round 目录形状）保持在 Windows 260 以内
  const example = `C:/Users/example/AppData/Local/Temp/ws/temp/work_round/evidence/santa-2026-value-set-search/round-ce36a3a906d696ff/${name}`
  assert.ok(example.length < 260, `完整路径长度 ${example.length} 不得超过 260`)
})
