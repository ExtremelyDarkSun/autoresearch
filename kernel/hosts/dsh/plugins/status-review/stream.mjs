// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:15 +08:00)
// LAST-EDIT: DSH agent（2026-11-29 14:18 +08:00）。整条替换文案 REPLACEMENT 不再催「必须重交」：说明用已审快照、没有实质变化不必重新提交；拦截判定与 link-level 重写未改。
// PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-26 15:38 +08:00)
// PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 17:15 +08:00)
// PURPOSE: assistant 文本流显示前拦截未审 STATUS.md 路径/链接：整响应缓冲到正常 finish，只把被拦的那条链接就地换成提示语，正文其余部分照常显示；跨文本块拼出的路径才退回整条替换。allowReportPath 精确放行 core 签发快照。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-11-29：整条替换文案改成「用已审快照 / 无实质变化不必重交」，避免把拦链接读成「没交成功，必须重交」；拦截与重写逻辑未改。此前：2026-11-26：未审链接改成「只删那条链接」（link-level），新增 LINK_REMOVED 与 rewriteText；仅当路径被拆到多个 text 块、单块内无法定位时才整条替换。此前：只含流过滤器；项目筛选与工具发布闸门由 index.mjs 负责，本文件不 import 任何包。
//
// BOUNDARY（宁保守，先写清会拦什么、不拦什么）：
//   拦：任何解析后 basename 为 STATUS.md 的“路径/链接”，来源包括 Markdown 行内链接与图片、
//       reference-style 定义行、html href/src、file: URL、反引号代码段、以及带路径分隔符/盘符/
//       百分号编码的裸 token；大小写不敏感；百分号编码先解码再判定。
//   拦（保守外溢）：外部 URL（如 https://…/STATUS.md）同样按“指向 STATUS.md 的链接”拦下，
//       因为本模块不解释远端文件；Windows 绝对路径允许含空格（<LOCAL_ROOT> 由盘符跨空格补全）。
//   不拦：正文里只是提到 STATUS.md 这个名字（无分隔符、无盘符、无 file:、非链接/代码/编码），
//       例如“STATUS.md 的格式由 scribe 维护”。这是为了不误伤讨论；要更严请改 index 的策略。
//   不拦：reasoning 块（本模块只重写 text 块，与 turn 文本显示面一致）；tool-call 参数一律不动。
//   宁保守：text 块按消息内顺序无分隔拼接后整体扫描，因此“跨 text 块拼出路径”、“链接语法被拆到两个块”也会被拦；
//       这类只在拼接后才成立的目标，退回整条替换（无法在单块内定位）。
//   替换粒度（2026-11-26）：单块内可定位的未审链接只把那条链接换成 {@link LINK_REMOVED}，
//       正文其余内容原样显示。理由：整条替换会把结论一并吞掉，用户只看到提示语，模型还误判“没交成功”而反复重提。
//       安全不变量不变——未审路径仍然不显示。
//   放行：只有 allowReportPath(同一路径的等价写法) === true 才放行；不读文本里的 reviewed/hash。
//       allowReportPath 会对同一目标按多种等价写法多次调用（原文/解码/正斜线/反斜线/去 file:），
//       因此回调必须是同步、纯函数、exact 查（index.mjs 的 normalPath+Set 即满足）。
//
// 其它契约：
//   - 导出 findStatusTargets(text, allowReportPath) -> { blocked:[{target,allowCheckThrew}], allowed:string[] }：
//     index 的 tools.guard 把 present 参数里的每个 path 包成 Markdown 后逐个调用它，用 blocked.length 判“混合链接”绕过。
//   - 整次响应缓冲到 finish 再决定，直播期间不吐半个 token（性能代价见 README；默认上限 2MiB）。
//   - 缓冲上限默认 2MiB（maxBytes 可配）；超限/上游异常/缺 finish 一律不吐原文，直接抛错（调用方按失败处理）。
//   - finish.reason.kind 为 'aborted'/'error' 时按“中断/异常”处理：丢掉全部 text，只保留 finish/usage/tool-call。
//   - 发生任何文本重写时删除 finish.replayState（optional 字段，见 dsh-llm FinishReason/ReplayEnvelope 契约），
//     避免 opaque 旧块被回放；未重写时原样保留。
//   - 重写后保证：每个 text 块“text-delta 拼接结果”等于其 block-end.block.text，落盘消息与落盘 stream 一致。
//   - 2026-11-26：单块内命中未审目标时只替换那条链接（LINK_REMOVED），正文照常显示；
//     仅当目标只在跨块拼接后才成立时，才用 REPLACEMENT 整条替换（保守兜底）。
//   - 2026-11-29：REPLACEMENT 文案不再催「必须重交」——已有快照优先用，没有实质变化不必提交。

export const REPLACEMENT = '〔未审链接已移除〕这条链接指向还没通过审阅的正文。若有已审快照，请直接用快照链接；本轮没有实质变化就不必为此重新提交。'
/** 单条未审链接的替换文字（保留正文，只销掉那条链接）。 */
export const LINK_REMOVED = '〔未审链接已移除〕'
export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024

/** 过滤器自身的失败（区别于上游异常）。 */
export class StatusReviewError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'StatusReviewError'
    this.code = code
  }
}

/** 保守的 UTF-8 百分号解码：整串解不开时只解 ASCII 段，保留其余原样。 */
function safeDecode(value) {
  if (typeof value !== 'string' || value.indexOf('%') < 0) return value
  try {
    return decodeURIComponent(value)
  } catch {
    return value.replace(/%([0-9a-fA-F]{2})/g, (all, hex) => {
      const code = Number.parseInt(hex, 16)
      return code < 0x80 ? String.fromCharCode(code) : all
    })
  }
}

/** 去掉包裹字符与句末标点，不碰字母数字。 */
function cleanTarget(raw) {
  if (typeof raw !== 'string') return ''
  let value = raw.trim()
  value = value.replace(/^[<("'`]+/, '')
  value = value.replace(/[)\]}>"'`，。；：、,;:!?]+$/, '')
  if (value.length > 1 && value.endsWith('.')) value = value.slice(0, -1)
  return value
}

/** 判定一个候选是否指向名为 STATUS.md 的文件（路径/链接语境）。 */
function isStatusTarget(raw) {
  const cleaned = cleanTarget(raw)
  if (!cleaned) return false
  for (const form of [cleaned, safeDecode(cleaned)]) {
    let value = form
    value = value.replace(/^file:(\/\/)?/i, '')
    value = value.split('#')[0].split('?')[0]
    value = value.replace(/\\/g, '/').replace(/\/+$/, '')
    const base = value.split('/').pop() ?? ''
    if (base.toLowerCase() === 'status.md') return true
  }
  return false
}

/** 同一条允许路径的所有等价写法；对 allowReportPath 逐个 exact 查询。 */
function pathForms(raw) {
  const forms = new Set()
  const addFamily = (input) => {
    if (typeof input !== 'string') return
    const trimmed = input.trim()
    if (!trimmed) return
    const noFile = trimmed.replace(/^file:(\/\/)?/i, '')
    for (const value of [trimmed, noFile, noFile.split('#')[0].split('?')[0]]) {
      if (!value) continue
      forms.add(value)
      const slashed = value.replace(/\\/g, '/')
      forms.add(slashed)
      forms.add(slashed.replace(/\//g, '\\'))
      if (/^\/[A-Za-z]:[\\/]/.test(slashed)) {
        forms.add(slashed.slice(1))
        forms.add(slashed.slice(1).replace(/\//g, '\\'))
      }
    }
  }
  addFamily(cleanTarget(raw))
  addFamily(safeDecode(cleanTarget(raw)))
  return [...forms]
}

const RE_INLINE_LINK = /!?\[[^\]\n]*\]\(\s*(?:<([^>\n]*)>|([^\s()<>]+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g
const RE_REFERENCE_DEF = /^[ \t]{0,3}\[[^\]\n]+\][ \t]*:[ \t]*(?:<([^>\n]*)>|(\S+))/gm
const RE_HTML_ATTR = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi
const RE_FILE_URL = /\bfile:(?:\/\/)?[^\s"'`<>()[\]{}|]+/gi
const RE_CODE_SPAN = /`([^`\n]{1,4096})`/g
const RE_PERCENT_TOKEN = /%[0-9A-Fa-f]{2}[^\s"'`<>()[\]{}|,;!?、，。；：*]*/g
const RE_STATUS_MENTION = /status\.md/gi
const RE_FILENAME_CONTINUATION = /[A-Za-z0-9_.\-%~]/
const RE_LEFT_BOUNDARY = /[\s"'`<>()[\]{}|,;!?、，。；：*~]/
const RE_DRIVE_TAIL = /[A-Za-z]:[\\/][^\r\n"'`<>|]*$/

/** 只展开“路径样”的裸 token：带分隔符/盘符/file:，或本身经过百分号编码。返回位置区间，供就地替换。 */
function collectBareSpans(text) {
  const spans = []
  for (const match of text.matchAll(RE_STATUS_MENTION)) {
    const end = match.index + match[0].length
    const after = text[end]
    if (after !== undefined && RE_FILENAME_CONTINUATION.test(after)) continue
    let start = match.index
    for (;;) {
      if (start === 0) break
      const previous = text[start - 1]
      if (RE_LEFT_BOUNDARY.test(previous) === false) {
        start -= 1
        continue
      }
      // Windows 绝对路径允许含空格（<LOCAL_ROOT>
      if (previous === ' ') {
        const lineStart = text.lastIndexOf('\n', start - 2) + 1
        const drive = text.slice(lineStart, start - 1).match(RE_DRIVE_TAIL)
        if (drive !== null) start = lineStart + drive.index
      }
      break
    }
    const token = text.slice(start, end)
    const decoded = safeDecode(token)
    const pathish = decoded !== token
      || /[\\/]/.test(decoded)
      || /^[A-Za-z]:/.test(decoded)
      || /^file:/i.test(decoded)
    if (pathish) spans.push({ start, end, token })
  }
  return spans
}

/** 只展开“路径样”的裸 token：带分隔符/盘符/file:，或本身经过百分号编码。 */
function collectBareTargets(text, sink) {
  for (const span of collectBareSpans(text)) sink(span.token)
}

/** 收集一段文本里所有“可能是 STATUS.md 目标”的候选串。 */
function collectCandidates(text) {
  const found = []
  const taken = new Set()
  const add = (value) => {
    if (typeof value !== 'string') return
    const cleaned = cleanTarget(value)
    if (!cleaned || taken.has(cleaned)) return
    taken.add(cleaned)
    found.push(cleaned)
  }
  for (const match of text.matchAll(RE_INLINE_LINK)) add(match[1] ?? match[2])
  for (const match of text.matchAll(RE_REFERENCE_DEF)) add(match[1] ?? match[2])
  for (const match of text.matchAll(RE_HTML_ATTR)) add(match[1] ?? match[2] ?? match[3])
  for (const match of text.matchAll(RE_FILE_URL)) add(match[0])
  for (const match of text.matchAll(RE_CODE_SPAN)) add(match[1])
  // 裸的百分号编码文件名（如 %53TATUS.md）：解出来是 STATUS.md 才算目标。
  // 只从边界处起算，避免把“<LOCAL_ROOT> allow。
  for (const match of text.matchAll(RE_PERCENT_TOKEN)) {
    if (match.index > 0 && RE_LEFT_BOUNDARY.test(text[match.index - 1]) === false) continue
    const decoded = safeDecode(match[0])
    if (decoded === match[0]) continue
    const base = decoded.replace(/\\/g, '/').split('#')[0].split('?')[0].replace(/\/+$/, '').split('/').pop() ?? ''
    if (base.toLowerCase() === 'status.md') add(match[0])
  }
  collectBareTargets(text, add)
  return found
}

/** 在整条消息文本上找未审目标；同一个原始串只报一次。供 index 的 present guard 复用。 */
export function findStatusTargets(text, allowReportPath) {
  const blocked = []
  const allowed = []
  for (const candidate of collectCandidates(text)) {
    if (!isStatusTarget(candidate)) continue
    let ok = false
    let threw = false
    for (const form of pathForms(candidate)) {
      try {
        if (allowReportPath(form) === true) {
          ok = true
          break
        }
      } catch {
        threw = true
        break
      }
    }
    if (ok) allowed.push(candidate)
    else blocked.push({ target: candidate, allowCheckThrew: threw })
  }
  return { blocked, allowed }
}

/** 一个候选是否已被放行（等价写法逐个 exact 查；回调抛错按未放行处理）。 */
function isAllowedTarget(candidate, allowReportPath) {
  for (const form of pathForms(candidate)) {
    try {
      if (allowReportPath(form) === true) return true
    } catch {
      return false
    }
  }
  return false
}

/**
 * 把一段文本里的未审 STATUS.md 链接就地换成 {@link LINK_REMOVED}，其余内容原样保留。
 *
 * 替换顺序：行内链接/图片 → 引用式定义行 → html 属性（置为 `#`）→ file: URL → 行内代码 → 裸路径 token。
 * 后一趟看到的是前一趟改过的文本，所以已替换的链接不会被重复处理。
 *
 * @param {string} text - 单个 text 块的正文。
 * @param {(path: string) => boolean} allowReportPath - 放行判定。
 * @returns {{text: string, removed: string[]}} 重写后的正文与被移除的目标串。
 */
export function rewriteText(text, allowReportPath) {
  const removed = []
  const blockedTarget = (target) => {
    if (typeof target !== 'string') return false
    const cleaned = cleanTarget(target)
    if (!cleaned || !isStatusTarget(cleaned)) return false
    if (isAllowedTarget(cleaned, allowReportPath)) return false
    removed.push(cleaned)
    return true
  }
  let out = text
  out = out.replace(RE_INLINE_LINK, (match, angled, plain) => (blockedTarget(angled ?? plain) ? LINK_REMOVED : match))
  out = out.replace(RE_REFERENCE_DEF, (match, angled, plain) => (blockedTarget(angled ?? plain) ? '' : match))
  out = out.replace(RE_HTML_ATTR, (match, double, single, bare) => {
    if (!blockedTarget(double ?? single ?? bare)) return match
    const name = match.slice(0, match.indexOf('=')).trim()
    return `${name}="#"`
  })
  out = out.replace(RE_FILE_URL, (match) => (blockedTarget(match) ? LINK_REMOVED : match))
  out = out.replace(RE_CODE_SPAN, (match, inner) => (blockedTarget(inner) ? LINK_REMOVED : match))
  for (const span of collectBareSpans(out).reverse()) {
    if (!blockedTarget(span.token)) continue
    out = out.slice(0, span.start) + LINK_REMOVED + out.slice(span.end)
  }
  return { text: out, removed }
}

/** 复刻 BlockAssembler 的类型判定：有 block-end 用整块，否则用累加的 delta。 */
function analyzeBlocks(chunks) {
  const blocks = new Map()
  const order = []
  const ensure = (index, type) => {
    let block = blocks.get(index)
    if (block === undefined) {
      block = { index, type, delta: '', blockText: undefined, closed: false }
      blocks.set(index, block)
      order.push(index)
    }
    if (type && block.closed === false && type !== 'tool-call') block.type = type
    return block
  }
  for (const chunk of chunks) {
    switch (chunk?.type) {
      case 'block-start':
        ensure(chunk.index, chunk.blockType)
        break
      case 'text-delta': {
        const block = ensure(chunk.index, 'text')
        block.type = 'text'
        if (!block.closed) block.delta += chunk.text ?? ''
        break
      }
      case 'reasoning-delta': {
        const block = ensure(chunk.index, 'reasoning')
        if (!block.closed && block.type !== 'text') block.type = 'reasoning'
        if (!block.closed) block.delta += chunk.text ?? ''
        break
      }
      case 'tool-call-delta': {
        const block = ensure(chunk.index, 'tool-call')
        if (!block.closed && block.type !== 'text') block.type = 'tool-call'
        break
      }
      case 'block-end': {
        const block = ensure(chunk.index, chunk.block?.type)
        if (chunk.block?.type) block.type = chunk.block.type
        if (!block.closed) {
          block.closed = true
          block.blockText = chunk.block?.text
        }
        break
      }
      default:
        break
    }
  }
  return { blocks, order }
}

function textBytes(value) {
  return typeof value === 'string' ? Buffer.byteLength(value, 'utf8') : 0
}

function measureChunk(chunk) {
  let size = 96
  size += textBytes(chunk?.text)
  size += textBytes(chunk?.argumentsDelta)
  size += textBytes(chunk?.block?.text)
  size += textBytes(chunk?.block?.arguments)
  return size
}

function finishKindOf(chunk) {
  const reason = chunk?.reason
  return reason !== null && typeof reason === 'object' ? reason.kind : undefined
}

async function closeIterator(iterator) {
  const close = iterator?.return
  if (typeof close !== 'function') return
  try {
    await close.call(iterator)
  } catch {
    // 关闭失败不掩盖原始失败。
  }
}

function notify(options, info) {
  if (typeof options.onBlocked !== 'function') return
  try {
    options.onBlocked(info)
  } catch {
    // 审计回调失败不能改变数据面。
  }
}

/**
 * 在 assistant 文本进入显示/落盘之前整响应缓冲并过滤。
 *
 * @param {AsyncIterable<object>} stream - 上游 `next()` 返回的 StreamChunk 流。
 * @param {object} options
 * @param {(path: string) => boolean} options.allowReportPath - 同步 exact 查 core 签发的快照路径。
 * @param {(info: object) => void} [options.onBlocked] - 过滤/失败时的审计回调。
 * @param {number} [options.maxBytes] - 缓冲上限，默认 {@link DEFAULT_MAX_BYTES}。
 * @returns {AsyncGenerator<object>} 过滤后的 chunk 流；上游异常/超限/缺 finish 时抛错且不吐原文。
 */
export async function* guardStream(stream, options = {}) {
  const { allowReportPath, onBlocked } = options
  if (typeof allowReportPath !== 'function') {
    throw new TypeError('guardStream: options.allowReportPath 必须是函数')
  }
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0
    ? options.maxBytes
    : DEFAULT_MAX_BYTES

  const iterator = stream?.[Symbol.asyncIterator]?.()
  if (iterator === undefined || iterator === null) {
    throw new TypeError('guardStream: stream 必须是 AsyncIterable')
  }

  const chunks = []
  let bytes = 0
  let finishChunk = undefined
  let exhausted = false
  try {
    for (;;) {
      const step = await iterator.next()
      if (step.done === true) {
        exhausted = true
        break
      }
      const chunk = step.value
      bytes += measureChunk(chunk)
      if (bytes > maxBytes) {
        notify(options, { reason: 'over-cap', bytes, maxBytes, chunks: chunks.length })
        throw new StatusReviewError('OVER_CAP', `助手响应超过 ${maxBytes} 字节缓冲上限，未发布任何内容。`)
      }
      chunks.push(chunk)
      if (chunk?.type === 'finish') finishChunk = chunk
    }
  } finally {
    if (!exhausted) await closeIterator(iterator)
  }

  if (finishChunk === undefined) {
    notify(options, { reason: 'no-finish', bytes, chunks: chunks.length })
    throw new StatusReviewError('NO_FINISH', '助手响应没有正常结束（缺少 finish），未发布任何内容。')
  }

  const kind = finishKindOf(finishChunk)
  const abnormal = kind === 'aborted' || kind === 'error'
  const { blocks, order } = analyzeBlocks(chunks)
  const textIndexes = order.filter((index) => blocks.get(index)?.type === 'text')
  const fullText = textIndexes
    .map((index) => {
      const block = blocks.get(index)
      return block.closed && typeof block.blockText === 'string' ? block.blockText : block.delta
    })
    .join('')

  const { blocked, allowed } = findStatusTargets(fullText, allowReportPath)
  const filterText = blocked.length > 0 || abnormal
  const blockTextOf = (index) => {
    const block = blocks.get(index)
    return block.closed && typeof block.blockText === 'string' ? block.blockText : block.delta
  }

  // 逐块就地重写；只有“目标仅在跨块拼接后才成立”时才退回整条替换。
  const rewritten = new Map()
  let removed = []
  let wholeMessage = false
  if (filterText && !abnormal) {
    for (const index of textIndexes) {
      const result = rewriteText(blockTextOf(index), allowReportPath)
      rewritten.set(index, result.text)
      removed = removed.concat(result.removed)
    }
    const rest = textIndexes.map((index) => rewritten.get(index)).join('')
    wholeMessage = findStatusTargets(rest, allowReportPath).blocked.length > 0
  }

  if (filterText) {
    notify(options, {
      reason: abnormal ? kind : 'status-unreviewed',
      mode: abnormal ? 'abnormal' : wholeMessage ? 'message' : 'link',
      targets: blocked.map((entry) => entry.target),
      blocked: blocked.map((entry) => entry.target),
      removed,
      allowed,
      bytes,
      chunks: chunks.length,
      finishKind: kind,
    })
  }

  /** 每个 text 块最终要显示的正文。 */
  const finalTextOf = (index) => {
    if (abnormal) return ''
    if (!filterText) return blockTextOf(index)
    if (wholeMessage) return index === textIndexes[0] ? REPLACEMENT : ''
    return rewritten.get(index) ?? ''
  }
  const emitted = new Set()

  for (const chunk of chunks) {
    const type = chunk?.type
    if (type === 'text-delta') {
      let text = chunk.text
      if (filterText) {
        // 直播期间整条缓冲过了：每个块只在第一条 delta 上一次性吐出最终正文。
        text = emitted.has(chunk.index) ? '' : finalTextOf(chunk.index)
        emitted.add(chunk.index)
      }
      yield { ...chunk, text }
      continue
    }
    if (type === 'block-end') {
      const isTextBlock = chunk.block?.type === 'text'
      if (filterText && isTextBlock) {
        if (!emitted.has(chunk.index)) {
          emitted.add(chunk.index)
          const text = finalTextOf(chunk.index)
          if (text !== '') yield { type: 'text-delta', index: chunk.index, text }
        }
        yield { ...chunk, block: { ...chunk.block, text: finalTextOf(chunk.index) } }
        continue
      }
      yield chunk
      continue
    }
    if (type === 'finish') {
      if (filterText && Object.hasOwn(chunk, 'replayState')) {
        const { replayState: _dropped, ...rest } = chunk
        yield rest
        continue
      }
      yield chunk
      continue
    }
    yield chunk
  }

  // 兜底：某块既没有 delta 也没有 block-end（例如只有 block-start）时，补一条 delta 承载正文。
  if (filterText) {
    for (const index of textIndexes) {
      if (emitted.has(index)) continue
      const text = finalTextOf(index)
      if (text === '') continue
      emitted.add(index)
      yield { type: 'text-delta', index, text }
    }
  }
}
