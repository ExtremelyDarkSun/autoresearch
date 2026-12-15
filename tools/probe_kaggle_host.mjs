// GENERATED-BY: DSH subagent kaggle-host-probe, 2026-12-15
// LAST-EDIT: 2026-12-15；默认模式改为调用仓库自有 tools/kaggle_host.py 生成片段并按字节原样装载。
// PURPOSE: 在隔离测试 profile 中由真实 DSH Loader 验证 workspace-host 八组件、七工具 schema、作用域、卸载及另一进程恢复后消失；不联网、不调用真实模型、不写真实 profile、不启动桌面。
// ORIGIN: tools/kaggle_host.py、kernel/hosts/dsh/tools/gen-profile-patch.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs、DSH app-boot/Loader/AgentLoop/ToolRuntime。
// CUMULATIVE-DELTA: 首版重写：删除 --fragment 外部片段分支与路径重绑；默认只创建隔离环境并调用 kaggle_host.py，把生成的 fragment.yml 按字节原样装入全新隔离测试 profile；--out 默认系统临时目录并拒绝仓库、真实配置与部署路径。

import fs from 'node:fs/promises'
import fss from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'

const PROBE_SCHEMA = 'kaggle-host-probe/v1'
const COMPONENTS = Object.freeze([
  'self-repair', 'goal-observer', 'tool-catalog', 'communication',
  'framework-repair', 'plan-author', 'status-review', 'work-round',
])
const TOOLS = Object.freeze([
  'framework_repair', 'propose_experiment_plan', 'self_repair', 'submit_topic_report',
  'tool_catalog_gap', 'tool_catalog_scaffold', 'work_round',
])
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

function usage() {
  return [
    '用法: node tools/probe_kaggle_host.mjs --runtime-root <DSH 绝对路径> [选项]',
    '',
    '  --runtime-root <dir>  必填。真实 DSH 安装根（含 vendor/loader、packages/boot/app-boot 等）。',
    '  --out <dir>           可选。结果根目录；默认系统临时目录。拒绝仓库内、真实 .dsh/DSH 配置与部署路径。',
    '  --python <exe>        可选。Python 绝对路径；缺省从 PATH 解析。',
    '  --help                显示本帮助。',
    '',
    '每次运行新建 <out>/probe-<随机>/，所有 DSH_HOME/DSH_PROFILE_DIR/workspace 都在其中。',
    '默认只创建隔离空 profile 与模拟环境，调用仓库 tools/kaggle_host.py 初始化空工作区并在',
    '<run>/fragment-out/fragment.yml 生成正式片段，再按字节原样装到全新隔离测试 profile。',
    '结果：<run>/result.json；另含 fragment-original.yml、restart-child.json 与子进程日志。',
    '退出码：0 全部检查通过；1 有检查失败或异常；2 参数/环境不成立。',
  ].join('\n')
}

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--internal-child-absent') out.internalChildAbsent = true
    else if (arg === '--runtime-root') out.runtimeRoot = argv[++i]
    else if (arg === '--out') out.out = argv[++i]
    else if (arg === '--python') out.python = argv[++i]
    else if (arg === '--profile') out.profile = argv[++i]
    else if (arg === '--local') out.local = argv[++i]
    else if (arg === '--workspace') out.workspace = argv[++i]
    else if (arg === '--session') out.session = argv[++i]
    else if (arg === '--provider') out.provider = argv[++i]
    else if (arg === '--model') out.model = argv[++i]
    else if (arg === '--store') out.store = argv[++i]
    else if (arg === '--dsh-home') out.dshHome = argv[++i]
    else if (arg === '--report') out.report = argv[++i]
    else out.unknown = arg
  }
  return out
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

async function loadYaml(runtimeRoot) {
  const require = createRequire(path.join(runtimeRoot, 'package.json'))
  const mod = await import(pathToFileURL(require.resolve('js-yaml')).href)
  const yaml = mod.load ? mod : (mod.default ?? mod)
  if (typeof yaml.load !== 'function' || typeof yaml.dump !== 'function') throw new Error('DSH runtime 的 js-yaml 不可用')
  return yaml
}

function extractWorkspaceHost(text, yaml) {
  const doc = yaml.load(text.replace(/^\uFEFF/, ''))
  if (!Array.isArray(doc)) throw new Error('片段必须是顶层 YAML 数组')
  let found
  for (const op of doc) {
    if (!Array.isArray(op?.insert)) continue
    for (const item of op.insert) {
      if (item && typeof item === 'object' && item.id === 'workspace-host') {
        if (found) throw new Error('片段含多个 workspace-host insert')
        found = item
      }
    }
  }
  if (!found || !found.config || typeof found.config !== 'object' || Array.isArray(found.config)) {
    throw new Error('片段中没有带 config 的 workspace-host insert')
  }
  return { doc, entry: found }
}

function entryFilePath(entry) {
  const name = entry?.name
  if (typeof name !== 'string' || !name) throw new Error('workspace-host 条目缺少 name')
  if (name.startsWith('file:')) return fileURLToPath(name)
  if (path.isAbsolute(name)) return name
  throw new Error('workspace-host 条目 name 必须是本地 file URL 或绝对路径')
}

async function resolveCodeRoot(entry, allowedRoots) {
  const rawFrameworkRoot = entry.config.frameworkRoot
  if (typeof rawFrameworkRoot !== 'string' || !path.isAbsolute(rawFrameworkRoot)) {
    throw new Error('片段 config.frameworkRoot 必须是绝对路径')
  }
  const frameworkRoot = await fs.realpath(rawFrameworkRoot)
  const entryPath = await fs.realpath(entryFilePath(entry))
  const expected = await fs.realpath(path.join(frameworkRoot, 'kernel', 'hosts', 'dsh', 'plugins', 'workspace-host', 'index.mjs'))
  if (canon(expected) !== canon(entryPath)) throw new Error('workspace-host 条目入口与 frameworkRoot 不一致')
  if (!allowedRoots.some(root => within(root, frameworkRoot))) {
    throw new Error(`workspace-host frameworkRoot 不在允许的代码根内：${frameworkRoot}`)
  }
  return { frameworkRoot, entryPath }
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

async function linkRuntimeModules(runtimeRoot, profileDir) {
  const packages = await discoverRuntimePackages(runtimeRoot)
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

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) { console.log(usage()); return 0 }
  if (args.unknown) { console.error(`未知参数：${args.unknown}\n${usage()}`); return 2 }
  if (!args.runtimeRoot) { console.error(`缺少 --runtime-root\n${usage()}`); return 2 }
  const runtimeRoot = await fs.realpath(path.resolve(args.runtimeRoot))
  if (!fss.existsSync(path.join(runtimeRoot, 'vendor', 'loader', 'lib', 'index.js'))) {
    console.error(`--runtime-root 不指向 DSH 安装根：${runtimeRoot}`); return 2
  }
  if (args.internalChildAbsent) return childAbsent(args, runtimeRoot)
  const probePath = fileURLToPath(import.meta.url)
  const repoRoot = await fs.realpath(path.resolve(import.meta.dirname, '..'))
  const outRoot = await resolveThroughExisting(args.out ?? os.tmpdir())
  const protectedRoots = [await resolveThroughExisting(path.join(os.homedir(), '.dsh'))]
  for (const key of ['DSH_HOME', 'DSH_PROFILE_DIR']) {
    if (process.env[key]) protectedRoots.push(await resolveThroughExisting(process.env[key]))
  }
  if (within(repoRoot, outRoot)) { console.error(`拒绝把运行结果写进框架仓库：${outRoot}`); return 2 }
  if (within(runtimeRoot, outRoot)) { console.error(`拒绝把运行结果写进 DSH 部署路径：${outRoot}`); return 2 }
  for (const root of protectedRoots) {
    if (within(root, outRoot)) { console.error(`拒绝把运行结果写进真实配置路径：${outRoot}`); return 2 }
  }
  if (outRoot.split(path.sep).some(part => part === '.dsh' || part.startsWith('profiles'))) {
    console.error(`拒绝把运行结果写进 profile 路径：${outRoot}`); return 2
  }
  await fs.mkdir(outRoot, { recursive: true })
  const runDir = await fs.realpath(await fs.mkdtemp(path.join(outRoot, 'probe-')))
  const dshHome = path.join(runDir, 'dsh-home')
  const profileDir = path.join(runDir, 'profile')
  const sdkProfileDir = path.join(runDir, 'sdk-profile')
  const fragmentOut = path.join(runDir, 'fragment-out')
  const localDir = path.join(runDir, 'local')
  const storeDir = path.join(runDir, 'session-store')
  const restartStore = path.join(runDir, 'restart-session-store')
  const workspace = path.join(runDir, 'ws')
  const outsideDir = path.join(runDir, 'outside')
  const python = resolvePython(args.python)

  const env = {}
  for (const [key, value] of Object.entries(process.env)) if (!key.startsWith('DSH_')) env[key] = value
  env.DSH_HOME = dshHome
  env.DSH_PROFILE_DIR = profileDir
  env.PYTHONDONTWRITEBYTECODE = '1'
  env.DSH_TELEMETRY_DISABLED = '1'
  for (const key of Object.keys(process.env)) if (key.startsWith('DSH_')) delete process.env[key]
  Object.assign(process.env, { DSH_HOME: dshHome, DSH_PROFILE_DIR: profileDir, PYTHONDONTWRITEBYTECODE: '1', DSH_TELEMETRY_DISABLED: '1' })

  for (const dir of [dshHome, profileDir, sdkProfileDir, localDir, storeDir, restartStore, outsideDir]) await fs.mkdir(dir, { recursive: true })
  const profilePackage = JSON.stringify({ name: 'kaggle-host-probe-profile', private: true, dsh: { profile: { bundles: [] } } }) + '\n'
  for (const dir of [sdkProfileDir, profileDir]) {
    await fs.writeFile(path.join(dir, 'package.json'), profilePackage)
    await fs.writeFile(path.join(dir, 'cordis.yml'), '[]\n')
  }
  await fs.writeFile(path.join(localDir, 'cordis.patch.yml'), '[]\n')

  const result = {
    schema: PROBE_SCHEMA,
    status: 'running',
    started_at: new Date().toISOString(),
    scope: {
      runtime_root: runtimeRoot,
      repo_root: repoRoot,
      probe_path: probePath,
      out_root: outRoot,
      run_dir: runDir,
      dsh_home: dshHome,
      dsh_profile_dir: profileDir,
      sdk_profile_dir: sdkProfileDir,
      fragment_out: fragmentOut,
      workspace,
      python,
      external_actions: false,
      real_model_used: false,
      real_profile_used: false,
    },
    simulation: {
      session: 'synthetic session id created by real AgentLoop/AgentRegistry',
      llm_adapter: 'offline LlmAdapter registered for the fragment provider; stream throws if called',
      goals_service: 'minimal host service returning null; no goal/topic/observer run',
      host_plugin: 'real workspace-host imported and mounted by real DSH Loader from the fragment',
    },
    checks: [],
    errors: [],
  }
  const check = (name, ok, detail) => {
    result.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) })
    return Boolean(ok)
  }
  const patchPath = path.join(profileDir, 'cordis.patch.yml')
  const configPath = path.join(profileDir, 'cordis.yml')
  check('all probe writable paths are under run_dir', [dshHome, profileDir, sdkProfileDir, fragmentOut, workspace, localDir, storeDir, restartStore, outsideDir, patchPath, configPath]
    .every(item => within(runDir, item)))
  const yaml = await loadYaml(runtimeRoot)
  let ctx
  let lf
  let mods
  try {
    const modules = await linkRuntimeModules(runtimeRoot, profileDir)
    const sdkModules = await linkRuntimeModules(runtimeRoot, sdkProfileDir)
    result.runtime_modules = {
      count: modules.linked.length,
      sdk_profile_count: sdkModules.linked.length,
      failed: [...modules.failed, ...sdkModules.failed],
    }
    const sessionId = 'session-' + randomUUID()
    let frameworkRoot
    let entryPath
    let fragmentSource
    let appliedText
    let appliedBytes

    result.scope.mode = 'kaggle-host-generated'
    const pythonRun = runSync([
      python, '-X', 'utf8', '-B', path.join(repoRoot, 'tools', 'kaggle_host.py'),
      '--project-root', workspace,
      '--runtime-root', runtimeRoot,
      '--sdk-profile-dir', sdkProfileDir,
      '--provider', 'probe',
      '--model', 'offline',
      '--session', sessionId,
      '--out', fragmentOut,
    ], { cwd: runDir, env, timeout: 180000 })
    await fs.writeFile(path.join(runDir, 'kaggle-host.stdout.log'), pythonRun.stdout ?? '')
    await fs.writeFile(path.join(runDir, 'kaggle-host.stderr.log'), pythonRun.stderr ?? '')
    if (pythonRun.status !== 0) {
      throw new Error(`kaggle_host.py 失败（exit=${pythonRun.status}）：${(pythonRun.stderr || pythonRun.stdout || '').slice(-2000)}`)
    }
    let kaggleHost
    try { kaggleHost = JSON.parse((pythonRun.stdout || '').trim().split('\n').pop()) } catch { kaggleHost = null }
    if (!kaggleHost || kaggleHost.ok !== true || kaggleHost.status !== 'fragment-ready-not-loaded' || kaggleHost.host_loaded !== false) {
      throw new Error(`kaggle_host.py 未返回预期的未加载片段结果：${(pythonRun.stdout || '').slice(-1000)}`)
    }
    result.kaggle_host = {
      status: kaggleHost.status,
      initialized_workspace: kaggleHost.initialized_workspace,
      fragment: kaggleHost.fragment,
      fragment_sha256: kaggleHost.fragment_sha256,
      host_loaded: kaggleHost.host_loaded,
    }
    check('kaggle_host.py initialized isolated workspace', kaggleHost.initialized_workspace === true &&
      fss.existsSync(path.join(workspace, '.autoresearch', 'runtime.sqlite3')) &&
      fss.existsSync(path.join(workspace, '.autoresearch', 'layout-manifest.json')))
    fragmentSource = path.join(fragmentOut, 'fragment.yml')
    if (canon(kaggleHost.fragment) !== canon(fragmentSource)) throw new Error('kaggle_host.py 返回的片段路径不是本次新目录')
    const fragmentBytes = await fs.readFile(fragmentSource)
    if (sha256(fragmentBytes) !== kaggleHost.fragment_sha256) throw new Error('片段字节与 kaggle_host.py 回报摘要不一致')
    await fs.writeFile(path.join(runDir, 'fragment-original.yml'), fragmentBytes)
    appliedText = fragmentBytes.toString('utf8')
    const parsed = extractWorkspaceHost(appliedText, yaml)
    const generatedEntry = parsed.entry
    if (generatedEntry.disabled === true || generatedEntry.config.enabled !== true) throw new Error('生成的 workspace-host 未启用')
    const code = await resolveCodeRoot(generatedEntry, [repoRoot])
    frameworkRoot = code.frameworkRoot
    entryPath = code.entryPath
    if (canon(frameworkRoot) !== canon(repoRoot)) throw new Error('生成片段的 frameworkRoot 不是当前仓库（应使用固定版本独立 clone）')
    const cfg = generatedEntry.config
    if (canon(cfg.projectRoot) !== canon(workspace)) throw new Error('生成片段没有使用本次隔离工作区')
    if (canon(cfg.profileDir) !== canon(sdkProfileDir)) throw new Error('生成片段没有使用本次隔离 SDK profile')
    if (canon(cfg.databasePath) !== canon(path.join(workspace, '.autoresearch', 'runtime.sqlite3'))) throw new Error('生成片段没有指向本次隔离工作区状态库')
    if (canon(cfg.pythonExecutable) !== canon(python)) throw new Error('生成片段没有使用本次解析的 Python')
    if (cfg.goalObserver?.rootSessionIds?.length !== 1 || cfg.goalObserver.rootSessionIds[0] !== sessionId) throw new Error('生成片段的目标会话与本次合成会话不一致')
    if ('installationNonce' in cfg) throw new Error('仓库自有片段不应包含 installationNonce')
    appliedBytes = fragmentBytes
    await fs.writeFile(patchPath, appliedBytes)
    if (!(await fs.readFile(patchPath)).equals(fragmentBytes)) throw new Error('片段未按字节原样装入测试 profile')
    result.scope.fragment_generated = fragmentSource
    result.scope.fragment_generated_sha256 = sha256(fragmentBytes)
    result.scope.fragment_installed = patchPath
    result.scope.fragment_installed_sha256 = sha256(appliedBytes)

    const appliedEntry = extractWorkspaceHost(appliedText, yaml).entry
    const appliedCfg = appliedEntry.config
    const provider = appliedCfg.goalObserver?.provider
    const model = appliedCfg.goalObserver?.model
    if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model) throw new Error('片段缺少 goalObserver.provider/model')
    if (!Array.isArray(appliedCfg.goalObserver?.rootSessionIds) || appliedCfg.goalObserver.rootSessionIds.length !== 1) throw new Error('片段必须只有一个 rootSessionId')
    const targetSession = appliedCfg.goalObserver.rootSessionIds[0]
    result.scope.synthetic_session = targetSession
    result.fragment = {
      source: fragmentSource,
      framework_root: frameworkRoot,
      plugin_entry: entryPath,
      entry_name: appliedEntry.name,
      applied_sha256: sha256(appliedBytes),
      installed_byte_identical: true,
      components_in_fragment: appliedCfg.components,
      provider,
      model,
    }
    check('generated fragment installed byte-for-byte', (await fs.readFile(patchPath)).equals(fragmentBytes))

    mods = await loadRuntimeModules(runtimeRoot)
    const profileContext = {
      name: 'kaggle-host-probe', dir: profileDir, patchPath,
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
      async *stream() { this.calls += 1; throw new Error('probe: real model calls are forbidden') }
    }
    const adapter = new OfflineAdapter()
    ctx.llm.registerAdapter([provider], adapter)
    ctx.provide('goals', { get: () => null, disarm: () => ({ activation: 'disarmed' }) })
    ctx.provide('profileContext', profileContext)

    lf = ctx.plugin(mods.Loader)
    await lf.await()
    const loader = ctx.get('loader')
    if (!loader) throw new Error('DSH Loader 服务未激活')
    const patches = mods.appBoot.readProfilePatches('dsh', profileContext)
    await mods.appBoot.mountRootInclude(ctx, configPath, patches)
    await loader.await()
    const rows = [...loader.entries()]
    result.loader = { entry_ids: rows.map(row => row.options?.id), entry_count: rows.length }
    const entry = rows.find(row => row.options?.id === 'workspace-host')
    if (!entry) throw new Error('真实 Loader 中没有 workspace-host 条目')
    await entry.fiber.await()
    check('loader entry name points to verified plugin', canon(entryFilePath(entry.options)) === canon(entryPath))
    const api = ctx.get(serviceNameFor(workspace))
    if (!api) throw new Error('workspace-host 服务未提供')
    const ready = await api.ready()
    result.components = { expected: [...COMPONENTS], actual: [...ready.components] }
    check('eight components loaded', ready.components.length === COMPONENTS.length &&
      [...ready.components].sort().join('|') === [...COMPONENTS].sort().join('|'), ready.components)
    check('workspace-host root matches isolated workspace', canon(api.projectRoot) === canon(workspace))
    check('workspace-host framework matches verified framework', canon(api.frameworkRoot) === canon(frameworkRoot))

    const route = { provider, model }
    const target = await ctx.agentLoop.create(targetSession, route, { cwd: workspace })
    const outsideId = 'session-' + randomUUID()
    const outside = await ctx.agentLoop.create(outsideId, route, { cwd: outsideDir })
    const childId = 'session-' + randomUUID()
    const childHandle = await ctx.agentLoop.createAgent(target.ctx, {
      sessionId: childId, agentOptions: route,
      meta: { cwd: workspace, origin: 'subagent', delegationDepth: 1, parentSession: targetSession },
      parentAgent: target,
    })
    const child = childHandle.agent
    await new Promise(resolve => setImmediate(resolve))

    const schemas = ctx.tools.schemas(target)
    const workspaceSchemas = schemas.filter(tool => TOOLS.includes(tool.name)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    const schemaRows = workspaceSchemas.map(tool => ({
      name: tool.name,
      parameters_type: tool.parameters?.type,
      property_count: Object.keys(tool.parameters?.properties ?? {}).length,
      required: tool.parameters?.required ?? [],
      additionalProperties: tool.parameters?.additionalProperties,
    }))
    result.tools = {
      expected: [...TOOLS],
      actual: workspaceSchemas.map(tool => tool.name),
      all_visible: schemas.map(tool => tool.name).sort(),
      schemas: schemaRows,
      schema_sha256: sha256(JSON.stringify(workspaceSchemas)),
    }
    check('exactly seven workspace tools registered', workspaceSchemas.length === TOOLS.length &&
      workspaceSchemas.map(tool => tool.name).join('|') === [...TOOLS].sort().join('|'), result.tools.actual)
    for (const row of schemaRows) {
      check(`tool schema ${row.name}`, row.parameters_type === 'object' && row.property_count > 0, row)
    }

    const observation = await api.installationObservation(targetSession)
    result.observation = observation
    check('host installationObservation session matches', observation.observed_session_id === targetSession)
    check('host installationObservation pid matches', observation.host_pid === process.pid)
    check('host installationObservation has eight components', Array.isArray(observation.components) && observation.components.length === 8)
    check('host installationObservation has seven tools', Array.isArray(observation.tool_names) && observation.tool_names.join('|') === [...TOOLS].sort().join('|'), observation.tool_names)
    check('host installationObservation schema hash matches probe', observation.schema_sha256 === result.tools.schema_sha256)
    check('host installationObservation candidate hash matches applied fragment', observation.candidate_sha256 === sha256(await fs.readFile(patchPath)))
    check('host installationObservation profile_dir matches isolated profile', observation.profile_dir === profileDir)
    check('host installationObservation project_root matches isolated workspace', canon(observation.project_root) === canon(workspace))
    check('host installationObservation model behavior not claimed', observation.model_behavior_verified === false)

    const outsideTools = ctx.tools.schemas(outside).filter(tool => TOOLS.includes(tool.name)).map(tool => tool.name).sort()
    const childTools = ctx.tools.schemas(child).filter(tool => TOOLS.includes(tool.name)).map(tool => tool.name).sort()
    let outsideObservationError
    let childObservationError
    try { await api.installationObservation(outsideId) } catch (error) { outsideObservationError = String(error?.message ?? error) }
    try { await api.installationObservation(childId) } catch (error) { childObservationError = String(error?.message ?? error) }
    result.scope_checks = {
      target_session: targetSession,
      target_mounted: api.sessionView(targetSession)?.mounted === true,
      outside_session: outsideId,
      outside_mounted: api.sessionView(outsideId)?.mounted === true,
      outside_workspace_tools: outsideTools,
      child_session: childId,
      child_mounted: api.sessionView(childId)?.mounted === true,
      child_workspace_tools: childTools,
      observer_eligible_target: api.observerEligible(targetSession),
      observer_eligible_outside: api.observerEligible(outsideId),
      observer_eligible_child: api.observerEligible(childId),
      outside_observation_rejected: outsideObservationError,
      child_observation_rejected: childObservationError,
    }
    check('target session mounted and observed', api.sessionView(targetSession)?.mounted === true)
    check('outside workspace session not mounted', api.sessionView(outsideId)?.mounted === false && outsideTools.length === 0, { outsideTools })
    check('subagent session not mounted', api.sessionView(childId)?.mounted === false && childTools.length === 0, { childTools })
    check('outside session rejected by host observation scope', /outside configured scope/.test(outsideObservationError ?? ''), outsideObservationError)
    check('subagent session rejected by host observation scope', typeof childObservationError === 'string' && childObservationError.length > 0, childObservationError)
    check('observer eligibility false for outside/subagent', api.observerEligible(outsideId) === false && api.observerEligible(childId) === false)

    await entry.fiber.dispose()
    const toolsAfterEntryDispose = ctx.tools.schemas(target).filter(tool => TOOLS.includes(tool.name)).map(tool => tool.name).sort()
    const serviceAfterEntryDispose = ctx.get(serviceNameFor(workspace), false)
    result.unload = {
      entry_disposed: true,
      workspace_tools_after_entry_dispose: toolsAfterEntryDispose,
      service_absent_after_entry_dispose: serviceAfterEntryDispose === undefined,
      workspaceHost_absent_after_entry_dispose: ctx.get('workspaceHost', false) === undefined,
    }
    check('unload removes all seven workspace tools', toolsAfterEntryDispose.length === 0, toolsAfterEntryDispose)
    check('unload removes workspace-host services', serviceAfterEntryDispose === undefined && ctx.get('workspaceHost', false) === undefined)
    try { await lf.dispose() } catch (error) { result.errors.push(`lf.dispose: ${String(error?.message ?? error)}`) }
    result.unload.loader_entries_after_dispose = [...(ctx.get('loader', false)?.entries?.() ?? [])].length

    await fs.writeFile(patchPath, '[]\n', 'utf8')
    const childReport = path.join(runDir, 'restart-child.json')
    const childArgs = [
      probePath, '--internal-child-absent', '--runtime-root', runtimeRoot,
      '--report', childReport, '--profile', profileDir, '--local', localDir,
      '--workspace', workspace, '--session', targetSession,
      '--provider', provider, '--model', model, '--store', restartStore, '--dsh-home', dshHome,
    ]
    const childRun = runSync([process.execPath, ...childArgs], { cwd: runDir, env, timeout: 120000 })
    await fs.writeFile(path.join(runDir, 'restart-child.stdout.log'), childRun.stdout ?? '')
    await fs.writeFile(path.join(runDir, 'restart-child.stderr.log'), childRun.stderr ?? '')
    let childData
    try { childData = JSON.parse(await fs.readFile(childReport, 'utf8')) } catch { childData = null }
    result.restart_process = {
      exit_status: childRun.status,
      report_path: childReport,
      parent_pid: process.pid,
      child_pid: childData?.pid ?? null,
      report: childData,
    }
    check('another process boots real SDK/Loader/Persistence', childData?.sdk_booted === true && childData?.loader_active === true)
    check('another process sees no enabled workspace-host after restart', childData?.workspace_host_absent === true &&
      childData?.service_absent === true && childData?.workspace_tools.length === 0 &&
      (childData?.workspace_host_entry_present === false || childData?.workspace_host_entry_disabled === true))
    check('child process is a different pid', Number.isInteger(childData?.pid) && childData.pid !== process.pid)
    check('real model never called', adapter.calls === 0)
    result.adapter_calls = adapter.calls
  } catch (error) {
    result.errors.push(error?.stack ? String(error.stack) : String(error))
  } finally {
    result.status = result.checks.length > 0 && result.checks.every(item => item.ok) && result.errors.length === 0 ? 'pass' : 'fail'
    result.finished_at = new Date().toISOString()
    try { await fs.writeFile(path.join(runDir, 'result.json'), JSON.stringify(result, null, 2) + '\n', 'utf8') } catch (error) {
      result.errors.push(`write result: ${String(error?.message ?? error)}`)
    }
    try { if (lf) await lf.dispose() } catch { /* 已在卸载检查中记录 */ }
    try { if (ctx) await ctx.fiber.dispose() } catch { /* 清理失败不改变已写结果 */ }
  }
  console.log(JSON.stringify({ schema: PROBE_SCHEMA, status: result.status, run_dir: runDir, result: path.join(runDir, 'result.json'), checks: result.checks.map(item => ({ name: item.name, ok: item.ok })), errors: result.errors }, null, 2))
  return result.status === 'pass' ? 0 : 1
}

async function childAbsent(args, runtimeRoot) {
  const report = args.report
  const data = {
    schema: PROBE_SCHEMA, pid: process.pid, parent_pid: process.ppid,
    runtime_root: runtimeRoot, profile: args.profile, workspace: args.workspace,
    session: args.session, sdk_booted: false, loader_active: false,
    workspace_host_absent: false, service_absent: false, workspace_tools: [],
    workspace_host_entry_present: false, workspace_host_entry_disabled: false,
    observation_rejected: null, errors: [],
  }
  let ctx
  let lf
  try {
    if (!args.profile || !args.workspace || !args.session || !args.provider || !args.model || !args.store || !args.report) {
      throw new Error('internal child mode missing required args')
    }
    const mods = await loadRuntimeModules(runtimeRoot)
    const profileDir = await fs.realpath(args.profile)
    const workspace = await fs.realpath(args.workspace)
    const profileContext = {
      name: 'kaggle-host-probe', dir: profileDir, patchPath: path.join(profileDir, 'cordis.patch.yml'),
      installAnchor: profileDir, cwd: profileDir, home: args.local, startedBundles: [], overlays: [],
    }
    ctx = new mods.Context()
    await mods.testkit.mountAgentLoopTestDependencies(ctx)
    const meterFiber = ctx.plugin(mods.TokenMeter)
    await meterFiber.await()
    await ctx.plugin(mods.Persistence, { root: args.store })
    await ctx.plugin(mods.Loop, { agents: [] })
    await ctx.plugin(mods.SessionQuery)
    await ctx.plugin(mods.SubagentRuntime)
    await ctx.plugin(mods.spawnProvider, { providerName: 'spawn' })
    class OfflineAdapter extends mods.llm.LlmAdapter {
      constructor() { super(); this.calls = 0 }
      async *stream() { this.calls += 1; throw new Error('probe: real model calls are forbidden') }
    }
    ctx.llm.registerAdapter([args.provider], new OfflineAdapter())
    ctx.provide('goals', { get: () => null, disarm: () => ({ activation: 'disarmed' }) })
    ctx.provide('profileContext', profileContext)
    lf = ctx.plugin(mods.Loader)
    await lf.await()
    const loader = ctx.get('loader')
    data.loader_active = Boolean(loader)
    if (!loader) throw new Error('loader service not active')
    const patches = mods.appBoot.readProfilePatches('dsh', profileContext)
    await mods.appBoot.mountRootInclude(ctx, path.join(profileDir, 'cordis.yml'), patches)
    await loader.await()
    data.loader_entries = [...loader.entries()].map(row => row.options?.id)
    const target = await ctx.agentLoop.create(args.session, { provider: args.provider, model: args.model }, { cwd: workspace })
    await new Promise(resolve => setImmediate(resolve))
    data.sdk_booted = Boolean(ctx.get('agents') && ctx.get('tools') && ctx.get('sessions') && ctx.get('llm'))
    data.workspace_tools = ctx.tools.schemas(target).filter(tool => TOOLS.includes(tool.name)).map(tool => tool.name).sort()
    data.workspace_host_absent = ctx.get('workspaceHost', false) === undefined
    data.service_absent = ctx.get(serviceNameFor(workspace), false) === undefined
    const workspaceHostRow = [...loader.entries()].find(row => row.options?.id === 'workspace-host')
    data.workspace_host_entry_present = Boolean(workspaceHostRow)
    data.workspace_host_entry_disabled = workspaceHostRow?.options?.disabled === true
    if (!(data.workspace_host_absent && data.service_absent && data.workspace_tools.length === 0)) {
      try {
        const probeApi = ctx.get(serviceNameFor(workspace), false)
        if (probeApi) await probeApi.installationObservation(args.session)
        data.observation_rejected = false
      } catch { data.observation_rejected = true }
    }
  } catch (error) {
    data.errors.push(error?.stack ? String(error.stack) : String(error))
  } finally {
    try { if (lf) await lf.dispose() } catch { /* ignore */ }
    try { if (ctx) await ctx.fiber.dispose() } catch { /* ignore */ }
    if (report) {
      try { await fs.writeFile(report, JSON.stringify(data, null, 2) + '\n', 'utf8') } catch (error) { data.errors.push(`write report: ${String(error?.message ?? error)}`) }
    }
  }
  const ok = data.sdk_booted && data.loader_active && data.workspace_host_absent && data.service_absent &&
    data.workspace_tools.length === 0 && data.errors.length === 0
  return ok ? 0 : 1
}

const code = await main()
process.exitCode = code
