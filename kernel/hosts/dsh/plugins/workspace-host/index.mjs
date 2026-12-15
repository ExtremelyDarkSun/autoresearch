// GENERATED-BY: session-<UUID>（DSH agent，2026-12-13 15:13 +08:00）。
// LAST-EDIT: 2026-12-15 20:25 +08:00；增加 kaggleContext/kaggleToolView 两个默认关闭的独立开关与卸载撤销。
// PURPOSE: 在独立工作区加载现有研究插件，保留父作用域的工作轮服务；可选接入指令减负入口与工具展示投影。
// ORIGIN: kernel/adapters/dsh-source/dsh-work-round/index.mjs 与现有 plan-author/status-review 插件；可选模块 kaggle-context/kaggle-tool-view。
// CUMULATIVE-DELTA: 显式根与便携绑定接线；按项目认领诊断服务；仅隔离 workRound；生命周期随封装释放；新增两个独立布尔开关（默认关），不加入组件列表，关闭时保持旧路径与旧配置等价。
import fs from 'node:fs/promises'
import { realpathSync, lstatSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import * as workRound from '../../../../adapters/dsh-source/dsh-work-round/index.mjs'
import * as planAuthor from '../plan-author/index.mjs'
import * as statusReview from '../status-review/index.mjs'
import { createSyncTopicBindingReader } from '../../tools/topic-binding.mjs'

export const name = 'workspace-host'
export const inject = ['agents', 'subagents', 'tools']
const COMPONENTS = Object.freeze(['plan-author', 'status-review', 'work-round'])
const OPTIONAL = ['framework-repair', 'communication', 'tool-catalog', 'goal-observer', 'self-repair']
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

function repairScope(ctx, root) {
  function acceptParent(agent) {
    const h = agent?.session?.header
    return typeof h?.cwd === 'string' && path.isAbsolute(h.cwd) && contains(root, h.cwd) &&
      h.origin !== 'subagent' && !h.parentSession && (h.delegationDepth ?? 0) === 0 &&
      Array.from(ctx.agents.roots()).includes(agent)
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
  for (const key of ['kaggleContext', 'kaggleToolView']) {
    if (config[key] !== undefined && typeof config[key] !== 'boolean') {
      throw new Error(`workspace-host: ${key} 必须是布尔值。`)
    }
  }
  if (components.includes('self-repair')) {
    // 自修复不能把另一份副本当作当前宿主。目录一致不是内存版本或恢复证明。
    const loadedRoot = await fs.realpath(new URL('../../../../../', import.meta.url))
    if (path.relative(loadedRoot, frameworkRoot) !== '') throw new Error('workspace-host: frameworkRoot mismatch for self-repair')
  }
  if (Object.keys(config.frameworkRepair ?? {}).some(k => !['agentOptions', 'timeoutMs'].includes(k))) throw new Error('workspace-host: frameworkRepair 仅支持模型与超时配置。')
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
  const settings = observer ? observerOptions(config, projectRoot) : null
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
  const kaggleContextModule = config.kaggleContext === true ? await import('../kaggle-context/index.mjs') : null
  const kaggleToolViewModule = config.kaggleToolView === true ? await import('../kaggle-tool-view/index.mjs') : null
  let active = true
  const instructionProviders = new Set()
  const toolViews = new Map()
  const toolViewStops = []
  const cleanupKaggle = async () => {
    active = false
    for (const provider of instructionProviders) provider.setEnabled(false)
    instructionProviders.clear()
    while (toolViewStops.length > 0) {
      const stop = toolViewStops.pop()
      try { if (typeof stop === 'function') stop() } catch { /* 已经撤销 */ }
    }
    for (const { off } of toolViews.values()) {
      try { if (typeof off === 'function') off() } catch { /* 已经撤销 */ }
    }
    toolViews.clear()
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
  async function loadInstructions(originalLoader, options, fileSystem) {
    if (!active) throw new Error('workspace-host: 工作区封装已卸载，拒绝包装指令加载。')
    if (typeof originalLoader !== 'function') throw new TypeError('workspace-host: loadInstructions 需要原始加载函数。')
    if (options === null || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('workspace-host: loadInstructions 需要选项对象。')
    if (options.projectRoot !== undefined && !(await sameWorkspaceRoot(options.projectRoot))) {
      throw new Error('workspace-host: loadInstructions 的 projectRoot 必须是当前工作区的绝对根。')
    }
    if (options.cwd !== undefined && !(await cwdInWorkspace(options.cwd))) {
      throw new Error('workspace-host: loadInstructions 的 cwd 必须是当前工作区内的绝对路径。')
    }
    const provider = kaggleContextModule.createBudgetPrefixProvider(fileSystem ?? ctx.get('fs', false), { projectRoot, enabled: true })
    instructionProviders.add(provider)
    const loaderOptions = options.projectRoot === projectRoot ? options : { ...options, projectRoot }
    return await originalLoader(loaderOptions, provider)
  }
  let checkCatalog
  let observerScope
  let communicationState
  const children = []
  const slot = serviceName(projectRoot)
  const current = () => {
    const service = scoped.get('workRound')
    if (service === undefined) throw new Error('workspace-host: 工作轮子插件尚未提供服务。')
    return service
  }
  // Cordis 的唯一服务名同时阻止同一 canonical 工作区被不同版本的封装重复加载。
  // 当前只支持旧项目加一个附加工作区；不隐式放开更多项目之间的范围关系。
  ctx.provide('workspaceHost', Object.freeze({ projectRoot, serviceName: slot }))
  ctx.provide(slot, Object.freeze({
    projectRoot, frameworkRoot, components: [...components],
    async ready() {
      await Promise.all(children.map(child => child.await()))
      if (communication && (communicationState?.projection?.status !== 'ready' || communicationState.bridge !== 'registered')) throw new Error('workspace-host: communication not ready')
      if (observer && scoped.get('goalObserver',false)?.questionHandoffApi !== '1') throw new Error('workspace-host: observer not ready')
      if (selfRepair && scoped.get('selfRepair',false)?.mutationAvailable !== false) throw new Error('workspace-host: read-only self-repair not ready')
      if (catalog) await checkCatalog()
      checkObserverOwner()
      return { components: [...components], projectRoot }
    },
    async installationObservation(sessionId) {
      // No topic lookup or mutation. A load observation is not an approval or a model test.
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
      const names = ['framework_repair','propose_experiment_plan','self_repair','submit_topic_report','tool_catalog_gap','tool_catalog_scaffold','work_round']
      const schemas = ctx.tools.schemas(agent).filter(t=>names.includes(t.name)).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
      if (schemas.length!==names.length || schemas.some((t,i)=>t.name!==names[i] || t.parameters?.type!=='object' || !Object.keys(t.parameters.properties??{}).length)) throw new Error('installation: missing or invalid workspace tools')
      return {observed_session_id:agent.session.id,host_pid:process.pid,components:ready.components,tool_names:schemas.map(t=>t.name),
        schema_sha256:createHash('sha256').update(JSON.stringify(schemas)).digest('hex'),candidate_sha256,
        project_root:projectRoot,framework_root:frameworkRoot,profile_dir:path.dirname(patch),model_behavior_verified:false}
    },
    observerEligible: id => observerScope?.(Array.from(scoped.agents.roots()).find(agent=>agent.session?.id===id)) === true,
    policy: () => current().policy(),
    probe: sessionId => current().probe(sessionId),
    sessionView: sessionId => current().sessionView(sessionId),
    boundTopics: sessionId => boundTopics(projectRoot, sessionId),
    binding: Object.freeze({ databasePath, pythonExecutable, source: new URL('../../tools/topic-binding.mjs', import.meta.url).href }),
    ...(kaggleContextModule ? { loadInstructions } : {}),
  }))
  if (kaggleContextModule || kaggleToolViewModule) ctx.effect(() => cleanupKaggle)
  const common = { enabled: true, projectRoot, profileDir }
  try {
    if (observer) {
      const {canonicalTopicOf} = await import('../goal-observer/observer-continuation.mjs')
      const {boundWorkspaceTopics} = await import('../../../../adapters/dsh-source/dsh-status-review/binding.mjs')
      const {acceptParent} = repairScope(scoped,projectRoot)
      const scope = agent => {
        try {
          checkObserverOwner(agent)
          const id = agent.session.id
          if (!settings.rootSessionIds.includes(id) || !acceptParent(agent) || scoped.agents.get(agent.id)!==agent) return false
          const selected = agent.session.requestHeader?.()?.config
          if (selected?.provider !== settings.provider || selected?.model !== settings.model) return false
          const topic = canonicalTopicOf(scoped.goals.get(agent)?.objective)
          return !!topic && boundWorkspaceTopics(projectRoot,id).filter(row=>row.id===topic).length===1
        } catch { return false }
      }
      // requestHeader 只描述上一轮；在 agent/request 返回路径检查本轮选择，不能靠历史记录放行。
      scoped.on('agent/request', async ({agent}, next) => {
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
      apply(childCtx) { selfRepair.applyWorkspaceReadOnly(childCtx, {repoRoot:frameworkRoot,
        stateDir:path.join(projectRoot,'.autoresearch','self-repair'), inspectEntry:observer.inspectObserverEntry, identityPath:settings.identityPath},repairScope(childCtx,projectRoot)) },
    }))
    if (catalog) children.push(scoped.plugin({ ...catalog,
      apply(childCtx, options) { checkCatalog = catalog.apply(childCtx, options, {catalog:registry}) },
    }, common))
    if (communication) children.push(scoped.plugin({ ...communication,
      apply(childCtx, options) { communicationState = communication.apply(childCtx, options) },
    }, { ...common, databasePath }))
    if (repair) children.push(scoped.plugin({ ...repair,
      apply: (childCtx, options) => repair.apply(childCtx, options, repairScope(childCtx, projectRoot)),
    }, { ...routed.frameworkRepair, ...common, stateDir: path.join(projectRoot, '.autoresearch', 'framework-repair') }))
    if (components.includes('plan-author')) children.push(scoped.plugin(planAuthor, { ...routed.planAuthor, ...common }))
    if (components.includes('status-review')) children.push(scoped.plugin(statusReview, {
      ...routed.statusReview, ...common, databasePath, pythonExecutable,
    }))
    if (components.includes('work-round')) {
      const portableWorkRound = {
        ...workRound,
        apply: (childCtx, options) => workRound.apply(childCtx, options, { boundTopics }),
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
        const off = projection.bind({ projectRoot, target: agent })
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
      ctx.effect(()=>()=>{live=false;off()})
      for (const agent of ctx.agents.roots()) observe(agent)
    }
  } catch (error) {
    await cleanupKaggle()
    await Promise.allSettled(children.map(child => child.dispose()))
    throw error
  }
  ctx.effect(() => async () => { await Promise.allSettled(children.map(child => child.dispose())) })
}
