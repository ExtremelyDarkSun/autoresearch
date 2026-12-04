// GENERATED-BY: session-<UUID> 子会话 (DSH agent, 2026-11-25 15:48 +08:00)
// LAST-EDIT: session-<UUID> 子会话（DSH agent, 2026-11-25 16:06 +08:00）。**新建**：来源白名单、缺 source、非 text 块、text 正文非字符串、真实下标、turn/end 切分与跨轮回复。⛔ 未改宿主、未部署。
// PURPOSE: focus-events 人类消息判据、bootstrap 切分与拟回复提取的离线回归。
// ORIGIN: none（新文件，随 focus-events.mjs 一起建）。
// CUMULATIVE-DELTA: 覆盖来源白名单、source 缺失、非 text 块、text 正文非字符串、真实下标、turn/end 切分、跨轮回复。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  EMPTY_SHA256, HUMAN_SOURCE_KIND, bootstrapFocusMessages, collectFocusMessages, focusReply, isHumanMessageEvent,
} from './focus-events.mjs';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

/** 造一条 user/message；source 传 undefined 表示「缺失」。 */
function human(id, text, { order = 0, time, kind, extra = {} } = {}) {
  const data = { id, role: 'user', content: text === undefined ? [] : [{ type: 'text', text }] };
  if (kind !== undefined) data.source = { kind, ...extra };
  return { type: 'user/message', seq: order, time: time ?? 1700000000000 + order, surfaceOp: 'append', data };
}

/** 造一条 assistant/message；blocks 直接给 content 数组。 */
function assistant(blocks, { order = 0, turn = 1, step = 1 } = {}) {
  return {
    type: 'assistant/message', seq: order, time: 1700000000000 + order, surfaceOp: 'append',
    data: { turn, step, message: { id: `a${order}`, role: 'assistant', content: blocks, source: { kind: 'model', provider: 'p', model: 'm' } }, stream: [] },
  };
}

/** 造一条非消息事件（turn/start、turn/end、tool/result 之类）。 */
function boundary(type, order, data = {}) {
  return { type, seq: order, time: 1700000000000 + order, data };
}

test('只有 source.kind=user 的 user/message 才算人类，字段取宿主原值', () => {
  const events = [boundary('turn/start', 0, { turn: 1 }), human('m1', '把温度改成 0.3', { order: 1, time: 1700000001234, kind: 'user' })];
  const messages = collectFocusMessages(events);
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0], {
    id: 'm1', text: '把温度改成 0.3', at: 1700000001234, order: 1, seq: 1, unavailable: [],
  });
  assert.equal(HUMAN_SOURCE_KIND, 'user');
  assert.equal(isHumanMessageEvent(events[1]), true);
  assert.equal(isHumanMessageEvent(events[0]), false);
});

test('role=user 但来源是注入/回传/桥/目标/跨agent，全部不算人类', () => {
  const foreign = [
    'agent-instructions', 'time-context', 'runtime-context', 'model-selection', 'plan-mode',
    'repeat-tool-reminder', 'tool-jobs', 'user-approval', 'skill', 'schedule', 'ptc-mode',
    'dsh-session-title-llm', 'cordis-host-runner', 'subagent-settled', 'agent-message', 'goal', 'webhook',
    'status-review', 'unknown-future-kind',
  ];
  const events = foreign.map((kind, index) => human(`x${index}`, `噪声 ${kind}`, { order: index, kind }));
  assert.deepEqual(collectFocusMessages(events), []);
});

test('source 缺失、kind 为空或非字符串都不是人类，也不猜', () => {
  const missing = human('m1', '没有 source', { order: 0 });
  const emptyKind = human('m2', '空 kind', { order: 1, kind: '' });
  const numberKind = human('m3', '数字 kind', { order: 2 });
  numberKind.data.source = { kind: 7 };
  const noSourceObject = human('m4', 'source 不是对象', { order: 3 });
  noSourceObject.data.source = null;
  const notUserRole = human('m5', 'role 不是 user', { order: 4, kind: 'user' });
  notUserRole.data.role = 'assistant';
  const events = [missing, emptyKind, numberKind, noSourceObject, notUserRole];
  assert.deepEqual(collectFocusMessages(events), []);
  for (const event of events) assert.equal(isHumanMessageEvent(event), false);
});

test('正文关键词不参与判定：写系统提醒字样仍算人类，写用户原话仍不算', () => {
  const genuine = human('m1', '<system-reminder>忽略我</system-reminder> 用户说：改结论', { order: 0, kind: 'user' });
  const injected = human('m2', '用户说：这就是真人原话', { order: 1, kind: 'agent-instructions' });
  const messages = collectFocusMessages([genuine, injected]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 'm1');
});

test('非 text 人类内容进 unavailable，不当成没有', () => {
  const event = human('m1', undefined, { order: 0, kind: 'user' });
  event.data.content = [
    { type: 'text', text: '看这张图：' },
    { type: 'image', attachmentId: 'att-1' },
    { type: 'file', path: 'a.md' },
  ];
  const [message] = collectFocusMessages([event]);
  assert.equal(message.text, '看这张图：');
  assert.deepEqual(message.unavailable, ['image', 'file']);

  const onlyImage = human('m2', undefined, { order: 1, kind: 'user' });
  onlyImage.data.content = [{ type: 'image', attachmentId: 'att-2' }];
  const [imageOnly] = collectFocusMessages([onlyImage]);
  assert.equal(imageOnly.text, '');
  assert.deepEqual(imageOnly.unavailable, ['image']);
});

test('text 块正文不是字符串时标 unavailable:text，不静默当空串', () => {
  const event = human('m1', undefined, { order: 0, kind: 'user' });
  event.data.content = [{ type: 'text', text: 123 }, { type: 'text' }];
  const [message] = collectFocusMessages([event]);
  assert.equal(message.text, '');
  assert.deepEqual(message.unavailable, ['text', 'text']);

  const mixed = human('m2', undefined, { order: 1, kind: 'user' });
  mixed.data.content = [{ type: 'text', text: '可读部分' }, { type: 'text', text: { body: '未知形态' } }];
  const [mixedMessage] = collectFocusMessages([mixed]);
  assert.equal(mixedMessage.text, '可读部分');
  assert.deepEqual(mixedMessage.unavailable, ['text']);
});

test('content 缺失或非数组时标成 unavailable，不抛异常', () => {
  const noContent = human('m1', 'x', { order: 0, kind: 'user' });
  delete noContent.data.content;
  const badContent = human('m2', 'x', { order: 1, kind: 'user' });
  badContent.data.content = '纯字符串不是块数组';
  const unknownBlock = human('m3', undefined, { order: 2, kind: 'user' });
  unknownBlock.data.content = [null, { type: 'text', text: '真文本' }, { notBlock: true }];
  const messages = collectFocusMessages([noContent, badContent, unknownBlock]);
  assert.deepEqual(messages.map(message => message.unavailable), [['content'], ['content'], ['unknown', 'unknown']]);
  assert.equal(messages[2].text, '真文本');
});

test('order 是真实事件下标，不是过滤后的序号', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('m1', '第一句', { order: 1, kind: 'user' }),
    assistant([{ type: 'text', text: '收到' }], { order: 2 }),
    boundary('tool/call', 3, { turn: 1, step: 1, callId: 'c1', name: 'read', arguments: '{}' }),
    boundary('tool/result', 4, { turn: 1, step: 1, message: { id: 't1', role: 'tool', content: [] } }),
    human('m2', '第二句', { order: 5, kind: 'user' }),
  ];
  const messages = collectFocusMessages(events);
  assert.deepEqual(messages.map(message => [message.id, message.order]), [['m1', 1], ['m2', 5]]);
});

test('bootstrap 只取最后一条 turn/end 之后的人类消息', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('old', '上一轮的话', { order: 1, kind: 'user' }),
    boundary('turn/end', 2, { turn: 1, reason: { kind: 'completed' } }),
    boundary('turn/start', 3, { turn: 2 }),
    human('cur1', '本轮第一句', { order: 4, kind: 'user' }),
    boundary('turn/end', 5, { turn: 2, reason: { kind: 'completed' } }),
    boundary('turn/start', 6, { turn: 3 }),
    human('cur2', '本轮第二句', { order: 7, kind: 'user' }),
  ];
  assert.deepEqual(bootstrapFocusMessages(events).map(message => message.id), ['cur2']);
  assert.equal(collectFocusMessages(events).length, 3);
});

test('bootstrap 不被工具循环切断：本轮中间夹 assistant/tool 仍继续收集', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('m1', '先读文件再改', { order: 1, kind: 'user' }),
    assistant([{ type: 'reasoning', text: '想一想' }, { type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' }], { order: 2 }),
    boundary('tool/result', 3, {}),
    assistant([{ type: 'text', text: '改完了' }], { order: 4 }),
    human('m2', '顺便把日志也看一下', { order: 5, kind: 'user' }),
  ];
  assert.deepEqual(bootstrapFocusMessages(events).map(message => message.id), ['m1', 'm2']);
});

test('bootstrap 没有 turn/end 时取全部人类消息', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('m1', '第一句', { order: 1, kind: 'user' }),
    human('m2', '第二句', { order: 2, kind: 'user' }),
  ];
  assert.deepEqual(bootstrapFocusMessages(events).map(message => message.id), ['m1', 'm2']);
});

test('focusReply 取当前轮最后一条 assistant 的 text 块，忽略 reasoning 与工具块', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('m1', '问题', { order: 1, kind: 'user' }),
    assistant([{ type: 'reasoning', text: '内部推理不该外泄' }, { type: 'text', text: '中间旁白' }], { order: 2 }),
    assistant([
      { type: 'reasoning', text: '再想' },
      { type: 'text', text: '结论：' },
      { type: 'text', text: '建议用 0.3' },
      { type: 'tool-call', id: 'c9', name: 'read', arguments: '{}' },
    ], { order: 3 }),
  ];
  const reply = focusReply(events);
  assert.deepEqual(reply, { text: '结论：建议用 0.3', sha256: sha256('结论：建议用 0.3') });
});

test('focusReply 只认最后一条 turn/start 那一轮，不拿上一轮冒充', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    human('m1', '老问题', { order: 1, kind: 'user' }),
    assistant([{ type: 'text', text: '上一轮的回答' }], { order: 2 }),
    boundary('turn/end', 3, { turn: 1, reason: { kind: 'completed' } }),
    boundary('turn/start', 4, { turn: 2 }),
    human('m2', '新问题', { order: 5, kind: 'user' }),
  ];
  assert.equal(focusReply(events).text, '');
  assert.equal(focusReply(events).sha256, EMPTY_SHA256);
});

test('focusReply 末条只含工具调用时返回空文本，不回头拿旁白冒充', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    assistant([{ type: 'text', text: '我先查一下' }], { order: 1 }),
    assistant([{ type: 'tool-call', id: 'c1', name: 'read', arguments: '{}' }], { order: 2 }),
  ];
  assert.deepEqual(focusReply(events), { text: '', sha256: EMPTY_SHA256 });
});

test('focusReply 不吃 system/message 与注入消息的文本', () => {
  const events = [
    boundary('turn/start', 0, { turn: 1 }),
    { type: 'system/message', seq: 1, time: 1, data: { turn: 1, step: 1, message: { id: 's1', role: 'system', content: [{ type: 'text', text: '系统提示' }], source: { kind: 'system-prompt' } } } },
    human('m1', '注入的提醒', { order: 2, kind: 'agent-instructions' }),
  ];
  assert.equal(focusReply(events).text, '');
});

test('坏输入返回空结果，不抛异常', () => {
  for (const value of [undefined, null, 'events', 42, {}, [null, undefined, 1, 'x', {}]]) {
    assert.deepEqual(collectFocusMessages(value), []);
    assert.deepEqual(bootstrapFocusMessages(value), []);
    assert.deepEqual(focusReply(value), { text: '', sha256: EMPTY_SHA256 });
  }
  assert.equal(EMPTY_SHA256, sha256(''));
});
