// GENERATED-BY: session-<UUID>（DSH agent，2026-12-02 17:12 +08:00）
// LAST-EDIT: DSH 子 agent，2026-12-16（工作区模式 systemPrompt section 名按项目根唯一，避免与 profile 根旧项目
//   已注册的 `dsh-communication:principles` 同 scope 重名导致 apply 抛错、投影未就绪、永远无法注入；非工作区保持原名）。
// PREVIOUS-LAST-EDIT: DSH 子 agent，2026-12-15 +08:00（增加可选动态门 isPluginEnabled，仅从非序列化显式注入读取；未注入保持原行为）。
// PREVIOUS-LAST-EDIT: DSH 子 agent，2026-12-04 +08:00（0.3.0：新增 ask_user_question 事件转交观察者的独立薄桥；版本 query 0.3.0 穿过 ESM cache）。
// PURPOSE: 安装项目内主 agent 的稳定沟通指令（提示词/润色路径不新增模型请求），以及 ask_user_question 的提问转交薄桥。
//   ⚠️ 桥把问题交给原观察者，观察者可能多出一次正常计费的回合（observer 开销，不是本插件的提示词/润色调用）。
// ORIGIN: 原生 dsh-persona 的 systemPrompt.section 接口；install/agent-instruction-filter 的root判定；install/dsh-status-review/binding.mjs 的只读绑定查询；
//   FRAMEWORK_EXPECTATIONS §15.10 的提问转交预期。
// CUMULATIVE-DELTA: 第三版（0.3.0）。①新增 question-bridge.mjs：prepend 到 user-questions/request，绑定主会话把完整问题/选项转交观察者，
//   GUI 仍 next() 一次并原样返回答案；转交失败走 followup + frameworkRepair.submit(wait:false)，不直发飞书；②入口与新 id 改由
//   entry-0.3.0.mjs / cordis.patch.yml 重建，避免旧 ESM 模块；③沟通提示词与用量计量保持 0.2.0 不变。
//   本版追加：apply 第三参数（非序列化依赖）可注入 isPluginEnabled(id, agentOrSessionId)；提示词与提问桥据此动态门控，
//   未注入时不改变既有行为；函数不写进 profile/config。

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inProject, isRoot, sha } from './core.mjs?v=0.3.0';
import { COMMUNICATION_PROMPT, POLICY_VERSION } from './prompt.mjs';
import { registerUsageViewWithHandoff } from './usage-view.mjs?v=0.3.0';
import { isBound, sessionIdOf } from './topic-binding.mjs';
import { registerQuestionBridge } from './question-bridge.mjs?v=0.3.0';

export const name = 'communication';
export const inject = ['systemPrompt', 'agents', 'sessionProjections'];
/** 插件版本：与 package.json 的 version 同步；只写进日志，不参与判定。 */
export const VERSION = '0.3.0';
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * 作用域判定：项目根、主会话、当前有效专题绑定，三者同时成立才注入。
 * isBound 每次都重新只读查询（缺库/坏库/ID 缺失一律 false），不缓存、不自动绑定。
 * @param {object} ctx 宿主插件上下文。
 * @param {string} root 项目根目录。
 * @returns {(agent: unknown) => boolean} 判定函数。
 */
import { boundWorkspaceTopics } from '../dsh-status-review/binding.mjs';
function mainSessionMatches(ctx, root, query, enabled = () => true) {
  return agent => enabled(agent) && isRoot(ctx, agent)
    && inProject(agent?.session?.header?.cwd, root)
    && isBound(root, sessionIdOf(agent), query);
}

/**
 * systemPrompt section 名。单项目安装保持原名；工作区模式（config.databasePath 显式给出）按项目根唯一，
 * 与 usage-view 的投影 key 按 workspace 区分同口径（workspaceCommunicationUsage）。
 * 目的：profile 根旧项目插件已注册 `dsh-communication:principles` 时，本组件仍能在同一 scope 挂载，
 * 不覆盖宿主原有 section。注入文本判定（system/message 含完整 prompt）与 section 名无关。
 * @param {boolean} workspace 是否工作区模式。
 * @param {string} root 已解析的项目根目录。
 * @returns {string} section 名。
 */
export function sectionNameFor(workspace, root) {
  return workspace === true
    ? `dsh-communication:principles:workspace:${sha(root).slice(0, 12)}`
    : 'dsh-communication:principles';
}

export function apply(ctx, config = {}, dependencies = {}) {
  if (config.enabled === false) return;
  const root = path.resolve(config.projectRoot ?? DEFAULT_ROOT);
  if (config.databasePath !== undefined && (!path.isAbsolute(config.projectRoot ?? '') || !path.isAbsolute(config.databasePath) ||
      path.relative(path.join(root, '.autoresearch', 'runtime.sqlite3'), config.databasePath))) throw new Error('communication: invalid workspace databasePath');
  const workspace = config.databasePath !== undefined;
  const query = workspace ? boundWorkspaceTopics : undefined;
  // 动态门只从显式非序列化依赖注入；未注入时保持原有判定，不写进 config/profile。
  const isPluginEnabled = typeof dependencies?.isPluginEnabled === 'function' ? dependencies.isPluginEnabled : undefined;
  const pluginOn = (id, agent) => {
    if (isPluginEnabled === undefined) return true;
    try { return isPluginEnabled(id, agent) === true; } catch { return false; }
  };
  const matches = mainSessionMatches(ctx, root, query, agent => pluginOn('communication', agent));
  const projection = registerUsageViewWithHandoff(ctx, {
    workspace,
    isBound: (project, session) => isBound(project, session, query),
    projectRoot: root,
    prompt: COMMUNICATION_PROMPT,
    policyVersion: POLICY_VERSION,
  });
  // text 回调仅返回固定文本或空串；每轮情境由主 agent 已有上下文判断。
  // 绑定在这里每次装配重查：同一会话解绑/重绑无需重启插件。
  // section 名按工作区模式区分：workspace-host 会在已有 profile 根 communication 的同一 scope 再挂一份，
  // 固定同名会撞上宿主已有 section（SystemPrompt 对同 scope 重名直接 throw），故工作区模式按项目根唯一。
  ctx.effect(() => ctx.systemPrompt.section({
    name: sectionNameFor(workspace, root), order: 3000, interpolate: false,
    text: context => matches(context?.agent) ? COMMUNICATION_PROMPT : '',
  }), 'communication.principles');
  // 提问转交桥与提示词/用量互相独立：桥注册失败不影响沟通指令与开关。
  let bridge;
  try {
    bridge = config.externalQuestionBridge === true ? { status: 'external' }
      : registerQuestionBridge(ctx, { projectRoot: root, pluginVersion: VERSION, query, isPluginEnabled });
  } catch (error) {
    ctx.logger?.warn?.(`communication 提问桥接线失败（不影响沟通指令）：${error?.message ?? String(error)}`);
    bridge = { status: 'failed' };
  }
  ctx.logger?.info?.('communication 已注册；version=%s policy=%s promptSha256=%s projectRoot=%s section=%s 投影状态=%s 提问桥=%s', VERSION, POLICY_VERSION, sha(COMMUNICATION_PROMPT), root, sectionNameFor(workspace, root), JSON.stringify({
    projection: projection.key,
    stateVersion: projection.stateVersion,
    status: projection.status,
    error: projection.error,
  }), bridge.status);
  return { status: projection.status, projection, bridge: bridge.status };
}
