// GENERATED-BY: 便携移植（DSH agent，2026-12-03）：framework-repair 内核离线回归，夹具改为合成中性身份。
// LAST-EDIT: 2026-12-03 移植批次。相对来源实现的差异：所有夹具里的项目路径、实验编号、命令与插件名
//   都换成中性合成值（`demo/...`）；新增两条参数化断言（searchHints / policyText 生效且默认值不含具体工程）。
//   判定逻辑的断言一条未删、一条未放宽。
// PURPOSE: core.mjs 的离线回归：匹配语义（原样保留 vs 仅错误脱敏）、指纹含 operation、
//          真实 tool/call + tool/result 证据（执行工具 command 字段、后台未完成、退出码）、复试精确匹配与游标过滤。
// ⛔ 夹具按宿主真实事件形状（tool/call 的 data.name + data.arguments 原始 JSON 串；tool/result 的
//   message.source.callId + message.isError），不另造形状。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_POLICY_LINE,
  DEFAULT_SEARCH_HINTS,
  REPAIR_STATUS, assertSameOperation, buildRepairPrompt, desensitize, errorSignature, evaluateReply,
  eventsAfterSeq, exactText, findCommandRun, findRetryEvidence, lastEventSeq, normalizeSubmit, parseReply,
  problemKeyOf, reduceReply, reduceRetry, requestIdOf, searchEvidence, statusText,
} from './core.mjs'

const SHA_A = 'a'.repeat(64)
const FILE = 'kernel/hosts/dsh/plugins/framework-repair/core.mjs'
const COMMAND = 'node --test "kernel/hosts/dsh/plugins/framework-repair/core.test.mjs"'
const OPERATION = 'python -B demo/tool/run_task.py --case demo-1 --action A --execute'

/** 项目内文件核验桩：只认显式登记过的相对路径。 */
function makeStat(entries) {
  return rel => entries[rel] === undefined ? { exists: false } : { exists: true, sha256: entries[rel], size: 10 }
}
/** 宿主形状：tool/call（data.name + data.arguments 原始 JSON 串）。 */
const call = (seq, callId, name, args) => ({ seq, type: 'tool/call', data: { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) } })
/** 宿主形状：tool/result（callId 在 message.source.callId，isError 在 message 上）。 */
const result = (seq, callId, text, { isError = false, error, meta } = {}) => ({
  seq, type: 'tool/result',
  data: { turn: 1, step: 1, message: { source: { kind: 'tool', callId }, isError, content: [{ type: 'text', text }] }, ...(error === undefined ? {} : { error }), ...(meta === undefined ? {} : { meta }) },
})
const searchEvents = () => [call(1, 'c-read', 'read', { path: FILE }), result(2, 'c-read', 'export const x = 1')]
const writeEvents = () => [call(3, 'c-write', 'write', { path: FILE, body: 'x' }), result(4, 'c-write', 'ok')]
// 真实宿主在 tool/result.data.meta 注入 nativeForegroundExit；核验要求可核验退出码，夹具按宿主形状提供默认成功值。
const testEvents = (text = 'ok 3 tests\n# pass 3\n# fail 0', opts = {}) => [
  call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', text, { meta: { nativeForegroundExit: 0 }, ...opts }),
]
const goodEvents = (...extra) => [...searchEvents(), ...writeEvents(), ...testEvents(), ...extra]
const goodReply = (over = {}) => ({
  status: 'ready-for-parent-retry',
  problem: '测试命令没有走真实执行入口',
  search: { searched: [FILE], reused: [{ path: FILE, why: '已有实现' }] },
  changes: [{ path: FILE, kind: 'edit', why: '修正命令' }],
  tests: [{ command: COMMAND, exitCode: 0, output: 'ok' }],
  sources: [{ path: FILE, sha256: SHA_A }],
  continueAt: COMMAND,
  unresolved: [],
  ...over,
})
const evaluationOf = (reply, events, entries = { [FILE]: SHA_A }) => evaluateReply({ reply, events, statFile: makeStat(entries) })

// ══════════════ 匹配语义：原样 vs 只给错误脱敏 ══════════════
test('exactText 原样保留 sha/hex/路径/参数，只有错误指纹允许脱敏', () => {
  const sha = '9f2c4d5e6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d'
  assert.equal(exactText(sha), sha, 'sha 不许被替成 <id>')
  assert.equal(exactText(`  ${sha}  \r\n`), sha)
  assert.equal(exactText(OPERATION), OPERATION, '命令参数不许丢')
  assert.match(desensitize(`${sha} boom`), /<id>/, '只有错误指纹可以脱敏')
  assert.equal(errorSignature(`失败 ${sha}\r\n第二行`), '失败 <id>')
})
test('默认指纹含 original_operation：同 scope 同报错不同操作是两个缺口', () => {
  const base = { scope: 'demo/plugin', capability: 'eval_launch', error: 'exit code 2' }
  const a = problemKeyOf({ ...base, operation: 'run_task.py --action A' })
  const b = problemKeyOf({ ...base, operation: 'run_task.py --action B' })
  assert.notEqual(a, b)
  assert.match(a, /run_task\.py --action A/)
  assert.notEqual(requestIdOf(a), requestIdOf(b))
})
test('同 problemKey 不同原操作：assertSameOperation 拒绝合并', () => {
  const record = { requestId: 'fr-aaaaaaaaaaaa', original: { operation: 'run A' } }
  assert.throws(() => assertSameOperation(record, { original: { operation: 'run B' } }), /FR_PROBLEM_KEY_CONFLICT|拒绝合并/)
  assert.doesNotThrow(() => assertSameOperation(record, { original: { operation: 'run A' } }))
})

// ══════════════ 回传解析 ══════════════
test('parseReply：只接 ready/blocked，围栏 JSON 可解析，其它一律不通过', () => {
  assert.equal(parseReply('{"status":"blocked"}').ok, true)
  assert.equal(parseReply('```json\n{"status":"ready-for-parent-retry"}\n```').ok, true)
  assert.equal(parseReply('{"status":"fixed"}').ok, false)
  assert.equal(parseReply('测试已通过').ok, false)
})

// ══════════════ evaluateReply 正例与各类伪装/缺证据负例 ══════════════
test('全部证据齐全才 ready：搜索在改动前 + 文件存在 + 真实执行结果 exit0 + sha 一致 + continueAt', () => {
  const evaluation = evaluationOf(goodReply(), goodEvents())
  assert.equal(evaluation.status, REPAIR_STATUS.READY, JSON.stringify(evaluation.issues))
  assert.deepEqual(evaluation.evidence.files.map(file => file.sha256), [SHA_A])
  assert.equal(evaluation.evidence.searchBeforeWrite, true)
  assert.equal(evaluation.evidence.tests[0].ok, true)
  assert.equal(evaluation.evidence.tests[0].command, COMMAND)
})
test('伪装一：read 参数里含测试命令不能当测试执行', () => {
  const events = [...searchEvents(), ...writeEvents(), call(5, 'c-read2', 'read', { path: COMMAND }), result(6, 'c-read2', 'ok')]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /没有执行类工具/)
})
test('伪装二：echo 包命令不能冒充执行（command 字段必须逐字相等）', () => {
  const events = [...searchEvents(), ...writeEvents(), call(5, 'c-echo', 'pwsh', { command: `echo ${COMMAND}` }), result(6, 'c-echo', 'ok')]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /没有执行类工具/)
})
test('负例：测试结果 isError ⇒ 不算通过', () => {
  const events = [...searchEvents(), ...writeEvents(), ...testEvents('boom', { isError: true, error: { name: 'Error', code: 'FAILED' } })]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /工具结果标记为错误/)
})
test('负例：pwsh 后台未完成（[still running... moved to background]）不算 passed', () => {
  const events = goodEvents()
  events[events.length - 1] = result(6, 'c-test', '[still running... moved to background] job id: 3')
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /后台|未完成/)
})
test('负例：工具结果带 error 元数据（即使 isError 字段缺失）不算 completed', () => {
  const events = goodEvents()
  events[events.length - 1] = result(6, 'c-test', '# pass 1', { error: { name: 'Error', code: 'FAILED' } })
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /error 元数据/)
})
test('后台作业：pwsh 初始 [still running... job id 820] + 正确 job_output 完成 exit0 ⇒ ready', () => {
  const background = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job', 'job_output', { job_id: '820' }), result(8, 'c-job', '# pass 3\nExit code: 0'),
  ]
  const evaluation = evaluationOf(goodReply(), background)
  assert.equal(evaluation.status, REPAIR_STATUS.READY, JSON.stringify(evaluation.issues))
  assert.equal(evaluation.evidence.tests[0].via, 'job_output')
  assert.equal(evaluation.evidence.tests[0].exitCode, 0)
})
test('后台作业：第一次 job_output 仍 running、第二次才 completed ⇒ 取真实最终结果（不被第一条挡住）', () => {
  const events = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job-1', 'job_output', { job_id: '820' }), result(8, 'c-job-1', '[still running... moved to background] job id: 820'),
    call(9, 'c-job-2', 'job_output', { job_id: '820' }), result(10, 'c-job-2', '# pass 3\nExit code: 0'),
  ]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.READY, JSON.stringify(evaluation.issues))
  assert.equal(evaluation.evidence.tests[0].via, 'job_output')
  assert.equal(evaluation.evidence.tests[0].jobCallId, 'c-job-2', '必须取第二次（真实完成）的那条')
  assert.equal(evaluation.evidence.tests[0].exitCode, 0)
})
test('后台作业负例：多次 job_output 全部仍 running ⇒ 不通过（不能把中途查询当完成）', () => {
  const events = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job-1', 'job_output', { job_id: '820' }), result(8, 'c-job-1', '[still running... moved to background] job id: 820'),
    call(9, 'c-job-2', 'job_output', { job_id: '820' }), result(10, 'c-job-2', '[still running... moved to background] job id: 820'),
  ]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /没有完成|未完成|后台/)
})
test('后台作业负例：错 job id / 未完成 / 被取消 都不算通过', () => {
  const wrongJob = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job', 'job_output', { job_id: '999' }), result(8, 'c-job', 'Exit code: 0'),
  ]
  assert.equal(evaluationOf(goodReply(), wrongJob).status, REPAIR_STATUS.BLOCKED)
  const unfinished = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job', 'job_output', { job_id: '820' }), result(8, 'c-job', '[still running... moved to background] job id: 820'),
  ]
  const unfinishedEval = evaluationOf(goodReply(), unfinished)
  assert.equal(unfinishedEval.status, REPAIR_STATUS.BLOCKED)
  assert.match(unfinishedEval.issues.join('\n'), /没有完成|未完成|后台/)
  const cancelled = [
    ...searchEvents(), ...writeEvents(),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '[still running... moved to background] job id: 820'),
    call(7, 'c-job', 'job_output', { job_id: '820' }), result(8, 'c-job', 'job 820 cancelled by user'),
  ]
  assert.equal(evaluationOf(goodReply(), cancelled).status, REPAIR_STATUS.BLOCKED)
})
test('同一命令执行多次：以最后一次执行为最终证据（早期失败不掩盖，也不挑一次通过的）', () => {
  const base = [...searchEvents(), ...writeEvents()]
  const earlyFail = [
    call(7, 'c-test-1', 'pwsh', { command: COMMAND }), result(8, 'c-test-1', 'Exit code: 1'),
    call(9, 'c-test-2', 'pwsh', { command: COMMAND }), result(10, 'c-test-2', '# pass 3\nExit code: 0'),
  ]
  const okEval = evaluationOf(goodReply(), [...base, ...earlyFail])
  assert.equal(okEval.status, REPAIR_STATUS.READY, JSON.stringify(okEval.issues))
  assert.equal(okEval.evidence.tests[0].callId, 'c-test-2', '必须取最后一次执行')
  const lateFail = [
    call(7, 'c-test-1', 'pwsh', { command: COMMAND }), result(8, 'c-test-1', '# pass 3\nExit code: 0'),
    call(9, 'c-test-2', 'pwsh', { command: COMMAND }), result(10, 'c-test-2', 'Exit code: 1'),
  ]
  const failEval = evaluationOf(goodReply(), [...base, ...lateFail])
  assert.equal(failEval.status, REPAIR_STATUS.BLOCKED, '最终那次失败就是不通过，不许挑前面通过的')
})
test('父复试同一操作执行多次：同样以最后一次为准', () => {
  const op = goodRetry().operation
  const lastOk = [
    call(20, 'c-r1', 'pwsh', { command: op }), result(21, 'c-r1', 'old failure'),
    call(22, 'c-r2', 'pwsh', { command: op }), result(23, 'c-r2', '{"ok":true,"returncode":0}'),
  ]
  const found = findRetryEvidence(lastOk, goodRetry())
  assert.equal(found.matched, true)
  assert.equal(found.callId, 'c-r2')
  const lastFail = [
    call(20, 'c-r1', 'pwsh', { command: op }), result(21, 'c-r1', '{"ok":true,"returncode":0}'),
    call(22, 'c-r2', 'pwsh', { command: op }), result(23, 'c-r2', 'old failure'),
  ]
  assert.equal(findRetryEvidence(lastFail, goodRetry()).matched, false, '最终失败不能靠早期成功冒充')
})
test('父复试同样支持后台作业：初始 still-running + 配对 job_output 完成才算 recovered', () => {
  const events = [
    call(20, 'c-retry', 'pwsh', { command: goodRetry().operation }),
    result(21, 'c-retry', '[still running... moved to background] job id: 41'),
  ]
  assert.equal(findRetryEvidence(events, goodRetry()).matched, false, '还没取回最终结果不算复试成功')
  const withJob = [...events,
    call(22, 'c-job', 'job_output', { job_id: '41' }), result(23, 'c-job', '{"ok":true,"returncode":0}\nExit code: 0')]
  const found = findRetryEvidence(withJob, goodRetry())
  assert.equal(found.matched, true)
  assert.equal(found.via, 'job_output')
  assert.equal(found.jobId, '41')
  const wrong = [...events,
    call(22, 'c-job', 'job_output', { job_id: '42' }), result(23, 'c-job', '{"ok":true,"returncode":0}')]
  assert.equal(findRetryEvidence(wrong, goodRetry()).matched, false)
  // 父复试同样不能被「第一次 job_output 仍 running」永久挡住：取第二次真实完成结果。
  const twoPolls = [...events,
    call(24, 'c-job-1', 'job_output', { job_id: '41' }), result(25, 'c-job-1', '[still running... moved to background] job id: 41'),
    call(26, 'c-job-2', 'job_output', { job_id: '41' }), result(27, 'c-job-2', '{"ok":true,"returncode":0}\nExit code: 0')]
  const polled = findRetryEvidence(twoPolls, goodRetry())
  assert.equal(polled.matched, true)
  assert.equal(polled.via, 'job_output')
  assert.equal(polled.jobCallId, 'c-job-2')
})
test('负例：先测试通过、之后才改最终源码 ⇒ 不能用旧测试证明（要求最后一次 write/edit 之后的测试）', () => {
  const events = [...searchEvents(), ...testEvents(), ...writeEvents()]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /测试发生在最后一次 write\/edit 之前/)
  assert.equal(evaluation.evidence.tests[0].afterLastWrite, false)
})
test('负例：声明 edit/new 但本轮没有 write/edit 调用 ⇒ 不认改动（adopt 复用除外）', () => {
  const events = [...searchEvents(), ...testEvents()]
  const evaluation = evaluationOf(goodReply(), events)
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /没有任何 write\/edit 工具调用/)
  const adopt = evaluationOf(goodReply({ changes: [{ path: FILE, kind: 'adopt', why: '复用已有实现' }] }), events)
  assert.equal(adopt.status, REPAIR_STATUS.READY, JSON.stringify(adopt.issues))
})
test('负例：退出码 1 不算通过；自报 exitCode 1 同样不通过', () => {
  const failExit = evaluationOf(goodReply(), [...searchEvents(), ...writeEvents(), ...testEvents('Exit code: 1', { meta: { nativeForegroundExit: 1 } })])
  assert.equal(failExit.status, REPAIR_STATUS.BLOCKED)
  assert.match(failExit.issues.join('\n'), /退出码 1 不是 0/)
  const noExit = evaluationOf(goodReply(), [...searchEvents(), ...writeEvents(), ...testEvents('# pass 3\n# fail 0', { meta: undefined })])
  assert.equal(noExit.status, REPAIR_STATUS.BLOCKED)
  assert.match(noExit.issues.join('\n'), /没有可核验的成功执行.*退出码 null 不是 0/)
  const selfClaim = evaluationOf(goodReply({ tests: [{ command: COMMAND, exitCode: 1, output: 'x' }] }), goodEvents())
  assert.equal(selfClaim.status, REPAIR_STATUS.BLOCKED)
})
test('负例：改动文件不存在 / sources sha 与磁盘不一致（sha 原样比较）', () => {
  const missing = evaluationOf(goodReply(), goodEvents(), {})
  assert.match(missing.issues.join('\n'), /改动文件不存在/)
  const wrongSha = evaluationOf(goodReply(), goodEvents(), { [FILE]: 'b'.repeat(64) })
  assert.equal(wrongSha.status, REPAIR_STATUS.BLOCKED)
  assert.match(wrongSha.issues.join('\n'), /sha256 与磁盘不一致/)
})
test('负例：没有搜索 / 搜索发生在改动之后 / 自报数组再多也不算', () => {
  const noSearch = evaluationOf(goodReply(), [...writeEvents(), ...testEvents()])
  assert.match(noSearch.issues.join('\n'), /没有成功的 glob\/grep\/read/)
  const after = evaluationOf(goodReply(), [...writeEvents(), ...searchEvents(), ...testEvents()])
  assert.equal(after.status, REPAIR_STATUS.BLOCKED)
  assert.match(after.issues.join('\n'), /搜索都发生在第一次改动之后/)
})
test('负例：continueAt 为空 ⇒ 不 ready（主 agent 不知道该从哪一步复试）', () => {
  const evaluation = evaluationOf(goodReply({ continueAt: '' }), goodEvents())
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
  assert.match(evaluation.issues.join('\n'), /continueAt 为空/)
})
test('自报 blocked 就保持 blocked，且不因为证据齐全被抬成 ready', () => {
  const evaluation = evaluationOf(goodReply({ status: 'blocked' }), goodEvents())
  assert.equal(evaluation.status, REPAIR_STATUS.BLOCKED)
})
test('searchEvidence 只认改动前成功的 glob/grep/read，pwsh 调用不是搜索', () => {
  assert.equal(searchEvidence([...searchEvents(), ...writeEvents()]).ok, true)
  assert.equal(searchEvidence([call(1, 'c-sh', 'pwsh', { command: 'node --test x' }), result(2, 'c-sh', 'ok'), ...writeEvents()]).ok, false)
  assert.equal(searchEvidence([call(1, 'c-read', 'read', { path: FILE })]).ok, false, '没有结果不算成功搜索')
})

// ══════════════ 复试证据与状态机 ══════════════
const parentEvents = () => [
  call(10, 'c-orig', 'pwsh', { command: OPERATION }),
  result(11, 'c-orig', 'returncode: 2\n示例错误片段', { isError: true, error: { name: 'Error', code: 'EXIT_2' } }),
]
const goodRetry = (over = {}) => ({
  outcome: 'succeeded',
  operation: OPERATION,
  output: '{"ok":true,"returncode":0}',
  ...over,
})
const retryEvents = () => [
  call(20, 'c-retry', 'pwsh', { command: goodRetry().operation }),
  result(21, 'c-retry', '{"ok":true,"returncode":0}'),
]
const readyRecord = () => ({
  requestId: 'fr-aaaaaaaaaaaa', status: REPAIR_STATUS.READY,
  original: { operation: goodRetry().operation }, retries: [], replies: [], attempt: 1,
})
test('复试证据：原操作逐字匹配 + 配对工具结果含输出才算 matched', () => {
  const found = findRetryEvidence(retryEvents(), goodRetry())
  assert.equal(found.matched, true)
  assert.equal(found.callId, 'c-retry')
  const substring = findRetryEvidence(retryEvents(), goodRetry({ operation: 'python -B demo/tool/run_task.py --case demo-1' }))
  assert.equal(substring.matched, false, '子串匹配不算原操作')
  const wrongOutput = findRetryEvidence(retryEvents(), goodRetry({ output: '{"ok":false}' }))
  assert.equal(wrongOutput.matched, false)
  const errored = findRetryEvidence([call(20, 'c-retry', 'pwsh', { command: goodRetry().operation }), result(21, 'c-retry', '{"ok":true}', { isError: true })], goodRetry())
  assert.equal(errored.matched, false)
})
test('复试负例：输出片段匹配但真实退出码非零（1 / 3221225794）⇒ 不算恢复，也不许被 outcome=succeeded 抬成 recovered', () => {
  const op = goodRetry().operation
  const exit1 = [
    call(50, 'c-r-exit1', 'pwsh', { command: op }),
    result(51, 'c-r-exit1', '{"ok":true,"returncode":1}\nExit code: 1'),
  ]
  const found1 = findRetryEvidence(exit1, goodRetry({ output: '"returncode":1' }))
  assert.equal(found1.matched, false, '输出匹配不等于成功：exit 1 不算')
  assert.equal(found1.exitCode, 1)
  assert.match(found1.reason, /退出码/)
  const winFail = [
    call(52, 'c-r-win', 'pwsh', { command: op }),
    result(53, 'c-r-win', 'Exit code: 3221225794'),
  ]
  const found2 = findRetryEvidence(winFail, goodRetry({ output: 'Exit code: 3221225794' }))
  assert.equal(found2.matched, false)
  assert.equal(found2.exitCode, 3221225794)
  // 状态机兜底：即使调用方自报 succeeded，非零退出码也不产生 recovered。
  const viaReducer = reduceRetry(readyRecord(), { ...goodRetry(), output: 'Exit code: 1', events: exit1 })
  assert.equal(viaReducer.status, REPAIR_STATUS.READY, '不得写成 recovered')
  assert.equal(viaReducer.retryVerdict, 'insufficient-evidence')
  assert.match(viaReducer.reason, /退出码是 1/)
})
test('复试只认 ready 游标之后的工具结果：历史成功记录不能证明本轮恢复', () => {
  const history = [
    call(2, 'c-old', 'pwsh', { command: goodRetry().operation }),
    result(3, 'c-old', '{"ok":true,"returncode":0}'),
  ]
  const cursor = lastEventSeq(history)
  const after = eventsAfterSeq(history, cursor)
  assert.equal(after.length, 0)
  const record = { ...readyRecord(), parentSeqAtReady: cursor }
  const next = reduceRetry(record, { ...goodRetry(), events: after })
  assert.equal(next.status, REPAIR_STATUS.READY, '没有 ready 之后的证据不能 recovered')
  assert.equal(next.retryVerdict, 'insufficient-evidence')
})
test('recovered 只在 ready 之后 + 精确操作 + 真实结果证据时产生；单布尔/错状态都不行', () => {
  const recovered = reduceRetry(readyRecord(), { ...goodRetry(), events: retryEvents() })
  assert.equal(recovered.status, REPAIR_STATUS.RECOVERED)
  assert.equal(recovered.retryEvidence.callId, 'c-retry')
  const noEvents = reduceRetry(readyRecord(), goodRetry())
  assert.equal(noEvents.status, REPAIR_STATUS.READY)
  assert.equal(noEvents.retryVerdict, 'insufficient-evidence')
  const fromDispatched = reduceRetry({ ...readyRecord(), status: REPAIR_STATUS.DISPATCHED }, { ...goodRetry(), events: retryEvents() })
  assert.equal(fromDispatched.status, REPAIR_STATUS.DISPATCHED)
  assert.equal(fromDispatched.retryVerdict, 'wrong-state')
  const failed = reduceRetry(readyRecord(), { outcome: 'failed', operation: goodRetry().operation, output: '还是失败' })
  assert.equal(failed.status, REPAIR_STATUS.READY)
  assert.equal(failed.retryVerdict, 'insufficient-evidence')
  const interrupted = reduceRetry({ ...readyRecord(), status: REPAIR_STATUS.RETRY_FAILED }, { ...goodRetry(), events: retryEvents() })
  assert.equal(interrupted.status, REPAIR_STATUS.RETRY_FAILED)
  assert.equal(interrupted.retryVerdict, 'wrong-state')
})
test('子会话回传永远不能产生 recovered；非法推进直接拒', () => {
  const ready = reduceReply({ requestId: 'fr-aaaaaaaaaaaa', status: REPAIR_STATUS.DISPATCHED, replies: [], retries: [], attempt: 0 }, { status: REPAIR_STATUS.READY, issues: [], evidence: {} })
  assert.equal(ready.status, REPAIR_STATUS.READY)
  assert.notEqual(ready.status, REPAIR_STATUS.RECOVERED)
  assert.throws(() => reduceReply({ ...ready, status: REPAIR_STATUS.RECOVERED }, { status: REPAIR_STATUS.BLOCKED, issues: [], evidence: {} }), /非法状态推进/)
})
test('提示词与状态文案：交给主 agent 的是「交 framework_repair」，且不把待复试说成已恢复', () => {
  const request = normalizeSubmit({ scope: 'demo/plugin', original_operation: 'run A', error_output: 'exit 2', continue_at: 'run A' })
  const record = { ...request, requestId: requestIdOf(request.problemKey) }
  const prompt = buildRepairPrompt(record)
  assert.match(prompt, /先搜现有实现/)
  assert.match(prompt, /node --test/)
  assert.match(prompt, /ready-for-parent-retry/)
  assert.doesNotMatch(prompt, /自动重试/)
  const text = statusText({ ...record, status: REPAIR_STATUS.READY })
  assert.match(text, /等待主 agent 复试/)
  assert.match(text, /不等于研究已恢复/)
})
test('续修轮提示（fresh=false）：带完整 lastIssues、要求先 read 现状、无新改动用 adopt、本轮重跑测试', () => {
  const request = normalizeSubmit({ scope: 'demo/plugin', original_operation: 'run A', error_output: 'exit 2', continue_at: 'run A' })
  const record = {
    ...request, requestId: requestIdOf(request.problemKey),
    lastIssues: ['测试发生在最后一次 write/edit 之前', '测试命令的退出码是 3221225794（不是 0）'],
  }
  const resumed = buildRepairPrompt(record, { fresh: false })
  assert.match(resumed, /续修轮/)
  assert.match(resumed, /测试发生在最后一次 write\/edit 之前/, '必须把上一轮核验原因完整交给 child')
  assert.match(resumed, /3221225794/)
  assert.match(resumed, /先 read\/glob\/grep 当前文件与测试/)
  assert.match(resumed, /kind=adopt/, '没有新增源码修改时必须如实 adopt，不许伪造 edit')
  assert.match(resumed, /本轮必须重新实际执行测试/)
  assert.match(resumed, /旧轮（含上一轮已通过）的测试结果不能当本轮证据/)
  const fresh = buildRepairPrompt(record, { fresh: true })
  assert.doesNotMatch(fresh, /续修轮·先核现状再动手/, '首次派工不带续修段')
})

// ══════════════ 参数化片段：默认值中性、注入值真的生效 ══════════════
test('提示词参数化：默认值只指向本仓库通用入口；注入 searchHints / policyText 后逐行替换', () => {
  const request = normalizeSubmit({ scope: 'demo/plugin', original_operation: 'run A', error_output: 'exit 2' })
  const record = { ...request, requestId: requestIdOf(request.problemKey) }
  const plain = buildRepairPrompt(record)
  for (const hint of DEFAULT_SEARCH_HINTS) assert.ok(plain.includes(hint), `默认提示缺：${hint}`)
  assert.ok(plain.includes(DEFAULT_POLICY_LINE), '默认禁止清单必须进提示')
  // 默认值只许指向本仓库通用入口：⛔ 不许出现盘符绝对路径，⛔ 不许指向来源工程那种 install/ 布局。
  for (const hint of DEFAULT_SEARCH_HINTS) {
    assert.doesNotMatch(hint, /[A-Za-z]:[\\/]/, `默认提示不许出现绝对路径：${hint}`)
    assert.ok(!hint.includes('install/'), `默认提示不许沿用来源工程的 install/ 布局：${hint}`)
  }
  assert.ok(DEFAULT_SEARCH_HINTS.some(hint => hint.includes('kernel/contracts/')), '默认提示必须指向本仓库契约目录')
  const custom = buildRepairPrompt(record, { searchHints: ['1) 只查 demo/plugin 目录', '2) 看相邻插件 README'], policyText: '⛔ 本批次不许改任何 YAML。' })
  assert.ok(custom.includes('1) 只查 demo/plugin 目录'))
  assert.ok(custom.includes('⛔ 本批次不许改任何 YAML。'))
  assert.ok(!custom.includes(DEFAULT_SEARCH_HINTS[1]), '注入后不该再出现默认条目')
  assert.ok(!custom.includes(DEFAULT_POLICY_LINE), '注入后不该再出现默认禁止清单')
})
test('提示词把 self_repair 写成可选能力：缺服务必须 fail closed，不许绕开', () => {
  const request = normalizeSubmit({ scope: 'demo/plugin', original_operation: 'run A', error_output: 'exit 2' })
  const prompt = buildRepairPrompt({ ...request, requestId: requestIdOf(request.problemKey) })
  assert.match(prompt, /可选/)
  assert.match(prompt, /不得改用直接改 profile/)
  assert.match(prompt, /CAS/)
})
