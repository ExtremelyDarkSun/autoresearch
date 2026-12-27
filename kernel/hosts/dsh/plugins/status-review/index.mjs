// PORTED-BY: DSH agent（r98-status-publication，2026-12-10 +08:00）。把
//   kernel/adapters/dsh-source/dsh-status-review/index.mjs 移植成**公开宿主**接线；正文语义一条未删。
// 移植改动（源模块复用范围见 README）：
//   ① 续接池换成公开宿主版 `./continuable.mjs`（源自 plugins/framework-repair，已在本树跑过回归），
//      并用 `./pool-adapter.mjs` 补 `has()` 与 `retain(...).unconfirmed`；池选项按新签名
//      （scribe：workspace-write + requireReadOnly:false；focus：默认只读 + 零模型工具）。
//   ② 删除 `registerReadonlyScribeProvider(ctx, {profileDir})`：新口径的 scribe 是**可写**子会话，
//      经池与原生 `startContinuable` 真实派出，不再注册「只读 scribe provider」。证据读取观测仍用
//      `collectReadObservations`（纯函数，只读会话事件），未改。
//   ③ 根会话资格：`ctx.agents.roots()` 只在宿主提供时作为附加条件；主判据仍是 header
//      （非 subagent、delegationDepth 0）+ `projectMatch(root, cwd)`（与本树其它插件同口径）。
//   ④ 启动时 `ctx.agents.list()` 变成可选（宿主不给 roster 时只挂后续 `agent/created`）。
//   ⑤ 加载标记新增 `portedFrom` / `hostPort` 两个字段，⛔ 不改既有字段名与含义。
//   ⑥ `defineTool` 允许经 `dependencies.defineTool` 注入（与本树 framework-repair 同一写法），
//      仅为隔离测试能在没有真实 profile 的机器上跑真实工具定义；生产路径仍从 profile 解析官方 dsh-tools。
//   ⑦ 启用口径按本树约定收紧：`config.enabled !== true` 直接不注册（源实现是「非 false 就开」）。
//      ⛔ 装了插件不等于启用；要启用必须在 profile 里显式写 enabled: true。
// ⛔ 未验证：本文件只在隔离假宿主上验过；真实 Host 加载、真实模型 scribe 与授权 ws 一律另验。
// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:03 +08:00)
// FINAL-DELTA: session-<redacted> 主会话 (2026-11-22 00:19 +08:00)：主会话系统提示与加载标记同步 24KiB 页长上限及一次性整理口径。
// LAST-EDIT: DSH agent（2026-12-24 +08:00）。scribe 任务提示给出绑定页面的真实绝对路径并要求逐字使用（见 core.mjs reviewPrompt）；写面拒绝文案回指同一真实路径；REVIEW_TOOL_REVISION 换版以解冻旧失败缓存。此前：
// PREVIOUS-LAST-EDIT: 2026-12-16 独立派工跟随父请求。此前： 2026-12-15 增加可选动态门 isPluginEnabled(id, agentOrSessionId)（仅从第三参数依赖注入）：
//   停用时 submit_topic_report 明确拒绝、prompt/催审/关注核对停止，但 stream/present/写面绑定与 TopicOperation 安全守卫继续挂载；
//   发布前改用 bindingAlive() 复检门、绑定、代际；轮末关注核对的每个异步回调返回后再次复检动态门，停用后不投递迟到提示。未注入时行为与原版一致。
// PREVIOUS-LAST-EDIT: 2026-12-13 显式 databasePath + pythonExecutable 接入便携权威库；每次只读查询，不缓存任期。
// PREVIOUS-LAST-EDIT: DSH agent（2026-12-11 +08:00）r105-status-write-fix。**把 scribe 写面从「事后比对」改成「执行前限制」**：
//   派 scribe 前解析本次绑定的唯一 STATUS.md 真实绝对路径（目录/页面是链接或解析不到就不派），把它作为
//   本次 run 的 writeScope 传进池；scribe 子会话 scope 在 agent/created（首队列释放之前）挂执行前路径约束，
//   只放行 write/edit 写到这一个文件。执行后再补一层写调用审计（不看页面有没有变），目标不可核或指向别处即拒发布。
//   ⛔ 未放宽：5 个工具与 workspace-write 不变、shell/任意外部 exec 仍不可用、edits 必填、目录比对、四类阻断、
//   真实 read 核验、快照不可覆盖、未审链接拦截全部不变。⛔ 失败去重仍是同一实例内（memory-only），未加持久台账。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29 13:52 +08:00）。事件式提交：系统提示与工具描述只列事件点（默认继续研究、不默认发报告），轮末提示改为「先判断实质变化、无实变沿用旧快照」的软提示；完全相同已通过请求复用原回执与快照（先核来源字节、快照字节、代际与取消，热重载后回落到持久回执匹配）；相同失败输入返回原失败、不自动重试、不换人；上次没读完的必读证据跨轮重列；present/stream 拒绝文案不再催重交。⛔ 未放宽：真实 read 核验、来源格式校验、四类阻断、快照不可覆盖、未审链接拦截与安全停机不等待。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。summary 明确为「本轮科学判断增量」、evidence_paths 为事实来源；系统提示改成 scribe 把增量并入各节并整页精简，主agent不必先手改整页；加载标记新增 scribeIncrementPolicy=summary-increment-merge。可写面、edits 必填、目录比对、发布后无作者验收均不变。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。scribe 从只读改为可写精简：池放开 write/edit + 工作区可写沙箱；执行后按专题目录比对保证「只改了 STATUS.md」；改了页面但无 edits 留痕即拒发布；回执/诊断/返回文本都记改动；验收环节取消。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-28）。关注检查同父会话、专题和任期固定身份续接，轮数及字符预算只提示；加载标记公布该策略。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27 15:5x +08:00)。催审路径读现状页与提交用同一个安全读取上限：超 256 KiB 的页面不再被当成不可读而静默不催审。
// PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-26 15:38 +08:00)。未审链接改在链接级移除；present 拒绝给出已审快照路径；催审只看正文变化；被拦目标进诊断。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-25 +08:00）。每轮独立核对真实用户关注，接入有限补写和持久状态，不依赖页面变化。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-24 18:36 +08:00）。来源格式失败日志附专题、稳定错误码、字段与原因，不存审阅正文。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-24 15:5x +08:00)。主会话提示与加载标记改为「现状页不设行数/字节上限、不搬 STATUS_HISTORY」（用户 2026-11-24 裁定）。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-22)。专题文件与启动操作增加执行前绑定检查。
// PREVIOUS-LAST-EDIT: session-<redacted> 主会话 (2026-11-22 00:19 +08:00)。提示与加载标记同步 24KiB，禁止逐字节反复删补。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21 19:46 +08:00)。停止未确认时阻断换代提交，失败仍抑制自动提示。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21)。按专题任期原生续接，模型工具白名单与逐轮read核验。
// PREVIOUS-LAST-EDIT: session-<redacted>（2026-11-21 11:05 +08:00）。绑定隔离与增量审阅修复。
// PURPOSE: DSH项目限定的报告提交工具，自动审阅并直接精简现状页（可写面只有这一份页面），发布前过滤未审页面链接。
// ORIGIN: none
// CUMULATIVE-DELTA: 同任期固定报告/关注身份路由冲突在派工前拒绝，不缓存为材料失败。 工作区派工按父会话实时路由，保持角色隔离。此前： 2026-11-29（事件式提交与去重）：用户批准「默认继续研究不默认发报告」——① 系统提示与工具描述改成事件式（重要结果、结论/方向/解释边界改变、实验实际启动/阶段完成/停跑/替代/结束、真人目标/判据/资源边界改变才提交；普通排错、读日志、轮数、等待、措辞不单独报，同阶段合并）；② 轮末正文变化最多一次软提示，要求先判断实质变化、无实变继续工作并沿用旧快照；③ 完全相同已通过请求返回原回执与链接，不派 scribe、不新建 UUID 快照（复用前核来源字节、快照字节、代际与取消；热重载后用持久回执匹配，见 core.matchPublishedReceipt）；④ 相同失败输入返回原失败，不因摘要措辞、force_full 或减少证据绕过，证据/规则/页面正文实际修复或工具修复版本变化才允许再审；⑤ present/stream 拒绝文案不再催重交。⛔ 未审正文仍禁止发布、stream 与 present 拦截、真实 read 核验、四类阻断与安全停机不等待审阅全部保留。 此前：2026-11-29（增量并入整页）：用户裁定主agent只提供本轮新增研究事实、实际设置、结果、科学判断、下一步及证据，scribe 负责把增量并入现状/实验/结论/下一步各节并维护整页一致性；减字只删同事实重复、流程与编辑说明及长句，不设行数/字数门槛。实现：工具描述与系统提示改口径（summary=科学判断增量、evidence_paths=事实来源、不必先手改整页），加载标记加 scribeIncrementPolicy；固定规则与 delta 提示的并入要求见 core.mjs。⛔ 写面仍只有 STATUS.md、edits 必填、目录比对、四类阻断、真实 read 核验与快照不可覆盖均未放宽。 此前：2026-11-29（scribe 可写精简，用户逐字「scribe应该从只读变成可写，写的目标是精简status.md的表达」「验收不用验收，scribe自己改完就好」「改完不用申了，可以又改又发」「改动要留痕」）：池工具面加 write/edit、沙箱改 workspace-write；执行后读回页面，若被改则①比对专题目录，STATUS.md 以外有改动即拒发布②无 edits 留痕即拒发布③用改后字节发布并记 before/after 与行级增删；回执新增 reviewedStatusSha256 / edits；工具返回与诊断都报改动；作者验收环节取消。⛔ 未放宽四类阻断、证据逐行核验与快照不可覆盖。 此前：2026-11-28：关注检查改 sticky 固定身份，预算只提示；与报告审阅分池，零工具及停止隔离保持。此前：2026-11-27：催审（`agent/turn-stopping`）读现状页改用 `STATUS_READ_SAFETY_BYTES`，与 `buildSubmission` 同一个上限 —— 之前用 `readProjectFile` 默认 256 KiB，页面到 300 KB 级就抛 `SOURCE_TOO_LARGE` 被吞成 `binding-page-unreadable` ⇒ 既不建基准也不催审。 此前： 2026-11-26：未审链接只在链接级移除、正文保留（stream 层）；present 拒绝分已审/未审两种并给出快照路径；轮末催审只看正文是否相对已发布版本变化，不再把「拦过链接」当成「没发布」；被拦目标写入 `blocked-links` 诊断。 此前： 2026-11-25：每轮独立核对真实用户关注，接入有限补写和持久状态，不依赖页面变化。 此前： 2026-11-24 sources_read修复：来源格式失败日志附专题、稳定错误码、字段与原因，不存审阅正文。 此前：2026-11-24：现状页取消页长限制后，主会话提示改成「不设行数或字节上限、旧轮次留在本页」，loaded.json 标记改 statusReadSafetyBytes + statusPageLimit='none'。此前：2026-11-22 操作检查：工具执行前核对专题写入与已知启动路径的有效绑定，阻断时给接手步骤，只读与独立停机放行。2026-11-22：主会话提示写明 200行/24KiB（24576字节）与超限一次性整理口径；loaded.json 增加 statusMaxBytes 字段供部署后核对（本条由 2026-11-24 取代）。2026-11-21：按专题任期原生续接，模型工具白名单与逐轮read核验。 四版。mount 的 scanStatus/inject 全量包进 try/finally：失败写 mount-unavailable 诊断并保留一个 blocked 的 state（stream 仍拦），不再抛给 agent/created；inject 后按 Cordis 公开 fiber.state 确认（2=ACTIVE，3/4=失败/释放），异步失败另用不 await 的短定时器复查；present guard 对每个 file.path 单独包 Markdown，其余参数递归取字符串直接判，不走 JSON.stringify。
//   三版。profile 目录不再只认 env：config.profileDir（绝对）> ctx.get('profileContext').patchPath
//   的目录 > DSH_PROFILE_DIR，三者都缺才报错；loadTools 用解析出的 profileDir，并把同一个值传给
//   registerReadonlyScribeProvider（provider 不再重复解析）。用 ctx.get 而不是 ctx.profileContext：
//   Cordis 对未 inject 的服务属性会直接抛（cordis/src/reflect.ts:144）。
//   二版。放行表改为 路径→reportSha256 的 Map；stream/present 一律走
//   state.allowReportPath（同步读回快照文件核对当前字节哈希），快照被改过即立刻不再放行。
import fs from 'node:fs/promises';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildSubmission, parseReview, projectMatch, publishSnapshot, reviewPrompt, scanStatus, requireEvidenceReads, sha256, planReview, readProjectFile, topicPath, contentText, diffLines, STATUS_READ_SAFETY_BYTES, EVIDENCE_MAX_BYTES, EVIDENCE_TOTAL_BYTES, REVIEW_TOOL_REVISION, approvedRequestKey, failureInputKey, sameFailureInputs, matchPublishedReceipt } from './core.mjs';
import { collectReadObservations } from './host.mjs';
import { createContinuationPool } from './continuable.mjs';
import { adaptPool } from './pool-adapter.mjs';
import { boundTopics as legacyBoundTopics } from './binding.mjs';
import { createSyncTopicBindingReader } from '../../tools/topic-binding.mjs';
import { checkTopicOperation } from './operation-guard.mjs';
import { guardStream, findStatusTargets } from './stream.mjs';
import { createFocusHook } from './focus-hook.mjs';

export const name = 'status-review';
export const inject = ['agents', 'subagents'];
const TOOL = 'submit_topic_report';
/** 审阅 scribe 的工具面：读证据 + 写/编辑那一份现状页。写面限制＝子会话 scope 上的执行前路径约束（guardExec）
 *  ＋执行后写调用审计＋专题目录比对兜底；三者任一不过都不发布。 */
const SCRIBE_TOOLS = Object.freeze(['read', 'glob', 'grep', 'write', 'edit']);
const normalPath = p => path.resolve(p).replaceAll('\\', '/').toLowerCase();
/** Cordis Fiber 的公开状态值：2 = ACTIVE，3 = 失败，4 = 已释放（cordis/src/fiber.ts）。 */
const FIBER_ACTIVE = 2;
const FIBER_FAILED = 3;
const FIBER_DISPOSED = 4;
/** present 参数的递归深度上限：present 的参数是 JSON，正常远小于这个值。 */
const MAX_ARG_WALK_DEPTH = 16;
/** 热重载后找持久回执时最多读多少个发布目录：只读 receipt.json，不递归，不建索引。 */
const RECEIPT_SCAN_LIMIT = 200;
/**
 * 事件式提交的五类事件（用户 2026-11-29 批准）。系统提示、工具描述、轮末软提示共用这一份，
 * 避免三处文案各说一套；「默认继续研究、不默认发报告」由调用处说明。
 */
const REPORT_EVENTS = '① 重要结果（工程改动若改变可行性或解释也算）；② 结论、方向或解释边界改变；③ 实际实验启动、重要阶段完成、停跑、替代或结束（含停止条件变化）；④ 真人研究目标、判据或资源边界改变；⑤ 真人明确要求报告';
/**
 * 放行判定：路径必须已登记，且磁盘上的当前字节仍等于登记时的 reportSha256。
 * 只读自述或文本里的 hash 一律不算数——快照被改过、被删掉都立刻失效（fail closed）。
 * @param {Map<string, string>} allowed - normalPath → 发布时的 reportSha256。
 * @param {string} candidate - 待判定的路径写法（stream 的 pathForms 会传多种等价写法）。
 * @returns {boolean} 是否放行。
 */
function allowReportPath(allowed, candidate) {
  if (typeof candidate !== 'string' || candidate === '') return false;
  const expected = allowed.get(normalPath(candidate));
  if (typeof expected !== 'string') return false;
  try { return sha256(readFileSync(path.resolve(candidate))) === expected; } catch { return false; }
}
/**
 * present 的候选文本：每个 file.path 单独包成 Markdown，其余参数递归取出所有字符串。
 * 不 JSON.stringify —— JSON 会把路径里的反斜线转义成 `\\`，已审路径因此匹配不上而误拦；
 * 递归遍历拿到的就是参数里的原字符串。
 * @param {unknown} args - present 的 arguments。
 * @returns {string[]} 去重后的候选文本。
 */
function presentCandidates(args) {
  const candidates = [];
  const seen = new Set();
  const push = text => {
    if (typeof text !== 'string' || text === '' || seen.has(text)) return;
    seen.add(text);
    candidates.push(text);
  };
  if (Array.isArray(args?.files)) {
    for (const file of args.files) {
      if (typeof file?.path === 'string' && file.path !== '') push(`[文件](<${file.path}>)`);
    }
  }
  const walk = (value, depth) => {
    if (depth > MAX_ARG_WALK_DEPTH) return;
    if (typeof value === 'string') { push(value); return; }
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return; }
    for (const key of Object.keys(value)) walk(value[key], depth + 1);
  };
  walk(args, 0);
  return candidates;
}
function nudge(text) {
  return Object.freeze({ id: randomUUID(), role: 'user', content: [{ type: 'text', text }], source: { kind: 'status-review' } });
}
/**
 * scribe 的写工具面：只有这两个工具会落到文件上，所以只有它们需要目标核验。
 * 其它工具（含 shell / 任意外部 exec）不在 scribe 的 5 个工具里，由池的工具名 guard 在执行前直接拒。
 */
const SCRIBE_WRITE_TOOLS = Object.freeze(['write', 'edit']);
/** write/edit 的官方目标参数名（与 host.mjs 解析 read 的字段同一组）。 */
const WRITE_PATH_FIELDS = Object.freeze(['file_path', 'path']);
/** 键名像路径的参数都要按同一目标核验：多目标或多出来的路径字段不能只查一个就放行。 */
const PATHISH_KEY = /path|file|dir|target|dest|source|src|link|uri|url/i;
/** 参数递归深度上限：超过就按「写目标不可核」拒，不猜。 */
const WRITE_ARG_DEPTH = 8;
const textOf = error => (error instanceof Error ? error.message : String(error));
/**
 * 把一条写调用的参数摊平成「路径候选」清单：任何键名像路径的字符串都要列出来。
 * 解析不了就是解析不了（调用方按「写目标不可核」拒绝），⛔ 不当作「没有目标所以没事」。
 * @param {unknown} args - 已解析的参数对象。
 * @returns {{key: string, value: string}[]} 候选清单。
 */
function writeTargetCandidates(args) {
  const found = [];
  const walk = (value, keyPath, depth) => {
    if (depth > WRITE_ARG_DEPTH) throw new Error('参数层级过深，无法核验写目标');
    if (typeof value === 'string') {
      const key = keyPath[keyPath.length - 1] ?? '';
      if (value !== '' && PATHISH_KEY.test(key)) found.push({ key: keyPath.join('.'), value });
      return;
    }
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) { for (const item of value) walk(item, keyPath, depth + 1); return; }
    for (const key of Object.keys(value)) walk(value[key], keyPath.concat(key), depth + 1);
  };
  walk(args, [], 0);
  return found;
}
/**
 * 一条候选是否**就是**本次绑定的那份现状页：两边都按真实绝对路径比，所以
 * 大小写、斜杠、`..`、相对/绝对写法都能正确归一到同一个文件；解析不到、跑到链接后面、
 * 或指向别处（别的专题、研究代码、专题子目录、项目外）一律不是。⛔ 不猜、不模糊匹配。
 * @param {string} value - 参数里的原始路径字符串。
 * @param {string} cwd - 子会话工作目录（写工具按它解析相对路径）。
 * @param {object} scope - 本次 run 的写目标。
 * @returns {boolean} 是否同一个文件。
 */
function sameAsBoundStatus(value, cwd, scope) {
  if (typeof value !== 'string' || value === '' || value.includes('\0') || /[\r\n]/.test(value)) return false;
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return false;
  if (typeof scope?.real !== 'string' || scope.real === '') return false;
  try {
    // 目标必须真的存在：scribe 的活是改这一份已存在的页面，不是新建文件。
    const real = realpathSync(path.resolve(cwd, value));
    return normalPath(real) === normalPath(scope.real);
  } catch { return false; }
}
/**
 * 执行前核验一条写调用。返回 allow=false 时宿主会在工具真正执行前就短路 —— 这是「不能真的改」，
 * 不是「改完再拒发布」。
 * @param {{name?: string, arguments?: unknown}} exec - 宿主传入的执行请求。
 * @param {object|undefined} scope - 本次 run 的写目标（缺 ⇒ 拒）。
 * @param {string} [cwd] - 覆盖子会话 cwd（事后审计用，事件里没有 agent）。
 * @returns {{allow: boolean, reason?: string, targets: string[]}} 判定。
 */
function inspectWriteCall(exec, scope, cwd) {
  const name = exec?.name;
  if (!SCRIBE_WRITE_TOOLS.includes(name)) return { allow: true, targets: [] };
  const deny = reason => ({ allow: false, reason, targets: [] });
  if (!scope || typeof scope !== 'object' || typeof scope.real !== 'string' || scope.real === '') return deny('本次没有已核的可写目标（未绑定专题或未经派审阅）');
  let args = exec?.arguments;
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { return deny('写调用参数不是可解析的 JSON'); } }
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return deny('写调用参数不是对象');
  let candidates;
  try { candidates = writeTargetCandidates(args); } catch (error) { return deny(textOf(error)); }
  const primary = candidates.filter(item => WRITE_PATH_FIELDS.includes(item.key.split('.').at(-1)));
  if (primary.length === 0) return deny('参数里没有 file_path/path，无法确定写目标');
  const base = cwd ?? exec?.agent?.session?.header?.cwd;
  const bad = candidates.filter(item => !sameAsBoundStatus(item.value, base, scope))
    .map(item => `${item.key}=${item.value}`);
  if (bad.length) return { allow: false, reason: `写目标不是本次绑定的 STATUS.md：${bad.slice(0, 5).join('、')}`, targets: bad };
  return { allow: true, targets: candidates.map(item => `${item.key}=${item.value}`) };
}
/**
 * 池的 guardExec：挂在 scribe 子会话 scope 上，在工具执行前短路。
 * @param {object} exec - {name, arguments, agent}。
 * @param {object} entry - 池条目，entry.writeScope 是本次 run 的写目标。
 * @returns {string|undefined} 拒绝文案（宿主据此不执行该工具）；undefined = 放行。
 */
function scribeWriteGuard(exec, entry) {
  const scope = entry?.writeScope;
  const verdict = inspectWriteCall(exec, scope);
  if (verdict.allow && SCRIBE_WRITE_TOOLS.includes(exec?.name) && scope?.bindingAlive?.() !== true) {
    verdict.allow = false;
    verdict.reason = '无法确认原会话仍负责本次审阅的专题和代次';
  }
  if (verdict.allow) return;
  try { scope?.onDenied?.({ tool: String(exec?.name ?? ''), targets: verdict.targets.slice(0, 5), reason: verdict.reason }); }
  catch { /* 记录失败不改变拒绝 */ }
  return `scribe 写面限制：${verdict.reason}。本次写调用未执行。scribe 只能写本次绑定的那一份 STATUS.md（可写面 = 一个文件），其真实绝对路径是：${scope?.real ?? '（未核）'}。请逐字原样使用该路径；证据、计划、代码与其它专题的文件只能读。`;
}
/**
 * 事后写调用审计：逐条核本轮所有 write/edit 的目标，⛔ 不受「页面是否变化」门控
 * （页面一个字节没变，也可能刚试着写过别的专题或研究代码）。
 * @param {object[]} events - scribe 本轮事件切片。
 * @param {object} scope - 本次 run 的写目标。
 * @param {string} [cwd] - 子会话工作目录。
 * @param {boolean} pageChanged - 本轮页面字节是否变了。
 * @returns {{kind: string, detail: string}[]} 问题清单；空数组 = 没有越界/不可核的写调用。
 */
function auditWriteCalls(events, scope, cwd, pageChanged) {
  const problems = [];
  let seen = 0;
  for (const event of events ?? []) {
    if (event?.type !== 'tool/call') continue;
    const name = event.data?.name;
    if (!SCRIBE_WRITE_TOOLS.includes(name)) continue;
    seen++;
    const verdict = inspectWriteCall({ name, arguments: event.data?.arguments }, scope, cwd);
    if (verdict.allow) continue;
    problems.push({ kind: /无法核|不可解析|不是对象|层级|没有 file_path|没有已核/.test(verdict.reason) ? 'unverifiable' : 'escaped',
      detail: `${name} ${verdict.reason}` });
  }
  // 页面变了却没有任何写调用可核 ⇒ 写目标不可核（宿主裁剪/绕过工具都会落到这里），同样不发布。
  if (pageChanged && seen === 0) problems.push({ kind: 'unverifiable', detail: '现状页字节变了，但本轮没有任何 write/edit 调用记录可核' });
  return problems;
}
/**
 * 派 scribe 之前钉死本次唯一可写目标：专题目录与现状页都要解析成真实绝对路径。
 * 目录或页面本身是链接（解析结果不同于声明路径）⇒ 抛错，本轮不派 scribe 写页。
 * @param {string} root - 项目根（apply 里已 realpath）。
 * @param {string} topic - 专题名。
 * @returns {Promise<{dir: string, real: string}>} 目录与页面的真实绝对路径。
 */
async function resolveWriteScope(root, topic) {
  const declaredDir = path.resolve(root, path.dirname(topicPath(topic)));
  const dir = await fs.realpath(declaredDir);
  if (normalPath(dir) !== normalPath(declaredDir)) throw new Error(`专题目录不是真实路径（可能是链接）：${declaredDir} → ${dir}。本轮不派 scribe 写页。`);
  const declaredPage = path.join(dir, 'STATUS.md');
  const real = await fs.realpath(declaredPage);
  if (normalPath(real) !== normalPath(declaredPage)) throw new Error(`现状页不是真实路径（可能是链接）：${declaredPage} → ${real}。本轮不派 scribe 写页。`);
  return { dir, real };
}
/**
 * 通过后的返回文本。同一份文本会被「完全相同的已通过请求」原样复用 —— 里面的链接仍是那次发布的快照。
 * @param {object} submission - 本次提交（含改后页面）。
 * @param {object} record - publishSnapshot 的回执。
 * @param {object} reviewer - 审阅会话结果。
 * @param {'full'|'delta'|'reuse'} mode - 审阅模式。
 * @param {object|null} edited - scribe 改页留痕（未改页为 null）。
 * @returns {string} 工具返回文本。
 */
function buildPublishText(submission, record, reviewer, mode, edited) {
  const editLine = edited
    ? `页面改动：删 ${edited.removed} 行 / 增 ${edited.added} 行，共 ${edited.hunks} 处；留痕 ${edited.reported.length} 条（${edited.beforeSha256.slice(0, 8)} → ${edited.afterSha256.slice(0, 8)}）。\n\n`
    : '页面改动：本轮未改页面。\n\n';
  return `${submission.summary}\n\n审阅方式：${mode === 'reuse' ? '复用已审内容，未重派scribe' : mode === 'delta' ? '增量审阅' : '完整审阅'}。${edited ? 'scribe 已直接精简页面，改完即发布，无需二次提交或验收。' : ''}\n\n${editLine}[查看本轮已审报告](<${record.reportPath.replaceAll('\\', '/')}>)\n\n审阅会话：${reviewer.sessionId}。链接指向已审版本快照，不是以后会改变的现状页。`;
}
/**
 * 解析 profile 目录（官方 dsh-tools 的解析根）：config.profileDir > `ctx.get('profileContext').patchPath`
 * 的目录 > `DSH_PROFILE_DIR`。三者都缺才失败，不猜、不 hardcode。
 * 用 `ctx.get(...)` 而不是 `ctx.profileContext`：Cordis 对未 inject 的服务属性会直接抛
 * （cordis/src/reflect.ts:144），`?.` 兜不住。
 * @param {object} ctx - 宿主上下文。
 * @param {string} [explicit] - config.profileDir（绝对路径）。
 * @returns {string} 绝对 profile 目录。
 */
function resolveProfileDir(ctx, explicit) {
  if (typeof explicit === 'string' && explicit !== '') {
    if (!path.isAbsolute(explicit)) throw new Error('status-review的profileDir必须是绝对路径。');
    return explicit;
  }
  const patchPath = ctx?.get?.('profileContext')?.patchPath;
  if (typeof patchPath === 'string' && patchPath !== '') {
    const dir = path.dirname(patchPath);
    if (path.isAbsolute(dir)) return dir;
  }
  const env = process.env.DSH_PROFILE_DIR;
  if (typeof env === 'string' && env !== '') return env;
  throw new Error('status-review无法确定profile目录：config.profileDir、ctx.get("profileContext").patchPath、DSH_PROFILE_DIR 均缺失。');
}
/**
 * 从指定 profile 目录解析官方 dsh-tools 并导入（defineTool 的定义来源）。
 * @param {string} profileDir - 绝对 profile 目录。
 * @returns {Promise<object>} dsh-tools 模块。
 */
async function loadTools(profileDir) {
  const require = createRequire(path.join(profileDir, 'package.json'));
  return import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href);
}
export async function apply(ctx, config = {}, dependencies = {}) {
  // 本树口径：派子会话/写专题页这类能力必须显式启用，⛔ 不因为「装了插件」就默认开。
  if (config.enabled !== true) return;
  if (typeof config.projectRoot !== 'string' || !path.isAbsolute(config.projectRoot)) throw new Error('status-review必须配置项目根绝对路径。');
  const profileDir = resolveProfileDir(ctx, config.profileDir);
  const root = await fs.realpath(config.projectRoot);
  if ((config.databasePath !== undefined) !== (config.pythonExecutable !== undefined)) {
    throw new Error('status-review.databasePath 与 pythonExecutable 必须同时显式配置。');
  }
  const boundTopics = config.databasePath === undefined ? legacyBoundTopics : createSyncTopicBindingReader({
    workspaceRoot: root, databasePath: config.databasePath, pythonExecutable: config.pythonExecutable,
  });
  const store = config.storeRelative ?? 'AutoDL实验/框架/state/status_review';
  const diagnostics = path.join(root, 'temp/status_review_runtime');
  await fs.mkdir(diagnostics, { recursive: true });
  // 失败记录不进已审快照目录。按根目录、负责人和任期隔离；损坏时拒绝重派，不产生发布授权。
  async function failureSlot(owner, topic, generation) {
    const scope = sha256(JSON.stringify([await fs.realpath(root), owner, topic, generation]));
    let dir = await fs.realpath(root);
    for (const part of ['AutoDL实验', '框架', 'state', 'status_review_failures']) {
      dir = path.join(dir, part);
      try { await fs.mkdir(dir); } catch (err) { if (err.code !== 'EEXIST') throw err; }
      const stat = await fs.lstat(dir);
      if (!stat.isDirectory() || stat.isSymbolicLink() || path.relative(dir, await fs.realpath(dir))) throw new Error('报告失败记录目录无效');
    }
    const file = path.join(dir, scope + '.json');
    return {
      async read() {
        let raw;
        try {
          if (!(await fs.lstat(file)).isFile()) throw new Error('报告失败记录必须是普通文件');
          raw = await fs.readFile(file, 'utf8');
        } catch (err) { if (err.code === 'ENOENT') return; throw err; }
        const { body, hash } = JSON.parse(raw);
        const payload = body?.failure?.payload;
        if (sha256(JSON.stringify(body)) !== hash || body.scope !== scope || body.version !== 1 ||
            !Array.isArray(body.unread) || !body.unread.every(pair => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && /^[a-f0-9]{64}$/.test(pair[1])) ||
            (body.failure !== null && !(payload?.kind === 'error' && typeof payload.message === 'string') &&
              !(payload?.kind === 'verdict' && payload.result?.published === false && payload.result.verdict === 'changes_requested'))) throw new Error('报告失败记录不完整，不自动重派');
        return body;
      },
      async save(failure, unread) {
        const body = { version: 1, scope, failure, unread: [...unread] };
        const tmp = file + '.' + randomUUID() + '.tmp';
        await fs.writeFile(tmp, JSON.stringify({ body, hash: sha256(JSON.stringify(body)) }), { flag: 'wx', mode: 0o600 });
        await fs.rename(tmp, file);
      },
    };
  }
  const diagnostic = async (kind, data = {}) => {
    await fs.appendFile(path.join(diagnostics, 'events.jsonl'), JSON.stringify({ at: new Date().toISOString(), kind, ...data }) + '\n');
  };
  // 诊断本身失败不能改变数据面（更不能把 agent 创建拖垮）。
  const safeDiagnostic = async (kind, data = {}) => { try { await diagnostic(kind, data); } catch { /* 诊断失败忽略 */ } };
  const reasonOf = error => (error instanceof Error ? error.message : String(error));
  /**
   * 记一个目录下每个文件的大小与修改时间。
   * 只用于核对「scribe 除了 STATUS.md 还动过什么」：不读内容、不进快照、不改任何判定阈值。
   * @param {string} dir - 目录绝对路径。
   * @returns {Promise<Map<string, string>>} 文件名 → `大小:修改时间`。
   */
  const dirStats = async dir => {
    const out = new Map();
    let list;
    try { list = await fs.readdir(dir, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return out; throw error; }
    for (const item of list) {
      if (!item.isFile()) continue;
      try { const stat = await fs.stat(path.join(dir, item.name)); out.set(item.name, `${stat.size}:${stat.mtimeMs}`); }
      catch { /* 读不到就不进基线：宁可漏一个，也不把读失败当改动 */ }
    }
    return out;
  };
  /**
   * 相对基线比对目录，返回被改动/新增/删除的文件名。
   * @param {string} dir - 目录绝对路径。
   * @param {Map<string, string>} before - {@link dirStats} 的基线。
   * @returns {Promise<string[]>} 变化文件名列表。
   */
  const changedFiles = async (dir, before) => {
    const after = await dirStats(dir);
    const changed = [];
    for (const [name, signature] of after) if (before.get(name) !== signature) changed.push(name);
    for (const name of before.keys()) if (!after.has(name)) changed.push(name);
    return changed;
  };
  // 测试注入点（与本树 framework-repair 同一写法）：给 defineTool 才能在隔离假宿主上跑真实工具定义；
  // 生产路径仍是 profile 目录里官方的 @deepseek-ai/dsh-tools。
  const defineTool = dependencies.defineTool ?? (await loadTools(profileDir)).defineTool;
  // 2026-11-29 用户裁定：scribe 从只读改为可写，写面只有专题现状页（章节整理 + 按人读原则删内容 + 表达精简）。
  // 2026-12-11（r105）：写面不再只靠事后目录比对 —— scribe 子会话 scope 上挂执行前路径约束
  // （guardExec ↓），只放行本次绑定的那一份 STATUS.md 真实绝对路径；装不上就不启动该子会话。
  // 动态门只来自第三参数（非序列化依赖），不写进 config/profile；未注入时保持原有判定。
  const isPluginEnabled = typeof dependencies?.isPluginEnabled === 'function' ? dependencies.isPluginEnabled : undefined;
  const pluginOn = agent => {
    if (isPluginEnabled === undefined) return true;
    try { return isPluginEnabled('status-review', agent) === true; } catch { return false; }
  };
  // 公开宿主版池默认要求只读，故 scribe 池显式 requireReadOnly:false；focus 池保持默认只读 + 零模型工具。
  const scribePool = adaptPool(await createContinuationPool(ctx, {profileDir,sdk:dependencies.continuationSdk,allow:SCRIBE_TOOLS,sandboxMode:'workspace-write',requireReadOnly:false,guardExec:scribeWriteGuard,label:'专题报告审阅与精简',maxTurns:8,maxHistoryChars:180000,advisoryBudget:true}));
  const focusPool = adaptPool(await createContinuationPool(ctx, {profileDir,sdk:dependencies.continuationSdk,allow:[],label:'用户关注只读检查',maxTurns:1,maxHistoryChars:180000,advisoryBudget:true}));
  if (dependencies.parentRoute) {
    for (const pool of [scribePool,focusPool]) {
      const run = pool.run;
      pool.run = args => {
        let agentOptions;
        try { agentOptions = dependencies.parentRoute(args.parent); }
        catch (cause) { throw Object.assign(new Error('主会话路由不可核，未派工。',{cause}),{code:'REVIEW_ROUTE_UNKNOWN'}); }
        const prior = pool.entries.get(args.key);
        if (prior && prior.route !== JSON.stringify(agentOptions)) {
          throw Object.assign(new Error('主会话模型路由已变化，不能换人或继续使用旧 API，未派工。'),{code:'REVIEW_ROUTE_MISMATCH'});
        }
        return run({...args, agentOptions, ...(prior ? {allowReplacement:false,requireExistingSessionId:prior.id} : {})});
      };
    }
  }
  const focusHook = createFocusHook({root,pool:focusPool,diagnostic:safeDiagnostic,timeoutMs:config.focusTimeoutMs ?? 120000,agentOptions:config.agentOptions ?? {},isEnabled:agent=>pluginOn(agent)});
  const scribeKey=(topic,generation,parent)=>JSON.stringify([parent.session.id,topic,generation]);
  const syncScribes=(parent)=>scribePool.retain(parent,boundTopics(root,parent.session.id).map(b=>scribeKey(b.id,b.generation,parent)));
  const states = new Map();
  const fibers = new Map();
  const mounting = new Set();
  const verifyTimers = new Set();
  let disposed = false;
  const inScope = async agent => {
    if (dependencies.acceptsRoot && !dependencies.acceptsRoot(agent)) return false;
    const header = agent?.session?.header;
    if (!header || header.origin === 'subagent' || header.delegationDepth > 0) return false;
    // 公开宿主：`agents.roots()` 不一定有；有就以它为准（更严），没有不因此放宽 header 判据。
    if (typeof ctx.agents?.roots === 'function' && !ctx.agents.roots().includes(agent)) return false;
    return await projectMatch(root, header.cwd);
  };
  const eligible = async agent => (await inScope(agent)) && pluginOn(agent);
  /**
   * 只停工具、不停 stream：把该会话标成 guard-unavailable 并保持 blocked。
   * state 不删除——删掉 state 会让 llm/stream 监听器直接放行（比没有工具更糟）。
   * @param {string} id - 会话 id。
   * @param {object} state - 该会话的运行状态。
   * @param {string} stage - 失败阶段（scan / inject / inject-state）。
   * @param {unknown} [error] - 原始错误（可省略）。
   * @param {number} [fiberState] - 观测到的 Cordis fiber.state。
   */
  async function markToolUnavailable(id, state, stage, error, fiberState) {
    state.toolUnavailable = true;
    state.unavailable = state.unavailable ?? stage;
    state.blocked = true;
    await safeDiagnostic('mount-unavailable', {
      session: id,
      stage,
      ...(fiberState === undefined ? {} : { fiberState }),
      ...(error === undefined ? {} : { reason: reasonOf(error) }),
    });
  }
  /**
   * 确认 inject 的 fiber 真的 ACTIVE。不 await——创建窗口里等它会把 agent 创建卡死；
   * 先看公开 fiber.state，若还没落定则用不 await 的短定时器复查一次（2 才是 ACTIVE）。
   * @param {string} id - 会话 id。
   * @param {object} state - 该会话的运行状态。
   * @param {object} fiber - inject 返回的 fiber。
   */
  function watchFiber(id, state, fiber) {
    const settle = fiberState => {
      if (fiberState === FIBER_FAILED || fiberState === FIBER_DISPOSED) void markToolUnavailable(id, state, 'inject-state', undefined, fiberState);
    };
    const immediate = fiber?.state;
    if (typeof immediate === 'number') {
      if (immediate === FIBER_ACTIVE) return;
      settle(immediate);
      if (immediate !== 0) return;
    }
    const timer = setTimeout(() => {
      verifyTimers.delete(timer);
      const later = fiber?.state;
      if (typeof later === 'number') settle(later);
    }, 250);
    timer.unref?.();
    verifyTimers.add(timer);
  }
  async function mount(agent) {
    const id = agent?.session?.id;
    if (!id || fibers.has(id) || mounting.has(id)) return;
    const previous = states.get(id);
    // 只有失败留下的 state 允许重试；正常挂好的会话不重复注册。
    if (previous !== undefined && previous.unavailable !== true && previous.toolUnavailable !== true) return;
    mounting.add(id);
    try {
      // 安全守卫（present/stream/写面绑定/TopicOperation）不随报告自动化开关卸载：
      // 停用时仍为作用域内会话挂载，只把提交、提示与催审交给 eligible/pluginOn 门控。
      if (!await inScope(agent)) return;
      const state = { agent, baseline: new Map(), published: new Map(), publishedPath: new Map(), reviewed: new Map(), approved: new Map(), failedInputs: new Map(), unreadEvidence: new Map(), completed: new Map(), delivered: new Map(), verifiedEvidence: new Map(), verifiedRules: new Map(), failed: new Map(), allowed: new Map(), blocked: false, reminders: 0, busy: false };
      state.bindings = () => boundTopics(root, id);
      state.allowReportPath = candidate => {
        const bindings = state.bindings();
        if (!bindings.length) return true;
        let target = candidate.replace(/^file:(\/\/)?/i, '').replaceAll('\\','/').split('#')[0].split('?')[0];
        try { target = decodeURIComponent(target); } catch {}
        const normalized = target.toLowerCase();
        const own = bindings.some(row => normalized === 'status.md' || normalized.includes('/' + row.id.toLowerCase() + '/status.md'));
        const snapshot = normalized.includes('/state/status_review/');
        if (!own && !snapshot) return true;
        return allowReportPath(state.allowed, candidate);
      };
      /**
       * 给被拦的页面本体路径找一条当前仍放行的已审快照。
       * 「已有快照优先返回」：页面后来又被改过也照样返回最近那份已审快照，并说明它对应更早的正文版本，
       * 免得把拒绝读成「没交成功，必须重交」。找不到就返回 undefined，不猜、不编。
       * @param {string} candidate - 被判未审的路径。
       * @returns {{path: string, samePage: boolean}|undefined} 快照路径与「是否就是当前正文」。
       */
      state.snapshotHint = candidate => {
        const match = /[\\/]topics[\\/]([^\\/]+)[\\/]status\.md$/i.exec(path.resolve(root, candidate).replaceAll('\\', '/'));
        if (!match) return undefined;
        const topic = match[1];
        const reportPath = state.publishedPath.get(topic);
        if (typeof reportPath !== 'string' || !allowReportPath(state.allowed, reportPath)) return undefined;
        try { return { path: reportPath, samePage: sha256(readFileSync(path.join(root, topicPath(topic)))) === state.published.get(topic) }; }
        catch { return undefined; }
      };
      /**
       * 快照回执本身是否仍然可用：负责人代际一致，且快照目录里的 report 与 source 两份文件都还是发布时的字节。
       * 与摘要/证据是否变化无关 —— 这里判的是「那份已审发布件还在不在」，用于撤销上一次的通过授权。
       * ⛔ 只看快照文件，不拿当前页面比：页面后来改了是正常编辑，由 planReview 的正文比对负责。
       * @param {object} record - 发布回执（含 reportPath/sourcePath/reportSha256/sourceSha256）。
       * @param {object} binding - 当前有效绑定。
       * @returns {boolean} 两份文件都还在、字节未变才为 true。
       */
      const snapshotRecordValid = (record, binding) => {
        if (!record || typeof record.reportPath !== 'string' || typeof record.sourcePath !== 'string') return false;
        if (String(record.ownerGeneration ?? '') !== String(binding.generation)) return false;
        try { return sha256(readFileSync(record.reportPath)) === record.reportSha256 && sha256(readFileSync(record.sourcePath)) === record.sourceSha256; }
        catch { return false; }
      };
      /**
       * 复用判定：完全相同已通过请求也必须先核字节，不靠去重跳过核验。
       * 逐项核对代际、页面当前字节、证据/作业书/角色 sha、快照字节哈希与取消信号。
       * @param {object} entry - {submission, record} 已通过记录。
       * @param {object} submission - 本次提交（文件刚由 buildSubmission 从磁盘读出）。
       * @param {object} binding - 当前有效绑定。
       * @returns {boolean} 全部一致才允许复用。
       */
      const approvalStillValid = (entry, submission, binding) => {
        const record = entry?.record;
        if (!record || !entry.submission) return false;
        // force_full 不是缓存失效开关：同一份已审内容切 force_full 不重新派审、不新建快照。
        if (entry.key !== undefined && entry.key !== approvedRequestKey(submission, binding.generation, id)) return false;
        if (String(entry.submission.ownerGeneration) !== String(binding.generation)) return false;
        if (String(entry.submission.ownerSession ?? '') !== String(id)) return false;
        if (String(record.ownerGeneration ?? '') !== String(binding.generation)) return false;
        if (String(record.ownerSession ?? '') !== String(id)) return false;
        if (record.summarySha256 !== sha256(submission.summary)) return false;
        if (record.sourceSha256 !== submission.status.sha256) return false;
        if (record.guide?.sha256 !== submission.guide.sha256 || record.role?.sha256 !== submission.role.sha256) return false;
        const expected = new Map((record.evidence ?? []).map(file => [file.path, file.sha256]));
        if (expected.size !== submission.evidence.length) return false;
        if (submission.evidence.some(file => expected.get(file.path) !== file.sha256)) return false;
        // 快照文件当前字节必须仍等于发布时登记的 reportSha256；被改过或被删就不复用。
        if (!allowReportPath(state.allowed, record.reportPath)) return false;
        // 回执里原字节副本 source.md 也必须仍是发布时那份：只核当前页会漏掉「页面被改回去、快照被动过」的情况。
        if (typeof record.sourcePath !== 'string') return false;
        try { return sha256(readFileSync(record.sourcePath)) === record.sourceSha256; } catch { return false; }
      };
      /**
       * 内存缓存丢失（热重载）时从持久回执里找同一份已审内容。只读 receipt.json，最多扫 RECEIPT_SCAN_LIMIT 条，
       * 命中后仍要核快照文件字节，核过才把这条路径登记进放行表。
       * @param {object} submission - 本次提交。
       * @param {object} binding - 当前有效绑定。
       * @returns {Promise<object|undefined>} 可复用的 {submission, record}。
       */
      const recoverApproved = async (submission, binding) => {
        const storeDir = path.resolve(root, store);
        let list;
        try { list = await fs.readdir(storeDir, { withFileTypes: true }); } catch { return undefined; }
        const dirs = list.filter(item => item.isDirectory()).slice(-RECEIPT_SCAN_LIMIT);
        const receipts = [];
        for (const item of dirs) {
          try { receipts.push(JSON.parse(await fs.readFile(path.join(storeDir, item.name, 'receipt.json'), 'utf8'))); } catch { /* 半成品或缺回执不算 */ }
        }
        const found = matchPublishedReceipt(receipts, { topic: submission.topic, statusSha256: submission.status.sha256,
          summarySha256: sha256(submission.summary), generation: binding.generation, ownerSession: id,
          guideSha256: submission.guide.sha256, roleSha256: submission.role.sha256,
          evidence: submission.evidence.map(file => `${file.path}\u0000${file.sha256}`) });
        if (!found) return undefined;
        const reportPath = path.join(storeDir, found.submissionId, 'STATUS.md');
        const sourcePath = path.join(storeDir, found.submissionId, 'source.md');
        let current, original;
        try { current = readFileSync(reportPath); original = readFileSync(sourcePath); } catch { return undefined; }
        if (sha256(current) !== found.reportSha256 || sha256(original) !== found.sourceSha256) return undefined;
        const record = { ...found, reportPath, sourcePath };
        state.allowed.set(normalPath(reportPath), record.reportSha256);
        state.published.set(submission.topic, record.sourceSha256);
        state.publishedPath.set(submission.topic, reportPath);
        return { submission, record };
      };
      for (const row of state.bindings()) {
        try { state.baseline.set(row.id, { generation: row.generation, text: (await readProjectFile(root, topicPath(row.id), STATUS_READ_SAFETY_BYTES)).text }); }
        catch (error) { if(error.code !== 'ENOENT') await safeDiagnostic('binding-page-unreadable', { session:id,topic:row.id,reason:reasonOf(error) }); }
      }
      states.set(id, state);
      focusHook.register(agent);
      try {
        const fiber = agent.ctx.inject(['tools', 'systemPrompt'], scoped => {
          scoped.systemPrompt.section({ name: 'status-review', order: 950, text: () => pluginOn(agent) ?
            `修改专题文件或启动专题实验前，先检查当前会话是否有效绑定该专题。未绑定时先读取专题状态，再按 TOPICS_RUNBOOK.md §3 完成接手。不得用普通文件工具或 shell 绕过接手。只读查看和安全停机不要求绑定。仅当前会话在专题库中有效绑定的专题适用报告审阅。未绑定不提交、不催审，不接管其它会话的专题。${TOOL} 是事件式提交，不是每轮必交：只在出现下列五类事件时提交——${REPORT_EVENTS}。普通排错、读日志、轮数推进、等待与措辞调整不单独提交；同一阶段的多次变化合并成一次提交。默认继续研究，不默认发报告；没有实质变化就继续工作，聊天里沿用上次已审快照即可。提交时 summary 交本轮科学判断增量（新增事实、设置、结果要点 + 判断 + 下一步 + 未决），evidence_paths 交事实来源，不用先手改整页。scribe 会把增量并入现状、实验、结论、下一步各节并整页精简（同一事实一个主要落点、删同轮重复与编辑说明、不设字数门槛、不删必要读数与条件），改完即发布，你不用二次提交、也不用做作者验收。通过后聊天里的文件卡与链接一律用工具返回的已审快照路径，⛔ 页面本体只写文件名、不要给链接（未审链接会被就地移除）。本轮用户的关心、疑问、强调与纠正应写入现状页第1.1节表格。同一需求的多次补充更新原项并保留来源，不重复列项。轮末会独立核对尚未处理的真实用户消息，不以页面已修改为前提。关注不等于操作授权。现状页不设行数或字节上限（2026-11-24 用户裁定），旧轮次留在本页，不要为了页长搬进 STATUS_HISTORY.md；只在同一轮内删重复话，不删必要研究条件。工具同步等待，只审新增或实质变更；完全相同的已通过请求直接复用原回执与链接，相同失败请求返回原失败，都不会重复派scribe、不会新建快照。未通过不得发布。安全停机不等待审阅。` : '现状报告自动化当前已停用：submit_topic_report 会被拒绝，不能提交报告；现状页发布仍需审阅，未审页面与链接仍会被拦截。安全停机立即执行，不等待审阅。' });
          scoped.tools.register(defineTool({
            name: TOOL,
            description: `事件式提交绑定专题的现状页增量：仅在下列五类事件时调用——${REPORT_EVENTS}。普通排错、读日志、轮数或措辞调整不单独提交，同一阶段合并一次。自动派scribe把增量并入整页并精简；通过后返回该版本的已审快照链接。相同的已通过请求直接返回原回执与链接，相同失败请求返回原失败，二者都不重复派scribe、不新建快照。`,
            parameters: {
              topic: { type: 'string', required: true, description: '现有专题目录名。' },
              evidence_paths: { type: 'array', items: { type: 'string' }, required: true, description: '本轮事实来源（直接证据文件的项目内相对路径）。scribe必须完整读取。' },
              summary: { type: 'string', required: true, description: '本轮科学判断增量：新增事实、实际设置、结果的要点，判断、下一步与未决。scribe按它并入对应节并检查整页一致。' },
              force_full: { type: 'boolean', required: true, description: '通常填false，按变更范围审阅。上下文不足或需要重审全页时填true。' },
            },
            output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
            isConcurrencySafe: () => false,
            timeoutMs: config.timeoutMs ?? 600000,
            async execute(args, exec) {
              if (exec.agent !== agent || !await inScope(agent)) throw new Error('只允许目标项目的主会话提交报告。');
              if (!await eligible(agent)) throw new Error('status-review 报告自动化已停用：本会话不能提交报告；现状页发布仍需审阅，未审页面与链接不会被放行。');
              const binding = state.bindings().find(row => row.id === args.topic);
              if (!binding) throw new Error('当前会话未有效绑定该专题，不提交也不催审。');
              if (state.busy) throw new Error('本会话已有报告正在审阅。请等待结果。');
              state.busy = true;
              let submission;
              let verified;
              let dispatched = false;
              let unread = new Map();
              try {
                // 换代清理放在 busy 保护之后、同一个 try 里：清理失败也要落到 state.failed，
                // 让结束钩子别再自动催审（否则会变成「催一次、失败一次、再催」的循环）。
                const sync = await syncScribes(agent);
                if (sync.unconfirmed.length) throw new Error(`上一代审阅会话尚未确认停止（${sync.unconfirmed.join('、')}），本轮不提交也不催审。请等它真正停止后重试。`);
                exec.signal.throwIfAborted();
                submission = await buildSubmission(root, args);
                submission.ownerSession = id; submission.ownerGeneration = binding.generation;
                // 上次没读完的必读证据保留读取义务：缩小 evidence_paths 不能把它静默清掉。
                // 按原路径重读当前字节并并回证据集；文件不在就缺件拒（不提供「清义务」开关）。
                const slot = await failureSlot(id, args.topic, binding.generation);
                const prior = await slot.read();
                unread = new Map(prior?.unread ?? []);
                if (prior?.failure) state.failedInputs.set(args.topic, prior.failure);
                else state.failedInputs.delete(args.topic);
                state.unreadEvidence.set(args.topic, unread);
                for (const [evidencePath, evidenceSha] of [...unread]) {
                  const already = submission.evidence.find(file => file.path === evidencePath && file.sha256 === evidenceSha);
                  if (already) continue;
                  let file;
                  try { file = await readProjectFile(root, evidencePath, EVIDENCE_MAX_BYTES); }
                  catch (error) { throw new Error(`上次没读完的必读证据仍待核：${evidencePath}（${reasonOf(error)}）。请把它放回 evidence_paths（文件丢了就先恢复）后重提；未读证据的读取义务不因缩小证据列表而消失。`); }
                  if (!submission.evidence.some(file2 => file2.path === file.path)) submission.evidence.push(file);
                  unread.set(file.path, file.sha256);
                }
                if (unread.size) state.unreadEvidence.set(args.topic, unread);
                submission.unreadEvidence = [...unread.keys()];
                if (submission.evidence.reduce((sum, file) => sum + file.bytes.length, 0) > EVIDENCE_TOTAL_BYTES) throw new Error('待核证据加上本轮证据超过128KiB。请先完成上次未读完证据的核对（按页读完即可），再提交本轮证据。');
                // ① 完全相同的已通过请求：先复核来源字节、快照字节（report 与 source 两份）、代际与取消信号，再复用原回执。
                //    ⛔ 去重不能代替核验：任何一项不成立就照常走审阅。
                //    await 期间可能交接：返回前必须重读当前绑定，不能只比较最初的 binding 与回执。
                const bindingAlive = () => {
                  if (!pluginOn(agent)) return false;
                  try { return state.bindings().some(row => row.id === args.topic && row.generation === binding.generation); } catch { return false; }
                };
                const approvedEntry = state.approved.get(args.topic) ?? await recoverApproved(submission, binding);
                if (approvedEntry && approvalStillValid(approvedEntry, submission, binding) && bindingAlive()) {
                  exec.signal.throwIfAborted();
                  await diagnostic('approved-reused', { session: id, topic: args.topic, hash: submission.status.sha256, reportPath: approvedEntry.record.reportPath });
                  const text = approvedEntry.text ?? `审阅方式：复用已审内容，未重派scribe。\n\n[查看本轮已审报告](<${approvedEntry.record.reportPath.replaceAll('\\', '/')}>)\n\n审阅会话：${approvedEntry.record.reviewerSession}。链接指向已审版本快照，不是以后会改变的现状页。`;
                  return `${text}\n\n本次请求与该已审版本完全相同：复用原回执与快照，未重派scribe、未新建快照。`;
                }
                // ② 相同失败输入：返回原失败。不自动重试、不换人、不把缺证据说成通过。
                const inputs = failureInputKey(submission, binding.generation);
                const failure = state.failedInputs.get(args.topic);
                if (failure && sameFailureInputs(failure.inputs, inputs)) {
                  // 交接后不得用旧回执/旧失败答复新负责人；取消后也不得再返回。
                  if (!bindingAlive()) throw new Error('审阅期间专题绑定已释放、交接或换代，本轮不提交也不复用旧回执。');
                  exec.signal.throwIfAborted();
                  await diagnostic('failure-reused', { session: id, topic: args.topic, kind: failure.payload.kind });
                  if (failure.payload.kind === 'verdict') return JSON.stringify({ ...failure.payload.result, reused: true,
                    next: '内容与上次未通过版本相同，未重派scribe。先修页面正文、补足或更换证据、等规则换版或工具修复后再提；只改摘要措辞、切 force_full 或减少证据不会重审。' });
                  throw Object.assign(new Error(`${failure.payload.message}\n\n本条与上次失败输入相同：未重派scribe、未自动重试。已核输入＝页面正文、作业书/角色版本、证据集合（只减不增不算修复）、专题任期与工具实现版本。真正修复页面正文、补足或更换证据、规则换版或工具修复后再提；只改摘要措辞、切 force_full 或删证据不会重审。`), { code: 'REVIEW_FAILURE_CACHED', cached: true });
                }
                const key = scribeKey(args.topic,binding.generation,agent);
                const context = scribePool.has(key) ? (state.completed.get(key) ?? state.delivered.get(key)) : undefined;
                const approved = state.reviewed.get(args.topic);
                verified = state.verifiedEvidence.get(key) ?? new Map();
                const verifiedRules = state.verifiedRules.get(key) ?? new Map();
                let previous = context ? { ...context, submission: { ...context.submission,
                  guide:{...context.submission.guide,sha256:verifiedRules.get('guide')??context.submission.guide.sha256},
                  role:{...context.submission.role,sha256:verifiedRules.get('role')??context.submission.role.sha256},
                  evidence: context.submission.evidence.filter(e => verified.get(e.path) === e.sha256) } } : undefined;
                // 对比基准不是发布授权。通过的快照失效（report 或 source 任一份被改/被删、或换代）时仍保留上下文，
                // 但撤销「上次通过」：必须真的重派审阅，不能靠 planReview 的 reuse 伪造 pass 再新建快照。
                if(previous?.review?.verdict === 'pass' && (!approved || context.submission !== approved.submission || approved.submission.ownerGeneration !== binding.generation ||
                  !allowReportPath(state.allowed, approved.record.reportPath) || !snapshotRecordValid(approved.record, binding))) previous = { ...previous, review: undefined, record: undefined };
                // 未读完的必读证据已并回证据集：forcedEvidence 让 delta 也重列它们，不许退回复用。
                const forcedEvidence = submission.evidence.filter(file => unread.get(file.path) === file.sha256);
                let mode = planReview(submission, previous, { forcedEvidence });
                const startedAt = Date.now();
                await diagnostic('review-started', { session: id, topic: args.topic, hash: submission.status.sha256, mode, promptBytes:Buffer.byteLength(reviewPrompt(submission),'utf8'),evidenceBytes:(submission.reviewEvidence ?? submission.evidence).reduce((n,e)=>n+e.bytes.length,0) });
                // scribe 会直接改这一份页面，所以先给专题目录拍个基线：除了 STATUS.md，别的文件被动过就不发布。
                // 这是**事后**兜底（宿主裁剪事件时仍能发现目录内改动）；执行前的写面限制在 scribe 子会话 scope 的
                // guardExec 上（只放行下面这个真实绝对路径）。
                const topicDir = path.dirname(path.resolve(root, topicPath(args.topic)));
                const beforeDir = mode === 'reuse' ? new Map() : await dirStats(topicDir);
                // 只有真正派过 scribe 的失败才进失败缓存：绑定、取消、停止未确认这类不缓存、不阻止下次显式提交。
                dispatched = mode !== 'reuse';
                // 派 scribe **之前**拿到本次绑定的唯一可写目标真实绝对路径：目录/页面是链接或解析不到就抛错，
                // 本轮不派 scribe（不会「先跑起来再补挂约束」）。onDenied 把 guard 实际拒掉的写调用记进诊断。
                const writeScope = !dispatched ? undefined : Object.assign({
                  topic: args.topic, generation: binding.generation, bindingAlive,
                  onDenied: info => { void safeDiagnostic('scribe-write-denied', { session: id, topic: args.topic, ...info }); },
                }, await resolveWriteScope(root, args.topic));
                const reviewer = !dispatched ? { sessionId:previous.reviewer.sessionId, stopReason:'completed', output:JSON.stringify({verdict:'pass',status_sha256:submission.status.sha256,sources_read:[],issues:[],suggestions:previous.review.suggestions??[]}), readObservations:[] } : await scribePool.run({ parent: agent, key, prompt:reviewPrompt(submission), signal:exec.signal,
                  writeScope, timeoutMs:config.timeoutMs ?? 600000, agentOptions:config.agentOptions ?? {},beforeTurn:async({fresh})=>{
                    // 真激活之前的最后一道：绑定仍在、写目标真实路径没变（防目录/页面在派发窗口里被换掉）。
                    if(!bindingAlive()) throw new Error('派scribe前专题绑定已释放、交接或换代，本轮不派审阅。');
                    const again = await resolveWriteScope(root, args.topic);
                    if(normalPath(again.real) !== normalPath(writeScope.real) || normalPath(again.dir) !== normalPath(writeScope.dir)) throw new Error('现状页真实路径在派scribe前发生变化（可能被替换或成了链接），本轮不派审阅。');
                    mode=planReview(submission,fresh?undefined:previous,{fresh,forcedEvidence});
                    if(fresh) { for(const name of ['guide','role']) verifiedRules.set(name,submission[name].sha256); state.verifiedRules.set(key,verifiedRules); }
                    state.delivered.set(key,{submission});
                    return reviewPrompt(submission);
                  } });
                if(mode !== 'reuse') reviewer.readObservations=collectReadObservations({ownEvents:()=>reviewer.events});
                exec.signal.throwIfAborted();
                if (reviewer.stopReason !== 'completed') throw new Error(`scribe没有完成审阅：${reviewer.stopReason}。报告未发布。`);
                const review = parseReview(reviewer.output, submission);
                // 2026-11-29 用户裁定：scribe 直接改这一份页面，改完即发布——不再二次提交、不再做作者验收。
                // 2026-12-11（r105）：这里核三件事 —— ① 本轮所有 write/edit 调用的目标都必须是这一份页
                // （⛔ 不受「页面是否变化」门控，试写别处也算越界）；② 专题目录里除 STATUS.md 外没有别的文件被动过；
                // ③ 真改了页面就必须留下 edits 痕迹。记录 before/after 与行级增删，发布字节一律取改后版本。
                submission.edits = { reported: [] };
                let edited = null;
                if (mode !== 'reuse') {
                  const afterFile = await readProjectFile(root, topicPath(args.topic), STATUS_READ_SAFETY_BYTES);
                  const pageChanged = afterFile.sha256 !== submission.status.sha256;
                  const findings = auditWriteCalls(reviewer.events, writeScope, reviewer.session?.header?.cwd, pageChanged);
                  if (findings.length) {
                    await diagnostic('scribe-write-escaped', { session: id, topic: args.topic, target: writeScope.real,
                      kinds: [...new Set(findings.map(item => item.kind))], findings: findings.slice(0, 5).map(item => item.detail) });
                    const first = findings[0];
                    throw new Error(`${first.kind === 'unverifiable' ? 'scribe 写调用目标不可核' : 'scribe 越界写'}：${first.detail}${findings.length > 1 ? `（另有 ${findings.length - 1} 处）` : ''}。本轮不发布。写面限制只允许本次绑定的那一份 STATUS.md（已核真实路径：${writeScope.real}）；证据与其它文件只能读。请核对后重提。`);
                  }
                  if (pageChanged) {
                    const touched = (await changedFiles(topicDir, beforeDir)).filter(name => name.toLowerCase() !== 'status.md');
                    if (touched.length) throw new Error(`scribe 改动了专题目录内 STATUS.md 以外的文件：${touched.join('、')}。本轮不发布，请人工核对后再提交。`);
                    if (!review.edits.length) throw new Error('scribe 改动了现状页，但 edits 里没有留下改动痕迹。本轮不发布。');
                    const delta = diffLines(submission.status.text, afterFile.text);
                    edited = { beforeSha256: submission.status.sha256, afterSha256: afterFile.sha256,
                      added: delta.added, removed: delta.removed, hunks: delta.hunks, reported: review.edits };
                    submission.reviewedStatusSha256 = submission.status.sha256;
                    submission.status = afterFile;
                    submission.edits = edited;
                    await diagnostic('scribe-edited', { session: id, topic: args.topic, reviewer: reviewer.sessionId, reviewMode: mode,
                      beforeSha256: edited.beforeSha256, afterSha256: edited.afterSha256,
                      added: delta.added, removed: delta.removed, hunks: delta.hunks, edits: review.edits.length });
                  }
                }
                // 只缓存由工具事件证明完整读取过的证据；拒绝/缺件不授予未读证据复用权。
                for(const evidence of submission.reviewEvidence ?? submission.evidence) {
                  try { requireEvidenceReads(root,{...submission,reviewEvidence:[evidence]},reviewer.readObservations); verified.set(evidence.path,evidence.sha256); }
                  catch { /* 未读完：下一轮仍是必读证据。 */ }
                }
                state.verifiedEvidence.set(key,verified);
                const changedRules=(submission.rulesChanged??[]).map(rule=>({...rule,file:submission[rule.key]}));
                for(const rule of changedRules) {
                  try { requireEvidenceReads(root,{...submission,reviewEvidence:[rule.file]},reviewer.readObservations); verifiedRules.set(rule.key,rule.sha256); }
                  catch { /* 未读完：仍以最后已知规则版本作下轮基准。 */ }
                }
                state.verifiedRules.set(key,verifiedRules);
                state.completed.set(key,{submission,review,reviewer});
                if (review.verdict !== 'pass') {
                  await diagnostic('review-rejected', { session: id, topic: args.topic, reviewer: reviewer.sessionId,conversationTurn:reviewer.turn,conversationFresh:reviewer.fresh,reviewMode:mode });
                  const result = { published: false, verdict: review.verdict, issues: review.issues, suggestions:review.suggestions,
                    next: '主agent判断阻断问题，亲自修订或补证据后显式重提。建议不是必改项；不自动再次催审。', reviewerSession: reviewer.sessionId };
                  // 相同失败输入下次直接回原意见：去重不认摘要措辞、force_full 与「减少证据」。
                  // 基准必须用「scribe 改过之后的页面」（submission.status 此时已换成改后字节）：
                  // 否则 scribe 自己改页就会让下一次同参数重提被当成新输入而反复派审。
                  state.failedInputs.set(args.topic, { inputs: failureInputKey(submission, binding.generation), payload: { kind: 'verdict', result } });
                  for (const file of submission.evidence) if (verified.get(file.path) !== file.sha256) unread.set(file.path, file.sha256);
                  if (unread.size) state.unreadEvidence.set(args.topic, unread);
                  state.failed.set(args.topic,binding.generation);
                  dispatched = false;
                  await slot.save(state.failedInputs.get(args.topic), unread);
                  return JSON.stringify(result);
                }
                requireEvidenceReads(root, submission, reviewer.readObservations);
                requireEvidenceReads(root, {...submission,reviewEvidence:changedRules.map(rule=>rule.file)}, reviewer.readObservations);
                await diagnostic('review-passed', { session: id, topic: args.topic, reviewer: reviewer.sessionId,conversationTurn:reviewer.turn??null,conversationFresh:reviewer.fresh??null,reviewMode:mode,
                  reads: reviewer.readObservations.map(({ filePath, startLine, endLine, derivedFrom }) => ({ filePath, startLine, endLine, derivedFrom })) });
                if (!bindingAlive()) throw new Error('审阅期间专题绑定已释放、交接、换代或报告自动化已停用，报告未发布。');
                const record = await publishSnapshot(root, store, submission, review, reviewer);
                state.reviewed.set(args.topic, { submission, record, reviewer, review });
                state.failed.delete(args.topic);
                state.failedInputs.delete(args.topic);
                // 已通过的完全相同请求将来直接复用这条回执与链接（不派 scribe、不新建快照）。
                state.approved.set(args.topic, { submission, record, key: approvedRequestKey(submission, binding.generation, id), text: buildPublishText(submission, record, reviewer, mode, edited) });
                for (const file of submission.evidence) if (verified.get(file.path) === file.sha256) unread.delete(file.path);
                if (unread.size) state.unreadEvidence.set(args.topic, unread); else state.unreadEvidence.delete(args.topic);
                dispatched = false;
                if (prior?.failure || prior?.unread?.length) await slot.save(null, unread);
                exec.signal.throwIfAborted();
                state.published.set(args.topic, submission.status.sha256);
                state.publishedPath.set(args.topic, record.reportPath);
                state.allowed.set(normalPath(record.reportPath), record.reportSha256);
                state.blocked = false;
                state.toolUnavailable = false;
                state.unavailable = undefined;
                await diagnostic('published', { session: id, topic: args.topic, hash: submission.status.sha256,
                  reviewer: reviewer.sessionId, reportPath: record.reportPath, mode, elapsedMs:Date.now()-startedAt, unreadEvidence: submission.unreadEvidence ?? [] });
                return buildPublishText(submission, record, reviewer, mode, edited);
              } catch(error) {
                // 去重命中是「返回上次的失败」，不是一次新的审阅失败；不再记一条 review-failed。
                if (error?.code !== 'REVIEW_FAILURE_CACHED') await safeDiagnostic('review-failed', { session: id, topic: args.topic, reason: String(error.message ?? error), ...(error.code === 'SCRIBE_RESULT_SCHEMA' ? { code:error.code, field:error.field, problem:error.problem } : {}) });
                state.failed.set(args.topic,binding.generation);
                // 只缓存真正派过 scribe 的失败：相同输入返回原失败，不自动重试、不换人。
                // 绑定释放、取消、上一代停止未确认这类在派审前就抛出的错误不缓存，也不阻止下一次显式提交。
                if (dispatched && submission && !exec.signal.aborted && !['REVIEW_ROUTE_UNKNOWN','REVIEW_ROUTE_MISMATCH'].includes(error?.code)) {
                  // scribe 可能已经改过页面才失败（edits 缺失、必读没读完、证据核验失败…）。
                  // 失败指纹必须按「磁盘上现在的页面」算，否则主agent原参数重提会被当成新输入、反复派审。
                  // ⛔ 这只用于去重：没有通过审阅的改后页不会进 state.approved、不会被当成已发布。
                  try {
                    const onDisk = await readProjectFile(root, topicPath(args.topic), STATUS_READ_SAFETY_BYTES);
                    if (onDisk.sha256 !== submission.status.sha256) {
                      submission.status = onDisk;
                      await safeDiagnostic('scribe-edited-then-failed', { session: id, topic: args.topic, hash: onDisk.sha256 });
                    }
                  } catch { /* 页面读不到就按提交时的版本算：宁可多派一次，也不静默清掉读取义务。 */ }
                  state.failedInputs.set(args.topic, { inputs: failureInputKey(submission, binding.generation),
                    payload: { kind: 'error', message: reasonOf(error), code: error.code, field: error.field, problem: error.problem } });
                  for (const file of submission.evidence) if (verified?.get(file.path) !== file.sha256) unread.set(file.path, file.sha256);
                  if (unread.size) state.unreadEvidence.set(args.topic, unread);
                  await (await failureSlot(id, args.topic, binding.generation)).save(state.failedInputs.get(args.topic), unread);
                  await safeDiagnostic('failure-cached', { session: id, topic: args.topic, reason: reasonOf(error), unreadEvidence: [...unread.keys()] });
                }
                // 普通失败不退休固定身份；pool负责中断并确认停止，显式重试仍续同一childId。
                throw error;
              } finally { state.busy = false; }
            },
          }));
          scoped.tools.guard(exec => {
            if (exec.agent !== agent) return;
            const denied = checkTopicOperation(root, id, agent.session.header.cwd, exec.name, exec.arguments,
              { databasePath: config.databasePath, boundTopics });
            if (denied) {
              void safeDiagnostic('binding-operation-denied', { session: id, tool: exec.name });
              return denied;
            }
            if (exec.name !== 'present') return;
            if (!state.bindings().length) return;
            // 逐条判：file.path 单独包 Markdown（保留尖括号），其余参数递归取原字符串。
            const blockedTargets = presentCandidates(exec.arguments)
              .flatMap(text => findStatusTargets(text, state.allowReportPath).blocked.map(entry => entry.target));
            if (blockedTargets.length === 0) return;
            state.blocked = true;
            void safeDiagnostic('blocked-links', { session: id, tool: 'present', blocked: blockedTargets.slice(0, 5) });
            const hint = state.snapshotHint?.(blockedTargets[0]);
            if (hint) {
              const pathText = hint.path.replaceAll('\\', '/');
              return hint.samePage
                ? `现状页本体不是已审发布件，不能放进文件卡。这份正文已有审阅通过的快照，已审快照是：${pathText}。请把 present 的文件卡路径换成它，不必为此重新提交。未审页面本体不能通过present发布。`
                : `现状页本体不是已审发布件，不能放进文件卡。最近一份已审快照是：${pathText}（对应更早的正文版本）。页面此后的改动还没有对应的已审版本；若本轮确有实质变化再按事件式提交一次，没有实质变化就直接沿用这份快照，不必重交。未审页面本体不能通过present发布。`;
            }
            return `现状页正文还没有对应的已审版本，不能直接用页面本体做文件卡。本轮若出现实质变化（重要结果、结论/方向/解释边界改变、实验启动或阶段完成/停跑/替代/结束、真人目标或判据或资源边界改变），按事件式提交调用一次${TOOL}；没有实质变化就不必为排版、措辞或轮数重交。未审页面本体不能通过present发布。`;
          });
        });
        fibers.set(id, fiber);
        await diagnostic('tool-mounted', { session: id });
        watchFiber(id, state, fiber);
      } catch (error) {
        await markToolUnavailable(id, state, 'inject', error);
      }
    } catch (error) {
      await safeDiagnostic('mount-error', { session: id, stage: 'mount', reason: reasonOf(error) });
      if (id && !states.has(id)) {
        const fallback = { agent, baseline: null, published: new Map(), allowed: new Map(), blocked: true, reminders: 0, busy: false, unavailable: 'mount-failed', toolUnavailable: true };
        fallback.allowReportPath = candidate => allowReportPath(fallback.allowed, candidate);
        states.set(id, fallback);
      }
    } finally {
      mounting.delete(id);
    }
  }
  ctx.on('llm/stream', (options, next) => {
    const state = states.get(options?.sessionId);
    if (!state || disposed) return next();
    try { if (!state.bindings?.().length) return next(); } catch (error) { void safeDiagnostic('binding-read-failed', {session:options.sessionId,reason:reasonOf(error)}); return next(); }
    return guardStream(next(), {
      allowReportPath: state.allowReportPath,
      onBlocked: (info) => {
        state.blocked = true;
        // 记下到底拦了哪条（含是本条链接被移除、还是整条替换），否则事后只能靠推理。
        void safeDiagnostic('blocked-links', {
          session: options.sessionId,
          mode: info?.mode,
          finishKind: info?.finishKind,
          blocked: (Array.isArray(info?.blocked) ? info.blocked : []).slice(0, 5),
          removed: (Array.isArray(info?.removed) ? info.removed : []).slice(0, 5),
        });
      },
    });
  });
  ctx.on('agent/created', async ({ agent }) => { await mount(agent); });
  ctx.on('agent/turn-stopping', async ({ agent, signal }) => {
    const state = states.get(agent?.session?.id);
    if (!state || state.busy || signal?.aborted) return;
    // 报告自动化停用时不跑关注核对、不催审；安全守卫与已发布快照放行保持原样。
    if (!pluginOn(agent)) return;
    // 工具没挂上的会话不催提交（催了也调不到工具）；stream 仍在拦。
    if (state.toolUnavailable === true || state.unavailable !== undefined) return;
    let bindings;
    try {
      bindings = state.bindings();
      if (!pluginOn(agent)) return;
      await scribePool.retain(agent,bindings.map(b=>scribeKey(b.id,b.generation,agent)));
      // retain 等待期间可能被停用：迟到的轮末自动化不得继续跑关注核对或催审。
      if (!pluginOn(agent)) return;
    } catch (error) { await safeDiagnostic('binding-read-failed',{session:agent.session.id,reason:reasonOf(error)}); return; }
    if (!bindings.length) {
      await focusPool.retain(agent,[]).catch(error=>safeDiagnostic('focus-retain-failed',{session:agent.session.id,reason:reasonOf(error)}));
      if (!pluginOn(agent)) return;
      state.blocked=false; state.reminders=0; state.baseline.clear(); return;
    }
    // 关注核对独立于页面变化和上次失败，只作有限补写提示，不改原发布/实验判据。
    if(state.focusBusy)return;
    state.focusBusy=true;let focusSteered=false;
    try {
      const focus=await focusHook.run({agent,bindings:state.bindings,signal});
      if (!pluginOn(agent)) return;
      focusSteered=Boolean(focus.steered);state.focusErrorNotified=false;
    } catch(error) {
      if (!pluginOn(agent)) return;
      await safeDiagnostic('focus-hook-failed',{session:agent.session.id,reason:reasonOf(error)});
      if (!pluginOn(agent)) return;
      let canNudge=false;
      try{canNudge=state.bindings().length>0;}catch(bindingError){await safeDiagnostic('binding-read-failed',{session:agent.session.id,reason:reasonOf(bindingError)});}
      if(!state.focusErrorNotified&&!signal?.aborted&&canNudge&&pluginOn(agent)) {
        state.focusErrorNotified=true;focusSteered=true;
        agent.steer(nudge('用户关注检查未完成：'+reasonOf(error)+'。请核对本轮用户原话与现状页，不要宣称已完成检查。此项不新增发布或实验阻断。安全停机立即执行。'));
      }
    } finally {state.focusBusy=false;}
    // 模型等待期间可能发生交接，不能拿旧绑定继续催审。
    try {bindings=state.bindings();}catch(error){await safeDiagnostic('binding-read-failed',{session:agent.session.id,reason:reasonOf(error)});return;}
    if (!pluginOn(agent)) return;
    if(signal?.aborted||!bindings.length||focusSteered)return;
    if(bindings.every(row=>state.failed.get(row.id)===row.generation)) { state.blocked=false; return; }
    const pending = [];
    for (const row of bindings) {
      if(state.failed.get(row.id)===row.generation) continue;
      let file;
      // 现状页必须与提交（buildSubmission）用同一个安全读取上限：默认 256 KiB 会让 300 KB 级页面在这里静默变成「不可读」。
      // 这里只判「正文有没有变」，不设页长；读不到（超 2 MiB 或真不可读）仍只记诊断、不催审。
      try { file = await readProjectFile(root,topicPath(row.id),STATUS_READ_SAFETY_BYTES); }
      catch(error) { if(error.code !== 'ENOENT') await safeDiagnostic('binding-page-unreadable',{session:agent.session.id,topic:row.id,reason:reasonOf(error)}); continue; }
      const before=state.baseline.get(row.id);
      if (!before || before.generation !== row.generation) {
        state.baseline.set(row.id,{generation:row.generation,text:file.text}); continue;
      }
      const reviewed=state.reviewed.get(row.id);
      const base=reviewed?.submission.status.text ?? before.text;
      if (contentText(file.text) !== contentText(base) && file.sha256 !== state.published.get(row.id)) pending.push([row.id,file.sha256]);
    }
    // 催审只看「正文有没有相对已发布版本变化」；被拦过的链接由 stream 就地移除，
    // 不再据此催审（2026-11-26：旧口径把「拦过链接」当成「没发布」，导致同一版本反复重提）。
    // 读文件/等待期间也可能已停用：迟到的催审与诊断一律不再触发。
    if (!pluginOn(agent)) return;
    if (!pending.length) { state.reminders=0; return; }
    const nudgeKey=JSON.stringify([bindings.map(row=>[row.id,row.generation]),pending]);
    if(state.lastNudge===nudgeKey) return;
    state.lastNudge=nudgeKey; state.reminders=0;
    // 同一正文版本最多软提示一次：只提醒「先判断有没有实质变化」，不再命令必须提交。
    // 多轮/多 goal 只要正文没再变就不重复提示；普通聊天、排错、措辞调整不进这里。
    if (state.reminders++ < 1) agent.steer(nudge(`本轮专题页面正文有变化（${pending.map(([topic]) => topic).join('、')}），本轮报告尚未发布。先判断是否出现实质变化——${REPORT_EVENTS}。有实质变化就调用 ${TOOL} 把同阶段的多次变化合并成一次提交；没有实质变化就继续工作，聊天里沿用上次已审快照即可，不必为排版、措辞或轮数提交。安全停机立即执行，不等待审阅。`));
    await diagnostic('pending-at-stop', { session: agent.session.id, topics: pending.map(([topic]) => topic) });
  });
  ctx.on('agent/disposed', ({ agent }) => {
    const id = agent?.session?.id; const fiber = fibers.get(id);
    for (const timer of verifyTimers) { clearTimeout(timer); verifyTimers.delete(timer); }
    focusHook.forget(agent);
    void focusPool.disposeParent(agent).catch(error=>safeDiagnostic('focus-dispose-unconfirmed',{session:id,reason:reasonOf(error)}));
    void scribePool.disposeParent(agent).catch(error=>safeDiagnostic('scribe-dispose-unconfirmed',{session:id,reason:reasonOf(error)}));
    fibers.delete(id); states.delete(id); if (fiber) void fiber.dispose();
  });
  ctx.effect(() => async () => {
    disposed = true;
    focusHook.dispose();
    await focusPool.dispose();
    for (const timer of verifyTimers) clearTimeout(timer);
    verifyTimers.clear();
    await scribePool.dispose();
    await Promise.all([...fibers.values()].map(fiber => fiber.dispose()));
    fibers.clear(); states.clear();
  });
  // 公开宿主不一定给 roster：给了就在启动时补挂，没给就只靠后续 `agent/created`（⛔ 不伪造一个空 roster）。
  if (typeof ctx.agents?.list === 'function') for (const agent of ctx.agents.list()) await mount(agent);
  await fs.writeFile(path.join(diagnostics, 'loaded.json'), JSON.stringify({ loadedAt: new Date().toISOString(), pid: process.pid,
    projectRoot: root, runtimeEntry:import.meta.url, tool: TOOL, portedFrom:'kernel/adapters/dsh-source/dsh-status-review/index.mjs', hostPort:'public-host-v1', statusReadSafetyBytes: STATUS_READ_SAFETY_BYTES, statusPageLimit: 'none', bindingPolicy:'current-owner-only',bindingBackend:config.databasePath === undefined ? 'legacy-node-sqlite' : 'explicit-python-readonly',operationBindingPolicy:'pre-execution-v1', reviewPolicy:'line-patch-v2',submissionPolicy:'event-driven-v1',dedupePolicy:'approved-receipt-reuse+failure-input-cache',dedupeScope:'topic+owner+generation+page+summary+rules+evidence',failureUnlockPolicy:'page-body-or-evidence-or-rules-or-tool-revision',failureCachePersistence:'owner-topic-generation-v1',receiptRecoveryScan:'store-receipt-json',userFocusPolicy:'turn-stop-v1',focusConversationPolicy:'sticky-parent-topic-generation-no-tools',focusStickyIdentity:true,focusBudgetPolicy:'advisory',focusTimeoutMs:config.focusTimeoutMs ?? 120000,focusMaxChecksPerBatch:3,focusMaxRepairNudges:2,focusRoutingPolicy:'reply-only-no-report',scribeConversationPolicy:'sticky-parent-topic-generation',scribeStickyIdentity:true,scribeBootstrapOnce:true,scribeStopGraceMs:5000,scribeBudgetPolicy:'advisory',scribeMaxTurns:8,scribeMaxHistoryChars:180000, scribeWritePolicy:'status-page-trim',scribeWriteGuard:'pre-exec-path-exact-bound-status-v1',scribeWriteGuardInstall:'agent/created-before-first-step',scribePromptPath:'bound-absolute-verbatim-v1',scribeWriteAudit:'tool-call-target-check-v1',scribeIncrementPolicy:'summary-increment-merge',scribeSandboxMode:'workspace-write',scribeTools:[...SCRIBE_TOOLS],scribeEditsRequired:true,acceptancePolicy:'none',reviewToolRevision:REVIEW_TOOL_REVISION, mountedSessions: [...states.keys()] }, null, 2));
}
