// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:08 +08:00)
// LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 17:44 +08:00)
// PURPOSE: host.mjs 的离线 mock 回归测试。不解析官方 @deepseek-ai/*、不建真实子会话、不调模型：
//          官方行为（agents.create / setup / run 合同 / 事件词表）全部用最小假件模拟，
//          只验证本插件自己的判断——白名单求交（read 必须可用）、PTC 呈现模式断言、read-only 事件、
//          取消/超时/释放、observedLines 行级证据提取（跳号 / 旧正文 / 截断均实测）。
// ORIGIN: host.mjs；官方合同出处见 host.mjs 头部（dsh-subagent-in-process-driver:104-238、
//         dsh-subagent/src/index.ts:559-589、dsh-tools/src/index.ts:1097-1124、
//         dsh-tool-fs/src/read.ts:81-84,124-133、read-render.ts:69-71,192-203）。
//         跑法：node host.test.mjs
//         可选 live 解析探针（只做 createRequire + import 检查，不建会话、不调模型）：
//         DSH_STATUS_REVIEW_LIVE_RESOLVE=1 node host.test.mjs
// CUMULATIVE-DELTA: 四版。补有限等待断言（8b）：预取消不 spawn 且 reason=aborted；start 永不 settle/迟到 reject
//                   不得 unhandled；迟到 fulfill 必须 dispose 收尾；result 永不 settle → 超时且释放有限；dispose
//                   永不 settle → SCRIBE_DISPOSE_FAILED/dispose=timeout；全部在小 grace 内返回、不返回成功。
//                   三版。补 PTC 呈现模式断言（run_code 可见即拒，且不得先 restrict）。
//                   二版。在首版断言组上补：read 缺失必须拒、observedLines 的
//                   跳号（[1,3,7] 不补 2）/旧正文（原文逐行保留含空白）/截断（content 兜底丢弃、meta 原样保留）、
//                   sandboxMode 非 read-only 必须抛 SCRIBE_NOT_READONLY、runScribe 返回的
//                   sandboxMode/tools 验收字段。

import assert from 'node:assert/strict'
import path from 'node:path'

import {
  DEFAULT_PROVIDER_NAME,
  READ_ONLY_TOOLS,
  ScribeError,
  collectReadObservations,
  loadHostSdk,
  registerReadonlyScribeProvider,
  runScribe,
} from './host.mjs'

/* ------------------------------------------------------------------ *
 * 假件：官方行为的替身
 * ------------------------------------------------------------------ */

/** 官方 dsh-subagent / dsh-agent / dsh-llm / dsh-sandbox-policy 的最小替身。 */
const mockSdk = {
  subagent: {
    assertSubagentMaxDepth(value) {
      if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
        throw new Error(`bad maxDepth ${String(value)}`)
      }
    },
    resolveChildDepth(parent, maxDepth) {
      const depth = (parent.session.header.delegationDepth ?? 0) + 1
      if (maxDepth !== undefined && depth > maxDepth) throw new Error(`depth ${depth} > maxDepth ${maxDepth}`)
      return depth
    },
    childSessionMeta(parent, depth, isSeeded) {
      return {
        cwd: parent.session.header.cwd,
        parentSession: parent.session.id,
        isSeeded,
        origin: 'subagent',
        delegationDepth: depth,
      }
    },
    applyChildComposition(childCtx, parent, composition) {
      childCtx.composedFrom = parent.id
      if (composition?.persona !== undefined) childCtx.persona = composition.persona
    },
    resolveChildAgentOptions(parent, requested, depth) {
      return { ...parent.options, ...(requested ?? {}), subagentDepth: depth }
    },
    finalAssistantOutput(events) {
      let output
      for (const event of events) {
        if (event.type === 'assistant/message'
          && Array.isArray(event.data?.message?.content)
          && event.data.message.content.length > 0) {
          output = event.data.message.content
        }
      }
      return output
    },
  },
  agent: {
    foldConsumedWork(events) {
      let end
      for (const event of events) if (event.type === 'turn/end') end = event
      return { end }
    },
  },
  llm: {
    createUserMessage({ content, source }) {
      return { role: 'user', content, source, id: 'mock-user-message' }
    },
  },
  sandboxPolicy: {
    setSandboxMode(session, mode) {
      session.append('sandbox/mode', { mode })
    },
  },
  // 官方 dsh-scope：setup 的 ctx 用它确认真实作用域（生产里 createScope(loopCtx, agent) 的 key 就是 Agent）。
  scope: {
    scopeOf(ctx) {
      return ctx?.__scope
    },
  },
}

/**
 * 造一个假父 Agent：ctx.agents.create 按官方顺序执行 setup 再发布，并记录创建参数。
 * @param {{ visibleTools?: string[], script?: (child: object) => void,
 *   whenIdle?: (child: object) => Promise<void>, scopedSchemasThrows?: boolean,
 *   scopeOverride?: object | null, cwd?: string, options?: object }} [config]
 */
function makeParent(config = {}) {
  const {
    visibleTools = ['read', 'glob', 'grep', 'pwsh', 'web', 'write', 'edit', 'subagent', 'goal'],
    script,
    whenIdle,
    scopedSchemasThrows = false,
    scopeOverride,
    cwd = 'C:/work/status-review',
    options = { provider: 'deepseek-official', model: 'deepseek-flash' },
  } = config
  const parentEvents = []
  const created = []
  const childCtxs = []
  const parent = {
    id: 'session-parent',
    options,
    created,
    childCtxs,
    session: {
      id: 'session-parent',
      header: { id: 'session-parent', cwd, delegationDepth: 0 },
      appended: parentEvents,
      ownEvents: () => parentEvents,
    },
    ctx: {
      agents: {
        async create(createOptions) {
          created.push(createOptions)
          const childEvents = []
          const child = {
            id: createOptions.sessionId,
            options: createOptions.agentOptions,
            session: {
              id: createOptions.sessionId,
              header: {
                id: createOptions.sessionId,
                cwd: createOptions.meta?.cwd,
                parentSession: createOptions.meta?.parentSession,
                origin: createOptions.meta?.origin,
                delegationDepth: createOptions.meta?.delegationDepth,
              },
              appended: childEvents,
              ownEvents: () => childEvents,
              append(type, data) {
                childEvents.push({ type, data })
              },
            },
            cancel(cause) {
              child.cancelled = cause
            },
            followup(message) {
              child.prompt = message
              if (script !== undefined) script(child)
            },
            async whenIdle() {
              if (whenIdle !== undefined) await whenIdle(child)
            },
            status: 'idle',
          }
          const restrictions = []
          const childCtx = {
            restrictions,
            composedFrom: undefined,
            persona: undefined,
            // 生产里 setup 的 ctx 就是 createScope(loopCtx, agent) 的 ctx，scope key 是 Agent 本身。
            __scope: scopeOverride === undefined ? child : scopeOverride,
            tools: {
              schemas(scope) {
                if (scopedSchemasThrows && scope !== undefined) throw new Error('scoped schema enumeration boom')
                return visibleTools.map(name => ({ name }))
              },
              restrict(filter) {
                const unknown = (filter.allow ?? []).filter(name => !visibleTools.includes(name))
                if (unknown.length > 0) {
                  throw new Error(`tools.restrict() names unknown global tools ${unknown.join(', ')}`)
                }
                restrictions.push(filter)
                return () => {}
              },
            },
            on() {},
          }
          childCtxs.push(childCtx)
          if (typeof createOptions.setup === 'function') await createOptions.setup(childCtx, child)
          child.handleDisposals = 0
          return {
            agent: child,
            async dispose() {
              child.handleDisposals += 1
              child.disposed = true
            },
          }
        },
      },
    },
  }
  return parent
}

/**
 * 造一个假 ctx.subagents：登记 provider、按官方顺序校验能力、模拟 catalog 发布。
 * ctx.tools.schemas(agent) 供 runScribe 的 tools 验收诊断（默认等于受限后的三个只读工具）。
 * @param {{ childVisibleTools?: string[] }} [config]
 */
function makeCtx(config = {}) {
  const { childVisibleTools = ['read', 'glob', 'grep'] } = config
  const providers = new Map()
  const starts = []
  const ctx = {
    providers,
    starts,
    tools: {
      schemas(agent) {
        return childVisibleTools.map(name => ({ name, agent: agent?.id }))
      },
    },
    subagents: {
      registerProvider(provider) {
        if (providers.has(provider.name)) throw new Error(`duplicate provider ${provider.name}`)
        providers.set(provider.name, provider)
        return () => providers.delete(provider.name)
      },
      async start(name, request) {
        const provider = providers.get(name)
        if (provider === undefined) throw new Error(`no subagent provider registered for "${name}"`)
        const needs = [
          ['agentOptions', 'agentOptions'],
          ['outputSchema', 'outputSchema'],
          ['maxDepth', 'depthLimit'],
          ['toolFilter', 'toolFilter'],
          ['persona', 'persona'],
        ]
        for (const [field, capability] of needs) {
          if (request[field] !== undefined && provider.capabilities[capability] !== true) {
            throw new Error(`subagent provider "${name}" does not support the "${capability}" capability`)
          }
        }
        starts.push({ name, request })
        const run = await provider.start({
          ...request,
          descriptor: { version: 1, mode: 'one-shot', provider: name },
        })
        // 服务在 provider 返回后追加父会话目录（catalog 可见性由服务负责，不由 provider 写）。
        request.parent.session.appended.push({
          type: 'subagent/catalog',
          data: { childId: run.id, mode: 'one-shot' },
        })
        return run
      },
    },
  }
  return ctx
}

/** 造一个只回固定 run 的假 ctx（用于 runScribe 的超时/取消/无 session/释放失败分支）。 */
function makeScriptedCtx(makeRun) {
  const requests = []
  return {
    requests,
    subagents: {
      registerProvider() {
        throw new Error('not used')
      },
      async start(name, request) {
        requests.push({ name, request })
        return makeRun(request)
      },
    },
  }
}

/** 一条 read 调用的 tool/call 事件。 */
function readCall(callId, args) {
  return { type: 'tool/call', data: { callId, name: 'read', arguments: JSON.stringify(args) } }
}

/** 一条 tool/result 事件。 */
function toolResult(callId, { content = [], meta, isError = false } = {}) {
  return {
    type: 'tool/result',
    data: {
      message: { toolCallId: callId, content, ...(isError ? { isError: true } : {}) },
      ...(meta === undefined ? {} : { meta }),
    },
  }
}

/** 一次正常完成的脚本：assistant 文本 + turn/end(completed)。 */
function completedScript(text, extraEvents = []) {
  return child => {
    child.session.appended.push(...extraEvents)
    child.session.append('assistant/message', { message: { role: 'assistant', content: [{ type: 'text', text }] } })
    child.session.append('turn/end', { reason: { kind: 'completed' } })
  }
}

/* ------------------------------------------------------------------ *
 * 1. 注册形状
 * ------------------------------------------------------------------ */

{
  const ctx = makeCtx()
  const registered = registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  assert.equal(registered.name, DEFAULT_PROVIDER_NAME)
  assert.equal(ctx.providers.get(DEFAULT_PROVIDER_NAME), registered.provider)
  assert.equal(registered.provider.inheritsParentContext, false, 'scribe 必须独立 spawn，不继承父记录')
  assert.deepEqual(registered.provider.capabilities, {
    agentOptions: true,
    outputSchema: false,
    depthLimit: true,
    toolFilter: true,
    persona: true,
  })
  registered.dispose()
  assert.equal(ctx.providers.has(DEFAULT_PROVIDER_NAME), false, 'dispose 必须注销 provider')
  assert.throws(() => registerReadonlyScribeProvider({}, { sdk: mockSdk }), /ctx\.subagents/)
}

{
  const ctx = makeCtx()
  const registered = registerReadonlyScribeProvider(ctx, { name: 'custom-scribe', sdk: mockSdk })
  assert.equal(registered.name, 'custom-scribe')
  assert.equal(ctx.providers.has('custom-scribe'), true)
}

/* ------------------------------------------------------------------ *
 * 2. 正常 start：只读 + 白名单求交 + 结果 + 释放 + catalog
 * ------------------------------------------------------------------ */

{
  const parent = makeParent({ script: completedScript('已完成复核') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  const run = await ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
    label: 'status-review-scribe',
    prompt: [{ type: 'text', text: '复核任务' }],
    parent,
    signal: new AbortController().signal,
  })

  const createOptions = parent.created.at(-1)
  assert.equal(createOptions.meta.parentSession, 'session-parent', '子会话必须挂在真实父会话下')
  assert.equal(createOptions.meta.origin, 'subagent')
  assert.equal(createOptions.meta.delegationDepth, 1)
  assert.equal(createOptions.meta.isSeeded, false, '独立 spawn：不种父记录')
  assert.equal(createOptions.seed, undefined, '不得传 seed')
  assert.equal(createOptions.agentOptions.model, 'deepseek-flash', 'route 复用父选项')

  const childCtx = parent.childCtxs.at(-1)
  assert.equal(childCtx.composedFrom, 'session-parent', '必须先并入父预设组合')
  assert.deepEqual(childCtx.restrictions, [{ allow: ['read', 'glob', 'grep'] }], '白名单求交结果')

  const child = run.localAgent
  assert.deepEqual(
    child.session.appended.filter(event => event.type === 'sandbox/mode').map(event => event.data.mode),
    ['read-only'],
    '子会话必须以 read-only 开始',
  )
  assert.deepEqual(
    child.session.appended.map(event => event.type),
    ['sandbox/mode', 'assistant/message', 'turn/end'],
    '发布前写 sandbox/mode，随后才是子自己的一轮',
  )
  assert.deepEqual(child.prompt.content, [{ type: 'text', text: '复核任务' }])

  const result = await run.result
  assert.equal(result.stopReason, 'completed')
  assert.deepEqual(result.output, [{ type: 'text', text: '已完成复核' }])
  assert.equal(run.id, child.id)

  await run.dispose()
  await run.dispose()
  assert.equal(child.handleDisposals, 2, 'dispose 幂等，每次都走句柄释放')

  // catalog 由服务写：父会话里能看到这个 one-shot 子会话。
  const catalog = parent.session.appended.filter(event => event.type === 'subagent/catalog')
  assert.equal(catalog.length, 1)
  assert.equal(catalog[0].data.childId, run.id)
  assert.equal(catalog[0].data.mode, 'one-shot')
}

/* ------------------------------------------------------------------ *
 * 3. 白名单求交：read 必须可用、缺工具、调用方收窄、调用方 deny
 * ------------------------------------------------------------------ */

{
  // 子会话没有 grep → 只放 read/glob；不放开缺的工具，也不因此放开其它工具。
  const parent = makeParent({ visibleTools: ['read', 'glob', 'pwsh', 'write'], script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
    prompt: [{ type: 'text', text: 'x' }],
    parent,
    signal: new AbortController().signal,
  })
  assert.deepEqual(parent.childCtxs.at(-1).restrictions, [{ allow: ['read', 'glob'] }])
}

{
  // 只有 glob/grep（没有 read）：起得来但读不到证据，必须直接拒。
  const parent = makeParent({ visibleTools: ['glob', 'grep', 'pwsh'], script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /必须能读/,
  )
}

{
  // PTC 呈现：run_code 传输可见 ⇒ 白名单挡不住它，必须在 restrict 之前拒绝启动。
  const parent = makeParent({ visibleTools: ['read', 'glob', 'grep', 'run_code'], script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /呈现模式不是 native/,
  )
  assert.deepEqual(parent.childCtxs.at(-1)?.restrictions ?? [], [], '非 native 时不能先 restrict 再起会话')
}

{
  // scoped 枚举抛错时绝不允许退回全局视图（全局有 read 也不行）；runScribe 路径同样必须拒。
  const parent = makeParent({ scopedSchemasThrows: true, script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /scoped schema enumeration boom/,
  )
  // 同一条 ctx（已注册 provider）再走 runScribe，验证封装路径也不回退全局视图。
  await assert.rejects(runScribe(ctx, { parent, prompt: 'x' }), /scoped schema enumeration boom/)
}

{
  // scope 标记缺失（null/undefined）不得猜全局视图。
  const parent = makeParent({ scopeOverride: null, script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /没有 scope 标记/,
  )
}

{
  // scope 不是该 Agent 本身 ⇒ 无法保证枚举到模型所见工具，fail closed。
  const parent = makeParent({ scopeOverride: { notTheAgent: true }, script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /不是该 Agent/,
  )
}

{
  // 一个只读工具都不可见 → 同样拒（失败即抛，绝不放开）。
  const parent = makeParent({ visibleTools: ['pwsh', 'write', 'edit'], script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
    }),
    /必须能读/,
  )
}

{
  // 调用方 toolFilter 只能更窄：allow 取交、deny 再减。
  const parent = makeParent({ script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
    prompt: [{ type: 'text', text: 'x' }],
    parent,
    signal: new AbortController().signal,
    toolFilter: { allow: ['read', 'glob', 'pwsh'], deny: ['glob'] },
  })
  assert.deepEqual(parent.childCtxs.at(-1).restrictions, [{ allow: ['read'] }], 'allow 取交后再减 deny')
}

{
  // 调用方 deny 掉 read → 拒。
  const parent = makeParent({ script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
      toolFilter: { deny: ['read'] },
    }),
    /必须能读/,
  )
}

{
  // 被调用方收窄到空 → 拒。
  const parent = makeParent({ script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
      toolFilter: { allow: ['pwsh', 'write'] },
    }),
    /必须能读/,
  )
}

/* ------------------------------------------------------------------ *
 * 4. 能力位与取消
 * ------------------------------------------------------------------ */

{
  const parent = makeParent({ script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
      outputSchema: { type: 'object', properties: {}, additionalProperties: false },
    }),
    /outputSchema/,
  )
  // 绕过服务直接调 provider.start：provider 自己也必须挡。
  await assert.rejects(
    registerReadonlyScribeProvider(makeCtx(), { sdk: mockSdk }).provider.start({
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: new AbortController().signal,
      outputSchema: { type: 'object', properties: {}, additionalProperties: false },
    }),
    /不支持 outputSchema/,
  )
}

{
  // 启动前信号已取消 → 直接拒，不建子会话。
  const parent = makeParent({ script: completedScript('ok') })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  const aborted = new AbortController()
  aborted.abort()
  await assert.rejects(
    ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
      prompt: [{ type: 'text', text: 'x' }],
      parent,
      signal: aborted.signal,
    }),
    /发布前已取消/,
  )
  assert.equal(parent.created.length, 0)
}

{
  // 运行中取消：子 Agent 收到 {kind:'parent'}，终态口径是 aborted。
  const parent = makeParent({
    whenIdle: child => new Promise(resolve => {
      child.finish = () => {
        child.session.append('turn/end', { reason: { kind: 'aborted' } })
        resolve()
      }
    }),
  })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  const controller = new AbortController()
  const run = await ctx.subagents.start(DEFAULT_PROVIDER_NAME, {
    prompt: [{ type: 'text', text: 'x' }],
    parent,
    signal: controller.signal,
  })
  controller.abort()
  assert.deepEqual(run.localAgent.cancelled, { kind: 'parent' }, '取消必须转成子 Agent 的 parent 取消')
  run.localAgent.finish()
  const result = await run.result
  assert.equal(result.stopReason, 'aborted')
  await run.dispose()
}

/* ------------------------------------------------------------------ *
 * 5. runScribe：成功路径 + sandboxMode/tools 验收 + readObservations
 * ------------------------------------------------------------------ */

{
  const parent = makeParent({
    script: child => {
      child.session.appended.push(
        readCall('c1', { file_path: 'evidence/STATUS.md', offset: 1, limit: 40 }),
        toolResult('c1', {
          meta: {
            path: 'evidence/STATUS.md',
            offset: 1,
            totalLines: 120,
            lines: [{ number: 1, text: 'a' }, { number: 40, text: 'b' }],
          },
        }),
        readCall('c2', { file_path: 'evidence/PLAN.md', offset: 5, limit: 10 }),
        // 没有 meta：退回归一化正文里的行号
        toolResult('c2', {
          content: [{ type: 'text', text: '<path>evidence/PLAN.md</path>\n<content>\n5: x\n6: y\n\n(Showing lines 5-6 of 9)\n</content>' }],
        }),
        readCall('c3', { file_path: 'evidence/MISSING.md' }),
        toolResult('c3', { content: [{ type: 'text', text: 'file not found' }], isError: true }),
        readCall('c4', { file_path: 'evidence/UNFINISHED.md' }),
      )
      child.session.append('assistant/message', {
        message: { role: 'assistant', content: [{ type: 'text', text: '证据已读' }] },
      })
      child.session.append('turn/end', { reason: { kind: 'completed' } })
    },
  })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  const scribe = await runScribe(ctx, {
    parent,
    prompt: '读 evidence_paths 并给出复核结论',
    timeoutMs: 5_000,
    agentOptions: { provider: 'deepseek-official', model: 'deepseek-flash' },
  })

  assert.equal(scribe.stopReason, 'completed')
  assert.equal(scribe.output, '证据已读')
  assert.equal(scribe.sessionId, parent.created.at(-1).sessionId)
  assert.equal(typeof scribe.session?.ownEvents, 'function', 'session 引用留给主 index 自查')
  assert.equal(scribe.sandboxMode, 'read-only', '验收：实际生效的沙箱模式')
  assert.deepEqual(scribe.tools, ['glob', 'grep', 'read'], '验收：子 Agent 真正可见的工具')
  assert.equal(ctx.starts.at(-1).name, DEFAULT_PROVIDER_NAME)
  assert.deepEqual(ctx.starts.at(-1).request.agentOptions, {
    provider: 'deepseek-official',
    model: 'deepseek-flash',
  })
  assert.equal(ctx.starts.at(-1).request.label, 'status-review-scribe')

  assert.deepEqual(scribe.readObservations, [
    {
      callId: 'c1',
      filePath: 'evidence/STATUS.md',
      startLine: 1,
      endLine: 40,
      totalLines: 120,
      observedLines: [{ number: 1, text: 'a' }, { number: 40, text: 'b' }],
      isError: false,
      resultRecorded: true,
      derivedFrom: 'meta',
    },
    {
      callId: 'c2',
      filePath: 'evidence/PLAN.md',
      startLine: 5,
      endLine: 6,
      totalLines: null,
      observedLines: [{ number: 5, text: 'x' }, { number: 6, text: 'y' }],
      isError: false,
      resultRecorded: true,
      derivedFrom: 'content',
    },
    {
      callId: 'c3',
      filePath: 'evidence/MISSING.md',
      startLine: null,
      endLine: null,
      totalLines: null,
      observedLines: [],
      isError: true,
      resultRecorded: true,
      derivedFrom: 'args',
    },
    {
      callId: 'c4',
      filePath: 'evidence/UNFINISHED.md',
      startLine: null,
      endLine: null,
      totalLines: null,
      observedLines: [],
      isError: true,
      resultRecorded: false,
      derivedFrom: 'none',
    },
  ])
}

/* ------------------------------------------------------------------ *
 * 6. observedLines 专项：跳号 / 旧正文（含空白）/ 截断 / 坏 meta
 * ------------------------------------------------------------------ */

{
  // 跳号：窗口里只有 1、3、7 行 → 只报这三行，绝不把 2/4/5/6 补成「读过」。
  const [obs] = collectReadObservations({
    ownEvents: () => [
      readCall('g1', { file_path: 'evidence/GAP.md' }),
      toolResult('g1', {
        meta: {
          path: 'evidence/GAP.md',
          offset: 1,
          totalLines: 20,
          lines: [{ number: 1, text: 'one' }, { number: 3, text: 'three' }, { number: 7, text: 'seven' }],
        },
      }),
    ],
  })
  assert.deepEqual(obs.observedLines.map(line => line.number), [1, 3, 7])
  assert.equal(obs.startLine, 1)
  assert.equal(obs.endLine, 7)
  assert.equal(obs.observedLines.some(line => line.number === 2), false, '缺页行不能被补齐')
  assert.equal(obs.derivedFrom, 'meta')
}

{
  // 旧正文 + 空白保留：content 兜底逐行保留原文（含前导/尾随空白），由主 core 去和当前全文比对。
  const [obs] = collectReadObservations({
    ownEvents: () => [
      readCall('old1', { file_path: 'evidence/STALE.md' }),
      toolResult('old1', {
        content: [{
          type: 'text',
          text: '<path>evidence/STALE.md</path>\n<type>file</type>\n<content>\n2:   旧正文保留空白  \n3: 普通行\n\n(Showing lines 2-3 of 9)\n</content>',
        }],
      }),
    ],
  })
  assert.deepEqual(obs.observedLines, [
    { number: 2, text: '  旧正文保留空白  ' },
    { number: 3, text: '普通行' },
  ])
  assert.equal(obs.derivedFrom, 'content')
  assert.equal(obs.totalLines, null, 'content 兜底拿不到精确总行数')
}

{
  // 截断：content 里被 read 工具截断的单行无法与全文精确比对 → 丢弃，其余行照留。
  const truncated = `${'长'.repeat(10)}... (line truncated to 2000 chars)`
  const [obs] = collectReadObservations({
    ownEvents: () => [
      readCall('t1', { file_path: 'evidence/LONG.md' }),
      toolResult('t1', {
        content: [{
          type: 'text',
          text: `<path>evidence/LONG.md</path>\n<content>\n3: 正常行\n4: ${truncated}\n5: 尾行\n\n(End of file - total 5 lines)\n</content>`,
        }],
      }),
    ],
  })
  assert.deepEqual(obs.observedLines, [{ number: 3, text: '正常行' }, { number: 5, text: '尾行' }])
  assert.equal(obs.observedLines.some(line => line.number === 4), false, '截断行不能算读过')
}

{
  // meta 是工具产出的权威窗口：即使某行带截断后缀也原样保留（原文由工具负责），
  // 是否与当前全文匹配由主 core 逐行比对决定。
  const truncated = 'xxxx... (line truncated to 2000 chars)'
  const [obs] = collectReadObservations({
    ownEvents: () => [
      readCall('t2', { file_path: 'evidence/LONG.md' }),
      toolResult('t2', {
        meta: { path: 'evidence/LONG.md', offset: 4, totalLines: 9, lines: [{ number: 4, text: truncated }] },
      }),
    ],
  })
  assert.deepEqual(obs.observedLines, [{ number: 4, text: truncated }])
  assert.equal(obs.derivedFrom, 'meta')
}

{
  // meta.lines 类型不严格（行号是字符串 / text 缺失 / 行号 0）→ 坏项跳过；
  // 一行都留不下且 content 也没有 → observedLines: []（不编造）。
  const [obs] = collectReadObservations({
    ownEvents: () => [
      readCall('bad1', { file_path: 'evidence/BAD.md', offset: 9 }),
      toolResult('bad1', {
        meta: {
          path: 'evidence/BAD.md',
          offset: 9,
          totalLines: 10,
          lines: [{ number: '9', text: 'str-number' }, { number: 10 }, { number: 0, text: 'zero' }],
        },
      }),
    ],
  })
  assert.deepEqual(obs.observedLines, [])
  assert.equal(obs.startLine, null, '没有真实行就不给起点')
  assert.equal(obs.endLine, null)
  assert.equal(obs.totalLines, 10, '窗口元数据仍可给出精确总行数')
}

/* ------------------------------------------------------------------ *
 * 7. runScribe：失败一律抛，不把失败当 pass
 * ------------------------------------------------------------------ */

{
  const parent = makeParent({
    script: child => child.session.append('turn/end', { reason: { kind: 'max-tokens' } }),
  })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(runScribe(ctx, { parent, prompt: 'x' }), error => {
    assert.equal(error instanceof ScribeError, true)
    assert.equal(error.code, 'SCRIBE_NOT_COMPLETED')
    assert.equal(error.stopReason, 'max-tokens')
    assert.equal(typeof error.sessionId, 'string')
    assert.deepEqual(error.readObservations, [])
    return true
  })
}

{
  const parent = makeParent({
    script: child => child.session.append('turn/end', { reason: { kind: 'aborted' } }),
  })
  const ctx = makeCtx()
  registerReadonlyScribeProvider(ctx, { sdk: mockSdk })
  await assert.rejects(runScribe(ctx, { parent, prompt: 'x' }), error => error.code === 'SCRIBE_NOT_COMPLETED')
}

{
  // 参数错误直接抛，且不触碰 provider。
  const ctx = makeScriptedCtx(() => {
    throw new Error('must not start')
  })
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: '   ' }), error => error.code === 'SCRIBE_EMPTY_PROMPT')
  await assert.rejects(runScribe(ctx, { prompt: 'x' }), error => error.code === 'SCRIBE_NO_PARENT')
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x', timeoutMs: -1 }), error => error.code === 'SCRIBE_BAD_TIMEOUT')
  assert.equal(ctx.requests.length, 0)
}

{
  // provider 没暴露本地子 Agent → 无法核对证据，必须报错。
  const ctx = makeScriptedCtx(() => ({
    id: 'session-remote',
    localAgent: undefined,
    result: Promise.resolve({ output: [], stopReason: 'completed' }),
    dispose: async () => {},
  }))
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x' }), error => error.code === 'SCRIBE_NO_SESSION')
}

{
  // 子会话实际沙箱不是 read-only → 结果不作数。
  const events = [{ type: 'sandbox/mode', data: { mode: 'workspace-write' } }]
  const ctx = makeScriptedCtx(() => ({
    id: 'session-writable',
    localAgent: { id: 'session-writable', session: { ownEvents: () => events } },
    result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
    dispose: async () => {},
  }))
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x' }), error => {
    assert.equal(error.code, 'SCRIBE_NOT_READONLY')
    assert.match(error.message, /workspace-write/)
    return true
  })
}

/* ------------------------------------------------------------------ *
 * 8. runScribe：超时与外部取消
 * ------------------------------------------------------------------ */

{
  const ctx = makeScriptedCtx(request => ({
    id: 'session-timeout',
    localAgent: { id: 'session-timeout', session: { ownEvents: () => [] } },
    result: new Promise(resolve => {
      request.signal.addEventListener('abort', () => resolve({ output: [], stopReason: 'aborted' }), { once: true })
    }),
    dispose: async () => {},
  }))
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x', timeoutMs: 20 }), error => {
    assert.equal(error.code, 'SCRIBE_TIMEOUT')
    assert.equal(error.reason, 'timeout')
    assert.equal(error.sessionId, 'session-timeout')
    // 没等到 result 就不能替它编 stopReason；错误文本也只说「未完成 + 已发取消信号」。
    assert.equal(error.stopReason, undefined)
    assert.match(error.message, /不保证后台任务已真正停止/)
    return true
  })
}

{
  const controller = new AbortController()
  const ctx = makeScriptedCtx(request => ({
    id: 'session-abort',
    localAgent: { id: 'session-abort', session: { ownEvents: () => [] } },
    result: new Promise(resolve => {
      request.signal.addEventListener('abort', () => resolve({ output: [], stopReason: 'aborted' }), { once: true })
    }),
    dispose: async () => {},
  }))
  setTimeout(() => controller.abort(), 10)
  await assert.rejects(
    runScribe(ctx, { parent: {}, prompt: 'x', signal: controller.signal }),
    error => error.code === 'SCRIBE_ABORTED' && error.reason === 'aborted' && /不保证后台任务已真正停止/.test(error.message),
  )
}

/* ------------------------------------------------------------------ *
 * 8b. runScribe：有限等待（start/result/dispose 永不 settle 都不许挂死）
 * ------------------------------------------------------------------ */

const sleepMs = ms => new Promise(resolve => setTimeout(resolve, ms))

{
  // 预取消：直接拒，不 spawn。
  const controller = new AbortController(); controller.abort()
  let starts = 0
  const ctx = {
    subagents: {
      registerProvider() { throw new Error('not used') },
      async start() { starts += 1; return new Promise(() => {}) },
    },
  }
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x', signal: controller.signal }), error => {
    assert.equal(error.code, 'SCRIBE_ABORTED')
    assert.equal(error.reason, 'aborted', '预取消要带 reason=aborted（不伪造 stopReason）')
    return true
  })
  assert.equal(starts, 0, '预取消不得调用 start')
}

{
  // start 永不 settle（随后迟到 reject）：小 grace 内超时返回，迟到 reject 不得变 unhandled。
  const seen = []
  const listener = reason => seen.push(reason)
  process.on('unhandledRejection', listener)
  let starts = 0
  const ctx = {
    subagents: {
      registerProvider() { throw new Error('not used') },
      start() {
        starts += 1
        return new Promise((_resolve, reject) => setTimeout(() => reject(new Error('late start rejection')), 80))
      },
    },
  }
  const began = Date.now()
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x', timeoutMs: 20, disposeGraceMs: 40 }), error => error.code === 'SCRIBE_TIMEOUT')
  const elapsed = Date.now() - began
  await sleepMs(180)
  process.off('unhandledRejection', listener)
  assert.equal(starts, 1)
  assert.ok(elapsed < 1000, `超时必须在小 grace 内返回，实际 ${elapsed}ms`)
  assert.deepEqual(seen, [], '迟到 start 的 reject 不能变成 unhandledRejection')
}

{
  // start 迟到 fulfill：必须登记 dispose（不 await），且调用方拿到的是超时失败、不是成功。
  let lateDisposed = 0
  const ctx = {
    subagents: {
      registerProvider() { throw new Error('not used') },
      start() {
        return new Promise(resolve => setTimeout(() => resolve({
          id: 'late-session',
          localAgent: { session: { ownEvents: () => [] } },
          result: new Promise(() => {}),
          dispose: async () => { lateDisposed += 1 },
        }), 80))
      },
    },
  }
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x', timeoutMs: 20, disposeGraceMs: 40 }), error => error.code === 'SCRIBE_TIMEOUT')
  await sleepMs(220)
  assert.ok(lateDisposed >= 1, '迟到的 start 必须被 dispose 收尾')
}

{
  // result 永不 settle（随后迟到 reject）：超时返回，dispose 被调用，迟到 reject 不得 unhandled。
  const seen = []
  const listener = reason => seen.push(reason)
  process.on('unhandledRejection', listener)
  let disposed = 0
  const ctx = makeScriptedCtx(() => ({
    id: 'hang-result',
    localAgent: { id: 'hang-result', session: { ownEvents: () => [] } },
    result: new Promise((_resolve, reject) => setTimeout(() => reject(new Error('late result rejection')), 100)),
    dispose: async () => { disposed += 1 },
  }))
  const began = Date.now()
  await assert.rejects(
    runScribe(ctx, { parent: {}, prompt: 'x', timeoutMs: 20, disposeGraceMs: 40 }),
    error => error.code === 'SCRIBE_TIMEOUT' && /不保证后台任务已真正停止/.test(error.message),
  )
  const elapsed = Date.now() - began
  await sleepMs(220)
  process.off('unhandledRejection', listener)
  assert.ok(elapsed < 1000, `超时必须在小 grace 内返回，实际 ${elapsed}ms`)
  assert.ok(disposed >= 1, '悬挂 result 时仍要尝试释放')
  assert.deepEqual(seen, [], '迟到 result 的 reject 不能变成 unhandledRejection')
}

{
  // dispose 永不 settle：小 grace 内报 DISPOSE_FAILED（不假装已停），绝不返回成功。
  let disposals = 0
  const ctx = makeScriptedCtx(() => ({
    id: 'hang-dispose',
    localAgent: { id: 'hang-dispose', session: { ownEvents: () => [] } },
    result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
    dispose: () => { disposals += 1; return new Promise(() => {}) },
  }))
  const began = Date.now()
  await assert.rejects(
    runScribe(ctx, { parent: {}, prompt: 'x', disposeGraceMs: 40 }),
    error => error.code === 'SCRIBE_DISPOSE_FAILED' && error.dispose === 'timeout',
  )
  const elapsed = Date.now() - began
  assert.ok(elapsed < 1000, `dispose 宽限必须有限，实际 ${elapsed}ms`)
  assert.equal(disposals, 1)
}

/* ------------------------------------------------------------------ *
 * 9. runScribe：释放失败也要报
 * ------------------------------------------------------------------ */

{
  const ctx = makeScriptedCtx(() => ({
    id: 'session-dispose-fail',
    localAgent: { id: 'session-dispose-fail', session: { ownEvents: () => [] } },
    result: Promise.resolve({ output: [{ type: 'text', text: 'ok' }], stopReason: 'completed' }),
    dispose: async () => {
      throw new Error('handle dispose exploded')
    },
  }))
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x' }), error => {
    assert.equal(error.code, 'SCRIBE_DISPOSE_FAILED')
    assert.equal(error.stopReason, 'completed')
    return true
  })
}

{
  // 运行失败 + 释放失败：AggregateError 同时保留两个原因。
  const ctx = makeScriptedCtx(() => ({
    id: 'session-both-fail',
    localAgent: { id: 'session-both-fail', session: { ownEvents: () => [] } },
    result: Promise.reject(new Error('run exploded')),
    dispose: async () => {
      throw new Error('dispose exploded')
    },
  }))
  await assert.rejects(runScribe(ctx, { parent: {}, prompt: 'x' }), error => {
    assert.equal(error instanceof AggregateError, true)
    assert.equal(error.errors.length, 2)
    return true
  })
}

/* ------------------------------------------------------------------ *
 * 10. collectReadObservations 单独检查（不依赖 runScribe）
 * ------------------------------------------------------------------ */

{
  const observations = collectReadObservations({
    ownEvents: () => [
      { type: 'tool/call', data: { callId: 'p1', name: 'grep', arguments: '{"pattern":"x"}' } },
      toolResult('p1', { content: [{ type: 'text', text: 'hit' }] }),
      // 参数不是合法 JSON 也不能崩：filePath 记 null，行退回正文还原。
      { type: 'tool/call', data: { callId: 'p2', name: 'read', arguments: 'not-json' } },
      toolResult('p2', { content: [{ type: 'text', text: '1: a\n2: b' }] }),
    ],
  })
  assert.equal(observations.length, 1, 'grep 不算 read 证据')
  assert.deepEqual(observations[0], {
    callId: 'p2',
    filePath: null,
    startLine: 1,
    endLine: 2,
    totalLines: null,
    observedLines: [{ number: 1, text: 'a' }, { number: 2, text: 'b' }],
    isError: false,
    resultRecorded: true,
    derivedFrom: 'content',
  })
  assert.deepEqual(collectReadObservations(undefined), [])
}

/* ------------------------------------------------------------------ *
 * 11. 显式失败：缺 DSH_PROFILE_DIR 时不允许 bare import 兜底
 * ------------------------------------------------------------------ */

{
  const savedProfile = process.env.DSH_PROFILE_DIR
  delete process.env.DSH_PROFILE_DIR
  try {
    await assert.rejects(loadHostSdk(), /无法确定 DSH profile 目录/)
    // 显式 profileDir 缺 package.json 时，错误必须点名 profile 目录（不再是「缺 env」）。
    await assert.rejects(loadHostSdk(path.join(process.cwd(), 'no-such-profile')), /无法从 profile 目录/)
  } finally {
    if (savedProfile !== undefined) process.env.DSH_PROFILE_DIR = savedProfile
  }
}

/* ------------------------------------------------------------------ *
 * 12. 可选 live 解析探针（只解析/导入，不建会话、不调模型）
 * ------------------------------------------------------------------ */

if (process.env.DSH_STATUS_REVIEW_LIVE_RESOLVE === '1') {
  const sdk = await loadHostSdk()
  for (const key of ['subagent', 'agent', 'llm', 'sandboxPolicy']) {
    assert.equal(typeof sdk[key], 'object', `官方包 ${key} 应解析为模块对象`)
  }
  for (const name of [
    'assertSubagentMaxDepth',
    'resolveChildDepth',
    'childSessionMeta',
    'resolveChildAgentOptions',
    'applyChildComposition',
    'finalAssistantOutput',
  ]) {
    assert.equal(typeof sdk.subagent[name], 'function', `dsh-subagent 应导出 ${name}`)
  }
  assert.equal(typeof sdk.sandboxPolicy.setSandboxMode, 'function', 'dsh-sandbox-policy 应导出 setSandboxMode')
  assert.equal(typeof sdk.agent.foldConsumedWork, 'function', 'dsh-agent 应导出 foldConsumedWork')
  assert.equal(typeof sdk.llm.createUserMessage, 'function', 'dsh-llm 应导出 createUserMessage')
  assert.equal(typeof sdk.subagent.SubagentRuntime, 'function', 'dsh-subagent 应导出 SubagentRuntime')
  console.log('host.test.mjs: live 解析探针通过（DSH_PROFILE_DIR 解析 + 官方导出齐全）')
}

console.log(
  `host.test.mjs: 全部离线 mock 断言通过（provider=${DEFAULT_PROVIDER_NAME}，白名单=${READ_ONLY_TOOLS.join('/')}）`,
)
