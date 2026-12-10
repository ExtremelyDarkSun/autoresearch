# kernel/hosts/dsh/plugins/status-review —— 现状页提交/审阅/发布（公开宿主移植版）

> **这是源码，不是「已加载的插件」。** 本目录只把
> `kernel/adapters/dsh-source/dsh-status-review/` 的现成实现接到**公开宿主**的 API 上；
> ⛔ 没有注册进任何 profile、⛔ 没有在真实 Host 上加载过、⛔ 没在授权 ws 上跑过。

## 这一版做什么

主会话在**五类实质事件**发生时调用 `submit_topic_report` 交本轮增量 → 插件经原生
`ctx.subagents.startContinuable` 派一个**真实独立**的 scribe 子会话 → scribe 先 `read` 完必读证据，
再把增量并入整页 `STATUS.md` 并精简（写面**只有**这一个文件）→ 通过且版本未变才发布
`AutoDL实验/框架/state/status_review/<submission-id>/STATUS.md` 快照 → 聊天里只给这份已审快照。

事件口径（`FRAMEWORK_EXPECTATIONS_2026-10-10.md` §11 I11，2026-11-29 用户批准）：
① 重要结果 ② 结论/方向/解释边界实变 ③ 实验实际启动/重要阶段/停跑/替代/结束
④ 真人目标/判据/资源边界实变 ⑤ 真人明确要求报告。普通排错、读日志、轮数、等待、措辞**不单独报**，
同阶段合并成一次；⛔ 不恢复旧的「每轮/每命令写 STATUS」义务。

## 入口是自动 hook（不是只能手动调的 Python 函数）

`apply()` 里注册的接线：

| 事件/面 | 作用 |
|---|---|
| `agent/created` | 给项目根主会话挂状态、拍页面基线；不合格会话不挂 |
| `agent/turn-stopping` | 轮末：正文相对已发布版本有变化才软提示一次（同一版本不重复），并跑用户关注核对 |
| `llm/stream` | 受控出口：未审 `STATUS.md` 链接**就地移除**，正文保留 |
| `agent.ctx.inject(['tools','systemPrompt'])` | 挂 `submit_topic_report` + 执行前 guard（专题写/启动绑定检查、`present` 未审页面拦截）+ 系统提示段 |
| `agent/disposed` / `ctx.effect` | 释放池与会话状态 |

## 复用与端口改动（只有这几处）

逐字节复用（有 sha256 回归，见 `tests/test_r98_status_publication.py`）：
`core.mjs` · `binding.mjs` · `stream.mjs` · `operation-guard.mjs` · `focus-hook.mjs` ·
`focus-events.mjs` · `focus.mjs` · `host.mjs`（来源快照）；
`continuable.mjs`（= `plugins/framework-repair/continuable.mjs`，公开宿主版池）。

`index.mjs` 相对来源只改五处 + 一个测试注入点 + 两个标记字段（文件头 `PORTED-BY` 已逐条列出）：
池换公开版并加 `pool-adapter.mjs`（补 `has()` / `retain(...).unconfirmed`）、删掉只读 scribe provider、
根会话资格在无 `agents.roots()` 时退回 header+`projectMatch`、启动 roster 可选、加载标记加
`portedFrom`/`hostPort`、`defineTool` 可注入。

另外按本树约定收紧启用口径：`config.enabled !== true` 时**不注册**（源实现是「非 false 就开」）。
⛔ 装了插件不等于启用，必须在 profile 里显式写 `enabled: true`。

## 边界（如实）

- 只在**隔离假宿主 + 合成 `topics.sqlite` + 临时专题**上验过（含正例、非事件负例、错绑定、越界写、
  重复成功/失败、证据未读完、长页无损、未审链接、取消）。scribe 的「模型」是夹具驱动的，
  ⛔ 不证明真实模型会按指令改页。
- 真实 Host 加载、profile 登记、真实专题上的端到端交付**都未验**；`loaded.json` 只在运行时由插件自己写，
  源码树里没有（也不该有）。
- 插件自身不是闸：⛔ 不保证模型一定调用 `submit_topic_report`；聊天正文之外的通道不在全路径封锁范围。

## 跑测试

```powershell
node --test kernel/hosts/dsh/plugins/status-review/plugin.test.mjs   # 10 条端到端
python -X utf8 -B tests/test_r98_status_publication.py               # 源码面 + 真跑上面这套
```
