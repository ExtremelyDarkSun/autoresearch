// GENERATED-BY: DSH agent (2026-11-21)
// LAST-EDIT: 2026-12-10，按布局分开验证原项目五章节与公共仓库契约材料；默认入口改成仓库内实现。
// 同日：公共仓库布局按真实文件行号/哈希核验；夹具根缺件必须 unavailable（不继承祖先真实仓库）；
//   发行布局夹具仍用标志文件证明解析到夹具根；实际 pre-step 改走仓库实现 + 假池（不再装载真实 profile/旧 v013）。
// PURPOSE: 验证源章节、逐轮更新、项目隔离及实际模型请求的输入。
// ORIGIN: framework-input.mjs 与仓库内 continuable-observer.mjs。
// CUMULATIVE-DELTA: 2026-12-10：①默认 import 改 `./continuable-observer.mjs`（OBSERVER_ENTRY 只用于显式指向
//   已部署副本），不再默认装载 `<LOCAL_ROOT>/.dsh/profiles/...`；②原项目五章节选择器改合成源测（保留逐字选择器与
//   缺件/重复判据），公共仓库材料按 `kernel/contracts` 真实文件回读核验 file/sha256/行号；③新增布局负例：夹具根只有
//   一个 portable 锚点或缺 context_budget.md 时如实 unavailable，不向上继承真实仓库材料；④实际 pre-step 换成仓库
//   实现 + 假续接池，锁「观察者创建池时 allow 为空 / 不注入工具 / 材料真的进入模型请求」。使用假模型与假池，
//   不调用 API、不发送飞书、不改真实 goal、不读 session、不部署。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { projectRoot, projectLayout, buildFrameworkExpectations, selectMaterials, guidance, detectLayout } from './framework-input.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// 默认入口是**仓库内实现**；只有显式 OBSERVER_ENTRY 才指向已部署副本或发行目录。
const entry = process.env.OBSERVER_ENTRY ? pathToFileURL(path.resolve(process.env.OBSERVER_ENTRY)).href : './continuable-observer.mjs';
const plugin = await import(entry);
const agentFor = cwd => ({ session: { header: { cwd }, snapshotEvents: () => [] } });
const source = { kind: 'goal', goalId: 'fixture', revision: 1, round: 1 };
const goal = { id: 'fixture', revision: 1, objective: '[观察者] 隔离夹具', phase: 'active', activation: 'armed', roundsStarted: 0 };
const msg = { id: 'fixture-message', source, content: [{ type: 'text', text: '隔离夹具，无研究实验' }] };
const randomTag = () => Math.random().toString(36).slice(2, 8);
const tempRoot = path.join(projectRoot, 'temp', 'goal_observer_verification');
const sha256Of = text => createHash('sha256').update(text).digest('hex');

// ── 合成夹具 ────────────────────────────────────────────────────────────────
// 原项目布局（upstream）的合成原文：只用来验选择器身份与缺件/重复判据，不冒充公共仓库材料。
const UPSTREAM_FIXTURE = {
  'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md': '# 夹具预期\n\n## 0.6 跨轮节奏\n夹具节奏原文\n\n## 1. A 组\n不应选入\n\n| 编号 | 应发生的行为 |\n|---|---|\n| **B10** | 审批请求两小时未明确批准自动取消 |\n',
  'AutoDL实验/实验记录/EXPERIMENT_RULES.md': '# 夹具规则\n\n#### 1.2.3 并行\n夹具并行甲\n\n#### 1.2.4 并行上限\n夹具并行乙\n\n#### 1.2.5 其它\n不应选入\n\n### 1.14.1 审批\n夹具审批\n\n## 3. C 组\n不应选入\n',
};
const readUpstream = file => {
  if (!(file in UPSTREAM_FIXTURE)) throw new Error(`意外读取非原项目材料：${file}`);
  return UPSTREAM_FIXTURE[file];
};
// 公共仓库布局（portable）的合成夹具：最小可解析内容，用来验布局判定与缺件行为（不是真实契约原文）。
const PORTABLE_FIXTURE = {
  'kernel/contracts/framework_expectations.md': '# 夹具预期\n\n| §0.6 迭代节奏 | 夹具节奏原文 |\n| B10 | 审批请求两小时未明确批准自动取消 |\n',
  'kernel/contracts/research_core.md': '## 2 六类工作共用一套生命周期\n夹具六类工作原文\n\n## 3 方案作者与实现负责人\n不应选入\n\n## 4 审查与版本\n夹具授权身份原文\n',
  'kernel/contracts/context_budget.md': '## 4 观察者 goal 主推，推进器补足\n夹具持续推进原文\n\n## 5 停下来问用户之前\n不应选入\n',
};
async function writeFixture(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, content);
  }
}
async function portableFixture(label, omit = []) {
  const root = path.join(tempRoot, `layout-${label}-${randomTag()}`);
  const files = { ...PORTABLE_FIXTURE };
  for (const rel of omit) delete files[rel];
  await writeFixture(root, files);
  return root;
}
async function copyInput(root, rel, query) {
  const full = path.join(root, rel);
  await fs.promises.mkdir(path.dirname(full), { recursive: true });
  await fs.promises.copyFile(path.join(here, 'framework-input.mjs'), full);
  return import(pathToFileURL(full).href + `?${query}`);
}
async function removeFixture(root) { await fs.promises.rm(root, { recursive: true, force: true }); }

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
// 2026-12-04：仓库根只按模块位置解析，且本仓库按公共契约布局读取。
test('仓库布局：源目录在 kernel/adapters/dsh-source/<插件>，仓库根在上四级，旧候选不是仓库根', () => {
  assert.equal(projectRoot, path.resolve(here, '../../../..'));
  assert.ok(fs.statSync(path.join(projectRoot, 'kernel/contracts/framework_expectations.md')).isFile());
  assert.equal(projectLayout, 'portable');
  assert.equal(detectLayout(path.resolve(here, '../..')), null, 'kernel/adapters 不是仓库根，不得当作根读材料');
});
test('公共仓库布局：五份材料来自 kernel/contracts 明确映射，来源文件/行号/哈希可按真实字节复核', () => {
  const x = buildFrameworkExpectations(agentFor(projectRoot));
  assert.equal(x.status, 'ready');
  assert.equal(x.layout, 'portable', '公共仓库必须按 kernel/contracts 契约读，不能借用原项目 AutoDL实验');
  assert.equal(x.sourceKind, 'neutralized-portable');
  assert.match(x.materialOrigin, /中性化/);
  assert.equal(x.materials.length, 5);
  assert.ok(JSON.stringify(x).length < 12000);
  for (const m of x.materials) {
    const content = fs.readFileSync(path.join(projectRoot, m.file), 'utf8');
    assert.match(m.sha256, /^[a-f0-9]{64}$/);
    assert.equal(m.sha256, sha256Of(content), `哈希必须是该文件真实字节：${m.file}`);
    assert.ok(m.lineStart >= 1 && m.lineEnd >= m.lineStart);
    assert.equal(m.text, content.split(/\r?\n/).slice(m.lineStart - 1, m.lineEnd).join('\n').trim(), `行号必须指向真实内容：${m.file}:${m.lineStart}`);
  }
  assert.deepEqual(new Set(x.materials.map(m => m.file)), new Set([
    'kernel/contracts/framework_expectations.md', 'kernel/contracts/research_core.md', 'kernel/contracts/context_budget.md',
  ]), '五份材料只能来自 kernel/contracts 三份契约');
  assert.match(x.materials[0].text, /§0\.6 迭代节奏/);
  assert.match(x.materials[1].text, /两小时/);
  assert.match(x.materials[3].heading, /## 4 审查与版本/);
  assert.match(x.materials[4].heading, /## 4 观察者 goal 主推/);
});
// 原项目五章节选择器用合成源测：保留逐字选择器与身份，不在公共仓库伪造原文。
test('原项目布局：五章节选择器仍按 AutoDL实验 两份原文取，带来源行号与哈希', () => {
  const materials = selectMaterials(readUpstream, 'upstream');
  assert.equal(materials.length, 5);
  assert.deepEqual(materials.map(m => m.heading), ['## 0.6 跨轮节奏', '#### 1.2.3 并行', '#### 1.2.4 并行上限', '### 1.14.1 审批', 'B10 审批超时']);
  assert.deepEqual(new Set(materials.map(m => m.file)), new Set([
    'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md', 'AutoDL实验/实验记录/EXPERIMENT_RULES.md',
  ]), '上游布局只认原项目两份原文，不得混入 kernel/contracts');
  for (const m of materials) {
    assert.match(m.sha256, /^[a-f0-9]{64}$/);
    assert.equal(m.sha256, sha256Of(UPSTREAM_FIXTURE[m.file]));
    assert.ok(m.lineEnd >= m.lineStart);
    assert.doesNotMatch(m.text, /不应选入/, `不得把相邻未选章节带进来：${m.heading}`);
  }
  assert.match(materials[0].text, /夹具节奏原文/);
  assert.match(materials[4].text, /两小时/);
});
test('项目子目录仍适用', async () => {
  const dir = path.join(tempRoot, `subdir-probe-${randomTag()}`);
  await fs.promises.mkdir(dir, { recursive: true });
  assert.equal(buildFrameworkExpectations(agentFor(dir)).status, 'ready');
});
test('外部项目无材料', () => assert.equal(buildFrameworkExpectations(agentFor(path.dirname(projectRoot))), undefined));
test('相似名字不存在的目录不匹配', () => assert.equal(buildFrameworkExpectations(agentFor(projectRoot + '-other')), undefined));
test('缺失或相对 cwd 不匹配', () => { assert.equal(buildFrameworkExpectations({}), undefined); assert.equal(buildFrameworkExpectations(agentFor('.')), undefined); });
test('不包含其它框架分组', () => {
  const port = JSON.stringify(buildFrameworkExpectations(agentFor(projectRoot)).materials);
  assert.ok(!port.includes('## 1. A 组')); assert.ok(!port.includes('## 3. C 组')); assert.ok(!port.includes('#### 1.2.5'));
  assert.ok(!port.includes('## 3 方案作者与实现负责人')); assert.ok(!port.includes('| A1 |'), '未选入的预期编号不得带进来');
  const up = JSON.stringify(selectMaterials(readUpstream, 'upstream'));
  assert.ok(!up.includes('## 1. A 组')); assert.ok(!up.includes('## 3. C 组')); assert.ok(!up.includes('#### 1.2.5'));
});
test('章节缺失显式报错', () => assert.throws(() => selectMaterials(() => ''), /缺失/));
test('章节重复显式报错', () => assert.throws(() => selectMaterials(() => '## 0.6 x\n## 0.6 y'), /不唯一/));
test('每次重新读原文，没有陈旧摘要缓存', () => {
  let extra = '';
  const read = file => {
    const text = fs.readFileSync(path.join(projectRoot, file), 'utf8');
    return file === 'kernel/contracts/framework_expectations.md' ? text.replace('| §0.6 迭代节奏 |', `| §0.6 ${extra}迭代节奏 |`) : text;
  };
  const a = selectMaterials(read, 'portable'); extra = '更新夹具'; const b = selectMaterials(read, 'portable');
  assert.notEqual(a[0].sha256, b[0].sha256); assert.match(b[0].text, /更新夹具/);
});
test('观察者输入保留已有 goal 与历史字段', () => {
  const input = JSON.parse(plugin.observerInput(agentFor(projectRoot), goal, source, [msg], { contextChars: 24000 }));
  assert.equal(input.goal.proposedRound, 1); assert.equal(input.frameworkExpectations.status, 'ready');
  assert.equal(input.frameworkExpectations.layout, 'portable');
  assert.deepEqual(input.pending, []); assert.equal(input.recentEvents, '');
});

// ── 布局负例：夹具根缺件必须 unavailable，不向上继承祖先真实仓库 ──────────────
test('install 布局夹具：仓库根在上两级，材料按夹具自己的 kernel/contracts 读，不继承真实仓库', async () => {
  const base = await portableFixture('install-portable');
  try {
    const mod = await copyInput(base, 'install/dsh-goal-observer/framework-input.mjs', 'install-portable=1');
    assert.equal(mod.projectRoot, base, 'install/dsh-goal-observer 要上溯两级到夹具根');
    assert.equal(mod.projectLayout, 'portable');
    const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
    assert.equal(x.status, 'ready');
    assert.equal(x.layout, 'portable');
    assert.equal(x.materials.length, 5);
    assert.match(x.materials[0].text, /夹具节奏原文/, '必须读夹具材料，不能漏进真实仓库原文');
    assert.ok(!JSON.stringify(x.materials).includes('不抢机器卡'), '真实仓库材料的文字不得出现在夹具结果里');
    for (const m of x.materials) {
      assert.equal(m.sha256, sha256Of(await fs.promises.readFile(path.join(base, m.file), 'utf8')));
    }
  } finally { await removeFixture(base); }
});
test('源目录布局夹具：kernel/adapters/dsh-source/<插件> 上溯四级，仍按夹具根读，不读真实仓库', async () => {
  const base = await portableFixture('source-layout');
  try {
    const mod = await copyInput(base, 'kernel/adapters/dsh-source/dsh-goal-observer/framework-input.mjs', 'source-layout=1');
    assert.equal(mod.projectRoot, base);
    const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
    assert.equal(x.status, 'ready');
    assert.match(x.materials[0].text, /夹具节奏原文/);
  } finally { await removeFixture(base); }
});
test('夹具根只有一个 portable 锚点 ⇒ 未识别布局 unavailable，不向上继承祖先真实仓库材料', async () => {
  const base = path.join(tempRoot, `layout-single-anchor-${randomTag()}`);
  await writeFixture(base, { 'kernel/contracts/framework_expectations.md': PORTABLE_FIXTURE['kernel/contracts/framework_expectations.md'] });
  try {
    const mod = await copyInput(base, 'install/dsh-goal-observer/framework-input.mjs', 'single-anchor=1');
    const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
    assert.equal(x.status, 'unavailable');
    assert.match(x.error, /未识别到现行材料布局/);
    assert.equal(x.materials, undefined, '未识别布局时不得返回任何材料');
    assert.ok(!JSON.stringify(x).includes('不抢机器卡'), '不得把祖先真实仓库的材料当成夹具材料');
  } finally { await removeFixture(base); }
});
test('夹具根缺 context_budget.md ⇒ unavailable 并点名缺件，不换根补齐', async () => {
  const base = await portableFixture('missing-contract', ['kernel/contracts/context_budget.md']);
  try {
    const mod = await copyInput(base, 'install/dsh-goal-observer/framework-input.mjs', 'missing-contract=1');
    const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
    assert.equal(x.status, 'unavailable');
    assert.match(x.error, /材料文件缺失或不可读：kernel\/contracts\/context_budget\.md/);
    assert.equal(x.materials, undefined);
  } finally { await removeFixture(base); }
});

// ── 实际 pre-step：仓库实现 + 假续接池（不装载真实 profile） ──────────────────
// 假池只承接 pool.run 的真实参数；工具面来自「观察者创建池时 allow 为空」这一实际参数
// （池内 restrict/guard/llm-stream 的强制在 continuable-pool.test.mjs 另有覆盖），
// 观察者不会自行给模型请求注入任何工具字段。
function fakePool(runs, output) {
  const entries = new Map(), durable = new Map();
  return {
    entries, durable, pendingStops: new Map(),
    isInternalMessage: () => false,
    retain: async () => {}, reset: async () => {},
    park: async () => ({ parked: false, reason: 'missing' }),
    restore: () => ({ restored: false }),
    dispose: async () => ({ confirmed: [], unconfirmed: [], settled: [] }),
    disposeParent: async () => {},
    run: async args => { runs.push(args); return { sessionId: 'child-fixture', turn: runs.length, fresh: true, output }; },
  };
}
async function capture(cwd) {
  const handlers = new Map(), logs = [], runs = [], provided = new Map(), poolConfigs = [];
  const goalState = { ...goal };
  const agent = {
    id: 'fixture-agent', options: { provider: 'fixture', model: 'fixture' },
    session: { id: 'fixture-session', header: { cwd }, snapshotEvents: () => [], append: () => {}, requestHeader: () => ({ config: { provider: 'fixture', model: 'fixture' } }) },
  };
  const ctx = {
    on: (event, fn) => handlers.set(event, fn), provide: (name, value) => provided.set(name, value), effect: () => {},
    get: () => undefined,
    agents: { get: () => agent },
    goals: { get: () => goalState, disarm() { throw new Error('测试不许改 goal'); }, pause() { throw new Error('测试不许 pause'); }, resume() { throw new Error('测试不许 resume'); }, block() { throw new Error('测试不许 block'); } },
    logger: { info: s => logs.push(s), warn: s => logs.push(s) },
  };
  const pool = fakePool(runs, JSON.stringify({ action: 'continue', instruction: '核查现有证据，不运行研究实验。', evidence: '隔离夹具' }));
  await plugin.apply(ctx, { enabled: true, timeoutMs: 1000, maxTokens: 1000, contextChars: 24000 }, {
    createContinuationPool: async (inner, poolConfig) => { poolConfigs.push(poolConfig); return pool; },
  });
  const result = await handlers.get('agent/pre-step')({ agent, messages: [msg], signal: new AbortController().signal }, async () => ({ kind: 'enter', messages: [msg] }));
  assert.equal(runs.length, 1, '观察者必须真的发出一次模型请求（走续接池）');
  assert.equal(result.messages.at(-1).source.kind, 'goal-observer');
  return { run: runs[0], poolConfig: poolConfigs[0], logs, provided };
}
const promptInput = prompt => JSON.parse(prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
test('实际 pre-step 到模型请求包含原文且仍无工具', async () => {
  const { run, poolConfig, logs, provided } = await capture(projectRoot);
  // 工具面：观察者创建池时 allow 为空、不向 run 注入工具字段、服务元数据 tools 为空。
  assert.deepEqual(poolConfig.allow, [], '观察者创建续接池时工具白名单必须为空');
  assert.match(poolConfig.label, /无工具续接/);
  assert.deepEqual(provided.get('goalObserver').tools, [], '观察者工具面必须为空');
  assert.ok(!('tools' in run), '观察者不得给模型请求注入工具');
  assert.ok(!('tools' in (run.agentOptions ?? {})), 'agentOptions 不得携带工具');
  assert.match(run.prompt, /不执行工具/);
  assert.deepEqual(run.agentOptions, { provider: 'fixture', model: 'fixture', maxTokens: 1000 });
  assert.match(run.prompt, /frameworkExpectations/); assert.match(run.prompt, /不许输出 pause/);
  const x = promptInput(run.prompt).frameworkExpectations;
  assert.equal(x.status, 'ready'); assert.equal(x.layout, 'portable');
  assert.match(JSON.stringify(x), /可能的改进/); assert.match(JSON.stringify(x), /两小时/);
  assert.ok(logs.some(s => s.includes('framework-input')));
});
test('其它项目实际模型请求与原策略隔离', async () => {
  const { run, logs } = await capture(path.dirname(projectRoot));
  assert.ok(!('frameworkExpectations' in promptInput(run.prompt)));
  assert.ok(!run.prompt.includes('本项目实验判断')); assert.ok(!logs.some(s => s.includes('framework-input')));
});
// 2026-11-29（部署闭环）：release 布局回归。不复制真实文档，用标志文件证明解析到**夹具仓库根**而不是 releases 目录或 cwd。
test('release 布局：releases/<sha256>/ 里的副本按目录结构上溯四级到仓库根，不按 cwd 猜', async () => {
  const base = path.join(tempRoot, 'release-layout-' + randomTag());
  await writeFixture(base, {
    'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md': 'placeholder',
    'AutoDL实验/实验记录/EXPERIMENT_RULES.md': 'placeholder',
  });
  try {
    const mod = await copyInput(base, `install/dsh-goal-observer/releases/${'a'.repeat(64)}/framework-input.mjs`, 'release-layout=1');
    assert.equal(mod.projectRoot, base, 'releases/<sha256>/ 要上溯四级到仓库根');
    assert.equal(mod.projectLayout, 'upstream', '夹具根只有 AutoDL 锚点 ⇒ 按原项目布局判，不继承真实仓库的 portable');
    // 夹具根只有占位文件：材料必须按**夹具根**去读并显式报错，不能静默 ready，也不能回落真实仓库。
    const x = mod.buildFrameworkExpectations({ session: { header: { cwd: base } } });
    assert.equal(x.status, 'unavailable');
    assert.match(x.error, /章节/);
    assert.equal(x.materials, undefined);
  } finally { await removeFixture(base); }
});
