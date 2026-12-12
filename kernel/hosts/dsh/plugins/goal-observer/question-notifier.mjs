// GENERATED-BY: DSH agent 子会话（工程委托，2026-12-10 02:05 +08:00）
// LAST-EDIT: 2026-12-12 r496：完整回执中的显式截断保留到失败结果，非零退出不丢标记。
// PREVIOUS-LAST-EDIT: 2026-12-12（r452）：按原始 Buffer 字节计数并限额收集，close 后严格 UTF-8 解码；
//   多字节跨块不损坏 message_id，无效 UTF-8 不替换字符后认成功。
// PREVIOUS-LAST-EDIT: 2026-12-12（r345 H13）：sendQuestionNotice 新增可选 onReceipt：首个 Promise 结果不变；
//   已 settle 后的 close/error 以显式回调回报迟到回执（seq/receivedAt 由本地闭包产生，不信发送进程自报），
//   0 spawn 不回调、不重发、不 kill、不二次 resolve。
// PREVIOUS-LAST-EDIT: 2026-12-10 02:05 +08:00（接口修正：factory 直接返回 async sendQuestionNotice；exe 与固定前缀在创建时快照）
// PURPOSE: 把一条完整问题原文交给受控配置的发送器命令（完整 text 作为最后一个 argv），
//   只在进程真正 close 后按「exit 0 + 外层 mode/sent/returncode + 内层 ok/data.message_id」严格判定送达；
//   不截断、不重试、不 kill、不做网络 API。供 goal-observer 提问转交的发送层单独复用。
// ORIGIN: none（新文件，工程委托）
// REFERENCE: C:/Program Files/agent/kaggle_competition/install/dsh-goal-observer/releases/a30011fd5abe7278c7de81316ec7688a7ee07dc53da35bdbb0fb3420203c043b/continuable-observer.mjs
//   :140–254（真实回执解析与 close 结算）、:1905–1974（完整原文不截断/发送前重核/必须 message_id）。
//   仅复用口径；⛔ 未复制 PYTHON_BIN / CHAT_ID / 私有固定路径 / env 授权开关，也不猜 profile/cwd/凭据。
// CUMULATIVE-DELTA: r496：严格外层布尔截断标记仅在明确true时附带payloadTruncated:true；exit0与非零都不认成功，畸形布尔字段拒绝；严格UTF8、64KiB与close结算不变。首版。冻结接口：
//   createQuestionNotifier({command,cwd,timeoutMs=10000,maxTextChars=24000,spawn}) -> async sendQuestionNotice({text,signal,onReceipt})
//   -> {ok,messageId,exitCode,reason,code?}（首个结果形状不变；onReceipt 只收 settle 后的迟到回执）。
//   配置非法在创建时抛结构化错（QUESTION_NOTIFIER_CONFIG，spawn 前）；
//   文本/取消/超时/回执问题返回结构化结果。exe 与固定前缀在创建时快照，创建后改原数组不影响发送。
//   ⚠️ 本模块只是离线传输适配器：真实发送器命令与真实送达仍需受控配置与外部验证，本文件不证明真人已读。
import { spawn as nodeSpawn } from 'node:child_process'
import { isAbsolute } from 'node:path'

const OUTPUT_CAP_BYTES = 64 * 1024

function configError(reason) {
  return Object.assign(new Error(`提问通知配置无效：${reason}`), { code: 'QUESTION_NOTIFIER_CONFIG', reason })
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

// 只认旧发送器的真实两段结构（continuable-observer.mjs parseFeishuReceipt 同口径）：
//   外层 {mode:'commit', sent:true, returncode:0, stdout:'<内层 JSON 字符串>'}
//   内层 {ok:true, data:{message_id:'om_...'}}
// ⛔ 不接受人话/「发送成功」/截断 JSON/argv 里的伪 message_id；exit 0 但缺 message_id 不算送达。
function parseReceipt(stdoutRaw) {
  const raw = String(stdoutRaw ?? '').trim()
  if (!raw) return { ok: false, messageId: '', reason: 'stdout 为空' }
  let outer
  try {
    outer = JSON.parse(raw)
  } catch {
    return { ok: false, messageId: '', reason: 'stdout 不是完整的 JSON（可能被截断或混入人话）' }
  }
  if (!isPlainObject(outer)) return { ok: false, messageId: '', reason: '外层 JSON 不是对象' }
  if (outer.payloadTruncated === true) return { ok: false, messageId: '', payloadTruncated: true, reason: '发送器报告实际内容被截断；未发出的条件不算获批，交主 agent 修复通道。' }
  if (Object.prototype.hasOwnProperty.call(outer, 'payloadTruncated') && outer.payloadTruncated !== false) return { ok: false, messageId: '', reason: '外层 payloadTruncated 必须是布尔值' }
  const returncode = Number.isSafeInteger(outer.returncode) ? outer.returncode : null
  if (outer.mode !== 'commit' || outer.sent !== true) return { ok: false, messageId: '', reason: "外层不是 mode='commit'/sent=true" }
  if (returncode !== 0) return { ok: false, messageId: '', reason: `外层 returncode=${returncode ?? 'n/a'} 不是 0` }
  if (typeof outer.stdout !== 'string' || !outer.stdout.trim()) return { ok: false, messageId: '', reason: '外层 stdout 为空' }
  let inner
  try {
    inner = JSON.parse(outer.stdout)
  } catch {
    return { ok: false, messageId: '', reason: '内层 stdout JSON 解析失败' }
  }
  if (!isPlainObject(inner)) return { ok: false, messageId: '', reason: '内层 stdout 不是对象' }
  if (inner.ok !== true) return { ok: false, messageId: '', reason: '内层 ok 不是 true' }
  const data = inner.data
  const messageId = isPlainObject(data) && typeof data.message_id === 'string' ? data.message_id.trim() : ''
  if (!messageId) return { ok: false, messageId: '', reason: '内层 data.message_id 缺失' }
  return { ok: true, messageId, reason: '' }
}

export function createQuestionNotifier({ command, cwd, timeoutMs = 10000, maxTextChars = 24000, spawn: spawnFn = nodeSpawn } = {}) {
  if (!Array.isArray(command) || command.length === 0) throw configError('command 必须是含可执行文件与固定参数的字符串数组')
  for (const part of command) {
    if (typeof part !== 'string' || !part) throw configError('command 的每一项都必须是非空字符串')
    if (part.includes('\0')) throw configError('command 不能含 NUL')
  }
  if (!isAbsolute(command[0])) throw configError('command[0] 必须是绝对路径（显式 exe，不猜 PATH）')
  if (cwd !== undefined && cwd !== null) {
    if (typeof cwd !== 'string' || !cwd) throw configError('cwd 必须是非空字符串')
    if (!isAbsolute(cwd)) throw configError('cwd 必须是绝对路径')
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw configError('timeoutMs 必须是正安全整数')
  if (!Number.isSafeInteger(maxTextChars) || maxTextChars <= 0) throw configError('maxTextChars 必须是正安全整数')
  if (typeof spawnFn !== 'function') throw configError('spawn 必须是函数')

  // 创建时快照 exe 与固定前缀：创建后改调用方原数组不能绕过初始绝对 exe 校验。
  const exe = command[0]
  const fixed = command.slice(1)

  async function sendQuestionNotice({ text, signal, onReceipt } = {}) {
    if (typeof text !== 'string') {
      return { ok: false, messageId: '', exitCode: null, reason: 'text 必须是字符串', code: 'QUESTION_TEXT_INVALID' }
    }
    // ⛔ 不截断：超长直接失败且 0 spawn（完整原文是硬要求）。
    if (text.length > maxTextChars) {
      return {
        ok: false,
        messageId: '',
        exitCode: null,
        reason: `问题文本 ${text.length} 字超过 maxTextChars=${maxTextChars}（不截断、0 spawn）`,
        code: 'QUESTION_TEXT_TOO_LONG',
      }
    }
    if (signal?.aborted) {
      return { ok: false, messageId: '', exitCode: null, reason: '发送前已取消（0 spawn）', code: 'QUESTION_ABORTED' }
    }

    return await new Promise((resolve) => {
      let settled = false
      let timer = null
      let onAbort = null
      // 迟到回执回调：只在**已 settle 之后**的 close/error 才回调；seq 由本闭包产生，receivedAt 用本地接收时间，
      // 不信任发送进程自报的时间/序号。0 spawn 的早期失败不会走到这里（没有 child）。
      let receiptSeq = 0
      const emitLate = (result) => {
        if (typeof onReceipt !== 'function') return
        receiptSeq++
        try { onReceipt({ ...result, seq: receiptSeq, receivedAt: Date.now() }) } catch { /* 回调异常不影响已结算结果 */ }
      }
      const finish = (result, late = false) => {
        if (settled) {
          if (late) emitLate(result)
          return
        }
        settled = true
        if (timer) clearTimeout(timer)
        try {
          signal?.removeEventListener?.('abort', onAbort)
        } catch {
          /* 移除失败不影响已结算结果 */
        }
        resolve(result)
      }

      let child
      try {
        child = spawnFn(exe, [...fixed, text], {
          shell: false,
          stdio: ['ignore', 'pipe', 'pipe'],
          cwd,
          windowsHide: true,
        })
      } catch (error) {
        finish({ ok: false, messageId: '', exitCode: null, reason: `spawn 抛错：${messageOf(error)}`, code: 'QUESTION_SPAWN_ERROR' })
        return
      }
      if (!child || typeof child.on !== 'function') {
        finish({ ok: false, messageId: '', exitCode: null, reason: 'spawn 返回对象不可用', code: 'QUESTION_SPAWN_ERROR' })
        return
      }

      // spawn 之后取消：不 kill、不假称撤回、不再发第二次；如实报「已交给发送进程，结果未知」。
      onAbort = () => {
        finish({
          ok: false,
          messageId: '',
          exitCode: null,
          reason: '已交给发送进程；取消不等于撤回，结果未知（不重发、不写已送达）',
          code: 'QUESTION_ABORTED_AFTER_SPAWN',
        })
      }
      try {
        signal?.addEventListener?.('abort', onAbort, { once: true })
      } catch {
        /* 不支持事件监听的 signal 由发送前 aborted 检查兜底 */
      }
      timer = setTimeout(() => {
        finish({
          ok: false,
          messageId: '',
          exitCode: null,
          reason: `等待发送进程超过 timeoutMs=${timeoutMs}；结果未知（不重试、不写已送达）`,
          code: 'QUESTION_TIMEOUT',
        })
      }, timeoutMs)

      // 有界采集：超限即标失败，绝不截前缀后认成功。
      let stdoutBytes = 0
      let stderrBytes = 0
      let overflow = false
      const stdoutChunks = []
      const capture = (which) => (chunk) => {
        if (overflow) return
        // 按实际字节计数；不能逐块 UTF-8 解码，多字节字符可能跨 data 事件。
        const raw = Buffer.isBuffer(chunk) ? Buffer.from(chunk) : Buffer.from(String(chunk ?? ''), 'utf8')
        const bytes = raw.length
        if (stdoutBytes + stderrBytes + bytes > OUTPUT_CAP_BYTES) {
          overflow = true
          return
        }
        if (which === 'stdout') {
          stdoutBytes += bytes
          stdoutChunks.push(raw)
        } else {
          stderrBytes += bytes
        }
      }
      try {
        child.stdout?.on?.('data', capture('stdout'))
        child.stderr?.on?.('data', capture('stderr'))
      } catch {
        finish({ ok: false, messageId: '', exitCode: null, reason: '无法采集发送进程输出', code: 'QUESTION_SPAWN_ERROR' })
        return
      }
      // ⚠️ 必须挂 error 监听，否则 ENOENT 一类会以未处理事件把宿主带下去。
      child.on('error', (error) => {
        finish({ ok: false, messageId: '', exitCode: null, reason: `发送进程 error：${messageOf(error)}`, code: 'QUESTION_SPAWN_ERROR' }, true)
      })
      // close（stdio 已排空）才结算；⛔ 不用 spawn/exit0/人话/正则 messageId 判成功。
      // close 之后的迟到 close/error 走 emitLate：只回报显式 onReceipt，不二次 resolve 首个 Promise。
      child.on('close', (code) => {
        const exitCode = Number.isSafeInteger(code) ? code : null
        if (overflow) {
          finish({
            ok: false,
            messageId: '',
            exitCode,
            reason: `stdout/stderr 超过 ${OUTPUT_CAP_BYTES} 字节上限（不截断前缀、不认成功）`,
            code: 'QUESTION_OUTPUT_OVERFLOW',
          }, true)
          return
        }
        if (exitCode !== 0) {
          let payloadTruncated = false
          try {
            const decoded = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(stdoutChunks))
            payloadTruncated = parseReceipt(decoded).payloadTruncated === true
          } catch { /* 非完整 UTF-8/JSON 不推断截断事实，保持原非零退出失败。 */ }
          finish({ ok: false, messageId: '', exitCode, reason: `发送进程 exit=${exitCode ?? 'n/a'} 不是 0`, code: 'QUESTION_EXIT_NONZERO', ...(payloadTruncated ? { payloadTruncated: true } : {}) }, true)
          return
        }
        let stdoutText
        try {
          stdoutText = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(stdoutChunks))
        } catch {
          finish({ ok: false, messageId: '', exitCode, reason: 'stdout 不是完整有效的 UTF-8', code: 'QUESTION_RECEIPT_INVALID' }, true)
          return
        }
        const receipt = parseReceipt(stdoutText)
        if (!receipt.ok) {
          finish({ ok: false, messageId: '', exitCode, reason: receipt.reason, code: 'QUESTION_RECEIPT_INVALID', ...(receipt.payloadTruncated === true ? { payloadTruncated: true } : {}) }, true)
          return
        }
        finish({ ok: true, messageId: receipt.messageId, exitCode, reason: '' }, true)
      })

      // 不让后台发送进程把宿主吊住（不 kill；数据监听仍有效）。
      try {
        child.unref?.()
        child.stdout?.unref?.()
        child.stderr?.unref?.()
      } catch {
        /* 某些宿主 stream 没有 unref */
      }
    })
  }

  return sendQuestionNotice
}
