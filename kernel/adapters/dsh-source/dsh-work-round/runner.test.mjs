// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。真实子进程回归（bundled Python 跑临时桩脚本，离线、不联网）：
//   ① 只跑固定 work_round.py（路径/文件名不对直接拒）；
//   ② argv 原样透传、没有 shell 解释（`; rm -rf` 之类只是普通参数）；
//   ③ 非零退出 / 非 JSON 输出 / 超时 都被明确报错，不当成功；
//   ④ stdio 必须是**文件描述符**（不是 pipe）——受限沙箱下 pipe 会 EPERM。
// PURPOSE: 证明「子进程只跑固定仓库脚本 + argv 无任意 shell + 文件 stdio」不是口头声明。
// ORIGIN: 会话运行约束（受限模式 pipe EPERM）；runner.mjs 的固定调用面。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fss from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { EventEmitter } from 'node:events'
import {
  ENTRY_SCRIPTS, assertFixedScript, defaultScriptPath, entryPrefixOf, resolvePythonExe, runWorkRoundPython, runFixedCommand,
} from './runner.mjs'
import { resolvePython } from './deps.mjs'

/** 本地 Python（显式 → 环境变量 → DSH 运行时目录 → PATH；找不到就明确失败，不静默跳过）。 */
function pythonExe() {
  return resolvePython({ explicit: process.env.WORK_ROUND_PYTHON })
}

const STUB = `import json, sys, time
cmd = sys.argv[1] if len(sys.argv) > 1 else ''
if cmd == 'sleep':
    time.sleep(10)
    print(json.dumps({'ok': True}))
elif cmd == 'bad':
    print('this is not json')
elif cmd == 'fail':
    print('{"error": "python 侧拒绝"}')
    sys.exit(3)
else:
    print(json.dumps({'ok': True, 'argv': sys.argv[1:], 'cmd': cmd}))
`

async function workspace() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'work-round-runner-'))
  const projectRoot = path.join(dir, 'proj')
  const toolDir = path.join(projectRoot, 'AutoDL实验', 'tool')
  await fs.mkdir(toolDir, { recursive: true })
  const scriptPath = path.join(toolDir, 'work_round.py')
  await fs.writeFile(scriptPath, STUB, 'utf8')
  const spawnDir = path.join(dir, 'spawn')
  return { dir, projectRoot, scriptPath, spawnDir }
}

test('固定入口校验：只认枚举过的固定路径（work_round.py / research.py），其它一律拒', async () => {
  const ws = await workspace()
  assert.equal(assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: ws.scriptPath }), ws.scriptPath)
  assert.throws(() => assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: path.join(ws.projectRoot, 'other.py') }), error => error.code === 'WORK_ROUND_SCRIPT')
  assert.throws(() => assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: path.join(os.tmpdir(), 'work_round.py') }), error => error.code === 'WORK_ROUND_SCRIPT')
  assert.throws(() => assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: 'relative/work_round.py' }), error => error.code === 'WORK_ROUND_SCRIPT')
  const missing = path.join(ws.projectRoot, 'AutoDL实验', 'tool', 'work_round.py')
  await fs.rm(missing)
  assert.throws(() => assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: missing }), error => error.code === 'WORK_ROUND_PYTHON_MISSING')
  // 可移植核心仓布局：<项目根>/research.py（argv 前固定接 `work-round`）
  const researchPath = path.join(ws.projectRoot, 'research.py')
  await fs.writeFile(researchPath, 'print("{}")\n', 'utf8')
  assert.equal(assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: researchPath }), researchPath)
  assert.deepEqual(entryPrefixOf(researchPath), ['work-round'])
  assert.deepEqual(entryPrefixOf(ws.scriptPath), [])
  // 内核包里的内核脚本也在白名单内（迁移后的真实位置）
  const coreScript = path.join(ws.projectRoot, 'kernel', 'autoresearch', 'work_round.py')
  await fs.mkdir(path.dirname(coreScript), { recursive: true })
  await fs.writeFile(coreScript, 'print("{}")\n', 'utf8')
  assert.equal(assertFixedScript({ projectRoot: ws.projectRoot, scriptPath: coreScript }), coreScript)
  // 缺省入口优先 research.py，其次 work_round.py
  assert.equal(defaultScriptPath(ws.projectRoot), researchPath)
  await fs.rm(researchPath)
  assert.equal(defaultScriptPath(ws.projectRoot), coreScript)
  // 解释器解析：显式 > 环境变量 > 运行时目录 > PATH；这里只核前两档行为稳定
  assert.equal(resolvePythonExe('explicit-python'), 'explicit-python')
  assert.ok(Object.keys(ENTRY_SCRIPTS).includes('work_round.py'))
})

test('真实调用：argv 原样透传，含 shell 元字符也只是普通参数（无 shell）', async () => {
  const ws = await workspace()
  const exe = await pythonExe()
  const summary = 'a; rm -rf / # 不是 shell'
  const { response } = await runWorkRoundPython({
    pythonExe: exe, scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir,
    argv: ['begin', '--exp', 'e1', '--session', 's1', '--workline', 'w1', '--summary', summary],
    extraEnv: { WORK_ROUND_ATTEST_KEY: 'k' },
  })
  assert.equal(response.ok, true)
  assert.deepEqual(response.argv, ['begin', '--exp', 'e1', '--session', 's1', '--workline', 'w1', '--summary', summary])
})

test('非零退出 / 非 JSON 输出：都不当成功，错误里带退出码与输出尾部', async () => {
  const ws = await workspace()
  const exe = await pythonExe()
  await assert.rejects(runWorkRoundPython({
    pythonExe: exe, scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir, argv: ['fail'],
  }), error => error.code === 'WORK_ROUND_PYTHON_FAILED' && /退出码 3/.test(error.message))
  await assert.rejects(runWorkRoundPython({
    pythonExe: exe, scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir, argv: ['bad'],
  }), error => error.code === 'WORK_ROUND_PYTHON_SHAPE')
})

test('超时：杀掉子进程并明确报超时（不重试、不算成功）', async () => {
  const ws = await workspace()
  const exe = await pythonExe()
  await assert.rejects(runWorkRoundPython({
    pythonExe: exe, scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir,
    argv: ['sleep'], timeoutMs: 300,
  }), error => error.code === 'WORK_ROUND_TIMEOUT')
})

test('组合入口：先核脚本路径，跑固定脚本并解析信封', async () => {
  const ws = await workspace()
  const exe = await pythonExe()
  const { response } = await runFixedCommand({
    pythonExe: exe, scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir,
    argv: ['status', '--exp', 'e1'],
  })
  assert.deepEqual(response, { ok: true, argv: ['status', '--exp', 'e1'], cmd: 'status' })
})

test('stdio 必须是文件描述符（不是 pipe）：注入 spawn 观察真实选项', async () => {
  const ws = await workspace()
  let observed
  const fakeSpawn = (command, args, options) => {
    observed = { command, args, options }
    const child = new EventEmitter()
    child.kill = () => {}
    // 用 spawn 打开的同一 fd 写一行 JSON，模拟子进程输出（fd 在父进程关闭前已复制给子进程）。
    fss.writeSync(options.stdio[1], JSON.stringify({ ok: true, argv: args.slice(1) }) + '\n')
    setImmediate(() => child.emit('close', 0, null))
    return child
  }
  const { response } = await runWorkRoundPython({
    pythonExe: 'python', scriptPath: ws.scriptPath, projectRoot: ws.projectRoot, spawnDir: ws.spawnDir,
    argv: ['status', '--exp', 'e1'], spawnFn: fakeSpawn,
  })
  assert.equal(observed.options.shell, false, '绝不能开 shell')
  assert.equal(typeof observed.options.stdio[1], 'number', 'stdout 必须是文件 fd，不是 pipe')
  assert.equal(typeof observed.options.stdio[2], 'number', 'stderr 必须是文件 fd，不是 pipe')
  assert.deepEqual(observed.options.stdio[0], 'ignore')
  assert.deepEqual(observed.args, [ws.scriptPath, 'status', '--exp', 'e1'])
  assert.deepEqual(response, { ok: true, argv: ['status', '--exp', 'e1'] })
})
