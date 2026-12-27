// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
// LAST-EDIT: 2026-12-15，catalog 维护（DSH agent）
// PURPOSE: DSH 宿主插件 —— 让项目根会话推进专题时只能经工具集执行高风险动作，并提供缺口查询、复用登记（adopt）与新建骨架（scaffold）。
// ORIGIN: none（设计见 install/dsh-tool-catalog/DESIGN.md）
// CUMULATIVE-DELTA: 2026-12-15（catalog）：轮末 unknown 计数用原始完整 command 排除常规单条只读查询（isRoutineUnknownCommand；classify/放行/ledger 不变）；同次拒绝只保留原始 ledger 一行，去掉重复 mark('denied')（失败诊断保留）。
// 首版。挂在 systemPrompt.section / tools.guard / agent/turn-stopping，注册两个工具；台账写 temp/tool_catalog_ledger。
// 2026-11-26 22:02：轮末提醒的 source 由 v3 写法 `{kind:'plugin',plugin:'tool-catalog'}` 改为 v4 生产者自有写法 `{kind:'plugin:tool-catalog'}`。
//   原因（实测）：v4 会话格式在 encodeEvent 阶段就拒收字面量 kind='plugin'，该 steer 会让整轮以
//   「format v4 message requires a producer-owned source kind」失败；会话 600eda1c 2026-11-26 21:19 即此。
// 2026-11-27（0.2.0，本会话）：
//   · `tool_catalog_scaffold` 新增 `mode`（new 默认 / adopt）与 `source`；adopt 只登记仓库内已有脚本，一个文件都不写、不覆盖同名文件。
//   · 系统提示、拒绝文案、缺口 next、轮末提醒统一为「先在仓库里找已有脚本复用（register --path），确实没有才 scaffold 新建」。
//   · 轮末提醒改用 catalog-core.turnReminderText：unknown 只提示需人工判断、不暗示高风险；local-script（本地只读分析）不再计入。
//   · 两个工具结果与轮末提醒都带语义验收提示（启动≠训练成功 / 登记≠已验证 / 输出不足先取证）。
//   · 判定权限未放宽：ssh/paramiko、平台开机、专题自写启动脚本仍拒绝；不新增任意 python 放行。
// 2026-11-27（0.2.1，round2，主复核意见）：adopt 失败闭合（源字节在登记期间变化 ⇒ ok=false / source-changed）+
//   realpath/链接拒绝；复用模板补必填 `--id` 与带引号路径；语义提示改成「查产物真的更新/保存 + 回收包完整性」。
//   install.mjs 侧的折叠 name / 冻结 release / 并发 hash 修在 install-lib.mjs（变更史记在那里）。
// 2026-11-27（0.2.2，round5，独立复核 P1-1/P2-2）：classify 先切子句（引号内不切）——任一子句命中开机/远端/自写启动
//   脚本即整条拒绝；受控/前置/评测/停机只认单子句；只读管道每段都须只读白名单。轮末计数与 reminded 按轮清零。
//   注册改成「先挂守卫、每个工具单独 try/catch、先撤旧注册（globalThis disposer 表）」：旧实例占用同名工具时
//   inject 回调不再抛错，守卫不会被连带回收；注册结果写 events + loaded.json（tool-registered/
//   tool-register-failed/registrations），用于核对「handler 为什么还是旧版」 —— 是加载层没接上还是同名冲突。
// 2026-11-27（0.2.3，round7，b16 P1/P2）：命令替换改括号配平 + 解释器内联 fail-closed + 白名单只读叶子；
//   `2>&1` 等重定向不再误拆；gap 基础核验镜像 registry（realpath inside / isFile / purpose / evidence scope）；
//   regs 按 canonical root+session 键、agent/disposed 清理；守卫活性改 per-session token，注册成功才换，
//   工具注册失败尝试还原旧 definition（tool-restored / tool-lost 留痕）。
// 2026-11-27（0.2.4，round12，纯文案）：SYSTEM_PROMPT 与 scaffold next 统一到「登记不等于已验证 / experimental
//   或源码漂移默认拒 / 已审冻结的精确动作 + 真人当前一次性首次验证许可经 tool_exec 执行一次 / 失败超时不重试 /
//   不自动 verify / prepare-authorize-status 只本地 / M12 沉默通道不可替代真人批准」。不动 schema/classify/权限/
//   token/registration/legacy ticket；README/DESIGN 归文档 owner。
// 2026-11-27（0.2.5，round13，schema 契约）：scaffold 的 mode/source 可选参数删除 `required:false`
//   （宿主规则：required 出现时必须为 true；否则 register 报 unsupported JSON schema）。其它 schema/逻辑不变。
//
// 边界（与 DESIGN.md §4 一致）：
//   · 只管「经过工具调用的 shell 命令」。用户自己开终端、子会话以外的进程不在此列。
//   · 拒绝必须带出口（GUIDANCE）。判不了的一律放行并记台账，避免误伤。
//   · 不自动 verify、不自动改 plan.json —— 前者要花钱，后者要过方案审计。
//   · 任何异常都不抛出到宿主：插件坏了最多退化成「不拦」，不能让会话起不来。
import fs from 'node:fs/promises'
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  ACCEPTANCE_HINTS,
  CAPABILITIES,
  SHELL_TOOLS,
  adapterFixture,
  adapterSkeleton,
  classify,
  commandOf,
  gapReport,
  isRoutineUnknownCommand,
  ledgerLine,
  resolveScaffoldMode,
  turnReminderText,
  validToolId,
} from './catalog-core.mjs'
import { adoptExistingTool } from './adopt.mjs'

export const name = 'tool-catalog'
export const inject = ['agents']

const run = promisify(execFile)
const VERSION = '0.2.5'
const REGISTRY = 'AutoDL实验/框架/contracts/tool_registry.json'

/** 根目录判定：会话工作目录在项目根之内（大小写不敏感，Windows 路径统一成正斜线）。 */
function insideProject(root, cwd) {
  if (typeof cwd !== 'string' || cwd === '') return false
  const norm = (value) => path.resolve(value).replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '')
  const base = norm(root)
  const target = norm(cwd)
  return target === base || target.startsWith(base + '/')
}

/** 从 profile 目录解析 dsh-tools（与 dsh-status-review 相同的取法）。 */
function resolveProfileDir(ctx, explicit) {
  if (typeof explicit === 'string' && explicit !== '') {
    if (!path.isAbsolute(explicit)) throw new Error('tool-catalog 的 profileDir 必须是绝对路径。')
    return explicit
  }
  const patchPath = ctx?.get?.('profileContext')?.patchPath
  if (typeof patchPath === 'string' && patchPath !== '') {
    const dir = path.dirname(patchPath)
    if (path.isAbsolute(dir)) return dir
  }
  const env = process.env.DSH_PROFILE_DIR
  if (typeof env === 'string' && env !== '') return env
  throw new Error('tool-catalog 无法确定 profile 目录：config.profileDir / profileContext.patchPath / DSH_PROFILE_DIR 均缺失。')
}

async function loadTools(profileDir) {
  const require = createRequire(path.join(profileDir, 'package.json'))
  return import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href)
}

const SYSTEM_PROMPT = [
  '高风险动作只有三种合法形态：① python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp <exp> --print-ssh 过前置；',
  '② python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp <exp> --action <动作id> --execute 执行已审计划动作；',
  '③ 安全停机（autodl.ps1 power_off · safety-stop · safety-cancel · Stop-Process · shutdown）直接执行，不等登记。',
  '⛔ 不得直接调用平台开机接口、不得直接 ssh/scp/paramiko 连远端、不得直接跑专题自写的启动脚本（带 --machine/--min-on/--serve-lora 那一类）。',
  '要开机器或连远端而登记表里没有对应工具时：先调 tool_catalog_gap 看缺口；补工具先复用已有脚本 ——',
  '  仓库里已有实现 ⇒ python -X utf8 -B AutoDL实验/tool/tool_registry.py register --id <工具id> --path "<仓库内脚本>" ' +
    '--purpose "<一句话用途>" --capability <能力>（路径含空格要加引号；或 tool_catalog_scaffold 的 mode=adopt，不重写、不覆盖）；',
  '  确实没有实现 ⇒ tool_catalog_scaffold（默认 mode=new）新建骨架。两条路线都只到「试验中」，默认都要 verify 才能进计划动作。' +
    '唯一例外：已审冻结的精确动作 + 真人当前请求的一次性首次验证许可，经 tool_exec 执行一次；失败/超时不重试、不自动 verify、不改计划/扩大费用。',
  '只读诊断（rsh 的 log/proc/stat 一类）已经落地：按 tool_exec 的冻结动作 + 精确形状执行；只跳研究审计/门槛/launch record，不跳 owner/source。不要自写 remote 脚本，也不要直连远端。',
  '⛔ 不自动 verify、不自动重试（失败/超时也不重试）、不自动改计划动作/扩大费用：真机验证要花钱（须用户授权），写计划要过方案审计（M7）。' +
    'prepare/authorize/status 只本地记录，不是执行入口；M12 沉默通道未实现，不能替代真人批准。',
  '语义验收：启动≠训练成功（进程起来/请求返回不算跑通 —— 要查产物是否真的更新/保存，回收包核完整性与 sha，能不能加载/可用还要另验；完成标记只当线索）；' +
    '登记不等于已验证（experimental 或源码漂移默认拒；只有已审冻结的精确动作 + 真人当前的一次性首次验证许可可经 tool_exec 执行一次，失败/超时不重试、不自动 verify）；' +
    'marker 只触发取包，不证明训练或权重成功；输出不足就继续取证或修复，别把缺证据当成功。',
  '规则正文在 AutoDL实验/框架/TOOL_CATALOG.md；本插件只做强制与提示，冲突时以那份为准。',
].join('\n')

export function apply(ctx, config = {}, { catalog, acceptsRoot, canRegister, canScaffold } = {}) {
  if (config.enabled === false) return
  if (typeof config.projectRoot !== 'string' || !path.isAbsolute(config.projectRoot)) {
    throw new Error('tool-catalog 必须配置项目根绝对路径。')
  }
  const root = config.projectRoot
  const rootCanonical = (() => {
    try {
      return realpathSync(root)
    } catch {
      return path.resolve(root)
    }
  })()
  const diagnosticsDir = path.join(root, 'temp/tool_catalog_plugin')
  const ledgerDir = path.join(root, 'temp/tool_catalog_ledger')
  const states = new Map()
  let defineToolRef

  // 多实例/多 workspace 安全（round7）：注册表按「canonical root + session」键；守卫活性用
  // per-session token 而不是全局票号 —— 新实例的守卫**注册成功后**才写 token，
  // 注册失败则旧 token 仍在，旧守卫继续生效，不会静默弃权。
  const regKey = Symbol.for('dsh.tool-catalog.registrations')
  const regs = (globalThis[regKey] ??= { bySession: new Map(), nextToken: 0 })
  const slotFor = (sessionId) => {
    const key = `${rootCanonical}|${sessionId}`
    let slot = regs.bySession.get(key)
    if (!slot) regs.bySession.set(key, (slot = { key, root: rootCanonical, session: sessionId }))
    return slot
  }
  const slotOf = (sessionId) => regs.bySession.get(`${rootCanonical}|${sessionId}`)
  const disposePrevious = (sessionId, kind) => {
    const slot = slotOf(sessionId)
    const disposer = slot?.[kind]
    if (typeof disposer !== 'function') return false
    try {
      disposer()
    } catch (error) {
      mark('dispose-failed', { session: sessionId, kind, reason: String(error?.message ?? error) })
    }
    delete slot[kind]
    return true
  }

  const mark = (kind, data = {}) => {
    try {
      mkdirSync(diagnosticsDir, { recursive: true })
      const line = JSON.stringify({ at: new Date().toISOString(), kind, ...data }) + '\n'
      appendFileSync(path.join(diagnosticsDir, 'events.jsonl'), line)
    } catch {
      /* 诊断失败不改数据面 */
    }
  }
  const ledger = (line) => {
    try {
      mkdirSync(ledgerDir, { recursive: true })
      const name = (line.session || 'unknown').replace(/[^A-Za-z0-9_-]/g, '_') + '.jsonl'
      appendFileSync(path.join(ledgerDir, name), JSON.stringify(line) + '\n')
    } catch (error) {
      mark('ledger-failed', { reason: String(error?.message ?? error) })
    }
  }

  // 2026-12-02（FRAMEWORK_EXPECTATIONS §15.6）：缺口出口直接指向可执行的修复闭环（framework_repair），
  // ⛔ 不新造独立 repair 台账 —— 状态只在 frameworkRepair 的单一案件里。服务不在就如实说，不假装能派工。
  function repairHint(capability) {
    let service
    try {
      service = typeof ctx.get === 'function' ? ctx.get('frameworkRepair', false) : undefined
    } catch {
      service = undefined
    }
    if (!service || typeof service.submit !== 'function') {
      return {
        available: false,
        note: '宿主没有 frameworkRepair 服务（install/dsh-framework-repair 未部署/未加载）：本缺口只能按现有路线登记或新建骨架；⛔ 不另建 repair 台账。',
      }
    }
    return {
      available: true,
      tool: 'framework_repair',
      how: 'framework_repair action=submit（同一 problem_key 自动复用同一修复子会话，不重复派工）',
      input_template: {
        scope: `tool-catalog:${capability}`,
        capability,
        original_operation: '<填你刚失败的原命令（原样；主 agent 复试按它逐字匹配）>',
        error_output: '<填原错误输出原文片段>',
        continue_at: '<填原操作的继续位置>',
      },
      boundary: '修复子会话先搜仓库代码/工具/文档、复用优先，再改并真跑测试；它的回传最多到 ready-for-parent-retry（⛔ 不等于恢复），恢复要你用原命令复试成功并调 action=retry_result 登记。',
    }
  }

  let disposed = false
  async function mount(agent) {
    if (disposed) return
    const id = agent?.session?.id
    if (!id || states.has(id)) return
    const header = agent?.session?.header
    if (!insideProject(root, header?.cwd)) return
    if (acceptsRoot && ctx.agents.roots().includes(agent) && !acceptsRoot(agent)) return
    const state = { agent, id, isRoot: false, denied: 0, deniedClasses: {}, unknown: 0, controlled: 0, reminded: false }
    states.set(id, state)
    try {
      // 工具是加分项，守卫才是主职：defineTool 拿不到也要把拦截挂上。
      let defineTool = defineToolRef
      if (!defineTool) {
        try {
          defineTool = defineToolRef = (await loadTools(resolveProfileDir(ctx, config.profileDir))).defineTool
        } catch (error) {
          mark('tools-unavailable', { session: id, reason: String(error?.message ?? error) })
        }
      }
      // 热加载时旧实例挂在会话上的注册不一定被回收；本实例的 disposer 存在 apply 作用域的
      // regs（Symbol.for 全局表）里，下一次 apply/mount 先撤旧的再挂新的
      // （同一会话重复 mount 也不会撞「工具名已注册」）。
      if (disposed || states.get(id) !== state) return
      state.owned = new Map()
      const fiber = agent.ctx.inject(['tools', 'systemPrompt'], (scoped) => {
        if (disposed || states.get(id) !== state) return
        // round7：先注册新的、成功后才撤旧的 —— 任一步失败时旧注册仍然生效，不能出现
        // 「新 guard 没挂上、旧 guard 又被撤掉」的空窗。
        const token = (regs.nextToken += 1)
        try {
          const spec = { name: 'tool-catalog', order: 951, text: catalog ? '本工作区的工具集只支持查询和试验登记。优先复用已有脚本。登记不代表验证或授权。没有受控执行器，不得直接执行高风险动作。安全停机不受限。' : SYSTEM_PROMPT }
          const disposer = scoped.systemPrompt.section(spec)
          const slot = slotFor(id)
          if (typeof disposer === 'function') {
            const old = slot.prompt
            state.owned.set('prompt', disposer)
            slot.prompt = disposer
            slot.promptSpec = spec
            if (typeof old === 'function') {
              try {
                old()
              } catch (error) {
                mark('dispose-failed', { session: id, kind: 'prompt', reason: String(error?.message ?? error) })
              }
            }
          }
        } catch (error) {
          mark('prompt-register-failed', { session: id, reason: String(error?.message ?? error) })
        }

        try {
          const guardDisposer = scoped.tools.guard((exec) => {
            try {
              // 只有「本实例的 token 仍是该会话的 guardToken」时动手。旧实例在热加载后 token 被替换、
              // 自然弃权；若本实例注册失败则 token 不变，旧守卫继续生效（round7 P2-3）。
              if (slotOf(id)?.guardToken !== token) return
              if (!exec || !SHELL_TOOLS.has(exec.name)) return
              const command = commandOf(exec.arguments)
              const verdict = classify(command)
              const line = ledgerLine({ session: id, tool: exec.name, verdict, command })
              ledger(line)
              if (verdict.allow) {
                if (verdict.klass === 'controlled') state.controlled += 1
                // 2026-12-15：用原始完整 command 判定（不是 ledger 里截断的字段）；只影响 unknown 计数。
                if (verdict.klass === 'unknown' && !isRoutineUnknownCommand(command)) state.unknown += 1
                return
              }
              state.denied += 1
              // 2026-12-02：按真实分类计数 —— 只有 direct-power-on/direct-remote/... 才算确认高风险；
              // composite-unlisted 是格式/白名单拒绝，不能写成「高风险动作被拒」。
              // 2026-12-15：同次拒绝已由上面的 ledger 记一行，不再重复 mark('denied')；失败诊断仍保留。
              state.deniedClasses[verdict.klass] = (state.deniedClasses[verdict.klass] ?? 0) + 1
              return verdict.message
            } catch (error) {
              // 守卫自己坏了：放行并留痕，不能把会话卡死。
              mark('guard-error', { session: id, reason: String(error?.message ?? error) })
            }
          })
          const slot = slotFor(id)
          const old = slot.guard
          slot.guard = typeof guardDisposer === 'function' ? guardDisposer : null
          state.owned.set('guard', slot.guard)
          state.guardToken = token
          slot.guardToken = token
          if (typeof old === 'function') {
            try {
              old()
            } catch (error) {
              mark('dispose-failed', { session: id, kind: 'guard', reason: String(error?.message ?? error) })
            }
          }
          mark('guard-registered', { session: id, token })
        } catch (error) {
          // 注册失败：不动 slot.guardToken，旧守卫继续生效。
          mark('guard-register-failed', { session: id, token, reason: String(error?.message ?? error) })
        }

        // 工具：保存旧 definition，注册失败时尽量还原；失败只记一笔，绝不中断 inject 回调。
        const registerTool = (kind, definition) => {
          
          if (!defineTool || (kind==='scaffoldTool' && canRegister && !canRegister(agent))) return
          const slot = slotFor(id)
          const old = slot[kind]
          const oldDefinition = slot[`${kind}Definition`]
          try {
            if (typeof old === 'function') old()
            const disposer = scoped.tools.register(defineTool(definition))
            slot[kind] = typeof disposer === 'function' ? disposer : null
            state.owned.set(kind, slot[kind])
            slot[`${kind}Definition`] = definition
            mark('tool-registered', { session: id, tool: definition.name })
          } catch (error) {
            mark('tool-register-failed', { session: id, tool: definition.name, reason: String(error?.message ?? error) })
            // 尝试还原旧 definition（可失败；不无限重试、不加框架）。
            if (typeof oldDefinition === 'object' && oldDefinition !== null) {
              try {
                const restored = scoped.tools.register(defineTool(oldDefinition))
                slot[kind] = typeof restored === 'function' ? restored : null
                state.owned.set(kind, slot[kind])
                slot[`${kind}Definition`] = oldDefinition
                mark('tool-restored', { session: id, tool: definition.name })
              } catch (restoreError) {
                slot[kind] = null
                mark('tool-lost', { session: id, tool: definition.name, reason: String(restoreError?.message ?? restoreError) })
              }
            } else {
              slot[kind] = null
              mark('tool-lost', { session: id, tool: definition.name, reason: 'no previous definition to restore' })
            }
          }
        }

        if (catalog && !ctx.agents.roots().includes(agent)) return
        function requireOwner(exec, kind) {
          if (!catalog) return
          if (disposed || states.get(id) !== state || exec?.agent !== agent || ctx.agents.get(agent.id) !== agent ||
              !ctx.agents.roots().includes(agent) || !insideProject(root, agent.session.header?.cwd) ||
              !state.owned.has(kind) || state.owned.get(kind) !== slotOf(id)?.[kind]) throw new Error('catalog: inactive or foreign session')
        }
        registerTool('gapTool', {
          name: 'tool_catalog_gap',
          description: '查某个高风险能力在工具集登记表里有没有现在可用的工具（只读磁盘核验 sha256/证据文件，不执行目标脚本）。',
          parameters: {
            capability: { type: 'string', required: true, description: `之一：${CAPABILITIES.join(' / ')}` },
          },
          output: { schema: { type: 'string' }, render: (_a, value) => [{ type: 'text', text: value }] },
          async execute(args, exec) {
            requireOwner(exec, 'gapTool')
            const capability = String(args.capability ?? '').trim()
            if (!CAPABILITIES.includes(capability)) throw new Error(`capability 必须是 ${CAPABILITIES.join(' / ')} 之一`)
            if (catalog) return JSON.stringify(await catalog.gap(capability))
            const registry = JSON.parse(readFileSync(path.join(root, REGISTRY), 'utf8'))
            return JSON.stringify({ ...gapReport(registry, capability, { root }), repair: repairHint(capability) }, null, 2)
          },
        })

        registerTool('scaffoldTool', {
          name: 'tool_catalog_scaffold',
          description: catalog ? 'new 创建未实现的骨架，adopt 只登记已有脚本。两者均仅登记为试验中，不验证、不执行。' :
            '补工具用。mode=new（默认）生成仓库内适配器骨架与无网络夹具并登记成「试验中」；' +
            'mode=adopt 只把仓库里已有脚本登记成「试验中」，不写、不覆盖任何文件。两种模式都不做真机验证、不改计划动作。',
          parameters: {
            id: { type: 'string', required: true, description: '工具 id（小写字母开头，数字与横线，3–40 字符）' },
            capability: { type: 'string', required: true, description: `之一：${CAPABILITIES.join(' / ')}` },
            purpose: { type: 'string', required: true, description: '一句话用途，写进文件头与登记表' },
            // 宿主 schema 契约：可选参数**不能出现** required:false（出现时必须是 true）。
            // 2026-11-27 实装时 `required:false` 让 scaffold 在所有会话注册失败，见 round13。
            mode: { type: 'string', description: 'new（默认，新建骨架）| adopt（只登记已有脚本，不写文件）' },
            source: { type: 'string', description: 'adopt 用：仓库内已有脚本相对路径，例如 AutoDL实验/tool/collect_run.py；只给 source 也按 adopt 处理' },
          },
          output: { schema: { type: 'string' }, render: (_a, value) => [{ type: 'text', text: value }] },
          async execute(args, exec) {
            requireOwner(exec, 'scaffoldTool')
            if (canScaffold && !canScaffold(agent)) throw new Error('catalog: current topic owner required')
            const id = String(args.id ?? '').trim()
            const capability = String(args.capability ?? '').trim()
            const purpose = String(args.purpose ?? '').trim()
            if (!validToolId(id)) throw new Error('id 必须小写字母开头、只含数字与横线、3–40 字符。')
            if (!CAPABILITIES.includes(capability)) throw new Error(`capability 必须是 ${CAPABILITIES.join(' / ')} 之一`)
            if (purpose === '') throw new Error('purpose 不能为空。')
            const resolved = resolveScaffoldMode({ mode: args.mode, source: args.source })
            if (resolved.problems.length > 0) throw new Error(resolved.problems.join(' '))
            // adopt：仓库里已有实现 —— 只登记，不写任何文件（先手写过实现的场景走这条）。
            if (catalog) return JSON.stringify(await catalog.register({id, capability, purpose, mode: resolved.mode, source: String(args.source ?? '').trim()}))
            if (resolved.mode === 'adopt') {
              const adopted = await adoptExistingTool({
                root,
                id,
                capability,
                purpose,
                source: String(args.source ?? '').trim(),
              })
              mark('scaffold-adopt', { session: agent.session.id, id, ok: adopted.ok, source: adopted.source ?? '', status: adopted.status })
              return JSON.stringify({ ...adopted, repair: repairHint(capability) }, null, 2)
            }
            const at = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' +08:00'
            const spec = { id, capability, purpose, at, session: agent.session.id }
            const adapterPath = path.join(root, 'AutoDL实验/tool', `${id}.py`)
            const fixturePath = path.join(root, 'AutoDL实验/tool', `test_${id}.py`)
            if (existsSync(adapterPath) || existsSync(fixturePath)) {
              throw new Error(
                `已存在同名文件，拒绝覆盖：${adapterPath}。` +
                  '如果那个文件已经实现了能力，改用 mode=adopt + source=<该文件> 直接登记（不重写）；' +
                  '如果它只是同名但没实现，换个 id 再建。',
              )
            }
            await fs.writeFile(adapterPath, adapterSkeleton(spec), { flag: 'wx' })
            await fs.writeFile(fixturePath, adapterFixture(spec), { flag: 'wx' })

            let fixture = 'fail'
            let fixtureOutput = ''
            try {
              const py = process.env.PYTHON ?? 'python'
              const result = await run(py, ['-X', 'utf8', '-B', path.join('AutoDL实验/tool', `test_${id}.py`)], {
                cwd: root,
                timeout: 120000,
                windowsHide: true,
              })
              fixture = /FIXTURE=PASS/.test(result.stdout ?? '') ? 'pass' : 'fail'
              fixtureOutput = String(result.stdout ?? '').slice(-2000)
            } catch (error) {
              fixtureOutput = String(error?.stdout ?? error?.message ?? error).slice(-2000)
            }
            if (fixture !== 'pass') {
              return JSON.stringify(
                {
                  id,
                  mode: 'new',
                  status: 'fixture-failed',
                  fixture: fixtureOutput,
                  note: '夹具没通过，未登记。先修适配器，再重跑夹具；若仓库里本来就有实现，改用 mode=adopt。',
                  files: [`AutoDL实验/tool/${id}.py`, `AutoDL实验/tool/test_${id}.py`],
                  acceptance_hints: [...ACCEPTANCE_HINTS],
                  repair: repairHint(capability),
                },
                null,
                2,
              )
            }
            let registered = false
            let registerOutput = ''
            try {
              const py = process.env.PYTHON ?? 'python'
              const result = await run(
                py,
                [
                  '-X', 'utf8', '-B', 'AutoDL实验/tool/tool_registry.py', 'register',
                  '--id', id,
                  '--path', `AutoDL实验/tool/${id}.py`,
                  '--purpose', purpose,
                  '--capability', capability,
                ],
                { cwd: root, timeout: 120000, windowsHide: true },
              )
              registered = /"ok":\s*true/.test(result.stdout ?? '')
              registerOutput = String(result.stdout ?? '').slice(-2000)
            } catch (error) {
              registerOutput = String(error?.stdout ?? error?.stderr ?? error?.message ?? error).slice(-2000)
            }
            return JSON.stringify(
              {
                id,
                mode: 'new',
                capability,
                fixture: 'pass',
                registered,
                status: registered ? 'experimental' : 'registered-failed',
                registerOutput,
                wroteFiles: [`AutoDL实验/tool/${id}.py`, `AutoDL实验/tool/test_${id}.py`],
                acceptance_hints: [...ACCEPTANCE_HINTS],
                repair: repairHint(capability),
                next: [
                  '本模式只新建骨架、没有覆盖任何已有文件；如果仓库里本来就有实现，用 mode=adopt + source=<脚本>（不重写）。',
                  '真机验证要开机花钱 ⇒ 需用户明确授权后才做。',
                  '拿到真机证据后再 tool_registry.py verify --id <id> --evidence <文件> --scope "<范围>"。',
                  '工具可用于执行前，还要把动作写进计划 research.implementation.tool_actions（需过方案审计，M7）。',
                  '本工具不自动 verify、不自动重试（失败/超时也不重试）、不自动改计划/扩大费用；' +
                  '未通过已审冻结的精确动作 + 真人当前一次性首次验证许可（或真机 verify）前，仍不能当已验证。',
                ],
              },
              null,
              2,
            )
          },
        })
      })
      if (fiber !== undefined) state.fiber = fiber
      state.isRoot = (() => {
        try {
          return ctx.agents.roots().some((candidate) => candidate?.session?.id === id)
        } catch {
          return false
        }
      })()
      mark('mounted', { session: id, isRoot: state.isRoot })
    } catch (error) {
      mark('mount-failed', { session: id, reason: String(error?.message ?? error) })
      states.delete(id)
    }
  }

  ctx.on('agent/created', async ({ agent }) => {
    try {
      await mount(agent)
    } catch (error) {
      mark('created-hook-failed', { reason: String(error?.message ?? error) })
    }
  })

  // 轮末：本回合被拦过或判不了过，但没有一次走受控入口 ⇒ 提醒一次（不阻断）。
  // 提醒口径（2026-11-27）：unknown 只说「需人工判断」，不暗示高风险；本地只读分析不计入。
  // round5（独立复核 P2-2）：计数与 reminded **按轮**清零 —— 否则这个会话只要用过一次 tool_exec，
  // 之后所有回合都不再提醒，文案里的「本回合 N 条」也会变成累计值。
  ctx.on('agent/turn-stopping', async ({ agent, signal }) => {
    const state = states.get(agent?.session?.id)
    try {
      // 2026-12-21（用户本地要求）：轮末回执提醒默认仍开，配置 turnReminder:false 时不再往会话推这条消息。
      // 只关这条通知：命令守卫、拒绝文案与 unknown 台账照旧，判定权限没有任何放宽。
      if (config.turnReminder === false) return
      if (!state || !state.isRoot || signal?.aborted) return
      if (state.reminded) return
      const text = turnReminderText({ denied: state.denied, unknown: state.unknown, controlled: state.controlled, deniedClasses: state.deniedClasses })
      if (text === null) return
      state.reminded = true
      agent.steer({
        id: `tool-catalog-${Date.now()}`,
        role: 'user',
        content: [
          {
            type: 'text',
            text,
          },
        ],
        // 会话格式 v4 只收「生产者自有」的 source.kind，禁字面量 'plugin'（旧 v3 写法）。
        // 写成 'plugin' 会让这行 steer 在落盘编码阶段被拒，整轮以
        // 「format v4 message requires a producer-owned source kind」报失败。
        source: { kind: 'plugin:tool-catalog' },
      })
      mark('turn-reminder', { session: state.id, denied: state.denied, deniedClasses: state.deniedClasses, unknown: state.unknown })
    } catch (error) {
      mark('turn-hook-failed', { reason: String(error?.message ?? error) })
    } finally {
      if (state) {
        state.denied = 0
        state.deniedClasses = {}
        state.unknown = 0
        state.controlled = 0
        state.reminded = false
      }
    }
  })

  function unmount({ agent }) {
    const id = agent?.session?.id
    const state = states.get(id)
    if (!state || state.agent !== agent) return
    states.delete(id)
    const slot = slotOf(id)
    if (slot) {
      for (const [kind, disposer] of state.owned ?? []) {
        if (slot[kind] !== disposer || (kind === 'guard' && slot.guardToken !== state.guardToken)) continue
        delete slot[kind]
        delete slot[`${kind}Definition`]
        if (kind === 'guard') delete slot.guardToken
        if (kind === 'prompt') delete slot.promptSpec
        if (typeof disposer === 'function') disposer()
      }
      if (!slot.guardToken && !slot.guard && !slot.prompt && !slot.gapTool && !slot.scaffoldTool) regs.bySession.delete(slot.key)
    }
    return state.fiber?.dispose?.()
  }
  ctx.on('agent/disposed', unmount)
  ctx.effect(() => async () => {
    disposed = true
    await Promise.all([...states.values()].map(async state => unmount(state)))
  })

  // 启动时把已经活着的会话也挂上（插件是热加载的）。
  const boot = (async () => {
    try {
      if (!defineToolRef) {
        try {
          defineToolRef = (await loadTools(resolveProfileDir(ctx, config.profileDir))).defineTool
        } catch (error) {
          // 拿不到 defineTool 只影响「两个查询/骨架工具」，不影响拦截。
          mark('tools-unavailable', { stage: 'boot', reason: String(error?.message ?? error) })
        }
      }
      for (const agent of ctx.agents.list()) await mount(agent)
      mkdirSync(diagnosticsDir, { recursive: true })
      await fs.writeFile(
        path.join(diagnosticsDir, 'loaded.json'),
        JSON.stringify(
          {
            loadedAt: new Date().toISOString(),
            pid: process.pid,
            version: VERSION,
            projectRoot: root,
            entry: import.meta.url,
            shellTools: [...SHELL_TOOLS],
            capabilities: CAPABILITIES,
            mounted: [...states.keys()],
            // round4：热加载后「工具 handler 仍是旧版」必须有可核对的证据，而不是靠猜。
            // 这里记录本实例实际挂上去的注册数；配合 events.jsonl 的 tool-registered /
            // tool-register-failed / mount-inactive，重载后即可判定是哪一层没接上。
            registrations: (() => {
              const mine = [...regs.bySession.values()].filter((slot) => slot.root === rootCanonical)
              return {
                sessions: mine.length,
                guards: mine.filter((slot) => typeof slot.guard === 'function').length,
                tools: mine.reduce(
                  (sum, slot) => sum + (typeof slot.gapTool === 'function' ? 1 : 0) + (typeof slot.scaffoldTool === 'function' ? 1 : 0),
                  0,
                ),
              }
            })(),
          },
          null,
          2,
        ),
      )
      mark('plugin-ready', { version: VERSION, mounted: states.size })
      return true
    } catch (error) {
      mark('plugin-boot-failed', { reason: String(error?.message ?? error) })
      try {
        mkdirSync(diagnosticsDir, { recursive: true })
        await fs.writeFile(
          path.join(diagnosticsDir, 'loaded.json'),
          JSON.stringify({ loadedAt: new Date().toISOString(), pid: process.pid, version: VERSION, failed: true, reason: String(error?.message ?? error) }, null, 2),
        )
      } catch {
        /* 标记写不出来也只能作罢 */
      }
    }
  })()
  if (catalog) return async () => {
    if (!await boot || disposed || !defineToolRef) throw new Error('catalog unavailable')
    for (const agent of ctx.agents.list()) {
      if (!insideProject(root, agent?.session?.header?.cwd)) continue
      if (acceptsRoot && ctx.agents.roots().includes(agent) && !acceptsRoot(agent)) continue
      const state = states.get(agent.session.id)
      await state?.fiber?.await?.()
      const required = ctx.agents.roots().includes(agent) ? (canRegister && !canRegister(agent) ? ['guard','gapTool'] : ['guard','gapTool','scaffoldTool']) : ['guard']
      if (state?.agent !== agent || !required.every(k => typeof state.owned?.get(k) === 'function' && state.owned.get(k) === slotOf(state.id)?.[k])) throw new Error('catalog registration incomplete')
    }
  }
}
