# work-round（工作轮 Host 插件）

<!-- GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-03） -->
<!-- LAST-EDIT: 2026-12-23，work_type 入参（六类之一）与动态系统提示：无开放轮时提示先判断轮型再 begin；开轮后同一段显示当前轮 round_id/work_type/目标/验收判据，finish/pause 后不再显示旧轮。 -->
<!-- PREVIOUS-LAST-EDIT: 2026-12-04，r95 压缩闭环子会话：迁移后依赖路径显式发现、入口改为枚举白名单、补真实跨语言闭环。 -->
<!-- CUMULATIVE-DELTA: 轮末压缩限本项目有效专题绑定，root单实例安装与公开preset服务查找，补真实部署验证。首版：工具 action（begin/finish/status/pause/resume）、真实 session 身份、固定 Python argv、
     证据核验 + 与 Python `work_round.py` 逐字对齐的两把 HMAC 密钥、轮末增量压缩安全点、retained 前缀 after、
     ack 前强制 flush、guard 只拦 begin、真实 Cordis 加载探针与真实 Python 互通探针。 -->
<!-- PURPOSE: 给「工作轮」提供可核对的开始/结束边界与轮末增量压缩闭环；Host 只核证据真实性与一致性，
     不代替主 agent 做自然语言验收，也不自称科学结论。 -->
<!-- ORIGIN: 父 session-<UUID> 转达的用户要求与 Python/Host 接口；
     宿主契约（模块位置由 `deps.mjs` 发现，⛔ 不写死路径）：`@deepseek-ai/cordis`、`@deepseek-ai/dsh-tools`、
     `@deepseek-ai/dsh-compaction-basic`、`@deepseek-ai/cordis-plugin-include`；Python 契约：本仓
     `kernel/autoresearch/work_round.py`（唯一入口 `research.py work-round`）。 -->

**轮末压缩范围**：仅本项目内、根会话且当前有效绑定专题时触发。每次安全点重新读取权威绑定，不缓存历史结果。未绑定、绑定失效、其它项目、子会话或查询失败时不调用摘要模型，也不伪造确认。未确认轮次仍保留待处理状态。DSH 原有临界、overflow 与手动整体压缩继续工作。

**迁移后（2026-12-04）**：插件目录从 `install/dsh-work-round/` 迁到
`kernel/adapters/dsh-source/dsh-work-round/`；Python 侧从独立脚本迁到可移植核心仓的
`kernel/autoresearch/work_round.py`（唯一入口 `research.py work-round`）。迁移遗留的原开发机绝对路径
（`<LOCAL_ROOT>/vendor/...`、`<LOCAL_ROOT>/packages/...`、`<LOCAL_ROOT>/.dsh/dsh-runtimes/...`）
已全部收进 `deps.mjs` 的**显式发现**：先看本插件自己的环境变量，再看 profile / 项目根的 `node_modules`，
最后才试可达包名；找不到就报出「试过哪些位置」，⛔ 不静默跳过、⛔ 不猜一个看起来像的路径。
本机实测：Cordis / dsh-tools / compaction-basic（含 `runIncrementalCompaction`）/ include / js-yaml /
bundled Python 都能被发现；真实跨语言闭环（真实 `research.py` + 真实状态机）通过。

**当前状态（2026-12-03 的部署事实，迁移后未在新布局重跑真实会话）**：插件已部署到 desktop profile，当前真实会话已加载。
新增绑定限制前，真实轮次完成了证据核验、自动增量摘要、会话持久化和 Python 压缩确认。
确认恢复竞态已修复。当前会话复试没有重复待处理状态，且未绑定专题时不会触发轮末压缩。版本及证据见[验收记录](<acceptance.json>)。
原有整体压缩引擎保持启用。临界、overflow 和手动路径有回归测试，未在真实会话刻意制造溢出。

| 文件 | 作用 |
| --- | --- |
| `core.mjs` | 纯逻辑：参数防伪、固定 argv、会话事实表（真实 `tool/call` + 配对 `tool/result`）、证据核验、与 Python 对齐的 HMAC 签名、finish 边界定位、覆盖判定、工作线绑定、信封解析。 |
| `deps.mjs` | 唯一依赖发现面：Cordis / dsh-tools / compaction-basic / cordis-plugin-include / js-yaml / Python 解释器。显式环境变量 → profile / 项目根 `node_modules` → 可达包名；Python 还会查 DSH 运行时目录与 PATH。⛔ 不内嵌个人绝对路径、⛔ 不联网安装。 |
| `runner.mjs` | 唯一子进程面：`spawn(python, [枚举过的固定入口, ...固定 argv])`，**无 shell**，stdio 用**文件**（不是 pipe，避免受限沙箱 EPERM），可超时/取消。入口白名单见 `ENTRY_SCRIPTS`。 |
| `index.mjs` | 插件：项目根内根会话的 `work_round` 工具（begin 可传 `work_type` 六类之一）+ 动态系统提示（无开放轮时提示判断轮型并 begin；开轮后显示当前轮 `round_id/work_type/目标/验收判据`；结束后不再显示旧轮）+ 安全点压缩、证词 ack、guard、`workRound` 只读服务、`loaded.json`。 |
| `probe.mjs` | 最小公开探针：`--release=<冻结目录>` 用真实 Cordis 无模型加载；`--python` 跑真实 Python begin→pause→resume→finish(无证据必须被拒)。 |
| `install.mjs` | `prepare()` 只读规划 / `apply()` 统一发布事务：冻结 release + **root 全局单实例**入口（首次安装与 `--upgrade` 共用；旧根/组内入口整块删除归档 + CAS + 候选 `!!js` 方言核验「父级 root 且全树一条」；不会追加第二条）。 |
| `*.test.mjs` | 离线回归：core / runner / index / cordis-load / interop（真实 `research.py` 全链闭环）/ install。 |

## 安装（不碰真实 profile，直到显式 apply）

```powershell
# 只读预览（算 release 哈希、目标目录、config 片段；不写文件）
node kernel\adapters\dsh-source\dsh-work-round\install.mjs
# 真正写（DSH_PROFILE_DIR 指向目标 profile；apply 由主会话执行）
node kernel\adapters\dsh-source\dsh-work-round\install.mjs --apply
# 已部署过旧 release：显式升级（只替换那一条已登记入口；旧字节归档 + CAS；不追加第二条）
node kernel\adapters\dsh-source\dsh-work-round\install.mjs --apply --upgrade
```

`prepare()` 不写 profile、不落 release；`apply()` 冻结 `core.mjs`/`deps.mjs`/`runner.mjs`/`index.mjs` 到 `releases/<内容哈希>/`。
插件必须作为 **root 全局单实例**安装。preset 的 `config.plugins` 会按 agent 实例化，不适合全局工具。
插件用公开 `ctx.get('agentPresets').serviceFor(agent, 'compaction')` 获取该 agent 的原整体引擎。
读取顺序为 preset 服务、agent context、插件 context。增量方法缺失时使用已构建的独立 helper。

1. 首次安装要求没有旧入口。升级要求恰有一条旧入口，并显式传 `--upgrade`。
2. 安装器归档旧字节，并移除旧 root 或组内入口。其余字节按原 offset 保留。
3. 安装器在 root 插入一条新入口。
4. 发布前用宿主 `entryListSchema` 解析候选，并运行实际 `applyEntryPatches`。`!!js` 只解析，不求值。
5. 候选必须全树恰有一条入口，且父级为 root。随后 CAS 发布，失败恢复改前字节。

插件配置包括 `projectRoot`、`pythonExe`、`profileDir` 和 `incrementalModule`。
原 preset 内的 `compaction-basic` 配置与手动命令保持原样。
便携后端改动见[补丁清单](<patches/manifest.json>)。安装前先核对清单基线，再应用补丁并一起构建两个压缩包。

**只读预览候选**（部署前自检用；不写 profile、不落 release）：

```powershell
node -e "import('<WORKSPACE_ROOT>/kernel/adapters/dsh-source/dsh-work-round/install.mjs').then(async m => { const fs = await import('node:fs/promises'); const profileDir = process.env.DSH_PROFILE_DIR; const patchPath = profileDir + '/cordis.patch.yml'; const planned = await m.prepare({ profileDir, upgrade: true }); const text = await fs.readFile(patchPath, 'utf8'); const { next } = m.buildGroupCandidate({ planned, patchText: m.removeEntryBlock(text, planned.upgradeFrom), profileDir }); console.log(JSON.stringify(await m.verifyCandidatePlacement({ profileDir, patchText: next, id: planned.id }))) })"
```

其余字节**逐字保留**（按 offset 切片，CRLF/多空行不归一化；同一 insert 下还有兄弟 entry 时保留 insert header）。
`stateDir` 与 `attest.key`/`evidence.key` 都在 `<profile>/.plugin-manager/state/work-round/<项目哈希>/`，由 `projectRoot`
决定、**不含 release 哈希**：升级/HMR 沿用同一状态与同一 HMAC 键，已开的轮与 pending 原样恢复。
部署后用探针取行为证据（见“探针”）。

配置键：`projectRoot`（必填，绝对路径，只给这个项目根内的根会话挂工具）、`frameworkRoot`（可选显式代码根，缺省 `projectRoot`）、`scriptPath`（缺省按
`runner.mjs#defaultScriptPath` 在**枚举白名单**里取第一个存在的：`<frameworkRoot>/research.py`（内部转 `work-round`，可移植核心仓布局）
→ `<frameworkRoot>/AutoDL实验/tool/work_round.py` → `<frameworkRoot>/kernel/autoresearch/work_round.py`；⛔ 白名单外的任何脚本一律拒）、`pythonExe`、`stateDir`、`diagnosticsDir`、
`evidenceDir`（配对证据记录落点，缺省 `temp/work_round/evidence`）、`incrementalModule`（**已接线**的可选兜底模块：绝对路径或 `file:` URL，
动态 `import` 后取导出的 `runIncrementalCompaction`，只在原引擎缺对应模式方法时使用。当前会话已实测该入口）、
`attestKey`/`evidenceKey`（缺省持久文件 `attest.key`/`evidence.key`）、`compactionMaxAttempts`、
`compactionRetryDelayMs`、`compactionTimeoutMs`、`timeoutMs`、`toolTimeoutMs`、`preflightStatus`。

## 显式代码根与研究工作区分离

`projectRoot` 始终是研究数据、证据、会话资格与 Python `cwd` 的边界。
新增可选 `frameworkRoot`（绝对路径）**只决定代码入口根**；省略时等于 `projectRoot`，保持旧布局。
入口仍只允许该代码根下现存的 `research.py`、`AutoDL实验/tool/work_round.py` 或
`kernel/autoresearch/work_round.py`；词法位置、真实路径位于代码根内、普通文件三项都须通过。
目录 junction/文件 symlink 逃逸一律拒绝；显式根写错不回退，也不从 cwd 或祖先猜代码根。

Host 按**固定入口布局**追加数据根参数：`AutoDL实验/tool/work_round.py` 使用
`--root <projectRoot>`；`research.py` 与 `kernel/autoresearch/work_round.py` 使用
`--workspace <projectRoot>`。选择器不读取脚本内容、不按 cwd 猜协议，也不在失败后换参数重试。
`research.py` 的固定 `work-round` 前缀、文件 stdio 和无 shell 调用不变；证据/状态不会随 `frameworkRoot` 转移。
安装 API 的 `prepare({ projectRoot, frameworkRoot, ... })` 会核入口并将显式代码根写入候选配置；
CLI 对应 `--project-root=<绝对工作区>` 与 `--framework-root=<绝对代码根>`。不要仅靠 `rootDir` 指定入口根。
这不涉及部署；本次未安装或热加载真实插件，也未修改真实 profile、ws 或数据库。

隔离回归（真实 Python 可由 `WORK_ROUND_PYTHON` 指定）：

```powershell
node --test kernel/adapters/dsh-source/dsh-work-round/root-separation.test.mjs
```

覆盖旧布局、空 ws + 独立代码根、固定路径负例、缺件、junction/symlink 逃逸、安装只读配置传播，
以及真实 Python 经 index 的 begin/status 互通与 ws 状态隔离；legacy 夹具使用严格
`argparse.parse_args`，验证 `--root` 正例与 `--workspace` 被拒（退出 2），portable 使用真实核心包。
legacy 夹具只覆盖根参数与 begin/status 接线，不是对主工程旧后端全协议的验证；
主工程旧版 CLI 还缺现有 Host 要求的 `--compaction-policy`，本次未执行或改动该后端，也未降低压缩策略。
路径核验不是 OS 隔离；
外部进程在校验与 spawn 之间并发替换代码仍属未覆盖边界。
专题绑定读取器的便携库路径适配不在本次范围；此处不改变其发现或数据库逻辑。

## Python 契约（唯一状态源；argv 由 `core.mjs#pythonArgv` 固定生成）

- `begin --exp --session --workline [--plan <绝对路径>] [--objective] [--criterion …]` → 必须返回 `ok:true` 与 `round_id`（`criteria` 给出冻结的验收项 id）。
- `finish --exp --session --round-id --verdict success|ended_unmet|paused --evidence @<证据JSON文件> --summary <原文> [--reason] [--blocker] --compaction-policy required` → `request_id` 在 **`compaction.request_id`**（`compaction.pending` 必须为真）；没有就不算进入待压缩。
- `pause --exp --session --round-id --reason [--blocker]` → `paused:true`；**暂停不是结束**（不产生待压缩、仍占工作线、同 round 可 resume）。
- `resume --exp --session --round-id` → `state:'open'`。
- `status --exp [--workline] [--round-id] --compaction-policy required` → `pending_compaction`（对象或数组）+ `rounds[].compaction{required,pending,request_id,acked_at,ack_trust,ack_scope}`。
- `ack-compaction --exp --session --attestation <证词文件> --scope round --covers <round_id> --compaction-policy required` → 必须 `ok:true` 且 `acked` 含该轮、`hmac_verified:true`；`unsafe-fixture` 不算确认。

`--compaction-policy` 只有 `none`（默认，不要求压缩，行为与既有完全一致）与 `required` 两种；
`required` 必须同时给两把**不同域**密钥（`--attest-key`/`--evidence-key`，缺省读 `WORK_ROUND_ATTEST_KEY`/
`WORK_ROUND_EVIDENCE_KEY`）。Host 在 `finish`/`status`/`ack-compaction` 上**显式**传 `required`
（`core.mjs#pythonArgv`），⛔ 不靠「Python 默认 none 也照样 pending」这种巧合。

`--session` 永远来自 `exec.agent.session.id`；模型参数里的 `session/session_id/agent/call_id/host_attested…` 一律拒绝。

## 证据核验与签名（与 `work_round.py` 逐字对齐）

模型给 `evidence[]`：`criterion(=begin 冻结的验收项 id), kind, outcome, path?, sha256?, call_id?, tool?, code?, value?, note?`。

Host 规则：

1. `host_attested`：`call_id` 必须命中真实 `tool/call` 且有**配对 `tool/result`**、晚于本轮 begin 结果；`tool` 与真实工具名一致；`code` 必须出现在结果文本里；只有 `outcome=met` 才拒绝错误/空结果（`not_met`/`inconclusive` 保留失败配对供 Python 核）。
2. Host 把配对事实写成**仓库内**记录文件（`<evidenceDir>/<exp>/<round>/ev-<判据原文 sha256 前 16 位>-<安全 call id>.host.json`；判据原文不进文件名，避免 Windows 非法字符与超长路径，判据原文原样保存在记录与签名的 `criterion` 字段），并在条目上写 `path` + `sha256`；再签嵌套 `host_attested`。
3. `tool_result`：Python 要求 `tool_exec` 的 `<exp>/tool_output/<id>.log` + 同名 `.json` sidecar；Host 只核文件存在/sha256，sidecar 的 code/output.sha256 由 Python 核。
4. `artifact`/`test_result`（及带 path 的 `metric`）：路径必须在项目根内，Host 自己算 sha256；模型声称的 sha256 不一致整次拒绝。纯模型声明的 `metric` 降级为 `inconclusive`。
5. `verdict=success` 至少 1 条主机可核验的 `met`；否则拒绝（⛔ 文件存在/布尔/自述都不算成功）。

**签名（两把不同的持久 secret，不同 env；不是派生子密钥）**：

- 证据：`WORK_ROUND_EVIDENCE_KEY`（≥16 字符），key = UTF-8 字节；待签 = `host_attested` 去 `hmac` 后的 canonical JSON（键排序、无空白、`ensure_ascii=False`、UTF-8）。字段固定：`protocol="work-round-evidence/1"`, `attested_by="dsh-host-plugin/work-round"`, `call_id`, `exp`, `round_id`, `session`, `criterion`, `path`, `sha256`, `outcome`, `issued_at`，`hmac=HMAC-SHA256(key, body)`。
- 压缩确认：`WORK_ROUND_ATTEST_KEY`（≥16 字符），同一 canonical 规则；字段：`protocol="work-round-compaction/1"`, `attested_by`, `session`, `scope`, `covers`, `round_id`, `summary_sha256`（=summary 文件字节 sha256）, `summary_path`（仓库内相对路径）, `nonce`（确定性、≥8 字符）, `issued_at`, `outcome`。`nonce` 由 round+scope+outcome+summary_sha 派生，重试/重启逐字节一致，Python 按 nonce+字节幂等重放。
**Python 侧的真验签（2026-12-04 新增）**：`kernel/autoresearch/work_round.py` 的 `HostKeyVerifier`
按**同一套** canonical JSON 规则重算 HMAC（`hmac.compare_digest`），并要求：
两个域必须用**不同** secret、每个 secret ≥16 字符、`hmac` 必须是 64 位十六进制、
压缩确认的 `summary_path` 必须是仓库内普通文件且**字节 sha256 与证词相等**。
任何一条不满足 ⇒ `{"verified": False, "reason": …}`，轮次保持 pending。
它只从显式参数 / 环境变量取密钥，⛔ 不读密钥文件、不派生、不签名、不部署。
Host 侧仍用 `core.mjs#buildAttestation` / `signHostAttestedEntry` 签，两侧字段由
`interop.test.mjs`（真实 `research.py` 全链）逐字节对账。

**边界**：工具只核证据真实性/一致性；判据是否真的达成、实验有没有科学意义仍由主 agent/人判定；evidence 存在不等于 scientific success（finish 回执里有 `verificationBoundary` 原话）。

## 轮末增量压缩

- `finish` 执行中 `exec.callId` 还没配对，⛔ 绝不能用 surface 末尾当 `end`；下一个安全点用**真实 finish 调用的配对 tool/result seq** 当 `end`。
- 安全点：`agent/pre-step` → `ctx.compaction.compactIncremental(agent, {end[, after]})`；`agent/status === 'idle'` → `compactIncrementalNow(agent, {end[, after]})`；**mode 严格对应**（turn 不会拿去跑 idle），原服务缺该方法时才用 `incrementalModule.runIncrementalCompaction({ctx: buildHelperContext(ctx),agent,end,owner,after})`。真实 helper（`compaction-basic`）直接读 `ctx.tokenMeter/llm/sessions`，Cordis 没有 optional inject，所以 Host 用 `ctx.get` 组装外观 ctx 再传（经真实 Cordis 取值、不抓全局、不会 without-inject）；缺服务如实报告并保持 pending。
- 返回 `{status:'compacted',result}` 时才核覆盖：`shadowedSeqs` 必须含 `end`，且 finish 之后的 surface 节点必须全部保留，否则不 ack。
- **任何 ack（compacted/overall/retained）之前先 `ctx.sessions.flush(agent.session)`，且必须返回 `true`**；false（没有 durability listener）/抛错/缺方法都保持 pending。
- skip / null / `empty-surface` / `no-new-material` / `unbalanced-boundary` 都**不等于已处理**：不 ack，保持“已结束待压缩”，按次数上限 + 间隔重试（不 busy loop）。唯一例外：整体压缩**成功结束**且其 `shadowedSeqs` 覆盖 finish 结果时才 ack（scope 仍按 round 声明，不冒充整体确认）。
- 唯一允许 `retained`（保留原文）的情形：引擎自己的 typed `IncrementalCompactionNoShrinkError`，且错误携带的 `shadowedSeqs` 真含本轮 `end`；普通错误/按 message 猜的一律不 ack。
- **retained 顺序与持久化**：先把手印（真实 `finishResultSeq` + typed 载荷）**可靠写入** `<stateDir>/retained-boundaries.json`（`acked:false`），写失败就**不 ack**、保持 pending；写成功才 ack，成功后标记 `acked:true`。若 ack 失败，下一次安全点**直接用已保存证明重试 ack，不重复跑摘要**；后续压缩请求带 `after`（引擎从它之后选段）。重载从该文件恢复。
- **after 的作用域**：增量选段对象是整个 session，所以 `after` 取**同一 session 所有工作线**已证明记录里的最大 `afterSeq`（同 session 合法切到另一独立工作线也不会重送旧原文）；⛔ 不跨 session（不同 session 即使共用 state 目录也不继承）。各工作线的 proof 记录仍只用于各自 pending 的重试 ack。
- **清除 retained 边界**：只有 compaction `summary` 与**真实存在且无 error 的 `compaction/end`** 同时覆盖该 `afterSeq` 才算成功覆盖（扫描本 session 所有工作线，不跨 session）；清除时先写盘成功再删内存，写失败保留旧记录并诊断（不假装清掉）。

## 并发边界（如实）

若 `finish` 与其它工具并发（其它 call 在 finish 前、result 在 finish 后），精确 finish 边界无法配对切割：
Host **保持 pending**，不 ack、不**强 retained**；等下一次真实整体压缩覆盖 finish 结果后才解除。宿主可在 finish 前拒绝仍有在途 call
（本版不做，属于宿主策略）；Host 的 `unbalanced-boundary` 负例已测。

## 守卫、工作线与恢复

- 守卫（`ctx.tools.guard`，`inject=['agents','tools']`）**只拦 `work_round begin`**：有未完成轮/待压缩时拒绝开新轮；⛔ 不拦安全停机、读诊断、当前轮修复，也不拦 `resume`（resume 内部核 Python 的 paused 同身份）与 `status/finish/pause`。
- 工作线绑定来自**真实会话历史里成功的 begin receipt**；同一 session 同一 exp 不允许换 workline（防换标签绕过）；跨 exp 开独立线必须 `independent_of=<当前线>` + 独立 `objective`。
- 重载恢复**只认配对成功的结果**：失败的 begin 不绑定；失败的 finish/pause 不让轮“假结束”；成功 pause receipt 恢复为 paused；成功 finish receipt 后轮为已结束。pending 仍以 Python `status` 为准（adopt 时按 finish 回执 + 盘上证据恢复）。
- ⛔ 这里**不**声称任意 shell/本地 write 都物理受控：插件只证明自己这条路径（固定脚本、固定 argv、文件 stdio、双密钥签名）；有 shell 权限的模型仍可能读到本地密钥文件。

## 探针（无模型）

```powershell
# 真实 Cordis 加载 + 真实 Python 互通（都在系统临时目录做，不碰研究专题、不启动 GUI）
node kernel\adapters\dsh-source\dsh-work-round\probe.mjs --release=kernel\adapters\dsh-source\dsh-work-round
# 只做真实 Python 互通
node kernel\adapters\dsh-source\dsh-work-round\probe.mjs --python
```

`--release` 用**发现到的**真实 Cordis 加载冻结目录（`deps.mjs`；环境变量 `WORK_ROUND_CORDIS_MODULE` 可显式覆盖）：验证工具注册（schema 为真实 `defineTool` 编译）、系统提示注入、
守卫挂上、`loaded.json` 落盘、compaction 能力如实报缺（`compactionCapability: missing-incremental`，`incremental.usable:false`，
`originalOverallServiceUntouched:true`，`keyMaterialLogged:false`）。`--python` 在临时 root 跑真实
`begin→pause→resume→finish(无证据 success 必须被拒)`。探针输出不含任何密钥材料。

`loaded.json`（缺省在 `diagnosticsDir`）记录：`pluginCtxCompactionAvailable`（**插件所在作用域**的事实，可能为 false）、
`sessions[]` 每会话的 `compaction.scope`（`agent`/`plugin-context`/`none`）、`constructor.name`、`auto`/`thresholdRatio`（只记这两项白名单，
⛔ 不 dump 整个 config/provider）、`typeof compactIncremental/compactIncrementalNow/compactIfNeeded/compactNow/compactRegion`、
`incrementalModule` 来源与文件 sha256、实际 provider、`helperMissing`（只算 `llm/tokenMeter/sessions` 三个必需服务，
`compaction` 缺失不算缺口）、`overallCompactionService.preserved:true`、
双密钥 env 名（不写密钥）、策略（安全点/边界/覆盖/非收缩/skip/flush/guard/身份/工作线/验证边界）、`mountedSessions`。
真实 preset 把 basic 引擎放在 `cordis:group` + `isolate:{compaction:true}`：**组内服务不向 root/agent.ctx 导出**，
所以插件通过公开 `agentPresets.serviceFor(agent, 'compaction')` 读取该 agent 的引擎，缺失时再查 agent 与插件 context。
只读服务 `ctx.get('workRound')` 提供 `probe([sessionId])`（返回插件作用域事实 + 每会话 scope）、`policy()`、`sessionView(sessionId)`。

## 测试

```powershell
# node 用 PATH 上任意 v22+；python 由 deps.mjs 发现（或 WORK_ROUND_PYTHON 显式指定）
node --test `
  kernel/adapters/dsh-source/dsh-work-round/core.test.mjs `
  kernel/adapters/dsh-source/dsh-work-round/runner.test.mjs `
  kernel/adapters/dsh-source/dsh-work-round/index.test.mjs `
  kernel/adapters/dsh-source/dsh-work-round/cordis-load.test.mjs `
  kernel/adapters/dsh-source/dsh-work-round/interop.test.mjs `
  kernel/adapters/dsh-source/dsh-work-round/install.test.mjs
```

当前 **65 项全过**（0 fail / 0 skip；离线；不联网、不启动服务、不改真实 profile）。
覆盖要点：参数防伪（证据可引用 `call_id`、`session/host_attested` 被拒）、真实配对证据/未配对/早于本轮/错误结果（met 拒、not_met 保留）、产物 sha 不一致、metric 降级、
finish 门、finish 边界用真实结果 seq、覆盖负例（不含 end / 压到 finish 之后）、整体覆盖只认成功结束、skip/null 不 ack、
typed 非收缩才 retained、双密钥签名与证词确定性、工作线换标签、begin 幂等重放、pause/resume、guard 只拦 begin、
finish 并发负例、ack 前 flush 失败/未确认保持 pending、retained 边界 after 与清除、重载只认配对成功回执、
真实 Cordis Context 加载（真实 `@deepseek-ai/cordis`）、真实 built `compaction-basic`（`runIncrementalCompaction` +
`BasicCompactionEngine` 在 `isolate(compaction)` 组内同 scope）、真实 `@deepseek-ai/dsh-tools` 的 `defineTool` 编译、
**真实 `research.py work-round` 全链闭环**（begin → 配对证据 finish → required 进 pending → 同工作线 begin 被拒 →
status 逐字段 → 真 HMAC ack → 下一轮 begin 放行；错域密钥与产物字节不符都被拒且保持 pending）、
安装器 prepare/apply/重复安装拒绝。

Python 侧同口径回归（`python -m unittest`）：

```powershell
python -X utf8 -B -m unittest discover -s tests -p "test_work_round.py"
python -X utf8 -B -m unittest discover -s tests -p "test_r95_compaction.py"
```

本轮实测：`test_work_round.py` **50 项通过**，`test_r95_compaction.py` **16 项通过**（0 fail / 0 skip）。

## 验证边界

- Python 独立回归 127 项通过（2026-12-03 的旧数字；本轮专项见上：50 + 16）。实际部署解释器的轮次专项 47 项通过。
- 压缩后端 303 项通过。Host 最终测试数与部署版本以[验收记录](<acceptance.json>)为准。
- **本轮（2026-12-04）分层边界**：真实模块加载 + 真实 Python 状态机闭环已在本机通过；
  ⛔ 但**没有**在真实 DSH 会话里重新走一遍轮末压缩，也**没有**调用真实摘要模型（不联网、不产生真实压缩）。
  所以「真实会话已加载并生成过一次摘要」仍是 2026-12-03 的旧事实，不因本轮通过而复活。
- 新增绑定限制前，真实会话生成一次增量摘要，并取得持久化后的签名确认。限制后的绑定正例使用隔离夹具验证。
- 多轮旧摘要字节保留、retained 的 `after` 边界、取消和失败恢复有专项回归。真实会话未穷举这些分支。
- 原整体引擎、自动开关、阈值和手动入口已实测保留。未刻意制造真实上下文溢出。
- GUI 匿名请求返回 401，证明服务可达。未验证登录页面刷新。
- 热重载后，已结束但未确认的轮次需要先调用一次 `work_round status` 才恢复自动处理。已确认的轮次不会因此重新压缩。
- 证据核验不等于科学结论。具有任意本地文件权限的进程仍能访问本地签名密钥。
