<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: session-<UUID> (DSH agent, 2026-11-10 12:16 +08:00)
LAST-EDIT: DSH agent（2026-12-04）。补提问即时转交服务、冻结测试与公开加载结果；真实送达未验证。
PREVIOUS-LAST-EDIT: DSH agent session-<UUID>（2026-11-29）。**修跨主会话接手**：宿主只认 child 持久 header 的 `parentSession`，换主会话后旧 childId 不能续接。现在按三条可证路径处理（旧 child 已回收 ⇒ 另建且预算累计；可停 ⇒ 先 interrupt+drain 后另建；都不成立 ⇒ `HANDOVER_HOLD`、0 start、只说明一次）。现场是 finetune 连续 11 轮 `belongs to another parent session`。同时记：本批本地回归 47/47（池）+ 115/115（观察者）+ 22/22（审阅续接），**⛔ 真实跨主会话交接仍未在真机复验**。此前同批记录实验优先、可证恢复、三模块冻结、180/180 与正式热加载（0.2.9，PID 112808，11:22:30.365Z）。改前件 archive/session_handover_20261129/README.md。
PREVIOUS-LAST-EDIT: DSH agent session-<UUID>（2026-11-29）。按用户最新裁定改为沉默放权推进，不批准任何申请。不推进不得作为默认。旧批次读数保留为历史。
PREVIOUS-LAST-EDIT: archive-author-05 的部署/验收子会话（DSH agent，2026-11-28 12:2x +08:00）。新增最前「现行机制概述〔2026-11-28〕」与末尾「2026-11-28：询问联动修复」两节：多 ask 独立（每条 askId/独立 timer/回执）、跨普通 goal 轮回传一次（r313）、`source.kind=status-review` 等自动来源不再算人（r319）、回执只认 `feishu_send.py` 真实结构（外层 `mode/sent/returncode` + 内层 `ok`/`data.message_id`，不认文本/argv/note/顶层 mid）、永不代批收窄为重启授权与线上提交、`events.jsonl` 留痕、不补批旧 ask、不 resume blocked；并填**实测**：冻结 hash（observer `5150E34A…` / test `416BA7D2…`）、独立四套 109/109、18 条端到端夹具 + 旧版负对照、部署 release `f14193cd…`（`03:24:01.351Z` loaded、pid 112808、配置逐行不变）、goal 快照未变（finetune 仍 blocked 110/320）；如实记 trace-waste `stopUnconfirmed:true` 安全保持。改前件 `install/dsh-goal-observer/archive/ask_link_fix_20261128_docs/`（38,408 B · `88106D55…`，逐字节 + SHA256SUMS）。
PREVIOUS-LAST-EDIT: archive-author-06（DSH agent，2026-11-27）。新增「第六批：busy 卸载身份合并 / 首轮身份 / UNCONFIRMED_STOP 安全保持」一节：四份最终 freeze 指纹（`40d4d5b4…` / `85e85b4b…` / `503b38c2…` / `2b01ced0…`）、作者 90/90 与独立验收 90/90 + 两处决定性负对照、P2-1 闭合后独立复跑 91/91、**已实际部署**（release `6519350d…`、`09:44:10.645Z` loaded、profile `a0c119ed…` 只改 id/name、身份未变）、三处修复语义，以及四条不许写成事实的边界（加载≠回收≠真实回合 · 版本串未变按 release hash 辨识 · 重载不清未确认记录 · P2-2 未接线）。改前件 `install/dsh-goal-observer/archive/README_20261127_改前_第六批身份语义.md`（31,419 B · `C1F53759…`，逐字节一致）。
PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 17:5x +08:00）。新增「独立复核批」小节：只同步已复核事实（旧式 ask 红线扫 q+options、无来源消息时 outcome=null、暂停期间身份可在后续恢复中复用、C1 只读契约核对），四组 67/67 离线读数，并写明**源码已修、未部署、未做真实 goal 暂停/恢复实测**。改前件 temp/rootcause_framework_checks_20261127/archive_pre_change_round3/（28,275 B · sha256 `c437637e…`，逐字节一致）。
PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 16:1x +08:00）。新增「证据面 + 维修任务 + 问人红线版」一节，按当前源码（`0.2.5-headtail-evidence`）同步四点语义，并把「源码版本」与「已加载」分开写清、给出加载判据；⛔ 不写部署成功。改前件 temp/rootcause_framework_checks_20261127/archive_pre_change/（22,249 B · sha256 `fae55c34…`，逐字节一致）。
PREVIOUS-LAST-EDIT: archive-author-01 主会话（2026-11-23 10:1x +08:00）。新增「挂起 + 身份落盘」一节（0.2.2-park-durable）：goal 暂停/解除 armed 只挂起不释放；专题身份每轮落盘 identity.json，插件热重载/宿主重启后冷续接同一观察者；安装器升级模式改连条目 ID 换（同 ID 换 name 实测不触发宿主装载）。改前件 `AutoDL实验/框架/archive/observer_park_before_20261123_0955/README-observer.md`（18,490 B）。
PREVIOUS-LAST-EDIT: archive-author-01 主会话（2026-11-22 11:2x +08:00）。超时语义按用户当日晚改：除线上提交类（`submit=true`，超时按未批）外，问人 2 分钟无回复一律**自动允许**（有选项按第一项执行）。⚠️ 该批改前件**未落盘本体**，只有哈希清单 observer_timeout_allow_before_20261122_1115/manifest.json（未收录的原项目材料：`../../AutoDL实验/框架/archive/observer_timeout_allow_before_20261122_1115/manifest.json`）（README 16,966 B · sha A2754D69…），登记见 R399。
PREVIOUS-LAST-EDIT: archive-author-01 主会话（2026-11-22 10:5x +08:00）。新增「按专题固定 + 问人版」一节：身份键按专题（跨 goal/交接复用）、死结经飞书 card/text 问人且默认 2 分钟超时自动下一步、上下文见底派收尾；含部署事故（安装器缩进入口漏配）的如实记录。
PREVIOUS-LAST-EDIT: archive-author-02（2026-11-21）。增加原生续接版。保留本项目逐轮实验预期输入、不暂停、重试与通知语义。固定tgz仍是历史发布物。
PREVIOUS-LAST-EDIT: DSH agent（2026-11-21 11:30 +08:00）。增加本项目实验预期输入、离线验收和待运行时激活说明。
PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-10 12:21 +08:00)
PURPOSE: 记录观察者 goal 插件安装包及测试证据的来源、完整性和改前文档落点
ORIGIN: none（从收藏夹工作区已验收的发布物引入）
CUMULATIVE-DELTA: 2026-12-04：新增提问事件转交服务与禁止换代约束；冻结测试通过并经公开自修入口加载 0.2.10，真实飞书送达未验证。此前：2026-11-29（跨主会话接手）：换主会话不再硬续接旧 childId（宿主 `authorizeLineage` 只认 child 持久 header 的 `parentSession`）—— 旧 child 已被回收 ⇒ 记已确认停止、另建且轮次/历史预算接着累计；仍活且调用方是精确活实例 ⇒ 先 interrupt+drain 再另建；否则 `HANDOVER_HOLD`、本轮 0 start、0 硬发、只说明一次。现场：finetune 连续 11 轮失败。⛔ 真实跨主会话交接未在真机复验。
此前：2026-11-29（研究推进）：实验优先、具体障碍准备、原始授权核查与真实等待。候选0.2.9已完成180/180离线和同宿主隔离原生续接、人工故障恢复实证。原探针42/45与补证分列。随后按用户要求在原PID112808热加载0.2.9，正式服务回读及八项部署检查通过，验收入口已清理。
此前：2026-11-29：超时不选任何按钮，allowed=false、continueWork=true、selectedOption=null。普通本地工作不问人。等待式指令回退到既有权限内的有效工作。用户叫停及各执行入口的授权保持。
CUMULATIVE-DELTA-PREV: 2026-11-28（询问联动修复）：新增最前「现行机制概述」与末尾「2026-11-28：询问联动修复」两节 —— ①多 ask 独立（稳定 `askId`、各自 timer/回执/终态，同题只合并更严类别不重发）；②跨普通 goal 轮回传一次（r313：目标会话第 313 轮 ask 在 goal 推进到 314/315 轮后仍要回传）；③只认真人 `source.kind=user`（r319：status-review / plugin:tool-catalog 等自动来源不再取消计时）；④回执只认 `feishu_send.py` 真实结构（外层 `mode=commit`/`sent=true`/`returncode=0`，内层 `ok=true` 且 `data.message_id` 非空；不认 `[发送成功]` 文本、argv/note 同形字样与顶层 mid；exit 0 无 mid 不算送达且不自动补发 text）；⑤永不代批收窄为重启授权与线上提交，其余需真人留意项须「确认送达 + payload 未截断」；⑥`events.jsonl` 留痕、落盘失败干净降级；⑦旧队列 timeout 用 `instanceId`+`goalEpoch` 作废（含热重载、pause/disarm 后同 id/rev 重新 armed）；⑧不补批旧 ask、不 resume blocked。**独立复跑四套 109/109**（observer 67 · pool 24 · framework 12 · installer 6）、18 条端到端夹具 + 旧版负对照通过；**已按正常升级路径加载** release `f14193cd…`（`2026-11-28T03:24:01.351Z`、pid 112808、profile 配置逐行不变），goal 快照未变（finetune 仍 blocked/110 与 320、未 resume）；换行部署令 trace-waste 旧 child `stopUnconfirmed:true`（安全保持，未自动清、未新建 child、未调模型）。 此前（2026-11-27 共享文档维修）：新增「第六批」一节 —— busy 卸载的 identity 二次合并（成功 drain 才确认，保留同一 childId 并清 busy）、首轮 `turns=0` 落盘身份、已知墓碑只做一次诊断后不再进 `pool.run`（0 模型请求 / 0 维修任务 / 0 飞书、本轮仍 fail-open）；写清四份最终 freeze 指纹、作者 90/90、独立验收 90/90 + 两处决定性负对照、P2-1 闭合后 91/91，以及**已实际部署**的 release/profile/加载/身份读数与回滚路径；保留四条边界（加载≠回收≠真实回合、版本串未变按 release hash 辨识、重载不清未确认记录、P2-2 未接线）。 此前（第二轮，独立复核批）：新增「独立复核批」小节 —— 旧式 ask 红线扫 `q+options`（金额/关机写法补齐）、无来源消息时 `instructionOutcome()` 返回 `null`、暂停期间的观察者身份可在后续恢复中复用（park 请求延后到 run 收尾转 durable）、C1 只读契约核对（宿主仅在 reject + 同 id/revision 且仍 active+armed 时 block）；四组 67/67 离线；写明源码已修、未部署、未做真实 goal 暂停/恢复实测。 此前：2026-11-27：新增「证据面 + 维修任务 + 问人红线版」（源码 `0.2.5-headtail-evidence`）——①单次调用参数/工具结果按 `argChars`/`resultChars` 截断，新增 `previousInstruction` 与 `observerLastFailure`、decision 可选 `handled`；②维修任务并入本次 `enter` 决定的 `messages`（不再只写会话记录），连续两次失败由故障路径自己叫真人；③飞书「发出」与「送达」分开记、card 确认失败才回退一次 text，超时改走宿主 `followup` 真投递且只投一次（非 armed / revision 变 / 已开下一轮不投）；④超时不再「其余一律自动允许」——线上提交按未批、`requiresHuman` 红线项永不代批、其余仅确认送达才按默认，送达未确认按未获批准。同节写清「源码版本 vs 已加载」判据（loaded.json 的 version/module/pid）。此前：2026-11-23 挂起 + 身份落盘版（0.2.2-park-durable）。 2026-11-21 续接版：增加原生续接版。保留本项目逐轮实验预期输入、不暂停、重试与通知语义。固定tgz仍是历史发布物。 纳入固定版本 tgz 和两份生成型测试报告；原安装正文在根 INSTALL.md 第10节。2026-11-21 增加本项目限定的动态实验预期输入，保留本机后续不暂停、重试和通知修复；安装包未重新打包。
-->

# 原生 goal 观察者插件发布物

## 提问事件即时转交〔2026-12-04〕

`0.2.10-question-handoff` 已经公开自修入口加载。冻结 release 为 `a30011fd5abe7278c7de81316ec7688a7ee07dc53da35bdbb0fb3420203c043b`，实际入口 `goal-observer-continuable-a30011fd5abe`；维护检查扫描 19 个 agent，armed 观察者目标为 0。工具仅判为 `loaded-unproven`，没有真实提问或飞书送达证据。

生产提问钩子由[沟通插件](<../dsh-communication/README.md>)单独注册。本插件提供 `goalObserver.questionHandoffApi='1'` 与 `notifyQuestion`。只接当前有效绑定专题的主会话，完整问题与全部选项进入同一原观察者；忙时排队，禁止替换或新建观察者。原观察者处理后走既有 text 通道通知真人，正文保留引号、换行与比较符号，并指向 GUI 回答。超过通道容量时明确失败，不截断。

受理回执不等于通知送达。真人回答会取消未发通知；故障反馈投递给主会话并走既有修复服务，派修不等于恢复。队列和去重在内存，重载取消、不补发旧事件。转交占原观察者一个额外计费回合，沿用已有轮次和历史预算。

主会话 `self_repair prepare` 对冻结源码核验：观察者 137/137、池 53/53、材料 14/14 全部通过；安装器 7 项在本轮独立联合回归中通过。沟通插件 46/46 独立通过，真实桥与真实服务的离线联调通过（池、模型、发送器为替身）。实际加载旁证：loaded.json（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json`）。真实绑定会话正常发问后的全链行为仍待取证。


变更说明：将已通过验收的插件包纳入本项目。安装步骤在[根安装说明第10节](<../../../../docs/from-kaggle/INSTALL.md>)维护。本文件记录发布物来源与当前本机维护版。当前运行机制以最前的「现行机制概述〔2026-11-29〕」为准；历史各节保留原样，只在文末追加新批。

| 文件 | 来源与用途 |
|---|---|
| 固定版本安装包（未收录的原项目材料：`dsh-goal-observer-v013-0.1.3.tgz`） | `dsh-goal-observer-v013@0.1.3`，从本机已部署的发布物复制；无修改、无重新打包 |
| 集成测试结果（未收录的原项目材料：`integration-test-results.json`） | 由收藏夹工作区 `goal-watch_v1/integration.test.mjs` 生成，真实宿主模块、确定性模型 adapter，16项通过〔2026-11-10 · DSH 0.2.0-rc.2〕 |
| 真实模型验收结果（未收录的原项目材料：`live-probe-v3.json`） | 由安装包内 `live-probe-v3.mjs` 在原桌面宿主生成，无工具会话，实际加载版本0.1.3；三轮执行后完成〔2026-11-10 · gpt/gpt-6.1-sol〕 |
| 改前安装说明（未收录的原项目材料：`../../archive/INSTALL_20261110_改前_加goal观察者插件.md`） | 修改根安装说明前的快照，旧版正文保留 |

两份 JSON 是原测试脚本的生成型报告副本。按项目规则不向其增加注释或字段。复制原有结果不代表在本 Kaggle 工作目录重新跑过模型验收。

包 SHA256：`768D218AEADDF01FA76CDFE9E62656B79394B61DFA2D1B24AEA96FA3776F0FD9`。
核心模块 SHA256：`D61F9B1BE0267CA83F6AF26B54078B8E2A6D1578E06596E9D32D6F31F198F457`。包内 `index-v013.mjs` 与当时安装到桌面宿主的文件一致。

本机生成源码保留在 `<LOCAL_ROOT>/goal-watch_v1/plugin`。新机器安装只依赖本目录的包，不依赖该源码路径。完整宿主模块测试需要对应 DSH 运行时，未将数百 MB 的运行时副本搬进仓库。

本地仓库在本轮核查时没有 Git remote。安装包未发布到 npm 或 GitHub，本项目内也没有凭空补写仓库 URL。

本轮归档：原安装说明复制后，字节数和 SHA256 与改前文件一致。注记前 SHA256 为 `5FB933A1B3F3BDFECB4637A6D0BABA3B4679B873A756B9996AAF1A0FC6B6727D`。归档头部随后只添加替代指针，正文保持原样。

本轮文档维护核验〔2026-11-10〕：安装包及核心模块哈希正确，本地链接和标题锚点有效，包没有被 Git 忽略，原第2至9节正文保持原样。独立只读 agent 也从根安装说明找到了安装包、前缀、验证步骤和边界。

五项项目检查已在改前、改后各跑一次。链接、章节与测值口径检查均 exit 0。索引检查 exit 0，但它恒返回0，只提供信息。结构检查两次均 exit 1，都是原有两项：根目录 `profiles/` 和 `archive/exp_worktrees/unstable-pass/temp`；本轮没有新增结构问题。没有改动这些无关目录，也没有放宽检查规则。本轮未进行文档冷热滚动；本文件为发布物来源索引，不作台账分层。

## 现行机制概述〔2026-11-29〕

用户本轮原话：「那你去修改吧，不推进是不允许作为默认选项的」。随后纠正：「不能把沉默当成批准，沉默代表放权推进而不是不继续」。

现行默认版本为 **`0.2.9-research-progress`**，已实现实验优先与可证恢复。联合离线回归为 **180/180**。同宿主隔离域的真实原生轮验证已完成：正常续接、人工注入停止保护后的恢复，均保留同一观察者 ID。

**用户要求正式热加载后，默认服务于 `2026-11-29T11:22:30.365Z` 切换至新版。** 宿主回读确认实际服务为 `0.2.9`，原 PID `112808` 未变。切换前没有 armed 观察者目标，未暂停或恢复其它目标，未使用 `--allow-armed`。原配置、既有 childId 与三模块指纹核验均通过。正式热加载回执（未收录的原项目材料：`../../temp/goal_observer_verification/research-progress-live-deployment-20261129.json`）。以下新增行为已进入默认服务。真实续接证据仍来自此前隔离验证及持久历史补证（未收录的原项目材料：`../../temp/goal_observer_verification/isolated-research-progress-v3-20261129/persisted-session-supplement.json`），不冒称正式业务下一轮已另行验证。

- **沉默表示放权推进**。超时不选择任何申请按钮。不自动选 hold，也不自动选 yes。
- **不生成批准**。超时消息和事件使用 `allowed=false`、`continueWork=true`、`selectedOption=null`。正常超时的 `verdict` 为 `delegated-progress`。`allowed` 只表示申请是否获批，不表示目标是否继续。
- **实验优先**。先找最近能改变研究判断的结果。已有有效授权且条件满足时，执行实验并核验产物，不继续准备。
- **准备必须消除具体障碍**。指令写清障碍、完成条件，以及完成后执行哪个实验。普通排错、测试和送审不另问人。条件未变时，不重复核账或改写材料。
- **核查真实阻碍**。主 agent 声称缺权限时，观察者核原始授权和入口返回。自述缺证据不证明需要人批，也不证明已经获批。
- **真实作业可以等待**。已经启动的训练、评测或长命令，等结束后取产物。不用固定轮数或工具次数逼出实验结论。
- **只隔离缺权限的动作**。真正需要人决定时，一次说清所需权限、动作范围与批准后的第一步。其它已授权工作继续。
- **停止保护必须有恢复路径**。同一宿主的 Agent 与 Session 注册表都确认旧观察者已回收时，沿用原 childId；旧观察者仍在时，须由精确活父会话真正中断并等待退出后才能换人。确认结论按同 key、同 childId 成功写回后，才解除本轮隔离。未知、仍活、写盘失败都不新建观察者。此判断只覆盖本宿主，不支持多个宿主共用同一身份文件。
- **等待式指令不成为默认**。解析器把笼统的「等回复」「先不动」替换为上述有效工作，不替换具体作业等待。
- **真人决定优先**。真人明确选择 hold 或叫停时，主 agent 服从真人。暂停、解除 armed、换 revision、父会话失效和重载继续使旧超时消息失效。不自动 resume。
- **送达、截断和写盘失败不等于批准**。主 agent 修复相应通道，并继续其他已授权工作。真实回执仍须满足外层 JSON 与内层 `data.message_id` 的原有检查。
- **多个 ask 相互独立**。保留稳定 askId、独立计时、跨轮一次投递和终态去重。旧 ask 不补批。新终态为 `continued`。
- **执行边界不放宽**。预算、专题负责人、源码验证、已审动作、首次真机验证、重启和线上提交继续按各自入口检查。观察者超时不是这些检查的通过凭据。
- **通知写明实际语义**。卡片、文本回退、本轮指令、问人提示、超时消息和加载标记统一使用上述口径。
- **换主会话要真交接**（2026-11-29 修）。宿主的 `authorizeLineage` 只认 child 持久 header 的 `parentSession`，插件改不了这个归属。所以换主会话时不再改内存指针硬续接：
  - 旧观察者已被宿主回收 ⇒ 记已确认停止，另建一个新观察者，**轮次与历史预算接着累计**；
  - 旧观察者仍活、本会话又是它的精确活实例 ⇒ 先 `interrupt` + `drain` 成功，再另建；
  - 两者都不成立（仍活但本会话无权停、或状态核不到）⇒ 本轮 0 次新 start、0 次硬发，标 `HANDOVER_HOLD`，只说明一次。

  现场：finetune 专题换主会话后连续 11 轮报 `belongs to another parent session`，观察者整段缺席；本轮先修这个。

以下各历史批次的「按第一项默认」「无选项放行」只描述旧版本，不再作为现行要求。

### 本批版本的验收与正式加载〔实测·2026-11-29〕

- **冻结三个模块。** 安装器把观察者、续接池和框架输入模块一并冻结。发行指纹为 `a9bbd86ed8cc7c951f3f28f7b397ef82ae1f55f1d6477decbf6afff7b0e187e2`。框架输入使用相对导入，不从发行目录跳回可变源码。源码与回归索引（未收录的原项目材料：`archive/research_progress_20261129/INDEX.md`）。
- **最终离线回归为 180/180，0 失败。** 其中观察者 115、续接池 44、框架输入 14、安装器 7。独立联合日志（未收录的原项目材料：`../../temp/goal_observer_verification/observer-recovery-joint-utf8-v4-20261129.log`）。
- **正常续接与恢复均有真实原生轮证据。** 两条路径各执行三轮观察者调用。原父会话释放后，探针重开同一持久父会话。第三轮仍使用原观察者 ID。父会话由模型实际写入产物，后续模型实际读取产物。原始回执（未收录的原项目材料：`../../temp/goal_observer_verification/isolated-research-progress-v3-20261129/result.json`）。
- **恢复试验明确使用人工故障注入。** 探针只对自有身份行注入停止保护。恢复事件确认同宿主双注册表均无旧实例，并以 `confirmed-absent` 成功写回。随后同 ID 冷续接。此项不证明跨宿主恢复，也不证明所有仍活旧实例的停止分支。恢复事件（未收录的原项目材料：`../../temp/goal_observer_verification/isolated-research-progress-v3-20261129/events.jsonl`）。
- **原始探针是 42/45，不改写成全部通过。** 两项未通过是检查时活注册表没有子会话。只读持久历史补证确认两子会话各有三条模型回复、零工具调用。补证没有重跑模型。另一项要求所有业务目标轮数不变，但既有任务在期间从 22 推进到 23，其 ID、版本、阶段与 armed 状态均未变。补证与前后快照（未收录的原项目材料：`../../temp/goal_observer_verification/isolated-research-progress-v3-20261129/persisted-session-supplement.json`）。
- **正式热加载已完成。** 用户随后要求现在更新。`2026-11-29T11:22:30.365Z`，原宿主 PID `112808` 正式加载 `0.2.9`。`11:22:40.511Z` 的服务回读再次确认新版。八项部署检查全通过：同宿主、实际版本、实验优先策略、原配置、无 armed 强切、三模块指纹、既有观察者身份、源码未变。正式回执（未收录的原项目材料：`../../temp/goal_observer_verification/research-progress-live-deployment-20261129.json`）。此前隔离探针没有切生产、没有外发尝试，自有父子均停止，隔离入口已卸下。正式业务的下一轮未另行验收，不声称身份文件前后字节完全不变。

以下按日期保留旧批次。旧批次的双模块打包、人工解除保护、旧测试总数与加载版本，不覆盖本批候选的三模块冻结及可证恢复。范围授权与真机重试等尚未生效的目标仍以预期表 §15.1（旧版引用，参见[公开版相关说明](<../../../contracts/framework_expectations.md>)）为准。

### 上一批验收与加载〔0.2.7·实测·2026-11-29〕

- **最终四套联合离线回归：119/119 通过、0 失败**（观察者 77、池 24、框架材料 12、安装器 6；9.438 秒）。保留原观察者 67 条，新增 10 条；覆盖 hold 首项、全 hold、空选项、yes 不代批、真人叫停、暂停/解除 armed、送达未知、写盘失败、等待式指令回退与有效作业等待保留。完整日志（未收录的原项目材料：`../../temp/goal_observer_verification/delegated-progress-final-20261129.log#L120-L127`）。
- **独立只读复核通过**。复核发现的「等你确认 / 等真人回复」漏判已修；最终解析器另核 19 条空转指令回退、8 条具体步骤原样保留。此项只验证指令接线，不证明真实模型始终选择正确步骤。
- **已由当前宿主实际加载**：`0.2.7-delegated-progress`，`2026-11-29T03:17:25.446Z`，pid `112808`；未重启宿主，现有 GUI 端口 `19387` 仍属同一进程。加载标记（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json#L2-L10`）与宿主侧服务版本回读（未收录的原项目材料：`../../temp/goal_observer_runtime/progress-default-final-post-audit.json#L1-L5`）一致。两模块拼接 sha256 为 `b000bb0a11e02f201b830dd94684ba5deb7c2eb84f82ad5f570f84a45cfdb509`，等于已加载发行目录指纹；两份发行副本与源码逐字节相同。部署证据（未收录的原项目材料：`../../temp/goal_observer_verification/delegated-progress-deployment-20261129.json`）。
- **部署未恢复任何实验目标**：升级前后活动观察者目标清单均为空，未使用 `--allow-armed`，未调用 pause/resume。两条既有 childId 未换。配置由既有安装器保留，备份与并发检查见安装记录（未收录的原项目材料：`../../temp/status_review_verification/observer_continuable_install_2026-11-29T03-17-23-328Z.json`）。
- **重载副作用如实保留**：部署前磁盘中 trace-waste 的 `stopUnconfirmed=false`；本次旧实例卸载无法找到父 agent，于 `03:17:25.449Z` 写为 `true` 并保留 `缺少父 agent 实例`。不是本轮前就已为 true，也没有自动清除。该专题的观察者续接会受安全限制；本轮不代替负责人确认停止或恢复实验。前后身份材料见同一份部署证据（未收录的原项目材料：`../../temp/goal_observer_verification/delegated-progress-deployment-20261129.json`）。
- **未验边界**：未真发飞书、未启动 GPU/远端实验、未跑真实研究目标完成链。现有 GUI 未认证 GET 返回 401，本轮未绕认证或做视觉验收。四份入口文档的路径引用与测值口径检查通过（`verify_agents_links/data` 只核四份入口上下文；links 只保证一级路径 A 类断链为 0，不宣称整仓完全合规）；章节检查报 4 处断引用、目录检查报 38 处问题，均为当时批次结果、均不在本轮修改位置，未跨范围修复。未做历史文档滚动。

本轮改前件与现行入口见归档索引（未收录的原项目材料：`archive/progress-default-20261129/INDEX.md`）。

## 本项目的实验预期输入〔2026-11-21〕

**原部署记录（2026-11-21 11:30）**：当时仅改磁盘，未确认运行中加载。下列输入规则保留在续接版中。当前加载状态见“原生续接版”，不再沿用该历史未激活状态。

### 输入范围

[输入模块](<framework-input.mjs>)每轮按会话真实工作目录判断项目范围。项目内的会话才增加 `frameworkExpectations` 字段。外部项目保持原有系统策略和用户 JSON，不增加本项目材料。

材料直接取当前源文件原文，不维护第二份规则摘要：

- 框架预期表（旧版引用，参见[公开版相关说明](<../../../contracts/framework_expectations.md>)） §0.6：跨轮节奏与安全并行。
- 实验规则（旧版引用，参见[公开版相关说明](<../../../../project/AutoDL实验/实验记录/EXPERIMENT_RULES.md>)） §1.2.3、§1.2.4：小步验证、可能的改进、组合验收与小样本单腿。
- 实验规则（旧版引用，参见[公开版相关说明](<../../../../project/AutoDL实验/实验记录/EXPERIMENT_RULES.md>)） §1.14.1：阶段授权、HTML 附件与选项卡、明确批准。
- 框架预期表（旧版引用，参见[公开版相关说明](<../../../contracts/framework_expectations.md>)） B10：申请两小时超时取消，不自动选推荐项。

每份材料附源文件 SHA256 和行号。每轮重新读取，同一轮每个文件只读一次。材料与最近会话事件分开，不消耗原有 `contextChars` 历史额度。源章节缺失、重复或选入内容超过 30000 字符时，显式返回材料不可用，不静默截断。参考材料不代替主 agent 的现行全文读取义务，也不代表本轮实验或授权证据。

本机抽取结果为 5 份材料，连同判断说明共 9736 字符〔2026-11-21，本轮源版本〕。缺审批只禁止对应动作。观察者可以安排其它已授权工作，不能替用户批准、自动重启或擅自恢复停止的目标。未改 `continue|complete|pause` 输出结构，也没有恢复旧的暂停实现。

### 安装与验证

[安装脚本](<apply-framework-input.mjs>)默认只预览。它要求显式指定已安装模块，且三个精确接点全部匹配。应用前保存实际字节，回滚时核前后哈希，拒绝覆盖并发修改。脚本不重载或重启。原始安装包仍是历史发布物，不包含本机之后的不暂停、重试、通知修复，不用旧包覆盖当前模块。

```powershell
node install/dsh-goal-observer/apply-framework-input.mjs '--entry=<LOCAL_ROOT>\.dsh\profiles\desktop\node_modules\dsh-goal-observer-v013\index-v013.mjs'
# 确认目标后加 --apply。回滚须指定安装产生的记录：
# node install/dsh-goal-observer/apply-framework-input.mjs '--entry=<绝对路径>' '--rollback=<记录绝对路径>' --apply
node --test install/dsh-goal-observer/framework-input.test.mjs
```

【实测，离线】[测试源码](<framework-input.test.mjs>)覆盖 12 项：项目内外隔离、子目录、无 cwd、选入范围、章节缺失/重复、逐次读取、原字段保留，以及实际 `agent/pre-step` 到 `ctx.llm.stream` 请求的接线。模型服务使用确定性假实现，验证请求中确有完整材料，工具表仍为空，并保留不暂停要求。**不证明真实模型一定遵守规则。**

- 已安装模块测试输出（未收录的原项目材料：`../../temp/observer_framework_verification/installed-tests.txt`）：12/12 通过。
- 从原始改前副本新装的测试输出（未收录的原项目材料：`../../temp/observer_framework_verification/fixture-tests.txt`）：12/12 通过。隔离副本中复跑了安装，未重装正式插件。

### 原部署生效边界与回滚（历史）

本机已配置的包导出 `dsh-goal-observer-v013/v013` 指向[已安装模块](<<LOCAL_ROOT>/.dsh/profiles/desktop/node_modules/dsh-goal-observer-v013/index-v013.mjs>)。本轮仅在其三个接点加导入、输入字段、项目条件策略与加载日志。当前修改的模块 SHA256 为 `cc5203b97b048e25238b185b5a730c688a7e5f27dfc1312aa631551a2af017a1`。

当前运行中的 ESM 可能仍保留旧模块，不能用新会话或浏览器刷新替代宿主加载验证。原插件卸载回调会对活动观察者目标调用 `disarm`，因此本轮未强制重载。实际生效须在用户安排的安全加载后，看到对应会话的 `goal-observer framework-input` 日志，并核一次真实观察请求或结果。此步骤待完成，不承诺热更新，不擅自恢复任何 goal。

本轮正式模块的[改前副本](<<LOCAL_ROOT>/.dsh/profiles/desktop/node_modules/dsh-goal-observer-v013/archive/index-v013_before_framework_20261121_112001.mjs>)为逐字节归档，SHA256 `7f4a147011a847e401c40e287e91ef70387667dd5d6272223ed42991c3bab1c8`。本轮手动部署的安装记录（未收录的原项目材料：`../../temp/observer_framework_verification/deployment.json`）可交给上述脚本回滚。回滚同样只改磁盘，不能冒充已改变运行中模块。

本说明的改前副本（未收录的原项目材料：`archive/README_before_framework_20261121_1130.md`）保留原始字节。未改研究页、专题数据库或实验规则，没有启动研究实验、发飞书或线上提交。


## 原生续接版〔2026-11-21〕

**当前状态【实测】**：原PID 8840在05:38:23Z加载 `0.1.4-continuable`。升级前没有armed观察者目标。升级后的只读核验确认原目标ID、revision、轮数和disarmed状态未变，没有替用户resume。完整离线回归输出（未收录的原项目材料：`../../temp/status_review_verification/continuable-final-tests.txt`）为98/98通过。

[当前实现](<continuable-observer.mjs>)使用真正独立的原生子会话。它不再直接把每轮观察发给无状态模型。身份键为父会话、goal ID和revision。原生 `startContinuable` 创建身份，`sendMessage` 续接任务。原生管理器可以释放空闲运行对象，冷恢复仍用同一个持久子会话ID，不承诺一直占内存。

同一goal版本的轮数更新不换身份。改目标版本、解除armed、取消、超时、会话失效或超历史预算时释放或重建。最多12个任务，或180000个序列化事件字符。预算不是token数。每轮仍提供当前goal、新消息、现行框架材料与已有策略。旧会话历史不能授予新权限。

子会话的模型工具表为空，执行guard拒绝所有工具。宿主局部注册的 `subagent` 从模型工具表移除，但不是从注册表删除。原生goal继续管轮数、额度、暂停与恢复。插件不替用户resume，也不新增暂停权。原有两次JSON重试、失败放行、不暂停要求和通知保留。两次格式失败后丢弃子会话，下一任务重建。

### 部署与核对

[安装器](<install-continuable.mjs>)默认预览，`--apply` 才写入。它把源码复制到内容指纹版本目录，禁用旧实例，插入新版本ID，并保留原来的启用范围、模型、超时与输出预算。备份保存配置实际改前字节，写入前核对指纹，拒绝并发覆盖。需要绝对 `DSH_PROFILE_DIR`。

旧插件卸载会disarm观察者目标。安装器要求最近两分钟的宿主只读核验没有armed观察者目标，否则拒绝升级。不得为部署而擅自恢复目标。安装后必须回读加载标记（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json`），核对PID、模块版本与 `conversationPolicy=parent-goal-revision`。配置写入成功不等于运行中已生效。

```powershell
node --test install/dsh-goal-observer/continuable-observer.test.mjs install/dsh-status-review/continuable.test.mjs
node install/dsh-goal-observer/install-continuable.mjs
# 完成安全维护核验后，才加 --apply。
```

原生宿主隔离夹具（未收录的原项目材料：`../../temp/status_review_verification/continuable-native-probe-v4-result.json`）证明空模型工具表、两轮同ID与第二轮保留记忆。[离线接线测试](<continuable-observer.test.mjs>)覆盖目标版本隔离、重试、逐轮项目原文、实际pre-step独立来源指令及轮数更新不重建。此次未创建或推进真实研究goal，没有重跑完整真实goal完成链，也未测延迟或总token改善。

停用当前版时，禁用加载标记对应的 `goal-observer-continuable-<版本>` 项。若要回到旧版，须另启用旧 `goal-observer`，不能让两版同时处理目标。停用前先核目标状态。不要整份恢复旧profile，以免覆盖其它会话配置。

本轮改前说明（未收录的原项目材料：`archive/README_before_continuable_20261121.md`）保存原始内容。固定tgz没有重新打包，不能用它覆盖本机后续修复。

## 按专题固定 + 问人版〔2026-11-22〕

**当前状态【实测】**：原进程 `19996` 未重启。0.2.0 首版 `02:16:22Z` 热重载；**现行为 0.2.1 超时自动允许版，`07:57:02Z` 生效**——加载标记（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json`）含 `version: 0.2.1-timeout-allow`、`timeoutDefault: allow-except-submit`、`conversationPolicy: observer-per-topic`、`askTimeoutMs: 120000`、`maxTurns: 48`、`maxHistoryChars: 3600000`、`adoptOnParentChange/detachOnParentGone: true`；宿主侧只读核验回读（未收录的原项目材料：`../../temp/goal_observer_runtime/audit-final-021.json`） `observerVersion: 0.2.1-timeout-allow`。

[当前实现](<continuable-observer.mjs>)按用户 2026-11-22 三项裁定：

1. **只有一个观察者**：身份键改为专题（objective 的「专题：〈id〉。」标记；无标记回落 goal.id，同一 goal 跨 revision 仍稳定）。同一专题跨 goal 切换、跨 revision、跨会话交接复用同一续接子会话——池（本目录自有的 [continuable.mjs](<continuable.mjs>) 副本）开 `adoptOnParentChange`（同 key 换父会话收养）与 `detachOnParentGone`（父会话结束挂起、下个会话收养同一 childId）；宿主 `sendMessage` 对 sender 只做署名、无父子归属校验（读码 `packages/subagent/subagent/src/continuation-messages.ts`）。预算上调为默认 48 任务 / 3,600,000 序列化字符，真溢出才轮换——取代旧版约每 2 轮重建（实测每轮约 9 万序列化字符，180,000 上限两轮即溢出；2026-11-21 夜 trace-waste 第 2 代 20 轮换了 10 个观察者即此因）。两个新选项默认关闭，关闭时行为与旧版一致。
2. **死结问人**：decision 新增可选 `ask` 数组（每条 `q` ≤160 字、可选 `options`（「键=标签」≤4 个、**第一项=无人回复时自动选的项**）、`submit` 布尔）。带选项走 `feishu_send.py card`（审批卡；`decision_id=observer-〈专题〉-r〈轮〉-〈序号〉`，不属于任何实验 ⇒ 发送器按自身「定不下来就不记账」口径跳过台账行、卡片照发）；无选项或选项清洗后为空走 `text`。默认等 2 分钟（`askTimeoutMs`，配置可改，最小 1ms 供回归）：期间收到人的输入交下一轮优先处理、不写超时提示；**超时未回复——线上提交类（`submit=true`）按未批，其余一律自动允许**（有选项按第一项执行，无选项视为放行，下一轮执行）。同一问题 10 分钟窗口内不重发。提示词保留 2026-11-12「观察侧无权 pause」裁定。
3. **上下文见底**：提示词加收尾规则——主会话上下文接近耗尽时改派收尾与交接（更新现状页、列全待决问题与证据指针），不派大块工作；目标未完成不 complete。

### 验收与边界

- 离线回归四组 **33/33**（观察者 13 · 池 5 · 安装器 5 · 框架材料 12），完整输出（未收录的原项目材料：`../../temp/goal_observer_verification/observer-ask-tests.txt`）。安装器升级模式新增夹具回归：缩进入口、禁用标记不误判、全新安装、双活入口拒绝、陈旧审计拒绝。
- **部署事故（已修复，如实登记）**：本次安装器升级正则只锚行首、漏掉 insert 块内 4 空格缩进的入口行 ⇒ 误走全新安装，新旧两个 goal-observer 入口短暂并存（旧实例未卸载；升级前只读宿主核验确认无 armed 观察者目标受影响）。随后撤重复入口、按 status-review 既有模式**同 ID 原位换模块路径**热重载成功。修复脚本与备份：`temp/goal_observer_verification/redirect_entry.mjs` 及 `manual-backup-*-observer-redirect` 等。
- 未证明：真实飞书卡片送达与人的回复到达（依赖通道监听器在跑）；跨会话交接复用同一观察者只在离线夹具与挂起-收养路径实测、真实 handoff 正例未跑；观察者「问什么、问得对不对」的质量脚本判不了；用户提到的 HTML 附件动作本轮未接（问人卡内容短；复杂审批页仍由主会话按 `AutoDL实验/框架/contracts/approval.md` §12 流程发）。
- 升级 / 回滚：`install-continuable.mjs` 现自动识别升级（同 ID 换 name）；仍要求 2 分钟内只读宿主核验；有 armed 观察者目标时默认拒绝，用户明确授权后可用 `--allow-armed`（armed 清单随安装记录留档）。
- ⚠️ **本机宿主已知坑（2026-11-22 实测）**：HMR 的配置监视 Chokidar 实例会**间歇性静默死亡**（append 一度不触发装载，后自行复活）；且宿主对「同 ID 只改 name」两次 reconcile 均未触发行重载（行差异判据未定位）。**实测有效的部署后强制生效法（0.2.1 就是这么上的）**：①改 `~/.dsh/cordis.patch.yml` 内容踢一次刷新（等几秒看核验插件产出；死透就重试）；②仍不生效 ⇒ 把入口行**连 ID 一起换成新 release 指纹**（全新行强制装载器插入）。现成脚本：`temp/goal_observer_verification/append_audit_entry.mjs`（核验触发件）、`new_identity_row.mjs`（换行身份）。⚠️ 别指望 GUI 插件面板开关——用户 2026-11-22 实测界面上没有这个开关；`~/.dsh/cordis.patch.yml` 的空补丁 `[]` 是应急触发件，留着。

## 挂起 + 身份落盘版〔2026-11-23〕

**当前状态【实测】**：现行为 `0.2.2-park-durable`，宿主 `68340` 于 `2026-11-23T01:48:01.438Z` 加载（进程未重启）；加载标记（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json`） 含 `identityPath: …/temp/goal_observer_runtime/identity.json`；宿主侧只读核验回读 `observerVersion: 0.2.2-park-durable`（`temp/goal_observer_runtime/audit-observer-postdeploy2.json`）。

**起因【实测】**（「微调新会话」逐轮还原）：20 轮只用 3 个观察者——两次换人全部对上**插件热重载**（22:12 该会话自己把子会话模型路由 opendesign→opencode-go；00:25 部署 0.2.1），热重载的 dispose 解除 armed goal 并清掉内存身份；goal 两次「非会话内暂停」也是重载所为。scribe 换 3 人的真因：22:04 模型服务商 **402 insufficient_balance（Coding Plan 配额耗尽）** 三连挂 + 热重载——**不是** scribe 预算（status-review 的 sticky 模式预算只是计数提示、不轮换；早前「放大 scribe 预算」的建议据此撤销）。

**改动**：①goal 暂停/解除 armed 时插件只**挂起**（`park`）观察者、不释放，恢复后收养同一 childId；②每轮成功后与卸载前把专题→childId 身份写入 identity.json（未收录的原项目材料：`../../temp/goal_observer_runtime/identity.json`）（合并语义：本实例按 key 覆盖、其他宿主条目保留），apply() 启动时逐条 `restore` 冷恢复——插件热重载、宿主重启后仍续接同一观察者；只有模型路由变化或子会话失效才由既有错误路径退休重建；③安装器升级模式**连条目 ID 一起换**（同 ID 换 name 实测不触发宿主增量装载、卡 2 分钟；换 ID 后 2 秒生效——夹具断言同步）。

### 验收与边界

- 离线回归四组 **38/38**（观察者 15 · 池 7 · 安装器 5 · 框架材料 12），完整输出（未收录的原项目材料：`../../temp/goal_observer_verification/observer-park-tests.txt`）。新增：暂停/解除 armed 走 park 不释放、identity 落盘-新实例冷恢复回路、池 park/restore（sendMessage 冷续接模拟）。
- **部署（如实登记）**：升级时 trace-waste 会话有一个 armed goal（`goal-22e92cc1`，已 203 轮、上限被反复抬高、该会话正盯 exp-248 大实验）——按用户明确授权 `--allow-armed` 强插，goal 解除后按既有机制等待恢复，armed 清单随安装记录留档。
- **已知边界**：identity.json 自本次部署才生效，现有专题（trace-waste / finetune）下一轮活动会**换最后一批人**，此后不再因暂停/重载换人；goal 解除后的恢复入口日志不可见（finetune 案例数分钟内自行恢复）；GUI 宿主（19996）的 yml 增量装载静默、内存仍跑旧版观察者（无 armed 目标在案，重启后自会装载新版）。
- 升级 / 回滚：`install-continuable.mjs` 升级模式自动识别并**连 ID 换新 release**；仍要求 2 分钟内只读宿主核验；有 armed 观察者目标默认拒绝，用户明确授权后 `--allow-armed`。

## 证据面 + 维修任务 + 问人红线版〔2026-11-27〕（源码 `0.2.5-headtail-evidence`）

**先把「源码版本」和「已加载」分开**：这一节描述的是[当前源码](<continuable-observer.mjs>)，版本串 `0.2.5-headtail-evidence`。**源码改了不等于宿主在跑它**。是否生效只认加载标记（未收录的原项目材料：`../../temp/goal_observer_runtime/loaded.json`）三样同时成立：`version` 等于该版本串、`module` 指向当前 release 里的 `continuable-observer.mjs`、`pid` 是**当前**宿主进程（旧时间或旧 pid 的历史标记不算）；再核宿主侧只读核验回读的 `observerVersion` 一致。⛔ 本文件不改插件、不部署、不宣称验收完成——部署窗口与验收由观察者维护方执行。
⚠️ 标记里的 `timeoutDefault: allow-except-submit` 是**旧字段**，别按字面读成「其余一律自动允许」；实际口径按下面第 4 点逐项判。

四点改动（其余语义——身份键、park/restore、fail-open、暂停拦截——一字未动）：

1. **观察证据面**：`history()` 原来把一次工具调用的参数原样塞进 24k 字符窗口，一次整文件写或一条长命令就能把更早的工具失败挤出视野。现在单次调用参数按 `argChars`（默认 400）、单条工具结果按 `resultChars`（默认 2000）截断；新增 `previousInstruction`（上一条指令 + 其后的工具调用/失败/最后一段助手文本）与 `observerLastFailure`；decision 增**可选** `handled` 并回显。提示词补：先判断上一指令是否已处理、零工具数不作科学进展指标、不因重复自动问人、不新增硬闸。
2. **维修任务真的进入本轮**：观察者自身调用失败时，「观察者故障·交主 agent 维修」任务不再只写会话记录，而是**并入本次 `enter` 决定的 `messages`**（`next()` 全程只调一次；注入前再核 `active+armed` 且是同一轮；注入不进去才退回会话记录）。任务写明：可自修先修、只有真需人才走既有飞书、原生 goal 继续、不授新权、human pause 优先。连续两次失败由**故障路径自己**发飞书，不依赖先有一次成功观察。
3. **「发出」不等于「送达」**：飞书发送把「已 spawn」与「已送达」分开记（`onSettle`）；card 确认失败才回退**一次** text。问人超时不再只 `append`（append 只写会话记录、到不了下一轮），改走宿主 `followup` **真投递**；同一问只投一次，goal 非 `active+armed`、revision 变了、或已开过下一轮时**不投递、不重启**。
4. **超时按类别逐项判**（取代旧的「其余一律自动允许」）：线上提交（`submit=true`）按未批、**永不代批**；`requiresHuman`（花钱/估价预算/充值、注册开户、绑定支付方式、验证码、重启开关机/重装）**永不代批**，旧式 ask 没带该字段时按中英问题文本**保守识别**；其余可默认项**只有该条确认送达成功**才写「已确认送达，按默认处理」，送达未确认或失败一律「未获批准 + 交主 agent 修通道」。公告、卡片文案、超时提示三处都改过，不再出现「其余一律自动允许」。**pause / revision 优先**不变：人暂停、goal 非 `active+armed`、revision 变化都优先于投递与推进。

**离线验证（不发飞书、不连远端）**：

```powershell
# 从工作区根目录运行，不以 install/dsh-goal-observer 作为工作目录，避免临时夹具落入业务目录
node --test install/dsh-goal-observer/continuable-observer.test.mjs install/dsh-goal-observer/continuable-pool.test.mjs install/dsh-goal-observer/framework-input.test.mjs install/dsh-goal-observer/install-continuable.test.mjs
```

（2026-11-29 注：此前从 `install/dsh-goal-observer` 目录启动，测试夹具按 cwd 相对路径写进了 `install/dsh-goal-observer/temp`；该目录已只移动不删除地归档到 `archive/test-cwd-fixtures-20261129/`，见其 `INDEX.md`/`manifest.json`。后续一律从工作区根目录运行。）

【实测】四组 **57/57 通过**（观察者 30 · 池 9 · 框架材料 12 · 安装器 6，各 exit 0），完整输出 `temp/goal_observer_verification/observer-repair-20261127_archive-author-07.txt`。该读数只证明这批源码，后续改码要重跑。〔2026-11-27 · 四组离线 · 依据见同一行日志路径〕

**仍未证（如实）**：真实飞书卡片送达/失败回退只在离线假宿主里跑过，真实通道的 exit code 语义按 `feishu_send.py` 既有约定推断；超时 `followup` 已在夹具里断言「只投一次、不 append、paused 不投」，真实宿主上投递与原生 goal 轮的节拍未在真机观察；维修任务注入后主 agent 是否按维修边界执行（先自修、不越权问人）属行为质量，脚本判不了。

**改前件**：install/dsh-goal-observer/archive/rootcause_20261127_archive-author-07/（未收录的原项目材料：`archive/rootcause_20261127_archive-author-07/`）（四份原件逐字节 + `manifest.json`，该目录 README 记改因与读数）。

### 独立复核批（2026-11-27；源码已修、⛔ 未部署）

【实测·离线】四组 **67/67 通过**（观察者 37 · 池 12 · 框架材料 12 · 安装器 6），日志 `temp/rootcause_framework_checks_20261127/37_observer_final_suite_after_c1c2.txt`。〔2026-11-27 · 离线夹具 · 依据同路径〕

1. **旧式 ask 红线扫 q + options**：`requiresHuman` 现在同时看问题与选项；金额写法（`80 元` / `50 元` / `budget 80 USD`）与关机写法（`shut down` / `turn off` / `stop the box` / `停机`）都算红线；红线项即使送达成功也永不代批（含 options-only 用例：`q=下一步怎么走` + `options=["yes=重启机器"]`）。
2. **旧事件不误配**：会话里找不到本观察者来源消息时 `instructionOutcome()` 返回 `null`，`previousInstruction.outcome` 不绑旧工具事件（指令本身仍回显）。
3. **暂停期间的观察者身份可在后续恢复中复用（离线假宿主已测）**：`park()` 在 busy 时记下挂起请求（`deferred:true`），`run()` 收尾时把条目转 durable（`dispose:'parked'`），re-arm 后仍是同一 childId；**没有挂起请求的普通失败/超时仍 retire**（不把失败当挂起）。⛔ 未在真实宿主做「goal 暂停 → 再 armed」实测，本批也没有部署验证。
4. **C1（只读契约核对，未改状态语义）**：宿主 driver 仅在 `decision.kind === 'reject'` **且 goal 同 id/revision 且仍 `active+armed`** 时 `ctx.goals.block(…, code:'prompt-rejected')`；暂停场景 phase 非 `active` 不命中 block。⚠️ 本轮没有真实 goal 暂停/恢复测试；插件在「新一轮已开始」时返回 `reject` 的行为未改。
5. 改前件：`install/dsh-goal-observer/archive/rootcause_20261127_0c6fc9d1/` 与 `install/dsh-goal-observer/archive/rootcause_20261127_0c6fc9d1_round2/`（均含 `SHA256SUMS.txt`）；本批只动 `continuable-observer.mjs`、`continuable-observer.test.mjs`、`continuable.mjs`、`continuable-pool.test.mjs`，⛔ 未动配置与 release。

## 第六批（2026-11-27）：busy 卸载身份合并 · 首轮身份 · UNCONFIRMED_STOP 安全保持

**状态**：本批源码已独立验收（91/91 + 纯 diff），并**已实际部署**。⛔ 但「加载」不等于「旧 child 已被回收」，也不等于真实模型回合已通过 —— 这两条仍要另证。
**部署事实【实测·2026-11-27】**：真实 native audit `09:43:27.623Z` 读到 `activeObserverGoals=[]`、`armedCount=0`（未用 `--allow-armed`）；`09:44:08.505Z` apply；`09:44:10.645Z` 载入新 release `6519350d28aa1f27cc9ca161b8f0a569faaa7c2336d22694231651d3a8bb7693`（`pool` 与 `observer` 两份与源 2/2 同字节）；宿主仍 `pid 112808`、`start 14:56:08`、GUI `19387` 属主不变。profile 由 `7b33f708…`（48,480 B）→ audit 追加 `fa958002…`（49,124 B）→ apply 后 `a0c119ed…`（49,116 B），逐字节复现证明**只改 observer 的 id 与 name**，`config` 原样（`enabled` / `objectivePrefix` / `timeoutMs 240000` / `maxTokens 16000` / `contextChars 24000` / `failureTolerance 1`）。**版本串仍是 `0.2.5-headtail-evidence`** ⇒ 只能按 release 内容 hash 辨识，⛔ 不自行宣称新版本号。身份盘面 `finetune b435edaa`(turns 5) / `trace-waste 846cf259`(turns 13)、`busy:false`、`stopUnconfirmed:false`，与部署前一致：**未 resume、未新建观察者**。证据 `temp/rootcause_observer_deploy_20261127_p21final.json`。

| 文件 | sha256 | 字节 |
|---|---|---|
| `continuable.mjs` | `40d4d5b43d4f8cfd7c3479b9c5d68370aad4b06e1ae395dac4855575fc6a44a4` | 28,674（本批未改） |
| `continuable-observer.mjs` | `85e85b4bff7e3131dbad567776ab31471fd7988c25f72b6a644b4aa311876506` | 94,808 |
| `continuable-pool.test.mjs` | `503b38c2ee66c24c99760f1cae30a057eaa06ba974c295ba15fc43d8b4fe874d` | 27,408（本批未改） |
| `continuable-observer.test.mjs` | `2b01ced0a8139742dbc6606e96429f33db799010286e20048ee16dd8a3e1e0ae` | 77,076 |

**读数**：作者侧 90/90（原 82 + 8）与独立验收 90/90 + 两处决定性负对照见 `temp/rootcause_framework_checks_20261127/99_sixth_batch_acceptance.md`；P2-1 闭合后独立复跑 **91/91**、纯 diff 只落三处（`holdMessage()` / `appendHoldRecord()` / `isUnconfirmedStop` 分支投递）【实测·2026-11-27 离线】—— `temp/rootcause_framework_checks_20261127/99_p21_acceptance.md`。

**三处修复（语义）**：

1. **busy 卸载后身份二次合并**：卸载前先快照，再 `dispose()`；按 `{pre, confirmed, unconfirmed}` 把同一个 `identity.json` 再合并一次。只有真实 `dispose:'ok'`（interrupt + drain 都成功、父是精确活祖先）才算 confirmed ⇒ 盘面写 `busy:false`、`stopUnconfirmed:false`，并**保留同一 childId**。未确认 ⇒ 写墓碑与真实 `lastError`。没有结论 ⇒ 保留快照，不丢身份。
2. **首轮 `turns=0` 也落盘**：落盘判据从 `turns>0` 改成「有 childId」；`turns:0` 时显式写 `stopUnconfirmed:false`。
3. **已知墓碑不再被当普通故障循环维修**：同 key 墓碑与换代未确认统一抛 `UNCONFIRMED_STOP`。观察者首轮命中后只做一次诊断，之后该 key **连 `pool.run` 都不进**：0 次模型请求、不注入维修任务、不计失败、不发飞书；本轮照常 fail-open 交回主 agent。同 key 仍硬拦，0 次新 start。

**四条不许写成事实的边界**：

- ⛔ **重载本身不清除未确认记录**。「确认停止后重载就恢复」不是承诺：墓碑要不要清，取决于有没有一次真实确认，而不是重载动作。
- ⛔ **父会话永久失效时不承诺自动停止或恢复**。宿主仍没有合法确认通道（drain 要求精确活父）。本批只保证「不循环、账不糊涂、不重建」，人工边界保留（改 `identity.json` 或人工确认停止后重载）。
- ⚠️ **P2-2（记录，本轮不修）**：`retryPendingStops()` 目前没有调用者。将来接上时必须同时给 `writeIdentities` 加删除语义，否则「确认停止」只对本次进程有效，盘面那条 `stopUnconfirmed:true` 会再变回墓碑。
- ✅ **P2-1 已闭合**：安全保持的首次命中会发**一条** `goal-observer-error` 来源的说明进 `decision.messages`，供主 agent 与 UI 看见；注不进去时退回 `append`，二选一不重复。文案不叫「维修」、不承诺重载会清墓碑、不授新权；后续轮次不进 `pool.run`，0 次模型请求、0 次维修注入、0 条飞书。

**C1 只记风险，不改语义**：stale-round 返回 `reject` 只在宿主同 id/revision 且仍 `active+armed` 时才 block；暂停场景 phase 非 `active` 不命中。本批不改这个行为。

**已部署，但仍未证的两条**：⛔ 「已加载」不证明旧 child 已回收，也不证明真实模型回合已通过；本批没有发真实飞书、没有调真实模型、没有做真实 interrupt/observe round，也没有改任何 goal。⛔ 重载本身不清除未确认记录 ⇒ 父会话永久失效时的人工边界仍在（改 `identity.json` 或人工确认停止后重载）。回滚：profile 仍是 `a0c119ed…` 时，把 `.plugin-manager/manual-backup-2026-11-27T09-43-25-516Z-audit-entry/cordis.patch.yml`（`7b33f708…`）写回即可同时撤 audit 追加与 observer 升版；只撤 observer 用 `manual-backup-2026-11-27T09-44-08-502Z-observer-continuable`（`fa958002…`）。回滚前必须重核当前 profile hash，不符就只报冲突、不覆盖。

## 2026-11-28：询问联动修复（多 ask 独立 · 跨轮超时 · 真实回执）

**状态【实测·2026-11-28】**：源码版本串 `0.2.6-ask-link-durable`，冻结 hash 见下方「验收」表；四套独立复跑 **109/109**、独立夹具 18 条与旧版负对照通过，**已按正常升级路径部署并加载**（release `f14193cd…`、`2026-11-28T03:24:01.351Z`、`pid 112808`，profile 条目 `goal-observer-continuable-f14193cd09ee`，配置逐行不变）。⚠️ 加载 ≠ 真实飞书/真实 goal 轮已验；换行部署还造成 trace-waste 旧 child `stopUnconfirmed:true`（见「仍未证」）。

### 两个实测症状（原始证据）

1. **r313（跨轮丢结论）**：目标会话 `session-<UUID>` 的 goal 第 313 轮发出 ask，主 goal 在 120 秒窗口内推进到第 314/315 轮；旧逻辑按「轮次已过」把超时处理结论整条丢掉 ⇒ 超时处理结论未投给主会话（原症状是**默认结论未回传**，不是真人答复丢失）。
2. **r319（自动消息吞计时）**：同一 goal 第 319 轮 ask 发出后，120 秒内到达的是 `source.kind=status-review`（系统自动消息）；旧逻辑把它当「人来了」⇒ 计时被取消，同样不回传。

证据：`temp/observer_link_diagnosis_20261128/window-raw-298-305-313-319.json` 与同目录 `observer-events.md`。

### 改动要点

- 状态从单条 `state.ask` 改为按 `askId` 的条目表：每条独立 timer、独立发送回执、独立终态；`instanceId` + `goalEpoch` 给每条结论打资格戳，热重载、暂停/disarm、换 revision 后的旧队列结论一律作废。
- 超时结算前**三次复核 deadline**（进入、`await` 落盘后、投递前）：迟到成功回执把 deadline 推后时重排完整窗口，不提前批。
- `parseFeishuReceipt` 只走真实结构（外层 `mode/sent/returncode` + 内层 `ok`/`data.message_id`）；`exit 0` 但无 `message_id` 不算送达，也**不自动补发 text**（只有确认失败才回退一次）。
- 发送改 pipe 采集 stdout/stderr + `close` 结算（原实现 `stdio:'ignore'` 只看 exit code ⇒ 空回执也算成功，这是旧版可复现缺陷）。
- card 明确失败后的 text 回退**带完整有序选项与第一默认项**（包括金额/条件只出现在选项里的情形），并对回退文本做截断保护（被截断即 `payloadTruncated`，保守不代批）；否则用户没看见的选项不会被当授权。
- 问人提示文案改成「正在准备发送并等待回执」，不再在 spawn 之前声称已发。

### 验收〔实测·2026-11-28〕

| 项 | 读数 |
|---|---|
| 冻结源码 / 测试 | `continuable-observer.mjs` **140,213 B** · `5150E34A85494CF42850159C898BB3830FC4A037BCC2504B3BD63CF8FEA2985F`；`continuable-observer.test.mjs` **107,242 B** · `416BA7D29D3D9B2E3F81DA34ED547DCFB9DEF767C2FF6BF51AD52ECF75B9B0FB`；`continuable.mjs` `40D4D5B4…` 未改 |
| 四套离线回归（独立复跑） | **109/109 pass · 0 fail**（observer 67 · pool 24 · framework 12 · installer 6，各 exit 0；时长 7.49 s / 0.13 s / 0.08 s / 0.39 s）。UTF-8 日志 `temp/observer_link_fix_20261128/final_*_suite.utf8.txt`（原件为 pwsh 重定向的 UTF-16，已保留；作者日志 `temp/goal_observer_verification/observer-ask-link-20261128_archive-author-05.utf8.txt` 为同源 UTF-8 副本） |
| 独立端到端夹具（18 条场景） | 严格回执 `good` → delivered/allowed；伪回执 `textOnly`/`topLevelMid`/`outerRc1`/`argvFake`/`dryRun`/`notOk`/`emptyMid` → **delivery-unknown**（不是 failed）且 `allowed=false`、`emptyMid` 只 spawn card 1 次不补发 text；`exit1`/`spawnError` → delivery-failed 且只回退一次；`flow:crossRound` 跨轮仍投递一次；`flow:statusReview` 插 status-review + plugin:tool-catalog 仍投递；`flow:human` 取消为 handled；`flow:sameQDiffOptions` 两条独立；`flow:resolvedDedupe` 同题不重发；`flow:pauseRearm`/`flow:reloadConsume` 旧 allowed 队列作废并留提示；`flow:cardFailText` text 含 q 与「批准40元」选项。逐条 JSON 在 `temp/observer_link_fix_20261128/matrix_final_*.json` |
| 旧版负对照（release `6519350d…` 同字节） | 同一夹具加载旧源码：`textOnly` 旧版写「已确认送达，按默认处理」（把 `exit 0` 当送达）；`flow:crossRound` 与 `flow:statusReview` 旧版 `followupCount=0`（跨轮丢弃 / 计时被自动来源取消）⇒ 三条均在其他方面失败、新版通过 |
| 最终 release / 加载 | release **`f14193cd09ee915d5376f534225021b28e7c78fb1146b862ca06742a9888b192`**（目录内两份与源 2/2 同字节）；profile 条目 `goal-observer-continuable-f14193cd09ee`（由 `…6519350d28aa` 换 ID，配置逐行不变）；loaded `2026-11-28T03:24:01.351Z` · `pid 112808` · `version 0.2.6-ask-link-durable` · `timeoutDefault=confirmed-default-except-restart-submit` · `askPolicy=per-ask-id/timer/receipt; default-only-after-confirmed-delivery; restart-auth+online-submit-never` · `replySource=source.kind=user only` · `eventsPath=…/temp/goal_observer_runtime/events.jsonl`；安装记录 `temp/status_review_verification/observer_continuable_install_2026-11-28T03-23-58-966Z.json`（before `852ff5e1…` → after `f2f67272…`，`configPreserved=true`，`allowArmed=false`） |
| 目标与身份 | 部署前后 goal 快照逐条相同（`finetune` 仍 `blocked`/`disarmed`/rounds 110 与 320，未 resume）；`identity.json` 两条 `childId` 未变（finetune `5cfc3ce0…` turns 34、trace-waste `846cf259…` turns 13）。⚠️ 但换行时旧实例停旧 child 失败：trace-waste 被写成 `stopUnconfirmed:true`（`缺少父 agent 实例`，`2026-11-28T03:24:01.354Z`，`events.jsonl` 有 `stop-unconfirmed` 行）——**未自动清除**，需人工确认后才恢复该专题的自动续接（见「仍未证」） |

### 仍未证

- 真实飞书通道的送达与失败回退、真实 goal 轮的跨轮与自动来源噪音、`persistChain` 的 FS 延迟下「await 后重排」的动态注入，均未在真机实测；本批只用离线假宿主与真实结构夹具。
- ⚠️ **trace-waste 旧 child 停止未确认**：部署换条目 ID 时旧实例 dispose 报 `缺少父 agent 实例`，`identity.json` 记为 `stopUnconfirmed:true`；按既有规则**重载不会清墓碑**，该专题观察者会被安全保持（一次诊断、不重建、不重试）直到有人工确认（改 `identity.json` 或人工确认停止后重载）。本轮没有自动清、也没有代用户确认。

### 改前件

install/dsh-goal-observer/archive/ask_link_fix_20261128_docs/（未收录的原项目材料：`archive/ask_link_fix_20261128_docs/`）（README 38,408 B · `88106D55…`，逐字节 + SHA256SUMS）。

## 2026-11-29：0.2.8-delegated-progress-sticky-stop（已部署并加载，2026-11-29T04:08:33Z）

**触发（时间线原样保留，不把事故改写成「从未清除」）**：2026-11-29T03:17:25.447Z 旧实例 dispose 把 trace-waste 写成 `stopUnconfirmed:true`（`缺少父 agent 实例`）；03:26:05.691Z 父目标完成触发观察者 `goal/changed`（非 armed）分支 `pool.park(...)` → `persistIdentities`，新实例内存里没有该墓碑（恢复早于墓碑落盘 3 ms），普通落盘把盘面 `stopUnconfirmed:true` 清成 false（`6F6C7E…`→`FD2BDD19…`，证据 `temp/goal_observer_verification/delegated-progress-goal-closure-20261129.json` 的 `sideEffects.identityRewrite`）；随后**已就地保守恢复**为 `C05CC4B0…`；本补丁（0.2.8）负责**阻断再次覆盖**。这是共享框架的身份持久化缺陷，不是某个专题的问题。

**历史批次（不改写）**：`0.2.7-delegated-progress` 的 119/119 四套回归与 2026-11-29T03:17:25.446Z 首次部署（release `b000bb0a11e0…`、pid 112808、loaded `0.2.7-delegated-progress`、日志 `delegated-progress-final-20261129.log`）仍是明确历史批次；0.2.8 是在其之上的身份保护补丁，不重新计为首次部署、不覆盖 0.2.7 的验收读数。

**完成标记工具参数校验冲突（原文留档）**：本轮用 `update_goal` 完成父目标时被后端拒绝，原文 `objective and max_goal_rounds are valid only with action edit`；改用宿主原生 `ctx.goals.complete` 完成（native 回执 `phase=complete` / `revision=2` / `activation=disarmed`，见 `temp/goal_observer_verification/delegated-progress-goal-closure-20261129.json` 的 `completeResult`）。⛔ 不宣称全局 `update_goal` 工具 schema 已修；本轮之后不再操作任何 goal。

**已验（真实部署，2026-11-29T04:08:3xZ）**：沿用既有 `install-continuable.mjs` 升级流程（`--audit=…pre-audit.json --apply`，未传 `--allow-armed`；`armedAtSwap=0`，`configPreserved=true`；patch 备份 `manual-backup-2026-11-29T04-08-30-985Z-observer-continuable`）。fresh 原生 SDK 只读审计：pre `04:08:14.611Z` → `0.2.7-delegated-progress`；post `04:09:19.525Z` → **`0.2.8-delegated-progress-sticky-stop`**；两次 `activeObserverGoals=[]`、pid 均 `112808`。loaded `04:08:33.060Z` · pid 112808 · release `f623de9e…` · `timeoutDefault=delegated-progress-no-silent-approval`；`19387` 端口 owner 亦为 112808。release 两份模块与源逐字节相同（observer `99551E24…`、pool `40D4D5B4…`）。部署后 identity：trace-waste 仍 `stopUnconfirmed:true` / `846cf259…` / turns 13 / historyChars 1,261,292 / route 未变；**finetune 由旧 0.2.7 实例在卸载时（`04:08:33.063Z`，同样报 `缺少父 agent 实例`）从 `stopUnconfirmed:false` 新增写成 `true`**（新增 `lastError`/`unconfirmedAt`；childId `43f8c86a…`、turns 23、historyChars 2,527,918、route 未变），`events.jsonl` 有两条 `stop-unconfirmed`。新 0.2.8 按墓碑保留、未清、未 resume；⛔ 不把 `busy:false` 当停止成功。该保护只是后台观察者隔离，主目标仍继续既有权限工作，解除需人工确认停止。未重启宿主、未另开 server、未 remote/飞书/真实模型、未碰 goal。证据 `temp/goal_observer_verification/delegated-progress-sticky-stop-deployment-20261129.json`。
**待核**：真机飞书通道与真实 goal 轮次仍未验（本轮部署后无 armed 观察者目标，不主动触发）。

**本次身份保护已就地恢复**（未改 childIds/turns/其他项、未 resume、不把读失败当已确认停止）：
- 恢复前 sha `fd2bdd19…`（被清态）→ 恢复后 sha `c05cc4b0a79e80824b92a9c0e5b522115baef8568ab25e79bc76e7164b9bc0d2`；top `lastError="缺少父 agent 实例"`，trace-waste `childId 846cf259… / stopUnconfirmed:true / lastError="缺少父 agent 实例" / unconfirmedAt=2026-11-29T03:17:25.447Z`。
- 快照：`temp/goal_observer_verification/identity-before-tombstone-restore-20261129.json`（fd2b…）、`identity-tombstone-restored-20261129.json`（c05c…）；脚本 `temp/goal_observer_verification/restore_tombstone_20261129.mjs`（写前 hash 核验，冲突即拒写）。

**源码改动（只此版本串 + 身份持久化/内存回灌，不动沉默放权/不批选项/不默认 hold/执行面）**：
1. `writeIdentities` 改为按**写时刻盘面**合并：盘面 `stopUnconfirmed:true`（及崩溃兜底 `busy:true`）在没有真实结论时一律保留，不降级、不删 `lastError`/`unconfirmedAt`/`busy`；逐 key 无关项原样保留。
2. 清除/覆盖只认**本轮真实结论**：`confirmed` 必须 key+childId 与盘面一致、且即将写入行也是同一 child 才清；清除时行内 `lastError`/`unconfirmedAt`/`attempts` **一起删除**（不残留上次错误）；`unconfirmed`（本轮真实未确认、同一 child）可继续写墓碑；`busy:true` 崩溃兜底仅在「同一 child 真实跑出更多 turns」时才允许更新为 `busy:false`（不人为永久卡 busy）。
3. 盘面墓碑同步回灌内存 `pool.pendingStops`（run 的唯一闸门；只设 `entry.retired` 不够），并在**每轮真正 pool.run 之前**重读盘面回灌 —— 覆盖「盘面已被旧实例改成 true、本实例还没落过盘」且无中间 persist 的窗口；回灌不建 child、不调 `retryPendingStops`、不自动 verify、不发通知。
4. 串行链从模块私有 Map 改为 `globalThis[Symbol.for('dsh.goal-observer.persist-chains.v1')]` 按 `identityPath` 同进程共享（只协调落盘顺序；保持 `prev.then(run, run)` + 链尾 settle，单次失败不毒化后续写）。链 key 用 `path.resolve` 规范化，Windows 再 `toLowerCase`，POSIX 不错误合并大小写不同文件。跨两个模块副本的并发回归已加。
5. `identity.json` 读取按 `identitySeen` 状态机区分四种情况（写路径与 run 前读盘**共用同一判据**），并做最小 schema 归一：
   - `ok`：成功读取 ⇒ 记入「本进程曾成功读过」（`Symbol.for('dsh.goal-observer.identity-seen.v1')`，同宿主多个模块副本共享）。**「已见文件」在成功取到 bytes 后立即记录（parse/schema 之前，损坏档也算曾存在）；本实例成功写出 identity 同样记已见**。最小 schema：root 必须是非 null 非 array 对象；`topics` 可缺省（兼容 `{}` 老档），否则必须是非 null 非 array 对象且每个 value 也是非 null 非 array 对象；不做全字段/恶意文件校验。
   - `missing`：**从未见过**该路径的 ENOENT ⇒ 唯一允许按「首次无文件」初始化并新建的路径（曾读到过损坏档后文件消失仍算 unknown，不算 missing）。
   - `unknown`：此前成功读过、之后文件/目录消失的 ENOENT ⇒ **本轮不跑观察者 child**（不新建、也不冷续接 `sendMessage`）、**不写盘**、留一次 warn + `identity-missing-after-read` 事件；不新增墓碑、不触发维修/自动重建/真人审批；原文件恢复后无需重载自然继续。
   - `corrupt`：JSON 损坏/非 ENOENT 读失败/schema 不符（`null`、`[]`、标量、`{topics:[]}`、`{topics:'x'}`、`{topics:{k:null}}` 等）⇒ 与 `unknown` 同样本轮跳过、不写盘、留一次 warn + `identity-read-failed` 事件（说明 parse 或 schema 原因）；不覆盖坏盘面。
   真实 `pendingStops` 仍不可清；`unknown`/`corrupt` 都不冒充「已确认停止」。
6. top-level `lastError` 只从**现存未确认**取（仍 `stopUnconfirmed:true` 的写到行或现存 `pendingStops` 记录），没有任何未确认行/记录时才 `null`；不再无脑保留 `disk.lastError`（精确确认后行内已清、top 不再挂旧错误）。
7. `busy:true` 窗口（apply 后盘面才出现 busy-only）：当前目标 key 的盘面 `busy:true` 且无 `stopUnconfirmed` ⇒ 视为旧实例可能正在 interrupt/drain 该 child，**本轮按 key 暂跳观察者**（不 `sendMessage`、不新建），留独立 `identity-busy-deferred` 事件；不造永久 `pendingStop`、不计失败、不维修、不发飞书；**只挡本次 key，其他 key 的 busy 不挡**。写侧仍保留「同一 child 真实 turns 增加才清 busy」。崩溃 busy 可导致该 key 持续跳过观察者，但 main 照常继续；不自动恢复、不自动审批、不自动重建，盘面出现真实结论（如 `busy:false`）后自然继续。
8. 按当前 key 的冷恢复（C 正例）：apply 首读非 ok（corrupt/unknown/missing）时没 restore 到既有身份；之后某轮盘面有效、当前 key 有正常既有 childId（合法 string、非 `stopUnconfirmed`、非 `busy`）而 pool 本 key 缺失时，在 run 前**只按该 key** restore 一次（`pool.restore` 自带 exists/pending 守卫；已有同 key 条目不替换、不做全量重建、不每轮重建）。run 走 `sendMessage` 同一 childId，预算（turns/historyChars）延续，不新建、不换人。**失败方向**：若 restore 抛错/返回未 restored 且该 key 仍缺失（且不是正常 exists、也不是已被 pending 拦），本轮按 unknown 暂跳（`identity-restore-failed` 事件），不 fallback fresh、不 start/send、不计失败、不维修、不发飞书，main 照常继续。
9. `identity-stop-conflict` 事件（同 key 不同 child 的 pending 已存在）与「恢复后再次故障去重按故障 episode 清 warn 集合」记为 **deferred**，本轮未实现、不改变放行语义，不阻部署。

**版本/回归**：版本串 `0.2.8-delegated-progress-sticky-stop`；四套独立复跑 **138/138 pass · 0 fail**（原 119 全保留 + 新增 19 条 sticky-stop 正/负回归：冷恢复直接拦、竞态落盘保保护、不同 child confirmed 不清、精确 confirmed 清行内三字段且无未确认行时 top=null（有其它未确认行时错误保留）、无关 key 不变、park missing 不降级、busy:true 不被旧快照清且真实进展可更新、损坏读失败、ENOENT-after-seen 不跑 child/不写盘/不造墓碑且恢复后自然继续、首次 ENOENT 正常新建、无 persist 的 pre-step 拦、两模块副本共享串行链并发、apply 后盘面 busy:true 不 sendMessage 且真实结论后继续/其他 key busy 不挡、最小 schema 坏形状全 corrupt 不写盘不跑 child 与 `{}`/`{topics:{}}`/`{at,topics:{}}` 兼容，以及真实 `createContinuationPool` + 假宿主的四条 C 正例与一条失败方向：corrupt→**损坏档移走后仍 unknown 不 fresh**→修复后只 `sendMessage child-old`（0 次 `startContinuable`、turns 2→3）、missing→既有身份到达后冷恢复不新建、已有同 key 不同 child 不被 restore 替换、unknown 恢复原 bytes 后仍续接同一 child、restore 抛错且 key 仍缺失⇒0 start/0 send/main 继续）。日志：**`temp/goal_observer_verification/progress-default-sticky-stop-20261129-final3.log`（138/138）**；此前 129、130、133 日志保留。改前件 `archive/progress-default-sticky-stop-20261129/`（9 份逐字节 + `SHA256SUMS.txt`，含刚部署 b000 源码）。

**仍未证 / 风险**：
- ✅ **已部署并加载 0.2.8**（`loadedAt 2026-11-29T04:08:33.060Z` · pid 112808 · release `f623de9e…`）；0.2.7 的旧实例在卸载时已把 trace-waste、finetune 都写成 `stopUnconfirmed:true`（各一条 `stop-unconfirmed`），新实例按墓碑保留、未清、未 resume。0.2.7 的「普通落盘清墓碑」缺陷由本版阻断。
- 旧 0.2.7 不参与共享串行链，跨版本「读后写前」窗口只能靠「升级前先把盘面 true 恢复好 + 写时刻盘面保护」收窄；本次已在升级前确认盘面 true，新→新并发已由共享链覆盖。下次升级顺序：先确认盘面保护为 true，再换条目/重载，再由新实例冷却恢复。
- `busy:true` 崩溃兜底：冷恢复仍按既有保守墓碑处理（一次诊断、安全保持）；本版保证它不会被缺结论的普通落盘清掉，并用真实 turns 进展做更新依据。⚠️ 若盘面 `busy:true` 长期没有真实结论，该 key 会**持续跳过观察者**（main 照常继续）；不自动恢复、不自动审批、不自动重建。真机崩溃路径未实测。
- 目标状态：本轮**未改任何 goal**（父目标已是 native 核实的 complete rev2/disarmed；未 resume/pause/complete）；`ctx.goals.complete` 的收尾动作已在 2026-11-29 回执记录，本轮不再调用。


