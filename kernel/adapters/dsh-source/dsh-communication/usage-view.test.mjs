// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 18:45 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00。
// PURPOSE: 用量投影 v2 的离线回归：绑定是当前动态快照而非历史事实；注入证据/turn 计数仍纯日志推导；未绑定 wire 隐藏、重绑保留历史；注册竞态结构化报未就绪。
// ORIGIN: dsh-session-projection 的 ProjectionDefinition 契约；topic-binding.mjs 的真实绑定查询。
// CUMULATIVE-DELTA: 首版（0.2.0）。绑定动态用注入的 isBound 模拟，真实 SQLite 正反例另见 topic-binding.test.mjs / host.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECTION_KEY, PROJECTION_SCHEMA, STATE_VERSION, ESTIMATE_METHOD,
  confirmsInjection, createUsageProjectionDefinition, estimateInjectedTokens,
  registerUsageView, registerUsageViewWithHandoff, stateSchema, usageTurn, viewSchema,
} from './usage-view.mjs';
import { COMMUNICATION_PROMPT } from './prompt.mjs';

const PROMPT = '【面向用户的沟通要求 v1.0.0】\n正文：先直接回答用户本次问的事。\n【沟通要求结束】';
const PROJECT_ROOT = 'C:/proj';
const SESSION = 'session-proj-main';
const ev = (seq, type, data, extra = {}) => ({ type, seq, time: 1_700_000_000_000, data, ...extra });
const systemEvent = (seq, turn, text, extra = {}, role = 'system') => ev(seq, 'system/message', {
  turn, step: 1, message: { role, content: [{ type: 'text', text }] },
}, extra);
const responseEvent = (seq, turn, step = 1) => ev(seq, 'assistant/message', {
  turn, step, message: { role: 'assistant', content: [{ type: 'text', text: '答复' }] },
});
const stepEvent = (seq, turn, step = 1) => ev(seq, 'step/start', { turn, step });
const header = { id: SESSION, cwd: 'C:/proj/sub' };

/** 可切换的绑定快照：模拟 topics.sqlite 当前状态，并记录查询次数。 */
function bindingSwitch(initial = true) {
  const state = { bound: initial, calls: 0 };
  return {
    state,
    isBound: () => { state.calls += 1; return state.bound; },
  };
}

const makeDefinition = (binding, extra = {}) => createUsageProjectionDefinition({
  prompt: PROMPT,
  policyVersion: '1.0.0',
  projectRoot: PROJECT_ROOT,
  isBound: binding.isBound,
  ...extra,
});

test('常量与纯函数：状态/视图版本、估算与注入证据判定不变', () => {
  assert.equal(PROJECTION_KEY, 'communicationUsage');
  assert.equal(PROJECTION_SCHEMA, 2);
  assert.equal(STATE_VERSION, 2);
  assert.equal(estimateInjectedTokens(''), null);
  assert.equal(estimateInjectedTokens('abcd'), 1);
  assert.equal(estimateInjectedTokens('abcde'), 2);
  // prompt 正文没变：仍 v1.0.0、运行时 932 字符、仍 233 token 估算。
  assert.match(COMMUNICATION_PROMPT, /^【面向用户的沟通要求 v1\.0\.0】/);
  assert.equal(COMMUNICATION_PROMPT.length, 932);
  assert.equal(estimateInjectedTokens(COMMUNICATION_PROMPT), 233);

  assert.equal(confirmsInjection(systemEvent(1, 1, PROMPT), PROMPT), true);
  assert.equal(confirmsInjection(systemEvent(1, 1, '【面向用户的沟通要求 v1.0.0】'), PROMPT), false);
  assert.equal(confirmsInjection(systemEvent(1, 1, PROMPT, {}, 'user'), PROMPT), false);
  assert.equal(confirmsInjection(ev(1, 'assistant/message', { turn: 1, step: 1, message: { role: 'system', content: [{ type: 'text', text: PROMPT }] } }), PROMPT), false);
});

test('init：header 范围 + 当前绑定快照；缺 ID/子会话/项目外/查询异常一律不合格或未绑定', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  const state = definition.init(header, 0);
  assert.deepEqual(state, {
    v: 2,
    lastSeq: -1,
    sessionId: SESSION,
    eligible: true,
    bound: true,
    injected: false,
    injectedFromTurn: null,
    injectedEvidenceSeq: null,
    turns: {},
  });
  assert.equal(binding.state.calls, 1, 'init 只查一次当前绑定');

  // 缺 header.id：即使库里有绑定也不认（fail-closed）。
  const noId = definition.init({ cwd: 'C:/proj/sub' }, 0);
  assert.equal(noId.sessionId, '');
  assert.equal(noId.bound, false);
  assert.equal(noId.eligible, true);

  // 子会话：header 范围直接不合格，且不查库。
  const callsBefore = binding.state.calls;
  const child = definition.init({ id: 'session-child', cwd: 'C:/proj/sub', parentSession: SESSION }, 0);
  assert.equal(child.eligible, false);
  assert.equal(child.bound, false);
  assert.equal(binding.state.calls, callsBefore, '子会话 init 不查库');

  // 项目外：不合格。
  assert.equal(definition.init({ id: SESSION, cwd: 'C:/other' }, 0).eligible, false);

  // 查询异常：绑定按 false（fail-closed）。
  const broken = createUsageProjectionDefinition({
    prompt: PROMPT, projectRoot: PROJECT_ROOT, isBound: () => { throw new Error('db busy'); },
  });
  const brokenState = broken.init(header, 0);
  assert.equal(brokenState.bound, false);
  assert.equal(broken.wire.view(brokenState).eligible, false);
});

test('不合格会话 apply 立刻返回同一引用且绝不查库（其它项目/子会话重放也不查）', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  const outside = definition.init({ id: 'session-outside', cwd: 'C:/other' }, 0);
  const callsBefore = binding.state.calls;
  assert.equal(definition.apply(outside, systemEvent(1, 1, PROMPT)), outside);
  assert.equal(definition.apply(outside, responseEvent(2, 1)), outside);
  const child = definition.init({ id: 'session-child', cwd: PROJECT_ROOT, parentSession: SESSION }, 0);
  assert.equal(definition.apply(child, systemEvent(3, 1, PROMPT)), child);
  assert.equal(binding.state.calls, callsBefore, '不合格会话的 apply 不得打开数据库');
});

test('注入证据与 turn 计数仍纯日志推导：证据前不计、部分文本不算、重复 seq 不重复、turn 隔离、replace 撤销', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  let state = definition.init(header, 0);

  // 证据之前：一切都不计，也不改状态引用。
  const beforeEvidence = definition.apply(definition.apply(state, responseEvent(1, 1)), stepEvent(2, 1));
  assert.equal(beforeEvidence, state);
  assert.deepEqual(beforeEvidence.turns, {});

  // 部分文本 / 错误角色都不是证据。
  let partial = definition.apply(state, systemEvent(1, 1, '【面向用户的沟通要求 v1.0.0】'));
  partial = definition.apply(partial, systemEvent(2, 1, PROMPT, {}, 'user'));
  assert.equal(partial, state);

  // 完整提示词 + system 角色 ⇒ 证据；之后才计响应/步骤/重试。
  state = definition.apply(state, systemEvent(1, 1, `前置说明\n${PROMPT}`, { surfaceOp: 'append' }));
  assert.equal(state.injected, true);
  assert.equal(state.injectedFromTurn, 1);
  assert.equal(state.injectedEvidenceSeq, 1);
  state = definition.apply(state, stepEvent(2, 1, 2));
  state = definition.apply(state, ev(3, 'llm/retry-started', { turn: 1, step: 2 }));
  state = definition.apply(state, responseEvent(4, 1, 2));
  state = definition.apply(state, responseEvent(5, 1, 2));
  assert.deepEqual(state.turns, { '1': { responses: 2, steps: 1, retries: 1 } });

  // 同一 seq 重复 apply 不重复计数。
  const duplicate = definition.apply(state, responseEvent(5, 1, 2));
  assert.equal(duplicate, state);

  // turn 隔离。
  state = definition.apply(state, stepEvent(6, 2));
  state = definition.apply(state, responseEvent(7, 2));
  assert.deepEqual(state.turns, {
    '1': { responses: 2, steps: 1, retries: 1 },
    '2': { responses: 1, steps: 1, retries: 0 },
  });

  // 系统提示词每次 replace 都以新 seq 重记正文：证据 seq 跟到最新事件。
  const refreshed = definition.apply(state, systemEvent(9, 2, `前置说明\n${PROMPT}`, { surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 } }));
  assert.notEqual(refreshed, state);
  assert.equal(refreshed.injected, true);
  assert.equal(refreshed.injectedEvidenceSeq, 9);
  assert.equal(refreshed.injectedFromTurn, 1);
  // 覆盖旧 seq（已不在 surface）不误撤销；覆盖最新证据 seq 且不含完整正文才撤销。
  const staleClear = definition.apply(refreshed, systemEvent(10, 2, '其它提示词', { surfaceOp: { op: 'replace', startSeq: 1, endSeq: 2 } }));
  assert.equal(staleClear, refreshed);
  const cleared = definition.apply(staleClear, systemEvent(11, 2, '其它提示词', { surfaceOp: { op: 'replace', startSeq: 9, endSeq: 9 } }));
  assert.equal(cleared.injected, false);
  assert.equal(cleared.injectedEvidenceSeq, null);
  assert.equal(usageTurn(definition.wire.view(cleared), 2), null);
});

test('绑定是当前动态快照：解绑后 wire 隐藏但历史注入证据与 turn 数原样保留，重绑后恢复显示', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  let state = definition.init(header, 0);
  state = definition.apply(state, systemEvent(1, 1, PROMPT));
  state = definition.apply(state, responseEvent(2, 1));
  state = definition.apply(state, stepEvent(3, 2));
  state = definition.apply(state, responseEvent(4, 2));

  const boundView = definition.wire.view(state);
  viewSchema.parse(boundView);
  assert.equal(boundView.eligible, true);
  assert.equal(boundView.topicBound, true);
  assert.equal(boundView.injected, true);
  assert.deepEqual(usageTurn(boundView, 1), { turn: 1, responses: 1, steps: 0, retries: 0 });
  assert.deepEqual(usageTurn(boundView, 2), { turn: 2, responses: 1, steps: 1, retries: 0 });

  // 解绑后，下一个刷新事件（用户新输入，不计用量行）让 bound 变成 false；历史事实不动。
  binding.state.bound = false;
  const unbound = definition.apply(state, ev(5, 'user/message', { turn: 3, message: { role: 'user', content: [{ type: 'text', text: '继续' }] } }));
  assert.notEqual(unbound, state);
  assert.equal(unbound.bound, false);
  assert.equal(unbound.injected, true);
  assert.equal(unbound.injectedFromTurn, 1);
  assert.equal(unbound.injectedEvidenceSeq, 1);
  assert.deepEqual(unbound.turns, state.turns, '解绑不得改写历史 turn 计数');
  const unboundView = definition.wire.view(unbound);
  viewSchema.parse(unboundView);
  assert.equal(unboundView.eligible, false, '旧客户端只读 eligible 也必须隐藏未绑定会话');
  assert.equal(unboundView.topicBound, false);
  assert.equal(unboundView.injected, true, '当前无绑定不得伪造为过去没注入');
  assert.equal(usageTurn(unboundView, 1), null);
  assert.equal(usageTurn(unboundView, 2), null);

  // 重绑（无需重启、无需重新 init）：下一个刷新事件恢复，历史行仍在，新轮次继续按日志计数。
  binding.state.bound = true;
  const rebound = definition.apply(unbound, ev(6, 'user/message', { turn: 4, message: { role: 'user', content: [{ type: 'text', text: '继续' }] } }));
  assert.equal(rebound.bound, true);
  const reboundView = definition.wire.view(rebound);
  assert.equal(reboundView.eligible, true);
  assert.equal(reboundView.topicBound, true);
  assert.deepEqual(usageTurn(reboundView, 1), { turn: 1, responses: 1, steps: 0, retries: 0 }, '重绑后旧轮次仍按原证据显示');
  const counted = definition.apply(definition.apply(rebound, stepEvent(7, 4)), responseEvent(8, 4));
  assert.deepEqual(usageTurn(definition.wire.view(counted), 4), { turn: 4, responses: 1, steps: 1, retries: 0 });
});

test('只在刷新点重查绑定：tool/result 等事件不重复打库，也不把当前绑定写成逐事件历史', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  let state = definition.init(header, 0);
  state = definition.apply(state, systemEvent(1, 1, PROMPT));
  const calls = binding.state.calls;
  for (let seq = 2; seq <= 20; seq++) {
    state = definition.apply(state, ev(seq, 'tool/result', { turn: 1, step: 1, result: { ok: true } }));
  }
  assert.equal(binding.state.calls, calls, '非刷新事件不查库');
  assert.equal(state.lastSeq, 1, '非刷新事件不改日志折叠游标');
  assert.equal(state.bound, true);
});

test('wire/state schema 严格校验 v2 形状', () => {
  const binding = bindingSwitch(true);
  const definition = makeDefinition(binding);
  const state = definition.wire.view(definition.init(header, 0));
  viewSchema.parse(state);
  assert.throws(() => viewSchema.parse({ ...state, topicBound: 'yes' }), /topicBound/);
  assert.throws(() => viewSchema.parse({ ...state, schema: 1 }), /schema/);
  assert.throws(() => stateSchema.parse({ ...definition.init(header, 0), v: 1 }), /版本/);
  const base = definition.init(header, 0);
  assert.throws(() => stateSchema.parse({ ...base, sessionId: 7 }), /sessionId/);
  assert.throws(() => stateSchema.parse({ ...base, bound: 'yes' }), /bound/);
  assert.throws(() => stateSchema.parse({ ...base, eligible: 'yes' }), /eligible/);
  assert.throws(() => stateSchema.parse({ ...base, lastSeq: -2 }), /lastSeq/);
  assert.throws(() => stateSchema.parse({ ...base, turns: { x: { responses: 1, steps: 0, retries: 0 } } }), /turn 号/);

  // checkpoint 用 structuredClone、冷恢复用 JSON 行：v2 状态必须能整体克隆并重新过 schema/view。
  const checkpoint = structuredClone(base);
  stateSchema.parse(checkpoint);
  stateSchema.parse(JSON.parse(JSON.stringify(checkpoint)));
  viewSchema.parse(definition.wire.view(checkpoint));
});

test('registerUsageView：只依赖 sessionProjections；缺服务明确报错', () => {
  const registered = [];
  const handle = registerUsageView({ sessionProjections: { register: definition => { registered.push(definition); return () => {}; } } }, {
    prompt: PROMPT, policyVersion: '1.0.0', projectRoot: PROJECT_ROOT, isBound: () => true,
  });
  assert.equal(handle.key, PROJECTION_KEY);
  assert.equal(handle.stateVersion, STATE_VERSION);
  assert.equal(registered.length, 1);
  assert.equal(registered[0].stateVersion, STATE_VERSION);
  assert.equal(registered[0].init(header, 0).bound, true);
  assert.equal(typeof handle.dispose, 'function');
  assert.throws(() => registerUsageView({}, { prompt: PROMPT }), /sessionProjections/);
});

test('registerUsageViewWithHandoff：成功时用 ctx.effect 显式持有 dispose', () => {
  const effects = [];
  const disposed = [];
  const ctx = {
    effect: fn => { const dispose = fn(); effects.push(dispose); return dispose; },
    logger: { info() {}, warn() {}, error() {} },
  };
  const register = () => ({ dispose: () => disposed.push('registration') });
  const state = registerUsageViewWithHandoff(ctx, {}, { register });
  assert.equal(state.status, 'ready');
  assert.equal(state.error, null);
  assert.equal(effects.length, 1, 'dispose 必须挂在 ctx.effect 上');
  effects[0]();
  assert.deepEqual(disposed, ['registration']);
});

test('registerUsageViewWithHandoff：旧 v1 注册冲突 ⇒ 结构化 deferred，并在一次普通调度后 ready', () => {
  const effects = [];
  const logs = [];
  const disposed = [];
  let scheduled = null;
  const ctx = {
    effect: fn => { const dispose = fn(); effects.push(dispose); return dispose; },
    logger: {
      info: (...args) => logs.push(['info', args.join(' ')]),
      warn: (...args) => logs.push(['warn', args.join(' ')]),
      error: (...args) => logs.push(['error', args.join(' ')]),
    },
  };
  let calls = 0;
  const register = () => {
    calls += 1;
    if (calls === 1) {
      throw new Error('session projection key "communicationUsage" is already registered at stateVersion 1; refusing to share it with stateVersion 2');
    }
    return { dispose: () => disposed.push('retried') };
  };
  const state = registerUsageViewWithHandoff(ctx, {}, {
    register,
    schedule: fn => { scheduled = fn; return 'timer-1'; },
    cancel: () => {},
  });
  assert.equal(state.status, 'deferred', '冲突时不得报 ready');
  assert.match(state.error, /stateVersion/);
  assert.equal(typeof scheduled, 'function');
  assert.equal(logs.some(([level, text]) => level === 'warn' && /未就绪/.test(text)), true);

  scheduled();
  assert.equal(state.status, 'ready');
  assert.equal(state.error, null);
  effects[0]();
  assert.deepEqual(disposed, ['retried'], '延迟注册的 dispose 也要被 ctx.effect 持有');
});

test('registerUsageViewWithHandoff：重试仍冲突 ⇒ 结构化 failed，不静默当已验收', () => {
  const effects = [];
  const logs = [];
  let scheduled = null;
  const ctx = {
    effect: fn => { const dispose = fn(); effects.push(dispose); return dispose; },
    logger: {
      info: (...args) => logs.push(['info', args.join(' ')]),
      warn: (...args) => logs.push(['warn', args.join(' ')]),
      error: (...args) => logs.push(['error', args.join(' ')]),
    },
  };
  const register = () => {
    throw new Error('session projection key "communicationUsage" is already registered at stateVersion 1; refusing to share it with stateVersion 2');
  };
  const state = registerUsageViewWithHandoff(ctx, {}, {
    register,
    schedule: fn => { scheduled = fn; return 'timer-2'; },
    cancel: () => {},
  });
  assert.equal(state.status, 'deferred');
  scheduled();
  assert.equal(state.status, 'failed');
  assert.match(state.error, /stateVersion/);
  assert.equal(logs.some(([level, text]) => level === 'error' && /持续注册冲突/.test(text)), true);
});

test('registerUsageViewWithHandoff：非 stateVersion 冲突照常抛出，不吞错', () => {
  const ctx = { effect: fn => { const dispose = fn(); return dispose; }, logger: { info() {}, warn() {}, error() {} } };
  assert.throws(() => registerUsageViewWithHandoff(ctx, {}, {
    register: () => { throw new Error('sessionProjections service is absent'); },
  }), /sessionProjections/);
});
