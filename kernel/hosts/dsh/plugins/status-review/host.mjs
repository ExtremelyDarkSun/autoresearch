// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:08 +08:00)
// LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 17:44 +08:00)
// PURPOSE: 状态复核用的「只读 scribe 子会话」宿主适配器。提供一个真正的 ctx.subagents provider
//          （默认名 status-review-readonly）：子会话是独立 spawn（不继承父记录），setup 里把沙箱
//          钉成 read-only，并把可见工具求交成 read/glob/grep 白名单；另外提供 runScribe() 一次性
//          「起子会话→等结果→取证据→释放」的封装，回传子会话里 read 工具**真正显示过的行**
//          （observedLines + 行号跨度 + 实际沙箱模式），便于主 index 逐行核对它确实读过证据，
//          而不是只信它自述的 sources_read。
// ORIGIN: 接口来自只读核对（行号指 %USERPROFILE%\.dsh\profiles\node_modules\@deepseek-ai\ 下的
//         src/*.ts）：provider 契约 dsh-subagent/src/types.ts:130-136,308-334,344-390；
//         ctx.subagents.start 发布 catalog dsh-subagent/src/index.ts:559-589 与 catalog.ts:143-164；
//         in-process driver 的 create/setup/drive/cancel/dispose 合同
//         dsh-subagent-in-process-driver/src/index.ts:104-238（本文件按该合同重写 start/drive：
//         startInProcessRun 不暴露 setup 注入点，无法在首轮前钉 sandbox 模式，故只复用它的导出助手）；
//         child setup 助手 dsh-subagent/src/child-agent.ts:32,75,111,157；
//         setSandboxMode dsh-sandbox-policy/src/session-mode.ts:53；
//         tools.restrict 语义 dsh-tools/src/index.ts:1097-1124（未知工具名直接抛，故必须先求交）；
//         read 参数与 tool/result meta dsh-tool-fs/src/read.ts:81-84,124-133、read-render.ts:69-71,192-203。
// CUMULATIVE-DELTA: 七版（2026-11-20 17:44）。runScribe 有限等待：start/result 都与取消信号赛跑，
//                   迟到的 start（fulfill）登记 dispose、reject 吞掉；result 悬挂时不再 await，迟到结果只补一次
//                   幂等释放；dispose 有有限宽限（默认 5s，可传 disposeGraceMs），超时如实报
//                   SCRIBE_DISPOSE_FAILED/reason 而不假装「已停」；预取消直接拒且不 spawn；所有未 await 的
//                   promise 都挂 catch，杜绝 unhandledRejection；超时/取消错误带 reason=timeout|aborted，
//                   文案明确「已发取消信号，但不保证后台任务已真正停止」。
//                   六版：readObservations 行级证据 + read-only 断言；五版：profile 目录链（config.profileDir >
//                   ctx.get('profileContext').patchPath 目录 > DSH_PROFILE_DIR，SDK 缓存按 profile 分桶）；
//                   四版：visibleToolNames 撤掉「scoped 失败退全局」，先 scopeOf 确认再枚举；三版：PTC 断言。
//                   二版（2026-11-20 17:16）。readObservations 改成行级证据：新增
//                   observedLines:[{number,text}]，只认 meta.lines（严格 number:int>=1 + text:string）
//                   或正文逐行还原（保留空白、丢弃 maxLineLength 截断行），startLine/endLine 只表示
//                   观测到的首尾行（无行即 null），不再用 min/max 假装整段读过——跳号/缺页/旧正文
//                   交给主 core 逐行比对与当前全文。白名单求交必须含 read，否则拒启动（读不到证据的
//                   子会话没有意义）。runScribe 额外返回验收诊断 sandboxMode（实际生效模式，非
//                   read-only 即抛 SCRIBE_NOT_READONLY）与 tools（子 Agent 真正可见的工具名）。
//                   首版只做：provider 注册、runScribe 封装、readObservations 三来源区间提取。
//                   不 bare-import 官方包：按 DSH_PROFILE_DIR 用 createRequire 解析再 dynamic import
//                   （profile symlink 会 realpath 回 repo，bare import 解析不到依赖）。
//                   不启动任何真实模型调用；真实链路留给主 index 与 live probe。

import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import path, { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** 默认 provider 名：主 index / 调用方都用这个名字走 ctx.subagents.start。 */
export const DEFAULT_PROVIDER_NAME = 'status-review-readonly'
/** 只读白名单：子会话最终可见且可执行的工具只有这三个（再与已注册工具求交）。 */
export const READ_ONLY_TOOLS = Object.freeze(['read', 'glob', 'grep'])
/** 明令禁止出现在子会话里的工具（白名单求交天然排除；这里只作文档与诊断）。 */
export const FORBIDDEN_TOOLS = Object.freeze(['pwsh', 'web', 'write', 'edit', 'subagent', 'goal'])

/**
 * read 工具按 maxLineLength 截断单行时追加的后缀（dsh-tool-fs/src/read-render.ts:69-71）。
 * 带这个后缀的行是「截断后的行」，与文件全文无法精确比对，content 兜底还原时丢弃。
 */
const TRUNCATED_LINE_SUFFIX = /\.\.\. \(line truncated to \d+ chars\)$/u

/** provider 名 → runScribe 默认用同一个常量。 */
const PROVIDER_NAME = DEFAULT_PROVIDER_NAME

/** 解析好的宿主 SDK 缓存：按 profile 目录分桶（不同 profile 各一份）。 */
const hostSdkCache = new Map()

/**
 * 解析 profile 目录（官方包的解析根）：显式绝对路径 > `ctx.get('profileContext').patchPath` 的目录 >
 * `DSH_PROFILE_DIR`。三者都缺才失败——不猜、不 hardcode。
 * 注意用 `ctx.get(...)` 而不是 `ctx.profileContext`：Cordis 对未 inject 的服务属性会直接抛
 * （cordis/src/reflect.ts:144），`?.` 兜不住。
 * @param {object | undefined} ctx - 宿主上下文（可为 undefined，此时只看显式值与 env）。
 * @param {string | undefined} explicit - config.profileDir。
 * @returns {string} 绝对 profile 目录。
 */
function resolveProfileDir(ctx, explicit) {
  if (typeof explicit === 'string' && explicit.trim() !== '') {
    if (!path.isAbsolute(explicit)) throw new Error('host: profileDir 必须是绝对路径')
    return explicit
  }
  const patchPath = ctx?.get?.('profileContext')?.patchPath
  if (typeof patchPath === 'string' && patchPath !== '') {
    const dir = path.dirname(patchPath)
    if (path.isAbsolute(dir)) return dir
  }
  const env = process.env.DSH_PROFILE_DIR
  if (typeof env === 'string' && env.trim() !== '') return env
  throw new Error(
    'host: 无法确定 DSH profile 目录（三种来源都缺失：config.profileDir / '
    + "ctx.get('profileContext').patchPath / DSH_PROFILE_DIR）。",
  )
}

/**
 * 以给定 profile 目录建立解析根：profile 的 package.json 是官方依赖的真实可解析位置。
 * @param {string} profileDir - 绝对 profile 目录。
 * @returns {import('node:module').NodeRequire} 以 profile 目录为根的 require。
 */
function profileRequire(profileDir) {
  return createRequire(join(profileDir, 'package.json'))
}

/**
 * 把官方包说明符解析成 file:// URL（供 dynamic import 使用）。跨平台由 pathToFileURL 负责。
 * @param {string} profileDir - 绝对 profile 目录。
 * @param {string} specifier - 例如 '@deepseek-ai/dsh-subagent'。
 * @returns {string} 可直接 import() 的 file URL。
 */
function resolvePackageEntry(profileDir, specifier) {
  const req = profileRequire(profileDir)
  try {
    return pathToFileURL(req.resolve(specifier)).href
  } catch (error) {
    throw new Error(
      `无法从 profile 目录 ${profileDir} 解析 ${specifier}：${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
}

/**
 * 懒加载官方宿主 SDK（只在真正 start 时需要，注册本身保持同步、零 I/O）。
 * 失败不缓存：环境修好后重试仍可成功。缓存按绝对 profile 目录分桶。
 * `scope` 只用于一处安全判定：确认 setup 拿到的 ctx 真的挂在子 Agent 自己的 scope 上
 * （否则 `tools.schemas(scope)` 会静默退回全局视图，可能漏掉 run_code）。
 * @param {string} [profileDir] - 绝对 profile 目录；省略时按 {@link resolveProfileDir} 的顺序解析。
 * @returns {Promise<{ subagent: object, agent: object, llm: object, sandboxPolicy: object, scope: object }>}
 */
export async function loadHostSdk(profileDir) {
  const dir = resolveProfileDir(undefined, profileDir)
  const key = path.resolve(dir).toLowerCase()
  const cached = hostSdkCache.get(key)
  if (cached !== undefined) return cached
  try {
    const [subagent, agent, llm, sandboxPolicy, scope] = await Promise.all([
      import(resolvePackageEntry(dir, '@deepseek-ai/dsh-subagent')),
      import(resolvePackageEntry(dir, '@deepseek-ai/dsh-agent')),
      import(resolvePackageEntry(dir, '@deepseek-ai/dsh-llm')),
      import(resolvePackageEntry(dir, '@deepseek-ai/dsh-sandbox-policy')),
      import(resolvePackageEntry(dir, '@deepseek-ai/dsh-scope')),
    ])
    const sdk = { subagent, agent, llm, sandboxPolicy, scope }
    hostSdkCache.set(key, sdk)
    return sdk
  } catch (error) {
    hostSdkCache.delete(key)
    throw error
  }
}

/** runScribe 的失败：带 code 与已收集到的现场（sessionId / stopReason / output / readObservations）。 */
export class ScribeError extends Error {
  /**
   * @param {string} code - 机器可判的失败码。
   * @param {string} message - 中文原因。
   * @param {{ sessionId?: string, stopReason?: string, output?: string,
   *   readObservations?: unknown[], cause?: unknown }} [details] - 现场快照。
   */
  constructor(code, message, details = {}) {
    super(message)
    this.name = 'ScribeError'
    this.code = code
    if (details.sessionId !== undefined) this.sessionId = details.sessionId
    if (details.stopReason !== undefined) this.stopReason = details.stopReason
    if (details.output !== undefined) this.output = details.output
    if (details.readObservations !== undefined) this.readObservations = details.readObservations
    if (details.dispose !== undefined) this.dispose = details.dispose
    if (details.reason !== undefined) this.reason = details.reason
    if (details.cause !== undefined) this.cause = details.cause
  }
}

/* ------------------------------------------------------------------ *
 * 一、只读 provider
 * ------------------------------------------------------------------ */

/**
 * 构建 provider 对象（不注册）。能力位按真实支持申报：outputSchema=false
 * （本 provider 没有注入结构化运行时；申报 true 会让服务接受结构化请求后失败）。
 * @param {string} name - provider 名。
 * @param {() => Promise<object>} resolveSdk - 取官方 SDK（生产为 loadHostSdk，测试注入替身）。
 * @returns {object} 满足 dsh-subagent SubagentProvider 契约的对象。
 */
function createReadonlyScribeProvider(name, resolveSdk) {
  return {
    name,
    capabilities: {
      agentOptions: true,
      outputSchema: false,
      depthLimit: true,
      toolFilter: true,
      persona: true,
    },
    // 独立 spawn：子会话从零开始，绝不带父会话的完成轮前缀。
    inheritsParentContext: false,
    /**
     * 建立并驱动一次一次性子会话。契约与 dsh-subagent-in-process-driver 相同：
     * 成功返回已发布的 run（id 即子 sessionId，localAgent 是活着的子 Agent），
     * 失败前清理未发布资源；发布后的取消/释放都走返回的 run。
     * @param {object} request - ResolvedSubagentStartRequest（服务已校验能力并附 descriptor）。
     */
    async start(request) {
      return startReadonlyScribe(await resolveSdk(), name, request)
    },
  }
}

/**
 * 注册只读 scribe provider 到 ctx.subagents。
 * @param {object} ctx - 宿主 Cordis 上下文（必须有 subagents 服务）。
 * @param {{ name?: string, sdk?: object, profileDir?: string }} [options] - name 默认
 *   'status-review-readonly'；profileDir 为绝对 profile 目录（省略则按 resolveProfileDir 顺序解析）；
 *   sdk 仅供离线 mock 测试注入，生产不传（不传则在注册时解析出 profileDir，首次 start 时懒加载 SDK）。
 * @returns {{ name: string, provider: object, dispose: () => void }}
 */
export function registerReadonlyScribeProvider(ctx, options = {}) {
  const { name = PROVIDER_NAME, sdk, profileDir } = options ?? {}
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('registerReadonlyScribeProvider: name 必须是非空字符串')
  }
  const subagents = ctx?.subagents
  if (subagents === undefined || typeof subagents.registerProvider !== 'function') {
    throw new Error(
      'registerReadonlyScribeProvider: ctx.subagents 不可用（需要 @deepseek-ai/dsh-subagent 已在宿主装配）',
    )
  }
  // 注册时就把 profile 目录定下来（缺来源立即失败），provider.start 只复用这个闭包。
  const resolved = sdk === undefined ? resolveProfileDir(ctx, profileDir) : undefined
  const resolveSdk = sdk === undefined ? () => loadHostSdk(resolved) : () => Promise.resolve(sdk)
  const provider = createReadonlyScribeProvider(name, resolveSdk)
  const dispose = subagents.registerProvider(provider)
  return { name, provider, dispose }
}

/**
 * 复用官方 in-process 助手创建一个只读子会话，并按官方 run 合同驱动它。
 * 逐段对齐 dsh-subagent-in-process-driver:104-238，差别只有两处：
 * 1) setup 里多出 setSandboxMode(read-only) 与只读工具白名单求交（driver 无 setup 注入点）；
 * 2) 不接 seed / outputSchema / structured（能力位已声明不支持）。
 * catalog 不在这里写：服务在 start 返回后按 localAgent 自行追加（dsh-subagent/src/index.ts:571-589）。
 * @param {object} sdk - 官方 SDK。
 * @param {string} providerName - 诊断用 provider 名。
 * @param {object} request - ResolvedSubagentStartRequest。
 * @returns {Promise<object>} SubagentRun。
 */
async function startReadonlyScribe(sdk, providerName, request) {
  const { subagent, sandboxPolicy } = sdk
  if (request?.outputSchema !== undefined) {
    throw new Error(`${providerName}: 不支持 outputSchema（provider capabilities.outputSchema=false）`)
  }
  subagent.assertSubagentMaxDepth(request.maxDepth)
  if (request.signal?.aborted === true) {
    throw new Error(`${providerName}: subagent 请求在子会话发布前已取消`)
  }
  const parent = request.parent
  if (parent?.ctx?.agents === undefined || typeof parent.ctx.agents.create !== 'function') {
    throw new Error(`${providerName}: 需要真实父 Agent（parent.ctx.agents.create 不可用）`)
  }
  const childDepth = subagent.resolveChildDepth(parent, request.maxDepth)
  const childId = randomUUID()
  // sessionId 是品牌字符串，运行时就是普通 uuid（官方 driver:113 同样只产 uuid）。
  const handle = await parent.ctx.agents.create({
    sessionId: childId,
    parentAgent: parent,
    meta: subagent.childSessionMeta(parent, childDepth, false),
    agentOptions: subagent.resolveChildAgentOptions(parent, request.agentOptions, childDepth),
    signal: request.signal,
    setup: (childCtx, child) => {
      // 只读钉在发布前的 creation window 内：子会话第一次受限调用之前就已生效。
      sandboxPolicy.setSandboxMode(child.session, 'read-only')
      // 先并入父会话的预设组合（父的工具/提示词成为子的祖先层），再按白名单收窄。
      subagent.applyChildComposition(childCtx, parent, { persona: request.persona })
      applyReadonlyToolFilter(sdk, childCtx, child, request, providerName)
      attachDescriptorAppend(childCtx, request.descriptor)
    },
  })
  return drivePublishedRun(sdk, handle, request.signal, request.prompt ?? [], childId)
}

/**
 * 白名单求交后再 restrict：只允许「已注册 ∩ read/glob/grep ∩ 调用方显式 allow − 调用方 deny」。
 * 求交为空直接抛——绝不退化成「放开」。
 *
 * PTC 呈现模式断言：`dsh-tools` 只在 `modeFor(scope) !== 'native'` 时把保留的 `run_code`
 * 传输追加进该 scope 的可见集（src/index.ts:1178-1218），而 `run_code` 不能被 `restrict` 命名、
 * 也不受白名单约束——非 native 的子会话可以借它执行任意代码、绕过只读工具面。`modeFor` 是
 * private（src/index.ts:922），公开面只有 setter `presentAs`（:974），所以这里用**公开投影**
 * 判定：`run_code` 可见 ⇔ 呈现模式不是 native。非 native 一律拒绝启动（fail closed）。
 *
 * 枚举必须以「模型真正会用的那个 scope」（子 Agent 自身）为准：先确认 setup 的 ctx 真的挂在
 * 该 Agent 的 scope 上（`scopeOf(childCtx) === child`），否则 `schemas(scope)` 会静默退回全局
 * 视图、漏掉 run_code。scope 缺失/不一致、或 scoped 枚举抛错，都直接失败——**不做全局回退**。
 * @param {object} sdk - 官方 SDK（需要 `scope.scopeOf`）。
 * @param {object} childCtx - 子 Agent 的创建窗口上下文（已 scoped）。
 * @param {object} child - 子 Agent（同时是它自己的 scope key）。
 * @param {object} request - 启动请求（只读 toolFilter 的 allow/deny）。
 * @param {string} providerName - 诊断用。
 */
function applyReadonlyToolFilter(sdk, childCtx, child, request, providerName) {
  const visible = visibleToolNames(sdk, childCtx, child, providerName)
  if (visible.has('run_code')) {
    throw new Error(
      `${providerName}: 子会话的工具呈现模式不是 native（run_code 传输可见）。`
      + '只读白名单挡不住 run_code，拒绝启动（改用 native 呈现，或先修呈现模式）。',
    )
  }
  const requested = request.toolFilter
  const denied = new Set(Array.isArray(requested?.deny) ? requested.deny : [])
  const requestedAllow = Array.isArray(requested?.allow) ? new Set(requested.allow) : undefined
  const allow = READ_ONLY_TOOLS.filter(tool => visible.has(tool)
    && !denied.has(tool)
    && (requestedAllow === undefined || requestedAllow.has(tool)))
  // 没有 read 的 scribe 等于起了一个读不到证据的会话（主 proof 必拒）：这里先自己失败。
  if (!allow.includes('read')) {
    throw new Error(
      `${providerName}: 只读 scribe 必须能读——求交结果里没有 read`
      + `（求交结果 [${allow.join(', ') || '(空)'}]；子会话可见工具 ${[...visible].sort().join(', ') || '(none)'}）。`
      + '拒绝启动一个读不到证据的复核子会话。',
    )
  }
  childCtx.tools.restrict({ allow })
}

/**
 * 读出子会话当前可见的工具名：**只按子 Agent 自己的 scope 枚举，失败即抛**。
 * 不做「scoped 失败退全局」的回退——全局视图可能是 native 而子 scope 不是，
 * 那会把 run_code 漏成可用（fail open）。scope 标记缺失/不是该 Agent 也直接抛。
 * @param {object} sdk - 官方 SDK（需要 `scope.scopeOf`）。
 * @param {object} childCtx - 创建窗口上下文。
 * @param {object} child - 子 Agent。
 * @param {string} providerName - 诊断用。
 * @returns {Set<string>} 该 scope 可见的工具名。
 */
function visibleToolNames(sdk, childCtx, child, providerName) {
  const tools = childCtx?.tools
  if (tools === undefined || typeof tools.schemas !== 'function') {
    throw new Error(`${providerName}: 子会话没有 tools 服务，无法求交只读白名单`)
  }
  const scopeOf = sdk?.scope?.scopeOf
  if (typeof scopeOf !== 'function') {
    throw new Error(`${providerName}: 官方 SDK 缺少 scope.scopeOf，无法确认子会话的 scope（fail closed）`)
  }
  const scope = scopeOf(childCtx)
  if (scope === undefined || scope === null) {
    throw new Error(`${providerName}: 子会话 ctx 没有 scope 标记，无法枚举作用域工具（不退回全局视图，fail closed）`)
  }
  if (scope !== child) {
    throw new Error(`${providerName}: 子会话 ctx 的 scope 不是该 Agent 本身，无法保证枚举到模型所见工具（fail closed）`)
  }
  // 只有这一步可能抛：scoped 枚举失败必须冒泡，绝不回退。
  const schemas = tools.schemas(scope)
  return new Set(schemas.map(schema => schema.name))
}

/**
 * 在子会话首个 step 进入前追加一次 subagent/descriptor（与官方 driver:80-91 同时机同写法），
 * 让子会话自己的日志也能被判成 one-shot。descriptor 缺省时跳过（直接调 provider.start 的场景）。
 * @param {object} childCtx - 创建窗口上下文。
 * @param {unknown} descriptor - 服务解析出的 descriptor。
 */
function attachDescriptorAppend(childCtx, descriptor) {
  if (descriptor === undefined || descriptor === null) return
  let appended = false
  childCtx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    if (!appended && decision?.kind === 'enter') {
      appended = true
      agent.session.append('subagent/descriptor', descriptor)
    }
    return decision
  })
}

/**
 * 把已发布的子 Agent 包成官方 SubagentRun：一次 turn、一个结果、幂等释放。
 * 逐行对齐 dsh-subagent-in-process-driver:158-209（去掉 structured 分支）。
 * @param {object} sdk - 官方 SDK。
 * @param {{ agent: object, dispose: () => Promise<void> }} handle - agents.create 句柄。
 * @param {AbortSignal} signal - 启动请求的取消信号。
 * @param {object[]} prompt - 子会话首条用户消息内容块。
 * @param {string} childId - 子 sessionId。
 * @returns {object} SubagentRun。
 */
function drivePublishedRun(sdk, handle, signal, prompt, childId) {
  const { llm } = sdk
  const child = handle.agent
  const flags = { cancelled: false }
  const onAbort = () => {
    flags.cancelled = true
    child.cancel({ kind: 'parent' })
  }
  signal.addEventListener('abort', onAbort, { once: true })
  // create 返回前会摘掉 creation-only 监听；发布后补一次检查，避免已取消的请求漏掉取消。
  if (signal.aborted) onAbort()

  const result = (async () => {
    try {
      if (!flags.cancelled) {
        child.followup(llm.createUserMessage({ content: prompt, source: { kind: 'user' } }))
        await child.whenIdle()
      }
      return readChildResult(sdk, child, flags.cancelled)
    } finally {
      signal.removeEventListener('abort', onAbort)
    }
  })()

  return {
    id: childId,
    localAgent: child,
    result,
    async dispose() {
      signal.removeEventListener('abort', onAbort)
      flags.cancelled = true
      const settlements = await Promise.allSettled([handle.dispose(), result])
      const disposal = settlements[0]
      // 结果通道负责报告运行期故障；这里只报告释放已发布句柄失败。
      if (disposal.status === 'rejected') throw disposal.reason
    },
  }
}

/**
 * 从子会话自己的事件后缀读出终态（与官方 driver:212-238 同一判据）。
 * @param {object} sdk - 官方 SDK。
 * @param {object} child - 子 Agent。
 * @param {boolean} cancelled - 是否由取消/释放打断。
 * @returns {{ output: readonly object[], stopReason: string }} SubagentResult。
 */
function readChildResult(sdk, child, cancelled) {
  const own = child.session.ownEvents()
  const lastEnd = sdk.agent.foldConsumedWork(own).end
  const output = sdk.subagent.finalAssistantOutput(own) ?? []
  const recorded = toStopReason(lastEnd?.data?.reason)
  return {
    output,
    stopReason: cancelled && recorded !== 'completed' ? 'aborted' : recorded,
  }
}

/**
 * 会话 turn 结束原因 → subagent 终态词表（照抄 driver:50-67）。
 * @param {{ kind?: string } | undefined} reason - turn/end 的 reason。
 * @returns {string} SubagentStopReason。
 */
function toStopReason(reason) {
  switch (reason?.kind) {
    case 'completed': return 'completed'
    case 'max-tokens': return 'max-tokens'
    case 'aborted': return 'aborted'
    // 前置拒绝丢弃了已领取的提示：任务被拒，调用方不能当成功。
    case 'blocked': return 'refusal'
    case 'error':
    case 'interrupted':
    default: return 'error'
  }
}

/* ------------------------------------------------------------------ *
 * 二、一次性封装 runScribe
 * ------------------------------------------------------------------ */

/**
 * 起一个只读 scribe 子会话，等它跑完，取输出与真实 read 观测，并一定释放。
 * 正常返回即「子会话 completed」；超时/外部取消/非 completed/释放失败一律抛 ScribeError
 * （错误对象上带同一份 sessionId / stopReason / output / readObservations），绝不把失败当成功返回。
 *
 * 有限等待（七版）：`start` 与 `result` 都与「外部信号 + timeoutMs」赛跑，迟到者被收尾而不是无限 await；
 * `dispose` 有有限宽限（`disposeGraceMs`，默认 5000ms），超时如实报 SCRIBE_DISPOSE_FAILED 且
 * `error.dispose === 'timeout'`。所有放弃等待的 promise 都挂 catch，杜绝 unhandledRejection。
 * 取消/超时只陈述「已发取消信号，但不保证后台任务已真正停止」——不伪造「已停止」，也不发结果。
 * @param {object} ctx - 宿主上下文（需要 subagents 服务）。
 * @param {{ parent: object, prompt: string | object[], signal?: AbortSignal, timeoutMs?: number,
 *   disposeGraceMs?: number, agentOptions?: object, label?: string, provider?: string }} options - 运行参数。
 *   parent 必须是真实父 Agent；prompt 是纯文本或内容块数组；timeoutMs 是协作超时（毫秒）；
 *   disposeGraceMs 是释放宽限（毫秒，默认 5000）。
 * @returns {Promise<{ sessionId: string, output: string, stopReason: string,
 *   readObservations: object[], session: object, sandboxMode: string, tools: string[] | null }>}
 *   子会话输出（所有 text 块拼接）、终态、真实 read 观测、子会话对象本身（活对象，禁止序列化），
 *   以及两项验真诊断：实际生效的沙箱模式（必须 read-only，否则抛 SCRIBE_NOT_READONLY）与子 Agent
 *   真正可见的工具名（排序；取不到为 null）。
 */
export async function runScribe(ctx, options = {}) {
  const {
    parent,
    prompt,
    signal,
    timeoutMs,
    disposeGraceMs,
    agentOptions,
    label = 'status-review-scribe',
    provider = PROVIDER_NAME,
  } = options ?? {}
  if (ctx?.subagents === undefined || typeof ctx.subagents.start !== 'function') {
    throw new ScribeError('SCRIBE_UNAVAILABLE', 'runScribe 需要 ctx.subagents（subagent 服务未装配）')
  }
  if (parent === undefined || parent === null) {
    throw new ScribeError('SCRIBE_NO_PARENT', 'runScribe 需要真实父 Agent（parent 缺失）')
  }
  const content = promptContentOf(prompt)
  if (textOf(content).trim() === '') {
    throw new ScribeError('SCRIBE_EMPTY_PROMPT', 'runScribe 的 prompt 不能为空')
  }
  if (timeoutMs !== undefined && (!Number.isFinite(timeoutMs) || timeoutMs <= 0)) {
    throw new ScribeError('SCRIBE_BAD_TIMEOUT', `runScribe 的 timeoutMs 必须是正有限数，收到 ${String(timeoutMs)}`)
  }
  const graceMs = Number.isFinite(disposeGraceMs) && disposeGraceMs > 0 ? disposeGraceMs : DISPOSE_GRACE_MS
  // 取消早于启动：直接拒，绝不 spawn。
  if (signal?.aborted === true) {
    throw new ScribeError(
      'SCRIBE_ABORTED',
      'scribe 请求在启动前已被取消；未创建子会话，未发布任何结果',
      { reason: 'aborted' },
    )
  }

  const controller = new AbortController()
  const state = { timedOut: false, aborted: false }
  let timer
  const onAbort = () => {
    state.aborted = true
    controller.abort(signal?.reason)
  }
  if (signal !== undefined && signal !== null) signal.addEventListener('abort', onAbort, { once: true })
  if (timeoutMs !== undefined) {
    timer = setTimeout(() => {
      state.timedOut = true
      controller.abort(new Error(`scribe 运行超过 ${timeoutMs}ms`))
    }, timeoutMs)
  }
  const release = () => {
    if (timer !== undefined) clearTimeout(timer)
    if (signal !== undefined && signal !== null) signal.removeEventListener('abort', onAbort)
  }

  // ① start 与取消赛跑：迟到的 start 由「fulfill 就 dispose、reject 就吞掉」收尾，绝不 unhandled。
  const startPromise = ctx.subagents.start(provider, {
    label,
    prompt: content,
    parent,
    signal: controller.signal,
    ...agentOptions === undefined ? {} : { agentOptions },
  })
  const started = await raceSignal(startPromise, controller.signal)
  if (started.kind === 'aborted') {
    startPromise.then(
      lateRun => { void disposeQuietly(lateRun, graceMs) },
      () => {},
    )
    release()
    throw timeoutOrAbortError(state, timeoutMs, { started: 'unconfirmed', dispose: 'unconfirmed' })
  }
  if (started.kind === 'error') {
    release()
    throw started.error
  }
  const run = started.value
  const session = run?.localAgent?.session

  // ② result 与取消赛跑：不再无限等一个悬挂的 result；迟到结果只用于补一次释放。
  const racedResult = await raceSignal(run.result, controller.signal)
  const result = racedResult.kind === 'value' ? racedResult.value : null
  const resultFailure = racedResult.kind === 'error' ? racedResult.error : undefined
  if (racedResult.kind !== 'value') {
    // 不 await 悬挂 result；它迟到时（成功或失败）再补一次幂等 dispose。
    run.result.then(
      () => { void disposeQuietly(run, graceMs) },
      () => { void disposeQuietly(run, graceMs) },
    )
  }

  // 观测与验收诊断都在 dispose 之前取（dispose 之后 session/scope 归属不再保证）。
  const readObservations = session === undefined ? [] : collectReadObservations(session)
  const sandboxMode = session === undefined ? null : lastSandboxMode(session)
  const tools = run?.localAgent === undefined ? null : childToolNames(ctx, run.localAgent)

  // ③ 释放有限宽限：超时就放弃等待并如实说「释放未确认」，不假装已停。
  const disposal = await raceGrace(Promise.resolve().then(() => run.dispose()), graceMs)
  const disposeState = disposal.kind === 'timeout' ? 'timeout' : disposal.kind === 'error' ? 'failed' : 'ok'
  const disposeError = disposal.kind === 'error' ? disposal.error : undefined
  release()

  if (resultFailure !== undefined) {
    if (disposeState === 'failed') {
      throw new AggregateError(
        [resultFailure, disposeError],
        `scribe 运行失败，且释放抛错：${String(resultFailure)}; dispose: ${String(disposeError)}`,
      )
    }
    throw resultFailure
  }
  if (racedResult.kind === 'aborted') {
    throw timeoutOrAbortError(state, timeoutMs, {
      sessionId: run.id,
      readObservations,
      dispose: disposeState,
    })
  }
  if (session === undefined) {
    throw new ScribeError('SCRIBE_NO_SESSION', 'scribe provider 没有暴露本地子 Agent，无法核对 read 证据', {
      sessionId: run.id,
      stopReason: result.stopReason,
      dispose: disposeState,
    })
  }
  const output = textOf(result.output)
  if (disposeState !== 'ok') {
    const why = disposeState === 'timeout'
      ? `超过 ${graceMs}ms 宽限仍未完成`
      : `抛错：${String(disposeError)}`
    throw new ScribeError('SCRIBE_DISPOSE_FAILED', `scribe 子会话释放失败（${why}）；不保证后台任务已停，结果不作数`, {
      sessionId: run.id,
      stopReason: result.stopReason,
      output,
      readObservations,
      dispose: disposeState,
      ...(disposeError === undefined ? {} : { cause: disposeError }),
    })
  }
  // 只有「未完成」才按取消/超时/其它失败分类；已经完成的一次性 run 即使计时器同时触发也照常返回。
  if (result.stopReason !== 'completed') {
    const details = { sessionId: run.id, stopReason: result.stopReason, output, readObservations, dispose: disposeState }
    if (state.timedOut) throw timeoutOrAbortError(state, timeoutMs, details)
    if (state.aborted) throw timeoutOrAbortError(state, timeoutMs, details)
    throw new ScribeError(
      'SCRIBE_NOT_COMPLETED',
      `scribe 子会话没有正常完成（stopReason=${String(result.stopReason)}）`,
      details,
    )
  }
  // 成功路径必须证明「真的是只读子会话」：实际沙箱模式只能来自子会话自己的 sandbox/mode 事件。
  if (sandboxMode !== 'read-only') {
    throw new ScribeError(
      'SCRIBE_NOT_READONLY',
      `scribe 子会话的实际沙箱模式是 ${String(sandboxMode)}，不是 read-only；结果不作数`,
      { sessionId: run.id, stopReason: result.stopReason, output, readObservations },
    )
  }
  return {
    sessionId: run.id,
    output,
    stopReason: result.stopReason,
    readObservations,
    // 活对象：给主 index 需要时自己读 session events；不要 JSON.stringify。
    session,
    // 真实验收用的两项诊断（不输出其它配置）。
    sandboxMode,
    tools,
  }
}

/** dispose 的默认有限宽限：超过就放弃等待，如实报告「释放未确认」（不无限 await）。 */
const DISPOSE_GRACE_MS = 5000

/**
 * 与取消信号赛跑。信号先到就立刻返回 `{kind:'aborted'}`；原始 promise 的后续结果被 catch 吞掉，
 * 因此迟到 fulfill 的 run 由调用方登记 dispose、迟到 reject 也不会变成 unhandledRejection。
 * @param {Promise<any>} promise - 被等待的 promise。
 * @param {AbortSignal} signal - 取消信号。
 * @returns {Promise<{kind:'value', value:any} | {kind:'error', error:any} | {kind:'aborted'}>}
 */
function raceSignal(promise, signal) {
  if (signal.aborted) {
    promise.catch(() => {})
    return Promise.resolve({ kind: 'aborted' })
  }
  return new Promise(resolve => {
    let settled = false
    const settle = payload => {
      if (settled) return
      settled = true
      signal.removeEventListener('abort', onAbort)
      resolve(payload)
    }
    const onAbort = () => {
      promise.catch(() => {})
      settle({ kind: 'aborted' })
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      value => settle({ kind: 'value', value }),
      error => settle({ kind: 'error', error }),
    )
  })
}

/**
 * 有限等待：超时返回 `{kind:'timeout'}`；promise 的 reject 被捕获成 `{kind:'error'}`（不产生 unhandled）。
 * @param {Promise<any>} promise - 被等待的 promise。
 * @param {number} ms - 宽限毫秒。
 * @returns {Promise<{kind:'value', value:any} | {kind:'error', error:any} | {kind:'timeout'}>}
 */
function raceGrace(promise, ms) {
  return new Promise(resolve => {
    let settled = false
    const finish = payload => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(payload)
    }
    const timer = setTimeout(() => finish({ kind: 'timeout' }), ms)
    promise.then(
      value => finish({ kind: 'value', value }),
      error => finish({ kind: 'error', error }),
    )
  })
}

/**
 * 尽力释放（迟到 start / 悬挂 result 用）：有限宽限，异常与超时都吞掉——调用方已返回失败，
 * 这里只做收尾，不再声称「已停」。
 * @param {object} run - 已发布的 run。
 * @param {number} graceMs - 宽限毫秒。
 */
async function disposeQuietly(run, graceMs) {
  try {
    await raceGrace(Promise.resolve().then(() => run.dispose()), graceMs)
  } catch {
    // 收尾失败不影响已经返回的调用方
  }
}

/**
 * 超时/取消的失败对象：只陈述「未完成 + 已发取消信号」，**不**声称后台任务已真正停止。
 * @param {{timedOut: boolean, aborted: boolean}} state - 计时器/信号状态。
 * @param {number | undefined} timeoutMs - 调用方超时。
 * @param {object} [details] - 现场快照。
 * @returns {ScribeError} 失败对象。
 */
function timeoutOrAbortError(state, timeoutMs, details = {}) {
  if (state.timedOut) {
    return new ScribeError(
      'SCRIBE_TIMEOUT',
      `scribe 子会话在 ${String(timeoutMs)}ms 内未完成；已发出取消信号，但不保证后台任务已真正停止，结果未发布`,
      { reason: 'timeout', ...details },
    )
  }
  return new ScribeError(
    'SCRIBE_ABORTED',
    'scribe 子会话被外部取消，未完成；已发出取消信号，但不保证后台任务已真正停止，结果未发布',
    { reason: 'aborted', ...details },
  )
}

/**
 * 读子会话实际生效的沙箱模式：最后一条 sandbox/mode 事件（折叠规则与 sandboxPolicy.overrideOf 一致）。
 * @param {object} session - 子会话。
 * @returns {string | null} 实际模式，或 null（没有任何 sandbox/mode 事件）。
 */
function lastSandboxMode(session) {
  let mode = null
  for (const event of session.ownEvents()) {
    if (event?.type === 'sandbox/mode' && typeof event.data?.mode === 'string') mode = event.data.mode
  }
  return mode
}

/**
 * 读子 Agent 当前真正可见的工具名（活注册表视图，不是白名单自述）。
 * 供应验收断言用；取不到返回 null。
 * @param {object} ctx - 宿主上下文。
 * @param {object} agent - 子 Agent（同时是它的 scope key）。
 * @returns {string[] | null} 排序后的可见工具名。
 */
function childToolNames(ctx, agent) {
  try {
    const schemas = ctx?.tools?.schemas?.(agent)
    if (!Array.isArray(schemas)) return null
    return schemas
      .map(schema => schema?.name)
      .filter(name => typeof name === 'string')
      .sort()
  } catch {
    return null
  }
}

/**
 * 归一化 prompt：接受纯文本或内容块数组。
 * @param {unknown} prompt - 调用方传入的 prompt。
 * @returns {object[]} 内容块数组。
 */
function promptContentOf(prompt) {
  if (typeof prompt === 'string') return [{ type: 'text', text: prompt }]
  if (Array.isArray(prompt)) {
    const blocks = prompt.filter(block => block !== null && typeof block === 'object')
    if (blocks.length !== prompt.length) {
      throw new ScribeError('SCRIBE_BAD_PROMPT', 'runScribe 的 prompt 内容块数组里有非对象元素')
    }
    return blocks
  }
  throw new ScribeError('SCRIBE_BAD_PROMPT', 'runScribe 的 prompt 必须是字符串或内容块数组')
}

/* ------------------------------------------------------------------ *
 * 三、readObservations：从子会话真实工具记录里提取证据读取痕迹
 * ------------------------------------------------------------------ */

/**
 * 从子会话事件里提取「read 工具被调用且结果已记录」的观测：每次 read 一条，
 * 带 file_path、真实显示过的行（observedLines）、是否报错、行来源。
 * 只认 tool/call(name=read) + 配对 tool/result；没有结果的调用单独标 resultRecorded=false。
 * 行级事实只来自 meta.lines 或正文还原，绝不用首尾行号补齐中间缺页。
 * @param {object} session - 子会话（Session）。
 * @returns {object[]} 按调用顺序的观测数组。
 */
export function collectReadObservations(session) {
  const events = typeof session?.ownEvents === 'function' ? session.ownEvents() : []
  /** @type {Map<string, { filePath: string | null, offset: number, limit: number | null }>} */
  const pending = new Map()
  const observations = []
  for (const event of events) {
    if (event?.type === 'tool/call' && event.data?.name === 'read') {
      pending.set(event.data.callId, parseReadArguments(event.data.arguments))
      continue
    }
    if (event?.type !== 'tool/result') continue
    const callId = event.data?.message?.toolCallId
    if (typeof callId !== 'string' || !pending.has(callId)) continue
    const call = pending.get(callId)
    pending.delete(callId)
    observations.push(buildReadObservation(callId, call, event.data))
  }
  for (const [callId, call] of pending) {
    // 调用已记录但没有结果（被取消/中断）：不能算「读过」，标成未完成观测。
    observations.push({
      callId,
      filePath: call.filePath,
      startLine: null,
      endLine: null,
      totalLines: null,
      observedLines: [],
      isError: true,
      resultRecorded: false,
      derivedFrom: 'none',
    })
  }
  return observations
}

/**
 * 解析 read 调用参数（tool/call 的 arguments 是 JSON 字符串）。
 * @param {unknown} raw - 原始参数。
 * @returns {{ filePath: string | null, offset: number, limit: number | null }} 归一化参数。
 */
function parseReadArguments(raw) {
  let args = raw
  if (typeof raw === 'string') {
    try {
      args = JSON.parse(raw)
    } catch {
      args = undefined
    }
  }
  const record = args !== null && typeof args === 'object' ? args : {}
  const filePath = typeof record.file_path === 'string' && record.file_path !== ''
    ? record.file_path
    : typeof record.path === 'string' && record.path !== ''
      ? record.path
      : null
  const offset = Number.isInteger(record.offset) && record.offset >= 1 ? record.offset : 1
  const limit = Number.isInteger(record.limit) && record.limit >= 1 ? record.limit : null
  return { filePath, offset, limit }
}

/**
 * 组装一条 read 观测。
 * 行级事实只认「真的显示过的那几行」：
 * 1) 优先 tool/result.meta.lines（read 工具自己产出的结构化窗口，类型严格 number:int>=1 + text:string）；
 * 2) 否则从模型可见正文里逐行还原（保留空白原文；单行被 maxLineLength 截断的无法精确比对，丢弃）；
 * 3) 两者都没有真实行 → observedLines: []。
 * startLine/endLine 只是 observedLines 的首尾行号（没有行就 null），**不**用 min/max 假装整段都读过；
 * 缺页/跳号/旧正文由主 core 逐行比对 observedLines[i].text 与当前全文来判。
 * @param {string} callId - 调用 id。
 * @param {{ filePath: string | null, offset: number, limit: number | null }} call - 归一化参数。
 * @param {object} data - tool/result 事件 data。
 * @returns {object} 观测。
 */
function buildReadObservation(callId, call, data) {
  const isError = data?.error !== undefined || data?.message?.isError === true
  const window = readWindowFromMeta(data?.meta)
  const metaLines = observedLinesFromMeta(data?.meta)
  const contentLines = metaLines === undefined ? observedLinesFromContent(data?.message?.content) : undefined
  const observedLines = metaLines ?? contentLines ?? []
  const derivedFrom = metaLines !== undefined ? 'meta' : contentLines !== undefined ? 'content' : 'args'
  return {
    callId,
    filePath: window === undefined ? call.filePath : window.path,
    startLine: observedLines.length === 0 ? null : observedLines[0].number,
    endLine: observedLines.length === 0 ? null : observedLines[observedLines.length - 1].number,
    totalLines: window === undefined ? null : window.totalLines,
    observedLines,
    isError,
    resultRecorded: true,
    derivedFrom,
  }
}

/**
 * 收窄 read 工具持久化的窗口元数据（只取 path 与精确总行数；行数据由 observedLinesFromMeta 单独校验）。
 * @param {unknown} meta - 持久化元数据。
 * @returns {{ path: string, totalLines: number } | undefined}
 */
function readWindowFromMeta(meta) {
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) return undefined
  const { path, totalLines } = meta
  if (typeof path !== 'string' || !Number.isInteger(totalLines) || totalLines < 0) return undefined
  return { path, totalLines }
}

/**
 * 从 meta.lines 取真实显示行：每项必须是 { number: 1 基整数, text: string }，坏项跳过。
 * meta 是工具产出的权威窗口，所以即使某行带 read 工具的截断后缀也按原样保留（原文来自工具）。
 * @param {unknown} meta - tool/result 的持久化元数据。
 * @returns {{ number: number, text: string }[] | undefined} 有 lines 数组就返回（可能为空），否则 undefined。
 */
function observedLinesFromMeta(meta) {
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) return undefined
  const lines = meta.lines
  if (!Array.isArray(lines)) return undefined
  const observed = []
  for (const line of lines) {
    if (line === null || typeof line !== 'object') continue
    const { number, text } = line
    if (!Number.isInteger(number) || number < 1 || typeof text !== 'string') continue
    observed.push({ number, text })
  }
  return observed
}

/**
 * 从模型可见正文还原真实显示行：逐行匹配 "<number>: <原文>"，保留行内空白（不 trim）。
 * 单行被 read 工具按 maxLineLength 截断时，渲染文本带 "... (line truncated to N chars)" 后缀，
 * 与文件全文无法精确比对，按主 core 的口径直接丢弃（而不是当成读过）。
 * @param {unknown} content - tool/result 的内容块数组。
 * @returns {{ number: number, text: string }[] | undefined} 至少还原出一行才返回，否则 undefined。
 */
function observedLinesFromContent(content) {
  if (!Array.isArray(content)) return undefined
  const observed = []
  for (const block of content) {
    if (block === null || typeof block !== 'object' || block.type !== 'text') continue
    if (typeof block.text !== 'string' || block.text === '') continue
    for (const match of block.text.matchAll(/^(\d+): (.*)$/gm)) {
      const number = Number.parseInt(match[1], 10)
      const text = match[2]
      if (!Number.isInteger(number) || number < 1) continue
      if (TRUNCATED_LINE_SUFFIX.test(text)) continue
      observed.push({ number, text })
    }
  }
  return observed.length === 0 ? undefined : observed
}

/**
 * 拼接内容块里的全部 text（其它类型忽略）。
 * @param {unknown} blocks - 内容块数组。
 * @returns {string} 拼接后的纯文本。
 */
function textOf(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
    .join('')
}
