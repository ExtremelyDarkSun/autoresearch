// GENERATED-BY: session-<redacted> (2026-11-21)
// LAST-EDIT: session-<redacted>（2026-11-21 11:05 +08:00）。绑定隔离与增量审阅修复。
// PURPOSE: 只读查询当前会话有效专题绑定，不扫描其它专题。
// ORIGIN: topics.py 的 topics/topic_sessions 模式。
// CUMULATIVE-DELTA: 初版，精确会话ID、当前代际、open任期，缺库为空。
import { DatabaseSync } from 'node:sqlite';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
const bare = id => typeof id === 'string' ? id.replace(/^session-/, '') : '';
export function boundTopics(root, sessionId) {
  if (!bare(sessionId)) return [];
  return readBindings(root, sessionId, path.join(root, 'AutoDL实验/框架/state/topics.sqlite'));
}
export function boundWorkspaceTopics(root, sessionId) {
  if (!bare(sessionId)) return [];
  const filename = path.join(root, '.autoresearch', 'runtime.sqlite3');
  if (!existsSync(filename)) return [];
  if (path.relative(path.join(realpathSync(root), '.autoresearch', 'runtime.sqlite3'), realpathSync(filename))) throw new Error('工作区专题库不能重定向。');
  return readBindings(root, sessionId, filename);
}
function readBindings(root, sessionId, filename) {
  if (!existsSync(filename)) return [];
  const relative = path.relative(realpathSync(root), realpathSync(filename));
  if (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw new Error('专题数据库位于项目外。');
  const db = new DatabaseSync(filename, { readOnly: true });
  try {
    const rows = db.prepare(`SELECT t.id,t.generation,s.session_id FROM topics t
      JOIN topic_sessions s ON s.topic_id=t.id AND s.generation=t.leader_generation
      WHERE t.leader_generation=t.generation AND s.status='open' AND s.ended_at IS NULL
      AND t.status IN ('active','paused')
      AND (CASE WHEN t.leader_session_id LIKE 'session-%' THEN substr(t.leader_session_id,9) ELSE t.leader_session_id END)=?
      AND (CASE WHEN s.session_id LIKE 'session-%' THEN substr(s.session_id,9) ELSE s.session_id END)=?`).all(bare(sessionId), bare(sessionId));
    return rows.filter(row => /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(row.id));
  } finally { db.close(); }
}
