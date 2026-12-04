<!--
GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
PURPOSE: 承载同目录 `package.json` 的文件头（JSON 不支持注释）
ORIGIN: none（本文件；体例沿用 goal-observer / dsh-doc-gap 的 package.json.README.md）
CUMULATIVE-DELTA: 首版。
-->

# package.json（bundle manifest）的文件头

字段含义与安装边界和 `../goal-observer/package.json.README.md` 一致：

- `name` = `@autoresearch/dsh-question-handoff`（私有命名空间，避免与出货包重名）；**本包 `private: true`、未打包未发布**，
  所以它只是 manifest 标识，⛔ 不能当 Loader 的解析键 —— 装载请用本地源码绝对路径（`<ABSOLUTE_PLUGIN_DIR>/index.js`），
  优先交给 `tools/gen-profile-patch.mjs` 按 `pluginPath` 生成。
- `type` = `module`，`exports["."]` = `./index.js`（Host 插件入口，导出 `name` 与 `apply`；本插件不导出 `inject`，
  因为绑定服务按**事件时软查**处理：缺失时 fail closed，而不是让插件卡住不加载）
- `exports["./core"]` / `exports["./scope"]` = 纯逻辑模块，供离线测试与部署侧自检 import（不经过宿主）
- `dsh.bundle.patch` = `./cordis.patch.yml`（**这一行使本目录成为 bundle**，可被 JSON Loader 补丁安装）
- `private: true` 只表示「不误发到公共 npm」，⛔ 不影响它进本地 git 仓库

⚠️ 「可 JSON 安装」只说明 Loader 能插这一行；全链能否工作取决于观察者接口与绑定服务是否就绪 —— 见 [`README.md`](<README.md>)。

安装与三层验收见仓库 `docs/dsh.md`。
