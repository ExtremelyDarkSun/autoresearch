// GENERATED-BY: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)
// LAST-EDIT: 2026-12-25 DSH 维护子会话。此前：实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 15:58 +08:00）。
//   断言跟随「只写研究框架」口径：首轮规则不再要求指到实现函数/字段、合同不要求实现清单；
//   新增两条针对性回归 —— ①【职责边界】每轮都发（续接轮不能只靠首轮旧规则）；②边界覆盖旧要求且不给
//   工程平台/具体包下命令，研究设计次序与溯源路径仍允许。
// PURPOSE: 离线验证输入白名单与提示词构建（不联网、不调用模型、不写研究文件）。
// ORIGIN: install/dsh-plan-author/prompt.mjs 的公开契约。
// CUMULATIVE-DELTA: 2026-12-25 验证每轮职责、设计停止条件与合法 JSON 字段示意。此前：本版 +3 例（每轮边界、旧要求被覆盖、研究框架要素与实现禁项分界）；初版 9 例。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlanInput, planPrompt, INPUT_KEYS, PLAN_RULES, PLAN_SCOPE, PLAN_CONTRACT, PlanInputError } from './prompt.mjs';
import { createHost } from './testing-fixture.mjs';

const baseArgs = () => createHost({ root: process.cwd() }).args();
const codeOf = fn => {
  try { fn(); return undefined; } catch (error) { return error.code; }
};

test('合法输入通过校验并归一：四类顶层键、事实编号、冻结', () => {
  const input = validatePlanInput(baseArgs());
  assert.deepEqual(Object.keys(input).sort(), [...INPUT_KEYS].sort());
  assert.equal(input.design.experiment_kind, 'confirmatory');
  assert.equal(input.design.user_intent.hard_requirements[0].quote, '不许新增审计次数。');
  assert.equal(input.facts.length, 5);
  assert.equal(input.facts[0].id, 'F1');
  assert.equal(input.facts[0].claim_kind, 'fact');
  assert.deepEqual(input.facts[4].retracts, ['F2']);
  assert.equal(input.review_feedback[0].about_version, undefined);
  assert.ok(Object.isFrozen(input));
});

test('顶层多一个键就拒（不静默丢弃），并点名允许的键', () => {
  const args = baseArgs();
  args.history = '父会话历史';
  assert.equal(codeOf(() => validatePlanInput(args)), 'PLAN_INPUT_FORBIDDEN_KEY');
  const extra = baseArgs();
  extra.notes = '顺手写点';
  assert.equal(codeOf(() => validatePlanInput(extra)), 'PLAN_INPUT_EXTRA_KEY');
});

test('没有事实的委托直接拒：作者无工具，写不出证据', () => {
  const args = baseArgs();
  args.facts = [];
  assert.equal(codeOf(() => validatePlanInput(args)), 'PLAN_INPUT_NO_FACTS');
});

test('实验类型与用户意图分开：缺 experiment_kind 或仍用实验类型代替意图都拒', () => {
  const noKind = baseArgs();
  delete noKind.design.experiment_kind;
  assert.equal(codeOf(() => validatePlanInput(noKind)), 'PLAN_INPUT_EXPERIMENT_KIND');
  const intentAsKind = baseArgs();
  intentAsKind.design.user_intent = { classification: 'confirmatory' };
  assert.ok(['PLAN_INPUT_INTERPRETATION', 'PLAN_INPUT_INTENT'].includes(codeOf(() => validatePlanInput(intentAsKind))));
});

test('事实必须声明事实/推断/未知，纠正撤回必须指向已有事实', () => {
  const noKind = baseArgs();
  delete noKind.facts[0].claim_kind;
  assert.equal(codeOf(() => validatePlanInput(noKind)), 'PLAN_INPUT_FACT');
  const badRef = baseArgs();
  badRef.facts[2].corrects = ['F9'];
  assert.equal(codeOf(() => validatePlanInput(badRef)), 'PLAN_INPUT_FACT');
  const self = baseArgs();
  self.facts[2].corrects = ['F3'];
  assert.equal(codeOf(() => validatePlanInput(self)), 'PLAN_INPUT_FACT');
});

test('审阅意见必须绑定被审版本：about_version 与本轮基线不一致就拒', () => {
  const args = baseArgs();
  args.design.baseline_version = 'v1';
  args.review_feedback[0].about_version = 'v0';
  assert.equal(codeOf(() => validatePlanInput(args)), 'PLAN_INPUT_REVIEW_VERSION');
  // 声明了针对某版本，却没给基线：同样拒（否则意见会绑到无法核对的版本上）。
  const noBaseline = baseArgs();
  noBaseline.review_feedback[0].about_version = 'v0';
  assert.equal(codeOf(() => validatePlanInput(noBaseline)), 'PLAN_INPUT_REVIEW_VERSION');
});

test('首轮提示词带全文规则、四类意图、认识论与纠正撤回标注、版本约束', () => {
  const input = validatePlanInput(baseArgs());
  const { text, fresh, expectedVersion } = planPrompt(input, { fresh: true });
  assert.equal(fresh, true);
  assert.equal(expectedVersion, 'v1');
  assert.ok(text.startsWith(PLAN_RULES));
  assert.match(text, /【设计委托】/);
  assert.match(text, /实验类型（只决定判据写法）：confirmatory/);
  assert.match(text, /硬要求（hard_requirements）/);
  assert.match(text, /倾向 \/ 偏好（preferences）/);
  assert.match(text, /探索性问题（exploratory_questions）/);
  assert.match(text, /主 agent 对用户意图的完整理解/);
  assert.match(text, /认识论=unknown/);
  assert.match(text, /已被=F5 撤回（⛔ 不得再作依据）/);
  assert.match(text, /已被=F3 纠正/);
  assert.match(text, /本轮必须返回的 version：v1/);
  assert.match(text, /"corrections"/);
  assert.match(text, /"interpretation_check"/);
  // 交付口径：本轮交付研究框架正文（不是实现清单）。
  assert.match(text, /本轮交付：研究框架正文/);
  assert.match(text, /工程实现不由你写/);
});

test('返回格式契约不许教出 aligned=true 又给 conflicts（2026-12-21 E1066 回归）', () => {
  // 旧口径的 JSON 示例字面就是 aligned:true + 非空 conflicts，作者照着抄就会被宿主判成矛盾、整轮作废。
  assert.doesNotMatch(PLAN_CONTRACT, /"aligned": true, "conflicts": \["/);
  assert.match(PLAN_CONTRACT, /"aligned": true, "conflicts": \[\]/);
  assert.match(PLAN_CONTRACT, /aligned=true ⇔ conflicts=\[\]/);
  assert.match(PLAN_CONTRACT, /写了一条冲突[^\n]*aligned 必须是 false/);
  assert.match(PLAN_CONTRACT, /宿主不会替你编冲突/);
  assert.match(PLAN_CONTRACT, /rationale 只能是一个 JSON 字符串/);
});

test('研究框架与实现分工：首轮规则不再要求判据指到实现函数/字段', () => {
  // 旧要求（PLAN_RULES 里那句）必须消失；★ 覆盖它的说明放在每轮随发的 PLAN_SCOPE 里。
  assert.doesNotMatch(PLAN_RULES, /每条判据都要能指到/);
  assert.doesNotMatch(PLAN_RULES, /实现文件清单/);
  assert.doesNotMatch(PLAN_RULES, /执行参数/);
  for (const phrase of ['你只负责研究框架，不负责实现','指标怎么定义与计算','研究参数仍由你规定',
    '不要替主 agent 选工程平台或指定具体包','实验阶段先后、随机化、交叉/配对次序','模型与算法标识用于溯源',
    '小样先行','deferred_to_main','研究语义','研究正文不要求授权台账','执行授权的核查与记录',
    '关键未知','机制','最小有信息量实验','结果如何改变决策','按问题复杂度','足够即停']) {
    assert.ok(PLAN_SCOPE.includes(phrase), phrase);
    assert.ok(!PLAN_RULES.includes(phrase), phrase);
  }
  assert.match(PLAN_SCOPE, /实现自由不等于绕过受控入口/);
  assert.match(PLAN_SCOPE, /开机、远端执行、训练启动、评测、运行时变更/);
});

test('【职责边界】每轮都发：续接轮也带，且显式覆盖首轮旧规则（旧会话才看得见）', () => {
  const input = validatePlanInput(baseArgs());
  const fresh = planPrompt(input, { fresh: true });
  const resume = planPrompt(input, { fresh: false, turn: 3, previousVersion: 'v2', expectedVersion: 'v3' });
  for (const built of [fresh, resume]) {
    assert.ok(built.text.includes(PLAN_SCOPE), '每轮都必须带职责边界');
    assert.match(built.text, /【职责边界（每轮生效）】/);
    assert.match(built.text, /覆盖/);
    assert.match(built.text, /判据要能指到哪份实现、哪个函数\/字段/);
    assert.match(built.text, /工具与命令级执行顺序/);
    assert.match(built.text, /一般工程选择由主 agent 自行决定/);
    assert.match(built.text, /无须/);
    // 审阅也按同一分工：实现层意见逐条处置但交主处理，且只记录去向不是批准。
    assert.match(built.text, /实现\/工具\/命令层面的审阅意见仍要逐条进 review_handling/);
    assert.match(built.text, /交主 agent 在实现阶段处理/);
    assert.match(built.text, /deferred_to_main/);
    assert.match(built.text, /不是批准、不是放行/);
    // 旧授权记录要求与工程冒烟要求都被每轮边界覆盖。
    assert.match(built.text, /研究正文不要求授权台账/);
    assert.match(built.text, /不要求另交工程意义的"1 题冒烟计划"/);
  }
  // 续接轮只发材料 + 边界 + 合同：不再重复首轮全文规则，但仍以本条为准。
  assert.ok(!resume.text.startsWith(PLAN_RULES));
  assert.match(resume.text, /首轮收到的是旧规则时，以本条的【职责边界】为准/);
});

test('返回合同：plan 写研究框架、不写实现，工程选择不进 open_questions', () => {
  const input = validatePlanInput(baseArgs());
  const { text } = planPrompt(input, { fresh: true });
  assert.match(text, /plan 必须是完整研究框架正文/);
  assert.match(text, /判定边界（确认性给阈值与基线，探索性给观察与判定边界）/);
  assert.match(text, /证据需求（要观察到什么读数或现象/);
  assert.match(text, /研究约束（机时与预算上界、明确不做什么）/);
  assert.match(text, /小样先行的观察项与不扩大条件/);
  assert.match(text, /具体选哪一题、从哪个产物\/文件读数、用哪条命令与参数由主 agent 定/);
  assert.match(text, /⛔ plan 不写实现/);
  assert.match(text, /一般工程选择由主 agent 自行决定，\*\*无须\*\*写进 open_questions/);
  assert.match(text, /只有会影响可行性\/有效性\/可解释性的未知前提才列 open_questions/);
  assert.match(text, /"decision": "accepted\|rejected\|partial\|deferred_to_main"/);
  assert.doesNotMatch(text, /执行参数与预算、实现文件清单/);
});

test('续接轮不再重复全文规则，但仍带材料与版本约束', () => {
  const input = validatePlanInput(baseArgs());
  const { text } = planPrompt(input, { fresh: false, turn: 2, previousVersion: 'v1', expectedVersion: 'v2' });
  assert.ok(!text.startsWith(PLAN_RULES));
  assert.match(text, /同一设计工作流续接（第 2 轮）/);
  assert.match(text, /本轮必须返回的 version：v2/);
  assert.match(text, /【审阅原文】/);
});

test('PlanInputError 一定带 code 与中文说明', () => {
  try {
    validatePlanInput({ design: {}, facts: [] });
    assert.fail('应当抛错');
  } catch (error) {
    assert.ok(error instanceof PlanInputError);
    assert.equal(typeof error.code, 'string');
    assert.match(error.message, /design/);
  }
});

test('返回格式的字段示意可直接解析，结束设计不等于提前停实验', () => {
  const example = JSON.parse(PLAN_CONTRACT.slice(PLAN_CONTRACT.indexOf('{'), PLAN_CONTRACT.indexOf('\n规则：')));
  assert.equal(typeof example.plan, 'object');
  assert.equal(Object.keys(example).length, 8);
  assert.match(PLAN_CONTRACT, /字段示意，不可照抄/);
  assert.match(PLAN_SCOPE, /结束设计。这不是提前中止实验的许可/);
  assert.match(PLAN_SCOPE, /修订保留仍成立的部分/);
});
