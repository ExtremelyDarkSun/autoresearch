// GENERATED-BY: DSH agent（workspace-host 逻辑开关接线，2026-12-15 +08:00）。
// LAST-EDIT: 2026-12-26 区分按需委托、正式关联、非正式声明和按风险审阅。此前：2026-12-25 更新负责人提示，说明重复线索不续案及主会话复试条件。此前：按实时专题负责人绑定方案作者和研究轮反馈，按请求过滤回报工具。此前：2026-12-16 六组件独立只读观察。此前： 2026-12-16 独立派工跟随父请求。此前： 2026-12-16 保留外部观察者。此前： 2026-12-16（api.ready() 初次挂载失败后幂等回收本次部分加载的子插件与开关，旧引用失效；回收失败如实上抛；已成功加载后临时观察者冲突仍可恢复）
// PURPOSE: 在独立工作区加载现有研究插件，保留父作用域的工作轮服务；可选接入指令减负入口与工具展示投影；可显式启用无需重启的逻辑开关与管理工具。
// ORIGIN: kernel/adapters/dsh-source/dsh-work-round/index.mjs 与现有 plan-author/status-review 插件；可选模块 kaggle-context/kaggle-tool-view；switches.mjs 与 controls.mjs。
// CUMULATIVE-DELTA: 2026-12-26 区分按需委托、正式关联、非正式声明和按风险审阅。此前：负责人提示区分新案、查案、补充新线索和复试登记，不改逻辑。此前：接入负责人绑定与共享反馈账本。此前：六组件按目标限定挂载与查询。此前：区分加载、解析和缓存命中。此前：区分依赖加载源、磁盘与未知状态。此前：增加只读版本核验，不将历史快照视为在线状态。此前：单独验证现存父服务、会话、组件和配置，不签发安装授权。此前： 工作区派工按父会话实时路由，保持角色隔离。此前： 独立六组件模式不接管观察者、提问桥和全局修复工具。此前： 显式根与便携绑定接线；按项目认领诊断服务；仅隔离 workRound；生命周期随封装释放；新增两个独立布尔开关（默认关），不加入组件列表，关闭时保持旧路径与旧配置等价；pluginControls=true 时提供唯一 gate（活根会话+工作区+已应用开关）、plugins 服务与 workspace_plugins 工具；默认关闭控件时与原版一致。二轮复核：观察者使用 observerEpoch，仅当该会话 goal-observer/communication/question-handoff 有效值变化时推进（无关插件、defaults 及被会话覆盖抵消的工作区变更不打断在途观察；管理监听器与公共 pluginEpoch 仍看到所有变化；drop 比较后推进；卸载清理代际并拒绝）。2026-12-16：api.ready() 在首次成功前失败时自动幂等释放本次子插件、内存开关控制器、监听与作用域服务，旧引用拒绝或失效；回收失败不吞并随初始化错误一起上抛；不触碰其它会话、持久开关文件与全局观察者；首次成功后的临时观察者冲突保持可恢复。
import { observeDependencies, observeCoverage } from '../../dependency-observation.mjs'
import fs from 'node:fs/promises'
import { realpathSync, lstatSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import * as workRound from '../../../../adapters/dsh-source/dsh-work-round/index.mjs'
import * as planAuthor from '../plan-author/index.mjs'
import {createFeedbackLedger} from '../plan-author/ledger.mjs'
import * as statusReview from '../status-review/index.mjs'
import { createTopicBindingReader, createSyncTopicBindingReader } from '../../tools/topic-binding.mjs'
import { createSwitches, LOCKED_IDS } from './switches.mjs'
import { createControls, isLiveWorkspaceRoot } from './controls.mjs'

export const name = 'workspace-host'
export const inject = ['agents', 'subagents', 'tools']
const COMPONENTS = Object.freeze(['plan-author', 'status-review', 'work-round'])
const OPTIONAL = ['framework-repair', 'communication', 'tool-catalog', 'goal-observer', 'self-repair']
// 与 DSH parentAgentOptionsForDelegation 一致：请求头整对优先，首次请求前才用创建选项。
export function parentRoute(agent) {
  const route = agent?.session?.requestHeader?.()?.config ?? agent?.options
  const {provider, model} = route ?? {}
  if (![provider,model].every(v=>typeof v==='string' && v.trim() && v.trim()===v)) {
    throw new Error('workspace-host: 无法核实主会话当前 provider/model，不派工、不改用其他 API')
  }
  return {provider,model}
}
function observerOptions(config, root) {
  const opts = config.goalObserver
  if (!opts || Object.keys(opts).some(k => !['provider','model','rootSessionIds'].includes(k)) ||
      ![opts.provider,opts.model].every(x=>typeof x==='string' && x.trim()===x && x.length>0) ||
      !Array.isArray(opts.rootSessionIds) || !opts.rootSessionIds.every(id=>typeof id==='string' && /^session-[a-zA-Z0-9_-]+$/.test(id))) throw new Error('workspace-host: invalid goalObserver scope or model')
  if (!config.components.includes('communication')) throw new Error('workspace-host: observer requires communication')
  return { ...opts, rootSessionIds:[...opts.rootSessionIds], mode:'continuable',disarmOnDispose:false,
    identityPath:path.join(root,'.autoresearch','observer-identity.json'),
    questionHandoff:{enabled:true,workspaceRoot:root}, notification:{enabled:false} }
}
const RESERVED = ['enabled', 'projectRoot', 'frameworkRoot', 'databasePath', 'pythonExecutable', 'pythonExe', 'profileDir']

function repairScope(ctx, root, gate, plugin) {
  function acceptParent(agent) {
    const h = agent?.session?.header
    const base = typeof h?.cwd === 'string' && path.isAbsolute(h.cwd) && contains(root, h.cwd) &&
      h.origin !== 'subagent' && !h.parentSession && (h.delegationDepth ?? 0) === 0 &&
      Array.from(ctx.agents.roots()).includes(agent)
    if (!base) return false
    if (typeof gate !== 'function' || typeof plugin !== 'string') return true
    try { return gate(plugin, agent) === true } catch { return false }
  }
  function registerTool(tool) {
    const active = new Map()
    function mount({agent}) {
      if (!acceptParent(agent) || active.has(agent)) return
      const fiber = agent.ctx.inject(['tools'], scope => scope.tools.register(tool))
      active.set(agent, fiber)
    }
    const stop = ctx.on('agent/created', mount)
    const dispose = async () => {
      stop()
      await Promise.all([...active.values()].map(f => f.dispose()))
      active.clear()
    }
    try { for (const agent of ctx.agents.list()) mount({agent}) }
    catch (err) { void dispose(); throw err }
    return dispose
  }
  return { acceptParent, registerTool }
}
const fold = value => path.resolve(value).replaceAll('\\', '/').toLowerCase()
const contains = (parent, child) => {
  const rel = path.relative(fold(parent), fold(child))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}
function absolute(key, value) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) throw new Error(`workspace-host: ${key} 必须是显式绝对路径。`)
  return value
}
export function serviceName(projectRoot) {
  return 'workspaceHost_' + createHash('sha256').update(fold(projectRoot)).digest('hex').slice(0, 16)
}

async function installationReceipt(ctx, api, nonce, sessionId, live) {
  const folder = path.dirname(api.frameworkRoot)
  const manifest = path.join(folder,'manifest.json')
  const destination = path.join(folder,`loaded-${nonce}.json`)
  const entry = await fs.realpath(new URL(import.meta.url))
  const readManifest = async () => {
    const stat = await fs.lstat(manifest)
    if (!stat.isFile() || stat.nlink!==1 || stat.size>4*1024*1024 || await fs.realpath(manifest)!==manifest) throw new Error('installation: unsafe manifest')
    return fs.readFile(manifest,'utf8')
  }
  const bytes = await readManifest()
  const m = JSON.parse(bytes)
  if (m.schema!=='workspace-host-install/v2' || m.nonce!==nonce || m.target_session!==sessionId || m.entry!==entry ||
      m.receipt!==destination || m.framework_root!==api.frameworkRoot || m.project_root!==api.projectRoot ||
      !path.isAbsolute(m.legacy_project_root) || m.legacy_project_root===api.projectRoot) throw new Error('installation: request mismatch')
  const deadline = performance.now()+5000
  while (live() && !api.sessionView(sessionId)?.mounted && performance.now()<deadline) {
    await new Promise(resolve=>setTimeout(resolve,25))
  }
  if (!live()) return 'disposed'
  const view = await api.installationObservation(sessionId)
  if (view.profile_dir!==m.profile_dir || view.candidate_sha256!==m.candidate_sha256 || !live()) throw new Error('installation: stale profile')
  const record = {schema:'workspace-host-loaded/v2',ok:true,nonce,entry,legacy_project_root:m.legacy_project_root,target_session:sessionId,...view}
  // Do not overwrite the first observation on restart. Never infer approval from it.
  try { await fs.lstat(destination); return 'already-present' } catch (e) { if (e.code!=='ENOENT') throw e }
  const staging = destination+'.host-staging'
  await fs.writeFile(staging, JSON.stringify(record), {flag:'wx',mode:0o600})
  try {
    if (bytes!==await readManifest() || JSON.stringify(await api.installationObservation(sessionId))!==JSON.stringify(view) || !live()) throw new Error('installation: scope changed')
    await fs.link(staging,destination)
  } finally { await fs.unlink(staging) }
  return 'published'
}

export async function apply(ctx, config = {}) {
  if (config.enabled === false) return
  const projectRoot = await fs.realpath(absolute('projectRoot', config.projectRoot))
  if (!(await fs.stat(projectRoot)).isDirectory()) throw new Error('workspace-host: projectRoot 必须是目录。')
  const frameworkRoot = await fs.realpath(absolute('frameworkRoot', config.frameworkRoot))
  if (!(await fs.stat(frameworkRoot)).isDirectory()) throw new Error('workspace-host: frameworkRoot 必须是目录。')
  const profileDir = absolute('profileDir', config.profileDir)
  const databasePath = absolute('databasePath', config.databasePath)
  const pythonExecutable = absolute('pythonExecutable', config.pythonExecutable)
  const components = config.components ?? COMPONENTS
  if (!Array.isArray(components) || components.length === 0 || new Set(components).size !== components.length
    || components.some(item => !COMPONENTS.includes(item) && !OPTIONAL.includes(item))) throw new Error('workspace-host: components 必须是不重复的固定插件名称。')
  for (const key of ['kaggleContext', 'kaggleToolView', 'kaggleModules', 'pluginControls']) {
    if (config[key] !== undefined && typeof config[key] !== 'boolean') {
      throw new Error(`workspace-host: ${key} 必须是布尔值。`)
    }
  }
  if (config.pluginDefaultsPath !== undefined) {
    const defaults = config.pluginDefaultsPath
    if (typeof defaults !== 'string' || defaults.length === 0 || !path.isAbsolute(defaults) || /[\u0000-\u001f]/.test(defaults)) {
      throw new Error('workspace-host: pluginDefaultsPath 必须是显式绝对路径。')
    }
    if (config.pluginControls !== true) throw new Error('workspace-host: pluginDefaultsPath 需要同时显式设置 pluginControls:true。')
    if (contains(projectRoot, defaults)) throw new Error('workspace-host: pluginDefaultsPath 必须是工作区外的显式默认模板路径，避免项目文件影响默认值。')
  }
  if (components.includes('self-repair')) {
    // 自修复不能把另一份副本当作当前宿主。目录一致不是内存版本或恢复证明。
    const loadedRoot = await fs.realpath(new URL('../../../../../', import.meta.url))
    if (path.relative(loadedRoot, frameworkRoot) !== '') throw new Error('workspace-host: frameworkRoot mismatch for self-repair')
  }
  if (Object.keys(config.frameworkRepair ?? {}).some(k => !['agentOptions', 'timeoutMs', 'repairSandboxMode', 'extraEvidenceRoots'].includes(k))) throw new Error('workspace-host: frameworkRepair 仅支持模型、超时、repairSandboxMode 与 extraEvidenceRoots 配置。')
  if (config.frameworkRepair?.extraEvidenceRoots !== undefined) {
    const extra = config.frameworkRepair.extraEvidenceRoots
    if (!Array.isArray(extra) || extra.some(root => typeof root !== 'string' || root === '' || !path.isAbsolute(root) || /[\u0000-\u001f]/.test(root))) {
      throw new Error('workspace-host: frameworkRepair.extraEvidenceRoots 必须是绝对路径字符串数组。')
    }
  }
  for (const key of ['workRound', 'planAuthor', 'statusReview', 'frameworkRepair']) {
    const options = config[key]
    if (options !== undefined && (options === null || typeof options !== 'object' || Array.isArray(options))) {
      throw new Error(`workspace-host: ${key} 必须是配置对象。`)
    }
    if (RESERVED.some(field => Object.hasOwn(options ?? {}, field))) throw new Error(`workspace-host: ${key} 不得覆盖工作区、代码根、数据库、解释器或 profile。`)
  }
  const parentRoot = ctx.get('workRound')?.policy?.()?.projectRoot
  if (typeof parentRoot === 'string' && (contains(parentRoot, projectRoot) || contains(projectRoot, parentRoot))) {
    throw new Error('workspace-host: 项目范围与现有工作轮范围重叠，拒绝重复挂载。')
  }
  const boundTopics = createSyncTopicBindingReader({ workspaceRoot: projectRoot, databasePath, pythonExecutable })
  const repair = components.includes('framework-repair') ? await import('../framework-repair/index.mjs') : null
  if (repair && !config.frameworkRepair?.agentOptions) throw new Error('workspace-host: frameworkRepair 必须指定模型。')
  const observer = components.includes('goal-observer') ? await import('../goal-observer/index.mjs') : null
  const companion = config.externalObserver !== undefined
  if (companion && (observer || components.includes('self-repair') || ![5, 6].includes(components.length) ||
      config.goalObserver !== undefined || config.installationNonce !== undefined || config.pluginControls !== true)) {
    throw new Error('workspace-host: incompatible external observer scope')
  }
  const settings = companion ? observerOptions({...config, goalObserver: config.externalObserver}, projectRoot)
    : observer ? observerOptions(config, projectRoot) : null
  if (companion && settings.rootSessionIds.length !== 1) throw new Error('workspace-host: expected one external observer target')
  // 不访问或接管旧观察者的身份和回调。没有父服务时也不启动替代者。
  // Wait only for the existing external observer. Never create a replacement.
  if (companion && !ctx.get('goalObserver', false)) {
    await new Promise((resolve, reject) => {
      let done = false, off, cancel, timer
      const finish = error => {
        if (done) return
        done = true
        clearTimeout(timer)
        off?.()
        cancel?.()
        if (error) reject(error)
        else resolve()
      }
      const check = () => { if (ctx.get('goalObserver', false)) finish() }
      off = ctx.on('internal/service', name => { if (name === 'goalObserver') check() })
      cancel = ctx.on('internal/plugin', fiber => {
        if (fiber === ctx.fiber && fiber.uid === null) finish(new Error('workspace-host: disposed while waiting for external observer'))
      })
      timer = setTimeout(() => finish(), 3000)
      check()
    })
  }
  const externalOwner = companion ? ctx.get('goalObserver', false) : null
  if (companion && !externalOwner) throw new Error('workspace-host: external observer service missing')
  const bridgeStatus = companion ? 'external' : 'registered'
  const digest = bytes => createHash('sha256').update(bytes).digest('hex')
  const mountProfile = companion && ctx.get('profileContext', false)
  const mountConfig = companion && digest(JSON.stringify(config))
  const mountTarget = companion && settings.rootSessionIds[0]
  const identifyPatch = bytes => {
    // Only support an unmodified, uniquely identifiable generated fragment appended last.
    const marker = Buffer.from('# GENERATED-BY: gen-profile-patch.mjs')
    const i = bytes.indexOf(marker)
    if (i < 0 || i !== bytes.lastIndexOf(marker) || (i && bytes[i-1] !== 10)) throw new Error('companion: ambiguous fragment')
    return { profile: digest(bytes), fragment: digest(bytes.subarray(i)) }
  }
  const patchDigest = async () => {
    const file = mountProfile?.patchPath
    if (!file || !path.isAbsolute(file) || file !== path.resolve(mountProfile.dir,'cordis.patch.yml') ||
        await fs.realpath(file) !== file) throw new Error('companion: profile mismatch')
    const stat = await fs.lstat(file)
    if (!stat.isFile() || stat.nlink !== 1) throw new Error('companion: unsafe profile')
    return identifyPatch(await fs.readFile(file))
  }
  // 缺基线时仍允许无 profile 的独立夹具挂载，但不补签事后观察。
  const mountPatch = mountProfile ? await patchDigest().catch(()=>null) : null
  const routed = {}
  for (const [component,key] of [['plan-author','planAuthor'],['status-review','statusReview'],['framework-repair','frameworkRepair']]) {
    if (!components.includes(component)) continue
    const options = config[key]?.agentOptions
    if (settings && options !== undefined && (options?.provider !== settings.provider || options?.model !== settings.model)) {
      throw new Error(`workspace-host: ${key} route mismatch`)
    }
    routed[key] = settings ? {...config[key], agentOptions:{...options,provider:settings.provider,model:settings.model}} : config[key]
  }
  // 父级服务可能在本插件之后热加载。只检查未隔离的父上下文，不把自己的服务当冲突。
  const checkObserverOwner = agent => {
    const parent = observer && ctx.get('goalObserver', false)
    if (!parent) return
    const other = observer.independentScope(parent,settings.rootSessionIds,agent)
    const isolatedDir = file => {
      if (!file || !path.isAbsolute(file)) return null
      const dir = path.dirname(file)
      if (fold(realpathSync.native(dir)) !== fold(dir)) return null
      const stat = lstatSync(file,{throwIfNoEntry:false})
      if (stat && (!stat.isFile() || stat.nlink !== 1 || stat.isSymbolicLink())) return null
      return dir
    }
    const oldDir = isolatedDir(other)
    const newDir = oldDir && isolatedDir(settings.identityPath)
    if (!newDir || contains(projectRoot,oldDir) || contains(oldDir,newDir)) throw new Error('workspace-host: existing observer scope unknown or overlapping')
  }
  checkObserverOwner()
  const base = repair ? ctx.isolate('workRound').isolate('frameworkRepair') : ctx.isolate('workRound')
  const selfRepair = components.includes('self-repair') ? await import('../../../../adapters/dsh-source/dsh-self-repair/index.mjs') : null
  if (selfRepair && !observer) throw new Error('workspace-host: self-repair requires workspace observer')
  const local = selfRepair ? base.isolate('selfRepair') : base
  const scoped = components.includes('communication') ? local.isolate('goalObserver').isolate('topicBinding') : local
  if (observer) scoped.provide('topicBinding', {boundTopics})
  const communication = components.includes('communication') ? await import('../../../../adapters/dsh-source/dsh-communication/index.js') : null
  const catalog = components.includes('tool-catalog') ? await import('../../../../adapters/dsh-source/dsh-tool-catalog/index.js') : null
  const registry = catalog ? (await import('./catalog.mjs')).workspaceCatalog(projectRoot,pythonExecutable) : null
  const controlsOn = config.pluginControls === true
  // kaggleModules:false = 本地整体移除两个 kaggle 可选模块（不加载、不计入 installed）。
  // 缺省保持旧行为：pluginControls:true 时仍加载，供开关按需启用。
  const kaggleModules = config.kaggleModules !== false
  const kaggleContextModule = kaggleModules && (config.kaggleContext === true || controlsOn) ? await import('../kaggle-context/index.mjs') : null
  const kaggleToolViewModule = kaggleModules && (config.kaggleToolView === true || controlsOn) ? await import('../kaggle-tool-view/index.mjs') : null
  // 实际装载的组件清单即控制器看到的 installed；默认关闭控件时不创建控制器、不写任何状态文件。
  const componentIds = ['plan-author', 'status-review', 'work-round', 'framework-repair', 'communication', 'tool-catalog', 'goal-observer', 'self-repair']
  const pluginInstalled = componentIds.filter(id => components.includes(id))
  if (components.includes('communication') && components.includes('goal-observer')) pluginInstalled.push('question-handoff')
  if (controlsOn && kaggleModules) pluginInstalled.push('kaggle-context', 'kaggle-tool-view')
  const pluginInitial = {}
  for (const id of pluginInstalled) pluginInitial[id] = false
  for (const id of components) if (pluginInstalled.includes(id)) pluginInitial[id] = true
  if (pluginInstalled.includes('question-handoff')) pluginInitial['question-handoff'] = true
  if (controlsOn) {
    pluginInitial['kaggle-context'] = config.kaggleContext === true
    pluginInitial['kaggle-tool-view'] = config.kaggleToolView === true
  }
  const controller = controlsOn ? await createSwitches({
    root: projectRoot,
    installed: pluginInstalled,
    initial: pluginInitial,
    ...(config.pluginDefaultsPath !== undefined ? { defaultsPath: config.pluginDefaultsPath } : {}),
  }) : null
  let active = true
  let hostActive = true
  let initialReady = false
  let recyclePromise = null
  let observerRequestStop = null
  let installationStop = null
  let workspaceEpoch = 0
  const sessionEpochs = new Map()
  const legacySessionEpochs = new Map()
  const gateSignatures = new Map()
  const OBSERVER_GATE_IDS = Object.freeze(['goal-observer', 'communication', 'question-handoff'])
  const gateListeners = new Set()
  const instructionProviders = new Set()
  const toolViews = new Map()
  const toolViewStops = []
  const controlMounts = new Map()
  const switchError = (code, message) => Object.assign(new Error(message), { code })
  const disposedError = () => switchError('E_WORKSPACE_HOST_DISPOSED', 'workspace-host: 工作区封装已卸载，旧引用失效。')
  const getAgents = () => scoped.agents ?? ctx.agents
  const workspaceRootAllowed = agent => {
    if (!hostActive || !agent || typeof agent !== 'object') return false
    const session = agent.session
    const header = session?.header
    if (typeof session?.id !== 'string' || session.id === '') return false

    let agents
    try { agents = getAgents() } catch { return false }
    let live
    try { live = agents?.get?.(agent.id) } catch { return false }
    if (live !== agent) return false
    if (!header || header.origin === 'subagent' || header.parentSession || (header.delegationDepth ?? 0) !== 0) return false
    if (typeof header.cwd !== 'string' || !path.isAbsolute(header.cwd) || !contains(projectRoot, header.cwd)) return false
    try {
      if (typeof agents?.roots === 'function' && !Array.from(agents.roots()).includes(agent)) return false
    } catch { return false }
    return true
  }
  const baseAgentAllowed = agent => workspaceRootAllowed(agent) && (!companion || agent.session.id === mountTarget)
  const shareRoots = companion
  // Host administration stays pinned. Shared research tools follow current DB ownership.
  const researchScope = agent => shareRoots ? workspaceRootAllowed(agent) : baseAgentAllowed(agent)
  const owner = (agent, topic) => {
    if (!workspaceRootAllowed(agent)) return false
    try { return boundTopics(projectRoot, agent.session.id).some(row => topic === undefined || row.id === topic) } catch { return false }
  }
  const repairName = companion ? 'workspace_framework_repair' : 'framework_repair'
  if (repair) scoped.on('system-prompt/assemble', async (_assembly,{agent},next) => {
    const packet = await next()
    if (!workspaceRootAllowed(agent) || !packet.tools.some(t=>t.name===repairName)) return packet
    return {...packet, tools:packet.tools.filter(t=>t.name!=='self_repair' && !(companion && t.name==='framework_repair'))}
  })
  const readBindings = createTopicBindingReader({ workspaceRoot: projectRoot, databasePath, pythonExecutable })
  async function resolveAuthorBinding(agent) {
    if (!workspaceRootAllowed(agent)) throw new Error('workspace-host: 方案作者需要当前工作区的活根会话。')
    const sessionId = agent.session.id
    // 只读桥在同一查询核对当前代际、open 且未结束的任期和 leader，不沿用上轮结果。
    const rows = await readBindings(projectRoot, sessionId)
    if (!workspaceRootAllowed(agent) || agent.session.id !== sessionId) throw new Error('workspace-host: 查询期间会话已变化。')
    if (!rows.length) return null
    if (rows.length !== 1) throw new Error('workspace-host: 负责人绑定多个专题，无法确定唯一专题。')
    if (rows[0].generation < 1) throw new Error('workspace-host: 负责人任期代际无效。')
    return {topic:rows[0].id, generation:rows[0].generation, workspace:projectRoot}
  }
  const ledger=createFeedbackLedger({projectRoot,resolveAuthorBinding})
  if (shareRoots || components.includes('plan-author')) {
    const ownerTools = new Set(['request_plan_audit','submit_topic_report','work_round','tool_catalog_scaffold'])
    scoped.on('system-prompt/assemble', async (_assembly, {agent}, next) => {
      const packet = await next()
      if (!workspaceRootAllowed(agent)) return packet
      let bound = false, failed = false, authorBinding
      if (shareRoots || packet.tools.some(t => t.name === 'report_experiment_outcome')) {
        try { authorBinding=await resolveAuthorBinding(agent); bound = Boolean(authorBinding) }
        catch { failed = true }
      }
      const enabled = gate('plan-author', agent)
      const tools = packet.tools.filter(({name}) => {
        if (name === 'report_experiment_outcome') return enabled && bound
        if (name === 'propose_experiment_plan') return enabled
        return !shareRoots || bound || !ownerTools.has(name)
      })
      let projected=packet.sections?.filter(s=>!(bound||failed)||s.name!=='plan-author-current-plan') ?? []
      if (bound && enabled && tools.some(t=>t.name==='report_experiment_outcome')) {
        try {
          const reminder=await ledger.checkAuthorPending({binding:authorBinding,agent,reminderOnly:true})
          if(reminder) projected.push({name:'topic-author-pending',text:reminder})
          const plan=await ledger.projectPlan?.(authorBinding,agent.session.id)
          if(plan) projected.push({name:'plan-author-current-plan',text:plan})
        } catch { projected.push({name:'topic-author-state-error',text:'专题作者记录读取失败，先核对回执，不能假定已反馈。'}) }
      }
      if (!shareRoots) return {...packet, sections:projected,tools}
      const authorHint = enabled
        ? '研究中，主 Agent 可按需用 propose_experiment_plan 委托独立作者设计机制、比较方案或提出转向方案。'
          + '简单诊断可自行处理，不必每轮委托。主 Agent 可指定方向。作者须交付完整可审的方案。'
          + '同专题跨方案续接原作者，方案各自计版。'
          + '正式研究在 work_round begin 或 finish 用 research_link 关联实验（workflow_id、version、experiment、stage）。finish 沿用 begin 已有的关联。'
          + '正式研究轮结束后立即用 report_experiment_outcome 回传结果、分析和结论，不等下次设计。'
          + '非正式研究用 research_informal 声明原型、探索或试跑（prototype、exploration、trial），不得与 research_link 同传。'
        : ''
      const text = (failed ? '读取专题绑定失败，负责人操作已禁用。' : bound ? `当前是已绑定负责人。${authorHint}研究工作轮用 work_round。用 request_plan_audit 独立审阅方案。说明待审问题，按风险确定审阅重点和深度。重要结论交 submit_topic_report，不自行反复重写报告。` : '')
        + '框架故障用 workspace_framework_repair。已有案件先用 status 查状态。新案用 submit 提交原操作、错误原文和范围。blocked 时停止。只有新线索才用 reuse_hint 续原案。重复线索不触发续接。ready-for-parent-retry 不代表恢复。主会话须先确认授权有效、修复已生效且重复执行安全。仅在此状态且满足上述条件时，按原操作逐字复试一次。用 retry_result 登记成败并附真实工具结果。工具不可用时说明阻碍，不代替授权。'
      const sections = projected.filter(s => bound || !['status-review','work-round'].includes(s.name))
      return {...packet, sections:[...sections,{name:'workspace-research-routing',text}],
        tools}
    })
  }
  // Keep the installation query and control switch scope independent of topic ownership.
  const inMount = companion ? { acceptsRoot: baseAgentAllowed } : {}
  const resolveGateAgent = value => {
    try {
      if (typeof value === 'string' && value !== '') {
        const agents = getAgents()
        const matches = Array.from(agents?.roots?.() ?? []).filter(agent => agent?.session?.id === value)
        return matches.length === 1 && baseAgentAllowed(matches[0]) ? matches[0] : null
      }
      if (value && typeof value === 'object') return baseAgentAllowed(value) ? value : null
    } catch { /* 解析失败按未授权处理 */ }
    return null
  }
  // 唯一动态 gate：先校验活实例/根会话/工作区，再按当前 ws 策略、默认值与依赖求值；未启用控件时保持原行为（恒真）。
  const gate = (plugin, agentOrSessionId) => {
    try {
      if (!hostActive) return false
      if (shareRoots && ['plan-author','framework-repair','status-review','communication'].includes(plugin) && workspaceRootAllowed(agentOrSessionId)) return controller.enabled(plugin,agentOrSessionId.session.id)
      if (companion && !resolveGateAgent(agentOrSessionId)) return false
      if (!controller) return true
      if (typeof plugin !== 'string') return false
      const agent = resolveGateAgent(agentOrSessionId)
      if (!agent) return false
      return controller.enabled(plugin, agent.session.id) === true
    } catch { return false }
  }
  // 观察者代际只跟该会话实际生效的相关 gate（goal-observer/communication/question-handoff）走：
  // 无关插件变化不推进代际；工作区变化被会话覆盖抵消、有效值不变时也不推进。管理监听器仍看到所有变化。
  const gateSignature = sessionId => {
    try {
      return OBSERVER_GATE_IDS
        .map(id => controller?.enabled(id, sessionId) === true ? '1' : '0')
        .join('')
    } catch {
      return null
    }
  }
  const syncSessionGateEpoch = sessionId => {
    const next = gateSignature(sessionId)
    if (next === null) return false
    const previous = gateSignatures.get(sessionId)
    gateSignatures.set(sessionId, next)
    if (previous === undefined || previous === next) return false
    sessionEpochs.set(sessionId, (sessionEpochs.get(sessionId) ?? 0) + 1)
    return true
  }
  // 公共 pluginEpoch 保持首轮行为（任意会话/工作区插件变更推进，探针据此检查）；
  // 观察者只使用 observerEpoch，它只在该会话相关 gate 有效值改变时推进。
  const pluginEpoch = agentOrSessionId => {
    if (!hostActive) return null
    if (!controller) return 0
    const agent = resolveGateAgent(agentOrSessionId)
    if (!agent) return null
    return `${workspaceEpoch}:${legacySessionEpochs.get(agent.session.id) ?? 0}`
  }
  const observerEpoch = agentOrSessionId => {
    if (!hostActive) return null
    if (!controller) return 0
    const agent = resolveGateAgent(agentOrSessionId)
    if (!agent) return null
    const sessionId = agent.session.id
    syncSessionGateEpoch(sessionId)
    return String(sessionEpochs.get(sessionId) ?? 0)
  }
  const onPluginChange = listener => {
    if (typeof listener !== 'function') throw new TypeError('workspace-host: onPluginChange 需要函数监听器。')
    if (!controller) return () => {}
    gateListeners.add(listener)
    return () => gateListeners.delete(listener)
  }
  const controllerChangeOff = controller ? controller.onChange(event => {
    if (!event || event.type === 'dispose') return
    // defaults 只影响未来新建工作区，不改变当前已存在 ws 的生效状态或代际。
    if (event.scope !== 'session' && event.scope !== 'workspace') return
    const affected = new Set()
    if (event.scope === 'workspace') {
      for (const id of gateSignatures.keys()) affected.add(id)
      try {
        for (const agent of Array.from(getAgents()?.roots?.() ?? [])) {
          if (baseAgentAllowed(agent)) affected.add(agent.session.id)
        }
      } catch { /* 读取活根失败时按已跟踪会话处理 */ }
    }
    if (typeof event.sessionId === 'string' && event.sessionId !== '' &&
        event.sessionId !== '__workspace__' && event.sessionId !== '__defaults__') {
      affected.add(event.sessionId)
    }
    // 兼容公共 pluginEpoch：任意会话/工作区变更都推进。
    if (event.scope === 'session') {
      legacySessionEpochs.set(event.sessionId, (legacySessionEpochs.get(event.sessionId) ?? 0) + 1)
    } else {
      workspaceEpoch += 1
    }
    // 包括 event.type === 'drop'：drop 移除会话覆盖后按新的有效值比较，必要时推进代际。
    for (const sessionId of affected) syncSessionGateEpoch(sessionId)
    for (const listener of [...gateListeners]) {
      try { listener(event) } catch { /* 监听器异常不影响已完成的开关与代际更新 */ }
    }
  }) : null
  const cleanupKaggle = async () => {
    active = false
    const failures = []
    for (const provider of instructionProviders) {
      try { provider.setEnabled(false) } catch (error) { failures.push(error) }
    }
    instructionProviders.clear()
    while (toolViewStops.length > 0) {
      const stop = toolViewStops.pop()
      try { if (typeof stop === 'function') stop() } catch (error) { failures.push(error) }
    }
    for (const { off } of toolViews.values()) {
      try { if (typeof off === 'function') off() } catch (error) { failures.push(error) }
    }
    toolViews.clear()
    if (failures.length > 0) throw failures.length === 1 ? failures[0] : new AggregateError(failures, `workspace-host: 上下文回收未完成（${failures.length} 项失败）。`)
  }
  const sameWorkspaceRoot = async value => {
    if (typeof value !== 'string' || !path.isAbsolute(value)) return false
    if (fold(value) === fold(projectRoot)) return true
    try { return fold(await fs.realpath(value)) === fold(projectRoot) } catch { return false }
  }
  const cwdInWorkspace = async value => {
    if (typeof value !== 'string' || !path.isAbsolute(value)) return false
    try { return contains(projectRoot, await fs.realpath(value)) } catch { return contains(projectRoot, value) }
  }
  // 当前 SDK 不会自动调用本入口；宿主必须显式传入第 4 个参数（活根 agent 或会话 id）才按 kaggle-context 开关求值。
  async function loadInstructions(originalLoader, options, fileSystem, agentOrSessionId) {
    if (!active || !hostActive) throw new Error('workspace-host: 工作区封装已卸载，拒绝包装指令加载。')
    if (typeof originalLoader !== 'function') throw new TypeError('workspace-host: loadInstructions 需要原始加载函数。')
    if (options === null || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('workspace-host: loadInstructions 需要选项对象。')
    if (options.projectRoot !== undefined && !(await sameWorkspaceRoot(options.projectRoot))) {
      throw new Error('workspace-host: loadInstructions 的 projectRoot 必须是当前工作区的绝对根。')
    }
    if (options.cwd !== undefined && !(await cwdInWorkspace(options.cwd))) {
      throw new Error('workspace-host: loadInstructions 的 cwd 必须是当前工作区内的绝对路径。')
    }
    const provider = kaggleContextModule.createBudgetPrefixProvider(fileSystem ?? ctx.get('fs', false), {
      projectRoot,
      enabled: controller ? () => gate('kaggle-context', agentOrSessionId) : true,
    })
    instructionProviders.add(provider)
    const loaderOptions = options.projectRoot === projectRoot ? options : { ...options, projectRoot }
    return await originalLoader(loaderOptions, provider)
  }
  const findLiveRootBySession = sessionId => {
    try {
      const matches = Array.from(getAgents()?.roots?.() ?? []).filter(agent => agent?.session?.id === sessionId)
      return matches.length === 1 && baseAgentAllowed(matches[0]) ? matches[0] : null
    } catch { return null }
  }
  const servicePresent = name => {
    try { return scoped.get(name, false) !== undefined } catch { return false }
  }
  const runtimeObservation = sessionId => {
    const observerService = (() => { try { return scoped.get('goalObserver', false) } catch { return undefined } })()
    const selfService = (() => { try { return scoped.get('selfRepair', false) } catch { return undefined } })()
    const observedLoaded = {
      'work-round': servicePresent('workRound'),
      'goal-observer': observerService?.questionHandoffApi === '1',
      'question-handoff': typeof observerService?.notifyQuestion === 'function',
      'self-repair': selfService !== undefined && selfService?.mutationAvailable === false,
      'framework-repair': servicePresent('frameworkRepair'),
      'communication': communicationState?.projection?.status === 'ready' && communicationState?.bridge === bridgeStatus,
      'tool-catalog': typeof checkCatalog === 'function',
      'plan-author': components.includes('plan-author'),
      'status-review': components.includes('status-review'),
      'kaggle-context': kaggleContextModule !== null && typeof loadInstructions === 'function',
      'kaggle-tool-view': kaggleToolViewModule !== null && toolViews.size > 0,
    }
    const root = Array.from(getAgents().roots()).find(a=>a.session?.id===sessionId && workspaceRootAllowed(a))
    const receiver = companion ? ctx.get('goalObserver',false) : observerService
    const receiverPresent = !!receiver && (!companion || receiver===externalOwner)
    let names = null, observedTurns = 0
    try {
      const events = root?.session.snapshotEvents?.() ?? []
      for (const e of events) {
        if (e.type==='user/message' && e.data?.source?.kind==='goal-observer') observedTurns++
        if (e.type==='request/header' && Array.isArray(e.data?.header?.tools)) names = new Set(e.data.header.tools.map(t=>t.name))
      }
    } catch { names=null }
    const capabilities = {
      observer:{source:companion?'external':'workspace',servicePresent:receiverPresent,observedTurns,
        questionReceiver:receiverPresent && typeof receiver.notifyQuestion==='function',deliveryVerified:false},
      repair:{entry:repairName,servicePresent:observedLoaded['framework-repair'],runtimeMutation:false,
        limitation:'主会话可直接派独立子会话维护源码并测试；当前工作区没有宿主部署执行器，切换目录不授予部署权限。'},
      lastRequest:Object.fromEntries([repairName,'propose_experiment_plan','report_experiment_outcome','request_plan_audit','work_round','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','workspace_plugins'].map(n=>[n,names?.has(n)??null])),
      communication:{projection:communicationState?.projection?.status??'unknown',ready:observedLoaded.communication},
    }
    return {
      capabilities,
      active: hostActive,
      projectRoot,
      loadedComponents: [...components],
      ...(companion ? { externalObserver: { servicePresent: ctx.get('goalObserver', false) === externalOwner, ownership: 'unverified', questionBridgeInstalled: false } } : {}),
      loaded: observedLoaded,
      session: { id: sessionId, liveRootInWorkspace: findLiveRootBySession(sessionId) !== null,
        ...(shareRoots ? { researchOwner: Array.from(getAgents().roots()).some(a=>a.session?.id===sessionId && owner(a)) } : {}) },
      contextEntry: {
        available: typeof loadInstructions === 'function',
        moduleLoaded: kaggleContextModule !== null,
        sdkAutoConsumes: false,
        note: '当前 SDK 不能自动消费上下文入口；只有宿主显式调用 loadInstructions 并传入当前活根会话/会话 id 时才按 kaggle-context 开关求值。',
      },
      toolView: { moduleLoaded: kaggleToolViewModule !== null, boundSessions: toolViews.size },
      managementTool: { available: controlsOn, mountedSessions: controlMounts.size },
      switches: { controller: controller !== null, locked: [...LOCKED_IDS] },
    }
  }
  const observedStatus = sessionId => {
    const sid = typeof sessionId === 'string' && sessionId !== '' ? sessionId : '__workspace__'
    if (!controller) {
      const componentsState = {}
      for (const id of pluginInstalled) {
        componentsState[id] = {
          id, installed: true, loaded: true, configured: true, effective: true, enabled: true,
          reason: 'controls-disabled', reasonText: '未启用插件管理控件：保持原版加载与行为。',
          locked: LOCKED_IDS.includes(id), switchable: false,
        }
      }
      const observed = runtimeObservation(sid)
      return {
        schema: 'plugin-switches-status/v1', sessionId: sid, controls: 'disabled',
        reason: 'plugin-controls-not-enabled', supported: false, switchable: [],
        locked: [...LOCKED_IDS], components: componentsState, plugins: componentsState,
        effective: Object.fromEntries(Object.entries(componentsState).map(([id, state]) => [id, state.effective])),
        configured: Object.fromEntries(Object.entries(componentsState).map(([id, state]) => [id, state.configured])),
        defaultsPath: null, defaultsFrozen: {}, defaultsTemplate: null, workspaceOverrides: {},
        contextEntry: observed.contextEntry,
        observed,
      }
    }
    const status = controller.status(sid)
    status.controls = 'enabled'
    status.observed = runtimeObservation(sid)
    status.contextEntry = status.observed.contextEntry
    return status
  }
  const pluginsApi = Object.freeze({
    isEnabled(plugin, sessionId) {
      if (!hostActive) return false
      if (typeof plugin !== 'string') return false
      if (!controller) return pluginInstalled.includes(plugin)
      // 与唯一 gate 一致：会话 id 与 agent 对象都必须通过活根会话/工作区校验，不能退回裸控制器读数。
      return gate(plugin, sessionId)
    },
    async set(options) {
      if (!hostActive) throw switchError('E_SWITCH_DISPOSED', 'workspace-host: 工作区封装已卸载，旧引用失效。')
      if (!controller) throw switchError('E_SWITCH_UNAVAILABLE', '插件管理控件未启用（pluginControls 未为 true）。')
      if (options === null || typeof options !== 'object' || Array.isArray(options)) throw switchError('E_SWITCH_INVALID', 'plugins.set 需要对象。')
      const keys = Object.keys(options)
      if (keys.some(key => !['scope', 'sessionId', 'plugin', 'enabled'].includes(key))) throw switchError('E_SWITCH_INVALID', 'plugins.set 含不支持字段。')
      const { scope, plugin, enabled } = options
      if (!['session', 'workspace', 'defaults'].includes(scope)) throw switchError('E_SWITCH_INVALID', `不支持的 scope：${String(scope)}`)
      if (typeof plugin !== 'string' || plugin === '') throw switchError('E_SWITCH_INVALID', 'plugins.set 需要 plugin id。')
      if (typeof enabled !== 'boolean') throw switchError('E_SWITCH_INVALID', 'plugins.set 需要布尔 enabled。')
      let sessionId = options.sessionId
      if (options.sessionId !== undefined && (typeof options.sessionId !== 'string' || options.sessionId === '')) {
        throw switchError('E_SWITCH_INVALID_SESSION', 'sessionId 必须是非空字符串。')
      }
      if (scope === 'session') {
        if (sessionId === undefined) throw switchError('E_SWITCH_INVALID_SESSION', 'session 作用域需要 sessionId。')
      } else if (sessionId === undefined) {
        sessionId = scope === 'workspace' ? '__workspace__' : '__defaults__'
      }
      await controller.change(sessionId, { scope, action: enabled ? 'enable' : 'disable', plugin })
      return observedStatus(sessionId)
    },
    state(sessionId) {
      if (!hostActive) throw switchError('E_SWITCH_DISPOSED', 'workspace-host: 工作区封装已卸载，旧引用失效。')
      return observedStatus(sessionId)
    },
    onChange(listener) {
      if (!hostActive) throw switchError('E_SWITCH_DISPOSED', 'workspace-host: 工作区封装已卸载，旧引用失效。')
      if (typeof listener !== 'function') throw switchError('E_SWITCH_INVALID', 'plugins.onChange 需要函数监听器。')
      if (!controller) return () => {}
      return controller.onChange(listener)
    },
  })
  let checkCatalog
  let observerScope
  let communicationState
  const children = []
  const slot = serviceName(projectRoot)
  const current = () => {
    if (!hostActive) throw disposedError()
    const service = scoped.get('workRound')
    if (service === undefined) throw new Error('workspace-host: 工作轮子插件尚未提供服务。')
    return service
  }
  // Cordis 的唯一服务名同时阻止同一 canonical 工作区被不同版本的封装重复加载。
  // 当前只支持旧项目加一个附加工作区；不隐式放开更多项目之间的范围关系。
  const workspaceHostProvide = ctx.provide('workspaceHost', Object.freeze({ projectRoot, serviceName: slot }))
  let controls = null
  const controlStops = []
  const authorizeControlAgent = agent => {
    if (!hostActive) return false
    const target = typeof settings?.rootSessionIds !== 'undefined' && Array.isArray(settings.rootSessionIds)
      ? candidate => settings.rootSessionIds.includes(candidate?.session?.id)
      : undefined
    return isLiveWorkspaceRoot(agent, { agents: ctx.agents, projectRoot, isTarget: target })
  }
  const hostProvide = ctx.provide(slot, Object.freeze({
    projectRoot, frameworkRoot, components: [...components],
    plugins: pluginsApi,
    pluginControls: controlsOn,
    isPluginEnabled: gate,
    pluginEpoch,
    observerEpoch,
    onPluginChange,
    async ready() {
      if (!hostActive) throw disposedError()
      try {
        await Promise.all(children.map(child => child.await()))
        if (!hostActive) throw disposedError()
        if (communication && (communicationState?.projection?.status !== 'ready' || communicationState.bridge !== bridgeStatus)) throw new Error('workspace-host: communication not ready')
        if (companion && ctx.get('goalObserver', false) !== externalOwner) throw new Error('workspace-host: external observer service changed')
        if (observer && scoped.get('goalObserver',false)?.questionHandoffApi !== '1') throw new Error('workspace-host: observer not ready')
        if (selfRepair && scoped.get('selfRepair',false)?.mutationAvailable !== false) throw new Error('workspace-host: read-only self-repair not ready')
        if (catalog) await checkCatalog()
        if (!hostActive) throw disposedError()
        checkObserverOwner()
        if (!hostActive) throw disposedError()
      } catch (error) {
        // 初次挂载失败：回收本次部分加载的子插件与开关；首次成功后临时观察者冲突仍保持可恢复。
        if (!initialReady) {
          try { await recycleHost() } catch (cleanupError) {
            throw new AggregateError([error, cleanupError], `workspace-host: 初始化失败且回收失败：${cleanupError?.message ?? cleanupError}`)
          }
        }
        throw error
      }
      initialReady = true
      return { components: [...components], projectRoot }
    },
    async releaseObservation(sessionId) {
      // 独立调用，不走研究轮。只证明当前进程的入口函数，不把磁盘文件冒充内存模块。
      const before = await this.companionObservation(sessionId)
      const epoch = pluginEpoch(sessionId)
      const entries = {
        'workspace-host':[apply, './index.mjs'],
        'plan-author':[planAuthor.apply, '../plan-author/index.mjs'],
        'status-review':[statusReview.apply, '../status-review/index.mjs'],
        'framework-repair':[repair.apply, '../framework-repair/index.mjs'],
        'work-round':[workRound.apply, '../../../../adapters/dsh-source/dsh-work-round/index.mjs'],
        'communication':[communication.apply, '../../../../adapters/dsh-source/dsh-communication/index.js'],
        ...(catalog ? { 'tool-catalog':[catalog.apply, '../../../../adapters/dsh-source/dsh-tool-catalog/index.js'] } : {}),
      }
      const fingerprints = {}
      for (const [id,[fn,relative]] of Object.entries(entries)) {
        const url = new URL(relative,import.meta.url)
        const source = Function.prototype.toString.call(fn)
        if (!source || /\{\s*\[native code\]\s*\}$/.test(source)) throw new Error('release: no function source')
        const info = await fs.lstat(url)
        if (!info.isFile() || info.nlink!==1 || info.size>8*1024*1024) throw new Error('release: invalid entry')
        const bytes = await fs.readFile(url)
        fingerprints[id] = {memory_apply_sha256:digest(source),disk_entry_sha256:digest(bytes),
          disk_contains_apply:bytes.includes(Buffer.from(source)),
          enabled:id==='workspace-host'?true:gate(id,sessionId)}
      }
      const after = await this.companionObservation(sessionId)
      if (epoch!==pluginEpoch(sessionId) || JSON.stringify(before)!==JSON.stringify(after)) throw new Error('release: scope changed')
      return {...after,schema:'workspace-host-release-observation/v1',fingerprints,plugin_epoch:epoch,
        dependencies:observeDependencies(),coverage:observeCoverage(),observed_at_ms:Date.now(),full_module_version_verified:false}
    },
    async companionObservation(sessionId) {
      // 不调用 ready()、不查专题、不写盘；仅观察已就绪的六件实例。
      const expected = [...components].sort()
      const names = ['propose_experiment_plan','report_experiment_outcome','request_plan_audit','submit_topic_report','work_round',
        'workspace_framework_repair','workspace_plugins',
        ...(catalog ? ['tool_catalog_gap','tool_catalog_scaffold'] : [])].sort()
      const inspect = () => {
        if (!hostActive) throw disposedError()
        if (!companion || !initialReady || ctx.get(slot,false)!==this || sessionId!==mountTarget)
          throw new Error('companion: not ready or wrong session')
        if (!mountPatch || mountProfile!==ctx.get('profileContext',false) || digest(JSON.stringify(config))!==mountConfig)
          throw new Error('companion: configuration changed or unavailable')
        const agent = findLiveRootBySession(sessionId)
        if (!agent || ctx.agents.get(agent.id)!==agent || !controlMounts.has(agent))
          throw new Error('companion: no unique workspace root')
        const view = runtimeObservation(sessionId)
        if (!view.externalObserver?.servicePresent || view.loaded['goal-observer'] || view.externalObserver.questionBridgeInstalled)
          throw new Error('companion: external observer changed')
        if (JSON.stringify(view.loadedComponents.sort())!==JSON.stringify(expected) ||
            expected.some(id=>!view.loaded[id]) || !this.sessionView(sessionId)?.mounted)
          throw new Error('companion: incomplete components')
        const schemas = ctx.tools.schemas(agent).filter(t=>names.includes(t.name)).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
        if (schemas.length!==names.length || schemas.some((t,i)=>t.name!==names[i] || t.parameters?.type!=='object' ||
            !Object.keys(t.parameters.properties??{}).length)) throw new Error('companion: missing, duplicate or invalid tools')
        return {agent, hash:digest(JSON.stringify(schemas))}
      }
      const before = inspect()
      if ((await patchDigest()).profile!==mountPatch.profile) throw new Error('companion: profile changed')
      const after = inspect()
      if (before.agent!==after.agent || before.hash!==after.hash) throw new Error('companion: scope changed')
      return {schema:'workspace-host-companion-observation/v1',read_only:true,authorized:false,paired:false,
        model_behavior_verified:false,observed_session_id:after.agent.session.id,target_session:mountTarget,
        project_root:projectRoot,framework_root:frameworkRoot,host_pid:process.pid,components:expected,
        external_observer:{same_service:true,ownership:'unverified',local_question_bridge:false},
        candidate_sha256:mountPatch.fragment,profile_sha256:mountPatch.profile,config_sha256:mountConfig,tool_names:names,schema_sha256:after.hash}
    },
    async installationObservation(sessionId) {
      // No topic lookup or mutation. A load observation is not an approval or a model test.
      if (!hostActive) throw disposedError()
      const api = ctx.get(slot)
      if (api !== this || !settings?.rootSessionIds.includes(sessionId)) throw new Error('installation: session outside configured scope')
      const profile = ctx.get('profileContext',false)
      const {acceptParent} = repairScope(scoped,projectRoot)
      const find = () => {
        const matches = [...ctx.agents.roots()].filter(a=>a.session?.id === sessionId)
        if (matches.length !== 1 || !acceptParent(matches[0]) || ctx.agents.get(matches[0].id)!==matches[0]) throw new Error('installation: no unique workspace root')
        return matches[0]
      }
      const agent = find()
      const ready = await api.ready()
      if (ready.components.length !== COMPONENTS.length + OPTIONAL.length || !api.sessionView(sessionId)?.mounted) throw new Error('installation: incomplete workspace')
      const patch = await fs.realpath(profile.patchPath)
      if (patch !== path.resolve(profile.dir,'cordis.patch.yml')) throw new Error('installation: profile mismatch')
      const candidate_sha256 = createHash('sha256').update(await fs.readFile(patch)).digest('hex')
      if (find() !== agent || ctx.get(slot)!==api || ctx.get('profileContext',false)!==profile) throw new Error('installation: scope changed')
      const names = ['framework_repair','propose_experiment_plan','report_experiment_outcome','request_plan_audit','self_repair','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','work_round']
      const schemas = ctx.tools.schemas(agent).filter(t=>names.includes(t.name)).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
      if (schemas.length!==names.length || schemas.some((t,i)=>t.name!==names[i] || t.parameters?.type!=='object' || !Object.keys(t.parameters.properties??{}).length)) throw new Error('installation: missing or invalid workspace tools')
      return {observed_session_id:agent.session.id,host_pid:process.pid,components:ready.components,tool_names:schemas.map(t=>t.name),
        schema_sha256:createHash('sha256').update(JSON.stringify(schemas)).digest('hex'),candidate_sha256,
        project_root:projectRoot,framework_root:frameworkRoot,profile_dir:path.dirname(patch),model_behavior_verified:false}
    },
    observerEligible: id => hostActive && observerScope?.(Array.from(scoped.agents.roots()).find(agent=>agent.session?.id===id)) === true,
    policy: () => current().policy(),
    probe: sessionId => current().probe(sessionId),
    sessionView: sessionId => current().sessionView(sessionId),
    boundTopics: sessionId => {
      if (!hostActive) throw disposedError()
      return boundTopics(projectRoot, sessionId)
    },
    binding: Object.freeze({ databasePath, pythonExecutable, source: new URL('../../tools/topic-binding.mjs', import.meta.url).href }),
    ...(kaggleContextModule ? { loadInstructions } : {}),
  }))
  if (kaggleContextModule || kaggleToolViewModule) ctx.effect(() => cleanupKaggle)
  if (controlsOn) {
    controls = createControls({
      controller,
      statusFor: observedStatus, maintenance: agent => repair ? scoped.get('frameworkRepair',false)?.maintenance?.(agent) : null,
      authorize: authorizeControlAgent,
      getApproval: () => {
        try { return scoped.get('approval', false) ?? ctx.get('approval', false) } catch { return undefined }
      },
      live: () => hostActive,
    })
    const diagnostics = createControls({controller, statusFor: observedStatus, maintenance: agent => repair ? scoped.get('frameworkRepair',false)?.maintenance?.(agent) : null,
      authorize: a => companion && workspaceRootAllowed(a) && a.session.id !== mountTarget,
      live: () => hostActive, getApproval: () => undefined}).tool
    const readonly = {...diagnostics, description:'仅查询本工作区插件状态。不授权执行。',
      parameters:{type:'object',properties:{action:{type:'string',enum:['status']}},required:['action'],additionalProperties:false},
      execute(args,exec) {return diagnostics.execute({action:args?.action === 'status' && Object.keys(args).length===1 ? 'status' : 'denied'},exec)}}
    const mountControl = ({ agent } = {}) => {
      if (!hostActive || controlMounts.has(agent)) return
      const tool = authorizeControlAgent(agent) ? controls.tool : companion && workspaceRootAllowed(agent) && agent.session.id !== mountTarget ? readonly : null
      if (!tool) return
      const fiber = agent.ctx.inject(['tools'], scope => scope.tools.register(tool))
      controlMounts.set(agent, fiber)
    }
    const stop = ctx.on('agent/created', ({ agent } = {}) => mountControl({ agent }))
    controlStops.push(stop)
    const existing = typeof ctx.agents?.roots === 'function' ? Array.from(ctx.agents.roots()) : Array.from(ctx.agents?.list?.() ?? [])
    for (const agent of existing) mountControl({ agent })
  }
  const disposeControls = async () => {
    hostActive = false
    const failures = []
    while (controlStops.length > 0) {
      const stop = controlStops.pop()
      try { if (typeof stop === 'function') stop() } catch (error) { failures.push(error) }
    }
    for (const fiber of controlMounts.values()) {
      try {
        if (typeof fiber?.dispose === 'function') await fiber.dispose()
        else if (typeof fiber === 'function') await fiber()
      } catch (error) { failures.push(error) }
    }
    controlMounts.clear()
    try { controllerChangeOff?.() } catch (error) { failures.push(error) }
    try { controller?.dispose() } catch (error) { failures.push(error) }
    sessionEpochs.clear()
    legacySessionEpochs.clear()
    gateSignatures.clear()
    gateListeners.clear()
    if (failures.length > 0) throw failures.length === 1 ? failures[0] : new AggregateError(failures, `workspace-host: 控件回收未完成（${failures.length} 项失败）。`)
  }
  const recycleHost = () => {
    if (recyclePromise) return recyclePromise
    hostActive = false
    active = false
    observerScope = undefined
    checkCatalog = undefined
    communicationState = undefined
    recyclePromise = (async () => {
      const failures = []
      const attempt = async fn => {
        try { await fn() } catch (error) { failures.push(error) }
      }
      await attempt(() => observerRequestStop?.())
      observerRequestStop = null
      await attempt(() => installationStop?.())
      installationStop = null
      await attempt(disposeControls)
      await attempt(cleanupKaggle)
      const settled = await Promise.allSettled(children.map(child => Promise.resolve().then(() => child.dispose())))
      for (const result of settled) if (result.status === 'rejected') failures.push(result.reason)
      children.length = 0
      await attempt(() => hostProvide?.())
      await attempt(() => workspaceHostProvide?.())
      controls = null
      if (failures.length > 0) throw failures.length === 1 ? failures[0] : new AggregateError(failures, `workspace-host: 回收未完成（${failures.length} 项失败）。`)
    })()
    return recyclePromise
  }
  // turnReminder 只影响 tool-catalog 的轮末回执通知（默认开）；不改守卫判定与台账。
  const common = { enabled: true, turnReminder: config.turnReminder !== false, projectRoot, profileDir }
  try {
    if (observer) {
      const {canonicalTopicOf} = await import('../goal-observer/observer-continuation.mjs')
      const {boundWorkspaceTopics} = await import('../../../../adapters/dsh-source/dsh-status-review/binding.mjs')
      const {acceptParent} = repairScope(scoped,projectRoot,gate,'goal-observer')
      const scope = agent => {
        try {
          checkObserverOwner(agent)
          const id = agent.session.id
          if (!settings.rootSessionIds.includes(id) || !acceptParent(agent) || scoped.agents.get(agent.id)!==agent) return false
          if (!gate('goal-observer', agent) || !gate('communication', agent)) return false
          const selected = agent.session.requestHeader?.()?.config
          if (selected?.provider !== settings.provider || selected?.model !== settings.model) return false
          const topic = canonicalTopicOf(scoped.goals.get(agent)?.objective)
          return !!topic && boundWorkspaceTopics(projectRoot,id).filter(row=>row.id===topic).length===1
        } catch { return false }
      }
      // 现有 workspaceScope 函数上附加动态门、代际与即时变化通知；goal-observer 仅在显式注入时使用。
      scope.isPluginEnabled = gate
      // 观察者使用只看相关 gate 有效值的代际，避免无关插件开关中断在途观察。
      scope.pluginEpoch = observerEpoch
      scope.onPluginChange = onPluginChange
      // requestHeader 只描述上一轮；在 agent/request 返回路径检查本轮选择，不能靠历史记录放行。
      observerRequestStop = scoped.on('agent/request', async ({agent}, next) => {
        const id = agent?.session?.id
        if (!settings.rootSessionIds.includes(id) || !acceptParent(agent)) return next()
        const route = await next()
        if (agent.session.id !== id || !acceptParent(agent) || scoped.agents.get(agent.id) !== agent ||
            route?.provider !== settings.provider || route?.model !== settings.model) {
          throw new Error('workspace-host: observer session route mismatch')
        }
        return route
      }, {prepend:true})
      observerScope = scope
      children.push(scoped.plugin({...observer,apply(childCtx, options) { observer.apply(childCtx,options,scope) }}, {...settings,...common}))
    }
    if (selfRepair) children.push(scoped.plugin({name:'workspace-self-repair',inject:['agents','tools','goalObserver'],
      apply(childCtx) {
        const selfScope = repairScope(childCtx, projectRoot, gate, 'self-repair')
        selfScope.isPluginEnabled = gate
        selfRepair.applyWorkspaceReadOnly(childCtx, {repoRoot:frameworkRoot,
          stateDir:path.join(projectRoot,'.autoresearch','self-repair'), inspectEntry:observer.inspectObserverEntry, identityPath:settings.identityPath}, selfScope)
      },
    }))
    if (catalog) children.push(scoped.plugin({ ...catalog,
      apply(childCtx, options) { checkCatalog = catalog.apply(childCtx, options, {catalog:registry,...(shareRoots ? {acceptsRoot:workspaceRootAllowed,canScaffold:owner} : inMount)}) },
    }, common))
    if (communication) children.push(scoped.plugin({ ...communication,
      apply(childCtx, options) { communicationState = communication.apply(childCtx, options, { isPluginEnabled: gate }) },
    }, { ...common, databasePath, externalQuestionBridge: companion }))
    if (repair) children.push(scoped.plugin({ ...repair,
      apply(childCtx, options) {
        const scope = {...repairScope(childCtx, projectRoot, gate, 'framework-repair'), parentRoute,
          inspectHost: async agent => {
            if (selfRepair) return scoped.get('selfRepair',false)?.inspect(agent)
            const observer = companion && ctx.get('goalObserver',false)
            return {ok:!!observer && observer===externalOwner, external:companion,
              questionReceiver:!!observer && observer===externalOwner && typeof observer.notifyQuestion==='function',
              restartNotifier:!!observer && observer===externalOwner && typeof observer.notifyText==='function',
              deliveryVerified:false, mutationAvailable:false}
          },
          notifyHost: async (agent, text) => {
            if (!externalOwner || typeof externalOwner.notifyText !== 'function') {
              return { ok: false, messageId: '', reason: '外置观察者未提供 notifyText（需加载支持重启通知的新版观察者）' }
            }
            try { return await externalOwner.notifyText(agent, text) }
            catch (error) { return { ok: false, messageId: '', reason: String(error?.message ?? error) } }
          }}
        if (!companion) return repair.apply(childCtx, options, scope)
        // 旧版全局工具会拒绝 ws；不覆盖、不重定向它，另给本工作区一个明确入口。
        return repair.apply(childCtx, options, {...scope, registerTool: tool => scope.registerTool({
          ...tool, name: 'workspace_framework_repair', description: '当前独立工作区专用；旧全局 framework_repair 不适用于此工作区。' + tool.description,
        })})
      },
    }, { ...routed.frameworkRepair, ...common, frameworkRoot, stateDir: path.join(projectRoot, '.autoresearch', 'framework-repair') }))
    if (components.includes('plan-author')) children.push(scoped.plugin({
      ...planAuthor,
      apply(childCtx, options) { return planAuthor.apply(childCtx, { ...options, resolveAuthorBinding, feedbackLedger:ledger, checkAuthorPending:ledger.checkAuthorPending }, { acceptsRoot:workspaceRootAllowed, isPluginEnabled: gate, parentRoute,
        ...((companion || (settings && components.length === COMPONENTS.length + OPTIONAL.length)) ? {
          acceptsAuditRoot: agent => (shareRoots || settings.rootSessionIds.includes(agent.session.id)) && researchScope(agent),
          auditBinding(agent, topic) {
          if ((!shareRoots && !settings.rootSessionIds.includes(agent.session.id)) || !researchScope(agent)) return null
          const rows = boundTopics(projectRoot, agent.session.id).filter(row => row.id === topic)
          return rows.length === 1 ? rows[0].generation : null
        }} : {}),
      }) },
    }, { ...routed.planAuthor, ...common }))
    if (components.includes('status-review')) children.push(scoped.plugin({
      ...statusReview,
      apply(childCtx, options) { return statusReview.apply(childCtx, options, { ...(shareRoots ? {acceptsRoot:workspaceRootAllowed} : inMount), isPluginEnabled: gate, parentRoute }) },
    }, {
      ...routed.statusReview, ...common, databasePath, pythonExecutable,
    }))
    if (components.includes('work-round')) {
      const portableWorkRound = {
        ...workRound,
        apply: (childCtx, options) => workRound.apply(childCtx, { ...options, resolveAuthorBinding, onResearchFinished:ledger.onResearchFinished }, { ...(shareRoots ? {acceptsRoot:workspaceRootAllowed, canRun:owner} : inMount), boundTopics }),
      }
      children.push(scoped.plugin(portableWorkRound, {
        ...config.workRound, ...common, frameworkRoot, pythonExe: pythonExecutable,
      }))
    }
    if (kaggleToolViewModule) {
      const configuredSessions = settings?.rootSessionIds ??
        (Array.isArray(config.goalObserver?.rootSessionIds) &&
          config.goalObserver.rootSessionIds.every(id => typeof id === 'string' && /^session-[a-zA-Z0-9_-]+$/.test(id))
          ? config.goalObserver.rootSessionIds : null)
      const sessionScope = configuredSessions === null ? null : new Set(configuredSessions)
      const toolViewParent = agent => {
        const header = agent?.session?.header
        return typeof header?.cwd === 'string' && path.isAbsolute(header.cwd) &&
          contains(projectRoot, header.cwd) && header.origin !== 'subagent' && !header.parentSession &&
          (header.delegationDepth ?? 0) === 0
      }
      const mount = agent => {
        if (!active || toolViews.has(agent) || !toolViewParent(agent)) return
        const session = agent.session
        if (typeof session.id !== 'string' || session.id === '' || typeof session.header.cwd !== 'string') return
        if (fold(session.header.cwd) !== fold(projectRoot)) return
        if (sessionScope !== null && !sessionScope.has(session.id)) return
        const projection = kaggleToolViewModule.createProjection(scoped)
        const off = projection.bind({ projectRoot, target: agent, eligible: candidate => gate('kaggle-tool-view', candidate) })
        toolViews.set(agent, { projection, off })
      }
      const stop = scoped.on('agent/created', ({agent} = {}) => mount(agent))
      toolViewStops.push(stop)
      for (const agent of Array.from(scoped.agents.roots())) mount(agent)
    }
    if (config.installationNonce!==undefined) {
      const nonce = config.installationNonce
      if (typeof nonce!=='string' || !/^[0-9a-f]{32}$/.test(nonce) || settings?.rootSessionIds.length!==1 || components.length!==8) throw new Error('installation: invalid scope')
      const id = settings.rootSessionIds[0]
      let live=true, started=false
      const observe = agent => {
        if (!live || started || agent?.session?.id!==id) return
        started=true
        setImmediate(()=>{
          if (!live) return
          const api=ctx.get(slot,false)
          if (!api) return
          installationReceipt(ctx,api,nonce,id,()=>live && ctx.get(slot,false)===api && ctx.agents.get(agent.id)===agent)
            .catch(error=>console.error('workspace-host: installation observation failed',error.message))
        })
      }
      const off=ctx.on('agent/created',({agent})=>observe(agent))
      installationStop=off
      ctx.effect(()=>()=>{live=false;off()})
      for (const agent of ctx.agents.roots()) observe(agent)
    }
  } catch (error) {
    try { await recycleHost() } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], `workspace-host: 初始化失败且回收失败：${cleanupError?.message ?? cleanupError}`)
    }
    throw error
  }
  ctx.effect(() => () => recycleHost())
}
