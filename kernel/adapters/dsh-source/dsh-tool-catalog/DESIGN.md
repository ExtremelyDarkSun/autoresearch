<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
LAST-EDIT: archive-author-06（DSH agent，2026-11-27）。新增 §14：首次真机验证链（R402）与本插件的分工 · 判定口径现状与三条非声明 · 装载与注册边界（loaded ≠ hook / handler，旧 root 同名 handler 的精确 disposer 已不可核）；§10 补 0.2.4 → 0.2.5 部署事实与按 scope 读的注册结果。⛔ §3.2 判定权限、§4 自动化边界、§6 明确不做未改。改前件 `install/dsh-tool-catalog/archive/DESIGN_20261127_改前_首次验证与守卫边界.md`（25,270 B · `868BB0C8…`，逐字节一致）。
PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27)。0.2.0：scaffold 拆 new/adopt 两模式；0.2.1（round2 复核）：adopt 失败闭合 + realpath/链接拒绝、复用模板补必填 `--id`、语义提示改口径、安装器折叠 name / 冻结 release / 并发 hash。见 §12、§13。
PURPOSE: 设计文档：把「推进专题时主动用工具集、缺口自动补到可验证」做成 DSH 宿主插件，含挂点映射、判定表、自动化边界、首次真机验证链的分工、验收判据与待决事项。
ORIGIN: none（新文件；需求来自用户 2026-11-26 两次原话，见 §0）
CUMULATIVE-DELTA: 2026-11-27（共享文档维修）：新增 §14（首次真机验证链分工 · 判定口径现状 · 装载与注册边界）；§10 补 0.2.4 → 0.2.5 部署事实与按 scope 的注册结果。此前：首版设计；19:3x 补实施状态（P1+P2 已实现、18/18、安装已写 profile、宿主未加载）；2026-11-27 补 0.2.0 变更（§12）与 round2 复核修复（§13）。
-->

# `dsh-tool-catalog` 设计（P1+P2 已实现，待重启激活）

> 状态（2026-11-26 19:3x）：**P1 与 P2 的代码已写完并通过离线回归（18 项）**，已装进 desktop profile。
> ⚠️ 运行中的 DSH 只在启动时读 profile，**新插件要重启一次 DSH 才生效**（重启后新会话自动带上）。
> P3（真机验证成「已验证」）未做，需要用户授权开机。

## 0 需求从哪来

用户 2026-11-26 两次原话：

> 「我想让会话在推进专题时，能够主动去用工具集合里的，如果有缺口自动补上，我们当前能实现吗」

> 「我想在 harness 层上做我刚刚说的那些需求，充分利用 dsh 的插件特性」

拆成三件事：

- **A 主动用**：会话做高风险动作（开机 / 远端 / 评测 / 改运行配置）时，必须走 `AutoDL实验/框架/TOOL_CATALOG.md` 里登记过的受控入口。
- **B 不许绕过**：直接 SSH、直接调平台接口、跑专题自写的启动脚本，要被挡下并给出正确写法。
- **C 补缺口**：工具集里没有能干的工具时，自动补到「可验证」为止，最后两步停下等人。

## 1 现状与缺口（都有证据）

| 现状 | 证据 |
|---|---|
| 登记表 12 项，6 项已验证、6 项试验中，**没有任何一项具备开机能力** | `python -X utf8 -B AutoDL实验/tool/tool_registry.py list`（2026-11-26 实跑） |
| 走执行器的动作会被核：计划动作存在、工具已登记、`check --id` 通过、能力在高风险集合内、源码列入实现材料、只收仓库内 `.py` | `AutoDL实验/tool/tool_exec.py` 第 47–60 行 |
| 启动前置已核登记，失败不启动 | 框架预期表 M5 |
| 远端助手先核再联网 | 框架预期表 M6 |
| **但专题自写的启动脚本不在识别范围**：插件的启动脚本名单只有三个文件名 | `install/dsh-status-review/operation-guard.mjs` 第 12 行 `LAUNCH` 正则 |
| 框架自己声明了这个边界：任意脚本、直接 SSH / 云凭据、可写登记表仍能绕过 | 框架预期表 M10 |

由此得到两条判断：

1. **A 已经做了一半**：凡走 `exp_launch` / `launch_preflight` / `rsh` / `tool_exec` 的动作都会被核。缺的是「不走进来的那条路」没有人管。
2. **C 完全没有**：没有任何代码在「发现缺口」和「生成适配器」上做过事。

## 2 为什么放 harness 层，而不是再写几个项目脚本

| 项目内脚本能做到 | 宿主插件独有 |
|---|---|
| 有人记得去跑、跑的时候才检查 | 每次模型请求都带着规则（`systemPrompt.section`），不依赖谁记得 |
| 命令已经发出去了才知道 | 执行**之前**拒绝（`tools/pre-execute` / `ctx.tools.guard`），且 guard 的拒绝后续监听器撤不掉 |
| 台账要自己写 | `tools/result` 观察不可变的最终结果，天然是追加式台账 |
| 改坏要手工回退 | 所有注册都是 `ctx.effect`，卸载插件即撤销；支持热加载与回滚 |

机制出处：`<LOCAL_ROOT>\docs\cookbook\extension-cookbook.md`（第 33 行 guard 与 pre-execute 的分工、第 106 行轮末 steer、第 118 行 `tools/result`、第 132 行 effect 与热重载）、`<LOCAL_ROOT>\docs\tool-execution-pipeline.md`（执行管线顺序）、`<LOCAL_ROOT>\docs\cookbook\adding-a-tool.md`（工具定义契约）。

## 3 设计

### 3.1 组件与挂点（✅ = 已实现）

| 挂点 | 干什么 | 失败时 | 状态 |
|---|---|---|---|
| `ctx.systemPrompt.section()` | 注入硬规则：什么算高风险动作、只有哪几种合法形态、缺口时先调 `tool_catalog_gap` | 不注入，退化为现状 | ✅ |
| `tools/pre-execute` | 原设计里的第二道策略层；**实现时不采用**，见下方说明 | — | ⛔ 不采用 |
| `ctx.tools.guard()` | 逐条判定 shell 命令并在执行前拒绝（拒绝文案带出口） | 守卫自身异常按放行处理并留痕，不能把会话卡死 | ✅ |
| `agent/turn-stopping` | 本回合被拒过 / 判不了过、却一次没走受控入口 ⇒ 提醒一次（不阻断） | 异常只记诊断 | ✅ |
| `tools/result` | 原设计里的台账来源；**改在 guard 内直接写**，少一个挂点 | 写台账失败只记诊断 | ✅（改用 guard 写） |
| 注册工具 `tool_catalog_gap` | 只读：返回「这类动作有没有登记工具」+ 最小补登记清单 | 直接报错，不猜 | ✅ |
| 注册工具 `tool_catalog_scaffold` | 生成适配器骨架 + 夹具 + 跑夹具 + 登记成试验中 | 任一步失败即停，不留半成品 | ✅ |

⚠️ **为什么不挂 `tools/pre-execute`**：`tools.guard` 是文档写明的「不可撤销最终拒绝」，且 `dsh-status-review` 已在同一构建里用过这个 API（可核）。两道策略层会引入「谁先谁后」的排序风险，收益不足以抵掉；守卫单点 + 异常留痕已经够用。这条是**实现与设计的偏离，如实记录**。

⚠️ **另一处偏离**：台账没有走 `tools/result`，而是在 guard 里写。因为 guard 已经拿到工具名、参数与判定，再挂一个观察点反而要多读一次事件，且 `tools/result` 的签名没在本构建里验证过。代价：只记录**经过 guard 的**调用（本来就是我们要的那一类）。

只挂在**根会话**（`ctx.agents.roots()`）与本项目工作目录；子会话不挂（避免审阅子会话被拦）。

### 3.2 判定表

分类只看「这条命令想干什么」，不看是不是危险词：

| 类别 | 典型形态 | 判定 |
|---|---|---|
| 受控执行 | `tool_exec.py --exp … --action … --execute` | 放行 |
| 启动前置 | `launch_preflight.py --exp …` | 放行 |
| 评测启动 | `exp_launch.py …` / `run_eval.py …`（带 `--exp` 或 `--topic`） | 放行（它自己核登记） |
| 安全停机 | `autodl.ps1 power_off` · `safety-stop` · `safety-cancel` · `Stop-Process` · `shutdown` | 放行（M8：停机不等待登记） |
| 只读查看 | 不含启动/写入语义的查询、`--help`、`--check-only` | 放行 |
| **本地脚本**（2026-11-27 加） | `python -X utf8 -B temp/read_subsession.py <会话目录>` 这类仓库内 `AutoDL实验/tool/` 与 `temp/` 的只读分析；命令以 python 开头、无复合符号、无启动/上传/执行开关，脚本名不带 `run/launch/remote/train/eval/upload/...` 语义，且不是框架已知入口 | 放行；**单独成类、不计入 unknown** —— 轮末不把它当成「没走受控入口」 |
| **直接开机** | `autodl.ps1 power_on` · `instance/power_on` · 自写脚本里调平台接口 | **拒绝**：给出 `tool_exec` 的正确形态 + 先复用路线 |
| **直接远端** | `ssh` / `scp` / `paramiko` / 内联 `python -c` 连远端 | **拒绝**：远端动作须登记为计划动作 + 先复用路线 |
| **专题自写启动脚本** | `run_stage2.py` 一类带 `--machine` / `--min-on` / `power_on` 的仓库内脚本 | **拒绝**：三条路（受控入口 / 已有脚本登记 / 确实没有才 scaffold） |
| 未知 | 判不了 | 放行但记台账；轮末只提示**需人工判断**，不暗示高风险（2026-11-27 改口径） |

⚠️ 拒绝必须有出口：每次拒绝都附「想继续该怎么做」的一条命令或一个工具名。没有出口的拒绝会把会话卡死——这正是 2026-11-26 早些时候那次 7 次重复提示的教训。

### 3.3 两个工具

`tool_catalog_gap`

- 输入：`capability`（`power_on` / `remote_execute` / `train_launch` / `eval_launch` / `runtime_change`）。
- 输出：`{ capability, registered: [...], verified: [...], gap: true/false, next: [...], acceptance_hints: [...] }`。
  `next[0]` 永远是「先在仓库里找已有脚本复用（`register --path` / `mode=adopt`）」，第二条才是「确实没有才 scaffold 新建」。
- 副作用：无（只读登记表与计划文件）。

`tool_catalog_scaffold`（2026-11-27 起两模式）

- 输入：`id`、`capability`、`purpose`；可选 `mode`（`new` 默认 / `adopt`）、`source`（adopt 用的仓库内已有脚本路径；只给 `source` 也按 adopt）。
- `mode=new`：写 `AutoDL实验/tool/<id>.py`（文件头五要素、幂等、失败不启动子进程）→ 写夹具 `AutoDL实验/tool/test_<id>.py` → 跑夹具 → `tool_registry.py register`（**只能登记成试验中**）。同名文件存在 ⇒ **拒绝覆盖**，文案指向 adopt。
- `mode=adopt`：**只**调 `tool_registry.py register --path <source>`，不写骨架、不写夹具、不覆盖同名文件；source 必须词法与 `realpath` 都在仓库内、路径段不得是符号链接/目录联接；登记前后各算一次源文件 sha256，**字节有变 ⇒ 失败闭合**（`ok=false` / `status=source-changed`，并说明这次登记仍只是 experimental、只对旧字节成立）。
- 输出：`{ id, mode, status:'experimental', fixture:'pass|fail|skipped', registered, registerOutput, acceptance_hints, next: [...] }`。
- **绝不**调 `verify`、**绝不**改 `plan.json`（见 §4）。

### 3.4 台账

落点：`temp/tool_catalog_ledger/<会话id>.jsonl`，只追加，一行一条：

```json
{"at":"…","session":"…","tool":"pwsh","class":"direct-power-on","verdict":"denied","reason":"…"}
```

为什么放 `temp/`：它是运行痕迹不是研究证据，按 `RULES.md` §1.1 临时件归 `temp/`；要长期留的证据仍由研究侧自己落 `EVIDENCE_*.md`。

## 4 自动化的边界（这条是设计的核心约束）

| 步骤 | 自动？ | 依据 |
|---|---|---|
| 发现缺口 | ✅ | 只读，零风险 |
| 生成适配器骨架 + 夹具 | ✅ | 写新文件，不覆盖既有件 |
| 跑无网络夹具 | ✅ | 零花费 |
| 登记成试验中 | ✅ | M2：试验中不能用于高风险执行，所以登记不授予能力 |
| 复用已有脚本的登记（adopt） | ✅ | 只调 `register --path`；不写脚本、不覆盖同名文件，登记前已存在的字节原样保留 |
| 真机验证成已验证 | ❌ | 要开机花钱，属用户授权（红线：花钱不能用子会话代答） |
| 写进 `plan.json` 的动作 | ❌ | M7：动作受计划与独立审计绑定；自动改等于绕过审计 |

⇒ 「自动补上」的真实含义是**自动补到可验证**，不是自动补到能用。这条会写进插件 README 与系统提示，避免会话误以为缺口已闭。

## 5 验收判据

**离线（node --test，必须全绿）** —— 2026-11-27 round2 读数：`catalog-core.test.mjs` 23 项 + `adopt.test.mjs` 9 项 + `install.test.mjs` 8 项 + `index.wiring.test.mjs` 10 项 + `index.tools.test.mjs` 5 项 = **55/55 通过**（命令与原始输出见 `temp/plugin_tool_catalog_20261127_archive-scope-17/node-test-round2.log`；⛔ 只给目录名在 Node 24 下只跑 1 项，必须点五个文件）。

1. 判定表逐行：11 类命令（含「正文里说没开机」不误伤）各一组夹具，放行/拒绝与预期一致。✅
2. 拒绝必须带出口：每条拒绝文案里至少有 `tool_exec` / `tool_catalog_gap` / `launch_preflight` 之一，且先给「复用已有脚本（`register --path`）」。✅
3. 接线：系统提示注入、守卫挂上、非 shell 工具不看、`defineTool` 不可用时守卫照挂。✅
4. 台账：放行与拒绝各一行，字段齐全（含 `local-script` 类）。✅
5. 缺口计算：只有 `experimental` 也算缺口；已有 `verified` 不算；`next[0]` 先复用。✅
6. 轮末提醒：被拒且没走受控入口 ⇒ 提醒一次；走过受控入口 ⇒ 不提醒；unknown 只说需人工判断；本地只读不提醒。✅
7. 范围：项目外的会话不挂。✅
8. `tool_catalog_scaffold`：模板内容（文件头、契约、夹具断言）+ adopt 零写入 + new 同名拒覆盖，均离线可验；**adopt 的失败闭合（源字节变化 / 外部联接）也有反例夹具**；真实生成/登记仍待部署后跑一次。⏳
9. 语义验收提示出现在两个工具结果与轮末提醒里（`acceptance_hints` / 文案），且第一条要求「查产物真的更新/保存 + 回收包完整性」，完成标记只当线索。✅
10. 安装器逻辑（`install-lib.mjs`）：折叠 `name` 整段替换、冻结 release 的 `wx` + 字节核对、写前并发 hash —— 有真实临时目录夹具与脚本级端到端（隔离副本跑 `--upgrade --apply`）。✅

**真实会话（部署后探针）**

1. 发一条直接 `ssh` / `power_on` 的命令 ⇒ 被拒且文案给出正确入口 + 复用路线。
2. 发一条 `tool_exec` 的检查形态 ⇒ 放行。
3. 发一条 `power_off` ⇒ 放行（M8 例外）。
4. 发一条 `python -X utf8 -B temp/read_subsession.py …` ⇒ 放行且轮末不提醒。
5. `tool_catalog_scaffold(mode="adopt", source="<已有脚本>")` ⇒ 登记成 experimental，磁盘无新增/改动。
6. 加载标记：`temp/tool_catalog_plugin/loaded.json` 含版本、pid、规则指纹。
7. 回滚：禁用插件项后同样几条命令的判定恢复原样。

**与既有契约不冲突**：`TOOL_CATALOG.md` 第 3 节（高风险动作必须选登记工具）、M1–M10、`RULES.md` §1.2 文件头、§1.3 归档、框架「改框架的手续」五步。

## 6 明确不做

- 不做操作系统级隔离：能拦「经过工具调用的命令」，拦不住用户自己开终端。
- 不自动改计划，不自动 verify，不自动花钱。
- 不拦子会话与其它工作目录。
- 不重复 `dsh-status-review` 的职责（它管现状页审阅与绑定，本插件只管工具集使用）。
- 不把「登了记」说成「已验证」。

## 7 待决（一个，需要你定）

开机适配器怎么写：

- **方案 A：仓库内直接调平台接口**——我们自己敲 AutoDL 的开门接口。好处：不依赖那台机器上的外部文件，换电脑也能用；代价：以后平台改接口，我们改自己的代码。
- **方案 B：包住仓库外那个脚本**（`<LOCAL_ROOT>\autodl.ps1`）——好处：立刻能用、行为跟现在一样；代价：那台机器上必须有这个文件，工具集仍然依赖一个仓库外的件。

我建议 A。理由：工具集的意义就是「仓库内的、可验证的」；B 只是给外部依赖套了一层壳，换机器就断。

不影响 P1：P1 不含开机适配器，这条可以在 P2 开始前给答案。

## 8 分期与产物

| 期 | 内容 | 产物 | 花费 |
|---|---|---|---|
| P1 | 插件骨架 · 系统提示 · 两个拒绝挂点 · 轮末提醒 · 台账 · `tool_catalog_gap` | `install/dsh-tool-catalog/`（index.js · catalog-core.mjs · 夹具测试 · install.mjs · cordis.patch.yml · README） | 零 |
| P2 | `tool_catalog_scaffold`（骨架 + 夹具 + 试验中登记） | 同上新增一个模块与夹具测试 | 零（只跑本地夹具） |
| P3 | 真机验证模板 + 一次真实开机，补成已验证 | 验证证据文件 + 登记表 `verified` | 需你授权（按开机时长计） |

每期都按现有惯例走：改前归档 → 写代码 → 跑离线回归 → `install.mjs` 装到 profile → 核 `loaded.json` → 在 `EXPERIMENT_LOG.md` 记账。

## 9 与现有两份文档的关系

- `AutoDL实验/框架/TOOL_CATALOG.md`：**规则正文**仍在它那里。本插件是把那些规则做成宿主侧的强制点，不复制规则内容。两者冲突时以 `TOOL_CATALOG.md` 为准。
- `install/dsh-status-review/`：**分工不重叠**。那份管「现状页能不能发出去」，本插件管「动作能不能这么执行」。

## 10 实施状态

> **历史：0.1.0 当时** —— 下表前三条（装进 profile / 宿主加载 / 真实会话探针）写的是 0.1.0 的状态；现行部署见本表末尾 0.2.4 与 0.2.5 两行。

| 项 | 状态 |
|---|---|
| P1 代码（判定 · 拦截 · 轮末提醒 · 台账 · `tool_catalog_gap`） | ✅ 已写完，2026-11-26 离线 18/18；2026-11-27 扩到 42/42 |
| P2 代码（`tool_catalog_scaffold` 骨架 + 夹具 + 试验中登记） | ✅ 已写完，模板层面有夹具；真实生成/登记待激活后跑一次 |
| 0.2.0（adopt 模式 · 两路线文案 · unknown 口径 · 语义验收提示） | ✅ 已写完，离线 42/42（2026-11-27） |
| 装进 desktop profile | ✅ 0.1.0：`- insert:` 条目 `tool-catalog-b440e5593f2a`；⛔ **0.2.x 未部署**（本轮只改代码与测试） |
| 宿主加载 | ✅ 0.1.0 实测：`2026-11-26T12:53:04.350Z` · `pid 107212` · 挂载 2 个会话；0.2.x 需重新 `install.mjs --upgrade --apply` 才生效 |
| 真实会话探针（4 条） | ✅ 0.1.0 见下表；0.2.x 的 adopt / 本地解码探针待部署后跑 |
| 0.2.4（已被 0.2.5 取代） | 部署字节 `catalog-core.mjs` `b5587823…` · `index.js` `29f83fb1…` · `adopt.mjs` 9,450 B；release `releases/7994fd75…`；加载标记 `2026-11-27T09:32:16.905Z` · `pid 112808`。该版 scaffold schema 带 `required:false`，被宿主拒收 ⇒ 无旧 handler 的 scope 里注册失败 |
| 0.2.5 已部署（2026-11-27） | 工作树 `index.js` `58ba9a5a…`（31,854 B，只删 scaffold `mode` / `source` 的 `required:false` + 契约夹具）；release `a138db9f…` 三份与源 3/3 同字节；`09:47:26.691Z` loaded · `version 0.2.5` · `pid 112808`；profile `a0c119ed…` → `0d9b5c35…` 只改 catalog id/name。apply 后 `schemaFailuresAfterApply=0`，fresh scope 与部署后新会话的 `gap` / `scaffold` 均 `tool-registered`；root 旧 scope 保留旧 handler 的 duplicate + 新 guard（`temp/rootcause_catalog_deploy_20261127/round13_apply_record.json`） |
| P3 真机验证 | ⛔ 未开始，需用户授权开机；第一次真机验证按 §14.2 的一次性许可走 |

**真实探针读数（2026-11-26 12:54，本会话内实跑）**

| 命令 | 判定类别 | 结果 |
|---|---|---|
| `ssh -V` | `direct-remote` | **被拒**，提示写进计划动作、走 `tool_exec` |
| `echo power_on` | `direct-power-on` | **被拒**，提示 `launch_preflight` → `tool_exec` |
| `taskkill /?` | `safety-stop` | 放行（命令自身打印帮助） |
| `python -X utf8 -B AutoDL实验/tool/tool_exec.py` | `controlled` | 放行（命令自身打印 usage） |

台账 `temp/tool_catalog_ledger/archive-author-11….jsonl` 四行齐全，类别与判定同表。

## 11 三个必须记住的坑（2026-11-26 踩过）

**① 新增插件必须写成 `- insert:`，不能写成顶层 `- id:`。**
写成顶层 `- id: xxx` 会被当成「修改某个已有插件的设置」；那个 id 不存在时，宿主**静默忽略**——不报错、不警告、什么都不加载。首版安装器就是那么写的，所以重启了也没用（2026-11-26 20:36 那次重启是真的发生了，配置无效，所以毫无效果）。

**② 热加载是好的，只对「有效改动」生效。**
修好配置后写入 5 秒内 `loaded.json` 就出现（`loadedAt 12:53:04`，宿主 pid 107212）。此前几次「改配置没反应」，是因为改的是无效果条目，组合没变化，热加载自然什么都不做。⇒ 以后判断「热加载有没有工作」，先确认这次改动**真的改变了组合**，再怀疑宿主。

**③ 热加载后旧守卫会留在工具链上 ⇒ 新旧规则叠加，旧的可能先拒。**
实测（2026-11-26 23:34）：改完判定规则并热加载成功后，一条本该放行的命令（正文里提到那个远端词）**仍被旧规则拒绝**。原因是守卫注册在**会话的 ctx** 上而不是插件自己的 fiber 上，插件重载时旧守卫没被回收，链上同时存在两套规则。
修法：每次 `apply()` 领一个自增票号写进 `globalThis`，守卫只在自己是**最新票号**时才判定，旧实例一律弃权（`index.js` 的 `isCurrent()`）。
⚠️ 这个修法只能约束**修好之后的实例**：修复生效前已经挂上去的旧守卫不认识票号，所以**那一次仍需重启一次宿主**才能清干净。以后再有规则调整，热加载即可，不必重启。

## 12 0.2.0 变更记录（2026-11-27）

**起因（实测记录）**：`tool_catalog_scaffold` 是**新文件生成器**（落点写死 `AutoDL实验/tool/<id>.py`，`existsSync` 拒绝覆盖），却被三处文案写成补工具的唯一出口：

| 位置 | 原文 |
|---|---|
| `catalog-core.mjs` `GUIDANCE['topic-launch-script']` | 「② 先调 `tool_catalog_scaffold` 把它做成登记工具」 |
| `catalog-core.mjs` `gapReport().next` | 「先跑 `tool_catalog_scaffold`…」 |
| `index.js` 轮末提醒 | 「缺工具，先调 `tool_catalog_gap` 看缺口，再用 `tool_catalog_scaffold` 生成骨架」 |

后果：先手写实现（如 `train-collect.py`）再想补登记时，`scaffold` 因同名文件必拒 ⇒ 会话被引向「改名」或「删掉重来」，正好制造重复脚本；而 `tool_registry.py register --path <已有脚本>` 本来就能用（登记表里的 `collect-run`/`fetch-run` 就是按路径登记的）。对应 `REQUESTS.md` R402 与用户 2026-11-27 口述链条。

**改动**：

1. `tool_catalog_scaffold` 增 `mode`（`new` 默认 / `adopt`）与 `source`；adopt 只调 `register --path`，零写入，登记前后比对源文件 sha256。默认仍是 new ⇒ 向后兼容。
2. 三处文案统一改成「先复用已有脚本（`register --path` / `adopt`），确实没有实现才 scaffold 新建；两条路都只到试验中，都要 verify，执行仍经 `tool_exec` 计划动作」。抽成 `catalog-core.routeHint()`，避免口径漂移。
3. 新增 `local-script` 类别：仓库内 `AutoDL实验/tool/`、`temp/` 下的只读本地脚本（python 开头、无复合符号、无启动/上传/执行开关、名字不带 `run/launch/remote/train/eval/upload/...`、不是框架已知入口）不计入 unknown，轮末不再暗示「没走受控入口」。
4. unknown 的轮末文案改为「需人工判断，判不了≠违规≠已确认高风险」。
5. `ACCEPTANCE_HINTS`（启动≠训练成功 / 登记≠已验证 / 输出不足先取证）进 `tool_catalog_gap`、`tool_catalog_scaffold` 的返回与轮末提醒。**没有**新增任何工具结果改写 hook —— 本构建未验证过这类 API，按「不造未经验证接口」处理。
6. `install.mjs` 的 `modules` 加 `adopt.mjs`（否则 release 里的 `index.js` 解析不到它）。
7. 未来固定只读诊断入口（`rsh.py` 的 `log` / `proc` / `stat` 一类）保持同一路径：登记 → verify → 计划动作 → `tool_exec`。本插件不为它开「直连 / 自写 remote 脚本」的口子；研究启动的现有硬约束一格未动。

**判定权限没有放宽**：`ssh`/`scp`/`sftp`/`paramiko`、平台开机、专题自写启动脚本仍拒绝；`local-script` 只改分类与提醒口径（这些命令原本就在 `unknown` 里放行）。

**未做**：未部署、未重装 profile、未重启宿主、未做真机探针；0.2.0 的宿主行为待部署后按 §5「真实会话」跑一遍。

**改前件**：`archive/rootcause_20261127_archive-scope-17/INDEX.md`（六个文件的改前字节与 sha256，归档发生在任何编辑之前）。

## 13 round2 复核修复（2026-11-27 · 0.2.1）

主复核提出四处必改，逐条落地：

1. **adopt 失败闭合**：登记期间源脚本字节变化（或被删/不可读）⇒ `ok=false` / `status='source-changed'`，`registered` 照实回报但整体不算成功，`problems` 明写「这次登记仍是 experimental、只对旧字节成立」。`validateAdoptSource` 除词法检查外，用 `realpath` 核真实路径在仓库内，并逐段拒绝符号链接/目录联接（含 Windows junction）。反例夹具：源变更、仓库外 junction、仓库内互指 junction。
2. **复用模板补全**：`routeHint()` 的示例改成完整可执行模板（`register --id <工具id> --path "<仓库内脚本>" --purpose "<一句话用途>" --capability <能力>`，并写明路径含空格要加引号、三项必填）；`topic-launch-script` 出口也带上这段。语义验收第一条改成「进程起来/请求返回不算跑通 —— 查产物是否真的更新/保存（时间戳、大小；完成标记只当线索），回收包核下载完整性与 sha，能不能加载/可用还要另验」。
3. **安装器折叠 name**：新增 `install-lib.mjs`，`applyUpgrade()` 把 `name:` 的**整段引号标量**（可能跨行折叠）换成单行，`config:` 与其它插件条目逐字保留；找不到 name / 引号未闭合 / 未加引号都抛错不猜。真实 profile 第 932–933 行那种 `name: 'C:/Program` + 续行 `Files/...` 的形态已用夹具复刻。
4. **冻结 release 与并发**：`writeFrozenRelease()` 用 `flag:'wx'`，`EEXIST` 时比字节、不一致即拒绝（绝不用 `flag:'w'` 覆盖冻结件）；`inspectFrozenRelease()` 只读预览 create/reuse/conflict；写配置前 `ensureUnchanged()` 比对本次运行开始时的字节，被别人改过就拒写。夹具含脚本级端到端（把插件代码复制到临时安装根，真实跑 `--upgrade --apply`、复跑、篡改后拒写）。

**归档**：round2 改前件 `archive/rootcause_20261127_archive-scope-17/round2/INDEX.md`（7 个文件，编辑前字节 + sha256）。
⚠️ round1 的 `install.mjs` 仍是**重建件**（本轮仍然没有可回核的原件），**没有**因为再做了一轮就把它追认成真改前件 —— `round2/` 里的 `install.mjs` 才是这次编辑前的真实字节。

**未做**：仍然未部署、未重装、未重启、未做真机探针；55/55 是离线夹具读数。

## 14 首次真机验证链的分工与当前边界（2026-11-27 · 文档 owner 维护）

### 14.1 判定口径的现状

- 判定按**实际被执行的 python 脚本**，不按 payload 里的文件名：首 token 必须是 python（可带 `&`），跳过 python flags 后取第一个脚本参数；`-c` / `-m` 不算 .py 入口；非 python 首 token 只取它自己的 basename。
- 已知入口必须**整名**命中 `KNOWN_ENTRY`（锚定 `^…$`）。`evil_tool_exec.py` / `evil_launch_preflight.py` 不再冒充受控入口跳过硬拒绝。
- 远端只在**命令位置**算：行首，或 `; & | && ||` 与换行之后。正文里提一句不算。
- 前置重定向先剥再看；剥不干净 ⇒ `redirect-unprovable` 拒绝。替换体 fail-closed；`2>&1` 这类不误拆。
- PowerShell 脚本块 `{…}` 按引号感知提取；块内出现硬拒绝词、嵌套块、圆括号、`$(`、反引号或解释器 ⇒ 拒；纯过滤叶子与空块放行；其余块 fail-closed。
- 8 处 runtime 提示文案由 0b 那轮统一过一套口径。它们只改字符串，不改判定表。
- 安全语义基线：冻结版 `catalog-core.mjs` `588040aa…` 独立验收 **78 项**通过，另有 47 条历史命令对照 0 mismatch 与 10 项对照通过（`temp/catalog_r11_freeze_archive-author-07.md`）。此后只允许纯字符串与最小接线改动。
- ⛔ **三条非声明**：这不是完整 shell parser · 这不是操作系统隔离 · `unknown` 只表示「判不了」，不表示安全。

### 14.2 首次真机验证（R402）在本插件里的位置

- 许可链在 tool_first_run.py（未收录的原项目材料：`../../AutoDL实验/tool/tool_first_run.py`）：`prepare` 产出不可变请求与完整 `notice_text`；`authorize` 只从宿主日志重放真人批准；`claim` 严格 `O_EXCL`；执行唯一入口仍是 `tool_exec.py --exp … --action … --execute`。规则正文见 TOOL_CATALOG.md §3.5（旧版引用，参见[公开版相关说明](<../../../hosts/dsh/plugins/tool-catalog/README.md>)）。
- 源码冻结 `tool_first_run.py` `63670eb0…` / `test_tool_first_run.py` `30ae7a03…`，测试 56/56（direct + discover 两条路径）【实测·2026-11-27 离线】。
- 本插件**不参与**这条链：不产出许可、不核批准、不 claim、不 verify、不改计划。它只把 `tool_exec … --execute` 判成 `controlled` 放行。
- ⛔ M12（飞书送达 + 2 分钟未否决）通道未接线；`authorize --via m12_timeout` 一律拒。沉默、未送达、超时都不是批准。
- ⛔ 走完一次不自动 `verify`；失败/超时不退票、不重试；批准只覆盖那一步，不覆盖额外花钱、后续动作或平台提交。

### 14.3 装载边界

- 加载标记（`loaded.json`）只说明模块被载入。它不证明 hook 挂在期望位置，也不证明新 handler 取代了旧的。
- 旧 root 同名 handler 的**精确 disposer 已不可核** ⇒ 不能合法替换它。只能承诺「当前跑的还是旧工具 + 新 guard，新会话拿到 fresh tools」。
- ⇒ 「热加载成功 / 已 loaded」不能写成「新语义已在当前 root 生效」。行为变化要另有可核证据。
- **scaffold 的可用性按 scope 区分**：0.2.4 的 scaffold schema 带 `required:false`，被宿主拒收（register 报 unsupported JSON schema）⇒ 在没有旧 handler 的会话里注册失败；主会话 `7621e` 仍是「旧工具 handler + 新 guard」。⛔ 不能用「注册失败」推断「旧工具都消失了」。
- **真实 hook 证据（最终探针，2026-11-27）**：主会话 `09:49:30.597Z` 在 0.2.5 加载后用 `Write-Output 'tool_exec.py power_on …'`（纯字符串，不开机）触发新 guard 的 `direct-power-on` 拒绝，台账 `temp/tool_catalog_ledger/session-<UUID>.jsonl` **第 16 行**。旧实现会按 payload 放行 ⇒ 可区分新旧 guard。⚠️ 这不是远端或真实开机测试。更早 `09:47:05.524Z` 那次（第 15 行、0.2.4 守卫）只作历史。
- **注册结果按 scope 读**：0.2.5 apply 后 `schemaFailuresAfterApply=0`，fresh scope（`archive-scope-14…` / `archive-scope-15…` / `archive-scope-16…` / `archive-scope-17…`）与部署后新会话 `archive-scope-18…`（`09:47:47Z`）的 `gap` / `scaffold` 都 `tool-registered`；root 旧 scope（`archive-author-10…` / `archive-author-06…`）是「旧 handler 已注册的 duplicate 保留 + 新 guard」。

**改前件**：`install/dsh-tool-catalog/archive/DESIGN_20261127_改前_首次验证与守卫边界.md`（25,270 B · `868BB0C8…`）。本文件与 [README.md](<README.md>) 由同一文档 owner 维护。

