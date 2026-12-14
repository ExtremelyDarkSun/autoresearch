// GENERATED-BY: DSH agent，工作轮代码根分离专项修复子会话。
// LAST-EDIT: 2026-12-13：补统一验证清单接线所需的测试来源与边界说明。
// PURPOSE: 校验显式代码根/研究根分离、固定入口防逃逸及 legacy/portable 参数兼容。
// ORIGIN: runner.mjs、index.mjs、install.mjs 与真实 portable Python CLI；legacy 根参数取自旧 CLI 契约。
// CUMULATIVE-DELTA: 六项离线回归，含严格 argparse legacy 夹具与真实 portable 包；
//   只使用系统临时夹具，不安装插件、不读真实 profile、不执行主工程真实后端。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fss from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertFixedScript, defaultScriptPath, entryRootArgv, hostEntryArgv, runFixedCommand } from './runner.mjs'
import { apply as mount } from './index.mjs'
import { prepare } from './install.mjs'
import { pythonArgv } from './core.mjs'
import { resolvePython } from './deps.mjs'

const pluginDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(pluginDir, '../../../..')
async function fixture(real = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-split-'))
  const projectRoot = path.join(dir, 'ws')
  const frameworkRoot = path.join(dir, 'framework')
  await fs.mkdir(projectRoot)
  await fs.mkdir(frameworkRoot)
  const scriptPath = path.join(frameworkRoot, 'research.py')
  if (real) {
    await fs.copyFile(path.join(repoRoot, 'research.py'), scriptPath)
    await fs.cp(path.join(repoRoot, 'kernel', 'autoresearch'), path.join(frameworkRoot, 'kernel', 'autoresearch'), {
      recursive: true, filter: source => !source.includes('__pycache__'),
    })
  } else await fs.writeFile(scriptPath, 'print("{}")\n')
  return { dir, projectRoot, frameworkRoot, scriptPath }
}

test('显式代码根：旧布局兼容，分离布局仅按给定根；缺失/任意位置/相对根拒绝', async () => {
  const spec = await fixture()
  assert.equal(assertFixedScript(spec), spec.scriptPath)
  assert.equal(defaultScriptPath(spec.frameworkRoot), spec.scriptPath)
  assert.equal(defaultScriptPath(spec.projectRoot), undefined)
  assert.throws(() => assertFixedScript({ ...spec, frameworkRoot: undefined }), { code: 'WORK_ROUND_SCRIPT' })
  assert.throws(() => assertFixedScript({ ...spec, frameworkRoot: '.' }), { code: 'WORK_ROUND_SCRIPT' })
  assert.throws(() => assertFixedScript({ ...spec, frameworkRoot: '' }), { code: 'WORK_ROUND_SCRIPT' })
  assert.throws(() => assertFixedScript({ ...spec, scriptPath: path.join(spec.frameworkRoot, 'arbitrary.py') }), { code: 'WORK_ROUND_SCRIPT' })
  assert.throws(() => assertFixedScript({ ...spec, scriptPath: path.join(spec.frameworkRoot, 'sub', 'research.py') }), { code: 'WORK_ROUND_SCRIPT' })
  assert.equal(assertFixedScript({ projectRoot: spec.frameworkRoot, scriptPath: spec.scriptPath }), spec.scriptPath)
  await fs.unlink(spec.scriptPath)
  assert.throws(() => assertFixedScript(spec), { code: 'WORK_ROUND_PYTHON_MISSING' })
  await fs.mkdir(spec.scriptPath)
  assert.throws(() => assertFixedScript(spec), { code: 'WORK_ROUND_SCRIPT' })
})

test('真实路径：目录 junction 与文件 symlink 逃逸拒绝，包括 exists=false 与默认发现', async () => {
  const spec = await fixture()
  const outside = path.join(spec.dir, 'outside')
  await fs.mkdir(outside)
  await fs.writeFile(path.join(outside, 'work_round.py'), 'print("{}")\n')
  await fs.mkdir(path.join(spec.frameworkRoot, 'kernel'))
  await fs.symlink(outside, path.join(spec.frameworkRoot, 'kernel', 'autoresearch'), process.platform === 'win32' ? 'junction' : 'dir')
  const escape = { ...spec, scriptPath: path.join(spec.frameworkRoot, 'kernel', 'autoresearch', 'work_round.py') }
  assert.throws(() => assertFixedScript(escape), { code: 'WORK_ROUND_SCRIPT' })
  assert.throws(() => assertFixedScript({ ...escape, exists: false }), { code: 'WORK_ROUND_SCRIPT' })
  await fs.unlink(spec.scriptPath)
  assert.throws(() => defaultScriptPath(spec.frameworkRoot), { code: 'WORK_ROUND_SCRIPT' })
  await fs.symlink(path.join(outside, 'work_round.py'), spec.scriptPath, 'file')
  assert.throws(() => assertFixedScript(spec), { code: 'WORK_ROUND_SCRIPT' })
  let spawned = false
  await assert.rejects(runFixedCommand({ ...spec, argv: ['status'], spawnFn: () => { spawned = true } }), { code: 'WORK_ROUND_SCRIPT' })
  assert.equal(spawned, false)
})

test('安装 prepare：显式根传播且不猜 rootDir；相对根/错根拒绝，不写 profile 或 release', async () => {
  const spec = await fixture()
  const profileDir = path.join(spec.dir, 'isolated-profile')
  await fs.mkdir(profileDir)
  const planned = await prepare({ pluginDir, rootDir: spec.frameworkRoot, profileDir, projectRoot: spec.projectRoot, frameworkRoot: spec.frameworkRoot })
  assert.ok(planned.configLines.some(line => line.startsWith('frameworkRoot:')))
  assert.ok(planned.configLines.some(line => line.startsWith('projectRoot:')))
  assert.deepEqual(await fs.readdir(profileDir), [])
  await assert.rejects(fs.access(planned.release))
  await assert.rejects(prepare({ pluginDir, profileDir, projectRoot: spec.projectRoot, frameworkRoot: '.' }), /frameworkRoot/)
  await assert.rejects(prepare({ pluginDir, profileDir, projectRoot: spec.projectRoot, frameworkRoot: spec.projectRoot }), { code: 'WORK_ROUND_PYTHON_MISSING' })
  const legacy = await prepare({ pluginDir, profileDir, projectRoot: spec.frameworkRoot })
  assert.equal(legacy.configLines.some(line => line.startsWith('frameworkRoot:')), false)
})

test('固定布局根参数：legacy 用 --root；research.py 和 kernel 脚本用 --workspace', async () => {
  const spec = await fixture()
  assert.deepEqual(entryRootArgv(spec), ['--workspace', spec.projectRoot])
  const legacy = { ...spec, scriptPath: path.join(spec.frameworkRoot, 'AutoDL实验', 'tool', 'work_round.py') }
  assert.deepEqual(entryRootArgv(legacy), ['--root', spec.projectRoot])
  const core = { ...spec, scriptPath: path.join(spec.frameworkRoot, 'kernel', 'autoresearch', 'work_round.py') }
  assert.deepEqual(entryRootArgv(core), ['--workspace', spec.projectRoot])
  for (const cmd of ['status', 'finish', 'ack-compaction']) {
    const body = [cmd, '--exp', 'exp-test', ...(cmd === 'finish' ? ['--summary', '--compaction-policy'] : [])]
    const argv = [...body, '--compaction-policy', 'required']
    assert.deepEqual(hostEntryArgv(legacy, argv), [...body, '--root', spec.projectRoot])
    for (const portable of [spec, core]) assert.deepEqual(hostEntryArgv(portable, argv), [...argv, '--workspace', spec.projectRoot])
    for (const entry of [legacy, spec, core]) {
      assert.throws(() => hostEntryArgv(entry, [...body, '--compaction-policy', 'none']), { code: 'WORK_ROUND_ARGV' })
      assert.throws(() => hostEntryArgv(entry, body), { code: 'WORK_ROUND_ARGV' })
    }
  }
  assert.throws(() => entryRootArgv({ ...spec, scriptPath: path.join(spec.frameworkRoot, 'other', 'work_round.py') }), { code: 'WORK_ROUND_SCRIPT' })
})

// argparse.parse_args 严格解析，不使用 parse_known_args；错误的根参数必须真被 Python 拒绝。
// 只实现隔离 begin/status 协议，不执行或复制主工程真实 backend。
const LEGACY_ARGPARSE = `import argparse, json, pathlib
p = argparse.ArgumentParser()
sub = p.add_subparsers(dest='command', required=True)
b = sub.add_parser('begin')
b.add_argument('--root', required=True)
b.add_argument('--exp', required=True)
b.add_argument('--session', required=True)
b.add_argument('--workline', required=True)
b.add_argument('--objective')
b.add_argument('--criterion', action='append')
s = sub.add_parser('status')
s.add_argument('--root', required=True)
s.add_argument('--exp', required=True)
s.add_argument('--workline')
s.add_argument('--round-id')
a = p.parse_args()
root = pathlib.Path(a.root)
state = root / 'legacy-fixture-state.json'
if a.command == 'begin':
    row = {'round_id': 'round-legacy1', 'session': a.session, 'workline': a.workline}
    state.write_text(json.dumps(row), encoding='utf-8')
    print(json.dumps({'ok': True, **row, 'criteria': [{'id': 'c1'}]}))
else:
    rows = [json.loads(state.read_text(encoding='utf-8'))] if state.exists() else []
    print(json.dumps({'ok': True, 'rounds': rows, 'pending_compaction': []}))
`

test('legacy 真实 argparse + index：只收 --root，分离代码根，数据落 ws；错误 --workspace 退出 2', async () => {
  const spec = await fixture()
  spec.scriptPath = path.join(spec.frameworkRoot, 'AutoDL实验', 'tool', 'work_round.py')
  await fs.mkdir(path.dirname(spec.scriptPath), { recursive: true })
  await fs.writeFile(spec.scriptPath, LEGACY_ARGPARSE)
  const registered = []
  const agent = {
    session: { id: 'session-legacy', header: { origin: 'user', delegationDepth: 0, cwd: spec.projectRoot }, snapshotEvents: () => [] },
    ctx: { get: () => undefined, inject: (_names, fn) => {
      fn({ tools: { register: tool => registered.push(tool) }, systemPrompt: { section: () => {} } })
      return { dispose: async () => {} }
    } },
  }
  const ctx = {
    on: () => {}, get: () => undefined, effect: () => {}, provide: () => {},
    tools: { guard: () => () => {} }, agents: { roots: () => [agent], list: () => [agent] },
  }
  const calls = []
  const pythonExe = resolvePython({ explicit: process.env.WORK_ROUND_PYTHON })
  await mount(ctx, {
    projectRoot: spec.projectRoot, frameworkRoot: spec.frameworkRoot, scriptPath: spec.scriptPath,
    stateDir: path.join(spec.dir, 'host-state'), pythonExe, preflightStatus: false,
  }, {
    defineTool: definition => definition,
    attestKey: 'legacy-attest-key-0123456789', evidenceKey: 'legacy-evidence-key-0123456789', boundTopics: async () => [],
    runPython: async call => {
      calls.push(call)
      return runFixedCommand({ ...call, spawnFn: (exe, argv, options) => {
        assert.equal(options.cwd, fss.realpathSync(spec.projectRoot))
        assert.deepEqual(argv.slice(0, 2), [spec.scriptPath, call.argv[0]])
        assert.equal(options.shell, false)
        assert.equal(typeof options.stdio[1], 'number')
        return spawn(exe, argv, options)
      } })
    },
  })
  assert.equal(registered.length, 1)
  const exec = { agent, callId: 'legacy-begin', signal: new AbortController().signal }
  const begin = JSON.parse(await registered[0].execute({ action: 'begin', exp: 'exp-legacy', workline: 'wl-legacy', objective: '旧布局互通', criterion: ['严格解析'] }, exec))
  assert.equal(begin.ok, true)
  const status = JSON.parse(await registered[0].execute({ action: 'status', exp: 'exp-legacy' }, { ...exec, callId: 'legacy-status' }))
  assert.equal(status.ok, true)
  assert.equal(calls.length, 2)
  for (const call of calls) {
    assert.deepEqual(call.argv.slice(-2), ['--root', fss.realpathSync(spec.projectRoot)])
    assert.equal(call.argv.includes('--workspace'), false)
  }
  const state = JSON.parse(await fs.readFile(path.join(spec.projectRoot, 'legacy-fixture-state.json'), 'utf8'))
  assert.equal(state.round_id, 'round-legacy1')
  assert.equal(fss.existsSync(path.join(spec.frameworkRoot, 'legacy-fixture-state.json')), false)
  assert.equal(fss.existsSync(path.join(spec.projectRoot, 'AutoDL实验')), false)
  await assert.rejects(runFixedCommand({ ...spec, pythonExe, spawnDir: path.join(spec.dir, 'negative'),
    argv: ['status', '--exp', 'exp-legacy', '--workspace', spec.projectRoot],
  }), error => error.code === 'WORK_ROUND_PYTHON_FAILED' && error.spawn?.exitCode === 2)
})

test('隔离真实 Python + index：ws 无代码入口，cwd/--workspace/状态只落 ws；固定前缀与文件 stdio 不变', async () => {
  const spec = await fixture(true)
  const stateDir = path.join(spec.dir, 'host-state')
  const registered = []
  const services = {}
  const agent = {
    session: { id: 'session-split', header: { origin: 'user', delegationDepth: 0, cwd: spec.projectRoot }, snapshotEvents: () => [] },
    ctx: { get: () => undefined, inject: (_names, fn) => {
      fn({ tools: { register: tool => registered.push(tool) }, systemPrompt: { section: () => {} } })
      return { dispose: async () => {} }
    } },
  }
  const ctx = {
    on: () => {}, get: () => undefined, effect: () => {},
    tools: { guard: () => () => {} }, agents: { roots: () => [agent], list: () => [agent] },
    provide: (name, value) => { services[name] = value },
  }
  const calls = []
  const pythonExe = resolvePython({ explicit: process.env.WORK_ROUND_PYTHON })
  await mount(ctx, { projectRoot: spec.projectRoot, frameworkRoot: spec.frameworkRoot, stateDir, pythonExe, preflightStatus: false }, {
    defineTool: definition => definition,
    attestKey: 'split-attest-key-0123456789', evidenceKey: 'split-evidence-key-0123456789',
    boundTopics: async () => [],
    runPython: async call => {
      calls.push(call)
      return runFixedCommand({ ...call, spawnFn: (exe, argv, options) => {
        assert.equal(options.cwd, fss.realpathSync(spec.projectRoot))
        assert.deepEqual(argv.slice(0, 2), [spec.scriptPath, 'work-round'])
        assert.equal(options.shell, false)
        assert.equal(typeof options.stdio[1], 'number')
        assert.equal(typeof options.stdio[2], 'number')
        return spawn(exe, argv, options)
      } })
    },
  })
  assert.equal(registered.length, 1)
  const exec = { agent, callId: 'split-begin', signal: new AbortController().signal }
  const begin = JSON.parse(await registered[0].execute({ action: 'begin', exp: 'exp-split', workline: 'wl-split', objective: '隔离互通', criterion: ['可查状态'] }, exec))
  assert.equal(begin.ok, true)
  const status = JSON.parse(await registered[0].execute({ action: 'status', exp: 'exp-split' }, { ...exec, callId: 'split-status' }))
  assert.equal(status.ok, true)
  for (const call of calls) {
    assert.equal(call.projectRoot, fss.realpathSync(spec.projectRoot))
    assert.equal(call.frameworkRoot, spec.frameworkRoot)
    assert.equal(call.scriptPath, spec.scriptPath)
    assert.deepEqual(call.argv.slice(-2), ['--workspace', fss.realpathSync(spec.projectRoot)])
  }
  // 独立读状态确认记录确在 ws，而非代码根（不是只看 Host 回执）。
  const readStatus = async root => (await runFixedCommand({ ...spec, pythonExe, spawnDir: path.join(spec.dir, 'probe'), argv: [...pythonArgv('status', { exp: 'exp-split', compactionPolicy: 'none' }), '--workspace', root] })).response
  assert.equal((await readStatus(spec.projectRoot)).rounds.length, 1)
  const foreignDb = path.join(spec.frameworkRoot, '.autoresearch', 'runtime.sqlite3')
  assert.equal(fss.existsSync(foreignDb), false)
  await assert.rejects(readStatus(spec.frameworkRoot), error =>
    error.code === 'WORK_ROUND_PYTHON_FAILED' && /"readable":\s*false/.test(error.message))
  assert.equal(fss.existsSync(foreignDb), false)
  assert.equal(fss.existsSync(path.join(spec.projectRoot, 'research.py')), false)
  assert.equal(fss.existsSync(path.join(spec.projectRoot, 'work_round.py')), false)
  assert.equal(fss.existsSync(path.join(spec.frameworkRoot, 'temp')), false)
})
