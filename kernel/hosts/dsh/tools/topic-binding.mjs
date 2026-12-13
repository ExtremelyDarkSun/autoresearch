// GENERATED-BY: DSH subagent（binding-round5 离线接缝，2026-12-07）
// LAST-EDIT: 2026-12-13 增加同步守卫读取面，复用同一 Python 查询与结构核验，固定 15 秒上限，文件 stdio。
// PREVIOUS-LAST-EDIT: 首版（2026-12-07）。显式绝对 Python + 显式绝对库路径的只读绑定读取器。
// PURPOSE: 给宿主观察者一个**显式接线**的 boundTopics 实现：不靠旧 `install/dsh-status-review/binding.mjs`
//          的固定库路径，也不推 process.cwd()；库路径与解释器都由调用方以**显式绝对路径**给定。
// ORIGIN: kernel/autoresearch/topic_binding.py（只读查询 + 结构化 JSON CLI）；
//          现有 bridge 形状 kernel/hosts/dsh/tools/stage-portable-observer.mjs（projectRoot/bindingModule）。
// CUMULATIVE-DELTA: 首版。
// API:
//   export function createTopicBindingReader({workspaceRoot, databasePath, pythonExecutable})
//     → async function boundTopics(root, sessionId) → [{id, generation, session_id}]
//   参数（全部**必须显式绝对路径**；⛔ 不读 cwd、⛔ 不读 profile、⛔ 不猜项目）：
//     · workspaceRoot：已存在目录；canonical 必须包含 databasePath；
//     · databasePath：允许暂不存在（缺库在调用时如实报读失败；⛔ 不 fallback 旧路径）；
//     · pythonExecutable：必须存在且是文件。
//   每次调用：
//     · 调用方传入的 `root` 必须与配置的 workspaceRoot **canonical 相同**（否则抛 root-mismatch）；
//     · 固定 argv `-X utf8 -B -m kernel.autoresearch.topic_binding …`、cwd=本模块所在仓库根、
//       stdin=ignore、stdout/stderr 有上限、有限 timeout、`shell:false`；⛔ 不执行任意脚本 / 用户 argv；
//     · 成功严格核对结构（ok:true + rows 恰好 id/generation/session_id 三个合法字段）后才返回；
//     · 失败抛 `TopicBindingReadError`（带 `.code`）；观察者会把任何抛错映射成 binding-read-failed。
// 边界：只读合成/给定库；⛔ 不联网、⛔ 不调真实 SDK、⛔ 不写库、⛔ 不创建 sidecar。
// 运行测试: node kernel/hosts/dsh/tools/topic-binding.test.mjs

import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
// 仓库内绝对依赖：按**本模块位置**解析（⛔ 不读 cwd、⛔ 不猜项目根）。
export const REPO_ROOT = path.resolve(HERE, '../../../..')

export const BRIDGE_MODULE = 'kernel.autoresearch.topic_binding'
export const TOPIC_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/
export const ROW_KEYS = Object.freeze(['generation', 'id', 'session_id'])

const SESSION_MAX_CHARS = 512
const STDOUT_MAX_BYTES = 256 * 1024
const STDERR_MAX_BYTES = 64 * 1024
const TIMEOUT_MS = 15000

/** 结构化读失败：`code` 给上层映射（观察者统一映射成 binding-read-failed）。 */
export class TopicBindingReadError extends Error {
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'TopicBindingReadError'
    this.code = String(code)
    this.details = details
  }
}

function requireAbsolute(name, value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TopicBindingReadError('invalid-argument', `${name} 必须是显式绝对路径（收到 ${typeof value}）`)
  }
  if (!path.isAbsolute(value)) {
    throw new TopicBindingReadError('invalid-argument', `${name} 必须是绝对路径（收到 ${JSON.stringify(value)}）；⛔ 不推 cwd、⛔ 不用旧默认路径`)
  }
  return path.resolve(value)
}

/** 规范路径：从最近的**已存在**祖先 realpath 出发，再接剩余段。
 *  ⛔ 不用纯词法比较：尚未存在的库路径会被 junction/symlink 祖先绕出 workspaceRoot。 */
function canonicalize(target) {
  let current = path.resolve(target)
  const tail = []
  while (!existsSync(current)) {
    const parent = path.dirname(current)
    if (parent === current) break
    tail.unshift(path.basename(current))
    current = parent
  }
  const base = existsSync(current) ? realpathSync(current) : current
  return tail.length ? path.join(base, ...tail) : base
}

const samePath = (left, right) => path.relative(left, right) === ''

function requireInside(workspaceRoot, databasePath) {
  const relative = path.relative(canonicalize(workspaceRoot), canonicalize(databasePath))
  if (relative === '' || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new TopicBindingReadError(
      'database-outside-workspace',
      `专题库不在显式 workspaceRoot 内（canonical）：database=${canonicalize(databasePath)} root=${canonicalize(workspaceRoot)}`,
    )
  }
}

function requireSessionId(sessionId) {
  if (typeof sessionId !== 'string' || sessionId.includes('\u0000') || sessionId.length > SESSION_MAX_CHARS) {
    throw new TopicBindingReadError('invalid-session', 'sessionId 必须是有限长度、无 NUL 的字符串')
  }
  return sessionId
}

function validateRow(row, index) {
  const fail = reason => {
    throw new TopicBindingReadError('invalid-rows', `绑定查询返回的第 ${index} 行结构不合法：${reason}；实得 ${JSON.stringify(row)}`)
  }
  if (row === null || typeof row !== 'object' || Array.isArray(row)) fail('不是对象')
  const keys = Object.keys(row).sort()
  if (keys.length !== ROW_KEYS.length || keys.some((key, position) => key !== ROW_KEYS[position])) {
    fail(`字段必须恰好是 ${ROW_KEYS.join('/')}`)
  }
  if (typeof row.id !== 'string') fail('id 不是字符串')
  // 整串匹配：JS 的 `$` 允许在行终止符（\n / \u2028 / \u2029）前结束，⛔ 不用逐字符枚举。
  const idMatch = TOPIC_ID.exec(row.id)
  if (idMatch === null || idMatch[0] !== row.id) fail('id 不是安全 topic id')
  if (!Number.isSafeInteger(row.generation) || row.generation < 0) fail('generation 不是安全非负整数')
  if (typeof row.session_id !== 'string' || row.session_id.length === 0) fail('session_id 不是非空字符串')
  return { id: row.id, generation: row.generation, session_id: row.session_id }
}

function runQuery({ workspaceRoot, databasePath, pythonExecutable, sessionId }) {
  // 固定 argv：⛔ 不执行任意脚本、⛔ 不拼 shell、⛔ 不接受调用方 argv。
  const argv = [
    '-X', 'utf8', '-B', '-m', BRIDGE_MODULE,
    '--workspace-root', workspaceRoot,
    '--database', databasePath,
    `--session-id=${sessionId}`,
  ]
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(pythonExecutable, argv, {
        cwd: REPO_ROOT,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      reject(new TopicBindingReadError('python-spawn-failed', `无法启动显式 Python：${error?.message ?? String(error)}`))
      return
    }
    const stdout = []
    const stderr = []
    let stdoutBytes = 0
    let stderrBytes = 0
    let settled = false
    let timer
    const finish = (handler, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      handler(value)
    }
    const kill = () => {
      try { child.kill() } catch { /* 已退出 */ }
    }
    timer = setTimeout(() => {
      kill()
      finish(reject, new TopicBindingReadError('timeout', `只读绑定查询超时（${TIMEOUT_MS}ms）`))
    }, TIMEOUT_MS)
    child.on('error', error => {
      finish(reject, new TopicBindingReadError('python-spawn-failed', `无法启动显式 Python：${error?.message ?? String(error)}`))
    })
    child.stdout.on('data', chunk => {
      stdoutBytes += chunk.length
      if (stdoutBytes > STDOUT_MAX_BYTES) {
        kill()
        finish(reject, new TopicBindingReadError('stdout-overflow', `只读绑定查询 stdout 超过 ${STDOUT_MAX_BYTES} 字节`))
        return
      }
      stdout.push(chunk)
    })
    child.stderr.on('data', chunk => {
      stderrBytes += chunk.length
      if (stderrBytes > STDERR_MAX_BYTES) {
        kill()
        finish(reject, new TopicBindingReadError('stderr-overflow', `只读绑定查询 stderr 超过 ${STDERR_MAX_BYTES} 字节`))
        return
      }
      stderr.push(chunk)
    })
    child.on('close', code => {
      const out = Buffer.concat(stdout).toString('utf8')
      const err = Buffer.concat(stderr).toString('utf8')
      let parsed
      try {
        parsed = JSON.parse(out.trim())
      } catch {
        finish(reject, code !== 0
          ? new TopicBindingReadError('python-exit-failed', `只读绑定查询进程非零退出（exit=${code}）且 stdout 不是合法 JSON：stdout=${JSON.stringify(out.slice(0, 400))} stderr=${JSON.stringify(err.slice(0, 400))}`, { exitCode: code, stderr: err })
          : new TopicBindingReadError('invalid-json', `只读绑定查询没有返回合法 JSON（exit=${code}）：stdout=${JSON.stringify(out.slice(0, 400))} stderr=${JSON.stringify(err.slice(0, 400))}`, { exitCode: code, stderr: err }))
        return
      }
      // 结构化失败（Python 侧 rc=2 + ok:false）保留它自己的 code；⛔ 不统一吞成退出失败。
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.ok === false) {
        const failureCode = typeof parsed.code === 'string' && parsed.code ? parsed.code : 'query-failed'
        const reason = typeof parsed.error === 'string' && parsed.error ? parsed.error : '未给原因'
        finish(reject, new TopicBindingReadError(
          failureCode,
          `专题绑定只读查询失败（code=${failureCode}）：${reason}${err ? `；stderr=${err.slice(0, 400)}` : ''}`,
          { exitCode: code, stderr: err },
        ))
        return
      }
      // 退出码是独立判据：⛔ 不许拿「stdout 恰好是合法 ok:true」掩掉非零退出。
      if (code !== 0) {
        finish(reject, new TopicBindingReadError(
          'python-exit-failed',
          `只读绑定查询进程非零退出（exit=${code}），结果不接受：stdout=${JSON.stringify(out.slice(0, 400))} stderr=${JSON.stringify(err.slice(0, 400))}`,
          { exitCode: code, stderr: err },
        ))
        return
      }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        finish(reject, new TopicBindingReadError('invalid-payload', `只读绑定查询返回不是 JSON 对象（exit=${code}）`, { exitCode: code, stderr: err }))
        return
      }
      if (parsed.ok !== true) {
        finish(reject, new TopicBindingReadError('invalid-payload', `只读绑定查询成功退出但缺少 ok:true（exit=${code}）`, { exitCode: code, stderr: err }))
        return
      }
      if (!Array.isArray(parsed.rows)) {
        finish(reject, new TopicBindingReadError('invalid-rows', '只读绑定查询成功但 rows 不是数组', { exitCode: code }))
        return
      }
      let rows
      try {
        rows = parsed.rows.map(validateRow)
      } catch (error) {
        finish(reject, error)
        return
      }
      finish(resolve, rows)
    })
  })
}

/**
 * 创建一个只读绑定读取器。所有路径都由调用方显式给出；⛔ 无 cwd 推断、⛔ 无旧路径 fallback。
 * @returns {(root: string, sessionId: string) => Promise<Array<{id:string,generation:number,session_id:string}>>}
 */
export function createSyncTopicBindingReader(options = {}) {
  // 复用现有工厂的路径、解释器和作用域校验，不执行异步查询。
  createTopicBindingReader(options)
  const workspaceRoot = requireAbsolute('workspaceRoot', options.workspaceRoot)
  const databasePath = requireAbsolute('databasePath', options.databasePath)
  const pythonExecutable = requireAbsolute('pythonExecutable', options.pythonExecutable)
  return function boundTopics(root, sessionId) {
    if (!samePath(canonicalize(requireAbsolute('root', root)), canonicalize(workspaceRoot))) {
      throw new TopicBindingReadError('root-mismatch', '绑定查询的项目根与配置不同。')
    }
    requireInside(workspaceRoot, databasePath)
    const sid = requireSessionId(sessionId)
    const directory = mkdtempSync(path.join(tmpdir(), 'research-binding-'))
    const stdoutPath = path.join(directory, 'stdout.json')
    const stderrPath = path.join(directory, 'stderr.txt')
    let stdoutFd, stderrFd
    try {
      stdoutFd = openSync(stdoutPath, 'wx')
      stderrFd = openSync(stderrPath, 'wx')
      const child = spawnSync(pythonExecutable, [
        '-X', 'utf8', '-B', '-m', BRIDGE_MODULE,
        '--workspace-root', workspaceRoot, '--database', databasePath, `--session-id=${sid}`,
      ], { cwd: REPO_ROOT, shell: false, windowsHide: true, timeout: TIMEOUT_MS,
        stdio: ['ignore', stdoutFd, stderrFd] })
      if (child.error) throw new TopicBindingReadError('python-spawn-failed', String(child.error.message))
      if (statSync(stdoutPath).size > STDOUT_MAX_BYTES || statSync(stderrPath).size > STDERR_MAX_BYTES) {
        throw new TopicBindingReadError('output-too-large', '绑定查询输出超限。')
      }
      let parsed
      try { parsed = JSON.parse(readFileSync(stdoutPath, 'utf8')) }
      catch { throw new TopicBindingReadError('invalid-output', '绑定查询没有返回合法 JSON。') }
      if (parsed?.ok === false) throw new TopicBindingReadError(parsed.code ?? 'query-failed', String(parsed.error ?? '绑定查询失败。'))
      if (child.status !== 0 || parsed?.ok !== true || !Array.isArray(parsed.rows)) {
        throw new TopicBindingReadError('query-failed', '绑定查询退出或返回结构不合格。')
      }
      return parsed.rows.map(validateRow)
    } finally {
      if (stdoutFd !== undefined) closeSync(stdoutFd)
      if (stderrFd !== undefined) closeSync(stderrFd)
      // 只清理由 mkdtempSync 返回的本次目录，不接受调用方路径。
      rmSync(directory, { recursive: true, force: true })
    }
  }
}

export function createTopicBindingReader(options = {}) {
  const workspaceRoot = requireAbsolute('workspaceRoot', options.workspaceRoot)
  const databasePath = requireAbsolute('databasePath', options.databasePath)
  const pythonExecutable = requireAbsolute('pythonExecutable', options.pythonExecutable)

  if (!existsSync(workspaceRoot) || !statSync(workspaceRoot).isDirectory()) {
    throw new TopicBindingReadError('workspace-root-invalid', `workspaceRoot 不是已存在目录：${workspaceRoot}（⛔ 不创建）`)
  }
  if (!existsSync(pythonExecutable) || !statSync(pythonExecutable).isFile()) {
    throw new TopicBindingReadError('python-missing', `pythonExecutable 不是已存在文件：${pythonExecutable}`)
  }
  requireInside(workspaceRoot, databasePath)
  const workspaceCanonical = canonicalize(workspaceRoot)

  return async function boundTopics(root, sessionId) {
    const callRoot = requireAbsolute('root', root)
    if (!samePath(canonicalize(callRoot), workspaceCanonical)) {
      throw new TopicBindingReadError(
        'root-mismatch',
        `boundTopics 的 root 必须与配置的 workspaceRoot canonical 相同：root=${canonicalize(callRoot)} workspaceRoot=${workspaceCanonical}`,
      )
    }
    return runQuery({
      workspaceRoot,
      databasePath,
      pythonExecutable,
      sessionId: requireSessionId(sessionId),
    })
  }
}
