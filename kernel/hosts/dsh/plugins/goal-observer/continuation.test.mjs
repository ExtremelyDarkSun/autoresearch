// GENERATED-BY: DSH subagent（continuation-identity-round20，2026-12-07 13:45 +08:00）
// LAST-EDIT: 2026-12-07 14:25 +08:00（`Get-Date` 实测；round21 R4：确凿停止后首轮恢复正/负例 + 写失败保身份）
// PURPOSE: 用**假宿主 + 假 SDK** 跑真实 `continuable.mjs` 池，验证默认插件续接接线层的：
//          同专题跨 goal/revision 同 child、不同专题不同 child、非法 marker 回落 goal id、
//          无工具执行面（guard/llm-stream 真拒绝）、park→同一 child 续接、旧父活且停不确认不换人、
//          旧 child 已消失可换代且预算接着累计、身份落盘/冷恢复（真冷续接 + 本轮非旧 answer）、
//          自定义 objectivePrefix、包内可 import 且不依赖 repo 绝对路径。
//          R1：身份文件坏 JSON/坏版本/坏形状/负预算/读失败/读后消失一律 fail-closed（0 新 start、0 覆盖；
//              只有从未成功读过的 ENOENT 才算首次；恢复原文件后同一 child 继续）。
//          R2：停止未确认墓碑落盘（childId/已用预算/父身份/lastError），reload 仍按 stopUnconfirmed:true 恢复并
//              阻止同 key 换人；只有池 recover（宿主确凿 absent / 精确停止）才能清墓碑，清后仍先复用同一 childId。
//          R3：真激活前（pool.run 的 beforeTurn）落身份；写盘失败明确 unavailable、旧档逐字节不变、0 新 start、
//              原始写盘错误不被二次 persist 掩盖；neverStarted 的清理按池真实 dispose:'dropped'。
// ORIGIN: 参考实现 `kernel/adapters/dsh-source/dsh-goal-observer/continuable.mjs`（本目录副本逐字节同源）
//         与观察者池既有语义；假宿主见 `test-continuation-host.mjs`（⛔ 不注册 test、⛔ 不模拟真实 SDK/网络/模型）。
// CUMULATIVE-DELTA: 旧 7 项的「同 child」断言全部补 `status==='completed'` + 非空本轮 output + turn 递增 +
//          输出 nonce（不同轮不是同一个 answer）；冷恢复改为「持久 session 在、runtime 未物化」→ sendMessage 真冷恢复
//          同一 childId 并发 agent/created（不预 start），并断言 calls.start 为 0、只发了一次 sendMessage。
//          另加 dispose() 两例（confirmed 同 childId 可冷恢复 / unconfirmed 保墓碑；落盘失败实报 failed 且不抹结论与旧档）。
//          R4（round21）：确凿停止后首轮恢复不再被「盘面墓碑属于另一个 child」误挡；证据只认池 recover 的精确
//          (key, 旧 childId)，盘面已变成 foreign childId 时仍 0 新 start、不覆盖；确凿停止后写失败不抹身份。
//          ⛔ 不联网、⛔ 不读 profile、⛔ 不写真实 DB/ws、⛔ 不删/skip 有效断言。
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { canonicalTopicOf, continuationKey, createObserverContinuation } from './observer-continuation.mjs'
import { makeHost } from './test-continuation-host.mjs'
import * as vendored from './continuable.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SOURCE_POOL = path.resolve(HERE, '../../../../..', 'kernel/adapters/dsh-source/dsh-goal-observer/continuable.mjs')

const IDENTITY = 'identity.json'
const GOAL = (id, revision, objective) => ({ id, revision, objective })
const TOPIC_A = '[观察者] 专题：demo-topic。目标：甲'
const TOPIC_B = '[观察者] 专题：other-topic。目标：乙'
const KEY_A = continuationKey(GOAL('g1', 1, TOPIC_A))

function tempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-cont-'))
  test.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

async function continuation(host, file, extra = {}) {
  return createObserverContinuation({ ctx: host.ctx, sdk: host.sdk, identityFile: file, ...extra })
}

function assertCompleted(result, label = '本轮') {
  assert.equal(result.status, 'completed', `${label} 没有真完成：${result.code ?? ''} ${result.error ?? ''}`)
  assert.ok(typeof result.output === 'string' && result.output.trim(), `${label} 没有非空本轮最终回答`)
  assert.equal(result.stopReason, 'completed', `${label} stopReason=${result.stopReason}`)
}

function readIdentity(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

async function seededHost(file) {
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  return { host, parent, c }
}

// 造一块真实的「停止未确认」墓碑：先成功一轮（有预算），再让子会话未完成 + interrupt 真失败。
async function tombstoneFixture(dir, host = makeHost()) {
  const file = path.join(dir, IDENTITY)
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '墓碑前的成功轮')
  assert.equal(first.turn, 1)
  host.flags.failTurn = true
  host.flags.failInterrupt = true
  const failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assert.equal(failed.status, 'unavailable', `第二轮应当失败：${failed.code} ${failed.error}`)
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row?.stopUnconfirmed, true, '停止未确认没有写成墓碑')
  return { file, host, parent, c, first, failed }
}

test('canonical 同专题跨 goal/revision 同 child；不同专题不同 child；非法 marker 回落 goal id', async () => {
  assert.equal(canonicalTopicOf(TOPIC_A), 'demo-topic')
  assert.equal(canonicalTopicOf('[观察者] 专题: demo-topic。目标：x'), null)
  const dir = tempDir()
  const { host, parent, c } = await seededHost(path.join(dir, IDENTITY))
  const a1 = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(a1, 'a1')
  assert.equal(a1.turn, 1)
  const a2 = await c.observe({ parent, goal: GOAL('g2', 7, TOPIC_A), prompt: 'p' })
  assertCompleted(a2, 'a2')
  assert.equal(a2.sessionId, a1.sessionId, '同专题跨 goal/revision 换了 child')
  assert.equal(a2.turn, 2, '同一 child 续接却没有轮次累计')
  assert.equal(a2.fresh, false)
  assert.notEqual(a2.output, a1.output, '本轮拿到了旧 answer（输出没有变化）')
  const b = await c.observe({ parent, goal: GOAL('g3', 1, TOPIC_B), prompt: 'p' })
  assertCompleted(b, 'b')
  assert.notEqual(b.sessionId, a1.sessionId, '不同专题共用了 child')
  assert.equal(b.turn, 1)
  // 非法 marker：无法解析专题 ⇒ 按 goal id 建键；同 goal 换 revision 仍同 child。
  const plain = await c.observe({ parent, goal: GOAL('g4', 1, '[观察者] 普通任务'), prompt: 'p' })
  assertCompleted(plain, 'plain')
  const plain2 = await c.observe({ parent, goal: GOAL('g4', 9, '[观察者] 普通任务'), prompt: 'p' })
  assertCompleted(plain2, 'plain2')
  assert.equal(plain2.sessionId, plain.sessionId, '无 marker 时同 goal 跨 revision 换了 child')
  assert.equal(plain2.turn, 2, '无 marker 同 child 续接却没有轮次累计')
  assert.notEqual(plain2.output, plain.output, '无 marker 本轮拿到了旧 answer')
  assert.equal(continuationKey(GOAL('g4', 9, '[观察者] 普通任务')), JSON.stringify(['goal-observer-goal', 'g4']))
})

test('无工具执行面：guard 真拒绝工具执行，llm/stream 拒绝带工具的模型请求', async () => {
  const dir = tempDir()
  const { host, parent, c } = await seededHost(path.join(dir, IDENTITY))
  const out = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(out, '首轮')
  assert.equal(out.turn, 1)
  const child = host.agents.get(out.sessionId)
  assert.equal(typeof child.execGuard, 'function', '池没有安装 guard')
  assert.notEqual(child.execGuard({ name: 'read' }), undefined, 'guard 允许了白名单外工具')
  let reached = false
  assert.throws(() => host.emit('llm/stream', { sessionId: out.sessionId, tools: [{ name: 'read' }] }, () => { reached = true }),
    /禁止的工具/, 'llm/stream 没有拒绝白名单外工具')
  assert.equal(reached, false, '被拒绝的模型请求仍继续执行')
})

test('暂停 park 后恢复续接同一 child（盘面保留非墓碑身份）', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, 'park 前')
  assert.equal(first.turn, 1)
  const parked = await c.parkFor(GOAL('g1', 1, TOPIC_A))
  assert.equal(parked.parked, true)
  assert.equal(parked.persisted, true, `park 后身份落盘失败：${parked.persistError}`)
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row?.childId, first.sessionId, 'park 后盘面丢了 childId')
  assert.equal(row?.stopUnconfirmed, false, 'park 被写成了停止未确认墓碑')
  const resumed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, 'park 后恢复')
  assert.equal(resumed.sessionId, first.sessionId, 'park 后换了 child')
  assert.equal(resumed.turn, 2, 'park 后预算没有接着累计')
  assert.notEqual(resumed.output, first.output, 'park 后本轮拿到了旧 answer')
})

test('旧 child 仍活、旧父无精确活实例 ⇒ 不换 child（HANDOVER_HOLD，0 新 start）', async () => {
  const dir = tempDir()
  const { host, parent, c } = await seededHost(path.join(dir, IDENTITY))
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '首轮')
  // 旧主会话的精确活实例不在注册表里（宿主只认精确活祖先）⇒ 无从确认停止，必须 hold。
  host.agents.delete('p1')
  const p2 = { id: 'p2' }
  host.agents.set('p2', p2)
  const held = await c.observe({ parent: p2, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assert.equal(held.status, 'unavailable')
  assert.equal(held.code, 'HANDOVER_HOLD')
  assert.equal(held.sessionId, first.sessionId, '停止未确认却换了 child')
  assert.equal(host.agents.get(first.sessionId)?.id, first.sessionId)
  assert.equal(host.calls.start.length, 1, 'hold 时又新 start 了 child')
  assert.equal(host.calls.send.length, 0, 'hold 时又发了注定被拒的续接消息')
})

test('旧 child 已消失 ⇒ 可换代且预算接着累计（不重置）', async () => {
  const dir = tempDir()
  const { host, parent, c } = await seededHost(path.join(dir, IDENTITY))
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '首轮')
  assert.equal(first.turn, 1)
  host.agents.delete(first.sessionId)
  host.sessions.delete(first.sessionId)
  const p2 = { id: 'p2' }
  host.agents.set('p2', p2)
  const replaced = await c.observe({ parent: p2, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(replaced, '换代后')
  assert.notEqual(replaced.sessionId, first.sessionId, '旧 child 已消失却没有换代')
  assert.equal(replaced.turn, 2, '换代后预算被重置（轮次没有接着累计）')
  assert.notEqual(replaced.output, first.output, '换代后拿到了旧 answer')
  assert.deepEqual(host.calls.start, [first.sessionId, replaced.sessionId], '换代路径的 start 计数不对（疑似多建 child）')
  assert.equal(host.calls.send.length, 0, '换代路径不该给旧 child 发续接消息')
})

test('身份落盘 + 冷恢复：持久 session 在、runtime 未物化 ⇒ sendMessage 真冷恢复同一 child（不新建、真完成、预算累计）', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '冷恢复前')
  assert.equal(first.turn, 1)
  const saved = readIdentity(file)
  assert.equal(saved.entries[KEY_A].childId, first.sessionId, 'identity.json 没记下 childId')
  assert.equal(saved.entries[KEY_A].turns, 1, 'identity.json 没记下已用轮次')

  // 冷恢复：持久 session store 里会话还在，但新宿主进程的 agents/sessions 都没有它的活 runtime。
  const host2 = makeHost({ coldResume: true })
  host2.persisted.add(first.sessionId)
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  assert.equal(host2.agents.has(first.sessionId), false, '冷恢复 fixture 不该预先物化 runtime')
  assert.equal(host2.sessions.has(first.sessionId), false, '冷恢复 fixture 不该预先登记 runtime session')
  const c2 = await continuation(host2, file)
  const resumed = await c2.observe({ parent: parent2, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, '冷恢复')
  assert.equal(resumed.sessionId, first.sessionId, '冷恢复没有续接同一 child')
  assert.equal(resumed.turn, 2, '冷恢复后预算没有接着累计')
  assert.equal(resumed.fresh, false)
  assert.notEqual(resumed.output, first.output, '冷恢复拿到了旧 answer')
  assert.equal(host2.calls.start.length, 0, '冷恢复新建了 child（应当 sendMessage 冷续接同一 id）')
  assert.deepEqual(host2.calls.send, [first.sessionId], '冷恢复没有只发一次同一 childId 的续接')
  // 冷恢复物化后仍然走真实池权限核验：guard 已装、拒绝白名单外工具、llm/stream 拒绝带工具的请求。
  const cold = host2.agents.get(first.sessionId)
  assert.equal(typeof cold?.execGuard, 'function', '冷恢复物化后池没有装执行 guard')
  assert.notEqual(cold.execGuard({ name: 'read' }), undefined, '冷恢复后 guard 允许了白名单外工具')
  assert.throws(() => host2.emit('llm/stream', { sessionId: first.sessionId, tools: [{ name: 'read' }] }, () => { throw new Error('不该继续') }),
    /禁止的工具/, '冷恢复后 llm/stream 没有拒绝白名单外工具')
})

test('自定义 objectivePrefix：同专题跨 goal 仍同 child，park 后也恢复同一 child', async () => {
  const dir = tempDir()
  const prefix = '[观测]'
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, path.join(dir, IDENTITY), { objectivePrefix: prefix })
  const goalOf = (id, revision) => GOAL(id, revision, `${prefix} 专题：demo-topic。目标：甲`)
  const x = await c.observe({ parent, goal: goalOf('g1', 1), prompt: 'p' })
  assertCompleted(x, '自定义 prefix 首轮')
  const y = await c.observe({ parent, goal: goalOf('g2', 5), prompt: 'p' })
  assertCompleted(y, '自定义 prefix 跨 goal')
  assert.equal(y.sessionId, x.sessionId, '自定义 prefix 下同专题跨 goal 换了 child')
  assert.equal(y.turn, 2)
  assert.notEqual(y.output, x.output)
  assert.equal(continuationKey(goalOf('g2', 5), prefix), continuationKey(goalOf('g1', 1), prefix))
  const parked = await c.parkFor(goalOf('g1', 3))
  assert.equal(parked.parked, true)
  const z = await c.observe({ parent, goal: goalOf('g9', 1), prompt: 'p' })
  assertCompleted(z, '自定义 prefix park 后')
  assert.equal(z.sessionId, x.sessionId, '自定义 prefix park 后换了 child')
  assert.equal(z.turn, 3)
  // 默认 prefix 在这个实例里不匹配 ⇒ 按 goal id 建键（另一个 child），不污染专题键。
  const other = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(other, '默认 prefix 不匹配')
  assert.notEqual(other.sessionId, x.sessionId)
  assert.equal(continuationKey(GOAL('g1', 1, TOPIC_A), prefix), JSON.stringify(['goal-observer-goal', 'g1']))
  assert.equal(c.status().objectivePrefix, prefix, '诊断没有带上自定义 objectivePrefix')
})

test('R1 坏档/坏版本/坏形状/负预算/读失败 ⇒ fail-closed：0 新 start、0 覆盖（盘面逐字节不变）', async () => {
  const record = { childId: 'child-1', turns: 1, historyChars: 10, route: '{}', parentSessionId: 'p1', stopUnconfirmed: false }
  const variants = [
    ['坏 JSON', '{"version":1,"entries":{'],
    ['坏版本', JSON.stringify({ version: 99, entries: { [KEY_A]: record } })],
    ['entries 是数组', JSON.stringify({ version: 1, entries: [] })],
    ['entries 缺失', JSON.stringify({ version: 1 })],
    ['entries 是 null', JSON.stringify({ version: 1, entries: null })],
    ['record 不是对象', JSON.stringify({ version: 1, entries: { [KEY_A]: 'x' } })],
    ['record 缺 childId', JSON.stringify({ version: 1, entries: { [KEY_A]: { turns: 0 } } })],
    ['record childId 为空', JSON.stringify({ version: 1, entries: { [KEY_A]: { ...record, childId: '' } } })],
    ['turns 为负', JSON.stringify({ version: 1, entries: { [KEY_A]: { ...record, turns: -1 } } })],
    ['historyChars 为负', JSON.stringify({ version: 1, entries: { [KEY_A]: { ...record, historyChars: -5 } } })],
    ['parentSessionId 不是字符串', JSON.stringify({ version: 1, entries: { [KEY_A]: { ...record, parentSessionId: 42 } } })],
    ['record 是数组', JSON.stringify({ version: 1, entries: { [KEY_A]: [record] } })],
  ]
  for (const [label, text] of variants) {
    const dir = mkdtempSync(path.join(tmpdir(), 'obs-cont-'))
    try {
      const file = path.join(dir, IDENTITY)
      writeFileSync(file, text, 'utf8')
      const before = readFileSync(file)
      const { host, parent, c } = await seededHost(file)
      const out = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
      assert.equal(out.status, 'unavailable', `${label}: 没有 fail-closed（status=${out.status}）`)
      assert.equal(out.code, 'IDENTITY_UNAVAILABLE', `${label}: code=${out.code} ${out.error}`)
      assert.equal(host.calls.start.length, 0, `${label}: 坏档时仍新建了 child（换人）`)
      assert.equal(host.calls.send.length, 0, `${label}: 坏档时仍发了续接消息`)
      assert.equal(readFileSync(file).equals(before), true, `${label}: 坏档被覆盖了（0 overwrite 失败）`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  // 读失败（权限/文件类型类错误）：身份文件本身是目录 ⇒ EISDIR，一样 fail-closed。
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-cont-'))
  try {
    const file = path.join(dir, IDENTITY)
    mkdirSync(file)
    const { host, parent, c } = await seededHost(file)
    const out = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
    assert.equal(out.status, 'unavailable', '读失败没有 fail-closed')
    assert.equal(out.code, 'IDENTITY_UNAVAILABLE', `code=${out.code} ${out.error}`)
    assert.equal(host.calls.start.length, 0, '读失败时仍新建了 child')
    assert.equal(host.calls.send.length, 0, '读失败时仍发了续接消息')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('R1 首次缺件可建；读过之后文件消失 ⇒ fail-closed 0 start 不写回；恢复原文件后同一 child 续接', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '首次缺件')
  assert.equal(first.turn, 1)
  assert.equal(host.calls.start.length, 1)
  assert.equal(existsSync(file), true, '首次成功后没有产生身份文件')
  const saved = readFileSync(file)
  rmSync(file)
  const blocked = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assert.equal(blocked.status, 'unavailable', '读后消失被当成首次无文件')
  assert.equal(blocked.code, 'IDENTITY_UNAVAILABLE', `code=${blocked.code} ${blocked.error}`)
  assert.equal(host.calls.start.length, 1, '读后消失仍新建了 child')
  assert.equal(host.calls.send.length, 0, '读后消失仍发了续接消息')
  assert.equal(existsSync(file), false, '读后消失仍写回了盘面（0 overwrite 失败）')
  // 同路径另一个实例：同样不许把「读后消失」当首次无文件。
  const hostOther = makeHost()
  const parentOther = { id: 'p1' }
  hostOther.agents.set('p1', parentOther)
  const cOther = await continuation(hostOther, file)
  const blockedOther = await cOther.observe({ parent: parentOther, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assert.equal(blockedOther.status, 'unavailable')
  assert.equal(blockedOther.code, 'IDENTITY_UNAVAILABLE')
  assert.equal(hostOther.calls.start.length, 0, '新实例把读后消失当首次并新建了 child')
  // 恢复原文件（同一 childId）后：同一 child 续接，本轮真完成、预算接着累计。
  writeFileSync(file, saved)
  const resumed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, '恢复原文件后')
  assert.equal(resumed.sessionId, first.sessionId, '恢复原文件后没有续接同一 child')
  assert.equal(resumed.turn, 2, '恢复原文件后预算没有接着累计')
  assert.notEqual(resumed.output, first.output)
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.childId, first.sessionId)
  assert.equal(row.turns, 2, '恢复后的盘面没有记下真实轮次')
  assert.equal(row.stopUnconfirmed, false)
})

test('R2 停止未确认墓碑落盘（childId/已用预算/父身份/lastError）；reload 仍按墓碑恢复并 0 新 start', async () => {
  const dir = tempDir()
  const { file, first, failed } = await tombstoneFixture(dir)
  assert.equal(failed.dispose, 'unconfirmed', `池没有给出停止未确认结论：${failed.dispose} ${failed.error}`)
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.childId, first.sessionId, '墓碑丢了旧 childId')
  assert.equal(row.turns, 1, '墓碑丢了已用轮次预算')
  assert.equal(row.historyChars >= 1, true, '墓碑丢了历史预算')
  assert.equal(row.parentSessionId, 'p1', '墓碑丢了父身份')
  assert.ok(row.lastError && row.lastError.length, '墓碑没有 lastError')
  assert.equal(row.attempts >= 1, true, '墓碑没有 attempts')

  // reload：新宿主里旧 child 仍有活 runtime，但本会话无权精确停止（interrupt 仍失败）⇒ 0 新 start。
  const host2 = makeHost({ failInterrupt: true })
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  host2.seedChild(first.sessionId)
  const c2 = await continuation(host2, file)
  assert.equal(c2.pool.pendingStops.has(KEY_A), true, 'reload 没有按 stopUnconfirmed:true 恢复墓碑')
  assert.equal(c2.identity.entries[KEY_A]?.stopUnconfirmed, true, 'reload 的盘面身份不是墓碑')
  const held = await c2.observe({ parent: parent2, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(held.status, 'unavailable')
  assert.equal(held.code, 'UNCONFIRMED_STOP', `${held.code}: ${held.error}`)
  assert.equal(held.sessionId, first.sessionId)
  assert.equal(host2.calls.start.length, 0, '墓碑未清除时新建了 child（换人）')
  assert.equal(host2.calls.send.length, 0, '墓碑未清除时仍发了续接消息')
  const after = readIdentity(file).entries[KEY_A]
  assert.equal(after.stopUnconfirmed, true, 'hold 之后盘面墓碑被清掉了')
  assert.equal(after.childId, first.sessionId)
  assert.equal(after.turns, 1)
  assert.equal(after.lastError, row.lastError, 'hold 之后 lastError 被抹掉了')
})

test('R2 只有池 recover(宿主确凿 absent) 才清墓碑：清后仍先复用同一 childId 冷续接，不换人', async () => {
  const dir = tempDir()
  const { file, first } = await tombstoneFixture(dir)
  // 旧 child 两份运行时注册表都查不到（宿主权威 absent）；持久 session store 里会话仍在 ⇒ 可冷续接同一 id。
  const host3 = makeHost({ coldResume: true })
  const parent3 = { id: 'p1' }
  host3.agents.set('p1', parent3)
  host3.persisted.add(first.sessionId)
  assert.equal(host3.agents.has(first.sessionId), false)
  assert.equal(host3.sessions.has(first.sessionId), false)
  const c3 = await continuation(host3, file)
  assert.equal(c3.pool.pendingStops.has(KEY_A), true, 'reload 没有恢复墓碑（absent 清墓碑的判据失去前提）')
  const resumed = await c3.observe({ parent: parent3, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, 'absent 清墓碑后冷续接')
  assert.equal(resumed.sessionId, first.sessionId, '清墓碑后换了 child（应复用同一 childId）')
  assert.equal(resumed.turn, 2, '墓碑保留的预算没有接上')
  assert.equal(host3.calls.start.length, 0, 'absent 清墓碑后新建了 child')
  assert.deepEqual(host3.calls.send, [first.sessionId], 'absent 清墓碑后没有只续接同一 childId')
  assert.equal(c3.pool.pendingStops.has(KEY_A), false, '池 recover 后墓碑没有清')
  const after = readIdentity(file).entries[KEY_A]
  assert.equal(after.stopUnconfirmed, false, '盘面墓碑没有随池结论清除')
  assert.equal(after.childId, first.sessionId)
  assert.equal(after.turns, 2, '盘面没有记下续接后的真实轮次')
  assert.equal(after.lastError, undefined, '清墓碑后仍残留 lastError')
})

test('R3 真激活前落身份：startContinuable 被调用时盘面已有 childId/预算/父身份', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  let atStart = null
  const host = makeHost({ onStart: (childId) => { atStart = { childId, doc: existsSync(file) ? readIdentity(file) : null } } })
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const out = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(out, '首轮')
  assert.ok(atStart, '没有观察到真激活点')
  assert.equal(atStart.childId, out.sessionId)
  const row = atStart.doc.entries[KEY_A]
  assert.ok(row, '真激活前盘面没有该 key 的身份')
  assert.equal(row.childId, out.sessionId, '真激活前盘面没有 childId（等完成才落盘）')
  assert.equal(row.turns, 0)
  assert.equal(row.parentSessionId, 'p1', '真激活前盘面没有父身份')
  assert.equal(row.route, '{}')
  assert.equal(row.stopUnconfirmed, false)
  assert.equal(out.persisted, true, `完成后落盘失败：${out.persistError}`)
  const diag = c.status()
  assert.equal(diag.identity.status, 'ok', `诊断状态不对：${JSON.stringify(diag.identity)}`)
  assert.equal(diag.objectivePrefix, '[观察者]')
  assert.equal(diag.entries.includes(KEY_A), true, '诊断里看不到在案 key')
  assert.equal(diag.lastPersist.persisted, true)
})

test('R3 首次无档 + 临时写失败 ⇒ unavailable、0 新 start、不产生身份文件；修复后正常建 child', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  mkdirSync(`${file}.tmp`)
  const { host, parent, c } = await seededHost(file)
  const failed = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'IDENTITY_WRITE_FAILED', `${failed.code}: ${failed.error}`)
  assert.equal(failed.persisted, false)
  assert.equal(failed.dispose, 'dropped', `neverStarted 的身份应按池真实结论 dropped，实际 ${failed.dispose}`)
  assert.equal(host.calls.start.length, 0, '写盘失败前仍启动了 child')
  assert.equal(host.calls.send.length, 0)
  assert.equal(existsSync(file), false, '写盘失败却产生了身份文件')
  assert.match(failed.error, /EISDIR|is a directory|目录/i, `原始写盘错误被掩盖：${failed.error}`)
  assert.equal(/已发停止信号/.test(failed.error), false, '原始写盘错误被二次 persist 的池错误掩盖了')
  rmSync(`${file}.tmp`, { recursive: true, force: true })
  const ok = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assertCompleted(ok, '修复后首轮')
  assert.equal(ok.turn, 1)
  assert.equal(host.calls.start.length, 1, '修复后仍没有真正启动 child')
  assert.equal(readIdentity(file).entries[KEY_A].childId, ok.sessionId)
})

test('R3 已有身份 + 写失败 ⇒ 原档不变、旧 child 不停、0 新 start；修复后同一 child 续接', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '首轮')
  const before = readFileSync(file)
  const startsBefore = host.calls.start.length
  const sendsBefore = host.calls.send.length
  mkdirSync(`${file}.tmp`)
  const failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'IDENTITY_WRITE_FAILED', `${failed.code}: ${failed.error}`)
  assert.equal(failed.persisted, false)
  assert.equal(failed.dispose, 'kept')
  assert.equal(failed.sessionId, first.sessionId)
  assert.equal(readFileSync(file).equals(before), true, '写失败把旧档覆盖了')
  assert.equal(host.calls.start.length, startsBefore, '写失败时又新建了 child')
  assert.equal(host.calls.send.length, sendsBefore, '写失败时仍发起了本轮（真激活没被拦住）')
  assert.equal(host.calls.interrupts, 0, '写失败把旧 child 停掉了')
  assert.equal(host.agents.has(first.sessionId), true, '写失败后旧 child 不见了')
  assert.match(failed.error, /EISDIR|is a directory|目录/i, `原始写盘错误被掩盖：${failed.error}`)
  rmSync(`${file}.tmp`, { recursive: true, force: true })
  const resumed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, '修复后续接')
  assert.equal(resumed.sessionId, first.sessionId, '写失败修复后换了 child')
  assert.equal(resumed.turn, 2)
  assert.equal(readIdentity(file).entries[KEY_A].turns, 2)
})

test('dispose() 先快照再按池真实结论落盘：confirmed 同 childId 可冷恢复，unconfirmed 保墓碑', async () => {
  // confirmed 分支：正常卸载 ⇒ 同一 childId 保留为非墓碑身份，重载后仍能冷恢复同一 child。
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, 'dispose 前')
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'ok', `dispose 落盘失败：${settled.persistError}`)
  assert.deepEqual((settled.confirmed ?? []).map((item) => item.childId), [first.sessionId], 'dispose 没交回 confirmed 结论')
  const confirmedRow = readIdentity(file).entries[KEY_A]
  assert.equal(confirmedRow?.childId, first.sessionId, 'dispose 丢了 confirmed 的 childId')
  assert.equal(confirmedRow?.stopUnconfirmed, false, 'dispose 把已确认停止写成了墓碑')
  assert.equal(confirmedRow?.turns, 1, 'dispose 丢了已用轮次预算')

  const host2 = makeHost({ coldResume: true })
  host2.persisted.add(first.sessionId)
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  const c2 = await continuation(host2, file)
  const resumed = await c2.observe({ parent: parent2, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, 'dispose 后冷恢复')
  assert.equal(resumed.sessionId, first.sessionId, 'dispose 后冷恢复换了 child')
  assert.equal(resumed.turn, 2, 'dispose 后预算没有接着累计')
  assert.equal(host2.calls.start.length, 0, 'dispose 后冷恢复新建了 child')

  // unconfirmed 分支：停止未确认时卸载 ⇒ 墓碑原样保留（旧 childId/预算/父身份/lastError），不当成已确认停止。
  const dir2 = tempDir()
  const fixture = await tombstoneFixture(dir2)
  const settled2 = await fixture.c.dispose()
  assert.equal(settled2.persisted, 'ok', `dispose 落盘失败：${settled2.persistError}`)
  assert.equal((settled2.confirmed ?? []).length, 0, '未确认的停止被当成 confirmed')
  assert.equal((settled2.unconfirmed ?? []).length, 1, 'dispose 没交回 unconfirmed 记录')
  assert.equal(settled2.unconfirmed[0].childId, fixture.first.sessionId)
  const row = readIdentity(fixture.file).entries[KEY_A]
  assert.equal(row?.childId, fixture.first.sessionId, 'unconfirmed dispose 丢了旧 childId')
  assert.equal(row?.stopUnconfirmed, true, 'unconfirmed dispose 把墓碑清掉了')
  assert.equal(row?.turns, 1, 'unconfirmed dispose 丢了已用轮次预算')
  assert.equal(row?.parentSessionId, 'p1', 'unconfirmed dispose 丢了父身份')
  assert.equal(row?.lastError, settled2.unconfirmed[0].lastError, 'unconfirmed dispose 丢了 lastError')
})

test('dispose() 落盘失败实报 failed，但 confirmed/unconfirmed 结论与旧档都不抹', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, 'dispose 前')
  const before = readFileSync(file)
  mkdirSync(`${file}.tmp`)
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'failed', '落盘失败却报成了成功')
  assert.ok(settled.persistError, '落盘失败没有实报原因')
  assert.match(settled.persistError, /EISDIR|is a directory|目录/i, `没有实报原始写盘错误：${settled.persistError}`)
  assert.deepEqual((settled.confirmed ?? []).map((item) => item.childId), [first.sessionId], '落盘失败时没有如实交回 confirmed')
  assert.equal(readFileSync(file).equals(before), true, 'dispose 落盘失败把旧档覆盖了')
  // 旧档仍是同一 child 的可冷恢复身份。
  rmSync(`${file}.tmp`, { recursive: true, force: true })
  const host2 = makeHost({ coldResume: true })
  host2.persisted.add(first.sessionId)
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  const c2 = await continuation(host2, file)
  const resumed = await c2.observe({ parent: parent2, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, 'dispose 失败后按旧档冷恢复')
  assert.equal(resumed.sessionId, first.sessionId)
  assert.equal(resumed.turn, 2)
})

test('R4 确凿停止后首轮不再误挡：池 recover 确认旧 child 已停 ⇒ 同轮真 start 新 child 并 completed（无多余坏一轮）', async () => {
  const dir = tempDir()
  const { file, host, parent, c, first } = await tombstoneFixture(dir)
  const startsBefore = host.calls.start.length
  const sendsBefore = host.calls.send.length
  // 停止确认真的能成功：flags 恢复，父仍是同一个精确活实例 ⇒ 真实 interrupt+drain confirmed。
  host.flags.failTurn = false
  host.flags.failInterrupt = false
  const resumed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, '确凿停止后的首轮')
  assert.equal(resumed.turn, 1)
  assert.notEqual(resumed.sessionId, first.sessionId, '旧 child 已确凿停止后仍被复用（没有换代）')
  assert.notEqual(resumed.output, first.output, '本轮拿到了旧 answer')
  assert.equal(host.calls.start.length, startsBefore + 1, '确凿停止后没有真 start 新 child（被误挡成 0 start）')
  assert.equal(host.calls.send.length, sendsBefore, '确凿停止后不该再给旧 child 发续接消息')
  assert.equal(host.calls.interrupts, 2, '停止确认没有真实 interrupt（失败轮 1 次 + 确认 1 次）')
  assert.equal(host.calls.drains, 2, '停止确认没有真实 drain')
  const rowB = readIdentity(file).entries[KEY_A]
  assert.equal(rowB?.childId, resumed.sessionId, '盘面没有换成新 child 的真实身份')
  assert.equal(rowB?.stopUnconfirmed, false, '换代后盘面仍残留墓碑')
  assert.equal(rowB?.turns, 1)
  assert.equal(rowB?.parentSessionId, 'p1', '换代后丢了父身份')
  const diag = c.status()
  assert.equal(diag.pendingStops.length, 0, '换代后池里还有墓碑')
  assert.equal(diag.confirmedHistory.some((item) => item.key === KEY_A && item.childId === first.sessionId), true,
    '诊断里没有 (key, 旧 childId) 的确凿停止证据')
  // 同一新 child 的下一轮：续接同一 child、预算累计、不是旧 answer。
  const next = await c.observe({ parent, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p' })
  assertCompleted(next, '换代后第二轮')
  assert.equal(next.sessionId, resumed.sessionId, '换代后第二轮又换了 child')
  assert.equal(next.turn, 2, '换代后预算没有累计')
  assert.notEqual(next.output, resumed.output)
  assert.equal(host.calls.start.length, startsBefore + 1, '换代后第二轮又新 start 了 child')
})

test('R4 负例：确认过旧 child 也不许抹当前盘面的 foreign child 墓碑（0 新 start、盘面逐字节不动）', async () => {
  const dir = tempDir()
  const { file, host, parent, c, first } = await tombstoneFixture(dir)
  // 另一实例在本轮 drain 之后把盘面换成 foreign child 的墓碑（本轮读盘前才出现）。
  const foreign = JSON.stringify({
    version: 1,
    entries: {
      [KEY_A]: {
        childId: 'foreign-child-c', turns: 7, historyChars: 99, route: '{}', parentSessionId: 'px',
        stopUnconfirmed: true, lastError: '别的实例的墓碑', unconfirmedAt: '2026-01-01T00:00:00.000Z', attempts: 3, parentId: 'px',
      },
    },
  }, null, 2)
  let wrote = 0
  host.flags.onDrain = () => {
    if (wrote++) return
    writeFileSync(file, foreign, 'utf8')
  }
  host.flags.failTurn = false
  host.flags.failInterrupt = false
  const startsBefore = host.calls.start.length
  const sendsBefore = host.calls.send.length
  const blocked = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(blocked.status, 'unavailable')
  assert.equal(blocked.code, 'IDENTITY_WRITE_FAILED', `${blocked.code}: ${blocked.error}`)
  assert.equal(blocked.dispose, 'dropped', '新 child 未物化却不是按 dropped 丢弃')
  assert.equal(blocked.persisted, false)
  assert.match(blocked.error, /foreign-child-c/, `拒绝原因没有点名 foreign childId：${blocked.error}`)
  assert.equal(host.calls.start.length, startsBefore, 'foreign 墓碑下仍新 start 了 child')
  assert.equal(host.calls.send.length, sendsBefore)
  assert.equal(readFileSync(file, 'utf8'), foreign, 'foreign 墓碑被覆盖了')
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.childId, 'foreign-child-c', 'foreign 墓碑的 childId 被改了')
  assert.equal(row.turns, 7, 'foreign 墓碑的预算被改了')
  assert.equal(row.stopUnconfirmed, true, 'foreign 墓碑被清掉了')
  // 本轮之前确实确认过旧 child（证据存在）；仍然没有授权清 foreign 墓碑。
  assert.equal(c.status().confirmedHistory.some((item) => item.key === KEY_A && item.childId === first.sessionId), true,
    '没有拿到旧 child 的确凿停止证据（负例前提不成立）')
})

test('R4 确凿停止后写盘失败不抹身份：旧档保留，下一轮按旧 childId 冷续接（turn 连续）', async () => {
  const dir = tempDir()
  const host = makeHost({ coldResume: true, drainDisposes: true })
  const { file, first, c, parent } = await tombstoneFixture(dir, host)
  host.persisted.add(first.sessionId) // 持久 session store：runtime 被原生 drain 清掉后仍可冷续接
  const before = readFileSync(file)
  mkdirSync(`${file}.tmp`)
  host.flags.failTurn = false
  host.flags.failInterrupt = false
  const startsBefore = host.calls.start.length
  const failed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'IDENTITY_WRITE_FAILED', `${failed.code}: ${failed.error}`)
  assert.equal(failed.persisted, false)
  assert.equal(readFileSync(file).equals(before), true, '确凿停止 + 写失败把旧身份抹了')
  assert.equal(host.calls.start.length, startsBefore, '写失败时仍启动了新 child')
  assert.equal(host.agents.has(first.sessionId), false, '原生 drain 契约下旧 child 的 runtime 应已清')
  rmSync(`${file}.tmp`, { recursive: true, force: true })
  const resumed = await c.observe({ parent, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, '确凿停止 + 写失败后的冷恢复')
  assert.equal(resumed.sessionId, first.sessionId, '冷恢复没有复用旧 childId（身份被抹了）')
  assert.equal(resumed.turn, 2, '冷恢复后预算没有接着累计')
  assert.equal(host.calls.start.length, startsBefore, '冷恢复不该新 start')
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row?.childId, first.sessionId)
  assert.equal(row?.stopUnconfirmed, false, '冷恢复后盘面仍残留墓碑')
  assert.equal(row?.turns, 2)
})

test('R4 边界：宿主不支持冷恢复时，确凿停止后身份会在失败轮被按结论清掉，下一轮新建 child（预算从 0，不永久卡）', async () => {
  const dir = tempDir()
  const host = makeHost({ drainDisposes: true }) // 不打开 coldResume：持久 store 不可冷续接
  const { file, first, c, parent } = await tombstoneFixture(dir, host)
  const before = readFileSync(file)
  mkdirSync(`${file}.tmp`)
  host.flags.failTurn = false
  host.flags.failInterrupt = false
  const failedWrite = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(failedWrite.code, 'IDENTITY_WRITE_FAILED')
  assert.equal(readFileSync(file).equals(before), true)
  rmSync(`${file}.tmp`, { recursive: true, force: true })
  // 下一轮：池按确凿 absent 清墓碑并复用同一 childId，但宿主不支持冷恢复 ⇒ sendMessage 失败、身份被池清掉。
  const lost = await c.observe({ parent, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p' })
  assert.equal(lost.status, 'unavailable', '冷恢复不支持的边界行为变了（这里应如实失败）')
  assert.equal(lost.sessionId, first.sessionId, '失败轮应仍指向被复用的旧 childId')
  assert.equal(readIdentity(file).entries[KEY_A], undefined, '边界：确凿停止 + 冷恢复不支持时池会清掉该身份')
  // 再下一轮：真的新建 child（不是永久卡），预算从 0 开始（边界代价，不声称成功恢复）。
  const fresh = await c.observe({ parent, goal: GOAL('g1', 5, TOPIC_A), prompt: 'p' })
  assertCompleted(fresh, '冷恢复不支持时的下一轮')
  assert.notEqual(fresh.sessionId, first.sessionId)
  assert.equal(fresh.turn, 1)
  assert.equal(host.calls.start.length, 2)
})

// ── 严格入口（提问转交）：只许用已在案的精确同一个 child ─────────────────────────────────────
// 边界（如实，⛔ 不外推）：本入口只保证**真激活之前**不探恢复、不清墓碑、不 attach/retire、不换人、不新建；
// 真激活之后若本轮失败/超时/取消，池的既有收尾（interrupt+drain / 墓碑 / 退役）照旧执行 ——
// 那一段「失败后原观察者是否还能保持」本轮**未解决**（不加第二套状态机、不冒充 hold），后续普通轮按池逻辑处理。
// 默认 observe 路径（不做严格约束的普通轮）行为一字不变。
function sideEffectsOf(host) {
  return { start: host.calls.start.length, send: host.calls.send.length, interrupts: host.calls.interrupts, drains: host.calls.drains }
}

function assertNoSideEffects(host, before, label) {
  assert.equal(host.calls.start.length, before.start, `${label}：新 start 了 child`)
  assert.equal(host.calls.send.length, before.send, `${label}：发了续接消息`)
  assert.equal(host.calls.interrupts, before.interrupts, `${label}：interrupt 了 child`)
  assert.equal(host.calls.drains, before.drains, `${label}：drain 了 child`)
}

test('严格入口：只续接已在案的精确同一个 child（同父会话换实例可收养；默认路径不变）', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const host = makeHost({ coldResume: true })
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '普通首轮')
  assert.equal(first.turn, 1)
  // 同一主会话换一个新的 agent 实例（session id 不变）：按既有同父判据收养，不换 child。
  const parent2 = { id: 'p1' }
  host.agents.set('p1', parent2)
  const strict = await c.observe({ parent: parent2, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assertCompleted(strict, '严格续接')
  assert.equal(strict.sessionId, first.sessionId, '严格入口换了 child')
  assert.equal(strict.turn, 2)
  assert.notEqual(strict.output, first.output, '严格入口拿到了旧 answer')
  assert.equal(strict.existingOnly?.protection, 'existing-child-only')
  assert.equal(strict.existingOnly?.runFailure, '')
  assert.equal(c.pool.entries.get(KEY_A)?.parent, parent2, '没有按同父会话收养新实例')
  // 显式安全停机仍可执行（confirmed 同 childId 保留为可冷恢复）。
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'ok', `dispose 落盘失败：${settled.persistError}`)
  assert.deepEqual((settled.confirmed ?? []).map((item) => item.childId), [first.sessionId])
  // 构造级 existingOnly：没有精确 childId 一律拒（⛔ 不误放开成无约束的普通轮）。
  const host2 = makeHost({ coldResume: true })
  host2.persisted.add(first.sessionId)
  const parent3 = { id: 'p1' }
  host2.agents.set('p1', parent3)
  const c2 = await continuation(host2, file, { existingOnly: true })
  const before = sideEffectsOf(host2)
  const missing = await c2.observe({ parent: parent3, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(missing.status, 'unavailable')
  assert.equal(missing.code, 'NO_EXISTING_CHILD')
  assert.equal(missing.reason, 'missing-required-childId')
  assertNoSideEffects(host2, before, 'existingOnly 缺 childId')
  const ok = await c2.observe({ parent: parent3, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p', requireExistingSessionId: first.sessionId })
  assertCompleted(ok, 'existingOnly 精确续接')
  assert.equal(ok.sessionId, first.sessionId)
  assert.equal(ok.turn, 3)
})

test('严格入口：childId 缺失/不一致/无在案条目/错父会话/route/预算/未物化 ⇒ 明确拒绝且 0 start/send/stop，盘面不动', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  const bytes = readFileSync(file)
  const before = sideEffectsOf(host)
  const strict = (extra = {}) => c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, ...extra })
  const reject = async (label, extra, code, reason) => {
    const out = await strict(extra)
    assert.equal(out.status, 'unavailable', `${label}: status=${out.status}`)
    assert.equal(out.code, code, `${label}: code=${out.code} ${out.error}`)
    assert.equal(out.reason, reason, `${label}: reason=${out.reason}`)
    assert.equal(out.persisted, false, `${label}: 拒绝时不应写盘`)
    assertNoSideEffects(host, before, label)
    assert.equal(readFileSync(file).equals(bytes), true, `${label}: 盘面被改了`)
  }
  await reject('childId 缺失', { requireExistingSessionId: '' }, 'NO_EXISTING_CHILD', 'missing-required-childId')
  await reject('childId 不一致', { requireExistingSessionId: 'child-not-here' }, 'NO_EXISTING_CHILD', 'child-mismatch')
  const pX = { id: 'pX' }
  host.agents.set('pX', pX)
  await reject('父会话不一致', { parent: pX, requireExistingSessionId: first.sessionId }, 'NO_REPLACEMENT', 'parent-session-mismatch')
  await reject('route 需换代', { requireExistingSessionId: first.sessionId, agentOptions: { provider: 'other', model: 'm' } }, 'NO_REPLACEMENT', 'route-mismatch')
  const entry = c.pool.entries.get(KEY_A)
  entry.neverStarted = true
  await reject('未物化身份', { requireExistingSessionId: first.sessionId }, 'NO_EXISTING_CHILD', 'child-not-materialized')
  entry.neverStarted = false
  // 池里没有任何在案条目 ⇒ 不新建、不写身份文件。
  const dir2 = tempDir()
  const file2 = path.join(dir2, IDENTITY)
  const host2 = makeHost()
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  const c2 = await continuation(host2, file2)
  const before2 = sideEffectsOf(host2)
  const missing = await c2.observe({ parent: parent2, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: 'child-x' })
  assert.equal(missing.code, 'NO_EXISTING_CHILD')
  assert.equal(missing.reason, 'no-existing-child')
  assertNoSideEffects(host2, before2, '无在案条目')
  assert.equal(existsSync(file2), false, '无在案条目却写了身份文件（新建随机 childId）')
  // 预算到线会触发换代 ⇒ 严格入口直接拒，不 start/send/stop。
  const dir3 = tempDir()
  const file3 = path.join(dir3, IDENTITY)
  const host3 = makeHost()
  const parent3 = { id: 'p1' }
  host3.agents.set('p1', parent3)
  const c3 = await continuation(host3, file3, { maxTurns: 1 })
  const first3 = await c3.observe({ parent: parent3, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first3)
  const before3 = sideEffectsOf(host3)
  const budget = await c3.observe({ parent: parent3, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first3.sessionId })
  assert.equal(budget.code, 'NO_REPLACEMENT')
  assert.equal(budget.reason, 'budget-exhausted')
  assertNoSideEffects(host3, before3, '预算到线')
})

test('严格入口：有停止未确认墓碑时直接 hold（不探恢复/不清墓碑/不换人），dispose 仍可显式安全停机', async () => {
  const dir = tempDir()
  const { file, host, parent, c, first } = await tombstoneFixture(dir)
  const bytes = readFileSync(file)
  const before = sideEffectsOf(host)
  const held = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assert.equal(held.status, 'unavailable')
  assert.equal(held.code, 'UNCONFIRMED_STOP', `${held.code}: ${held.error}`)
  assert.equal(held.sessionId, first.sessionId)
  assert.equal(held.persisted, false)
  assertNoSideEffects(host, before, '墓碑 hold')
  assert.equal(readFileSync(file).equals(bytes), true, 'hold 时清/改了墓碑')
  assert.equal(c.pool.pendingStops.has(KEY_A), true, 'hold 时把池墓碑清了')
  // 边界：本入口只保证本轮不探/不清；后续普通轮按池逻辑处理，不在本修复范围（不冒充长期 hold）。
  // 显式安全停机（卸载）仍可执行，并按池真实结论保留墓碑。
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'ok', `dispose 落盘失败：${settled.persistError}`)
  assert.equal((settled.confirmed ?? []).length, 0, '未确认的停止被算成 confirmed')
  assert.equal(settled.unconfirmed?.[0]?.childId, first.sessionId)
  assert.equal(readIdentity(file).entries[KEY_A].stopUnconfirmed, true)
})

test('严格入口：原观察者 busy 时明确返回 busy（排队另做），不 retire、不换人、不新建', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  host.flags.holdIdle = true
  const inFlight = c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p' })
  for (let i = 0; i < 50 && c.pool.entries.get(KEY_A)?.busy !== true; i++) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(c.pool.entries.get(KEY_A)?.busy, true, '没有进入 busy 状态')
  const bytes = readFileSync(file)
  const before = sideEffectsOf(host)
  let done
  try {
    const busy = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
    assert.equal(busy.status, 'busy', `busy 却返回 ${busy.status}/${busy.code}`)
    assert.equal(busy.code, 'CONTINUATION_BUSY')
    assertNoSideEffects(host, before, 'busy')
    assert.equal(readFileSync(file).equals(bytes), true, 'busy 时改写了身份')
  } finally {
    // 断言失败也必须放行进行中的那一轮，否则池的默认 600s 计时器会吊住测试进程。
    host.releaseIdle()
    done = await inFlight.catch((error) => ({ status: 'unavailable', error: String(error) }))
  }
  assertCompleted(done, '进行中的普通轮')
  assert.equal(done.sessionId, first.sessionId)
  const strict = await c.observe({ parent, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assertCompleted(strict, 'busy 过后严格续接')
  assert.equal(strict.sessionId, first.sessionId)
  assert.equal(strict.turn, 3)
})

test('严格入口运行失败（已发送）：保留持久 hold、不退役不换人；后续严格/普通都 hold', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '失败前的普通轮')
  host.flags.failTurn = true
  host.flags.failInterrupt = true
  const before = sideEffectsOf(host)
  const failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'DELIVERY_UNKNOWN', `${failed.code}: ${failed.error}`)
  assert.equal(failed.dispose, 'kept')
  assert.equal(failed.deliveryHold, 'held')
  assert.equal(host.calls.interrupts, before.interrupts, '已发送不明失败却 interrupt 了旧 child（旧收尾不应再执行）')
  assert.equal(host.calls.drains, before.drains, '已发送不明失败却 drain 了旧 child')
  assert.equal(host.calls.start.length, before.start, '失败时新建了 child')
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.held, true, 'hold 没有落盘')
  assert.equal(row.stopUnconfirmed, false, '把 hold 写成了停止未确认（语义混了）')
  assert.equal(row.childId, first.sessionId)
  assert.equal(row.turns, 2, '已发送失败没有预留轮')
  const before2 = sideEffectsOf(host)
  const held = await c.observe({ parent, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assert.equal(held.code, 'DELIVERY_UNKNOWN', `${held.code}: ${held.error}`)
  assertNoSideEffects(host, before2, '失败后的严格轮')
  const ordinary = await c.observe({ parent, goal: GOAL('g1', 5, TOPIC_A), prompt: 'p' })
  assert.equal(ordinary.code, 'DELIVERY_UNKNOWN', `${ordinary.code}: ${ordinary.error}`)
  assertNoSideEffects(host, before2, '失败后的普通轮')
  assert.equal(c.status().pendingStops.length, 0, 'hold 不是 pendingStops（不能被普通 recover 探掉）')
  assert.equal(c.status().heldKeys.includes(KEY_A), true)
  // child 仍 live/unknown：显式 repair 也只能 hold，不 interrupt/drain（interrupt 只取消当前 turn，不是结束证据）。
  const liveRepair = await c.pool.recover(KEY_A, { parent, deliveryUnknown: true })
  assert.equal(liveRepair.status, 'hold', JSON.stringify(liveRepair))
  assertNoSideEffects(host, before2, 'live repair')
})

test('严格入口运行失败（已发送）：即使宿主本可停也不停；只有显式 repair(absent) 解除并复用同一 child、预算不减', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const host = makeHost({ coldResume: true })
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  host.persisted.add(first.sessionId)
  host.flags.failTurn = true
  const before = sideEffectsOf(host)
  const second = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assert.equal(second.code, 'DELIVERY_UNKNOWN', `${second.code}: ${second.error}`)
  assert.equal(host.calls.interrupts, before.interrupts, '已发送失败仍按旧收尾 interrupt 了')
  assert.equal(host.calls.drains, before.drains, '已发送失败仍按旧收尾 drain 了')
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.held, true)
  assert.equal(row.turns, 2)
  // 宿主双注册表都没有该 child（持久 store 保留）⇒ 显式 repair 解除，同 childId、预算不减。
  host.agents.delete(first.sessionId)
  host.sessions.delete(first.sessionId)
  const repair = await c.pool.recover(KEY_A, { parent, deliveryUnknown: true })
  assert.equal(repair.status, 'recovered', JSON.stringify(repair))
  assert.equal(repair.childId, first.sessionId)
  assert.equal(repair.action, 'confirmed-absent-delivery')
  host.flags.failTurn = false
  const resumed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(resumed, 'repair 后的普通轮')
  assert.equal(resumed.sessionId, first.sessionId, 'repair 换了 child')
  assert.equal(resumed.turn, 3, 'repair 后预算被回退或多计')
  assert.equal(host.calls.start.length, 1)
})

test('严格入口：已交付后的超时 ⇒ 持久 hold（0 interrupt/drain）；beforeTurn 期间取消（未交付）⇒ 撤回预留、不 retire', async () => {
  // 超时：已真正 send 给旧 child，定时器中止 ⇒ 不 retire，保留 hold 与预留轮。
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const host = makeHost()
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  host.flags.holdIdle = true
  const before = sideEffectsOf(host)
  const timedOut = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId, timeoutMs: 20 })
  assert.equal(timedOut.status, 'unavailable')
  assert.equal(timedOut.code, 'DELIVERY_UNKNOWN', `${timedOut.code}: ${timedOut.error}`)
  assert.equal(timedOut.dispose, 'kept')
  assert.equal(timedOut.deliveryHold, 'held')
  assert.equal(host.calls.interrupts, before.interrupts)
  assert.equal(host.calls.drains, before.drains)
  assert.equal(readIdentity(file).entries[KEY_A]?.held, true)
  // 取消：observe 返回前 entry.busy 已置位，这里的 abort 落在 beforeTurn 之后、delivery 之前
  // ⇒ 属于「真激活前失败」：保留原身份、不 retire、0 interrupt/drain，同一 child 仍可严格续接。
  const dir2 = tempDir()
  const file2 = path.join(dir2, IDENTITY)
  const host2 = makeHost()
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  const c2 = await continuation(host2, file2)
  const first2 = await c2.observe({ parent: parent2, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first2)
  host2.flags.holdIdle = true
  const controller = new AbortController()
  const before2 = sideEffectsOf(host2)
  const pending = c2.observe({ parent: parent2, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first2.sessionId, signal: controller.signal })
  for (let i = 0; i < 50 && c2.pool.entries.get(KEY_A)?.busy !== true; i++) await new Promise((resolve) => setImmediate(resolve))
  controller.abort(new Error('用户取消'))
  const cancelled = await pending
  assert.equal(cancelled.status, 'unavailable')
  assert.equal(cancelled.code, 'PRE_DELIVERY_FAILED', `${cancelled.code}: ${cancelled.error}`)
  assert.equal(cancelled.reason, 'pre-delivery-failed')
  assert.equal(cancelled.dispose, 'kept')
  assertNoSideEffects(host2, before2, 'beforeTurn 期间取消')
  const row = readIdentity(file2).entries[KEY_A]
  assert.equal(row?.childId, first2.sessionId, '取消把身份抹了')
  assert.equal(row?.stopUnconfirmed, false)
  host2.releaseIdle()
  const resumed = await c2.observe({ parent: parent2, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first2.sessionId })
  assertCompleted(resumed, '取消后的严格续接')
  assert.equal(resumed.sessionId, first2.sessionId, '取消把旧 child 换了')
  assert.equal(resumed.turn, 2)
})

test('严格入口：首次写盘成功后、beforeTurn 第二次写盘失败 ⇒ 不 retire 旧 child、0 start/send/stop、身份/预算/盘面不变', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '写失败前的普通轮')
  const bytes = readFileSync(file)
  const before = sideEffectsOf(host)
  // 在「第一次 persist 已成功、pool.run 还没走到 beforeTurn」之间制造一次真实的临时写失败：
  // 把 `${file}.tmp` 变成目录，wrapper 的 beforeTurn persist 会真实抛 EISDIR（不是 mock persist）。
  const originalRun = c.pool.run
  c.pool.run = async (options) => {
    mkdirSync(`${file}.tmp`)
    return originalRun(options)
  }
  let failed
  try {
    failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  } finally {
    c.pool.run = originalRun
    rmSync(`${file}.tmp`, { recursive: true, force: true })
  }
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'IDENTITY_WRITE_FAILED', `${failed.code}: ${failed.error}`)
  assert.equal(failed.dispose, 'kept', '真激活前写失败却把旧 child 退役了')
  assert.equal(failed.sessionId, first.sessionId)
  assertNoSideEffects(host, before, 'beforeTurn 第二次写失败')
  const entry = c.pool.entries.get(KEY_A)
  assert.equal(entry?.id, first.sessionId, '旧条目被丢了')
  assert.equal(entry?.turns, 1, '预算被改')
  assert.equal(entry?.busy, false, 'busy 没清')
  assert.equal(readFileSync(file).equals(bytes), true, '盘面字节变了')
  // 卸载/显式 dispose 仍可真正停 child（不被 pre-delivery guard 屏蔽）。
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'ok', `dispose 落盘失败：${settled.persistError}`)
  assert.deepEqual((settled.confirmed ?? []).map((item) => item.childId), [first.sessionId])
  assert.equal(host.calls.interrupts, 1, 'dispose 没有真正 stop')
  assert.equal(host.calls.drains, 1)
})

test('严格入口：beforeTurn 期间取消、尚未 send ⇒ 不 retire 旧 child；同一 child 仍可严格续接', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, '取消前的普通轮')
  const bytes = readFileSync(file)
  const before = sideEffectsOf(host)
  const originalRun = c.pool.run
  const controller = new AbortController()
  c.pool.run = async (options) => originalRun({
    ...options,
    signal: controller.signal,
    // 真 beforeTurn（含真实 persist）跑完后、delivery 之前取消。
    beforeTurn: (...args) => {
      options.beforeTurn?.(...args)
      controller.abort(new Error('用户取消'))
    },
  })
  let cancelled
  try {
    cancelled = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  } finally {
    c.pool.run = originalRun
  }
  assert.equal(cancelled.status, 'unavailable')
  assert.equal(cancelled.code, 'PRE_DELIVERY_FAILED', `${cancelled.code}: ${cancelled.error}`)
  assert.equal(cancelled.dispose, 'kept', '真激活前取消却把旧 child 退役了')
  assert.equal(cancelled.sessionId, first.sessionId)
  assertNoSideEffects(host, before, 'beforeTurn 取消')
  assert.equal(c.pool.entries.get(KEY_A)?.id, first.sessionId)
  assert.equal(c.pool.entries.get(KEY_A)?.turns, 1)
  assert.equal(c.pool.entries.get(KEY_A)?.busy, false)
  assert.equal(readFileSync(file).equals(bytes), true, '盘面字节变了')
  const resumed = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assertCompleted(resumed, '取消后的严格续接')
  assert.equal(resumed.sessionId, first.sessionId, '取消把旧 child 换了')
  assert.equal(resumed.turn, 2)
})

test('严格入口：已发送后失败 ⇒ 持久 hold（v2+预留轮），后续普通轮不得恢复/停旧/换人', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const host = makeHost({ coldResume: true })
  const parent = { id: 'p1' }
  host.agents.set('p1', parent)
  const c = await continuation(host, file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first, 'hold 前的普通轮')
  const oldChars = readIdentity(file).entries[KEY_A].historyChars
  host.persisted.add(first.sessionId)
  let diskAtSend = ''
  host.flags.onSend = () => { diskAtSend = readFileSync(file, 'utf8') }
  host.flags.failTurn = true
  const before = sideEffectsOf(host)
  const failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assert.equal(failed.status, 'unavailable')
  assert.equal(failed.code, 'DELIVERY_UNKNOWN', `${failed.code}: ${failed.error}`)
  assert.equal(failed.dispose, 'kept')
  assert.equal(host.calls.interrupts, before.interrupts, '已发送不明失败却 interrupt 了旧 child')
  assert.equal(host.calls.drains, before.drains, '已发送不明失败却 drain 了旧 child')
  assert.equal(host.calls.start.length, before.start, '已发送不明失败却新 start')
  assert.equal(readIdentity(file).entries[KEY_A]?.historyChars, oldChars + 1, '已尝试的 prompt 没有计入历史预算')
  const atSend = JSON.parse(diskAtSend)
  assert.equal(atSend.version, 2, '发送时盘面不是 v2（旧 loader 会忽略 hold）')
  assert.equal(atSend.entries[KEY_A]?.held, true, '发送时盘面没有 hold')
  assert.equal(atSend.entries[KEY_A]?.turns, 2, '发送时没有预留轮')
  // 下一普通轮：0 发送 / 0 恢复 / 0 停旧。
  const before2 = sideEffectsOf(host)
  const ordinary = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(ordinary.code, 'DELIVERY_UNKNOWN', `${ordinary.code}: ${ordinary.error}`)
  assertNoSideEffects(host, before2, '已发送未知后的普通轮')
  // reload：同一 hold，不被普通路径恢复。
  const host2 = makeHost({ coldResume: true })
  host2.persisted.add(first.sessionId)
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  const c2 = await continuation(host2, file)
  const before3 = sideEffectsOf(host2)
  const reloaded = await c2.observe({ parent: parent2, goal: GOAL('g1', 4, TOPIC_A), prompt: 'p' })
  assert.equal(reloaded.code, 'DELIVERY_UNKNOWN', `${reloaded.code}: ${reloaded.error}`)
  assertNoSideEffects(host2, before3, 'reload 后的普通轮')
  const disk = readIdentity(file)
  assert.equal(disk.version, 2)
  assert.equal(disk.entries[KEY_A]?.held, true)
  assert.equal(disk.entries[KEY_A]?.turns, 2, '预留轮回退了')
  assert.equal(disk.entries[KEY_A]?.historyChars, oldChars + 1, '预留历史回退了')
})

test('严格入口：正常成功只加 1 轮，盘面回到 v1（无 hold）', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  assert.equal(readIdentity(file).version, 1)
  const second = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assertCompleted(second, '严格成功轮')
  assert.equal(second.sessionId, first.sessionId)
  assert.equal(second.turn, 2)
  const disk = readIdentity(file)
  assert.equal(disk.version, 1, '成功后盘面仍是 v2')
  assert.equal(disk.entries[KEY_A]?.held, undefined, '成功后仍留 hold')
  assert.equal(disk.entries[KEY_A]?.turns, 2, '严格成功多计/少计了轮次')
  const third = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assertCompleted(third)
  assert.equal(third.turn, 3)
})

test('严格入口：send 同步抛 ⇒ 按未知已启动保留 hold，0 interrupt/drain', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  const original = host.ctx.subagents.sendMessage
  host.ctx.subagents.sendMessage = () => { throw new Error('宿主同步拒绝发送') }
  let failed
  try {
    failed = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  } finally {
    host.ctx.subagents.sendMessage = original
  }
  assert.equal(failed.code, 'DELIVERY_UNKNOWN', `${failed.code}: ${failed.error}`)
  assert.equal(failed.dispose, 'kept')
  assert.equal(host.calls.interrupts, 0)
  assert.equal(host.calls.drains, 0)
  assert.equal(readIdentity(file).entries[KEY_A]?.held, true)
})

test('严格入口：beforeTurn 持久化之后取消 ⇒ 撤回预留（v1、预算恢复），0 SDK 动作', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  const originalRun = c.pool.run
  const controller = new AbortController()
  c.pool.run = async (options) => originalRun({
    ...options,
    signal: controller.signal,
    beforeTurn: (...args) => {
      options.beforeTurn?.(...args)
      controller.abort(new Error('用户取消'))
    },
  })
  let cancelled
  const before = sideEffectsOf(host)
  try {
    cancelled = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  } finally {
    c.pool.run = originalRun
  }
  assert.equal(cancelled.code, 'PRE_DELIVERY_FAILED', `${cancelled.code}: ${cancelled.error}`)
  assert.equal(cancelled.dispose, 'kept')
  assert.equal(cancelled.deliveryHold, '', 'pre-delivery 不该报持久 hold')
  assertNoSideEffects(host, before, 'pre-delivery 取消')
  const disk = readIdentity(file)
  assert.equal(disk.version, 1, '撤回后仍是 v2')
  assert.equal(disk.entries[KEY_A]?.held, undefined, '撤回后仍留 hold')
  assert.equal(disk.entries[KEY_A]?.turns, 1, '撤回没有恢复预算')
  const next = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  assertCompleted(next, '撤回后的严格轮')
  assert.equal(next.turn, 2)
})

test('严格入口：撤回写盘失败 ⇒ 如实报持久 hold 未解除（后续普通轮仍 hold）', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  const originalRun = c.pool.run
  const controller = new AbortController()
  c.pool.run = async (options) => originalRun({
    ...options,
    signal: controller.signal,
    beforeTurn: (...args) => {
      options.beforeTurn?.(...args)
      mkdirSync(`${file}.tmp`)
      controller.abort(new Error('用户取消'))
    },
  })
  let cancelled
  const before = sideEffectsOf(host)
  try {
    cancelled = await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  } finally {
    c.pool.run = originalRun
    rmSync(`${file}.tmp`, { recursive: true, force: true })
  }
  assert.equal(cancelled.code, 'PRE_DELIVERY_FAILED', `${cancelled.code}: ${cancelled.error}`)
  assert.equal(cancelled.persisted, false)
  assert.ok(cancelled.persistError, '没有如实报撤回失败')
  assert.equal(cancelled.deliveryHold, 'withdraw-failed')
  assertNoSideEffects(host, before, '撤回失败')
  const disk = readIdentity(file)
  assert.equal(disk.version, 2, '撤回失败后盘面不是 v2 hold')
  assert.equal(disk.entries[KEY_A]?.held, true, '撤回失败后盘面没有保留 hold')
  assert.equal(c.pool.entries.get(KEY_A)?.historyChars, disk.entries[KEY_A]?.historyChars, '撤回失败后内存 history 比盘面少')
  const ordinary = await c.observe({ parent, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(ordinary.code, 'DELIVERY_UNKNOWN', `${ordinary.code}: ${ordinary.error}`)
})

test('严格入口：hold 期间显式卸载仍可真停；hold 与 stop 墓碑同存时普通轮仍 hold，不自动换人', async () => {
  const dir = tempDir()
  const file = path.join(dir, IDENTITY)
  const { host, parent, c } = await seededHost(file)
  const first = await c.observe({ parent, goal: GOAL('g1', 1, TOPIC_A), prompt: 'p' })
  assertCompleted(first)
  host.flags.failTurn = true
  await c.observe({ parent, goal: GOAL('g1', 2, TOPIC_A), prompt: 'p', allowReplacement: false, requireExistingSessionId: first.sessionId })
  host.flags.failInterrupt = true
  const settled = await c.dispose()
  assert.equal(settled.persisted, 'ok', `dispose 落盘失败：${settled.persistError}`)
  assert.equal((settled.unconfirmed ?? []).length, 1, '显式卸载没有按真实证据报 unconfirmed')
  const row = readIdentity(file).entries[KEY_A]
  assert.equal(row.held, true, '卸载后 hold 丢了')
  assert.equal(row.stopUnconfirmed, true, '卸载后墓碑丢了')
  const host2 = makeHost()
  const parent2 = { id: 'p1' }
  host2.agents.set('p1', parent2)
  host2.seedChild(first.sessionId)
  const c2 = await continuation(host2, file)
  const before = sideEffectsOf(host2)
  const ordinary = await c2.observe({ parent: parent2, goal: GOAL('g1', 3, TOPIC_A), prompt: 'p' })
  assert.equal(ordinary.code, 'DELIVERY_UNKNOWN', `${ordinary.code}: ${ordinary.error}`)
  assertNoSideEffects(host2, before, 'hold+tombstone 普通轮')
  host2.agents.delete(first.sessionId)
  host2.sessions.delete(first.sessionId)
  const repair = await c2.pool.recover(KEY_A, { parent: parent2, deliveryUnknown: true })
  assert.equal(repair.status, 'recovered', JSON.stringify(repair))
  assert.equal(repair.childId, first.sessionId)
})

test('包内可 import 且 vendored 池与参考源逐字节同源', () => {
  assert.equal(typeof vendored.createContinuationPool, 'function')
  const vendoredBytes = readFileSync(path.join(HERE, 'continuable.mjs'))
  const sourceBytes = readFileSync(SOURCE_POOL)
  assert.equal(vendoredBytes.equals(sourceBytes), true, 'vendored continuable.mjs 与参考源不一致')
})
