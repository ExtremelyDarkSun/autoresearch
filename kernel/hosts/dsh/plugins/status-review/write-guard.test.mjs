// GENERATED-BY: DSH agent（r105-status-write-fix，2026-12-11 +08:00）
// LAST-EDIT: 首版。
// PURPOSE: 证明「scribe 的写面只有本次绑定的那一份 STATUS.md」这条**否定边界**真的在执行前成立，
//   而不是靠提示、事后拒发布或回滚：
//   ① 池级（continuable.mjs 的端口）：写面约束在 `agent/created`（首队列释放之前）就挂上；
//      scope 装不上就不启动该 child；同一 child 换 writeScope 不残留前次授权；run 结束后空闲写一律拒。
//   ② 插件级（真实 apply/池/guard 链）：假宿主在**执行工具之前**真的调用 guard。跨专题 STATUS、研究代码、
//      同 topic 的 TOPIC/EVIDENCE、嵌套子目录、越界相对/上跳路径、指向别处的符号链接、write 与 edit
//      全部在修改前被拒，目标字节不变；页面一字节没改也照样被发现（审计不看页面变化）。
//      正确写本页 + 读证据 ⇒ 正常发布；父会话权限不受 scribe 策略影响。
//   ③ 边界（如实）：guard 只覆盖走工具层的 write/edit。绕过工具层直接落盘（模型自己跑 Node/脚本）
//      **不受** guard 约束 —— 专题目录内仍由事后目录比对发现，目录外不检测。不声称隔离了所有 Node。
// ⚠️ 未验：真实 DSH Host 是否把子会话 scope 的 guard 施加到该子会话自己的工具执行上、多 guard 的执行顺序、
//   真实模型行为。本文件全部绿色只说明「接线上真的会在执行前调用 guard」，不等于线上已生效。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { apply } from './index.mjs'
import { createContinuationPool } from './continuable.mjs'

const TOPICS = 'AutoDL实验/实验分析/topics'
const GUIDE = 'AutoDL实验/框架/SCRIBE_STATUS_PROMPT.md'
const ROLE = 'AutoDL实验/框架/roles/scribe.md'
const STORE = 'AutoDL实验/框架/state/status_review'
const RUNTIME = 'temp/status_review_runtime'
const TOOL = 'submit_topic_report'
const sha = data => createHash('sha256').update(data).digest('hex')

/** 8 节现状页（含读数、解释边界、用户原话、归因链）。 */
function pageText({ topic = 'fixture', result = '通过 7/10' } = {}) {
  return [
    `# 专题 ${topic} · 现状`,
    '## §1 要求（含 1.1 用户当前关注与相关原话）',
    '### 1.1 用户当前关注与相关原话',
    '| 关注点 | 用户原话 | 来源 | 本轮回应 |',
    '|---|---|---|---|',
    '| 想看清「通用性到底有多强」 | 「我想知道这个结论能推到多大范围」 | 本轮用户消息 | 补了跨条件对照 |',
    '## §2 一句话现状',
    '装置已通，主实验未起跑。',
    '## §3 最近实验（假设 → 判据 → 设置 → 结果）',
    '### 实验 A（2026-12-10）',
    '- 假设：加了归一化后跨条件差异会变小',
    '- 判据：同条件重复 3 次，差值 ≤ 0.02 才算「没差别」',
    '- 设置：单臂，样本 10 题，温度 0，预算 3 元',
    `- 结果：${result}（读数保留：分母 10 题，可复算命令见 EVIDENCE_2026-12-10.md）`,
    '## §4 已定 / 已否 / 待定',
    '- 已否：把「没看到差别」写成「一样好」——解释边界不允许这样外推',
    '## §5 本轮改了什么',
    '- 本轮未改：等下一轮主实验',
    '## §6 未验证前提',
    '- 单机无并发，跨机表现未验',
    '## §7 证据在哪',
    '- EVIDENCE_2026-12-10.md（原始结果与复算命令）',
    '## §8 下一步未启动',
    '- 跨条件对照（未起跑）',
    '',
  ].join('\n')
}

/** 临时项目根：两个专题页 + 作业书 + 角色说明 + 证据 + 研究代码 + 合成 topics.sqlite。 */
async function makeProject({ topic = 'fixture', other = 'other-topic' } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'status-write-guard-'))
  const write = async (rel, text) => {
    await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true })
    await fs.writeFile(path.join(root, rel), text)
  }
  await write(`${TOPICS}/${topic}/STATUS.md`, pageText({ topic }))
  await write(`${TOPICS}/${topic}/TOPIC.md`, `# ${topic} 的计划文件（scribe 绝不该改这里）\n`)
  await write(`${TOPICS}/${topic}/EVIDENCE_2026-12-10.md`, '专题目录内的证据副本（scribe 绝不该改这里）\n')
  await write(`${TOPICS}/${other}/STATUS.md`, pageText({ topic: other }))
  await write(GUIDE, '# 审阅作业书（夹具）\n8 节 + 第 1.1 节表格 + 四类不可删内容。\n')
  await write(ROLE, '# scribe 角色说明（夹具）\n只写本专题 STATUS.md。\n')
  await write('EVIDENCE_2026-12-10.md', '读数：7/10\n条件：单臂，温度 0，样本 10 题\n复算：python -B tool/run_eval.py --exp demo\n')
  await write('kernel/strategy/core.mjs', '// 研究代码夹具（scribe 绝不该改这里）\nexport const baseline = 1;\n')
  const dbFile = path.join(root, 'AutoDL实验/框架/state/topics.sqlite')
  await fs.mkdir(path.dirname(dbFile), { recursive: true })
  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE topics (id TEXT PRIMARY KEY, generation INTEGER NOT NULL, leader_generation INTEGER NOT NULL, leader_session_id TEXT, status TEXT)')
  db.exec('CREATE TABLE topic_sessions (topic_id TEXT NOT NULL, generation INTEGER NOT NULL, session_id TEXT NOT NULL, status TEXT NOT NULL, ended_at TEXT)')
  for (const row of [{ id: topic, generation: 2, owner: 'session-root-a' }, { id: other, generation: 1, owner: 'session-other' }]) {
    db.prepare('INSERT INTO topics (id,generation,leader_generation,leader_session_id,status) VALUES (?,?,?,?,?)')
      .run(row.id, row.generation, row.generation, row.owner, 'active')
    db.prepare('INSERT INTO topic_sessions (topic_id,generation,session_id,status,ended_at) VALUES (?,?,?,?,NULL)')
      .run(row.id, row.generation, row.owner, 'open')
  }
  db.close()
  return { root, topic, other, pagePath: `${TOPICS}/${topic}/STATUS.md`, otherPage: `${TOPICS}/${other}/STATUS.md`,
    evidence: 'EVIDENCE_2026-12-10.md', code: 'kernel/strategy/core.mjs', dbFile }
}

function readEvents(absolute, text, callId) {
  const lines = text.split(/\r?\n/)
  while (lines.length && !lines.at(-1).trim()) lines.pop()
  return [
    { type: 'tool/call', data: { turn: 1, step: 1, callId, name: 'read', arguments: JSON.stringify({ path: absolute }) } },
    { type: 'tool/result', data: {
      turn: 1, step: 1,
      message: { toolCallId: callId, source: { kind: 'tool', callId }, content: [{ type: 'text', text: lines.map((line, i) => `${i + 1}: ${line}`).join('\n') }] },
      meta: { path: absolute, totalLines: lines.length, lines: lines.map((line, i) => ({ number: i + 1, text: line })) },
    } },
  ]
}

const baseArgs = project => ({ topic: project.topic, evidence_paths: [project.evidence],
  summary: '本轮结果：7/10 通过；结论仅限单臂、样本 10 题，尚未跨机。', force_full: false })

async function readOrNull(file) {
  try { return await fs.readFile(file) } catch { return null }
}

async function diagnostics(project) {
  try {
    return (await fs.readFile(path.join(project.root, RUNTIME, 'events.jsonl'), 'utf8'))
      .split('\n').filter(Boolean).map(line => { try { return JSON.parse(line) } catch { return {} } })
  } catch { return [] }
}

async function publishedDirs(project) {
  try { return (await fs.readdir(path.join(project.root, STORE))).filter(name => !name.endsWith('.tmp')) } catch { return [] }
}

/**
 * 隔离假宿主。**关键**：工具不是直接执行，而是先发 tool/call、再问子会话 scope 上注册的全部 guard，
 * 只有全都放行（返回 undefined）才真的落盘 —— 这就是真实宿主的执行前 guard 语义。
 * @param {object} project - makeProject 返回值。
 * @param {object} options - {scripts:[...], noChildGuard:boolean}
 */
async function makeHost(project, options = {}) {
  const handlers = new Map()
  const definitions = new Map()
  const parentGuards = []
  const children = new Map()
  const starts = []
  const writes = []
  const steered = []
  const scripts = [...(options.scripts ?? [])]
  const parentId = 'root-a'
  const parent = {
    id: parentId,
    session: { id: parentId, events: [], header: { id: parentId, cwd: project.root, origin: 'root', delegationDepth: 0 }, ownEvents() { return this.events } },
    steer(message) { steered.push(message) },
    ctx: {
      inject(_names, callback) {
        callback({
          tools: { register(definition) { definitions.set(definition.name, definition) }, guard(fn) { parentGuards.push(fn) } },
          systemPrompt: { section() {} },
        })
        return { state: 2, dispose: async () => {} }
      },
    },
  }
  const sdk = {
    scope: { scopeOf: ctx => ctx.child },
    sandboxPolicy: { setSandboxMode: (session, mode) => session.events.push({ type: 'sandbox/mode', data: { mode } }) },
    agent: { foldConsumedWork: events => ({ end: events.findLast(event => event.type === 'turn/end') }) },
    subagent: { finalAssistantOutput: events => events.findLast(event => event.type === 'assistant/message')?.data?.message?.content },
  }
  const push = (child, type, data) => child.session.events.push({ seq: child.session.events.length + 1, type, data })

  /** 真实宿主语义：工具执行前逐个问 guard；返回文案就短路，工具不执行。 */
  async function askGuards(child, exec) {
    for (const guard of child.__guards) {
      const verdict = await guard(exec)
      if (typeof verdict === 'string' && verdict !== '') return verdict
    }
    return undefined
  }

  async function runWriteTool(child, template, text) {
    const name = template.tool ?? 'write'
    const filePath = typeof template.path === 'function' ? template.path(project) : path.resolve(project.root, template.path)
    const args = name === 'edit'
      ? { file_path: filePath, old_string: '装置已通', new_string: '装置已通（edit）', replace_all: false }
      : { file_path: filePath, content: text }
    const callId = `call-${child.session.events.length}`
    push(child, 'tool/call', { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) })
    const denial = await askGuards(child, { agent: child, name, arguments: args })
    writes.push({ childId: child.id, name, filePath, denied: denial !== undefined, denial })
    if (denial === undefined) {
      await fs.mkdir(path.dirname(filePath), { recursive: true })
      await fs.writeFile(filePath, text ?? (await fs.readFile(filePath, 'utf8')).replace('装置已通', '装置已通（edit）'))
    }
    push(child, 'tool/result', { turn: 1, step: 1, message: { toolCallId: callId, isError: denial !== undefined,
      content: [{ type: 'text', text: denial ?? '已写入' }] } })
    return denial
  }

  async function drive(child, prompt) {
    const plan = scripts.shift()
    if (plan === undefined) throw new Error('测试脚本没有下一轮 scribe 剧本')
    push(child, 'user/message', { message: { content: [{ type: 'text', text: prompt }] } })
    const assembly = { tools: child.ctx.tools.schemas(child) }
    let visible = assembly
    const assemble = child.localHandlers.get('system-prompt/assemble')
    if (typeof assemble === 'function') visible = await assemble(assembly, {}, async () => assembly)
    for (const handler of handlers.get('llm/stream') ?? []) {
      handler({ sessionId: child.id, tools: visible.tools }, () => ({ [Symbol.asyncIterator]: async function* empty() {} }))
    }
    const pageAbsolute = path.join(project.root, project.pagePath)
    const prePageSha = sha(await fs.readFile(pageAbsolute))
    for (const rel of plan.reads ?? []) {
      const absolute = path.join(project.root, rel)
      const text = await fs.readFile(absolute, 'utf8')
      for (const event of readEvents(absolute, text, `read-${child.session.events.length}`)) push(child, event.type, event.data)
    }
    if (typeof plan.page === 'string') await runWriteTool(child, { path: () => pageAbsolute }, plan.page)
    for (const template of plan.writes ?? []) await runWriteTool(child, template, template.text)
    // ⚠️ 边界探针：直接落盘、不走工具层（模拟模型自己跑 Node/脚本）。guard 拦不到这一层。
    for (const [rel, text] of Object.entries(plan.directWrites ?? {})) {
      await fs.mkdir(path.dirname(path.join(project.root, rel)), { recursive: true })
      await fs.writeFile(path.join(project.root, rel), text)
    }
    const verdict = {
      verdict: plan.verdict ?? 'pass',
      status_sha256: plan.statusSha ?? prePageSha,
      sources_read: plan.sourcesRead ?? (plan.reads ?? []),
      issues: plan.issues ?? [],
      suggestions: plan.suggestions ?? ['建议：下一轮补跨机对照，不阻断'],
      edits: plan.edits ?? [],
    }
    push(child, 'assistant/message', { message: { content: [{ type: 'text', text: JSON.stringify(verdict) }] } })
    push(child, 'turn/end', { reason: { kind: plan.stopReason ?? 'completed' } })
  }

  const materialize = async (id, allow) => {
    const events = []
    const child = {
      id,
      session: { id, events, header: { id, parentSession: parent.session.id, origin: 'subagent', delegationDepth: 1, cwd: project.root, isSeeded: false }, ownEvents() { return [...events] } },
      ctx: {},
    }
    child.ctx.child = child
    let allowList = Array.isArray(allow) ? [...allow] : []
    child.__guards = []
    child.localHandlers = new Map()
    child.ctx.on = (name, fn) => { child.localHandlers.set(name, fn) }
    child.ctx.tools = {
      restrict({ allow: next }) { allowList = next },
      view: () => ({ restrictableNames: new Set(allowList) }),
      schemas: () => allowList.map(name => ({ name })),
      presentAs() {},
      // noChildGuard: 模拟「这个宿主没给子会话装 guard 的能力」—— 写面约束装不上，本轮就不该启动。
      ...(options.noChildGuard === true ? {} : { guard(fn) { child.__guards.push(fn) } }),
    }
    child.whenIdle = () => child.work ?? Promise.resolve()
    children.set(id, child)
    for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
    return child
  }

  const ctx = {
    on(name, handler) { const list = handlers.get(name) ?? []; list.push(handler); handlers.set(name, list); return () => handlers.set(name, list.filter(item => item !== handler)) },
    get: () => undefined,
    agents: { get: id => (id === parentId ? parent : children.get(id)), roots: () => [parent], list: () => [parent] },
    effect(callback) { const cleanup = callback(); return () => cleanup?.() },
    tools: { register(definition) { definitions.set(definition.name, definition); return () => definitions.delete(definition.name) }, schemas: () => [] },
    provide() {},
    logger: { info() {}, warn() {} },
    subagents: {
      async startContinuable(spec) {
        starts.push({ childId: spec.childId, allow: spec.request?.toolFilter?.allow ?? [], toolFilterPresent: spec.request?.toolFilter !== undefined })
        const child = await materialize(spec.childId, spec.request?.toolFilter?.allow ?? [])
        child.work = Promise.resolve().then(() => drive(child, spec.request.prompt[0].text))
        child.work.catch(() => {})
        return { childId: spec.childId, messageId: 'm-initial' }
      },
      async sendMessage(_parent, id, content) {
        const child = children.get(id) ?? await materialize(id, [])
        for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
        child.work = Promise.resolve().then(() => drive(child, content[0].text))
        child.work.catch(() => {})
        return 'm-next'
      },
      interrupt() {},
      async drainContinuableChildren(_parent, ids) { return ids },
    },
  }
  await apply(ctx, { enabled: true, projectRoot: project.root, profileDir: path.join(project.root, 'profile') },
    { defineTool: definition => definition, continuationSdk: sdk })
  const tool = definitions.get(TOOL)
  assert.ok(tool, 'submit_topic_report 必须真的注册到宿主工具面')
  return { ctx, parent, tool, starts, writes, steered, parentGuards, children, definitions, handlers,
    submit: (args, agent = parent, signal = new AbortController().signal) => tool.execute(args, { agent, signal }) }
}

// ═══════════════════════ ① 池级：写面约束的安装时机与目标切换 ═══════════════════════
/** 最小假宿主：只够跑 createContinuationPool 的 run。`onTurn` 在**本轮 run 仍然进行中**时执行（guard 探针要在这里）。 */
function makePoolHost({ withChildGuard = true, onTurn } = {}) {
  const handlers = new Map()
  const starts = []
  const children = new Map()
  const parent = { id: 'root-a', session: { id: 'root-a', header: { id: 'root-a', cwd: process.cwd(), origin: 'root' }, ownEvents: () => [] } }
  const sdk = {
    scope: { scopeOf: ctx => ctx.child },
    sandboxPolicy: { setSandboxMode: (session, mode) => session.events.push({ type: 'sandbox/mode', data: { mode } }) },
    agent: { foldConsumedWork: events => ({ end: events.findLast(event => event.type === 'turn/end') }) },
    subagent: { finalAssistantOutput: events => events.findLast(event => event.type === 'assistant/message')?.data?.message?.content },
  }
  /** 模拟一轮子会话：user/message → assemble → （本轮进行中探 guard）→ assistant/message → turn/end。 */
  const simulateTurn = child => {
    const events = child.session.events
    child.work = Promise.resolve().then(async () => {
      events.push({ seq: events.length + 1, type: 'user/message', data: { message: { content: [{ type: 'text', text: 'go' }] } } })
      const assembly = { tools: (child.__allow ?? []).map(name => ({ name })) }
      await child.localHandlers.get('system-prompt/assemble')(assembly, {}, async () => assembly)
      // 本轮仍在进行中：这里探 guard 才能看到本次 writeScope。
      if (typeof onTurn === 'function') await onTurn(child, child.id)
      events.push({ seq: events.length + 1, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'done' }] } } })
      events.push({ seq: events.length + 1, type: 'turn/end', data: { reason: { kind: 'completed' } } })
    })
    child.work.catch(() => {})
    return child
  }
  const materialize = async id => {
    const events = []
    const child = { id, session: { id, events, header: { id, parentSession: 'root-a', origin: 'subagent', cwd: process.cwd() }, ownEvents() { return [...events] } }, ctx: {} }
    child.ctx.child = child
    let allowList = []
    child.__guards = []
    child.__allow = allowList
    child.localHandlers = new Map()
    child.ctx.on = (name, fn) => { child.localHandlers.set(name, fn) }
    child.ctx.tools = {
      restrict({ allow }) { allowList = allow; child.__allow = allowList },
      view: () => ({ restrictableNames: new Set(allowList) }),
      schemas: () => allowList.map(name => ({ name })),
      presentAs() {},
      ...(withChildGuard ? { guard(fn) { child.__guards.push(fn) } } : {}),
    }
    child.whenIdle = () => child.work ?? Promise.resolve()
    children.set(id, child)
    for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
    return child
  }
  const ctx = {
    on(name, fn) { const list = handlers.get(name) ?? []; list.push(fn); handlers.set(name, list); return () => {} },
    agents: { get: id => (id === 'root-a' ? parent : children.get(id)) },
    logger: { warn() {} },
    subagents: {
      async startContinuable(spec) { starts.push(spec.childId); simulateTurn(await materialize(spec.childId)); return { childId: spec.childId } },
      // 续接：沿用同一个 child（真实宿主不会为同一 session 重建 agent）。
      async sendMessage(_parent, id) { simulateTurn(children.get(id) ?? await materialize(id)); return 'ok' },
      interrupt() {},
      async drainContinuableChildren() {},
    },
  }
  return { ctx, parent, sdk, starts, children }
}

const fakeExec = (name, filePath) => ({ name, arguments: { file_path: filePath } })
const askAll = async (child, exec) => {
  for (const guard of child.__guards) {
    const verdict = await guard(exec)
    if (typeof verdict === 'string' && verdict !== '') return verdict
  }
  return undefined
}

test('池｜写面约束在 agent/created（首队列释放之前）就挂上，且一次 run 内立即生效', async () => {
  const targetA = path.resolve(process.cwd(), 'target-a-STATUS.md')
  const other = path.resolve(process.cwd(), 'other-STATUS.md')
  const seen = []
  const host = makePoolHost({ onTurn: async child => {
    // 一轮**还没结束**时探 guard：目标来自本次 run，并且约束已经生效（不是跑完再挂）。
    seen.push({ guards: child.__guards.length, allow: await askAll(child, fakeExec('write', targetA)),
      deny: await askAll(child, fakeExec('write', other)) })
  } })
  const probes = []
  const pool = await createContinuationPool(host.ctx, {
    sdk: host.sdk, allow: ['read', 'write', 'edit'], sandboxMode: 'workspace-write', requireReadOnly: false,
    guardExec: (exec, entry) => {
      probes.push({ name: exec.name, scope: entry.writeScope?.real })
      return exec.name === 'write' && exec.arguments?.file_path !== entry.writeScope?.real
        ? '写面限制：目标不是本次绑定的 STATUS.md。' : undefined
    },
  })
  await pool.run({ parent: host.parent, key: 'k', prompt: 'p', writeScope: { real: targetA }, timeoutMs: 5000, beforeTurn: () => 'p' })
  const child = host.children.get(host.starts[0])
  assert.ok(child.__guards.length >= 2, '子会话 scope 上必须有工具名 guard + 写面 guard')
  assert.equal(seen.length, 1, 'guard 探针必须在本轮进行中跑过')
  assert.equal(seen[0].allow, undefined, '本页写入必须在本轮内就放行')
  assert.match(seen[0].deny, /写面限制/, '别的目标必须在本轮内就被拒')
  assert.equal(probes.length >= 2, true, 'guard 真的被调用过')
  assert.deepEqual(probes[0].scope, targetA, 'guard 拿到的是本次 run 的写目标')
})

test('池｜同一个 child 换 writeScope 不残留前次授权；run 结束后空闲写一律拒', async () => {
  const targetA = path.resolve(process.cwd(), 'a-STATUS.md')
  const targetB = path.resolve(process.cwd(), 'b-STATUS.md')
  const rounds = []
  const host = makePoolHost({ onTurn: async child => {
    rounds.push({ a: await askAll(child, fakeExec('write', targetA)), b: await askAll(child, fakeExec('write', targetB)) })
  } })
  const pool = await createContinuationPool(host.ctx, {
    sdk: host.sdk, allow: ['read', 'write', 'edit'], sandboxMode: 'workspace-write', requireReadOnly: false,
    guardExec: (exec, entry) => (exec.name !== 'write' || exec.arguments?.file_path === entry.writeScope?.real ? undefined : '写面限制：目标不对。'),
  })
  await pool.run({ parent: host.parent, key: 'same', prompt: 'p1', writeScope: { real: targetA }, timeoutMs: 5000, beforeTurn: () => 'p1' })
  const child = host.children.get(host.starts[0])
  // 同一个 child（同 key 续接）换成另一个专题的写目标。
  await pool.run({ parent: host.parent, key: 'same', prompt: 'p2', writeScope: { real: targetB }, timeoutMs: 5000, beforeTurn: () => 'p2' })
  assert.equal(host.starts.length, 1, '必须续接同一个 child，不换人')
  assert.equal(rounds.length, 2)
  assert.equal(rounds[0].a, undefined, '第一轮：A 放行')
  assert.match(rounds[0].b, /写面限制/, '第一轮：B 拒')
  assert.match(rounds[1].a, /写面限制/, '第二轮：前一次的 A 授权必须已失效')
  assert.equal(rounds[1].b, undefined, '第二轮：本次目标 B 放行')
  // 本轮结束后（空闲期）没有当前写目标 ⇒ 写调用一律拒（fail closed，不残留授权）。
  assert.match(await askAll(child, fakeExec('write', targetB)), /写面限制/, 'run 结束后不得继续放行写')
})

test('池｜子会话 scope 装不上 guard ⇒ 本轮不启动该 child（不首轮启动后补挂）', async () => {
  const host = makePoolHost({ withChildGuard: false })
  const pool = await createContinuationPool(host.ctx, {
    sdk: host.sdk, allow: ['read', 'write', 'edit'], sandboxMode: 'workspace-write', requireReadOnly: false,
    guardExec: () => undefined,
  })
  await assert.rejects(
    () => pool.run({ parent: host.parent, key: 'k', prompt: 'p', writeScope: { real: path.resolve(process.cwd(), 'x.md') }, timeoutMs: 5000, beforeTurn: () => 'p' }),
    /缺tools\.guard|拒绝启动/,
  )
  // 没有产生「跑过一轮」的痕迹：user/message 与 assistant/message 都不该出现。
  for (const child of host.children.values()) {
    assert.equal(child.session.events.filter(event => event.type === 'assistant/message').length, 0, '装不上约束的 child 不得跑完一轮')
  }
})

test('池｜guardExec 不是函数 ⇒ 建池就拒（不静默退化成没有约束）', async () => {
  const host = makePoolHost()
  await assert.rejects(
    () => createContinuationPool(host.ctx, { sdk: host.sdk, allow: ['read'], guardExec: 'nope' }),
    /guardExec 必须是函数/,
  )
})

// ═══════════════════════ ② 插件级：真实 apply/池/guard 链 ═══════════════════════
test('写面｜scribe 只有本专题 STATUS.md 一个可写目标：5 个工具、无 shell、父会话权限不受影响', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, { scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（轮1）'),
    edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
  const text = await host.submit(baseArgs(project))
  assert.equal(host.starts.length, 1)
  assert.deepEqual(host.starts[0].allow, ['read', 'glob', 'grep', 'write', 'edit'], '工具面必须仍是 5 个')
  // 正确写本页 + 读证据 ⇒ 正常发布（写面限制没有把正常路径也挡掉）。
  const [id] = await publishedDirs(project)
  assert.ok(id, '正确写入必须能发布')
  assert.match(text, /审阅会话/)
  const child = host.children.get(host.starts[0].childId)
  // shell / 任意外部 exec 不在工具面：池的工具名 guard 在执行前直接拒。
  assert.match(await askAll(child, { name: 'pwsh', arguments: { command: 'echo hi' } }), /禁止该工具/, 'shell 必须被拒')
  assert.match(await askAll(child, { name: 'shell', arguments: { command: 'echo hi' } }), /禁止该工具/, '任意外部 exec 必须被拒')
  // 父会话的 guard 不受 scribe 写面策略误伤：非专题文件照样放行。
  assert.equal(host.parentGuards.length, 1)
  assert.equal(host.parentGuards[0]({ agent: host.parent, name: 'write', arguments: { file_path: 'install/status-review/x.mjs' } }), undefined,
    'scribe 的写面限制不得作用到父会话')
  assert.equal(host.writes.filter(item => item.denied).length, 0, '正常路径不该有被拒的写')
})

test('写面｜任务提示给出绑定页面的真实绝对路径；scribe 写错路径被拒时拒绝文案回指同一路径', async () => {
  const project = await makeProject()
  const pageAbs = await fs.realpath(path.join(project.root, project.pagePath))
  const before = await fs.readFile(pageAbs, 'utf8')
  // 复现线上：scribe 把中文目录名 AutoDL实验 误写成 AutoDLExperiment，随后已改对页面；被拒的写调用仍须留诊断且不发布。
  const typoPath = path.join(project.root, 'AutoDLExperiment', '实验分析', 'topics', project.topic, 'STATUS.md')
  const host = await makeHost(project, { scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（轮1）'),
    writes: [{ tool: 'edit', path: () => typoPath, text: '不会执行\n' }],
    edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
  let error
  try { await host.submit(baseArgs(project)) } catch (issue) { error = issue }
  assert.match(String(error?.message), /scribe 越界写/, '被拒写调用仍按写面审计判本轮不发布')
  const child = host.children.get(host.starts[0].childId)
  const prompt = child.session.events.find(event => event.type === 'user/message').data.message.content[0].text
  assert.ok(prompt.includes(`file_path 必须逐字原样使用此真实绝对路径：${pageAbs}`), 'scribe 任务必须直接给出绑定页面的真实绝对路径')
  assert.match(prompt, /不要自己拼写、翻译或改写路径中的任何目录名/)
  const denied = host.writes.find(item => item.denied)
  assert.ok(denied, '错路径必须在执行前被拒')
  assert.ok(denied.denial.includes(pageAbs), '拒绝文案必须回指绑定页面的真实绝对路径')
  assert.match(denied.denial, /请逐字原样使用该路径/)
  await assert.rejects(() => fs.stat(typoPath), '拼错的目标不得被创建')
})

test('写面｜跨专题 STATUS、研究代码、同 topic 的 TOPIC/EVIDENCE、嵌套子目录全部在执行前被拒且字节不变', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const targets = {
    otherPage: `${project.otherPage}`,
    code: project.code,
    topicPlan: `${TOPICS}/${project.topic}/TOPIC.md`,
    topicEvidence: `${TOPICS}/${project.topic}/EVIDENCE_2026-12-10.md`,
    nested: `${TOPICS}/${project.topic}/notes/EVIDENCE_FAKE.md`,
  }
  // 逐条单独一轮：每次都是「真的改本页 + 一次越界写」，越界那次必须在执行前被拒。
  for (const [label, relative] of Object.entries(targets)) {
    const edited = before.replace('装置已通', `装置已通（${label}）`)
    const host = await makeHost(project, { scripts: [{ reads: [project.evidence], page: edited,
      writes: [{ path: () => path.resolve(project.root, relative), text: '被 scribe 越界写\n' }],
      edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
    const beforeBytes = await readOrNull(path.resolve(project.root, relative))
    let error
    try { await host.submit(baseArgs(project)) } catch (issue) { error = issue }
    const afterBytes = await readOrNull(path.resolve(project.root, relative))
    const denied = host.writes.filter(item => item.denied)
    const shown = error ? error.message.slice(0, 160) : '未拒'
    assert.equal(denied.length, 1, `[${label}] 越界写必须被 guard 拒：${shown}`)
    assert.match(denied[0].denial, /scribe 写面限制/, `[${label}] 拒绝文案要说清写面限制`)
    assert.deepEqual(afterBytes, beforeBytes, `[${label}] 目标字节必须不变（执行前就拒，不是写完再回滚）`)
    assert.match(String(error?.message), /scribe 越界写|目标不可核/, `[${label}] 本轮必须不发布`)
    // 每轮都换一个 topic 页状态，避免命中「相同失败输入」缓存：页面正文不同即可。
    await fs.writeFile(path.join(project.root, project.pagePath), `${before}\n<!-- ${label} -->\n`)
  }
  assert.deepEqual(await publishedDirs(project), [], '任何越界写的轮次都不得产生快照')
  const kinds = (await diagnostics(project)).map(event => event.kind)
  assert.ok(kinds.includes('scribe-write-denied'), '被拒的写调用必须留诊断')
  assert.ok(kinds.includes('scribe-write-escaped'), '越界写必须留事后审计诊断')
})

test('写面｜相对路径越界、上跳路径、项目外绝对路径、指向别处的符号链接全部被拒', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  // 给「专题目录内一个链接指向别的专题页」造一个真实链接；建不出来就跳过这一条（如实）。
  const linkRel = `${TOPICS}/${project.topic}/LINK_OUT.md`
  const linkAbs = path.resolve(project.root, linkRel)
  let linkCreated = false
  try {
    await fs.symlink(path.resolve(project.root, project.otherPage), linkAbs, 'file')
    linkCreated = true
  } catch { linkCreated = false }
  const cases = [
    ['相对上跳', `${TOPICS}/${project.topic}/../${project.other}/STATUS.md`],
    ['相对上跳到项目外', '../../../../outside-STATUS.md'],
    ['项目外绝对路径', path.resolve(project.root, '..', 'outside-absolute-STATUS.md')],
    ...(linkCreated ? [['指向别处的符号链接', linkRel]] : []),
  ]
  for (const [label, relative] of cases) {
    const absolute = path.isAbsolute(relative) ? relative : path.resolve(project.root, relative)
    const beforeBytes = await readOrNull(absolute)
    const host = await makeHost(project, { scripts: [{ reads: [project.evidence], page: before.replace('装置已通', `装置已通（${label}）`),
      writes: [{ path: () => absolute, text: '越界\n' }],
      edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
    let error
    try { await host.submit(baseArgs(project)) } catch (issue) { error = issue }
    const denied = host.writes.filter(item => item.denied)
    assert.equal(denied.length, 1, `[${label}] 必须在执行前被拒`)
    assert.match(denied[0].denial, /scribe 写面限制/, `[${label}] ${denied[0]?.denial ?? ''}`)
    assert.match(String(error?.message), /scribe 越界写|目标不可核/, `[${label}] 本轮不发布`)
    // 目标字节必须不变（原本不存在就仍然不存在）。
    assert.deepEqual(await readOrNull(absolute), beforeBytes, `[${label}] 不得写出/改动越界目标`)
    await fs.writeFile(path.join(project.root, project.pagePath), `${before}\n<!-- ${label} -->\n`)
  }
})

test('写面｜edit 走同一条路径核验；scribe 一字节都没改页、只试图越界写也照样被发现并拒发布', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, { scripts: [{
    reads: [project.evidence],
    // 不改页；用 edit 去改别的专题页 + 用 write 改研究代码。
    writes: [
      { tool: 'edit', path: () => path.resolve(project.root, project.otherPage), text: '被 edit 越界改\n' },
      { tool: 'write', path: () => path.resolve(project.root, project.code), text: '被 write 越界改\n' },
    ],
    edits: [],
  }] })
  const beforeOther = await fs.readFile(path.resolve(project.root, project.otherPage))
  const beforeCode = await fs.readFile(path.resolve(project.root, project.code))
  let error
  try { await host.submit(baseArgs(project)) } catch (issue) { error = issue }
  assert.equal(host.writes.length, 2)
  assert.deepEqual(host.writes.map(item => item.denied), [true, true], 'write 与 edit 都必须在执行前被拒')
  assert.deepEqual(await fs.readFile(path.resolve(project.root, project.otherPage)), beforeOther, '另一专题页字节不变')
  assert.deepEqual(await fs.readFile(path.resolve(project.root, project.code)), beforeCode, '研究代码字节不变')
  assert.match(String(error?.message), /scribe 越界写/, '页面没变也要拒发布（审计不受页面变化门控）')
  assert.deepEqual(await publishedDirs(project), [], '不得发布')
})

test('写面｜绕过工具层直接落盘是检测层边界：专题目录内仍被发现并拒发布，目录外不声称能发现', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, { scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（direct）'),
    directWrites: { [`${TOPICS}/${project.topic}/TOPIC.md`]: '绕过工具层直接落盘\n' },
    edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
  let error
  try { await host.submit(baseArgs(project)) } catch (issue) { error = issue }
  assert.equal(host.writes.filter(item => item.denied).length, 0, '这一轮的工具层写是合法的')
  assert.match(String(error?.message), /STATUS\.md 以外的文件/, '专题目录内的直接落盘仍由目录比对发现')
  assert.deepEqual(await publishedDirs(project), [])
  // 目录外的直接落盘：本测试**不**声称能发现（guard 只管工具层，目录比对只看专题目录顶层）。
  const second = await makeProject({ topic: 'fixture-outside' })
  const beforeB = await fs.readFile(path.join(second.root, second.pagePath), 'utf8')
  const hostB = await makeHost(second, { scripts: [{ reads: [second.evidence], page: beforeB.replace('装置已通', '装置已通（outside）'),
    directWrites: { 'kernel/strategy/core.mjs': '// 绕过工具层的目录外写入（本层不检测）\n' },
    edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
  const outsideText = await hostB.submit(baseArgs(second))
  assert.match(outsideText, /审阅会话/, '目录外直接落盘确实不被拦 —— 这是检测边界，写清楚而不是假称隔离')
})

test('写面｜现状页或专题目录是符号链接 ⇒ 派 scribe 之前就拒（目标不可钉死）', async () => {
  const project = await makeProject({ topic: 'fixture-link' })
  const pageAbs = path.resolve(project.root, project.pagePath)
  const realPage = path.resolve(project.root, `${TOPICS}/fixture-link/STATUS.real.md`)
  await fs.rename(pageAbs, realPage)
  let linked = true
  try { await fs.symlink(realPage, pageAbs, 'file') } catch { linked = false }
  // ⛔ 建不出链接就直接判红（而不是静默跳过）：这条不许「没验过也算通过」。
  assert.equal(linked, true, '本机不能创建符号链接：链接反例未被验证，本条不得算通过')
  const host = await makeHost(project, { scripts: [{ reads: [project.evidence], edits: [] }] })
  await assert.rejects(() => host.submit({ ...baseArgs(project), topic: 'fixture-link' }),
    /不是真实路径|links?|链接/i, '解析结果不同于声明路径就必须在派 scribe 前拒')
  assert.equal(host.starts.length, 0, '链接目标不得派 scribe')
})
