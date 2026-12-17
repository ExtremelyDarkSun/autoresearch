// GENERATED-BY: portable migration test
// LAST-EDIT: 2026-12-15
// PURPOSE: 在提供 KAGGLE_DSH_SDK_ROOT 时，用宿主 system-prompt 与内存 sandboxPolicy 验证绑定/解绑、策略切换、非目标会话/根/工具保持原样；不写死盘符、不访问真实配置或会话。
// ORIGIN: kernel/hosts/dsh/plugins/kaggle-tool-view（自包含测试）
// CUMULATIVE-DELTA: 首版：SDK 根改为环境变量；给定根缺少文件时明确失败而不是静默跳过。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'
import { createProjection } from './index.mjs'

const ROOT = path.join(os.tmpdir(), 'kaggle-tool-view-sdk-fixture-root')
const SUBDIR = path.join(ROOT, 'subdir')
const SDK_FILES = [
  'vendor/cordis/lib/index.js',
  'packages/session/session-projection/lib/index.js',
  'packages/core/system-prompt/lib/index.js',
  'packages/sandbox/sandbox-policy/lib/index.js',
  'packages/core/session/lib/index.js',
]
const TARGET_NAMES = new Set(['pwsh', 'bash', 'write', 'edit'])

function fixtureTools() {
  const names = ['bash', 'edit', 'pwsh', 'read', 'write']
  return names.map((name) => ({
    name,
    description: `fixture ${name}`,
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        sandbox_permissions: { type: 'string' },
        justification: { type: 'string' },
      },
      required: ['command'],
    },
  }))
}

function hasPair(tool) {
  const properties = tool.parameters.properties
  return Object.hasOwn(properties, 'sandbox_permissions') && Object.hasOwn(properties, 'justification')
}

function assertTargetPairState(result, expected) {
  for (const tool of result.tools) {
    if (TARGET_NAMES.has(tool.name)) {
      assert.equal(hasPair(tool), expected, `${tool.name} 字段对状态不符`)
    }
  }
  assert.equal(hasPair(result.tools.find((tool) => tool.name === 'read')), true, 'read 必须保持原样')
}

test('真实 system-prompt 与内存 sandboxPolicy 下的开关与非目标行为', async (t) => {
  const sdkRoot = process.env.KAGGLE_DSH_SDK_ROOT || process.env.DSH_SDK_ROOT || ''
  if (!sdkRoot) {
    t.skip('未提供 KAGGLE_DSH_SDK_ROOT/DSH_SDK_ROOT，跳过真实 SDK 联动')
    return
  }
  const missing = SDK_FILES.filter((relative) => !fs.existsSync(path.join(sdkRoot, relative)))
  assert.deepEqual(missing, [], `指定的 SDK 根缺少文件: ${missing.join(', ')}`)

  const hostUrl = (relative) => pathToFileURL(path.join(sdkRoot, relative)).href
  const { Context } = await import(hostUrl('vendor/cordis/lib/index.js'))
  const Registry = (await import(hostUrl('packages/session/session-projection/lib/index.js'))).default
  const Prompt = (await import(hostUrl('packages/core/system-prompt/lib/index.js'))).default
  const policy = await import(hostUrl('packages/sandbox/sandbox-policy/lib/index.js'))
  const Policy = policy.default
  const { setSandboxMode } = policy
  const { Session, SessionId, SESSION_FORMAT_VERSION } = await import(hostUrl('packages/core/session/lib/index.js'))

  const ctx = new Context()
  const fibers = []
  for (const [service, options] of [[Registry, {}], [Prompt, {}], [Policy, { mode: 'read-only' }]]) {
    const fiber = ctx.plugin(service, options)
    await fiber.await()
    fibers.push(fiber)
  }

  const tools = fixtureTools()
  const originalTools = structuredClone(tools)
  ctx.systemPrompt.tools(() => ({ schemas: tools, knownNames: new Set(tools.map((tool) => tool.name)) }))

  function makeAgent(name, cwd) {
    const id = SessionId(name)
    const session = Session.create(id, undefined, { id, version: SESSION_FORMAT_VERSION, createdAt: 0, isSeeded: false, cwd })
    return { session }
  }

  const agentA = makeAgent('fixture-a', ROOT)
  const agentB = makeAgent('fixture-b', ROOT)
  const agentC = makeAgent('fixture-c', SUBDIR)
  for (const agent of [agentA, agentB, agentC]) setSandboxMode(agent.session, 'danger-full-access')
  const offAgents = ctx.provide('agents', { roots: () => [agentA, agentB, agentC] })

  const before = await ctx.systemPrompt.assemble({ agent: agentA })
  assertTargetPairState(before, true)

  const projection = createProjection(ctx)
  const off = projection.bind({ projectRoot: ROOT, target: agentA })
  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentA }), false)

  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentB }), true)
  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentC }), true)

  setSandboxMode(agentA.session, 'read-only')
  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentA }), true)
  setSandboxMode(agentA.session, 'danger-full-access')
  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentA }), false)

  assert.equal(off(), true)
  assertTargetPairState(await ctx.systemPrompt.assemble({ agent: agentA }), true)
  assert.deepEqual(tools, originalTools)

  offAgents?.()
  for (const fiber of fibers.reverse()) await fiber.dispose()
  for (const key of ['sandboxPolicy', 'systemPrompt', 'sessionProjections']) {
    assert.equal(ctx.get(key), undefined)
  }
})
