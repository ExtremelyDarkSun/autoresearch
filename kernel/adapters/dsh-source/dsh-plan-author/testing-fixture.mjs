// LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
// GENERATED-BY: plan-author-export (DSH agent, 2026-11-28)
// LAST-EDIT: 实现子会话（父 session-<UUID>，2026-11-28 15:58 +08:00）。
//   SAMPLE_PLAN 改成**纯研究框架**（研究问题/假设/对照/变量/样本/指标定义/判定边界/分支/证据需求/研究约束/
//   1 题冒烟），**不含** implementation / 文件清单 / execution_argv——用来证明「没有实现清单也算完整交付」。
// PREVIOUS-LAST-EDIT: plan-author-export (DSH agent, 2026-11-28)。夹具跟随新输入契约：实验类型 + 用户四类意图、
//   事实的 claim_kind/corrects/retracts、审阅 about_version；子会话输出按提示词里的版本约束与审阅 id 生成，
//   并支持跨实例共享 persisted 事件以模拟插件热重载后的冷恢复。
// PURPOSE: plan-author 的离线夹具：按真实宿主契约建模（startContinuable 独立 spawn / sendMessage 冷续接 /
//          drain 释放 / 只读沙箱 / 模型工具表），不联网、不调用真实模型。只给测试用。
// ORIGIN: install/dsh-status-review/continuable.test.mjs 的夹具形状 + 本插件真实接线需求；
//         用户 2026-11-28 裁定「方案只负责研究框架，具体实现交主 agent 用任意工具」。
// CUMULATIVE-DELTA: 本版把默认方案从「实现就绪」改成「研究框架」，实现类字段整体移出示例（不是改成可空）。
import { randomUUID } from 'node:crypto';

/**
 * 一份足够长的默认研究框架（序列化后远超 400 字符），只用于测试。
 * ⚠️ 刻意不含 `implementation` / 文件清单 / `execution_argv`：交付研究框架不需要它们（2026-11-28 用户裁定）。
 */
export const SAMPLE_PLAN = {
  research: {
    question: '把编辑后自检提前到第一次编辑之前，能不能抬高 FP2 该题的首次通过率？',
    hypothesis: '把编辑后自检提前到第一次编辑之前，能把 FP2 该题首次通过率从 0.32 提到 0.5 以上（可被读数否定）。',
    comparison: {
      control: '同题同装置的历史基线（改前构建单次实测）',
      treatment: '改后构建：自检在第一次编辑前触发',
      design: '单腿 + 同题历史基线；不设同包副本腿',
    },
    variables: {
      independent: '自检触发时机（第 3 次编辑后 → 第 1 次编辑前）',
      dependent: '该题首次通过率',
      controls: '同题同装置同题单；判分对象是评分真正跑的那份',
    },
    sample: { n: 8, unit: '题', denominator: '有效跑完的题', exclusion: '超时截断、零有效样本不计入分母' },
    criterion: {
      kind: 'confirmatory',
      measure: '首次通过率（8 题）',
      definition: '通过题数 / 有效题数；8 题分辨率约 1/8',
      threshold: 0.5,
      baseline: '同题单次实测 0.32',
      rationale: '基线 0.32 来自同题单次实测；8 题的分辨率约 1/8，0.5 是当前预算内可达且与历史同尺。',
      interpretation: '≥0.5 且无同类题回归才算支持；<0.5 或出现同类题回归算否定；零有效样本/超时截断/日志缺失算无法判断。',
    },
    branches: {
      support: '首次通过率 ≥0.5 且无回归。',
      deny: '<0.5，或出现同类题回归。',
      unknown: '零有效样本、超时截断或日志缺失时判无法判断，不写成失败。',
      smoke_mismatch: '冒烟观察到的采用/参数/返回任一不符即停，不扩大。',
    },
    evidence_requirements: {
      adopt: '要能观察到自检在第一次编辑之前真的被触发',
      params: '要能观察到此题实际使用的实验标识与题号就是本轮设定的那份',
      returns: '结果里出现首次通过率这一量',
      form: '读数与判定逐条留证，口径可被第三方复算',
    },
    constraints: [{ text: '单次实验机时不超过 2 小时；不新增审计次数。' }],
    not_doing: ['不改判分题单', '不新增审计次数', '不为省预算缩小样本后仍声称分辨率'],
  },
  smoke: {
    pick: 'FP2 第 3 题（最可能触发该机制的一题）',
    observe: '观察三样：自检是否在第一次编辑前被采用、参数是否为本轮设定那份、返回里有没有首次通过率。',
    stop: '三样任一不符就停在 1 题，不扩大、不修正判据。',
    note: '1 题没有分辨率，冒烟读数不进主判据，只决定能不能放大。',
  },
};

/**
 * 默认的会话输出：按提示词里的【版本约束】与【审阅原文】生成合法结果。
 * 测试要精确控制形状时用 options.planFor 覆盖。
 * @param {string} prompt - 本轮提示词。
 * @returns {object} 方案作者输出。
 */
export function defaultPlan(prompt) {
  const version = /本轮必须返回的 version：(v\d+)/.exec(prompt)?.[1] ?? 'v1';
  const reviewIds = [...prompt.matchAll(/^(R\d+) \[/gm)].map(match => match[1]);
  const corrections = [];
  for (const rawLine of prompt.split('\n')) {
    const match = /^(F\d+) \[(.*)\]$/.exec(rawLine.trim());
    if (match === null) continue;
    const [, id, meta] = match;
    if (meta.includes('撤回（')) corrections.push({ fact_id: id, effect: 'excluded', note: '被撤回，不再作判据或预算依据。' });
    else if (meta.includes('认识论=unknown')) corrections.push({ fact_id: id, effect: 'unknown', note: '未知项保留为待测条件，不当已知。' });
    else if (/已被=[^·]*纠正/.test(meta)) corrections.push({ fact_id: id, effect: 'corrected', note: '以纠正后的新事实为准。' });
    else if (meta.includes('纠正=')) corrections.push({ fact_id: id, effect: 'used', note: '本条是纠正后的新事实，按本条使用。' });
  }
  return {
    version,
    plan: SAMPLE_PLAN,
    changes: [],
    rationale: '判据与预算按基线差距组织；未知项保留为待测；被撤回的旧事实不再用作依据。',
    open_questions: ['基线 0.32 的样本量是否足够支撑 0.5 的门槛，需要主 agent 核对历史读数。'],
    review_handling: reviewIds.map(id => ({
      feedback_id: id,
      decision: 'accepted',
      how: '已在判据 rationale 与冒烟计划里写清阈值来源和读法。',
    })),
    corrections,
    interpretation_check: {
      restated_goal: '把编辑后自检提前到第一次编辑之前，在现有审计次数内把首次通过率抬到 0.5 以上。',
      aligned: true,
      conflicts: [],
    },
  };
}

/**
 * 造一个按真实宿主契约工作的假宿主。
 * @param {object} [options] - 夹具开关。
 * @param {string} options.root - 项目根。
 * @param {Map<string, object[]>} [options.persisted] - 跨实例共享的 childId→事件数组（模拟热重载后仍能冷恢复）。
 * @param {boolean} [options.hang] - 子会话永不空闲（验并发拒绝与超时）。
 * @param {string} [options.stopReason] - 本轮结束原因（默认 completed）。
 * @param {boolean} [options.startFail] - startContinuable 直接失败（身份未建立）。
 * @param {boolean} [options.failDrive] - 投递被接受后本轮直接抛错。
 * @param {(prompt: string, child: object) => unknown} [options.planFor] - 按提示词决定子会话输出（返回对象或 JSON 文本）。
 * @param {string[]} [options.parentEvents] - 父会话自己的事件（用于证明方案作者看不到它们）。
 * @param {string[]} [options.injected] - 宿主/别的插件注入到注册表的工具名（不是本子会话的能力）。
 * @param {string} [options.parentId] - 父会话 id（默认 root-plan）。
 * @returns {object} 夹具句柄。
 */
export function createHost(options = {}) {
  const handlers = new Map();
  const definitions = new Map();
  const sections = [];
  const guards = [];
  const children = new Map();
  const persisted = options.persisted ?? new Map();
  const requests = [];
  const prompts = [];
  const modelTools = [];
  const drains = [];
  const interrupts = [];
  const starts = [];
  const effects = [];
  let turn = 0;
  let failures = 0;
  const root = options.root;
  const parent = {
    session: { id: options.parentId ?? 'root-plan', header: { cwd: root }, ownEvents: () => options.parentEvents ?? [] },
    steer() {},
    ctx: {
      inject(_names, callback) {
        callback({
          tools: { register(definition) { definitions.set(definition.name, definition); }, guard(fn) { guards.push(fn); } },
          systemPrompt: { section(section) { sections.push(section); } },
        });
        return { state: 2, dispose: async () => {} };
      },
    },
  };
  const submit = { session: { id: 'submit-child', header: { cwd: root, origin: 'subagent', delegationDepth: 1 } }, ctx: { inject() { throw new Error('不应给子会话注册方案作者'); } } };
  const on = (name, fn) => {
    const list = handlers.get(name) ?? [];
    list.push(fn);
    handlers.set(name, list);
    return () => handlers.set(name, list.filter(candidate => candidate !== fn));
  };
  const emit = async (name, payload) => { for (const fn of handlers.get(name) ?? []) await fn(payload); };
  const sdk = {
    scope: { scopeOf: ctx => ctx.child },
    sandboxPolicy: { setSandboxMode: (session, mode) => session.events.push({ type: 'sandbox/mode', data: { mode } }) },
    agent: { foldConsumedWork: events => ({ end: events.findLast(event => event.type === 'turn/end') }) },
    subagent: { finalAssistantOutput: events => events.findLast(event => event.type === 'assistant/message')?.data.message.content },
  };
  async function materialize(id, allow) {
    const events = persisted.get(id) ?? [];
    persisted.set(id, events);
    const child = { id, session: { id, events, ownEvents: () => [...events], header: { id, parentSession: parent.session.id, origin: 'subagent', delegationDepth: 1, cwd: root, isSeeded: false } }, ctx: {} };
    child.ctx.child = child;
    let allowList = allow ?? [];
    const registry = () => [...allowList, ...(options.injected ?? ['tool_catalog_gap', 'tool_catalog_scaffold'])];
    child.ctx.tools = {
      restrict({ allow: next }) { allowList = next; },
      schemas: () => registry().map(name => ({ name })),
      presentAs(mode) { if (mode !== 'native') throw new Error('呈现模式必须是 native'); },
      guard(fn) { child.guard = fn; },
    };
    child.localHandlers = new Map();
    child.ctx.on = (name, fn) => { child.localHandlers.set(name, fn); };
    child.whenIdle = () => child.work ?? Promise.resolve();
    children.set(id, child);
    await emit('agent/created', { agent: child });
    return child;
  }
  async function drive(child, content) {
    const prompt = content[0].text;
    requests.push({ id: child.id, content });
    prompts.push(prompt);
    child.session.events.push({ type: 'user/message', data: { message: { content } } });
    const assembly = { tools: child.ctx.tools.schemas(child) };
    const visible = await child.localHandlers.get('system-prompt/assemble')(assembly, {}, async () => assembly);
    modelTools.push({ id: child.id, tools: visible.tools.map(tool => tool.name).sort() });
    for (const fn of handlers.get('llm/stream') ?? []) fn({ sessionId: child.id, tools: visible.tools }, () => []);
    if (options.hang) return new Promise(() => {});
    if (options.failWith) throw options.failWith(prompt, child);
    if (options.failDrive && (options.failDriveTimes === undefined || failures++ < options.failDriveTimes)) throw new Error('模拟子会话运行失败');
    const produced = options.planFor === undefined ? defaultPlan(prompt) : options.planFor(prompt, child);
    const text = typeof produced === 'string' ? produced : JSON.stringify(produced);
    child.session.events.push(
      { type: 'step/start', data: { turn: ++turn } },
      { type: 'assistant/message', data: { message: { content: [{ type: 'text', text }] } } },
      { type: 'turn/end', data: { reason: { kind: options.stopReason ?? 'completed' } } },
    );
    return text;
  }
  const ctx = {
    on,
    effect(fn) { effects.push(fn); return () => {}; },
    get: () => undefined,
    agents: {
      get: id => (id === parent.session.id ? parent : children.get(id)),
      list: () => [parent, submit],
      roots: () => [parent],
    },
    subagents: {
      async startContinuable(spec) {
        starts.push(spec.childId);
        if (options.startFail) throw new Error('模拟 startContinuable 失败');
        const child = await materialize(spec.childId, spec.request.toolFilter?.allow ?? []);
        child.work = drive(child, spec.request.prompt);
        child.work.catch(() => {});
        return { childId: spec.childId, messageId: 'initial' };
      },
      async sendMessage(_parent, id, content) {
        const child = children.get(id) ?? await materialize(id, options.allow ?? []);
        child.work = drive(child, content);
        child.work.catch(() => {});
        return 'followup';
      },
      interrupt(id, authority) {
        if (authority?.agent !== parent || authority?.kind !== 'ancestor') throw new Error('interrupt 需要精确活祖先');
        interrupts.push(id);
      },
      async drainContinuableChildren(_parent, ids) {
        drains.push(...ids);
        if (options.drainReject) throw new Error('模拟 drain 失败');
        for (const id of ids) children.delete(id);
      },
    },
  };
  return {
    root, ctx, sdk, parent, submit, handlers, definitions, sections, guards, children, persisted,
    requests, prompts, modelTools, drains, interrupts, starts, effects,
    emit,
    /** 取本会话挂上的工具定义（没挂上返回 undefined）。 */
    tool: () => definitions.get('propose_experiment_plan'),
    /** 造一份合法的最小工具入参（可按需覆盖）。 */
    args: overrides => ({
      design: {
        workflow_id: 'demo-plan',
        experiment: 'demo',
        objective: '为 demo 实验写首版确认性方案。',
        experiment_kind: 'confirmatory',
        user_intent: {
          hard_requirements: [{ source: '用户 2026-11-28 原话', quote: '不许新增审计次数。' }],
          preferences: [{ source: '用户 2026-11-28 原话', quote: '先测 1 题再放大。' }],
          exploratory_questions: [{ source: '用户 2026-11-28 原话', quote: '到底瓶颈在自检时机还是在提示词？' }],
          main_interpretation: {
            text: '把编辑后自检提前到第一次编辑之前，在现有审计次数内抬高首次通过率；先 1 题冒烟确认采用/参数/返回再放大。',
            sources: ['用户 2026-11-28 原话', 'PLAN_AUTHORING.md §0'],
          },
        },
        constraints: ['不新增审计次数'],
      },
      facts: [
        {
          id: 'F1', kind: 'measurement', claim_kind: 'fact',
          source: 'AutoDL实验/实验分析/topics/demo/RESULT.json',
          text: '同题单次首次通过率 0.32（8 题里 2.56 题，实测 2/8 与 3/8 之间）。',
        },
        {
          id: 'F2', kind: 'file', claim_kind: 'fact', sha256: 'a'.repeat(64),
          source: 'AutoDL实验/实验分析/topics/demo/impl/check.py',
          text: '自检函数 pre_edit_check 目前只在第 3 次编辑后调用。',
        },
        {
          id: 'F3', kind: 'quote', claim_kind: 'fact', corrects: ['F2'],
          source: 'AutoDL实验/实验分析/topics/demo/impl/check.py（最新一版）',
          text: '纠正：pre_edit_check 已在第一次编辑前调用，旧描述作废。',
        },
        {
          id: 'F4', kind: 'measurement', claim_kind: 'unknown',
          source: 'temp/demo/run1/result.json',
          text: '第 5 题超时被截断，截断点之前是否已经开始自检未知。',
        },
        {
          id: 'F5', kind: 'quote', claim_kind: 'fact', retracts: ['F2'],
          source: '负责人 2026-11-28 复测记录',
          text: '撤回 F2 的旧结论：那份日志来自改前构建。',
        },
      ],
      outcomes: [
        {
          id: 'O1', experiment: 'demo-run1', status: 'failed', claim_kind: 'fact',
          summary: '第 1 版跑 8 题，首次通过 2 题；第 5 题超时被截断。',
          metrics: { first_pass: 2, total: 8 }, evidence: 'temp/demo/run1/result.json',
        },
      ],
      review_feedback: [
        {
          id: 'R1', source: 'plan_audit', verdict: 'blocking',
          text: '判据阈值没有给基线来源，8 题分辨率与 0.5 的关系未说明。',
        },
        { id: 'R2', source: 'user', verdict: 'nonblocking', text: '别新增审计次数。' },
      ],
      ...overrides,
    }),
  };
}
