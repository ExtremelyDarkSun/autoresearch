// GENERATED-BY: DSH agent (2026-11-21)
// LAST-EDIT: 2026-11-29，增加实验优先、准备必要性及目标态不授执行许可的输入回归。
// 同日部署闭环：新增 release 布局用例（releases/<sha256>/ 上溯四级到仓库根，不按 cwd 猜）。既有 13 条不改判据。
// PURPOSE: 验证源章节、逐轮更新、项目隔离及实际模型请求的输入。
// ORIGIN: framework-input.mjs 与本机已安装观察者。
// CUMULATIVE-DELTA: 2026-11-29：增加研究推进指导的正反边界断言。改前件 archive/research_progress_input_20261129/framework-input.test.mjs。使用假模型，不调用 API、不发送飞书、不改真实 goal。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { projectRoot, buildFrameworkExpectations, selectMaterials, guidance } from './framework-input.mjs';
const installed = process.env.OBSERVER_ENTRY || '<LOCAL_ROOT>/.dsh/profiles/desktop/node_modules/dsh-goal-observer-v013/index-v013.mjs';
const plugin = await import(pathToFileURL(installed));
const agentFor = cwd => ({ session: { header: { cwd }, snapshotEvents: () => [] } });
const source = { kind: 'goal', goalId: 'fixture', revision: 1, round: 1 };
const goal = { id: 'fixture', revision: 1, objective: '[观察者] 隔离夹具', phase: 'active', activation: 'armed', roundsStarted: 0 };
const msg = { id: 'fixture-message', source, content: [{ type: 'text', text: '隔离夹具，无研究实验' }] };
test('研究指导优先已有条件的实验，不把目标态误当执行许可', () => {
  assert.match(guidance, /条件已满足时执行已授权实验/);
  assert.match(guidance, /核验产物与结果/);
  assert.match(guidance, /具体实验障碍、完成条件和完成后执行的实验/);
  assert.match(guidance, /真实作业运行中可以等待结果/);
  assert.match(guidance, /主 agent 自称缺许可不等于确实缺许可/);
  assert.match(guidance, /一次给出完整可执行请求/);
  assert.match(guidance, /目标态、历史规则和待实现能力不是当前执行许可/);
  assert.match(guidance, /不自动 verify、不自动真机重试、不自动扩费/);
});
test('本项目传入五份指定材料和来源行号、哈希', () => {
  const x = buildFrameworkExpectations(agentFor(projectRoot));
  assert.equal(x.status, 'ready'); assert.equal(x.materials.length, 5);
  assert.ok(JSON.stringify(x).length < 12000);
  for (const s of x.materials) { assert.match(s.sha256, /^[a-f0-9]{64}$/); assert.ok(s.lineEnd >= s.lineStart); }
});
test('项目子目录仍适用', () => assert.equal(buildFrameworkExpectations(agentFor(path.join(projectRoot, 'install'))).status, 'ready'));
test('外部项目无材料', () => assert.equal(buildFrameworkExpectations(agentFor(path.dirname(projectRoot))), undefined));
test('相似名字不存在的目录不匹配', () => assert.equal(buildFrameworkExpectations(agentFor(projectRoot + '-other')), undefined));
test('缺失或相对 cwd 不匹配', () => { assert.equal(buildFrameworkExpectations({}), undefined); assert.equal(buildFrameworkExpectations(agentFor('.')), undefined); });
test('不包含其它框架分组', () => {
  const x = JSON.stringify(buildFrameworkExpectations(agentFor(projectRoot)).materials);
  assert.ok(!x.includes('## 1. A 组')); assert.ok(!x.includes('## 3. C 组')); assert.ok(!x.includes('#### 1.2.5'));
});
test('章节缺失显式报错', () => assert.throws(() => selectMaterials(() => ''), /缺失/));
test('章节重复显式报错', () => assert.throws(() => selectMaterials(() => '## 0.6 x\n## 0.6 y'), /不唯一/));
test('每次重新读原文，没有陈旧摘要缓存', () => {
  let extra = '';
  const read = file => fs.readFileSync(path.join(projectRoot, file), 'utf8').replace('## 0.6 跨轮节奏', `## 0.6 ${extra}跨轮节奏`);
  const a = selectMaterials(read); extra = '更新夹具'; const b = selectMaterials(read);
  assert.notEqual(a[0].sha256, b[0].sha256); assert.match(b[0].text, /更新夹具/);
});
test('观察者输入保留已有 goal 与历史字段', () => {
  const input = JSON.parse(plugin.observerInput(agentFor(projectRoot), goal, source, [msg], { contextChars: 24000 }));
  assert.equal(input.goal.proposedRound, 1); assert.equal(input.frameworkExpectations.status, 'ready');
  assert.deepEqual(input.pending, []); assert.equal(input.recentEvents, '');
});
async function capture(cwd) {
  const handlers = new Map(), logs = [], requests = [];
  const agent = { ...agentFor(cwd), id: 'fixture-agent', options: { provider: 'fixture', model: 'fixture' } };
  agent.session.requestHeader = () => ({ config: agent.options });
  const ctx = {
    on: (event, fn) => handlers.set(event, fn), provide: () => {}, effect: () => {},
    agents: { get: () => agent }, goals: { get: () => goal },
    logger: { info: s => logs.push(s), warn: s => logs.push(s) },
    llm: { async *stream(request) { requests.push(request); yield { type: 'block-end', index: 0, block: { type: 'text', text: JSON.stringify({ action: 'continue', instruction: '核查现有证据，不运行研究实验。', evidence: '隔离夹具' }) } }; yield { type: 'finish', reason: { kind: 'stop' } }; } },
  };
  plugin.apply(ctx, {});
  const result = await handlers.get('agent/pre-step')({ agent, messages: [msg], signal: new AbortController().signal }, async () => ({ kind: 'enter', messages: [msg] }));
  assert.equal(requests.length, 1); assert.equal(result.messages.at(-1).source.kind, 'goal-observer');
  return { request: requests[0], logs };
}
test('实际 pre-step 到模型请求包含原文且仍无工具', async () => {
  const { request, logs } = await capture(projectRoot);
  assert.deepEqual(request.tools, []);
  assert.match(request.system, /frameworkExpectations/); assert.match(request.system, /不许输出 pause/);
  const x = JSON.parse(request.messages[0].content[0].text).frameworkExpectations;
  assert.equal(x.status, 'ready'); assert.match(JSON.stringify(x), /可能的改进/); assert.match(JSON.stringify(x), /两小时/);
  assert.ok(logs.some(s => s.includes('framework-input')));
});
test('其它项目实际模型请求与原策略隔离', async () => {
  const { request, logs } = await capture(path.dirname(projectRoot));
  assert.ok(!('frameworkExpectations' in JSON.parse(request.messages[0].content[0].text)));
  assert.ok(!request.system.includes('本项目实验判断')); assert.ok(!logs.some(s => s.includes('framework-input')));
});
// 2026-11-29（部署闭环）：release 布局回归。不复制真实文档，用标志文件证明解析到**夹具仓库根**而不是 releases 目录或 cwd。
test('release 布局：releases/<sha256>/ 里的副本按目录结构上溯四级到仓库根，不按 cwd 猜', async () => {
  const base = path.join(projectRoot, 'temp/goal_observer_verification/release-layout-' + Math.random().toString(36).slice(2, 8));
  const releaseDir = path.join(base, 'install', 'dsh-goal-observer', 'releases', 'a'.repeat(64));
  await fs.promises.mkdir(releaseDir, { recursive: true });
  for (const rel of ['AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md', 'AutoDL实验/实验记录/EXPERIMENT_RULES.md']) {
    await fs.promises.mkdir(path.dirname(path.join(base, rel)), { recursive: true });
    await fs.promises.writeFile(path.join(base, rel), 'placeholder');
  }
  await fs.promises.copyFile(path.join(path.dirname(fileURLToPath(import.meta.url)), 'framework-input.mjs'), path.join(releaseDir, 'framework-input.mjs'));
  const mod = await import(pathToFileURL(path.join(releaseDir, 'framework-input.mjs')).href + '?release-layout=1');
  assert.equal(mod.projectRoot, base, 'releases/<sha256>/ 要上溯四级到仓库根');
  // 夹具根只有占位文件：材料必须按**夹具根**去读并显式报错，不能静默 ready，也不能回落真实仓库。
  const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
  assert.equal(x.status, 'unavailable');
  assert.match(x.error, /章节/);
});
