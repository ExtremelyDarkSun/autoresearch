<!--
GENERATED-BY: plan-author 移植（agent，主会话指派）
LAST-EDIT: 首次移植版本
PURPOSE: 承载同目录 `package.json` 的文件头（JSON 不支持注释），并说明「本包为什么没有 cordis.patch.yml」
ORIGIN: 体例与 kernel/hosts/dsh/plugins 下其它插件一致
CUMULATIVE-DELTA: 首版。
-->

# package.json（插件包 manifest）的文件头

| 字段 | 值 | 判据 |
|---|---|---|
| `name` | `@autoresearch/dsh-plan-author` | 独立命名空间，避免与出货包重名 |
| `type` | `module` | 按 ESM 加载 |
| `main` / `exports["."]` | `./index.mjs` | 插件入口；另导出 `prompt` / `result` / `install` 便于复用与测试 |
| `files` | 见文件 | 发布白名单：`continuable.mjs` 是**绑定依赖**，必须一起带，否则插件装上也拿不到续接池 |
| `license` | `MIT` | 通用开源许可 |

**`cordis.patch.yml` 是什么**：本目录带一份**模板**（出厂 `enabled: false`，`name` / `projectRoot` / `profileDir`
全是占位符），说明这个插件项长什么样。实际装载走生成的加载配置（`kernel/hosts/dsh/tools/gen-profile-patch.mjs`
的 `plan-author` 分支，显式 `pluginPath`）；⛔ 模板本身不会自动生效，也不含任何实例路径。

**为什么没有 dependencies**：唯一的宿主依赖 `@deepseek-ai/dsh-tools`（`defineTool`）由宿主 profile 在运行期解析，
不锁版本、不进本仓库；续接池实现以**同目录 `continuable.mjs`** 形式随包交付（见 `README.md` §2）。

安装、配置、验收与未验证项见同目录 `README.md`。
