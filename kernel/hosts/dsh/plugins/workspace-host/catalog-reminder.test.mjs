// GENERATED-BY: catalog 任务（DSH agent，2026-12-15）
// LAST-EDIT: 2026-12-15，同任务。
// PURPOSE: 离线验证 workspace-host 真正加载并调用 dsh-tool-catalog 的 index.js/catalog-core.mjs：常规只读 unknown 豁免、简短提醒与拒绝不重复诊断。
// ORIGIN: kernel/hosts/dsh/plugins/workspace-host/index.mjs 的 tool-catalog 接线。
// CUMULATIVE-DELTA: 首版。临时工作区 + 假宿主；不加载实际 profile、不联网、不调模型、不执行命令。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as workspaceHost from './index.mjs'

function createHost(ws) {
  const services = new Map()
  const handlers = new Map()
  const disposers = []
  const sections = []
  const guards = []
  const tools = []
  const steers = []
  const agent = {
    id: 'fixture-workspace',
    session: { id: 'fixture-workspace', header: { cwd: ws } },
    steer(message) {
      steers.push(message)
    },
    ctx: {
      inject(_services, callback) {
        callback({
          systemPrompt: {
            section: (section) => {
              sections.push(section)
              return () => {
                const at = sections.indexOf(section)
                if (at >= 0) sections.splice(at, 1)
              }
            },
          },
          tools: {
            guard: (fn) => {
              guards.push(fn)
              return () => {
                const at = guards.indexOf(fn)
                if (at >= 0) guards.splice(at, 1)
              }
            },
            register: (definition) => {
              tools.push(definition)
              return () => {
                const at = tools.indexOf(definition)
                if (at >= 0) tools.splice(at, 1)
              }
            },
          },
        })
        return { await: async () => {}, dispose() {} }
      },
    },
  }
  const on = (event, handler) => {
    const list = handlers.get(event) ?? []
    list.push(handler)
    handlers.set(event, list)
    return () => {
      const at = list.indexOf(handler)
      if (at >= 0) list.splice(at, 1)
    }
  }
  const effect = (fn) => {
    const result = fn()
    if (typeof result === 'function' || (result && typeof result.then === 'function')) disposers.push(result)
    return result
  }
  const ctx = {
    on,
    effect,
    get(name, fallback) {
      return services.has(name) ? services.get(name) : fallback
    },
    provide(name, value) {
      services.set(name, value)
    },
    isolate() {
      return ctx
    },
    plugin(plugin, options) {
      const result = plugin.apply(ctx, options)
      return {
        await: async () => result,
        dispose: async () => {
          if (typeof result === 'function') await result()
        },
      }
    },
    agents: {
      list: () => [agent],
      roots: () => [agent],
      get: (id) => (id === agent.id ? agent : undefined),
    },
  }
  return { ctx, agent, handlers, sections, guards, tools, steers, disposers }
}

async function waitFor(predicate, message) {
  const deadline = Date.now() + 3000
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.fail(message)
}

test('workspace-host 实际加载 catalog 插件：常规只读不计 unknown，提示与诊断收敛', async (t) => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'ws-catalog-'))
  const ws = path.join(base, 'workspace')
  const framework = path.join(base, 'framework')
  const profile = path.join(base, 'profile')
  await fs.mkdir(ws)
  await fs.mkdir(framework)
  await fs.mkdir(profile)
  const host = createHost(ws)
  t.after(async () => {
    for (const disposer of host.disposers.reverse()) {
      try {
        await disposer()
      } catch {
        /* 清理失败不掩盖断言 */
      }
    }
    assert.equal(path.dirname(path.resolve(base)), path.resolve(os.tmpdir()))
    await fs.rm(base, { recursive: true, force: true })
  })

  await workspaceHost.apply(host.ctx, {
    enabled: true,
    projectRoot: ws,
    frameworkRoot: framework,
    profileDir: profile,
    databasePath: path.join(ws, 'topics.sqlite'),
    pythonExecutable: process.execPath,
    components: ['tool-catalog'],
  })
  await waitFor(
    () => host.sections.length === 1 && host.guards.length === 1,
    'workspace-host 未挂上 tool-catalog 的提示与守卫',
  )
  assert.equal(host.sections[0].name, 'tool-catalog')
  assert.match(host.sections[0].text, /本工作区的工具集只支持查询和试验登记/, '应由 workspace-host 的 catalog 分支注入')
  assert.doesNotMatch(host.sections[0].text, /高风险动作只有三种合法形态/, '不是非 catalog 的完整系统提示')

  const guard = host.guards[0]
  const stop = host.handlers.get('agent/turn-stopping')?.[0]
  assert.equal(typeof stop, 'function')

  // 1) 常规单条只读：classify/ledger 不变，但轮末不提醒（含 >400 字符的原始完整 command）。
  const dirs = Array.from({ length: 60 }, (_, index) => `install/d-${String(index).padStart(3, '0')}`).join(' ')
  const longRoutine = `git --no-optional-locks status --short --branch -- ${dirs}`
  assert.ok(longRoutine.length > 400, '构造命令必须超过 ledger 的 400 字符截断点')
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'pwd' } }), undefined)
  assert.equal(guard({ name: 'pwsh', arguments: { command: longRoutine } }), undefined)
  await stop({ agent: host.agent, signal: new AbortController().signal })
  assert.equal(host.steers.length, 0, '常规只读 unknown 不应触发轮末提醒')

  const ledgerDir = path.join(ws, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(ledgerDir)
  assert.equal(files.length, 1)
  const readLedger = async () =>
    (await fs.readFile(path.join(ledgerDir, files[0]), 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  let lines = await readLedger()
  assert.equal(lines.length, 2, '每条命令仍保留原始 ledger 一行')
  for (const line of lines) {
    assert.equal(line.class, 'unknown')
    assert.equal(line.verdict, 'allowed')
  }
  assert.equal(lines[1].command.length, 400, 'ledger 仍按原样截断到 400')

  // 2) 非纯单条变体：仍计 unknown，但提示收敛为简短说明。
  const variant = 'git --no-optional-locks status --short --branch -- "install/x"'
  assert.equal(guard({ name: 'pwsh', arguments: { command: variant } }), undefined)
  await stop({ agent: host.agent, signal: new AbortController().signal })
  assert.equal(host.steers.length, 1)
  const unknownText = host.steers[0].content[0].text
  assert.match(unknownText, /需人工判断/)
  assert.match(unknownText, /放行不等于执行/)
  assert.doesNotMatch(unknownText, /高风险命令被拒/)
  assert.doesNotMatch(unknownText, /格式\/白名单/)
  assert.doesNotMatch(unknownText, /register --path/)
  assert.doesNotMatch(unknownText, /语义验收：/)

  // 3) 拒绝：原始 ledger 一行，events 不重复 denied；确认高风险才带完整登记/验收说明。
  const denied = guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  assert.equal(typeof denied, 'string')
  await stop({ agent: host.agent, signal: new AbortController().signal })
  assert.equal(host.steers.length, 2)
  const deniedText = host.steers[1].content[0].text
  assert.match(deniedText, /1 条高风险命令被拒/)
  assert.match(deniedText, /register --path/)
  assert.match(deniedText, /语义验收：/)
  lines = await readLedger()
  assert.equal(lines.length, 4)
  assert.equal(lines[3].verdict, 'denied')
  assert.equal(lines[3].class, 'direct-remote')
  const eventsPath = path.join(ws, 'temp/tool_catalog_plugin/events.jsonl')
  const events = (await fs.readFile(eventsPath, 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(events.some((event) => event.kind === 'denied'), false, '不再重复写 mark(denied)')
  assert.equal(events.some((event) => event.kind === 'guard-registered'), true, '正常诊断仍在')
})
