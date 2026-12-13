# tool-catalog —— 可移植宿主命令分类守卫（默认关闭）

本目录只放**分类与接线**这一层：用公开的 `ctx.tools.guard` 在工具执行前看 shell 命令，
只拒绝**可证明的直接高风险**，判不了就放行并记为 `unknown`。
⛔ 不包含工具登记表、`register` / `verify` / `adopt` / `scaffold`、执行器、台账与真机验证 ——
那些属于已独立集成的「工具集基础」，本插件一个都不实现、也不调用。

> 目录名沿用 `tool-catalog`，插件模块名是 `tool-catalog-command-guard`（见 `index.js` 的 `name`）。

## 它挂在哪

| 挂点 | 作用 |
|---|---|
| `ctx.tools.guard`（公开 Host API，执行前） | 只看 `SHELL_TOOLS`（`pwsh/bash/shell/powershell/cmd/exec/run_command`）的 `command`；返回字符串 = 拒绝，返回 `undefined` = 放行 |
| `agent/turn-stopping`（轮末，不阻断） | 本回合有拒绝或 `unknown` 时最多提醒一次；`unknown` 单独成句，绝不并进「高风险被拒」计数 |

**出厂关闭**：`enabled` 缺省为 `false`（字符串 `"true"` 也不算启用）。关闭时**一个 hook 都不注册**：
不挂 guard、不监听轮末、不产生任何提醒。`enabled: true` 才注册；宿主没有 `tools.guard` 时如实退化为「不拦」并告警，不假装守卫已安装。

## 判定表（portable）

| 类别 | 例子 | 结果 |
|---|---|---|
| `controlled` | `python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp … --action … --execute` | 放行（仅这一类受控入口） |
| `preflight` | `python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp … --print-ssh` | 放行 |
| `safety-stop` | `autodl.ps1 power_off` · `safety-stop` · `safety-cancel` · `Stop-Process` · `taskkill` · `shutdown -h` | 放行（M8：停机不等登记） |
| `read-only` | `Get-Content` / `Get-FileHash … \| Format-List` / `Get-Item` / `git status` / `git worktree list` / `git log` / `grep` … | 放行，不报「高风险被拒」 |
| `local-script` | `python -X utf8 -B temp/read_subsession.py …` 这类仓库内 `AutoDL实验/tool/`、`temp/` 的只读分析 | 放行，不计入 `unknown` |
| `direct-power-on` | `autodl.ps1 power_on` · `instance/power_on` · `nocard_on.py` | **拒绝**，给 `launch_preflight → tool_exec` 出口 |
| `direct-remote` | `ssh` / `scp` / `sftp` / `paramiko` | **拒绝**，给「写进计划动作 + `tool_exec`」出口 |
| `topic-launch-script` | 任何**非当前受控入口**的 `.py` 带 `--machine` / `--min-on` / `--serve-lora` 等启动旗标 | **拒绝**，给「受控入口 / 复用已有脚本登记 / 确实没有才 scaffold」三条路 |
| `unknown` | 判不了的普通命令、复杂复合命令 | 放行；轮末只提示**需人工判断**，不暗示高风险 |

两条纪律：**拒绝只用于可证明的直接高风险**；**判不了不硬拦**（`unknown` 只表示判不了，不表示安全）。

## 与源 core 的关系（portable delta）

分类主体从已审源文件**逐字复制**：

- 源：`kernel/adapters/dsh-source/dsh-tool-catalog/catalog-core.mjs` @ `71b4d95d7aac6fee2fd3f9edae1075dc62aaddf4`，L36–L570。
- 未改动的纯函数：`commandOf` / `pythonScriptOf` / `splitClauses` / `extractScriptBlocks` /
  `extractSubstitutions` / `executedScriptOf` / `stripLeadingRedirections` / `localScriptOf`；
  离线夹具会逐字比对（见 `classify-core.test.mjs` 的「portable 复制可核」）。
- 未复制：`gapReport` / `currentEntryState` / `registryCheckCommand` / `scaffold` / `adopt` /
  `ledgerLine` / `ACCEPTANCE_HINTS` / `routeHint`（都不属于「分类这一层」）。

**portable delta（逐条，详见 `classify-core.mjs` 文件头）**：

1. 只读白名单补 `Format-List` / `Format-Table` / `Format-Hex`；源 L40 缺 `Format-List`，会让 `Get-FileHash … | Format-List hash` 被误拒。
2. 新增 git 只读子命令（`status` / `log` / `diff` / `show` / `rev-parse` / `worktree list` 等）；`git worktree add` 等写方向仍按 `unknown` 放行，不冒充只读。
3. ⛔ 删除源的 `eval-launch` 直接放行语义：当前授权只到 `launch_preflight` / `tool_exec`。`exp_launch.py` / `run_eval.py` 不再算受控评测入口；带启动旗标一律按自写启动脚本拒绝（源会凭 `--exp` 放行，等于扩大授权）。
4. 启动旗标硬拒绝只对「非当前受控入口」的脚本生效；`tool_exec` 的 payload（如 `--action power_on`）归执行器内部 gate 管。
5. 复合命令只拒绝含**直接开机 / 直接远端 / 自写启动脚本**的；每段都只读 ⇒ `read-only`；含安全停机 ⇒ `safety-stop`；其余（含受控入口被拼进复合命令）⇒ `unknown` 放行 + 需人工判断。⛔ 不再以 `composite-unlisted` 格式名义拒绝（本层只拒可证明的直接高风险）。
6. 新增精简 `turnReminderText`：`unknown` 单独计数，不会写成「高风险被拒」。

## 边界（不声称做到的事）

- ⛔ **分类放行 ≠ 已审 / 已验证 / 可执行**。本插件只回答「这一层拦不拦」；权限仍由计划动作 + `tool_exec` / `launch_preflight` 与实际审批链决定。
- ⛔ 不是完整 shell parser，不是操作系统隔离；引号/解释器/命令替换等未知语法按现行边界 fail-closed，`unknown` 不表示安全。
- ⛔ 只管**经过工具调用**的 shell 命令；用户自己开终端、别的进程不在此列。
- ⛔ 不注册任何工具（没有 gap / scaffold / register / verify / adopt 工具）；不写台账文件；不调用模型；不发外部通知（唯一通知是同会话轮末最多一次 `steer`）。
- ⛔ **真实 Host 运行未验**：本仓库只做了 fake 宿主接线夹具 + 真实 Cordis 的**仅加载**验证；`loaded` ≠ hook 挂上，也 ≠ 新 handler 生效。

## 配置

| 字段 | 缺省 | 说明 |
|---|---|---|
| `enabled` | `false` | 只有布尔 `true` 才启用；关闭时 0 hook |
| `logLevel` | `info` | `debug` / `info` / `warn` / `error`，只影响本插件日志 |

## 离线验收（窄，不跑全仓）

```powershell
node --test kernel/hosts/dsh/plugins/tool-catalog/classify-core.test.mjs `
  kernel/hosts/dsh/plugins/tool-catalog/index.wiring.test.mjs `
  kernel/hosts/dsh/plugins/tool-catalog/cordis-load.test.mjs
```

- `classify-core.test.mjs`：5 个当前合法门类逐项正反控、只读扩展、读文件正文不误伤、直接高风险与启动旗标仍拒、payload 文件名不冒充受控入口、复合命令不漏、`unknown` 统计不混、portable 复制逐字可核。
- `index.wiring.test.mjs`：默认关闭 0 hook、`enabled:true` 才挂公开 `tools.guard`、非 shell 零分类、拒绝理由带出口、`unknown` 不计入高风险、同回合最多一次提醒、异常退让、dispose 释放。
- `cordis-load.test.mjs`：真实 `@deepseek-ai/cordis` 的**仅加载**验证（无则跳过）；不代表真实 Host 行为。

规则正文仍以 `AutoDL实验/框架/TOOL_CATALOG.md` 为准；本插件只是分类层，冲突时以那份为准。
