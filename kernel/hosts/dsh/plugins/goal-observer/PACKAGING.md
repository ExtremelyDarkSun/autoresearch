<!--
GENERATED-BY: portable synchronization (DSH agent, 2026-11-13 +08:00)
LAST-EDIT: 2026-12-11（r159 更正）：边界段原写「本文件与 package.json.README.md 都在 files 之外」是事实错误——
           `package.json.README.md` 在 `files` 内（改它会改变重打包内容），只有本文件不在；正文改为按实测表述
PREVIOUS-LAST-EDIT: 2026-12-11（r157 纯文档）：不再复述静态文件清单，改为指向同目录 package.json.files 作为唯一权威；
           说明「入口的相对依赖（静态 import 与运行期动态 import）都要进包」；补同目录 packaging.test.mjs
           的独立目录正例/负例；保留 tgz 解压逐文件核验要求与「未安装」边界
PREVIOUS-LAST-EDIT-2: portable synchronization (DSH agent, 2026-11-13 +08:00)
PURPOSE: 记录观察者 Host 插件如何从源码可重建地打包，以及如何校验包内容。
ORIGIN: install/dsh-goal-observer/README.md（部署版只有固定 tgz + 机器特定验收器；这里改成源码重建）
CUMULATIVE-DELTA: 2026-12-11（r159）更正边界段事实：`package.json.README.md` 在 `files` 内（改它会改变重打包内容），
          本文件不在；已存在的 tgz 只对应其打包快照，不能当作当前源码与说明的产物。
PREVIOUS-CUMULATIVE-DELTA: 2026-12-11（r157）正文口径修正：打包文件清单以 package.json.files 为唯一权威（本文不再复制静态列表），
          收录判据是「入口的所有相对依赖（静态与动态 import）都进包」；验收正反例由同目录 packaging.test.mjs 固化。
PREVIOUS-CUMULATIVE-DELTA-2: 首版。明确三件事：只打 package.json files 列表；manifest.json 无时间戳；没有 npm 时不假装成功。
-->
# 打包（可重建）

本目录**不提交 tgz**。需要安装包时，从源码重建：

```powershell
$node = (Get-Command node).Source
cd kernel\hosts\dsh\plugins\goal-observer
& $node pack.mjs                 # dist/<包名>-<版本>.tgz + dist/manifest.json
& $node pack.mjs --manifest-only # 只生成逐文件清单，不调 npm
& $node pack.mjs --verify        # 用 dist/manifest.json 重新核对源码
```

## 打进去的文件

具体清单以**同目录 `package.json` 的 `files` 数组为唯一权威**（`pack.mjs` 也只读它，外加 `package.json` 本身）。
本文件**不再复述静态列表**：以前这里手抄过一份清单，随后与 `files` 漂移，反而误导。

收录判据不是「看起来像运行期文件」，而是**入口 `index.mjs` 的每个相对依赖都必须进包**：

- 入口既有**静态** `import`（如 `./observer-core.mjs`、`./observer-continuation.mjs`、`./ask-lifecycle.mjs`、
  `./question-handoff-provider.mjs`、`./observer-turn-queue.mjs`、`./question-notifier.mjs`），
  也有运行期**动态** `import`（`./observer-continuation.mjs`、`./continuable.mjs`、`./question-notifier.mjs`）；
- 两类都必须进包，改动 `index.mjs` 的 import 时要同步改 `files`；
- 漏一个的后果是「源码目录测试全绿、安装包加载即失败」（r153 的 `ask-lifecycle.mjs` 就是这样漏的）。

⛔ 不打 `node_modules/`、`dist/`、任何 `*.test.mjs`、`PACKAGING.md`、`pack.mjs`。测试留在仓库里跑，不往包里加测试。

同目录 `packaging.test.mjs` 把这条判据固化成回归（不读共享 Host/profile，全部用自建临时夹具）：

- **正例**：按 `files` 清单把包复制到一个独立临时目录，对**副本里的** `index.mjs` 真实 `import` 并 `apply`；
- **负例**：再复制一份、删掉其中的 `ask-lifecycle.mjs`，要求 import 报 `ERR_MODULE_NOT_FOUND` 并点名该文件——
  保证这条回归在清单回退时真的会红。

## 完整性口径

- `dist/manifest.json` 记录每个文件的相对路径、字节数、`sha256`，以及 `integrity`（对 `files` 数组再做一次 sha256）。
- **同一份源码 ⇒ 同一份 manifest.json**（脚本不写时间戳）。
- tgz 的字节可能随 npm/压缩实现变化，**不要把 tgz 的 sha256 当唯一真相**；以 manifest 的逐文件哈希为准。
- 需要复核时跑 `node pack.mjs --verify`；新增/删除/改动任何一个被打包文件都会报出来。
- ⚠️ `files`/`exports` 清单本身**不是**实际包内容证据。验收必须：解开 tgz → 逐项核对依赖文件存在、
  且每个文件的 `sha256`/字节数与 `dist/manifest.json` 一致 → 再从**解压目录**真实 `import` 入口跑一次
  （离线假宿主/ fake facade 即可）。清单一致只是必要条件，不是充分条件。

## 边界

- 运行与打包都要求 **Node >= 20.3**（`AbortSignal.any` 从 20.3 才有；20.0/20.1/20.2 不可用）。
- 只用本机 Node 自带的 npm 做本地 `npm pack`，不联网、不发布到 registry。
- 打包成功 ≠ 已安装、≠ 宿主已加载、≠ 目标会话已使用；装载与三层验收见 `docs/dsh.md`。
- 本文件不在 `files` 内，`package.json.README.md` 在；修改后者会改变重新打包的内容。
- 任何已存在的 tgz 只对应它打包时的源码快照，不能当作当前源码与说明的产物。
- 本目录**没有**机器特定验收器（原部署版的 `live-probe*.mjs` / `integration-test-results.json` 依赖本机路径与会话 id，未搬入）。
