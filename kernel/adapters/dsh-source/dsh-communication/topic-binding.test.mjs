// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 18:45 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00。
// PURPOSE: topic-binding.mjs 的真实临时 SQLite 正反例：精确会话、session- 前缀等价、当前代际、open 任期、active/paused、缺库/坏库 fail-closed、只读不写。
// ORIGIN: topics.py 的 topics/topic_sessions 约束；dsh-status-review/binding.mjs 的 boundTopics 判据。
// CUMULATIVE-DELTA: 首版（0.2.0）。全部夹具在 os.tmpdir()，不打开真实 topics.sqlite。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  bindTopic, createEmptyRoot, createFixture, insertSession, insertTopic, sha256File,
} from './test-fixtures.mjs';
import { isBound, queryBoundTopics, sessionIdOf, headerSessionId } from './topic-binding.mjs';

test('绑定主会话：精确 ID 与 session- 前缀等价，相似 ID 不命中', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-owner', generation: 1 });
    assert.equal(isBound(f.root, 'session-owner'), true);
    assert.equal(isBound(f.root, 'owner'), true);
    const rows = queryBoundTopics(f.root, 'session-owner');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, 'topic-a');
    for (const other of ['owne', 'owner2', 'session-owner2', 'other', '', undefined, null, 42]) {
      assert.equal(isBound(f.root, other), false, `不应把 ${String(other)} 当绑定`);
    }
  } finally {
    await f.cleanup();
  }
});

test('未绑定 / 别的会话 / 旧代际 / 已交接 / 已关闭 / 已完成 / 已归档都不绑定', async () => {
  const f = await createFixture();
  try {
    // 未绑定：专题行没有负责人、也没有 open 任期。
    insertTopic(f.db, { id: 'idle', leaderSessionId: null, leaderGeneration: null });
    assert.equal(isBound(f.root, 'session-owner'), false);

    // 别的会话的绑定不影响本会话。
    bindTopic(f.db, { id: 'other-owner', sessionId: 'session-someone-else', generation: 1 });
    assert.equal(isBound(f.root, 'session-owner'), false);
    assert.equal(isBound(f.root, 'session-someone-else'), true);

    // 旧代际：topics.generation 被推进但 leader_generation 没跟上（代际不一致）。
    f.db.exec(`INSERT INTO topics (id,title,status,generation,leader_session_id,leader_generation,
        created_at,updated_at,updated_by) VALUES ('stale','旧代际','active',3,'session-stale',2,
        '2026-12-02T00:00:00.000Z','2026-12-02T00:00:00.000Z','fixture')`);
    f.db.exec(`INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,actor)
        VALUES ('stale','session-stale',2,'open','2026-12-02T00:00:00.000Z','fixture')`);
    assert.equal(isBound(f.root, 'session-stale'), false);

    // 已交接。
    bindTopic(f.db, { id: 'handoff', sessionId: 'session-handoff', generation: 1 });
    f.db.exec(`UPDATE topic_sessions SET status='handed_off', ended_at='2026-12-02T01:00:00.000Z'
        WHERE topic_id='handoff'`);
    assert.equal(isBound(f.root, 'session-handoff'), false);

    // 已关闭（closed + ended_at）。
    bindTopic(f.db, { id: 'closed', sessionId: 'session-closed', generation: 1 });
    f.db.exec(`UPDATE topic_sessions SET status='closed', ended_at='2026-12-02T01:00:00.000Z'
        WHERE topic_id='closed'`);
    assert.equal(isBound(f.root, 'session-closed'), false);

    // open 但已写 ended_at：任期已结束。
    bindTopic(f.db, { id: 'ended', sessionId: 'session-ended', generation: 1 });
    f.db.exec(`UPDATE topic_sessions SET ended_at='2026-12-02T01:00:00.000Z' WHERE topic_id='ended'`);
    assert.equal(isBound(f.root, 'session-ended'), false);

    // 专题已完成 / 已归档。
    bindTopic(f.db, { id: 'done', sessionId: 'session-done', generation: 1 });
    f.db.exec("UPDATE topics SET status='completed' WHERE id='done'");
    assert.equal(isBound(f.root, 'session-done'), false);
    bindTopic(f.db, { id: 'archived', sessionId: 'session-archived', generation: 1 });
    f.db.exec("UPDATE topics SET status='archived' WHERE id='archived'");
    assert.equal(isBound(f.root, 'session-archived'), false);
  } finally {
    await f.cleanup();
  }
});

test('paused 的专题仍算有效绑定', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'paused-topic', sessionId: 'session-paused', generation: 1, status: 'paused' });
    assert.equal(isBound(f.root, 'session-paused'), true);
  } finally {
    await f.cleanup();
  }
});

test('缺库不创建文件；坏库/查询异常 fail-closed 为未绑定', async () => {
  const empty = await createEmptyRoot();
  try {
    assert.equal(isBound(empty.root, 'session-owner'), false);
    await assert.rejects(fs.access(path.join(empty.root, 'AutoDL实验/框架/state/topics.sqlite')));
  } finally {
    await empty.cleanup();
  }

  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-owner', generation: 1 });
    f.db.close();
    await fs.writeFile(f.filename, 'broken sqlite bytes');
    assert.throws(() => queryBoundTopics(f.root, 'session-owner'));
    assert.equal(isBound(f.root, 'session-owner'), false);
    // 注入一个必然抛错的查询实现，也要 fail-closed。
    assert.equal(isBound(f.root, 'session-owner', () => { throw new Error('db busy'); }), false);
  } finally {
    await f.cleanup();
  }
});

test('绑定→解绑→再绑定无需重启：同一根目录反复查询即可跟随库变化', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-owner', generation: 1 });
    assert.equal(isBound(f.root, 'session-owner'), true);

    f.db.exec(`UPDATE topic_sessions SET status='closed', ended_at='2026-12-02T01:00:00.000Z'
        WHERE topic_id='topic-a' AND generation=1`);
    assert.equal(isBound(f.root, 'session-owner'), false);

    insertSession(f.db, { topicId: 'topic-a', sessionId: 'session-owner', generation: 2 });
    f.db.exec(`UPDATE topics SET generation=2, leader_generation=2, leader_since='2026-12-02T02:00:00.000Z'
        WHERE id='topic-a'`);
    assert.equal(isBound(f.root, 'session-owner'), true);
    assert.equal(isBound(f.root, 'session-owner2'), false);
  } finally {
    await f.cleanup();
  }
});

test('会话 ID 只从真实 Session 读取；缺失/空/非字符串 fail-closed', async () => {
  assert.equal(headerSessionId({ id: 'session-a' }), 'session-a');
  assert.equal(headerSessionId({}), '');
  assert.equal(headerSessionId(null), '');
  assert.equal(headerSessionId('session-a'), '');
  assert.equal(sessionIdOf({ id: 'agent-a', session: { id: 'session-a', header: { id: 'session-a' } } }), 'session-a');
  assert.equal(sessionIdOf({ id: 'agent-a', session: { id: 'session-a', header: {} } }), 'session-a');
  assert.equal(sessionIdOf({ id: 'agent-a' }), '');
  assert.equal(sessionIdOf(undefined), '');

  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-owner', generation: 1 });
    assert.equal(isBound(f.root, ''), false);
    assert.equal(isBound(f.root, undefined), false);
    assert.equal(isBound('', 'session-owner'), false);
    assert.equal(isBound(f.root, 'session-owner', undefined), true);
  } finally {
    await f.cleanup();
  }
});

test('判定只读：连续查询前后数据库字节不变，不自动绑定', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-owner', generation: 1 });
    f.db.close();
    const before = await sha256File(f.filename);
    for (let i = 0; i < 5; i++) {
      assert.equal(isBound(f.root, 'session-owner'), true);
      assert.equal(isBound(f.root, 'session-nobody'), false);
    }
    assert.equal(await sha256File(f.filename), before, '只读查询不得写库');
  } finally {
    await f.cleanup();
  }
});
