<!--
GENERATED-BY: portable migration from kaggle-context candidate
LAST-EDIT: 2026-12-15 20:25 +08:00，注明 workspace-host 可选入口与实际 SDK 不自动消费。
PURPOSE: 说明 kaggle-context 的独立接入、停用方式、作用域、workspace-host 可选入口与安全边界。
ORIGIN: kernel/hosts/dsh/plugins/kaggle-context（自包含模块）
CUMULATIVE-DELTA: 首版：默认关闭的局部 provider、loadKaggleInstructions 集成入口与便携离线测试说明；可选接入 workspace-host 的 kaggleContext 开关，仅通过工作区服务 api.loadInstructions 显式调用。
-->

# kaggle-context

独立、可选、默认关闭的「预算前指令减负」模块。它不依赖或修改其它插件、真实配置、规则文件，也不拦截全局 `fs` 或注册任何宿主监听。

`workspace-host` 在 `kaggleContext=true` 时会在当前工作区服务上提供
`api.loadInstructions(originalLoader, options, fs)` 供宿主显式调用；关闭时该入口不存在。
**实际 DSH SDK 没有按工作区注入指令加载的公共点，不会自动消费这个入口**；未接线时不能据此声称当前会话已加载或已减负。

## 接口

```js
import { loadKaggleInstructions, createBudgetPrefixProvider } from './index.mjs'

// 上层传入真实加载函数、选项、只读 fs provider；enabled 默认 false
const rendered = await loadKaggleInstructions(
  loadBaselineInstructions,
  { cwd: projectRoot, dshHome, projectRoot, maxBytes: 65536 },
  fs,
  false,
)

// 需要运行时启停时用局部 provider（不影响原 fs）
const provider = createBudgetPrefixProvider(fs, { enabled: false, projectRoot })
provider.setEnabled(true)
```

- `loadKaggleInstructions(loadBaselineInstructions, options, fs, enabled = false)`：`options.projectRoot` 必须是非空绝对路径；在本地包装只读 `resolve`/`stat`/`streamText` 后交给传入的加载函数。关闭时逐字委托原 `fs`。
- `createBudgetPrefixProvider(fs, options)`：默认关闭；`setEnabled(bool)` 可切换，停用后先前取得的包装 target 也会解包回原对象再委托。
- 供测试或上层复用的纯函数：`reduceMaintenanceHeader`、`classifyInstructionPath`、`INSTRUCTION_SCOPES`。

## 处理范围与减负语义

只处理指定 `projectRoot` 下的四个白名单相对路径：`AGENTS.md`、`AutoDL实验/AGENTS.md`、`AutoDL实验/框架/AGENTS.md`、`Kaggle平台/AGENTS.md`。全局规则、未知/归档/本地文件、项目外路径及 realpath 指向项目外的链接一律原样透传。

仅当文件开头是 `<!--` 加换行并以 `-->` 结束，且维护注释头带齐 `GENERATED-BY`、`LAST-EDIT`、`PURPOSE`、`ORIGIN`、`CUMULATIVE-DELTA` 五项（各一次且非空）时，才在 `streamText` 的单次可取消数据流中去掉该注释头；正文是从 `-->` 之后开始的逐字后缀，残缺或意外格式回退原文。`stat` 始终委托原 provider 并保留原始 `size`/`version`，不预读正文，也不改写任何源文件。

## 边界

本模块只减少渲染预算前的字节占用，不改变规则正文、读取义务或安全约束，也不保证所有正文都能塞进 `maxBytes`。维护头字段格式见仓库 [`kernel/contracts/doc_maintenance.md`](../../../../contracts/doc_maintenance.md)。

## 离线测试

在模块目录运行：

```sh
node --test kaggle-context.test.mjs
# 可选：验证真实参考 SDK（路径由环境变量提供，不写死盘符）
KAGGLE_DSH_SDK_ROOT=<SDK_ROOT> node --test kaggle-context.test.mjs
```

核心测试只用临时目录中的合成数据和仓库 `project/` 模板；未提供 SDK 根时只有可选 SDK 联动用例跳过。
