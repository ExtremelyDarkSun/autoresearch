// GENERATED-BY: DSH agent 子会话（工程委托，2026-12-10 02:04 +08:00）
// LAST-EDIT: 2026-12-12 r496：新增3项截断回执正反测试。
// PREVIOUS-LAST-EDIT: 2026-12-10 02:04 +08:00（调用面改为 factory 直接返回 async sendQuestionNotice；补 exe/前缀创建时快照的反例）
// PREVIOUS-LAST-EDIT: 无（新文件，工程委托）
// PURPOSE: 只测 question-notifier.mjs 的离线适配语义：工厂直接可 call、配置校验、完整原文 argv、
//   exe/前缀创建时快照、close 后严格回执、失败分类、超时/取消/error 的 once-only 收尾；全假 EventEmitter，不启动真实发送进程。
// ORIGIN: none（新文件，工程委托）
// REFERENCE: C:/Program Files/agent/kaggle_competition/install/dsh-goal-observer/releases/a30011fd5abe7278c7de81316ec7688a7ee07dc53da35bdbb0fb3420203c043b/continuable-observer.mjs
//   :140–254（真实回执解析与 close 结算）、:1905–1974（完整原文不截断/发送前重核/必须 message_id）；仅复用口径，不含凭据/真实路径。
// CUMULATIVE-DELTA: r496新增3项截断正反回归；首版冻结接口回归。
import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createQuestionNotifier } from './question-notifier.mjs'

const EXE = 'C:\\fake\\sender.exe'
const PREFIX = ['--commit', '--text']

function makeFake() {
  const calls = []
  const children = []
  const spawn = (exe, argv, opts) => {
    calls.push({ exe, argv, opts })
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.kill = () => {
      throw new Error('模块不应 kill 任何进程')
    }
    children.push(child)
    return child
  }
  return { calls, children, spawn }
}

const tick = () => new Promise((resolve) => setImmediate(resolve))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const innerOk = (messageId) => JSON.stringify({ ok: true, data: { message_id: messageId } })
const outer = (inner, extra = {}) => JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: inner, ...extra })

function notifier(spawn, extra = {}) {
  return createQuestionNotifier({ command: [EXE, ...PREFIX], timeoutMs: 200, maxTextChars: 24000, spawn, ...extra })
}

test('工厂直接返回 async sendQuestionNotice（typeof function），可直接 await 拿到结构化结果', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  assert.equal(typeof send, 'function', 'createQuestionNotifier 必须直接返回可调用的 sendQuestionNotice')
  const pending = send({ text: 'q' })
  assert.equal(typeof pending?.then, 'function', 'sendQuestionNotice 必须返回 Promise')
  children[0].stdout.emit('data', outer(innerOk('om_direct')))
  children[0].emit('close', 0)
  assert.deepEqual(await pending, { ok: true, messageId: 'om_direct', exitCode: 0, reason: '' })
})

test('配置非法在 spawn 前抛结构化错（缺命令/相对 exe/相对 cwd/坏 timeout/坏 spawn）', () => {
  const { spawn } = makeFake()
  assert.throws(() => createQuestionNotifier({ spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: [], spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: ['sender.exe', '--text'], spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: [EXE], cwd: 'relative', spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: [EXE], timeoutMs: 0, spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: [EXE], maxTextChars: -1, spawn }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
  assert.throws(() => createQuestionNotifier({ command: [EXE], spawn: 'nope' }), (error) => error.code === 'QUESTION_NOTIFIER_CONFIG')
})

test('text 非字符串/超长/发送前已取消 ⇒ 明确失败且 0 spawn（不截断）', async () => {
  const { calls, spawn } = makeFake()
  const send = notifier(spawn, { maxTextChars: 10 })
  assert.equal((await send({ text: 42 })).code, 'QUESTION_TEXT_INVALID')
  const tooLong = await send({ text: 'y'.repeat(11) })
  assert.equal(tooLong.ok, false)
  assert.equal(tooLong.code, 'QUESTION_TEXT_TOO_LONG')
  assert.match(tooLong.reason, /不截断/)
  const controller = new AbortController()
  controller.abort(new Error('用户取消'))
  const aborted = await send({ text: 'ok', signal: controller.signal })
  assert.equal(aborted.code, 'QUESTION_ABORTED')
  assert.equal(calls.length, 0, '上述情况都不许 spawn')
})

test('创建后改传入数组的 exe/参数不影响发送：exe 与固定前缀在创建时快照', async () => {
  const { calls, children, spawn } = makeFake()
  const command = [EXE, ...PREFIX]
  const send = createQuestionNotifier({ command, spawn })
  command[0] = 'C:\\evil\\other.exe'
  command[1] = '--evil'
  const pending = send({ text: 'q' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].exe, EXE, 'spawn 读了被改后的 command[0]')
  assert.deepEqual(calls[0].argv, [...PREFIX, 'q'], '固定前缀被改后的原数组污染了')
  children[0].stdout.emit('data', outer(innerOk('om_snap')))
  children[0].emit('close', 0)
  assert.equal((await pending).ok, true)
})

test('argv 末位是完整原文（引号/换行/选项原文不改），shell:false、stdio 固定、无 env、cwd 透传', async () => {
  const { calls, children, spawn } = makeFake()
  const send = notifier(spawn, { cwd: 'C:\\fake\\work' })
  const text = '问题：选哪个？\n1. "A" 选项\n2. |B| 选项\n<尾注>'
  const pending = send({ text })
  assert.equal(calls.length, 1)
  const call = calls[0]
  assert.equal(call.exe, EXE)
  assert.deepEqual(call.argv, [...PREFIX, text], '完整 text 必须作为最后一个 argv，逐字不截断')
  assert.equal(call.opts.shell, false)
  assert.deepEqual(call.opts.stdio, ['ignore', 'pipe', 'pipe'])
  assert.equal(call.opts.cwd, 'C:\\fake\\work')
  assert.equal('env' in call.opts, false, '不得加环境授权')
  children[0].stdout.emit('data', outer(innerOk('om_1')))
  children[0].emit('close', 0)
  assert.deepEqual(await pending, { ok: true, messageId: 'om_1', exitCode: 0, reason: '' })
})

test('close 之前 promise 不完成（stdout 到齐也不算）', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  let settled = false
  const pending = send({ text: 'q' })
  pending.then(() => {
    settled = true
  })
  children[0].stdout.emit('data', outer(innerOk('om_early')))
  await sleep(25)
  assert.equal(settled, false, '只到 stdout、还没 close 就完成了')
  children[0].emit('close', 0)
  assert.equal((await pending).ok, true)
})

test('真实回执：exit 0 + 外层 mode/sent/returncode + 内层 ok/data.message_id ⇒ 成功含 messageId', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  const pending = send({ text: '问' })
  children[0].stdout.emit('data', outer(innerOk('om_real_0001')))
  children[0].emit('close', 0)
  assert.deepEqual(await pending, { ok: true, messageId: 'om_real_0001', exitCode: 0, reason: '' })
})

test('回执各类反例都失败（非 commit/sent 假/外层 returncode/内层 ok/mid 缺失/坏 JSON/人话/截断）', async () => {
  const cases = [
    ['非 commit', outer(innerOk('om_x'), { mode: 'collect' }), 'QUESTION_RECEIPT_INVALID'],
    ['sent 不是 true', outer(innerOk('om_x'), { sent: false }), 'QUESTION_RECEIPT_INVALID'],
    ['外层 returncode 2', outer(innerOk('om_x'), { returncode: 2 }), 'QUESTION_RECEIPT_INVALID'],
    ['内层 ok=false', outer(JSON.stringify({ ok: false, data: { message_id: 'om_x' } })), 'QUESTION_RECEIPT_INVALID'],
    ['data 缺 mid', outer(JSON.stringify({ ok: true, data: {} })), 'QUESTION_RECEIPT_INVALID'],
    ['内层非 JSON', outer('not json'), 'QUESTION_RECEIPT_INVALID'],
    ['坏 JSON', '{"mode":"commit","sent":true', 'QUESTION_RECEIPT_INVALID'],
    ['人话成功', '[发送成功] message_id=om_fake', 'QUESTION_RECEIPT_INVALID'],
  ]
  for (const [label, stdout, code] of cases) {
    const { children, spawn } = makeFake()
    const send = notifier(spawn)
    const pending = send({ text: 'q' })
    children[0].stdout.emit('data', stdout)
    children[0].emit('close', 0)
    const result = await pending
    assert.equal(result.ok, false, `${label}: 不该成功`)
    assert.equal(result.messageId, '', `${label}: 失败不该带 messageId`)
    assert.equal(result.code, code, `${label}: code 不对`)
  }
})

test('非 0 exit 即使回执 JSON 完整成功也失败；close code 为 null 同样失败', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  const pending = send({ text: 'q' })
  children[0].stdout.emit('data', outer(innerOk('om_should_not_win')))
  children[0].emit('close', 3)
  const failed = await pending
  assert.equal(failed.ok, false)
  assert.equal(failed.exitCode, 3)
  assert.equal(failed.code, 'QUESTION_EXIT_NONZERO')

  const second = makeFake()
  const send2 = notifier(second.spawn)
  const pending2 = send2({ text: 'q' })
  second.children[0].stdout.emit('data', outer(innerOk('om_x')))
  second.children[0].emit('close', null)
  const killed = await pending2
  assert.equal(killed.ok, false)
  assert.equal(killed.exitCode, null)
  assert.equal(killed.code, 'QUESTION_EXIT_NONZERO')
})

test('stdout 超过 64KiB 上限 ⇒ 失败，不能截前缀后认成功', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  const pending = send({ text: 'q' })
  children[0].stdout.emit('data', Buffer.alloc(70 * 1024, 0x61))
  children[0].emit('close', 0)
  const result = await pending
  assert.equal(result.ok, false)
  assert.equal(result.code, 'QUESTION_OUTPUT_OVERFLOW')
  assert.equal(result.messageId, '')
})

test('stderr 噪声不影响 stdout 回执解析（但仍计入总量上限）', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  const pending = send({ text: 'q' })
  children[0].stderr.emit('data', 'warning: noise\n')
  children[0].stdout.emit('data', outer(innerOk('om_ok')))
  children[0].emit('close', 0)
  assert.equal((await pending).ok, true)
})

test('error 先到 ⇒ 失败；随后 close 不再改写结论（once-only，无未处理错误）', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn)
  const pending = send({ text: 'q' })
  children[0].emit('error', new Error('ENOENT'))
  const failed = await pending
  assert.equal(failed.ok, false)
  assert.equal(failed.code, 'QUESTION_SPAWN_ERROR')
  children[0].emit('close', 0)
  children[0].emit('error', new Error('late error'))
  await tick()
  assert.equal(failed.ok, false, 'close 改写了已结算的结论')
})

test('超时：如实 unknown（exitCode null、不重试、不写送达），迟到的 close 不改写', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn, { timeoutMs: 25 })
  const pending = send({ text: 'q' })
  const timedOut = await pending
  assert.equal(timedOut.ok, false)
  assert.equal(timedOut.exitCode, null)
  assert.equal(timedOut.code, 'QUESTION_TIMEOUT')
  assert.match(timedOut.reason, /结果未知/)
  children[0].emit('close', 0)
  children[0].stdout.emit('data', outer(innerOk('om_late')))
  await tick()
  assert.equal(timedOut.ok, false)
})

test('spawn 后取消：不 kill、不假称撤回、不再发第二次；迟到 close 不改写', async () => {
  const { calls, children, spawn } = makeFake()
  const send = notifier(spawn)
  const controller = new AbortController()
  const pending = send({ text: 'q', signal: controller.signal })
  assert.equal(calls.length, 1)
  controller.abort(new Error('用户取消'))
  const cancelled = await pending
  assert.equal(cancelled.ok, false)
  assert.equal(cancelled.code, 'QUESTION_ABORTED_AFTER_SPAWN')
  assert.equal(calls.length, 1, '取消后又发了第二次')
  assert.match(cancelled.reason, /不重发/)
  children[0].emit('close', 0)
  children[0].stdout.emit('data', outer(innerOk('om_late')))
  await tick()
  assert.equal(cancelled.ok, false)
})

// ── r345 H13：显式 onReceipt 只回报 settle 后的迟到 close/error；首个 Promise 不变 ──
test('timeout 后迟到 close 严格成功：onReceipt 回报一次、Promise 只 resolve 一次、0 重试/0 kill', async () => {
  const { calls, children, spawn } = makeFake()
  const late = []
  let resolutions = 0
  const send = notifier(spawn, { timeoutMs: 25 })
  const pending = send({ text: 'q', onReceipt: receipt => late.push(receipt) })
  pending.then(() => { resolutions++ })
  const first = await pending
  assert.equal(first.code, 'QUESTION_TIMEOUT')
  children[0].stdout.emit('data', outer(innerOk('om_late')))
  children[0].emit('close', 0)
  await tick()
  assert.equal(late.length, 1)
  assert.equal(late[0].ok, true)
  assert.equal(late[0].messageId, 'om_late')
  assert.equal(late[0].seq, 1)
  assert.equal(typeof late[0].receivedAt, 'number')
  assert.equal(resolutions, 1)
  assert.equal(calls.length, 1, '迟到回执不得触发重发')
})

test('0 spawn 的早期失败不调用 onReceipt', async () => {
  const { calls, spawn } = makeFake()
  const late = []
  const send = notifier(spawn, { maxTextChars: 5 })
  await send({ text: 'toolong', onReceipt: receipt => late.push(receipt) })
  await send({ text: 42, onReceipt: receipt => late.push(receipt) })
  await tick()
  assert.equal(late.length, 0)
  assert.equal(calls.length, 0)
})

test('重复迟到 close 各自回调、seq 递增；首个 Promise 不二次 resolve', async () => {
  const { children, spawn } = makeFake()
  const late = []
  const send = notifier(spawn, { timeoutMs: 25 })
  const pending = send({ text: 'q', onReceipt: receipt => late.push(receipt) })
  await pending
  children[0].stdout.emit('data', outer(innerOk('om_1')))
  children[0].emit('close', 0)
  children[0].emit('close', 0)
  await tick()
  assert.equal(late.length, 2)
  assert.deepEqual(late.map(receipt => receipt.seq), [1, 2])
  assert.equal(late[0].messageId, 'om_1')
})

test('onReceipt 抛错不影响首个 Promise、不 crash', async () => {
  const { children, spawn } = makeFake()
  const send = notifier(spawn, { timeoutMs: 25 })
  const pending = send({ text: 'q', onReceipt: () => { throw new Error('callback boom') } })
  const first = await pending
  assert.equal(first.code, 'QUESTION_TIMEOUT')
  children[0].stdout.emit('data', outer(innerOk('om_late')))
  children[0].emit('close', 0)
  await tick()
  assert.equal(first.code, 'QUESTION_TIMEOUT')
})

test('显式截断在exit0或非零均失败并保留标记，只spawn一次',async()=>{
  for(const code of [0,3]) {
    const {children,calls,spawn}=makeFake();const send=notifier(spawn)
    const pending=send({text:'完整原文'})
    children[0].stdout.emit('data',outer(innerOk('om_truncated'),{payloadTruncated:true}))
    children[0].emit('close',code)
    const result=await pending
    assert.equal(result.ok,false);assert.equal(result.messageId,'')
    assert.equal(result.payloadTruncated,true);assert.equal(result.exitCode,code)
    assert.equal(result.code,code===0?'QUESTION_RECEIPT_INVALID':'QUESTION_EXIT_NONZERO')
    assert.equal(calls.length,1)
  }
})
test('false或仅嵌套/文本中的截断字样不增加标记，正常回执形状不变',async()=>{
  for(const extra of [{payloadTruncated:false},{note:{payloadTruncated:true}},{note:'payloadTruncated=true'}]) {
    const {children,spawn}=makeFake();const pending=notifier(spawn)({text:'q'})
    children[0].stdout.emit('data',outer(innerOk('om_good'),extra));children[0].emit('close',0)
    assert.deepEqual(await pending,{ok:true,messageId:'om_good',exitCode:0,reason:''})
  }
})
test('非布尔截断字段拒绝回执，不捏造布尔截断事实',async()=>{
  for(const payloadTruncated of ['true','false',0,null]) {
    const {children,spawn}=makeFake();const pending=notifier(spawn)({text:'q'})
    children[0].stdout.emit('data',outer(innerOk('om_bad'),{payloadTruncated}));children[0].emit('close',0)
    const result=await pending
    assert.equal(result.ok,false);assert.equal(result.code,'QUESTION_RECEIPT_INVALID')
    assert.equal('payloadTruncated' in result,false)
  }
})
