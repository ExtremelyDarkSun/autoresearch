<!--
GENERATED-BY: DSH agent
LAST-EDIT: 2026-12-04
PURPOSE: 本轮对用户的主交付说明：区分通用框架复现、宿主源码迁移与生产行为验收。
ORIGIN: 已发布 core 与本地宿主实现的逐项核对。
CUMULATIVE-DELTA: 2026-12-04f 收尾：末段「干净克隆复验」引独立复现结果（`REPRO_RESULT_20261204.md` / `repro-result-20261204.json`，专项 26 项 rc0、快照 110/110）；行尾修复改为历史时态。2026-12-04e 快照定稿：新 snapshot_id d0c0ebe…ace8、独立隐私复审通过、exporter 15 项测试；98 条 source-only 断链与「不全仓绿」如实保留。2026-12-04c 追加第二轮实测（只补 pytest 9.2.0 后的 4/1/29，crypto 3 项缺口与 zero-budget 2 项未确证）。2026-12-04b 交付范围改为已落地事实（8 插件、新 3 默认关闭、按文件拆分测试、快照 110/5169）；未验收项仍留白。
-->
# 2026-12-04 宿主能力同步

本轮从已发布的通用框架继续迁移宿主能力。保留现有 `research.py`、领域配置和安全执行主链。源项目的比赛数据、模型、凭据、机器清单、历史授权和运行状态不发布。

## 交付范围

- **正式源码插件 8 个**，全部在 `kernel/hosts/dsh/plugins/`：
  旧 5 个（`agent-instruction-filter`、`dsh-doc-gap`、`autodl-events`、`goal-observer`、`goal-observer-ui`）
  + 新 3 个（`plan-author`、`framework-repair`、`question-handoff`）。
- **新 3 个出厂默认关闭**：`plan-author` 与 `framework-repair` 只认布尔 `enabled: true`；
  `question-handoff` 的提问桥只有 `enabled: true` **且** `projects` 非空时才注册（空列表按 fail closed，
  不解释成「不限项目」）。生成器只提供关闭模板与 `repairSandboxMode: 'workspace-write'`，要扩大权限须部署方另行核定；
  本轮生成器对 `question-handoff` 的 `enabled: true` 一律拒绝，只输出关闭模板。
- **离线测试按文件拆分记录**，不合并成一轮：`framework-repair` 的 core 34 / plugin 15 / integration 10 在
  2026-12-04T13:10:38Z 一轮 70 项全绿；之后补的生成器接口套件（CLI）扩到 13 条并**单独重跑 13 通过**——
  两次不是同一次运行，所以不写成「72 项一轮统一通过」。
  `question-handoff` 桥自检 48 项通过（27 项 core + 12 项 plugin 接线 + 9 项生成器接线），来自桥交付批次记录，
  本批未重跑。`plan-author` 已冻结：**73 项、72 通过、0 失败、1 跳过**（跳过项是可选的「真实 `defineTool` 对照」）；
  其工具与 SDK 用替身、不依赖本机 profile；源码 17 个文件的隐私扫描 `errors[]`。
  这些都只是离线证据，⛔ 不等于宿主已加载或真实子会话已跑通。
- **宿主源码快照**：按白名单导出 9 个组件、110 个文件；
  `whitelisted 110 / included 110 / blocked 0 / missing 0 / excluded_files 5169`（实读
  [`MANIFEST.json`](../kernel/adapters/dsh-source/MANIFEST.json) 的 `summary`），
  `snapshot_id` = `d0c0ebe58b63cb5c7ab96f33bd2c46108a90acbd72915c0235c09a1d8a41ace8`；生成字节的 hash 由工具复核一致。
  `complete: true` **只**表示白名单范围内已齐，不表示可移植或可部署：`portable: false`、`deployable: false`，
  依赖仍未决；源码快照不能当作已安装插件。
  - **行尾口径修复（本轮）**：`171441a` 首轮在**新 clone** 上核 hash 时是 **96/110 相符、14 处不符**，
    原因是 `.gitattributes` 检出时把行尾归一成 LF，而导出按源文件 CRLF 字节算 hash。修复为：导出 payload **统一 LF**，
    `source_sha256` 保留**源文件真实字节**（可能 CRLF），`export_sha256` 与**写入磁盘的 LF 字节**一致，
    避免 clone 归一后 hash 漂移；旧 `02dae700…` 随之作废。**修复提交发布时只在本地核过；后续干净 clone 的复验见本文末「干净克隆复验」。**
  - **隐私复审（已通过）**：本轮独立复审发现旧快照含**裸 UUID（缺 `session-` 前缀）**与 **`om_` 飞书 message 回执**，
    现有 `PRIVATE` 模式没覆盖这两类；已做**工具级修复并重生成**。对新的 112 个文件复扫
    `find_secrets` / `PRIVATE` / 裸 UUID / `om_` 真值**均 0 命中**，4 项原阻断已清。**没有凭据泄漏。**
  - **链接检查仍不绿**：快照里有 **98 条 source-only 断链**（源 `README` / `DESIGN` 指向原树 `docs/`、`archive/`、`temp/`，
    按白名单未导出）。这不是秘密命中，也不作为代码可用证明；`inspect` 不通过 ⇒ ⛔ 不能宣称「全仓静态检查通过」。
    重建完整原树仍是未决依赖。仓库静态检查当前共 **158** 条错误 = **60 条历史旧项 + 98 条本快照断链**；
    除上述源码快照断链外，本轮其余新增/修改路径 **0 条**。
  - **exporter 工具本身**：本轮 **15 项测试通过**（含行尾口径用例）；复现参数为
    `--dest <新的空目录> --apply --convert-channel-id --strict`，生成物 hash 由工具复核。
- **本机专有服务**：需要宿主版本、权威专题绑定和压缩引擎配套接口。缺少接口时明确拒绝或保持关闭，不生成成功回执。

## 首次干净克隆结果

从 GitHub 克隆 `f41592b`，使用 Python 3.12.14，没有复用发布工作区的数据库、profile 或测试缓存。

| 检查 | 实际结果 |
|---|---|
| doctor | 退出 0，配置无结构错误；初始评测仍按预期被阻断 |
| 离线 demo | 退出 0，模拟工作流完成；不是一次真实平台提交 |
| init | 退出 0，生成 110 个工作区文件，初始状态库为空 |
| layout-check | 退出 0，89 份文档、141 条链接，无未解析链接 |
| selftest --plugins | 退出 1；运行时 272 项通过，主测试 1589 项中 22 失败、2 报错、29 跳过；尚未进入 Node 插件阶段 |

已确认 21 项与缺少 pytest 有关，2 项与缺少 cryptography 有关。另 1 项为 Windows 本地连接中断，原因未确证。首次失败不覆盖、不改写为环境全绿；隔离测试环境补齐依赖后的结果单独记录。

### 第二轮实测（在仓库外隔离 venv 只补 `pytest 9.2.0` 后重跑同一入口）

| 段 | Ran | 用时 | 结果 |
|---|---|---|---|
| 事务运行时 | 272 | 27.748 s | OK |
| 仓库 unittest | 1589 | 287.981 s | **failures=4, errors=1, skipped=29** |

- 原先 21 项 pytest 相关红**全部消失**，佐证首轮归因；剩余 5 项分两类，**本轮没有改测试或源码**。
- **3 项 `test_channels_cli` 仍缺 `cryptography`**：该 4.0 MB 轮子两次下载 `ReadTimeoutError`（同一文件、同一主机），
  按「不盲重试网络」停手；本机 pip 缓存与离线轮子目录都没有 Windows 版，**缺口如实保留**。
- **2 项 zero-budget 用例原因未确证**，本轮不作结论。
- `skipped=29` 两轮相同；与历史节的 11 项跳过**不是同一口径**，未逐项归类、不互相折算。
- ⛔ **不要读成「依赖补齐 ⇒ 全绿」**：补齐 `pytest` 只消掉了 21 项相关红，仍有 4 失败 + 1 报错 + 29 跳过；
  两个依赖包（`pytest` 与 `cryptography`）的保守范围与安装口径见
  [验收记录](<VERIFICATION.md>) 与 [`requirements-dev.txt`](../requirements-dev.txt)。
- 该二轮读数是 **`f41592b` 这次旧 clone 的基线**，**新发布 commit 的复现待后续记录**；两轮原始日志留存于复现侧，
  本仓库不复写私有日志。

### 发布工作区独立阶段（Node 插件测试）

- 按 `kernel/autoresearch/validation.py` 的同一发现规则，**独立**跑仓库交付的宿主插件测试：**8 个插件目录、21 个文件，逐文件 exit 0**。
- `prepare_new_machine` 的 unittest：**5 项 OK**。
- exporter **最终 14 项 OK**，其中包含裸 UUID 与消息回执脱敏的反例。
- ⚠️ 有 **2 条最外层 pwsh 记录退出码为 1**，原因是 stderr 抛 `RemoteException`。这是采集层表现，
  **必须保留这处差异**：不能压平成 0，也不能据此说该阶段「全绿」；逐文件结果与最外层记录要分开看。
- ⛔ 统一入口 `research.py selftest --plugins` 本轮**没有通过**；上面的独立阶段结果**不能拼接**成「统一自检通过」。
- 原始证据（`node-stage-published.json` 与对应日志）留在复现侧临时目录，本仓库不复制私有日志。

## 验收边界

离线测试只说明给定夹具中的行为。配置生成、安装、加载、真实会话采用和真实消息送达分别验收。

提问转交需要支持 `questionHandoffApi=1` 的原观察者。已有旧观察者不能因新增桥源码而自动获得该能力。持续作者需要宿主真实独立子会话接口，不能以读取旧文本冒充续接。

本轮不调用外部模型、不启动云机、不运行真实研究评测，也不做平台提交。

### 干净克隆复验（`e8f5566`，独立执行）

- 在**新的干净 clone**（`e8f5566`）上用独立解释器复验：受影响专项 **26 项全部 `rc=0`（`Ran 26 tests in 2.159s`）**。
- 快照：**110/110 个文件 sha 相符**，`missing=0`、`mismatch=0`；隐私扫描**全 0 命中**；`snapshot_id` 与 manifest 一致；
  `initial`/`final` 状态均 clean。
- ⛔ 这只覆盖**受影响专项 + 快照完整性**，⛔ 不是全量自检通过；Python 侧 `skip=29` **未分类**（原因未知，不折算成通过），
  Node 侧 21 个测试文件逐文件 `exit 0`，其中含 **1 个可选测试 skip**。
- 首次干净克隆那次基线仍有**精确 8 项失败**（读数与逐项归类见[复现结果](<REPRO_RESULT_20261204.md>)），
  本轮修复不重跑、不掩盖该读数。
