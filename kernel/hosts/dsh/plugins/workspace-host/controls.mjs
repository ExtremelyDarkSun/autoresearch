// GENERATED-BY: DSH agent（workspace_plugins 管理工具，2026-12-15 +08:00）
// LAST-EDIT: 2026-12-15（复核修订：审批后复核活会话/授权/信号/live()；工具输出去重别名并给出简明变更摘要与未来模板值）
// PURPOSE: 为 workspace-host 提供始终可用的受控管理工具：仅当前活根会话可查询/切换插件开关，持久范围修改复用宿主真人确认层，不伪造身份，不改变原七工具定义。
// ORIGIN: kernel/hosts/dsh/plugins/workspace-host/switches.mjs 的 controller 接口；workspace-host/index.mjs 的活实例/工作区/授权目标判定；参考 SDK 的 approval.request 确认层。
// CUMULATIVE-DELTA: 首版：workspace_plugins 工具（status/enable/disable/reset/undo，scope=session/workspace/defaults）；拒绝子会话/外部/旧引用/伪造身份与未知字段；持久范围必须 allowed-once 真人批准。复核修订：审批等待后、controller.change 前复核原始会话对象/id、活 agent、原授权范围、信号与 live()，过期拒绝且不写；工具 JSON 去掉 components 的重复 plugins 别名，内部 API 保留兼容；变更摘要展示所改 scope 实际生效、依赖/锁定/SDK 限制与 defaults 未来模板新值。
import path from 'node:path'
import { PLUGIN_IDS, LOCKED_IDS } from './switches.mjs'

export const TOOL = 'workspace_plugins'
export const ACTIONS = Object.freeze(['status', 'enable', 'disable', 'reset', 'undo'])
export const SCOPES = Object.freeze(['session', 'workspace', 'defaults'])
const ARG_KEYS = new Set(['action', 'scope', 'plugin'])

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function within(root, candidate) {
  const fold = value => path.resolve(value).replaceAll('\\', '/').toLowerCase()
  const rel = path.relative(fold(root), fold(candidate))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}

/**
 * 校验调用方身份：只认当前注册表里的精确活根会话，且 cwd 位于当前工作区；
 * 不接受调用方传入的 sessionId 或字符串冒充。授权目标由调用方提供的 isTarget 决定。
 * @param {object} agent - 工具执行上下文里的 exec.agent。
 * @param {{agents:object, projectRoot:string, isTarget?:Function}} spec
 * @returns {boolean}
 */
export function isLiveWorkspaceRoot(agent, { agents, projectRoot, isTarget } = {}) {
  if (!agent || typeof agent !== 'object') return false
  const session = agent.session
  const header = session?.header
  const id = session?.id
  if (typeof id !== 'string' || id === '') return false
  let live
  try { live = agents?.get?.(agent.id) } catch { return false }
  if (live !== agent) return false
  if (!header || header.origin === 'subagent' || header.parentSession || (header.delegationDepth ?? 0) !== 0) return false
  if (typeof header.cwd !== 'string' || !path.isAbsolute(header.cwd) || !within(projectRoot, header.cwd)) return false
  try {
    if (typeof agents?.roots === 'function' && !Array.from(agents.roots()).includes(agent)) return false
  } catch {
    return false
  }
  if (typeof isTarget === 'function') {
    try { if (isTarget(agent) !== true) return false } catch { return false }
  }
  return true
}

/**
 * 创建 workspace_plugins 工具定义与管理入口。
 * @param {object} spec
 * @param {object} spec.controller - switches 控制器。
 * @param {Function} spec.statusFor - (sessionId) => 观测到的结构化状态。
 * @param {Function} spec.authorize - (agent) => boolean；仅当前活根会话且匹配工作区/明确授权目标。
 * @param {Function} spec.getApproval - () => 宿主 approval 服务或 undefined。
 * @param {Function} spec.live - () => 本工作区宿主仍存活。
 * @returns {{tool:object, TOOL:string}}
 */
function toolStatus(status, summary=false) {
  if (!status || typeof status !== 'object' || Array.isArray(status)) return status
  const { plugins: _duplicateAlias, ...rest } = status
  const health = rest.observed?.capabilities
  if (!summary || !health) return rest
  const publicId = id => !['question-handoff','self-repair'].includes(id)
  const clean = obj => Object.fromEntries(Object.entries(obj ?? {}).filter(([key])=>publicId(key)))
  for (const field of ['installed','loaded','supported','switchable']) if (Array.isArray(rest[field])) rest[field]=rest[field].filter(publicId)
  for (const field of ['configured','effective','components','workspaceOverrides','defaultsFrozen']) rest[field]=clean(rest[field])
  rest.observed={...rest.observed,loaded:clean(rest.observed.loaded),loadedComponents:rest.observed.loadedComponents.filter(publicId)}
  for (const [id, component] of Object.entries(rest.components)) {
    const entry = {...component, runtimeReady: rest.observed.loaded[id] ?? null}
    if (id==='communication' || id==='goal-observer') {
      entry.warnings=[]
      entry.notice=id==='communication'?'沟通运行状态与配置分开检查。':'提问由观察者负责，服务存在不证明通知送达。'
    }
    if (id==='goal-observer' && health.observer.source==='external') {
      entry.source='external'; entry.runtimeReady=health.observer.servicePresent
      entry.reason='external'; entry.reasonText=entry.runtimeReady?'复用外部观察者，未验证本次送达。':'外部观察者不可用。'
      entry.switchable=false
    } else if (entry.runtimeReady===false && entry.enabled) {
      entry.reason='runtime-not-ready'; entry.reasonText='已配置，但运行时尚未就绪。'
    }
    rest.components[id]=entry
  }
  return rest
}

function changeSummary(status, { action, scope, plugin }) {
  const component = status?.components?.[plugin] ?? null
  const contextEntry = status?.observed?.contextEntry
  const summary = {
    plugin,
    action,
    scope,
    appliesTo: scope === 'session'
      ? 'current-session-only'
      : scope === 'workspace'
        ? 'current-workspace-all-sessions'
        : 'future-new-workspaces-only',
    installed: component?.installed ?? false,
    configured: component?.configured ?? null,
    effective: component?.effective ?? false,
    source: component?.source ?? null,
    reason: component?.reason ?? null,
    reasonText: component?.reasonText ?? null,
    locked: component?.locked === true,
    lockedIds: Array.isArray(status?.locked) ? [...status.locked] : [],
    dependencies: Array.isArray(component?.dependencies) ? [...component.dependencies] : [],
    blockedBy: Array.isArray(component?.blockedBy) ? [...component.blockedBy] : [],
    notice: component?.notice ?? '',
    sdkAutoConsumes: contextEntry?.sdkAutoConsumes === true,
    sdkNote: contextEntry?.note ?? 'SDK 边界以 status.observed.contextEntry 为准。',
  }
  if (scope === 'defaults') {
    summary.template = status?.defaultsTemplate ?? null
    summary.currentSessionUnchanged = true
  }
  return summary
}

export function createControls({ controller, statusFor, authorize, getApproval, live, maintenance }) {
  if (!controller || typeof controller.change !== 'function' || typeof controller.status !== 'function') {
    throw new TypeError('workspace_plugins: 需要可用的 switches 控制器。')
  }
  if (typeof statusFor !== 'function' || typeof authorize !== 'function' || typeof live !== 'function') {
    throw new TypeError('workspace_plugins: 缺少状态、身份或存活判定。')
  }
  if (typeof getApproval !== 'function') throw new TypeError('workspace_plugins: 缺少确认层读取函数。')

  async function approve(agent, exec, { scope, action, plugin }) {
    let approval
    try { approval = getApproval() } catch { approval = undefined }
    if (!approval || typeof approval.request !== 'function') {
      throw fail('E_SWITCH_APPROVAL_UNAVAILABLE', '修改持久范围（workspace/defaults）需要宿主真人确认层；当前无可用 approval 服务，已拒绝，未写入。')
    }
    const reason = `workspace_plugins ${action} plugin=${plugin} scope=${scope}`
    let outcome
    try {
      outcome = await approval.request({
        agent,
        toolName: TOOL,
        ...(exec?.callId !== undefined ? { callId: exec.callId } : {}),
        ...(exec?.signal !== undefined ? { signal: exec.signal } : {}),
        reason,
        displayReason: {
          en: `Allow ${action} for plugin ${plugin} in ${scope} scope? Persistent scopes are stored outside this session.`,
          zh: `允许在 ${scope} 作用域对插件 ${plugin} 执行 ${action}？持久范围会跨会话保留。`,
        },
      })
    } catch (error) {
      if (exec?.signal?.aborted) throw fail('E_SWITCH_ABORTED', '操作已取消，未修改。')
      throw fail('E_SWITCH_APPROVAL_FAILED', `真人确认层调用失败：${error?.message ?? String(error)}`)
    }
    if (outcome !== 'allowed-once') {
      throw fail('E_SWITCH_APPROVAL_DENIED', `未获得真人一次性批准（${String(outcome)}），未修改。`)
    }
  }

  const tool = {
    name: TOOL,
    description: 'Manage this workspace host\'s logical plugin switches without restart. status lists observed agent-facing state; enable/disable/reset/undo act on scope=session (memory, this session only), workspace (persisted for this workspace), or defaults (explicit template for future new workspaces, never existing ones). Persistent scopes require human approval via the host confirmation layer. Locked safety/core components cannot be disabled. Identity comes only from exec.agent; never pass a session id.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [...ACTIONS],
          description: 'status / enable / disable / reset / undo. reset returns a plugin to inherited value; undo reverts the last change in the same scope.',
        },
        scope: {
          type: 'string',
          enum: [...SCOPES],
          description: 'session = in-memory for the calling root session; workspace = persisted for this workspace; defaults = explicit future-workspace template.',
        },
        plugin: {
          type: 'string',
          description: 'Current English plugin id reported by status (locked ids are refused for changes).',
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (live() !== true) throw fail('E_SWITCH_DISPOSED', '工作区封装已卸载，旧引用不能管理插件开关。')
      const agent = exec?.agent
      if (authorize(agent) !== true) {
        throw fail('E_SWITCH_SCOPE', '仅允许当前工作区已授权的活根会话调用 workspace_plugins；子会话、其它工作区或外部会话拒绝。')
      }
      const session = agent.session
      if (!session || typeof session.id !== 'string' || session.id === '') {
        throw fail('E_SWITCH_SCOPE', '调用会话缺少有效标识，拒绝管理插件开关。')
      }
      const sessionId = session.id
      const stillAuthorized = () => {
        if (live() !== true) {
          throw fail('E_SWITCH_STALE', '工作区封装在确认期间已卸载，原授权已过期，未修改。')
        }
        if (exec?.signal?.aborted) throw fail('E_SWITCH_ABORTED', '操作已取消，未修改。')
        if (agent.session !== session || session.id !== sessionId) {
          throw fail('E_SWITCH_STALE', '调用会话在确认期间已替换或会话 id 已变化，原授权已过期，未修改。')
        }
        if (authorize(agent) !== true) {
          throw fail('E_SWITCH_STALE', '调用会话在确认期间已退出、切换实例/工作区或失去原授权范围，原授权已过期，未修改。')
        }
      }
      if (!isPlainObject(args)) throw fail('E_SWITCH_INVALID', 'workspace_plugins 需要普通对象参数。')
      for (const key of Object.keys(args)) {
        if (!ARG_KEYS.has(key)) throw fail('E_SWITCH_INVALID', `不接受字段：${key}（身份只能来自 exec.agent，不能传入 sessionId）。`)
      }
      const action = args.action
      if (typeof action !== 'string' || !ACTIONS.includes(action)) {
        throw fail('E_SWITCH_INVALID', `未知 action：${String(action)}`)
      }
      if (action === 'status') {
        const status = toolStatus(statusFor(sessionId),true)
        if (maintenance && status.observed?.capabilities?.repair) {
          let pending = null
          try { pending = await maintenance(agent) ?? null } catch { /* unknown, not healthy */ }
          stillAuthorized()
          status.observed.capabilities.repair.maintenance = pending
        }
        return JSON.stringify({ ok: true, tool: TOOL, action, status })
      }
      const scope = args.scope
      if (typeof scope !== 'string' || !SCOPES.includes(scope)) {
        throw fail('E_SWITCH_INVALID', `需要合法 scope：${SCOPES.join(' / ')}`)
      }
      const plugin = args.plugin
      if (typeof plugin !== 'string' || plugin === '') throw fail('E_SWITCH_INVALID', '需要 plugin id。')
      if (!PLUGIN_IDS.includes(plugin)) throw fail('E_SWITCH_UNKNOWN_PLUGIN', `未知或非白名单插件 id：${plugin}`)
      // 锁定/未安装/不可用默认模板在审批前明确拒绝：安全组件不得触发审批。
      if (LOCKED_IDS.includes(plugin)) throw fail('E_SWITCH_LOCKED', `安全锁定组件 ${plugin} 不可开关，明确拒绝。`)
      const currentStatus = statusFor(sessionId)
      if (action === 'enable' && currentStatus?.components?.[plugin]?.installed !== true) {
        throw fail('E_SWITCH_NOT_INSTALLED', `组件未安装，不能启用：${plugin}`)
      }
      if (scope === 'defaults' && currentStatus?.defaultsPath == null) {
        throw fail('E_SWITCH_DEFAULTS_UNAVAILABLE', '未配置显式默认模板路径，拒绝修改未来新建工作区的默认值。')
      }
      if (scope !== 'session') await approve(agent, exec, { scope, action, plugin })
      // 审批等待可能很长：写入前必须按原始会话对象/id、活 agent、原授权范围、信号与 live() 重新复核。
      stillAuthorized()
      const changed = await controller.change(sessionId, { scope, action, plugin })
      const status = toolStatus(statusFor(sessionId))
      return JSON.stringify({
        ok: true,
        tool: TOOL,
        action,
        scope,
        plugin,
        status,
        change: changeSummary(status, { action, scope, plugin }),
      })
    },
  }

  return { tool, TOOL }
}

export default createControls
