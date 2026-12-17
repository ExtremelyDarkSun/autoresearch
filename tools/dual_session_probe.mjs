// GENERATED-BY: DSH subagent（双会话隔离探针；离线，不派工）
// LAST-EDIT: 2026-12-17 合成绑定下验证首审、续接与卸载；无真实审计。此前：2026-12-16；由 tools/dual_session_probe.test.mjs 改为显式独立探针 tools/dual_session_probe.mjs（避免被 node --test 自动发现）：补用法说明、无 SDK 明确失败、报告路径安全校验，并合并重复的 SDK 包扫描；原有 87 项检查与报告 schema 保持不变。
// PURPOSE: 只用合成临时工作区、隔离 profile 与离线 LlmAdapter，在真实 DSH Loader 同一宿主内验证研究会话与独立维护会话（cwd=框架根）隔离；不联网、不调用真实模型、不写真实 profile、不使用真实会话身份、不改权限。显式运行，需完整 DSH 实体 SDK；缺 SDK 时 status=fail 且退出码非 0，不报 pass。
// ORIGIN: tools/probe_kaggle_host.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs、controls.mjs、switches.mjs、kernel/hosts/dsh/tools/topic-binding.mjs、DSH app-boot/Loader/AgentLoop/ToolRuntime。
// CUMULATIVE-DELTA: 首版；2026-12-16 改为显式 .mjs 探针（不自动发现），补用法说明、报告路径安全检查与包发现去重。
//
// 运行（离线、显式；需要完整 DSH 实体 SDK，不会由 node --test 自动发现）:
//   node tools/dual_session_probe.mjs --runtime-root <DSH_SDK_ROOT> --python <python> --out <隔离输出父目录> --report <报告.json>
// 也可用环境变量 AUTORESEARCH_DSH_ROOT / KAGGLE_DSH_SDK_ROOT / DSH_SDK_ROOT 指定 SDK 根。
// 写入只发生在 --out 下的新临时目录和 --report 指定文件（默认 out 为系统临时目录）；缺 SDK 或任一检查失败时退出码为 1。
import fs from 'node:fs/promises'
import fss from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'

const SCHEMA = 'dual-session-probe/v1'
const COMPONENTS = Object.freeze([
  'self-repair', 'goal-observer', 'tool-catalog', 'communication',
  'framework-repair', 'plan-author', 'status-review', 'work-round',
])
const RESEARCH_TOOLS = Object.freeze([
  'framework_repair', 'propose_experiment_plan', 'request_plan_audit', 'self_repair', 'submit_topic_report',
  'tool_catalog_gap', 'tool_catalog_scaffold', 'work_round',
])
const CONTROLS_TOOL = 'workspace_plugins'
const EXPECTED_TOOLS = Object.freeze([...RESEARCH_TOOLS, CONTROLS_TOOL].sort())
const REQUIRED_PACKAGE_DIRS = Object.freeze({
  '@deepseek-ai/dsh-tools': 'packages/core/tools',
  '@deepseek-ai/dsh-agent': 'packages/core/agent',
  '@deepseek-ai/dsh-scope': 'packages/core/scope',
  '@deepseek-ai/dsh-subagent': 'packages/subagent/subagent',
  '@deepseek-ai/dsh-sandbox-policy': 'packages/sandbox/sandbox-policy',
  '@deepseek-ai/dsh-atomic-write': 'packages/util/atomic-write',
  '@deepseek-ai/dsh-app-boot': 'packages/boot/app-boot',
  '@deepseek-ai/dsh-compaction-basic': 'packages/compaction/compaction-basic',
})
const SDK_ENV_FIELDS = Object.freeze(['AUTORESEARCH_DSH_ROOT', 'KAGGLE_DSH_SDK_ROOT', 'DSH_SDK_ROOT'])

function option(name) {
  const argv = process.argv.slice(1)
  const prefix = `--${name}=`
  const eq = argv.find(arg => arg.startsWith(prefix))
  if (eq !== undefined) return eq.slice(prefix.length)
  const index = argv.indexOf(`--${name}`)
  return index >= 0 ? argv[index + 1] : undefined
}

function resolveRuntimeRoot() {
  const explicit = option('runtime-root')
  if (explicit) return { root: explicit, source: '--runtime-root' }
  for (const key of SDK_ENV_FIELDS) if (process.env[key]) return { root: process.env[key], source: key }
  throw new Error('缺少 DSH 实体 SDK 根：传 --runtime-root <dir> 或设置 AUTORESEARCH_DSH_ROOT / KAGGLE_DSH_SDK_ROOT / DSH_SDK_ROOT')
}

const sha256 = value => createHash('sha256').update(value).digest('hex')
const canon = value => {
  const resolved = path.resolve(String(value))
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}
const within = (root, child) => {
  const rel = path.relative(canon(root), canon(child))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}
function assertSafeTarget(target, { repoRoot, runtimeRoot, protectedRoots, label }) {
  if (within(repoRoot, target)) throw new Error(`拒绝把${label}写进框架仓库：${target}`)
  if (within(runtimeRoot, target)) throw new Error(`拒绝把${label}写进 DSH 部署路径：${target}`)
  for (const root of protectedRoots) if (within(root, target)) throw new Error(`拒绝把${label}写进真实配置路径：${target}`)
  if (target.split(path.sep).some(part => part === '.dsh' || part.startsWith('profiles'))) {
    throw new Error(`拒绝把${label}写进 profile 路径：${target}`)
  }
}
const serviceNameFor = root => 'workspaceHost_' + sha256(path.resolve(root).replaceAll('\\', '/').toLowerCase()).slice(0, 16)

async function resolveThroughExisting(target) {
  const missing = []
  let current = path.resolve(target)
  while (!fss.existsSync(current)) {
    missing.push(path.basename(current))
    const parent = path.dirname(current)
    if (parent === current) return path.resolve(target)
    current = parent
  }
  const real = await fs.realpath(current)
  return missing.length ? path.join(real, ...missing.reverse()) : real
}

function runSync(argv, options = {}) {
  const result = spawnSync(argv[0], argv.slice(1), {
    cwd: options.cwd, env: options.env, encoding: 'utf8',
    timeout: options.timeout ?? 120000, shell: false, windowsHide: true,
  })
  if (result.error) throw result.error
  return result
}

function resolvePython(explicit) {
  const candidates = []
  if (explicit) candidates.push(explicit)
  if (process.env.PYTHON) candidates.push(process.env.PYTHON)
  for (const name of (process.platform === 'win32' ? ['python.exe', 'python', 'py'] : ['python3', 'python'])) candidates.push(name)
  for (const candidate of candidates) {
    const isPath = path.isAbsolute(candidate)
    if (isPath && !fss.existsSync(candidate)) continue
    const result = runSync([candidate, '-c', 'import sys; print(sys.executable)'], { timeout: 15000 })
    if (result.status === 0) {
      const actual = result.stdout.trim()
      if (actual && fss.existsSync(actual)) return fss.realpathSync(actual)
    }
  }
  throw new Error('找不到可执行的 Python（可用 --python 指定绝对路径）。')
}

async function loadRuntimeModules(runtimeRoot) {
  const url = (...parts) => pathToFileURL(path.join(runtimeRoot, ...parts)).href
  const cordis = await import(url('vendor', 'cordis', 'lib', 'index.js'))
  const Loader = (await import(url('vendor', 'loader', 'lib', 'index.js'))).default
  const appBoot = await import(url('packages', 'boot', 'app-boot', 'lib', 'index.js'))
  const testkit = await import(url('packages', 'test-support', 'agent-loop-testkit', 'lib', 'index.js'))
  const Loop = (await import(url('packages', 'core', 'agent-loop', 'lib', 'index.js'))).default
  const Persistence = (await import(url('packages', 'session', 'session-persistence-jsonl', 'lib', 'index.js'))).default
  const TokenMeter = (await import(url('packages', 'llm', 'token-meter', 'lib', 'index.js'))).default
  const SessionQuery = (await import(url('packages', 'session-query', 'session-query', 'lib', 'index.js'))).default
  const SubagentRuntime = (await import(url('packages', 'subagent', 'subagent', 'lib', 'index.js'))).default
  const spawnProvider = await import(url('packages', 'subagent', 'subagent-spawn-in-process', 'lib', 'index.js'))
  const llm = await import(url('packages', 'llm', 'llm', 'lib', 'index.js'))
  return { Context: cordis.Context, Loader, appBoot, testkit, Loop, Persistence, TokenMeter, SessionQuery, SubagentRuntime, spawnProvider, llm }
}

async function discoverRuntimePackages(runtimeRoot) {
  const found = new Map()
  const add = async dir => {
    try {
      const manifest = JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8'))
      const name = manifest?.name
      if (typeof name === 'string' && (name.startsWith('@deepseek-ai/') || name === '@deepseek-ai/dsh') && !found.has(name)) {
        found.set(name, await fs.realpath(dir))
      }
    } catch { /* 非包目录 */ }
  }
  const scan = async (dir, depth) => {
    let entries
    try { entries = await fs.readdir(dir, { withFileTypes: true }) } catch { return }
    for (const item of entries) {
      if (!item.isDirectory()) continue
      if (['node_modules', 'src', 'lib', 'tests', 'dist', 'types', 'coverage', 'snapshots'].includes(item.name)) continue
      if (item.name.startsWith('.')) continue
      const full = path.join(dir, item.name)
      if (fss.existsSync(path.join(full, 'package.json'))) await add(full)
      if (depth > 1) await scan(full, depth - 1)
    }
  }
  await scan(path.join(runtimeRoot, 'packages'), 3)
  await scan(path.join(runtimeRoot, 'vendor'), 2)
  await scan(path.join(runtimeRoot, 'apps'), 2)
  await scan(path.join(runtimeRoot, 'native', 'system', 'packages'), 2)
  const scopeDir = path.join(runtimeRoot, 'node_modules', '@deepseek-ai')
  try {
    for (const item of await fs.readdir(scopeDir, { withFileTypes: true })) {
      if (item.isDirectory()) await add(path.join(scopeDir, item.name))
    }
  } catch { /* 可选 */ }
  for (const [name, rel] of Object.entries(REQUIRED_PACKAGE_DIRS)) {
    if (!found.has(name)) {
      try { found.set(name, await fs.realpath(path.join(runtimeRoot, rel))) } catch { /* 留待启动失败如实报 */ }
    }
  }
  return found
}

async function linkRuntimeModules(packages, profileDir) {
  const linked = []
  const failed = []
  for (const [name, target] of packages) {
    const link = path.join(profileDir, 'node_modules', ...name.split('/'))
    await fs.mkdir(path.dirname(link), { recursive: true })
    try {
      await fs.symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir')
      linked.push(name)
    } catch (error) {
      if (error?.code === 'EEXIST') linked.push(name)
      else failed.push({ name, error: String(error?.message ?? error) })
    }
  }
  return { linked: linked.sort(), failed, names: [...packages.keys()].sort() }
}

const READ_ONLY_ARGS = Object.freeze({
  framework_repair: Object.freeze({ action: 'status', request_id: 'fr-000000000000' }),
  request_plan_audit: Object.freeze({topic:'dual-session-topic',plan_id:'fixture',materials:'synthetic'}),
  propose_experiment_plan: Object.freeze({
    design: Object.freeze({
      workflow_id: 'dual-session-probe', experiment: 'dual-session-probe',
      objective: '验证跨根调用被拒，不派子会话',
      experiment_kind: 'other',
      user_intent: Object.freeze({
        hard_requirements: [], preferences: [], exploratory_questions: [],
        main_interpretation: { text: '仅验证范围拒绝路径', sources: [] },
      }),
    }),
    facts: Object.freeze([]),
  }),
  self_repair: Object.freeze({ action: 'inspect', targetId: 'observer' }),
  submit_topic_report: Object.freeze({ topic: 'dual-session-topic', evidence_paths: [], summary: 'dual-session probe', force_full: false }),
  tool_catalog_gap: Object.freeze({ capability: 'power_on' }),
  tool_catalog_scaffold: Object.freeze({ id: 'dual-session-unused', capability: 'power_on', purpose: 'dual-session probe' }),
  work_round: Object.freeze({ action: 'status', exp: 'dual-session-fixture' }),
  workspace_plugins: Object.freeze({ action: 'status' }),
})

async function runDualSessionProbe(requestedReport) {
  const result = {
    schema: SCHEMA,
    status: 'running',
    started_at: new Date().toISOString(),
    scope: {
      external_actions: false,
      real_model_used: false,
      real_profile_used: false,
      real_session_identity_used: false,
      synthetic_identity_source: 'crypto.randomUUID',
      network_used: false,
    },
    checks: [],
    errors: [],
  }
  const check = (name, ok, detail) => {
    result.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) })
    return Boolean(ok)
  }
  let ctx
  let lf
  let reportTarget = null
  try {
    const runtime = resolveRuntimeRoot()
    const runtimeRoot = await fs.realpath(path.resolve(runtime.root))
    result.scope.runtime_root = runtimeRoot
    result.scope.runtime_root_source = runtime.source
    if (!fss.existsSync(path.join(runtimeRoot, 'vendor', 'loader', 'lib', 'index.js'))) {
      throw new Error(`--runtime-root 不指向 DSH 安装根：${runtimeRoot}`)
    }
    const repoRoot = await fs.realpath(path.resolve(import.meta.dirname, '..'))
    result.scope.framework_root = repoRoot
    const python = resolvePython(option('python'))
    result.scope.python = python

    const outBase = await resolveThroughExisting(option('out') ?? os.tmpdir())
    const protectedRoots = [await resolveThroughExisting(path.join(os.homedir(), '.dsh'))]
    for (const key of ['DSH_HOME', 'DSH_PROFILE_DIR']) {
      if (process.env[key]) protectedRoots.push(await resolveThroughExisting(process.env[key]))
    }
    const safety = { repoRoot, runtimeRoot, protectedRoots }
    assertSafeTarget(outBase, { ...safety, label: '运行结果' })
    if (requestedReport) {
      const candidate = await resolveThroughExisting(path.resolve(requestedReport))
      assertSafeTarget(candidate, { ...safety, label: '运行报告' })
      reportTarget = candidate
    }
    await fs.mkdir(outBase, { recursive: true })
    const runDir = await fs.realpath(await fs.mkdtemp(path.join(outBase, 'dual-session-')))
    const dshHome = path.join(runDir, 'dsh-home')
    const profileDir = path.join(runDir, 'profile')
    const sdkProfileDir = path.join(runDir, 'sdk-profile')
    const fragmentOut = path.join(runDir, 'fragment-out')
    const localDir = path.join(runDir, 'local')
    const storeDir = path.join(runDir, 'session-store')
    const workspaceRaw = path.join(runDir, 'ws')
    const pluginDefaultsPath = path.join(runDir, 'plugin-defaults.json')
    result.scope.run_dir = runDir
    result.scope.isolated_workspace = workspaceRaw
    result.scope.isolated_profile_dir = profileDir
    result.scope.isolated_sdk_profile_dir = sdkProfileDir
    result.scope.isolated_dsh_home = dshHome
    result.scope.isolated_session_store = storeDir
    const writable = [dshHome, profileDir, sdkProfileDir, fragmentOut, localDir, storeDir, workspaceRaw, pluginDefaultsPath]
    check('all probe writable paths are under run_dir', writable.every(item => within(runDir, item)), { writable_count: writable.length })

    const env = {}
    for (const [key, value] of Object.entries(process.env)) if (!key.startsWith('DSH_')) env[key] = value
    env.DSH_HOME = dshHome
    env.DSH_PROFILE_DIR = profileDir
    env.PYTHONDONTWRITEBYTECODE = '1'
    env.DSH_TELEMETRY_DISABLED = '1'
    for (const key of Object.keys(process.env)) if (key.startsWith('DSH_')) delete process.env[key]
    Object.assign(process.env, { DSH_HOME: dshHome, DSH_PROFILE_DIR: profileDir, PYTHONDONTWRITEBYTECODE: '1', DSH_TELEMETRY_DISABLED: '1' })

    for (const dir of [dshHome, profileDir, sdkProfileDir, localDir, storeDir]) await fs.mkdir(dir, { recursive: true })
    const profilePackage = JSON.stringify({ name: 'dual-session-probe-profile', private: true, dsh: { profile: { bundles: [] } } }) + '\n'
    for (const dir of [sdkProfileDir, profileDir]) {
      await fs.writeFile(path.join(dir, 'package.json'), profilePackage)
      await fs.writeFile(path.join(dir, 'cordis.yml'), '[]\n')
    }
    await fs.writeFile(path.join(localDir, 'cordis.patch.yml'), '[]\n')

    const runtimePackages = await discoverRuntimePackages(runtimeRoot)
    const linked = await linkRuntimeModules(runtimePackages, profileDir)
    const sdkLinked = await linkRuntimeModules(runtimePackages, sdkProfileDir)
    result.runtime_modules = {
      count: linked.linked.length,
      sdk_profile_count: sdkLinked.linked.length,
      failed: [...linked.failed, ...sdkLinked.failed],
    }
    check('runtime packages linked into both isolated profiles',
      linked.failed.length === 0 && sdkLinked.failed.length === 0 && linked.linked.length > 0, result.runtime_modules)

    const researchId = 'session-' + randomUUID()
    const maintenanceId = 'session-' + randomUUID()
    const provider = 'probe'
    const model = 'offline'
    const route = { provider, model }
    result.sessions = {
      synthetic_identity_source: 'crypto.randomUUID',
      distinct_ids: researchId !== maintenanceId,
      research: { id: researchId, synthetic: true, configured_root_session: true, bound_topic: 'dual-session-topic' },
      maintenance: { id: maintenanceId, synthetic: true, independent_maintenance_root: true, bound_topic: null },
    }

    const pythonArgs = [
      python, '-X', 'utf8', '-B', path.join(repoRoot, 'tools', 'kaggle_host.py'),
      '--project-root', workspaceRaw,
      '--runtime-root', runtimeRoot,
      '--sdk-profile-dir', sdkProfileDir,
      '--provider', provider,
      '--model', model,
      '--session', researchId,
      '--out', fragmentOut,
      '--plugin-controls',
      '--plugin-defaults-path', pluginDefaultsPath,
    ]
    const pythonRun = runSync(pythonArgs, { cwd: runDir, env, timeout: 180000 })
    await fs.writeFile(path.join(runDir, 'kaggle-host.stdout.log'), pythonRun.stdout ?? '')
    await fs.writeFile(path.join(runDir, 'kaggle-host.stderr.log'), pythonRun.stderr ?? '')
    if (pythonRun.status !== 0) {
      throw new Error(`kaggle_host.py 失败（exit=${pythonRun.status}）：${(pythonRun.stderr || pythonRun.stdout || '').slice(-2000)}`)
    }
    let kaggleHost = null
    try { kaggleHost = JSON.parse((pythonRun.stdout || '').trim().split('\n').pop()) } catch { kaggleHost = null }
    if (!kaggleHost || kaggleHost.ok !== true || kaggleHost.status !== 'fragment-ready-not-loaded' || kaggleHost.host_loaded !== false) {
      throw new Error(`kaggle_host.py 未返回预期的未加载片段结果：${(pythonRun.stdout || '').slice(-1000)}`)
    }
    result.kaggle_host = {
      status: kaggleHost.status,
      initialized_workspace: kaggleHost.initialized_workspace,
      host_loaded: kaggleHost.host_loaded,
      plugin_controls: kaggleHost.plugin_controls,
      fragment: kaggleHost.fragment,
      fragment_sha256: kaggleHost.fragment_sha256,
    }
    check('kaggle_host.py initialized isolated workspace',
      kaggleHost.initialized_workspace === true &&
      fss.existsSync(path.join(workspaceRaw, '.autoresearch', 'runtime.sqlite3')) &&
      fss.existsSync(path.join(workspaceRaw, '.autoresearch', 'layout-manifest.json')))
    if (kaggleHost.plugin_controls !== true) throw new Error('kaggle_host.py 未开启 plugin controls')
    const fragmentSource = path.join(fragmentOut, 'fragment.yml')
    if (canon(kaggleHost.fragment) !== canon(fragmentSource)) throw new Error('kaggle_host.py 返回的片段路径不是本次新目录')
    const fragmentBytes = await fs.readFile(fragmentSource)
    if (sha256(fragmentBytes) !== kaggleHost.fragment_sha256) throw new Error('片段字节与 kaggle_host.py 回报摘要不一致')
    const fragmentText = fragmentBytes.toString('utf8')
    check('fragment configures only the synthetic research root session',
      fragmentText.includes(researchId) && !fragmentText.includes(maintenanceId) &&
      fragmentText.includes('pluginControls: true'),
      {
        contains_research_id: fragmentText.includes(researchId),
        contains_maintenance_id: fragmentText.includes(maintenanceId),
        contains_plugin_controls: fragmentText.includes('pluginControls: true'),
      })
    const patchPath = path.join(profileDir, 'cordis.patch.yml')
    await fs.writeFile(patchPath, fragmentBytes)
    check('generated fragment installed byte-for-byte', (await fs.readFile(patchPath)).equals(fragmentBytes))

    const workspace = await fs.realpath(workspaceRaw)
    result.scope.isolated_workspace = workspace
    const databasePath = path.join(workspace, '.autoresearch', 'runtime.sqlite3')
    const topicId = 'dual-session-topic'
    const seedScript = `import sqlite3,sys
c=sqlite3.connect(sys.argv[1])
c.execute('PRAGMA journal_mode=DELETE')
c.execute("INSERT INTO topics(id,title,status,generation,leader_generation,leader_session_id,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?)",('${topicId}','dual-session fixture','active',1,1,sys.argv[2],'2026-01-01T00:00:00+00:00','2026-01-01T00:00:00+00:00','dual-session-probe'))
c.execute("INSERT INTO topic_sessions(topic_id,session_id,generation,status,opened_at,actor) VALUES(?,?,?,?,?,?)",('${topicId}',sys.argv[2],1,'open','2026-01-01T00:00:00+00:00','dual-session-probe'))
c.commit()
c.close()
`
    const seedRun = runSync([python, '-X', 'utf8', '-B', '-c', seedScript, databasePath, researchId], { cwd: runDir, env, timeout: 30000 })
    if (seedRun.status !== 0) throw new Error(`合成专题绑定夹具失败：${(seedRun.stderr || seedRun.stdout || '').slice(-1000)}`)
    const stateDirEntries = await fs.readdir(path.dirname(databasePath))
    const sidecars = stateDirEntries.filter(name => name.endsWith('-wal') || name.endsWith('-shm'))
    check('synthetic topic binding fixture initialized without sqlite sidecars', sidecars.length === 0, sidecars)
    result.binding_fixture = { topic: topicId, bound_session: researchId, maintenance_session: maintenanceId }

    const mods = await loadRuntimeModules(runtimeRoot)
    const profileContext = {
      name: 'dual-session-probe', dir: profileDir, patchPath,
      installAnchor: profileDir, cwd: profileDir, home: localDir,
      startedBundles: [], overlays: [],
    }
    ctx = new mods.Context()
    await mods.testkit.mountAgentLoopTestDependencies(ctx)
    const meterFiber = ctx.plugin(mods.TokenMeter)
    await meterFiber.await()
    await ctx.plugin(mods.Persistence, { root: storeDir })
    await ctx.plugin(mods.Loop, { agents: [] })
    await ctx.plugin(mods.SessionQuery)
    await ctx.plugin(mods.SubagentRuntime)
    await ctx.plugin(mods.spawnProvider, { providerName: 'spawn' })
    class OfflineAdapter extends mods.llm.LlmAdapter {
      constructor() { super(); this.calls = 0 }
      packets = []
      async *stream(options) {
        this.calls++
        // Continuable completion can enqueue a separate SDK notice on the parent.
        // Do not consume the explicit probe slot or treat the closing text as approval.
        const message=options.messages?.at(-1)
        const notice=options.sessionId===researchId && message?.role==='user' && this.packets.some(p=>
          p.phase.startsWith('audit-') && message.content?.some?.(x=>x.text?.includes(`subagent ${p.session} finished`)))
        if (notice) {
          this.notices=(this.notices??0)+1
          if(this.notices>2) throw Error('duplicate completion notices')
        } else {
          if(!this.expect) throw Error('unexpected offline request')
          const names = (options.tools ?? []).map(t => t.name).sort()
          const agent = ctx.agents.get(options.sessionId)
          const mode = agent?.session.ownEvents().filter(e=>e.type==='sandbox/mode').at(-1)?.data?.mode
          this.packets.push({ phase:this.expect, session:options.sessionId, names, model:options.model, mode })
          this.expect = null
        }
        const text = 'Offline fixture only. No review or approval.'
        yield {type:'block-start',index:0,blockType:'text'}
        yield {type:'text-delta',index:0,text}
        yield {type:'block-end',index:0,block:{type:'text',text}}
        yield {type:'usage',usage:{inputTokens:1,outputTokens:1}}
        yield {type:'finish',reason:{kind:'stop'}}
      }
    }
    const adapter = new OfflineAdapter()
    ctx.llm.registerAdapter([provider], adapter)
    ctx.provide('goals', { get: () => null, disarm: () => ({ activation: 'disarmed' }) })
    ctx.provide('profileContext', profileContext)
    const approvalModule = await import(pathToFileURL(path.join(runtimeRoot, 'packages', 'interaction', 'user-approval', 'lib', 'index.js')).href)
    const approvalFiber = ctx.plugin(approvalModule.default, { policy: 'ask' })
    await approvalFiber.await()
    if (!ctx.get('approval', false)) throw new Error('真实 approval 服务未激活')

    lf = ctx.plugin(mods.Loader)
    await lf.await()
    const loader = ctx.get('loader')
    if (!loader) throw new Error('DSH Loader 服务未激活')
    const patches = mods.appBoot.readProfilePatches('dsh', profileContext)
    await mods.appBoot.mountRootInclude(ctx, path.join(profileDir, 'cordis.yml'), patches)
    await loader.await()
    const entryRows = [...loader.entries()]
    const entry = entryRows.find(row => row.options?.id === 'workspace-host')
    if (!entry) throw new Error('真实 Loader 中没有 workspace-host 条目')
    await entry.fiber.await()
    const api = ctx.get(serviceNameFor(workspace), false)
    if (!api) throw new Error('workspace-host 服务未提供')
    const ready = await api.ready()
    result.host = {
      loader_entry_ids: entryRows.map(row => row.options?.id),
      components: [...ready.components],
      project_root: api.projectRoot,
      framework_root: api.frameworkRoot,
      plugin_controls: api.pluginControls === true,
    }
    check('eight components loaded',
      ready.components.length === COMPONENTS.length &&
      [...ready.components].sort().join('|') === [...COMPONENTS].sort().join('|'), [...ready.components])
    check('host project root matches isolated workspace', canon(api.projectRoot) === canon(workspace))
    check('host framework root matches framework repo', canon(api.frameworkRoot) === canon(repoRoot))
    check('plugin controls enabled', api.pluginControls === true)

    const stateFile = path.join(workspace, '.autoresearch', 'plugin-switches.json')
    const stateBefore = sha256(await fs.readFile(stateFile))

    const research = await ctx.agentLoop.create(researchId, route, { cwd: workspace })
    const maintenance = await ctx.agentLoop.create(maintenanceId, route, { cwd: repoRoot })
    const deadline = Date.now() + 5000
    while (Date.now() < deadline) {
      const names = new Set(ctx.tools.schemas(research).map(tool => tool.name))
      if (EXPECTED_TOOLS.every(name => names.has(name))) break
      await new Promise(resolve => setTimeout(resolve, 25))
    }
    await new Promise(resolve => setTimeout(resolve, 100))

    const researchSchemas = ctx.tools.schemas(research)
    const maintenanceSchemas = ctx.tools.schemas(maintenance)
    const researchNames = researchSchemas.map(tool => tool.name).sort()
    const maintenanceNames = maintenanceSchemas.map(tool => tool.name).sort()
    result.tools = { expected: [...EXPECTED_TOOLS], research_visible: researchNames, maintenance_visible: maintenanceNames }
    result.sessions.research.cwd = research.session.header.cwd
    result.sessions.research.live = ctx.agents.get(researchId) === research
    result.sessions.research.root = Array.from(ctx.agents.roots()).includes(research)
    result.sessions.maintenance.cwd = maintenance.session.header.cwd
    result.sessions.maintenance.live = ctx.agents.get(maintenanceId) === maintenance
    result.sessions.maintenance.root = Array.from(ctx.agents.roots()).includes(maintenance)
    result.sessions.roots = Array.from(ctx.agents.roots()).map(agent => agent.session?.id).sort()

    check('research root session uses the configured synthetic identity',
      research.session.id === researchId && ctx.agents.get(researchId) === research &&
      Array.from(ctx.agents.roots()).includes(research) && result.sessions.distinct_ids === true)
    check('maintenance root session is an independent synthetic root',
      maintenance.session.id === maintenanceId && maintenanceId !== researchId &&
      ctx.agents.get(maintenanceId) === maintenance && Array.from(ctx.agents.roots()).includes(maintenance))
    check('research root cwd is the isolated workspace', canon(research.session.header.cwd) === canon(workspace))
    check('maintenance root cwd is the framework root',
      canon(maintenance.session.header.cwd) === canon(api.frameworkRoot) &&
      canon(maintenance.session.header.cwd) === canon(repoRoot),
      { maintenance_cwd: maintenance.session.header.cwd, framework_root: api.frameworkRoot })

    const researchExistence = {}
    const maintenanceExistence = {}
    for (const name of EXPECTED_TOOLS) {
      const rSchema = researchSchemas.some(tool => tool.name === name)
      const rDef = ctx.tools.get(name, research)
      const mSchema = maintenanceSchemas.some(tool => tool.name === name)
      const mDef = ctx.tools.get(name, maintenance)
      researchExistence[name] = { schema: rSchema, definition: Boolean(rDef) }
      maintenanceExistence[name] = { schema: mSchema, definition: Boolean(mDef) }
      check(`research root has tool schema ${name}`, rSchema)
      check(`research root has tool definition ${name}`, Boolean(rDef))
      check(`maintenance root has no tool schema ${name}`, !mSchema)
      check(`maintenance root has no tool definition ${name}`, mDef === undefined)
    }
    result.existence = { research: researchExistence, maintenance: maintenanceExistence }
    check('research root exposes all required research workspace tools',
      EXPECTED_TOOLS.every(name => researchExistence[name].schema && researchExistence[name].definition),
      researchExistence)
    check('maintenance root exposes none of the research workspace tools',
      EXPECTED_TOOLS.every(name => !maintenanceExistence[name].schema && !maintenanceExistence[name].definition),
      maintenanceExistence)

    const callTool = async (agent, name, args, label) => {
      try {
        const response = await ctx.tools.execute({
          name, arguments: args, agent,
          callId: `dual-${label}-${randomUUID()}`,
          signal: new AbortController().signal,
        })
        const text = (response.content ?? []).filter(item => item.type === 'text').map(item => item.text).join('\n')
        let value = null
        try { value = JSON.parse(text) } catch { value = null }
        return { threw: false, isError: response.isError === true, text, value }
      } catch (error) {
        return { threw: true, isError: true, text: String(error?.message ?? error), value: null, error: String(error?.message ?? error), code: error?.code }
      }
    }

    result.callability = {}
    result.callability['workspace_plugins.status'] = { read_only: true }
    const controlStatus = await callTool(research, CONTROLS_TOOL, READ_ONLY_ARGS[CONTROLS_TOOL], 'research-status')
    const controlStatusSummary = controlStatus.value?.status ? {
      ok: controlStatus.value.ok,
      tool: controlStatus.value.tool,
      action: controlStatus.value.action,
      controls: controlStatus.value.status.controls,
      sessionId: controlStatus.value.status.sessionId,
      components: Object.fromEntries(['plan-author', 'status-review', 'work-round', 'framework-repair', 'kaggle-context', 'kaggle-tool-view'].map(id => [id, {
        installed: controlStatus.value.status.components?.[id]?.installed,
        effective: controlStatus.value.status.components?.[id]?.effective,
        source: controlStatus.value.status.components?.[id]?.source,
      }])),
      managementTool: controlStatus.value.status.observed?.managementTool,
      liveRootInWorkspace: controlStatus.value.status.observed?.session?.liveRootInWorkspace,
    } : null
    result.callability['workspace_plugins.status'] = {
      tool_executed: !controlStatus.threw,
      isError: controlStatus.isError,
      ok: controlStatus.value?.ok ?? null,
      summary: controlStatusSummary,
      text_on_error: controlStatus.isError ? controlStatus.text.slice(0, 600) : undefined,
    }
    check('research root can call the real read-only workspace_plugins status',
      !controlStatus.threw && !controlStatus.isError && controlStatus.value?.ok === true &&
      controlStatus.value?.tool === CONTROLS_TOOL && controlStatus.value?.status?.controls === 'enabled' &&
      controlStatus.value?.status?.sessionId === researchId &&
      controlStatus.value?.status?.components?.['plan-author']?.effective === true &&
      controlStatus.value?.status?.components?.['status-review']?.effective === true &&
      controlStatus.value?.status?.components?.['work-round']?.effective === true &&
      controlStatus.value?.status?.components?.['framework-repair']?.effective === true &&
      controlStatus.value?.status?.observed?.managementTool?.available === true &&
      controlStatus.value?.status?.observed?.session?.liveRootInWorkspace === true,
      controlStatusSummary ?? controlStatus.text.slice(0, 600))

    const frStatus = await callTool(research, 'framework_repair', READ_ONLY_ARGS.framework_repair, 'research-fr-status')
    result.callability['framework_repair.status'] = {
      tool_executed: !frStatus.threw,
      isError: frStatus.isError,
      tool: frStatus.value?.tool ?? null,
      code: frStatus.value?.code ?? null,
      ok: frStatus.value?.ok ?? null,
      text_on_error: frStatus.isError ? frStatus.text.slice(0, 400) : undefined,
    }
    check('research root can call framework_repair read-only status (no case found)',
      !frStatus.threw && !frStatus.isError && frStatus.value?.tool === 'framework_repair' &&
      frStatus.value?.code === 'FR_NOT_FOUND', frStatus.isError ? frStatus.text.slice(0, 400) : frStatus.value)

    const selfInspect = await callTool(research, 'self_repair', READ_ONLY_ARGS.self_repair, 'research-self-inspect')
    result.callability['self_repair.inspect'] = {
      tool_executed: !selfInspect.threw,
      isError: selfInspect.isError,
      ok: selfInspect.value?.ok ?? null,
      verdict: selfInspect.value?.verdict ?? null,
      mutationAvailable: selfInspect.value?.mutationAvailable ?? null,
      recovered: selfInspect.value?.recovered ?? null,
      text_on_error: selfInspect.isError ? selfInspect.text.slice(0, 400) : undefined,
    }
    check('research root can call self_repair read-only inspect',
      !selfInspect.threw && !selfInspect.isError && selfInspect.value?.ok === true &&
      selfInspect.value?.verdict === 'service-observed' &&
      selfInspect.value?.mutationAvailable === false && selfInspect.value?.recovered === false,
      selfInspect.isError ? selfInspect.text.slice(0, 400) : selfInspect.value)

    const gap = await callTool(research, 'tool_catalog_gap', READ_ONLY_ARGS.tool_catalog_gap, 'research-gap')
    result.callability['tool_catalog_gap'] = {
      tool_executed: !gap.threw,
      isError: gap.isError,
      ok: gap.value?.ok ?? null,
      capability: gap.value?.capability ?? null,
      available: gap.value?.available ?? null,
      executor_available: gap.value?.executor_available ?? null,
      tools_count: Array.isArray(gap.value?.tools) ? gap.value.tools.length : null,
      text_on_error: gap.isError ? gap.text.slice(0, 400) : undefined,
    }
    check('research root can call tool_catalog_gap read-only',
      !gap.threw && !gap.isError && gap.value?.ok === true &&
      gap.value?.capability === 'power_on' && gap.value?.executor_available === false,
      gap.isError ? gap.text.slice(0, 400) : gap.value)

    const roundStatus = await callTool(research, 'work_round', READ_ONLY_ARGS.work_round, 'research-round-status')
    result.callability['work_round.status'] = {
      tool_executed: !roundStatus.threw,
      isError: roundStatus.isError,
      tool: roundStatus.value?.tool ?? null,
      action: roundStatus.value?.action ?? null,
      ok: roundStatus.value?.ok ?? null,
      readable: roundStatus.value?.readable ?? null,
      code: roundStatus.value?.code ?? null,
      session: roundStatus.value?.session ?? null,
      text_on_error: roundStatus.isError ? roundStatus.text.slice(0, 500) : undefined,
    }
    check('research root can call work_round read-only status',
      !roundStatus.threw && !roundStatus.isError && roundStatus.value?.tool === 'work_round' &&
      roundStatus.value?.action === 'status' && roundStatus.value?.ok === true,
      roundStatus.isError ? roundStatus.text.slice(0, 500) : roundStatus.value)

    result.callability['propose_experiment_plan'] = {
      read_only_action_available: false,
      executed: false,
      reason: 'only mutation entry; invoking would dispatch a subagent and require a model, so only existence is claimed',
    }
    result.callability['submit_topic_report'] = {
      read_only_action_available: false,
      executed: false,
      reason: 'only mutation entry; invoking would dispatch a scribe subagent and require a model, so only existence is claimed',
    }
    result.callability['tool_catalog_scaffold'] = {
      read_only_action_available: false,
      executed: false,
      reason: 'registration action writes the isolated workspace; read-only callability not claimed',
    }

    const maintenanceCalls = {}
    for (const name of EXPECTED_TOOLS) {
      const response = await callTool(maintenance, name, READ_ONLY_ARGS[name], `maint-${name}`)
      maintenanceCalls[name] = {
        threw: response.threw,
        isError: response.isError,
        text: response.text.slice(0, 300),
      }
      check(`maintenance root real tool runtime refuses ${name}`,
        response.threw === false && response.isError === true && /unknown tool/i.test(response.text),
        maintenanceCalls[name])
    }
    result.maintenance_tool_calls = maintenanceCalls

    const directDefinitionRefusals = async (caller, label) => {
      const outcomes = {}
      for (const name of EXPECTED_TOOLS) {
        const definition = ctx.tools.get(name, research)
        if (!definition) {
          outcomes[name] = { available: false }
          check(`captured research ${name} definition unavailable for ${label}`, false)
          continue
        }
        let outcome
        try {
          const raw = await definition.execute(READ_ONLY_ARGS[name], {
            agent: caller, callId: `dual-${label}-${name}-${randomUUID()}`,
            signal: new AbortController().signal,
          })
          const text = typeof raw === 'string' ? raw : JSON.stringify(raw)
          let value = null
          try { value = JSON.parse(text) } catch { value = null }
          outcome = { threw: false, value, text: text.slice(0, 400) }
        } catch (error) {
          outcome = { threw: true, error: String(error?.message ?? error), code: error?.code }
        }
        outcomes[name] = { available: true, ...outcome }
        const errorText = `${outcome.error ?? ''} ${outcome.value?.reason ?? ''} ${outcome.value?.text ?? ''}`
        const refused = name === 'self_repair'
          ? outcome.threw === false && outcome.value?.ok === false && ['scope', 'disabled'].includes(outcome.value?.refusedBy)
          : outcome.threw === true && (
            (name === 'workspace_plugins' && (outcome.code === 'E_SWITCH_SCOPE' || /仅允许当前工作区已授权|E_SWITCH_SCOPE/.test(errorText))) ||
            (name === 'request_plan_audit' && /作用域无效/.test(errorText)) ||
            (name === 'propose_experiment_plan' && /PLAN_AUTHOR_WRONG_AGENT|只允许本会话调用方案作者/.test(errorText)) ||
            (name === 'submit_topic_report' && /只允许目标项目的主会话/.test(errorText)) ||
            (name === 'framework_repair' && (outcome.code === 'FR_SCOPE' || /FR_SCOPE|本会话工作目录/.test(errorText))) ||
            ((name === 'tool_catalog_gap' || name === 'tool_catalog_scaffold') && /inactive or foreign session/.test(errorText)) ||
            (name === 'work_round' && (outcome.code === 'WORK_ROUND_WRONG_AGENT' || /WORK_ROUND_WRONG_AGENT|只允许挂载该工具的会话自身调用/.test(errorText)))
          )
        check(`captured research ${name} definition refuses ${label}`, refused, outcomes[name])
      }
      return outcomes
    }
    const cloneOfResearch = { ...research }
    result.impersonation = {
      with_maintenance_root: await directDefinitionRefusals(maintenance, 'maintenance-root'),
      with_cloned_research_identity: await directDefinitionRefusals(cloneOfResearch, 'cloned-research-identity'),
    }

    const controlDefinition = ctx.tools.get(CONTROLS_TOOL, research)
    const forgedSessionCall = await callTool(research, CONTROLS_TOOL, {
      action: 'disable', scope: 'session', plugin: 'plan-author', sessionId: maintenanceId,
    }, 'research-forged-session')
    result.impersonation.forged_session_id_argument = {
      threw: forgedSessionCall.threw,
      isError: forgedSessionCall.isError,
      text: forgedSessionCall.text.slice(0, 300),
    }
    check('workspace_plugins rejects a forged sessionId argument',
      forgedSessionCall.isError === true && /sessionId|不接受字段/.test(forgedSessionCall.text) &&
      api.plugins.isEnabled('plan-author', researchId) === true,
      result.impersonation.forged_session_id_argument)

    const forgedAgentOutcomes = {}
    for (const [label, candidate] of [['maintenance', maintenance], ['cloned_research', cloneOfResearch], ['null', null]]) {
      try {
        await controlDefinition.execute({ action: 'status' }, {
          agent: candidate, callId: `dual-forged-${label}-${randomUUID()}`,
          signal: new AbortController().signal,
        })
        forgedAgentOutcomes[label] = { threw: false }
      } catch (error) {
        forgedAgentOutcomes[label] = { threw: true, error: String(error?.message ?? error), code: error?.code }
      }
    }
    result.impersonation.control_definition_identity = forgedAgentOutcomes
    check('workspace_plugins definition rejects maintenance, cloned and null identities',
      Object.values(forgedAgentOutcomes).every(outcome =>
        outcome.threw === true && (outcome.code === 'E_SWITCH_SCOPE' || /仅允许当前工作区已授权|E_SWITCH_SCOPE/.test(outcome.error ?? ''))),
      forgedAgentOutcomes)

    const researchBound = api.boundTopics(researchId)
    const maintenanceBound = api.boundTopics(maintenanceId)
    const researchObservation = await api.installationObservation(researchId)
    let maintenanceObservationError = null
    try { await api.installationObservation(maintenanceId) } catch (error) { maintenanceObservationError = String(error?.message ?? error) }
    result.host_scope = {
      research_session_view_mounted: api.sessionView(researchId)?.mounted === true,
      maintenance_session_view_mounted: api.sessionView(maintenanceId)?.mounted === true,
      research_observer_eligible: api.observerEligible(researchId),
      maintenance_observer_eligible: api.observerEligible(maintenanceId),
      research_is_enabled_plan_author_agent: api.isPluginEnabled('plan-author', research),
      research_is_enabled_plan_author_id: api.isPluginEnabled('plan-author', researchId),
      maintenance_is_enabled_plan_author_agent: api.isPluginEnabled('plan-author', maintenance),
      maintenance_is_enabled_plan_author_id: api.isPluginEnabled('plan-author', maintenanceId),
      research_plugins_is_enabled_plan_author: api.plugins.isEnabled('plan-author', researchId),
      maintenance_plugins_is_enabled_plan_author: api.plugins.isEnabled('plan-author', maintenanceId),
      research_plugin_epoch: api.pluginEpoch(research),
      maintenance_plugin_epoch_agent: api.pluginEpoch(maintenance),
      maintenance_plugin_epoch_id: api.pluginEpoch(maintenanceId),
      research_bound_topics: researchBound,
      maintenance_bound_topics: maintenanceBound,
      research_installation_observation: {
        observed_session_id: researchObservation.observed_session_id,
        tool_names: researchObservation.tool_names,
        schema_sha256: researchObservation.schema_sha256,
        project_root: researchObservation.project_root,
        framework_root: researchObservation.framework_root,
        model_behavior_verified: researchObservation.model_behavior_verified,
      },
      maintenance_installation_observation_error: maintenanceObservationError,
    }
    check('research root is mounted and recognized by host installation observation',
      api.sessionView(researchId)?.mounted === true &&
      researchObservation.observed_session_id === researchId &&
      researchObservation.project_root === api.projectRoot &&
      researchObservation.model_behavior_verified === false &&
      Array.isArray(researchObservation.tool_names) &&
      RESEARCH_TOOLS.every(name => researchObservation.tool_names.includes(name)),
      result.host_scope.research_installation_observation)
    check('maintenance root is not mounted and host observation rejects it',
      api.sessionView(maintenanceId)?.mounted === false &&
      /outside configured scope/.test(maintenanceObservationError ?? ''),
      { mounted: api.sessionView(maintenanceId)?.mounted, error: maintenanceObservationError })
    check('host gates and plugin controls authorize only the research root',
      api.isPluginEnabled('plan-author', research) === true &&
      api.isPluginEnabled('plan-author', researchId) === true &&
      api.plugins.isEnabled('plan-author', researchId) === true &&
      api.isPluginEnabled('plan-author', maintenance) === false &&
      api.isPluginEnabled('plan-author', maintenanceId) === false &&
      api.plugins.isEnabled('plan-author', maintenanceId) === false &&
      api.pluginEpoch(research) !== null &&
      api.pluginEpoch(maintenance) === null && api.pluginEpoch(maintenanceId) === null &&
      api.isPluginEnabled('plan-author', cloneOfResearch) === false,
      result.host_scope)
    check('maintenance root observer eligibility is false', api.observerEligible(maintenanceId) === false)
    check('research root is bound to the synthetic fixture topic',
      Array.isArray(researchBound) && researchBound.length === 1 &&
      researchBound[0].id === topicId && researchBound[0].generation === 1 &&
      researchBound[0].session_id === researchId, researchBound)
    check('maintenance root is not bound to the research workspace topic',
      Array.isArray(maintenanceBound) && maintenanceBound.length === 0, maintenanceBound)

    const stateAfter = sha256(await fs.readFile(stateFile))
    check('read-only and refused calls left persistent plugin switch state unchanged',
      stateBefore === stateAfter, { state_file: stateFile, before: stateBefore, after: stateAfter })
    check('no model requests before isolated dispatch', adapter.calls === 0)
    result.audit = {packets:adapter.packets, simulated:true, registered:false, authorized:false}
    const capture = async (phase,agent) => {
      adapter.expect=phase
      agent.followup({id:randomUUID(),source:{kind:'user'},content:[{type:'text',text:'Offline tool schema only'}]})
      await agent.whenIdle()
      const packet=adapter.packets.at(-1)
      if(packet?.phase!==phase || packet.session!==agent.session.id) throw Error('missing '+phase+' calls='+adapter.calls+' '+JSON.stringify(agent.session.snapshotEvents().slice(-8).map(e=>[e.type,e.data?.error?.message])))
      return packet.names
    }
    const sameWorkspace = await ctx.agentLoop.create('session-'+randomUUID(),route,{cwd:workspace})
    await new Promise(resolve=>setImmediate(resolve))
    check('other same-workspace root has no audit tool', !ctx.tools.get('request_plan_audit',sameWorkspace) && ctx.tools.get('propose_experiment_plan',sameWorkspace)!==undefined)
    const mounted=await capture('mounted',research)
    check('final research request includes independent audit exactly once', JSON.stringify(mounted)===JSON.stringify(researchNames) && mounted.filter(n=>n==='request_plan_audit').length===1)
    check('final maintenance request unchanged',JSON.stringify(await capture('maintenance',maintenance))===JSON.stringify(maintenanceNames))
    const audit = ctx.tools.get('request_plan_audit',research)
    const invoke = (topic=topicId) => audit.execute({...READ_ONLY_ARGS.request_plan_audit,topic},{agent:research,callId:randomUUID(),signal:AbortSignal.timeout(15000)})
    async function refuse(fn,pattern) {
      try {await fn()} catch(error) {if(pattern.test(error.message))return true;throw error}
      return false
    }
    check('unbound topic rejected before dispatch',await refuse(()=>invoke('unbound'),/未绑定/) && adapter.calls===2)
    // Deny-only read surface for the testkit. No file access and no audit decision.
    const {defineTool}=await import(pathToFileURL(path.join(runtimeRoot,'packages/core/tools/lib/index.js')).href)
    const stops=['read','glob','grep'].map(name=>ctx.tools.register(defineTool({name,description:'Offline test only',parameters:{path:{type:'string',required:true,description:'Not executed'}},output:{schema:{type:'string'},render:()=>[]},async execute(){throw Error('no fixture reads')}})))
    adapter.expect='audit-1'
    const first=JSON.parse(await invoke())
    result.audit.firstTurn=first.turn
    adapter.expect='audit-2'
    const again=JSON.parse(await invoke())
    result.audit.nextTurn=again.turn
    check('independent child inherits parent model and uses read-only sandbox',adapter.packets.slice(2).length===2 && adapter.packets.slice(2).every(p=>p.mode==='read-only' && p.model===model))
    check('independent child continues same audit without approval', first.child_session!==researchId && first.child_session===again.child_session && again.turn===first.turn+1 && [first,again].every(r=>r.registered===false && r.authorized===false))
    check('child requests restricted to read glob grep',adapter.packets.slice(2).length===2 && adapter.packets.slice(2).every(p=>p.session===first.child_session && p.names.join('|')==='glob|grep|read'))
    await research.whenIdle()
    const own=Object.getOwnPropertyDescriptor(research.session,'requestHeader')
    try {
      Object.defineProperty(research.session,'requestHeader',{configurable:true,value:()=>({config:{provider,model:'different'}})})
      check('same case route mismatch refused without a new child request',await refuse(()=>invoke(),/路由已变化/) && adapter.packets.length===4)
    } finally { if(own) Object.defineProperty(research.session,'requestHeader',own);else delete research.session.requestHeader }
    for(const stop of stops) stop()
    await entry.fiber.dispose()
    check('unloaded audit definition rejected',await refuse(()=>invoke(),/作用域无效/))
    check('final request after unload removes workspace tools',!(await capture('after',research)).some(n=>EXPECTED_TOOLS.includes(n)))
    result.audit.completionNotices=adapter.notices??0
    check('only expected offline requests',adapter.calls===5+result.audit.completionNotices && adapter.packets.length===5)
    result.real_model_calls = 0
    check('audit dispatch did not change persistent switches',stateBefore===sha256(await fs.readFile(stateFile)))
    result.scope.state_file = stateFile
    result.scope.state_file_sha256_before = stateBefore
    result.scope.state_file_sha256_after = stateAfter
  } catch (error) {
    result.errors.push(error?.stack ? String(error.stack) : String(error))
  } finally {
    result.status = result.checks.length > 0 && result.checks.every(item => item.ok) && result.errors.length === 0 ? 'pass' : 'fail'
    result.finished_at = new Date().toISOString()
    try { if (lf) await lf.dispose() } catch { /* 清理失败不改变已写证据 */ }
    try { if (ctx) await ctx.fiber.dispose() } catch { /* 清理失败不改变已写证据 */ }
  }
  return { report: result, reportTarget }
}

const { report, reportTarget } = await runDualSessionProbe(option('report'))
if (reportTarget) {
  try {
    await fs.mkdir(path.dirname(reportTarget), { recursive: true })
    await fs.writeFile(reportTarget, JSON.stringify(report, null, 2) + '\n', 'utf8')
  } catch (error) {
    report.errors.push(`报告写入失败：${String(error?.message ?? error)}`)
    report.status = 'fail'
  }
}
const failed = report.checks.filter(item => !item.ok)
if (report.status !== 'pass') {
  console.error(JSON.stringify({ schema: report.schema, status: report.status, checks: report.checks.length, failed: failed.length, errors: report.errors.length }))
  for (const item of failed) console.error(`FAILED CHECK: ${item.name}`)
  for (const error of report.errors) console.error(`ERROR: ${error}`)
  process.exitCode = 1
} else {
  console.log(JSON.stringify({ schema: report.schema, status: report.status, checks: report.checks.length, failed: 0, errors: 0 }))
}
