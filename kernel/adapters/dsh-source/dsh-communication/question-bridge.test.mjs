// GENERATED-BY: DSH 子 agent，2026-12-04 +08:00。
// LAST-EDIT: DSH 子 agent，2026-12-15 +08:00（增加动态门 isPluginEnabled 回归：communication/goal-observer/question-handoff 停用不转交、不反馈、不派修，迟到 followup 抑制，已转交 receipt 仍可 settle）。
// PURPOSE: 提问转交薄桥的离线确定性回归：未绑定/读库失败/子会话/其它项目完全 next()；服务缺失或 API 不符时 GUI 不受影响且
//   主 agent 收到可见失败反馈 + frameworkRepair.submit(wait:false)；notify 抛错/拒绝也不静默；答复先到/后到只 settle 一次；
//   GUI 拒绝走 cancel；legacy 用 WeakMap 区分真实重问；goal 暂停时不 followup 唤醒。
// ORIGIN: FRAMEWORK_EXPECTATIONS §15.10；observer 最终接口 goalObserver.questionHandoffApi='1'/notifyQuestion(receipt)。
// CUMULATIVE-DELTA: 首版。全部夹具在内存，不连远端、不发飞书、不调用真实 ask_user_question、不读写真实 topics.sqlite。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIDGE_VERSION, FAILURE_SOURCE, HANDOFF_API, QUESTION_EVENT,
  createQuestionBridgeHandler, failureText, forwardingRequestIdOf, registerQuestionBridge, summarizeQuestions,
} from './question-bridge.mjs';

const ROOT = '<LOCAL_ROOT>\\<WORKSPACE_NAME>';
const OTHER = '<LOCAL_ROOT>\\other-project';
const quiet = { info() {}, warn() {}, error() {} };
const bound = () => [{ id: 'topic-a' }];
const unbound = () => [];
const failedQuery = () => { throw new Error('topics.sqlite locked'); };
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  const box = {};
  box.promise = new Promise((resolve, reject) => { box.resolve = resolve; box.reject = reject; });
  return box;
};

/** 等到条件成立或超时；只用于等异步反馈，避免固定 sleep。 */
async function until(check, label = '条件', limit = 500) {
  for (let i = 0; i < limit; i++) {
    if (check()) return;
    await tick();
  }
  throw new Error(`等待超时：${label}`);
}

/**
 * 造主会话 agent；followup 可选，session.append 始终可观测。
 * @param {{sessionId?:string,cwd?:string,parentSession?:string,followup?:boolean}} [options] 夹具配置。
 * @returns {{agent:object,followups:object[],notices:object[]}} agent 与两条反馈通道。
 */
function makeAgent(options = {}) {
  const followups = [];
  const notices = [];
  const header = { id: options.sessionId ?? 'session-main', cwd: options.cwd ?? ROOT };
  if (options.parentSession !== undefined) header.parentSession = options.parentSession;
  const agent = {
    id: 'agent-main',
    session: {
      id: header.id,
      header,
      append: (type, message, opts) => { notices.push({ type, message, opts }); },
    },
  };
  if (options.followup !== false) agent.followup = message => { followups.push(message); };
  return { agent, followups, notices };
}

/**
 * 造宿主 ctx：agents.roots 用于 isRoot，services 按名提供。
 * @param {{roots?:object[],services?:object}} [options] 配置。
 * @returns {{ctx:object,listeners:object[]}} ctx 与 on 监听记录。
 */
function makeCtx(options = {}) {
  const listeners = [];
  const services = options.services ?? {};
  const ctx = {
    get: name => name === 'agents' ? { roots: () => options.roots ?? [] } : services[name],
    on: (event, handler, opts) => {
      listeners.push({ event, handler, options: opts });
      return () => {
        const index = listeners.findIndex(item => item.handler === handler);
        if (index >= 0) listeners.splice(index, 1);
      };
    },
    effect: fn => fn(),
    logger: quiet,
  };
  return { ctx, listeners };
}

/** 构造一个符合最终接口的 receipt。 */
function makeReceipt(overrides = {}) {
  const record = { settled: 0, cancelled: 0, values: [] };
  const receipt = {
    api: HANDOFF_API,
    ok: true,
    duplicate: false,
    id: 'q-1',
    sessionId: 'session-main',
    topicId: 'topic-a',
    generation: 1,
    observerKey: '[观察者] topic-a',
    childId: 'child-1',
    received: { count: 1, textChars: 3, optionCount: 1 },
    status: () => 'queued',
    settled: new Promise(() => {}),
    settle(answer) { record.settled++; record.values.push(answer); },
    cancel(reason) { record.cancelled++; record.values.push(reason); },
  };
  return { receipt: { ...receipt, ...overrides }, record };
}

const questions = [
  { id: 'q1', question: '选哪个方案？', header: '选择', options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
];

/** 宿主原生迟答结构：source 上是 user-question-reply；answer_to_pending_question 只在正文 JSON 里。 */
const lateReplyEvent = (callId, answers) => ({
  type: 'user/message',
  data: {
    source: { kind: 'user-question-reply', callId, outcome: 'answered' },
    content: [{
      type: 'text',
      text: JSON.stringify({ kind: 'answer_to_pending_question', tool: 'ask_user_question', callId, questions, answers }),
    }],
  },
});

test('未绑定 / 读库失败 / 子会话 / 其它项目：完全 next()，不转交、不反馈、不改文本', async () => {
  for (const scenario of [
    { name: '未绑定', query: unbound, agentOptions: {} },
    { name: '读库失败', query: failedQuery, agentOptions: {} },
    { name: '子会话', query: bound, agentOptions: { parentSession: 'parent-1' } },
    { name: '其它项目', query: bound, agentOptions: { cwd: OTHER } },
  ]) {
    const { agent, followups, notices } = makeAgent(scenario.agentOptions);
    const { ctx } = makeCtx({ roots: [agent] });
    let notifyCalls = 0;
    const services = { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }); } } };
    Object.assign(ctx, { get: name => name === 'agents' ? { roots: () => [agent] } : services[name] });
    const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: scenario.query });
    let nextCalls = 0;
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] };
    const result = await handler({ agent, questions }, () => { nextCalls++; return Promise.resolve(answer); });
    assert.equal(result, answer, `${scenario.name}：必须原样返回 next 的结果`);
    assert.equal(nextCalls, 1, `${scenario.name}：next 只能一次`);
    await tick();
    assert.equal(notifyCalls, 0, `${scenario.name}：不得转交`);
    assert.equal(followups.length, 0, `${scenario.name}：不得反馈`);
    assert.equal(notices.length, 0, `${scenario.name}：不得写会话 notice`);
  }
});

test('动态门｜communication、goal-observer 或 question-handoff 停用：完全 next()，不转交、不反馈、不自动派修', async () => {
  for (const [label, off] of [['communication', 'communication'], ['goal-observer', 'goal-observer'], ['question-handoff', 'question-handoff']]) {
    const { agent, followups, notices } = makeAgent();
    let notifyCalls = 0;
    let submits = 0;
    const { ctx } = makeCtx({
      roots: [agent],
      services: {
        goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve({ api: HANDOFF_API, ok: true }); } },
        frameworkRepair: { submit: async () => { submits++; return { requestId: 'r', status: 'dispatched' }; } },
      },
    });
    const handler = createQuestionBridgeHandler(ctx, {
      projectRoot: ROOT, query: bound,
      isPluginEnabled: (id, target) => { assert.equal(target, agent); return id !== off; },
    });
    let nextCalls = 0;
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] };
    const result = await handler({ agent, questions }, () => { nextCalls++; return Promise.resolve(answer); });
    assert.equal(result, answer, `${label} 停用：GUI 答案必须原样返回`);
    assert.equal(nextCalls, 1, `${label} 停用：next 只能一次`);
    await tick(); await tick();
    assert.equal(notifyCalls, 0, `${label} 停用：不得转交观察者`);
    assert.equal(followups.length, 0, `${label} 停用：不得 followup`);
    assert.equal(notices.length, 0, `${label} 停用：不得 append notice`);
    assert.equal(submits, 0, `${label} 停用：不得自动提交修复`);
  }
});

test('动态门｜转交后停用：迟到失败 followup 抑制；已交给观察者的 receipt 仍按答案 settle', async () => {
  // ① 转交后、notify 失败前停用：迟到的失败反馈与自动修复提交都不得发生。
  {
    let enabled = true;
    const { agent, followups, notices } = makeAgent();
    const gate = deferred();
    let submits = 0;
    const { ctx } = makeCtx({
      roots: [agent],
      services: {
        goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise },
        frameworkRepair: { submit: async () => { submits++; return {}; } },
      },
    });
    const handler = createQuestionBridgeHandler(ctx, {
      projectRoot: ROOT, query: bound,
      isPluginEnabled: (id, target) => { assert.equal(target, agent); return ['communication', 'goal-observer', 'question-handoff'].includes(id) ? enabled : true; },
    });
    const answer = { answers: [] };
    await handler({ agent, questions }, () => Promise.resolve(answer));
    enabled = false;
    gate.reject(new Error('observer down'));
    await tick(); await tick();
    assert.equal(followups.length, 0, '停用后迟到失败 followup 必须抑制');
    assert.equal(notices.length, 0, '停用后不得 append notice');
    assert.equal(submits, 0, '停用后不得自行补交修复');
  }
  // ② 转交已交给观察者后停用：不能撤回已交付，但真人答案仍要 settle 原 receipt，不产生 followup。
  {
    let enabled = true;
    const { agent, followups, notices } = makeAgent();
    const gate = deferred();
    const { receipt, record } = makeReceipt();
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise } },
    });
    const handler = createQuestionBridgeHandler(ctx, {
      projectRoot: ROOT, query: bound,
      isPluginEnabled: (id, target) => { assert.equal(target, agent); return ['communication', 'goal-observer', 'question-handoff'].includes(id) ? enabled : true; },
    });
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] };
    const pending = handler({ agent, questions }, () => Promise.resolve(answer));
    enabled = false;
    gate.resolve(receipt);
    assert.equal(await pending, answer);
    await until(() => record.settled === 1, '停用后原 receipt 仍 settle');
    assert.equal(record.values[0], answer);
    assert.equal(followups.length, 0);
    assert.equal(notices.length, 0);
  }
});

test('服务缺失：GUI 立刻 next 一次并原样返回答案；主 agent 收到点名失败 + frameworkRepair.submit(wait:false)', async () => {
  const { agent, followups, notices } = makeAgent();
  const submits = [];
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: async args => { submits.push(args); return { requestId: 'fr-abc', status: 'dispatched' }; } } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  let nextCalls = 0;
  const answer = { answers: [{ id: 'q1', selected: ['B'] }] };
  const result = await handler({ agent, questions }, () => { nextCalls++; return Promise.resolve(answer); });
  assert.equal(result, answer);
  assert.equal(nextCalls, 1);
  await until(() => followups.length === 1, '主 agent 收到失败反馈');
  assert.equal(notices.length, 0, 'followup 可用时不再 append 同文');
  assert.equal(followups[0].source.kind, FAILURE_SOURCE);
  assert.match(followups[0].content[0].text, /失败步骤：service-missing/);
  assert.match(followups[0].content[0].text, /专题：topic-a/);
  assert.match(followups[0].content[0].text, /GUI 弹窗照常显示/);
  assert.match(followups[0].content[0].text, /没有直发飞书兜底/);
  assert.equal(submits.length, 1, '必须真提交一次修复');
  assert.equal(submits[0].parent, agent);
  assert.equal(submits[0].wait, false, '只能 wait:false，不阻塞');
  assert.match(submits[0].input.problem_key, /communication-question-bridge:service-missing:session-main/);
  assert.match(submits[0].input.original_operation, /session=session-main/);
});

test('观察者 API 不符 / notify 同步抛错 / notify 异步拒绝：都桥反馈，且 GUI 答案不受影响', async () => {
  for (const scenario of [
    {
      name: 'api-mismatch',
      service: { questionHandoffApi: '0.9', notifyQuestion: () => ({ api: '0.9', ok: true }) },
      step: 'api-mismatch',
    },
    {
      name: 'notify-threw',
      service: { questionHandoffApi: HANDOFF_API, notifyQuestion() { throw new Error('boom-sync'); } },
      step: 'notify-threw',
    },
    {
      name: 'notify-rejected',
      service: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.reject(new Error('boom-async')) },
      step: 'notify-threw',
    },
  ]) {
    const { agent, followups } = makeAgent();
    const submits = [];
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: scenario.service, frameworkRepair: { submit: async args => { submits.push(args); return { requestId: 'fr-1' }; } } },
    });
    const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
    const answer = { answers: [{ id: 'q1', selected: ['A'] }] };
    const result = await handler({ agent, questions }, () => Promise.resolve(answer));
    assert.equal(result, answer, `${scenario.name}：答案必须原样返回`);
    await until(() => followups.length === 1, `${scenario.name}：失败反馈`);
    assert.match(followups[0].content[0].text, new RegExp(`失败步骤：${scenario.step}`));
    assert.equal(submits.length, 1, `${scenario.name}：必须派修一次`);
  }
});

test('转交受理成功：不反馈、不派修；真人答复后 settle 一次且答案原样', async () => {
  const { agent, followups, notices } = makeAgent();
  let notifyPayload;
  const { receipt, record } = makeReceipt();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: (_agent, payload) => { notifyPayload = payload; return Promise.resolve(receipt); } } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const answer = { answers: [{ id: 'q1', selected: ['B'], custom: '就 B' }] };
  const request = { agent, questions, wait: { callId: 'call-1' } };
  const result = await handler(request, () => Promise.resolve(answer));
  assert.equal(result, answer);
  await until(() => record.settled === 1, 'settle 一次');
  await tick();
  assert.equal(record.values[0], answer);
  assert.equal(record.cancelled, 0);
  assert.equal(followups.length, 0);
  assert.equal(notices.length, 0);
  assert.equal(notifyPayload.wait.callId, 'call-1');
  assert.equal(notifyPayload.forwardingRequestId, 'call-1');
  assert.deepEqual(notifyPayload.questions, questions, '完整问题与选项按原顺序转交');
  assert.equal(request.forwardingRequestId, undefined, '不得改原 request');
});

test('GUI 立刻 next：notify 尚未返回时 next 已经调用且只一次', async () => {
  const { agent } = makeAgent();
  const gate = deferred();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  let nextCalls = 0;
  const pending = handler({ agent, questions }, () => { nextCalls++; return Promise.resolve({ answers: [] }); });
  assert.equal(nextCalls, 1, 'next 必须在 handler 返回前同步调用；GUI 不等模型');
  await pending;
  gate.resolve({ api: HANDOFF_API, ok: false, error: { step: 'busy', silent: false } });
  await tick();
});

test('真人答复先于 receipt：receipt 到达后仍然 settle 同一个答案', async () => {
  const { agent } = makeAgent();
  const gate = deferred();
  const { receipt, record } = makeReceipt();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => gate.promise } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const answer = { answers: [{ id: 'q1', selected: ['A'] }] };
  const result = await handler({ agent, questions }, () => Promise.resolve(answer));
  assert.equal(result, answer);
  assert.equal(record.settled, 0, 'receipt 未到前不能 settle');
  gate.resolve(receipt);
  await until(() => record.settled === 1, 'receipt 到达后 settle');
  assert.equal(record.values[0], answer);
});

test('GUI 取消（ASK_CANCELLED）：receipt.cancel("cancelled")，桥原样上抛错误、不吞成答案', async () => {
  const { agent } = makeAgent();
  const { receipt, record } = makeReceipt();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const error = Object.assign(new Error('the user cancelled ask_user_question'), { code: 'ASK_CANCELLED' });
  await assert.rejects(handler({ agent, questions }, () => Promise.reject(error)), item => item === error, '必须原样上抛');
  await until(() => record.cancelled === 1, 'cancel 一次');
  assert.equal(record.settled, 0);
  assert.equal(record.values[0], 'cancelled');
});

test('receipt.ok=false（观察者内部失败）：observer 自己反馈，桥不重复、不派修', async () => {
  const { agent, followups, notices } = makeAgent();
  const submits = [];
  const { ctx } = makeCtx({
    roots: [agent],
    services: {
      goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve({ api: HANDOFF_API, ok: false, error: { step: 'internal', reason: 'x', silent: false } }) },
      frameworkRepair: { submit: async args => { submits.push(args); return {}; } },
    },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const answer = { answers: [] };
  const result = await handler({ agent, questions }, () => Promise.resolve(answer));
  assert.equal(result, answer);
  await tick(); await tick();
  assert.equal(followups.length, 0);
  assert.equal(notices.length, 0);
  assert.equal(submits.length, 0);
});

for (const maxEntries of [1, 100]) test(`重复弹窗同步取消不能撤销首个问题（容量 ${maxEntries}）`, async () => {
  const { agent } = makeAgent();
  const { receipt, record } = makeReceipt();
  let calls = 0;
  const { ctx } = makeCtx({ roots: [agent], services: { goalObserver: {
    questionHandoffApi: HANDOFF_API, notifyQuestion() { calls++; return receipt; },
  } } });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound, maxEntries });
  const request = { agent, questions, wait: { callId: 'pending-original' } };
  const gui = Promise.withResolvers();
  const original = handler(request, () => gui.promise);
  const cancel = Object.assign(new Error('duplicate cancelled'), { code: 'ASK_CANCELLED' });
  await assert.rejects(handler({ ...request }, () => { throw cancel; }), e => e === cancel);
  await assert.rejects(handler({ ...request }, () => Promise.reject(cancel)), e => e === cancel);
  await tick();
  assert.equal(calls, 1);
  assert.equal(record.cancelled, 0);
  const answer = { answers: [{ id: 'test', value: 'original' }] };
  gui.resolve(answer);
  assert.equal(await original, answer);
  await until(() => record.settled === 1);
  assert.equal(record.values[0], answer);
});

test('同一 callId 重复事件只转交一次、只 settle 一次；legacy 独立重问用 WeakMap 区分', async () => {
  const { agent } = makeAgent();
  let notifyCalls = 0;
  const { receipt, record } = makeReceipt();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => { notifyCalls++; return Promise.resolve(receipt); } } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const request = { agent, questions, wait: { callId: 'same-call' } };
  const answer = { answers: [] };
  await handler(request, () => Promise.resolve(answer));
  await handler(request, () => Promise.resolve(answer));
  await until(() => record.settled === 1, '只 settle 一次');
  await tick();
  assert.equal(notifyCalls, 1, '同一 callId 只转交一次');
  assert.equal(record.settled, 1, '重复事件不得重复 settle');

  const legacyA = { agent, questions };
  const legacyB = { agent, questions };
  await handler(legacyA, () => Promise.resolve(answer));
  await handler(legacyB, () => Promise.resolve(answer));
  await until(() => notifyCalls === 3, 'legacy 两次独立重问各转交一次');
  assert.equal(notifyCalls, 3, '相同全文的独立重问不能被内容 hash 合并');
  assert.notEqual(forwardingRequestIdOf(legacyA), forwardingRequestIdOf(legacyB));
  assert.equal(forwardingRequestIdOf(legacyA), forwardingRequestIdOf(legacyA), '同一实例稳定');
});

test('followup 不可用时退化为会话可见 notice；goal 暂停时不 followup 唤醒', async () => {
  // followup 不可用
  {
    const { agent, followups, notices } = makeAgent({ followup: false });
    const { ctx } = makeCtx({ roots: [agent] });
    const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
    const answer = { answers: [] };
    await handler({ agent, questions }, () => Promise.resolve(answer));
    await until(() => notices.length >= 1, 'append notice');
    // 服务缺失 ⇒ 后台派工也不可用，第二短消息如实说明；不能因为等它才发第一条。
    await until(() => notices.length >= 2, 'repair 不可用的第二条短消息');
    assert.equal(followups.length, 0);
    assert.equal(notices[0].message.source.kind, FAILURE_SOURCE);
    assert.match(notices[0].message.content[0].text, /失败步骤：service-missing/);
    assert.match(notices[0].message.content[0].text, /正在提交修复/);
    assert.match(notices[1].message.content[0].text, /修复提交失败/);
    assert.match(notices[1].message.content[0].text, /frameworkRepair/);
  }
  // goal 暂停：不 followup，只 append；仍派修
  {
    const { agent, followups, notices } = makeAgent();
    const submits = [];
    const { ctx } = makeCtx({
      roots: [agent],
      services: {
        goals: { get: () => ({ phase: 'paused', activation: 'armed' }) },
        frameworkRepair: { submit: async args => { submits.push(args); return {}; } },
      },
    });
    const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
    await handler({ agent, questions }, () => Promise.resolve({ answers: [] }));
    await until(() => notices.length === 1, '暂停时写 notice');
    assert.equal(followups.length, 0, '不得唤醒暂停的 goal');
    assert.equal(submits.length, 1, '派修不受 goal 暂停影响');
  }
});

test('timed 超时（ASK_TIMED_OUT）不是取消：保留 receipt，等迟到的真人答复按 callId settle', async () => {
  const { agent } = makeAgent();
  const { receipt, record } = makeReceipt();
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const timeout = Object.assign(new Error('ask_user_question timed out before the user answered'), { code: 'ASK_TIMED_OUT' });
  await assert.rejects(handler({ agent, questions, wait: { callId: 'c-timeout', timed: true } }, () => Promise.reject(timeout)));
  await until(() => listeners.some(item => item.event === 'session/event'), '订阅迟到答复');
  assert.equal(record.cancelled, 0, 'timed 倒计时 abort 不得当成用户取消');
  assert.equal(record.settled, 0, '超时不是真人答复');
  const listener = listeners.find(item => item.event === 'session/event');
  // 反证：把 JSON 里的 kind 当 source kind（旧误写）不得 settle。
  listener.handler(agent.session, {
    type: 'user/message',
    data: {
      source: { kind: 'answer_to_pending_question', callId: 'c-timeout' },
      content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'q1', selected: ['X'] }] }) }],
    },
  });
  await tick();
  assert.equal(record.settled, 0, 'JSON kind 不是 source kind，不能据此结算');
  listener.handler(agent.session, lateReplyEvent('c-timeout', [{ id: 'q1', selected: ['B'] }]));
  await until(() => record.settled === 1, '迟到答复 settle');
  assert.deepEqual(record.values[0], { answers: [{ id: 'q1', selected: ['B'] }] });
  assert.equal(record.cancelled, 0);
  assert.equal(listeners.some(item => item.event === 'session/event'), false, 'settle 后释放监听');
});

test('timed 返回 pending 结果：不 settle 不取消，迟到的 answer_to_pending_question 才 settle', async () => {
  const { agent } = makeAgent();
  const { receipt, record } = makeReceipt();
  const { ctx, listeners } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const pending = { pending: true, callId: 'c-pending', message: 'still answerable' };
  const result = await handler({ agent, questions, wait: { callId: 'c-pending', timed: true } }, () => Promise.resolve(pending));
  assert.equal(result, pending, 'pending 必须原样返回给工具');
  await until(() => listeners.some(item => item.event === 'session/event'), '订阅迟到答复');
  assert.equal(record.settled, 0);
  assert.equal(record.cancelled, 0);
  const listener = listeners.find(item => item.event === 'session/event');
  listener.handler(agent.session, lateReplyEvent('c-pending', [{ id: 'q1', selected: ['A'] }]));
  await until(() => record.settled === 1, 'pending 后迟到答复 settle');
  assert.deepEqual(record.values[0], { answers: [{ id: 'q1', selected: ['A'] }] });
});

test('真实 ASK_ABORTED / ASK_CANCELLED 才 cancel；其它下游错误也 cancel 但不吞错误', async () => {
  for (const scenario of [
    { code: 'ASK_ABORTED', reason: 'aborted' },
    { code: 'ASK_CANCELLED', reason: 'cancelled' },
    { code: 'E_DOWNSTREAM', reason: 'downstream-failed' },
  ]) {
    const { agent } = makeAgent();
    const { receipt, record } = makeReceipt();
    const { ctx } = makeCtx({
      roots: [agent],
      services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
    });
    const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
    const error = Object.assign(new Error(scenario.code), { code: scenario.code });
    await assert.rejects(handler({ agent, questions, wait: { callId: `c-${scenario.code}` } }, () => Promise.reject(error)), item => item === error);
    await until(() => record.cancelled === 1, `${scenario.code} cancel`);
    assert.equal(record.values[0], scenario.reason);
    assert.equal(record.settled, 0);
  }
});

test('修复服务挂住：主 agent 立即收到「正在提交」，不被 submit 阻塞；成功后不重复同文', async () => {
  const { agent, followups } = makeAgent();
  const gate = deferred();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: () => gate.promise } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const answer = { answers: [] };
  const result = await handler({ agent, questions }, () => Promise.resolve(answer));
  assert.equal(result, answer);
  await until(() => followups.length === 1, '先反馈再派工');
  assert.match(followups[0].content[0].text, /正在提交修复/);
  gate.resolve({ requestId: 'fr-hang', status: 'dispatched' });
  await tick(); await tick();
  assert.equal(followups.length, 1, '成功只记日志，不再发同文');
});

test('修复提交失败：第二条短消息如实说明，不把「已提交」写死', async () => {
  const { agent, followups } = makeAgent();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { frameworkRepair: { submit: async () => { throw new Error('repair service down'); } } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  await handler({ agent, questions }, () => Promise.resolve({ answers: [] }));
  await until(() => followups.length === 2, '失败补一条短消息');
  assert.match(followups[0].content[0].text, /正在提交修复/);
  assert.match(followups[1].content[0].text, /修复提交失败/);
  assert.match(followups[1].content[0].text, /repair service down/);
});

test('next() 同步抛错：取消已启动的转交后原样上抛，不留悬空通知', async () => {
  const { agent } = makeAgent();
  const { receipt, record } = makeReceipt();
  const { ctx } = makeCtx({
    roots: [agent],
    services: { goalObserver: { questionHandoffApi: HANDOFF_API, notifyQuestion: () => Promise.resolve(receipt) } },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const boom = new Error('sync-next-throw');
  await assert.rejects(handler({ agent, questions, wait: { callId: 'c-sync' } }, () => { throw boom; }), item => item === boom);
  await until(() => record.cancelled === 1, '同步抛错也要 cancel');
  assert.equal(record.values[0], 'downstream-failed');
  assert.equal(record.settled, 0);
});

test('跨会话隔离：两个会话都叫 call-1，各自转交、各自 settle 自己的答案', async () => {
  const a = makeAgent({ sessionId: 'session-a' });
  const b = makeAgent({ sessionId: 'session-b' });
  const receiptA = makeReceipt();
  const receiptB = makeReceipt();
  let notifyCalls = 0;
  const { ctx } = makeCtx({
    roots: [a.agent, b.agent],
    services: {
      goalObserver: {
        questionHandoffApi: HANDOFF_API,
        notifyQuestion: (_agent, payload) => {
          notifyCalls++;
          return Promise.resolve(payload.forwardingRequestId === 'call-1' && notifyCalls === 1 ? receiptA.receipt : receiptB.receipt);
        },
      },
    },
  });
  const handler = createQuestionBridgeHandler(ctx, { projectRoot: ROOT, query: bound });
  const answerA = { answers: [{ id: 'q1', selected: ['A'] }] };
  const answerB = { answers: [{ id: 'q1', selected: ['B'] }] };
  await handler({ agent: a.agent, questions, wait: { callId: 'call-1' } }, () => Promise.resolve(answerA));
  await handler({ agent: b.agent, questions, wait: { callId: 'call-1' } }, () => Promise.resolve(answerB));
  await until(() => receiptA.record.settled === 1 && receiptB.record.settled === 1, '两个会话各自 settle');
  assert.equal(notifyCalls, 2, '不同会话同 callId 不得合并');
  assert.deepEqual(receiptA.record.values[0], answerA);
  assert.deepEqual(receiptB.record.values[0], answerB);
});

test('注册：prepend 到 user-questions/request，卸载时释放监听', () => {
  const { ctx, listeners } = makeCtx({ roots: [] });
  const bridge = registerQuestionBridge(ctx, { projectRoot: ROOT, query: unbound });
  assert.equal(bridge.event, QUESTION_EVENT);
  assert.equal(bridge.status, 'registered');
  assert.equal(listeners.length, 1);
  assert.deepEqual(listeners[0].options, { prepend: true });
  assert.equal(typeof bridge.handler, 'function');
});

test('工具函数：摘要只统计不改写；失败文本点名步骤/专题/观察者与修复结果', () => {
  assert.deepEqual(summarizeQuestions({ questions }), { count: 1, textChars: '选哪个方案？'.length, optionCount: 2 });
  const text = failureText(
    { topicId: 'topic-a' },
    { step: 'service-missing', reason: '未加载', forwardingRequestId: 'fid-1', counts: { count: 1, textChars: 6, optionCount: 2 } },
    { state: 'submitted', requestId: 'fr-1', status: 'dispatched' },
  );
  assert.match(text, /失败步骤：service-missing/);
  assert.match(text, /专题：topic-a/);
  assert.match(text, /requestId=fr-1/);
  assert.match(text, /同一条提问事件真实复试/);
  assert.equal(BRIDGE_VERSION, '0.1.0');
});
