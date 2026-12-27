// GENERATED-BY: DSH subagent（default-continuable-round20，2026-12-07）
// PURPOSE: **默认入口的端到端接线证据**（不是真实 SDK/宿主）：用假宿主 + 假 SDK 跑**真** observer-continuation /
//          真 continuable 池，经 index.mjs 的默认 mode=continuable pre-step 驱动，验证：
//          ① 包装返回 status completed，且**当轮新 nonce** 真的被 pre-step 变成 goal-observer 消息；
//          ② 0 次 ctx.llm.stream（默认路径没有无状态直调）；
//          ③ 第二次同专题跨 goal/revision 真实成功：同一 childId、turn 递增、新 nonce 被应用；
//          ④ 冷恢复（持久 session 在、runtime 未物化）完整成功：同一 childId、turn 递增、新 nonce、0 直调。
//          ⚠️ 只证明「入口 + 真包装/真池」在假 SDK/假宿主上的行为；⛔ 不代表真实 SDK、真实模型、真实宿主或 ws 已验。
//          ⚠️ 冻结组：observer-continuation.mjs / continuation.test.mjs / test-continuation-host.mjs / continuable.mjs
//          的 SHA 在调用前后都必须等于下面 FROZEN 值；不匹配/漂移 ⇒ 本次不算冻结，测试如实失败（⛔ 不改字节求过）。
//          ⚠️ 2026-12-17（空回答修复，显式重签）：`continuable.mjs` 增加 empty/emptyReason 且不再对空回答抛错；
//          改前值 3b863e29007707a74e3d6d76ecdbad1e8462fd2bd420fb3dd475286222bc2a44（其余三个文件未变）。
//          新值用独立工具（PowerShell Get-FileHash，不经被测代码）按磁盘字节算出。
//          ⚠️ 2026-12-10（R95 观察者修复，显式重签）：原 FROZEN 的四个值分别等于 2026-12-04 便携发行快照
//          （`install/dsh-goal-observer-portable/releases/1f020ab5…/observer-continuation.mjs` / `continuable.mjs`）
//          与 2026-12-07 round42 改前快照（`temp/observer-existing-only-round42/before/continuation.test.mjs` /
//          `test-continuation-host.mjs`）的字节。之后 §15.10「持久 hold / 严格转交」批次（2026-12-07）改了这四个文件，
//          常量没跟着重签 ⇒ 两条 E2E 在 assertFrozen 就红、真断言一条没跑到。本轮先逐 hunk 审计改前（基线见下）
//          与现状，确认差异只属该批次、无安全断言被删，再用独立工具（PowerShell Get-FileHash，不经被测代码）
//          重签下面四个字面量。⛔ 常量仍是硬编码常量，⛔ 运行时绝不按被测文件自动算期望。
//          改前（过期）值：observer-continuation.mjs=4a64b8db…938862（= release 1f020ab5/observer-continuation.mjs）、
//          continuation.test.mjs=1793e60d…2782ae（= temp/observer-existing-only-round42/before/continuation.test.mjs）、
//          test-continuation-host.mjs=4de6588e…70e253ef（= 同目录 before/test-continuation-host.mjs）、
//          continuable.mjs=b2cc0910…d577aa2（= release 1f020ab5/continuable.mjs，即 §15.10 之前的池）。
//          现状四个文件与源仓 kernel/hosts/dsh/plugins/goal-observer/ 逐字节相同（本轮已核 sha256）。
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  apply,
  __setObserverClock,
  __setObserverContinuationFactory,
  __setObserverSpawn,
} from './index.mjs'
import { createObserverContinuation } from './observer-continuation.mjs'
import { makeHost } from './test-continuation-host.mjs'
import { SIM_NOW } from './test-sim-host.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FROZEN = {
  'observer-continuation.mjs': 'f8f3bd5d2f65aeff172b34d4cb3e68b53850433b339df39edefba6c14ae8a388',
  'continuation.test.mjs': 'b630b3e505fe09f0f5caf4db0f8360adfaa30167f47a109d97a3d6ed8fded47e',
  'test-continuation-host.mjs': 'a719945cfe66d4048a99fef3ddd458c910977821b69f06e2214a9c651c6c73e1',
  'continuable.mjs': '319190c9afc24f9a3bd3dd8443eba790fec9a69328b4282ff4a109d935a090df',
}
const OBJECTIVE = '[观察者] 专题：e2e-topic。目标：默认 pre-step 端到端'

function frozenHashes() {
  const out = {}
  for (const name of Object.keys(FROZEN)) {
    out[name] = createHash('sha256').update(readFileSync(path.join(HERE, name))).digest('hex')
  }
  return out
}

function assertFrozen(label) {
  const actual = frozenHashes()
  for (const [name, want] of Object.entries(FROZEN)) {
    assert.equal(
      actual[name],
      want,
      `${label}：${name} 与冻结 SHA 不一致（owner 可能又改了；本次不能算冻结，不改字节求过）actual=${actual[name]} want=${want}`,
    )
  }
  return actual
}

let nonceSeq = 0
function sayDecision(child) {
  const nonce = `e2e-nonce-${++nonceSeq}`
  child.say(JSON.stringify({ action: 'continue', instruction: `本轮指令 ${nonce}`, evidence: `fake-sdk 当轮输出 ${nonce}` }))
  return nonce
}

/**
 * 在假宿主机上叠出入口需要的部分（goal 服务 / llm 记录 / pre-step 瀑布 / 父 agent），
 * 并把宿主已实现的续接接口包一层：在真实池调用 start/send 之后追加**当轮 JSON 输出**（假 SDK 的模型回答）。
 */
function buildEntryHost({ coldResume = false } = {}) {
  const host = makeHost({ coldResume })
  let goal = {
    id: 'goal-1',
    revision: 1,
    objective: OBJECTIVE,
    phase: 'active',
    roundsStarted: 1,
    maxGoalRounds: 8,
    activation: 'armed',
  }
  const goalCalls = { get: 0, complete: [], pause: [], block: [], disarm: [] }
  host.ctx.goals = {
    get(agent) {
      goalCalls.get++
      if (!host.agents.get(agent?.id)) throw new Error('agent is not live')
      return { ...goal }
    },
    complete(agent, ref) {
      goalCalls.complete.push({ agent: agent?.id, ref: { ...ref } })
      if (!ref || ref.id !== goal.id || ref.revision !== goal.revision) throw new Error('GOAL_STALE_REVISION')
      goal = { ...goal, phase: 'complete', revision: goal.revision + 1, activation: 'disarmed' }
      return { ...goal }
    },
    pause(agent, ref) {
      goalCalls.pause.push({ agent: agent?.id, ref: { ...ref } })
      throw new Error('观察侧不得 pause')
    },
    block(agent, ref) {
      goalCalls.block.push({ agent: agent?.id, ref: { ...ref } })
      throw new Error('观察侧不得 block')
    },
    disarm(agent) {
      goalCalls.disarm.push({ agent: agent?.id })
      goal = { ...goal, activation: 'disarmed' }
      return { ...goal }
    },
  }
  const llmCalls = []
  host.ctx.llm = {
    stream(params) {
      llmCalls.push(params)
      return (async function* () {
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const provided = {}
  host.ctx.provide = (name, value) => {
    provided[name] = value
  }
  const cleanups = []
  host.ctx.effect = (callback) => {
    cleanups.push(callback())
  }
  host.ctx.agents.list = () => [...host.agents.values()]

  const preStep = []
  const originalOn = host.ctx.on
  host.ctx.on = (event, handler, options) => {
    const off = originalOn(event, handler, options)
    if (event === 'agent/pre-step') preStep.push(handler)
    return off
  }

  const parentEvents = []
  const parent = {
    id: 'parent-1',
    options: { provider: 'fake-p', model: 'fake-m' },
    session: {
      events: parentEvents,
      snapshotEvents: () => parentEvents,
      requestHeader: () => ({ config: { provider: 'fake-p', model: 'fake-m' } }),
      append(type, data) {
        const event = { type, data, seq: parentEvents.length + 1 }
        parentEvents.push(event)
        return event
      },
    },
    inbox: {
      nextStep: [],
      nextTurn: [],
      prepend(bucket, message) {
        const list = bucket === 'next-turn' ? this.nextTurn : this.nextStep
        if (!list.some((candidate) => candidate.id === message.id)) list.unshift(message)
      },
    },
  }
  host.agents.set(parent.id, parent)

  const starts = []
  const sends = []
  const subagents = host.ctx.subagents
  const originalStart = subagents.startContinuable
  const originalSend = subagents.sendMessage
  subagents.startContinuable = async (request) => {
    const child = await originalStart(request)
    starts.push({ childId: request?.childId, nonce: sayDecision(child) })
    return child
  }
  subagents.sendMessage = async (parentAgent, childId, content, options) => {
    const child = await originalSend(parentAgent, childId, content, options)
    sends.push({ childId, nonce: sayDecision(child) })
    return child
  }

  function dispatch(messages, signal = new AbortController().signal) {
    const chain = [...preStep]
    let index = -1
    const next = async () => {
      index++
      const hook = chain[index]
      if (!hook) return { kind: 'enter', messages: [...messages] }
      return hook({ agent: parent, messages, signal }, next)
    }
    return next()
  }
  function setGoal(patch) {
    goal = { ...goal, ...patch }
    return { ...goal }
  }
  function goalRoundMessage(round) {
    return {
      id: `m-goal-${round}`,
      role: 'user',
      source: { kind: 'goal', goalId: goal.id, revision: goal.revision, round },
      content: [{ type: 'text', text: `<goal_round>第 ${round} 轮</goal_round>` }],
    }
  }
  return {
    host,
    parent,
    parentEvents,
    dispatch,
    setGoal,
    goal: () => ({ ...goal }),
    goalCalls,
    llmCalls,
    provided,
    cleanups,
    preStep,
    starts,
    sends,
    goalRoundMessage,
  }
}

/** 用真 createObserverContinuation + 假 SDK 建包装，并把入口的工厂指过去；返回包装调用记录。 */
function installRealWrapper(host, identityFile, records) {
  __setObserverContinuationFactory(async ({ ctx, config, identityFile: file, profileDir }) => {
    assert.equal(ctx, host.ctx, '入口必须用真宿主 ctx 建真包装')
    assert.equal(file, identityFile, '入口传的 identityFile 必须与测试一致')
    assert.equal(config.mode, 'continuable')
    assert.equal(config.objectivePrefix, '[观察者]')
    const real = await createObserverContinuation({
      ctx,
      sdk: host.sdk,
      identityFile,
      maxTurns: 48,
      maxHistoryChars: 3600000,
      objectivePrefix: config.objectivePrefix,
    })
    return {
      ...real,
      async observe(args) {
        const out = await real.observe(args)
        records.push({
          status: out?.status,
          sessionId: out?.sessionId,
          turn: out?.turn,
          output: out?.output,
          empty: out?.empty,
          emptyReason: out?.emptyReason,
          code: out?.code,
          error: out?.error,
        })
        return out
      },
    }
  })
}

const roots = []
function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'obs-e2e-'))
  roots.push(dir)
  return dir
}

test.beforeEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(null)
})
test.afterEach(() => {
  __setObserverContinuationFactory(null)
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  while (roots.length > 0) {
    try {
      rmSync(roots.pop(), { recursive: true, force: true })
    } catch {
      /* 清理失败不影响结论 */
    }
  }
})

test('默认 pre-step 端到端：真包装/真池 status=completed、新 nonce 进消息、0 直调；同专题跨 revision 同 child 且 turn 递增', async () => {
  const before = assertFrozen('调用前')
  const root = tempRoot()
  const identityFile = path.join(root, 'identity.json')
  const h = buildEntryHost()
  const records = []
  installRealWrapper(h.host, identityFile, records)
  apply(h.host.ctx, { enabled: true, identityPath: identityFile, profileDir: root })

  const first = await h.dispatch([h.goalRoundMessage(2)])
  assertFrozen('第一轮后')
  assert.equal(h.llmCalls.length, 0, '默认路径不得调用 ctx.llm.stream')
  assert.equal(records.length, 1, '必须真调用包装 observe')
  assert.equal(records[0].status, 'completed', `包装未完成：${records[0].code} ${records[0].error}`)
  const firstOutput = JSON.parse(records[0].output)
  const firstSession = records[0].sessionId
  assert.equal(records[0].turn, 1)
  assert.equal(first.kind, 'enter')
  const injected = first.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.mode, 'continuable')
  assert.equal(injected.source.observerSession, firstSession, '来源必须带包装返回的真实 childId')
  assert.equal(injected.source.observerTurn, 1)
  assert.ok(injected.content[0].text.includes(firstOutput.instruction), '当轮新输出必须真的进消息')
  assert.match(firstOutput.instruction, /e2e-nonce-\d+/)
  assert.equal(h.host.calls.start.length, 1, '首轮必须真 start 一个 child')
  assert.equal(h.host.calls.send.length, 0)
  assert.equal(h.goal().phase, 'active')
  assert.equal(h.goalCalls.complete.length, 0)
  assert.equal(h.goalCalls.pause.length, 0)
  assert.equal(h.goalCalls.block.length, 0)

  // 同专题、新 revision：同一 child 续接，turn 递增，新 nonce 被 pre-step 应用。
  h.setGoal({ revision: 2 })
  const second = await h.dispatch([h.goalRoundMessage(2)])
  assertFrozen('第二轮后')
  assert.equal(h.llmCalls.length, 0)
  assert.equal(records.length, 2)
  assert.equal(records[1].status, 'completed', `第二轮未完成：${records[1].code} ${records[1].error}`)
  assert.equal(records[1].sessionId, firstSession, '同专题跨 revision 换了 child')
  assert.equal(records[1].turn, 2, 'turn 必须递增（不是只比 id）')
  const secondOutput = JSON.parse(records[1].output)
  assert.notEqual(secondOutput.instruction, firstOutput.instruction, '第二轮必须拿到新的当轮输出')
  const injected2 = second.messages.at(-1)
  assert.equal(injected2.source.kind, 'goal-observer')
  assert.equal(injected2.source.observerSession, firstSession)
  assert.equal(injected2.source.observerTurn, 2)
  assert.ok(injected2.content[0].text.includes(secondOutput.instruction), '第二轮新输出必须真的进消息')
  assert.equal(h.host.calls.start.length, 1, '跨 revision 不得新建 child')
  assert.equal(h.host.calls.send.length, 1, '跨 revision 必须走同一 child 的 sendMessage')
  assert.equal(h.host.calls.send[0], firstSession)
  assert.equal(firstSession.length > 0, true)

  // 卸载：只对根 agent disarm 一次；⛔ 不得把观察者 child 当 goal 载体去读/写 goal。
  const disarmsBefore = h.goalCalls.disarm.length
  for (const cleanup of h.cleanups) await cleanup()
  const newDisarms = h.goalCalls.disarm.length - disarmsBefore
  assert.equal(newDisarms, 1, `卸载应只 disarm 根 agent 一次（实际 ${newDisarms} 次，child 可能被误当根）`)
})

test('冷恢复端到端：持久 session 在、runtime 未物化 ⇒ 完整成功、同一 childId、turn 递增、新 nonce 进消息、0 直调', async () => {
  const before = assertFrozen('冷恢复前')
  const root = tempRoot()
  const identityFile = path.join(root, 'identity.json')

  // 第一台宿主：真跑一轮，落身份（childId/turns）。
  const firstHost = buildEntryHost()
  const firstRecords = []
  installRealWrapper(firstHost.host, identityFile, firstRecords)
  apply(firstHost.host.ctx, { enabled: true, identityPath: identityFile, profileDir: root })
  const warm = await firstHost.dispatch([firstHost.goalRoundMessage(2)])
  assert.equal(firstRecords.length, 1)
  assert.equal(firstRecords[0].status, 'completed', `暖跑未完成：${firstRecords[0].code} ${firstRecords[0].error}`)
  const childId = firstRecords[0].sessionId
  const warmOutput = JSON.parse(firstRecords[0].output)
  assert.ok(warm.messages.at(-1).content[0].text.includes(warmOutput.instruction))
  assert.equal(firstRecords[0].turn, 1)
  const saved = JSON.parse(readFileSync(identityFile, 'utf8'))
  assert.ok(JSON.stringify(saved).includes(childId), 'identity.json 必须记下 childId')

  // 第二台宿主：同一 identity 文件；runtime 里没有该 child，但持久 session store 还在。
  const secondHost = buildEntryHost({ coldResume: true })
  secondHost.host.persisted.add(childId)
  const coldRecords = []
  installRealWrapper(secondHost.host, identityFile, coldRecords)
  apply(secondHost.host.ctx, { enabled: true, identityPath: identityFile, profileDir: root })
  const cold = await secondHost.dispatch([secondHost.goalRoundMessage(2)])
  assertFrozen('冷恢复后')

  assert.equal(secondHost.llmCalls.length, 0)
  assert.equal(coldRecords.length, 1)
  assert.equal(coldRecords[0].status, 'completed', `冷恢复未完整成功：${coldRecords[0].code} ${coldRecords[0].error}`)
  assert.equal(coldRecords[0].sessionId, childId, '冷恢复必须复用同一 childId')
  assert.equal(coldRecords[0].turn, 2, '冷恢复后 turn 必须接着累计（不是重置）')
  const coldOutput = JSON.parse(coldRecords[0].output)
  assert.notEqual(coldOutput.instruction, warmOutput.instruction, '冷恢复必须拿到新的当轮输出，不是旧 answer')
  const injected = cold.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.observerSession, childId)
  assert.equal(injected.source.observerTurn, 2)
  assert.ok(injected.content[0].text.includes(coldOutput.instruction), '冷恢复当轮新输出必须真的进消息')
  assert.equal(secondHost.host.calls.start.length, 0, '冷恢复不得新建 child')
  assert.equal(secondHost.host.calls.send.length, 1, '冷恢复必须走 sendMessage 同 child')
  assert.equal(secondHost.host.calls.send[0], childId)
})

test('空回答端到端：同一 child 重问一次；两次为空 ⇒ 无指令 fail-open（0 故障记录/0 换人），下一轮同一 child 恢复注入', async () => {
  assertFrozen('空回答前')
  const root = tempRoot()
  const identityFile = path.join(root, 'identity.json')
  const h = buildEntryHost()
  const records = []
  installRealWrapper(h.host, identityFile, records)
  const realFinal = h.host.sdk.subagent.finalAssistantOutput
  let emptyLeft = 2
  h.host.sdk.subagent.finalAssistantOutput = (events) => (emptyLeft > 0 ? [] : realFinal(events))
  apply(h.host.ctx, { enabled: true, identityPath: identityFile, profileDir: root })

  const first = await h.dispatch([h.goalRoundMessage(2)])
  assert.equal(first.kind, 'enter')
  assert.equal(records.length, 2, '空回答必须在同一观察者上重问一次（不是直接判故障、不是换人）')
  assert.equal(records[0].status, 'completed', `空回答不应判失败：${records[0].code} ${records[0].error}`)
  assert.equal(records[0].output, '')
  assert.equal(records[0].empty, true)
  assert.equal(records[0].emptyReason, 'no-assistant-text')
  assert.equal(records[1].sessionId, records[0].sessionId, '重问必须复用同一 child')
  assert.equal(records[1].empty, true)
  const firstSession = records[0].sessionId
  assert.equal(first.messages.some((message) => message.source?.kind === 'goal-observer'), false, '本轮没有观察者指令')
  assert.equal(first.messages.some((message) => message.id === 'm-goal-2'), true, '原生 goal 轮消息仍在（fail-open）')
  assert.equal(h.parentEvents.filter((event) => event.data?.source?.kind === 'goal-observer-error').length, 0,
    '空回答不得写成故障/派修记录')
  assert.equal(h.host.calls.start.length, 1, '首轮只 start 一个 child')
  assert.equal(h.host.calls.send.length, 1, '重问走同一 child 的 sendMessage')
  assert.equal(h.host.calls.interrupts, 0, '空回答不得停掉/换掉观察者 child')

  // 下一轮（用户上一轮空回答后恢复有文本）：同一 childId 接着累计 turn，正常注入。
  emptyLeft = 0
  h.setGoal({ revision: 2 })
  const second = await h.dispatch([h.goalRoundMessage(2)])
  assert.equal(records.length, 3)
  assert.equal(records[2].status, 'completed', `恢复轮未完成：${records[2].code} ${records[2].error}`)
  assert.equal(records[2].sessionId, firstSession, '空回答后必须复用同一 childId（没换人）')
  assert.equal(records[2].turn, 3, '空回答两次照记轮次预算，下一轮 turn=3')
  const injected = second.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.observerSession, firstSession)
  assert.equal(h.host.calls.start.length, 1, '不得换人/新建 child')
  assert.equal(h.host.calls.send.length, 2, '重问一次 + 下一轮一次，均走同一 child')
  assertFrozen('空回答后')
})
