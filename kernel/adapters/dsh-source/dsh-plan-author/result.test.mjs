// GENERATED-BY: session-4a1006c4-db16 (DSH agent, 2026-11-28)
// LAST-EDIT: 实现子会话（父 session-<UUID>，2026-11-28 15:58 +08:00）。
//   新增针对性回归：只交研究框架（无 implementation / 文件清单 / 执行参数）也必须完整通过；
//   反向多写了实现清单同样不拒（validator 不做实现泄漏判定，句子与关键词一律不拦）。
// PURPOSE: 离线验证方案结果的严格校验：完整正文、版本递增、审阅逐条处置、纠正撤回处置、理解对齐。
// ORIGIN: install/dsh-plan-author/result.mjs 的公开契约。
// CUMULATIVE-DELTA: 本版 +1 例（研究框架无实现类字段仍算完整交付）；初版 10 例不变。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlanResult, versionNumber, RESULT_KEYS } from './result.mjs';
import { validatePlanInput } from './prompt.mjs';
import { createHost, SAMPLE_PLAN } from './testing-fixture.mjs';

const input = () => validatePlanInput(createHost({ root: process.cwd() }).args());
const output = () => ({
  version: 'v1',
  plan: SAMPLE_PLAN,
  changes: [],
  rationale: '判据阈值来自同题基线；未知项保留为待测条件。',
  open_questions: [],
  review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '补上基线来源与 8 题分辨率说明。' },
    { feedback_id: 'R2', decision: 'accepted', how: '预算不新增审计次数。' },
  ],
  corrections: [
    { fact_id: 'F2', effect: 'excluded', note: '已被 F5 撤回，不再作依据。' },
    { fact_id: 'F4', effect: 'unknown', note: '超时截断点未知，保留为待测条件。' },
  ],
  interpretation_check: { restated_goal: '在现有审计次数内把首次通过率抬到 0.5 以上。', aligned: true, conflicts: [] },
});
const codeOf = fn => {
  try { fn(); return undefined; } catch (error) { return error.code; }
};
const parse = (overrides = {}) => parsePlanResult(JSON.stringify({ ...output(), ...overrides }), input(), { expectedVersion: 'v1' });

test('合法结果通过：完整正文、版本号、纠正处置、理解对齐都在', () => {
  const parsed = parse();
  assert.equal(parsed.version, 'v1');
  assert.equal(parsed.version_number, 1);
  assert.ok(parsed.plan_text.length > 400);
  assert.match(parsed.plan_text, /research/);
  assert.equal(parsed.review_handling.length, 2);
  assert.equal(parsed.corrections.length, 2);
  assert.equal(parsed.interpretation_check.aligned, true);
  assert.deepEqual(Object.keys(parsed).sort(), ['changes', 'corrections', 'interpretation_check', 'open_questions', 'plan', 'plan_chars', 'plan_text', 'rationale', 'review_handling', 'version', 'version_number'].sort());
});

test('只交研究框架也算完整：plan 没有 implementation / 文件清单 / 执行参数照旧通过', () => {
  const parsed = parse();
  assert.equal(parsed.plan.implementation, undefined);
  assert.equal(parsed.plan.execution_argv, undefined);
  assert.equal(parsed.plan.implementation_files, undefined);
  assert.match(parsed.plan_text, /research/);
  assert.match(parsed.plan_text, /criterion/);
  // 反向：作者多写了实现清单也不因此被拒（结构校验不按文件名/关键词判实现泄漏）。
  const withImpl = parse({ plan: { ...SAMPLE_PLAN, implementation: { files: ['impl/check.py'] } } });
  assert.ok(withImpl.plan_text.includes('impl/check.py'));
  assert.equal(withImpl.plan_chars > 400, true);
});

test('工程层审阅可用 deferred_to_main：只记录处置去向，仍算逐条处置，不冒充批准', () => {
  const parsed = parse({ review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '补上基线来源。' },
    { feedback_id: 'R2', decision: 'deferred_to_main', how: '交主 agent 在实现阶段处理（别新增审计次数这一条由它落实）。' },
  ] });
  assert.deepEqual(parsed.review_handling.map(row => row.decision), ['accepted', 'deferred_to_main']);
  // 不是批准：解析结果里没有任何"approved"字段，只是处置记录。
  assert.equal(Object.hasOwn(parsed, 'approved'), false);
  // 仍然必须覆盖每一条审阅：漏掉照旧拒。
  assert.equal(codeOf(() => parse({ review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '已改。' },
  ] })), 'PLAN_RESULT_UNHANDLED_FEEDBACK');
  // 未定义的 decision 仍然拒。
  assert.equal(codeOf(() => parse({ review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '已改。' },
    { feedback_id: 'R2', decision: 'approved_by_author', how: '放行。' },
  ] })), 'PLAN_RESULT_HANDLING');
});

test('版本必须是 v<整数> 且等于本轮期望值', () => {
  assert.equal(versionNumber('v7'), 7);
  assert.equal(versionNumber('7'), 7);
  assert.equal(versionNumber('plan-1'), undefined);
  assert.equal(codeOf(() => parse({ version: 'v2' })), 'PLAN_RESULT_VERSION_NOT_ADVANCING');
  assert.equal(codeOf(() => parse({ version: 'v0' })), 'PLAN_RESULT_VERSION_FORMAT');
  assert.equal(codeOf(() => parse({ version: 'v1.5' })), 'PLAN_RESULT_VERSION_FORMAT');
});

test('缺任何顶层键都不算交付', () => {
  for (const key of RESULT_KEYS) {
    const broken = output();
    delete broken[key];
    assert.equal(codeOf(() => parsePlanResult(JSON.stringify(broken), input(), { expectedVersion: 'v1' })), 'PLAN_RESULT_MISSING_KEY', key);
  }
});

test('不接受只给路径：字符串路径与只有路径键的对象都拒', () => {
  assert.equal(codeOf(() => parse({ plan: 'AutoDL实验/框架/state/exp-1/plan.json' })), 'PLAN_RESULT_PATH_ONLY');
  assert.equal(codeOf(() => parse({ plan: '见 plan.json' })), 'PLAN_RESULT_PATH_ONLY');
  assert.equal(codeOf(() => parse({ plan: { path: 'AutoDL实验/框架/state/exp-1/plan.json' } })), 'PLAN_RESULT_PATH_ONLY');
});

test('正文太短或为空都拒：不接受摘要/占位', () => {
  assert.equal(codeOf(() => parse({ plan: '按上次的方案继续。' })), 'PLAN_RESULT_PLAN_TOO_SHORT');
  assert.equal(codeOf(() => parse({ plan: '' })), 'PLAN_RESULT_EMPTY_PLAN');
  assert.equal(codeOf(() => parse({ plan: {} })), 'PLAN_RESULT_EMPTY_PLAN');
});

test('审阅原文必须逐条处置：漏一条拒，虚构 id 也拒', () => {
  assert.equal(codeOf(() => parse({ review_handling: [{ feedback_id: 'R1', decision: 'accepted', how: '已改。' }] })), 'PLAN_RESULT_UNHANDLED_FEEDBACK');
  assert.equal(codeOf(() => parse({ review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '已改。' },
    { feedback_id: 'R2', decision: 'accepted', how: '已改。' },
    { feedback_id: 'R9', decision: 'accepted', how: '编的。' },
  ] })), 'PLAN_RESULT_UNKNOWN_FEEDBACK');
  assert.equal(codeOf(() => parse({ review_handling: [
    { feedback_id: 'R1', decision: 'accepted', how: '已改。' },
    { feedback_id: 'R1', decision: 'partial', how: '重复。' },
    { feedback_id: 'R2', decision: 'accepted', how: '已改。' },
  ] })), 'PLAN_RESULT_HANDLING');
});

test('被撤回的事实必须 excluded，未知必须 unknown：不得静默当已知', () => {
  assert.equal(codeOf(() => parse({ corrections: [{ fact_id: 'F4', effect: 'unknown', note: '未知。' }] })), 'PLAN_RESULT_UNHANDLED_CORRECTION');
  assert.equal(codeOf(() => parse({ corrections: [
    { fact_id: 'F2', effect: 'used', note: '当已知用。' },
    { fact_id: 'F4', effect: 'unknown', note: '未知。' },
  ] })), 'PLAN_RESULT_CORRECTION_CONFLICT');
  assert.equal(codeOf(() => parse({ corrections: [
    { fact_id: 'F2', effect: 'excluded', note: '排除。' },
    { fact_id: 'F4', effect: 'used', note: '当已知用。' },
  ] })), 'PLAN_RESULT_CORRECTION_CONFLICT');
  assert.equal(codeOf(() => parse({ corrections: [
    { fact_id: 'F2', effect: 'excluded', note: '排除。' },
    { fact_id: 'F4', effect: 'unknown', note: '未知。' },
    { fact_id: 'F9', effect: 'used', note: '虚构。' },
  ] })), 'PLAN_RESULT_UNKNOWN_FACT');
});

test('理解对齐自洽：conflicts 非空按冲突判定（不再整轮作废），反向不可推定仍拒', () => {
  // 2026-12-21 修复（E1066 一轮因 aligned=true 且 conflicts 非空整轮作废）：按 conflicts 机械判定，
  // 冲突原文逐条保留，作者原报值写进 aligned_as_reported —— 不再白烧一轮作者会话。
  const normalized = parse({ interpretation_check: { restated_goal: '目标', aligned: true, conflicts: ['有冲突'] } });
  assert.equal(normalized.interpretation_check.aligned, false);
  assert.deepEqual(normalized.interpretation_check.conflicts, ['有冲突']);
  assert.equal(normalized.interpretation_check.aligned_as_reported, true);
  assert.equal(normalized.interpretation_check.normalized, 'conflicts-win');
  // 一致的结果不加任何额外字段（不改变既有调用方看到的形状）。
  assert.equal(Object.hasOwn(parse().interpretation_check, 'normalized'), false);
  assert.equal(Object.hasOwn(parse().interpretation_check, 'aligned_as_reported'), false);
  // 反向（aligned=false 却没写冲突）宿主无法推定：独立可读 code + 写明补救方式与续接语义。
  const conflictError = (() => {
    try { parse({ interpretation_check: { restated_goal: '目标', aligned: false, conflicts: [] } }); return undefined; } catch (error) { return error; }
  })();
  assert.equal(conflictError.code, 'PLAN_RESULT_INTERPRETATION_CONFLICT');
  assert.match(conflictError.message, /宿主不会替你编冲突/);
  assert.match(conflictError.message, /同一 workflow_id 再次显式调用会续接同一设计会话/);
  // 形状类错误照旧是 PLAN_RESULT_INTERPRETATION。
  assert.equal(codeOf(() => parse({ interpretation_check: { restated_goal: '', aligned: true, conflicts: [] } })), 'PLAN_RESULT_INTERPRETATION');
  assert.equal(codeOf(() => parse({ interpretation_check: { restated_goal: '目标', aligned: 'yes', conflicts: [] } })), 'PLAN_RESULT_INTERPRETATION');
  assert.equal(codeOf(() => parse({ interpretation_check: { restated_goal: '目标', aligned: true, conflicts: [''] } })), 'PLAN_RESULT_INTERPRETATION');
});

test('changes 接受字符串简写，但不接受没有理由的变化', () => {
  const parsed = parse({ changes: ['把阈值从 0.4 改到 0.5，因为基线是 0.32。'] });
  assert.equal(parsed.changes[0].path, '(未标注)');
  assert.equal(codeOf(() => parse({ changes: [{ path: 'research.criterion', to: '0.5' }] })), 'PLAN_RESULT_CHANGES');
});

test('不是 JSON 或不是对象都拒，并给出可执行的原因', () => {
  assert.equal(codeOf(() => parsePlanResult('```json\n{}\n```', input(), { expectedVersion: 'v1' })), 'PLAN_RESULT_NOT_JSON');
  assert.equal(codeOf(() => parsePlanResult('[]', input(), { expectedVersion: 'v1' })), 'PLAN_RESULT_NOT_OBJECT');
  assert.equal(codeOf(() => parsePlanResult('   ', input(), { expectedVersion: 'v1' })), 'PLAN_RESULT_EMPTY');
});
