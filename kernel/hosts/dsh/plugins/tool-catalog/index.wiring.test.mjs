// GENERATED-BY: r106 command-guard（DSH agent，2026-12-10）
// PURPOSE: index.js 的窄接线夹具 —— 假宿主验「默认关闭 0 hook / enabled 才挂公开 tools.guard / 非 shell 零分类 /
//          拒绝理由带出口 / unknown 不计入高风险 / 同回合最多一次提醒 / 异常退让 / dispose 释放」。
//          ⛔ 夹具从不执行任何示例命令：只把假工具事件喂给 guard，看返回值。
// ORIGIN: kernel/adapters/dsh-source/dsh-tool-catalog/index.wiring.test.mjs 的 guard 接线段（契约重写，fake host 自建）
import test from 'node:test'
import assert from 'node:assert/strict'

import { apply, normalizeConfig } from './index.js'

/** 假宿主：公开 tools.guard + 轮末事件 + steer 收集；不连真实 DSH。 */
function harness({ withTools = true, failGuard = false } = {}) {
  const guards = []
  const handlers = new Map()
  const steers = []
  const effects = []
  const logs = []
  const ctx = {
    on(event, handler) {
      const list = handlers.get(event) ?? []
      list.push(handler)
      handlers.set(event, list)
      return () => {
        const at = list.indexOf(handler)
        if (at >= 0) list.splice(at, 1)
      }
    },
    effect(fn) {
      effects.push(fn)
    },
    logger: {
      debug: (text) => logs.push(['debug', text]),
      info: (text) => logs.push(['info', text]),
      warn: (text) => logs.push(['warn', text]),
      error: (text) => logs.push(['error', text]),
    },
  }
  if (withTools) {
    ctx.tools = {
      guard(fn) {
        if (failGuard) throw new Error('fixture: tools.guard 注册失败')
        guards.push(fn)
        return () => {
          const at = guards.indexOf(fn)
          if (at >= 0) guards.splice(at, 1)
        }
      },
    }
  }
  const agent = {
    session: { id: 'session-fixture' },
    steer(message) {
      steers.push(message)
    },
  }
  return { ctx, agent, guards, handlers, steers, effects, logs }
}

/** 触发一次轮末事件（不执行任何命令）。 */
async function stop(h, agent = h.agent) {
  const handler = h.handlers.get('agent/turn-stopping')?.[0]
  assert.equal(typeof handler, 'function', '启用后必须注册轮末监听')
  await handler({ agent, signal: new AbortController().signal })
}

test('默认关闭：缺省 / enabled:false / 字符串 "true" 都 0 hook、0 轮末监听', () => {
  for (const config of [undefined, {}, { enabled: false }, { enabled: 'true' }]) {
    const h = harness()
    const result = apply(h.ctx, config)
    assert.equal(result.registered, false)
    assert.equal(h.guards.length, 0, `${JSON.stringify(config)} 不该挂 guard`)
    assert.equal(h.handlers.get('agent/turn-stopping'), undefined, `${JSON.stringify(config)} 不该监听轮末`)
  }
  assert.deepEqual(normalizeConfig({ enabled: true }), { enabled: true, logLevel: 'info' })
})

test('enabled:true 才挂一个公开 tools.guard 与一个轮末监听', () => {
  const h = harness()
  const result = apply(h.ctx, { enabled: true })
  assert.equal(result.registered, true)
  assert.equal(h.guards.length, 1)
  assert.equal(h.handlers.get('agent/turn-stopping')?.length, 1)
})

test('非 shell 工具零分类：read/write/grep 带 command 字段也不读、不计数', async () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  const guard = h.guards[0]
  assert.equal(guard({ name: 'read', arguments: { file_path: 'ssh host' } }), undefined)
  assert.equal(guard({ name: 'write', arguments: { command: 'ssh root@host' } }), undefined)
  assert.equal(guard({ name: 'grep', arguments: { pattern: 'power_on' } }), undefined)
  await stop(h)
  assert.equal(h.steers.length, 0, '非 shell 工具不得产生任何提醒')
})

test('拒绝理由带出口：ssh 提到 tool_exec；直接开机提到 launch_preflight；自写启动脚本提到受控入口', () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  const guard = h.guards[0]
  const ssh = guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  assert.equal(typeof ssh, 'string')
  assert.match(ssh, /tool_exec/)
  const power = guard({ name: 'pwsh', arguments: { command: '& "C:/tools/autodl.ps1" power_on M4机' } })
  assert.match(power, /launch_preflight/)
  const launch = guard({ name: 'pwsh', arguments: { command: 'python temp/run_stage2.py --machine M1机' } })
  assert.match(launch, /tool_exec|launch_preflight/)
  // 放行命令严格返回 undefined（不能返回空串/true，否则宿主会当成拒绝）。
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'git status' } }), undefined)
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a' } }), undefined)
  assert.equal(guard({ name: 'bash', arguments: { command: 'Get-Content notes.md' } }), undefined)
})

test('unknown 不计入 denied 高风险：轮末文案分开说「判不了 / 需人工判断」', async () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  assert.equal(h.guards[0]({ name: 'pwsh', arguments: { command: 'npm run build' } }), undefined)
  await stop(h)
  assert.equal(h.steers.length, 1)
  const text = h.steers[0].content[0].text
  assert.match(text, /需人工判断/)
  assert.doesNotMatch(text, /高风险命令被拒/)
  assert.doesNotMatch(text, /[1-9] 条[^\n]*高风险命令被拒/)
})

test('同回合最多一次提醒：重复触发轮末不再 steer', async () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  h.guards[0]({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  await stop(h)
  assert.equal(h.steers.length, 1)
  assert.match(h.steers[0].content[0].text, /高风险命令被拒/)
  await stop(h)
  assert.equal(h.steers.length, 1, '同一回合只提醒一次')
})

test('走过受控入口的回合不提醒；只读命令也不提醒', async () => {
  const controlled = harness()
  apply(controlled.ctx, { enabled: true })
  controlled.guards[0]({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a' } })
  await stop(controlled)
  assert.equal(controlled.steers.length, 0)

  const readOnly = harness()
  apply(readOnly.ctx, { enabled: true })
  readOnly.guards[0]({ name: 'pwsh', arguments: { command: 'Get-FileHash x | Format-List hash' } })
  await stop(readOnly)
  assert.equal(readOnly.steers.length, 0)
})

test('按会话隔离：A 被拒不影响 B 的轮末', async () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  const agentA = { session: { id: 'session-a' }, steer: (m) => h.steers.push(m) }
  const agentB = { session: { id: 'session-b' }, steer: (m) => h.steers.push({ to: 'b', m }) }
  h.guards[0]({ name: 'pwsh', arguments: { command: 'ssh root@host' }, agent: agentA })
  await stop(h, agentB)
  assert.equal(h.steers.length, 0, 'B 没有计数就不该提醒')
  await stop(h, agentA)
  assert.equal(h.steers.length, 1)
})

test('guard 自身异常按放行处理，不抛给宿主', () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  const guard = h.guards[0]
  const evil = {
    get name() {
      throw new Error('fixture: name getter 爆炸')
    },
  }
  assert.equal(guard(evil), undefined)
  assert.equal(guard(null), undefined)
  assert.equal(guard({ name: 'pwsh', arguments: null }), undefined)
  assert.ok(h.logs.some(([level]) => level === 'warn'), '异常要留 warn 日志')
})

test('宿主没有 tools.guard：如实退化为不拦，不抛、不假装已装守卫', () => {
  const h = harness({ withTools: false })
  const result = apply(h.ctx, { enabled: true })
  assert.equal(result.registered, false)
  assert.equal(h.guards.length, 0)
  assert.ok(h.logs.some(([level]) => level === 'warn'))
})

test('tools.guard 注册失败：不抛，registered:false', () => {
  const h = harness({ failGuard: true })
  const result = apply(h.ctx, { enabled: true })
  assert.equal(result.registered, false)
  assert.equal(h.guards.length, 0)
})

test('dispose（ctx.effect）释放 guard 与轮末监听', () => {
  const h = harness()
  apply(h.ctx, { enabled: true })
  assert.equal(h.guards.length, 1)
  assert.equal(h.effects.length, 1)
  const disposer = h.effects[0]()
  assert.equal(typeof disposer, 'function')
  disposer()
  assert.equal(h.guards.length, 0)
  assert.equal(h.handlers.get('agent/turn-stopping').length, 0)
})
