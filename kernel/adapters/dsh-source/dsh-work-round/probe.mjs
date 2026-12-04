// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。最小**公开探针**入口（不需要真实模型、不启动 GUI、不碰研究专题）：
//   ① `--release <dir>`：用真实 Cordis Context 加载冻结后的 release（provide agents/tools），
//      验证工具真的注册、系统提示注入、守卫挂上、loaded.json 落盘、compaction 能力如实报缺；
//   ② `--python`：在系统临时 root 上跑真实 `AutoDL实验/tool/work_round.py`：
//      begin → pause → resume → finish(无证据 success 必须被拒)，并核 Host 固定 argv 与 Python CLI 对齐；
//   ③ 默认两件都做。固定 nonce/密钥只用于本次探针，打印结果里**不含密钥材料**。
// PURPOSE: 主会话在部署前用一条命令拿到「真实加载 + 真实 Python 互通」的行为证据。
// ORIGIN: cordis-load.test.mjs / interop.test.mjs 的同口径逻辑；install.mjs 的 release 布局。
// ⛔ 不改 profile、不重启宿主、不导出任意 eval 入口；只在临时目录写文件。
import fs from 'node:fs/promises'
import fss from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pythonArgv, sha256Text } from './core.mjs'
import { runWorkRoundPython } from './runner.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '../..')
const PROBE_NONCE = 'probe-nonce-0001'
const PROBE_ATTEST_KEY = 'probe-attest-key-0123456789'
const PROBE_EVIDENCE_KEY = 'probe-evidence-key-0123456789'

/** 找真实 Cordis。 */
async function loadCordis() {
  const candidates = [
    process.env.CORDIS_MODULE,
    '<LOCAL_ROOT>/vendor/cordis/lib/index.js',
    path.join(process.env.USERPROFILE ?? '', '.dsh/profiles/node_modules/@deepseek-ai/cordis/lib/index.js'),
  ].filter(value => typeof value === 'string' && value !== '')
  for (const candidate of candidates) {
    try {
      const module = await import(pathToFileURL(candidate).href)
      if (typeof module.Context === 'function') return module
    } catch { /* 试下一个 */ }
  }
  return undefined
}

/** 找 bundled Python。 */
function pythonExe() {
  const candidates = [
    process.env.WORK_ROUND_PYTHON,
    '<LOCAL_ROOT>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe',
  ].filter(value => typeof value === 'string' && value !== '')
  return candidates.find(candidate => candidate !== 'python' && fss.existsSync(candidate))
}

/** ① 无模型加载探针：用真实 Cordis 加载冻结 release。 */
async function probeLoad(releaseDir) {
  const cordis = await loadCordis()
  if (cordis === undefined) return { ok: false, code: 'PROBE_NO_CORDIS', reason: '找不到真实 @deepseek-ai/cordis（CORDIS_MODULE / vendor / profile node_modules）。' }
  const plugin = await import(pathToFileURL(path.join(releaseDir, 'index.mjs')).href)
  const dir = await fss.promises.mkdtemp(path.join(os.tmpdir(), 'work-round-probe-'))
  const projectRoot = path.join(dir, 'proj')
  await fss.promises.mkdir(path.join(projectRoot, 'AutoDL实验', 'tool'), { recursive: true })
  await fss.promises.writeFile(path.join(projectRoot, 'AutoDL实验', 'tool', 'work_round.py'), '# probe stub\n', 'utf8')
  const registered = []
  const guards = []
  const sections = []
  const agent = {
    session: {
      id: 'session-probe1',
      header: { origin: 'user', delegationDepth: 0, cwd: projectRoot },
      snapshotEvents: () => [],
      surface: { nodes: [] },
    },
    ctx: {
      inject: (_deps, fn) => {
        fn({
          tools: { register: definition => { registered.push(definition); return () => {} } },
          systemPrompt: { section: section => { sections.push(section) } },
        })
        return { dispose: async () => {} }
      },
    },
  }
  const ctx = new cordis.Context()
  ctx.provide('agents', { roots: () => [agent], list: () => [agent] })
  ctx.provide('tools', { guard: fn => { guards.push(fn); return () => {} }, register: () => () => {} })
  const fiber = ctx.plugin(plugin, {
    projectRoot, stateDir: path.join(dir, 'state'), diagnosticsDir: path.join(dir, 'diag'),
    profileDir: path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles'), preflightStatus: false,
  })
  const loadedPath = path.join(dir, 'diag', 'loaded.json')
  for (let i = 0; i < 150; i += 1) {
    if (registered.length > 0 && fss.existsSync(loadedPath)) break
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  const loaded = fss.existsSync(loadedPath) ? JSON.parse(await fs.readFile(loadedPath, 'utf8')) : undefined
  await fiber.dispose()
  return {
    ok: registered.length === 1 && loaded !== undefined,
    code: registered.length === 1 ? 'PROBE_LOAD_OK' : 'PROBE_LOAD_FAILED',
    tool: registered[0]?.name ?? null,
    toolSchemaType: registered[0]?.parameters?.type ?? null,
    actionEnum: registered[0]?.parameters?.properties?.action?.enum ?? null,
    promptSections: sections.length,
    guards: guards.length,
    loadedJson: loaded === undefined ? null : {
      version: loaded.version,
      compactionCapability: loaded.compactionCapability,
      incrementalUsable: loaded.incremental?.usable ?? null,
      incrementalProvider: loaded.incremental?.provider ?? null,
      originalOverallServiceUntouched: loaded.incremental?.originalOverallServiceUntouched ?? null,
      keyMaterialLogged: loaded.attest?.keyMaterialLogged ?? null,
      loadedJsonPath: loadedPath,
    },
  }
}

/** ② 真实 Python 互通探针：begin → pause → resume → finish(无证据必须被拒)。 */
async function probePython() {
  const exe = pythonExe()
  if (exe === undefined) return { ok: false, code: 'PROBE_NO_PYTHON', reason: '找不到本地 Python（WORK_ROUND_PYTHON / bundled）。' }
  const scriptPath = path.join(repoRoot, 'AutoDL实验', 'tool', 'work_round.py')
  if (!fss.existsSync(scriptPath)) return { ok: false, code: 'PROBE_NO_SCRIPT', reason: `找不到固定脚本 ${scriptPath}。` }
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-probe-py-'))
  const spawnDir = path.join(root, '_spawn')
  const exp = 'exp-probe1'
  const session = 'session-probe1'
  const workline = 'wl-probe1'
  const env = { WORK_ROUND_ATTEST_KEY: PROBE_ATTEST_KEY, WORK_ROUND_EVIDENCE_KEY: PROBE_EVIDENCE_KEY }
  const run = argv => runWorkRoundPython({ pythonExe: exe, scriptPath, projectRoot: root, spawnDir, argv, timeoutMs: 120000, extraEnv: env })
  const steps = {}
  try {
    const begin = await run(pythonArgv('begin', { exp, sessionId: session, workline, objective: '探针目标', criterions: ['探针判据'] }))
    steps.begin = { ok: begin.response.ok === true, roundId: begin.response.round_id, criterion: begin.response.criteria?.[0]?.id }
    const roundId = begin.response.round_id
    const pause = await run(pythonArgv('pause', { exp, sessionId: session, roundId, reason: '探针暂停' }))
    steps.pause = { ok: pause.response.ok === true, paused: pause.response.paused === true }
    const resume = await run(pythonArgv('resume', { exp, sessionId: session, roundId }))
    steps.resume = { ok: resume.response.ok === true, state: resume.response.state }
    const empty = path.join(root, '_empty.json')
    await fs.writeFile(empty, '[]', 'utf8')
    let rejected = false
    try {
      await run(pythonArgv('finish', { exp, sessionId: session, roundId, verdict: 'success', evidencePath: empty, summary: '探针无证据' }))
    } catch { rejected = true }
    steps.finishWithoutEvidenceRejected = rejected
  } catch (error) {
    const errorMessage = error?.message ?? String(error)
    return { ok: false, code: error?.code ?? 'PROBE_PYTHON_FAILED', reason: errorMessage, steps, root }
  }
  return {
    ok: steps.begin?.ok === true && steps.pause?.paused === true && steps.resume?.state === 'open' && steps.finishWithoutEvidenceRejected === true,
    code: 'PROBE_PYTHON_OK', steps, root, nonce: PROBE_NONCE, summaryShaProbe: sha256Text('probe').slice(0, 12),
  }
}

/** CLI。 */
async function main() {
  const args = new Set(process.argv.slice(2))
  const releaseArg = [...args].find(arg => arg.startsWith('--release='))?.slice('--release='.length)
  const onlyPython = args.has('--python') && !releaseArg
  const onlyLoad = args.has('--load') && !args.has('--python')
  const report = { probe: 'work-round/probe-1', at: new Date().toISOString(), release: releaseArg ?? null }
  if (!onlyPython) {
    const releaseDir = releaseArg ?? here
    report.load = args.has('--python') && releaseArg === undefined
      ? { skipped: '需要 --release=<冻结 release 目录> 才做无模型加载探针' }
      : await probeLoad(releaseDir)
  }
  if (onlyPython || !onlyLoad) {
    if (!onlyLoad) report.python = await probePython()
  }
  report.ok = (report.load === undefined || report.load.ok === true || report.load.skipped !== undefined)
    && (report.python === undefined || report.python.ok === true)
  console.log(JSON.stringify(report, null, 2))
  process.exitCode = report.ok ? 0 : 1
}

const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) await main()

export { probeLoad, probePython }
