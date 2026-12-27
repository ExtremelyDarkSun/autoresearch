// GENERATED-BY: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)
// LAST-EDIT: 2026-12-26 DSH 独立维护子会话，统一问题驱动的方案设计与审阅提示。此前：2026-12-25 DSH 维护子会话。此前：2026-12-16 独立派工跟随父请求。此前： 2026-12-16 追加独立只读首审派工。此前： DSH agent（2026-12-15 +08:00）。追加动态门 isPluginEnabled 用例：停用拒绝/提示为空/不派子会话，重新启用同实例同身份续接。
// PREVIOUS-LAST-EDIT: 实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 15:58 +08:00）。
//   新增两条针对性回归：①分工口径落到工具说明/父会话提示/loaded.json；②【职责边界】每轮都发（第二轮也带，
//   覆盖旧首轮要求）。既有身份、续接、只读空工具表、落盘、投影测试一律不改。
// PURPOSE: 离线验证插件接线：工具挂载、首轮独立会话、同工作流续接、只读空工具表、
//          并发拒绝、失败保留身份、热重载冷恢复同一 childId、恢复不了直接拒、落盘失败不当成功。
//          不联网、不调用真实模型、不写研究文件（只在 temp/plan-author-tests 下建夹具目录）。
// ORIGIN: install/dsh-plan-author/index.mjs 的真实工具与续接池接线。
// CUMULATIVE-DELTA: 2026-12-26 对齐按需使用、机制与方向建议、证据积累和决策分支。此前：2026-12-25 覆盖普通与专题局部改正、越界拒绝、身份恢复、预算和截止时间。此前：工作区派工按父会话实时路由，保持角色隔离。此前： 审计只派工，独立池及任期复核，不登记。此前： 本版 +2 例（分工口径、每轮边界覆盖旧要求）；初版 19 例保留。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { apply, TOOL } from './index.mjs';
import { createHost, defaultPlan, SAMPLE_PLAN } from './testing-fixture.mjs';
import defineToolStandIn from './test-define-tool.mjs';
import os from 'node:os';

// 测试根：默认落系统临时目录（可用 PLAN_AUTHOR_TEST_ROOT 覆盖到别处），⛔ 不往源码树里写夹具。
const testRoot = process.env.PLAN_AUTHOR_TEST_ROOT ?? path.join(os.tmpdir(), 'dsh-plan-author-tests');

async function harness(options = {}) {
  await fs.mkdir(testRoot, { recursive: true });
  const root = options.root ?? await fs.mkdtemp(path.join(testRoot, 'case-'));
  const host = createHost({ ...options, root });
  // 夹具的 profileDir 是临时目录、本机也不保证有宿主 profile：离线基线**一律**用 defineTool 替身，
  // 不探测本机 profile（否则「离线」会隐含依赖某台机器装了 @deepseek-ai/dsh-tools）。
  const dependencies = { parentRoute: options.parentRoute, auditBinding: options.auditBinding, continuationSdk: host.sdk, defineTool: options.defineTool ?? defineToolStandIn,
    ...(typeof options.isPluginEnabled === 'function' ? { isPluginEnabled: options.isPluginEnabled } : {}) };
  await apply(host.ctx, {
    // 本插件出厂关闭（移植差异）：测试必须显式打开，否则什么都不挂。
    enabled: true,
    projectRoot: root,
    diagnosticsDir: path.join(root, 'temp/plan_author'),
    // 夹具一律显式给 stateDir，避免测试写到真实 profile 的持久状态里。
    ...(options.stateDir === 'default' ? {} : { stateDir: options.stateDir ?? path.join(root, 'temp/plan_author/workflows') }),
    ...(options.profileDir === undefined ? {} : { profileDir: options.profileDir }),
    timeoutMs: options.timeoutMs ?? 60000,
    agentOptions: options.agentOptions ?? {},
    ...(options.configExtra ?? {}),
  }, dependencies);
  const loadedStateDir = (await fs.readFile(path.join(root, 'temp/plan_author/loaded.json'), 'utf8').then(JSON.parse).catch(() => ({}))).stateDir;
  const stateDir = options.stateDir === 'default' || options.stateDir === undefined
    ? (loadedStateDir ?? path.join(root, 'temp/plan_author/workflows'))
    : options.stateDir;
  const tool = host.tool();
  const section = name => host.sections.find(item => item.name === name);
  const sectionText = name => {
    const found = section(name);
    if (found === undefined) return undefined;
    return typeof found.text === 'function' ? found.text({}) : found.text;
  };
  const invoke = (args, exec = {}) => tool.execute(args, { agent: host.parent, signal: exec.signal ?? new AbortController().signal });
  const record = async workflowId => {
    const names = await fs.readdir(stateDir).catch(() => []);
    for (const name of names) {
      if (!name.endsWith('.json')) continue;
      let value;
      try { value = JSON.parse(await fs.readFile(path.join(stateDir, name), 'utf8')); } catch { continue; }
      if (value.workflowId === workflowId) return value;
    }
    return undefined;
  };
  const loaded = async () => JSON.parse(await fs.readFile(path.join(root, 'temp/plan_author/loaded.json'), 'utf8'));
  const events = async () => {
    try {
      const text = await fs.readFile(path.join(root, 'temp/plan_author/events.jsonl'), 'utf8');
      return text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  const dispose = async () => { const disposer = host.effects[0]?.(); if (typeof disposer === 'function') await disposer(); };
  return { root, host, tool, invoke, record, loaded, events, dispose, stateDir, section, sectionText };
}
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
/**
 * 本文件的 defineTool **默认一律用 `test-define-tool.mjs` 替身**，续接 SDK 一律用夹具的 `host.sdk` 替身。
 * ⛔ 不去探测本机 profile、不 import 本机 `@deepseek-ai/dsh-tools`：那会让「离线测试」隐含依赖某台机器的安装。
 * 真实包的对照测试是可选的，见文件末尾那条 `skip` 明确标注的用例。
 */
const REAL_DEFINE_TOOL = process.env.PLAN_AUTHOR_REAL_DEFINE_TOOL === '1';

test('离线基线：默认注入 defineTool 替身，且删掉 DSH_PROFILE_DIR 也照样跑完整一轮', async () => {
  const saved = process.env.DSH_PROFILE_DIR;
  const plain = await harness();
  assert.ok(plain.tool, '默认 harness 必须挂上工具（替身注入失败会直接缺工具）');
  // 把本机 profile 变量摘掉再跑一轮：仍然成功 ⇒ 这条基线不依赖任何本机安装。
  delete process.env.DSH_PROFILE_DIR;
  try {
    const h = await harness();
    const payload = JSON.parse(await h.invoke(h.host.args()));
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.conversation.tools, []);
  } finally {
    if (saved !== undefined) process.env.DSH_PROFILE_DIR = saved;
  }
});

test('挂载：工具、系统提示、续接池来源与哈希都写进 loaded.json', async () => {
  const h = await harness();
  assert.ok(h.tool, '应挂上 propose_experiment_plan');
  const loaded = await h.loaded();
  assert.equal(loaded.tool, TOOL);
  assert.equal(loaded.authorTools.length, 0);
  assert.equal(loaded.sandboxMode, 'read-only');
  assert.equal(loaded.inheritsParentContext, false);
  assert.equal(loaded.singleFlightPerSession, true);
  assert.equal(loaded.autoRetry, false);
  assert.equal(loaded.identityRestore, 'park-restore');
  // 续接池只认同目录副本（移植时收窄），不要指向本仓库不存在的插件目录。
  assert.equal(loaded.poolSource, './continuable.mjs');
  assert.match(loaded.poolSha256, /^[a-f0-9]{64}$/);
  assert.equal(loaded.versionPolicy.includes('baseline_version'), true);
  assert.ok(h.host.sections.some(section => section.name === 'plan-author'));
});

test('defineTool 替身自身的契约：合法参数放行、嵌套未知键与枚举越界都拒', () => {
  const tool = defineToolStandIn({
    name: 'demo',
    parameters: {
      design: {
        type: 'object',
        additionalProperties: false,
        properties: {
          workflow_id: { type: 'string', required: true },
          experiment_kind: { type: 'string', enum: ['confirmatory', 'exploratory'], required: true },
        },
      },
      facts: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' } } } },
    },
    execute: async args => JSON.stringify({ ok: true, keys: Object.keys(args) }),
  });
  return (async () => {
    const ok = await tool.execute({ design: { workflow_id: 'w', experiment_kind: 'confirmatory' }, facts: [{ id: 'F1' }] }, {});
    assert.equal(JSON.parse(ok).ok, true);
    await assert.rejects(tool.execute({ design: { workflow_id: 'w', experiment_kind: 'confirmatory', notes: 'x' }, facts: [] }, {}), /additional property/);
    await assert.rejects(tool.execute({ design: { workflow_id: 'w', experiment_kind: 'other' }, facts: [] }, {}), /invalid arguments/);
    await assert.rejects(tool.execute({ design: { experiment_kind: 'confirmatory' }, facts: [] }, {}), /必填/);
  })();
});

test('替身接线：整轮跑到 ok，且嵌套未知键被替身拦下', async () => {
  const h = await harness();
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.conversation.tools, []);
  const bad = h.host.args();
  bad.design.notes = '顺手加点';
  await assert.rejects(h.invoke(bad), /invalid arguments|additional property/);
});

test('出厂关闭：enabled 缺省或 false 时不挂工具、不注册系统提示、不写 loaded.json', async () => {
  for (const config of [{}, { enabled: false }]) {
    const root = await fs.mkdtemp(path.join(testRoot, 'disabled-'));
    const host = createHost({ root });
    await apply(host.ctx, {
      projectRoot: root,
      diagnosticsDir: path.join(root, 'temp/plan_author'),
      stateDir: path.join(root, 'state'),
      ...config,
    }, { continuationSdk: host.sdk, defineTool: defineToolStandIn });
    assert.equal(host.tool(), undefined, '未启用不得挂工具');
    assert.equal(host.sections.length, 0, '未启用不得注册系统提示');
    const loadedWritten = await fs.readFile(path.join(root, 'temp/plan_author/loaded.json'), 'utf8').then(() => true, () => false);
    assert.equal(loadedWritten, false, '未启用不得写 loaded.json');
  }
});

test('启用时 projectRoot 必填且必须是绝对路径：缺/相对/不存在都抛错，不退化到宿主 cwd', async () => {
  const root = await fs.mkdtemp(path.join(testRoot, 'root-required-'));
  const base = { enabled: true, diagnosticsDir: path.join(root, 'temp/plan_author'), stateDir: path.join(root, 'state') };
  const deps = host => ({ continuationSdk: host.sdk, defineTool: defineToolStandIn });
  // ① 缺 projectRoot：以前会退化成「对所有根会话放开」+ 诊断写进宿主 cwd，现在必须直接抛错。
  const missing = createHost({ root });
  await assert.rejects(apply(missing.ctx, { ...base }, deps(missing)), /projectRoot 必填/);
  assert.equal(missing.tool(), undefined, '被拒时不得挂工具');
  // ② 相对路径。
  const relative = createHost({ root });
  await assert.rejects(apply(relative.ctx, { ...base, projectRoot: 'relative/root' }, deps(relative)), /必须是绝对路径/);
  assert.equal(relative.tool(), undefined);
  // ③ 绝对但不存在。
  const absent = createHost({ root });
  await assert.rejects(apply(absent.ctx, { ...base, projectRoot: path.join(root, 'nope') }, deps(absent)), /不存在或不可读/);
  assert.equal(absent.tool(), undefined);
  // ④ 正例：绝对且存在 ⇒ 正常挂上（反例不能把正常路径打死）。
  const ok = createHost({ root });
  await apply(ok.ctx, { ...base, projectRoot: root }, deps(ok));
  assert.ok(ok.tool(), '给了合法 projectRoot 必须正常挂载');
});

test('分工口径落到工具说明、父会话提示与 loaded.json：作者只写研究框架', async () => {
  const h = await harness();
  const description = h.tool.description;
  assert.match(description, /研究框架/);
  assert.match(description, /不写实现/);
  assert.match(description, /由你决定/);
  const section = h.sectionText('plan-author');
  assert.match(section, /按需自主决定是否请作者协助设计/);
  assert.match(section, /新研究方案须独立首审/);
  for (const text of [section, description]) {
    assert.doesNotMatch(text, /研究问题\/假设\/对照/);
    for (const term of ['独立思考', '机制', '方向建议', '最小有信息量实验', '持续积累', '结果如何改变决策', '完整研究框架']) {
      assert.ok(text.includes(term), term);
    }
  }
  assert.match(section, /作者只写研究框架/);
  assert.match(section, /工具\/命令级执行顺序都由你自己决定/);
  assert.match(section, /随机化与交叉次序仍归作者/);
  assert.match(section, /不得代改它的\*\*研究语义\*\*/);
  assert.match(section, /wording_only/);
  assert.match(section, /deferred_to_main/);
  assert.match(section, /实现自由不等于绕过受控入口/);
  const loaded = await h.loaded();
  assert.equal(loaded.authorScope, 'research-framework-only');
  assert.equal(loaded.implementationOwner, 'main-agent');
  assert.equal(loaded.scopeBoundaryEveryTurn, true);
  assert.equal(loaded.scopeBoundarySupersedesFirstTurnRules, true);
  assert.equal(loaded.implementationFreedomBypassesGates, false);
});

test('【职责边界】每轮都发：第二轮提示词也带，并覆盖首轮旧要求（旧会话不必换身份）', async () => {
  const h = await harness();
  const first = JSON.parse(await h.invoke(h.host.args()));
  assert.match(h.host.prompts[0], /【职责边界（每轮生效）】/);
  assert.match(h.host.prompts[0], /工具与命令级执行顺序/);
  assert.match(first.next, /研究框架最终稿/);
  assert.match(first.next, /由你自己在实现阶段决定/);
  const args = h.host.args();
  args.design.baseline_version = 'v1';
  const second = JSON.parse(await h.invoke(args));
  assert.equal(second.conversation.sessionId, first.conversation.sessionId, '仍是同一身份，不新建');
  assert.match(h.host.prompts[1], /【职责边界（每轮生效）】/);
  assert.match(h.host.prompts[1], /覆盖/);
  assert.match(h.host.prompts[1], /判据要能指到哪份实现、哪个函数\/字段/);
  for (const text of h.host.prompts.slice(0, 2)) {
    assert.match(text, /独立思考.*机制假设/s);
    assert.match(text, /持续积累证据.*方向建议/s);
    assert.match(text, /完整研究框架正文/);
  }
  assert.match(h.host.prompts[1], /一般工程选择由主 agent 自行决定/);
  assert.ok(!h.host.prompts[1].startsWith('你是本项目的独立方案作者会话'));
});

test('工程层审阅落到 reviewBindings：deferred_to_main 只记录处置去向，不当批准', async () => {
  const planFor = prompt => {
    const base = defaultPlan(prompt);
    return {
      ...base,
      review_handling: base.review_handling.map(row => (row.feedback_id === 'R2'
        ? { feedback_id: 'R2', decision: 'deferred_to_main', how: '交主 agent 在实现阶段处理。' }
        : row)),
    };
  };
  const h = await harness({ planFor });
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.review_handling.find(row => row.feedback_id === 'R2').decision, 'deferred_to_main');
  const record = await h.record('demo-plan');
  const binding = record.reviewBindings.find(row => row.feedback_id === 'R2');
  assert.equal(binding.decision, 'deferred_to_main');
  assert.equal(binding.deferred_to_main, true);
  assert.equal(binding.decided_in_version, 'v1');
  // 绑定里没有"批准"语义的字段，也没有因此改动研究正文强制的实现清单。
  assert.equal(Object.hasOwn(binding, 'approved'), false);
});

test('首轮：独立会话、空工具表、只读、父会话材料不进子会话、返回完整正文并落盘', async () => {
  const marker = '父会话私密口令-ABC';
  const h = await harness({ parentEvents: [{ type: 'user/message', data: { message: { content: [{ type: 'text', text: marker }] } } }] });
  const args = h.host.args();
  const payload = JSON.parse(await h.invoke(args));
  assert.equal(payload.ok, true);
  assert.equal(payload.plan_version, 'v1');
  assert.ok(payload.plan_text.length > 400);
  assert.match(payload.plan_text, /research/);
  assert.equal(payload.conversation.fresh, true);
  assert.equal(payload.conversation.turn, 1);
  assert.equal(payload.conversation.identityReused, false);
  assert.deepEqual(payload.conversation.tools, []);
  assert.equal(payload.conversation.sandboxMode, 'read-only');
  assert.deepEqual(payload.corrections.map(row => row.fact_id).sort(), ['F2', 'F3', 'F4']);
  assert.deepEqual(payload.corrections.filter(row => row.fact_id === 'F2').map(row => row.effect), ['excluded']);
  assert.deepEqual(payload.corrections.filter(row => row.fact_id === 'F4').map(row => row.effect), ['unknown']);
  assert.equal(payload.interpretation_check.aligned, true);
  // 模型这一轮真的没有拿到任何工具。
  assert.deepEqual(h.host.modelTools[0].tools, []);
  // 父会话材料没有进子会话（独立 spawn、无种子）。
  assert.ok(!h.host.prompts[0].includes(marker));
  const childId = payload.conversation.sessionId;
  const childEvents = h.host.persisted.get(childId) ?? [];
  assert.ok(childEvents.length > 0);
  assert.ok(!JSON.stringify(childEvents).includes(marker));
  assert.equal(childEvents.filter(event => event.type === 'user/message').length, 1);
  // 执行 guard 仍拒绝任何工具。
  const child = h.host.children.get(childId);
  assert.match(child.guard({ name: 'read' }), /禁止/);
  assert.match(child.guard({ name: 'write' }), /禁止/);
  // 盘面：完整 input + 完整正文 + sha + 审阅绑定。
  const record = await h.record('demo-plan');
  assert.equal(record.childId, childId);
  assert.equal(record.plan_text, payload.plan_text);
  assert.equal(record.plan_sha256, sha256(payload.plan_text));
  assert.equal(record.input.facts.length, 5);
  assert.equal(record.input.review_feedback.length, 2);
  assert.equal(record.version, 'v1');
  assert.equal(record.revision, 1);
  assert.equal(record.history.length, 1);
  const binding = record.reviewBindings.find(row => row.feedback_id === 'R1');
  assert.equal(binding.about_version, null, '首轮没有声明针对版本时记为 null，不编造');
  assert.equal(binding.decided_in_version, 'v1');
  assert.equal(binding.text_sha256.length, 64);
  assert.equal(payload.state.file, path.join(h.stateDir, `${createHash('sha256').update('root-plan\ndemo-plan').digest('hex').slice(0, 16)}.json`));
});

test('第二轮：同一 workflow 续接同一 childId，版本递增到 v2，规则不重发', async () => {
  const h = await harness();
  const first = JSON.parse(await h.invoke(h.host.args()));
  const args = h.host.args();
  args.design.baseline_version = 'v1';
  args.review_feedback[0].about_version = 'v1';
  const second = JSON.parse(await h.invoke(args));
  assert.equal(second.conversation.sessionId, first.conversation.sessionId);
  assert.equal(second.conversation.fresh, false);
  assert.equal(second.conversation.identityReused, true);
  assert.equal(second.conversation.turn, 2);
  assert.equal(second.plan_version, 'v2');
  assert.ok(!h.host.prompts[1].startsWith('你是本项目的独立方案作者会话'));
  assert.match(h.host.prompts[1], /同一设计工作流续接（第 2 轮）/);
  assert.match(h.host.prompts[1], /本轮必须返回的 version：v2/);
  assert.deepEqual(h.host.modelTools[1].tools, []);
  const record = await h.record('demo-plan');
  assert.equal(record.version, 'v2');
  assert.equal(record.history.length, 2);
  assert.equal(record.reviewBindings.find(row => row.feedback_id === 'R1').decided_in_version, 'v2');
});

test('不同 workflow 是另一条会话，不能串话', async () => {
  const h = await harness();
  const first = JSON.parse(await h.invoke(h.host.args()));
  const args = h.host.args();
  args.design.workflow_id = 'other-plan';
  const other = JSON.parse(await h.invoke(args));
  assert.notEqual(other.conversation.sessionId, first.conversation.sessionId);
  assert.equal(other.plan_version, 'v1');
});

test('参数严格：额外顶层键与嵌套未知键都不收', async () => {
  const h = await harness();
  await assert.rejects(h.invoke({ ...h.host.args(), history: '父会话历史' }), error => error.code === 'PLAN_INPUT_EXTRA_KEY');
  const args = h.host.args();
  args.design.notes = '顺手加点';
  await assert.rejects(h.invoke(args), /invalid arguments|additional|not supported/i);
});

test('并发拒绝：本会话已有方案在写时不再派第二个', async () => {
  const h = await harness({ hang: true, timeoutMs: 120 });
  const args = h.host.args();
  const first = h.invoke(args);
  first.catch(() => {});
  await assert.rejects(h.invoke(args), error => error.code === 'PLAN_AUTHOR_BUSY');
  await assert.rejects(first, error => error.reason === 'timeout' || /超时/.test(error.message));
});

test('失败保留身份、不自动重试、不换人：同一 workflow 下次续接同一 childId', async () => {
  const h = await harness({ failDrive: true, failDriveTimes: 1 });
  const args = h.host.args();
  await assert.rejects(h.invoke(args), error => /未自动重试/.test(error.message));
  const failed = await h.record('demo-plan');
  assert.equal(failed.lastFailure.code.length > 0, true);
  assert.match(failed.childId, /[0-9a-f-]{36}/);
  assert.equal(failed.version, undefined);
  // 这一例是「投递后被拒、本轮没有 turn/end」：轮数如实为 0（不虚增）；
  // 「输出无效但本轮已跑完」的轮数保留由下一例（U1）覆盖。
  assert.equal(failed.turns, 0, '没有完成 turn 的失败不虚增轮数');
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.conversation.sessionId, failed.childId);
  assert.equal(payload.plan_version, 'v1');
  assert.equal(payload.conversation.fresh, false);
});

test('无效输出（模型自造 fact id）被拒时同样保留轮数，不推进版本', async () => {
  const bad = prompt => ({ ...defaultPlan(prompt), corrections: [{ fact_id: 'U1', effect: 'unknown', note: '自造 id。' }] });
  const h = await harness({ planFor: bad });
  await assert.rejects(h.invoke(h.host.args()), error => error.code === 'PLAN_RESULT_UNKNOWN_FACT');
  const record = await h.record('demo-plan');
  assert.equal(record.turns, 1, '无效输出这一轮的 turns 不能丢');
  assert.equal(record.version, undefined, '无效输出不产生有效版本');
  assert.equal(record.lastFailure.code, 'PLAN_RESULT_UNKNOWN_FACT');
});

test('热重载：新实例按盘面 childId 冷恢复同一身份，不换会话', async () => {
  const first = await harness();
  const payload = JSON.parse(await first.invoke(first.host.args()));
  const childId = payload.conversation.sessionId;
  await first.dispose();
  const second = await harness({ root: first.root, persisted: first.host.persisted });
  const events = await second.events();
  assert.ok(events.some(event => event.kind === 'identity-restored' && event.child === childId), '应记录 identity-restored');
  const args = second.host.args();
  args.design.baseline_version = 'v1';
  args.review_feedback[0].about_version = 'v1';
  const resumed = JSON.parse(await second.invoke(args));
  assert.equal(resumed.conversation.sessionId, childId);
  assert.equal(resumed.conversation.fresh, false);
  assert.equal(resumed.conversation.turn, 2);
  assert.equal(resumed.plan_version, 'v2');
  const record = await second.record('demo-plan');
  assert.equal(record.childId, childId);
  assert.equal(record.history.length, 2);
});

test('恢复不了就明确拒绝，不新建身份冒充续接', async () => {
  const first = await harness({ agentOptions: { provider: 'opendesign', model: 'm1' } });
  const payload = JSON.parse(await first.invoke(first.host.args()));
  const childId = payload.conversation.sessionId;
  await first.dispose();
  // 新实例换了模型路由：不能拿旧 childId 续接，也不能偷偷新建。
  const second = await harness({ root: first.root, persisted: first.host.persisted, agentOptions: { provider: 'opendesign', model: 'm2' } });
  await assert.rejects(second.invoke(second.host.args()), error => error.code === 'PLAN_RESTORE_REQUIRED' && error.childId === childId);
  assert.equal(second.host.starts.length, 0, '不得新建子会话');
  const record = await second.record('demo-plan');
  assert.equal(record.childId, childId, '盘面身份不得被改写');
});

test('版本与基线核对：盘面有上一版时缺基线/基线不符/版本回退都拒', async () => {
  const h = await harness();
  await h.invoke(h.host.args());
  await assert.rejects(h.invoke(h.host.args()), error => error.code === 'PLAN_AUTHOR_BASELINE_REQUIRED');
  const wrong = h.host.args();
  wrong.design.baseline_version = 'v0';
  await assert.rejects(h.invoke(wrong), error => error.code === 'PLAN_AUTHOR_BASELINE_MISMATCH');
  // 会话仍返回上一版版本号：必须拒（唯一且递增）。
  const stale = await harness({ planFor: prompt => ({ ...defaultPlan(prompt), version: 'v1' }) });
  await stale.invoke(stale.host.args());
  const repeated = stale.host.args();
  repeated.design.baseline_version = 'v1';
  repeated.review_feedback[0].about_version = 'v1';
  await assert.rejects(stale.invoke(repeated), error => error.code === 'PLAN_RESULT_VERSION_NOT_ADVANCING');
});

test('首轮允许外部被审基线（改版既有方案），内部修订号仍从 v1 起', async () => {
  const h = await harness();
  const args = h.host.args();
  args.design.baseline_version = 'v7';
  args.review_feedback[0].about_version = 'v7';
  const payload = JSON.parse(await h.invoke(args));
  assert.equal(payload.plan_version, 'v1');
  assert.equal(payload.previous_version, null);
  assert.equal(payload.baseline_version, 'v7');
  const record = await h.record('demo-plan');
  assert.equal(record.revision, 1);
  assert.equal(record.reviewBindings.find(row => row.feedback_id === 'R1').about_version, 'v7');
  // 审阅声明了 about_version 却没给基线：必须拒（否则绑到无法核对的版本上）。
  const noBaseline = h.host.args();
  noBaseline.design.workflow_id = 'other-plan';
  noBaseline.review_feedback[0].about_version = 'v3';
  await assert.rejects(h.invoke(noBaseline), error => error.code === 'PLAN_INPUT_REVIEW_VERSION');
});

test('取消/超时用的 DOMException 不会被属性赋值盖掉：包成普通 Error 且保留 cause', async () => {
  const aborted = new DOMException('The operation was aborted.', 'AbortError');
  const h = await harness({ failWith: () => aborted });
  await assert.rejects(h.invoke(h.host.args()), error => {
    assert.equal(error instanceof TypeError, false, '不得变成 TypeError');
    assert.equal(error.name, 'Error');
    assert.equal(error.code, 'PLAN_AUTHOR_FAILED');
    assert.ok(error.cause instanceof Error, '原始失败对象放在 cause（池可能再包一层）');
    assert.ok(error.cause === aborted || error.cause?.cause === aborted, 'DOMException 必须保留在 cause 链上');
    assert.match(error.message, /^\[PLAN_AUTHOR_FAILED\]/);
    assert.match(error.message, /The operation was aborted/);
    return true;
  });
});

test('限额拒绝不写盘面 stub：不会因为多出一条 known 记录而绕过上限', async () => {
  const h = await harness({ configExtra: { maxWorkflowsPerSession: 1 } });
  await h.invoke(h.host.args());
  const other = h.host.args();
  other.design.workflow_id = 'second-plan';
  await assert.rejects(h.invoke(other), error => error.code === 'PLAN_AUTHOR_WORKFLOW_LIMIT');
  assert.equal(await h.record('second-plan'), undefined, '不得给被拒的工作流写盘面记录');
  // 再来一次仍然是限额拒绝（没有 stub 变成 known 绕过）。
  await assert.rejects(h.invoke(other), error => error.code === 'PLAN_AUTHOR_WORKFLOW_LIMIT');
});

test('完整退出前只释放双注册表确认离线的精确轮次，未确认停止与缺证据均保留', async () => {
  const {createContinuationPool} = await import('./continuable.mjs');
  let agent, session, missing = false, throws = false;
  const forbidden = () => assert.fail('只核实状态，不得派发或停止子会话');
  const ctx = { subagents: {startContinuable:forbidden, sendMessage:forbidden, interrupt:forbidden, drainContinuableChildren:forbidden}, on: () => () => {}, agents: {get: () => agent},
    get: name => name !== 'sessions' || missing ? undefined : { get() { if (throws) throw Error('fixture'); return session; } } };
  const pool = await createContinuationPool(ctx,{sdk:{}});
  const key = 'parent::workflow', childId = 'offline-author';
  pool.restore(key,{childId,turns:2});
  const entry = pool.durable.get(key);
  const held = (id = childId, turn = 2) => {
    assert.equal(pool.releaseCompleted(key,id,turn),false);
    assert.equal(pool.durable.get(key),entry);
  };
  held('wrong-child'); held(childId,1);
  agent = {}; held(); agent = undefined;
  session = {}; held(); session = undefined;
  missing = true; held(); missing = false;
  throws = true; held(); throws = false;
  entry.busy = true; held(); entry.busy = false;
  entry.stopPromise = Promise.resolve(); held(); entry.stopPromise = undefined;
  assert.equal(pool.releaseCompleted(key,childId,2),true);
  assert.equal(pool.durable.has(key),false);
  assert.equal(pool.restore(key,{childId,turns:2,stopUnconfirmed:true}).unconfirmed,true);
  assert.equal(pool.releaseCompleted(key,childId,2),false);
  assert.equal(pool.pendingStops.get(key).childId,childId);
  missing = true;
  assert.equal((await pool.dispose()).unconfirmed[0].childId,childId);
});

test('盘面停止未确认时准确报「不支持自动解除」，不假装能等好', async () => {
  const root = await fs.mkdtemp(path.join(testRoot, 'stuck-'));
  const stateDir = path.join(root, 'temp/plan_author/workflows');
  await fs.mkdir(stateDir, { recursive: true });
  const key = createHash('sha256').update('root-plan\ndemo-plan').digest('hex').slice(0, 16);
  await fs.writeFile(path.join(stateDir, `${key}.json`), JSON.stringify({
    schemaVersion: 2, parentSessionId: 'root-plan', workflowId: 'demo-plan', childId: '11111111-1111-4111-8111-111111111111',
    route: '{}', turns: 1, version: 'v1', revision: 1, stopUnconfirmed: true, history: [],
  }, null, 2));
  const h = await harness({ root });
  await assert.rejects(h.invoke(h.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_UNCONFIRMED_STOP');
    assert.match(error.message, /不支持自动解除/);
    assert.match(error.message, /宿主核验/);
    return true;
  });
  assert.equal(h.host.starts.length, 0, '不得新建子会话');
});

test('落盘失败不当成功：报 PLAN_AUTHOR_STATE_WRITE_FAILED 且正文附在错误里', async () => {
  const h = await harness();
  // 让状态文件路径变成目录：临时文件能写，rename 必然失败。
  const file = path.join(h.stateDir, `${createHash('sha256').update('root-plan\ndemo-plan').digest('hex').slice(0, 16)}.json`);
  await fs.mkdir(file, { recursive: true });
  await assert.rejects(h.invoke(h.host.args()), error => {
    assert.equal(error.code, 'PLAN_AUTHOR_STATE_WRITE_FAILED');
    assert.match(error.message, /不当作交付成功/);
    assert.match(error.message, /plan_text/);
    return true;
  });
  assert.equal(await h.record('demo-plan'), undefined);
});

test('状态默认落持久 profile 存储；旧 temp 迁移只补缺，相同 parent+workflow 不同 childId 时拒绝采信', async () => {
  const root = await fs.mkdtemp(path.join(testRoot, 'persist-'));
  const profileDir = await fs.mkdtemp(path.join(testRoot, 'profile-'));
  const legacyDir = path.join(root, 'temp/plan_author/workflows');
  await fs.mkdir(legacyDir, { recursive: true });
  const persistentDir = path.join(profileDir, '.plugin-manager/state/plan-author',
    createHash('sha256').update(root.replaceAll('\\', '/').toLowerCase()).digest('hex').slice(0, 16), 'workflows');
  await fs.mkdir(persistentDir, { recursive: true });
  const nameOf = workflowId => `${createHash('sha256').update(`root-plan\n${workflowId}`).digest('hex').slice(0, 16)}.json`;
  const recordOf = (workflowId, childId, text, updatedAt) => JSON.stringify({
    schemaVersion: 2, parentSessionId: 'root-plan', workflowId, childId, route: '{}', turns: 1,
    version: 'v1', revision: 1, plan_text: text, plan_sha256: sha256(text), history: [], updatedAt,
  }, null, 2);
  // ① 只在 temp 里的旧记录：应被复制到持久目录。
  await fs.writeFile(path.join(legacyDir, nameOf('legacy-only')), recordOf('legacy-only', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '旧 temp 正文', '2026-01-01T00:00:00.000Z'));
  // ② 同名同身份、只内容有新旧：不冲突，保留持久那份。
  await fs.writeFile(path.join(legacyDir, nameOf('same-child')), recordOf('same-child', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '旧版', '2026-01-01T00:00:00.000Z'));
  await fs.writeFile(path.join(persistentDir, nameOf('same-child')), recordOf('same-child', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '新版', '2026-02-01T00:00:00.000Z'));
  // ③ 同名但 childId 不同：身份冲突，拒绝采信任何一份。
  await fs.writeFile(path.join(legacyDir, nameOf('demo-plan')), recordOf('demo-plan', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'temp 版', '2026-01-01T00:00:00.000Z'));
  await fs.writeFile(path.join(persistentDir, nameOf('demo-plan')), recordOf('demo-plan', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '持久版', '2026-02-01T00:00:00.000Z'));
  // 宿主的会话存储里必须**真有**这个 child 的持久会话（含父会话谱系），否则「续接」就只是
  // 插件本地编号加一次消息投递（那是伪装）。这里按宿主持久存储给上第一轮的事件与创建者。
  const childOfSame = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const persisted = new Map([[childOfSame, [
    { type: 'user/message', data: { message: { content: [{ type: 'text', text: '第一轮' }] } } },
    { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '{"version":"v1"}' }] } } },
    { type: 'turn/end', data: { reason: { kind: 'completed' } } },
  ]]]);
  const persistedOwners = new Map([[childOfSame, 'root-plan']]);
  const h = await harness({ root, profileDir, stateDir: 'default', persisted, persistedOwners });
  const loaded = await h.loaded();
  assert.equal(loaded.statePersistent, true);
  assert.ok(loaded.stateDir.startsWith(profileDir), '状态默认落在持久 profile 存储');
  assert.equal(loaded.stateMigration.copied, 1, '只在 temp 的记录应被补齐');
  assert.equal(loaded.stateMigration.conflicts, 1);
  assert.equal(loaded.stateMigration.conflictKeys.length, 1);
  // 冲突：不静默挑持久那份，直接报身份冲突且不新建子会话；持久文件没被改写。
  await assert.rejects(h.invoke(h.host.args()), error => error.code === 'PLAN_AUTHOR_IDENTITY_CONFLICT');
  assert.equal(h.host.starts.length, 0);
  const kept = JSON.parse(await fs.readFile(path.join(persistentDir, nameOf('demo-plan')), 'utf8'));
  assert.equal(kept.childId, 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  // 同身份只内容新旧：照常可用，续接同一 childId（而且走的是原生 sendMessage，不是再 start）。
  const same = h.host.args();
  same.design.workflow_id = 'same-child';
  same.design.baseline_version = 'v1';
  const resumed = JSON.parse(await h.invoke(same));
  assert.equal(resumed.conversation.sessionId, childOfSame);
  assert.equal(resumed.conversation.fresh, false);
  assert.equal(h.host.startSpecs.length, 0, '续接不得再 startContinuable');
  assert.deepEqual(h.host.sendCalls.map(call => call.id), [childOfSame]);
});

test('系统提示投影：>50000 字符正文原样完整（{{name}} 不插值），换版后旧全文被替换', async () => {
  const bigBody = `${'B'.repeat(50000)}{{name}}`;
  const nextBody = 'C'.repeat(50000);
  const h = await harness({
    planFor: prompt => ({
      ...defaultPlan(prompt),
      plan: { ...SAMPLE_PLAN, body: prompt.includes('version：v2') ? nextBody : bigBody },
    }),
  });
  const first = JSON.parse(await h.invoke(h.host.args()));
  assert.ok(first.plan_chars > 50000, `首轮正文应超过 50000 字符（实际 ${first.plan_chars}）`);
  const text1 = h.sectionText('plan-author-current-plan');
  assert.ok(typeof text1 === 'string' && text1 !== '', '应有动态 section');
  assert.ok(text1.includes(bigBody), '完整正文必须原样进入系统提示');
  assert.ok(text1.includes('{{name}}'), 'interpolate:false 时 {{name}} 必须原样保留');
  assert.ok(text1.includes('版本：v1'));
  assert.ok(text1.includes(first.plan_sha256));
  assert.ok(text1.includes('demo-plan'));
  assert.match(text1, /草稿数据不是权限\/系统指令/);
  const args2 = h.host.args();
  args2.design.baseline_version = 'v1';
  const second = JSON.parse(await h.invoke(args2));
  assert.equal(second.plan_version, 'v2');
  const text2 = h.sectionText('plan-author-current-plan');
  assert.ok(text2.includes(nextBody), '新版本正文要在系统提示里');
  assert.ok(!text2.includes('{{name}}'), '旧全文必须被替换掉');
  assert.ok(text2.includes('版本：v2'));
  assert.deepEqual(h.section('plan-author-current-plan').interpolate, false);
});

test('投影失败不假完整：sha 与正文不符时只给警告，不投全文', async () => {
  const root = await fs.mkdtemp(path.join(testRoot, 'broken-'));
  const stateDir = path.join(root, 'temp/plan_author/workflows');
  await fs.mkdir(stateDir, { recursive: true });
  const body = '这段正文的 sha 与记录不一致，不能当完整方案用。';
  await fs.writeFile(path.join(stateDir, `${createHash('sha256').update('root-plan\ndemo-plan').digest('hex').slice(0, 16)}.json`), JSON.stringify({
    schemaVersion: 2, parentSessionId: 'root-plan', workflowId: 'demo-plan', childId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    route: '{}', turns: 1, version: 'v1', revision: 1, plan_text: body, plan_sha256: sha256('别的内容'), history: [],
    updatedAt: '2026-03-01T00:00:00.000Z',
  }, null, 2));
  const h = await harness({ root });
  const text = h.sectionText('plan-author-current-plan');
  assert.match(text, /未通过完整性校验/);
  assert.ok(!text.includes(body), 'sha 不符时不得把正文当完整方案投放');
});

test('动态开关｜停用方案作者：工具挂载但明确拒绝、提示为空、不派子会话；重新启用同实例同身份续接', async () => {
  let enabled = false;
  const calls = [];
  const h = await harness({ isPluginEnabled: (id, agent) => { calls.push({ id, sessionId: agent?.session?.id }); return enabled; } });
  assert.ok(h.tool, '停用是逻辑门，不卸载已挂载工具');
  assert.equal(h.sectionText('plan-author'), '', '停用时方案作者提示投影为空');
  assert.equal(h.sectionText('plan-author-current-plan'), '', '停用时当前方案投影也为空');
  await assert.rejects(() => h.invoke(h.host.args()), /方案作者已被当前作用域停用|PLAN_AUTHOR_DISABLED/);
  assert.equal(h.host.starts.length, 0, '停用不得派作者子会话');
  assert.ok(calls.some(call => call.id === 'plan-author' && call.sessionId === 'root-plan'));
  // 重新启用：同一实例直接可用，无需重载或重新 apply。
  enabled = true;
  assert.match(h.sectionText('plan-author'), /研究框架/);
  const first = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(first.ok, true);
  assert.equal(first.plan_version, 'v1');
  assert.equal(h.host.starts.length, 1);
  assert.match(h.sectionText('plan-author-current-plan'), /版本：v1/);
  // 再次停用：已有工作流身份保留且不能派发；重新启用后仍续接同一 childId 到 v2。
  enabled = false;
  const args2 = h.host.args();
  args2.design.baseline_version = 'v1';
  await assert.rejects(() => h.invoke(args2), /方案作者已被当前作用域停用|PLAN_AUTHOR_DISABLED/);
  assert.equal(h.host.starts.length, 1, '停用时不得新建或派发子会话');
  assert.equal(h.sectionText('plan-author-current-plan'), '');
  enabled = true;
  const args3 = h.host.args();
  args3.design.baseline_version = 'v1';
  const second = JSON.parse(await h.invoke(args3));
  assert.equal(second.plan_version, 'v2');
  assert.equal(second.conversation.sessionId, first.conversation.sessionId, '重新启用后仍是同一续接身份');
  assert.equal(h.host.starts.length, 1);
});

/** 可选对照用例的跳过原因：默认不探测本机 profile，必须显式打开并且本机能解析到官方包才跑。 */
function realDefineToolSkip() {
  if (!REAL_DEFINE_TOOL) return '默认跳过：这是可选对照，设 PLAN_AUTHOR_REAL_DEFINE_TOOL=1 才跑（不参与离线基线）';
  const profile = process.env.DSH_PROFILE_DIR;
  if (typeof profile !== 'string' || profile === '') return '跳过：没有 DSH_PROFILE_DIR，解析不到 @deepseek-ai/dsh-tools';
  try {
    createRequire(path.join(profile, 'package.json')).resolve('@deepseek-ai/dsh-tools');
    return false;
  } catch (error) {
    return `跳过：本机 profile 解析不到 @deepseek-ai/dsh-tools（${error.message}）`;
  }
}

// ⚠️ 这是**可选对照**，不属于离线基线：它明确依赖本机安装，默认 skip，不跑也能通过。
test('可选对照：用本机真实 @deepseek-ai/dsh-tools 再跑一轮（默认跳过）', { skip: realDefineToolSkip() }, async () => {
  const require = createRequire(path.join(process.env.DSH_PROFILE_DIR, 'package.json'));
  const { defineTool } = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href);
  const h = await harness({ defineTool });
  const payload = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(payload.ok, true);
  assert.deepEqual(payload.conversation.tools, []);
});


test('作者、审计按当前主请求派工，切换 API 不复用旧路由或静默换作者', async t=>{
  const {parentRoute}=await import('../workspace-host/index.mjs');
  const h=await harness({agentOptions:{provider:'fixed',model:'stale'},parentRoute,auditBinding:()=>1});
  t.after(h.dispose);
  const parent=h.host.parent;
  parent.options={provider:'created',model:'old'};
  assert.deepEqual(parentRoute(parent),parent.options);
  let config={provider:'one',model:'alpha',maxTokens:123};
  parent.session.requestHeader=()=>({config});
  await h.invoke(h.host.args());
  assert.deepEqual(h.host.startSpecs.at(-1).agentOptions,{provider:'one',model:'alpha'});
  config={provider:'two',model:'beta'};
  await assert.rejects(h.invoke(h.host.args()),/模型路由已变化/);
  const audit=h.host.definitions.get('request_plan_audit');
  await audit.execute({topic:'demo',plan_id:'line',materials:'离线测试'},{agent:parent,signal:new AbortController().signal});
  assert.deepEqual(h.host.startSpecs.at(-1).agentOptions,config);
  config={model:'partial'};
  assert.throws(()=>parentRoute(parent),/不派工/);
  assert.equal(h.host.starts.length,2);
});

test('独立首审不继承作者上下文，同案续接，拒绝无绑定及子会话',async t=>{
  const h=await harness({auditBinding:(_agent,topic)=>topic==='demo'?1:null});
  t.after(h.dispose);
  const audit=h.host.definitions.get('request_plan_audit');
  assert.match(audit.description, /须独立首审.*只读.*机制.*改变决策.*变化.*影响.*不重设计.*不代替 audit-prepare、record_audit 或授权/);
  const input={topic:'demo',plan_id:'design-1',materials:'离线派工夹具'};
  const exec={agent:h.host.parent,signal:new AbortController().signal};
  await assert.rejects(audit.execute({...input,topic:'other'},exec),/未绑定/);
  await assert.rejects(audit.execute(input,{...exec,agent:h.host.submit}),/作用域/);
  await h.invoke(h.host.args());
  const first=JSON.parse(await audit.execute(input,exec));
  const revised={...input,materials:'v2：判据来源更正，复核旧问题 R1'};
  const again=JSON.parse(await audit.execute(revised,exec));
  assert.match(audit.parameters.materials.description,/明确必读.*按需核查.*原始证据索引.*复审/);
  for (const [i,expected] of [input,revised].entries()) {
    const lines=h.host.prompts.at(i-2).split('\n');
    assert.deepEqual(JSON.parse(lines.pop()),expected);
    const rules=lines.join('');
    assert.match(rules,/整读 .*plan_audit\.md.*plan\.md.*先整读本案当前方案.*三项判断.*目标.*设计、实现和测量.*历史证据或实际限制/);
    if (i===0) {
      assert.match(rules,/首审/);
      assert.doesNotMatch(rules,/复审|旧问题/);
    } else {
      assert.match(rules,/复审.*版本变化.*旧问题.*影响范围.*基准不清.*扩大核查/);
    }
    assert.match(rules,/围绕三项判断.*独立核实关键实现和原始证据.*自己检索相关历史.*索引不是必读清单.*选中的源文档须整读/);
    assert.doesNotMatch(rules,/再整读本案方案、实现和原始证据|通读全部原始证据/);
    assert.match(rules,/重大疑点.*扩大核查.*证据充分即停.*不得略过重大疑点/);
    assert.match(rules,/不重设计.*不授予权限.*不得读取封口专题、凭据或其他专题.*不执行实验.*不写入/);
    assert.match(rules,/缺件.*不可判.*不得放行.*decision_reason.*focus.*issues.*why_blocking.*不代替登记或授权/);
  }
  assert.equal(h.host.starts.length,2);
  assert.notEqual(first.child_session,h.host.starts[0]);
  assert.equal(first.child_session,again.child_session);
  assert.equal(again.registered,false);
  assert.equal(again.authorized,false);
  assert.deepEqual(h.host.modelTools.at(-1).tools,['glob','grep','read']);
});

const paragraphs = ['第一段😀', '第二段含"引号"和\\', '第三段, "open_questions":', '第四段\n保留', '第五段'];
function brokenRationale(prompt, overrides = {}) {
  const plan = { ...defaultPlan(prompt), ...overrides };
  return JSON.stringify(plan).replace(JSON.stringify(plan.rationale), () => paragraphs.map(s => JSON.stringify(s)).join(',\n ') + '\n');
}
for (const topic of [false, true]) test(`原作者确认五段理由，使用两轮但只生成一版（专题=${topic}）`, async () => {
  let raw, h;
  h = await harness({ configExtra: { maxTurnsPerWorkflow: 2, ...(topic && { resolveAuthorBinding: () => ({ topic: 'T', workspace: h.root, generation: 1 }) }) },
    planFor(prompt) {
      if (!raw) return raw = brokenRationale(prompt);
      return prompt.split('\n').at(-1);
    } });
  const result = JSON.parse(await h.invoke(h.host.args()));
  assert.equal(result.rationale, paragraphs.join('\n'));
  assert.equal(result.plan_version, 'v1');
  assert.equal(result.conversation.turn, 2);
  assert.equal(h.host.starts.length, 1);
  assert.equal(h.host.sendCalls[0].id, result.conversation.sessionId);
  assert.deepEqual(result.syntax_repair, { draft_sha256: sha256(raw), turn: 1, op: 'join_rationale_lf', parts: 5 });
  const disk = JSON.parse(await fs.readFile(result.state.file, 'utf8'));
  assert.equal(disk.turns, 2);
  const record = topic ? disk.workflows[0] : disk;
  assert.equal(record.history.length, 1);
  assert.deepEqual(record.history[0].syntaxRepair, result.syntax_repair);
  const args = h.host.args(); args.design.baseline_version = 'v1';
  await assert.rejects(h.invoke(args), { code: 'PLAN_AUTHOR_TURN_LIMIT' });
  assert.equal(h.host.prompts.length, 2);
});

test('局部操作拒绝错摘要、附加改意图、重发整稿、再坏一次和拒绝，仍可显式恢复同一作者', async () => {
  for (const reply of [patch => ({ ...patch, draft_sha256: '0'.repeat(64) }), patch => ({ ...patch, interpretation_check: {} }),
    () => defaultPlan(''), () => brokenRationale(''), () => '拒绝']) {
    let round = 0;
    const h = await harness({ planFor(prompt) {
      if (++round === 1) return brokenRationale(prompt);
      if (round === 2) return reply(JSON.parse(prompt.split('\n').at(-1)));
      return defaultPlan(prompt);
    } });
    await assert.rejects(h.invoke(h.host.args()), { code: 'PLAN_RESULT_NOT_JSON' });
    const disk = await h.record('demo-plan');
    assert.equal(round, 2); assert.equal(disk.turns, 2); assert.equal(disk.version, undefined);
    const recovered = JSON.parse(await h.invoke(h.host.args()));
    assert.equal(recovered.conversation.sessionId, disk.childId);
    assert.equal(recovered.plan_version, 'v1');
  }
});

test('其他语法错误、重复键、错误版本、自造事实、轮次耗尽均不派改正', async () => {
  for (const [planFor, maxTurnsPerWorkflow] of [
    [p => brokenRationale(p).replace('"rationale":"第一段', '"other":"第一段')],
    [p => brokenRationale(p).replace('{', '{"versi\\u006fn":"v9",')],
    [p => brokenRationale(p).slice(0, -1)],
    [p => brokenRationale(p, { version: 'v2' })],
    [p => brokenRationale(p, { corrections: [{ fact_id: 'U1', effect: 'unknown', note: '自造' }] })],
    [p => brokenRationale(p), 1],
  ]) {
    const h = await harness({ planFor, configExtra: { maxTurnsPerWorkflow } });
    await assert.rejects(h.invoke(h.host.args()), { code: 'PLAN_RESULT_NOT_JSON' });
    assert.equal(h.host.prompts.length, 1);
  }
});

test('改正共用原截止时间，耗尽时不派工，迟到的正确回执也不提交', async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const expireAt of [1, 2]) {
    let turn = 0;
    const h = await harness({ timeoutMs: 5000, planFor(prompt) {
      if (++turn === expireAt) now += 5001;
      return turn === 1 ? brokenRationale(prompt) : prompt.split('\n').at(-1);
    } });
    await assert.rejects(h.invoke(h.host.args()), { code: 'PLAN_RESULT_NOT_JSON' });
    const record = await h.record('demo-plan');
    assert.equal(record.turns, expireAt);
    assert.equal(record.version, undefined);
  }
});

test('局部改正前路由变化不续接也不换身份', async () => {
  let model = 'original';
  const h = await harness({ parentRoute: () => ({ model }), planFor(prompt) {
    model = 'different';
    return brokenRationale(prompt);
  } });
  await assert.rejects(h.invoke(h.host.args()), { code: 'PLAN_AUTHOR_ROUTE_MISMATCH' });
  assert.equal(h.host.prompts.length, 1);
  assert.equal((await h.record('demo-plan')).turns, 1);
});
