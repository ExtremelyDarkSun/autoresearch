// GENERATED-BY: portable migration test
// LAST-EDIT: 2026-12-15
// PURPOSE: 使用纯内存 ctx/agent 夹具离线验证投影模块的默认不挂载、身份/根/权限守卫、整对移除条件、等待切换、解绑恢复与异常透传；不访问真实会话、配置或固定盘符。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-tool-view（自包含测试）
// CUMULATIVE-DELTA: 首版：合并精简断言，目标根使用系统临时目录下的绝对路径。

import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { createProjection } from './index.mjs'

const ROOT = path.join(os.tmpdir(), 'kaggle-tool-view-fixture-root')
const SUBDIR = path.join(ROOT, 'subdir')
const TARGET_NAMES = new Set(['pwsh', 'bash', 'write', 'edit'])

function permissionProps() {
  return {
    sandbox_permissions: { type: 'string', description: '权限申请' },
    justification: { type: 'string', description: '理由' },
  }
}

function makeTools() {
  const tools = []
  for (const name of ['pwsh', 'bash', 'write', 'edit']) {
    tools.push({
      name,
      description: `目标工具 ${name}`,
      parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps(), approval_note: { type: 'string' } }, required: ['command'] },
    })
  }
  tools.push({ name: 'read', description: '非目标工具', parameters: { type: 'object', properties: { path: { type: 'string' }, ...permissionProps() }, required: ['path'] } })
  tools.push({ name: 'unknown_tool', description: '未知工具', parameters: { type: 'object', properties: { ...permissionProps() } } })
  return tools
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value
  Object.freeze(value)
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key])
  return value
}

function fixture() {
  const tools = makeTools()
  const snapshot = structuredClone(tools)
  deepFreeze(tools)
  const base = deepFreeze({ tools, note: { stable: true } })
  return { tools, snapshot, base }
}

function makeSession(id, cwd) {
  return { id, header: { id, cwd } }
}

function makeAgent(id, cwd) {
  return { session: makeSession(id, cwd) }
}

function createHarness() {
  const listeners = []
  const services = {
    sandboxPolicy: {
      mode: 'danger-full-access',
      throwOnResolve: false,
      resolve({ session }) {
        if (services.sandboxPolicy.throwOnResolve) throw new Error('policy failed')
        return { mode: services.sandboxPolicy.mode, session }
      },
    },
    agents: {
      list: [],
      throwOnRoots: false,
      roots() {
        if (services.agents.throwOnRoots) throw new Error('roots failed')
        return services.agents.list
      },
    },
  }
  const ctx = {
    get(name) {
      return services[name]
    },
    on(event, listener) {
      assert.equal(event, 'system-prompt/assemble')
      listeners.push(listener)
      let active = true
      return () => {
        if (!active) return
        active = false
        const index = listeners.indexOf(listener)
        if (index >= 0) listeners.splice(index, 1)
      }
    },
  }
  async function dispatch({ agent, base, next }) {
    let calls = 0
    const terminal = async () => {
      calls += 1
      return typeof next === 'function' ? await next() : base
    }
    const chain = listeners.slice()
    let index = 0
    async function step() {
      if (index >= chain.length) return terminal()
      const listener = chain[index++]
      return await listener({ tools: base?.tools ?? [] }, { agent }, step)
    }
    const result = await step()
    return { result, calls }
  }
  return { ctx, services, listeners, dispatch }
}

function setup({ id = 'main-1', cwd = ROOT } = {}) {
  const harness = createHarness()
  const agent = makeAgent(id, cwd)
  harness.services.agents.list = [agent]
  const projection = createProjection(harness.ctx)
  return { harness, agent, projection }
}

function assertProjected(result, original) {
  assert.notEqual(result.tools, original.tools)
  for (const tool of result.tools) {
    const source = original.tools.find((entry) => entry.name === tool.name)
    if (TARGET_NAMES.has(tool.name)) {
      assert.notEqual(tool, source)
      assert.notEqual(tool.parameters, source.parameters)
      assert.equal(Object.hasOwn(tool.parameters.properties, 'sandbox_permissions'), false)
      assert.equal(Object.hasOwn(tool.parameters.properties, 'justification'), false)
      assert.deepEqual(tool.parameters.properties.command, source.parameters.properties.command)
      assert.deepEqual(tool.parameters.properties.approval_note, source.parameters.properties.approval_note)
      assert.deepEqual(tool.parameters.required, source.parameters.required)
      assert.deepEqual(tool.parameters.type, source.parameters.type)
    } else {
      assert.equal(tool, source)
    }
  }
  assert.deepEqual(result.note, original.note)
}

test('默认不挂载；bind 后生效；重复绑定受保护；解绑恢复原样', async () => {
  const { harness, agent, projection } = setup()
  const { tools, snapshot, base } = fixture()
  const rawDispatch = await harness.dispatch({ agent, base })
  assert.equal(harness.listeners.length, 0)
  assert.equal(projection.bound, false)
  assert.equal(rawDispatch.calls, 1)
  assert.equal(rawDispatch.result, base)

  const off = projection.bind({ projectRoot: ROOT, target: agent })
  assert.equal(projection.bound, true)
  assert.equal(harness.listeners.length, 1)
  assert.throws(() => projection.bind({ projectRoot: ROOT, target: agent }), (error) => {
    assert.equal(error.code, 'KAGGLE_TOOL_VIEW_ALREADY_BOUND')
    return true
  })
  assert.equal(harness.listeners.length, 1)

  const round = await harness.dispatch({ agent, base })
  assert.equal(round.calls, 1)
  assertProjected(round.result, base)
  assert.deepEqual(base.tools, snapshot)
  assert.deepEqual(tools, snapshot)

  assert.equal(off(), true)
  assert.equal(off(), false)
  assert.equal(projection.bound, false)
  assert.equal(harness.listeners.length, 0)
  const after = await harness.dispatch({ agent, base })
  assert.equal(after.calls, 1)
  assert.equal(after.result, base)
  assert.deepEqual(base.tools, snapshot)
})

test('非法 bind 参数被拒绝且不留下监听；解绑后可重新绑定', async () => {
  const { harness, agent, projection } = setup()
  const { base } = fixture()
  assert.throws(() => projection.bind({ projectRoot: 'relative/root', target: agent }), TypeError)
  assert.throws(() => projection.bind({ projectRoot: ROOT, target: null }), TypeError)
  assert.throws(() => projection.bind({ projectRoot: ROOT, target: { session: {} } }), TypeError)
  assert.equal(projection.bound, false)
  assert.equal(harness.listeners.length, 0)

  projection.bind({ projectRoot: ROOT, target: agent })
  assert.equal(projection.unbind(), true)
  assert.equal(projection.unbind(), false)
  assert.equal(harness.listeners.length, 0)
  projection.bind({ projectRoot: ROOT, target: agent })
  const round = await harness.dispatch({ agent, base })
  assert.equal(round.calls, 1)
  assertProjected(round.result, base)
  assert.equal(projection.unbind(), true)
})

test('非目标 agent、非指定根 cwd、相对 cwd、撤出 roots、roots 异常与会话切换均原样', async () => {
  const { harness, agent, projection } = setup()
  const { snapshot, base } = fixture()
  projection.bind({ projectRoot: ROOT, target: agent })

  const other = makeAgent('main-2', ROOT)
  harness.services.agents.list = [agent, other]
  assert.equal((await harness.dispatch({ agent: other, base })).result, base)

  const subdirAgent = makeAgent('main-3', SUBDIR)
  harness.services.agents.list = [agent, other, subdirAgent]
  assert.equal((await harness.dispatch({ agent: subdirAgent, base })).result, base)

  harness.services.agents.list = []
  assert.equal((await harness.dispatch({ agent, base })).result, base)
  harness.services.agents.list = [agent]
  harness.services.agents.throwOnRoots = true
  assert.equal((await harness.dispatch({ agent, base })).result, base)
  harness.services.agents.throwOnRoots = false

  for (const cwd of [SUBDIR, path.relative(process.cwd(), ROOT), '', undefined]) {
    agent.session.header.cwd = cwd
    assert.equal((await harness.dispatch({ agent, base })).result, base, String(cwd))
  }
  agent.session.header.cwd = ROOT
  assertProjected((await harness.dispatch({ agent, base })).result, base)

  agent.session = makeSession('switched', ROOT)
  assert.equal((await harness.dispatch({ agent, base })).result, base)
  agent.session = makeSession('main-1', ROOT)
  assert.deepEqual(base.tools, snapshot)
})

test('策略变化与异常：仅 danger-full-access 投影；resolve 异常原样透传', async () => {
  const { harness, agent, projection } = setup()
  const { snapshot, base } = fixture()
  projection.bind({ projectRoot: ROOT, target: agent })

  for (const mode of ['read-only', 'workspace-write']) {
    harness.services.sandboxPolicy.mode = mode
    const round = await harness.dispatch({ agent, base })
    assert.equal(round.calls, 1)
    assert.equal(round.result, base)
  }
  harness.services.sandboxPolicy.mode = 'danger-full-access'
  assertProjected((await harness.dispatch({ agent, base })).result, base)

  harness.services.sandboxPolicy.throwOnResolve = true
  assert.equal((await harness.dispatch({ agent, base })).result, base)
  harness.services.sandboxPolicy.throwOnResolve = false
  assertProjected((await harness.dispatch({ agent, base })).result, base)
  assert.deepEqual(base.tools, snapshot)
})

test('等待 next 之后复查：策略变化、退订、切换会话、撤根均按最新状态处理', async () => {
  const { harness, agent, projection } = setup()
  const { base } = fixture()
  projection.bind({ projectRoot: ROOT, target: agent })

  async function pendingDispatch(mutate) {
    let enteredResolve
    const entered = new Promise((resolve) => { enteredResolve = resolve })
    let release
    const gate = new Promise((resolve) => { release = resolve })
    const pending = harness.dispatch({
      agent,
      base,
      next: async () => {
        enteredResolve()
        await gate
        return base
      },
    })
    await entered
    mutate()
    release()
    return pending
  }

  let round = await pendingDispatch(() => { harness.services.sandboxPolicy.mode = 'read-only' })
  assert.equal(round.result, base)
  harness.services.sandboxPolicy.mode = 'danger-full-access'

  agent.session = makeSession('switched', ROOT)
  round = await pendingDispatch(() => { agent.session = makeSession('switched-during-wait', ROOT) })
  assert.equal(round.result, base)
  agent.session = makeSession('main-1', ROOT)

  round = await pendingDispatch(() => { harness.services.agents.list = [] })
  assert.equal(round.result, base)
  harness.services.agents.list = [agent]

  round = await pendingDispatch(() => { agent.session.header.cwd = SUBDIR })
  assert.equal(round.result, base)
  agent.session.header.cwd = ROOT

  round = await pendingDispatch(() => { assert.equal(projection.unbind(), true) })
  assert.equal(round.result, base)
  assert.equal(harness.listeners.length, 0)

  projection.bind({ projectRoot: ROOT, target: agent })
  round = await pendingDispatch(() => { harness.services.sandboxPolicy.mode = 'read-only' })
  assert.equal(round.result, base)
  harness.services.sandboxPolicy.mode = 'danger-full-access'
  round = await harness.dispatch({ agent, base })
  assert.equal(round.calls, 1)
  assertProjected(round.result, base)
})

test('仅当两个字段都明确可选且无组合约束时整对移除；畸形 schema 与非数组原样', async () => {
  const custom = deepFreeze([
    { name: 'pwsh', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command'] } },
    { name: 'bash', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command', 'sandbox_permissions'] } },
    { name: 'write', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['justification'] } },
    { name: 'edit', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['sandbox_permissions', 'justification'] } },
    { name: 'pwsh', parameters: { type: 'object', properties: { command: { type: 'string' }, sandbox_permissions: { type: 'string' } }, required: ['command'] } },
    { name: 'bash', parameters: { type: 'object', properties: { command: { type: 'string' }, justification: { type: 'string' } }, required: ['command'] } },
    { name: 'write', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() } } },
    { name: 'edit', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command'], allOf: [{ required: ['sandbox_permissions'] }] } },
    { name: 'pwsh', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command'], oneOf: [{ properties: { justification: { type: 'string' } } }] } },
    { name: 'bash', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: 'justification' } },
    { name: 'write', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command', 1] } },
    { name: 'edit', parameters: { type: 'object', properties: { command: { type: 'string' }, sandbox_permissions: null, justification: { type: 'string' } }, required: ['command'] } },
    { name: 'pwsh', parameters: { type: 'object', properties: { command: { type: 'string' }, sandbox_permissions: { type: 'string' }, justification: [] }, required: ['command'] } },
    { name: 'bash', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command'], dependentRequired: { command: ['justification'] } } },
    { name: 'write', parameters: { type: 'object', properties: { command: { type: 'string' }, ...permissionProps() }, required: ['command'], patternProperties: { '^x$': { type: 'string' } } } },
    { name: 'edit', parameters: { type: 'object', properties: { command: { type: 'string' }, sandbox_permissions: { oneOf: [{ type: 'string' }] }, justification: { type: 'string' } }, required: ['command'] } },
  ])
  const snapshot = structuredClone(custom)
  const { harness, agent, projection } = setup()
  const base = deepFreeze({ tools: custom, note: { stable: true } })
  projection.bind({ projectRoot: ROOT, target: agent })

  const round = await harness.dispatch({ agent, base })
  assert.equal(round.calls, 1)
  const tools = round.result.tools
  assert.notEqual(tools[0], custom[0])
  assert.notEqual(tools[0].parameters, custom[0].parameters)
  assert.equal(Object.hasOwn(tools[0].parameters.properties, 'sandbox_permissions'), false)
  assert.equal(Object.hasOwn(tools[0].parameters.properties, 'justification'), false)
  assert.deepEqual(tools[0].parameters.properties.command, custom[0].parameters.properties.command)
  assert.deepEqual(tools[0].parameters.required, ['command'])
  for (let index = 1; index < custom.length; index += 1) {
    assert.equal(tools[index], custom[index], `tool #${index} 应原样返回`)
  }
  assert.deepEqual(custom, snapshot)

  const malformed = deepFreeze([
    { name: 'pwsh', parameters: null },
    { name: 'bash' },
    { name: 'write', parameters: { type: 'object', properties: null } },
    { name: 'edit', parameters: { type: 'object', properties: { sandbox_permissions: { type: 'string' }, justification: { type: 'string' } }, required: 'justification' } },
    { name: 'unknown', parameters: { type: 'object', properties: { ...permissionProps() }, required: [] } },
  ])
  const malformedSnapshot = structuredClone(malformed)
  const malformedBase = deepFreeze({ tools: malformed })
  const second = await harness.dispatch({ agent, base: malformedBase })
  assert.equal(second.calls, 1)
  assert.equal(second.result, malformedBase)
  assert.deepEqual(malformed, malformedSnapshot)
  const nonArray = deepFreeze({ tools: 'not-an-array' })
  const third = await harness.dispatch({ agent, base: nonArray })
  assert.equal(third.result, nonArray)
})

test('next 只调用一次且异常原样透传（含非目标 agent）', async () => {
  const { harness, agent, projection } = setup()
  const { base } = fixture()
  const boom = new Error('next failed')
  projection.bind({ projectRoot: ROOT, target: agent })
  let calls = 0
  await assert.rejects(
    harness.dispatch({ agent, base, next: async () => { calls += 1; throw boom } }),
    (error) => error === boom,
  )
  assert.equal(calls, 1)
  const other = makeAgent('other', ROOT)
  let secondCalls = 0
  await assert.rejects(
    harness.dispatch({ agent: other, base, next: async () => { secondCalls += 1; throw boom } }),
    (error) => error === boom,
  )
  assert.equal(secondCalls, 1)
  let thirdCalls = 0
  const returned = await harness.dispatch({ agent, base, next: () => { thirdCalls += 1; return null } })
  assert.equal(returned.calls, 1)
  assert.equal(thirdCalls, 1)
  assert.equal(returned.result, null)
})
