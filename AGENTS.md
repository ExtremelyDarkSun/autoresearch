<!--
GENERATED-BY: repository creation, 2026-11-09 +08:00
LAST-EDIT: 2026-12-16; 根入口补维护框架须另开独立 DSH 会话、research.py maintain 只读诊断与维护边界，指向 docs/KAGGLE_HOST.md
PURPOSE: 新仓库的研究行为入口与完整读取要求。
ORIGIN: generic research and document-maintenance mechanisms
CUMULATIVE-DELTA: 2026-12-16 根入口补维护会话独立、research.py maintain 只读诊断、旧库/宿主异常不阻基本编辑测试及不得用研究会话代维护；真实部署不改既有权限。此前：2026-12-16 入口补 AI 默认动作与维护边界，入口保持简短；2026-12-16 Kaggle 使用入口补最短 AI 接入指令 research.py install（默认创建/只读检查仓库旁 kaggle-ws，--check 只读，--probe 为额外离线真实 Loader 隔离试用，--prepare 需完整真实目标参数且只生成片段）；不自行拼环境参数、不猜会话、不自批、不改旧观察者或真实 profile；原 2026-12-15 开头增加 Kaggle 使用入口与本轮范围（当前仅用于 Kaggle、不要求跨领域泛化；从 GitHub 复现本地 Kaggle 组织与八组件真实宿主安装入口见 docs/KAGGLE_HOST.md；新项目空工作区不含研究数据或授权；现有研究内核与领域草稿留存但不要求先做跨领域配置；默认关闭的新上下文和工具展示组件只通过文档提供接口，未挂载不宣称已加载；旧部署/测试证据保持历史不改写）；保留原正文与权限要求。 2026-11-09 固定分层项目模板与默认初始化，保留显式bundle兼容；2026-11-09 加入完整行为预期与迁移缺口的直接入口；保留完整读取及研究报告规则。
-->
# 研究项目入口

**Kaggle 使用入口（本轮范围）：** 当前仅用于 Kaggle，不要求跨领域泛化。从 GitHub 复现本地 Kaggle 组织、八组件真实宿主安装入口见 [docs/KAGGLE_HOST.md](<docs/KAGGLE_HOST.md>)。新项目空工作区不含研究数据或授权；现有研究内核与领域草稿留存，但不要求用户先做跨领域配置。默认关闭的新上下文和工具展示组件只通过文档提供接口，未挂载不宣称已加载。旧部署与测试证据保持历史原样，不改写。以下原正文与权限要求保留。

首次接入先在仓库根运行 `python -X utf8 -B research.py install`（默认创建/只读检查仓库旁的 `kaggle-ws`；`--check` 只读；`--probe` 为额外离线真实 DSH Loader 隔离试用；`--prepare` 需完整真实目标参数且只生成片段）；不自行拼环境参数，不猜会话，不自批，不改旧观察者或真实 profile。步骤与边界见 [docs/KAGGLE_HOST.md](<docs/KAGGLE_HOST.md>)。

用户说“维护框架”时，须在框架源码根新开独立 DSH 会话并直接改框架源与测试，不建或接管专题，不混用原研究 ws 会话、复制 ws 或切换研究目标；换工作目录不算换会话。维护会话的 AI 自动运行 `python -X utf8 -B research.py maintain --workspace ../ws` 做身份与只读诊断，按需加隔离的 `--probe`；旧库缺表或宿主损坏时仍可直接编辑框架源并跑测试，且不得用研究会话代维护；真实部署仍按既有权限，`maintain` 不授权、不写库、不改权限。

**AI 默认动作：** 已进入安装/更新入口的普通维护不重复问意愿；维护框架按上段另开独立会话。用户指定的已有工作区不新建替代，`install`、`update` 自动识别；已识别旧库全缺时只在内存试迁、校验并撤销，不碰旧库。`maintenance.database` 或 `plugins` 的 `decision=controlled` 只是候选（`authorized`、`executed` 均为 false）；真实写库先按部署方备份与校验并取得受控授权，核实原数据与开关保留，失败不重试。`--prepare` 只生成片段，不是装入。已获准的当前宿主挂载内置插件时，首次 ready 失败只清理本次挂载，不承诺恢复全局；全局、跨工作区、第三方及破坏性变更不能自动，明确确认后仍走既有权限。保留部署方人工复核与首次验证，由 AI 执行入口，不让用户手工跑脚本。

本仓库提供可复用的研究机制和 agent harness 目标配置。[固定项目组织](<project/AGENTS.md>)随仓库交付；`init` 默认确定复制分层目录，不让 AI 重新设计。工作区、真实数据、结果和部署参数另建。

**迁移尚未完成。** 开局整份读取[通用 core](<kernel/contracts/research_core.md>)。首次配置领域时读取[配置对话指令](<kernel/instructions/profile_authoring.md>)。较早的[框架行为预期](<kernel/contracts/framework_expectations.md>)保留迁移编号，冲突按其最新更新段处理。当前改动与未迁移边界见[同步说明](<docs/CORE_UPDATE_20261203.md>)。历史逐项缺口仍见[功能迁移验收表](<docs/EXPECTATIONS_ACCEPTANCE.md>)。文件、登记和局部测试不代替实际验收。

动手前，先查现有要求和未完成工作。读取 `kernel/instructions/` 与 `kernel/contracts/` 中适用的现行正文，再合并所选 profile 的 `[instructions].required`。根入口不取代这些正文。

使用 `python research.py instructions` 测量完整读取材料。需要注入材料时，用 `--bundle` 生成完整文本。预算必须容纳全部材料与包装；配置后读取宿主实际请求并用 `--captured` 核对。没有核对就不能宣称已完整注入。不得为了节省字数静默删除内核或 profile 义务。

主会话负责研究方向、执行、结论和下一步。执行任务的委派可选。方案审计须独立新会话，人读页正文须实际派出 scribe 会话。角色文件存在不表示真实派出会话；记录真实宿主证据。人读报告与机器工作材料分开，结论附条件、原始证据和未解决问题。

修改文件前，保留待改版本的可核证据；用 Git 或显式归档留住来源。未知读数写未知；通过机械检查不表示科学假设成立。维护索引和读取义务时同步测试，不把历史归档当现行规则。

本地测试使用合成临时夹具。外部评测、云机、消息发送与平台提交需要配置对应适配器及实际授权政策。用户的停止要求优先。超时与没有回复不能视为批准。
