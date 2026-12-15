// GENERATED-BY: portable migration from kaggle-tool-view candidate
// LAST-EDIT: 2026-12-15，bind 增加显式可选 eligible 谓词（同步动态开关）；谓词为假或抛错时保持原展示，未注入时保持原行为。
// PURPOSE: 默认不挂；调用方显式 bind({ projectRoot, target }) 后，仅对指定项目根 cwd、指定同一主 agent 与 session、agents.roots() 在册且 sandboxPolicy 为 danger-full-access 的组装展示副本，整对去掉 pwsh/bash/write/edit 中已声明且确认为可选的 sandbox_permissions 与 justification；不改真实参数、权限、审批或执行器。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-tool-view（自包含移植）
// CUMULATIVE-DELTA: 首版：显式目标绑定与 full access 守卫、可撤销、取消绑定后恢复原样、不改宿主或其他文件。
// 追加：bind({..., eligible}) 在原有身份/权限判定之后追加同步谓词；不改变真实参数、权限、审批、执行器或默认关闭行为。
import path from 'node:path'

const TARGET_TOOLS = new Set(['pwsh', 'bash', 'write', 'edit'])
const OPTIONAL_FIELDS = Object.freeze(['sandbox_permissions', 'justification'])
const SCHEMA_COMBINATORS = Object.freeze([
  '$ref', '$dynamicRef', 'allOf', 'anyOf', 'oneOf', 'not', 'if', 'then', 'else',
  'dependentRequired', 'dependentSchemas', 'dependencies', 'patternProperties',
])

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasCombinator(record) {
  return SCHEMA_COMBINATORS.some((key) => Object.hasOwn(record, key) && record[key] !== undefined)
}

function normalizeRoot(value) {
  if (typeof value !== 'string' || value === '') return null
  const resolved = path.resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

/** 展示副本：仅当两个字段都明确声明为可选且无组合约束时整对移除，其余一律保持原对象。 */
function projectTool(tool) {
  if (!isRecord(tool) || !TARGET_TOOLS.has(tool.name)) return tool
  const parameters = tool.parameters
  if (!isRecord(parameters)) return tool
  const properties = parameters.properties
  if (!isRecord(properties)) return tool
  const required = parameters.required
  if (!Array.isArray(required) || required.some((name) => typeof name !== 'string')) return tool
  if (hasCombinator(parameters)) return tool
  const declared = OPTIONAL_FIELDS.every((name) =>
    Object.hasOwn(properties, name) && isRecord(properties[name]) && !hasCombinator(properties[name]))
  if (!declared) return tool
  if (OPTIONAL_FIELDS.some((name) => required.includes(name))) return tool
  const nextProperties = { ...properties }
  for (const name of OPTIONAL_FIELDS) delete nextProperties[name]
  return { ...tool, parameters: { ...parameters, properties: nextProperties } }
}

function projectResult(result) {
  if (!result || typeof result !== 'object' || !Array.isArray(result.tools)) return result
  let changed = false
  const tools = result.tools.map((tool) => {
    const next = projectTool(tool)
    if (next !== tool) changed = true
    return next
  })
  return changed ? { ...result, tools } : result
}

export function createProjection(ctx) {
  if (!ctx || typeof ctx.on !== 'function' || typeof ctx.get !== 'function') {
    throw new TypeError('kaggle-tool-view: 需要提供 ctx.on 与 ctx.get')
  }
  let binding = null

  function eligible(current, agent) {
    if (!agent || agent !== current.agent) return false
    const session = agent.session
    if (!session || session !== current.session) return false
    if (session.id !== current.sessionId) return false
    const header = session.header
    if (!header || (header.id !== undefined && header.id !== session.id)) return false
    // 拒绝相对 cwd：只有绝对的 header.cwd 才可能等于指定的绝对 projectRoot。
    if (typeof header.cwd !== 'string' || !path.isAbsolute(header.cwd)) return false
    if (normalizeRoot(header.cwd) !== current.projectRoot) return false
    let agents
    try {
      agents = ctx.get('agents')
    } catch {
      return false
    }
    if (!agents || typeof agents.roots !== 'function') return false
    let roots
    try {
      roots = agents.roots()
    } catch {
      return false
    }
    if (!Array.isArray(roots) || !roots.includes(agent)) return false
    let policy
    try {
      policy = ctx.get('sandboxPolicy')?.resolve({ session })
    } catch {
      return false
    }
    if (policy?.mode !== 'danger-full-access') return false
    if (typeof current.eligible === 'function') {
      try {
        return current.eligible(agent) === true
      } catch {
        return false
      }
    }
    return true
  }

  function unbind(expected) {
    if (!binding) return false
    if (expected !== undefined && binding !== expected) return false
    const current = binding
    binding = null
    const off = current.off
    if (typeof off === 'function') off()
    else if (typeof off?.dispose === 'function') off.dispose()
    return true
  }

  function bind(options) {
    if (binding) {
      const error = new Error('kaggle-tool-view: 已绑定，请先 unbind()')
      error.code = 'KAGGLE_TOOL_VIEW_ALREADY_BOUND'
      throw error
    }
    const projectRootRaw = options?.projectRoot
    const agent = options?.target
    if (typeof projectRootRaw !== 'string' || projectRootRaw === '' || !path.isAbsolute(projectRootRaw)) {
      throw new TypeError('kaggle-tool-view: projectRoot 必须是绝对路径')
    }
    if (!agent || typeof agent !== 'object' || !agent.session || typeof agent.session !== 'object') {
      throw new TypeError('kaggle-tool-view: target 必须是带 session 的主 agent 对象')
    }
    const session = agent.session
    if (typeof session.id !== 'string' || session.id === '') {
      throw new TypeError('kaggle-tool-view: target.session.id 必须是非空字符串')
    }
    const projectRoot = normalizeRoot(projectRootRaw)
    if (projectRoot === null) throw new TypeError('kaggle-tool-view: 无法规范化 projectRoot')
    const eligiblePredicate = options?.eligible
    if (eligiblePredicate !== undefined && typeof eligiblePredicate !== 'function') {
      throw new TypeError('kaggle-tool-view: eligible 必须是函数')
    }
    const current = { projectRoot, agent, session, sessionId: session.id, eligible: eligiblePredicate, off: null }
    const listener = async (_assembly, context, next) => {
      // next 只调用一次；其异常直接向上透传，不做任何转换。
      const result = await next()
      // 等待之后再查是否已退订/被替换、身份、权限与 roots 在册情况。
      const active = binding
      if (!active || active !== current) return result
      let ok = false
      try {
        ok = eligible(active, context?.agent)
      } catch {
        ok = false
      }
      if (!ok) return result
      try {
        return projectResult(result)
      } catch {
        return result
      }
    }
    binding = current
    try {
      const off = ctx.on('system-prompt/assemble', listener)
      current.off = off
    } catch (error) {
      if (binding === current) binding = null
      throw error
    }
    return () => unbind(current)
  }

  return {
    bind,
    unbind,
    get bound() {
      return binding !== null
    },
  }
}

export default createProjection
