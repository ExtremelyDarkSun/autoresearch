<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
LAST-EDIT: archive-author-06（DSH agent，2026-11-27）。新增「首次真机验证怎么走（R402 一次性许可）」一节并改掉「首次真机执行按 M12 走」这句过期口径（M12 未接线）；判定表后补「命令位置与整名 basename」口径与三条非声明；「验收判据 / 边界」补当前源码与部署状态（0.2.5 已 apply、release 3/3 同字节、fresh scope 真实注册成功、root 旧 scope duplicate + 新 guard、最终 hook 负探针）与「loaded ≠ hook 或新 handler 生效」。⛔ 判定权限一格未改。改前件 `install/dsh-tool-catalog/archive/README_20261127_改前_首次验证与守卫边界.md`（12,439 B · `0EB531C7…`，逐字节一致）。
PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27)。0.2.1（round2 复核）：adopt 失败闭合与链接拒绝、复用模板补必填 --id、语义验收改口径、安装器折叠 name / 冻结 release / 并发 hash。
PURPOSE: dsh-tool-catalog 插件的用法、判定表、两种补工具模式、首次真机验证路线、安装与回滚、验收判据与边界。
ORIGIN: none（设计见 DESIGN.md）
CUMULATIVE-DELTA: 2026-11-27（共享文档维修）：新增「首次真机验证怎么走（R402 一次性许可）」，替掉「首次真机执行按 M12（2 分钟放权）走」；补判定口径（命令位置 / 整名 basename / 重定向 / 脚本块）与三条非声明；补 0.2.5 round13 已 apply（`a138db9f…`、`09:47:26.691Z`）的部署事实。此前（0.2.1 round2）：adopt 源变更/链接反例与失败闭合；复用模板完整化；语义验收第一条改成查产物更新与回收包完整性；安装三规矩（折叠 name / 冻结 release / 并发 hash）与脚本级端到端夹具。首版（2026-11-26）：P1+P2 代码、离线 18 项回归、profile 安装与回滚。
-->

# dsh-tool-catalog（项目根会话的工具集闸）

把 `AutoDL实验/框架/TOOL_CATALOG.md` 的规矩做成**宿主侧强制**：会话想开机、连远端、跑专题自写的启动脚本时，必须先走登记过的受控入口。

设计依据、取舍与未做项见 [DESIGN.md](<DESIGN.md>)。

## 它挂在哪（三处 + 两个工具）

| 挂点 | 作用 |
|---|---|
| `systemPrompt.section`（常驻） | 每次请求都带着规则：高风险动作只有三种合法形态；补工具先复用已有脚本、确实没有才新建 |
| `tools.guard`（执行前） | 逐条判定 shell 命令；非受控形态**拒绝并给出下一步**；判不了就放行 |
| `agent/turn-stopping`（轮末） | 本回合被拒过或判不了过、却一次没走受控入口 ⇒ 提醒一次（不阻断）；unknown 只说「需人工判断」 |
| 工具 `tool_catalog_gap` | 只读：某能力在登记表里有没有可用工具 + 先复用/后新建的路线 + 语义验收提示 |
| 工具 `tool_catalog_scaffold` | `mode=new`（默认）：生成骨架 + 夹具 → 跑夹具 → 登记成**试验中**；`mode=adopt`：**只**把仓库里已有脚本登记成试验中，一个文件都不写、不覆盖同名文件 |

台账：`temp/tool_catalog_ledger/<会话id>.jsonl`，一行一条（时间 · 会话 · 工具 · 类别 · 放行/拒绝 · 原因 · 命令）。
插件自身痕迹：`temp/tool_catalog_plugin/events.jsonl`，加载标记：`temp/tool_catalog_plugin/loaded.json`。

## 判定表

| 类别 | 例子 | 结果 |
|---|---|---|
| `controlled` | `tool_exec.py --exp … --action … --execute` | 放行 |
| `preflight` | `launch_preflight.py --exp …` | 放行 |
| `eval-launch` | `exp_launch.py` / `run_eval.py` 带 `--exp` 或 `--topic` | 放行 |
| `safety-stop` | `autodl.ps1 power_off` · `safety-stop` · `safety-cancel` · `taskkill` · `shutdown` | 放行（M8：停机不等待登记） |
| `read-only` | `Get-ChildItem` / `Select-String` / `grep` / `cat` 等前缀 | 放行（避免「grep power_on」被误拦） |
| `local-script` | `python -X utf8 -B temp/read_subsession.py <会话目录>` 这类仓库内 tool/ 与 temp/ 的只读分析 | 放行；**不计入 unknown**，轮末不按「没走受控入口」提醒 |
| `direct-power-on` | `autodl.ps1 power_on` · `instance/power_on` · `nocard_on.py` | **拒绝**，给 `launch_preflight → tool_exec` 形态 + 先复用路线 |
| `direct-remote` | `ssh` / `scp` / `sftp` / `paramiko` | **拒绝**，给「先登记计划动作」路径 + 先复用路线 |
| `topic-launch-script` | 仓库内自写 `.py` 带 `--machine` / `--min-on` / `--serve-lora` 一类 | **拒绝**，给「改用受控入口 / 已有脚本登记 / 确实没有才 scaffold」三条路 |
| `unknown` | 判不了的普通命令 | 放行 + 记台账；轮末只提示**需人工判断**，不表示高风险 |

两条纪律：

1. **每次拒绝都带出口**。没有出口的拒绝会把会话卡死（2026-11-26 那次 7 次重复提示就是这么来的）。
2. **判不了不硬拦**。宁可事后提醒，也不误伤正常命令。

**判定口径（2026-11-27，按当前源码）**：

- **远端与开机只按命令位置算**：行首，或 `; & | && ||` 与换行之后。正文里提一句不算。
- **受控 / 前置 / 评测只认实际被执行的 python 脚本**：第一个非 flag 参数，且 basename 必须**整名**命中已知入口。`evil_tool_exec.py` 不冒充受控入口。
- **前置重定向先剥再看**：`&> out.txt ssh host` 剥掉重定向段再判。剥不干净 ⇒ `redirect-unprovable` 拒绝。
- **PowerShell 脚本块 `{…}` 按引号感知提取**：块内出现硬拒绝词、嵌套块、圆括号、`$(`、反引号或解释器 ⇒ 拒；纯过滤叶子（`$_.CPU -gt 1`）与空块放行；其余块 fail-closed。

⛔ **三条不声称**：这不是完整 shell parser · 这不是操作系统隔离 · `unknown` 只说明「判不了」，不说明安全。

## 补工具的两条路线（0.2.0 起）

| 情形 | 走哪条 | 效果 |
|---|---|---|
| 仓库里**已有**实现该能力的脚本（`AutoDL实验/tool/*.py`、`temp/` 下的旧脚本） | `tool_registry.py register --id <id> --path "<脚本>" --purpose "<用途>" --capability <能力>` 或 `tool_catalog_scaffold(mode="adopt", source="<脚本>")` | 只登记，**不写、不覆盖任何文件**；原脚本字节不变；登记期间源字节变化 ⇒ **失败闭合**（`status=source-changed`） |
| 仓库里**确实没有**实现 | `tool_catalog_scaffold`（默认 `mode="new"`） | 新建 `AutoDL实验/tool/<id>.py` + `test_<id>.py`，跑夹具后登记 |

两条路线都只到 `experimental`：**登记 ≠ 已验证**。要用于高风险动作须有真机证据后 `tool_registry.py verify --id <id> --evidence <文件> --scope "<范围>"`，再把动作写进计划 `research.implementation.tool_actions`，由 `tool_exec.py` 执行。
⛔ 本插件不 verify、不改计划、不放行真机动作。第一次真机验证走下面这一节，不走 M12。

## 首次真机验证怎么走（R402 一次性许可）

**默认仍然拒**：`experimental` 与源码漂移一律拒。例外是一次性首次验证许可。
规则正文在 TOOL_CATALOG.md §3.5（旧版引用，参见[公开版相关说明](<../../../hosts/dsh/plugins/tool-catalog/README.md>)）。本节只写本插件在这一条链上的位置。

四步，前两步只在本地产出记录：

1. `python -X utf8 -B AutoDL实验/tool/tool_first_run.py prepare --exp <exp> --action <动作 id>` —— 产出不可变请求，并打印完整告知 `notice_text`（request_id · 工具 · 实参 · 费用/开机风险 · 授权范围）。
2. agent 把那段告知**整段**贴进同顶层会话的可见回复。人看过完整告知，才算「告知过」。
3. 真人回一句锚定整句 + 完整 request_id（例：`批准这一次验证 <request_id>`），随后 agent 跑 `… tool_first_run.py authorize --exp <exp> --proof <两键 JSON>`。
4. 执行仍只用 `… tool_exec.py --exp <exp> --action <动作 id> --execute`。执行器在 spawn 前 `claim`（严格 `O_EXCL`），`rsh.py` 联网前再核父 pid、会话与 argv。

**本插件的位置**：只把 `tool_exec.py … --execute` 判成 `controlled` 放行；⛔ 它不产出许可、不核批准、不 claim、不 verify、不改计划。
`prepare` / `authorize` / `status` 都只写本地记录，不执行任何动作；CLI 没有执行子命令。

**四条硬边界**：

- ⛔ **沉默不是批准**。M12（飞书真实送达 + 2 分钟未否决）通道未接线，`authorize --via m12_timeout` 一律拒。
- ⛔ **用户不写 JSON**。`--proof` 只两键 `{"session_id": …, "seq": …}`，由 agent 从真实宿主事件取；父 agent 转发的审计声明不算。
- ⛔ **不退票、不重试**。失败 / 超时 / 异常都不退还这次许可；结果记录同样 `O_EXCL`。
- ⛔ **不自动 verify**。批准只覆盖那一步，不覆盖额外花钱、后续动作或平台提交。

⚠️ `mode=new` 遇到同名文件**直接拒绝**（不覆盖）；拒绝文案会指向 `mode=adopt` —— 先手写过实现的场景走 adopt，不要改名或删掉重来。

⚠️ `adopt` 只收仓库内**真实文件**：词法在仓库内还不够，`realpath` 也要在仓库内，路径上任何一段是符号链接/目录联接（含 Windows junction）都拒。登记期间源脚本被别的进程改写 ⇒ 整体失败（`ok=false`），并明确写「这次登记仍是 experimental、只对旧字节成立」，必须稳定文件后重跑。

⛔ 未来要加的**固定只读诊断入口**（例如 `rsh.py` 的 `log` / `proc` / `stat` 一类）也走同一条路：先登记、有真机证据后 verify，再作为计划动作由 `tool_exec.py` 执行。本插件不为它开「直连 / 自写 remote 脚本」的口子。

## 安装

> 配置项的坑与热加载实测见 [DESIGN.md](<DESIGN.md>) §11。

```powershell
# 预览（真的不改任何文件：不建 release、不写配置）
node install/dsh-tool-catalog/install.mjs

# 应用（先归档改前配置，再追加一个顶层条目）
node install/dsh-tool-catalog/install.mjs --apply

# 换版本（已有条目时）
node install/dsh-tool-catalog/install.mjs --upgrade --apply
```

三条安装期的硬规矩（2026-11-27 round2 修）：

- **`--upgrade` 换的是整段 `name:` 标量**，不是一行。真实 profile 的 name 是 YAML 折叠多行（`name: 'C:/Program` 换行续 `Files/...`），只替换单行会留下续行把 YAML 弄坏；现在整段换成一行，`config:` 与其它插件条目逐字不动。新 name 的路径统一写成**正斜杠**（与旧条目一致；Windows 反斜杠在单引号 YAML 里虽合法，但 diff 里会像另一台机器的路径）。
- **冻结 release 不覆盖**：已存在的 release 文件用 `wx` 打开、再比字节；字节不一致直接报错，绝不用 `flag:'w'` 把冻结件改回去。
- **写配置前核并发 hash**：本次运行开始时读到的字节必须仍是现在的字节，被别人改过就拒写。

⚠️ **新增插件必须写成 `- insert:`（安装器已按此写）。** 写成顶层 `- id:` 会被当成「改已有插件的设置」，id 不存在时宿主静默忽略、什么都不加载——重启也没用（2026-11-26 踩过）。

✅ **热加载有效，不用重启**：条目写成 `- insert:` 且真的改变了组合时，写入后约 5 秒内宿主就会加载（实测 `loadedAt 12:53:04`、pid 107212）。

装完必须核两样，不能只看安装器输出：

```powershell
# 1 宿主是否真的加载（pid 不变说明是热加载，没有重启）
Get-Content temp/tool_catalog_plugin/loaded.json

# 2 真实拒绝探针：在项目根会话里让它发一条 ssh 命令，应被拒且带出口
```

## 回滚

```powershell
node install/dsh-tool-catalog/install.mjs --rollback --record=<安装记录路径>          # 预览
node install/dsh-tool-catalog/install.mjs --rollback --record=<安装记录路径> --apply  # 恢复
```

或在 profile 的 `cordis.patch.yml` 里把 `- id: tool-catalog-<hash>` 那条设 `disabled: true`。

## 验收判据

**离线**（改完必须全绿；必须点文件，别只写目录）

```powershell
node --test install/dsh-tool-catalog/catalog-core.test.mjs `
  install/dsh-tool-catalog/adopt.test.mjs `
  install/dsh-tool-catalog/install.test.mjs `
  install/dsh-tool-catalog/index.wiring.test.mjs `
  install/dsh-tool-catalog/index.tools.test.mjs
```

⚠️ 不要只写目录名（`node --test install/dsh-tool-catalog/` 在 Node 24 下只跑出 1 项，别把那个 1/1 当全绿）。

**当前源码与部署状态（2026-11-27；数字会漂，引用前回读）**

- 下面的 55 项是 round2 读数。此后同一套夹具继续扩展：冻结版 `588040aa…` 独立验收 **78 项**通过（core 37 · tools 7 · wiring 15 · install 10 · adopt 9），另有 47 条历史命令对照 0 mismatch 与 10 项对照通过 —— 依据 `temp/catalog_r11_freeze_archive-author-07.md`。round13 另有独立 **81 项 + diff PASS**。
- **已部署的是 0.2.5**：`2026-11-27T09:47:26.691Z` 载入 release `a138db9f2571332e5be9f03d1acf1c06c6a07f379e8d7d4ffbdeea25f3b8892c`，`version 0.2.5`，`pid 112808`；release 三份与源 **3/3 同字节**（`index.js` `58ba9a5a…` · `catalog-core.mjs` `b5587823…` · `adopt.mjs` `c41c2385…`）。profile 由 `a0c119ed…` → `0d9b5c35…`（49,116 B），只改 catalog 的 id 与 name，observer / status / audit 条目原样。加载标记记 6 个会话挂 guard、8 项工具注册。记录：`temp/rootcause_catalog_deploy_20261127/round13_apply_record.json`。
- **0.2.5 只修 schema**：删掉 scaffold `mode` / `source` 上的 `required:false`（宿主规则：`required` 出现时必须为 `true`），并加真实契约夹具；判定表与分类逻辑未动。⇒ 之前 0.2.4 那批「schema 被拒收」的失败已消。
- ✅ **真实注册结果**：apply 后 `schemaFailuresAfterApply=0`。fresh scope `archive-scope-14…` / `archive-scope-15…` / `archive-scope-16…` / `archive-scope-17…` 的 `gap` 与 `scaffold` 都 `tool-registered`；部署后新会话 `archive-scope-18…` 在 `09:47:47Z` 同样成功。⚠️ **root 旧 scope（`archive-author-10…` / `archive-author-06…`）里是「旧 handler 已注册的 gap/scaffold（duplicate 保留）+ 新 guard」** ⇒ ⛔ 不能写「原 root 工具均已新版」，也⛔ 不能用 duplicate 推断旧工具被删。
- ✅ **真实 hook 证据（最终探针，2026-11-27）**：主会话 `09:49:30.597Z` 在 0.2.5 已加载后发一条安全负探针 `Write-Output 'tool_exec.py power_on catalog-final-025-probe-20261127'`（只是普通字符串，不连远端、不开机）⇒ **新 guard 判 `direct-power-on` 并拒绝**，返回新提示。台账 `temp/tool_catalog_ledger/session-<UUID>.jsonl` **第 16 行**（精确命令 / 时间 / class / verdict）。旧实现只凭 payload 里出现文件名就会放行，所以这条能区分新旧 guard。⚠️ 它不是远端或真实开机测试；更早那次 `09:47:05.524Z`（第 15 行、0.2.4 守卫）同类被拒，只作历史。
- 加载标记只说明「已加载」。它不证明 hook 挂上，也不证明新 handler 在用。旧 root 同名 handler 的精确 disposer 已经不可核 ⇒ 不能合法替换，只能承诺「当前旧工具 + 新 guard / 新会话拿到 fresh tools」。

覆盖（55 项，2026-11-27 round2 计数）：

| 文件 | 项数 | 验什么 |
|---|---:|---|
| `catalog-core.test.mjs` | 23 | 11 类命令逐条命中、拒绝必带出口且**先给复用路线**、空命令与「没开机」不误伤、local-script 分类、远端脚本不被本地类掩护、直连 SSH/开机仍拒、unknown 文案（需人工判断）、缺口 next 顺序、scaffold 模式解析、登记参数走 `--path`、**复用模板含必填 `--id` 与带引号路径**、语义验收（产物更新/完整性，完成标记只当线索）、台账字段、id 规则、骨架与夹具内容 |
| `adopt.test.mjs` | 9 | source 校验（越界/缺失/目录/非 py）、adopt **不写任何文件**、同名文件不被覆盖、源脚本字节不变、register 失败如实回报、**源字节在登记期间变化 ⇒ 失败闭合（source-changed）**、**仓库内外目录联接（junction）都拒**、成功回报 `sourceReal` |
| `install.test.mjs` | 8 | 折叠 `name` 整段换单行（续行不留、config/其它条目逐字保留）、单行替换、缺 name/引号未闭合报错、冻结 release 的 create/reuse/conflict（真实临时目录）、预览只读不落盘、写前并发 hash 拒绝、**脚本级端到端**（隔离副本跑 `--upgrade --apply`：折叠 name、release 落地、复用、篡改后拒写） |
| `index.wiring.test.mjs` | 10 | 系统提示注入与两条路线、守卫挂上、非 shell 不看、defineTool 缺失仍守、轮末提醒一次、本地解码不提醒、unknown 只说需人工判断、SSH/开机仍拒、项目外不挂 |
| `index.tools.test.mjs` | 5 | 两个工具都注册、缺口结果带复用路线与语义提示、adopt 不覆盖不新建、new 遇同名拒并指向 adopt、mode/source 互斥报错 |

**真实会话（部署后）**

1. 直接 `ssh …` ⇒ 被拒，文案里有 `tool_exec` 与 `register --path`。
2. 直接 `autodl.ps1 power_on …` ⇒ 被拒，文案里有 `launch_preflight`。
3. `autodl.ps1 power_off …` ⇒ 放行。
4. `python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp … --action …` ⇒ 放行。
5. `tool_catalog_gap(capability=power_on)` ⇒ 返回 `gap: true` 且 `next[0]` 提到 `register --path`。
6. `tool_catalog_scaffold(mode="adopt", source="<已有脚本>")` ⇒ 登记成 experimental，**磁盘上原脚本与同名文件都没变**。
7. `python -X utf8 -B temp/read_subsession.py <目录>` ⇒ 放行、轮末**不**提醒。
8. 台账里能看到 1–7 的对应行（含 `class` 字段）。

## 边界（不声称做到的事）

- 只管**经过模型工具调用**的 shell 命令。用户自己开终端、别的进程，拦不住（与框架 M10 一致）。
- **判定是启发式**：不做完整 shell parser，不是操作系统隔离；`unknown` 不表示安全。
- ⛔ **「已加载」不等于生效**：`loaded.json` 只说明模块被载入。它不证明 hook 挂在期望位置，也不证明新 handler 取代了旧的。旧 root 同名 handler 的精确 disposer 已不可核 ⇒ 不能合法替换。
- ⛔ **本插件不掌握首次验证的授权**：许可、批准重放与 claim 全在 `tool_first_run.py` 与 `tool_exec.py`。插件只负责把 `tool_exec … --execute` 这类命令判成 `controlled`。
- `tool_catalog_scaffold` **只登记成试验中**，不 verify（真机验证要花钱、要用户授权），不改计划动作（要过方案审计 M7）。
- `mode=adopt` 虽然不写脚本，但会**改登记表**（调 `tool_registry.py register`）；这是它唯一的副作用，失败会如实回报（同 ID / 同路径已登记）。
- `local-script` 只是**分类与提醒口径**，不是权限放宽：这些命令原本就在 `unknown` 里放行，判定权限一格没变。
- 语义验收提示只出现在**工具结果与轮末提醒**里；本构建没有验证过能改写工具结果的 hook，因此不做（不造未经验证的 API）。
- 子会话按同样规则拦，但不发轮末提醒。
- 规则正文仍以 `AutoDL实验/框架/TOOL_CATALOG.md` 为准；本插件只是它的强制点，冲突时以那份为准。
