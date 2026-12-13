// GENERATED-BY: DSH subagent（observer-binding-provider-round47，2026-12-10 +08:00）
// LAST-EDIT: 首版（2026-12-10）。公开 Host 缺失的 `topicBinding` Cordis 服务提供者；只接线，不复制查询、不改 reader。
// PURPOSE: 把 `tools/topic-binding.mjs` 的只读读取器按**固定服务名** `topicBinding` 提供给宿主：
//          `{ boundTopics(root, sessionId) }`，供 question-handoff 一类插件在事件发生时动态 `ctx.get('topicBinding')`
//          取「当前权威有效绑定」。服务只读、无 TTL、不决定转交策略；读失败如实抛结构化错误（⛔ 不返回空 rows）。
// ORIGIN: kernel/hosts/dsh/tools/topic-binding.mjs 的 `createTopicBindingReader`（唯一实现，本文件不复制 SQL/查询）；
//          kernel/hosts/dsh/plugins/question-handoff/index.js 的 `ctx.get(服务名)` 调用形状与 fail-closed 语义；
//          kernel/autoresearch/topic_binding.py（只读查询，精确当前 generation/leader/open tenure/active|paused）；
//          AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.10（行 1570-1618）的绑定判据。
// CUMULATIVE-DELTA: 首版。相对「公开树没有 provider」只做一件事：合法显式配置 ⇒ `ctx.provide('topicBinding', …)` 一次。
//   ① 三项路径**只从 config 显式取**（workspaceRoot / databasePath / pythonExecutable），原样交给 reader 校验：
//      缺项、相对路径、越出 workspace、workspace 不存在、解释器缺失 ⇒ 在 provide **之前**抛 reader 原错误 ⇒ 0 provide；
//      ⛔ 不 fallback cwd / profile / 旧 install 路径。
//   ② 注册时不读库、不建库、不查询会话：reader 构造允许 databasePath 暂不存在；期间 0 次 Python spawn、0 次会话查询。
//   ③ 服务对象冻结（只含 boundTopics），其函数**就是** reader 返回的那个函数：不改其报错实例与 `.code`。
//   ④ ⛔ 无 resolver / 无回退 / 无缓存 / 无 TTL / 无写服务；⛔ 不自动启用、不默认挂载、不改 profile、
//      ⛔ 不新建专题/绑定、⛔ 不替研究会话接手、⛔ 不决定是否转交。
// 边界：本文件不联网、不写库、不读 profile、不产生侧文件；provider 注册 ≠ 真实转交链已验收。

import { createTopicBindingReader } from '../../tools/topic-binding.mjs'

export const name = 'topic-binding'
/** 固定服务名：宿主其它插件按这个名字取权威绑定（⛔ 不接受配置覆盖）。 */
export const SERVICE_NAME = 'topicBinding'
export const PLUGIN_VERSION = '0.1.0'
/** 只从 config 显式读取的三项；⛔ 不读第四项、⛔ 不推断。 */
export const CONFIG_KEYS = Object.freeze(['workspaceRoot', 'databasePath', 'pythonExecutable'])

/** 只接受普通对象；其它形状按「什么都没配」处理，让 reader 抛出可识别的缺参错误（⛔ 不猜默认值）。 */
function explicitConfig(raw) {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

/**
 * 注册只读绑定服务。
 * @param {object} ctx Cordis 宿主上下文（需要 ctx.provide）。
 * @param {unknown} rawConfig Loader 传进来的 config（只取三项显式绝对路径）。
 * @returns {void}
 */
export function apply(ctx, rawConfig) {
  if (typeof ctx?.provide !== 'function') {
    throw new TypeError('topic-binding：宿主上下文没有 ctx.provide，无法注册 topicBinding 服务（未注册、未回退）')
  }
  const config = explicitConfig(rawConfig)
  // provide 之前完成全部配置校验：reader 抛的 TopicBindingReadError 原样上抛（不改 code/实例）。
  const reader = createTopicBindingReader({
    workspaceRoot: config.workspaceRoot,
    databasePath: config.databasePath,
    pythonExecutable: config.pythonExecutable,
  })
  const service = Object.freeze({ boundTopics: reader })
  // 恰好一次。重复注册由 ctx.provide 自己报错，本文件不 catch、不覆盖已有服务。
  ctx.provide(SERVICE_NAME, service)
}
