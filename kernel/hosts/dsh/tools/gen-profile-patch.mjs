// GENERATED-BY: portable extraction (agent, 2026-11-09 01:20 +08:00)
// LAST-EDIT: 2026-12-16 增加保留外部观察者的显式兼容模式。此前： 2026-12-15 21:00 +08:00，workspace-host 增加 pluginControls 严格布尔（缺省不写、保持旧输出兼容）与显式可选 pluginDefaultsPath（仅 pluginControls=true）。
// PREVIOUS-LAST-EDIT: 2026-12-13 增加 status-review 配置入口。默认关闭，显式字段严格校验，不写 profile。
// PREVIOUS-LAST-EDIT: 2026-12-10 23:5x（r104-generated-identity）：buildObserver 不再丢掉续接/身份字段 ——
//            `identityPath`/`profileDir`/`maxTurns`/`maxHistoryChars`/`rootSessionIds`/`disarmOnDispose`
//            六项显式透传（逐项校验：相对路径 / 空串 / null / 非布尔 / 越界整数一律 exit 1，⛔ 不静默改写）；
//            并在 `mode=continuable` 且没给 `identityPath` 时**默认派生项目隔离身份根**
//            `<workspace>/.autoresearch/goal-observer/identity.json`（⛔ 不落共享 profile、⛔ 不按 cwd/祖先猜）。
//            起因：默认 continuable 部署只得到「续接不可用（no-identity-path）」诊断、0 次模型调用。
// PREVIOUS-LAST-EDIT: 2026-12-10（r88-handoff：提问转交/绑定 provider 的显式接线，模式参数不再静默丢弃）
// PURPOSE: 参数化 DSH 加载配置生成器 —— 按一份部署参数生成 patch 片段，**写给人审核**；
//          ⛔ 不写 profile、不调安装器、不重启宿主、不联网。
// ORIGIN: 原项目 `install/*/cordis.patch.yml` 里被物化的本机值（绝对路径、项目名、队列目录）；
//          这里把这些值全部改成输入，只留结构
// CUMULATIVE-DELTA: 显式六组件模式不挂观察者及其自修，不继承八件部署授权；默认不变。此前： 2026-12-15；workspace-host 两个独立开关 kaggleContext/kaggleToolView 默认关闭：配置里省略即不写（旧生成结果不变），显式值必须为布尔并原样写入；八组件列表不变。
//   追加：pluginControls 缺省不写（原七工具/加载兼容），显式严格布尔并原样透传；pluginDefaultsPath 只在 pluginControls=true 时允许，必须是显式绝对路径；不读取/创建模板文件。
// CUMULATIVE-DELTA: 2026-12-10（r104-generated-identity：观察者续接/身份字段不再丢）。
//   ⑤buildObserver 现在写 `identityPath`/`profileDir`/`maxTurns`/`maxHistoryChars`/`rootSessionIds`/
//     `disarmOnDispose` 六项（与 observer-core.normalizeSettings 接受的键对齐）：显式值原样透传，
//     省略则各自不写（identityPath 例外，见 ⑥）。
//   ⑥`mode=continuable` 且没给 `identityPath` ⇒ **默认**写 `<workspace>/.autoresearch/goal-observer/identity.json`
//     （项目隔离状态根；⛔ 不落共享 profile、⛔ 不按 cwd/任意祖先猜、⛔ 不靠 DSH_PROFILE_DIR 环境变量兜底）。
//     修的是「默认 continuable 部署每轮 0 次模型 + 一条 no-identity-path 诊断」这条部署阻断。
//   ⑦`profileDir` 只做透传、不猜：没给就不写，运行时按既有 no-profile-root 显式不可用（⛔ 不编造 profile 根，
//     ⛔ 不回退共享 profile）。
// CUMULATIVE-DELTA: 2026-12-10（r88-handoff 接线）。
//   ①goal-observer 的 `mode`（continuable / stateless）与 `observeOnly` 不再被静默丢弃：只有**省略**才不写该键，
//     显式值原样保留（mode 走与 observer-core.normalizeMode 同口径的 trim+小写白名单；未知值报错，⛔ 不猜、
//     ⛔ 不接受 legacy 等旧别名）。这一段复用参考仓 2026-12-09 的实现，口径逐字对齐。
//   ②goal-observer 的 `questionHandoff` 子配置按**显式**转发：省略时整个键不写（⛔ 不默认塞 enabled:false，
//     免得旧部署的生成结果变化）；写了就校验 —— enabled 只认布尔且默认 false（⛔ 不替用户打开转交），
//     workspaceRoot 必须绝对路径（省略时取 deployment.workspace，⛔ 不推 cwd/profile），bindingService 默认
//     `topicBinding`（与只读 provider 的服务名一致）。
//   ③question-handoff 条目不再丢弃部署方写下的显式参数：projects / observerService / bindingService /
//     repairService / retentionMs / maxEntries / bindingTimeoutMs / logLevel 原样保留（缺省值仍写出）；
//     `bindingService` 缺省改为 `topicBinding`；`enabled` 缺省仍是 false（⛔ 生成器不替用户启用转交）。
//   ④新增 `topic-binding` 只读 provider 条目：三项路径（workspaceRoot / databasePath / pythonExecutable）必须由
//     部署方显式给出绝对路径，缺项直接报错（⛔ 不内置本机值、⛔ 不回退旧 install 路径）；出厂 `disabled: true`。
//   2026-12-04b 作者/修复的显式 projectRoot 必须等于 deployment.workspace，否则报错（⛔ 不静默丢弃）。2026-12-04 增加本地源码插件模板、默认关闭与参数校验，提问转交依赖未齐时拒绝启用。2026-11-13 接入观察者、补足推进器与当前读取导航。 首版。四点边界：
//   ① 所有路径/项目范围/阈值/目标策略都来自 `--deployment` JSON，⛔ 生成器不内置任何本机值；
//   ② 输出默认打到 stdout；给了 `--out` 也只写**指定文件**；若目标路径看着像 profile（含 `.dsh` 或 profile 目录）就拒绝，需 `--allow-profile-path`；
//   ③ 出厂形态 = 全部关闭或 hold：doc-gap `enabled:false`、instruction-filter `mode:off`、autodl-events `fallback:hold`；
//   ④ ⛔ 生成成功不等于已加载 —— 加载要人复核后走安装器，验收见 docs/dsh.md 三层。
//
// 用法：
//   node gen-profile-patch.mjs --deployment deployment.json [--out patch.yml] [--allow-profile-path]
//   node gen-profile-patch.mjs --deployment deployment.json --only autodl-events
//   node gen-profile-patch.mjs --print-schema
//
// 退出码：0 = 生成完成 · 1 = 输入不合法（逐条点名）· 2 = 未执行（没给输入 / 读不到 / 拒绝写 profile 路径）

import { readFileSync, writeFileSync, statSync, realpathSync } from 'node:fs'
import { isAbsolute, normalize, relative, resolve, sep } from 'node:path'

import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const PLUGIN_IDS = ['workspace-host', 'agent-instruction-filter', 'doc-gap', 'autodl-events', 'goal-observer', 'goal-observer-ui', 'plan-author', 'question-handoff', 'topic-binding', 'framework-repair', 'status-review']
const BUNDLED_NAMES = {
  'agent-instruction-filter': '@autoresearch/dsh-agent-instruction-filter',
  'doc-gap': '@autoresearch/dsh-doc-gap',
  'autodl-events': '@autoresearch/dsh-autodl-events',
  'goal-observer': '@autoresearch/dsh-goal-observer',
  'goal-observer-ui': '@autoresearch/dsh-goal-observer-ui',
  'plan-author': null, // 仅源码交付，必须提供本地 pluginPath；没有假定 npm 发布物。
  'question-handoff': null,
  'topic-binding': null,
  'framework-repair': null,
  'status-review': null,
}

function parseArgs(argv) {
  const out = { only: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--deployment') out.deployment = argv[++i]
    else if (arg === '--out') out.out = argv[++i]
    else if (arg === '--only') out.only.push(argv[++i])
    else if (arg === '--allow-profile-path') out.allowProfilePath = true
    else if (arg === '--print-schema') out.printSchema = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else out.unknown = arg
  }
  return out
}

function usage(code) {
  const text = [
    '用法：node gen-profile-patch.mjs --deployment <deployment.json> [--out <patch.yml>]',
    '                                [--only <id>] [--allow-profile-path] [--print-schema]',
    '',
    '它只**生成**配置文件，不写 profile、不装插件、不重启宿主。',
    '退出码：0 生成完成 · 1 输入不合法 · 2 未执行。',
  ].join('\n')
  if (code === 0) console.log(text)
  else console.error(text)
  process.exit(code)
}

const args = parseArgs(process.argv.slice(2))
if (args.help === true) usage(0)
if (args.unknown !== undefined) {
  console.error(`未执行：不认识的参数 ${args.unknown}`)
  usage(2)
}
if (args.printSchema === true) {
  console.log(JSON.stringify(schemaExample(), null, 2))
  process.exit(0)
}
if (!args.deployment) usage(2)

function schemaExample() {
  if (args.only.length === 1 && args.only[0] === 'workspace-host') {
    return { workspace:'<项目根绝对路径>', plugins:{ 'workspace-host':{
      enabled:false, runtimeRoot:'<DSH 根绝对路径>', profileDir:'<宿主 SDK 解析根绝对路径>', pythonExecutable:'<Python 绝对路径>',
      provider:'<provider>', model:'<model>', rootSessionIds:['<session-id>'],
      kaggleContext:false, kaggleToolView:false,
      pluginControls:false, pluginDefaultsPath:'<新工作区默认模板绝对路径（可选，仅 pluginControls:true）>',
    } } }
  }
  return {
    workspace: '<项目根绝对路径>',
    plugins: {
      'agent-instruction-filter': {
        enabled: false,
        mode: 'off',
        childOnly: true,
        policyPath: null,
        onError: 'keep',
      },
      'doc-gap': {
        enabled: false,
        pluginPath: null,
        threshold: 0.8,
        notify: 'hint',
        maxDocChars: 20000,
        projects: [],
        docs: [],
        policy: {
          scope: { include: [], exclude: [] },
          criteria: { covered: '', partial: '', missing: '' },
          anchor: '',
        },
        judge: { backend: 'session', timeoutMs: 20000, maxTokens: 4000 },
      },
      'goal-observer': {
        enabled: false,
        // continuable（缺省）| stateless（显式退回单次直调）；其它值报错，没有 legacy 别名。
        mode: 'continuable',
        // 纯观察：省略 = 关闭（仍会推进/完成 goal）；true = 只观察、不改 goal、不抢 goalObserver。
        observeOnly: false,
        pluginPath: null,
        objectivePrefix: '[观察者]',
        timeoutMs: 240000,
        maxTokens: 16000,
        contextChars: 24000,
        // 续接/身份（全可选，不写就用默认；⛔ 生成器不内置本机路径）：
        // identityPath 省略 ⇒ 默认 <workspace>/.autoresearch/goal-observer/identity.json（项目隔离）；
        // profileDir 省略 ⇒ 不写该键，运行时保持 no-profile-root 显式不可用（⛔ 不编造 profile 根）。
        identityPath: '<身份文件绝对路径（省略=项目隔离默认根）>',
        profileDir: '<DSH profile 根绝对路径（只读解析续接 SDK）>',
        maxTurns: 48,
        maxHistoryChars: 3600000,
        rootSessionIds: ['<只观察这个根会话 id（省略=全局，[]=匹配 0 个根）>'],
        disarmOnDispose: true,
        // 提问转交（观察者侧入口）：省略整个键 ⇒ 不写该键（观察者按出厂关闭处理）。
        // 写出来就按显式值保留：enabled 缺省 false（⛔ 生成器不替用户打开），workspaceRoot 必须绝对路径，
        // bindingService 默认 topicBinding（只读 provider 的固定服务名）。
        questionHandoff: { enabled: false, workspaceRoot: '<与 deployment.workspace 相同的绝对路径>', bindingService: 'topicBinding' },
        notification: { enabled: false, command: [], throttleMs: 300000 },
      },
      'goal-observer-ui': { enabled: false, pluginPath: null },
      'plan-author': { enabled: false, pluginPath: '<plan-author 源码绝对路径>' },
      'status-review': { enabled: false, pluginPath: '<status-review 源码绝对路径>' },
      'question-handoff': {
        enabled: false,
        pluginPath: '<question-handoff 源码绝对路径>',
        // 显式参数原样保留；省略时用这些缺省（enabled 仍是 false，⛔ 不替用户启用）。
        projects: ['<与 deployment.workspace 相同的绝对路径>'],
        observerService: 'goalObserver',
        bindingService: 'topicBinding',
        repairService: 'frameworkRepair',
        retentionMs: 1800000,
        maxEntries: 200,
        bindingTimeoutMs: 2000,
        logLevel: 'info',
      },
      'topic-binding': {
        // 只读 provider：三项路径都必须由部署方显式给出绝对路径；出厂 disabled。
        enabled: false,
        pluginPath: '<topic-binding 源码绝对路径>',
        workspaceRoot: '<项目根绝对路径>',
        databasePath: '<专题库绝对路径（在 workspaceRoot 内）>',
        pythonExecutable: '<python 解释器绝对路径>',
      },
      'framework-repair': { enabled: false, pluginPath: '<framework-repair 源码绝对路径>', repairSandboxMode: 'workspace-write' },
      'autodl-events': {
        enabled: true,
        pluginPath: null,
        pollMs: 5000,
        maxAgeMinutes: 45,
        delivery: 'steer',
        maxTargets: 1,
        fallback: 'hold',
        projects: [],
      },
    },
  }
}

let deployment
try {
  // ⚠️ 去掉可能的 UTF-8 BOM：Windows 上不少编辑器/PowerShell 会写带 BOM 的 JSON，JSON.parse 不认。
  deployment = JSON.parse(readFileSync(resolve(args.deployment), 'utf8').replace(/^\uFEFF/, ''))
} catch (error) {
  console.error(`未执行：部署参数读不到或不是 JSON：${args.deployment}（${error.message}）`)
  process.exit(2)
}

const problems = []
const workspace = typeof deployment.workspace === 'string' ? deployment.workspace.trim() : ''
if (!workspace) problems.push('deployment.workspace 必填（项目根绝对路径；运行态落在 <workspace>/.autoresearch/）')
else if (!isAbsolute(workspace)) problems.push('deployment.workspace 必须是绝对路径')

const plugins = deployment.plugins && typeof deployment.plugins === 'object' ? deployment.plugins : {}
if (Object.keys(plugins).length === 0) problems.push('deployment.plugins 里至少要有一个插件的配置')

for (const id of Object.keys(plugins)) {
  if (!PLUGIN_IDS.includes(id)) problems.push(`不认识的插件 id：${id}（已知：${PLUGIN_IDS.join(', ')}）`)
}

const runtimeEvents = workspace
  ? joinPath(workspace, '.autoresearch', 'events')
  : '<workspace>/.autoresearch/events'

function joinPath(base, ...parts) {
  const text = [base.replace(/[\\/]+$/, ''), ...parts].join('/')
  return text.replace(/\/{2,}/g, '/')
}

/**
 * 两个**同平台绝对路径**是否指向同一处：resolve + normalize 后按平台口径比较
 * （Windows 忽略大小写与 `/` `\` 差异；其它平台逐字比较）。⛔ 不做「看起来差不多」的猜测。
 * @param {string} left - 绝对路径。
 * @param {string} right - 绝对路径。
 * @returns {boolean} 是否同一路径。
 */
function samePath(left, right) {
  const norm = value => normalize(resolve(String(value))).replace(/[\\/]+$/, '')
  const a = norm(left)
  const b = norm(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function scalar(value) {
  if (value === null || value === undefined) return 'null'
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (/[\r\n\t\0]/.test(String(value))) return JSON.stringify(String(value))
  return `'${String(value).replace(/'/g, "''")}'`
}

/** 极小 YAML 生成器：对象 / 标量数组 / 对象数组 / 嵌套对象。 */
function yaml(value, indent) {
  const pad = ' '.repeat(indent)
  if (Array.isArray(value)) {
    if (value.length === 0) return `${pad}[]`
    return value.map((item) => {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item).filter(([, entry]) => entry !== undefined)
        if (entries.length === 0) return `${pad}- {}`
        const lines = []
        entries.forEach(([key, entry], index) => {
          const prefix = index === 0 ? `${pad}- ` : `${pad}  `
          if (entry !== null && typeof entry === 'object') {
            lines.push(`${prefix}${key}:`)
            lines.push(yaml(entry, indent + 4))
          } else {
            lines.push(`${prefix}${key}: ${scalar(entry)}`)
          }
        })
        return lines.join('\n')
      }
      return `${pad}- ${scalar(item)}`
    }).join('\n')
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined)
    if (entries.length === 0) return `${pad}{}`
    return entries.map(([key, item]) => {
      if (Array.isArray(item)) {
        if (item.length === 0) return `${pad}${key}: []`
        return `${pad}${key}:\n${yaml(item, indent + 2)}`
      }
      if (item !== null && typeof item === 'object') {
        return `${pad}${key}:\n${yaml(item, indent + 2)}`
      }
      return `${pad}${key}: ${scalar(item)}`
    }).join('\n')
  }
  return `${pad}${scalar(value)}`
}

// DSH 的单文件构建导出提升的函数声明。只链接，不执行模块或导入依赖。
// 占位导出只满足链接器。它们不会提供函数值，也不能证明真实依赖可用。
function hasIncrementalDeclaration(entry) {
  const probe = `
    import { SourceTextModule, SyntheticModule } from 'node:vm'
    import { readFileSync } from 'node:fs'
    const source = readFileSync(process.argv[1], 'utf8')
    const mod = new SourceTextModule(source)
    const names = new Set(['default', ...source.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? []])
    const stub = new SyntheticModule([...names], () => {})
    await mod.link(() => stub)
    if (typeof mod.namespace.runIncrementalCompaction !== 'function') process.exitCode = 1
  `
  const result = spawnSync(process.execPath, [
    '--experimental-vm-modules','--input-type=module','-e',probe,entry,
  ], {stdio:'ignore',timeout:5000,env:{...process.env,NODE_OPTIONS:''}})
  return result.status === 0 && !result.error
}

function buildWorkspaceHost(config) {
  const id = 'workspace-host'
  const allowed = ['enabled','profileDir','pythonExecutable','provider','model','rootSessionIds','runtimeRoot','installationNonce','keepObserver','shareWorkspaceTools','kaggleContext','kaggleToolView','pluginControls','pluginDefaultsPath']
  const {installationNonce} = config
  if (config.shareWorkspaceTools !== undefined && (typeof config.shareWorkspaceTools !== 'boolean' || !config.keepObserver)) problems.push('shareWorkspaceTools requires keepObserver and boolean')
  if (config.keepObserver !== undefined && typeof config.keepObserver !== 'boolean') problems.push('keepObserver: boolean required')
  if (config.keepObserver && (installationNonce !== undefined || config.rootSessionIds?.length !== 1 || config.pluginControls !== true)) problems.push('keepObserver: one target, pluginControls and no installationNonce required')
  if (installationNonce !== undefined && (typeof installationNonce !== 'string' || !/^[a-f0-9]{32}$/.test(installationNonce) ||
      config.enabled !== true || !Array.isArray(config.rootSessionIds) || config.rootSessionIds.length !== 1 ||
      !/^session-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(config.rootSessionIds[0]))) {
    problems.push(`${id}: invalid installationNonce or target session`)
  }
  let incrementalModule
  if (config.enabled === true || config.runtimeRoot !== undefined) {
    const p = config.runtimeRoot
    if (typeof p !== 'string' || !isAbsolute(p) || p.trim() !== p || /[\x00-\x1f]/.test(p)) {
      problems.push(`${id}.runtimeRoot: absolute DSH path required`)
    } else {
      try {
        const base = resolve(realpathSync(p),'packages','compaction','compaction-basic')
        const manifest = resolve(base,'package.json')
        const entry = resolve(base,'lib','index.js')
        if (realpathSync(manifest) !== manifest || realpathSync(entry) !== entry ||
            !statSync(manifest).isFile() || !statSync(entry).isFile() || !statSync(entry).size ||
            JSON.parse(readFileSync(manifest,'utf8')).name !== '@deepseek-ai/dsh-compaction-basic') {
          throw new Error('invalid compaction package')
        }
        if (config.enabled && !hasIncrementalDeclaration(entry)) {
          problems.push(`${id}.runtimeRoot: cannot confirm exported function runIncrementalCompaction in ${entry}`)
        } else incrementalModule = entry
      } catch { problems.push(`${id}.runtimeRoot: expected local @deepseek-ai/dsh-compaction-basic at packages/compaction/compaction-basic`) }
    }
  }
  if (Object.keys(plugins).length !== 1 || selected.length !== 1) problems.push(`${id}: single entry required`)
  if (Object.keys(config).some(k => !allowed.includes(k)) || typeof config.enabled !== 'boolean') problems.push(`${id}: invalid options`)
  for (const key of ['kaggleContext', 'kaggleToolView', 'pluginControls']) {
    if (config[key] !== undefined && typeof config[key] !== 'boolean') problems.push(`${id}.${key}: boolean required`)
  }
  if (config.pluginDefaultsPath !== undefined) {
    const p = config.pluginDefaultsPath
    if (typeof p !== 'string' || !isAbsolute(p) || p.trim() !== p || /[\x00-\x1f]/.test(p)) {
      problems.push(`${id}.pluginDefaultsPath: absolute path required`)
    }
    if (config.pluginControls !== true) problems.push(`${id}.pluginDefaultsPath: requires pluginControls:true`)
    else if (typeof p === 'string' && isAbsolute(p) && workspace && isAbsolute(workspace) &&
      (() => { const rel = relative(resolve(workspace), resolve(p)); return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)) })()) {
      problems.push(`${id}.pluginDefaultsPath: must be outside workspace`)
    }
  }
  for (const key of ['profileDir','pythonExecutable']) {
    const p = config[key]
    if (typeof p !== 'string' || !isAbsolute(p) || p.trim() !== p || /[\x00-\x1f]/.test(p)) problems.push(`${id}.${key}: absolute path required`)
  }
  const { provider, model, rootSessionIds } = config
  if (![provider, model].every(v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(v))) problems.push(`${id}: explicit provider and model required`)
  if (!Array.isArray(rootSessionIds) || !rootSessionIds.length || new Set(rootSessionIds).size !== rootSessionIds.length ||
      !rootSessionIds.every(v => typeof v === 'string' && /^session-[a-zA-Z0-9_-]+$/.test(v))) problems.push(`${id}: invalid rootSessionIds`)
  if (workspace !== deployment.workspace || /[\x00-\x1f]/.test(workspace)) problems.push(`${id}: invalid workspace`)
  const frameworkRoot = resolve(fileURLToPath(new URL('../../../../',import.meta.url)))
  if (config.enabled === true && problems.length === 0) {
    // 使用运行生成器的环境，不执行部署参数提供的路径，也不把受检工作区加入模块搜索路径。
    const probe = spawnSync(process.platform === 'win32' ? 'python.exe' : 'python3', [
      '-I','-S','-B','-X','utf8','-c',
      'import sys; sys.path.insert(0,sys.argv[1]); from kernel.autoresearch.work_round import main; raise SystemExit(main(["inspect-storage","--workspace",sys.argv[2]]))',
      frameworkRoot, resolve(workspace),
    ], {cwd:frameworkRoot,encoding:'utf8',timeout:10000,shell:false})
    let report
    try { report = JSON.parse(probe.stdout) } catch { /* No valid inspection result. */ }
    if (probe.status !== 0 || report?.ok !== true || report.storage !== 'ready') {
      const reason = report?.storage === 'ready' ? 'indeterminate' : report?.storage ?? report?.kind ?? 'indeterminate'
      problems.push(`${id}: 工作轮存储检查未通过（${reason}）。请在框架目录运行 python research.py work-round inspect-storage --workspace "工作区绝对路径"。`)
    }
  }
  return { enabled:config.enabled, projectRoot:resolve(workspace), frameworkRoot,
    databasePath:resolve(workspace,'.autoresearch','runtime.sqlite3'), profileDir:config.profileDir, pythonExecutable:config.pythonExecutable,
    components:[...(config.keepObserver ? [] : ['self-repair','goal-observer']),'tool-catalog','communication','framework-repair','plan-author','status-review','work-round'],
    ...(config.kaggleContext !== undefined ? {kaggleContext:config.kaggleContext} : {}),
    ...(config.kaggleToolView !== undefined ? {kaggleToolView:config.kaggleToolView} : {}),
    ...(config.pluginControls !== undefined ? {pluginControls:config.pluginControls} : {}),
    ...(config.pluginDefaultsPath !== undefined ? {pluginDefaultsPath:config.pluginDefaultsPath} : {}),
    ...(installationNonce !== undefined ? {installationNonce} : {}),
    ...(incrementalModule ? {workRound:{incrementalModule}} : {}),
    ...(config.shareWorkspaceTools === true ? {shareWorkspaceTools:true} : {}),
    ...(config.keepObserver ? {externalObserver:{provider,model,rootSessionIds}} : {goalObserver:{provider,model,rootSessionIds}}), frameworkRepair:{agentOptions:{provider,model}} }
}

function pluginName(id, config) {
  if (id === 'workspace-host') return new URL('../plugins/workspace-host/index.mjs',import.meta.url).href
  if (typeof config.pluginPath === 'string' && config.pluginPath.trim()) {
    const base = config.pluginPath.trim().replace(/[\\/]+$/, '')
    if (id === 'autodl-events' && !base.endsWith('.js')) return `${base}/lib/index.js`
    if (['goal-observer', 'plan-author', 'framework-repair', 'topic-binding', 'status-review'].includes(id) && !base.endsWith('.mjs')) return `${base}/index.mjs`
    if (['goal-observer-ui', 'question-handoff'].includes(id) && !base.endsWith('.js')) return `${base}/index.js`
    return base
  }
  return BUNDLED_NAMES[id]
}

function buildFilter(config) {
  // bundle 的两种挂法都合法：安装器 install_bundle（用包名）或按绝对路径 insert（用目录路径）。
  return {
    mode: config.mode === 'filter' || config.mode === 'strip' ? config.mode : 'off',
    childOnly: config.childOnly !== false,
    policyPath: typeof config.policyPath === 'string' && config.policyPath.trim() ? config.policyPath.trim() : null,
    onError: config.onError === 'drop' ? 'drop' : 'keep',
  }
}

function buildDocGap(config) {
  const docs = Array.isArray(config.docs) ? config.docs : []
  for (const [index, doc] of docs.entries()) {
    if (!doc || typeof doc.path !== 'string' || !doc.path.trim()) {
      problems.push(`doc-gap.docs[${index}] 缺少 path`)
      continue
    }
    if (!isAbsolute(doc.path)) problems.push(`doc-gap.docs[${index}].path 必须是绝对路径：${doc.path}`)
  }
  const include = Array.isArray(config.policy?.scope?.include) ? config.policy.scope.include : []
  const exclude = Array.isArray(config.policy?.scope?.exclude) ? config.policy.scope.exclude : []
  if (config.enabled === true) {
    if (docs.length === 0) problems.push('doc-gap.enabled=true 但 docs 为空：启用后什么也不会判')
    if (include.length === 0) problems.push('doc-gap.enabled=true 但 policy.scope.include 为空：判定范围必须由部署方给出')
    if (exclude.length === 0) problems.push('doc-gap.enabled=true 但 policy.scope.exclude 为空：排除清单必须由部署方给出')
    if (typeof config.policy?.anchor !== 'string' || !config.policy.anchor.trim()) {
      problems.push('doc-gap.enabled=true 但 policy.anchor 为空：结尾锚点必须由部署方给出')
    }
  }
  return {
    enabled: config.enabled === true,
    threshold: Number.isFinite(config.threshold) ? config.threshold : 0.8,
    notify: config.notify === 'ask' ? 'ask' : 'hint',
    logLevel: typeof config.logLevel === 'string' ? config.logLevel : 'info',
    projects: Array.isArray(config.projects) ? config.projects : [],
    docs: docs.filter((doc) => doc && typeof doc.path === 'string' && doc.path.trim())
      .map((doc) => ({ label: doc.label ?? undefined, path: doc.path, maxChars: doc.maxChars })),
    maxDocChars: Number.isFinite(config.maxDocChars) ? config.maxDocChars : 20000,
    policy: {
      scope: {
        include,
        exclude,
      },
      criteria: {
        covered: config.policy?.criteria?.covered ?? '',
        partial: config.policy?.criteria?.partial ?? '',
        missing: config.policy?.criteria?.missing ?? '',
      },
      anchor: config.policy?.anchor ?? '',
    },
    judge: {
      backend: ['session', 'jev', 'openai'].includes(config.judge?.backend) ? config.judge.backend : 'session',
      timeoutMs: Number.isFinite(config.judge?.timeoutMs) ? config.judge.timeoutMs : 20000,
      maxTokens: Number.isFinite(config.judge?.maxTokens) ? config.judge.maxTokens : 4000,
    },
  }
}

function buildEvents(config) {
  const projects = Array.isArray(config.projects) && config.projects.length > 0
    ? config.projects
    : (workspace ? [workspace] : [])
  for (const entry of projects) {
    if (!isAbsolute(entry)) problems.push(`autodl-events.projects 里的每一项都必须是绝对路径（规范化路径前缀）：${entry}`)
  }
  const eventDir = typeof config.eventDir === 'string' && config.eventDir.trim()
    ? config.eventDir.trim()
    : joinPath(runtimeEvents, 'pending')
  const deliveredDir = typeof config.deliveredDir === 'string' && config.deliveredDir.trim()
    ? config.deliveredDir.trim()
    : joinPath(runtimeEvents, 'delivered')
  const expiredDir = typeof config.expiredDir === 'string' && config.expiredDir.trim()
    ? config.expiredDir.trim()
    : joinPath(runtimeEvents, 'expired')
  const logFile = typeof config.logFile === 'string' && config.logFile.trim()
    ? config.logFile.trim()
    : joinPath(runtimeEvents, 'delivered.jsonl')
  const targetsFile = typeof config.targetsFile === 'string' && config.targetsFile.trim()
    ? config.targetsFile.trim()
    : joinPath(runtimeEvents, 'targets.json')
  for (const [key, path] of Object.entries({ eventDir, deliveredDir, expiredDir, logFile, targetsFile })) {
    if (!isAbsolute(path)) problems.push(`autodl-events.${key} 必须是绝对路径：${path}`)
  }
  return {
    enabled: config.enabled !== false,
    eventDir,
    deliveredDir,
    expiredDir,
    logFile,
    targetsFile,
    pollMs: Number.isFinite(config.pollMs) ? config.pollMs : 5000,
    maxAgeMinutes: Number.isFinite(config.maxAgeMinutes) ? config.maxAgeMinutes : 45,
    delivery: config.delivery === 'inject' ? 'inject' : 'steer',
    maxTargets: Number.isFinite(config.maxTargets) ? config.maxTargets : 1,
    fallback: config.fallback === 'pick' ? 'pick' : 'hold',
    projects,
    reviewHint: typeof config.reviewHint === 'string' && config.reviewHint.trim()
      ? config.reviewHint.trim()
      : '事件只说明「看起来能开」，没有试开机。要复核请用部署方提供的状态检查入口。',
  }
}

// 观察者模式白名单：与 goal-observer/observer-core.mjs 的 MODES 逐字一致（缺省 continuable，显式 stateless）。
// ⛔ 不接受 legacy / auto 等旧别名：core 装载期会抛错，生成器要是静默改写就等于「配了 A 跑到 B」。
// 复用来源：参考仓 kernel/hosts/dsh/tools/gen-profile-patch.mjs（2026-12-09）的同名收口。
const OBSERVER_MODES = ['continuable', 'stateless']
/** 只读绑定 provider 的固定服务名（与 topic-binding/index.mjs 的 SERVICE_NAME 一致）。 */
const TOPIC_BINDING_SERVICE = 'topicBinding'

/**
 * 默认身份根的**项目隔离**子路径（相对 deployment.workspace）。
 * 依据既有定义选择：本仓运行态一律在 `<workspace>/.autoresearch/`（见下面 workspace 的校验文案与
 * autodl-events 的默认 eventDir）；观察者续接身份固定落 `<workspace>/.autoresearch/goal-observer/identity.json`，
 * 与 goal-observer 自己的 `<profileDir>/goal-observer/identity.json` 派生规则同名同层。
 * ⛔ 不放共享 profile（不把 identity 写进别人的 `~/.dsh` 一类目录）、⛔ 不按 cwd 或任意祖先猜。
 */
const OBSERVER_IDENTITY_SUBPATH = ['.autoresearch', 'goal-observer', 'identity.json']

/** 默认身份文件（绝对、项目隔离）；workspace 不合法时返回 null（problems 里已有该错）。 */
function observerIdentityDefault() {
  if (!workspace || !isAbsolute(workspace)) return null
  // 与生成器其它派生路径同口径：统一用 `/` 分隔（Windows 上把 `\` 折成 `/`，仍是绝对路径）。
  const base = process.platform === 'win32' ? workspace.replaceAll('\\', '/') : workspace
  return joinPath(base, ...OBSERVER_IDENTITY_SUBPATH)
}

/**
 * 观察者路径字段收口（identityPath / profileDir）：
 *   · 省略（undefined）⇒ null：不写该键（identityPath 由调用方补默认；profileDir 就该没有）；
 *   · 显式值必须是非空**绝对**路径 ⇒ 原样保留（trim 后）；
 *   · 显式 null / 空串 / 纯空白 / 相对路径 ⇒ 报错（⛔ 不按 cwd 解析、⛔ 不静默丢弃）。
 * @param {'identityPath'|'profileDir'} key 字段名（只用于报错文案）。
 * @param {unknown} value 部署参数里的原始值。
 * @returns {string|null} 原样绝对路径，或 null（省略/已报错）。
 */
function observerAbsolutePathOption(key, value) {
  if (value === undefined) return null
  if (value === null || typeof value !== 'string' || !value.trim()) {
    problems.push(`goal-observer.${key} 必须是非空绝对路径（省略才是「不写」；null/空串不是省略）`)
    return null
  }
  const trimmed = value.trim()
  if (!isAbsolute(trimmed)) {
    problems.push(`goal-observer.${key} 必须是绝对路径（⛔ 不按 cwd 猜、不回退相对路径）：${trimmed}`)
    return null
  }
  return trimmed
}

/**
 * 观察者整数预算收口（maxTurns / maxHistoryChars）：省略 ⇒ null（不写，由 observer-core 取默认）；
 * 显式值必须是范围内的安全整数，否则报错（⛔ 不把 0/负数/小数/字符串默默换成默认）。
 * @param {string} key 字段名。
 * @param {unknown} value 原始值。
 * @param {number} min 下界（含）。
 * @param {number} max 上界（含）。
 * @returns {number|null} 原样整数，或 null（省略/已报错）。
 */
function observerIntegerOption(key, value, min, max) {
  if (value === undefined) return null
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    problems.push(`goal-observer.${key} 必须是 ${min}..${max} 的整数（省略才取默认）`)
    return null
  }
  return value
}

/**
 * rootSessionIds 收口（与 observer-core.normalizeRootSessionIds 同口径）：
 *   · 省略 ⇒ null：不写该键（保持原全局行为）；
 *   · 显式 `[]` ⇒ 原样写成 `[]`（匹配 **0** 个根，⛔ 不放大成全局）；
 *   · 非数组 / 非字符串项 / 空串 / 纯空白 / 控制字符 ⇒ 报错（⛔ 不静默忽略、⛔ 不 trim 掉控制字符后放行）。
 * @param {unknown} value 原始值。
 * @returns {string[]|null} 原样数组（逐项 trim），或 null（省略/已报错）。
 */
function observerRootSessionIdsOption(value) {
  if (value === undefined) return null
  if (!Array.isArray(value)) {
    problems.push('goal-observer.rootSessionIds 必须是字符串数组（省略才表示不启用根过滤；null 不是省略）')
    return null
  }
  const out = []
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim() || /[\u0000-\u001f\u007f]/.test(item)) {
      problems.push('goal-observer.rootSessionIds 的每一项都必须是非空字符串（不允许空串、纯空白或控制字符）')
      return null
    }
    out.push(item.trim())
  }
  return out
}

/**
 * disarmOnDispose 收口：省略 ⇒ null（不写，core 取默认 true）；显式值必须是布尔
 * （⛔ 不把 `null` / `'false'` / `0` 默默当 standalone，也不默默当 false）。
 * @param {unknown} value 原始值。
 * @returns {boolean|null} 原样布尔，或 null（省略/已报错）。
 */
function observerDisarmOnDisposeOption(value) {
  if (value === undefined) return null
  if (typeof value !== 'boolean') {
    problems.push('goal-observer.disarmOnDispose 必须是布尔值（省略才取默认 true）')
    return null
  }
  return value
}

/**
 * observeOnly 收口（与 observer-core 的同名收口同口径）：
 *   · 只有**省略**（undefined）⇒ null：调用方不写该键（旧生成结果不变）；
 *   · 显式 true / false ⇒ 原样保留（⛔ 不悄悄删掉显式 false）；
 *   · 显式 null / 其它非布尔 ⇒ 报错（⛔ 不把 null 默认成 false）。
 * @param {unknown} value 部署参数里的原始值。
 * @returns {boolean|null} 原样布尔值，或 null（省略）。
 */
function observeOnlyOption(value) {
  if (value === undefined) return null
  if (typeof value !== 'boolean') {
    problems.push('goal-observer.observeOnly 必须是布尔值（省略才等于默认 false；null 不是省略）')
    return null
  }
  return value
}

/**
 * 观察者侧提问转交配置收口：省略整个键 ⇒ null（不写该键，⛔ 不默认塞 enabled:false 改变旧输出）；
 * 写了 ⇒ 只认 enabled / workspaceRoot / bindingService 三项，未知键报错（⛔ 不静默丢弃部署方写下的配置）。
 * enabled 缺省 false（⛔ 生成器不替用户启用转交）；enabled=true 时 workspaceRoot 必须显式绝对路径，
 * 省略则由 deployment.workspace 填充（那也是部署方显式给的），显式值与 workspace 不同则报错（⛔ 不自作主张改写）。
 * @param {unknown} value 部署参数里的原始值。
 * @returns {{enabled:boolean, workspaceRoot:string, bindingService:string}|null} 归一化结果或 null（省略）。
 */
function questionHandoffOption(value) {
  if (value === undefined) return null
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    problems.push('goal-observer.questionHandoff 必须是对象（省略该键才表示不写）')
    return null
  }
  for (const key of Object.keys(value)) {
    if (!['enabled', 'workspaceRoot', 'bindingService'].includes(key)) {
      problems.push(`goal-observer.questionHandoff 不认识的键：${key}（只支持 enabled/workspaceRoot/bindingService）`)
    }
  }
  if (value.enabled !== undefined && typeof value.enabled !== 'boolean') {
    problems.push('goal-observer.questionHandoff.enabled 必须是布尔值（省略即关闭）')
  }
  const enabled = value.enabled === true
  let workspaceRoot = workspace
  if (value.workspaceRoot !== undefined) {
    if (typeof value.workspaceRoot !== 'string' || !value.workspaceRoot.trim() || !isAbsolute(value.workspaceRoot.trim())) {
      problems.push('goal-observer.questionHandoff.workspaceRoot 必须是绝对路径（⛔ 不推 cwd/profile）')
    } else if (workspace && isAbsolute(workspace) && !samePath(value.workspaceRoot.trim(), workspace)) {
      problems.push(`goal-observer.questionHandoff.workspaceRoot 与 deployment.workspace 不是同一路径（生成器不静默改写显式值）：${value.workspaceRoot} ≠ ${workspace}`)
    } else {
      workspaceRoot = value.workspaceRoot.trim()
    }
  }
  if (value.bindingService !== undefined && (typeof value.bindingService !== 'string' || !value.bindingService.trim())) {
    problems.push('goal-observer.questionHandoff.bindingService 必须是非空字符串（默认 topicBinding）')
  }
  const bindingService = typeof value.bindingService === 'string' && value.bindingService.trim()
    ? value.bindingService.trim()
    : TOPIC_BINDING_SERVICE
  return { enabled, workspaceRoot, bindingService }
}

function buildObserver(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('goal-observer.enabled 必须为布尔值')
  const positive = (key, fallback, min, max) => {
    if (config[key] === undefined) return fallback
    if (!Number.isSafeInteger(config[key]) || config[key] < min || config[key] > max) problems.push(`goal-observer.${key} 必须是 ${min}..${max} 的整数`)
    return config[key]
  }
  // mode：与 observer-core.normalizeMode 同口径（trim + 小写；缺省/空/null ⇒ continuable；未知值报错）。
  let mode = 'continuable'
  if (config.mode !== undefined && config.mode !== null) {
    if (typeof config.mode !== 'string') {
      problems.push('goal-observer.mode 只支持 continuable、stateless（字符串）')
    } else {
      const requested = config.mode.trim().toLowerCase()
      if (requested && !OBSERVER_MODES.includes(requested)) {
        problems.push(`goal-observer.mode 只支持 continuable、stateless（不接受 legacy 等别名）：${config.mode}`)
      } else if (requested) {
        mode = requested
      }
    }
  }
  const observeOnly = observeOnlyOption(config.observeOnly)
  const questionHandoff = questionHandoffOption(config.questionHandoff)
  // 续接/身份六项：显式值逐个校验后原样透传（⛔ 不再静默丢弃；非法即 problems ⇒ exit 1，⛔ 不猜默认）。
  const identityOption = observerAbsolutePathOption('identityPath', config.identityPath)
  const profileDirOption = observerAbsolutePathOption('profileDir', config.profileDir)
  const maxTurns = observerIntegerOption('maxTurns', config.maxTurns, 1, 1000)
  const maxHistoryChars = observerIntegerOption('maxHistoryChars', config.maxHistoryChars, 2000, 200000000)
  const rootSessionIds = observerRootSessionIdsOption(config.rootSessionIds)
  const disarmOnDispose = observerDisarmOnDisposeOption(config.disarmOnDispose)
  // 缺省身份根：`mode=continuable` 必须有持久身份路径，否则每轮只得到 no-identity-path 诊断、0 次模型。
  // 显式 identityPath 优先；省略时**默认**落在项目隔离状态根（⛔ 不落共享 profile、⛔ 不按 cwd/祖先猜）。
  const identityPath = identityOption === null
    ? (mode === 'continuable' ? observerIdentityDefault() : null)
    : identityOption
  if (Boolean(config.provider) !== Boolean(config.model)) problems.push('goal-observer.provider 与 model 必须同时指定')
  for (const key of ['provider', 'model']) {
    if (config[key] !== undefined && config[key] !== null && (typeof config[key] !== 'string' || !config[key].trim())) problems.push(`goal-observer.${key} 必须为非空字符串或null`)
  }
  const objectivePrefix = config.objectivePrefix ?? '[观察者]'
  if (typeof objectivePrefix !== 'string' || !objectivePrefix.trim()) problems.push('goal-observer.objectivePrefix 不能为空')
  const raw = config.notification ?? {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) problems.push('goal-observer.notification 必须是对象')
  const notification = { enabled: raw?.enabled === true, command: raw?.command ?? [], throttleMs: raw?.throttleMs ?? 300000 }
  if (raw?.enabled !== undefined && typeof raw.enabled !== 'boolean') problems.push('notification.enabled 必须为布尔值')
  if (!Array.isArray(notification.command) || notification.command.some(x => typeof x !== 'string' || !x.trim() || x.includes('\0'))) problems.push('notification.command 必须是非空字符串参数数组')
  if (notification.enabled && (!Array.isArray(notification.command) || !notification.command.length)) problems.push('启用通知前必须指定 notification.command')
  if (!Number.isSafeInteger(notification.throttleMs) || notification.throttleMs < 0 || notification.throttleMs > 86400000) problems.push('notification.throttleMs 必须是 0..86400000 的整数')
  if (raw?.cwd !== undefined && raw?.cwd !== null) {
    if (typeof raw.cwd !== 'string' || !isAbsolute(raw.cwd)) problems.push('notification.cwd 必须是绝对路径')
    notification.cwd = raw.cwd
  }
  return {
    enabled: config.enabled === true, mode, objectivePrefix,
    timeoutMs: positive('timeoutMs', 60000, 100, 300000), maxTokens: positive('maxTokens', 1800, 256, 16000),
    contextChars: positive('contextChars', 24000, 2000, 200000),
    ...(config.provider && config.model ? { provider: config.provider, model: config.model } : {}),
    ...(typeof config.policy === 'string' && config.policy.trim() ? { policy: config.policy } : {}),
    // 续接/身份：显式给了就原样写；identityPath 在 continuable 下必写（默认项目隔离根）；
    // profileDir 没有显式值就不写（运行时保持 no-profile-root 显式不可用，⛔ 不编造 profile 根）。
    ...(identityPath === null ? {} : { identityPath }),
    ...(profileDirOption === null ? {} : { profileDir: profileDirOption }),
    ...(maxTurns === null ? {} : { maxTurns }),
    ...(maxHistoryChars === null ? {} : { maxHistoryChars }),
    ...(rootSessionIds === null ? {} : { rootSessionIds }),
    ...(disarmOnDispose === null ? {} : { disarmOnDispose }),
    // 显式给了才写：省略时不多塞 observeOnly，旧生成结果与旧观察者行为保持一致。
    ...(observeOnly === null ? {} : { observeOnly }),
    // 省略整个 questionHandoff 键 ⇒ 不写（观察者按出厂关闭）；写了就按显式值写，enabled 缺省 false。
    ...(questionHandoff === null ? {} : { questionHandoff }),
    notification,
  }
}

function buildObserverUI(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('goal-observer-ui.enabled 必须为布尔值')
  return { enabled: config.enabled === true }
}

function buildPlanAuthor(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('plan-author.enabled 必须为布尔值')
  if (typeof config.pluginPath !== 'string' || !isAbsolute(config.pluginPath)) problems.push('plan-author.pluginPath 必须是本地源码绝对路径')
  const out = { enabled: config.enabled === true, projectRoot: workspace }
  // 作用域根由生成器统一取 deployment.workspace；config 里另给一个**不同**的 projectRoot ⇒ 部署参数自相矛盾：
  // 报错让人显式改 workspace，⛔ 不静默丢弃用户写下的显式值再偷偷按 workspace 生成（否则「配了 A 跑到 B」）。
  if (config.projectRoot !== undefined) {
    if (typeof config.projectRoot !== 'string' || !isAbsolute(config.projectRoot)) {
      problems.push('plan-author.projectRoot 必须是绝对路径')
    } else if (workspace && isAbsolute(workspace) && !samePath(config.projectRoot, workspace)) {
      problems.push(`plan-author.projectRoot 与 deployment.workspace 不是同一路径（生成器只按 workspace 绑作用域，不静默丢弃显式值）：${config.projectRoot} ≠ ${workspace}`)
    }
  }
  for (const key of ['profileDir', 'stateDir', 'diagnosticsDir']) {
    if (config[key] === undefined) continue
    if (typeof config[key] !== 'string' || !isAbsolute(config[key])) problems.push(`plan-author.${key} 必须是绝对路径`)
    else out[key] = config[key]
  }
  for (const key of ['timeoutMs', 'maxTurnsPerWorkflow', 'maxWorkflowsPerSession', 'minPlanChars', 'maxPromptChars']) {
    if (config[key] === undefined) continue
    if (!Number.isSafeInteger(config[key]) || config[key] <= 0) problems.push(`plan-author.${key} 必须是正整数`)
    else out[key] = config[key]
  }
  if (config.agentOptions !== undefined) {
    const options = config.agentOptions
    if (!options || typeof options !== 'object' || Array.isArray(options)
      || Object.keys(options).some(key => !['provider', 'model'].includes(key))
      || typeof options.provider !== 'string' || !options.provider.trim()
      || typeof options.model !== 'string' || !options.model.trim()) problems.push('plan-author.agentOptions 必须同时包含非空 provider 与 model')
    else out.agentOptions = { provider: options.provider, model: options.model }
  }
  return out
}

/**
 * 提问转交（宿主侧薄桥）配置：**保留部署方写下的显式参数**，缺省值仍照旧写出。
 *   · `enabled` 缺省 **false**：生成器只生成模板，⛔ 不替用户打开转交（⛔ 不把"依赖齐了"当成用户已同意启用）；
 *     显式 true 原样保留（那是部署方的决定，人工复核后再装载）。
 *   · `projects`：缺省 `[deployment.workspace]`；显式值时每项必须是绝对路径（⛔ 相对路径不参与作用域）。
 *   · 服务名/阈值/日志级别：显式值原样保留，⛔ 不静默丢弃；`bindingService` 缺省 `topicBinding`。
 * @param {object} config 部署参数里 question-handoff 的配置。
 * @returns {object} 生成进 patch 的 config 块。
 */
function buildQuestionHandoff(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('question-handoff.enabled 必须为布尔值')
  if (typeof config.pluginPath !== 'string' || !isAbsolute(config.pluginPath)) problems.push('question-handoff.pluginPath 必须是本地源码绝对路径')
  const projects = config.projects === undefined
    ? [workspace]
    : Array.isArray(config.projects)
      ? config.projects
      : null
  if (projects === null) {
    problems.push('question-handoff.projects 必须是绝对路径数组')
  } else {
    for (const entry of projects) {
      if (typeof entry !== 'string' || !entry.trim()) problems.push('question-handoff.projects 的每一项都必须是非空绝对路径')
      else if (!isAbsolute(entry.trim())) problems.push(`question-handoff.projects 的每一项都必须是绝对路径：${entry}`)
    }
  }
  const serviceName = (key, fallback) => {
    if (config[key] === undefined) return fallback
    if (typeof config[key] !== 'string' || !config[key].trim()) {
      problems.push(`question-handoff.${key} 必须是非空字符串`)
      return fallback
    }
    return config[key].trim()
  }
  const integer = (key, fallback, min) => {
    if (config[key] === undefined) return fallback
    if (!Number.isSafeInteger(config[key]) || config[key] < min) {
      problems.push(`question-handoff.${key} 必须是 >= ${min} 的整数`)
      return fallback
    }
    return config[key]
  }
  const logLevel = config.logLevel === undefined
    ? 'info'
    : ['debug', 'info', 'warn', 'error'].includes(config.logLevel) ? config.logLevel : null
  if (logLevel === null) problems.push('question-handoff.logLevel 只支持 debug/info/warn/error')
  return {
    // 缺省 false：只有部署参数显式写 true 才启用；⛔ 生成器不替用户打开转交。
    enabled: config.enabled === true,
    projects: projects === null ? [workspace] : projects.map(entry => typeof entry === 'string' ? entry.trim() : entry),
    observerService: serviceName('observerService', 'goalObserver'),
    bindingService: serviceName('bindingService', TOPIC_BINDING_SERVICE),
    repairService: serviceName('repairService', 'frameworkRepair'),
    retentionMs: integer('retentionMs', 1800000, 1000),
    maxEntries: integer('maxEntries', 200, 1),
    bindingTimeoutMs: integer('bindingTimeoutMs', 2000, 50),
    logLevel: logLevel === null ? 'info' : logLevel,
  }
}

/**
 * 只读绑定 provider（topic-binding）：三项路径都必须由部署方显式给出**绝对路径**，缺项直接报错。
 * ⛔ 不内置任何本机值、⛔ 不回退旧 install 路径；出厂 `enabled: false`（生成 `disabled: true`），由部署方显式打开。
 * @param {object} config 部署参数里 topic-binding 的配置。
 * @returns {{enabled:boolean, workspaceRoot:string, databasePath:string, pythonExecutable:string}} 生成进 patch 的 config 块。
 */
function buildTopicBinding(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('topic-binding.enabled 必须为布尔值')
  if (typeof config.pluginPath !== 'string' || !isAbsolute(config.pluginPath)) problems.push('topic-binding.pluginPath 必须是本地源码绝对路径')
  for (const key of ['workspaceRoot', 'databasePath', 'pythonExecutable']) {
    if (config[key] === undefined) {
      problems.push(`topic-binding.${key} 必填（显式绝对路径；⛔ 生成器不内置本机值、不回退旧路径）`)
    } else if (typeof config[key] !== 'string' || !config[key].trim() || !isAbsolute(config[key].trim())) {
      problems.push(`topic-binding.${key} 必须是显式绝对路径：${config[key]}`)
    }
  }
  return {
    enabled: config.enabled === true,
    workspaceRoot: typeof config.workspaceRoot === 'string' ? config.workspaceRoot.trim() : '',
    databasePath: typeof config.databasePath === 'string' ? config.databasePath.trim() : '',
    pythonExecutable: typeof config.pythonExecutable === 'string' ? config.pythonExecutable.trim() : '',
  }
}

function buildFrameworkRepair(config) {
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push('framework-repair.enabled 必须为布尔值')
  if (typeof config.pluginPath !== 'string' || !isAbsolute(config.pluginPath)) problems.push('framework-repair.pluginPath 必须是本地源码绝对路径')
  const out = { enabled: config.enabled === true, projectRoot: workspace, repairSandboxMode: 'workspace-write' }
  // 同上：显式给的 projectRoot 必须就是 workspace，否则报错（⛔ 不静默丢弃、不按 workspace 悄悄改写）。
  if (config.projectRoot !== undefined) {
    if (typeof config.projectRoot !== 'string' || !isAbsolute(config.projectRoot)) {
      problems.push('framework-repair.projectRoot 必须是绝对路径')
    } else if (workspace && isAbsolute(workspace) && !samePath(config.projectRoot, workspace)) {
      problems.push(`framework-repair.projectRoot 与 deployment.workspace 不是同一路径（生成器只按 workspace 绑作用域，不静默丢弃显式值）：${config.projectRoot} ≠ ${workspace}`)
    }
  }
  for (const key of ['profileDir', 'stateDir']) {
    if (config[key] === undefined) continue
    if (typeof config[key] !== 'string' || !isAbsolute(config[key])) problems.push(`framework-repair.${key} 必须是绝对路径`)
    else out[key] = config[key]
  }
  if (config.timeoutMs !== undefined) {
    if (!Number.isSafeInteger(config.timeoutMs) || config.timeoutMs <= 0) problems.push('framework-repair.timeoutMs 必须是正整数')
    else out.timeoutMs = config.timeoutMs
  }
  if (config.agentOptions !== undefined) {
    const options = config.agentOptions
    if (!options || typeof options !== 'object' || Array.isArray(options) || Object.keys(options).some(key => !['provider', 'model'].includes(key)) ||
        ![options.provider, options.model].every(value => typeof value === 'string' && value.trim() !== '')) problems.push('framework-repair.agentOptions 必须同时包含非空 provider 与 model')
    else out.agentOptions = { provider: options.provider, model: options.model }
  }
  if (config.repairSandboxMode !== undefined && config.repairSandboxMode !== 'workspace-write') problems.push('生成器只提供 workspace-write 修复模板；扩大文件权限需部署方另行核定')
  return out
}

function buildStatusReview(config) {
  const id = 'status-review'
  const keys = ['enabled', 'pluginPath', 'projectRoot', 'profileDir', 'databasePath', 'pythonExecutable', 'timeoutMs', 'focusTimeoutMs', 'agentOptions']
  for (const key of Object.keys(config)) {
    if (!keys.includes(key)) problems.push(`${id}.${key} 不受生成器支持，不静默丢弃`)
  }
  if (config.enabled !== undefined && typeof config.enabled !== 'boolean') problems.push(`${id}.enabled 必须为布尔值`)
  if (typeof config.pluginPath !== 'string' || !isAbsolute(config.pluginPath)) problems.push(`${id}.pluginPath 必须是本地源码绝对路径`)
  const out = { enabled: config.enabled === true, projectRoot: workspace }
  if (config.projectRoot !== undefined && (typeof config.projectRoot !== 'string'
    || !isAbsolute(config.projectRoot) || !samePath(config.projectRoot, workspace))) {
    problems.push(`${id}.projectRoot 必须与 deployment.workspace 是同一路径`)
  }
  if (config.profileDir !== undefined) {
    if (typeof config.profileDir !== 'string' || !isAbsolute(config.profileDir)) problems.push(`${id}.profileDir 必须是绝对路径`)
    else out.profileDir = config.profileDir
  }
  if ((config.databasePath === undefined) !== (config.pythonExecutable === undefined)) {
    problems.push(`${id}.databasePath 与 pythonExecutable 必须同时显式配置`)
  }
  for (const key of ['databasePath', 'pythonExecutable']) {
    if (config[key] === undefined) continue
    if (typeof config[key] !== 'string' || !isAbsolute(config[key])) problems.push(`${id}.${key} 必须是绝对路径`)
    else out[key] = config[key]
  }
  for (const key of ['timeoutMs', 'focusTimeoutMs']) {
    if (config[key] === undefined) continue
    if (!Number.isSafeInteger(config[key]) || config[key] <= 0) problems.push(`${id}.${key} 必须是正整数`)
    else out[key] = config[key]
  }
  if (config.agentOptions !== undefined) {
    const options = config.agentOptions
    if (!options || typeof options !== 'object' || Array.isArray(options)
      || Object.keys(options).some(key => !['provider', 'model'].includes(key))
      || typeof options.provider !== 'string' || !options.provider.trim()
      || typeof options.model !== 'string' || !options.model.trim()) {
      problems.push(`${id}.agentOptions 必须同时包含非空 provider 与 model`)
    } else out.agentOptions = { provider: options.provider, model: options.model }
  }
  return out
}

const builders = {
  'agent-instruction-filter': buildFilter,
  'workspace-host': buildWorkspaceHost,
  'doc-gap': buildDocGap,
  'autodl-events': buildEvents,
  'goal-observer': buildObserver,
  'goal-observer-ui': buildObserverUI,
  'plan-author': buildPlanAuthor,
  'question-handoff': buildQuestionHandoff,
  'topic-binding': buildTopicBinding,
  'framework-repair': buildFrameworkRepair,
  'status-review': buildStatusReview,
}

const selected = args.only.length > 0 ? args.only : PLUGIN_IDS.filter((id) => id in plugins)
for (const id of args.only) {
  if (!PLUGIN_IDS.includes(id)) problems.push(`--only 里有不认识的插件 id：${id}`)
}

// ⚠️ 先跑 build（各 build 会往 problems 里加「启用但没配齐」这类问题），再统一判。
const blocks = []
for (const id of selected) {
  if (!PLUGIN_IDS.includes(id)) continue
  if (!(id in plugins)) {
    console.error(`未执行：--only 指定了 ${id}，但部署参数里没有它`)
    process.exit(2)
  }
  if (!plugins[id] || typeof plugins[id] !== 'object' || Array.isArray(plugins[id])) {
    problems.push(`${id} 配置必须是对象`)
    continue
  }
  const config = builders[id](plugins[id])
  blocks.push({ id, name: pluginName(id, plugins[id]), config })
}

if (problems.length > 0) {
  console.error(`输入不合法（${problems.length} 条），未生成：`)
  for (const problem of problems) console.error(`  ✗ ${problem}`)
  process.exit(1)
}

function localStamp() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const offset = -now.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} `
    + `${pad(now.getHours())}:${pad(now.getMinutes())} `
    + `${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`
}

const header = [
  '# GENERATED-BY: gen-profile-patch.mjs（参数化生成，供人工复核）',
  `# GENERATED-AT: ${localStamp()}`,
  '# PURPOSE: DSH 插件加载配置片段。⛔ 本文件不会自动生效，也不会被本工具写进 profile。',
  '# 使用方式见 docs/dsh.md §装载：人复核 → 安装器 install_bundle / apply patch → 重启宿主 → 三层验收。',
  '# ⚠️ 生成成功 ≠ 已加载；文件已改 ≠ 目标会话已使用。',
]

const body = blocks.map((block) => {
  // topic-binding 的「启用」只由装载器的 disabled 表达；config 里不写 enabled（provider 不读它，写了容易误会）。
  const config = block.id === 'topic-binding'
    ? { workspaceRoot: block.config.workspaceRoot, databasePath: block.config.databasePath, pythonExecutable: block.config.pythonExecutable }
    : block.config
  const configYaml = yaml(config, 8)
  return [
    '- insert:',
    `    - id: ${block.id}`,
    `      name: ${scalar(block.name)}`,
    // 只观察 UI 与只读绑定 provider 用 disabled 表达「装载但停用」；其它插件的启用语义走各自的 enabled。
    ['goal-observer-ui', 'topic-binding', 'workspace-host'].includes(block.id) ? `      disabled: ${block.config.enabled !== true}` : null,
    configYaml.length > 0 ? '      config:' : null,
    configYaml.length > 0 ? configYaml : null,
  ].filter(Boolean).join('\n')
}).join('\n')

const output = `${header.join('\n')}\n\n${body}\n`

if (args.out) {
  const outPath = resolve(args.out)
  const normalized = normalize(outPath)
  const looksLikeProfile = normalized.split(sep).some((part) => part === '.dsh' || part.startsWith('profiles'))
  if (looksLikeProfile && args.allowProfilePath !== true) {
    console.error(`未执行：输出路径看起来在 DSH profile 里（${outPath}）。`)
    console.error('本工具只生成「给人审核」的文件。确要写那里，请加 --allow-profile-path，并自行承担后果。')
    process.exit(2)
  }
  try {
    writeFileSync(outPath, output, 'utf8')
  } catch (error) {
    console.error(`未执行：写不进 ${outPath}（${error.message}）`)
    process.exit(2)
  }
  console.error(`已生成：${outPath}（${blocks.length} 个插件条目）。⛔ 仍要人复核 + 安装器装载。`)
} else {
  process.stdout.write(output)
}

console.log('')
console.log(`条目：${blocks.map((block) => block.id).join('、')}`)
console.log('下一步（人做）：① 复核本文件 ② 按 docs/dsh.md 走安装器 ③ 重启宿主 ④ 按三层验收取证据。')
