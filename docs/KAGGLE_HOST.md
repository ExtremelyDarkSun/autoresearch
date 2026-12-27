<!--
GENERATED-BY: kaggle_host installer lane (2026-12-15 +08:00)
LAST-EDIT: 2026-12-24 embedded layout; previous: 2026-12-16（本版维护入口改为源码维护与独立体检优先分流：新增无参数 maintain 纯源码诊断、steward 独立静态体检（可单独复制到框架外运行 python -I -S -B tools/steward.py [--root PATH] [--json]，不加载被查代码）、真实库迁移范围回执不是授权、正式执行器仍要求专题负责人且独立写入尚未上线；体检无需读研究材料，不依赖框架/插件/工作轮/模型，不新建专题，不增设日常研究检查与台账。此前：本版补调用者 layout_diagnostics 透传 skipped_history_documents，写明 maintain 只核验目标工作区角色、角色未知仅诊断、cwd 不代表会话；跳过旧副本不影响新建、历史缺失与权限规则。此前：2026-12-16 补维护框架另开独立 DSH 会话与 research.py maintain；已有工作区 install/--check/--prepare 改用运行时布局校验并单列警告，新建仍全量，完整 layout-check 仍单独全量验收；真实部署不改既有权限。此前：补内存试迁按既有现行清单发现规则排除工作区相对 temp/archive/历史副本、缺失或重复活动清单仍拒绝且完整文档校验语义不变；补 AI 默认动作、旧库内存试迁候选、受控维护授权与挂载失败清理边界；补内存试迁只查工作区归属、结构、路由与库且不以历史研究文档的链接判定、完整 layout-check 与正式安装检查不放宽，以及 requires_confirmation 只表示意愿、不代替授权；去掉新改段重复陈述；新增统一 AI 接入入口 research.py install；复核修正已有目录缺数据库的处理：必须拒绝重建，并与旧库缺工作轮对象区分；保留桌面安装包与完整 DSH SDK 区分及真实部署边界）。
PURPOSE: 说明 research.py install 统一 AI 接入步骤、维护与独立体检（无参数 research.py maintain 纯源码诊断、tools/steward.py 单独复制静态体检）优先分流边界、已有工作区运行时布局校验与完整 layout-check 的区分、tools/kaggle_host.py 只创建独立新工作区并生成 workspace-host 八组件正式片段的边界、两步用法、可选开关、无需重启的插件管理入口与真实离线探针验证。
ORIGIN: research.py init/layout-check、kernel/autoresearch/maintenance_session.py、kernel/autoresearch/project_layout.py 的 validate_runtime_layout、kernel/autoresearch/work_round.py inspect-storage、kernel/hosts/dsh/tools/gen-profile-patch.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs、controls.mjs、switches.mjs、kaggle-context/kaggle-tool-view 插件。
CUMULATIVE-DELTA: restrict embedded layout to registered framework; previous: 2026-12-16（本版）维护段改为源码维护与独立体检优先分流：维护与体检先走本节，不进入研究开局规则且无需读研究材料，不依赖框架/插件/工作轮/模型，不新建专题，不增设日常研究检查与台账；无参数 `research.py maintain` 为纯源码只读诊断（无 DSH 会话和 ws 仍可用），`--workspace ../ws` 保留身份检查，可选 `--probe` 与纯静态体检分开；`tools/steward.py` 可复制到框架外运行 `python -I -S -B tools/steward.py [--root PATH] [--json]`，只读解析源码与现行文档、不加载被查代码；真实库迁移范围回执不是授权，写操作仍由既有受控入口负责，正式执行器仍要求专题负责人，独立写入尚未上线。此前：2026-12-16（本版）文档与两处调用者诊断字典补齐 `skipped_history_documents`（运行时跳过非受管、非现行必读/路由依赖的历史 Markdown 快照计数；新建仍全量，历史缺失引用与权限规则不变），并明确 `maintain` 只核验目标工作区角色（`role_scope:"target_workspace_only"`）、角色未知时仅诊断（`diagnostic_only:true`）、进程 cwd 只是位置闸不代表会话；此前：2026-12-16 新增“维护框架：另开独立会话”及 `research.py maintain` 只读身份/诊断边界；已有工作区校验改为运行时布局口径并单列警告，新建仍全量，完整 `layout-check` 单独验收，取代此前“正式安装检查不放宽”的旧口径；真实部署不改既有权限。此前：2026-12-16 补内存试迁按既有现行清单发现规则排除工作区相对 temp/archive/历史副本，缺失或重复活动清单仍拒绝且完整文档校验语义不变；补内存试迁只查工作区归属、结构、路由与库，不以历史研究文档的链接判定数据库能否试迁，完整 layout-check 与正式安装检查不放宽；requires_confirmation 只表示意愿、不代替授权；去掉新改段重复陈述；同日补 AI 默认动作、旧库内存试迁、受控候选授权与挂载失败清理边界；复核修正工作区存储判定表述：只有目录本身尚不存在时才按新目录初始化；已有目录即使缺数据库也必须拒绝，返回 storage_missing / database_exists:false / storage_detail.reason:database_missing，不创建空库；旧库存在但缺工作轮对象返回 storage_missing / database_exists:true / storage_detail.reason:round_objects_missing；两种阻断都零写入。此前：2026-12-16 新增「AI 接入：research.py install」节：默认创建/只读检查本地工作区，--check 只读，--probe 为额外隔离真实 DSH Loader 试用，--prepare 复用 tools.kaggle_host.prepare(plugin_controls=True) 只生成片段；写明统一 JSON、状态与 blocker_codes（含 storage_missing）、真实目标参数、历史库拒写、桌面安装包与开发用完整 DSH SDK 不是一回事（即使版本相同）、完整 --probe 需已构建且导出 runIncrementalCompaction 的实体 SDK 与 testkit（优先显式 --runtime-root，不可指向 app.asar，试用不等于真实桌面已安装）、不猜会话/不自批/不动旧观察者及不夸大加载、兼容性或平台运行。2026-12-15 补充规则更新与回退边界：Git 原生更新、工作区 version/update/rollback（默认只读、--apply 才写）、受管规则更新范围、冲突与框架根限制、回退只回上次规则受管字节及代码回退顺序，不改比赛资料/数据库/宿主/开关。2026-12-15 追加默认关闭的 pluginControls 与 pluginDefaultsPath：workspace_plugins 管理工具、session/workspace/defaults 三范围、查看/关闭/恢复示例、依赖联动、安全锁定、真人审批、在途停用与 SDK 不自动消费边界；明确片段生成不等于已部署。二轮复核补充：审批后复核原会话/授权/信号/live() 过期拒绝；管理工具输出去掉重复 plugins 别名并展示变更摘要，defaults 展示 future 模板新值且不误报当前会话；观察者只随该会话相关 gate 有效值变化推进代际。首版重写：移除整树冻结、v2 manifest、land/rollback 与未发布落盘入口；只保留「生成片段 → 部署方既有授权装载」两步。新增 kaggleContext/kaggleToolView 两个独立布尔开关（默认关，不新增八组件列表项）；明确 kaggleContext 仅提供工作区局部入口，实际 SDK 不自动消费，需宿主显式调用 workspace-host 服务上的 loadInstructions。
-->

# Kaggle workspace-host 八组件片段生成

`tools/kaggle_host.py` 只做两件事：为全新空目录建立独立工作区（或对已由 `research.py init`
建立的工作区做只读校验），并在全新的 `--out` 目录写出一个 `workspace-host` **正式片段**
`fragment.yml`。片段复用仓库自带的
[gen-profile-patch.mjs](../kernel/hosts/dsh/tools/gen-profile-patch.mjs) 生成八组件配置，
插件入口为 [workspace-host](../kernel/hosts/dsh/plugins/workspace-host/index.mjs)。
`kaggleContext`、`kaggleToolView`、`pluginControls` 是默认关闭的可选布尔开关，不是新增组件。

## 维护与体检：优先分流

用户说“维护框架”或只做源码诊断、独立体检时先走本节，不进入研究开局规则（研究材料整份读取、领域配置、专题、工作轮、插件与模型）；体检同样无需读研究材料，不依赖框架、插件、工作轮或模型，不新建或接管专题，也不增设日常研究检查与台账。

维护框架时，在框架源码根或明确登记了直属 `framework/` 的工作区根使用独立 DSH 维护会话并直接改框架源与测试；原研究 ws 的研究会话继续研究。两者不共用会话，不混用或复制 ws，不切换原研究目标；维护会话不建或接管专题，换工作目录不算换会话，也不能用研究会话代维护。

换版与回退只有一个受控入口：宿主内工具 `workspace_host_release`，参数只有 `{"release":"<编号>"}`，只挂给 profile 里指定的维护根会话，逐次由部署方在 `<profileDir>/workspace-maintenance.review.json` 的 `reviewed` 里放行；新会话看不到它是正常状态。口径见[框架版本教程](VERSION_GUIDE.md#换版入口只有一个且它不在离线工具里)。

内嵌布局从工作区根运行 `python -X utf8 -B framework/research.py maintain --workspace .`；其他嵌套关系仍拒绝。维护会话也可在源码根运行只读诊断。无参数时只检查现有源码根，不要求 `DSH_SESSION_ID`、目标工作区、专题负责人、研究计划、工作轮或插件，无 DSH 会话和 ws 仍可用：

```powershell
python -X utf8 -B research.py maintain
```

需要诊断目标工作区时仍用原入口，`--workspace` 模式保留身份检查：

```powershell
python -X utf8 -B research.py maintain --workspace ../ws
```

`--workspace` 模式只从 `DSH_SESSION_ID` 读取当前身份，要求实际 cwd 为框架源码根、目标工作区独立于框架且清单归属当前框架、路径不含链接；cwd 只是位置闸，不代表当前会话，也不能证明切换了会话。角色门禁只核对目标工作区（`role_scope:"target_workspace_only"`），不核验宿主全局身份或其他工作区：当前会话已在目标 ws 承担专题（含暂停、未结束）或存在异常未结束/不一致任期行时以 `role_conflict` 拒绝且不改绑定；目标库缺失、损坏、缺表缺列或 WAL 不可判时角色未知，仅诊断（`binding.diagnostic_only:true`、`role_verified:false`），不阻断框架源码检查与隔离探针。无参数模式只读报告源码文件存在性、Git 只读状态与工具入口，不触发 profile bootstrap、数据库初始化或研究授权；`--workspace` 模式另报告规则差异、数据库内存试迁预览和研究状态，`research_state.isolated` 为 `false`、`workspace_isolated` 为 `unverified`，缺库、坏库与旧库如实报告，不写数据库、绑定、清单或插件开关。`--probe` 是额外、可选的隔离真实 DSH Loader 试用（自动发现 SDK，需 Node.js 24 与完整 SDK），与纯静态体检分开：无参数模式下探针失败只报告、不阻断源码维修，`--workspace` 模式下探针失败非零退出，均不代表目标研究状态已隔离或真实宿主已加载。

独立静态体检：`tools/steward.py` 可单独复制到框架外运行（只用标准库与 `-I -S -B` 隔离模式；不要求 DSH 会话、工作区、研究材料、插件、工作轮或模型）：

```powershell
python -I -S -B tools/steward.py [--root PATH] [--json]
```

它只用 `ast.parse` 与文档扫描读取被查源码根与现行 Markdown，不导入、不执行被查代码，只读报告硬前置、规范化 AST 重复逻辑与文档长文段重复；报告只给相对路径、位置与规模，不输出目标源码或文档正文，不写文件、不写库、不授权。退出码非零表示体检失败（如根不可用），不完整或跳过的范围在报告中如实标注；报告不替代人工复核、研究验收或部署验收。

边界：真实库迁移范围回执不是授权，写操作仍由既有受控入口负责；目前正式执行器依然要求专题负责人，独立维护写入尚未上线。维护入口可用不等于研究验收；旧库缺表或宿主异常时，维护会话仍可直接编辑框架源并运行测试。真实写库、规则更新、插件装载与真实部署仍走既有权限和人工复核；`maintain` 与体检不授权、不执行，也不改变权限。

## AI 接入：`research.py install`

给全新用户的最短入口是在仓库根运行（Python 3.11+，只用标准库；仅创建/检查本地工作区不需要手填模型或凭据）：

```powershell
python -X utf8 -B research.py install
```

默认仅在目录尚不存在时，在框架仓库旁创建 `kaggle-ws`；用户指定已有工作区时用 `--workspace PATH` 指向它，绝不新建替代。`install`、`update` 自动识别已有工作区；目录已存在时只读检查，不覆盖、不重建、不改原数据库，未就绪即阻断。结果中的 `workspace` 始终为绝对路径。仅创建/检查本地工作区不需要 Node.js 或 SDK，由 AI 执行入口，不让用户手工跑脚本。

桌面安装包与开发用完整 DSH SDK 不是一回事，即使版本号相同：桌面应用位于 `app.asar` 归档中，不能当作实体 SDK 目录。完整 `--probe` 还需要已构建好的实体 SDK 目录（其 `packages/compaction/compaction-basic/lib/index.js` 导出 `runIncrementalCompaction`，并含 testkit `packages/test-support/agent-loop-testkit`）；请优先显式传入 `--runtime-root` 指向实际 SDK 目录，不要指向 `app.asar` 或其内路径。隔离试用通过不等于真实桌面已安装或宿主已加载。

所有结果输出一行统一 JSON：`ok`、`workspace`、`initialized_workspace`、`status`、`blocker_codes`、`storage`、`host_loaded: "unverified"`、`model_behavior_verified: false`；涉及工作区存储时另附 `database_exists` 与 `storage_detail`（含 `reason`）；异常或阻断以非零退出。`host_loaded` 固定为 `unverified`，不代表已加载、已兼容或能在平台运行。工作区检查另附 `layout_warnings`、`layout_diagnostics`（含 `skipped_history_documents`）、`layout_validation_scope`、`full_document_validation` 与 `documents_validated`；只有新建的完整校验通过时后两项才为 `true`，运行时校验不能当作完整文档校验通过。

| 用法 | 行为 | 结果 `status` |
|---|---|---|
| `install [--workspace PATH]` | 仅目录尚不存在时建立空工作区；已有目录只读检查，未就绪则阻断（非零退出） | 新建或已就绪 `workspace-ready` |
| `install [--workspace PATH] --check` | 只读，不创建、不写入；不能与 `--probe`/`--prepare` 同用 | 目录不存在 `would-initialize`；已就绪 `workspace-ready`；已有目录未就绪 `blocked`（非零退出） |
| `install --probe [--runtime-root SDK]` | 额外在隔离夹具中运行既有真实 DSH Loader 试用；不加载到真实桌面、不在目标工作区运行探针、不使用用户凭据；与 `--prepare` 互斥 | `isolated-probe-passed`，附 `probe`（含结果路径与检查计数） |
| `install --prepare ...` | 额外复用 `tools.kaggle_host.prepare(plugin_controls=True)` 生成正式片段到新输出目录；不加载、不写真实 profile；与 `--probe` 互斥 | `fragment-ready-not-loaded`，附 `fragment` 路径与 `fragment_sha256` |

`--check` 对不存在的目录返回 `ok:true`、`status:"would-initialize"`；对已就绪工作区返回 `status:"workspace-ready"`；对已有目录但未就绪返回 `ok:false`、`status:"blocked"` 并非零退出。只有**工作区目录本身尚不存在**时才按新目录初始化；已有目录即使缺少数据库也必须拒绝重建，不会创建空库，执行后 `database_exists:false`、`storage_detail.reason` 为 `database_missing`；若旧数据库存在但缺少工作轮对象，同样以 `ok:false`、`status:"blocked"`、`blocker_codes` 含 `storage_missing` 非零退出并零写入，但 `database_exists:true`、`storage_detail.reason` 为 `round_objects_missing`。两种阻断都不把旧库替换成空库。若唯一阻断为 `storage_missing` 且旧库已识别、工作轮对象全缺，结果附 `maintenance.database.decision=controlled` 的只读预览：在内存试迁、校验旧表数据与回滚，全部通过后撤销内存事务；原库、旁文件与插件开关零写入。部分库或校验失败一律 `blocked`。内存试迁只检查工作区归属、结构、路由与数据库，不用历史研究文档中的链接判断数据库能否试迁；仅内存试迁按既有现行清单发现规则排除工作区相对 `temp/`、`archive/`、`历史/` 目录中的副本，缺失或重复的活动清单仍拒绝。这项窄检查仅用于试迁预览，不改变完整文档校验或 `layout-check` 的全量口径，完整验收仍单独看 `layout-check`。

**已有工作区的布局校验。** 新建工作区仍走完整校验。已有工作区的 `install`（含 `--check`、`--probe`、`--prepare` 预检）只检查受管运行依赖：现行路由与必读清单各恰好一份、必读材料、布局标记、清单归属、根入口及框架/受管文档链接照旧阻断；非受管、非现行必读/路由依赖的 `temp/`、`archive/`、`历史/` 下 Markdown 快照在读取正文前整篇跳过，不打开旧副本、不解析或访问其链接，跳过份数记入 `layout_warnings` 与 `layout_diagnostics.skipped_history_documents`（新建与完整校验不跳过）。用户专题证据或历史副本中的普通缺失引用只记入 `layout_warnings`/`layout_diagnostics`，跳过旧副本不改变该缺失引用规则、受管/必读/路由依赖及权限规则；并标 `layout_validation_scope:"runtime"`、`full_document_validation:false`、`documents_validated:false`。完整 `layout-check --workspace PATH` 仍单独做全部文档验收，可能继续失败，不能用运行时校验代替。

`--runtime-root PATH`（优先显式传入）或环境变量 `AUTORESEARCH_DSH_ROOT` 提供真实 SDK 实体目录；没有 SDK 不妨碍创建/检查空工作区，但 `--probe`/`--prepare` 需要对应的 Node.js 24 与完整 SDK 依赖（见下文「依赖」）。

`--prepare` 需要完整且真实的目标参数，缺一不可：

```powershell
python -X utf8 -B research.py install --prepare `
  --runtime-root <DSH SDK 根绝对路径> `
  --provider <模型提供方> --model <模型名> `
  --session <真实的 session-<uuid> 根会话 id> `
  --sdk-profile-dir <仅用于解析 SDK 的 profile 目录> `
  --out <尚不存在的外部新目录>
```

`--session` 必须是部署方提供的真实目标根会话，不要猜测、伪造或用示例值；`--out` 必须是工作区与 SDK profile 之外尚不存在的新目录。工具只写出片段，不修改真实 profile；真实部署仍须人工复核片段并走部署方既有授权/装载流程（见 [docs/dsh.md](dsh.md) 与下文「两步使用」）。

边界：AI 不得自行批准权限、猜测会话、改动旧观察者或真实 profile，也不得把 `--prepare` 生成的片段、片段生成或隔离探针通过当成已装入、已加载、已兼容或平台已运行。已有目录或历史库未就绪时停在阻断，不重建空库覆盖；真实宿主部署必须受控。

**AI 默认动作。** 已进入安装/更新入口的普通维护不重复问意愿；维护框架按“维护框架：另开独立会话”另开会话。`maintenance.database` 或 `plugins` 的 `decision=controlled` 只是候选（`authorized`、`executed` 均为 false），`requires_confirmation` 只表示是否还需确认维护意愿，不是授权，也不代替授权。真实写库先按部署方备份与校验并取得受控授权，核实原数据与开关保留，失败不重试；全局、跨工作区、第三方及破坏性变更不能自动，明确确认后仍走既有权限。

## 适用边界

- `frameworkRoot` 直接取本工具所在仓库根（已选版本）。请使用专用、固定版本的独立 clone，
  **不要复制整棵工作树**，也不要让本工具指向其他版本的框架目录。
- 只写两种新东西：`--project-root` 指向的新工作区，以及 `--out` 指向的新目录里的
  `fragment.yml`；`--sdk-profile-dir` 只用于解析 SDK，工具不写入它。
- 拒绝写入仓库内、已有 profile、用户 `.dsh`、`DSH_HOME` / `DSH_PROFILE_DIR` 指向处、
  DSH SDK 根或真实部署路径。`--out` 必须不存在，且不得与工作区或 SDK profile 互相嵌套。
- 显式默认模板 `--plugin-defaults-path` 只写进生成的配置，必须是工作区外独立绝对路径；
  本工具不读取、不创建模板文件，且只在新建工作区时接受。
- 片段生成不等于已加载或已部署：不修改任何现有 profile，不启动宿主，不写加载回执，不继承绑定授权
  （不生成 `installationNonce`），也不验证模型行为或真实插件开关效果。
- 已有工作区只做只读校验：`tools/kaggle_host.py` 预检调用 `validate_runtime_layout`，另用
  `research.py work-round inspect-storage` 检查工作轮存储；完整文档验收另跑 `research.py layout-check`，
  不能用运行时预检代替。校验前后状态文件摘要必须一致。

## 依赖

- Python 3.11+（自动使用 `sys.executable`，只用标准库）。
- Node.js 24（`PATH` 上的 `node`）。
- 真实 DSH SDK 根（`--runtime-root`）：须含 `packages/compaction/compaction-basic`，其
  `lib/index.js` 导出 `runIncrementalCompaction`；真实宿主加载探针还要求 testkit
  （`packages/test-support/agent-loop-testkit`）等真实 SDK 包。

## 两步使用

1. 生成新片段（目标目录必须尚不存在）：

   ```text
   python -X utf8 -B tools/kaggle_host.py \
     --project-root <新工作区绝对路径> \
     --runtime-root <DSH SDK 根绝对路径> \
     --sdk-profile-dir <仅用于解析 SDK 的 profile 目录绝对路径> \
     --provider <模型提供方> \
     --model <模型名> \
     --session <session-<uuid> 形式的根会话 id> \
     --out <尚不存在的新目录绝对路径> \
     [--kaggle-context] [--kaggle-tool-view] \
     [--plugin-controls] [--plugin-defaults-path <工作区外绝对路径>]
   ```

   成功时 stdout 输出一行 JSON：`ok: true`、`status: fragment-ready-not-loaded`、
   `host_loaded: false`、`model_behavior_verified: false`，并给出 `fragment` 与其
   `fragment_sha256`；`kaggle_context` / `kaggle_tool_view` / `plugin_controls` /
   `plugin_defaults_path` 回报本次是否透传开关与默认模板路径。
   拒绝或失败输出 `ok: false` 且退出码为 `2`。

2. 人工复核 `fragment.yml` 后，交由部署方既有安装/授权流程装载到目标 profile；装载与三层
   验收按 [docs/dsh.md](dsh.md) 执行。本工具不执行装载，也不提供未发布的落盘或回退命令。
   在线换版与回退的**唯一入口**是宿主内工具 `workspace_host_release`（只挂在配置指定的维护根会话上，逐次审核放行），
   口径见[框架版本教程](VERSION_GUIDE.md#换版入口只有一个且它不在离线工具里)；本工具不提供替代入口。

旧版本恢复：使用原版本的独立仓库，加上改动前的原配置备份，走部署方既有授权流程；
不要用本工具或测试结果替代真实回退。

## 规则更新与回退

普通更新走 Git 原生流程（`git status --short` 不干净先停 → `git rev-parse HEAD` 留版本 → `git pull --ff-only`，仅可信跟踪分支且非活跃部署）。已有工作区的规则副本更新复用现有 `init` 布局，用 `python research.py version [--workspace PATH]`、`update --workspace PATH [--apply]`、`rollback --workspace PATH [--apply]`；默认只读，`--apply` 才写；范围只含根 `AGENTS.md` 与框架 `contracts/`、`instructions/`、`roles/`、`templates/`，不含其它分层规则，不改比赛资料、数据库、宿主、profile 或插件开关；有本地修改冲突先停，存储未准备或不同框架根禁止 `--apply`。这里的 `rollback` 只恢复上一次规则更新的受管字节，不切换运行版本、不回退 Git、不碰数据库或插件。

运行回退是另一件事，两者相互独立：运行回退只切换受控运行副本（已审发布快照），不修改本地开发仓库、不丢未提交修改、不回滚研究数据、专题或数据库，也不要求先撤销规则更新；见[框架版本教程](VERSION_GUIDE.md#退回上一稳定版)。还原独立源码副本与恢复运行版本同样是两个操作；只有用户明确要求时才从远端更新源码。规则更新不生成或装载八组件片段，片段仍按上文两步执行。

## 可选开关与插件管理（默认关闭）

`workspace-host` 仍是八组件配置，`kaggleContext`、`kaggleToolView`、`pluginControls` 是三个
独立布尔开关，**不是**组件列表项，不改变默认生成配置；省略时生成器不写入这些键，显式值必须
是严格布尔值，由 `gen-profile-patch.mjs` 原样写入。Python CLI 用 `--kaggle-context` /
`--kaggle-tool-view` / `--plugin-controls` 透传（默认关闭）；`--plugin-defaults-path` 只随
`--plugin-controls` 使用，必须是工作区外绝对路径，且只为新工作区接受。生成器与 CLI 不读取、
不创建默认模板文件。

### `kaggleContext`

打开后，工作区作用域服务（`ctx.get(workspaceHost_<hash>)`）提供
`api.loadInstructions(originalLoader, options, fs, agentOrSessionId)`（四个参数：真实加载函数、
选项对象、只读 fs provider、当前活根 agent 或会话 id）。它只在当前工作区绝对根下，对四个
白名单规则文件（`AGENTS.md`、`AutoDL实验/AGENTS.md`、`AutoDL实验/框架/AGENTS.md`、
`Kaggle平台/AGENTS.md`）在交给真实 `loadBaselineInstructions` 之前用局部 provider 减掉完整的
五元素维护注释头；不拦截全局 `fs`，不改源文件，另一个工作区不受影响。`options.projectRoot`
若给出必须等于当前工作区绝对根，`options.cwd` 若给出必须在当前工作区绝对根内；省略
`projectRoot` 时由入口补为当前工作区根。启用 `pluginControls` 后，未传第 4 参或第 4 参不是
当前工作区活根会话时，`kaggle-context` 不生效；控件关闭时保持原有行为。

**重要边界：实际 DSH SDK 的 `packages/context/agent-instructions/lib/index.js` 没有按工作区
注入的公共点**（其插件在自己的作用域读取 `ctx.get("fs")`，直接调用内部
`loadBaselineInstructionSet`），因此 **SDK 不会自动消费**这个入口。宿主必须显式调用
`api.loadInstructions(loadBaselineInstructions, options, fs, agentOrSessionId)` 并把返回结果
用于会话；未接线时不能声称当前会话已加载或已减负。状态里 `observed.contextEntry.sdkAutoConsumes`
恒为 `false` 并附“当前 SDK 不能自动消费上下文入口”的说明。卸载时入口失效，尚未结束的局部
provider 会被停用并回到原 fs；已返回的渲染文本不会追溯改写。

### `kaggleToolView`

打开后，`workspace-host` 在其作用域内真实 Cordis `ctx` 上为符合条件的工作区根代理建立
`kaggle-tool-view` 投影（监听 `system-prompt/assemble`），并在 `agent/created` 时支持晚注册
代理。绑定仍由投影模块限定：显式目标 agent/session、`agent.session.header.cwd` 等于当前
工作区绝对根、仍在 `agents.roots()` 中、且 `sandboxPolicy.resolve({ session })` 为
`danger-full-access`；workspace-host 另外只接受非 subagent、无 parentSession、depth 0 的根
代理，并在配置了显式会话清单（`goalObserver.rootSessionIds`）时只选择清单内会话。满足条件时
仅从 `pwsh`/`bash`/`write`/`edit` 的展示副本中整对移除可选的 `sandbox_permissions` 与
`justification`，不改真实参数、权限、审批或执行器。启用 `pluginControls` 时，投影还要求
`kaggle-tool-view` 逻辑开启；关闭后下一次装配回到原展示，原身份/cwd/roots/sandboxPolicy 判据
不绕过。卸载时撤销监听并恢复原样。

### `pluginControls`

默认关闭；关闭时不创建开关控制器、不写
`<工作区>/.autoresearch/plugin-switches.json`、不注册 `workspace_plugins`，原七工具与加载行为
不变。开启方式只有显式配置：

- 生成片段时在 `tools/kaggle_host.py` 的上述命令追加 `--plugin-controls`；要同时指定未来新
  工作区默认模板，再加 `--plugin-defaults-path <工作区外绝对路径>`（仅新工作区接受）。
- 或已有部署参数在 `plugins.workspace-host` 写 `"pluginControls": true`，可选
  `"pluginDefaultsPath": "<工作区外绝对路径>"`。`pluginDefaultsPath` 必须同时
  `pluginControls: true`，且不能位于工作区内；生成器只写配置，不读取或创建模板。

开启后，只有同时满足“当前工作区的活根会话、`agents.roots()` 在册、非 subagent、无
parentSession、depth 0、cwd 在工作区内，且配置了 `goalObserver.rootSessionIds` 时在清单内”的会话才会注册
`workspace_plugins` 工具；子会话、其它工作区、外部会话与卸载后的旧引用被拒。工具身份只取
`exec.agent`，参数只接受 `action` / `scope` / `plugin`，不接受 `sessionId` 或额外字段。

作用域与优先级（`session > workspace > frozen defaults > 安装基线`）：

| 范围 | 存哪 | 作用范围 | `reset` / `undo` |
|---|---|---|---|
| `session` | 仅当前宿主进程内存 | 仅当前根会话；宿主重启清空 | `reset` 去掉该层覆盖回到继承；`undo` 撤销同范围上一次修改，历史不落盘 |
| `workspace` | `<工作区>/.autoresearch/plugin-switches.json` 的 `workspace` 覆盖 | 当前工作区所有根会话，跨重启保留；其它工作区隔离 | `reset` 去掉覆盖回到冻结默认值；`undo` 历史仅内存，跨重启不保留 |
| `defaults` | 显式 `pluginDefaultsPath` 模板文件 | 影响新建或尚无状态文件而首次冻结该模板的工作区；已有状态的工作区不再读取模板 | `reset` 从模板去掉该键；`undo` 历史仅内存 |

查看当前状态（无需 `scope` / `plugin`）：

```json
{"action":"status"}
```

状态返回 `effective`、`configured`、各组件 `source` / `reason` / `blockedBy` / `layers`、
`observed` 等字段；`observed` 含 `loaded`、`contextEntry`、`toolView`、`managementTool` 与
`session.liveRootInWorkspace` 的实际接线读数，不等于真实部署验收。
`status.components` 与 `status.plugins` 在内部 API 中保持同一份兼容别名；管理工具输出只保留
`status.components`，不再重复整份 `plugins`。变更返回的 `change` 摘要展示所改 `scope` 的实际
`effective`、`source`、依赖/锁定与 SDK 限制；状态单列 `defaultsFrozen`（当前工作区
已冻结值）与 `defaultsTemplate`（当前显式模板，未来新建工作区的默认值）；修改 `defaults` 只
更新模板值，不改变当前会话 `effective` 或观察者代际。

关闭 / 开启当前会话（内存，不需审批）：

```json
{"action":"disable","scope":"session","plugin":"plan-author"}
{"action":"enable","scope":"session","plugin":"plan-author"}
```

关闭 / 开启当前工作区（持久，写入工作区状态文件，须宿主真人确认层返回 `allowed-once`）：

```json
{"action":"disable","scope":"workspace","plugin":"status-review"}
{"action":"enable","scope":"workspace","plugin":"status-review"}
```

关闭 / 开启未来新工作区默认值（只改显式模板，须宿主真人确认层返回 `allowed-once`；未配置
`pluginDefaultsPath` 时在审批前拒绝）：

```json
{"action":"disable","scope":"defaults","plugin":"kaggle-tool-view"}
{"action":"enable","scope":"defaults","plugin":"kaggle-tool-view"}
```

恢复继承或撤销同范围上次修改：

```json
{"action":"reset","scope":"session","plugin":"plan-author"}
{"action":"reset","scope":"workspace","plugin":"status-review"}
{"action":"reset","scope":"defaults","plugin":"kaggle-tool-view"}
{"action":"undo","scope":"session","plugin":"plan-author"}
{"action":"undo","scope":"workspace","plugin":"status-review"}
{"action":"undo","scope":"defaults","plugin":"kaggle-tool-view"}
```

对 `workspace` / `defaults` 的 `reset` 与 `undo` 同样先走宿主真人确认。默认模板只接受英文插件
id 的布尔值；安全锁定项只能为 `true` 或省略；禁止 `sessionId`、身份
字段与未知 id。例如：

```json
{
  "communication": true,
  "goal-observer": true,
  "question-handoff": false,
  "self-repair": false,
  "plan-author": false,
  "status-review": false,
  "kaggle-context": true,
  "kaggle-tool-view": false
}
```

模板在新建工作区首次建立状态（尚无 `plugin-switches.json`）时读取一次并冻结进工作区状态；
之后改模板不影响该工作区，只影响更晚新建的工作区。模板文件不存在时首次冻结为空集，之后的
`defaults` 修改会创建或更新模板文件。

**依赖联动。** `goal-observer` 依赖 `communication`，`self-repair` 依赖 `goal-observer`，
`question-handoff` 同时依赖 `goal-observer` 与 `communication`。依赖未生效时该插件
`effective: false`、`blockedBy` 列出缺项，但不删除自身配置值；恢复依赖后按自身配置重新
生效。`question-handoff` 只在 `communication` 与 `goal-observer` 都安装时存在。

**实际可停与始终保留。** 可逻辑停用的 8 项为 `plan-author`、`status-review`、
`communication`、`goal-observer`、`self-repair`、`question-handoff`、`kaggle-context`、
`kaggle-tool-view`；停用只改变逻辑生效状态，不卸载插件、不删既有目标或状态。关闭
`plan-author` 只停方案作者入口，方案审计、执行权限与人工审批仍在；关闭 `status-review`
只停报告自动化，审阅/发布约束与安全守卫仍在；关闭 `communication` 联动停用
`goal-observer` / `self-repair` / `question-handoff`，不取消执行权限、审批或安全守卫；关闭
`goal-observer` 只停观察与提问转交，不删除既有目标，转交不得改走其它直发；关闭
`self-repair` 不取消 `framework-repair` 维修救援入口；关闭 `question-handoff` 不再转交提问。
安全锁定项 `tool-catalog`、`work-round`、`framework-repair` 始终保留，任何范围都不能关闭，
工具在审批前直接拒绝且不触发审批；宿主权限、审批、执行闸与安全守卫也不受任何开关取消。

**权限与审批。** `workspace_plugins` 的 `workspace` / `defaults` 修改通过宿主
`approval.request` 请求真人一次性批准，只有结果严格为 `allowed-once` 才写入；无 approval
服务、拒绝或取消均 fail closed、不修改。审批等待后、`controller.change` 前还会复核原会话
对象/id、活 agent、原授权范围、取消信号与宿主存活；等待期间退出、换实例、切工作区、卸载、
换 `session.id` 或 abort 一律按过期拒绝且不写入。`session` 修改无需审批。锁定项、启用未安装项、
无默认模板路径的 `defaults` 在审批前拒绝。宿主内部服务
`ctx.get(workspaceHost_<hash>).plugins.set({ scope, sessionId?, plugin, enabled })` 不经过
approval，是受信宿主代码接口；面向会话的持久修改必须走 `workspace_plugins`。同一服务还提供
`plugins.isEnabled(plugin, sessionId|agent)`、`plugins.state(sessionId?)`、
`plugins.onChange(listener)`、`isPluginEnabled(...)`、`pluginEpoch(...)`、`observerEpoch(...)`、
`onPluginChange(listener)` 与 `pluginControls` 读数；`plugins.isEnabled` 与 `isPluginEnabled`
都走同一活根会话/工作区 gate，外部会话、子会话或伪造引用不会因传入字符串 id 而放行。公共
`pluginEpoch` 保持任意会话/工作区插件变更推进的兼容行为；注入观察者的代际只在该会话
`goal-observer` / `communication` / `question-handoff` 有效值真正改变时推进（`observerEpoch`），
无关插件开关、`defaults` 与被会话覆盖抵消的工作区变更不推进也不打断在途观察；管理监听器
仍能看到全部变化，drop 后按新有效值比较，卸载后旧引用拒绝。

**在途与停用生效。** 开关变化不会卸载插件，也不追溯改写已返回文本。`goal-observer` 在
`onPluginChange` 可用时立即复核在途观察：中止 run、推进 generation、清缓存、作废等待中的
提问；旧代结果与迟到 followup 不再作为有效结果，重新开启后新代恢复观察。`kaggle-tool-view`
在每次装配时重新判定，关闭后下一次装配恢复原展示；`kaggle-context` 已返回的渲染文本不追溯
改写。关闭开关不取消已经授予的权限或审批。

**挂载失败清理。** 已获准的当前宿主首次挂载内置插件时，`ready()` 失败只幂等回收本次加载的子插件、开关控制器与作用域服务，旧引用失效；不触碰其它会话、持久开关文件或全局观察者，也不承诺恢复全局。首次成功后的运行期临时观察者冲突仍可恢复。

**SDK 与部署边界。** 上下文入口的 SDK 边界见上文 `kaggleContext`；`observed.contextEntry.sdkAutoConsumes`
如实为 `false`。`pluginControls` 与 `workspace_plugins` 除隔离集成回归外，还由
`probe_kaggle_host.mjs --plugin-controls` 在隔离测试 profile 中经真实 DSH Loader 验证
`status` / `enable` / `disable` / `reset` / `undo`、三范围持久化、真实 `user-approval` 服务的
拒绝与 `allowed-once` 路径、身份拒绝、上下文/工具展示开关、卸载与跨进程重启；仍未在真实
部署 profile、真实交互式审批 UI、真实模型或真实通知上验收。文中配置与工具示例只说明接口，
不代表已部署或已加载。

## 真实离线探针验证

在仓库根运行（只需一条命令）：

```text
node tools/probe_kaggle_host.mjs --runtime-root <DSH根>
node tools/probe_kaggle_host.mjs --runtime-root <DSH根> --plugin-controls
```

探针默认在系统临时目录新建隔离 runDir（也可用 `--out` 指定，但会拒绝仓库、真实配置与
部署路径），调用 `tools/kaggle_host.py` 完成空工作区初始化与 `fragment.yml` 生成，再把片段
**按字节原样**装到全新隔离测试 profile，由真实 DSH SDK Loader 加载八组件与七工具，检查
作用域、卸载，并在另一进程重启后确认 workspace-host 消失。默认模式不启用 `pluginControls`、
不挂审批、只覆盖原七工具与兼容行为。

`--plugin-controls` 额外传入 `--plugin-controls` 与隔离 runDir 内的默认模板路径，在同一个
真实 DSH Loader 隔离 profile 中验证 `workspace_plugins` 管理工具、三范围切换与还原、真实
`user-approval` 服务配合确定性本地 answerer 的拒绝/`allowed-once` 路径、身份拒绝、上下文与
工具展示开关，并在另一进程重启后确认工作区覆盖保留、会话覆盖清空且原七工具 schema 不变。
两种模式都全程离线、不调用真实模型、不启动桌面、不读写真实 profile。

注意：测试里的卸载与重启验证只说明隔离测试 profile 上的加载/卸载行为，
**不等于真实回退**；真实回退仍走部署方既有授权与原配置备份。探针中的审批 answerer 是确定性
本地替身，不是真实交互式审批 UI；插件管理的隔离覆盖范围见上文，不等于真实宿主部署验收。
