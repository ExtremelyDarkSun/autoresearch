// GENERATED-BY: r95 压缩闭环子会话（DSH agent，2026-12-04）
// LAST-EDIT: 2026-12-04 +08:00。迁移后依赖路径**显式发现**：不再内嵌任何个人绝对路径。
// CUMULATIVE-DELTA: 首版。把原先散在 core/index/install/probe/各 *.test.mjs 里的
//   `<LOCAL_ROOT>/vendor/...`、`<LOCAL_ROOT>/packages/...`、`<LOCAL_ROOT>/.dsh/dsh-runtimes/...`
//   统一收敛成这里的三件事：
//     ① 宿主模块（@deepseek-ai/cordis、@deepseek-ai/dsh-tools、@deepseek-ai/dsh-compaction-basic）
//        先按**显式环境变量**、再按 profile / 项目根的 node_modules 解析；
//     ② Python 解释器：显式配置 → 环境变量 → DSH 运行时目录里真实存在的解释器 → PATH；
//     ③ 找不到时**明确报出试过哪些位置**，⛔ 不静默跳过、⛔ 不猜一个看起来像的路径。
// PURPOSE: 让本插件及其回归只依赖「可发现的公开入口」，迁移到别的机器/仓库布局后不再静默失效。
// ORIGIN: 迁移前内嵌的 `<LOCAL_ROOT>` 占位路径（packages/compaction/compaction-basic/lib/index.js、
//         packages/core/tools/lib/index.js、vendor/cordis/lib/index.js、dsh-runtimes/.../python.exe）；
//         这些位置只适用于原开发机，迁移后既不存在也不该硬编码。
// ⛔ 不联网、不安装依赖、不写共享运行态；只做只读发现与 import。
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

/** 显式覆盖用的环境变量名（都是**本插件自己的**名字，不借用别人的私有变量）。 */
export const DEP_ENV = Object.freeze({
  cordis: 'WORK_ROUND_CORDIS_MODULE',
  tools: 'WORK_ROUND_TOOLS_MODULE',
  compactionBasic: 'WORK_ROUND_COMPACTION_BASIC_MODULE',
  include: 'WORK_ROUND_INCLUDE_MODULE',
  yaml: 'WORK_ROUND_YAML_MODULE',
  python: 'WORK_ROUND_PYTHON',
})

/** 需要的宿主模块 → 该模块必须导出的「可用来判断是否真的可用」的符号。 */
export const HOST_MODULES = Object.freeze({
  cordis: Object.freeze({ specifier: '@deepseek-ai/cordis', env: DEP_ENV.cordis, needs: 'Context', label: '真实 Cordis Context' }),
  tools: Object.freeze({ specifier: '@deepseek-ai/dsh-tools', env: DEP_ENV.tools, needs: 'defineTool', label: '真实工具定义器 defineTool' }),
  compactionBasic: Object.freeze({
    specifier: '@deepseek-ai/dsh-compaction-basic', env: DEP_ENV.compactionBasic,
    needs: 'runIncrementalCompaction', label: '真实增量压缩 helper runIncrementalCompaction',
  }),
  include: Object.freeze({
    specifier: '@deepseek-ai/cordis-plugin-include', env: DEP_ENV.include,
    needs: 'applyEntryPatches', label: '宿主真实 patch 方言 applyEntryPatches',
  }),
  yaml: Object.freeze({ specifier: 'js-yaml', env: DEP_ENV.yaml, needs: 'load', label: '宿主同款 YAML 解析器 js-yaml' }),
})

/** 本文件所在目录（插件目录；release 里也成立）。 */
export const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))

/**
 * 用户 home 根（去重、只为**发现**用，不写进任何公开常量）。
 * ⚠️ 这是「用户的 home」，不是 DSH 的 home：要 `.dsh` 目录请用 `dshHomeRoots()`。
 * @returns {string[]} 绝对路径列表。
 */
export function homeRoots() {
  const out = []
  const push = value => {
    if (typeof value !== 'string' || value.trim() === '') return
    const resolved = path.resolve(value.trim())
    if (!out.includes(resolved)) out.push(resolved)
  }
  push(process.env.USERPROFILE)
  push(process.env.HOME)
  try { push(os.homedir()) } catch { /* 取不到 home 就不加 */ }
  return out
}

/**
 * DSH 的 `.dsh` 目录候选：`DSH_HOME` 本身就是 `.dsh`（⛔ 不再拼一次 `.dsh`），否则取 `<home>/.dsh`。
 * @returns {string[]} 绝对路径列表。
 */
export function dshHomeRoots() {
  const out = []
  const push = value => {
    if (typeof value !== 'string' || value.trim() === '') return
    const resolved = path.resolve(value.trim())
    if (!out.includes(resolved)) out.push(resolved)
  }
  push(process.env.DSH_HOME)
  for (const home of homeRoots()) push(path.join(home, '.dsh'))
  return out
}

/**
 * 可能存放 profile 的目录（`<dsh home>/profiles`）。
 * @returns {string[]} 绝对路径列表。
 */
export function profileRoots() {
  return dshHomeRoots().map(dir => path.join(dir, 'profiles'))
}

/**
 * 可能存放 `node_modules` 的根（顺序即优先级）：显式 profile → 各 DSH profile 根 → 项目根 → 插件目录。
 * @param {{profileDir?: string, projectRoot?: string}} spec - 输入。
 * @returns {string[]} 候选根。
 */
export function nodeModuleRoots({ profileDir, projectRoot } = {}) {
  const out = []
  const push = value => {
    if (typeof value !== 'string' || value.trim() === '') return
    const resolved = path.resolve(value.trim())
    if (!out.includes(resolved)) out.push(resolved)
  }
  push(profileDir)
  for (const root of profileRoots()) push(root)
  push(projectRoot)
  push(PLUGIN_DIR)
  return out
}

/**
 * 把 `file:` URL / 绝对路径 / 裸包名统一成「可 import 的 specifier 列表」。
 * @param {string} specifier - 包名。
 * @param {{envValue?: string, roots?: string[]}} spec - 输入。
 * @returns {{candidates: string[], reasons: string[]}} 候选与解析失败原因。
 */
function candidateSpecifiers(specifier, { envValue, roots = [] }) {
  const candidates = []
  const reasons = []
  if (typeof envValue === 'string' && envValue.trim() !== '') {
    const raw = envValue.trim()
    candidates.push(raw.startsWith('file:') ? raw : pathToFileURL(path.resolve(raw)).href)
  }
  for (const root of roots) {
    try {
      const requireFrom = createRequire(path.join(root, '__work_round_deps__.cjs'))
      candidates.push(pathToFileURL(requireFrom.resolve(specifier)).href)
    } catch (error) {
      reasons.push(`${root}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // 兜底：按普通包名解析（只有在 import 图里真的可达时才成功）。
  candidates.push(specifier)
  return { candidates, reasons }
}

/**
 * 把 import 用的 specifier 还原成本地文件路径（裸包名 / 不可解析时返回 undefined）。
 * @param {string} specifier - import 用的字符串。
 * @returns {string|undefined} 绝对路径。
 */
export function specifierToFile(specifier) {
  if (typeof specifier !== 'string' || specifier === '') return undefined
  if (specifier.startsWith('file:')) {
    try { return fileURLToPath(specifier) } catch { return undefined }
  }
  if (path.isAbsolute(specifier)) return specifier
  return undefined
}

/**
 * 解析一个宿主模块并校验它真的有需要的导出。
 * @param {keyof HOST_MODULES} name - 逻辑名。
 * @param {{profileDir?: string, projectRoot?: string, env?: object}} [spec] - 输入。
 * @returns {Promise<{module: object, source: string, file: string|undefined, tried: string[]}>} 解析结果。
 */
export async function resolveHostModule(name, spec = {}) {
  const meta = HOST_MODULES[name]
  if (meta === undefined) throw new Error(`未知宿主模块：${String(name)}（可选：${Object.keys(HOST_MODULES).join(' / ')}）。`)
  const env = spec.env ?? process.env
  const roots = nodeModuleRoots({ profileDir: spec.profileDir, projectRoot: spec.projectRoot })
  const { candidates, reasons } = candidateSpecifiers(meta.specifier, {
    envValue: env[meta.env], roots,
  })
  const tried = []
  for (const candidate of candidates) {
    try {
      const module = await import(candidate)
      if (module?.[meta.needs] === undefined) {
        tried.push(`${candidate}: 没有导出 ${meta.needs}`)
        continue
      }
      return { module, source: candidate, file: specifierToFile(candidate), tried }
    } catch (error) {
      tried.push(`${candidate}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(
    `需要${meta.label}（${meta.specifier}）。已试过：${[...tried, ...reasons].join('；')}。`
    + `可用环境变量 ${meta.env} 显式指定该模块的绝对路径（不联网安装）。`)
}

/**
 * 真实 DSH 运行时目录里现存的 Python 解释器（只读列目录，不猜）。
 * @param {string[]} [homes] - home 根。
 * @returns {string[]} 解释器绝对路径。
 */
export function bundledPythonCandidates(homes = dshHomeRoots()) {
  const out = []
  for (const home of homes) {
    const runtimes = path.join(home, 'dsh-runtimes')
    let entries = []
    try { entries = fs.readdirSync(runtimes, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      for (const relative of [['python', 'python.exe'], ['python', 'bin', 'python3']]) {
        const candidate = path.join(runtimes, entry.name, 'dependencies', ...relative)
        if (fs.existsSync(candidate) && !out.includes(candidate)) out.push(candidate)
      }
    }
  }
  return out
}

/** PATH 上能真的跑起来的解释器名（只探测一次）。 */
let pathPythonCache
/**
 * 探一次 PATH 上的 python（不联网、不安装）。
 * @returns {string|undefined} 可用时返回解释器名。
 */
export function pathPython() {
  if (pathPythonCache !== undefined) return pathPythonCache
  pathPythonCache = undefined
  for (const name of (process.platform === 'win32' ? ['python', 'python3', 'py'] : ['python3', 'python'])) {
    try {
      const probe = spawnSync(name, ['-V'], { encoding: 'utf8', timeout: 15000, windowsHide: true })
      if (probe?.status === 0) { pathPythonCache = name; break }
    } catch { /* 继续试下一个 */ }
  }
  return pathPythonCache
}

/**
 * 解析 Python 解释器：显式配置 → 环境变量 → 运行时目录里存在的 → PATH 上能跑的。
 * ⛔ 找不到就抛错并列出试过的位置；不假装能跑。
 * @param {{explicit?: string, env?: object}} [spec] - 输入。
 * @returns {string} 解释器（绝对路径或命令名）。
 */
export function resolvePython(spec = {}) {
  const env = spec.env ?? process.env
  const tried = []
  const explicit = typeof spec.explicit === 'string' && spec.explicit.trim() !== '' ? spec.explicit.trim() : undefined
  if (explicit !== undefined) {
    if (path.isAbsolute(explicit)) {
      if (fs.existsSync(explicit)) return explicit
      tried.push(`${explicit}: 不存在`)
    } else {
      return explicit
    }
  }
  const fromEnv = env[DEP_ENV.python]
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') {
    const value = fromEnv.trim()
    if (path.isAbsolute(value)) {
      if (fs.existsSync(value)) return value
      tried.push(`${value}: 不存在`)
    } else {
      return value
    }
  }
  for (const candidate of bundledPythonCandidates()) return candidate
  tried.push('DSH 运行时目录里没有 python 解释器')
  const onPath = pathPython()
  if (onPath !== undefined) return onPath
  tried.push('PATH 上没有可用的 python / python3')
  throw new Error(`找不到 Python 解释器（${tried.join('；')}）。可用环境变量 ${DEP_ENV.python} 显式指定。`)
}

/**
 * 只读判断某个路径能不能当「宿主源码」证据来源（存在即返回绝对路径）。
 * @param {string[]} candidates - 候选目录。
 * @returns {string|undefined} 第一个存在的目录。
 */
export function firstExistingDir(candidates) {
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.trim() === '') continue
    try {
      if (fs.statSync(candidate).isDirectory()) return path.resolve(candidate)
    } catch { /* 不存在就跳过 */ }
  }
  return undefined
}
