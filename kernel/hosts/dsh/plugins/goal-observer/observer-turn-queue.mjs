// GENERATED-BY: session-bfa85481-1793-4618-9384-1582967d573d（DSH agent，2026-12-10 01:19 +08:00，`Get-Date` 实测）
// LAST-EDIT: 2026-12-10 01:24 +08:00，文件头 ORIGIN 来源路径校正（只改注释，实现逻辑未变）。
//            本次**新建**——只落这一对小文件，未接 index、未改任何既有源码；
//            round46：为「普通观察轮」与「提问转交轮」提供同一按 key 的 FIFO，供之后 index 接线。
// LAST-EDIT: 2026-12-10（主agent本地组件委托）同 key 同步 throw 深递归修复：pump 改为 trampoline
//            （重入只登记 key、由最外层循环迭代启动），消除 runTask→pump→runTask 的同步递归；
//            首次 enqueue 仍同步启动、同 key FIFO 与 close/取消语义均未变。
// PURPOSE: 按 key 串行、跨 key 并行的内存 FIFO 小工具：同 key 先入先出、忙只是排队、前项出错不毒化后续；
//          同一 key 的普通轮与提问轮共用这一条队列；提供 close/drained 与结构化状态码（cancel / unloaded），
//          但不读 DB、不缓存绑定、不建持久账，也不调用任何工具 / 模型 / profile。
// ORIGIN: 主agent本地组件委托（验收依据为用户要求）：范围是 `plugins/goal-observer/` 本文件与同名 `.test.mjs`；
//          证据只进 `temp/observer-turn-queue-round46/`。语义来源：`FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.10`
//          （`C:/Program Files/agent/kaggle_competition/AutoDL实验/框架/`）：同专题同一个原观察者、忙只是排队不派修/不换人、
//          普通轮与提问轮共享 FIFO、回答只取消尚未发送的通知、卸载取消未完成内存任务不重放、排到后需重核当前绑定（不能旧快照继续）。
//          参考（仅参考实现写法，不移植其私有逻辑）：`kernel/adapters/dsh-source/dsh-goal-observer/continuable-observer.mjs`
//          的按 key Promise 链（`previous.then(run, run)` + 空 key 清理）。
// CUMULATIVE-DELTA: 新建。本轮无现存产品文件被改，无备份；公开 host 树 grep 目前无共用队列实现。
// CUMULATIVE-DELTA-2: 2026-12-10（主agent本地组件委托）只改 pump → pump/pumpKey trampoline（+注释）；
//          改前字节备份在 `temp/observer-turn-queue-round46/stress-fix/raw/`（sha256 D4218DD0…），
//          接口、状态码、close/drained 语义与返回值形状均未变。
//
// ═════════════════════════════ 接口契约（小、内存态、可 await） ═════════════════════════════
//
//   const queue = createTurnQueue()
//   const handle = queue.enqueue(key, task, { signal?, id? })
//     · key：非空字符串（专题 / 观察者维度由调用方决定；本文件不解释 key 语义）
//     · task：() => any，**排到时**（而不是入队时）才被调用一次；task 内重核绑定后自己 dispatch
//     · 同 key 严格串行（FIFO），不同 key 并行
//     · handle = { id, key, state, status, promise, cancel(reason?), busyAtEnqueue, ... }
//       state ∈ waiting | running | settled；status 在 settled 后为下面 STATUS 之一
//       promise 永远 resolve 为结构化结果，**不 reject**（内部无 unhandled）
//   queue.enqueue 在 closed 后不启动 task，直接返回 status='closed' 的结果
//   handle.cancel(reason?)：只对 state==='waiting' 生效，返回是否取消；running 时返回 false 且绝不中断
//   queue.close(reason?)：幂等，返回同一个 promise，在**正在运行的 task 全部正常收尾后**才 resolve；
//      close 当下取消所有尚未开始的项（它们得到 status='cancelled' / code=TURN_QUEUE_CLOSED），0 重放
//   queue.drained()：等 running 与 waiting 都归零（close 后只等 running）；可反复 await
//   queue.snapshot()：诊断只读副本（closed / running / waiting / 每个 key 的 running·waiting id）
//
// ⚠️ 边界（不假装安全）：
//   1. 「排到后重核当前绑定」不是本文件的职责：task 一旦被调用即视为**已开始**，队列不会 abort 它，
//      也不会替调用方重核或回滚。调用方必须在 task 内部、**真正 dispatch 之前**按当前状态重核，
//      取消/关闭只在 task 尚未开始时生效（没有 post-queue validation 钩子，避免给出「已复检」的错觉）。
//   2. 忙（同 key 已有前序项）不是错误：排队即可，结果里 `busyAtEnqueue` 标明入队时是否已有前序项，
//      调用方如需 busy 视图用 snapshot()；本文件不产生 busy 错误码、不派修、不换人。
//   3. 队列与取消都是**内存态**：进程重载即丢，不重放；本文件不写盘、不读盘、不触网、不改 goal。
//   4. 顺序只保证到「同一个队列实例 + 同一个 key」；跨实例不共享（index 接线时须共用一个实例）。

export const TURN_QUEUE_STATUS = Object.freeze({
  DONE: 'done',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  CLOSED: 'closed',
})

export const TURN_QUEUE_CODES = Object.freeze({
  /** 尚未开始的项被 signal 或 handle.cancel() 取消。 */
  CANCELLED: 'TURN_QUEUE_CANCELLED',
  /** 队列已关闭：拒新项，且 close 取消了尚未开始的旧项（卸载 / unloaded）。 */
  CLOSED: 'TURN_QUEUE_CLOSED',
  /** 调用方 task 自己抛错；原 error 原样带回，后续项不受影响。 */
  TASK_FAILED: 'TURN_QUEUE_TASK_FAILED',
})

const taskOf = handle => handle.task

export function createTurnQueue() {
  /** key -> { key, waiting: handle[], running: handle|null } */
  const chains = new Map()
  /** { pred(): boolean, resolve(value) } */
  const waiters = []
  let closed = false
  let closedReason = ''
  let seq = 0
  let waitingCount = 0
  let runningCount = 0
  let closeCancelled = 0
  let runningSettledAfterClose = 0
  let closePromise = null

  function nextId() {
    seq += 1
    return `turn-${seq}`
  }

  function summary() {
    return { closed, reason: closedReason, running: runningCount, waiting: waitingCount, keys: chains.size }
  }

  function flushWaiters() {
    for (let index = waiters.length - 1; index >= 0; index -= 1) {
      const waiter = waiters[index]
      if (!waiter.pred()) continue
      waiters.splice(index, 1)
      waiter.resolve(summary())
    }
  }

  function waitFor(pred) {
    if (pred()) return Promise.resolve(summary())
    return new Promise(resolve => { waiters.push({ pred, resolve }) })
  }

  function removeAbortListener(handle) {
    const { signal, onAbort } = handle
    if (!signal || !onAbort) return
    try {
      signal.removeEventListener('abort', onAbort)
    } catch {
      /* 第三方 signal 实现不完整也不该影响队列 */
    }
    handle.onAbort = null
  }

  function finish(handle, result) {
    if (handle.state === 'settled') return false
    handle.state = 'settled'
    handle.status = result.status
    handle.settledAt = Date.now()
    handle.resolve({
      ...result,
      id: handle.id,
      key: handle.key,
      busyAtEnqueue: handle.busyAtEnqueue,
      startedAt: handle.startedAt,
      settledAt: handle.settledAt,
    })
    return true
  }

  function cancelWaiting(handle, code, reason) {
    if (handle.state !== 'waiting') return false
    const chain = chains.get(handle.key)
    if (!chain) return false
    const index = chain.waiting.indexOf(handle)
    if (index < 0) return false
    chain.waiting.splice(index, 1)
    waitingCount -= 1
    removeAbortListener(handle)
    finish(handle, { status: TURN_QUEUE_STATUS.CANCELLED, code, reason })
    if (!chain.running && chain.waiting.length === 0) chains.delete(handle.key)
    flushWaiters()
    return true
  }

  async function runTask(chain, handle) {
    let result
    try {
      // ⚠️ 不把 signal 交给 task，也不在取消时 abort 它：一旦开始就由调用方原协议收尾。
      const value = await taskOf(handle)()
      result = { status: TURN_QUEUE_STATUS.DONE, value }
    } catch (error) {
      result = { status: TURN_QUEUE_STATUS.FAILED, code: TURN_QUEUE_CODES.TASK_FAILED, error }
    }
    chain.running = null
    runningCount -= 1
    if (closed) runningSettledAfterClose += 1
    finish(handle, result)
    if (closed) {
      if (chain.waiting.length === 0) chains.delete(chain.key)
    } else {
      pump(chain.key)
    }
    flushWaiters()
  }

  // 泵是**迭代**的：runTask 在「task 同步 throw / 同步返回」时不会跨微任务边界，若在它内部
  // 直接递归调用 pump()，同 key 的 N 个同步抛错任务就会累积 N 层调用栈（实测 Node 24 上 10000 个
  // 即 RangeError: Maximum call stack size exceeded，并把当时被调起的 handle 永久留在 running）。
  // 因此用 trampoline：重入的 pump 只登记 key，由最外层循环逐个启动；栈深恒定。
  // 首次 enqueue 仍是同步启动（enqueue → pump → pumpKey → runTask），同 key FIFO 不变；
  // 「同步收尾后立刻启动下一项」也仍在同一个同步片段里完成，不引入额外的调度空隙。
  let pumping = false
  const repump = new Set()

  function pump(key) {
    if (closed) return
    if (pumping) {
      repump.add(key)
      return
    }
    pumping = true
    try {
      repump.add(key)
      while (repump.size > 0) {
        const nextKey = repump.values().next().value
        repump.delete(nextKey)
        pumpKey(nextKey)
      }
    } finally {
      pumping = false
    }
  }

  function pumpKey(key) {
    if (closed) return
    const chain = chains.get(key)
    if (!chain || chain.running) return
    while (chain.waiting.length > 0) {
      const handle = chain.waiting.shift()
      if (handle.state !== 'waiting') continue // 防御：已取消的绝不再调用
      waitingCount -= 1
      removeAbortListener(handle)
      handle.state = 'running'
      handle.startedAt = Date.now()
      chain.running = handle
      runningCount += 1
      // runTask 内部已把 task 的同步抛错与异步拒绝都收进结果；这里不 await，也不让它 reject。
      // 它若同步收尾，会重入 pump(key) → 只登记到 repump，由上面的 while 继续启动，不再加深调用栈。
      runTask(chain, handle)
      return
    }
    if (!chain.running) chains.delete(key)
  }

  function enqueue(key, task, options = {}) {
    if (typeof key !== 'string' || key.length === 0) throw new TypeError('turn queue key 必须是非空字符串')
    if (typeof task !== 'function') throw new TypeError('turn queue task 必须是函数')
    const signal = options.signal ?? null
    if (signal !== null && typeof signal.addEventListener !== 'function') {
      throw new TypeError('turn queue signal 必须是 AbortSignal（或省略）')
    }
    const handle = {
      id: typeof options.id === 'string' && options.id.length > 0 ? options.id : nextId(),
      key,
      state: 'waiting',
      status: null,
      task,
      signal,
      onAbort: null,
      busyAtEnqueue: false,
      enqueuedAt: Date.now(),
      startedAt: null,
      settledAt: null,
      resolve: null,
    }
    handle.promise = new Promise(resolve => { handle.resolve = resolve })
    handle.cancel = reason => cancelWaiting(handle, TURN_QUEUE_CODES.CANCELLED, reason ?? 'cancelled')

    if (closed) {
      finish(handle, { status: TURN_QUEUE_STATUS.CLOSED, code: TURN_QUEUE_CODES.CLOSED, reason: closedReason || 'queue-closed' })
      return handle
    }
    if (signal && signal.aborted) {
      finish(handle, { status: TURN_QUEUE_STATUS.CANCELLED, code: TURN_QUEUE_CODES.CANCELLED, reason: 'aborted-before-enqueue' })
      return handle
    }

    const chain = chains.get(key) ?? { key, waiting: [], running: null }
    chains.set(key, chain)
    handle.busyAtEnqueue = chain.running !== null || chain.waiting.length > 0
    chain.waiting.push(handle)
    waitingCount += 1
    if (signal) {
      handle.onAbort = () => cancelWaiting(handle, TURN_QUEUE_CODES.CANCELLED, 'aborted')
      signal.addEventListener('abort', handle.onAbort, { once: true })
    }
    pump(key)
    return handle
  }

  function close(reason = 'closed') {
    if (closed) return closePromise
    closed = true
    closedReason = reason
    for (const [key, chain] of [...chains]) {
      for (const handle of [...chain.waiting]) {
        removeAbortListener(handle)
        if (finish(handle, {
          status: TURN_QUEUE_STATUS.CANCELLED,
          code: TURN_QUEUE_CODES.CLOSED,
          reason: closedReason,
        })) closeCancelled += 1
      }
      chain.waiting.length = 0
      if (!chain.running) chains.delete(key)
    }
    waitingCount = 0
    closePromise = waitFor(() => runningCount === 0).then(() => ({
      closed: true,
      reason: closedReason,
      cancelledWaiting: closeCancelled,
      runningSettledAfterClose,
      running: runningCount,
      waiting: waitingCount,
    }))
    flushWaiters()
    return closePromise
  }

  function drained() {
    return waitFor(() => closed ? runningCount === 0 : runningCount === 0 && waitingCount === 0)
  }

  function snapshot() {
    const keys = []
    for (const [key, chain] of chains) {
      keys.push({
        key,
        running: chain.running ? { id: chain.running.id, startedAt: chain.running.startedAt } : null,
        waiting: chain.waiting.map(handle => handle.id),
      })
    }
    return { closed, reason: closedReason, running: runningCount, waiting: waitingCount, keys }
  }

  return { enqueue, close, drained, snapshot }
}
