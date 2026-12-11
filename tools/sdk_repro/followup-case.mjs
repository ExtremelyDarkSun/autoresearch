// r396 ask-followup：把已冻结并 11/11 验证的 followup→pre-step 场景接入现有 sdk_repro case 机制。
// 只复用 cases.mjs 已加载的 SDK modules 与 CLI 传入的 plugin/profile/out 坐标；不重复构建 SDK/profile。
// 固定本地 scripted provider + fake sender；无网络、无真实发送、无真实模型/Host/profile。
// 11 条判据与 temp 冻结场景 ee34857f… 同义：source 四戳三处一致、notice 进真实 request 且历史块不增长、
// 原始+重放两次 claim、重放被 consumeTimeout 过滤（timeout user 事件仍 1）、ask-voided 非批准、human 新 id 保留。
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const NOTICE_TEXT = '提问等待已结束。'
const VOIDED_TEXT = '观察者问人超时结论已作废'
const HUMAN_MARKER = 'R330-HUMAN-KEEP-MARKER'
const OBSERVER_ASK = JSON.stringify({
  action: 'continue',
  instruction: '继续既有权限内的有效工作。',
  evidence: 'R330-OBSERVER-EVIDENCE：需要真人决定预算上限。',
  ask: [{ q: 'R330-ASK-MARKER 预算上限选哪个？', options: ['A=100', 'B=200'], requiresHuman: true }],
})

const textOf = content => {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content
    .filter(block => block?.type === 'text' && typeof block.text === 'string')
    .map(block => block.text).join('\n')
  return ''
}
const countBlocks = (messages, needle) => messages
  .filter(message => textOf(message?.content).includes(needle)).length
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function waitFor(fn, timeoutMs = 60_000, stepMs = 20) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const value = fn()
    if (value) return value
    await sleep(stepMs)
  }
  return null
}
const textChunks = text => [
  { type: 'block-start', index: 0, blockType: 'text' },
  { type: 'text-delta', index: 0, text },
  { type: 'block-end', index: 0, block: { type: 'text', text } },
  { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } },
  { type: 'finish', reason: { kind: 'stop' } },
]
const pick = (source, fields) => Object.fromEntries(fields.map(key => [key, source?.[key]]))

export async function runAskFollowup({ mods, pluginRoot, profileDir, outDir, log, record }) {
  const sessions = path.join(path.dirname(outDir), 'sessions')
  const projectRoot = path.join(path.dirname(outDir), 'project')
  for (const dir of [sessions, projectRoot, outDir]) mkdirSync(dir, { recursive: true })

  const { Context } = mods.cordis
  const ctx = new Context()
  const state = {
    requests: [], preSteps: [], notifierSpawnCount: 0, notifierArgv: null,
    replayQueued: false, humanQueued: false, replayIds: null, humanId: null, claims: [],
  }
  const results = { case: 'ask-followup' }
  let fakeNow = 1_000_000
  let parent
  let insertedMessage = null

  class ScriptedModel extends mods.llm.LlmAdapter {
    async * stream(options) {
      const messages = options.messages
      const request = {
        index: state.requests.length,
        sessionId: options.sessionId ?? '',
        noticeBlocks: countBlocks(messages, NOTICE_TEXT),
        voidedBlocks: countBlocks(messages, VOIDED_TEXT),
        humanBlocks: countBlocks(messages, HUMAN_MARKER),
        messagesRaw: messages.map(message => ({
          role: message.role, content: structuredClone(message.content), hasSource: Boolean(message.source),
        })),
      }
      state.requests.push(request)
      if (request.sessionId) {
        if (request.noticeBlocks > 0 && !state.replayQueued && insertedMessage) {
          state.replayQueued = true
          state.replayIds = { original: insertedMessage.id, replayed: randomUUID() }
          parent.followup({ ...structuredClone(insertedMessage), id: state.replayIds.replayed })
        }
        if (request.voidedBlocks > 0 && !state.humanQueued) {
          state.humanQueued = true
          state.humanId = randomUUID()
          parent.followup({
            id: state.humanId, role: 'user', source: { kind: 'user' },
            content: [{ type: 'text', text: `${HUMAN_MARKER} 本人插话，保留。` }],
          })
        }
      }
      for (const chunk of textChunks(request.sessionId ? '本轮继续。' : OBSERVER_ASK)) yield chunk
    }
  }

  const plugin = await import(pathToFileURL(path.join(pluginRoot, 'index.mjs')).href)
  const model = new ScriptedModel()
  const sessionEvents = () => parent.session.snapshotEvents()
  const timeoutUserEvents = () => sessionEvents()
    .filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal-observer-ask-timeout')
  const humanUserEvents = () => sessionEvents()
    .filter(e => e.type === 'user/message' && e.data?.source?.kind === 'user')
  const inboxInserts = () => sessionEvents()
    .filter(e => e.type === 'agent/inbox/spliced')
    .flatMap(e => e.data?.inserted ?? [])
    .filter(m => m?.source?.kind === 'goal-observer-ask-timeout')
  const askEvents = () => sessionEvents().filter(e => e.type === 'goal-observer/ask-event')
  const fieldNames = ['askId', 'instanceId', 'goalEpoch', 'recordGeneration', 'goalId', 'revision']

  try {
    await mods.testkit.mountAgentLoopTestDependencies(ctx, { systemPrompt: { personaPrefix: 'r396 ask-followup 探针。' } })
    await ctx.plugin(mods.agentLoop.default, { agents: [] })
    await ctx.plugin(mods.sandbox.default)
    await ctx.plugin(mods.persistence.default, { root: sessions })
    await ctx.plugin(mods.sessionQuery.default)
    await ctx.plugin(mods.goal.default)
    ctx.llm.registerAdapter(['mock'], model)
    plugin.__setObserverSpawn((exe, notifierArgv) => {
      state.notifierSpawnCount += 1
      state.notifierArgv = notifierArgv
      const child = new EventEmitter()
      child.stdout = new EventEmitter()
      child.stderr = new EventEmitter()
      for (const stream of [child, child.stdout, child.stderr]) stream.unref = () => {}
      const receipt = JSON.stringify({
        mode: 'commit', sent: true, returncode: 0,
        stdout: JSON.stringify({ ok: true, data: { message_id: 'om_probe_followup_final_0001' } }),
      })
      setTimeout(() => {
        child.stdout.emit('data', Buffer.from(receipt, 'utf8'))
        child.emit('close', 0)
      }, 2)
      return child
    })
    plugin.__setObserverClock(() => fakeNow)
    plugin.__setObserverTimers({
      setTimer(fn, ms) {
        return setTimeout(() => { fakeNow = Math.max(fakeNow + Math.max(ms ?? 0, 0) + 1, fakeNow + 120_001); fn() }, 5)
      },
      clearTimer: clearTimeout,
    })
    const disposer = await plugin.apply(ctx, {
      enabled: true, mode: 'stateless', provider: 'mock', model: 'mock',
      objectivePrefix: '[观察者]', identityPath: path.join(path.dirname(outDir), 'identity.json'),
      profileDir, timeoutMs: 30_000,
      notification: { enabled: true, command: ['C:\\fake\\sender.exe', '--commit', 'text', '--chat-id', 'oc_fake'], cwd: profileDir },
    })
    await ctx.plugin(mods.roundDriver)
    parent = await ctx.agentLoop.create(`r396-followup-${Date.now().toString(36)}`,
      { provider: 'mock', model: 'mock' }, { cwd: projectRoot })
    results.parent_session = parent.id

    ctx.on('agent/inbox/claimed', ({ agent, message }) => {
      if (agent !== parent || message?.source?.kind !== 'goal-observer-ask-timeout') return
      state.claims.push({ id: message.id, source: structuredClone(message.source) })
    })
    ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
      if (agent === parent && Array.isArray(messages)) {
        state.preSteps.push({
          timeoutSources: messages.filter(m => m?.source?.kind === 'goal-observer-ask-timeout')
            .map(m => ({ id: m.id, source: structuredClone(m.source) })),
          humanInputs: messages.filter(m => m?.source?.kind === 'user').map(m => m.id),
        })
      }
      return next()
    })

    ctx.goals.create(parent, { objective: '[观察者] 专题：r396-followup。', maxGoalRounds: 4 })

    const firstNotice = await waitFor(() => {
      const idx = state.requests.findIndex(r => r.sessionId && r.noticeBlocks > 0)
      if (idx >= 0) {
        insertedMessage = inboxInserts()[0] ? structuredClone(inboxInserts()[0]) : null
        return idx
      }
      return null
    })
    record('notice marker 进入真实父 provider request（raw messages 可独立重算）', firstNotice !== null,
      { firstNotice, requests: state.requests.length })

    const voided = await waitFor(() => askEvents().find(e => e.data?.type === 'ask-voided'), 30_000)
    const voidedRequest = await waitFor(() => state.requests.find(r => r.sessionId && r.voidedBlocks > 0), 30_000)
    const humanEvent = await waitFor(() => humanUserEvents()[0], 30_000)
    const humanRequest = await waitFor(() => state.requests.find(r => r.sessionId && r.humanBlocks > 0), 30_000)
    await sleep(200)

    const inserts = inboxInserts()
    const timeoutUsers = timeoutUserEvents()
    const humanUsers = humanUserEvents()
    const baseSource = inserts[0]?.source ?? timeoutUsers[0]?.data?.source ?? null
    const baseFields = pick(baseSource, fieldNames)
    const preStepSources = state.preSteps.flatMap(step => step.timeoutSources)
    results.raw = {
      inbox_spliced: inserts.map(m => ({ id: m.id, source: m.source, text: textOf(m.content) })),
      claims: state.claims, pre_steps: state.preSteps,
      timeout_user_events: timeoutUsers.map(e => ({ seq: e.seq, id: e.data?.id, source: e.data.source, text: textOf(e.data.content) })),
      human_user_events: humanUsers.map(e => ({ seq: e.seq, id: e.data?.id, source: e.data.source, text: textOf(e.data.content) })),
      ask_events: askEvents().map(e => ({ seq: e.seq, data: e.data })),
      requests: state.requests, replay_ids: state.replayIds, human_id: state.humanId,
      notifier_spawn_count: state.notifierSpawnCount, notifier_argv: state.notifierArgv,
      goal: (() => { const g = ctx.goals.get(parent); return g ? { phase: g.phase, roundsStarted: g.roundsStarted } : null })(),
    }
    // 同线程内存事件验证：不承诺 session 磁盘 JSONL flush（磁盘文件不在本 case 判据内）。
    results.storage_scope = 'same-thread in-memory Session.snapshotEvents(); disk JSONL flush not claimed'

    record('askNotice 四戳齐全有效（实际 lifecycle source，不手造）',
      Boolean(baseSource) && typeof baseFields.askId === 'string' && baseFields.askId !== ''
        && typeof baseFields.instanceId === 'string' && baseFields.instanceId !== ''
        && Number.isSafeInteger(baseFields.goalEpoch) && Number.isSafeInteger(baseFields.recordGeneration)
        && Number.isSafeInteger(baseFields.revision), baseFields)
    record('raw 三处 source 逐字段一致：inbox spliced / pre-step 输入 / timeout user-message',
      inserts.length >= 1 && timeoutUsers.length >= 1 && preStepSources.length >= 1
        && JSON.stringify(pick(inserts[0].source, fieldNames)) === JSON.stringify(baseFields)
        && JSON.stringify(pick(timeoutUsers[0].data.source, fieldNames)) === JSON.stringify(baseFields)
        && preStepSources.some(item => JSON.stringify(pick(item.source, fieldNames)) === JSON.stringify(baseFields)),
      { inserts: inserts.length, timeoutUsers: timeoutUsers.length, preStepSources: preStepSources.length })
    record('notice 首次出现在父 provider request，且其后 request 的历史 block 数不增长（<=1）',
      firstNotice !== null && state.requests.every(r => r.noticeBlocks <= 1)
        && state.requests[firstNotice].noticeBlocks === 1,
      state.requests.map(r => ({ i: r.index, session: Boolean(r.sessionId), notice: r.noticeBlocks, voided: r.voidedBlocks, human: r.humanBlocks })))
    record('原始+重放两个真实 claim 均被本 case dispatch 捕获，且都指向本 parent source kind',
      inserts.length >= 2 && state.claims.length >= 2
        && state.claims.every(c => c.source?.askId === baseFields.askId),
      { inserts: inserts.length, claims: state.claims.map(c => ({ id: c.id, askId: c.source?.askId })) })
    record('重放使用同 source 但换 id（记录原始/重放 id），非 SDK id 去重',
      Boolean(state.replayIds) && state.replayIds.replayed !== state.replayIds.original, state.replayIds)
    record('重放轮被 consumeTimeout 过滤：新增 timeout user/message 始终 1 条（入队≠入模型）',
      timeoutUsers.length === 1 && state.preSteps.filter(step => step.timeoutSources.length > 0).length >= 2,
      { timeoutUserEvents: timeoutUsers.length, preStepsWithTimeout: state.preSteps.filter(step => step.timeoutSources.length > 0).length })
    record('ask-voided 事件真实存在且 askId/instanceId 与 base source 匹配（非批准提示）',
      Boolean(voided) && voided.data.askId === baseFields.askId
        && voided.data.instanceId === baseFields.instanceId
        && voided.data.outcome?.allowed === false && voided.data.outcome?.selectedOption === null,
      voided?.data ?? null)
    record('重放轮父 provider request 出现作废/非批准提示块', Boolean(voidedRequest),
      voidedRequest ? { index: voidedRequest.index } : null)
    record('human 新增 user/message 事件 1 条、新 id、source kind=user，后续请求保留 human block=1 且 timeout 事件仍 1',
      humanUsers.length === 1 && humanUsers[0].data.id === state.humanId
        && humanUsers[0].data.source?.kind === 'user'
        && Boolean(humanRequest) && humanRequest.humanBlocks === 1 && timeoutUsers.length === 1,
      { humanId: state.humanId, requestIndex: humanRequest?.index ?? null })
    record('notifier 只 spawn 一次（计数==1），argv 末尾是完整问题文本',
      state.notifierSpawnCount === 1 && Array.isArray(state.notifierArgv)
        && String(state.notifierArgv.at(-1)).includes('R330-ASK-MARKER'),
      { count: state.notifierSpawnCount })

    writeFileSync(path.join(outDir, 'followup-raw.json'), JSON.stringify(results, null, 2) + '\n')
    log('ask-followup 完成', { requests: state.requests.length, checks: state.requests.length })
    try { await disposer?.() } catch { /* dispose 不改变已收集判据 */ }
    return results
  } finally {
    try { await ctx.fiber.dispose() } catch (error) { log('dispose context failed', error?.message ?? String(error)) }
  }
}
