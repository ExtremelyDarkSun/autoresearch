// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:44 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:59 +08:00（0.2.0：客户端显式要求 schema=2 且 topicBound=true；旧 v1/缺 topicBound/topicBound=false 一律不显示）。
// PURPOSE: 离线验证沟通用量折叠块：只注册原生 turn-tail 子插槽、不覆盖原生注册；useProjection 读投影、useChat 读原生本轮 tokenUsage；缺数据写未知、真实零值保留。
// ORIGIN: client.js 的纯组件逻辑 + ui-chat 的 turn-tail 子插槽与 useChat/useProjection 标准钩子（ui-slots 解析规则）。
// CUMULATIVE-DELTA: 第四版（0.2.0）。正例改为 v2 + topicBound=true；旧 v1 视图（schema=1/无 topicBound）与 topicBound=false 由「显示」改为「拒绝」，避免更新期间残留旧 wire 误显示；未绑定（eligible=false）依旧隐藏。
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';

let mod;
let registration;
let Component;
const owners = [];
const flatten = list => list.flatMap(child => (Array.isArray(child) ? flatten(child) : [child]));
const react = {
  Fragment: Symbol('Fragment'),
  createElement: (type, props, ...children) => (typeof type === 'function'
    ? type(props)
    : { type, props: props ?? null, children: flatten(children) }),
  useMemo: fn => fn(),
};
vm.runInNewContext(fs.readFileSync(new URL('./client.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load: loaded => { mod = loaded.factory(() => react); } } },
});
mod.apply({
  slots: {
    // 只允许往已声明的 slot 注册；没有 entries()，本插件也绝不应该去查找/包装原生组件。
    inject: (owner, factory) => { owners.push(owner); return factory(); },
    register: (options, component) => { registration = options; Component = component; return () => {}; },
  },
});

assert.equal(JSON.stringify(mod.inject), JSON.stringify(['slots']));
assert.deepEqual(owners, ['conversation.chat.turnTail']);
assert.equal(registration.name, 'conversation.chat.turnTail');
assert.equal(registration.id, 'communication-usage');
assert.equal(registration.order, 50);
// 关键回归：不注册 keyed 槽 conversation.chat.node，不覆盖原生 turn-tail。
assert.equal(registration.key, undefined);
assert.equal(registration.priority, undefined);
assert.equal(registration.children, undefined);

const SCHEMA = 2;
const makeView = ({ injected = true, eligible = true, topicBound = true, from = 1, turns = [], perRequest = 10 } = {}) => ({
  schema: SCHEMA,
  plugin: 'dsh-communication',
  policyVersion: '1.0.0',
  eligible,
  topicBound,
  injected,
  injectedFromTurn: injected ? from : null,
  injectedEvidenceSeq: injected ? 5 : null,
  estimate: { method: perRequest === null ? 'unavailable' : 'heuristic-chars-per-4', tokensPerRequest: perRequest },
  extraModelCalls: 0,
  turns,
});
/** 模拟原生 chat 快照：只有本 turn 的 turn-tail 节点带 tokenUsage。 */
const makeChat = (turn, usage) => ({
  locations: { getTurn: candidate => (candidate === turn ? ['k-tail'] : []) },
  nodes: new Map([['k-tail', { kind: 'turn-tail', data: usage === undefined ? { turn } : { turn, tokenUsage: usage } }]]),
});
const render = (turn, view, chat) => Component({
  turn,
  ...(view === undefined ? {} : {
    useProjection: (key, selector) => {
      if (key === 'workspaceCommunicationUsage') return selector(null);
      assert.equal(key, 'communicationUsage');
      return selector(view);
    },
  }),
  ...(chat === undefined ? {} : { useChat: selector => selector(chat) }),
});
const findDetails = tree => {
  if (tree === null || tree === undefined || typeof tree !== 'object') return null;
  if (tree.type === 'details') return tree;
  for (const child of tree.children ?? []) {
    const found = findDetails(child);
    if (found !== null) return found;
  }
  return null;
};
const detailsText = details => [
  details.children[0].children.join(''),
  details.children[1].children.map(row => row.children.join('')).join('\n'),
].join('\n');
const row = (turn, responses = 1, steps = 0, retries = 0) => ({ turn, responses, steps, retries });

// 没有投影 / 没有标准钩子：整块不渲染，也不抛错。
const pair = (legacy, ws) => findDetails(Component({turn:3, useProjection:(key, select) => {
  assert.ok(['communicationUsage','workspaceCommunicationUsage'].includes(key));
  return select(makeView({eligible:key==='communicationUsage' ? legacy : ws, turns:[row(3)]}));
}}));
assert.ok(pair(false,true));
assert.ok(pair(true,false));
assert.equal(pair(true,true),null);
assert.equal(pair(false,false),null);
assert.equal(render(3, undefined, makeChat(3)), null);
assert.equal(render(3, makeView({ turns: [row(3)] }), undefined) === null, false);

// 未注入 / 不合格（未绑定专题）/ 轮次早于注入轮 / 本轮无行：都不显示。
assert.equal(findDetails(render(3, makeView({ injected: false, turns: [row(3)] }), makeChat(3))), null);
assert.equal(findDetails(render(3, makeView({ eligible: false, turns: [row(3)] }), makeChat(3))), null);
assert.equal(findDetails(render(3, makeView({ eligible: false, topicBound: false, turns: [row(3)] }), makeChat(3))), null);
assert.equal(findDetails(render(1, makeView({ from: 3, turns: [row(1)] }), makeChat(1))), null);
assert.equal(findDetails(render(4, makeView({ turns: [row(3)] }), makeChat(4))), null);
// turn 缺失/非法：不渲染。
assert.equal(Component({ useProjection: (key, selector) => selector(makeView({ turns: [row(3)] })) }), null);

// 正常显示：默认收起，估算/可确认响应/日志步骤分开，原生 usage 来自 useChat 的 turn-tail 节点。
const usage = { uncachedInputTokens: 12, outputTokens: 34, cacheReadTokens: 56, cacheWriteTokens: 7, reasoningTokens: 8 };
const details3 = findDetails(render(3, makeView({ from: 1, turns: [row(3, 3, 2, 1)] }), makeChat(3, usage)));
assert.notEqual(details3, null);
assert.equal('open' in details3.props, false);
const text = detailsText(details3);
assert.match(text, /^沟通插件用量/);
assert.match(text, /注入指令文本估算：每次约 10 token/);
assert.match(text, /按 4 字符≈1 token 的启发式/);
assert.match(text, /不按请求次数求和，不是账单增量/);
assert.match(text, /本轮可确认含指令的已完成模型响应：3 次/);
assert.match(text, /本轮注入后的日志步骤数：2 次；显式重试：1 次/);
assert.match(text, /不等于请求数，也不能当计费下界/);
assert.match(text, /额外模型调用：0 次/);
assert.match(text, /未缓存输入：12/);
assert.match(text, /输出：34/);
assert.match(text, /缓存读：56/);
assert.match(text, /缓存写：7/);
assert.match(text, /推理：8/);
assert.match(text, /计费输入（三桶合计）：75/);
assert.match(text, /金额：未知/);
assert.equal(details3.children[0].children[0], '沟通插件用量');

// 旧 v1 视图（schema=1、没有 topicBound）不再接受：不能用 eligible=true 当绑定证明，避免更新期间残留旧 wire 误显示。
const v1View = { ...makeView({ from: 1, turns: [row(1, 2, 1, 0)] }), schema: 1 };
delete v1View.topicBound;
assert.equal(v1View.topicBound, undefined);
assert.equal(findDetails(render(1, v1View, makeChat(1))), null);

// v2 但缺 topicBound / topicBound=false：没有绑定证明，也不显示。
const missingTopicBound = { ...makeView({ from: 1, turns: [row(1, 2, 1, 0)] }) };
delete missingTopicBound.topicBound;
assert.equal(findDetails(render(1, missingTopicBound, makeChat(1))), null);
assert.equal(findDetails(render(1, makeView({ topicBound: false, from: 1, turns: [row(1, 2, 1, 0)] }), makeChat(1))), null);

// 真实 owner props（temp/communication_usage_probe.json 实测）：turn 是 Turn 对象而非数字，必须取 .turn。
const ownerTurn = { turn: 3, start: { type: 'turn/start', seq: 275 }, end: { type: 'turn/end', seq: 1662 }, status: 'closed', steps: [] };
const detailsViaOwner = findDetails(render(ownerTurn, makeView({ from: 1, turns: [row(3, 2, 1, 0)] }), makeChat(3, usage)));
assert.notEqual(detailsViaOwner, null);
assert.match(detailsText(detailsViaOwner), /本轮可确认含指令的已完成模型响应：2 次/);
assert.equal(Component({ turn: { start: {} }, useProjection: (key, selector) => selector(makeView({ turns: [row(1)] })) }), null);

// 生效当轮：响应数是下界（证据前响应未计入）。
assert.match(detailsText(findDetails(render(1, makeView({
  from: 1, turns: [row(1, 2, 1, 0)],
}), makeChat(1)))), /注入证据之前的响应未计入，是本轮下界/);

// 真实零值保留为 0；三桶齐全时给出合计。
const zeroText = detailsText(findDetails(render(1, makeView({
  from: 1, perRequest: 4, turns: [row(1, 1, 1, 0)],
}), makeChat(1, {
  uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0,
}))));
assert.match(zeroText, /未缓存输入：0/);
assert.match(zeroText, /输出：0/);
assert.match(zeroText, /缓存读：0/);
assert.match(zeroText, /缓存写：0/);
assert.match(zeroText, /推理：0/);
assert.match(zeroText, /计费输入（三桶合计）：0/);
assert.match(zeroText, /每次约 4 token/);

// 部分缺项：缺的写未知，已知项照原值显示，不推算补齐。
const partialText = detailsText(findDetails(render(1, makeView({
  from: 1, turns: [row(1, 1, 1, 0)],
}), makeChat(1, { uncachedInputTokens: 5, outputTokens: 7 }))));
assert.match(partialText, /未缓存输入：5/);
assert.match(partialText, /输出：7/);
assert.match(partialText, /缓存读：未知/);
assert.match(partialText, /缓存写：未知/);
assert.match(partialText, /计费输入（三桶合计）：未知/);

// 原生 usage 缺失（无 useChat / 本轮无 turn-tail 节点）：计数照常，用量写未知。
assert.match(detailsText(findDetails(render(1, makeView({
  from: 1, turns: [row(1, 1, 0, 0)],
}), makeChat(9, usage)))), /未缓存输入：未知/);

// 估算方法不可用 ⇒ 明确未知，不填数。
assert.match(detailsText(findDetails(render(1, makeView({
  from: 1, perRequest: null, turns: [row(1, 2, 0, 0)],
}), makeChat(1)))), /注入指令文本估算：未知/);

console.log('PASS：客户端只注册 conversation.chat.turnTail 子插槽（不覆盖原生 turn-tail、不查找原生组件）；useProjection 读投影、useChat 读原生本轮 tokenUsage；显示门要求 wire schema=2 且 topicBound=true；旧 v1/缺 topicBound/topicBound=false、未绑定（eligible=false）、未注入、轮次不符都不显示；缺数据写未知；真实零值保留 0；金额未知；默认收起。');
