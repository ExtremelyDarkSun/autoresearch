// LAST-EDIT: 研究轮关联输入校验（DSH 工作轮子会话）。
// CUMULATIVE-DELTA: begin/finish 接受可选研究关联或非正式阶段声明，不变更 Python argv。
// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。本文件是 work_round 的全部**纯逻辑**：参数规整、Python argv 固定化、
//   会话事件事实表（真实 tool/call + 配对 tool/result）、证据核验（主机可核的才算 met）、
//   finish 边界定位（真实 callId → tool/result 的 seq）、压缩覆盖/整体覆盖判定、轮末证词（HMAC）与
//   Python 输出信封解析。没有任何 ctx / spawn / 定时器，便于离线单测。
// PURPOSE: 给本目录 index.mjs 提供唯一状态源（Python work_round.py）之上的 Host 侧机械核验，
//          保证「布尔/文件存在」不被当成成功、「模型自写 host_attested」不被接受、
//          轮末压缩只在真实 finish 结果边界上 ack，且非收缩短段有明确 retained 结果而不是假 ack。
// ORIGIN: 父 session-<UUID> 转达的用户要求与 Python/Host 接口口径
//         （work_round.py begin/finish/status/ack-compaction；attestation protocol work-round-compaction/1）；
//         宿主事件契约：packages/core/session/src/types.ts（tool/call、tool/result、compaction/*）、
//         packages/core/session/src/surface.ts（session.surface.nodes）、
//         packages/compaction/compaction/src/types.ts（CompactionResult.shadowedSeqs）。
// ⛔ 本文件不连远端、不读 Python 源码、不猜专题语义；不可核的东西一律记成不确认，不写成成功。
import path from 'node:path'
import { createHash, createHmac } from 'node:crypto'

/** 插件版本（写进工具返回与 loaded.json）。 */
export const VERSION = '0.1.0'
/** 模型工具名。 */
export const TOOL = 'work_round'
/** 工具动作。 */
export const ACTIONS = Object.freeze(['begin', 'finish', 'status', 'pause', 'resume'])
/** finish 结论。 */
export const VERDICTS = Object.freeze(['success', 'ended_unmet', 'paused'])
/** 六类工作类型 id（与 kernel/autoresearch/work_types.py 的 KINDS 对齐；成果标准只在那个 Python 模块定义，此处不复制）。 */
export const WORK_TYPES = Object.freeze(['diagnostic', 'environment_repair', 'data_preparation', 'framework_repair', 'apparatus_acceptance', 'research'])
/** 证据类型。 */
export const EVIDENCE_KINDS = Object.freeze(['host_attested', 'test_result', 'artifact', 'metric', 'tool_result'])
/** 证据结论。 */
export const OUTCOMES = Object.freeze(['met', 'not_met', 'inconclusive'])
/** 压缩 ack 范围。 */
export const ACK_SCOPES = Object.freeze(['round', 'overall'])
/** 轮末证词协议名。 */
export const ATTEST_PROTOCOL = 'work-round-compaction/1'

/** Host 调 Python 时声明的压缩策略（Host 自己签压缩确认 ⇒ 必须 required；Python 默认仍是 none）。 */
export const HOST_COMPACTION_POLICY = 'required'
/** 证据签名协议名（与压缩证词**分域**，避免一份签名被挪到别的用途）。 */
export const EVIDENCE_PROTOCOL = 'work-round-evidence/1'
/** 证据签名用途域。 */
export const EVIDENCE_PURPOSE = 'dsh-work-round/evidence'
/** 证词签发者（Python 必须校验这个固定值，不接受模型自写）。 */
export const ATTESTED_BY = 'dsh-host-plugin/work-round'
/** 允许的顶层工具参数键（隐藏身份键一律不在其中）。 */
export const TOP_KEYS = Object.freeze([
  'action', 'exp', 'workline', 'round_id', 'plan', 'objective', 'criterion',
  'work_type', 'research_link', 'research_informal',
  'verdict', 'evidence', 'summary', 'pause_reason', 'blocker', 'scope', 'covers', 'request_id',
  'independent_of',
])
/** 身份/证词类键：模型一旦尝试自带就明确拒绝（不允许参数伪造会话身份或 Host 证词）。 */
export const FORBIDDEN_KEYS = Object.freeze([
  'session', 'session_id', 'sessionId', 'agent', 'agent_id', 'call_id', 'callId',
  'host_attested', 'host_attestation', 'attested_by', 'hmac', 'nonce', 'issued_at',
  'evidence_path', 'attestation', 'signature',
])
/** 证据条目里**不接受**模型自写的键（Host 专属证词）；call_id 不在其中——它是用来查已有真实调用的引用。 */
export const EVIDENCE_FORBIDDEN_KEYS = Object.freeze([
  'session', 'session_id', 'sessionId', 'agent', 'agent_id',
  'host_attested', 'host_attestation', 'attested_by', 'hmac', 'nonce', 'issued_at',
  'signature', 'attestation',
])
/** 证据条目的允许键（模型不得写 host_attested/hmac 等 Host 专属字段）。 */
export const EVIDENCE_KEYS = Object.freeze([
  'criterion', 'kind', 'outcome', 'path', 'sha256', 'call_id', 'tool', 'code', 'value', 'note',
])
/** 标识符形状：exp / workline / round_id 都走这一条（不接受路径分隔符与空白）。 */
export const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
/** 摘要/证据文本上限（防止把整篇日志塞进 argv）。 */
export const LIMITS = Object.freeze({ summary: 20000, note: 2000, criterion: 500, value: 4000, evidence: 64 })

/** 带稳定 code 的插件错误（供工具错误与诊断区分）。 */
export class WorkRoundError extends Error {
  /**
   * @param {string} code - 稳定错误码。
   * @param {string} message - 面向模型的中文说明。
   * @param {object} [extra] - 附加字段。
   */
  constructor(code, message, extra = {}) {
    super(message)
    this.name = 'WorkRoundError'
    this.code = code
    Object.assign(this, extra)
  }
}

/**
 * 造一个带 code 的错误。
 * @param {string} code - 稳定错误码。
 * @param {string} message - 中文说明。
 * @param {object} [extra] - 附加字段。
 * @returns {WorkRoundError} 错误。
 */
export function fail(code, message, extra = {}) {
  return new WorkRoundError(code, message, extra)
}

/** 文本化错误原因。 */
export const reasonOf = error => (error instanceof Error ? error.message : String(error))
/** 文本 sha256（UTF-8）。 */
export const sha256Text = value => createHash('sha256').update(String(value), 'utf8').digest('hex')
/** 字节 sha256。 */
export const sha256Bytes = bytes => createHash('sha256').update(bytes).digest('hex')
/**
 * 宿主配对证据记录的文件名（确定性、可重试）：判据原文取哈希，调用 id 只留安全 token。
 * Windows 非法字符（< > : " / \ | ? *）与判据长度都不进文件名；判据原文仍原样保存在
 * 记录与签名条目的 `criterion` 字段里，匹配语义不变。
 * @param {string} criterion - 验收判据原文。
 * @param {string} callId - 真实工具调用 id。
 * @returns {string} 文件名（不含目录，最长 96 字符）。
 */
export function hostRecordFileName(criterion, callId) {
  const digest = sha256Text(criterion ?? '').slice(0, 16)
  const safe = String(callId ?? '').replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 64) || 'call'
  return `ev-${digest}-${safe}.host.json`
}
/** 路径是否在根内（Windows 忽略大小写，两边都正斜杠）。 */
export function withinRoot(root, candidate) {
  if (typeof candidate !== 'string' || candidate === '') return false
  const norm = value => path.resolve(value).replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '')
  const base = norm(root)
  const target = norm(candidate)
  return target === base || target.startsWith(base + '/')
}

/**
 * 校验一个标识符（exp / workline / round_id）。
 * @param {unknown} value - 候选值。
 * @param {string} field - 字段名（错误信息用）。
 * @returns {string} 规整后的标识符。
 */
export function assertId(value, field) {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw fail('WORK_ROUND_INPUT_ID', `${field} 必须是 ${ID_RE.source} 形状的标识符（不接受路径、空白或空值）：收到 ${JSON.stringify(value)}。`)
  }
  return value
}

/**
 * 规整一行证据（只做形状，不做核验）。
 * @param {unknown} raw - 模型给的条目。
 * @param {number} index - 序号。
 * @returns {object} 规整后的条目。
 */
export function normalizeEvidenceItem(raw, index) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw fail('WORK_ROUND_EVIDENCE_SHAPE', `evidence[${index}] 必须是对象。`)
  }
  const keys = Object.keys(raw)
  const forbidden = keys.filter(key => EVIDENCE_FORBIDDEN_KEYS.includes(key))
  if (forbidden.length > 0) {
    throw fail('WORK_ROUND_EVIDENCE_FORGED',
      `evidence[${index}] 不接受模型自写字段：${forbidden.join('、')}。`
      + 'host_attested / host_attestation 只能由 Host 依据真实 tool/call + 配对 tool/result 生成；模型给的一律拒绝。'
      + '（引用调用用 call_id，Host 会去会话历史核配对结果。）')
  }
  const extra = keys.filter(key => !EVIDENCE_KEYS.includes(key))
  if (extra.length > 0) {
    throw fail('WORK_ROUND_EVIDENCE_EXTRA', `evidence[${index}] 有不认识的键：${extra.join('、')}。允许的键只有 ${EVIDENCE_KEYS.join('、')}。`)
  }
  const criterion = typeof raw.criterion === 'string' ? raw.criterion.trim() : ''
  if (criterion === '' || criterion.length > LIMITS.criterion) {
    throw fail('WORK_ROUND_EVIDENCE_CRITERION', `evidence[${index}].criterion 必须是 1..${LIMITS.criterion} 字的验收判据原文。`)
  }
  const kind = raw.kind
  if (!EVIDENCE_KINDS.includes(kind)) {
    throw fail('WORK_ROUND_EVIDENCE_KIND', `evidence[${index}].kind 必须是 ${EVIDENCE_KINDS.join(' / ')}；收到 ${JSON.stringify(kind)}。`)
  }
  const outcome = raw.outcome
  if (!OUTCOMES.includes(outcome)) {
    throw fail('WORK_ROUND_EVIDENCE_OUTCOME', `evidence[${index}].outcome 必须是 ${OUTCOMES.join(' / ')}；收到 ${JSON.stringify(outcome)}。`)
  }
  const item = { criterion, kind, outcome }
  for (const key of ['path', 'sha256', 'call_id', 'tool', 'code', 'note']) {
    if (raw[key] === undefined) continue
    if (typeof raw[key] !== 'string') throw fail('WORK_ROUND_EVIDENCE_SHAPE', `evidence[${index}].${key} 必须是字符串。`)
    if (raw[key] === '') throw fail('WORK_ROUND_EVIDENCE_SHAPE', `evidence[${index}].${key} 不能是空串。`)
    item[key] = raw[key]
  }
  if (item.sha256 !== undefined && !/^[0-9a-f]{64}$/i.test(item.sha256)) {
    throw fail('WORK_ROUND_EVIDENCE_SHAPE', `evidence[${index}].sha256 必须是 64 位十六进制。`)
  }
  if (raw.value !== undefined) {
    if (typeof raw.value !== 'string' && typeof raw.value !== 'number') {
      throw fail('WORK_ROUND_EVIDENCE_SHAPE', `evidence[${index}].value 只能是字符串或数字。`)
    }
    item.value = String(raw.value).slice(0, LIMITS.value)
  }
  if (item.note !== undefined) item.note = item.note.slice(0, LIMITS.note)
  return item
}

export function normalizeResearchLink(link) {
  if (!link || typeof link !== 'object' || Array.isArray(link)
    || Object.keys(link).some(k => !['workflow_id', 'version', 'experiment', 'stage'].includes(k))
    || !['final', 'milestone'].includes(link.stage) || typeof link.version !== 'string' || !/^v[1-9]\d*$/.test(link.version)) {
    throw fail('WORK_ROUND_RESEARCH', 'research_link 仅接受 workflow_id、version（如 v1）、experiment、stage（final / milestone）。')
  }
  if (typeof link.experiment !== 'string' || !link.experiment.trim() || link.experiment.length > 500 || /[\x00-\x1F]/.test(link.experiment)) {
    throw fail('WORK_ROUND_RESEARCH', 'experiment 必须是 1 至 500 字的单行实验名称或编号。')
  }
  return { workflow_id: assertId(link.workflow_id, 'workflow_id'), version: link.version,
    experiment: link.experiment, stage: link.stage }
}

/**
 * 按 action 规整工具参数：本地就拒掉身份伪造、缺字段与越界形状（不把错误留给 Python）。
 * @param {string} action - 动作。
 * @param {object} args - 模型参数。
 * @returns {object} 规整后的请求。
 */
export function normalizeRequest(action, args) {
  if (!ACTIONS.includes(action)) {
    throw fail('WORK_ROUND_ACTION', `未知 action：${JSON.stringify(action)}（只接受 ${ACTIONS.join(' / ')}）。`)
  }
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw fail('WORK_ROUND_INPUT_SHAPE', '参数必须是对象。')
  }
  const keys = Object.keys(args)
  const forbidden = keys.filter(key => FORBIDDEN_KEYS.includes(key))
  if (forbidden.length > 0) {
    throw fail('WORK_ROUND_INPUT_SPOOF',
      `不接受参数自带身份/证词键：${forbidden.join('、')}。会话身份一律取自 exec.agent 的真实会话，`
      + 'Host 证词由插件签发；模型参数不能代替它们。')
  }
  const extra = keys.filter(key => !TOP_KEYS.includes(key))
  if (extra.length > 0) {
    throw fail('WORK_ROUND_INPUT_EXTRA', `不接受额外参数键：${extra.join('、')}。允许的顶层键只有 ${TOP_KEYS.join('、')}。`)
  }
  const exp = assertId(args.exp, 'exp')
  const request = { action, exp }
  if (args.workline !== undefined) request.workline = assertId(args.workline, 'workline')
  if (args.round_id !== undefined) request.roundId = assertId(args.round_id, 'round_id')
  if (args.request_id !== undefined) request.requestId = assertId(args.request_id, 'request_id')
  if (args.plan !== undefined) {
    if (typeof args.plan !== 'string' || args.plan.trim() === '') throw fail('WORK_ROUND_INPUT_PLAN', 'plan 必须是计划文件的路径字符串。')
    request.plan = args.plan.trim()
  }
  if (args.independent_of !== undefined) {
    if (typeof args.independent_of !== 'string' || args.independent_of.trim() === '') throw fail('WORK_ROUND_INPUT_INDEPENDENT', 'independent_of 必须是原工作线标识字符串。')
    request.independentOf = assertId(args.independent_of.trim(), 'independent_of')
  }
  if (args.objective !== undefined) {
    if (typeof args.objective !== 'string' || args.objective.trim() === '') throw fail('WORK_ROUND_INPUT_OBJECTIVE', 'objective 必须是非空字符串。')
    request.objective = args.objective.trim()
  }
  if (args.criterion !== undefined) {
    const list = Array.isArray(args.criterion) ? args.criterion : [args.criterion]
    if (list.length === 0 || list.some(item => typeof item !== 'string' || item.trim() === '')) {
      throw fail('WORK_ROUND_INPUT_CRITERION', 'criterion 必须是 1 条以上的非空字符串（可重复给）。')
    }
    request.criterions = list.map(item => item.trim())
  }
  if (args.work_type !== undefined) {
    if (action !== 'begin') throw fail('WORK_ROUND_INPUT_WORK_TYPE', 'work_type 只在 begin 时接受（新轮由 begin 声明类型）。')
    if (typeof args.work_type !== 'string' || !WORK_TYPES.includes(args.work_type)) {
      throw fail('WORK_ROUND_INPUT_WORK_TYPE', `work_type 须为：${WORK_TYPES.join(' / ')}。`)
    }
    request.workType = args.work_type
  }
  if (args.research_link !== undefined || args.research_informal !== undefined) {
    if (!['begin', 'finish'].includes(action) || (request.workType && request.workType !== 'research')) {
      throw fail('WORK_ROUND_RESEARCH', '研究关联或非正式声明只用于研究轮 begin / finish。')
    }
    if (args.research_informal !== undefined) {
      if (args.research_link !== undefined || !['prototype', 'exploration', 'trial'].includes(args.research_informal)) {
        throw fail('WORK_ROUND_RESEARCH', 'research_informal 只能为 prototype / exploration / trial，不能同时绑定 research_link。')
      }
      request.researchInformal = args.research_informal
    } else {
      request.researchLink = normalizeResearchLink(args.research_link)
    }
  }
  if (args.summary !== undefined) {
    if (typeof args.summary !== 'string') throw fail('WORK_ROUND_INPUT_SUMMARY', 'summary 必须是字符串。')
    if (args.summary.length > LIMITS.summary) throw fail('WORK_ROUND_INPUT_SUMMARY', `summary 超过 ${LIMITS.summary} 字上限。`)
    request.summary = args.summary
  }
  if (args.pause_reason !== undefined) {
    if (typeof args.pause_reason !== 'string' || args.pause_reason.trim() === '') throw fail('WORK_ROUND_INPUT_PAUSE', 'pause_reason 必须是非空字符串。')
    request.pauseReason = args.pause_reason.trim()
  }
  if (args.blocker !== undefined) {
    if (typeof args.blocker !== 'string' || args.blocker.trim() === '') throw fail('WORK_ROUND_INPUT_BLOCKER', 'blocker 必须是非空字符串。')
    request.blocker = args.blocker.trim()
  }
  if (args.scope !== undefined) {
    if (!ACK_SCOPES.includes(args.scope)) throw fail('WORK_ROUND_INPUT_SCOPE', `scope 必须是 ${ACK_SCOPES.join(' / ')}。`)
    request.scope = args.scope
  }
  if (args.covers !== undefined) {
    const list = Array.isArray(args.covers) ? args.covers : [args.covers]
    if (list.length === 0) throw fail('WORK_ROUND_INPUT_COVERS', 'covers 不能为空。')
    request.covers = list.map(item => assertId(item, 'covers[]'))
  }
  if (action === 'begin') {
    if (request.workline === undefined) throw fail('WORK_ROUND_INPUT_WORKLINE', 'begin 必须给 workline（同一条工作线续接/复用一个值）。')
    if (request.roundId !== undefined) throw fail('WORK_ROUND_INPUT_ROUND', 'begin 不接受 round_id（新轮由 Python 生成；恢复暂停轮请用 resume）。')
  }
  if (action === 'resume') {
    if (request.roundId === undefined) throw fail('WORK_ROUND_INPUT_ROUND', 'resume 必须给 round_id（要恢复的那个暂停轮，不新建轮）。')
  }
  if (action === 'finish' || action === 'pause') {
    if (request.roundId === undefined) throw fail('WORK_ROUND_INPUT_ROUND', `${action} 必须给 round_id（begin 返回的那一个）。`)
    const verdict = action === 'pause' ? 'paused' : args.verdict
    if (!VERDICTS.includes(verdict)) throw fail('WORK_ROUND_INPUT_VERDICT', `verdict 必须是 ${VERDICTS.join(' / ')}；收到 ${JSON.stringify(verdict)}。`)
    request.verdict = verdict
    if (verdict === 'success' && !Array.isArray(args.evidence)) {
      throw fail('WORK_ROUND_INPUT_EVIDENCE', 'verdict=success 必须给 evidence 数组（真实 tool 调用与产物证据）；没有证据不算成功。')
    }
    if (args.evidence !== undefined) {
      if (!Array.isArray(args.evidence) || args.evidence.length === 0) throw fail('WORK_ROUND_INPUT_EVIDENCE', 'evidence 必须是非空数组。')
      if (args.evidence.length > LIMITS.evidence) throw fail('WORK_ROUND_INPUT_EVIDENCE', `evidence 最多 ${LIMITS.evidence} 条。`)
      request.evidence = args.evidence.map((item, index) => normalizeEvidenceItem(item, index))
    }
    if (verdict !== 'paused' && (request.summary === undefined || request.summary.trim() === '')) {
      throw fail('WORK_ROUND_INPUT_SUMMARY', `${action} 必须给 summary（本轮实际做了什么、看到什么、没做什么）。`)
    }
    if (verdict === 'paused' && request.pauseReason === undefined && request.blocker === undefined) {
      throw fail('WORK_ROUND_INPUT_PAUSE', 'pause 必须给 pause_reason 或 blocker（写清为什么停、卡在哪）。')
    }
  }
  return request
}

/** 把 argv 里的值统一成字符串（不接受 undefined）。 */
const arg = value => {
  if (value === undefined) throw fail('WORK_ROUND_ARGV', '内部错误：argv 里出现 undefined。')
  return String(value)
}

/**
 * Python 子命令 argv（**不含**脚本路径；固定顺序，无 shell，无字符串拼接）。
 * @param {'begin'|'finish'|'status'|'ack-compaction'} command - 子命令。
 * @param {object} params - 参数。
 * @returns {string[]} argv。
 */
export function pythonArgv(command, params) {
  const argv = [command]
  // Host 自己就是压缩确认的签出方：会读/签压缩确认的子命令显式声明 required，
  // ⛔ 不靠「Python 默认 none 也照样 pending」这种巧合（Python 默认仍是 none，见 §15.9.4 分层）。
  const policy = params.compactionPolicy ?? HOST_COMPACTION_POLICY
  const withPolicy = () => { if (policy !== undefined) argv.push('--compaction-policy', arg(policy)) }
  if (command === 'begin') {
    argv.push('--exp', arg(params.exp), '--session', arg(params.sessionId), '--workline', arg(params.workline))
    if (params.workType !== undefined) argv.push('--work-type', arg(params.workType))
    if (params.planPath !== undefined) argv.push('--plan', arg(params.planPath))
    if (params.objective !== undefined) argv.push('--objective', arg(params.objective))
    for (const criterion of params.criterions ?? []) argv.push('--criterion', arg(criterion))
    return argv
  }
  if (command === 'finish') {
    argv.push('--exp', arg(params.exp), '--session', arg(params.sessionId), '--round-id', arg(params.roundId))
    // Python CLI：`--evidence` 收 JSON 或 `@文件`；我们的证据条目是文件，所以必须带 `@`。
    argv.push('--verdict', arg(params.verdict), '--evidence', '@' + arg(params.evidencePath), '--summary', arg(params.summary))
    // Python CLI 的暂停理由参数是 `--reason`（不是 --pause-reason）。
    if (params.pauseReason !== undefined) argv.push('--reason', arg(params.pauseReason))
    if (params.blocker !== undefined) argv.push('--blocker', arg(params.blocker))
    withPolicy()
    return argv
  }
  if (command === 'resume') {
    argv.push('--exp', arg(params.exp), '--session', arg(params.sessionId), '--round-id', arg(params.roundId))
    return argv
  }
  if (command === 'pause') {
    argv.push('--exp', arg(params.exp), '--session', arg(params.sessionId), '--round-id', arg(params.roundId))
    argv.push('--reason', arg(params.reason))
    if (params.blocker !== undefined) argv.push('--blocker', arg(params.blocker))
    return argv
  }
  if (command === 'status') {
    argv.push('--exp', arg(params.exp))
    if (params.workline !== undefined) argv.push('--workline', arg(params.workline))
    if (params.roundId !== undefined) argv.push('--round-id', arg(params.roundId))
    withPolicy()
    return argv
  }
  if (command === 'ack-compaction') {
    argv.push('--exp', arg(params.exp), '--session', arg(params.sessionId), '--attestation', arg(params.attestationPath))
    argv.push('--scope', arg(params.scope))
    for (const roundId of params.covers ?? []) argv.push('--covers', arg(roundId))
    withPolicy()
    return argv
  }
  throw fail('WORK_ROUND_ARGV', `未知 Python 子命令：${String(command)}。`)
}

/**
 * 从工具参数里取一条 tool/result 的纯文本（只拼接 text 块，不解析其它块）。
 * @param {object} message - tool/result 的 message。
 * @returns {string} 文本。
 */
export function toolResultText(message) {
  const content = message?.content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/**
 * 读一个会话的事件事实表：真实 tool/call、配对 tool/result、compaction 摘要与 turn 边界。
 * @param {readonly object[]} events - session.snapshotEvents() 或 ownEvents()。
 * @returns {object} 事实表。
 */
export function readFacts(events) {
  const list = Array.isArray(events) ? events : []
  const calls = new Map()
  const results = new Map()
  const summaries = []
  const compactionEnds = new Map()
  const turnEnds = []
  let lastSeq = -1
  for (const event of list) {
    const seq = Number.isSafeInteger(event?.seq) ? event.seq : undefined
    if (seq !== undefined && seq > lastSeq) lastSeq = seq
    if (event?.type === 'tool/call') {
      const callId = String(event.data?.callId ?? '')
      if (callId === '') continue
      let parsed
      const raw = typeof event.data?.arguments === 'string' ? event.data.arguments : ''
      try { parsed = raw === '' ? undefined : JSON.parse(raw) } catch { parsed = undefined }
      calls.set(callId, {
        callId,
        name: String(event.data?.name ?? ''),
        argumentsRaw: raw,
        argumentsParsed: parsed,
        seq: seq ?? -1,
        time: event.time,
        turn: event.data?.turn,
        step: event.data?.step,
      })
      continue
    }
    if (event?.type === 'tool/result') {
      const callId = String(event.data?.message?.source?.callId ?? event.data?.message?.toolCallId ?? '')
      if (callId === '') continue
      const text = toolResultText(event.data?.message)
      results.set(callId, {
        callId,
        seq: seq ?? -1,
        time: event.time,
        isError: event.data?.message?.isError === true || event.data?.error !== undefined,
        text,
        textSha256: sha256Text(text),
      })
      continue
    }
    if (event?.type === 'compaction/summary') {
      const shadowed = Array.isArray(event.data?.shadowedSeqs) ? event.data.shadowedSeqs : []
      summaries.push({
        seq: seq ?? -1,
        compactionId: String(event.data?.compactionId ?? ''),
        shadowedSeqs: shadowed.filter(item => Number.isSafeInteger(item)),
        shadowedRange: event.data?.shadowedRange,
      })
      continue
    }
    if (event?.type === 'compaction/end') {
      compactionEnds.set(String(event.data?.compactionId ?? ''), { seq: seq ?? -1, error: event.data?.error })
      continue
    }
    if (event?.type === 'turn/end') turnEnds.push(seq ?? -1)
  }
  return { events: list, calls, results, summaries, compactionEnds, turnEnds, lastSeq }
}

/**
 * 一条 tool/call 的配对结果（没有就 undefined）。
 * @param {object} facts - 事实表。
 * @param {string} callId - 调用 id。
 * @returns {object|undefined} 结果。
 */
export const pairedResult = (facts, callId) => facts.results.get(callId)

/**
 * 找某个 round 的 begin 调用（按 `arguments.action === 'begin'` 且配对结果文本里出现该 round_id）。
 * @param {object} facts - 事实表。
 * @param {string} roundId - 轮 id。
 * @returns {{call: object, result: object}|undefined} 定位结果。
 */
export function findRoundBegin(facts, roundId) {
  let found
  for (const call of facts.calls.values()) {
    if (call.name !== TOOL) continue
    if (call.argumentsParsed?.action !== 'begin') continue
    const result = facts.results.get(call.callId)
    if (result === undefined) continue
    if (!result.text.includes(roundId)) continue
    if (found === undefined || call.seq > found.call.seq) found = { call, result }
  }
  return found
}

/**
 * 找最后一次 work_round finish 调用（轮末边界定位用；⛔ 不认模型在参数里自称的 call_id）。
 * @param {object} facts - 事实表。
 * @param {string} [roundId] - 指定轮 id 时只认结果里出现该 id 的调用。
 * @returns {{call: object, result: object}|undefined} 定位结果（result 可能缺）。
 */
export function findFinishCall(facts, roundId) {
  let found
  for (const call of facts.calls.values()) {
    if (call.name !== TOOL) continue
    const action = call.argumentsParsed?.action
    if (action !== 'finish' && action !== 'pause') continue
    const result = facts.results.get(call.callId)
    if (roundId !== undefined) {
      if (result === undefined || !result.text.includes(roundId)) continue
      if (call.argumentsParsed?.round_id !== roundId && call.argumentsParsed?.roundId !== roundId) continue
    }
    if (found === undefined || call.seq > found.call.seq) found = { call, ...(result === undefined ? {} : { result }) }
  }
  return found
}

/**
 * 当前 surface 顺序的 seq 列表（优先真实 `session.surface.nodes`，读不到再从事件推导）。
 * ⛔ 读不到就返回 undefined，调用方必须当成「不确认」而不是「空 surface」。
 * @param {object} session - agent.session。
 * @param {readonly object[]} [events] - 已读事件（推导用）。
 * @returns {number[]|undefined} surface seqs。
 */
export function surfaceNodesOf(session, events) {
  try {
    const nodes = session?.surface?.nodes
    if (nodes !== undefined && nodes !== null && typeof nodes[Symbol.iterator] === 'function') {
      return [...nodes].map(item => Number(item)).filter(item => Number.isSafeInteger(item))
    }
  } catch { /* 读不到就走推导 */ }
  return deriveSurfaceNodes(events)
}

/**
 * 从事件推导 surface（append / replace 两种 surfaceOp）。
 * @param {readonly object[]} [events] - 会话事件。
 * @returns {number[]|undefined} surface seqs（没有事件时 undefined）。
 */
export function deriveSurfaceNodes(events) {
  if (!Array.isArray(events) || events.length === 0) return undefined
  const nodes = []
  let sawMarker = false
  for (const event of events) {
    const seq = Number.isSafeInteger(event?.seq) ? event.seq : undefined
    if (seq === undefined) continue
    const op = event.surfaceOp
    if (op === undefined) continue
    sawMarker = true
    if (op === 'append') { nodes.push(seq); continue }
    if (op !== null && typeof op === 'object' && op.op === 'replace') {
      const startIdx = nodes.indexOf(Number(op.startSeq))
      const endIdx = nodes.indexOf(Number(op.endSeq))
      if (startIdx === -1 || endIdx === -1) continue
      nodes.splice(startIdx, endIdx - startIdx + 1, seq)
    }
  }
  return sawMarker ? nodes : undefined
}

/**
 * 定位轮末边界：真实 finish 调用的**配对 tool/result** 的 seq（finish 执行中 call 还没配对，不能拿 surface 末尾当 end）。
 * @param {{facts: object, finishCallId: string, surfaceNodes?: number[]}} spec - 输入。
 * @returns {object} 边界定位结果。
 */
export function locateFinishBoundary({ facts, finishCallId, surfaceNodes }) {
  const call = facts.calls.get(finishCallId)
  if (call === undefined) {
    return { ok: false, code: 'WORK_ROUND_BOUNDARY_CALL_MISSING', reason: `会话里找不到 finish 调用的 tool/call（callId=${finishCallId}）。` }
  }
  const result = facts.results.get(finishCallId)
  if (result === undefined) {
    return { ok: false, code: 'WORK_ROUND_BOUNDARY_UNPAIRED', reason: `finish 调用（callId=${finishCallId}）还没有配对的 tool/result：不能在调用内压缩。`, call }
  }
  const nodes = surfaceNodes
  if (nodes === undefined) {
    return { ok: false, code: 'WORK_ROUND_SURFACE_UNKNOWN', reason: '读不到 surface 顺序，不能证明压缩边界。', call, result }
  }
  const endIdx = nodes.indexOf(result.seq)
  if (endIdx === -1) {
    return {
      ok: false,
      code: 'WORK_ROUND_BOUNDARY_ALREADY_SHADOWED',
      reason: `finish 结果（seq=${result.seq}）已不在当前 surface 上（可能已被整体压缩覆盖）。`,
      call, result, finishResultSeq: result.seq,
    }
  }
  return {
    ok: true,
    call, result,
    end: result.seq,
    finishCallSeq: call.seq,
    finishResultSeq: result.seq,
    surfaceIndex: endIdx,
    afterNodes: nodes.slice(endIdx + 1),
    beforeNodes: nodes.slice(0, endIdx + 1),
  }
}

/**
 * 已发生的整体压缩是否已覆盖 finish 边界（完成过的 compaction 摘要 shadowedSeqs 包含它）。
 * @param {object} facts - 事实表。
 * @param {number} finishResultSeq - finish 结果 seq。
 * @returns {object} 覆盖判定。
 */
export function detectOverallCoverage(facts, finishResultSeq) {
  if (!Number.isSafeInteger(finishResultSeq)) return { covered: false, reason: '没有 finish 结果 seq，无法判断整体覆盖。' }
  for (const summary of facts.summaries) {
    if (!summary.shadowedSeqs.includes(finishResultSeq)) continue
    const ended = facts.compactionEnds.get(summary.compactionId)
    if (ended !== undefined && ended.error === undefined) {
      return { covered: true, compactionId: summary.compactionId, summarySeq: summary.seq, endSeq: ended.seq }
    }
  }
  return { covered: false, reason: '没有「成功结束的 compaction」覆盖该 finish 结果。' }
}

/**
 * 校验一次增量压缩是否真的覆盖了轮末边界、且没有压到 finish 之后的消息。
 * @param {object} spec - 输入。
 * @param {object} spec.result - compactIncremental 返回值。
 * @param {number} spec.end - finish 结果 seq。
 * @param {number[]} spec.afterNodes - 压缩前 finish 之后的 surface seqs（这些必须还在）。
 * @param {number[]|undefined} spec.afterSurface - 压缩后的 surface（读不到就只做 shadowedSeqs 核验）。
 * @returns {object} 核验结果。
 */
export function verifyIncrementalCoverage({ result, end, afterNodes, afterSurface }) {
  if (result === null || result === undefined || typeof result !== 'object') {
    return { ok: false, code: 'WORK_ROUND_COMPACTION_NO_RESULT', reason: '增量压缩没有返回结果对象（null 表示没有可压段，由调用方按 retained 处理）。' }
  }
  const shadowed = Array.isArray(result.shadowedSeqs) ? result.shadowedSeqs.map(item => Number(item)) : undefined
  if (shadowed === undefined) {
    return { ok: false, code: 'WORK_ROUND_COMPACTION_SHAPE', reason: '增量压缩结果没有 shadowedSeqs：不能据此 ack（不许凭「有 checkpoint」就宣称覆盖）。' }
  }
  if (!shadowed.includes(end)) {
    return {
      ok: false,
      code: 'WORK_ROUND_COMPACTION_NOT_COVERING',
      reason: `压缩结果的 shadowedSeqs 不包含 finish 结果 seq=${end}：这不能证明本轮已被覆盖，拒绝 ack。`,
      shadowedSeqs: shadowed,
    }
  }
  if (afterSurface !== undefined) {
    const lost = (afterNodes ?? []).filter(seq => !afterSurface.includes(seq))
    if (lost.length > 0) {
      return {
        ok: false,
        code: 'WORK_ROUND_COMPACTION_OVERREACH',
        reason: `压缩压到了 finish 之后的消息（丢失 seqs：${lost.join(',')}）：这会把下一轮内容压进上一轮，拒绝 ack。`,
        lost,
      }
    }
  }
  return {
    ok: true,
    compactionId: typeof result.compactionId === 'string' ? result.compactionId : undefined,
    startSeq: result.startSeq,
    summarySeq: result.summarySeq,
    endSeq: result.endSeq,
    shadowedRange: result.shadowedRange,
    shadowedSeqs: shadowed,
    shadowedTokenCount: result.shadowedTokenCount,
  }
}

/**
 * 默认的文件核验：项目根内相对/绝对路径，返回真实 sha256 与大小。
 * @param {string} projectRoot - 项目根绝对路径。
 * @returns {(relativePath: string) => object} statFile。
 */
export function makeStatFile(projectRoot, fsModule) {
  return function statFile(relativePath) {
    return statFileWithin(projectRoot, relativePath, fsModule)
  }
}

/**
 * 核验一个项目内文件（相对或绝对路径都行，必须落在项目根内）。
 * @param {string} projectRoot - 项目根。
 * @param {string} candidate - 路径。
 * @param {object} fsModule - node:fs 兼容模块（读 stat/readFileSync）。
 * @returns {object} 结果。
 */
export function statFileWithin(projectRoot, candidate, fsModule) {
  const resolved = resolveWithin(projectRoot, candidate)
  if (!resolved.ok) return { exists: false, reason: resolved.reason }
  try {
    const stat = fsModule.statSync(resolved.abs)
    if (!stat.isFile()) return { exists: false, reason: '不是普通文件', abs: resolved.abs, rel: resolved.rel }
    // 证据文件读全文算 sha256：过大就明确拒绝（不让一次 finish 把内存/时间拖垮）。
    const maxBytes = 64 * 1024 * 1024
    if (stat.size > maxBytes) return { exists: false, reason: `文件过大（${stat.size}B > ${maxBytes}B），不作为证据核验`, abs: resolved.abs, rel: resolved.rel }
    const bytes = fsModule.readFileSync(resolved.abs)
    return { exists: true, sha256: sha256Bytes(bytes), size: bytes.length, abs: resolved.abs, rel: resolved.rel }
  } catch (error) {
    const code = error?.code
    return { exists: false, reason: code === 'ENOENT' ? '文件不存在' : reasonOf(error), abs: resolved.abs, rel: resolved.rel }
  }
}

/**
 * 把证据路径解析到项目根内。
 * @param {string} projectRoot - 项目根。
 * @param {string} candidate - 候选路径。
 * @returns {object} 解析结果。
 */
export function resolveWithin(projectRoot, candidate) {
  if (typeof candidate !== 'string' || candidate === '') return { ok: false, reason: '空路径' }
  const abs = path.isAbsolute(candidate) ? path.resolve(candidate) : path.resolve(projectRoot, candidate)
  if (!withinRoot(projectRoot, abs)) return { ok: false, reason: `路径在项目根之外：${candidate}` }
  return { ok: true, abs, rel: path.relative(projectRoot, abs).replaceAll('\\', '/') }
}

/**
 * 核验模型给的整组证据：只有真实 tool/call+配对结果、真实文件 sha256 才能进 met。
 * ⛔ 模型不能写 host_attested；⛔ 布尔/文件存在不算成功；⛔ 不静默丢坏条目（有致命问题就整次拒绝）。
 * @param {object} spec - 输入。
 * @param {object[]} spec.evidence - 规整后的证据条目。
 * @param {object} spec.facts - 会话事实表。
 * @param {number|undefined} spec.beginResultSeq - 本轮 begin 结果 seq（早于它的调用不算本轮证据）。
 * @param {string} spec.projectRoot - 项目根。
 * @param {(p: string) => object} spec.statFile - 文件核验。
 * @returns {object} 核验结果。
 */
export function verifyEvidence({ evidence, facts, beginResultSeq, projectRoot, statFile }) {
  const entries = []
  const issues = []
  const fatal = []
  for (const item of evidence ?? []) {
    const entry = { ...item }
    if (item.kind === 'host_attested') {
      if (item.call_id === undefined) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_CALL', 'host_attested 证据必须给 call_id（真实工具调用 id，Host 会去会话历史里核配对结果）。'))
        continue
      }
      const call = facts.calls.get(item.call_id)
      if (call === undefined) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_CALL_NOT_FOUND', `证据引用的调用 ${item.call_id} 不在本会话历史里。`))
        continue
      }
      const result = facts.results.get(item.call_id)
      if (result === undefined) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_RESULT_MISSING', `证据引用的调用 ${item.call_id} 没有配对的 tool/result：未完成的调用不能当证据。`))
        continue
      }
      if (item.tool !== undefined && item.tool !== call.name) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_TOOL_MISMATCH', `证据声称工具 ${item.tool}，但调用 ${item.call_id} 实际是 ${call.name}。`))
        continue
      }
      if (Number.isSafeInteger(beginResultSeq) && call.seq <= beginResultSeq) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_BEFORE_ROUND', `证据引用的调用 ${item.call_id}（seq=${call.seq}）早于本轮 begin 结果（seq=${beginResultSeq}）：不能拿上一轮的调用证明本轮。`))
        continue
      }
      // ⚠️ 只有 outcome=met 才拒绝错误结果；not_met/inconclusive 需要保留「这次调用确实失败」的证据。
      if (result.isError && item.outcome === 'met') {
        fatal.push(fail('WORK_ROUND_EVIDENCE_TOOL_ERROR', `证据引用的调用 ${item.call_id} 的结果是错误（isError）：失败结果不能当 met 证据。`))
        continue
      }
      if (result.text.trim() === '' && item.outcome === 'met') {
        fatal.push(fail('WORK_ROUND_EVIDENCE_EMPTY_RESULT', `证据引用的调用 ${item.call_id} 结果文本为空：无法核验，不能当 met 证据。`))
        continue
      }
      if (item.code !== undefined && !result.text.includes(item.code)) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_CODE', `证据声称结果含 ${JSON.stringify(item.code)}，但调用 ${item.call_id} 的结果里没有这段文本。`))
        continue
      }
      entry.tool = call.name
      entry.call_id = item.call_id
      entry.source = 'host'
      entry.pairing = {
        attested_by: ATTESTED_BY,
        call_id: item.call_id,
        tool: call.name,
        call_seq: call.seq,
        result_seq: result.seq,
        result_sha256: result.textSha256,
        result_chars: result.text.length,
        is_error: result.isError,
      }
      // host_attested 必须落在仓库内文件上（Python 只从 path 读字节并绑 sha256）。
      if (item.path !== undefined) {
        const checked = statFile(item.path)
        if (!checked.exists) {
          fatal.push(fail('WORK_ROUND_EVIDENCE_FILE', `host_attested 的证据文件核验失败（${item.path}）：${checked.reason}。`))
          continue
        }
        entry.path = checked.rel
        entry.sha256 = checked.sha256
        entry.size = checked.size
      }
      entries.push(entry)
      continue
    }
    if (item.kind === 'tool_result') {
      // Python 侧要求 `<exp>/tool_output/<id>.log` + 同名 .json sidecar（tool_exec 落点）；
      // Host 只核文件存在/sha256，sidecar 的 code 与 output.sha256 由 Python 机械核。
      if (item.path === undefined) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_PATH', 'tool_result 证据必须给 path（tool_exec 的 tool_output/<id>.log，仓库内相对路径）。'))
        continue
      }
      const checked = statFile(item.path)
      if (!checked.exists) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_FILE', `tool_result 证据文件核验失败（${item.path}）：${checked.reason}。`))
        continue
      }
      if (item.sha256 !== undefined && item.sha256.toLowerCase() !== checked.sha256) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_SHA_MISMATCH',
          `tool_result 证据 ${checked.rel} 的 sha256 与模型声称不一致（实际 ${checked.sha256}）。`))
        continue
      }
      entry.path = checked.rel
      entry.sha256 = checked.sha256
      entry.size = checked.size
      entry.source = 'file'
      entries.push(entry)
      continue
    }
    if (item.kind === 'artifact' || item.kind === 'test_result' || (item.kind === 'metric' && item.path !== undefined)) {
      if (item.path === undefined) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_PATH', `${item.kind} 证据必须给 path（项目内产物路径）。`))
        continue
      }
      const checked = statFile(item.path)
      if (!checked.exists) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_FILE', `证据文件核验失败（${item.path}）：${checked.reason}。`))
        continue
      }
      if (item.sha256 !== undefined && item.sha256.toLowerCase() !== checked.sha256) {
        fatal.push(fail('WORK_ROUND_EVIDENCE_SHA_MISMATCH',
          `证据文件 ${checked.rel} 的 sha256 与模型声称不一致（实际 ${checked.sha256}，声称 ${item.sha256}）：拒绝，不替模型改证据。`))
        continue
      }
      entry.path = checked.rel
      entry.sha256 = checked.sha256
      entry.size = checked.size
      entry.source = 'file'
      entries.push(entry)
      continue
    }
    if (item.kind === 'metric') {
      // 只有模型声明的数值：没法机械核验 ⇒ 必须降级成 inconclusive，并如实记录。
      entry.source = 'model'
      entry.outcome = 'inconclusive'
      entry.note = [entry.note, 'Host 无法核验该数值（没有项目内产物路径），已降级为 inconclusive。'].filter(Boolean).join(' ')
      issues.push(`evidence「${item.criterion}」的 metric 没有产物路径，已降级为 inconclusive。`)
      entries.push(entry)
      continue
    }
    fatal.push(fail('WORK_ROUND_EVIDENCE_KIND', `证据类型 ${item.kind} 没有可核验的形态。`))
  }
  if (fatal.length > 0) {
    return { ok: false, code: fatal[0].code, reason: fatal[0].message, issues: [...issues, ...fatal.map(item => item.message)], entries }
  }
  const met = entries.filter(entry => entry.outcome === 'met')
  return {
    ok: true,
    entries,
    issues,
    metCount: met.length,
    hostVerifiedCount: entries.filter(entry => entry.source === 'host').length,
    fileVerifiedCount: entries.filter(entry => entry.source === 'file').length,
    inconclusiveCount: entries.filter(entry => entry.outcome === 'inconclusive').length,
    downgraded: entries.filter(entry => entry.outcome !== evidence.find(raw => raw.criterion === entry.criterion)?.outcome).length,
  }
}

/**
 * finish 是否可接受（Host 侧门：没有可核验的 met 证据就不算 success）。
 * @param {object} spec - 输入。
 * @param {string} spec.verdict - 结论。
 * @param {string} spec.summary - 本轮摘要。
 * @param {object} spec.verification - verifyEvidence 结果。
 * @returns {object} 判定。
 */
export function finishGate({ verdict, summary, verification }) {
  if (typeof summary !== 'string' || summary.trim() === '') {
    return { ok: false, code: 'WORK_ROUND_SUMMARY_REQUIRED', reason: 'finish 必须给非空 summary。' }
  }
  if (verification?.ok !== true) {
    return { ok: false, code: verification?.code ?? 'WORK_ROUND_EVIDENCE_REJECTED', reason: verification?.reason ?? '证据核验未通过。' }
  }
  if (verdict === 'success' && (verification.metCount ?? 0) === 0) {
    return {
      ok: false,
      code: 'WORK_ROUND_EVIDENCE_INSUFFICIENT',
      reason: 'verdict=success 但没有任何被判 met 且**主机可核验**的证据（真实 tool/call+配对结果或真实产物 sha256）。'
        + '⛔ 文件存在、布尔值、模型自述都不算成功；请给出真实调用 id 或产物路径后重试 finish。',
    }
  }
  return { ok: true }
}

/**
 * 规范化 Python 的 status 输出里的 pending_compaction。
 * @param {object} response - status 返回对象。
 * @returns {object[]} 待压缩条目。
 */
export function pendingFromStatus(response) {
  const raw = response?.pending_compaction
  const list = Array.isArray(raw) ? raw : (raw === undefined || raw === null ? [] : [raw])
  const out = []
  for (const item of list) {
    if (item === null || typeof item !== 'object') continue
    out.push({
      requestId: typeof item.request_id === 'string' ? item.request_id : undefined,
      roundId: typeof item.round_id === 'string' ? item.round_id : (typeof item.roundId === 'string' ? item.roundId : undefined),
      scope: typeof item.scope === 'string' ? item.scope : undefined,
      covers: Array.isArray(item.covers) ? item.covers.filter(value => typeof value === 'string') : undefined,
      session: typeof item.session === 'string' ? item.session : undefined,
      workline: typeof item.workline === 'string' ? item.workline : undefined,
      raw: item,
    })
  }
  return out
}

// ── 与 Python 权威 status 对账（清/建 pending 的**唯一**依据） ────────────────────────────

/**
 * Host 侧「Python 已用 HMAC 证词确认过本压缩」账本的键（只按 session+round，不跨会话）。
 * ⚠️ 这个账本只是**加速/离线兜底**：真正的确认证据是 Python status 里的 ack 记录（acked_at + ack_trust=hmac）。
 * @param {string} sessionId - 真实会话 id。
 * @param {string} roundId - 轮 id。
 * @returns {string} 账本键。
 */
export function ackLedgerKey(sessionId, roundId) {
  return `${String(sessionId ?? '')}\n${String(roundId ?? '')}`
}

/**
 * 会话 id 标准化（`session-xxx` 与 `xxx` 等价；Python 账两种都会出现）。
 * @param {unknown} value - 候选会话 id。
 * @returns {string} 去掉 session- 前缀后的 id（非字符串/空 ⇒ 空串）。
 */
export function bareSessionId(value) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  return text.startsWith('session-') ? text.slice('session-'.length) : text
}

/**
 * 用 Python `status` 的权威账判断**某一轮**现在的压缩状态。
 * ⛔ 空 `pending_compaction` 本身**不能**证明已确认（那只是「没看到待压缩」，也可能是 status 读不到账）；
 * ⛔ 形状不可判（缺 session / 缺 request_id / 值不一致 / compaction.pending 非布尔）一律**不清也不建** pending。
 * 只有**逐字段严格匹配**（exp / round_id / session 等价且非空 / request_id 非空且相等）且
 * `compaction.pending===false` + `acked_at` 存在 + `ack_trust='hmac'` + `ack_scope∈{round,overall}` 才算 `python-acked`；
 * `compaction.pending===true` 且同样逐字段匹配才算 `python-pending`。
 * @param {object} response - Python status 信封。
 * @param {{sessionId?: string, exp?: string, roundId: string, requestId?: string, requireRequestId?: boolean}} spec - 要核对的轮。
 *   `requireRequestId=true` 时，pending 与 acked **两个分支**都要求 Python 回显 request_id。
 * @returns {{verdict: 'python-pending'|'python-acked'|'unconfirmed-closed'|'mismatch'|'unknown', reason?: string, ackScope?: string, ackAt?: string, requestId?: string, round?: object}} 判定。
 */
export function reconcileRoundFromStatus(response, { sessionId, exp, roundId, requestId, requireRequestId = false } = {}) {
  if (response === null || typeof response !== 'object') return { verdict: 'unknown', reason: 'status 没有返回对象。' }
  if (response.ok === false) return { verdict: 'unknown', reason: `Python status 报错（ok=false）：${response.error ?? '(无 error 文本)'}` }
  const rounds = Array.isArray(response.rounds) ? response.rounds : undefined
  if (rounds === undefined) {
    return { verdict: 'unknown', reason: 'status 没有 rounds 数组：空 pending_compaction 不能证明「已确认」，也不据此重建 pending。' }
  }
  const round = rounds.find(item => item?.round_id === roundId && (exp === undefined || item?.exp === exp))
  if (round === undefined) {
    return { verdict: 'unknown', reason: `status 里没有轮 ${roundId}${exp === undefined ? '' : `（exp=${exp}）`}：⛔ 不据此清 pending，也不据此重建。` }
  }
  // ① 会话：有预期就必须能对上（缺字段=不可判，等价写法 session-x / x 视为相同）。
  const expectedSession = bareSessionId(sessionId)
  if (expectedSession !== '') {
    const actualSession = bareSessionId(round.session)
    if (actualSession === '') {
      return { verdict: 'unknown', reason: `轮 ${roundId} 在 status 里没有 session 字段：⛔ 身份不可判，不清也不建 pending。` }
    }
    if (actualSession !== expectedSession) {
      return { verdict: 'mismatch', reason: `轮 ${roundId} 属于会话 ${round.session}，不是 ${sessionId}：⛔ 不动本会话的 pending。` }
    }
  }
  // ② 请求 id：有预期就必须能对上；requireRequestId 时 pending / acked 都要回显。
  const expectedRequest = typeof requestId === 'string' && requestId !== '' ? requestId : undefined
  const compaction = round.compaction !== null && typeof round.compaction === 'object' ? round.compaction : {}
  const echoedRequest = typeof compaction.request_id === 'string' && compaction.request_id !== '' ? compaction.request_id : undefined
  if (expectedRequest !== undefined) {
    if (echoedRequest === undefined) {
      return { verdict: 'unknown', reason: `轮 ${roundId} 在 status 里没有回显 request_id（Host 记的是 ${expectedRequest}）：⛔ 不可判，不清也不建 pending。` }
    }
    if (echoedRequest !== expectedRequest) {
      return { verdict: 'mismatch', reason: `轮 ${roundId} 的 request_id（${echoedRequest}）与 Host 记的 ${expectedRequest} 不一致：⛔ 不采信。` }
    }
  } else if (requireRequestId === true) {
    return { verdict: 'unknown', reason: `轮 ${roundId} 的 request_id 不可核（Host 没有预期值）：⛔ 不据此重建 pending。` }
  }
  if (compaction.pending === true) {
    return { verdict: 'python-pending', round, requestId: echoedRequest }
  }
  if (compaction.pending === false) {
    const ackedAt = typeof compaction.acked_at === 'string' && compaction.acked_at !== '' ? compaction.acked_at : undefined
    if (ackedAt === undefined) {
      return { verdict: 'unconfirmed-closed', reason: `轮 ${roundId} 已不在待压缩，但看不到压缩确认记录（acked_at 缺失）：⛔ 不当作已确认，也不清 pending。` }
    }
    if (compaction.ack_trust !== 'hmac') {
      return { verdict: 'unconfirmed-closed', reason: `轮 ${roundId} 的 ack_trust=${JSON.stringify(compaction.ack_trust)}（需要 hmac，unsafe-fixture 不算）：⛔ 不当作已确认。` }
    }
    if (compaction.ack_scope !== 'round' && compaction.ack_scope !== 'overall') {
      return { verdict: 'unconfirmed-closed', reason: `轮 ${roundId} 的 ack_scope=${JSON.stringify(compaction.ack_scope)}（只认 round / overall）：⛔ 不当作已确认。` }
    }
    return { verdict: 'python-acked', round, ackScope: compaction.ack_scope, ackAt: ackedAt, requestId: echoedRequest }
  }
  return { verdict: 'unknown', reason: `轮 ${roundId} 的 compaction 形状不可判（pending=${JSON.stringify(compaction.pending)}）：⛔ 不清也不建 pending。` }
}

/**
 * 这些待压缩条目里，哪些会阻止本会话/本工作线开新轮。
 * @param {object[]} pending - pendingFromStatus 的结果。
 * @param {{sessionId: string, workline?: string}} scope - 本会话范围。
 * @returns {object[]} 阻止项。
 */
export function blockingPending(pending, { sessionId, workline }) {
  return (pending ?? []).filter(item => {
    if (item.session !== undefined && item.session !== sessionId) return false
    if (item.workline !== undefined && workline !== undefined && item.workline !== workline) return false
    return true
  })
}

/** 稳定 JSON：对象键排序、无空白（HMAC 与 Python 侧必须逐字节一致）。 */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(item => canonicalJson(item)).join(',') + ']'
  const keys = Object.keys(value).sort()
  return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}'
}

/** Host **配对证据**专用密钥的环境变量名（与压缩确认密钥**不同域**：不同 secret，不是派生子密钥）。 */
export const EVIDENCE_KEY_ENV = 'WORK_ROUND_EVIDENCE_KEY'
/** Host 压缩确认密钥的环境变量名。 */
export const ATTEST_KEY_ENV = 'WORK_ROUND_ATTEST_KEY'

/**
 * 密钥字节：Python 侧直接用环境变量字符串的 UTF-8 字节当 HMAC key（不派生、不按十六进制解）。
 * @param {string} secret - 密钥原文。
 * @returns {Buffer} key 字节。
 */
export function attestKeyBytes(secret) {
  if (typeof secret !== 'string' || secret.trim() === '') throw fail('WORK_ROUND_ATTEST_KEY', '证词/证据密钥为空。')
  if (secret.trim().length < 16) throw fail('WORK_ROUND_ATTEST_KEY', `密钥太短（<16 字符），Python 侧会拒：${secret.trim().length}。`)
  return Buffer.from(secret.trim(), 'utf8')
}

/**
 * 造一份轮末压缩证词（协议 work-round-compaction/1，与 Python `_verify_attestation` 对齐）。
 * 必带：protocol / attested_by / session / scope / covers / round_id / summary_sha256 / nonce / issued_at；
 * hmac = HMAC-SHA256(utf8(secret), canonical(去 hmac 的 body))。
 * ⛔ nonce 是确定性的：同一 pending 重试/重启后写出的证词逐字节相同，Python 侧按 nonce+bytes 幂等重放。
 * @param {object} spec - 输入。
 * @returns {{document: object, bytes: string, hmac: string}} 证词。
 */
export function buildAttestation({
  roundId, covers, scope, sessionId, summaryPath, summaryText,
  secret, nonce, issuedAt, outcome,
}) {
  if (!ID_RE.test(String(roundId))) throw fail('WORK_ROUND_ATTEST_ROUND', `证词 round_id 形状不对：${String(roundId)}。`)
  if (!ACK_SCOPES.includes(scope)) throw fail('WORK_ROUND_ATTEST_SCOPE', `证词 scope 必须是 ${ACK_SCOPES.join(' / ')}。`)
  if (typeof sessionId !== 'string' || sessionId === '') throw fail('WORK_ROUND_ATTEST_SESSION', '证词必须带真实会话 id（session-<id>）。')
  const coverList = [...new Set((covers ?? [roundId]).map(value => String(value)))]
  if (coverList.length === 0) throw fail('WORK_ROUND_ATTEST_COVERS', '证词 covers 不能为空。')
  if (typeof summaryText !== 'string') throw fail('WORK_ROUND_ATTEST_SUMMARY', '证词必须带本轮 summary 原文。')
  const summarySha256 = sha256Text(summaryText)
  const body = {
    protocol: ATTEST_PROTOCOL,
    attested_by: ATTESTED_BY,
    session: sessionId,
    scope,
    covers: coverList,
    round_id: String(roundId),
    summary_sha256: summarySha256,
    nonce: nonce ?? deterministicNonce({ roundId, scope, outcome: outcome ?? 'compacted', summarySha256 }),
    issued_at: issuedAt,
  }
  if (outcome !== undefined) body.outcome = outcome
  // Python 只在给了 summary_path 时按它复核文件字节 sha256；路径必须是仓库内相对路径。
  if (summaryPath !== undefined) body.summary_path = summaryPath
  const hmac = createHmac('sha256', attestKeyBytes(secret)).update(canonicalJson(body), 'utf8').digest('hex')
  return { document: { ...body, hmac }, bytes: canonicalJson({ ...body, hmac }), hmac }
}

/**
 * 同一轮/同一结果的确定性 nonce（重试幂等；Python 要求 ≥8 字符）。
 * @param {{roundId: string, scope: string, outcome: string, summarySha256: string}} spec - 输入。
 * @returns {string} 32 位十六进制 nonce。
 */
export function deterministicNonce({ roundId, scope, outcome, summarySha256 }) {
  return sha256Text([ATTEST_PROTOCOL, roundId, scope, outcome ?? '', summarySha256].join('\n')).slice(0, 32)
}

/**
 * 校验一份证词（Host 自检/测试用；Python 用同一 canonical JSON 与 utf8 key）。
 * @param {object} document - 含 hmac 的证词。
 * @param {string} secret - 密钥。
 * @returns {boolean} 是否一致。
 */
export function verifyAttestation(document, secret) {
  if (document === null || typeof document !== 'object') return false
  const { hmac, ...rest } = document
  if (typeof hmac !== 'string' || hmac.length !== 64) return false
  return createHmac('sha256', attestKeyBytes(secret)).update(canonicalJson(rest), 'utf8').digest('hex') === hmac
}

/**
 * 本轮 begin 的「冻结身份」可比较载荷（同 exp/workline/目标/判据/plan 的重放视为同一轮）。
 * @param {object} request - 规整后的请求。
 * @returns {string} 比较键。
 */
export function beginPayloadKey(request) {
  return JSON.stringify([
    request.exp, request.workline,
    request.objective ?? null, request.plan ?? null, [...(request.criterions ?? [])],
  ])
}

/**
 * 会话历史里最后一次 begin 是否与本请求同一冻结身份（Python begin 对同 payload 幂等重放）。
 * @param {object} facts - 会话事实表。
 * @param {object} request - 规整后的请求。
 * @returns {boolean} 是否可当作重放。
 */
export function isSameBeginPayload(facts, request) {
  let last
  for (const call of facts.calls.values()) {
    if (call.name !== TOOL) continue
    if (call.argumentsParsed?.action !== 'begin') continue
    if (last === undefined || call.seq > last.seq) last = call
  }
  if (last === undefined) return false
  const args = last.argumentsParsed ?? {}
  const previous = {
    exp: args.exp, workline: args.workline,
    objective: args.objective, plan: args.plan,
    criterions: Array.isArray(args.criterion) ? args.criterion : (args.criterion === undefined ? [] : [args.criterion]),
  }
  return beginPayloadKey(previous) === beginPayloadKey(request)
}

/**
 * 解析 Python stdout：容忍前面有日志行，只认**最后一行** JSON 对象。
 * @param {string} stdout - 子进程 stdout。
 * @returns {object} 解析结果对象。
 */
export function parsePythonEnvelope(stdout) {
  const text = String(stdout ?? '').replace(/^\uFEFF/, '').trim()
  if (text === '') throw fail('WORK_ROUND_PYTHON_EMPTY', 'Python 没有输出（stdout 为空）：不当作成功。')
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
  const candidates = [lines.at(-1), text]
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === '') continue
    if (!candidate.startsWith('{') && !candidate.startsWith('[')) continue
    try {
      const parsed = JSON.parse(candidate)
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch { /* 试下一个候选 */ }
  }
  throw fail('WORK_ROUND_PYTHON_SHAPE', `Python 输出不是可解析的 JSON 对象：${lines.at(-1)?.slice(0, 400) ?? '(空)'}`)
}

/**
 * 判断 Python 返回是否算失败（显式 error/ok:false/status:failed）。
 * @param {object} response - Python 信封。
 * @returns {string|undefined} 失败原因（成功返回 undefined）。
 */
export function pythonFailureOf(response) {
  if (response === null || typeof response !== 'object') return '返回不是对象'
  if (typeof response.error === 'string' && response.error !== '') return response.error
  if (response.ok === false) return typeof response.message === 'string' ? response.message : 'Python 返回 ok=false'
  if (typeof response.status === 'string' && response.status.startsWith('error')) return `Python 状态 ${response.status}`
  return undefined
}

/**
 * begin 必须拿到 round_id（没有就不算开始，避免模型假装已开轮）。
 * @param {object} response - begin 信封。
 * @returns {string} round_id。
 */
export function requireRoundId(response) {
  const roundId = response?.round_id ?? response?.roundId
  if (typeof roundId !== 'string' || !ID_RE.test(roundId)) {
    throw fail('WORK_ROUND_BEGIN_SHAPE', `Python begin 没有返回合法 round_id（收到 ${JSON.stringify(response?.round_id ?? response?.roundId)}）：不当作已开轮。`)
  }
  return roundId
}

/**
 * finish 必须拿到 pending 请求 id（没有就不算进入待压缩，Host 不能自己编一个去 ack）。
 * @param {object} response - finish 信封。
 * @returns {{requestId: string, roundId: string}} 待压缩身份。
 */
export function requireFinishPending(response, roundId) {
  // Python 实际形状：`{ok:true, round_id, state:'finished_awaiting_compaction', compaction:{required:true,pending:true,request_id}}`
  // 也容忍顶层 request_id（旧口径），但⛔ 不允许「没有 request_id 就当已进入待压缩」。
  const requestId = response?.compaction?.request_id ?? response?.request_id ?? response?.requestId
  const echoedRound = response?.round_id ?? response?.roundId
  if (typeof requestId !== 'string' || requestId === '') {
    throw fail('WORK_ROUND_FINISH_SHAPE',
      `Python finish 没有返回 request_id（compaction.request_id / request_id 都缺失）：不当作已进入待压缩，也不会自动 ack。`)
  }
  if (echoedRound !== undefined && String(echoedRound) !== String(roundId)) {
    throw fail('WORK_ROUND_FINISH_ROUND_MISMATCH', `Python finish 返回的 round_id（${String(echoedRound)}）与请求（${roundId}）不一致：不采信。`)
  }
  const pending = response?.compaction?.pending
  if (pending === false) {
    throw fail('WORK_ROUND_FINISH_SHAPE', 'Python finish 说 compaction.pending=false（暂停/未结束？）：不当作已进入待压缩。')
  }
  return { requestId, roundId }
}

/**
 * ack 是否被 Python 接受（必须显式肯定，不接受「无输出当成功」）。
 * @param {object} response - ack 信封。
 * @returns {string|undefined} 不被接受的原因。
 */
export function ackRejectionOf(response) {
  const failure = pythonFailureOf(response)
  if (failure !== undefined) return failure
  // Python 实际形状：`{ok:true, acked:[round…], scope, trust:'hmac', hmac_verified:true}`
  if (response.trust === 'unsafe-fixture' || response.hmac_verified === false) {
    return 'Python 只按 unsafe-fixture 放行（没有验 HMAC）：生产不接受，轮次仍待压缩。'
  }
  if (response.acked === true) return undefined
  if (Array.isArray(response.acked)) {
    return response.acked.length > 0 ? undefined : 'Python ack 的 acked 列表为空：不算确认。'
  }
  if (response.ok === true && Array.isArray(response.covers) && response.covers.length > 0) return undefined
  if (typeof response.status === 'string' && response.status === 'acked') return undefined
  return `Python ack 没有明确确认（需要 acked 列表 / acked:true / status:"acked"）：收到 ${JSON.stringify(response).slice(0, 300)}`
}

/**
 * 把证据数组序列化成写入磁盘的字节（Python 侧机械复核用）。
 * @param {object[]} entries - 核验后的条目。
 * @returns {string} JSON 文本。
 */
export function evidenceBytes(entries) {
  return JSON.stringify(entries, null, 2) + '\n'
}

/**
 * 造 Host 侧 pending 记录（唯一权威仍是 Python 的 request_id）。
 * @param {object} spec - 输入。
 * @returns {object} 记录。
 */
export function makePending(spec) {
  return {
    requestId: spec.requestId,
    roundId: spec.roundId,
    exp: spec.exp,
    workline: spec.workline,
    sessionId: spec.sessionId,
    finishCallId: spec.finishCallId,
    verdict: spec.verdict,
    summary: spec.summary,
    summarySha256: sha256Text(spec.summary),
    evidencePath: spec.evidencePath,
    evidenceSha256: spec.evidenceSha256,
    createdAt: spec.createdAt ?? new Date().toISOString(),
    attempts: 0,
    lastAttemptAt: 0,
    lastFailure: undefined,
    exhausted: false,
    overallAcked: false,
  }
}

/**
 * 压缩尝试是否现在可以做（不 busy loop、不在 busy/刚失败后立刻重试）。
 * @param {object} pending - 待压缩记录。
 * @param {{now: number, maxAttempts: number, retryDelayMs: number}} policy - 策略。
 * @returns {{allowed: boolean, reason?: string}} 判定。
 */
export function compactionAttemptAllowed(pending, policy) {
  if (pending === undefined || pending === null) return { allowed: false, reason: '没有待压缩记录。' }
  if (pending.exhausted === true) return { allowed: false, reason: '自动尝试次数已用尽；等下一次 work_round status/finish 显式重置后再试。' }
  if (pending.attempts >= policy.maxAttempts) return { allowed: false, reason: `自动尝试次数已达上限（${policy.maxAttempts}）。` }
  const wait = policy.lastFailureAt === undefined ? 0 : policy.retryDelayMs
  if (policy.now - (pending.lastAttemptAt ?? 0) < wait) return { allowed: false, reason: '还没到重试间隔。' }
  return { allowed: true }
}

// ── 证据签名（与 Python `_check_host_attested` 的契约逐字对齐） ────────────────────────────

/**
 * 构造 `host_attested` 内部签名载荷（Python 绑定的字段集合）。
 * 绑定：protocol / attested_by / call_id / exp / round_id / session / criterion / path / sha256 / outcome / issued_at。
 * ⚠️ Python 会逐字段与本次 finish 的上下文比对；path 是**仓库内相对路径**，sha256 是那个文件字节的摘要。
 * @param {object} spec - 输入。
 * @returns {object} 载荷（不含 hmac）。
 */
export function hostAttestedPayload({ callId, exp, roundId, sessionId, criterion, path, sha256, outcome, issuedAt }) {
  return {
    protocol: EVIDENCE_PROTOCOL,
    attested_by: ATTESTED_BY,
    call_id: callId,
    exp,
    round_id: roundId,
    session: sessionId,
    criterion,
    path,
    sha256,
    outcome,
    issued_at: issuedAt,
  }
}

/**
 * 给一条 host_attested 证据加签名（嵌套 `host_attested` 对象，不是顶层 host_attestation）。
 * 前提：调用方已把 `entry.path` / `entry.sha256` 设成 Host 自己落的配对证据记录文件与其字节摘要。
 * @param {object} spec - 输入。
 * @returns {object} 带 `host_attested` 的证据条目。
 */
export function signHostAttestedEntry({ entry, exp, roundId, sessionId, secret, issuedAt }) {
  for (const [field, value] of Object.entries({ exp, roundId, sessionId, criterion: entry.criterion, path: entry.path, sha256: entry.sha256 })) {
    if (typeof value !== 'string' || value === '') throw fail('WORK_ROUND_SIGN_FIELD', `证据签名缺 ${field}（Python 要求逐字段绑回本轮）。`)
  }
  if (typeof entry.call_id !== 'string' || entry.call_id === '') throw fail('WORK_ROUND_SIGN_FIELD', 'host_attested 证据签名缺 call_id。')
  const body = hostAttestedPayload({
    callId: entry.call_id, exp, roundId, sessionId,
    criterion: entry.criterion, path: entry.path, sha256: entry.sha256,
    outcome: entry.outcome, issuedAt,
  })
  const hmac = createHmac('sha256', attestKeyBytes(secret)).update(canonicalJson(body), 'utf8').digest('hex')
  return { ...entry, host_attested: { ...body, hmac } }
}

/**
 * 校验一条 host_attested 签名（Host 自检/测试；Python 用同一 canonical JSON 与 utf8 key）。
 * ⚠️ 除了验 HMAC，还把**当前条目字段**重新拼载荷与签名载荷逐字段比对（改字段也会失败）。
 * @param {object} entry - 带 host_attested 的条目。
 * @param {string} secret - 证据密钥。
 * @returns {boolean} 是否一致。
 */
export function verifyHostAttestedEntry(entry, secret) {
  const signed = entry?.host_attested
  if (signed === null || typeof signed !== 'object') return false
  const { hmac, ...body } = signed
  if (typeof hmac !== 'string' || hmac.length !== 64) return false
  const expected = hostAttestedPayload({
    callId: body.call_id, exp: body.exp, roundId: body.round_id, sessionId: body.session,
    criterion: entry.criterion, path: entry.path, sha256: entry.sha256,
    outcome: entry.outcome, issuedAt: body.issued_at,
  })
  if (canonicalJson(expected) !== canonicalJson(body)) return false
  return createHmac('sha256', attestKeyBytes(secret)).update(canonicalJson(body), 'utf8').digest('hex') === hmac
}

// ── 增量压缩返回形状与「非收缩」严格判据 ──────────────────────────────────────────

/**
 * 规整增量压缩的返回：支持已实现的 `{status:'compacted'|'skipped', …}` 形状与旧的裸 CompactionResult。
 * @param {unknown} outcome - 引擎返回值。
 * @returns {{kind:'compacted'|'skipped'|'unknown', result?: object, reason?: string}} 规整结果。
 */
export function normalizeIncrementalOutcome(outcome) {
  if (outcome === null || outcome === undefined) return { kind: 'skipped', reason: 'no-outcome' }
  if (typeof outcome !== 'object') return { kind: 'unknown', reason: `返回不是对象：${JSON.stringify(outcome).slice(0, 200)}` }
  if (outcome.status === 'skipped') {
    return { kind: 'skipped', reason: typeof outcome.reason === 'string' ? outcome.reason : 'unknown-skip' }
  }
  if (outcome.status === 'compacted') {
    if (outcome.result === null || typeof outcome.result !== 'object') return { kind: 'unknown', reason: 'status=compacted 但没有 result 对象' }
    return { kind: 'compacted', result: outcome.result }
  }
  // 旧形状（草案）：直接返回 CompactionResult。
  if (Array.isArray(outcome.shadowedSeqs)) return { kind: 'compacted', result: outcome }
  return { kind: 'unknown', reason: `无法识别的增量压缩返回：${JSON.stringify(outcome).slice(0, 300)}` }
}

/**
 * 增量压缩 skip 的**固定取值**（只用于诊断与判定分支；⛔ 不把 skip 当确认处理）。
 * ⚠️ 这些 skip 一律**不能**直接 retained ack：未覆盖 finish 的 skip 只说明「这次没压」，
 * 证明不了本轮已被处理。唯一例外是引擎自己的 IncrementalCompactionNoShrinkError（见下）。
 */
export const INCREMENTAL_SKIP_REASONS = Object.freeze([
  'empty-surface', 'stale-boundary', 'no-new-material', 'unbalanced-boundary', 'no-outcome',
])

/**
 * 严格识别「增量压缩因非收缩而放弃」的引擎特定错误。
 * ⛔ 不按 message/字符串猜、不把任意带 code 的错误当 retained：必须是引擎自己的 typed 错误，
 * 且错误里携带的 shadowedSeqs 必须真的包含本轮 end（否则可能是别的原因）。
 * @param {unknown} error - 引擎抛出的错误。
 * @param {{end?: number}} [options] - 本轮边界。
 * @returns {{ok: boolean, reason?: string, shadowedSeqs?: number[], range?: object}} 判定。
 */
export function isIncrementalNoShrinkError(error, { end } = {}) {
  if (error === null || typeof error !== 'object') return { ok: false, reason: '不是错误对象' }
  const ctorName = typeof error.constructor?.name === 'string' ? error.constructor.name : ''
  const errName = typeof error.name === 'string' ? error.name : ''
  if (ctorName !== 'IncrementalCompactionNoShrinkError' || errName !== 'IncrementalCompactionNoShrinkError') {
    return { ok: false, reason: `不是 IncrementalCompactionNoShrinkError（构造器=${ctorName || '(未知)'}，name=${errName || '(未知)'}）` }
  }
  const shadowed = Array.isArray(error.shadowedSeqs) ? error.shadowedSeqs.map(item => Number(item)) : undefined
  if (shadowed === undefined || shadowed.length === 0) return { ok: false, reason: '错误没带 shadowedSeqs，无法确认是本轮那段' }
  const range = error.range ?? error.shadowedRange
  if (range === null || typeof range !== 'object' || !Number.isSafeInteger(range?.start) || !Number.isSafeInteger(range?.end)) {
    return { ok: false, reason: '错误没带 range{start,end}' }
  }
  if (Number.isSafeInteger(end) && !shadowed.includes(end)) {
    return { ok: false, reason: `错误携带的 shadowedSeqs 不含本轮 end=${end}，不能据此 retained` }
  }
  return {
    ok: true,
    shadowedSeqs: shadowed,
    range: { start: Number(range.start), end: Number(range.end) },
    shadowedTokenCount: Number.isFinite(error.shadowedTokenCount) ? error.shadowedTokenCount : undefined,
    summaryTokenCount: Number.isFinite(error.summaryTokenCount) ? error.summaryTokenCount : undefined,
  }
}

// ── 工作线绑定（防换标签绕过串行） ──────────────────────────────────────────────

/**
 * 从真实会话历史推导本会话在当前 exp 上已绑定的工作线。
 * ⛔ 来源是持久会话日志里的 begin 调用参数，不是模型本轮口头声明（HMR/重启后仍能恢复）。
 * @param {readonly object[]} events - 会话事件。
 * @param {string} exp - 实验标识。
 * @returns {{workline: string, roundId?: string, seq: number}|undefined} 绑定。
 */
export function deriveWorklineBinding(events, exp) {
  const facts = readFacts(events)
  let found
  for (const call of facts.calls.values()) {
    if (call.name !== TOOL) continue
    if (call.argumentsParsed?.action !== 'begin') continue
    if (call.argumentsParsed?.exp !== exp) continue
    if (typeof call.argumentsParsed?.workline !== 'string') continue
    if (found === undefined || call.seq > found.seq) {
      const result = facts.results.get(call.callId)
      let roundId
      if (result !== undefined) {
        try {
          const parsed = JSON.parse(result.text)
          if (typeof parsed?.round_id === 'string') roundId = parsed.round_id
        } catch { /* 无 round_id 也可只取 workline */ }
      }
      found = { workline: call.argumentsParsed.workline, exp: call.argumentsParsed.exp, ...(roundId === undefined ? {} : { roundId }), seq: call.seq }
    }
  }
  return found
}

/**
 * 防换标签：同一会话里换工作线必须有明确 independent_of + 独立 objective，且不能复用同一 exp。
 * @param {object} spec - 输入。
 * @param {{workline: string, exp: string}|undefined} spec.binding - 已绑定工作线。
 * @param {string} spec.exp - 本次 exp。
 * @param {string} spec.workline - 本次 workline。
 * @param {string} [spec.independentOf] - 声明独立于哪条线。
 * @param {string} [spec.objective] - 独立目标（必填条件之一）。
 * @returns {{ok: boolean, independent?: boolean, code?: string, reason?: string}} 判定。
 */
export function checkWorklineSwitch({ binding, exp, workline, independentOf, objective }) {
  if (binding === undefined) return { ok: true }
  if (binding.workline === workline) return { ok: true }
  if (binding.exp === exp) {
    return {
      ok: false,
      code: 'WORK_ROUND_WORKLINE_SWITCH',
      reason: `本会话在 exp=${exp} 上已绑定工作线 ${binding.workline}，不允许在同一 exp 换成 ${workline}（换标签会绕过串行与成果目录归属）。`
        + '要开独立工作线：请用**不同的 exp**，并声明 independent_of 与独立 objective；或者新开一个会话。',
    }
  }
  if (independentOf === undefined) {
    return {
      ok: false,
      code: 'WORK_ROUND_INDEPENDENT_REQUIRED',
      reason: `从工作线 ${binding.workline} 换到 ${workline} 必须声明 independent_of=${binding.workline}（明确这是独立工作线而不是改名绕过）。`,
    }
  }
  if (independentOf !== binding.workline) {
    return {
      ok: false,
      code: 'WORK_ROUND_INDEPENDENT_MISMATCH',
      reason: `independent_of（${independentOf}）必须等于本会话当前绑定的工作线 ${binding.workline}。`,
    }
  }
  if (objective === undefined || objective.trim() === '') {
    return {
      ok: false,
      code: 'WORK_ROUND_INDEPENDENT_OBJECTIVE',
      reason: '独立工作线必须给独立的 objective（写清它为什么与当前工作线无关，不能占用同一轮的成果目录）。',
    }
  }
  return { ok: true, independent: true }
}
