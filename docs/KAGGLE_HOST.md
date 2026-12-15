<!--
GENERATED-BY: kaggle_host installer lane (2026-12-15 +08:00)
LAST-EDIT: 2026-12-15 20:25 +08:00，补充 --kaggle-context/--kaggle-tool-view 两个默认关闭的可选开关与真实边界。
PURPOSE: 说明 tools/kaggle_host.py 只创建独立新工作区并生成 workspace-host 八组件正式片段的边界、两步用法、两个可选开关与真实离线探针验证。
ORIGIN: research.py init/layout-check、kernel/autoresearch/work_round.py inspect-storage、kernel/hosts/dsh/tools/gen-profile-patch.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs、kaggle-context/kaggle-tool-view 插件。
CUMULATIVE-DELTA: 首版重写：移除整树冻结、v2 manifest、land/rollback 与未发布落盘入口；只保留「生成片段 → 部署方既有授权装载」两步。新增 kaggleContext/kaggleToolView 两个独立布尔开关（默认关，不新增八组件列表项）；明确 kaggleContext 仅提供工作区局部入口，实际 SDK 不自动消费，需宿主显式调用 workspace-host 服务上的 loadInstructions。
-->

# Kaggle workspace-host 八组件片段生成

`tools/kaggle_host.py` 只做两件事：为全新空目录建立独立工作区（或对已由 `research.py init`
建立的工作区做只读校验），并在全新的 `--out` 目录写出一个 `workspace-host` **正式片段**
`fragment.yml`。片段复用仓库自带的
[gen-profile-patch.mjs](../kernel/hosts/dsh/tools/gen-profile-patch.mjs) 生成八组件配置，
插件入口为 [workspace-host](../kernel/hosts/dsh/plugins/workspace-host/index.mjs)。

## 适用边界

- `frameworkRoot` 直接取本工具所在仓库根（已选版本）。请使用专用、固定版本的独立 clone，
  **不要复制整棵工作树**，也不要让本工具指向其他版本的框架目录。
- 只写两种新东西：`--project-root` 指向的新工作区，以及 `--out` 指向的新目录里的
  `fragment.yml`；`--sdk-profile-dir` 只用于解析 SDK，工具不写入它。
- 拒绝写入仓库内、已有 profile、用户 `.dsh`、`DSH_HOME` / `DSH_PROFILE_DIR` 指向处、
  DSH SDK 根或真实部署路径。`--out` 必须不存在，且不得与工作区或 SDK profile 互相嵌套。
- 片段生成不等于已加载：不修改任何现有 profile，不启动宿主，不写加载回执，不继承绑定授权
  （不生成 `installationNonce`），也不验证模型行为。
- 已有工作区只做只读校验：`research.py layout-check` 与
  `research.py work-round inspect-storage`，校验前后状态文件摘要必须一致。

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
     [--kaggle-context] [--kaggle-tool-view]
   ```

   成功时 stdout 输出一行 JSON：`ok: true`、`status: fragment-ready-not-loaded`、
   `host_loaded: false`、`model_behavior_verified: false`，并给出 `fragment` 与其
   `fragment_sha256`；`kaggle_context` / `kaggle_tool_view` 回报本次是否透传两个开关。
   拒绝或失败输出 `ok: false` 且退出码为 `2`。

2. 人工复核 `fragment.yml` 后，交由部署方既有安装/授权流程装载到目标 profile；装载与三层
   验收按 [docs/dsh.md](dsh.md) 执行。本工具不执行装载，也不提供未发布的落盘或回退命令。

旧版本恢复：使用原版本的独立仓库，加上改动前的原配置备份，走部署方既有授权流程；
不要用本工具或测试结果替代真实回退。

## 两个可选开关（默认关闭）

`workspace-host` 仍是八组件配置，`kaggleContext` 与 `kaggleToolView` 是两个独立布尔开关，
**不是**组件列表项，不改变默认生成配置；省略时生成器不写入这两个键，显式值必须是布尔值，
由 `gen-profile-patch.mjs` 原样写入，Python CLI 用 `--kaggle-context` / `--kaggle-tool-view`
透传（默认关闭）。

### `kaggleContext`

打开后，工作区作用域服务（`ctx.get(workspaceHost_<hash>)`）提供
`api.loadInstructions(originalLoader, options, fs)`（三个参数：真实加载函数、选项对象、只读 fs
provider）。它只在当前工作区绝对根下，对四个白名单规则文件
（`AGENTS.md`、`AutoDL实验/AGENTS.md`、`AutoDL实验/框架/AGENTS.md`、`Kaggle平台/AGENTS.md`）
在交给真实 `loadBaselineInstructions` 之前用局部 provider 减掉完整的五元素维护注释头；不拦截
全局 `fs`，不改源文件，另一个工作区不受影响。`options.projectRoot` 若给出必须等于当前工作区
绝对根，`options.cwd` 若给出必须在当前工作区绝对根内；省略 `projectRoot` 时由入口补为当前
工作区根。

**重要边界：实际 DSH SDK 的 `packages/context/agent-instructions/lib/index.js` 没有按工作区
注入的公共点**（其插件在自己的作用域读取 `ctx.get("fs")`，直接调用内部
`loadBaselineInstructionSet`），因此 **SDK 不会自动消费**这个入口。宿主必须显式调用
`api.loadInstructions(loadBaselineInstructions, options, fs)` 并把返回结果用于会话；未接线时
不能声称当前会话已加载或已减负。卸载时入口失效，尚未结束的局部 provider 会被停用并回到原 fs；
已返回的渲染文本不会追溯改写。

### `kaggleToolView`

打开后，`workspace-host` 在其作用域内真实 Cordis `ctx` 上为符合条件的工作区根代理建立
`kaggle-tool-view` 投影（监听 `system-prompt/assemble`），并在 `agent/created` 时支持晚注册
代理。绑定仍由投影模块限定：显式目标 agent/session、`agent.session.header.cwd` 等于当前
工作区绝对根、仍在 `agents.roots()` 中、且 `sandboxPolicy.resolve({ session })` 为
`danger-full-access`；workspace-host 另外只接受非 subagent、无 parentSession、depth 0 的根
代理，并在配置了显式会话清单（`goalObserver.rootSessionIds`）时只选择清单内会话。满足条件时
仅从 `pwsh`/`bash`/`write`/`edit` 的展示副本中整对移除可选的 `sandbox_permissions` 与
`justification`，不改真实参数、权限、审批或执行器。卸载时撤销监听并恢复原样。

## 真实离线探针验证

在仓库根运行（只需一条命令）：

```text
node tools/probe_kaggle_host.mjs --runtime-root <DSH根>
```

探针默认在系统临时目录新建隔离 runDir（也可用 `--out` 指定，但会拒绝仓库、真实配置与
部署路径），调用 `tools/kaggle_host.py` 完成空工作区初始化与 `fragment.yml` 生成，再把片段
**按字节原样**装到全新隔离测试 profile，由真实 DSH SDK Loader 加载八组件与七工具，检查
作用域、卸载，并在另一进程重启后确认 workspace-host 消失。全程离线、不调用真实模型、
不启动桌面、不读写真实 profile。

注意：测试里的卸载与重启验证只说明隔离测试 profile 上的加载/卸载行为，
**不等于真实回退**；真实回退仍走部署方既有授权与原配置备份。
