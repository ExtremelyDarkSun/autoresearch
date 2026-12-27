// GENERATED-BY: session-<UUID> 的框架子会话（DSH agent, 2026-11-27）
// LAST-EDIT: 同上（首版）
// PURPOSE: install.mjs 的可测逻辑夹具 —— 折叠 name 标量整段替换（不改其它 config）、冻结 release 的 wx+字节核对、
//          写前并发 hash 检查。用真实临时目录与真实文件写入，不只断言源码字符串。
// ORIGIN: none（主复核意见 3/4：真实 profile 第 932–933 行的 name 是 YAML 折叠多行）
// CUMULATIVE-DELTA: 首版。覆盖：折叠 name 替换、单行 name 替换、缺 name/引号未闭合报错、release create/reuse/conflict、
//   并发 hash 变更拒绝；并核对其它插件条目与 config 行逐字保留。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import {
  applyUpgrade,
  digest,
  ensureUnchanged,
  findNameScalar,
  inspectFrozenRelease,
  replaceNameScalar,
  writeFrozenRelease,
} from './install-lib.mjs'

const REAL_HERE = path.dirname(fileURLToPath(import.meta.url))

const OLD_ID = 'tool-catalog-89d9512e1ca0'
const NEW_ID = 'tool-catalog-0123456789ab'
const NEW_ENTRY = '<WORKSPACE_ROOT>/install/dsh-tool-catalog/releases/0123456789ab/index.js'

/** 复刻真实 profile 的形态：name 是折叠两行（第 932/933 行的形状）。 */
const FOLDED_PATCH = [
  'plugins:',
  '  - insert:',
  `    - id: ${OLD_ID}`,
  "      name: 'C:/Program",
  "        Files/agent/<WORKSPACE_NAME>/install/dsh-tool-catalog/releases/old/index.js'",
  '      config:',
  "        projectRoot: '<WORKSPACE_ROOT>'",
  "        profileDir: '<LOCAL_USER_ROOT>/.dsh/profiles/desktop'",
  '  - id: other-plugin',
  '    settings: keep-me',
  '',
].join('\n')

function linesOf(text) {
  return text.split('\n')
}

async function tempDir(prefix) {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix))
}

test('折叠 name：整段替换成单行，续行不留，其它 config 与其它条目逐字保留', () => {
  const { text, replacedName, removedLines } = applyUpgrade(FOLDED_PATCH, { idPrefix: 'tool-catalog', id: NEW_ID, entry: NEW_ENTRY })
  const lines = linesOf(text)
  assert.equal(lines.filter((line) => /^\s*name:/.test(line)).length, 1, 'name 只能剩一行')
  assert.ok(lines.some((line) => line === `      name: '${NEW_ENTRY}'`), '新 name 必须是完整单行')
  assert.ok(!lines.some((line) => /^\s+Files\/agent\//.test(line)), '折叠续行必须被吃掉')
  assert.ok(lines.some((line) => line === `    - id: ${NEW_ID}`), 'id 行换新')
  assert.equal(replacedName, 'C:/Program Files/agent/<WORKSPACE_NAME>/install/dsh-tool-catalog/releases/old/index.js')
  assert.equal(removedLines, 1, '两行折成一行 ⇒ 少一行')
  assert.equal(lines.length, linesOf(FOLDED_PATCH).length - 1)
  // 其它行逐字保留（config、其它插件、结尾空行）
  assert.ok(lines.includes("        projectRoot: '<WORKSPACE_ROOT>'"))
  assert.ok(lines.includes("        profileDir: '<LOCAL_USER_ROOT>/.dsh/profiles/desktop'"))
  assert.ok(lines.includes('  - id: other-plugin'))
  assert.ok(lines.includes('    settings: keep-me'))
  assert.equal(lines.at(-1), '')
})

test('单行 name 也能替换；前缀与后缀字节不变', () => {
  const single = ["plugins:", "    - id: tool-catalog-89d9512e1ca0", "      name: 'C:/old/index.js'", "      config: { a: 1 }", ''].join('\n')
  const { text } = applyUpgrade(single, { idPrefix: 'tool-catalog', id: NEW_ID, entry: NEW_ENTRY })
  assert.ok(text.includes(`      name: '${NEW_ENTRY}'`))
  const before = linesOf(single)
  const after = linesOf(text)
  assert.equal(after[0], before[0])
  assert.equal(after[3], before[3])
  assert.equal(after.at(-1), '')
})

test('name 路径归一成正斜杠（Windows 反斜杠输入也不留）', () => {
  const windowsEntry = '<WORKSPACE_ROOT>\\install\\dsh-tool-catalog\\releases\\abc\\index.js'
  const { text } = applyUpgrade(FOLDED_PATCH, { idPrefix: 'tool-catalog', id: NEW_ID, entry: windowsEntry })
  const nameLine = linesOf(text).find((line) => /^\s*name:/.test(line))
  assert.ok(nameLine, '必须有 name 行')
  assert.equal(nameLine, "      name: '<WORKSPACE_ROOT>/install/dsh-tool-catalog/releases/abc/index.js'")
  assert.ok(!nameLine.includes('\\'), '单引号 YAML 里不该留反斜杠（与旧条目写法一致）')
})

test('缺 name 行 / 引号未闭合：报错而不是猜', () => {
  const noName = ["plugins:", "    - id: tool-catalog-89d9512e1ca0", "      config: {}", ''].join('\n')
  assert.throws(() => applyUpgrade(noName, { idPrefix: 'tool-catalog', id: NEW_ID, entry: NEW_ENTRY }), /没找到本条目的 name 行/)
  const unclosed = ["plugins:", "    - id: tool-catalog-89d9512e1ca0", "      name: 'C:/Program", "      config: {}", ''].join('\n')
  assert.throws(() => replaceNameScalar(unclosed, NEW_ENTRY), /未闭合/)
  const plain = ["name: C:/plain/path/index.js", ''].join('\n')
  assert.throws(() => replaceNameScalar(plain, NEW_ENTRY), /带引号/)
})

test('findNameScalar：只认 id 行之后的 name，不误改别处的 name', () => {
  const text = ['name: keep-me', `    - id: ${OLD_ID}`, "      name: 'C:/a/index.js'", ''].join('\n')
  const lines = linesOf(text)
  const span = findNameScalar(lines, 1)
  assert.equal(span.start, 2)
  const replaced = replaceNameScalar(text, NEW_ENTRY, 1)
  assert.ok(replaced.text.startsWith('name: keep-me\n'), '别处的 name 不许动')
})

test('catalog 条目缺 name：报错且不碰下一个插件的 name（独立复核 P2-1）', () => {
  const patch = [
    'plugins:',
    '  - insert:',
    `    - id: ${OLD_ID}`,
    '      config:',
    "        projectRoot: 'C:/x'",
    '  - id: other-plugin',
    "    name: 'should-not-change'",
    '    config: { keep: 1 }',
    '',
  ].join('\n')
  assert.throws(
    () => applyUpgrade(patch, { idPrefix: 'tool-catalog', id: NEW_ID, entry: NEW_ENTRY }),
    /没找到本条目的 name 行/,
    '缺 name 必须报错，不能去改下一个插件',
  )
  // 正常条目 + 相邻插件：只改 catalog 的 name，另一个逐字不动
  const withName = patch.replace('      config:', "      name: 'C:/old/index.js'\n      config:")
  const { text } = applyUpgrade(withName, { idPrefix: 'tool-catalog', id: NEW_ID, entry: NEW_ENTRY })
  assert.ok(text.includes(`      name: '${NEW_ENTRY}'`), 'catalog name 要换')
  assert.ok(text.includes("    name: 'should-not-change'"), '下一个插件的 name 不许动')
  assert.ok(text.includes('    config: { keep: 1 }'), '下一个插件的 config 不许动')
  assert.equal(text.split('\n').filter((line) => /^\s*name:/.test(line)).length, 2)
})

test('冻结 release：首次新建，再用「wx + 字节一致」复用，被篡改就拒绝覆盖', async () => {
  const here = await tempDir('tool-catalog-here-')
  const releaseDir = path.join(here, 'releases', 'hash1')
  await fs.writeFile(path.join(here, 'index.js'), 'export const a = 1\n')
  await fs.writeFile(path.join(here, 'catalog-core.mjs'), 'export const b = 2\n')
  const modules = ['index.js', 'catalog-core.mjs']
  const first = await writeFrozenRelease(releaseDir, here, modules)
  assert.deepEqual(first.created.sort(), [...modules].sort())
  assert.deepEqual(first.reused, [])
  assert.equal(await fs.readFile(path.join(releaseDir, 'index.js'), 'utf8'), 'export const a = 1\n')
  const second = await writeFrozenRelease(releaseDir, here, modules)
  assert.deepEqual(second.created, [])
  assert.deepEqual(second.reused.sort(), [...modules].sort())
  // 篡改已有冻结件 ⇒ 必须拒绝，且不能把它改回去
  await fs.writeFile(path.join(releaseDir, 'index.js'), 'tampered\n')
  await assert.rejects(writeFrozenRelease(releaseDir, here, modules), /字节不一致|拒绝覆盖/)
  assert.equal(await fs.readFile(path.join(releaseDir, 'index.js'), 'utf8'), 'tampered\n', '拒绝时不许动冻结件')
  await fs.rm(here, { recursive: true, force: true })
})

test('预览用只读核对：create / reuse / conflict 三分，不写文件', async () => {
  const here = await tempDir('tool-catalog-here2-')
  const releaseDir = path.join(here, 'releases', 'hash2')
  await fs.writeFile(path.join(here, 'index.js'), 'a\n')
  await fs.writeFile(path.join(here, 'catalog-core.mjs'), 'b\n')
  const modules = ['index.js', 'catalog-core.mjs']
  const planned = await inspectFrozenRelease(releaseDir, here, modules)
  assert.deepEqual(planned.create.sort(), [...modules].sort())
  assert.deepEqual(planned.reuse, [])
  assert.equal(await fs.stat(releaseDir).then(() => 'exists', () => 'missing'), 'missing', '预览不建目录')
  await writeFrozenRelease(releaseDir, here, modules)
  const again = await inspectFrozenRelease(releaseDir, here, modules)
  assert.deepEqual(again.reuse.sort(), [...modules].sort())
  await fs.writeFile(path.join(releaseDir, 'index.js'), 'tampered\n')
  const conflict = await inspectFrozenRelease(releaseDir, here, modules)
  assert.deepEqual(conflict.conflict, ['index.js'])
  await fs.rm(here, { recursive: true, force: true })
})

test('写前并发检查：配置被改过就拒绝写，并给出两个 hash 前缀', () => {
  const before = Buffer.from("name: 'old'\n", 'utf8')
  const same = Buffer.from("name: 'old'\n", 'utf8')
  const changed = Buffer.from("name: 'someone-else'\n", 'utf8')
  assert.doesNotThrow(() => ensureUnchanged(before, same, 'C:/profile/cordis.patch.yml'))
  let error
  try {
    ensureUnchanged(before, changed, 'C:/profile/cordis.patch.yml')
  } catch (caught) {
    error = caught
  }
  assert.ok(error instanceof Error)
  assert.match(error.message, /改过/)
  assert.match(error.message, /cordis\.patch\.yml/)
  assert.ok(error.message.includes(digest(before).slice(0, 12)))
  assert.ok(error.message.includes(digest(changed).slice(0, 12)))
})

// ---------------------------------------------------------------- 脚本级端到端（隔离副本，真实写文件）

function runInstall(scriptPath, profileDir, extra = []) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [scriptPath, ...extra],
      { env: { ...process.env, DSH_PROFILE_DIR: profileDir }, timeout: 60000, windowsHide: true },
      (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') }),
    )
  })
}

test('脚本级端到端：--upgrade --apply 换掉折叠 name、release 用 wx 落地、再跑一次复用、篡改后拒写', async () => {
  // 把插件代码复制到临时「安装根」，这样 install.mjs 的 root/release/record 全落在临时目录，不碰仓库。
  const installRoot = await tempDir('tc-e2e-root-')
  const here = path.join(installRoot, 'install', 'dsh-tool-catalog')
  await fs.mkdir(here, { recursive: true })
  for (const file of ['install.mjs', 'install-lib.mjs', 'index.js', 'catalog-core.mjs', 'adopt.mjs']) {
    await fs.copyFile(path.join(REAL_HERE, file), path.join(here, file))
  }
  const profile = await tempDir('tc-e2e-profile-')
  const patchPath = path.join(profile, 'cordis.patch.yml')
  await fs.writeFile(patchPath, FOLDED_PATCH, 'utf8')
  const script = path.join(here, 'install.mjs')

  const first = await runInstall(script, profile, ['--upgrade', '--apply'])
  assert.equal(first.code, 0, `第一次 apply 必须成功：${first.stderr}`)
  const afterFirst = await fs.readFile(patchPath, 'utf8')
  const lines = afterFirst.split('\n')
  assert.equal(lines.filter((line) => /^\s*name:/.test(line)).length, 1, '折叠 name 必须换成一行')
  assert.ok(!lines.some((line) => /^\s+Files\/agent\//.test(line)), '续行不能留下（否则 YAML 坏）')
  const idLine = lines.find((line) => /^\s{4}- id: tool-catalog-/.test(line))
  assert.ok(idLine && !idLine.includes(OLD_ID), 'id 行要换成新 release 的 id')
  assert.ok(lines.includes("        projectRoot: '<WORKSPACE_ROOT>'"), 'config 不许动')
  assert.ok(lines.includes('  - id: other-plugin'), '其它插件条目不许动')
  const nameLine = lines.find((line) => /^\s*name:/.test(line))
  assert.ok(nameLine && !nameLine.includes('\\'), 'name 必须归一成正斜杠（Windows entry 也不例外）')
  const releases = await fs.readdir(path.join(here, 'releases'))
  assert.equal(releases.length, 1, 'release 目录应只建一个')
  assert.deepEqual((await fs.readdir(path.join(here, 'releases', releases[0]))).sort(), ['adopt.mjs', 'catalog-core.mjs', 'index.js'])

  const second = await runInstall(script, profile, ['--upgrade', '--apply'])
  assert.equal(second.code, 0, `第二次 apply 必须复用冻结 release：${second.stderr}`)
  assert.equal((await fs.readdir(path.join(here, 'releases'))).length, 1, '不许再建一个 release')
  assert.equal((await fs.readFile(patchPath, 'utf8')).split('\n').filter((line) => /^\s*name:/.test(line)).length, 1)

  // 篡改冻结 release 的 index.js ⇒ 再现同样内容时必须拒绝，而不是用 flag:'w' 覆盖回去
  const frozen = path.join(here, 'releases', releases[0], 'index.js')
  await fs.writeFile(frozen, 'tampered\n')
  const third = await runInstall(script, profile, ['--upgrade', '--apply'])
  assert.notEqual(third.code, 0, '字节不一致时必须拒绝')
  assert.match(third.stderr, /字节不一致|拒绝覆盖/)
  assert.equal(await fs.readFile(frozen, 'utf8'), 'tampered\n', '拒绝时不许改写冻结件')

  await fs.rm(installRoot, { recursive: true, force: true })
  await fs.rm(profile, { recursive: true, force: true })
})
