// GENERATED-BY: DSH agent（插件开关控制器实现，2026-12-15 +08:00）
// LAST-EDIT: 说明负责人回报与方案共用开关。此前：2026-12-15（二轮复核：status 增加当前未来模板值与工作区冻结值分离的 defaultsTemplate）
// PURPOSE: 为工作区宿主提供无需重启的插件逻辑开关：会话内存、工作区独立持久化、新建工作区取一次的显式默认模板，并保留安全锁定、依赖联动与权限边界。
// ORIGIN: kernel/hosts/dsh/plugins/workspace-host/index.mjs 的组件/隔离/作用域边界与既有 goal-observer、communication、plan-author、status-review、kaggle-context、kaggle-tool-view 接口。
// CUMULATIVE-DELTA: 明确反馈入口限制。此前：首版：createSwitches({root,installed,initial,defaultsPath})；严格校验、白名单、安全锁定、依赖联动、会话/工作区/默认值三作用域、reset/undo、安全原子持久化与并发拒绝。二轮复核：status 保留 defaultsFrozen（本工作区冻结值），新增 defaultsTemplate 展示当前显式模板（未来新建工作区默认值；已有状态且未读取模板时为 null），defaults 变更后更新，不改变当前会话 effective。

import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/** 当前组件英文 id 白名单（含两个默认关闭的减负入口与提问转交）。 */
export const PLUGIN_IDS = Object.freeze([
  'plan-author',
  'status-review',
  'work-round',
  'framework-repair',
  'communication',
  'tool-catalog',
  'goal-observer',
  'self-repair',
  'question-handoff',
  'kaggle-context',
  'kaggle-tool-view',
])

/** 无法安全关闭的核心项：明确拒绝，绝不宣称已关。 */
export const LOCKED_IDS = Object.freeze(['tool-catalog', 'work-round', 'framework-repair'])

/** 允许逻辑开关的组件 id。 */
export const SWITCHABLE_IDS = Object.freeze(PLUGIN_IDS.filter(id => !LOCKED_IDS.includes(id)))

/** 依赖表：键依赖值；关闭某个依赖时，依赖它的插件联动不生效。 */
export const DEPENDENCIES = Object.freeze({
  'goal-observer': Object.freeze(['communication']),
  'self-repair': Object.freeze(['goal-observer']),
  'question-handoff': Object.freeze(['goal-observer', 'communication']),
})

const WHITELIST = new Set(PLUGIN_IDS)
const LOCKED = new Set(LOCKED_IDS)
const WORKSPACE_STATE_SCHEMA = 'workspace-plugin-switches/v1'
const STATUS_SCHEMA = 'plugin-switches-status/v1'
const MAX_STATE_BYTES = 256 * 1024
const LOCK_TIMEOUT_MS = 2500
const EFFECTIVE_ORDER = Object.freeze([
  'communication',
  'goal-observer',
  'question-handoff',
  'self-repair',
  'plan-author',
  'status-review',
  'kaggle-context',
  'kaggle-tool-view',
  'tool-catalog',
  'work-round',
  'framework-repair',
])

const LOCK_REASONS = Object.freeze({
  'tool-catalog': '安全锁定：工具登记/能力闸属于安全守卫，不可关闭。',
  'work-round': '安全锁定：工作轮执行与持久化核心，不可关闭。',
  'framework-repair': '安全锁定：维修救援入口，不可关闭。',
})

const COMPONENT_NOTICES = Object.freeze({
  'plan-author': '关闭停用方案提议和实验结果回报入口（report_experiment_outcome 仅限当前专题负责人），不取消方案审计、执行权限与人工审批。',
  'status-review': '关闭报告自动化不取消审阅/发布约束：报告不可提交或仍需审阅，不能变成无审发布。',
  'communication': '关闭会联动停用 goal-observer、self-repair、question-handoff；不取消执行权限、审批或安全守卫。',
  'goal-observer': '关闭只逻辑停用观察者与提问转交，不删除既有目标；转交不得改走其他直发。',
  'self-repair': '依赖 goal-observer；关闭不取消 framework-repair 维修救援入口。',
  'question-handoff': '关闭后不再转交提问；必须依赖 goal-observer 与 communication 同时生效。',
  'kaggle-context': '默认关闭；仅指令头减负，不改变真实参数、权限或审批。',
  'kaggle-tool-view': '默认关闭；仅展示副本投影，不改变真实参数、权限、审批或执行器。',
  'tool-catalog': '安全锁定：不可逻辑关闭。',
  'work-round': '安全锁定：不可逻辑关闭。',
  'framework-repair': '安全锁定：不可逻辑关闭。',
})

const OPTION_KEYS = new Set(['root', 'installed', 'initial', 'defaultsPath'])
const CHANGE_KEYS = new Set(['scope', 'action', 'plugin'])
const SCOPES = new Set(['session', 'workspace', 'defaults'])
const ACTIONS = new Set(['enable', 'disable', 'reset', 'undo'])

function fail(code, message, cause) {
  const error = new Error(message)
  error.code = code
  if (cause !== undefined) error.cause = cause
  return error
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function fold(value) {
  const resolved = path.resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function samePath(left, right) {
  return fold(left) === fold(right)
}

function sameBytes(left, right) {
  if (left === null || right === null) return left === null && right === null
  return Buffer.isBuffer(left) && Buffer.isBuffer(right) && left.equals(right)
}

function assertPlainOptions(value, allowed, label) {
  if (!isPlainObject(value)) throw fail('E_SWITCH_INVALID', `${label} 必须是普通对象。`)
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) throw fail('E_SWITCH_INVALID', `${label} 包含不支持的字段：${key}`)
  }
}

function validateAbsolutePath(value, label) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) {
    throw fail('E_SWITCH_INVALID', `${label} 必须是非空绝对路径。`)
  }
  if (!path.isAbsolute(value)) throw fail('E_SWITCH_INVALID', `${label} 必须是绝对路径。`)
  const slashed = value.replaceAll('\\', '/')
  if (slashed.split('/').includes('..')) throw fail('E_SWITCH_INVALID', `${label} 不允许包含 .. 穿越。`)
  const resolved = path.resolve(value)
  if (!path.isAbsolute(resolved)) throw fail('E_SWITCH_INVALID', `${label} 无法规范化为绝对路径。`)
  return resolved
}

function validSessionId(sessionId) {
  return typeof sessionId === 'string' && sessionId.length > 0 && sessionId.length <= 512 &&
    sessionId.trim() === sessionId && !/[\u0000-\u001f\u007f]/.test(sessionId)
}

function assertSessionId(sessionId) {
  if (!validSessionId(sessionId)) throw fail('E_SWITCH_INVALID_SESSION', 'sessionId 必须是非空、无控制字符的字符串。')
  return sessionId
}

function validateBooleanMap(value, label, { locked = 'any', code = 'E_SWITCH_INVALID' } = {}) {
  if (!isPlainObject(value)) throw fail(code, `${label} 必须是普通对象。`)
  const out = {}
  for (const [key, item] of Object.entries(value)) {
    if (!WHITELIST.has(key)) throw fail(code, `${label} 包含未知插件 id：${key}`)
    if (typeof item !== 'boolean') throw fail(code, `${label}.${key} 必须是布尔值。`)
    if (LOCKED.has(key)) {
      if (locked === 'forbid') throw fail('E_SWITCH_LOCKED', `${label} 不允许包含安全锁定插件 ${key}。`)
      if (locked === 'true-only' && item !== true) {
        throw fail('E_SWITCH_LOCKED', `${label} 不允许关闭安全锁定插件 ${key}。`)
      }
    }
    out[key] = item
  }
  return out
}

function orderedMap(map, ids = PLUGIN_IDS) {
  const out = {}
  for (const id of ids) if (hasOwn(map, id)) out[id] = map[id]
  return out
}

function serializeWorkspaceState(frozenDefaults, workspace) {
  const payload = {
    schema: WORKSPACE_STATE_SCHEMA,
    frozenDefaults: orderedMap(frozenDefaults),
    workspace: orderedMap(workspace),
  }
  return JSON.stringify(payload, null, 2) + '\n'
}

function parseJsonBuffer(buffer, label) {
  let text = buffer.toString('utf8')
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1)
  try {
    return JSON.parse(text)
  } catch (error) {
    throw fail('E_SWITCH_CORRUPT', `${label} 不是有效 JSON，未做任何重置。`, error)
  }
}

function parseDefaultsBuffer(buffer, label) {
  const parsed = parseJsonBuffer(buffer, label)
  if (!isPlainObject(parsed)) throw fail('E_SWITCH_CORRUPT', `${label} 必须是插件布尔值字典。`)
  return validateBooleanMap(parsed, label, { locked: 'true-only', code: 'E_SWITCH_CORRUPT' })
}

function parseWorkspaceState(buffer, label = '工作区插件开关状态') {
  const parsed = parseJsonBuffer(buffer, label)
  if (!isPlainObject(parsed)) throw fail('E_SWITCH_CORRUPT', `${label} 必须是对象。`)
  const keys = Object.keys(parsed)
  if (keys.some(key => !['schema', 'frozenDefaults', 'workspace'].includes(key)) ||
      !hasOwn(parsed, 'schema') || !hasOwn(parsed, 'frozenDefaults') || !hasOwn(parsed, 'workspace') ||
      parsed.schema !== WORKSPACE_STATE_SCHEMA) {
    throw fail('E_SWITCH_CORRUPT', `${label} 结构或版本不匹配，未做任何重置。`)
  }
  const frozenDefaults = validateBooleanMap(parsed.frozenDefaults, `${label}.frozenDefaults`, {
    locked: 'true-only', code: 'E_SWITCH_CORRUPT',
  })
  const workspace = validateBooleanMap(parsed.workspace, `${label}.workspace`, {
    locked: 'forbid', code: 'E_SWITCH_CORRUPT',
  })
  return { frozenDefaults, workspace }
}

async function validateRoot(value) {
  const root = validateAbsolutePath(value, 'root')
  let stat
  try {
    stat = await fs.lstat(root)
  } catch (error) {
    throw fail('E_SWITCH_INVALID_ROOT', 'root 必须指向已存在的绝对工作区目录。', error)
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw fail('E_SWITCH_INVALID_ROOT', 'root 必须是已解析的真实目录，不能是链接或文件。')
  }
  const real = await fs.realpath(root)
  if (!samePath(real, root)) throw fail('E_SWITCH_INVALID_ROOT', 'root 必须是已解析的真实绝对根。')
  return root
}

function validateInstalled(value) {
  if (!Array.isArray(value)) throw fail('E_SWITCH_INVALID', 'installed 必须是组件 id 数组。')
  const seen = new Set()
  const out = []
  for (const id of value) {
    if (typeof id !== 'string' || !WHITELIST.has(id)) throw fail('E_SWITCH_UNKNOWN_PLUGIN', `installed 包含未知或非字符串组件 id：${String(id)}`)
    if (seen.has(id)) throw fail('E_SWITCH_INVALID', `installed 不允许重复组件 id：${id}`)
    seen.add(id)
    out.push(id)
  }
  return out
}

function validateInitial(value) {
  if (value === undefined) return {}
  return validateBooleanMap(value, 'initial', { locked: 'any', code: 'E_SWITCH_INVALID' })
}

async function assertExistingDirectorySafe(dir, label) {
  let stat
  try {
    stat = await fs.lstat(dir)
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw fail('E_SWITCH_UNSAFE_FILE', `${label} 不是普通目录。`)
  const real = await fs.realpath(dir)
  if (!samePath(real, dir)) throw fail('E_SWITCH_UNSAFE_FILE', `${label} 经过链接或未解析路径。`)
  return true
}

async function ensureDirSafe(dir) {
  const resolved = path.resolve(dir)
  const missing = []
  let current = resolved
  for (;;) {
    let stat
    try {
      stat = await fs.lstat(current)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      const parent = path.dirname(current)
      if (parent === current) throw fail('E_SWITCH_UNSAFE_FILE', `无法建立安全目录：${resolved}`)
      missing.unshift(path.basename(current))
      current = parent
      continue
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw fail('E_SWITCH_UNSAFE_FILE', `目录路径不是普通目录：${current}`)
    const real = await fs.realpath(current)
    if (!samePath(real, current)) throw fail('E_SWITCH_UNSAFE_FILE', `目录路径经过链接或未解析：${current}`)
    break
  }
  for (const name of missing) {
    current = path.join(current, name)
    try {
      await fs.mkdir(current, { mode: 0o700 })
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    const stat = await fs.lstat(current)
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw fail('E_SWITCH_UNSAFE_FILE', `新目录不是普通目录：${current}`)
    const real = await fs.realpath(current)
    if (!samePath(real, current)) throw fail('E_SWITCH_UNSAFE_FILE', `新目录经过链接：${current}`)
  }
  return resolved
}

async function readSafeFile(file, { missingOk = false } = {}) {
  const resolved = path.resolve(file)
  let stat
  try {
    stat = await fs.lstat(resolved)
  } catch (error) {
    if (missingOk && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) return null
    throw error
  }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1) {
    throw fail('E_SWITCH_UNSAFE_FILE', `拒绝读取链接、非普通文件或多硬链接文件：${resolved}`)
  }
  if (stat.size > MAX_STATE_BYTES) throw fail('E_SWITCH_CORRUPT', `状态文件超过上限：${resolved}`)
  const real = await fs.realpath(resolved)
  if (!samePath(real, resolved)) throw fail('E_SWITCH_UNSAFE_FILE', `文件路径经过链接或未解析：${resolved}`)
  const handle = await fs.open(resolved, 'r')
  try {
    const opened = await handle.stat()
    if (!opened.isFile() || opened.nlink !== 1 || opened.size > MAX_STATE_BYTES) {
      throw fail('E_SWITCH_UNSAFE_FILE', `文件在读取前发生变化：${resolved}`)
    }
    const buffer = await handle.readFile()
    if (buffer.length > MAX_STATE_BYTES) throw fail('E_SWITCH_CORRUPT', `状态文件超过上限：${resolved}`)
    return buffer
  } finally {
    await handle.close()
  }
}

async function acquireLock(lockPath) {
  const deadline = Date.now() + LOCK_TIMEOUT_MS
  for (;;) {
    try {
      const handle = await fs.open(lockPath, 'wx', 0o600)
      try {
        await handle.writeFile(`${process.pid}:${randomUUID()}\n`)
      } finally {
        await handle.close()
      }
      return async () => {
        try {
          await fs.unlink(lockPath)
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
        }
      }
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const stat = await fs.lstat(lockPath).catch(err => {
        if (err.code === 'ENOENT') return null
        throw err
      })
      if (stat === null) continue
      if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1) {
        throw fail('E_SWITCH_UNSAFE_FILE', `锁路径不是普通文件：${lockPath}`)
      }
      if (Date.now() >= deadline) throw fail('E_SWITCH_BUSY', '插件开关持久化锁被占用，未写入。')
      await new Promise(resolve => setTimeout(resolve, 20))
    }
  }
}

async function replaceFileVerified(target, buffer, expectedRaw) {
  const parent = path.dirname(target)
  await ensureDirSafe(parent)
  const current = await readSafeFile(target, { missingOk: true })
  if (!sameBytes(current, expectedRaw)) {
    throw fail('E_SWITCH_CONCURRENT', '目标文件在写入前被并发修改，未覆盖。')
  }
  if (current !== null) {
    let stat
    try {
      stat = await fs.lstat(target)
    } catch (error) {
      throw fail('E_SWITCH_CONCURRENT', '目标文件在写入前消失，未覆盖。', error)
    }
    if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1) {
      throw fail('E_SWITCH_UNSAFE_FILE', `目标不是普通文件：${target}`)
    }
    const real = await fs.realpath(target)
    if (!samePath(real, target)) throw fail('E_SWITCH_UNSAFE_FILE', `目标路径经过链接：${target}`)
  }
  const tmp = path.join(parent, `.${path.basename(target)}.tmp-${randomUUID()}`)
  let handle
  try {
    handle = await fs.open(tmp, 'wx', 0o600)
    await handle.writeFile(buffer)
    await handle.sync().catch(() => {})
    await handle.close()
    handle = null
    await fs.rename(tmp, target)
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    await fs.unlink(tmp).catch(() => {})
    throw error
  }
}

function assertChangeShape(sessionId, options) {
  assertSessionId(sessionId)
  assertPlainOptions(options, CHANGE_KEYS, 'change options')
  const { scope, action, plugin } = options
  if (!SCOPES.has(scope)) throw fail('E_SWITCH_INVALID', `不支持的 scope：${String(scope)}`)
  if (!ACTIONS.has(action)) throw fail('E_SWITCH_INVALID', `不支持的 action：${String(action)}`)
  if (typeof plugin !== 'string' || !WHITELIST.has(plugin)) {
    throw fail('E_SWITCH_UNKNOWN_PLUGIN', `未知或非白名单插件 id：${String(plugin)}`)
  }
  if (LOCKED.has(plugin)) {
    throw fail('E_SWITCH_LOCKED', `安全锁定组件 ${plugin} 不可开关，明确拒绝。`)
  }
  return { scope, action, plugin }
}

function computeLayerChange(layer, action, plugin, undoStack) {
  const had = hasOwn(layer, plugin)
  const value = had ? layer[plugin] : undefined
  if (action === 'undo') {
    if (undoStack.length === 0) throw fail('E_SWITCH_NO_UNDO', `插件 ${plugin} 在该作用域没有可撤销的修改。`)
    const entry = undoStack[undoStack.length - 1]
    const next = { ...layer }
    if (entry.before.had) next[plugin] = entry.before.value
    else delete next[plugin]
    return { next, changed: true, undo: true, entry }
  }
  if (action === 'reset') {
    if (!had) return { next: layer, changed: false }
    const next = { ...layer }
    delete next[plugin]
    return {
      next,
      changed: true,
      push: { before: { had: true, value }, after: { had: false } },
    }
  }
  const desired = action === 'enable'
  if (had && value === desired) return { next: layer, changed: false }
  const next = { ...layer }
  next[plugin] = desired
  return {
    next,
    changed: true,
    push: {
      before: had ? { had: true, value } : { had: false },
      after: { had: true, value: desired },
    },
  }
}

function assertUndoMatches(entry, layer, plugin) {
  const had = hasOwn(layer, plugin)
  const value = had ? layer[plugin] : undefined
  if (entry.after.had !== had || (entry.after.had && entry.after.value !== value)) {
    throw fail('E_SWITCH_CONCURRENT', `并发修改导致 ${plugin} 的撤销基准不一致，未写入。`)
  }
}

/**
 * 创建独立的插件逻辑开关控制器。
 * @param {{root:string, installed:string[], initial:Record<string,boolean>, defaultsPath?:string}} options
 * @returns {Promise<object>} controller
 */
export async function createSwitches(options) {
  assertPlainOptions(options, OPTION_KEYS, 'createSwitches options')
  const root = await validateRoot(options.root)
  const installedList = validateInstalled(options.installed)
  const initial = validateInitial(options.initial)
  let defaultsPath = null
  if (hasOwn(options, 'defaultsPath') && options.defaultsPath !== undefined) {
    defaultsPath = validateAbsolutePath(options.defaultsPath, 'defaultsPath')
  }

  const installedSet = new Set(installedList)
  const dataDir = path.join(root, '.autoresearch')
  const statePath = path.join(dataDir, 'plugin-switches.json')
  const lockPath = path.join(dataDir, 'plugin-switches.lock')
  if (defaultsPath !== null) {
    if (samePath(defaultsPath, statePath) || samePath(defaultsPath, lockPath)) {
      throw fail('E_SWITCH_UNSAFE_FILE', 'defaultsPath 不能指向工作区插件开关状态或锁文件。')
    }
  }
  const defaultsLockPath = defaultsPath === null
    ? null
    : path.join(path.dirname(defaultsPath), `.${path.basename(defaultsPath)}.plugin-switches.lock`)

  await assertExistingDirectorySafe(dataDir, '工作区状态目录')

  let frozenDefaults = {}
  let workspaceOverrides = {}
  let defaultsTemplate = null
  let workspaceStateObserved = false
  let defaultsStateObserved = false
  const previousRaw = await readSafeFile(statePath, { missingOk: true })
  if (previousRaw !== null) {
    const parsed = parseWorkspaceState(previousRaw)
    frozenDefaults = parsed.frozenDefaults
    workspaceOverrides = parsed.workspace
    workspaceStateObserved = true
  } else if (defaultsPath !== null) {
    // 新建工作区：显式默认模板在此取一次并冻结写入工作区独立状态；
    // 已存在工作区不会再次读取模板，因此之后改模板不影响它。
    const templateRaw = await readSafeFile(defaultsPath, { missingOk: true })
    if (templateRaw !== null) {
      frozenDefaults = parseDefaultsBuffer(templateRaw, '默认值模板')
      defaultsStateObserved = true
    }
    defaultsTemplate = { ...frozenDefaults }
    await ensureDirSafe(dataDir)
    const release = await acquireLock(lockPath)
    try {
      const raw = await readSafeFile(statePath, { missingOk: true })
      if (raw !== null) {
        const parsed = parseWorkspaceState(raw)
        frozenDefaults = parsed.frozenDefaults
        workspaceOverrides = parsed.workspace
      } else {
        const buffer = Buffer.from(serializeWorkspaceState(frozenDefaults, workspaceOverrides), 'utf8')
        await replaceFileVerified(statePath, buffer, null)
      }
      workspaceStateObserved = true
    } finally {
      await release()
    }
  }

  let disposed = false
  const sessions = new Map()
  const workspaceUndo = new Map()
  const defaultsUndo = new Map()
  const listeners = new Set()
  let tail = Promise.resolve()

  function serialize(task) {
    const run = tail.then(task, task)
    tail = run.then(() => {}, () => {})
    return run
  }

  function sessionOverridesOf(sessionId) {
    return sessions.get(sessionId)?.overrides ?? {}
  }

  function computeState(sessionId) {
    const sessionOverrides = sessionOverridesOf(sessionId)
    const resolved = {}
    for (const id of EFFECTIVE_ORDER) {
      const installed = installedSet.has(id)
      const locked = LOCKED.has(id)
      const layers = {
        session: hasOwn(sessionOverrides, id) ? sessionOverrides[id] : null,
        workspace: hasOwn(workspaceOverrides, id) ? workspaceOverrides[id] : null,
        defaults: hasOwn(frozenDefaults, id) ? frozenDefaults[id] : null,
        baseline: initial[id] === true,
      }
      let configured
      let source
      if (locked) {
        configured = layers.baseline
        source = 'install-baseline'
      } else if (layers.session !== null) {
        configured = layers.session
        source = 'session'
      } else if (layers.workspace !== null) {
        configured = layers.workspace
        source = 'workspace'
      } else if (layers.defaults !== null) {
        configured = layers.defaults
        source = 'frozen-defaults'
      } else {
        configured = layers.baseline
        source = 'install-baseline'
      }

      let effective
      let reason
      let reasonText
      let blockedBy = []
      if (!installed) {
        effective = false
        reason = 'not-installed'
        reasonText = '未安装（不在可用组件列表中），不可生效。'
      } else if (locked) {
        effective = configured
        reason = 'locked'
        reasonText = LOCK_REASONS[id]
      } else if (!configured) {
        effective = false
        reason = `disabled-by-${source}`
        reasonText = `在 ${source} 层配置为关闭，未生效。`
      } else {
        const unmet = (DEPENDENCIES[id] ?? []).filter(dep => resolved[dep]?.effective !== true)
        if (unmet.length > 0) {
          effective = false
          blockedBy = unmet
          reason = `dependency-disabled:${unmet.join(',')}`
          reasonText = `依赖未生效：${unmet.join('、')}。`
        } else {
          effective = true
          reason = 'enabled'
          reasonText = '已生效。'
        }
      }

      const notice = COMPONENT_NOTICES[id] ?? ''
      resolved[id] = {
        id,
        installed,
        loaded: installed,
        configured,
        effective,
        enabled: effective,
        reason,
        reasonText,
        locked,
        switchable: !locked,
        restricted: locked || !installed,
        cannotDisable: locked,
        canEnable: !locked && installed,
        canDisable: !locked && installed,
        source,
        layers,
        dependencies: [...(DEPENDENCIES[id] ?? [])],
        blockedBy,
        notice,
        warnings: notice ? [notice] : [],
      }
    }
    return resolved
  }

  function buildStatus(sessionId) {
    const components = computeState(sessionId)
    const effective = {}
    const configured = {}
    for (const id of PLUGIN_IDS) {
      effective[id] = components[id].effective
      configured[id] = components[id].configured
    }
    return {
      schema: STATUS_SCHEMA,
      sessionId,
      root,
      disposed: false,
      installed: [...installedList],
      loaded: [...installedList],
      supported: [...SWITCHABLE_IDS],
      switchable: [...SWITCHABLE_IDS],
      locked: [...LOCKED_IDS],
      defaultsPath: defaultsPath ?? null,
      persistence: {
        session: 'memory',
        workspace: 'workspace-file',
        workspaceFile: statePath,
        workspaceLock: lockPath,
        defaults: defaultsPath === null ? 'disabled-no-explicit-path' : 'explicit-template',
        defaultsTemplate: defaultsPath ?? null,
        note: defaultsPath === null
          ? '未提供 defaultsPath：不读写任何真实配置；defaults 作用域修改会被拒绝。'
          : '默认值模板只在新建工作区建立时冻结一次；已存在工作区不受之后模板修改影响。',
      },
      defaultsFrozen: orderedMap(frozenDefaults),
      defaultsTemplate: defaultsTemplate === null ? null : orderedMap(defaultsTemplate),
      workspaceOverrides: orderedMap(workspaceOverrides),
      components,
      plugins: components,
      effective,
      configured,
    }
  }

  function notify(sessionId, scope, action, plugin) {
    if (listeners.size === 0) return
    const event = { type: 'change', sessionId, scope, action, plugin, state: buildStatus(sessionId) }
    for (const listener of [...listeners]) {
      try {
        listener(event)
      } catch {
        // 监听器异常不得破坏已完成的开关状态。
      }
    }
  }

  async function changeWorkspace(sessionId, action, plugin) {
    await ensureDirSafe(dataDir)
    const release = await acquireLock(lockPath)
    try {
      const raw = await readSafeFile(statePath, { missingOk: true })
      if (raw === null && workspaceStateObserved) {
        throw fail('E_SWITCH_CONCURRENT', '工作区状态文件在外部消失，拒绝无声重置。')
      }
      let diskState
      if (raw === null) {
        diskState = { frozenDefaults: { ...frozenDefaults }, workspace: { ...workspaceOverrides } }
      } else {
        diskState = parseWorkspaceState(raw)
      }
      const stack = workspaceUndo.get(plugin) ?? []
      if (action === 'undo' && stack.length > 0) assertUndoMatches(stack[stack.length - 1], diskState.workspace, plugin)
      const plan = computeLayerChange(diskState.workspace, action, plugin, stack)
      if (!plan.changed) {
        frozenDefaults = diskState.frozenDefaults
        workspaceOverrides = diskState.workspace
        if (raw !== null) workspaceStateObserved = true
        return
      }
      const buffer = Buffer.from(serializeWorkspaceState(diskState.frozenDefaults, plan.next), 'utf8')
      await replaceFileVerified(statePath, buffer, raw)
      frozenDefaults = diskState.frozenDefaults
      workspaceOverrides = plan.next
      workspaceStateObserved = true
      if (action === 'undo') stack.pop()
      else if (plan.push) stack.push(plan.push)
      workspaceUndo.set(plugin, stack)
    } finally {
      await release()
    }
  }

  async function changeDefaults(sessionId, action, plugin) {
    if (defaultsPath === null) {
      throw fail('E_SWITCH_DEFAULTS_UNAVAILABLE', '未提供显式 defaultsPath，拒绝修改未来新建工作区的默认值。')
    }
    const parent = path.dirname(defaultsPath)
    await ensureDirSafe(parent)
    const release = await acquireLock(defaultsLockPath)
    try {
      const raw = await readSafeFile(defaultsPath, { missingOk: true })
      if (raw === null && defaultsStateObserved) {
        throw fail('E_SWITCH_CONCURRENT', '默认值模板在外部消失，拒绝无声重置。')
      }
      const diskTemplate = raw === null ? {} : parseDefaultsBuffer(raw, '默认值模板')
      const stack = defaultsUndo.get(plugin) ?? []
      if (action === 'undo' && stack.length > 0) assertUndoMatches(stack[stack.length - 1], diskTemplate, plugin)
      const plan = computeLayerChange(diskTemplate, action, plugin, stack)
      if (!plan.changed) {
        defaultsTemplate = { ...diskTemplate }
        if (raw !== null) defaultsStateObserved = true
        return
      }
      const buffer = Buffer.from(JSON.stringify(orderedMap(plan.next), null, 2) + '\n', 'utf8')
      await replaceFileVerified(defaultsPath, buffer, raw)
      defaultsTemplate = { ...plan.next }
      defaultsStateObserved = true
      if (action === 'undo') stack.pop()
      else if (plan.push) stack.push(plan.push)
      defaultsUndo.set(plugin, stack)
    } finally {
      await release()
    }
  }

  const controller = {
    enabled(id, sessionId) {
      if (disposed) return false
      if (typeof id !== 'string' || !WHITELIST.has(id)) return false
      if (!validSessionId(sessionId)) return false
      return computeState(sessionId)[id]?.effective === true
    },

    status(sessionId) {
      if (disposed) throw fail('E_SWITCH_DISPOSED', '插件开关控制器已释放。')
      assertSessionId(sessionId)
      return buildStatus(sessionId)
    },

    change(sessionId, options) {
      return serialize(async () => {
        if (disposed) throw fail('E_SWITCH_DISPOSED', '插件开关控制器已释放。')
        const { scope, action, plugin } = assertChangeShape(sessionId, options)
        if (scope === 'defaults' && defaultsPath === null) {
          throw fail('E_SWITCH_DEFAULTS_UNAVAILABLE', '未提供显式 defaultsPath，拒绝修改未来新建工作区的默认值。')
        }
        if (action === 'enable' && !installedSet.has(plugin)) {
          throw fail('E_SWITCH_NOT_INSTALLED', `组件未安装，不能启用：${plugin}`)
        }
        if (scope === 'session') {
          const existing = sessions.get(sessionId)
          const overrides = existing?.overrides ?? {}
          const stack = existing?.undo.get(plugin) ?? []
          if (action === 'undo' && stack.length > 0) assertUndoMatches(stack[stack.length - 1], overrides, plugin)
          const plan = computeLayerChange(overrides, action, plugin, stack)
          if (!plan.changed) return buildStatus(sessionId)
          if (action === 'undo') stack.pop()
          else if (plan.push) stack.push(plan.push)
          const nextUndo = existing?.undo ?? new Map()
          nextUndo.set(plugin, stack)
          sessions.set(sessionId, { overrides: plan.next, undo: nextUndo })
        } else if (scope === 'workspace') {
          await changeWorkspace(sessionId, action, plugin)
        } else {
          await changeDefaults(sessionId, action, plugin)
        }
        notify(sessionId, scope, action, plugin)
        return buildStatus(sessionId)
      })
    },

    drop(sessionId) {
      if (disposed) throw fail('E_SWITCH_DISPOSED', '插件开关控制器已释放。')
      assertSessionId(sessionId)
      const existed = sessions.delete(sessionId)
      if (existed) {
        const event = { type: 'drop', sessionId, scope: 'session', action: 'drop', plugin: null, state: buildStatus(sessionId) }
        for (const listener of [...listeners]) {
          try {
            listener(event)
          } catch {
            // 同上。
          }
        }
      }
      return existed
    },

    dispose() {
      if (disposed) return
      disposed = true
      sessions.clear()
      workspaceUndo.clear()
      defaultsUndo.clear()
      listeners.clear()
    },

    onChange(listener) {
      if (disposed) throw fail('E_SWITCH_DISPOSED', '插件开关控制器已释放。')
      if (typeof listener !== 'function') throw fail('E_SWITCH_INVALID', 'onChange 需要函数监听器。')
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }

  return controller
}

export default createSwitches
