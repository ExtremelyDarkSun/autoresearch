// GENERATED-BY: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)
// LAST-EDIT: 实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 15:58 +08:00）。
//   SAMPLE_PLAN 改成**纯研究框架**（研究问题/假设/对照/变量/样本/指标定义/判定边界/分支/证据需求/研究约束/
//   1 题冒烟），**不含** implementation / 文件清单 / execution_argv——用来证明「没有实现清单也算完整交付」。
// PREVIOUS-LAST-EDIT: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)。夹具跟随新输入契约：实验类型 + 用户四类意图、
//   事实的 claim_kind/corrects/retracts、审阅 about_version；子会话输出按提示词里的版本约束与审阅 id 生成，
//   并支持跨实例共享 persisted 事件以模拟插件热重载后的冷恢复。
// PURPOSE: plan-author 的离线夹具：按真实宿主契约建模（startContinuable 独立 spawn / sendMessage 冷续接 /
//          drain 释放 / 只读沙箱 / 模型工具表），不联网、不调用真实模型。只给测试用。
// ORIGIN: 上游续接池夹具（未随本移植携带）的形状 + 本插件真实接线需求；
//         上游 2026-11-28 裁定「方案只负责研究框架，具体实现交主 agent 用任意工具」。
// CUMULATIVE-DELTA: 2026-12-04（r95 多 agent 验收）按宿主契约收紧，只改夹具、不改插件运行期语义：
//   ① `sendMessage` 不再为陌生 childId 凭空造会话（真实宿主只对持久 header 里存在的子会话冷续接）；
//   ② 续接按 child 的 `parentSession` 校验谱系（跨父会话拒，与宿主 authorizeLineage 同口径）；
//   ③ `startContinuable` 校验 `provider=spawn`、childId 必需、同一 childId 已存在则拒（assertChildIdAvailable）；
//      并记录完整 start 规格（startSpecs）与续接调用账（sendCalls），便于验「到底 start 了几次、续接到谁」；
//   ④ 补 `sessions` 注册表（`ctx.get('sessions')`）与 `children`/`childSessions` 两份注册表，让「都已查不到 = 可证已停」
//      可被验证；`interrupt` 对非在驻 child 也拒；
//   ⑤ 支持多根父会话（extraParentIds）、`startFailTimes`/`failDriveTimes`、`omitSessionsRegistry`，
//      并记录宿主实际 restrict 成的白名单（child.restrictedTo）。
//   上一版：本版把默认方案从「实现就绪」改成「研究框架」，实现类字段整体移出示例（不是改成可空）。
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
 * 契约来源（只按宿主公开语义建模，不猜）：
 *  · `startContinuable({provider:'spawn', childId, request:{parent,…}})` —— 必须 spawn（fork 继承上下文不算独立身份）；
 *    同一 childId 已存在时宿主拒绝（continuation-activation 的 `assertChildIdAvailable`）；
 *  · `sendMessage(parent, childId, content)` —— 只能给**宿主已知**的会话发；持久 header 的 `parentSession`
 *    必须等于调用方（宿主 `authorizeLineage`：`subagent "<id>" belongs to another parent session`）；
 *    ⛔ 宿主**不会**因为收到一个陌生 id 就凭空造一个子会话（否则「只存一个 id 再发消息」就能冒充原生续接）；
 *  · `sessions` 注册表（`ctx.get('sessions')`）与 `ctx.agents` 都查不到该 child ⇒ 宿主本进程可证的「已无活运行时」。
 *
 * @param {object} [options] - 夹具开关。
 * @param {string} options.root - 项目根。
 * @param {Map<string, object[]>} [options.persisted] - 跨实例共享的 childId→事件数组（模拟热重载后仍能冷恢复）。
 * @param {Map<string, string>} [options.persistedOwners] - 跨实例共享的 childId→创建它的父会话 id（模拟宿主持久 header）。
 * @param {boolean} [options.hang] - 子会话永不空闲（验并发拒绝与超时）。
 * @param {string} [options.stopReason] - 本轮结束原因（默认 completed）。
 * @param {boolean} [options.startFail] - startContinuable 直接失败（身份未建立）。
 * @param {number} [options.startFailTimes] - 只失败前 N 次 start（验「失败不永久锁死」）。
 * @param {boolean} [options.failDrive] - 投递被接受后本轮直接抛错。
 * @param {number} [options.failDriveTimes] - 只失败前 N 次投递。
 * @param {(prompt: string, child: object) => unknown} [options.failWith] - 投递后抛自定义错误。
 * @param {(prompt: string, child: object) => unknown} [options.planFor] - 按提示词决定子会话输出（返回对象或 JSON 文本）。
 * @param {string[]} [options.parentEvents] - 主父会话自己的事件（用于证明方案作者看不到它们）。
 * @param {Record<string, string[]>} [options.parentEventsById] - 指定父会话自己的事件。
 * @param {string[]} [options.injected] - 宿主/别的插件注入到注册表的工具名（不是本子会话的能力）。
 * @param {string[]} [options.extraParentIds] - 额外的根会话 id（验跨父会话隔离）。
 * @param {boolean} [options.omitSessionsRegistry] - 不提供 sessions 注册表（验「查不到 ≠ 已停」的保守边界）。
 * @param {string} [options.parentId] - 父会话 id（默认 root-plan）。
 * @returns {object} 夹具句柄。
 */
export function createHost(options = {}) {
  const handlers = new Map();
  /** 第一个根会话的工具定义（保持既有 `host.tool()` 形状）。 */
  const definitions = new Map();
  /** 每个父会话自己的工具定义（跨父会话隔离要看各自挂的那一份）。 */
  const toolsByParent = new Map();
  const sections = [];
  const guards = [];
  /** 宿主内存里的活子会话（`ctx.agents` 里查得到的那一份）。 */
  const children = new Map();
  /** 宿主的 session 注册表（`ctx.get('sessions')`）：活运行时消失后也要能在两个注册表里同时查不到。 */
  const childSessions = new Map();
  /** childId → 创建它的父会话 id（模拟 child 持久 header 里的 `parentSession`）。 */
  const owners = options.persistedOwners ?? new Map();
  const persisted = options.persisted ?? new Map();
  const requests = [];
  const prompts = [];
  const modelTools = [];
  const drains = [];
  const interrupts = [];
  /** 保持既有形状：startContinuable 收到的 childId 列表。 */
  const starts = [];
  /** 完整 start 请求规格（provider / childId / toolFilter / prompt / agentOptions）。 */
  const startSpecs = [];
  /** 原生 sendMessage 调用账：{parentId, id, prompt}。 */
  const sendCalls = [];
  const effects = [];
  let turn = 0;
  let failures = 0;
  let startFailures = 0;
  const root = options.root;
  const parentIds = [options.parentId ?? 'root-plan', ...(options.extraParentIds ?? [])];
  /** 所有根会话的 agent（第一个就是 `parent`，保持既有形状）。 */
  const parents = parentIds.map(id => ({
    session: {
      id,
      header: { cwd: root, origin: 'root', delegationDepth: 0 },
      ownEvents: () => (options.parentEventsById?.[id] ?? (id === parentIds[0] ? (options.parentEvents ?? []) : [])),
    },
    steer() {},
    ctx: {
      inject(_names, callback) {
        const own = toolsByParent.get(id) ?? new Map();
        toolsByParent.set(id, own);
        callback({
          tools: {
            register(definition) {
              own.set(definition.name, definition);
              if (!definitions.has(definition.name)) definitions.set(definition.name, definition);
            },
            guard(fn) { guards.push(fn); },
          },
          systemPrompt: { section(section) { sections.push({ ...section, parentId: id }); } },
        });
        return { state: 2, dispose: async () => {} };
      },
    },
  }));
  const parent = parents[0];
  const agentsById = new Map(parents.map(agent => [agent.session.id, agent]));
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
  /**
   * 让一个 child 在宿主里真的「物化」：建成独立会话、有自己的事件日志、登记进两份注册表。
   * ⛔ 只有 startContinuable 受理，或 sendMessage 打到**宿主持久存储里确有其会话**的 childId 才会走到这里；
   *    陌生人 id 不会凭空造出一个会话（否则「只存 id 再发消息」就能冒充原生续接）。
   * @param {string} id - childId。
   * @param {string[]} allow - 子会话的白名单（空 = 没有工具）。
   * @param {string} ownerId - 创建它的父会话 id（写进 child 的持久 header）。
   * @returns {Promise<object>} 子会话 agent。
   */
  async function materialize(id, allow, ownerId) {
    const events = persisted.get(id) ?? [];
    persisted.set(id, events);
    const owner = ownerId ?? parent.session.id;
    owners.set(id, owner);
    const child = { id, session: { id, events, ownEvents: () => [...events], header: { id, parentSession: owner, origin: 'subagent', delegationDepth: 1, cwd: root, isSeeded: false } }, ctx: {} };
    child.ctx.child = child;
    let allowList = allow ?? [];
    /** 记录宿主真的 restrict 成什么（验空工具表用，不是插件自报）。 */
    child.restrictedTo = [...allowList];
    const registry = () => [...allowList, ...(options.injected ?? ['tool_catalog_gap', 'tool_catalog_scaffold'])];
    child.ctx.tools = {
      restrict({ allow: next }) { allowList = [...next]; child.restrictedTo = [...next]; },
      schemas: () => registry().map(name => ({ name })),
      presentAs(mode) { if (mode !== 'native') throw new Error('呈现模式必须是 native'); },
      guard(fn) { child.guard = fn; },
    };
    child.localHandlers = new Map();
    child.ctx.on = (name, fn) => { child.localHandlers.set(name, fn); };
    child.whenIdle = () => child.work ?? Promise.resolve();
    children.set(id, child);
    childSessions.set(id, child.session);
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
    // 宿主的 sessions 注册表：探「本进程还有没有该 child 的活运行时」要靠它 + ctx.agents 两份都查不到。
    // `omitSessionsRegistry` 用来模拟「宿主不提供这份注册表」：此时「查不到」只能算不可判，不能当已停。
    get(name) {
      if (name !== 'sessions' || options.omitSessionsRegistry) return undefined;
      return { get: id => childSessions.get(id) };
    },
    agents: {
      get: id => agentsById.get(id) ?? children.get(id),
      list: () => [...parents, submit],
      roots: () => [...parents],
    },
    subagents: {
      async startContinuable(spec) {
        // 结构不合法（provider 不是 spawn / 缺 id / id 已存在）在记账前就拒：那不算「宿主收到了派工」。
        if (spec?.provider !== 'spawn') throw new Error('续接必须用 provider=spawn（fork 继承上下文不算独立身份）。');
        if (typeof spec?.childId !== 'string' || spec.childId === '') throw new Error('startContinuable 需要 childId。');
        if (children.has(spec.childId) || persisted.has(spec.childId)) {
          throw new Error(`subagent "${spec.childId}" 已存在：宿主按 assertChildIdAvailable 拒绝重复创建（续接必须走 sendMessage）。`);
        }
        if (!spec?.request?.parent?.session?.id) throw new Error('startContinuable 需要 request.parent（父会话谱系）。');
        if (!agentsById.has(spec.request.parent.session.id)) throw new Error(`request.parent ${spec.request.parent.session.id} 不是宿主里的根会话。`);
        starts.push(spec.childId);
        startSpecs.push({
          provider: spec.provider,
          childId: spec.childId,
          label: spec.label ?? null,
          toolFilter: spec.request.toolFilter === undefined ? null : spec.request.toolFilter,
          prompt: spec.request.prompt?.[0]?.text ?? '',
          persona: spec.request.persona ?? null,
          agentOptions: spec.request.agentOptions ?? null,
          parentId: spec.request.parent.session.id,
        });
        if (options.startFail && (options.startFailTimes === undefined || startFailures++ < options.startFailTimes)) throw new Error('模拟 startContinuable 失败');
        const child = await materialize(spec.childId, spec.request.toolFilter?.allow ?? [], spec.request.parent.session.id);
        child.work = drive(child, spec.request.prompt);
        child.work.catch(() => {});
        return { childId: spec.childId, messageId: 'initial' };
      },
      async sendMessage(caller, id, content) {
        // 记账在入口：这次续接「宿主收到了」，至于接不接受由下面的宿主判据决定。
        sendCalls.push({ parentId: caller?.session?.id ?? null, id, prompt: content?.[0]?.text ?? '' });
        if (typeof id !== 'string' || id === '') throw new Error('sendMessage 需要 childId。');
        let child = children.get(id);
        if (!child) {
          if (!persisted.has(id)) {
            throw new Error(`subagent "${id}" 不是宿主已知会话（unknown child）：宿主拒绝对陌生 id 新建或冷恢复，不存在就不凭空造。`);
          }
          child = await materialize(id, [], owners.get(id) ?? caller?.session?.id);
        }
        const expectedParent = child.session.header.parentSession;
        if (expectedParent !== caller?.session?.id) {
          throw new Error(`subagent "${id}" belongs to another parent session（child 持久 header 的 parentSession=${expectedParent}，调用方=${caller?.session?.id ?? '(缺失)'}）。`);
        }
        child.work = drive(child, content);
        child.work.catch(() => {});
        return 'followup';
      },
      interrupt(id, authority) {
        if (authority?.kind !== 'ancestor' || !parents.includes(authority?.agent)) throw new Error('interrupt 需要精确活祖先');
        if (!children.has(id)) throw new Error(`interrupt 目标 "${id}" 不是宿主里的活子会话。`);
        interrupts.push(id);
      },
      async drainContinuableChildren(_parent, ids) {
        drains.push(...ids);
        if (options.drainReject) throw new Error('模拟 drain 失败');
        for (const id of ids) { children.delete(id); childSessions.delete(id); }
      },
    },
  };
  return {
    root, ctx, sdk, parent, parents, agentsById, submit, handlers, definitions, toolsByParent, sections, guards,
    children, childSessions, owners, persisted, requests, prompts, modelTools, drains, interrupts, starts,
    startSpecs, sendCalls, effects,
    emit,
    /**
     * 取某个父会话挂上的工具定义（没挂上返回 undefined）。
     * @param {string} [parentId] - 父会话 id；缺省取第一个根会话（保持既有 `host.tool()` 形状）。
     * @returns {object|undefined} 工具定义。
     */
    tool: parentId => (parentId === undefined
      ? definitions.get('propose_experiment_plan')
      : toolsByParent.get(parentId)?.get('propose_experiment_plan')),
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
          source: 'experiments/demo/RESULT.json',
          text: '同题单次首次通过率 0.32（8 题里 2.56 题，实测 2/8 与 3/8 之间）。',
        },
        {
          id: 'F2', kind: 'file', claim_kind: 'fact', sha256: 'a'.repeat(64),
          source: 'experiments/demo/impl/check.py',
          text: '自检函数 pre_edit_check 目前只在第 3 次编辑后调用。',
        },
        {
          id: 'F3', kind: 'quote', claim_kind: 'fact', corrects: ['F2'],
          source: 'experiments/demo/impl/check.py（最新一版）',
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
