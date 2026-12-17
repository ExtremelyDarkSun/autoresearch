// GENERATED-BY: DSH agent（workspace-host 生成器选项回归，2026-12-15 +08:00）
// LAST-EDIT: 2026-12-15（首版）
// PURPOSE: 验证 gen-profile-patch.mjs 对 workspace-host 的 pluginControls 严格布尔与显式 pluginDefaultsPath 选项：缺省兼容、显式透传、非法值拒绝且不写输出。
// ORIGIN: kernel/hosts/dsh/tools/gen-profile-patch.mjs 的 buildWorkspaceHost / schemaExample；workspace-host/index.mjs 的配置校验。
// CUMULATIVE-DELTA: 首版。只调用真实 CLI，使用隔离临时目录；不写 profile、不加载宿主、不联网。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../../../..')
const generator = path.join(repo, 'kernel/hosts/dsh/tools/gen-profile-patch.mjs')

async function makeDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ws-controls-gen-'))
  t.after(async () => {
    assert.ok(path.basename(dir).startsWith('ws-controls-gen-'))
    await fs.rm(dir, { recursive: true, force: true })
  })
  return dir
}

async function run(dir, config) {
  const input = path.join(dir, 'deployment.json')
  const output = path.join(dir, 'out.yml')
  await fs.rm(output, { force: true })
  await fs.writeFile(input, JSON.stringify({ workspace: path.join(dir, 'ws'), plugins: { 'workspace-host': config } }), 'utf8')
  const result = spawnSync(process.execPath, [generator, '--deployment', input, '--out', output], { encoding: 'utf8', cwd: dir })
  const exists = await fs.stat(output).then(() => true, () => false)
  return { status: result.status, stderr: result.stderr ?? '', stdout: result.stdout ?? '', exists, text: exists ? await fs.readFile(output, 'utf8') : '' }
}

const base = dir => ({
  enabled: false, profileDir: path.join(dir, 'profile'), pythonExecutable: path.join(dir, 'python.exe'),
  provider: 'fixture', model: 'offline', rootSessionIds: ['session-ws'],
})

test('pluginControls 缺省不写（旧输出兼容），显式严格布尔才透传', async t => {
  const dir = await makeDir(t)
  const omitted = await run(dir, base(dir))
  assert.equal(omitted.status, 0, omitted.stderr)
  assert.equal(omitted.text.includes('pluginControls'), false)
  assert.equal(omitted.text.includes('pluginDefaultsPath'), false)
  assert.match(omitted.text, /id: workspace-host/)
  assert.match(omitted.text, /- 'work-round'/)

  const on = await run(dir, { ...base(dir), pluginControls: true })
  assert.equal(on.status, 0, on.stderr)
  assert.match(on.text, /pluginControls: true/)

  const off = await run(dir, { ...base(dir), pluginControls: false })
  assert.equal(off.status, 0, off.stderr)
  assert.match(off.text, /pluginControls: false/)

  for (const bad of ['true', 1, 0, null, []]) {
    const r = await run(dir, { ...base(dir), pluginControls: bad })
    assert.equal(r.status, 1, `pluginControls=${JSON.stringify(bad)} 应拒绝`)
    assert.match(r.stderr, /pluginControls/)
    assert.equal(r.exists, false, '非法输入不得写出输出')
  }
})

test('pluginDefaultsPath 仅随 pluginControls=true 接受显式绝对路径，不读取/创建模板', async t => {
  const dir = await makeDir(t)
  const template = path.join(dir, 'future-defaults.json')
  const withPath = await run(dir, { ...base(dir), pluginControls: true, pluginDefaultsPath: template })
  assert.equal(withPath.status, 0, withPath.stderr)
  assert.match(withPath.text, /pluginControls: true/)
  assert.ok(withPath.text.includes(`pluginDefaultsPath: '${template}'`), withPath.text)
  await assert.rejects(fs.stat(template), { code: 'ENOENT' }, '生成器不得读取或创建模板文件')

  for (const change of [
    { pluginDefaultsPath: template },
    { pluginControls: false, pluginDefaultsPath: template },
    { pluginControls: true, pluginDefaultsPath: 'relative.json' },
    { pluginControls: true, pluginDefaultsPath: '' },
    { pluginControls: true, pluginDefaultsPath: null },
    { pluginControls: true, pluginDefaultsPath: 42 },
    { pluginControls: true, pluginDefaultsPath: path.join(dir, 'ws', 'defaults.json') },
  ]) {
    const r = await run(dir, { ...base(dir), ...change })
    assert.equal(r.status, 1, JSON.stringify(change))
    assert.match(r.stderr, /pluginDefaultsPath/)
    assert.equal(r.exists, false)
  }
})

test('schema 示例包含插件管理选项且保持 workspace-host 单条目', async t => {
  const dir = await makeDir(t)
  const result = spawnSync(process.execPath, [generator, '--print-schema', '--only', 'workspace-host'], { encoding: 'utf8', cwd: dir })
  assert.equal(result.status, 0, result.stderr)
  const sample = JSON.parse(result.stdout)
  assert.deepEqual(Object.keys(sample.plugins), ['workspace-host'])
  assert.equal(sample.plugins['workspace-host'].pluginControls, false)
  assert.ok('pluginDefaultsPath' in sample.plugins['workspace-host'])
})
