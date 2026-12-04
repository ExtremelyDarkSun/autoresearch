<!--
GENERATED-BY: repository bootstrap and integration acceptance, 2026-11-09 +08:00
LAST-EDIT: 2026-12-04，新增干净克隆复现读数与开发依赖前置；2026-11-13，当前观察者与推进器同步的统一回归
PURPOSE: 记录公开仓库已实测的行为、证据种类和真实部署未验边界。
ORIGIN: isolated offline tests, direct CLI checks and private host probes
CUMULATIVE-DELTA: 2026-12-04 新增「干净克隆复现：开发依赖前置与两轮真实读数」（含未绿事实与未确证项）。2026-11-13 增加当前全库与五插件结果，保留旧计数为历史，不混作当前部署证据。 2026-11-09 最新政策与文档生成完整回归；用最终集成验收替换早期批次数；保留宿主实测与合成日志的区别。
-->
# 验收记录

## 2026-12-04 干净克隆复现：开发依赖前置与两轮真实读数

【实测】从公开提交 `f41592b` 克隆到全新目录（未改动工作树），用只带标准库的解释器（Python 3.12.14）跑统一入口，**首轮不是绿的**：

| 段 | Ran | 用时 | 结果 |
|---|---|---|---|
| 事务运行时 | 272 | 16.584 s | OK |
| 仓库 unittest | 1589 | 201.129 s | **FAILED**（failures=22, errors=2, skipped=29） |

逐条读原始日志归因：21 项因解释器没有 `pytest`（用例内部要起 `python -m pytest … --junitxml`，子进程 exit 1、`stats{total:0,passed:0}`，表现为「断言失败」）；2 项因没有 `cryptography`（`listen` 启动前拒绝并报 `ChannelUnavailable`）；剩 1 项 `WinError 10053` **原因未确证**，不并入上面两类。

【实测】在仓库外的隔离 venv 里只补 `pytest 9.2.0` 后重跑同一入口：运行时 272 项 OK（27.748 s）；仓库 unittest 1589 项降为 **failures=4, errors=1, skipped=29**（287.981 s）。原先 21 项 pytest 相关红全部消失，佐证上面的归因。

剩余 5 项分三类（**2 项明确缺 `cryptography` + 1 项连接中断未确证 + 2 项 zero-budget**），都**没有改测试或源码**：

- **2 项** `test_channels_cli` 明确因缺 `cryptography`（`listen` 启动前就拒绝并报 `ChannelUnavailable`）。本轮该 4.0 MB 轮子两次下载 `ReadTimeoutError`（同一文件、同一主机），按「不盲重试网络」停手；本机 pip 缓存与已知离线轮子目录里都没有 Windows 版 `cryptography`，因此**缺口如实保留**。
- **1 项**是 `WinError 10053` 本地连接中断，**原因未确证**，不并入 `cryptography` 缺口，也不计入 zero-budget。
- 2 项 zero-budget 用例：`test_bench.test_zero_budget_stops_immediately_but_still_writes_a_summary`（`summary["stopped_early"]` 为 False）与 `test_unfix.test_zero_budget_stops_immediately_but_leaves_a_file`（未见「预算用尽」，而是 `建红相位 worktree 失败：fatal: invalid reference: bebbd68^`）。**原因未确证**，留待独立判断，本轮不作结论。

`skipped=29` 两轮相同。历史节的 11 项跳过指 POSIX worker 与进程组停止，与本轮 29 项不是同一口径，**未逐项归类**，不互相折算。

前置入口见 [requirements-dev.txt](<../requirements-dev.txt>)：`pytest`（保守范围 `>=9,<10`，只实测 9.2.0）+ 复用 [requirements-feishu.txt](<../requirements-feishu.txt>) 的 `cryptography`。装进仓库外的 venv，**不装进共享或系统 Python**；装了这两个包也不等于宿主已加载、通道可用或真实部署完成。

两轮原始日志与逐条取证留在我方的复现临时目录，本仓库不复写私有日志，也不把第二轮当作首轮的替换：首轮红是本次结论的一部分。

## 2026-11-13 历史回归

【实测】统一入口 `python -X utf8 -B research.py selftest --plugins` 退出码0：事务运行时272项通过；仓库unittest共1,270项，其中1,259项通过、11项跳过。Python合计**1,531项通过、11项跳过**，总发现1,542项。Windows跳过的11项仍是POSIX worker与进程组停止，不记为通过。

五个插件另有**285条编号自检全部通过**：指令过滤37、外部事件109、文档遗漏75、观察者运行64（core23 + 接线41）；另加**UI的1组VM显示回归通过**，不把它折算成编号断言。统一入口现在也发现`*.test.mjs`，因此UI测试确实执行。

| 本轮新增证据 | 已证明的行为与限制 |
|---|---|
| 观察者与通知 | 普通目标和round0不介入；首个自动轮介入；模型错误与pause继续；后置读取失败不误block；真人输入不重复；CAS完成先被宿主接受；卸载追踪已存在和已排队goal；通知关闭不spawn。均为模拟宿主，不证明真实加载 |
| UI与配置 | 三元组匹配、原件引用不变、缺原生渲染器降级；真实Node生成五插件配置，UI的Loader disabled生效语义已核；无真实GUI刷新证据 |
| 等待与写页 | DESIGN_*文件和目录拒绝、archive例外；空模板实际安装；R8/R9完整读取路径改写到工作区；接料缺负责人判断退出9、供料后通过 |
| 起跑留证 | gate/control显式null不绕过；分数精确比较；探索与旧格式兼容；minor_fix可走；预检不建run，实际起跑绑定wf_runs；失败零子进程/零远端适配调用 |
| 预期编号 | 对比改前Git基线，预期表和验收表均109个编号、无重复，顺序完全相同 |
| 公开静态检查 | Python AST、JSON、Markdown本地链接及已知私人模式0错误；新增私人通道ID模式。不是穷尽隐私识别 |

完整变更与中性指纹见[同步记录](<FRAMEWORK_SYNC.md>)。新克隆与安装证据单列在本节后续记录；生成配置、模拟宿主和本地测试不证明真实部署完成。

## 2026-11-13 新克隆与安装

【实测】从公开提交克隆到全新目录，使用克隆内CLI初始化空工作区；没有复制原工作目录或忽略文件。主目录和该新克隆均分别运行完整selftest --plugins，结果一致：Python1,531项通过、11项跳过，插件285条编号自检加UI一组通过。以下安装和打包均取自Git已跟踪文件。

| 检查 | 实测结果 |
|---|---|
| 安装清单 | 106个文件，457,458字节；每项目标字节数和SHA256均与回执相等 |
| 链接与路由 | 86份Markdown、132个本地链接、15条组织路由路径、17条完整读取路径通过；13个框架外部引用单列 |
| 空库 | topics与experiments行数均为0；未导入历史研究数据或旧授权 |
| 换机输入 | 五个插件入口生成成功，通知关闭，UI显式Loader开关正确；host_modified=false、host_verified=false |
| 可重建插件包 | 两插件分别实际npm pack与清单verify成功；逐个读取tgz，均恰含6个运行文件，每个文件与源清单SHA256一致 |
| Git公开源码 | 新克隆325个源文件的静态语法、链接与已知私人模式检查0错误 |

压缩包只在本地生成，不加入Git。tgz整体字节可能随npm与压缩实现变化，逐文件哈希才是本次可重建内容的核对依据。以上均不涉及真实模型、宿主安装、通知发送或远端实验。

## 2026-11-13 实际读取路径核验

【实测】独立只读会话从项目入口沿链接找行动依据，并用工具全文读取预期、逐项验收、运行说明、DSH、计划、等待簿、机制、scribe、读取与维护契约。第二次核验全文读取8份当前验收文档；不是只看负责人摘要。能区分goal与推进器并用、真人resume、单一等待落点、scribe返核、两类preflight及真实部署未验。反向测试确认旧换机路径不存在，并沿入口找到当前恢复文档；119份Markdown本地链接扫描0断链。

发现并修正了安装后的必读路径、真实UI开关、历史计数混用、五插件表缺两行及预检退出码漏写2等问题。此处证明文档导航和工具实际读取，不证明真实宿主已自动注入全文。

## 2026-11-09 历史集成回归

在仓库根运行：

```powershell
python -X utf8 -B research.py selftest --plugins
python -X utf8 -B tools/check_repository.py
```

【历史实测 2026-11-09】当次完整回归退出码0：事务运行时272项通过；其余unittest共1,173项，其中1,162项通过、11项跳过。Python合计**1,434项通过、11项跳过**。三个插件另有**221条断言通过**。本次包含监控默认关闭、审计减负、实际实现字节绑定、程序生成短声明、可选判据source、专题三份骨架、旧专题补建与本地/远端/下一轮入口的组合验证。

跳过的 11 项属于 [SSH 后端测试](<../tests/test_ssh_backend.py>)的真实 POSIX worker、硬超时与进程组停止。本机为 Windows；这些用例尚未在 POSIX 机器现场运行。

新增同步规则、109编号对比与中性源指纹见[最新同步记录](<FRAMEWORK_SYNC.md>)。本次还实测全新分层初始化、安装文件哈希与链接、空数据库，以及公开documents命令的幂等补建与空骨架拒收。

## 历史行为证据与持续边界

| 功能 | 实测范围 |
|---|---|
| 空工作区起步并继续下一轮 | [冷启动集成](<../tests/test_cold_start.py>)6 项：公开 init、真实 Git/venv、真实 Monitoring 与 Accounts/Admission、DSHHost 解析合成独立派工日志、真实子进程及退出码、复盘、自动快照与报告、scribe 字节回执；第二轮共用同一预算账户，未知实际费用的两笔预留均保留，未复盘阻断第三轮 |
| 预算授权顺序 | [准入测试](<../tests/test_admission.py>)核可信用户事件的会话内 seq 与跨会话宿主时间；迟到 renew 不能复活已撤回账户；拒绝新实验授权时无实验或事件残留 |
| 意图撤回与替换 | [监控测试](<../tests/test_monitoring.py>)及[公开命令测试](<../tests/test_monitoring_cli.py>)：自然语言原话须有最新、独立 spawn 报告绑定同一动作和同一条原话；无报告或绑定不符均拒且账本不变；旧 JSON 命令兼容 |
| 材料包不被覆盖 | 冻结墙钟与随机数验证 prepare 的追加序号仍能区分；已存在 id 必须拒绝覆盖 |
| 飞书加密收件 | [加密测试](<../tests/test_feishu_encryption.py>)：官方固定向量及本地生成的 challenge、文字和卡片点击，经过验签、AES-256-CBC 解密、认证、DecisionService 入账；假卡片不会批准；全程假凭据、假传输或回环 HTTP |
| 通道入口 | [通道命令测试](<../tests/test_channels_cli.py>)：配置引用不回显凭据；doctor 不构造通道或建库；listen 缺 cryptography 时启动前拒绝且不写库；收件监听只将已认证事件交给裁决服务 |
| 真只读服务 | [只读测试](<../tests/test_readonly_services.py>)：缺库不建、缺 schema 不迁移、写入口拒绝；实际 check/status/authorize-check 不产生业务写入；WAL 无共享内存时拒绝，避免忽略已提交 WAL 数据；已有共享内存的活动库允许 SQLite 读锁更新锁字节 |
| 受管远端执行 | [远端集成](<../tests/test_remote_workflow.py>)47 项：本地与远端共用起跑复核；claim 和发送前复核授权、来源、审计与监控；失败不发送；共享同笔预算、真实 Runtime/Scheduler 资源租约；unknown 保留预算与资源；起跑立即生成 reporting/AI_WORK 投影，投影失败不阻安全取消 |
| 远端停止判定 | [停止安全测试](<../tests/test_ssh_safety.py>)41 项：假进程与假进程组覆盖晚启动、超时、残留子进程、错 token/request/attempt；两个真实本地进程验证锁排他；没有把这些用例称为真实 POSIX 停止 |
| 实际环境指纹 | [环境测试](<../tests/test_ssh_environment.py>)：真实临时 venv 的安装包元数据改变会改变环境指纹，声明包列表不能替代实际探测 |
| 完整指令 | 全文材料生成、逐来源 SHA256 与范围核对；source 143,178 B、bundle 145,597 B、最大来源18,105 B、建议总上限181,996 B；这组数只是测量，不证明模型实际收到全文 |
| 复盘下一轮交接 | [复盘v2测试](<../tests/test_review_continuation.py>)14项：判据与原始证据、成本范围、负责人、是否需批准；旧记录保持 legacy unknown；待批准的交接不签发执行批准；冷启动已使用 require_version2 |
| 普通提问与可信回复 | [问题测试](<../tests/test_questions.py>)39项：真实 Store/Inbox/Delivery、FeishuChannel本地认证及公开CLI；错问题号、歧义、旧时间、非有限时间拒绝；普通待答默认非阻断，enqueue仅排入交付队列 |
| 当前检查与实验关联 | [统一检查](<../tests/test_assurance.py>)39项与[工程问题](<../tests/test_issues.py>)34项：16项清单、旧哈希查重兼容、追加关联、实际冻结预算绑定、阶段正确的远端租约；缺表只读零写，费用未知不假结算 |
| 下一轮与跨专题排序 | [推进组合](<../tests/test_progress_advancement.py>)30项与[远端预检](<../tests/test_progress_remote.py>)17项：真实 Workflow/Admission/Runtime/assurance 组合；静态空超期快照不能绕过可信Inbox，远端用 remote start 命令，检查器缺失不降级；显式候选按冻结阶段和正式资源键排序，不自动启动 |
| 回复来源与时间边界 | [回复绑定](<../tests/test_reply_binding.py>)5项：同号异源需分别实际回复、无来源旧回执不算证明、无效时间不可判、真实只读查询不改库或产生sidecar |
| 公开源文件 | Python AST、JSON、Markdown 本地链接与已知私人模式检查；不声称识别所有可能的私有值 |

上表沿用三插件时期的历史测量；当前五插件与Python计数以前节为准。插件自检与Python unittest分列。Python 内核使用标准库；加密收件测试另使用可选 `cryptography`，本次环境已安装。观察者插件需要Node.js 20.3+，真实 DSH 压缩日志解码需要 Node.js 24+。

## 独立于合成测试的宿主探针

【实测】真实 DSH 子会话的独立派工、父子绑定与报告原文相等已核。真实 scribe 从材料写出八节页面，经持久宿主日志回演核字节，得到 `verification=verified`、`session_verified=true`、`delivery_verified=false`。这不证明用户看到了页面。

【实测】真实目标事件已只读重放；实际受管工具任务与持久日志的绑定已核。任务绑定不证明任务仍活着，也不证明唤醒已送达。目标的进程内自动推进激活状态仍为 unknown。公开仓库不附真实会话标识、日志、页面正文或任务命令。

V1–V3 只有三个合成语义案例的一次独立核。V1 首次报告引用了材料范围之外的未来信息，拒绝后修订通过；不能写成首次通过或机械隔离已证明。另两例分别检查结果夸大与合理探索。样例不等于真实会话中的持续监控已经验收。

## 现场验收与能力边界

以下仍未验证：真实飞书租户加密推送、送达、权限与群 @ 条件；真实 SSH/POSIX 停止；真实云机与正式评测器；平台提交；模型请求的完整指令注入；长期无人值守恢复与唤醒送达。

远端代码与题单上传是部署方的独立步骤，本模块没有自动scp上传入口。公开start按同一个监控开关判断：默认关闭不要求意图原话与报告，用户显式启用后再核可信宿主原话和独立报告。执行授权与预算始终独立核验；测试中的假传输不替代这些前置条件。

停止证明来自绑定到本次 request/token/attempt 的 worker 回执，桥接层没有第三方进程观察源。worker 只核本 job 的进程组，不覆盖子进程主动 `setsid` 逃逸；更强保证需要 cgroup/namespace。Windows 无可靠进程组枚举，实际运行后的终态因此保留 unknown；没有启动过的任务可用 never-launched 证明。停止进程组不等于机器空闲或整机关闭。

本地测试通过不证明研究结论成立，不证明真实授权或实际送达。全部109条预期的对应实现及边界见[迁移功能验收](<EXPECTATIONS_ACCEPTANCE.md>)。

## Git 交付

源码、空配置、契约、模板和合成测试随 Git 交付。测试夹具只包含合成内容；运行数据库、部署配置、真实凭据及私有宿主探针均忽略。推送结果以本地提交与远端 main 实际核对为准。
