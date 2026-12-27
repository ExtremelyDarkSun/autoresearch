// GENERATED-BY: session-<redacted> 的修复实现子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。为 framework-repair 提供**可 import** 的 prepare()/apply()：
//   冻结 release（池字节 + core.mjs + index.mjs，按内容 sha256 定目录）+ 复用 install/dsh-plan-author/install.mjs 的
//   appendEntry（改前实际字节归档 + CAS + 写后记录），不新造安装事务、不改 Loader、不重启宿主。
//   prepare 只读（不写 profile、不落 release），供主会话先核对；apply 才落 release 并写 profile（由主会话执行）。
// PURPOSE: 安装/升级 framework-repair 的公开入口；本条本批不自动部署。
// ORIGIN: install/dsh-plan-author/install.mjs 的 appendEntry/digest/quote；install/dsh-tool-catalog/install-lib.mjs 的冻结口径。
// ⛔ 不改其它插件项、不改模型路由、不动专题、不连远端；profile 写入只由调用方显式 apply 触发。
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { appendEntry, digest } from '../dsh-plan-author/install.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
export const MODULES = Object.freeze(['core.mjs', 'index.mjs'])
export const POOL_SOURCE = 'install/dsh-goal-observer/continuable.mjs'

/** YAML 单引号标量（与既有安装记录同口径：反斜杠换正斜杠、单引号翻倍）。 */
export const quote = value => "'" + String(value).replaceAll('\\', '/').replaceAll("'", "''") + "'"

/**
 * 只读规划：算 release 哈希、目标目录、patch 片段；⛔ 不写任何文件。
 * @param {{pluginDir?: string, rootDir?: string, profileDir: string, projectRoot?: string, repairSandboxMode?: string}} spec - 规划输入。
 * @returns {Promise<object>} 规划结果。
 */
export async function prepare(spec = {}) {
  const pluginDir = spec.pluginDir ?? here
  const rootDir = spec.rootDir ?? root
  if (typeof spec.profileDir !== 'string' || !path.isAbsolute(spec.profileDir)) throw new Error('prepare 需要绝对路径 profileDir。')
  const poolBytes = await fs.readFile(path.join(rootDir, POOL_SOURCE))
  const moduleBytes = await Promise.all(MODULES.map(name => fs.readFile(path.join(pluginDir, name))))
  const releaseHash = digest(Buffer.concat([poolBytes, ...moduleBytes]))
  const release = path.join(pluginDir, 'releases', releaseHash)
  const entry = path.join(release, 'index.mjs')
  const id = `framework-repair-${releaseHash.slice(0, 12)}`
  const projectRoot = spec.projectRoot ?? rootDir
  const repairSandboxMode = spec.repairSandboxMode === 'danger-full-access' ? 'danger-full-access' : 'workspace-write'
  const configLines = [
    `projectRoot: ${quote(projectRoot)}`,
    `repairSandboxMode: ${quote(repairSandboxMode)}`,
  ]
  // ⚠️ 复用的 appendEntry 自己会写 `profileDir` 与 `enabled: true`（见 dsh-plan-author/install.mjs:308）。
  // configLines 只给**它没写**的两项，否则实际 YAML 会重复同键；预览片段把注入的两行一起写全，
  // 保证「预览 == appendEntry 实际写出的片段」。
  const patchSnippet = [
    '# 由 install/dsh-framework-repair/install.mjs apply() 写入（本条为预览；与 appendEntry 实际片段一致）',
    '- insert:',
    `    - id: ${id}`,
    `      name: ${quote(entry)}`,
    '      config:',
    `        profileDir: ${quote(spec.profileDir)}`,
    '        enabled: true',
    ...configLines.map(line => `        ${line}`),
  ].join('\n')
  return {
    id, release, entry, releaseHash,
    poolSha256: digest(poolBytes),
    modules: Object.fromEntries([['continuable.mjs', digest(poolBytes)], ...MODULES.map((name, index) => [name, digest(moduleBytes[index])])]),
    files: [['continuable.mjs', poolBytes], ...MODULES.map((name, index) => [name, moduleBytes[index]])],
    configLines,
    patchSnippet,
    note: '只读规划：prepare 不写 profile、不落 release；apply() 才落 release 并写 profile（由主会话执行）。',
  }
}

/**
 * 落 release + 写 profile（复用 appendEntry 的归档/CAS/记录）。⛔ 不重启宿主、不动其它项。
 * @param {{profileDir?: string, patchPath?: string, pluginDir?: string, rootDir?: string, projectRoot?: string, repairSandboxMode?: string, apply?: boolean, now?: () => Date, onBeforeWrite?: () => Promise<void>}} spec - 安装输入。
 * @returns {Promise<object>} 安装结果。
 */
export async function apply(spec = {}) {
  const profileDir = spec.profileDir ?? process.env.DSH_PROFILE_DIR
  if (typeof profileDir !== 'string' || !path.isAbsolute(profileDir)) throw new Error('apply 需要绝对路径 profileDir（或 DSH_PROFILE_DIR）。')
  const patchPath = spec.patchPath ?? path.join(profileDir, 'cordis.patch.yml')
  const now = spec.now ?? (() => new Date())
  const planned = await prepare({ ...spec, profileDir })
  const summary = { ...planned, patchPath, profileDir, apply: spec.apply === true }
  if (spec.apply !== true) return { preview: true, ...summary }
  // ① 冻结 release：目录按内容哈希，已存在且字节一致 ⇒ 复用；字节不同 ⇒ 拒绝（同名不同内容不是同一次安装）。
  await fs.mkdir(planned.release, { recursive: true })
  for (const [name, bytes] of planned.files) {
    const dest = path.join(planned.release, name)
    try {
      await fs.writeFile(dest, bytes, { flag: 'wx' })
    } catch (error) {
      if (error.code !== 'EEXIST' || digest(await fs.readFile(dest)) !== digest(bytes)) throw error
    }
    if (digest(await fs.readFile(dest)) !== digest(bytes)) throw new Error(`release 文件字节不一致：${dest}`)
  }
  // ② 复用既有安装事务写 profile（改前字节归档 + CAS + 安装记录）。
  const outDir = spec.outDir ?? path.join(root, 'temp/framework_repair_verification')
  await fs.mkdir(outDir, { recursive: true })
  const written = await appendEntry({
    patchPath, outDir, id: planned.id, entry: planned.entry,
    note: 'framework-repair 修复委派闭环（framework_repair 工具 + frameworkRepair 服务）',
    configLines: planned.configLines,
    profile: await fs.realpath(profileDir),
    apply: true, now, onBeforeWrite: spec.onBeforeWrite,
  })
  // ③ 写后核：该入口在配置里恰好一条（多份会让同一工具注册两次）。
  const text = await fs.readFile(patchPath, 'utf8')
  const count = [...text.matchAll(new RegExp(`^\\s+- id: ${planned.id}\\s*$`, 'gm'))].length
  if (count !== 1) throw new Error(`安装后 ${planned.id} 出现 ${count} 次（要求恰好 1 次）：拒绝当作成功。`)
  return { applied: true, ...summary, recordPath: written.recordPath, afterHash: written.afterHash, entryCount: count }
}

/**
 * 命令行：默认只打印 prepare 预览；`--apply` 才写（需 DSH_PROFILE_DIR 指向目标 profile）。
 * @returns {Promise<void>}
 */
async function main() {
  const args = new Set(process.argv.slice(2))
  const profileDir = process.env.DSH_PROFILE_DIR
  if (!profileDir || !path.isAbsolute(profileDir)) throw new Error('必须在目标 DSH 会话环境运行（DSH_PROFILE_DIR 必须是绝对路径）。')
  const result = await apply({ profileDir, apply: args.has('--apply') })
  console.log(JSON.stringify({ ...result, files: undefined }, null, 2))
}

const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) await main()
