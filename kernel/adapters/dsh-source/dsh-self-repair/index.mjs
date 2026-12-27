// GENERATED-BY: session-<redacted> 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: DSH 子 agent（2026-12-15 +08:00）。applyWorkspaceReadOnly 的第三参数可显式注入 isPluginEnabled(id, agentOrSessionId)：
//   停用时工具 execute 与 selfRepair 服务读数均结构化拒绝（refusedBy='disabled'），恢复后同一实例继续可用；未注入保持原行为。
// PREVIOUS-LAST-EDIT: 同会话首版。
// PURPOSE: 自修链路的宿主入口：挂一个 Cordis 服务 `selfRepair`（可 import 的 JS API）+ 一个模型工具
//          `self_repair`（薄适配层：参数校验、有效权限闸、把结构化结果回给调用方）。
//          ⛔ 不注册任何「同名影子工具」、⛔ 不冒充被修插件的 handler、⛔ 不自动重试/自动 verify/扩费。
// ORIGIN: 权限判定照 `packages/boot/plugin-manager/src/tools.ts` L38–44 的公开 API
//        （`ctx.sandboxPolicy.resolve({session: exec.agent.session}).mode`；本会话 approval 已禁用，
//         所以不足 danger-full-access 时**结构化拒绝**，不调用 approveEscalation 弹新审批）；
//        工具注册口径 `ctx.tools.register(definition)` 返回 exact disposer。
// CUMULATIVE-DELTA: 首版。工具参数按动作判字段：空串按「未提供」处理，但与该动作无关的非空字段直接拒
//        （⛔ 不静默忽略调用方实值）；nonce 不接受空串。
//        追加：只读工作区入口支持可选动态门 isPluginEnabled（第三参数注入，不写进可序列化 config）；门关闭时
//        真实工具执行与服务 inspect/status 都拒绝，不触发观察者检查、不派修、不收费；门恢复后无需重载。
import path from 'node:path'
import { createHostBindings } from './host.mjs'
import { createSelfRepair, isInside, normPath } from './core.mjs'
import { getAdapter, adapterIds, registerAdapter, observerAdapter } from './adapters.mjs'

export const name = 'self-repair'

/** 必需服务：工具注册表、Loader（条目/生命周期）、HMR（串行化事务）。 */
export const inject = ['tools', 'loader', 'hmr']

/** 服务版本：独立于被修插件，控制器自身不参与被修目标。 */
export const VERSION = '0.1.0'

/** 每个动作允许出现哪些字段（其余非空字段一律拒，⛔ 不静默忽略）。 */
const ACTION_FIELDS = Object.freeze({
  inspect: Object.freeze(['targetId', 'adapterId', 'entryId']),
  prepare: Object.freeze(['targetId', 'adapterId', 'entryId', 'testIds', 'moduleSources']),
  apply: Object.freeze(['planId', 'nonce']),
  rollback: Object.freeze(['planId']),
  status: Object.freeze(['targetId']),
  repair: Object.freeze(['targetId', 'adapterId', 'entryId', 'testIds', 'moduleSources', 'nonce']),
})

/** 只读动作：不改 profile，任何权限模式都允许。 */
const READ_ONLY_ACTIONS = Object.freeze(new Set(['inspect', 'status']))

/**
 * 归一化请求：按动作判字段；`''` 视为未提供（只对可选字符串），`nonce` 不接受空串，
 * 其它与该动作无关的非空字段直接报错（不许调用方塞了实值却被静默忽略）。
 * @param {object} args - 模型/调用方参数。
 * @returns {object} 归一化后的请求。
 */
export function normalizeRequest(args) {
  if (args === null || typeof args !== 'object') throw new Error('self_repair 需要一个对象参数。')
  const action = args.action
  if (typeof action !== 'string' || !(action in ACTION_FIELDS)) {
    throw new Error(`未知 action：${String(action)}（只接受 ${Object.keys(ACTION_FIELDS).join(' / ')}）。`)
  }
  const allowed = ACTION_FIELDS[action]
  const request = { action }
  const ignored = []
  for (const [key, value] of Object.entries(args)) {
    if (key === 'action') continue
    // nonce 是「给了就必须能用」的字段：空串不算未提供，直接拒（⛔ 不把空 nonce 悄悄当自动生成）。
    if (key === 'nonce' && value === '') throw new Error('nonce 不接受空串（给了就必须能用）。')
    const empty = value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
    if (!allowed.includes(key)) {
      if (!empty) ignored.push(key)
      continue
    }
    if (empty) continue
    request[key] = value
  }
  if (ignored.length > 0) throw new Error(`动作 ${action} 不接受这些字段：${ignored.join('、')}（拒绝静默忽略实值）。`)
  if (action === 'apply' || action === 'repair') {
    if (request.nonce !== undefined && typeof request.nonce !== 'string') throw new Error('nonce 必须是字符串。')
  }
  if (request.testIds !== undefined && (!Array.isArray(request.testIds) || request.testIds.some(id => typeof id !== 'string'))) {
    throw new Error('testIds 必须是字符串数组。')
  }
  if (request.moduleSources !== undefined) {
    if (typeof request.moduleSources !== 'object' || Array.isArray(request.moduleSources)) throw new Error('moduleSources 必须是「模块名 → 仓库内相对路径」的对象。')
    for (const [key, value] of Object.entries(request.moduleSources)) {
      if (typeof value !== 'string' || value === '') throw new Error(`moduleSources.${key} 必须是非空字符串。`)
    }
  }
  return request
}

/**
 * 解析当前 session 的**实际**文件策略（不猜 options）。缺服务时返回 available:false。
 * @param {object} ctx - 宿主上下文。
 * @param {object|undefined} agent - 真实 agent（来自 exec.agent；⛔ 不接受 caller 传的 id）。
 * @returns {object} 策略读数。
 */
export function resolvePolicy(ctx, agent) {
  let service
  try { service = ctx.get?.('sandboxPolicy', false) } catch { service = undefined }
  if (service === undefined || service === null || typeof service.resolve !== 'function') {
    return { available: false, mode: 'unknown', workspaceRoot: undefined, why: '没有 sandboxPolicy 服务：无法确认有效权限。' }
  }
  try {
    const policy = service.resolve(agent === undefined ? {} : { session: agent.session })
    return { available: true, mode: policy?.mode ?? 'unknown', workspaceRoot: policy?.workspaceRoot }
  } catch (error) {
    return { available: false, mode: 'unknown', workspaceRoot: undefined, why: String(error?.message ?? error) }
  }
}

/**
 * 变更类动作的权限闸：必须是本仓库 workspace 内的 danger-full-access 会话。
 * @param {{action: string, policy: object, repoRoot: string}} spec - 判定输入。
 * @returns {{ok: boolean, reason?: string}} 判定结果。
 */
export function authorizeMutation({ action, policy, repoRoot }) {
  if (READ_ONLY_ACTIONS.has(action)) return { ok: true }
  if (policy.available !== true) return { ok: false, reason: `无法确认当前有效文件策略（${policy.why ?? '未知'}）：变更动作拒绝，只读动作可用。` }
  if (policy.mode !== 'danger-full-access') {
    return { ok: false, reason: `当前有效文件策略是 ${policy.mode}：改全局 profile 需要 danger-full-access；本会话 approval 已禁用，不会弹新审批。只读动作（inspect/status）可用。` }
  }
  if (typeof policy.workspaceRoot !== 'string' || !isInside(repoRoot, policy.workspaceRoot)) {
    return { ok: false, reason: `当前 workspace（${policy.workspaceRoot ?? '未知'}）不覆盖本仓库（${repoRoot}）：拒绝从其它项目改全局 profile。` }
  }
  return { ok: true }
}

/**
 * 挂载自修链路。
 * @param {object} ctx - Cordis 上下文。
 * @param {object} config - 配置：repoRoot（必填）、stateDir、coreRoots、appBoot、atomicWrite、enableTool。
 */
// 便携工作区没有独立的已授权配置写入口。只提供真实日志和当前作用域内的服务读数。
export function applyWorkspaceReadOnly(ctx, { repoRoot, stateDir, identityPath, inspectEntry }, { acceptParent, registerTool, isPluginEnabled } = {}) {
  const host = createHostBindings(ctx, {repoRoot, stateDir})
  const api = createSelfRepair({host, adapters:{get:getAdapter, ids:adapterIds, register:registerAdapter}, candidateFor:host.candidateFor})
  let live = true
  // 动态门只来自显式非序列化注入；未注入保持原行为，异常按停用处理（fail closed）。
  const pluginOn = agent => {
    if (typeof isPluginEnabled !== 'function') return true
    try { return isPluginEnabled('self-repair', agent) === true } catch { return false }
  }
  const reject = (refusedBy, reason) => ({ok:false, verdict:'rejected', refusedBy, ...(reason === undefined ? {} : {reason}), mutationAvailable:false})
  async function read(args, agent) {
    if (!live || !agent || ctx.agents.get(agent.id) !== agent) return reject('scope')
    if (!pluginOn(agent)) return reject('disabled', 'self-repair 已被当前作用域停用：不执行工具，也不报告观察者已恢复。')
    if (!acceptParent(agent)) return reject('scope')
    if (!READ_ONLY_ACTIONS.has(args?.action)) return reject('controlled-entry-required')
    const request = normalizeRequest(args)
    if (request.targetId !== 'observer' || request.entryId || (request.adapterId && request.adapterId !== 'observer')) return reject('target')
    if (request.action === 'status') return {...await api.status({targetId:'observer'}), mutationAvailable:false}
    const observer = ctx.get('goalObserver', false)
    if (!observer || observer.identityPath !== identityPath || !observer.version || observer.mode !== 'continuable' || observer.questionHandoffApi !== '1' || typeof observer.notifyQuestion !== 'function') return reject('observer-unavailable')
    const entry = inspectEntry?.(observer) ?? null
    if (entry?.state !== 'unchanged') return {...reject(entry?.state === 'drift' ? 'observer-entry-drift' : 'observer-entry-unknown'), entry, recovered:false}
    return {ok:true, entry, targetId:'observer', version:observer.version, mode:observer.mode, handoffApi:observer.questionHandoffApi, verdict:'service-observed', mutationAvailable:false, recovered:false}
  }
  ctx.provide('selfRepair', Object.freeze({version:VERSION, mutationAvailable:false,
    inspect: agent => read({action:'inspect',targetId:'observer'},agent),
    status: agent => read({action:'status',targetId:'observer'},agent)}))
  const unregister = registerTool({name:'self_repair',description:'只读检查本工作区的观察者服务或修复日志。不能修改配置，不能据此判定已恢复。',
    parameters:{type:'object',additionalProperties:false,required:['action','targetId'],properties:{
      action:{type:'string',enum:['inspect','status']},targetId:{type:'string',enum:['observer']},
    }},
    output:{schema:{type:'string'},render:(_args,value)=>[{type:'text',text:value}]},
    async execute(args,exec){return JSON.stringify(await read(args,exec?.agent))}})
  ctx.effect(()=>async()=>{live=false; await unregister()})
}

export function apply(ctx, config = {}) {
  const repoRoot = path.resolve(String(config.repoRoot ?? ''))
  if (config.repoRoot === undefined || !path.isAbsolute(String(config.repoRoot))) {
    throw new Error('self-repair 需要绝对路径 config.repoRoot。')
  }
  const host = createHostBindings(ctx, {
    repoRoot,
    selfRoot: config.selfRoot ?? path.join(repoRoot, 'install/dsh-self-repair'),
    coreRoots: config.coreRoots,
    stateDir: config.stateDir,
    appBoot: config.appBoot,
    atomicWrite: config.atomicWrite,
    nodeExecutable: config.nodeExecutable,
    timeoutMs: config.timeoutMs,
  })
  const adapters = { get: getAdapter, ids: adapterIds, register: registerAdapter }
  if (config.registerBuiltinObserver === true) void observerAdapter
  const api = createSelfRepair({ host, adapters, candidateFor: host.candidateFor })

  /**
   * 校验「真实 agent 对象」：只接受本进程 agents 注册表里的对象，⛔ 不接受调用方传 id 字符串冒充。
   * 没有 agents 服务的嵌入场景只接受进程内对象（无注册表可比对，如实降级）。
   * @param {unknown} candidate - 调用方给的 agent。
   * @returns {object|undefined} 受信 agent。
   */
  function trustedAgent(candidate) {
    if (candidate === undefined) return undefined
    if (candidate === null || typeof candidate !== 'object') throw new Error('agent 必须是真实 agent 对象，不接受 id 字符串冒充。')
    let registry
    try { registry = ctx.get?.('agents', false) } catch { registry = undefined }
    if (registry === undefined || typeof registry.get !== 'function') return candidate
    if (typeof candidate.id !== 'string' || candidate.id === '') throw new Error('agent 对象缺 id：拒绝无法核验的主体。')
    if (registry.get(candidate.id) !== candidate) throw new Error('agent 不在本进程 agents 注册表里：拒绝（可能是伪造或跨进程对象）。')
    return candidate
  }

  /** 服务面：内部调用方必须给真实 agent 对象；变更动作缺 agent 不按 root 默认获权。 */
  async function call(action, options = {}) {
    const { agent: rawAgent, signal: outerSignal, ...rest } = options ?? {}
    const signal = outerSignal
    const agent = trustedAgent(rawAgent)
    if (!READ_ONLY_ACTIONS.has(action) && agent === undefined) {
      return { ok: false, verdict: 'rejected', refusedBy: 'scope', reason: `变更动作 ${action} 必须由真实 agent scope 发起（⛔ 不按 root 默认获权）。` }
    }
    const policy = resolvePolicy(ctx, agent)
    const gate = authorizeMutation({ action, policy, repoRoot })
    if (!gate.ok) return { ok: false, verdict: 'rejected', refusedBy: 'permission', reason: gate.reason, policy: { mode: policy.mode, available: policy.available } }
    const withAgent = { ...rest, ...agent === undefined ? {} : { agent } }
    switch (action) {
      case 'inspect': return api.inspect(withAgent)
      // ⛔ 不在这里二次映射 moduleSources：core.prepare 自己会把 moduleSources 映射成 candidate.modules，
      //    两边都映射会被 core 判成「两字段同时给」直接拒。
      case 'prepare': return api.prepare({ ...withAgent, signal })
      case 'apply': return api.apply({ ...withAgent, signal })
      case 'rollback': return api.rollback({ ...withAgent, signal })
      case 'status': return api.status(withAgent)
      case 'repair': return api.repair({ ...withAgent, signal })
      default: throw new Error(`未知 action：${action}`)
    }
  }

  ctx.provide('selfRepair', {
    version: VERSION,
    adapters: adapters.ids(),
    journalPath: host.journalPath,
    inspect: options => call('inspect', options),
    prepare: options => call('prepare', options),
    apply: options => call('apply', options),
    rollback: options => call('rollback', options),
    status: options => call('status', options),
    repair: options => call('repair', options),
  })

  if (config.enableTool === false) return

  const disposeTool = ctx.tools.register({
    name: 'self_repair',
    description: [
      '对本框架明确归属的本地 Host 插件走一次可执行自修链路：inspect（定位实际加载的实现与版本）→ prepare（冻结源码 + 跑声明测试）',
      '→ apply（CAS 写入 + 公开 Loader 热加载 + 同 scope 带 nonce 行为探针）→ 失败按改前字节回滚并复核旧行为。',
      '只接受已声明适配器（默认 observer）与已声明的测试 id；不接受任意命令、任意路径、任意 argv。',
      'verdict=recovered 只在同 scope 强探针通过时出现；只有弱证据时是 loaded-unproven；回滚未确认不会写成已恢复。',
      '改 profile 需要当前会话有效文件策略为 danger-full-access；inspect/status 只读。同一条件不会自动反复 apply。',
    ].join(''),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: Object.keys(ACTION_FIELDS), description: 'inspect / prepare / apply / rollback / status / repair。' },
        targetId: { type: 'string', description: '目标 id（默认适配器 id，例如 observer）。' },
        adapterId: { type: 'string', description: '显式适配器 id；省略时用 targetId。' },
        entryId: { type: 'string', description: '目标条目 id；省略时要求配置里恰好一条受管入口。' },
        testIds: { type: 'array', items: { type: 'string' }, description: '只跑适配器已声明的测试 id；省略跑全部声明项。' },
        moduleSources: { type: 'object', description: '可选：模块名 → owner 目录内的源码相对路径（默认取适配器声明源）。' },
        planId: { type: 'string', description: 'prepare 返回的计划 id（apply/rollback 必填）。' },
        nonce: { type: 'string', description: '可选的一次性 nonce；省略则控制器生成。空串不接受。' },
      },
      required: ['action'],
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      // 真实主体只从 exec.agent 取（⛔ 不接受 caller 自报的 agentId）。
      const request = normalizeRequest(args)
      const policy = resolvePolicy(ctx, exec.agent)
      const gate = authorizeMutation({ action: request.action, policy, repoRoot })
      if (!gate.ok) {
        return JSON.stringify({ ok: false, verdict: 'rejected', refusedBy: 'permission', action: request.action, reason: gate.reason, policy: { mode: policy.mode, available: policy.available } })
      }
      const agent = exec.agent
      let result
      switch (request.action) {
        case 'inspect': result = await api.inspect({ ...request, agent }); break
        case 'prepare': result = await api.prepare({ ...request, agent }); break
        case 'apply': result = await api.apply({ planId: request.planId, nonce: request.nonce, agent, signal: exec.signal }); break
        case 'rollback': result = await api.rollback({ planId: request.planId, agent, signal: exec.signal }); break
        case 'status': result = await api.status({ targetId: request.targetId }); break
        case 'repair': result = await api.repair({ ...request, agent, signal: exec.signal }); break
        default: throw new Error(`未知 action：${request.action}`)
      }
      return JSON.stringify({ action: request.action, policy: { mode: policy.mode, workspaceRoot: normPath(String(policy.workspaceRoot ?? '')) }, ...result })
    },
  })
  ctx.effect(() => disposeTool)
}
