// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 2026-12-04 +08:00（r95 压缩闭环子会话：迁移后改成真实入口 + 真实闭环）。
// CUMULATIVE-DELTA: 首版 → 真实跨语言闭环（不是纯 JS 自洽，也不是复制 Python 逻辑）：
//   ① 入口是仓库里**真实**的 `research.py`（内部转 `work-round`），在临时项目根里整包复制运行；
//   ② Host 固定 argv 与真实 CLI 完全对得上（begin/status/pause/resume/finish/ack-compaction）；
//   ③ Host 用 WORK_ROUND_EVIDENCE_KEY 签的 host_attested 被 Python `HostKeyVerifier` 真的验签通过；
//   ④ finish 在 `--compaction-policy required` 下真的进 pending（`compaction.request_id`），
//      此时同一工作线的 begin 被 Python 拒绝（begin 前查 pending）；
//   ⑤ Host 用 WORK_ROUND_ATTEST_KEY 签的压缩证词 + 仓库内 summary 产物字节 ⇒ ack 通过、`hmac_verified:true`；
//   ⑥ ack 之后 status 逐字段显示 `ack_trust=hmac` + `acked_at`，下一轮 begin 才允许；
//   ⑦ 负例：无证据 success 被拒、错域密钥的证词被拒且轮次保持 pending。
//   ⛔ 全部在系统临时目录里造独立 root，不碰项目专题、不启动服务、不联网、不读真实密钥。
// PURPOSE: 冻结 Host↔Python 签名/argv/状态机契约的唯一可重复证据。
// ORIGIN: kernel/autoresearch/work_round.py 的 `HostKeyVerifier` / `_check_host_attested` / `ack_compaction`
//         与 CLI 定义；core.mjs 的 hostAttestedPayload / buildAttestation / pythonArgv。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fss from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { buildAttestation, pythonArgv, sha256Text, signHostAttestedEntry } from './core.mjs'
import { runFixedCommand, runWorkRoundPython } from './runner.mjs'
import { resolvePython } from './deps.mjs'

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))
/** 仓库根：向上找带 `.git` / `research.py` 的目录（迁移后插件不在 `install/` 下，⛔ 不写死层数）。 */
const repoRoot = (() => {
  let current = PLUGIN_DIR
  for (let depth = 0; depth < 10; depth += 1) {
    if (fss.existsSync(path.join(current, '.git')) || fss.existsSync(path.join(current, 'research.py'))) return current
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return path.resolve(PLUGIN_DIR, '..', '..', '..', '..')
})()
const corePackage = path.join(repoRoot, 'kernel', 'autoresearch')
/** 本次测试生成的两把**不同域**密钥；⛔ 绝不复用真实 key。 */
const ATTEST_KEY = 'interop-attest-key-0123456789abcdef'
const EVIDENCE_KEY = 'interop-evidence-key-0123456789abcdef'
const KEYS = { WORK_ROUND_ATTEST_KEY: ATTEST_KEY, WORK_ROUND_EVIDENCE_KEY: EVIDENCE_KEY }

/** 本地 Python（显式 → 环境变量 → DSH 运行时目录 → PATH；找不到就明确失败，不静默跳过）。 */
function pythonExe() {
  return resolvePython({ explicit: process.env.WORK_ROUND_PYTHON })
}

/**
 * 造一个**能真的跑起来**的临时项目根：复制仓库里的 research.py + kernel/autoresearch 整包。
 * ⛔ 不写进真实仓库、不碰真实 `.autoresearch` 运行态。
 * @returns {Promise<{root: string, scriptPath: string}>} 项目根与固定入口。
 */
async function makeProjectRoot(prefix = 'work-round-interop-') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
  await fs.copyFile(path.join(repoRoot, 'research.py'), path.join(root, 'research.py'))
  await fs.cp(corePackage, path.join(root, 'kernel', 'autoresearch'), {
    recursive: true,
    filter: source => !source.includes(`${path.sep}__pycache__`),
  })
  const scriptPath = path.join(root, 'research.py')
  assert.ok(fss.existsSync(scriptPath), '临时项目根里必须有真实 research.py')
  return { root, scriptPath }
}

/** 在临时 root 上跑一次真实 CLI（组合入口：先核固定入口，再跑，再解析信封）。 */
async function runCli({ root, scriptPath, spawnDir, argv, extraEnv, expectFailure = false }) {
  try {
    const result = await runFixedCommand({
      pythonExe: pythonExe(), scriptPath, projectRoot: root, spawnDir, argv,
      timeoutMs: 180000, extraEnv,
    })
    if (expectFailure) throw new Error(`期望失败但成功了：${argv[0]} ${JSON.stringify(result.response).slice(0, 300)}`)
    return result.response
  } catch (error) {
    if (!expectFailure) throw error
    return { error }
  }
}

test('真实闭环：begin → 配对证据 finish（required 进 pending）→ 增量摘要产物 → HMAC ack → 下一轮 begin', async () => {
  const { root, scriptPath } = await makeProjectRoot()
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-interop1'
  const session = 'session-interop1'
  const workline = 'wl-interop1'
  const cli = argv => runCli({ root, scriptPath, spawnDir, extraEnv: KEYS, argv })

  // ① begin（固定 argv 与真实 CLI 对齐）
  const begin = await cli(pythonArgv('begin', {
    exp, sessionId: session, workline, objective: '互通测试目标', criterions: ['测试通过'],
  }))
  assert.equal(begin.ok, true)
  const roundId = begin.round_id
  assert.match(roundId, /^round-[0-9a-f]+$/)
  const criterion = begin.criteria?.[0]?.id
  assert.ok(typeof criterion === 'string' && criterion.length > 0, 'begin 要返回冻结的验收项 id')

  // ② Host 造配对证据记录文件（call/result 的落盘形式）+ 用 EVIDENCE_KEY 签 host_attested
  const relDir = `temp/work_round/evidence/${exp}/${roundId}`
  await fs.mkdir(path.join(root, relDir), { recursive: true })
  const relPath = `${relDir}/${criterion}-call-1.host.json`
  const record = {
    protocol: 'work-round-evidence/1', exp, round_id: roundId, session, criterion,
    call_id: 'call-1', tool: 'pwsh', outcome: 'met',
    call: { name: 'pwsh', arguments: { command: 'run checks' } },
    result: { isError: false, text: 'ALL TESTS PASS' },
  }
  const recordText = JSON.stringify(record, null, 2) + '\n'
  await fs.writeFile(path.join(root, relPath), recordText, 'utf8')
  const entry = signHostAttestedEntry({
    entry: {
      criterion, kind: 'host_attested', outcome: 'met', call_id: 'call-1', tool: 'pwsh',
      path: relPath, sha256: sha256Text(recordText),
    },
    exp, roundId, sessionId: session, secret: EVIDENCE_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const evidenceFile = path.join(root, '_evidence.json')
  await fs.writeFile(evidenceFile, JSON.stringify([entry], null, 2), 'utf8')

  // ③ finish：Python 必须真验签通过，并在 required 策略下进「已结束待压缩」
  const summary = '互通测试：做了 A，看到 B'
  const finish = await cli(pythonArgv('finish', {
    exp, sessionId: session, roundId, verdict: 'success', evidencePath: evidenceFile, summary,
  }))
  assert.equal(finish.ok, true, `Python 应接受 Host 签名的证据：${JSON.stringify(finish).slice(0, 500)}`)
  assert.equal(finish.state, 'finished_awaiting_compaction')
  assert.equal(finish.compaction?.required, true)
  assert.equal(finish.compaction?.pending, true)
  assert.equal(typeof finish.compaction?.request_id, 'string')
  assert.equal(finish.evidence?.[0]?.trust, 'host-hmac', 'Python 侧必须把该证据记为 host-hmac（真验签通过）')

  // ④ begin 前查 pending：同一工作线的下一轮必须被拒（⛔ 不是「先记个诊断提示」）
  const refused = await runCli({
    root, scriptPath, spawnDir, extraEnv: KEYS, expectFailure: true,
    argv: pythonArgv('begin', { exp, sessionId: session, workline, objective: '第二轮目标', criterions: ['第二轮判据'] }),
  })
  assert.ok(refused.error !== undefined, 'pending 未确认时 begin 必须被拒')
  assert.match(String(refused.error?.message ?? refused.error), new RegExp(roundId))

  // ⑤ status 逐字段可核：pending 列表带本轮 request_id
  const pendingStatus = await cli(pythonArgv('status', { exp, sessionId: session }))
  const pendingRow = (pendingStatus.rounds ?? []).find(row => row.round_id === roundId)
  assert.equal(pendingRow?.compaction?.pending, true)
  assert.equal(pendingRow?.compaction?.request_id, finish.compaction.request_id)
  assert.equal((pendingStatus.pending_compaction ?? []).some(row => row.round_id === roundId), true)

  // ⑥ 压缩产物（增量摘要）落仓库内 + Host 签压缩证词（含 summary 字节摘要）→ ack 必须通过
  const summaryRel = `${relDir}/${roundId}.summary.txt`
  await fs.writeFile(path.join(root, summaryRel), summary, 'utf8')
  const attestation = buildAttestation({
    roundId, covers: [roundId], scope: 'round', sessionId: session,
    summaryText: summary, summaryPath: summaryRel, outcome: 'compacted',
    secret: ATTEST_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const attestationPath = path.join(root, '_attestation.json')
  await fs.writeFile(attestationPath, attestation.bytes, 'utf8')
  const ack = await cli(pythonArgv('ack-compaction', {
    exp, sessionId: session, attestationPath, scope: 'round', covers: [roundId],
  }))
  assert.equal(ack.ok, true, `Python 应接受 Host 证词：${JSON.stringify(ack).slice(0, 500)}`)
  assert.equal(ack.trust, 'hmac')
  assert.equal(ack.hmac_verified, true, 'Python 必须真的验过 HMAC（不是 unsafe-fixture 形状放行）')
  assert.deepEqual(ack.acked, [roundId])
  assert.equal(ack.summary_sha256, sha256Text(summary))

  // ⑦ ack 之后 status 逐字段显示已确认，下一轮 begin 才允许
  const ackedStatus = await cli(pythonArgv('status', { exp, sessionId: session }))
  const ackedRow = (ackedStatus.rounds ?? []).find(row => row.round_id === roundId)
  assert.equal(ackedRow?.compaction?.pending, false)
  assert.equal(ackedRow?.compaction?.ack_trust, 'hmac')
  assert.equal(typeof ackedRow?.compaction?.acked_at, 'number')
  assert.equal((ackedStatus.pending_compaction ?? []).length, 0)
  const round2 = await cli(pythonArgv('begin', {
    exp, sessionId: session, workline, objective: '第二轮目标', criterions: ['第二轮判据'],
  }))
  assert.equal(round2.ok, true)
  assert.equal(round2.seq, 2)

  // ⑧ pause / resume 走真实 CLI（暂停不产生待压缩、仍占工作线）
  const pause = await cli(pythonArgv('pause', { exp, sessionId: session, roundId: round2.round_id, reason: '等审批', blocker: '外部审批未回' }))
  assert.equal(pause.ok, true)
  assert.equal(pause.paused, true)
  assert.equal(pause.compaction?.pending, false)
  const resume = await cli(pythonArgv('resume', { exp, sessionId: session, roundId: round2.round_id }))
  assert.equal(resume.ok, true)
  assert.equal(resume.state, 'open')

  // ⑨ 无证据的 success 必须被 Python 拒绝
  const emptyEvidence = path.join(root, '_empty.json')
  await fs.writeFile(emptyEvidence, '[]', 'utf8')
  const rejected = await runCli({
    root, scriptPath, spawnDir, extraEnv: KEYS, expectFailure: true,
    argv: pythonArgv('finish', { exp, sessionId: session, roundId: round2.round_id, verdict: 'success', evidencePath: emptyEvidence, summary: '没做任何事' }),
  })
  assert.ok(rejected.error !== undefined, 'success 无证据必须被 Python 拒绝')
  assert.match(String(rejected.error?.message ?? rejected.error), /证据|判据|验收/)
})

test('真实失败分支：错域密钥的压缩证词被拒且轮次保持 pending（⛔ 不顺手确认）', async () => {
  const { root, scriptPath } = await makeProjectRoot('work-round-interop-negative-')
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-interop2'
  const session = 'session-interop2'
  const workline = 'wl-interop2'
  const cli = argv => runCli({ root, scriptPath, spawnDir, extraEnv: KEYS, argv })

  const begin = await cli(pythonArgv('begin', { exp, sessionId: session, workline, objective: '负例目标', criterions: ['判据'] }))
  const roundId = begin.round_id
  const criterion = begin.criteria[0].id
  const relDir = `temp/work_round/evidence/${exp}/${roundId}`
  await fs.mkdir(path.join(root, relDir), { recursive: true })
  const relPath = `${relDir}/${criterion}-call-1.host.json`
  const recordText = JSON.stringify({ call_id: 'call-1', result: 'ok' }) + '\n'
  await fs.writeFile(path.join(root, relPath), recordText, 'utf8')
  const entry = signHostAttestedEntry({
    entry: { criterion, kind: 'host_attested', outcome: 'met', call_id: 'call-1', tool: 'pwsh', path: relPath, sha256: sha256Text(recordText) },
    exp, roundId, sessionId: session, secret: EVIDENCE_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const evidenceFile = path.join(root, '_evidence.json')
  await fs.writeFile(evidenceFile, JSON.stringify([entry], null, 2), 'utf8')
  const summary = '负例：本轮摘要'
  const finish = await cli(pythonArgv('finish', { exp, sessionId: session, roundId, verdict: 'success', evidencePath: evidenceFile, summary }))
  assert.equal(finish.state, 'finished_awaiting_compaction')

  const summaryRel = `${relDir}/${roundId}.summary.txt`
  await fs.writeFile(path.join(root, summaryRel), summary, 'utf8')
  // 用**证据域**的密钥去签压缩确认：域错 ⇒ 必须被拒
  const wrongDomain = buildAttestation({
    roundId, covers: [roundId], scope: 'round', sessionId: session,
    summaryText: summary, summaryPath: summaryRel, outcome: 'compacted',
    secret: EVIDENCE_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const wrongPath = path.join(root, '_attestation-wrong.json')
  await fs.writeFile(wrongPath, wrongDomain.bytes, 'utf8')
  const rejected = await runCli({
    root, scriptPath, spawnDir, extraEnv: KEYS, expectFailure: true,
    argv: pythonArgv('ack-compaction', { exp, sessionId: session, attestationPath: wrongPath, scope: 'round', covers: [roundId] }),
  })
  assert.ok(rejected.error !== undefined, '错域密钥的证词必须被拒')

  // 压缩产物字节对不上：同样必须被拒（⛔ 只有摘要字符串不算「真实覆盖」）
  await fs.writeFile(path.join(root, summaryRel), summary + '（被改写）', 'utf8')
  const goodSignature = buildAttestation({
    roundId, covers: [roundId], scope: 'round', sessionId: session,
    summaryText: summary, summaryPath: summaryRel, outcome: 'compacted',
    secret: ATTEST_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const goodPath = path.join(root, '_attestation-bytes.json')
  await fs.writeFile(goodPath, goodSignature.bytes, 'utf8')
  const byteMismatch = await runCli({
    root, scriptPath, spawnDir, extraEnv: KEYS, expectFailure: true,
    argv: pythonArgv('ack-compaction', { exp, sessionId: session, attestationPath: goodPath, scope: 'round', covers: [roundId] }),
  })
  assert.ok(byteMismatch.error !== undefined, '产物字节与证词不符必须被拒')

  // 轮次仍是 pending，begin 仍被拒 —— 失败没有被写成「已确认」
  const status = await cli(pythonArgv('status', { exp, sessionId: session }))
  const row = (status.rounds ?? []).find(item => item.round_id === roundId)
  assert.equal(row?.compaction?.pending, true)
  const stillRefused = await runCli({
    root, scriptPath, spawnDir, extraEnv: KEYS, expectFailure: true,
    argv: pythonArgv('begin', { exp, sessionId: session, workline, objective: '第三轮', criterions: ['判据'] }),
  })
  assert.ok(stillRefused.error !== undefined)
})

test('真实 Python 互通：没配证据密钥时 host_attested 不被当执行锚点（Python 侧拒绝）', async () => {
  const { root, scriptPath } = await makeProjectRoot('work-round-interop-nokey-')
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-interop3'
  const session = 'session-interop3'
  const workline = 'wl-interop3'
  const begin = await runCli({
    root, scriptPath, spawnDir, extraEnv: {}, argv:
    pythonArgv('begin', { exp, sessionId: session, workline, objective: '无密钥目标', criterions: ['判据'] }),
  })
  const roundId = begin.round_id
  const criterion = begin.criteria[0].id
  const relDir = `temp/work_round/evidence/${exp}/${roundId}`
  await fs.mkdir(path.join(root, relDir), { recursive: true })
  const relPath = `${relDir}/${criterion}-call-1.host.json`
  const recordText = JSON.stringify({ call_id: 'call-1' }) + '\n'
  await fs.writeFile(path.join(root, relPath), recordText, 'utf8')
  const entry = signHostAttestedEntry({
    entry: { criterion, kind: 'host_attested', outcome: 'met', call_id: 'call-1', path: relPath, sha256: sha256Text(recordText) },
    exp, roundId, sessionId: session, secret: EVIDENCE_KEY, issuedAt: '2026-12-04T00:00:00.000Z',
  })
  const evidenceFile = path.join(root, '_evidence.json')
  await fs.writeFile(evidenceFile, JSON.stringify([entry], null, 2), 'utf8')
  // 只在子进程里给压缩确认密钥，**不给**证据密钥
  const rejected = await runCli({
    root, scriptPath, spawnDir, extraEnv: { WORK_ROUND_ATTEST_KEY: ATTEST_KEY }, expectFailure: true,
    argv: pythonArgv('finish', { exp, sessionId: session, roundId, verdict: 'success', evidencePath: evidenceFile, summary: '有证据但没密钥' }),
  })
  assert.ok(rejected.error !== undefined)
  assert.match(String(rejected.error?.message ?? rejected.error), /密钥|host|证据/)
})

/** 让 spawnSync 也被用一次，证明 CLI 能在无本插件 runner 时独立跑（防止测试只测自己的封装）。 */
test('真实 Python CLI 独立可跑（直接 spawnSync 真实 research.py，验证没有运行时依赖本插件）', async () => {
  const { root, scriptPath } = await makeProjectRoot('work-round-interop-direct-')
  const call = (...args) => spawnSync(pythonExe(), [scriptPath, 'work-round', ...args, '--workspace', root, '--exp', 'exp-direct1'], {
    encoding: 'utf8', cwd: root, env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' },
  })
  const missing = call('status')
  assert.equal(missing.status, 2, missing.stderr || missing.stdout)
  const unavailable = JSON.parse(missing.stdout)
  assert.equal(unavailable.readable, false)
  assert.equal(unavailable.can_begin_next, false)
  assert.equal(fss.existsSync(path.join(root, '.autoresearch', 'runtime.sqlite3')), false)
  const start = call('begin', '--session', 'session-direct', '--workline', 'wl-direct', '--objective', '独立查询', '--criterion', '可读取')
  assert.equal(start.status, 0, start.stderr || start.stdout)
  const result = call('status')
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const parsed = JSON.parse(result.stdout)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.rounds[0].round_id, JSON.parse(start.stdout).round_id)
})
