<!--
GENERATED-BY: portable synchronization (DSH agent, 2026-11-13 +08:00)
LAST-EDIT: 2026-12-07（0.3.0：默认 continuable，files/exports 含续接两模块）
PURPOSE: 承载同目录 package.json 的文件头（JSON 不支持注释），并说明每个字段为什么这么填。
ORIGIN: install/dsh-goal-observer/package.json 的部署版（2026-11-13 读码），按公开仓库的包名/目录重写
CUMULATIVE-DELTA: 2026-12-07 对齐 0.3.0：默认续接入口、显式 stateless、续接两模块进 files/exports。
  首版：去掉部署版的 peerDependencies 与绝对版本锁定（公开仓库不假设本机 DSH 版本）；
  入口由部署版 index.mjs 保持；新增 exports["./core"] 方便离线自检按路径导纯函数；files 只列运行期文件。
-->
# package.json（DSH bundle manifest）的文件头

本文档描述同目录 `package.json` 的字段（JSON 不支持注释）。当前版本 **0.3.0**：默认 `mode: continuable`
（续接包装 + 真 SDK 由 `observer-continuation.mjs` / `continuable.mjs` 提供），显式 `mode: stateless` 才直调。

| 字段 | 值 | 说明 |
|---|---|---|
| `name` | `@autoresearch/dsh-goal-observer` | 公开仓库的包名；部署配置既可按包名挂，也可按目录绝对路径挂。 |
| `version` | `0.3.0` | 相对 0.2.0：默认续接入口、显式 stateless、identityPath/profileDir、续接诊断与卸载身份报告。 |
| `description` | 中文一句 | 说明「为带前缀的原生 goal 生成观察指令、默认续接、只追加、失败继续、绝不暂停、通知默认关闭」。 |
| `type` | `module` | 入口是 ESM（`index.mjs`）。 |
| `main` / `exports["."]` | `./index.mjs` | 宿主 Loader 加载的入口；导出 `name`、`inject`、`apply`。 |
| `exports["./core"]` | `./observer-core.mjs` | 纯函数核心，供离线自检直接导入。 |
| `exports["./continuation"]` | `./observer-continuation.mjs` | 续接接线层，供离线测试/诊断直接导入（默认入口用动态 import）。 |
| `files` | 运行期文件 | 含 `index.mjs` · `observer-core.mjs` · `observer-continuation.mjs` · `continuable.mjs` · `cordis.patch.yml` · 两份 README。 |
| `dsh.bundle.patch` | `./cordis.patch.yml` | 安装器读这个补丁模板；模板出厂 `enabled: false`。 |
| `engines.node` | `>=20.3` | `AbortSignal.any` 从 Node 20.3 才加入；20.0/20.1/20.2 会直接不可用。另用到 `AbortSignal.timeout` / `toReversed`。 |
| `license` | `MIT` | 与公开仓库一致。 |

⛔ 不写死任何本机路径、聊天 ID、话题、会话身份；这些值只能来自部署侧配置或部署侧通知脚本。
