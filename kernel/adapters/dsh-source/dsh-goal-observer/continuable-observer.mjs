// GENERATED-BY: session-<redacted> (2026-11-21)
// CUMULATIVE-DELTA: 2026-12-17（framework-defect 修复，仅空回答一处）：池的 `empty/emptyReason` 透传到 generate；
//   子会话正常结束但没有文本回答时在同一 child 上重问一次，仍为空则抛带类型的 `OBSERVER_EMPTY_OUTPUT`，
//   入口按「本轮无观察者指令」fail-open（不计数失败、不派 frameworkRepair、不发飞书、不 pool.reset 换人）。
//   ⛔ 不改 stopReason 判据、不改权限核验、不把 reasoning 块当最终回答；回归见 continuable-observer.test.mjs /
//   continuable-pool.test.mjs 的空回答用例。
// CUMULATIVE-DELTA: 2026-12-10（r98 goal-contract-marker，只改 topicOf 解析器与注释）：专题 marker 收紧成
//   canonical 文法 —— prefix + 一个 ASCII 空格 + 全角 `专题：` + topic + 中文句号 `。`；半角冒号 / 半角句点 /
//   全角点 `．` / 缺空格 / 缺句号 / 无 prefix 一律返回 null 并回落 goal.id。窄复用 observer-continuation.mjs
//   的同文法 canonicalTopicOf。⛔ 不改池、ask、身份落盘、goal 状态、授权与预算语义。
// CUMULATIVE-DELTA: 2026-12-02（framework_repair 本批，仅此两处）：①观察者自身故障不再只叫主 agent「先自己修」——
//   repairMessage 改成「用 framework_repair 派独立修复子会话」；②故障 catch 先调宿主服务 `ctx.get('frameworkRepair').submit({
//   parent, wait:false, input:{scope, capability:'framework-defect', original_operation, error_output, continue_at, version} })`
//   真派工（不阻塞本轮），派工只启动、不等待；服务不在/提交失败都如实写进交给主 agent 的消息。
//   ⛔ 不把「已派工」当恢复（子会话最多 ready-for-parent-retry）；⛔ 不改 fail-open、pause 拦截、ask 语义、身份/池行为、goal 状态。
// LAST-EDIT: DSH agent 的框架维护子会话（2026-11-29 17:5x +08:00）。版本 0.2.9-research-progress：默认工作顺序改为条件满足优先做实际实验并核验产物，准备须指向具体实验障碍并给完成条件，自述的授权阻碍按待核实声明处理（缺证据不推定缺权限、也不推定已获批）。framework-input 改相对导入并随 release 一起打包，projectRoot 兼顾源与 release 布局。安全保持接上池的 recover：每轮按当前盘面重新取证，只认同一份保护版本、写盘点（rowTask 内 writeFile 前）复核宿主，可证才解 hold 且本轮写回；池里无墓碑但盘面已健康时按盘面重判（同 child 或换 child 都要对齐 id/预算，旧 child 仍活或 unknown 不强行清）。改前件 archive/research_progress_20261129/。
// PREVIOUS-LAST-EDIT: DSH agent session-<UUID>（2026-11-29 12:2x +08:00）。版本 0.2.8-delegated-progress-sticky-stop。修「换行部署/旧新实例竞态把盘面停止未确认墓碑清掉」的共享框架缺陷：①writeIdentities 按**写时刻盘面**合并 —— 盘面 stopUnconfirmed:true（以及崩溃兜底 busy:true）在没有同 key+同 childId 的精确 confirmed 结论时不得降级、不得删 lastError/unconfirmedAt/busy；②该类保护同步回灌内存 pool.pendingStops（run 的唯一闸门，只设 retired 不够），并在每轮真正 pool.run 之前重读盘面回灌，覆盖「盘面已被旧实例改成 true、本实例还没落过盘」的窗口；③串行链从模块私有 Map 改为 globalThis[Symbol.for('dsh.goal-observer.persist-chains.v1')] 按 identityPath 同进程共享（只协调落盘，不改观察/授权行为）；④清除条件收紧为 confirmed.key+childId 与盘面同 child、且即将写入行也同 child；⑤top-level lastError 不因本实例 pendingStops 为空就归 null。⛔ 未部署；⛔ 不改沉默放权/不批选项/不默认 hold 语义、不改执行面与授权、不动 goal。
// PREVIOUS-LAST-EDIT: DSH agent session-<UUID> (2026-11-29)。沉默只放权推进，不批准申请。不推进不得作为超时默认。所有超时 allowed=false/continueWork=true，保留真人与各执行入口授权。
// PREVIOUS-LAST-EDIT: session-<UUID> 的维护子会话（DSH agent，2026-11-28 11:2x +08:00）。问人链路联动修复（版本 0.2.6-ask-link-durable，离线四套 109/109；log temp/goal_observer_verification/observer-ask-link-20261128_3fc625f2.txt；⛔ 未部署）：①每个 ask 条目独立稳定 askId（goalId/revision+规范化问题文本）+独立 timer/发送回执，跨普通 goal 轮存活、新 ask 不替换旧 ask、同题去重不重置窗口；②真人白名单只认 source.kind=user（status-review / plugin:tool-catalog / 子会话 / compact 等自动来源不再被当人），真人输入只取消为 handled 并留审计，不当作无限批准；③超时窗口从「该条飞书确认送达（含 message_id）」起算，普通跨轮 active+armed 可 followup，暂停/disarm/换 revision/父失效不唤醒、不 resume；仅重启授权与线上提交永不代批（花钱/注册/绑卡/验证码/开关机降为需真人留意，确认送达后可默认），不可解析选项与 payload 截断保守不批；④发送改 pipe 采集 stdout/stderr + close 结算，结构解析 feishu_send.py 外层 JSON 内层 ok/message_id，无 message_id 不称送达；ask 发起/发送/超时/投递/取消/抑制全部落 diagnosticsPath 同目录 events.jsonl，落盘失败只禁该条自动默认；⑤pre-step 过滤/作废队列里过期的 timeout 结论（无 goal source 也过滤，next 只调一次、不吞真人、不 reject），任何允许结论写明仅同 goal/revision active+armed 有效；pendingAsks 传给观察者；提示词补规则优先级（材料里的历史两小时不是本计时器）与用原始工具输出核账。⛔ 未动 README/安装器/continuable.mjs，未部署。改前件 archive/ask_link_fix_20261128/（2 份逐字节+sha）。此前（2026-11-27 P2-1 闭合）：首次安全保持生成**一次**可见说明（`goal-observer-error`，UI 会渲染），能并进本次 enter decision.messages 就并，注不进去才走既有 `session.append` 退路（二者只取其一、不重复）；文本只说「无法确认旧 childId 已停止 / 不继续调用重建 / 主执行按既有授权继续 / 需人工核查 / 重载不清除未确认记录 / 不授新权」，⛔ 不复用维修任务文本、⛔ 不承诺只 reload 就恢复。之前（第六批）：①卸载按 preSnapshot + dispose 真实结论二次合并同一 identity.json（confirmed 写 busy:false/stopUnconfirmed:false、保留同 childId；unconfirmed 写墓碑+真实 lastError）；②`turns>0` 过滤改成「有 childId」，首轮 turns=0 也落盘；③observer 识别 `UNCONFIRMED_STOP` 后只诊断一次并安全保持（不调 run、不维修、不计数、不发飞书）。改前件：round7（第六批 4 份整体）；P2-1 小修补丁改前件 `archive/rootcause_20261127_0c6fc9d1_round8/`（仅本批 2 份，字节已核）。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 18:1x +08:00）。复核第二轮 P1-1：红线识别与卡片规范化分开 —— 识别读**原始** options 的全部标签（字符串原样；对象取 key/label/text/value/name/title；读不出的项计 `unparsedOptions` 并按「需真人、不自动默认」），规范化只生成 `键=标签` 的卡片参数并保留 `rawOptions` 证据；不再先把 `["重启机器"]`、`{key,label}` 整体丢掉。⛔ P1-2 本轮只出方案与真实 API 依据、未改码；⛔ 未部署（线上仍是 release f4e9410e / 0.2.5-headtail-evidence）。改前件 archive/rootcause_20261127_0c6fc9d1_round4/。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 17:0x +08:00）。按独立复核 P1/P2 两处定点修：①旧式 ask 的红线识别改成**扫 q + options**，并补金额写法（`元/块/美元/美刀`、`花+数字`、`usd/cny/rmb`、`budget`）与关机写法（`shut down`/`shutdown`/`turn off|on`/`stop the machine|box|instance|server|vm`、`停机`、`断电`）——旧写法只看 q 且正则缺这些写法，问句写成「下一步怎么走」而把「重启」放进选项时会走「可默认项」，送达成功就代批；②`instructionOutcome()` 找不到本观察者来源消息时返回 `null`，不再从 seq 1 把旧工具事件算成「上一条指令之后」。⛔ 未动 pause 拦截、身份键、park/restore、pool 与安装器；⛔ 未部署（线上仍是 release f4e9410e / 0.2.5-headtail-evidence）。改前件 archive/rootcause_20261127_0c6fc9d1/。
// PREVIOUS-LAST-EDIT: session-<redacted>（子会话，2026-11-27）。根因修复三处：①观察输入保留「上一条指令 + 其后的工具调用/失败」，单次调用参数与工具结果截断，免得证据被一个巨型调用挤掉（新增 previousInstruction / observerLastFailure；提示词要求核对上一指令是否已处理、零工具数不作科学进展指标、不因重复自动问人、不新增硬闸）；②故障路径改成「交主 agent 维修任务」并由故障路径自己叫真人（连续两次失败即飞书），fail-open 与 human pause 优先级不变；③飞书「发出」与「送达」分开记录、只在确认失败时回退一次 text；问人超时改用宿主 followup 真投递、只投一次、goal 非 active+armed 或轮次过期时不投递。改前件 archive/rootcause_20261127_459de28f/。
// PREVIOUS-LAST-EDIT: session-<redacted> 主会话（2026-11-22 14:1x +08:00）。二批修「换人」根因：①goal 暂停/解除 armed 改挂起（park）不释放，恢复收养同一观察者；②专题身份落盘/冷恢复（identity.json）——插件热重载、宿主重启、跨宿主部署后仍复用同一 childId（route 变化或 child 失效才由既有错误路径退休重建）。保留同日晚改的超时语义（除线上提交类外超时自动允许）。
// PURPOSE: 目标观察者的无工具可续接子会话实现。
// ORIGIN: temp/status_review_verification/archive_continuable/observer-index-v013.mjs
// CUMULATIVE-DELTA: 2026-11-29（结果导向 + 恢复接线）：默认改成实验与产物优先、准备须指向具体障碍、阻碍自述待核实且未知不变成许可；输入模块随 release 打包；安全保持接上池的 recover（每轮重新取证、只认同一次保护版本、写盘点复核宿主、可证才解 hold 且本轮写回；池无墓碑但盘面健康时按盘面重判并对齐 child/预算）。此前（2026-11-29）：沉默只放权推进，所有超时 allowed=false、continueWork=true、selectedOption=null。选项不自动执行。等待式指令回退。保留人类叫停与执行器授权。
// CUMULATIVE-DELTA-PREV: 2026-11-28（问人链路联动修复）：ask 状态从单个 `state.ask`+`state.askTimer` 改为 `state.asks`（每条 ask 一个稳定 askId、独立 timer、独立发送回执）；同题重复只合并更严类别、不重发不重置窗口；真人判定改**白名单**（只认 `source.kind=user`）并在真人输入时把当时 pending 全部取消为 handled（记 events，不当作批准）；超时窗口从确认送达起算，跨轮只核 goal id/revision + active+armed（不再被 roundsStarted 拦），暂停/disarm/换 revision/父失效一律取消不投；永不代批收窄为重启授权（restart/reboot）与线上提交（明确线上/Kaggle/榜单/prod 上下文或 submit:true），花钱/注册开户/绑卡/验证码/开关机/重装降为「需真人留意」的可默认项（仍须该条确认送达）；不可解析选项/截断 payload 保守不批；发送改 pipe 有界采集 + `close` 结算，结构解析外层 JSON 内层 stdout 的 ok/message_id，无 message_id 不称送达；ask 全生命周期事件落 diagnosticsPath 同目录 events.jsonl；pre-step 对有 goal source 与无 goal source 都作废过期 timeout 消息；提示词补规则优先级与原始工具输出核账。⛔ 未改 README/部署器/continuable.mjs。此前（2026-11-27 第六批 · P2-1 闭合）：安全保持对 main/UI 可见 —— 首次 hold 用既有 goal-observer-error 管线发**一条**说明（注入本次 enter decision.messages，注不进去才 append 退路，二者不重复），只说事实/人工核查边界，不给授权、不复用维修文本、不承诺 reload 恢复；`heldStops` 保证整实例只一次。此前（第六批）：停止未确认不再是普通故障 + 身份落盘按真实结论合并 —— ①`identitySnapshot()` 改为「有 childId 就记」（首轮 turns=0 也落盘），墓碑标记来自本实例 `pendingStops`；②卸载流程改为 preSnapshot → 首次落盘 → `dispose()` → 按 `{pre,confirmed,unconfirmed}` 二次合并同一个 identity.json（同 childId 不删、busy 不再被当成停止结论）；③同一 identity.json 的读改写串行（`persistChains`），防并发落盘互相覆盖；④`UNCONFIRMED_STOP` 只诊断一次后安全保持（held key 不再进 pool.run，不维修、不发飞书）。⛔ 不采用复核报告「只拦同 child、同 key 可换新」的建议：同 key 墓碑继续硬拦。
// CUMULATIVE-DELTA-PREV: 2026-11-27（本轮复核批）：独立复核抓到的两处可复现缺口已修 —— ①**旧式 ask 红线漏判**：`parseDecision` 的 `requiresHuman` 现在扫 `q + options`（旧写法只看 `q`），`HUMAN_ONLY_PATTERN` 补金额写法（`\d+\s*(元|块|美元|美刀)`、`花\s*\d`、`usd/cny/rmb`、`budget`）与关机写法（`shut\s*down`、`shutdown`、`turn (it )?off|on`、`stop the machine|box|instance|server|vm`、`停机`、`断电`）；红线项即使送达成功也**永不代批**（`askOutcomeText` 原有分支未改，本轮补用例锁住）。②**旧事件误配**：`instructionOutcome()` 在会话里找不到 `source.kind=goal-observer` 消息时返回 `null`，不再从 seq 1 把更早的工具调用/失败算成「上一条指令之后」，`previousInstruction.outcome` 相应为 `null`。⛔ 条件性风险 C1（stale round 返回 reject 可能被宿主 block）/C2（暂停打断运行可能换人）**本轮未改源码**：只做了假宿主语义确认与读码，宿主侧 block 条件来自 asar 字符串，未在真实宿主复现。 此前：2026-11-27（session-<redacted>，v0.2.5-headtail-evidence）：①history() 按 argChars/resultChars 截断单次调用参数与工具结果，新增 instructionOutcome() 与 previousInstruction/observerLastFailure，decision 增可选 handled 并回显，提示词加「核对上一指令、零工具数不作科学进展、不因重复自动问人、不设硬闸」；②catch 路径改写「观察者故障·交主 agent 维修」任务（写明不授新权、原生 goal 继续、human pause 优先），故障通知不依赖成功观察者；**主复核修**：维修任务不再只写 session，而是并入本次 enter decision 的 messages，next() 全程只调一次、注入前再核 active+armed+同一轮；③spawnFeishuArgv 增 onSettle 区分「已 spawn」与「已送达」，card 确认失败才回退一次 text；超时改 deliverOnce（宿主 followup 投递、guard 过期轮与非 armed、只投一次）；**主复核修**：ask 增 requiresHuman（真人红线：花钱/注册/绑卡/验证码/重启/线上提交），旧式 ask 按中英文本保守识别；红线项永不代批，可默认项只有该条确认送达成功才写「已允许」，送达未确认/失败一律「未获批准 + 交主 agent 修通道」；ask 公告与超时文案按类别重写，不再出现「其余一律自动允许」。⛔ 未改 pause 拦截、fail-open、身份键、park/restore、pool 副本与安装器。
// CUMULATIVE-DELTA-PREV: 2026-11-22（二批，v0.2.2-park-durable）：①goal/changed 与 activation-changed 在非 armed 时改 park（挂起）不再 retain([])（销毁）——修「暂停/恢复换观察者」（微调会话实测：goal 两次非会话内暂停各换一人）；②每轮成功后与卸载前把专题→childId 身份写 identityPath（默认 diagnosticsPath 同目录 identity.json），apply() 启动时 restore 冷恢复——修「插件热重载换观察者」（同会话实测：22:12 换模型路由、00:25 部署 0.2.1 两次热重载各换一人）；③诊断标记加 identityPath。保留当日晚改（超时自动允许、仅线上提交类 submit 未批）与此前一批（专题身份键+收养/挂起+问人通道+收尾规则）全部语义。
import {createContinuationPool} from './continuable.mjs'
import {mkdir,writeFile,readFile,appendFile} from 'node:fs/promises'
import path from 'node:path'
import {randomUUID, createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
// 2026-12-04（§15.10 即时转交）：绑定判据复用仓库内唯一权威实现 boundTopics（不复制 SQL），仓库根复用 framework-input
// 已经按模块自身布局解析出的 projectRoot（源目录与 releases/<sha256>/ 两种布局都成立，不读 cwd）。
import { pathToFileURL } from 'node:url'
// 2026-11-21: 本项目每轮读取实验节奏、并行与审批原文。保留现有不暂停、重试和通知逻辑。
// 2026-11-29（部署闭环）：改成**相对导入**。原绝对 file URL 在宿主 ESM 里永远命中源目录那份，
// release 副本即便打包了新版 framework-input.mjs 也用不到（旧 guidance 被缓存），且 release 指纹里没有输入模块。
import { buildFrameworkExpectations, projectRoot } from './framework-input.mjs'

export const name = 'goal-observer'
export const inject = ['agents', 'goals', 'llm', 'sessions', 'subagents', 'tools']
const SOURCE = 'goal-observer'
// 2026-11-27（第六批）：池的「停止未确认」类型（continuable.mjs 统一抛出 code/type=UNCONFIRMED_STOP）。
// 只有这一类错误走「一次诊断 + 安全保持」；普通临时故障仍照旧重试/维修。
function isUnconfirmedStop(error) {
  return error?.type === 'UNCONFIRMED_STOP' || error?.code === 'UNCONFIRMED_STOP' || error?.reason === 'unconfirmed-stop'
}
// 2026-11-29（跨主会话接手）：池判出「换了主会话，但旧观察者还活着且本会话无权停」。
// 这是宿主归属边界的如实报告，不是可自修的普通故障：本轮不跑观察者、不新建、不硬发、不循环维修、不发飞书。
function isHandoverHold(error) {
  return error?.type === 'HANDOVER_HOLD' || error?.code === 'HANDOVER_HOLD' || error?.reason === 'handover-hold'
}
// 2026-12-04（§15.10）：转交路径禁止换代（停旧 child / 建新 child）时池抛的明确错误。
function isNoReplacement(error) {
  return error?.type === 'NO_REPLACEMENT' || error?.code === 'NO_REPLACEMENT' || error?.reason === 'no-replacement'
}
// 2026-12-04：同一子会话已有任务在跑。对转交路径这是「排队」信号，⛔ 不是故障。
function isBusyError(error) {
  return /同一子会话已有任务运行/.test(String(error?.message ?? ''))
}

// ══════════════════ 飞书通知通道（2026-11-13 用户批准）══════════════════
// 用途：观察者原本想暂停 goal（现在已被拦下、改成 fail-open 继续跑）时，发一条飞书把真人叫醒。
// 发送器是 <WORKSPACE_NAME> 里的 feishu_send.py（**只读调用，本文件不改它**）：
//   · 它默认 dry-run；真发要同时给 `--commit` 与 `HIL_ALLOW_SEND=1`（下面 spawn 时注入 env）；
//   · ⚠️ `--commit` 必须写在子命令 `text` **之前**——argparse 的子解析器会吞掉其后的顶层选项
//     （`text ... --commit` 会报 `unrecognized arguments: --commit`）；
//   · ⚠️ `text` 子命令必给 `--chat-id`（没有默认值），聊天 ID 用下面这个已验证可用的常量；
//   · ⚠️ 正文不能带换行、双引号、`| & < > ^`：参数最终交给 `lark-cli.cmd`（必然经 cmd.exe），
//     多行/引号会让引号配相错位，R102 校验会直接拒发（exit 2）。所以正文压成单行并做全角替换。
// 实测（2026-11-13 14:10，本机真发）：returncode=0 · "ok": true · message_id=om_<redacted>。
const FEISHU_SCRIPT = '<LOCAL_ROOT>\\<WORKSPACE_NAME>\\AutoDL实验\\框架\\code\\channel\\feishu_send.py'
const FEISHU_CWD = '<LOCAL_ROOT>\\<WORKSPACE_NAME>'
const FEISHU_CHAT_ID = process.env.DSH_OBSERVER_CHAT_ID || '<PRIVATE_CHANNEL_ID>'
const FEISHU_TOPIC = process.env.DSH_OBSERVER_TOPIC || 'finetune'
const PYTHON_BIN = process.env.DSH_OBSERVER_PYTHON || (existsSync('<LOCAL_ROOT>\\python.exe') ? '<LOCAL_ROOT>\\python.exe' : 'python')
const NOTIFY_THROTTLE_MS = 5 * 60 * 1000
// 2026-11-28（问人链路）：ask 的文本与窗口常量。
//  - 问句在解析层最多收 ASK_QUESTION_MAX 字（不再一进来就截到 160——金额/范围上界常写在尾部）；
//  - 实际发到飞书的文本上限 ASK_QUESTION_TEXT_MAX，超出会标记 payloadTruncated ⇒ 该条保守不自动默认；
//  - 选项「键=标签」整串上限 ASK_OPTION_TEXT_MAX（key ≤ 8 + 标签），超限也标记 payloadTruncated；
//  - 同题在「已有结论」后 10 分钟内不重复发，超过窗口允许重新进入 pending（不会无声永久去重）。
const ASK_QUESTION_MAX = 900
const ASK_QUESTION_TEXT_MAX = 900
const ASK_OPTION_LABEL_MAX = 120
const ASK_OPTION_TEXT_MAX = 120
// text 正文的安全上界：超过即截断并标记 payloadTruncated（该条永不自动默认）。
const ASK_TEXT_MAX = 1200
const ASK_DEDUPE_MS = 10 * 60 * 1000
// 2026-11-29（本轮）：默认必须推进，且推进要落在**实际实验与产物核验**上，不是停在核账/修复/测试/准备。
// 此回退只安排既有授权内的工作，不选择待批动作；它是文字回退，不是关键字闸门（语义判断留给提示词）。
const CONTINUE_AUTHORIZED_WORK = '继续已授权工作：先看有没有条件已满足、现在就能跑的实际实验。有就执行，并核验产物。核验要看到产物真的更新或保存，也要看退出码、sha 与能否加载。用这些证据决定下一步。需要准备时，准备必须写明三件事。第一，它针对哪个具体实验障碍。第二，到什么条件算完成。第三，完成后立刻跑哪个实验。授权范围内的实验，条件一到就执行。同一准备反复做不算进展。只隔离缺授权的那个动作，并为它发一次完整可决请求。不为准备单独申请。不停整个目标，不重复空转。用户明确叫停优先。本条不新增预算，不授权开机或真机验证，不授权重启或线上提交。'
export function nonProgressOption(option) {
  const value = String(option ?? '').trim()
  const eq = value.indexOf('=')
  const key = (eq < 0 ? '' : value.slice(0, eq)).trim()
  const label = (eq < 0 ? value : value.slice(eq + 1)).trim()
  return /^(?:hold|wait|pause|stop|defer|later|skip|no|cancel|abort)$/i.test(key)
    || /(?:先不|暂不|暂时不|不推进|不动|维持现状|保持现状|等待|等你|等我|以后再|稍后|先等|暂停|搁置|暂缓|不批|不允许|不授权|不扩|不加|不跑|不用|作废处理)/.test(label)
    || /\b(?:hold|wait|pause|defer|later|do\s+nothing|no\s+action|not\s+now|keep\s+(?:the\s+)?status\s+quo)\b/i.test(label)
}
export function askDefaultPlan(item) {
  return {
    kind: 'delegated-progress',
    selectedOption: null,
    rejectedDefault: nonProgressOption(item?.options?.[0]) ? item.options[0] : null,
    text: CONTINUE_AUTHORIZED_WORK,
  }
}
function askDefaultNotice(item) {
  const plan = askDefaultPlan(item)
  return `无人回复表示放权推进，不是批准申请。不自动选择任何按钮，不默认 hold。${plan.text}`
}
// 模块级节流状态：同一 reason 只通知一次；不同 reason 之间至少隔 5 分钟（避免刷屏）。
let lastSent = { reason: '', at: 0 }
// 2026-11-27：观察者「自己坏了」的通知单独节流，且不依赖任何成功 decision。
let lastFailureSent = { reason: '', at: 0 }
// 仅给 observer-diag 的回归脚本用：替换 spawn（测试里装假桩，避免真的往飞书发消息）+ 重置节流。
let spawnImpl = spawn
export function __setObserverSpawn(fn) { spawnImpl = typeof fn === 'function' ? fn : spawn }
export function __resetObserverNotifyThrottle() { lastSent = { reason: '', at: 0 }; lastFailureSent = { reason: '', at: 0 } }

// 把理由压成一条「交给 cmd.exe 也不会出事」的单行文本。
function feishuClean(value, max) {
  const mapped = String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/"/g, "'")
    .replace(/\s{2,}/g, ' ')
    .replace(/[|&<>^]/g, ch => ({ '|': '｜', '&': '＆', '<': '＜', '>': '＞', '^': '＾' }[ch]))
    .trim()
  return mapped.length > max ? `${mapped.slice(0, max)}…` : mapped
}
function feishuText(reason) {
  return `[专题 ${FEISHU_TOPIC}] 观察者本想暂停，已被拦下继续跑。它的理由：${feishuClean(reason, 300)} 如需要你决定，请回一句话。`
}
// 2026-11-27：观察者自身故障时的通知文案。它由故障路径自己发，不看观察者有没有产出 decision。
function feishuFailureText(reason) {
  return `[专题 ${FEISHU_TOPIC}] 观察者自己出故障了，本轮没有观察者指令，goal 照常继续推进。故障：${feishuClean(reason, 300)} 主 agent 会先自行排查；只有真需要你决定的事才会另发一条问你。`
}
// 2026-11-28（问人链路）：发送不再「起进程/exit 0 就算送达」。三条边界：
//  ① stdout+stderr 改 pipe 有界采集（各 ≤ RECEIPT_CAP 字），用 close（stdio 已排空）结算，不用 exit；
//  ② 结构解析 feishu_send.py `_emit()` 的外层 JSON（mode/returncode/stdout），再解析内层 stdout 的
//     `"ok": true` 与 `message_id`；⛔ 不从 argv/note/原始文本里 regex 抓 message_id（note 里可能出现伪字样）；
//  ③ 只有 exit 0 **且** 内层 ok=true **且** message_id 非空才算 delivered；其余是 failed/unconfirmed，
//     调用方据此决定回退与是否允许默认，绝不阻塞本轮 goal。
const RECEIPT_CAP = 8000
function capAppend(buffer, chunk, cap) {
  const text = typeof chunk === 'string' ? chunk : Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk ?? '')
  if (!text || buffer.length >= cap) return buffer
  const room = cap - buffer.length
  return text.length <= room ? buffer + text : buffer + text.slice(0, room)
}
// 从任意文本里取第一个**括号配平**的 JSON 对象（字符串/转义感知）。只用于 sender 自己的输出，
// 不让 note/argv 里的文本参与 message_id 判定。
function extractJsonObject(raw) {
  const source = String(raw ?? '')
  for (let start = source.indexOf('{'); start >= 0; start = source.indexOf('{', start + 1)) {
    let depth = 0, inString = false, escaped = false
    for (let i = start; i < source.length; i++) {
      const ch = source[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') inString = true
      else if (ch === '{') depth++
      else if (ch === '}' && --depth === 0) return source.slice(start, i + 1)
    }
  }
  return ''
}
// 2026-11-28（独立审阅阻断修正）：只认 feishu_send.py 真实 `_emit()` 形状，结构化解析，不留文本兜底：
//   外层：{mode:'commit', sent:true, returncode:0, stdout:'<lark-cli 的 JSON 字符串>', ...}
//   内层：JSON.parse(outer.stdout) ⇒ {ok:true, data:{message_id:'om_...'}} —— message_id 在 **inner.data.message_id**，
//        不是 inner.message_id（feishu_send.py `parse_ok_stdout()` L461-479 的依据）。
// ⛔ 不接受 `[发送成功]`/记账行人话提升 ok；⛔ 不从 argv/note/原始文本 regex 抓 message_id；
// ⛔ 不接受外层缺失、JSON 截断、mode/sent/returncode 不一致。任何一条不成立 ⇒ unconfirmed（不称送达）。
function parseFeishuReceipt(stdoutRaw) {
  const unconfirmed = reason => ({ ok: false, messageId: '', returncode: null, mode: '', reason })
  const raw = String(stdoutRaw ?? '')
  if (!raw) return unconfirmed('stdout 为空')
  const outerText = extractJsonObject(raw)
  if (!outerText) return unconfirmed('外层 JSON 缺失或被截断')
  let outer
  try { outer = JSON.parse(outerText) } catch { return unconfirmed('外层 JSON 解析失败') }
  if (!outer || typeof outer !== 'object' || Array.isArray(outer)) return unconfirmed('外层 JSON 不是对象')
  const returncode = Number.isSafeInteger(outer.returncode) ? outer.returncode : null
  if (outer.mode !== 'commit' || outer.sent !== true) return unconfirmed("外层不是 mode='commit'/sent=true")
  if (returncode !== 0) return unconfirmed(`外层 returncode=${returncode ?? 'n/a'} 不是 0`)
  const innerRaw = typeof outer.stdout === 'string' ? outer.stdout : ''
  if (!innerRaw.trim()) return unconfirmed('外层 stdout 为空')
  let inner
  try { inner = JSON.parse(innerRaw) } catch { return unconfirmed('内层 stdout JSON 解析失败') }
  if (!inner || typeof inner !== 'object' || Array.isArray(inner)) return unconfirmed('内层 stdout 不是对象')
  const data = inner.data
  const messageId = data && typeof data === 'object' && !Array.isArray(data) && typeof data.message_id === 'string' ? data.message_id.trim() : ''
  if (inner.ok !== true) return unconfirmed('内层 ok 不是 true')
  if (!messageId) return unconfirmed('内层 data.message_id 缺失')
  return { ok: true, messageId, returncode, mode: outer.mode, reason: '' }
}
function spawnFeishuArgv(argv, logger, onSettle) {
  let settled = false
  const settle = result => {
    if (settled) return
    settled = true
    try { onSettle?.(result) } catch (error) { logger?.warn?.(`goal-observer 飞书送达回调异常（不影响本轮继续）: ${error?.message ?? String(error)}`) }
  }
  let child
  try {
    child = spawnImpl(PYTHON_BIN, argv, {
      cwd: FEISHU_CWD, detached: true, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
      env: { ...process.env, HIL_ALLOW_SEND: '1' },
    })
  } catch (error) {
    logger?.warn?.(`goal-observer 飞书发送失败（不影响本轮继续）: ${error?.message ?? String(error)}`)
    settle({ ok: false, exitCode: null, messageId: '', error: error?.message ?? String(error), stdout: '', stderr: '' })
    return false
  }
  // ⚠️ 必须挂 error 监听：没有监听时 spawn 失败（ENOENT 等）会抛 'error' 事件把整个进程带下去。
  if (!child || typeof child.on !== 'function') {
    settle({ ok: false, exitCode: null, messageId: '', error: 'spawn 返回对象不可用', stdout: '', stderr: '' })
    return false
  }
  let stdout = '', stderr = ''
  try {
    child.stdout?.on?.('data', chunk => { stdout = capAppend(stdout, chunk, RECEIPT_CAP) })
    child.stderr?.on?.('data', chunk => { stderr = capAppend(stderr, chunk, RECEIPT_CAP) })
  } catch (error) { logger?.warn?.(`goal-observer 飞书输出采集失败（不影响本轮继续）: ${error?.message ?? String(error)}`) }
  child.on('error', error => {
    logger?.warn?.(`goal-observer 飞书发送失败（不影响本轮继续）: ${error?.message ?? String(error)}`)
    settle({ ok: false, exitCode: null, messageId: '', error: error?.message ?? String(error), stdout, stderr })
  })
  // close 在 stdio 全部关闭后触发 ⇒ stdout/stderr 已排空；不用 exit（可能在数据到达前结算）。
  child.on('close', (code, signal) => {
    const receipt = parseFeishuReceipt(stdout)
    // 必须同时满足：进程 exit code 0 **且** 外层 returncode 0 **且** 内层 ok=true+data.message_id。
    const delivered = code === 0 && receipt.ok === true
    settle({
      ok: delivered,
      exitCode: Number.isSafeInteger(code) ? code : null,
      signal: signal ?? null,
      messageId: receipt.messageId,
      returncode: receipt.returncode,
      stdout,
      stderr,
      reason: delivered ? '' : (receipt.reason || `进程 exit=${code ?? 'n/a'} 不是 0`),
      error: delivered ? '' : `未确认送达：${receipt.reason || `进程 exit=${code ?? 'n/a'} 不是 0`}`,
    })
  })
  if (typeof child.unref === 'function') child.unref()
  // 后台子进程的 stdio 句柄也要 unref，避免把宿主进程吊住；数据到达时监听仍然工作。
  try { child.stdout?.unref?.(); child.stderr?.unref?.() } catch { /* 某些宿主 stream 没有 unref */ }
  return true
}
function spawnFeishu(reason, logger, onSettle) {
  return spawnFeishuArgv([FEISHU_SCRIPT, '--commit', 'text', '--chat-id', FEISHU_CHAT_ID, '--text', feishuText(reason)], logger, onSettle)
}
// 框架维修重启通知：单向发一条飞书文本，不创建 ask、不等待真人回复、不改变 goal 状态。
// 由 workspace-host 的 framework-repair 在「修复已就绪但必须重启宿主」时调用。
function notifyText(ctx, agent, text) {
  const clean = feishuClean(String(text ?? ''), 900)
  if (!clean) return Promise.resolve({ ok: false, messageId: '', reason: 'empty notification text' })
  let live = false
  try { live = !!agent && typeof ctx.agents?.get === 'function' && ctx.agents.get(agent.id) === agent } catch { live = false }
  if (!live) return Promise.resolve({ ok: false, messageId: '', reason: 'agent is not the live root instance' })
  return new Promise(resolve => {
    let settled = false
    const timer = setTimeout(() => done({ ok: false, messageId: '', reason: 'feishu send timeout' }), 15000)
    if (typeof timer?.unref === 'function') timer.unref()
    function done(result) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({
        ok: result?.ok === true,
        messageId: typeof result?.messageId === 'string' ? result.messageId : '',
        reason: result?.ok === true ? '' : String(result?.reason || result?.error || 'feishu send failed'),
      })
    }
    const started = spawnFeishuArgv(
      [FEISHU_SCRIPT, '--commit', 'text', '--chat-id', FEISHU_CHAT_ID, '--text', `[框架维修] ${clean}`],
      ctx.logger, done,
    )
    if (!started) done({ ok: false, messageId: '', reason: 'feishu spawn failed' })
  })
}
// 2026-11-27：观察者坏了的通知。连续失败到阈值才发，节流复用 5 分钟窗口；失败只记 warn。
function notifyObserverFailure(reason, logger) {
  const fingerprint = feishuClean(reason, 300)
  const now = Date.now()
  if (lastFailureSent.reason === fingerprint && now - lastFailureSent.at < NOTIFY_THROTTLE_MS) return false
  if (now - lastFailureSent.at < NOTIFY_THROTTLE_MS) {
    logger?.warn?.('goal-observer 故障通知节流：距上次发送不足 5 分钟，本次跳过')
    return false
  }
  lastFailureSent = { reason: fingerprint, at: now }
  const ok = spawnFeishuArgv(
    [FEISHU_SCRIPT, '--commit', 'text', '--chat-id', FEISHU_CHAT_ID, '--text', feishuFailureText(reason)],
    logger,
    result => { if (!result.ok) logger?.warn?.(`goal-observer 故障通知未确认送达（不影响本轮继续）: exitCode=${result.exitCode ?? 'n/a'} message_id=${result.messageId || '缺失'}`) },
  )
  if (ok) logger?.info?.('goal-observer 已异步发飞书告知「观察者自身故障」')
  return ok
}
// ══ 2026-11-22 用户裁定：观察者问人通道 ══
// 死结不再只写 evidence 等人：把「需要人决定」用现有 feishu_send.py 动作发出——
// 带选项走 card（审批卡，按钮回传 decision_id/short_code/option），无选项或选项清洗后为空走 text。
// ⚠️ 沿用 text 的实测坑：--commit 必须在子命令之前；正文单行、无引号/竖线/尖括号；--chat-id 必给。
// 观察者的 decision_id 不属于任何实验 ⇒ feishu_send.py 按自身口径「定不下来就不记账」，卡片照发、实验审批台账不受影响。
function askOptionPairs(options) {
  return (options ?? []).map(raw => {
    const eq = String(raw ?? '').indexOf('=')
    if (eq <= 0) return null
    const key = String(raw).slice(0, eq).trim()
    const label = feishuClean(String(raw).slice(eq + 1), ASK_OPTION_LABEL_MAX)
    return /^[A-Za-z0-9_-]{1,8}$/.test(key) && label ? `${key}=${label}` : null
  }).filter(Boolean)
}
// 2026-11-28（用户改口径）：类别标签按「永不代批只剩重启授权 / 线上提交」重写。
// 仍然不写「不回复即自动允许」——可默认项也要求该条飞书**确认送达成功**。
function askCategoryTag(item) {
  if (item?.submit) return '（线上提交类：不回复即不批，永不代批）'
  if (item?.restart) return '（重启授权类：需你本人确认，不回复也不代批）'
  if ((item?.unparsedOptions ?? 0) > 0) return '（选项不可解析：保守不代批）'
  if (item?.payloadTruncated) return '（实际发出文本被截断：未发出的尾部条件不算获批，保守不代批）'
  if (item?.requiresHuman) return '（需真人留意：沉默只表示放权推进，不批准申请）'
  return '（沉默只表示放权推进，不批准申请）'
}
// 授权文本以**实际发出去的 payload 可见内容**为准（feishuClean 会改引号/特殊符号）；q 不再只取 160 字。
function askSentQuestion(item) {
  return typeof item?.sentQ === 'string' && item.sentQ ? item.sentQ : feishuClean(item?.q, ASK_QUESTION_TEXT_MAX)
}
function spawnAskCard(item, decisionId, shortCode, logger, onSettle) {
  const options = askOptionPairs(item.options)
  if (!options.length) return false
  const note = `[专题 ${FEISHU_TOPIC}] ${askSentQuestion(item)}${askCategoryTag(item)} ${askDefaultNotice(item)}`
  const argv = [FEISHU_SCRIPT, '--commit', 'card', '--chat-id', FEISHU_CHAT_ID, '--decision-id', decisionId, '--short-code', shortCode, '--note', note]
  for (const option of options) argv.push('--option', option)
  return spawnFeishuArgv(argv, logger, onSettle)
}
// 2026-11-28（独立审阅阻断）：text 也必须带**完整有序 options**，否则 card 确认失败→text 成功时，
// 用户根本看不到选项里（尤其第一项默认项）的金额/范围，却被按 options[0] 自动执行——授权范围不成立。
// 2026-11-29：选项只供真人选择。正文写明沉默只放权推进，不自动选择任何按钮。
function askTextPayload(item, seconds) {
  const options = Array.isArray(item?.options) ? item.options : []
  const parts = [`[专题 ${FEISHU_TOPIC}] 观察者问你：${askSentQuestion(item)}`]
  if (options.length) parts.push(`选项（仅供真人选择，不自动选第一项）：${options.join(' / ')}`)
  parts.push(askCategoryTag(item))
  parts.push(askDefaultNotice(item))
  parts.push(`答复窗口 ${seconds} 秒；期间也继续已授权工作。回复一句话即可。`)
  const full = parts.join(' ')
  const text = feishuClean(full, ASK_TEXT_MAX)
  return { text, truncated: text !== feishuClean(full, 1000000) }
}
function spawnAskText(item, seconds, logger, onSettle) {
  const payload = askTextPayload(item, seconds)
  if (payload.truncated) item.payloadTruncated = true
  return spawnFeishuArgv([FEISHU_SCRIPT, '--commit', 'text', '--chat-id', FEISHU_CHAT_ID, '--text', payload.text], logger, onSettle)
}
// ══════════════════ 2026-12-04 §15.10：ask_user_question 事件即时转交原观察者 ══════════════════
// 预期正文：AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md §15.10（用户 2026-12-04 裁定）。
// 作用：主会话调用 ask_user_question 产生 `user-questions/request` 事件时，把**完整问题与完整选项**
//   （含顺序、全部可选值、多选标记）在事件发生时交给**原观察者**（同一 observerSession），并由本插件
//   用既有 feishu 发送链**真实通知真人**——观察者子会话工具为空、只能返回 decision，光发 prompt 叫不醒人。
// 硬边界（⛔ 不可放宽）：
//   · 不代答：本路径不选任何选项、不写答案、不返回伪答案；答案只由 GUI（下游 answerer）给出并原样返回。
//   · 不因超时批准：本路径**不设**超时默认、不设计时器，因此不产生任何 allowed/selectedOption。
//   · 不直发兜底：观察者不可用时**不**绕过观察者直接发飞书；只回结构化 error 回执（派修由调用方做一次）。
//   · 不丢内容：问题原文与选项按原顺序全文传递；只有超过安全上限才截断，并在回执里如实标 truncated。
const QUESTION_HOOK_VERSION = '0.1.0'
// 服务 API 版本：薄桥只判「服务在不在 / 这个版本对不对」。改动接口必须同时升版本号。
const QUESTION_HANDOFF_API = '1'
// ⛔ 不截断问题原文/选项（用户 2026-12-04 预期：完整、不摘要）。只保留两个与**通道能力**有关的上界：
//   · 观察者 prompt 是进程内字符串，实际上限很大，这里只防失控内存；
//   · feishu 走 cmd.exe argv，命令行总长有上限 ⇒ 超限时**明确 failure**，绝不允许「截断后标 notified」。
const QUESTION_PROMPT_MAX = 200000
const QUESTION_ARGV_SAFE_MAX = 30000
const HANDOFF_IDLE_POLL_MS = 200          // 观察者忙时的等待步长（只在本进程内，不持久化）
const HANDOFF_RETENTION_MS = 30 * 60 * 1000
const HANDOFF_MAX_ENTRIES = 200
// 问题列表规范化：只做类型收敛与**逐字保留**，不改写、不摘要、不排序、不增删。
export function normalizeQuestions(rawQuestions) {
  return (Array.isArray(rawQuestions) ? rawQuestions : []).map((question, index) => {
    const options = (Array.isArray(question?.options) ? question.options : []).map(option => {
      if (typeof option === 'string') return { label: option, description: '' }
      const label = typeof option?.label === 'string' ? option.label : String(option?.label ?? '')
      const description = typeof option?.description === 'string' ? option.description : ''
      return { label, description }
    }).filter(option => option.label.trim() !== '' || option.description !== '')
    return {
      id: typeof question?.id === 'string' && question.id.trim() ? question.id.trim() : `q${index + 1}`,
      text: typeof question?.question === 'string' ? question.question : String(question?.question ?? ''),
      header: typeof question?.header === 'string' ? question.header : '',
      multiSelect: question?.multiSelect === true || question?.multi_select === true,
      options,
    }
  }).filter(item => item.text.trim() !== '' || item.options.length > 0)
}
// 稳定内容派生标识：只在宿主与薄桥都没给 callId/requestId 时兜底。生命周期受限于同一条未完成请求（见 notifyQuestion）。
export function questionFingerprint(sessionId, questions) {
  const canonical = JSON.stringify(questions.map(question => [question.id, question.text, question.header, question.multiSelect, question.options.map(option => [option.label, option.description])]))
  return createHash('sha256').update(`${String(sessionId)}\u0000${canonical}`).digest('hex').slice(0, 16)
}
// 交给观察者的**逐字全文**（含全部选项与多选标记）。⛔ 不截断、不摘要、不排序、不增删。
export function questionBlock(questions) {
  const text = questions.map((question, index) => {
    const lines = [`问题 ${index + 1}（id=${question.id}${question.header ? `，标题=${question.header}` : ''}，${question.multiSelect ? '多选' : '单选'}）`, String(question.text ?? '')]
    if (question.options.length) {
      lines.push(`全部选项（按原顺序，共 ${question.options.length} 项，不得增删或改写）：`)
      question.options.forEach((option, optionIndex) => {
        lines.push(`  ${optionIndex + 1}. ${option.label}${option.description ? `（${option.description}）` : ''}`)
      })
    } else {
      lines.push('该问题没有选项（由真人自由作答）。')
    }
    return lines.join('\n')
  }).join('\n\n')
  return {
    text,
    sizes: {
      textChars: questions.reduce((total, question) => total + String(question.text ?? '').length, 0),
      optionCount: questions.reduce((total, question) => total + question.options.length, 0),
    },
  }
}
// 通知真人的发送计划：**只用既有 text 通道**，完整原文 + 全部有序选项 + 明确「回 GUI 回答」。
// 为什么不做 card：本路径的答案只能来自 GUI（user-questions 的 answer 通道），卡片按钮点下去没有回答路由，
// 会让人误以为已在那里答过 ⇒ 制造无效按钮比不做的风险更大（用户 2026-12-04：主要要即时叫醒）。
export function questionNotifyPlan(topic, questions) {
  const block = questionBlock(questions)
  const header = `[专题 ${topic}] 主会话正在向你提问（GUI 弹窗里显示同一条原文，保持原样、不摘要、不改写）`
  const text = [
    `${header}：`,
    block.text,
    `请回到该问题的 GUI 弹窗里回答（本通知只是叫醒，不是答题入口；在这里回复不改变 GUI 的结果）。`,
    `本通知不代答、不自动选择任何按钮、不因沉默产生批准。`,
  ].join('\n')
  return { channel: 'text', text, options: [], sizes: block.sizes, tooLong: text.length > QUESTION_ARGV_SAFE_MAX }
}
function spawnQuestionNotice(plan, shortCode, logger, onSettle) {
  const argv = [FEISHU_SCRIPT, '--commit', plan.channel, '--chat-id', FEISHU_CHAT_ID]
  if (plan.channel === 'card') {
    argv.push('--decision-id', `observer-askq-${shortCode}`, '--short-code', shortCode.toUpperCase().slice(0, 12), '--note', plan.note)
    for (const option of plan.options) argv.push('--option', option)
  } else {
    argv.push('--text', plan.text)
  }
  return spawnFeishuArgv(argv, logger, onSettle)
}
// 观察者不可用时的可见说明（供调用方写会话记录；⛔ 不写成「已转交」，⛔ 不承诺已修好）。
export function questionHandoffFailureText(receipt) {
  const error = receipt?.error ?? {}
  const received = receipt?.received ?? {}
  return `【观察者未收到你的提问】主会话这一步用 ask_user_question 问人，本插件按 §15.10 应把完整问题与选项交给专题观察者并由它通知真人，但这一步失败了。失败步骤：${error.step || '未知'}。原因：${error.reason || '未记录'}。专题：${receipt?.topicId || '(未绑定)'}；观察者标识：${receipt?.observerKey || '(无)'}；观察者 childId：${receipt?.childId || '(未记录)'}。本次问题数 ${received.count ?? 0}、问题原文 ${received.textChars ?? 0} 字、选项 ${received.optionCount ?? 0} 个（原文未被本插件改写或截断）。GUI 弹窗照常显示，请直接在那里回答——这条不影响你的回答。⛔ 本插件没有直发飞书兜底，也没有替你回答；⛔ 这条不是批准。修复：按 §15.6 派独立修复子会话（framework_repair），修好后用同一条提问事件真实复试（能做到真转交给原观察者才算恢复）。`
}
// 已导出给薄桥使用的 hook：调用方只需 `ctx.on('user-questions/request', handler, {prepend:true})`。
// 语义：**先让 GUI 下游跑起来**（并行调用 next()），无论服务成功与否都返回**同一个** answer 对象；
// 答复到达后取消同题未发出的通知。⛔ 不代答、⛔ 不因超时批准、⛔ 不把失败当已转交。
export function createQuestionHook(service, options = {}) {
  const report = typeof options.onError === 'function' ? options.onError : undefined
  return async function questionHook(request, next) {
    // 先并行放行 GUI：真人弹窗不等 notifyQuestion（它只做受理，不等模型、不等飞书）。
    const answerPromise = next()
    let receipt
    try {
      receipt = typeof service?.notifyQuestion === 'function' ? await service.notifyQuestion(request?.agent, request) : undefined
    } catch (error) {
      receipt = { ok: false, silent: false, id: '', error: { step: 'service-threw', reason: error?.message ?? String(error), retryable: false }, received: {} }
    }
    if (!receipt) {
      if (report) { try { report({ ok: false, silent: false, id: '', error: { step: 'service-missing', reason: '宿主没有 goalObserver.notifyQuestion 服务（观察者插件未加载）', retryable: false }, received: {} }) } catch { /* 上报失败不影响 GUI */ } }
    } else if (receipt.ok !== true && receipt.silent !== true && report) {
      // 未绑定 / 读库失败 / 子会话 / 非本项目：完全不干预（不改文本、不追加提示、不拦截）。
      try { report(receipt) } catch { /* 同上 */ }
    }
    let answer
    try {
      answer = await answerPromise
    } catch (error) {
      try { receipt?.cancel?.('downstream-failed') } catch { /* 取消失败不影响上抛 */ }
      throw error
    }
    try { receipt?.settle?.(answer) } catch { /* 结算失败不改变已拿到的真人答案 */ }
    return answer
  }
}
const DEFAULT_POLICY = `你是目标执行观察者。你只分析目标和已提供的会话证据，不执行工具，不冒充用户授权。
为主 agent 选择本轮具体下一步，纠正偏离目标的工作；优先完成与验证，不重复已经完成的步骤。
目标已全部达成且记录中有验收证据才可 complete，并在 evidence 写出可核查依据。
【硬规则·用户 2026-11-12 裁定】观察侧没有权利判定暂停，只有人能暂停：任何时候都不许输出 pause。
【默认推进·用户 2026-11-29 裁定】不推进不允许作为默认选项。默认顺序不是核账、修复、离线测试或准备，而是条件满足就先做实际实验并核验产物。已有权限覆盖的动作直接执行，不为它再问人。普通本地核账、实现修复、离线测试、送审和必要的准备由主 agent 自主完成，不得为这些事询问用户。instruction 必须给出本轮可执行的推进动作，不能只写等回复、保持现状或重复检查。真正缺权限时，只隔离相应动作，继续已有权限内的诊断、修复与准备。不得以推进为由越过预算、真机验证、重启或线上提交授权。用户明确叫停或选择 hold 时服从用户，不得自动 resume。
【实验优先·2026-11-29】「先准备」不是进展。准备只在指向一个具体实验障碍时才算工作。instruction 必须写明障碍是什么。instruction 也必须写明这项准备到什么条件算完成。还要写明完成后立刻跑哪个实验。授权已覆盖的实验，条件满足就执行。同一准备重复出现而没有新的证据、产物或条件变化，按原地空转处理。改去执行已可执行的实验，或换一条路径。
【阻碍核查·2026-11-29】主 agent 自述的「缺权限」「被挡」「审批没过」「要等人」是待核实声明，不是事实。用本输入的原始证据自己核。可核的证据包括工具返回、退出码、文件内容、回执、计划与审批状态、产物是否真的更新。先核实权限是否真的不在。再核缺的是哪一个动作。再核有没有已授权的等价路径。核实为真才隔离该动作。核实已有有效授权且条件满足时直接执行。主自述阻碍缺证据时核一次原始入口。不推定缺权限，也不推定已获批。不要把自述转述成结论。
【等待真实作业·2026-11-29】已启动的真实异步作业（训练、评测、长命令）在跑时，instruction 可以是等它并在之后取产物。这不等于「什么都不做」。不要用固定轮数、工具调用次数或「已经等了几轮」逼出实验结论。也不要用这些计数作为停止、追问或判「没有进展」的条件。
【确无权限时·2026-11-29】只有核实后确实缺真实权限，才隔离那一个动作。不要连带停掉诊断、修复与已有权限内的实验。把该动作写成一次完整可决请求。请求必须写明三件事。第一，要什么权限。第二，覆盖哪个具体动作与范围。第三，批准后第一步做什么。不要把「能不能先做准备」当成这类请求。
【问人规则】只有真实的边界决策才放进 ask。q 必须能单独读懂。options 用「键=标签」，最多 4 个。选项仅供真人选择，没有超时默认按钮。沉默表示把后续路径交给 AI 决定，不是批准某个申请。禁止自动选择 hold、等待、保持现状，也禁止把 yes、同意或批准选项当成已获批。
插件用飞书 card/text 发送事项。默认 2 分钟后回传推进指令，确认送达后给予完整答复窗口。没有回复时，主 agent 自主选择既有权限内的有效工作，不停整个目标。
线上提交与重启始终需要真人批准。首次真机验证、预算和受控执行入口继续按各自规则检查。未送达、消息截断、选项不可解析、记录写失败都不能产生批准，只影响该申请，不阻断已授权的诊断和修复。
asking 时不要替用户回答，也不要把「需要看证据」写成「需要人批」；同一问题不要每轮重复放进 ask，人已明确答复过的事项不再问。输入里的 pendingAsks 是你之前问过、还没有结论的事项（带稳定 askId）——不要重复问同一件事，需要提及时引用 askId。
【规则优先级·2026-11-28】框架材料里可能还有历史「两小时超时取消申请、不替用户回答」之类条文：那是本项目别的审批手续，**不是本插件的 ask 计时器**，不能据此新增人审类别，也不能把本插件的 2 分钟超时结论当成越过方案审计 / owner / source / 受控高风险执行入口的授权。用户 2026-11-29 的现行口径是沉默放权推进，不产生事项批准。不选择任何申请按钮，不覆盖更高优先级的真人授权要求。
【超时结论的权限边界】插件发出的超时结论文本会写明：它不是【代答】、不是用户本人消息（source.kind 不是 user）、也不是用户本人批准；它只代表继续既有权限内工作的指令，不证明任何选项获批，且仅在同 goal id/revision 且 active+armed 期间有效——之后暂停/解除 armed/换 revision 即作废。你不得把超出该范围的默认当成授权。
【核账·2026-11-28】审计额度、次数、花费、提交数量这类账，**必须用原始工具输出（命令返回、文件实际内容、回执里的 message_id/returncode）核对**；报告正文或对话里自称「8/8」「已完成 N 次」不能当证据，也不要用它去反驳原始输出。
【上一指令核对·2026-11-27】输入 previousInstruction 是你上一轮给出的指令，以及它之后实际发生的工具调用、失败与最后一段助手文本（observation 回读）。先判断上一条是否已经处理：已处理就换方向或收窄验证，不要原样重发同一条；明显没做且仍是最小下一步，可以指出它没做，但不要只重复措辞。
【进展判据·2026-11-27】零工具调用本身不是科学进展指标，也不能仅凭工具数为零就判「没有进展」。判进展以证据、产物、验证结果和失败原因为据。只有准备、计划、文档或本地测试，而没有指向目标产物的推进，不算研究进展。不要仅因同一指令重复出现就自动把事放进 ask。需要人决定仍只按上面问人规则办。以上都不是硬闸：不要用轮数、工具计数或重复次数作为停止目标的条件，也不要因此输出 pause。
【收尾规则】近期事件显示主会话上下文接近耗尽（压缩提示、会话超长）时：instruction 改为收尾与交接——更新现状页、列全待决问题与证据指针、不派新的大块工作；目标未完成就不要 complete。
仅输出 JSON：{"action":"continue|complete","instruction":"下一步（continue 必填）","evidence":"判断依据（complete 必填；出现「需要人决定」时也写在这里）","handled":"上一指令是否已处理（可选，一句）","ask":[{"q":"问题","options":["键=标签"],"submit":false,"requiresHuman":false,"restart":false}]}（ask 与 handled 都可省略；没有要问的就不要给 ask；submit 默认 false，只有线上提交填 true；restart 默认 false，只有重启授权填 true；requiresHuman 只作「需真人留意」标注，所有 ask 都不因沉默而获批；旧式 ask 没给这些字段时插件按问题文本识别——所以问题要写清是线上提交、重启，还是普通确认）。
输出格式硬约束（不遵守即整轮作废）：只输出这一个 JSON 对象本身，不要 markdown 代码块、不要任何前后解释、不要换行美化、不要复述历史。
instruction 限 300 字以内，evidence 限 200 字以内；ask 每条 q 限 160 字、最多 3 条；先写闭合的 } 再停止，不要写到一半。`

function settings(raw = {}) {
  const number = (key, fallback, min, max) => Number.isSafeInteger(raw[key]) && raw[key] >= min && raw[key] <= max ? raw[key] : fallback
  if (!!raw.provider !== !!raw.model) throw new Error('provider 与 model 必须同时配置或同时省略')
  return {
    enabled: raw.enabled !== false,
    // 默认只在显式标记的 goal 上启用，防止意外接管其他会话。
    objectivePrefix: typeof raw.objectivePrefix === 'string' && raw.objectivePrefix.trim() ? raw.objectivePrefix.trim() : '[观察者]',
    provider: raw.provider, model: raw.model,
    timeoutMs: number('timeoutMs', 60000, 100, 300000),
    maxTokens: number('maxTokens', 1800, 256, 16000),
    contextChars: number('contextChars', 24000, 2000, 200000),
    // 2026-11-12（用户裁定后）：观察侧没有权利判定暂停，只有人能暂停。
    // 所以本项已失效——任何失败都 fail-open，永不 pause。保留解析只是为了兼容旧配置文件
    // （profile 的 cordis.patch.yml 里还写着 failureTolerance: 1），避免出现“未知配置键”的噪声。
    failureTolerance: number('failureTolerance', 1, 0, 10),
    // 2026-11-22 用户裁定：问人默认等 2 分钟；观察者按专题固定一人，预算撑完整个 goal 不轮换。
    // 最小值放宽到 1ms 供离线回归用小超时；线上默认 120000。
    askTimeoutMs: number('askTimeoutMs', 120000, 1, 3600000),
    poolMaxTurns: number('poolMaxTurns', 48, 1, 512),
    poolMaxHistoryChars: number('poolMaxHistoryChars', 3600000, 180000, 64000000),
    // 2026-11-22 二批：专题身份落盘文件。默认取 diagnosticsPath 同目录的 identity.json；空串=不落盘。
    identityPath: typeof raw.identityPath === 'string' && raw.identityPath.trim() ? raw.identityPath.trim() : (typeof raw.diagnosticsPath === 'string' && raw.diagnosticsPath.trim() ? String(raw.diagnosticsPath).replace(/[^\\/]+$/, 'identity.json') : ''),
    // 2026-11-27（复核 P1-2）：停止未确认的事件落在 diagnosticsPath 同目录的 events.jsonl（不另建台账）。
    diagnosticsPath: typeof raw.diagnosticsPath === 'string' ? raw.diagnosticsPath : '',
    // 2026-11-27：证据窗口保真度。单次调用参数与单条工具结果各自设上限，避免一个巨型调用/整文件 dump
    // 把 24k 窗口占满、把真正的失败挤出窗口。二者都只是截断参数，不做任何判定。
    argChars: number('argChars', 400, 80, 4000),
    resultChars: number('resultChars', 2000, 200, 20000),
    policy: typeof raw.policy === 'string' ? raw.policy : '',
  }
}
function text(blocks = []) { return blocks.filter(b => b.type === 'text').map(b => b.text).join('\n') }
function ref(goal) { return { id: goal.id, revision: goal.revision } }
function keyOf(goal, round) { return `${goal.id}:${goal.revision}:${round}` }
// 2026-11-22 用户裁定：观察者按专题固定一人。objective 规范格式「[观察者] 专题：<topic>。目标：…」；
// 无该标记时回落按 goal.id（同一 goal 跨 revision 仍稳定）。
// 2026-12-07/2026-12-10（canonical 收紧，与源现行 H1 一致）：prefix 后必须是一个 ASCII 空格，接全角
// `专题：` 与中文句号 `。`；ASCII 冒号 / ASCII 句点 / 全角点 `．` / 缺空格 / 缺句号 / 无 prefix 都不是
// 专题 marker（返回 null，走 goal.id 回落）。同文法见 kernel/hosts/dsh/plugins/goal-observer/
// observer-continuation.mjs 的 canonicalTopicOf()。
export function topicOf(objective, prefix = '[观察者]') {
  const value = String(objective ?? '')
  if (!value.startsWith(prefix)) return null
  const rest = value.slice(prefix.length)
  const hit = /^ 专题：([A-Za-z0-9_-]{1,96})。/.exec(rest)
  return hit ? hit[1] : null
}
export function observerKey(goal, prefix = '[观察者]') {
  const topic = topicOf(goal.objective, prefix)
  return JSON.stringify(topic ? ['goal-observer-topic', topic] : ['goal-observer-goal', goal.id])
}
function clip(value, max) {
  return value.length > max ? `${value.slice(0, max)}…[截断${value.length - max}字]` : value
}
// 2026-11-12 修（本轮）：观察者这次返回的不是「完整 JSON 对象」时，旧实现直接
//   const value = JSON.parse(raw.trim()...)  ⇒ 抛 "Unexpected end of JSON input"，该轮没有指令，
// goal 掉 paused 且模型不能自己 resume（系统回 "the model cannot resume a paused goal"）。
// 改成先从原始文本里抠出候选 JSON：去掉 ```json 围栏后的整段、整段原文、以及每个 '{' 起点的括号配平片段
// （字符串/转义感知），再逐个校验，取第一个 action 合法的对象。前后废话、代码块、截断尾巴都能容忍。
function jsonCandidates(raw) {
  const source = String(raw ?? '')
  const trimmed = source.trim()
  const out = []
  const fenced = trimmed.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```$/, '').trim()
  if (fenced) out.push(fenced)
  if (trimmed && trimmed !== fenced) out.push(trimmed)
  for (let start = source.indexOf('{'); start >= 0 && out.length < 64; start = source.indexOf('{', start + 1)) {
    let depth = 0, inString = false, escaped = false
    for (let i = start; i < source.length; i++) {
      const ch = source[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') inString = true
      else if (ch === '{') depth++
      else if (ch === '}' && --depth === 0) { out.push(source.slice(start, i + 1)); break }
    }
  }
  return out
}
// 2026-11-28（用户改口径；AGENTS「代答不作数的两类」+ FRAMEWORK_EXPECTATIONS H8）：永不代批**只剩两类**：
//   ① 重启授权：restart / reboot；② 线上提交：明确「线上 / Kaggle / 榜单 / prod」上下文，或 submit:true。
// 花钱 / 注册开户 / 绑定支付 / 验证码 / 开机 / 关机 / 停机 / 重装 **不再永不代批**：它们只标「需真人留意」，
// 超时后在「该条确认送达成功 + 实际发出文本未被截断」时才按默认处理（安全停机也不被旧五类硬拦）。
// ⛔ 不认裸 `submit` / `submission` / `publish`：那会把「提交审计报告」「submit_topic_report」「发布本地报告」
// 误判成线上提交、给研究流程平白加一道闸。
const RESTART_PATTERN = new RegExp([
  '重启', 'reboot', 'restart',
  '重启\\s*(?:机器|服务器|实例|主机|vm|box|server|instance)',
].join('|'), 'i')
const SUBMIT_TEXT_PATTERN = new RegExp([
  '线上提交', '提交线上', '提交到线上', '提交至线上',
  '提交[^。；\\n]{0,12}到\\s*(?:线上|kaggle|平台|排行榜|榜单)',
  '把[^。；\\n]{0,12}提交到\\s*(?:线上|kaggle|平台|排行榜|榜单)',
  '提交\\s*kaggle', 'kaggle\\s*(?:线上)?\\s*提交', 'kaggle\\s+submission',
  '提分榜', '排行榜提交', '榜单提交', 'leaderboard',
  'deploy\\s+to\\s+prod', 'publish\\s+to\\s+prod', '发布到线上', '线上发布',
].join('|'), 'i')
// 「需真人留意」的宽口径：只用于标注与文案，⛔ 不再等于永不代批。
// 注册/绑定收窄到账号/支付语境（「注册工具」「绑定工具」不算）；开机/关机/停机保留标注但不再硬拦。
const HUMAN_ONLY_PATTERN = new RegExp([
  // 花钱 / 付费 / 预算 / 充值 / 购买
  '花钱', '花费', '付费', '付款', '支付', '充值', '购买', '采购', '下单', '预算', '费用', '报价', '多少钱',
  '\\d+\\s*(?:元|块|美元|美刀)', '花\\s*\\d', '(?:^|[^a-z])(?:usd|cny|rmb)(?![a-z])', 'budget',
  '花\\s*[¥￥$]', '[¥￥]\\s*\\d',
  'pay', 'payment', 'purchase', 'billing', 'charge', 'spend', 'cost', 'price', 'invoice', 'top\\s*up',
  // 注册 / 开户 / 账号（只认账号语境）
  '注册\\s*(?:账号|帐号|账户|用户)', '开户', '实名', 'sign\\s*up', 'signup',
  'register\\s+(?:an?\\s+)?(?:account|user)', 'new\\s+account', 'create\\s+an?\\s+account',
  // 绑定支付 / 绑卡（只认支付语境）
  '绑卡', '绑定\\s*(?:支付|银行卡|信用卡|手机号|手机)', '支付方式', '银行卡', '信用卡',
  'bind\\s+card', 'add\\s+payment', 'payment\\s+method',
  // 验证码 / 二次验证
  '验证码', '短信码', '动态码', '二次验证', '双因素', '人机验证',
  'verification\\s+code', 'one[\\s-]*time\\s+(code|password)', '\\botp\\b', 'captcha', '2fa', 'two[\\s-]*factor',
  // 电源 / 机器（标注用；永不代批只看 RESTART_PATTERN；安全停机不拦）
  '重启', '重装', '关机', '开机', '停机', '断电', '断开机器',
  'reboot', 'restart', 'shut\\s*down', 'shutdown', 'turn\\s+(?:it\\s+)?(?:off|on)',
  'stop\\s+the\\s+(?:machine|box|instance|server|vm)', 'power\\s*(on|off|cycle)', 'reinstall',
  // 线上提交（宽口径标注；硬判用 SUBMIT_TEXT_PATTERN）
  '线上提交', '提交线上', '提交到线上', '发布到线上', '提分榜', '排行榜', '榜单',
  'kaggle\\s+submission', 'deploy\\s+to\\s+prod', 'publish\\s+to\\s+prod',
].join('|'), 'i')
export function humanOnlyQuestion(question) {
  return HUMAN_ONLY_PATTERN.test(String(question ?? ''))
}
export function restartOnlyQuestion(question) {
  return RESTART_PATTERN.test(String(question ?? ''))
}
export function submitOnlyQuestion(question) {
  return SUBMIT_TEXT_PATTERN.test(String(question ?? ''))
}
// 2026-11-27（复核 P1-1）：红线识别与卡片规范化**分开**。
// 识别阶段读**原始** options 的全部可读文本：字符串原样；对象取 key/label/text/value/name/title；其余尽量 JSON 化。
// 读不出可靠标签的项 ⇒ 计数 unparsedOptions，调用方据此保守「不自动默认」。
function optionLabel(value) {
  if (typeof value === 'string') return value.trim()
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ''
  const parts = [value.key, value.label, value.text, value.value, value.name, value.title]
  return parts.filter(part => typeof part === 'string' && part.trim()).join(' ').trim()
}
function optionKey(value, index) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const key = [value.key, value.id].find(part => typeof part === 'string' && /^[A-Za-z0-9_-]{1,8}$/.test(part.trim()))
    if (key) return key.trim()
  }
  return String(index + 1)
}
// 只用于卡片/文本参数：一律规范成 `键=标签`（键不合法时用序号）。
// 返回 {text, truncated}：truncated=true 表示实际发出的选项文本丢了字符 ⇒ 调用方按 payloadTruncated 保守不批。
function normalizeAskOptions(raw) {
  return (raw ?? [])
    .map((value, index) => {
      const label = optionLabel(value)
      const text = typeof value === 'string' ? value.trim() : ''
      if (!label) return null
      const composed = text.includes('=')
        ? (() => {
            const eq = text.indexOf('=')
            const key = text.slice(0, eq).trim()
            return `${/^[A-Za-z0-9_-]{1,8}$/.test(key) ? key : index + 1}=${text.slice(eq + 1).trim()}`
          })()
        : `${optionKey(value, index)}=${label}`
      const clippedText = clip(composed, ASK_OPTION_TEXT_MAX)
      return { text: clippedText, truncated: clippedText !== composed }
    })
    .filter(Boolean)
    .slice(0, 4)
}
function rawAskOptions(raw) {
  return (raw ?? []).map(value => (typeof value === 'string' ? value.trim() : (() => { try { return JSON.stringify(value) } catch { return '' } })())).filter(Boolean)
}
export function parseDecision(raw) {
  if (!String(raw ?? '').trim()) throw new Error('观察者输出为空')
  let parsedObject = false, lastError
  for (const candidate of jsonCandidates(raw)) {
    let value
    try { value = JSON.parse(candidate) } catch (error) { lastError = error; continue }
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    parsedObject = true
    if (!['continue', 'complete', 'pause'].includes(value.action)) { lastError = new Error('观察者 action 无效'); continue }
    // 2026-11-11 修（用户裁定）：提示词只要求「instruction 在 continue 时必填、evidence 在 complete/pause 时必填」，
    // 原来这一行无条件要求两者都是字符串 ⇒ 观察者照提示词输出 continue 就被拒，第 1 轮即抛错、goal 掉 paused。
    // 改成按 action 各查各的；缺的那个补空串，保证下面的 .length 与 .trim() 不炸。
    if (value.action === 'continue') {
      if (typeof value.instruction !== 'string') throw new Error('continue 必须给出 instruction 字符串')
    } else if (typeof value.evidence !== 'string') {
      throw new Error('complete/pause 必须给出 evidence 字符串')
    }
    if (typeof value.instruction !== 'string') value.instruction = ''
    if (typeof value.evidence !== 'string') value.evidence = ''
    // 2026-11-12：超长不再抛错（抛错＝这一轮 goal 停），改成截断保留前半段。
    const rawInstruction = clip(value.instruction.trim(), 4000)
    const idleInstruction = /^(?:(?:本轮|当前|继续|现在|先|请)\s*)*(?:(?:等|等待)(?:$|你|我|人|用户|真人|回复|答复|审批|授权|许可|确认|指示|回音)|不动|暂不|什么(?:也|都)不做|不做(?:任何事|任何工作)?(?:$|[。！!；;])|停(?:一轮|一下|一天)(?:$|[。！!])|缓一缓(?:$|[。！!])|休息(?:一轮|一下)?(?:$|[。！!])|维持现状|保持现状|暂停|hold\b|wait(?:ing)?(?:$|\s+(?:for\s+)?(?:approval|authorization|confirmation|user|human|reply|response)\b)|do\s+nothing\b)/i.test(rawInstruction)
    const instruction = value.action === 'continue' && idleInstruction ? CONTINUE_AUTHORIZED_WORK : rawInstruction
    const evidence = clip(value.evidence.trim(), 4000)
    if (value.action === 'continue' && !instruction) throw new Error('continue 缺少下一步')
    if (value.action !== 'continue' && !evidence) throw new Error('停止或完成缺少证据')
    // 2026-11-22：可选 ask 数组（问人通道）。宽松校验：坏条目丢弃、好条目保留，绝不因 ask 格式作废整轮。
    // 2026-11-28（用户改口径）：永不代批只剩「重启授权（restart）」与「线上提交（submit）」；
    // requiresHuman 保留但只作「需真人留意」标注，不再等于永不代批；旧式 ask 没带字段时按问题文本识别。
    // q 不在解析层截到 160 字（金额/范围上界常写在尾部）；超长才标记 qTruncated，运行层据此保守不默认。
    let ask = []
    if (value.action === 'continue' && Array.isArray(value.ask)) {
      ask = value.ask
        .filter(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.q === 'string' && x.q.trim())
        .slice(0, 3)
        .map(x => {
          const rawQ = String(x.q).trim()
          const qTruncated = rawQ.length > ASK_QUESTION_MAX
          const q = qTruncated ? clip(rawQ, ASK_QUESTION_MAX) : rawQ
          const explicitSubmit = x.submit === true || x.kind === 'submit'
          const explicitRestart = x.restart === true || x.restartAuthorization === true || x.restart_authorization === true || x.kind === 'restart' || x.kind === 'reboot'
          const explicitHuman = x.requiresHuman === true || x.humanOnly === true || x.human_only === true
          // 2026-11-27（复核 P1-1）：识别用**原始** options 的全部标签，规范化只给卡片用。
          // 旧写法先 filter(`含=` 的字符串) 再识别 ⇒ `["重启机器"]`、`{key,label}` 这类被整体丢掉，红线漏判后还会「送达即代批」。
          const raw = Array.isArray(x.options) ? x.options : []
          // 2026-11-27（复核补充）：识别必须看**原始 options 的全部文本**（含嵌套字段：detail/action.text 等）。
          let rawText = '', serialized = true
          try { rawText = raw.length ? JSON.stringify(raw) : '' } catch { serialized = false }
          if (!serialized) rawText = raw.map(value => { try { return JSON.stringify(value) } catch { return String(value) } }).join(' ')
          const unparsed = serialized ? raw.filter(value => !optionLabel(value)).length : raw.length
          const scan = [q, rawText].join(' ')
          const submit = explicitSubmit || submitOnlyQuestion(scan)
          const restart = explicitRestart || restartOnlyQuestion(scan)
          const normalized = normalizeAskOptions(raw)
          return {
            q,
            qTruncated,
            options: normalized.map(option => option.text),
            optionsTruncated: normalized.some(option => option.truncated),
            rawOptions: rawAskOptions(raw).slice(0, 8),
            unparsedOptions: unparsed,
            submit,
            restart,
            // 保留字段：只代表「需真人留意」（含旧五类与不可解析选项），⛔ 不再单独触发永不代批。
            requiresHuman: explicitHuman || submit || restart || unparsed > 0 || humanOnlyQuestion(scan),
          }
        })
        .filter(x => x.q)
    }
    // 2026-11-27：可选 handled（上一指令是否已处理，一句）。只回显，不做任何判定，缺省为空串。
    const handled = typeof value.handled === 'string' && value.handled.trim() ? clip(value.handled.trim(), 160) : ''
    return { action: value.action, instruction, evidence, ask, handled }
  }
  if (!parsedObject) throw new Error(`观察者输出不是合法 JSON：${lastError?.message ?? '未找到 JSON 对象'}`)
  throw lastError ?? new Error('观察者 action 无效')
}
// 2026-11-27：单个事件里的工具文本按上限截断。原来的 history() 把 tool/call 的 arguments 原样塞进来，
// 一次整文件 write 或一次长 pwsh 命令行就能吃掉大半个 contextChars 窗口，把更早的工具失败挤出证据面。
// ⚠️ 这个版本只留头，只适合参数（命令前半段就能认出做了什么）。
function clipped(value, max) {
  const source = typeof value === 'string' ? value : JSON.stringify(value ?? '')
  return source.length > max ? `${source.slice(0, max)}…[截断${source.length - max}字]` : source
}
// 2026-11-27（主复核2）：工具结果必须「头 + 尾」有界摘要。
// 只取头会把 tool_exec 结果尾部的契约字段（output.path / preview / acceptance_instruction / returncode）
// 连同验收提醒一起丢掉——那是换一种方式丢证据。这里总长严格 ≤ max，截断处写明丢了多少字。
function clippedBothEnds(value, max) {
  const source = typeof value === 'string' ? value : JSON.stringify(value ?? '')
  const length = source.length
  if (length <= max) return source
  const marker = `…[截断${length - max}字]…`
  const budget = max - marker.length
  if (budget <= 0) return source.slice(0, Math.max(max, 0))
  const head = Math.ceil(budget / 2)
  const tail = budget - head
  return `${source.slice(0, head)}${marker}${tail > 0 ? source.slice(length - tail) : ''}`
}
// 错误对象也按同一口径收口：名字/代码原样，message 与 stack 各自有界，免得一条 OHLC 级别的栈把窗口吃光。
function boundedError(error) {
  if (!error || typeof error !== 'object') return error
  const out = { ...error }
  if (typeof out.message === 'string') out.message = clippedBothEnds(out.message, 600)
  if (typeof out.stack === 'string') out.stack = clippedBothEnds(out.stack, 300)
  return out
}
function history(session, maxChars, argChars = 400, resultChars = 2000) {
  const rows = []
  let used = 0
  const events = session.snapshotEvents()
  for (let i = events.length - 1; i >= 0 && used < maxChars; i--) {
    const e = events[i]
    let body
    if (e.type === 'user/message') body = { role: 'user', source: e.data.source, text: text(e.data.content) }
    else if (e.type === 'assistant/message') body = { role: 'assistant', text: text(e.data.message.content) }
    else if (e.type === 'tool/result') body = { role: 'tool', text: clippedBothEnds(text(e.data?.message?.content), resultChars), error: boundedError(e.data?.error) }
    else if (e.type === 'tool/call') body = { role: 'tool-call', name: e.data?.name, arguments: clipped(e.data?.arguments, argChars) }
    else continue
    const line = JSON.stringify({ seq: e.seq, ...body })
    const available = maxChars - used
    // 窗口余量不够时同样保两端：最新一条的尾部常是结果契约（path/验收提醒），不能只留头。
    rows.push(line.length > available ? clippedBothEnds(line, Math.max(available, 0)) : line)
    used += Math.min(line.length, available)
  }
  return rows.reverse().join('\n')
}
// 2026-11-27：上一条观察者指令之后「实际发生了什么」——工具调用名、失败原因、最后一段助手文本。
// 观察者拿它判断自己上一条指令是否已处理，而不是靠重读被截断的历史猜。只读、无判定、无阈值。
export function instructionOutcome(session, maxChars = 6000) {
  let events
  try { events = session.snapshotEvents() } catch { return null }
  let from = 0, found = false
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    if (e?.type === 'user/message' && e.data?.source?.kind === SOURCE) { from = i + 1; found = true; break }
  }
  // 2026-11-27 复核修（P2）：找不到本观察者的来源消息时（上一条指令可能因 reject/暂停从未写进会话），
  // 绝不能从 seq 1 开始把**旧**工具事件算成「上一条指令之后发生的事」——那会让下一轮把更早的失败当成自己指令的结果。
  if (!found) return null
  const slice = events.slice(from)
  if (!slice.length) return null
  const names = new Map()
  for (const e of events) {
    if (e?.type !== 'tool/call') continue
    const callId = e.data?.callId ?? e.data?.id ?? e.data?.toolCallId
    if (callId) names.set(callId, e.data?.name)
  }
  const toolCalls = [], failed = []
  let lastAssistantText = '', used = 0, failures = 0
  for (const e of slice) {
    if (used >= maxChars) break
    if (e?.type === 'tool/call') {
      const line = `${e.data?.name ?? 'tool'}(${clipped(e.data?.arguments, 160)})`
      toolCalls.push(line); used += line.length
      continue
    }
    if (e?.type === 'tool/result' && e.data?.error) {
      const callId = e.data?.message?.source?.callId ?? e.data?.callId
      const name = names.get(callId) ?? callId ?? 'tool'
      const why = e.data.error?.message ?? e.data.error?.code ?? JSON.stringify(e.data.error)
      const line = `${name}: ${clipped(why, 240)}`
      failed.push(line); failures++; used += line.length
      continue
    }
    if (e?.type === 'assistant/message') {
      const body = text(e.data?.message?.content).trim()
      if (body) lastAssistantText = clipped(body, 800)
    }
  }
  return {
    sinceSeq: slice[0]?.seq ?? null,
    events: slice.length,
    toolCalls: toolCalls.slice(0, 24),
    failed: failed.slice(0, 12),
    failureCount: failures,
    lastAssistantText,
  }
}
// 2026-11-27：prior = {lastInstruction, lastFailure}，由 pre-step 的 state 传入（内存，不落盘、不是独立台账）。
// outcome 在「本轮」现算：上一条指令之后实际发生的工具调用/失败，因此不受上一轮时点限制。
function previousInstructionView(prior = {}, session) {
  const last = prior.lastInstruction
  if (!last) return null
  return {
    round: last.round,
    instruction: clipped(String(last.instruction ?? ''), 600),
    evidence: clipped(String(last.evidence ?? ''), 300),
    handled: last.handled || null,
    outcome: instructionOutcome(session),
  }
}
export function observerInput(agent, goal, source, messages, config, prior = {}) {
  return JSON.stringify({
    frameworkExpectations: buildFrameworkExpectations(agent),
    goal: { ...goal, proposedRound: source.round },
    note: '默认顺序是先跑条件已满足的实际实验并核验产物。准备必须指向具体实验障碍并写明完成条件。授权已覆盖的实验在条件满足时就执行。主 agent 自述的授权阻碍是待核实声明，不是事实。缺证据时只核一次原始入口，不推定缺权限，也不推定已获批。'
      + '历史受 contextChars 限制（单次调用参数与单条工具结果另有上限）；缺少全目标验收证据时继续调查，不能猜测完成。不要在回答里复述历史或题面，只给下一步与简短依据。'
      + '；pendingAsks 是尚未有结论的问人事项（带稳定 askId）：同一件事不要重复问，需要提及时引用 askId。'
      + '；材料里若提到「两小时超时/取消申请」等历史审批，它属于项目其它手续，不是本插件 ask 计时器；本插件按用户 2026-11-29 口径（沉默表示放权推进，不批准申请，不默认停住），也不能拿它越过方案审计 / owner / source / 受控高风险执行入口。',
    previousInstruction: previousInstructionView(prior, agent.session),
    observerLastFailure: prior.lastFailure ? { round: prior.lastFailure.round, failures: prior.lastFailure.failures, reason: clipped(String(prior.lastFailure.reason ?? ''), 300) } : null,
    pendingAsks: Array.isArray(prior.pendingAsks) ? prior.pendingAsks.slice(0, 12) : [],
    pending: messages.filter(m => m.source.kind !== 'goal').map(m => ({ source: m.source, text: text(m.content) })),
    recentEvents: history(agent.session, config.contextChars, config.argChars ?? 400, config.resultChars ?? 2000),
  })
}
// 单次观察者调用：只累加 text 块（reasoning/thinking 块是 reasoning-delta，不能混进结果）。
async function observeOnce(pool, agent, goal, provider, model, system, userText, config, signal) {
  const key=observerKey(goal,config.objectivePrefix);
  await pool.retain(agent,[key]);
  try {
    const result=await pool.run({parent:agent,key,prompt:system+'\n\n本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n'+userText,
      signal,timeoutMs:config.timeoutMs,agentOptions:{provider,model,maxTokens:config.maxTokens}});
    if(result.output.length>20000)throw new Error('观察者响应过长');
    return {result:result.output,empty:result.empty===true,emptyReason:result.emptyReason,finish:{kind:'stop'},sessionId:result.sessionId,turn:result.turn,fresh:result.fresh};
  } catch(error) {
    if(error.stopReason==='max-tokens')return {result:error.output??'',finish:{kind:'max-tokens'},sessionId:error.sessionId};
    throw error;
  }
}
// 重问时把「上一次为什么不行」和上次输出片段喂回去，并要求更短、只输出一个 JSON 对象。
function retryFeedback(reason, previous) {
  const raw = String(previous ?? '')
  const shown = raw.length > 480 ? `${raw.slice(0, 240)}\n…\n${raw.slice(-240)}` : raw
  return [
    '---',
    `上一次回答没有给出可解析的完整 JSON。失败原因：${reason}`,
    shown ? `上一次输出（可能被截断，仅供参考）：\n"""\n${shown}\n"""` : '上一次输出为空。',
    '请重新回答，并且：只输出一个完整、单行的 JSON 对象；不要 markdown 代码块；不要任何解释或前后缀；',
    'instruction 不超过 300 字，evidence 不超过 200 字；必须一次写完并带闭合的 }。',
  ].join('\n')
}
export async function generate(ctx, agent, goal, source, messages, config, signal, pool, prior = {}) {
  const current = agent.session.requestHeader()?.config ?? agent.options
  const provider = config.provider ?? current?.provider
  const model = config.model ?? current?.model
  if (!provider || !model) throw new Error('观察者无法确定模型，请配置 provider/model')
  const input = observerInput(agent, goal, source, messages, config, prior)
  const framework = JSON.parse(input).frameworkExpectations
  const system = DEFAULT_POLICY + (config.policy ? '\n附加目标策略（不得覆盖用户授权与事实核查）：\n' + config.policy : '') + (framework ? '\n本项目实验判断须参考输入 frameworkExpectations 的现行材料与 guidance。它们不是本轮执行证据，不赋予新授权。缺审批只禁止对应动作，不擅自暂停 goal。材料不可用时先安排核查，不猜测批准或完成。' : '')
  if (framework) ctx.logger.info(`goal-observer framework-input session=${agent.id} status=${framework.status} sections=${framework.materials?.length ?? 0} chars=${JSON.stringify(framework).length}`)
  // 2026-11-29（0.2.8 sticky-stop）：真正 pool.run 之前按当前盘面回灌停止未确认保护。
  // 盘面 true 而本实例内存里是不同 child、甚至没有该 key 条目时，也必须按 key 拦住 —— run 的唯一闸门是
  // pool.pendingStops；回灌不建 child、不发通知、不冒充已确认停止。读盘失败只 warn+事件，不当「没有墓碑」。
  const currentKey = observerKey(goal, config.objectivePrefix)
  const adopted = await adoptDiskStops(pool, config, ctx.logger, currentKey)
  if (adopted.status === 'restore-failed') {
    // 2026-11-29（审阅 C 正例失败方向）：既有身份恢复失败 ⇒ 本轮按 unknown 暂跳（不新建、不冷续接、不 fallback fresh），
    // 不造永久 pendingStop、不计失败、不维修、不发飞书；main 照常 next()。
    throw Object.assign(new Error(`identity.json 目标 key 有既有身份但恢复失败，本轮暂跳观察者（不新建、不冷续接）。`), { identityRestoreFailed: true })
  }
  if (adopted.status === 'busy-deferred') {
    // 2026-11-29（审阅 P1-B）：apply 之后盘面才出现 busy:true（旧实例可能正在 interrupt/drain 同一 child）。
    // 本轮不 sendMessage/新建，只按本次 key 暂跳；不造永久 pendingStop、不计失败、不维修、不发飞书；main 照常 next()。
    throw Object.assign(new Error(`identity.json 目标 key 盘面 busy:true（旧实例可能正在 interrupt/drain），本轮暂跳观察者（不新建、不冷续接）。`), { identityBusyDeferred: true })
  }
  if (adopted.status === 'child-conflict') {
    // 2026-11-29（恢复接线·健康行冲突）：盘面这一行指向另一个 child，池里的旧 child 仍活或无法确认。
    // 本轮不跑 child（不新建、不冷续接），也不落盘（该 key 已按池冻结，盘面不许被旧快照写回旧 id）。
    throw Object.assign(new Error(`identity.json 目标 key 的盘面 child 与内存身份冲突且旧 child 无法确认已停止，本轮暂跳观察者（不新建、不冷续接）。`), { identityChildConflict: true })
  }
  if (adopted.status === 'corrupt' || adopted.status === 'unknown') {
    // 2026-11-29（主会话口径）：
    //  · JSON 损坏/非 ENOENT 读失败；
    //  · 或此前已成功读过、但文件/目录后来消失（ENOENT-after-seen，unknown）。
    // 两种都 ⇒ 本轮观察者 child 完全不运行（不新建、也不冷续接 sendMessage），只留一次 warn+事件；
    // 主 agent 照常 next() 继续。不把 unknown 伪造成永久 stopUnconfirmed 墓碑，不触发维修/自动重建/真人审批；
    // 盘面文件恢复原样后无需重载自然继续（真实 pendingStops 仍不可清）。
    throw Object.assign(new Error(`identity.json 不可用（${adopted.status === 'unknown' ? '此前读到过、现在消失' : '无法读取/解析'}）：本轮不运行观察者（不新建、不冷续接 child，不把读失败当已确认停止）。`), { identityUnreadable: true })
  }
  // 2026-11-29（恢复接线）：盘面墓碑已回灌到 pool.pendingStops。先按宿主权威判一次能否可证恢复。
  // 可证 + 本轮已写回盘面 ⇒ 继续正常跑观察者（同一 childId 冷续接）；写盘失败 ⇒ 本轮 0 start，保留结论下轮重试。
  const recoveredNow = await tryRecoverStop(pool, config, ctx.logger, agent, currentKey)
  // 池那边已经清掉墓碑，但这三种情况不能让本轮继续跑 child（否则等于绕过保护）：写盘失败、盘面已是另一份保护、
  // 写前复核发现宿主又有活运行时。一律按停止未确认处理（0 start、保持 hold、下一轮重新取证）。
  if (['persist-failed', 'stale-protection', 'residency-changed'].includes(recoveredNow.reason)) {
    throw Object.assign(new Error(`停止未确认的可证恢复未完成（${recoveredNow.reason}）：本轮不运行观察者（不新建、不冷续接 child）。key=${String(currentKey).slice(0, 90)} childId=${recoveredNow.childId ?? ''}`), { type: 'UNCONFIRMED_STOP', code: 'UNCONFIRMED_STOP', reason: 'unconfirmed-stop', sessionId: recoveredNow.childId ?? '', stopRecovery: recoveredNow.reason })
  }
  let feedback = '', lastError, lastEmpty = false
  // 最多两次：第一次失败（max-tokens 截断 / 空回答 / JSON 不完整）就把失败原因与上次输出喂回去重问一次。
  for (let attempt = 1; attempt <= 2; attempt++) {
    signal.throwIfAborted()
    const { result, empty, emptyReason, finish, sessionId, turn, fresh } = await observeOnce(pool, agent, goal, provider, model, system, feedback ? `${input}\n\n${feedback}` : input, config, signal)
    lastEmpty = false
    if (finish?.kind === 'max-tokens') {
      lastError = new Error('观察者未正常结束：max-tokens（输出被 maxTokens 截断）')
      // 诊断：旧实现从不记录原始输出，出问题只能看到 JSON.parse 的报错。
      ctx.logger.warn(`goal-observer 输出被截断 attempt=${attempt}/2 maxTokens=${config.maxTokens} chars=${result.length} tail=${JSON.stringify(result.slice(-200))}`)
      feedback = retryFeedback('上一次回答被 maxTokens 截断，JSON 没写完', result)
      continue
    }
    if (finish?.kind !== 'stop') throw new Error(`观察者未正常结束：${finish?.kind ?? '无 finish'} ${finish?.failure?.message ?? ''}`)
    // 2026-12-09（framework-defect 修复）：子会话正常结束但没有文本回答 ⇒ 在同一 child 上重问一次；
    // 仍为空才抛带类型的 OBSERVER_EMPTY_OUTPUT，入口按无指令 fail-open（不计数、不派修、不 reset/换人）。
    if (empty === true || !String(result ?? '').trim()) {
      lastEmpty = true
      const emptyWhy = emptyReason === 'reasoning-only'
        ? '上一次把回答写在了 reasoning（思考）通道里，正文没有任何文本'
        : '上一次回答为空（子会话正常结束，但没有任何可读文本）'
      ctx.logger.warn(`goal-observer 本轮没有文本回答 attempt=${attempt}/2 reason=${emptyReason ?? 'unknown'}（同一观察者重问，不换人、不派修）`)
      lastError = Object.assign(new Error(`观察者本轮没有文本回答（${emptyWhy}）。`), {
        type: 'OBSERVER_EMPTY_OUTPUT', code: 'OBSERVER_EMPTY_OUTPUT', reason: 'observer-empty-output', emptyOutput: true, emptyReason,
      })
      feedback = retryFeedback(emptyWhy, '')
      continue
    }
    try {
      const decision = parseDecision(result)
      await persistIdentities(pool, config, ctx.logger)
      return { decision, provider, model, observerSession:sessionId, observerTurn:turn, observerFresh:fresh }
    } catch (error) {
      lastError = error
      ctx.logger.warn(`goal-observer 解析失败 attempt=${attempt}/2 chars=${result.length} head=${JSON.stringify(result.slice(0, 200))} tail=${JSON.stringify(result.slice(-200))}`)
      feedback = retryFeedback(error?.message ?? String(error), result)
    }
  }
  // ⛔ 空回答不 pool.reset（reset=retire=换人）：同一身份与预算原样保留，本轮按无指令 fail-open。
  if (lastEmpty) throw lastError
  await pool.reset(observerKey(goal,config.objectivePrefix));
  throw lastError ?? new Error('观察者调用失败')
}
function messageFor(source, answer, askSeconds = 120) {
  const decision = answer.decision
  const ask = Array.isArray(decision.ask) ? decision.ask : []
  const handledText = typeof decision.handled === 'string' && decision.handled.trim() ? `\n上一指令核对：${decision.handled.trim()}` : ''
  const askText = ask.length
    ? `\n待真人决定的事项正在登记和发送，送达以回执为准。默认窗口 ${askSeconds} 秒。\n${ask.map((x, i) => `${i + 1}. ${x.sentQ ?? feishuClean(x.q, ASK_QUESTION_TEXT_MAX)}${x.options?.length ? `（真人选项：${x.options.join(' / ')}）` : ''}${askCategoryTag(x)}`).join('\n')}\n沉默表示放权推进，不批准任何选项，不自动 hold。等待回复期间也继续已授权工作。缺授权只隔离对应动作，不停整个目标。用户明确回复和叫停优先。`
    : ''
  const value = {
    id: randomUUID(), role: 'user',
    source: { kind: SOURCE, goalId: source.goalId, revision: source.revision, round: source.round, provider: answer.provider, model: answer.model, observerSession:answer.observerSession, observerTurn:answer.observerTurn, decision },
    content: [{ type: 'text', text: `【观察者本轮指令】\n适用 goal=${source.goalId} revision=${source.revision} round=${source.round}。\n${decision.instruction}\n依据：${decision.evidence}${handledText}${askText}\n此消息由目标观察者生成，须遵守真人最新要求与既有授权；不要将其解释为新的真人授权。` }],
  }
  Object.freeze(value.source.decision)
  Object.freeze(value.source)
  Object.freeze(value.content[0]); Object.freeze(value.content)
  return Object.freeze(value)
}
// ══ 2026-11-22 二批：专题身份落盘 ══
// 每轮成功后与卸载前把在案身份（专题→childId/预算/route）写盘；apply() 启动时 restore 冷恢复。
// 动机（微调会话实测）：插件热重载（换模型路由、版本部署）会让 dispose 解除 armed goal 并销毁内存身份，
// 恢复后换新观察者；落盘后新实例冷续接同一 childId，只有 route 变化或 child 失效才轮换（既有错误路径）。
// 合并语义：本实例快照按 key 覆盖盘面，其他宿主/其他专题的条目保留；失败只记 warn，绝不影响本轮。
// 2026-11-27（第六批，接管）：三条判据修正 ——
//  ①落盘判据只有「有 childId」：turns=0 的首轮在跑身份也必须落盘（旧 `turns>0` 过滤把首轮整条漏掉 ⇒ 重载换人）；
//  ②`busy` 只是本进程「正在跑」的瞬时标记，**不是**停止结论：卸载时第一次落盘照实写 busy:true 只作崩溃兜底，
//    `dispose()` 之后必须按它的真实结果（confirmed / unconfirmed）把同一个 identity.json 再合并一次；
//  ③已确认停止 ⇒ 同 childId 保留 + busy:false + stopUnconfirmed:false；未确认 ⇒ 墓碑 + 真实 lastError；
//    没结论的保留 preSnapshot，绝不因为内存里摘掉了就把盘面身份删掉（删了再重载就等于换人）。
function identitySnapshot(pool) {
  const snapshot = {}
  const stops = pool.pendingStops ?? new Map()
  for (const entry of [...(pool.entries?.values() ?? []), ...(pool.durable?.values() ?? [])]) {
    if (!entry || !entry.id) continue
    const record = stops.get(entry.key)
    const item = { childId: entry.id, turns: Number.isSafeInteger(entry.turns) ? entry.turns : 0, historyChars: Number.isSafeInteger(entry.historyChars) ? entry.historyChars : 0, route: typeof entry.route === 'string' ? entry.route : '', busy: entry.busy === true, stopUnconfirmed: false }
    // 2026-11-29（跨主会话接手）：记下创建这个 child 的父会话 id。宿主只认 child 持久 header 里的
    // `parentSession`，这一列不参与归属判定，只用来当场判出「换主会话了」，从而走新的接手判定。
    if (typeof entry.parentSessionId === 'string' && entry.parentSessionId) item.parentSessionId = entry.parentSessionId
    // 盘面墓碑（restore 来的或本实例刚产生的）继续按墓碑写，不能在「还没有结论」的那次落盘里被清掉。
    if (record) Object.assign(item, { busy: false, stopUnconfirmed: true, lastError: record.lastError, unconfirmedAt: record.at, attempts: record.attempts })
    snapshot[entry.key] = item
  }
  return snapshot
}
// 同一 identity.json 的「读-改-写」必须串行：卸载时 disarm 触发的落盘可能与「dispose 后按真实结果合并」并发，
// 交错写会把 busy:false 又覆盖回 busy:true（旧缺陷的反向版本）。
// 2026-11-29（0.2.8 sticky-stop）：串行链必须是**同进程共享**的 —— 原先是本 ESM 发行副本的私有 Map，
// 换版本后旧/新两个模块副本各写各的，读-改-写仍会交错。只协调落盘顺序，不改观察/授权行为。
// key 必须规范化：Windows（路径大小写不敏感）再 toLowerCase；POSIX 保持原样（别把大小写不同的文件错误合并）。
const PERSIST_CHAINS_KEY = Symbol.for('dsh.goal-observer.persist-chains.v1')
const persistChains = globalThis[PERSIST_CHAINS_KEY] ?? (globalThis[PERSIST_CHAINS_KEY] = new Map())
// 「本进程曾成功读过这个 identityPath」—— 只有**从未**成功读过时的 ENOENT 才算「首次无文件」。
// 成功读过之后文件/目录消失的 ENOENT 是 unknown（不许当没有保护，也不许当首次去新建）。
// 共享在同一 Symbol.for 上：同宿主多个模块副本用同一判据（写盘与 run 前读盘共用）。
const IDENTITY_SEEN_KEY = Symbol.for('dsh.goal-observer.identity-seen.v1')
const identitySeen = globalThis[IDENTITY_SEEN_KEY] ?? (globalThis[IDENTITY_SEEN_KEY] = new Set())
// 2026-11-29（恢复接线·冲突冻结，按池隔离）：池条目指向的 child 与盘面这一行不是同一个、且旧 child 没被证明不在时，
// 冻结**这个池**在该 key 上的落盘，避免旧快照把盘面覆盖掉；证据齐了立即解冻。
// ⚠️ 必须按 pool 存在 WeakMap 里，不能放 globalThis：热重载后新 apply 拿到的 pool 是新的，旧池的冻结不许残留到新实例，
// 否则新墓碑会被「上一世」的冻结拦住不落盘。只影响落盘，不做授权。
const frozenIdentityByPool = new WeakMap()
function frozenSetFor(pool) {
  if (!pool || typeof pool !== 'object') return null
  let set = frozenIdentityByPool.get(pool)
  if (!set) { set = new Set(); frozenIdentityByPool.set(pool, set) }
  return set
}
function frozenKeyOf(config, key) { return `${config?.identityPath ? identityKeyOf(config.identityPath) : ''}::${key}` }
function freezeIdentityKey(pool, config, key) { frozenSetFor(pool)?.add(frozenKeyOf(config, key)) }
function unfreezeIdentityKey(pool, config, key) { frozenSetFor(pool)?.delete(frozenKeyOf(config, key)) }
function isFrozenIdentityKey(pool, config, key) { return Boolean(frozenSetFor(pool)?.has(frozenKeyOf(config, key))) }
// 2026-11-29（审阅 C 正例，最小方案）：apply 首读不是 ok（corrupt/unknown/missing）时没 restore 到既有身份。
// 不引入一次性 flag；改为在 adoptDiskStops 里**只针对本次 key**按需冷恢复：有效盘面当前 key 有正常既有 childId
// （合法 string、非 stopUnconfirmed、非 busy）而 pool 本 key 缺失时才 restore；已有条目不替换；不做每轮全量重建。
function identityKeyOf(file) {
  const resolved = path.resolve(String(file))
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}
// 盘面保护：停止未确认墓碑；以及崩溃兜底 busy:true（进程没走完 dispose 就没了 ⇒ 不许被缺真实结论的旧快照清掉）。
function diskProtectionOf(topic) {
  if (!topic || typeof topic !== 'object') return null
  if (topic.stopUnconfirmed === true) return topic
  if (topic.busy === true) return topic
  return null
}
// 把盘面保护回灌内存。run() 的唯一闸门是 pool.pendingStops（assertNoPending），只设 entry.retired 不够。
// 只有「停止未确认」能当 run 闸门；busy:true 只用于落盘保护（崩溃兜底），否则恢复后永远没有机会用
// 一次真实成功的 run 把 busy 结论更新掉（人为永久卡 busy）。回灌不建 child、不自动重试、不发通知、不加授权。
function adoptDiskStop(pool, key, record) {
  if (record?.stopUnconfirmed !== true) return false
  const pending = pool?.pendingStops
  if (typeof key !== 'string' || !pending || typeof pending.set !== 'function' || pending.has(key)) return false
  pending.set(key, {
    childId: record.childId,
    parentId: typeof record.parentId === 'string' ? record.parentId : '',
    lastError: record.lastError || '上次卸载时停止未确认（盘面墓碑）',
    attempts: Number.isSafeInteger(record.attempts) ? record.attempts : 0,
    at: typeof record.unconfirmedAt === 'string' && record.unconfirmedAt ? record.unconfirmedAt : new Date().toISOString(),
  })
  const entry = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
  if (entry && entry.id === record.childId) {
    entry.retired = true
    if (pool.entries?.get?.(key) === entry && pool.durable && typeof pool.durable.set === 'function') { pool.entries.delete(key); pool.durable.set(key, entry) }
  }
  return true
}
// 最小 schema 归一（2026-11-29 审阅 P1-C）：root 必须是非 null 非 array 对象；topics 可缺省（兼容 {} 老档），
// 否则必须是非 null 非 array 对象，且每个 value 也必须是非 null 非 array 对象。不做全字段/恶意文件校验。
function identitySchemaError(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'root 不是对象'
  if (doc.topics === undefined) return null
  const topics = doc.topics
  if (!topics || typeof topics !== 'object' || Array.isArray(topics)) return 'topics 不是对象'
  for (const [key, value] of Object.entries(topics)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `topics[${String(key).slice(0, 60)}] 不是对象`
  }
  return null
}
// 读盘统一入口：区分「首次没有文件（从未成功读过）」「曾读到过文件（含损坏档）之后消失（unknown）」「读失败/JSON 损坏/schema 不符（unknown）」。
// 「已见文件」在成功取到 bytes 后立即记录（parse/schema 之前）—— 曾存在过的路径消失时不许当首次无文件。
// 只有真正从未见过的路径的 ENOENT 才允许按首次初始化新建。
async function readIdentityFile(file) {
  const key = identityKeyOf(file)
  let text
  try { text = await readFile(file, 'utf8') }
  catch (error) {
    if (error?.code === 'ENOENT') {
      return identitySeen.has(key)
        ? { status: 'unknown', error: '身份文件此前已读到过（含损坏档），现在消失了（不当作首次无文件）' }
        : { status: 'missing' }
    }
    return { status: 'corrupt', error: error?.message ?? String(error) }
  }
  // 2026-11-29（审阅）：已见文件前移到 parse/schema 之前 —— 损坏档也算「曾存在」，移走后不能误判首次。
  identitySeen.add(key)
  let doc
  try { doc = JSON.parse(text) } catch (error) { return { status: 'corrupt', error: `parse：${error?.message ?? String(error)}` } }
  const schemaError = identitySchemaError(doc)
  if (schemaError) return { status: 'corrupt', error: `schema：${schemaError}` }
  return { status: 'ok', doc }
}
const identityReadWarned = new Set()
const identityBusyWarned = new Set()
const identityRestoreWarned = new Set()
// 每轮真正 pool.run 之前也按当前盘面回灌：覆盖「盘面已被旧实例改成 true、本实例还没落过盘」的窗口。
// 读失败/读后消失只 warn（每个路径一次）+ 事件，不当成「没有墓碑」，也不冒充已确认停止。
// 2026-11-29（审阅 P1-B）：当前目标 key 的盘面是「busy:true 且没有 stopUnconfirmed」= 旧实例可能正在
// interrupt/drain 该 child。此时绝不能 sendMessage/新建 —— 按 unknown 暂跳观察者（只挡本次 key，不挡其它 key），
// 不造永久 pendingStop、不计失败、不维修、不发飞书；写侧仍保留「同一 child 真实 turns 增加才清 busy」。
async function adoptDiskStops(pool, config, logger, currentKey) {
  if (!config?.identityPath || !pool?.pendingStops) return { status: 'skipped', adopted: 0 }
  const read = await readIdentityFile(config.identityPath)
  if (read.status === 'corrupt' || read.status === 'unknown') {
    const kind = read.status === 'unknown' ? 'identity-missing-after-read' : 'identity-read-failed'
    if (!identityReadWarned.has(config.identityPath)) {
      identityReadWarned.add(config.identityPath)
      logger?.warn?.(`goal-observer 身份文件不可用（不当作已确认停止、本轮不跑 child）：${config.identityPath}：${read.error}`)
      await appendObserverEvent(config, { kind, path: config.identityPath, phase: 'pre-run', error: read.error })
    }
    return { status: read.status, adopted: 0, error: read.error }
  }
  if (read.status === 'missing') return { status: 'missing', adopted: 0 }
  // 2026-11-29（恢复接线）：当前 key 的盘面是墓碑时，先把身份**登记成 retired 条目**，池的 recover 才有条目可核。
  // 只登记盘面已有的 childId，不建 child、不调模型、不发通知；登记失败就照旧按 hold 处理。
  // 若池里已有**另一个 child** 的条目（别实例换过 child），只有旧 child 明确不在宿主里才允许放弃旧条目；
  // 旧 child 仍活或 unknown ⇒ 保留旧条目，本轮按 hold 处理（不许为了解 hold 强行替换）。
  const currentRow = currentKey ? read.doc?.topics?.[currentKey] : undefined
  if (currentRow && currentRow.stopUnconfirmed === true && typeof currentRow.childId === 'string' && currentRow.childId
    && typeof pool.restore === 'function' && !pool.pendingStops.has(currentKey)) {
    const existing = pool.entries?.get?.(currentKey) ?? pool.durable?.get?.(currentKey)
    let replaceable = !existing
    if (existing && existing.id !== currentRow.childId) {
      try {
        replaceable = typeof pool.probe === 'function' && pool.probe(currentKey)?.residency?.state === 'absent'
      } catch { replaceable = false }
      if (replaceable) {
        if (pool.entries?.get?.(currentKey) === existing) pool.entries.delete(currentKey)
        if (pool.durable?.get?.(currentKey) === existing) pool.durable.delete(currentKey)
      }
    } else if (existing) replaceable = false
    // 冲突没解决 ⇒ 冻结这个 key 的落盘（旧快照不许覆盖盘面那一行）；解决了就解冻。
    if (existing && existing.id !== currentRow.childId && !replaceable) freezeIdentityKey(pool, config, currentKey)
    else unfreezeIdentityKey(pool, config, currentKey)
    if (replaceable) {
      try {
        const restored = pool.restore(currentKey, { ...currentRow, stopUnconfirmed: true })
        if (restored?.restored) logger?.info?.(`goal-observer 墓碑身份已登记为待核条目 key=${String(currentKey).slice(0, 90)} childId=${currentRow.childId}`)
      } catch (error) {
        logger?.warn?.(`goal-observer 墓碑身份登记失败（保持 hold）key=${String(currentKey).slice(0, 90)}：${error?.message ?? String(error)}`)
      }
    }
  }
  let adopted = 0
  for (const [key, record] of Object.entries(read.doc?.topics ?? {})) if (adoptDiskStop(pool, key, record)) adopted++
  // 把池里的墓碑记录对齐到**盘面那一版**：restore() / apply 冷恢复会按自己的形状重建 pendingStops（attempts 归 0、
  // at 取现在）。恢复接线要求「同一份保护版本」才清盘面；不取盘面版本会把可恢复的墓碑变成永久 hold。
  if (pool.pendingStops instanceof Map) {
    for (const [key, row] of Object.entries(read.doc?.topics ?? {})) {
      if (row?.stopUnconfirmed !== true || typeof row.childId !== 'string' || !row.childId) continue
      const record = pool.pendingStops.get(key)
      if (!record || record.childId !== row.childId) continue
      pool.pendingStops.set(key, {
        childId: row.childId,
        parentId: typeof row.parentId === 'string' ? row.parentId : '',
        lastError: row.lastError || record.lastError || '上次卸载时停止未确认（盘面墓碑）',
        attempts: Number.isSafeInteger(row.attempts) ? row.attempts : 0,
        at: typeof row.unconfirmedAt === 'string' && row.unconfirmedAt ? row.unconfirmedAt : (record.at ?? new Date().toISOString()),
      })
    }
  }
  const current = currentKey ? read.doc?.topics?.[currentKey] : undefined
  // 2026-11-29（恢复接线·健康行冲突）：盘面是健康行（无保护）但池里是**另一个 child** 时也要判一次。
  // 旧 child 明确不存在 ⇒ 按盘面 child 替换并对齐（否则旧池成功会把盘面写回旧 id）；
  // 旧 child 仍活/unknown ⇒ 冻结本池该 key 的落盘，并让本轮 0 start（child-conflict）。
  const existingHealthy = pool.entries?.get?.(currentKey) ?? pool.durable?.get?.(currentKey)
  if (currentKey && current && typeof current.childId === 'string' && current.childId
    && current.stopUnconfirmed !== true && current.busy !== true
    && existingHealthy && existingHealthy.id !== current.childId) {
    let absent = false
    try { absent = typeof pool.probe === 'function' && pool.probe(currentKey)?.residency?.state === 'absent' } catch { absent = false }
    if (!absent) {
      freezeIdentityKey(pool, config, currentKey)
      return { status: 'child-conflict', adopted, key: currentKey, childId: current.childId, existingChildId: existingHealthy.id }
    }
    if (pool.entries?.get?.(currentKey) === existingHealthy) pool.entries.delete(currentKey)
    if (pool.durable?.get?.(currentKey) === existingHealthy) pool.durable.delete(currentKey)
    if (typeof pool.restore === 'function') {
      try { pool.restore(currentKey, { ...current, stopUnconfirmed: false, lastError: '' }) } catch (error) { logger?.warn?.(`goal-observer 按盘面换 child 恢复失败（保持暂跳）key=${String(currentKey).slice(0, 90)}: ${error?.message ?? String(error)}`) }
    }
    unfreezeIdentityKey(pool, config, currentKey)
  }
  const restoreStatus = restoreCurrentIdentity(pool, currentKey, current, logger)
  if (restoreStatus === 'failed') {
    // 2026-11-29（审阅 C 正例失败方向）：盘面本 key 有合法既有 ID、内存缺失，但 restore 抛错/未 restored 且 key 仍缺失
    // （不是正常 exists，也不是已被 pending 拦）⇒ 本轮按 unknown 暂跳，绝不允许随后 pool.run 用 fresh 换 ID。
    const dedupe = `${config.identityPath}::${currentKey}`
    if (!identityRestoreWarned.has(dedupe)) {
      identityRestoreWarned.add(dedupe)
      logger?.warn?.(`goal-observer 既有身份恢复失败（本轮暂跳观察者，不新建/不冷续接）：${config.identityPath} key=${String(currentKey).slice(0, 90)} childId=${current?.childId}`)
      await appendObserverEvent(config, { kind: 'identity-restore-failed', path: config.identityPath, phase: 'pre-run', key: currentKey, childId: current?.childId })
    }
    return { status: 'restore-failed', adopted, key: currentKey, childId: current?.childId }
  }
  if (current && current.stopUnconfirmed !== true && current.busy === true) {
    const dedupe = `${config.identityPath}::${currentKey}`
    if (!identityBusyWarned.has(dedupe)) {
      identityBusyWarned.add(dedupe)
      logger?.warn?.(`goal-observer 目标 key 盘面 busy:true（旧实例可能正在 interrupt/drain），本轮暂跳观察者，不新建/不冷续接：${config.identityPath} key=${String(currentKey).slice(0, 90)} childId=${current.childId}`)
      await appendObserverEvent(config, { kind: 'identity-busy-deferred', path: config.identityPath, phase: 'pre-run', key: currentKey, childId: current.childId })
    }
    return { status: 'busy-deferred', adopted, key: currentKey, childId: current.childId }
  }
  return { status: 'ok', adopted }
}
// 2026-11-29（审阅 C 正例）：只针对本次 key 按需冷恢复既有身份 —— apply 首读非 ok 时（corrupt/unknown/missing）
// 没 restore 到既有身份；之后某轮盘面有效、当前 key 有正常既有 childId（合法 string、非 stopUnconfirmed、非 busy）
// 而 pool 本 key 缺失时，这里 restore 一次；已有条目/冲突 no-op（restore 自带 exists/pending 守卫）。不做全量重建。
// 返回 'restored' | 'exists' | 'guarded' | 'absent' | 'failed'。恢复失败（抛错/未 restored 且 key 仍缺失，且不是
// 正常 exists / 已被 pending 拦）必须让本轮按 unknown 暂跳 —— 不能吞掉后继续 pool.run 用 fresh 换 ID。
function restoreCurrentIdentity(pool, currentKey, current, logger) {
  if (!currentKey || !current || typeof current !== 'object') return 'absent'
  if (typeof current.childId !== 'string' || !current.childId) return 'absent'
  if (current.stopUnconfirmed === true || current.busy === true) return 'guarded'
  if (pool.entries?.get?.(currentKey) || pool.durable?.get?.(currentKey)) return 'exists'
  if (typeof pool.restore !== 'function') return 'failed'
  try {
    const result = pool.restore(currentKey, { ...current, stopUnconfirmed: false, lastError: '' })
    if (result?.restored) { logger?.info?.(`goal-observer 按 key 冷恢复既有身份 key=${String(currentKey).slice(0, 90)} childId=${current.childId}`); return 'restored' }
    if (pool.entries?.get?.(currentKey) || pool.durable?.get?.(currentKey)) return 'exists'
    if (result?.reason === 'stop-unconfirmed') return 'guarded'
    return 'failed'
  } catch (error) {
    logger?.warn?.(`goal-observer 身份按 key 恢复失败 ${String(currentKey).slice(0, 90)}: ${error?.message ?? String(error)}`)
    return 'failed'
  }
}
async function writeIdentities(pool, config, logger, settled) {
  try {
    const snapshot = identitySnapshot(pool)
    const pre = settled?.pre ?? {}
    const confirmed = new Map((settled?.confirmed ?? []).filter(item => item?.key).map(item => [item.key, item]))
    const unconfirmed = new Map((settled?.unconfirmed ?? []).filter(item => item?.key).map(item => [item.key, item]))
    // 卸载合并：按 preSnapshot（key/childId/route/turns）+ dispose 的真实结论补齐，不用瞬时 busy 猜。
    for (const [key, before] of Object.entries(pre)) {
      if (confirmed.has(key)) {
        // 2026-11-29（审阅 P1-A）：精确确认停止时，行内停止三字段（lastError/unconfirmedAt/attempts）必须一起删，
        // 不能只把 stopUnconfirmed 置 false 而残留旧错误（否则盘面出现「已确认停止但仍写着上次错误」）。
        const { lastError: _lastError, unconfirmedAt: _unconfirmedAt, attempts: _attempts, ...plain } = before ?? {}
        snapshot[key] = { ...plain, busy: false, stopUnconfirmed: false }
      } else if (unconfirmed.has(key)) {
        const record = unconfirmed.get(key)
        snapshot[key] = { ...before, busy: false, stopUnconfirmed: true, lastError: record.lastError || '停止未确认', unconfirmedAt: record.at }
      } else if (!snapshot[key]) snapshot[key] = { ...before }
    }
    const diskRead = await readIdentityFile(config.identityPath)
    if (diskRead.status === 'corrupt' || diskRead.status === 'unknown') {
      // 读失败/JSON 损坏/读后消失：不写盘（宁可保留未知盘面，也不要用空快照覆盖保护），也不新建 child。
      const kind = diskRead.status === 'unknown' ? 'identity-missing-after-read' : 'identity-read-failed'
      if (!identityReadWarned.has(config.identityPath)) {
        identityReadWarned.add(config.identityPath)
        logger?.warn?.(`goal-observer 身份文件不可用，本轮不落盘（不清保护、不新建 child）：${diskRead.error}`)
        await appendObserverEvent(config, { kind, path: config.identityPath, phase: 'persist', error: diskRead.error })
      }
      return
    }
    const disk = diskRead.doc ?? {}
    const diskTopics = disk.topics ?? {}
    // 先按写时刻盘面把保护回灌内存（run 闸门），再决定盘面怎么写。
    for (const [key, record] of Object.entries(diskTopics)) {
      if (!diskProtectionOf(record)) continue
      if (confirmed.get(key)?.childId === record.childId) continue
      adoptDiskStop(pool, key, record)
    }
    const topics = { ...diskTopics }
    for (const [key, item] of Object.entries(snapshot)) {
      // 冲突未解决（盘面那一行属于另一个 child、旧 child 没证明不在）⇒ 保留盘面那一行，不用旧快照覆盖。
      if (isFrozenIdentityKey(pool, config, key)) { if (!topics[key]) topics[key] = diskTopics[key]; continue }
      const protection = diskProtectionOf(diskTopics[key])
      if (protection) {
        // 只有本轮**真实结论**能覆盖盘面保护：
        // ①confirmed（精确同 key+同 child，且将要写入行也是同一 child）可清；
        // ②unconfirmed（本轮真实未确认结论、同一 child）可把保护继续写成墓碑；
        // ③busy:true 崩溃兜底：同一 child 真实跑出更多轮次（turns 增加）说明它确实活着，可把 busy 更新为本次快照。
        // 其余情况一律保留盘面保护（不降级、不丢 lastError/unconfirmedAt）。
        const exact = confirmed.get(key)
        const unconfirmedHere = unconfirmed.get(key)
        const sameChild = value => Boolean(value) && value.childId === protection.childId
        const progressed = protection.stopUnconfirmed !== true
          && Number.isSafeInteger(item?.turns) && Number.isSafeInteger(protection.turns)
          && item.turns > protection.turns
        const resolved = item?.childId === protection.childId && (sameChild(exact) || sameChild(unconfirmedHere) || progressed)
        if (!resolved) { topics[key] = protection; continue }
      }
      topics[key] = item
    }
    // 2026-11-29（审阅 P1-A）：top-level lastError 只从「现存未确认」取：仍 stopUnconfirmed:true 的写到行，
    // 或现存 pendingStops 记录；没有任何未确认行/记录时才 null。⛔ 不再无脑保留 disk.lastError（否则精确确认停止后
    // 行内已清、top 仍挂着上次「父已释放」）。
    const stopErrors = [
      ...Object.values(topics).filter(row => row?.stopUnconfirmed === true).map(row => row.lastError).filter(Boolean),
      ...[...(pool.pendingStops?.values() ?? [])].map(record => record?.lastError).filter(Boolean),
    ]
    const lastError = stopErrors[0] ?? null
    await mkdir(path.dirname(config.identityPath), { recursive: true })
    await writeFile(config.identityPath, JSON.stringify({ at: new Date().toISOString(), lastError, topics }, null, 2))
    // 本实例成功写出的路径同样算「已见」：之后被移走不再是首次无文件。
    identitySeen.add(identityKeyOf(config.identityPath))
  } catch (error) {
    logger?.warn?.(`goal-observer 身份落盘失败（不影响本轮）: ${error?.message ?? String(error)}`)
  }
}
async function persistIdentities(pool, config, logger, settled) {
  if (!config.identityPath) return
  const file = config.identityPath
  // 链 key 用规范化后的同一路径（Windows 大小写不敏感）；链尾 settle 保证一次失败不毒化后续写。
  const chainKey = identityKeyOf(file)
  const previous = persistChains.get(chainKey) ?? Promise.resolve()
  const next = previous.then(() => writeIdentities(pool, config, logger, settled), () => writeIdentities(pool, config, logger, settled))
  persistChains.set(chainKey, next.then(() => {}, () => {}))
  return next
}
// ══ 2026-11-29（恢复接线）：可证的停止确认必须**本轮**写回盘面，且只在同 key + 同一份**保护版本**时解 hold ══
// 背景：池的 recover(key,{parent}) 只在宿主本进程 agents+sessions 判不出该 child 的活运行时（absent），
// 或精确活祖先真 interrupt+drain 成功时才返回 recovered；池成功后立刻删掉自己的 pendingStops。
// 若盘面仍写 stopUnconfirmed:true，下一轮 adoptDiskStops 会重立同一墓碑。所以每次恢复都要：
//  ① 从**当前**池记录取保护版本（childId + attempts + lastError + unconfirmedAt）；
//  ② recover 之后、写盘之前再探一次宿主状态（absent 类必须仍是 absent）；
//  ③ 只有盘面那一行仍是同一版本才清 —— 同 childId 不等于同一次停止：新墓碑要重新取证，旧结论不许跨轮无限有效。
// ⛔ 不缓存「已确认」结论：本轮没写成就保持 hold（0 start），下一轮重新 adopt + recover 取证，绝不复用旧结论。
function protectionOf(record) {
  if (!record || typeof record !== 'object') return null
  const childId = typeof record.childId === 'string' ? record.childId : ''
  if (!childId) return null
  return {
    childId,
    attempts: Number.isSafeInteger(record.attempts) ? record.attempts : 0,
    lastError: typeof record.lastError === 'string' ? record.lastError : '',
    unconfirmedAt: typeof record.unconfirmedAt === 'string' ? record.unconfirmedAt : (typeof record.at === 'string' ? record.at : ''),
  }
}
function sameProtectionVersion(row, expected) {
  if (!row || !expected) return false
  if (row.childId !== expected.childId) return false
  if ((Number.isSafeInteger(row.attempts) ? row.attempts : 0) !== expected.attempts) return false
  if ((typeof row.lastError === 'string' ? row.lastError : '') !== expected.lastError) return false
  // unconfirmedAt 只在两边都有时比（老盘面可能没这个字段）；有值就必须一致。
  const rowAt = typeof row.unconfirmedAt === 'string' ? row.unconfirmedAt : ''
  if (rowAt && expected.unconfirmedAt && rowAt !== expected.unconfirmedAt) return false
  return true
}
// 只动「这一个 key 的这一行」，且只在它仍是**同一次停止**时清；别的行（含其它 key 的墓碑）逐字保留。
// 返回 { ok, stale, blocked }：ok=true 盘面已无该行保护；stale=true 盘面已是另一份保护（不重试）；
// blocked='residency-changed' 表示已排队到写盘点时宿主又有活运行时（同样不清、下一轮重新取证）。
// ⚠️ 宿主探针必须在这个任务里、紧随 read 之后、writeFile 之前执行：入队前的旧探针可能在排队等待期间失效。
async function confirmedStopRowTask(config, key, expected, pool) {
  const read = await readIdentityFile(config.identityPath)
  if (read.status === 'missing') return { ok: true, stale: false }
  if (read.status === 'corrupt' || read.status === 'unknown') return { ok: false, stale: false }
  const doc = read.doc ?? {}
  const topics = { ...(doc.topics ?? {}) }
  const row = topics[key]
  if (!row || typeof row !== 'object') return { ok: true, stale: false }
  if (row.childId !== expected.childId) return { ok: false, stale: true }
  if (row.stopUnconfirmed !== true && row.busy !== true) return { ok: true, stale: false }
  if (!sameProtectionVersion(row, expected)) return { ok: false, stale: true }
  // 先把目录准备好，再跑写盘点探针：把探针到 writeFile 之间的 await 窗口压到最小（不让 mkdir 落在两者之间）。
  await mkdir(path.dirname(config.identityPath), { recursive: true })
  // 写盘点的最后一道核：absent 类必须**现在**仍是 absent（排队等待期间宿主可能又把同一 child 拉起来）。
  if (expected.requireAbsent) {
    const now = residencyStillAbsent(pool, key, expected.childId)
    if (!now.absent) return { ok: false, stale: false, blocked: 'residency-changed' }
  }
  const { lastError: _lastError, unconfirmedAt: _unconfirmedAt, attempts: _attempts, ...plain } = row
  topics[key] = { ...plain, busy: false, stopUnconfirmed: false }
  const lastError = Object.values(topics)
    .map(value => (value?.stopUnconfirmed === true ? value.lastError : null))
    .filter(Boolean)[0] ?? null
  await writeFile(config.identityPath, JSON.stringify({ at: new Date().toISOString(), lastError, topics }, null, 2))
  identitySeen.add(identityKeyOf(config.identityPath))
  return { ok: true, stale: false }
}
async function writeConfirmedStopRow(config, logger, key, expected, pool) {
  if (!config?.identityPath) return { ok: true, stale: false }
  try {
    const chainKey = identityKeyOf(config.identityPath)
    const previous = persistChains.get(chainKey) ?? Promise.resolve()
    const next = previous.then(
      () => confirmedStopRowTask(config, key, expected, pool),
      () => confirmedStopRowTask(config, key, expected, pool),
    )
    persistChains.set(chainKey, next.then(() => {}, () => {}))
    return await next
  } catch (error) {
    logger?.warn?.(`goal-observer 停止确认写回失败（保持 hold，下一轮重新取证；不新建/不冷续接 child）：${error?.message ?? String(error)}`)
    return { ok: false, stale: false }
  }
}
// 当前宿主状态的第二道核（写盘前只读）：absent 类必须现在仍是 absent，否则不清盘面。
function residencyStillAbsent(pool, key, childId) {
  if (typeof pool?.probe !== 'function') return { checked: false, absent: true }
  try {
    const probe = pool.probe(key)
    if (!probe || probe.childId !== childId) return { checked: true, absent: false }
    return { checked: true, absent: probe.residency?.state === 'absent' }
  } catch { return { checked: true, absent: false } }
}
// 调池的 recover，并在「同 key 同 childId + 同一份保护版本 + 盘面写回成功」时才算真恢复。
// ⛔ 不新建/不冷续接 child、不问人、不发飞书、不重试模型；live/unknown/版本变了/写盘失败一律保持 hold（0 start）。
async function tryRecoverStop(pool, config, logger, agent, key) {
  if (typeof pool?.recover !== 'function') return { recovered: false, reason: 'no-recover-api' }
  const expected = protectionOf(pool?.pendingStops?.get?.(key))
  if (!expected) return { recovered: false, reason: 'no-tombstone' }
  let result
  try {
    result = await pool.recover(key, { parent: agent })
  } catch (error) {
    logger?.warn?.(`goal-observer 停止恢复调用失败（保持 hold）key=${String(key).slice(0, 90)}：${error?.message ?? String(error)}`)
    return { recovered: false, reason: 'recover-threw' }
  }
  if (result?.status !== 'recovered') return { recovered: false, reason: result?.reason || result?.status || 'hold', probe: result?.probe }
  if (result.childId !== expected.childId) return { recovered: false, reason: 'child-changed', probe: result?.probe }
  const action = result.action ?? ''
  // 写前复核不在入队前做，而是排到写盘点（confirmedStopRowTask 内、writeFile 之前）：排队等待期间宿主可能又活起来。
  expected.requireAbsent = action === 'confirmed-absent'
  const written = await writeConfirmedStopRow(config, logger, key, expected, pool)
  const residency = result.probe?.state ?? 'unknown'
  await appendObserverEvent(config, { kind: 'stop-recovered', key, childId: expected.childId, action, residency, persisted: written.ok, stale: written.stale === true, blocked: written.blocked ?? '' })
  logger?.info?.(`goal-observer 停止未确认已可证恢复 key=${String(key).slice(0, 90)} childId=${expected.childId} action=${action} residency=${residency} persisted=${written.ok}${written.stale ? ' stale-protection' : ''}${written.blocked ? ` blocked=${written.blocked}` : ''}`)
  if (written.blocked) return { recovered: false, reason: written.blocked, childId: expected.childId, action }
  if (written.stale) return { recovered: false, reason: 'stale-protection', childId: expected.childId, action }
  if (written.ok) { unfreezeIdentityKey(pool, config, key); return { recovered: true, childId: expected.childId, action, persisted: true } }
  return { recovered: false, reason: 'persist-failed', childId: expected.childId, action }
}
// 2026-11-29（恢复接线·held 重判）：held 了但池里已经**没有墓碑**时（上一轮 recover 成功却没写回、或别的实例已把盘面
// 改成健康行/换了 child），不能永久 return next。按当前盘面重判，且只在「盘面健康 + 宿主里旧 child 明确不在 + 身份能
// 与盘面 child/预算对齐」时才解 hold；旧 child 仍活或 unknown、盘面仍带保护、读不到盘面 ⇒ 一律保持 0 start。
async function rejudgeHeldStop(pool, config, logger, key) {
  if (typeof pool?.pendingStops?.has === 'function' && pool.pendingStops.has(key)) return { recovered: false, reason: 'still-tombstoned' }
  const read = await readIdentityFile(config.identityPath)
  if (!read || read.status !== 'ok') return { recovered: false, reason: `identity-${read?.status ?? 'unreadable'}` }
  const row = read.doc?.topics?.[key]
  if (!row || typeof row !== 'object' || typeof row.childId !== 'string' || !row.childId) return { recovered: false, reason: 'no-disk-identity' }
  if (row.stopUnconfirmed === true || row.busy === true) return { recovered: false, reason: 'disk-still-protected' }
  if (typeof pool.probe !== 'function') return { recovered: false, reason: 'no-probe' }
  let probe
  try { probe = pool.probe(key) } catch { return { recovered: false, reason: 'probe-threw' } }
  const residency = probe?.residency?.state
  if (residency !== 'absent') return { recovered: false, reason: `residency-${residency ?? 'unknown'}`, probe }
  const existing = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
  const switched = Boolean(existing && existing.id !== row.childId)
  // 与盘面 child/预算对齐：丢掉旧条目，按盘面这一行重建（不沿用旧 id/turns）。
  if (existing) {
    if (pool.entries?.get?.(key) === existing) pool.entries.delete(key)
    if (pool.durable?.get?.(key) === existing) pool.durable.delete(key)
  }
  if (typeof pool.restore !== 'function') return { recovered: false, reason: 'no-restore-api' }
  try { pool.restore(key, { ...row, stopUnconfirmed: false, lastError: '' }) } catch { return { recovered: false, reason: 'restore-threw' } }
  const entry = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
  if (!entry || entry.id !== row.childId) return { recovered: false, reason: 'align-failed' }
  const turns = Number.isSafeInteger(row.turns) ? row.turns : 0
  if (!Number.isSafeInteger(entry.turns) || entry.turns !== turns) entry.turns = turns
  if (Number.isSafeInteger(row.historyChars)) entry.historyChars = row.historyChars
  const action = switched ? 'disk-switched-child' : 'disk-healthy-same-child'
  unfreezeIdentityKey(pool, config, key)
  await appendObserverEvent(config, { kind: 'stop-hold-rejudged', key, childId: row.childId, action })
  logger?.info?.(`goal-observer 安全保持按盘面重判解除 key=${String(key).slice(0, 90)} childId=${row.childId} action=${action}`)
  return { recovered: true, childId: row.childId, action, persisted: true }
}
// 2026-11-27（复核 P1-2）：事件只写在 diagnosticsPath 同目录的 events.jsonl（不建第二份台账）。
// 2026-11-28（问人链路）：同一文件承载 ask 全生命周期事件；返回 {ok,path,error} 让调用方
// 「落盘失败只禁该条自动默认」，绝不影响普通 goal（不 block、不 reject）。
function eventsPathOf(config) {
  return config.diagnosticsPath ? path.join(path.dirname(config.diagnosticsPath), 'events.jsonl') : ''
}
async function appendObserverEvent(config, record) {
  const file = eventsPathOf(config)
  if (!file) return { ok: false, path: '', error: 'diagnosticsPath 未配置（无审计路径）' }
  try {
    await mkdir(path.dirname(file), { recursive: true })
    await appendFile(file, JSON.stringify({ at: new Date().toISOString(), ...record }) + '\n')
    return { ok: true, path: file }
  } catch (error) {
    return { ok: false, path: file, error: error?.message ?? String(error) }
  }
}

export async function apply(ctx, raw, dependencies={}) {
  const config = settings(raw)
  if (!config.enabled) return
  const pool=await (dependencies.createContinuationPool??createContinuationPool)(ctx,{profileDir:raw?.profileDir,allow:[],maxTurns:config.poolMaxTurns,maxHistoryChars:config.poolMaxHistoryChars,adoptOnParentChange:true,detachOnParentGone:true,label:'目标执行观察者（无工具续接，按专题固定）'});
  // ══ 2026-11-22 二批：从盘面身份冷恢复 —— 插件重载/宿主重启后仍复用同一观察者 ══
  if (config.identityPath && typeof pool.restore === 'function') {
    // 2026-11-29（0.2.8）：读失败/JSON 损坏 ≠ 没有墓碑。损坏时不恢复、不落盘覆盖，只 warn + 事件；
    // 首次没有文件（missing）才当空盘面。
    const diskRead = await readIdentityFile(config.identityPath)
    if (diskRead.status === 'corrupt' || diskRead.status === 'unknown') {
      // 2026-11-29（0.2.8）：读失败/JSON 损坏 ≠ 没有墓碑；成功读过之后文件消失（unknown）同样不是首次无文件。
      // 两者都不恢复、不落盘覆盖，只 warn + 事件；首次没有文件（missing）才当空盘面。
      const kind = diskRead.status === 'unknown' ? 'identity-missing-after-read' : 'identity-read-failed'
      if (!identityReadWarned.has(config.identityPath)) {
        identityReadWarned.add(config.identityPath)
        ctx.logger.warn(`goal-observer 身份文件不可用，跳过冷恢复（不当作已确认停止、不新建 child）：${diskRead.error}`)
        await appendObserverEvent(config, { kind, path: config.identityPath, phase: 'restore', error: diskRead.error })
      }
    } else if (diskRead.status === 'ok') {
      const disk = diskRead.doc ?? {}
      for (const [key, snap] of Object.entries(disk.topics ?? {})) {
        try {
          // 2026-11-27（复核 P1-2）：盘面墓碑只复用 childId，不当作可续接身份；不自动中断、不新建 child。
          // 2026-11-27（第六批）：正常卸载会按 dispose 真实结论把 busy 改成 false（见卸载流程）；
          // 还能看到 busy:true 只剩「落盘后进程没走完 dispose 就没了」的崩溃兜底 ⇒ 保守当墓碑，宁可人工看一次。
          const stopUnconfirmed = snap?.stopUnconfirmed === true || snap?.busy === true
          const restored = pool.restore(key, { ...(snap ?? {}), stopUnconfirmed, lastError: snap?.lastError ?? (snap?.busy === true ? '上次卸载时仍有未收尾的运行' : '') })
          if (restored?.unconfirmed) ctx.logger.warn(`goal-observer 冷恢复保留墓碑（停止未确认）：${String(key).slice(0, 90)} childId=${snap?.childId} lastError=${snap?.lastError ?? '未记录'}`)
        } catch (error) { ctx.logger.warn(`goal-observer 身份恢复跳过 ${String(key).slice(0, 90)}: ${error?.message ?? String(error)}`) }
      }
      ctx.logger.info(`goal-observer identity-restored entries=${Object.keys(disk.topics ?? {}).length}`)
    }
  }
  // 2026-12-04（§15.10）：`goalObserver` 除元数据外，新增提问转交入口 `notifyQuestion`。
  // 薄桥只判「服务在不在 / questionHandoffApi 对不对」；内部错误由本服务收口（可见说明 + 一次派修）。
  ctx.provide('goalObserver', {
    version: '0.2.10-question-handoff', conversationPolicy:'observer-per-topic', askTimeoutMs:config.askTimeoutMs,
    timeoutDefault:'delegated-progress-no-silent-approval', defaultOrder:'experiment-first-artifact-verified',
    identityPath:config.identityPath, poolMaxTurns:config.poolMaxTurns, poolMaxHistoryChars:config.poolMaxHistoryChars, tools:[],
    questionHandoffApi: QUESTION_HANDOFF_API,
    questionHandoffSource: 'user-questions/request',
    questionHandoffDelivery: 'observer-run(allowReplacement:false)+feishu-text-to-gui',
    notifyQuestion: (agent, request) => notifyQuestion(agent, request),
    notifyText: (agent, text) => notifyText(ctx, agent, text),
  })
  ctx.logger.info(`goal-observer continuable-loaded policy=observer-per-topic version=0.2.10-question-handoff defaultOrder=experiment-first-artifact-verified maxTurns=${config.poolMaxTurns} maxHistoryChars=${config.poolMaxHistoryChars} askTimeoutMs=${config.askTimeoutMs} argChars=${config.argChars} resultChars=${config.resultChars} askPolicy=per-ask-id replySource=user-only timeoutDefault=delegated-progress-no-silent-approval questionHandoffApi=${QUESTION_HANDOFF_API} questionHook=bridge-only`)

  const states = new Map()
  // 2026-11-28（独立审阅）：本实例的唯一发行标记。队列里的 timeout 结论必须同时带
  // 「本实例 instanceId + 同一 goal 生命周期的 goalEpoch」才算有效——暂停/disarm/换 revision/
  // 真人输入/热重载后，旧结论一律作废，不会被「同 id/revision 重新 armed」或新实例重新当有效。
  const instanceId = randomUUID()
  // 2026-11-27（第六批）：本实例已确认「停止未确认」的专题键。第一次撞到写一次诊断，之后安全保持：
  // 不再调 pool.run（更不会有模型请求）、不注入维修任务、不计失败、不发飞书。
  // 这是人工处理边界 —— 父永久消失时插件没有自动停止能力，不承诺恢复；要恢复只能人确认后重载。
  const heldStops = new Set()
  let closed = false
  // 2026-11-28（问人链路）：状态里不再只有单个 ask；每条未决 ask 是 state.asks 里的一个条目
  // （稳定 askId、独立 timer、独立发送回执）。普通 goal 轮更新不触碰这些条目。
  function stateFor(agent) {
    let state = states.get(agent)
    if (!state) { state = { generation: 0, run: undefined, cache: undefined, failures: 0, lastInstruction: undefined, lastFailure: undefined, lastInboundAt: 0, asks: new Map(), goalEpoch: 0, goalRef: '' }; states.set(agent, state) }
    if (!(state.asks instanceof Map)) state.asks = new Map()
    if (!Number.isSafeInteger(state.goalEpoch)) state.goalEpoch = 0
    return state
  }
  // goal 生命周期（id/revision/phase/activation）任一变化 ⇒ goalEpoch 前进，旧 timeout 结论作废。
  // 普通轮数更新（id/revision/active+armed 都不变）不前进，跨轮仍在窗口内的问题继续有效。
  function noteGoalLifecycle(agent, state) {
    const goal = ctx.goals.get(agent)
    const ref = goal ? `${goal.id}:${goal.revision}` : ''
    const invalid = !goal || goal.phase !== 'active' || goal.activation !== 'armed' || (state.goalRef && state.goalRef !== ref)
    if (invalid) state.goalEpoch = (state.goalEpoch ?? 0) + 1
    state.goalRef = ref
  }
  function active(agent, source, signal) {
    if (closed || signal.aborted || ctx.agents.get(agent.id) !== agent) return false
    const g = ctx.goals.get(agent)
    return g?.id === source.goalId && g.revision === source.revision && g.phase === 'active' && g.activation === 'armed' && g.roundsStarted + 1 === source.round
  }
  // 2026-11-27：投递判定（与 active 分开：超时可能落在轮末，不能要求 roundsStarted+1 === round）。
  // 2026-11-28（问人链路）：ask 超时**允许跨普通 goal 轮**（旧 `roundsStarted > source.round` 会把 r313 这类
  // 跨轮超时整条丢掉）。只判「还是同一个 goal id/revision、还是 active+armed、父还在」——
  // ⛔ 不 resume、不 disarm、不 block、不改 goal 状态；暂停/换 revision 由 reconcile/cancel 处理，不在这里唤醒。
  function deliverable(agent, entryLike) {
    if (closed || ctx.agents.get(agent.id) !== agent) return false
    const g = ctx.goals.get(agent)
    if (!g || g.id !== entryLike.goalId || g.revision !== entryLike.revision) return false
    if (g.phase !== 'active' || g.activation !== 'armed') return false
    return true
  }
  // 真人的唯一判据：宿主真实用户输入是 `source.kind === 'user'`（headless 与 API session controller 都这么标）。
  // ⛔ 不再用黑名单：status-review / plugin:tool-catalog / subagent-settled / compact-checkpoint /
  // agent-message / runtime-context / autodl-events 等自动来源一律不算人。
  const HUMAN_SOURCE_KINDS = new Set(['user'])
  // 2026-11-27：真正投递一条给主 agent 的输入，且只投一次。
  // 宿主 Agent 上 followup(message) 会把消息排进 nextTurn 并唤醒驱动器（core/agent-loop: send(message,'next-turn',true)），
  // 这是唯一「会到下一轮」的 API；append 只写会话记录，不投递。没有 followup 的宿主（离线夹具/旧宿主）退回 append 记一条，
  // 并在日志里如实标注通道，免得再出现「以为投了其实没投」。
  function deliverOnce(agent, message) {
    if (typeof agent.followup === 'function') {
      agent.followup(message)
      return 'followup'
    }
    agent.session.append('user/message', message, { surfaceOp: 'append' })
    return 'append-only'
  }
  // 2026-11-12 用户裁定（原文）：「观察侧没有权利判定暂停，只有人能暂停，人没暂停就一直等着有卡通知的事件
  // 或者发飞书询问人。」⇒ 观察者不许暂停 goal，插件内部异常也不许。原来那个 pause(agent, source, reason)
  // 助手已整体删除，避免以后被误用：本文件不再调用 ctx.goals.pause / ctx.goals.block 中的任何一个。
  //
  // 观察者判 pause 时的正确做法 = 把人叫醒：飞书（2026-11-13 用户批准，"观察者可以发飞书"）。
  // 实现要点：spawn 一个 python 去跑 feishu_send.py，**完全非阻塞**（detached + stdio:'ignore' + unref），
  // 不 await、不读输出；任何失败只记 warn，绝不允许升级成 pause/block，也绝不影响这一轮。
  // 也保留历史钩子：若将来注入了 notifier/feishu 服务，优先用它（省一次进程）；桌面 profile 现在没有。
  function notifyHuman(agent, source, reason) {
    const why = String(reason ?? '')
    let channel
    try {
      if (typeof ctx.get === 'function') channel = ctx.get('notifier', false) ?? ctx.get('feishu', false)
    } catch { channel = undefined }
    if (channel && typeof channel.send === 'function') {
      try {
        channel.send({ kind: 'goal-observer-needs-human', agentId: agent.id, goalId: source.goalId, revision: source.revision, round: source.round, text: why })
        ctx.logger.info(`goal-observer 已通过通知通道告知真人 session=${agent.id} round=${source.round}`)
        return true
      } catch (error) {
        ctx.logger.warn(`goal-observer 通知通道失败（继续走飞书）session=${agent.id}: ${error?.message ?? String(error)}`)
      }
    }
    // 节流：同一 reason 只发一次；不同 reason 之间至少隔 5 分钟。
    const fingerprint = why.trim()
    if (lastSent.reason && lastSent.reason === fingerprint) {
      ctx.logger.warn(`goal-observer 飞书节流：这条理由已经通知过，不再重发 session=${agent.id} round=${source.round}`)
      return false
    }
    const now = Date.now()
    if (now - lastSent.at < NOTIFY_THROTTLE_MS) {
      ctx.logger.warn(`goal-observer 飞书节流：距上次发送不足 5 分钟，本次跳过 session=${agent.id} round=${source.round}`)
      return false
    }
    lastSent = { reason: fingerprint, at: now }
    const ok = spawnFeishu(why, ctx.logger)
    if (ok) ctx.logger.info(`goal-observer 已异步发飞书叫真人 session=${agent.id} round=${source.round}`)
    return ok
  }
  // 把人叫醒的可见兜底：写一条 goal-observer-error 记录进会话。
  // 客户端插件 @local/dsh-goal-observer-ui 会把 goal-observer-error 的文本渲染给人看；
  // 同时这条记录不会进 decision.messages，所以本轮不会因此多出一条「观察者指令」。
  function appendHumanNotice(agent, source, reason) {
    try {
      agent.session.append('user/message', {
        id: randomUUID(), role: 'user',
        source: { kind: 'goal-observer-error', goalId: source.goalId, revision: source.revision, round: source.round },
        content: [{ type: 'text', text: `【观察者原本想暂停，已被拦下】按用户规定观察侧无权暂停 goal，本轮照常继续。观察者给出的理由：${reason}\n（这条是给真人看的提示，不是新的授权，也不改变本轮工作内容；要你拍板的事请直接回复。）` }],
      }, { surfaceOp: 'append' })
    } catch (error) {
      ctx.logger.warn(`goal-observer 写入真人提示失败 session=${agent.id}: ${error?.message ?? String(error)}`)
    }
  }
  // 2026-12-02（FRAMEWORK_EXPECTATIONS §15.6）：观察者自身故障不再只叫主 agent「先自己修」——
  // 同一问题交给宿主里的 frameworkRepair 服务（install/dsh-framework-repair 提供）真派独立修复子会话：
  // 它先搜仓库代码/工具/文档、复用优先、缺实现才改、自己跑测试，并按契约结构化回传。
  // ⛔ 不阻塞本轮：服务用 wait:false，派工只启动不等待；服务不在/提交失败都如实写进交给主 agent 的消息。
  // ⛔ 不把「已派工」当恢复：子会话最多到 ready-for-parent-retry，恢复要主 agent 用原失败操作复试并登记。
  function autoDispatchRepair(agent, source, reason, context = {}) {
    let service
    try { service = typeof ctx.get === 'function' ? ctx.get('frameworkRepair', false) : undefined } catch { service = undefined }
    if (!service || typeof service.submit !== 'function') {
      return { attempted: false, ok: false, reason: '宿主没有 frameworkRepair 服务（install/dsh-framework-repair 未部署或该插件未加载）' }
    }
    const input = {
      scope: context.scope ?? `goal-observer:session-${String(agent.session?.id ?? '').slice(0, 64)}`,
      capability: 'framework-defect',
      original_operation: context.original_operation ?? `goal-observer 第 ${String(source.round)} 轮观察调用（goal ${String(source.goalId)} revision ${String(source.revision)}）`,
      error_output: String(reason ?? ''),
      continue_at: context.continue_at ?? '观察者下一轮调用（同一 goal/revision，active+armed）',
      version: '0.2.10-question-handoff',
    }
    try {
      const pending = service.submit({ parent: agent, input, wait: false })
      Promise.resolve(pending).then(
        result => ctx.logger.info?.(`goal-observer 已把自身故障交给 framework_repair：requestId=${result?.requestId ?? '(服务未返回)'} status=${result?.status ?? '未知'} dedupe=${result?.dedupe ?? ''}`),
        error => ctx.logger.warn?.(`goal-observer 交 framework_repair 失败（不影响本轮继续）：${error?.message ?? String(error)}`),
      )
      return { attempted: true, ok: true, reason: '' }
    } catch (error) {
      return { attempted: true, ok: false, reason: `提交 framework_repair 失败：${error?.message ?? String(error)}` }
    }
  }
  // ══ 2026-12-04 §15.10：ask_user_question（user-questions/request）即时转交原观察者 ══
  // 本段只提供**服务**（goalObserver.notifyQuestion）；生产环境里的 hook 由薄桥注册（它带了「只当前有效绑定专题」的
  // 作用域门），本插件不再重复注册同一个 hook，避免两边都派修/两边都发通知。
  // 让调用方（薄桥 / 主会话）能做的唯一判断是「服务在不在 / API 版本对不对」；内部错误一律在这里收口：
  // 结构化 error 回执 + events.jsonl + 一条可见 goal-observer-error + 一次 framework_repair 派修（同 key 去重）。
  const handoffEntries = new Map()
  const handoffChainByKey = new Map()
  const handoffFailureReported = new Set()
  let boundTopicsFn
  // 绑定判据只复用仓库内唯一权威实现（install/dsh-status-review/binding.mjs 的 boundTopics）；
  // 无 TTL：每次事件都重查专题库当前状态。读不到就如实报读失败（上层按 §15.10.1.2 静默不干预）。
  async function loadBoundTopics() {
    if (typeof dependencies.boundTopics === 'function') return dependencies.boundTopics
    if (boundTopicsFn) return boundTopicsFn
    const file = path.join(projectRoot, 'install', 'dsh-status-review', 'binding.mjs')
    const module = await import(pathToFileURL(file).href)
    if (typeof module.boundTopics !== 'function') throw new Error(`binding.mjs 没有导出 boundTopics（导出：${Object.keys(module).join('、') || '(无)'}）`)
    boundTopicsFn = module.boundTopics
    return boundTopicsFn
  }
  function handoffKeyOfTopic(topicId) { return JSON.stringify(['goal-observer-topic', String(topicId)]) }
  // 观察者「在案」判据：同专题一个 child（H2 的同一 observerSession）。⛔ 不新建、不换人、不 retain 其它 key。
  function observerAvailability(key) {
    const entry = pool.entries?.get?.(key) ?? pool.durable?.get?.(key)
    if (!entry?.id) return { ok: false, step: 'observer-unavailable', reason: '该专题没有在案的观察者子会话（池里没有 entries/durable 条目）；按 §15.10 不新建、不换人', childId: '' }
    if (entry.retired === true) return { ok: false, step: 'observer-unavailable', reason: '在案观察者条目已退休（retired）；不重建、不硬发', childId: entry.id }
    if (pool.pendingStops?.has?.(key)) return { ok: false, step: 'observer-unavailable', reason: '该专题观察者处于「停止未确认」安全保持；不新建、不硬发', childId: entry.id }
    return { ok: true, entry, childId: entry.id }
  }
  function observerRoute(agent) {
    const current = agent?.session?.requestHeader?.()?.config ?? agent?.options
    const provider = config.provider ?? current?.provider
    const model = config.model ?? current?.model
    return provider && model ? { provider, model, maxTokens: config.maxTokens } : undefined
  }
  function receiptError(step, reason, { silent = false, retryable = false, plan = {} } = {}) {
    const base = {
      api: QUESTION_HANDOFF_API, ok: false, duplicate: false, id: '', at: Date.now(),
      sessionId: plan.sessionId ?? '', topicId: plan.topicId ?? '', generation: plan.generation ?? null,
      observerKey: plan.observerKey ?? '', childId: plan.childId ?? '',
      received: plan.received ?? { count: 0, questionIds: [], textChars: 0, optionCount: 0 },
      error: { step, reason, silent, retryable },
    }
    return decorateReceipt(base, { status: () => 'failed', settled: Promise.resolve({ status: 'failed', ok: false, error: base.error }) })
  }
  // 回执：**可序列化字段可枚举**（便于薄桥测试直接 JSON 比对），方法与 Promise 不可枚举（不污染序列化）。
  function decorateReceipt(base, parts) {
    const receipt = {
      ...base,
      toJSON() {
        const { toJSON: _omit, ...rest } = receipt
        return rest
      },
    }
    Object.defineProperties(receipt, {
      settled: { value: parts.settled, enumerable: false, configurable: true },
      status: { value: parts.status, enumerable: false, configurable: true },
      settle: { value: parts.settle ?? (() => {}), enumerable: false, configurable: true },
      cancel: { value: parts.cancel ?? (() => {}), enumerable: false, configurable: true },
    })
    return receipt
  }
  // 会话身份：session.header.id 与 session.id 都必须指向同一会话；不一致就 fail（不猜、不合并）。
  function sessionIdentityOf(agent) {
    const session = agent?.session
    const fromSession = typeof session?.id === 'string' && session.id ? session.id : ''
    const fromHeader = typeof session?.header?.id === 'string' && session.header.id ? session.header.id : ''
    if (fromSession && fromHeader && fromSession !== fromHeader) return { ok: false, reason: `session.header.id=${fromHeader} 与 session.id=${fromSession} 不一致` }
    const id = fromHeader || fromSession
    return id ? { ok: true, sessionId: id } : { ok: false, reason: '请求里没有可识别的主会话（session.header.id 与 session.id 都缺失）', missing: true }
  }
  // 每次（受理、启动前、发通知前）都用同一权威判据重查绑定：专题不变、generation 不变、会话仍是主会话。
  async function recheckBinding(plan) {
    const identity = sessionIdentityOf(plan.agent)
    if (!identity.ok) return { ok: false, step: identity.missing ? 'no-session' : 'session-id-conflict', reason: identity.reason, cancelOnly: true }
    if (identity.sessionId !== plan.sessionId) return { ok: false, step: 'session-changed', reason: `会话标识变化（${plan.sessionId} → ${identity.sessionId}）`, cancelOnly: true }
    if (plan.agent?.session?.header?.parentSession !== undefined && plan.agent?.session?.header?.parentSession !== null) return { ok: false, step: 'child-session', reason: '调用方现在是子会话', cancelOnly: true }
    if (ctx.agents.get(plan.agent.id) !== plan.agent) return { ok: false, step: 'agent-gone', reason: '主会话实例已不在宿主注册表（本轮不转交、不通知）', cancelOnly: true }
    let rows
    try { rows = (await (await loadBoundTopics())(projectRoot, plan.sessionId)) ?? [] }
    catch (error) { return { ok: false, step: 'binding-read-failed', reason: `专题绑定重读失败：${error?.message ?? String(error)}`, cancelOnly: true } }
    const row = (Array.isArray(rows) ? rows : []).find(item => item?.id === plan.topicId)
    if (!row) return { ok: false, step: 'binding-changed', reason: `专题 ${plan.topicId} 的当前有效绑定已不在（可能解绑/换代/任期结束）`, cancelOnly: true }
    if (plan.generation !== null && plan.generation !== undefined && row.generation !== undefined && row.generation !== plan.generation) {
      return { ok: false, step: 'generation-changed', reason: `专题 ${plan.topicId} 代际已变（${plan.generation} → ${row.generation}）`, cancelOnly: true }
    }
    return { ok: true }
  }
  async function planQuestionHandoff(agent, request) {
    const plan = { agent, sessionId: '', topicId: '', generation: null, observerKey: '', childId: '', questions: [], baseId: '', requestId: '', callId: '', received: { count: 0, questionIds: [], textChars: 0, optionCount: 0 } }
    const identity = sessionIdentityOf(agent)
    if (!identity.ok) return { plan, error: receiptError(identity.missing ? 'no-session' : 'session-id-conflict', identity.reason, { silent: true, plan }) }
    plan.sessionId = identity.sessionId
    const lineage = agent?.session?.header?.parentSession
    if (lineage !== undefined && lineage !== null) return { plan, error: receiptError('child-session', '调用方是子会话（header.parentSession 存在），按预期不转交', { silent: true, plan }) }
    plan.questions = normalizeQuestions(request?.questions)
    plan.rawQuestions = rawQuestionsJson(request?.questions)
    plan.received = {
      count: plan.questions.length,
      questionIds: plan.questions.map(question => question.id),
      textChars: plan.questions.reduce((total, question) => total + String(question.text ?? '').length, 0),
      optionCount: plan.questions.reduce((total, question) => total + question.options.length, 0),
    }
    if (!plan.questions.length) return { plan, error: receiptError('empty-questions', '请求没有可转交的问题（questions 为空或全无内容）', { silent: true, plan }) }
    let rows
    try { rows = (await (await loadBoundTopics())(projectRoot, plan.sessionId)) ?? [] }
    catch (error) { return { plan, error: receiptError('binding-read-failed', `专题绑定读取失败：${error?.message ?? String(error)}`, { silent: true, plan }) } }
    const row = (Array.isArray(rows) ? rows : []).find(item => typeof item?.id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(item.id))
    if (!row) return { plan, error: receiptError('topic-unbound', '当前会话没有有效专题绑定（不转交、不自动绑定、不影响主会话）', { silent: true, plan }) }
    plan.topicId = row.id
    plan.generation = row.generation ?? null
    plan.observerKey = handoffKeyOfTopic(plan.topicId)
    const availability = observerAvailability(plan.observerKey)
    plan.childId = availability.childId ?? ''
    if (!availability.ok) return { plan, error: receiptError(availability.step, availability.reason, { retryable: true, plan }) }
    // 池里 durable/entries 条目属于另一个父会话时，pool.run 会走「交接 → 另建新 child」= 派新观察者；
    // 本轮不允许用提问事件去换人/新建，所以直接按边界取消（不派修、不硬发）。
    const parentSessionId = typeof availability.entry.parentSessionId === 'string' ? availability.entry.parentSessionId.replace(/^session-/, '') : ''
    if (parentSessionId && parentSessionId !== plan.sessionId.replace(/^session-/, '')) {
      // 归属不符 = 明确的「观察者不可用」，⛔ 不静默：返回结构化 error + 可见反馈 + 一次派修。
      // 但修复边界写死：⛔ 不许改专题绑定、⛔ 不许强换观察者（那等于绕过 H2 的归属判据）。
      return { plan, error: receiptError('observer-other-parent', `在案观察者 belongs 另一个父会话（${parentSessionId}），本会话不另建、不换人、不硬发。修复时不许更改专题绑定、不许强换观察者`, { silent: false, retryable: false, plan }) }
    }
    if (!observerRoute(agent)) return { plan, error: receiptError('no-model', '观察者无法确定 provider/model（配置与请求头都没有）', { plan }) }
    // 可靠标识优先级：工具事件 callId → 薄桥给的事件 requestId（同一请求对象稳定）→ 本会话内内容派生兜底。
    // ⚠️ 标识必须带**会话 + 专题 + 代际**：handoffEntries 是整个服务实例的全局表，两个绑定会话各自用 call-1
    // 会在表里撞成同一条（拿错 receipt / 互相 settle）。桥侧去重即使带 sessionId 也挡不住服务内部碰撞。
    const callId = typeof request?.wait?.callId === 'string' && request.wait.callId.trim() ? request.wait.callId.trim() : ''
    const requestId = [request?.requestId, request?.forwardingRequestId]
      .find(value => typeof value === 'string' && value.trim() !== '')?.trim() ?? ''
    plan.callId = callId
    plan.requestId = requestId
    const scope = `session=${plan.sessionId}|topic=${plan.topicId}|gen=${plan.generation ?? ''}|`
    plan.baseId = scope + (callId ? `call=${callId}` : requestId ? `request=${requestId}` : `content=${questionFingerprint(plan.sessionId, plan.questions)}`)
    plan.contentFallback = !callId && !requestId
    return { plan, error: undefined }
  }
  // 观察者忙 ⇒ 排队（⛔ 不是故障、⛔ 不换人）：先等同 key 的 FIFO 链，再等 pre-step 那一轮跑完。
  function handoffDelay(entry, ms) {
    return new Promise(resolve => {
      const done = () => {
        if (entry.sleepTimer) { clearTimeout(entry.sleepTimer); entry.sleepTimer = undefined }
        entry.sleepResolve = undefined
        resolve()
      }
      entry.sleepResolve = done
      const timer = setTimeout(done, ms)
      if (typeof timer?.unref === 'function') timer.unref()
      entry.sleepTimer = timer
    })
  }
  function wakeHandoff(entry) {
    try { entry.sleepResolve?.() } catch { /* 唤醒失败不影响取消语义 */ }
  }
  async function waitObserverIdle(observerEntry, entry, budgetMs) {
    const startedAt = Date.now()
    while (observerEntry.busy === true) {
      if (closed || entry.status !== 'waiting') return 'cancelled'
      if (Date.now() - startedAt >= budgetMs) return 'timeout'
      await handoffDelay(entry, HANDOFF_IDLE_POLL_MS)
    }
    return 'idle'
  }
  // 2026-12-04：问题数组的**完整 JSON**（只问题本身，不带 agent/signal），保证 detail/intent/multi_select 等
  // 原服务字段一个不丢（宿主的 userQuestions.ask 会校验 intent.approve/detail）。序列化失败就退回空串。
  function rawQuestionsJson(rawQuestions) {
    try { return JSON.stringify(Array.isArray(rawQuestions) ? rawQuestions : []) } catch { return '' }
  }
  function handoffPrompt(plan, entry) {
    const block = questionBlock(entry.questions)
    return [
      '【主会话正在问真人（ask_user_question 事件即时转交）】这不是给你的决策请求，也不接受你来回答。',
      '⛔ 不要选择任何选项、不要写答案、不要把它当成已获批或用它替你决定下一步；真人已经在 GUI 弹窗里看到同一条问题。',
      '你的角色只有一件：把下面**完整问题与全部选项**（逐字、原顺序、不增删）当作待真人决定的事项记在心里，用于后续轮次判断；',
      '本插件会另行用既有 feishu 通道通知真人，你不需要、也不能自己发消息。',
      `本轮标识：${entry.id}；专题：${plan.topicId}；问题数 ${entry.questions.length}。`,
      '收到后用一句话确认「已登记，未代答」即可，不要输出 JSON、不要写 instruction。',
      '',
      block.text,
      entry.rawQuestions ? '\n问题的完整字段（原样 JSON，含 detail/intent 等任何额外字段，只问题数组、不含 agent/signal）：\n' + entry.rawQuestions : '',
    ].filter(Boolean).join('\n')
  }
  // 可见失败说明：必须**真投递**（followup 进下一轮），只 append 主 agent 本轮看不到（同 repairMessage 的教训）。
  // ⛔ 不改写真人答案、⛔ 不投第二条、⛔ 不改用户可见的提问文本。
  function handoffVisibleNotice(plan, receipt) {
    const value = Object.freeze({
      id: randomUUID(), role: 'user',
      source: { kind: 'goal-observer-error', goalId: '', revision: 0, round: 0, questionHandoff: true, topicId: plan.topicId, observerKey: plan.observerKey, childId: receipt.childId || '', step: receipt.error?.step ?? '' },
      content: [{ type: 'text', text: questionHandoffFailureText(receipt) }],
    })
    let channel = 'append-only'
    try { channel = deliverOnce(plan.agent, value) }
    catch (error) { ctx.logger.warn(`goal-observer 投递提问转交失败说明失败: ${error?.message ?? String(error)}`) }
    return channel
  }
  // 内部错误收口（只此一处）：events.jsonl + 一条**真投递**可见说明 + 一次派修（同 session/topic/step 去重）。
  // ⛔ 不直发飞书兜底；⛔ 不写「已转交」；⛔ 不把派修当恢复（复试才算）。
  async function reportHandoffFailure(plan, receipt) {
    const error = receipt.error ?? {}
    await appendObserverEvent(config, {
      kind: 'question-handoff-failed', id: receipt.id ?? '', sessionId: plan.sessionId, topicId: plan.topicId,
      observerKey: plan.observerKey, childId: receipt.childId ?? '', step: error.step ?? '', reason: error.reason ?? '',
      questionIds: receipt.received?.questionIds ?? [], count: receipt.received?.count ?? 0,
      textChars: receipt.received?.textChars ?? 0, optionCount: receipt.received?.optionCount ?? 0,
    })
    const fingerprint = `${plan.sessionId}\u0000${plan.topicId}\u0000${error.step ?? ''}`
    if (handoffFailureReported.has(fingerprint)) {
      ctx.logger.warn(`goal-observer 提问转交失败（同一步骤已报过一次，不再重复说明/派修）session=${plan.sessionId} step=${error.step ?? ''}`)
      return
    }
    handoffFailureReported.add(fingerprint)
    if (closed || ctx.agents.get(plan.agent?.id) !== plan.agent) return
    const channel = handoffVisibleNotice(plan, receipt)
    const auto = autoDispatchRepair(plan.agent, { goalId: '', revision: 0, round: 0 }, `ask_user_question 事件转交观察者失败：步骤=${error.step ?? ''}；专题=${plan.topicId}；观察者=${plan.observerKey}；childId=${receipt.childId || '(未记录)'}；原因=${error.reason ?? ''}`, {
      scope: `goal-observer:question-handoff:session-${String(plan.sessionId).slice(0, 64)}`,
      original_operation: `ask_user_question 触发的 user-questions/request 事件转交原观察者（专题 ${plan.topicId}，问题 ${receipt.received?.questionIds?.join(',') || '(无)'}）`,
      continue_at: '同一条提问事件重新触发（同一专题同一观察者）并能真实收到完整问题与选项',
    })
    ctx.logger.warn(`goal-observer 提问转交失败 session=${plan.sessionId} topic=${plan.topicId} step=${error.step ?? ''} notice=${channel} auto=${auto.attempted ? (auto.ok ? 'submitted' : auto.reason) : auto.reason}`)
  }
  async function failHandoff(plan, entry, step, reason, options = {}) {
    const receipt = {
      api: QUESTION_HANDOFF_API, ok: false, duplicate: false, id: entry.id, at: Date.now(),
      sessionId: plan.sessionId, topicId: plan.topicId, generation: plan.generation ?? null,
      observerKey: plan.observerKey, childId: entry.childId || plan.childId || '',
      received: plan.received,
      error: { step, reason, silent: false, retryable: options.retryable !== false },
    }
    entry.status = 'failed'
    entry.error = receipt.error
    entry.finishedAt = Date.now()
    wakeHandoff(entry)
    if (!closed) await reportHandoffFailure(plan, receipt)
    entry.resolveSettled({ status: 'failed', ok: false, error: receipt.error })
    return receipt
  }
  // 通知真人：复用既有 feishu **text** 通道（同一发送器），完整原文 + 全部有序选项 + 「回 GUI 回答」。
  // ⛔ 不截断：整条正文超过通道能力（argv 上限）⇒ 明确 failure，绝不允许「截断后标 notified」。
  // ⛔ 不发 card：本路径没有把飞书点击映射回 GUI answer 的路由，按钮会制造「以为已答」的无效入口。
  async function sendQuestionNotice(plan, entry) {
    if (entry.status !== 'running') return
    // 发通知之前再核一次：答复已到达 / 会话与绑定/代际已变 / 观察者换人或失效 ⇒ 取消，不派修。
    if (entry.status !== 'running') return
    const binding = await recheckBinding(plan)
    if (!binding.ok) { cancelHandoff(entry, binding.step); return }
    const availability = observerAvailability(plan.observerKey)
    if (!availability.ok) { cancelHandoff(entry, availability.step); return }
    if (entry.childId && availability.childId && entry.childId !== availability.childId) { cancelHandoff(entry, 'observer-child-changed'); return }
    const payload = questionNotifyPlan(plan.topicId, entry.questions)
    // 2026-12-04（主复核）：spawn(PYTHON_BIN, argv) 默认 shell:false，不经 cmd.exe ⇒ 原文可以直接进 argv。
    // ⛔ 不做 feishuClean（它会把换行压成空格、双引号换成单引号、|&<>^ 换成全角——那就不是完整原文了）。
    const raw = payload.text
    const tooLong = raw.length > QUESTION_ARGV_SAFE_MAX
    entry.noticeChars = raw.length
    if (tooLong) {
      // 通道装不下完整原文 ⇒ 保守取消 + 可见说明；⛔ 不截断、不发半截、⛔ 不自动派修（重试也发不下）。
      entry.error = { step: 'notify-payload-too-long', reason: `完整通知正文 ${raw.length} 字超过 argv 可承载上限（${QUESTION_ARGV_SAFE_MAX}）`, silent: false, retryable: false }
      entry.status = 'cancelled'
      entry.finishedAt = Date.now()
      await appendObserverEvent(config, { kind: 'question-handoff-failed', id: entry.id, sessionId: plan.sessionId, topicId: plan.topicId, observerKey: plan.observerKey, childId: entry.childId || plan.childId || '', step: 'notify-payload-too-long', reason: entry.error.reason, noticeChars: raw.length, questionIds: plan.received?.questionIds ?? [], count: plan.received?.count ?? 0 })
      if (!closed && ctx.agents.get(plan.agent?.id) === plan.agent) handoffVisibleNotice(plan, { id: entry.id, childId: entry.childId, received: plan.received, error: entry.error })
      entry.resolveSettled({ status: 'cancelled', ok: false, error: entry.error })
      return
    }
    // 2026-12-04（主复核 ①）：await 期间真人可能已答复 ⇒ 真正 spawn 之前**同步**再核一次状态与 closed。
    if (closed || entry.status !== 'running') return
    const result = await new Promise(resolve => {
      let settled = false
      const finish = value => { if (settled) return; settled = true; resolve(value) }
      let spawned
      try {
        spawned = spawnQuestionNotice({ ...payload, text: raw }, `askq${String(entry.id).replace(/[^a-zA-Z0-9]/g, '').slice(-8)}`, ctx.logger, receipt => finish({
          ok: receipt?.ok === true && !!receipt?.messageId,
          messageId: receipt?.messageId || '',
          exitCode: Number.isSafeInteger(receipt?.exitCode) ? receipt.exitCode : (Number.isSafeInteger(receipt?.returncode) ? receipt.returncode : null),
          reason: receipt?.reason || receipt?.error || '',
        }))
      } catch (error) {
        finish({ ok: false, messageId: '', exitCode: null, reason: error?.message ?? String(error) })
        return
      }
      // spawnFeishuArgv 失败时会先同步 settle 再返回 false；没 settle 又没起来也要收口，避免悬挂。
      if (spawned === false) finish({ ok: false, messageId: '', exitCode: null, reason: '发送进程未能启动' })
    })
    entry.notify = { channel: 'text', ok: result.ok, messageId: result.messageId, exitCode: result.exitCode, reason: result.reason, at: Date.now() }
    // 送达回执之后、结算之前再核一次：这段时间真人可能已经答复 ⇒ 只记账，不再有第二次发送。
    if (entry.status === 'answered' || entry.status === 'cancelled') {
      await appendObserverEvent(config, { kind: 'question-handoff-answered-after-send', id: entry.id, sessionId: plan.sessionId, topicId: plan.topicId, channel: 'text', ok: result.ok, messageId: result.messageId })
      entry.status = 'answered'
      entry.resolveSettled({ status: 'answered', ok: true, channel: 'text', messageId: result.messageId, exitCode: result.exitCode })
      return
    }
    entry.status = result.ok ? 'notified' : 'failed'
    entry.finishedAt = Date.now()
    if (!result.ok) entry.error = { step: 'notify-send-failed', reason: result.reason || '发送未确认/失败', silent: false, retryable: true }
    await appendObserverEvent(config, {
      kind: result.ok ? 'question-handoff-notified' : 'question-handoff-failed', id: entry.id, sessionId: plan.sessionId,
      topicId: plan.topicId, observerKey: plan.observerKey, childId: entry.childId || plan.childId || '',
      channel: 'text', messageId: result.messageId, exitCode: result.exitCode, reason: result.reason,
      noticeChars: entry.noticeChars, step: result.ok ? '' : 'notify-send-failed',
      questionIds: plan.received?.questionIds ?? [], count: plan.received?.count ?? 0,
    })
    if (!result.ok) {
      const receipt = { api: QUESTION_HANDOFF_API, id: entry.id, sessionId: plan.sessionId, topicId: plan.topicId, observerKey: plan.observerKey, childId: entry.childId || plan.childId || '', received: plan.received, error: entry.error }
      if (!closed) await reportHandoffFailure(plan, receipt)
    } else {
      ctx.logger.info(`goal-observer 提问已通知真人 ask=${entry.id} topic=${plan.topicId} channel=text messageId=${result.messageId} chars=${entry.noticeChars}`)
    }
    entry.resolveSettled({ status: entry.status, ok: result.ok, channel: 'text', messageId: result.messageId, exitCode: result.exitCode, error: entry.error })
  }
  async function deliverHandoff(plan, entry) {
    if (closed) { entry.status = 'cancelled'; entry.resolveSettled({ status: 'cancelled', ok: false, reason: 'plugin-closed' }); return }
    if (entry.status !== 'queued') return
    // 启动观察者之前同样按当前绑定/代际/会话重核（受理与启动之间可能解绑、换代或换会话）。
    const binding = await recheckBinding(plan)
    if (!binding.ok) { cancelHandoff(entry, binding.step); return }
    // ⚠️ await 期间真人可能已经答复（settle 把状态置 answered）⇒ 不许无条件改成 waiting 覆盖它。
    if (closed || entry.status !== 'queued') return
    const availability = observerAvailability(plan.observerKey)
    if (!availability.ok) { await failHandoff(plan, entry, availability.step, availability.reason); return }
    const route = observerRoute(plan.agent)
    if (!route) { await failHandoff(plan, entry, 'no-model', '观察者无法确定 provider/model（配置与请求头都没有）', { retryable: false }); return }
    entry.childId = availability.childId
    entry.status = 'waiting'
    // 忙 = 排队（⛔ 不是故障、⛔ 不换人、⛔ 不派修）。等待有界；超界按**取消**收口（取消不是失败）。
    // pool.run 内部还会先 await resolvePendingStop 等异步步骤，pre-step 可能在那段空隙抢到 busy ⇒
    // 抛「同一子会话已有任务运行」时回到本循环重新等空闲（同 key FIFO 由 handoffChainByKey 保证），不计失败。
    const busyBudget = Math.max(180000, config.timeoutMs * 3)
    for (let attempt = 0; attempt < 64; attempt++) {
      if (closed || entry.status !== 'waiting') return
      const idle = await waitObserverIdle(availability.entry, entry, busyBudget)
      if (idle === 'cancelled') return
      if (idle === 'timeout') { cancelHandoff(entry, 'observer-busy-wait-exceeded'); return }
      if (closed || entry.status !== 'waiting') return
      const recent = await recheckBinding(plan)
      if (!recent.ok) { cancelHandoff(entry, recent.step); return }
      // ⚠️ 同上：这一段 await 里真人可能已答复 ⇒ 复检状态后再置 running，不覆盖 answered。
      if (closed || entry.status !== 'waiting') return
      entry.status = 'running'
      try {
        // ⚠️ 不 abort 这一轮：abort 会让池 retire 该 child（等于换人）。答复只取消「尚未发出」的通知。
        // ⚠️ allowReplacement:false + requireExistingSessionId：池里若要到「停旧 child / 建新 child」的换代点，
        // 必须在 stopForReplace/startContinuable 之前抛 NO_REPLACEMENT —— 否则等于用提问事件换掉原观察者。
        const result = await pool.run({ parent: plan.agent, key: plan.observerKey, prompt: handoffPrompt(plan, entry), timeoutMs: config.timeoutMs, agentOptions: route, allowReplacement: false, requireExistingSessionId: entry.childId })
        entry.observerReplyChars = String(result?.output ?? '').length
        if (result?.sessionId) entry.childId = result.sessionId
        await appendObserverEvent(config, { kind: 'question-handoff-forwarded', id: entry.id, sessionId: plan.sessionId, topicId: plan.topicId, observerKey: plan.observerKey, childId: entry.childId, turn: result?.turn ?? null, replyChars: entry.observerReplyChars, attempts: attempt + 1 })
        // 复用既有身份落盘点（不另立队列）：把这一轮真实 turns/history/busy 写回 identity.json，
        // 免得插件重载后预算回退到上一轮（同一 childId 继续用）。
        try { await persistIdentities(pool, config, ctx.logger) } catch (error) { ctx.logger.warn(`goal-observer 提问转交后身份落盘失败（不影响本轮转交）: ${error?.message ?? String(error)}`) }
        break
      } catch (error) {
        if (isBusyError(error)) { entry.status = 'waiting'; entry.busyRetries = (entry.busyRetries ?? 0) + 1; continue }
        const step = isUnconfirmedStop(error) ? 'observer-unavailable' : isHandoverHold(error) ? 'observer-handoff-hold' : isNoReplacement(error) ? 'observer-no-replacement' : 'observer-run-failed'
        // 「不能保持原观察者」是真实不可用：结构化 error + 可见反馈，⛔ 不静默取消、⛔ 不换人、⛔ 不扩预算。
        // 派修文本里写死约束（不许换观察者 / 不许扩大预算 / 不许自动 resume），避免修复子会话把边界修掉。
        await failHandoff(plan, entry, step, step === 'observer-no-replacement'
          ? `不能保持原观察者：本轮禁止替换或新建观察者，所以这条提问事件没有转交、也没有通知（${error?.message ?? String(error)}）。⛔ 修复时不许更换观察者、不许扩大轮次/历史预算、不许自动 resume；只修转交链路或如实报告边界`
          : `转交原观察者失败：${error?.message ?? String(error)}`)
        return
      }
    }
    if (entry.status === 'waiting') { cancelHandoff(entry, 'observer-busy-wait-exceeded'); return }
    if (closed) return
    // 「答复在 run 中到达 ⇒ 绝不发送」：run 结束后、发通知前再核一次状态。
    if (entry.status !== 'running') return
    await sendQuestionNotice(plan, entry)
  }
  function enqueueHandoff(plan, entry) {
    const key = plan.observerKey
    const previous = handoffChainByKey.get(key) ?? Promise.resolve()
    const run = () => deliverHandoff(plan, entry)
    const chain = previous.then(run, run).then(() => undefined, () => undefined)
    handoffChainByKey.set(key, chain)
    const cleanup = () => { if (handoffChainByKey.get(key) === chain) handoffChainByKey.delete(key) }
    chain.then(cleanup, cleanup)
  }
  function pruneHandoffs() {
    const now = Date.now()
    for (const [id, entry] of handoffEntries) {
      if (['queued', 'waiting', 'running'].includes(entry.status)) continue
      if (now - (entry.finishedAt ?? entry.at ?? 0) > HANDOFF_RETENTION_MS) handoffEntries.delete(id)
    }
    while (handoffEntries.size > HANDOFF_MAX_ENTRIES) {
      const oldest = [...handoffEntries.entries()].filter(([, entry]) => !['queued', 'waiting', 'running'].includes(entry.status)).sort((a, b) => (a[1].at ?? 0) - (b[1].at ?? 0))[0]
      if (!oldest) break
      handoffEntries.delete(oldest[0])
    }
  }
  // 真人答复该题 ⇒ 取消同题**尚未发出**的通知；已发出的只记账，不再发第二条。
  // ⛔ 不写答案内容、⛔ 不当作批准、⛔ 不把该答复扩用到其它题。
  function settleHandoff(entry, answer, reason) {
    if (!entry) return
    // timed 模式前台到期（{pending:true,callId}）**不是**真人答复：问题仍可回答，之后可能经 user-question-reply 回答。
    // ⇒ 不当作已答、不取消通知，只记账；真正的答复由调用方稍后再调 settle() 或 cancel()。
    if (answer?.pending === true) {
      entry.pendingForeground = true
      void appendObserverEvent(config, { kind: 'question-handoff-pending', id: entry.id, sessionId: entry.sessionId, topicId: entry.topicId, callId: entry.callId, phase: entry.status })
      return
    }
    if (entry.settledFlag) return
    entry.settledFlag = true
    entry.answeredAt = Date.now()
    const previousStatus = entry.status
    const answers = Array.isArray(answer?.answers) ? answer.answers : []
    entry.answerShape = {
      count: answers.length,
      answeredIds: answers.map(item => String(item?.id ?? '')),
      selectedTotal: answers.reduce((total, item) => total + (Array.isArray(item?.selected) ? item.selected.length : 0), 0),
      customCount: answers.filter(item => typeof item?.custom === 'string' && item.custom !== '').length,
    }
    entry.status = 'answered'
    entry.finishedAt = Date.now()
    const cancelledSend = previousStatus === 'queued' || previousStatus === 'waiting'
    if (cancelledSend) wakeHandoff(entry)
    void appendObserverEvent(config, { kind: 'question-handoff-answered', id: entry.id, sessionId: entry.sessionId, topicId: entry.topicId, phase: previousStatus, cancelledSend, reason: reason || 'human-answered', answerShape: entry.answerShape })
    entry.resolveSettled({ status: 'answered', ok: true, cancelled: cancelledSend, phase: previousStatus })
  }
  function cancelHandoff(entry, reason) {
    if (!entry) return
    const previousStatus = entry.status
    if (['notified', 'failed', 'answered', 'cancelled'].includes(previousStatus)) { entry.settledFlag = true; return }
    entry.status = 'cancelled'
    entry.finishedAt = Date.now()
    wakeHandoff(entry)
    void appendObserverEvent(config, { kind: 'question-handoff-cancelled', id: entry.id, sessionId: entry.sessionId, topicId: entry.topicId, phase: previousStatus, reason: reason || 'cancelled' })
    entry.resolveSettled({ status: 'cancelled', ok: false, error: { step: 'cancelled', reason: reason || 'cancelled', silent: true, retryable: false } })
  }
  function handoffReceipt(plan, entry, duplicate) {
    return decorateReceipt({
      api: QUESTION_HANDOFF_API, ok: true, duplicate, id: entry.id, at: entry.at,
      sessionId: plan.sessionId, topicId: plan.topicId, generation: plan.generation, observerKey: plan.observerKey, childId: entry.childId || plan.childId,
      requestId: plan.requestId, callId: plan.callId, received: plan.received,
    }, {
      status: () => entry.status,
      settled: entry.settled,
      settle: answer => settleHandoff(entry, answer),
      cancel: reason => cancelHandoff(entry, reason),
    })
  }
  // 服务入口：**快速返回回执**（只做受理与静态检查，不等模型、不等飞书），转交与通知在后台按同 key FIFO 链推进。
  // ⚠️ 预检本身抛异常时不在这里吞成「无人负责的 ok:false」——直接上抛，由调用方（薄桥）统一走它的
  //    catch / 可见反馈 / 一次派修（薄桥已有这条路径，避免两层重复反馈）。
  async function notifyQuestion(agent, request) {
    const { plan, error } = await planQuestionHandoff(agent, request)
    if (error) {
      // 预检失败也是「观察者不可用」：非 silent 的一律走同一处收口（可见说明 + 一次派修），
      // 让主会话当场就知道这条提问没有转交；silent 的（未绑定/子会话/读库失败/非本项目）完全无痕。
      if (error.error?.silent !== true && !closed) await reportHandoffFailure(plan, error)
      return error
    }
    pruneHandoffs()
    const existing = handoffEntries.get(plan.baseId)
    // 内容派生标识只对**未完成**的同一请求去重：同一会话之后的独立重问（相同 question.id + 全文）必须能再次转交，
    // 不能被内容 hash 永久吞掉。callId / requestId 标识才是「同一请求无论重放几次都只转交一次」。
    const stillActive = existing && ['queued', 'waiting', 'running'].includes(existing.status)
    if (existing && (stillActive || !plan.contentFallback)) {
      void appendObserverEvent(config, { kind: 'question-handoff-dedup', id: plan.baseId, sessionId: plan.sessionId, topicId: plan.topicId, status: existing.status, identity: plan.callId ? 'callId' : plan.requestId ? 'requestId' : 'content' })
      ctx.logger.info(`goal-observer 提问转交去重（同一标识已受理）id=${plan.baseId} topic=${plan.topicId} status=${existing.status}`)
      return handoffReceipt(plan, existing, true)
    }
    let resolveSettled
    const settled = new Promise(resolve => { resolveSettled = resolve })
    const entry = {
      id: plan.baseId, sessionId: plan.sessionId, topicId: plan.topicId, generation: plan.generation, observerKey: plan.observerKey,
      childId: plan.childId, questions: plan.questions, rawQuestions: plan.rawQuestions, callId: plan.callId, requestId: plan.requestId, at: Date.now(), status: 'queued',
      resolved: false, resolveSettled: value => { if (!entry.resolved) { entry.resolved = true; resolveSettled(value) } },
      settled, sleepResolve: undefined, sleepTimer: undefined, settledFlag: false,
    }
    handoffEntries.set(entry.id, entry)
    enqueueHandoff(plan, entry)
    void appendObserverEvent(config, {
      kind: 'question-handoff-accepted', id: entry.id, sessionId: plan.sessionId, topicId: plan.topicId,
      generation: plan.generation, observerKey: plan.observerKey, childId: plan.childId,
      questionIds: plan.received.questionIds, count: plan.received.count, textChars: plan.received.textChars,
      optionCount: plan.received.optionCount, api: QUESTION_HANDOFF_API,
      identity: plan.callId ? 'callId' : plan.requestId ? 'requestId' : 'content',
    })
    ctx.logger.info(`goal-observer 提问转交已受理 id=${entry.id} session=${plan.sessionId} topic=${plan.topicId} questions=${plan.received.count} options=${plan.received.optionCount} chars=${plan.received.textChars}`)
    return handoffReceipt(plan, entry, false)
  }
  // 2026-11-27：观察者自身故障时，把「维修任务」明确交给主 agent，而不是只丢一句话。
  // 2026-12-02：任务内容改成「走 framework_repair 派独立修复子会话」，不再要求主 agent 自己边查边修。
  // 三条边界写死在文本里：可自修先修；只有真需人才走既有飞书；原生 goal 继续、不授新权、human pause 优先。
  // 2026-11-27（主复核修）：这条消息要像正常观察指令一样**进本次 enter decision 的 messages**——append 只写会话记录、
  // 不投递，光靠它主 agent 本轮看不到维修任务。appendRepairRecord 只作为「已经调用过 next()／无法注入」时的退路。
  function repairMessage(source, reason, state, auto) {
    const previous = state.lastFailure && state.lastFailure.failures > 1
      ? `\n上一次故障：连续第 ${state.lastFailure.failures} 次（${clipped(String(state.lastFailure.reason ?? ''), 200)}）`
      : ''
    const autoText = auto?.attempted === true
      ? (auto.ok === true
        ? '本插件已把同一问题提交给宿主 frameworkRepair 服务（wait:false，只启动不等待；案件 id 用 framework_repair action=list 查）。'
        : `自动派工没成功：${auto.reason}`)
      : `本插件没有自动派工：${auto?.reason ?? 'frameworkRepair 服务不可用'}。`
    const value = {
      id: randomUUID(), role: 'user',
      source: { kind: 'goal-observer-error', goalId: source.goalId, revision: source.revision, round: source.round },
      content: [{ type: 'text', text: `【观察者故障·交主 agent 派独立修复子会话】本轮没有观察者指令，按原计划继续推进。\n出了什么：${reason}${previous}\n${autoText}\n你要做的：用宿主工具 \`framework_repair\`（action=submit）提交这次的原失败操作、错误原文与修复范围；它会派一个**真实独立修复子会话**先搜仓库代码/工具/文档，复用优先，缺实现才改，自己跑测试并按契约结构化回传。⛔ 不要只写「下一轮再看观察者是否恢复」，也不要自己边查边改来冒充修复子会话。子会话测试通过且证据核验后也只到 ready-for-parent-retry：你用原失败操作复试，再调 action=retry_result 登记；复试仍失败就把新证据交回同一子会话（同 problemKey 复用同一 child）。接口与边界见 \`install/dsh-framework-repair/README.md\`；宿主没有这个服务时它会如实拒绝，那时才退回看宿主日志、核配置与材料路径。不要停下来等观察者。只有真实的边界决策才用既有飞书动作问人。普通本地核账、排错和测试不占用问人通道。准备只在指向具体实验障碍时才算工作。已授权的实验在条件满足时直接跑并核验产物。沉默只放权推进，不批准申请。问完继续已授权工作，只隔离缺授权的动作。\n边界：goal 保持 active/armed，原生续接继续；本条不授予任何新权限；用户叫停与暂停优先——不得因这条提示 resume 或重启已暂停的 goal，也不得据此跳过高风险动作的登记与审批；⛔ 不改 profile、不动专题、不连远端。` }],
    }
    return Object.freeze(value)
  }
  function appendRepairRecord(agent, message) {
    try {
      agent.session.append('user/message', message, { surfaceOp: 'append' })
    } catch (error) {
      ctx.logger.warn(`goal-observer 写入维修任务失败 session=${agent.id}: ${error?.message ?? String(error)}`)
    }
  }
  // 2026-11-27（第六批 · P2-1 闭合）：安全保持要有一次**可见说明**，否则 main/UI 分不清「观察者安全保持」与
  // 「本轮观察者没意见」。走既有 goal-observer-error 记录（客户端插件会渲染），文本只说事实与边界：
  // 无法确认旧 childId 已停止、不会继续调用/重建、主执行按既有授权继续、需人工核查、重载不清除未确认记录。
  // ⛔ 不复用 repairMessage 的「交主 agent 维修」文本（这不是可自修的普通故障）；⛔ 不承诺确认后只 reload 就恢复；
  // ⛔ 不授权任何动作。只在首次 hold 调一次（调用方用 heldStops 保证只一次、且注入与 append 只取一条路径）。
  function holdMessage(source, childId) {
    const value = {
      id: randomUUID(), role: 'user',
      source: { kind: 'goal-observer-error', goalId: source.goalId, revision: source.revision, round: source.round },
      content: [{ type: 'text', text: `【观察者安全保持】观察者进入安全保持：无法确认旧子会话 childId=${childId || '未记录'} 是否已停止；不会继续调用/重建该观察者，主执行仍按既有授权继续。恢复路径：下一轮先用宿主本进程的 agents/sessions 注册表核该 child 还有没有活运行时。核不到活运行时 ⇒ 记已确认停止，并沿用同一 childId 恢复观察，结论本轮写回 identity.json。仍有活运行时 ⇒ 只有该会话的精确活 agent 能让宿主真的 interrupt 加 drain 成功才换新 childId，否则继续保持。注册表不可用或写盘失败 ⇒ 保持不动，下一轮再试。这是本进程的权威答案：同一 profile 另开宿主进程时看不到对方内存里的活 child，仍需人工核查。本条不授新权，不自动新建、不开机、不付款、不暂停或 resume goal。` }],
    }
    return Object.freeze(value)
  }
  // 2026-11-29（跨主会话接手）：换主会话后确认不了旧观察者已停时，只说明一次事实与边界，不复用「停止未确认」措辞
  // （那会让人以为又出了同样的故障）。⛔ 不授新权、不承诺自动恢复、不催人做实验之外的事。
  function handoverMessage(source, childId, reason) {
    const value = {
      id: randomUUID(), role: 'user',
      source: { kind: 'goal-observer-error', goalId: source.goalId, revision: source.revision, round: source.round },
      content: [{ type: 'text', text: `【观察者未交接】这个专题换了主会话，但旧观察者 childId=${childId || '未记录'} 仍有活运行时，本会话无权停它，所以本轮没有观察者指令；主执行仍按既有授权继续。原因：${String(reason ?? '').slice(0, 300)}。这不是新的故障，是宿主的会话归属边界：一个子会话只归创建它的那个主会话，插件改不了这个归属。处理方式：关掉旧主会话（或让它把自己的观察者停掉）之后，本会话下一轮会核到旧 child 已无活运行时，自动另建一个观察者，历史与轮次预算照旧接着走，不重置次数。本条不授新权，不自动新建、不开机、不付款、不暂停或 resume goal。` }],
    }
    return Object.freeze(value)
  }
  // 既有 session.append 退路：只用在本轮 next 已经调用过 / 注不进 decision.messages 时，和注入二者只取其一。
  function appendHoldRecord(agent, message) {
    try {
      agent.session.append('user/message', message, { surfaceOp: 'append' })
    } catch (error) {
      ctx.logger.warn(`goal-observer 写入安全保持提示失败 session=${agent.id}: ${error?.message ?? String(error)}`)
    }
  }
  // ══ 2026-11-28 问人链路：每条 ask 独立 askId / timer / 回执，跨普通 goal 轮存活 ══
  // 与旧实现的差别（对应实测缺陷）：①不再只有一个 state.ask——新 ask 不会清掉旧 ask 的 timer；
  // ②同题去重按**单条**问题（不是整个 ask 数组），重复只合并更严类别、不重发、不重置窗口；
  // ③每条回执单独记，迟到回执只记账，不补发、不补批、不重设 timer；④取消（真人输入/暂停/换 revision/
  // 卸载）都写 events，且**不是批准**。
  const askSeconds = () => Math.max(1, Math.round(config.askTimeoutMs / 1000))
  const TIMEOUT_KIND = 'goal-observer-ask-timeout'
  function askLabelFor(goal, source) {
    return (topicOf(goal?.objective, config.objectivePrefix) ?? String(source.goalId)).slice(0, 32)
  }
  function normalizeAskText(value) {
    return String(value ?? '').replace(/\s+/g, ' ').trim()
  }
  function askIdFor(label, source, q, options) {
    // 稳定 askId 纳入 goalId/revision、规范化问题文本与**实际发出的有序选项**：同 q 但 options/默认项不同的
    // 是两个不同事项，不能互相去重；同题（同 q 同 options）跨普通轮才是同一 askId。
    const optionsKey = (options ?? []).join('\u0001')
    const hash = createHash('sha256').update(`${label}\u0000${source.goalId}\u0000${source.revision}\u0000${normalizeAskText(q)}\u0000${optionsKey}`).digest('hex').slice(0, 12)
    return `ask-${hash}`
  }
  // 发送失败是否**已确认**（才允许回退一次 text）：非零 exit 或 spawn/error 明确失败。
  // exit 0 但无 message_id / 解析失败属「未知」——⛔ 不补发第二条，也不重设 timer。
  function sendFailureConfirmed(result) {
    if (!result || result.ok === true) return false
    if (Number.isSafeInteger(result.exitCode) && result.exitCode !== 0) return true
    if ((result.exitCode === null || result.exitCode === undefined) && result.error) return true
    return false
  }
  // 事件串行落盘；chain 解析为「至今所有 ask 事件都写成功」的布尔值。落盘失败只影响该条是否可自动默认。
  function queueAskEvent(entry, record) {
    const run = async okSoFar => {
      const result = await appendObserverEvent(config, { askId: entry?.id ?? '', ...record })
      if (!result.ok) ctx.logger.warn(`goal-observer ask 事件落盘失败（只禁该条自动默认，不影响普通 goal）: ${result.error} askId=${entry?.id ?? ''}`)
      return okSoFar && result.ok
    }
    entry.persistChain = (entry.persistChain ?? Promise.resolve(true)).then(run, run).catch(() => false)
    return entry.persistChain
  }
  function askDeliveryState(entry) {
    if ((entry.delivery ?? []).some(item => item.ok === true && item.messageId)) return 'delivered'
    // 还有发送未结算（典型：card 确认失败后已回退 text，但 text 还没 close）⇒ 不能推断最终失败，只能算 unknown。
    if ((entry.pendingSends ?? 0) > 0) return 'unknown'
    // 只有**明确非零 exit / spawn error**（failureConfirmed）才算 failed；exit0 无 message_id、解析失败、
    // 回执相互矛盾一律 unknown——事实不能升级成「发送失败」，两者都同样不自动默认。
    if ((entry.delivery ?? []).some(item => item.failureConfirmed === true)) return 'failed'
    return 'unknown'
  }
  function askReceiptLine(entry) {
    const okItem = (entry.delivery ?? []).find(item => item.ok === true && item.messageId)
    if (okItem) return `飞书回执 message_id=${okItem.messageId}（channel=${okItem.channel}）`
    const last = (entry.delivery ?? []).at(-1)
    if (last) return `飞书未确认送达（channel=${last.channel} exit=${last.exitCode ?? 'n/a'} message_id=${last.messageId || '缺失'} 原因=${last.reason || '未知'}）`
    return '飞书未确认送达（没有收到回执）'
  }
  // 「已知上界」：不替主 agent 做财务判断——只回述问题/选项里出现过的金额，明确「范围以原文为准、不推定哪个是上界」。
  function knownBoundText(entry) {
    const scan = `${entry.sentQ} ${(entry.options ?? []).join(' ')}`
    const hits = scan.match(/(?:¥|￥|\$)?\s*\d+(?:\.\d+)?\s*(?:元|块|美元|美刀|usd|cny|rmb)/gi) ?? []
    const distinct = [...new Set(hits.map(hit => hit.trim()))].slice(0, 6)
    return distinct.length
      ? `问题/选项里出现的金额：${distinct.join('、')}（范围以问题原文为准；插件不推定哪个是上界，也不得据此扩大范围）`
      : '问题中未出现金额/范围（不推定新的额度，不批准该事项）'
  }
  function askScopeText(entry) {
    const options = entry.options?.length ? entry.options.join(' / ') : '无选项'
    return `askId=${entry.id}；选项=${options}；${knownBoundText(entry)}；${askReceiptLine(entry)}`
  }
  // 沉默只产生推进指令。allowed 始终 false，不作为任何申请的批准凭据。
  function askOutcome(entry, persisted) {
    const base = `askId=${entry.id} 问题（实际发出文本）：${entry.sentQ}`
    let verdict = 'delegated-progress'
    let reason = '已确认送达。未收到回复，沉默表示放权推进，不是批准申请。'
    if (entry.submit) { verdict = 'submit-denied'; reason = '线上提交类按未批，永不代批。' }
    else if (entry.restart) { verdict = 'restart-denied'; reason = '重启授权类需你本人确认，永不代批。' }
    else if ((entry.unparsedOptions ?? 0) > 0) { verdict = 'unparsed-conservative'; reason = '选项不可解析，不批准申请。主 agent 修复选项表达。' }
    else if (entry.payloadTruncated) { verdict = 'payload-truncated'; reason = '实际发出的文本/选项被截断，未发出的条件不算获批。主 agent 修复通道。' }
    else if (askDeliveryState(entry) !== 'delivered') {
      const failed = askDeliveryState(entry) === 'failed'
      verdict = failed ? 'delivery-failed' : 'delivery-unknown'
      reason = `${failed ? '送达失败' : '送达未确认'}，不把沉默当授权。申请未获批准，交主 agent 修通道。`
    } else if (persisted === false) { verdict = 'persist-failed'; reason = '问人记录落盘失败，不批准申请。主 agent 修复记录。' }
    return { allowed: false, continueWork: true, selectedOption: null, verdict,
      text: `${base}。${reason} 不自动选择任何按钮，不默认 hold。${CONTINUE_AUTHORIZED_WORK}` }
  }
  function pendingAskView(state) {
    return [...state.asks.values()]
      .filter(entry => entry.status === 'pending')
      .slice(0, 12)
      .map(entry => ({
        askId: entry.id,
        q: entry.sentQ,
        options: entry.options,
        defaultMode: 'delegated-progress',
        submit: entry.submit === true,
        restart: entry.restart === true,
        requiresHuman: entry.requiresHuman === true,
        delivery: askDeliveryState(entry),
        round: entry.round,
        createdAt: entry.createdAt,
        windowEndsAt: entry.deadlineAt || null,
      }))
  }
  function pruneSettledAsks(state) {
    const now = Date.now()
    for (const [fingerprint, entry] of state.asks) {
      if (entry.status === 'pending') continue
      if (now - (entry.settledAt ?? 0) > ASK_DEDUPE_MS * 2) state.asks.delete(fingerprint)
    }
  }
  function setAskTimer(agent, entry, at) {
    if (entry.timer) { clearTimeout(entry.timer); entry.timer = undefined }
    entry.deadlineAt = at
    const delay = Math.max(1, at - Date.now())
    entry.timer = setTimeout(() => { entry.timer = undefined; void onAskTimeout(agent, entry) }, delay)
    if (typeof entry.timer?.unref === 'function') entry.timer.unref()
  }
  function settleAsk(state, entry, status, reason) {
    if (entry.status !== 'pending') return Promise.resolve(false)
    if (entry.timer) { clearTimeout(entry.timer); entry.timer = undefined }
    entry.status = status
    entry.settleReason = reason
    entry.settledAt = Date.now()
    return queueAskEvent(entry, {
      kind: 'ask-cancelled', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision,
      round: entry.round, status, reason, payloadTruncated: entry.payloadTruncated === true,
      allowed: false,
    })
  }
  // 取消只记「取消/非批准」；⛔ 不发第二条、不补 timer、不把旧问题补批。
  function cancelAskEntry(state, entry, status, reason) {
    return settleAsk(state, entry, status, reason)
  }
  // 普通 goal/changed / activation-changed 都走这里：只有 id/revision/phase/activation 变了才失效；
  // 轮数更新（普通轮）**不动** timer。
  function reconcilePendingAsks(agent, state) {
    const goal = ctx.goals.get(agent)
    for (const entry of state.asks.values()) {
      if (entry.status !== 'pending') continue
      if (closed) { void cancelAskEntry(state, entry, 'cancelled', 'plugin-closed'); continue }
      if (!goal) { void cancelAskEntry(state, entry, 'cancelled', 'goal-gone'); continue }
      if (entry.goalId !== goal.id) { void cancelAskEntry(state, entry, 'cancelled', 'goal-changed'); continue }
      if (entry.revision !== goal.revision) { void cancelAskEntry(state, entry, 'cancelled', 'revision-changed'); continue }
      if (goal.phase !== 'active') { void cancelAskEntry(state, entry, 'cancelled', 'goal-paused'); continue }
      if (goal.activation !== 'armed') { void cancelAskEntry(state, entry, 'cancelled', 'goal-disarmed'); continue }
    }
  }
  // 真人输入：取消当时所有 pending（CPU 内存状态），留 handled/cancel 审计，**不当作无限批准**；
  // 之后同题若再被问，pending 已不在，会重新进入 pending（不会无声永久去重成无状态）。
  function markHumanInput(agent, state) {
    // 真人发言优先：本 goal 生命周期内先前的插件 timeout 结论一并作废（队列里尚未消费的也不执行）。
    state.goalEpoch = (state.goalEpoch ?? 0) + 1
    for (const entry of state.asks.values()) {
      if (entry.status === 'pending') void cancelAskEntry(state, entry, 'handled', 'human-input')
    }
  }
  function recordSendResult(agent, state, entry, channel, result, after) {
    const at = Date.now()
    const ok = result?.ok === true && !!result?.messageId
    entry.pendingSends = Math.max(0, (entry.pendingSends ?? 0) - 1)
    const item = {
      channel,
      ok,
      failureConfirmed: sendFailureConfirmed(result),
      exitCode: Number.isSafeInteger(result?.exitCode) ? result.exitCode : null,
      returncode: Number.isSafeInteger(result?.returncode) ? result.returncode : null,
      messageId: result?.messageId || '',
      reason: result?.reason || result?.error || '',
      at,
    }
    entry.delivery.push(item)
    void queueAskEvent(entry, {
      kind: 'ask-send', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round,
      channel, ok, exitCode: item.exitCode, returncode: item.returncode, messageId: item.messageId,
      reason: item.reason, payloadTruncated: entry.payloadTruncated === true,
    })
    if (ok && entry.status === 'pending') {
      entry.deliveryMessageId = item.messageId
      entry.deliveredConfirmedAt = at
      // 2026-11-28（独立审阅）：默认窗口从「该条确认送达」起算（不是从 spawn/创建起算），慢发送不得缩短
      // 真人窗口；只允许把 deadline 往后推，绝不提前。迟到成功（条目已非 pending）只记账、不补批。
      const deadline = at + config.askTimeoutMs
      if (!entry.deadlineAt || deadline > entry.deadlineAt) setAskTimer(agent, entry, deadline)
    }
    try { after?.() } catch (error) { ctx.logger.warn(`goal-observer ask 回执处理异常: ${error?.message ?? String(error)}`) }
  }
  function sendAskChannels(agent, state, entry, seconds, decisionId, shortCode) {
    if (entry.status !== 'pending') return
    entry.pendingSends = entry.pendingSends ?? 0
    try {
      if (!entry.options.length) {
        entry.pendingSends++
        spawnAskText(entry, seconds, ctx.logger, result => recordSendResult(agent, state, entry, 'text', result))
        return
      }
      const sent = spawnAskCard(entry, decisionId, shortCode, ctx.logger, result => {
        recordSendResult(agent, state, entry, 'card', result, () => {
          if (entry.status !== 'pending') return // 取消/卸载后迟到的回执：只记结果，不补发
          // 2026-11-28（独立审阅）：只有**确认失败**（非零 exit / spawn error）才回退一次 text；
          // exit 0 但无 message_id / 解析失败属「未知」——不补发第二条，也不重设 timer。
          if (!sendFailureConfirmed(result)) return
          if (entry.fallbackDone) return
          entry.fallbackDone = true
          entry.pendingSends++
          ctx.logger.warn(`goal-observer 卡片确认失败，回退一次文本 askId=${entry.id} reason=${result?.reason || 'unknown'}`)
          spawnAskText(entry, seconds, ctx.logger, fallbackResult => recordSendResult(agent, state, entry, 'text-fallback', fallbackResult))
        })
      })
      // 只有「连进程都没起来」（同步抛错）才在这里立刻回退；异步失败交给 onSettle。
      if (!sent && entry.status === 'pending' && !entry.fallbackDone) {
        entry.fallbackDone = true
        entry.pendingSends++
        spawnAskText(entry, seconds, ctx.logger, result => recordSendResult(agent, state, entry, 'text-fallback', result))
      }
    } catch (error) {
      ctx.logger.warn(`goal-observer ask 发送异常 askId=${entry.id}: ${error?.message ?? String(error)}`)
      void queueAskEvent(entry, { kind: 'ask-send-error', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, reason: error?.message ?? String(error) })
    }
  }
  function sendAsks(agent, source, ask) {
    const state = stateFor(agent)
    const seconds = askSeconds()
    const goal = ctx.goals.get(agent)
    if (goal && Number.isSafeInteger(goal.roundsStarted) && goal.roundsStarted > source.round) {
      ctx.logger.info(`goal-observer ask 过期（roundsStarted=${goal.roundsStarted} > round=${source.round}），本轮不发 session=${agent.id}`)
      void appendObserverEvent(config, { kind: 'ask-suppressed', askId: '', goalId: source.goalId, revision: source.revision, round: source.round, reason: 'stale-round', count: ask.length })
      return
    }
    const label = askLabelFor(goal, source)
    pruneSettledAsks(state)
    ask.forEach((item, index) => {
      const q = String(item?.q ?? '').trim()
      if (!q) return
      const fullCleaned = feishuClean(q, 1000000)
      const sentQ = feishuClean(q, ASK_QUESTION_TEXT_MAX)
      // payloadTruncated：解析层截断、选项截断、或实际发出的问句被截断三者之一。
      // 截断后「未发出的尾部条件」不能算获批 ⇒ 该条保守不自动默认。
      const payloadTruncated = item.qTruncated === true || item.optionsTruncated === true || fullCleaned !== sentQ
      // 同题 = 同 label + 同规范化问题 + 同**有序选项**（默认项不同就是不同事项，不能互相去重）。
      const optionsKey = (item.options ?? []).join('\u0001')
      const fingerprint = `${label}\u0000${normalizeAskText(q)}\u0000${optionsKey}`
      const id = askIdFor(label, source, q, item.options ?? [])
      // 把「实际发出的文本」挂回条目引用（observation / 问人提示都以它为准）。
      item.sentQ = sentQ
      const existing = state.asks.get(fingerprint)
      if (existing && existing.status === 'pending') {
        // 同题已在未决：不重发、不重置窗口；只把更严类别并进来（submit/restart/unparsed/截断为 OR）。
        existing.submit = existing.submit || item.submit === true
        existing.restart = existing.restart || item.restart === true
        existing.requiresHuman = existing.requiresHuman || item.requiresHuman === true
        existing.unparsedOptions = Math.max(existing.unparsedOptions ?? 0, item.unparsedOptions ?? 0)
        existing.payloadTruncated = existing.payloadTruncated || payloadTruncated
        void queueAskEvent(existing, { kind: 'ask-suppressed', id: existing.id, askId: existing.id, reason: 'duplicate-pending', goalId: source.goalId, revision: source.revision, round: source.round })
        ctx.logger.info(`goal-observer ask 同题已在未决，不重发也不重置窗口 askId=${existing.id} session=${agent.id}`)
        return
      }
      // 2026-11-28（独立审阅）：终态不是 'timed-out' 一个值——onAskTimeout 按结论写 allowed/denied。
      // 同一问题（同 q 同 options）在这三类终态后的 10 分钟内不重复发；取消/handled 不在此列。
      const RESOLVED_ASK_STATUSES = new Set(['continued', 'allowed', 'denied', 'timed-out'])
      if (existing && RESOLVED_ASK_STATUSES.has(existing.status) && Date.now() - (existing.settledAt ?? 0) < ASK_DEDUPE_MS) {
        void queueAskEvent(existing, { kind: 'ask-suppressed', id: existing.id, askId: existing.id, reason: 'recently-resolved', goalId: source.goalId, revision: source.revision, round: source.round })
        ctx.logger.info(`goal-observer ask 同题已有结论（10 分钟内），不重发 askId=${existing.id} session=${agent.id}`)
        return
      }
      const entry = {
        id, fingerprint, q, sentQ,
        rawOptions: item.rawOptions ?? [],
        options: item.options ?? [],
        submit: item.submit === true,
        restart: item.restart === true,
        requiresHuman: item.requiresHuman === true,
        unparsedOptions: item.unparsedOptions ?? 0,
        payloadTruncated,
        goalId: source.goalId, revision: source.revision, round: source.round,
        createdAt: Date.now(), deadlineAt: Date.now() + config.askTimeoutMs,
        deliveredConfirmedAt: 0, delivery: [], deliveryMessageId: '',
        status: 'pending', settledAt: 0, settleReason: '',
        fallbackDone: false, pendingSends: 0, timer: undefined, persistChain: Promise.resolve(true),
      }
      state.asks.set(fingerprint, entry)
      // 先按「未确认」上界计时；确认送达后由 recordSendResult 把 deadline 推到 送达+askTimeoutMs。
      setAskTimer(agent, entry, entry.deadlineAt)
      void queueAskEvent(entry, {
        kind: 'ask-created', id, askId: id, goalId: source.goalId, revision: source.revision, round: source.round,
        q: sentQ, options: entry.options, submit: entry.submit, restart: entry.restart,
        requiresHuman: entry.requiresHuman, unparsedOptions: entry.unparsedOptions,
        payloadTruncated, deadlineAt: entry.deadlineAt, channels: entry.options.length ? ['card'] : ['text'],
        authority: 'plugin-rule', defaultMode: 'delegated-progress', selectedOption: null,
      })
      // ⚠️ 落盘 await 之后再发卡：这期间真人可能已取消、goal 可能暂停/换 revision/父失效。
      // 发卡不可逆，所以发送前必须再核一次（pending + 同 goal/revision + active+armed）。
      void (async () => {
        try { await entry.persistChain } catch { /* queueAskEvent 已把错误收进 chain=false */ }
        if (entry.status !== 'pending') return
        if (!deliverable(agent, entry)) { void cancelAskEntry(state, entry, 'cancelled', 'goal-not-deliverable-before-send'); return }
        const decisionId = `observer-${label}-${id.replace(/^ask-/, '')}-${index + 1}`
        const shortCode = `O${id.replace(/^ask-/, '').slice(0, 6)}${index + 1}`.toUpperCase().slice(0, 12)
        sendAskChannels(agent, state, entry, seconds, decisionId, shortCode)
      })()
    })
    appendAskNotice(agent, source, ask, seconds)
  }
  function appendAskNotice(agent, source, ask, seconds) {
    try {
      agent.session.append('user/message', {
        id: randomUUID(), role: 'user',
        source: { kind: 'goal-observer-ask', goalId: source.goalId, revision: source.revision, round: source.round },
        content: [{ type: 'text', text: `【观察者问人】本轮登记了 ${ask.length} 个待决事项，正在准备发送到飞书并等待回执（可能还没发出，同题命中去重时不会重复发）。\n${ask.map((x, i) => `${i + 1}. ${x.sentQ ?? x.q}${askCategoryTag(x)}`).join('\n')}\n默认窗口 ${seconds} 秒，从该条确认送达（拿到 message_id）之后给予完整答复时间。登记或发出不等于送达。被去重而未 spawn 的同题不算发送、也不算送达。\n无人回复表示放权推进，不是批准申请。不自动选择任何按钮，不默认 hold。等待回复期间继续已授权工作，只隔离缺授权的动作。发送、格式或记录失败时，主 agent 自行诊断修复。此提示不授权开机、真机验证、额外预算、重启或线上提交。真人回复和叫停优先。` }],
      }, { surfaceOp: 'append' })
    } catch (error) {
      ctx.logger.warn(`goal-observer 写入问人提示失败 session=${agent.id}: ${error?.message ?? String(error)}`)
    }
  }
  // 2026-11-28：超时逐条结算（每条独立 timer），不再合并成「整个 ask 批次」。
  // 三重保护：①同一条只投一次（status 离开 pending 即不再投）；②投递前再核 goal id/revision + active+armed；
  // ③窗口内来过真人输入 ⇒ 条目已被取消为 handled，不写超时。
  async function onAskTimeout(agent, entry) {
    if (entry.status !== 'pending') return
    // 定时器/并发回调去重：同一条同一时刻只允许一个结算流程，确保一条只出一次终态。
    if (entry.settling) return
    entry.settling = true
    try {
    const state = states.get(agent)
    if (!state || state.asks.get(entry.fingerprint) !== entry) return
    if (closed || ctx.agents.get(agent.id) !== agent) { void cancelAskEntry(state, entry, 'cancelled', closed ? 'plugin-closed' : 'agent-gone'); return }
    // 备份判据：inbox 事件之外到达的真人输入（lastInboundAt）同样取消为 handled，不当作批准。
    if ((state.lastInboundAt ?? 0) >= entry.createdAt) { void cancelAskEntry(state, entry, 'handled', 'human-input'); return }
    // 若到期时仍早于「确认送达+窗口」，说明 timer 被提前触发（或送达刚发生）⇒ 重排，不提前结算。
    if (entry.deliveredConfirmedAt && Date.now() < entry.deadlineAt) { setAskTimer(agent, entry, entry.deadlineAt); return }
    if (!deliverable(agent, entry)) { void cancelAskEntry(state, entry, 'cancelled', 'goal-not-deliverable-at-timeout'); return }
    // 落盘 await 之后再核一次（暂停/换 revision/真人取消竞态）；落盘失败 ⇒ 只禁该条自动默认。
    // ⚠️ persistChain 会在 await 期间被新的发送回执替换（recordSendResult 再排队一条事件）：
    // 必须等到「当前 chain 已稳定」再算 outcome，否则会拿旧 chain 的成功值去允许、却没等最新回执写盘。
    let persisted = false
    for (let guard = 0; guard < 8; guard++) {
      const chain = entry.persistChain
      persisted = await Promise.resolve(chain).catch(() => false)
      if (entry.status !== 'pending') return
      if (entry.persistChain === chain) break
    }
    if (entry.status !== 'pending') return
    // 落盘 await 期间可能收到成功回执（deadline 已推到 送达+askTimeoutMs）：先重排，绝不按旧 unknown 时点提前批。
    if (entry.deliveredConfirmedAt && Date.now() < entry.deadlineAt) { setAskTimer(agent, entry, entry.deadlineAt); return }
    if (!deliverable(agent, entry)) { void cancelAskEntry(state, entry, 'cancelled', 'goal-not-deliverable-at-timeout'); return }
    const outcome = askOutcome(entry, persisted)
    // 写盘期间可能有新回执到达：记下版本，写完后若变化就不复用旧 outcome，重排一轮用最新状态重算。
    const deliveryVersionAtDecision = (entry.delivery ?? []).length
    const confirmedAtAtDecision = entry.deliveredConfirmedAt
    // 先写超时结论事件；写入失败且原本可允许 ⇒ 降级为未获批准（持久写失败不得静默自动批准）。
    const wrote = await appendObserverEvent(config, {
      kind: 'ask-timeout', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round,
      allowed: false, continueWork: true, selectedOption: null, verdict: outcome.verdict, delivery: askDeliveryState(entry),
      messageId: entry.deliveryMessageId || '', exitCode: (entry.delivery ?? []).at(-1)?.exitCode ?? null,
      payloadTruncated: entry.payloadTruncated === true, persistOk: persisted === true,
    })
    // 写超时事件期间若出现新回执（成功或失败），旧 outcome 已过期：一律重排新一轮（即使 deadline 已过，
    // 也按 max(1, …) 立刻重算），绝不拿旧的 unknown 结论提前 deny，也不拿旧 allow 去放行。
    if ((entry.delivery ?? []).length !== deliveryVersionAtDecision || entry.deliveredConfirmedAt !== confirmedAtAtDecision) {
      void appendObserverEvent(config, { kind: 'ask-timeout-deferred', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, reason: 'delivery-changed-during-persist', deadlineAt: entry.deadlineAt })
      setAskTimer(agent, entry, Math.max(1, (entry.deadlineAt || Date.now()) - Date.now()))
      return
    }
    // 写超时事件期间也可能收到成功回执（deadline 已延到 送达+askTimeoutMs）：推迟结算，绝不按刚算出的
    // unknown 提前 deny；旧的 timeout 事件保留为审计，这里再记一条 superseded/deferred。
    if (entry.status !== 'pending') return
    if (entry.deliveredConfirmedAt && Date.now() < entry.deadlineAt) {
      void appendObserverEvent(config, { kind: 'ask-timeout-deferred', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, reason: 'late-delivery-extended-window', deadlineAt: entry.deadlineAt })
      setAskTimer(agent, entry, entry.deadlineAt)
      return
    }
    const final = !wrote.ok ? askOutcome(entry, false) : outcome
    const seconds = askSeconds()
    const text = `【观察者${seconds}秒问人超时】未收到真人回复。${final.text}申请未获批准。沉默表示放权推进，不是批准申请。主 agent 必须选择既有权限内的有效下一步，不得把不继续作为默认。通道有问题先修通道，不重复空转。本结论仅在同 goal id=${entry.goalId} revision=${entry.revision} 且 active+armed 期间有效；之后暂停/解除 armed/换 revision 即作废。${askScopeText(entry)}。本条不是【代答】、不是用户本人消息（source.kind 不是 user）、也不是用户本人批准；只表示既有权限内的推进委托，不表示任何选项获批，不覆盖受控高风险入口（开机/远端执行/训练启动等仍走各自入口）。你随后回复的话，下一轮会优先处理。（本条只投递一次。）`
    const message = Object.freeze({
      id: randomUUID(), role: 'user',
      source: Object.freeze({ kind: TIMEOUT_KIND, goalId: entry.goalId, revision: entry.revision, round: entry.round, askId: entry.id, verdict: final.verdict, allowed: false, continueWork: true, selectedOption: null, defaultMode: 'delegated-progress', deliveryMessageId: entry.deliveryMessageId || '', instanceId, goalEpoch: state?.goalEpoch ?? 0 }),
      content: Object.freeze([Object.freeze({ type: 'text', text })]),
    })
    // 最后再核一次状态：写事件/拼消息期间可能暂停、换 revision、或真人已经回复。
    if (entry.status !== 'pending') return
    if (!deliverable(agent, entry)) {
      entry.status = 'cancelled'
      entry.settleReason = 'goal-not-deliverable-before-followup'
      entry.settledAt = Date.now()
      void appendObserverEvent(config, { kind: 'ask-cancelled', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, status: 'cancelled', reason: entry.settleReason, allowed: false })
      return
    }
    entry.status = 'continued'
    entry.settleReason = final.verdict
    entry.settledAt = Date.now()
    if (entry.timer) { clearTimeout(entry.timer); entry.timer = undefined }
    try {
      const channel = deliverOnce(agent, message)
      ctx.logger.info(`goal-observer ask-timeout askId=${entry.id} session=${agent.id} round=${entry.round} channel=${channel} allowed=false continueWork=true mode=delegated-progress`)
      void appendObserverEvent(config, { kind: 'ask-delivered', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, channel, verdict: final.verdict, allowed: false, continueWork: true, selectedOption: null, messageId: entry.deliveryMessageId || '', ok: true })
    } catch (error) {
      ctx.logger.warn(`goal-observer 写入问人超时提示失败 askId=${entry.id}: ${error?.message ?? String(error)}`)
      void appendObserverEvent(config, { kind: 'ask-deliver-failed', id: entry.id, askId: entry.id, goalId: entry.goalId, revision: entry.revision, round: entry.round, reason: error?.message ?? String(error) })
    }
    } finally {
      entry.settling = false
      // 并发把 timer 清空、本轮又提前返回（重排/取消竞态）时补一次 timer，别丢最后一次触发。
      if (entry.status === 'pending' && !entry.timer) {
        setAskTimer(agent, entry, Math.max(1, (entry.deadlineAt || (Date.now() + config.askTimeoutMs)) - Date.now()))
      }
    }
  }
  // ══ 2026-11-28：队列里过期 timeout 结论的作废（pre-step 过滤，含无 goal source 的 followup 步）══
  function timeoutMessageValid(agent, message) {
    if (closed) return false
    const source = message?.source ?? {}
    const state = states.get(agent)
    if (!state) return false // 没有本实例状态 ⇒ 不能证明是本实例/本生命周期发的
    // 2026-11-28（独立审阅）：必须带本实例 instanceId 与当前 goalEpoch。
    // 热重载（新实例）或暂停/disarm/换 revision/真人输入（epoch 已前进）之后，旧结论一律作废——
    // 即使「同 id/revision 重新 armed」也不复活。
    if (source.instanceId !== instanceId) return false
    if (source.goalEpoch !== state.goalEpoch) return false
    const goal = ctx.goals.get(agent)
    if (!goal) return false
    if (source.goalId !== goal.id || source.revision !== goal.revision) return false
    return goal.phase === 'active' && goal.activation === 'armed'
  }
  function voidedTimeoutNotice(stale) {
    const first = stale[0]?.source ?? {}
    const ids = stale.map(message => message?.source?.askId || '(未记录)').join('、')
    return Object.freeze({
      id: randomUUID(), role: 'user',
      source: Object.freeze({ kind: 'goal-observer-error', goalId: first.goalId, revision: first.revision, round: first.round }),
      content: Object.freeze([Object.freeze({ type: 'text', text: `【观察者问人超时结论已作废】goal 状态已变（暂停 / 解除 armed / 换 revision / 换 goal），队列里的下列超时结论（askId=${ids}）不再可执行、也不补批；它们不是用户本人的批准。本次不执行任何默认，也不 resume/重启 goal。若仍需人决定，请按现行规则重新问人（默认 2 分钟，且从该条确认送达后计时）。` })]),
    })
  }
  // 只过滤本插件自己的 `goal-observer-ask-timeout`；不吞真人消息、不改其它来源、不 reject / 不 block goal。
  function filterStaleTimeoutMessages(agent, decision) {
    if (!decision || decision.kind !== 'enter' || !Array.isArray(decision.messages)) return decision
    const stale = decision.messages.filter(message => message?.source?.kind === TIMEOUT_KIND && !timeoutMessageValid(agent, message))
    if (!stale.length) return decision
    const staleSet = new Set(stale)
    const kept = decision.messages.filter(message => !staleSet.has(message))
    for (const message of stale) {
      void appendObserverEvent(config, {
        kind: 'ask-voided', askId: message.source?.askId ?? '', goalId: message.source?.goalId ?? '',
        revision: message.source?.revision ?? '', round: message.source?.round ?? null,
        reason: 'goal-not-active-or-revision-changed', verdict: message.source?.verdict ?? null,
        allowed: message.source?.allowed === true,
      })
    }
    ctx.logger.warn(`goal-observer 队列里的问人超时结论已作废（goal 状态已变，不执行默认）session=${agent.id} count=${stale.length}`)
    return { ...decision, messages: [...kept, voidedTimeoutNotice(stale)] }
  }
  // 2026-11-28：真人判定改白名单（只认 source.kind=user）；真人输入只把当时 pending 取消为 handled 并留审计，
  // ⛔ 不当作无限批准，也不因一条真人消息就把所有旧问题补批。
  ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    if (!pool.isInternalMessage(message) && message.source?.kind !== 'goal') {
      const state = stateFor(agent)
      state.generation++
      if (HUMAN_SOURCE_KINDS.has(message.source?.kind)) {
        state.lastInboundAt = Date.now()
        markHumanInput(agent, state)
      }
    }
  })
  ctx.on('agent/disposed', ({ agent }) => {
    const state = states.get(agent)
    state?.run?.abort()
    if (state) for (const entry of state.asks.values()) if (entry.status === 'pending') void cancelAskEntry(state, entry, 'cancelled', 'agent-disposed')
    states.delete(agent)
    void pool.disposeParent(agent).catch(error => ctx.logger.warn('观察者释放未确认：' + error.message))
  })
  // 普通 goal/changed（轮数更新）不动 ask timer；只有 id/revision/phase/activation 变化才取消（见 reconcile）。
  ctx.on('goal/changed', ({ agent }) => {
    const state = states.get(agent)
    if (!state) return
    state.generation++
    state.cache = undefined
    state.run?.abort()
    noteGoalLifecycle(agent, state)
    reconcilePendingAsks(agent, state)
    const goal = ctx.goals.get(agent)
    if (goal && goal.phase === 'active' && goal.activation === 'armed') { void pool.retain(agent, [observerKey(goal, config.objectivePrefix)]).catch(error => ctx.logger.warn('观察者换代释放未确认：' + error.message)); return }
    if (goal) { void pool.park(observerKey(goal, config.objectivePrefix)).then(() => persistIdentities(pool, config, ctx.logger)).catch(error => ctx.logger.warn('观察者暂停挂起未确认：' + error.message)) }
    else { void pool.retain(agent, []).catch(error => ctx.logger.warn('观察者换代释放未确认：' + error.message)) }
  })
  ctx.on('goal/activation-changed', ({ sessionId }) => {
    const agent = ctx.agents.get(sessionId)
    if (!agent) return
    const goal = ctx.goals.get(agent)
    if (goal?.activation === 'armed') return
    const state = states.get(agent)
    state?.run?.abort()
    if (state) { noteGoalLifecycle(agent, state); reconcilePendingAsks(agent, state) }
    if (goal) { void pool.park(observerKey(goal, config.objectivePrefix)).then(() => persistIdentities(pool, config, ctx.logger)).catch(error => ctx.logger.warn('观察者暂停挂起未确认：' + error.message)) }
    else { void pool.retain(agent, []).catch(error => ctx.logger.warn('观察者解除续接释放未确认：' + error.message)) }
  })
  function restoreClaimed(agent, messages) {
    for (const message of messages.toReversed()) {
      if (message.source.kind === 'goal' || message.source.kind === 'runtime-context') continue
      if (agent.inbox.nextStep.some(m => m.id === message.id) || agent.inbox.nextTurn.some(m => m.id === message.id)) continue
      agent.inbox.prepend('next-step', message)
    }
  }
  // 原 goal 消息不变。先等观察者，再调用 next：任意注册顺序下，driver 的最终校验都在等待之后。
  // 2026-11-28（问人链路）：外层统一作废过期的 timeout 结论——没有 goal source 的 followup 步也走这里，
  // next 仍只调一次；只移除本插件自己的 timeout 消息，真人消息与其它来源一条不动。
  ctx.on('agent/pre-step', async ({ agent, messages, signal }, next) => {
    const settled = await observerPreStep(agent, messages, signal, next)
    return filterStaleTimeoutMessages(agent, settled)
  })
  async function observerPreStep(agent, messages, signal, next) {
    const submitted = messages.find(m => m.source.kind === 'goal' && m.source.round > 0)
    if (!submitted) return next()
    const goal = ctx.goals.get(agent)
    if (!goal || !goal.objective.startsWith(config.objectivePrefix)) return next()
    if (!active(agent, submitted.source, signal)) return next()
    const state = stateFor(agent), generation = state.generation
    const source = submitted.source, key = keyOf(goal, source.round)
    // 2026-11-27（第六批）：已知「停止未确认」的专题不再进观察者 —— 连 pool.run 都不进，
    // 因此没有第二次模型请求；本轮照常 fail-open 交回主 agent，不维修、不计数、不发飞书。
    // 2026-11-29（恢复接线）：解 hold 之前先按当前盘面重新取证（回灌墓碑 + 宿主权威 recover）；
    // 池里已无墓碑但盘面健康时按盘面重判（同 child 或已换 child 都可以，但旧 child 仍活/unknown 一律不清）。
    // 解开的唯一判据是「当前盘面/版本可证 + 盘面写回成功 + 身份与盘面 child/预算对齐」；否则保持 hold（0 start）。
    // ⛔ 不复用上一轮结论：每轮都要重新取证/重判。
    const stopKey = observerKey(goal, config.objectivePrefix)
    if (heldStops.has(stopKey)) {
      await adoptDiskStops(pool, config, ctx.logger, stopKey)
      const recovery = pool?.pendingStops?.has?.(stopKey)
        ? await tryRecoverStop(pool, config, ctx.logger, agent, stopKey)
        : await rejudgeHeldStop(pool, config, ctx.logger, stopKey)
      if (recovery.recovered !== true) return next()
      heldStops.delete(stopKey)
      ctx.logger.info(`goal-observer 停止未确认已解除（本轮重新取证/按盘面重判且已对齐），恢复观察 session=${agent.id} key=${String(stopKey).slice(0, 90)}`)
    }
    const controller = new AbortController()
    state.run = controller
    const timeout = AbortSignal.timeout(config.timeoutMs)
    const fused = AbortSignal.any([signal, controller.signal, timeout])
    let entered = false
    let decision
    try {
      let answer
      if (state.cache?.key === key && state.cache.generation === generation) answer = state.cache.answer
      else {
        // 2026-11-27：把上一条指令与上一次故障交给观察者（内存 state，不落盘）。
        answer = await generate(ctx, agent, goal, source, messages, config, fused, pool, { lastInstruction: state.lastInstruction, lastFailure: state.lastFailure, pendingAsks: pendingAskView(state) })
        state.cache = { key, generation, answer }
      }
      state.failures = 0
      signal.throwIfAborted()
      // 2026-11-27：记下本轮指令供下一轮核对；上一轮的故障到此为止（下轮输入仍会带，见 generate 的 prior）。
      state.lastInstruction = { round: source.round, instruction: answer.decision.instruction, evidence: answer.decision.evidence, handled: answer.decision.handled ?? '', at: Date.now() }
      state.lastFailure = undefined
      // 2026-11-12 用户裁定：观察侧没有权利判定暂停，只有人能暂停。
      // 观察者返回 pause ⇒ 不再真的 pause goal，改为 fail-open：本轮不注入任何观察者指令，交给 next() 照常跑。
      // 这里必须在「还没调用过 next()」的位置 return next()，两个坑都要避开：
      //   1) 不能在 next() 之后再调一次——下游会重复执行（重复登记/重复写会话）；
      //   2) 更不能 return {kind:'reject'}——goal-round-driver 收到 reject 会用 prompt-rejected 直接把 goal
      //      block 掉（@deepseek-ai/dsh-goal-round-driver/lib/index.js:314），比 paused 更难恢复。
      if (answer.decision.action === 'pause') {
        const why = answer.decision.evidence || '（观察者未给出理由）'
        ctx.logger.warn(`goal-observer 观察者想 pause，已按用户规定拦下（观察侧无权暂停 goal，继续本轮）session=${agent.id} round=${source.round} 它原本的理由=${why}`)
        notifyHuman(agent, source, why)
        appendHumanNotice(agent, source, why)
        entered = true // 表明控制权已交给下游，catch 里不能再调一次 next()
        return next()
      }
      // 此后不再等待 I/O；下游 driver 因插话/改目标拒绝时保持其原有恢复输入逻辑。
      entered = true
      decision = await next()
      if (decision.kind !== 'enter') return decision
      if (!active(agent, source, signal)) { restoreClaimed(agent, decision.messages); return { kind: 'reject' } }
      if (!decision.messages.some(m => m.id === submitted.id)) return decision
      if (state.generation !== generation) { state.cache = undefined; return decision }
      if (decision.messages.some(m => m.source.kind === SOURCE && m.source.goalId === goal.id && m.source.revision === goal.revision && m.source.round === source.round)) return decision
      // 同批次仍有新输入时先交给主 agent，避免停止判定吞掉真人内容。
      const pending = decision.messages.some(m => !['goal', 'runtime-context', SOURCE].includes(m.source.kind))
      if (answer.decision.action !== 'continue' && pending) return decision
      if (answer.decision.action === 'continue') {
        if (Array.isArray(answer.decision.ask) && answer.decision.ask.length) sendAsks(agent, source, answer.decision.ask)
        ctx.logger.info(`goal-observer instruction session=${agent.id} round=${source.round}${Array.isArray(answer.decision.ask) && answer.decision.ask.length ? ' ask=' + answer.decision.ask.length : ''}`)
        return { ...decision, messages: [...decision.messages, messageFor(source, answer, askSeconds())] }
      }
      // 走到这里只可能是 complete（pause 已在上面被拦下并 fail-open）。
      // 兜底：万一还有别的停止类动作，也不 pause / 不 reject，原样放行交给主 agent 继续。
      if (answer.decision.action !== 'complete') {
        ctx.logger.warn(`goal-observer 未知停止动作已忽略 session=${agent.id} round=${source.round} action=${answer.decision.action}`)
        return decision
      }
      agent.session.append('user/message', messageFor(source, {
        ...answer, decision: { ...answer.decision, ask: [], instruction: `观察者判定：${answer.decision.action}。${answer.decision.evidence}` },
      }, askSeconds()), { surfaceOp: 'append' })
      ctx.goals.complete(agent, ref(goal))
      restoreClaimed(agent, decision.messages)
      return { kind: 'reject' }
    } catch (error) {
      if (signal.aborted) throw error
      // 2026-11-27（第六批）：停止未确认 ≠ 普通故障。父永久消失时插件确实没有合法通道确认停掉旧 child，
      // 这是有意保留的人工处理边界：只做**一次**诊断，然后安全保持（本轮无指令、goal 照常推进）；
      // 不维修、不重试、不计失败、不发飞书 —— 否则每一轮都会进维修循环，把人的边界变成噪声。
      // 2026-11-29（跨主会话接手）：换主会话后旧观察者仍活着且本会话无权停，同属这一类边界：
      // 宿主只认 child 持久 header 的 parentSession，插件改不了；新一轮的观察者要另建 child，
      // 但**必须先把旧 child 确认停下**。确认不了就一次诊断 + 保持，不硬发、不冒充续接。
      if (isUnconfirmedStop(error) || isHandoverHold(error)) {
        const stopKey = observerKey(goal, config.objectivePrefix)
        const handover = isHandoverHold(error)
        const firstHold = !heldStops.has(stopKey)
        const childId = error.sessionId ?? error.childId ?? ''
        if (firstHold) {
          heldStops.add(stopKey)
          ctx.logger.warn(handover
            ? `goal-observer 观察者未交接（换主会话后旧观察者仍未停：不新建、不硬发、不维修循环）session=${agent.id} key=${String(stopKey).slice(0, 90)} childId=${childId}：${error?.message ?? String(error)}`
            : `goal-observer 停止未确认（安全保持：不重建、不重试、不维修循环）session=${agent.id} key=${String(stopKey).slice(0, 90)} childId=${childId}：${error?.message ?? String(error)}`)
          await appendObserverEvent(config, handover
            ? { kind: 'handover-hold', key: stopKey, childId, lastError: error?.message ?? String(error), source: 'observer-round-hold' }
            : { kind: 'stop-unconfirmed', key: stopKey, childId, lastError: error?.message ?? String(error), source: 'observer-round-hold' })
        }
        // 只有「首次 hold 且本 agent 还在」才生成一次可见说明；之后一律静默 fail-open（说明不重复）。
        const notice = firstHold && !closed && ctx.agents.get(agent.id) === agent
          ? (handover ? handoverMessage(source, childId, error?.message) : holdMessage(source, childId))
          : undefined
        if (!notice) {
          if (decision) return decision
          if (!entered) { entered = true; return next() }
          throw error
        }
        // 已经在 next() 之后：说明注不进 decision.messages，只能走既有 session.append 退路 —— 与注入只取其一。
        if (entered) {
          appendHoldRecord(agent, notice)
          if (decision) return decision
          throw error
        }
        entered = true
        let downstream
        try {
          downstream = await next()
        } catch (nextError) {
          appendHoldRecord(agent, notice)
          throw nextError
        }
        if (downstream?.kind === 'enter') {
          const injectable = active(agent, source, signal) && downstream.messages.some(message => message.id === submitted.id)
          if (injectable) return { ...downstream, messages: [...downstream.messages, notice] }
        }
        appendHoldRecord(agent, notice)
        return downstream
      }
      // 2026-11-29：identity.json 不可读（非 ENOENT）不是「真实停止未确认」，也不是可自修的普通故障：
      // 本轮不跑观察者 child（generate 已在 pool.run 之前抛），只 warn+事件，主 agent next() 照常继续；
      // ⛔ 不写维修任务、不叫真人、不重建、不计数失败、不伪造墓碑。盘面恢复后自然继续。
      if (error?.identityUnreadable || error?.identityBusyDeferred || error?.identityRestoreFailed || error?.identityChildConflict) {
        // 读层已按路径只 warn 一次（adoptDiskStops/writeIdentities）；这里只留 info 轨迹，避免每轮重复 warn。
        // busy-deferred / restore-failed / child-conflict 与 unknown 同口径：本轮不跑 child、不计失败、不维修、不叫真人、不重建，main 照常继续。
        const why = error?.identityChildConflict ? '目标 key 盘面 child 与内存身份冲突（旧 child 仍活或无法确认）'
          : error?.identityRestoreFailed ? '目标 key 既有身份恢复失败'
          : error?.identityBusyDeferred ? '目标 key 盘面 busy:true（旧实例可能正在 interrupt/drain）'
          : 'identity.json 不可读'
        ctx.logger.info?.(`goal-observer 本轮跳过（${why}，不新建/不冷续接 child；主 agent 照常继续）session=${agent.id} round=${source.round}: ${error?.message ?? String(error)}`)
        if (entered) { if (decision) return decision; throw error }
        entered = true
        return await next()
      }
      // 2026-12-09（framework-defect 修复）：观察者这一轮正常结束却没有任何文本回答 ——
      // 不是框架故障（不计数失败、不派维修子会话、不发飞书），也不是停止未确认（不保留墓碑、不换观察者）。
      // 本轮按「没有观察者指令」fail-open：主 agent 照常 next() 继续，同一观察者身份/预算原样保留。
      if (error?.type === 'OBSERVER_EMPTY_OUTPUT' || error?.code === 'OBSERVER_EMPTY_OUTPUT' || error?.reason === 'observer-empty-output') {
        ctx.logger.warn(`goal-observer 本轮无文本回答（正常结束、回答为空：本轮不注入任何观察者指令，保留同一观察者身份，不计失败、不派修）session=${agent.id} round=${source.round}`)
        if (entered) { if (decision) return decision; throw error }
        entered = true
        return await next()
      }
      const reason = `观察者调用失败：${error?.message ?? String(error)}`
      const stillMine = !closed && ctx.agents.get(agent.id) === agent
      if (!closed && active(agent, source, signal)) {
        state.failures = (state.failures ?? 0) + 1
        state.lastFailure = { round: source.round, at: Date.now(), failures: state.failures, reason: clipped(reason, 300) }
        // 2026-12-02：故障不再只留一句 reason，也不再让主 agent「自己修」——
        // 先把这个具体缺口交给宿主 frameworkRepair 服务（真派独立修复子会话），再按结果生成交给主 agent 的任务。
        const auto = stillMine ? autoDispatchRepair(agent, source, reason) : undefined
        const repair = stillMine ? repairMessage(source, reason, state, auto) : undefined
        if (state.failures >= 2) notifyObserverFailure(reason, ctx.logger)
        ctx.logger.warn(`goal-observer failed session=${agent.id} round=${source.round} 连续失败=${state.failures}（按用户规定不再因失败暂停 goal；已交主 agent 维修）: ${error?.message ?? String(error)}`)
        // 2026-11-12 用户裁定：观察侧没有权利判定暂停，只有人能暂停。
        // ⇒ 这里的 pause 已彻底移除：任何失败都 fail-open（这一轮没有观察者指令照常跑），只记 warn。
        //    failureTolerance 因此失效，配置项仅为兼容旧 yml 保留。
        // 关键：fail-open 只能 return next()，不能 return {kind:'reject'}——goal-round-driver 收到 reject 会
        // 用 prompt-rejected 把 goal 直接 block 掉（lib/index.js:314），比 paused 更难恢复。
        if (entered) {
          // next() 已经调用过：⛔ 不能再调一次（下游会重复执行）。能拿到下游 decision 就原样放行（本轮照常跑）；
          // 维修任务此时注入不了，只能写会话记录。拿不到 decision 说明是下游自己抛的错，原样上抛。
          if (repair) appendRepairRecord(agent, repair)
          if (decision) return decision
          throw error
        }
        // 还没调用过 next()：只调这一次，然后把维修任务像正常观察指令一样并入本次 enter decision。
        entered = true
        let downstream
        try {
          downstream = await next()
        } catch (nextError) {
          if (repair) appendRepairRecord(agent, repair)
          throw nextError
        }
        if (downstream?.kind === 'enter') {
          // 注入前提：仍是同一个 goal 的同一轮、仍 active+armed、且在案（不唤醒暂停/换代的目标）。
          const injectable = repair && active(agent, source, signal) && downstream.messages.some(m => m.id === submitted.id)
          if (injectable) return { ...downstream, messages: [...downstream.messages, repair] }
        }
        if (repair) appendRepairRecord(agent, repair)
        return downstream
      } else {
        if (stillMine) restoreClaimed(agent, messages)
        ctx.logger.warn(`goal-observer failed session=${agent.id}: ${error?.message ?? String(error)}`)
        // 同上：不 pause、不 block。已不在可观察状态时也不做任何 goal 状态变更。
        if (decision) return decision
        if (!entered) return next()
        throw error
      }
    } finally {
      if (state.run === controller) state.run = undefined
    }
  }
  ctx.effect(() => async () => {
    closed = true
    for (const [agent, state] of states) {
      state.run?.abort()
      const goal = ctx.goals.get(agent)
      if (goal?.phase === 'active' && goal.objective.startsWith(config.objectivePrefix)) ctx.goals.disarm(agent)
    }
    // 卸载前把在案身份落盘（ disarm 触发的 park 已同步写入 durable）：插件热重载/宿主重启后新实例冷恢复同一观察者。
    // 2026-11-27（第六批）：先留 preSnapshot（key/childId/route/turns + 当时真实 busy），
    // dispose 之后按它 + dispose 的真实结论再合并写一次 —— 停止是否确认只看 drain 结果，不看 abort 后的瞬时 busy。
    const pre = identitySnapshot(pool)
    await persistIdentities(pool, config, ctx.logger, { pre })
    // 2026-11-28（问人链路）：卸载只把未决 ask 取消并留「失效原因」，⛔ 不恢复旧授权、不自动重发；
    // 重载后的新实例没有任何 pending ask（内存态不落盘），因此不会拿旧问题去补批。
    if (config.diagnosticsPath) {
      const settlements = []
      for (const [, state] of states) {
        for (const entry of state.asks.values()) if (entry.status === 'pending') settlements.push(settleAsk(state, entry, 'cancelled', 'plugin-unload'))
      }
      await Promise.allSettled(settlements)
    }
    states.clear()
    // 2026-12-04（§15.10）：卸载时取消在案的提问转交——未发出的通知不再发，等待中的计时器一并清掉。
    // ⛔ 不持久化、⛔ 不重放旧事件；正在跑的那一轮不 abort（abort 会让池 retire 该 child），
    // 它的结果在卸载后被忽略（closed 已置位，不会再发通知）。
    for (const entry of [...handoffEntries.values()]) {
      if (['queued', 'waiting', 'running'].includes(entry.status)) cancelHandoff(entry, 'plugin-unload')
    }
    // 2026-11-27（复核 P1-2 连通路径）：dispose 之后会新增 pendingStops，必须在**之后**再落盘一次，
    // 否则 reload 读到的是没有墓碑的普通身份，墓碑跨 reload 丢失。
    const disposed = await pool.dispose()
    await persistIdentities(pool, config, ctx.logger, { pre, confirmed: disposed?.confirmed ?? [], unconfirmed: disposed?.unconfirmed ?? [] })
    for (const record of disposed?.unconfirmed ?? []) await appendObserverEvent(config, { kind: 'stop-unconfirmed', ...record })
    if ((disposed?.unconfirmed ?? []).length) ctx.logger.warn(`goal-observer 卸载时仍有 ${disposed.unconfirmed.length} 个未确认停止（保留墓碑，不自动重试、不重启宿主）：${disposed.unconfirmed.map(record => `${String(record.key).slice(0, 60)}=${record.childId}`).join(' , ')}`)
    else ctx.logger.info(`goal-observer 卸载：全部子会话停止已确认（settled=${(disposed?.settled ?? []).join(',') || 'none'}）`)
  })
  if(raw?.diagnosticsPath){
    if(!path.isAbsolute(raw.diagnosticsPath))throw new Error('观察者diagnosticsPath必须是绝对路径');
    await mkdir(path.dirname(raw.diagnosticsPath),{recursive:true});
    await writeFile(raw.diagnosticsPath,JSON.stringify({loadedAt:new Date().toISOString(),pid:process.pid,module:import.meta.url,version:'0.2.10-question-handoff',conversationPolicy:'observer-per-topic',askTimeoutMs:config.askTimeoutMs,timeoutDefault:'delegated-progress-no-silent-approval',defaultOrder:'experiment-first-artifact-verified',askPolicy:'per-ask-id/timer/receipt; silence-delegates-progress; never-approves-options; no-default-hold',replySource:'source.kind=user only',questionHandoffApi:QUESTION_HANDOFF_API,questionHandoffSource:'user-questions/request',questionHandoffDelivery:'observer-run(allowReplacement:false)+feishu-text-to-gui',questionHook:'bridge-only',eventsPath:config.diagnosticsPath?path.join(path.dirname(config.diagnosticsPath),'events.jsonl'):'',identityPath:config.identityPath,maxTurns:config.poolMaxTurns,maxHistoryChars:config.poolMaxHistoryChars,argChars:config.argChars,resultChars:config.resultChars,adoptOnParentChange:true,detachOnParentGone:true,tools:[]},null,2));

  }
}
