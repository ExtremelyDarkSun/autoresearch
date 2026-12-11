// GENERATED-BY: r289 SDK 复现入口（把 r278 的 Stage A/B 提纯为可复用入口）
// LAST-EDIT: 2026-12-11（合并前修正）：负例改断言确切前缀；负例池 dispose 失败记 fail；B 增 goal-observer 事件 3 条 + observerSession 对应本 child。
// CUMULATIVE-DELTA: 2026-12-11：A 负例只认「续接子会话未保持只读模式」前缀；负例池 cleanup 报错单独 FAIL；B 从父 session 事件读 source.kind=goal-observer 3 条且 source.observerSession===childId。
import { pathToFileURL, fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs'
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
  console.error('usage: node cases.mjs --case a|b --sdk-root <dir> [--plugin-root <dir>] --out-dir <dir>')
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

/** 固定 provider：进程内脚本化回复，记录每次真实 llm 请求（tools/system/user/sessionId）。 */
function makeModel(mods, decide) {
  const { LlmAdapter } = mods.llm
  class ScriptedModel extends LlmAdapter {
    constructor() { super(); this.requests = [] }
    async * stream(options) {
      const textOf = role => options.messages.filter(m => m.role === role)
        .flatMap(m => m.content).filter(b => b.type === 'text').map(b => b.text).join('\n')
      const request = {
        sessionId: options.sessionId ?? '',
        provider: options.provider ?? '',
        model: options.model ?? '',
        tools: (options.tools ?? []).map(t => t.name).sort(),
        system: textOf('system'),
        user: textOf('user'),
        at: new Date().toISOString(),
      }
      this.requests.push(request)
      const reply = decide(request)
      for (const chunk of textChunks(reply)) yield chunk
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
  else { console.error('未知 case：' + CASE); process.exit(2) }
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
