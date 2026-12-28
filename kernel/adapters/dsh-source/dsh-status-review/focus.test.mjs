// GENERATED-BY: session-<UUID> 的独立实现子会话 (DSH agent, 2026-11-25)
// LAST-EDIT: DSH agent（2026-12-28 +08:00）。新增回归：prior items/pending refs 里记过的历史消息 id 不在本批时，整条只引用它的 decision 不落账（ignored_history 留痕）且不拖垮本批；只引用历史消息不覆盖本批仍报 FOCUS_RESULT_MISSING_MESSAGES；本批+历史混合报 FOCUS_RESULT_HISTORY_MESSAGE；真未知 id 仍报 FOCUS_RESULT_UNKNOWN_MESSAGE。用例取本案真实消息 id 与批次。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29 14:34 +08:00）。关注分流回归：missing 非空优先判 page（页面部分覆盖不能当只缺回复）、missing 空且无 response_quote 记 reply_missing（仍 pending/active，不清账不置 covered）、focusPendingScope 分组、旧 page pending 降级为只缺回复时旧缺口描述同步清空。
// PREVIOUS-LAST-EDIT: session-<UUID> 的独立实现子会话 (DSH agent, 2026-11-25)
// PURPOSE: focus.mjs 的离线回归：不调模型、不碰真实专题，只验证提示、严格解析、稳定合并、cursor/pending、hooks、原子读写与 CAS。
// ORIGIN: focus.mjs 公开接口与主会话给定的用户关注核对契约。
// CUMULATIVE-DELTA: 2026-11-29（关注分流）：新增「页面部分覆盖 vs 只缺回复」两条分流用例、旧 page pending 降级后 missing 同步清空的回归，并把两处 reason 断言从笼统 missing 改为新语义（缺项描述 ⇒ missing；只缺回复 ⇒ reply_missing）。此前：首版。覆盖同需求多消息合并、跨轮补充/纠正替换摘要、无变页面遗漏、covered 来源、逐消息 quote、new/supplement 不能绕过 response、unrelated、clarify 双关注逐项结清、cursor 隔离、重载、损坏、CAS、文件锁并发与大小上限。2026-11-25 补：new/supplement/correct 真实 page+reply 可清旧 pending 并置 covered，缺 reply 不能清，多关注只清对应项；另补同批已记录消息禁止 null 新建/换摘要、page/response quote 实质上下文、单项 refs 10000 不淘汰。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  FOCUS_LIMITS,
  FOCUS_PROMPT_MARKER,
  FOCUS_STATE_DIR,
  focusCheckKey,
  focusPendingScope,
  focusPrompt,
  nextFocusState,
  parseFocusResult,
  readFocusState,
  writeFocusState,
} from './focus.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const topic = 'focus-test';

function tempRoot(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'dsh-focus-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function makeInput(overrides = {}) {
  const statusText = overrides.statusText ?? '# 现状\n\n1.1 用户当前关注与相关原话\n- 暂无。\n';
  const replyText = overrides.replyText ?? '收到，我先按目前的理解处理。';
  return {
    topic: overrides.topic ?? topic,
    generation: overrides.generation ?? 'g1',
    parentSession: overrides.parentSession ?? 'session-1',
    messages: overrides.messages ?? [{ id: 'm1', text: '请把实验写清楚，不要只给一个分数。' }],
    status: {
      text: statusText,
      sha256: overrides.statusSha ?? sha(statusText),
      path: overrides.statusPath ?? 'AutoDL实验/实验分析/topics/focus-test/STATUS.md',
    },
    reply: {
      text: replyText,
      sha256: overrides.replySha ?? sha(replyText),
    },
    prior: overrides.prior ?? { items: [], pending: [], cursors: {}, hooks: {} },
    batchId: overrides.batchId ?? 'batch-1',
    now: overrides.now ?? '2026-11-25T00:00:00.000Z',
  };
}

function makeResult(input, decisions) {
  return {
    batch_id: input.batchId,
    status_sha256: input.status.sha256,
    reply_sha256: input.reply.sha256,
    decisions,
  };
}

function decision(input, messageIds, options = {}) {
  const messages = input.messages.filter(message => messageIds.includes(message.id));
  return {
    message_ids: messageIds,
    kind: options.kind ?? 'new',
    item_id: options.item_id ?? null,
    summary: options.summary ?? '关注摘要',
    quotes: options.quotes ?? messages.map(message => ({ message_id: message.id, quote: message.text })),
    page_quote: options.page_quote ?? null,
    response_quote: options.response_quote ?? null,
    missing: options.missing ?? '',
  };
}

function priorFrom(state) {
  return {
    items: structuredClone(state.items),
    pending: structuredClone(state.pending),
    cursors: structuredClone(state.cursors),
    hooks: structuredClone(state.hooks),
  };
}

function cursorOf(state, session = 'session-1', generation = 'g1') {
  return state.cursors[`${session}::${generation}`];
}

test('focusPrompt 含本批消息、页面/回复原文、prior id 与同批复核/不回溯要求', () => {
  const input = makeInput({
    messages: [
      { id: 'm1', text: '请把实验写清楚。', at: '2026-11-25T10:00:00Z' },
      { id: 'm2', text: '不要只给分数。' },
    ],
    statusText: '# 现状\n\n页面里还没有这条关注。\n',
    replyText: '收到，我会补上。',
  });
  const prior = makeInput({
    messages: [{ id: 'm0', text: '旧关注。' }],
  });
  const priorState = nextFocusState(null, prior, makeResult(prior, [
    decision(prior, ['m0'], { summary: '旧关注摘要' }),
  ]));
  input.prior = priorFrom(priorState);
  const prompt = focusPrompt(input);
  assert.match(prompt, /m1/);
  assert.match(prompt, /m2/);
  assert.match(prompt, /页面里还没有这条关注/);
  assert.match(prompt, /收到，我会补上/);
  // 页面/回复/消息只在末尾输入 JSON 出现一次，不在前面重复整份。
  assert.equal(prompt.split('页面里还没有这条关注').length - 1, 1);
  assert.equal(prompt.split('收到，我会补上。').length - 1, 1);
  assert.match(prompt, /同批复核/);
  assert.match(prompt, /不要回溯其它历史消息/);
  assert.match(prompt, /首次挂载也只处理本批/);
  assert.match(prompt, /page_quote/);
  assert.match(prompt, /response_quote/);
  assert.match(prompt, /item_id 必须是 null/);
  assert.match(prompt, /静默/);
  assert.match(prompt, new RegExp(priorState.items[0].id));
  const marker = FOCUS_PROMPT_MARKER;
  const at = prompt.lastIndexOf(marker);
  assert.ok(at >= 0);
  const split = prompt.split(`${marker}\n`);
  assert.equal(split.length, 2);
  const embedded = JSON.parse(split[1]);
  assert.equal(embedded.batchId, 'batch-1');
  assert.deepEqual(embedded.messages.map(message => message.id), ['m1', 'm2']);
  assert.equal(embedded.status.text, '# 现状\n\n页面里还没有这条关注。\n');
  assert.equal(embedded.reply.text, '收到，我会补上。');
  assert.equal(embedded.prior.items[0].id, priorState.items[0].id);
  assert.equal(prompt.slice(at + marker.length).trimEnd().slice(-1), '}');
});

test('同需求 3 条消息合并成一个稳定 item，cursor 记本批最后一条', async t => {
  const root = tempRoot(t);
  const input = makeInput({
    messages: [
      { id: 'm1', text: '请把实验写清楚。' },
      { id: 'm2', text: '不要只给一个分数。' },
      { id: 'm3', text: '失败原因也要写。' },
    ],
    statusText: '# 现状\n\n1.1 用户当前关注与相关原话\n- 暂无。\n',
    replyText: '收到，我会按这个要求改。',
  });
  const parsed = parseFocusResult(JSON.stringify(makeResult(input, [
    decision(input, ['m1', 'm2', 'm3'], { summary: '写清实验、分数与失败原因' }),
  ])), input);
  assert.equal(parsed.decisions.length, 1);
  const previous = await readFocusState(root, topic);
  const state = nextFocusState(previous, input, parsed);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].refs.length, 3);
  assert.equal(state.pending.length, 1);
  assert.equal(state.pending[0].reason, 'page_quote_missing');
  assert.equal(state.pending[0].item_id, state.items[0].id);
  const cursor = cursorOf(state);
  assert.equal(cursor.lastCheckedMessageId, 'm3');
  assert.deepEqual(cursor.lastBatchMessageIds, ['m1', 'm2', 'm3']);
  assert.deepEqual(cursor.pendingIds, [state.pending[0].id]);
  const again = nextFocusState(previous, input, parsed);
  assert.equal(again.items[0].id, state.items[0].id);
  assert.equal(again.pending[0].id, state.pending[0].id);
});

test('跨轮 supplement/correct 保留原 refs 与稳定 item id，不删除其它 items', () => {
  const round1Input = makeInput({
    messages: [{ id: 'm1', text: '关注A要写失败原因。' }],
    statusText: '# 页面\n\n关注A还没有写入。\n',
    replyText: '收到。',
    batchId: 'b1',
  });
  const round1Result = makeResult(round1Input, [
    decision(round1Input, ['m1'], { summary: '关注A：写失败原因' }),
  ]);
  const round1 = nextFocusState(null, round1Input, round1Result);
  const itemId = round1.items[0].id;
  const otherItem = {
    id: 'fi_other',
    summary: '其它关注',
    kind: 'new',
    status: 'active',
    refs: [{ message_id: 'm0', quote: '其它关注', session: 'session-1', at: null, batch_id: 'b0' }],
    created_at: '',
    updated_at: '',
  };
  const withOther = { ...round1, items: [...round1.items, otherItem] };
  delete withOther.digest;
  const round2Input = makeInput({
    messages: [{ id: 'm2', text: '补充：还要写下一步。' }],
    prior: priorFrom(withOther),
    statusText: '# 页面\n\n关注A还没有写入。\n',
    replyText: '收到。',
    batchId: 'b2',
  });
  const round2Result = makeResult(round2Input, [
    decision(round2Input, ['m2'], { kind: 'supplement', item_id: itemId, summary: '关注A：写失败原因并写下一步' }),
  ]);
  const round2 = nextFocusState(withOther, round2Input, round2Result);
  const merged = round2.items.find(item => item.id === itemId);
  assert.equal(merged.id, itemId);
  assert.equal(merged.refs.length, 2);
  // 补充用模型整合后的摘要替换，不做字符串拼接；旧 refs 保留。
  assert.equal(merged.summary, '关注A：写失败原因并写下一步');
  assert(round2.items.some(item => item.id === 'fi_other'));

  const round3Input = makeInput({
    messages: [{ id: 'm3', text: '更正：不是下一步，是解释边界。' }],
    prior: priorFrom(round2),
    statusText: '# 页面\n\n关注A还没有写入。\n',
    replyText: '收到。',
    batchId: 'b3',
  });
  const round3Result = makeResult(round3Input, [
    decision(round3Input, ['m3'], { kind: 'correct', item_id: itemId, summary: '关注A：写解释边界' }),
  ]);
  const round3 = nextFocusState(round2, round3Input, round3Result);
  const corrected = round3.items.find(item => item.id === itemId);
  assert.equal(corrected.id, itemId);
  assert.deepEqual(corrected.refs.map(ref => ref.message_id), ['m1', 'm2', 'm3']);
  assert.equal(corrected.refs[0].quote, '关注A要写失败原因。');
  // 纠正替换旧错误摘要，但旧 refs 仍在。
  assert.equal(corrected.summary, '关注A：写解释边界');
  assert(round3.items.some(item => item.id === 'fi_other'));
});

test('页面完全没变仍能因新消息发现遗漏', () => {
  const page = '# 页面\n\n1.1 用户当前关注与相关原话\n- 只记录了关注A。\n';
  const reply = '收到。';
  const round1Input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }], statusText: page, replyText: reply });
  const round1 = nextFocusState(null, round1Input, makeResult(round1Input, [
    decision(round1Input, ['m1'], { summary: '关注A' }),
  ]));
  const round2Input = makeInput({
    messages: [{ id: 'm2', text: '还有关注B：要写样本量。' }],
    prior: priorFrom(round1),
    statusText: page,
    replyText: reply,
    batchId: 'b2',
  });
  const round2 = nextFocusState(round1, round2Input, makeResult(round2Input, [
    decision(round2Input, ['m2'], { summary: '关注B：写样本量' }),
  ]));
  assert.equal(round2Input.status.sha256, round1Input.status.sha256);
  assert.equal(round2.items.length, 2);
  assert.equal(round2.pending.length, 2);
  assert.equal(cursorOf(round2).lastCheckedMessageId, 'm2');
});

test('covered 必须引用真实 page_quote 与 response_quote，并自动建 item', () => {
  const input = makeInput({
    messages: [{ id: 'm1', text: '关注A要写进页面。' }],
    statusText: '# 页面\n\n关注A已经写入第1节。\n',
    replyText: '已经按关注A修正页面。',
  });
  const result = makeResult(input, [
    decision(input, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '页面已覆盖关注A，回复也说明已修正',
      page_quote: '关注A已经写入第1节',
      response_quote: '已经按关注A修正页面',
      missing: '',
    }),
  ]);
  const state = nextFocusState(null, input, result);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].status, 'covered');
  assert.equal(state.pending.length, 0);
  assert.match(state.items[0].id, /^fi_/);
  assert.equal(cursorOf(state).pendingIds.length, 0);

  const missingInput = makeInput({
    messages: [{ id: 'm1', text: '关注A要写进页面。' }],
    statusText: '# 页面\n\n关注A已经写入第1节。\n',
    replyText: '好的。',
  });
  const missingState = nextFocusState(null, missingInput, makeResult(missingInput, [
    decision(missingInput, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '页面已覆盖但回复没有解释下一步',
      page_quote: '关注A已经写入第1节',
      response_quote: null,
      missing: '回复没有解释下一步。',
    }),
  ]));
  assert.equal(missingState.items[0].status, 'active');
  assert.equal(missingState.pending.length, 1);
  // 页面有引用但 missing 写了缺口 ⇒ 页面/综合缺项（不能当成只缺回复）。
  assert.equal(missingState.pending[0].reason, 'missing');
  assert.equal(focusPendingScope(missingState.pending[0]), 'page');
  assert.match(missingState.pending[0].missing, /下一步/);
});

test('关注分流：页面部分覆盖不能当只缺回复；只有页面无缺项且回复没回应才算 reply', () => {
  // 页面只提了省时、没记停止条件：page_quote 能摘到半句，但 missing 明确写了还缺什么 ⇒ 页面缺项。
  const partialInput = makeInput({
    messages: [{ id: 'm1', text: '每道题要记耗时，还要写停止条件。' }],
    statusText: '# 页面\n\n1.1 记录：已经写了逐题耗时这一列。\n',
    replyText: '耗时已记。',
  });
  const partial = nextFocusState(null, partialInput, makeResult(partialInput, [
    decision(partialInput, ['m1'], {
      kind: 'new',
      summary: '写逐题耗时与停止条件',
      page_quote: '已经写了逐题耗时这一列',
      response_quote: null,
      missing: '页面只提了省时，没记停止条件。',
    }),
  ]));
  assert.equal(partial.pending.length, 1);
  assert.equal(partial.pending[0].reason, 'missing');
  assert.equal(focusPendingScope(partial.pending[0]), 'page', '页面缺项不能只提示补回复');
  assert.equal(partial.items[0].status, 'active');

  // 页面无缺项（missing 为空）、只是回复没回应 ⇒ reply_missing，且仍保持 pending。
  const replyInput = makeInput({
    messages: [{ id: 'm1', text: '汇报时要说明失败题也算耗时。' }],
    statusText: '# 页面\n\n1.1 记录：汇报里要说明失败题也算耗时。\n',
    replyText: '收到。',
  });
  const reply = nextFocusState(null, replyInput, makeResult(replyInput, [
    decision(replyInput, ['m1'], {
      kind: 'new',
      summary: '失败题也算耗时',
      page_quote: '汇报里要说明失败题也算耗时',
      response_quote: null,
      missing: '',
    }),
  ]));
  assert.equal(reply.pending.length, 1);
  assert.equal(reply.pending[0].reason, 'reply_missing');
  assert.equal(focusPendingScope(reply.pending[0]), 'reply');
  assert.equal(reply.items[0].status, 'active', '没有真实回复不能置 covered');
});

test('旧页面缺项 pending 降级为只缺回复时，旧缺口描述必须同步清空（仍保持 pending/active）', () => {
  const round1 = makeInput({
    messages: [{ id: 'm1', text: '要写停止条件。' }],
    statusText: '# 页面\n\n1.1 只提了省时。\n',
    replyText: '收到。',
    batchId: 'b1',
  });
  const first = nextFocusState(null, round1, makeResult(round1, [
    decision(round1, ['m1'], { summary: '写停止条件', page_quote: null, missing: '页面没记停止条件。' }),
  ]));
  assert.equal(first.pending.length, 1);
  assert.equal(first.pending[0].reason, 'missing');
  assert.match(first.pending[0].missing, /停止条件/);
  const itemId = first.items[0].id;
  // 第二轮：页面已有逐字来源、模型明确 missing 为空、只是回复没回应 ⇒ 降级为只缺回复。
  const round2 = makeInput({
    messages: [{ id: 'm1', text: '要写停止条件。' }],
    prior: { items: first.items.map(item => ({ id: item.id, summary: item.summary, kind: item.kind, status: item.status, refs: item.refs })), pending: first.pending },
    statusText: '# 页面\n\n1.1 已写停止条件：连续两轮无提升就停。\n',
    replyText: '收到。',
    batchId: 'b2',
  });
  const second = nextFocusState(first, round2, makeResult(round2, [
    decision(round2, ['m1'], {
      kind: 'supplement', item_id: itemId, summary: '写停止条件',
      page_quote: '已写停止条件：连续两轮无提升就停', response_quote: null, missing: '',
    }),
  ]));
  assert.equal(second.pending.length, 1, '只缺回复仍要保持 pending');
  assert.equal(second.pending[0].reason, 'reply_missing');
  assert.equal(second.pending[0].missing, '', '本轮页面无缺项时不能继续挂着上一轮的缺页描述');
  assert.equal(second.items.find(item => item.id === itemId).status, 'active', '没有真实回复不能置 covered');
});

test('空/未知 id、伪造 quote、缺消息覆盖与模型 malformed 全部拒绝', () => {
  const input = makeInput({
    messages: [
      { id: 'm1', text: '关注A要写清楚。' },
      { id: 'm2', text: '关注B要写样本量。' },
    ],
    statusText: '# 页面\n\n关注A已经写入页面。\n',
    replyText: '已回应关注A。',
  });
  const base = makeResult(input, [decision(input, ['m1', 'm2'], { summary: '两项关注' })]);
  const clone = value => structuredClone(value);
  const expectCode = (fn, code) => assert.throws(fn, error => error?.code === code);

  expectCode(() => parseFocusResult('', input), 'FOCUS_RESULT_MALFORMED');
  expectCode(() => parseFocusResult('```json\n' + JSON.stringify(base) + '\n```', input), 'FOCUS_RESULT_MALFORMED');
  expectCode(() => parseFocusResult('not json', input), 'FOCUS_RESULT_MALFORMED');
  expectCode(() => parseFocusResult(JSON.stringify({ ...base, decisions: [] }), input), 'FOCUS_RESULT_SCHEMA');
  {
    const bad = clone(base);
    bad.decisions[0].message_ids = ['m1', 'missing'];
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_UNKNOWN_MESSAGE');
  }
  {
    const bad = clone(base);
    bad.decisions[0].message_ids = ['m1'];
    bad.decisions[0].quotes = [{ message_id: 'm1', quote: '关注A要写清楚。' }];
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_MISSING_MESSAGES');
  }
  {
    const bad = clone(base);
    bad.decisions[0].quotes[0].quote = '这句话不在消息里';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_QUOTE_NOT_FOUND');
  }
  {
    const bad = clone(base);
    bad.decisions[0].quotes = [];
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_QUOTES_REQUIRED');
  }
  {
    const bad = clone(base);
    bad.decisions[0].message_ids = ['m1', 'm2'];
    bad.decisions[0].quotes = [{ message_id: 'm1', quote: '关注A要写清楚。' }];
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_QUOTE_MISSING_FOR_MESSAGE');
  }
  {
    const bad = clone(base);
    bad.decisions[0].item_id = 'fi_model_created';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_NEW_HAS_ITEM_ID');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'supplement';
    bad.decisions[0].item_id = null;
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_ITEM_REQUIRED');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'supplement';
    bad.decisions[0].item_id = 'fi_unknown';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_UNKNOWN_ITEM');
  }
  {
    const bad = clone(base);
    bad.batch_id = 'other-batch';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_STALE_BATCH');
  }
  {
    const bad = clone(base);
    bad.status_sha256 = '0'.repeat(64);
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_STALE_STATUS');
  }
  {
    const bad = clone(base);
    bad.reply_sha256 = '0'.repeat(64);
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_STALE_REPLY');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'covered';
    bad.decisions[0].page_quote = null;
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_PAGE_QUOTE_REQUIRED');
  }
  {
    // 2026-11-29：页面有逐字来源、missing 空、回复空 ⇒ 「只缺回复」可以解析，
    // 但必须记 reply_missing 继续 pending、不能置 covered（不能拿它绕过「回复必须真回应」）。
    const replyOnly = clone(base);
    replyOnly.decisions[0].kind = 'covered';
    replyOnly.decisions[0].page_quote = '关注A已经写入页面';
    replyOnly.decisions[0].response_quote = null;
    replyOnly.decisions[0].missing = '';
    assert.equal(parseFocusResult(JSON.stringify(replyOnly), input).decisions[0].kind, 'covered');
    const replyOnlyState = nextFocusState(null, input, replyOnly);
    assert.equal(replyOnlyState.pending.length, 1);
    assert.equal(replyOnlyState.pending[0].reason, 'reply_missing');
    assert.equal(replyOnlyState.items[0].status, 'active', '没有真实回复不能置 covered');
  }
  {
    // 换 kind=new 也一样：只缺回复仍按 reply_missing 记账，不结清。
    const bad = clone(base);
    bad.decisions[0].kind = 'new';
    bad.decisions[0].page_quote = '关注A已经写入页面';
    bad.decisions[0].response_quote = null;
    bad.decisions[0].missing = '';
    const badState = nextFocusState(null, input, bad);
    assert.equal(badState.pending.length, 1);
    assert.equal(badState.pending[0].reason, 'reply_missing');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'covered';
    bad.decisions[0].page_quote = '页面上没有这句';
    bad.decisions[0].response_quote = '已回应关注A。';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_QUOTE_NOT_FOUND');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'covered';
    bad.decisions[0].page_quote = '关注A已经写入页面';
    bad.decisions[0].response_quote = '回复里没有这句';
    bad.decisions[0].missing = '回复没有回应。';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_QUOTE_NOT_FOUND');
  }
  {
    const bad = clone(base);
    bad.decisions[0].kind = 'unrelated';
    bad.decisions[0].item_id = 'fi_other';
    expectCode(() => parseFocusResult(JSON.stringify(bad), input), 'FOCUS_RESULT_ITEM_REQUIRED');
  }
});

test('page/response quote 需实质上下文；短来源全文可用，human quote 单字仍合法', () => {
  const longPage = '# 页面\n\n关注A已经写入第一节，并且补充了失败原因和下一步。\n';
  const longReply = '我已经回应关注A，并说明了失败原因和下一步。\n';
  const input = makeInput({
    messages: [{ id: 'm1', text: '关注A要写清楚。' }],
    statusText: longPage,
    replyText: longReply,
  });
  const purePunctuation = makeResult(input, [
    decision(input, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '纯标点不算覆盖',
      page_quote: '。',
      response_quote: '。',
      missing: '',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(purePunctuation), input),
    error => error?.code === 'FOCUS_QUOTE_CONTEXT',
  );
  const singleChar = makeResult(input, [
    decision(input, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '长来源单字不够上下文',
      page_quote: '关',
      response_quote: '我已经回应关注A',
      missing: '',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(singleChar), input),
    error => error?.code === 'FOCUS_QUOTE_CONTEXT',
  );
  const shortResponse = makeResult(input, [
    decision(input, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '回复纯标点不算回应',
      page_quote: '关注A已经写入第一节',
      response_quote: '。',
      missing: '',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(shortResponse), input),
    error => error?.code === 'FOCUS_QUOTE_CONTEXT',
  );

  // 原来源本身很短：允许引用完整短来源。
  const shortInput = makeInput({
    messages: [{ id: 'm1', text: '好' }],
    statusText: '好。',
    replyText: '行。',
  });
  const shortState = nextFocusState(null, shortInput, makeResult(shortInput, [
    decision(shortInput, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '短来源全文可用',
      page_quote: '好。',
      response_quote: '行。',
      missing: '',
    }),
  ]));
  assert.equal(shortState.items.length, 1);
  assert.equal(shortState.items[0].status, 'covered');
  assert.equal(shortState.pending.length, 0);

  // human quote 不加强制长度：'1' 是合法原话。
  const humanInput = makeInput({
    messages: [{ id: 'h1', text: '1' }],
    statusText: longPage,
    replyText: longReply,
  });
  const parsedHuman = parseFocusResult(JSON.stringify(makeResult(humanInput, [
    decision(humanInput, ['h1'], { kind: 'new', summary: '用户原话只有一个字符' }),
  ])), humanInput);
  assert.equal(parsedHuman.decisions[0].quotes[0].quote, '1');
});

test('unrelated 不写 item、不建 pending，但 cursor 推进', () => {
  const round1Input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const round1 = nextFocusState(null, round1Input, makeResult(round1Input, [
    decision(round1Input, ['m1'], { summary: '关注A' }),
  ]));
  const round2Input = makeInput({
    messages: [{ id: 'm2', text: '这条是闲聊，与专题无关。' }],
    prior: priorFrom(round1),
    batchId: 'b2',
  });
  const round2 = nextFocusState(round1, round2Input, makeResult(round2Input, [
    decision(round2Input, ['m2'], { kind: 'unrelated', item_id: null, summary: '与专题无关，不触发写页' }),
  ]));
  assert.equal(round2.items.length, round1.items.length);
  assert.equal(round2.pending.length, round1.pending.length);
  assert.equal(cursorOf(round2).lastCheckedMessageId, 'm2');
  assert(!round2.items.some(item => item.refs.some(ref => ref.message_id === 'm2')));
});

test('clarify 保持 pending，后续真实 covered 才结清', () => {
  const input = makeInput({
    messages: [{ id: 'm1', text: '要不要现在就开始下一轮？' }],
    statusText: '# 页面\n\n没有相关记录。\n',
    replyText: '需要你确认。',
  });
  const clarify = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { kind: 'clarify', item_id: null, summary: '是否需要开始下一轮，待确认' }),
  ]));
  // clarify(null) 也建稳定 item，pending 通过明确 item_id 记账；仍保持 pending，不算授权。
  assert.equal(clarify.items.length, 1);
  assert.equal(clarify.pending.length, 1);
  assert.equal(clarify.pending[0].reason, 'clarify');
  assert.equal(clarify.pending[0].item_id, clarify.items[0].id);
  assert.deepEqual(cursorOf(clarify).pendingIds, [clarify.pending[0].id]);

  const coveredInput = makeInput({
    messages: [{ id: 'm1', text: '要不要现在就开始下一轮？' }],
    prior: priorFrom(clarify),
    statusText: '# 页面\n\n已确认暂不开始下一轮。\n',
    replyText: '已确认暂不开始下一轮。',
    batchId: 'b2',
  });
  const covered = nextFocusState(clarify, coveredInput, makeResult(coveredInput, [
    decision(coveredInput, ['m1'], {
      kind: 'covered',
      item_id: clarify.items[0].id,
      summary: '已确认暂不开始下一轮',
      page_quote: '已确认暂不开始下一轮',
      response_quote: '已确认暂不开始下一轮',
    }),
  ]));
  assert.equal(covered.pending.length, 0);
  assert.equal(covered.items.length, 1);
  assert.equal(covered.items[0].status, 'covered');
  assert.equal(cursorOf(covered).pendingIds.length, 0);
});

test('同一条消息两个 clarify 各建稳定 item，逐个 covered 只清对应项', () => {
  const text = '要不要现在开始下一轮？另外样本量用多少？';
  const input = makeInput({
    messages: [{ id: 'm1', text }],
    statusText: '# 页面\n\n没有相关记录。\n',
    replyText: '需要你确认。',
    batchId: 'b1',
  });
  const clarify = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { kind: 'clarify', item_id: null, summary: '是否现在开始下一轮，待确认' }),
    decision(input, ['m1'], { kind: 'clarify', item_id: null, summary: '样本量用多少，待确认' }),
  ]));
  assert.equal(clarify.items.length, 2);
  assert.equal(clarify.pending.length, 2);
  const itemA = clarify.items.find(item => item.summary.includes('开始下一轮'));
  const itemB = clarify.items.find(item => item.summary.includes('样本量'));
  assert(itemA && itemB);
  assert.notEqual(itemA.id, itemB.id);
  assert.notEqual(clarify.pending[0].id, clarify.pending[1].id);

  const coveredAInput = makeInput({
    messages: [{ id: 'm1', text }],
    prior: priorFrom(clarify),
    statusText: '# 页面\n\n已确认现在不开始下一轮。\n',
    replyText: '已确认现在不开始下一轮。',
    batchId: 'b2',
  });
  const coveredA = nextFocusState(clarify, coveredAInput, makeResult(coveredAInput, [
    decision(coveredAInput, ['m1'], {
      kind: 'covered',
      item_id: itemA.id,
      summary: '是否现在开始下一轮：已确认暂不开始',
      page_quote: '已确认现在不开始下一轮',
      response_quote: '已确认现在不开始下一轮',
    }),
  ]));
  assert.equal(coveredA.pending.length, 1);
  assert.equal(coveredA.pending[0].item_id, itemB.id);
  assert.equal(coveredA.items.find(item => item.id === itemA.id).status, 'covered');
  assert.equal(coveredA.items.find(item => item.id === itemB.id).status, 'active');

  const coveredBInput = makeInput({
    messages: [{ id: 'm1', text }],
    prior: priorFrom(coveredA),
    statusText: '样本量按 22 题。\n',
    replyText: '样本量按 22 题。',
    batchId: 'b3',
  });
  const coveredB = nextFocusState(coveredA, coveredBInput, makeResult(coveredBInput, [
    decision(coveredBInput, ['m1'], {
      kind: 'covered',
      item_id: itemB.id,
      summary: '样本量：按 22 题',
      page_quote: '样本量按 22 题',
      response_quote: '样本量按 22 题',
    }),
  ]));
  assert.equal(coveredB.pending.length, 0);
  assert.equal(coveredB.items.find(item => item.id === itemA.id).status, 'covered');
  assert.equal(coveredB.items.find(item => item.id === itemB.id).status, 'covered');
});

test('supplement/correct 页面与回复都齐全时清旧 pending，缺回复或多关注不误清', () => {
  const text = '关注A要写失败原因，关注B要写样本量。';
  const input = makeInput({
    messages: [{ id: 'm1', text }],
    statusText: '# 页面\n\n暂无。\n',
    replyText: '收到。',
    batchId: 'b1',
  });
  const initial = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { kind: 'new', item_id: null, summary: '关注A：写失败原因' }),
    decision(input, ['m1'], { kind: 'new', item_id: null, summary: '关注B：写样本量' }),
  ]));
  const itemA = initial.items.find(item => item.summary.includes('关注A'));
  const itemB = initial.items.find(item => item.summary.includes('关注B'));
  assert(itemA && itemB);
  assert.equal(initial.pending.length, 2);

  const supplementInput = makeInput({
    messages: [{ id: 'm1', text }],
    prior: priorFrom(initial),
    statusText: '# 页面\n\n关注A已写失败原因。\n',
    replyText: '已回应关注A。',
    batchId: 'b2',
  });
  const supplement = nextFocusState(initial, supplementInput, makeResult(supplementInput, [
    decision(supplementInput, ['m1'], {
      kind: 'supplement',
      item_id: itemA.id,
      summary: '关注A：已写失败原因',
      page_quote: '关注A已写失败原因',
      response_quote: '已回应关注A',
      missing: '',
    }),
  ]));
  // supplement 已真实写页且回复回应，按明确 item_id 只清 A；B 的 pending 保留。
  assert.equal(supplement.pending.length, 1);
  assert.equal(supplement.pending[0].item_id, itemB.id);
  assert.equal(supplement.items.find(item => item.id === itemA.id).status, 'covered');
  assert.equal(supplement.items.find(item => item.id === itemB.id).status, 'active');

  const missingReplyInput = makeInput({
    messages: [{ id: 'm1', text }],
    prior: priorFrom(supplement),
    statusText: '# 页面\n\n关注B已写样本量。\n',
    replyText: '收到。',
    batchId: 'b3',
  });
  const missingReply = nextFocusState(supplement, missingReplyInput, makeResult(missingReplyInput, [
    decision(missingReplyInput, ['m1'], {
      kind: 'correct',
      item_id: itemB.id,
      summary: '关注B：已写样本量',
      page_quote: '关注B已写样本量',
      response_quote: null,
      missing: '回复未回应关注B。',
    }),
  ]));
  assert.equal(missingReply.pending.length, 1);
  assert.equal(missingReply.pending[0].item_id, itemB.id);
  // missing 非空 = 页面或综合还有缺项（页面里恰好有半句引用不等于覆盖完整）⇒ 归 page 一侧。
  assert.equal(missingReply.pending[0].reason, 'missing');
  assert.equal(focusPendingScope(missingReply.pending[0]), 'page');
  assert.equal(missingReply.items.find(item => item.id === itemB.id).status, 'active');

  // 页面有逐字来源、missing 为空、回复空 ⇒ 「只缺回复」：记 reply_missing 并继续 pending，不能拿来清账。
  const replyOnlyPending = nextFocusState(supplement, missingReplyInput, makeResult(missingReplyInput, [
    decision(missingReplyInput, ['m1'], {
      kind: 'correct',
      item_id: itemB.id,
      summary: '关注B：页面已写，本轮回复没回应',
      page_quote: '关注B已写样本量',
      response_quote: null,
      missing: '',
    }),
  ]));
  assert.equal(replyOnlyPending.pending.length, 1, '只缺回复也必须保持 pending，不能静默结清');
  assert.equal(replyOnlyPending.pending[0].item_id, itemB.id);
  assert.equal(replyOnlyPending.pending[0].reason, 'reply_missing');
  assert.equal(focusPendingScope(replyOnlyPending.pending[0]), 'reply');
  assert.equal(replyOnlyPending.items.find(item => item.id === itemB.id).status, 'active', '没有真实回复就不能置 covered');

  const fullReplyInput = makeInput({
    messages: [{ id: 'm1', text }],
    prior: priorFrom(missingReply),
    statusText: '# 页面\n\n关注B已写样本量。\n',
    replyText: '已回应关注B。',
    batchId: 'b4',
  });
  const fullReply = nextFocusState(missingReply, fullReplyInput, makeResult(fullReplyInput, [
    decision(fullReplyInput, ['m1'], {
      kind: 'correct',
      item_id: itemB.id,
      summary: '关注B：已写样本量并回应',
      page_quote: '关注B已写样本量',
      response_quote: '已回应关注B',
      missing: '',
    }),
  ]));
  assert.equal(fullReply.pending.length, 0);
  assert.equal(fullReply.items.find(item => item.id === itemA.id).status, 'covered');
  assert.equal(fullReply.items.find(item => item.id === itemB.id).status, 'covered');
});

test('new 已真实写页且回复回应时也置 covered，不因 kind 不同标 active', () => {
  const input = makeInput({
    messages: [{ id: 'm1', text: '关注A要写失败原因。' }],
    statusText: '# 页面\n\n关注A已写失败原因。\n',
    replyText: '已回应关注A。',
  });
  const state = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], {
      kind: 'new',
      item_id: null,
      summary: '关注A：写失败原因',
      page_quote: '关注A已写失败原因',
      response_quote: '已回应关注A',
      missing: '',
    }),
  ]));
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].status, 'covered');
  assert.equal(state.pending.length, 0);
});

test('cursor 按 parentSession/generation 隔离，旧 pending 不静默删除', () => {
  const gen1Input = makeInput({
    generation: 'g1',
    parentSession: 'session-1',
    messages: [{ id: 'm1', text: '关注A要写清楚。' }],
  });
  const gen1 = nextFocusState(null, gen1Input, makeResult(gen1Input, [
    decision(gen1Input, ['m1'], { summary: '关注A' }),
  ]));
  const gen1Pending = gen1.pending[0].id;
  const gen2Input = makeInput({
    generation: 'g2',
    parentSession: 'session-1',
    messages: [{ id: 'm2', text: '关注B要写样本量。' }],
    prior: priorFrom(gen1),
    batchId: 'b2',
  });
  const gen2 = nextFocusState(gen1, gen2Input, makeResult(gen2Input, [
    decision(gen2Input, ['m2'], { summary: '关注B' }),
  ]));
  assert.equal(cursorOf(gen2, 'session-1', 'g1').lastCheckedMessageId, 'm1');
  assert.equal(cursorOf(gen2, 'session-1', 'g2').lastCheckedMessageId, 'm2');
  assert.notDeepEqual(cursorOf(gen2, 'session-1', 'g1').lastBatchMessageIds, cursorOf(gen2, 'session-1', 'g2').lastBatchMessageIds);
  assert(gen2.pending.some(entry => entry.id === gen1Pending));
  assert(gen2.pending.some(entry => entry.cursor === 'session-1::g1'));
  assert(gen2.pending.some(entry => entry.cursor === 'session-1::g2'));
  assert(cursorOf(gen2, 'session-1', 'g1').pendingIds.includes(gen1Pending));

  const otherParentInput = makeInput({
    generation: 'g1',
    parentSession: 'session-2',
    messages: [{ id: 'm3', text: '关注C要写证据。' }],
    prior: priorFrom(gen2),
    batchId: 'b3',
  });
  const otherParent = nextFocusState(gen2, otherParentInput, makeResult(otherParentInput, [
    decision(otherParentInput, ['m3'], { summary: '关注C' }),
  ]));
  assert.equal(cursorOf(otherParent, 'session-2', 'g1').lastCheckedMessageId, 'm3');
  assert.notEqual(
    otherParent.cursors['session-2::g1'].lastBatchMessageIds.join(','),
    otherParent.cursors['session-1::g2'].lastBatchMessageIds.join(','),
  );
});

test('同批页面补写后重核：cursor 不回退，真实 covered 结清 pending，checkKey 变化', () => {
  const round1Input = makeInput({
    messages: [
      { id: 'm1', text: '关注A要写清楚。' },
      { id: 'm2', text: '关注B要写样本量。' },
    ],
    statusText: '# 页面\n\n暂无关注。\n',
    replyText: '收到。',
    batchId: 'b1',
  });
  const round1 = nextFocusState(null, round1Input, makeResult(round1Input, [
    decision(round1Input, ['m1', 'm2'], { summary: '关注A与B' }),
  ]));
  const itemId = round1.items[0].id;
  const firstCursor = cursorOf(round1);
  assert.equal(firstCursor.lastCheckedMessageId, 'm2');
  const round2Input = makeInput({
    messages: structuredClone(round1Input.messages),
    prior: priorFrom(round1),
    statusText: '# 页面\n\n关注A与关注B已经写入。\n',
    replyText: '已回应关注A与关注B。',
    batchId: 'b1',
  });
  const round2 = nextFocusState(round1, round2Input, makeResult(round2Input, [
    decision(round2Input, ['m1', 'm2'], {
      kind: 'covered',
      item_id: itemId,
      summary: '页面与回复都已覆盖',
      page_quote: '关注A与关注B已经写入',
      response_quote: '已回应关注A与关注B',
      missing: '',
    }),
  ]));
  const secondCursor = cursorOf(round2);
  assert.equal(secondCursor.lastCheckedMessageId, 'm2');
  assert.deepEqual(secondCursor.lastBatchMessageIds, firstCursor.lastBatchMessageIds);
  assert.notEqual(secondCursor.checkKey, firstCursor.checkKey);
  assert.equal(round2.pending.length, 0);
  assert.equal(round2.items[0].status, 'covered');
});

test('同批已记录的消息禁止 null 新建/换摘要，显式旧 item_id 才能清原 pending', () => {
  const firstInput = makeInput({
    messages: [{ id: 'm1', text: '关注A要写失败原因。' }],
    statusText: '# 页面\n\n暂无。\n',
    replyText: '收到。',
    batchId: 'b1',
  });
  const first = nextFocusState(null, firstInput, makeResult(firstInput, [
    decision(firstInput, ['m1'], { kind: 'new', item_id: null, summary: '关注A：旧摘要' }),
  ]));
  const itemId = first.items[0].id;
  assert.equal(first.pending.length, 1);
  const recheckInput = makeInput({
    messages: [{ id: 'm1', text: '关注A要写失败原因。' }],
    prior: priorFrom(first),
    statusText: '# 页面\n\n关注A已经写入页面并回应。\n',
    replyText: '已经回应关注A并补充下一步。\n',
    batchId: 'b1',
  });
  const coveredNull = makeResult(recheckInput, [
    decision(recheckInput, ['m1'], {
      kind: 'covered',
      item_id: null,
      summary: '换一个摘要',
      page_quote: '关注A已经写入页面并回应',
      response_quote: '已经回应关注A并补充下一步',
      missing: '',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(coveredNull), recheckInput),
    error => error?.code === 'FOCUS_RESULT_ITEM_ID_REQUIRED',
  );
  const newNull = makeResult(recheckInput, [
    decision(recheckInput, ['m1'], {
      kind: 'new',
      item_id: null,
      summary: '再换一个摘要',
      page_quote: null,
      response_quote: null,
      missing: '页面还没写。',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(newNull), recheckInput),
    error => error?.code === 'FOCUS_RESULT_ITEM_ID_REQUIRED',
  );
  const clarifyNull = makeResult(recheckInput, [
    decision(recheckInput, ['m1'], {
      kind: 'clarify',
      item_id: null,
      summary: '换个问法',
    }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(clarifyNull), recheckInput),
    error => error?.code === 'FOCUS_RESULT_ITEM_ID_REQUIRED',
  );

  const coveredExisting = makeResult(recheckInput, [
    decision(recheckInput, ['m1'], {
      kind: 'covered',
      item_id: itemId,
      summary: '关注A：已写入页面并回应',
      page_quote: '关注A已经写入页面并回应',
      response_quote: '已经回应关注A并补充下一步',
      missing: '',
    }),
  ]);
  const state = nextFocusState(first, recheckInput, coveredExisting);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].id, itemId);
  assert.equal(state.items[0].status, 'covered');
  assert.equal(state.pending.length, 0);
});

test('重载恢复 items/pending/hooks，nextFocusState 不丢 hooks', async t => {
  const root = tempRoot(t);
  const input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const draft = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { summary: '关注A' }),
  ]));
  const empty = await readFocusState(root, topic);
  const written = await writeFocusState(root, topic, empty, draft);
  const hooks = {
    'session-1::g1': {
      attempts: 2,
      nudges: 1,
      terminal: false,
      pending: true,
      checkKey: 'abc',
    },
  };
  const withHooks = await writeFocusState(root, topic, written, { ...written, hooks });
  const loaded = await readFocusState(root, topic);
  assert.deepEqual(loaded.hooks, hooks);
  assert.equal(loaded.items.length, 1);
  assert.equal(loaded.pending.length, 1);

  const input2 = makeInput({
    messages: [{ id: 'm2', text: '关注B要写样本量。' }],
    prior: priorFrom(loaded),
    batchId: 'b2',
  });
  const next = nextFocusState(loaded, input2, makeResult(input2, [
    decision(input2, ['m2'], { summary: '关注B' }),
  ]));
  assert.deepEqual(next.hooks, hooks);
  const saved = await writeFocusState(root, topic, loaded, next);
  assert.deepEqual(saved.hooks, hooks);
  assert.equal(saved.items.length, 2);
});

test('单项 refs 上限 10000，超过旧 200 也保留旧来源且不淘汰', async t => {
  const root = tempRoot(t);
  const refs = Array.from({ length: 300 }, (_, index) => ({
    message_id: `m${index}`,
    quote: `引用${index}`,
    session: 'session-1',
    at: null,
    batch_id: 'b-refs',
  }));
  const state = {
    schema: 1,
    topic,
    revision: 0,
    items: [{
      id: 'fi_many_refs',
      summary: '多来源关注',
      kind: 'new',
      status: 'active',
      refs,
      created_at: '',
      updated_at: '',
    }],
    pending: [],
    cursors: {},
    hooks: {},
  };
  const empty = await readFocusState(root, topic);
  const written = await writeFocusState(root, topic, empty, state);
  assert.equal(FOCUS_LIMITS.refsPerItem, 10000);
  assert.equal(FOCUS_LIMITS.refsPerPending, 10000);
  assert.equal(written.items[0].refs.length, 300);
  assert.equal(written.items[0].refs[0].message_id, 'm0');
  assert.equal(written.items[0].refs[299].message_id, 'm299');
});

test('损坏状态拒绝且不当作空；CAS 防覆盖；超限不截断', async t => {
  const root = tempRoot(t);
  const stateFile = path.join(root, FOCUS_STATE_DIR, topic, 'state.json');
  mkdirSync(path.dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, '{not-json', 'utf8');
  await assert.rejects(readFocusState(root, topic), error => error?.code === 'FOCUS_STATE_CORRUPT');

  const input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const draft = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { summary: '关注A' }),
  ]));
  rmSync(stateFile);
  const empty = await readFocusState(root, topic);
  const first = await writeFocusState(root, topic, empty, draft);
  const second = await writeFocusState(root, topic, first, {
    ...first,
    hooks: { 'session-1::g1': { attempts: 1, nudges: 0, pending: true } },
  });
  await assert.rejects(
    writeFocusState(root, topic, first, { ...second, hooks: {} }),
    error => error?.code === 'FOCUS_STATE_CONFLICT',
  );
  assert.deepEqual((await readFocusState(root, topic)).hooks, second.hooks);
  await assert.rejects(
    writeFocusState(root, topic, null, { ...second, hooks: {} }),
    error => error?.code === 'FOCUS_STATE_CONFLICT',
  );

  // 状态总量超限：拒绝，不截断，也不把旧文件换掉。
  const before = readFileSync(stateFile, 'utf8');
  const huge = { ...second, hooks: { 'session-1::g1': { blob: 'x'.repeat(FOCUS_LIMITS.stateBytes) } } };
  await assert.rejects(
    writeFocusState(root, topic, second, huge),
    error => error?.code === 'FOCUS_STATE_LIMIT',
  );
  assert.equal(readFileSync(stateFile, 'utf8'), before);
});

test('并发同 previous 只有一个成功，磁盘内容匹配胜者', async t => {
  const root = tempRoot(t);
  const input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const draft = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { summary: '关注A' }),
  ]));
  const empty = await readFocusState(root, topic);
  const base = await writeFocusState(root, topic, empty, draft);
  const candidateA = { ...base, hooks: { 'session-1::g1': { winner: 'A', attempts: 1 } } };
  const candidateB = { ...base, hooks: { 'session-1::g1': { winner: 'B', attempts: 1 } } };
  const results = await Promise.allSettled([
    writeFocusState(root, topic, base, candidateA),
    writeFocusState(root, topic, base, candidateB),
  ]);
  const fulfilled = results.filter(result => result.status === 'fulfilled');
  const rejected = results.filter(result => result.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(['FOCUS_STATE_LOCKED', 'FOCUS_STATE_CONFLICT'].includes(rejected[0].reason?.code));
  const disk = await readFocusState(root, topic);
  assert.equal(disk.revision, 2);
  assert.deepEqual(disk.hooks, fulfilled[0].value.hooks);
});

test('两个模块实例并发也只成功一个（文件锁跨实例）', async t => {
  const root = tempRoot(t);
  const input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const draft = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { summary: '关注A' }),
  ]));
  const empty = await readFocusState(root, topic);
  const base = await writeFocusState(root, topic, empty, draft);
  const moduleA = await import('./focus.mjs?instance=a');
  const moduleB = await import('./focus.mjs?instance=b');
  const candidateA = { ...base, hooks: { 'session-1::g1': { winner: 'A' } } };
  const candidateB = { ...base, hooks: { 'session-1::g1': { winner: 'B' } } };
  const results = await Promise.allSettled([
    moduleA.writeFocusState(root, topic, base, candidateA),
    moduleB.writeFocusState(root, topic, base, candidateB),
  ]);
  const fulfilled = results.filter(result => result.status === 'fulfilled');
  assert.equal(fulfilled.length, 1);
  const disk = await readFocusState(root, topic);
  assert.equal(disk.revision, 2);
  assert.deepEqual(disk.hooks, fulfilled[0].value.hooks);
});

test('已有锁明确拒绝，不自动抢陈旧锁也不改状态', async t => {
  const root = tempRoot(t);
  const input = makeInput({ messages: [{ id: 'm1', text: '关注A要写清楚。' }] });
  const draft = nextFocusState(null, input, makeResult(input, [
    decision(input, ['m1'], { summary: '关注A' }),
  ]));
  const empty = await readFocusState(root, topic);
  const base = await writeFocusState(root, topic, empty, draft);
  const stateFile = path.join(root, FOCUS_STATE_DIR, topic, 'state.json');
  const lockFile = `${stateFile}.lock`;
  writeFileSync(lockFile, 'another-writer\n', 'utf8');
  await assert.rejects(
    writeFocusState(root, topic, base, { ...base, hooks: { 'session-1::g1': { attempts: 1 } } }),
    error => error?.code === 'FOCUS_STATE_LOCKED',
  );
  assert.equal(readFileSync(lockFile, 'utf8').trim(), 'another-writer');
  assert.deepEqual((await readFocusState(root, topic)).hooks, {});
});

test('focusCheckKey 只随消息内容/页面 hash/回复 hash/prior items 指纹变化', () => {
  const input = makeInput({
    messages: [
      { id: 'm1', text: '关注A要写清楚。', at: '2026-11-25T10:00:00Z' },
      { id: 'm2', text: '关注B要写样本量。' },
    ],
    prior: {
      items: [{
        id: 'fi_prior',
        summary: '旧关注',
        kind: 'new',
        status: 'active',
        refs: [{ message_id: 'm0', quote: '旧关注', session: 'session-1', at: null, batch_id: 'b0' }],
        created_at: '',
        updated_at: '',
      }],
    },
  });
  const key = focusCheckKey(input);
  assert.match(key, /^[0-9a-f]{64}$/);
  const same = structuredClone(input);
  same.status.path = '别的/路径/STATUS.md';
  same.batchId = 'another-batch';
  same.messages.reverse();
  same.messages[0].at = '2026-11-25T11:00:00Z';
  assert.equal(focusCheckKey(same), key);

  const changedText = structuredClone(input);
  changedText.messages[0].text += '（补充）';
  assert.notEqual(focusCheckKey(changedText), key);
  const changedPage = structuredClone(input);
  changedPage.status.sha256 = '1'.repeat(64);
  assert.notEqual(focusCheckKey(changedPage), key);
  const changedReply = structuredClone(input);
  changedReply.reply.sha256 = '2'.repeat(64);
  assert.notEqual(focusCheckKey(changedReply), key);
  const changedPrior = structuredClone(input);
  changedPrior.prior.items[0].summary = '旧关注（改）';
  assert.notEqual(focusCheckKey(changedPrior), key);
});

test('字符串安全上限超限时报错，不静默截断', () => {
  const input = makeInput({ messages: [{ id: 'm1', text: 'x'.repeat(1000) }] });
  const longSummary = makeResult(input, [
    decision(input, ['m1'], { summary: 'x'.repeat(FOCUS_LIMITS.summaryChars + 1) }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(longSummary), input),
    error => error?.code === 'FOCUS_LIMIT',
  );
  const longQuote = makeResult(input, [
    decision(input, ['m1'], { quotes: [{ message_id: 'm1', quote: 'x'.repeat(FOCUS_LIMITS.quoteChars + 1) }] }),
  ]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(longQuote), input),
    error => error?.code === 'FOCUS_LIMIT',
  );
  const giantMessage = makeInput({ messages: [{ id: 'm1', text: 'x'.repeat(FOCUS_LIMITS.messageBytes + 1) }] });
  assert.throws(() => focusPrompt(giantMessage), error => error?.code === 'FOCUS_LIMIT');
});

test('prior 里记过的历史消息 id 不在本批：只引用它的 decision 不落账、也不拖垮本批（本案 ce1fa628）', () => {
  // 复现 2026-12-28 专题 santa-2026-ceiling-check 的原始失败：批次只有 0846d8a3 / 3acbbac1 两条，
  // decisions[2] 拿 prior items/pending refs 里记过的 ce1fa628 当 message_ids，旧实现报「未知消息 id」并整批失败。
  const historyId = 'ce1fa628-8e54-4ba6-b40a-51b49c4a1a66';
  const firstId = '0846d8a3-eec6-4c05-add6-b7d4772dded5';
  const secondId = '3acbbac1-2034-425a-855f-f7bf965b4dd5';
  const itemId = 'fi_42b6d772c3efe77f717a8cc6c3e5c69f';
  const statusText = '# 页面\n\n1.1 已记先不推进实验与16题迁移两项。\n';
  const replyText = '已把问答并入现状页。';
  const historyRef = {
    message_id: historyId,
    quote: '也就是看能不能找个方法',
    session: 'session-1',
    at: '2026-12-27T08:49:08.010Z',
  };
  const input = makeInput({
    messages: [
      { id: firstId, text: '先不推进实验，等到实验框架更新后我会跟你说，到时候再更新' },
      { id: secondId, text: '目前这16道到达极限，可以把推导方法弱化或者迁移到所有题目吗' },
    ],
    statusText,
    replyText,
    batchId: '00797378d4a4c0f8ceec28b7466a90e8565a4f4b0ceab4f738da3a41025e65b1',
    prior: {
      items: [{ id: itemId, summary: '旧关注', kind: 'new', status: 'active', refs: [historyRef] }],
      pending: [{
        id: 'fp_9377ca2e4d2d3de3e0ef554faa969ac1',
        cursor: 'session-1::g1',
        item_id: itemId,
        message_ids: [historyId],
        kind: 'new',
        reason: 'missing',
        summary: '旧关注',
        missing: '页面缺内容。',
        refs: [historyRef],
      }],
      cursors: {},
      hooks: {},
    },
  });
  // 提示必须写明 message_ids 只取本批 id，prior 里的历史 id 不得写进去。
  const prompt = focusPrompt(input);
  assert.match(prompt, /不得写进 message_ids/);
  const batchDecision = (id, quote) => decision(input, [id], {
    kind: 'new',
    quotes: [{ message_id: id, quote }],
    page_quote: '已记先不推进实验',
    response_quote: replyText,
  });
  const result = makeResult(input, [
    batchDecision(firstId, '先不推进实验'),
    batchDecision(secondId, '目前这16道到达极限'),
    decision(input, [historyId], {
      kind: 'covered',
      item_id: itemId,
      summary: '旧关注',
      quotes: [{ message_id: historyId, quote: '也就是看能不能找个方法' }],
      page_quote: '已记先不推进实验',
      response_quote: replyText,
    }),
  ]);
  const parsed = parseFocusResult(JSON.stringify(result), input);
  assert.equal(parsed.decisions.length, 2, '历史引用不进 decisions');
  assert.deepEqual(parsed.ignored_history, [{ index: 2, message_ids: [historyId] }]);
  const next = nextFocusState(null, input, parsed);
  assert.equal(next.pending.length, 1, '旧 pending 不能被历史引用销账');
  assert.equal(next.pending[0].item_id, itemId);
  assert.equal(next.items.filter(item => item.id !== itemId).length, 2, '本批两条真实消息照常建项');
  assert.equal(cursorOf(next).lastCheckedMessageId, secondId);

  // 只引用历史消息、不覆盖本批消息 ⇒ 仍整批失败，不能拿历史引用换掉本批核对。
  assert.throws(
    () => parseFocusResult(JSON.stringify(makeResult(input, [result.decisions[2]])), input),
    error => error?.code === 'FOCUS_RESULT_MISSING_MESSAGES',
  );
  // 本批 id 与历史 id 混在同一条 ⇒ 明确报历史越界，不静默丢掉本批那一半。
  const mixed = makeResult(input, [{
    ...batchDecision(firstId, '先不推进实验'),
    message_ids: [firstId, historyId],
    quotes: [{ message_id: firstId, quote: '先不推进实验' }],
  }]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(mixed), input),
    error => error?.code === 'FOCUS_RESULT_HISTORY_MESSAGE',
  );
  // 确实不存在的 id 仍是原来的硬错误。
  const unknown = makeResult(input, [{
    ...batchDecision(firstId, '先不推进实验'),
    message_ids: [firstId, 'no-such-message'],
    quotes: [{ message_id: firstId, quote: '先不推进实验' }],
  }]);
  assert.throws(
    () => parseFocusResult(JSON.stringify(unknown), input),
    error => error?.code === 'FOCUS_RESULT_UNKNOWN_MESSAGE',
  );
});
