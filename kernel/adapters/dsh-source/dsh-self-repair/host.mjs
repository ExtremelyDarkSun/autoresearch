// GENERATED-BY: archive-author-08 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: 同会话首版。
// PURPOSE: 宿主端口层：把「真实的 Loader / profile 配置 / 工具作用域 / 声明测试 / 持久日志」封装成
//          可注入端口，供 core.mjs 的组合接口驱动。所有能力都走公开接口：
//          `@deepseek-ai/dsh-app-boot` 的 readProfilePatches / prepareProfilePatches / reconcileProfilePatches、
//          `ctx.hmr.runExclusive`、`@deepseek-ai/dsh-atomic-write` 的 withFileLock / writeFileAtomic、
//          `ctx.loader.entries()` + `Entry.update()` 公开生命周期、`ctx.tools.get/schemas/execute`。
// ORIGIN: `packages/boot/app-boot/src/index.ts` L273 reconcileProfilePatches（依赖模块内 bootstrapIncludes WeakMap）、
//         `profile-context.ts` L63 readProfilePatches、`packages/boot/hmr/src/index.ts` L139 runExclusive（嵌套直接拒）、
//         `packages/util/atomic-write/src/index.ts` L235/L79、`packages/core/tools/src/index.ts` L1063/L1230/L1260/L1369。
// CUMULATIVE-DELTA: 首版。⛔ 不 import 私有路径、⛔ 不改 app-boot 的 WeakMap、⛔ 不自造 loader：
//          reconcile 首选公开 reconcile；实例不同（WeakMap 未命中）时退回公开 Entry.update + 激活核验并如实标 mode。
//          ⛔ 不写 loaded.json；它只作旁证读数。
import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createHash, randomUUID } from 'node:crypto'
import { sha256, normPath, isInside, journalLine } from './core.mjs'

const execFileAsync = promisify(execFile)

/**
 * 解析公开的 `@deepseek-ai/dsh-atomic-write`（profile 侧解析，绕开仓库没有 node_modules 的问题）。
 * ⛔ 解析不到就如实报 unavailable，由调用方决定是否退到本地最小实现（版本标 fallback）。
 * @param {string|undefined} profileDir - profile 目录。
 * @param {object|undefined} injected - 注入的实现（测试用）。
 * @returns {Promise<{module?: object, source: string, reason?: string}>} 解析结果。
 */
async function resolveAtomicWrite(profileDir, injected) {
  if (injected !== undefined) return { module: injected, source: 'injected' }
  if (typeof profileDir !== 'string' || profileDir === '') return { source: 'unavailable', reason: '没有 profile 目录。' }
  try {
    const require = createRequire(path.join(profileDir, 'package.json'))
    const resolved = require.resolve('@deepseek-ai/dsh-atomic-write')
    return { module: await import(pathToFileURL(resolved).href), source: resolved }
  } catch (error) {
    return { source: 'unavailable', reason: String(error?.message ?? error) }
  }
}

/** 未注入 app-boot 时按 profile 解析（profile symlink 会 realpath 回仓库，bare import 解析不到依赖）。 */
async function resolveAppBoot(profileDir, injected) {
  if (injected !== undefined) return { module: injected, source: 'injected' }
  if (typeof profileDir !== 'string' || profileDir === '') return { module: undefined, source: 'unavailable', reason: '没有 profile 目录，无法解析 app-boot。' }
  try {
    const require = createRequire(path.join(profileDir, 'package.json'))
    const resolved = require.resolve('@deepseek-ai/dsh-app-boot')
    return { module: await import(pathToFileURL(resolved).href), source: resolved }
  } catch (error) {
    return { module: undefined, source: 'unavailable', reason: String(error?.message ?? error) }
  }
}

/** 把入口名归一成绝对路径（`file://` URL、正斜杠路径、Windows 盘符都要认）。 */
function entryPathOf(name) {
  if (typeof name !== 'string' || name === '') return undefined
  if (name.startsWith('file:')) {
    try { return fileURLToPath(name) } catch { return undefined }
  }
  return path.isAbsolute(name) ? name : undefined
}

/**
 * Entry → 精简状态（不打印 options 全文，避免把配置/环境写进日志）。
 * ⚠️ `ctx.loader.entries()` 直接给 **Entry**（`entry.options` / `entry.fiber`），不是行包装：
 * configEditor 与 HMR 都这样用（HMR 还读 `entry.subtree`），所以这里按真实 Entry 适配。
 * @param {object} entry - Loader Entry。
 * @returns {object} 精简状态。
 */
function entryState(entry) {
  const options = entry?.options ?? {}
  const fiberState = entry?.fiber?.state
  return {
    id: typeof options.id === 'string' ? options.id : undefined,
    name: entryPathOf(options.name) ?? (typeof options.name === 'string' ? options.name : undefined),
    rawName: options.name,
    fiberState: typeof fiberState === 'number' ? fiberState : null,
    fiberActive: fiberState === 2,
    hasSubtree: entry?.subtree !== undefined,
  }
}

/**
 * 建宿主端口。所有方法都是「读多写少、失败如实」的薄封装，不做业务判断（判断在 core.mjs）。
 * @param {object} ctx - Cordis 根上下文（必须已挂 loader / tools / hmr）。
 * @param {object} config - 配置：repoRoot、selfRoot、coreRoots、stateDir、appBoot、timeoutMs。
 * @returns {object} 端口集合。
 */
export function createHostBindings(ctx, config) {
  const repoRoot = path.resolve(requiredString(config.repoRoot, 'repoRoot'))
  const selfRoot = path.resolve(config.selfRoot ?? path.join(repoRoot, 'install/dsh-self-repair'))
  const coreRoots = (config.coreRoots ?? ['<LOCAL_ROOT>']).map(normPath)
  const stateDir = path.resolve(config.stateDir ?? path.join(repoRoot, 'temp/self_repair'))
  const journalPath = path.join(stateDir, 'journal.jsonl')
  const timeoutMs = Number.isInteger(config.timeoutMs) ? config.timeoutMs : 120_000
  // ⚠️ 绝不回退到 process.execPath：Electron 宿主里它是 GUI 可执行文件。
  const nodeExecutable = typeof config.nodeExecutable === 'string' && config.nodeExecutable !== ''
    ? config.nodeExecutable
    : (typeof process.env.DSH_SELF_REPAIR_NODE === 'string' && process.env.DSH_SELF_REPAIR_NODE !== '' ? process.env.DSH_SELF_REPAIR_NODE : undefined)
  const now = typeof config.now === 'function' ? config.now : () => new Date()
  const profileContext = ctx.get?.('profileContext')

  /** 配置补丁路径：profileContext.patchPath 优先，缺失时按 DSH_PROFILE_DIR 兜底。 */
  function patchPath() {
    const fromProfile = profileContext?.patchPath
    if (typeof fromProfile === 'string' && fromProfile !== '') return path.resolve(fromProfile)
    const env = process.env.DSH_PROFILE_DIR
    if (typeof env === 'string' && env !== '') return path.resolve(env, 'cordis.patch.yml')
    throw new Error('无法确定当前 profile 的 cordis.patch.yml：profileContext 与 DSH_PROFILE_DIR 都缺失。')
  }

  /** 读当前配置全文 + 字节 + sha。 */
  async function readPatch() {
    const file = patchPath()
    const bytes = await fs.readFile(file)
    return { path: file, bytes, text: bytes.toString('utf8'), sha256: sha256(bytes) }
  }

  /** 读 loaded.json 只作旁证：不写、不伪造；读不到就如实标 unreadable。 */
  async function readLoadedHint() {
    // 本次控制器的状态目录优先：别的插件目录里的 loaded.json 不是本目标的读数。
    const candidates = [
      path.join(stateDir, 'loaded.json'),
      path.join(repoRoot, 'temp/self_repair/loaded.json'),
      path.join(repoRoot, 'temp/goal_observer_runtime/loaded.json'),
    ]
    for (const file of candidates) {
      try {
        const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
        return {
          path: file,
          readable: true,
          version: typeof parsed.version === 'string' ? parsed.version : undefined,
          loadedAt: typeof parsed.loadedAt === 'string' ? parsed.loadedAt : undefined,
          pid: Number.isInteger(parsed.pid) ? parsed.pid : undefined,
          sameProcess: Number.isInteger(parsed.pid) ? parsed.pid === process.pid : undefined,
          note: '旁证：loaded.json 只说明装载动作发生过，不证明本会话行为已切换。',
        }
      } catch { /* 继续找下一个候选 */ }
    }
    return { readable: false, note: '没有可读的 loaded.json 旁证；不据此判任何结论。' }
  }

  /** 读目标插件自报的 release/版本（未知就保留 unknown）。 */
  function readSelfReport(adapter) {
    const spec = adapter?.selfReport
    if (spec === undefined) return { known: false, service: undefined, value: undefined, why: '适配器没有声明自报字段。' }
    let service
    try { service = ctx.get?.(spec.service, false) } catch { service = undefined }
    if (service === undefined || service === null) return { known: false, service: spec.service, value: undefined, why: `服务 ${spec.service} 不在当前进程：unknown。` }
    const value = service[spec.field]
    if (value === undefined) return { known: false, service: spec.service, value: undefined, why: `服务 ${spec.service} 没有字段 ${spec.field}：unknown。` }
    return { known: true, service: spec.service, value: typeof value === 'string' ? value : JSON.stringify(value), why: '目标自报读数。' }
  }

  /** 发行目录指纹：只算适配器声明的模块，不遍历巨型目录。 */
  async function releaseFingerprint(releaseDir, modules) {
    if (typeof releaseDir !== 'string') return { readable: false }
    try {
      const parts = []
      for (const name of modules) parts.push(await fs.readFile(path.join(releaseDir, name)))
      return { readable: true, sha256: sha256(Buffer.concat(parts)) }
    } catch (error) {
      return { readable: false, reason: String(error?.message ?? error) }
    }
  }

  /** 定位目标条目：Loader 里实际的 Entry + 磁盘字节 + 发行指纹 + 重复注册 + 自报。 */
  async function inspectEntry({ entryId, adapter }) {
    const entries = [...ctx.loader.entries()]
    const mine = entries.filter(entry => entry?.options?.id === entryId)
    const states = mine.map(entryState)
    const state = states[0]
    const modulePath = state?.name !== undefined ? path.resolve(state.name) : undefined
    let sourceSha256
    if (modulePath !== undefined) {
      try { sourceSha256 = sha256(await fs.readFile(modulePath)) } catch { sourceSha256 = undefined }
    }
    const releaseDir = modulePath === undefined ? undefined : path.dirname(modulePath)
    const release = adapter === undefined || releaseDir === undefined
      ? { readable: false }
      : await releaseFingerprint(releaseDir, adapter.modules.map(mod => mod.name))
    // 同一插件的历史 release / 旧 handler 残留：id 命中适配器形状但路径不同。
    const siblings = entries.map(entryState)
      .filter(item => item.id === entryId || (adapter !== undefined && typeof item.id === 'string' && adapter.entryIdPattern.test(item.id)))
      .map(item => ({ id: item.id, name: item.name, fiberState: item.fiberState, fiberActive: item.fiberActive }))
    return {
      entryId,
      entryName: state?.name,
      modulePath,
      fiberState: state?.fiberState ?? null,
      fiberActive: state?.fiberActive === true,
      duplicateEntries: states.length,
      loaderSiblings: siblings,
      sourceSha256,
      releaseDir,
      releaseSha256: release.readable ? release.sha256 : undefined,
      releaseReadable: release.readable === true,
      selfReport: readSelfReport(adapter),
      loadedHint: await readLoadedHint(),
      pid: process.pid,
      at: now().toISOString(),
    }
  }

  /**
   * 给子进程准备干净环境：**必须剥掉宿主测试运行器的私有变量**。
   * 父进程若是 `node --test`，会把 `NODE_TEST_CONTEXT` 传给子进程；子进程再跑 `node --test` 时会以为自己在
   * 外层 runner 里，**失败测试也返回 0**（2026-12-01 实测踩坑）。这里只剥测试器相关变量，其余继承。
   * @returns {Record<string,string>} 子进程环境。
   */
  function childEnv() {
    const env = {}
    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue
      if (key.startsWith('NODE_TEST') || key === 'NODE_V8_COVERAGE') continue
      env[key] = value
    }
    env.DSH_SELF_REPAIR_TEST = '1'
    return env
  }

  /**
   * 跑声明测试：只允许 `node --test <repo 内相对路径>`，无 shell、无网络参数。
   * ⚠️ 解释器必须是**配置冻结的 bundled Node 绝对路径**（`config.nodeExecutable`）：在 Electron 宿主里
   * `process.execPath` 是 `DeepSeek Harness.exe`，拿它跑测试会另起一个 GUI 进程（2026-12-01 独立验收指出）。
   * 没配置就如实拒，不猜、不回退到 process.execPath。
   * @param {{tests: object[], candidate?: object}} spec - 声明测试与冻结候选（用于绑定核对）。
   * @returns {Promise<object[]>} 每条测试的真实退出码与输出指纹。
   */
  async function runTests({ tests, candidate, adapter, signal }) {
    if (typeof nodeExecutable !== 'string' || !path.isAbsolute(nodeExecutable)) {
      throw new Error('未配置 bundled Node 绝对路径（config.nodeExecutable / DSH_SELF_REPAIR_NODE）：拒绝用 process.execPath 起测试进程。')
    }
    // S4 绑定：把**冻结候选**的入口/根/hash 交给声明测试，让它真跑这份字节（而不是 repo 里的源）。
    const candidateEnv = candidate?.entryPath === undefined ? {} : {
      DSH_SELF_REPAIR_CANDIDATE_ENTRY: candidate.entryPath,
      DSH_SELF_REPAIR_CANDIDATE_ROOT: candidate.releaseDir,
      DSH_SELF_REPAIR_CANDIDATE_SHA256: candidate.releaseSha256,
      // 绑定证明文件：声明测试可把「真的 import 了哪份字节」写出来，宿主侧再核。
      DSH_SELF_REPAIR_BOUND_PROOF: path.join(stateDir, `bound-${candidate.releaseSha256.slice(0, 12)}.json`),
      ...typeof adapter?.probe?.expectedMarker === 'string' ? { DSH_SELF_REPAIR_CANDIDATE_MARKER: adapter.probe.expectedMarker } : {},
    }
    const results = []
    for (const test of tests) {
      const argv = [...test.argv]
      const testFile = path.resolve(repoRoot, argv[1])
      if (!isInside(testFile, repoRoot)) throw new Error(`测试文件越界：${argv[1]}`)
      const sourceSha256 = sha256(await fs.readFile(testFile))
      const startedAt = now().toISOString()
      let exitCode
      let stdout = ''
      let stderr = ''
      try {
        const out = await execFileAsync(nodeExecutable, argv, {
          cwd: path.resolve(repoRoot, test.cwd ?? '.'), timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024,
          env: { ...childEnv(), ...candidateEnv },
          ...signal === undefined ? {} : { signal },
        })
        stdout = out.stdout
        stderr = out.stderr
        exitCode = 0
      } catch (error) {
        stdout = String(error?.stdout ?? '')
        stderr = String(error?.stderr ?? error?.message ?? '')
        exitCode = typeof error?.code === 'number' ? error.code : 1
      }
      results.push({
        id: test.id,
        argv,
        testFile: normPath(path.relative(repoRoot, testFile)),
        exitCode,
        startedAt,
        sourceSha256,
        outputSha256: sha256(`${stdout}\n${stderr}`),
        candidateReleaseSha256: candidate?.releaseSha256,
        tail: `${stdout}\n${stderr}`.trim().split('\n').slice(-8).join('\n').slice(0, 1200),
      })
    }
    // S4 绑定核验：声明测试必须把「真的 import 了哪份字节」写成证明文件；缺失或不符即拒。
    if (adapter?.testsBoundToCandidate === true && candidate?.entryPath !== undefined) {
      const proofPath = path.join(stateDir, `bound-${candidate.releaseSha256.slice(0, 12)}.json`)
      let proof
      try { proof = JSON.parse(await fs.readFile(proofPath, 'utf8')) } catch (error) {
        throw new Error(`声明测试没有产出绑定证明（${proofPath}）：拒绝把「没真跑冻结候选」当测试通过（${String(error?.message ?? error)}）。`)
      }
      if (proof.sha256 !== candidate.releaseSha256) throw new Error(`绑定证明的候选 hash 与冻结候选不符：${proof.sha256} != ${candidate.releaseSha256}`)
      if (typeof adapter.probe?.expectedMarker === 'string' && proof.marker !== adapter.probe.expectedMarker) {
        throw new Error(`绑定证明的 marker（${proof.marker}）与适配器声明（${adapter.probe.expectedMarker}）不符`)
      }
      for (const result of results) result.boundProof = proofPath
    }
    return results
  }

  /**
   * 对**冻结候选字节**做真实加载预检（语法错 / 顶层 throw / 顶层 process.exit 在这里暴露）。
   * ⚠️ 必须在**独立 bundled Node 子进程**里 import：候选模块顶层代码本身可能注册全局副作用、抛错甚至 exit，
   * 在 Host 进程里 import 会污染当前会话的 ESM 缓存（2026-12-01 独立验收指出）。子进程只做 import 与形状检查。
   * ⛔ 这仍不是安全沙箱：只支持已声明的可信本地 adapter；至少不让候选顶层把 DSH 进程带走。
   * @param {{adapter: object, candidate: object}} spec - 适配器与冻结候选。
   * @returns {Promise<{ok: boolean, exitCode: number, entryPath: string, moduleSha256: string, exports: string[], tail: string}>} 预检结果。
   */
  async function importPreflight({ adapter, candidate, signal }) {
    if (typeof nodeExecutable !== 'string' || !path.isAbsolute(nodeExecutable)) {
      throw new Error('未配置 bundled Node 绝对路径：拒绝在 Host 进程里直接 import 候选。')
    }
    const entryPath = candidate.entryPath ?? path.join(candidate.releaseDir, adapter.entryModule)
    const bytes = await fs.readFile(entryPath)
    const moduleSha256 = sha256(bytes)
    const url = `${pathToFileURL(entryPath).href}?self-repair-preflight=${moduleSha256.slice(0, 12)}`
    const script = [
      `const m = await import(${JSON.stringify(url)});`,
      'const exports = Object.keys(m);',
      "if (typeof m.apply !== 'function') { console.error('PREFLIGHT_NO_APPLY'); process.exit(3); }",
      "console.log(JSON.stringify({ ok: true, exports }));",
    ].join('\n')
    let exitCode = 0
    let stdout = ''
    let stderr = ''
    try {
      const out = await execFileAsync(nodeExecutable, ['--input-type=module', '--eval', script], {
        cwd: repoRoot, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, env: childEnv(),
        ...signal === undefined ? {} : { signal },
      })
      stdout = out.stdout
      stderr = out.stderr
    } catch (error) {
      stdout = String(error?.stdout ?? '')
      stderr = String(error?.stderr ?? error?.message ?? '')
      exitCode = typeof error?.code === 'number' ? error.code : 1
    }
    let exports = []
    try {
      const parsed = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}')
      if (Array.isArray(parsed.exports)) exports = parsed.exports.slice(0, 12)
    } catch { /* 非 JSON 输出：保留空 exports，结论按退出码判 */ }
    const ok = exitCode === 0 && exports.includes('apply')
    return {
      ok,
      exitCode,
      entryPath: normPath(path.relative(repoRoot, entryPath)),
      moduleSha256,
      exports,
      tail: `${stdout}\n${stderr}`.trim().split('\n').slice(-6).join('\n').slice(0, 900),
    }
  }

  /**
   * 漂移重核：重新读**磁盘上的候选源文件与测试文件**，与冻结时记录的 sha 比对。
   * ⛔ 只信内存 bytes 等于没绑定；测试跑完再核一次，源码/测试在期间被改就拒。
   * @param {{adapter: object, candidate: object, tests: object[]}} spec - 适配器、冻结候选、已跑测试。
   * @returns {Promise<object>} 重核结果。
   */
  async function assertNoDrift({ adapter, candidate, tests }) {
    const modules = candidate?.modules ?? []
    if (modules.length === 0) throw new Error('没有冻结候选模块：无法做漂移核对。')
    const drift = []
    for (const mod of modules) {
      if (typeof mod.path !== 'string') {
        // 内存候选（已 stage 但未带源路径）：按发行目录字节重核。
        if (typeof candidate.releaseDir !== 'string') { drift.push(`${mod.name}:no-path`); continue }
        const staged = await fs.readFile(path.join(candidate.releaseDir, mod.name))
        if (sha256(staged) !== mod.sha256) drift.push(`${mod.name}:staged-bytes`)
        continue
      }
      const current = await fs.readFile(mod.path)
      if (sha256(current) !== mod.sha256) drift.push(`${mod.name}:source`)
    }
    for (const test of tests ?? []) {
      if (typeof test.testFile !== 'string') continue
      const current = await fs.readFile(path.resolve(repoRoot, test.testFile))
      if (sha256(current) !== test.sourceSha256) drift.push(`${test.id}:test-file`)
    }
    if (drift.length > 0) throw new Error(`漂移项：${drift.join('、')}`)
    return { checkedModules: modules.length, checkedTests: tests?.length ?? 0, ok: true }
  }

  /**
   * 冻结候选模块：只允许适配器 owner 目录里的源码文件（模型/调用方不能指到任意路径）。
   * 发行目录按模块字节内容哈希命名，入口 id = `<prefix><hash 前 12 位>`（与既有安装器同口径）。
   * @param {{adapter: object, override?: Record<string,string>}} spec - 适配器与可选模块覆盖（name → 仓库内相对路径）。
   * @returns {Promise<object>} 冻结候选。
   */
  async function candidateFor({ adapter, override }) {
    if (adapter === undefined) throw new Error('没有适配器：无法冻结候选。')
    const ownerRoot = path.join(repoRoot, adapter.ownerDir)
    const ownerReal = await fs.realpath(ownerRoot).catch(() => ownerRoot)
    const repoReal = await fs.realpath(repoRoot).catch(() => repoRoot)
    const modules = []
    for (const mod of adapter.modules) {
      const rel = override?.[mod.name] ?? mod.source
      if (typeof rel !== 'string' || rel.includes('..') || /^[A-Za-z]:/u.test(rel) || rel.startsWith('/')) {
        throw new Error(`候选模块路径不合法：${rel}`)
      }
      const abs = path.resolve(repoRoot, rel)
      // lexical 检查只能挡字符串；junction/symlink 能指到 owner 外面，必须再按 realpath 核一次。
      const real = await fs.realpath(abs).catch(() => undefined)
      if (real === undefined) throw new Error(`候选模块不存在或不可读：${rel}`)
      if (!isInside(abs, ownerRoot) || !isInside(real, ownerReal) || !isInside(real, repoReal)) {
        throw new Error(`候选模块经 realpath 后不在 owner 目录 ${adapter.ownerDir} 下：${rel} → ${real}（拒绝越界链接）。`)
      }
      const bytes = await fs.readFile(real)
      modules.push({ name: mod.name, rel: normPath(rel), path: real, bytes, sha256: sha256(bytes) })
    }
    const releaseSha256 = sha256(Buffer.concat(modules.map(mod => mod.bytes)))
    const releaseDir = path.join(repoRoot, adapter.releaseRoot, releaseSha256)
    const releaseParent = await fs.realpath(path.dirname(releaseDir)).catch(() => path.dirname(releaseDir))
    if (!isInside(releaseParent, repoReal)) throw new Error(`release 目录经 realpath 后越出仓库：${releaseParent}`)
    return {
      modules,
      releaseSha256,
      releaseDir,
      entryPath: path.join(releaseDir, adapter.entryModule),
      entryId: `${adapter.entryIdPrefix}${releaseSha256.slice(0, 12)}`,
    }
  }

  /** 落 release：目录按内容哈希命名，已存在且字节不同直接拒（⛔ 不覆盖历史发行）。 */
  async function stageRelease({ adapter, candidate }) {
    const releaseDir = candidate.releaseDir
    if (!isInside(releaseDir, repoRoot)) throw new Error(`release 目录越界：${releaseDir}`)
    await fs.mkdir(releaseDir, { recursive: true })
    for (const mod of candidate.modules) {
      const dest = path.join(releaseDir, mod.name)
      try {
        await fs.writeFile(dest, mod.bytes, { flag: 'wx' })
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error
        const existing = await fs.readFile(dest)
        if (sha256(existing) !== sha256(mod.bytes)) throw new Error(`发行目录里已有同名但不同字节的文件：${mod.name}（拒绝覆盖）。`)
      }
      const back = await fs.readFile(dest)
      if (sha256(back) !== sha256(mod.bytes)) throw new Error(`落盘后回读字节不一致：${mod.name}`)
    }
    const fingerprint = await releaseFingerprint(releaseDir, candidate.modules.map(mod => mod.name))
    if (fingerprint.sha256 !== candidate.releaseSha256) throw new Error('发行指纹与候选不一致：拒绝当作已就绪。')
    return { releaseDir, releaseSha256: fingerprint.sha256 }
  }

  /**
   * 归档改前配置**实际字节**（不拿 HEAD），并复核前缀 sha。
   * ⚠️ profile 备份可能含凭据：落在 **profile 自己的私有目录** `<profile>/.self-repair/backups/`，
   * ⛔ 不进仓库、⛔ 不写进报告正文；记录只留路径 + sha + 字节数。
   */
  async function backupPatch({ targetId, bytes, beforeSha256 }) {
    const stamp = now().toISOString().replace(/[:.]/gu, '-')
    const profileDir = path.dirname(patchPath())
    const backupDir = path.join(profileDir, '.self-repair', 'backups', `${stamp}-${targetId}`)
    await fs.mkdir(backupDir, { recursive: true })
    const backupPath = path.join(backupDir, 'cordis.patch.yml')
    await fs.writeFile(backupPath, Buffer.concat([bytes, Buffer.from(`\n# SUPERSEDED-BY-SELF-REPAIR: ${patchPath()} (${now().toISOString()})\n`, 'utf8')]), { flag: 'wx' })
    const archived = await fs.readFile(backupPath)
    if (sha256(archived.subarray(0, bytes.length)) !== beforeSha256) throw new Error('改前归档字节不一致：拒绝改配置。')
    return { backupPath, backupDir, backupSha256: sha256(archived.subarray(0, bytes.length)), backupBytes: bytes.length }
  }

  /**
   * CAS 提交：**标准 profile 锁** + 重读比对 + 原子替换 + 回读核对（保留原 mode）。
   * ⚠️ 锁目标是 `join(profileDir,'package.json')`（与 config-editor / plugin-manager 的 profile 锁同一把），
   * 不是 patch 文件本身 —— 否则会和原生 manager 互不串行（2026-12-01 独立验收指出）。
   * CAS 仍针对 `cordis.patch.yml` 的实际字节。
   * @param {{afterText: string, expectedSha256: string}} spec - 新全文与期望的当前 sha。
   * @returns {Promise<{afterSha256: string}>} 提交结果。
   */
  async function commitPatch({ afterText, expectedSha256 }) {
    const file = patchPath()
    const profileLockTarget = path.join(path.dirname(file), 'package.json')
    const atomic = await resolveAtomicWrite(profileContext?.dir ?? process.env.DSH_PROFILE_DIR, config.atomicWrite)
    if (atomic.module === undefined) throw new Error(`原子写不可用（${atomic.reason ?? 'unknown'}）：拒绝用非原子路径写 profile。`)
    return atomic.module.withFileLock(profileLockTarget, async () => {
      const current = await fs.readFile(file)
      if (sha256(current) !== expectedSha256) throw new Error('配置在本次修复期间被并发修改：拒绝覆盖（CAS 失败）。')
      const stat = await fs.stat(file)
      await atomic.module.writeFileAtomic(file, afterText, { mode: stat.mode & 0o777 })
      const back = await fs.readFile(file)
      const afterSha256 = sha256(back)
      if (afterSha256 !== sha256(Buffer.from(afterText, 'utf8'))) throw new Error('写入后回读字节与预期不符：拒绝当作成功。')
      return { afterSha256 }
    })
  }

  /** 把当前 profile 的完整补丁代重新读出来（profile 层 + cwd patch + home patch + overlays）。 */
  async function currentPatches(appBoot) {
    if (appBoot?.readProfilePatches === undefined) throw new Error('app-boot 不可用：无法读完整补丁层。')
    if (profileContext === undefined) throw new Error('没有 profileContext：无法重读补丁层。')
    return appBoot.readProfilePatches('dsh', profileContext)
  }

  /**
   * 应用一次补丁代到 Loader（自带 HMR 事务）。
   * @param {{appBoot: object, requiredIds: readonly string[]}} spec - 依赖与必须激活的条目。
   * @returns {Promise<object>} 加载回执。
   */
  async function applyPatches({ appBoot, requiredIds }) {
    return exclusive(() => reconcileInside({ appBoot, requiredIds }))
  }

  /** HMR 事务入口：与自动重载共用同一条串行队列（公开 `ctx.hmr.runExclusive`，嵌套会被它自己拒）。 */
  async function exclusive(operation) {
    if (ctx.hmr === undefined || typeof ctx.hmr.runExclusive !== 'function') throw new Error('没有 hmr 服务：拒绝在没有维护窗口的情况下改配置。')
    return ctx.hmr.runExclusive(operation)
  }

  /**
   * 在**已持有** HMR 事务时应用补丁代（⛔ 内部不得再调 runExclusive）。
   * 首选公开 reconcileProfilePatches；只有它明确报「requires the root Include entry」（模块实例不同 ⇒ 它模块内的
   * WeakMap 没有被本进程 boot 填过）才退回公开 Loader Entry.update 生命周期，并按公开 reconcile 的**同样语义**做
   * 前置失败快照、旧 fiber 等待、新失败拒绝与激活核验；做不到就结构化 unsupported，⛔ 不用不完整 fallback 冒成功。
   * @param {{appBoot: object, requiredIds: readonly string[]}} spec - 依赖与必须激活的条目。
   * @returns {Promise<{mode: string, warnings: string[], failures: string[]}>} 加载回执。
   */
  async function reconcileInside({ appBoot, requiredIds }) {
    const patches = await currentPatches(appBoot)
    try {
      const warnings = await appBoot.reconcileProfilePatches(ctx.root, patches, 'dsh', requiredIds)
      return { mode: 'app-boot', warnings: [...warnings], failures: [] }
    } catch (error) {
      const message = String(error?.message ?? error)
      if (!/requires the root Include entry/u.test(message)) throw error
      return await reloadViaLoaderEntry({ appBoot, patches, requiredIds, why: message })
    }
  }

  /** 公开字段读数：Loader 里每个条目的激活失败/待服务情况（镜像 app-boot 的 inactiveEntries 判据）。 */
  async function inactiveEntriesPublic() {
    const failures = []
    for (const entry of ctx.loader.entries()) {
      let disabled
      try { disabled = entry.disabled } catch (error) {
        failures.push({ entry, kind: 'failed', error, detail: 'disabled expression failed' })
        continue
      }
      if (disabled) continue
      const fiber = entry.fiber
      if (fiber === undefined) { failures.push({ entry, kind: 'failed', detail: 'failed to import' }); continue }
      const state = fiber.state
      if (state === 2) continue
      if (state === 3) {
        try { await fiber.await() } catch (error) { failures.push({ entry, kind: 'failed', error, detail: 'activation failed' }) }
        continue
      }
      if (state === 0) {
        const missing = Object.keys(fiber.inject ?? {}).filter(service => fiber.ctx.get(service) === undefined)
        failures.push({ entry, kind: 'pending', missing, detail: `pending (waiting for services: ${missing.join(', ') || 'unknown'})` })
        continue
      }
      failures.push({ entry, kind: 'failed', detail: `fiber state ${String(state)}` })
    }
    return failures
  }

  /** 一条失败读数 → 稳定文本（与 reconcile 的 inactiveDiagnostic 同口径）。 */
  function failureDiagnostic(failure) {
    return `${failure.entry.options.id} (${failure.entry.options.name}): ${failure.detail}`
  }

  /**
   * 公开 Loader 生命周期回退路径（只在公开 reconcile 因模块实例不同不可用时用）。
   * 语义按 `packages/boot/app-boot/src/index.ts` L278–302：先快照前置失败与旧 fiber，patch 后 await 旧 fiber、
   * `loader.await()`，再核「新引入的失败」（requiredIds 命中或与前置快照不同即算新失败），并拒绝非原失败的旧 fiber 拒绝。
   * @param {{appBoot: object, patches: object[], requiredIds: readonly string[], why: string}} spec - 依赖与原因。
   * @returns {Promise<object>} 加载回执。
   */
  async function reloadViaLoaderEntry({ appBoot, patches, requiredIds, why }) {
    const includeEntry = [...ctx.loader.entries()].find(entry => entry?.options?.name === 'cordis:include')
    if (includeEntry === undefined) throw new Error('没有公开可见的根 Include 条目：拒绝自造 loader，按 unsupported 处理。')
    if (typeof appBoot?.prepareProfilePatches !== 'function') throw new Error('app-boot 不可用：无法准备补丁代。')
    const previousFailures = (await inactiveEntriesPublic()).map(failure => ({
      entry: failure.entry,
      fiber: failure.entry.fiber,
      options: JSON.stringify(failure.entry.options),
      diagnostic: failureDiagnostic(failure),
    }))
    const previousFibers = [...ctx.loader.entries()].flatMap(entry => entry.fiber === undefined ? [] : [{
      fiber: entry.fiber,
      failed: entry.fiber.state === 3 || entry.fiber.state === 4,
    }])
    const includeConfig = includeEntry.options.config ?? {}
    const configPath = typeof includeConfig.path === 'string' ? includeConfig.path : undefined
    if (configPath === undefined) throw new Error('根 Include 条目没有 config.path：无法确定补丁基准目录。')
    // config.path 可能是相对路径：按 reconcile 的同一算法（相对父 tree 的 baseUrl）归一。
    const base = includeEntry.parent?.tree?.ctx?.baseUrl
    const parentURL = new URL('.', new URL(configPath, base)).href
    const prepared = appBoot.prepareProfilePatches(ctx, [...patches], parentURL, 'dsh')
    const { patches: _previous, ...rest } = includeConfig
    await includeEntry.update({ config: { ...rest, patches: prepared } })
    const results = await Promise.allSettled(previousFibers.map(({ fiber }) => fiber.await()))
    await ctx.loader.await()
    const failures = await inactiveEntriesPublic()
    const introduced = failures.filter(failure => requiredIds.includes(failure.entry.options.id)
      || !previousFailures.some(previous => previous.entry === failure.entry
        && previous.fiber === failure.entry.fiber
        && previous.options === JSON.stringify(failure.entry.options)
        && previous.diagnostic === failureDiagnostic(failure)))
    if (introduced.length > 0) {
      throw new Error(`dsh: warning: ${introduced.length} entr${introduced.length === 1 ? 'y' : 'ies'} did not activate\n${introduced.map(failureDiagnostic).join('\n')}`)
    }
    for (const [index, result] of results.entries()) {
      if (result.status === 'rejected' && !previousFibers[index]?.failed) throw result.reason
    }
    if (typeof ctx.emit === 'function') ctx.emit('app-boot/config-reload')
    return {
      mode: 'loader-entry',
      warnings: failures.map(failureDiagnostic),
      failures: [],
      note: `app-boot reconcile 不可用（${why.slice(0, 120)}），走公开 Entry.update；已按公开 reconcile 语义做旧 fiber 等待与新失败拒绝。`,
    }
  }

  /** 读某条目在 Loader 里的当前状态（加载后核验用）。 */
  async function loaderState({ entryId, adapter }) {
    return inspectEntry({ entryId, adapter })
  }

  /**
   * 适配器前置 guard：只有已登记的 guard id 才放行，其余一律拒。
   * ⚠️ 必须**实时读本进程**的 agents/goals，⛔ 不用外部 audit 缓存、⛔ 不停其它会话去制造窗口。
   * @param {{adapter: object}} spec - 适配器。
   * @returns {Promise<object>} 检查读数（{guard, checkedAgents, armed}）。
   */
  async function assertAdapterGuard({ adapter }) {
    if (adapter?.guard === undefined) return { guard: null, checkedAgents: 0, armed: 0 }
    if (adapter.guard !== 'live-observer-armed') throw new Error(`未知适配器前置 guard：${adapter.guard}（拒绝在无法判定的窗口里改生产插件）。`)
    const agents = ctx.get?.('agents', false)
    const goals = ctx.get?.('goals', false)
    if (agents === undefined || typeof agents.list !== 'function' || goals === undefined || typeof goals.get !== 'function') {
      throw new Error('读不到 agents/goals 服务：无法确认维护窗口，拒绝更新观察者。')
    }
    const all = agents.list()
    const armed = []
    for (const agent of all) {
      // ⛔ 读不到就抛（不把 unknown 当 0）：goal 服务按 agent 取，抛错=窗口未知。
      const goal = goals.get(agent)
      if (goal === undefined || goal === null) continue
      if (goal.phase !== 'active') continue
      if (typeof goal.objective !== 'string' || !goal.objective.startsWith('[观察者]')) continue
      // 三态必须显式：armed 计数，disarmed 跳过，缺失/其它值一律 unknown ⇒ 抛。
      if (goal.activation === 'disarmed') continue
      if (goal.activation !== 'armed') {
        throw new Error(`观察者目标的 activation 读数不是 armed/disarmed（${String(goal.activation)}）：窗口未知，拒绝更新。`)
      }
      armed.push({ agentId: agent.id, goalId: goal.id, revision: goal.revision })
    }
    if (armed.length > 0) {
      throw new Error(`仍有 ${armed.length} 个 armed 的观察者目标（${armed.map(item => item.goalId).join('、')}）：拒绝在维护窗口外更新观察者；⛔ 不停其它会话制造窗口。`)
    }
    return { guard: adapter.guard, checkedAgents: all.length, armed: 0 }
  }

  /** 取当前 scope 解析到的工具定义（只用于旁证：对象引用变化本身不算功能恢复）。 */
  function resolveTool({ name, agent }) {
    try {
      const definition = ctx.tools.get(name, agent)
      return { exists: definition !== undefined, description: definition?.description }
    } catch (error) {
      return { exists: false, error: String(error?.message ?? error) }
    }
  }

  /**
   * 真实行为探针：走 `ctx.tools.execute` 完整管线（guard / approval / handler），不带 nonce 的读法不采信。
   * @param {{spec: object, agent: object, nonce: string}} spec - 探针声明、当前 agent scope、一次性 nonce。
   * @returns {Promise<object>} 读数（present/marker/nonceEcho/selfReport/error）。
   */
  async function probe({ spec, agent, nonce, adapter }) {
    const selfReport = readSelfReport(adapter)
    if (spec === undefined || spec.kind === 'none') {
      return { present: false, error: '适配器没有声明探针', selfReport: selfReport.known ? selfReport.value : undefined }
    }
    if (spec.kind === 'service-surface') {
      let service
      try { service = ctx.get?.(spec.service, false) } catch { service = undefined }
      const present = service !== undefined && service !== null
      return {
        present,
        selfReport: selfReport.known ? selfReport.value : undefined,
        ...present ? {} : { error: `服务 ${spec.service} 不可见` },
      }
    }
    if (spec.kind !== 'tool-nonce') return { present: false, error: `未知探针形态 ${spec.kind}`, selfReport: selfReport.known ? selfReport.value : undefined }
    const field = spec.nonceField ?? 'nonce'
    const signal = AbortSignal.timeout(timeoutMs)
    let result
    try {
      result = await ctx.tools.execute({
        callId: `self-repair-probe-${randomUUID()}`,
        name: spec.tool,
        arguments: { [field]: nonce },
        ...agent === undefined ? {} : { agent },
        signal,
      })
    } catch (error) {
      return { present: false, error: String(error?.message ?? error), selfReport: selfReport.known ? selfReport.value : undefined }
    }
    if (result.isError) {
      const code = result.error?.info?.code
      return {
        present: code === 'UNKNOWN_TOOL' ? false : true,
        error: result.error?.message ?? '探针执行失败',
        selfReport: selfReport.known ? selfReport.value : undefined,
      }
    }
    const value = result.value !== null && typeof result.value === 'object' ? result.value : {}
    return {
      present: true,
      marker: typeof value.marker === 'string' ? value.marker : undefined,
      nonceEcho: value[field] === nonce,
      selfReport: selfReport.known ? selfReport.value : undefined,
    }
  }

  /** 判探针工具在当前 scope 是否可见（用于「旧 handler / 未知」如实保留）。 */
  function toolVisible({ name, agent }) {
    try { return ctx.tools.get(name, agent) !== undefined } catch { return false }
  }

  /**
   * 追加持久日志（JSONL，只追加）。**失败必须抛**：拿「日志写不进去」当成功会丢证据，
   * 而重复 apply 的判据正靠这条日志（⛔ 不能吞错误后当首次执行）。
   * @param {object} record - 记录（只放可序列化字段，⛔ 不写 agent 对象/配置正文）。
   * @returns {Promise<{ok: true, path: string}>} 写入结果。
   */
  async function journalAppend(record) {
    await fs.mkdir(stateDir, { recursive: true })
    await fs.appendFile(journalPath, journalLine(record), { encoding: 'utf8' })
    return { ok: true, path: journalPath }
  }

  /**
   * 读**全部**日志（续接与「同条件不重复」判据都要看全量，⛔ 不能只看最近 N 条）。
   * 文件不存在 = 空日志；其它读取错误直接抛（⛔ 不把读失败当空日志）。
   * @returns {Promise<object[]>} 记录数组（坏行单独标记，不静默丢弃）。
   */
  async function journalRecent({ limit } = {}) {
    let text
    try {
      text = await fs.readFile(journalPath, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return []
      throw error
    }
    const lines = text.split('\n').filter(line => line.trim() !== '')
    const records = lines.map(line => { try { return JSON.parse(line) } catch { return { unparsable: line.slice(0, 200) } } })
    return Number.isInteger(limit) && limit > 0 ? records.slice(-limit) : records
  }

  return {
    repoRoot,
    selfRoot,
    coreRoots,
    stateDir,
    journalPath,
    now,
    randomId: () => randomUUID(),
    hash: sha256,
    nodeExecutable,
    patchPath,
    readPatch,
    candidateFor,
    inspectEntry,
    runTests,
    importPreflight,
    assertNoDrift,
    stageRelease,
    backupPatch,
    commitPatch,
    exclusive,
    reconcileInside,
    assertAdapterGuard,
    applyPatches,
    loaderState,
    resolveTool,
    toolVisible,
    probe,
    journalAppend,
    journalRecent,
    resolveAppBoot: (injected = config.appBoot) => resolveAppBoot(profileContext?.dir ?? process.env.DSH_PROFILE_DIR, injected),
    readSelfReport,
    profileContext,
    ctx,
  }
}

/** 必填字符串参数校验（早失败，别把 undefined 当路径用）。 */
function requiredString(value, name) {
  if (typeof value !== 'string' || value === '') throw new Error(`缺少 ${name}（必须是绝对路径字符串）。`)
  return value
}

/** 供测试/诊断用：算一个目录里声明文件的指纹。 */
export async function fingerprintFiles(dir, names) {
  const parts = []
  for (const name of names) parts.push(await fs.readFile(path.join(dir, name)))
  return createHash('sha256').update(Buffer.concat(parts)).digest('hex')
}
