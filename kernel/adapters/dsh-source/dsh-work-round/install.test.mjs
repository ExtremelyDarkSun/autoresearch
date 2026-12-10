// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。安装接口回归：prepare 只读、release 按内容哈希冻结、apply 复用既有 appendEntry
//   （归档 + CAS + 记录）写 profile、写后入口唯一、config 同键不重复、重复安装被拒。
// PURPOSE: 证明安装器只生成/测试 prepare+apply 公开入口，不碰真实 profile（全部在 temp 副本里）。
// ORIGIN: install/dsh-framework-repair/install.test.mjs 的同口径回归。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { apply, prepare, findRepoRoot, MODULES } from './install.mjs'

/** 插件目录（按本文件位置算，⛔ 不用 cwd：迁移后插件不在 `install/` 下）。 */
const pluginDir = path.dirname(fileURLToPath(import.meta.url))
/** 仓库根（向上找 `.git` / `research.py`）。 */
const root = findRepoRoot(pluginDir)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

async function makeWorkspace() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-install-'))
  const pluginCopy = path.join(dir, 'plugin')
  const profileDir = path.join(dir, 'profile')
  await fs.mkdir(pluginCopy, { recursive: true })
  await fs.mkdir(profileDir, { recursive: true })
  for (const name of MODULES) await fs.copyFile(path.join(pluginDir, name), path.join(pluginCopy, name))
  const patchPath = path.join(profileDir, 'cordis.patch.yml')
  await fs.writeFile(patchPath, [
    '# fixture profile',
    '- id: demo',
    '  name: "@deepseek-ai/dsh-demo"',
    ...presetStandardFixture({ withGroup: true }),
  ].join('\n') + '\n', 'utf8')
  // 真实 patch 算法核验落点需要 profile 的 cordis.yml（含 preset 与 isolate compaction 组）。
  await fs.writeFile(path.join(profileDir, 'cordis.yml'), compactionProfileFixture(), 'utf8')
  return { dir, pluginDir: pluginCopy, profileDir, patchPath }
}

/** 夹具：preset-standard 下有一个 isolate:{compaction:true} 的 compaction 组（真实 config 对象 + plugins 列表形状）。 */
function compactionGroupFixture(indent, { withBasic = true } = {}) {
  const p = ' '.repeat(indent)
  return [
    `${p}- id: compaction`,
    `${p}  name: cordis:group`,
    `${p}  group: true`,
    `${p}  isolate:`,
    `${p}    compaction: true`,
    `${p}  config:`,
    ...(withBasic ? [`${p}    - id: compaction-basic`, `${p}      name: '@deepseek-ai/dsh-compaction-basic'`] : []),
  ]
}

/** 夹具：真实 preset 入口形状（name=@deepseek-ai/dsh-agent-preset，config={id,order,plugins:[...]}）。 */
function presetStandardFixture({ withGroup = true } = {}) {
  return [
    '- id: preset-standard',
    "  name: '@deepseek-ai/dsh-agent-preset'",
    '  config:',
    '    id: standard',
    '    order: 0',
    '    plugins:',
    ...(withGroup ? compactionGroupFixture(6) : []),
  ]
}

function compactionProfileFixture() {
  return [
    '- id: demo-js',
    "  disabled: !!js '!ctx.get(''profileContext'')'",
    ...presetStandardFixture({ withGroup: true }),
  ].join('\n') + '\n'
}

/** 取入口 config 块下的顶层键（缩进相对该入口行；组内/顶层都适用）。 */
function configKeys(text, id) {
  const lines = String(text).split(/\r?\n/)
  const start = lines.findIndex(line => new RegExp(`^\\s*- id: ${id}\\s*$`).test(line))
  if (start < 0) return null
  const entryIndent = /^\s*/.exec(lines[start])[0].length
  const configIndent = entryIndent + 2
  const keys = []
  let inConfig = false
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    const indent = /^\s*/.exec(line)[0].length
    if (line.trim() === '') continue
    if (indent <= entryIndent && /^\s*- /.test(line)) break
    if (!inConfig && new RegExp(`^\\s{${configIndent}}config:\\s*$`).test(line)) { inConfig = true; continue }
    if (!inConfig) continue
    if (indent <= configIndent) break
    const match = new RegExp(`^\\s{${configIndent + 2}}([A-Za-z0-9_-]+):`).exec(line)
    if (match !== null) keys.push(match[1])
  }
  return keys
}

test('prepare 只读：不写 profile、不落 release，并给出 release 哈希与 config 片段', async () => {
  const ws = await makeWorkspace()
  const before = await fs.readFile(ws.patchPath)
  const planned = await prepare({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, incrementalModule: 'C:/x/inc.mjs' })
  assert.equal(digest(await fs.readFile(ws.patchPath)), digest(before), 'prepare 不能改 profile')
  await assert.rejects(fs.access(planned.release), 'prepare 不能落 release')
  assert.match(planned.id, /^work-round-[a-f0-9]{12}$/)
  assert.equal(planned.releaseHash.length, 64)
  assert.deepEqual(Object.keys(planned.modules).sort(), [...MODULES].sort())
  assert.ok(planned.configLines.some(line => line.startsWith('projectRoot:')))
  assert.ok(planned.configLines.some(line => line.startsWith('incrementalModule:')))
  assert.ok(planned.patchSnippet.includes(`- id: ${planned.id}`))
})

test('apply：落 release + 写唯一入口（config 同键不重复），字节核验可复算', async () => {
  const ws = await makeWorkspace()
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true })
  assert.equal(result.applied, true)
  assert.equal(result.entryCount, 1)
  const text = await fs.readFile(ws.patchPath, 'utf8')
  const keys = configKeys(text, result.id)
  assert.ok(keys !== null)
  assert.deepEqual([...keys].sort(), [...new Set(keys)].sort(), `config 同键重复：${keys.join(',')}`)
  assert.deepEqual([...new Set(keys)].sort(), ['enabled', 'profileDir', 'projectRoot'])
  for (const name of MODULES) {
    const bytes = await fs.readFile(path.join(result.release, name))
    assert.equal(digest(bytes), result.modules[name])
  }
  const record = JSON.parse(await fs.readFile(result.recordPath, 'utf8'))
  assert.equal(record.plugin, result.id)
  assert.equal(record.afterHash, result.afterHash)
})

test('全新安装（0 旧入口）：root 全局单实例，不放进任何 preset 组', async () => {
  const ws = await makeWorkspace()
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true })
  assert.equal(result.applied, true)
  assert.equal(result.upgraded, false)
  assert.equal(result.placement?.ok, true)
  assert.equal(result.placement?.scope, 'root-global')
  const text = await fs.readFile(ws.patchPath, 'utf8')
  const lines = text.split('\n')
  const insertAt = lines.findIndex(line => line === '- insert:')
  assert.ok(insertAt >= 0, '必须有 root - insert: 块')
  assert.equal(lines[insertAt + 1], `    - id: ${result.id}`, '新入口必须是 root 子项')
  assert.equal(text.includes(`      - id: ${result.id}`), false, '⛔ 不能出现在 preset 组内缩进')
})

test('全新安装不依赖 compaction 组：没有组也能在 root 成功', async () => {
  const ws = await makeWorkspace()
  const noGroup = '# fixture profile\n- id: demo\n  name: "@deepseek-ai/dsh-demo"\n'
  await fs.writeFile(ws.patchPath, noGroup, 'utf8')
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true })
  assert.equal(result.placement?.scope, 'root-global')
  const text = await fs.readFile(ws.patchPath, 'utf8')
  assert.ok(text.includes(`- insert:\n    - id: ${result.id}`))
})

test('重复安装同一入口被拒（不允许同 id 出现两次）', async () => {
  const ws = await makeWorkspace()
  const first = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true })
  await assert.rejects(
    apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true }),
    /已有 work-round 入口|已存在/,
  )
  const text = await fs.readFile(ws.patchPath, 'utf8')
  assert.equal([...text.matchAll(new RegExp(`^\\s+- id: ${first.id}\\s*$`, 'gm'))].length, 1)
})

test('removeEntryBlock 逐字：CRLF 与三空行原样保留，只删本入口 span', async () => {
  const { removeEntryBlock } = await import('./install.mjs')
  const text = '# top\r\n\r\n\r\n- id: demo\r\n  name: "@x"\r\n- insert:\r\n    - id: work-round-aaaaaaaaaaaa\r\n      name: \'C:/old\'\r\n      config:\r\n        enabled: true\r\n'
  const out = removeEntryBlock(text, 'work-round-aaaaaaaaaaaa')
  assert.equal(out, '# top\r\n\r\n\r\n- id: demo\r\n  name: "@x"\r\n', 'CRLF/三空行必须逐字保留')
})

test('removeEntryBlock 不误删同 insert 的兄弟 entry（保留 insert header）', async () => {
  const { removeEntryBlock } = await import('./install.mjs')
  const text = '- insert:\n    - id: work-round-aaaaaaaaaaaa\n      name: old\n    - id: work-round-bbbbbbbbbbbb\n      name: keep\n'
  const out = removeEntryBlock(text, 'work-round-aaaaaaaaaaaa')
  assert.equal(out, '- insert:\n    - id: work-round-bbbbbbbbbbbb\n      name: keep\n')
  // 反过来删最后一个兄弟也要保留 header 与另一个 entry
  const out2 = removeEntryBlock(text, 'work-round-bbbbbbbbbbbb')
  assert.equal(out2, '- insert:\n    - id: work-round-aaaaaaaaaaaa\n      name: old\n')
})

test('preview（不带 apply）不改任何字节', async () => {
  const ws = await makeWorkspace()
  const before = await fs.readFile(ws.patchPath)
  const result = await apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath })
  assert.equal(result.preview, true)
  assert.equal(digest(await fs.readFile(ws.patchPath)), digest(before))
})

test('显式 upgrade：旧 root 入口归档 + CAS，新入口仍在 root', async () => {
  const ws = await makeWorkspace()
  const oldId = 'work-round-aaaaaaaaaaaa'
  const oldText = [
    '# fixture profile',
    '- id: demo',
    '  name: "@deepseek-ai/dsh-demo"',
    "  disabled: !!js '!ctx.get(''profileContext'')'",
    ...presetStandardFixture({ withGroup: true }),
    '- insert:',
    `    - id: ${oldId}`,
    "      name: 'C:/old/index.mjs'",
    '      config:',
    '        enabled: true',
  ].join('\n') + '\n'
  await fs.writeFile(ws.patchPath, oldText, 'utf8')
  // 不显式 upgrade ⇒ 必须拒绝追加（避免同一工具注册两次）
  await assert.rejects(
    apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true }),
    /已有别的 work-round 入口/,
  )
  const result = await apply({
    pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath,
    outDir: path.join(ws.dir, 'records'), apply: true, upgrade: true,
  })
  assert.equal(result.upgraded, true)
  assert.equal(result.upgradeFrom, oldId)
  const text = await fs.readFile(ws.patchPath, 'utf8')
  assert.equal(text.includes(oldId), false, '旧入口必须被替换掉')
  assert.equal([...text.matchAll(new RegExp(`^\\s+- id: work-round-`, 'gm'))].length, 1, '只允许一条 work-round 入口')
  assert.match(text, /- id: demo/, '其它入口字节保留')
  assert.match(text, /- id: compaction-basic/, 'basic 兄弟必须保留')
  assert.equal(result.placement?.ok, true)
  assert.equal(result.placement?.scope, 'root-global')
  const lines = text.split('\n')
  const insertAt = lines.findIndex(line => line === '- insert:')
  assert.equal(lines[insertAt + 1], `    - id: ${result.id}`, '新入口必须是 root 子项')
  const archive = await fs.readFile(result.archivePath, 'utf8')
  assert.equal(archive, oldText, '旧字节必须原样归档')
  assert.equal(result.afterHash, digest(await fs.readFile(ws.patchPath)), 'CAS 后哈希可复算')
  // 重复 upgrade（同 id 已是新 id）⇒ 不再算 upgrade，但也不许双入口
  await assert.rejects(
    apply({ pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath, outDir: path.join(ws.dir, 'records'), apply: true, upgrade: true }),
    /已有 work-round 入口|upgrade|已存在|需要恰好一条/,
  )
})

test('迁移：旧入口在 preset 组内 ⇒ 删组内项并在 root 重建唯一入口；!!js 与多 preset 组都不影响', async () => {
  const ws = await makeWorkspace()
  const oldId = 'work-round-aaaaaaaaaaaa'
  const groupWithOld = compactionGroupFixture(6)
  groupWithOld.push('      - id: ' + oldId, "        name: 'C:/old/index.mjs'", '        config:', '          enabled: true')
  const before = [
    '# fixture profile',
    '- id: demo',
    "  disabled: !!js '!ctx.get(''profileContext'')'",
    '- id: preset-standard',
    "  name: '@deepseek-ai/dsh-agent-preset'",
    '  config:',
    '    id: standard',
    '    order: 0',
    '    plugins:',
    ...groupWithOld,
    '- id: preset-minimal',
    "  name: '@deepseek-ai/dsh-agent-preset'",
    '  config:',
    '    id: minimal',
    '    order: 1',
    '    plugins:',
    ...compactionGroupFixture(6),
  ].join('\n') + '\n'
  await fs.writeFile(ws.patchPath, before, 'utf8')
  const result = await apply({
    pluginDir: ws.pluginDir, rootDir: root, profileDir: ws.profileDir, patchPath: ws.patchPath,
    outDir: path.join(ws.dir, 'records'), apply: true, upgrade: true,
  })
  assert.equal(result.placement?.scope, 'root-global')
  const text = await fs.readFile(ws.patchPath, 'utf8')
  assert.equal(text.includes(oldId), false, '组内旧入口必须被删除')
  assert.equal([...text.matchAll(new RegExp(`^\\s+- id: work-round-`, 'gm'))].length, 1, '全树只允许一条')
  assert.match(text, /- insert:\n    - id: /, '必须在 root 建入口')
  assert.match(text, /- id: preset-minimal/, '其它 preset 保留')
})
