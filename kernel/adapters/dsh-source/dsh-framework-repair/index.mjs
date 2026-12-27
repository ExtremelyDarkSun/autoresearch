// GENERATED-BY: session-<redacted> 的修复实现子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。宿主接线：`ctx.provide('frameworkRepair', …)` 服务 + 根会话工具 `framework_repair`
//   （action=submit/status/retry_result）；派工走公开子会话池（复用 install/dsh-goal-observer/continuable.mjs 的
//   startContinuable/sendMessage/park/restore），安装时把池字节冻结进本插件 release（与 plan-author 同做法）。
//   修复 child 使用**显式**沙箱模式（默认 workspace-write，可用 repairSandboxMode 提高/降低），
//   ⛔ 不改观察者/审阅 child 的默认只读（continuable.mjs 默认仍是 read-only + 只读断言）。
//   证据核验全部在 core.mjs：真实 tool/call + 配对 tool/result、退出码、磁盘 sha256、父会话复试工具结果。
// PURPOSE: 框架遇阻（工具缺口/框架缺陷）时，由主 agent 提交原操作与错误，派一个**真实独立子会话**先搜现有实现
//          再复用或实现并跑测试，结构化回传；测试通过且证据核验后状态只到「等待主 agent 复试」；
//          主 agent 用原失败操作复试成功（带真实工具结果证据）才写 recovered；复试失败把新证据交回同一 child。
// ORIGIN: AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.6；宿主 packagages/subagent/subagent/src/{types,index,continuation}.ts；
//         profile 解析/defineTool/池复用照 install/dsh-plan-author/index.mjs 的既有做法。
// ⛔ 不改 profile、不动专题、不改框架预期文档、不连远端、不新增独立高风险入口；被拒/无证据一律如实报，不虚报成功。
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import {
  REPAIR_STATUS,
  VERSION,
  assertSameOperation,
  buildRepairPrompt,
  canDispatch,
  evaluateReply,
  eventsAfterSeq,
  exactText,
  lastEventSeq,
  normalizeSubmit,
  parseReply,
  reduceReply,
  reduceRetry,
  requestIdOf,
  statusText,
} from './core.mjs'

export const name = 'framework-repair'
/** 需要宿主服务：agents（注册表/根会话判定）、subagents（公开续接 API）、tools（挂工具）。 */
export const inject = ['agents', 'subagents', 'tools']
/** 模型工具名：主 agent 只认这一个入口。 */
export const TOOL = 'framework_repair'
/** 修复子会话默认白名单：读写文件、跑命令、缺口/自修设施。 */
export const REPAIR_TOOLS = Object.freeze([
  'read', 'glob', 'grep', 'write', 'edit', 'pwsh', 'bash',
  'job_output', 'job_kill',
  'self_repair', 'tool_catalog_gap', 'tool_catalog_scaffold',
])
/** 续接池候选：release 内冻结的副本优先（安装器会拷进来），其次仓库里的观察者池。 */
const POOL_CANDIDATES = Object.freeze(['./continuable.mjs', '../dsh-goal-observer/continuable.mjs'])
/** 状态文件 schema 版本（改结构时递增）。 */
export const STATE_SCHEMA_VERSION = 1

function frameworkError(code, message, extra = {}) {
  const error = new Error(message)
  error.code = code
  Object.assign(error, extra)
  return error
}

/** profile 目录：config.profileDir > profileContext.patchPath 的目录 > DSH_PROFILE_DIR。 */
export function resolveProfileDir(ctx, explicit) {
  if (typeof explicit === 'string' && explicit !== '') {
    if (!path.isAbsolute(explicit)) throw new Error('framework-repair 的 profileDir 必须是绝对路径。')
    return explicit
  }
  const patchPath = ctx?.get?.('profileContext')?.patchPath
  if (typeof patchPath === 'string' && patchPath !== '') {
    const dir = path.dirname(patchPath)
    if (path.isAbsolute(dir)) return dir
  }
  const env = process.env.DSH_PROFILE_DIR
  if (typeof env === 'string' && env !== '') return env
  throw new Error('framework-repair 无法确定 profile 目录：config.profileDir / profileContext.patchPath / DSH_PROFILE_DIR 均缺失。')
}

async function loadTools(profileDir) {
  const require = createRequire(path.join(profileDir, 'package.json'))
  return import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href)
}

async function resolvePoolModule() {
  const reasons = []
  for (const specifier of POOL_CANDIDATES) {
    try {
      const url = new URL(specifier, import.meta.url)
      const module = await import(url.href)
      if (typeof module.createContinuationPool !== 'function') { reasons.push(`${specifier}: 没有导出 createContinuationPool`); continue }
      return { module, source: specifier }
    } catch (error) {
      reasons.push(`${specifier}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  throw new Error(`framework-repair 找不到可用的续接池实现（${reasons.join('；')}）。`)
}

/** 路径是否在根内（Windows 忽略大小写）。 */
export function withinRoot(root, candidate) {
  if (typeof candidate !== 'string' || candidate === '') return false
  const norm = value => path.resolve(value).replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '')
  const base = norm(root)
  const target = norm(candidate)
  return target === base || target.startsWith(base + '/')
}

const shaFile = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

/**
 * 项目内文件核验：相对路径原样解析，拒绝绝对路径/逃出项目根/非文件。
 * @param {string} projectRoot - 项目根绝对路径。
 * @returns {(relativePath: string) => {exists: boolean, sha256?: string, size?: number, reason?: string}} statFile。
 */
export function makeStatFile(projectRoot) {
  return function statFile(relativePath) {
    const rel = exactText(relativePath)
    if (rel === '') return { exists: false, reason: '空路径' }
    if (path.isAbsolute(rel)) return { exists: false, reason: '拒绝绝对路径' }
    const target = path.resolve(projectRoot, rel)
    if (!withinRoot(projectRoot, target)) return { exists: false, reason: '路径逃出项目根' }
    try {
      const stat = fs.statSync(target)
      if (!stat.isFile()) return { exists: false, reason: '不是普通文件' }
      return { exists: true, sha256: shaFile(target), size: stat.size }
    } catch (error) {
      return { exists: false, reason: error?.code === 'ENOENT' ? '文件不存在' : String(error?.message ?? error) }
    }
  }
}

/**
 * 本部署真实可见的 global 工具名（宿主 `ctx.tools.schemas()` 不带 scope = 全局视图）。
 * ⛔ 返回 undefined 表示读不到（嵌入/夹具），调用方按「不筛选」处理；返回空集合表示确实一个都没有。
 * @param {object} ctx - Cordis 上下文。
 * @returns {Set<string>|undefined} 名字集合。
 */
export function listGlobalToolNames(ctx) {
  try {
    const tools = ctx?.tools
    if (!tools || typeof tools.schemas !== 'function') return undefined
    const schemas = tools.schemas()
    if (!Array.isArray(schemas)) return undefined
    return new Set(schemas.map(schema => schema?.name).filter(name => typeof name === 'string' && name !== ''))
  } catch {
    return undefined
  }
}

/**
 * 挂载修复闭环。
 * @param {object} ctx - Cordis 上下文。
 * @param {object} config - 配置：profileDir、projectRoot（必填）、stateDir、repairSandboxMode、repairTools、timeoutMs。
 * @param {object} [dependencies] - 测试注入：defineTool / poolModule / createPool / sdk / statFile。
 * @returns {Promise<void>}
 */
export async function apply(ctx, config = {}, dependencies = {}) {
  if (config.enabled === false) return
  if (typeof config.projectRoot !== 'string' || !path.isAbsolute(config.projectRoot)) {
    throw new Error('framework-repair 需要绝对路径 config.projectRoot（只在这个项目根内挂工具）。')
  }
  const projectRoot = await fsp.realpath(config.projectRoot)
  const profileDir = resolveProfileDir(ctx, config.profileDir)
  const stateDir = typeof config.stateDir === 'string' && config.stateDir !== ''
    ? path.resolve(config.stateDir)
    : path.join(profileDir, '.plugin-manager', 'state', 'framework-repair', createHash('sha256').update(projectRoot.replaceAll('\\', '/').toLowerCase()).digest('hex').slice(0, 16))
  await fsp.mkdir(stateDir, { recursive: true })
  const statFile = dependencies.statFile ?? makeStatFile(projectRoot)
  const timeoutMs = Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 900000
  const repairTools = Array.isArray(config.repairTools) && config.repairTools.length > 0 ? config.repairTools : [...REPAIR_TOOLS]
  // 2026-12-02（真实 Host 二次定位，已读 dsh packages/core/tools/lib/index.js:2959-2985）：
  //   · 全局 `ctx.tools.schemas()` 看不到 agent plane / preset 继承的工具 ⇒ 在 apply（无 scope）阶段算 allow 必然为空；
  //   · `tools.restrict()` 的真实契约是 `view(scope).restrictableNames`（global + ancestors，不含 own layer）。
  // ⇒ 允许名单必须在**真实 child 的 agent/created** 里按 `agent.ctx.tools.view(agent).restrictableNames` 求交，
  //   再把同一份有效 allow 交给 restrict/guard/视图/模型请求（由共享池的 resolveAllow 统一提供）。
  // ⛔ 不在 apply 阶段宣判缺能力；⛔ 不伪造不存在的工具名（Windows 没有 bash 就不造 bash）。
  const restrictableNamesOf = (agent) => {
    try {
      const tools = agent?.ctx?.tools
      if (!tools || typeof tools.view !== 'function') return undefined
      const names = tools.view(agent)?.restrictableNames
      if (names === undefined || names === null || typeof names[Symbol.iterator] !== 'function') return undefined
      return new Set(names)
    } catch {
      return undefined
    }
  }
  /**
   * 修复 child 的有效工具白名单：按真实 child 的 restrictableNames 求交，并实核读/改/测能力。
   * 由共享池在 agent/created 里、restrict 之前调用；求不出或缺能力就抛（本轮派工 blocked）。
   * @param {object} agent - 真实 child agent（或 start 阶段的父 agent）。
   * @returns {string[]} 有效 allow。
   */
  const repairAllowFor = (agent) => {
    const injected = dependencies.availableTools
    const known = restrictableNamesOf(agent) ?? (injected !== undefined ? injected : listGlobalToolNames(ctx))
    const allow = known === undefined ? [...repairTools] : repairTools.filter(name => known.has(name))
    const dropped = repairTools.filter(name => !allow.includes(name))
    const missing = []
    if (!allow.includes('read')) missing.push('read')
    if (!allow.includes('write') && !allow.includes('edit')) missing.push('write/edit')
    if (!allow.includes('pwsh') && !allow.includes('bash')) missing.push('pwsh/bash')
    if (missing.length > 0) {
      throw frameworkError('FR_TOOL_UNAVAILABLE',
        `修复子会话缺少本部署必备工具：${missing.join(' / ')}。`
        + `（有效 allow：${allow.join(', ') || '(无)'}；被过滤：${dropped.join(', ') || '(无)'}）`
        + '⛔ 不伪造不存在的工具名，也不静默降级成不能读/改/测的子会话。')
    }
    return allow
  }
  // 修复 child 需要写权限：显式模式，默认 workspace-write；要让它用 self_repair.apply 需 danger-full-access（由部署配置显式给）。
  const sandboxMode = config.repairSandboxMode === 'danger-full-access' ? 'danger-full-access' : 'workspace-write'
  const resolved = dependencies.poolModule !== undefined
    ? { module: dependencies.poolModule, source: '(injected)' }
    : await resolvePoolModule()
  const sdk = dependencies.sdk ?? (await resolved.module.loadContinuationSdk(profileDir))
  const pool = dependencies.createPool !== undefined
    ? await dependencies.createPool({ resolved, sdk, allow: repairTools, resolveAllow: repairAllowFor })
    : await resolved.module.createContinuationPool(ctx, {
      profileDir,
      sdk,
      allow: repairTools,
      // 有 resolveAllow 的池：start 用父 agent 求一次、child 创建时用真实 child 再求一次，restrict/guard/视图全用同一份。
      resolveAllow: repairAllowFor,
      label: '框架修复（独立子会话：先搜现有实现再改并跑测试）',
      adoptOnParentChange: true,
      detachOnParentGone: true,
      maxTurns: Number.POSITIVE_INFINITY,
      maxHistoryChars: Number.POSITIVE_INFINITY,
      sandboxMode,
      requireReadOnly: false,
    })

  const safeDiagnostic = async (kind, data = {}) => {
    try {
      await fsp.appendFile(path.join(stateDir, 'events.jsonl'), JSON.stringify({ at: new Date().toISOString(), kind, ...data }) + '\n')
    } catch { /* 诊断失败不影响业务 */ }
  }
  const fileOf = requestId => path.join(stateDir, `${requestId}.json`)
  async function loadRecord(requestId) {
    if (typeof requestId !== 'string' || !/^fr-[a-f0-9]{12}$/.test(requestId)) throw frameworkError('FR_REQUEST_ID', `requestId 形状不对（${String(requestId)}）。`)
    try {
      return JSON.parse(await fsp.readFile(fileOf(requestId), 'utf8'))
    } catch (error) {
      if (error?.code === 'ENOENT') return undefined
      throw frameworkError('FR_STATE_READ', `读不到案件 ${requestId}：${error?.message ?? error}`)
    }
  }
  async function saveRecord(record) {
    const file = fileOf(record.requestId)
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
    await fsp.writeFile(tmp, JSON.stringify(record, null, 2))
    try { await fsp.rename(tmp, file) } catch (error) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw error }
  }
  let disposed = false
  const instanceId = randomUUID()
  const running = new Set()
  const publicView = record => ({
    requestId: record.requestId, status: record.status, scope: record.scope, capability: record.capability,
    childId: record.childId ?? null, attempt: record.attempt ?? 0,
    original: { operation: record.original?.operation, continueAt: record.original?.continueAt ?? '' },
    lastIssues: record.lastIssues ?? [], lastError: record.lastError ?? null,
    route: record.route ?? '', allow: record.allow ?? [],
    replies: record.replies ?? [], retries: record.retries ?? [],
    updatedAt: record.updatedAt, text: statusText(record),
  })

  /**
   * 派工失败的记录推进：⛔ 不再是 dispatched/「已派出」，一律 blocked 并写清未完成。
   * 保留池给的 error.sessionId / error.dispose：已确认停止（ok）或未物化（dropped）⇒ 清「派工中」标记，
   * 下一轮可按 childId 收养/restore 继续同一 child（不永久卡 FR_DISPATCH_IN_FLIGHT）；未确认 ⇒ 保留 childId 交给池墓碑闸门。
   * @param {object} record - 旧记录。
   * @param {unknown} error - 池抛出的错误（带 sessionId/dispose/reason）。
   * @param {string} stage - 失败阶段（首次派工/续接/复试失败后续修）。
   * @returns {object} 新记录。
   */
  function dispatchFailure(record, error, stage) {
    const at = new Date().toISOString()
    const info = {
      at, stage,
      message: String(error?.message ?? error),
      code: String(error?.code ?? error?.type ?? ''),
      sessionId: typeof error?.sessionId === 'string' ? error.sessionId : '',
      dispose: typeof error?.dispose === 'string' ? error.dispose : '',
      reason: typeof error?.reason === 'string' ? error.reason : '',
    }
    const failed = {
      ...record,
      status: REPAIR_STATUS.BLOCKED,
      lastIssues: [`${stage}失败（未完成）：${info.message}`
        + (info.sessionId !== '' ? `；child=${info.sessionId}` : '')
        + (info.dispose !== '' ? `；池的停止状态=${info.dispose}` : '')],
      lastError: info,
      updatedAt: at,
    }
    if (info.sessionId !== '') failed.childId = info.sessionId
    // 'ok'=已确认停止，'dropped'=从未物化：都可以按 childId（或全新）继续，不需要人工解除派工中标记。
    if (info.dispose === 'ok' || info.dispose === 'dropped') delete failed.dispatchStarted
    return failed
  }

  /** 同一 requestId 的派工串行（同一 child，不并发派第二个）。 */
  async function withLock(requestId, fn) {
    if (running.has(requestId)) throw frameworkError('FR_BUSY', `案件 ${requestId} 正有一轮修复在跑：等它返回再操作（⛔ 不并发派第二个修复子会话）。`)
    running.add(requestId)
    try { return await fn() } finally { running.delete(requestId) }
  }

  /**
   * 复用/恢复既有 child 身份（⛔ 不把盘上 dispatched 当成可安全重新派工）。
   * 盘面有 childId ⇒ 必须在本实例池里收养或 restore 成功；恢复不了就拒绝派新 child（不换人、不冒充）。
   * @param {object} record - 案件记录。
   * @returns {Promise<void>}
   */
  async function ensureIdentity(record) {
    const key = `repair:${record.requestId}`
    const adopted = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
    if (record.childId !== undefined && record.childId !== '') {
      if (adopted !== undefined && adopted.id === record.childId) return
      if (adopted !== undefined && adopted.id !== record.childId) {
        throw frameworkError('FR_CHILD_CONFLICT', `案件 ${record.requestId} 盘面 childId=${record.childId}，但本实例池里是 ${adopted.id}：拒绝静默替换身份。`)
      }
      if (typeof pool.restore !== 'function') {
        throw frameworkError('FR_RESTORE_REQUIRED', `案件 ${record.requestId} 已有 childId=${record.childId}，但当前续接池没有 restore：⛔ 不新建子会话冒充续接。`)
      }
      const restored = pool.restore(key, {
        childId: record.childId,
        turns: Number.isSafeInteger(record.turns) ? record.turns : 0,
        historyChars: Number.isSafeInteger(record.historyChars) ? record.historyChars : 0,
        // route 必须是**上次真实 run 用的路由**（池里 `route = JSON.stringify(agentOptions)`；本插件不传 agentOptions ⇒ '{}'）。
        // 传 '' 会与真实路由不等，run 时被判换代 ⇒ 静默换 child（读码发现；真实 Host 只实测了 restrict 失败，尚未实测这条）。
        route: typeof record.route === 'string' && record.route !== '' ? record.route : JSON.stringify({}),
      })
      if (restored?.restored !== true) {
        throw frameworkError('FR_RESTORE_REQUIRED', `案件 ${record.requestId} 的修复子会话 ${record.childId} 没能恢复（${restored?.reason ?? 'unknown'}）：⛔ 不新建冒充续接；请先确认旧 child 已停（池墓碑机制）再显式处理。`)
      }
      await safeDiagnostic('identity-restored', { requestId: record.requestId, childId: record.childId })
      return
    }
    // 没物化身份但盘面已记「这一轮派过」：另一实例可能正在跑 ⇒ 不当成安全重派（防并行孤儿）。
    if (record.dispatchStarted !== undefined) {
      throw frameworkError('FR_DISPATCH_IN_FLIGHT', `案件 ${record.requestId} 上一轮派工没有物化身份（${record.dispatchStarted.at}，实例 ${record.dispatchStarted.instanceId}）：⛔ 不自动重派，先确认没有在跑的修复 child。`)
    }
  }

  /**
   * 派一轮修复（fresh 走 startContinuable，续接/复试失败续修走 sendMessage；由池按 key 决定）。
   * @param {object} record - 案件记录（会被更新并落盘）。
   * @param {object} parent - 调用方 root agent（精确活实例）。
   * @param {object} [retry] - 复试失败续修的上下文。
   * @returns {Promise<object>} 更新后的记录。
   */
  async function dispatchRound(record, parent, retry) {
    await ensureIdentity(record)
    record.dispatchStarted = { at: new Date().toISOString(), instanceId }
    await saveRecord(record)
    const key = `repair:${record.requestId}`
    let prompt = buildRepairPrompt(record, { retry })
    const run = await pool.run({
      parent, key, prompt, timeoutMs,
      beforeTurn: ({ fresh }) => {
        prompt = buildRepairPrompt(record, { fresh, retry, attempt: record.attempt })
        return prompt
      },
    })
    record.childId = run.sessionId
    record.promptSha = createHash('sha256').update(prompt).digest('hex')
    // 保存池里**真实身份字段**（尤其 route = JSON.stringify(agentOptions)），重载 restore 时按它恢复；
    // ⛔ 不写 route:''，那会让重载后的 run 判成换代并换 child（读码发现；尚未实测）。
    const identity = pool.entries?.get?.(key) ?? pool.durable?.get?.(key) ?? pool.probe?.(key)?.entry ?? {}
    record.route = typeof identity.route === 'string' ? identity.route : JSON.stringify({})
    record.turns = Number.isSafeInteger(identity.turns) ? identity.turns : (record.turns ?? 0)
    record.historyChars = Number.isSafeInteger(identity.historyChars) ? identity.historyChars : (record.historyChars ?? 0)
    record.allow = [...(pool.entries?.get?.(key)?.allow ?? pool.durable?.get?.(key)?.allow ?? repairTools)]
    const parsed = parseReply(run.output)
    if (!parsed.ok) {
      const evaluation = { status: REPAIR_STATUS.BLOCKED, issues: parsed.issues, evidence: { toolCalls: 0, searchToolCalls: 0 } }
      const next = reduceReply({ ...record, status: record.status === REPAIR_STATUS.DISPATCHED ? REPAIR_STATUS.DISPATCHED : record.status }, evaluation)
      next.status = REPAIR_STATUS.BLOCKED
      next.lastIssues = parsed.issues
      next.updatedAt = new Date().toISOString()
      await saveRecord(next)
      await safeDiagnostic('reply-invalid', { requestId: record.requestId, issues: parsed.issues })
      return next
    }
    const evaluation = evaluateReply({ reply: parsed.reply, events: run.events ?? [], statFile })
    const next = reduceReply(record, evaluation)
    // 本轮事件边界：⛔ 只核本次派工之后的事件（run.events 已是本轮切片），不复用上一轮成功测试。
    if (next.status === REPAIR_STATUS.READY) {
      // 复试只认 ready 之后发生的父会话工具结果：记下父会话游标，避免历史成功记录误证本轮恢复。
      next.parentSeqAtReady = lastEventSeq(parent.session?.ownEvents?.() ?? parent.session?.snapshotEvents?.() ?? [])
    }
    await saveRecord(next)
    await safeDiagnostic('reply-evaluated', {
      requestId: next.requestId, status: next.status, childId: next.childId,
      issues: next.lastIssues, tests: evaluation.evidence.tests, files: evaluation.evidence.files,
      searchToolCalls: evaluation.evidence.searchToolCalls,
    })
    return next
  }

  /**
   * 服务面：主 agent 提交/查询/复试。
   * ⛔ parent 必须是本进程注册表里的精确活 agent；变更动作不接受 id 字符串冒充。
   */
  function trustedParent(candidate) {
    if (candidate === null || typeof candidate !== 'object') throw frameworkError('FR_SCOPE', 'parent 必须是真实 agent 对象（⛔ 不接受 id 字符串）。')
    const live = ctx.agents?.get?.(candidate.id)
    if (live !== candidate) throw frameworkError('FR_SCOPE', 'parent 不是本进程注册表里的精确活 agent：拒绝。')
    return candidate
  }

  const api = {
    version: VERSION,
    TOOL,
    /**
     * 提交一个缺口。同 problemKey 复用同一 child；冲突（同 key 不同原操作）拒绝合并。
     * @param {{parent: object, input: object, wait?: boolean}} options - 调用参数。
     * @returns {Promise<object>} 结果摘要。
     */
    async submit({ parent, input, wait = true } = {}) {
      if (disposed) return { ok: false, code: 'FR_DISPOSED', text: '插件已释放，修复闭环不可用。' }
      const agent = trustedParent(parent)
      const request = normalizeSubmit(input ?? {})
      const requestId = requestIdOf(request.problemKey)
      const existing = await loadRecord(requestId)
      if (existing !== undefined) {
        assertSameOperation(existing, request)
        if (existing.status === REPAIR_STATUS.RECOVERED) {
          return { ok: true, dedupe: 'recovered', ...publicView(existing) }
        }
        if (running.has(requestId)) return { ok: true, dedupe: 'in-flight', ...publicView(existing) }
        if (existing.status === REPAIR_STATUS.READY) {
          // 已待复试：不重派，直接提醒主 agent 用原操作复试。
          return { ok: true, dedupe: 'awaiting-retry', ...publicView(existing) }
        }
        return await withLock(requestId, async () => {
          try {
            const next = await dispatchRound(existing, agent, existing.status === REPAIR_STATUS.RETRY_FAILED
              ? { operation: existing.original?.operation, output: existing.lastIssues?.join('；') ?? '' }
              : undefined)
            return { ok: true, dedupe: 'resumed', ...publicView(next) }
          } catch (error) {
            const failed = dispatchFailure(existing, error, '续接/派工')
            await saveRecord(failed).catch(() => {})
            await safeDiagnostic('resume-failed', { requestId, reason: error?.message ?? String(error), code: error?.code, dispose: failed.lastError?.dispose, sessionId: failed.lastError?.sessionId })
            return {
              ok: false, code: error?.code ?? 'FR_DISPATCH_FAILED', requestId, status: failed.status,
              childId: failed.childId ?? null, lastError: failed.lastError,
              text: `${failed.lastIssues.join('；')}（状态=blocked，未完成）`,
            }
          }
        })
      }
      const record = {
        schemaVersion: STATE_SCHEMA_VERSION,
        requestId,
        problemKey: request.problemKey,
        scope: request.scope,
        capability: request.capability,
        original: request.original,
        reuseHint: request.reuseHint,
        parentSessionId: agent.session?.id ?? '',
        status: REPAIR_STATUS.DISPATCHED,
        attempt: 0,
        childId: undefined,
        replies: [],
        retries: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      await saveRecord(record)
      await safeDiagnostic('case-created', { requestId, scope: request.scope, operation: request.original.operation })
      if (wait === false) {
        // 观察者故障路径用：先落盘并说明已派工，不要阻塞本轮 goal。
        // ⚠️ 后台派工失败也必须把盘面改成 blocked（不允许停在 dispatched 还像是「已派出」）。
        if (running.has(requestId)) return { ok: true, dedupe: 'in-flight', ...publicView(record) }
        void withLock(requestId, () => dispatchRound(record, agent)).then(
          next => safeDiagnostic('dispatch-settled', { requestId, status: next.status }),
          async error => {
            const failed = dispatchFailure(record, error, '派工')
            await saveRecord(failed).catch(() => {})
            await safeDiagnostic('dispatch-failed', {
              requestId, reason: error?.message ?? String(error), code: error?.code,
              dispose: failed.lastError?.dispose, sessionId: failed.lastError?.sessionId,
            })
          },
        )
        return { ok: true, dedupe: 'started', ...publicView(record) }
      }
      return await withLock(requestId, async () => {
        try {
          const next = await dispatchRound(record, agent)
          return { ok: true, dedupe: 'started', ...publicView(next) }
        } catch (error) {
          const failed = dispatchFailure(record, error, '派工')
          await saveRecord(failed).catch(() => {})
          await safeDiagnostic('dispatch-failed', { requestId, reason: error?.message ?? String(error), code: error?.code, dispose: failed.lastError?.dispose, sessionId: failed.lastError?.sessionId })
          return {
            ok: false, code: error?.code ?? 'FR_DISPATCH_FAILED', requestId, status: failed.status,
            childId: failed.childId ?? null, lastError: failed.lastError,
            text: `${failed.lastIssues.join('；')}（状态=blocked，未完成）`,
          }
        }
      })
    },
    /** 只读查询一个案件。 */
    async status({ parent, requestId } = {}) {
      trustedParent(parent)
      const record = await loadRecord(requestId)
      if (record === undefined) return { ok: false, code: 'FR_NOT_FOUND', text: `没有案件 ${String(requestId)}。` }
      return { ok: true, ...publicView(record) }
    },
    /** 主 agent 复试结果（recovered 只在这里产生，且必须带真实工具结果证据）。 */
    async retryResult({ parent, requestId, outcome, operation, output, evidence } = {}) {
      const agent = trustedParent(parent)
      const record = await loadRecord(requestId)
      if (record === undefined) return { ok: false, code: 'FR_NOT_FOUND', text: `没有案件 ${String(requestId)}。` }
      const session = agent.session
      const all = session?.ownEvents?.() ?? session?.snapshotEvents?.() ?? []
      // ⛔ 只认 ready 之后发生的工具结果：不让原操作的历史成功记录证明本轮恢复。
      const events = eventsAfterSeq(all, record.parentSeqAtReady ?? 0)
      const next = reduceRetry(record, { outcome, operation, output, evidence, events })
      await saveRecord(next)
      await safeDiagnostic('retry-recorded', {
        requestId, verdict: next.retryVerdict, status: next.status,
        operationMatched: next.retries?.at(-1)?.operationMatched, toolResultMatched: next.retries?.at(-1)?.toolResultMatched,
      })
      if (next.status === REPAIR_STATUS.RETRY_FAILED) {
        // 复试失败：新证据交回**同一个** child 继续修（不换人）。
        try {
          const fixed = await withLock(requestId, () => dispatchRound(next, agent, { operation: next.retries?.at(-1)?.operation, output: next.retries?.at(-1)?.output }))
          return { ok: true, verdict: 'retry-failed', ...publicView(fixed) }
        } catch (error) {
          return { ok: false, verdict: next.retryVerdict, code: error?.code ?? 'FR_DISPATCH_FAILED', requestId, text: `复试失败已记录，但续修派工失败：${error?.message ?? String(error)}` }
        }
      }
      return { ok: true, ...publicView(next), verdict: next.retryVerdict, reason: next.reason }
    },
    /** 列出本会话的案件（不含提示词全文）。 */
    async list({ parent, status: wanted } = {}) {
      const agent = parent === undefined ? undefined : trustedParent(parent)
      const names = (await fsp.readdir(stateDir).catch(() => [])).filter(name => /^fr-[a-f0-9]{12}\.json$/.test(name))
      const out = []
      for (const name of names) {
        try {
          const record = JSON.parse(await fsp.readFile(path.join(stateDir, name), 'utf8'))
          if (agent !== undefined && record.parentSessionId !== agent.session?.id) continue
          if (typeof wanted === 'string' && wanted !== '' && record.status !== wanted) continue
          out.push(publicView(record))
        } catch { /* 坏文件不阻断列表 */ }
      }
      return { ok: true, cases: out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) }
    },
  }

  ctx.provide('frameworkRepair', api)

  // ── 模型工具：根会话入口（子会话/其它会话一律拒绝，⛔ 不新增独立高风险入口） ──
  const defineTool = dependencies.defineTool ?? (await loadTools(profileDir)).defineTool
  const events = ['submit', 'status', 'retry_result']
  const disposeTool = ctx.tools.register(defineTool({
    name: TOOL,
    description: '框架遇阻后的可执行修复闭环：派一个真实独立子会话先搜仓库代码/工具/文档，复用优先，缺实现才改，跑测试并结构化回传。'
      + ' submit=提交原操作+错误+范围（同问题自动复用同一修复子会话）；status=查状态；retry_result=主 agent 用原失败操作复试后登记结果。'
      + ' 测试通过且证据核验后状态只到 ready-for-parent-retry（⛔ 不等于恢复）；只有 retry_result 带真实工具结果证据且原操作逐字匹配才 recovered。'
      + ' 失败/缺证据一律如实报，不虚报成功；不改 profile、不动专题、不连远端。',
    parameters: {
      action: { type: 'string', enum: events, required: true, description: 'submit / status / retry_result。' },
      request_id: { type: 'string', description: '案件 id（submit 可省略，返回里给出；status/retry_result 必填）。' },
      scope: { type: 'string', description: 'submit 必填：这次修复属于哪个框架/插件/工具范围。' },
      capability: { type: 'string', description: '缺口能力（如 eval_launch / framework-defect），用于缺口出口接线。' },
      original_operation: { type: 'string', description: 'submit 必填：原失败操作（命令或步骤），复试按它逐字匹配。' },
      error_output: { type: 'string', description: 'submit 必填：原失败输出原文片段。' },
      continue_at: { type: 'string', description: '原操作继续位置（命令/步骤）。' },
      version: { type: 'string', description: '运行版本（release/插件版本）。' },
      environment: { type: 'string', description: '环境信息（可选）。' },
      reuse_hint: { type: 'string', description: '已知可复用实现提示（可选）。' },
      problem_key: { type: 'string', description: '可选显式去重键；同 key 不同原操作会被拒绝合并。' },
      outcome: { type: 'string', enum: ['succeeded', 'failed'], description: 'retry_result 必填：主 agent 复试结果。' },
      operation: { type: 'string', description: 'retry_result 必填：实际复试用的原操作（必须与 submit 的原操作逐字相等）。' },
      output: { type: 'string', description: 'retry_result 必填：复试实际输出片段（必须出现在原操作的配对工具结果里）。' },
      evidence: { type: 'array', items: { type: 'string' }, description: '复试证据指针（路径/事件 id，可选）。' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    isConcurrencySafe: () => false,
    timeoutMs,
    async execute(args, exec) {
      const agent = exec.agent
      const header = agent?.session?.header
      if (header?.origin === 'subagent' || (Number.isSafeInteger(header?.delegationDepth) && header.delegationDepth > 0)) {
        throw frameworkError('FR_SCOPE', 'framework_repair 只允许根会话调用（子会话不许再派修复子会话）。')
      }
      const cwd = header?.cwd
      if (typeof cwd === 'string' && cwd !== '' && !withinRoot(projectRoot, cwd)) {
        throw frameworkError('FR_SCOPE', `本会话工作目录（${cwd}）不在项目根（${projectRoot}）内：拒绝。`)
      }
      if (disposed) throw frameworkError('FR_DISPOSED', '插件已释放，修复闭环不可用。')
      const action = args?.action
      let result
      if (action === 'submit') {
        result = await api.submit({
          parent: agent,
          input: {
            scope: args.scope, capability: args.capability, original_operation: args.original_operation,
            error_output: args.error_output, continue_at: args.continue_at, version: args.version,
            environment: args.environment, reuse_hint: args.reuse_hint, problem_key: args.problem_key,
          },
        })
      } else if (action === 'status') {
        result = await api.status({ parent: agent, requestId: args.request_id })
      } else if (action === 'retry_result') {
        result = await api.retryResult({
          parent: agent, requestId: args.request_id, outcome: args.outcome,
          operation: args.operation, output: args.output, evidence: args.evidence,
        })
      } else {
        throw frameworkError('FR_INPUT', `未知 action：${String(action)}（只接受 ${events.join(' / ')}）。`)
      }
      return JSON.stringify({ tool: TOOL, version: VERSION, ...result })
    },
  }))
  ctx.effect(() => disposeTool)
  ctx.effect(() => async () => {
    disposed = true
    // 复用池的既有生命周期：卸载时释放本实例持有的修复 child（未确认停止照池的墓碑语义保留，不伪造已停）。
    try {
      const result = await pool.dispose?.()
      await safeDiagnostic('plugin-disposed', {
        settled: result?.settled ?? [], confirmed: result?.confirmed ?? [], unconfirmed: result?.unconfirmed ?? [],
      })
    } catch (error) {
      await safeDiagnostic('plugin-dispose-failed', { reason: error?.message ?? String(error) })
    }
  })
  await safeDiagnostic('plugin-loaded', {
    version: VERSION, stateDir, projectRoot, sandboxMode,
    repairTools,
    allowResolution: 'per-child: agent.ctx.tools.view(agent).restrictableNames（shared pool resolveAllow）',
    globalSchemasSeen: listGlobalToolNames(ctx)?.size ?? null,
    pool: resolved.source, childToolContract: 'tool/call + tool/result（真实事件）',
  })
}

/** 供测试/诊断：暴露案件状态文件命名规则。 */
export const stateFileOf = (stateDir, requestId) => path.join(stateDir, `${requestId}.json`)
