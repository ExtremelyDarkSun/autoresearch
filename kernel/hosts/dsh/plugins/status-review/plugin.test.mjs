// GENERATED-BY: DSH agent（r98-status-publication，2026-12-10 +08:00）
// LAST-EDIT: 2026-12-18 便携工作区执行前专题守卫回归。此前： 2026-12-16 主请求路由切换与续接回归。此前： DSH agent（2026-12-15 +08:00）。追加动态门 isPluginEnabled 用例：停用提交/提示/催审但保留安全守卫，审阅中途停用不写面不发布，关注核对在途停用不投递迟到提示，重新启用可恢复。
// PREVIOUS-LAST-EDIT: DSH agent（r105-status-write-fix，2026-12-11 +08:00）。假宿主改成「**真的在执行工具前先问 guard**」：
//   scribe 的每一次 write/edit 都先走子会话 scope 的 guard，返回文案就不落盘（宿主语义），并记下这次调用。
//   因此这里的「越界写」不再靠事后目录比对才被发现 —— 越界写目标在执行前就被拒、字节不变；
//   绕过工具层的直接落盘只作为**检测**层的边界探针（不声称隔离了所有 Node/脚本）。
// PREVIOUS-LAST-EDIT: 首版。隔离假宿主 + 合成 SQLite + 临时专题上的**真实生产链**回归：实际事件 → 提交增量 →
//   独立 scribe 子会话（真实 startContinuable，独立 childId，工具面=5 个，workspace-write）→ 审阅 → 发布已审快照。
// PURPOSE: 证明这条链在我这里的接线真的会跑，而不是「文件存在 / 角色包 / 心跳」冒充：
//   · 正例：重要结果事件 → submit_topic_report → 真派 child（id≠父、toolFilter=5 个工具、workspace-write）
//     → scribe 真读证据 + 真改页（经 guard 放行）+ edits 留痕 → 发布快照（字节=改后页、回执有 reviewerSession/edits）
//     → 聊天拿到快照链接（不是页面本体）。
//   · 写面：scribe 子会话只有本专题 STATUS.md 一个可写目标；写到别处（别的专题页、研究代码、专题目录内其它文件、
//     子目录、相对/上跳路径）在执行前就被 guard 拒，目标字节不变，本轮不发布。工具面必须仍是 5 个（无 shell）。
//   · 负例：页面没变不催提交；同一正文版本最多软提示一次；未绑定/别的项目根/子会话调用一律拒。
//   · 兜底：绕过工具层的直接落盘（模型自己跑 Node/脚本）不受 guard 约束 —— 专题目录内的改动仍由目录比对发现并
//     拒发布；目录外的直接落盘本测试**不**声称能发现（这是检测不足的边界，不是隔离）。
//   · 去重：相同已通过请求返回原回执与原快照，不派新 child、不新建快照；相同失败返回原失败，不重试。
//   · 无损：>200 行的长页照样整页发布，读数 / 解释边界 / 用户原话 / 归因链一个不少，也不搬 STATUS_HISTORY。
//   · 出口：present 拒页面本体、放行已审快照；stream 只就地移除那条未审链接，正文保留。
//   · 取消：审阅中途 abort ⇒ 不发布。
// ⚠️ 边界（如实）：本文件只模拟**宿主子会话接口、guard 调用点与事件流**，不模拟模型。真实 Host 是否把子会话 scope 的
//   guard 施加到子会话自己的工具执行上、真实模型 scribe 会不会越界写、授权 ws 上是否真跑通，都必须另验；
//   本文件全部绿色≠线上已部署。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { apply } from './index.mjs'
import { LINK_REMOVED } from './stream.mjs'

const TOPICS = 'AutoDL实验/实验分析/topics'
const GUIDE = 'AutoDL实验/框架/SCRIBE_STATUS_PROMPT.md'
const ROLE = 'AutoDL实验/框架/roles/scribe.md'
const STORE = 'AutoDL实验/框架/state/status_review'
const TOOL = 'submit_topic_report'
const sha = data => createHash('sha256').update(data).digest('hex')

/** 8 节现状页（含读数、解释边界、用户原话、归因链；可选追加历史行，用来验「页长不截断」）。 */
function pageText({ topic = 'fixture', filler = 0, result = '通过 7/10' } = {}) {
  const lines = [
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
  ]
  for (let index = 0; index < filler; index++) {
    lines.push(`- 历史轮次记录 ${String(index + 1).padStart(3, '0')}：读数保留，解释边界与条件一并保留`)
  }
  return lines.join('\n') + '\n'
}

/** 建一个临时项目根：专题页 + 作业书 + 角色说明 + 证据 + 合成 topics.sqlite。 */
async function makeProject({ topic = 'fixture', filler = 0, sessionId = 'root-a', rows, portable = false } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'status-review-'))
  const write = async (rel, text) => {
    await fs.mkdir(path.dirname(path.join(root, rel)), { recursive: true })
    await fs.writeFile(path.join(root, rel), text)
  }
  await write(`${TOPICS}/${topic}/STATUS.md`, pageText({ topic, filler }))
  await write(GUIDE, '# 审阅作业书（夹具）\n8 节 + 第 1.1 节表格 + 四类不可删内容。\n')
  await write(ROLE, '# scribe 角色说明（夹具）\n只写本专题 STATUS.md。\n')
  await write('EVIDENCE_2026-12-10.md', '读数：7/10\n条件：单臂，温度 0，样本 10 题\n复算：python -B tool/run_eval.py --exp demo\n')
  const dbFile = path.join(root, portable ? '.autoresearch/runtime.sqlite3' : 'AutoDL实验/框架/state/topics.sqlite')
  await fs.mkdir(path.dirname(dbFile), { recursive: true })
  const db = new DatabaseSync(dbFile)
  db.exec('CREATE TABLE topics (id TEXT PRIMARY KEY, generation INTEGER NOT NULL, leader_generation INTEGER NOT NULL, leader_session_id TEXT, status TEXT)')
  db.exec('CREATE TABLE topic_sessions (topic_id TEXT NOT NULL, generation INTEGER NOT NULL, session_id TEXT NOT NULL, status TEXT NOT NULL, ended_at TEXT)')
  const list = rows ?? [{ id: topic, generation: 2, session: sessionId, status: 'active' }]
  for (const row of list) {
    db.prepare('INSERT INTO topics (id,generation,leader_generation,leader_session_id,status) VALUES (?,?,?,?,?)')
      .run(row.id, row.generation, row.generation, `session-${row.session}`, row.status ?? 'active')
    db.prepare('INSERT INTO topic_sessions (topic_id,generation,session_id,status,ended_at) VALUES (?,?,?,?,NULL)')
      .run(row.id, row.generation, `session-${row.session}`, 'open')
  }
  db.close()
  return { root, dbFile, topic, pagePath: `${TOPICS}/${topic}/STATUS.md`, evidence: 'EVIDENCE_2026-12-10.md' }
}

/** 子会话事件里的 read 观测：用宿主权威窗口 meta.lines 提供整份文件。 */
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

/**
 * 隔离假宿主：真实形状的 ctx.on / ctx.agents / ctx.subagents / tools 作用域。
 * @param {object} project makeProject 的返回值。
 * @param {object} options parentId / scribe(script) / hang
 */
async function makeHost(project, options = {}) {
  const handlers = new Map()
  const definitions = new Map()
  const sections = []
  const guards = []
  const children = new Map()
  const starts = []
  const messages = []
  const interrupts = []
  const drains = []
  const steered = []
  const writes = []
  const scripts = [...(options.scripts ?? [])]
  const parentId = options.parentId ?? 'root-a'
  const parent = {
    id: parentId,
    session: {
      id: parentId, events: [], header: { id: parentId, cwd: project.root, origin: 'root', delegationDepth: 0 },
      ownEvents() { return this.events }, snapshotEvents() { return this.events },
    },
    steer(message) { steered.push(message) },
    ctx: {
      inject(_names, callback) {
        callback({
          tools: { register(definition) { definitions.set(definition.name, definition); }, guard(fn) { guards.push(fn) } },
          systemPrompt: { section(section) { sections.push(section) } },
        })
        return { state: 2, dispose: async () => {} }
      },
    },
  }
  parent.__allowed = []
  const sdk = {
    scope: { scopeOf: ctx => ctx.child },
    sandboxPolicy: { setSandboxMode: (session, mode) => session.events.push({ type: 'sandbox/mode', data: { mode } }) },
    agent: { foldConsumedWork: events => ({ end: events.findLast(event => event.type === 'turn/end') }) },
    subagent: { finalAssistantOutput: events => events.findLast(event => event.type === 'assistant/message')?.data?.message?.content },
  }
  const push = (child, type, data) => child.session.events.push({ seq: child.session.events.length + 1, type, data })

  /**
   * 宿主语义：工具执行**之前**先问子会话 scope 上注册的全部 guard；返回文案就短路（不执行）。
   * 这条就是「不能真的改」的落点 —— 不是事后比对，也不是事后回滚。
   * @param {object} child - 子会话。
   * @param {object} exec - {agent, name, arguments}。
   * @returns {Promise<string|undefined>} 拒绝文案；undefined 表示放行。
   */
  async function askGuards(child, exec) {
    for (const guard of child.__guards ?? []) {
      const verdict = await guard(exec)
      if (typeof verdict === 'string' && verdict !== '') return verdict
    }
    return undefined
  }

  /** 走一次真实形状的工具调用：发 tool/call → 问 guard → 放行才落盘 → 发 tool/result。 */
  async function runWriteTool(child, name, filePath, text) {
    const args = { file_path: filePath, content: text }
    const callId = `call-${child.session.events.length}`
    push(child, 'tool/call', { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) })
    const denial = await askGuards(child, { agent: child, name, arguments: args })
    writes.push({ childId: child.id, name, filePath, denied: denial !== undefined, denial })
    if (denial === undefined) {
      await fs.mkdir(path.dirname(filePath), { recursive: true })
      await fs.writeFile(filePath, text)
    }
    push(child, 'tool/result', { turn: 1, step: 1, message: { toolCallId: callId, isError: denial !== undefined,
      content: [{ type: 'text', text: denial ?? `已写入 ${filePath}` }] } })
    return denial
  }

  /** 真的驱动一轮子会话：assemble（过滤工具）→ llm/stream → 读证据 → 经 guard 改页 → JSON 回传 → turn/end。 */
  async function drive(child, prompt) {
    const plan = scripts.shift()
    if (plan === undefined) throw new Error('测试脚本没有下一轮 scribe 剧本')
    push(child, 'user/message', { message: { content: [{ type: 'text', text: prompt }] } })
    const assembly = { tools: child.ctx.tools.schemas(child) }
    const visible = await child.localHandlers.get('system-prompt/assemble')(assembly, {}, async () => assembly)
    for (const handler of handlers.get('llm/stream') ?? []) {
      const outcome = handler({ sessionId: child.id, tools: visible.tools }, () => ({ [Symbol.asyncIterator]: async function* empty() {} }))
      assert.equal(outcome === undefined || typeof outcome?.[Symbol.asyncIterator] === 'function', true, 'llm/stream 处理器只应返回流或什么都不返回')
    }
    const pageAbsolute = path.join(project.root, project.pagePath)
    const prePageSha = sha(await fs.readFile(pageAbsolute))
    // 本次必读证据：真读全文（宿主权威窗口），或者故意少读一行用来验「证据未读完不发布」。
    for (const rel of plan.reads ?? []) {
      const absolute = path.join(project.root, rel)
      const text = await fs.readFile(absolute, 'utf8')
      const events = readEvents(absolute, text, `read-${child.session.events.length}`)
      if (plan.truncateRead === rel) {
        const obs = events[1].data
        obs.meta.lines = obs.meta.lines.slice(0, 1)
        obs.meta.totalLines = obs.meta.lines.length
      }
      for (const event of events) push(child, event.type, event.data)
    }
    // scribe 真的走工具改页（按剧本也可能什么都不改），越过写面限制的调用会被 guard 在执行前拒。
    await plan.afterReads?.()
    if (typeof plan.page === 'string') await runWriteTool(child, plan.pageTool ?? 'write', pageAbsolute, plan.page)
    for (const [rel, text] of Object.entries(plan.extraWrites ?? {})) await runWriteTool(child, 'write', path.join(project.root, rel), text)
    // ⚠️ 边界探针：直接落盘，**不**走工具层（模拟模型自己跑 Node/脚本写文件）。guard 拦不到这一层；
    // 专题目录内的这种改动仍能被 changedFiles 发现，目录外的本测试不声称能发现。
    for (const [rel, text] of Object.entries(plan.directWrites ?? {})) {
      await fs.mkdir(path.dirname(path.join(project.root, rel)), { recursive: true })
      await fs.writeFile(path.join(project.root, rel), text)
    }
    if (plan.hang === true) return new Promise(() => {})
    const verdict = plan.focus ? plan.focus(JSON.parse(prompt.split('本轮输入JSON：').at(-1))) : {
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
    // 子会话自己的 scope：池与插件在这上面注册执行前 guard（工具名级 + 写面级），本假宿主会真的调用它们。
    child.__guards = []
    child.ctx.tools = {
      restrict({ allow: next }) { allowList = next },
      view: () => ({ restrictableNames: new Set(allowList) }),
      schemas: () => allowList.map(name => ({ name })),
      presentAs() {},
      guard(fn) { child.__guards.push(fn) },
    }
    child.localHandlers = new Map()
    child.ctx.on = (name, fn) => { child.localHandlers.set(name, fn) }
    child.whenIdle = () => child.work ?? Promise.resolve()
    children.set(id, child)
    for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
    child.__allow = [...allowList]
    return child
  }

  const ctx = {
    on(name, handler) {
      const list = handlers.get(name) ?? []
      list.push(handler)
      handlers.set(name, list)
      return () => handlers.set(name, list.filter(item => item !== handler))
    },
    get: () => undefined,
    agents: { get: id => (id === parentId ? parent : children.get(id)), roots: () => [parent], list: () => [parent] },
    effect(callback) { const cleanup = callback(); return () => cleanup?.() },
    tools: { register(definition) { definitions.set(definition.name, definition); return () => definitions.delete(definition.name) }, schemas: () => [] },
    provide() {},
    logger: { info() {}, warn() {} },
    subagents: {
      async startContinuable(spec) {
        starts.push({ route:spec.request.agentOptions, childId: spec.childId, allow: spec.request?.toolFilter?.allow ?? [], toolFilterPresent: spec.request?.toolFilter !== undefined, prompt: spec.request?.prompt?.[0]?.text ?? '' })
        const child = await materialize(spec.childId, spec.request?.toolFilter?.allow ?? [])
        child.work = Promise.resolve().then(() => drive(child, spec.request.prompt[0].text))
        child.work.catch(() => {})
        return { childId: spec.childId, messageId: 'm-initial' }
      },
      async sendMessage(_parent, id, content) {
        messages.push({ id, text: content?.[0]?.text ?? '' })
        const child = children.get(id) ?? await materialize(id, [])
        for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
        child.work = Promise.resolve().then(() => drive(child, content[0].text))
        child.work.catch(() => {})
        return 'm-next'
      },
      interrupt(id, authority) { interrupts.push({ id, kind: authority?.kind }) },
      async drainContinuableChildren(_parent, ids) { drains.push([...ids]) },
    },
  }
  await apply(
    ctx,
    { enabled: true, projectRoot: project.root, profileDir: path.join(project.root, 'profile'), ...options.config },
    { parentRoute:options.parentRoute, defineTool: definition => definition, continuationSdk: sdk, ...(typeof options.isPluginEnabled === 'function' ? { isPluginEnabled: options.isPluginEnabled } : {}) },
  )
  const tool = definitions.get(TOOL)
  assert.ok(tool, 'submit_topic_report 必须真的注册到宿主工具面')
  return { ctx, parent, tool, starts, messages, interrupts, drains, steered, writes, guards, sections, children, definitions, handlers,
    submit: (args, agent = parent, signal = new AbortController().signal) => tool.execute(args, { agent, signal }) }
}

const baseArgs = project => ({ topic: project.topic, evidence_paths: [project.evidence], summary: '本轮结果：7/10 通过；结论仅限单臂、样本 10 题，尚未跨机。', force_full: false })

// ───────────────────────── 启用口径 ─────────────────────────
test('启用口径｜没有显式 enabled:true 就一个 hook/工具都不注册（装插件≠启用）', async () => {
  const handlers = new Map()
  const definitions = new Map()
  const ctx = {
    on(name, handler) { const list = handlers.get(name) ?? []; list.push(handler); handlers.set(name, list); return () => {} },
    get: () => undefined,
    agents: { roots: () => [], list: () => [] },
    effect(callback) { callback(); return () => {} },
    tools: { register(definition) { definitions.set(definition.name, definition); return () => {} }, schemas: () => [] },
    provide() {},
    logger: { info() {}, warn() {} },
    subagents: {},
  }
  await apply(ctx, { projectRoot: os.tmpdir(), profileDir: path.join(os.tmpdir(), 'profile') }, { defineTool: definition => definition })
  assert.equal(handlers.size, 0, '未显式启用时不得注册任何事件 hook')
  assert.equal(definitions.size, 0, '未显式启用时不得注册 submit_topic_report')
})

test('便携工作区｜显式权威库经真实 Python 查询后可发布，不复制旧库', async () => {
  const project = await makeProject({portable:true})
  const python = process.env.AR_TEST_PYTHON ?? spawnSync('python', ['-c','import sys;print(sys.executable)'], {encoding:'utf8',shell:false}).stdout?.trim()
  assert.ok(python && path.isAbsolute(python))
  const originalDb = sha(await fs.readFile(project.dbFile))
  const page = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, {
    config: {databasePath:project.dbFile,pythonExecutable:python},
    scripts: [{reads:[project.evidence],page:page.replace('- 本轮未改：等下一轮主实验','- 并入便携工作区的本轮研究增量'),
      edits:[{action:'compress',location:'§5',reason:'整合本轮增量',infoLoss:'不丢读数与条件'}]}],
  })
  await host.submit(baseArgs(project))
  const entries = (await fs.readdir(path.join(project.root, STORE))).filter(name=>!name.endsWith('.tmp'))
  assert.equal(entries.length, 1)
  assert.equal(host.starts.length, 1)
  assert.equal(sha(await fs.readFile(project.dbFile)), originalDb)
  assert.equal(await fs.stat(path.join(project.root,'AutoDL实验/框架/state/topics.sqlite')).then(()=>true,()=>false), false)
})

test('便携工作区｜执行前专题守卫与显式权威库一致，不读旧 topics.sqlite', async () => {
  const project = await makeProject({portable:true})
  const python = process.env.AR_TEST_PYTHON ?? spawnSync('python', ['-c','import sys;print(sys.executable)'], {encoding:'utf8',shell:false}).stdout?.trim()
  assert.ok(python && path.isAbsolute(python))
  const host = await makeHost(project, {config:{databasePath:project.dbFile,pythonExecutable:python}})
  assert.equal(host.guards.length, 1, '必须挂上执行前专题守卫')
  const guard = host.guards[0]
  // 旧库不存在：守卫仍须按显式 databasePath 核对负责人，放行当前负责人的本专题写入。
  assert.equal(await fs.stat(path.join(project.root,'AutoDL实验/框架/state/topics.sqlite')).then(()=>true,()=>false), false)
  const allowed = guard({agent:host.parent,name:'edit',arguments:{file_path:`${TOPICS}/${project.topic}/EVIDENCE_2026-12-18.md`}})
  assert.equal(allowed, undefined, '当前负责人的专题文件写入必须放行')
  // 非本会话负责的专题仍拦，且提示使用实际的显式库路径。
  const denied = guard({agent:host.parent,name:'write',arguments:{file_path:`${TOPICS}/someone-else/STATUS.md`}})
  assert.match(denied, /专题绑定检查/)
  assert.match(denied, /当前无有效负责人/)
  assert.ok(denied.includes('--db .autoresearch/runtime.sqlite3'), '提示里的库路径必须是显式配置的权威库')
})

// ───────────────────────── 正例 ─────────────────────────
test('正例｜重要结果事件 → 提交增量 → 真派独立 scribe 改页 → 发布已审快照', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const edited = before.replace('- 本轮未改：等下一轮主实验', '- 并入本轮增量：7/10 通过；结论只限单臂、样本 10 题。')
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: edited,
      edits: [{ action: 'compress', location: '§3 结果', reason: '并入本轮增量并合并同事实', infoLoss: '不丢：读数与条件都保留' }] }],
  })
  const text = await host.submit(baseArgs(project))

  // ① 真的派了独立 scribe：id 与父会话不同、工具面正好 5 个、工作区可写。
  assert.equal(host.starts.length, 1, '必须真的经 startContinuable 派出 scribe')
  const reviewerId = host.starts[0].childId
  assert.notEqual(reviewerId, host.parent.session.id, 'scribe 身份必须独立于主会话')
  assert.deepEqual(host.starts[0].allow, ['read', 'glob', 'grep', 'write', 'edit'])
  const child = host.children.get(reviewerId)
  assert.equal(child.session.events.filter(e => e.type === 'sandbox/mode').at(-1)?.data?.mode, 'workspace-write')
  // ② 发布的快照 = 改后页面字节，回执记独立审阅会话与 edits。
  const dir = path.join(project.root, STORE)
  const [id] = (await fs.readdir(dir)).filter(name => !name.endsWith('.tmp'))
  const snapshot = await fs.readFile(path.join(dir, id, 'STATUS.md'), 'utf8')
  const receipt = JSON.parse(await fs.readFile(path.join(dir, id, 'receipt.json'), 'utf8'))
  assert.equal(sha(snapshot), receipt.reportSha256)
  assert.equal(receipt.reviewerSession, reviewerId)
  assert.notEqual(receipt.ownerSession, receipt.reviewerSession)
  assert.ok(receipt.edits.reported.length >= 1, 'edits 必须留痕')
  assert.match(snapshot, /并入本轮增量/)
  // ③ 聊天返回的是已审快照链接，不是页面本体。
  assert.match(text, /审阅会话/)
  assert.ok(text.includes(path.join(dir, id, 'STATUS.md').replaceAll('\\', '/')), '返回文本要给已审快照路径')
  assert.ok(!text.includes(`topics/${project.topic}/STATUS.md`), '不能给未审页面本体链接')
})

// ───────────────────────── 非事件负例 ─────────────────────────
test('负例｜页面没变不催提交；同一正文版本最多软提示一次', async () => {
  const project = await makeProject()
  const host = await makeHost(project, { scripts: [] })
  const turnStopping = host.handlers.get('agent/turn-stopping')
  assert.ok(turnStopping?.length, '必须自动接 agent/turn-stopping（不是只能手动调用）')
  await turnStopping[0]({ agent: host.parent, signal: new AbortController().signal })
  assert.equal(host.steered.length, 0, '正文没变就不该催提交')
  // 正文变了：只软提示一次，重复轮不再刷。
  await fs.writeFile(path.join(project.root, project.pagePath), pageText({ topic: project.topic, result: '通过 8/10' }))
  await turnStopping[0]({ agent: host.parent, signal: new AbortController().signal })
  await turnStopping[0]({ agent: host.parent, signal: new AbortController().signal })
  assert.equal(host.steered.length, 1, '同一正文版本只提示一次')
  assert.match(host.steered[0].content[0].text, /五类|重要结果|结论/)
  assert.match(host.steered[0].content[0].text, /没有实质变化就继续工作/)
})

// ───────────────────────── 错绑定 ─────────────────────────
test('负例｜未绑定专题、别的项目根、子会话调用都拒绝', async () => {
  const project = await makeProject()
  const host = await makeHost(project, { scripts: [] })
  // 未绑定：库里没有这个专题的 open 任期。
  await assert.rejects(() => host.submit({ ...baseArgs(project), topic: 'other-topic' }), /未有效绑定|没有该专题|topic/i)
  // 子会话调用：exec.agent 不是根会话。
  const child = { session: { id: 'child-x', header: { cwd: project.root, origin: 'subagent', delegationDepth: 1 }, ownEvents: () => [] } }
  await assert.rejects(() => host.submit(baseArgs(project), child), /只允许目标项目的主会话/)
  // 别的项目根：header.cwd 不在本项目内。
  const foreign = { session: { id: 'root-a', header: { cwd: os.tmpdir(), origin: 'root', delegationDepth: 0 }, ownEvents: () => [] } }
  await assert.rejects(() => host.submit(baseArgs(project), foreign), /只允许目标项目的主会话/)
  assert.equal(host.starts.length, 0, '拒绝路径一条都不该派 scribe')
})

// ───────────────────────── 写面限制（执行前） ─────────────────────────
test('写面｜scribe 越界写同目录其它文件被拦在执行前（字节不变、本轮不发布）；绕过工具的直接落盘仍由目录比对发现', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const topicFile = `${TOPICS}/${project.topic}/TOPIC.md`
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（改）'),
      extraWrites: { [topicFile]: '被 scribe 越界改了\n' },
      edits: [{ action: 'compress', location: '§2', reason: '精简', infoLoss: '不丢' }] }],
  })
  await assert.rejects(() => host.submit(baseArgs(project)), /scribe 越界写/)
  // 关键：不是「写了再拒发布」，而是**执行前就拒**，目标文件一个字节都没变。
  await assert.rejects(() => fs.readFile(path.join(project.root, topicFile)), /ENOENT/, '被拒的写调用不得落盘')
  const denied = host.writes.filter(item => item.denied)
  assert.equal(denied.length, 1, '越界写调用必须真的被 guard 拒掉')
  assert.match(denied[0].denial, /scribe 写面限制/)
  const store = path.join(project.root, STORE)
  const published = (await fs.readdir(store).catch(() => [])).filter(name => !name.endsWith('.tmp'))
  assert.deepEqual(published, [], '越界写不得产生任何已审快照')

  // ⚠️ 边界：绕过工具层直接落盘（模型自己跑 Node/脚本）不受 guard 约束，只有专题目录内的这种改动
  // 还能被事后目录比对发现。这条是「检测不足」的证据，不是隔离。
  const second = await makeProject({ topic: 'fixture-b' })
  const beforeB = await fs.readFile(path.join(second.root, second.pagePath), 'utf8')
  const hostB = await makeHost(second, { parentId: 'root-a', scripts: [{ reads: [second.evidence],
    page: beforeB.replace('装置已通', '装置已通（改2）'),
    directWrites: { [`${TOPICS}/fixture-b/TOPIC.md`]: '绕过工具层直接落盘\n' },
    edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }] })
  await assert.rejects(() => hostB.submit({ ...baseArgs(second) }), /STATUS\.md 以外的文件/)
  assert.deepEqual((await fs.readdir(path.join(second.root, STORE)).catch(() => [])).filter(name => !name.endsWith('.tmp')), [])

  // 改页但 edits 为空 ⇒ 拒发布。
  const third = await makeProject({ topic: 'fixture-c' })
  const beforeC = await fs.readFile(path.join(third.root, third.pagePath), 'utf8')
  const hostC = await makeHost(third, { parentId: 'root-a', scripts: [{ reads: [third.evidence], page: beforeC.replace('装置已通', '装置已通（改3）'), edits: [] }] })
  await assert.rejects(() => hostC.submit({ ...baseArgs(third) }), /edits 里没有留下改动痕迹/)
  assert.deepEqual((await fs.readdir(path.join(third.root, STORE)).catch(() => [])).filter(name => !name.endsWith('.tmp')), [])
})

// ───────────────────────── 重复成功 ─────────────────────────
test('关注核对｜原会话处理纠正，保留两条原话，不引入运行消息', async () => {
  const {readFocusState} = await import('./focus.mjs')
  const project = await makeProject()
  const human = ['请只比较单臂样本的结果', '纠正：样本数应为十二题，不要自动启动实验。']
  const answer = '结论只限单臂样本，不推断跨机效果。'
  const focus = data => {
    const [m] = data.messages
    const first = m.text === human[0]
    return {batch_id:data.batchId, status_sha256:data.status.sha256, reply_sha256:data.reply.sha256,
      decisions:[{kind:first?'new':'correct', item_id:data.prior.items[0]?.id??null, message_ids:[m.id],
        summary:m.text, quotes:[{message_id:m.id,quote:m.text}], page_quote:first?'分母 10 题，可复算命令':null,
        response_quote:first?answer:null, missing:first?'':'核实样本数'}]}
  }
  const host = await makeHost(project,{scripts:[{focus},{focus}]})
  const events = host.parent.session.events
  const push = (type,data) => events.push({type,data,time:Date.now(),seq:events.length+1})
  const content = text => [{type:'text',text}]
  for (const text of human) {
    push('user/message',{role:'user',id:randomUUID(),source:{kind:'runtime-context'},content:content('自动消息')})
    push('user/message',{role:'user',id:randomUUID(),source:{kind:'user'},content:content(text)})
    push('assistant/message',{message:{content:content(answer)}})
    for (const stop of host.handlers.get('agent/turn-stopping')) await stop({agent:host.parent,signal:new AbortController().signal})
    push('turn/end',{reason:{kind:'completed'}})
  }
  assert.equal(host.starts.length,1,JSON.stringify(host.steered))
  assert.deepEqual(host.starts[0].allow,[])
  assert.deepEqual(host.messages.map(m=>m.id),[host.starts[0].childId])
  const state = await readFocusState(project.root,project.topic)
  assert.equal(state.items.length,1)
  assert.equal(state.items[0].summary,human[1])
  assert.deepEqual(state.items[0].refs.map(ref=>ref.quote),human)
  assert.equal(state.pending.length,1)
  assert.equal(host.writes.length,0)
})

test('报告审阅｜第九次仍由原审阅会话处理', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root,project.pagePath),'utf8')
  const scripts = Array.from({length:9},(_,i)=>({reads:[project.evidence],page:before.replace('装置已通',`装置已通（${i}）`),
    edits:[{action:'compress',location:'§2',reason:'更新本轮结果',infoLoss:'不丢'}]}))
  const host = await makeHost(project,{scripts})
  for (let i=0;i<9;i++) await host.submit({...baseArgs(project),summary:`第${i+1}次：${baseArgs(project).summary}`})
  assert.equal(host.starts.length,1)
  assert.deepEqual(host.messages.map(m=>m.id),Array(8).fill(host.starts[0].childId))
  assert.equal((await fs.readdir(path.join(project.root,STORE))).length,9)
})

test('审阅中交接或换代：旧审阅者不能再写原页面', async () => {
  for (const [owner, pageTool] of [['session-other', 'write'], ['session-root-a', 'edit']]) {
    const project = await makeProject()
    const file = path.join(project.root, project.pagePath)
    const before = await fs.readFile(file, 'utf8')
    const host = await makeHost(project, {scripts: [{reads:[project.evidence], pageTool, page:before + '过期修改\n', afterReads() {
      const db = new DatabaseSync(project.dbFile)
      try {
        db.prepare('UPDATE topics SET generation=3,leader_generation=3,leader_session_id=?').run(owner)
        db.prepare('UPDATE topic_sessions SET generation=3,session_id=?').run(owner)
      } finally { db.close() }
    }}]})
    await assert.rejects(() => host.submit(baseArgs(project)), /绑定|交接|换代/)
    assert.equal(host.writes.length, 1)
    assert.match(host.writes[0].denial, /原会话/)
    assert.equal(await fs.readFile(file, 'utf8'), before)
  }
})

test('去重｜相同已通过请求回同回执同快照、不派新 scribe；改了页则续同一 childId', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, {
    scripts: [
      { reads: [project.evidence], page: before.replace('装置已通', '装置已通（轮1）'), edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] },
      { reads: [project.evidence], page: before.replace('装置已通', '装置已通（轮2）'), edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] },
    ],
  })
  const first = await host.submit(baseArgs(project))
  const store = path.join(project.root, STORE)
  const firstDirs = (await fs.readdir(store)).filter(name => !name.endsWith('.tmp'))
  assert.equal(firstDirs.length, 1)
  // 完全相同的内容再提：复用原回执与原快照，不派新 child、不新建快照。
  const again = await host.submit(baseArgs(project))
  assert.equal(host.starts.length, 1, '相同已通过请求不派新 scribe')
  assert.equal((await fs.readdir(store)).filter(name => !name.endsWith('.tmp')).length, 1, '不新建快照')
  assert.ok(again.startsWith(first), '相同内容应返回原回执（同一份快照链接与页面改动行）')
  assert.match(again, /复用原回执与快照/)
  // 内容真的变了：续接同一 childId（sticky 身份），走 sendMessage，不换人。
  const changed = await host.submit({ ...baseArgs(project), summary: '下一阶段：跨条件对照未起跑，读数仍 7/10；结论边界不变。' })
  assert.equal(host.starts.length, 1, '换代不应新建 child')
  assert.equal(host.messages.length, 1, '续接走 sendMessage')
  assert.equal(host.messages[0].id, host.starts[0].childId, '同一任期续同一 childId')
  assert.match(changed, /审阅方式/)
})

// ───────────────────────── 重复失败 ─────────────────────────
test('去重｜相同失败输入返回原失败、不自动重试、不发布', async () => {
  const project = await makeProject()
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], verdict: 'changes_requested',
      issues: [{ id: 'I1', category: 'authenticity', location: '§3 结果', problem: '读数与证据不符', evidence: 'EVIDENCE_2026-12-10.md 第 1 行', change: '按证据改正读数' }] }],
  })
  const first = await host.submit(baseArgs(project))
  assert.equal(JSON.parse(first).verdict, 'changes_requested')
  assert.deepEqual((await fs.readdir(path.join(project.root, STORE)).catch(() => [])).filter(n => !n.endsWith('.tmp')), [], '未通过不得发布')
  // 相同输入再提：返回上次那条失败意见（reused），不重派 scribe、不自动重试。
  const again = JSON.parse(await host.submit(baseArgs(project)))
  assert.equal(again.reused, true)
  assert.equal(again.verdict, 'changes_requested')
  assert.equal(host.starts.length, 1, '相同失败输入不重派 scribe')
  const next = await makeHost(project, { scripts: [{reads:[project.evidence]}] })
  const cached = JSON.parse(await next.submit(baseArgs(project)))
  assert.equal(cached.reused,true)
  assert.deepEqual(cached.issues,again.issues)
  assert.equal(next.starts.length,0)
  await fs.appendFile(path.join(project.root,project.evidence),'\n补充证据\n')
  assert.match(await next.submit(baseArgs(project)),/查看本轮已审报告/)
  assert.equal(next.starts.length,1)
})

// ───────────────────────── 证据未读完 ─────────────────────────
test('负例｜scribe 没读完必读证据 ⇒ 不发布；相同输入再提回原失败（错误缓存、不重试）', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], truncateRead: project.evidence, page: before.replace('装置已通', '装置已通（改3）'),
      edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }],
  })
  await assert.rejects(() => host.submit(baseArgs(project)), /scribe未完整读到当前证据/)
  assert.deepEqual((await fs.readdir(path.join(project.root, STORE)).catch(() => [])).filter(n => !n.endsWith('.tmp')), [], '证据没读完不得发布')
  await assert.rejects(() => host.submit(baseArgs(project)), error => {
    assert.match(error.message, /本条与上次失败输入相同/)
    return error.code === 'REVIEW_FAILURE_CACHED'
  })
  assert.equal(host.starts.length, 1, '相同失败输入不重派 scribe、不自动重试')
  const next = await makeHost(project,{scripts:[]})
  await assert.rejects(next.submit(baseArgs(project)),{code:'REVIEW_FAILURE_CACHED'})
  const second = 'additional-evidence.md'
  await fs.writeFile(path.join(project.root,second),'补充证据\n')
  await fs.rename(path.join(project.root,project.evidence),path.join(project.root,project.evidence+'.moved'))
  await assert.rejects(next.submit({...baseArgs(project),evidence_paths:[second]}),/上次没读完的必读证据/)
  assert.equal(next.starts.length,0)
})

// ───────────────────────── 无损 + 页长 ─────────────────────────
test('无损｜>200 行长页整页发布，读数/解释边界/用户原话/归因链一条不少，也不搬 STATUS_HISTORY', async () => {
  const project = await makeProject({ topic: 'long-page', filler: 240 })
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  assert.ok(before.split('\n').length > 200, '夹具页面必须超过 200 行')
  // scribe 真的动手精简（不设字数门槛，只删同轮重复与啰嗦表达，四类不可删内容一律保留）。
  const compressed = before.replace('## §5 本轮改了什么\n- 本轮未改：等下一轮主实验\n', '## §5 本轮改了什么\n- 未改（等下一轮主实验）\n')
  assert.notEqual(compressed, before, '夹具必须真的改页，否则验不出留痕与字节')
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: compressed,
      edits: [{ action: 'compress', location: '全页', reason: '删同轮重复与空行，不设字数门槛', infoLoss: '不丢：读数、边界、原话、归因都保留' }] }],
  })
  const text = await host.submit({ ...baseArgs(project) })
  const store = path.join(project.root, STORE)
  const [id] = (await fs.readdir(store)).filter(name => !name.endsWith('.tmp'))
  const snapshot = await fs.readFile(path.join(store, id, 'STATUS.md'), 'utf8')
  assert.equal(sha(snapshot), sha(compressed), '发布字节必须就是 scribe 改后的整页，不做页长截断')
  assert.ok(snapshot.split('\n').length > 200, '取消页长后长页不得被截短')
  for (const kept of ['通过 7/10', '分母 10 题', '解释边界不允许这样外推', '我想知道这个结论能推到多大范围', '跨机表现未验']) {
    assert.ok(snapshot.includes(kept), `不得丢研究条件/原话/归因：${kept}`)
  }
  assert.match(text, /页面改动：删 \d+ 行 \/ 增 \d+ 行/)
  // 不许把历史轮次搬走。
  await assert.rejects(() => fs.readFile(path.join(project.root, TOPICS, project.topic, 'STATUS_HISTORY.md')), /ENOENT/)
})

// ───────────────────────── 出口 ─────────────────────────
test('出口｜present 拒页面本体并给快照提示；stream 只移除那条未审链接、正文保留', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（轮1）'), edits: [{ action: 'compress', location: '§2', reason: 'r', infoLoss: '不丢' }] }],
  })
  assert.equal(host.guards.length, 1, '必须挂上执行前 guard')
  const guard = host.guards[0]
  // 未审页面本体：拦（此时还没有任何已审快照，文案不给假快照）。
  const denied = await guard({ agent: host.parent, name: 'present', arguments: { files: [{ path: project.pagePath }] } })
  assert.match(denied, /不能直接用页面本体做文件卡/)
  assert.match(denied, /未审页面本体不能通过present发布/)
  // 未绑定的写专题文件：拦（执行前绑定检查）。
  const guardWrite = guard({ agent: host.parent, name: 'write', arguments: { file_path: `${TOPICS}/someone-else/STATUS.md` } })
  assert.match(guardWrite, /专题绑定检查/)
  // 已审快照：放行。
  await host.submit(baseArgs(project))
  const store = path.join(project.root, STORE)
  const [id] = (await fs.readdir(store)).filter(name => !name.endsWith('.tmp'))
  const snapshotRel = path.join(store, id, 'STATUS.md')
  assert.equal(await guard({ agent: host.parent, name: 'present', arguments: { files: [{ path: snapshotRel }] } }), undefined)
  // 页面本体即使已有快照也照样拦，并给出最近那份已审快照路径（不催重交）。
  const hinted = await guard({ agent: host.parent, name: 'present', arguments: { files: [{ path: project.pagePath }] } })
  assert.match(hinted, /不是已审发布件/)
  assert.ok(hinted.includes(snapshotRel.replaceAll('\\', '/')), '拒绝文案要给出已审快照路径')
  // stream：未审链接就地移除，正文保留。宿主是瀑布式 —— 按注册顺序串起来（池的 handler 在前、
  // 插件的 guard 在后），不能只取 handlers[0]（那样只会拿到池的透传）。
  const payload = { sessionId: host.parent.session.id, tools: [] }
  async function* upstream() {
    yield { type: 'text-delta', index: 0, text: `本轮跑完 7/10。详见 [现状页](<${project.pagePath}>)，结论只限单臂。` }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
  const chain = (host.handlers.get('llm/stream') ?? []).reduceRight((next, handler) => () => handler(payload, next), () => upstream())
  let shown = ''
  for await (const chunk of chain()) {
    if (chunk.type === 'text-delta') shown += chunk.text ?? ''
  }
  assert.ok(shown.includes(LINK_REMOVED), '未审链接必须被就地移除')
  assert.ok(shown.includes('本轮跑完 7/10') && shown.includes('结论只限单臂'), '正文不得被整条吞掉')
  assert.ok(!shown.includes(`topics/${project.topic}/STATUS.md`), '未审页面路径不得显示')
})

// ───────────────────────── 取消 ─────────────────────────
test('安全｜审阅中途取消 ⇒ 不发布、不缓存失败', async () => {
  const project = await makeProject()
  const host = await makeHost(project, { scripts: [{ hang: true }] })
  const controller = new AbortController()
  const running = host.submit(baseArgs(project), host.parent, controller.signal)
  // 等 scribe 真的挂上去再取消（不是凭时钟推断）。
  for (let index = 0; index < 200 && host.starts.length === 0; index++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(host.starts.length, 1)
  controller.abort()
  await assert.rejects(() => running, /取消|abort|中断/i)
  assert.deepEqual((await fs.readdir(path.join(project.root, STORE)).catch(() => [])).filter(n => !n.endsWith('.tmp')), [], '取消不得发布任何快照')
  assert.ok(host.interrupts.length >= 1, '取消要真的发停止信号')
})

// ───────────────────────── 动态开关 ─────────────────────────
test('动态开关｜停用报告自动化：提交明确拒绝、提示停用、催审停止，但安全守卫仍挂载；重新启用可提交', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  const edited = before.replace('- 本轮未改：等下一轮主实验', '- 停用后重新启用：本轮增量已审并发布')
  let enabled = false
  const gateCalls = []
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: edited, edits: [{ action: 'compress', location: '§5', reason: '并入本轮增量', infoLoss: '不丢读数与条件' }] }],
    isPluginEnabled: (id, agent) => { gateCalls.push({ id, sessionId: agent?.session?.id }); return enabled },
  })
  // 安全守卫必须仍然挂载：停用报告自动化不能变成无审发布。
  assert.equal(host.guards.length, 1, '停用时仍须挂载 present/写面安全 guard')
  const denied = await host.guards[0]({ agent: host.parent, name: 'present', arguments: { files: [{ path: project.pagePath }] } })
  assert.match(denied, /未审页面本体不能通过present发布/)
  // 提交被明确拒绝，不派 scribe、不生成快照。
  await assert.rejects(() => host.submit(baseArgs(project)), /报告自动化已停用|不能提交报告/)
  assert.equal(host.starts.length, 0)
  assert.deepEqual((await fs.readdir(path.join(project.root, STORE)).catch(() => [])).filter(name => !name.endsWith('.tmp')), [])
  // 系统提示明确告知不可提交、仍需审阅。
  const section = host.sections.find(item => item.name === 'status-review')
  assert.ok(section, 'status-review 系统提示仍挂载')
  assert.match(section.text(), /已停用.*不能提交报告.*仍需审阅/s)
  // 停用时轮末不跑关注核对、不催审。
  await fs.writeFile(path.join(project.root, project.pagePath), edited)
  for (const stop of host.handlers.get('agent/turn-stopping') ?? []) await stop({ agent: host.parent, signal: new AbortController().signal })
  assert.equal(host.steered.length, 0)
  assert.equal(host.starts.length, 0)
  assert.ok(gateCalls.some(call => call.id === 'status-review' && call.sessionId === 'root-a'))
  // 重新启用：同一插件实例直接恢复提交与发布，无需重载或重新 apply。
  enabled = true
  const text = await host.submit(baseArgs(project))
  assert.equal(host.starts.length, 1)
  assert.match(text, /审阅会话/)
  const entries = (await fs.readdir(path.join(project.root, STORE))).filter(name => !name.endsWith('.tmp'))
  assert.equal(entries.length, 1)
})

test('动态开关｜关注核对在途停用：迟到关注提示与轮末催审都不再投递', async () => {
  const project = await makeProject()
  const human = '请核对本批关注的页面来源'
  const answer = '已核对本批关注'
  let enabled = true
  const focus = data => {
    const [m] = data.messages
    return {
      batch_id: data.batchId, status_sha256: data.status.sha256, reply_sha256: data.reply.sha256,
      decisions: [{
        kind: 'new', item_id: null, message_ids: [m.id], summary: m.text,
        quotes: [{ message_id: m.id, quote: m.text }],
        page_quote: '分母 10 题，可复算命令', response_quote: answer, missing: '核实页面是否补上来源',
      }],
    }
  }
  const host = await makeHost(project, {
    isPluginEnabled: (id, agent) => { assert.equal(id, 'status-review'); return enabled },
    scripts: [{ afterReads() { enabled = false }, focus }],
  })
  const events = host.parent.session.events
  const push = (type, data) => events.push({ type, data, time: Date.now(), seq: events.length + 1 })
  const content = text => [{ type: 'text', text }]
  push('user/message', { role: 'user', id: randomUUID(), source: { kind: 'user' }, content: content(human) })
  push('assistant/message', { message: { content: content(answer) } })
  for (const stop of host.handlers.get('agent/turn-stopping')) await stop({ agent: host.parent, signal: new AbortController().signal })
  assert.equal(host.starts.length, 1, '停用前已开始的关注检查不得重派')
  assert.equal(host.steered.length, 0, '停用后迟到的关注提示与催审都不得注入')
  await assert.rejects(fs.stat(path.join(project.root, 'AutoDL实验/框架/state/status_review_focus', project.topic, 'state.json')), { code: 'ENOENT' }, '停用后不得写关注状态')
})

test('动态开关｜审阅中途停用：写面被拒、发布前复检失败，不产生快照', async () => {
  const project = await makeProject()
  const before = await fs.readFile(path.join(project.root, project.pagePath), 'utf8')
  let enabled = true
  const host = await makeHost(project, {
    scripts: [{ reads: [project.evidence], page: before.replace('装置已通', '装置已通（动态门停用）'), afterReads() { enabled = false }, edits: [{ action: 'compress', location: '§2', reason: '更新结果', infoLoss: '不丢' }] }],
    isPluginEnabled: () => enabled,
  })
  await assert.rejects(() => host.submit(baseArgs(project)), /报告自动化已停用|绑定|交接|换代/)
  assert.equal(host.starts.length, 1)
  assert.equal(host.writes.length, 1)
  assert.equal(host.writes[0].denied, true, '停用后审阅者不得再写现状页')
  assert.match(host.writes[0].denial, /原会话|专题|绑定/)
  assert.equal(await fs.readFile(path.join(project.root, project.pagePath), 'utf8'), before, '页面字节不得改变')
  assert.deepEqual((await fs.readdir(path.join(project.root, STORE)).catch(() => [])).filter(name => !name.endsWith('.tmp')), [], '停用后不得发布任何快照')
})


test('父路由：scribe 和关注检查不换人、不缓存未派工的路由拒绝',async t=>{
  const {parentRoute}=await import('../workspace-host/index.mjs')
  const project=await makeProject()
  const page=await fs.readFile(path.join(project.root,project.pagePath),'utf8')
  const scribe=n=>({reads:[project.evidence],page:page.replace('装置已通',`装置已通（${n}）`),
    edits:[{action:'compress',location:'§2',reason:'更新结果',infoLoss:'不丢'}]})
  const answer='结论只限单臂样本，不推断跨机效果。'
  const focus=data=>({batch_id:data.batchId,status_sha256:data.status.sha256,reply_sha256:data.reply.sha256,
    decisions:data.messages.map(m=>({kind:'new',item_id:null,message_ids:[m.id],summary:m.text,quotes:[{message_id:m.id,quote:m.text}],page_quote:'分母 10 题，可复算命令',response_quote:answer,missing:''}))})
  const host=await makeHost(project,{parentRoute,config:{agentOptions:{provider:'fixed',model:'stale'}},scripts:[scribe(1),{focus},scribe(2)]})
  const a={provider:'A',model:'a'}, b={provider:'B',model:'b'}
  let config=a
  host.parent.options={provider:'created',model:'initial'}
  host.parent.session.requestHeader=()=>({config})
  const turn=async text=>{
    const events=host.parent.session.events
    const push=(type,data)=>events.push({type,data,time:Date.now(),seq:events.length+1})
    push('user/message',{role:'user',id:randomUUID(),source:{kind:'user'},content:[{type:'text',text}]})
    push('assistant/message',{message:{content:[{type:'text',text:answer}]}})
    for(const stop of host.handlers.get('agent/turn-stopping')) await stop({agent:host.parent,signal:new AbortController().signal})
    push('turn/end',{reason:{kind:'completed'}})
  }
  await host.submit(baseArgs(project)); await turn('请只比较单臂样本的结果')
  assert.deepEqual(host.starts.map(s=>s.route),[a,a]);config=b
  const next={...baseArgs(project),summary:'更新样本说明，仍限单臂'}
  await assert.rejects(host.submit(next),error=>{t.diagnostic('scribe '+error.message);return error.code==='REVIEW_ROUTE_MISMATCH'})
  await turn('请再次核对样本条件')
  const {readFocusState}=await import('./focus.mjs')
  const errors=Object.values((await readFocusState(project.root,project.topic)).hooks).map(x=>x.error).filter(Boolean)
  t.diagnostic('focus '+JSON.stringify(errors));assert.match(errors.join(' '),/模型路由已变化/)
  assert.equal(host.starts.length,2);assert.equal(host.messages.length,0);assert.equal(host.interrupts.length,0)
  config=a;await host.submit(next);assert.equal(host.messages[0].id,host.starts[0].childId)
})
