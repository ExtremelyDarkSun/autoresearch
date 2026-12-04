// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。**真实 Python 互通**测试（不是纯 JS 自洽）：用 bundled Python 跑仓库里真实的
//   `AutoDL实验/tool/work_round.py`，验证
//   ① Host 固定 argv 与 Python CLI 完全对得上（begin/status/pause/resume/finish/ack-compaction）；
//   ② Host 用 WORK_ROUND_EVIDENCE_KEY 签的 host_attested 能被 Python `_check_host_attested` 验过；
//   ③ Host 用 WORK_ROUND_ATTEST_KEY 签的证词能被 Python `_verify_attestation` 验过并被 ack；
//   ④ success 没证据时 Python 会拒（Host 也不会把它当成功）。
//   ⛔ 全部在系统临时目录里造独立 root，不碰项目专题、不启动服务、不联网。
// PURPOSE: 冻结 Host↔Python 签名/argv 契约的唯一可重复证据。
// ORIGIN: AutoDL实验/tool/work_round.py 的 `sign_evidence` / `_check_host_attested` / `_verify_attestation`
//         与 CLI 定义；core.mjs 的 hostAttestedPayload / buildAttestation / pythonArgv。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fss from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { buildAttestation, pythonArgv, sha256Text, signHostAttestedEntry } from './core.mjs'
import { runWorkRoundPython } from './runner.mjs'

const repoRoot = process.cwd()
const scriptPath = path.join(repoRoot, 'AutoDL实验', 'tool', 'work_round.py')
const ATTEST_KEY = 'interop-attest-key-0123456789'
const EVIDENCE_KEY = 'interop-evidence-key-0123456789'

/** 找 bundled Python（找不到明确失败，不静默跳过）。 */
function pythonExe() {
  const candidates = [
    process.env.WORK_ROUND_PYTHON,
    '<LOCAL_ROOT>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe',
  ].filter(value => typeof value === 'string' && value !== '')
  for (const candidate of candidates) if (fss.existsSync(candidate)) return candidate
  throw new Error('互通测试需要本地 Python（WORK_ROUND_PYTHON 或 bundled python）。')
}

/** 直接在临时 root 上跑真实 work_round.py（cwd=root ⇒ 默认 --root "." 生效）。 */
async function runCli({ root, spawnDir, argv, extraEnv, expectFailure = false }) {
  try {
    const result = await runWorkRoundPython({
      pythonExe: pythonExe(), scriptPath, projectRoot: root, spawnDir, argv, timeoutMs: 120000, extraEnv,
    })
    if (expectFailure) throw new Error(`期望失败但成功了：${argv[0]} ${JSON.stringify(result.response).slice(0, 300)}`)
    return result.response
  } catch (error) {
    if (!expectFailure) throw error
    return { error }
  }
}

test('真实 Python 互通：begin → host_attested finish → HMAC 证词 ack 全通；无证据的 success 被拒；pause/resume CLI 可用', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-interop-'))
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-interop1'
  const session = 'session-interop1'
  const workline = 'wl-interop1'
  const keys = { WORK_ROUND_ATTEST_KEY: ATTEST_KEY, WORK_ROUND_EVIDENCE_KEY: EVIDENCE_KEY }

  // ① begin（固定 argv 与 Python CLI 对齐）
  const begin = await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('begin', { exp, sessionId: session, workline, objective: '互通测试目标', criterions: ['测试通过'] }),
  })
  assert.equal(begin.ok, true)
  const roundId = begin.round_id
  assert.match(roundId, /^round-[0-9a-f]+$/)
  const criterion = begin.criteria?.[0]?.id
  assert.ok(typeof criterion === 'string' && criterion.length > 0, 'begin 要返回冻结的验收项 id')

  // ② Host 造配对证据记录文件 + 用 EVIDENCE_KEY 签 host_attested
  const relDir = `temp/work_round/evidence/${exp}/${roundId}`
  await fs.mkdir(path.join(root, relDir), { recursive: true })
  const relPath = `${relDir}/${criterion}-call-1.host.json`
  const record = { protocol: 'work-round-evidence/1', exp, round_id: roundId, session, criterion, call_id: 'call-1', tool: 'pwsh', outcome: 'met' }
  const recordText = JSON.stringify(record, null, 2) + '\n'
  await fs.writeFile(path.join(root, relPath), recordText, 'utf8')
  const entry = signHostAttestedEntry({
    entry: { criterion, kind: 'host_attested', outcome: 'met', call_id: 'call-1', tool: 'pwsh', path: relPath, sha256: sha256Text(recordText) },
    exp, roundId, sessionId: session, secret: EVIDENCE_KEY, issuedAt: '2026-12-03T00:00:00.000Z',
  })
  const evidenceFile = path.join(root, '_evidence.json')
  await fs.writeFile(evidenceFile, JSON.stringify([entry], null, 2), 'utf8')

  // ③ finish（success + 真签名证据）→ Python 必须通过并给 compaction.request_id
  const summary = '互通测试：做了 A，看到 B'
  const finish = await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('finish', { exp, sessionId: session, roundId, verdict: 'success', evidencePath: evidenceFile, summary }),
  })
  assert.equal(finish.ok, true, `Python 应接受 Host 签名的证据：${JSON.stringify(finish).slice(0, 500)}`)
  assert.equal(finish.state, 'finished_awaiting_compaction')
  assert.equal(typeof finish.compaction?.request_id, 'string')
  assert.equal(finish.evidence?.[0]?.trust, 'host-hmac', 'Python 侧必须把该证据记为 host-hmac（真验签通过）')

  // ④ summary 落仓库内 + Host 证词（ATTEST_KEY）→ ack-compaction 必须被接受
  const summaryRel = `${relDir}/${roundId}.summary.txt`
  await fs.writeFile(path.join(root, summaryRel), summary, 'utf8')
  const attestation = buildAttestation({
    roundId, covers: [roundId], scope: 'round', sessionId: session,
    summaryText: summary, summaryPath: summaryRel, outcome: 'compacted',
    secret: ATTEST_KEY, issuedAt: '2026-12-03T00:00:00.000Z',
  })
  const attestationPath = path.join(root, '_attestation.json')
  await fs.writeFile(attestationPath, attestation.bytes, 'utf8')
  const ack = await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('ack-compaction', { exp, sessionId: session, attestationPath, scope: 'round', covers: [roundId] }),
  })
  assert.equal(ack.ok, true, `Python 应接受 Host 证词：${JSON.stringify(ack).slice(0, 500)}`)
  assert.equal(ack.trust, 'hmac')
  assert.equal(ack.hmac_verified, true)
  assert.deepEqual(ack.acked, [roundId])
  assert.equal(ack.summary_sha256, sha256Text(summary))

  // ⑤ 同一 workline 的下一轮：begin → pause → resume；再对 success 但无证据的 finish：Python 必须拒
  const round2 = (await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('begin', { exp, sessionId: session, workline, objective: '第二轮目标', criterions: ['第二轮判据'] }),
  })).round_id
  const pause = await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('pause', { exp, sessionId: session, roundId: round2, reason: '等审批', blocker: '外部审批未回' }),
  })
  assert.equal(pause.ok, true)
  assert.equal(pause.paused, true)
  const resume = await runCli({
    root, spawnDir, extraEnv: keys,
    argv: pythonArgv('resume', { exp, sessionId: session, roundId: round2 }),
  })
  assert.equal(resume.ok, true)
  assert.equal(resume.state, 'open')
  const emptyEvidence = path.join(root, '_empty.json')
  await fs.writeFile(emptyEvidence, '[]', 'utf8')
  const rejected = await runCli({
    root, spawnDir, extraEnv: keys, expectFailure: true,
    argv: pythonArgv('finish', { exp, sessionId: session, roundId: round2, verdict: 'success', evidencePath: emptyEvidence, summary: '没做任何事' }),
  })
  assert.ok(rejected.error !== undefined, 'success 无证据必须被 Python 拒绝')
  assert.match(String(rejected.error?.message ?? rejected.error), /证据|判据|验收/)
})

test('真实 Python 互通：没配证据密钥时 host_attested 不被当执行锚点（Python 侧拒绝）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-interop-nokey-'))
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-interop2'
  const session = 'session-interop2'
  const workline = 'wl-interop2'
  const begin = await runCli({
    root, spawnDir, extraEnv: {},
    argv: pythonArgv('begin', { exp, sessionId: session, workline, objective: '无密钥目标', criterions: ['判据'] }),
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
    exp, roundId, sessionId: session, secret: EVIDENCE_KEY, issuedAt: '2026-12-03T00:00:00.000Z',
  })
  const evidenceFile = path.join(root, '_evidence.json')
  await fs.writeFile(evidenceFile, JSON.stringify([entry], null, 2), 'utf8')
  // 只在子进程里给压缩确认密钥，**不给**证据密钥
  const rejected = await runCli({
    root, spawnDir, extraEnv: { WORK_ROUND_ATTEST_KEY: ATTEST_KEY }, expectFailure: true,
    argv: pythonArgv('finish', { exp, sessionId: session, roundId, verdict: 'success', evidencePath: evidenceFile, summary: '有证据但没密钥' }),
  })
  assert.ok(rejected.error !== undefined)
  assert.match(String(rejected.error?.message ?? rejected.error), /密钥|host|证据/)
})

/** 让 spawnSync 也被用一次，证明 CLI 能在无本插件 runner 时独立跑（防止测试只测自己的封装）。 */
test('真实 Python CLI 独立可跑（直接 spawnSync，验证 double-mode 没引入运行时依赖）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-interop-direct-'))
  const result = spawnSync(pythonExe(), [scriptPath, 'status', '--root', root, '--exp', 'exp-direct1'], {
    encoding: 'utf8', cwd: repoRoot, env: { ...process.env, PYTHONUTF8: '1' },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const parsed = JSON.parse(result.stdout)
  assert.equal(parsed.ok, true)
})
