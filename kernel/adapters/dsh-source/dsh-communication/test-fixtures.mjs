// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 18:45 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00。
// PURPOSE: 测试夹具：在 os.tmpdir() 下建真实 SQLite 专题库（按 topics.py 的表结构与约束），⛔ 不碰真实 topics.sqlite。
// ORIGIN: AutoDL实验/框架/code/runtime/topics.py 的 _SCHEMA（topics/topic_sessions）与 dsh-status-review/binding.test.mjs 的真实库回归方式。
// CUMULATIVE-DELTA: 首版。只建绑定判定用到的两张表与唯一索引；提供插入/清理/sha 助手。
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `CREATE TABLE topics(
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    objective TEXT NOT NULL DEFAULT '',
    completion_criteria TEXT NOT NULL DEFAULT '',
    priority INTEGER NOT NULL DEFAULT 2 CHECK(priority BETWEEN 0 AND 3),
    status TEXT NOT NULL CHECK(status IN ('active','paused','completed','archived')),
    version INTEGER NOT NULL DEFAULT 0,
    worktree TEXT, branch TEXT,
    generation INTEGER NOT NULL DEFAULT 0,
    leader_session_id TEXT, leader_generation INTEGER,
    leader_since TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL);
  CREATE TABLE topic_sessions(
    topic_id TEXT NOT NULL REFERENCES topics(id),
    session_id TEXT NOT NULL,
    generation INTEGER NOT NULL,
    predecessor_session_id TEXT, predecessor_generation INTEGER,
    status TEXT NOT NULL CHECK(status IN ('open','handed_off','crashed','superseded','closed')),
    opened_at TEXT NOT NULL, ended_at TEXT, ended_reason TEXT,
    note TEXT NOT NULL DEFAULT '', actor TEXT NOT NULL,
    PRIMARY KEY(topic_id, generation));
  CREATE UNIQUE INDEX topic_sessions_one_live
    ON topic_sessions(topic_id) WHERE status='open';`;

const TS = '2026-12-02T00:00:00.000Z';

/**
 * 新建一个临时项目根：<tmp>/AutoDL实验/框架/state/topics.sqlite。
 * @returns {Promise<{root: string, filename: string, db: DatabaseSync, cleanup: () => Promise<void>}>} 夹具。
 */
export async function createFixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-communication-'));
  const filename = path.join(root, 'AutoDL实验', '框架', 'state', 'topics.sqlite');
  await fs.mkdir(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(SCHEMA);
  return {
    root,
    filename,
    db,
    cleanup: async () => {
      try { db.close(); } catch { /* 已关闭 */ }
      await fs.rm(root, { recursive: true, force: true });
    },
  };
}

/** 只建临时项目根、不建库：用于「缺库不绑定、不创建文件」回归。 */
export async function createEmptyRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-communication-empty-'));
  return { root, cleanup: () => fs.rm(root, { recursive: true, force: true }) };
}

/**
 * 插入一个专题行；leaderSessionId/leaderGeneration 决定当前负责人绑定。
 * @param {DatabaseSync} db 夹具库。
 * @param {{id?: string, status?: string, generation?: number, leaderSessionId?: string|null, leaderGeneration?: number|null}} [options] 行内容。
 */
export function insertTopic(db, options = {}) {
  const {
    id = 'topic-a',
    status = 'active',
    generation = 1,
    leaderSessionId = 'session-owner',
    leaderGeneration = 1,
  } = options;
  db.prepare(`INSERT INTO topics (id,title,objective,completion_criteria,priority,status,version,
      generation,leader_session_id,leader_generation,leader_since,created_at,updated_at,updated_by)
    VALUES (?,?, '', '', 2, ?, 1, ?, ?, ?, ?, ?, ?, 'fixture')`).run(
    id, `夹具专题 ${id}`, status, generation, leaderSessionId, leaderGeneration,
    leaderSessionId === null ? null : TS, TS, TS,
  );
}

/**
 * 插入一个任期行；status=open 且 ended_at 为空才是有效任期。
 * @param {DatabaseSync} db 夹具库。
 * @param {{topicId?: string, sessionId?: string, generation?: number, status?: string, endedAt?: string|null}} [options] 行内容。
 */
export function insertSession(db, options = {}) {
  const {
    topicId = 'topic-a',
    sessionId = 'session-owner',
    generation = 1,
    status = 'open',
    endedAt = null,
  } = options;
  db.prepare(`INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,ended_at,actor)
    VALUES (?,?,?,?,?,?, 'fixture')`).run(topicId, sessionId, generation, status, TS, endedAt);
}

/** 只在内存里构造一个真实绑定：专题 + 对应 open 任期。 */
export function bindTopic(db, options = {}) {
  const { id = 'topic-a', sessionId = 'session-owner', generation = 1, status = 'active' } = options;
  insertTopic(db, { id, status, generation, leaderSessionId: sessionId, leaderGeneration: generation });
  insertSession(db, { topicId: id, sessionId, generation });
}

/** 文件的 sha256（用于「只读、不写库」断言）。 */
export async function sha256File(file) {
  return createHash('sha256').update(await fs.readFile(file)).digest('hex');
}
