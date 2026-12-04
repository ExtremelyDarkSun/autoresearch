// GENERATED-BY: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27)
// LAST-EDIT: 同上（round2：源变更失败闭合 + 符号链接/外部联接反例）
// PURPOSE: adopt 模式的离线夹具 —— 复用已有脚本时「一个文件都不写、不覆盖同名文件、只调 register --path」，且失败要如实回报。
// ORIGIN: none
// CUMULATIVE-DELTA: 首版。register 用注入的假 runner，不启动 python、不碰真实登记表。
// 2026-11-27 round2：新增「登记期间源字节变化 ⇒ ok=false / source-changed」「仓库内目录联接（junction）也用真实路径拒绝」。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'

import { adoptExistingTool, validateAdoptSource } from './adopt.mjs'

const sha256 = (file) => createHash('sha256').update(file).digest('hex')

async function makeRoot(files = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tool-catalog-adopt-'))
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    await fs.mkdir(path.dirname(abs), { recursive: true })
    await fs.writeFile(abs, content)
  }
  return dir
}

async function snapshot(dir) {
  const out = {}
  async function walk(current) {
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const abs = path.join(current, entry.name)
      if (entry.isDirectory()) await walk(abs)
      else out[path.relative(dir, abs).replaceAll('\\', '/')] = sha256(await fs.readFile(abs))
    }
  }
  await walk(dir)
  return out
}

test('source 校验：仓库内 .py 通过，越界/缺失/目录/非 py 都报错', async () => {
  const root = await makeRoot({
    'AutoDL实验/tool/old_tool.py': '# old\n',
    'temp/notes.txt': 'x\n',
    'temp/sub/.keep': '',
  })
  const ok = validateAdoptSource(root, 'AutoDL实验/tool/old_tool.py')
  assert.equal(ok.ok, true)
  assert.equal(ok.sourceRel, 'AutoDL实验/tool/old_tool.py')
  assert.equal(validateAdoptSource(root, 'AutoDL实验/tool/missing.py').ok, false)
  assert.equal(validateAdoptSource(root, 'temp/notes.txt').ok, false, '非 .py 要拒')
  assert.equal(validateAdoptSource(root, 'temp/sub').ok, false, '目录要拒')
  assert.equal(validateAdoptSource(root, '../outside.py').ok, false, '越界要拒')
  assert.equal(validateAdoptSource(root, '').ok, false)
  await fs.rm(root, { recursive: true, force: true })
})

test('adopt 只调 register --path：不写文件、不覆盖同名、源字节不变', async () => {
  const root = await makeRoot({ 'AutoDL实验/tool/legacy_collect.py': '# legacy implementation\nVALUE = 1\n' })
  const before = await snapshot(root)
  const calls = []
  const result = await adoptExistingTool({
    root,
    id: 'legacy-collect',
    capability: 'remote_execute',
    purpose: '复用旧脚本',
    source: 'AutoDL实验/tool/legacy_collect.py',
    runRegister: async (argv) => {
      calls.push(argv)
      return { code: 0, output: '{"ok": true, "tool": {"id": "legacy-collect"}}' }
    },
  })
  const after = await snapshot(root)
  assert.equal(calls.length, 1, '只调一次 register')
  assert.deepEqual(calls[0].slice(0, 5), ['-X', 'utf8', '-B', 'AutoDL实验/tool/tool_registry.py', 'register'])
  assert.equal(calls[0][calls[0].indexOf('--path') + 1], 'AutoDL实验/tool/legacy_collect.py')
  assert.deepEqual(after, before, 'adopt 不许改任何文件（包括登记表与同名 adapter）')
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'adopt')
  assert.equal(result.status, 'experimental')
  assert.equal(result.wroteFiles, false)
  assert.deepEqual(result.files, [])
  assert.equal(result.sourceUnchanged, true)
  assert.equal(result.sourceSha256, before['AutoDL实验/tool/legacy_collect.py'])
  assert.ok(result.acceptance_hints.some((line) => /登记不等于已验证/.test(line)))
  assert.ok(result.next.some((line) => /verify/.test(line)))
  await fs.rm(root, { recursive: true, force: true })
})

test('已有同名 <id>.py 时 adopt 仍然不碰它（非破坏）', async () => {
  const root = await makeRoot({
    'AutoDL实验/tool/legacy_collect.py': '# the hand-written one\n',
    'AutoDL实验/tool/legacy-collect.py': '# same-name adapter that must not be touched\n',
  })
  const before = await snapshot(root)
  const result = await adoptExistingTool({
    root,
    id: 'legacy-collect',
    capability: 'remote_execute',
    purpose: '复用旧脚本',
    source: 'AutoDL实验/tool/legacy_collect.py',
    runRegister: async () => ({ code: 0, output: '{"ok": true}' }),
  })
  assert.equal(result.ok, true)
  assert.deepEqual(await snapshot(root), before, '同名文件也不许被覆盖或删除')
  await fs.rm(root, { recursive: true, force: true })
})

test('register 失败要如实回报（同 ID / 路径已登记），不假装成功', async () => {
  const root = await makeRoot({ 'AutoDL实验/tool/legacy_collect.py': '# x\n' })
  const result = await adoptExistingTool({
    root,
    id: 'legacy-collect',
    capability: 'remote_execute',
    purpose: '复用旧脚本',
    source: 'AutoDL实验/tool/legacy_collect.py',
    runRegister: async () => ({
      code: 1,
      output: '{"ok": false, "problems": ["已存在同 ID 的工具：\'legacy-collect\'"]}',
    }),
  })
  assert.equal(result.ok, false)
  assert.equal(result.status, 'registered-failed')
  assert.equal(result.registered, false)
  assert.match(result.registerOutput, /已存在同 ID/)
  assert.ok(result.next.some((line) => /不要改名重写/.test(line)))
  await fs.rm(root, { recursive: true, force: true })
})

test('source 不合格时直接拒，连 register 都不调', async () => {
  const root = await makeRoot({ 'temp/notes.txt': 'x\n' })
  let called = false
  const result = await adoptExistingTool({
    root,
    id: 'bad-source',
    capability: 'power_on',
    purpose: 'x',
    source: 'temp/notes.txt',
    runRegister: async () => {
      called = true
      return { code: 0, output: '{"ok": true}' }
    },
  })
  assert.equal(called, false)
  assert.equal(result.ok, false)
  assert.equal(result.status, 'source-rejected')
  assert.ok(result.problems.length > 0)
  await fs.rm(root, { recursive: true, force: true })
})

// ---------------------------------------------------------------- 2026-11-27 round2

test('登记期间源字节变了：失败闭合，不把登记当成功', async () => {
  const root = await makeRoot({ 'AutoDL实验/tool/legacy.py': 'version 1\n' })
  const legacy = path.join(root, 'AutoDL实验/tool/legacy.py')
  const result = await adoptExistingTool({
    root,
    id: 'legacy-changed',
    capability: 'remote_execute',
    purpose: '源变更用例',
    source: 'AutoDL实验/tool/legacy.py',
    runRegister: async () => {
      await fs.writeFile(legacy, 'version 2\n') // 模拟别的会话/进程在登记期间改写脚本
      return { code: 0, output: '{"ok": true}' }
    },
  })
  assert.equal(result.ok, false, '源字节变了必须失败闭合')
  assert.equal(result.status, 'source-changed')
  assert.equal(result.registered, true, '登记事实照实回报，但整体不算成功')
  assert.equal(result.sourceUnchanged, false)
  assert.notEqual(result.sourceSha256, result.sourceSha256After)
  const text = result.problems.join(' ')
  assert.match(text, /发生变化/)
  assert.match(text, /experimental/, '要说明这次登记仍是 experimental')
  assert.match(text, /旧字节|只对登记时读到的字节/, '要说明只对旧字节成立')
  assert.ok(result.next.some((line) => /重跑 adopt/.test(line)))
  await fs.rm(root, { recursive: true, force: true })
})

test('仓库内目录联接（junction 到仓库外）：真实路径复核要拒', async (t) => {
  const root = await makeRoot({ 'AutoDL实验/tool/.keep': '' })
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'tool-catalog-outside-'))
  await fs.writeFile(path.join(outside, 'tool.py'), 'outside\n')
  const linkPath = path.join(root, 'AutoDL实验/tool/linked')
  try {
    await fs.symlink(outside, linkPath, 'junction')
  } catch (error) {
    t.skip(`本机建不了目录联接（${error.code}），跳过：${error.message}`)
    await fs.rm(root, { recursive: true, force: true })
    await fs.rm(outside, { recursive: true, force: true })
    return
  }
  const verdict = validateAdoptSource(root, 'AutoDL实验/tool/linked/tool.py')
  assert.equal(verdict.ok, false, '外部联接不能因为词法在仓库内就放行')
  assert.match(verdict.problems.join(' '), /符号链接|目录联接|真实路径/)
  const adopted = await adoptExistingTool({
    root,
    id: 'linked-tool',
    capability: 'remote_execute',
    purpose: '联接用例',
    source: 'AutoDL实验/tool/linked/tool.py',
    runRegister: async () => ({ code: 0, output: '{"ok": true}' }),
  })
  assert.equal(adopted.ok, false)
  assert.equal(adopted.status, 'source-rejected')
  await fs.rm(root, { recursive: true, force: true })
  await fs.rm(outside, { recursive: true, force: true })
})

test('仓库内互相指向的 junction 也拒（链接本身就不收）', async (t) => {
  const root = await makeRoot({ 'AutoDL实验/tool/real/tool.py': 'inside\n' })
  const alias = path.join(root, 'AutoDL实验/tool/alias')
  try {
    await fs.symlink(path.join(root, 'AutoDL实验/tool/real'), alias, 'junction')
  } catch (error) {
    t.skip(`本机建不了目录联接（${error.code}），跳过：${error.message}`)
    await fs.rm(root, { recursive: true, force: true })
    return
  }
  const verdict = validateAdoptSource(root, 'AutoDL实验/tool/alias/tool.py')
  assert.equal(verdict.ok, false, '即使真实路径在仓库内，链接也不收（避免绑到另一个版本）')
  assert.match(verdict.problems.join(' '), /符号链接|目录联接/)
  await fs.rm(root, { recursive: true, force: true })
})

test('成功的 adopt 回报 sourceReal（真实路径），且与 source 一致', async () => {
  const root = await makeRoot({ 'AutoDL实验/tool/ok_tool.py': 'ok\n' })
  const result = await adoptExistingTool({
    root,
    id: 'ok-tool',
    capability: 'remote_execute',
    purpose: '真实路径用例',
    source: 'AutoDL实验/tool/ok_tool.py',
    runRegister: async () => ({ code: 0, output: '{"ok": true}' }),
  })
  assert.equal(result.ok, true)
  assert.equal(result.sourceUnchanged, true)
  assert.equal(result.sourceReal, 'AutoDL实验/tool/ok_tool.py')
  await fs.rm(root, { recursive: true, force: true })
})
