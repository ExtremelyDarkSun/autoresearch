// GENERATED-BY: DSH agent（workspace-host 插件开关集成回归，2026-12-15 +08:00）
// LAST-EDIT: 核验实验结果回报工具注册。此前：2026-12-15（二轮复核：补审批等待失效回归、观察者相关 gate 代际回归、工具输出去重/摘要/defaults 模板回归）
// PURPOSE: 以真实 Cordis 与两个同工作区根会话验证 workspace-host 的开关接线、管理工具身份边界、审批、持久化重启、其它工作区、依赖、撤销中断、模板冻结、上下文/工具展示动态开关与旧引用/关闭恢复。
// ORIGIN: kernel/hosts/dsh/plugins/workspace-host/index.mjs、switches.mjs、controls.mjs、kaggle-context/index.mjs、kaggle-tool-view/index.mjs 与现有插件测试夹具。
// CUMULATIVE-DELTA: 增加负责人回报工具。此前：首版。全部使用隔离临时目录/假宿主/假续接；不加载真实 profile、不调用真实模型、通知、云或实验操作。复核修订补会话 id/agent 同一 gate、跨会话上下文隔离、重复调用不叠撤销历史；profileDir 改用本次隔离临时目录。二轮复核补：审批等待期间退出/换实例/切工作区/卸载/换 session.id/abort 后过期拒绝且不写；无关插件开关及被会话覆盖抵消的工作区变更不推进观察者代际、不中止在途观察；管理工具输出去掉重复 plugins 别名、内部 API 保留、变更摘要展示实际生效/依赖/锁定/SDK 限制与 defaults 未来模板新值。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import * as bundle from './index.mjs'
import { resolveHostModule, resolvePython, dshHomeRoots } from '../../../../adapters/dsh-source/dsh-work-round/deps.mjs'
import {
  __setObserverClock, __setObserverContinuationFactory, __setObserverSpawn, __setObserverTimers,
} from '../goal-observer/index.mjs'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..')
const python = resolvePython({ explicit: process.env.AR_TEST_PYTHON ?? process.env.WORK_ROUND_PYTHON })
const route = { provider: 'fixture', model: 'offline' }
const SIM_NOW = 1_800_000_000_000
const HEADER = ['<!--', 'GENERATED-BY: fixture', 'LAST-EDIT: 2026-12-15', 'PURPOSE: fixture', 'ORIGIN: fixture', 'CUMULATIVE-DELTA: fixture', '-->'].join('\n')
const BODY = '\n\n# 正文\n\n保留这一句。\n'
const INSTRUCTIONS = `${HEADER}${BODY}`

function deferred() {
  const box = {}
  box.promise = new Promise((resolve, reject) => { box.resolve = resolve; box.reject = reject })
  return box
}

async function until(predicate, label, tries = 800) {
  for (let i = 0; i < tries; i++) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  throw new Error(`等待超时：${label}`)
}

function fixtureTools() {
  return ['bash', 'edit', 'pwsh', 'read', 'write'].map(name => ({
    name,
    description: `fixture ${name}`,
    parameters: {
      type: 'object',
      properties: { command: { type: 'string' }, sandbox_permissions: { type: 'string' }, justification: { type: 'string' } },
      required: ['command'],
    },
  }))
}

const hasPair = tool => Object.hasOwn(tool.parameters.properties, 'sandbox_permissions') && Object.hasOwn(tool.parameters.properties, 'justification')

/** 设置 KAGGLE_DSH_SDK_ROOT 时，只在测试临时 profile 内建到只读 SDK 包的链接；不写 SDK 或真实 profile。 */
async function linkIsolatedSdk(profile) {
  const sdkRoot = process.env.KAGGLE_DSH_SDK_ROOT
  if (typeof sdkRoot !== 'string' || !path.isAbsolute(sdkRoot)) return []
  const links = []
  const packages = {
    '@deepseek-ai/cordis': ['vendor', 'cordis'],
    '@deepseek-ai/dsh-tools': ['packages', 'core', 'tools'],
    '@deepseek-ai/dsh-subagent': ['packages', 'subagent', 'subagent'],
    '@deepseek-ai/dsh-agent': ['packages', 'core', 'agent'],
    '@deepseek-ai/dsh-sandbox-policy': ['packages', 'sandbox', 'sandbox-policy'],
    '@deepseek-ai/dsh-scope': ['packages', 'core', 'scope'],
  }
  for (const [name, parts] of Object.entries(packages)) {
    const target = path.join(sdkRoot, ...parts)
    if (!await fs.stat(path.join(target, 'package.json')).then(() => true, () => false)) continue
    const link = path.join(profile, 'node_modules', ...name.split('/'))
    await fs.mkdir(path.dirname(link), { recursive: true })
    try {
      await fs.symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir')
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    links.push(link)
  }
  return links
}

async function fixture(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ws-controls-test-'))
  const main = path.join(dir, 'main')
  const ws = options.ws ?? path.join(dir, 'ws')
  const isolatedSdk = typeof process.env.KAGGLE_DSH_SDK_ROOT === 'string' && path.isAbsolute(process.env.KAGGLE_DSH_SDK_ROOT)
  const profile = isolatedSdk ? path.join(dir, 'profile') : path.join(dshHomeRoots()[0], 'profiles')
  for (const target of [main, ws, ...(isolatedSdk ? [profile] : [])]) await fs.mkdir(target, { recursive: true })
  const sdkLinks = isolatedSdk ? await linkIsolatedSdk(profile) : []
  const module = (await resolveHostModule('cordis', { profileDir: profile })).module
  const ctx = new module.Context()
  const guards = new Set()
  const definitions = new Map()
  const keys = new Set()
  const agent = (id, cwd, depth = 0) => {
    const tools = []
    const events = []
    definitions.set(id, tools)
    const session = {
      id,
      header: { id, origin: depth === 0 ? 'user' : 'subagent', delegationDepth: depth, cwd },
      events,
      append: async (type, data) => { events.push({ type, data }) },
      snapshotEvents: () => events,
      ownEvents: () => events,
      surface: { nodes: [] },
      requestHeader: () => ({ config: route }),
    }
    return {
      id,
      session,
      options: route,
      ctx: {
        get: () => undefined,
        inject: (_names, fn) => {
          const owned = []
          fn({
            tools: {
              guard: () => () => {},
              register: definition => {
                tools.push(definition); owned.push(definition)
                return () => { const i = tools.indexOf(definition); if (i >= 0) tools.splice(i, 1) }
              },
            },
            systemPrompt: { section: () => {} },
          })
          return { dispose: async () => { for (const definition of owned) { const i = tools.indexOf(definition); if (i >= 0) tools.splice(i, 1) } } }
        },
      },
    }
  }
  const mainAgent = agent('session-main', main)
  const wsA = agent(options.sessionA ?? 'session-ws-a', ws)
  const wsB = agent(options.sessionB ?? 'session-ws-b', ws)
  const outside = agent('session-outside', dir)
  const child = agent(options.childSession ?? 'session-ws-child', ws, 1)
  const agents = [mainAgent, wsA, wsB, outside, child]
  ctx.provide('agents', {
    get: id => agents.find(item => item.id === id),
    roots: () => agents.filter(item => item !== child),
    list: () => agents,
  })
  ctx.provide('subagents', {
    startContinuable: () => { throw new Error('隔离测试禁止派发模型请求。') },
    sendMessage: () => { throw new Error('隔离测试禁止发送模型消息。') },
    drainContinuableChildren: async () => [],
    interrupt: async () => {},
  })
  ctx.provide('tools', { guard: fn => { guards.add(fn); return () => guards.delete(fn) }, register: () => () => {} })
  ctx.provide('sessionProjections', { register({ key }) { assert.ok(!keys.has(key)); keys.add(key); return () => keys.delete(key) } })
  ctx.provide('systemPrompt', { section: () => () => {} })
  ctx.provide('frameworkRepair', { version: 'legacy' })
  ctx.provide('selfRepair', { version: 'legacy' })
  let objective = '[观察者] 专题：demo。离线测试'
  let sandboxMode = 'danger-full-access'
  const goal = () => ({ id: 'demo', objective, phase: 'active', activation: 'armed', revision: 1, roundsStarted: 1 })
  ctx.provide('goals', {
    get: agent => {
      if (!agents.includes(agent)) throw new Error(`agent not live: ${agent?.id}`)
      return goal()
    },
    complete: () => { throw new Error('隔离测试禁止完成 goal') },
    pause: () => { throw new Error('隔离测试禁止暂停 goal') },
    block: () => { throw new Error('隔离测试禁止 block goal') },
    disarm: () => ({ activation: 'disarmed' }),
  })
  ctx.provide('llm', { stream: () => assert.fail('禁止模型调用') })
  ctx.provide('sandboxPolicy', { resolve: () => ({ mode: sandboxMode }) })
  const approvals = { requests: [], outcome: 'allowed-once', async request(req) { approvals.requests.push(req); return approvals.outcome } }
  if (options.approval !== false) ctx.provide('approval', approvals)
  const databasePath = path.join(ws, '.autoresearch', 'runtime.sqlite3')
  await fs.mkdir(path.dirname(databasePath), { recursive: true })
  await fs.mkdir(ws, { recursive: true })
  await fs.writeFile(path.join(ws, 'AGENTS.md'), INSTRUCTIONS, 'utf8')
  const db = new DatabaseSync(databasePath)
  try {
    db.exec(`CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT);
      CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL);
      INSERT INTO topics VALUES ('demo','active',1,1,'${wsA.session.id}');
      INSERT INTO topic_sessions VALUES ('demo','${wsA.session.id}',1,'open',NULL);
      INSERT INTO topic_sessions VALUES ('demo','${wsB.session.id}',1,'open',NULL);`)
  } finally { db.close() }

  const components = options.components ?? ['plan-author', 'status-review', 'work-round', 'framework-repair', 'communication', 'tool-catalog', 'goal-observer', 'self-repair']
  const config = {
    projectRoot: ws, frameworkRoot: repo, databasePath,
    profileDir: profile, pythonExecutable: python, components,
    workRound: { preflightStatus: false, stateDir: path.join(dir, 'ws-state') },
    planAuthor: { stateDir: path.join(dir, 'author'), diagnosticsDir: path.join(dir, 'diagnostics') },
    statusReview: { storeRelative: 'temp/status-review' },
    ...(components.includes('framework-repair') ? { frameworkRepair: { agentOptions: route } } : {}),
    ...(components.includes('goal-observer') ? { goalObserver: { ...route, rootSessionIds: options.rootSessionIds ?? [wsA.session.id, wsB.session.id] } } : {}),
    ...(options.pluginControls !== undefined ? { pluginControls: options.pluginControls } : {}),
    ...(options.pluginDefaultsPath !== undefined ? { pluginDefaultsPath: options.pluginDefaultsPath } : {}),
    ...(options.kaggleContext !== undefined ? { kaggleContext: options.kaggleContext } : {}),
    ...(options.kaggleToolView !== undefined ? { kaggleToolView: options.kaggleToolView } : {}),
  }
  const fibers = []
  t.after(async () => {
    for (const fiber of [...fibers].reverse()) { try { await fiber.dispose() } catch { /* 已释放 */ } }
    assert.ok(path.basename(dir).startsWith('ws-controls-test-'))
    // 先摘除只读 SDK 链接本身，绝不递归进入 SDK 目标目录。
    for (const link of sdkLinks) {
      try { await fs.rmdir(link) } catch { try { await fs.unlink(link) } catch { /* 已移除 */ } }
    }
    await fs.rm(dir, { recursive: true, force: true })
  })
  const add = async (overrides = {}) => {
    const fiber = ctx.plugin(bundle, { ...config, ...overrides })
    fibers.push(fiber)
    await fiber.await()
    const api = ctx.get(bundle.serviceName(await fs.realpath(ws)))
    await api.ready()
    return { fiber, api }
  }
  const toolOf = (agent, name) => (definitions.get(agent.session.id) ?? []).find(tool => tool.name === name)
  const call = async (agent, args, extra = {}) => {
    const tool = toolOf(agent, 'workspace_plugins')
    assert.ok(tool, `${agent.session.id} 缺少 workspace_plugins`)
    return JSON.parse(await tool.execute(args, { agent, callId: 'call-controls-1', signal: new AbortController().signal, ...extra }))
  }
  const assemble = async agent => ctx.waterfall('system-prompt/assemble', {}, { agent }, async () => ({ tools: fixtureTools() }))
  const dispatchPreStep = (agent, controller) => {
    const payload = {
      agent,
      messages: [{ id: 'm-goal-1', role: 'user', source: { kind: 'goal', goalId: 'demo', revision: 1, round: 2 }, content: [{ type: 'text', text: '<goal_round>第 2 轮</goal_round>' }] }],
      signal: controller.signal,
    }
    return ctx.waterfall('agent/pre-step', payload, async () => ({ kind: 'enter', messages: payload.messages }))
  }
  return {
    dir, main, ws, profile, ctx, config, add, definitions, mainAgent, wsA, wsB, outside, child, approvals,
    toolOf, call, assemble, dispatchPreStep, fibers,
    setObjective: value => { objective = value },
    setSandboxMode: value => { sandboxMode = value },
  }
}

test.beforeEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverTimers(null)
  __setObserverContinuationFactory(null)
})

test.afterEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverTimers(null)
  __setObserverContinuationFactory(null)
})

test('控件关闭（缺省）与原版一致：原工具集不变、不注册管理工具、不创建开关状态、旧引用释放后拒绝', async t => {
  const h = await fixture(t, { pluginControls: undefined, components: ['plan-author', 'work-round'] })
  const { fiber, api } = await h.add()
  assert.equal(api.pluginControls, false)
  assert.deepEqual((h.definitions.get(h.wsA.session.id) ?? []).map(tool => tool.name).sort(), ['propose_experiment_plan', 'report_experiment_outcome', 'work_round'])
  assert.equal(h.toolOf(h.wsA, 'workspace_plugins'), undefined)
  assert.equal(h.toolOf(h.child, 'workspace_plugins'), undefined)
  assert.equal(h.api?.pluginControls, undefined)
  const status = api.plugins.state(h.wsA.session.id)
  assert.equal(status.controls, 'disabled')
  assert.equal(status.supported, false)
  assert.equal(status.observed.contextEntry.sdkAutoConsumes, false)
  assert.equal(api.isPluginEnabled('plan-author', h.wsA), true)
  await assert.rejects(fs.stat(path.join(h.ws, '.autoresearch', 'plugin-switches.json')), { code: 'ENOENT' })
  await fiber.dispose()
  assert.equal(h.toolOf(h.wsA, 'workspace_plugins'), undefined)
  assert.equal(h.ctx.get(bundle.serviceName(h.ws), false), undefined)
})

test('pluginControls=true：研究工具+管理工具、两真实会话优先级/reset/undo、锁定拒绝、身份边界与审批', async t => {
  const h = await fixture(t, { pluginControls: true })
  const { api } = await h.add()
  const namesA = (h.definitions.get(h.wsA.session.id) ?? []).map(tool => tool.name).sort()
  const namesB = (h.definitions.get(h.wsB.session.id) ?? []).map(tool => tool.name).sort()
  const researchTools = ['framework_repair', 'propose_experiment_plan', 'report_experiment_outcome', 'request_plan_audit', 'self_repair', 'submit_topic_report', 'tool_catalog_gap', 'tool_catalog_scaffold', 'work_round']
  assert.deepEqual(namesA, [...researchTools, 'workspace_plugins'].sort())
  assert.deepEqual(namesB, [...researchTools, 'workspace_plugins'].sort())
  assert.equal(h.toolOf(h.child, 'workspace_plugins'), undefined)
  assert.equal(h.toolOf(h.outside, 'workspace_plugins'), undefined)
  assert.equal(h.toolOf(h.mainAgent, 'workspace_plugins'), undefined)
  assert.equal(h.toolOf(h.wsA, 'self_repair') !== undefined, true)

  const initial = api.plugins.state(h.wsA.session.id)
  assert.equal(initial.controls, 'enabled')
  assert.equal(initial.components['plan-author'].effective, true)
  assert.equal(initial.components['status-review'].effective, true)
  assert.equal(initial.components['status-review'].notice.includes('不可提交或仍需审阅'), true)
  assert.deepEqual(initial.locked.sort(), ['framework-repair', 'tool-catalog', 'work-round'])
  assert.equal(initial.components['tool-catalog'].locked, true)
  assert.equal(initial.components['tool-catalog'].cannotDisable, true)
  assert.equal(initial.observed.contextEntry.sdkAutoConsumes, false)
  assert.match(initial.observed.contextEntry.note, /当前 SDK 不能自动消费上下文入口/)
  assert.equal(initial.observed.managementTool.available, true)
  assert.equal(initial.observed.session.liveRootInWorkspace, true)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), true)
  assert.equal(api.isPluginEnabled('plan-author', h.wsA), true)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA), true)
  // 会话 id 与 agent 对象必须走同一活根/工作区 gate，不能读取裸控制器状态绕过身份校验。
  assert.equal(api.plugins.isEnabled('plan-author', h.wsB.session.id), true)
  assert.equal(api.plugins.isEnabled('plan-author', h.outside.session.id), false, '外部会话 id 不得通过 gate')
  assert.equal(api.plugins.isEnabled('plan-author', h.child.session.id), false, '子会话 id 不得通过 gate')
  assert.equal(api.plugins.isEnabled('plan-author', 'session-missing'), false)
  assert.equal(api.plugins.isEnabled('plan-author', ''), false)
  assert.equal(api.plugins.isEnabled('unknown-plugin', h.wsA.session.id), false)

  // 会话作用域只影响当前会话，另一真实会话与外部会话不受影响。
  const disabledA = await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  assert.equal(disabledA.ok, true)
  assert.equal(disabledA.status.components['plan-author'].effective, false)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), false)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsB.session.id), true)
  assert.equal(api.isPluginEnabled('plan-author', h.wsA), false)
  assert.equal(api.isPluginEnabled('plan-author', h.wsB), true)
  assert.equal(api.isPluginEnabled('plan-author', h.outside), false)
  assert.equal(api.isPluginEnabled('plan-author', h.child), false)
  assert.equal(api.isPluginEnabled('plan-author', { ...h.wsA }), false)
  assert.equal(api.plugins.state(h.wsB.session.id).components['plan-author'].effective, true)

  // 实际工具入口复核 gate：self_repair 停用即结构化拒绝，恢复后同实例可用。
  const selfTool = h.toolOf(h.wsA, 'self_repair')
  const inspectArgs = { action: 'inspect', targetId: 'observer' }
  const inspectedOn = JSON.parse(await selfTool.execute(inspectArgs, { agent: h.wsA }))
  assert.equal(inspectedOn.verdict, 'service-observed')
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'self-repair' })
  const inspectedOffA = JSON.parse(await selfTool.execute(inspectArgs, { agent: h.wsA }))
  assert.equal(inspectedOffA.ok, false)
  assert.equal(inspectedOffA.refusedBy, 'disabled')
  const inspectedOffB = JSON.parse(await selfTool.execute(inspectArgs, { agent: h.wsB }))
  assert.equal(inspectedOffB.verdict, 'service-observed', '另一会话仍可用')
  const restoredSelf = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'self-repair' })
  assert.equal(restoredSelf.status.components['self-repair'].effective, true)
  assert.equal(JSON.parse(await selfTool.execute(inspectArgs, { agent: h.wsA })).verdict, 'service-observed')

  // 持久范围必须走真人确认层；缺少或拒绝时不得写文件。
  h.approvals.outcome = 'rejected'
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'status-review' }), /未获得真人一次性批准/)
  assert.equal(h.approvals.requests.length, 1)
  assert.equal(h.approvals.requests[0].toolName, 'workspace_plugins')
  assert.equal(h.approvals.requests[0].agent, h.wsA)
  assert.equal(api.plugins.isEnabled('status-review', h.wsA.session.id), true)
  await assert.rejects(fs.stat(path.join(h.ws, '.autoresearch', 'plugin-switches.json')), { code: 'ENOENT' })
  h.approvals.outcome = 'allowed-once'
  const wsDisabled = await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'status-review' })
  assert.equal(wsDisabled.status.components['status-review'].effective, false)
  assert.equal(wsDisabled.status.components['status-review'].source, 'workspace')
  assert.equal(api.plugins.isEnabled('status-review', h.wsB.session.id), false)
  const persisted = JSON.parse(await fs.readFile(path.join(h.ws, '.autoresearch', 'plugin-switches.json'), 'utf8'))
  assert.equal(persisted.workspace['status-review'], false)

  // 优先级 session > workspace；reset 回继承；undo 恢复上次同范围修改。
  const sessionEnable = await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'status-review' })
  assert.equal(sessionEnable.status.components['status-review'].effective, true)
  assert.equal(api.plugins.isEnabled('status-review', h.wsB.session.id), false)
  const reset = await h.call(h.wsA, { action: 'reset', scope: 'session', plugin: 'status-review' })
  assert.equal(reset.status.components['status-review'].effective, false)
  const undoReset = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'status-review' })
  assert.equal(undoReset.status.components['status-review'].effective, true)
  const undoEnable = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'status-review' })
  assert.equal(undoEnable.status.components['status-review'].effective, false)
  await assert.rejects(h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'status-review' }), /没有可撤销/)

  // 锁定组件明确拒绝且不触发审批；未安装不得开启。
  const beforeApprovals = h.approvals.requests.length
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'tool-catalog' }), /安全锁定|不可开关/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'work-round' }), /安全锁定|不可开关/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'defaults', plugin: 'framework-repair' }), /安全锁定|不可开关/)
  assert.equal(h.approvals.requests.length, beforeApprovals, '锁定组件不得触发审批')
  assert.equal(api.plugins.state(h.wsA.session.id).components['tool-catalog'].effective, true)
  await assert.rejects(h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'unknown-plugin' }), /未知|不白名单|unknown/)
  await assert.rejects(h.call(h.wsA, { action: 'enable', scope: 'session' }), /需要 plugin/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author', sessionId: h.wsB.session.id }), /不接受字段|sessionId/)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsB.session.id), true)

  // 子会话/外部/伪造/非活实例不能借用已挂载工具越权。
  const tool = h.toolOf(h.wsA, 'workspace_plugins')
  const args = { action: 'disable', scope: 'session', plugin: 'plan-author' }
  for (const other of [h.child, h.outside, h.mainAgent, { ...h.wsA }, null]) {
    await assert.rejects(tool.execute(args, { agent: other }), /仅允许当前工作区已授权/)
  }
})

test('关闭恢复：持久工作区覆盖跨重启保留、会话覆盖清空、旧引用拒绝、别的 ws 不受影响', async t => {
  const h = await fixture(t, { pluginControls: true })
  const { fiber, api } = await h.add()
  const oldTool = h.toolOf(h.wsA, 'workspace_plugins')
  await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'status-review' })
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), false)

  await fiber.dispose()
  assert.equal(h.ctx.get(bundle.serviceName(h.ws), false), undefined)
  await assert.rejects(oldTool.execute({ action: 'status' }, { agent: h.wsA }), /已卸载|旧引用/)
  const after = await h.add()
  const state = after.api.plugins.state(h.wsA.session.id)
  assert.equal(state.components['status-review'].effective, false, '工作区覆盖应持久化')
  assert.equal(state.components['status-review'].source, 'workspace')
  assert.equal(state.components['plan-author'].effective, true, '会话内存覆盖重启后清空')
  assert.equal(state.components['plan-author'].source, 'install-baseline')
  assert.equal(after.api.plugins.isEnabled('plan-author', h.wsB.session.id), true)

  // 另一个工作区（同会话 id）不受本工作区覆盖污染。
  const other = await fixture(t, { pluginControls: true })
  const otherHost = await other.add()
  assert.equal(otherHost.api.plugins.state(other.wsA.session.id).components['status-review'].effective, true)
  assert.equal(otherHost.api.plugins.state(other.wsB.session.id).components['status-review'].effective, true)
  await assert.rejects(fs.stat(path.join(other.ws, '.autoresearch', 'plugin-switches.json')), { code: 'ENOENT' })
})

test('依赖联动：关闭 communication 联动停用 goal-observer/self-repair/question-handoff，撤销后恢复', async t => {
  const h = await fixture(t, { pluginControls: true, components: ['communication', 'goal-observer', 'self-repair', 'work-round'] })
  const { api } = await h.add()
  const selfTool = h.toolOf(h.wsA, 'self_repair')
  assert.ok(selfTool)
  const off = await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'communication' })
  for (const id of ['communication', 'goal-observer', 'self-repair', 'question-handoff']) {
    assert.equal(off.status.components[id].effective, false, id)
  }
  assert.equal(off.status.components['goal-observer'].reason.startsWith('dependency-disabled'), true)
  assert.equal(api.plugins.isEnabled('goal-observer', h.wsA.session.id), false)
  const refused = JSON.parse(await selfTool.execute({ action: 'inspect', targetId: 'observer' }, { agent: h.wsA }))
  assert.equal(refused.ok, false)
  assert.equal(refused.refusedBy, 'disabled')

  // 关闭 goal-observer 只联动 self-repair/question-handoff，不影响 communication 本体。
  await h.call(h.wsA, { action: 'undo', scope: 'workspace', plugin: 'communication' })
  assert.equal(api.plugins.isEnabled('communication', h.wsA.session.id), true)
  assert.equal(api.plugins.isEnabled('goal-observer', h.wsA.session.id), true)
  const obsOff = await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'goal-observer' })
  assert.equal(obsOff.status.components['communication'].effective, true)
  assert.equal(obsOff.status.components['self-repair'].effective, false)
  assert.equal(obsOff.status.components['question-handoff'].effective, false)
  const restored = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'goal-observer' })
  assert.equal(restored.status.components['goal-observer'].effective, true)
  assert.equal(restored.status.components['self-repair'].effective, true)
  assert.equal(restored.status.components['question-handoff'].effective, true)
})

test('撤销中断：撤销/停用 goal-observer 立即中止在途观察，过期结果不注入，重新打开恢复观察', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    components: ['communication', 'goal-observer'],
  })
  const calls = { observe: [], factory: [] }
  const first = deferred()
  let phase = 'first'
  __setObserverContinuationFactory(async context => {
    calls.factory.push(context)
    return {
      async observe(args) {
        calls.observe.push(args)
        if (phase === 'first') await first.promise
        return { status: 'completed', sessionId: 'fake-child-1', turn: 1, fresh: false, output: JSON.stringify({ action: 'continue', instruction: phase === 'first' ? '旧代指令' : '恢复后的指令' }) }
      },
      async parkFor() { return { key: 'fake-key', parked: true } },
      persist() { return { written: true } },
      pool: { entries: new Map(), durable: new Map(), async disposeParent() { return { detached: [] } } },
      async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
    }
  })
  const { api } = await h.add()
  const controller = new AbortController()
  const pending = h.dispatchPreStep(h.wsA, controller)
  await until(() => calls.observe.length === 1, 'observe 开始')
  assert.equal(api.observerEligible(h.wsA.session.id), true)

  // 先停用再撤销：停用应立即中止在途观察（无需等下一次检查点）。
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'goal-observer' })
  await until(() => calls.observe[0].signal.aborted === true, '停用中止在途观察')
  assert.equal(api.observerEligible(h.wsA.session.id), false)
  const undo = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'goal-observer' })
  assert.equal(undo.status.components['goal-observer'].effective, true)
  assert.equal(api.observerEligible(h.wsA.session.id), true)
  first.resolve()
  const decision = await pending
  assert.equal(decision.kind, 'enter')
  assert.equal((decision.messages ?? []).filter(message => message?.source?.kind === 'goal-observer').length, 0, '旧代结果不得注入')
  assert.equal(controller.signal.aborted, false)

  // 重新打开后新代可再次观察并注入新指令。
  phase = 'second'
  const next = await h.dispatchPreStep(h.wsA, new AbortController())
  const injected = (next.messages ?? []).filter(message => message?.source?.kind === 'goal-observer')
  assert.equal(calls.observe.length, 2)
  assert.equal(injected.length, 1, '恢复后应重新观察并注入')
  assert.match(injected[0].content[0].text, /恢复后的指令/)
})

test('默认模板：显式 defaultsPath 在新 ws 冻结一次，现有 ws 不受后续模板/新默认污染；identity 等非插件键拒绝', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    components: ['plan-author', 'status-review', 'work-round'],
  })
  // 在临时根外写显式模板后再应用。
  const defaultsPath = path.join(h.dir, 'workspace-defaults.json')
  await fs.writeFile(defaultsPath, JSON.stringify({ 'plan-author': false }) + '\n', 'utf8')
  h.config.pluginDefaultsPath = defaultsPath
  const { fiber, api } = await h.add()
  const initial = api.plugins.state(h.wsA.session.id)
  assert.equal(initial.components['plan-author'].effective, false)
  assert.equal(initial.components['plan-author'].source, 'frozen-defaults')
  assert.equal(initial.components['status-review'].effective, true)
  const frozen = JSON.parse(await fs.readFile(path.join(h.ws, '.autoresearch', 'plugin-switches.json'), 'utf8'))
  assert.deepEqual(frozen.frozenDefaults, { 'plan-author': false })

  // 修改模板不影响已存在 ws（运行中与重新加载后都不重读）。
  await fs.writeFile(defaultsPath, JSON.stringify({ 'status-review': false }) + '\n', 'utf8')
  assert.equal((await h.call(h.wsA, { action: 'status' })).status.components['plan-author'].effective, false)
  assert.equal((await h.call(h.wsA, { action: 'status' })).status.components['status-review'].effective, true)
  await fiber.dispose()
  const reloaded = await h.add()
  const reloadedState = reloaded.api.plugins.state(h.wsA.session.id)
  assert.equal(reloadedState.components['plan-author'].effective, false)
  assert.equal(reloadedState.components['status-review'].effective, true)

  // defaults 作用域修改只改模板，不改变现有 ws；新 ws 才取新默认值。
  const changed = await h.call(h.wsA, { action: 'disable', scope: 'defaults', plugin: 'communication' })
  assert.equal(changed.ok, true)
  assert.equal(h.approvals.requests.at(-1).reason.includes('scope=defaults'), true)
  const template = JSON.parse(await fs.readFile(defaultsPath, 'utf8'))
  assert.equal(template.communication, false)
  assert.equal(reloaded.api.plugins.state(h.wsA.session.id).components['plan-author'].effective, false)

  const fresh = await fixture(t, { pluginControls: true, components: ['plan-author', 'status-review', 'work-round'] })
  fresh.config.pluginDefaultsPath = defaultsPath
  const freshHost = await fresh.add()
  const freshState = freshHost.api.plugins.state(fresh.wsA.session.id)
  assert.equal(freshState.components['plan-author'].effective, true)
  assert.equal(freshState.components['status-review'].effective, false)
  // communication 未安装：即使模板提示 false，也只报告未安装、不可生效。
  assert.equal(freshState.components.communication.installed, false)
  assert.equal(freshState.components.communication.effective, false)
  assert.equal(freshState.components.communication.reason, 'not-installed')
  // 模板不能夹带身份/会话。
  const badTemplate = path.join(fresh.dir, 'bad-defaults.json')
  await fs.writeFile(badTemplate, JSON.stringify({ sessionId: 'session-forged', 'plan-author': false }) + '\n', 'utf8')
  const badWs = path.join(fresh.dir, 'bad-ws')
  await fs.mkdir(badWs, { recursive: true })
  // 使用独立真实 Cordis 上下文验证拒绝（不复用已有 ws 的封装）。
  const bad = await fixture(t, { pluginControls: true, components: ['work-round'], ws: badWs })
  bad.config.pluginDefaultsPath = badTemplate
  await assert.rejects(bad.add(), /未知插件 id|E_SWITCH_CORRUPT/)
})

test('无 approval 服务时持久修改拒绝；plugins 服务 set/state/onChange 只做受控状态操作', async t => {
  const h = await fixture(t, {
    pluginControls: true, approval: false,
    components: ['plan-author', 'work-round'],
  })
  const { api } = await h.add()
  assert.equal(api.plugins.state().controls, 'enabled')
  assert.equal(api.plugins.state().observed.session.liveRootInWorkspace, false)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'plan-author' }), /approval|确认层/)
  await assert.rejects(fs.stat(path.join(h.ws, '.autoresearch', 'plugin-switches.json')), { code: 'ENOENT' })
  // 会话作用域只是当前会话内存，不需要持久审批。
  const changed = await api.plugins.set({ scope: 'session', sessionId: h.wsA.session.id, plugin: 'plan-author', enabled: false })
  assert.equal(changed.components['plan-author'].effective, false)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsB.session.id), true)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA), false)
  const events = []
  const off = api.plugins.onChange(event => events.push(event))
  await api.plugins.set({ scope: 'session', sessionId: h.wsA.session.id, plugin: 'plan-author', enabled: true })
  off()
  assert.ok(events.some(event => event.plugin === 'plan-author' && event.action === 'enable'))
  await assert.rejects(api.plugins.set({ scope: 'session', plugin: 'plan-author', enabled: true }), /sessionId/)
  await assert.rejects(api.plugins.set({ scope: 'workspace', plugin: 'tool-catalog', enabled: false }), /安全锁定|不可开关/)
  const before = events.length
  await assert.rejects(api.plugins.set({ scope: 'session', sessionId: h.wsA.session.id, plugin: 'plan-author', enabled: false, extra: true }), /不支持字段/)
  assert.equal(events.length, before)
})

test('上下文与工具展示：从基准关闭动态开启再恢复，且不绕过原权限判定', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    kaggleContext: false,
    kaggleToolView: false,
    components: ['work-round'],
  })
  const { api } = await h.add()
  const status = api.plugins.state(h.wsA.session.id)
  assert.equal(status.components['kaggle-context'].effective, false)
  assert.equal(status.components['kaggle-tool-view'].effective, false)
  assert.equal(status.observed.contextEntry.moduleLoaded, true)
  assert.equal(status.observed.contextEntry.sdkAutoConsumes, false)
  assert.equal(typeof api.loadInstructions, 'function')

  // 工具展示：基准关闭时保留 sandbox_permissions/justification 原样；开启仅影响当前目标会话；恢复后回到原样。
  const before = await h.assemble(h.wsA)
  assert.equal(hasPair(before.tools.find(tool => tool.name === 'pwsh')), true)
  await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'kaggle-tool-view' })
  const onA = await h.assemble(h.wsA)
  assert.equal(hasPair(onA.tools.find(tool => tool.name === 'pwsh')), false)
  const onB = await h.assemble(h.wsB)
  assert.equal(hasPair(onB.tools.find(tool => tool.name === 'pwsh')), true, '另一会话不受当前会话开关影响')
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'kaggle-tool-view' })
  const restored = await h.assemble(h.wsA)
  assert.equal(hasPair(restored.tools.find(tool => tool.name === 'pwsh')), true)

  // 工具展示不能绕过权限：策略不是 danger-full-access 时即使开启也不投影。
  h.setSandboxMode('read-only')
  await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'kaggle-tool-view' })
  const denied = await h.assemble(h.wsA)
  assert.equal(hasPair(denied.tools.find(tool => tool.name === 'pwsh')), true)

  // 上下文入口：基准关闭时透传；显式传入活根会话并开启后才减头；停用恢复原样；无会话参数不生效。
  const base = {
    async resolve(pathValue, opts = {}) {
      const absolute = path.resolve(opts?.cwd ?? h.ws, pathValue)
      return { targetKey: absolute, displayPath: absolute }
    },
    async stat(target) {
      const info = await fs.stat(target.targetKey)
      return { size: info.size, version: 1 }
    },
    async *streamText() { yield INSTRUCTIONS },
  }
  const collect = async iterable => { let out = ''; for await (const chunk of iterable) out += chunk; return out }
  let provider
  const loader = async (_options, created) => { provider = created; return created }
  await api.loadInstructions(loader, { projectRoot: h.ws }, base, h.wsA)
  assert.equal(provider.enabled, false)
  const targetOff = await provider.resolve(path.join(h.ws, 'AGENTS.md'))
  assert.equal(await collect(await provider.streamText(targetOff)), INSTRUCTIONS)
  await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'kaggle-context' })
  assert.equal(provider.enabled, true)
  let byIdProvider
  await api.loadInstructions(async (_options, created) => { byIdProvider = created; return created }, { projectRoot: h.ws }, base, h.wsA.session.id)
  assert.equal(byIdProvider.enabled, true, '显式传入活根会话 id 也应生效')
  let otherProvider
  await api.loadInstructions(async (_options, created) => { otherProvider = created; return created }, { projectRoot: h.ws }, base, h.wsB)
  assert.equal(otherProvider.enabled, false, '另一活根会话不得受当前会话开关影响')
  let outsideProvider
  await api.loadInstructions(async (_options, created) => { outsideProvider = created; return created }, { projectRoot: h.ws }, base, h.outside)
  assert.equal(outsideProvider.enabled, false, '工作区外会话不得通过上下文入口 gate')
  const targetOn = await provider.resolve(path.join(h.ws, 'AGENTS.md'))
  assert.equal(await collect(await provider.streamText(targetOn)), BODY)
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'kaggle-context' })
  assert.equal(provider.enabled, false)
  assert.equal(await collect(await provider.streamText(targetOn)), INSTRUCTIONS)
  let anonymous
  await api.loadInstructions(async (_options, created) => { anonymous = created; return created }, { projectRoot: h.ws }, base, undefined)
  assert.equal(anonymous.enabled, false, '未传会话的上下文入口不得因全局开关默认放行')
})

test('重复调用保持幂等、不叠加撤销历史，非法参数与重复撤销明确报错', async t => {
  const h = await fixture(t, { pluginControls: true, components: ['plan-author', 'work-round'] })
  const { api } = await h.add()
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), true)

  // 同一会话重复关闭：状态不变，只保留一次撤销；一次 undo 即回到开启。
  const first = await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  const second = await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  assert.equal(first.status.components['plan-author'].effective, false)
  assert.equal(second.status.components['plan-author'].effective, false)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), false)
  const undone = await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'plan-author' })
  assert.equal(undone.status.components['plan-author'].effective, true)
  await assert.rejects(h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'plan-author' }), /没有可撤销/)

  // 持久范围重复写入同一值不重复写文件、不叠加撤销；撤销仍只回退一次。
  const stateFile = path.join(h.ws, '.autoresearch', 'plugin-switches.json')
  const wsFirst = await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'plan-author' })
  assert.equal(wsFirst.status.components['plan-author'].effective, false)
  const rawAfterFirst = await fs.readFile(stateFile)
  const approvalsBefore = h.approvals.requests.length
  const wsSecond = await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'plan-author' })
  assert.equal(wsSecond.ok, true)
  assert.equal(wsSecond.status.components['plan-author'].effective, false)
  assert.equal((await fs.readFile(stateFile)).equals(rawAfterFirst), true, '重复关闭不得重复写状态文件')
  assert.equal(h.approvals.requests.length, approvalsBefore + 1, '持久范围每次修改仍逐次请求审批')
  const wsUndo = await h.call(h.wsA, { action: 'undo', scope: 'workspace', plugin: 'plan-author' })
  assert.equal(wsUndo.status.components['plan-author'].effective, true)
  await assert.rejects(h.call(h.wsA, { action: 'undo', scope: 'workspace', plugin: 'plan-author' }), /没有可撤销/)

  // 非法参数与没有默认模板时的拒绝不改变状态。
  await assert.rejects(h.call(h.wsA, { action: 'status', sessionId: h.wsB.session.id }), /不接受字段|sessionId/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'bogus', plugin: 'plan-author' }), /合法 scope|不支持的 scope/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'defaults', plugin: 'plan-author' }), /默认模板路径|E_SWITCH_DEFAULTS_UNAVAILABLE/)
  await assert.rejects(h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'not-a-plugin' }), /未知|白名单/)
  assert.equal(api.plugins.isEnabled('plan-author', h.wsA.session.id), true)
})

test('审批等待期间退出、换实例、切工作区、卸载、换 session.id 或 abort：原授权过期明确拒绝且不写', async t => {
  const scenarios = [
    {
      name: 'uninstall',
      code: 'E_SWITCH_STALE',
      mutate: async (h, fiber) => { await fiber.dispose() },
    },
    {
      name: 'agent-exit',
      code: 'E_SWITCH_STALE',
      mutate: async h => {
        const agents = h.ctx.get('agents')
        const originalGet = agents.get.bind(agents)
        const originalRoots = agents.roots.bind(agents)
        agents.get = id => (id === h.wsA.id ? undefined : originalGet(id))
        agents.roots = () => Array.from(originalRoots()).filter(agent => agent !== h.wsA)
      },
    },
    {
      name: 'instance-replaced',
      code: 'E_SWITCH_STALE',
      mutate: async h => {
        const agents = h.ctx.get('agents')
        const originalGet = agents.get.bind(agents)
        const replacement = { ...h.wsA }
        agents.get = id => (id === h.wsA.id ? replacement : originalGet(id))
      },
    },
    {
      name: 'workspace-switched',
      code: 'E_SWITCH_STALE',
      mutate: async h => { h.wsA.session.header.cwd = h.main },
    },
    {
      name: 'session-id-changed',
      code: 'E_SWITCH_STALE',
      mutate: async h => { h.wsA.session.id = 'session-renamed-during-approval' },
    },
    {
      name: 'aborted',
      code: 'E_SWITCH_ABORTED',
      mutate: async (h, fiber, controller) => { controller.abort() },
    },
  ]
  for (const scenario of scenarios) {
    const h = await fixture(t, {
      pluginControls: true,
      components: ['plan-author', 'status-review', 'work-round'],
    })
    const { fiber, api } = await h.add()
    const oldId = h.wsA.session.id
    const waited = deferred()
    h.approvals.outcome = 'allowed-once'
    h.approvals.request = async request => {
      h.approvals.requests.push(request)
      await waited.promise
      return 'allowed-once'
    }
    const controller = new AbortController()
    const pending = h.call(h.wsA, {
      action: 'disable', scope: 'workspace', plugin: 'status-review',
    }, { signal: controller.signal })
    await until(() => h.approvals.requests.length === 1, `${scenario.name} 进入审批等待`)
    await scenario.mutate(h, fiber, controller)
    waited.resolve()
    await assert.rejects(pending, error => {
      assert.equal(error?.code, scenario.code, scenario.name)
      assert.match(error?.message ?? '', /过期|已卸载|已取消|已替换/, scenario.name)
      return true
    }, scenario.name)
    await assert.rejects(
      fs.stat(path.join(h.ws, '.autoresearch', 'plugin-switches.json')),
      { code: 'ENOENT' },
      `${scenario.name} 过期后不得写入工作区状态文件`,
    )
    if (scenario.name !== 'uninstall') {
      assert.equal(
        api.plugins.state(oldId).components['status-review'].effective,
        true,
        `${scenario.name} 过期后控制器状态不得变化`,
      )
    }
  }
})

test('观察者代际只随相关 gate 有效值变化：无关插件与被会话覆盖抵消的工作区变更不中止在途观察', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    components: ['communication', 'goal-observer'],
  })
  const calls = { observe: [], factory: [] }
  const first = deferred()
  __setObserverContinuationFactory(async context => {
    calls.factory.push(context)
    return {
      async observe(args) {
        calls.observe.push(args)
        await first.promise
        return {
          status: 'completed', sessionId: 'fake-child-1', turn: 1, fresh: false,
          output: JSON.stringify({ action: 'continue', instruction: '无关变更后仍应注入的指令' }),
        }
      },
      async parkFor() { return { key: 'fake-key', parked: true } },
      persist() { return { written: true } },
      pool: { entries: new Map(), durable: new Map(), async disposeParent() { return { detached: [] } } },
      async dispose() { return { confirmed: [], unconfirmed: [], persisted: 'ok' } },
    }
  })
  const { api } = await h.add()
  // 给 wsA 建一个会话级 true 覆盖（当前基线也是 true，但有效值不变）。
  const sessionOverride = await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'communication' })
  assert.equal(sessionOverride.status.components.communication.source, 'session')
  const controller = new AbortController()
  const pending = h.dispatchPreStep(h.wsA, controller)
  await until(() => calls.observe.length === 1, 'observe 开始')
  const epochA = api.observerEpoch(h.wsA)
  const epochB = api.observerEpoch(h.wsB)
  assert.equal(typeof epochA, 'string')
  assert.equal(typeof epochB, 'string')

  // 无关插件（kaggle-tool-view/plan-author）变化：公共 pluginEpoch 推进，但观察者代际与在途观察不变。
  const publicBefore = api.pluginEpoch(h.wsA)
  await h.call(h.wsA, { action: 'enable', scope: 'session', plugin: 'kaggle-tool-view' })
  assert.notEqual(api.pluginEpoch(h.wsA), publicBefore, '公共 pluginEpoch 兼容地仍记录任意插件变化')
  assert.equal(api.observerEpoch(h.wsA), epochA, '无关插件不得推进观察者代际')
  assert.equal(calls.observe[0].signal.aborted, false, '无关插件不得中止在途观察')
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'kaggle-tool-view' })
  await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  assert.equal(api.observerEpoch(h.wsA), epochA)
  assert.equal(calls.observe[0].signal.aborted, false)

  // 工作区关闭 communication：wsB 相关 gate 有效值变化并推进代际；wsA 被会话 true 覆盖，有效值不变，不打断。
  await h.call(h.wsA, { action: 'disable', scope: 'workspace', plugin: 'communication' })
  assert.equal(api.plugins.isEnabled('communication', h.wsA.session.id), true)
  assert.equal(api.plugins.isEnabled('communication', h.wsB.session.id), false)
  assert.equal(api.observerEpoch(h.wsA), epochA, '有效值不变不得推进 wsA 代际')
  assert.notEqual(api.observerEpoch(h.wsB), epochB, '有效值变化应推进 wsB 代际')
  assert.equal(calls.observe[0].signal.aborted, false, 'wsA 在途观察不得因他人变化被中止')
  first.resolve()
  const decision = await pending
  assert.equal(decision.kind, 'enter')
  const injected = (decision.messages ?? []).filter(message => message?.source?.kind === 'goal-observer')
  assert.equal(injected.length, 1, 'wsA 在途观察结果仍应注入')
})

test('卸载后观察者代际服务拒绝，旧引用不再返回代际', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    components: ['communication', 'goal-observer'],
  })
  const { fiber, api } = await h.add()
  assert.equal(typeof api.observerEpoch(h.wsA), 'string')
  assert.equal(typeof api.pluginEpoch(h.wsA), 'string')
  await fiber.dispose()
  assert.equal(api.observerEpoch(h.wsA), null)
  assert.equal(api.pluginEpoch(h.wsA), null)
  assert.equal(api.isPluginEnabled('communication', h.wsA), false)
})

test('管理工具输出去重并展示变更摘要，defaults 展示未来模板新值且不误报当前会话', async t => {
  const h = await fixture(t, {
    pluginControls: true,
    components: ['plan-author', 'status-review', 'work-round'],
  })
  const defaultsPath = path.join(h.dir, 'defaults-tool.json')
  await fs.writeFile(defaultsPath, JSON.stringify({ 'status-review': true }) + '\n', 'utf8')
  h.config.pluginDefaultsPath = defaultsPath
  const { api } = await h.add()

  const statusViaTool = await h.call(h.wsA, { action: 'status' })
  assert.equal('plugins' in statusViaTool.status, false, '工具 status 不得重复 plugins 别名')
  assert.equal(statusViaTool.status.components['plan-author'].effective, true)
  const internal = api.plugins.state(h.wsA.session.id)
  assert.equal(internal.plugins, internal.components, '内部 API 保留 plugins 兼容别名')

  const changed = await h.call(h.wsA, { action: 'disable', scope: 'session', plugin: 'plan-author' })
  assert.equal('plugins' in changed.status, false)
  assert.equal(changed.change.effective, false)
  assert.equal(changed.change.scope, 'session')
  assert.equal(changed.change.appliesTo, 'current-session-only')
  assert.equal(changed.change.sdkAutoConsumes, false)
  assert.equal(changed.change.locked, false)
  assert.ok(changed.change.lockedIds.includes('tool-catalog'))
  assert.deepEqual(changed.change.dependencies, [])
  await h.call(h.wsA, { action: 'undo', scope: 'session', plugin: 'plan-author' })

  const epochBefore = api.observerEpoch(h.wsA)
  const publicEpochBefore = api.pluginEpoch(h.wsA)
  const defaultsChanged = await h.call(h.wsA, { action: 'disable', scope: 'defaults', plugin: 'status-review' })
  assert.equal('plugins' in defaultsChanged.status, false)
  assert.equal(defaultsChanged.status.components['status-review'].effective, true, 'defaults 不得误报当前会话变动')
  assert.equal(defaultsChanged.status.defaultsFrozen['status-review'], true, '当前工作区冻结值不变')
  assert.deepEqual(defaultsChanged.status.defaultsTemplate, { 'status-review': false }, '应展示未来模板新值')
  assert.deepEqual(defaultsChanged.change.template, { 'status-review': false })
  assert.equal(defaultsChanged.change.effective, true)
  assert.equal(defaultsChanged.change.appliesTo, 'future-new-workspaces-only')
  assert.equal(defaultsChanged.change.currentSessionUnchanged, true)
  assert.equal(api.observerEpoch(h.wsA), epochBefore, 'defaults 不得推进当前会话代际')
  assert.equal(api.pluginEpoch(h.wsA), publicEpochBefore, '公共 pluginEpoch 对 defaults 不误报')
  const internalAfter = api.plugins.state(h.wsA.session.id)
  assert.equal(internalAfter.plugins, internalAfter.components)
  assert.equal(internalAfter.components['status-review'].effective, true)
})
