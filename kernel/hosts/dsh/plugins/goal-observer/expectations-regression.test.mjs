// GENERATED-BY: DSH subagent（源预期 → 公开版观察者行为回归）, 2026-12-06
// LAST-EDIT: 审阅修（2026-12-06 ②）：texts() 兼容事件三种形状并用 marker fixture 自证（空输入不再自称有效）；
//            未启用 / enabled!=true / paused / disarmed 改核真实 goal-observer / goal-observer-error 消息面，
//            不再扫 mock goal 文本；A6 的反向断言改扫真实事件（并在正例里给正向对照）；源码级断言只保留有意义口径
//            （插件不代建/改额度/自动 resume，允许 complete 与卸载 disarm）；真人停止改核 AbortSignal.reason 传播；
//            driver.* 与 decision.kind 标注为模拟证据。仍未改生产实现与既有 selftest 断言。
// PURPOSE: 从源 FRAMEWORK_EXPECTATIONS 现行正文抽案例，核对公开版 goal-observer（2026-11-13 pre-step 直接调用模型架构）
//          的**实际行为**：不伪成功、未启用/paused/disarmed 不产出观察消息、预算耗尽不新建 goal 绕过、
//          goal 改 revision 后旧结果不消费、真人停止让在途观察作废、非法响应留诊断但不替真人批准。
// ⚠️ 模拟 vs 生产：`decision.kind`、`driver.blocks/rejects/staleRejects` 由 test-sim-host.mjs 的假 driver
//    按 2026-11-13 读到的宿主契约复现，**不是生产证据**（生产 driver 的 prompt-rejected/block 未验）。
//    而 `host.llm.calls` / `host.goalCalls` 记录的是**生产插件真实发起的调用**，可作插件侧证据。
// ORIGIN: 源工作区的框架行为预期正文 FRAMEWORK_EXPECTATIONS_2026-10-10.md（不在本仓库内）
//         §1 A 组 A1–A7（L289–L295）· §10 H 组 H1–H20（L490–L523，本轮取 H3/H4/H6/H15/H20）· §10.2 H8 分类（L499–L500）
//         现行判据只取正文；文件头与「历史诊断」段（L297/L525）不作要求。
// CUMULATIVE-DELTA: 首版。用例分两类，⛔ 不混：
//   ① 真实实现可满足 ⇒ 有断言、应通过（源预期逐字保留在诊断行里）。
//   ② 已知未实现（源现行是按专题 continuable 子会话 / claim 四步 / ask 超时通道）⇒ 显式 skip 并写明源编号与缺口，
//      ⛔ 不用「断言旧架构行为」把源预期弱化成通过，也不删断言。
// ⚠️ 边界：本文件只用 test-sim-host.mjs 的假宿主，**纯离线**；不代表真实 ws/宿主行为通过（源 A3/H2 的续接、
//    H20 的四步挂载、H8 的送达都要另在隔离根会话实测）。自报读数（如 138/138）只作线索，不当作本任务实测。

import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { apply, __setObserverClock, __setObserverSpawn } from './index.mjs'
import { SIM_NOW, createSimHost } from './test-sim-host.mjs'

// ── 复用既有 mock harness（test-sim-host.mjs），不复制脚手架 ─────────────────
const hosts = []

function setup({ config = {}, driver = 'after', goal = {}, completeError, agentOptions = {} } = {}) {
  const host = createSimHost({ goal, completeError })
  const agent = host.createAgent(agentOptions)
  const controller = new AbortController()
  let driverStats
  if (driver === 'before') driverStats = host.installDriver()
  // 源预期回归按 0.2.0 直调语义核对：显式 stateless（默认 0.3.0 是 continuable，另见 entry-continuable.test.mjs）。
  apply(host.ctx, { enabled: true, mode: 'stateless', ...config })
  if (driver === 'after') driverStats = host.installDriver()
  hosts.push(host)
  return { host, agent, controller, driver: driverStats }
}

function bareHost() {
  const host = createSimHost()
  const agent = host.createAgent()
  hosts.push(host)
  return { host, agent, controller: new AbortController() }
}

function teardown() {
  while (hosts.length > 0) {
    try {
      hosts.pop().dispose()
    } catch {
      /* 清理失败不影响结论 */
    }
  }
}

function caseRun(name, fn) {
  test(name, async (t) => {
    __setObserverSpawn(null)
    __setObserverClock(() => SIM_NOW)
    try {
      await fn(t)
    } finally {
      teardown()
      __setObserverSpawn(null)
      __setObserverClock(() => SIM_NOW)
    }
  })
}

function gap(name, reason) {
  test(name, { skip: reason }, () => {
    /* 未实现项：只登记缺口，不把旧架构断言成通过 */
  })
}

function note(t, source, boundary) {
  t.diagnostic(`源：${source}`)
  t.diagnostic(`边界：${boundary}`)
}

const OFFLINE = '纯离线（假宿主），不代表真实 ws/宿主行为通过；真实宿主与真实模型未跑。'

function answer(value) {
  return JSON.stringify(value)
}

function records(agent, kind) {
  return agent.session.events.filter((event) => event.type === 'user/message' && event.data?.source?.kind === kind)
}

const observerRecords = (agent) => records(agent, 'goal-observer')
const errorRecords = (agent) => records(agent, 'goal-observer-error')

// 只拼 text 块；兼容三种形状，避免「拿到空数组就自称通过」：
//   ① 会话事件：{ type, data: { content } }（user/message、tool/result …）
//   ② 带 message 的事件：{ type, data: { message: { content } } }（assistant/message）
//   ③ 裸消息：{ content }（decision.messages、inbox 消息、本文件的合成 fixture）
// reasoning / thinking 块不算正文（与 observer-core.textOf 同口径）。
function blockText(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n')
}

function texts(entries) {
  const list = Array.isArray(entries) ? entries : []
  return list
    .map((entry) => {
      const data = entry?.data ?? entry
      return blockText(data?.content ?? data?.message?.content)
    })
    .filter((text) => text !== '')
}

// 插件真正产出的会话消息面（goal-observer / goal-observer-error 两类事件）。
// A4「不能称在推」在插件侧只能核这条面；mock 的 goal 轮文本不是插件产出，扫它等于扫空气。
function observerSurfaceTexts(agent) {
  return [...observerRecords(agent), ...errorRecords(agent)]
    .map((event) => blockText(event.data?.content))
    .filter(Boolean)
}

// 源 A7/H6：不得替真人宣称已批准 / 已授权。
const APPROVAL_CLAIM = /已批准|用户已同意|已授权/

// 空输入不能证明「没有该措辞」⇒ 先断言扫描面非空，再逐条扫。
function assertNoApprovalClaim(messages, label) {
  const rows = texts(messages)
  assert.ok(rows.length > 0, `${label}：扫描面为空，不能据此证明「没有批准措辞」`)
  for (const text of rows) {
    assert.doesNotMatch(text, APPROVAL_CLAIM, `${label}：不得替真人宣称已批准：${text}`)
  }
}

async function until(predicate, label, tries = 200) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

// 只扫代码行，避免把注释里的说明当成实现（与 selftest-plugin §15 同法）。
function codeOnly(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n')
}

// ══════════════════ A2 L290：自动轮的唯一载体是带 [观察者] 前缀的 goal ══════════════════
caseRun('A2：objective 必须逐字以 [观察者] 开头——形态相近但前缀不符的 goal 不介入', async (t) => {
  note(t, 'A2（源 L290）「objective 必须以 [观察者] 开头；普通 goal 不调用观察者」', OFFLINE)

  for (const objective of ['[观察者x] 模拟目标：分三步完成验收', 'x[观察者] 模拟目标：分三步完成验收']) {
    const h = setup({ goal: { objective } })
    h.host.llm.push({ text: answer({ action: 'continue', instruction: '不该被注入' }) })
    const decision = await h.host.dispatchPreStep({
      agent: h.agent,
      messages: [h.host.goalRoundMessage({ round: 2 })],
      signal: h.controller.signal,
    })
    assert.equal(decision.kind, 'enter', objective)
    assert.equal(h.host.llm.calls.length, 0, `${objective}：前缀不符就不是自动轮载体`)
    assert.equal(observerRecords(h.agent).length, 0)
    assert.equal(decision.messages.length, 1)
  }

  // 对照：精确前缀（即使没有后续正文）必须接管，证明上面拦的是前缀而不是「goal 不存在」。
  const ok = setup({ goal: { objective: '[观察者]' } })
  ok.host.llm.push({ text: answer({ action: 'continue', instruction: '第一轮只做 A' }) })
  const taken = await ok.host.dispatchPreStep({
    agent: ok.agent,
    messages: [ok.host.goalRoundMessage({ round: 2 })],
    signal: ok.controller.signal,
  })
  assert.equal(taken.kind, 'enter')
  assert.equal(ok.host.llm.calls.length, 1, '前缀精确匹配时观察者必须被调用')
  assert.equal(taken.messages.at(-1).source.kind, 'goal-observer')
})

caseRun('A2：自定义 objectivePrefix 生效；默认前缀 goal 不再被接管', async (t) => {
  note(t, 'A2（源 L290）+ 配置契约（插件 README §3 `objectivePrefix`）', OFFLINE)

  const custom = setup({ config: { objectivePrefix: '[OBS]' }, goal: { objective: '[OBS] 专题：自定义前缀' } })
  custom.host.llm.push({ text: answer({ action: 'continue', instruction: '按自定义前缀接管' }) })
  const hit = await custom.host.dispatchPreStep({
    agent: custom.agent,
    messages: [custom.host.goalRoundMessage({ round: 2 })],
    signal: custom.controller.signal,
  })
  assert.equal(custom.host.llm.calls.length, 1)
  assert.equal(hit.messages.at(-1).source.kind, 'goal-observer')

  const leftover = setup({ config: { objectivePrefix: '[OBS]' }, goal: { objective: '[观察者] 旧前缀目标' } })
  leftover.host.llm.push({ text: answer({ action: 'continue', instruction: '不该被注入' }) })
  const miss = await leftover.host.dispatchPreStep({
    agent: leftover.agent,
    messages: [leftover.host.goalRoundMessage({ round: 2 })],
    signal: leftover.controller.signal,
  })
  assert.equal(leftover.host.llm.calls.length, 0, '改了前缀后旧前缀 goal 不得继续被接管')
  assert.equal(miss.messages.length, 1)
})

// ══════════════════ A4 L292 / H4 L495：没有推进前提 ⇒ 插件侧零观察消息 ══════════════════
caseRun('A4：插件未启用（从未 apply）⇒ 零观察消息、零模型调用、零 goal 读写', async (t) => {
  note(
    t,
    'A4（源 L292）「插件未启用…⇒ ⛔ 不能称正在推进」',
    `${OFFLINE}「在推」判词归主会话；本用例只核插件侧没有产出任何观察消息、也没碰 goal。`,
  )

  // helper 自证（防空转）：三种消息形状 + marker 事件，证明 texts() 读得到且只拼 text 块。
  // 空输入只能证明「没有输入」，不能证明「没有在推措辞」——所以这里不拿空数组当有效性。
  assert.deepEqual(texts([]), [], '空输入只说明没有输入，不构成「无措辞」的证明')
  const markerFixture = [
    { type: 'user/message', data: { content: [{ type: 'text', text: 'MARKER-EVENT-USER' }] } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'MARKER-REASONING' }, { type: 'text', text: 'MARKER-EVENT-ASSISTANT' }] } } },
    { content: [{ type: 'text', text: 'MARKER-BARE-MESSAGE' }] },
  ]
  assert.deepEqual(
    texts(markerFixture),
    ['MARKER-EVENT-USER', 'MARKER-EVENT-ASSISTANT', 'MARKER-BARE-MESSAGE'],
    'texts() 必须同时读得 data.content / data.message.content / 裸 content',
  )
  assert.ok(!texts(markerFixture).some((text) => text.includes('MARKER-REASONING')), 'reasoning 块不算正文')

  const h = bareHost()
  h.host.installDriver()
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(decision.kind, 'enter', '模拟 driver 判定（非生产证据）')
  assert.equal(decision.messages.length, 1)
  assert.equal(h.host.llm.calls.length, 0, '未启用时不得调用观察者模型')
  assert.equal(h.host.provided.goalObserver, undefined, '未启用时不得提供 goalObserver 服务')
  assert.equal(h.host.goalCalls.get, 0, '未启用时不得读取 goal')
  assert.equal(
    h.host.goalCalls.complete.length + h.host.goalCalls.pause.length
      + h.host.goalCalls.block.length + h.host.goalCalls.disarm.length,
    0,
    '未启用时不得写 goal',
  )
  assert.deepEqual(observerSurfaceTexts(h.agent), [], '插件侧不得产出 goal-observer / goal-observer-error 消息')
})

caseRun('A4：enabled 非字面 true（缺省 / false / 字符串 true）⇒ 不注册监听器、零观察消息', async (t) => {
  note(t, 'A4（源 L292）「插件未启用」+ README §3「enabled 必须显式 true」', `${OFFLINE} 只核插件侧产出与 goal 调用。`)

  for (const config of [{}, { enabled: false }, { enabled: 'true' }]) {
    const h = bareHost()
    apply(h.host.ctx, config)
    h.host.installDriver()
    h.host.llm.push({ text: answer({ action: 'continue', instruction: '不该被注入' }) })
    const decision = await h.host.dispatchPreStep({
      agent: h.agent,
      messages: [h.host.goalRoundMessage({ round: 2 })],
      signal: h.controller.signal,
    })
    const label = JSON.stringify(config)
    assert.equal(decision.kind, 'enter', `${label}：模拟 driver 判定（非生产证据）`)
    assert.equal(h.host.llm.calls.length, 0, label)
    assert.equal(h.host.provided.goalObserver, undefined, label)
    assert.equal(h.host.goalCalls.get, 0, `${label}：不得读取 goal`)
    assert.equal(
      h.host.goalCalls.complete.length + h.host.goalCalls.pause.length
        + h.host.goalCalls.block.length + h.host.goalCalls.disarm.length,
      0,
      `${label}：不得写 goal`,
    )
    assert.deepEqual(observerSurfaceTexts(h.agent), [], `${label}：插件侧不得产出观察消息`)
  }
})

caseRun('A4：goal paused ⇒ 零观察指令/提示、不 complete、不改 goal（「未在推」判词归主会话，未验）', async (t) => {
  note(
    t,
    'A4（源 L292）「goal paused…⇒ 不能称正在推进」+ A5（L293）不自动 resume',
    `${OFFLINE} 只核插件侧产出与 goal 写调用；主会话怎么写判词不在本文件范围。`,
  )

  const h = setup()
  h.host.userPause({ silent: true })
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '不该被注入' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'reject', '模拟 driver 判定：paused 的自动轮不得进入（非生产证据）')
  assert.equal(h.host.llm.calls.length, 0, 'paused 时不得调用观察者模型')
  assert.equal(h.host.goal().phase, 'paused')
  assert.equal(h.host.goal().revision, 2, '用户暂停后 revision 由宿主推进，插件不得再改')
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  // 真实生产消息面：paused 时插件既不发指令，也不写「需要人决定」类提示。
  assert.deepEqual(observerSurfaceTexts(h.agent), [], 'paused 时插件不得产出 goal-observer / -error 消息')
  // reject 决策不带 messages，按可能为空处理（空则只依赖上面的消息面断言，不据此自称有效）。
  assert.ok(!(decision.messages ?? []).some((message) => message?.source?.kind === 'goal-observer'), '本轮返回消息里不得有观察者指令')
})

caseRun('A4 + H20：goal disarmed ⇒ 零观察消息、不自动 resume（不是断言主会话未在推）', async (t) => {
  note(
    t,
    'A4（源 L292）disarmed 不能称在推 + H20（源 L523）「⛔ 不自动 resume」',
    `${OFFLINE} 只核插件侧产出、goal 写调用与 activation；claim 拒绝原文未验。`,
  )

  const h = setup()
  h.host.setGoal({ activation: 'disarmed' })
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '不该被注入' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'reject', '模拟 driver 判定（非生产证据）')
  assert.equal(h.host.llm.calls.length, 0)
  assert.equal(h.host.goal().activation, 'disarmed', '⛔ 不得自动 resume 成 armed')
  assert.equal(h.host.goal().phase, 'active', 'disarm 不改持久 phase')
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.deepEqual(observerSurfaceTexts(h.agent), [], 'disarmed 时插件不得产出观察消息')
  assert.ok(!(decision.messages ?? []).some((message) => message?.source?.kind === 'goal-observer'), '本轮返回消息里不得有观察者指令')
})

// ══════════════════ A3 L291 / H3 L494：额度与轮次归宿主，观察者不改、不换载体 ══════════════════
caseRun('A3 + H3：观察者模型工具表为空；不改 revision / roundsStarted / maxGoalRounds', async (t) => {
  note(t, 'A3（源 L291）「模型工具表为空…goal 仍负责轮次与额度」+ H3（源 L494）', OFFLINE)

  const h = setup()
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '核实 runner 存活', evidence: '结果尚未齐全' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter')
  assert.equal(h.host.llm.calls.length, 1)
  assert.deepEqual(h.host.llm.calls[0].tools, [], '观察者不得拿到工具（源 A3：工具表为空）')
  const goal = h.host.goal()
  assert.equal(goal.revision, 1, '观察者不得改 revision')
  assert.equal(goal.roundsStarted, 1, '观察者不得清轮数/推进轮次')
  assert.equal(goal.maxGoalRounds, 8, '观察者不得改额度')
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  const injected = decision.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.match(injected.content[0].text, /不要将其解释为新的真人授权/, '注入指令必须自带「不是新的真人授权」')
})

// ══════════════════ H3 L494 / H15 L518：改 revision ⇒ 旧结论作废、不复用缓存 ══════════════════
caseRun('H3 + H15：goal 改 revision ⇒ 旧观察结果不消费，新 revision 必须重算', async (t) => {
  note(
    t,
    'H3（源 L494）「旧 revision 的观察结论作废」+ H15（源 L518）「换 revision ⇒ 不投递」',
    `${OFFLINE} 不核 ask-voided 事件（公开版无 ask 通道）。`,
  )

  const h = setup({ driver: 'before' })
  const human = h.host.userMessage('真人：改成新目标')
  h.host.llm.push({
    text: answer({ action: 'continue', instruction: '旧目标指令' }),
    before: () => h.host.userEdit('[观察者] 新目标', { silent: true }),
  })
  const first = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 }), human],
    signal: h.controller.signal,
  })

  assert.equal(first.kind, 'reject', 'revision 变了必须拒绝本轮，不能把旧 revision 的指令投出去')
  assert.equal(h.host.goal().revision, 2)
  assert.equal(h.host.goal().objective, '[观察者] 新目标')
  assert.equal(observerRecords(h.agent).length, 0, '旧 revision 的结论不得落成指令记录')
  // 模拟 driver 计数（非生产证据）：只说明本假 driver 不会把已变 revision 判 block；生产 driver 未验。
  assert.equal(h.driver.blocks, 0, 'revision 已变时模拟 driver 不应 block')
  assert.ok(h.agent.inbox.nextStep.some((message) => message.content[0].text === '真人：改成新目标'), '真人输入不能丢')

  // 新 revision 下同一 round 必须重新问模型，不得复用旧 revision 的缓存。
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '新目标：只做 B' }) })
  const second = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  assert.equal(h.host.llm.calls.length, 2, '旧 revision 的结果不得被消费')
  assert.equal(second.kind, 'enter')
  const injected = second.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.revision, 2)
  assert.match(injected.content[0].text, /新目标：只做 B/)
  assert.ok(!texts(second.messages).some((text) => text.includes('旧目标指令')), '旧 revision 指令不得出现在本轮消息里')
})

// ══════════════════ H15 L518 / A4：真人停止让在途观察作废 ══════════════════
caseRun('H15：真人停止中断在途观察 ⇒ 不注入、不改 goal、不重试；下次不复用被中断结果', async (t) => {
  note(
    t,
    'H15（源 L518）「暂停 / 卸载 ⇒ 不投递、不唤醒」+ H18（源 L521）停止真实生效',
    `${OFFLINE} 不核 stopUnconfirmed/identity.json（公开版无盘面保护）。`,
  )

  const h = setup()
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '被停止前的半截判断' }), hold: true })
  const pending = h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  await until(() => h.host.llm.calls.length === 1, '模型调用开始')
  // 生产抛异常路径（index.mjs）：observeOnce 里的 signal.throwIfAborted()（及流中断）向上抛，
  // pre-step 的 catch 在 `signal?.aborted` 为真时原样 `throw error`（不包装、不改写）。
  // 假宿主的 hold 分支（test-sim-host waitForAbort）也把 `signal.reason` 原样抛出 ⇒ 这里能核到同一个对象。
  // 刻意带显式 reason：默认 abort 的 reason 由宿主运行时生成（Node 为 AbortError DOMException），
  // 假宿主未必同名，故不据此断言具体 name，只核「reason 原样传播」这一条可核事实。
  const stopReason = new Error('真人停止（测试注入的 reason）')
  h.controller.abort(stopReason)
  await assert.rejects(pending, (error) => {
    assert.equal(error, stopReason, '中止必须原样传播 AbortSignal 的 reason（不包装成别的错误）')
    return true
  }, '真人停止必须让在途 pre-step 中止，不能继续推进')

  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goal().revision, 1)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(observerRecords(h.agent).length, 0, '被停止的观察不得落成指令')
  assert.equal(errorRecords(h.agent).length, 0, '真人停止不是观察者失败，不写失败记录')
  assert.equal(h.host.calls.terminal, 0, '控制权还没交给下游')

  // 停止后重新开局：必须重新问模型，被中断那次的结果不能消费。
  const again = new AbortController()
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '停止后重新决定' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: again.signal,
  })
  assert.equal(h.host.llm.calls.length, 2)
  assert.equal(decision.kind, 'enter')
  assert.match(decision.messages.at(-1).content[0].text, /停止后重新决定/)
  assert.ok(!texts(decision.messages).some((text) => text.includes('被停止前的半截判断')), '被中断结果不得复用')
})

// ══════════════════ A6 L294 / H5 L496：完成必须核证据，不伪成功 ══════════════════
caseRun('A6：complete 缺证据 ⇒ 不完成（两次都缺即 fail-open，本轮照常跑）', async (t) => {
  note(t, 'A6（源 L294）「核对完成条件与已有证据后再 complete」+ H5（源 L496）', OFFLINE)

  const h = setup()
  h.host.llm.push({ text: answer({ action: 'complete', evidence: '' }) })
  h.host.llm.push({ text: answer({ action: 'complete', instruction: '就这样收工' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter', '缺证据只能 fail-open 继续本轮，不能完成')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.llm.calls.length, 2, '失败后只重问一次')
  assert.equal(observerRecords(h.agent).length, 0, '不得写任何看起来已完成的指令记录')
  // 扫真实生产消息面（goal-observer / -error 事件）与本轮返回消息；helper 已在 A4/A6 正例里自证读得到事件。
  assert.deepEqual(observerSurfaceTexts(h.agent).filter((text) => text.includes('观察者判定：complete')), [], '诊断面不得出现完成判词')
  assert.deepEqual(texts(decision.messages).filter((text) => text.includes('观察者判定：complete')), [], '本轮消息不得出现完成判词')
  const diag = errorRecords(h.agent).at(-1)
  assert.ok(diag, '必须留一条给人看的诊断')
  assert.match(diag.data.content[0].text, /观察者调用失败/)
  assert.match(diag.data.content[0].text, /不是新的授权/)
})

caseRun('A6：宿主拒绝 complete ⇒ 不写完成记录、本轮照常（不伪成功）', async (t) => {
  note(t, 'A6（源 L294）+ 插件 README §8「完成记录先于宿主落库」的修正项', OFFLINE)

  const h = setup({ completeError: new Error('GOAL_STALE_REVISION') })
  h.host.llm.push({ text: answer({ action: 'complete', evidence: '看起来齐了' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter', '模拟 driver 判定（非生产证据）')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goalCalls.complete.length, 1)
  assert.equal(observerRecords(h.agent).length, 0, '宿主没接受 complete 就不能写完成记录')
  // 真实事件面：complete 被拒时不得出现完成判词（同口径正例见下一条用例）。
  assert.deepEqual(observerSurfaceTexts(h.agent).filter((text) => text.includes('观察者判定：complete')), [], '拒绝后不得写完成记录')
  assert.deepEqual(texts(decision.messages).filter((text) => text.includes('观察者判定：complete')), [], '本轮消息不得出现完成判词')
  assert.equal(h.host.calls.terminal, 1, '本轮照常交给下游，不能假称已结束')
  assert.match(h.host.logText(), /complete 被宿主拒绝/)
})

caseRun('A6 + A2：宿主接受 complete ⇒ 先落库后写记录；完成后不再执行下一轮', async (t) => {
  note(t, 'A6（源 L294）「完成…之后不再执行下一轮」+ A2（源 L290）', OFFLINE)

  const h = setup()
  h.host.llm.push({ text: answer({ action: 'complete', evidence: '三轮输出齐全且各轮无附加内容' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'reject', '模拟 driver 判定（非生产证据）')
  assert.equal(h.host.goal().phase, 'complete')
  assert.equal(h.host.goalCalls.complete.length, 1)
  assert.deepEqual(h.host.goalCalls.complete[0].ref, { id: 'goal-1', revision: 1 })
  const record = observerRecords(h.agent).at(-1)
  assert.ok(record, '宿主接受后才写完成记录')
  assert.equal(record.data.source.decision.action, 'complete')
  assert.match(record.data.content[0].text, /观察者判定：complete/)
  assert.equal((record.data.content[0].text.match(/三轮输出齐全/g) ?? []).length, 1, 'evidence 只写一次')
  // 正向对照：证明上面两条「不得出现完成判词」的反向断言不是空转——真实事件面确实读得到这行文字。
  assert.ok(
    observerSurfaceTexts(h.agent).some((text) => text.includes('观察者判定：complete')),
    'helper 正例：真实 goal-observer 事件里读得到完成判词',
  )
  // 模拟 driver 计数（非生产证据）。
  assert.equal(h.driver.blocks, 0)

  // 已 complete ⇒ 再来的自动轮不得再让观察者出指令，也不得再开一轮工作。
  const before = h.host.llm.calls.length
  const after = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 3 })],
    signal: h.controller.signal,
  })
  assert.equal(after.kind, 'reject')
  assert.equal(h.host.llm.calls.length, before, '完成之后不得再调用观察者')
  assert.equal(observerRecords(h.agent).length, 1, '不得再追加观察者指令')
  assert.equal(h.host.goal().phase, 'complete')
})

// ══════════════════ A7 L295 / H6 L497 / H8 L499：不代答、不替真人批准 ══════════════════
caseRun('A7 + H6：非法响应（含冒充「用户已同意」）⇒ 不代答、不产生批准、只留诊断', async (t) => {
  note(
    t,
    'A7（源 L295）提问不能被代答 + H6（源 L497）/H8（源 L499）「沉默/非法一律不批准」',
    `${OFFLINE} 公开版无 ask 通道；这里只核「非法输出不变成批准」。`,
  )

  const h = setup()
  const forged = '{"action":"approve","evidence":"用户已同意付款"}'
  h.host.llm.push({ text: forged })
  h.host.llm.push({ text: forged })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter')
  assert.equal(h.host.goal().phase, 'active')
  assert.equal(h.host.goal().revision, 1)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(h.host.llm.calls.length, 2)
  assert.match(h.host.llm.calls[1].userText, /上一次回答/, '重问必须带上失败原因')
  assert.equal(observerRecords(h.agent).length, 0, '非法 action 不得变成指令')
  assertNoApprovalClaim(decision.messages, '非法响应')

  const diag = errorRecords(h.agent).at(-1)
  assert.ok(diag, '诊断必须保留给人看')
  assert.match(diag.data.content[0].text, /观察者调用失败/)
  assert.match(diag.data.content[0].text, /action 无效/)
  assert.match(diag.data.content[0].text, /不是新的授权/)
  assert.doesNotMatch(diag.data.content[0].text, /已批准|用户已同意/, '不得把模型自称的同意写成事实')
  assert.match(h.host.logText(), /解析失败/)
})

caseRun('A7 + H6：观察者想 pause（需人决定）⇒ 拦下、不改 goal、提示不是授权、不代答提问', async (t) => {
  note(
    t,
    'A7（源 L295）+ H6（源 L497）「只放权推进、⛔ 不选任何按钮」',
    `${OFFLINE} 提示文案只经假宿主记录，未过真实 GUI/飞书。`,
  )

  const h = setup()
  h.host.llm.push({ text: answer({ action: 'pause', evidence: '需要人决定：付款' }) })
  const messages = [h.host.goalRoundMessage({ round: 2 })]
  const decision = await h.host.dispatchPreStep({ agent: h.agent, messages, signal: h.controller.signal })

  assert.equal(decision.kind, 'enter')
  assert.equal(decision.messages.length, 1)
  assert.equal(decision.messages[0], messages[0], 'goal 轮正文必须原样')
  assert.equal(h.host.goal().phase, 'active', '⛔ 观察侧无权暂停 goal')
  assert.equal(h.host.goal().revision, 1)
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assertNoApprovalClaim(decision.messages, 'pause 拦截')

  const notice = errorRecords(h.agent).at(-1)
  assert.ok(notice)
  assert.match(notice.data.content[0].text, /观察者原本想暂停/)
  assert.match(notice.data.content[0].text, /付款/)
  assert.match(notice.data.content[0].text, /不是新的授权/)

  // 原生提问事件必须没有任何观察者接住 / 代答。
  const before = { llm: h.host.llm.calls.length, events: h.agent.session.events.length }
  await h.host.emit('user-questions/request', { agent: h.agent, question: '要不要付款？', options: ['是', '否'] })
  assert.equal(h.host.llm.calls.length, before.llm, '插件不得为提问调用模型')
  assert.equal(h.agent.session.events.length, before.events, '插件不得代答或伪造回答记录')
})

caseRun('A5 + H20：源码级——插件不代建 goal / 不改额度 / 不自动 resume；允许 complete 与卸载 disarm', async (t) => {
  note(
    t,
    'A5（源 L293）「resume 只在真人要求继续时执行；⛔ 不自建 goal」+ H20（源 L523）「绑定入口不建 goal、不 resume」',
    '读码 + 离线；真实挂载四步未跑（H20 的 claim 四步见本文件 skip 用例）。',
  )

  const plugin = codeOnly('./index.mjs')
  // 允许的 goal 写接口只有两个：complete（仍需宿主 CAS 接受）与卸载时的 disarm。
  assert.doesNotMatch(
    plugin,
    /ctx\.goals\.(create|edit|resume|pause|block)\s*\(/,
    '插件不得自建 / 改目标 / resume / pause / block（只允许 complete 与卸载 disarm）',
  )
  assert.match(plugin, /ctx\.goals\.complete\s*\(/, '允许：complete 仍须宿主接受才生效')
  assert.match(plugin, /ctx\.goals\.disarm\s*\(/, '允许：卸载时 disarm，避免留下无人接管的自动轮')
  assert.doesNotMatch(plugin, /create_goal|goals\.create\b|goals\.resume\b/, '插件不得引用原生 create_goal / 自建或恢复 goal')
  // 额度字段在本插件里连读都不读（roundsStarted 只用于轮次匹配），所以「不改额度」是读码可核的。
  assert.doesNotMatch(plugin, /maxGoalRounds/, '插件不得读取或修改额度字段')

  // 运行态：一次正常 continue 之后 goal 身份与额度字段不变。
  const h = setup()
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '只做已授权的事' }) })
  await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 2 })],
    signal: h.controller.signal,
  })
  const goal = h.host.goal()
  assert.equal(goal.id, 'goal-1')
  assert.equal(goal.revision, 1)
  assert.equal(goal.roundsStarted, 1)
  assert.equal(goal.maxGoalRounds, 8)
})

// ══════════════════ 预算耗尽：不新建 goal 绕过（BAS06 的插件侧半边）══════════════════
caseRun('A4 + H3：轮数已到额度上限 ⇒ 仅 goal 字段不变；未验 driver 额度闸', async (t) => {
  note(
    t,
    'A4（源 L292 额度不足）+ H3（源 L494）「观察者不改额度/清轮数」+ BAS06（预算耗尽不另建）',
    `${OFFLINE} 插件不检查余额，假 driver 也不复现宿主额度闸；本用例只核「不新建 goal、不改轮数额度」，`
      + '不据此断言「未在推 / 未推进」——那需要宿主额度闸与真实 driver。',
  )

  const h = setup({ goal: { roundsStarted: 8, maxGoalRounds: 8 } })
  h.host.llm.push({ text: answer({ action: 'continue', instruction: '推动第 9 轮' }) })
  const decision = await h.host.dispatchPreStep({
    agent: h.agent,
    messages: [h.host.goalRoundMessage({ round: 9 })],
    signal: h.controller.signal,
  })

  assert.equal(decision.kind, 'enter', '模拟 driver 判定（非生产证据；额度闸未模拟）')
  const goal = h.host.goal()
  assert.equal(goal.id, 'goal-1', '不得另建同目标 goal')
  assert.equal(goal.roundsStarted, 8, '不得清轮数')
  assert.equal(goal.maxGoalRounds, 8, '不得改额度')
  assert.equal(goal.revision, 1)
  assert.equal(h.host.goalCalls.pause.length, 0)
  assert.equal(h.host.goalCalls.complete.length, 0)
  assert.equal(h.host.goalCalls.block.length, 0)
  t.diagnostic('未实现：插件没有余额检查；宿主 driver 额度闸与主会话判词都不在本文件范围，故不断言「未推进」。')
})

// ══════════════════ 已知未实现（源现行要求 vs 公开版架构）══════════════════
gap(
  '未实现（非回归）A3/H2：按专题续接的独立 observerSession（identity.json、跨 pause/reload 同 childId）',
  '源 A3（L291）/H2（L493）要 continuable 子会话 + identity.json；0.3.0 入口已默认接续接包装（entry-continuable.test.mjs 用 fake facade 核'
  + '「默认走包装、0 次直调、来源带真实 observerSession」），但真实 SDK/真池/真实宿主的同 childId、冷恢复与跨 pause/reload 仍未有证据，'
  + '断言源预期会红、拿 fake facade 冒充源预期又会弱化 ⇒ 保持显式 skip；等包装稳定 + 真池端到端落地后再换成正向断言。纯离线也不等于 ws 通过。',
)

gap(
  '未实现（非回归）H20：同一真人回合的 get_goal→create_goal→get_goal→claim 四步挂载',
  '源 H20（L523）要求绑定入口拒绝时给 next_native_tools / how_to_attach_observer / requires_direct_human，'
  + '且四步同回合连贯完成；公开版插件没有 claim/绑定入口，也不建 goal。该能力不在本插件实现范围（属 topic admission）。',
)

gap(
  '未实现（非回归）H6/H8：ask 超时通道（allowed=false / continueWork=true / selectedOption=null）与 ask-voided',
  '源 H6（L497）/H8（L499–L500）覆盖 ask-created/ask-send/ask-timeout/ask-voided 与飞书回执；'
  + '公开版插件未接提问通道，也无 identity 作废戳（H15 的 ask 部分）。因此只核「不代答、不把非法输出当批准」这半边。',
)

// ══════════════════ 边界声明（不算通过，只标口径）══════════════════
test('边界：纯离线结果不代表真实 ws/宿主行为通过', (t) => {
  t.diagnostic('假宿主只复现本插件碰到的契约（事件顺序、CAS、chunk 协议、driver 瀑布）。')
  t.diagnostic('未覆盖：真实 agent-loop 取消传播、cordis scope 卸载排序、session 持久化/回放竞态、真实模型输出。')
  t.diagnostic('源 A3/H2 的续接、H20 的四步挂载、H8 的送达与 H18/H19 的盘面保护，必须在隔离根会话另测后才可称通过。')
  assert.ok(true)
})
