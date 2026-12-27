// LAST-EDIT: 研究轮反馈接线（DSH 工作轮子会话）。
// CUMULATIVE-DELTA: 按真实配对回执持久化研究反馈，独立于压缩确认，冷启动补记。
// LAST-EDIT: 2026-12-14；区分历史覆盖与正式确认。
// CUMULATIVE-DELTA: 2026-12-14；整体压缩后复核检查点、证据与当前状态，未绑定仍不确认。
// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。宿主接线（注册 / 安装口径照 install/dsh-plan-author 与 install/dsh-framework-repair）：
//   ① 只给**项目根内的根会话**挂 `work_round` 工具与一句系统提示（不自动绑定专题、不碰专题状态）；
//   ② 会话身份只取 `exec.agent.session.id`，参数里出现 session/agent/call_id/host_attested 一律拒；
//   ③ 轮状态唯一权威是 Python `AutoDL实验/tool/work_round.py`（本插件只做机械核验与调用）；
//   ④ finish 用真实 `exec.callId` 记住本轮 finish 调用，**下一个 agent/pre-step 或 idle 安全点**再用
//      `ctx.compaction.compactIncremental({mode,agent,end})` 压到「finish 的配对 tool/result」边界；
//      绝不在 finish 调用内部压缩（那时 call 还没配对）；API 缺失/失败一律如实报缺，⛔ 不假 ack；
//   ⑤ 成功的增量压缩必须满足「shadowedSeqs 含 finish 结果 seq」且「finish 之后的消息没被压掉」，
//      再由 Host 用持久密钥签 `work-round-compaction/1` 证词让 Python ack；掉到整体压缩时只证明覆盖本轮才 ack；
//      唯一允许 retained 的情形是引擎 typed `IncrementalCompactionNoShrinkError` 且载荷覆盖本轮边界（其它 skip/null/错误一律保持待压缩）；
//   ⑥ 守卫只拦本插件自己的 `work_round begin/resume`（有未完成轮/待压缩时），
//      ⛔ 不拦安全停机、读诊断、当前轮修复；也**不**声称任意本地 write 都物理受控。
// PURPOSE: 让「工作轮」有可核对的开始/结束边界与轮末增量压缩闭环：begin/finish/status/pause/resume，
//          失败不会把轮退回未结束、不会让人重做实验，恢复/重试幂等且不 busy loop。
// ORIGIN: 父 session-<UUID> 转达的用户要求、Python 接口口径与增量压缩接口
//         `ctx.compaction.compactIncremental({mode:'turn'|'idle',agent,end,sourceCommandId?},signal)`；
//         宿主契约：packages/core/agent/src/runtime-types.ts（agent/pre-step 载荷）、
//         packages/core/tools/src/index.ts（tools.guard / ToolRunContext.exec.agent）、
//         packages/compaction/compaction/src/index.ts（CompactionEngine 原 API）。
// ⛔ 不连远端、不改专题、不改 profile（写入只经 install.mjs 的显式 apply，由主会话执行）、不伪造状态。
// CUMULATIVE-DELTA(r102, 2026-12-10): 范围门的专题绑定模块不再写死 `<projectRoot>/install/dsh-status-review/binding.mjs`
//   （可移植核心仓布局里没有那层 ⇒ 默认路径恒失效、只能靠测试显式注入）。改成 `resolveTopicBindingModule`：
//   显式 config.topicBindingModule > 显式环境变量 > 显式结构根候选（项目 install 布局 → 插件同级 ../dsh-status-review），
//   真实 import 核验 exported boundTopics；⛔ 不按 cwd、⛔ 不猜祖先、显式写错不回退、缺件 fail-closed。
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  ACTIONS, ATTESTED_BY, ATTEST_KEY_ENV, ATTEST_PROTOCOL, EVIDENCE_KEY_ENV, OUTCOMES, TOOL, VERSION, VERDICTS, WORK_TYPES,
  ackLedgerKey, ackRejectionOf, blockingPending, buildAttestation, checkWorklineSwitch,
  compactionAttemptAllowed, deriveWorklineBinding, detectOverallCoverage, evidenceBytes, fail,
  finishGate, findFinishCall, findRoundBegin, hostRecordFileName, isIncrementalNoShrinkError, isSameBeginPayload, INCREMENTAL_SKIP_REASONS,
  locateFinishBoundary, makePending, makeStatFile, normalizeIncrementalOutcome, normalizeRequest, normalizeResearchLink,
  pendingFromStatus, pythonArgv, readFacts, reasonOf, reconcileRoundFromStatus, requireFinishPending, requireRoundId,
  resolveWithin, sha256Bytes, sha256Text, signHostAttestedEntry, surfaceNodesOf, verifyEvidence,
  verifyIncrementalCoverage, toolResultText,
} from './core.mjs'
import { isDeepStrictEqual } from 'node:util'
import { DEFAULT_TIMEOUT_MS, assertFixedScript, cleanupSpawnFiles, defaultScriptPath, hostEntryArgv, resolvePythonExe, runFixedCommand } from './runner.mjs'

const researchParameters = {
  research_link: {
    type: 'object', additionalProperties: false,
    description: '研究轮 begin 或 finish 绑定正式实验；final 表示最终反馈，milestone 表示里程碑。',
    properties: {
      workflow_id: { type: 'string', required: true }, version: { type: 'string', required: true },
      experiment: { type: 'string', required: true }, stage: { type: 'string', required: true, enum: ['final', 'milestone'] },
    },
  },
  research_informal: { type: 'string', enum: ['prototype', 'exploration', 'trial'], description: '显式声明非正式研究阶段：原型、探索或试跑。不可与 research_link 同传。' },
}
const researchHint = '本研究轮未关联正式实验。请绑定 research_link，或用 research_informal 显式声明原型（prototype）、探索（exploration）或试跑（trial）等非正式阶段。'
function researchFields(workType, request, begin = {}) {
  const link = request.researchLink ?? begin.research_link
  const informal = request.researchInformal ?? begin.research_informal
  if (workType !== 'research') {
    if (link || informal) throw fail('WORK_ROUND_RESEARCH', '只有研究轮可以绑定实验或声明非正式阶段。')
    return {}
  }
  if ((link && informal) || (begin.research_link && !isDeepStrictEqual(link, begin.research_link))) {
    throw fail('WORK_ROUND_RESEARCH', '不能替换已绑定的实验或将其改为非正式阶段。')
  }
  return link ? { research_link: link } : informal ? { research_informal: informal } : { research_hint: researchHint }
}

// 仅消费原始配对结果，忽略后续用于显示的 replace；不依赖压缩是否已确认。
function researchReceipts(events, sessionId, targetCall) {
  const calls = new Map(), begins = new Map(), items = new Map()
  for (const row of events) {
    const d = row.data
    if (row.type === 'tool/call' && d?.name === TOOL && d.callId) {
      calls.set(d.callId, calls.has(d.callId) ? null : row)
      continue
    }
    if (row.type !== 'tool/result' || row.surfaceOp?.op === 'replace') continue
    const m = d?.message, id = m?.toolCallId ?? m?.source?.callId, call = calls.get(id)
    if (!call) continue
    calls.set(id, null)
    if (d.error !== undefined || m.isError === true || (m.source?.callId ?? id) !== id
      || call.data.turn !== d.turn || call.data.step !== d.step || !(row.seq > call.seq)) continue
    try {
      const args = JSON.parse(call.data.arguments), r = JSON.parse(toolResultText(m))
      if (r.tool !== TOOL || r.ok !== true || r.action !== args.action || r.session !== sessionId || r.exp !== args.exp || !r.round_id) continue
      if (args.action === 'begin') {
        const type = r.python?.work_type ?? args.work_type ?? 'research'
        if (type === 'research' && (!isDeepStrictEqual(args.research_link, r.research_link)
          || args.research_informal !== r.research_informal)) continue
        begins.set(r.round_id, { receipt: r, type, seq: row.seq })
        continue
      }
      if (args.action !== 'finish' || (targetCall && targetCall !== id) || r.status !== 'finished_awaiting_compaction'
        || r.round_id !== args.round_id || !['success', 'ended_unmet'].includes(r.verdict) || args.verdict !== r.verdict || !r.research_link) continue
      const b = begins.get(r.round_id), p = r.pending
      if (b?.type !== 'research' || b.seq >= call.seq || items.has(r.round_id)
        || b.receipt.exp !== r.exp || p?.session_id !== sessionId || p.exp !== r.exp
        || p.round_id !== r.round_id || !p.request_id || p.summary !== args.summary || !/^[a-f0-9]{64}$/.test(p.evidence_sha256)
        || r.evidence?.sha256 !== p.evidence_sha256 || !Array.isArray(p.evidence_entries)
        || sha256Text(evidenceBytes(p.evidence_entries)) !== p.evidence_sha256 || sha256Text(p.summary) !== p.summary_sha256) continue
      const { research_link: link } = researchFields(b.type, normalizeRequest('finish', args), b.receipt)
      if (!isDeepStrictEqual(link, r.research_link)) continue
      items.set(r.round_id, { link, roundId: r.round_id, exp: r.exp, summary: p.summary, evidenceSha256: p.evidence_sha256, ...(p.author_binding === undefined ? {} : { finishBinding: p.author_binding }) })
    } catch { /* 非 JSON、无效或不匹配的历史不能触发反馈 */ }
  }
  return items
}
const researchInFlight = new Set()

// 移植 desktop-host/history-range.ts 的 locate / coverage / replayBoundary。
// 两次检查点共用一次 surface 重放；不以摘要文本或前缀单独认定覆盖。
function checkpointSpan(rows, cp, before) {
  const id = cp?.data?.source?.compactionId
  if (cp?.type !== 'user/message' || cp.data.source?.kind !== 'compact-checkpoint'
    || typeof id !== 'string' || !id || cp.surfaceOp?.op !== 'replace') return
  const related = rows.filter(e => e.data?.compactionId === id || e.data?.source?.compactionId === id)
  const [start, sum, node, end] = related
  if (related.length !== 4 || start.type !== 'compaction/start' || sum.type !== 'compaction/summary'
    || node !== cp || end.type !== 'compaction/end' || end.seq >= before
    || !Number.isSafeInteger(start.data.turn) || start.data.turn !== end.data.turn
    || related.some(e => e.data.error !== undefined)
    || rows.slice(start.seq, end.seq + 1).some(e => e !== cp && e.surfaceOp !== undefined)) return
  const { summary, shadowedRange, shadowedSeqs } = sum.data
  const text = summary?.[0]?.text
  if (!Array.isArray(summary) || summary.length !== 1 || summary[0]?.type !== 'text'
    || typeof text !== 'string' || !text || !Array.isArray(cp.data.content)
    || cp.data.content.filter(b => b?.type === 'text' && b.text === text).length !== 1
    || shadowedRange?.start !== cp.surfaceOp.startSeq || shadowedRange?.end !== cp.surfaceOp.endSeq
    || !Array.isArray(shadowedSeqs)) return
  return { start, sum, shadowedSeqs }
}

function coveredReplacement(rows, shown, call) {
  const summaries = rows.filter(e => e.type === 'compaction/summary'
    && Array.isArray(e.data?.shadowedSeqs) && e.data.shadowedSeqs.includes(shown.seq))
  if (summaries.length !== 1) return false
  const cp = rows.find(e => e.type === 'user/message' && e.data?.source?.compactionId === summaries[0].data.compactionId)
  const span = checkpointSpan(rows, cp, rows.length)
  if (!span || span.sum !== summaries[0] || shown.seq >= span.start.seq
    || !cp.data.content[0]?.text?.startsWith('This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context.')) return false
  const visible = [], replaced = new Map()
  let covered = false
  for (const row of rows) {
    const op = row.surfaceOp
    if (op === undefined) continue
    if (op === 'append') { visible.push(row); continue }
    if (op?.op !== 'replace') return false
    const i = visible.findIndex(e => e.seq === op.startSeq), j = visible.findIndex(e => e.seq === op.endSeq)
    if (i < 0 || j < i) return false
    const selected = visible.slice(i, j + 1)
    if (row === cp) {
      const prior = selected[0], previous = checkpointSpan(rows, prior, span.start.seq)
      if (!previous || !isDeepStrictEqual(replaced.get(prior), previous.shadowedSeqs)
        || i !== (visible[0]?.type === 'system/message' ? 1 : 0) || j + 1 >= visible.length
        || !selected.includes(shown) || !isDeepStrictEqual(selected.map(e => e.seq), span.shadowedSeqs)) return false
      const assistants = selected.filter(e => e.type === 'assistant/message' && JSON.stringify(e.data).includes(JSON.stringify(call.callId)))
      if (assistants.length !== 1 || assistants[0].seq >= call.seq || selected.indexOf(assistants[0]) >= selected.indexOf(shown)) return false
      covered = true
    }
    if (row.data?.source?.kind === 'compact-checkpoint') replaced.set(row, selected.map(e => e.seq))
    visible.splice(i, j - i + 1, row)
  }
  return covered && !visible.includes(shown)
}

/** 只读历史候选；不改 facts.results，压缩边界仍为最后一次结果。 */
export function replacedFinishReceipt(rows, call, result, sessionId, status) {
  const key = call.callId, args = call.argumentsParsed
  if (!key || call.name !== TOOL || args?.action !== 'finish' || result.isError
    || !Number.isSafeInteger(call.turn) || !Number.isSafeInteger(call.step)
    || rows.some((e, i) => e?.seq !== i)
    || rows.filter(e => e.type === 'tool/call' && e.data?.callId === key).length !== 1) return
  const pair = rows.filter(e => e.type === 'tool/result' && (e.data?.message?.toolCallId === key || e.data?.message?.source?.callId === key))
  const [first, shown] = pair
  if (pair.length !== 2 || first.surfaceOp !== 'append' || first.seq <= call.seq || shown.seq !== result.seq
    || shown.surfaceOp?.op !== 'replace' || shown.surfaceOp.startSeq !== first.seq || shown.surfaceOp.endSeq !== first.seq) return
  for (const { data } of pair) {
    const m = data.message
    if (data.error !== undefined || data.turn !== call.turn || data.step !== call.step || m.isError !== false
      || m.toolCallId !== key || (m.source?.callId ?? key) !== key || !Array.isArray(m.content)
      || m.content.length !== 1 || m.content[0]?.type !== 'text' || typeof m.content[0].text !== 'string') return
  }
  const raw = first.data.message.content[0].text
  if (result.text.length < 128 || result.text.slice(0, 128) !== raw.slice(0, 128)) return
  try { JSON.parse(result.text); return } catch { /* 仅允许非 JSON 替换 */ }
  let receipt
  try { receipt = JSON.parse(raw) } catch { return }
  const p = receipt?.pending
  if (receipt?.tool !== TOOL || receipt.ok !== true || receipt.action !== 'finish' || receipt.status !== 'finished_awaiting_compaction'
    || !p || !args.exp || !args.round_id || receipt.session !== sessionId || p.session_id !== sessionId
    || receipt.exp !== args.exp || (p.exp ?? p.exp_id) !== args.exp || receipt.round_id !== args.round_id || p.round_id !== args.round_id
    || typeof p.request_id !== 'string' || !p.request_id || typeof p.summary !== 'string' || typeof p.evidence_path !== 'string') return
  if (reconcileRoundFromStatus(status, { sessionId, exp: args.exp, roundId: p.round_id, requestId: p.request_id, requireRequestId: true }).verdict !== 'python-pending') return
  for (const e of rows) {
    if (e === first || e.type !== 'tool/result') continue
    const text = toolResultText(e.data?.message)
    if (!text.includes('finished_awaiting_compaction')) continue
    let other
    try { other = JSON.parse(text) } catch { continue }
    if (other?.tool === TOOL && other.status === 'finished_awaiting_compaction'
      && (other.pending?.request_id === p.request_id || other.pending?.round_id === p.round_id)) return
  }
  if (coveredReplacement(rows, shown, call)) return p
}

export const name = 'work-round'
/** 需要宿主服务：agents（根会话判定与注册表）、tools（根级守卫注册）。
 *  llm/tokenMeter/sessions/compaction 由真实增量 helper 直接读：Cordis 没有 optional inject，
 *  所以这里不声明为必需（缺了也不能让工具加载失败），而是在调用 helper 时用 buildHelperContext
 *  经 ctx.get 组装外观 ctx；缺失会体现在 loaded.json 的 incremental.helperMissing 与 status 里。 */
export const inject = ['agents', 'tools']
export { TOOL, VERSION }
/** 状态 schema 版本（改结构时递增）。 */
export const STATE_SCHEMA_VERSION = 1
/** 轮末压缩允许的自动尝试次数（用尽后等显式 status/finish 重置，不 busy loop）。 */
export const DEFAULT_MAX_COMPACTION_ATTEMPTS = 3
/** 两次自动尝试之间的最小间隔（毫秒）。 */
export const DEFAULT_RETRY_DELAY_MS = 5000
/** 单次轮末压缩的墙钟上限（毫秒，超时 abort 并如实记失败）。 */
export const DEFAULT_COMPACTION_TIMEOUT_MS = 180000

/**
 * 解析 profile 目录（与既有插件同一来源链）：config.profileDir > profileContext.patchPath 的目录 > DSH_PROFILE_DIR。
 * @param {object} ctx - 宿主上下文。
 * @param {string} [explicit] - 显式配置。
 * @returns {string|undefined} 绝对 profile 目录。
 */
export function resolveProfileDir(ctx, explicit) {
  if (typeof explicit === 'string' && explicit !== '') {
    if (!path.isAbsolute(explicit)) throw new Error('work-round 的 profileDir 必须是绝对路径。')
    return explicit
  }
  const patchPath = ctx?.get?.('profileContext')?.patchPath
  if (typeof patchPath === 'string' && patchPath !== '') {
    const dir = path.dirname(patchPath)
    if (path.isAbsolute(dir)) return dir
  }
  const env = process.env.DSH_PROFILE_DIR
  if (typeof env === 'string' && env !== '') return env
  return undefined
}

/**
 * 从 profile 目录解析官方 @deepseek-ai/dsh-tools（defineTool 的定义来源）。
 * @param {string} profileDir - profile 绝对路径。
 * @returns {Promise<object>} 模块。
 */
async function loadTools(profileDir) {
  const require = createRequire(path.join(profileDir, 'package.json'))
  return import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href)
}

/** 路径是否在项目根内（复用 core 的实现）。 */
function withinRootPath(root, candidate) {
  if (typeof candidate !== 'string' || candidate === '') return false
  const norm = value => path.resolve(value).replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '')
  const base = norm(root)
  const target = norm(candidate)
  return target === base || target.startsWith(base + '/')
}

/**
 * 读一个会话的完整事件日志（优先 snapshotEvents；读不到返回空数组）。
 * @param {object} agent - 真实 agent。
 * @returns {readonly object[]} 事件。
 */
function sessionEventsOf(agent) {
  const session = agent?.session
  try {
    const events = session?.snapshotEvents?.() ?? session?.ownEvents?.()
    return Array.isArray(events) ? events : []
  } catch {
    return []
  }
}

/** 真实会话身份：只来自 exec.agent（⛔ 不接受模型参数）。 */
function sessionIdOf(agent) {
  const id = agent?.session?.id
  if (typeof id !== 'string' || id === '') {
    throw fail('WORK_ROUND_NO_SESSION', '拿不到真实会话身份（exec.agent.session.id 缺失）：拒绝执行并回滚到「不确认」。')
  }
  return id
}

/**
 * 原子写文本。
 * @param {string} file - 目标。
 * @param {string} text - 内容。
 * @returns {Promise<void>}
 */
async function writeAtomic(file, text) {
  await fsp.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}-${randomUUID().slice(0, 8)}`
  await fsp.writeFile(tmp, text, 'utf8')
  try { await fsp.rename(tmp, file) } catch (error) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw error }
}

/**
 * 读或创建持久证词密钥（只放在插件状态目录；⛔ 不写进日志/返回）。
 * @param {string} keyFile - 密钥文件路径。
 * @returns {Promise<string>} 64 位小写十六进制。
 */
export async function loadOrCreateAttestKey(keyFile) {
  try {
    const text = (await fsp.readFile(keyFile, 'utf8')).trim()
    if (/^[0-9a-f]{64}$/.test(text)) return text
    throw new Error(`已有密钥文件格式不对（需要 64 位小写十六进制）：${keyFile}。⛔ 不静默覆盖，避免换掉信任锚。`)
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  const secret = randomBytes(32).toString('hex')
  await fsp.mkdir(path.dirname(keyFile), { recursive: true })
  await fsp.writeFile(keyFile, secret + '\n', { flag: 'wx', mode: 0o600 })
  return secret
}

/**
 * 探测宿主压缩服务能力（不输出任何凭据）。
 * 真实 preset 的 compaction-basic 挂在**每个 agent 自己的 preset 组合**里（isolate 组），
 * 不向 root/agent.ctx 导出。公开读法是 `ctx.agentPresets.serviceFor(agent, 'compaction')`
 * （registry 提供，只在**该 agent 后代**的 preset mount 里查，不跨 agent）。
 * 顺序：agentPresets.serviceFor → agent.ctx.get → 插件所在作用域 ctx.get（root 全局安装时最后这里通常也没有）。
 * @param {object} ctx - 插件所在作用域上下文。
 * @param {object} [agent] - 可选：真实 agent（其 preset 组合优先）。
 * @returns {object} 探测结果（含 scope: 'agent-preset' | 'agent' | 'plugin-context' | 'none'）。
 */
export function probeCompaction(ctx, agent) {
  const read = scope => {
    try { return scope?.get?.('compaction') } catch (error) { return { __error: reasonOf(error) } }
  }
  // ① 公开 registry：当前 agent 的 preset mount 内的 compaction 实例（唯一正确的按 agent 读法）。
  if (agent !== undefined) {
    let presetValue
    let presetError
    try {
      presetValue = ctx?.get?.('agentPresets')?.serviceFor?.(agent, 'compaction')
    } catch (error) { presetError = reasonOf(error) }
    if (presetError !== undefined) {
      return { available: false, scope: 'agent-presets-error', reason: `agentPresets.serviceFor 抛错：${presetError}` }
    }
    if (presetValue !== undefined && presetValue !== null) return describeCompaction(presetValue, 'agent-preset')
  }
  const agentValue = agent === undefined ? undefined : read(agent.ctx)
  if (agentValue !== undefined && agentValue !== null && agentValue?.__error === undefined) {
    return describeCompaction(agentValue, 'agent')
  }
  if (agentValue?.__error !== undefined) {
    return { available: false, scope: 'agent-error', reason: `agent.ctx.get('compaction') 抛错：${agentValue.__error}` }
  }
  const pluginValue = read(ctx)
  if (pluginValue?.__error !== undefined) {
    return { available: false, scope: 'plugin-error', reason: `插件作用域 ctx.get('compaction') 抛错：${pluginValue.__error}` }
  }
  if (pluginValue === undefined || pluginValue === null) {
    return {
      available: false, scope: 'unobserved',
      reason: '该 agent 的 preset 组合里没有可读到的 compaction（isolated/unobserved；不代表整体不存在）。',
      hasCompactIncremental: false,
    }
  }
  return describeCompaction(pluginValue, 'plugin-context')
}

/**
 * 去掉探测结果里的引擎实例（只留可序列化字段，避免把 ctx/config 带进日志）。
 * @param {object} probe - probeCompaction 结果。
 * @returns {object} 可序列化结果。
 */
export function serializableProbe(probe) {
  if (probe === null || typeof probe !== 'object') return { available: false }
  const { engine, ...rest } = probe
  return rest
}

/**
 * 只读读取**当前 agent 的 preset 定义**（公开 `agentPresets.composedPreset` + `readDocument`），
 * 只白名单提取 `compaction-basic` 的 `auto`/`thresholdRatio` 与同组是否有 `command-compact`；
 * ⛔ 不 dump 配置、不读凭据。整体引擎仍由 preset 负责，本插件不替换。
 * @param {object} ctx - 插件作用域 ctx。
 * @param {object} agent - 真实 agent。
 * @returns {Promise<object|undefined>} 白名单结果；宿主没有 agentPresets 时 undefined。
 */
export async function presetDefinitionProbe(ctx, agent) {
  const presets = (() => { try { return ctx?.get?.('agentPresets') } catch { return undefined } })()
  if (presets === undefined) return undefined
  let id
  try { id = presets.composedPreset?.(agent?.ctx) } catch { id = undefined }
  if (typeof id !== 'string' || id === '') return { id: null }
  let content
  try { content = (await presets.readDocument?.(id))?.content } catch { content = undefined }
  if (typeof content !== 'string') return { id }
  const auto = /\bauto:\s*(true|false)/.exec(content)?.[1]
  const threshold = /\bthresholdRatio:\s*([0-9.]+)/.exec(content)?.[1]
  return {
    id,
    hasCommandCompact: /(^|\s)id:\s*command-compact(\s|$)/m.test(content),
    compactionBasic: {
      auto: auto === undefined ? null : auto === 'true',
      thresholdRatio: threshold === undefined ? null : Number(threshold),
    },
  }
}

/**
 * 描述一个真实压缩引擎实例。
 * @param {object} engine - 引擎实例。
 * @param {'agent'|'root'} scope - 从哪个作用域读到。
 * @returns {object} 描述。
 */
function describeCompaction(engine, scope) {
  const constructorName = typeof engine.constructor?.name === 'string' ? engine.constructor.name : ''
  // 只记录白名单配置（够证明「整体自动压缩是否真的启用」），⛔ 不 dump 整个 config/provider。
  const rawConfig = engine?.config !== null && typeof engine?.config === 'object' ? engine.config : undefined
  const auto = typeof rawConfig?.auto === 'boolean' ? rawConfig.auto : undefined
  const thresholdRatio = typeof rawConfig?.thresholdRatio === 'number' ? rawConfig.thresholdRatio
    : (typeof engine?.options?.thresholdRatio === 'number' ? engine.options.thresholdRatio : undefined)
  return {
    engine,
    available: true,
    scope,
    constructorName,
    auto,
    thresholdRatio,
    hasCompactIncremental: typeof engine.compactIncremental === 'function',
    typeofCompactIncremental: typeof engine.compactIncremental,
    hasCompactIfNeeded: typeof engine.compactIfNeeded === 'function',
    hasCompactNow: typeof engine.compactNow === 'function',
    hasCompactRegion: typeof engine.compactRegion === 'function',
    engineLooksLikeBasic: /Basic/i.test(constructorName),
  }
}

/**
 * 真实增量 helper（compaction-basic 的 `runIncrementalCompaction`）会直接读这些 ctx 属性。
 * ⚠️ helper 真正必需的是 `llm / tokenMeter / sessions`（summarizeWithLlm 与 `ctx.sessions` 落盘）；
 * `compaction` 只是可选信息（helper 不靠它取引擎），缺失不算“假缺”。
 */
export const HELPER_SERVICE_NAMES = ['llm', 'tokenMeter', 'sessions', 'compaction']
/** helper 真正必需的服务（用于 helperMissing 判定）。 */
export const HELPER_REQUIRED_SERVICES = ['llm', 'tokenMeter', 'sessions']

/**
 * 给增量 helper 准备一个**经真实 Cordis 存取**的 ctx 外观：
 * 按服务逐个从 `scopes` 依次 `ctx.get(name)`（先 agent 作用域、再插件所在作用域），
 * 把服务做成外观对象上的自有属性，这样 helper 直接 `ctx.tokenMeter` / `ctx.llm` / `ctx.sessions`
 * 时不触发 “cannot get property ... without inject”，也不会抓全局。
 * 缺服务时属性为 undefined（helper 会自行报错，Host 保持 pending、如实报告缺口）。
 * @param {object|object[]} scopes - 作用域 ctx（可给数组，按优先级）。
 * @param {string[]} [names] - 需要的服务名。
 * @returns {object} 外观 ctx（原型取第一个作用域，事件/方法照常）。
 */
export function buildHelperContext(scopes, names = HELPER_SERVICE_NAMES) {
  const ordered = (Array.isArray(scopes) ? scopes : [scopes]).filter(scope => scope !== undefined && scope !== null)
  const base = ordered[0] ?? {}
  const facade = Object.create(base)
  for (const name of names) {
    let value
    for (const scope of ordered) {
      try { value = scope.get?.(name) } catch { value = undefined }
      if (value !== undefined) break
    }
    Object.defineProperty(facade, name, { value, configurable: true, enumerable: false, writable: false })
  }
  return facade
}

/** 显式指定专题绑定模块的环境变量名（本插件自己的名字，⛔ 不借用别人的私有变量）。 */
export const TOPIC_BINDING_ENV = 'WORK_ROUND_TOPIC_BINDING_MODULE'
/** 本插件目录（按模块位置算，⛔ 不用 cwd；冻结 release 里也成立）。 */
const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))
/** 权威专题绑定适配器的仓库内相对位置（`<…>/dsh-source/dsh-status-review/binding.mjs`）。 */
const BINDING_RELATIVE = ['dsh-status-review', 'binding.mjs']

/**
 * 专题绑定权威模块的默认候选路径：**只按显式结构根**枚举，⛔ 不读 `process.cwd()`、⛔ 不向上猜祖先。
 * ① `project-install`：已部署的研究项目 `<projectRoot>/install/dsh-status-review/binding.mjs`
 *    （`root` 参数就是项目根，适配器只读 `<root>/AutoDL实验/框架/state/topics.sqlite`，⛔ 不跨 scope 读库）；
 * ② `plugin-sibling`：本插件同级源码布局 `<pluginDir>/../dsh-status-review/binding.mjs`
 *    （插件在 `kernel/adapters/dsh-source/dsh-work-round/`，适配器在 `kernel/adapters/dsh-source/dsh-status-review/`）。
 * ⚠️ 冻结 release（`<pluginDir>/releases/<hash>/`）**没有**同级适配器 ⇒ 由 install.mjs 把**已核验的绝对路径**
 *    写进 profile 入口的 `topicBindingModule`（那才是它在默认位置解析的等价物），install.test.mjs 覆盖这条链。
 * @param {{projectRoot?: string, pluginDir?: string}} spec - 输入。
 * @returns {Array<{origin: 'project-install'|'plugin-sibling', path: string}>} 去重后的绝对路径候选（顺序即优先级）。
 */
export function topicBindingCandidates({ projectRoot, pluginDir = PLUGIN_DIR } = {}) {
  const candidates = []
  const push = (origin, specifier) => {
    if (typeof specifier !== 'string' || specifier === '') return
    const resolved = path.resolve(specifier)
    if (candidates.some(item => item.path === resolved)) return
    candidates.push({ origin, path: resolved })
  }
  if (typeof projectRoot === 'string' && projectRoot !== '') {
    push('project-install', path.join(projectRoot, 'install', ...BINDING_RELATIVE))
  }
  push('plugin-sibling', path.join(pluginDir, '..', ...BINDING_RELATIVE))
  return candidates
}

/**
 * 解析并**真实 import 核验**专题绑定模块（导出 `boundTopics(root, sessionId)` 才算可用）。
 * 顺序：显式 `config.topicBindingModule` > 显式环境变量 `WORK_ROUND_TOPIC_BINDING_MODULE` > 默认结构根候选。
 * ⚠️ 显式来源是**排他的**：配置写错就明确失败，⛔ 不静默回退到默认布局（否则「配置写错」会被悄悄掩盖）。
 * @param {object} spec - 输入。
 * @param {string} [spec.projectRoot] - 项目根（已部署布局的锚点）。
 * @param {string} [spec.pluginDir] - 插件目录（缺省本文件目录）。
 * @param {string} [spec.topicBindingModule] - 显式模块（绝对路径或 file: URL）。
 * @param {object} [spec.env] - 环境变量来源（缺省 process.env）。
 * @returns {Promise<{available: boolean, source: string|null, origin: string, sha256: string|null, fn?: Function,
 *   error: string|null, tried: Array<{origin: string, path: string, reason: string, file?: string}>}>} 解析结果。
 */
export async function resolveTopicBindingModule({ projectRoot, pluginDir = PLUGIN_DIR, topicBindingModule, env = process.env } = {}) {
  const tried = []
  const explicit = typeof topicBindingModule === 'string' && topicBindingModule !== '' ? topicBindingModule : undefined
  const envValue = typeof env?.[TOPIC_BINDING_ENV] === 'string' && env[TOPIC_BINDING_ENV] !== '' ? env[TOPIC_BINDING_ENV] : undefined
  const candidates = explicit !== undefined
    ? [{ origin: 'config', specifier: explicit }]
    : (envValue !== undefined
      ? [{ origin: 'env', specifier: envValue }]
      : topicBindingCandidates({ projectRoot, pluginDir }).map(item => ({ origin: item.origin, specifier: item.path })))
  for (const { origin, specifier } of candidates) {
    if (!(specifier.startsWith('file:') || path.isAbsolute(specifier))) {
      tried.push({ origin, path: specifier, reason: '不是绝对路径或 file: URL（⛔ 不按 cwd 解析）' })
      continue
    }
    const filePath = specifier.startsWith('file:') ? fileURLToPath(specifier) : specifier
    const url = specifier.startsWith('file:') ? specifier : pathToFileURL(filePath).href
    if (!fs.existsSync(filePath)) {
      tried.push({ origin, path: filePath, reason: '文件不存在', file: filePath })
      continue
    }
    try {
      const module = await import(url)
      const fn = typeof module?.boundTopics === 'function' ? module.boundTopics : undefined
      if (fn === undefined) {
        tried.push({
          origin, path: filePath, file: filePath,
          reason: `没有导出 boundTopics（导出：${Object.keys(module ?? {}).join('、') || '(无)'}）`,
        })
        continue
      }
      const sha256 = createHash('sha256').update(await fsp.readFile(filePath)).digest('hex')
      return { available: true, source: filePath, origin, sha256, fn, error: null, tried }
    } catch (error) {
      tried.push({ origin, path: filePath, file: filePath, reason: reasonOf(error) })
    }
  }
  const error = tried.length === 0
    ? '没有任何专题绑定模块候选（projectRoot 与 pluginDir 都为空）：⛔ 不做轮末压缩。'
    : `读不到专题绑定权威实现 boundTopics（已试：${tried.map(item => `${item.path} ← ${item.reason}`).join('；')}）：`
      + '⛔ 不做轮末压缩、不调摘要模型；可用 config.topicBindingModule 或环境变量 '
      + `${TOPIC_BINDING_ENV} 指定已核验的绝对路径（⛔ 不按 cwd 解析）。`
  return { available: false, source: null, origin: 'none', sha256: null, fn: undefined, error, tried }
}

/** 把一次解析失败压成可直接进诊断/状态的一行（⛔ 不写任何凭据）。 */
function bindingFailureText(topicBinding) {
  if (topicBinding.available === true) return null
  const tried = (topicBinding.tried ?? []).map(item => `${item.path} ← ${item.reason}`).join('；')
  return `${topicBinding.error ?? '不可用'}${tried === '' ? '' : `（候选：${tried}）`}`
}

/**
 * 挂载工作轮插件。
 * @param {object} ctx - Cordis 上下文（需要 agents/tools；llm/tokenMeter/sessions/compaction 作为增量 helper 的可选依赖）。
 * @param {object} [config] - 配置。
 * @param {string} [config.projectRoot] - 研究工作区绝对路径（必填；cwd、证据和状态边界）。
 * @param {string} [config.frameworkRoot] - 显式代码入口根绝对路径（缺省 projectRoot；不按 cwd/祖先发现）。
 * @param {string} [config.profileDir] - profile 目录（缺省按来源链）。
 * @param {string} [config.stateDir] - Host 状态目录（缺省 <profile>/.plugin-manager/state/work-round/<项目哈希>）。
 * @param {string} [config.scriptPath] - 固定脚本路径（缺省 <项目根>/AutoDL实验/tool/work_round.py）。
 * @param {string} [config.pythonExe] - Python 解释器（缺省 WORK_ROUND_PYTHON 或 python）。
 * @param {string} [config.attestKey] - 压缩确认密钥（缺省持久 attest.key；Python 侧同名 env WORK_ROUND_ATTEST_KEY）。
 * @param {string} [config.evidenceKey] - 配对证据密钥（缺省持久 evidence.key；**不同域**，Python 侧 WORK_ROUND_EVIDENCE_KEY）。
 * @param {number} [config.timeoutMs] - 单次 Python 调用超时。
 * @param {number} [config.toolTimeoutMs] - 工具级超时。
 * @param {number} [config.compactionMaxAttempts] - 自动压缩尝试上限。
 * @param {number} [config.compactionRetryDelayMs] - 重试间隔。
 * @param {number} [config.compactionTimeoutMs] - 单次压缩墙钟上限。
 * @param {boolean} [config.preflightStatus] - begin/resume 前是否先跑 status 证明无 pending（缺省 true）。
 * @param {string} [config.incrementalModule] - 可选：增量压缩公开函数所在模块（绝对路径或 file: URL），
 *        仅在原 ctx.compaction 缺对应模式的方法时使用；导出名 `runIncrementalCompaction({ctx,agent,end,owner},signal?)`。
 * @param {string} [config.evidenceDir] - 配对证据记录文件落点（项目根内相对目录，缺省 temp/work_round/evidence）。
 * @param {string} [config.topicBindingModule] - 范围门用的专题绑定模块（绝对路径或 file: URL，必须导出
 *        `boundTopics(root, sessionId)`）。**缺省按显式结构根发现**：`<projectRoot>/install/dsh-status-review/binding.mjs`
 *        → 插件同级 `<pluginDir>/../dsh-status-review/binding.mjs`；环境变量 `WORK_ROUND_TOPIC_BINDING_MODULE` 可覆盖；
 *        显式给了就不回退（写错直接 fail-closed，⛔ 不按 cwd 解析）。
 * @param {object} [dependencies] - 测试注入：defineTool / runPython / statFile / attestKey / evidenceKey / compaction / now。
 * @returns {Promise<void>}
 */
export async function apply(ctx, config = {}, dependencies = {}) {
  if (config.enabled === false) return
  if (typeof config.projectRoot !== 'string' || !path.isAbsolute(config.projectRoot)) {
    throw new Error('work-round 需要绝对路径 config.projectRoot（只在这个项目根内挂工具）。')
  }
  const projectRoot = await fsp.realpath(config.projectRoot)
  const profileDir = resolveProfileDir(ctx, config.profileDir)
  const projectKey = sha256Text(projectRoot.replaceAll('\\', '/').toLowerCase()).slice(0, 16)
  const stateDir = typeof config.stateDir === 'string' && config.stateDir !== ''
    ? path.resolve(config.stateDir)
    : path.join(profileDir ?? path.join(projectRoot, 'temp', 'work_round_host'), '.plugin-manager', 'state', 'work-round', projectKey)
  await fsp.mkdir(stateDir, { recursive: true })
  const spawnDir = path.join(stateDir, 'spawn')
  const nowMs = dependencies.now ?? (() => Date.now())
  const frameworkRoot = config.frameworkRoot ?? projectRoot
  if (typeof frameworkRoot !== 'string' || !path.isAbsolute(frameworkRoot)) {
    throw new Error('work-round 的 config.frameworkRoot 必须是显式绝对路径；省略时沿用 projectRoot。')
  }
  const scriptPath = config.scriptPath ?? defaultScriptPath(frameworkRoot)
    ?? path.join(frameworkRoot, 'AutoDL实验', 'tool', 'work_round.py')
  // 缺入口仍在调用时明确报错；现存入口在挂载前也必须通过白名单与真实路径检查。
  assertFixedScript({ projectRoot, frameworkRoot, scriptPath, exists: false })
  const pythonExe = resolvePythonExe(config.pythonExe)
  const timeoutMs = Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : DEFAULT_TIMEOUT_MS
  const toolTimeoutMs = Number.isFinite(config.toolTimeoutMs) && config.toolTimeoutMs > 0 ? config.toolTimeoutMs : 300000
  const maxAttempts = Number.isInteger(config.compactionMaxAttempts) && config.compactionMaxAttempts > 0
    ? config.compactionMaxAttempts : DEFAULT_MAX_COMPACTION_ATTEMPTS
  const retryDelayMs = Number.isFinite(config.compactionRetryDelayMs) && config.compactionRetryDelayMs >= 0
    ? config.compactionRetryDelayMs : DEFAULT_RETRY_DELAY_MS
  const compactionTimeoutMs = Number.isFinite(config.compactionTimeoutMs) && config.compactionTimeoutMs > 0
    ? config.compactionTimeoutMs : DEFAULT_COMPACTION_TIMEOUT_MS
  const preflightStatus = config.preflightStatus !== false
  const diagnosticsDir = typeof config.diagnosticsDir === 'string' && config.diagnosticsDir !== ''
    ? path.resolve(config.diagnosticsDir) : stateDir
  await fsp.mkdir(diagnosticsDir, { recursive: true })
  // 两把**不同域**的持久密钥（Python 侧分别读 WORK_ROUND_ATTEST_KEY / WORK_ROUND_EVIDENCE_KEY，
  // 直接用字符串 UTF-8 字节当 HMAC key；不派生、不十六进制解）。
  const attestKeyFile = path.join(stateDir, 'attest.key')
  const evidenceKeyFile = path.join(stateDir, 'evidence.key')
  const attestKey = dependencies.attestKey ?? (config.attestKey !== undefined ? String(config.attestKey) : await loadOrCreateAttestKey(attestKeyFile))
  const evidenceKey = dependencies.evidenceKey ?? (config.evidenceKey !== undefined ? String(config.evidenceKey) : await loadOrCreateAttestKey(evidenceKeyFile))
  if (typeof attestKey !== 'string' || attestKey.trim().length < 16) throw new Error('work-round 拿不到持久压缩确认密钥（config.attestKey / 状态目录 attest.key 都不可用或太短）。')
  if (typeof evidenceKey !== 'string' || evidenceKey.trim().length < 16) throw new Error('work-round 拿不到持久配对证据密钥（config.evidenceKey / 状态目录 evidence.key 都不可用或太短）。')
  if (attestKey.trim() === evidenceKey.trim()) throw new Error('压缩确认密钥与配对证据密钥必须不同域（不能复用同一个 secret）。')
  const statFile = dependencies.statFile ?? makeStatFile(projectRoot, fs)
  const runPython = dependencies.runPython ?? runFixedCommand
  const nowIso = () => new Date(nowMs()).toISOString()
  /** 每个会话一份 Host 侧视图；唯一权威仍是 Python 的 request_id。 */
  const sessions = new Map()
  /** sessionId → 本插件为该会话注册的工具/提示 fiber。 */
  const fibers = new Map()
  const mounting = new Set()
  /** 进行中的 ack（键 = session + round）：⛔ 同一轮绝不并发向 Python 发第二次 ack-compaction。 */
  const ackInFlight = new Map()
  let disposed = false

  const diagnostic = async (kind, data = {}) => {
    try {
      await fsp.appendFile(path.join(diagnosticsDir, 'events.jsonl'),
        JSON.stringify({ at: nowIso(), kind, ...data }) + '\n')
    } catch { /* 诊断失败不影响业务 */ }
  }

  // 每会话每轮一个文件。先落 pending 再异步投递；钩子按 roundId 幂等，覆盖外部提交后本地记账前崩溃的窗口。
  const attemptedFeedback = new Set()
  async function collectResearch(agent, targetCall) {
    const sessionId = sessionIdOf(agent)
    try {
      const dir = path.join(stateDir, 'research-feedback', sha256Text(sessionId))
      const jobs = new Map()
      for (const item of researchReceipts(sessionEventsOf(agent), sessionId, targetCall).values()) {
        jobs.set(`${sha256Text(item.roundId)}.json`, item)
      }
      if (!targetCall) {
        const files = await fsp.readdir(dir).catch(error => { if (error.code !== 'ENOENT') throw error; return [] })
        for (const file of files) if (/^[a-f0-9]{64}\.json$/.test(file) && !jobs.has(file)) jobs.set(file, undefined)
      }
      for (const [name, recovered] of jobs) {
        const file = path.join(dir, name)
        if (attemptedFeedback.has(file) || researchInFlight.has(file)) continue
        researchInFlight.add(file)
        let dispatching = false
        try {
          let record
          try { record = JSON.parse(await fsp.readFile(file, 'utf8')) } catch (error) {
            if (error.code !== 'ENOENT' || !recovered) throw error
            record = { sessionId, status: 'pending', item: recovered }
            await writeAtomic(file, JSON.stringify(record))
          }
          const { item } = record
          if (record.status !== 'pending' || record.sessionId !== sessionId || `${sha256Text(item.roundId)}.json` !== name
            || (recovered && !isDeepStrictEqual(item, recovered)) || typeof config.onResearchFinished !== 'function' || disposed) continue
          const { link, roundId, exp, summary, evidenceSha256 } = item
          const checked = normalizeResearchLink(link)
          attemptedFeedback.add(file)
          dispatching = true
          void Promise.resolve().then(async () => {
            if (config.resolveAuthorBinding || item.finishBinding !== undefined) {
              if (!item.finishBinding || !isDeepStrictEqual(item.finishBinding, await config.resolveAuthorBinding?.(agent))) {
                throw new Error('research binding mismatch')
              }
            }
            const result = await config.onResearchFinished({ agent, link: checked, roundId, exp, summary, evidenceSha256,
              ...(item.finishBinding === undefined ? {} : { finishBinding: item.finishBinding }) })
            if (result === false || result?.ok === false) throw new Error('反馈钩子未确认')
            await writeAtomic(file, JSON.stringify({ sessionId, status: 'delivered', item }))
          }).catch(error => diagnostic('research-feedback-pending', { session: sessionId, roundId, reason: reasonOf(error) }))
            .finally(() => researchInFlight.delete(file))
        } catch (error) {
          await diagnostic('research-feedback-record-error', { session: sessionId, name, reason: reasonOf(error) })
        } finally {
          if (!dispatching) researchInFlight.delete(file)
        }
      }
    } catch (error) {
      await diagnostic('research-feedback-error', { session: sessionId, reason: reasonOf(error) })
    }
  }

  /** 调一次固定 Python 脚本（唯一子进程入口；argv 已固定、stdio 走文件）。 */
  async function callPython(argv, { extraEnv, signal } = {}) {
    const result = await runPython({
      pythonExe, scriptPath, projectRoot, frameworkRoot,
      argv: hostEntryArgv({ projectRoot, frameworkRoot, scriptPath }, argv), timeoutMs, signal,
      extraEnv, spawnDir: path.join(spawnDir, 'runs'),
    })
    await diagnostic('python-call', {
      command: argv[0], exitCode: result?.spawn?.exitCode ?? null,
      stdoutBytes: result?.spawn?.stdoutBytes ?? null, stderrBytes: result?.spawn?.stderrBytes ?? null,
      outFile: result?.spawn?.outFile, errFile: result?.spawn?.errFile,
    })
    return result?.response ?? result
  }

  /**
   * 取压缩引擎（每次现取：basic backend 可能后加载/热替换）。
   * 真实 preset 的 compaction 是 agent 作用域（cordis:group + isolate），所以优先 agent.ctx，再退回 root。
   * @param {object} [agent] - 当前真实 agent。
   * @returns {object|undefined} 引擎实例。
   */
  const compactionEngine = agent => (dependencies.compaction !== undefined
    ? dependencies.compaction
    : probeCompaction(ctx, agent).engine)

  /**
   * 可选的增量压缩模块钩子（config.incrementalModule，绝对路径或 file: URL）。
   * ⛔ 不 new 引擎、不改原 ctx.compaction 服务；只在原服务缺增量方法时用模块导出的公开函数。
   * 兄弟当前公开接口：`runIncrementalCompaction({ctx, agent, end, owner:'turn'|'idle', policy?, sourceCommandId?}, signal?)`。
   */
  const incrementalModule = {
    configured: false, source: null, sha256: null, loaded: false, api: 'none', fn: undefined, exportNames: [], error: undefined,
  }
  if (config.incrementalModule !== undefined && config.incrementalModule !== null && config.incrementalModule !== '') {
    incrementalModule.configured = true
    try {
      if (typeof config.incrementalModule !== 'string') throw new Error('incrementalModule 必须是非空字符串（绝对路径或 file: URL）。')
      const specifier = config.incrementalModule
      let url
      if (specifier.startsWith('file:')) {
        url = specifier
        incrementalModule.source = specifier
      } else if (path.isAbsolute(specifier)) {
        url = pathToFileURL(specifier).href
        incrementalModule.source = specifier
      } else {
        throw new Error(`incrementalModule 只接受绝对路径或 file: URL（不接受裸包名/相对路径，避免解析到别处）：${specifier}`)
      }
      try {
        const filePath = url.startsWith('file:') ? fileURLToPath(url) : undefined
        if (filePath !== undefined && fs.existsSync(filePath)) incrementalModule.sha256 = sha256Text(await fsp.readFile(filePath))
      } catch { /* 哈希算不出不阻断，但会记进 loaded.json */ }
      const module = await import(url)
      incrementalModule.exportNames = Object.keys(module).filter(key => key !== 'default')
      incrementalModule.fn = typeof module.runIncrementalCompaction === 'function'
        ? module.runIncrementalCompaction
        : (typeof module.default?.runIncrementalCompaction === 'function' ? module.default.runIncrementalCompaction : undefined)
      incrementalModule.loaded = incrementalModule.fn !== undefined
      incrementalModule.api = incrementalModule.loaded ? 'runIncrementalCompaction' : 'none'
      if (!incrementalModule.loaded) {
        throw new Error(`模块没有导出 runIncrementalCompaction（导出：${incrementalModule.exportNames.join('、') || '(无)'}）。`)
      }
    } catch (error) {
      incrementalModule.loaded = false
      incrementalModule.api = 'none'
      incrementalModule.error = reasonOf(error)
      await diagnostic('incremental-module-unavailable', {
        source: incrementalModule.source, sha256: incrementalModule.sha256, reason: incrementalModule.error,
      })
    }
  }

  /**
   * 轮末增量压缩的**范围门**依赖：当前会话有效专题绑定的权威只读查询。
   * 复用仓库内既有实现 `dsh-status-review/binding.mjs` 的 `boundTopics(root, sessionId)`
   * （精确会话 ID、当前代际、open 任期、专题 active/paused），⛔ 不复制它的 SQL、不另立一套判据，
   * 也⛔ 不在这里 claim/recover/自动绑定专题（只读查询）。
   * 模块来源只走 `resolveTopicBindingModule`（显式配置 → 显式环境变量 → 显式结构根候选）；
   * ⛔ 不写死 `install/dsh-status-review/binding.mjs`（可移植核心仓布局里没有那层），也⛔ 不按 cwd 解析；
   * 解析不到/导入失败/没有 boundTopics 一律 fail-closed（不压缩），并把「试过哪里」如实报出来。
   */
  const topicBinding = { configured: false, source: null, origin: 'none', sha256: null, available: false, fn: undefined, error: undefined, tried: [] }
  {
    const injected = dependencies.boundTopics
    if (typeof injected === 'function') {
      topicBinding.configured = true
      topicBinding.source = 'injected:boundTopics'
      topicBinding.origin = 'injected'
      topicBinding.fn = injected
      topicBinding.available = true
    } else {
      topicBinding.configured = true
      const resolved = await resolveTopicBindingModule({
        projectRoot,
        topicBindingModule: config.topicBindingModule,
        // 显式传 process.env：注入面清晰，也便于测试不碰真实环境。
        env: process.env,
      })
      topicBinding.source = resolved.source
      topicBinding.origin = resolved.origin
      topicBinding.sha256 = resolved.sha256
      topicBinding.available = resolved.available === true
      topicBinding.fn = resolved.fn
      topicBinding.tried = resolved.tried ?? []
      topicBinding.error = resolved.available === true ? undefined : bindingFailureText(resolved)
      if (topicBinding.available !== true) {
        await diagnostic('topic-binding-unavailable', {
          source: topicBinding.source, origin: topicBinding.origin, sha256: topicBinding.sha256,
          reason: topicBinding.error, tried: topicBinding.tried.map(item => `${item.path} ← ${item.reason}`),
        })
      }
    }
  }

  /**
   * 每次安全点都重新核验「压缩范围」：本项目 + 根会话（本插件只给根会话挂工具）+ **当前有效专题绑定**。
   * ⛔ 不缓存绑定结论（绑定/解绑随下一次安全点生效）；⛔ 不自动绑定专题；读不到/读错一律 fail-closed。
   * @param {object} state - 会话状态。
   * @returns {Promise<{ok: boolean, code?: string, reason?: string, scope: object}>} 判定（scope 供诊断/status）。
   */
  async function compactionScopeOf(state) {
    const agent = state.agent
    const sessionId = (() => { try { return sessionIdOf(agent) } catch { return '' } })()
    const pending = state.pending
    const scope = {
      projectRoot, session: sessionId || null,
      exp: pending?.exp ?? state.exp ?? null, workline: pending?.workline ?? state.workline ?? null,
      round: pending?.roundId ?? null,
      rootSession: agent?.session?.header !== undefined && agent?.session?.header !== null,
      bindingSource: topicBinding.source, bindingOrigin: topicBinding.origin,
      bindingAvailable: topicBinding.available === true, bindingSha256: topicBinding.sha256, topics: [],
    }
    if (scope.rootSession !== true || sessionId === '') {
      return { ok: false, code: 'WORK_ROUND_SCOPE_NOT_ROOT_SESSION', scope, reason: '拿不到根会话身份：⛔ 不做轮末压缩（不调摘要模型）。' }
    }
    try {
      if (!eligible(agent)) {
        return { ok: false, code: 'WORK_ROUND_SCOPE_NOT_ROOT_SESSION', scope, reason: '当前不是本项目的根会话（子会话/其它目录）：⛔ 不做轮末压缩。' }
      }
    } catch (error) {
      return { ok: false, code: 'WORK_ROUND_SCOPE_NOT_ROOT_SESSION', scope, reason: `根会话判定失败：${reasonOf(error)}。⛔ 不做轮末压缩。` }
    }
    if (topicBinding.available !== true || typeof topicBinding.fn !== 'function') {
      return {
        ok: false, code: 'WORK_ROUND_TOPIC_BINDING_UNAVAILABLE', scope,
        reason: `读不到专题绑定权威查询（${topicBinding.source ?? '(未配置)'}：${topicBinding.error ?? '不可用'}）：`
          + '⛔ 不调摘要模型、不 ack；若有未确认轮次则保留其 pending（不清、不猜完成）。',
      }
    }
    let rows
    try {
      rows = await topicBinding.fn(projectRoot, sessionId)
    } catch (error) {
      return {
        ok: false, code: 'WORK_ROUND_TOPIC_BINDING_FAILED', scope,
        reason: `专题绑定查询失败（${reasonOf(error)}）：⛔ 不做轮末压缩（不调摘要模型）；`
          + '⛔ 不自动为压缩绑定专题（绑定沿用既有专题接手流程）；若有未确认轮次则保留其 pending。',
      }
    }
    // 2026-12-14：同一待确认请求不能跨专题或任期。绑定行顺序不具有语义。
    const bare = id => typeof id === 'string' ? id.replace(/^session-/, '') : ''
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== 'string' || !row.id.trim()
      || !Number.isSafeInteger(row.generation) || row.generation < 0
      || (row.session_id !== undefined && bare(row.session_id) !== bare(sessionId)))
      || new Set(rows.map(row => row.id)).size !== rows.length) {
      return { ok: false, code: 'WORK_ROUND_TOPIC_BINDING_FAILED', scope, reason: '专题绑定记录不完整、重复或会话不匹配，保留待确认状态。' }
    }
    const topics = rows.map(row => row.id)
    scope.topics = topics
    scope.bindingIdentity = JSON.stringify([sessionId, rows.map(row => JSON.stringify([row.id, row.generation])).sort()])
    if (topics.length === 0) {
      return {
        ok: false, code: 'WORK_ROUND_NO_TOPIC_BINDING', scope,
        reason: '本会话当前没有有效专题绑定（active/paused · 当前代际 · open 任期）：⛔ 不做轮末压缩、不调摘要模型；'
          + '如果有未确认的轮次，则保留其 pending（不清、不猜完成），绑定后下一次安全点自动继续。'
          + '⛔ 不自动为压缩绑定专题；绑定沿用既有专题接手流程。',
      }
    }
    return { ok: true, scope }
  }

  // 2026-12-14：仅拒绝范围漂移；此指纹不是专题绑定、压缩证明或工作轮确认。
  async function matchesInitialBinding(sessionId, request, identity, create) {
    const key = sha256Text(JSON.stringify([sessionId, request]))
    const dir = path.join(stateDir, 'confirmation-bindings')
    const file = path.join(dir, `${key}.sha256`)
    const expected = sha256Text(JSON.stringify(['work-round-binding/v1', key, projectRoot, identity]))
    try {
      if (create) {
        await fsp.mkdir(dir, { recursive: true })
        try {
          const handle = await fsp.open(file, 'wx', 0o600)
          try { await handle.writeFile(expected); await handle.sync() } finally { await handle.close() }
        } catch (error) { if (error.code !== 'EEXIST') throw error }
      }
      const stat = await fsp.lstat(file)
      return stat.isFile() && stat.nlink === 1 && stat.size === 64 && await fsp.readFile(file, 'utf8') === expected
    } catch { return false }
  }

  /** 增量压缩能力快照（供工具返回/loaded.json/probe）：服务方法优先，模块函数兜底。 */
  function incrementalCapability(agent) {
    const probe = dependencies.compaction !== undefined
      ? { engine: dependencies.compaction, scope: 'injected', available: true }
      : probeCompaction(ctx, agent)
    const engine = probe.engine
    const serviceScope = probe.scope
    const serviceCtx = ctx
    const hasTurn = typeof engine?.compactIncremental === 'function'
    const hasIdle = typeof engine?.compactIncrementalNow === 'function'
    const hasModule = incrementalModule.loaded === true && typeof incrementalModule.fn === 'function'
    const helperDependencies = Object.fromEntries(HELPER_SERVICE_NAMES.map(name => {
      let present = false
      for (const scope of [agent?.ctx, ctx]) {
        try { present = scope?.get?.(name) !== undefined } catch { present = false }
        if (present) break
      }
      return [name, present]
    }))
    const provider = hasTurn || hasIdle
      ? (hasIdle ? `${serviceScope}.compaction.compactIncrementalNow/compactIncremental` : `${serviceScope}.compaction.compactIncremental`)
      : (hasModule ? 'incrementalModule.runIncrementalCompaction' : 'none')
    return {
      engineAvailable: engine !== undefined && engine !== null,
      serviceScope,
      constructorName: typeof engine?.constructor?.name === 'string' ? engine.constructor.name : '',
      engineAuto: probe.auto,
      engineThresholdRatio: probe.thresholdRatio,
      serviceTurn: hasTurn, serviceIdle: hasIdle,
      moduleConfigured: incrementalModule.configured, moduleLoaded: hasModule,
      moduleSource: incrementalModule.source, moduleSha256: incrementalModule.sha256,
      moduleApi: incrementalModule.api, moduleExportNames: incrementalModule.exportNames,
      moduleError: incrementalModule.error,
      helperDependencies,
      // helper 真正必需的是 llm/tokenMeter/sessions；compaction 缺失不算缺口。
      helperMissing: HELPER_REQUIRED_SERVICES.filter(name => helperDependencies[name] !== true),
      usable: hasTurn || hasIdle || hasModule,
      provider,
      originalOverallServiceUntouched: true,
    }
  }

  /**
   * 调一次增量压缩：只走**公开**入口（服务方法或模块导出的公开函数），不 new 引擎、不改原服务。
   * @param {'turn'|'idle'} mode - 模式。
   * @param {object} agent - 真实 agent。
   * @param {number} end - finish 结果边界 seq。
   * @param {AbortSignal} signal - 取消信号。
   * @returns {Promise<unknown>} 引擎/模块返回值（由 normalizeIncrementalOutcome 规整）。
   */
  async function runIncremental(mode, agent, end, signal, after) {
    const engine = compactionEngine(agent)
    // 在 request 里带上 retained 前缀末边界（引擎会从它之后选段；没有就按缺省）。
    const request = Number.isSafeInteger(after) ? { end, after } : { end }
    if (mode === 'turn' && typeof engine?.compactIncremental === 'function') {
      return await engine.compactIncremental(agent, request, signal)
    }
    if (mode === 'idle' && typeof engine?.compactIncrementalNow === 'function') {
      return await engine.compactIncrementalNow(agent, request, signal)
    }
    if (incrementalModule.loaded === true && typeof incrementalModule.fn === 'function') {
      // ⚠️ 真实 helper 直接读 ctx.tokenMeter / ctx.llm / ctx.sessions；我们的 fiber 没声明这些（Cordis 无 optional inject），
      // 所以传一个**经 ctx.get 组装**的外观，避免生产里 "cannot get property ... without inject"。
      return await incrementalModule.fn({
        ctx: buildHelperContext([agent?.ctx, ctx]), agent, end, owner: mode, ...(Number.isSafeInteger(after) ? { after } : {}),
      }, signal)
    }
    throw fail('WORK_ROUND_COMPACTION_API_MISSING',
      mode === 'idle'
        ? `没有可用的 idle 增量压缩入口：ctx.compaction ${engine === undefined || engine === null ? '不存在' : `（${engine?.constructor?.name ?? '未知类'}）没有 compactIncrementalNow`}，`
          + `incrementalModule ${incrementalModule.configured ? `已配置但不可用（${incrementalModule.error ?? '未导出 runIncrementalCompaction'}）` : '未配置'}。`
          + '⛔ 不会拿 turn 模式的方法在 idle 时代跑，也不假 ack。'
        : `没有可用的 turn 增量压缩入口：ctx.compaction ${engine === undefined || engine === null ? '不存在' : `（${engine?.constructor?.name ?? '未知类'}）没有 compactIncremental`}，`
          + `incrementalModule ${incrementalModule.configured ? `已配置但不可用（${incrementalModule.error ?? '未导出 runIncrementalCompaction'}）` : '未配置'}。`
          + '⛔ Host 不会自己造压缩结果，也不会假 ack。')
  }

  /**
   * 写证据文件（确定性路径，重试同内容）。
   * @param {object} spec - 输入。
   * @returns {Promise<object>} 路径与 sha。
   */
  /** 配对证据记录文件的仓库内相对目录（Python 只接受仓库内相对 path）。 */
  const evidenceDirRel = (typeof config.evidenceDir === 'string' && config.evidenceDir !== ''
    ? config.evidenceDir.replaceAll('\\', '/') : 'temp/work_round/evidence').replace(/\/+$/, '')
  const roundRelDir = (exp, roundId) => `${evidenceDirRel}/${exp}/${roundId}`

  /**
   * 把一条 host_attested 的配对事实落成仓库内文件（Python 从 path 读字节并绑 sha256）。
   * @param {object} spec - 输入。
   * @returns {Promise<{relPath: string, sha256: string}>} 相对路径与字节 sha256。
   */
  async function writeHostRecord({ exp, roundId, criterion, callId, record }) {
    // 文件名只放判据哈希 + 安全调用 id：Windows 非法字符与超长判据都不进文件名；
    // ⛔ 不改 record.criterion / 条目的 criterion 原文，判据匹配语义不变。
    const relPath = `${roundRelDir(exp, roundId)}/${hostRecordFileName(criterion, callId)}`
    const text = JSON.stringify(record, null, 2) + '\n'
    await writeAtomic(path.join(projectRoot, relPath), text)
    return { relPath, sha256: sha256Text(text) }
  }

  /**
   * 写证据数组文件（Host 自己的核验清单，放在 Host 状态目录，经 `@路径` 交给 Python 读取）。
   * @param {object} spec - 输入。
   * @returns {Promise<object>} 路径与 sha。
   */
  async function writeEvidenceFile({ sessionId, roundId, entries }) {
    const roundKey = sha256Text(`${sessionId}\n${roundId}`).slice(0, 16)
    const text = evidenceBytes(entries)
    const file = path.join(stateDir, 'evidence', roundKey, `${roundId}.evidence.json`)
    await writeAtomic(file, text)
    return { path: file, sha256: sha256Text(text), text }
  }

  /**
   * 写本轮 summary 副本到**仓库内**（证词里的 summary_path 必须能在仓库内复核）。
   * @param {object} spec - 输入。
   * @returns {Promise<object>} 相对路径与 sha。
   */
  async function writeSummaryFile({ exp, roundId, summary }) {
    const relPath = `${roundRelDir(exp, roundId)}/${roundId}.summary.txt`
    await writeAtomic(path.join(projectRoot, relPath), summary)
    return { relPath, sha256: sha256Text(summary) }
  }

  /** Python 子进程环境里的两把密钥（不同域；⛔ 不写日志、不出现在工具返回）。 */
  const pythonKeyEnv = () => ({ [ATTEST_KEY_ENV]: attestKey.trim(), [EVIDENCE_KEY_ENV]: evidenceKey.trim() })

  /** 宿主 sessions 服务（flush 落盘用；走 ctx.get 避免要求 inject，缺失时拒绝确认）。 */
  const sessionsService = dependencies.sessions ?? (() => {
    try { return ctx.get?.('sessions') } catch { return undefined }
  })()

  // ── retained 前缀边界（短段保留原文后，下一次增量压缩从它之后开始，避免每轮重复付摘要调用） ──
  // 持久化到 Host 状态目录；重载后恢复。整体成功压缩已覆盖该边界 ⇒ 清掉（改按新 checkpoint 继续）。
  const retainedFile = path.join(stateDir, 'retained-boundaries.json')
  const retainedMap = await (async () => {
    try {
      const parsed = JSON.parse(await fsp.readFile(retainedFile, 'utf8'))
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch { return {} }
  })()
  const retainedKeyOf = (sessionId, workline) => `${sessionId}\n${workline ?? ''}`
  const persistRetained = async () => writeAtomic(retainedFile, JSON.stringify(retainedMap, null, 2) + '\n')

  // ── 「Python 已确认压缩」的账本（真实事故 round-202dcb843794dfa3：ack 成功 4 秒后 status 又把同一 finish
  //    从历史回执里 adopt 成 pending，于是反复向 Python 补确认一个**已确认**的轮，永远 ack-failed） ──
  // 规则：① ack 被 Python 接受 ⇒ 先落账本、再清内存 pending；
  //       ② 重建 pending（adoptPending / finish）**必须**既不在账本里，又经 Python status 确认它仍待压缩；
  //       ③ 清 pending 只能靠「账本」或「Python status 严格确认（同 session/round/request + acked_at + ack_trust=hmac）」，
  //          ⛔ 绝不因为 pending 列表为空就猜完成，也⛔ 绝不因为历史里有 finish 回执就重建已确认轮。
  const ackedFile = path.join(stateDir, 'acked-rounds.json')
  const ackedMap = await (async () => {
    try {
      const parsed = JSON.parse(await fsp.readFile(ackedFile, 'utf8'))
      return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch { return {} }
  })()
  const persistAcked = async () => writeAtomic(ackedFile, JSON.stringify(ackedMap, null, 2) + '\n')
  const ackedRecordOf = (sessionId, roundId) => ackedMap[ackLedgerKey(sessionId, roundId)]
  /**
   * 记一条「已被 Python 确认」的压缩（先落盘；写完才允许清 pending）。
   * @param {object} state - 会话状态。
   * @param {object} pending - 待压缩记录。
   * @param {{scope?: string, outcome?: string, source?: string}} spec - 确认来源。
   * @returns {Promise<boolean>} 是否成功落盘（失败只诊断，不阻断——Python 侧已经是权威）。
   */
  const recordAcked = async (state, pending, { scope, outcome, source } = {}) => {
    const sessionId = sessionIdOf(state.agent)
    const key = ackLedgerKey(sessionId, pending.roundId)
    ackedMap[key] = {
      session: sessionId, roundId: pending.roundId, requestId: pending.requestId ?? null,
      exp: pending.exp ?? null, workline: pending.workline ?? null,
      scope: scope ?? 'round', outcome: outcome ?? 'compacted', source: source ?? 'ack-accepted',
      ackedAt: nowIso(),
    }
    try {
      await persistAcked()
      return true
    } catch (error) {
      await diagnostic('acked-ledger-persist-failed', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null, reason: reasonOf(error),
      })
      return false
    }
  }
  /**
   * 只有「确实被 Python 确认」的轮才允许清 pending（⛔ 未确认的一律保留，不猜完成）。
   * @param {object} state - 会话状态。
   * @param {object} pending - 当前 pending。
   * @param {object} spec - 确认上下文。
   * @returns {Promise<boolean>} 是否清掉。
   */
  const clearConfirmedPending = async (state, pending, spec) => {
    await recordAcked(state, pending, spec)
    if (state.pending === pending) state.pending = undefined
    state.activeRoundId = undefined
    return state.pending === undefined
  }
  const retainedOf = state => retainedMap[retainedKeyOf(sessionIdOf(state.agent), state.workline)]
    ?? retainedMap[retainedKeyOf(sessionIdOf(state.agent), undefined)]
  /**
   * 本会话**所有**工作线已证明的 retained 边界里最大的 afterSeq（⛔ 不跨 session）。
   * 增量选段对象是整个 session，所以同 session 合法切到另一独立工作线后也要用它，避免重复摘要已保留原文；
   * 各线 proof 记录本身仍用于各自 pending 的重试 ack。
   * @param {object} state - 会话状态。
   * @returns {number|undefined} 最大 afterSeq。
   */
  const retainedAfterOf = state => {
    const prefix = `${sessionIdOf(state.agent)}\n`
    let max
    for (const [key, record] of Object.entries(retainedMap)) {
      if (!key.startsWith(prefix)) continue
      if (!Number.isSafeInteger(record?.afterSeq)) continue
      if (max === undefined || record.afterSeq > max) max = record.afterSeq
    }
    return max
  }
  /**
   * 保存 retained 证明（**先落盘再 ack**）：写失败直接抛错，调用方不得 ack。
   * 记录含真实 finishResultSeq、typed 非收缩载荷与 acked 标记；下一轮请求从 afterSeq 之后开始。
   * @param {object} state - 会话状态。
   * @param {object} record - `{afterSeq, roundId, proof}`。
   * @returns {Promise<void>} 无返回值（失败抛出）。
   */
  const saveRetainedProof = async (state, { afterSeq, roundId, proof }) => {
    if (!Number.isSafeInteger(afterSeq)) throw new Error(`retained 边界的 afterSeq 不是安全整数：${JSON.stringify(afterSeq)}`)
    const key = retainedKeyOf(sessionIdOf(state.agent), state.workline)
    const previous = retainedMap[key]
    retainedMap[key] = {
      afterSeq, roundId, exp: state.exp ?? null, workline: state.workline ?? null,
      acked: false, proof, at: nowIso(),
    }
    try {
      await persistRetained() // ⛔ 不吞错：写不进去就不允许 ack
    } catch (error) {
      // 写失败必须回滚内存，否则下一次会用「没落盘」的证明直接 ack。
      if (previous === undefined) delete retainedMap[key]
      else retainedMap[key] = previous
      throw error
    }
  }

  /**
   * ack 成功后才把记录标成 acked；写失败只诊断（记录仍留在盘上，after 照常生效，ack 已幂等）。
   * @param {object} state - 会话状态。
   * @param {string} roundId - 轮 id。
   * @returns {Promise<boolean>} 是否成功标记。
   */
  const markRetainedAcked = async (state, roundId) => {
    const key = retainedKeyOf(sessionIdOf(state.agent), state.workline)
    const record = retainedMap[key] ?? retainedMap[retainedKeyOf(sessionIdOf(state.agent), undefined)]
    if (record === undefined || record.roundId !== roundId) return false
    record.acked = true
    record.ackedAt = nowIso()
    try {
      await persistRetained()
      return true
    } catch (error) {
      await diagnostic('retained-acked-mark-failed', { session: sessionIdOf(state.agent), roundId, reason: reasonOf(error) })
      return false
    }
  }

  /**
   * 已保存的 retained 证明（同一轮且尚未 acked 成功时可直接重试 ack，不必重新跑摘要）。
   * @param {object} state - 会话状态。
   * @param {object} pending - 待压缩轮。
   * @returns {object|undefined} 证明记录。
   */
  const retainedProofFor = (state, pending) => {
    const record = retainedOf(state)
    if (record === undefined || record.roundId !== pending.roundId) return undefined
    if (!Number.isSafeInteger(record.afterSeq)) return undefined
    return record
  }

  /**
   * 成功的整体压缩已覆盖 retained 边界 ⇒ 清掉它（后续按新 checkpoint 继续，不重送旧原文）。
   * 扫描本会话**所有工作线**的记录（增量选段是整个 session）；⛔ 不跨 session。
   * ⚠️ 只有 `compaction/end` **真实存在且无 error** 才算成功覆盖（缺 end 不算）；清除写失败时保留旧记录并报告。
   * @param {object} state - 会话状态。
   * @param {object} facts - 会话事实表。
   * @returns {Promise<boolean>} 是否真的清掉。
   */
  const forgetRetainedIfCovered = async (state, facts) => {
    const sessionId = sessionIdOf(state.agent)
    const prefix = `${sessionId}\n`
    const coveredKeys = []
    const coveredAfter = []
    for (const [key, record] of Object.entries(retainedMap)) {
      if (!key.startsWith(prefix)) continue
      if (!Number.isSafeInteger(record?.afterSeq)) continue
      const covered = facts.summaries.some(summary => {
        const ended = facts.compactionEnds.get(summary.compactionId)
        return summary.shadowedSeqs.includes(record.afterSeq) && ended !== undefined && ended.error === undefined
      })
      if (covered) { coveredKeys.push(key); coveredAfter.push(record.afterSeq) }
    }
    if (coveredKeys.length === 0) return false
    // 先写盘成功，再从内存删；写失败保留旧记录并报告（不能假装清掉）。
    const next = { ...retainedMap }
    for (const key of coveredKeys) delete next[key]
    try {
      await writeAtomic(retainedFile, JSON.stringify(next, null, 2) + '\n')
    } catch (error) {
      await diagnostic('retained-forget-persist-failed', {
        session: sessionId, workline: state.workline ?? null, afterSeqs: coveredAfter, reason: reasonOf(error),
      })
      return false
    }
    for (const key of coveredKeys) delete retainedMap[key]
    await diagnostic('retained-boundary-forgotten', {
      session: sessionId, workline: state.workline ?? null, afterSeqs: coveredAfter,
    })
    return true
  }

  /**
   * ack 前强制把当前会话的 checkpoint **真正落盘**：turn 模式的 compactIncremental 只提交内存，
   * idle 的 flush 失败也可能留下 summary/end 事件；不落盘就 ack 会让「持久化失败」在下次被 overall 误判为已覆盖。
   * @param {object} state - 会话状态。
   * @returns {Promise<{ok: boolean, code?: string, reason?: string}>} 结果（失败必须保持 pending）。
   */
  async function flushSessionBeforeAck(state) {
    if (typeof sessionsService?.flush !== 'function') {
      return {
        ok: false, code: 'WORK_ROUND_FLUSH_UNAVAILABLE',
        reason: '宿主没有可用的 ctx.sessions.flush：无法证明 checkpoint 已落盘，⛔ 不确认（轮保持待压缩）。',
      }
    }
    try {
      // 宿主契约：`flush(session): Promise<boolean>` —— 只有 `true` 表示至少有一个 durability listener 参与。
      // `false`（没有存储 listener）/抛错/缺方法都**不算**已落盘。
      const confirmed = await sessionsService.flush(state.agent.session)
      if (confirmed !== true) {
        return {
          ok: false, code: 'WORK_ROUND_FLUSH_NOT_CONFIRMED',
          reason: `ctx.sessions.flush 返回 ${JSON.stringify(confirmed)}（需要 true 才算至少一个 durability listener 参与）：⛔ 不确认（轮保持待压缩）。`,
        }
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, code: 'WORK_ROUND_FLUSH_FAILED', reason: `会话落盘失败：${reasonOf(error)}。⛔ 不确认（轮保持待压缩）。` }
    }
  }

  /**
   * 从本轮 begin 调用定位证据边界。
   * @param {object} facts - 事实表。
   * @param {string} roundId - 轮 id。
   * @param {string} sessionId - 会话 id（诊断用）。
   * @returns {{begin: object}} 定位结果。
   */
  function requireRoundBegin(facts, roundId, sessionId) {
    const begin = findRoundBegin(facts, roundId)
    if (begin === undefined) {
      throw fail('WORK_ROUND_BEGIN_NOT_FOUND',
        `本会话（${sessionId}）历史里找不到轮 ${roundId} 的 begin 调用+配对结果：不能开始 finish。`
        + '⛔ 不接受跨会话/跨轮证据，也不接受模型口头声明已开轮。')
    }
    return begin
  }

  /**
   * 把一条 finish 结果（Host 自己写的 JSON）解析回来，供崩溃/重载后恢复 pending。
   * @param {object} event - finish 的 tool/result 事件。
   * @returns {object|undefined} 恢复所需字段。
   */
  function finishReceiptFromResult(event) {
    try {
      const text = (event?.data?.message?.content ?? [])
        .filter(block => block?.type === 'text' && typeof block.text === 'string')
        .map(block => block.text).join('\n')
      const parsed = JSON.parse(text)
      if (parsed?.tool !== TOOL || parsed?.status !== 'finished_awaiting_compaction') return undefined
      const pending = parsed?.pending
      if (typeof pending?.request_id !== 'string' || typeof pending?.round_id !== 'string') return undefined
      if (typeof pending?.summary !== 'string' || typeof pending?.evidence_path !== 'string') return undefined
      return pending
    } catch {
      return undefined
    }
  }

  /** 确保证据/摘要文件在盘上（恢复路径用：文件丢了就按 Host 自己记的条目重写）。 */
  async function ensureEvidenceFiles(recovered) {
    const exp = recovered.exp ?? recovered.exp_id ?? ''
    const roundKey = sha256Text(`${recovered.session_id}\n${recovered.round_id}`).slice(0, 16)
    const dir = path.join(stateDir, 'evidence', roundKey)
    const evidencePath = path.join(dir, `${recovered.round_id}.evidence.json`)
    const summaryRelPath = `${roundRelDir(exp, recovered.round_id)}/${recovered.round_id}.summary.txt`
    const evidenceText = Array.isArray(recovered.evidence_entries)
      ? evidenceBytes(recovered.evidence_entries)
      : undefined
    if (evidenceText !== undefined && sha256Text(evidenceText) === recovered.evidence_sha256) {
      try { await fsp.access(evidencePath) } catch { await writeAtomic(evidencePath, evidenceText) }
    } else {
      const existing = await fsp.readFile(evidencePath, 'utf8').catch(() => undefined)
      if (existing === undefined) {
        throw fail('WORK_ROUND_RESTORE_EVIDENCE',
          `恢复待压缩轮 ${recovered.round_id} 时证据文件不在盘上，且没有可重写的 Host 证据条目：`
          + '请用同一 round_id 再调一次 finish（Python 侧幂等，不会重做实验），Host 会重新核验证据。')
      }
    }
    try { await fsp.access(path.join(projectRoot, summaryRelPath)) } catch {
      await writeAtomic(path.join(projectRoot, summaryRelPath), recovered.summary)
    }
    return { evidencePath, summaryPath: summaryRelPath, evidenceText }
  }

  // ── 动作实现 ────────────────────────────────────────────────────────────────

  /**
   * begin / resume：先证明「没有未完成的轮末压缩」，再由 Python 开轮。
   * @param {object} state - 会话状态。
   * @param {object} request - 规整后的请求。
   * @param {object} exec - 工具执行上下文。
   * @param {boolean} resumed - 是否是 resume。
   * @returns {Promise<object>} 结果。
   */
  async function beginRound(state, request, exec, resumed) {
    const agent = exec.agent
    const sessionId = sessionIdOf(agent)
    if (state.pending !== undefined) {
      throw fail('WORK_ROUND_PENDING',
        `本会话还有未完成的轮末压缩（round=${state.pending.roundId}，request_id=${state.pending.requestId}）：`
        + '⛔ 不得开始新轮。压缩在下一个 agent/pre-step 或 idle 安全点由 Host 执行；'
        + '失败也不会退回未结束，先看 work_round status 的原因。')
    }
    // 已有一轮未结束：只允许**同一冻结身份**的重放（Python begin 幂等返回原 round_id），
    // 其它 begin 一律拒（⛔ 不允许靠 begin 覆盖未结束的轮）。resume 不受此限（由 resumeRound 核 Python 的 paused 状态）。
    let replayOfOpenRound = false
    if (state.activeRoundId !== undefined) {
      const previousFacts = readFacts(sessionEventsOf(agent))
      const original = findRoundBegin(previousFacts, state.activeRoundId)?.call.argumentsParsed
      replayOfOpenRound = isSameBeginPayload(previousFacts, request)
        && isDeepStrictEqual(original?.research_link, request.researchLink)
        && original?.research_informal === request.researchInformal
      if (!replayOfOpenRound) {
        throw fail('WORK_ROUND_ROUND_OPEN',
          `本会话的轮 ${state.activeRoundId} 还没结束：先 finish（或用 pause）再开新轮。`
          + '⛔ 不能靠 begin 覆盖一个未结束的轮；同一身份的重放会被 Python 幂等接收。')
      }
    }
    if (preflightStatus) {
      let statusResponse
      try {
        statusResponse = await callPython(pythonArgv('status', { exp: request.exp, workline: request.workline }), { signal: exec.signal })
      } catch (error) {
        throw fail('WORK_ROUND_STATUS_UNAVAILABLE',
          `开新轮前必须先确认没有未完成压缩，但 status 调用失败：${reasonOf(error)}。`
          + '⛔ 证明不了「没有 pending」就不开新轮。', { cause: error })
      }
      const blocking = blockingPending(pendingFromStatus(statusResponse), { sessionId, workline: request.workline })
      if (blocking.length > 0) {
        const ids = blocking.map(item => item.roundId ?? item.requestId ?? '(未知)').join('、')
        throw fail('WORK_ROUND_PENDING',
          `Python 报告仍有未完成的轮末压缩（${ids}）：⛔ 不得开新轮。`
          + '等 Host 在安全点 ack 完成（或 retained 结果）后再 begin。')
      }
    }
    let planPath
    if (request.plan !== undefined) {
      const resolved = resolveWithin(projectRoot, request.plan)
      if (!resolved.ok) throw fail('WORK_ROUND_PLAN', `plan 路径不合法：${resolved.reason}`)
      if (!fs.existsSync(resolved.abs) || !fs.statSync(resolved.abs).isFile()) {
        throw fail('WORK_ROUND_PLAN', `plan 文件不存在或不是普通文件：${resolved.rel}`)
      }
      planPath = resolved.abs
    }
    // 防换标签绕过：默认串行工作线由**真实会话历史**里的 begin 绑定派生（不是模型本轮口头声明）。
    // 同一会话同一 exp 不允许改 workline；跨 exp 换线必须 independent_of + 独立 objective。
    const binding = deriveWorklineBinding(sessionEventsOf(agent), request.exp)
      ?? (state.boundWorkline === undefined ? undefined : { workline: state.boundWorkline, exp: state.exp })
    const switchCheck = checkWorklineSwitch({
      binding, exp: request.exp, workline: request.workline,
      independentOf: request.independentOf, objective: request.objective,
    })
    if (!switchCheck.ok) {
      await diagnostic('workline-switch-rejected', {
        session: sessionId, exp: request.exp, workline: request.workline,
        bound: binding?.workline ?? null, code: switchCheck.code,
      })
      throw fail(switchCheck.code ?? 'WORK_ROUND_WORKLINE_SWITCH', switchCheck.reason ?? '工作线切换被拒。')
    }
    const response = await callPython(pythonArgv('begin', {
      exp: request.exp, sessionId, workline: request.workline,
      workType: request.workType,
      planPath, objective: request.objective, criterions: request.criterions,
    }), { signal: exec.signal })
    const roundId = requireRoundId(response)
    const workType = response?.work_type ?? request.workType ?? 'research'
    const research = workType === 'research' ? researchFields(workType, request) : {}
    state.roundContract = { ...roundContractFrom(response, request, roundId), ...research }
    state.exp = request.exp
    state.workline = request.workline
    state.boundWorkline = request.workline
    state.boundExp = request.exp
    state.independentOf = switchCheck.independent === true ? request.independentOf : undefined
    state.activeRoundId = roundId
    state.beginCallId = exec.callId
    state.paused = false
    state.roundVerdict = undefined
    await diagnostic('round-begun', {
      session: sessionId, exp: request.exp, workline: request.workline, round: roundId,
      resumed: false, replayed: response?.replayed === true, replayOfOpenRound,
      beginCallId: exec.callId,
      pythonState: typeof response.state === 'string' ? response.state : null,
    })
    return {
      ok: true, action: resumed ? 'resume' : 'begin', resumed, ...research,
      exp: request.exp, workline: request.workline, round_id: roundId,
      session: sessionId,
      next: `本轮已开始（round_id=${roundId}，work_type=${response?.work_type ?? request.workType ?? '未知'}）。做完这一轮后用 work_round finish 交回真实证据；`
        + '轮末压缩由 Host 在下一个安全点自动完成，⛔ 不要为压缩重做实验。',
      python: response,
    }
  }

  /**
   * finish / pause：Host 先核验证据，再让 Python 记录轮末并进入待压缩。
   * @param {object} state - 会话状态。
   * @param {object} request - 规整后的请求。
   * @param {object} exec - 工具执行上下文。
   * @returns {Promise<object>} 结果。
   */
  async function finishRound(state, request, exec) {
    const agent = exec.agent
    const sessionId = sessionIdOf(agent)
    const events = sessionEventsOf(agent)
    const facts = readFacts(events)
    const begin = requireRoundBegin(facts, request.roundId, sessionId)
    let opened
    try { opened = JSON.parse(begin.result.text) } catch { opened = {} }
    const workType = opened?.python?.work_type ?? begin.call.argumentsParsed?.work_type ?? 'research'
    const research = researchFields(workType, request, opened ?? {})
    const verification = verifyEvidence({
      evidence: request.evidence ?? [],
      facts,
      beginResultSeq: begin.result.seq,
      projectRoot,
      statFile,
    })
    const gate = finishGate({ verdict: request.verdict, summary: request.summary, verification })
    if (!gate.ok) {
      await diagnostic('finish-rejected', {
        session: sessionId, roundId: request.roundId, code: gate.code, issues: verification.issues?.slice(0, 8),
      })
      throw fail(gate.code, gate.reason, { issues: verification.issues ?? [] })
    }
    // 证据签名（Python 契约）：host_attested 必须落在**仓库内**文件上，并把 path/sha256 绑进嵌套签名；
    // 证据密钥与压缩确认密钥是两把不同 secret（不同 env，不同域）。
    const finishCall = facts.calls.get(exec.callId)
    const issuedAt = Number.isFinite(finishCall?.time) ? new Date(finishCall.time).toISOString() : nowIso()
    const signedEntries = []
    for (const entry of verification.entries) {
      if (entry.kind !== 'host_attested') { signedEntries.push(entry); continue }
      const record = {
        protocol: 'work-round-evidence/1',
        exp: request.exp, round_id: request.roundId, session: sessionId,
        criterion: entry.criterion, call_id: entry.call_id, tool: entry.tool,
        pairing: entry.pairing, outcome: entry.outcome,
        recorded_by: ATTESTED_BY, issued_at: issuedAt,
      }
      const stored = await writeHostRecord({
        exp: request.exp, roundId: request.roundId, criterion: entry.criterion, callId: entry.call_id, record,
      })
      const bound = { ...entry, path: stored.relPath, sha256: stored.sha256 }
      signedEntries.push(signHostAttestedEntry({
        entry: bound, exp: request.exp, roundId: request.roundId, sessionId, secret: evidenceKey, issuedAt,
      }))
    }
    const evidence = await writeEvidenceFile({ sessionId, roundId: request.roundId, entries: signedEntries })
    const summary = await writeSummaryFile({ exp: request.exp, roundId: request.roundId, summary: request.summary })
    // 结束回执附带当时已核实的范围摘要；不把无绑定或不可查询误认作有效绑定。
    let authorBinding
    if (research.research_link && request.verdict !== 'paused' && config.resolveAuthorBinding) {
      try { authorBinding = JSON.parse(JSON.stringify(await config.resolveAuthorBinding(agent) ?? null)) }
      catch (error) {
        authorBinding = null
        await diagnostic('research-binding-error', { session: sessionId, reason: reasonOf(error) })
      }
    }
    const finishScope = await compactionScopeOf(state)
    const finishBinding = finishScope.ok ? sha256Text(finishScope.scope.bindingIdentity) : undefined
    const response = await callPython(pythonArgv('finish', {
      exp: request.exp, sessionId, roundId: request.roundId, verdict: request.verdict,
      evidencePath: evidence.path, summary: request.summary,
      pauseReason: request.pauseReason, blocker: request.blocker,
    }), { signal: exec.signal, extraEnv: pythonKeyEnv() })
    const { requestId } = requireFinishPending(response, request.roundId)
    state.exp = request.exp
    state.workline = state.workline ?? response.workline
    state.pending = makePending({
      requestId, roundId: request.roundId, exp: request.exp,
      workline: state.workline, sessionId,
      finishCallId: exec.callId, verdict: request.verdict,
      summary: request.summary, evidencePath: evidence.path,
      evidenceSha256: evidence.sha256, createdAt: nowIso(),
    })
    state.pending.finishBinding = finishBinding
    if (research.research_link) state.pending.researchLinked = true
    state.pending.summaryPath = summary.relPath
    state.pending.covers = [request.roundId]
    state.activeRoundId = undefined
    state.roundContract = undefined
    state.paused = false
    state.roundVerdict = request.verdict
    state.lastFinish = { roundId: request.roundId, verdict: request.verdict, at: nowIso(), requestId }
    await diagnostic('round-finished', {
      session: sessionId, exp: request.exp, round: request.roundId, verdict: request.verdict,
      requestId, finishCallId: exec.callId,
      evidence: {
        path: evidence.path, sha256: evidence.sha256, summary_path: summary.relPath,
        entries: signedEntries.length, met: verification.metCount,
      },
      pythonState: typeof response.state === 'string' ? response.state : null,
      nextSafePoint: 'next agent/pre-step turn mode or agent/status idle',
    })
    return {
      ok: true, action: 'finish', status: 'finished_awaiting_compaction', ...research,
      exp: request.exp, workline: state.workline ?? null, round_id: request.roundId, session: sessionId,
      verdict: request.verdict,
      pending: {
        request_id: requestId, round_id: request.roundId, exp: request.exp,
        workline: state.workline ?? null,
        summary: request.summary, evidence_path: evidence.path, evidence_sha256: evidence.sha256,
        binding_sha256: finishBinding, author_binding: authorBinding,
        evidence_entries: signedEntries, session_id: sessionId,
        summary_path: summary.relPath, summary_sha256: summary.sha256,
      },
      evidence: {
        entries: signedEntries.length, met: verification.metCount,
        host_verified: verification.hostVerifiedCount, file_verified: verification.fileVerifiedCount,
        inconclusive: verification.inconclusiveCount, issues: verification.issues,
        path: evidence.path, sha256: evidence.sha256,
        signed: true, protocol: 'work-round-evidence/1', signatureKey: 'WORK_ROUND_EVIDENCE_KEY',
      },
      verificationBoundary: '这里只核验证据的真实性/一致性（真实配对调用、真实产物 sha256、被引用的调用确实在本轮之后）。'
        + '自然语言验收（判据是否真的达成、实验是否有科学意义）仍由主 agent/人判定；evidence 存在不等于 scientific success。',
      next: '本轮已结束，进入「待轮末压缩」。⛔ 不要为压缩重做实验、不要重复 finish 同一件事；'
        + 'Host 会在下一个 agent/pre-step（turn 模式）或 idle 安全点调用增量压缩，成功后用证词让 Python ack。'
        + '如果压缩失败，轮状态仍是「已结束待压缩」，不会退回未结束。',
      python: response,
    }
  }

  /**
   * pause：暂停**不是**结束（Python 侧 state=paused，不写待压缩、仍占工作线，同 round_id 可 resume）。
   * @param {object} state - 会话状态。
   * @param {object} request - 规整后的请求（verdict 已被规整为 paused）。
   * @param {object} exec - 工具执行上下文。
   * @returns {Promise<object>} 结果。
   */
  async function pauseRound(state, request, exec) {
    const sessionId = sessionIdOf(exec.agent)
    const facts = readFacts(sessionEventsOf(exec.agent))
    requireRoundBegin(facts, request.roundId, sessionId)
    const reason = request.pauseReason ?? request.blocker
    if (typeof reason !== 'string' || reason.trim() === '') {
      throw fail('WORK_ROUND_PAUSE', 'pause 必须给 pause_reason 或 blocker（Python pause 要求 --reason）。')
    }
    const response = await callPython(pythonArgv('pause', {
      exp: request.exp, sessionId, roundId: request.roundId,
      reason, blocker: request.blocker,
    }), { signal: exec.signal, extraEnv: pythonKeyEnv() })
    const paused = response?.paused === true || response?.state === 'paused'
    if (response?.ok === false || !paused) {
      throw fail('WORK_ROUND_PAUSE_SHAPE', `Python 没有确认暂停（返回 ${JSON.stringify(response).slice(0, 300)}）：不当作已暂停。`)
    }
    state.exp = request.exp
    state.activeRoundId = request.roundId
    state.paused = true
    state.pending = undefined
    state.roundVerdict = 'paused'
    await diagnostic('round-paused', {
      session: sessionId, exp: request.exp, round: request.roundId,
      reason: request.pauseReason ?? request.blocker ?? null,
    })
    return {
      ok: true, action: 'pause', status: 'paused', round_id: request.roundId,
      exp: request.exp, session: sessionId, paused: true,
      pending_compaction: false,
      next: `本轮已暂停（同 round_id=${request.roundId}，不产生待压缩、仍占工作线）。恢复用 work_round resume 传同一个 round_id；`
        + '⛔ 不要用 begin 新开一轮绕过暂停。',
      python: response,
    }
  }

  /**
   * resume：恢复暂停中的**同一轮**（不新建轮）。⛔ 若 Python CLI 还没有 resume 子命令，如实报缺。
   * @param {object} state - 会话状态。
   * @param {object} request - 规整后的请求。
   * @param {object} exec - 工具执行上下文。
   * @returns {Promise<object>} 结果。
   */
  async function resumeRound(state, request, exec) {
    const sessionId = sessionIdOf(exec.agent)
    if (state.pending !== undefined) {
      throw fail('WORK_ROUND_PENDING', '本会话还有未完成的轮末压缩：⛔ 不得恢复/开新轮，先等压缩 ack。')
    }
    let response
    try {
      response = await callPython(pythonArgv('resume', {
        exp: request.exp, sessionId, roundId: request.roundId,
      }), { signal: exec.signal, extraEnv: pythonKeyEnv() })
    } catch (error) {
      throw fail('WORK_ROUND_RESUME_UNSUPPORTED',
        `恢复暂停轮失败（Python ${request.exp}/${request.roundId}）：${reasonOf(error)}。`
        + '若 Python 侧还没暴露 `resume` 子命令，需要先补 CLI（本插件不冒充恢复成功）。', { cause: error })
    }
    if (response?.ok === false || (response?.state !== undefined && response.state !== 'open')) {
      throw fail('WORK_ROUND_RESUME_SHAPE', `Python 没有确认恢复（返回 ${JSON.stringify(response).slice(0, 300)}）。`)
    }
    state.exp = request.exp
    state.activeRoundId = request.roundId
    state.paused = false
    await diagnostic('round-resumed', { session: sessionId, exp: request.exp, round: request.roundId, replayed: response?.replayed === true })
    return {
      ok: true, action: 'resume', status: 'open', round_id: request.roundId,
      exp: request.exp, session: sessionId, paused: false,
      replayed: response?.replayed === true,
      next: '同一轮已恢复（⛔ 没有新建轮、也没有放行任何命令）。',
      python: response,
    }
  }

  /**
   * 从**真实会话历史**恢复待压缩记录（Host 热重载/重启后幂等恢复；不新建请求、不重做实验）。
   * 依据三层同时成立才恢复：
   *   ① finish 调用的 tool/call 参数 + Host 自己写的 finish 回执 + 盘上的证据文件；
   *   ② 该轮**不在**「Python 已确认」账本里（⛔ 已确认的轮绝不重建 pending）；
   *   ③ Python 权威 status 里这一轮仍是「待压缩」，且 session / round / request 逐字段对得上。
   * 只有 ①③ 都成立才是真正的崩溃恢复；②/③ 任一不成立就保持「不 adopt」（诊断写明原因），⛔ 不猜。
   * @param {object} state - 会话状态。
   * @param {string} sessionId - 真实会话 id。
   * @param {object|undefined} statusResponse - 本次 Python status 信封（缺/读不到 ⇒ 不 adopt）。
   * @returns {Promise<boolean>} 是否恢复出一条 pending。
   */
  async function adoptPending(state, sessionId, statusResponse) {
    if (state.pending !== undefined || state.adopting === true) return false
    state.adopting = true
    try {
      if (statusResponse === undefined) {
        await diagnostic('pending-adopt-refused', {
          session: sessionId, reason: '没有可用的 Python status：⛔ 证明不了该轮仍待压缩，不重建 pending（也不会清任何已确认记录）。',
        })
        return false
      }
      const events = sessionEventsOf(state.agent)
      const facts = readFacts(events)
      const replaced = new Set()
      for (const e of events) {
        if (e?.type !== 'tool/result' || e.surfaceOp?.op !== 'replace') continue
        replaced.add(e.data?.message?.toolCallId)
        replaced.add(e.data?.message?.source?.callId)
      }
      const calls = [...facts.calls.values()].sort((a, b) => b.seq - a.seq)
      for (const call of calls) {
        if (call.name !== TOOL) continue
        const action = call.argumentsParsed?.action
        if (action !== 'finish' && action !== 'pause') continue
        const result = facts.results.get(call.callId)
        if (result === undefined) continue
        const receipt = replaced.has(call.callId)
          ? replacedFinishReceipt(events, call, result, sessionId, statusResponse)
          : finishReceiptFromResult({ data: { message: { content: [{ type: 'text', text: result.text }] } } })
        if (receipt === undefined || receipt.session_id !== sessionId) continue
        // ② 已确认的轮：⛔ 绝不重建（重建后再 ack 只会换来「covers 里的轮次不在待压缩状态」的无限失败）。
        const acked = ackedRecordOf(sessionId, receipt.round_id)
        if (acked !== undefined) {
          await diagnostic('pending-adopt-skipped-acked', {
            session: sessionId, round: receipt.round_id, requestId: receipt.request_id,
            finishCallId: call.callId, ledger: { scope: acked.scope ?? null, ackedAt: acked.ackedAt ?? null, source: acked.source ?? null },
          })
          continue
        }
        // ③ Python 权威：只有它说这一轮仍 pending（且身份逐字段匹配）才恢复。
        const exp = call.argumentsParsed?.exp ?? receipt.exp
        const verdict = reconcileRoundFromStatus(statusResponse, {
          sessionId, exp, roundId: receipt.round_id, requestId: receipt.request_id, requireRequestId: true,
        })
        if (verdict.verdict !== 'python-pending') {
          await diagnostic('pending-adopt-refused', {
            session: sessionId, round: receipt.round_id, requestId: receipt.request_id, exp: exp ?? null,
            finishCallId: call.callId, verdict: verdict.verdict, reason: verdict.reason ?? null,
          })
          continue
        }
        let files
        try {
          files = await ensureEvidenceFiles(receipt)
        } catch (error) {
          await diagnostic('pending-adopt-unavailable', { session: sessionId, round: receipt.round_id, reason: reasonOf(error) })
          return false
        }
        state.pending = makePending({
          requestId: receipt.request_id,
          roundId: receipt.round_id,
          exp,
          workline: call.argumentsParsed?.workline,
          sessionId,
          finishCallId: call.callId,
          verdict: call.argumentsParsed?.verdict,
          summary: receipt.summary,
          evidencePath: files.evidencePath,
          evidenceSha256: receipt.evidence_sha256,
          createdAt: Number.isFinite(result.time) ? new Date(result.time).toISOString() : nowIso(),
        })
        state.pending.finishBinding = receipt.binding_sha256
        state.pending.summaryPath = files.summaryPath
        state.pending.exp = exp ?? state.pending.exp
        state.exp = state.exp ?? exp
        state.boundWorkline = state.boundWorkline ?? call.argumentsParsed?.workline
        state.boundExp = state.boundExp ?? exp
        state.activeRoundId = undefined
        await diagnostic('pending-adopted', {
          session: sessionId, round: receipt.round_id, requestId: receipt.request_id, finishCallId: call.callId,
          source: 'python-status-confirmed',
        })
        return true
      }
      return false
    } finally {
      state.adopting = false
    }
  }

  /**
   * 用 Python 权威 status 对账**内存里已有的** pending：
   * 只有「同 session/round/request + compaction.pending=false + acked_at + ack_trust=hmac」才清；
   * ⛔ 空 pending_compaction、status 读不到、身份不匹配一律**保留** pending（不把未确认轮直接清空）。
   * @param {object} state - 会话状态。
   * @param {string} sessionId - 真实会话 id。
   * @param {object|undefined} statusResponse - Python status 信封。
   * @returns {Promise<object>} 对账结论（给工具返回用）。
   */
  async function reconcileHostPending(state, sessionId, statusResponse) {
    const pending = state.pending
    if (pending === undefined) return { verdict: 'no-pending' }
    if (statusResponse === undefined) {
      await diagnostic('pending-reconciled', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        verdict: 'unknown', reason: 'status 不可用：保持 pending（⛔ 不猜完成）。',
      })
      return { verdict: 'unknown', reason: 'status 不可用：保持 pending。' }
    }
    const verdict = reconcileRoundFromStatus(statusResponse, {
      sessionId, exp: pending.exp, roundId: pending.roundId, requestId: pending.requestId,
    })
    const summary = { verdict: verdict.verdict, ...(verdict.reason === undefined ? {} : { reason: verdict.reason }) }
    if (verdict.verdict === 'python-acked') {
      await clearConfirmedPending(state, pending, { scope: verdict.ackScope, outcome: 'compacted', source: 'python-status' })
      await diagnostic('pending-cleared-python-acked', {
        session: sessionId, round: pending.roundId, requestId: verdict.requestId ?? pending.requestId ?? null,
        scope: verdict.ackScope, ackedAt: verdict.ackAt,
      })
      return { ...summary, cleared: true }
    }
    await diagnostic('pending-reconciled', {
      session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
      verdict: verdict.verdict, reason: verdict.reason ?? null,
      kept: true,
    })
    return { ...summary, kept: true }
  }

  /**
   * status：以 Python 为准报告轮/待压缩状态；Host 附上压缩能力与边界恢复情况。
   * @param {object} state - 会话状态。
   * @param {object} request - 规整后的请求。
   * @param {object} exec - 工具执行上下文。
   * @returns {Promise<object>} 结果。
   */
  async function statusRound(state, request, exec) {
    const agent = exec.agent
    const sessionId = sessionIdOf(agent)
    // ⚠️ 顺序很重要：先问 Python（唯一权威），再决定「要不要从历史回执恢复 pending」/「已有 pending 是否已被确认」。
    // 之前是先 adopt 再问 Python，于是 ack 成功 4 秒后的一次 status 又把同一 finish 恢复成 pending（真实事故）。
    let response
    let failure
    try {
      response = await callPython(pythonArgv('status', {
        exp: request.exp, workline: request.workline ?? state.workline, roundId: request.roundId,
      }), { signal: exec.signal })
    } catch (error) {
      failure = error
    }
    let adopted = false
    if (failure === undefined && state.pending === undefined) {
      adopted = await adoptPending(state, sessionId, response)
    }
    const reconciliation = await reconcileHostPending(state, sessionId, failure === undefined ? response : undefined)
    const pendingList = response === undefined ? [] : pendingFromStatus(response)
    const blocking = blockingPending(pendingList, { sessionId, workline: request.workline ?? state.workline })
    // 显式 status 是「允许重试」的信号：只有过了重试间隔才重置用尽的尝试计数（防 busy loop）。
    if (state.pending?.exhausted === true && nowMs() - (state.pending.lastAttemptAt ?? 0) >= retryDelayMs) {
      state.pending.exhausted = false
      state.pending.attempts = 0
      state.pending.lastFailure = undefined
      await diagnostic('compaction-retry-reset', { session: sessionId, round: state.pending.roundId })
    }
    const compaction = serializableProbe(probeCompaction(ctx, state.agent))
    const capability = incrementalCapability(state.agent)
    const preset = await presetDefinitionProbe(ctx, state.agent)
    // 只读探测（不改 pending、不压缩）：当前是否满足「本项目 + 根会话 + 当前有效专题绑定」这一范围门。
    const scopeProbe = await compactionScopeOf(state)
    return {
      ok: failure === undefined,
      ...(failure === undefined ? {} : { code: failure.code ?? 'WORK_ROUND_STATUS_FAILED', reason: reasonOf(failure) }),
      action: 'status', exp: request.exp, session: sessionId,
      workline: request.workline ?? state.workline ?? null,
      hostRound: {
        active_round_id: state.activeRoundId ?? null,
        bound_workline: state.boundWorkline ?? null,
        pending: state.pending === undefined ? null : {
          request_id: state.pending.requestId, round_id: state.pending.roundId,
          attempts: state.pending.attempts, exhausted: state.pending.exhausted === true,
          last_failure: state.pending.lastFailure ?? null,
          evidence_path: state.pending.evidencePath,
        },
      },
      // 恢复/对账口径：pending 只会因为「Python 严格确认（HMAC ack）」被清，且只会因为
      // 「不在已确认账本 + Python status 说它仍待压缩」被重建（⛔ 空 pending 不算确认）。
      host_recovery: {
        adopted_from_history: adopted,
        historical_coverage: (() => {
          const pending = state.pending
          if (!pending || !response || scopeProbe.code !== 'WORK_ROUND_NO_TOPIC_BINDING') return null
          const agreement = reconcileRoundFromStatus(response, {sessionId, exp: pending.exp, roundId: pending.roundId, requestId: pending.requestId, requireRequestId: true})
          if (agreement.verdict !== 'python-pending') return null
          const events = sessionEventsOf(state.agent)
          const facts = readFacts(events)
          const edge = locateFinishBoundary({facts, finishCallId:pending.finishCallId, surfaceNodes:surfaceNodesOf(state.agent.session, events)})
          const covered = edge.code === 'WORK_ROUND_BOUNDARY_ALREADY_SHADOWED' && edge.call.name === TOOL && edge.call.argumentsParsed?.action === 'finish' && edge.call.argumentsParsed.round_id === pending.roundId && !edge.result.isError && historicalCoverage(events,edge.call.seq,edge.result.seq)
          return {covered, acknowledged:false, diagnostic_only:true}
        })(),
        reconciliation,
        acked_ledger_entries: Object.keys(ackedMap).filter(key => key.startsWith(`${sessionId}\n`)).length,
        rule: 'adopt 需要 Python status 逐字段确认仍待压缩且不在已确认账本；清 pending 需要账本或 status 里的 acked_at + ack_trust=hmac。',
      },
      python: response ?? null,
      pending_compaction: pendingList.map(item => item.raw),
      blocking_pending: blocking.map(item => item.raw),
      // 轮末增量压缩的范围门（本项目 + 根会话 + 当前有效专题绑定；每次安全点重核，未绑定不调摘要模型）。
      compaction_scope: {
        ok: scopeProbe.ok, code: scopeProbe.code ?? null, reason: scopeProbe.reason ?? null,
        projectRoot: scopeProbe.scope.projectRoot, session: scopeProbe.scope.session,
        exp: scopeProbe.scope.exp, workline: scopeProbe.scope.workline, round: scopeProbe.scope.round,
        topics: scopeProbe.scope.topics, rootSession: scopeProbe.scope.rootSession,
        bindingAvailable: scopeProbe.scope.bindingAvailable, bindingSource: scopeProbe.scope.bindingSource,
        bindingOrigin: scopeProbe.scope.bindingOrigin, bindingSha256: scopeProbe.scope.bindingSha256,
        lastRefusals: state.pending?.scopeRefusals ?? 0,
        rule: '仅对本项目根会话 + 当前有效专题绑定的轮做轮末增量压缩；⛔ 不自动绑定专题，⛔ 未绑定不调摘要模型。',
      },
      compaction_capability: { ...compaction, incremental: capability },
      preset_definition: preset ?? null,
      notes: [
        capability.usable === false
          ? `⛔ 没有可用的增量压缩入口（provider=${capability.provider}）：${capability.moduleConfigured
            ? `incrementalModule 配置了但不可用（${capability.moduleError ?? '未导出 runIncrementalCompaction'}）`
            : 'ctx.compaction 缺增量方法且未配置 incrementalModule'}。`
            + '轮末压缩做不了，Host 不会假 ack；轮状态仍停在「已结束待压缩」。'
          : `增量压缩入口：${capability.provider}（整体自动/手动压缩服务保持原样，未被替换）。`,
        blocking.length > 0 ? '仍有未完成轮末压缩：⛔ 不能开新轮。' : '当前没有阻塞性的未完成压缩。',
        scopeProbe.ok === true
          ? `轮末压缩范围门通过：本项目根会话 + 有效专题绑定（${scopeProbe.scope.topics.join('、')}）。`
          : (state.pending === undefined && blocking.length > 0)
            ? `Python 仍有 ${blocking.length} 条阻塞记录待压缩，宿主未恢复对应请求（${scopeProbe.code}）。保留原记录，不能开新轮；不要为此绑定专题。`
          : (state.pending === undefined
            ? `当前没有待压缩的轮；⛔ 后续轮末增量压缩不会触发（${scopeProbe.code}）：${scopeProbe.reason}`
              + '（范围门只影响新的轮末压缩，⛔ 不影响/不禁用原 DSH 整体压缩，也不会自动绑定专题）。'
            : `⛔ 轮末压缩范围门未通过（${scopeProbe.code}）：${scopeProbe.reason}`
              + '当前这一轮仍是「已结束待压缩」，不会调用摘要模型、也不会假 ack；满足范围后下一次安全点自动继续。'),
      ],
    }
  }

  /**
   * ack 被 Python 拒绝/调用失败时，用**一次** status 核对：只有 Python 严格确认（同 session/round/request、
   * acked_at 存在、ack_trust=hmac）才算已完成，才清 pending；⛔ 不能用「补一次确认碰运气」当恢复，也不猜完成。
   * @param {object} state - 会话状态。
   * @param {object} pending - 当前 pending。
   * @param {string} reasonText - 失败原因（诊断用）。
   * @returns {Promise<object|undefined>} 恢复结果（undefined 表示没有确认，保持 pending）。
   */
  async function recoverConfirmedAck(state, pending, reasonText) {
    const sessionId = sessionIdOf(state.agent)
    let statusResponse
    try {
      statusResponse = await callPython(pythonArgv('status', { exp: pending.exp, workline: pending.workline }))
    } catch (error) {
      await diagnostic('ack-recovery-status-unavailable', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        ackFailure: reasonText, reason: reasonOf(error),
      })
      return undefined
    }
    const verdict = reconcileRoundFromStatus(statusResponse, {
      sessionId, exp: pending.exp, roundId: pending.roundId, requestId: pending.requestId,
    })
    if (verdict.verdict !== 'python-acked') {
      await diagnostic('ack-recovery-not-confirmed', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        ackFailure: reasonText, verdict: verdict.verdict, reason: verdict.reason ?? null,
      })
      return undefined
    }
    await clearConfirmedPending(state, pending, { scope: verdict.ackScope, outcome: 'compacted', source: 'python-status-after-ack-failure' })
    await diagnostic('ack-recovered-python-acked', {
      session: sessionId, round: pending.roundId, requestId: verdict.requestId ?? pending.requestId ?? null,
      scope: verdict.ackScope, ackedAt: verdict.ackAt, ackFailure: reasonText,
    })
    return {
      acked: true, recovered: true, scope: verdict.ackScope, outcome: 'compacted',
      covers: [pending.roundId], confirmedBy: 'python-status', ackedAt: verdict.ackAt,
    }
  }

  /**
   * 用持久密钥签证词并让 Python ack（⛔ 生产 shape-only ack；Python 不确认就不算完成）。
   * ⚠️ 并发护栏：同一 session+round 的 ack 只发一次（后来的调用等同一结果，不再发第二次 Python 调用）。
   * @param {object} state - 会话状态。
   * @param {object} spec - 输入。
   * @returns {Promise<object>} ack 结果。
   */
  async function ackPending(state, spec) {
    const pending = state.pending
    if (pending === undefined) return { skipped: 'no-pending' }
    const sessionId = sessionIdOf(state.agent)
    const key = `${ackLedgerKey(sessionId, pending.roundId)}`
    const running = ackInFlight.get(key)
    if (running !== undefined) {
      await diagnostic('ack-coalesced', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        reason: '同一轮已有一个 ack 在进行：不再并发发第二次 ack-compaction。',
      })
      return await running
    }
    const task = ackPendingOnce(state, pending, spec)
      .finally(() => { if (ackInFlight.get(key) === task) ackInFlight.delete(key) })
    ackInFlight.set(key, task)
    return await task
  }

  /**
   * 单次 ack 的实际实现（由 ackPending 串行化调用）。
   * @param {object} state - 会话状态。
   * @param {object} pending - 当前 pending。
   * @param {object} spec - 输入。
   * @returns {Promise<object>} ack 结果。
   */
  async function ackPendingOnce(state, pending, { scope, outcome, reason, compaction }) {
    const sessionId = sessionIdOf(state.agent)
    // ① 账本里已有 Python 确认 ⇒ ⛔ 不再发第二次 ack（事故里的「covers 已确认」循环就是这里缺的护栏）。
    const already = ackedRecordOf(sessionId, pending.roundId)
    if (already !== undefined) {
      await clearConfirmedPending(state, pending, {
        scope: already.scope, outcome: already.outcome ?? 'compacted', source: 'acked-ledger',
      })
      await diagnostic('ack-skipped-already-acked', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        ledger: { scope: already.scope ?? null, ackedAt: already.ackedAt ?? null, source: already.source ?? null },
      })
      return { acked: true, skipped: 'already-acked', scope: already.scope ?? 'round', outcome: already.outcome ?? 'compacted', covers: [pending.roundId] }
    }
    // ⚠️ 任何 ack（compacted / overall / retained）之前必须先确认 checkpoint 已落盘。
    // 否则「持久化失败」的 summary/end 事件会在下次被当成整体覆盖，从而放行一个其实没落盘的压缩。
    const flushed = await flushSessionBeforeAck(state)
    if (!flushed.ok) {
      pending.lastFailure = { code: flushed.code, reason: flushed.reason, at: nowIso(), stage: 'flush' }
      await diagnostic('ack-flush-failed', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId,
        code: flushed.code, reason: flushed.reason,
      })
      throw fail(flushed.code, flushed.reason, { flushFailed: true })
    }
    // Python 的 overall 范围要求 covers 列全所有 pending 轮；Host 只证明得了本轮，
    // 所以**统一按 round** 声明（只覆盖这一轮，也不冒充整体确认）。

    if (scope === 'overall') {
      const response = await callPython(pythonArgv('status', {exp: pending.exp, workline: pending.workline}))
      const agreement = reconcileRoundFromStatus(response, {sessionId, exp:pending.exp, roundId:pending.roundId, requestId:pending.requestId, requireRequestId:true})
      if (agreement.verdict !== 'python-pending' || state.pending !== pending) throw fail('WORK_ROUND_RECHECK_FAILED','pending changed')
      const [summary,evidence] = await Promise.all([fsp.readFile(path.join(projectRoot,pending.summaryPath),'utf8'),fsp.readFile(pending.evidencePath,'utf8')])
      const events = sessionEventsOf(state.agent)
      const facts = readFacts(events)
      const edge = locateFinishBoundary({facts,finishCallId:pending.finishCallId,surfaceNodes:surfaceNodesOf(state.agent.session,events)})
      if (summary !== pending.summary || sha256Text(evidence) !== pending.evidenceSha256 || edge.code !== 'WORK_ROUND_BOUNDARY_ALREADY_SHADOWED' || edge.call.name !== TOOL || edge.call.argumentsParsed?.action !== 'finish' || edge.call.argumentsParsed.round_id !== pending.roundId || edge.result.isError || !historicalCoverage(events,edge.call.seq,edge.result.seq)) throw fail('WORK_ROUND_COVERAGE_CHANGED','historical evidence mismatch')
    }
    const current = await compactionScopeOf(state)
    if (!current.ok || state.pending !== pending || state.confirmationBinding?.request !== JSON.stringify([pending.exp, pending.roundId, pending.requestId])
      || current.scope.bindingIdentity !== state.confirmationBinding.identity
      || !await matchesInitialBinding(sessionId, state.confirmationBinding.request, current.scope.bindingIdentity, false)
      || state.pending !== pending) {
      pending.lastFailure = { code: 'WORK_ROUND_BINDING_CHANGED', reason: '保存后无法确认原专题和任期，保留待确认状态。', stage: 'scope', at: nowIso() }
      throw fail(pending.lastFailure.code, pending.lastFailure.reason)
    }
    const effectiveScope = 'round'
    // 证词逐字节确定性：issued_at 用 pending 创建时刻、nonce 由内容派生 ⇒ 重试/重启后同一份证词（幂等）。
    const attestation = buildAttestation({
      roundId: pending.roundId,
      covers: [pending.roundId],
      scope: effectiveScope,
      sessionId,
      summaryText: pending.summary,
      summaryPath: pending.summaryPath,
      outcome,
      secret: attestKey,
      issuedAt: pending.createdAt,
    })
    const attestationPath = path.join(stateDir, 'attestations', `${pending.requestId}.json`)
    await writeAtomic(attestationPath, attestation.bytes)
    let response
    try {
      response = await callPython(pythonArgv('ack-compaction', {
        exp: pending.exp, sessionId, attestationPath, scope: effectiveScope, covers: [pending.roundId],
      }), { extraEnv: pythonKeyEnv() })
    } catch (error) {
      // ack 调用失败：先核对「是不是其实已经确认过」（事故里的重复 ack 就属于这种），核对不成才保留 pending 重试。
      const recovered = await recoverConfirmedAck(state, pending, reasonOf(error))
      if (recovered !== undefined) return recovered
      // ack 调用失败：保留 pending（轮状态不回退），下次安全点用同一份证词重试。
      pending.lastFailure = { code: error?.code ?? 'WORK_ROUND_ACK_FAILED', reason: reasonOf(error), at: nowIso(), stage: 'ack' }
      await diagnostic('ack-failed', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId,
        scope: effectiveScope, requestedScope: scope ?? effectiveScope, outcome, code: pending.lastFailure.code, reason: pending.lastFailure.reason,
      })
      throw error
    }
    const rejection = ackRejectionOf(response)
    if (rejection !== undefined) {
      const recovered = await recoverConfirmedAck(state, pending, rejection)
      if (recovered !== undefined) return recovered
      pending.lastFailure = { code: 'WORK_ROUND_ACK_REJECTED', reason: rejection, at: nowIso(), stage: 'ack', response }
      await diagnostic('ack-rejected', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId,
        scope: effectiveScope, requestedScope: scope ?? effectiveScope, reason: rejection,
      })
      throw fail('WORK_ROUND_ACK_REJECTED', `Python 没有接受轮末压缩证词：${rejection}。⛔ 不当作完成，轮仍是待压缩。`, { response })
    }
    // ② Python 确认了 ⇒ 先落账本（重载/新会话都靠它拒绝重建 pending），再清内存 pending。
    await clearConfirmedPending(state, pending, { scope: effectiveScope, outcome, source: 'ack-accepted' })
    await diagnostic('ack-accepted', {
      session: sessionId, round: pending.roundId, requestId: pending.requestId,
      scope: effectiveScope, requestedScope: scope ?? effectiveScope, outcome, reason: reason ?? null,
      compaction: compaction ?? null, attestationPath,
    })
    return { acked: true, scope: effectiveScope, outcome, covers: [pending.roundId], attestationPath, compaction }
  }

  /**
   * 轮末增量压缩的安全点：定位真实 finish 结果边界 → 调 compactIncremental → 核覆盖 → 签证词 ack。
   * ⛔ 不在 finish 工具调用内部压（call 还没配对）；⛔ 失败不改轮状态、不重做实验、不 busy loop。
   * @param {object} state - 会话状态。
   * @param {'turn'|'idle'} mode - 压缩模式。
   * @param {AbortSignal} [signal] - 安全点的取消信号。
   * @returns {Promise<void>}
   */
  async function attemptCompaction(state, mode, signal) {
    const pending = state.pending
    if (pending === undefined || state.compacting === true || disposed) return
    const sessionId = sessionIdOf(state.agent)
    if (state.agent?.session?.id !== sessionId) return
    if (pending.researchLinked && pending.verdict !== 'paused' && pending.finishCallId) {
      state.collectingResearch ??= collectResearch(state.agent, pending.finishCallId)
        .finally(() => { state.collectingResearch = undefined })
      await state.collectingResearch
      if (state.pending !== pending || state.compacting || disposed) return
    }
    const allowed = compactionAttemptAllowed(pending, {
      now: nowMs(), maxAttempts, retryDelayMs,
      lastFailureAt: pending.lastFailure?.at,
    })
    if (!allowed.allowed) return
    // 账本说这一轮已被 Python 确认 ⇒ 直接清掉，⛔ 不再跑摘要、也不再补 ack。
    const acked = ackedRecordOf(sessionId, pending.roundId)
    if (acked !== undefined) {
      await clearConfirmedPending(state, pending, {
        scope: acked.scope, outcome: acked.outcome ?? 'compacted', source: 'acked-ledger',
      })
      await diagnostic('pending-dropped-acked', {
        session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
        ledger: { scope: acked.scope ?? null, ackedAt: acked.ackedAt ?? null, source: acked.source ?? null },
      })
      return
    }
    // ⚠️ 从这里到结尾都在这把「每会话一个安全点」的锁里：之前 state.compacting 只在摘要调用前才置位，
    // 于是 turn 安全点（agent/pre-step）与 idle 安全点（agent/status）能同时越过守卫，
    // 对**同一轮**并发发两次 ack-compaction（真实事故里两个 ack 失败的诊断落在同一毫秒）。
    state.compacting = true
    try {
      await runCompactionAttempt(state, pending, mode, signal, sessionId)
    } finally {
      state.compacting = false
    }
  }

  /**
   * 真正的一次轮末压缩尝试（调用方已持每会话单飞锁）。
   * @param {object} state - 会话状态。
   * @param {object} pending - 待压缩记录。
   * @param {'turn'|'idle'} mode - 压缩模式。
   * @param {AbortSignal} [signal] - 安全点的取消信号。
   * @param {string} sessionId - 真实会话 id。
   * @returns {Promise<void>}
   */
  async function runCompactionAttempt(state, pending, mode, signal, sessionId) {
    // ⓪ 范围门（每次安全点重核）：本项目 + 根会话 + **当前有效专题绑定**。
    // ⛔ 不通过就绝不调用摘要模型（那是花钱的真实 LLM 调用），也不 ack；pending 保留并写明原因。
    // ⚠️ 范围不通过**不消耗**自动尝试次数：它不属于「压缩失败」，绑定后下一次安全点要能自动继续。
    const scope = await compactionScopeOf(state)
    if (scope.ok) {
      const request = JSON.stringify([pending.exp, pending.roundId, pending.requestId])
      const first = state.confirmationBinding?.request !== request
      if ((pending.finishBinding !== undefined && pending.finishBinding !== sha256Text(scope.scope.bindingIdentity))
        || (!first && state.confirmationBinding.identity !== scope.scope.bindingIdentity)
        || !await matchesInitialBinding(sessionId, request, scope.scope.bindingIdentity, first)) {
        Object.assign(scope, { ok: false, code: 'WORK_ROUND_BINDING_CHANGED', reason: '无法核实本次待确认请求的原专题和任期，保留待确认状态。' })
      } else if (first) {
        state.confirmationBinding = { request, identity: scope.scope.bindingIdentity }
      }
    }
    state.lastScope = scope
    if (!scope.ok) {
      pending.lastAttemptAt = nowMs()
      pending.lastFailure = { code: scope.code, reason: scope.reason, at: nowIso(), stage: 'scope' }
      pending.scopeRefusals = (pending.scopeRefusals ?? 0) + 1
      const previous = state.lastScopeRefusal
      const changed = previous === undefined || previous.code !== scope.code
      const due = previous === undefined || nowMs() - previous.at >= 10000
      if (changed || due) {
        state.lastScopeRefusal = { code: scope.code, at: nowMs() }
        await diagnostic('compaction-scope-refused', {
          session: sessionId, round: pending.roundId, requestId: pending.requestId ?? null,
          mode, code: scope.code, reason: scope.reason, refusals: pending.scopeRefusals,
          scope: { projectRoot: scope.scope.projectRoot, session: scope.scope.session, exp: scope.scope.exp,
            workline: scope.scope.workline, topics: scope.scope.topics, rootSession: scope.scope.rootSession,
            bindingSource: scope.scope.bindingSource, bindingAvailable: scope.scope.bindingAvailable },
          summaryModelCalled: false,
        })
      }
      return
    }
    state.lastScopeRefusal = undefined
    const events = sessionEventsOf(state.agent)
    const facts = readFacts(events)
    const surface = surfaceNodesOf(state.agent.session, events)
    const boundary = locateFinishBoundary({ facts, finishCallId: pending.finishCallId, surfaceNodes: surface })
    // 已经不在 surface 上：可能被整体压缩覆盖 ⇒ 只有证明覆盖了才能 ack（不能「有 checkpoint 就 ack」）。
    if (!boundary.ok) {
      const finishResultSeq = boundary.finishResultSeq
      const overall = detectOverallCoverage(facts, finishResultSeq)
      if (overall.covered) {
        try {
          await ackPending(state, { scope: 'overall', outcome: 'compacted', reason: `overall-coverage:${overall.compactionId}` })
          await forgetRetainedIfCovered(state, facts)
        } catch (error) {
          await diagnostic('overall-ack-failed', { session: sessionId, reason: reasonOf(error) })
        }
        return
      }
      pending.attempts += 1
      pending.lastAttemptAt = nowMs()
      pending.lastFailure = { code: boundary.code, reason: boundary.reason, at: nowIso(), stage: 'boundary' }
      if (pending.attempts >= maxAttempts) pending.exhausted = true
      await diagnostic('compaction-boundary-unresolved', {
        session: sessionId, round: pending.roundId, code: boundary.code, reason: boundary.reason, attempts: pending.attempts,
      })
      return
    }
    const capability = incrementalCapability(state.agent)
    if (!capability.usable) {
      pending.attempts += 1
      pending.lastAttemptAt = nowMs()
      pending.lastFailure = {
        code: 'WORK_ROUND_COMPACTION_API_MISSING',
        reason: `没有可用的增量压缩入口（provider=${capability.provider}；服务=${capability.constructorName || '(无)'}；`
          + `模块=${capability.moduleConfigured ? (capability.moduleError ?? '已配置未导出') : '未配置'}）。⛔ Host 不假 ack。`,
        at: nowIso(), stage: 'capability',
      }
      if (pending.attempts >= maxAttempts) pending.exhausted = true
      await diagnostic('compaction-api-missing', {
        session: sessionId, round: pending.roundId, capability, attempts: pending.attempts,
      })
      return
    }
    // 已保存 retained 证明（同轮、上次已判定 retained 但 ack 未成功）：直接重试 ack，⛔ 不再跑摘要。
    const savedRetained = retainedProofFor(state, pending)
    if (savedRetained !== undefined && mode === 'turn') {
      try {
        await ackPending(state, {
          scope: 'round', outcome: 'retained', reason: 'retained-proof(saved)', compaction: savedRetained.proof,
        })
        await markRetainedAcked(state, pending.roundId)
      } catch (error) {
        pending.lastFailure = { code: error?.code ?? 'WORK_ROUND_ACK_FAILED', reason: reasonOf(error), at: nowIso(), stage: 'ack' }
        await diagnostic('retained-ack-retry-failed', { session: sessionId, round: pending.roundId, reason: reasonOf(error) })
      }
      return
    }
    pending.attempts += 1
    pending.lastAttemptAt = nowMs()
    const controller = new AbortController()
    const onAbort = () => controller.abort()
    if (signal !== undefined) {
      if (signal.aborted) controller.abort()
      else if (typeof signal.addEventListener === 'function') signal.addEventListener('abort', onAbort, { once: true })
    }
    const timer = setTimeout(() => controller.abort(), compactionTimeoutMs)
    timer.unref?.()
    try {
      let outcome
      try {
        outcome = await runIncremental(mode, state.agent, boundary.end, controller.signal, retainedAfterOf(state))
        await diagnostic('incremental-outcome', {
          session: sessionId, round: pending.roundId, mode, end: boundary.end, provider: capability.provider,
          status: typeof outcome?.status === 'string' ? outcome.status : (outcome === null ? 'null' : 'legacy'),
          compactionId: outcome?.result?.compactionId ?? outcome?.compactionId ?? null,
          skipReason: typeof outcome?.reason === 'string' ? outcome.reason : null,
          shadowedSeqs: Array.isArray(outcome?.result?.shadowedSeqs) ? outcome.result.shadowedSeqs
            : (Array.isArray(outcome?.shadowedSeqs) ? outcome.shadowedSeqs : null),
        })
      } catch (error) {
        // ⛔ 只有引擎自己的 typed 非收缩错误、且 payload 覆盖本轮 finish 边界，才允许 retained；
        //   其它错误（busy/cancelled/文本类 summary 失败等）一律保持待压缩，不 ack。
        const noShrink = isIncrementalNoShrinkError(error, { end: boundary.end })
        if (noShrink.ok) {
          // ⚠️ 顺序：先把 retained 证明（真实 finishResultSeq + typed 载荷）**可靠落盘**，再 ack。
          // 写失败 ⇒ 不 ack（保持待压缩）；下次重试只用已保存证明直接 ack，不重复跑摘要。
          const proof = {
            code: noShrink.code ?? 'IncrementalCompactionNoShrinkError',
            range: noShrink.range, shadowedSeqs: noShrink.shadowedSeqs,
            shadowedTokenCount: noShrink.shadowedTokenCount, summaryTokenCount: noShrink.summaryTokenCount,
          }
          try {
            await saveRetainedProof(state, { afterSeq: boundary.finishResultSeq, roundId: pending.roundId, proof })
          } catch (persistError) {
            pending.lastFailure = {
              code: 'WORK_ROUND_RETAINED_PERSIST_FAILED',
              reason: `retained 边界写盘失败（不 ack，轮保持待压缩）：${reasonOf(persistError)}`,
              at: nowIso(), stage: 'retained-persist',
            }
            pending.attempts += 1
            pending.lastAttemptAt = nowMs()
            if (pending.attempts >= maxAttempts) pending.exhausted = true
            await diagnostic('retained-persist-failed', {
              session: sessionId, round: pending.roundId, afterSeq: boundary.finishResultSeq, reason: reasonOf(persistError),
            })
            return
          }
          try {
            await ackPending(state, { scope: 'round', outcome: 'retained', reason: 'non-shrinking-summary', compaction: noShrink })
            await markRetainedAcked(state, pending.roundId)
          } catch (ackError) {
            pending.lastFailure = { code: ackError?.code ?? 'WORK_ROUND_ACK_FAILED', reason: reasonOf(ackError), at: nowIso(), stage: 'ack' }
            await diagnostic('retained-ack-failed', { session: sessionId, round: pending.roundId, reason: reasonOf(ackError) })
          }
          return
        }
        pending.lastFailure = {
          code: typeof error?.code === 'string' ? error.code : 'WORK_ROUND_COMPACTION_FAILED',
          reason: `${reasonOf(error)}${noShrink.reason === undefined ? '' : `（非收缩判据不成立：${noShrink.reason}）`}`,
          at: nowIso(), stage: 'summarize',
        }
        if (pending.attempts >= maxAttempts) pending.exhausted = true
        await diagnostic('compaction-failed', {
          session: sessionId, round: pending.roundId, code: pending.lastFailure.code,
          reason: pending.lastFailure.reason, attempts: pending.attempts,
        })
        return
      }
      const normalized = normalizeIncrementalOutcome(outcome)
      if (normalized.kind === 'unknown') {
        pending.lastFailure = { code: 'WORK_ROUND_COMPACTION_SHAPE', reason: normalized.reason ?? '无法识别的返回值', at: nowIso(), stage: 'shape' }
        if (pending.attempts >= maxAttempts) pending.exhausted = true
        await diagnostic('compaction-shape-unknown', { session: sessionId, round: pending.roundId, reason: normalized.reason })
        return
      }
      if (normalized.kind === 'skipped') {
        // ⛔ skip / null / empty-surface / unbalanced-boundary 都**不等于**「已处理」：
        //   只有真实成功结束的 compaction summary 已覆盖 finish 边界，才可 ack scope=overall。
        const overall = detectOverallCoverage(facts, boundary.end)
        if (overall.covered) {
          try {
            await ackPending(state, { scope: 'overall', outcome: 'compacted', reason: `overall-coverage:${overall.compactionId}` })
          } catch (error) {
            pending.lastFailure = { code: error?.code ?? 'WORK_ROUND_ACK_FAILED', reason: reasonOf(error), at: nowIso(), stage: 'ack' }
            await diagnostic('overall-ack-failed', { session: sessionId, round: pending.roundId, reason: reasonOf(error) })
          }
          return
        }
        pending.lastFailure = {
          code: 'WORK_ROUND_COMPACTION_SKIPPED',
          reason: `引擎跳过（${normalized.reason}）且没有既存的成功 summary 覆盖 finish 边界 seq=${boundary.end}：不 ack，保持「已结束待压缩」。`,
          at: nowIso(), stage: 'skip',
        }
        if (pending.attempts >= maxAttempts) pending.exhausted = true
        await diagnostic('compaction-skipped', {
          session: sessionId, round: pending.roundId, skipReason: normalized.reason,
          attempts: pending.attempts, knownSkipReasons: INCREMENTAL_SKIP_REASONS,
        })
        return
      }
      const afterSurface = surfaceNodesOf(state.agent.session, sessionEventsOf(state.agent))
      const check = verifyIncrementalCoverage({
        result: normalized.result, end: boundary.end, afterNodes: boundary.afterNodes, afterSurface,
      })
      if (!check.ok) {
        pending.lastFailure = { code: check.code, reason: check.reason, at: nowIso(), stage: 'coverage' }
        if (pending.attempts >= maxAttempts) pending.exhausted = true
        await diagnostic('compaction-coverage-failed', {
          session: sessionId, round: pending.roundId, code: check.code, reason: check.reason,
          lost: check.lost ?? null, attempts: pending.attempts,
        })
        return
      }
      try {
        await ackPending(state, { scope: 'round', outcome: 'compacted', compaction: check })
        await forgetRetainedIfCovered(state, readFacts(sessionEventsOf(state.agent)))
      } catch (error) {
        pending.lastFailure = { code: error?.code ?? 'WORK_ROUND_ACK_FAILED', reason: reasonOf(error), at: nowIso(), stage: 'ack' }
        await diagnostic('compaction-ack-failed', { session: sessionId, round: pending.roundId, reason: reasonOf(error) })
      }
    } finally {
      clearTimeout(timer)
      if (signal !== undefined && typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', onAbort)
      // 每会话单飞锁由 attemptCompaction 的 finally 释放（这里只收尾定时器/监听）。
    }
  }

  // ── 工具与系统提示 ──────────────────────────────────────────────────────────

  /**
   * 工具定义（每会话一份；identity 全部来自 exec.agent）。
   * @param {object} state - 会话状态。
   * @returns {object} defineTool 入参。
   */
  function toolDefinition(state) {
    const agent = state.agent
    return {
      name: TOOL,
      description: '工作轮的唯一入口：begin=声明本轮**工作类型 + 最小目标 + 验收判据**并让 Python 记录开轮（先 begin 再做动作）；'
        + 'work_type 从六类中选一个：diagnostic / environment_repair / data_preparation / framework_repair / apparatus_acceptance / research；'
        + 'finish=交回真实证据结束本轮（Host 核验 tool/call+配对 tool/result 与产物 sha256，⛔ 布尔/文件存在/自述都不算成功，evidence 也不等于 scientific success）；'
        + 'status=以 Python 为准查轮与未完成压缩；pause=按 paused 结束本轮；resume=在无 pending 时恢复同一工作线的下一轮。'
        + '六类任务都只要最小目标与验收判据，不需要长篇计划。会话身份取自真实会话（不接受参数传 session；evidence 里用 call_id 引用真实调用）。'
        + '默认同一会话同一 exp 的工作线是串行的，不允许改标签绕过；轮末增量压缩由 Host 在下一个安全点自动完成，⛔ 不要为压缩重做实验。',
      parameters: {
        action: { type: 'string', enum: [...ACTIONS], required: true, description: 'begin / finish / status / pause / resume。' },
        exp: { type: 'string', required: true, description: '实验/专题标识（Python 状态目录按它分目录）。' },
        workline: { type: 'string', description: '工作线标识（begin/resume 必填；同一条线复用同一个值）。' },
        round_id: { type: 'string', description: '轮 id（finish/pause 必填，取 begin 返回值）。' },
        plan: { type: 'string', description: '本轮计划文件（项目根内路径，可选；Python 复用其中 objective/acceptance）。' },
        objective: { type: 'string', description: '本轮目标（可选；给了就以它作为本轮 objective）。' },
        ...researchParameters,
        work_type: {
          type: 'string', enum: [...WORK_TYPES],
          description: 'begin 可选：本轮工作类型（六类之一）：diagnostic 诊断取证 / environment_repair 环境装配与修复 / data_preparation 数据与资产准备 / framework_repair 工具与框架修复 / apparatus_acceptance 装置验收 / research 研究实验。不传时按 plan 里的 work_type，否则 Python 默认 research。',
        },
        criterion: { type: 'array', items: { type: 'string' }, description: '验收判据（可重复；finish 的证据要按判据对齐）。' },
        independent_of: {
          type: 'string',
          description: '独立工作线声明：仅当要在本会话开一条**与已绑定工作线无关**的新线时给（必须配合独立 objective 且用不同 exp）。'
            + '同一 session 同一 exp 不允许改 workline。',
        },
        verdict: { type: 'string', enum: [...VERDICTS], description: 'finish 结论：success / ended_unmet / paused。' },
        evidence: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              criterion: { type: 'string', required: true, description: '这条证据对应的验收判据原文。' },
              kind: { type: 'string', enum: ['host_attested', 'test_result', 'artifact', 'metric', 'tool_result'], required: true, description: '证据类型。' },
              outcome: { type: 'string', enum: [...OUTCOMES], required: true, description: 'met / not_met / inconclusive。' },
              path: { type: 'string', description: '项目根内产物路径（artifact/test_result 必填）。' },
              sha256: { type: 'string', description: '可选：模型声称的产物 sha256（与 Host 计算不一致会整次拒绝）。' },
              call_id: { type: 'string', description: '真实工具调用 id（host_attested/tool_result 必填，Host 去会话历史核配对结果）。' },
              tool: { type: 'string', description: '调用对应的工具名（host_attested 可选，用于防张冠李戴）。' },
              code: { type: 'string', description: '可选：结果里必须出现的判定标记文本。' },
              value: { type: 'json', description: '可选：数值/文本读数（没有产物路径时会被降级为 inconclusive）。' },
              note: { type: 'string', description: '可选备注。' },
            },
          },
          description: '真实证据条目；Host 只认主机可核验的条目为 met，模型不能自写 host_attested。',
        },
        summary: { type: 'string', description: '本轮摘要：实际做了什么、看到什么、没做什么（finish/pause 必填）。' },
        pause_reason: { type: 'string', description: 'pause 原因（verdict=paused 时必填其一）。' },
        blocker: { type: 'string', description: '阻塞点（verdict=paused 时必填其一）。' },
        scope: { type: 'string', enum: ['round', 'overall'], description: '（保留）ack 范围；正常由 Host 决定，模型不需要传。' },
        covers: { type: 'array', items: { type: 'string' }, description: '（保留）ack 覆盖的轮；正常由 Host 决定。' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      isConcurrencySafe: () => false,
      timeoutMs: toolTimeoutMs,
      async execute(args, exec) {
        if (disposed) throw fail('WORK_ROUND_DISPOSED', '插件已释放，工作轮工具不可用。')
        if (exec?.agent !== agent) {
          throw fail('WORK_ROUND_WRONG_AGENT', '只允许挂载该工具的会话自身调用（会话身份不接受参数伪造）。')
        }
        if (state.unavailable !== undefined) {
          throw fail('WORK_ROUND_UNAVAILABLE', `工作轮工具未能完整挂载（${state.unavailable}）：本轮不可用。`)
        }
        const action = args?.action
        if (dependencies.canRun && (typeof args?.exp !== 'string' || !dependencies.canRun(agent, args.exp))) throw fail('WORK_ROUND_NOT_OWNER', '工作轮要求当前有效专题负责人。')
        const request = normalizeRequest(action, args ?? {})
        let result
        if (action === 'begin') result = await beginRound(state, request, exec, false)
        else if (action === 'resume') result = await resumeRound(state, request, exec)
        else if (action === 'finish') result = await finishRound(state, request, exec)
        else if (action === 'pause') result = await pauseRound(state, { ...request, verdict: 'paused' }, exec)
        else if (action === 'status') result = await statusRound(state, request, exec)
        else throw fail('WORK_ROUND_ACTION', `未知 action：${String(action)}。`)
        return JSON.stringify({ tool: TOOL, version: VERSION, ...result })
      },
    }
  }

  /** 系统提示：只讲怎么用，不注入专题/计划正文（不自动绑定专题）。 */
  const SYSTEM_PROMPT_TEXT = '工作轮（work_round）：需要把一段工作做成可核对的「开始→结束」时用它。'
    + `begin 声明本轮目标/判据（round_id 由 Python 返回）；做完后用 finish 交回真实证据（Host 只认真实 tool 调用+配对结果与项目内产物 sha256，⛔ 布尔/文件存在/自述都不算成功）；`
    + 'status 以 Python 状态为准；pause 用于按 paused 结束；resume 在无未完成压缩时恢复同一工作线的下一轮。'
    + '轮末增量压缩由 Host 在下一个安全点自动完成并回写给 Python，⛔ 不要为压缩重做实验；有未完成轮或待压缩时不得开新轮。'
    + '高风险动作仍走既有受控入口；本工具不接管任何专题。'

  /** 从 Python begin 回执（或请求参数）取本轮契约，仅供上下文展示，不写库、不签发证据。 */
  function roundContractFrom(response, request, roundId) {
    const raw = Array.isArray(response?.criteria) ? response.criteria
      : (Array.isArray(request?.criterions) ? request.criterions : [])
    const criteria = raw.map(item => (typeof item === 'string' ? item : item?.text))
      .filter(text => typeof text === 'string' && text !== '')
    return {
      roundId,
      workType: typeof response?.work_type === 'string' ? response.work_type
        : (typeof request?.workType === 'string' ? request.workType : null),
      objective: typeof response?.objective === 'string' ? response.objective
        : (typeof request?.objective === 'string' ? request.objective : null),
      criteria,
    }
  }

  /** 从会话历史恢复当前轮的最小契约（不写库、不签发证据；只用于系统提示展示）。 */
  function contractOfRound(state) {
    if (state.roundContract !== undefined && state.roundContract.roundId === state.activeRoundId) return state.roundContract
    if (typeof state.activeRoundId !== 'string' || state.activeRoundId === '') return undefined
    try {
      const facts = readFacts(sessionEventsOf(state.agent))
      const begin = findRoundBegin(facts, state.activeRoundId)
      if (begin === undefined) return undefined
      let parsed
      try { parsed = JSON.parse(begin.result.text) } catch { parsed = undefined }
      const py = parsed?.python !== null && typeof parsed?.python === 'object' ? parsed.python : {}
      const args = begin.call.argumentsParsed ?? {}
      const raw = Array.isArray(py.criteria) ? py.criteria
        : (Array.isArray(args.criterion) ? args.criterion : (typeof args.criterion === 'string' ? [args.criterion] : []))
      const criteria = raw.map(item => (typeof item === 'string' ? item : item?.text))
        .filter(text => typeof text === 'string' && text !== '')
      state.roundContract = {
        roundId: state.activeRoundId,
        research_hint: parsed?.research_hint,
        workType: typeof py.work_type === 'string' ? py.work_type
          : (typeof args.work_type === 'string' ? args.work_type : null),
        objective: typeof py.objective === 'string' ? py.objective
          : (typeof args.objective === 'string' ? args.objective : null),
        criteria,
      }
      return state.roundContract
    } catch { return undefined }
  }

  /** 系统提示：静态用法 + 当前轮契约（已开轮）或开轮提示（未开轮）。每次装配重算，不改任何状态。 */
  function workRoundPrompt(state) {
    const parts = [SYSTEM_PROMPT_TEXT]
    if (state?.pending !== undefined) {
      parts.push(`【当前工作轮】上一轮已结束，等待轮末压缩确认（round=${state.pending.roundId ?? '未知'}）；确认前不能开新轮。`)
      return parts.join('\n\n')
    }
    if (typeof state?.activeRoundId !== 'string' || state.activeRoundId === '') {
      parts.push('【当前没有开放的工作轮】开始本轮工作前，先判断这一轮要做的事情属于六类中的哪一类'
        + '（diagnostic 诊断取证 / environment_repair 环境装配与修复 / data_preparation 数据与资产准备 / '
        + 'framework_repair 工具与框架修复 / apparatus_acceptance 装置验收 / research 研究实验），'
        + '再用 work_round begin 声明 work_type、目标与验收判据；已开过的轮不要重复开，结束时用 work_round finish 交回真实证据。')
      return parts.join('\n\n')
    }
    const contract = contractOfRound(state)
    if (contract?.research_hint) parts.push(contract.research_hint)
    parts.push([
      `【当前工作轮】round_id=${state.activeRoundId}${state.paused === true ? '（已暂停：用 work_round resume 恢复；暂停期间不得 begin 新轮）' : '（进行中）'}`,
      `work_type=${contract?.workType ?? '未知'}`,
      `目标：${contract?.objective ?? '未知'}`,
      `验收判据：${contract?.criteria?.length ? '\n' + contract.criteria.map(text => `- ${text}`).join('\n') : '未知'}`,
    ].join('\n'))
    return parts.join('\n\n')
  }

  // ── 挂载/生命周期 ──────────────────────────────────────────────────────────

  /**
   * 判断一个 agent 是否是「项目根内的根会话」（⛔ 不给子会话/其它目录挂工具）。
   * @param {object} agent - 真实 agent。
   * @returns {boolean} 是否合格。
   */
  function eligible(agent) {
    if (dependencies.acceptsRoot && !dependencies.acceptsRoot(agent)) return false
    const header = agent?.session?.header
    if (header === undefined || header === null) return false
    if (header.origin === 'subagent') return false
    if (Number.isSafeInteger(header.delegationDepth) && header.delegationDepth > 0) return false
    let roots
    try { roots = ctx.agents?.roots?.() } catch { roots = undefined }
    if (Array.isArray(roots) && !roots.includes(agent)) return false
    if (!withinRootPath(projectRoot, header.cwd)) return false
    return true
  }

  /**
   * 给一个合格会话挂工具 + 系统提示。
   * @param {object} agent - 真实 agent。
   * @returns {Promise<void>}
   */
  async function mount(agent) {
    const sessionId = agent?.session?.id
    if (typeof sessionId !== 'string' || sessionId === '') return
    if (fibers.has(sessionId) || mounting.has(sessionId)) return
    if (!eligible(agent)) return
    mounting.add(sessionId)
    try {
      const existing = sessions.get(sessionId)
      const state = existing ?? {
        agent, unavailable: undefined, exp: undefined, workline: undefined,
        activeRoundId: undefined, beginCallId: undefined, pending: undefined,
        roundVerdict: undefined, lastFinish: undefined, compacting: false, paused: false,
        adopting: false, lastScope: undefined, lastScopeRefusal: undefined,
      }
      state.agent = agent
      sessions.set(sessionId, state)
      // 恢复继承「持久实际 session 标识」：**只认配对成功的结果**。
      // ⛔ 失败的 begin 不能绑定；失败的 finish/pause 不能让本轮「假结束」；一律按 receipt 的 ok/状态推进。
      if (state.boundWorkline === undefined) {
        const facts = readFacts(sessionEventsOf(agent))
        const parseReceipt = call => {
          const result = facts.results.get(call.callId)
          if (result === undefined) return undefined
          try {
            const parsed = JSON.parse(result.text)
            return parsed !== null && typeof parsed === 'object' ? parsed : undefined
          } catch { return undefined }
        }
        let lastBegin
        for (const call of facts.calls.values()) {
          if (call.name !== TOOL) continue
          if (call.argumentsParsed?.action !== 'begin') continue
          const receipt = parseReceipt(call)
          // 只有真正成功（ok:true）且带 round_id 的 begin 才算绑定/开轮依据。
          if (receipt?.ok !== true || typeof receipt.round_id !== 'string') continue
          if (lastBegin === undefined || call.seq > lastBegin.seq) lastBegin = { call, receipt }
        }
        if (lastBegin !== undefined) {
          state.boundWorkline = lastBegin.call.argumentsParsed?.workline
          state.boundExp = lastBegin.call.argumentsParsed?.exp
          const roundId = lastBegin.receipt.round_id
          let roundState = 'open'
          for (const call of facts.calls.values()) {
            if (call.seq <= lastBegin.call.seq) continue
            if (call.name !== TOOL) continue
            const action = call.argumentsParsed?.action
            if (action !== 'finish' && action !== 'pause' && action !== 'resume') continue
            if (call.argumentsParsed?.round_id !== roundId) continue
            const receipt = parseReceipt(call)
            if (receipt?.ok !== true) continue // 失败的动作不改变轮状态
            if (action === 'finish') {
              roundState = receipt.status === 'finished_awaiting_compaction' || receipt.compaction?.pending === true
                ? 'closed' : (receipt.paused === true ? 'paused' : roundState)
            } else if (action === 'pause') {
              if (receipt.paused === true || receipt.status === 'paused' || receipt.state === 'paused') roundState = 'paused'
            } else if (action === 'resume') {
              if (receipt.state === 'open' || receipt.status === 'open') roundState = 'open'
            }
          }
          if (roundState === 'open' || roundState === 'paused') {
            state.activeRoundId = roundId
            state.paused = roundState === 'paused'
          } else {
            state.activeRoundId = undefined
            state.paused = false
          }
          await diagnostic('binding-restored', {
            session: sessionId, workline: state.boundWorkline, exp: state.boundExp ?? null,
            activeRoundId: state.activeRoundId ?? null, roundState, source: 'paired-receipt',
          })
        }
      }
      let defineTool
      try {
        defineTool = dependencies.defineTool ?? (await loadTools(profileDir ?? projectRoot)).defineTool
      } catch (error) {
        state.unavailable = 'defineTool'
        await diagnostic('mount-unavailable', { session: sessionId, stage: 'defineTool', reason: reasonOf(error) })
        return
      }
      const fiber = agent.ctx.inject(['tools', 'systemPrompt'], scoped => {
        scoped.systemPrompt.section({
          name: 'work-round',
          order: 950,
          text: context => (context?.agent === undefined || context?.agent === agent) ? workRoundPrompt(state) : '',
        })
        scoped.tools.register(defineTool(toolDefinition(state)))
      })
      fibers.set(sessionId, fiber)
      await collectResearch(agent)
      await diagnostic('tool-mounted', {
        session: sessionId, tool: TOOL, cwd: agent.session?.header?.cwd ?? null,
        stateDir, scriptPath, pythonExe, compaction: serializableProbe(probeCompaction(ctx, agent)),
      })
    } catch (error) {
      const state = sessions.get(sessionId)
      if (state !== undefined) state.unavailable = 'inject'
      await diagnostic('mount-unavailable', { session: sessionId, stage: 'inject', reason: reasonOf(error) })
    } finally {
      mounting.delete(sessionId)
    }
  }

  // 注册表事件：新建/冷恢复的会话与加载时已存在的会话都要挂。
  ctx.on('agent/created', async ({ agent }) => { await mount(agent) })
  ctx.on('agent/disposed', async ({ agent }) => {
    const sessionId = agent?.session?.id
    if (typeof sessionId !== 'string') return
    const fiber = fibers.get(sessionId)
    fibers.delete(sessionId)
    sessions.delete(sessionId)
    if (fiber !== undefined) await fiber.dispose?.().catch?.(() => {})
  })

  // 安全点 ①：每个 step 前（此时 turn 已打开，finish 结果也已配对）—— 轮末增量压缩走 turn 模式。
  ctx.on('agent/pre-step', async (payload, next) => {
    const agent = payload?.agent
    const state = agent?.session?.id === undefined ? undefined : sessions.get(agent.session.id)
    if (state?.pending !== undefined && disposed === false) {
      try {
        await attemptCompaction(state, 'turn', payload?.signal)
      } catch (error) {
        // ⛔ 任何压缩失败都不能打断本轮：只记诊断，轮状态保持「已结束待压缩」。
        await diagnostic('prestep-compaction-threw', { session: agent.session.id, reason: reasonOf(error) })
      }
    }
    return next()
  })

  // 安全点 ②：会话转 idle（没有进行中的 turn）—— 走 idle 模式（由引擎内部 runMaintenance 串行化）。
  ctx.on('agent/status', async ({ agent, status }) => {
    if (status !== 'idle') return
    const state = agent?.session?.id === undefined ? undefined : sessions.get(agent.session.id)
    if (state?.pending === undefined || disposed) return
    try {
      await attemptCompaction(state, 'idle', undefined)
    } catch (error) {
      await diagnostic('idle-compaction-threw', { session: agent.session.id, reason: reasonOf(error) })
    }
  })

  // 守卫：只拦本插件自己的 work_round begin/resume（有未完成轮/待压缩）。
  // ⛔ 不拦安全停机、读诊断、当前轮修复（它们不是 work_round）；也**不**声称任意本地 write 都物理受控。
  let disposeGuard = () => {}
  if (typeof ctx.tools?.guard !== 'function') {
    await diagnostic('guard-unavailable', { reason: 'ctx.tools.guard 不存在：本插件不自称有工具级守卫（工具内部仍会拒绝开新轮）。' })
  } else {
    disposeGuard = ctx.tools.guard(execution => {
      if (execution?.name !== TOOL) return undefined
      const action = execution?.arguments?.action
      // 只拦 begin：resume 是合法恢复（内部会核 Python 的 paused 状态与同身份）；
      // status/finish/pause 一律不拦（读状态、结束当前轮、暂停都是允许动作）。
      if (action !== 'begin') return undefined
      const sessionId = execution?.agent?.session?.id
      if (typeof sessionId !== 'string') return undefined
      const state = sessions.get(sessionId)
      if (state === undefined) return undefined
      if (state.pending !== undefined) {
        return `work_round begin 被拒：本会话还有未完成的轮末压缩（round=${state.pending.roundId}，request_id=${state.pending.requestId}）。`
          + '等 Host 在下一个安全点完成压缩/retained 结论后再开新轮；⛔ 不重复实验，也不要绕过工具改状态。'
      }
      if (state.activeRoundId !== undefined) {
        // 同一冻结身份的重放由工具内部放行（Python 幂等）；守卫这里只提示，不拦截重放判断。
        const facts = readFacts(sessionEventsOf(execution.agent))
        const same = execution?.arguments?.exp !== undefined
          && execution?.arguments?.workline !== undefined
          && isSameBeginPayload(facts, {
            exp: execution.arguments.exp, workline: execution.arguments.workline,
            objective: execution.arguments.objective, plan: execution.arguments.plan,
            criterions: execution.arguments.criterion === undefined ? []
              : (Array.isArray(execution.arguments.criterion) ? execution.arguments.criterion : [execution.arguments.criterion]),
          })
        if (same) return undefined
        return `work_round begin 被拒：轮 ${state.activeRoundId} 还没结束（先 finish 或 pause）。`
      }
      return undefined
    })
  }

  /** 每个已挂载会话的实际作用域能力（root 缺失不作会话结论）。 */
  const sessionCapabilities = () => [...sessions.values()].map(state => ({
    sessionId: sessionIdOf(state.agent),
    compaction: serializableProbe(probeCompaction(ctx, state.agent)),
    incremental: incrementalCapability(state.agent),
  }))

  // 服务面：只读探测（给主会话/诊断用；改动作一律走工具）。
  ctx.provide('workRound', {
    version: VERSION,
    tool: TOOL,
    probe: sessionId => {
      const state = sessionId === undefined ? undefined : sessions.get(sessionId)
      return {
        pluginCtx: serializableProbe(probeCompaction(ctx)),
        scopes: sessionCapabilities(),
        ...(state === undefined ? {} : {
          session: sessionId,
          compaction: serializableProbe(probeCompaction(ctx, state.agent)),
          incremental: incrementalCapability(state.agent),
        }),
      }
    },
    policy: () => ({
      projectRoot, frameworkRoot, scriptPath, pythonExe, stateDir, scriptBasename: path.basename(scriptPath),
      maxAttempts, retryDelayMs, compactionTimeoutMs, preflightStatus,
      attestProtocol: ATTEST_PROTOCOL, attestedBy: ATTESTED_BY, attestKeyEnv: ATTEST_KEY_ENV,
      neverClaimPhysicalWriteControl: true,
    }),
    sessionView: sessionId => {
      const state = sessions.get(sessionId)
      if (state === undefined) return { mounted: false }
      return {
        mounted: true, exp: state.exp ?? null, workline: state.workline ?? null,
        activeRoundId: state.activeRoundId ?? null,
        paused: state.paused === true,
        scope: state.lastScope === undefined ? null : {
          ok: state.lastScope.ok === true, code: state.lastScope.code ?? null, reason: state.lastScope.reason ?? null,
          topics: state.lastScope.scope?.topics ?? [], bindingAvailable: state.lastScope.scope?.bindingAvailable === true,
        },
        pending: state.pending === undefined ? null : {
          requestId: state.pending.requestId, roundId: state.pending.roundId,
          attempts: state.pending.attempts, exhausted: state.pending.exhausted === true,
          scopeRefusals: state.pending.scopeRefusals ?? 0,
          lastFailure: state.pending.lastFailure ?? null,
        },
      }
    },
  })

  ctx.effect(() => async () => {
    disposed = true
    for (const state of sessions.values()) state.compacting = false
    disposeGuard()
    await Promise.all([...fibers.values()].map(fiber => Promise.resolve(fiber?.dispose?.()).catch(() => {})))
    fibers.clear()
    sessions.clear()
  })

  const compactionProbe = probeCompaction(ctx)
  for (const agent of ctx.agents?.list?.() ?? []) await mount(agent)
  const scopesProbe = []
  for (const state of sessions.values()) {
    scopesProbe.push({
      sessionId: sessionIdOf(state.agent),
      compaction: serializableProbe(probeCompaction(ctx, state.agent)),
      incremental: incrementalCapability(state.agent),
      presetDefinition: (await presetDefinitionProbe(ctx, state.agent)) ?? null,
    })
  }
  await cleanupSpawnFiles(spawnDir)
  // 加载记录：只记能力/来源 hash/策略，⛔ 不写任何凭据、不写 provider 密钥。
  try {
    await writeAtomic(path.join(diagnosticsDir, 'loaded.json'), JSON.stringify({
      loadedAt: nowIso(), pid: process.pid, runtimeEntry: import.meta.url,
      version: VERSION, tool: TOOL, projectRoot, frameworkRoot, stateDir, diagnosticsDir,
      scriptPath, scriptBasename: path.basename(scriptPath), pythonExe,
      // root 作用域可能没有 compaction（真实 preset 是 isolate 到 agent 作用域）：这里只报 root 事实。
      compaction: serializableProbe(compactionProbe),
      // 插件所在作用域的 compaction 事实（不叫 root：isolate 组内服务本就不向 root 导出）。
      pluginCtxCompactionAvailable: compactionProbe.available === true,
      // 每个已挂载会话的实际能力/来源（主会话应按当前 session 选）。
      sessions: scopesProbe,
      incremental: scopesProbe[0]?.incremental ?? incrementalCapability(),
      compactionCapability: scopesProbe.some(item => item.incremental.usable)
        ? 'incremental'
        : 'missing-incremental',
      overallCompactionService: {
        preserved: true,
        constructorName: scopesProbe[0]?.compaction?.constructorName ?? compactionProbe.constructorName ?? '',
        note: '整体自动 pressure/overflow/手动压缩仍由原 backend 负责；本插件不替换、不 new 引擎、不改原服务。',
      },
      attest: {
        keyFiles: { attest: attestKeyFile, evidence: evidenceKeyFile },
        envVars: { attest: ATTEST_KEY_ENV, evidence: EVIDENCE_KEY_ENV },
        keyMaterialLogged: false, separateDomains: true,
        hmac: 'HMAC-SHA256(utf8(secret), canonical JSON without hmac)',
      },
      evidence: { protocol: 'work-round-evidence/1', signed: true, domainSeparated: true },
      topicBinding: {
        source: topicBinding.source, origin: topicBinding.origin, sha256: topicBinding.sha256,
        available: topicBinding.available === true,
        error: topicBinding.error ?? null,
        candidates: topicBinding.tried.map(item => ({ origin: item.origin, path: item.path, reason: item.reason })),
        note: '轮末增量压缩的范围门复用 dsh-status-review/binding.mjs 的 boundTopics(root, sessionId)；'
          + '模块默认按显式结构根发现：<projectRoot>/install/dsh-status-review/binding.mjs 或插件同级 ../dsh-status-review/binding.mjs，'
          + '⛔ 不按 cwd、⛔ 不猜祖先；冻结 release（releases/<hash>/ 没有同级适配器）由 install.mjs 写入已核验的绝对路径 topicBindingModule；'
          + '⛔ 不复制 SQL、不自动绑定专题，读不到就 fail-closed（不压缩）。',
      },
      ackedLedger: { file: ackedFile, entries: Object.keys(ackedMap).length, rule: 'ack 被 Python 接受 ⇒ 先落账本再清 pending；adopt/finish 见到账本一律不重建。' },
      policy: {
        preflightStatus, maxAttempts, retryDelayMs, compactionTimeoutMs, toolTimeoutMs,
        safePoints: [
          'agent/pre-step → ctx.compaction.compactIncremental(agent,{end[,after]})',
          'agent/status idle → ctx.compaction.compactIncrementalNow(agent,{end[,after]})',
          'incrementalModule.runIncrementalCompaction({ctx: buildHelperContext(ctx),agent,end,owner[,after]}) 仅当原服务缺对应模式方法时使用',
        ],
        finishBoundary: 'finish tool/call 的配对 tool/result seq（绝不用 surface.last；绝不在 finish 调用内压缩）',
        coverageRule: 'shadowedSeqs 必须含 finish 结果 seq，且 finish 之后的 surface 节点必须保留',
        ackFlushRule: '任何 ack 之前 ctx.sessions.flush(agent.session) 必须返回 true；false/抛错/缺方法一律保持待压缩',
        helperInjection: '增量 helper 直接读 ctx.llm/tokenMeter/sessions：用 ctx.get 组装外观 ctx，不经全局、不触发 without-inject；缺服务时如实报告并保持 pending',
        retainedPolicy: '只有引擎 typed IncrementalCompactionNoShrinkError 且 payload 覆盖本轮 finish 边界才 retained；先可靠落盘证明再 ack（写失败不 ack），成功后持久化真实 finishResultSeq，后续请求传 after',
        nonShrinkingPolicy: '只有引擎 typed IncrementalCompactionNoShrinkError 且 payload 覆盖本轮 finish 边界才 retained；skip/null/unbalanced 一律保持待压缩',
        skipPolicy: 'skip 不等于已处理：只有既存成功结束的 compaction summary 覆盖 finish 边界才 ack scope=overall',
        autoOverallCompaction: '仍由 basic backend 负责，本插件不接管',
        guardScope: '只拦 work_round begin；不拦安全停机/读诊断/当前轮修复/合法 resume；不声称任意本地 write 物理受控',
        identity: 'exec.agent.session.id（参数里的 session/agent/call_id/host_attested 一律拒绝）',
        workline: '由真实会话历史里的 begin 绑定派生；同 session 同 exp 不允许改 workline；跨 exp 换线需 independent_of + 独立 objective',
        verificationBoundary: '工具只核证据真实性/一致性；自然语言验收由主 agent/人判定；evidence 存在不等于 scientific success',
        compactionScope: '轮末增量压缩只在「本项目 + 根会话 + 当前有效专题绑定」三者同时成立时做；每次安全点重核（不缓存）；'
          + '未绑定/读不到绑定一律不调摘要模型、不 ack、保留 pending；⛔ 不自动 claim/绑定专题，⛔ 不影响原 DSH 整体压缩。',
        recovery: 'adoptPending 需要 Python status 逐字段确认（exp/session/round_id/request_id + compaction.pending=true）且不在已确认账本；'
          + '清 pending 只认账本或 status 里的 acked_at + ack_trust=hmac（空 pending 不算确认，⛔ 不清未确认轮）。',
        ackConcurrency: '每会话一个安全点单飞锁（attemptCompaction 全程持有）+ 每轮一次 ack 单飞（ackPending 复用进行中的结果）。',
      },
      mountedSessions: [...sessions.keys()],
    }, null, 2))
  } catch (error) {
    await diagnostic('loaded-json-failed', { reason: reasonOf(error) })
  }
  await diagnostic('plugin-loaded', {
    version: VERSION, stateDir, scriptPath,
    pluginCtxCompactionAvailable: compactionProbe.available === true,
    capability: incrementalCapability(),
    topicBinding: { source: topicBinding.source, sha256: topicBinding.sha256, available: topicBinding.available === true, error: topicBinding.error ?? null },
  })
}

/** 供测试/诊断：状态文件命名规则。 */
export const evidenceFileOf = (stateDir, sessionId, roundId) =>
  path.join(stateDir, 'evidence', sha256Text(`${sessionId}\n${roundId}`).slice(0, 16), `${roundId}.evidence.json`)

/** 供测试：把工具定义导出成纯函数（不注册），用于真实 schema 校验。 */
export function buildToolDefinitionForTest(dependencies = {}) {
  const fakeState = { agent: { session: { id: 'test-session' } }, unavailable: undefined }
  return buildStandaloneToolDefinition(fakeState, dependencies)
}

/**
 * 纯构造：给定 state 造出 defineTool 入参（与 index 内部同形状；测试直接用真实 dsh-tools 校验 schema）。
 * @param {object} state - 会话状态。
 * @param {object} [hooks] - 测试钩子（execute 可覆盖）。
 * @returns {object} 工具定义。
 */
export function buildStandaloneToolDefinition(state, hooks = {}) {
  const noop = async () => JSON.stringify({ ok: false, reason: '测试桩未注入执行面' })
  return {
    name: TOOL,
    description: '工作轮工具（schema 校验用）。',
    parameters: {
      action: { type: 'string', enum: [...ACTIONS], required: true },
      exp: { type: 'string', required: true },
      ...researchParameters,
      work_type: { type: 'string', enum: [...WORK_TYPES] },
      workline: { type: 'string' },
      round_id: { type: 'string' },
      plan: { type: 'string' },
      objective: { type: 'string' },
      criterion: { type: 'array', items: { type: 'string' } },
      independent_of: { type: 'string' },
      verdict: { type: 'string', enum: [...VERDICTS] },
      evidence: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            criterion: { type: 'string', required: true },
            kind: { type: 'string', enum: ['host_attested', 'test_result', 'artifact', 'metric', 'tool_result'], required: true },
            outcome: { type: 'string', enum: [...OUTCOMES], required: true },
            path: { type: 'string' },
            sha256: { type: 'string' },
            call_id: { type: 'string' },
            tool: { type: 'string' },
            code: { type: 'string' },
            value: { type: 'json' },
            note: { type: 'string' },
          },
        },
      },
      summary: { type: 'string' },
      pause_reason: { type: 'string' },
      blocker: { type: 'string' },
      scope: { type: 'string', enum: ['round', 'overall'] },
      covers: { type: 'array', items: { type: 'string' } },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
    isConcurrencySafe: () => false,
    timeoutMs: 300000,
    execute: hooks.execute ?? noop,
  }
}

// GENERATED-BY: DSH 2026-12-14
// LAST-EDIT: 2026-12-14；针对既有整体覆盖的独立只读判据。
// PURPOSE: 仅辨认已提交的历史覆盖，不调用模型、签名或工作轮写接口。
// ORIGIN: work-round core 的 locateFinishBoundary 和 detectOverallCoverage。
// CUMULATIVE-DELTA: 强制摘要实际替换区间、唯一完成事件和严格次序。
function historicalCoverage(events,callSeq,resultSeq){
  const nodes=[];let prev=-1,hit,finished=false
  for(const e of events){
    if(!Number.isSafeInteger(e.seq)||e.seq<=prev)return false
    prev=e.seq
    if(e.type==='compaction/end'&&hit&&e.data?.compactionId===hit.id){
      if(finished||e.data.error!==undefined||e.seq<=hit.seq)return false
      finished=true
    }
    const op=e.surfaceOp
    if(op===undefined)continue
    if(op==='append'){nodes.push(e.seq);continue}
    if(op?.op!=='replace')return false
    const i=nodes.indexOf(op.startSeq),j=nodes.indexOf(op.endSeq)
    if(i<0||j<i)return false
    const removed=nodes.splice(i,j-i+1,e.seq)
    if(!removed.includes(resultSeq))continue
    const id=e.data?.source?.compactionId
    const summary=events.find(x=>x.type==='compaction/summary'&&x.data?.compactionId===id)
    if(hit||e.type!=='user/message'||e.data?.source?.kind!=='compact-checkpoint'||typeof id!=='string'||!id||!summary||summary.data.error!==undefined||!(callSeq<resultSeq&&resultSeq<summary.seq&&summary.seq<e.seq))return false
    const shadow=summary.data.shadowedSeqs
    if(!Array.isArray(shadow)||shadow.length!==removed.length||!removed.every((n,k)=>shadow[k]===n))return false
    if(events.filter(x=>x.type==='compaction/summary'&&x.data?.compactionId===id).length!==1||events.filter(x=>x.type==='compaction/end'&&x.data?.compactionId===id).length!==1)return false
    hit={id,seq:e.seq}
  }
  return Boolean(hit&&finished&&!nodes.includes(resultSeq))
}
