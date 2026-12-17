// GENERATED-BY: session-<UUID>（DSH 子 agent，2026-12-15 +08:00）。
// LAST-EDIT: 2026-12-15 +08:00，首版。
// PURPOSE: 只读工作区自修入口的动态门回归：isPluginEnabled('self-repair', agent) 关闭时真实工具执行与 selfRepair 服务读数都结构化拒绝，
//   不触碰观察者；恢复后同一实例继续可用，不需要重载；未注入门保持原行为，门抛错按停用处理。
// ORIGIN: workspace-host 调用的 dsh-self-repair/index.mjs applyWorkspaceReadOnly 实现与测试。
// CUMULATIVE-DELTA: 首版。仅用内存假上下文与隔离临时目录调用真实 applyWorkspaceReadOnly，不联网、不读 profile、不写真实状态。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { applyWorkspaceReadOnly } from './index.mjs';

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'self-repair-gate-'));
  const identityPath = path.join(root, '.autoresearch', 'observer-identity.json');
  const registry = new Map();
  const services = new Map();
  const ctx = {
    agents: { get: id => registry.get(id) },
    get: (name, fallback) => services.has(name) ? services.get(name) : fallback,
    provide: (name, value) => { services.set(name, value); },
    effect: fn => { fn(); return () => {}; },
  };
  services.set('goalObserver', {
    identityPath,
    version: 'test-version',
    mode: 'continuable',
    questionHandoffApi: '1',
    notifyQuestion: async () => ({ api: '1', ok: true }),
  });
  const agent = { id: 'agent-a', session: { id: 'session-a', header: { cwd: root } } };
  registry.set(agent.id, agent);
  return { root, ctx, services, identityPath, agent };
}

function mount(h, { gate, inspectEntry } = {}) {
  let tool;
  let inspectCalls = 0;
  applyWorkspaceReadOnly(
    h.ctx,
    {
      repoRoot: h.root,
      stateDir: path.join(h.root, 'state'),
      identityPath: h.identityPath,
      inspectEntry: () => { inspectCalls++; return (inspectEntry ?? (() => ({ state: 'unchanged' })))(); },
    },
    {
      acceptParent: candidate => candidate === h.agent,
      registerTool: definition => { tool = definition; return async () => { tool = undefined; }; },
      ...(gate === undefined ? {} : { isPluginEnabled: gate }),
    },
  );
  assert.ok(tool, '必须向宿主注册 self_repair 工具');
  return {
    tool: () => tool,
    service: () => h.services.get('selfRepair'),
    inspectCalls: () => inspectCalls,
  };
}

test('动态门｜停用后工具执行与 selfRepair 服务都拒绝，恢复后同一实例可用、不触碰观察者', async () => {
  const h = await fixture();
  try {
    let enabled = false;
    const calls = [];
    const m = mount(h, { gate: (id, agent) => { calls.push({ id, sessionId: agent?.session?.id }); return enabled; } });
    assert.ok(m.service() && m.tool(), '服务和工具必须已注册（装载不等于生效）');
    assert.equal(m.service().mutationAvailable, false);

    for (const [label, run] of [
      ['工具 inspect', () => m.tool().execute({ action: 'inspect', targetId: 'observer' }, { agent: h.agent })],
      ['工具 status', () => m.tool().execute({ action: 'status', targetId: 'observer' }, { agent: h.agent })],
      ['服务 inspect', () => m.service().inspect(h.agent)],
      ['服务 status', () => m.service().status(h.agent)],
    ]) {
      const raw = await run();
      const result = typeof raw === 'string' ? JSON.parse(raw) : raw;
      assert.equal(result.ok, false, `${label}：停用必须拒绝`);
      assert.equal(result.verdict, 'rejected');
      assert.equal(result.refusedBy, 'disabled');
      assert.equal(result.mutationAvailable, false);
      assert.match(result.reason, /停用/);
    }
    assert.equal(m.inspectCalls(), 0, '停用时不得触碰观察者检查');
    assert.ok(calls.length >= 4);
    assert.ok(calls.every(call => call.id === 'self-repair' && call.sessionId === 'session-a'));

    // 恢复：同一个已挂载工具/服务立即重新走真实 inspect/status 路径，无需重载。
    enabled = true;
    const inspected = JSON.parse(await m.tool().execute({ action: 'inspect', targetId: 'observer' }, { agent: h.agent }));
    assert.equal(inspected.ok, true);
    assert.equal(inspected.verdict, 'service-observed');
    assert.equal(inspected.mutationAvailable, false);
    assert.equal(inspected.recovered, false);
    assert.equal((await m.service().status(h.agent)).ok, true);
    assert.equal(m.inspectCalls(), 1);

    // 再停用：同一实例立即再次拒绝，不新增观察者检查。
    enabled = false;
    const again = JSON.parse(await m.tool().execute({ action: 'inspect', targetId: 'observer' }, { agent: h.agent }));
    assert.equal(again.refusedBy, 'disabled');
    assert.equal((await m.service().inspect(h.agent)).refusedBy, 'disabled');
    assert.equal(m.inspectCalls(), 1);
  } finally {
    await fs.rm(h.root, { recursive: true, force: true });
  }
});

test('动态门｜未注入 isPluginEnabled 时保持原行为；门抛错按停用处理', async () => {
  const plain = await fixture();
  const broken = await fixture();
  try {
    const m = mount(plain);
    const result = JSON.parse(await m.tool().execute({ action: 'inspect', targetId: 'observer' }, { agent: plain.agent }));
    assert.equal(result.ok, true);
    assert.equal(result.verdict, 'service-observed');
    assert.equal((await m.service().inspect(plain.agent)).ok, true);

    const g = mount(broken, { gate: () => { throw new Error('gate failed'); } });
    const denied = JSON.parse(await g.tool().execute({ action: 'inspect', targetId: 'observer' }, { agent: broken.agent }));
    assert.equal(denied.refusedBy, 'disabled');
    assert.equal(g.inspectCalls(), 0);
  } finally {
    await fs.rm(plain.root, { recursive: true, force: true });
    await fs.rm(broken.root, { recursive: true, force: true });
  }
});
