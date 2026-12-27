// GENERATED-BY: DSH subagent（observer-binding-provider-round47 测试，2026-12-10 +08:00）
// LAST-EDIT: 首版（2026-12-10）。
// PURPOSE: 证明 `plugins/topic-binding/index.mjs` 这个最小 Cordis provider：
//   1) 合法显式配置 ⇒ 只 provide 一次固定服务名 `topicBinding`；服务唯一方法 boundTopics 就是 reader 函数；
//      注册时不读库/不建库/不查询（缺库 + 假解释器仍注册成功，且 0 个目录/库被创建）；
//   2) 调用真实 boundTopics 缺库时保留结构化 `TopicBindingReadError`（database-missing），⛔ 不是空 rows；
//   3) root 不匹配保持 `root-mismatch`；缺参/相对路径/越界/workspace 或解释器缺失 ⇒ provide 之前抛错、0 provide；
//   4) 重复注册沿 ctx.provide 的原错误如实抛，⛔ 不覆盖已有服务；
//   5) 合成专题库正例：active 与 paused 都算当前有效绑定、别的会话为空（复用 tools 测试的夹具准备方式，不复制全部测试）。
// ORIGIN: plugins/topic-binding/index.mjs；kernel/hosts/dsh/tools/topic-binding.mjs（reader / 错误类型 / 合成库夹具形状）；
//          plugins/question-handoff/index.js 的 `ctx.get(服务名)` + `boundTopics` 调用形状。
// CUMULATIVE-DELTA: 首版；⛔ 不复制 reader 全部回归，只覆盖 provider 的注册与失败边界。
// 边界: 纯离线。合成库只在 os.tmpdir() 的合成临时根里；准入三项只在**夹具 Python 进程内**用替身
//       （与既有夹具同形，⛔ 不是准入验收、生产无测试开关）。⛔ 不碰真实 WS/专题库/profile/Host/会话，
//       ⛔ 不联网、⛔ 不装依赖、⛔ 不写真实 profile。Python：env `AUTORESEARCH_TEST_PYTHON` 优先，
//       否则按 PATH 解析 `python` / `py -3`（where/which 拿绝对路径；产品 reader 仍只接受显式绝对配置）。
// 运行: node "kernel/hosts/dsh/plugins/topic-binding/index.test.mjs"

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { apply, SERVICE_NAME } from './index.mjs'
import { createTopicBindingReader, REPO_ROOT, TopicBindingReadError } from '../../tools/topic-binding.mjs'

const WORK = mkdtempSync(path.join(tmpdir(), 'topic-binding-provider-test-'))

after(() => {
  // 删除前先验证：绝对路径、直接位于系统临时目录、本测试前缀。
  assert.ok(path.isAbsolute(WORK), 'WORK 必须是绝对路径')
  assert.equal(path.dirname(path.resolve(WORK)), path.resolve(tmpdir()), 'WORK 必须直接位于系统临时目录下')
  assert.ok(path.basename(WORK).startsWith('topic-binding-provider-test-'), 'WORK 必须是本测试新建目录')
  rmSync(WORK, { recursive: true, force: true })
})

// ── 显式 Python 发现（测试层一次；失败即 fail，⛔ 不静默 skip） ───────────────────
function discoverPython() {
  const attempts = []
  const tryBin = (bin, argv) => {
    if (!path.isAbsolute(bin)) {
      // 裸名字先按 PATH 解析成绝对路径（where/which），不写死任何机器上的解释器位置。
      const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin],
        { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 })
      bin = String(probe.stdout ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)[0] ?? ''
    }
    if (!path.isAbsolute(bin)) return ''
    if (!existsSync(bin) || !statSync(bin).isFile()) return ''
    const probe = spawnSync(bin, argv, { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 })
    attempts.push({ bin, status: probe.status })
    if (probe.status !== 0) return ''
    const found = String(probe.stdout ?? '').trim().split(/\r?\n/).filter(Boolean).at(-1) ?? ''
    return path.isAbsolute(found) && existsSync(found) && statSync(found).isFile() ? found : ''
  }
  const override = process.env.AUTORESEARCH_TEST_PYTHON
  const candidates = override
    ? [[override, ['-c', 'import sys;print(sys.executable)']]]
    : [
        ['python', ['-c', 'import sys;print(sys.executable)']],
        ['py', ['-3', '-c', 'import sys;print(sys.executable)']],
      ]
  for (const [bin, argv] of candidates) {
    const found = tryBin(bin, argv)
    if (found) return found
  }
  throw new Error(`无法发现显式 Python 解释器（测试层发现，失败即 fail）：${JSON.stringify(attempts)}`)
}

const PYTHON = discoverPython()
assert.ok(path.isAbsolute(PYTHON) && existsSync(PYTHON) && statSync(PYTHON).isFile(), '测试必须拿到显式 Python 绝对路径')

// ── 隔离 fake Context：只记录 provide；重复注册按 Cordis 语义抛错（provider 不许吞/覆盖） ──
function makeContext() {
  const provided = new Map()
  const calls = []
  return {
    provided,
    calls,
    provide(serviceName, value) {
      calls.push(serviceName)
      if (provided.has(serviceName)) throw new TypeError(`service "${serviceName}" has been registered`)
      provided.set(serviceName, value)
    },
  }
}

const makeWorkspace = name => {
  const root = path.join(WORK, name)
  mkdirSync(root, { recursive: true })
  return root
}

const insideDb = root => path.join(root, '.autoresearch', 'runtime.sqlite3')

// ═════════════════════════ 1. 注册语义（不读库、不建库、只 provide 一次） ═════════════════════════
test('注册｜合法显式配置只 provide 一次固定服务名；缺库不创建、不预查询', () => {
  const root = makeWorkspace('register-only')
  const databasePath = insideDb(root)
  // 假解释器：文件存在但不可能是可用 Python。若注册期真的 spawn/查询，只能失败；注册成功即证明未查询。
  const fakePython = path.join(WORK, 'fake-python.exe')
  writeFileSync(fakePython, 'not a real interpreter\n', 'utf8')

  const ctx = makeContext()
  const returned = apply(ctx, {
    workspaceRoot: root,
    databasePath,
    pythonExecutable: fakePython,
    // 多余键必须被忽略，⛔ 不参与任何推断。
    sessionId: 'should-be-ignored',
    fallbackDatabasePath: path.join(WORK, 'ignored.sqlite'),
  })

  assert.equal(returned, undefined, 'apply 必须同步返回、不等待任何查询')
  assert.deepEqual(ctx.calls, [SERVICE_NAME], '只允许 provide 一次固定服务名')
  assert.equal(ctx.provided.size, 1)
  const service = ctx.provided.get(SERVICE_NAME)
  assert.ok(service !== null && typeof service === 'object', '服务必须是对象')
  assert.ok(Object.isFrozen(service), '服务对象必须冻结')
  assert.deepEqual(Object.keys(service), ['boundTopics'], '服务只暴露 boundTopics')
  assert.equal(typeof service.boundTopics, 'function')
  // 注册不建库、不建目录。
  assert.equal(existsSync(databasePath), false, '注册时不许创建专题库')
  assert.equal(existsSync(path.dirname(databasePath)), false, '注册时不许创建库所在目录')
})

// ═════════════════════════ 2. 真实调用失败边界（错误类型/码不被 provider 改写） ═════════════════════════
test('负例｜缺库调用真实 boundTopics：保留 TopicBindingReadError(database-missing)，不是空 rows', async () => {
  const root = makeWorkspace('missing-db')
  const ctx = makeContext()
  apply(ctx, { workspaceRoot: root, databasePath: insideDb(root), pythonExecutable: PYTHON })
  const service = ctx.provided.get(SERVICE_NAME)
  await assert.rejects(
    service.boundTopics(root, 'session-x'),
    error => error instanceof TopicBindingReadError
      && error.name === 'TopicBindingReadError'
      && error.code === 'database-missing'
      && error.details !== null && typeof error.details === 'object',
    '缺库必须抛结构化读失败，⛔ 不许静默返回 []',
  )
})

test('负例｜root 与配置 workspaceRoot 不一致：保持 root-mismatch', async () => {
  const root = makeWorkspace('root-match')
  const other = makeWorkspace('root-other')
  const ctx = makeContext()
  apply(ctx, { workspaceRoot: root, databasePath: insideDb(root), pythonExecutable: PYTHON })
  const service = ctx.provided.get(SERVICE_NAME)
  await assert.rejects(
    service.boundTopics(other, 'session-x'),
    error => error instanceof TopicBindingReadError && error.code === 'root-mismatch',
  )
})

// ═════════════════════════ 3. 错误配置：provide 之前失败、0 provide ═════════════════════════
test('负例｜缺参/相对路径/越界/根或解释器缺失/非对象配置：provide 之前抛 reader 原错、0 provide', () => {
  const root = makeWorkspace('bad-configs')
  const good = { workspaceRoot: root, databasePath: insideDb(root), pythonExecutable: PYTHON }
  const cases = [
    ['缺 workspaceRoot', { databasePath: good.databasePath, pythonExecutable: PYTHON }, 'invalid-argument'],
    ['缺 databasePath', { workspaceRoot: root, pythonExecutable: PYTHON }, 'invalid-argument'],
    ['缺 pythonExecutable', { workspaceRoot: root, databasePath: good.databasePath }, 'invalid-argument'],
    ['相对 workspaceRoot', { ...good, workspaceRoot: 'relative/ws' }, 'invalid-argument'],
    ['相对 databasePath', { ...good, databasePath: 'relative/topics.sqlite' }, 'invalid-argument'],
    ['相对 pythonExecutable', { ...good, pythonExecutable: 'relative/python.exe' }, 'invalid-argument'],
    ['库越出 workspace', { ...good, databasePath: path.join(WORK, 'outside.sqlite') }, 'database-outside-workspace'],
    ['workspaceRoot 不存在', { ...good, workspaceRoot: path.join(WORK, 'no-such-workspace') }, 'workspace-root-invalid'],
    ['解释器不存在', { ...good, pythonExecutable: path.join(WORK, 'no-such-python.exe') }, 'python-missing'],
    ['配置为 null', null, 'invalid-argument'],
    ['配置为数组', [], 'invalid-argument'],
    ['配置为字符串', 'C:/somewhere', 'invalid-argument'],
  ]
  for (const [label, config, expectedCode] of cases) {
    const ctx = makeContext()
    assert.throws(
      () => apply(ctx, config),
      error => error instanceof TopicBindingReadError
        && error.code === expectedCode
        && error.name === 'TopicBindingReadError',
      `${label}：必须抛 TopicBindingReadError(code=${expectedCode})`,
    )
    assert.equal(ctx.provided.size, 0, `${label}：provide 之前失败必须 0 provide`)
    assert.deepEqual(ctx.calls, [], `${label}：失败路径一次 provide 都不许调用`)
  }
})

test('负例｜重复注册：沿 ctx.provide 原错误如实抛，不覆盖已有服务', () => {
  const root = makeWorkspace('duplicate')
  const existing = Object.freeze({ boundTopics: () => Promise.resolve([]) })
  const conflict = new TypeError(`service "${SERVICE_NAME}" has been registered`)
  let provideCalls = 0
  const ctx = {
    provided: new Map([[SERVICE_NAME, existing]]),
    provide() { provideCalls += 1; throw conflict },
  }
  assert.throws(
    () => apply(ctx, { workspaceRoot: root, databasePath: insideDb(root), pythonExecutable: PYTHON }),
    error => error === conflict,
    '必须原样抛出 ctx.provide 的错误，⛔ 不包装、不吞掉',
  )
  assert.equal(provideCalls, 1, '只尝试一次 provide')
  assert.equal(ctx.provided.get(SERVICE_NAME), existing, '已有服务不被覆盖')
})

// ═════════════════════════ 4. 合成专题库正例（active / paused 都是当前有效绑定） ═════════════════════════
const FIXTURE_SCRIPT = String.raw`# 合成夹具（⛔ 不是真实专题库）：显式临时根 + 只在夹具进程内替换准入三项。
import json
import sys
from pathlib import Path
from unittest import mock

repo = Path(sys.argv[1])
base = Path(sys.argv[2])
sys.path.insert(0, str(repo))
from kernel.autoresearch.runtime import topics as topics_module
from kernel.autoresearch.runtime.store import Store
from kernel.autoresearch.runtime.topics import Topics

base.mkdir(parents=True, exist_ok=True)
patchers = [
    mock.patch.object(topics_module, 'prepare_admission', return_value=object()),
    mock.patch.object(topics_module, 'check_decision', return_value=None),
    mock.patch.object(topics_module, 'admission_record', return_value={}),
]
for patcher in patchers:
    patcher.start()
try:
    topics = Topics(Store(base / 'topics.sqlite'), workspace_root=str(base))
    alpha = topics.create_topic('alpha', title='合成正例')
    topics.configure_workspace('alpha', alpha['version'], absolute_path=str(base / 'wt-alpha'), branch='b-alpha')
    topics.open_session('alpha', 'session-p', expected_generation=0)
    beta = topics.create_topic('beta', title='合成暂停')
    topics.configure_workspace('beta', beta['version'], absolute_path=str(base / 'wt-beta'), branch='b-beta')
    topics.open_session('beta', 'beta-p', expected_generation=0)
    beta = topics.get_topic('beta')
    topics.set_topic_status('beta', 'paused', beta['version'], session_id='beta-p', generation=1, reason='fixture')
finally:
    for patcher in reversed(patchers):
        patcher.stop()
print(json.dumps({'ok': True, 'database': str(base / 'topics.sqlite')}))
`

function buildFixture() {
  const base = path.join(WORK, 'fixtures')
  mkdirSync(base, { recursive: true })
  const script = path.join(WORK, 'make-fixtures.py')
  writeFileSync(script, FIXTURE_SCRIPT, 'utf8')
  const result = spawnSync(PYTHON, ['-X', 'utf8', '-B', script, REPO_ROOT, base], {
    cwd: REPO_ROOT, encoding: 'utf8', shell: false, windowsHide: true, timeout: 60000,
  })
  assert.equal(result.status, 0, `合成 fixture 脚本失败：stdout=${result.stdout} stderr=${result.stderr}`)
  const summary = JSON.parse(result.stdout.trim())
  assert.equal(summary.ok, true, result.stdout)
  return { base, database: summary.database }
}

test('正例｜合成库：active 与 paused 都算当前有效绑定、别的会话为空（provider 不改 reader 结果）', async () => {
  const fix = buildFixture()
  const ctx = makeContext()
  apply(ctx, { workspaceRoot: fix.base, databasePath: fix.database, pythonExecutable: PYTHON })
  const service = ctx.provided.get(SERVICE_NAME)

  assert.deepEqual(
    await service.boundTopics(fix.base, 'session-p'),
    [{ id: 'alpha', generation: 1, session_id: 'session-p' }],
  )
  // leader/session 两端按去掉一个 `session-` 前缀精确比较：'p' 与 'session-p' 等价。
  assert.deepEqual((await service.boundTopics(fix.base, 'p')).map(row => row.id), ['alpha'])
  // paused 也是当前有效绑定（§15.10.1 第 2 条）。
  assert.deepEqual((await service.boundTopics(fix.base, 'beta-p')).map(row => row.id), ['beta'])
  // 精确匹配：别的会话返回空数组，不是「意外命中」。
  assert.deepEqual(await service.boundTopics(fix.base, 'session-someone-else'), [])
})
