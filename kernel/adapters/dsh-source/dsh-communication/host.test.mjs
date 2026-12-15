// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:28 +08:00）
// LAST-EDIT: DSH agent，2026-12-15 +08:00（增加 apply 第三参数注入 isPluginEnabled 的提示词动态停止/恢复回归）。
// PREVIOUS-LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00（0.2.0：主会话必须当前绑定有效专题；每次装配重查；投影 v2 与注册状态回归）。
// PURPOSE: Host 入口接线回归：作用域（项目根 + 主会话 + 当前专题绑定）、稳定单一注册、停用与卸载、投影 v2 的绑定快照与历史证据。
// ORIGIN: 原生 systemPrompt.section 与 sessionProjections.register 接口；topics.py 的绑定模式。
// CUMULATIVE-DELTA: 第二版（0.2.0）。用真实临时 SQLite 正反例验证「绑定才注入、解绑立即停止注入、重绑无需重启」，并断言判定只读、子会话/其它项目/缺库一律不注入。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { apply, inject, VERSION } from './index.js';
import { COMMUNICATION_PROMPT } from './prompt.mjs';
import { bindTopic, createEmptyRoot, createFixture, insertSession, sha256File } from './test-fixtures.mjs';

const ev = (seq, type, data) => ({ type, seq, time: 1_700_000_000_000, data });
const systemEvent = (seq, turn, text) => ev(seq, 'system/message', {
  turn, step: 1, message: { role: 'system', content: [{ type: 'text', text }] },
});
const responseEvent = (seq, turn) => ev(seq, 'assistant/message', {
  turn, step: 1, message: { role: 'assistant', content: [{ type: 'text', text: '答复' }] },
});
const stepEvent = (seq, turn) => ev(seq, 'step/start', { turn, step: 1 });
const userEvent = (seq, turn) => ev(seq, 'user/message', { turn, message: { role: 'user', content: [{ type: 'text', text: '继续' }] } });

function host() {
  const sections = [];
  const projections = [];
  const roots = [];
  const effects = [];
  const listeners = [];
  const ctx = {
    get: key => key === 'agents' ? { roots: () => roots } : undefined,
    effect: fn => { const dispose = fn(); effects.push(dispose); return dispose; },
    on: (event, handler, options) => {
      listeners.push({ event, handler, options });
      return () => {
        const index = listeners.findIndex(item => item.handler === handler);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    sessionProjections: {
      register: definition => {
        projections.push(definition);
        return () => {
          const index = projections.indexOf(definition);
          if (index >= 0) projections.splice(index, 1);
        };
      },
    },
    systemPrompt: {
      section: definition => {
        sections.push(definition);
        return () => {
          const index = sections.indexOf(definition);
          if (index >= 0) sections.splice(index, 1);
        };
      },
    },
    logger: { info() {}, warn() {}, error() {} },
  };
  return { ctx, sections, projections, roots, effects, listeners, dispose: () => effects.forEach(fn => fn?.()) };
}

const mainAgent = (root, sessionId = 'session-main') => ({
  id: 'main',
  session: { id: sessionId, header: { id: sessionId, cwd: root } },
});

test('工作区绑定只读：不回退旧库，提示与用量同步，独立提问桥不重复挂载', async () => {
  const f = await createFixture(), h = host();
  try {
    const agent = mainAgent(f.root);
    h.roots.push(agent);
    bindTopic(f.db, {id:'topic-a',sessionId:'session-main',generation:1});
    const databasePath = path.join(f.root, '.autoresearch', 'runtime.sqlite3');
    assert.throws(() => apply(h.ctx, {projectRoot:f.root,databasePath:f.filename}), /databasePath/);
    const entry = apply(h.ctx,{projectRoot:f.root,databasePath,externalQuestionBridge:true});
    assert.equal(entry.bridge,'external');
    assert.equal(entry.projection.key,'workspaceCommunicationUsage');
    assert.equal(h.projections[0].key,entry.projection.key);
    assert.equal(h.listeners.length,0);
    const verify = active => {
      assert.equal(h.sections[0].text({agent}), active ? COMMUNICATION_PROMPT : '');
      assert.equal(h.projections[0].init(agent.session.header,0).bound,active);
    };
    verify(false);
    await assert.rejects(fs.stat(databasePath),{code:'ENOENT'});
    await fs.mkdir(path.dirname(databasePath), {recursive:true});
    f.db.exec(`VACUUM INTO '${databasePath.replaceAll("'", "''")}'`);
    const hash = await sha256File(databasePath);
    verify(true);
    assert.equal(await sha256File(databasePath),hash);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(databasePath);
    try { db.exec("UPDATE topic_sessions SET status='closed'"); } finally { db.close(); }
    verify(false);
  } finally { h.dispose(); await f.cleanup(); }
});

test('主会话当前绑定专题才注入；解绑立刻停止、重绑恢复，无需重启，且判定只读', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-main', generation: 1 });
    const h = host();
    const result = apply(h.ctx, { projectRoot: f.root });
    assert.equal(result.status, 'ready');
    assert.equal(h.sections.length, 1);
    assert.equal(h.projections.length, 1);
    assert.equal(h.projections[0].stateVersion, 2);
    // 提问转交桥 prepend 到 user-questions/request，先于 Web answerer；停用时不注册。
    assert.equal(h.listeners.length, 1);
    assert.equal(h.listeners[0].event, 'user-questions/request');
    assert.deepEqual(h.listeners[0].options, { prepend: true });

    const root = mainAgent(f.root);
    h.roots.push(root);
    const section = h.sections[0];
    // 每次装配都重新查绑定：连续调用保持同一结论，不永久缓存空串/正文。
    for (let i = 0; i < 3; i++) assert.equal(section.text({ agent: root }), COMMUNICATION_PROMPT);

    // 解绑：下一个装配立刻不再注入。
    f.db.exec(`UPDATE topic_sessions SET status='closed', ended_at='2026-12-02T01:00:00.000Z'
        WHERE topic_id='topic-a' AND generation=1`);
    assert.equal(section.text({ agent: root }), '');
    assert.equal(section.text({ agent: root }), '');

    // 重绑（新任期，不重启插件、不重新 apply）：立刻恢复注入。
    insertSession(f.db, { topicId: 'topic-a', sessionId: 'session-main', generation: 2 });
    f.db.exec(`UPDATE topics SET generation=2, leader_generation=2 WHERE id='topic-a'`);
    assert.equal(section.text({ agent: root }), COMMUNICATION_PROMPT);

    // 判定只读：连续装配前后数据库字节不变。
    f.db.close();
    const before = await sha256File(f.filename);
    for (let i = 0; i < 5; i++) assert.equal(section.text({ agent: root }), COMMUNICATION_PROMPT);
    assert.equal(await sha256File(f.filename), before, '注入判定不得写库');

    h.dispose();
    assert.equal(h.sections.length, 0);
    assert.equal(h.projections.length, 0);
  } finally {
    await f.cleanup();
  }
});

test('动态门｜communication 停用时提示停止注入，重新启用立即恢复，不需要重载', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-main', generation: 1 });
    let enabled = false;
    const calls = [];
    const h = host();
    apply(h.ctx, { projectRoot: f.root }, {
      isPluginEnabled: (id, target) => { calls.push({ id, sessionId: target?.session?.id }); return id === 'communication' ? enabled : true; },
    });
    const agent = mainAgent(f.root);
    h.roots.push(agent);
    assert.equal(h.sections[0].text({ agent }), '', '停用时不得注入沟通提示');
    assert.ok(calls.some(call => call.id === 'communication' && call.sessionId === 'session-main'));
    enabled = true;
    assert.equal(h.sections[0].text({ agent }), COMMUNICATION_PROMPT, '重新启用立即恢复注入');
    enabled = false;
    assert.equal(h.sections[0].text({ agent }), '', '再次停用立即停止注入');
    // 投影注册与绑定读数仍存在，不因动态门被卸载。
    assert.equal(h.projections.length, 1);
    assert.equal(h.projections[0].init(agent.session.header, 0).bound, true);
  } finally {
    await f.cleanup();
  }
});

test('未绑定会话、有绑定的子会话、其它项目、缺库项目一律不注入', async () => {
  const f = await createFixture();
  const empty = await createEmptyRoot();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-main', generation: 1 });
    // 也给“子会话”准备绑定，证明光有绑定不够。
    bindTopic(f.db, { id: 'topic-child', sessionId: 'session-child', generation: 1 });

    const h = host();
    apply(h.ctx, { projectRoot: f.root });
    const section = h.sections[0];
    const main = mainAgent(f.root);
    h.roots.push(main);
    assert.equal(section.text({ agent: main }), COMMUNICATION_PROMPT);

    const unbound = mainAgent(f.root, 'session-nobody');
    h.roots.push(unbound);
    assert.equal(section.text({ agent: unbound }), '');

    const child = { id: 'child', session: { id: 'session-child', header: { id: 'session-child', parentSession: 'main', cwd: f.root } } };
    h.roots.push(child);
    assert.equal(section.text({ agent: child }), '', '子会话不能靠绑定绕过主会话限制');

    const outsideRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-communication-outside-'));
    try {
      const outside = { id: 'main-outside', session: { id: 'session-main', header: { id: 'session-main', cwd: outsideRoot } } };
      h.roots.push(outside);
      assert.equal(section.text({ agent: outside }), '', '其它项目即使同会话 ID 也不注入');
    } finally {
      await fs.rm(outsideRoot, { recursive: true, force: true });
    }

    // 缺库项目：即使会话 ID 在别的项目里有绑定，也不注入，且不创建库文件。
    const h2 = host();
    apply(h2.ctx, { projectRoot: empty.root });
    const emptyAgent = mainAgent(empty.root, 'session-main');
    h2.roots.push(emptyAgent);
    assert.equal(h2.sections[0].text({ agent: emptyAgent }), '');
    await assert.rejects(fs.access(path.join(empty.root, 'AutoDL实验/框架/state/topics.sqlite')));

    // 投影也按当前绑定/缺库 fail-closed。
    assert.equal(h2.projections[0].init({ id: 'session-main', cwd: empty.root }, 0).bound, false);
    const emptyView = h2.projections[0].wire.view(h2.projections[0].init({ id: 'session-main', cwd: empty.root }, 0));
    assert.equal(emptyView.eligible, false);
    assert.equal(emptyView.topicBound, false);
  } finally {
    await f.cleanup();
    await empty.cleanup();
  }
});

test('投影 v2：解绑后旧客户端隐藏、历史注入证据与 turn 数保留；重绑后按原证据恢复显示', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-main', generation: 1 });
    const h = host();
    apply(h.ctx, { projectRoot: f.root });
    const definition = h.projections[0];
    const header = { id: 'session-main', cwd: f.root };

    let state = definition.init(header, 0);
    assert.equal(state.bound, true);
    state = definition.apply(state, systemEvent(1, 1, COMMUNICATION_PROMPT));
    state = definition.apply(state, responseEvent(2, 1));
    state = definition.apply(state, stepEvent(3, 2));
    state = definition.apply(state, responseEvent(4, 2));
    const boundView = definition.wire.view(state);
    definition.wire.viewSchema.parse(boundView);
    assert.equal(boundView.eligible, true);
    assert.equal(boundView.topicBound, true);
    assert.equal(boundView.injected, true);
    assert.deepEqual(boundView.turns, [
      { turn: 1, responses: 1, steps: 0, retries: 0 },
      { turn: 2, responses: 1, steps: 1, retries: 0 },
    ]);

    // 解绑：下一个刷新事件（用户新输入，不计用量行）把当前绑定变成 false，但历史证据/计数原样保留。
    f.db.exec(`UPDATE topic_sessions SET status='closed', ended_at='2026-12-02T01:00:00.000Z'
        WHERE topic_id='topic-a' AND generation=1`);
    const unbound = definition.apply(state, userEvent(5, 3));
    const unboundView = definition.wire.view(unbound);
    definition.wire.viewSchema.parse(unboundView);
    assert.equal(unboundView.eligible, false);
    assert.equal(unboundView.topicBound, false);
    assert.equal(unboundView.injected, true, '当前无绑定不得伪造为过去没注入');
    assert.deepEqual(unboundView.turns, boundView.turns, '解绑不得改写历史 turn 计数');
    assert.equal(definition.wire.view(unbound).schema, 2);

    // 重绑：下一个刷新事件恢复显示，旧轮次仍在，新轮次继续按日志计数。
    insertSession(f.db, { topicId: 'topic-a', sessionId: 'session-main', generation: 2 });
    f.db.exec(`UPDATE topics SET generation=2, leader_generation=2 WHERE id='topic-a'`);
    const rebound = definition.apply(unbound, userEvent(6, 4));
    const reboundView = definition.wire.view(rebound);
    assert.equal(reboundView.eligible, true);
    assert.equal(reboundView.topicBound, true);
    assert.deepEqual(reboundView.turns.map(row => row.turn), [1, 2]);
    assert.deepEqual(reboundView.turns[0], { turn: 1, responses: 1, steps: 0, retries: 0 });
    const counted = definition.apply(definition.apply(rebound, stepEvent(7, 4)), responseEvent(8, 4));
    assert.deepEqual(definition.wire.view(counted).turns.at(-1), { turn: 4, responses: 1, steps: 1, retries: 0 });
  } finally {
    await f.cleanup();
  }
});

test('显式停用不注册提示词或投影，也不申请模型服务；入口导出形态可加载', async () => {
  const h = host();
  apply(h.ctx, { enabled: false });
  assert.equal(h.sections.length, 0);
  assert.equal(h.projections.length, 0);
  assert.equal(h.listeners.length, 0, '停用不得注册提问转交桥');
  assert.deepEqual(inject, ['systemPrompt', 'agents', 'sessionProjections']);
  assert.equal(VERSION, '0.3.0');

  // 入口用新 URL 再导出，避免 Host ESM cache 的旧模块；只验形态，不重复 apply。
  const entry = await import('./entry-0.3.0.mjs');
  assert.equal(entry.name, 'communication');
  assert.deepEqual(entry.inject, ['systemPrompt', 'agents', 'sessionProjections']);
  assert.equal(typeof entry.apply, 'function');
  assert.equal(entry.VERSION, '0.3.0');
});
