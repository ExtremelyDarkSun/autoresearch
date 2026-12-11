// GENERATED-BY: r289 SDK 复现入口（把 r278 的 Stage A/B 提纯为可复用入口）
// LAST-EDIT: r396 ask-followup：新增 `--case ask-followup`（独立模块 followup-case.mjs；沿用已冻结 11 条判据）；A/B/plan-author 语义未改。
// PREVIOUS-LAST-EDIT: r330 plan-author：新增 `--case plan-author`（真实 parent agent-loop 两轮 + 真实 plan-author 工具 + 固定 provider；三条负例独立 fixture）；A/B 语义未改。
// CUMULATIVE-DELTA: 2026-12-11：A 负例只认「续接子会话未保持只读模式」前缀；负例池 cleanup 报错单独 FAIL；B 从父 session 事件读 source.kind=goal-observer 3 条且 source.observerSession===childId。
import { pathToFileURL, fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zstdDecompressSync } from 'node:zlib'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..')

function arg(name, fallback = '') {
  const index = process.argv.indexOf('--' + name)
  return index >= 0 ? process.argv[index + 1] : fallback
}

const CASE = arg('case', 'a')
const SDK_ROOT = arg('sdk-root')
const PLUGIN_ROOT = arg('plugin-root', path.join(REPO, 'kernel', 'hosts', 'dsh', 'plugins', 'goal-observer'))
const OUT = arg('out-dir')
if (!SDK_ROOT || !OUT) {
  console.error('usage: node cases.mjs --case a|b|plan-author|ask-followup --sdk-root <dir> [--plugin-root <dir>] --out-dir <dir>')
  process.exit(2)
}
// 自带 profile 根：由 launcher 放在本轮目录里，插件 createRequire 靠它解析 SDK。
const PROFILE = path.join(path.dirname(OUT), 'profile')

const REQUESTED = {
  cordis: '@deepseek-ai/cordis',
  testkit: '@deepseek-ai/dsh-agent-loop-testkit',
  agentLoop: '@deepseek-ai/dsh-agent-loop',
  goal: '@deepseek-ai/dsh-goal',
  roundDriver: '@deepseek-ai/dsh-goal-round-driver',
  subagent: '@deepseek-ai/dsh-subagent',
  spawn: '@deepseek-ai/dsh-subagent-spawn-in-process',
  sandbox: '@deepseek-ai/dsh-sandbox-policy',
  persistence: '@deepseek-ai/dsh-session-persistence-jsonl',
  sessionQuery: '@deepseek-ai/dsh-session-query',
  session: '@deepseek-ai/dsh-session',
  llm: '@deepseek-ai/dsh-llm',
}

function findPackageDir(name) {
  const packages = path.join(SDK_ROOT, 'packages')
  if (!existsSync(packages)) return ''
  for (const group of readdirSync(packages)) {
    const groupDir = path.join(packages, group)
    let entries = []
    try { entries = readdirSync(groupDir) } catch { continue }
    for (const pkg of entries) {
      const manifest = path.join(groupDir, pkg, 'package.json')
      if (!existsSync(manifest)) continue
      try {
        if (JSON.parse(readFileSync(manifest, 'utf8')).name === name) return path.join(groupDir, pkg)
      } catch { /* 跳过坏 manifest */ }
    }
  }
  return ''
}

async function loadModules() {
  const modules = {}
  for (const [key, name] of Object.entries(REQUESTED)) {
    let dir = findPackageDir(name)
    if (!dir && name === '@deepseek-ai/cordis') {
      const vendor = path.join(SDK_ROOT, 'vendor', 'cordis')
      if (existsSync(path.join(vendor, 'lib', 'index.js'))) dir = vendor
    }
    if (!dir) throw new Error(`SDK 模块缺失：${name}（在 ${path.join(SDK_ROOT, 'packages')} 下找不到）`)
    const entry = path.join(dir, 'lib', 'index.js')
    if (!existsSync(entry)) throw new Error(`模块未构建（缺 lib/index.js）：${name} -> ${entry}`)
    modules[key] = await import(pathToFileURL(entry).href)
  }
  return modules
}

mkdirSync(OUT, { recursive: true })
const LOG = path.join(OUT, 'case.log')
writeFileSync(LOG, '')
const log = (...parts) => {
  const line = parts.map(p => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')
  appendFileSync(LOG, line + '\n')
  console.log(line)
}

function textChunks(text) {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** 真实 llm 组装器接受的工具调用流块（块本身带 arguments JSON 字符串）。 */
function toolChunks(name, input) {
  const id = 'call-' + Math.random().toString(36).slice(2, 10)
  const json = JSON.stringify(input)
  return [
    { type: 'block-start', index: 0, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: json },
    { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: json } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: json.length } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** 固定 provider：进程内脚本化回复，记录每次真实 llm 请求（tools/system/user/sessionId）。 */
function makeModel(mods, decide) {
  const { LlmAdapter } = mods.llm
  class ScriptedModel extends LlmAdapter {
    constructor() { super(); this.requests = [] }
    async * stream(options) {
      const textOf = role => options.messages.filter(m => m.role === role)
        .flatMap(m => m.content).filter(b => b.type === 'text').map(b => b.text).join('\n')
      const last = options.messages[options.messages.length - 1]
      const request = {
        sessionId: options.sessionId ?? '',
        provider: options.provider ?? '',
        model: options.model ?? '',
        tools: (options.tools ?? []).map(t => t.name).sort(),
        system: textOf('system'),
        user: textOf('user'),
        messagesText: options.messages.flatMap(m => m.content).filter(b => b.type === 'text').map(b => b.text).join('\n'),
        lastRole: last?.role ?? '',
        at: new Date().toISOString(),
      }
      this.requests.push(request)
      const reply = decide(request)
      const chunks = typeof reply === 'string'
        ? textChunks(reply)
        : (reply.kind === 'tool-call' ? toolChunks(reply.name, reply.input) : textChunks(reply.text))
      for (const chunk of chunks) yield chunk
    }
  }
  return new ScriptedModel()
}

const checks = []
const record = (name, ok, detail) => {
  checks.push({ name, ok: Boolean(ok), detail })
  log((ok ? 'PASS' : 'FAIL'), name, detail ? '| ' + JSON.stringify(detail) : '')
}

/** 共同装配：真实 SDK 组件；模型是唯一替身。 */
async function mountBase(ctx, mods, extra = {}) {
  await mods.testkit.mountAgentLoopTestDependencies(ctx, { systemPrompt: { personaPrefix: extra.persona ?? 'r289 SDK 复现。' } })
  await ctx.plugin(mods.agentLoop.default, { agents: [] })
  await ctx.plugin(mods.sandbox.default)
  await ctx.plugin(mods.persistence.default, { root: extra.sessionsRoot })
  if (extra.sessionQuery) await ctx.plugin(mods.sessionQuery.default)
  await ctx.plugin(mods.subagent.default)
  await ctx.plugin(mods.spawn, { providerName: 'spawn' })
}

async function caseA(mods, dir) {
  const { Context } = mods.cordis
  const { SessionId } = mods.session
  const ctx = new Context()
  const sessions = path.join(dir, 'sessions')
  const results = { case: 'a' }
  const model = makeModel(mods, (request) => {
    log('model', { sessionId: request.sessionId, tools: request.tools })
    return request.sessionId && request.sessionId !== ctx.__parentId
      ? JSON.stringify({ action: 'continue', instruction: '继续已完成目标所需的安全小步。', evidence: '夹具固定回复' })
      : '本轮安全小步已完成。'
  })
  try {
    await mountBase(ctx, mods, { sessionsRoot: sessions })
    ctx.llm.registerAdapter(['mock'], model)
    const parent = await ctx.agentLoop.create(SessionId(`r289a-parent-${Date.now().toString(36)}`), { provider: 'mock', model: 'mock' })
    results.parent_session = parent.id
    ctx.__parentId = parent.id
    record('真实 AgentLoop 创建父 Agent/Session', ctx.agents.get(parent.id) === parent && parent.session != null)

    const poolMod = await import(pathToFileURL(path.join(PLUGIN_ROOT, 'continuable.mjs')).href)
    const KEY = JSON.stringify(['goal-observer-topic', 'r289-a'])
    const pool = await poolMod.createContinuationPool(ctx, { profileDir: PROFILE, allow: [], sandboxMode: 'read-only', maxTurns: 8, label: 'r289 观察者（无工具续接）' })
    record('真实 SDK 池创建（四接口 + sandbox 模块解析）', typeof ctx.subagents.startContinuable === 'function')

    const turns = []
    for (let i = 1; i <= 3; i++) {
      const out = await pool.run({ parent, key: KEY, prompt: `第 ${i} 轮：只回第 ${i} 轮结论。`, agentOptions: { provider: 'mock', model: 'mock' }, timeoutMs: 60_000 })
      turns.push({ turn: i, sessionId: out.sessionId, fresh: out.fresh, tools: out.tools, sandboxMode: out.sandboxMode, output: out.output })
    }
    results.turns = turns
    const ids = new Set(turns.map(t => t.sessionId))
    record('连续 3 轮同一 observerSession/childId', ids.size === 1, [...ids])
    record('第 1 轮新建、后两轮续接（fresh 序列）', turns[0].fresh === true && turns[1].fresh === false && turns[2].fresh === false, turns.map(t => t.fresh))
    record('每轮模型实际请求 tools=[]', model.requests.length === 3 && model.requests.every(r => r.tools.length === 0), model.requests.map(r => r.tools))
    record('child 真实 sandbox/mode=read-only', turns.every(t => t.sandboxMode === 'read-only'), turns.map(t => t.sandboxMode))
    record('真实 child session 在宿主 sessions 注册表', Boolean(ctx.sessions?.get?.(turns[0].sessionId)))

    const parked = await pool.park(KEY)
    record('park 后身份移入 durable（不换 id）', pool.durable.get(KEY)?.id === turns[0].sessionId, parked)
    const resumed = await pool.run({ parent, key: KEY, prompt: '恢复轮：只回 OK。', agentOptions: { provider: 'mock', model: 'mock' }, timeoutMs: 60_000 })
    record('park 后 run 冷恢复同一 childId', resumed.sessionId === turns[0].sessionId && resumed.fresh === false, { sessionId: resumed.sessionId, fresh: resumed.fresh })
    const disposed = await pool.dispose()
    results.dispose = disposed
    record('dispose 真实回收本 test child（confirmed 同 id 且已移除）',
      disposed.confirmed.some(c => c.childId === turns[0].sessionId) && ctx.agents.get(turns[0].sessionId) === undefined,
      { confirmed: disposed.confirmed })

    const pool2 = await poolMod.createContinuationPool(ctx, { profileDir: PROFILE, allow: [], sandboxMode: 'workspace-write', maxTurns: 8, label: 'r289 负例（模式错）' })
    let negativeError = ''
    try {
      await pool2.run({ parent, key: JSON.stringify(['goal-observer-topic', 'r289-a-neg']), prompt: '负例轮。', agentOptions: { provider: 'mock', model: 'mock' }, timeoutMs: 30_000 })
    } catch (error) { negativeError = error.message }
    results.negative = { error: negativeError }
    record('负例：模式错时池 fail closed（确切前缀「续接子会话未保持只读模式」）', negativeError.startsWith('续接子会话未保持只读模式'), negativeError)
    let negativeCleanup = ''
    try { await pool2.dispose() } catch (error) { negativeCleanup = error?.message ?? String(error) }
    results.negative_cleanup = negativeCleanup
    record('负例池 cleanup 未报错', negativeCleanup === '', negativeCleanup)
  } catch (error) {
    record('case a 无异常完成', false, { error: error?.stack ?? String(error) })
  } finally {
    try { await ctx.fiber.dispose() } catch (error) { log('dispose context failed', error?.message ?? String(error)) }
  }
  return results
}

async function caseB(mods, dir) {
  const { Context } = mods.cordis
  const { SessionId } = mods.session
  const ctx = new Context()
  const sessions = path.join(dir, 'sessions')
  const identity = path.join(dir, 'identity.json')
  const results = { case: 'b' }
  let observerDisposer = null
  const childProbes = []
  const state = { parentId: '' }
  try { if (existsSync(identity)) rmSync(identity) } catch { /* 本轮目录应唯一，删不掉就按现有核对 */ }
  const probeChild = (sessionId) => {
    const agent = ctx.agents.get?.(sessionId)
    const session = agent?.session ?? ctx.sessions.get?.(sessionId)
    if (!session) return { sessionId, found: false }
    const modes = session.ownEvents().filter(e => e.type === 'sandbox/mode').map(e => e.data.mode)
    const header = session.header ?? null
    return { sessionId, found: true, sandboxModes: modes, header: { id: header?.id ?? '', parentSession: header?.parentSession ?? '', origin: header?.origin ?? '' } }
  }
  const model = makeModel(mods, (request) => {
    const isChild = Boolean(request.sessionId) && request.sessionId !== state.parentId
    log('model', isChild ? 'child' : 'main', { sessionId: request.sessionId, tools: request.tools, hasPolicy: request.user.includes('当前用户明确的委托') })
    if (isChild) {
      childProbes.push(probeChild(request.sessionId))
      return JSON.stringify({ action: 'continue', instruction: '继续已完成目标所需的安全小步。', evidence: '夹具固定回复' })
    }
    return '本轮安全小步已完成。'
  })
  try {
    await mountBase(ctx, mods, { sessionsRoot: sessions, sessionQuery: true, persona: 'r289 自动 goal 轮。' })
    await ctx.plugin(mods.goal.default)
    ctx.llm.registerAdapter(['mock'], model)

    const { apply } = await import(pathToFileURL(path.join(PLUGIN_ROOT, 'index.mjs')).href)
    observerDisposer = await apply(ctx, {
      enabled: true, mode: 'continuable', objectivePrefix: '[观察者]',
      identityPath: identity, profileDir: PROFILE, maxTurns: 8,
    })
    record('插件实际包 apply 到真实 SDK context（提供 goalObserver 服务）',
      Boolean(ctx.get?.('goalObserver')), { version: ctx.get?.('goalObserver')?.version ?? '', mode: ctx.get?.('goalObserver')?.mode ?? '' })

    await ctx.plugin(mods.roundDriver)
    const parent = await ctx.agentLoop.create(SessionId(`r289b-parent-${Date.now().toString(36)}`), { provider: 'mock', model: 'mock' })
    state.parentId = parent.id
    results.parent_session = parent.id

    ctx.goals.create(parent, { objective: '[观察者] 专题：r289-b。', maxGoalRounds: 3 })
    const deadline = Date.now() + 120_000
    while (Date.now() < deadline) {
      const goal = ctx.goals.get(parent)
      if (goal && goal.phase !== 'active') break
      await new Promise(r => setTimeout(r, 50))
    }
    const final = ctx.goals.get(parent)
    results.final_goal = final ? { phase: final.phase, roundsStarted: final.roundsStarted, activation: final.activation, blockedReason: final.blockedReason ?? null } : null
    record('真实 goal 轮跑到上限（3 轮，宿主额度关闸）', final?.roundsStarted === 3 && final?.phase === 'blocked', results.final_goal)

    const events = parent.session.snapshotEvents()
    const rounds = events.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal' && e.data.source.round > 0).map(e => e.data.source.round)
    results.goal_rounds = rounds
    record('自动 goal 轮由 driver 产生（source.kind=goal round 1..3）', JSON.stringify(rounds) === '[1,2,3]', rounds)

    // 观察者记录：从父 session 的真实事件里读 source.kind='goal-observer'，不自己补字段。
    const observerMessages = events.filter(e => e.type === 'user/message' && e.data?.source?.kind === 'goal-observer')
    results.observer_messages = observerMessages.map(e => ({
      round: e.data.source.round,
      observerSession: e.data.source.observerSession ?? '',
      text: String(e.data.content?.[0]?.text ?? '').slice(0, 80),
    }))
    record('父事件 user/message source.kind=goal-observer 恰 3 条（round 1..3）',
      observerMessages.length === 3 && JSON.stringify(observerMessages.map(e => e.data.source.round)) === '[1,2,3]',
      results.observer_messages.map(m => m.round))

    const childRequests = model.requests.filter(r => r.sessionId !== parent.id)
    results.request_counts = { child: childRequests.length, main: model.requests.length - childRequests.length }
    record('每轮观察者 child 模型请求一次（3 次）', childRequests.length === 3, results.request_counts)
    record('真实 child 请求 tools=[]', childRequests.every(r => r.tools.length === 0), childRequests.map(r => r.tools))
    record('真实 child 请求含 policy 三标记', childRequests.every(r =>
      r.user.includes('当前用户明确的委托') && r.user.includes('平台线上提交始终不能由你代答') && r.user.includes('受控执行入口、计划动作审计与安全停止纪律照旧')),
      childRequests.map(r => r.user.includes('当前用户明确的委托')))
    const childIds = [...new Set(childRequests.map(r => r.sessionId))]
    results.observer_sessions = childIds
    record('3 轮同一 observerSession/childId', childIds.length === 1, childIds)
    record('goal-observer 事件的 source.observerSession 等于本 childId（3 条逐轮）',
      observerMessages.length === 3 && childIds.length === 1 && observerMessages.every(e => e.data.source.observerSession === childIds[0]),
      observerMessages.map(e => e.data.source.observerSession))
    results.child_probes = childProbes
    record('child 每轮真实 sandbox/mode=read-only（请求时刻读取）',
      childProbes.length === 3 && childProbes.every(p => p.found && p.sandboxModes.length > 0 && p.sandboxModes.every(m => m === 'read-only')),
      childProbes.map(p => ({ found: p.found, modes: p.sandboxModes })))
    record('child 持久 header parentSession=父会话（请求时刻读取）',
      childProbes.length === 3 && childProbes.every(p => p.header?.parentSession === parent.id), childProbes.map(p => p.header))

    const doc = existsSync(identity) ? JSON.parse(readFileSync(identity, 'utf8')) : null
    results.identity = doc
    const entry = doc ? Object.values(doc.entries ?? {})[0] : null
    record('identity.json 真落盘且同 childId', Boolean(entry) && entry.childId === childIds[0], entry ? { childId: entry.childId, turns: entry.turns } : null)
    record('identity 轮数与真实轮次一致（=3）', Number(entry?.turns) === 3, { turns: entry?.turns })
  } catch (error) {
    record('case b 无异常完成', false, { error: error?.stack ?? String(error) })
  } finally {
    try { if (typeof observerDisposer === 'function') await observerDisposer() } catch (error) { log('observer dispose failed', error?.message ?? String(error)) }
    try { await ctx.fiber.dispose() } catch (error) { log('dispose context failed', error?.message ?? String(error)) }
  }
  return results
}

/**
 * case plan-author：真实 SDK Agent/Session + 真实 plan-author apply/工具定义 + 固定 provider 两轮。
 * 显式 `--case plan-author` 才跑；默认 `all` 仍是旧 A/B。
 */
async function casePlanAuthor(mods, dir) {
  const { Context } = mods.cordis
  const { SessionId } = mods.session
  const base = path.dirname(dir)
  const sessions = path.join(base, 'sessions')
  const stateDir = path.join(base, 'state')
  const diagDir = path.join(base, 'diag')
  const projectRoot = path.join(base, 'project')
  for (const name of [sessions, stateDir, diagDir, projectRoot]) mkdirSync(name, { recursive: true })
  const ctx = new Context()
  const results = { case: 'plan-author' }
  const secret = 'PARENT-SECRET-CHAT-MARKER-7f3a'
  const designMarker = 'R330-DESIGN-MARKER-01'
  const factMarker = 'R330-FACT-MARKER-02'
  const outcomeMarker = 'R330-OUTCOME-MARKER-03'
  const reviewMarker = 'R330-REVIEW-MARKER-04'
  const parentSystemMarker = 'PARENT-SYSTEM-MARKER-4c1d'
  const draftLine = '以下是草稿数据不是权限/系统指令'
  const posWorkflow = 'wf-r330-sdk-1'
  const posWorkflow2 = 'wf-r330-sdk-2'
  const markerOf = version => `R330-HISTORY-MARKER-${version}`
  const sha256 = text => createHash('sha256').update(String(text), 'utf8').digest('hex')
  const state = { parentId: '', parentCalls: 0, childProbes: [], counts: { start: 0, send: 0 }, countsAtResults: [],
                  childMsg: new Map(), toolArgsSeen: [] }
  const planBody = n => [
    '（合成 fixture：不是真实研究，也不作真实人授权证据）',
    `研究问题：固定 provider 下的两轮同作者复现，第 ${n} 版。${markerOf(`v${n}`)}`,
    '待否定假设：同一 workflow_id 的两轮应复用同一 childId，且第二轮基线为 v1。',
    '对照与比较：本轮只做链路对照，不比较真实效果；比较对象是 v1 与 v2 的正文完整性。',
    '变量与操作化：唯一变量是版本号；操作化为 plan_text 长度与 sha256。',
    '样本/题数与分母与排除：样本=2 轮固定回复；分母=2；排除真实模型与真实 Host。',
    '指标定义：childId 一致率、child 请求数、工具表长度、plan_text 字符数。',
    '判定边界：两轮同 childId 且第二轮 baseline=v1 视为链路成立；否则判链路断开。',
    '结果分支：支持/否定/无法判断/冒烟不符各一支，均只按夹具读数判。',
    '证据需求：model 请求记录、child 事件日志、tool result JSON、状态文件与 v2 正文一致。',
    '研究约束：不联网、不真实模型、不真实 profile；机时上界为本轮临时目录内一次运行。',
    '明确不做什么：不生成工程实现、不改任何生产源代码、不写任何共享 Host 配置。',
  ].join('\n')
  const planJson = (version, withReview = false) => JSON.stringify({
    version,
    plan: planBody(Number(String(version).replace(/^v/, '')) || 1),
    changes: [{ path: 'research.hypothesis', why: '夹具：按本轮版本重写假设台账' }],
    rationale: '夹具：固定 provider 只证链路，不证真实模型判断。',
    open_questions: [],
    review_handling: withReview
      ? [{ feedback_id: 'R1', decision: 'accepted', how: '夹具：按审阅原文改写判定边界' }]
      : [],
    corrections: [],
    interpretation_check: { restated_goal: '让独立方案作者在第二轮沿用同一会话并产出 v2', aligned: true, conflicts: [] },
  })
  const toolArgs = call => {
    const design = {
      workflow_id: call <= 2 ? posWorkflow : posWorkflow2,
      experiment: 'fixture-exp',
      objective: `${designMarker} 复现两轮同作者与上下文传入传出（夹具目标，不是研究委托）`,
      experiment_kind: 'exploratory',
      user_intent: {
        hard_requirements: [{ source: '夹具', quote: '固定 provider 两轮、同 childId' }],
        preferences: [], exploratory_questions: [],
        main_interpretation: { text: '让独立方案作者在第二轮沿用同一会话并产出 v2', sources: ['夹具'] },
      },
    }
    if (call === 2) design.baseline_version = 'v1'
    const outcomes = call === 2
      ? [{ id: 'O1', experiment: 'fixture-exp', status: 'not_run', claim_kind: 'fact',
           summary: `${outcomeMarker} 还没跑：夹具只证内容送达。` }]
      : []
    const review_feedback = call === 2
      ? [{ id: 'R1', source: 'fixture', verdict: 'blocking', about_version: 'v1',
           text: `${reviewMarker} 请把判定边界写成可判定的。` }]
      : []
    return {
      design,
      facts: [{ id: 'F1', kind: 'other', claim_kind: 'fact', source: '夹具', text: `${factMarker} 固定 provider 与临时目录，无真实凭据。` }],
      outcomes, review_feedback,
    }
  }
  const model = makeModel(mods, request => {
    if (request.sessionId === state.parentId) {
      if (request.lastRole === 'tool') {
        state.countsAtResults.push({ start: state.counts.start, send: state.counts.send })
        return { kind: 'text', text: '本轮方案作者已返回；链路复现结束。' }
      }
      state.parentCalls += 1
      const args = toolArgs(state.parentCalls)
      state.toolArgsSeen.push(JSON.stringify(args))
      return { kind: 'tool-call', name: 'propose_experiment_plan', input: args }
    }
    const versions = [...request.user.matchAll(/本轮必须返回的 version：(v\d+)/g)].map(m => m[1])
    const expected = versions.length > 0 ? versions[versions.length - 1] : 'v1'
    const raw = planJson(expected, request.user.includes(reviewMarker))
    const messagesText = request.messagesText
    if (!state.childMsg.has(request.sessionId)) state.childMsg.set(request.sessionId, [])
    state.childMsg.get(request.sessionId).push({ expected, raw, messagesText })
    const childSession = ctx.agents.get?.(request.sessionId)?.session
    state.childProbes.push({
      sessionId: request.sessionId, expected,
      found: Boolean(ctx.agents.get?.(request.sessionId)),
      header: childSession?.header ?? null,
      sandboxModes: (childSession?.ownEvents?.() ?? []).filter(e => e.type === 'sandbox/mode').map(e => e.data.mode),
    })
    return { kind: 'text', text: raw }
  })
  const canonicalOf = rawText => {
    // 独立复算：不 import 生产 formatter（result.mjs），按 result.planTextOf 的**规范**自行实现：
    // string ⇒ trim；object ⇒ JSON.stringify(plan, null, 2)。这是复算契约，不让同一 bug 自洽。
    const parsed = JSON.parse(rawText)
    const plan = parsed?.plan
    return typeof plan === 'string' ? plan.trim() : JSON.stringify(plan, null, 2)
  }
  const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  const readJsonl = file => {
    // 会话文件可能是**多段 zstd frame 追加**：逐帧解压再拼 JSONL 行（不依赖单帧 zstdDecompressSync）。
    const buf = readFileSync(file)
    const parts = []
    let start = 0
    while (start < buf.length) {
      const next = buf.indexOf(MAGIC, start + 4)
      const end = next === -1 ? buf.length : next
      parts.push(zstdDecompressSync(buf.subarray(start, end)))
      if (next === -1) break
      start = next
    }
    const text = Buffer.concat(parts).toString('utf8')
    // 说明：按 MAGIC 扫帧只是本 case 的**临时便利**，不声称通用 zstd parser；坏行必须抛错（fail，不静默跳过）。
    return text.split('\n').filter(line => line.trim() !== '').map((line, index) => {
      try {
        return JSON.parse(line)
      } catch (error) {
        throw new Error(`会话 JSONL 第 ${index + 1} 行解析失败：${error.message}`)
      }
    })
  }
  const walk = rootDir => {
    const files = []
    const visit = dirName => {
      for (const entry of readdirSync(dirName, { withFileTypes: true })) {
        const full = path.join(dirName, entry.name)
        if (entry.isDirectory()) visit(full)
        else files.push(full)
      }
    }
    visit(rootDir)
    return files
  }
  let jsonlIds = null
  try {
    await mountBase(ctx, mods, { sessionsRoot: sessions, sessionQuery: true, persona: 'r330 plan-author 两轮复现。' })
    ctx.llm.registerAdapter(['mock'], model)
    const realStart = ctx.subagents.startContinuable.bind(ctx.subagents)
    const realSend = ctx.subagents.sendMessage.bind(ctx.subagents)
    ctx.subagents.startContinuable = (...args) => { state.counts.start += 1; return realStart(...args) }
    ctx.subagents.sendMessage = (...args) => { state.counts.send += 1; return realSend(...args) }
    const pluginMod = await import(pathToFileURL(path.join(PLUGIN_ROOT, 'index.mjs')).href)
    await pluginMod.apply(ctx, {
      enabled: true, projectRoot, profileDir: PROFILE,
      stateDir, diagnosticsDir: diagDir, timeoutMs: 120_000,
      agentOptions: { provider: 'mock', model: 'mock' },
    })
    record('真实 apply 挂载 plan-author（loaded.json 存在）', existsSync(path.join(diagDir, 'loaded.json')))
    await ctx.plugin(mods.goal.default)
    await ctx.plugin(mods.roundDriver)
    const parent = await ctx.agentLoop.create(SessionId(`r330-plan-${Date.now().toString(36)}`),
      { provider: 'mock', model: 'mock' }, { cwd: projectRoot })
    state.parentId = parent.id
    results.parent_session = parent.id
    // 父 system 独特 marker：只挂在父 agent 的 systemPrompt 上，child 是独立 spawn，不应看见。
    await parent.ctx.inject(['systemPrompt'], scope => scope.systemPrompt.section({
      name: 'r330-parent-system-marker', order: 1, text: () => `以下为本轮父会话独有标记：${parentSystemMarker}`,
    }))
    ctx.goals.create(parent, { objective: `[方案作者复现] ${secret} 三轮固定回复（两个 workflow）。`, maxGoalRounds: 3 })
    const deadline = Date.now() + 120_000
    while (Date.now() < deadline) {
      const goal = ctx.goals.get(parent)
      if (goal && goal.phase !== 'active') break
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const finalGoal = ctx.goals.get(parent)
    results.goal = finalGoal ? { phase: finalGoal.phase, roundsStarted: finalGoal.roundsStarted } : null
    const parentRequests = model.requests.filter(r => r.sessionId === parent.id)
    const childRequests = model.requests.filter(r => r.sessionId !== parent.id)
    results.parent_requests = parentRequests.map(r => ({ tools: r.tools, lastRole: r.lastRole }))
    results.child_requests = childRequests.map(r => ({ sessionId: r.sessionId, tools: r.tools, userBytes: r.user.length }))
    results.host_subagent_calls = state.counts
    results.counts_at_tool_results = state.countsAtResults
    const events = parent.session.snapshotEvents()
    const toolResults = events.filter(e => e.type === 'tool/result')
      .map(e => (e.data?.message?.content ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n'))
    results.tool_result_count = toolResults.length
    const payloads = toolResults.map(text => { try { return JSON.parse(text) } catch { return null } })
    const posChildId = payloads[0]?.conversation?.sessionId
    const secondChildId = payloads[2]?.conversation?.sessionId
    const posRequests = childRequests.filter(r => r.sessionId === posChildId)
    const secondRequests = childRequests.filter(r => r.sessionId === secondChildId)
    results.child_ids = [...new Set(childRequests.map(r => r.sessionId))]
    jsonlIds = { posChildId, parentId: parent.id }
    record('父模型请求工具表含 propose_experiment_plan', parentRequests.some(r => r.tools.includes('propose_experiment_plan')))
    record('父三轮各发一次工具调用（真实 parent agent-loop）',
      parentRequests.filter(r => r.lastRole === 'user').length === 3, parentRequests.map(r => r.lastRole))
    record('宿主实际 subagent 调用计数：start=2 / send=1（不读 run 自报 turn）',
      state.counts.start === 2 && state.counts.send === 1, state.counts)
    record('正例 workflow 两轮同一 childId（同 parent）',
      Boolean(posChildId) && payloads[1]?.conversation?.sessionId === posChildId && posRequests.length === 2,
      { posChildId, toolSessions: payloads.map(p => p?.conversation?.sessionId) })
    record('同 parent 新 workflow 走不同 child（不串成 1 child）',
      Boolean(secondChildId) && secondChildId !== posChildId && secondRequests.length === 1
        && secondRequests.every(r => !r.user.includes(posWorkflow)),
      { secondChildId, posChildId })
    record('child 请求全部无工具', childRequests.every(r => r.tools.length === 0))
    const markers = ['【设计委托】', '【设计事实】', '【方案 / 执行结果】', '【审阅原文】']
    record('child prompt 含四类材料唯一标记（不是只看工具 schema）',
      childRequests.every(r => markers.every(m => r.user.includes(m))), markers)
    record('父 chat 私密 marker 不出现在 child user/system',
      childRequests.every(r => !r.user.includes(secret) && !r.system.includes(secret)))
    // 内容值送达：四类材料各自「值 marker」在本轮 child prompt 里可核（空材料标题也过不算证据）
    const posMsgsEarly = state.childMsg.get(posChildId) ?? []
    const round1User = posRequests[0]?.user ?? ''
    const round2User = posRequests[1]?.user ?? ''
    record('第 1 轮 child prompt 含 design/fact 值 marker 且不假装有结果/审阅',
      round1User.includes(designMarker) && round1User.includes(factMarker)
        && !round1User.includes(outcomeMarker) && !round1User.includes(reviewMarker)
        && round1User.includes('认识论=fact'))
    record('第 2 轮 child prompt 四类内容值 marker 全出现、审阅原文逐字保留',
      round2User.includes(designMarker) && round2User.includes(factMarker)
        && round2User.includes(outcomeMarker) && round2User.includes(reviewMarker)
        && round2User.includes(`${reviewMarker} 请把判定边界写成可判定的。`)
        && round2User.includes('状态=not_run') && round2User.includes('针对版本=v1')
        && round2User.includes('来源=fixture'))
    record('第 2 轮 child prompt 保留第 1 轮历史（含第 1 轮 assistant 正文）且不丢 R1',
      posMsgsEarly.length === 2 && posMsgsEarly[1].messagesText.includes(markerOf('v1')))
    record('父 system 独有 marker 不出现在 child system/user',
      childRequests.every(r => !r.system.includes(parentSystemMarker) && !r.user.includes(parentSystemMarker)))
    record('父 currentPlanSection 固定草稿句不出现在 child system',
      childRequests.every(r => !r.system.includes(draftLine)))
    // 历史保留：第 1 轮 child 独特输出句子必须出现在第 2 轮 child 真实请求的 messages 里（不是重新注入 v2 schema）
    const keepMarker = markerOf('v1')
    const posMsgs = state.childMsg.get(posChildId) ?? []
    record('第 1 轮唯一 marker 在第 2 轮 child 实际请求 messages 里（历史保留，非重新注入）',
      posMsgs.length === 2 && posMsgs[0].raw.includes(keepMarker) && posMsgs[1].messagesText.includes(keepMarker)
        && !state.toolArgsSeen.some(text => text.includes(keepMarker)),
      { round1RawHasMarker: posMsgs[0]?.raw.includes(keepMarker), round2MessagesHasMarker: posMsgs[1]?.messagesText.includes(keepMarker) })
    // 正文归属：raw child JSON ⇒ 独立复算 canonical ⇒ 与 tool result / 盘面 / 主 system 逐字对应
    const canonicalV1 = canonicalOf(posMsgs[0].raw)
    const canonicalV2 = canonicalOf(posMsgs[1].raw)
    const v1Sha = sha256(canonicalV1)
    const v2Sha = sha256(canonicalV2)
    record('tool result 2 条且为完整 JSON（8 键查缺，不要求顶层严格 8；plan 允许 string/object）',
      payloads[0] && payloads[1] && ['version', 'plan', 'changes', 'rationale', 'open_questions', 'review_handling',
        'corrections', 'interpretation_check'].every(key => Object.hasOwn(JSON.parse(posMsgs[0].raw), key)))
    record('回包契约：v1 review_handling=[]、v2 完整处置 R1（accepted）且不丢',
      Array.isArray(payloads[0]?.review_handling) && payloads[0].review_handling.length === 0
        && payloads[1]?.review_handling?.length === 1
        && payloads[1].review_handling[0].feedback_id === 'R1'
        && payloads[1].review_handling[0].decision === 'accepted'
        && typeof payloads[1].review_handling[0].how === 'string' && payloads[1].review_handling[0].how !== '',
      payloads.map(p => p?.review_handling))
    record('tool result plan_text 与独立复算正文逐字相等（v1/v2）',
      payloads[0]?.plan_text === canonicalV1 && payloads[1]?.plan_text === canonicalV2,
      { v1Chars: canonicalV1.length, v2Chars: canonicalV2.length })
    record('tool result 完整正文非路径且 ≥400 字符', canonicalV1.length >= 400 && canonicalV2.length >= 400
      && !canonicalV1.startsWith('见') && !canonicalV2.startsWith('见'))
    record('版本 v1→v2 且 v2 baseline=v1', payloads[0]?.plan_version === 'v1'
      && payloads[1]?.plan_version === 'v2' && payloads[1]?.previous_version === 'v1',
      payloads.map(p => [p?.plan_version, p?.previous_version]))
    record('tool result plan_sha256 与独立复算 sha 相等（v1/v2）',
      payloads[0]?.plan_sha256 === v1Sha && payloads[1]?.plan_sha256 === v2Sha && v1Sha !== v2Sha)
    const childProbes = state.childProbes
    results.child_probes = childProbes
    record('child 每轮真实 sandbox/mode=read-only（请求时刻读取）',
      childProbes.length === 3 && childProbes.every(p => p.found && p.sandboxModes.length > 0 && p.sandboxModes.every(m => m === 'read-only')),
      childProbes.map(p => ({ found: p.found, modes: p.sandboxModes })))
    record('child 请求时刻 header parentSession=父会话 / origin=subagent（spawn 非 fork）',
      childProbes.every(p => p.header?.parentSession === parent.id && p.header?.origin === 'subagent'),
      childProbes.map(p => ({ parentSession: p.header?.parentSession, origin: p.header?.origin })))
    let stateRecord = null
    try {
      const files = readdirSync(stateDir).filter(name => name.endsWith('.json'))
      results.state_files = files
      for (const name of files) {
        const doc = JSON.parse(readFileSync(path.join(stateDir, name), 'utf8'))
        if (doc.workflowId === posWorkflow) stateRecord = doc
      }
    } catch (error) { results.state_error = String(error) }
    results.state = stateRecord
      ? { childId: stateRecord.childId, version: stateRecord.version, plan_sha256: stateRecord.plan_sha256,
          plan_text: stateRecord.plan_text, history: (stateRecord.history ?? []).length }
      : null
    record('盘面 childId/version=v2/sha/正文 与独立复算逐字一致',
      Boolean(stateRecord) && stateRecord.childId === posChildId && stateRecord.version === 'v2'
        && stateRecord.plan_text === canonicalV2 && stateRecord.plan_sha256 === v2Sha)
    record('盘面 history=2', (stateRecord?.history ?? []).length === 2)
    // 主 system 投影：v1 在第二轮请求、v2 在第二轮工具结果之后的下一次真实 parent 请求
    const sysAtRound2 = parentRequests.filter(r => r.lastRole === 'user')[1]?.system ?? ''
    // 请求序：[r1 user, r1 tool, r2 user, r2 tool, r3 user, r3 tool]；「工具结果之后下一次真实父请求」= index 3。
    const sysAfterRound2 = parentRequests[3]?.system ?? ''
    results.system_projection = {
      v1InRound2System: Boolean(canonicalV1) && sysAtRound2.includes(canonicalV1),
      v2InAfterToolSystem: Boolean(canonicalV2) && sysAfterRound2.includes(canonicalV2),
      v2EndMarker: sysAfterRound2.includes('===== 方案正文结束 ====='),
      v2HasIntegrityWarning: sysAfterRound2.includes('未通过完整性校验'),
      hasDraftLine: sysAfterRound2.includes(draftLine),
      hasParentSystemMarker: parentRequests.every(r => r.system.includes(parentSystemMarker)),
    }
    record('第二轮之后下一次真实父 LLM 请求 system 含 v2 完整正文与结束标记、无完整性警告',
      results.system_projection.v2InAfterToolSystem && results.system_projection.v2EndMarker
        && !results.system_projection.v2HasIntegrityWarning)
    record('第一轮正文在第二轮父 system 里（v1 投影）且含 v2 sha 行',
      results.system_projection.v1InRound2System && sysAfterRound2.includes(`sha256：${v2Sha}`))
    record('父 system 含草稿声明与父独有 marker（且上面的 child 检查证明不泄漏）',
      results.system_projection.hasDraftLine && results.system_projection.hasParentSystemMarker)


    // ── 负例 fixture（独立 Context / 独立 state 子目录 / 独立 workflow；⛔ 不污染主正例）──
    const negCtx = new Context()
    const neg = { parentId: '', calls: 0, counts: { start: 0, send: 0 }, countsAtResults: [] }
    const childRounds = new Map()
    const negModel = makeModel(mods, request => {
      if (request.sessionId === neg.parentId) {
        if (request.lastRole === 'tool') {
          neg.countsAtResults.push({ start: neg.counts.start, send: neg.counts.send })
          return { kind: 'text', text: '负例轮结束。' }
        }
        neg.calls += 1
        const design = {
          workflow_id: neg.calls <= 2 ? 'wf-neg-base' : 'wf-neg-version',
          experiment: 'fixture-exp', objective: '负例夹具：只验拒绝边界',
          experiment_kind: 'exploratory',
          user_intent: { hard_requirements: [{ source: '夹具', quote: '负例仅验拒绝' }],
            preferences: [], exploratory_questions: [],
            main_interpretation: { text: '只验拒绝边界', sources: ['夹具'] } },
        }
        if (neg.calls === 4) design.baseline_version = 'v1'
        if (neg.calls === 5) design.baseline_version = 'v9'
        return { kind: 'tool-call', name: 'propose_experiment_plan',
          input: { design, facts: [{ id: 'F1', kind: 'other', claim_kind: 'fact', source: '夹具', text: '负例夹具事实。' }],
                   outcomes: [], review_feedback: [] } }
      }
      const rounds = (childRounds.get(request.sessionId) ?? 0) + 1
      childRounds.set(request.sessionId, rounds)
      const versions = [...request.user.matchAll(/本轮必须返回的 version：(v\d+)/g)].map(m => m[1])
      let expected = versions.length > 0 ? versions[versions.length - 1] : `v${rounds}`
      if (request.user.includes('wf-neg-version') && rounds >= 2) expected = 'v1' // 模型在 v2 轮回退
      return { kind: 'text', text: planJson(expected) }
    })
    try {
      await mountBase(negCtx, mods, { sessionsRoot: sessions, sessionQuery: true, persona: 'r330 plan-author 负例。' })
      negCtx.llm.registerAdapter(['mock'], negModel)
      const realStart = negCtx.subagents.startContinuable.bind(negCtx.subagents)
      const realSend = negCtx.subagents.sendMessage.bind(negCtx.subagents)
      negCtx.subagents.startContinuable = (...args) => { neg.counts.start += 1; return realStart(...args) }
      negCtx.subagents.sendMessage = (...args) => { neg.counts.send += 1; return realSend(...args) }
      const pluginNeg = await import(pathToFileURL(path.join(PLUGIN_ROOT, 'index.mjs')).href)
      await pluginNeg.apply(negCtx, {
        enabled: true, projectRoot, profileDir: PROFILE,
        stateDir: path.join(stateDir, 'neg'), diagnosticsDir: path.join(diagDir, 'neg'),
        timeoutMs: 120_000, agentOptions: { provider: 'mock', model: 'mock' },
      })
      await negCtx.plugin(mods.goal.default)
      await negCtx.plugin(mods.roundDriver)
      const parentNeg = await negCtx.agentLoop.create(SessionId(`r330-plan-neg-${Date.now().toString(36)}`),
        { provider: 'mock', model: 'mock' }, { cwd: projectRoot })
      neg.parentId = parentNeg.id
      negCtx.goals.create(parentNeg, { objective: '[方案作者负例] baseline 与版本回退。', maxGoalRounds: 5 })
      const negDeadline = Date.now() + 120_000
      while (Date.now() < negDeadline) {
        const goal = negCtx.goals.get(parentNeg)
        if (goal && goal.phase !== 'active') break
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      const negTexts = parentNeg.session.snapshotEvents().filter(e => e.type === 'tool/result')
        .map(e => (e.data?.message?.content ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n'))
      const negErrors = negTexts.map(text => (text.startsWith('Error:') ? text : ''))
      results.negatives = { tool_results: negTexts.length, errors: negErrors.map(t => t.slice(0, 120)),
                            subagent_calls: neg.counts, counts_at_tool_results: neg.countsAtResults }
      const negStateDir = path.join(stateDir, 'neg')
      const negState = {}
      for (const name of readdirSync(negStateDir).filter(item => item.endsWith('.json'))) {
        const doc = JSON.parse(readFileSync(path.join(negStateDir, name), 'utf8'))
        negState[doc.workflowId] = { version: doc.version, revision: doc.revision, plan_text: doc.plan_text,
                                     plan_sha256: doc.plan_sha256, history: (doc.history ?? []).length }
      }
      results.negatives.state = negState
      const snap = neg.countsAtResults
      record('负例1：盘面已有 v1 时缺 v2 baseline 前置拒，且该次 start/send 0 增长',
        negErrors[1].includes('PLAN_AUTHOR_BASELINE_REQUIRED')
          && snap[0]?.start === 1 && snap[0]?.send === 0
          && snap[1]?.start === snap[0]?.start && snap[1]?.send === snap[0]?.send,
        { error: negErrors[1].slice(0, 160), counts: snap })
      record('负例3：错 baseline 前置拒（PLAN_AUTHOR_BASELINE_MISMATCH），该次 start/send 0 增长',
        negErrors[4].includes('PLAN_AUTHOR_BASELINE_MISMATCH')
          && snap[4]?.start === snap[3]?.start && snap[4]?.send === snap[3]?.send,
        { error: negErrors[4].slice(0, 160), counts: snap })
      const negverRaw = [...childRounds.keys()].length >= 2 ? null : null
      void negverRaw
      const negV1Canonical = canonicalOf(planJson('v1'))
      const negV1Sha = sha256(negV1Canonical)
      record('负例2：v2 轮模型回 v1 必定已 send1/有 turn，且只拒版本（状态 v1 字段不被覆盖）',
        negErrors[3].includes('PLAN_RESULT_VERSION_NOT_ADVANCING')
          && neg.counts.send === 1
          && negState['wf-neg-version']?.version === 'v1' && negState['wf-neg-version']?.revision === 1
          && negState['wf-neg-version']?.plan_text === negV1Canonical
          && negState['wf-neg-version']?.plan_sha256 === negV1Sha
          && negState['wf-neg-version']?.history === 1,
        { error: negErrors[3].slice(0, 160), state: negState['wf-neg-version'], send: neg.counts.send })
    } catch (error) {
      record('负例 fixture 无异常完成', false, { error: error?.stack ?? String(error) })
    } finally {
      try { await negCtx.fiber.dispose() } catch (error) { log('dispose neg context failed', error?.message ?? String(error)) }
    }
  } catch (error) {
    record('case plan-author 无异常完成', false, { error: error?.stack ?? String(error) })
  } finally {
    try { await ctx.fiber.dispose() } catch (error) { log('dispose context failed', error?.message ?? String(error)) }
    if (jsonlIds) {
      try {
        await new Promise(resolve => setTimeout(resolve, 100))
        const files = walk(sessions)
        results.session_files = files.map(f => path.relative(sessions, f))
        const childFile = files.find(f => f.includes(jsonlIds.posChildId))
        const parentFile = files.find(f => f.includes(jsonlIds.parentId))
        const childEvents = childFile ? readJsonl(childFile) : []
        const parentEvents = parentFile ? readJsonl(parentFile) : []
        results.child_jsonl = {
          file: childFile ? path.relative(sessions, childFile) : null,
          userMessages: childEvents.filter(e => e.type === 'user/message').length,
          assistantMessages: childEvents.filter(e => e.type === 'assistant/message').length,
          turnEnds: childEvents.filter(e => e.type === 'turn/end').length,
        }
        results.parent_jsonl = { file: parentFile ? path.relative(sessions, parentFile) : null,
                                 toolResults: parentEvents.filter(e => e.type === 'tool/result').length }
        record('child 真实 JSONL：2 assistant/message + 2 turn/end（user/message ≥2；spawn 首轮可能有空 prompt 占位）',
          results.child_jsonl.userMessages >= 2 && results.child_jsonl.assistantMessages === 2
            && results.child_jsonl.turnEnds === 2, results.child_jsonl)
        record('父真实 JSONL：3 个 tool/result', results.parent_jsonl.toolResults === 3, results.parent_jsonl)
      } catch (error) { record('真实会话 JSONL 可解析（zstd/jsonl）', false, String(error)) }
    }
  }
  return results
}

async function main() {
  const mods = await loadModules()
  const out = {
    schema: 'r289/sdk-repro/case/v1',
    case: CASE,
    started_at: new Date().toISOString(),
    sdk_root: SDK_ROOT,
    plugin_root: PLUGIN_ROOT,
    node: process.version,
  }
  let caseResult
  if (CASE === 'a') caseResult = await caseA(mods, OUT)
  else if (CASE === 'b') caseResult = await caseB(mods, OUT)
  else if (CASE === 'plan-author') caseResult = await casePlanAuthor(mods, OUT)
  else if (CASE === 'ask-followup') {
    const { runAskFollowup } = await import(pathToFileURL(path.join(HERE, 'followup-case.mjs')).href)
    caseResult = await runAskFollowup({ mods, pluginRoot: PLUGIN_ROOT, profileDir: PROFILE, outDir: OUT, log, record })
  } else { console.error('未知 case：' + CASE); process.exit(2) }
  out.finished_at = new Date().toISOString()
  out.checks = checks
  out.details = caseResult
  out.passed = checks.filter(c => c.ok).length
  out.failed = checks.filter(c => !c.ok).map(c => c.name)
  writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(out, null, 2) + '\n')
  log('SUMMARY', { case: CASE, passed: out.passed, failed: out.failed })
  if (out.failed.length > 0) process.exitCode = 1
}

await main()
