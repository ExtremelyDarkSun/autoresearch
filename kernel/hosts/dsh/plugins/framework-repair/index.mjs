// GENERATED-BY: 便携移植（DSH agent，2026-12-03）：从既有插件工程搬入的 framework-repair 宿主接线，参数化改造。
// LAST-EDIT: 2026-12-26 明确按证据最小排查和同案续办条件。此前：2026-12-25 阻止无新线索的 blocked 重派，明确复试前提。
// CUMULATIVE-DELTA: 2026-12-26 明确按证据最小排查和同案续办条件。此前：阻止无新线索的 blocked 重派，明确复试前提。
// PREVIOUS-LAST-EDIT: 2026-12-17 维修子会话工具参数流连续零宽字符触发原取消释放路径。
// PREVIOUS-LAST-EDIT: 2026-12-17 同案续办提示。
// CUMULATIVE-DELTA: 仅同父同子续办追加提示历史，保留原提示；只传最新补充，不改变操作或授权。
// PREVIOUS-LAST-EDIT: 2026-12-16 独立派工跟随父请求。此前： 2026-12-16（qa-fr-ordered-history-0）：orderedHistory 接受合法的 0 起点父会话事件序列
//   （仍要求安全整数、非负、严格递增）；其余状态机、证据核验与匹配逻辑未改。
//   2026-12-15（qa-fr-final）：服务面 trustedParent 与 tool execute 同守根会话/项目根/会话身份边界；
//   status 校验 parentSessionId 归属；复试失败后的续修派工失败按 blocked 落盘（不再停在 retry-failed）。
//   2026-12-03 移植批次。相对来源实现（0.2.0）的差异，逐条列在此处，便于逐条复核：
//   ① 默认关闭：出厂必须显式 `enabled: true` 才注册服务与工具（来源只在 `enabled === false` 时跳过）；
//      未配置 / false / 其它值都视为关闭，不注册任何监听器与工具。
//   ② 续接池来源收窄为同目录 `./continuable.mjs`（本插件随源码搬入的真实池）；不再引用来源工程里的兄弟插件路径。
//   ③ 能力分层显式化：`REQUIRED_CAPABILITIES`（read + write/edit + pwsh/bash）缺失即 `FR_TOOL_UNAVAILABLE`；
//      `OPTIONAL_CAPABILITIES`（self_repair / tool_catalog_* / job_* / glob / grep / bash）缺失只是被过滤掉，
//      **不阻断派工**，并且提示词要求缺服务时 fail closed（保持 blocked，不绕过 CAS/profile 边界）。
//   ④ 提示词可参数化：`searchHints` / `policyText` 由部署配置注入，默认值见 core.mjs。
//   ⑤ 文件头与注释里来源工程的会话身份、机器路径、私有工程名全部移除；状态机、证据核验与错误码一字未改。
//   ⑥ 2026-12-15 对齐本地已验收修复：installRepairProjection（danger-full-access 下 repair child 不申请审批参数）、
//      FR_ARTIFACT_CHANGED / FR_NO_READY_CURSOR、严格原 child 续派、ready 交付位置（有序父事件游标）核验；
//      保留便携版 agentOptions 模型路由、agentOptions 校验与父会话归属拒绝。
// PURPOSE: 框架遇阻（工具缺口/框架缺陷）时，由主 agent 提交原操作与错误，派一个**真实独立子会话**先搜现有实现
//          再复用或实现并跑测试，结构化回传；测试通过且证据核验后状态只到「等待主 agent 复试」；
//          主 agent 用原失败操作复试成功（带真实工具结果证据）才写 recovered；复试失败把新证据交回同一 child。
// ORIGIN: kernel/contracts/research_core.md §5；宿主公开子会话 API（startContinuable / sendMessage / interrupt /
//         drainContinuableChildren）与 `tool/call` + `tool/result` 事件形状；续接池见同目录 continuable.mjs。
// CUMULATIVE-DELTA: 工作区派工按父会话实时路由，保持角色隔离。此前： 2026-12-16 orderedHistory 由 seq>0 改为 seq>=0（仍要求安全整数、严格递增），
//   修复真实宿主 0 起点父会话历史被误判为无法确定交付位置；复试匹配与 recovered 判据未放宽。
// ⛔ 不改 profile、不动专题与研究文档、不改框架契约、不连远端、不新增独立高风险入口；被拒/无证据一律如实报。
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import {
  DEFAULT_POLICY_LINE,
  DEFAULT_SEARCH_HINTS,
  REPAIR_STATUS,
  VERSION,
  assertSameOperation,
  buildRepairPrompt,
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
/** 父会话事件必须是合法且严格递增的非负 seq 序列（真实宿主事件从 0 起）；否则无法确定维修交付位置。 */
function orderedHistory(events) {
  return Array.isArray(events) && events.every((event, index) => Number.isSafeInteger(event?.seq) && event.seq >= 0
    && (index === 0 || event.seq > events[index - 1].seq))
}
/**
 * 修复子会话在 danger-full-access 下不需要也不应再申请权限参数：
 * 从它模型面里的 edit/write/pwsh/bash 工具参数中移除 sandbox_permissions / justification。
 * 只作用于本池在案、未退休、且 agent 实例与 session id 都匹配的 repair child；其它会话/策略原样返回。
 * @param {object} ctx - Cordis 上下文（提供 system-prompt/assemble 与 sandboxPolicy）。
 * @param {object} pool - 续接池（entries 为 Map）。
 * @returns {Function} 取消监听器（若 ctx.on 返回）。
 */
export function installRepairProjection(ctx, pool) {
  return ctx.on('system-prompt/assemble', async (_assembly, { agent }, next) => {
    const result = await next()
    if (!agent?.session?.id || !Array.isArray(result?.tools)) return result
    const owned = [...pool.entries].some(([key, entry]) => typeof key === 'string' && key.startsWith('repair:')
      && entry?.retired === false && entry.child === agent && entry.id === agent.session.id)
    if (!owned) return result
    let policy
    try { policy = ctx.get('sandboxPolicy')?.resolve({ session: agent.session }) } catch { return result }
    // Repair workers never request extra file privileges. Keep required fields intact.
    if (!['workspace-write','danger-full-access'].includes(policy?.mode)) return result
    const tools = result.tools.map(tool => {
      if (!['edit', 'write', 'pwsh', 'bash'].includes(tool.name)) return tool
      const parameters = tool.parameters
      const properties = parameters?.properties
      if (!properties?.sandbox_permissions || !properties?.justification || !Array.isArray(parameters.required)
        || parameters.required.some(key => key === 'sandbox_permissions' || key === 'justification')) return tool
      const { sandbox_permissions, justification, ...rest } = properties
      return { ...tool, parameters: { ...parameters, properties: rest } }
    })
    return { ...result, tools }
  })
}
/** 修复子会话请求的工具白名单：读写文件、跑命令、缺口/自修设施（是否真的可见由真实 child 求交决定）。 */
export const REPAIR_TOOLS = Object.freeze([
  'read', 'glob', 'grep', 'write', 'edit', 'pwsh', 'bash',
  'job_output', 'job_kill',
  'self_repair', 'tool_catalog_gap', 'tool_catalog_scaffold',
])
/**
 * 本部署**必备**能力：缺任何一类就拒绝派工（⛔ 不伪造不存在的工具名，也不降级成不能读/改/测的子会话）。
 * 只在这里声明，不在 apply（无 scope）阶段宣判 —— 真实可见集合要在 child 的 `agent/created` 里求。
 */
export const REQUIRED_CAPABILITIES = Object.freeze([
  ['read'],
  ['write', 'edit'],
  ['pwsh', 'bash'],
])
/**
 * **可选**能力：缺了不阻断派工，只从 allow 里过滤掉。
 * `self_repair` 属于这一层：本部署没有该服务时，修复子会话必须 fail closed（保持 blocked、如实记录），
 * ⛔ 不得改成直改 profile / 绕过 CAS 回滚 / 伪造已修复。
 */
export const OPTIONAL_CAPABILITIES = Object.freeze([
  'glob', 'grep', 'job_output', 'job_kill',
  'self_repair', 'tool_catalog_gap', 'tool_catalog_scaffold',
])
/** 续接池候选：release 内随源码搬入的副本（安装器拷进 release 时用同一相对路径）。 */
const POOL_CANDIDATES = Object.freeze(['./continuable.mjs'])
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
 * 项目内文件核验：相对路径按项目根解析；允许显式 extraRoots（例如独立部署的框架源码根，供维修子会话改动框架代码后留证），
 * 拒绝逃出所有允许根/非文件。
 * @param {string} projectRoot - 项目根绝对路径。
 * @param {string[]} [extraRoots] - 额外允许的绝对根（如 frameworkRoot）。
 * @returns {(relativePath: string) => {exists: boolean, sha256?: string, size?: number, reason?: string}} statFile。
 */
export function makeStatFile(projectRoot, extraRoots = []) {
  const roots = [projectRoot, ...extraRoots].filter(root => typeof root === 'string' && root !== '')
  return function statFile(relativePath) {
    const rel = exactText(relativePath)
    if (rel === '') return { exists: false, reason: '空路径' }
    const target = path.resolve(projectRoot, rel)
    if (!roots.some(root => withinRoot(root, target))) {
      return { exists: false, reason: path.isAbsolute(rel) ? '拒绝绝对路径（不在允许的根内）' : '路径逃出项目根与允许的根' }
    }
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
 * 挂载修复闭环。⛔ 默认关闭：只有 config.enabled === true 才注册服务与模型工具。
 * @param {object} ctx - Cordis 上下文。
 * @param {object} config - 配置：enabled（必须显式 true）、profileDir、projectRoot（必填）、stateDir、
 *   repairSandboxMode、repairTools、timeoutMs、searchHints、policyText。
 * @param {object} [dependencies] - 测试注入：defineTool / poolModule / createPool / sdk / statFile / availableTools。
 * @returns {Promise<void>}
 */
export async function apply(ctx, config = {}, dependencies = {}) {
  // 出厂默认关闭：不写 enabled / 写 false / 写 "true" 都不接管（只认布尔 true）。
  if (config.enabled !== true) return
  if (typeof config.projectRoot !== 'string' || !path.isAbsolute(config.projectRoot)) {
    throw new Error('framework-repair 需要绝对路径 config.projectRoot（只在这个项目根内挂工具）。')
  }
  const options = config.agentOptions
  if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(key => !['provider', 'model'].includes(key)) ||
      ![options.provider, options.model].every(value => typeof value === 'string' && value.trim() !== ''))) {
    throw new Error('framework-repair.agentOptions 必须同时指定 provider 和 model')
  }
  const configuredOptions = Object.freeze(options === undefined ? {} : { provider: options.provider, model: options.model })
  const projectRoot = await fsp.realpath(config.projectRoot)
  const profileDir = resolveProfileDir(ctx, config.profileDir)
  const stateDir = typeof config.stateDir === 'string' && config.stateDir !== ''
    ? path.resolve(config.stateDir)
    : path.join(profileDir, '.plugin-manager', 'state', 'framework-repair', createHash('sha256').update(projectRoot.replaceAll('\\', '/').toLowerCase()).digest('hex').slice(0, 16))
  await fsp.mkdir(stateDir, { recursive: true })
  // 2026-12-17: tool/result 日志只保留渲染文本；旁听最终 tools/result，不修改会话事件。
  const outcomes = new Map()
  const outcomeKey = (sid,id) => JSON.stringify([sid,id])
  ctx.on('tools/result', (exec,result) => {
    const session = exec.agent?.session
    if (!session?.id || !exec.callId || !['pwsh','bash'].includes(exec.name) || !session.header?.cwd || !withinRoot(projectRoot,session.header.cwd)) return
    const v = result?.value
    if (v?.kind !== 'foreground') return
    const key = outcomeKey(session.id,exec.callId)
    const valid = !outcomes.has(key) && !result.isError && !v.signal && !v.aborted && !v.timedOut && !v.sandbox?.runnerFailed && !v.sandbox?.denied && Number.isSafeInteger(v.exitCode)
    outcomes.set(key,valid ? v.exitCode : null)
    if (outcomes.size > 2048) outcomes.delete(outcomes.keys().next().value)
  })
  function withExits(sid,events) {
    const calls = new Set(events.filter(e=>e.type==='tool/call' && ['pwsh','bash'].includes(e.data?.name)).map(e=>e.data.callId))
    return events.map(e=>{
      if(e.type!=='tool/result')return e
      const d=e.data,id=d?.message?.source?.callId
      if(!id || !calls.has(id))return e
      const key=outcomeKey(sid,id)
      if(!outcomes.has(key)) {
        if(d.message.toolCallId!==id)return e
        return {...e,data:{...d,meta:{...d.meta,nativeForegroundExit:null}}}
      }
      return {...e,data:{...d,meta:{...d.meta,nativeForegroundExit:outcomes.get(key)}}}
    })
  }
  const frameworkRoot = typeof config.frameworkRoot === 'string' && path.isAbsolute(config.frameworkRoot) ? path.resolve(config.frameworkRoot) : null
  const extraEvidenceRoots = Array.isArray(config.extraEvidenceRoots)
    ? config.extraEvidenceRoots.filter(root => typeof root === 'string' && root !== '' && path.isAbsolute(root))
    : []
  const statFile = dependencies.statFile ?? makeStatFile(projectRoot, [
    ...(frameworkRoot ? [frameworkRoot] : []),
    ...extraEvidenceRoots,
  ])
  const notifyHost = typeof dependencies.notifyHost === 'function' ? dependencies.notifyHost : undefined
  const timeoutMs = Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 900000
  const repairTools = Array.isArray(config.repairTools) && config.repairTools.length > 0 ? config.repairTools : [...REPAIR_TOOLS]
  const searchHints = Array.isArray(config.searchHints) ? config.searchHints.map(item => String(item ?? '')).filter(item => item !== '') : [...DEFAULT_SEARCH_HINTS]
  const policyText = typeof config.policyText === 'string' && config.policyText.trim() !== '' ? config.policyText : DEFAULT_POLICY_LINE
  // 真实宿主契约（读码 + 实机验收过的两处）：
  //   · 全局 `ctx.tools.schemas()` 看不到 agent plane / preset 继承的工具 ⇒ 在 apply（无 scope）阶段算 allow 必然为空；
  //   · `tools.restrict()` 的真实契约是 `view(scope).restrictableNames`（global + ancestors，不含 own layer）。
  // ⇒ 允许名单必须在**真实 child 的 agent/created** 里按 `agent.ctx.tools.view(agent).restrictableNames` 求交，
  //   再把同一份有效 allow 交给 restrict/guard/视图/模型请求（由共享池的 resolveAllow 统一提供）。
  // ⛔ 不在 apply 阶段宣判缺能力；⛔ 不伪造不存在的工具名（没有 bash 就不造 bash）。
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
   * 由共享池在 agent/created 里、restrict 之前调用；求不出或缺必备能力就抛（本轮派工 blocked）。
   * 可选能力（含 self_repair）缺失只是被过滤，不阻断 —— 缺服务时由 child 自己 fail closed。
   * @param {object} agent - 真实 child agent（或 start 阶段的父 agent）。
   * @returns {string[]} 有效 allow。
   */
  const repairAllowFor = (agent) => {
    const injected = dependencies.availableTools
    const known = restrictableNamesOf(agent) ?? (injected !== undefined ? injected : listGlobalToolNames(ctx))
    const allow = known === undefined ? [...repairTools] : repairTools.filter(name => known.has(name))
    const dropped = repairTools.filter(name => !allow.includes(name))
    const missing = REQUIRED_CAPABILITIES
      .filter(group => !group.some(name => allow.includes(name)))
      .map(group => group.join('/'))
    if (missing.length > 0) {
      throw frameworkError('FR_TOOL_UNAVAILABLE',
        `修复子会话缺少本部署必备工具：${missing.join(' / ')}。`
        + `（有效 allow：${allow.join(', ') || '(无)'}；被过滤：${dropped.join(', ') || '(无)'}）`
        + '⛔ 不伪造不存在的工具名，也不静默降级成不能读/改/测的子会话。')
    }
    return allow
  }
  // 修复 child 需要写权限：显式模式，默认 workspace-write；要让它用 self_repair.apply 改 profile 需 danger-full-access
  // （由部署配置显式给；本插件不自己提升）。缺该服务时 child 必须 fail closed。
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

  if (typeof ctx.on === 'function' && pool.entries instanceof Map) {
    installRepairProjection(ctx, pool)
    ctx.on('llm/stream', (options, next) => {
      const sid = options?.sessionId
      if (!sid) return next()
      for (const [key, entry] of pool.entries) {
        if (!key.startsWith('repair:') || entry.id !== sid || entry.child?.session?.id !== sid) continue
        const controller = entry.controller
        const active = () => pool.entries.get(key) === entry && entry.busy && !entry.retired &&
          entry.controller === controller && controller && !controller.signal.aborted
        if (!active()) break
        const source = next()
        return (async function* () {
          // index 在单次流内标识内容块；后续增量可能省略调用 id。不同调用绝不拼接。
          const runs = new Map()
          for await (const part of source) {
            if (part.type === 'block-start' || part.type === 'block-end') runs.delete(part.index)
            if (part.type === 'tool-call-delta' && typeof part.argumentsDelta === 'string') {
              const run = runs.get(part.index) ?? { id: undefined, count: 0 }
              if (part.id && run.id !== part.id) { run.id = part.id; run.count = 0 }
              for (const ch of part.argumentsDelta) {
                run.count = ch === '\u200b' || ch === '\u200c' || ch === '\u200d' ? run.count + 1 : 0
                if (run.count >= 256) {
                  const error = new Error('FR_ZERO_WIDTH_RUN: 维修工具参数连续出现 256 个零宽字符，取消本轮，不执行未完成调用。')
                  if (active()) controller.abort(error)
                  throw error
                }
              }
              runs.set(part.index, run)
            }
            yield part
          }
        })()
      }
      return next()
    })
  }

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
  const alerted = new Set()
  function escalation(record) {
    if (record.status !== REPAIR_STATUS.BLOCKED) return null
    const cause = (record.lastIssues ?? []).join(' ')
    const reason = /3221225794|0xc0000142/i.test(cause) ? '维修子会话的本地测试进程启动异常（0xC0000142），请检查其运行环境，不能据此判定代码测试失败'
      : /invalid justification|sandbox_permissions/.test(cause) ? '维修工具参数不兼容，修改或测试未完成'
      : /controlled-entry|unsupported|热载|运行时变更|适配器/.test(cause) ? '运行中的插件缺少可用的受控更新入口'
      : record.lastError ? '独立维修会话执行失败' : '未能取得修复和复试所需的有效证据'
    const runtimeBlocked = reason === '运行中的插件缺少可用的受控更新入口'
    const next = runtimeBlocked
      ? '当前子会话只能维护源码和测试。需由宿主提供受控更新入口后再复试，换目录不能获得部署权限。'
      : '主会话核对案件证据和阻碍；有新线索时沿用原案件续修，子会话交付后由主会话复试原操作。'
    return { required:true, requestId:record.requestId, childId:record.childId ?? null,
      nextAction:runtimeBlocked ? 'requires-controlled-deployment' : 'review-existing-case',
      reason, message:`框架维修未恢复（${record.requestId}）：${reason}。${next}` }
  }
  async function saveRecord(record) {
    const notice = escalation(record)
    if (notice) record.maintenance = notice
    else delete record.maintenance
    const file = fileOf(record.requestId)
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
    await fsp.writeFile(tmp, JSON.stringify(record, null, 2))
    try { await fsp.rename(tmp, file) } catch (error) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw error }
    if (record.status === REPAIR_STATUS.RECOVERED) alerted.delete(record.requestId)
    if (!notice || disposed || alerted.has(record.requestId)) return
    try {
      const roots = Array.from(ctx.agents.roots()).filter(a=>a.session?.id===record.parentSessionId)
      if (roots.length !== 1 || ctx.agents.get(roots[0].id) !== roots[0]) return
      const parent = trustedParent(roots[0])
      if (typeof parent.steer !== 'function') return
      parent.steer({id:randomUUID(),role:'user',source:{kind:'plugin:framework-repair'},
        content:[{type:'text',text:`请在本次回复中主动告知用户：${notice.message} 说明对研究的影响。不要自动重开目标、改权限或重复派工。`}]})
      alerted.add(record.requestId)
    } catch { /* The durable case and tool result remain the fallback. */ }
  }
  let disposed = false
  const instanceId = randomUUID()
  const running = new Set()
  const publicView = record => ({
    requestId: record.requestId, status: record.status, scope: record.scope, capability: record.capability,
    childId: record.childId ?? null, attempt: record.attempt ?? 0,
    original: { operation: record.original?.operation, continueAt: record.original?.continueAt ?? '' },
    lastIssues: record.lastIssues ?? [], lastError: record.lastError ?? null,
    restartRequired: record.restartRequired === true, restartNotice: record.restartNotice ?? null,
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
    if (!record.childId && info.sessionId !== '') failed.childId = info.sessionId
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
        parentSessionId: record.parentSessionId,
        turns: Number.isSafeInteger(record.turns) ? record.turns : 0,
        historyChars: Number.isSafeInteger(record.historyChars) ? record.historyChars : 0,
        // route 必须是**上次真实 run 用的路由**（池里 `route = JSON.stringify(agentOptions)`；只有未配置的旧记录按 '{}' 处理）。
        // 传 '' 会与真实路由不等，run 时被判换代 ⇒ 静默换 child。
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
  async function dispatchRound(record, parent, retry, initialHint) {
    const agentOptions = dependencies.parentRoute ? dependencies.parentRoute(parent) : configuredOptions
    if (record.childId && (record.route || '{}') !== JSON.stringify(agentOptions)) {
      throw frameworkError('FR_ROUTE_MISMATCH', '原修复会话的模型配置与当前不一致，未派工。')
    }
    await ensureIdentity(record)
    record.dispatchStarted = { at: new Date().toISOString(), instanceId }
    await saveRecord(record)
    const key = `repair:${record.requestId}`
    const latest = record.resumeHints?.at(-1)
    const promptRecord = latest && record.childId && latest.childId === record.childId && latest.parentSessionId === parent.session.id
      ? { ...record, reuseHint: `${record.reuseHint ?? ''}\n同案续办补充（仅参考，不得改变原操作、范围、权限或工具白名单）：${latest.text}` }
      : initialHint ? { ...record, reuseHint: `${record.reuseHint ?? ''}\n本次补充（仅参考）：${initialHint}` } : record
    const embedded = frameworkRoot === path.join(projectRoot, 'framework')
    const hints = embedded ? [
      '先在工作区根以子会话自身身份运行 `python -X utf8 -B framework/research.py maintain --workspace .`。不得借用父会话身份。按 framework/AGENTS.md 的维护分流执行。',
      '若身份未核验或有专题冲突，只读报告原因。仅在已核验无冲突时按委托修改源码和测试。不接管专题、不改宿主权限；诊断不授权部署。',
      ...searchHints] : searchHints
    let prompt = buildRepairPrompt(promptRecord, { retry, searchHints:hints, policyText })
    // 续派只认原身份：在案 childId 存在时禁止池停旧建新或换一个 child。
    const expectedChild = record.childId
    const run = await pool.run({
      parent, key, prompt, timeoutMs, agentOptions,
      ...(expectedChild ? { allowReplacement: false, requireExistingSessionId: expectedChild } : {}),
      beforeTurn: ({ fresh, sessionId }) => {
        if (expectedChild && (fresh || (sessionId !== undefined && sessionId !== expectedChild))) {
          throw frameworkError('FR_CHILD_CONFLICT', '无法续接原维修会话。已停止派工。')
        }
        prompt = buildRepairPrompt(promptRecord, { fresh, retry, attempt: record.attempt, searchHints:hints, policyText })
        return prompt
      },
    })
    if (expectedChild && (run.fresh === true || run.sessionId !== expectedChild)) {
      throw frameworkError('FR_CHILD_CONFLICT', '返回结果不属于原维修会话。未采纳。')
    }
    record.childId = run.sessionId
    record.promptSha = createHash('sha256').update(prompt).digest('hex')
    // 保存池里**真实身份字段**（尤其 route = JSON.stringify(agentOptions)），重载 restore 时按它恢复；
    // ⛔ 不写 route:''，那会让重载后的 run 判成换代并换 child。
    const identity = pool.entries?.get?.(key) ?? pool.durable?.get?.(key) ?? pool.probe?.(key)?.entry ?? {}
    record.route = typeof identity.route === 'string' ? identity.route : JSON.stringify(agentOptions)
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
    const evaluation = evaluateReply({ reply: parsed.reply, events: withExits(run.sessionId, run.events ?? []), statFile })
    const next = reduceReply(record, evaluation)
    // 本轮事件边界：⛔ 只核本次派工之后的事件（run.events 已是本轮切片），不复用上一轮成功测试。
    if (next.status === REPAIR_STATUS.READY) {
      // 复试只认 ready 之后发生的父会话工具结果：记下父会话游标，避免历史成功记录误证本轮恢复。
      // 父会话事件必须是有序且 seq 合法；读不出交付位置就不能算 ready。
      const snapshot = parent.session?.ownEvents?.() ?? parent.session?.snapshotEvents?.()
      const complete = orderedHistory(snapshot)
      next.parentSeqAtReady = complete ? lastEventSeq(snapshot) : null
      next.emptyAtReady = complete && snapshot.length === 0
      if (!complete) {
        next.status = REPAIR_STATUS.BLOCKED
        next.lastIssues = ['无法确定主会话的维修交付位置。请恢复会话事件读取后重新提交同一任务。']
        if (Array.isArray(next.replies) && next.replies.length > 0) {
          Object.assign(next.replies.at(-1), { status: next.status, issues: next.lastIssues })
        }
      }
    }
    if (next.status === REPAIR_STATUS.READY && next.restartRequired === true && next.restartNotice?.attempt !== next.attempt) {
      let notice
      if (notifyHost) {
        const text = `【框架维修】案件 ${next.requestId} 的修复已就绪，但需要重启 DSH 宿主才能生效。重启后请回到原会话继续：${next.original?.continueAt || '重试原操作'}。无需另开维护会话。范围：${next.scope}`
        try {
          const result = await notifyHost(parent, text)
          notice = { ok: result?.ok === true, messageId: typeof result?.messageId === 'string' ? result.messageId : '', reason: result?.ok === true ? '' : String(result?.reason ?? 'notify failed') }
        } catch (error) {
          notice = { ok: false, messageId: '', reason: String(error?.message ?? error) }
        }
      } else {
        notice = { ok: false, messageId: '', reason: 'notifyHost unavailable' }
      }
      next.restartNotice = { at: new Date().toISOString(), attempt: next.attempt, ...notice }
      await safeDiagnostic('restart-notice', { requestId: next.requestId, attempt: next.attempt, ok: next.restartNotice.ok, reason: next.restartNotice.reason })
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
    // 服务面与模型工具共用同一作用域边界：goal-observer / question-handoff 等服务调用方
    // 绕过工具 execute 时也不能把别的根会话或别的 workspace 的 parent 带进来。
    const header = candidate.session?.header
    if (header?.origin === 'subagent' || (Number.isSafeInteger(header?.delegationDepth) && header.delegationDepth > 0)) {
      throw frameworkError('FR_SCOPE', '只允许根会话调用（子会话不许派修复子会话）。')
    }
    const cwd = header?.cwd
    if (typeof cwd === 'string' && cwd !== '' && !withinRoot(projectRoot, cwd)) {
      throw frameworkError('FR_SCOPE', `本会话工作目录（${cwd}）不在项目根（${projectRoot}）内：拒绝。`)
    }
    if (!candidate.session?.id) throw frameworkError('FR_SCOPE', 'parent 缺少会话身份：拒绝。')
    if (dependencies.acceptParent && !dependencies.acceptParent(candidate)) throw frameworkError('FR_SCOPE', '仅允许当前工作区的主会话调用。')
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
        if (!agent.session?.id || existing.parentSessionId !== agent.session.id) {
          return { ok: false, code: 'FR_SCOPE', text: '此维修案件属于其他主会话或缺少归属记录。未续派。' }
        }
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
            const hint = request.reuseHint?.trim()
            const newHint = hint && hint !== existing.reuseHint?.trim() && !existing.resumeHints?.some(item => item.text === hint) && !existing.preDispatchHints?.includes(hint)
            // 只比较线索文本，不把它当成授权或复试证据。真实复试失败仍走 retryResult。
            if (existing.status === REPAIR_STATUS.BLOCKED && !newHint) {
              return { ok: false, code: 'FR_NO_NEW_HINT', dedupe: 'blocked', ...publicView(existing) }
            }
            if (newHint && existing.childId) {
              existing.resumeHints = [...(existing.resumeHints ?? []), {
                text: hint, at: new Date().toISOString(), parentSessionId: existing.parentSessionId,
                childId: existing.childId, attempt: (existing.attempt ?? 0) + 1,
              }]
            }
            // 未建立 child 时只传本次输入，不能把无归属的旧提示带给后续会话。
            if (newHint && !existing.childId && existing.status === REPAIR_STATUS.BLOCKED) {
              existing.preDispatchHints = [...(existing.preDispatchHints ?? []), hint]
            }
            const next = await dispatchRound(existing, agent, existing.status === REPAIR_STATUS.RETRY_FAILED
              ? { operation: existing.original?.operation, output: existing.lastIssues?.join('；') ?? '' }
              : undefined, !existing.childId && newHint ? hint : undefined)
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
      const agent = trustedParent(parent)
      const record = await loadRecord(requestId)
      if (record === undefined) return { ok: false, code: 'FR_NOT_FOUND', text: `没有案件 ${String(requestId)}。` }
      if (!agent.session?.id || record.parentSessionId !== agent.session.id) {
        return { ok: false, code: 'FR_PARENT_MISMATCH', requestId, text: '只有派发本次维修的主会话可以查询该案件。' }
      }
      return { ok: true, ...publicView(record) }
    },
    /** 主 agent 复试结果（recovered 只在这里产生，且必须带真实工具结果证据）。 */
    async retryResult({ parent, requestId, outcome, operation, output, evidence } = {}) {
      const agent = trustedParent(parent)
      const record = await loadRecord(requestId)
      if (record === undefined) return { ok: false, code: 'FR_NOT_FOUND', text: `没有案件 ${String(requestId)}。` }
      const session = agent.session
      if (!session?.id || session.id !== record.parentSessionId) {
        return { ok: false, code: 'FR_PARENT_MISMATCH', requestId, text: '只有派发本次维修的主会话可以登记复试。' }
      }
      const cursor = record.parentSeqAtReady
      const knownBoundary = Number.isSafeInteger(cursor) && (cursor > 0 || (cursor === 0 && record.emptyAtReady === true))
      const successRequested = typeof outcome === 'string' && outcome.trim() === 'succeeded'
      if (record.status === REPAIR_STATUS.READY && successRequested) {
        if (!knownBoundary) {
          const blocked = { ...record, status: REPAIR_STATUS.BLOCKED, lastIssues: ['缺少维修交付位置。请重新提交同一任务；旧的成功记录不能证明本次恢复。'], updatedAt: new Date().toISOString() }
          await saveRecord(blocked)
          return { ok: false, ...publicView(blocked), code: 'FR_NO_READY_CURSOR', verdict: 'insufficient-evidence' }
        }
        const last = record.replies?.at(-1)
        const files = last?.evidence?.files
        const unchanged = last?.status === REPAIR_STATUS.READY && Array.isArray(files) && files.length > 0 && files.every(file => {
          if (!file?.exists || !/^[a-f0-9]{64}$/.test(file.sha256) || !Number.isSafeInteger(file.size)) return false
          const actual = statFile(file.path)
          return actual?.exists === true && actual.size === file.size && actual.sha256 === file.sha256
        })
        if (!unchanged) {
          const issue = '复试时维修文件缺失、内容已变或原指纹不完整。请重新提交同一任务，核验当前版本。'
          const blocked = { ...record, status: REPAIR_STATUS.BLOCKED, lastIssues: [issue], updatedAt: new Date().toISOString() }
          delete blocked.parentSeqAtReady
          await saveRecord(blocked)
          return { ok: false, ...publicView(blocked), code: 'FR_ARTIFACT_CHANGED', verdict: 'insufficient-evidence' }
        }
      }
      const all = session?.ownEvents?.() ?? session?.snapshotEvents?.() ?? []
      // ⛔ 只认 ready 之后发生的工具结果：不让原操作的历史成功记录证明本轮恢复。
      const ordered = orderedHistory(all)
      const events = knownBoundary && ordered ? withExits(session.id, eventsAfterSeq(all, cursor)) : []
      const next = reduceRetry(record, { outcome, operation, output, evidence, events })
      await saveRecord(next)
      await safeDiagnostic('retry-recorded', {
        requestId, verdict: next.retryVerdict, status: next.status,
        operationMatched: next.retries?.at(-1)?.operationMatched, toolResultMatched: next.retries?.at(-1)?.toolResultMatched,
      })
      if (next.retryVerdict === 'retry-failed') {
        // 复试失败：新证据交回**同一个** child 继续修（不换人）。
        try {
          const fixed = await withLock(requestId, () => dispatchRound(next, agent, { operation: next.retries?.at(-1)?.operation, output: next.retries?.at(-1)?.output }))
          return { ok: true, verdict: 'retry-failed', ...publicView(fixed) }
        } catch (error) {
          // 与 submit 的失败收口一致：续修派工失败必须把盘面改成 blocked，不能停在 retry-failed 或留着旧 dispatchStarted。
          const failed = dispatchFailure(next, error, '续修派工')
          await saveRecord(failed).catch(() => {})
          await safeDiagnostic('resume-failed', {
            requestId, reason: error?.message ?? String(error), code: error?.code,
            dispose: failed.lastError?.dispose, sessionId: failed.lastError?.sessionId,
          })
          return {
            ok: false, verdict: 'retry-failed', code: error?.code ?? 'FR_DISPATCH_FAILED', requestId,
            status: failed.status, childId: failed.childId ?? null, lastError: failed.lastError,
            text: `复试失败已记录，但续修派工失败：${error?.message ?? String(error)}（状态=blocked，未完成）`,
          }
        }
      }
      return { ok: true, ...publicView(next), verdict: next.retryVerdict, reason: next.reason }
    },
    async maintenance(parent) {
      const {cases} = await api.list({parent:trustedParent(parent)})
      return cases.filter(c=>/^fr-[a-f0-9]{12}$/.test(c.requestId)).map(escalation).filter(Boolean)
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
  const events = ['submit', 'status', 'retry_result', 'inspect']
  const registerTool = dependencies.registerTool ?? (tool => ctx.tools.register(tool))
  const disposeTool = registerTool(defineTool({
    name: TOOL,
    description: '框架故障先用 status 查已有案件。新案用 submit 提交原操作、错误原文和范围。独立子会话按证据做最小排查，优先复用已有实现，做针对性测试。'
      + ' blocked 时停止。只有可核查的新依据才用 submit 的 reuse_hint 续原案。重复线索不触发续接。'
      + ' 只有 ready-for-parent-retry 且授权、加载和安全条件满足，主 agent 才复试一次。用 retry_result 登记成功或失败。只有原操作逐字匹配、真实配对工具结果证明成功才 recovered。'
      + ' inspect=检查宿主和本会话待维护案件。收到 maintenance.required 或缺少受控部署入口，必须当轮告知用户故障影响、案件号和实际阻碍；主会话负责委派和复试，不要求用户手动换目录。不能直接改 profile、动专题或连远端。',
    parameters: {
      action: { type: 'string', enum: events, required: true, description: 'submit / status / retry_result / inspect。' },
      request_id: { type: 'string', description: '案件 id（submit 可省略，返回里给出；status/retry_result 必填）。' },
      scope: { type: 'string', description: 'submit 必填：这次修复属于哪个框架/插件/工具范围。' },
      capability: { type: 'string', description: '缺口能力（如 eval_launch / framework-defect），用于缺口出口接线。' },
      original_operation: { type: 'string', description: 'submit 必填：原失败操作（命令或步骤），复试按它逐字匹配。' },
      error_output: { type: 'string', description: 'submit 必填：原失败输出原文片段。' },
      continue_at: { type: 'string', description: '原操作继续位置（命令/步骤）。' },
      version: { type: 'string', description: '运行版本（release/插件版本）。' },
      environment: { type: 'string', description: '环境信息（可选）。' },
      reuse_hint: { type: 'string', description: '首次可填复用提示。blocked 续办须补充新的可核查线索，如预期与实际差异。' },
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
      if (action === 'inspect') {
        trustedParent(agent)
        const host = await dependencies.inspectHost?.(agent) ?? {ok:false,reason:'no-host-inspector'}
        const deployment = ctx.get?.('workspaceReleaseStatus',false)?.inspect?.(projectRoot) ?? {attached:false,authorized:false}
        result = { ok:true, host, runtimeMutation:false, deployment, maintenance:await api.maintenance(agent) }
      } else if (action === 'submit') {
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
      const notice = escalation(result)
      if (notice) result = {...result, maintenance:notice, recovered:false, text:`${notice.message}\n${result.text ?? ''}`}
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
    repairTools, requiredCapabilities: REQUIRED_CAPABILITIES.map(group => group.join('|')),
    optionalCapabilities: [...OPTIONAL_CAPABILITIES],
    allowResolution: 'per-child: agent.ctx.tools.view(agent).restrictableNames（shared pool resolveAllow）',
    globalSchemasSeen: listGlobalToolNames(ctx)?.size ?? null,
    pool: resolved.source, childToolContract: 'tool/call + tool/result（真实事件）',
  })
}

/** 供测试/诊断：暴露案件状态文件命名规则。 */
export const stateFileOf = (stateDir, requestId) => path.join(stateDir, `${requestId}.json`)
