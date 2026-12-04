<!--
GENERATED-BY: 独立复现会话（d346）报告的中性化复制（DSH agent，2026-12-04）
LAST-EDIT: 2026-12-04（复制为仓库文档：加五要素头、改互链文件名、修结论措辞；读数一字未改）
PURPOSE: 记录线上提交 171441a 的干净克隆复现读数，以及 repair 提交 e8f5566 的专项复验结果。
ORIGIN: <REPRO_ROOT> 下的 final-repro-report.md（原始日志含本机绝对路径，未入库）
CUMULATIVE-DELTA: 首版。只收 171441a 与 e8f5566 两段读数；两段不混算，不推断全量，不声称完整复现通过。
-->
# 线上版本干净复现报告（commit 171441a；§7 另含 repair `e8f5566` 专项）

> 只读复现记录，日期 2026-12-04。结构化同源：[repro-result-20261204.json](<repro-result-20261204.json>)。
> 路径用 `<CLONE>` / `<REPRO_ROOT>` / `<VENV>` / `<PYTHON>` 表示；不含会话 id、HMAC、凭据、机器清单与真实实验数据。
> 原始日志含本机绝对路径，只留本地 `<REPRO_ROOT>/final/`，本报告只写关键结果与失败清单。

## 0 结论

- **基础重建可复现**：全新目录克隆 → `init`（110 文件、空库）→ `layout-check` 全绿 → `doctor` 无错 → `demo` 完成 → Node 插件阶段 21/21。
- **全量未绿**：`selftest --plugins` 为 `272 OK` + `1603 项中 8 失败（0 error）、29 跳过`。
- **不声称完整复现通过**：8 项失败里 4 项是发布物内部一致性/精确语义缺陷、2 项时钟相关、2 项缺 `cryptography`（该依赖本轮网络不可用，缺口未消除）。
- **首次发现（`171441a`）、随后由 `e8f5566` 修复的完整性缺陷**：源码快照 110 文件的 manifest 校验，在克隆侧只有 **96/110** 成立，14 项为行尾归一差异（见 §5），已交 exporter 修。

## 1 来源与环境

| 项 | 值 |
|---|---|
| 远端 | `https://github.com/ExtremelyDarkSun/autoresearch.git` |
| commit | **171441ae259c575ba88cc069c04da36a3d96bdf7** `Publish portable host adapters and audited source snapshot`（与请求 hash 一致） |
| 克隆 | 新目录 `<CLONE>`，`Test-Path` 前置为 `False`；首克隆一次 `Connection was reset` 失败且无残留目录，重试一次成功；`status --short` 空 |
| 解释器 | `<PYTHON>` = 隔离 venv `<VENV>`，Python 3.12.14，**pytest 9.2.0**，**无 cryptography** |
| Node | PATH 上 `node v24.18.0`，未改 PATH、未另装 |
| 共享 Python | 未修改；未安装任何包到共享运行时 |
| 网络 | 仅 clone（一败一成）；pip 大轮子两次读超时后停手，不重试 |

## 2 命令与退出码

| # | 命令 | exit | 关键结果 |
|---|---|---|---|
| 1 | `research.py init --workspace <REPRO_ROOT>/final/ws` | 0 | files=**110**、bytes=**508,221**、links_rewritten=45、entry_bytes=12,739、required_bytes=66,566、状态库空、`external_actions=false` |
| 2 | `research.py layout-check --workspace …` | 0 | ok=true、errors=[]、documents=89、links=141、unresolved=[]、路由 15 / 读取 17 |
| 3 | `research.py doctor` | 0 | errors=[]、`plugins_bundled`=**8**、`evaluation.can_run`=false（默认态 3 条 blocking）、指令源 182,752 B / bundle 185,867 B |
| 4 | `research.py demo --output <REPRO_ROOT>/final/demo` | 0 | completed、offline_only=true、submit_calls=1、spent_units=7 |
| 5 | `research.py selftest --plugins`（job **pwsh-6601**） | **1** | 见 §3 |
| 6 | Node 独立阶段（job **pwsh-6602**） | **0** | 8 插件 / **21 文件 / 21 通过 / 0 失败** |

`init` 的 110 与 f41592b 那次相同，字节从 507,254 增至 508,221（+967，与 `research_core.md` 8018→8985 一致）。

## 3 全量 selftest（171441a）

| 段 | Ran | 用时 | 结果 |
|---|---|---|---|
| kernel runtime | 272 | 15.550 s | **OK** |
| repo tests | 1603 | 246.890 s | **FAILED**（failures=**8**（精确）, errors=0, skipped=**29**（未分类，按未知）） |

**口径**：8 是精确失败数，不是「至少 8」；29 项 skip **未逐项归类**，按未知处理，不与失败合并、也不当作通过。

日志：`<REPRO_ROOT>/final/selftest-plugins.log`，62,604 B，SHA256 `22DBF9C2D4E8C3AD7D20182074B1C48CE07F71A718A4625B4641CFC222CEC174`（按原字节计算，UTF-16 未转换）。

**统一入口未执行 Node 阶段**：`validation.py` 在 Python 段失败即 `return`。故 §2 第 6 行的 21/21 是**按同一发现规则单独执行**的读数，不等于 `selftest --plugins` 通过。

**Node 读数的精度**：21 个文件 returncode 全 0，但**不等于每个子测试都执行过**——`plan-author/index.test.mjs` 报 pass 27 / fail 0 / **skipped 1**（一个可选的真实 defineTool 测试被跳过）。跳过的子测试不计入通过。可复核方式：按 `validation.py` L25-29 规则对每个文件执行 `node <仓库相对路径>`（cwd=克隆根、stdin=DEVNULL、输出写文件、记 returncode）；21 个相对路径与各 exit 已在 JSON 的 `file_exit_list` 中列全，本机用的 runner 未入库、也不含仓库代码。

### 3.1 八项失败归类

| # | 组 | 项数 | 用例 | 读数 |
|---|---|---|---|---|
| A | 文档计数与新增测试不同步（发布侧缺陷） | 3 | `test_doc_counts.test_documented_total_equals_sum`、`…test_ran_numbers_in_docs_match_reality`（QUICKSTART / REPRODUCIBILITY 各一条） | 合计写 **1861** 实际 **1875**；文档写 `[272,1589]` 实际 `[272,1603]`（测试数 +14，文档未同步） |
| B | 生成器严格校验与旧测试语境冲突（发布侧缺陷） | 1 | `test_observer_deployment…test_fresh_machine_generates_both_plugins_with_notifications_off` | 生成器拒：`plan-author.projectRoot` 与 `deployment.workspace` 不是同一路径（`<tmp>/workspace` ≠ `<tmp>`）；测试名仍是三插件时期的 `both_plugins` |
| C | 零预算判据依赖时钟分辨率（发布物跨平台边界缺陷） | 2 | `test_bench…zero_budget_stops_immediately_but_still_writes_a_summary`、`test_unfix…zero_budget_stops_immediately_but_leaves_a_file` | 见 §4 |
| D | 缺 `cryptography` | 2 | `test_channels_cli.ListenTests.test_listen_defaults_…`、`…test_listen_refuses_…` | 明文 `ChannelUnavailable`：listen 无 AES 后端拒绝启动 |

间歇项（不计入上表）：前两轮在 f41592b 上出现过 1 次 `ERROR`——`test_wrong_path_is_404_and_never_ingested` → `ConnectionAbortedError [WinError 10053]`，**原因未确证**；本轮 171441a 未复现（errors=0），按「未确证、间歇」记录。

## 4 零预算项：读码 + 时钟证据

- 判据是**严格大于**：`tools/unfix.py` L419 `(time.monotonic() - t_start) > budget_seconds`、L421 打印「预算用尽」；`tools/bench.py` L188 同判断、L194 同款打印、**L297** `summary["stopped_early"] = bool(stopped)`。
- 本机时钟：`time.get_clock_info('monotonic')` → `GetTickCount64()`、`monotonic=True`、**resolution=0.015625 s（15.625 ms）**。
- 采样：**200,000 次连续两次 `monotonic()`，同值 200,000 次（ratio 1.0）**，无任何非零间隔。
- 直接验判据：`budget=0` 且严格 `>0` 的判定，10,000 次尝试**触发 0 次**。
- 结论强度：`bench` 的 `stopped_early=False` 与 `unfix` 的「未见预算用尽」**与"零预算要求 elapsed 严格 >0、而本机 15.6 ms 内两次读数恒等"一致**；这是**发布物自身的跨平台边界缺陷**（严格大于 + 低分辨率时钟），不写成「环境损坏」；细粒度时钟平台可能不复现，但「不复现」不等于它没问题。
- 第二段：日志显示预算闸未拦住后，才落进 worktree 创建并报 `fatal: invalid reference: <sha>^`（root commit 无父）。「若闸拦住就不会爆」**未单独验证**（需改代码或夹具，本轮不做）。
- **不修它**：避免变更已发布并被测试的 commit。

## 5 快照核对（`kernel/adapters/dsh-source`，仅该范围）

- 结构：**9 组件**（communication / framework-repair / goal-observer / plan-author / self-repair / status-review / tool-catalog / topic-admission / work-round）+ `MANIFEST.json` + `README.md`；`status=source-only`、`deployable=false`、`portable=false`。
- 清单：**110 文件全部 included**，无 not_included、无缺失。
- **哈希：96/110 相符，14 项不符**。
- **成因已判定（不是内容被改）**：不符的 14 项全是 `.md`/`.mjs`，其 `manifest_bytes` 比实际大正好等于行数；把这 14 个文件做 LF→CRLF 归一后，**14/14 的 sha256 与 manifest 完全相等**（`crlf_count=0` ⇒ 检出为纯 LF）。机制：`.gitattributes` L1-L7 强制 `eol=lf`，而 manifest 在 Windows CRLF 工作树上算的。**代码层成因（主侧已读码确认）**：旧 exporter 用 `text.encode(...)` 直接算 hash，没有按行尾归一；新 exporter 改为写磁盘前统一 LF、并支持读入 CRLF 源，于是 `export_sha256` 现在等于**磁盘 LF 真实字节**的 hash —— 是「先归一、再按归一后真实字节算」，不是「只对归一视图算 hash」。
- 受影响文件（14）：`dsh-goal-observer/{README.md, continuable-observer.mjs, continuable-observer.test.mjs, continuable-pool.test.mjs, continuable.mjs}`、`dsh-status-review/{README.md, binding.mjs, binding.test.mjs, core.mjs, core.test.mjs, index.mjs, index.test.mjs, install.mjs}`、`dsh-work-round/README.md`。
- **影响**：发布物里"逐文件 sha256 可核"在 171441a 上只有 **96/110** 成立；干净克隆无法复算其余 14 项，除非自建 CRLF。判定为 exporter 计算口径缺陷，已交修复（按仓库行尾归一后再算），**首次读数保留不覆盖**。
- 隐私扫描（仅快照）：`PRIVATE` 命中 **0**、`SECRET_PATTERNS` 命中 **0**、飞书 ID（`oc_/ou_/on_/om_`+32hex）**0**、裸 UUID 文件 **0**（源码夹具 UUID 亦 0）。不声称穷尽式隐私识别。

## 6 产品边界（本次同步到底是什么）

- 发布的是 **3 个便携 Host 插件源码**（framework-repair / plan-author / question-handoff）+ **9 组件 110 文件源码快照** + 文档与测试。
- **"把本地更新上去" ≠ 本机全部行为可在新机安装复现**：快照已剔除 `releases/`、`archive/`、`verification/`、`temp/` 与部署产物，`deployable=false`/`portable=false`，参数化占位未还原。
- 完整自动化依赖**仍未齐**：`cryptography` 未装、真实宿主/通道/云机/平台均未接；本机运行中的宿主插件与仓库快照并非同一运行实例。
- 因此本报告只支持「基础重建可复现 + Node 插件阶段 21/21」，**不支持**"完整复现通过"或"已可安装全部本机行为"。

## 7 repair 版本（e8f5566）专项复验

新目录 `<REPAIR_CLONE>` 克隆 **`e8f5566b515b17f09806cadb2bfdafd97ab4bdad`** `Fix portable export integrity and release consistency`（与请求 hash 一致；clone 前 `Test-Path` 为 `False`）。

| 项 | 结果 |
|---|---|
| A/B + exporter 三 suite | `tests.test_doc_counts`(2) + `tests.test_observer_deployment`(9) + `tests.test_dsh_source_export`(15) = **26 项，`Ran 26 tests in 2.159s` → `OK`，returncode = 0** |
| 可直接复核命令 | `python -X utf8 -B -m unittest tests.test_doc_counts tests.test_observer_deployment tests.test_dsh_source_export -v`（cwd = `<REPAIR_CLONE>` 克隆根）。本机另外用了一个未入库的临时 wrapper 把 stdio 落文件取真 exit，**复核不需要它** |
| 真 exit 采集方式 | 文件 stdio + `subprocess.returncode`，不经 PowerShell 合并重定向 |
| 快照哈希 | **110/110 逐字节相符**，mismatch **0**、missing **0**（171441a 为 96/14） |
| 快照 id | README 写 `d0c0ebe58b63cb5c7ab96f33bd2c46108a90acbd72915c0235c09a1d8a41ace8`，与主给的一致；README 的「组件 9 / 白名单 110 / 导出 110 / 阻断 0 / 缺失 0」与实测相符 |
| 隐私扫描（仅快照） | PRIVATE 0、SECRET 0、飞书 ID 0、裸 UUID 0、夹具 UUID 0 |
| 工作树 | **初始 clean、末态 clean**（clone 后与专项跑完后各一次 `git status --short`，两次均空；`temp/` 忽略可保留） |
| Node | **未重跑**（3 个便携插件实现未在本 commit 变更） |
| 全量 selftest | **未重跑**；已知剩项仍为 0 预算时钟 2 项 + 缺 `cryptography` 2 项（不修） |
| 推断边界 | 本段**只声明专项通过**，不推断全量结果，不声称「剩 4 项必绿」，不给出 repair commit 上的 fail/skip 数 |

A/B 修复内容确认：A 的旧失败对应新用例已通过——`test_doc_counts` 现只有 `test_current_discovery_line_matches_reality` 与 `test_documented_total_equals_sum` 两条，均 ok（旧用例在新版本被前者取代，承担「文档数字与实际一致」这层校验）；B 只把旧测试夹具的 `projectRoot` 与新 `workspace` 对齐，**生成器的严格校验没有被放宽**（其余 8 项 `observer_deployment` 用例照旧通过）。

**171441a 的 96/110 与 1603/8 fail 读数原样保留在上文 §3、§5，不被本节覆盖，两个 commit 不混算。**
