// GENERATED-BY: session-4a1006c4-db16 (DSH agent, 2026-11-28)
// LAST-EDIT: 实现子会话（父 session-<UUID>，2026-11-28 15:58 +08:00）。
//   按用户 2026-11-28 裁定「方案只负责研究框架，具体实现交主 agent 用任意工具」收窄作者职责：
//   ① PLAN_RULES 不再要求判据指到「哪份实现、哪个函数/字段」，也不再要求写实现文件清单与执行参数；
//   ② 新增 PLAN_SCOPE（【职责边界】，**每轮都发**）：研究框架要素 vs 工程选型边界、研究参数仍由作者规定、
//      实现自由不等于绕过受控入口；并显式声明覆盖旧首轮规则里与实现相关的要求（已续接的旧会话也按新分工）；
//   ③ PLAN_CONTRACT 的 plan 要求改成研究框架正文（研究问题/假设/对照/变量/样本/指标定义/判定边界/
//      结果分支/证据需求/研究约束/1 题冒烟），⛔ 不写实现；
//   ④ 主 agent 不得代改研究正文，工程实现由主 agent 补全。
// PREVIOUS-LAST-EDIT: session-4a1006c4-db16 (DSH agent, 2026-11-28)。按主会话补充要求改输入契约：
//   ① user_intent 不再是实验类型，而是人的 hard_requirements / preferences / exploratory_questions /
//      main_interpretation 四类，每项带 source+quote；实验类型另立 experiment_kind（只决定判据写法）；
//   ② 设计事实必须声明 claim_kind（fact/inference/unknown），并可 corrects / retracts 其它事实，
//      被纠正撤回的条目要在提示词里显式标出，方案输出必须逐条处置；
//   ③ 提示词增加【版本约束】（上一版 / 本轮期望版本 / 基线）与【主 agent 完整理解】，并要求最终稿可整份交接。
// PURPOSE: propose_experiment_plan 的输入白名单校验与单轮提示词构建。纯函数：无 I/O、无宿主依赖，可离线测。
// ORIGIN: AutoDL实验/框架/PLAN_AUTHORING.md（负责人写首版方案的唯一作者正文）+ 用户 2026-11-28 要求。
// CUMULATIVE-DELTA: 本版把作者产出从「实现就绪的方案」收窄为「研究框架正文」：判据只讲观察/指标定义/判定边界，
//   不再钉到函数与字段；实现文件清单与执行参数从必含项移出（改由主 agent 在实现阶段决定）；
//   新增每轮随发的【职责边界】，明确研究参数（题数/样本/阈值/基线/预算）仍由作者规定、工程选型不属于作者。
//   初版：顶层四键白名单 + 逐字段校验 + 首轮规则全文/续接轮只发材料。
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
/** 允许的顶层输入键：就是用户裁定的四类材料，多一个都不收。 */
export const INPUT_KEYS = Object.freeze(['design', 'facts', 'outcomes', 'review_feedback']);
/**
 * 明确禁止的键：这些是"把父会话聊天/历史/工具输出整段塞进来"的常见写法。
 * 单独列出来只为把错误说清楚（顶层白名单本来就不收），不构成任何豁免。
 */
export const FORBIDDEN_INPUT_KEYS = Object.freeze([
  'transcript', 'history', 'messages', 'conversation', 'chat', 'parent_context',
  'full_history', 'session_events', 'events', 'tool_output', 'screenshots', 'attachments',
]);
/** 实验类型：只决定判据该写阈值还是写观察与判定边界（PLAN_AUTHORING §0 第 2 条），不是"用户意图"。 */
export const EXPERIMENT_KINDS = Object.freeze(['confirmatory', 'exploratory', 'repair', 'audit_fix', 'other']);
/** 每条材料的认识论状态：事实 / 推断 / 未知。⛔ 推断不得写成实测。 */
export const CLAIM_KINDS = Object.freeze(['fact', 'inference', 'unknown']);
/** 以及"这条材料纠正/撤回了哪些旧条目"——由 corrects / retracts 表达。 */
export const OUTCOME_STATUS = Object.freeze(['succeeded', 'failed', 'partial', 'not_run']);
/** 审阅意见的严重度：blocking 必须在 review_handling 里给出明确处置。 */
export const REVIEW_VERDICTS = Object.freeze(['blocking', 'nonblocking', 'info']);
/** 证据来源的类型，只作文档标注，不参与任何权限判断。 */
export const FACT_KINDS = Object.freeze(['file', 'tool_output', 'measurement', 'quote', 'other']);
/**
 * 默认限额：只为挡住失控输入（把整份日志塞进来），不是研究口径。
 * 总量上限与续接池的 maxHistoryChars 默认值一致，避免"发得进去、记不住"。
 */
export const INPUT_LIMITS = Object.freeze({
  maxFacts: 160,
  maxFactText: 20000,
  maxOutcomes: 60,
  maxOutcomeSummary: 4000,
  maxReviews: 40,
  maxReviewText: 12000,
  maxConstraints: 40,
  maxConstraintText: 2000,
  maxIntentItems: 40,
  maxIntentText: 4000,
  maxPromptChars: 180000,
  minFacts: 1,
});

/**
 * 输入不合格：带稳定 code，便于主会话区分"这次调用写错了"与"设计会话失败"。
 */
export class PlanInputError extends Error {
  /**
   * @param {string} code - 机器可判的稳定代码（PLAN_INPUT_*）。
   * @param {string} message - 中文原因。
   * @param {object} [extra] - 附加字段（field / extraKeys 等）。
   */
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'PlanInputError';
    this.code = code;
    Object.assign(this, extra);
  }
}

/**
 * 取一个必填非空字符串并裁掉首尾空白。
 * @param {unknown} value - 原值。
 * @param {{field: string, max: number, code?: string}} spec - 字段名与长度上限。
 * @returns {string} 归一后的字符串。
 */
function requiredText(value, { field, max, code = 'PLAN_INPUT_FIELD' }) {
  if (typeof value !== 'string') throw new PlanInputError(code, `${field} 必须是字符串。`, { field });
  const text = value.trim();
  if (text === '') throw new PlanInputError(code, `${field} 不能为空。`, { field });
  if (text.length > max) throw new PlanInputError(code, `${field} 超过 ${max} 字符上限（实际 ${text.length}）。`, { field });
  return text;
}

/**
 * 取一个可选字符串；缺省返回 undefined，给了就必须是字符串且在限长内。
 * @param {unknown} value - 原值。
 * @param {{field: string, max: number}} spec - 字段名与长度上限。
 * @returns {string|undefined} 归一后的字符串。
 */
function optionalText(value, { field, max }) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new PlanInputError('PLAN_INPUT_FIELD', `${field} 必须是字符串。`, { field });
  const text = value.trim();
  if (text === '') return undefined;
  if (text.length > max) throw new PlanInputError('PLAN_INPUT_FIELD', `${field} 超过 ${max} 字符上限（实际 ${text.length}）。`, { field });
  return text;
}

/**
 * 取一个可选数组并校验条数上限；缺省返回空数组。
 * @param {unknown} value - 原值。
 * @param {{field: string, max: number}} spec - 字段名与条数上限。
 * @returns {unknown[]} 数组。
 */
function optionalArray(value, { field, max }) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new PlanInputError('PLAN_INPUT_FIELD', `${field} 必须是数组。`, { field });
  if (value.length > max) throw new PlanInputError('PLAN_INPUT_FIELD', `${field} 最多 ${max} 条（实际 ${value.length}）。`, { field });
  return value;
}

/**
 * 归一化"人的原话"条目：每条都要有来源与原文引用，缺一个就不算。
 * @param {unknown} value - 原始数组。
 * @param {{field: string, max: number}} spec - 字段名与条数上限。
 * @returns {{source: string, quote: string}[]} 归一后的条目。
 */
function normalizeQuotes(value, { field, max }) {
  return optionalArray(value, { field, max }).map((item, index) => {
    if (!isRecord(item)) throw new PlanInputError('PLAN_INPUT_INTENT', `${field}[${index}] 必须是 {source, quote} 对象。`, { field: `${field}[${index}]` });
    return {
      source: requiredText(item.source, { field: `${field}[${index}].source`, max: 200 }),
      quote: requiredText(item.quote, { field: `${field}[${index}].quote`, max: 4000 }),
    };
  });
}

/**
 * 归一化设计委托。用户意图分四类逐条带来源；实验类型单独一个字段。
 * @param {unknown} raw - 原始 design。
 * @param {object} limits - 限额。
 * @returns {object} 归一后的 design。
 */
function normalizeDesign(raw, limits) {
  if (!isRecord(raw)) throw new PlanInputError('PLAN_INPUT_DESIGN', 'design 必须是对象（设计委托）。', { field: 'design' });
  if (!EXPERIMENT_KINDS.includes(raw.experiment_kind)) {
    throw new PlanInputError('PLAN_INPUT_EXPERIMENT_KIND',
      `design.experiment_kind 必须是 ${EXPERIMENT_KINDS.join(' / ')} 之一（它只决定判据写法：确认性给阈值，探索性给观察与判定边界）。`,
      { field: 'design.experiment_kind' });
  }
  const intent = raw.user_intent;
  if (!isRecord(intent)) {
    throw new PlanInputError('PLAN_INPUT_INTENT',
      'design.user_intent 必须是对象：hard_requirements / preferences / exploratory_questions / main_interpretation。'
      + '⛔ 不要用实验类型代替用户意图。', { field: 'design.user_intent' });
  }
  const interpretation = intent.main_interpretation;
  if (!isRecord(interpretation)) {
    throw new PlanInputError('PLAN_INPUT_INTERPRETATION',
      'design.user_intent.main_interpretation 必须是 {text, sources?}：主 agent 必须写出自己对用户意图的完整理解。',
      { field: 'design.user_intent.main_interpretation' });
  }
  const sources = optionalArray(interpretation.sources, { field: 'design.user_intent.main_interpretation.sources', max: 40 })
    .map((item, index) => requiredText(item, { field: `design.user_intent.main_interpretation.sources[${index}]`, max: 500 }));
  const constraints = optionalArray(raw.constraints, { field: 'design.constraints', max: limits.maxConstraints })
    .map((item, index) => requiredText(item, { field: `design.constraints[${index}]`, max: limits.maxConstraintText }));
  return {
    workflow_id: requiredText(raw.workflow_id, { field: 'design.workflow_id', max: 200 }),
    experiment: requiredText(raw.experiment, { field: 'design.experiment', max: 200 }),
    objective: requiredText(raw.objective, { field: 'design.objective', max: 6000 }),
    experiment_kind: raw.experiment_kind,
    user_intent: {
      hard_requirements: normalizeQuotes(intent.hard_requirements, { field: 'design.user_intent.hard_requirements', max: limits.maxIntentItems }),
      preferences: normalizeQuotes(intent.preferences, { field: 'design.user_intent.preferences', max: limits.maxIntentItems }),
      exploratory_questions: normalizeQuotes(intent.exploratory_questions, { field: 'design.user_intent.exploratory_questions', max: limits.maxIntentItems }),
      main_interpretation: {
        text: requiredText(interpretation.text, { field: 'design.user_intent.main_interpretation.text', max: limits.maxIntentText }),
        sources,
      },
    },
    constraints,
    baseline_version: optionalText(raw.baseline_version, { field: 'design.baseline_version', max: 200 }),
    deliverable: optionalText(raw.deliverable, { field: 'design.deliverable', max: 500 }),
  };
}

/**
 * 归一化设计事实：每条都要有来源、原文与认识论状态；corrects / retracts 必须指向已有事实。
 * @param {unknown} raw - 原始 facts。
 * @param {object} limits - 限额。
 * @returns {object[]} 归一后的事实数组。
 */
function normalizeFacts(raw, limits) {
  const rows = optionalArray(raw, { field: 'facts', max: limits.maxFacts });
  if (rows.length < limits.minFacts) {
    throw new PlanInputError('PLAN_INPUT_NO_FACTS',
      `facts 至少 ${limits.minFacts} 条：方案作者没有工具，只能靠主会话给的事实和来源，无事实的委托无法写。`,
      { field: 'facts' });
  }
  const seen = new Set();
  const ids = [];
  const draft = rows.map((row, index) => {
    if (!isRecord(row)) throw new PlanInputError('PLAN_INPUT_FACT', `facts[${index}] 必须是对象。`, { field: `facts[${index}]` });
    const id = optionalText(row.id, { field: `facts[${index}].id`, max: 100 }) ?? `F${index + 1}`;
    if (seen.has(id)) throw new PlanInputError('PLAN_INPUT_FACT', `facts 的 id 重复：${id}。`, { field: `facts[${index}].id` });
    seen.add(id);
    ids.push(id);
    const kind = row.kind === undefined || row.kind === null ? 'other' : row.kind;
    if (!FACT_KINDS.includes(kind)) {
      throw new PlanInputError('PLAN_INPUT_FACT', `facts[${index}].kind 必须是 ${FACT_KINDS.join(' / ')} 之一。`, { field: `facts[${index}].kind` });
    }
    if (!CLAIM_KINDS.includes(row.claim_kind)) {
      throw new PlanInputError('PLAN_INPUT_FACT',
        `facts[${index}].claim_kind 必须是 ${CLAIM_KINDS.join(' / ')} 之一（fact=实测事实，inference=推断，unknown=未知）。`,
        { field: `facts[${index}].claim_kind` });
    }
    const sha256 = optionalText(row.sha256, { field: `facts[${index}].sha256`, max: 64 });
    if (sha256 !== undefined && !/^[a-f0-9]{64}$/i.test(sha256)) {
      throw new PlanInputError('PLAN_INPUT_FACT', `facts[${index}].sha256 必须是 64 位十六进制。`, { field: `facts[${index}].sha256` });
    }
    const refs = key => optionalArray(row[key], { field: `facts[${index}].${key}`, max: 40 })
      .map((item, itemIndex) => requiredText(item, { field: `facts[${index}].${key}[${itemIndex}]`, max: 100 }));
    return {
      id,
      kind,
      claim_kind: row.claim_kind,
      source: requiredText(row.source, { field: `facts[${index}].source`, max: 500 }),
      sha256: sha256 === undefined ? undefined : sha256.toLowerCase(),
      text: requiredText(row.text, { field: `facts[${index}].text`, max: limits.maxFactText }),
      corrects: refs('corrects'),
      retracts: refs('retracts'),
    };
  });
  const known = new Set(ids);
  for (const fact of draft) {
    for (const key of ['corrects', 'retracts']) {
      for (const target of fact[key]) {
        if (target === fact.id) throw new PlanInputError('PLAN_INPUT_FACT', `facts 里 ${fact.id} 不能${key === 'corrects' ? '纠正' : '撤回'}自己。`, { field: `facts.${fact.id}.${key}` });
        if (!known.has(target)) {
          throw new PlanInputError('PLAN_INPUT_FACT', `facts 里 ${fact.id}.${key} 指向不存在的事实 id：${target}。`, { field: `facts.${fact.id}.${key}` });
        }
      }
    }
  }
  return draft;
}

/**
 * 归一化方案/执行结果。状态必须是四选一：缺测与失败不能混成"没成功"。
 * @param {unknown} raw - 原始 outcomes。
 * @param {object} limits - 限额。
 * @returns {object[]} 归一后的结果数组。
 */
function normalizeOutcomes(raw, limits) {
  const seen = new Set();
  return optionalArray(raw, { field: 'outcomes', max: limits.maxOutcomes }).map((row, index) => {
    if (!isRecord(row)) throw new PlanInputError('PLAN_INPUT_OUTCOME', `outcomes[${index}] 必须是对象。`, { field: `outcomes[${index}]` });
    const id = optionalText(row.id, { field: `outcomes[${index}].id`, max: 100 }) ?? `O${index + 1}`;
    if (seen.has(id)) throw new PlanInputError('PLAN_INPUT_OUTCOME', `outcomes 的 id 重复：${id}。`, { field: `outcomes[${index}].id` });
    seen.add(id);
    if (!OUTCOME_STATUS.includes(row.status)) {
      throw new PlanInputError('PLAN_INPUT_OUTCOME',
        `outcomes[${index}].status 必须是 ${OUTCOME_STATUS.join(' / ')} 之一（未跑与失败不是同一件事）。`,
        { field: `outcomes[${index}].status` });
    }
    const claimKind = row.claim_kind === undefined || row.claim_kind === null ? 'fact' : row.claim_kind;
    if (!CLAIM_KINDS.includes(claimKind)) {
      throw new PlanInputError('PLAN_INPUT_OUTCOME',
        `outcomes[${index}].claim_kind 必须是 ${CLAIM_KINDS.join(' / ')} 之一。`, { field: `outcomes[${index}].claim_kind` });
    }
    let metrics;
    if (row.metrics !== undefined && row.metrics !== null) {
      const encoded = typeof row.metrics === 'string' ? row.metrics : JSON.stringify(row.metrics);
      if (typeof encoded !== 'string') throw new PlanInputError('PLAN_INPUT_OUTCOME', `outcomes[${index}].metrics 无法序列化。`, { field: `outcomes[${index}].metrics` });
      if (encoded.length > 8000) throw new PlanInputError('PLAN_INPUT_OUTCOME', `outcomes[${index}].metrics 超过 8000 字符。`, { field: `outcomes[${index}].metrics` });
      metrics = row.metrics;
    }
    return {
      id,
      experiment: optionalText(row.experiment, { field: `outcomes[${index}].experiment`, max: 200 }),
      status: row.status,
      claim_kind: claimKind,
      summary: requiredText(row.summary, { field: `outcomes[${index}].summary`, max: limits.maxOutcomeSummary }),
      metrics,
      evidence: optionalText(row.evidence, { field: `outcomes[${index}].evidence`, max: 4000 }),
      at: optionalText(row.at, { field: `outcomes[${index}].at`, max: 40 }),
    };
  });
}

/**
 * 归一化审阅原文：原文必须原样带进来（不截断、不改写），id 用来对齐 review_handling；
 * about_version 声明这条意见针对哪一版方案（绑定到被审版本）。
 * @param {unknown} raw - 原始 review_feedback。
 * @param {object} limits - 限额。
 * @returns {object[]} 归一后的审阅数组。
 */
function normalizeReviews(raw, limits) {
  const seen = new Set();
  return optionalArray(raw, { field: 'review_feedback', max: limits.maxReviews }).map((row, index) => {
    if (!isRecord(row)) throw new PlanInputError('PLAN_INPUT_REVIEW', `review_feedback[${index}] 必须是对象。`, { field: `review_feedback[${index}]` });
    const id = requiredText(row.id, { field: `review_feedback[${index}].id`, max: 100 });
    if (seen.has(id)) throw new PlanInputError('PLAN_INPUT_REVIEW', `review_feedback 的 id 重复：${id}。`, { field: `review_feedback[${index}].id` });
    seen.add(id);
    const verdict = row.verdict === undefined || row.verdict === null ? undefined : row.verdict;
    if (verdict !== undefined && !REVIEW_VERDICTS.includes(verdict)) {
      throw new PlanInputError('PLAN_INPUT_REVIEW', `review_feedback[${index}].verdict 必须是 ${REVIEW_VERDICTS.join(' / ')} 之一。`, { field: `review_feedback[${index}].verdict` });
    }
    return {
      id,
      source: requiredText(row.source, { field: `review_feedback[${index}].source`, max: 200 }),
      verdict,
      about_version: optionalText(row.about_version, { field: `review_feedback[${index}].about_version`, max: 200 }),
      text: requiredText(row.text, { field: `review_feedback[${index}].text`, max: limits.maxReviewText }),
      at: optionalText(row.at, { field: `review_feedback[${index}].at`, max: 40 }),
    };
  });
}

/**
 * 校验并归一化工具入参。
 * 顶层是硬白名单：只认 design / facts / outcomes / review_feedback，多一个键就拒（不静默丢弃，
 * 因为静默丢弃会让主会话误以为历史已经传进去了）。
 * @param {unknown} raw - 工具参数。
 * @param {object} [overrides] - 限额覆盖（测试用）。
 * @returns {{design: object, facts: object[], outcomes: object[], review_feedback: object[]}} 归一化输入。
 */
export function validatePlanInput(raw, overrides = {}) {
  const limits = { ...INPUT_LIMITS, ...overrides };
  if (!isRecord(raw)) throw new PlanInputError('PLAN_INPUT_NOT_OBJECT', 'propose_experiment_plan 的参数必须是 JSON 对象。');
  const keys = Object.keys(raw);
  const forbidden = keys.filter(key => FORBIDDEN_INPUT_KEYS.includes(key));
  if (forbidden.length > 0) {
    throw new PlanInputError('PLAN_INPUT_FORBIDDEN_KEY',
      `禁止把父会话历史/聊天/工具输出整段传给方案作者：${forbidden.join('、')}。`
      + '设计会话只收 design（设计委托：实验类型 + 用户四类意图与主 agent 完整理解）、facts（带来源与认识论状态的事实）、outcomes（方案/执行结果）、review_feedback（审阅原文）。',
      { extraKeys: forbidden });
  }
  const unknown = keys.filter(key => !INPUT_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new PlanInputError('PLAN_INPUT_EXTRA_KEY',
      `不接受额外参数键：${unknown.join('、')}。允许的顶层键只有 ${INPUT_KEYS.join('、')}。`,
      { extraKeys: unknown });
  }
  const input = {
    design: normalizeDesign(raw.design, limits),
    facts: normalizeFacts(raw.facts, limits),
    outcomes: normalizeOutcomes(raw.outcomes, limits),
    review_feedback: normalizeReviews(raw.review_feedback, limits),
  };
  const baseline = input.design.baseline_version;
  if (baseline !== undefined) {
    for (const review of input.review_feedback) {
      if (review.about_version !== undefined && review.about_version !== baseline) {
        throw new PlanInputError('PLAN_INPUT_REVIEW_VERSION',
          `审阅 ${review.id} 声明针对 ${review.about_version}，但本轮被审基线是 ${baseline}：审阅意见必须绑定同一版本。`,
          { field: `review_feedback.${review.id}.about_version` });
      }
    }
  } else {
    // 审阅说"针对某版本"却不给基线：等于把意见绑到一个本轮无法核对的版本上，直接拒。
    const declared = input.review_feedback.filter(review => review.about_version !== undefined);
    if (declared.length > 0) {
      throw new PlanInputError('PLAN_INPUT_REVIEW_VERSION',
        `审阅 ${declared.map(review => review.id).join('、')} 声明了 about_version，但 design.baseline_version 缺失：`
        + '审阅意见必须与被审版本一起给出（外部已有被审版本请按真实版本填 design.baseline_version；没有被审版本则不要带 about_version）。',
        { field: 'design.baseline_version' });
    }
  }
  const chars = JSON.stringify(input).length;
  if (chars > limits.maxPromptChars) {
    throw new PlanInputError('PLAN_INPUT_TOO_LARGE',
      `本轮输入 ${chars} 字符超过 ${limits.maxPromptChars} 上限：请分批或先收敛事实条目，不要删掉审阅原文。`,
      { chars, limit: limits.maxPromptChars });
  }
  return Object.freeze(input);
}

/**
 * 首轮规则：固定研究纪律与边界。只在首轮发送（续接轮会话里已经有过）。
 * ⚠️ 只改这里不够：已续接的旧会话首轮收到的是旧要求，所以「职责边界」已单独抽成 PLAN_SCOPE 每轮随发。
 */
export const PLAN_RULES = '你是本项目的独立方案作者会话。唯一任务：按本条消息给的材料写出可送审的「完整研究方案（研究框架）最终稿」。\n'
  + '边界（硬性）：\n'
  + '- 你没有工具：不能读文件、不能执行命令、不能开机、不能联网、不能提交或发布。不要声称读过任何文件，也不要声称做过实验。\n'
  + '- 你看不到主会话的聊天与父会话历史；但同一设计工作流续接时**可以使用你自己此前收到的设计材料与你自己的历史答复**。本轮与本设计工作流此前收到的有效材料都没给的数字、路径、结论一律当未知；较新的纠正 / 撤回优先，不编造、不补全。\n'
  + '- 只处理本设计工作流内的四类材料：设计委托、设计事实、方案/执行结果、审阅原文。\n'
  + '- 本角色不授予执行权限：只使用影响研究设计的真实约束，不编造授权；执行授权的核查与记录、开机与执行手续归主 agent，研究正文不要求授权台账。关注 / 偏好 / 问题本身不等于执行批准。\n'
  + '- 事实 / 推断 / 未知必须分开：claim_kind=fact 才能当已知条件；claim_kind=inference 必须写成推断并给依据；claim_kind=unknown 必须保留为待测未知，⛔ 不得当已知、不得用推测填上。\n'
  + '- 纠正与撤回优先：被 corrects 覆盖的旧条目以新条目为准；被 retracts 撤回的条目⛔ 不得再作为判据、预算或结论的依据；每条都要在 corrections 里写清处置（corrections 只能引用本轮 facts 里已给出的 id）。\n'
  + '- 方案里新发现的未知不是"原材料事实"：写进 open_questions（或 plan 的未知分支），⛔ 不要给它编 fact id 塞进 corrections。\n'
  + '- 用户意图以【主 agent 对用户意图的完整理解】为工作目标；与用户原话冲突时先在 interpretation_check 里指出冲突，不得自行换成别的目标。⛔ 不要用实验类型代替用户意图。\n'
  + '- interpretation_check 必须自洽：写了冲突（conflicts 非空）就是没对齐，aligned 必须为 false；确实没有冲突时写 aligned=true 且 conflicts=[]。⛔ 不要写 aligned=true 又给 conflicts。\n'
  + '- 你只负责研究框架，不负责实现：具体代码、脚本、函数/字段、配置键、argv、工具选型、命令与**工具/命令级执行顺序**都由主 agent 在实现阶段决定，⛔ 不要在正文里指定，也不要写"先调哪个工具"。\n'
  + '- 但研究设计里的次序仍由你定：实验阶段先后、随机化、交叉与配对的执行次序，只要会影响解释就必须写清——那是研究设计，不是工程排程。\n'
  + '- 可以引用已给事实里的真实来源路径、产物名、模型与算法标识用于溯源；这不等于指定实现。\n'
  + '- 判据落在可观察的研究口径上：观察什么现象或读数、用哪个指标、指标怎么定义与计算、读到什么算支持/否定/无法判断。确认性实验给阈值与基线；探索性实验只给观察与判定边界。⛔ 不要求把判据钉到某个实现位置（哪个函数、哪个字段、哪份文件）。\n'
  + '- 研究参数仍由你规定：题数与样本、分母与排除条件、重复次数、阈值、基线、机时与预算上界、对照组与比较结构怎么设。平台、具体包、具体机器只在①主 agent 已在 facts 里给定，或②研究有效性/可解释性要求必须写（例如必须同装置、同包才可比）时才写；⛔ 不要替主 agent 选工程平台或指定具体包。\n'
  + '- 研究对象例外：某模型/算法/工具本身就是干预变量或对照对象时（如比较 A/B 两种工具策略），你可以定义 A/B 的研究身份与预期行为；这是把它当研究对象，不是替主 agent 定工程落地。\n'
  + '- 小样先行（研究口径）：写清先在小样本上观察什么、什么条件下⛔ 不扩大；具体选哪一题、从哪个产物/文件读数、用哪条命令与参数，由主 agent 决定，不属研究正文。\n'
  + '- 审阅原文逐条处理：能改的写清改在哪；不同意的写清理由与依据；暂不改的写原因。实现/工具/命令层面的意见用 decision=deferred_to_main（处置写「交主 agent 在实现阶段处理」，绑定只记录处置、不代表你批准或放行）。不得改写、合并或省略审阅原文。\n'
  + '- 你写的是最终稿：主 agent 会整份接收研究框架后自己选工具补全实现并送审，所以正文必须自足，⛔ 不得要求主 agent 补写研究内容或用"见上文"代替；反过来，主 agent ⛔ 不得代改你的**研究语义**（研究问题/假设/干预/比较/指标/解释边界）；纯措辞修正按既有 `wording_only` 流程由主 agent 自查，不必回你。\n';

/**
 * 每轮都发的职责边界（2026-11-28 用户裁定：方案只负责研究框架，具体实现交主 agent 用任意工具）。
 * ⚠️ 必须每轮发：同一设计工作流续接时，旧会话首轮收到的是旧规则（判据要指到实现函数/字段、要交实现清单），
 * 只在 PLAN_RULES 里改对已续接的会话无效。这段显式声明覆盖那些旧要求，不新建身份、不重置历史。
 */
export const PLAN_SCOPE = '【职责边界（每轮生效）】下面每条本轮都适用，并**覆盖**此前轮次里与实现分工冲突的旧要求'
  + '（包括首轮规则里"判据要能指到哪份实现、哪个函数/字段"与"执行参数、实现文件清单"）：\n'
  + '- 你只写研究框架：研究问题与目标、待否定假设、对照与比较、变量与操作化、样本/题数与分母与排除条件、指标定义、判定边界与适用条件、结果分支、证据需求、研究约束（含明确不做什么）、小样先行的观察与不扩大条件。\n'
  + '- 权限口径（覆盖旧规则里"按授权来源、范围与前置约束记录"那条）：只使用影响研究设计的真实约束，不编造授权；执行授权的核查与记录、开机与执行手续归主 agent，研究正文不要求授权台账。关注/偏好/问题不等于批准。\n'
  + '- 你不写实现：⛔ 不指定代码文件、函数/字段、配置键、argv、工具、命令、工具与命令级执行顺序、目录布局；想到的实现思路不写进正文。实现由主 agent 自己选任意工具决定。\n'
  + '- 例外与溯源：实验阶段先后、随机化、交叉/配对次序若影响解释，由你写清（属研究设计）；可以引用 facts 里已给的来源路径、产物名、模型与算法标识用于溯源，这不等于指定实现。\n'
  + '- 研究对象例外：某个模型/算法/工具**本身就是干预变量或对照对象**时（例如要比较 A/B 两种工具策略），你可以定义它的研究身份与预期行为（A 是什么、B 是什么、两者差在哪、预期各自表现出什么）；这只是把它当研究对象来定义，⛔ 不是替主 agent 定工程落地方式。\n'
  + '- 研究参数仍归你：题数与样本、分母与排除、重复次数、阈值与基线、机时与预算上界、对照组与比较结构怎么设，这些是研究框架，必须写清。平台、具体包、具体机器只在 facts 已给定或研究有效性/可解释性要求必须写时才写；⛔ 不要替主 agent 选工程平台或指定具体包。\n'
  + '- 实现自由不等于绕过受控入口：你不判断也不授予权限；⛔ 不要暗示"换一套工具或命令就能绕开"开机、远端执行、训练启动、评测、运行时变更的既有授权入口。这些动作由主 agent 在实现阶段写进计划并过审后才执行。\n'
  + '- 分工不反转：主 agent ⛔ 不得代改你的**研究语义**（研究问题/假设/干预/比较/指标/解释边界）；纯措辞修正按既有 `wording_only` 流程由主 agent 自查，不必回你。你也⛔ 不得要求他补写研究内容。一般工程选择由主 agent 自行决定，**无须**列为研究未决、也不用等他来问你；他负责把你的研究框架落成实现并执行。\n'
  + '- 小样先行按研究口径：写清先在小样本上观察什么、什么条件下⛔ 不扩大；具体选哪一题、从哪个产物/文件读数、用哪条命令与参数由主 agent 定，不属研究正文（⛔ 不要求另交工程意义的"1 题冒烟计划"）。\n'
  + '- 历史不动：此前旧稿里已写的实现清单或执行参数原样留在历史里，不要重写或删除；从本轮起按上述分工写新内容。\n'
  + '- 审阅也按同一分工：实现/工具/命令层面的审阅意见仍要逐条进 review_handling，`decision` 用 `deferred_to_main`（`how` 写「交主 agent 在实现阶段处理」）——这只记录处置去向，**不是批准、不是放行**，也⛔ 不要为满足这类意见在研究正文里补工程清单、argv 或命令；研究实质意见才由你在正文修订（accepted / rejected / partial）。\n';

/** 每轮都发的返回格式契约（避免续接轮忘记结构）。 */
export const PLAN_CONTRACT = '【返回格式】只返回一个 JSON 对象，不要代码围栏、不要任何前后缀解释。顶层恰好这些键：\n'
  + '{\n'
  + '  "version": "本轮方案版本，必须是 v<整数>（如 v2）；轮次由【版本约束】给定",\n'
  + '  "plan": { ... 完整研究框架正文（最终稿）... },\n'
  + '  "changes": [{"path": "research.hypothesis", "from": "改前原文", "to": "改后原文", "why": "为什么改"}],\n'
  + '  "rationale": "关键取舍：为什么这样设计判据、对照、题数与预算；含纠正/撤回如何影响本轮设计",\n'
  + '  "open_questions": ["仍未决、需要谁决定、影响什么"],\n'
  + '  "review_handling": [{"feedback_id": "R1", "decision": "accepted|rejected|partial|deferred_to_main", "how": "改在哪 / 为什么不同意 / 为什么暂不改 / 交主 agent 在实现阶段处理"}],\n'
  + '  "corrections": [{"fact_id": "F2", "effect": "used|corrected|excluded|unknown", "note": "这条旧事实在本轮怎么用 / 为什么排除"}],\n'
  + '  "interpretation_check": {"restated_goal": "用一句话复述你按主 agent 理解写的目标", "aligned": true, "conflicts": []}\n'
  + '}\n'
  + '规则：\n'
  + '- plan 必须是完整研究框架正文：研究问题与目标、待否定假设、对照与比较、变量与操作化、样本/题数与分母与排除条件、指标定义、判定边界（确认性给阈值与基线，探索性给观察与判定边界）、结果分支（支持/否定/无法判断/冒烟不符各一支）、证据需求（要观察到什么读数或现象、以什么形式留证才算法证据）、研究约束（机时与预算上界、明确不做什么）、小样先行的观察项与不扩大条件（研究口径：⛔ 不要求写选哪一题/读哪个文件/用哪条命令的工程冒烟计划）。\n'
  + '- ⛔ plan 不写实现：不指定代码文件/函数/字段/argv/配置键/工具/命令/工具与命令级执行顺序/目录布局；"怎么实现"由主 agent 自己选任意工具决定。一般工程选择由主 agent 自行决定，**无须**写进 open_questions，也不用等他来问；只有会影响可行性/有效性/可解释性的未知前提才列 open_questions（或 plan 的未知分支）。\n'
  + '- 研究设计里的次序仍要写：实验阶段先后、随机化、交叉/配对次序影响解释时必须写清。可以引用 facts 里已给的来源路径、产物名与模型/算法标识用于溯源，这不构成"指定实现"。\n'
  + '- 研究对象例外：模型/算法/工具本身就是干预变量或对照对象时（如比较 A/B 两种工具策略），可以定义它的研究身份与预期行为（A/B 各是什么、差在哪、预期表现）；⛔ 不是替主 agent 定工程落地方式。\n'
  + '- plan 里不得出现"见上文""同上""见聊天记录""由主会话补充"这类占位；也不得只给文件路径或文件名代替正文。\n'
  + '- changes 逐项对照【版本约束】里的基线版本；首次且无外部基线时写 []，有外部基线时对照外部基线，不要编造改前值。\n'
  + '- review_handling 必须覆盖本条消息里每一条审阅原文的 id（没有审阅原文时写 []）。实现/工具/命令层意见用 decision=deferred_to_main：只记录「交主 agent 在实现阶段处理」，⛔ 不构成批准、不构成放行、也不代表你改过研究正文。\n'
  + '- corrections 必须覆盖：所有被撤回（retracts）的事实、所有 claim_kind=unknown 的事实、所有被纠正（corrects）的旧事实；被撤回的 effect 必须是 excluded，未知的 effect 必须是 unknown，不得静默当成已知。\n'
  + '- corrections 的 fact_id 只能用本轮 facts 里已有的 id（如 F1、F2）；⛔ 不要自造 id（U1 之类）或把方案里新发现的未知塞进 corrections —— 那些放 open_questions。\n'
  + '- interpretation_check 必须填且自洽（宿主机核）：aligned=true ⇔ conflicts=[]；只要写了一条冲突（哪怕只影响口径或措辞），aligned 必须是 false，并在 conflicts 里写清冲突点与影响。aligned=false 却不写冲突无法被推定——宿主不会替你编冲突，该轮不会被接收。aligned 与 conflicts 矛盾时按 conflicts 判定并记录你原报的值。\n'
  + '- open_questions 没有就写 []，不要为凑数编问题。\n';

/**
 * 收集事实层面的纠正/撤回关系，供提示词显式标注与结果校验共用。
 * @param {object[]} facts - 归一化事实。
 * @returns {{corrected: Map<string,string[]>, retracted: Map<string,string[]>, mustExplain: Set<string>}} 关系表。
 */
export function factRelations(facts) {
  const corrected = new Map();
  const retracted = new Map();
  const mustExplain = new Set();
  for (const fact of facts) {
    for (const target of fact.corrects) {
      const list = corrected.get(target) ?? [];
      list.push(fact.id);
      corrected.set(target, list);
    }
    for (const target of fact.retracts) {
      const list = retracted.get(target) ?? [];
      list.push(fact.id);
      retracted.set(target, list);
      mustExplain.add(target);
    }
    if (fact.claim_kind === 'unknown') mustExplain.add(fact.id);
  }
  return { corrected, retracted, mustExplain };
}

/**
 * 拼一段「事实/结果/审阅」文本块。
 * @param {object} input - 归一化输入。
 * @param {{previousVersion?: string, expectedVersion?: string}} [version] - 版本约束。
 * @returns {string} 材料正文。
 */
function materialBlock(input, version = {}) {
  const { design, facts, outcomes, review_feedback: reviews } = input;
  const relations = factRelations(facts);
  const lines = [];
  lines.push('【设计委托】');
  lines.push(`- 设计工作流：${design.workflow_id}（实验：${design.experiment}）`);
  lines.push(`- 实验类型（只决定判据写法）：${design.experiment_kind}`);
  lines.push(`- 本轮目标：${design.objective}`);
  lines.push('- 本轮交付：研究框架正文（研究问题/假设/对照/变量/样本/指标定义/判定边界/结果分支/证据需求/研究约束）；工程实现不由你写。');
  if (design.deliverable !== undefined) lines.push(`- 主 agent 的交付物要求：${design.deliverable}`);
  if (design.baseline_version !== undefined) lines.push(`- 被审基线版本：${design.baseline_version}`);
  if (design.constraints.length > 0) {
    lines.push('- 硬约束（不得违反）：');
    for (const item of design.constraints) lines.push(`  · ${item}`);
  }
  lines.push('');
  lines.push('【版本约束】');
  lines.push(`- 本设计工作流上一有效版：${version.previousVersion ?? '无（本轮首次写作）'}`);
  if (version.previousVersion === undefined && design.baseline_version !== undefined) {
    lines.push(`- 外部被审基线：${design.baseline_version}（主 agent 提供的既有方案，全文见 facts/outcomes；它不是本工作流产出的版本）`);
  }
  lines.push(`- 本轮必须返回的 version：${version.expectedVersion ?? 'v1'}（作者内部修订号，首次写作从 v1 起，与外部基线编号无关）`);
  lines.push(`- 本轮必须声明的 baseline_version：${design.baseline_version ?? '无（首次且没有外部基线时不填）'}`);
  lines.push('- 版本必须与上面完全一致（内部修订号唯一且严格递增）；不一致的结果不会被接收。');
  lines.push('');
  lines.push('【用户意图（来自人的原话，逐条带来源；⛔ 不要用实验类型代替）】');
  const intentSections = [
    ['硬要求（hard_requirements）', design.user_intent.hard_requirements],
    ['倾向 / 偏好（preferences）', design.user_intent.preferences],
    ['探索性问题（exploratory_questions）', design.user_intent.exploratory_questions],
  ];
  for (const [title, items] of intentSections) {
    lines.push(`- ${title}：`);
    if (items.length === 0) lines.push('  （无）');
    for (const item of items) lines.push(`  · 「${item.quote}」——来源：${item.source}`);
  }
  lines.push('- 主 agent 对用户意图的完整理解（工作目标；冲突要指出）：');
  lines.push(design.user_intent.main_interpretation.text);
  if (design.user_intent.main_interpretation.sources.length > 0) {
    lines.push(`  （理解依据：${design.user_intent.main_interpretation.sources.join('、')}）`);
  }
  lines.push('');
  lines.push(`【设计事实】（共 ${facts.length} 条；由主会话提供并标注来源。你无工具，不得声称读取文件）`);
  for (const fact of facts) {
    const meta = [`来源=${fact.source}`, `来源类型=${fact.kind}`, `认识论=${fact.claim_kind}`];
    if (fact.sha256 !== undefined) meta.push(`sha256=${fact.sha256}`);
    if (fact.corrects.length > 0) meta.push(`纠正=${fact.corrects.join('、')}`);
    if (fact.retracts.length > 0) meta.push(`撤回=${fact.retracts.join('、')}`);
    if (relations.corrected.has(fact.id)) meta.push(`已被=${relations.corrected.get(fact.id).join('、')} 纠正`);
    if (relations.retracted.has(fact.id)) meta.push(`已被=${relations.retracted.get(fact.id).join('、')} 撤回（⛔ 不得再作依据）`);
    lines.push(`${fact.id} [${meta.join(' · ')}]`);
    lines.push(fact.text);
    lines.push('');
  }
  lines.push(`【方案 / 执行结果】（共 ${outcomes.length} 条；未跑与失败是两件事，不得混写）`);
  if (outcomes.length === 0) lines.push('（本轮没有已执行结果。）');
  for (const outcome of outcomes) {
    const meta = [`状态=${outcome.status}`, `认识论=${outcome.claim_kind}`];
    if (outcome.experiment !== undefined) meta.push(`实验=${outcome.experiment}`);
    if (outcome.at !== undefined) meta.push(`时间=${outcome.at}`);
    lines.push(`${outcome.id} [${meta.join(' · ')}]`);
    lines.push(`摘要：${outcome.summary}`);
    if (outcome.metrics !== undefined) lines.push(`指标：${typeof outcome.metrics === 'string' ? outcome.metrics : JSON.stringify(outcome.metrics)}`);
    if (outcome.evidence !== undefined) lines.push(`证据：${outcome.evidence}`);
    lines.push('');
  }
  lines.push(`【审阅原文】（共 ${reviews.length} 条；逐条处理，原文不得改写）`);
  if (reviews.length === 0) lines.push('（本轮没有审阅意见。）');
  for (const review of reviews) {
    const meta = [`来源=${review.source}`];
    if (review.verdict !== undefined) meta.push(`严重度=${review.verdict}`);
    if (review.about_version !== undefined) meta.push(`针对版本=${review.about_version}`);
    if (review.at !== undefined) meta.push(`时间=${review.at}`);
    lines.push(`${review.id} [${meta.join(' · ')}]`);
    lines.push(review.text);
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * 构建本轮提示词。
 * @param {object} input - validatePlanInput 的结果。
 * @param {{fresh?: boolean, turn?: number, previousVersion?: string, expectedVersion?: string}} [options]
 *   fresh=false 表示同一设计工作流的续接轮；previousVersion/expectedVersion 是本轮版本约束。
 * @returns {{text: string, fresh: boolean, expectedVersion: string}} 提示词。
 */
export function planPrompt(input, options = {}) {
  const fresh = options.fresh !== false;
  const turn = Number.isInteger(options.turn) && options.turn > 0 ? options.turn : undefined;
  const expectedVersion = options.expectedVersion ?? 'v1';
  const head = fresh
    ? PLAN_RULES
    : `同一设计工作流续接${turn === undefined ? '' : `（第 ${turn} 轮）`}：此前材料与你的答复在同一会话里。`
      + '本轮材料仍在下文全文给出，一律以本条消息为准；与旧材料冲突时指出冲突并说明采用哪一份。'
      + '（首轮收到的是旧规则时，以本条的【职责边界】为准。）\n';
  const body = materialBlock(input, { previousVersion: options.previousVersion, expectedVersion });
  // 职责边界每轮都发（含首轮）：已续接的旧会话只在首轮见过旧规则，光改 PLAN_RULES 对它无效。
  return { text: `${head}\n${PLAN_SCOPE}\n${body}\n${PLAN_CONTRACT}`, fresh, expectedVersion };
}
