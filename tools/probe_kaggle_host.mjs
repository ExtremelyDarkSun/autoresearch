// GENERATED-BY: DSH subagent kaggle-host-probe, 2026-12-15
// LAST-EDIT: 2026-12-17 离线请求工具表。此前：2026-12-17 六组件目标隔离及受控查询。此前：2026-12-17 查询本地模块图及缓存边界。此前：2026-12-17 区分依赖加载源、磁盘与未知状态。此前：2026-12-17 区分入口指纹与运行证据。此前：2026-12-16 六组件独立只读观察。此前： 2026-12-16 增加保留父观察者的六件装卸探针。此前： 2026-12-15；新增可选 --plugin-controls 真实宿主验证（workspace_plugins 管理工具、运行中切换/还原、身份拒绝、卸载与跨进程重启、原七工具定义不变），复核补充 plugins.isEnabled 会话 id gate 与停用后真实工具执行拒绝，默认模式保持原七工具检查。
// PURPOSE: 在隔离测试 profile 中由真实 DSH Loader 验证 workspace-host 八组件、八项研究工具 schema、作用域、卸载及另一进程恢复后消失；可选 --plugin-controls 额外验证管理工具、开关与持久化；不联网、不调用真实模型、不写真实 profile、不启动桌面。
// ORIGIN: tools/kaggle_host.py、kernel/hosts/dsh/tools/gen-profile-patch.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs、controls.mjs、switches.mjs、DSH app-boot/Loader/AgentLoop/ToolRuntime、DSH user-approval。
// CUMULATIVE-DELTA: 区分模拟请求和模型调用。此前：六组件按目标限定挂载与查询。此前：区分加载、解析和缓存命中。此前：区分依赖加载源、磁盘与未知状态。此前：增加只读版本核验，不将历史快照视为在线状态。此前：单独验证现存父服务、会话、组件和配置，不签发安装授权。此前： 六组件验证正式回执拒绝与临时配置、数据库字节还原。此前： 验证既有活根、旧项目与父服务原位恢复。此前： 首版重写：删除 --fragment 外部片段分支与路径重绑；默认只创建隔离环境并调用 kaggle_host.py，把生成的 fragment.yml 按字节原样装入全新隔离测试 profile；--out 默认系统临时目录并拒绝仓库、真实配置与部署路径。追加：可选 --plugin-controls 仅在该模式传入 CLI 开关与隔离默认模板，验证 workspace_plugins 额外工具、会话/工作区/默认值切换与还原、真宿主 approval 拒绝/允许、身份拒绝、卸载与跨进程重启；默认模式不挂审批、不初始化开关状态。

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
  'framework_repair', 'propose_experiment_plan', 'request_plan_audit', 'self_repair', 'submit_topic_report',
  'tool_catalog_gap', 'tool_catalog_scaffold', 'work_round',
])
const CONTROLS_TOOL = 'workspace_plugins'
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
    '  --plugin-controls     可选。额外验证 workspace_plugins 管理工具、运行中切换/还原与跨进程重启持久化；默认模式验证八项研究工具。',
    '  --keep-observer       独立六件模式：既有活根、父观察者与旧项目服务，原位装卸，不重启。',
    '  --help                显示本帮助。',
    '',
    '每次运行新建 <out>/probe-<随机>/，所有 DSH_HOME/DSH_PROFILE_DIR/workspace 都在其中。',
    '默认只创建隔离空 profile 与模拟环境，调用仓库 tools/kaggle_host.py 初始化空工作区并在',
    '<run>/fragment-out/fragment.yml 生成正式片段，再按字节原样装到全新隔离测试 profile。',
    '--plugin-controls 另传入 --plugin-controls 与隔离 runDir 内的默认模板路径，不写真实配置。',
    '结果：<run>/result.json；另含 fragment-original.yml、restart-child.json、controls-restart-child.json 与子进程日志。',
    '退出码：0 全部检查通过；1 有检查失败或异常；2 参数/环境不成立。',
  ].join('\n')
}

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--internal-child-absent') out.internalChildAbsent = true
    else if (arg === '--internal-child-controls') out.internalChildControls = true
    else if (arg === '--keep-observer') { out.keepObserver = true; out.pluginControls = true }
    else if (arg === '--plugin-controls') out.pluginControls = true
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
  if (args.internalChildControls) return childControls(args, runtimeRoot)
  const stopCapture = args.keepObserver ? (await import('../kernel/hosts/dsh/dependency-observation.mjs')).captureDependencyLoads() : null
  const pluginControls = args.pluginControls === true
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
  const controlsRestartStore = path.join(runDir, 'controls-restart-session-store')
  const pluginDefaultsPath = path.join(runDir, 'plugin-defaults.json')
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

  const runDirs = [dshHome, profileDir, sdkProfileDir, localDir, storeDir, restartStore, outsideDir, ...(pluginControls ? [controlsRestartStore] : [])]
  for (const dir of runDirs) await fs.mkdir(dir, { recursive: true })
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
      plugin_controls: pluginControls,
      ...(pluginControls ? { plugin_defaults_path: pluginDefaultsPath } : {}),
    },
    simulation: {
      session: 'synthetic session id created by real AgentLoop/AgentRegistry',
      llm_adapter: 'offline LlmAdapter registered for the fragment provider; stream throws if called',
      goals_service: 'minimal host service returning null; no goal/topic/observer run',
      host_plugin: 'real workspace-host imported and mounted by real DSH Loader from the fragment',
      approvals: pluginControls ? 'real DSH user-approval service with a deterministic local answerer (no human UI, no network)' : 'not mounted in default mode',
    },
    checks: [],
    errors: [],
  }
  const check = (name, ok, detail) => {
    result.checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) })
    return Boolean(ok)
  }
  const patchPath = path.join(profileDir, 'cordis.patch.yml')
  // 只在新建的隔离目录验证字节回退；不能作为真实安装授权或加载回执。
  const baseline = Buffer.from('# isolated pre-existing profile patch\n[]\n')
  const databaseFile = path.join(workspace,'.autoresearch','runtime.sqlite3')
  if (args.keepObserver) await fs.writeFile(patchPath,baseline,{flag:'wx'})
  const configPath = path.join(profileDir, 'cordis.yml')
  const writablePaths = [dshHome, profileDir, sdkProfileDir, fragmentOut, workspace, localDir, storeDir, restartStore, outsideDir, patchPath, configPath,
    ...(pluginControls ? [pluginDefaultsPath, controlsRestartStore] : [])]
  check('all probe writable paths are under run_dir', writablePaths.every(item => within(runDir, item)))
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
    const pythonArgs = [
      python, '-X', 'utf8', '-B', path.join(repoRoot, 'tools', 'kaggle_host.py'),
      '--project-root', workspace,
      '--runtime-root', runtimeRoot,
      '--sdk-profile-dir', sdkProfileDir,
      '--provider', 'probe',
      '--model', 'offline',
      '--session', sessionId,
      '--out', fragmentOut,
    ]
    if (pluginControls) pythonArgs.push('--plugin-controls', '--plugin-defaults-path', pluginDefaultsPath)
    const pythonRun = runSync(pythonArgs, { cwd: runDir, env, timeout: 180000 })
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
      plugin_controls: kaggleHost.plugin_controls,
      plugin_defaults_path: kaggleHost.plugin_defaults_path ?? null,
    }
    if (kaggleHost.plugin_controls !== pluginControls) throw new Error('kaggle_host.py 返回的 plugin_controls 与调用参数不一致')
    if (pluginControls) {
      if (typeof kaggleHost.plugin_defaults_path !== 'string' || canon(kaggleHost.plugin_defaults_path) !== canon(pluginDefaultsPath)) {
        throw new Error('kaggle_host.py 返回的默认模板路径不是本次隔离路径')
      }
    } else if (kaggleHost.plugin_defaults_path !== null) {
      throw new Error('默认模式不应返回 plugin_defaults_path')
    }
    check('kaggle_host.py initialized isolated workspace', kaggleHost.initialized_workspace === true &&
      fss.existsSync(path.join(workspace, '.autoresearch', 'runtime.sqlite3')) &&
      fss.existsSync(path.join(workspace, '.autoresearch', 'layout-manifest.json')))
    if (args.keepObserver) {
      const out = path.join(runDir, 'companion')
      result.rollback = {before:sha256(await fs.readFile(patchPath)),database_before:sha256(await fs.readFile(databaseFile))}
      const prepared = runSync([python, '-X','utf8','-B',path.join(repoRoot,'research.py'),'install','--prepare','--keep-observer',
        '--workspace',workspace,'--runtime-root',runtimeRoot,'--sdk-profile-dir',sdkProfileDir,'--provider','probe',
        '--model','offline','--session',sessionId,'--out',out], {cwd:runDir,env,timeout:180000})
      if (prepared.status !== 0) throw new Error(prepared.stderr || prepared.stdout)
      const info = JSON.parse(prepared.stdout)
      if (!info.ok || info.initialized_workspace || info.status !== 'fragment-ready-not-loaded') throw new Error('invalid companion preparation')
      result.scope.mode = 'keep-observer'
      result.scope.fragment_out = out
      delete result.scope.plugin_defaults_path
      result.companion = info
      const policy = info.maintenance?.plugins
      check('prepare only; no install authorization or execution',policy?.decision==='controlled' && policy.authorized===false && policy.executed===false)
      check('preparation leaves profile intact',sha256(await fs.readFile(patchPath))===result.rollback.before)
      const challenge = randomUUID().replaceAll('-','')
      const nonceInput = path.join(runDir,'nonce-rejection.json')
      await fs.writeFile(nonceInput,JSON.stringify({workspace,plugins:{'workspace-host':{
        enabled:true,runtimeRoot,profileDir:sdkProfileDir,pythonExecutable:python,provider:'probe',model:'offline',
        rootSessionIds:[sessionId],keepObserver:true,pluginControls:true,installationNonce:challenge,
      }}}),{flag:'wx'})
      const negative = runSync([process.execPath,path.join(repoRoot,'kernel/hosts/dsh/tools/gen-profile-patch.mjs'),'--deployment',nonceInput],{cwd:runDir,env})
      result.formal = {target_session:sessionId,negative_test_nonce:challenge,nonce_rejection:negative.stderr.trim(),
        install_nonce:null,loaded_nonce:null,paired:false,real_install_performed:false}
      check('companion refuses inherited installationNonce',negative.status===1 && negative.stderr.includes('no installationNonce required'))
    }
    fragmentSource = path.join(result.scope.fragment_out, 'fragment.yml')
    const generated = result.companion ?? kaggleHost
    if (canon(generated.fragment) !== canon(fragmentSource)) throw new Error('kaggle_host.py 返回的片段路径不是本次新目录')
    const fragmentBytes = await fs.readFile(fragmentSource)
    if (sha256(fragmentBytes) !== generated.fragment_sha256) throw new Error('片段字节与 kaggle_host.py 回报摘要不一致')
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
    const routeKey = args.keepObserver ? 'externalObserver' : 'goalObserver'
    if (cfg[routeKey]?.rootSessionIds?.length !== 1 || cfg[routeKey].rootSessionIds[0] !== sessionId) throw new Error('生成片段的目标会话与本次合成会话不一致')
    if ('installationNonce' in cfg) throw new Error('仓库自有片段不应包含 installationNonce')
    if (pluginControls) {
      if (appliedText.includes('pluginControls: true') === false || cfg.pluginControls !== true) throw new Error('开关模式片段必须包含 pluginControls: true')
      if (args.keepObserver ? ('goalObserver' in cfg || 'pluginDefaultsPath' in cfg) : (typeof cfg.pluginDefaultsPath !== 'string' || canon(cfg.pluginDefaultsPath) !== canon(pluginDefaultsPath))) throw new Error('开关模式片段没有使用本次隔离默认模板路径')
    } else if ('pluginControls' in cfg || 'pluginDefaultsPath' in cfg) {
      throw new Error('默认模式片段不应包含 pluginControls/pluginDefaultsPath')
    }
    appliedBytes = fragmentBytes
    await fs.writeFile(patchPath, appliedBytes)
    if (!(await fs.readFile(patchPath)).equals(fragmentBytes)) throw new Error('片段未按字节原样装入测试 profile')
    result.scope.fragment_generated = fragmentSource
    result.scope.fragment_generated_sha256 = sha256(fragmentBytes)
    result.scope.fragment_installed = patchPath
    result.scope.fragment_installed_sha256 = sha256(appliedBytes)

    const appliedEntry = extractWorkspaceHost(appliedText, yaml).entry
    const appliedCfg = appliedEntry.config
    const provider = appliedCfg[routeKey]?.provider
    const model = appliedCfg[routeKey]?.model
    if (typeof provider !== 'string' || !provider || typeof model !== 'string' || !model) throw new Error('片段缺少 goalObserver.provider/model')
    if (!Array.isArray(appliedCfg[routeKey]?.rootSessionIds) || appliedCfg[routeKey].rootSessionIds.length !== 1) throw new Error('片段必须只有一个 rootSessionId')
    const targetSession = appliedCfg[routeKey].rootSessionIds[0]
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
      plugin_controls: appliedCfg.pluginControls === true,
      plugin_defaults_path: appliedCfg.pluginDefaultsPath ?? null,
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
      constructor() { super(); this.calls = 0; this.unexpected = 0 }
      async *stream(options) {
        this.calls++
        if (!this.expected || this.expected!==options.sessionId || this.packet) {
          this.unexpected++
          throw Error('unexpected offline request')
        }
        this.packet=(options.tools??[]).map(tool=>tool.name).sort()
        yield {type:'block-start',index:0,blockType:'text'}
        yield {type:'text-delta',index:0,text:'OK'}
        yield {type:'block-end',index:0,block:{type:'text',text:'OK'}}
        yield {type:'usage',usage:{inputTokens:1,outputTokens:1}}
        yield {type:'finish',reason:{kind:'stop'}}
      }
      async capture(agent) {
        this.expected=agent.session.id
        this.packet=null
        try {
          agent.followup({id:randomUUID(),source:{kind:'user'},content:[{type:'text',text:'Offline schema probe'}]})
          await agent.whenIdle()
          if (!this.packet) throw Error('missing offline request: '+agent.session.snapshotEvents().slice(-5).map(e=>e.type))
          return this.packet
        } finally { this.expected=null }
      }
    }
    const adapter = new OfflineAdapter()
    ctx.llm.registerAdapter([provider], adapter)
    ctx.provide('goals', { get: () => null, disarm: () => ({ activation: 'disarmed' }) })
    ctx.provide('profileContext', profileContext)
    if (pluginControls) {
      const approvalModule = await import(pathToFileURL(path.join(runtimeRoot, 'packages', 'interaction', 'user-approval', 'lib', 'index.js')).href)
      const approvalFiber = ctx.plugin(approvalModule.default, { policy: 'ask' })
      await approvalFiber.await()
      if (!ctx.get('approval', false)) throw new Error('真实 approval 服务未激活')
    }

    lf = ctx.plugin(mods.Loader)
    await lf.await()
    const loader = ctx.get('loader')
    if (!loader) throw new Error('DSH Loader 服务未激活')
    let previous
    if (args.keepObserver) {
      const observer = await import('../kernel/hosts/dsh/plugins/goal-observer/index.mjs')
      const rounds = await import('../kernel/adapters/dsh-source/dsh-work-round/index.mjs')
      const old = ctx.plugin(observer, {enabled:true, mode:'continuable',disarmOnDispose:false,provider,model,
        profileDir:sdkProfileDir,identityPath:path.join(outsideDir,'identity.json'),rootSessionIds:[targetSession]})
      await old.await()
      const prior = ctx.plugin(rounds,{projectRoot:outsideDir,frameworkRoot:repoRoot,profileDir:sdkProfileDir,
        pythonExe:python,stateDir:path.join(runDir,'old-round-state'),preflightStatus:false})
      await prior.await()
      const target = await ctx.agentLoop.create(targetSession,{provider,model},{cwd:workspace})
      const outside = await ctx.agentLoop.create('session-'+randomUUID(),{provider,model},{cwd:outsideDir})
      const peer = await ctx.agentLoop.create('session-'+randomUUID(),{provider,model},{cwd:workspace})
      const child = (await ctx.agentLoop.createAgent(target.ctx,{sessionId:'session-'+randomUUID(),agentOptions:{provider,model},
        meta:{cwd:workspace,origin:'subagent',delegationDepth:1,parentSession:targetSession},parentAgent:target})).agent
      const names = agent => ctx.tools.schemas(agent).map(t=>t.name).sort()
      const snapshot = () => ({target:names(target),outside:names(outside),peer:names(peer),child:names(child)})
      previous = {peer,names,notify:ctx.get('goalObserver').notifyQuestion,target, outside, child, snapshot, before:snapshot(), observer:ctx.get('goalObserver'), rounds:ctx.get('workRound')}
      result.requestTools={}
      previous.capture=async (phase,extra={})=>{
        const packet=result.requestTools[phase]={}
        for (const [name,agent] of Object.entries({target,peer,outside,child,...extra})) packet[name]=await adapter.capture(agent)
      }
      await previous.capture('before')
      result.simulation.parent = 'real framework observer plugin and work-round, synthetic legacy scope, no goal execution'
      check('parent services active before mount',!!previous.observer && previous.before.outside.includes('work_round'))
    }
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
    if (args.keepObserver) {
      const {target, snapshot, before, observer, rounds} = previous
      const expected = COMPONENTS.filter(id=>!['self-repair','goal-observer'].includes(id))
      const required = ['propose_experiment_plan','request_plan_audit','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','work_round','workspace_framework_repair','workspace_plugins']
      const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
      const parentIntact = () => ctx.get('goalObserver',false) === observer && ctx.get('workRound',false) === rounds
      const mounted = snapshot()
      const latePeer=await ctx.agentLoop.create('session-'+randomUUID(),{provider,model},{cwd:workspace})
      await previous.capture('mounted',{latePeer})
      const packets=result.requestTools
      check('offline adapter sees exactly eight additions',same(packets.mounted.target,[...packets.before.target,...required].sort()) &&
        required.every(name=>packets.mounted.target.filter(t=>t===name).length===1))
      check('offline adapter isolates non-target agents',['outside','peer','child'].every(k=>same(packets.before[k],packets.mounted[k])) && same(packets.before.peer,packets.mounted.latePeer))
      const intact=()=>parentIntact() && observer.notifyQuestion===previous.notify
      check('handoff endpoint identity retained',intact())
      check('same workspace non-target roots unchanged',same(before.peer,mounted.peer) && same(before.peer,previous.names(latePeer)))
      result.components = {expected,actual:ready.components}
      result.lifecycle = {pid:process.pid,before,mounted,required}
      check('exact six components',same(expected,ready.components) && same(expected,appliedCfg.components))
      check('prepared and loaded target match',target.session.id===result.formal.target_session && target.session.id===targetSession)
      result.rollback.loaded=sha256(await fs.readFile(patchPath))
      check('prepared fragment hash matches live patch',result.rollback.loaded===generated.fragment_sha256)
      try { await api.installationObservation(targetSession) }
      catch(error) { result.formal.observation_error=error.message }
      check('eight-component receipt not issued for six',result.formal.observation_error==='installation: incomplete workspace')
      check('same preexisting root',ctx.agents.get(target.id)===target)
      check('all eight tool schemas added exactly once',same(mounted.target,[...before.target,...required].sort()) &&
        required.every(name=>ctx.tools.schemas(target).some(t=>t.name===name && Object.keys(t.parameters?.properties??{}).length>0)))
      check('existing child and old project unchanged',same(before.child,mounted.child) && same(before.outside,mounted.outside))
      const observed=api.plugins.state(targetSession).observed
      check('only parent observer installed; no local handoff',parentIntact() && !api.observerEligible(targetSession) &&
        observed.externalObserver?.servicePresent && observed.externalObserver.questionBridgeInstalled===false && !observed.loaded['goal-observer'])
      check('workspace round service mounted',api.sessionView(targetSession)?.mounted===true)
      const observe = (id=targetSession) => api.companionObservation(id)
      result.loaded=observed.loaded
      const record = result.companionObservation = await observe()
      const refusals = result.companionRefusals = {}
      const reject = async (name,action,reason) => {
        try { await action() } catch (error) { refusals[name]=error.code??error.message }
        check('observation rejects '+name,refusals[name]===reason,refusals[name])
      }
      const schemas = ctx.tools.schemas(target).filter(t=>required.includes(t.name)).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
      check('separate read-only six-component observation',record.schema==='workspace-host-companion-observation/v1' &&
        record.read_only && !record.authorized && !record.paired && !record.model_behavior_verified &&
        record.observed_session_id===targetSession && record.target_session===targetSession && record.external_observer.same_service &&
        same(record.components,[...expected].sort()) && same(record.tool_names,required) && record.candidate_sha256===generated.fragment_sha256 &&
        record.schema_sha256===sha256(JSON.stringify(schemas)) && /^[a-f0-9]{64}$/.test(record.config_sha256))
      const inspectRelease = () => api.releaseObservation(targetSession)
      const {queryWorkspaceRelease}=await import('../kernel/hosts/dsh/tools/query-workspace-release.mjs')
      const query=(info=generated,id=targetSession)=>queryWorkspaceRelease(ctx,info,id)
      const release = result.releaseObservation = await query()
      check('prepared query uses live process',release.host_pid===process.pid && release.candidate_sha256===generated.fragment_sha256)
      await reject('query peer',()=>query(generated,previous.peer.session.id),'query: invalid scope')
      await reject('query stale digest',()=>query({...generated,fragment_sha256:'0'.repeat(64)}),'query: scope changed')
      check('selected ESM loader sources match disk',Object.values(release.dependencies.modules).every(x=>x.state==='match'))
      const cov=release.coverage
      check('all known local modules observed under wrapper',cov.active && !cov.unlisted && !cov.complete &&
        Object.values(cov.modules).length>30 && Object.values(cov.modules).every(x=>x.state==='match' && x.reached))
      const fps = Object.values(release.fingerprints)
      check('six live entries and host match on-disk function text',fps.length===7 && fps.every(x=>
        x.disk_contains_apply && /^[a-f0-9]{64}$/.test(x.disk_entry_sha256) && /^[a-f0-9]{64}$/.test(x.memory_apply_sha256)) &&
        release.full_module_version_verified===false && !release.authorized && !release.model_behavior_verified)
      check('repeat query keeps memory fingerprint',same(release.fingerprints,(await inspectRelease()).fingerprints))
      await reject('wrong session',()=>observe(previous.outside.session.id),'companion: not ready or wrong session')
      // 只在隔离 Loader 上模拟服务不可见；不卸载、不替换原服务。
      const override = async (object,key,wrap,action) => {
        const own = Object.getOwnPropertyDescriptor(object,key)
        // Cordis 在读取属性时按接收者绑定作用域，不能把根的 get 借给隔离子作用域。
        const replacement = {configurable:true,value:wrap(function(...args){
          if (own) Object.defineProperty(object,key,own)
          else delete object[key]
          try { return this[key](...args) } finally { Object.defineProperty(object,key,replacement) }
        })}
        Object.defineProperty(object,key,replacement)
        try { await action() } finally {
          if (own) Object.defineProperty(object,key,own)
          else delete object[key]
        }
      }
      await override(ctx,'get',lookup=>function(name,...args){
        if (previous.hidden===name) return undefined
        return lookup.call(this,name,...args)
      },async()=>{
        check('service fault harness preserves full baseline',same(record,await observe()))
        for(const [service,reason] of [['frameworkRepair','companion: incomplete components'],['goalObserver','companion: external observer changed']]) {
          previous.hidden=service
          try { await reject(service,observe,reason) } finally { previous.hidden=null }
        }
      })
      await override(ctx.tools,'schemas',original=>function(agent,...args){
        const list=original.call(this,agent,...args)
        return agent===target ? [...list,list.find(t=>t.name==='work_round')] : list
      },()=>reject('duplicate tool',observe,'companion: missing, duplicate or invalid tools'))
      await fs.appendFile(patchPath,'\n# isolated drift\n')
      try { await reject('changed profile',observe,'companion: profile changed'); await reject('release drift',inspectRelease,'companion: profile changed') } finally { await fs.writeFile(patchPath,appliedBytes) }
      check('observation stable after restoration',same(record,await observe()) && parentIntact())
      stopCapture()
      const stopped = await inspectRelease()
      const unknown = result.afterCapture = stopped.dependencies
      check('coverage invalidated on stop',!stopped.coverage.active && Object.values(stopped.coverage.modules).every(x=>x.state==='unknown'))
      check('no dependency evidence after capture stops',Object.values(unknown.modules).every(x=>x.state==='unknown' && x.loader_source_sha256===null))
      await entry.fiber.dispose()
      await reject('disposed',observe,'E_WORKSPACE_HOST_DISPOSED')
      await reject('release disposed',inspectRelease,'E_WORKSPACE_HOST_DISPOSED')
      await reject('unmounted query',()=>query(),'query: unavailable')
      check('handoff and new non-target root restored',intact() && same(before.peer,previous.names(latePeer)))
      await previous.capture('after',{latePeer})
      check('offline adapter tools restored',same(packets.after,{...packets.before,latePeer:packets.before.peer}))
      result.lifecycle.after=snapshot()
      check('all tool lists restored on same live agents',same(before,result.lifecycle.after) && ctx.agents.get(target.id)===target)
      check('only new services removed',parentIntact() && !ctx.get(serviceNameFor(workspace),false) && !ctx.get('workspaceHost',false))
      check('stale gate closed',api.isPluginEnabled('plan-author',target)===false)
      check('only expected offline requests',adapter.unexpected===0 && adapter.calls===14)
      await lf.dispose()
      lf=null
      if (!(await fs.readFile(patchPath)).equals(appliedBytes)) throw new Error('isolated patch changed; refuse rollback')
      await fs.writeFile(patchPath,baseline)
      result.rollback.after=sha256(await fs.readFile(patchPath))
      result.rollback.database_after=sha256(await fs.readFile(databaseFile))
      check('profile patch restored byte for byte',result.rollback.before===result.rollback.after && result.rollback.loaded!==result.rollback.before)
      check('isolated database byte-identical',result.rollback.database_before===result.rollback.database_after)
    } else {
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
    const controlSchemas = schemas.filter(tool => tool.name === CONTROLS_TOOL)
    const allWorkspaceToolNames = schemas.filter(tool => TOOLS.includes(tool.name) || tool.name === CONTROLS_TOOL).map(tool => tool.name).sort()
    const schemaRows = workspaceSchemas.map(tool => ({
      name: tool.name,
      parameters_type: tool.parameters?.type,
      property_count: Object.keys(tool.parameters?.properties ?? {}).length,
      required: tool.parameters?.required ?? [],
      additionalProperties: tool.parameters?.additionalProperties,
    }))
    const controlSchemaRows = controlSchemas.map(tool => ({
      name: tool.name,
      parameters_type: tool.parameters?.type,
      property_count: Object.keys(tool.parameters?.properties ?? {}).length,
      properties: Object.keys(tool.parameters?.properties ?? {}).sort(),
      required: tool.parameters?.required ?? [],
      additionalProperties: tool.parameters?.additionalProperties,
    }))
    result.tools = {
      expected: [...TOOLS],
      actual: workspaceSchemas.map(tool => tool.name),
      all_visible: schemas.map(tool => tool.name).sort(),
      schemas: schemaRows,
      schema_sha256: sha256(JSON.stringify(workspaceSchemas)),
      workspace_tool_names: allWorkspaceToolNames,
      plugin_controls: pluginControls,
      control_schemas: controlSchemaRows,
    }
    check('exactly eight workspace tools registered', workspaceSchemas.length === TOOLS.length &&
      workspaceSchemas.map(tool => tool.name).join('|') === [...TOOLS].sort().join('|'), result.tools.actual)
    for (const row of schemaRows) {
      check(`tool schema ${row.name}`, row.parameters_type === 'object' && row.property_count > 0, row)
    }
    if (pluginControls) {
      const control = controlSchemas[0]
      const properties = control?.parameters?.properties ?? {}
      check('workspace_plugins management tool registered once', controlSchemas.length === 1, controlSchemaRows)
      check('workspace_plugins schema shape', control?.parameters?.type === 'object' &&
        control?.parameters?.additionalProperties === false &&
        Array.isArray(control?.parameters?.required) && control.parameters.required.includes('action') &&
        Array.isArray(properties.action?.enum) && ['status', 'enable', 'disable', 'reset', 'undo'].every(value => properties.action.enum.includes(value)) &&
        Array.isArray(properties.scope?.enum) && ['session', 'workspace', 'defaults'].every(value => properties.scope.enum.includes(value)) &&
        properties.plugin?.type === 'string', controlSchemaRows[0])
      check('workspace tools are original eight plus management tool', allWorkspaceToolNames.length === TOOLS.length + 1 &&
        allWorkspaceToolNames.join('|') === [...TOOLS, CONTROLS_TOOL].sort().join('|'), allWorkspaceToolNames)
      check('outside and subagent do not see workspace_plugins',
        !ctx.tools.schemas(outside).some(tool => tool.name === CONTROLS_TOOL) &&
        !ctx.tools.schemas(child).some(tool => tool.name === CONTROLS_TOOL) &&
        !ctx.tools.schemas(outside).some(tool => TOOLS.includes(tool.name)) &&
        !ctx.tools.schemas(child).some(tool => TOOLS.includes(tool.name)))
    } else {
      check('default mode does not register workspace_plugins', controlSchemas.length === 0 && allWorkspaceToolNames.length === TOOLS.length &&
        api.pluginControls === false && !fss.existsSync(path.join(workspace, '.autoresearch', 'plugin-switches.json')))
    }

    const observation = await api.installationObservation(targetSession)
    result.observation = observation
    check('host installationObservation session matches', observation.observed_session_id === targetSession)
    check('host installationObservation pid matches', observation.host_pid === process.pid)
    check('host installationObservation has eight components', Array.isArray(observation.components) && observation.components.length === 8)
    check('host installationObservation has eight tools', Array.isArray(observation.tool_names) && observation.tool_names.join('|') === [...TOOLS].sort().join('|'), observation.tool_names)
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

    let controlTool = null
    if (pluginControls) {
      const stateFile = path.join(workspace, '.autoresearch', 'plugin-switches.json')
      const initialState = api.plugins.state(targetSession)
      const initialSummary = {
        controls: initialState.controls,
        locked: initialState.locked,
        effective: initialState.effective,
        sources: Object.fromEntries(Object.entries(initialState.components ?? {}).map(([id, state]) => [id, state.source])),
        observed: initialState.observed,
      }
      result.plugin_controls = {
        enabled: api.pluginControls === true,
        defaults_path: pluginDefaultsPath,
        state_file: stateFile,
        initial: initialSummary,
      }
      check('plugin controls enabled in host', api.pluginControls === true && initialState.controls === 'enabled')
      check('plugin controls status shape from controller', initialState.sessionId === targetSession &&
        Array.isArray(initialState.locked) && initialState.locked.includes('tool-catalog') &&
        initialState.components?.['plan-author']?.effective === true &&
        initialState.components?.['status-review']?.effective === true &&
        initialState.components?.['kaggle-context']?.effective === false &&
        initialState.components?.['kaggle-tool-view']?.effective === false,
      { effective: initialState.effective, sources: initialSummary.sources })
      check('plugin controls observed state reports live host and boundaries',
        initialState.observed?.active === true &&
        initialState.observed?.session?.id === targetSession &&
        initialState.observed?.session?.liveRootInWorkspace === true &&
        initialState.observed?.managementTool?.available === true &&
        initialState.observed?.managementTool?.mountedSessions >= 1 &&
        initialState.observed?.contextEntry?.available === true &&
        initialState.observed?.contextEntry?.moduleLoaded === true &&
        initialState.observed?.contextEntry?.sdkAutoConsumes === false &&
        /当前 SDK 不能自动消费上下文入口/.test(initialState.observed?.contextEntry?.note ?? '') &&
        initialState.observed?.toolView?.moduleLoaded === true &&
        initialState.observed?.toolView?.boundSessions >= 1,
      initialState.observed)
      check('plugin controls state file initialized with frozen defaults for isolated workspace',
        initialState.defaultsPath === pluginDefaultsPath &&
        fss.existsSync(stateFile) &&
        JSON.stringify(JSON.parse(await fs.readFile(stateFile, 'utf8')).frozenDefaults) === '{}' &&
        JSON.stringify(JSON.parse(await fs.readFile(stateFile, 'utf8')).workspace) === '{}')
      check('plugin controls gate allows live workspace root and refuses outside/subagent',
        api.isPluginEnabled('plan-author', target) === true &&
        api.isPluginEnabled('plan-author', targetSession) === true &&
        api.plugins.isEnabled('plan-author', targetSession) === true &&
        api.plugins.isEnabled('plan-author', target) === true &&
        api.isPluginEnabled('plan-author', outside) === false &&
        api.isPluginEnabled('plan-author', child) === false &&
        api.pluginEpoch(target) !== null && api.pluginEpoch(outside) === null && api.pluginEpoch(child) === null)
      check('plugins.isEnabled enforces live-root/workspace gate for session ids',
        api.plugins.isEnabled('plan-author', targetSession) === true &&
        api.plugins.isEnabled('plan-author', outsideId) === false &&
        api.plugins.isEnabled('plan-author', childId) === false &&
        api.plugins.isEnabled('plan-author', 'session-missing') === false,
        { outside: api.plugins.isEnabled('plan-author', outsideId), child: api.plugins.isEnabled('plan-author', childId) })

      const runWorkspacePlugins = async (agent, toolArgs, label) => {
        const response = await ctx.tools.execute({
          name: CONTROLS_TOOL, arguments: toolArgs, agent,
          callId: `probe-controls-${label}-${randomUUID()}`,
          signal: new AbortController().signal,
        })
        const text = (response.content ?? []).filter(item => item.type === 'text').map(item => item.text).join('\n')
        let value = null
        try { value = JSON.parse(text) } catch { /* 拒绝或未知工具不是 JSON */ }
        return { isError: response.isError === true, text, value }
      }
      const callControlDefinition = async (agent, toolArgs) => {
        try {
          return { ok: true, value: await controlTool.execute(toolArgs, { agent, callId: `probe-def-${randomUUID()}`, signal: new AbortController().signal }) }
        } catch (error) {
          return { ok: false, error: String(error?.message ?? error), code: error?.code }
        }
      }

      const statusViaTool = await runWorkspacePlugins(target, { action: 'status' }, 'status')
      check('workspace_plugins status works through real tool runtime',
        !statusViaTool.isError && statusViaTool.value?.ok === true && statusViaTool.value?.tool === CONTROLS_TOOL &&
        statusViaTool.value?.status?.controls === 'enabled' &&
        statusViaTool.value?.status?.components?.['plan-author']?.effective === true &&
        statusViaTool.value?.status?.observed?.managementTool?.available === true &&
        statusViaTool.value?.status?.observed?.session?.liveRootInWorkspace === true &&
        statusViaTool.value?.status?.observed?.contextEntry?.sdkAutoConsumes === false,
        statusViaTool.isError ? statusViaTool.text : undefined)

      controlTool = ctx.tools.get(CONTROLS_TOOL, target)
      check('workspace_plugins definition exists for authorized root only', Boolean(controlTool) &&
        ctx.tools.get(CONTROLS_TOOL, outside) === undefined && ctx.tools.get(CONTROLS_TOOL, child) === undefined)

      const outsideCall = await runWorkspacePlugins(outside, { action: 'status' }, 'outside')
      const childCall = await runWorkspacePlugins(child, { action: 'status' }, 'child')
      check('workspace_plugins execution refused for outside and subagent', outsideCall.isError && childCall.isError &&
        /unknown tool/i.test(outsideCall.text) && /unknown tool/i.test(childCall.text),
      { outside: outsideCall.text, child: childCall.text })

      const identityProbes = {}
      for (const [label, candidate] of [['outside', outside], ['child', child], ['clone', { ...target }], ['null', null]]) {
        identityProbes[label] = await callControlDefinition(candidate, { action: 'status' })
      }
      check('workspace_plugins definition rejects non-live or forged identity',
        ['outside', 'child', 'clone', 'null'].every(label => identityProbes[label].ok === false && /仅允许当前工作区已授权/.test(identityProbes[label].error)),
        identityProbes)

      const forged = await runWorkspacePlugins(target, { action: 'disable', scope: 'session', plugin: 'plan-author', sessionId: outsideId }, 'forged')
      check('workspace_plugins rejects forged sessionId argument', forged.isError &&
        /不接受字段|sessionId/.test(forged.text) && api.plugins.isEnabled('plan-author', targetSession) === true, forged.text)

      const approvalRequests = []
      let approvalOutcome = 'rejected'
      const offApproval = ctx.on('approval/request', (request, next) => {
        if (request?.toolName !== CONTROLS_TOOL) return next()
        approvalRequests.push({ toolName: request.toolName, reason: request.reason, agentSessionId: request.agent?.session?.id })
        return approvalOutcome
      })
      target.session.append('turn/start', { turn: 1 })

      const lockedCall = await runWorkspacePlugins(target, { action: 'disable', scope: 'workspace', plugin: 'tool-catalog' }, 'locked')
      check('workspace_plugins refuses locked plugins before approval',
        lockedCall.isError && /安全锁定|不可开关/.test(lockedCall.text) &&
        approvalRequests.length === 0 && api.plugins.isEnabled('tool-catalog', targetSession) === true, lockedCall.text)

      const changeEvents = []
      const offChange = api.plugins.onChange(event => changeEvents.push({ type: event.type, scope: event.scope, action: event.action, plugin: event.plugin }))
      const epochBefore = api.pluginEpoch(target)
      const disabledPlan = await runWorkspacePlugins(target, { action: 'disable', scope: 'session', plugin: 'plan-author' }, 'disable-plan')
      const epochAfterDisable = api.pluginEpoch(target)
      check('workspace_plugins disables plan-author at runtime for current session',
        !disabledPlan.isError && disabledPlan.value?.ok === true &&
        disabledPlan.value?.status?.components?.['plan-author']?.effective === false &&
        api.plugins.isEnabled('plan-author', targetSession) === false &&
        api.isPluginEnabled('plan-author', target) === false &&
        api.isPluginEnabled('plan-author', outside) === false, disabledPlan.isError ? disabledPlan.text : undefined)
      const disabledPlanTool = ctx.tools.get('propose_experiment_plan', target)
      let disabledPlanEffectError = null
      if (disabledPlanTool) {
        try {
          await disabledPlanTool.execute({
            design: {
              workflow_id: 'probe-disabled-plan', experiment: 'probe-disabled-plan',
              objective: '验证停用后的方案作者入口拒绝，不派子会话',
              experiment_kind: 'other',
              user_intent: {
                hard_requirements: [], preferences: [], exploratory_questions: [],
                main_interpretation: { text: '仅验证停用拒绝路径', sources: [] },
              },
            },
            facts: [],
          }, { agent: target, callId: `probe-disabled-plan-${randomUUID()}`, signal: new AbortController().signal })
        } catch (error) { disabledPlanEffectError = String(error?.message ?? error) }
      }
      check('disabled plan-author refuses real tool execution without model call',
        Boolean(disabledPlanTool) && /方案作者已被当前作用域停用|PLAN_AUTHOR_DISABLED/.test(disabledPlanEffectError ?? '') &&
        adapter.calls === 0, disabledPlanEffectError)
      check('plugin switch advances session epoch and emits change event',
        typeof epochAfterDisable === 'string' && epochAfterDisable !== epochBefore &&
        changeEvents.some(event => event.scope === 'session' && event.action === 'disable' && event.plugin === 'plan-author'),
      { epochBefore, epochAfterDisable, changeEvents })
      const originalAfterDisable = ctx.tools.schemas(target).filter(tool => TOOLS.includes(tool.name)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
      check('plugin switch leaves original eight tool schemas unchanged',
        originalAfterDisable.length === TOOLS.length &&
        sha256(JSON.stringify(originalAfterDisable)) === result.tools.schema_sha256 &&
        ctx.tools.schemas(target).some(tool => tool.name === CONTROLS_TOOL))
      const undonePlan = await runWorkspacePlugins(target, { action: 'undo', scope: 'session', plugin: 'plan-author' }, 'undo-plan')
      check('workspace_plugins undo restores plan-author gate',
        !undonePlan.isError && undonePlan.value?.status?.components?.['plan-author']?.effective === true &&
        api.plugins.isEnabled('plan-author', targetSession) === true &&
        api.isPluginEnabled('plan-author', target) === true, undonePlan.isError ? undonePlan.text : undefined)
      const disabledSelf = await runWorkspacePlugins(target, { action: 'disable', scope: 'session', plugin: 'self-repair' }, 'disable-self-repair')
      const disabledSelfTool = ctx.tools.get('self_repair', target)
      let disabledSelfValue = null
      if (disabledSelfTool) {
        try {
          const raw = await disabledSelfTool.execute({ action: 'inspect', targetId: 'observer' }, { agent: target, callId: `probe-disabled-self-${randomUUID()}`, signal: new AbortController().signal })
          disabledSelfValue = JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw))
        } catch (error) { disabledSelfValue = { error: String(error?.message ?? error) } }
      }
      check('disabled self-repair refuses real tool execution before observer inspection',
        !disabledSelf.isError && disabledSelfValue?.ok === false && disabledSelfValue?.refusedBy === 'disabled' &&
        adapter.calls === 0,
        disabledSelf.isError ? disabledSelf.text : disabledSelfValue)
      const restoredSelf = await runWorkspacePlugins(target, { action: 'undo', scope: 'session', plugin: 'self-repair' }, 'undo-self-repair')
      check('workspace_plugins undo restores self-repair gate',
        !restoredSelf.isError && restoredSelf.value?.status?.components?.['self-repair']?.effective === true &&
        api.plugins.isEnabled('self-repair', targetSession) === true,
      restoredSelf.isError ? restoredSelf.text : undefined)
      offChange()

      const HEADER = ['<!--', 'GENERATED-BY: fixture', 'LAST-EDIT: 2026-12-15', 'PURPOSE: fixture', 'ORIGIN: fixture', 'CUMULATIVE-DELTA: fixture', '-->'].join('\n')
      const BODY = '\n\n# 正文\n\n保留这一句。\n'
      const INSTRUCTIONS = `${HEADER}${BODY}`
      const baseFs = {
        async resolve(pathValue, options = {}) {
          const absolute = path.resolve(options?.cwd ?? workspace, pathValue)
          return { targetKey: absolute, displayPath: absolute }
        },
        async stat(target) {
          const info = await fs.stat(target.targetKey)
          return { size: info.size, version: 1 }
        },
        async *streamText() { yield INSTRUCTIONS },
      }
      const collect = async iterable => { let out = ''; for await (const chunk of iterable) out += chunk; return out }
      let contextProvider
      await api.loadInstructions(async (_options, created) => { contextProvider = created; return created }, { projectRoot: workspace }, baseFs, target)
      const contextTarget = await contextProvider.resolve(path.join(workspace, 'AGENTS.md'))
      check('kaggle-context entry starts disabled and passes instructions unchanged',
        contextProvider.enabled === false && await collect(await contextProvider.streamText(contextTarget)) === INSTRUCTIONS)
      const contextOn = await runWorkspacePlugins(target, { action: 'enable', scope: 'session', plugin: 'kaggle-context' }, 'enable-context')
      const contextTargetOn = await contextProvider.resolve(path.join(workspace, 'AGENTS.md'))
      check('kaggle-context switch enables explicit provider and strips maintenance header',
        !contextOn.isError && contextProvider.enabled === true &&
        await collect(await contextProvider.streamText(contextTargetOn)) === BODY, contextOn.isError ? contextOn.text : undefined)
      const contextOff = await runWorkspacePlugins(target, { action: 'disable', scope: 'session', plugin: 'kaggle-context' }, 'disable-context')
      check('kaggle-context switch disables provider and restores original instructions',
        !contextOff.isError && contextProvider.enabled === false &&
        await collect(await contextProvider.streamText(contextTargetOn)) === INSTRUCTIONS, contextOff.isError ? contextOff.text : undefined)
      let anonymousProvider
      await api.loadInstructions(async (_options, created) => { anonymousProvider = created; return created }, { projectRoot: workspace }, baseFs, undefined)
      check('kaggle-context entry without live session stays disabled', anonymousProvider?.enabled === false)

      const toolViewOn = await runWorkspacePlugins(target, { action: 'enable', scope: 'session', plugin: 'kaggle-tool-view' }, 'enable-toolview')
      const toolViewState = api.plugins.state(targetSession)
      check('kaggle-tool-view switch toggles effective state while module remains loaded',
        !toolViewOn.isError && toolViewOn.value?.status?.components?.['kaggle-tool-view']?.effective === true &&
        toolViewState.observed?.toolView?.moduleLoaded === true && toolViewState.observed?.toolView?.boundSessions >= 1,
      toolViewOn.isError ? toolViewOn.text : toolViewState.observed?.toolView)
      const toolViewOff = await runWorkspacePlugins(target, { action: 'disable', scope: 'session', plugin: 'kaggle-tool-view' }, 'disable-toolview')
      check('kaggle-tool-view switch restores disabled state',
        !toolViewOff.isError && toolViewOff.value?.status?.components?.['kaggle-tool-view']?.effective === false,
      toolViewOff.isError ? toolViewOff.text : undefined)

      const stateBeforeDenied = await fs.readFile(stateFile)
      approvalOutcome = 'rejected'
      const deniedWorkspace = await runWorkspacePlugins(target, { action: 'disable', scope: 'workspace', plugin: 'status-review' }, 'workspace-denied')
      check('persistent workspace switch fails closed when human rejects',
        deniedWorkspace.isError && /未获得真人一次性批准/.test(deniedWorkspace.text) &&
        api.plugins.isEnabled('status-review', targetSession) === true &&
        approvalRequests.length === 1 && approvalRequests[0].agentSessionId === targetSession &&
        /scope=workspace/.test(approvalRequests[0].reason ?? '') &&
        (await fs.readFile(stateFile)).equals(stateBeforeDenied), deniedWorkspace.text)

      approvalOutcome = 'allowed-once'
      const allowedWorkspace = await runWorkspacePlugins(target, { action: 'disable', scope: 'workspace', plugin: 'status-review' }, 'workspace-allowed')
      const persisted = JSON.parse(await fs.readFile(stateFile, 'utf8'))
      check('persistent workspace switch requires allowed-once and writes workspace file',
        !allowedWorkspace.isError && allowedWorkspace.value?.ok === true &&
        allowedWorkspace.value?.status?.components?.['status-review']?.effective === false &&
        allowedWorkspace.value?.status?.components?.['status-review']?.source === 'workspace' &&
        api.plugins.isEnabled('status-review', targetSession) === false &&
        api.isPluginEnabled('status-review', target) === false &&
        persisted.workspace?.['status-review'] === false &&
        approvalRequests.length === 2 && /scope=workspace/.test(approvalRequests[1].reason ?? ''),
      allowedWorkspace.isError ? allowedWorkspace.text : persisted)
      const disabledReviewTool = ctx.tools.get('submit_topic_report', target)
      let disabledReviewEffectError = null
      if (disabledReviewTool) {
        try {
          await disabledReviewTool.execute({
            topic: 'probe-disabled-review', evidence_paths: [], summary: '验证停用后的报告提交拒绝，不派审阅',
            force_full: false,
          }, { agent: target, callId: `probe-disabled-review-${randomUUID()}`, signal: new AbortController().signal })
        } catch (error) { disabledReviewEffectError = String(error?.message ?? error) }
      }
      check('disabled status-review refuses real tool execution before review/model',
        Boolean(disabledReviewTool) && /报告自动化已停用|不能提交报告/.test(disabledReviewEffectError ?? '') &&
        adapter.calls === 0, disabledReviewEffectError)

      const sessionStatusOn = await runWorkspacePlugins(target, { action: 'enable', scope: 'session', plugin: 'status-review' }, 'session-enable-status')
      check('session switch overrides persisted workspace value',
        !sessionStatusOn.isError && sessionStatusOn.value?.status?.components?.['status-review']?.effective === true &&
        sessionStatusOn.value?.status?.components?.['status-review']?.source === 'session' &&
        api.plugins.isEnabled('status-review', targetSession) === true &&
        JSON.parse(await fs.readFile(stateFile, 'utf8')).workspace?.['status-review'] === false,
      sessionStatusOn.isError ? sessionStatusOn.text : undefined)
      const sessionStatusReset = await runWorkspacePlugins(target, { action: 'reset', scope: 'session', plugin: 'status-review' }, 'session-reset-status')
      check('session reset returns to persisted workspace value',
        !sessionStatusReset.isError && sessionStatusReset.value?.status?.components?.['status-review']?.effective === false &&
        sessionStatusReset.value?.status?.components?.['status-review']?.source === 'workspace',
      sessionStatusReset.isError ? sessionStatusReset.text : undefined)
      const sessionStatusUndo = await runWorkspacePlugins(target, { action: 'undo', scope: 'session', plugin: 'status-review' }, 'session-undo-status')
      check('session undo restores previous session override',
        !sessionStatusUndo.isError && sessionStatusUndo.value?.status?.components?.['status-review']?.effective === true &&
        sessionStatusUndo.value?.status?.components?.['status-review']?.source === 'session',
      sessionStatusUndo.isError ? sessionStatusUndo.text : undefined)
      const sessionStatusResetAgain = await runWorkspacePlugins(target, { action: 'reset', scope: 'session', plugin: 'status-review' }, 'session-reset-status-again')
      check('session reset again returns to persisted workspace value',
        !sessionStatusResetAgain.isError && sessionStatusResetAgain.value?.status?.components?.['status-review']?.effective === false &&
        sessionStatusResetAgain.value?.status?.components?.['status-review']?.source === 'workspace',
      sessionStatusResetAgain.isError ? sessionStatusResetAgain.text : undefined)

      const defaultsDisable = await runWorkspacePlugins(target, { action: 'disable', scope: 'defaults', plugin: 'plan-author' }, 'defaults-disable')
      const templateAfterDisable = JSON.parse(await fs.readFile(pluginDefaultsPath, 'utf8'))
      check('defaults switch writes isolated template without changing existing workspace',
        !defaultsDisable.isError && templateAfterDisable['plan-author'] === false &&
        api.plugins.isEnabled('plan-author', targetSession) === true &&
        api.plugins.state(targetSession).components?.['plan-author']?.effective === true &&
        /scope=defaults/.test(approvalRequests.at(-1)?.reason ?? ''),
      defaultsDisable.isError ? defaultsDisable.text : templateAfterDisable)
      const defaultsReset = await runWorkspacePlugins(target, { action: 'reset', scope: 'defaults', plugin: 'plan-author' }, 'defaults-reset')
      const templateAfterReset = JSON.parse(await fs.readFile(pluginDefaultsPath, 'utf8'))
      check('defaults reset restores isolated template and keeps existing workspace unchanged',
        !defaultsReset.isError && !('plan-author' in templateAfterReset) &&
        api.plugins.isEnabled('plan-author', targetSession) === true &&
        /scope=defaults/.test(approvalRequests.at(-1)?.reason ?? ''),
      defaultsReset.isError ? defaultsReset.text : templateAfterReset)
      offApproval()

      const serviceSet = await api.plugins.set({ scope: 'session', sessionId: targetSession, plugin: 'plan-author', enabled: false })
      check('plugins service set applies session scope through controller',
        serviceSet.components?.['plan-author']?.effective === false &&
        api.plugins.isEnabled('plan-author', targetSession) === false &&
        api.isPluginEnabled('plan-author', target) === false)

      const originalAfterAll = ctx.tools.schemas(target).filter(tool => TOOLS.includes(tool.name)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
      const finalState = api.plugins.state(targetSession)
      check('plugin switches keep original eight tool definitions stable',
        originalAfterAll.length === TOOLS.length &&
        sha256(JSON.stringify(originalAfterAll)) === result.tools.schema_sha256 &&
        ctx.tools.schemas(target).some(tool => tool.name === CONTROLS_TOOL))
      result.plugin_controls.approval_requests = approvalRequests
      result.plugin_controls.final = {
        state_file_sha256: sha256(await fs.readFile(stateFile)),
        defaults_template: JSON.parse(await fs.readFile(pluginDefaultsPath, 'utf8')),
        effective: finalState.effective,
        sources: Object.fromEntries(Object.entries(finalState.components ?? {}).map(([id, state]) => [id, state.source])),
        observed: finalState.observed,
      }
    }

    await entry.fiber.dispose()
    const toolsAfterEntryDispose = ctx.tools.schemas(target).filter(tool => TOOLS.includes(tool.name)).map(tool => tool.name).sort()
    const controlToolsAfterEntryDispose = ctx.tools.schemas(target).filter(tool => tool.name === CONTROLS_TOOL).map(tool => tool.name).sort()
    const serviceAfterEntryDispose = ctx.get(serviceNameFor(workspace), false)
    result.unload = {
      entry_disposed: true,
      workspace_tools_after_entry_dispose: toolsAfterEntryDispose,
      plugin_control_tools_after_entry_dispose: controlToolsAfterEntryDispose,
      plugin_control_definition_absent_after_entry_dispose: ctx.tools.get(CONTROLS_TOOL, target) === undefined,
      service_absent_after_entry_dispose: serviceAfterEntryDispose === undefined,
      workspaceHost_absent_after_entry_dispose: ctx.get('workspaceHost', false) === undefined,
    }
    check('unload removes all eight workspace tools', toolsAfterEntryDispose.length === 0, toolsAfterEntryDispose)
    check('unload removes workspace-host services', serviceAfterEntryDispose === undefined && ctx.get('workspaceHost', false) === undefined)
    if (pluginControls) {
      check('unload removes workspace_plugins management tool', controlToolsAfterEntryDispose.length === 0 &&
        ctx.tools.get(CONTROLS_TOOL, target) === undefined, controlToolsAfterEntryDispose)
      let oldRef
      try {
        const value = await controlTool.execute({ action: 'status' }, { agent: target, callId: `probe-old-${randomUUID()}`, signal: new AbortController().signal })
        oldRef = { ok: true, value }
      } catch (error) {
        oldRef = { ok: false, error: String(error?.message ?? error), code: error?.code }
      }
      check('workspace_plugins old reference rejects after unload',
        oldRef.ok === false && /已卸载|旧引用|E_SWITCH_DISPOSED/.test(`${oldRef.error} ${oldRef.code ?? ''}`), oldRef)
      check('workspace-host gate and service refuse after unload',
        api.isPluginEnabled('plan-author', target) === false && api.plugins.isEnabled('plan-author', targetSession) === false)
    }
    try { await lf.dispose() } catch (error) { result.errors.push(`lf.dispose: ${String(error?.message ?? error)}`) }
    result.unload.loader_entries_after_dispose = [...(ctx.get('loader', false)?.entries?.() ?? [])].length

    if (pluginControls) {
      const controlsChildReport = path.join(runDir, 'controls-restart-child.json')
      const controlsChildArgs = [
        probePath, '--internal-child-controls', '--runtime-root', runtimeRoot,
        '--report', controlsChildReport, '--profile', profileDir, '--local', localDir,
        '--workspace', workspace, '--session', targetSession,
        '--provider', provider, '--model', model, '--store', controlsRestartStore, '--dsh-home', dshHome,
      ]
      const controlsChildRun = runSync([process.execPath, ...controlsChildArgs], { cwd: runDir, env, timeout: 120000 })
      await fs.writeFile(path.join(runDir, 'controls-restart-child.stdout.log'), controlsChildRun.stdout ?? '')
      await fs.writeFile(path.join(runDir, 'controls-restart-child.stderr.log'), controlsChildRun.stderr ?? '')
      let controlsChildData = null
      try { controlsChildData = JSON.parse(await fs.readFile(controlsChildReport, 'utf8')) } catch { controlsChildData = null }
      result.controls_restart_process = {
        exit_status: controlsChildRun.status,
        report_path: controlsChildReport,
        parent_pid: process.pid,
        child_pid: controlsChildData?.pid ?? null,
        report: controlsChildData,
      }
      check('another process remounts real host with plugin controls', controlsChildRun.status === 0 &&
        controlsChildData?.sdk_booted === true && controlsChildData?.loader_active === true &&
        controlsChildData?.host_present === true && controlsChildData?.host_active === true &&
        controlsChildData?.components?.length === 8,
      controlsChildData?.errors)
      check('restart preserves workspace override and clears session override',
        controlsChildData?.status_review_effective === false && controlsChildData?.status_review_source === 'workspace' &&
        controlsChildData?.plan_author_effective === true && controlsChildData?.plan_author_source === 'install-baseline',
      { status_review: [controlsChildData?.status_review_effective, controlsChildData?.status_review_source],
        plan_author: [controlsChildData?.plan_author_effective, controlsChildData?.plan_author_source] })
      check('restart keeps workspace_plugins tool and original eight-tool schema hash',
        controlsChildData?.workspace_plugins_visible === true &&
        controlsChildData?.original_tool_count === TOOLS.length &&
        controlsChildData?.schema_sha256 === result.tools.schema_sha256,
      { visible: controlsChildData?.workspace_plugins_visible, hash: controlsChildData?.schema_sha256 })
      check('restart persistent change still fails closed without approval and model',
        controlsChildData?.persistent_change_refused === true &&
        controlsChildData?.tool_status_ok === true &&
        controlsChildData?.status_review_effective === false &&
        controlsChildData?.adapter_calls === 0)
      check('restart child process is a different pid',
        Number.isInteger(controlsChildData?.pid) && controlsChildData.pid !== process.pid)
    }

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
    }
    result.real_model_calls=0
    result.unexpected_adapter_calls=adapter.unexpected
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

async function childControls(args, runtimeRoot) {
  const report = args.report
  const data = {
    schema: PROBE_SCHEMA, pid: process.pid, parent_pid: process.ppid,
    runtime_root: runtimeRoot, profile: args.profile, workspace: args.workspace,
    session: args.session, sdk_booted: false, loader_active: false,
    host_present: false, host_active: false, components: [],
    workspace_tools: [], workspace_plugins_visible: false,
    original_tool_count: 0, schema_sha256: null,
    status_review_effective: null, status_review_source: null,
    plan_author_effective: null, plan_author_source: null,
    is_enabled_status_review: null, is_enabled_plan_author: null,
    tool_status_ok: false, persistent_change_refused: false,
    state_file_present: false, state_file_workspace: null,
    adapter_calls: 0, errors: [],
  }
  let ctx
  let lf
  try {
    if (!args.profile || !args.workspace || !args.session || !args.provider || !args.model || !args.store || !args.report) {
      throw new Error('internal controls child mode missing required args')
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
    const adapter = new OfflineAdapter()
    ctx.llm.registerAdapter([args.provider], adapter)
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
    const entry = [...loader.entries()].find(row => row.options?.id === 'workspace-host')
    if (!entry) throw new Error('workspace-host entry missing after restart')
    await entry.fiber.await()
    const api = ctx.get(serviceNameFor(workspace), false)
    data.host_present = Boolean(api)
    if (!api) throw new Error('workspace-host service missing after restart')
    const ready = await api.ready()
    data.components = [...(ready?.components ?? [])]
    data.host_active = data.components.length === COMPONENTS.length &&
      [...data.components].sort().join('|') === [...COMPONENTS].sort().join('|')
    const target = await ctx.agentLoop.create(args.session, { provider: args.provider, model: args.model }, { cwd: workspace })
    await new Promise(resolve => setImmediate(resolve))
    data.sdk_booted = Boolean(ctx.get('agents') && ctx.get('tools') && ctx.get('sessions') && ctx.get('llm'))
    const schemas = ctx.tools.schemas(target)
    data.workspace_tools = schemas.map(tool => tool.name).sort()
    data.workspace_plugins_visible = schemas.some(tool => tool.name === CONTROLS_TOOL)
    const originals = schemas.filter(tool => TOOLS.includes(tool.name)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    data.original_tool_count = originals.length
    data.schema_sha256 = sha256(JSON.stringify(originals))
    const state = api.plugins.state(args.session)
    data.status_review_effective = state.components?.['status-review']?.effective ?? null
    data.status_review_source = state.components?.['status-review']?.source ?? null
    data.plan_author_effective = state.components?.['plan-author']?.effective ?? null
    data.plan_author_source = state.components?.['plan-author']?.source ?? null
    data.is_enabled_status_review = api.plugins.isEnabled('status-review', args.session)
    data.is_enabled_plan_author = api.plugins.isEnabled('plan-author', args.session)
    const statusResponse = await ctx.tools.execute({
      name: CONTROLS_TOOL, arguments: { action: 'status' }, agent: target,
      callId: `probe-restart-status-${randomUUID()}`,
      signal: new AbortController().signal,
    })
    const statusText = (statusResponse.content ?? []).filter(item => item.type === 'text').map(item => item.text).join('\n')
    let statusValue = null
    try { statusValue = JSON.parse(statusText) } catch { /* 错误结果不是 JSON */ }
    data.tool_status_ok = statusResponse.isError !== true && statusValue?.ok === true &&
      statusValue?.status?.components?.['status-review']?.effective === false &&
      statusValue?.status?.components?.['plan-author']?.effective === true
    const deniedResponse = await ctx.tools.execute({
      name: CONTROLS_TOOL,
      arguments: { action: 'enable', scope: 'workspace', plugin: 'status-review' },
      agent: target,
      callId: `probe-restart-denied-${randomUUID()}`,
      signal: new AbortController().signal,
    })
    const deniedText = (deniedResponse.content ?? []).filter(item => item.type === 'text').map(item => item.text).join('\n')
    const afterDenied = api.plugins.state(args.session)
    data.persistent_change_refused = deniedResponse.isError === true &&
      /approval|确认层|未获得/.test(deniedText) &&
      afterDenied.components?.['status-review']?.effective === false
    const stateFile = path.join(workspace, '.autoresearch', 'plugin-switches.json')
    try {
      const parsed = JSON.parse(await fs.readFile(stateFile, 'utf8'))
      data.state_file_present = true
      data.state_file_workspace = parsed.workspace ?? null
    } catch { data.state_file_present = false }
    data.adapter_calls = adapter.calls
  } catch (error) {
    data.errors.push(error?.stack ? String(error.stack) : String(error))
  } finally {
    try { if (lf) await lf.dispose() } catch { /* ignore */ }
    try { if (ctx) await ctx.fiber.dispose() } catch { /* ignore */ }
    if (report) {
      try { await fs.writeFile(report, JSON.stringify(data, null, 2) + '\n', 'utf8') } catch (error) { data.errors.push(`write report: ${String(error?.message ?? error)}`) }
    }
  }
  const ok = data.sdk_booted && data.loader_active && data.host_present && data.host_active &&
    data.workspace_plugins_visible && data.original_tool_count === TOOLS.length &&
    data.tool_status_ok && data.persistent_change_refused &&
    data.status_review_effective === false && data.status_review_source === 'workspace' &&
    data.plan_author_effective === true && data.plan_author_source === 'install-baseline' &&
    data.adapter_calls === 0 && data.errors.length === 0
  return ok ? 0 : 1
}

const code = await main()
process.exitCode = code
