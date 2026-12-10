// GENERATED-BY: session-bfa85481-1793-4618-9384-1582967d573d（DSH agent，2026-12-10 01:24 +08:00，`Get-Date` 实测）
// LAST-EDIT: 2026-12-10 01:24 +08:00，本次**新建**——round46 的离线回归，只覆盖 `observer-turn-queue.mjs`；
//            不接宿主、不起 child、不读 DB / profile / 模型 / 网络 / 通知，也不改任何既有源码。
// LAST-EDIT: 2026-12-10（主agent本地组件委托）补 3 条回归：同 key 同步 throw 深链不爆栈；
//            以及在「上一项已收尾、下一项尚未启动」的调度空隙里 close / signal 只取消尚未开始的项、0 重放。
// PURPOSE: 用真实任务执行 trace（而非布尔 / 存在性）验证按 key FIFO 的最小语义：同 key 串行、跨 key 并行、
//          失败不中毒、等待中取消 0 调用、取消不碰在跑项、close 收尾与拒新、drained 时机、幂等与空 key 清理。
// ORIGIN: 主agent本地组件委托（验收依据为用户要求）；语义见 `FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.10`。
//          测试门控一律用 deferred gate（不 sleep、不忙轮询），以 handle.promise / close() / drained() 驱动。
// CUMULATIVE-DELTA: 新建。断言以 trace 数组 + 结构化结果为主证据；最后一条断言本文件运行期间无 unhandledRejection。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTurnQueue, TURN_QUEUE_CODES, TURN_QUEUE_STATUS } from './observer-turn-queue.mjs'

const unhandled = []
process.on('unhandledRejection', error => unhandled.push(error))

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
// 只用于「确认某件事还没发生」的一次事件循环让出；不是 sleep，也不轮询状态。
const tick = () => new Promise(resolve => setImmediate(resolve))

test('同 key 严格 FIFO 串行：前一项结束前不启动后一项，忙只是排队', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gates = [deferred(), deferred(), deferred()]
  const handles = gates.map((gate, index) => queue.enqueue('topic-a', async () => {
    trace.push(`start${index}`)
    await gate.promise
    trace.push(`end${index}`)
    return index
  }))

  // 入队即排到第一项；后两项只能等待，且不许有第二个 task 被调用。
  assert.deepEqual(trace, ['start0'])
  assert.equal(handles[0].state, 'running')
  assert.equal(handles[1].state, 'waiting')
  assert.equal(handles[2].state, 'waiting')
  assert.equal(handles[0].busyAtEnqueue, false)
  assert.equal(handles[1].busyAtEnqueue, true)

  gates[0].resolve()
  const first = await handles[0].promise
  assert.equal(first.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(first.value, 0)
  assert.deepEqual(trace, ['start0', 'end0', 'start1'])

  gates[1].resolve()
  await handles[1].promise
  assert.deepEqual(trace, ['start0', 'end0', 'start1', 'end1', 'start2'])

  gates[2].resolve()
  const third = await handles[2].promise
  assert.equal(third.value, 2)
  assert.deepEqual(trace, ['start0', 'end0', 'start1', 'end1', 'start2', 'end2'])
  assert.equal(queue.snapshot().keys.length, 0)
})

test('跨 key 并行不互卡：一个 key 的 gate 不开，不影响另一个 key 完成', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gateA = deferred()
  const gateB = deferred()
  const a = queue.enqueue('topic-a', async () => {
    trace.push('a-start')
    await gateA.promise
    trace.push('a-end')
    return 'a'
  })
  const b = queue.enqueue('topic-b', async () => {
    trace.push('b-start')
    await gateB.promise
    trace.push('b-end')
    return 'b'
  })
  assert.deepEqual(trace, ['a-start', 'b-start'])

  gateB.resolve()
  const resultB = await b.promise
  assert.equal(resultB.value, 'b')
  assert.deepEqual(trace, ['a-start', 'b-start', 'b-end'])
  const snapshot = queue.snapshot()
  assert.equal(snapshot.running, 1)
  assert.deepEqual(snapshot.keys.map(entry => entry.key), ['topic-a'])

  gateA.resolve()
  const resultA = await a.promise
  assert.equal(resultA.value, 'a')
  assert.deepEqual(trace, ['a-start', 'b-start', 'b-end', 'a-end'])
  assert.equal(queue.snapshot().keys.length, 0)
})

test('同 key 前一项抛错不毒化后续：后续照常运行，错误结构化带回', async () => {
  const queue = createTurnQueue()
  const trace = []
  const first = queue.enqueue('k', () => {
    trace.push('first-throws')
    throw new Error('boom')
  })
  const second = queue.enqueue('k', async () => {
    trace.push('second-runs')
    return 'ok'
  })

  const firstResult = await first.promise
  assert.equal(firstResult.status, TURN_QUEUE_STATUS.FAILED)
  assert.equal(firstResult.code, TURN_QUEUE_CODES.TASK_FAILED)
  assert.equal(firstResult.error.message, 'boom')

  const secondResult = await second.promise
  assert.equal(secondResult.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(secondResult.value, 'ok')
  assert.deepEqual(trace, ['first-throws', 'second-runs'])
  assert.equal(queue.snapshot().keys.length, 0)
})

test('等待中 signal 取消：该 task 永不调用，排在后面的项照常排到', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gate = deferred()
  const controller = new AbortController()
  const first = queue.enqueue('k', async () => {
    trace.push('first-start')
    await gate.promise
    trace.push('first-end')
    return 1
  })
  const second = queue.enqueue('k', () => {
    trace.push('second-star')
    return 2
  }, { signal: controller.signal })
  const third = queue.enqueue('k', () => {
    trace.push('third-start')
    return 3
  })

  controller.abort()
  const secondResult = await second.promise
  assert.equal(secondResult.status, TURN_QUEUE_STATUS.CANCELLED)
  assert.equal(secondResult.code, TURN_QUEUE_CODES.CANCELLED)
  assert.equal(secondResult.reason, 'aborted')
  assert.equal(second.state, 'settled')
  // 关键证据：task 执行 trace 里没有 second-star。
  assert.deepEqual(trace, ['first-start'])

  gate.resolve()
  const [firstResult, thirdResult] = await Promise.all([first.promise, third.promise])
  assert.equal(firstResult.value, 1)
  assert.equal(thirdResult.value, 3)
  assert.deepEqual(trace, ['first-start', 'first-end', 'third-start'])
})

test('取消其它 key 的等待项不影响本 key 在跑项', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gateA = deferred()
  const gateB = deferred()
  const a = queue.enqueue('topic-a', async () => {
    trace.push('a-start')
    await gateA.promise
    trace.push('a-end')
    return 'a'
  })
  const b1 = queue.enqueue('topic-b', async () => {
    trace.push('b1-start')
    await gateB.promise
    trace.push('b1-end')
    return 'b1'
  })
  const b2 = queue.enqueue('topic-b', () => {
    trace.push('b2-never')
    return 'b2'
  })

  assert.equal(b2.cancel('reply-answered'), true)
  const cancelled = await b2.promise
  assert.equal(cancelled.status, TURN_QUEUE_STATUS.CANCELLED)
  assert.equal(cancelled.reason, 'reply-answered')
  assert.equal(a.state, 'running')
  assert.equal(b1.state, 'running')
  assert.equal(b2.cancel(), false)

  gateB.resolve()
  const b1Result = await b1.promise
  gateA.resolve()
  const aResult = await a.promise
  assert.equal(b1Result.value, 'b1')
  assert.equal(aResult.value, 'a')
  assert.deepEqual(trace, ['a-start', 'b1-start', 'b1-end', 'a-end'])
})

test('入队前已 abort 的 signal：task 0 调用，不占 key', async () => {
  const queue = createTurnQueue()
  const controller = new AbortController()
  controller.abort()
  let calls = 0
  const handle = queue.enqueue('k', () => { calls += 1 }, { signal: controller.signal })
  const result = await handle.promise
  assert.equal(result.status, TURN_QUEUE_STATUS.CANCELLED)
  assert.equal(result.code, TURN_QUEUE_CODES.CANCELLED)
  assert.equal(result.reason, 'aborted-before-enqueue')
  assert.equal(calls, 0)
  assert.equal(queue.snapshot().keys.length, 0)
})

test('已开始后 abort signal 不中断 task：队列不擅自 abort，结果照常 done', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gate = deferred()
  const controller = new AbortController()
  const handle = queue.enqueue('k', async () => {
    trace.push('start')
    await gate.promise
    trace.push('end')
    return 'ok'
  }, { signal: controller.signal })

  assert.equal(handle.cancel(), false) // 已 running：取消无效，且不能误停
  controller.abort()
  gate.resolve()
  const result = await handle.promise
  assert.equal(result.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(result.value, 'ok')
  assert.deepEqual(trace, ['start', 'end'])
})

test('close：活项未完成、等待项全取消且 0 重放，close 等活项收尾后才 resolve', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gateSame = deferred()
  const gateOther = deferred()
  const runningSame = queue.enqueue('k', async () => {
    trace.push('same-start')
    await gateSame.promise
    trace.push('same-end')
    return 'same'
  })
  const waitingSame = queue.enqueue('k', () => { trace.push('same-never') })
  const runningOther = queue.enqueue('other', async () => {
    trace.push('other-start')
    await gateOther.promise
    trace.push('other-end')
    return 'other'
  })
  const waitingOther = queue.enqueue('other', () => { trace.push('other-never') })

  const closePromise = queue.close('unload')
  assert.equal(queue.snapshot().closed, true)
  assert.equal(runningSame.state, 'running')
  assert.equal(runningOther.state, 'running')

  let closeResolved = false
  const closeDone = closePromise.then(value => { closeResolved = true; return value })

  const [cancelledSame, cancelledOther] = await Promise.all([waitingSame.promise, waitingOther.promise])
  assert.equal(cancelledSame.status, TURN_QUEUE_STATUS.CANCELLED)
  assert.equal(cancelledSame.code, TURN_QUEUE_CODES.CLOSED)
  assert.equal(cancelledOther.status, TURN_QUEUE_STATUS.CANCELLED)
  assert.equal(cancelledOther.code, TURN_QUEUE_CODES.CLOSED)

  await tick()
  // 两个活项都还没收尾 ⇒ close 不许假称已经停完，等待项 0 调用。
  assert.equal(closeResolved, false)
  assert.deepEqual(trace, ['same-start', 'other-start'])

  gateSame.resolve()
  gateOther.resolve()
  const [sameResult, otherResult] = await Promise.all([runningSame.promise, runningOther.promise])
  assert.equal(sameResult.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(otherResult.status, TURN_QUEUE_STATUS.DONE)
  const summary = await closeDone
  assert.equal(closeResolved, true)
  assert.equal(summary.closed, true)
  assert.equal(summary.cancelledWaiting, 2)
  assert.equal(summary.runningSettledAfterClose, 2)
  assert.equal(queue.snapshot().running, 0)
  assert.equal(queue.snapshot().keys.length, 0)
  assert.deepEqual(trace, ['same-start', 'other-start', 'same-end', 'other-end'])
})

test('close 后拒新项：task 0 调用，status=closed，且不可再取消', async () => {
  const queue = createTurnQueue()
  await queue.close('unload')
  let calls = 0
  const handle = queue.enqueue('k', () => { calls += 1 })
  const result = await handle.promise
  assert.equal(result.status, TURN_QUEUE_STATUS.CLOSED)
  assert.equal(result.code, TURN_QUEUE_CODES.CLOSED)
  assert.equal(calls, 0)
  assert.equal(handle.cancel(), false)
})

test('close 幂等：同一 promise，队列清空，无重放', async () => {
  const queue = createTurnQueue()
  const trace = []
  let calls = 0
  const handles = [1, 2].map(index => queue.enqueue('k', () => {
    calls += 1
    trace.push(`run${index}`)
    return index
  }))
  // 先让两项真实跑完，再关：close 不得重放已完成的项。
  await Promise.all(handles.map(handle => handle.promise))
  assert.equal(calls, 2)
  assert.deepEqual(trace, ['run1', 'run2'])

  const firstClose = queue.close('unload')
  const secondClose = queue.close('again')
  assert.equal(firstClose, secondClose)

  const summary = await firstClose
  assert.equal(summary.closed, true)
  assert.equal(summary.cancelledWaiting, 0)
  assert.equal(calls, 2)
  assert.equal(queue.snapshot().keys.length, 0)
  assert.equal(queue.snapshot().waiting, 0)
  assert.equal(queue.snapshot().running, 0)
  assert.equal(queue.close(), firstClose)
  assert.deepEqual(trace, ['run1', 'run2'])
  const results = await Promise.all(handles.map(handle => handle.promise))
  assert.deepEqual(results.map(result => result.status), ['done', 'done'])
})

test('drained：在跑项结束前不完成，结束后才完成（无需 close）', async () => {
  const queue = createTurnQueue()
  const gate = deferred()
  let drained = false
  const handle = queue.enqueue('k', async () => {
    await gate.promise
    return 'x'
  })
  queue.drained().then(() => { drained = true })
  await tick()
  assert.equal(drained, false)

  gate.resolve()
  const result = await handle.promise
  assert.equal(result.value, 'x')
  await tick()
  assert.equal(drained, true)
  assert.equal(queue.snapshot().keys.length, 0)
})

test('空 key 清理不泄漏：逐 key 完成即释放，仍可复用同 key', async () => {
  const queue = createTurnQueue()
  const results = await Promise.all(['a', 'b', 'c'].map(key => queue.enqueue(key, async () => key).promise))
  assert.deepEqual(results.map(result => result.value), ['a', 'b', 'c'])
  assert.deepEqual(queue.snapshot().keys, [])
  assert.equal(queue.snapshot().running, 0)
  assert.equal(queue.snapshot().waiting, 0)

  const again = await queue.enqueue('a', () => 'again').promise
  assert.equal(again.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(again.value, 'again')
  assert.deepEqual(queue.snapshot().keys, [])
})

test('参数校验：非法 key / task / signal 直接抛 TypeError', () => {
  const queue = createTurnQueue()
  assert.throws(() => queue.enqueue('', () => 1), TypeError)
  assert.throws(() => queue.enqueue('k', 'not-a-function'), TypeError)
  assert.throws(() => queue.enqueue('k', () => 1, { signal: {} }), TypeError)
})

test('同 key 同步 throw 深链（10000 项）不爆栈：全部 failed、trace 完整 FIFO、drained 完成、snapshot 空', { timeout: 20000 }, async () => {
  // 反例：pump 裸调用 async runTask，task 同步 throw 时 runTask 不跨微任务边界就继续 pump 下一项，
  // 同 key 深链会累积调用栈（实测 10000 项 RangeError），并把当时调起的那一项永久留在 running。
  const queue = createTurnQueue()
  const trace = []
  const gate = deferred()
  const count = 10000
  const first = queue.enqueue('deep', async () => {
    trace.push('start0')
    await gate.promise
    trace.push('end0')
    return 0
  })
  const rest = []
  for (let index = 1; index <= count; index += 1) {
    rest.push(queue.enqueue('deep', () => {
      trace.push('start' + index)
      throw new Error('boom-' + index) // 同步 throw，不是 rejected promise
    }))
  }
  // 首项 gate 未开：同 key 后续项一个都不许启动。
  assert.deepEqual(trace, ['start0'])
  assert.equal(rest.every(handle => handle.state === 'waiting'), true)
  assert.equal(rest[0].busyAtEnqueue, true)
  assert.equal(queue.snapshot().waiting, count)

  gate.resolve()
  const results = await Promise.all([first.promise, ...rest.map(handle => handle.promise)])
  assert.equal(results[0].status, TURN_QUEUE_STATUS.DONE)
  assert.equal(results[0].value, 0)
  const failures = results.slice(1)
  assert.equal(failures.every(item => item.status === TURN_QUEUE_STATUS.FAILED), true)
  assert.equal(failures.every(item => item.code === TURN_QUEUE_CODES.TASK_FAILED), true)
  assert.equal(failures.every((item, index) => item.error.message === 'boom-' + (index + 1)), true)

  const expectedTrace = ['start0', 'end0']
  for (let index = 1; index <= count; index += 1) expectedTrace.push('start' + index)
  assert.equal(trace.length, expectedTrace.length)
  assert.equal(trace.findIndex((item, index) => item !== expectedTrace[index]), -1)

  await queue.drained()
  assert.deepEqual(queue.snapshot(), { closed: false, reason: '', running: 0, waiting: 0, keys: [] })
})

test('调度空隙 close：活项内部 close，尚未开始的同 key 项全 CLOSED 取消、0 重放、活项不被中断', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gate = deferred()
  let calls = 0
  let closePromise = null
  const first = queue.enqueue('k', async () => {
    trace.push('first-start')
    await gate.promise
    trace.push('close-now')
    // 真正的调度空隙：上一项已收尾、下一项尚未启动，从这里关闭队列。
    closePromise = queue.close('unload')
    trace.push('first-end')
    return 'first'
  })
  const waiting = [1, 2, 3].map(index => queue.enqueue('k', () => {
    calls += 1
    trace.push('never' + index)
  }))
  assert.deepEqual(trace, ['first-start'])
  assert.equal(waiting.every(handle => handle.state === 'waiting'), true)

  gate.resolve()
  const firstResult = await first.promise
  assert.equal(firstResult.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(firstResult.value, 'first')

  const cancelled = await Promise.all(waiting.map(handle => handle.promise))
  assert.deepEqual(cancelled.map(item => item.status), ['cancelled', 'cancelled', 'cancelled'])
  assert.deepEqual(cancelled.map(item => item.code), [TURN_QUEUE_CODES.CLOSED, TURN_QUEUE_CODES.CLOSED, TURN_QUEUE_CODES.CLOSED])
  assert.deepEqual(cancelled.map(item => item.reason), ['unload', 'unload', 'unload'])
  // 关键证据：0 重放（task 调用计数 0）、活项没被中断、trace 里没有任何 never*。
  assert.equal(calls, 0)
  assert.deepEqual(trace, ['first-start', 'close-now', 'first-end'])

  const summary = await closePromise
  assert.equal(summary.cancelledWaiting, 3)
  assert.equal(summary.runningSettledAfterClose, 1)
  assert.equal(summary.running, 0)
  assert.equal(summary.waiting, 0)
  assert.equal(queue.close(), closePromise) // 幂等，不重放
  assert.deepEqual(queue.snapshot(), { closed: true, reason: 'unload', running: 0, waiting: 0, keys: [] })
})

test('调度空隙 signal：活项内部 abort 只取消尚未开始的同 key 项，0 重放，已开始项照常 done', async () => {
  const queue = createTurnQueue()
  const trace = []
  const gate = deferred()
  const controller = new AbortController()
  const first = queue.enqueue('k', async () => {
    trace.push('first-start')
    await gate.promise
    trace.push('abort-now')
    // 从活项内部 abort：不得中断自己；但排队中的 signal 项应在这里被取消。
    controller.abort()
    trace.push('first-end')
    return 'first'
  })
  const signalled = [1, 2].map(index => queue.enqueue('k', () => {
    trace.push('never' + index)
  }, { signal: controller.signal }))
  const plain = queue.enqueue('k', () => {
    trace.push('plain-runs')
    return 'plain'
  })
  assert.deepEqual(trace, ['first-start'])
  assert.equal(signalled.every(handle => handle.state === 'waiting'), true)

  gate.resolve()
  const firstResult = await first.promise
  // 已开始的项绝不被 abort 打断。
  assert.equal(firstResult.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(firstResult.value, 'first')

  const cancelled = await Promise.all(signalled.map(handle => handle.promise))
  assert.deepEqual(cancelled.map(item => item.status), ['cancelled', 'cancelled'])
  assert.deepEqual(cancelled.map(item => item.code), [TURN_QUEUE_CODES.CANCELLED, TURN_QUEUE_CODES.CANCELLED])
  assert.deepEqual(cancelled.map(item => item.reason), ['aborted', 'aborted'])

  // 没挂 signal 的排队项不受影响：照常排到并完成（0 重放）。
  const plainResult = await plain.promise
  assert.equal(plainResult.status, TURN_QUEUE_STATUS.DONE)
  assert.equal(plainResult.value, 'plain')
  assert.deepEqual(trace, ['first-start', 'abort-now', 'first-end', 'plain-runs'])
  assert.deepEqual(queue.snapshot(), { closed: false, reason: '', running: 0, waiting: 0, keys: [] })
})

test('本文件运行期间无 unhandledRejection', async () => {
  await tick()
  await tick()
  assert.deepEqual(unhandled, [])
})
