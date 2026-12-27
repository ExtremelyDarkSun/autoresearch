// GENERATED-BY: 便携移植（DSH agent，2026-12-03）：framework-repair 插件接线回归，夹具改为合成中性身份。
// LAST-EDIT: 2026-12-26 核验最小排查和可核查的新线索。此前：2026-12-25 续接夹具显式提供新线索。
// CUMULATIVE-DELTA: 2026-12-26 核验最小排查和可核查的新线索。此前：增加续办前提，保留原身份和路由断言。
// ORIGIN: 本插件既有派工与复试夹具。
// PREVIOUS-LAST-EDIT: 2026-12-03 移植批次。相对来源实现的差异：①项目根由本文件位置推算（不依赖 cwd）；
//   ②夹具路径/命令/实验编号换成中性合成值；③`apply` 现在必须显式 `enabled: true`，夹具已同步；
//   ④新增两条断言：默认关闭不注册任何东西、缺 self_repair 等可选能力不阻断派工。
//   原有接线/去重/复试/作用域断言一条未删、一条未放宽。
// PURPOSE: framework-repair 插件接线回归（不联网、不调真实模型）：服务 frameworkRepair + 工具 framework_repair 的
//          submit/status/retry_result、同问题去重、同 key 不同原操作拒绝合并、blocked 不虚报、复试证据与 ready 游标、
//          复试失败回同一 child、子会话/越界目录拒绝。池用注入的假池（真池在 integration.test.mjs 里跑）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { apply, TOOL, REQUIRED_CAPABILITIES, OPTIONAL_CAPABILITIES } from './index.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
/** 仓库根：plugins/framework-repair → plugins → dsh → hosts → kernel → 仓库根。 */
const root = path.resolve(here, '../../../../..')
const verifyDir = path.join(root, 'temp/framework-repair-tests')
const stateDir = path.join(verifyDir, 'state-plugin')
const profileDir = path.join(verifyDir, 'profile')
const targetFile = 'kernel/hosts/dsh/plugins/framework-repair/core.mjs'
const sha = createHash('sha256').update(await fs.readFile(path.join(root, targetFile))).digest('hex')
const OPERATION = 'python -B demo/tool/run_task.py --case demo-1 --action A --execute'
const COMMAND = 'node --test kernel/hosts/dsh/plugins/framework-repair/core.test.mjs'

const call = (seq, callId, name, args) => ({ seq, type: 'tool/call', data: { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) } })
const result = (seq, callId, text, { isError = false } = {}) => ({
  seq, type: 'tool/result',
  data: { turn: 1, step: 1, message: { source: { kind: 'tool', callId }, isError, content: [{ type: 'text', text }] } },
})
const goodEvents = () => [
  call(1, 'c-read', 'read', { path: targetFile }), result(2, 'c-read', 'code'),
  call(3, 'c-write', 'write', { path: targetFile, body: 'patched' }), result(4, 'c-write', 'ok'),
  call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '# pass 3\nExit code: 0'),
]
const readyReply = (over = {}) => ({
  status: 'ready-for-parent-retry', problem: 'p',
  search: { searched: [targetFile], reused: [] },
  changes: [{ path: targetFile, kind: 'edit', why: 'fix' }],
  tests: [{ command: COMMAND, exitCode: 0, output: 'ok' }],
  sources: [{ path: targetFile, sha256: sha }],
  continueAt: OPERATION, unresolved: [], ...over,
})

async function makeHost(options = {}) {
  await fs.mkdir(profileDir, { recursive: true })
  // 每个夹具独立状态目录；需要跨实例（热重载）时由调用方显式复用同一个 caseDir。
  const caseDir = options.stateDir ?? path.join(stateDir, randomUUID())
  const definitions = new Map()
  const provided = new Map()
  const effects = []
  const runs = []
  const restores = []
  const poolArgs = []
  const script = []
  const parent = {
    id: 'parent-fr-1',
    ctx: {},
    session: {
      id: 'parent-fr-1', events: options.events ?? [], header: { cwd: root, origin: 'root', delegationDepth: 0 },
      ownEvents() { return this.events },
      snapshotEvents() { return this.events },
    },
  }
  // 真实宿主：restrict 认 `agent.ctx.tools.view(agent).restrictableNames`（global + agent plane/preset 继承），
  // 全局 schemas() 在 agent plane 存在时看不到这批工具。测试按需给父/子 agent 挂 view。
  if (Array.isArray(options.childTools)) {
    parent.ctx.tools = { view: () => ({ restrictableNames: new Set(options.childTools) }) }
  }
  const ctx = {
    on() { return () => {} },
    get() { return undefined },
    agents: { get: id => id === parent.id ? parent : undefined },
    tools: {
      register(definition) { definitions.set(definition.name, definition); return () => definitions.delete(definition.name) },
      // 真实宿主：ctx.tools.schemas() 不带 scope = 全局可见工具；未给则模拟「读不到」。
      ...(Array.isArray(options.globalTools) ? { schemas: () => options.globalTools.map(name => ({ name })) } : {}),
    },
    provide(name, api) { provided.set(name, api) },
    effect(callback) { const cleanup = callback(); effects.push(cleanup); return () => {} },
    logger: { info() {}, warn() {} },
  }
  const entries = options.entries ?? new Map()
  const route = options.route ?? '{}'
  const pool = {
    // 真实池的同 key 身份表：续修/复试失败必须复用同一 child。
    entries,
    probe(key) {
      const entry = entries.get(key)
      return { key, childId: entry?.id ?? '', entry: entry === undefined ? null : { id: entry.id, route: entry.route, turns: entry.turns } }
    },
    restore(key, snapshot) {
      restores.push({ key, ...snapshot })
      entries.set(key, { id: snapshot.childId, route: snapshot.route, turns: snapshot.turns ?? 0, historyChars: snapshot.historyChars ?? 0 })
      return { restored: true }
    },
    async run(args) {
      runs.push({ key: args.key, parent: args.parent?.id, prompt: typeof args.beforeTurn === 'function' ? await args.beforeTurn({ fresh: !entries.has(args.key), sessionId: args.sessionId }) : args.prompt })
      const step = script.shift()
      if (step === undefined) throw new Error('测试脚本没有下一轮回复')
      if (step.throw !== undefined) {
        entries.delete(args.key)
        throw step.throw
      }
      const existing = entries.get(args.key)
      const id = existing?.id ?? 'child-fixed'
      entries.set(args.key, { id, route, turns: (existing?.turns ?? 0) + 1, historyChars: 0 })
      return { sessionId: id, output: step.output ?? JSON.stringify(step.reply), events: step.events ?? [], fresh: existing === undefined }
    },
  }
  const dependencies = { defineTool: definition => definition, sdk: {}, createPool: async (args) => { poolArgs.push(args); return pool } }
  if (options.availableTools !== undefined) dependencies.availableTools = options.availableTools
  if (options.notifyHost !== undefined) dependencies.notifyHost = options.notifyHost
  await apply(ctx, { enabled: true, profileDir, projectRoot: root, stateDir: caseDir, ...(options.config ?? {}) }, dependencies)
  const tool = definitions.get(TOOL)
  const api = provided.get('frameworkRepair')
  return { ctx, parent, tool, api, runs, script, effects, definitions, provided, restores, entries, stateDir: caseDir, route, poolArgs }
}
const execute = (host, args, agent = host.parent) => host.tool.execute(args, { agent, signal: new AbortController().signal })

test('默认关闭：不传 enabled / enabled:false / enabled:"true" 都不注册服务与工具', async () => {
  for (const config of [{}, { enabled: false }, { enabled: 'true' }]) {
    const definitions = new Map()
    const provided = new Map()
    const ctx = {
      on() { return () => {} }, get() { return undefined },
      agents: { get: () => undefined },
      tools: { register(definition) { definitions.set(definition.name, definition); return () => {} } },
      provide(name, api) { provided.set(name, api) },
      effect() { return () => {} },
      logger: { info() {}, warn() {} },
    }
    await apply(ctx, { ...config, profileDir, projectRoot: root, stateDir: path.join(stateDir, randomUUID()) }, { defineTool: definition => definition, sdk: {}, createPool: async () => ({ run: async () => ({}) }) })
    assert.equal(definitions.size, 0, `config=${JSON.stringify(config)} 不该注册工具`)
    assert.equal(provided.size, 0, `config=${JSON.stringify(config)} 不该提供服务`)
  }
})

test('内嵌框架直接派维护子会话：诊断取自身身份，部署阻断不要求用户切目录、不重派', async () => {
  const host = await makeHost({config:{frameworkRoot:path.join(root,'framework')}})
  host.script.push({reply:{...readyReply(), status:'blocked', changes:[],unresolved:['controlled-entry: 运行时变更不可用']}})
  const out = JSON.parse(await execute(host,{action:'submit',scope:'workspace-host',original_operation:OPERATION,error_output:'controlled-entry'}))
  assert.equal(out.status,'blocked')
  assert.equal(out.maintenance.nextAction,'requires-controlled-deployment')
  assert.equal(out.maintenance.childId,out.childId)
  assert.match(host.runs[0].prompt,/framework\/research.py maintain --workspace/)
  assert.doesNotMatch(out.maintenance.message,/请在框架源码根目录新开/)
  const pending = await host.api.maintenance(host.parent)
  assert.equal(pending[0].requestId,out.requestId)
  assert.equal(host.runs.length,1)
})

test('接线：注册 framework_repair 工具 + 提供 frameworkRepair 服务', async () => {
  const host = await makeHost()
  assert.equal(host.tool.name, TOOL)
  assert.equal(typeof host.api.submit, 'function')
  assert.equal(typeof host.api.retryResult, 'function')
  assert.deepEqual(host.tool.parameters.action.enum, ['submit', 'status', 'retry_result', 'inspect'])
})

test('submit 成功：真实池派工 + 证据核验 ⇒ ready-for-parent-retry，且返回继续位置', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2', continue_at: OPERATION }))
  assert.equal(out.ok, true)
  assert.equal(out.status, 'ready-for-parent-retry')
  assert.equal(out.childId, 'child-fixed')
  assert.equal(out.original.continueAt, OPERATION)
  assert.match(out.text, /等待主 agent 复试/)
  assert.equal(host.runs.length, 1)
  assert.match(host.runs[0].key, /^repair:fr-/)
  // 提示词要求先搜再改、真跑测试、给 continueAt
  assert.match(host.runs[0].prompt, /先搜现有实现/)
  assert.match(host.runs[0].prompt, /status=blocked/)
})

test('extraEvidenceRoots 允许核验项目外修复，restartRequired 通知 notifyHost', async () => {
  const outsideRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'fr-extra-root-'))
  const outsideFile = path.join(outsideRoot, 'outside.mjs')
  await fs.writeFile(outsideFile, 'export const fixed = true\n')
  const outsideSha = createHash('sha256').update(await fs.readFile(outsideFile)).digest('hex')
  const events = [
    call(1, 'c-read', 'read', { path: targetFile }), result(2, 'c-read', 'code'),
    call(3, 'c-write', 'write', { path: outsideFile, body: 'export const fixed = true\n' }), result(4, 'c-write', 'ok'),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '# pass 3\nExit code: 0'),
  ]
  const notices = []
  const host = await makeHost({
    config: { extraEvidenceRoots: [outsideRoot] },
    notifyHost: async (agent, text) => { notices.push({ agent, text }); return { ok: true, messageId: 'om_test' } },
  })
  host.script.push({ reply: readyReply({
    changes: [{ path: outsideFile, kind: 'edit', why: 'fix outside project root' }],
    sources: [{ path: outsideFile, sha256: outsideSha }],
    restartRequired: true,
  }), events })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2', continue_at: OPERATION }))
  assert.equal(out.status, 'ready-for-parent-retry')
  assert.equal(out.restartRequired, true)
  assert.equal(out.restartNotice?.ok, true)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].agent, host.parent)
  assert.match(notices[0].text, /需要重启 DSH 宿主/)
  assert.match(out.text, /已通知观察者发飞书/)
  assert.match(host.runs[0].prompt, /restartRequired/)
})

test('去重：同问题再提交不重派（awaiting-retry）；不同原操作是新案件', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const first = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  const second = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(second.requestId, first.requestId)
  assert.equal(second.dedupe, 'awaiting-retry')
  assert.equal(host.runs.length, 1, '待复试状态不重派第二个修复子会话')
  host.script.push({ reply: readyReply({ continueAt: 'run B' }), events: goodEvents() })
  const third = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: `${OPERATION} --extra`, error_output: 'Exit code: 2' }))
  assert.notEqual(third.requestId, first.requestId, '不同原操作必须是不同案件')
  assert.equal(host.runs.length, 2)
})

test('同显式 problem_key 但原操作不同 ⇒ 拒绝合并（FR_PROBLEM_KEY_CONFLICT）', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  await execute(host, { action: 'submit', problem_key: 'shared-key', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' })
  await assert.rejects(
    execute(host, { action: 'submit', problem_key: 'shared-key', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: `${OPERATION} --other`, error_output: 'Exit code: 2' }),
    error => error.code === 'FR_PROBLEM_KEY_CONFLICT',
  )
  assert.equal(host.runs.length, 1)
})

test('失败不虚报：测试结果 error ⇒ blocked，状态文案说未通过', async () => {
  const host = await makeHost()
  const bad = goodEvents()
  bad[bad.length - 1] = result(4, 'c-test', 'boom', { isError: true })
  host.script.push({ reply: readyReply(), events: bad })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.status, 'blocked')
  assert.ok(out.lastIssues.length > 0)
  assert.match(out.text, /未通过|blocked/)
})

test('复试：只有 ready 之后的真实工具结果 + 原操作逐字匹配才 recovered', async () => {
  const host = await makeHost()
  // ready 之前就有一条成功历史（同一条命令）—— 不许用它证明恢复。
  host.parent.session.events.push(
    call(5, 'c-old', 'pwsh', { command: OPERATION }), result(6, 'c-old', '{"ok":true}'),
  )
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2', continue_at: OPERATION }))
  // ① 只用历史证据 ⇒ insufficient
  const history = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: '{"ok":true}' }))
  assert.equal(history.status, 'ready-for-parent-retry')
  assert.equal(history.verdict, 'insufficient-evidence')
  // ② 复试操作写短了 ⇒ 不算匹配
  const shortened = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: 'python -B demo/tool/run_task.py', output: '{"ok":true,"returncode":0}' }))
  assert.equal(shortened.verdict, 'insufficient-evidence')
  // ③ ready 之后真跑一次原操作（带实际输出）⇒ recovered
  host.parent.session.events.push(
    call(10, 'c-retry', 'pwsh', { command: OPERATION }),
    result(11, 'c-retry', '{"ok":true,"returncode":0}'),
  )
  const recovered = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: '{"ok":true,"returncode":0}' }))
  assert.equal(recovered.status, 'recovered')
  assert.equal(recovered.verdict, 'recovered')
  assert.equal(recovered.retries.at(-1).toolResultMatched, true)
  assert.equal(recovered.retries.at(-1).operationMatched, true)
})

test('复试失败：把新证据交回同一 child（同一 key），不换人', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  const missing = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'failed', operation: OPERATION, output: '仍然 Exit code: 2' }))
  assert.equal(missing.verdict, 'insufficient-evidence')
  assert.equal(host.runs.length, 1)
  host.parent.session.events.push(call(10, 'retry-f', 'pwsh', { command: OPERATION }), result(11, 'retry-f', '仍然 Exit code: 2'))
  host.script.push({ reply: readyReply({ problem: '复试仍失败后的第二次修复' }), events: goodEvents() })
  const out = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'failed', operation: OPERATION, output: '仍然 Exit code: 2' }))
  assert.equal(out.ok, true)
  assert.equal(host.runs.length, 2, '复试失败必须回同一修复子会话继续修')
  assert.equal(host.runs[1].key, host.runs[0].key, '同一 problemKey/同一 child')
  assert.equal(out.childId, 'child-fixed')
})

test('作用域：子会话不许调、目录越界不许调、释放后不许调', async () => {
  const host = await makeHost()
  const subagent = { ...host.parent, id: 'sub-1', session: { ...host.parent.session, id: 'sub-1', header: { cwd: root, origin: 'subagent', delegationDepth: 1 } } }
  await assert.rejects(execute(host, { action: 'status', request_id: 'fr-000000000000' }, subagent), error => error.code === 'FR_SCOPE')
  const outside = { ...host.parent, id: 'parent-fr-2', session: { ...host.parent.session, id: 'parent-fr-2', header: { cwd: path.parse(root).root, origin: 'root', delegationDepth: 0 } } }
  await assert.rejects(execute(host, { action: 'status', request_id: 'fr-000000000000' }, outside), error => error.code === 'FR_SCOPE')
  for (const cleanup of host.effects) await cleanup?.()
  await assert.rejects(execute(host, { action: 'status', request_id: 'fr-000000000000' }), error => error.code === 'FR_DISPOSED')
})

// ══════════════ 真实 Host 工具面契约（来源工程实机验收时暴露的阻断） ══════════════
const KNOWN_GLOBALS = Object.freeze(['read', 'glob', 'grep', 'write', 'edit', 'pwsh', 'job_output', 'job_kill', 'self_repair', 'load_workspace_dependencies'])
/** 宿主真实契约：restrict 只接受存在的 global 名字，不存在就 throw（夹具不许静默吞）。 */
function strictRestrict(allow) {
  const unknown = allow.filter(name => !KNOWN_GLOBALS.includes(name))
  if (unknown.length > 0) throw new Error(`tools.restrict() names unknown global tool${unknown.length > 1 ? 's' : ''} ${unknown.map(name => `"${name}"`).join(', ')}; known global tools: ${KNOWN_GLOBALS.join(', ')}`)
}

test('无 scope 的 apply 不宣判缺能力：全局 schemas 空，但真实 agent 的 view 继承工具齐全 ⇒ 可挂载且 allow 按 child 求交', async () => {
  const host = await makeHost({ globalTools: [], childTools: KNOWN_GLOBALS })
  assert.equal(typeof host.poolArgs[0].resolveAllow, 'function', '修复池必须拿到 resolveAllow')
  const childAgent = { id: 'child-x', ctx: { tools: { view: () => ({ restrictableNames: new Set(KNOWN_GLOBALS) }) } } }
  const allow = host.poolArgs[0].resolveAllow(childAgent)
  assert.ok(!allow.includes('bash'), '本部署没有 bash 就不许造一个')
  assert.ok(!allow.includes('tool_catalog_gap') && !allow.includes('tool_catalog_scaffold'), '本部署没有缺口工具就不许填')
  for (const needed of ['read', 'write', 'pwsh', 'job_output']) assert.ok(allow.includes(needed), `必需工具 ${needed} 必须在 allow 里`)
  // 真实 restrict 契约负例：原始配置原样传会 throw；按 child 求交后的 allow 不会。
  assert.throws(() => strictRestrict(['read', 'bash', 'tool_catalog_gap']), /unknown global tool/)
  assert.doesNotThrow(() => strictRestrict(allow))
})
test('缺 write/edit 或 shell 时不在 apply 宣判，而是在真实 child/agent 求 allow 时抛 FR_TOOL_UNAVAILABLE', async () => {
  const noWrite = KNOWN_GLOBALS.filter(name => name !== 'write' && name !== 'edit')
  const host = await makeHost({ globalTools: [], childTools: noWrite })
  const childAgent = { id: 'child-x', ctx: { tools: { view: () => ({ restrictableNames: new Set(noWrite) }) } } }
  assert.throws(() => host.poolArgs[0].resolveAllow(childAgent), error => error.code === 'FR_TOOL_UNAVAILABLE' && /缺少本部署必备工具/.test(error.message))
  const noShell = KNOWN_GLOBALS.filter(name => name !== 'pwsh')
  const host2 = await makeHost({ globalTools: [], childTools: noShell })
  const childAgent2 = { id: 'child-y', ctx: { tools: { view: () => ({ restrictableNames: new Set(noShell) }) } } }
  assert.throws(() => host2.poolArgs[0].resolveAllow(childAgent2), error => error.code === 'FR_TOOL_UNAVAILABLE')
})
test('可选能力缺失不阻断派工：没有 self_repair / tool_catalog_* 时 allow 更窄但仍可派', async () => {
  const minimal = KNOWN_GLOBALS.filter(name => name !== 'self_repair' && name !== 'job_kill')
  const host = await makeHost({ globalTools: [], childTools: minimal })
  const allow = host.poolArgs[0].resolveAllow({ id: 'child-min', ctx: { tools: { view: () => ({ restrictableNames: new Set(minimal) }) } } })
  assert.ok(!allow.includes('self_repair'), '缺 self_repair 只过滤，不阻断')
  for (const group of REQUIRED_CAPABILITIES) assert.ok(group.some(name => allow.includes(name)), `必备能力 ${group.join('/')} 必须仍在`)
  assert.ok(OPTIONAL_CAPABILITIES.includes('self_repair'), 'self_repair 必须登记在可选能力里')
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const out = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(out.ok, true, JSON.stringify(out))
  assert.equal(out.status, 'ready-for-parent-retry')
})
test('派工失败：记录 blocked + 明确未完成 + 保留 sessionId/dispose；已确认停止的下一轮续同一 child', async () => {
  const host = await makeHost()
  host.script.push({ throw: Object.assign(new Error('tools.restrict() names unknown global tool "bash"'), { sessionId: 'child-fail', dispose: 'ok', reason: 'error' }) })
  const first = JSON.parse(await execute(host, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(first.ok, false)
  assert.equal(first.status, 'blocked', '失败不许还停在 dispatched/像已派出')
  assert.match(first.text, /未完成/)
  assert.equal(first.lastError.sessionId, 'child-fail')
  assert.equal(first.lastError.dispose, 'ok')
  const saved = JSON.parse(await fs.readFile(path.join(host.stateDir, `${first.requestId}.json`), 'utf8'))
  assert.equal(saved.status, 'blocked')
  assert.equal(saved.childId, 'child-fail')
  assert.equal(saved.dispatchStarted, undefined, '已确认停止就不该再拦在「派工中」')
  // 同一问题、已有真实 childId ⇒ 必须续同一 child（restore 用盘面 route，不新建）
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const second = JSON.parse(await execute(host, { action: 'submit', reuse_hint: '已核实子会话工具集变更', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(second.ok, true, JSON.stringify(second))
  assert.equal(second.dedupe, 'resumed')
  assert.equal(second.childId, 'child-fail', '不许换 child')
  assert.equal(host.restores.length, 1)
  assert.equal(host.restores[0].childId, 'child-fail')
  assert.equal(host.restores[0].route, '{}', 'restore route 必须是真实 route，不是空串')
})
test('重载恢复用盘面非空 route（不是 route:""），不因路由不等静默换 child', async () => {
  const route = '{"provider":"fake","model":"m"}'
  const host1 = await makeHost({ route, config: { agentOptions: JSON.parse(route) } })
  host1.script.push({ reply: readyReply(), events: goodEvents() })
  const first = JSON.parse(await execute(host1, { action: 'submit', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  const file = path.join(host1.stateDir, `${first.requestId}.json`)
  const saved1 = JSON.parse(await fs.readFile(file, 'utf8'))
  assert.equal(saved1.route, route, '成功一轮必须把池里真实 route 落盘')
  // 模拟重载后要再派一轮（把状态改成 blocked 以便走 dispatch 路径）
  saved1.status = 'blocked'
  await fs.writeFile(file, JSON.stringify(saved1, null, 2))
  await assert.rejects(makeHost({ config: { agentOptions: { model: 'm' } } }), /agentOptions/)
  const other = await makeHost({ stateDir: host1.stateDir, config: { agentOptions: { provider: 'fake', model: 'other' } } })
  const refused = JSON.parse(await execute(other, { action: 'submit', reuse_hint: '检查新路由', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(refused.code, 'FR_ROUTE_MISMATCH')
  assert.equal(other.runs.length, 0)
  const host2 = await makeHost({ stateDir: host1.stateDir, route, config: { agentOptions: JSON.parse(route) } })
  host2.script.push({ reply: readyReply(), events: goodEvents() })
  const second = JSON.parse(await execute(host2, { action: 'submit', reuse_hint: '已恢复原路由', scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: OPERATION, error_output: 'Exit code: 2' }))
  assert.equal(second.ok, true, JSON.stringify(second))
  assert.equal(host2.restores.length, 1)
  assert.equal(host2.restores[0].route, route, '非空 route 必须原样传给 restore')
  assert.equal(host2.restores[0].childId, first.childId)
  assert.equal(second.childId, first.childId, '同一 child，不因重载换人')
})
test('旧 v1 案（只有文字、无 sessionId/dispose）保持不可续：不靠解析旧字符串伪造已停止', async () => {
  const host = await makeHost()
  const request = { scope: 'kernel/hosts/dsh/plugins/framework-repair', original_operation: `${OPERATION} --legacy`, error_output: 'old failure' }
  // 手工造一个 v1 盘面：dispatched + dispatchStarted + 只有 lastIssues 文字、没有 childId/sessionId/dispose。
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const first = JSON.parse(await execute(host, { action: 'submit', ...request }))
  const file = path.join(host.stateDir, `${first.requestId}.json`)
  const record = JSON.parse(await fs.readFile(file, 'utf8'))
  record.status = 'dispatched'
  record.childId = undefined
  record.dispatchStarted = { at: '2026-12-03T00:00:00.000Z', instanceId: 'old-instance' }
  record.lastIssues = ['派工失败：tools.restrict() names unknown global tool "bash"']
  delete record.lastError
  await fs.writeFile(file, JSON.stringify(record, null, 2))
  const out = JSON.parse(await execute(host, { action: 'submit', ...request }))
  assert.equal(out.ok, false)
  assert.equal(out.status, 'blocked', '历史失败保持 blocked，不当成可续')
  assert.match(out.text, /未完成/)
  const after = JSON.parse(await fs.readFile(file, 'utf8'))
  assert.equal(after.status, 'blocked')
  assert.equal(after.childId, undefined, '⛔ 不许从旧文字推断出 childId 去续接')
})

test('维修提示按差异定位，blocked 无新线索不派工，历史线索不能循环续办', async () => {
  const host = await makeHost({ config: { frameworkRoot: path.join(root, 'framework') } })
  const input = { action: 'submit', scope: 'demo/plugin', original_operation: OPERATION, error_output: 'exit 2' }
  const submit = async reuse_hint => JSON.parse(await execute(host, { ...input, reuse_hint }))
  for (let i = 0; i < 3; i++) host.script.push({ reply: readyReply({ status: 'blocked', unresolved: ['缺证据'] }) })
  const first = await submit('初始位置')
  const prompt = host.runs[0].prompt
  assert.match(prompt, /预期与实际差异.*证伪.*最小检查/)
  assert.match(prompt, /无新依据.*停止.*blocked/)
  assert.match(prompt, /短中文/)
  assert.doesNotMatch(prompt, /research_core\.md|framework_expectations\.md|相邻插件的 README/)
  assert.match(host.tool.description, /status.*按证据做最小排查.*(?:可核查的新依据|新的可核查线索).*reuse_hint.*ready-for-parent-retry.*retry_result/)
  assert.equal((await submit()).code, 'FR_NO_NEW_HINT')
  assert.equal((await submit(' 初始位置 ')).code, 'FR_NO_NEW_HINT')
  assert.equal(host.runs.length, 1)
  for (const hint of ['新增证据甲', '新增证据乙']) {
    const next = await submit(hint)
    assert.equal(next.dedupe, 'resumed')
    assert.equal(next.childId, first.childId)
    assert.ok(host.runs.at(-1).prompt.includes(hint))
    assert.equal((await submit(hint)).code, 'FR_NO_NEW_HINT')
  }
  assert.equal((await submit('新增证据甲')).code, 'FR_NO_NEW_HINT')
  assert.equal(host.runs.length, 3)
  assert.doesNotMatch(host.runs.at(-1).prompt, /新增证据甲/)
})

test('子会话未物化时，补充只传当次，重复线索不启动', async () => {
  const host = await makeHost()
  const submit = async reuse_hint => JSON.parse(await execute(host, {
    action: 'submit', scope: 'demo/plugin', original_operation: OPERATION, error_output: 'exit 2', reuse_hint,
  }))
  for (let i = 0; i < 2; i++) host.script.push({ throw: Object.assign(new Error('未建立'), { dispose: 'dropped' }) })
  host.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal((await submit()).status, 'blocked')
  assert.equal((await submit('补充甲')).status, 'blocked')
  assert.equal((await submit('补充甲')).code, 'FR_NO_NEW_HINT')
  assert.equal((await submit('补充乙')).status, 'ready-for-parent-retry')
  assert.equal(host.runs.length, 3)
  assert.match(host.runs[1].prompt, /补充甲/)
  assert.match(host.runs[2].prompt, /补充乙/)
  assert.doesNotMatch(host.runs[2].prompt, /补充甲/)
})
