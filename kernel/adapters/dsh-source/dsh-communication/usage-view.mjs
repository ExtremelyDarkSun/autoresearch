// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:30 +08:00）
// LAST-EDIT: DSH agent，2026-12-02 18:45 +08:00（0.2.0：主会话必须当前绑定有效专题才显示；state v2 保存 sessionId/当前绑定，wire v2 eligible 叠加绑定并新增 topicBound）。
// PURPOSE: 把「沟通指令是否确实注入」「注入之后有证据的模型响应数」注册成只读 session 投影，供客户端折叠显示；不写会话事件、不发模型请求、不造增量。
// ORIGIN: dsh-session-projection 的 ProjectionDefinition 契约（stateSchema/stateVersion/init/apply/wire）与 dsh-token-meter 的固定密度估算（estimate.js：4 字符≈1 token）。
// CUMULATIVE-DELTA: 第二版（0.2.0）。①state v2 增加 sessionId（header.id）与 bound（当前有效专题绑定的动态快照）；②apply 先按 header 范围早退（其它项目/子会话不查库），只在 system/message、user/message、assistant/message、step/start、llm/retry-started、turn/start、turn/end 上重查当前绑定，绑定变化才返回新 state 引用；③wire v2 的 eligible = 原 header 范围 && 当前绑定，旧客户端只读 eligible/injected 也会隐藏未绑定会话；新增 topicBound 只作当前动态说明，⛔ 不是历史日志事实；④注入证据与 turn 计数仍纯日志推导，解绑不重置、重绑沿用原证据；⑤新增一次性延迟注册：旧 v1 注册未释放时结构化报未就绪，不静默当已验收。

import path from 'node:path';
import { headerSessionId, isBound as boundNow } from './topic-binding.mjs';

/** 投影 key；客户端用 useProjection('communicationUsage') 读取。 */
export const PROJECTION_KEY = 'communicationUsage';
/** wire 视图自身的 schema 版本（与 registry 的 stateVersion 分开）；v2 = eligible 叠加当前绑定 + topicBound。 */
export const PROJECTION_SCHEMA = 2;
/** 投影状态版本；改动 state 字段或折叠语义时必须 +1，否则 checkpoint 会混用旧状态。 */
export const STATE_VERSION = 2;
/** 注入 token 的估算方法标记：与原生 estimate.js 相同的固定密度启发式。 */
export const ESTIMATE_METHOD = 'heuristic-chars-per-4';
/** 原生 estimate.js 的固定密度（CHARS_PER_TOKEN = 4）。 */
const CHARS_PER_TOKEN = 4;
/**
 * 在这些事件上重查「当前」绑定：一轮的装配/开始/结束或出现新的日志证据时，绑定的增删应在下一次
 * 这类事件被看到；其它事件（如 tool/result）沿用上次结论，避免每个事件都打开数据库。
 * ⛔ 这只是当前快照的刷新点，不是「逐事件历史绑定」。
 */
const BINDING_REFRESH_TYPES = new Set([
  'system/message', 'user/message', 'assistant/message',
  'step/start', 'llm/retry-started', 'turn/start', 'turn/end',
]);

const isCount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isSeq = value => Number.isSafeInteger(value) && value >= 0;

/**
 * 注入块的启发式 token 估算（只算文本密度，不含消息封装、角色框架与工具 schema）。
 * @param {unknown} text 注入文本。
 * @returns {number|null} 估算 token；文本为空/非字符串时为 null（未知）。
 */
export function estimateInjectedTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return null;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/** 拼接一个 message 里所有 text 块，用于注入证据检索；不修改原消息。 */
function messageText(message) {
  const content = message?.content;
  if (!Array.isArray(content)) return '';
  let out = '';
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string') out += block.text;
  }
  return out;
}

/**
 * 该 `system/message` 是否确证注入了完整提示词：必须是 system 角色且正文包含完整 prompt。
 * 只看片段（例如只有首行）一律不算证据，避免把用户引用或模板残片当注入。
 * @param {object} event 会话事件。
 * @param {string} prompt 注入的完整提示词。
 * @returns {boolean} 是否确证注入。
 */
export function confirmsInjection(event, prompt) {
  if (prompt === '' || event?.type !== 'system/message') return false;
  const message = event.data?.message;
  if (message?.role !== 'system') return false;
  return messageText(message).includes(prompt);
}

/** 覆盖范围是否包含某个 surface seq。 */
function covers(op, seq) {
  return typeof op === 'object' && op !== null && op.op === 'replace'
    && isSeq(op.startSeq) && isSeq(op.endSeq) && op.startSeq <= seq && seq <= op.endSeq;
}

/** 该事件是否替换掉了注入证据所在的 surface 节点（提示词被清或改写）。 */
function clearsEvidence(event, evidenceSeq) {
  if (evidenceSeq === null) return false;
  return covers(event?.surfaceOp, evidenceSeq);
}

/** 事件所属 turn；相关事件都带 turn。 */
function turnOf(event) {
  const turn = event?.data?.turn;
  return isSeq(turn) ? turn : null;
}

/**
 * init(header, inheritedEventCount) 的作用域判定：只读会话 header，不借用 matches(agent)。
 * 子会话（header.parentSession 存在）一律不合格；传了 projectRoot 才比对 cwd。
 */
function eligibleFromHeader(header, projectRoot) {
  if (header === null || typeof header !== 'object') return false;
  const parent = header.parentSession;
  if (parent !== undefined && parent !== null) return false;
  if (typeof projectRoot !== 'string' || projectRoot === '') return true;
  const cwd = header.cwd;
  if (typeof cwd !== 'string' || cwd === '') return false;
  const rel = path.relative(path.resolve(projectRoot), path.resolve(cwd));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

/** 严格校验投影状态（registry 只调用 .parse，因此无需 zod 依赖）。 */
function assertState(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('communicationUsage: 投影状态必须是对象');
  }
  if (value.v !== 2) throw new Error(`communicationUsage: 不支持的投影状态版本 ${String(value.v)}`);
  if (!Number.isSafeInteger(value.lastSeq) || value.lastSeq < -1) {
    throw new Error('communicationUsage: lastSeq 必须是 >= -1 的整数');
  }
  if (typeof value.sessionId !== 'string') throw new Error('communicationUsage: sessionId 必须是字符串');
  if (typeof value.eligible !== 'boolean') throw new Error('communicationUsage: eligible 必须是布尔值');
  if (typeof value.bound !== 'boolean') throw new Error('communicationUsage: bound 必须是布尔值');
  if (typeof value.injected !== 'boolean') throw new Error('communicationUsage: injected 必须是布尔值');
  if (value.injectedFromTurn !== null && !isSeq(value.injectedFromTurn)) {
    throw new Error('communicationUsage: injectedFromTurn 必须是 null 或非负整数');
  }
  if (value.injectedEvidenceSeq !== null && !isSeq(value.injectedEvidenceSeq)) {
    throw new Error('communicationUsage: injectedEvidenceSeq 必须是 null 或非负整数');
  }
  const turns = value.turns;
  if (turns === null || typeof turns !== 'object' || Array.isArray(turns)) {
    throw new Error('communicationUsage: turns 必须是对象');
  }
  for (const [key, row] of Object.entries(turns)) {
    if (!/^\d+$/.test(key)) throw new Error(`communicationUsage: turns 的键必须是 turn 号，收到 ${key}`);
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`communicationUsage: turns[${key}] 必须是对象`);
    }
    for (const field of ['responses', 'steps', 'retries']) {
      if (!isCount(row[field])) throw new Error(`communicationUsage: turns[${key}].${field} 必须是非负数`);
    }
  }
  return value;
}

/** 严格校验 wire 视图（客户端只读这份 JSON）。 */
function assertView(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('communicationUsage: 视图必须是对象');
  }
  if (value.schema !== PROJECTION_SCHEMA) throw new Error('communicationUsage: 视图 schema 不匹配');
  if (typeof value.plugin !== 'string' || value.plugin === '') throw new Error('communicationUsage: 视图缺少 plugin');
  if (typeof value.policyVersion !== 'string') throw new Error('communicationUsage: 视图缺少 policyVersion');
  if (typeof value.eligible !== 'boolean') throw new Error('communicationUsage: 视图 eligible 必须是布尔值');
  if (typeof value.topicBound !== 'boolean') throw new Error('communicationUsage: 视图 topicBound 必须是布尔值');
  if (typeof value.injected !== 'boolean') throw new Error('communicationUsage: 视图 injected 必须是布尔值');
  if (value.injectedFromTurn !== null && !isSeq(value.injectedFromTurn)) {
    throw new Error('communicationUsage: 视图 injectedFromTurn 非法');
  }
  if (value.injectedEvidenceSeq !== null && !isSeq(value.injectedEvidenceSeq)) {
    throw new Error('communicationUsage: 视图 injectedEvidenceSeq 非法');
  }
  const estimate = value.estimate;
  if (estimate === null || typeof estimate !== 'object' || Array.isArray(estimate)) {
    throw new Error('communicationUsage: 视图缺少 estimate');
  }
  if (typeof estimate.method !== 'string') throw new Error('communicationUsage: 视图 estimate.method 非法');
  if (estimate.tokensPerRequest !== null && !isCount(estimate.tokensPerRequest)) {
    throw new Error('communicationUsage: 视图 estimate.tokensPerRequest 非法');
  }
  if (value.extraModelCalls !== 0) throw new Error('communicationUsage: 视图 extraModelCalls 必须为 0');
  if (!Array.isArray(value.turns)) throw new Error('communicationUsage: 视图 turns 必须是数组');
  for (const row of value.turns) {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) throw new Error('communicationUsage: 视图 turns 行非法');
    if (!isSeq(row.turn)) throw new Error('communicationUsage: 视图 turns 行 turn 非法');
    for (const field of ['responses', 'steps', 'retries']) {
      if (!isCount(row[field])) throw new Error(`communicationUsage: 视图 turns 行 ${field} 非法`);
    }
  }
  return value;
}

export const stateSchema = { parse: assertState };
export const viewSchema = { parse: assertView };

/**
 * 创建一个严格由会话日志推导（再加一项「当前绑定」动态快照）的投影定义。
 *
 * 折叠规则：
 * - 作用域：只读 header（子会话/项目外一律不合格）；不合格时 apply 立刻返回同一 state，⛔ 不查库。
 * - 当前绑定（bound）：init 用 header.id 查一次 boundTopics；之后只在 BINDING_REFRESH_TYPES 事件上重查。
 *   它只是「此刻」的快照，不写事件、不按事件记历史绑定；解绑不会改写过去已发生的注入证据。
 * - 注入证据只认 `system/message`：role=system 且正文包含**完整提示词** ⇒ injected=true，
 *   记证据 seq 与 turn；被 replace 覆盖掉证据节点后置为 injected=false（注销显示）。
 * - 只有证据**之后**的事件才计入：`assistant/message` ⇒ 本轮 responses+1；`step/start` ⇒ steps+1；
 *   `llm/retry-started` ⇒ retries+1。证据之前的 step/响应一律不计。
 * - 同一 seq 重复 apply 不重复计数（lastSeq 门），resume / checkpoint 重放安全。
 * - 不改变结论的事件返回同一 state 引用，registry 的 Object.is 门因此零成本跳过视图计算与发布；
 *   绑定翻转时返回新引用，下一次视图/后续事件会刷新。
 * @param {{prompt?: string, policyVersion?: string, projectRoot?: string, isBound?: (root: string, sessionId: string) => boolean}} options 注入文本、策略版本、项目根目录与绑定判定（测试可注入）。
 * @returns {object} ProjectionDefinition。
 */
export function createUsageProjectionDefinition(options = {}) {
  const prompt = typeof options.prompt === 'string' ? options.prompt : '';
  const policyVersion = typeof options.policyVersion === 'string' ? options.policyVersion : 'unknown';
  const projectRoot = typeof options.projectRoot === 'string' ? options.projectRoot : '';
  const isBound = typeof options.isBound === 'function' ? options.isBound : boundNow;
  // 绑定查询的任何异常都按未绑定处理（fail-closed）；注入的测试查询同样受此约束。
  const currentBound = sessionId => {
    try {
      return isBound(projectRoot, sessionId) === true;
    } catch {
      return false;
    }
  };
  const tokensPerRequest = estimateInjectedTokens(prompt);
  return {
    key: options.workspace === true ? 'workspaceCommunicationUsage' : PROJECTION_KEY,
    stateVersion: STATE_VERSION,
    stateSchema,
    init: header => {
      const sessionId = headerSessionId(header);
      // 先判 header 范围：子会话/项目外不查库。缺 ID / 缺库 / 坏库 / 异常都按未绑定处理；不创建库、不写库。
      const eligible = eligibleFromHeader(header, projectRoot);
      return {
        v: 2,
        lastSeq: -1,
        sessionId,
        eligible,
        bound: eligible === true && sessionId !== '' ? currentBound(sessionId) : false,
        injected: false,
        injectedFromTurn: null,
        injectedEvidenceSeq: null,
        turns: {},
      };
    },
    apply: (state, event) => {
      // 先按 header 范围早退：其它项目/子会话连数据库都不打开。
      if (state.eligible !== true) return state;
      const type = event?.type;
      const seq = event?.seq;
      if (!isSeq(seq) || seq <= state.lastSeq) return state;
      // 只在刷新点重查当前绑定；其余事件沿用上次快照，避免把「当前绑定」写成逐事件历史事实。
      const refresh = state.sessionId !== '' && BINDING_REFRESH_TYPES.has(type);
      const bound = refresh ? currentBound(state.sessionId) : state.bound;
      const bindingChanged = bound !== state.bound;
      const base = bindingChanged === false ? state : { ...state, bound, lastSeq: seq };
      if (type === 'system/message') {
        if (confirmsInjection(event, prompt)) {
          // 系统提示词每次 replace 都重新记录同一份正文，证据 seq 跟到最新事件。
          return {
            ...base,
            lastSeq: seq,
            injected: true,
            injectedFromTurn: state.injected ? state.injectedFromTurn : turnOf(event),
            injectedEvidenceSeq: seq,
          };
        }
        if (state.injected && clearsEvidence(event, state.injectedEvidenceSeq)) {
          return { ...base, lastSeq: seq, injected: false, injectedFromTurn: null, injectedEvidenceSeq: null };
        }
        return base;
      }
      const counted = type === 'assistant/message' || type === 'step/start' || type === 'llm/retry-started';
      if (!counted) return base;
      // 证据之前的事件不计，也不改状态；范围由 seq 明确划定，不猜顺序。
      if (!state.injected || state.injectedEvidenceSeq === null || seq <= state.injectedEvidenceSeq) return base;
      const turn = turnOf(event);
      if (turn === null) return base;
      const key = String(turn);
      const previous = state.turns[key] ?? { responses: 0, steps: 0, retries: 0 };
      const next = type === 'assistant/message'
        ? { ...previous, responses: previous.responses + 1 }
        : type === 'step/start'
          ? { ...previous, steps: previous.steps + 1 }
          : { ...previous, retries: previous.retries + 1 };
      return { ...base, lastSeq: seq, turns: { ...state.turns, [key]: next } };
    },
    wire: {
      viewSchema,
      view: state => {
        const bound = state.bound === true;
        return {
          schema: PROJECTION_SCHEMA,
          plugin: 'dsh-communication',
          policyVersion,
          // 旧客户端只读这两个布尔：eligible 已叠加「当前绑定」，所以未绑定会话自动隐藏。
          eligible: state.eligible === true && bound,
          // 当前绑定的动态说明；⛔ 不是历史日志事实（历史注入证据在 injected/turns 里）。
          topicBound: bound,
          injected: state.injected,
          injectedFromTurn: state.injectedFromTurn,
          injectedEvidenceSeq: state.injectedEvidenceSeq,
          estimate: {
            method: tokensPerRequest === null ? 'unavailable' : ESTIMATE_METHOD,
            tokensPerRequest,
          },
          extraModelCalls: 0,
          turns: Object.keys(state.turns)
            .sort((left, right) => Number(left) - Number(right))
            .map(key => ({
              turn: Number(key),
              responses: state.turns[key].responses,
              steps: state.turns[key].steps,
              retries: state.turns[key].retries,
            })),
        };
      },
    },
  };
}

/**
 * 从 wire 视图里取某一轮的用量行（仅当已注入、本会话合格、且该轮不早于注入轮）。
 * @param {object|null} view wire 视图。
 * @param {number} turn 轮号。
 * @returns {{turn: number, responses: number, steps: number, retries: number}|null} 该轮行或 null（不显示）。
 */
export function usageTurn(view, turn) {
  if (view === null || typeof view !== 'object' || view.injected !== true || view.eligible !== true) return null;
  if (!isSeq(turn)) return null;
  const from = view.injectedFromTurn;
  if (isSeq(from) && turn < from) return null;
  const rows = Array.isArray(view.turns) ? view.turns : [];
  return rows.find(row => row !== null && typeof row === 'object' && row.turn === turn) ?? null;
}

/**
 * 注册投影视图。只依赖 `ctx.sessionProjections`；不注册事件、不订阅日志、不改会话。
 * @param {object} ctx 宿主插件上下文。
 * @param {{prompt?: string, policyVersion?: string, projectRoot?: string, isBound?: Function, [key: string]: unknown}} options 注册参数（其余字段忽略）。
 * @returns {{key: string, stateVersion: number, dispose: () => void}} 注册句柄。
 */
export function registerUsageView(ctx, options = {}) {
  const registry = ctx?.sessionProjections;
  if (!registry || typeof registry.register !== 'function') {
    throw new Error('communication: 需要 sessionProjections 服务才能显示用量投影');
  }
  const definition = createUsageProjectionDefinition({
    prompt: options.prompt,
    policyVersion: options.policyVersion,
    projectRoot: options.projectRoot,
    workspace: options.workspace,
    isBound: options.isBound,
  });
  const dispose = registry.register(definition);
  return {
    key: options.workspace === true ? 'workspaceCommunicationUsage' : PROJECTION_KEY,
    stateVersion: STATE_VERSION,
    dispose: typeof dispose === 'function' ? dispose : () => {},
  };
}

/**
 * 注册投影，并处理「旧 0.1.1 入口的 v1 注册尚未随 fiber 卸载释放」的竞态：
 * registry 拒绝同一 key 以不同 stateVersion 共享，这时不把插件当已验收，而是返回结构化状态
 * `deferred` 并只安排一次普通本地重试（不循环）；重试仍冲突 ⇒ `failed` + error，明显未就绪。
 * 成功的注册用 ctx.effect 显式持有 dispose，fiber 卸载时随之释放。
 * @param {object} ctx 宿主插件上下文。
 * @param {object} options 传给 registerUsageView 的参数。
 * @param {{register?: Function, schedule?: (fn: Function) => unknown, cancel?: (timer: unknown) => void}} [hooks] 测试注入点。
 * @returns {{key: string, stateVersion: number, status: 'ready'|'deferred'|'failed', error: string|null, dispose: () => void}} 结构化注册状态。
 */
export function registerUsageViewWithHandoff(ctx, options = {}, hooks = {}) {
  const register = typeof hooks.register === 'function' ? hooks.register : registerUsageView;
  const schedule = typeof hooks.schedule === 'function' ? hooks.schedule : (fn => setTimeout(fn, 300));
  const cancel = typeof hooks.cancel === 'function' ? hooks.cancel : (timer => { if (timer !== undefined && timer !== null) clearTimeout(timer); });
  const disposers = [];
  const state = {
    key: options.workspace === true ? 'workspaceCommunicationUsage' : PROJECTION_KEY,
    stateVersion: STATE_VERSION,
    status: 'blocked',
    error: null,
    dispose: () => {
      for (const dispose of disposers.splice(0)) {
        try { dispose(); } catch { /* 卸载阶段不因单个 disposer 失败中断 */ }
      }
    },
  };
  const attach = handle => {
    if (typeof handle?.dispose === 'function') disposers.push(handle.dispose);
    return handle;
  };
  if (typeof ctx?.effect === 'function') {
    // 显式持有（含延迟重试得到的）注册 dispose；fiber 卸载时一起释放。
    ctx.effect(() => () => state.dispose(), 'communication.usageProjection');
  }
  try {
    attach(register(ctx, options));
    state.status = 'ready';
    return state;
  } catch (error) {
    const message = String(error?.message ?? error);
    if (!/stateVersion/.test(message)) {
      state.status = 'failed';
      state.error = message;
      state.dispose();
      throw error;
    }
    state.status = 'deferred';
    state.error = message;
    let timer = null;
    timer = schedule(() => {
      timer = null;
      try {
        attach(register(ctx, options));
        state.status = 'ready';
        state.error = null;
        ctx?.logger?.info?.('communication: 投影 v%s 延迟注册完成', STATE_VERSION);
      } catch (retryError) {
        state.status = 'failed';
        state.error = String(retryError?.message ?? retryError);
        ctx?.logger?.error?.('communication: 投影 v%s 持续注册冲突，未就绪：%s', STATE_VERSION, state.error);
      }
    });
    disposers.push(() => cancel(timer));
    ctx?.logger?.warn?.('communication: 投影 v%s 未就绪（旧注册未释放），已安排一次本地重试：%s', STATE_VERSION, message);
    return state;
  }
}
