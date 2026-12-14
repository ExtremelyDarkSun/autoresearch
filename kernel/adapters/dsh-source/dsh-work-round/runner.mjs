// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。唯一的子进程执行面：只用 `spawn(pythonExe, [固定脚本, ...固定 argv])`，
//   ⛔ 不拼 shell、不传字符串命令、不接受模型给的任何可执行路径；stdio 一律走**文件**（不是 pipe），
//   避免受限沙箱下「子进程管道」被拒（EPERM），也让每次调用的完整 stdout/stderr 留在诊断目录。
// PURPOSE: 给本目录 index.mjs 提供「只跑仓库固定入口」的 Python 调用器：
//          入口必须解析到**枚举过**的仓库内固定位置（见 ENTRY_SCRIPTS）；超时可杀、可被 signal 取消、
//          非零退出/超时/非 JSON 输出一律报错，不把「没输出」当成功。
// ORIGIN: 父 session-<UUID> 的接口口径（argv 无任意 shell、stdio 继承或文件）；
//         宿主运行约束见会话说明：Windows 受限模式下 子进程 pipe 会 EPERM。
//         2026-12-04 迁移修正：入口从单一 `AutoDL实验/tool/work_round.py` 扩成枚举白名单，
//         新增可移植核心仓布局 `<项目根>/research.py work-round`；Python 解释器改为显式发现（deps.mjs）。
// ⛔ 不连远端、不联网、不执行模型给的命令；只做一次本地固定脚本调用。
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn as nodeSpawn } from 'node:child_process'
import { WorkRoundError, fail, parsePythonEnvelope, pythonFailureOf, reasonOf } from './core.mjs'
import { DEP_ENV, resolvePython } from './deps.mjs'

/** 默认单次 Python 调用超时（毫秒）。 */
export const DEFAULT_TIMEOUT_MS = 120000
/** stdout/stderr 各自读取上限（防止异常输出把内存打爆）。 */
export const DEFAULT_MAX_OUTPUT_BYTES = 1024 * 1024
/** 诊断目录里最多保留的 spawn 日志文件数（按名字排序，只清旧的）。 */
export const MAX_SPAWN_FILES = 400

/**
 * 允许的固定入口（文件名 + 允许目录 + 追加到 argv 前的固定子命令前缀）。
 * ⚠️ 这是**枚举白名单**，不是「随便哪个 work_round.py 都跑」：
 *   - 传统独立仓库布局：`<项目根>/AutoDL实验/tool/work_round.py`（可独立跑，argv 原样）；
 *   - 可移植核心仓布局：`<项目根>/research.py`（唯一入口，内部固定转 `work-round` 子命令）。
 * @type {Readonly<Record<string, {dirs: string[], prefix: string[]}>>}
 */
export const ENTRY_SCRIPTS = Object.freeze({
  'work_round.py': Object.freeze({
    dirs: Object.freeze([Object.freeze(['AutoDL实验', 'tool']), Object.freeze(['kernel', 'autoresearch'])]),
    prefix: Object.freeze([]),
  }),
  'research.py': Object.freeze({ dirs: Object.freeze([Object.freeze([])]), prefix: Object.freeze(['work-round']) }),
})

/** 缺省入口优先顺序（先找可移植核心仓入口，再退回传统独立脚本）。 */
export const DEFAULT_ENTRY_ORDER = Object.freeze(['research.py', 'work_round.py'])

/**
 * 固定入口的 argv 前缀（`research.py` 要先接 `work-round`；独立脚本不接）。
 * @param {string} scriptPath - 已解析的入口。
 * @returns {string[]} 前缀。
 */
export function entryPrefixOf(scriptPath) {
  const meta = ENTRY_SCRIPTS[path.basename(String(scriptPath ?? ''))]
  return meta === undefined ? [] : [...meta.prefix]
}

/** 固定布局的工作区参数，不按文件内容/执行结果猜测，不失败后重试另一种参数。 */
export function entryRootArgv({ projectRoot, frameworkRoot = projectRoot, scriptPath }) {
  assertFixedScript({ projectRoot, frameworkRoot, scriptPath, exists: false })
  const relative = path.relative(frameworkRoot, scriptPath)
  const legacy = path.join('AutoDL实验', 'tool', 'work_round.py')
  const isLegacy = process.platform === 'win32'
    ? relative.toLowerCase() === legacy.toLowerCase() : relative === legacy
  return [isLegacy ? '--root' : '--workspace', projectRoot]
}

/** 仅转换 Host 固定生成的尾部策略对。旧入口内置强制确认，不支持策略开关。 */
export function hostEntryArgv(spec, argv) {
  const root = entryRootArgv(spec)
  if (!['status', 'finish', 'ack-compaction'].includes(argv[0])) return [...argv, ...root]
  if (argv.at(-2) !== '--compaction-policy' || argv.at(-1) !== 'required') {
    throw fail('WORK_ROUND_ARGV', 'Host 必须使用 required 压缩策略。')
  }
  return [...(root[0] === '--root' ? argv.slice(0, -2) : argv), ...root]
}

/**
 * 在项目根下按固定顺序找可用的入口（只读判断存在性，不执行）。
 * @param {string} projectRoot - 项目根绝对路径。
 * @returns {string|undefined} 第一个存在的入口绝对路径。
 */
export function defaultScriptPath(projectRoot) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) return undefined
  for (const name of DEFAULT_ENTRY_ORDER) {
    const meta = ENTRY_SCRIPTS[name]
    for (const dirs of meta.dirs) {
      const candidate = path.join(projectRoot, ...dirs, name)
      if (fs.existsSync(candidate)) return assertFixedScript({ frameworkRoot: projectRoot, scriptPath: candidate })
    }
  }
  return undefined
}

/**
 * 解析 Python 解释器：config.pythonExe > WORK_ROUND_PYTHON > 运行时目录里现存的 > PATH。
 * ⛔ 不做 shell 查找、不读 python 源码；找不到就是一次明确的失败（不静默跳过）。
 * @param {string} [explicit] - 显式配置。
 * @returns {string} 可执行名或绝对路径。
 */
export function resolvePythonExe(explicit) {
  if (typeof explicit === 'string' && explicit.trim() !== '') return explicit.trim()
  const env = process.env[DEP_ENV.python]
  if (typeof env === 'string' && env.trim() !== '') return env.trim()
  try {
    return resolvePython()
  } catch {
    // 最后兜底保留旧的 'python'：让「找不到解释器」在 spawn 处作为一次明确错误暴露，
    // ⛔ 而不是在这里静默跳过或假装能跑。
    return 'python'
  }
}

/**
 * 校验入口必须是**枚举过**的仓库内固定位置（⛔ 不允许任意脚本、不允许逃出枚举目录）。
 * @param {{projectRoot?: string, frameworkRoot?: string, scriptPath: string, exists?: boolean}} spec - frameworkRoot 缺省 projectRoot；只决定入口根，不改变执行 cwd。
 * @returns {string} 校验后的绝对路径。
 */
export function assertFixedScript({ projectRoot, frameworkRoot = projectRoot, scriptPath, exists = true }) {
  if (typeof frameworkRoot !== 'string' || !path.isAbsolute(frameworkRoot)) {
    throw fail('WORK_ROUND_SCRIPT', 'frameworkRoot（缺省 projectRoot）必须是显式绝对路径；不按 cwd 或祖先猜代码根。')
  }
  if (typeof scriptPath !== 'string' || !path.isAbsolute(scriptPath)) {
    throw fail('WORK_ROUND_SCRIPT', `入口脚本必须是绝对路径（收到 ${JSON.stringify(scriptPath)}）。`)
  }
  const name = path.basename(scriptPath)
  const meta = ENTRY_SCRIPTS[name]
  if (meta === undefined) {
    throw fail('WORK_ROUND_SCRIPT', `本插件只允许跑固定入口 ${Object.keys(ENTRY_SCRIPTS).join(' / ')}（收到 ${name}）。`)
  }
  const actualDir = path.dirname(path.resolve(scriptPath))
  const expectedDirs = meta.dirs.map(dirs => path.resolve(frameworkRoot, ...dirs))
  const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
  const matched = expectedDirs.some(dir => samePath(dir, actualDir))
  if (!matched) {
    throw fail('WORK_ROUND_SCRIPT', `${name} 必须位于 ${expectedDirs.join(' 或 ')}（收到 ${actualDir}）。`)
  }
  if (exists && !fs.existsSync(scriptPath)) {
    throw fail('WORK_ROUND_PYTHON_MISSING', `找不到固定入口 ${scriptPath}：Python 侧接口还未就位，本轮不当作成功（也不会伪造状态）。`)
  }
  // 即使诊断调用 exists=false，现存入口也必须核真实路径，不能借链接逃逸。
  if (exists || fs.existsSync(scriptPath)) {
    try {
      const rootReal = fs.realpathSync(frameworkRoot)
      const scriptReal = fs.realpathSync(scriptPath)
      const relative = path.relative(rootReal, scriptReal)
      if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)
        || !fs.statSync(scriptReal).isFile()) {
        throw new Error('入口不是根内普通文件（可能为符号链接或目录联接逃逸）')
      }
    } catch (error) {
      throw fail('WORK_ROUND_SCRIPT', `固定入口真实路径核验失败：${reasonOf(error)}`)
    }
  }
  return scriptPath
}

/**
 * 清理诊断目录里过旧的 spawn 日志（只删本插件写的 .out/.err）。
 * @param {string} spawnDir - 诊断目录。
 * @returns {Promise<number>} 删除数量。
 */
export async function cleanupSpawnFiles(spawnDir) {
  let removed = 0
  try {
    const names = (await fsp.readdir(spawnDir)).filter(name => /\.(out|err)$/.test(name))
    if (names.length <= MAX_SPAWN_FILES) return 0
    names.sort()
    for (const name of names.slice(0, names.length - MAX_SPAWN_FILES)) {
      await fsp.rm(path.join(spawnDir, name), { force: true })
      removed += 1
    }
  } catch { /* 清理失败不影响业务 */ }
  return removed
}

/**
 * 调一次固定 Python 脚本：文件 stdio、无 shell、可超时/取消。
 * @param {object} spec - 输入。
 * @param {string} spec.pythonExe - 解释器。
 * @param {string} spec.scriptPath - 已校验的固定脚本。
 * @param {string} spec.projectRoot - 工作目录（也是项目根）。
 * @param {string[]} spec.argv - 固定 argv（不含脚本路径）。
 * @param {Record<string,string>} [spec.extraEnv] - 追加环境变量（如证词密钥）。
 * @param {number} [spec.timeoutMs] - 超时。
 * @param {AbortSignal} [spec.signal] - 取消信号（工具取消 / 预压缩点取消）。
 * @param {string} spec.spawnDir - 诊断目录。
 * @param {number} [spec.maxOutputBytes] - 输出上限。
 * @param {Function} [spec.spawnFn] - 测试注入。
 * @returns {Promise<object>} 执行结果（含解析后的信封）。
 */
export async function runWorkRoundPython({
  pythonExe, scriptPath, projectRoot, argv,
  extraEnv, timeoutMs = DEFAULT_TIMEOUT_MS, signal, spawnDir,
  maxOutputBytes = DEFAULT_MAX_OUTPUT_BYTES, spawnFn = nodeSpawn,
}) {
  if (!Array.isArray(argv) || argv.some(item => typeof item !== 'string')) {
    throw fail('WORK_ROUND_ARGV', '内部错误：argv 必须是字符串数组。')
  }
  // 入口自带固定子命令前缀（research.py → `work-round`）；独立脚本没有前缀。
  const fullArgv = [...entryPrefixOf(scriptPath), ...argv]
  await fsp.mkdir(spawnDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const base = path.join(spawnDir, `${stamp}-${randomUUID().slice(0, 8)}`)
  const outFile = `${base}.out`
  const errFile = `${base}.err`
  const env = {
    ...process.env,
    PYTHONUTF8: '1',
    PYTHONIOENCODING: 'utf-8',
    PYTHONDONTWRITEBYTECODE: '1',
    ...(extraEnv ?? {}),
  }
  // ⚠️ 关键：stdio 用**文件描述符**而不是 'pipe'。受限沙箱里 pipe 会 EPERM；
  // 文件 stdio 同时把 stdout/stderr 的完整原文留在诊断目录里，便于事后取证。
  const outFd = fs.openSync(outFile, 'w')
  const errFd = fs.openSync(errFile, 'w')
  let child
  let timedOut = false
  let aborted = false
  try {
    child = spawnFn(pythonExe, [scriptPath, ...fullArgv], {
      cwd: projectRoot,
      env,
      stdio: ['ignore', outFd, errFd],
      windowsHide: true,
      shell: false,
    })
  } catch (error) {
    fs.closeSync(outFd)
    fs.closeSync(errFd)
    throw fail('WORK_ROUND_SPAWN', `启动 Python 失败（${pythonExe}）：${reasonOf(error)}`, { spawnOut: outFile, spawnErr: errFile })
  }
  // 父进程不再需要这两个 fd（子进程已各自持有句柄）。
  try { fs.closeSync(outFd) } catch { /* 忽略 */ }
  try { fs.closeSync(errFd) } catch { /* 忽略 */ }

  const result = await new Promise(resolve => {
    let settled = false
    const finish = payload => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (typeof signal?.removeEventListener === 'function') signal.removeEventListener('abort', onAbort)
      resolve(payload)
    }
    const kill = () => {
      try { child.kill('SIGKILL') } catch { /* 已退出 */ }
    }
    const timer = setTimeout(() => { timedOut = true; kill() }, timeoutMs)
    timer.unref?.()
    const onAbort = () => { aborted = true; kill() }
    if (signal !== undefined) {
      if (signal.aborted) onAbort()
      else if (typeof signal.addEventListener === 'function') signal.addEventListener('abort', onAbort, { once: true })
    }
    child.once('error', error => finish({ spawnError: error }))
    child.once('close', (code, signalName) => finish({ code, signalName }))
  })

  const readText = file => {
    try { return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') } catch { return '' }
  }
  const stdout = readText(outFile)
  const stderr = readText(errFile)
  const stdoutBytes = Buffer.byteLength(stdout, 'utf8')
  const stderrBytes = Buffer.byteLength(stderr, 'utf8')
  const raw = {
    argv: [path.basename(scriptPath), ...fullArgv], exitCode: result.code ?? null, signal: result.signalName ?? null,
    timedOut, aborted, stdoutBytes, stderrBytes, outFile, errFile,
  }
  if (result.spawnError !== undefined) {
    throw fail('WORK_ROUND_SPAWN', `启动 Python 失败（${pythonExe}）：${reasonOf(result.spawnError)}`, { spawn: raw })
  }
  if (timedOut) {
    throw fail('WORK_ROUND_TIMEOUT', `Python ${fullArgv[0]} 超时（>${timeoutMs}ms）已被杀掉：不重试、不当作成功。`, { spawn: raw, stderrTail: stderr.slice(-2000) })
  }
  if (aborted) {
    throw fail('WORK_ROUND_CANCELLED', `Python ${fullArgv[0]} 被取消（signal）：不当作成功。`, { spawn: raw })
  }
  if (stdoutBytes > maxOutputBytes || stderrBytes > maxOutputBytes) {
    throw fail('WORK_ROUND_OUTPUT_TOO_LARGE', `Python ${fullArgv[0]} 输出过大（stdout ${stdoutBytes}B / stderr ${stderrBytes}B > ${maxOutputBytes}B）：不解析。`, { spawn: raw })
  }
  if (raw.exitCode !== 0) {
    throw fail('WORK_ROUND_PYTHON_FAILED',
      `Python ${fullArgv[0]} 退出码 ${raw.exitCode}：${stderr.trim().slice(-1200) || stdout.trim().slice(-600) || '(无输出)'}`
      + '（⛔ 不自动重试、不当作已记录。）', { spawn: raw, stderrTail: stderr.slice(-4000) })
  }
  const response = parsePythonEnvelope(stdout)
  const failure = pythonFailureOf(response)
  if (failure !== undefined) {
    throw fail('WORK_ROUND_PYTHON_REJECTED', `Python ${fullArgv[0]} 拒绝/失败：${failure}`, { spawn: raw, response })
  }
  return { response, stdout, stderr, spawn: raw }
}

/**
 * 一次完整调用：核脚本路径 → 跑 → 解析信封（组合器，index.mjs 只用它）。
 * @param {object} spec - 输入（见 runWorkRoundPython，另加 projectRoot 校验）。
 * @returns {Promise<object>} 结果。
 */
export async function runFixedCommand(spec) {
  assertFixedScript({ projectRoot: spec.projectRoot, frameworkRoot: spec.frameworkRoot, scriptPath: spec.scriptPath, exists: spec.requireScript !== false })
  return runWorkRoundPython(spec)
}

/** 供测试/诊断：本模块导出的错误类型。 */
export { WorkRoundError }
