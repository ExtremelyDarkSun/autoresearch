<!--
GENERATED-BY: full expectations migration audit
LAST-EDIT: 2026-12-11（晚段：总览改为指向[验收记录](<VERIFICATION.md>)「当前结论」唯一正文；A1/A3 收窄为版本层与未验边界；H8/H12/H13/H15 按实际已接/未接修正，状态不动）；2026-12-11（早段：J2 行口径订正：按授权/实际运行身份/比较条件判过期并指向计划契约 §11；I3 行删除「最多 3 轮」旧口径：八节与第 3 节「假设→判据→设置→结果」可校验，历史轮数与页长不设上限、同轮重复只提示、历史留在本页；状态仍「部分」，不扩大科学结论；另在总览与 A1/A3 区分「便携包独立 CLI 加载已验（加载级）」与「r278 真实 SDK 固定 provider 三自动轮已验（组件装配，非真实模型）」；真实宿主 SDK 多轮/适配器/共享 GUI 仍未验；07:58 失败历史与 08:23 修复后通过记入总览）
PREVIOUS-LAST-EDIT: 2026-12-10（r109：H8/H9 改为现行、补 H10–H20；A3/H2 已按源现行裁定同步）
PURPOSE: 保留全部预期编号并作为迁移功能验收依据。
ORIGIN: upstream FRAMEWORK_EXPECTATIONS_2026-10-10.md, current working content
CUMULATIVE-DELTA: 2026-12-11：J2 改为按授权/实际运行身份/比较条件判过期（叙述来源与同实质版本可复用、证据/实现字节仍核、准备后新增原话经负责人自查），并链接计划契约 §11；I3 删除「最多 3 轮」硬上限表述，改为历史轮数与页长不设上限、同轮重复只提示、历史留在本页；只改这两行与文件头，其它行状态不动，仍不宣称真实 Host 实现或飞书送达。另按 2026-12-11 实测，在总览与 A1/A3 区分「便携包本地独立 CLI 加载已验（加载级）」「便携包本地真实 SDK 固定 provider 三自动轮已验（组件装配，非真实模型）」与「真实宿主 SDK 多轮/共享 GUI/dsh-source 适配器真实运行仍未验」。晚段再改：总览与 A1/A3 只保留指向与未验边界，H8/H12/H13/H15 按已接 / 未接写清，不复制计数；早段 08:23 / 2425 标为历史。
PREVIOUS-CUMULATIVE-DELTA: 2026-12-10（r109 补）：按源 §10 / §10.1 / §10.2 把 H8/H9 改为现行要求并补 H10–H20；2026-11-30 真人裁定：只有平台线上提交永不代答，沉默本身不给任何许可。旧 109 编号子序列与顺序不变，当前表共 120 行；本 lane 只做文档契约验收，⛔ 不宣称真实 Host 实现或真实飞书送达。 2026-12-10 按源现行裁定同步 A3/H2 行为条目（按专题续接独立无工具子会话、同一 observerSession；旧直调口径已取代）；109 编号与顺序不变，不改全局测试总数。 2026-11-13 接入观察者、补足推进器与当前读取导航。 2026-11-09 监控默认关闭、三项重点审计、判据source可选及文档骨架生成；109编号顺序保留。2026-11-09 依据当前源码与实测复核逐项状态：workflow/reporting/monitoring/decisions/progress/progress_host/issues/admission/workspace/lifecycle/host_evidence/channels/backends
已有可调用入口（含 CLI 与专项测试）；把「旧双账统一 / 事务内复核 / 审批绑执行规范 / goal 持久事件」从在途改为已接；
新增「部分验收」与「待验」两种说法；不恢复旧终点闸；不把合成语义核或单次探针写成完整真实云实验。
-->
# 按行为预期检查迁移完整性

**2026-12-03 更新范围**：本页旧 109 项是历史迁移索引（现行表另含按源 §10 补齐的 H10–H20），不能表示较晚新增能力已全部实现。六类工作、通用轮次、设计与工程分工、原操作修复复试、事件式报告和双模式压缩的现状，以[本次更新说明](<CORE_UPDATE_20261203.md>)为准。下方“通用功能缺口已补齐”只指原批次范围。

**结论：当前验收结论以[验收记录](<VERIFICATION.md>)顶部「当前结论」为唯一正文，本页不复制。** 总体仍是「机制与合成 / 组件级已验，真实模型与真实部署未端到端」：真实模型、dsh-source 适配器真实运行、共享 GUI 部署、真飞书与真实 Host 仍未验；也不提升 A1/A3。本页保留 2026-12-11 早段历史：07:58 full 曾自然失败（rc 1、failures=2/errors=2、仅 2 个 Python RUN），08:23 fresh full 当时通过；具体读数、归因与 0.3.4 / 0.3.5 / 0.3.6 / plan-author 33 的分层见[验收记录](<VERIFICATION.md>)，此处不重复。现在仓库里有**可调用的主入口与主链**：工作区初始化、专题真实隔离、共享预算、研究执行主链（含真实 cwd/venv 与自动生命周期投影）、人读页供料与验收、意图与过程监控、审批与入向、通道配置与收件、受管远端执行（协议 v2）、进度采集与受管推进器、宿主侧只读联动、问题台账、普通提问台账、统一检查清单、DSH 宿主证据核验。验收证据分四类记录：

1. **通用补项已本地验收**：复盘交接、普通提问、实验关联、16项统一检查及本地/远端下一轮预检已落地；progress CLI 固定读真实 Inbox 超期源。这里的通过不代表真实部署完成；
2. **真实部署未验**：真实 SSH/POSIX 停止与机器空闲、远端代码/题单上传步骤、真实通道租户送达与收件、真实云机与平台提交——仓库不提供私有凭据与机器；
3. **只有一次或合成证据的部分验收**：V1–V3 语义核（3 个合成案例、新 spawn 独立会话，V1 修订后通过）、冷启动集成 6 项、真实 DSH 独立审计与 scribe 单次探针；
4. **语义纪律**：结论对不对、页面是否易读、审查是否有质量，机械检查证明不了。

操作命令见[怎么跑](<RUNNING.md>)；拆分落点见[迁移说明](<migration.md>)。验收依据是[中性化完整预期](<../kernel/contracts/framework_expectations.md>)，本文逐项保留旧 109 个编号与其顺序（子序列；现行表另含 H10–H20）。

2026-11-09源基线 SHA256：`07ee2c49ddd9568ef5dcee4e0d24ced924e47a1697699363e6ba611d3a11e9a7`。当前源版本见[中性指纹](<framework-sync-sources.json>)。编号覆盖不代表功能覆盖；2026-11-09 那轮重审覆盖当时保留的 109 个编号，未漏号、未重号；2026-12-10 起现行表另含按源 §10 补齐的 H10–H20。

L2–L14、V1–V3按用户显式启用监控后的条件解释。默认关闭不恢复监控义务。本次增量验证与源文档版本见[同步记录](<FRAMEWORK_SYNC.md>)。

## 如何读状态

- **本地实现**：有可调用入口（CLI 子命令或库函数）+ 落库产物 + 专项测试支持。只证明该机制，不证明真实宿主部署或完整流程。
- **部分**：同一要求里还有一段没接完，或只有一次探针 / 只有合成夹具（例如判定有、真实送达未验）。
- **部分验收**：做过一次有记录的语义或集成核验，但边界明确（合成案例、修订后通过、或只覆盖部分轮次），⛔ 不当成完整验收。
- **待验**：入口或适配层已在仓库，真实部署（真通道 / 真远端 / 真宿主 / 真机器）尚未验证；⛔ 不数完成。
- **缺失**：未找到该要求的可用实现。
- **仅规则 / 语义纪律**：前者是可实现但当前只有契约；后者需 agent 或人判断语义，不能用字段齐全证明。
- **宿主相关 / 未联调 / 未验收**：需要真实宿主、通道或独立会话证据；不计为通过。
- **已退役 / 历史记录**：保留源编号作追溯，不恢复旧私有状态，也不拿历史结论当当前验收。

本轮判断包含读源码、专项测试、同一空工作区的冷启动集成与完整 `selftest --plugins`：运行时、其余 unittest 与插件自检的实际结果见最新记录；POSIX 远端用例在 Windows 跳过。具体计数以[验收记录](<VERIFICATION.md>)为准。冷启动 6 项与真实宿主探针、V1–V3 合成语义核分别记录；测试数量不代替功能覆盖。

## 源码证据入口

| 简称 | 源码与当前能力 | 不能据此宣称什么 |
|---|---|---|
| G | [治理](<../kernel/autoresearch/governance.py>)、[审计状态](<../kernel/autoresearch/audit_state.py>)、[文件绑定](<../kernel/autoresearch/audit_support.py>) | 审查独立性、豁免、关闭策略只认宿主核过的证据；`declared` 不等于 verified |
| W | [研究执行主链](<../kernel/autoresearch/workflow.py>)、[CLI](<../kernel/autoresearch/workflow_cli.py>)、[执行落点](<../kernel/autoresearch/execution_target.py>)、[生命周期投影](<../kernel/autoresearch/lifecycle.py>)、[review v2 交接](<../kernel/autoresearch/review_continuation.py>) | 闸绿只说明登记走了；生产 CLI 固定接 `Monitoring`/`DSHHost`/`Admission`/`ExecutionTarget`，不代表真实远端或真实评测器成本；review v2 的 `needs_approval=true` 只是交接声明 |
| R | [人读页供料与验收](<../kernel/autoresearch/reporting.py>)、[CLI](<../kernel/autoresearch/reporting_cli.py>) | 页面八节/四段可校验；结论易读性与科学性仍靠写页者与人 |
| N | [意图与过程监控](<../kernel/autoresearch/monitoring.py>)、[CLI](<../kernel/autoresearch/monitoring_cli.py>) | 没有宿主适配器时会话层不可判；报告形状合格不证明分析正确；V1–V3 只做过一次合成语义核 |
| D | [审批与入向](<../kernel/autoresearch/decisions.py>)、[CLI](<../kernel/autoresearch/decisions_cli.py>)、[飞书适配层](<../kernel/autoresearch/channels/feishu.py>)、[通道 CLI](<../kernel/autoresearch/channels_cli.py>) | 双回执按台账重算；`doctor` 只读、`status`/`overdue`/`authorize-check` 走 `DecisionService.readonly`；`reply_status` / `read_overdue` 按 source+event_id 配对；真实租户送达仍要有部署 |
| P | [进度采集与推进器](<../kernel/autoresearch/progress.py>)、[宿主联动](<../kernel/autoresearch/progress_host.py>)、[远端预检](<../kernel/autoresearch/progress_remote.py>) | 租约、D2 出口闸、preflight/next-round/schedule 可核；goal 从会话事件只读重放，`activation` 仍未知；远端分支已复用 RemoteWorkflow.check；完整资源检查器不可用时保持 unknown，不生成命令 |
| I | [问题台账](<../kernel/autoresearch/issues.py>)、[CLI](<../kernel/autoresearch/issues_cli.py>) | 台账只证明完成记录；`--exp` 进查重并做 unlinked/unknown 投影；命令是否真跑过仍靠 agent / 人核 |
| A | [执行准入](<../kernel/autoresearch/admission.py>) | 复用 `Accounts` 预算账本并核 `large`/`submission` 决策；**不含**远端资源租约 |
| V | [宿主证据](<../kernel/autoresearch/host_evidence.py>)、[专题隔离](<../kernel/autoresearch/workspace.py>)、[Runtime](<../kernel/autoresearch/runtime/service.py>) | 仓库自带只读 DSH 核验器；单次探针不等于完整真实链路；隔离单元建好不等于依赖已装、评测已通 |
| T | [专题协调](<../kernel/autoresearch/runtime/topics.py>)、[专题 CLI](<../kernel/autoresearch/runtime/topic_cli.py>) | 登记目录与分支不等于创建 worktree / 独立环境（那一步在 `workspace.py`） |
| C | [统一 CLI](<../kernel/autoresearch/cli.py>)、[治理 CLI](<../kernel/autoresearch/governance_cli.py>) | `init` 只建指令与空库；子命令转发不等于端到端可用 |
| S | [SSH 适配器](<../kernel/autoresearch/backends/ssh.py>)、[远端 worker](<../kernel/autoresearch/backends/ssh_worker.py>)、[受管远端](<../kernel/autoresearch/remote_workflow.py>)、[远端 CLI](<../kernel/autoresearch/remote_cli.py>) | 默认 `enabled=False`；`provision/submit/query/collect/cancel`、真实字节指纹与协议 v2 停止证据（`stop_verified` + `stop_evidence` + request/token/attempt 绑定 + `argv_sha256` 核冻结命令）已实现；本地 `start`、remote `claim` 与紧邻 `send` 用同一套事务内判据，TOCTOU 负例零 adapter 调用；`claim` 提交后、`send` 前调同一 `_lifecycle_call sync`，`running` / reporting / `AI_WORK` 立即生成，`unknown` 也保留投影，投影失败不伪终态也不阻 `cancel`。**真实 SSH / POSIX / 平台未验**；代码 / 题单 scp 上传到 `unit/code|input` 仍属独立部署步骤。⚠️ **停止边界**：worker 只核本 job 的进程组，不覆盖子进程主动 `setsid` 逃逸；更强隔离要部署 cgroup / namespace。Windows worker 无可靠组枚举 ⇒ `unknown`；Windows 本机安全用例是假 process + 真跨进程锁，真实 POSIX 仍 11 项 skip。⛔ 不能把 group-stop 等价成整台云机停止 |
| Z | [统一检查清单](<../kernel/autoresearch/assurance.py>)、[CLI](<../kernel/autoresearch/assurance_cli.py>) | 只读汇总 workflow/monitoring/decisions/issues/questions/reporting/review.continuation；每项带 required/applicable/exp_link/source，未知不记绿。含 workflow.audit / budget.reservation / remote.lease；预算复用 Admission.check_budget，远端未启动核本地可用资源、已启动核实际租约；起跑仍由原事务闸相邻复核 |
| Q | [普通提问台账](<../kernel/autoresearch/questions.py>)、[CLI](<../kernel/autoresearch/questions_cli.py>) | 普通提问独立于审批；入向答复只认 Inbox 已认证事件；默认 `blocking=false`；旧无 `exp_id` 记录投影 `unknown`，不改写、不猜关联 |

关键调用点（读源码）：`workflow.launch` 在**同一个写事务**里复核计划版本、来源哈希、审计状态、监控状态与执行准入，并复核 before 快照收据，通过后才占用 `wf_runs` 并起子进程；`workflow` 的意图闸**只认** `Monitoring.check_start`（旧 `Governance.check_start` 不接生产双重拦截），执行落点由 `ExecutionTarget` 解析出专题真实 `cwd` 与独立 venv，`Lifecycle` 在 prepare/起跑/复盘时自动写快照、AI_WORK、收据与 reporting 事件。公开 `workflow review` CLI 默认要求 schema2 的 `continuation`（判据证据、cost_scope、next_owner、needs_approval），旧格式 `--legacy-record` 只投影 unknown。`reporting.ack` 只有带 `--proof-json` 才可能出现 `verified`，否则只记 `declared`。`decisions.status` 按台账重算双回执，手写 `success` 不被承认；`decisions.authorization_check` 用 `execution_core` 对**这一份实际 plan** 重算指纹（argv / implementation / budget / case_sets 全保留）。`budget` 的 grant 在 `authorize` 的同一个 `BEGIN IMMEDIATE` 事务里先核 `trusted_ordering`（可信 session / seq / 宿主时间）再建实验，被拒整体回滚、零副作用；较新的 revoke 不能被迟到的旧 renew 复活。`issues` 的每次写都在 `BEGIN IMMEDIATE` 里重算哈希链，`--exp` 进查重键。`progress.outcome` 的 `advance` 先核只读 `read_overdue`（source + event_id 配对），超期或不可判即拒；`preflight`/`next-round`/`schedule` 只读给命令。`assurance.checklist` 只读聚合各层，未知不记绿。`admission` 与远端 Runtime 共用同一张 `budget_reservations`；`remote_workflow` 按计划 `authorization.scope` 构造 `Runtime(budget_scopes=(scope,))`，执行层核的就是授权那笔预留。`progress_host` 的 goal 来自 DSH 会话 `goal/change` 事件只读重放（projcache 只作诊断），`activation` 是进程内状态、从不落盘。

## 当前新增组件的证据边界

2026-11-13：观察者运行插件的纯函数与模拟宿主、UI的VM消息匹配、五插件配置生成和新机准备链均有本地测试。通知使用假spawn，不发消息；未修改或重启真实宿主。旧源摘要属于历史版本，当前来源以[最新指纹](<framework-sync-sources.json>)为准。

## 逐项验收

编号与目标正文逐条对应。缺口栏同时说明现有局部能力；表格记录本轮读源码结果，不是虚构生产实测。

| 编号 | 状态 | 实际能力与缺口 |
|---|---|---|
| A1 | 部分 | 原生goal与观察者源码已迁入，模拟自动轮可continue/complete；各版本（0.3.2–0.3.5）独立 CLI 加载与组件级固定 provider 证据见[验收记录](<VERIFICATION.md>)当前节；真实 Host / 模型 / dsh-source 适配器真实运行未验。 |
| A2 | 本地实现 | 前缀严格匹配，普通goal不介入；模拟宿主证明默认关闭与启用差异。前缀不是加载证明。 |
| A3 | 本地实现 | 观察者按专题续接独立无工具子会话（同一 `observerSession`），模型工具表为空、执行 guard 拒绝工具；既有续接池与插件源码已迁入。各版本（0.3.3 23 / 0.3.4 25；0.3.5 未跑 SDK）组件级固定 provider 证据见[验收记录](<VERIFICATION.md>)当前节；真实 SDK 自动轮、共享 GUI、dsh-source 适配器真实运行未验；不把 active entry 当作 A3 完整完成。 |
| A4 | 部分 | 插件核当前goal id/revision/round与active；停止、取消和卸载有合成负例。持久日志不能证明进程内armed；真实部署另验。 |
| A5 | 部分 | 契约要求真人resume，不重建目标绕额度；插件不调用resume、不改额度。宿主状态机与额度现场验收未做。 |
| A6 | 部分 | complete要求非空证据并调用宿主CAS，宿主拒绝时不写已完成。推进器保留needs_rearm。科学证据是否足够仍需判断。 |
| A7 | 部分 | 插件不hook提问工具、不实现代答。观察错误保存独立来源；推进器有结构化判词。真实提问等待状态仍须宿主验证。 |
| B1 | 本地实现 | `decisions send` 先页后卡；缺通道直接拒发，不假装送达。 |
| B2 | 本地实现 | `prepare` 的 `readiness` / `page_problems` 在缺背景、上下文或进展时拒绝生成审批页。 |
| B3 | 本地实现 | 自包含 HTML：六块必填、每条方案 13 字段、执行规范绑 `execution_fingerprint`（`execution_core` 保留 argv/实现/预算/题单全对象），且禁止外部依赖。 |
| B4 | 本地实现 | `status` 按台账重算：只有卡、没有同决策的页回执 ⇒ 不承认这条审批链。 |
| B5 | 本地实现 | 同上：只有页、没有卡回执 ⇒ 不承认。 |
| B6 | 本地实现 | `reply` 生成带实验编号的文本，编号与决策绑定；真实通道未验。 |
| B7 | 本地实现 | `inbox` 落真实入向事件并校验事件、实验与收件人一致。 |
| B8 | 部分 | 上下文页可作附件发送并留回执；`channels/feishu.py` 是可离线驱动的真实 HTTP 适配层，文件上传 + GET 复核路径在离线夹具里跑通，但**真实租户上传与送达**未验（部署默认 `send_enabled=False`）。 |
| B9 | 宿主相关 | 附件能力只能用实际上传与送达结果验证；仓库带真实适配层与 `channels doctor` 本地诊断，真实租户权限与送达仍须部署实测。 |
| B10 | 本地实现 | 两小时未明确批准自动取消（`APPROVAL_TIMEOUT_SECONDS = 7200`），不消费短码、不自动采纳推荐项。 |
| C1 | 已退役 | 专门联络子会话已取消，不恢复为必做。 |
| C2 | 已退役 | 专门联络子会话已取消。 |
| C3 | 已退役 | 原角色已取消，历史探针不外推。 |
| C4 | 已退役 | 专门联络子会话已取消。 |
| C5 | 已退役 | 专门联络子会话已取消。 |
| C6 | 已退役 | 专门联络子会话已取消。 |
| D1 | 部分 | `decisions overdue` 给 300 s + 4 s 的回复窗口诊断，并可按事件定位；「自动回复」不是本层职责。 |
| D2 | 本地实现 | 超期入向让 `progress` 的 `overdue` 维度优先；`outcome advance` 落账前核只读 Inbox（`_require_no_overdue`），超期或不可判即拒并指明先回复用户；安全收尾用显式 `safe_action`。回复按 `source + event_id` 配对，同号异源不串，未指定 source 的旧回执不算已回复；`event_time/now/grace` 非有限或非正判不可判。普通提问（我们→用户）默认 `blocking=false`，不是 D2。真实通道入向未验。 |
| D3 | 部分 | `inbox` 台账 + 受管 `watch` 能承载投递；`channels doctor/listen/poll` 与 `decisions --channel-config` 已提供，验签与加密入向可离线跑通，真实通道订阅与叫醒未验。 |
| D4 | 本地实现 | 卡点击按执行/拒绝处理并留回执，不再排队等文本回复（`CARD_CLICK_INTENTS`）。 |
| D5 | 宿主相关 | 群聊触达条件（@、白名单等）属通道适配；适配层可离线核验签、允许列表与加密事件，真实群聊触达仍须部署实测。 |
| E1 | 部分 | 页面更新、整轮回执、原始证据保存都有入口（`reporting`）；「聊天结论可单独理解」仍是语义判断。 |
| E2 | 本地实现 | 运行事件带实验号；`issues record --exp` 进查重键，旧无 `exp_id` 记录投影 `unknown`、显式空为 `unlinked`，`link` 追加关联不改写；`assurance.checklist` 汇总 reporting/monitoring/decisions/issues 的 exp 关联并列出 `unlinked`。assurance 的 audit/budget/remote 三项补丁另计（见 E4）。 |
| E3 | 部分 | 计划要求 `baseline`，比较检查同题同条件；缺旧阶段统一入口（旧闸不恢复）。 |
| E4 | 本地实现 | `assurance.checklist` + CLI 已按 exp 汇总 workflow/monitoring/decisions/issues/questions/reporting/review.continuation 的 ok/blocked/unknown、required/applicable 与 source，未知不记绿；另含 workflow.audit、budget.reservation、remote.lease：预算与实际起跑复用同一判据，远端按未启动/已启动/已结束分阶段投影；未知不算通过，检查不签发授权或占资源。 |
| E5 | 本地实现 | `workflow review` schema2 必须填 continuation：下一步判据 + 证据、`cost_scope`、`next_owner`、`needs_approval` + 理由；公开 review 默认 `require_version=2`，旧格式需显式 `--legacy-record` 且缺失字段投影 `unknown`。下一步写「等待批准」是合法交接，不代表已批；执行前仍由 `Admission` / decisions 核真实批准。 |
| E6 | 仅规则 | 计划契约含研究设计要求；「从判据反推要改变的量」没有强制材料。 |
| E7 | 本地实现 | `questions ask/open/answer/declare/enqueue/link/expire/cancel` 独立于审批；答复只认 Inbox `authenticate` 过的入向事件，并要求问题号或已送达消息绑定；默认 `blocking=false`，不是 D2。专项含本地 FeishuChannel 认证与公开 CLI 子进程，无出网；真实租户与真实用户回复未验。 |
| E8 | 部分 | `decisions prepare` 有 `needs_user` 与 `hook` 判词；显式表态的语义仍靠人或 agent。 |
| F1 | 语义纪律 | 已有正式审批链入口；「不许只在会话界面提问」仍要人/agent 遵守。 |
| F2 | 语义纪律 | 编号校验可做，内容归属仍须读内容。 |
| F3 | 语义纪律 | 答复是否基于原始产物，字符串检查证明不了。 |
| F4 | 语义纪律 | 六块存在不证明人能看懂。 |
| F5 | 部分 | 观察者、goal状态与受管作业分开验收。watch需真实job登记并处理后rearm；真实回传未验。 |
| F6 | 已退役 | 联络角色取消，不恢复为必做。 |
| F8 | 部分 | 完整 bundle 与捕获文本比对可用；「宿主实际读了哪几段」仍无可信宿主读事件。 |
| F7 | 语义纪律 | 没有全会话提问扫描器；靠人/agent 自查。 |
| F9 | 语义纪律 | 可信身份与语义整合仍依赖部署与独立核对。 |
| G1 | 历史记录 | 仅保留编号；不复制历史问题状态，现行范围见 B 组。 |
| G2 | 历史记录 | 旧实测状态不转移；新部署仍须独立端到端验收。 |
| G3 | 历史记录 | 具体比赛提交资料不迁移；通用产物完整性不能冒充官方提交对账。 |
| G4 | 历史记录 | 不复制旧台账；通用要求见 E4 与 §9（问题台账已实现）。 |
| G5 | 历史记录 | 不补造历史页；新审批页由 `decisions prepare` 生成。 |
| G6 | 历史记录 | 真实历史消息不公开迁入，新入向按 D 组验收。 |
| H1 | 部分 | 观察者goal主推、推进器同时补足已进入源码和配置；合成自动轮及事件通知测试通过。真实连续推进未验。 |
| H2 | 本地实现 | 观察者从后续自动轮介入，按专题续接同一身份；暂停/解除 armed 只挂起、身份落盘冷续接；换主会话按宿主 `parentSession` 归属边界处理（旧 child 已回收才另建且预算累计）。防重复 next、不吞事件；真实跨主会话交接未验。 |
| H3 | 部分 | 目标变更使在途观察作废；声明式远端采集仍保留原输出与指纹。真实SSH和远端产物未验。 |
| H4 | 部分 | 插件核活跃目标与轮次，goal重放仍仅是持久状态。activation/armed需进程内证据，不把通知当恢复授权。 |
| H5 | 部分 | complete先被宿主接受再落完成消息，缺证据不完成；进度采集器配置化。科学完成条件由agent和人判断。 |
| H6 | 本地实现 | 观察者非法响应重问，异常或pause按原自动轮继续，不调用pause/block；用户停止优先。进度采集失败独立通知并留原错。 |
| H7 | 本地实现 | 观察与诊断保留独立source，不改用户原话。推进器outcome三出口与needs_rearm保留。 |
| H8 | 部分 | 沉默只放权推进、不批任何申请：`allowed=false` / `continueWork=true` / `selectedOption=null`，不选第一项 / hold / yes；只有平台线上提交永不代答（2026-11-30 真人裁定），沉默本身不给任何许可；旧重启特例已去掉。ask 分类的实现与剩余缺口统一见 H12，不在本行重复。本仓库只按读码与离线夹具记录，真实飞书通道未验。 |
| H9 | 部分 | 每条 ask 独立身份与计时：稳定 `askId`（goal/revision + 归一化问题文本 + 实际发出的有序选项）与独立 timer / 回执 / 终态；新 ask 不覆盖旧 ask；同题不重发、不重置窗口；跨普通 goal 轮仍回传一次。真实 goal 轮未验。 |
| H10 | 部分 | 只有 `source.kind=user` 算人；系统来源 / 子会话 / compact / 机器事件既不取消计时也不当批准；真人消息只记 `handled`，不推断该 ask 已批。 |
| H11 | 部分 | 送达只认真实结构（pipe 排空 + 外层 `mode=commit` / `sent=true` / `returncode=0` + 内层 `ok=true` + `data.message_id`），不认文本或同形字样；确认送达不是批准，仍 `allowed=false`。 |
| H12 | 部分 | 已接：确认判定取首个 receipt（strict first receipt）、120 秒窗口、`delivery-unknown` 不批准且不自动补发、仍 `allowed=false`；**有效 q 的原始 options 不可解析时按实际 options 复算记 `unparsedOptions`（只 >0 才写，不信自报），超时结论判 `unparsed-conservative`（submit 优先，不重发）**。未接：便携 lifecycle 的独立 `payloadTruncated` 结算分支与传输后截断自动识别。发送适配器已拒绝后端明确报告 `payloadTruncated=true` 的成功回执，保留标记并返回 unknown、不补发；非布尔标记按畸形回执拒绝。发送适配器新增显式 `--message-format card` 通知卡片，无审批按钮。显式 `--fallback-text-on-unsent` 仅在 commit、契约内前置 `SystemExit` 拒绝、计数 runner 从未进入时回退一次完整 text。已进入 runner、缺 mid、非零结果或意外异常不触发回退。回执记录请求格式、最后尝试格式及回退路径，不代表批准。`3bfd7ef` 已同步 main。卡片构造后及真实 runner 入口核对载荷，拒绝截断、替换和重复 JSON 字段。main Python 49 tests + 8 subtests 通过，报告 `temp/r482-main-python.xml`。main Node→Python 9/9、零跳过，包含唯一 text 回退报告截断后失败且不再补发，报告 `temp/r482-main-bridge.xml`。默认 text 未变，卡片未启用或部署，真实送达未验。本行仍判部分，不能用新适配器成绩覆盖旧整库。 |
| H13 | 部分 | 已接：入口处 deadline 复核（120 秒从确认送达起算）；**本地 await 后与 commit 前 state / current / deadline / version 复核（stablePersist、queueEvent、最终 current 共 3 处；fake host）**；注入式 receipt transport（迟到 close/error 经 `onReceipt` 由 lifecycle 精确路由 / 本地记账 / 审计，只延不缩、deferred / audit；首 unknown 后只 audit）。未验：真实 Host 加载与队列消费时序、真实窗口中的迟到回执重排 / update / audit 落盘。 |
| H14 | 部分 | 事件落盘失败降级 `persist-failed`，仍 `allowed=false`，不停本轮已授权工作。 |
| H15 | 部分 | 已接（fake host 离线 + 真实 local SDK 装配 11/11，fixed scripted provider + fake sender）：暂停 / 解除 / 换 revision / 换 goal / 父会话失效 / 卸载 / 重载 ⇒ 旧结论（含放权推进）作废，留 `ask-voided`；消息层旧超时结论逐条 `ask-voided` 审计事件 + 一条聚合提示（source 非真人 / 非批准），同步 commit 窗口消除 consume→交付 await 竞态（verified probe：该条旧超时提示提交后，若 goal 变化或真人介入，下一次检查会移除**该条旧超时提示**；真人消息照常保留、不被拦截）；strict JSON source 省略 `undefined` 键后，voided / human block 可在真实父 provider request 到达（index9 / index10）；`instanceId` + `goalEpoch` 资格戳保留。未验：真实 Host / 真飞书 / 真实审计落盘验证；1.4 s 退出前磁盘 JSONL 未 flush，不称重启恢复。 |
| H16 | 部分 | 账从原始工具取：读 `events.jsonl` 原始事件与 `feishu_send.py` 回执，不用报告或转述次数当证据。 |
| H17 | 部分 | 放权不外溢：不通过审计、不改 owner / 来源判定、不放开其它高风险入口（现行只有受控 `launch_preflight` / `tool_exec` 已审动作 / 安全停机，不新增门槛）、不新增预算 / 真机 / 重启 / 线上提交授权；**M12 沉默通道尚未实现**，沉默不当批准。 |
| H18 | 部分 | 停止未确认跨实例保留：`stopUnconfirmed` / `busy` 保护，只有同 key 同 childId 的真实 `confirmed` 能清；读盘失败 / 损坏 / 消失只暂跳该 key，主 agent 继续，childId 与预算不重建。 |
| H19 | 部分 | 换主会话后宿主只认 child 的 `parentSession`；旧实例仍活且拿不到精确活实例 ⇒ `HANDOVER_HOLD`、0 次新 start、0 次硬发、不新建、不造假墓碑（不是停止未确认）、不循环维修、不发飞书、不重置次数，主 agent 按既有授权继续；旧实例消失后下一轮自动另建，预算不重置。 |
| H20 | 部分 | 观察者不会自己挂上来：同一真人回合 `get_goal` →（缺则 `create_goal`）→ `get_goal` → 紧接 `claim` / `recover`；绑定入口不建 goal、不 resume；`disarmed` 不自动 resume。 |
| I1 | 部分 | 页面正文按 `body_sha256` 与来源清单、验收回执绑定：`RECEIPT.json` 同带 `sources` / `source_fingerprint` / `body_sha256`，心跳与 mtime 不替代。真实 scribe 页只做过一次字节回演探针，完整链路未验。 |
| I2 | 本地实现 | 完整供料和旧页保留；新增scribe交接接料检查，缺负责人判断或下一步则退回；建议未经采纳不能写成决定。 |
| I3 | 部分 | 八节 + 第 3 节「假设 → 判据 → 设置 → 结果」可校验；历史轮数与页长不设上限，同轮重复只提示，历史留在本页；「计划与启动状态」的关联仍靠事件记录。 |
| I4 | 本地实现 | `round-check` 要求整轮终态、负责人判断与当前页回执；单臂结果不能冒充整轮。 |
| I5 | 本地实现 | `diagnose` / `status` / `check` 只读：不改页面、锁、日志、DB；`decisions` 的 `status` / `overdue` / `authorize-check` 走 `DecisionService.readonly`，构造时不建表、不建目录、不装通道台账；缺库或旧 schema 判「不可判」，不冒充通过；证据不足写「待核」。 |
| I6 | 本地实现 | `diagnose` 按 checkpoint 龄期与实际存活判定，过期 checkpoint 不能冒充实时运行。 |
| I7 | 本地实现 | `workflow finish` 记真实原因与退出码；文档失败只追加事件、不改退出码、不阻安全停；报告待更新由 `status` 队列给出。 |
| I8 | 本地实现 | 机器流程状态写 `.autoresearch/state/reporting/<专题>/` 与 `process_status/`，与人读页分开；心跳不算研究进展。 |
| I9 | 本地实现 | 八节内容与四段来源由 `validate_status_page` 校验；页面是否真的易读仍靠写页者与人。 |
| I10 | 本地实现 | 旧流程字段不再是新页必填，旧页按 `legacy` 只读兼容。 |
| J1 | 本地实现 | `workflow prepare`核假设、判据、实现五项+files和显式argv；source可选，新模板默认exploratory并含停止条件；确认性保留阈值+理由。探索性无source正例已走准备主链。 |
| J2 | 本地实现 | 按授权、实际运行身份与比较条件判过期；叙述来源与同实质版本可复用，证据/实现字节仍核；准备后新增用户原话可经负责人逐条自查复用，详见[计划契约 §11](<../kernel/contracts/plan.md>)。 |
| J3 | 本地实现 | `check` 与 `launch` 都用实际 argv 与事前声明逐项比对；不符时零子进程。 |
| J4 | 本地实现 | 本地与远端复用门槛/对照检查，按精确比值判；显式null不可绕过，探索计划不强加数字阈值。全过才产出预检记录（launched=false），真实启动记录绑定`wf_runs`的计划哈希、实际argv、UTC及run_id；仍需有证据的`wf_reviews`，不恢复旧终点闸。见[起跑回归](<../tests/test_launch_record.py>)。 |
| J5 | 本地实现 | 同专题前轮已结束但未复盘 ⇒ 拒开新轮；被否定假设重试必须在计划里写新条件与来源。 |
| J6 | 本地实现 | 同一 `plan_id` 已启动过 ⇒ 拒再 prepare / 再启动（不许事后补造）；新轮次用新 plan id。 |
| J7 | 本地实现 | `reporting check` 是页面验收入口：查研究八节、每块四段与来源；不是只有函数。 |
| J8 | 部分 | `reporting ack --writer-role scribe --writer-session` 才验收；带 `--proof-json` 走 `DSHHost` 核派工与写入。已做一次真实宿主探针（`verified=true`、八节无错），完整链路未验。 |
| K11 | 本地实现 | `legacy_state` / `legacy_exempt` 只认真实过去的 `wf_runs`，且明写「历史豁免 ≠ 审过」。 |
| K1 | 本地实现 | 默认必审；`workflow.launch` 在没有当前审计时拒绝起跑（统一入口已接线）。 |
| K2 | 本地实现 | 关闭审计要宿主核过的用户命令，且必须晚于最后一次 `prepare_audit`；关闭后不能再准备。 |
| K3 | 本地实现 | 只接受 `{session_id, seq}` 的 proof，命令由本层构造并逐键比对；`DSHHost` 读真实日志，宿主绑定正例在专项测试里（计数以测试为准）。真实通道未验。 |
| K4 | 本地实现 | 审计者≠负责人，且必须是宿主证明的新 spawn 子会话；fork / 继承被判拒。 |
| K5 | 本地实现 | coverage可省或partial，不再强制七键、固定三组检索与ok逐项举证。focus恰三项、三态决定和实质意见仍核验。 |
| K6 | 本地实现 | unknown可写一句说明，不必建issue。blocking须实质理由且只能是跑完判不了假设或结论必然说不清。 |
| K7 | 本地实现 | 意见逐条处置；小修correct主会话自查，sources可空，不占审计次数，不需minor_fix_paths授权。绑定字段的纯文字修正显式wording_only并核before/after。 |
| K8 | 本地实现 | 阻断只由后续报告的 `resolves` 或宿主核过的用户 `waive` 关闭；`correct` 不能关阻断。 |
| K9 | 本地实现 | 核心设计、执行参数、题单、实现身份或实际字节变更使审计过期。主链及只读预检已传workspace；普通证据路径、定位和措辞可自查，不能掩盖真实变化。 |
| K10 | 本地实现 | 审计超时 / 失败 / 损坏 / 不可判都不放行；`workflow` 侧遇不可判直接拒。 |
| K12 | 本地实现 | 每实验默认首审 + 最多一次增量复审；扩额要宿主核过的用户 `extend`，不能自扩。 |
| K13 | 本地实现 | 三态 `proceed / minor_fix / blocked` + 三项审查重点 + 阻断/非阻断理由。 |
| K14 | 本地实现 | `governance audit-declaration`从报告文件生成六键短声明，`record_audit_file`核字节SHA256与决定问题一致；声明入口只读。真实宿主消息可见性另验。 |
| L1 | 本地实现 | 默认关闭；缺开关、坏JSON、非布尔不启用。只有用户明确要求后顶层enabled=true启用；关闭时不要求登记、评估、派工，保留历史active/blocked账且不拦起跑。启用后的语义判定仍需用户/agent。 |
| L2 | 部分 | 四态与替换 / 撤回 API 有，替换或撤回必须带新原话来源；「新原话到了就该触发状态变更」仍由 agent 显式登记，真实多轮宿主未验。 |
| L3 | 部分 | `monitoring prepare` 固定截止快照与派工材料，`record` 核 `evidence_reads`；宿主层「先读原话再读结果」的读序核验未端到端。 |
| L4 | 部分 | 报告要求逐轮 trajectory 字段；跨轮偏移定位未做独立验收。 |
| L5 | 本地实现 | `monitoring respond` 逐条处置意见（理由 + 来源），declined 不消除阻断。 |
| L6 | 本地实现 | 关闭时三类事件no-op且零账新增；启用后才按结果分析、用户更新、重大偏差触发，心跳不触发，prepare仅在有待审事项时可用。 |
| L7 | 部分 | 关闭时不因监控过期拦起跑。启用后继续核owner/seq及原始证据版本，过期不抹掉未闭合问题；真实多轮宿主继承未验。 |
| L8 | 本地实现 | 单轮失败仍可 active；`blocked` 与 `closed` 分开；退出只认四条理由。 |
| L9 | 本地实现 | 完整监控 JSON 校验（prepared_id / intent / trajectory / findings / issues / next_direction / closure / covers / evidence_reads / direction_sha256），并逐字核用户引文。 |
| L10 | 部分 | 安全动作（collect / stop / package / rollback / halt / checkpoint）豁免；缺监控不阻停机已在 `check` 侧体现，端到端未验。 |
| L11 | 语义纪律 | 新证据支持且仍连着目标的合理换方向可推进；判断靠人/agent。 |
| L12 | 语义纪律 | 证据是否支持解释由独立会话判；本层不代替。 |
| L13 | 本地实现 | 缺策略直接disabled放行，不读会话日志。启用后启动入口核遗漏、过期、未处理意见与hook，并在占用事务内复核；安全停机不拦。 |
| L14 | 本地实现 | 报告建议闭合 ≠ 已闭合；只有带可信证据的 `close` 改变状态。两路都可：旧 `--proof` / `--proof-seq` 与自然语言 `--user-quote`（内联 JSON / `@文件` / `--user-quote-file`，`{session,seq,text}`）互斥；独立报告必须 current + 新 spawn，且 `closure.user_command` 的 expected 与用户原话同条绑定。`withdrawn` / `replaced` 可用，`achieved` / `unsatisfiable` 不能靠原话绕过。 |
| V1 | 部分验收 | 已用 3 个合成案例（`tests/fixtures/monitoring_semantic_cases.json` + `monitoring_semantic_review.json`）由**新 spawn 的独立会话**读并裁决。V1 首次报告虽 `cited_seq` 未越界，却在 assessment 里提到截止后的数据，被父会话拒收后改为只用 seq 1–4 才通过——**修订后通过，不是一次通过**；也不能据此宣称机械隔离成立。 |
| V2 | 部分验收 | 同一轮合成语义核中，独立会话指出主分析把候选 7/10 写成 9/10、并把「更快」当成成功证据（目标偏移），给出阻断。仍不是完整 Monitoring 生产 JSON 端到端。 |
| V3 | 部分验收 | 同一轮合成语义核中，合理探索负例得到 `issues` 为空、证据完整、允许继续，没有为有内容编造阻断。仍不是完整生产端到端。 |

## 无编号要求的迁移差额

| 范围 | 当前状态与缺口 |
|---|---|
| §0 | 事前材料 → 起跑 → 结束 → 分析 → 报告 → 下一步**已有入口**（`workflow` + `reporting` + `progress`）；冷启动集成 6 项已在**同一个空工作区**跑通：公开 `init` → 真实 Git/venv → 真实 Monitoring → `Accounts`/`Admission` → `DSHHost` 解析合成日志的独立审计 → 真实子进程 → 复盘 → 生命周期快照与报告投影 → scribe 字节回演 `ack verified`；随后第二轮在同一 `series-small` 上另预留 3（`budget.max_cost_units=3`）真实跑通，账户 `reserved_units=6`、`spent_units=0`，两笔 unknown 成本都保持 `reserved` 不结算；第三轮因未复盘被拒。真实云机 / 平台 / 通道的端到端冷启动未做。 |
| §0.5 | 有 `declared` / `verified` 两级与纪律边界；「代码 / agent / 人三层自动」的自进化闭环仍只有局部工具（问题台账 + 文档冷件 + 经验确认）。 |
| §0.6 | 部分 | `progress preflight` / `next_round` / `schedule`：候选与 stage 由调用方显式给，或取冻结计划的 `research.stage` / `stage` / `execution.stage`；**不扫描生成计划、不猜科学计划**。每个候选只读核审计/监控/准入/预算/资源租约并按阶段排序；真实机器空闲、五边界与单机让位仍属部署/人工判断。 |
| §8 | 事务停止、起跑核材料、审批页先行都有入口；「304 秒内接住用户」「先 HTML 后卡」的真实送达与 12 小时整批成本仍未端到端验收。 |
| §9 | **问题台账已实现**（首错登记、精确查重、显式负责人、修复、复验 argv+退出码、冷件不覆盖、失败可诊断）；语义判断（这个错算不算同一个、修得对不对）仍由 agent / 人核。 |
| 专题 | 有真实隔离单元（worktree + venv + 文档 + 前后快照）与归属/世代/交接；「远端隔离与依赖装好」仍需实验适配器核查。 |
| 复盘自进化 | 有 `trajectory_review` 契约、经验 REV 确认与文档冷热登记；执行 ↔ 交付的投影（AI_WORK、收据、before/after 快照、reporting 事件）已自动接线。**真实远端一轮的完整供料与复盘验收**未做，语义纪律需真执行。 |

## 补齐顺序与完成判据

1. **本批通用补项已验收**：统一检查已补审计、共享预算与远端租约，progress CLI 超期源固定只读真实 Inbox，远端预检与真实 assurance 组合通过；仍需执行前的事务复核与部署验收。
2. **本地夹具已验的接线**：统一监控（唯一意图权威）、占用事务内复核、执行规范全对象审批绑定、宿主 goal 持久事件重放、独立 cwd/venv、自动生命周期 / 报告投影、通道 `doctor/listen/poll` 与 `decisions --channel-config`、预算可信时序 / fence、自然语言 close 两路、受管远端（同一笔预算、协议 v2 停止证据、`argv_sha256`、事务内 TOCTOU）、review v2 交接、普通提问、问题 exp 关联、D2 出口闸、progress preflight/next-round/schedule 均有专项测试与合成夹具证据。
3. **真实部署待现场验收**：真实通道租户送达 / 收件与回复；真实 SSH / POSIX 停止、机器空闲与远端代码 / 题单上传步骤；真实云机 / 平台提交。这些仍须部署方提供凭据、机器与现场证据。
4. **完整冷启动的真实版本**：合成冷启动 6 项已过；还需从 clone + 空工作区跑真实云机 / 平台 / 通道，并区分合成离线 / 真实宿主 / 真实远端 / 真实通道四种证据。
5. **语义纪律的执行记录**：结论条件、页面可读性、审查质量由 agent 主动完成并留原始材料；V1–V3 只是 3 个合成案例的一次独立核，不是生产 JSON 端到端。

**「功能迁移完整」的判据**：全部适用要求都有证据。个人配置（通道、机器、比赛资料）缺失本身合理；**通用功能缺失不能归为「只需填配置」**，也不能靠「让 agent 补一段代码」把首次可用性补圆。

## 基础迁移的历史验证

以下保留2026-11-09基础迁移证据；2026-11-13当前完整回归、新克隆与观察者新增证据以[最新验收](<VERIFICATION.md>)为准。

- 【实测】`python -X utf8 -B tools/check_repository.py`：UTF-8、语法、已知私人值签名与文档链接检查**无错误**。它不证明不存在未列入规则的私人信息。
- 【自查】验收表旧 109 个编号子序列、顺序与预期表一致，无漏号/重号（2026-12-10 起另含 H10–H20）。
- 【历史】`python -X utf8 -B research.py selftest --plugins` 曾全绿；本批新增专项见下，未把新旧测试合成最终总数。具体计数以[验收记录](<VERIFICATION.md>)为准。
- 【本批专项】E5 的 review v2（schema2：criterion/evidence/cost_scope/next_owner/needs_approval；公开 review 默认 require2、`--legacy-record` 保 unknown）、workflow、lifecycle、冷启动（已升 `require_version2`）专项通过；Questions 39 项（本地 FeishuChannel 认证 + 公开 `questions answer --channel-config` 子进程，无出网）、Issues 34 项（旧无 exp 兼容、exp 查重、append link）通过；assurance 39 项、progress advancement 30 项（含真实远端 helper + assurance 组合与 CLI 静态快照拒绝）、原 progress 32、remote helper 17 + 原 remote 47、D2 回复绑定 5 + decisions 47 + progress_host 34 通过。各模块计数不是最终聚合，总数以[验收记录](<VERIFICATION.md>)为准。
- 【实测】冷启动 6 项：同一空工作区经公开 `init`、真实 Git/venv、真实 Monitoring、`Accounts`/`Admission`、`DSHHost` 解析合成日志的独立审计、真实子进程、**review v2**、自动快照/报告投影与 scribe 字节回演 `ack verified`；第二轮在同一 `series-small` 另预留 3 并真实运行，账户 `reserved_units=6`、`spent_units=0`，两笔 unknown 成本都保持 `reserved`，第三轮因未复盘被拒。夹具是合成的，不当作生产授权。
- 【实测】V1–V3 合成语义核：新 spawn 独立会话读 3 个案例；V2 识别 7/10 被写成 9/10 并阻断，V3 合理探索负例放行；V1 **修订后**通过（首次报告在 assessment 提到截止后数据）。不是生产 JSON 端到端，也不证明一次通过或机械隔离。
- 【已实测的真实宿主探针】① 独立子会话：固定 JSON 报告的 spawn / 父子绑定 / 原文逐字相等均 `verified`；② 实际 scribe 从空工作区经 init + provision + prepare 写到 `functions.write` 整页，`DSHHost.ack` 回 `verified=true`、`session_verified=true`、`delivery_verified=false`，八节校验无错。**单次探针不等于完整真实云实验。**
- 【已实测的真实宿主探针】③ `HostAdapter.verify_job`：真实 `DSHHost` 读持久日志，对实际后台测试命令 + jobId 做精确唯一绑定，返回 `verified=true`、来源为宿主持久日志、工具为 pwsh。它只证明**作业登记所需的来源绑定**，不证明 watch 真叫醒负责人或作业仍存活；输出只有聚合，不含日志 / 会话正文。
- 【已实测】自然语言 close：`monitoring close --user-quote`（内联 JSON / `@文件` / `--user-quote-file`，`{session,seq,text}`）与旧 `--proof` / `--proof-seq` 互斥，已用真实 `DSHHost` 读合成 spawn / 用户日志核过；独立报告要 current + 新 spawn，`closure.user_command` 与用户原话同条绑定；`withdrawn` / `replaced` 可用，`achieved` / `unsatisfiable` 不能靠原话绕过。日志是合成夹具。
- 【未验】真实通道租户送达与收件、真实 SSH / POSIX 停止与机器空闲、远端代码 / 题单上传步骤、真实云机与平台提交、当前模型请求的实际完整注入、`progress-host` 的 activation 语义（进程内仍标 unknown）、受管 job 的真叫醒与存活。⚠️ 停止只到**本 job 进程组**：子进程主动 `setsid` 逃逸不在覆盖内，更强隔离要部署 cgroup / namespace；Windows 无可靠组枚举判 `unknown`，不能把 group-stop 当成整台云机停止。本文没有宣称这些通过。

## 基础迁移范围

本轮迁移把研究执行主链、执行准入与共享预算、意图与过程监控、人读页供料与验收、通道配置与收件、受管远端执行（含协议 v2 与事务内 TOCTOU 复核）、生命周期投影、宿主证据核验、问题台账、普通提问台账和统一检查清单接成可调用入口，并保留旧 109 个编号子序列的逐项验收（另含 H10–H20）。

**本次逐项复核发现的通用实现缺口已补齐并通过整库回归**：统一检查、复盘交接、普通提问、D2 继续推进检查、本地/远端预检和显式阶段排序都有实际入口。E2/E5/E7/D2/A1/§0.6 已有实际入口与专项测试，但真实部署、真实宿主唤醒/激活、真实租户与部分验收仍按上表记待验，不因本轮测试通过改判为完整迁移。

**真实部署仍待验收**：真实通道租户、真实 SSH / POSIX 停止与机器空闲、远端代码 / 题单上传步骤、真实云机与平台提交。部分验收项已在上面逐条标注。合成夹具和单次探针不替代现场验收；旧终点闸也不恢复为必跑条件。
