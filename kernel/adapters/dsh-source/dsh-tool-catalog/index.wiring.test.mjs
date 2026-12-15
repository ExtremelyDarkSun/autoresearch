// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
// LAST-EDIT: 2026-12-15，catalog 维护（DSH agent）
// PURPOSE: index.js 的接线夹具 —— 用假宿主验「守卫挂上、系统提示注入、拒绝给出口、台账落盘、轮末提醒一次与提醒口径」。
// ORIGIN: none（不需要真实 DSH；defineTool 缺失也要能把守卫挂上）
// CUMULATIVE-DELTA: 2026-12-15（catalog）：新增 3 组 —— ① 常规单条只读 unknown 用原始完整 command 排除计数（含 >400 字符长命令），ledger 仍保留 unknown/allowed 一行；② 非纯单条变体仍计 unknown，提醒只给简短提示（放行不等于执行、需人工判断，不带完整登记/验收）；③ 拒绝只保留 ledger 一行、events 不再重复 mark('denied')，guard-error 失败诊断仍保留。
// 2026-11-27 新增 4 组：本地解码按 local-script 记账且不提醒；unknown 只说需人工判断；
//   直连 SSH 与平台开机仍被拒（出口先给 register --path）；系统提示写明两条路线与语义验收。
//   需要「工具已注册」的用例移到 index.tools.test.mjs（单独进程，避开 defineTool 模块级缓存）。
// 首版（2026-11-26）：6 项。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { apply } from './index.js'

async function makeRoot() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tool-catalog-fixture-'))
  await fs.mkdir(path.join(dir, 'temp'), { recursive: true })
  await fs.mkdir(path.join(dir, 'AutoDL实验/框架/contracts'), { recursive: true })
  await fs.writeFile(
    path.join(dir, 'AutoDL实验/框架/contracts/tool_registry.json'),
    JSON.stringify({ version: 1, tools: [{ id: 'run-eval', capability: 'eval_launch', status: 'verified' }] }, null, 2),
  )
  return dir
}

/**
 * 宿主真实 schema 契约（2026-11-27 实装错误就是它）：
 * parameters.<name>.required 一旦出现就必须是 true；`required:false` 会被 register 拒绝。
 * 夹具按这条规则校验，避免「79 绿但实际 register 全失败」再次漏测。
 */
export function assertHostToolSchema(tool) {
  for (const [name, prop] of Object.entries(tool?.parameters ?? {})) {
    if (prop && Object.prototype.hasOwnProperty.call(prop, 'required') && prop.required !== true) {
      throw new Error(`unsupported JSON schema: parameters.${name}.required must be true when present`)
    }
  }
}

function harness({ cwd, root, failSection = false, failTools = false, failGuard = false }) {
  const flags = { failSection, failTools, failGuard }
  const handlers = new Map()
  const sections = []
  const guards = []
  const tools = []
  const steers = []
  const agent = {
    session: { id: 'session-fixture', header: { cwd } },
    steer(message) {
      steers.push(message)
    },
    ctx: {
      inject(_services, callback) {
        callback({
          systemPrompt: {
            section: (section) => {
              if (flags.failSection) throw new Error('section 注入失败（夹具）')
              sections.push(section)
            },
          },
          tools: {
            guard: (fn) => {
              if (flags.failGuard) throw new Error('guard 注册失败（夹具）')
              guards.push(fn)
              return () => {
                const at = guards.indexOf(fn)
                if (at >= 0) guards.splice(at, 1)
              }
            },
            register: (tool) => {
              if (flags.failTools) throw new Error(`tool "${tool.name}" is already registered (fixture)`)
              assertHostToolSchema(tool)
              tools.push(tool)
              return () => {
                const at = tools.indexOf(tool)
                if (at >= 0) tools.splice(at, 1)
              }
            },
          },
        })
        return { dispose() {} }
      },
    },
  }
  const ctx = {
    on(event, handler) {
      const list = handlers.get(event) ?? []
      list.push(handler)
      handlers.set(event, list)
    },
    get() {
      return undefined
    },
    agents: { list: () => [agent], roots: () => [agent] },
    effect() {},
  }
  return { ctx, agent, handlers, sections, guards, tools, steers, flags, assertHostToolSchema }
}

async function boot() {
  const root = await makeRoot()
  const h = harness({ cwd: root, root })
  apply(h.ctx, { projectRoot: root, profileDir: path.join(root, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  return { root, ...h }
}

test('同一工作区重载：旧实例卸载不误撤新守卫，最终卸载无残留', async () => {
  const root = await makeRoot()
  const h = harness({cwd:root,root})
  const exits = []
  h.ctx.effect = fn => exits.push(fn())
  const config = {projectRoot:root,profileDir:path.join(root,'no-such-profile')}
  for (let i=0;i<2;i++) {
    apply(h.ctx,config)
    await h.handlers.get('agent/created')[i]({agent:h.agent})
    assert.equal(h.guards.length,1)
  }
  await exits[0]()
  await h.handlers.get('agent/disposed')[0]({agent:h.agent})
  await h.handlers.get('agent/disposed')[1]({agent:{session:h.agent.session}})
  assert.equal(h.guards.length,1)
  assert.ok(h.guards[0]({name:'pwsh',arguments:{command:'ssh root@host'}}))
  await exits[1]()
  assert.equal(h.guards.length,0)
})

test('系统提示注入且写明受控形态', async () => {
  const { sections, root } = await boot()
  assert.equal(sections.length, 1)
  assert.equal(sections[0].name, 'tool-catalog')
  assert.match(sections[0].text, /tool_exec\.py/)
  assert.match(sections[0].text, /launch_preflight\.py/)
  assert.match(sections[0].text, /tool_catalog_gap/)
  await fs.rm(root, { recursive: true, force: true })
})

test('守卫挂上：拒绝 ssh 并给出口，放行 tool_exec 与停机', async () => {
  const { guards, root } = await boot()
  assert.equal(guards.length, 1)
  const guard = guards[0]
  const denied = guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  assert.equal(typeof denied, 'string')
  assert.match(denied, /tool_exec/)
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp exp-1 --action a --execute' } }), undefined)
  assert.equal(guard({ name: 'pwsh', arguments: { command: '& "<LOCAL_ROOT>/autodl.ps1" power_off M1机' } }), undefined)
  assert.equal(guard({ name: 'read', arguments: { file_path: 'x' } }), undefined, '非 shell 工具不看')
  await fs.rm(root, { recursive: true, force: true })
})

test('台账落盘：放行与拒绝各一行', async () => {
  const { guards, root } = await boot()
  const guard = guards[0]
  guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  guard({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp exp-1 --action a' } })
  const dir = path.join(root, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(dir)
  assert.equal(files.length, 1)
  const lines = (await fs.readFile(path.join(dir, files[0]), 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(lines.length, 2)
  assert.equal(lines[0].verdict, 'denied')
  assert.equal(lines[0].class, 'direct-remote')
  assert.equal(lines[1].verdict, 'allowed')
  assert.equal(lines[1].class, 'controlled')
  await fs.rm(root, { recursive: true, force: true })
})

test('defineTool 不可用时仍挂守卫，并留下诊断', async () => {
  const { guards, tools, root } = await boot()
  assert.equal(tools.length, 0, '拿不到 defineTool 就不注册工具')
  assert.equal(guards.length, 1, '守卫必须照挂')
  const events = (await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/events.jsonl'), 'utf8')).trim().split('\n')
  assert.ok(events.some((line) => JSON.parse(line).kind === 'tools-unavailable'))
  await fs.rm(root, { recursive: true, force: true })
})

test('轮末提醒：有拒绝、无受控调用时提一次；同轮重复触发不再提', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  const stop = handlers.get('agent/turn-stopping')[0]
  guards[0]({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1)
  assert.match(steers[0].content[0].text, /工具集提醒/)
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1, '同一回合只提醒一次')

  const second = await boot()
  second.guards[0]({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  second.guards[0]({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a' } })
  await second.handlers.get('agent/turn-stopping')[0]({ agent: second.agent, signal: new AbortController().signal })
  assert.equal(second.steers.length, 0, '走过受控入口就不提醒')
  await fs.rm(root, { recursive: true, force: true })
  await fs.rm(second.root, { recursive: true, force: true })
})

test('提醒按轮重置：turn1 只受控不提醒，turn2 只拒绝提醒一次，turn3 又只受控不提醒', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  const stop = handlers.get('agent/turn-stopping')[0]
  const guard = guards[0]
  // turn1：只走受控入口 ⇒ 不提醒
  guard({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a' } })
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 0, '受控轮不提醒')
  // turn2：只被拒 ⇒ 必须提醒（若计数不按轮清零，这里会是 0）
  guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1, '下一轮只拒绝必须提醒')
  assert.match(steers[0].content[0].text, /1 条高风险命令被拒/, '文案是「本回合」的计数，不是累计')
  // turn3：又只走受控 ⇒ 不应再提醒（证明 turn2 的 denied 已清零）
  guard({ name: 'pwsh', arguments: { command: 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action b' } })
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1, '受控轮不提醒（计数已按轮清零）')
  await fs.rm(root, { recursive: true, force: true })
})

test('其它工作目录的会话不挂', async () => {
  const root = await makeRoot()
  const h = harness({ cwd: path.join(root, 'temp'), root })
  // cwd 在项目内 → 应挂；换成外部目录则不该挂。
  const outside = harness({ cwd: path.join(os.tmpdir(), 'somewhere-else'), root })
  apply(outside.ctx, { projectRoot: root, profileDir: path.join(root, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  assert.equal(outside.sections.length, 0)
  assert.equal(outside.guards.length, 0)
  void h
  await fs.rm(root, { recursive: true, force: true })
})

// ---------------------------------------------------------------- 2026-11-27 新增回归
// 需要「工具已注册」的用例在 index.tools.test.mjs（单独进程，避免 defineTool 模块级缓存影响本文件）。

test('本地只读解码按 local-script 记账；不触发「没走受控入口」提醒', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  assert.equal(
    guards[0]({ name: 'pwsh', arguments: { command: 'python -X utf8 -B temp/read_subsession.py "C:/sessions/x"' } }),
    undefined,
  )
  const ledgerDir = path.join(root, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(ledgerDir)
  const lines = (await fs.readFile(path.join(ledgerDir, files[0]), 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(lines[0].class, 'local-script')
  assert.equal(lines[0].verdict, 'allowed')
  await handlers.get('agent/turn-stopping')[0]({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 0, '本地只读分析不该被提醒')
  await fs.rm(root, { recursive: true, force: true })
})

test('判不了的命令：提醒只说需人工判断，不暗示高风险', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  guards[0]({ name: 'pwsh', arguments: { command: 'python -X utf8 -B temp/_r900_run_action.py set-deadman' } })
  await handlers.get('agent/turn-stopping')[0]({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1)
  const text = steers[0].content[0].text
  assert.match(text, /需人工判断/)
  assert.match(text, /放行不等于执行/)
  assert.doesNotMatch(text, /高风险命令被拒/, 'unknown 不许被说成高风险')
  assert.doesNotMatch(text, /格式\/白名单/, 'unknown 不许被说成格式拒绝')
  assert.doesNotMatch(text, /register --path/, 'unknown 用简短提示，不带完整登记说明')
  assert.doesNotMatch(text, /语义验收：/, 'unknown 用简短提示，不带完整验收说明')
  await fs.rm(root, { recursive: true, force: true })
})

test('回归：直连 SSH 与平台开机在接线层仍然被拒', async () => {
  const { guards, root } = await boot()
  const guard = guards[0]
  const sshVerdict = guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } })
  assert.match(sshVerdict, /tool_exec/)
  const powerVerdict = guard({ name: 'pwsh', arguments: { command: '& "<LOCAL_ROOT>/autodl.ps1" power_on M4机' } })
  assert.match(powerVerdict, /launch_preflight/)
  assert.match(powerVerdict, /register --path/)
  await fs.rm(root, { recursive: true, force: true })
})

test('系统提示写明两条路线与语义验收', async () => {
  const { sections, root } = await boot()
  const text = sections[0].text
  assert.match(text, /register --id <工具id> --path/)
  assert.match(text, /mode=adopt/)
  assert.match(text, /mode=new/)
  assert.match(text, /启动≠训练成功/)
  assert.match(text, /tool_exec/)
  // round12 文案口径（纯文案，不改权限）
  assert.match(text, /登记不等于已验证/)
  assert.match(text, /一次性首次验证许可/)
  assert.match(text, /失败\/超时不重试|失败\/超时也不自动重试/)
  assert.match(text, /prepare\/authorize\/status 只本地/)
  assert.match(text, /M12 沉默通道未实现/)
  await fs.rm(root, { recursive: true, force: true })
})

test('宿主 schema 契约：required:false 会被 register 拒绝（wiring 夹具同规则）', async () => {
  const root = await makeRoot()
  const h = harness({ cwd: root, root })
  assert.throws(
    () => h.assertHostToolSchema({ parameters: { mode: { type: 'string', required: false } } }),
    /required must be true when present/,
  )
  assert.doesNotThrow(() => h.assertHostToolSchema({ parameters: { id: { type: 'string', required: true } } }))
  assert.doesNotThrow(() => h.assertHostToolSchema({ parameters: { mode: { type: 'string' } } }))
  await fs.rm(root, { recursive: true, force: true })
})

test('提示注入失败不拖垮守卫（inject 回调里单个环节失败不能连坐）', async () => {
  const root = await makeRoot()
  const h = harness({ cwd: root, root, failSection: true })
  apply(h.ctx, { projectRoot: root, profileDir: path.join(root, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(h.guards.length, 1, 'section 注入失败也必须留下守卫')
  const events = await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/events.jsonl'), 'utf8')
  assert.match(events, /prompt-register-failed/)
  await fs.rm(root, { recursive: true, force: true })
})

test('新 guard 注册失败时旧 guard 仍生效（per-session token 不静默弃权）', async () => {
  const root = await makeRoot()
  const h = harness({ cwd: root, root })
  apply(h.ctx, { projectRoot: root, profileDir: path.join(root, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(h.guards.length, 1)
  const firstGuard = h.guards[0]
  assert.match(firstGuard({ name: 'pwsh', arguments: { command: 'ssh root@host' } }), /tool_exec/)

  // 第二个实例（同 ctx/同 root/同会话）注册 guard 时失败：旧 token 不应被替换
  h.flags.failGuard = true
  apply(h.ctx, { projectRoot: root, profileDir: path.join(root, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(h.guards.length, 1, '失败不应清掉旧 guard')
  assert.match(firstGuard({ name: 'pwsh', arguments: { command: 'ssh root@host' } }), /tool_exec/, '旧 guard 仍须拒绝')
  const events = await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/events.jsonl'), 'utf8')
  assert.match(events, /guard-register-failed/)
  await fs.rm(root, { recursive: true, force: true })
})

test('多实例（不同 root）：B 实例 apply 不会让 A 的守卫弃权', async () => {
  const rootA = await makeRoot()
  const rootB = await makeRoot()
  const hA = harness({ cwd: rootA, root: rootA })
  apply(hA.ctx, { projectRoot: rootA, profileDir: path.join(rootA, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  const guardA = hA.guards[0]
  assert.equal(guardA({ name: 'pwsh', arguments: { command: 'ssh root@host' } }).includes('tool_exec'), true)
  const hB = harness({ cwd: rootB, root: rootB })
  apply(hB.ctx, { projectRoot: rootB, profileDir: path.join(rootB, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  assert.match(guardA({ name: 'pwsh', arguments: { command: 'ssh root@host' } }), /tool_exec/, 'A 的守卫不能被 B 顶掉')
  await fs.rm(rootA, { recursive: true, force: true })
  await fs.rm(rootB, { recursive: true, force: true })
})

test('agent/disposed 只撤本 root 本会话：撤 A 后 B 的守卫仍拒绝（P2-4 跨 root 用例）', async () => {
  const rootA = await makeRoot()
  const rootB = await makeRoot()
  const hA = harness({ cwd: rootA, root: rootA })
  apply(hA.ctx, { projectRoot: rootA, profileDir: path.join(rootA, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  const hB = harness({ cwd: rootB, root: rootB })
  apply(hB.ctx, { projectRoot: rootB, profileDir: path.join(rootB, 'no-such-profile') })
  await new Promise((resolve) => setTimeout(resolve, 80))
  const guardB = hB.guards[0]
  // 撤掉 A 的会话
  const disposed = hA.handlers.get('agent/disposed')?.[0]
  assert.equal(typeof disposed, 'function')
  disposed({ agent: hA.agent })
  // A 的守卫被撤后，B 的守卫仍必须拒绝
  assert.match(guardB({ name: 'pwsh', arguments: { command: 'ssh root@host' } }), /tool_exec/, 'B 不受 A disposed 影响')
  assert.equal(hA.guards.length, 0, 'A 的守卫应随 disposed 撤掉')
  await fs.rm(rootA, { recursive: true, force: true })
  await fs.rm(rootB, { recursive: true, force: true })
})

// ---------------------------------------------------------------- 2026-12-15 catalog：常规只读 unknown 豁免与提示收敛

test('常规单条只读 unknown 不计入轮末提醒，但 ledger 仍保留原始 unknown/allowed 一行', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  const guard = guards[0]
  const stop = handlers.get('agent/turn-stopping')[0]
  const commands = [
    'pwd',
    'git rev-parse --verify HEAD',
    'git --no-optional-locks status --short --branch',
    'git --no-optional-locks status --short --branch -- install/agent-instruction-filter install/dsh-tool-catalog install/dsh-framework-repair install/dsh-goal-observer',
  ]
  for (const command of commands) {
    assert.equal(guard({ name: 'pwsh', arguments: { command } }), undefined, `${command} 仍放行`)
  }
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 0, '常规单条只读命令不触发轮末 unknown 提醒')
  const ledgerDir = path.join(root, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(ledgerDir)
  assert.equal(files.length, 1)
  const lines = (await fs.readFile(path.join(ledgerDir, files[0]), 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(lines.length, commands.length, '每条命令保留原始 ledger 一行')
  for (const [index, line] of lines.entries()) {
    assert.equal(line.class, 'unknown', '分类结果不变')
    assert.equal(line.verdict, 'allowed', '放行结果不变')
    assert.equal(line.command.slice(0, 400), commands[index].slice(0, 400))
  }
  await fs.rm(root, { recursive: true, force: true })
})

test('按原始完整 command 判定豁免：>400 字符的常规命令不提醒，带引号/变量/复合的变体仍提醒且只给简短提示', async () => {
  const { guards, handlers, agent, steers, root } = await boot()
  const guard = guards[0]
  const stop = handlers.get('agent/turn-stopping')[0]
  const dirs = Array.from({ length: 60 }, (_, index) => `install/dir-${String(index).padStart(3, '0')}`).join(' ')
  const longRoutine = `git --no-optional-locks status --short --branch -- ${dirs}`
  assert.ok(longRoutine.length > 400, '构造的命令必须超过 ledger 的 400 字符截断点')
  assert.equal(guard({ name: 'pwsh', arguments: { command: longRoutine } }), undefined)
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 0, '截断后的 ledger 字段不能用于豁免判定')
  const ledgerDir = path.join(root, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(ledgerDir)
  const longLine = JSON.parse((await fs.readFile(path.join(ledgerDir, files[0]), 'utf8')).trim().split('\n')[0])
  assert.equal(longLine.command.length, 400, 'ledger 仍按原样截断到 400')
  assert.equal(longLine.class, 'unknown')

  // 非纯单条变体：仍计 unknown 并触发简短提醒，不带完整登记/验收说明。
  const variant = 'git --no-optional-locks status --short --branch -- "install/x"'
  assert.equal(guard({ name: 'pwsh', arguments: { command: variant } }), undefined)
  await stop({ agent, signal: new AbortController().signal })
  assert.equal(steers.length, 1)
  const text = steers[0].content[0].text
  assert.match(text, /需人工判断/)
  assert.match(text, /放行不等于执行/)
  assert.doesNotMatch(text, /高风险命令被拒/)
  assert.doesNotMatch(text, /格式\/白名单/)
  assert.doesNotMatch(text, /register --path/, 'unknown 不附完整登记说明')
  assert.doesNotMatch(text, /语义验收：/, 'unknown 不附完整验收说明')
  await fs.rm(root, { recursive: true, force: true })
})

test('拒绝只保留 ledger 一行且不再重复 mark(denied)；guard-error 失败诊断仍保留', async () => {
  const { guards, root } = await boot()
  const guard = guards[0]
  assert.equal(guard({ name: 'pwsh', arguments: { command: 'ssh root@host' } }) !== undefined, true)
  const ledgerDir = path.join(root, 'temp/tool_catalog_ledger')
  const files = await fs.readdir(ledgerDir)
  const lines = (await fs.readFile(path.join(ledgerDir, files[0]), 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(lines.length, 1, '同次拒绝只落一行 ledger')
  assert.equal(lines[0].verdict, 'denied')
  assert.equal(lines[0].class, 'direct-remote')
  assert.equal(lines[0].command, 'ssh root@host', 'ledger 保留原始命令行')
  const eventsPath = path.join(root, 'temp/tool_catalog_plugin/events.jsonl')
  const beforeEvents = (await fs.readFile(eventsPath, 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  assert.equal(beforeEvents.some((event) => event.kind === 'denied'), false, '不再重复写 mark(denied)')
  assert.equal(beforeEvents.some((event) => event.kind === 'guard-registered'), true, '正常诊断仍在')

  // 守卫内部异常仍写失败诊断并放行。
  const badArgs = {}
  Object.defineProperty(badArgs, 'command', {
    enumerable: true,
    get() {
      throw new Error('fixture-read-fail')
    },
  })
  assert.equal(guard({ name: 'pwsh', arguments: badArgs }), undefined, '守卫异常时放行不卡会话')
  const afterEvents = (await fs.readFile(eventsPath, 'utf8')).trim().split('\n').map((line) => JSON.parse(line))
  const guardError = afterEvents.find((event) => event.kind === 'guard-error')
  assert.ok(guardError, 'guard-error 失败诊断仍要保留')
  assert.match(guardError.reason, /fixture-read-fail/)
  await fs.rm(root, { recursive: true, force: true })
})
