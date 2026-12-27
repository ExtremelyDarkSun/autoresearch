// GENERATED-BY: DSH 子 agent，2026-12-16。
// PURPOSE: 回归「同一 scope 已有 profile 根旧项目注册的 `dsh-communication:principles` section」时，
//   工作区模式的本组件仍能挂载并注入，且不覆盖宿主原有 section。
// ORIGIN: DSH SystemPrompt.section 对同 scope 重名直接 throw；workspace-host 以 isolated 子插件再挂一份 communication。
// CUMULATIVE-DELTA: 首版。用抛重名的 section mock 复现宿主语义（与真实 SystemPrompt 一致），
//   断言投影就绪、section 名按项目根唯一、绑定主会话拿到完整 COMMUNICATION_PROMPT、卸载只移除自己的 section。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { apply, sectionNameFor } from './index.js';
import { COMMUNICATION_PROMPT } from './prompt.mjs';
import { bindTopic, createFixture } from './test-fixtures.mjs';

const LEGACY_NAME = 'dsh-communication:principles';
const HOST_TEXT = 'profile 根旧项目 communication 的原有正文';

/** 复现 DSH SystemPrompt 的同 scope 重名语义：重名直接 throw，且只能释放自己注册的那一项。 */
function strictHost() {
  const sections = new Map();
  const projections = [];
  const effects = [];
  const roots = [];
  const legacy = { name: LEGACY_NAME, order: 3000, interpolate: false, text: () => HOST_TEXT };
  sections.set(LEGACY_NAME, legacy);
  const ctx = {
    get: key => key === 'agents' ? { roots: () => roots } : undefined,
    effect: fn => { const dispose = fn(); effects.push(dispose); return dispose; },
    on: () => () => {},
    sessionProjections: {
      register: definition => {
        if (projections.some(item => item.key === definition.key)) {
          throw new Error(`projection "${definition.key}" is already registered in this scope`);
        }
        projections.push(definition);
        return () => {
          const index = projections.indexOf(definition);
          if (index >= 0) projections.splice(index, 1);
        };
      },
    },
    systemPrompt: {
      section: definition => {
        if (sections.has(definition.name)) {
          throw new Error(`prompt section "${definition.name}" is already registered in this scope`);
        }
        sections.set(definition.name, definition);
        return () => {
          if (sections.get(definition.name) === definition) sections.delete(definition.name);
        };
      },
    },
    logger: { info() {}, warn() {}, error() {} },
  };
  return {
    ctx,
    sections,
    projections,
    effects,
    roots,
    legacy,
    dispose: () => { for (const fn of effects.splice(0)) fn?.(); },
  };
}

test('工作区模式：同 scope 已有同名 section 时仍能挂载并注入，且不覆盖宿主原有 section', async () => {
  const f = await createFixture();
  try {
    bindTopic(f.db, { id: 'topic-a', sessionId: 'session-main', generation: 1 });
    const databasePath = path.join(f.root, '.autoresearch', 'runtime.sqlite3');
    await fs.mkdir(path.dirname(databasePath), { recursive: true });
    f.db.exec(`VACUUM INTO '${databasePath.replaceAll("'", "''")}'`);

    const h = strictHost();
    const entry = apply(h.ctx, { projectRoot: f.root, databasePath, externalQuestionBridge: true });

    // 投影在冲突下仍就绪；不会停在 runtime-not-ready。
    assert.equal(entry.status, 'ready');
    assert.equal(entry.projection.key, 'workspaceCommunicationUsage');
    assert.equal(h.projections.length, 1);
    assert.equal(h.projections[0].key, 'workspaceCommunicationUsage');

    // 宿主原有 section 原样保留，没有被同名覆盖。
    assert.equal(h.sections.get(LEGACY_NAME), h.legacy, '宿主原有 section 对象必须保持不变');
    assert.equal(h.legacy.text(), HOST_TEXT);

    // 本组件注册的是按项目根唯一的另一个名字。
    const names = [...h.sections.keys()].filter(name => name !== LEGACY_NAME);
    assert.deepEqual(names, [sectionNameFor(true, f.root)]);
    assert.notEqual(names[0], LEGACY_NAME);
    assert.notEqual(names[0], sectionNameFor(true, path.join(f.root, 'other-project')));

    // 已绑定专题的主会话拿到完整沟通提示词。
    const agent = { id: 'main', session: { id: 'session-main', header: { id: 'session-main', cwd: f.root } } };
    h.roots.push(agent);
    const own = h.sections.get(names[0]);
    assert.equal(own.text({ agent }), COMMUNICATION_PROMPT);
    assert.ok(own.text({ agent }).includes(COMMUNICATION_PROMPT));

    // 未绑定会话不注入。
    const unbound = { id: 'other', session: { id: 'session-nobody', header: { id: 'session-nobody', cwd: f.root } } };
    h.roots.push(unbound);
    assert.equal(own.text({ agent: unbound }), '');

    // 卸载只释放本组件自己的 section/投影，宿主原有 section 仍在。
    h.dispose();
    assert.equal(h.sections.get(LEGACY_NAME), h.legacy);
    assert.equal(h.sections.has(names[0]), false);
    assert.equal(h.projections.length, 0);
  } finally {
    await f.cleanup();
  }
});

test('非工作区模式保持原 section 名；工作区模式按项目根唯一', () => {
  assert.equal(sectionNameFor(false, 'C:/whatever'), LEGACY_NAME);
  assert.equal(sectionNameFor(true, 'C:/whatever'), sectionNameFor(true, 'C:/whatever'));
  assert.notEqual(sectionNameFor(true, 'C:/project-a'), sectionNameFor(true, 'C:/project-b'));
});
