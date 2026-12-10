// GENERATED-BY: DSH subagent（binding-round5 离线接缝测试，2026-12-07）
// LAST-EDIT: 2026-12-09（topic-binding-fixture-sync-round27）夹具跟上 API：`Topics.open_session` 现要求
//            显式 `workspace_root` 并过准入，夹具改为「显式临时根 + 只在夹具进程内 patch 准入三项」，
//            ⛔ 不改产品代码、⛔ 不加测试开关、⛔ 不移除任何生产 gate。读取器与断言未变。
// PURPOSE: 证明 `kernel/hosts/dsh/tools/topic-binding.mjs`：
//   1) 真实启动**显式解释器**（一次发现并记录证据）按固定 argv 查合成专题库，正反例都对；
//   2) 失败抛结构化 code（缺库/坏库/越界/root 不匹配），不静默 fallback 旧默认路径；
//   3) 把合成 bridge（`export const boundTopics = createTopicBindingReader(config)`）交给**真实 stagePortableObserver**，
//      经真实 apply + notifyQuestion（⛔ 不注入 dependencies.boundTopics）得到：空表 ⇒ topic-unbound、
//      缺库 ⇒ binding-read-failed、有绑定 ⇒ 越过后才报 observer-unavailable（证明行真的读到了）。
// ORIGIN: kernel/hosts/dsh/tools/topic-binding.mjs；kernel/autoresearch/topic_binding.py；
//          kernel/hosts/dsh/tools/stage-portable-observer.mjs 与其测试里的假池/假宿主/假 agent 形状。
// CUMULATIVE-DELTA: 首版 → round27 夹具同步。`Topics.open_session` 自 topic-entry-round14 起必须拿到显式
//          `workspace_root`（缺根 `WorkspaceRootRequired`，⛔ 无 bypass）；本文件只回归**只读绑定读取**，
//          所以夹具按 `tests/test_topic_binding.py` 的 setUp 同形：给临时根 + 只 patch
//          `prepare_admission/check_decision/admission_record` 三项（仅隔离读取测试）。
//          ⛔ 这里跑通**不是**准入验收证据（准入由 `tests/test_topic_admission_entry.py` 覆盖）。
// 边界: 纯离线。解释器：env `AUTORESEARCH_TEST_PYTHON`（显式绝对路径）优先，否则用
//       `spawnSync('python', ['-c','import sys;print(sys.executable)'], {shell:false})` 发现一次（失败即 fail，不 skip）；
//       产品 reader 仍只接受显式绝对配置，⛔ 无 fallback。库全是 os.tmpdir() 里的**合成库**（由 Python fixture 脚本用
//       公共 Store/Topics 写入）；⛔ 不打开真实专题库、⛔ 不读 profile、⛔ 不联网、⛔ 不调真实模型/飞书、⛔ 不改 goal。
//       夹具隔离: 合成库的 `Topics(...)` 必须给**显式临时根**；准入三项只在夹具 Python 进程内用替身，
//       ⛔ 生产无开关、⛔ 不是准入验收；夹具自检「缺根仍被产品拒绝」以证明生产 gate 没被移除。
//       spawn 用 trap（观察者的通知 spawn 一次都不许真发）；repair 通道是计调用 trap，不真派修。
// 运行: node kernel/hosts/dsh/tools/topic-binding.test.mjs

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { createTopicBindingReader, REPO_ROOT } from './topic-binding.mjs'
import { stagePortableObserver, OUTPUT_FILES } from './stage-portable-observer.mjs'

const TOOLS = path.dirname(fileURLToPath(import.meta.url))
const WORK = mkdtempSync(path.join(tmpdir(), 'topic-binding-test-'))
const MARK = '（合成夹具，⛔ 非真实专题库）'

after(() => {
  // 删除前先验证绝对路径且只删本测试新建的目录。
  assert.ok(path.isAbsolute(WORK), 'WORK 必须是绝对路径')
  assert.equal(path.dirname(path.resolve(WORK)), path.resolve(tmpdir()), 'WORK 必须直接位于系统临时目录下')
  assert.ok(path.basename(WORK).startsWith('topic-binding-test-'), 'WORK 必须是本测试新建目录')
  rmSync(WORK, { recursive: true, force: true })
})

const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')

// ── 显式 Python 发现：一次，记录证据，失败即 fail（⛔ 不静默 skip） ───────────────
function discoverPython() {
  const override = process.env.AUTORESEARCH_TEST_PYTHON
  const attempts = []
  const candidates = override ? [{ bin: override, argv: ['-c', 'import sys;print(sys.executable)'], source: 'env:AUTORESEARCH_TEST_PYTHON' }] : []
  if (!override) {
    candidates.push({ bin: 'python', argv: ['-c', 'import sys;print(sys.executable)'], source: 'PATH:python' })
    candidates.push({ bin: 'py', argv: ['-3', '-c', 'import sys;print(sys.executable)'], source: 'PATH:py -3' })
  }
  for (const candidate of candidates) {
    if (!path.isAbsolute(candidate.bin) && override) {
      attempts.push({ source: candidate.source, error: 'AUTORESEARCH_TEST_PYTHON 不是绝对路径' })
      continue
    }
    const found = spawnSync(candidate.bin, candidate.argv, { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 })
    attempts.push({ source: candidate.source, bin: candidate.bin, status: found.status, error: found.error?.message ?? '' })
    if (found.status !== 0) continue
    const executable = String(found.stdout ?? '').trim().split(/\r?\n/).filter(Boolean).at(-1) ?? ''
    if (!path.isAbsolute(executable) || !existsSync(executable) || !statSync(executable).isFile()) continue
    const version = spawnSync(executable, ['-c', 'import sys,sqlite3;print(sys.version.split()[0], sqlite3.sqlite_version)'], { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 })
    return {
      executable,
      source: candidate.source,
      version: String(version.stdout ?? '').trim(),
      attempts,
    }
  }
  throw new Error(`无法发现显式 Python 解释器（测试层发现，失败即 fail）：${JSON.stringify(attempts)}`)
}

const PYTHON = discoverPython()
console.log(`[python-discovery] ${JSON.stringify(PYTHON)}`)
assert.ok(path.isAbsolute(PYTHON.executable) && existsSync(PYTHON.executable) && statSync(PYTHON.executable).isFile(),
  '测试必须拿到显式 Python 绝对路径')

// ── fixture：用公共 Store/Topics 在合成库上建真实 schema 与行（fixture 写入） ──────
// ⚠️ `Topics.open_session` 现在**必须**拿到显式 `workspace_root`（缺根即 `WorkspaceRootRequired`，
//    产品无 bypass）。本文件只回归**只读绑定读取**，所以合成夹具给一个显式临时根，并且只在夹具
//    Python 进程内 patch 准入三项（`prepare_admission/check_decision/admission_record`）——
//    与 `tests/test_topic_binding.py` 的 setUp 同形。⛔ 生产没有测试开关；⛔ 夹具跑通**不等于**准入通过
//    （准入由 `tests/test_topic_admission_entry.py` 覆盖）。夹具还自检「缺根仍被产品拒绝」。
const FIXTURE_SCRIPT = String.raw`# 合成夹具（⛔ 不是真实专题库）：用公共 Store/Topics 建 schema 与行。
import json
import sys
from pathlib import Path
from unittest import mock

repo = Path(sys.argv[1])
base = Path(sys.argv[2])
sys.path.insert(0, str(repo))
from kernel.autoresearch.runtime import topics as topics_module
from kernel.autoresearch.runtime.store import Store
from kernel.autoresearch.runtime.topics import Topics, WorkspaceRootRequired


def build(workspace_root, directory, with_rows, filename='topics.sqlite'):
    """显式临时根 + 真实 schema 的合成库；准入三项只在**本夹具进程**里用替身。"""
    workspace_root.mkdir(parents=True, exist_ok=True)
    directory.mkdir(parents=True, exist_ok=True)
    db = directory / filename
    patchers = [
        mock.patch.object(topics_module, 'prepare_admission', return_value=object()),
        mock.patch.object(topics_module, 'check_decision', return_value=None),
        mock.patch.object(topics_module, 'admission_record', return_value={}),
    ]
    for patcher in patchers:
        patcher.start()
    try:
        topics = Topics(Store(db), workspace_root=str(workspace_root))
        if with_rows:
            topic = topics.create_topic('alpha', title='合成正例')
            topics.configure_workspace('alpha', topic['version'], absolute_path=str(workspace_root / 'wt-alpha'), branch='b-alpha')
            topics.open_session('alpha', 'session-p', expected_generation=0)
            beta = topics.create_topic('beta', title='合成暂停')
            topics.configure_workspace('beta', beta['version'], absolute_path=str(workspace_root / 'wt-beta'), branch='b-beta')
            topics.open_session('beta', 'beta-p', expected_generation=0)
            beta = topics.get_topic('beta')
            topics.set_topic_status('beta', 'paused', beta['version'], session_id='beta-p', generation=1, reason='fixture')
    finally:
        for patcher in reversed(patchers):
            patcher.stop()
    return db


# 自检：产品侧缺根仍必须结构化拒绝 —— 证明这里没有移除生产 gate，只是给夹具补了显式根。
probe_dir = base / 'gate-probe'
probe_dir.mkdir(parents=True, exist_ok=True)
try:
    Topics(Store(probe_dir / 'probe.sqlite')).open_session('probe', 'probe-s', expected_generation=0)
except WorkspaceRootRequired:
    gate_intact = True
else:
    gate_intact = False

# direct：库就在根顶层；workspace_root == 库所在目录（与读取器配置逐字一致）。
valid = build(base / 'direct' / 'valid', base / 'direct' / 'valid', True)
empty = build(base / 'direct' / 'empty', base / 'direct' / 'empty', False)
bad_dir = base / 'direct' / 'bad'
bad_dir.mkdir(parents=True)
bad = bad_dir / 'garbage.sqlite'
bad.write_bytes(b'not a sqlite database at all')
# stage 用真实公开相对布局：<workspace>/.autoresearch/runtime.sqlite3（仍全在 os.tmpdir() 合成）。
# 这里 workspace_root 是**工作区**（.autoresearch 的父目录），与 stage/reader 的 scopeRoot 一致。
build(base / 'scopes' / 'valid', base / 'scopes' / 'valid' / '.autoresearch', True, 'runtime.sqlite3')
build(base / 'scopes' / 'empty', base / 'scopes' / 'empty' / '.autoresearch', False, 'runtime.sqlite3')
(base / 'scopes' / 'missing' / '.autoresearch').mkdir(parents=True)
# 自述：admission_isolation=patched-test-only —— 准入三项只在夹具进程内被替身，⛔ 不是「准入通过」的凭据。
print(json.dumps({'ok': True, 'admission_isolation': 'patched-test-only', 'gate_intact': gate_intact,
                  'valid': str(valid), 'empty': str(empty), 'bad': str(bad)}))
`

function buildFixtures() {
  const base = path.join(WORK, 'fixtures')
  mkdirSync(base, { recursive: true })
  const script = path.join(WORK, 'make-fixtures.py')
  writeFileSync(script, `# ${MARK}\n${FIXTURE_SCRIPT}`, 'utf8')
  const result = spawnSync(PYTHON.executable, ['-X', 'utf8', '-B', script, REPO_ROOT, base], {
    cwd: REPO_ROOT, encoding: 'utf8', shell: false, windowsHide: true, timeout: 60000,
  })
  assert.equal(result.status, 0, `合成 fixture 脚本失败：stdout=${result.stdout} stderr=${result.stderr}`)
  const summary = JSON.parse(result.stdout.trim())
  assert.equal(summary.ok, true, result.stdout)
  // 夹具自述：准入三项只在夹具进程内被替身（⛔ 不是「准入通过」）；产品缺根 gate 必须仍然在。
  assert.equal(summary.admission_isolation, 'patched-test-only', `夹具必须声明准入隔离：${result.stdout}`)
  assert.equal(summary.gate_intact, true, `产品缺根仍必须结构化拒绝（WorkspaceRootRequired）：${result.stdout}`)
  return { base, ...summary }
}

const FIX = buildFixtures()
const SCOPE = {
  valid: path.join(FIX.base, 'scopes', 'valid'),
  empty: path.join(FIX.base, 'scopes', 'empty'),
  missing: path.join(FIX.base, 'scopes', 'missing'),
}

// ── 形状复用的假宿主/假池/假 agent（与 stage 测试同形；⛔ 不跑真模型/通知/goal） ────
function fakeAgent(cwd) {
  return {
    id: 'p', appended: [], followups: [],
    session: {
      id: 'p', header: { id: 'p', cwd },
      requestHeader: () => ({ config: { provider: 'fake', model: 'model' } }),
      append: () => { /* 记录可见消息，不落盘 */ },
      snapshotEvents: () => [],
    },
    followup(message) { this.followups.push(message) },
  }
}

function fakePool() {
  const runs = []
  const entries = new Map()
  const durable = new Map()
  return {
    runs,
    pool: {
      entries, durable, pendingStops: new Map(), runs,
      retain: async () => {}, reset: async () => {},
      isInternalMessage: message => message?.source?.kind === 'subagent-settled',
      park: async () => ({ parked: false, reason: 'missing' }),
      restore: () => ({ restored: true }),
      dispose: async () => ({ confirmed: [], unconfirmed: [], settled: [] }),
      run: async args => { runs.push(args); return { sessionId: 'child-observer', turn: runs.length, fresh: false, output: '' } },
    },
  }
}

function handoffFixture(mod, { agent }) {
  const provided = new Map()
  const effects = []
  const goalCalls = []
  const repairSubmits = []
  const { pool } = fakePool()
  const runtime = {
    logger: { warn() {}, info() {} },
    on() { return () => {} },
    provide(name, value) { provided.set(name, value) },
    effect(fn) { effects.push(fn); return () => {} },
    get(name) {
      // 修复服务只给计调用的 trap（⛔ 不是真服务）；通知通道一律不给。
      if (name === 'frameworkRepair') return { submit: input => { repairSubmits.push(input); return Promise.resolve({ requestId: 'trap-repair', status: 'experimental' }) } }
      if (name === 'notifier' || name === 'feishu') return undefined
      return provided.get(name)
    },
    agents: { get: id => (id === agent.id ? agent : undefined) },
    goals: {
      get: () => undefined,
      disarm: () => goalCalls.push('disarm'), pause: () => goalCalls.push('pause'),
      resume: () => goalCalls.push('resume'), block: () => goalCalls.push('block'),
    },
  }
  const applied = mod.apply(runtime, { enabled: true, timeoutMs: 200, maxTokens: 1000, identityPath: '', diagnosticsPath: '' }, { createContinuationPool: async () => pool })
  return {
    applied, provided, effects, goalCalls, repairSubmits, pool, runtime, agent,
    dispose: async () => {
      for (const factory of [...effects].reverse()) {
        const cleanup = factory()
        if (typeof cleanup === 'function') await cleanup()
      }
    },
  }
}

const hookQuestion = (id = 'pick') => ({ id, question: `请选择 ${id} 的执行方式`, header: `标题 ${id}`, options: [{ label: `${id}-a` }, { label: `${id}-b` }] })
const hookRequest = questions => ({ questions, signal: new AbortController().signal })

function bridgeText({ workspaceRoot, databasePath }) {
  return [
    '// 合成 binding 桥（本机临时夹具，⛔ 不是可分发安装包）：只把显式 reader 接到观察者要的 boundTopics 形状。',
    `import { createTopicBindingReader } from ${JSON.stringify(pathToFileURL(path.join(TOOLS, 'topic-binding.mjs')).href)}`,
    'export const boundTopics = createTopicBindingReader({',
    `  workspaceRoot: ${JSON.stringify(workspaceRoot)},`,
    `  databasePath: ${JSON.stringify(databasePath)},`,
    `  pythonExecutable: ${JSON.stringify(PYTHON.executable)},`,
    '})',
    '',
  ].join('\n')
}

function writeMaterials() {
  const materialRoot = path.join(WORK, 'materials')
  mkdirSync(path.join(materialRoot, 'policy'), { recursive: true })
  writeFileSync(path.join(materialRoot, 'policy', 'EXPECTATIONS.md'), `# 合成预期表\n${MARK}\n`, 'utf8')
  writeFileSync(path.join(materialRoot, 'policy', 'RULES.md'), `# 合成规则\n${MARK}\n`, 'utf8')
  return { materialRoot, sourceFiles: { expectations: path.join('policy', 'EXPECTATIONS.md'), rules: path.join('policy', 'RULES.md') } }
}

async function stageCase(name) {
  const materials = writeMaterials()
  const scopeRoot = SCOPE[name]
  const databasePath = path.join(scopeRoot, '.autoresearch', 'runtime.sqlite3')
  const bridge = path.join(WORK, 'bridges', `${name}.mjs`)
  mkdirSync(path.dirname(bridge), { recursive: true })
  writeFileSync(bridge, bridgeText({ workspaceRoot: scopeRoot, databasePath }), 'utf8')
  const outputDir = path.join(WORK, 'staged', name)
  mkdirSync(path.dirname(outputDir), { recursive: true })
  stagePortableObserver({
    outputDir,
    scopeRoot,
    materialRoot: materials.materialRoot,
    sourceFiles: materials.sourceFiles,
    bindingModule: bridge,
  })
  const mod = await import(pathToFileURL(path.join(outputDir, OUTPUT_FILES.observer)).href)
  const agent = fakeAgent(scopeRoot)
  agent.session.header.parentSession = undefined
  const spawns = []
  mod.__setObserverSpawn((bin, argv) => { spawns.push({ bin, argv }); return { on() {}, unref() {} } })
  mod.__resetObserverNotifyThrottle()
  const fixture = handoffFixture(mod, { agent })
  await fixture.applied
  const service = fixture.provided.get('goalObserver')
  assert.ok(service && typeof service.notifyQuestion === 'function', 'apply 必须提供 goalObserver.notifyQuestion')
  return { mod, bridge, outputDir, fixture, service, spawns, databasePath }
}

// ═════════════════════════ 1. 直接读合成库：正反例 ═════════════════════════
test('正例｜显式 Python 真实查合成库：精确会话命中、前缀等价、空表为空、不写库', async () => {
  const reader = createTopicBindingReader({
    workspaceRoot: path.join(FIX.base, 'direct', 'valid'),
    databasePath: FIX.valid,
    pythonExecutable: PYTHON.executable,
  })
  const root = path.join(FIX.base, 'direct', 'valid')
  const before = sha(FIX.valid)
  const rows = await reader(root, 'session-p')
  assert.deepEqual(rows, [{ id: 'alpha', generation: 1, session_id: 'session-p' }], JSON.stringify(rows))
  // leader/session 两端都按去掉一个 session- 前缀精确比较：'p' 与 'session-p' 等价。
  assert.deepEqual(await reader(root, 'p'), rows)
  // 暂停专题也是当前有效绑定。
  assert.deepEqual((await reader(root, 'beta-p')).map(row => row.id), ['beta'])
  // 精确匹配：别的会话不是空库的「意外命中」。
  assert.deepEqual(await reader(root, 'session-someone-else'), [])
  assert.equal(sha(FIX.valid), before, '只读查询不许改合成库字节')

  const emptyReader = createTopicBindingReader({
    workspaceRoot: path.join(FIX.base, 'direct', 'empty'),
    databasePath: FIX.empty,
    pythonExecutable: PYTHON.executable,
  })
  assert.deepEqual(await emptyReader(path.join(FIX.base, 'direct', 'empty'), 'session-p'), [], '空表应返回空 rows')
})

test('负例｜缺库/坏库/越界/root 不匹配/解释器缺失：抛结构化 code（⛔ 不静默 fallback）', async () => {
  const root = path.join(FIX.base, 'scopes', 'missing')
  const reader = createTopicBindingReader({
    workspaceRoot: root,
    databasePath: path.join(root, '.autoresearch', 'runtime.sqlite3'),
    pythonExecutable: PYTHON.executable,
  })
  await assert.rejects(reader(root, 'p'), error => error instanceof Error && error.code === 'database-missing', '缺库必须 database-missing')

  const validRoot = path.join(FIX.base, 'direct', 'valid')
  // 坏库的 workspaceRoot 必须是它自己所在目录（否则先报越界，测不到坏库判据）。
  const badRoot = path.dirname(FIX.bad)
  const badReader = createTopicBindingReader({ workspaceRoot: badRoot, databasePath: FIX.bad, pythonExecutable: PYTHON.executable })
  await assert.rejects(badReader(badRoot, 'p'), error => error.code === 'database-not-sqlite', '坏库必须 database-not-sqlite')

  const validReader = createTopicBindingReader({ workspaceRoot: validRoot, databasePath: FIX.valid, pythonExecutable: PYTHON.executable })
  await assert.rejects(validReader(path.join(FIX.base, 'direct', 'empty'), 'p'), error => error.code === 'root-mismatch', 'root 必须 canonical 匹配配置')

  assert.throws(() => createTopicBindingReader({ workspaceRoot: validRoot, databasePath: FIX.valid, pythonExecutable: 'relative/python.exe' }), error => error.code === 'invalid-argument')
  assert.throws(() => createTopicBindingReader({ workspaceRoot: 'relative/root', databasePath: FIX.valid, pythonExecutable: PYTHON.executable }), error => error.code === 'invalid-argument')
  assert.throws(() => createTopicBindingReader({ workspaceRoot: validRoot, databasePath: path.join(FIX.base, 'outside.sqlite'), pythonExecutable: PYTHON.executable }), error => error.code === 'database-outside-workspace')
  assert.throws(() => createTopicBindingReader({ workspaceRoot: validRoot, databasePath: FIX.valid, pythonExecutable: path.join(WORK, 'no-such-python.exe') }), error => error.code === 'python-missing')
  // 产品 reader 只接受显式绝对路径：⛔ 无 cwd 推断、⛔ 无旧默认库位置 fallback。
  assert.throws(() => createTopicBindingReader({ databasePath: FIX.valid, pythonExecutable: PYTHON.executable }), error => error.code === 'invalid-argument')
})

// ── 受控本地子进程夹具：用 PYTHONPATH 里的 sitecustomize 覆盖解释器“实际输出”，
//    只在本测试进程内生效；⛔ 不给产品加任何可执行任意 argv/脚本的接口。 ─────────
async function withSitecustomize(lines, task) {
  const stub = path.join(WORK, `site-${(seqForStub += 1)}`)
  mkdirSync(stub, { recursive: true })
  writeFileSync(path.join(stub, 'sitecustomize.py'), [...lines, ''].join('\n'), 'utf8')
  const previous = process.env.PYTHONPATH
  process.env.PYTHONPATH = previous ? `${stub}${path.delimiter}${previous}` : stub
  try {
    return await task()
  } finally {
    if (previous === undefined) delete process.env.PYTHONPATH
    else process.env.PYTHONPATH = previous
  }
}
let seqForStub = 0

test('负例｜非零退出码即使 stdout 恰好是 ok:true 也抛 python-exit-failed', async () => {
  const root = path.join(FIX.base, 'direct', 'valid')
  const reader = createTopicBindingReader({ workspaceRoot: root, databasePath: FIX.valid, pythonExecutable: PYTHON.executable })
  await withSitecustomize([
    'import json, os, sys',
    'sys.stdout.write(json.dumps({"ok": True, "rows": [{"id": "alpha", "generation": 1, "session_id": "session-p"}]}) + chr(10))',
    'sys.stdout.flush()',
    'os._exit(7)',
  ], async () => {
    await assert.rejects(
      reader(root, 'session-p'),
      error => error.code === 'python-exit-failed' && /exit=7/.test(error.message),
      '非零退出不能拿合法 ok:true 掩掉',
    )
  })
})

test('负例｜rows 结构不合法：超安全整数 generation / 尾随换行 id ⇒ invalid-rows', async () => {
  const root = path.join(FIX.base, 'direct', 'valid')
  const reader = createTopicBindingReader({ workspaceRoot: root, databasePath: FIX.valid, pythonExecutable: PYTHON.executable })
  await withSitecustomize([
    'import json, os, sys',
    'sys.stdout.write(json.dumps({"ok": True, "rows": [{"id": "alpha", "generation": 9007199254740992, "session_id": "session-p"}]}) + chr(10))',
    'sys.stdout.flush()',
    'os._exit(0)',
  ], async () => {
    await assert.rejects(reader(root, 'session-p'), error => error.code === 'invalid-rows', '2^53 已超安全整数，不能当合法 generation')
  })
  await withSitecustomize([
    'import json, os, sys',
    'sys.stdout.write(json.dumps({"ok": True, "rows": [{"id": "alpha\\n", "generation": 1, "session_id": "session-p"}]}) + chr(10))',
    'sys.stdout.flush()',
    'os._exit(0)',
  ], async () => {
    await assert.rejects(reader(root, 'session-p'), error => error.code === 'invalid-rows', 'id 尾随换行必须拒绝')
  })
  // JS 的 `$` 也允许在 U+2028 前结束：必须按整串匹配拒绝。
  await withSitecustomize([
    'import json, os, sys',
    'sys.stdout.write(json.dumps({"ok": True, "rows": [{"id": "alpha" + chr(0x2028), "generation": 1, "session_id": "session-p"}]}) + chr(10))',
    'sys.stdout.flush()',
    'os._exit(0)',
  ], async () => {
    await assert.rejects(reader(root, 'session-p'), error => error.code === 'invalid-rows', 'id 尾随 U+2028 必须拒绝')
  })
})

// ═════════════════════════ 2. 真实 stage + apply + notifyQuestion 接线 ═════════════════════════
test('正例｜真实 stage + apply + notifyQuestion：空表 ⇒ topic-unbound（不注入 dependencies.boundTopics）', async () => {
  const staged = await stageCase('empty')
  try {
    const receipt = await staged.service.notifyQuestion(staged.fixture.agent, hookRequest([hookQuestion('empty')]))
    assert.equal(receipt.ok, false)
    assert.equal(receipt.error.step, 'topic-unbound', JSON.stringify(receipt.error))
    assert.equal(receipt.error.silent, true)
    assert.deepEqual(staged.spawns, [], '⛔ 静默路径不许 spawn（真发一次都不行）')
    assert.deepEqual(staged.fixture.repairSubmits, [], '⛔ 静默路径不许派修')
    assert.equal(staged.fixture.pool.runs.length, 0, '⛔ 未绑定不许跑观察者')
    assert.deepEqual(staged.fixture.goalCalls, [], '⛔ 不许改真实 goal')
    await staged.fixture.dispose()
  } finally {
    assert.deepEqual(staged.fixture.goalCalls, [])
  }
})

test('负例｜真实 stage + apply + notifyQuestion：缺库 ⇒ binding-read-failed（不是 topic-unbound）', async () => {
  const staged = await stageCase('missing')
  try {
    const receipt = await staged.service.notifyQuestion(staged.fixture.agent, hookRequest([hookQuestion('missing')]))
    assert.equal(receipt.ok, false)
    assert.equal(receipt.error.step, 'binding-read-failed', JSON.stringify(receipt.error))
    assert.notEqual(receipt.error.step, 'topic-unbound')
    assert.match(receipt.error.reason, /不存在|missing|database/i)
    assert.deepEqual(staged.spawns, [], '⛔ 读不到绑定不许发通知')
    assert.deepEqual(staged.fixture.repairSubmits, [], '⛔ 静默早退不许派修')
    assert.equal(staged.fixture.pool.runs.length, 0, '⛔ 读不到绑定不许跑观察者')
    assert.deepEqual(staged.fixture.goalCalls, [])
    await staged.fixture.dispose()
  } finally {
    assert.deepEqual(staged.fixture.goalCalls, [])
  }
})

test('正例｜真实 stage + apply + notifyQuestion：有绑定行 ⇒ 越过后才报 observer-unavailable（证明行真读到）', async () => {
  const staged = await stageCase('valid')
  try {
    // 先直接证明同一 scope 里的合成库对观察者会话 'p'（库里是 'session-p'）有绑定。
    const direct = createTopicBindingReader({
      workspaceRoot: SCOPE.valid,
      databasePath: staged.databasePath,
      pythonExecutable: PYTHON.executable,
    })
    assert.deepEqual((await direct(SCOPE.valid, 'p')).map(row => row.id), ['alpha'])

    const receipt = await staged.service.notifyQuestion(staged.fixture.agent, hookRequest([hookQuestion('valid')]))
    assert.equal(receipt.ok, false)
    assert.equal(receipt.error.step, 'observer-unavailable', JSON.stringify(receipt.error))
    assert.notEqual(receipt.error.step, 'topic-unbound')
    assert.notEqual(receipt.error.step, 'binding-read-failed')
    assert.equal(receipt.topicId, 'alpha', '行真的读到了：topicId 来自绑定查询')
    assert.equal(receipt.generation, 1)
    assert.deepEqual(staged.spawns, [], '⛔ 观察者不可用时不许发通知')
    assert.equal(staged.fixture.pool.runs.length, 0, '⛔ 不新建观察者、不跑模型')
    assert.deepEqual(staged.fixture.goalCalls, [], '⛔ 不许改真实 goal')
    // 非 silent 的「观察者不可用」走同一处收口：一次派修（trap 计数，不真派修）。
    assert.equal(staged.fixture.repairSubmits.length, 1, 'observer-unavailable 必须如实报修一次（trap）')
    const repairInput = staged.fixture.repairSubmits[0].input
    assert.equal(repairInput.scope, 'goal-observer:question-handoff:session-p')
    assert.equal(repairInput.capability, 'framework-defect')
    assert.match(repairInput.original_operation, /专题 alpha/)
    await staged.fixture.dispose()
  } finally {
    assert.deepEqual(staged.fixture.goalCalls, [])
  }
})
