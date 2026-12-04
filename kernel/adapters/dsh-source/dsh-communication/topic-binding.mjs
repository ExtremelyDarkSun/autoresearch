// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 18:45 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00。
// PURPOSE: 主会话「当前是否有有效专题绑定」的只读判定；只复用 dsh-status-review 的权威查询，不复制 SQL、不写库、不自动绑定。
// ORIGIN: install/dsh-status-review/binding.mjs 的 boundTopics(root, sessionId)（topics/topic_sessions 模式，精确会话ID、session- 前缀等价、当前代际、open 任期、active/paused）。
// CUMULATIVE-DELTA: 首版（0.2.0）。缺库/坏库/项目外/会话ID缺失一律 fail-closed；绑定的增删只影响调用之后的判定，不缓存。
import { boundTopics } from '../dsh-status-review/binding.mjs';

/** 权威只读查询；本模块只做包装，SQL 与代际/任期判据仍归 dsh-status-review。 */
export const queryBoundTopics = boundTopics;

/**
 * 从会话 header 取会话 ID：header.id 就是 Session id（dsh-session 的 validateSessionHeader 强制两者相等）。
 * 缺失或非字符串时返回空串，由调用方 fail-closed。
 * @param {unknown} header Session header。
 * @returns {string} 会话 ID 或空串。
 */
export function headerSessionId(header) {
  if (header === null || typeof header !== 'object') return '';
  return typeof header.id === 'string' ? header.id : '';
}

/**
 * 从真实 agent 取会话 ID：只认 Session 自己的 id/header.id，⛔ 不用 agent.id 或其它内部标识代替。
 * @param {unknown} agent 真实 agent（systemPrompt 装配上下文里的 context.agent）。
 * @returns {string} 会话 ID 或空串。
 */
export function sessionIdOf(agent) {
  const session = agent?.session;
  if (session === null || typeof session !== 'object') return '';
  const fromHeader = headerSessionId(session.header);
  if (fromHeader !== '') return fromHeader;
  return typeof session.id === 'string' ? session.id : '';
}

/**
 * 当前会话是否至少绑定一个有效专题（active/paused、当前代际、open 且未结束）。
 * 缺库=未绑定；坏库/权限/项目外等异常被吞成 false（fail-closed），不静默创建库，也不写任何行。
 * @param {string} root 项目根目录（插件 projectRoot）。
 * @param {string} sessionId 会话 ID（可带或不带 session- 前缀）。
 * @param {(root: string, sessionId: string) => Array<object>} [query] 查询实现，测试可注入；默认用 boundTopics。
 * @returns {boolean} 是否绑定。
 */
export function isBound(root, sessionId, query = queryBoundTopics) {
  if (typeof root !== 'string' || root === '') return false;
  if (typeof sessionId !== 'string' || sessionId === '') return false;
  try {
    const rows = query(root, sessionId);
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return false;
  }
}
