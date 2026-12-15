// GENERATED-BY: session-<UUID>（DSH 子 agent，2026-12-04 +08:00）
// LAST-EDIT: DSH 子 agent，2026-12-15 +08:00（增加可选 isPluginEnabled 动态门：communication、goal-observer 或 question-handoff 关闭时不转交、不投递迟到 followup；未注入保持原行为）。
// PURPOSE: ask_user_question 事件（user-questions/request）的独立薄桥：当前有效绑定专题的主会话在事件发生时把
//   完整问题与完整选项交给原观察者（goalObserver.notifyQuestion，questionHandoffApi='1'），GUI 仍然立刻显示并原样返回真人答案。
//   ⚠️ 转交本身会让原观察者产生一次正常计费的回合（observer 开销）；本桥没有提示词/润色模型调用，也不把该开销归因为自己的用量。
// ORIGIN: FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.10（2026-12-04 用户裁定）；topic-binding.mjs 的 sessionIdOf/queryBoundTopics；
//   core.mjs 的 inProject/isRoot；observer 协调后的最终接口 goalObserver.questionHandoffApi/notifyQuestion(receipt)。
// CUMULATIVE-DELTA: 首版（0.3.0）。①只对「本项目 + 主会话 + 当前有效绑定专题」动手，其余完全 next() 无提示；
//   ②先启动转交、立刻调用 next() 且只调一次，返回 next() 的原始 answer 对象；③转交失败（服务缺失/API 不符/抛错）走
//   主 agent 可见的 followup + frameworkRepair.submit(wait:false)，不直发飞书、不 append 冒充已送达；④legacy 无 callId 时
//   用 WeakMap<原 request 对象, UUID> 生成 forwardingRequestId（同一实例去重，独立重问仍然区分；无跨重载持久化）；
//   ⑤receipt.ok=false（内部失败）由 observer 自己反馈派修，桥不重复；真人答复/取消时对 receipt 调 settle/cancel。
//   本版追加：显式注入的 isPluginEnabled(id, agentOrSessionId) 为假时（communication、goal-observer 或 question-handoff 被停用），
//   桥完全 next() 不转交、失败反馈不投递且不自动提交修复，迟到 followup/notice 也抑制；已交给观察者的转交无法撤回，
//   但其结果仍可按原路径 settle/cancel。未注入门时行为与旧版一致。

import { randomUUID } from 'node:crypto';
import { inProject, isRoot } from './core.mjs';
import { queryBoundTopics, sessionIdOf } from './topic-binding.mjs';

/** 本桥代码版本（只写进日志与修复输入，不参与判定）。 */
export const BRIDGE_VERSION = '0.1.0';
/** 宿主事件名：ask_user_question 的 service waterfall。 */
export const QUESTION_EVENT = 'user-questions/request';
/** 观察者要求的能力标记；不等 '1' 一律按接口不符处理。 */
export const HANDOFF_API = '1';
/** 观察者服务名。 */
export const OBSERVER_SERVICE = 'goalObserver';
/** 修复服务名（install/dsh-framework-repair）。 */
export const REPAIR_SERVICE = 'frameworkRepair';
/** 失败反馈消息的 source.kind：不是 user、不是 goal，不触发 goal 轮次。 */
export const FAILURE_SOURCE = 'communication-question-error';
const DEFAULT_RETENTION_MS = 30 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 200;

/** legacy 请求对象的转交标识：同一对象同一 UUID，不同对象（独立重问）不同 UUID。无跨重载持久化。 */
const legacyForwardingIds = new WeakMap();

/**
 * 逐字统计问题与选项，只用于失败反馈与审计；不改变内容。
 * @param {object} request user-questions/request 事件。
 * @returns {{count:number,textChars:number,optionCount:number}} 摘要。
 */
export function summarizeQuestions(request) {
  const questions = Array.isArray(request?.questions) ? request.questions : [];
  let textChars = 0;
  let optionCount = 0;
  for (const question of questions) {
    textChars += String(question?.question ?? '').length;
    optionCount += Array.isArray(question?.options) ? question.options.length : 0;
  }
  return { count: questions.length, textChars, optionCount };
}

/**
 * 计算转交标识：优先 wait.callId，其次已有 forwardingRequestId/requestId/callId；
 * legacy 没有标识时按**原 request 实例**生成并缓存（不解析历史、不伪造 callId）。
 * @param {object} request 原请求对象。
 * @param {() => string} makeId 唯一 ID 生成器。
 * @returns {string} 稳定转交标识。
 */
export function forwardingRequestIdOf(request, makeId = randomUUID) {
  if (request === null || typeof request !== 'object') return `legacy-${makeId()}`;
  const callId = request?.wait?.callId;
  if (typeof callId === 'string' && callId.trim() !== '') return callId.trim();
  for (const key of ['forwardingRequestId', 'requestId', 'callId']) {
    const value = request?.[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  const cached = legacyForwardingIds.get(request);
  if (cached !== undefined) return cached;
  const id = `legacy-${makeId()}`;
  legacyForwardingIds.set(request, id);
  return id;
}

/**
 * 失败文本：点名失败步骤、原因、专题与观察者身份，并说明 GUI/修复路径；⛔ 不写成「已转交」。
 * @param {object} decision 作用域判定结果。
 * @param {object} failure 失败详情。
 * @param {object} repair frameworkRepair 提交结果。
 * @returns {string} 给主 agent 的可见反馈正文。
 */
export function failureText(decision, failure, repair) {
  const counts = failure.counts ?? { count: 0, textChars: 0, optionCount: 0 };
  const repairLine = repair?.state === 'pending'
    ? '正在提交修复（frameworkRepair.submit，wait:false），尚未确认结果；若提交失败会再提示一次。'
    : repair?.state === 'submitted'
      ? `已把同一问题提交给宿主 frameworkRepair 服务（wait:false，只启动不等待；requestId=${repair.requestId || '(服务未返回)'}，状态=${repair.status || '未知'}）。`
      : repair?.state === 'failed'
        ? `自动提交 framework_repair 失败：${repair.reason}。请用宿主工具 framework_repair（action=submit）提交。`
        : `没有自动派工：${repair?.reason ?? 'frameworkRepair 服务不可用'}。请用宿主工具 framework_repair（action=submit）提交。`;
  return `【提问转交观察者失败 · 交主 agent 派独立修复子会话】主会话这一步用 ask_user_question 问人，插件按 §15.10 应把完整问题与选项在事件发生时交给专题观察者，但这一步失败了。
失败步骤：${failure.step || '未知'}。原因：${failure.reason || '未记录'}。
专题：${decision.topicId || '(未绑定)'}；观察者：${failure.observerKey || '(服务未加载，读不到身份)'}；观察者 childId：${failure.childId || '(未记录)'}；转交标识：${failure.forwardingRequestId || '(无)'}。
本次问题数 ${counts.count}、问题原文 ${counts.textChars} 字、选项 ${counts.optionCount} 个（原文未被本桥改写）。GUI 弹窗照常显示，请直接在那里回答——这条不影响你的回答。
${repairLine}
修复：修好后用同一条提问事件真实复试（能做到真转交给原观察者、且 GUI 答案原样返回才算恢复）。⛔ 本桥没有直发飞书兜底，没有代答；⛔ 这条不是批准，也不改变 goal 的暂停/armed 状态。`;
}

/**
 * 创建桥 handler；依赖宿主 ctx 与可注入的 projectRoot/query，便于离线测试。
 * @param {object} ctx 宿主插件上下文。
 * @param {{projectRoot:string, query?:Function, makeId?:Function, clock?:Function, retentionMs?:number, maxEntries?:number, pluginVersion?:string, isPluginEnabled?:Function}} options 配置。
 * @returns {(request:object, next:Function)=>Promise<object>} waterfall handler。
 */
export function createQuestionBridgeHandler(ctx, options = {}) {
  const projectRoot = options.projectRoot;
  const query = options.query ?? queryBoundTopics;
  const makeId = options.makeId ?? randomUUID;
  const clock = options.clock ?? Date.now;
  const retentionMs = options.retentionMs ?? DEFAULT_RETENTION_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const pluginVersion = options.pluginVersion ?? '0.3.0';
  const isPluginEnabled = typeof options.isPluginEnabled === 'function' ? options.isPluginEnabled : undefined;
  const logger = ctx?.logger;
  /** 显式动态门：未注入时恒真；异常按停用处理（fail closed）。 */
  const pluginOn = (id, agent) => {
    if (isPluginEnabled === undefined) return true;
    try { return isPluginEnabled(id, agent) === true; } catch { return false; }
  };
  /** 转交依赖 communication、goal-observer 与 question-handoff；任一停用即完全 next()。 */
  const handoffEnabled = agent => pluginOn('communication', agent) && pluginOn('goal-observer', agent) && pluginOn('question-handoff', agent);
  /** forwardingRequestId -> { promise, at }；只在本进程内存，热重载后从零开始。 */
  const attempted = new Map();
  /** 已反馈过的 sessionId:step，避免同一故障反复打扰主 agent。 */
  const reported = new Map();
  /** 同一 receipt 只结算/取消一次（重复事件共享同一 receipt）。 */
  const finished = new WeakSet();

  const safeGet = name => {
    try { return typeof ctx?.get === 'function' ? ctx.get(name, false) : undefined } catch { return undefined; }
  };

  /**
   * 作用域判定：本项目 + 主会话 + 当前有效专题绑定；任何异常/缺库/子会话/其它项目一律不合格。
   * @param {object} request 事件。
   * @returns {object} 判定结果。
   */
  function decide(request) {
    try {
      const agent = request?.agent;
      if (agent === null || typeof agent !== 'object') return { eligible: false };
      const sessionId = sessionIdOf(agent);
      if (sessionId === '') return { eligible: false };
      if (!inProject(agent?.session?.header?.cwd, projectRoot)) return { eligible: false };
      if (!isRoot(ctx, agent)) return { eligible: false };
      if (!handoffEnabled(agent)) return { eligible: false };
      let rows;
      try { rows = query(projectRoot, sessionId); } catch { return { eligible: false }; }
      if (!Array.isArray(rows) || rows.length === 0) return { eligible: false };
      return { eligible: true, agent, sessionId, topicId: rows[0]?.id ?? '', generation: rows[0]?.generation ?? '' };
    } catch {
      return { eligible: false };
    }
  }

  /**
   * 解析观察者服务与 API；缺失/方法缺失/API 不符都返回结构化不可用，不抛。
   * @returns {{ok:boolean, service?:object, step?:string, reason?:string}} 解析结果。
   */
  function resolveObserver() {
    const service = safeGet(OBSERVER_SERVICE);
    if (!service || typeof service.notifyQuestion !== 'function') {
      return { ok: false, step: 'service-missing', reason: '宿主没有 goalObserver.notifyQuestion 服务（观察者插件未加载或版本过旧）' };
    }
    if (service.questionHandoffApi !== HANDOFF_API) {
      return { ok: false, step: 'api-mismatch', reason: `goalObserver.questionHandoffApi=${JSON.stringify(service.questionHandoffApi)}，需要 '${HANDOFF_API}'` };
    }
    return { ok: true, service };
  }

  /**
   * 启动转交（不等待回执）。同一 forwardingRequestId 复用同一个 promise，避免重复提交。
   * @param {object} decision 判定结果。
   * @param {object} request 原请求。
   * @returns {object} {kind:'unavailable'|'promise', ...}。
   */
  function beginHandoff(decision, request) {
    const forwardingRequestId = forwardingRequestIdOf(request, makeId);
    const resolved = resolveObserver();
    if (!resolved.ok) return { kind: 'unavailable', step: resolved.step, reason: resolved.reason, forwardingRequestId };
    const nowAt = clock();
    for (const [key, entry] of attempted) {
      if (nowAt - entry.at > retentionMs) attempted.delete(key);
    }
    // 会话隔离：不同会话可能都有 call-1，key 必须带 sessionId，避免把 B 的答复 settle 到 A。
    const dedupeKey = `${decision.sessionId}\u0000${forwardingRequestId}`;
    const existing = attempted.get(dedupeKey);
    if (existing !== undefined) return { kind: 'promise', promise: existing.promise, forwardingRequestId, duplicate: true };
    // 浅拷贝交给观察者：不改原 request，next() 仍拿原对象；问题数组与选项保持原顺序与全部值。
    const payload = { ...request, forwardingRequestId };
    let promise;
    try {
      promise = Promise.resolve(resolved.service.notifyQuestion(decision.agent, payload));
    } catch (error) {
      promise = Promise.reject(error);
    }
    if (attempted.size >= maxEntries) attempted.delete(attempted.keys().next().value);
    attempted.set(dedupeKey, { promise, at: nowAt });
    return { kind: 'promise', promise, forwardingRequestId, duplicate: false };
  }

  /**
   * goal 状态是否允许向主 agent 投递 followup：不存在 goal 或 active+armed 时允许；暂停/阻塞时不唤醒。
   * @param {object} agent 主会话 agent。
   * @returns {boolean} 是否允许。
   */
  function goalAllowsFollowup(agent) {
    try {
      const goals = safeGet('goals');
      if (!goals || typeof goals.get !== 'function') return true;
      const goal = goals.get(agent);
      if (!goal) return true;
      return goal.phase === 'active' && goal.activation === 'armed';
    } catch {
      return true;
    }
  }

  /**
   * 把最终反馈交给主 agent：优先 followup（下一轮可见），没有 followup 或 goal 暂停时退回会话可见 notice。
   * ⛔ 两者不同时投递，避免同文显示两次。
   * @param {object} agent 主会话 agent。
   * @param {object} message 带 source 的 user/message。
   * @returns {'followup'|'append-only'|'dropped'} 实际通道。
   */
  function deliver(agent, message) {
    if (!handoffEnabled(agent)) {
      logger?.info?.('communication 提问桥已停用或观察者未启用：迟到的 followup/notice 不投递。');
      return 'suppressed';
    }
    if (goalAllowsFollowup(agent) && typeof agent?.followup === 'function') {
      try {
        agent.followup(message);
        return 'followup';
      } catch (error) {
        logger?.warn?.(`communication 提问桥 followup 失败：${error?.message ?? String(error)}`);
      }
    }
    try {
      if (typeof agent?.session?.append === 'function') {
        agent.session.append('user/message', message, { surfaceOp: 'append' });
        return 'append-only';
      }
    } catch (error) {
      logger?.warn?.(`communication 提问桥写会话 notice 失败：${error?.message ?? String(error)}`);
    }
    logger?.warn?.('communication 提问桥没有可用的反馈通道（followup 与 session.append 都不可用）');
    return 'dropped';
  }

  /**
   * 提交修复案件（wait:false，只启动不等待）；服务不可用/失败都如实返回，不抛。
   * @param {object} decision 判定结果。
   * @param {object} failure 失败详情。
   * @returns {Promise<object>} 提交结果。
   */
  async function submitRepair(decision, failure) {
    const service = safeGet(REPAIR_SERVICE);
    if (!service || typeof service.submit !== 'function') {
      return { state: 'unavailable', reason: '宿主没有 frameworkRepair 服务（install/dsh-framework-repair 未部署或未加载）' };
    }
    const input = {
      scope: 'install/dsh-communication · ask_user_question 转交观察者薄桥',
      capability: 'framework-defect',
      original_operation: `ask_user_question 事件转交观察者（session=${decision.sessionId}，step=${failure.step}）`,
      error_output: `${failure.step}: ${failure.reason}`,
      continue_at: '同一提问事件以 goalObserver.questionHandoffApi=1 重放到 notifyQuestion',
      version: `dsh-communication/${pluginVersion}`,
      problem_key: `communication-question-bridge:${failure.step}:${decision.sessionId}`,
    };
    try {
      const result = await service.submit({ parent: decision.agent, input, wait: false });
      return { state: 'submitted', requestId: result?.requestId ?? '', status: result?.status ?? '' };
    } catch (error) {
      return { state: 'failed', reason: error?.message ?? String(error) };
    }
  }

  /**
   * 反馈一次失败：**先立即投递**「正在提交修复/尚未确认」，再后台 submit；不能等修复服务返回才告诉主 agent。
   * 后台结果只另发一条**短**结果消息（失败/不可用时），成功只记日志，避免同文重复显示。
   * ⛔ 本函数同步返回，不 await 修复服务；反馈通道失败只记日志。
   * @param {object} decision 判定结果。
   * @param {object} failure 失败详情。
   * @returns {void}
   */
  function reportFailure(decision, failure) {
    if (!handoffEnabled(decision.agent)) {
      logger?.warn?.('communication 提问桥已停用或观察者未启用：失败反馈与自动修复提交已抑制。');
      return;
    }
    const key = `${decision.sessionId}:${decision.topicId}:${decision.generation}:${failure.step}`;
    if (reported.has(key)) return;
    reported.set(key, clock());
    for (const [oldKey, at] of reported) {
      if (clock() - at > retentionMs) reported.delete(oldKey);
    }
    const message = {
      id: makeId(),
      role: 'user',
      source: {
        kind: FAILURE_SOURCE,
        sessionId: decision.sessionId,
        topicId: decision.topicId,
        forwardingRequestId: failure.forwardingRequestId,
        step: failure.step,
      },
      content: [{ type: 'text', text: failureText(decision, failure, { state: 'pending' }) }],
    };
    const channel = deliver(decision.agent, message);
    logger?.warn?.(`communication 提问桥转交失败：step=${failure.step} topic=${decision.topicId || '(未绑定)'} channel=${channel} repair=pending`);
    void submitRepair(decision, failure).then(repair => {
      if (repair.state === 'submitted') {
        logger?.info?.(`communication 提问桥：修复案件已提交 requestId=${repair.requestId || '(未返回)'} status=${repair.status || '未知'}`);
        return;
      }
      const short = {
        id: makeId(),
        role: 'user',
        source: { kind: FAILURE_SOURCE, sessionId: decision.sessionId, topicId: decision.topicId, forwardingRequestId: failure.forwardingRequestId, step: `${failure.step}:repair` },
        content: [{ type: 'text', text: `【提问转交修复提交失败】失败步骤：${failure.step}。原因：${repair.reason || '未知'}。请用宿主工具 framework_repair（action=submit）提交；转交本身仍按上一条说明复试，不能写成已恢复。` }],
      };
      deliver(decision.agent, short);
      logger?.warn?.(`communication 提问桥：修复提交未成功（${repair.state}）：${repair.reason || ''}`);
    }, error => {
      logger?.warn?.(`communication 提问桥：修复提交异常：${error?.message ?? String(error)}`);
    });
  }

  /**
   * 从迟到的真人答复（user/message）里解析答案批次；解析不出返回 null。
   * @param {unknown} content 消息 content。
   * @returns {{answers:object[]}|null} 答案批次。
   */
  function parseAnswerBatch(content) {
    if (!Array.isArray(content)) return null;
    const block = content.find(item => item !== null && typeof item === 'object' && item.type === 'text');
    if (!block || typeof block.text !== 'string') return null;
    try {
      const parsed = JSON.parse(block.text);
      const answers = parsed?.answers;
      if (!Array.isArray(answers)) return null;
      const normalized = [];
      for (const item of answers) {
        if (item === null || typeof item !== 'object' || typeof item.id !== 'string' || !Array.isArray(item.selected)) return null;
        normalized.push({
          id: item.id,
          selected: item.selected.map(option => String(option)),
          ...(typeof item.custom === 'string' ? { custom: item.custom } : {}),
        });
      }
      return { answers: normalized };
    } catch {
      return null;
    }
  }

  /**
   * timed 模式超时/迟答：下一步不是真人答复，不能 settle/cancel；等宿主原生
   * `source.kind='user-question-reply'` + `source.callId` + `source.outcome='answered'` 的 user/message
   * 到达再 settle（正文 JSON 里才是 kind='answer_to_pending_question' 与 answers）。
   * 超时只结束等待（cancel('expired')），⛔ 不把沉默当批准。
   * @param {object} receipt 观察者回执。
   * @param {object} agent 主会话 agent。
   * @param {string} callId 提问 callId。
   * @param {string} label 日志标签。
   * @returns {void}
   */
  function waitForLateReply(receipt, agent, callId, label) {
    const session = agent?.session;
    if (!session || typeof ctx?.on !== 'function' || typeof callId !== 'string' || callId === '') {
      logger?.warn?.(`communication 提问桥：${label} 无法等待迟到的真人答复（缺 session/callId），保留 receipt 不结算`);
      return;
    }
    let closed = false;
    let dispose;
    const timer = setTimeout(() => close('expired'), retentionMs);
    timer.unref?.();
    try {
      dispose = ctx.on('session/event', (target, event) => {
        if (closed || target !== session || event?.type !== 'user/message') return;
        const source = event.data?.source;
        // 宿主原生签名（dsh-user-questions）：source 上是 user-question-reply；answer_to_pending_question 只在正文 JSON 里。
        if (!source || source.kind !== 'user-question-reply' || source.outcome !== 'answered') return;
        if (String(source.callId ?? '') !== callId) return;
        const batch = parseAnswerBatch(event.data?.content);
        if (batch === null) return;
        close('answered');
        try { receipt?.settle?.(batch); } catch (error) { logger?.warn?.(`communication 提问桥 ${label} settle 失败：${error?.message ?? String(error)}`); }
      });
    } catch (error) {
      logger?.warn?.(`communication 提问桥 ${label} 订阅迟到答复失败：${error?.message ?? String(error)}`);
      return;
    }
    function close(reason) {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      try { dispose?.(); } catch { /* 释放失败不影响后续 */ }
      if (reason === 'expired') {
        try { receipt?.cancel?.('expired'); } catch { /* 取消失败只影响观察者记录 */ }
        logger?.warn?.(`communication 提问桥：${label} 在保留期内没有收到真人答复，已结束等待（不把沉默当批准）`);
      }
    }
  }

  /**
   * 绑定真人答复与 receipt：普通答复 settle；timed 的 pending/ASK_TIMED_OUT 等迟到答复再 settle；
   * ASK_ABORTED/ASK_CANCELLED/其它下游错误才 cancel。同一 receipt 只处理一次。
   * @param {object} receipt 观察者回执。
   * @param {Promise<object>} answerPromise next() 的结果。
   * @param {object} decision 判定结果。
   * @param {object} handoff beginHandoff 结果（取 forwardingRequestId 作 callId 兜底）。
   * @returns {void}
   */
  function settleWhenAnswered(receipt, answerPromise, decision, handoff) {
    if (finished.has(receipt)) return;
    finished.add(receipt);
    try { Promise.resolve(receipt?.settled).catch(() => {}); } catch { /* settled 不是 promise 也不影响 */ }
    Promise.resolve(answerPromise).then(
      answer => {
        if (answer !== null && typeof answer === 'object' && answer.pending === true) {
          waitForLateReply(receipt, decision.agent, String(answer.callId ?? handoff?.forwardingRequestId ?? ''), 'timed-pending');
          return;
        }
        try { receipt?.settle?.(answer); } catch (error) { logger?.warn?.(`communication 提问桥 settle 失败：${error?.message ?? String(error)}`); }
      },
      error => {
        const code = error?.code;
        if (code === 'ASK_TIMED_OUT') {
          // timed 倒计时 abort 不等于用户取消：保留转交，等真人迟到的回答再 settle。
          waitForLateReply(receipt, decision.agent, String(handoff?.forwardingRequestId ?? ''), 'timed-out');
          return;
        }
        const reason = code === 'ASK_ABORTED' ? 'aborted' : code === 'ASK_CANCELLED' ? 'cancelled' : 'downstream-failed';
        try { receipt?.cancel?.(reason); } catch { /* 取消失败不改变已上抛的错误 */ }
      },
    );
  }

  /**
   * 观察转交结果：只有服务级失败由桥反馈；receipt.ok=false（内部失败）归 observer 自己反馈派修。
   * @param {object} decision 判定结果。
   * @param {object} request 原请求。
   * @param {object} handoff beginHandoff 结果。
   * @param {Promise<object>} answerPromise next() 的结果。
   * @returns {void}
   */
  function observe(decision, request, handoff, answerPromise) {
    const counts = summarizeQuestions(request);
    if (handoff.kind === 'unavailable') {
      void reportFailure(decision, { step: handoff.step, reason: handoff.reason, forwardingRequestId: handoff.forwardingRequestId, counts });
      return;
    }
    Promise.resolve(handoff.promise).then(
      receipt => {
        if (receipt === null || typeof receipt !== 'object' || receipt.api !== HANDOFF_API) {
          void reportFailure(decision, {
            step: 'receipt-api-mismatch',
            reason: `notifyQuestion 回执 api=${JSON.stringify(receipt?.api)}，需要 '${HANDOFF_API}'`,
            forwardingRequestId: handoff.forwardingRequestId,
            counts,
            observerKey: receipt?.observerKey,
            childId: receipt?.childId,
          });
          return;
        }
        if (receipt.ok !== true) {
          // 未绑定/读库失败/子会话等静默情形不打扰；内部失败由 observer 自己反馈并派修，桥不重复。
          logger?.info?.(`communication 提问桥：观察者未受理（step=${receipt?.error?.step ?? '未知'} silent=${receipt?.error?.silent === true}），桥不重复反馈`);
          return;
        }
        settleWhenAnswered(receipt, answerPromise, decision, handoff);
      },
      error => {
        void reportFailure(decision, {
          step: 'notify-threw',
          reason: error?.message ?? String(error),
          forwardingRequestId: handoff.forwardingRequestId,
          counts,
        });
      },
    );
  }

  /**
   * next() 同步抛错时，GUI 已经失败，但已启动的转交必须取消（receipt 到了再 cancel），不能留下悬空通知。
   * @param {object} handoff beginHandoff 结果。
   * @returns {void}
   */
  function cancelStartedHandoff(handoff) {
    if (handoff?.kind !== 'promise') return;
    Promise.resolve(handoff.promise).then(receipt => {
      if (receipt === null || typeof receipt !== 'object' || receipt.api !== HANDOFF_API || receipt.ok !== true) return;
      try { receipt.cancel?.('downstream-failed'); } catch { /* 取消失败不影响已上抛的错误 */ }
    }, () => { /* 转交自身失败时 observe 未运行，这里不重复反馈 */ });
  }

  return async function questionBridge(request, next) {
    const decision = decide(request);
    if (!decision.eligible) return next();
    // 先启动转交（同步发起，不 await），随后立刻调用且只调用一次 next()，GUI 不等待模型。
    let handoff;
    try {
      handoff = beginHandoff(decision, request);
    } catch (error) {
      handoff = { kind: 'unavailable', step: 'bridge-error', reason: error?.message ?? String(error), forwardingRequestId: '' };
    }
    // 只有首次调用拥有观察者回执；重复弹窗的返回或异常只交给自己的调用方。
    if (handoff.duplicate) return next();
    let answer;
    try {
      answer = next();
    } catch (error) {
      // next() 同步抛错：GUI 已经没了，取消已启动的转交后原样上抛。
      cancelStartedHandoff(handoff);
      throw error;
    }
    try {
      observe(decision, request, handoff, answer);
    } catch (error) {
      logger?.warn?.(`communication 提问桥观察失败（不影响 GUI）：${error?.message ?? String(error)}`);
    }
    return answer;
  };
}

/**
 * 注册桥：prepend 到全局 hooks，先于 Web answerer；卸载时释放监听。
 * @param {object} ctx 宿主插件上下文。
 * @param {object} options 同 createQuestionBridgeHandler。
 * @returns {{event:string, handler:Function, status:string}} 注册结果。
 */
export function registerQuestionBridge(ctx, options = {}) {
  const handler = createQuestionBridgeHandler(ctx, options);
  const listener = (request, next) => handler(request, next);
  let status = 'registered';
  try {
    const install = () => ctx.on(QUESTION_EVENT, listener, { prepend: true });
    if (typeof ctx.effect === 'function') ctx.effect(install, 'communication.question-bridge');
    else install();
  } catch (error) {
    status = `failed: ${error?.message ?? String(error)}`;
    ctx?.logger?.warn?.(`communication 提问桥注册失败（不影响沟通指令与用量显示）：${error?.message ?? String(error)}`);
  }
  return { event: QUESTION_EVENT, handler, status };
}
