// GENERATED-BY: session-<redacted> 的修复实现子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。安装接口回归：prepare 只读、release 按内容哈希冻结、apply 复用既有 appendEntry
//   （归档 + CAS + 记录）写 profile、重复安装被拒、写后入口唯一。全部在 temp 副本里做，不碰真实 profile。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { apply, prepare, MODULES, POOL_SOURCE } from './install.mjs'

const root = process.cwd()
const verifyDir = path.join(root, 'temp/framework_repair_verify')

async function makeWorkspace() {
  const dir = path.join(verifyDir, `install-${randomUUID()}`)
  const pluginDir = path.join(dir, 'plugin')
  const profileDir = path.join(dir, 'profile')
  await fs.mkdir(pluginDir, { recursive: true })
  await fs.mkdir(profileDir, { recursive: true })
  for (const name of MODULES) await fs.copyFile(path.join(root, 'install/dsh-framework-repair', name), path.join(pluginDir, name))
  await fs.writeFile(path.join(profileDir, 'cordis.patch.yml'), '# fixture profile\n- id: demo\n  name: "@deepseek-ai/dsh-demo"\n', 'utf8')
  return { dir, pluginDir, profileDir, patchPath: path.join(profileDir, 'cordis.patch.yml') }
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

/**
 * 极简 YAML 读取（不装依赖）：取某个入口 `config:` 块下的顶层键名。
 * ⛔ 只用于本测试核「同键不重复 + 预览等于实际」，不是通用 YAML 解析器。
 * @param {string} text - patch 全文。
 * @param {string} id - 入口 id。
 * @returns {string[]|null} 键名列表（找不到入口返回 null）。
 */
function entryConfigKeys(text, id) {
  const lines = String(text).split(/\r?\n/)
  const start = lines.findIndex(line => line.trim() === `- id: ${id}`)
  if (start < 0) return null
  const keys = []
  let inConfig = false
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*- id: /.test(line)) break
    if (/^\s*config:\s*$/.test(line)) { inConfig = true; continue }
    if (!inConfig) continue
    const match = /^ {8}([A-Za-z0-9_-]+):/.exec(line)
    if (match !== null) { keys.push(match[1]); continue }
    if (line.trim() === '') continue
    if (!/^\s{8,}/.test(line)) break
  }
  return keys
}
/** 预览片段里 config 块的键名（与 entryConfigKeys 同口径）。 */
function snippetConfigKeys(snippet) {
  const lines = String(snippet).split(/\r?\n/)
  const start = lines.findIndex(line => /^\s*- id: /.test(line))
  if (start < 0) return []
  const keys = []
  let inConfig = false
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\s*- id: /.test(line)) break
    if (/^\s*config:\s*$/.test(line)) { inConfig = true; continue }
    if (!inConfig) continue
    const match = /^ {8}([A-Za-z0-9_-]+):/.exec(line)
    if (match !== null) keys.push(match[1])
  }
  return keys
}

test('apply 写出的 config 同键只出现一次，且与预览片段完全一致（不重复 appendEntry 注入的 profileDir/enabled）', async () => {
  const ws = await makeWorkspace()
  const planned = await prepare({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir })
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, apply: true })
  const text = await fs.readFile(ws.patchPath, 'utf8')
  const keys = entryConfigKeys(text, result.id)
  assert.ok(keys !== null, '新入口必须能在写出的 YAML 里定位到')
  assert.deepEqual([...keys].sort(), [...new Set(keys)].sort(), `config 同键重复：${keys.join(',')}`)
  assert.deepEqual([...new Set(keys)].sort(), ['enabled', 'profileDir', 'projectRoot', 'repairSandboxMode'])
  // 预览片段与 appendEntry 实际写出的键集合必须一致（预览 ≠ 实际 是本次阻断）。
  assert.deepEqual([...new Set(snippetConfigKeys(planned.patchSnippet))].sort(), [...new Set(keys)].sort())
  // 值也要对：profileDir 是本 profile、enabled: true、projectRoot 是仓库根。
  assert.match(text, /^ {8}profileDir: '.*profile'$/m)
  assert.match(text, /^ {8}enabled: true$/m)
  assert.ok(keys.length === 4, `应恰好 4 个键（实际 ${keys.length}：${keys.join(',')}）`)
})

test('prepare 只读：算 release 哈希与 patch 片段，不写 profile、不落 release', async () => {
  const ws = await makeWorkspace()
  const before = await fs.readFile(ws.patchPath)
  const planned = await prepare({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir })
  assert.match(planned.id, /^framework-repair-[a-f0-9]{12}$/)
  assert.match(planned.entry, /releases[\\/][a-f0-9]{64}[\\/]index\.mjs$/)
  assert.equal(planned.modules['core.mjs'], digest(await fs.readFile(path.join(root, 'install/dsh-framework-repair/core.mjs'))))
  assert.equal(planned.poolSha256, digest(await fs.readFile(path.join(root, POOL_SOURCE))))
  assert.match(planned.patchSnippet, /repairSandboxMode: 'workspace-write'/,'默认写模式是 workspace-write，要 danger-full-access 必须显式配置')
  assert.deepEqual(await fs.readFile(ws.patchPath), before, 'prepare 不许改 profile')
  await assert.rejects(fs.readdir(path.join(ws.pluginDir, 'releases')), /ENOENT/)
})

test('apply：冻结 release + 复用 appendEntry 写 profile（归档/CAS/记录），入口唯一', async () => {
  const ws = await makeWorkspace()
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, apply: true })
  assert.equal(result.applied, true)
  assert.equal(result.entryCount, 1)
  const text = await fs.readFile(ws.patchPath, 'utf8')
  assert.equal([...text.matchAll(new RegExp(`- id: ${result.id}`, 'g'))].length, 1)
  // release 字节与源码一致（冻结口径）
  for (const name of MODULES) {
    assert.equal(digest(await fs.readFile(path.join(result.release, name))), digest(await fs.readFile(path.join(root, 'install/dsh-framework-repair', name))))
  }
  assert.equal(digest(await fs.readFile(path.join(result.release, 'continuable.mjs'))), result.poolSha256)
  // 既有安装事务的改前归档与记录
  await fs.access(result.recordPath)
  const backups = await fs.readdir(path.join(ws.profileDir, '.plugin-manager'))
  assert.ok(backups.some(name => name.startsWith('manual-backup-')), '必须留下改前 profile 实际字节')
})

test('apply 预览不写 profile；重复安装被既有事务拒绝（不静默装第二份）', async () => {
  const ws = await makeWorkspace()
  const before = await fs.readFile(ws.patchPath)
  await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, apply: false })
  assert.deepEqual(await fs.readFile(ws.patchPath), before)
  await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, apply: true })
  await assert.rejects(
    apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, apply: true }),
    /已存在/,
  )
})

test('apply 的 repairSandboxMode 只会是 workspace-write 或显式 danger-full-access（不会悄悄给 full access）', async () => {
  const ws = await makeWorkspace()
  const planned = await prepare({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, repairSandboxMode: 'full' })
  assert.match(planned.patchSnippet, /repairSandboxMode: 'workspace-write'/, '非法值回落 workspace-write')
  const explicit = await prepare({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, repairSandboxMode: 'danger-full-access' })
  assert.match(explicit.patchSnippet, /repairSandboxMode: 'danger-full-access'/)
})
