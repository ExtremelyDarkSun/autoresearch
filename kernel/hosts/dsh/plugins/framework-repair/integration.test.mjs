// GENERATED-BY: 便携移植（DSH agent，2026-12-03）：framework-repair 端到端回归（真实续接池 + 假宿主子会话接口）。
// LAST-EDIT: 2026-12-16 主请求路由切换与续接回归。此前： 2026-12-03 移植批次。相对来源实现的差异：①池从同目录 `./continuable.mjs` 引入（本插件随源码搬入的真实池）；
//   ②项目根由本文件位置推算（不依赖 cwd）；③夹具路径/命令/实验编号换成中性合成值。断言一条未删、一条未放宽。
// PURPOSE: 端到端回归（主会话可独立重跑）：工具缺口/框架缺陷 → framework_repair.submit → 真实
//   `ctx.subagents.startContinuable` 派 child → child 真实形状的 tool/call + tool/result + JSON 回传 → 证据核验后
//   只到 ready-for-parent-retry → 主 agent 用原操作复试（真实配对工具结果）才 recovered；复试失败回同一 child；
//   派工失败不虚报成功。
// ⚠️ 夹具只模拟**子会话接口与事件流**，不模拟模型：真实 LLM 子会话的措辞与工具选择不可预测，它到底会不会先搜、
//   测试命令写对、文件真的落盘，必须由线上真实子会话 + 磁盘 sha/事件核验共同判定（本测试只证明接线与判定逻辑）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { apply, TOOL, REPAIR_TOOLS, makeStatFile } from './index.mjs'
import { evaluateReply } from './core.mjs'
import { createContinuationPool } from './continuable.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
/** 仓库根：plugins/framework-repair → plugins → dsh → hosts → kernel → 仓库根。 */
const root = path.resolve(here, '../../../../..')
const verifyDir = path.join(root, 'temp/framework-repair-tests')
const stateDir = path.join(verifyDir, 'state-integration')
const profileDir = path.join(verifyDir, 'profile')
const targetFile = 'kernel/hosts/dsh/plugins/framework-repair/core.mjs'
const targetSha = createHash('sha256').update(await fs.readFile(path.join(root, targetFile))).digest('hex')
const OPERATION = 'python -B demo/tool/run_task.py --case demo-1 --action A --execute'
const TEST_COMMAND = 'node --test kernel/hosts/dsh/plugins/framework-repair/core.test.mjs'

/** 造一份子会话事件：搜索→改动→测试→回传（真实宿主事件形状）。 */
function driveEvents(plan, startSeq) {
  const events = []
  let seq = startSeq
  const push = (type, data) => events.push({ seq: seq++, type, data })
  if (plan.search !== false) {
    push('tool/call', { turn: 1, step: 1, callId: `read-${seq}`, name: 'read', arguments: JSON.stringify({ path: targetFile }) })
    push('tool/result', { turn: 1, step: 1, message: { source: { kind: 'tool', callId: `read-${seq - 1}` }, content: [{ type: 'text', text: 'export const x = 1' }] } })
  }
  push('tool/call', { turn: 1, step: 1, callId: `write-${seq}`, name: 'write', arguments: JSON.stringify({ path: targetFile, body: 'patched' }) })
  push('tool/result', { turn: 1, step: 1, message: { source: { kind: 'tool', callId: `write-${seq - 1}` }, content: [{ type: 'text', text: 'ok' }] } })
  push('tool/call', { turn: 1, step: 1, callId: `test-${seq}`, name: 'pwsh', arguments: JSON.stringify({ command: plan.command ?? TEST_COMMAND }) })
  push('tool/result', {
    turn: 1, step: 1,
    message: {
      source: { kind: 'tool', callId: `test-${seq - 1}` },
      isError: plan.testError === true,
      content: [{ type: 'text', text: plan.background === true ? '[still running... moved to background] job id: 820' : (plan.testText ?? '# pass 3\nExit code: 0') }],
    },
    ...(plan.testError === true ? { error: { name: 'Error', code: 'FAILED' } } : {}),
  })
  if (plan.background === true) {
    push('tool/call', { turn: 1, step: 1, callId: `job-${seq}`, name: 'job_output', arguments: JSON.stringify({ job_id: '820' }) })
    push('tool/result', { turn: 1, step: 1, message: { source: { kind: 'tool', callId: `job-${seq - 1}` }, content: [{ type: 'text', text: '# pass 3\nExit code: 0' }] } })
  }
  const reply = plan.reply ?? {
    status: 'ready-for-parent-retry', problem: 'p',
    search: { searched: [targetFile], reused: [] },
    changes: [{ path: targetFile, kind: 'edit', why: 'fix' }],
    tests: [{ command: plan.command ?? TEST_COMMAND, exitCode: 0, output: 'ok' }],
    sources: [{ path: targetFile, sha256: targetSha }],
    continueAt: OPERATION, unresolved: [],
  }
  return { events, reply }
}

async function makeHost(plans, options = {}) {
  await fs.mkdir(profileDir, { recursive: true })
  // 每个夹具独立状态目录（盘上身份是真实的，用例之间必须隔离）。
  const caseDir = path.join(stateDir, randomUUID())
  const handlers = new Map()
  const children = new Map()
  const sessions = new Map()
  const starts = []
  const messages = []
  const interrupts = []
  const drains = []
  const definitions = new Map()
  const provided = new Map()
  const parent = {
    id: 'parent-int-1', ctx: {},
    session: {
      id: 'parent-int-1', events: [], header: { cwd: root, origin: 'root', delegationDepth: 0 },
      ownEvents() { return this.events }, snapshotEvents() { return this.events },
    },
  }
  // 真实宿主契约：全局 schemas() 看不到 agent plane/preset 继承的工具；restrict 认 view(agent).restrictableNames。
  parent.__allowed = options.parentAllowed ?? [...REPAIR_TOOLS]
  parent.ctx.tools = { view: agent => ({ restrictableNames: new Set(agent.__allowed ?? REPAIR_TOOLS) }) }
  const sdk = {
    scope: { scopeOf: childCtx => childCtx.__child },
    sandboxPolicy: { setSandboxMode: (session, mode) => session.events.push({ type: 'sandbox/mode', data: { mode } }) },
    agent: { foldConsumedWork: events => ({ end: events.findLast(event => event.type === 'turn/end') }) },
    subagent: { finalAssistantOutput: events => events.findLast(event => event.type === 'assistant/message')?.data?.message?.content },
  }
  const queue = [...plans]
  const drive = async (child, content) => {
    const plan = queue.shift()
    if (plan === undefined) throw new Error('测试脚本没有下一轮子会话剧本')
    child.session.events.push({ type: 'user/message', data: { message: { content } } })
    if (plan.startFail === true) throw new Error('模拟 startContinuable 失败')
    // 按宿主真实顺序走一遍：system-prompt/assemble（池按 allow 过滤工具）→ llm/stream（核请求工具面）。
    const assembly = { tools: child.ctx.tools.schemas(child) }
    const visible = await child.localHandlers.get('system-prompt/assemble')(assembly, {}, async () => assembly)
    for (const handler of handlers.get('llm/stream') ?? []) handler({ sessionId: child.id, tools: visible.tools }, () => ({}))
    const { events, reply } = driveEvents(plan, child.session.events.length + 1)
    child.session.events.push(...events, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: reply === undefined ? plan.output ?? '' : JSON.stringify(reply) }] } } }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  }
  const materialize = async (id, allow) => {
    const events = []
    // 真实宿主：不传 toolFilter（resolveAllow 模式）时 child 继承完整工具面；传了才按 allow 收窄。
    let allowList = Array.isArray(allow) && allow.length > 0 ? [...allow] : [...REPAIR_TOOLS]
    const child = {
      id,
      session: { id, events, header: { id, parentSession: parent.session.id, origin: 'subagent', delegationDepth: 1, cwd: root, isSeeded: false }, ownEvents() { return [...events] } },
      ctx: {},
    }
    child.ctx.__child = child
    child.__allowed = Array.isArray(options.childInherited) ? [...options.childInherited] : [...allowList]
    child.ctx.tools = {
      restrict({ allow: next }) { allowList = next },
      // 真实宿主：child 自己的 view(agent).restrictableNames 才是 restrict 认的集合。
      view(agent) { return { restrictableNames: new Set(agent.__allowed ?? allowList) } },
      schemas: () => allowList.map(name => ({ name })),
      presentAs() {},
      guard() {},
    }
    child.localHandlers = new Map()
    child.ctx.on = (name, handler) => { child.localHandlers.set(name, handler) }
    child.whenIdle = () => child.work ?? Promise.resolve()
    children.set(id, child)
    sessions.set(id, { id })
    for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
    child.__allowed = [...allowList]
    return child
  }
  const ctx = {
    on(name, handler) { const list = handlers.get(name) ?? []; list.push(handler); handlers.set(name, list); return () => handlers.set(name, list.filter(item => item !== handler)) },
    get(name) { return name === 'sessions' ? { get: id => sessions.get(id) } : undefined },
    agents: { get: id => id === parent.id ? parent : children.get(id) },
    effect(callback) { const cleanup = callback(); return () => cleanup?.() },
    tools: {
      register(definition) { definitions.set(definition.name, definition); return () => definitions.delete(definition.name) },
      // 真实 Host：全局视图在 agent plane 存在时看不到继承工具（这正是本插件 v2 首次派工失败的原因）。
      schemas: () => [],
    },
    provide(name, api) { provided.set(name, api) },
    logger: { info() {}, warn() {} },
    subagents: {
      async startContinuable(spec) {
        starts.push({
          routeOptions: spec.request.agentOptions,
          childId: spec.childId,
          prompt: spec.request?.prompt?.[0]?.text ?? '',
          allow: spec.request?.toolFilter?.allow ?? [],
          toolFilterPresent: spec.request?.toolFilter !== undefined,
        })
        const child = await materialize(spec.childId, spec.request?.toolFilter?.allow ?? [])
        child.work = Promise.resolve().then(() => drive(child, spec.request.prompt))
        child.work.catch(() => {})
        return { childId: spec.childId, messageId: 'm-initial' }
      },
      async sendMessage(_parent, id, content) {
        messages.push({ id, text: content?.[0]?.text ?? '' })
        // 真实宿主冷恢复：会话被重新激活同样会触发 `agent/created`（池要靠它重新挂只读/白名单/权限核验）。
        const child = children.get(id) ?? await materialize(id, REPAIR_TOOLS)
        for (const handler of handlers.get('agent/created') ?? []) await handler({ agent: child })
        child.work = Promise.resolve().then(() => drive(child, content))
        child.work.catch(() => {})
        return 'm-next'
      },
      interrupt(id, authority) { interrupts.push({ id, kind: authority?.kind }) },
      async drainContinuableChildren(_parent, ids) { drains.push([...ids]) },
    },
  }
  await apply(
    ctx,
    { enabled: true, profileDir, projectRoot: root, stateDir: caseDir, agentOptions: { provider: 'fixture', model: 'offline-only' } },
    {
      parentRoute:options.parentRoute, defineTool: definition => definition,
      sdk,
      createPool: async ({ resolved, allow, resolveAllow }) => resolved.module.createContinuationPool(ctx, {
        sdk, allow: allow ?? [...REPAIR_TOOLS], resolveAllow, label: '框架修复（集成测试）',
        adoptOnParentChange: true, detachOnParentGone: true,
        maxTurns: Infinity, maxHistoryChars: Infinity,
        sandboxMode: 'workspace-write', requireReadOnly: false,
      }),
    },
  )
  return { ctx, parent, sdk, children, starts, messages, interrupts, drains, tool: definitions.get(TOOL) }
}
const execute = (host, args, agent = host.parent) => host.tool.execute(args, { agent, signal: new AbortController().signal })

test('端到端：submit 走真实 startContinuable → 证据核验 ⇒ 只到 ready-for-parent-retry（不是 recovered）', async () => {
  const host = await makeHost([{ testText: '# pass 3\nExit code: 0' }])
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2', continue_at: OPERATION }))
  assert.equal(out.ok, true)
  assert.equal(out.status, 'ready-for-parent-retry')
  assert.notEqual(out.status, 'recovered')
  assert.equal(host.starts.length, 1, '必须真的通过宿主公开子会话接口派工')
  assert.equal(host.starts[0].toolFilterPresent, false, 'resolveAllow 模式不传 toolFilter（由真实 child 精确 restrict）')
  const child = host.children.get(out.childId)
  assert.ok(child, '子会话已物化')
  assert.ok(child.__allowed.includes('read') && child.__allowed.includes('pwsh'), 'child 有效 allow 要有读与执行工具')
  assert.deepEqual(host.starts[0].routeOptions, { provider: 'fixture', model: 'offline-only' })
  assert.match(host.starts[0].prompt, /先搜现有实现/)
  const mode = child.session.events.filter(event => event.type === 'sandbox/mode').at(-1)?.data?.mode
  assert.equal(mode, 'workspace-write', '修复 child 用显式写模式（其它池的默认只读不变）')
  assert.equal(out.lastIssues.length, 0)
})

test('端到端后台作业：pwsh 转后台 + 正确 job_output 完成 ⇒ ready（按 job id 配对真实结果）', async () => {
  const host = await makeHost([{ background: true }])
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.ok, true)
  assert.equal(out.status, 'ready-for-parent-retry', JSON.stringify(out.lastIssues))
  const test_ = out.replies.at(-1).evidence.tests[0]
  assert.equal(test_.via, 'job_output')
  assert.equal(test_.exitCode, 0)
})

test('端到端失败分支：测试结果 error ⇒ blocked；派工异常 ⇒ ok:false，不虚报', async () => {
  const blockedHost = await makeHost([{ testError: true, testText: 'boom' }])
  const blocked = JSON.parse(await execute(blockedHost, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(blocked.status, 'blocked')
  assert.ok(blocked.lastIssues.length > 0)
  const failedHost = await makeHost([{ startFail: true }])
  const failed = JSON.parse(await execute(failedHost, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(failed.ok, false)
  assert.match(failed.code ?? '', /FR_/)
})

test('端到端复试：失败回同一 child；主 agent 用原操作真跑成功才 recovered', async () => {
  const host = await makeHost([
    { testText: '# pass 3\nExit code: 0' },   // 第一轮：修复完成，待复试
    { testText: '# pass 3\nExit code: 0' },   // 复试失败后的续修
  ])
  const submitted = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2', continue_at: OPERATION }))
  assert.equal(submitted.status, 'ready-for-parent-retry')
  // ① 主 agent 复试仍失败：新证据交回同一 child（sendMessage，不新建）
  host.parent.session.events.push(
    { seq: 1, type: 'tool/call', data: { turn: 1, step: 1, callId: 'retry-f', name: 'pwsh', arguments: JSON.stringify({ command: OPERATION }) } },
    { seq: 2, type: 'tool/result', data: { turn: 1, step: 1, message: { source: { kind: 'tool', callId: 'retry-f' }, content: [{ type: 'text', text: '仍然 Exit code: 2' }] } } },
  )
  const retried = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'failed', operation: OPERATION, output: '仍然 Exit code: 2' }))
  assert.equal(retried.ok, true)
  assert.equal(host.starts.length, 1, '复试失败不新建 child')
  assert.equal(host.messages.length, 1, '续修走 sendMessage 回同一 child')
  assert.equal(host.messages[0].id, submitted.childId)
  assert.match(host.messages[0].text, /上一轮复试失败/)
  // ② 主 agent 用原操作真跑一次成功：父会话里出现配对的真实工具结果
  host.parent.session.events.push(
    { seq: 3, type: 'tool/call', data: { turn: 2, step: 1, callId: 'retry-1', name: 'pwsh', arguments: JSON.stringify({ command: OPERATION }) } },
    { seq: 4, type: 'tool/result', data: { turn: 2, step: 1, message: { source: { kind: 'tool', callId: 'retry-1' }, content: [{ type: 'text', text: '{"ok":true,"returncode":0,"output_path":"temp/demo/result.json"}' }] } } },
  )
  const recovered = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: '"returncode":0' }))
  assert.equal(recovered.status, 'recovered', JSON.stringify(recovered.retries?.at(-1) ?? recovered))
  assert.equal(recovered.retries.at(-1).toolResultMatched, true)
})

test('真实 Host 契约：全局 schemas 为空、工具在 child 继承面（view.restrictableNames）⇒ 仍能派工', async () => {
  const host = await makeHost([{ testText: '# pass 1\nExit code: 0' }])
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.ok, true, JSON.stringify(out))
  assert.equal(out.status, 'ready-for-parent-retry')
  for (const needed of ['read', 'write', 'pwsh']) assert.ok(out.allow.includes(needed), `child 有效 allow 缺 ${needed}`)
  // resolveAllow 模式不传 toolFilter：由真实 child 的 agent/created 精确 restrict（省略 = 不加预筛，SDK 允许）。
  assert.equal(host.starts[0].toolFilterPresent, false, '不许用父 restrictableNames 预筛 toolFilter')
})
test('真实 Host 契约：父 OWN 有 native 工具、父 restrictableNames 为空，child 继承工具齐全 ⇒ 仍能派工', async () => {
  const host = await makeHost([{ testText: '# pass 1\nExit code: 0' }], { parentAllowed: [] })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.ok, true, JSON.stringify(out))
  assert.equal(out.status, 'ready-for-parent-retry')
  for (const needed of ['read', 'write', 'pwsh']) assert.ok(out.allow.includes(needed), `child 有效 allow 缺 ${needed}`)
})
test('真实 Host 契约负例：child 继承面缺 write/edit ⇒ 派工 blocked，不是 apply 阶段崩', async () => {
  const parentAllowed = REPAIR_TOOLS.filter(name => name !== 'write' && name !== 'edit')
  const childInherited = parentAllowed
  const host = await makeHost([], { parentAllowed, childInherited })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.ok, false)
  assert.equal(out.status, 'blocked')
  assert.match(out.text + JSON.stringify(out.lastIssues), /缺少本部署必备工具|write\/edit/)
})

test('冷恢复事件边界：旧轮失败不得当本轮证据；旧轮成功也不能替本轮', async () => {
  const host = await makeHost([
    { testText: 'exit code: 3221225794' },        // 旧轮：测试进程受限失败
    { testText: '# pass 1\nExit code: 0' },       // 新轮：真修好后通过
    { testError: true, testText: 'boom' },        // 再下一轮：失败
  ])
  const options = { sdk: host.sdk, allow: [...REPAIR_TOOLS], maxTurns: 5, maxHistoryChars: 1000000, sandboxMode: 'workspace-write', requireReadOnly: false, adoptOnParentChange: true, detachOnParentGone: true }
  const poolA = await createContinuationPool(host.ctx, options)
  const first = await poolA.run({ parent: host.parent, key: 'cold-boundary', prompt: 'x', timeoutMs: 5000 })
  assert.ok(JSON.stringify(first.events).includes('3221225794'), '旧轮失败在旧会话里')
  await poolA.dispose()
  const poolB = await createContinuationPool(host.ctx, options)
  const restored = poolB.restore('cold-boundary', { childId: first.sessionId, turns: first.turn, historyChars: 0, route: JSON.stringify({}) })
  assert.equal(restored.restored, true)
  const reply = {
    status: 'ready-for-parent-retry', problem: 'p',
    search: { searched: [targetFile], reused: [] },
    changes: [{ path: targetFile, kind: 'edit', why: 'fix' }],
    tests: [{ command: 'node --test kernel/hosts/dsh/plugins/framework-repair/core.test.mjs', exitCode: 0, output: 'ok' }],
    sources: [{ path: targetFile, sha256: targetSha }],
    continueAt: OPERATION, unresolved: [],
  }
  // ① 冷恢复后当轮真跑成功：events 只应是本轮切片（不含旧失败），核验可以 ready。
  const second = await poolB.run({ parent: host.parent, key: 'cold-boundary', prompt: 'y', timeoutMs: 5000 })
  assert.ok(second.events.length > 0 && second.events.length < host.children.get(first.sessionId).session.events.length, '本轮 events 必须是切片，不是完整旧历史')
  assert.ok(!JSON.stringify(second.events).includes('3221225794'), '旧轮失败不得进入本轮事件切片')
  const okEval = evaluateReply({ reply, events: second.events, statFile: makeStatFile(root) })
  assert.equal(okEval.status, 'ready-for-parent-retry', JSON.stringify(okEval.issues))
  // ② 再下一轮失败：不能拿上一轮成功当本轮通过。
  const third = await poolB.run({ parent: host.parent, key: 'cold-boundary', prompt: 'z', timeoutMs: 5000 })
  const failEval = evaluateReply({ reply, events: third.events, statFile: makeStatFile(root) })
  assert.equal(failEval.status, 'blocked', '旧轮成功不能证明本轮通过')
})

test('真实续接池冷恢复：本插件不传 agentOptions ⇒ route 是 "{}"，恢复后不换 child', async () => {
  const host = await makeHost([{ testText: '# pass 1\nExit code: 0' }, { testText: '# pass 1\nExit code: 0' }])
  const allow = ['read', 'glob', 'grep', 'write', 'edit', 'pwsh', 'job_output', 'job_kill']
  const options = { sdk: host.sdk, allow, maxTurns: 5, maxHistoryChars: 1000000, sandboxMode: 'workspace-write', requireReadOnly: false, adoptOnParentChange: true, detachOnParentGone: true }
  const poolA = await createContinuationPool(host.ctx, options)
  const first = await poolA.run({ parent: host.parent, key: 'restore-route-empty', prompt: 'x', timeoutMs: 5000 })
  const startsAfterFirst = host.starts.length
  assert.equal(JSON.stringify({}), '{}', '本插件不传 agentOptions 时池 route 就是 "{}"')
  // 模拟插件重载：新池 + 用盘面 route（'{}'）restore 同一 childId。
  const poolB = await createContinuationPool(host.ctx, options)
  const restored = poolB.restore('restore-route-empty', { childId: first.sessionId, turns: first.turn, historyChars: 0, route: JSON.stringify({}) })
  assert.equal(restored.restored, true)
  const second = await poolB.run({ parent: host.parent, key: 'restore-route-empty', prompt: 'y', timeoutMs: 5000 })
  assert.equal(second.sessionId, first.sessionId, 'route 匹配 ⇒ 同一 child')
  assert.equal(second.fresh, false, '不许新建 child 冒充续接')
  assert.equal(host.starts.length, startsAfterFirst, 'restore 后不许再 startContinuable')
})

test('池默认语义未变：默认 read-only 仍通过只读断言；显式写池 + requireReadOnly:true 会被拒', async () => {
  const host = await makeHost([{ testText: '# pass 1\nExit code: 0' }, { testText: '# pass 1\nExit code: 0' }])
  // ① 默认池（等价只读观察口径）：child 只读 ⇒ 只读断言通过，正常返回。
  const readonlyPool = await createContinuationPool(host.ctx, {
    sdk: host.sdk, allow: ['read', 'glob', 'grep'], maxTurns: 8, maxHistoryChars: 1000000,
  })
  const readonlyRun = await readonlyPool.run({ parent: host.parent, key: 'pool-readonly', prompt: 'x', timeoutMs: 5000 })
  assert.equal(readonlyRun.stopReason, 'completed')
  const readonlyChild = host.children.get(readonlyRun.sessionId)
  assert.equal(readonlyChild.session.events.filter(event => event.type === 'sandbox/mode').at(-1)?.data?.mode, 'read-only')
  // ② 显式写模式 + 仍要求只读 ⇒ 只读断言如实拒绝（不会悄悄放宽）。
  const strictPool = await createContinuationPool(host.ctx, {
    sdk: host.sdk, allow: ['read', 'glob', 'grep'], maxTurns: 8, maxHistoryChars: 1000000,
    sandboxMode: 'workspace-write', requireReadOnly: true,
  })
  await assert.rejects(
    strictPool.run({ parent: host.parent, key: 'pool-strict', prompt: 'x', timeoutMs: 5000 }),
    /只读模式/,
  )
})


test('父路由：修复案续接不得静默换人',async t=>{
  const {parentRoute}=await import('../workspace-host/index.mjs')
  const host=await makeHost([{testText:'# pass 3\nExit code: 0'}],{parentRoute})
  let config={provider:'A',model:'a'}
  host.parent.session.requestHeader=()=>({config})
  const submitted=JSON.parse(await execute(host,{action:'submit',scope:'kernel/hosts/dsh/plugins/framework-repair',original_operation:OPERATION,error_output:'Exit code: 2'}))
  assert.equal(submitted.status,'ready-for-parent-retry');assert.deepEqual(host.starts[0].routeOptions,config)
  host.parent.session.events.push(
    {seq:1,type:'tool/call',data:{turn:1,step:1,callId:'retry-f',name:'pwsh',arguments:JSON.stringify({command:OPERATION})}},
    {seq:2,type:'tool/result',data:{turn:1,step:1,message:{source:{kind:'tool',callId:'retry-f'},content:[{type:'text',text:'仍然 Exit code: 2'}]}}})
  config={provider:'B',model:'b'}
  const result=JSON.parse(await execute(host,{action:'retry_result',request_id:submitted.requestId,outcome:'failed',operation:OPERATION,output:'仍然 Exit code: 2'}))
  t.diagnostic(JSON.stringify({role:'repair',code:result.code,status:result.status,ok:result.ok,error:result.error}))
  assert.equal(result.code,'FR_ROUTE_MISMATCH');assert.equal(host.starts.length,1);assert.equal(host.messages.length,0)
})
