# kernel/hosts/dsh/plugins/status-review —— 现状页提交/审阅/发布（公开宿主移植版）

> **这是源码，不是「已加载的插件」。** 本目录只把
> `kernel/adapters/dsh-source/dsh-status-review/` 的现成实现接到**公开宿主**的 API 上；
> ⛔ 没有注册进任何 profile、⛔ 没有在真实 Host 上加载过、⛔ 没在授权 ws 上跑过。

## 便携工作区绑定（2026-12-13）

`databasePath` 与 `pythonExecutable` 必须同时显式给出绝对路径。
准备工具按工作区模式生成权威库路径，默认仍关闭本插件。
报告工具、负责人检查、scribe 保留与用户关注检查共用这一读取器。
它复用 `topic_binding.py` 的只读事务、路径限制与结构检查。
每次调用重读当前任期，不创建库，不迁移，也不缓存旧负责人。
同步守卫使用文件 stdio，不要求命名管道。每次查询最多 15 秒。
查询期间占用宿主事件线程；本地测试不能证明真实并发延迟。
不配置这两项时，仅为原项目兼容而保留旧 `binding.mjs`。
`loaded.json` 的 `bindingBackend` 区分两种实际接线。

已增加合成便携运行库经真实 Python 查询后进入报告发布链的回归。
真实 Host、真实模型与既有研究会话仍需另验。

## 这一版做什么

主会话在**五类实质事件**发生时调用 `submit_topic_report` 交本轮增量 → 插件经原生
`ctx.subagents.startContinuable` 派一个**真实独立**的 scribe 子会话 → scribe 先 `read` 完必读证据，
再把增量并入整页 `STATUS.md` 并精简 → 通过且版本未变才发布
`AutoDL实验/框架/state/status_review/<submission-id>/STATUS.md` 快照 → 聊天里只给这份已审快照。

事件口径（`FRAMEWORK_EXPECTATIONS_2026-10-10.md` §11 I11，2026-11-29 用户批准）：
① 重要结果 ② 结论/方向/解释边界实变 ③ 实验实际启动/重要阶段完成/停跑/替代/结束
④ 真人目标/判据/资源边界实变 ⑤ 真人明确要求报告。普通排错、读日志、轮数、等待、措辞**不单独报**，
同阶段合并成一次；⛔ 不恢复旧的「每轮/每命令写 STATUS」义务。

## 写面限制（执行前，不是事后比对）

scribe 是**可写**子会话，但写面被钉成**本次绑定的那一份 `STATUS.md`**，分三层，任一不过都不发布：

0. **任务提示直接给出真实绝对路径**：`reviewPrompt` 同时写明项目内相对路径与本次绑定的真实绝对路径，
   要求 `write`/`edit` 的 `file_path` 逐字原样使用，不得拼写、翻译或改写目录名；执行前拒绝文案也回指
   同一真实路径。这样 scribe 不必自己把中文目录名转写成绝对路径（2026-12-24 线上曾出现把「实验」写成
   `Experiment` 的错路径，被拒后本轮审计仍判不发布）。该作业书生成逻辑变化同步换了
   `REVIEW_TOOL_REVISION`，旧失败缓存因此可重新审阅；写面与审计判据本身未放宽。

1. **执行前路径约束（这是「不能真的改」的落点）**：派 scribe 之前，插件把专题目录与现状页都解析成
   **真实绝对路径**（解析结果 ≠ 声明路径，例如目录或页面是符号链接 ⇒ 本轮**不派** scribe）；
   这个路径作为本次 run 的 `writeScope` 交给池，池在 `agent/created`（**首队列释放之前**、即第一条模型
   请求之前）把写面 guard 挂到 scribe 子会话自己的 scope 上。scribe 的每次 `write`/`edit` 在执行**前**
   被核验：参数里所有像路径的字段（`file_path` / `path` / …）解析后的真实文件必须**就是**那一个文件，
   否则直接返回拒绝文案，工具**不执行**。`scope` 装不上 guard，或池的 `guardExec` 不是函数 ⇒
   **当场抛错、该子会话不启动**（⛔ 不「先跑起来再补挂」）。写目标只在本次 run 内有效，`finally` 清空 ⇒
   换专题续接同一个 child 不会残留前一次授权，空闲期的写调用按「没有已核目标」拒。
2. **执行后写调用审计**：本轮所有 `write`/`edit` 的 tool call 都要核一遍目标，**不看页面有没有变**
   （页面一字节没动、只试着写过别的专题，也照样算越界）。目标不可核（参数解析不了、缺字段、层级过深）
   同样拒发布。页面变了却没有任何写调用可核，也拒发布（宿主裁剪事件时会被这条挡下）。
3. **专题目录比对兜底**：`topicDir` 顶层除 `STATUS.md` 外的文件被动过 ⇒ 不发布。这条只针对
   **绕过工具层**的改动（见下面边界）。

⛔ 没放宽：工具面仍是 5 个（`read`/`glob`/`grep`/`write`/`edit`，**没有 shell、没有任意外部 exec**），
`workspace-write` 沙箱不变，`edits` 必填、四类阻断、真实 `read` 核验、快照不可覆盖、未审链接拦截、
安全停机不等待审阅全部不变。父会话自己的执行前 guard（专题绑定检查 + `present` 未审页面拦截）不受
scribe 写面策略影响。

## 边界（如实）

- **guard 只覆盖工具层**。scribe 若绕过 `write`/`edit`、自己跑 Node/脚本直接改文件，执行前约束拦不到：
  专题目录**顶层**的改动还能被第 3 层发现，**目录之外**（别的专题、研究代码）的这类直接落盘
  **不检测**。⇒ 本插件不声称「隔离了所有 Node」。`write-guard.test.mjs` 里有一条专门的边界探针，
  保留这种直接副作用并断言它确实不被拦，避免把检测不足讲成隔离。
- **真实 Host 未验**：子会话 scope 上的 `tools.guard` 在真实宿主是否作用于该子会话自己的工具执行、
  同一 scope 多个 guard 的执行顺序、真实模型 scribe 会不会越界写 —— 都**未验**。本目录所有绿色只来自
  隔离假宿主（假宿主按宿主语义**真的在执行工具前调用 guard**）。真实 Host 加载、profile 登记、
  授权 ws 上的端到端交付**都未验**。
- 只在**隔离假宿主 + 合成 `topics.sqlite` + 临时专题**上验过。scribe 的「模型」是夹具驱动的。
- **失败去重缓存是 memory-only**：同一插件实例内，相同失败输入返回原失败；热重载/重启后不承诺恢复
  （`loaded.json` 的 `failureCachePersistence` 已自报）。已通过一侧可复用持久 `receipt.json`。
  ⛔ 没有为此新增持久失败台账。
- `host.mjs` 里的 `FORBIDDEN_TOOLS`（含 `write`/`edit`）是删掉「只读 scribe provider」后的**死常量**：
  `host.mjs` 要与源快照逐字节相同、不能改，读码时不要把它当成「scribe 仍被禁写」。
- 插件自身不是闸：⛔ 不保证模型一定调用 `submit_topic_report`；聊天正文之外的通道不在全路径封锁范围。

## 入口是自动 hook（不是只能手动调的 Python 函数）

`apply()` 里注册的接线：

| 事件/面 | 作用 |
|---|---|
| `agent/created` | 给项目根主会话挂状态、拍页面基线；不合格会话不挂。**scribe 子会话**在这里装上写面 guard |
| `agent/turn-stopping` | 轮末：正文相对已发布版本有变化才软提示一次（同一版本不重复），并跑用户关注核对 |
| `llm/stream` | 受控出口：未审 `STATUS.md` 链接**就地移除**，正文保留 |
| `agent.ctx.inject(['tools','systemPrompt'])` | 挂 `submit_topic_report` + 执行前 guard（专题写/启动绑定检查、`present` 未审页面拦截）+ 系统提示段 |
| `agent/disposed` / `ctx.effect` | 释放池与会话状态 |

## 复用与端口改动

逐字节复用（有 sha256 回归，见 `tests/test_r98_status_publication.py`）：
`core.mjs` · `binding.mjs` · `stream.mjs` · `operation-guard.mjs` · `focus-hook.mjs` ·
`focus-events.mjs` · `focus.mjs` · `host.mjs`（来源快照）。

`continuable.mjs` 是**唯一端口化的复用件**（源自 `plugins/framework-repair/continuable.mjs`）：
不再逐字节相同，但 delta **有界**——只允许两个函数签名各加一个可选参数（`guardExec` / `writeScope`）
＋插入写面约束那几行。Python 测试逐行白名单核这件事，并另有一组断言要求公开副本里所有含
**身份/停止/权限语义**（`restrict`、工具名 guard、`requireReadOnly`、墓碑与 `UNCONFIRMED_STOP`、
`NO_REPLACEMENT`、`carriedBudget`…）的行**逐字仍在**插件副本里。

`index.mjs` 相对来源的端口改动见文件头 `PORTED-BY` / `LAST-EDIT`（含 r105 的写面改动）。
另按本树约定收紧启用口径：`config.enabled !== true` 时**不注册**（源实现是「非 false 就开」）。
⛔ 装了插件不等于启用，必须在 profile 里显式写 `enabled: true`。

## 跑测试

```powershell
node --test kernel/hosts/dsh/plugins/status-review/plugin.test.mjs        # 11 条端到端（写面/去重/无损/出口/取消）
node --test kernel/hosts/dsh/plugins/status-review/write-guard.test.mjs   # 10 条写面限制（含池的安装时机与换 target）
python -X utf8 -B tests/test_r98_status_publication.py                    # 源码面（含 delta 有界 + 语义保留）+ 真跑上面两套
```
