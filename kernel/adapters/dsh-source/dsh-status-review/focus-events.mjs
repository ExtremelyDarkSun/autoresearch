// GENERATED-BY: session-<UUID> 子会话 (DSH agent, 2026-11-25 15:48 +08:00)
// LAST-EDIT: session-<UUID> 子会话（DSH agent, 2026-11-25 16:06 +08:00）。**新建**：人类判据只认 source.kind='user'；text 块正文不是字符串时标 `unavailable:['text']`，不静默当空；bootstrap 只按最后一条 turn/end 切分。⛔ 未改宿主、未部署。
// PURPOSE: 只按宿主持久会话事件判定「真实人类消息」，并取出本轮拟回复，供轮末 focus 钩子使用。
// ORIGIN: none（新文件。判据取自 @deepseek-ai/dsh-session/src/types.ts 的 'user/message'、'turn/start'、'turn/end'、'assistant/message'，
//         与 @deepseek-ai/dsh-llm/src/message.ts 的 MessageSourceMap（'user': { kind: 'user' }））。
// CUMULATIVE-DELTA: 人类判据只认 source.kind === 'user'，source 缺失或未知 kind 一律不算人类、不猜；
//   text 块正文不是字符串时同样进 unavailable（`'text'`），未知 body 不当成「无关内容」；
//   bootstrap 只按最后一条 turn/end 切分，不用 assistant 切断本轮。
//
// 判据来源（已读宿主源码，不靠正文关键词）：
//   1. 真人提交：dsh-api-session-controller/src/commands.ts:331 `{ kind: 'user', rpcId, clientTimeZone? }`。
//      ACP / headless / SDK 客户端同样写 `{ kind: 'user' }`（dsh-acp/src/session.ts:293、dsh-headless/src/index.ts:367、
//      dsh-sdk-jsonrpc-server/src/server.ts:191）。
//   2. source 缺失不是「正常人」：会话校验直接拒收（dsh-session/src/index.ts:354-359 "message has invalid source"），
//      所以读到的缺失/空 kind 只能当 unknown → 非人类。
//   3. 系统提醒 / 注入内容走 agent.inject()，各自声明 kind（agent-instructions、time-context、runtime-context、
//      model-selection、plan-mode、repeat-tool-reminder、tool-jobs、user-approval、skill、schedule、ptc-mode、
//      dsh-session-title-llm、cordis-host-runner …），都不是 'user'。
//   4. 子 agent 回传：父会话里是 `{ kind: 'subagent-settled', senderSessionId }`
//      （dsh-subagent/src/continuation-messages.ts:146）；跨 agent 投递是 `{ kind: 'agent-message', senderSessionId }`。
//   5. 外部桥（飞书/HTTP webhook）不是人类标记：dsh-webhook/src/session.ts:155 `{ kind: 'webhook', source }`。
//      要收它必须显式把 'webhook' 加进白名单，本模块默认不放行。
//
// 只导出纯函数：不读文件、不碰 ctx、不改事件，方便在钩子里对 session.ownEvents() 的快照直接跑。
import { createHash } from 'node:crypto';

/** 唯一人类来源判据：`user/message` 的 `data.source.kind` 必须正好是这个值。 */
export const HUMAN_SOURCE_KIND = 'user';

/** 稳定十六进制 SHA-256（与 core.mjs 的 sha256 同口径：UTF-8 字节、小写 hex）。 */
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

/** 空文本的指纹，调用方拿它当「本轮没有可读回复」的稳定标记。 */
export const EMPTY_SHA256 = sha256('');

/** 只做对象判定，null / 数组 / 原始值都不算。 */
const isObject = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * 这一条事件是不是「真实人类消息」。
 *
 * 判据只有 source.kind，**不看正文**：正文里出现「用户说」「system-reminder」之类的字样一律不参与判定，
 * 这样伪造文本骗不过分类，真人类消息也不会因为措辞被漏掉。
 *
 * @param {unknown} event - 会话事件（session.ownEvents() / snapshotEvents() 的元素）。
 * @returns {boolean} 是真正的人类 `user/message` 才为 true。
 */
export function isHumanMessageEvent(event) {
  if (!isObject(event) || event.type !== 'user/message') return false;
  const data = event.data;
  if (!isObject(data)) return false;
  // 事件类型已经限定是 user/message，这里再核一次 role，防的是未知变体把别的角色塞进来。
  if (data.role !== 'user') return false;
  const source = data.source;
  if (!isObject(source)) return false;
  return source.kind === HUMAN_SOURCE_KIND;
}

/**
 * 把 human 消息的 content 拆成「可读文本」和「读不了的部分」。
 * 非 text 块（image / file / tool-call / 未知类型）不会被丢掉，而是记进 unavailable 让上层显式报缺。
 * text 块的正文不是字符串（未知 body 形态）也记成 `'text'`：宁可报「读不了」，不静默当空串。
 *
 * @param {unknown} content - UserMessage.content。
 * @returns {{text: string, unavailable: string[]}} 文本与不可用块类型。
 */
function textOf(content) {
  if (!Array.isArray(content)) return { text: '', unavailable: ['content'] };
  const parts = [];
  const unavailable = [];
  for (const block of content) {
    if (!isObject(block)) { unavailable.push('unknown'); continue; }
    if (block.type === 'text') {
      if (typeof block.text === 'string') parts.push(block.text);
      else unavailable.push('text');
      continue;
    }
    unavailable.push(typeof block.type === 'string' && block.type !== '' ? block.type : 'unknown');
  }
  return { text: parts.join(''), unavailable };
}

/**
 * 把一条 human 事件折成对外的消息对象。
 *
 * 字段说明：
 * - `id`：宿主持久消息 id（`data.id`，UUID，跨表示边界不变）。缺 id 时为空串，调用方不得拿它当 cursor。
 * - `text`：只由 text 块拼成；没有 text 块时为 `''`，此时看 `unavailable`。
 * - `at`：`event.time`（Unix epoch 毫秒）；缺时间时为 0。
 * - `order`：这条事件在传入数组里的**真实下标**（不是过滤后的序号），可直接用来切分/回读。
 * - `seq`：`event.seq`（会话内单调的日志序号，持久）。fork 种子会话里 `ownEvents()` 从继承前缀之后开始，
 *   `order` 与 `seq` 会相差继承长度，跨重启做 cursor 请用 `seq`。
 * - `unavailable`：本条人类消息里无法转成文本的块类型；空数组表示全部是文本。
 *
 * @param {object} event - 已判为 human 的事件。
 * @param {number} order - 真实下标。
 * @returns {{id: string, text: string, at: number, order: number, seq: number, unavailable: string[]}} 消息对象。
 */
function messageOf(event, order) {
  const data = event.data;
  const { text, unavailable } = textOf(data.content);
  return {
    id: typeof data.id === 'string' ? data.id : '',
    text,
    at: typeof event.time === 'number' ? event.time : 0,
    order,
    seq: typeof event.seq === 'number' ? event.seq : order,
    unavailable,
  };
}

/**
 * 收集这段事件里全部真实人类消息（保持事件顺序）。
 *
 * 「自上次 cursor 以来」由调用方切窗口（例如从上次记录的 `seq` 之后开始），本函数只看传进来的这一段，
 * 因此检查期间新到达的消息不会混进来：调用方拿到的是一份快照数组。
 *
 * @param {readonly unknown[]} events - 会话事件快照。
 * @returns {Array<{id: string, text: string, at: number, order: number, seq: number, unavailable: string[]}>} 人类消息列表。
 */
export function collectFocusMessages(events) {
  if (!Array.isArray(events)) return [];
  const out = [];
  for (let order = 0; order < events.length; order++) {
    const event = events[order];
    if (isHumanMessageEvent(event)) out.push(messageOf(event, order));
  }
  return out;
}

/**
 * 挂载/冷恢复时补取**本轮**的人类消息：最后一条 `turn/end` 之后的人类消息。
 *
 * 为什么按 `turn/end` 切：一轮里工具调用会插很多 `assistant/message` / `tool/result`，
 * 若按「最后一条 assistant 之后」切，工具循环会把本轮开头的人类原文切掉。
 * 一条 `turn/end` 都没见过（首轮还没结束）时取全部人类消息。
 *
 * @param {readonly unknown[]} events - 会话事件快照。
 * @returns {Array<{id: string, text: string, at: number, order: number, seq: number, unavailable: string[]}>} 本轮人类消息。
 */
export function bootstrapFocusMessages(events) {
  if (!Array.isArray(events)) return [];
  let cut = -1;
  for (let order = 0; order < events.length; order++) {
    const event = events[order];
    if (isObject(event) && event.type === 'turn/end') cut = order;
  }
  const out = [];
  for (let order = cut + 1; order < events.length; order++) {
    const event = events[order];
    if (isHumanMessageEvent(event)) out.push(messageOf(event, order));
  }
  return out;
}

/**
 * 取当前轮（最后一条 `turn/start` 开起来的那一轮）的拟回复文本。
 *
 * 口径：
 * - 只取 `assistant/message` 的 `data.message.content` 里 `type === 'text'` 的块；
 * - reasoning 块不算回复；tool-call / tool-addition / tool-removal 块不算；`system/message` 与任何注入都不算；
 * - 取该轮**最后一条** assistant/message。它若是纯工具调用、没有文本，就返回空文本，不回头拿上一段旁白冒充回复。
 *
 * @param {readonly unknown[]} events - 会话事件快照。
 * @returns {{text: string, sha256: string}} 文本与它的 SHA-256（空文本时是 {@link EMPTY_SHA256}）。
 */
export function focusReply(events) {
  if (!Array.isArray(events)) return { text: '', sha256: EMPTY_SHA256 };
  let start = 0;
  for (let order = 0; order < events.length; order++) {
    const event = events[order];
    if (isObject(event) && event.type === 'turn/start') start = order;
  }
  for (let order = events.length - 1; order >= start; order--) {
    const event = events[order];
    if (!isObject(event) || event.type !== 'assistant/message') continue;
    const content = event.data?.message?.content;
    const text = Array.isArray(content)
      ? content.filter(block => isObject(block) && block.type === 'text')
        .map(block => (typeof block.text === 'string' ? block.text : '')).join('')
      : '';
    return text === '' ? { text: '', sha256: EMPTY_SHA256 } : { text, sha256: sha256(text) };
  }
  return { text: '', sha256: EMPTY_SHA256 };
}
