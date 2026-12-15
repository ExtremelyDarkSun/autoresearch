<!--
GENERATED-BY: portable migration from kaggle-tool-view candidate
LAST-EDIT: 2026-12-15 20:25 +08:00，注明 workspace-host 的可选自动绑定与卸载撤销。
PURPOSE: 说明 kaggle-tool-view 的显式绑定接入、workspace-host 可选开关、撤销方式与边界。
ORIGIN: kernel/hosts/dsh/plugins/kaggle-tool-view（自包含模块）
CUMULATIVE-DELTA: 首版：默认不挂载，仅显式目标且 full access 时投影，支持 unbind 与可移植离线测试；workspace-host 可在 kaggleToolView=true 时为符合作用域/会话/cwd/权限条件的根代理绑定并在卸载时撤销。
-->

# kaggle-tool-view

默认不挂载，不注册任何监听；只有调用方显式 `bind({ projectRoot, target })` 后，才监听 `system-prompt/assemble`，只对**明确指定目标**且运行在 `danger-full-access` 下的工具展示副本做减负。`unbind()` 或 `bind` 返回的函数可完全撤销。

`workspace-host` 在 `kaggleToolView=true` 时会调用本模块，为符合条件的工作区根代理（配置了显式会话清单时只限清单内会话，cwd 等于工作区绝对根，非 subagent/子会话）绑定投影，并在 `agent/created` 时处理晚注册代理，卸载时撤销；开关默认关闭，关闭时不创建投影、不注册监听。

```js
import { createProjection } from './index.mjs'

const projection = createProjection(ctx) // 此时不注册监听
const off = projection.bind({ projectRoot, target: mainAgent })
off() // 或 projection.unbind()；重复 bind 抛 KAGGLE_TOOL_VIEW_ALREADY_BOUND
```

## 生效条件

只有同时满足以下条件，才从 `pwsh` / `bash` / `write` / `edit` 的展示副本中**整对**移除 `sandbox_permissions` 与 `justification`：

- 组装事件的 `agent` 就是绑定的 `target`，且仍是 bind 时的同一 session（`id` 与 `header.id` 一致）；
- `agent.session.header.cwd` 是绝对路径且等于 `projectRoot`（Windows 大小写不敏感，相对/缺失 cwd 视为非目标）；
- `ctx.get('agents').roots()` 包含该 agent；
- `ctx.get('sandboxPolicy').resolve({ session })` 返回 `mode === 'danger-full-access'`；
- 目标工具的 `properties` 中两个字段都有明确有效声明，`required` 是显式字符串数组且二者均不在其中，`parameters` 与字段声明均不含 `$ref`/`allOf`/`anyOf`/`oneOf`/`not`/`if`/`then`/`else`/`dependentRequired`/`dependentSchemas`/`dependencies`/`patternProperties` 等组合约束。

任一条件不满足、只有单个字段、字段必填、schema 畸形或服务抛错时一律原样返回。`next` 恰好调用一次且异常原样透传；等待 `next` 之后重新核对绑定、身份、roots 与策略。只生成新的展示对象，不修改原件、真实调用参数、权限审批或执行器，也不做全局 patch。

## 离线测试

在模块目录运行：

```sh
node --test projection.test.mjs
# 可选：验证真实 system-prompt / sandbox-policy SDK（路径由环境变量提供）
KAGGLE_DSH_SDK_ROOT=<SDK_ROOT> node --test sdk.test.mjs
```

核心测试使用纯内存夹具；SDK 用例仅在提供路径时运行，路径缺失会明确校验失败。
