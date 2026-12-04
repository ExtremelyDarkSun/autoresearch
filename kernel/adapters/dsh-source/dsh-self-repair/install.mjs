#!/usr/bin/env node
// GENERATED-BY: DSH 子会话（session 内生成；`install/dsh-self-repair/install.mjs`，本会话独有 owner）
// LAST-EDIT: DSH 子会话（2026-12-01 第 3 版）：按主审两个阻断 + 两项要求改 ——
//   ① plan→锁前必须用 `describeProfile()` 复采样并与 plan.profileState.sha256 **对账**，不符即 exit 4，⛔ 不静默接受变化；
//   ② prepared manifest 增加 afterSha256 / afterBytes（写前算好并持久化），使崩溃/`applied` 失败后 rollback 仍能匹配自己的真实写入；
//   ③ release.json 的 createdAt 会破坏「同 hash 重装」：已有且可核验的 record 直接复用，不因新时间强求字节一致；
//   ④ 补齐 GENERATED-BY 头（SCOPE 不替代它）。②③ 与 bootstrap 的正确模型一致。
// ORIGIN: 主会话 2026-12-01 派工 —— 新增 controller（非改既有插件）；冻结 4 个 runtime 模块到
//   `install/dsh-self-repair/releases/<hash>/`；新 id `self-repair-<hash12>`；config 显式 repoRoot / selfRoot /
//   nodeExecutable（⛔ 冻结后的运行时代码不得靠 `../..` 反推 repo）。仅本文件与 installer.test.mjs 由本会话拥有。
// PURPOSE: 用公开 `@deepseek-ai/dsh-atomic-write`（withFileLock + writeFileAtomic）把一条 controller 入口
//   精确追加进 profile 的 cordis.patch.yml；默认只 inspect/prepare（dry-run），显式 `--execute` 才写；
//   写前把改前字节落到 profile 私有 CAS + archive，manifest 先 prepared 再 applied；回滚只回自己那一条。
// SCOPE: ⛔ 不动 home patch、⛔ 不动 observer / 旧工具 / 旧 entry、⛔ 不重启、⛔ 无删除路径、
//   ⛔ 不自建 Loader/HMR 引擎（加载交宿主公开 patch 重组合）。本阶段只供本地夹具，⛔ 不跑真实 profile。
// CUMULATIVE-DELTA: v1 首版。v2 = source 默认改 selfRoot、nodeExecutable 必须显式（⛔ 不回退 process.execPath）、
//   加只读 `diff`；v3 = 锁前 SHA 对账、prepared manifest 补 after SHA/bytes、release record 复用、GENERATED-BY 头。
//
// 用法:
//   node install.mjs inspect  [--profile <dir>] [--self-root <dir>] [--repo-root <dir>] [--source <dir>]
//   node install.mjs prepare  [--profile <dir>] [...]                 # 只算 hash/id/config/entry，不写
//   node install.mjs apply    [--profile <dir>] [...] [--execute] [--expect-before-sha <sha>]
//   node install.mjs rollback [--profile <dir>] [--manifest <file>] [--execute]
// 退出码: 0 成功/计划；2 用法错误；3 前置拒绝（源不完整 / 重复 id / 多活 / 源漂移 / 空补丁 / home）；
//   4 并发改动（含 --expect-before-sha 不符）；5 回滚被拒；1 其它。

import { createHash } from 'node:crypto'
import { constants, readFileSync, readdirSync } from 'node:fs'
import { access, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SELF_FILE = fileURLToPath(import.meta.url)
const SELF_ROOT_DEFAULT = dirname(SELF_FILE)
const MODULE_NAMES = ['index', 'core', 'host', 'adapters']
const MODULE_EXT = '.mjs'
const ATOMIC_SDK = '@deepseek-ai/dsh-atomic-write'
const STATE_DIR_NAME = '.self-repair-audit'
const ID_PREFIX = 'self-repair-'
const LOCK_WAIT_MS = 120_000

const EXIT = { ok: 0, fail: 1, usage: 2, precheck: 3, concurrent: 4, rollbackRefused: 5 }

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function stamp() {
  return new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
}

function posix(value) {
  return value.replaceAll('\\', '/')
}

function say(payload, code = 0) {
  process.stdout.write(`${JSON.stringify(payload, undefined, 2)}\n`)
  return code
}

function refuse(reason, detail, code) {
  return say({ ok: false, reason, ...detail }, code)
}

async function exists(path) {
  try {
    await access(path, constants.F_OK)
    return true
  } catch {
    return false
  }
}

function fileMode(info) {
  return info.mode & 0o777
}

/** 写不可变工件：已存在则校验一致后复用；不一致拒不覆盖（无删除路径）。 */
async function writeImmutable(path, bytes, expectedSha, label) {
  await mkdir(dirname(path), { recursive: true })
  if (await exists(path)) {
    const current = await readFile(path)
    if (sha256(current) !== expectedSha) {
      throw Object.assign(new Error(`${label} 已存在但内容不符（不可变路径冲突）: ${path}`), { code: EXIT.precheck })
    }
    return { path, created: false, sha256: expectedSha }
  }
  await writeFile(path, bytes, { flag: 'wx' })
  const verify = await readFile(path)
  if (sha256(verify) !== expectedSha) {
    throw Object.assign(new Error(`${label} 回读校验失败: ${path}`), { code: EXIT.precheck })
  }
  return { path, created: true, sha256: expectedSha }
}

function parseArgs(argv) {
  const [command = 'inspect', ...rest] = argv
  const flags = {}
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index]
    if (!token.startsWith('--')) continue
    const key = token.slice(2)
    const next = rest[index + 1]
    if (next === undefined || next.startsWith('--')) flags[key] = true
    else {
      flags[key] = next
      index += 1
    }
  }
  return { command, flags }
}

/** 读 4 个源模块；缺一个即 source-incomplete（⛔ 不猜、不补空文件）。 */
async function readSources(layout) {
  const modules = []
  const missing = []
  for (const name of MODULE_NAMES) {
    const path = join(layout.sourceDir, `${name}${MODULE_EXT}`)
    if (!(await exists(path))) {
      missing.push(posix(path))
      continue
    }
    const bytes = await readFile(path)
    modules.push({ name, file: `${name}${MODULE_EXT}`, sha256: sha256(bytes), bytes: bytes.length, sourcePath: path })
  }
  if (missing.length > 0) {
    throw Object.assign(new Error(`源不完整：缺少 ${missing.length} 个模块`), { code: EXIT.precheck, reason: 'source-incomplete', missing })
  }
  return modules
}

/** release hash：只由「模块名 + 内容 sha + 字节数」按固定顺序决定（与路径无关）。 */
function computeReleaseHash(modules) {
  const digest = createHash('sha256')
  for (const name of MODULE_NAMES) {
    const module = modules.find(candidate => candidate.name === name)
    digest.update(`${name}\0${module.sha256}\0${module.bytes}\n`)
  }
  return digest.digest('hex')
}

/** 解析布局：source 默认 **selfRoot**（4 个模块就在 selfRoot/{index,core,host,adapters}.mjs）。 */
async function resolveLayout(flags) {
  const selfRoot = resolve(typeof flags['self-root'] === 'string' ? flags['self-root'] : SELF_ROOT_DEFAULT)
  const repoRoot = resolve(typeof flags['repo-root'] === 'string'
    ? flags['repo-root']
    : join(selfRoot, '..', '..'))
  const sourceDir = resolve(typeof flags.source === 'string' ? flags.source : selfRoot)
  const releasesDir = join(selfRoot, 'releases')
  const node = resolveNodeExecutable(flags, releasesDir)
  return { selfRoot, repoRoot, sourceDir, nodeExecutable: node.value, nodeExecutableSource: node.source, nodeExecutableCandidates: node.candidates, releasesDir }
}

/**
 * nodeExecutable：**必须**是 bundled Node，⛔ 不回退 process.execPath（那是 Electron 时不可用）。
 * 解析顺序：--node-executable → env（SELF_REPAIR_NODE_EXECUTABLE / DSH_NODE_EXECUTABLE）→ 既有 release 记录里的已配置值。
 * 解析不到 ⇒ value=null，由命令层拒绝（inspect 只报告不失败）。
 */
function resolveNodeExecutable(flags, releasesDir) {
  const fromFlag = typeof flags['node-executable'] === 'string' ? flags['node-executable'] : null
  if (fromFlag !== null && fromFlag !== '') return { value: resolve(fromFlag), source: 'flag', candidates: [] }
  const envValue = process.env.SELF_REPAIR_NODE_EXECUTABLE ?? process.env.DSH_NODE_EXECUTABLE ?? null
  if (typeof envValue === 'string' && envValue.length > 0) return { value: resolve(envValue), source: 'env', candidates: [] }
  const configured = probeConfiguredNode(releasesDir)
  if (configured.length === 1) return { value: configured[0], source: 'release-record', candidates: configured }
  return { value: null, source: configured.length > 1 ? 'ambiguous-release-records' : 'unset', candidates: configured }
}

/** 只读探测既有 release 记录里配置过的 nodeExecutable（同步读，失败即忽略）。 */
function probeConfiguredNode(releasesDir) {
  const values = new Set()
  let names = []
  try {
    names = readdirSync(releasesDir).filter(name => /^[0-9a-f]{64}$/.test(name))
  } catch {
    return []
  }
  for (const name of names) {
    try {
      const record = JSON.parse(readFileSync(join(releasesDir, name, 'release.json'), 'utf8'))
      const value = record?.config?.nodeExecutable
      if (typeof value === 'string' && value.length > 0) values.add(value)
    } catch {
      // 读不动的记录跳过（不据此下结论）
    }
  }
  return [...values]
}

function resolveProfileArg(flags, required) {
  const candidate = typeof flags.profile === 'string' ? flags.profile : process.env.DSH_PROFILE_DIR
  if (candidate === undefined || candidate === null || candidate === '') {
    if (required) throw Object.assign(new Error('需要绝对 profile 目录：--profile <dir> 或 DSH_PROFILE_DIR'), { code: EXIT.usage })
    return null
  }
  if (!isAbsolute(candidate)) throw Object.assign(new Error('--profile 必须是绝对路径'), { code: EXIT.usage })
  return resolve(candidate)
}

async function describeProfile(profileDir) {
  const home = process.env.DSH_HOME === undefined ? null : resolve(process.env.DSH_HOME)
  if (home !== null && profileDir === home) {
    throw Object.assign(new Error('拒绝：目标是 DSH home 而不是 profile（⛔ 不动 home patch）'), { code: EXIT.precheck, reason: 'ds-home-refused' })
  }
  const patchPath = join(profileDir, 'cordis.patch.yml')
  if (!(await exists(patchPath))) {
    throw Object.assign(new Error(`拒绝：${patchPath} 不存在`), { code: EXIT.precheck, reason: 'profile-patch-missing' })
  }
  const bytes = await readFile(patchPath)
  const stateDir = join(profileDir, STATE_DIR_NAME)
  return {
    dir: profileDir,
    patchPath,
    bytes,
    sha256: sha256(bytes),
    text: bytes.toString('utf8'),
    lockTarget: join(profileDir, 'package.json'),
    stateDir,
    casDir: join(stateDir, 'cas'),
    archiveDir: join(stateDir, 'archive'),
    manifestDir: join(stateDir, 'manifests'),
  }
}

/** 从补丁文本里抽出所有 controller 入口（只读 id / name，⛔ 不读 config）。 */
function scanControllerEntries(text) {
  const entries = []
  const blocks = text.split('\n')
  let current = null
  for (const line of blocks) {
    const idMatch = /^\s*-?\s*id:\s*['"]?([A-Za-z0-9_.:@/-]+)['"]?\s*$/.exec(line)
    if (idMatch !== null && idMatch[1].startsWith(ID_PREFIX)) {
      current = { id: idMatch[1], name: null }
      entries.push(current)
      continue
    }
    const nameMatch = /^\s*name:\s*['"]?([^'"\n]+)['"]?\s*$/.exec(line)
    if (nameMatch !== null && current !== null && current.name === null) current.name = nameMatch[1].trim()
  }
  return entries
}

function buildEntryText({ entryId, releaseDir, layout }) {
  const nodeValue = layout.nodeExecutable === null ? '<unresolved>' : posix(layout.nodeExecutable)
  return `\n# GENERATED-BY: dsh-self-repair installer (${new Date().toISOString()})\n`
    + `# PURPOSE: self-repair controller（${entryId}）。整块可整体回滚；config 显式给出 repoRoot/selfRoot/nodeExecutable。\n`
    + '- insert:\n'
    + `    - id: ${entryId}\n`
    + `      name: '${posix(join(releaseDir, `index${MODULE_EXT}`))}'\n`
    + '      config:\n'
    + `        repoRoot: '${posix(layout.repoRoot)}'\n`
    + `        selfRoot: '${posix(layout.selfRoot)}'\n`
    + `        nodeExecutable: '${nodeValue}'\n`
    + `# stamp: ${stamp()}\n`
}

let atomicSdkCache = null

function assertAtomicApi(mod, source) {
  if (typeof mod?.withFileLock !== 'function' || typeof mod?.writeFileAtomic !== 'function') {
    throw Object.assign(new Error(`atomic SDK 缺少 withFileLock / writeFileAtomic（来源 ${source}）`), { code: EXIT.precheck })
  }
  return { withFileLock: mod.withFileLock, writeFileAtomic: mod.writeFileAtomic, source }
}

/** 公开 atomic-write SDK：显式注入优先，否则从目标 profile 的 createRequire 解析。 */
async function loadAtomicSdk(profileDir, flags) {
  if (atomicSdkCache !== null && atomicSdkCache.profileDir === profileDir) return atomicSdkCache
  const tried = []
  const explicit = typeof flags['atomic-write'] === 'string'
    ? flags['atomic-write']
    : (process.env.SELF_REPAIR_ATOMIC_WRITE ?? null)
  if (explicit !== null && explicit !== '') {
    const abs = resolve(explicit)
    try {
      const mod = await import(pathToFileURL(abs).href)
      atomicSdkCache = { ...assertAtomicApi(mod, abs), profileDir }
      return atomicSdkCache
    } catch (error) {
      tried.push({ source: 'explicit', path: abs, error: messageOf(error) })
    }
  }
  let resolvedPath = null
  try {
    resolvedPath = createRequire(join(profileDir, 'package.json')).resolve(ATOMIC_SDK)
  } catch (error) {
    tried.push({ source: 'profile-createRequire', spec: ATOMIC_SDK, error: messageOf(error) })
  }
  if (resolvedPath !== null) {
    try {
      const mod = await import(pathToFileURL(resolvedPath).href)
      atomicSdkCache = { ...assertAtomicApi(mod, resolvedPath), profileDir, resolvedPath }
      return atomicSdkCache
    } catch (error) {
      tried.push({ source: 'profile-createRequire', path: resolvedPath, error: messageOf(error) })
    }
  }
  throw Object.assign(new Error(`无法加载公开 atomic-write SDK（${ATOMIC_SDK}）`), { code: EXIT.precheck, reason: 'atomic-sdk-unavailable', tried })
}

async function writeManifest(sdk, path, manifest) {
  await sdk.writeFileAtomic(path, `${JSON.stringify(manifest, undefined, 2)}\n`, { mode: 0o600, dirMode: 0o700 })
}

/** 读取已冻结的 release 记录，并重核 4 个文件的内容哈希（⛔ 只认记录与字节都一致）。 */
async function verifyRelease(releaseDir) {
  const recordPath = join(releaseDir, 'release.json')
  if (!(await exists(recordPath))) return { present: false }
  const record = JSON.parse(await readFile(recordPath, 'utf8'))
  const problems = []
  const modules = []
  for (const name of MODULE_NAMES) {
    const file = join(releaseDir, `${name}${MODULE_EXT}`)
    if (!(await exists(file))) {
      problems.push(`missing:${name}${MODULE_EXT}`)
      continue
    }
    const bytes = await readFile(file)
    const recorded = (record.modules ?? []).find(row => row.name === name)
    if (recorded === undefined) problems.push(`unrecorded:${name}`)
    else if (recorded.sha256 !== sha256(bytes)) problems.push(`sha-mismatch:${name}`)
    else modules.push({ name, sha256: recorded.sha256, bytes: recorded.bytes })
  }
  const recomputed = modules.length === MODULE_NAMES.length ? computeReleaseHash(modules) : null
  if (recomputed !== null && recomputed !== record.releaseHash) problems.push('release-hash-mismatch')
  return { present: true, record, recordPath, problems, recomputed }
}

/** inspect / prepare 共用：算出发布计划，不写任何东西。 */
async function planRelease(flags) {
  const layout = await resolveLayout(flags)
  const modules = await readSources(layout)
  const releaseHash = computeReleaseHash(modules)
  const hash12 = releaseHash.slice(0, 12)
  const entryId = `${ID_PREFIX}${hash12}`
  const releaseDir = join(layout.releasesDir, releaseHash)
  const refusals = []
  // nodeExecutable 必须是显式 bundled Node；⛔ 不用 process.execPath（Electron 下不可用）。
  if (layout.nodeExecutable === null) {
    refusals.push({
      reason: 'node-executable-required',
      hint: '传 --node-executable <bundled node 绝对路径>（或 env SELF_REPAIR_NODE_EXECUTABLE）；⛔ 不回退 process.execPath',
      nodeExecutableSource: layout.nodeExecutableSource,
      candidates: layout.nodeExecutableCandidates,
    })
  }
  const entryText = buildEntryText({ entryId, releaseDir, layout })
  const profileDir = resolveProfileArg(flags, false)
  let profileState = null
  if (profileDir !== null) {
    const profile = await describeProfile(profileDir)
    const controllers = scanControllerEntries(profile.text)
    const sameId = controllers.filter(entry => entry.id === entryId)
    const others = controllers.filter(entry => entry.id !== entryId)
    if (sameId.length > 0) refusals.push({ reason: 'duplicate-id', id: entryId })
    // 多活：盘上已有另一条 controller 入口 ⇒ 拒绝（同一时刻只允许一条）。
    if (others.length > 0) refusals.push({ reason: 'multiple-live', others: others.map(entry => entry.id) })
    if (/^\s*(\[\])?\s*$/.test(profile.text) || /\[\]\s*$/.test(profile.text.trimEnd())) {
      refusals.push({ reason: 'unsafe-append-target' })
    }
    const releaseState = await verifyRelease(releaseDir)
    if (releaseState.present && releaseState.problems.length > 0) {
      // 冻结产物与记录不符 ⇒ 源/产物漂移，拒绝复用。
      refusals.push({ reason: 'release-drift', problems: releaseState.problems })
    }
    profileState = {
      dir: profile.dir,
      patchPath: profile.patchPath,
      bytes: profile.bytes.length,
      sha256: profile.sha256,
      controllerEntries: controllers,
      stateDir: profile.stateDir,
    }
  }

  const expectedBefore = typeof flags['expect-before-sha'] === 'string' ? flags['expect-before-sha'] : null
  if (expectedBefore !== null && profileState !== null && expectedBefore !== profileState.sha256) {
    refusals.push({ reason: 'expect-before-sha-mismatch', expected: expectedBefore, actual: profileState.sha256 })
  }

  return {
    layout,
    modules,
    releaseHash,
    hash12,
    entryId,
    releaseDir,
    entryText,
    profileDir,
    profileState,
    refusals,
  }
}

function planPayload(plan, command) {
  return {
    ok: plan.refusals.length === 0,
    command,
    phase: 'planned',
    executed: false,
    releaseHash: plan.releaseHash,
    hash12: plan.hash12,
    entryId: plan.entryId,
    releaseDir: posix(plan.releaseDir),
    entryName: posix(join(plan.releaseDir, `index${MODULE_EXT}`)),
    modules: plan.modules.map(module => ({ name: module.name, file: module.file, sha256: module.sha256, bytes: module.bytes })),
    config: {
      repoRoot: posix(plan.layout.repoRoot),
      selfRoot: posix(plan.layout.selfRoot),
      nodeExecutable: plan.layout.nodeExecutable === null ? null : posix(plan.layout.nodeExecutable),
    },
    nodeExecutableSource: plan.layout.nodeExecutableSource,
    sourceDir: posix(plan.layout.sourceDir),
    profile: plan.profileState,
    entryText: plan.entryText,
    refusals: plan.refusals,
    executeHint: '默认不写；加 --execute 才落盘',
  }
}

async function commandInspect(flags) {
  const layout = await resolveLayout(flags)
  const profileDir = resolveProfileArg(flags, false)
  const result = {
    ok: true,
    command: 'inspect',
    selfRoot: posix(layout.selfRoot),
    repoRoot: posix(layout.repoRoot),
    sourceDir: posix(layout.sourceDir),
    nodeExecutable: layout.nodeExecutable === null ? null : posix(layout.nodeExecutable),
    nodeExecutableSource: layout.nodeExecutableSource,
    nodeExecutableCandidates: layout.nodeExecutableCandidates.map(posix),
    releases: (await exists(layout.releasesDir))
      ? (await readdir(layout.releasesDir)).filter(name => /^[0-9a-f]{64}$/.test(name))
      : [],
  }
  if (profileDir !== null) {
    const profile = await describeProfile(profileDir)
    result.profile = {
      dir: profile.dir,
      patchPath: profile.patchPath,
      bytes: profile.bytes.length,
      sha256: profile.sha256,
      controllerEntries: scanControllerEntries(profile.text),
      stateDir: profile.stateDir,
      stateDirExists: await exists(profile.stateDir),
    }
  }
  try {
    const sources = await readSources(layout)
    result.source = {
      complete: true,
      modules: sources.map(module => ({ name: module.name, sha256: module.sha256, bytes: module.bytes })),
      releaseHash: computeReleaseHash(sources),
    }
  } catch (error) {
    result.source = { complete: false, reason: error.reason ?? 'source-error', missing: error.missing ?? [], error: messageOf(error) }
  }
  return say(result)
}

async function commandPrepare(flags) {
  const outPath = typeof flags.out === 'string' ? resolve(flags.out) : null
  let payload
  let code
  try {
    const plan = await planRelease(flags)
    payload = { ...planPayload(plan, 'prepare'), sourceComplete: true }
    code = plan.refusals.length === 0 ? EXIT.ok : EXIT.precheck
  } catch (error) {
    // 源不完整等前置失败：仍给出 plan 需要的只读字段（⛔ 不 dump profile 内容）。
    const layout = await resolveLayout(flags).catch(() => null)
    const profileDir = resolveProfileArg(flags, false)
    const profile = profileDir === null ? null : await describeProfile(profileDir).catch(() => null)
    payload = {
      ok: false,
      command: 'prepare',
      phase: 'precheck-failed',
      executed: false,
      reason: error?.reason ?? 'error',
      error: messageOf(error),
      sourceComplete: false,
      missing: error?.missing ?? null,
      entryId: null,
      releaseHash: null,
      hash12: null,
      sourceDir: layout === null ? null : posix(layout.sourceDir),
      config: layout === null ? null : {
        repoRoot: posix(layout.repoRoot),
        selfRoot: posix(layout.selfRoot),
        nodeExecutable: layout.nodeExecutable === null ? null : posix(layout.nodeExecutable),
      },
      nodeExecutableSource: layout?.nodeExecutableSource ?? null,
      profileBefore: profile === null ? null : { dir: profile.dir, sha256: profile.sha256, bytes: profile.bytes.length },
      refusals: [{ reason: error?.reason ?? 'error', ...(Array.isArray(error?.missing) ? { missing: error.missing } : {}) }],
    }
    code = typeof error?.code === 'number' ? error.code : EXIT.precheck
  }
  if (outPath !== null) {
    await mkdir(dirname(outPath), { recursive: true })
    await writeFile(outPath, `${JSON.stringify(payload, undefined, 2)}\n`, { mode: 0o600 })
    payload.savedTo = posix(outPath)
  }
  return say(payload, code)
}

async function commandApply(flags) {
  const plan = await planRelease(flags)
  const payload = planPayload(plan, 'apply')
  if (plan.refusals.length > 0) {
    return say({ ...payload, phase: 'refused' }, plan.refusals.some(row => row.reason === 'expect-before-sha-mismatch') ? EXIT.concurrent : EXIT.precheck)
  }
  if (plan.profileState === null) {
    return refuse('profile-required', { hint: 'apply 需要 --profile <dir> 或 DSH_PROFILE_DIR' }, EXIT.usage)
  }
  if (flags.execute !== true) return say({ ...payload, executeRequired: '带 --execute 才落盘（默认 dry-run）' })

  const profile = await describeProfile(plan.profileDir)
  // ① 锁前对账：plan 的快照必须与此刻字节一致；⛔ 不用「重新采样」自动接受并发写入。
  if (profile.sha256 !== plan.profileState.sha256) {
    return say({
      ...payload,
      phase: 'refused',
      reason: 'concurrent-modification-before-lock',
      planSha256: plan.profileState.sha256,
      actualSha256: profile.sha256,
      hint: 'plan 与执行前字节不一致（期间有并发写入）：⛔ 未写；请重新 prepare 复核后再执行',
    }, EXIT.concurrent)
  }
  const sdk = await loadAtomicSdk(profile.dir, flags)
  const manifestPath = join(profile.manifestDir, `controller-${stamp()}-${plan.entryId}.json`)
  const casPath = join(profile.casDir, `sha256-${profile.sha256}`, 'cordis.patch.yml')
  const archivePath = join(profile.archiveDir, `${stamp()}-${plan.entryId}`, 'cordis.patch.yml')
  // ② 写前算好 after 字节与 SHA，并写进 prepared manifest：
  //    崩溃或 applied 写失败时，rollback 仍能匹配「我本该写出的那份」，而不是无据可查。
  const plannedAfterBytes = Buffer.concat([profile.bytes, Buffer.from(plan.entryText, 'utf8')])
  const plannedAfterSha = sha256(plannedAfterBytes)
  const manifestBase = {
    kind: 'dsh-self-repair-controller-manifest',
    schema: 2,
    entryId: plan.entryId,
    releaseHash: plan.releaseHash,
    releaseDir: plan.releaseDir,
    modules: plan.modules.map(module => ({ name: module.name, sha256: module.sha256, bytes: module.bytes })),
    config: {
      repoRoot: plan.layout.repoRoot,
      selfRoot: plan.layout.selfRoot,
      nodeExecutable: plan.layout.nodeExecutable,
    },
    profileDir: profile.dir,
    patchPath: profile.patchPath,
    beforeSha256: profile.sha256,
    beforeBytes: profile.bytes.length,
    casPath,
    archivePath,
    entryText: plan.entryText,
    lockTarget: profile.lockTarget,
  }

  const transaction = async () => {
    // ① 锁内重读：一律以锁内字节为准。
    const locked = await readFile(profile.patchPath)
    const lockedSha = sha256(locked)
    if (lockedSha !== profile.sha256) {
      return {
        code: EXIT.concurrent,
        payload: { ...payload, phase: 'aborted', reason: 'concurrent-modification', expectedSha256: profile.sha256, actualSha256: lockedSha },
      }
    }
    // ② 冻结 4 模块（内容寻址，写后回读校验）。
    const frozen = []
    for (const module of plan.modules) {
      const target = join(plan.releaseDir, module.file)
      const copy = await writeImmutable(target, await readFile(module.sourcePath), module.sha256, `冻结模块 ${module.name}`)
      frozen.push({ name: module.name, file: module.file, sha256: copy.sha256, bytes: module.bytes, path: target })
    }
    const recordPath = join(plan.releaseDir, 'release.json')
    // ③ release 记录：已有且可核验的记录**直接复用**（createdAt 每次都会变，⛔ 不因新时间强求字节一致）。
    let recordReused = false
    if (await exists(recordPath)) {
      const existing = await verifyRelease(plan.releaseDir)
      if (!existing.present || existing.problems.length > 0 || existing.recomputed !== plan.releaseHash) {
        return {
          code: EXIT.precheck,
          payload: { ...payload, phase: 'refused', reason: 'release-drift', drift: existing.problems ?? ['missing-release'] },
        }
      }
      const recordedConfig = existing.record?.config ?? {}
      const desiredConfig = {
        repoRoot: posix(plan.layout.repoRoot),
        selfRoot: posix(plan.layout.selfRoot),
        nodeExecutable: posix(plan.layout.nodeExecutable),
      }
      for (const key of ['repoRoot', 'selfRoot', 'nodeExecutable']) {
        if (recordedConfig[key] !== desiredConfig[key]) {
          return {
            code: EXIT.precheck,
            payload: {
              ...payload, phase: 'refused', reason: 'release-config-mismatch',
              key, recorded: recordedConfig[key] ?? null, desired: desiredConfig[key],
              hint: '同一 release hash 的记录里 config 不同：⛔ 不覆盖既有记录；请先由主审决定改法',
            },
          }
        }
      }
      recordReused = true
    } else {
      const record = {
        kind: 'dsh-self-repair-release',
        schema: 1,
        releaseHash: plan.releaseHash,
        hash12: plan.hash12,
        entryId: plan.entryId,
        createdAt: new Date().toISOString(),
        modules: frozen.map(row => ({ name: row.name, file: row.file, sha256: row.sha256, bytes: row.bytes })),
        config: {
          repoRoot: posix(plan.layout.repoRoot),
          selfRoot: posix(plan.layout.selfRoot),
          nodeExecutable: posix(plan.layout.nodeExecutable),
        },
      }
      const recordBytes = Buffer.from(`${JSON.stringify(record, undefined, 2)}\n`, 'utf8')
      await writeImmutable(recordPath, recordBytes, sha256(recordBytes), 'release 记录')
    }
    // ④ 最终重核：4 个冻结文件 + release 记录必须与计划一致（源漂移/坏冻结在此拒绝）。
    const verified = await verifyRelease(plan.releaseDir)
    if (!verified.present || verified.problems.length > 0 || verified.recomputed !== plan.releaseHash) {
      return {
        code: EXIT.precheck,
        payload: { ...payload, phase: 'refused', reason: 'release-drift', drift: verified.problems ?? ['missing-release'] },
      }
    }
    // ④ 改前字节 → CAS + 私有归档。
    const casCopy = await writeImmutable(casPath, profile.bytes, profile.sha256, 'CAS 备份')
    const archiveCopy = await writeImmutable(archivePath, profile.bytes, profile.sha256, '私有归档')
    // ⑤ manifest 写前持久化（prepared）：带上写前算好的 after SHA/bytes，崩溃后 rollback 仍可匹配。
    const preparedAt = new Date().toISOString()
    await writeManifest(sdk, manifestPath, {
      ...manifestBase, phase: 'prepared', preparedAt, afterSha256: plannedAfterSha, afterBytes: plannedAfterBytes.length, frozen,
    })
    // ⑥ 写前最后复核 + 原子追加（保持全部原字节作为前缀）。
    const lastBytes = await readFile(profile.patchPath)
    const lastSha = sha256(lastBytes)
    if (lastSha !== profile.sha256) {
      await writeManifest(sdk, manifestPath, { ...manifestBase, phase: 'failed', preparedAt, failedAt: new Date().toISOString(), failure: 'concurrent-modification-after-prepare', actualSha256: lastSha, afterSha256: plannedAfterSha, afterBytes: plannedAfterBytes.length, frozen }).catch(() => {})
      return { code: EXIT.concurrent, payload: { ...payload, phase: 'failed', reason: 'concurrent-modification-after-prepare', actualSha256: lastSha } }
    }
    const afterBytes = Buffer.concat([lastBytes, Buffer.from(plan.entryText, 'utf8')])
    const afterSha = sha256(afterBytes)
    // 写前计划值与实际待写值必须一致（否则拒绝，不写）。
    if (afterSha !== plannedAfterSha) {
      await writeManifest(sdk, manifestPath, { ...manifestBase, phase: 'failed', preparedAt, failedAt: new Date().toISOString(), failure: 'planned-after-sha-mismatch', expectedSha256: plannedAfterSha, actualSha256: afterSha, afterBytes: afterBytes.length, frozen }).catch(() => {})
      return { code: EXIT.concurrent, payload: { ...payload, phase: 'failed', reason: 'planned-after-sha-mismatch', expectedSha256: plannedAfterSha, actualSha256: afterSha } }
    }
    const mode = fileMode(await stat(profile.patchPath))
    await sdk.writeFileAtomic(profile.patchPath, afterBytes.toString('utf8'), { mode })
    const readback = await readFile(profile.patchPath)
    const readbackSha = sha256(readback)
    if (readbackSha !== afterSha) {
      await writeManifest(sdk, manifestPath, { ...manifestBase, phase: 'failed', preparedAt, failedAt: new Date().toISOString(), failure: 'postwrite-verify-failed', expectedSha256: afterSha, actualSha256: readbackSha, afterSha256: plannedAfterSha, afterBytes: plannedAfterBytes.length, frozen }).catch(() => {})
      return { code: EXIT.concurrent, payload: { ...payload, phase: 'failed', reason: 'postwrite-verify-failed', expectedSha256: afterSha, actualSha256: readbackSha } }
    }
    // ⑦ manifest 定稿。
    await writeManifest(sdk, manifestPath, {
      ...manifestBase, phase: 'applied', preparedAt, appliedAt: new Date().toISOString(),
      afterSha256: afterSha, afterBytes: afterBytes.length, frozen,
    })
    return {
      code: EXIT.ok,
      payload: {
        ...payload,
        phase: 'applied',
        executed: true,
        applied: true,
        manifestPath: posix(manifestPath),
        casPath: posix(casCopy.path),
        archivePath: posix(archiveCopy.path),
        beforeSha256: profile.sha256,
        afterSha256: afterSha,
        beforeBytes: profile.bytes.length,
        appendedBytes: Buffer.byteLength(plan.entryText),
        frozen: frozen.map(row => ({ name: row.name, sha256: row.sha256, bytes: row.bytes })),
        writeback: { atomic: true, lock: sdk.source, readbackSha256: readbackSha },
      },
    }
  }

  const outcome = await sdk.withFileLock(profile.lockTarget, transaction, { waitMs: LOCK_WAIT_MS })
  return say(outcome.payload, outcome.code)
}

async function commandRollback(flags) {
  const profileDir = resolveProfileArg(flags, true)
  const profile = await describeProfile(profileDir)
  let manifestPath = typeof flags.manifest === 'string' ? resolve(flags.manifest) : null
  if (manifestPath === null) {
    if (!(await exists(profile.manifestDir))) return refuse('no-manifest', { manifestDir: profile.manifestDir }, EXIT.rollbackRefused)
    const names = (await readdir(profile.manifestDir)).filter(name => name.startsWith('controller-') && name.endsWith('.json')).sort()
    if (names.length === 0) return refuse('no-manifest', { manifestDir: profile.manifestDir }, EXIT.rollbackRefused)
    manifestPath = join(profile.manifestDir, names.at(-1))
  }
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  const rollbackArchive = join(profile.archiveDir, `${stamp()}-${manifest.entryId}-rolledback`, 'cordis.patch.yml')
  if (flags.execute !== true) {
    return say({
      ok: true,
      command: 'rollback',
      phase: 'planned',
      executed: false,
      entryId: manifest.entryId,
      beforeSha256: manifest.beforeSha256,
      currentSha256: profile.sha256,
      matchesAppliedState: profile.sha256 === manifest.afterSha256,
      willArchiveCurrentTo: posix(rollbackArchive),
      executeHint: '默认不写；加 --execute 才写回',
    })
  }
  const sdk = await loadAtomicSdk(profile.dir, flags)
  const transaction = async () => {
    const current = await readFile(profile.patchPath)
    const currentSha = sha256(current)
    // 崩溃在「prepared 已写、patch 未写」：当前字节仍是 before ⇒ 没有可撤销的写入，只做记账，不写文件。
    if (manifest.phase === 'prepared' && currentSha === manifest.beforeSha256) {
      const archivedNothing = null
      await writeManifest(sdk, manifestPath, {
        ...manifest, phase: 'not-applied', notAppliedAt: new Date().toISOString(),
        archivedCurrentTo: archivedNothing,
      })
      return {
        code: EXIT.ok,
        payload: {
          ok: true, command: 'rollback', phase: 'not-applied', rolledBack: false, executed: false,
          entryId: manifest.entryId, currentSha256: currentSha,
          note: 'prepared 存在但 patch 仍等于改前字节 ⇒ 从未写入，无需回滚；⛔ 不写文件、⛔ 不宣称运行时恢复',
        },
      }
    }
    if (currentSha !== manifest.afterSha256) {
      return {
        code: EXIT.rollbackRefused,
        payload: {
          ok: false, reason: 'later-writes-present', phase: 'refused', rolledBack: false,
          currentSha256: currentSha, expectedAfterSha256: manifest.afterSha256,
          hint: '只在「当前字节 == 我写完那份」时回滚；不剥离他人改动',
        },
      }
    }
    const casBytes = await readFile(manifest.casPath)
    if (sha256(casBytes) !== manifest.beforeSha256) {
      return { code: EXIT.precheck, payload: { ok: false, reason: 'cas-verify-failed', rolledBack: false } }
    }
    const archived = await writeImmutable(rollbackArchive, current, currentSha, '回滚前归档')
    const casRecheck = await readFile(manifest.casPath)
    if (sha256(casRecheck) !== manifest.beforeSha256) {
      return { code: EXIT.precheck, payload: { ok: false, reason: 'cas-recheck-failed', rolledBack: false } }
    }
    await writeManifest(sdk, manifestPath, { ...manifest, phase: 'rolling-back', rollingBackAt: new Date().toISOString(), archivedCurrentTo: archived.path })
    const mode = fileMode(await stat(profile.patchPath))
    await sdk.writeFileAtomic(profile.patchPath, casRecheck.toString('utf8'), { mode })
    const restored = await readFile(profile.patchPath)
    const restoredSha = sha256(restored)
    if (restoredSha !== manifest.beforeSha256) {
      await writeManifest(sdk, manifestPath, { ...manifest, phase: 'rollback-failed', failedAt: new Date().toISOString(), expectedSha256: manifest.beforeSha256, actualSha256: restoredSha }).catch(() => {})
      return { code: EXIT.fail, payload: { ok: false, reason: 'restore-verify-failed', rolledBack: false, actualSha256: restoredSha } }
    }
    await writeManifest(sdk, manifestPath, {
      ...manifest, phase: 'rolled-back', rolledBackAt: new Date().toISOString(),
      archivedCurrentTo: archived.path, restoredSha256: restoredSha,
    })
    return {
      code: EXIT.ok,
      payload: {
        ok: true, command: 'rollback', phase: 'rolled-back', rolledBack: true, executed: true,
        entryId: manifest.entryId, restoredSha256: restoredSha, restoredBytes: restored.length,
        archivedCurrentTo: posix(archived.path), writeback: { atomic: true, casRechecked: true },
        scope: '只清理本安装器写入的那一条 controller 入口；这是配置回滚，⛔ 不宣称运行时行为已恢复',
      },
    }
  }
  const outcome = await sdk.withFileLock(profile.lockTarget, transaction, { waitMs: LOCK_WAIT_MS })
  return say(outcome.payload, outcome.code)
}

/** 抽补丁里的行 id 集合（⛔ 不读 config、不读任何值），用于 diff 对照。 */
function extractRowIds(text) {
  const ids = new Set()
  for (const line of text.split('\n')) {
    const match = /^\s*-?\s*id:\s*['"]?([A-Za-z0-9_.:@/-]+)['"]?\s*$/.exec(line)
    if (match !== null) ids.add(match[1])
  }
  return ids
}

/** 给每一行标注所属 entry id（最近的前置 `- id:`；无则 null）。 */
function ownerMap(lines) {
  const owners = new Array(lines.length).fill(null)
  let current = null
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^\s*-?\s*id:\s*['"]?([A-Za-z0-9_.:@/-]+)['"]?\s*$/.exec(lines[index])
    if (match !== null) current = match[1]
    owners[index] = current
  }
  return owners
}

/** 单行摘要：⛔ 只出缩进 / 类型 / key 名 / 字节数 / 行 sha 前 12 位，⛔ 不出任何值。 */
function lineMeta(line, lineNo, owner) {
  const keyMatch = /^(\s*)([A-Za-z0-9_.-]+):/.exec(line)
  const isItem = /^\s*-\s/.test(line)
  return {
    lineNo,
    owner,
    indent: line.length - line.trimStart().length,
    kind: isItem ? 'list-item' : keyMatch !== null ? 'key' : line.trim() === '' ? 'blank' : 'other',
    key: keyMatch === null ? null : keyMatch[2],
    bytes: Buffer.byteLength(line, 'utf8'),
    sha12: sha256(Buffer.from(line, 'utf8')).slice(0, 12),
  }
}

/** 行级差异：公共前缀/后缀 → 中间段（不再做 LCS，差异段整体列出）。 */
function lineRegions(left, right) {
  let prefix = 0
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix += 1
  let suffix = 0
  while (suffix < left.length - prefix && suffix < right.length - prefix
    && left[left.length - 1 - suffix] === right[right.length - 1 - suffix]) suffix += 1
  return { prefix, suffix, leftMid: [prefix, left.length - suffix], rightMid: [prefix, right.length - suffix] }
}

/** 只读定位：当前 profile 补丁 vs 一份 CAS 快照，只出增删 entry id 与相关行的 key/长度/hash。 */
async function commandDiff(flags) {
  const profileDir = resolveProfileArg(flags, true)
  const profile = await describeProfile(profileDir)
  const against = typeof flags['against-cas'] === 'string' ? flags['against-cas'] : (typeof flags.against === 'string' ? flags.against : null)
  if (against === null) return refuse('against-required', { hint: '传 --against-cas <sha256 | path>' }, EXIT.usage)
  const casPath = /^[0-9a-f]{64}$/.test(against)
    ? join(profile.casDir, `sha256-${against}`, 'cordis.patch.yml')
    : resolve(against)
  if (!(await exists(casPath))) return refuse('cas-not-found', { casPath: posix(casPath) }, EXIT.precheck)
  const casBytes = await readFile(casPath)
  const casText = casBytes.toString('utf8')
  const currentText = profile.text
  const casLines = casText.split('\n')
  const currentLines = currentText.split('\n')
  const casOwners = ownerMap(casLines)
  const currentOwners = ownerMap(currentLines)
  const regions = lineRegions(casLines, currentLines)

  const removed = []
  for (let index = regions.leftMid[0]; index < regions.leftMid[1]; index += 1) {
    removed.push(lineMeta(casLines[index], index + 1, casOwners[index]))
  }
  const added = []
  for (let index = regions.rightMid[0]; index < regions.rightMid[1]; index += 1) {
    added.push(lineMeta(currentLines[index], index + 1, currentOwners[index]))
  }
  const casIds = new Set(extractRowIds(casText))
  const currentIds = new Set(extractRowIds(currentText))
  const touched = [...new Set([...removed.map(row => row.owner), ...added.map(row => row.owner)].filter(owner => owner !== null))]
  const countByOwner = (rows) => {
    const counts = {}
    for (const row of rows) {
      const key = row.owner ?? '(before-any-entry)'
      counts[key] = (counts[key] ?? 0) + 1
    }
    return counts
  }
  const summary = flags.summary === true
  const cap = summary ? 5 : 20
  return say({
    ok: true,
    command: 'diff',
    readOnly: true,
    mode: summary ? 'summary' : 'detailed',
    profile: { dir: profile.dir, patchPath: profile.patchPath },
    current: { sha256: profile.sha256, bytes: profile.bytes.length, lines: currentLines.length },
    against: { path: posix(casPath), sha256: sha256(casBytes), bytes: casBytes.length, lines: casLines.length },
    deltaBytes: profile.bytes.length - casBytes.length,
    commonPrefixLines: regions.prefix,
    commonSuffixLines: regions.suffix,
    changedRegion: {
      snapshot: { fromLine: regions.leftMid[0] + 1, toLine: regions.leftMid[1] },
      current: { fromLine: regions.rightMid[0] + 1, toLine: regions.rightMid[1] },
    },
    removedCount: removed.length,
    addedCount: added.length,
    removedBytes: removed.reduce((sum, row) => sum + row.bytes, 0),
    addedBytes: added.reduce((sum, row) => sum + row.bytes, 0),
    removedByOwner: countByOwner(removed),
    addedByOwner: countByOwner(added),
    removedLines: removed.slice(0, cap),
    addedLines: added.slice(0, cap),
    listsTruncated: removed.length > cap || added.length > cap,
    touchedEntryIds: touched,
    idDiff: {
      onlyInCurrent: [...currentIds].filter(id => !casIds.has(id)).sort(),
      onlyInSnapshot: [...casIds].filter(id => !currentIds.has(id)).sort(),
      currentCount: currentIds.size,
      snapshotCount: casIds.size,
    },
    redaction: '只用行哈希与 key 名摘要；⛔ 不输出任何 config 值、路径值或凭据。',
  })
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2))
  if (command === 'help' || flags.help === true) {
    process.stdout.write('用法:\n  node install.mjs inspect  [--profile <dir>] [--self-root <dir>] [--repo-root <dir>] [--source <dir>]\n  node install.mjs prepare  [同上]\n  node install.mjs apply    [同上] [--execute] [--expect-before-sha <sha>]\n  node install.mjs rollback [--profile <dir>] [--manifest <f>] [--execute]\n')
    return EXIT.ok
  }
  if (command === 'inspect') return commandInspect(flags)
  if (command === 'diff') return commandDiff(flags)
  if (command === 'prepare') return commandPrepare(flags)
  if (command === 'apply') return commandApply(flags)
  if (command === 'rollback') return commandRollback(flags)
  return refuse('unknown-command', { command }, EXIT.usage)
}

main().then((code) => {
  process.exitCode = typeof code === 'number' ? code : EXIT.ok
}).catch((error) => {
  process.exitCode = typeof error?.code === 'number' ? error.code : EXIT.fail
  process.stdout.write(`${JSON.stringify({ ok: false, reason: error?.reason ?? 'error', error: messageOf(error), missing: error?.missing }, undefined, 2)}\n`)
})
