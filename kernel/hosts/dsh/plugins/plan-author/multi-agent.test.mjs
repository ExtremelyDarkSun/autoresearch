// GENERATED-BY: r95 多 agent 验收（独立短目标，2026-12-04）
// PURPOSE: 用**真实生产入口**（index.mjs 的 apply + propose_experiment_plan.execute）+
//          按原生 continuable 宿主契约建模的隔离假宿主，证明方案作者真的是「独立、无工具、可续接」的子会话：
//          ① 宿主真的建出一个自己的子会话（provider=spawn、父会话谱系、无种子、只读、空工具表）；
//          ② 同一 workflow 第二轮只发 sendMessage 到**同一个 childId**（不是再 start 一次、不是无状态模型调用）；
//          ③ 换 workflow / 换父会话都不串（身份、事件、版本各自独立）；
//          ④ 版本与基线不对就拒，且**零宿主交互**；
//          ⑤ 子会话确实没有工具（模型请求里也没有）；
//          ⑥ 故障不伪造：宿主拒绝 start、宿主没有该会话、输出不合格、stopReason=error 都不产出「已交付」，
//             也不把从未存在的 childId 立成可续接身份；
//          ⑦ 宿主缺原生续接能力时明报，不退回无状态调用。
// ORIGIN: 本仓库 kernel/contracts/framework_expectations.md 的 §13.2 K15–K23（持续方案子 agent：单向提纯与完整回传）
//         + 用户 2026-12-04「多 agent 架构没搭好」的验收要求（不按 count spawn 函数判通过）。
// CUMULATIVE-DELTA: 首版。⛔ 只本地合成数据，不联网、不调用真实模型、不碰真实 profile/session/topic 库。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { apply, TOOL } from './index.mjs';
import * as pluginModule from './index.mjs';
import { createHost, defaultPlan } from './testing-fixture.mjs';
import defineToolStandIn from './test-define-tool.mjs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// 夹具根一律落系统临时目录，⛔ 不往源码树里写（与 index.test.mjs 同一条基线）。
const testRoot = process.env.PLAN_AUTHOR_TEST_ROOT ?? path.join(os.tmpdir(), 'dsh-plan-author-tests');
const PARENT = 'root-plan';
const PARENT2 = 'root-plan-2';

/**
 * 起一个隔离假宿主并挂上插件（真实生产入口）。
 * @param {object} [options] - 透传给 createHost 的夹具开关，外加 configExtra。
 * @returns {Promise<object>} 测试句柄。
 */
async function harness(options = {}) {
  await fs.mkdir(testRoot, { recursive: true });
  const root = options.root ?? await fs.mkdtemp(path.join(testRoot, 'multi-'));
  const host = createHost({ ...options, root });
  await apply(host.ctx, {
    enabled: true,
    projectRoot: root,
    diagnosticsDir: path.join(root, 'temp/plan_author'),
    stateDir: options.stateDir ?? path.join(root, 'state'),
    timeoutMs: options.timeoutMs ?? 60000,
    agentOptions: options.agentOptions ?? {},
    ...(options.configExtra ?? {}),
  }, { continuationSdk: host.sdk, defineTool: defineToolStandIn });
  const stateDir = options.stateDir ?? path.join(root, 'state');
  const toolFor = parentId => host.tool(parentId);
  const invoke = (args, { parentId = PARENT, signal } = {}) => {
    const tool = toolFor(parentId);
    assert.ok(tool, `父会话 ${parentId} 上必须挂上 ${TOOL}`);
    const agent = host.agentsById.get(parentId);
    assert.ok(agent, `夹具里应有父会话 ${parentId}`);
    return tool.execute(args, { agent, signal: signal ?? new AbortController().signal });
  };
  const recordOf = async workflowId => {
    const names = await fs.readdir(stateDir).catch(() => []);
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      let value;
      try { value = JSON.parse(await fs.readFile(path.join(stateDir, name), 'utf8')); } catch { continue; }
      if (value.workflowId === workflowId) return value;
    }
    return undefined;
  };
  const loadedExists = () => fs.readFile(path.join(root, 'temp/plan_author/loaded.json'), 'utf8').then(() => true, () => false);
  const dispose = async () => { const disposer = host.effects[0]?.(); if (typeof disposer === 'function') await disposer(); };
  return { root, host, stateDir, toolFor, invoke, recordOf, loadedExists, dispose };
}
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');

/**
 * 真实 Cordis 加载用例的前置条件（仓库既有做法：能解析到官方包才跑，否则**明确跳过**并说原因）。
 * ⛔ 只读本机 profile 的 node_modules 解析结果，不写 profile、不联网、不调用模型。
 * @returns {false|string} false = 可跑；字符串 = 跳过原因。
 */
function realHostSkip() {
  const profileDir = path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles');
  const cordisPath = process.env.CORDIS_MODULE
    ?? path.join(profileDir, 'node_modules/@deepseek-ai/cordis/lib/index.js');
  if (!fss.existsSync(cordisPath)) return `跳过：本机没有真实 @deepseek-ai/cordis（${cordisPath}）`;
  try {
    const require = createRequire(path.join(profileDir, 'package.json'));
    for (const name of ['@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-subagent', '@deepseek-ai/dsh-agent', '@deepseek-ai/dsh-sandbox-policy', '@deepseek-ai/dsh-scope']) {
      require.resolve(name);
    }
    return false;
  } catch (error) {
    return `跳过：本机 profile 解析不全官方包（${error.message}）`;
  }
}

test('A13 真实 Cordis Context + 真实官方包加载：inject 声明够用、工具与系统提示真的挂上、dispose 可释放', { skip: realHostSkip() }, async () => {
  const profileDir = path.join(process.env.USERPROFILE ?? '', '.dsh', 'profiles');
  const cordisPath = process.env.CORDIS_MODULE ?? path.join(profileDir, 'node_modules/@deepseek-ai/cordis/lib/index.js');
  const cordis = await import(pathToFileURL(cordisPath).href);
  const dir = await fs.mkdtemp(path.join(testRoot, 'cordis-'));
  const projectRoot = path.join(dir, 'proj');
  await fs.mkdir(projectRoot, { recursive: true });
  const registered = [];
  const sections = [];
  const calls = { start: 0, send: 0 };
  const ctx = new cordis.Context();
  // 宿主服务用最薄的替身：本用例只验「插件在真实 Cordis 下挂得起来」，⛔ 不派工、不调模型。
  const root = {
    session: { id: 'root-cordis', header: { origin: 'root', delegationDepth: 0, cwd: projectRoot }, ownEvents: () => [] },
    steer() {},
    get ctx() { return ctx; },
  };
  ctx.provide('agents', { roots: () => [root], list: () => [root], get: () => undefined });
  ctx.provide('subagents', {
    async startContinuable() { calls.start += 1; throw new Error('本用例不派工'); },
    async sendMessage() { calls.send += 1; throw new Error('本用例不派工'); },
    async drainContinuableChildren() {},
    interrupt() {},
  });
  ctx.provide('tools', { register: (definition) => { registered.push(definition); return () => {}; }, guard: () => () => {} });
  ctx.provide('systemPrompt', { section: (section) => { sections.push(section); return () => {}; } });

  // 走真实 Cordis 的插件协议（会按 export const inject 检查依赖声明）。
  const fiber = ctx.plugin(pluginModule, {
    enabled: true,
    projectRoot,
    profileDir,
    diagnosticsDir: path.join(dir, 'diag'),
    stateDir: path.join(dir, 'state'),
    timeoutMs: 5000,
  });
  for (let i = 0; i < 150 && registered.length === 0; i += 1) await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(registered.map(definition => definition.name), [TOOL], '真实 Cordis 下工具必须注册成功（inject 声明够用）');
  assert.deepEqual(sections.map(section => section.name).sort(), ['plan-author', 'plan-author-current-plan']);
  // 真实 @deepseek-ai/dsh-tools 的 defineTool 把声明式 parameters 归一成 JSON Schema：
  // 这里就能顺带核「输入只收四类材料（design/facts/outcomes/review_feedback）」在真实宿主 schema 里也没多没少。
  assert.equal(typeof registered[0].execute, 'function');
  assert.equal(registered[0].parameters.type, 'object');
  assert.deepEqual(Object.keys(registered[0].parameters.properties).sort(), ['design', 'facts', 'outcomes', 'review_feedback']);
  assert.equal(registered[0].parameters.required.includes('design'), true);
  assert.ok(registered[0].output?.schema, '返回结构必须先声明 output.schema（真实 defineTool 要求）');

  const loadedPath = path.join(dir, 'diag', 'loaded.json');
  for (let i = 0; i < 150; i += 1) {
    if (await fs.access(loadedPath).then(() => true, () => false)) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  const loaded = JSON.parse(await fs.readFile(loadedPath, 'utf8'));
  assert.equal(loaded.tool, TOOL);
  assert.equal(loaded.identityRestore, 'park-restore', '真实 profile 里解析到了带 park+restore 的续接池');
  assert.equal(loaded.poolSource, './continuable.mjs');
  assert.deepEqual(loaded.authorTools, []);
  assert.equal(loaded.inheritsParentContext, false);
  assert.deepEqual(loaded.mountedSessions, ['root-cordis']);
  assert.equal(loaded.stateDir.startsWith(dir), true, '状态必须落在本用例的临时目录，不写真实 profile');

  // dispose：真实 Cordis 里 effect 清理必须能跑完，且全程没有任何派工。
  await fiber.dispose();
  assert.deepEqual(calls, { start: 0, send: 0 }, '本用例只做加载，不得真的派子会话');
});

test('A1 首轮：宿主真的建出一个独立子会话（provider=spawn / 父会话谱系 / 无种子 / 只读 / 空工具表）', async () => {
  const marker = '父会话私密口令-XYZ';
  const h = await harness({ parentEvents: [{ type: 'user/message', data: { message: { content: [{ type: 'text', text: marker }] } } }] });
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.ok, true);
  assert.equal(payload.plan_version, 'v1');
  const childId = payload.conversation.sessionId;

  // ① 宿主的真实调用账：确实走了 startContinuable，且 provider=spawn（fork 继承上下文不算独立身份）。
  assert.equal(h.host.startSpecs.length, 1, '首轮只允许一次 startContinuable');
  const start = h.host.startSpecs[0];
  assert.equal(start.provider, 'spawn');
  assert.equal(start.childId, childId, '插件回报的 childId 必须就是宿主受理的那个');
  assert.deepEqual(start.toolFilter, { allow: [] }, '派工时就要声明空工具表');

  // ② 宿主侧的独立身份：这是宿主自己建出来的会话，不是插件本地编号。
  const child = h.host.children.get(childId);
  assert.ok(child, '宿主里必须真有这个子会话');
  assert.equal(child.session.header.parentSession, PARENT, '必须是本父会话的直接子级');
  assert.equal(child.session.header.origin, 'subagent');
  assert.equal(child.session.header.delegationDepth, 1);
  assert.equal(child.session.header.isSeeded, false, '独立 spawn：不带父聊天种子');
  assert.equal(child.session.events.filter(event => event.type === 'user/message').length, 1);

  // ③ 父会话材料没有进子会话（身份独立，不是同一上下文换标签）。
  assert.ok(!h.host.prompts[0].includes(marker));
  assert.ok(!JSON.stringify(child.session.events).includes(marker));

  // ④ 只读 + 空工具表（模型请求里也没有工具）。
  assert.equal(payload.conversation.sandboxMode, 'read-only');
  assert.deepEqual(payload.conversation.tools, []);
  assert.deepEqual(h.host.modelTools[0].tools, []);

  // ⑤ 完整研究正文 + 版本 + 变化/理由/未决/审阅处置/纠正处置/理解对齐（K19 的完整回传）。
  for (const key of ['plan', 'plan_text', 'plan_sha256', 'changes', 'rationale', 'open_questions', 'review_handling', 'corrections', 'interpretation_check', 'previous_version', 'baseline_version']) {
    assert.ok(Object.hasOwn(payload, key), `完整回传缺 ${key}`);
  }
  assert.ok(payload.plan_text.length > 400);
  assert.equal(payload.plan_sha256, sha256(payload.plan_text));
  assert.equal(payload.conversation.inheritsParentContext, false);

  // ⑥ 盘面身份 = 宿主身份。
  const record = await h.recordOf('demo-plan');
  assert.equal(record.childId, childId);
  assert.equal(record.plan_sha256, payload.plan_sha256);
});

test('A2 同 workflow 第二轮只 sendMessage 到同一 childId（不再 start、不是无状态调用）', async () => {
  const h = await harness();
  const first = JSON.parse(await h.invoke(h.host.args()));
  const childId = first.conversation.sessionId;
  const beforeEvents = h.host.children.get(childId).session.events.length;

  const second = JSON.parse(await h.invoke({ ...h.host.args(), design: { ...h.host.args().design, baseline_version: 'v1' } }));
  assert.equal(second.conversation.sessionId, childId, '同一 workflow 必须续接同一 childId');
  assert.equal(second.conversation.fresh, false);
  assert.equal(second.conversation.identityReused, true);
  assert.equal(second.conversation.turn, 2);
  assert.equal(second.plan_version, 'v2');

  // 宿主的真实调用账：第二轮一次 start 都没有，只有一次续接，目标就是同一个 child。
  assert.equal(h.host.startSpecs.length, 1, '第二轮不得再 startContinuable（那等于换人/新建）');
  assert.equal(h.host.sendCalls.length, 1, '第二轮必须走原生 sendMessage');
  assert.equal(h.host.sendCalls[0].id, childId);
  assert.equal(h.host.sendCalls[0].parentId, PARENT);
  assert.match(h.host.sendCalls[0].prompt, /同一设计工作流续接（第 2 轮）/);
  assert.match(h.host.sendCalls[0].prompt, /本轮必须返回的 version：v2/);

  // 宿主侧证据：同一个子会话自己的事件日志继续增长（不是插件自己记账）。
  assert.equal(h.host.children.size, 1, '不得多出第二个子会话');
  const events = h.host.children.get(childId).session.events;
  assert.ok(events.length > beforeEvents);
  assert.equal(events.filter(event => event.type === 'user/message').length, 2);
  assert.equal(events.filter(event => event.type === 'turn/end').length, 2);
  assert.deepEqual(h.host.modelTools.map(row => row.id), [childId, childId]);
  assert.deepEqual(h.host.modelTools[1].tools, []);

  const record = await h.recordOf('demo-plan');
  assert.equal(record.childId, childId);
  assert.equal(record.version, 'v2');
  assert.equal(record.history.length, 2);
});

test('A3 换 workflow 不串：两套身份、各自 v1、事件互不追加', async () => {
  const h = await harness();
  const a1 = JSON.parse(await h.invoke(h.host.args()));
  const b1 = JSON.parse(await h.invoke({ ...h.host.args(), design: { ...h.host.args().design, workflow_id: 'other-plan' } }));
  assert.notEqual(b1.conversation.sessionId, a1.conversation.sessionId, '不同 workflow 必须是不同子会话');
  assert.equal(b1.plan_version, 'v1', '另一条设计线从 v1 起，不继承 A 的版本');

  const aEvents = h.host.children.get(a1.conversation.sessionId).session.events.length;
  const bEvents = h.host.children.get(b1.conversation.sessionId).session.events.length;

  // 回到 A 续接：只有 A 的子会话增长，B 的不动。
  const a2 = JSON.parse(await h.invoke({ ...h.host.args(), design: { ...h.host.args().design, baseline_version: 'v1' } }));
  assert.equal(a2.conversation.sessionId, a1.conversation.sessionId);
  assert.equal(a2.plan_version, 'v2');
  assert.ok(h.host.children.get(a1.conversation.sessionId).session.events.length > aEvents);
  assert.equal(h.host.children.get(b1.conversation.sessionId).session.events.length, bEvents, 'B 的事件不得被 A 的续接污染');
  assert.equal(h.host.children.size, 2);

  const recA = await h.recordOf('demo-plan');
  const recB = await h.recordOf('other-plan');
  assert.equal(recA.childId, a1.conversation.sessionId);
  assert.equal(recB.childId, b1.conversation.sessionId);
  assert.equal(recA.version, 'v2');
  assert.equal(recB.version, 'v1', 'B 的版本不受 A 影响');
});

test('A4 同一 workflow_id 在两个父会话里各自独立（跨父会话不串身份）', async () => {
  const h = await harness({ extraParentIds: [PARENT2] });
  const one = JSON.parse(await h.invoke(h.host.args()));
  const two = JSON.parse(await h.invoke(h.host.args(), { parentId: PARENT2 }));
  assert.notEqual(two.conversation.sessionId, one.conversation.sessionId, '同一 workflow_id 在另一个父会话里也必须是另一个身份');
  assert.equal(two.plan_version, 'v1');
  assert.equal(h.host.children.get(one.conversation.sessionId).session.header.parentSession, PARENT);
  assert.equal(h.host.children.get(two.conversation.sessionId).session.header.parentSession, PARENT2);

  // 各自的第二轮仍续接各自的 child。
  const oneAgain = JSON.parse(await h.invoke({ ...h.host.args(), design: { ...h.host.args().design, baseline_version: 'v1' } }));
  assert.equal(oneAgain.conversation.sessionId, one.conversation.sessionId);
  assert.equal(oneAgain.plan_version, 'v2');
  const twoAgain = JSON.parse(await h.invoke({ ...h.host.args(), design: { ...h.host.args().design, baseline_version: 'v1' } }, { parentId: PARENT2 }));
  assert.equal(twoAgain.conversation.sessionId, two.conversation.sessionId);
  assert.equal(twoAgain.plan_version, 'v2');
  assert.equal(h.host.startSpecs.length, 2, '两条线各建一次，共两次');
});

test('A5 版本/基线不对一律拒，且对宿主零交互（不新建、不续接）', async () => {
  const h = await harness();
  await h.invoke(h.host.args());
  const starts = h.host.startSpecs.length;
  const sends = h.host.sendCalls.length;

  // ① 缺 baseline_version。
  await assert.rejects(h.invoke(h.host.args()), error => error.code === 'PLAN_AUTHOR_BASELINE_REQUIRED');
  // ② 基线指错版本。
  const wrong = h.host.args();
  wrong.design.baseline_version = 'v0';
  await assert.rejects(h.invoke(wrong), error => error.code === 'PLAN_AUTHOR_BASELINE_MISMATCH');
  // ③ 模型仍返回 v1（版本不前进）。
  const stale = await harness({ planFor: prompt => ({ ...defaultPlan(prompt), version: 'v1' }) });
  await stale.invoke(stale.host.args());
  const staleStarts = stale.host.startSpecs.length;
  const repeat = stale.host.args();
  repeat.design.baseline_version = 'v1';
  repeat.review_feedback[0].about_version = 'v1';
  await assert.rejects(stale.invoke(repeat), error => error.code === 'PLAN_RESULT_VERSION_NOT_ADVANCING');
  assert.equal(stale.host.startSpecs.length, staleStarts, '版本不合格也不得再开新会话');

  // ①② 全程没有碰子会话。
  assert.equal(h.host.startSpecs.length, starts);
  assert.equal(h.host.sendCalls.length, sends);
  const record = await h.recordOf('demo-plan');
  assert.equal(record.version, 'v1');
  assert.equal(record.revision, 1);
});

test('A6 子会话确实没有工具：restrict/guard/模型请求三处都空', async () => {
  const h = await harness();
  const payload = JSON.parse(await h.invoke(h.host.args()));
  const childId = payload.conversation.sessionId;
  const child = h.host.children.get(childId);
  assert.deepEqual(child.restrictedTo, [], '宿主 restrict 的 allow 必须是空数组');
  assert.match(child.guard({ name: 'read' }), /禁止/);
  assert.match(child.guard({ name: 'write' }), /禁止/);
  assert.match(child.guard({ name: 'shell' }), /禁止/);
  assert.deepEqual(h.host.modelTools[0].tools, [], '模型这一轮真的没有拿到工具');
  // 宿主/别的插件注入到注册表的工具不算子会话的能力：也不能出现在模型工具表里。
  assert.equal(h.host.modelTools[0].tools.includes('tool_catalog_gap'), false);
});

test('A7 宿主拒绝 start：不落伪造 childId、不产出正文，同一 workflow 仍可重建（不永久锁死）', async () => {
  const h = await harness({ startFail: true, startFailTimes: 1 });
  await assert.rejects(h.invoke(h.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.match(error.message, /未自动重试/);
    assert.equal(/\"ok\":true/.test(error.message), false, '失败里不得夹带"已交付"');
    assert.equal(error.identityMaterialized, false, '必须明说本轮身份从未物化');
    assert.match(error.message, /身份从未物化/);
    assert.equal(/子会话停止未确认/.test(error.message), false, '没建出子会话就不能报「子会话停止未确认」');
    return true;
  });
  // 盘面不写 stub（否则会变成可续接身份，或按限额绕过）。
  assert.equal(await h.recordOf('demo-plan'), undefined);
  assert.equal(h.host.children.size, 0, '宿主里不该凭空多出子会话');
  assert.equal(h.host.sendCalls.length, 0);

  // 同一 workflow 再来一次：宿主这次受理，拿到的是**新**childId，版本从 v1 起。
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.ok, true);
  assert.equal(payload.conversation.fresh, true);
  assert.equal(payload.plan_version, 'v1');
  assert.equal(h.host.startSpecs.length, 2);
  assert.notEqual(h.host.startSpecs[0].childId, h.host.startSpecs[1].childId, '失败的那次 id 不得被当成已建立身份复用');
  const record = await h.recordOf('demo-plan');
  assert.equal(record.childId, payload.conversation.sessionId);
  assert.equal(record.childId, h.host.startSpecs[1].childId);
});

test('A8 盘面有 childId 但宿主没有该会话：报错不假装续接，宿主也不凭空造 child', async () => {
  const root = await fs.mkdtemp(path.join(testRoot, 'ghost-'));
  const stateDir = path.join(root, 'state');
  await fs.mkdir(stateDir, { recursive: true });
  const ghost = randomUUID();
  await fs.writeFile(path.join(stateDir, `${createHash('sha256').update(`${PARENT}\ndemo-plan`).digest('hex').slice(0, 16)}.json`), JSON.stringify({
    schemaVersion: 2, parentSessionId: PARENT, workflowId: 'demo-plan', childId: ghost,
    route: '{}', turns: 1, historyChars: 100, version: 'v1', revision: 1, history: [],
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
  }, null, 2));
  const h = await harness({ root, stateDir });
  const args = h.host.args();
  args.design.baseline_version = 'v1';
  await assert.rejects(h.invoke(args), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.match(error.message, /未自动重试/);
    assert.equal(error.identityMaterialized, false);
    assert.match(error.message, /盘面原有身份原样保留/, '不得把「盘面还有旧身份」说成「下次就是新建」');
    return true;
  });
  // 关键：宿主的会话存储里本来就没有它 ⇒ 宿主拒绝续接，不产生「同一 childId 新会话」的假象。
  assert.equal(h.host.sendCalls.length, 1);
  assert.equal(h.host.sendCalls[0].id, ghost);
  assert.equal(h.host.children.has(ghost), false, '不得凭空造出 child');
  assert.equal(h.host.startSpecs.length, 0, '也不得改建成新会话冒充续接');
  const record = await h.recordOf('demo-plan');
  assert.equal(record.childId, ghost, '盘面身份不得被改写');
  assert.equal(record.version, 'v1', '失败不产生新版本');
});

test('A9 宿主缺原生续接能力：明报，不挂工具、不写 loaded.json、不退回无状态调用', async () => {
  for (const missing of ['startContinuable', 'sendMessage', 'drainContinuableChildren', 'interrupt']) {
    const root = await fs.mkdtemp(path.join(testRoot, `cap-${missing}-`));
    const host = createHost({ root });
    delete host.ctx.subagents[missing];
    await assert.rejects(apply(host.ctx, {
      enabled: true,
      projectRoot: root,
      diagnosticsDir: path.join(root, 'temp/plan_author'),
      stateDir: path.join(root, 'state'),
    }, { continuationSdk: host.sdk, defineTool: defineToolStandIn }), new RegExp(`宿主缺少原生续接接口：${missing}`));
    assert.equal(host.tool(), undefined, `缺 ${missing} 时不得挂工具`);
    assert.equal(await fs.readFile(path.join(root, 'temp/plan_author/loaded.json'), 'utf8').then(() => true, () => false), false);
  }
});

test('A10 反例：只存 childId / 换个父会话发消息都不能冒充原生续接（夹具按宿主契约拒绝）', async () => {
  const h = await harness({ extraParentIds: [PARENT2] });
  const payload = JSON.parse(await h.invoke(h.host.args()));
  const childId = payload.conversation.sessionId;

  // ① 宿主从没建过的 childId：拒绝（真实宿主也要按持久 header 校验，不会凭空造）。
  const ghost = randomUUID();
  await assert.rejects(h.host.ctx.subagents.sendMessage(h.host.agentsById.get(PARENT), ghost, [{ type: 'text', text: '续接一个不存在的会话' }]),
    /不是宿主已知会话|unknown/);
  assert.equal(h.host.children.has(ghost), false);

  // ② 另一个父会话续接别人的 child：拒绝（宿主判据：child.session.header.parentSession）。
  await assert.rejects(h.host.ctx.subagents.sendMessage(h.host.agentsById.get(PARENT2), childId, [{ type: 'text', text: '换个父会话接着聊' }]),
    /belongs to another parent session|另一个父会话/);

  // ③ 同一个 childId 再 start 一次：拒绝（宿主：该 child 已存在）。
  await assert.rejects(h.host.ctx.subagents.startContinuable({
    provider: 'spawn', childId, label: 'x', request: { parent: h.host.agentsById.get(PARENT), prompt: [{ type: 'text', text: 'x' }] },
  }), /已存在|already exists/);
  // ④ provider 不是 spawn（fork 继承上下文）也不许当独立身份。
  await assert.rejects(h.host.ctx.subagents.startContinuable({
    provider: 'fork', childId: randomUUID(), label: 'x', request: { parent: h.host.agentsById.get(PARENT), prompt: [{ type: 'text', text: 'x' }] },
  }), /provider=spawn|spawn/);

  // 三次拒绝都没改变宿主状态：仍只有一个子会话、只有一次 start。
  assert.equal(h.host.children.size, 1);
  assert.equal(h.host.startSpecs.length, 1);
});

test('A12 宿主无法证明子会话已无活运行时：保守拒绝重建，也不伪造成功（查不到 ≠ 已停）', async () => {
  const h = await harness({ startFail: true, startFailTimes: 1, omitSessionsRegistry: true });
  await assert.rejects(h.invoke(h.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.equal(error.identityMaterialized, false);
    return true;
  });
  // 宿主只剩一份注册表、且都没有该 child ⇒ 只能算「不可判」。这里必须保守：不许重建、也不许说成功。
  await assert.rejects(h.invoke(h.host.args()), error => error.code === 'UNCONFIRMED_STOP');
  assert.equal(h.host.children.size, 0);
  assert.equal(h.host.startSpecs.length, 1, '不可判时不得再新建子会话');
  assert.equal(await h.recordOf('demo-plan'), undefined, '也不得写一份看起来可续接的身份');
});

test('A11 故障不伪造作者完整产物：stopReason=error / 空输出都不当交付', async () => {
  // ① 子会话没跑完（stopReason=error）。
  const errored = await harness({ stopReason: 'error' });
  await assert.rejects(errored.invoke(errored.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.match(error.message, /未自动重试/);
    assert.equal(error.stopReason, 'error', '失败原因要如实带出来');
    return true;
  });
  const brokenRecord = await errored.recordOf('demo-plan');
  assert.equal(brokenRecord.version, undefined, '没跑完不得产出有效版本');
  assert.equal(brokenRecord.plan_text, undefined, '没跑完不得把半成品当完整正文落盘');
  assert.equal(brokenRecord.lastFailure.code, 'PLAN_AUTHOR_FAILED');

  // ② 子会话这一轮交白卷。
  const blank = await harness({ planFor: () => '' });
  await assert.rejects(blank.invoke(blank.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.equal(/\"ok\":true/.test(error.message), false);
    return true;
  });
  const blankRecord = await blank.recordOf('demo-plan');
  assert.equal(blankRecord.version, undefined);
  assert.equal(blankRecord.plan_text, undefined);

  // ③ 输出不合契约（模型自造 fact id）：拒收，且不推进版本。
  const invalid = await harness({ planFor: prompt => ({ ...defaultPlan(prompt), corrections: [{ fact_id: 'U9', effect: 'unknown', note: '自造 id。' }] }) });
  await assert.rejects(invalid.invoke(invalid.host.args()), error => error.code === 'PLAN_RESULT_UNKNOWN_FACT');
  const invalidRecord = await invalid.recordOf('demo-plan');
  assert.equal(invalidRecord.version, undefined);
  assert.equal(invalidRecord.plan_text, undefined);
});
