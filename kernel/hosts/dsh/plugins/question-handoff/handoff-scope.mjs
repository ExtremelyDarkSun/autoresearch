// GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
// LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
// PURPOSE: 「一条提问该不该转交」的作用域纯函数 —— 会话 ID、根会话判定、项目范围前缀匹配、
//          以及「宿主注入的权威绑定函数」解析。本文件不查库、不读磁盘、不含任何本机路径。
// ORIGIN: install/dsh-communication/topic-binding.mjs（sessionIdOf/headerSessionId 逐字语义）
//   + install/dsh-communication/core.mjs（inProject/isRoot 逐字语义）
//   + install/dsh-status-review/binding.mjs 的 boundTopics（权威绑定查询，**由宿主注入，不在此复制 SQL**）
// CUMULATIVE-DELTA: 首版。①绑定查询从「本目录 import 上游模块」改为「宿主服务注入」，未注入一律 fail closed；
//   ②项目范围改为配置里的**绝对路径**前缀列表（多项目，最长前缀优先；相对路径一律丢弃，作用域不随运行 cwd 漂移），
//     不再写死单一 projectRoot；
//   ③新增 resolveBindingService 支持「函数本身」与「带 bindTopics/bind/query/boundTopics 方法的对象」两种注入形状。
// CUMULATIVE-DELTA-PREV: 首版。
// CUMULATIVE-DELTA（r88-handoff，2026-12-10）。新增「提问请求来源」判据的纯函数：
//   ④`USER_SOURCE_KIND = 'user'` 与 `sourceKindOf`：只做字段读取，**不解释**正文（⛔ 不看问题文字猜来源）；
//   ⑤`hasUserSource(messages)` / `turnSourceOf(messages)`：从宿主 `agent/pre-step` 的进入批次里读
//     `message.source.kind`，任一为 'user' 才算真人发起的轮次；一条 source 都没有 ⇒ `''`（未知，调用方 fail closed）；
//   ⑥以上全部无副作用、不读磁盘、不含本机路径；未知/坏形状一律返回 `''`，⛔ 不猜成 user。

import path from 'node:path'

/** 宿主真实用户输入的唯一来源标记（dsh-message 的 MessageSourceMap：`'user': { kind: 'user' }`）。 */
export const USER_SOURCE_KIND = 'user'

/**
 * 读取一个 source 对象的 kind：只认非空字符串，其它形状一律当作「没有来源信息」。
 * @param {unknown} source 宿主消息或请求上的 source。
 * @returns {string} kind 或空串。
 */
export function sourceKindOf(source) {
  if (source === null || typeof source !== 'object') return ''
  return typeof source.kind === 'string' && source.kind.trim() !== '' ? source.kind : ''
}

/**
 * 进入批次里是否含真人消息：任一消息 source.kind='user' 即为真。
 * ⛔ 不看正文、不看 role；`source` 缺失的消息不参与判定（不会把无来源消息当成真人）。
 * @param {unknown} messages 宿主 agent/pre-step 的 messages。
 * @returns {boolean} 是否含真人来源。
 */
export function hasUserSource(messages) {
  if (!Array.isArray(messages)) return false
  return messages.some(message => sourceKindOf(message?.source) === USER_SOURCE_KIND)
}

/**
 * 进入批次的「本轮来源」：'user'（含真人消息）/ 'other'（有来源但没有真人）/ ''（无来源信息）。
 * @param {unknown} messages 宿主 agent/pre-step 的 messages。
 * @returns {'user'|'other'|''} 本轮来源判定。
 */
export function turnSourceOf(messages) {
  if (!Array.isArray(messages)) return ''
  let sawSource = false
  for (const message of messages) {
    const kind = sourceKindOf(message?.source)
    if (kind === '') continue
    sawSource = true
    if (kind === USER_SOURCE_KIND) return 'user'
  }
  return sawSource ? 'other' : ''
}

/**
 * 从会话 header 取会话 ID：header.id 就是 Session id（宿主会话装配里两者强制相等）。
 * 缺失或非字符串时返回空串，由调用方 fail closed。
 * @param {unknown} header Session header。
 * @returns {string} 会话 ID 或空串。
 */
export function headerSessionId(header) {
  if (header === null || typeof header !== 'object') return ''
  return typeof header.id === 'string' ? header.id : ''
}

/**
 * 从真实 agent 取会话 ID：只认 Session 自己的 id/header.id，⛔ 不用 agent.id 或其它内部标识代替。
 * @param {unknown} agent 真实 agent（事件里的 request.agent）。
 * @returns {string} 会话 ID 或空串。
 */
export function sessionIdOf(agent) {
  const session = agent?.session
  if (session === null || typeof session !== 'object') return ''
  const fromHeader = headerSessionId(session.header)
  if (fromHeader !== '') return fromHeader
  return typeof session.id === 'string' ? session.id : ''
}

/**
 * cwd 是否在 root 之内（含 root 本身）。两侧都按绝对路径规范化后比较，避免前缀子串误判。
 * @param {unknown} cwd 会话 cwd。
 * @param {unknown} root 规范化绝对路径前缀。
 * @returns {boolean} 是否属于该项目。
 */
export function inProject(cwd, root) {
  if (typeof cwd !== 'string' || typeof root !== 'string' || cwd === '' || root === '') return false
  const rel = path.relative(path.resolve(root), path.resolve(cwd))
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel))
}

/**
 * 配置里的项目范围归一化：只收**绝对路径**非空字符串，解析成规范化绝对路径并去重。
 * ⛔ 相对路径（`.`、`..`、`sub/dir`）一律丢弃：作用域不能随运行时的 cwd 漂移，也不能靠相对路径扩大监听范围。
 * 空列表 = 不匹配任何项目（fail closed），⛔ 不解释成「不限项目」。
 * @param {unknown} value 配置值（字符串或字符串数组）。
 * @returns {string[]} 规范化绝对路径列表。
 */
export function normalizeProjectRoots(value) {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  const roots = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const text = item.trim()
    if (text === '') continue
    // ⛔ 绝对路径是硬要求：`. / .. / ../x` 这类相对值会让匹配结果依赖进程 cwd。
    if (!path.isAbsolute(text)) continue
    const resolved = path.resolve(text)
    if (!roots.includes(resolved)) roots.push(resolved)
  }
  return roots
}

/**
 * 在配置的项目范围里找到 cwd 所属的项目根；多个前缀命中时取最长（最具体）的那个。
 * @param {unknown} cwd 会话 cwd。
 * @param {string[]} roots 规范化绝对路径列表。
 * @returns {string} 命中的项目根；未命中返回空串。
 */
export function matchedProject(cwd, roots) {
  if (typeof cwd !== 'string' || cwd === '' || !Array.isArray(roots)) return ''
  let best = ''
  for (const root of roots) {
    if (typeof root !== 'string' || root === '') continue
    if (!inProject(cwd, root)) continue
    if (root.length > best.length) best = root
  }
  return best
}

/**
 * 是否根会话：没有 parentSession（子 agent 一律不转交），且确实在宿主 agents.roots() 里。
 * 读不到 agents 服务时返回 false（fail closed）。
 * @param {object} ctx 宿主插件上下文。
 * @param {object} agent 事件里的 agent。
 * @returns {boolean} 是否根会话。
 */
export function isRoot(ctx, agent) {
  if (agent?.session?.header?.parentSession != null) return false
  const roots = ctx?.get?.('agents')?.roots?.()
  return Array.isArray(roots) && roots.some(item => item === agent || item?.id === agent?.id)
}

/** 可在注入对象上识别的绑定方法名，按优先级排列。 */
export const BINDING_METHODS = ['bindTopics', 'bind', 'query', 'boundTopics']

/**
 * 解析宿主注入的权威有效绑定查询：支持「函数本身」与「带绑定方法的对象」两种形状。
 * 服务缺失 / 形状不符 / 方法不是函数 ⇒ 返回 undefined，调用方 fail closed（⛔ 不兜底、⛔ 不自己猜）。
 * @param {unknown} service 宿主服务值（ctx.get(bindingService) 的结果）。
 * @returns {((root:string, sessionId:string)=>Array<object>)|undefined} 绑定查询；不可用返回 undefined。
 */
export function resolveBindingService(service) {
  if (typeof service === 'function') return service
  if (service === null || typeof service !== 'object') return undefined
  for (const name of BINDING_METHODS) {
    if (typeof service[name] === 'function') return (...args) => service[name](...args)
  }
  return undefined
}
