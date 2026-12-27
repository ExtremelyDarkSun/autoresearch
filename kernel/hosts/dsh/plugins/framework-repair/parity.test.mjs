// GENERATED-BY: 便携移植（DSH agent，2026-12-15）：framework-repair 与本地已验收修复的移植回归。
// LAST-EDIT: 2026-12-25 续接夹具显式提供新线索。
// CUMULATIVE-DELTA: 增加续办前提，保留原身份和路由断言。
// PREVIOUS-LAST-EDIT: 2026-12-16（qa-fr-ordered-history-0）：补 0 起点父会话事件（真实宿主）、负例（负数/非整数/重复/乱序/缺 seq）
//   与交付后新调用 + 真实配对的自动回归；夹具仍全部为合成中性身份与临时目录（os.tmpdir），不写仓库、不联网、不调模型。
//   2026-12-15（qa-fr-final）：补服务面根会话/项目根/会话身份边界、status 归属与续修派工失败落盘 blocked 的回归；
// PURPOSE: 定点验证本次从本地修复实现移植到便携宿主的四类行为：
//   installRepairProjection（danger-full-access 下 repair child 工具不要求审批参数）、FR_ARTIFACT_CHANGED /
//   FR_NO_READY_CURSOR（复试前复核维修文件指纹与 ready 游标）、严格原 child 续派（禁止换代/换身份）、
//   测试通过后 ready 状态证据核验（父会话事件无序即降级 blocked）；并保留原复试图配与逐字匹配、父归属、模型路由。
// ORIGIN: 本地已验收 framework-repair 修复的便携移植回归；Q 实体离线 SDK 复现的 0 起点父会话历史失败。
// CUMULATIVE-DELTA: 2026-12-16 补 0 起点合法历史、负数/非整数/字符串/重复/缺 seq 负例，以及交付后新调用 + 真实配对回归。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply, TOOL, installRepairProjection } from './index.mjs'
import { evaluateReply, buildRepairPrompt } from './core.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../../../..')
const TARGET = 'demo/fix-target.mjs'
const SHA_A = 'a'.repeat(64)
const OPERATION = 'python -B demo/tool/run_task.py --case demo-1 --action A --execute'
const COMMAND = 'node --test demo/fix-target.test.mjs'

const call = (seq, callId, name, args) => ({ seq, type: 'tool/call', data: { turn: 1, step: 1, callId, name, arguments: JSON.stringify(args) } })
const result = (seq, callId, text, { isError = false, meta } = {}) => ({
  seq, type: 'tool/result',
  data: { turn: 1, step: 1, message: { source: { kind: 'tool', callId }, isError, content: [{ type: 'text', text }] }, ...(meta === undefined ? {} : { meta }) },
})
const goodEvents = (testText = '# pass 3\nExit code: 0') => [
  call(1, 'c-read', 'read', { path: TARGET }), result(2, 'c-read', 'code'),
  call(3, 'c-write', 'write', { path: TARGET, body: 'patched' }), result(4, 'c-write', 'ok'),
  call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', testText),
]
const readyReply = (over = {}) => ({
  status: 'ready-for-parent-retry', problem: 'p',
  search: { searched: [TARGET], reused: [] },
  changes: [{ path: TARGET, kind: 'edit', why: 'fix' }],
  tests: [{ command: COMMAND, exitCode: 0, output: 'ok' }],
  sources: [{ path: TARGET, sha256: SHA_A }],
  continueAt: OPERATION, unresolved: [], ...over,
})

async function makeHost(options = {}) {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fr-parity-'))
  const profileDir = path.join(workDir, 'profile')
  const stateDir = path.join(workDir, 'state')
  await fs.mkdir(profileDir, { recursive: true })
  const stats = { [TARGET]: { exists: true, sha256: SHA_A, size: 10 } }
  const statFile = options.statFile ?? (rel => stats[rel] ?? { exists: false })
  const definitions = new Map()
  const provided = new Map()
  const effects = []
  const runs = []
  const restores = []
  const script = []
  const parent = {
    id: 'root-parity-1', ctx: {},
    session: {
      id: 'root-parity-1', events: options.events ?? [], header: { cwd: root, origin: 'root', delegationDepth: 0 },
      ownEvents() { return this.events }, snapshotEvents() { return this.events },
    },
  }
  const ctx = {
    on() { return () => {} },
    get() { return undefined },
    agents: { get: id => id === parent.id ? parent : undefined },
    tools: {
      register(definition) { definitions.set(definition.name, definition); return () => definitions.delete(definition.name) },
    },
    provide(name, api) { provided.set(name, api) },
    effect(callback) { const cleanup = callback(); effects.push(cleanup); return () => {} },
    logger: { info() {}, warn() {} },
  }
  const entries = new Map()
  const pool = {
    entries,
    probe(key) {
      const entry = entries.get(key)
      return { key, childId: entry?.id ?? '', entry: entry === undefined ? null : { id: entry.id, route: entry.route, turns: entry.turns } }
    },
    restore(key, snapshot) {
      restores.push({ key, ...snapshot })
      entries.set(key, { id: snapshot.childId, route: snapshot.route, turns: snapshot.turns ?? 0, historyChars: snapshot.historyChars ?? 0, parentSessionId: snapshot.parentSessionId ?? '' })
      return { restored: true }
    },
    async run(args) {
      const step = script.shift()
      if (step === undefined) throw new Error('测试脚本没有下一轮回复')
      const existing = entries.get(args.key)
      const record = {
        key: args.key, parent: args.parent?.id, agentOptions: args.agentOptions,
        allowReplacement: args.allowReplacement, requireExistingSessionId: args.requireExistingSessionId,
        prompt: '',
      }
      runs.push(record)
      if (typeof args.beforeTurn === 'function') {
        const before = {
          fresh: step.turnFresh ?? (existing === undefined),
          sessionId: step.turnSessionId ?? existing?.id,
        }
        record.prompt = await args.beforeTurn(before)
      }
      if (step.throw !== undefined) throw step.throw
      const id = step.sessionId ?? existing?.id ?? 'child-parity-fixed'
      entries.set(args.key, {
        id, route: JSON.stringify(args.agentOptions ?? {}), turns: (existing?.turns ?? 0) + 1,
        historyChars: 0, parentSessionId: args.parent?.session?.id ?? '',
      })
      return {
        sessionId: id, output: step.output ?? JSON.stringify(step.reply), events: step.events ?? [],
        fresh: step.fresh ?? (existing === undefined),
      }
    },
  }
  const dependencies = {
    defineTool: definition => definition, sdk: {}, statFile,
    createPool: async () => pool,
  }
  await apply(ctx, { enabled: true, profileDir, projectRoot: root, stateDir }, dependencies)
  return { ctx, parent, tool: definitions.get(TOOL), api: provided.get('frameworkRepair'), runs, restores, script, entries, stateDir, effects }
}
const execute = (host, args, agent = host.parent) => host.tool.execute(args, { agent, signal: new AbortController().signal })
const submit = (host, over = {}) => execute(host, { action: 'submit', scope: 'demo/plugin', original_operation: OPERATION, error_output: 'Exit code: 2', ...over })
const readRecord = async (host, requestId) => JSON.parse(await fs.readFile(path.join(host.stateDir, `${requestId}.json`), 'utf8'))
const writeRecord = async (host, record) => fs.writeFile(path.join(host.stateDir, `${record.requestId}.json`), JSON.stringify(record, null, 2))

test('installRepairProjection：workspace-write 与 danger-full-access 的在案 repair child 移除可选审批参数，其它工具/策略/身份保持原样', async () => {
  const handlers = new Map()
  const agent = { session: { id: 'child-parity-1' } }
  const entries = new Map([['repair:fr-aaaaaaaaaaaa', { id: 'child-parity-1', child: agent, retired: false }]])
  let mode = 'danger-full-access'
  const ctx = {
    on(name, handler) { handlers.set(name, handler); return () => handlers.delete(name) },
    get(name) { return name === 'sandboxPolicy' ? { resolve: () => ({ mode }) } : undefined },
  }
  installRepairProjection(ctx, { entries })
  const handler = handlers.get('system-prompt/assemble')
  assert.equal(typeof handler, 'function')
  const tool = (name, { perms = false, required = ['command'] } = {}) => ({
    name,
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        ...(perms ? { sandbox_permissions: { type: 'string' }, justification: { type: 'string' } } : {}),
      },
      required,
    },
  })
  const assembly = { tools: [tool('pwsh', { perms: true }), tool('write', { perms: true }), tool('edit', { perms: true, required: ['justification'] }), tool('read')] }
  const out = await handler({}, { agent }, async () => assembly)
  const assertStripped = (tools, label) => {
    const byName = name => tools.find(item => item.name === name)
    for (const name of ['pwsh', 'write']) {
      assert.equal(byName(name).parameters.properties.sandbox_permissions, undefined, `${label}: ${name} 不应再要求 sandbox_permissions`)
      assert.equal(byName(name).parameters.properties.justification, undefined, `${label}: ${name} 不应再要求 justification`)
      assert.deepEqual(byName(name).parameters.required, ['command'], `${label}: 必填列表不变`)
    }
    assert.ok(byName('edit').parameters.properties.sandbox_permissions, `${label}: 必填里含 justification 的工具不擅自改 schema`)
    assert.equal(byName('read').parameters.properties.sandbox_permissions, undefined, `${label}: read 无可移除审批字段`)
  }
  assertStripped(out.tools, 'danger-full-access')
  // 非在案 agent / read-only / 已退休条目都原样返回。
  const other = await handler({}, { agent: { session: { id: 'child-other' } } }, async () => assembly)
  assert.deepEqual(other.tools, assembly.tools)
  mode = 'workspace-write'
  const narrow = await handler({}, { agent }, async () => assembly)
  assertStripped(narrow.tools, 'workspace-write')
  const otherNarrow = await handler({}, { agent: { session: { id: 'child-other' } } }, async () => assembly)
  assert.deepEqual(otherNarrow.tools, assembly.tools)
  mode = 'read-only'
  const readOnly = await handler({}, { agent }, async () => assembly)
  assert.deepEqual(readOnly.tools, assembly.tools)
  mode = 'danger-full-access'
  entries.set('repair:fr-aaaaaaaaaaaa', { id: 'child-parity-1', child: agent, retired: true })
  const retired = await handler({}, { agent }, async () => assembly)
  assert.deepEqual(retired.tools, assembly.tools)
})

test('FR_ARTIFACT_CHANGED：ready 后维修文件 sha 变化或指纹缺失 ⇒ 复试成功也降级 blocked，不产生 recovered', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  assert.equal(submitted.status, 'ready-for-parent-retry')
  // 只改状态记录里的 ready 指纹，不碰任何仓库文件：当前磁盘指纹与 ready 时不一致 ⇒ 拒绝恢复。
  const record = await readRecord(host, submitted.requestId)
  assert.equal(record.replies.at(-1).evidence.files[0].sha256, SHA_A)
  record.replies.at(-1).evidence.files[0].sha256 = 'b'.repeat(64)
  await writeRecord(host, record)
  const blocked = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: 'ok' }))
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'FR_ARTIFACT_CHANGED')
  assert.equal(blocked.verdict, 'insufficient-evidence')
  assert.equal(blocked.status, 'blocked')
  assert.notEqual(blocked.status, 'recovered')
  const after = await readRecord(host, submitted.requestId)
  assert.equal(after.parentSeqAtReady, undefined, '文件已变后清除旧 ready 游标')
  // 指纹不完整（files 为空）同样不算 unchanged。
  const host2 = await makeHost()
  host2.script.push({ reply: readyReply(), events: goodEvents() })
  const second = JSON.parse(await submit(host2))
  const record2 = await readRecord(host2, second.requestId)
  record2.replies.at(-1).evidence.files = []
  await writeRecord(host2, record2)
  const blocked2 = JSON.parse(await execute(host2, { action: 'retry_result', request_id: second.requestId, outcome: 'succeeded', operation: OPERATION, output: 'ok' }))
  assert.equal(blocked2.code, 'FR_ARTIFACT_CHANGED')
  assert.equal(blocked2.status, 'blocked')
})

test('FR_NO_READY_CURSOR：缺 ready 游标时复试不产生 recovered，并降级 blocked', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  const record = await readRecord(host, submitted.requestId)
  delete record.parentSeqAtReady
  delete record.emptyAtReady
  await writeRecord(host, record)
  const out = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: 'ok' }))
  assert.equal(out.ok, false)
  assert.equal(out.code, 'FR_NO_READY_CURSOR')
  assert.equal(out.verdict, 'insufficient-evidence')
  assert.equal(out.status, 'blocked')
})

test('严格原 child 续派：已有 childId 时传 allowReplacement:false + requireExistingSessionId，且拒绝换代/换身份', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  assert.equal(submitted.childId, 'child-parity-fixed')
  // 模拟重载：清空池身份（走 restore），保留盘面 childId。
  host.entries.clear()
  const record = await readRecord(host, submitted.requestId)
  record.status = 'blocked'
  await writeRecord(host, record)
  host.script.push({ reply: readyReply(), events: goodEvents(), sessionId: 'child-other', fresh: false })
  const conflict = JSON.parse(await submit(host, { reuse_hint: '验证原身份恢复' }))
  assert.equal(conflict.ok, false)
  assert.equal(conflict.code, 'FR_CHILD_CONFLICT')
  assert.equal(conflict.status, 'blocked')
  assert.equal(host.runs.at(-1).allowReplacement, false)
  assert.equal(host.runs.at(-1).requireExistingSessionId, 'child-parity-fixed')
  assert.deepEqual(host.runs.at(-1).agentOptions, {}, '模型路由参数仍透传给池')
  assert.equal(host.restores.at(-1).childId, 'child-parity-fixed')
  assert.equal(host.restores.at(-1).parentSessionId, 'root-parity-1', 'restore 必须带原父会话归属')
  const after = await readRecord(host, submitted.requestId)
  assert.equal(after.childId, 'child-parity-fixed', '失败不得把原 childId 改成别的身份')
  // 池若声称 fresh（新建 child）也拒绝。
  host.entries.clear()
  host.script.push({ reply: readyReply(), events: goodEvents(), fresh: true })
  const fresh = JSON.parse(await submit(host, { reuse_hint: '验证换代拒绝' }))
  assert.equal(fresh.ok, false)
  assert.equal(fresh.code, 'FR_CHILD_CONFLICT')
  // beforeTurn 若给出不同 sessionId 也在派工前拒绝。
  host.entries.clear()
  host.script.push({ reply: readyReply(), events: goodEvents(), turnSessionId: 'child-other' })
  const early = JSON.parse(await submit(host, { reuse_hint: '验证派工前身份拒绝' }))
  assert.equal(early.ok, false)
  assert.equal(early.code, 'FR_CHILD_CONFLICT')
  const finalRecord = await readRecord(host, submitted.requestId)
  assert.equal(finalRecord.childId, 'child-parity-fixed', '连续失败也不得替换原 childId')
})

test('ready 状态证据核验：父会话事件无序/缺 seq/负数/非整数/重复 ⇒ 降级 blocked；0 起点与空历史合法', async () => {
  const unordered = await makeHost({ events: [{ seq: 2, type: 'x' }, { seq: 1, type: 'y' }] })
  unordered.script.push({ reply: readyReply(), events: goodEvents() })
  const blocked = JSON.parse(await submit(unordered))
  assert.equal(blocked.status, 'blocked')
  assert.match(blocked.lastIssues.join('\n'), /无法确定主会话的维修交付位置/)
  assert.equal(blocked.replies.at(-1).status, 'blocked')
  const negative = await makeHost({ events: [{ seq: -1, type: 'x' }, { seq: 0, type: 'y' }] })
  negative.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal(JSON.parse(await submit(negative)).status, 'blocked', '负数 seq 必须拒绝')
  const fractional = await makeHost({ events: [{ seq: 0.5, type: 'x' }] })
  fractional.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal(JSON.parse(await submit(fractional)).status, 'blocked', '非整数 seq 必须拒绝')
  const textSeq = await makeHost({ events: [{ seq: '0', type: 'x' }, { seq: 1, type: 'y' }] })
  textSeq.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal(JSON.parse(await submit(textSeq)).status, 'blocked', '字符串 seq 必须拒绝')
  const duplicate = await makeHost({ events: [{ seq: 0, type: 'x' }, { seq: 0, type: 'y' }] })
  duplicate.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal(JSON.parse(await submit(duplicate)).status, 'blocked', '重复 seq 不满足严格递增')
  const missingSeq = await makeHost({ events: [{ type: 'x' }] })
  missingSeq.script.push({ reply: readyReply(), events: goodEvents() })
  assert.equal(JSON.parse(await submit(missingSeq)).status, 'blocked')
  // 真实宿主的父会话事件从 seq=0 起：非空 0 起点有序历史是合法交付位置，cursor 取最后 seq。
  const zeroStart = await makeHost({ events: [{ seq: 0, type: 'x' }, { seq: 1, type: 'y' }] })
  zeroStart.script.push({ reply: readyReply(), events: goodEvents() })
  const zero = JSON.parse(await submit(zeroStart))
  assert.equal(zero.status, 'ready-for-parent-retry', JSON.stringify(zero.lastIssues))
  const savedZero = await readRecord(zeroStart, zero.requestId)
  assert.equal(savedZero.parentSeqAtReady, 1)
  assert.equal(savedZero.emptyAtReady, false)
  // 空历史（有序）才是合法交付位置：cursor=0 + emptyAtReady=true，且仍只到 ready。
  const empty = await makeHost({ events: [] })
  empty.script.push({ reply: readyReply(), events: goodEvents() })
  const ok = JSON.parse(await submit(empty))
  assert.equal(ok.status, 'ready-for-parent-retry')
  const saved = await readRecord(empty, ok.requestId)
  assert.equal(saved.parentSeqAtReady, 0)
  assert.equal(saved.emptyAtReady, true)
  // 有序非空历史：cursor 取最后 seq。
  const ordered = await makeHost({ events: [{ seq: 2, type: 'x' }, { seq: 7, type: 'y' }] })
  ordered.script.push({ reply: readyReply(), events: goodEvents() })
  const ok2 = JSON.parse(await submit(ordered))
  assert.equal(ok2.status, 'ready-for-parent-retry')
  const saved2 = await readRecord(ordered, ok2.requestId)
  assert.equal(saved2.parentSeqAtReady, 7)
  assert.equal(saved2.emptyAtReady, false)
})

test('交付后新调用 + 真实配对：0 起点历史里的旧成功不能证明恢复，错配对不算，交付后新调用且配对成功才 recovered', async () => {
  const host = await makeHost({
    events: [
      call(0, 'c-old', 'pwsh', { command: OPERATION }),
      result(1, 'c-old', 'ok'),
    ],
  })
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  assert.equal(submitted.status, 'ready-for-parent-retry')
  const saved = await readRecord(host, submitted.requestId)
  assert.equal(saved.parentSeqAtReady, 1)
  const ask = () => execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: 'ok' })
  // 交付位置之前的历史成功记录不能证明本轮恢复。
  const oldOnly = JSON.parse(await ask())
  assert.equal(oldOnly.status, 'ready-for-parent-retry')
  assert.equal(oldOnly.verdict, 'insufficient-evidence')
  // 交付之后有新调用，但结果配对了别的 callId：不算真实配对。
  host.parent.session.events.push(
    call(2, 'c-retry', 'pwsh', { command: OPERATION }),
    result(3, 'c-other', 'ok'),
  )
  const wrongPair = JSON.parse(await ask())
  assert.equal(wrongPair.status, 'ready-for-parent-retry')
  assert.equal(wrongPair.verdict, 'insufficient-evidence')
  // 同一交付后新调用的真实配对结果到达，才产生 recovered。
  host.parent.session.events.push(result(4, 'c-retry', 'ok', { meta: { nativeForegroundExit: 0 } }))
  const recovered = JSON.parse(await ask())
  assert.equal(recovered.status, 'recovered')
  assert.equal(recovered.verdict, 'recovered')
  const final = await readRecord(host, submitted.requestId)
  assert.equal(final.status, 'recovered')
})

test('父会话归属：其他主会话不能续派或登记复试', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  const record = await readRecord(host, submitted.requestId)
  record.parentSessionId = 'root-other'
  await writeRecord(host, record)
  const resumed = JSON.parse(await submit(host))
  assert.equal(resumed.ok, false)
  assert.equal(resumed.code, 'FR_SCOPE')
  assert.equal(host.runs.length, 1, '归属不符不得续派')
  const retried = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'succeeded', operation: OPERATION, output: 'ok' }))
  assert.equal(retried.ok, false)
  assert.equal(retried.code, 'FR_PARENT_MISMATCH')
})

test('服务面边界：别的 workspace/子会话 parent 不能通过 frameworkRepair.submit 绕过作用域', async () => {
  const host = await makeHost()
  const input = { scope: 'demo/plugin', original_operation: OPERATION, error_output: 'Exit code: 2' }
  const saved = { ...host.parent.session.header }
  try {
    host.parent.session.header.cwd = path.parse(root).root
    await assert.rejects(host.api.submit({ parent: host.parent, input }), error => error.code === 'FR_SCOPE')
    host.parent.session.header.cwd = saved.cwd
    host.parent.session.header.origin = 'subagent'
    host.parent.session.header.delegationDepth = 1
    await assert.rejects(host.api.submit({ parent: host.parent, input }), error => error.code === 'FR_SCOPE')
  } finally {
    Object.assign(host.parent.session.header, saved)
  }
  assert.equal(host.runs.length, 0, '被拒的 parent 不得派出任何修复 child')
})

test('status 归属：同一 workspace 的另一个根会话也读不到别人的案件', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  const other = {
    id: 'root-parity-2', ctx: {},
    session: { id: 'root-parity-2', header: { cwd: root, origin: 'root', delegationDepth: 0 }, ownEvents() { return [] } },
  }
  const originalGet = host.ctx.agents.get
  host.ctx.agents.get = id => id === other.id ? other : originalGet(id)
  const denied = await host.api.status({ parent: other, requestId: submitted.requestId })
  assert.equal(denied.ok, false)
  assert.equal(denied.code, 'FR_PARENT_MISMATCH')
  const own = await host.api.status({ parent: host.parent, requestId: submitted.requestId })
  assert.equal(own.ok, true)
  assert.equal(own.requestId, submitted.requestId)
})

test('复试失败后续修派工失败：盘面落 blocked，不留在 retry-failed', async () => {
  const host = await makeHost()
  host.script.push({ reply: readyReply(), events: goodEvents() })
  const submitted = JSON.parse(await submit(host))
  host.parent.session.events.push(
    call(10, 'c-retry-fail', 'pwsh', { command: OPERATION }),
    result(11, 'c-retry-fail', 'Exit code: 2'),
  )
  host.script.push({ throw: Object.assign(new Error('池派工失败'), { dispose: 'ok', sessionId: 'child-parity-fixed' }) })
  const out = JSON.parse(await execute(host, { action: 'retry_result', request_id: submitted.requestId, outcome: 'failed', operation: OPERATION, output: 'Exit code: 2' }))
  assert.equal(out.ok, false)
  assert.equal(out.status, 'blocked')
  assert.match(out.text, /续修派工失败/)
  const saved = await readRecord(host, submitted.requestId)
  assert.equal(saved.status, 'blocked')
  assert.equal(saved.lastError.message, '池派工失败')
})

test('core 便携修复：Node 零取消统计不算取消；自报 blocked 保留原因；提示词包含权限参数口径', () => {
  const events = [
    call(1, 'c-read', 'read', { path: TARGET }), result(2, 'c-read', 'code'),
    call(3, 'c-write', 'write', { path: TARGET, body: 'patched' }), result(4, 'c-write', 'ok'),
    call(5, 'c-test', 'pwsh', { command: COMMAND }), result(6, 'c-test', '# tests 3\nℹ cancelled 0\nℹ fail 0\nExit code: 0'),
  ]
  const statFile = rel => rel === TARGET ? { exists: true, sha256: SHA_A, size: 10 } : { exists: false }
  const evalOk = evaluateReply({ reply: readyReply(), events, statFile })
  assert.equal(evalOk.status, 'ready-for-parent-retry', JSON.stringify(evalOk.issues))
  const blockedEval = evaluateReply({
    reply: readyReply({ status: 'blocked', problem: '缺少权限', unresolved: ['未完成测试'] }),
    events, statFile,
  })
  assert.equal(blockedEval.status, 'blocked')
  assert.match(blockedEval.issues.join('\n'), /维修 Agent 自报（非验收证据）：缺少权限/)
  assert.match(blockedEval.issues.join('\n'), /未完成测试/)
  const prompt = buildRepairPrompt({
    scope: 'demo/plugin', original: { operation: 'run A', error: 'exit 2' }, requestId: 'fr-aaaaaaaaaaaa',
  }, { searchHints: ['1) 只查 demo/plugin'], policyText: '⛔ 本批次只改 demo/plugin。' })
  assert.match(prompt, /工具调用与权限/)
  assert.match(prompt, /sandbox_permissions/)
  assert.match(prompt, /justification/)
  assert.match(prompt, /1\) 只查 demo\/plugin/)
  assert.match(prompt, /本批次只改 demo\/plugin/)
})
