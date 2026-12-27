// PORTING: 上游 plan-author 的输出解析与校验纯函数移植件（无 I/O、无宿主依赖，可离线测）。
// GENERATED-BY: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)
// LAST-EDIT: 2026-12-25 DSH 维护子会话。此前：实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 15:58 +08:00）。
//   仅明确「实现不是交付必需项」口径（行为不变，保持对既有产物的兼容）：plan 里没有 implementation / 文件清单 /
//   执行参数照旧完整通过；⛔ 不按文件名、关键词拒绝作者正文（事实来源本来就可以带路径，研究框架也可以描述科学上
//   必需的模型或算法）。本文件不新增任何实现相关必填项，也不做实现泄漏的关键词判定。
// PREVIOUS-LAST-EDIT: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)。按主会话补充要求扩展结果契约：
//   新增 corrections（事实纠正/撤回/未知逐条处置）与 interpretation_check（主 agent 完整理解的对齐检查）；
//   version 改为可机核的 v<整数> 并强制与【版本约束】给定的期望版本一致（唯一、严格递增）。
// PURPOSE: 解析并严格校验方案作者会话的最终回答：必须给出完整研究框架正文 + 版本/变化/理由/未决/审阅处置 +
//          纠正撤回处置 + 理解对齐检查，不接受"只给路径或文件名"。纯函数：不接触宿主、不写盘，可离线测。
//          ⛔ 不要求实现清单、执行参数或任何代码定位——那些属于主 agent 的实现阶段。
// ORIGIN: 用户 2026-11-28 要求「返回完整plan正文+版本/变化/理由/未决/审阅处理，不接受只有路径」；
//         用户 2026-11-28 裁定「方案只负责研究框架，具体实现交主 agent 用任意工具」。
// CUMULATIVE-DELTA: 2026-12-25 限顶层理由错分段落，分词排除重复键并构造保序候选。此前：本版只改口径与注释：实现类字段从「可写可不写」明确为「不要求也不校验」；
//   review_handling 增加 `deferred_to_main`（工程层意见交主处理，只记录去向、不是批准）；
//   八键、版本规则、审阅逐条覆盖、纠正处置、理解自洽一律不变。初版六键；上一版扩到八键并加机核规则。
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** 结果里必须出现的顶层键（缺一个就不算交付）。 */
export const RESULT_KEYS = Object.freeze([
  'version', 'plan', 'changes', 'rationale', 'open_questions', 'review_handling', 'corrections', 'interpretation_check',
]);
/**
 * 审阅处置：接受 / 拒绝（写理由）/ 部分接受 / 交主 agent 在实现阶段处理。
 * `deferred_to_main` 只记录处置去向（工程层意见由主 agent 处理），**不构成批准或放行**。
 */
export const HANDLING_DECISIONS = Object.freeze(['accepted', 'rejected', 'partial', 'deferred_to_main']);
/** 事实处置四种：照用 / 被纠正 / 被排除 / 未知保留。 */
export const CORRECTION_EFFECTS = Object.freeze(['used', 'corrected', 'excluded', 'unknown']);
/** 只接受这些键作为"路径"的文章（用来识别"用路径代替正文"）。 */
const PATH_ONLY_KEYS = Object.freeze(['path', 'file', 'file_path', 'filepath', 'plan_path', 'planpath', 'uri', 'url', 'ref', 'reference', 'filename']);
/** 默认正文最小长度：短于这个长度不可能是完整方案（不是文风判断，是"防占位"）。 */
export const DEFAULT_MIN_PLAN_CHARS = 400;

/**
 * 方案结果不合格：带稳定 code，主会话据此判断要不要重提，而不是自己补正文。
 */
export class PlanResultError extends Error {
  /**
   * @param {string} code - 机器可判的稳定代码（PLAN_RESULT_*）。
   * @param {string} message - 中文原因。
   * @param {object} [extra] - 附加字段（field / missing / extra 等）。
   */
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'PlanResultError';
    this.code = code;
    Object.assign(this, extra);
  }
}

/**
 * 把版本号解析成整数：只认 `v3` 或 `3`（可带 V）。返回 undefined 表示格式不可机核。
 * @param {unknown} version - 版本字符串。
 * @returns {number|undefined} 版本整数。
 */
export function versionNumber(version) {
  if (typeof version !== 'string') return undefined;
  const match = /^v?(\d{1,9})$/i.exec(version.trim());
  if (match === null) return undefined;
  const value = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

/**
 * 校验本轮版本：必须等于【版本约束】给定的期望值（唯一、严格递增由期望值本身保证）。
 * @param {string} version - 会话返回的版本。
 * @param {string} expectedVersion - 本轮期望版本（如 v2）。
 * @returns {number} 版本整数。
 */
export function assertVersion(version, expectedVersion) {
  const actual = versionNumber(version);
  if (actual === undefined) {
    throw new PlanResultError('PLAN_RESULT_VERSION_FORMAT',
      `version 必须是 v<整数>（如 v2），收到 ${JSON.stringify(version)}：无法机核递增与唯一性。`, { field: 'version' });
  }
  const expected = versionNumber(expectedVersion);
  if (expected === undefined) throw new PlanResultError('PLAN_RESULT_VERSION_FORMAT', `期望版本配置无效：${JSON.stringify(expectedVersion)}。`, { field: 'expectedVersion' });
  if (actual !== expected) {
    throw new PlanResultError('PLAN_RESULT_VERSION_NOT_ADVANCING',
      actual < expected
        ? `version=${version} 不是本轮有效递增：本轮必须是 ${expectedVersion}（上一版已落盘，不能重复或回退）。`
        : `version=${version} 跳过了本轮：本轮必须是 ${expectedVersion}（版本必须逐轮递增、唯一，不留空号）。`,
      { field: 'version', actual, expected });
  }
  return actual;
}

/**
 * 判断一段文本是不是"只有路径/引用"而没有正文。
 * @param {string} text - 待判文本（已 trim）。
 * @returns {boolean} 是否只是路径或指代。
 */
function looksLikeBareReference(text) {
  const value = text.trim();
  if (value.includes('\n')) return false;
  if (/^(见|参见|参看|详见|同上|如前|见文件|见附件|see\b|refer\b|ref\b)/i.test(value)) return true;
  if (/^(?:["'`])?(?:[A-Za-z]:[\\/]|\.{0,2}[\\/]|~[\\/])[^\n]*\.(?:json|md|txt|ya?ml|py)(?:["'`])?$/i.test(value)) return true;
  // 相对路径也认（含目录分隔符的一行、且以方案/文档后缀结尾）：完整方案正文不会长这样。
  if (/^[^\s]+[\\/][^\s]*\.(?:json|md|txt|ya?ml|py)$/i.test(value)) return true;
  if (/^[^\s\\/]+\.(?:json|md|txt|ya?ml|py)$/i.test(value)) return true;
  return false;
}

/**
 * 把 plan 值转成"完整正文"文本：字符串原样，对象序列化（不截断）。
 * @param {unknown} plan - plan 字段。
 * @returns {string} 正文文本。
 */
export function planTextOf(plan) {
  if (typeof plan === 'string') return plan.trim();
  return JSON.stringify(plan, null, 2);
}

/**
 * 校验 plan 字段：必须是完整正文，不能是路径、不能是空对象。
 * @param {unknown} plan - plan 字段。
 * @param {number} minChars - 正文最小字符数。
 * @returns {{plan: object|string, text: string, chars: number}} 归一结果。
 */
function normalizePlan(plan, minChars) {
  if (typeof plan === 'string') {
    const text = plan.trim();
    if (text === '') throw new PlanResultError('PLAN_RESULT_EMPTY_PLAN', 'plan 为空：方案作者必须返回完整方案正文。', { field: 'plan' });
    if (looksLikeBareReference(text)) {
      throw new PlanResultError('PLAN_RESULT_PATH_ONLY',
        `plan 只是路径或指代（${text.slice(0, 120)}）：不接受"只有路径"，必须返回完整方案正文。`, { field: 'plan' });
    }
    if (text.length < minChars) {
      throw new PlanResultError('PLAN_RESULT_PLAN_TOO_SHORT',
        `plan 只有 ${text.length} 字符，短于完整方案下限 ${minChars}：不接受占位或摘要代替正文。`, { field: 'plan', chars: text.length });
    }
    return { plan: text, text, chars: text.length };
  }
  if (isRecord(plan)) {
    const keys = Object.keys(plan);
    if (keys.length === 0) throw new PlanResultError('PLAN_RESULT_EMPTY_PLAN', 'plan 是空对象：必须给出完整方案内容。', { field: 'plan' });
    const pathOnly = keys.every(key => PATH_ONLY_KEYS.includes(key.toLowerCase()))
      && keys.every(key => typeof plan[key] === 'string');
    if (pathOnly) {
      throw new PlanResultError('PLAN_RESULT_PATH_ONLY',
        'plan 只有路径键：不接受"只有路径"，必须返回完整方案正文。', { field: 'plan' });
    }
    const text = JSON.stringify(plan, null, 2);
    if (text.length < minChars) {
      throw new PlanResultError('PLAN_RESULT_PLAN_TOO_SHORT',
        `plan 序列化后只有 ${text.length} 字符，短于完整方案下限 ${minChars}：不接受占位或摘要代替正文。`, { field: 'plan', chars: text.length });
    }
    return { plan, text, chars: text.length };
  }
  throw new PlanResultError('PLAN_RESULT_PLAN_TYPE', 'plan 必须是对象（完整方案）或字符串（完整方案正文）。', { field: 'plan' });
}

/**
 * 归一 changes：对象逐项校验；也接受字符串简写（记录为未标注路径），避免因形状整轮作废。
 * @param {unknown} raw - changes 字段。
 * @returns {object[]} 归一后的变化列表。
 */
function normalizeChanges(raw) {
  if (!Array.isArray(raw)) throw new PlanResultError('PLAN_RESULT_CHANGES', 'changes 必须是数组（首版可为 []）。', { field: 'changes' });
  if (raw.length > 80) throw new PlanResultError('PLAN_RESULT_CHANGES', `changes 最多 80 条（实际 ${raw.length}）。`, { field: 'changes' });
  return raw.map((item, index) => {
    if (typeof item === 'string') {
      const why = item.trim();
      if (why === '') throw new PlanResultError('PLAN_RESULT_CHANGES', `changes[${index}] 是空字符串。`, { field: `changes[${index}]` });
      return { path: '(未标注)', from: undefined, to: undefined, why };
    }
    if (!isRecord(item)) throw new PlanResultError('PLAN_RESULT_CHANGES', `changes[${index}] 必须是对象或字符串。`, { field: `changes[${index}]` });
    const path = typeof item.path === 'string' ? item.path.trim() : '';
    const why = typeof item.why === 'string' ? item.why.trim() : '';
    if (path === '') throw new PlanResultError('PLAN_RESULT_CHANGES', `changes[${index}].path 不能为空。`, { field: `changes[${index}].path` });
    if (why === '') throw new PlanResultError('PLAN_RESULT_CHANGES', `changes[${index}].why 不能为空（每条变化都要说明理由）。`, { field: `changes[${index}].why` });
    return { path, from: item.from, to: item.to, why };
  });
}

/**
 * 归一 open_questions：允许空数组，但不能用空字符串凑数。
 * @param {unknown} raw - open_questions 字段。
 * @returns {string[]} 未决事项。
 */
function normalizeOpenQuestions(raw) {
  if (!Array.isArray(raw)) throw new PlanResultError('PLAN_RESULT_OPEN_QUESTIONS', 'open_questions 必须是字符串数组（没有就写 []）。', { field: 'open_questions' });
  if (raw.length > 40) throw new PlanResultError('PLAN_RESULT_OPEN_QUESTIONS', `open_questions 最多 40 条（实际 ${raw.length}）。`, { field: 'open_questions' });
  return raw.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new PlanResultError('PLAN_RESULT_OPEN_QUESTIONS', `open_questions[${index}] 必须是非空字符串。`, { field: `open_questions[${index}]` });
    }
    return item.trim();
  });
}

/**
 * 归一并核对 review_handling：必须逐条覆盖本轮给的审阅原文 id，且不得出现没给过的 id。
 * @param {unknown} raw - review_handling 字段。
 * @param {object[]} reviews - 本轮审阅原文。
 * @returns {object[]} 处置列表。
 */
function normalizeHandling(raw, reviews) {
  if (!Array.isArray(raw)) throw new PlanResultError('PLAN_RESULT_HANDLING', 'review_handling 必须是数组（没有审阅原文时写 []）。', { field: 'review_handling' });
  const known = new Map(reviews.map(review => [review.id, review]));
  const seen = new Set();
  const handling = raw.map((item, index) => {
    if (!isRecord(item)) throw new PlanResultError('PLAN_RESULT_HANDLING', `review_handling[${index}] 必须是对象。`, { field: `review_handling[${index}]` });
    if (typeof item.feedback_id !== 'string' || item.feedback_id.trim() === '') {
      throw new PlanResultError('PLAN_RESULT_HANDLING', `review_handling[${index}].feedback_id 必须是本轮的审阅 id。`, { field: `review_handling[${index}].feedback_id` });
    }
    const id = item.feedback_id.trim();
    if (seen.has(id)) throw new PlanResultError('PLAN_RESULT_HANDLING', `review_handling 里 ${id} 重复处置。`, { field: `review_handling[${index}].feedback_id` });
    seen.add(id);
    if (!known.has(id)) {
      throw new PlanResultError('PLAN_RESULT_UNKNOWN_FEEDBACK',
        `review_handling 引用了本轮没有的审阅 id：${id}（本轮是 ${[...known.keys()].join('、') || '无'}）。不得虚构审阅意见。`,
        { field: `review_handling[${index}].feedback_id` });
    }
    if (!HANDLING_DECISIONS.includes(item.decision)) {
      throw new PlanResultError('PLAN_RESULT_HANDLING',
        `review_handling[${index}].decision 必须是 ${HANDLING_DECISIONS.join(' / ')} 之一（工程层意见用 deferred_to_main，它不是批准）。`,
        { field: `review_handling[${index}].decision` });
    }
    if (typeof item.how !== 'string' || item.how.trim() === '') {
      throw new PlanResultError('PLAN_RESULT_HANDLING', `review_handling[${index}].how 不能为空（要写改在哪或为什么不同意）。`, { field: `review_handling[${index}].how` });
    }
    return { feedback_id: id, decision: item.decision, how: item.how.trim() };
  });
  const missing = [...known.keys()].filter(id => !seen.has(id));
  if (missing.length > 0) {
    throw new PlanResultError('PLAN_RESULT_UNHANDLED_FEEDBACK',
      `审阅原文没有被逐条处理：缺少 ${missing.join('、')}。每条审阅意见都要有处置（接受/拒绝/部分接受）。`,
      { missing });
  }
  return handling;
}

/**
 * 收集事实层面的纠正/撤回/未知关系（与 prompt.factRelations 同一口径，这里自带一份避免跨模块循环依赖）。
 * @param {object[]} facts - 归一化事实。
 * @returns {{retracted: Map<string,string[]>, corrected: Map<string,string[]>, unknown: string[], mustExplain: string[]}} 关系。
 */
function relationsOf(facts) {
  const retracted = new Map();
  const corrected = new Map();
  const unknown = [];
  for (const fact of facts) {
    for (const target of fact.retracts ?? []) {
      const list = retracted.get(target) ?? [];
      list.push(fact.id);
      retracted.set(target, list);
    }
    for (const target of fact.corrects ?? []) {
      const list = corrected.get(target) ?? [];
      list.push(fact.id);
      corrected.set(target, list);
    }
    if (fact.claim_kind === 'unknown') unknown.push(fact.id);
  }
  const mustExplain = [...new Set([...retracted.keys(), ...corrected.keys(), ...unknown])];
  return { retracted, corrected, unknown, mustExplain };
}

/**
 * 归一并核对 corrections：被撤回/纠正/未知的事实必须逐条说明处置，且 effect 要与事实关系一致。
 * @param {unknown} raw - corrections 字段。
 * @param {object[]} facts - 本轮事实。
 * @returns {object[]} 归一后的纠正处置。
 */
function normalizeCorrections(raw, facts) {
  if (!Array.isArray(raw)) {
    throw new PlanResultError('PLAN_RESULT_CORRECTIONS', 'corrections 必须是数组（没有需要处置的事实时写 []）。', { field: 'corrections' });
  }
  const byId = new Map(facts.map(fact => [fact.id, fact]));
  const relations = relationsOf(facts);
  const seen = new Set();
  const rows = raw.map((item, index) => {
    if (!isRecord(item)) throw new PlanResultError('PLAN_RESULT_CORRECTIONS', `corrections[${index}] 必须是对象。`, { field: `corrections[${index}]` });
    const id = typeof item.fact_id === 'string' ? item.fact_id.trim() : '';
    if (id === '') throw new PlanResultError('PLAN_RESULT_CORRECTIONS', `corrections[${index}].fact_id 不能为空。`, { field: `corrections[${index}].fact_id` });
    if (!byId.has(id)) {
      throw new PlanResultError('PLAN_RESULT_UNKNOWN_FACT',
        `corrections 引用了本轮没有的事实 id：${id}（本轮是 ${[...byId.keys()].join('、')}）。不得虚构事实。`,
        { field: `corrections[${index}].fact_id` });
    }
    if (seen.has(id)) throw new PlanResultError('PLAN_RESULT_CORRECTIONS', `corrections 里 ${id} 重复处置。`, { field: `corrections[${index}].fact_id` });
    seen.add(id);
    if (!CORRECTION_EFFECTS.includes(item.effect)) {
      throw new PlanResultError('PLAN_RESULT_CORRECTIONS',
        `corrections[${index}].effect 必须是 ${CORRECTION_EFFECTS.join(' / ')} 之一。`, { field: `corrections[${index}].effect` });
    }
    if (typeof item.note !== 'string' || item.note.trim() === '') {
      throw new PlanResultError('PLAN_RESULT_CORRECTIONS', `corrections[${index}].note 不能为空（写清这条事实在本轮怎么用或为什么排除）。`, { field: `corrections[${index}].note` });
    }
    return { fact_id: id, effect: item.effect, note: item.note.trim() };
  });
  const byEffect = new Map(rows.map(row => [row.fact_id, row.effect]));
  for (const id of relations.mustExplain) {
    const effect = byEffect.get(id);
    if (effect === undefined) {
      throw new PlanResultError('PLAN_RESULT_UNHANDLED_CORRECTION',
        `事实 ${id} 被撤回/纠正或标为未知，但 corrections 没有处置它：被撤回不得再作依据，未知不得当已知。`,
        { missing: [id] });
    }
    if (relations.retracted.has(id) && effect !== 'excluded') {
      throw new PlanResultError('PLAN_RESULT_CORRECTION_CONFLICT',
        `事实 ${id} 已被 ${relations.retracted.get(id).join('、')} 撤回，corrections 的 effect 必须是 excluded，实际是 ${effect}。`,
        { field: `corrections.${id}.effect` });
    }
    if (!relations.retracted.has(id) && relations.unknown.includes(id) && effect !== 'unknown') {
      throw new PlanResultError('PLAN_RESULT_CORRECTION_CONFLICT',
        `事实 ${id} 的 claim_kind=unknown，corrections 的 effect 必须是 unknown，实际是 ${effect}：不得把未知当已知。`,
        { field: `corrections.${id}.effect` });
    }
    if (!relations.retracted.has(id) && !relations.unknown.includes(id) && relations.corrected.has(id) && effect !== 'corrected' && effect !== 'excluded') {
      throw new PlanResultError('PLAN_RESULT_CORRECTION_CONFLICT',
        `事实 ${id} 已被 ${relations.corrected.get(id).join('、')} 纠正，corrections 的 effect 必须是 corrected 或 excluded，实际是 ${effect}。`,
        { field: `corrections.${id}.effect` });
    }
  }
  return rows;
}

/**
 * 归一并核对 interpretation_check：必须复述目标，并如实说明与用户原话是否冲突。
 * @param {unknown} raw - interpretation_check 字段。
 * @returns {{restated_goal: string, aligned: boolean, conflicts: string[]}} 对齐检查。
 */
function normalizeInterpretation(raw) {
  if (!isRecord(raw)) {
    throw new PlanResultError('PLAN_RESULT_INTERPRETATION',
      'interpretation_check 必须是 {restated_goal, aligned, conflicts} 对象。', { field: 'interpretation_check' });
  }
  if (typeof raw.restated_goal !== 'string' || raw.restated_goal.trim() === '') {
    throw new PlanResultError('PLAN_RESULT_INTERPRETATION', 'interpretation_check.restated_goal 不能为空（要复述你按主 agent 理解写的目标）。', { field: 'interpretation_check.restated_goal' });
  }
  if (typeof raw.aligned !== 'boolean') {
    throw new PlanResultError('PLAN_RESULT_INTERPRETATION', 'interpretation_check.aligned 必须是布尔值。', { field: 'interpretation_check.aligned' });
  }
  if (!Array.isArray(raw.conflicts)) {
    throw new PlanResultError('PLAN_RESULT_INTERPRETATION', 'interpretation_check.conflicts 必须是字符串数组（没有冲突写 []）。', { field: 'interpretation_check.conflicts' });
  }
  const conflicts = raw.conflicts.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new PlanResultError('PLAN_RESULT_INTERPRETATION', `interpretation_check.conflicts[${index}] 必须是非空字符串。`, { field: `interpretation_check.conflicts[${index}]` });
    }
    return item.trim();
  });
  // 自洽规则（2026-12-21 修复：E1066 一轮因「aligned=true 且 conflicts 非空」整轮作废）：
  // conflicts 非空本身就说明没对齐，所以 aligned 由 conflicts 机械判定，不再因为作者把布尔写反就整轮失败——
  // 那会白烧一轮作者会话（turn 已消耗、版本不落盘），而同一份材料再提一次很可能重复同一错误。
  // 冲突原文逐条保留，作者原报值与判定来源一起记进结果：不静默抹掉矛盾，也不替作者改冲突内容。
  // ⛔ 反向不可推定（aligned=false 却没写冲突）：宿主不会替作者编冲突，仍按稳定 code 拒绝，并写明补救方式。
  if (raw.aligned === false && conflicts.length === 0) {
    throw new PlanResultError('PLAN_RESULT_INTERPRETATION_CONFLICT',
      'interpretation_check.aligned=false 但 conflicts 是 []：宿主不会替你编冲突，这一项无法推定。'
      + '要么把与用户原话/主 agent 理解的冲突点至少写一条，要么在确实没有冲突时写 aligned=true、conflicts=[]。'
      + '同一 workflow_id 再次显式调用会续接同一设计会话，下一轮只改这一项即可；本轮不产生有效版本。',
      { field: 'interpretation_check' });
  }
  const aligned = conflicts.length === 0;
  return {
    restated_goal: raw.restated_goal.trim(),
    aligned,
    conflicts,
    ...(raw.aligned === aligned ? {} : {
      aligned_as_reported: raw.aligned,
      normalized: 'conflicts-win',
      note: '作者报的 aligned 与 conflicts 自相矛盾：按 conflicts 机械判定（有冲突就是没对齐），冲突原文逐条保留。',
    }),
  };
}

/**
 * 解析并校验设计会话的最终回答。
 * ⚠️ 交付边界（2026-11-28 用户裁定）：只校验研究框架是否完整可交接；plan 里**没有** implementation /
 * 文件清单 / 执行参数同样算完整交付（工程实现由主 agent 决定）。这里不做实现泄漏的关键词或文件名判定——
 * 事实来源可带路径，研究框架也可描述科学上必需的模型或算法。
 * @param {unknown} text - 会话输出（应为纯 JSON 文本）。
 * @param {object} input - validatePlanInput 的结果（提供审阅 id、事实关系与基线版本）。
 * @param {{minPlanChars?: number, expectedVersion?: string}} [options] - 正文下限与期望版本。
 * @returns {{version: string, version_number: number, plan: object|string, plan_text: string, plan_chars: number,
 *   changes: object[], rationale: string, open_questions: string[], review_handling: object[],
 *   corrections: object[], interpretation_check: object}} 校验后的结果。
 */
export function parsePlanResult(text, input, options = {}) {
  if (typeof text !== 'string') throw new PlanResultError('PLAN_RESULT_NOT_TEXT', '方案作者没有返回文本结果。');
  const raw = text.trim();
  if (raw === '') throw new PlanResultError('PLAN_RESULT_EMPTY', '方案作者返回了空结果。');
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new PlanResultError('PLAN_RESULT_NOT_JSON',
      '方案作者没有返回完整 JSON（不要代码围栏；请按本轮返回格式重出）。', { sample: raw.slice(0, 200) });
  }
  if (!isRecord(value)) throw new PlanResultError('PLAN_RESULT_NOT_OBJECT', '方案结果不是 JSON 对象。');
  const missing = RESULT_KEYS.filter(key => !Object.hasOwn(value, key));
  if (missing.length > 0) {
    throw new PlanResultError('PLAN_RESULT_MISSING_KEY',
      `方案结果缺少顶层键：${missing.join('、')}。返回格式是 ${RESULT_KEYS.join(' / ')}。`,
      { missing });
  }
  if (typeof value.version !== 'string') throw new PlanResultError('PLAN_RESULT_VERSION', 'version 必须是非空字符串（本轮方案版本，如 v2）。', { field: 'version' });
  const version = value.version.trim();
  const expectedVersion = options.expectedVersion ?? 'v1';
  const versionNumberValue = assertVersion(version, expectedVersion);
  const plan = normalizePlan(value.plan, options.minPlanChars ?? DEFAULT_MIN_PLAN_CHARS);
  if (typeof value.rationale !== 'string' || value.rationale.trim() === '') {
    throw new PlanResultError('PLAN_RESULT_RATIONALE', 'rationale 不能为空（关键取舍与理由必须写出来）。', { field: 'rationale' });
  }
  if (value.rationale.length > 20000) throw new PlanResultError('PLAN_RESULT_RATIONALE', `rationale 超过 20000 字符（实际 ${value.rationale.length}）。`, { field: 'rationale' });
  return Object.freeze({
    version,
    version_number: versionNumberValue,
    plan: plan.plan,
    plan_text: plan.text,
    plan_chars: plan.chars,
    changes: normalizeChanges(value.changes),
    rationale: value.rationale.trim(),
    open_questions: normalizeOpenQuestions(value.open_questions),
    review_handling: normalizeHandling(value.review_handling, input.review_feedback ?? []),
    corrections: normalizeCorrections(value.corrections, input.facts ?? []),
    interpretation_check: normalizeInterpretation(value.interpretation_check),
  });
}

// 只识别顶层 rationale 后误用逗号分隔的连续字符串。先分词再定位，绝不搜索正文片段。
// 仅构造待确认候选，不授予调用者提交权。任何未知结构、重复键或多处损坏都不派工。
export function rationaleCandidate(raw) {
  if (typeof raw !== 'string' || raw.length > 256000 || !raw.isWellFormed()) return;
  const lexer = /[ \r\n\t]+|"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|[{}\[\],:]|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?/y;
  const stack = [], top = [];
  let prev;
  while (lexer.lastIndex < raw.length) {
    const match = lexer.exec(raw);
    if (!match) return;
    const token = match[0];
    if (/^\s/.test(token)) continue;
    if (stack.length === 1) top.push({ token, start: match.index, end: lexer.lastIndex });
    if (token === '{' || token === '[') {
      if (stack.length >= 128) return;
      stack.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') {
      if (!stack.length || (stack.pop() === null) !== (token === ']')) return;
    } else if (token === ':') {
      const keys = stack.at(-1);
      if (!keys || !prev?.startsWith('"')) return;
      const key = JSON.parse(prev);
      if (keys.has(key) || (stack.length === 1 && !RESULT_KEYS.includes(key))) return;
      keys.add(key);
    }
    prev = token;
  }
  if (stack.length) return;
  const key = top.findIndex(({ token }, i) => token === '"rationale"' && top[i + 1]?.token === ':');
  if (key < 0) return;
  const parts = [];
  let i = key + 2;
  while (top[i]?.token.startsWith('"') && top[i + 1]?.token === ',') {
    const part = JSON.parse(top[i].token);
    if (!part.trim() || !part.isWellFormed() || parts.length >= 16) return;
    parts.push(part);
    i += 2;
  }
  if (parts.length < 2 || top[i]?.token !== '"open_questions"' || top[i + 1]?.token !== ':') return;
  const joined = parts.join('\n');
  if (joined.length > 20000) return;
  const candidate = raw.slice(0, top[key + 2].start) + JSON.stringify(joined) + raw.slice(top[i - 2].end);
  try {
    if (JSON.parse(candidate).rationale !== joined) return;
  } catch { return; }
  return { candidate, count: parts.length };
}
