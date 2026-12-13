<!--
GENERATED-BY: repository bootstrap and integration acceptance, 2026-11-09 +08:00
LAST-EDIT: 2026-12-11（晚段：新增下方「当前结论」唯一正文节，含 plan-author 机制 case 主复试 33 与各层证据；数字、分层与未验边界统一见该节，头部不再复制）；2026-12-11（早段），新增工作树统一回归、独立插件后缀诊断、时间竞态修正后的原批复试、统一入口真实 full run（06:51 历史 + 07:58 失败 + 08:23 修复后通过）、真实隔离 CLI 加载（0.3.2/0.3.3，L1）、r278 SDK 组件集成与 r281 新 worktree 干净复现读数；2026-12-04，新增干净克隆复现读数与开发依赖前置；2026-11-13，当前观察者与推进器同步的统一回归
PURPOSE: 记录公开仓库已实测的行为、证据种类和真实部署未验边界。
ORIGIN: isolated offline tests, direct CLI checks and private host probes
CUMULATIVE-DELTA: 2026-12-12 r491：更新完整离线回归、额外通知Python组及发布器后续补丁的证据分层，保留失败历史与真实宿主未验边界。此前：2026-12-11 晚段新增「当前结论」唯一正文节（数字与分层一律见正文，本头部不复制计数；含 plan-author 机制 case 主复试 33）；2026-12-11 早段新增「2026-12-11 工作树统一回归」小节，含首次读数、失败定位与修正、原位复试、独立插件后缀诊断和时间竞态修正后的原 15 文件批复试（335/335），并增补统一入口真实 full run（06:51 rc 0；275/2121；37 Node 段 786 项；10 段 selftest 313 条）与真实隔离 CLI 加载（L1）读数（0.3.2 r2 env 修正后通过；0.3.3 新包一次 23/23）；同节另补 r278 真实 SDK 组件集成（Stage A/B）、r281 新 worktree 干净复现（不证明准入/读取义务等价）、07:58 失败历史与 08:23 修复后 fresh full 通过（rc 0；275/2150/2425；38 Node 段 791 项；49 后缀）。2026-12-04 新增「干净克隆复现：开发依赖前置与两轮真实读数」（含未绿事实与未确证项）。2026-11-13 增加当前全库与五插件结果，保留旧计数为历史，不混作当前部署证据。 2026-11-09 最新政策与文档生成完整回归；用最终集成验收替换早期批次数；保留宿主实测与合成日志的区别。
-->
# 验收记录

来源标记 `source-worktree:<id>` 表示原作者工作树中的标识。公开分支历史与本地对象中未找到对应提交，保留原值供日志追溯，不能用它证明本仓库存在该提交。历史读数与原始证据范围保持不变。本轮更新与验证另见[持续研究行为更新](<SESSION_BEHAVIOR_ALIGNMENT_20261213.md>)。

## 当前结论（0.3.9 本地整库与隔离 CLI 加载通过；真实通道仍未验）

【最新完整离线回归：包含通知适配器与统一入口修复】tag `r488-count-docs-corrected-full`，实际 main 工作树 `research.py selftest --plugins`：**test_rc=0、exit_code=0、integrity_ok=true，402.683 秒**。证据 `candidate/temp/r295-freeze/fullrun-20261212T121149Z/`（call-result、parse、原始 stdout/stderr、freeze 前后与 drift）。三组 Python 分别 **275 / 2235 / 49**，共 **2559 项、2548 通过、11 跳过**；基础发现数是 2510，额外 49 为通知适配器组，不混作基础发现数。**55 RUN 段**：3 Python、41 Node、10 文本自检、1 UI 文本；Node **852 项、848 通过、4 跳过、零失败/取消**；313 条文本自检声明单列，UI 仅称完成不造数量。**649 成员 = 538 tracked + 111 relevant untracked**，前后 complete，missing/errors/drift 均 0。本次已实际执行卡片/唯一 text 回退/明确截断拒绝的 Python 组及 Node→Python 接线；不是此前 0.3.9 旧入口结果。历史 r483 的异步断言失败、r486 的三项文档计数失败仍保留，不改写为成功。真实模型、共享 Host、真实通道送达和重启恢复仍未验。

【后续发布器补丁，不在上述整库范围】`08fee55` / `068d125` 为发布器增加扁平目标名/大小写/尾部空格句点/保留清单名冲突预检，实际发布及 dry-run 都在写前拒绝；未改历史快照或 MANIFEST。候选 `temp/r490-alias-green.xml` 与 main `temp/r491-main-publisher.xml` 各 **13 tests + 10 subtests 通过**（发布器与文档计数组，分开运行、不相加）；main 补丁同步已保存改前备份。它们不冒充此前整库已含此补丁。

【历史 0.3.9 完整本地回归与隔离加载（通知适配器增量之前）】tag `r460-current-039-full`，实际 main 工作树：`research.py selftest --plugins` **test_rc=0、exit_code=0、integrity_ok=true**，被测进程 **419.338 s**；证据目录 `candidate/temp/r295-freeze/fullrun-20261212T104612Z/`（原始 stdout/stderr、call-result、parse、freeze 前后与 drift）。Python **275 + 2234 = 2509 项发现，2498 通过、11 跳过**；54 RUN 段（2 Python、41 Node 测试段、10 文本自检、1 UI 文本），Node **848 项 / 844 pass / 4 skipped / 0 fail / 0 cancelled**，文本声明 **313 条**单列，UI 只称通过不造计数。新增 UTF-8 四项在 stdout 1645–1649 实际执行；统一入口以 Node 直接运行该 `node:test` 文件，不误写为该命令带 `--test`。冻结 **649 成员 = 538 tracked + 111 relevant untracked**，pre/post complete，missing/errors/drift 均 0。CLI 新私有夹具 `temp/r459-cli-039/` 使用真实0.3.9 tgz、14 payload 逐件对 main 一致；复用原探针（准备时文本复制引入换行差异，启动前恢复原始字节；未弱化哈希预检），独立 CLI 加载 **23/23、rc0、无超时、被检文件无漂移**，回执在工作目录 `temp/r459-cli-039/evidence/boot-r266.result.json`（kind 已标 r459/0.3.9，文件名沿用）。空 root scope、observeOnly、通知/提问桥关闭，不调用模型、不动共享 Host。**本次仍未验真实模型、飞书送达、卡片回答或共享 GUI；SDK 固定 provider 0.3.9 亦未重验。**


【0.3.9 UTF-8 回执修复】源工作树 `source-worktree:79c1995` → 集成 `cce3fd3`，已同步 main 文件，未热加载共享 Host。修复前：逐字节分块造成消息编号损坏、恰好 64 KiB 原始输出误报超限（3 项中 2 fail），另无效 UTF-8 被替换字符后误判成功（4 项中 1 fail）。修复：按原始 Buffer 字节计数，限额内收集，close 后严格解码，无效字节拒绝；保留不重发、首个结果、迟到回执审计语义。独立工作树受影响组 **51/51**（通知22 + observe-only15 + root-scope12 + packaging2），实际 `selftest-plugin.mjs` **42 条文本声明单列**；测试命令中未匹配的 `selftest-plugin.test.mjs` 不算执行，已用实际入口补验。集成通知组 **22/22**；main 通知+打包 **24/24**；main 真实 Node→Python、假发送后端跨进程 **5/5、零跳过**，JUnit 在 `main/temp/r430-notifier-bridge/junit.xml`，旧版固定目录产物先复制保留到 `main/temp/r457-before-039-bridge/`。上述组重叠，不相加为总数。新增 `question-notifier-utf8.test.mjs` 已核验由统一自检发现。14 件清单 main `pack.mjs --verify` 通过，integrity `28cb48b7cd220a0d316ed4beca131375d9084ed7303ca69c6802e12b0a6d055a`；tgz 118686 B，SHA256 `43def7a16be7cd7b2449dc86ada9d679fdda261411d2fa6311cd1da120f18381`。同步前后逐文件校验及备份在工作目录 `temp/r456-sync-20261212T103652Z/receipt.json`；本次同步期间 main HEAD / index 未变，不外推为所有历史轮次 index 恒定。**上述定点阶段未跑整库或 SDK/CLI；后续整库及 CLI 结果见本节顶部，真实飞书/Host 仍未验。下段整库只证明 0.3.8 字节。**


【2026-12-12 现行完整本地回归】tag `r442-current-038-countfix-retry`，候选 `fe5fcd4` 对应主工作树：实际 `research.py selftest --plugins` **test_rc=0、exit_code=0、integrity_ok=true**，被测进程耗时 **413.259 s**。Python **275 + 2234 = 2509 项发现，其中 2498 通过、11 跳过**；53 个 RUN 段 = 2 Python + 40 Node + 10 文本自检 + 1 UI 文本。Node **844 tests / 840 pass / 4 skipped / 0 fail / 0 cancelled**；文本自检 10 组声明 **313 条通过**；UI 仅报告通过、不造计数。新增通知跨进程测试在完整入口实际执行 **5/5、零跳过**（stdout 1945–1958），不另加到 844 分母。冻结 **648 成员 = 538 tracked + 110 relevant untracked**，前后 complete、missing/errors/drift 均 0。证据目录：`candidate/temp/r295-freeze/fullrun-20261212T100649Z/`（`call-result.json`、`freeze-pre.json`、`freeze-post.json`、`freeze-drift.json`、`parse.json`、stdout/stderr）。首次 `r437-current-038-unified` 保留在 `fullrun-20261212T095746Z/`：Python 第二组 2234 项中 3 个文档计数断言失败、11 跳过，test_rc=1；插件后缀未启动，不计通过；同样 648 文件零漂移。原因是 QUICKSTART / REPRODUCIBILITY 的当前发现数仍为 2486，按实际 2509 修正文档（不改断言），定点 2 项通过后复试原入口。Python 适配器独立 pytest 的 31 项 + 4 subtests 仍是另次证据，不纳入本次 unittest 总数。本次是本地回归，**不证明真实模型、共享 Host、飞书送达、卡片回答或落盘重启恢复**；下列旧版本读数按历史保留。


**本节是唯一当前结论位。** 其它日期的读数一律按历史读；[EXPECTATIONS_ACCEPTANCE.md](<EXPECTATIONS_ACCEPTANCE.md>) 的总览只指向本节，不再复制结论。

【基线分层】本轮 full 与定点读数在 **main 工作树**上运行；main HEAD `171441ae` 仍是未提交基线（**不是被测 commit**），main index 未动。candidate 侧：`53ea56b` 是 **0.3.5 包源码候选**；新增 SDK case 后候选为 `653356c`（`88912bf` + `653356c`），docs 收口后 `718b797`；H13/H15 与 0.3.6 后为 `18be91d`（0.3.6 版本提交；docs 本轮收口另提交）。已验的是**实际工作树字节**，不把 dirty HEAD 当实现提交。

【整库 full（0.3.4）】tag `r324-final-full`：**rc 0**；`2026-12-11T13:48:22Z` → `13:54:15Z`，**352.839 s**。Python：**275 项 `Ran 275 tests … OK`** + **2179 项 `OK (skipped=11)`**，合计 **2454**（含 11 skip，⛔ 不称 2454 全过）。**全程 51 RUN，其中 2 Python + 49 后缀**（38 Node `--test` + 10 text selftest + 1 UI text）；Node **800 tests / 796 pass / 4 skip / 0 fail**；text **10 段 / 313 条声明通过**。冻结：**641 个成员 = 538 tracked + 103 untracked，drift 0**（pre/post 都 complete）。stdout sha256 `C76D4016D7886875…`、stderr `9540D9AB32D58472…`。原始目录：`candidate/temp/r295-freeze/fullrun-20261211T134822Z/`（`call-result.json`、`parse.json`、`freeze-drift.json`、`stderr.log`）。**这次 full 属于 0.3.4 源码；0.3.5 full 未跑**，不能用 2454 覆盖后续 0.3.7。

【整库 full（0.3.6，历史，仅 0.3.6 字节）】tag `r350-final-full`：**rc 0**、`integrity_ok=true`、exit 0；调用记录 `2026-12-11T15:19:01.073400Z` → `2026-12-11T15:32:47.799226Z`，**被测进程耗时 824.192 s**（⛔ 不把 duration 当含取证的总墙钟；两时刻以 `call-result.json` 为准）。Python：**`Ran 275 tests … OK`** + **`Ran 2211 tests … OK (skipped=11)`**，合计 **2 486**（含 11 skip，⛔ 不称 2486 全过）。**全程 52 RUN = 2 Python + 50 后缀**（**39 Node `--test`** + **10 text 声明** + 1 UI text）；Node `--test` **825 tests / 821 pass / 4 skip / 0 fail**；text **10 段 / 313 条声明**（含 `goal-observer/selftest-plugin.mjs` 的 **42 条** text 声明；⛔ 这 42 不并入 Node 46/825）。冻结：**643 个成员 = 538 tracked + 105 untracked**，pre/post 都 complete，**drift 0**。stdout sha256 `3186E439EEA058FB…`、stderr `12CD5CBF5AB58255…`。原始目录：`candidate/temp/r295-freeze/fullrun-20261211T151901Z/`（`call-result.json`、`parse.json`、`freeze-drift.json`、`stderr.log`）。本轮期间 main/candidate 源与文档冻结未写；0.3.5 包/CLI 与 0.3.4 full 均保留为历史层。

【0.3.4 包与组件（历史层）】0.3.4 包 manifest `3c2b50cb…`（2340 B）、tgz `923c7c78…`（109673 B，14 件）。SDK 固定 provider 组件 **A 12 + B 13 = 25/25**（批次 r324，`plugin_root=main/kernel/hosts/dsh/plugins/goal-observer`；13 个 SDK `lib/index.js` + 5 件入口 SHA 前后相等；14 件 payload sidecar 也前后相等）；L1 隔离 CLI **23/23**（5 个 env override，无 prompt / server）。r278 的 0.3.3 读数（Stage A 12 + Stage B 11 = **23**）保留为历史：**23 与 25 是两批，不合并、不互相替换**。

【0.3.5（历史：只到最小 followup，未整库）】0.3.5 已集成到 candidate `53ea56b`：只改 `QUESTION_SPAWN_ERROR` 一律保守 `unknown`（不按 reason 拆类；`TEXT_TOO_LONG` / `ABORTED` / `NONZERO` 仍 `failed`）。定点：**ask 36 + version/pack 46，rc 0**。包：version `0.3.5`、14 件、integrity `d1a2a664…`、tgz `a6dde758…`（109837 B）、`index.mjs` `cab156e4…`、patch `7e29c12e…`；新 CLI 隔离加载 **23/23**。⛔ **0.3.5 未跑整库 full 与 SDK 25**；本节不写 0.3.5 整库通过。

【0.3.6（H13 + H15 定点 + 整库 full；SDK retry 前状态）】candidate `18be91d`：H13 三提交 `7b3e512` → `44c40db` → `830405e`（注入式 receipt transport：迟到 notifier close/error 经 `onReceipt` 交给 lifecycle 精确路由 / 本地记账 / 审计，只延不缩、deferred / audit，首 unknown 后只 audit；fake host 离线覆盖）；H15 两提交 `0527967` → `8a5ca80`（消息层旧超时结论作废留痕：失效的本插件超时逐条 `ask-voided` 审计事件 + 一条聚合提示，非真人 / 非批准；同步 commit 窗口消除 consume→交付 await 竞态；af 命名 probe verified：该条旧超时提示提交后，若 goal 变化或真人介入，下一次检查会移除**该条旧超时提示**；真人消息照常保留、不被拦截。pending 审计未 resolve 时**不称已落盘**，消费组另有真实 events 正测）。合并时 index 头只并两方 delta，保留各自逻辑。受影响 Node **一次 138/138、rc 0**（ask-lifecycle 32 / entry 6 / boundary 6 / parser 5 / notifier 18 / consumption 6 / entry-continuable 16 / continuation 36 / handoff-protocol 13；candidate 与 main 各一次，file stdio 日志在 `candidate/temp/r295-freeze/h13h15-*.log` 与 `h13h15-main-*.log`）。包：version `0.3.6`、14 件、integrity `36d977a6…`、tgz `ca123bc1…`（115873 B）、`index.mjs` `df9536c6…`、patch `b601b6f2…`；新 CLI 隔离加载 **23/23**（`temp/r326-cli-load`）。⛔ **0.3.6 full 见上节【整库 full（0.3.6）】；本批未重跑 SDK 25**（0.3.4 的 25 与 0.3.3 的 23 均保留历史）；0.3.5 dist 已备份到 `temp/r350-0.3.5-dist`（旧 manifest `b62903f5…` / tgz `a6dde758…` 不覆盖）。Python discovery 仍 **2 486**，Node 新 consumption test 经统一 selftest 动态发现接入，未改 `validation.py`。0.3.6 version 组补测（main 当前字节，file stdio）：observe-only **15** + root-scope **12** + packaging **2** + selftest-plugin **1** + entry-continuable **16** = **46**（与旧组口径一致）；另 expectations-regression **Node 20（17 pass / 3 skip，单列）**；`selftest-plugin` 外壳 1 已含在 Node 46，其内部 **42 条 text 声明单列**（不并入 46）。全部 rc 0，日志 `temp/r295-freeze/main-version036-*.log`。

【现行 0.3.7（H15 strict JSON 根修 + 定点/包/CLI + 真实 local SDK retry；未整库）】candidate `0d5f5ec`（H15 修 `9c82aa3` ← `source-worktree:4da9e8e`：作废提示 source 省略 `undefined` 可选键 `round` / `goalId` / `revision`，满足真实 SDK lossless JSON 的 strict `session.append`，buildRequest 前不再 reject；版本六处 + README 最窄说明，不改 W1 文案）。main CAS 7 files（index / consumption test / package.json / README / observe-only / root-scope / selftest-plugin），before 全 == `05064e8`、`all_match=true`、backup `temp/r295-freeze/backup-r381-20261211T161042Z/`；main HEAD `171441ae` / index 未动；新 index `dcab7574…`（76053 B）。定点（file stdio）：affected **61**（consumption 8 + entry 6 + lifecycle 32 + observe 15）、version **46**、expectation **20（17 pass / 3 skip，单列）**，candidate 与 main 均 rc 0。包：**0.3.7**、14 件、integrity `7c34dd05…`、tgz `13c10582…`（116660 B）；0.3.6 dist 先备份 `temp/r381-0.3.6-dist`（manifest `94b0aead…` / tgz `ca123bc1…` 不覆盖）；CLI **23/23**（`temp/r327-cli-load`，index `dcab7574…`、patch `c02342e2…`）。SDK retry（e800 原 d789 snapshot launcher，仅一次）：**cd77a423 rc 0 / 11⁄11**，`16:13:28 → 16:13:29Z` / **1.393 s**、no timeout、cleanup confirmed；probe `ee34857f…`、launcher `5c2c7758…` 前后同；35 mjs/json + 14 SDK lib pre/post equal；requests index4 首个 notice=1、其后历史 max1，**index9 voided=1、index10 human=1**；human `user` 事件 1 条、新 id、source kind=user；claim 2 个不同 id 同 actual source、prestep 2、timeout 新增 user 仅 1；ask-voided outcome `{allowed:false,...}`。修前 d789 **9/11 rc1** → 修后 cd77 **11/11 rc0**，同 fixture 字节，变动仅 production strict JSON fix + version/README。⚠️ **1.4 s 退出前未 flush 磁盘 JSONL**（sessions 嵌套目录无实际文件），**不称磁盘重启恢复验证**；这是 fixed scripted provider + fake sender + 真实 local SDK 装配，**不证明真模型/飞书/Host/profile**，H15 总体 Host partial。**仓库正式公开入口 `tools/sdk_repro/run_repro.py --case ask-followup` 一次实测（main 工作树，`--out-root` 指 candidate temp）**：**rc 0、11/11**，`plugin_root` = main `goal-observer`，入口 5 件 + SDK lib 14 件前后 equal；raw `candidate/temp/r396-entry/sdk-repro-20261211T162630Z-58ce1008/`（`run.json`、`case-ask-followup/result.json`、`followup-raw.json`）。该**新仓库入口实测**与 d789 / cd77 的**临时 freeze 11/11** 是不同层，不相加、不合并；1.4 s 未 flush 磁盘 JSONL 的限制同样适用。⛔ 未跑 full / 旧 SDK25 / plan-author33 / scanner。

【现行 0.3.8（H12 unparsed-conservative 分类 + 包/CLI + 主 SDK 定点；未整库）】candidate `52a21c4`（`source-worktree:7d2a288` 分类：observer-core 新增 `countUnparsedOptions` 纯 helper；lifecycle 只按实际 clone 的 options 复算，`submit` 优先、`unparsed-conservative` 仅在 >0 时写入 record / view / 事件 / notice；0 不写、普通 ask 旧形状不变；`askId` / 120 秒 / 去重 / 0-await 窗口不变）。main CAS 13 files（11 source + dist manifest + 新 0.3.8 tgz），before 全 == `e533142` blob / 0.3.7 manifest `37c6c28c…`、`all_match=true`、backup `temp/r295-freeze/backup-r404-20261212T092725Z/`；main HEAD `171441ae` / index 未动。候选与 main affected 4 文件组各一次：**rc 0、61/61、fail / cancelled / skipped 0**（`temp/r404/cand-affected-stdout.log`、`main-affected-stdout.log`，UTF8）；作者侧 `target-tests.utf8.log` **76/76** 已核（父 read 77-85），与 61 组重叠、不相加。包：**0.3.8**、14 件、integrity `3878d2c7…`、tgz **`d0af1e22…` / 118386 B**；0.3.7 dist 先备份 `temp/r404-0.3.7-dist`（manifest `37c6c28c…` / tgz `13c10582…` 不覆盖）；CLI **23/23**（`temp/r328-cli-load`，index `3ead9bf7…` / 77003 B）。main 上既有 `tools/sdk_repro/run_repro.py --case ask-followup` 一次：**rc 0、11/11**，`plugin_root` = main `goal-observer`，入口 5 件 + SDK lib 14 件前后 equal；raw `candidate/temp/r404-sdk/sdk-repro-20261212T092746Z-c2500e72/`。作者离线 pre/post raw 对照：**同一 askId `f9713466…`、同一 sentText / 原始有序 options、都只一次 send、都 allowed=false**，唯一实际差异是 `unparsedOptions=1` 与 verdict 分类（父 read pre 60 / post 62 行）。main SDK 这次 11/11 是**既有 fixture（选项全可读）的普通场景回归**，⛔ 不表示 SDK 测了 unparsed 分类。⛔ 该集成阶段未跑整库 full / 新异常选项 SDK case / A/B / plan-author33；后续整库复试见本节顶部。0.3.6 full 的 2 486 / 825 仍是历史层，card / fallback 仍未实现。

【当前可选通知适配器，未部署 / 未真发】集成 `d688f55` 增加显式 card 与确认未发后一次完整 text 回退。`766bf01` 在构造后和实际 runner 入口核对卡片载荷。截断/替换反例先失败，再修复通过。main 已按旧字节核对并备份后同步。`cfc8fea` 进一步拒绝顶层或嵌套重复 JSON 字段。`3bfd7ef` 进一步拒绝后端明确报告截断的成功回执：返回 unknown、保留 `payloadTruncated=true` 且不补发；畸形标记拒绝，布尔 false 不改变原有严格判定。main `temp/r482-main-python.xml`：**49 tests + 8 subtests 通过**。main `temp/r482-main-bridge.xml`：真实 Node→Python、fake backend，**9/9 通过，零跳过**，含卡片拒绝后唯一文本回退报告截断、不再补发。默认 text 不变。前置回退依赖显式后端遵守“只经所给 runner 发送”的契约，不是对任意 Python 模块的网络隔离。未知结果不补发，载荷变化不回退，格式路径回执不代表批准。真实通道的传输后截断自动识别、便携 lifecycle 独立截断结算与真实送达、共享 Host 部署仍未验。此局部结果不覆盖早先整库报告，也不改变插件包版本。

【统一入口漏测与异步用例修正，待新整库回归】main 的完整回归 `r483-card-adapter-full` 失败（`temp/r295-freeze/fullrun-20261212T114522Z/`，378.755 秒、649 源码成员前后零漂移）：335 项适配器组中“真人取消后同题重登记”预期发送 2 次、固定 25ms 后仅观察到 1 次；该用例隔离复试通过，不能据此撤销整库失败。读码表明 pre-step 不等待持久化后异步发送；`710ec10` 改为等实际 spawn，6 秒上限，恰好 2 次的原断言不变，生产逻辑未改。另 `f1287ce` 修统一 `--plugins` 漏掉 Python 通知测试：29 项 Node 必需文件之外显式检查并执行 1 项 Python 文件，缺件在任何子进程前拒绝，失败码透传。两项已核旧字节、备份并同步 main；main `temp/r485-main-routing.xml` **6 tests + 35 subtests 通过**，`temp/r485-main-adapters.xml` **335/335、零跳过**。真实 Python 通知组也按新入口逐字 unittest 命令运行，**49/49**。这些是定点与整组复试，不是新的完整回归通过。

【历史 text 回执适配器（首次引入时，独立于 0.3.8 包；未部署 / 未真发）】`tools/notifications/feishu_observer_sender.py` + `test_feishu_observer_sender.py`（create-only 进 main，backup `temp/r295-freeze/backup-r410-20261212T093345Z/`；main HEAD `171441ae` / index 未动）：旧发送 CLI 的 `_emit` 会先打 JSON 再打人话，strict notifier 必判 `QUESTION_RECEIPT_INVALID`；本桥只调显式后端模块（`build_text_argv` / `dispatch` / `default_runner`）并把结果收敛为 **stdout 唯一一条 JSON**，默认 dry-run 且强制真实 runner 0 次；`--commit` 才可能真发（第二把钥匙仍是部署后端自己的 `HIL_ALLOW_SEND`）。部署 command 前缀建议固定以 `--` 结束：`python …/feishu_observer_sender.py --sender-script <部署后端绝对路径> --chat-id <部署会话> --commit --`（路径/会话/凭据都由部署侧显式给，本文件不内置），这样以 `-` 开头或含换行的完整 text 仍走位置参数。unknown 不重发、preview 0 真实 runner、错误诊断不回显 argv/正文/会话标识；`--sender-script` 是**外部源路径**，其依赖与可用性由部署侧负责。📏 实际测试（main，fake backend/fake runner，无真实发送/网络）：`pytest tools/notifications/test_feishu_observer_sender.py -q` **rc 0、31 passed + 4 subtests**（junit tests=35 errors/failures/skipped 0）；raw `candidate/temp/r410/adapter-test-stdout.log` / `adapter-junit.xml`。跨进程接线另验：`tools/notifications/notifier-bridge.test.mjs` 在 main 用显式绝对 Python 解释器运行，真实 Node notifier → 真实 Python bridge → fake backend，**5/5，fail / cancelled / skipped 0**；主会话直接工具调用自然返回，无非零退出标记。成功 case 逐字保留首 `-`、Unicode、换行与特殊字符；4 个负例锁定 preview 0 runner、缺第二把钥匙 0 runner、缺 message_id 不报成功、runner 进入后异常只报 unknown，各只一次 spawn、不补发。测试前后 notifier / bridge 源码 SHA256 不变。raw 留 main `temp/r430-notifier-bridge/`（`junit.xml` + 5 个 case JSON）；此 5 项与 Python 31 + 4 分开记，不合并分母。⛔ 通知仍默认 disabled，main/ws/Host 未实际启用；可配置 ≠ 已接线；不接 card / fallback。

【静态与工作区】`tools/check_repository.py` **最近一次静态扫描记录 rc 1，182 条（非本次 0.3.6 重新扫描）**（历史 184 → 182：去掉 3 加回 1；类别：断链 112、私有 Windows 布局 26、source workspace 25、live session 17、机器名 1、私钥 1）。其中**私钥 1 条是测试内的合成 private key 夹具**（`tests/test_unfix.py:1365` 的发布闸负例），不是真实泄露；`source workspace` 与 `live session` 两类是扫描匹配计数，**不等于泄露判定**（需要人核，自动化判不了就不判违规）。历史「0 错误」（2026-11-13）与 60 / 158 快照都不是当前；⛔ **不称 static green**。ws 仍有 **100 个旧 temp fixture errors**（before/after 相同、无新增，⛔ 不称 ws 全绿）；R11 现为 tail probe **4 tests**；读取侧 schema 1、open 9，**不称与源 schema 2 的 eight 等价**。source 旧 `restart-denied` 口径已废：2026-11-30 真人裁定后只剩「平台线上提交」不能代答。其中 **112 条 broken link 已分类（本批只记录范围，不手改）**：14 在 `docs/from-kaggle` 的 INSTALL 导入件、98 在 dsh-source 的 9 个 README/DESIGN；A5 找到同原文可重定向落点但需生成器映射 / overlay provenance 持久修，B106 缺目标（多数 export 排除 archive/verification/temp，或 source AutoDL 正文未迁），C1 是文件头 HTML 注释内的链接、非渲染；⛔ 不改 5 快照、不改原 MANIFEST、不把 106 称违规或全误报。ws：全树仍 **fail**（原 **100 为封顶**）；进程内一次性诊断（仅 temp）全树 **107** = 85 打不开 + 21 绝对旧 framework 路径 + 1 duplicate contextRoutes。**纠正**：那 2 条 C++ `[&](int)` 是**未围栏粘贴原文**（0 fences、无 inline），不是 fenced 误链；本次 parser 修不会消它们，未围栏仍应 fail（新 test 535-539 精确锁此）。parser 最窄修 `source-worktree:6148f99`（`project_layout.py` + test，37 tests rc0；候选/main 各一次）后：目标比对 **612→609**，仅 **3 处真正 fenced/inline** 不再提取（doc_maintenance 正文、旧 copy 两处 pattern placeholders、一份抓取笔记的 fenced https），无正式目标丢失；**全树 107 基线不变**，formal 115/152 仍是**改前 snapshot**，不称修后全绿；**本批未写 ws 文件**（framework_root 引用 main）。正式面受限诊断 **115 doc / 152 links / 22 framework refs / 15 routes / 20 required paths / errors 0**（与旧 r147 同；限定 scope 不等于 ws 全树 green）。

【plan-author 机制 case：独立分支与主复试均已验（固定 provider）】e800 最终交付基线 `83ded1d` → `source-worktree:aa16561` → `source-worktree:f863ca6`；76 已合入主：candidate `653356c`（`88912bf` + `653356c`），main HEAD `171441ae` / index 不动；4 files CAS matched、新 test create-only；main 单元 **32 项 rc 0**。主 case **一次 33/33、rc 0**，`plugin_root=main/kernel/hosts/dsh/plugins/plan-author`；raw：candidate `temp/r330-sdk-planauthor/sdk-repro-20261211T140737Z-51ae365c/`（`run.json`、`case-plan-author/result.json`；out-root 在该 candidate temp 下，按 `run.json.argv` 实读，不按口述猜路径）。入口 5 件按 `run.json` 实读是 `index.mjs / continuable.mjs / prompt.mjs / result.mjs / package.json`（不是 index/core/… 的口述版本）。读数：父三轮各一次真实工具调用；宿主实际 `start=2 / send=1`（不读自报 turn）；同一 workflow 两轮复用**同一 child**、第 3 次新 workflow 走**不同 child**（childId 属活会话，公开文档不贴具体值；raw 已留）；第 1 轮 child 输出独特句在第 2 轮真实 messages 中仍在（非 tool args 重注）；四类非空材料值 marker、审阅 R1 完整原文与处置、父 system / chat 私密 marker 不泄到 child、raw 独立正文 sha 贯通 tool / state / 主 system v2 全文；child JSONL 2 assistant + 2 turn/end，父 3 tool/result；缺 / 错 baseline 前置拒且 0 增长，模型回错版本被后置拒且已交付 v1 不被覆盖。runner 边界另有 32 项 tests（OK），helper 逐 check 重算 bool，空 / 非 dict / 自报假 passed / 入口 drift 都判红。**这是用户最新关注的「同一子 agent + 上下文传入传出」的当前证据；该机制 case 交付当时未重跑 full / A/B / CLI / pack；此后 0.3.6 整库 full 见本页「整库 full（0.3.6）」段（包含这 32 单元，不代表又跑 SDK 33 或 plan-author 真实 Host）；⛔ 固定 provider 不证模型理解质量、真实 Host、冷恢复、压缩或并发；⛔ 不调用共享 Host 的 propose 工具；⛔ observer 的 25 不并入本项。**

【发现数】**0.3.6 当次发现数快照：275 / 2211 / 2486**（比 0.3.4 full 的 2454 多 32，来自 plan-author 新测试；只是发现数，不是完整回归通过数）。⛔ **0.3.7 与本次新增 layout 9 tests 未重测整库发现 / 整库回归**，不把推算的 2495 当实测，也不把 0.3.6 的 2486 当 0.3.7 分母。0.3.4 full 的 2454 是当时分母，保留为历史。

【明确未验】真实模型回合与策略、共享 GUI 部署等价、真实 Host 加载 / 注入、**0.3.5 的整库 full（未补跑历史版本）；0.3.5 / 0.3.6 的 observer SDK A/B 未重跑**、plan-author 的模型理解质量 / 真实 Host / 冷恢复 / 压缩 / 并发、真飞书与远端。**H8 / H12 仍 partial：可选 card / 一次 fallback 的本地适配器已实现，默认未启用，真实通道与截断识别未验。H13 本地 await 与 commit 前 state/current/deadline/version 复核已接（fake host），真实 Host 加载与队列消费时序、迟到窗口 / 投递前复核仍 partial；H15 fake host 与真实 local SDK 装配 11/11（fixed scripted provider + fake sender）已接，真实 Host / 真飞书 / 磁盘重启恢复（1.4 s 未 flush）未验。**

【历史】下面 2026-12-11 早段（06:51 / 07:58 / 08:23，含 2425 分母）都是历史读数；早段把 08:23 写成「当前状态」的那句以本节为准作废，但原读数、失败归因与冻结边界保留不改。

## 2026-12-11 工作树统一回归

【实测】2026-12-11 在主工作树单次运行统一入口 `python -X utf8 -B research.py selftest --plugins`。解释器为 Python 3.13。实际总退出码 **1**。

| 段 | Ran | 用时 | 结果 |
|---|---|---|---|
| 事务运行时 | 275 | 26.012 s | OK |
| 仓库 unittest | 2121 | 1444.967 s | **FAILED**（failures=1, skipped=11） |
| 插件后缀 | 未执行 | 无 | 命令 2 失败后直接返回，node 插件一条未跑 |

合计 2,396 项，其中 2,384 项通过、1 项失败、11 项跳过。

唯一失败是 `test_unfix.TestFalseGreens.test_regression_gate_hang_is_infra_error`。用例期望 `infra_error`，实际得到 `failed`。证据中 `steps.pytest.exit` 为 124，表示子进程 3.2 s 未跑完。源码 [tools/unfix.py](<../tools/unfix.py>) 第 883 行说明只有 code 0 才进回归阶段。后续定位到：夹具把同一个 3 s 预算共用于题目相位与回归相位。题目相位超时，回归因此没跑。工具的生产判定未改。修正只对故意挂起的回归保留短预算，其余真实运行给足预算。

对该用例单独 discover 重跑，得 1 项 OK（11.973 s）。这只表明单次没有复现，**不能抹掉上面的失败**。

【实测】定位后，在主目录原位做单次复试（同一 `-k regression_gate` 过滤）：3 个测试方法 OK，65.142 s。4 条结果如下。

| 用例 | status | pytest exit | 回归 exit |
|---|---|---|---|
| hang | `infra_error` | 0 | 124 |
| clean | `passed` | 0 | 0 |
| missing-path | `infra_error` | 0 | 4 |
| empty | `infra_error` | 0 | 5 |

只有 hang 是故意挂起的回归，保留短预算。主 `tests/test_unfix.py` 磁盘 SHA256 `58065CCD82AC4AB763AAB3B9826048FA37ECA1B14CF685539D4964D4857A4F66`。该字节来自候选提交 `9bb5255`，该提交只改这一测试文件（+14/−19）。主 HEAD `171441ae` 仍不是被测 commit。本次只证明这一组用例，**不称全库通过**。

【实测】独立插件后缀诊断：48 条命令各执行一次，总 rc **1**。首批 15 个测试文件共 335 项，321 通过、14 失败、0 跳过。14 项失败全部在 [continuable-observer.test.mjs](<../kernel/adapters/dsh-source/dsh-goal-observer/continuable-observer.test.mjs>)。其余 47 条 rc 0，含新 CLI `cli.test.mjs` 9 项通过、0 跳过。诊断沿用同一清单与顺序，但 runner 在首个失败后继续逐条各跑一次，**未遵循统一入口的首失败即停**，所以这不是统一入口复试。Python 前缀 275/2121 未重跑。62 个执行测试源文件 SHA 前后 0 漂移，10 个关键文件与 r197 相符。14 项失败集中在同一文件。后续定点修正后原批复试（主 cwd，严格沿用 r221 `plan.json` 的 `command[0]` 原 15 个绝对路径与逐字顺序）：**335 项全部通过、0 失败、0 跳过、0 cancelled，rc 0，19.695 s，stderr 空**；13 个 keys-only 文件前后 drift=[]，只声明这些文件，不是全工作树冻结。主目录 after-CAS 测试文件 SHA256 `13C10CD9E3D7…`（候选先 `B95192B…`，经 deadline 审阅补强为 `65A5184`）；生产实现未改。测试按实际 spawn、写入事件和写入磁盘的进度同步：取消类用例改为先确认送达后的 deadline 再判；询问窗口 60→400 ms 属夹具变化，窗口内 guard 仍保留，**不是把生产预算从未加大写成已加大**。候选整文件 138 项通过只作历史支撑，不并入本批计数。完整统一入口当时尚未启动；后续 full run 已真实跑通（见下），本节仍不把批次计数合并成全库总数。本轮未证明真实 Host、远端或模型。

主目录 HEAD `171441ae` 是未提交基线，**不是被测代码 commit**。10 个关键文件在运行前后 SHA256 相同。这只覆盖这 10 个文件，不代表整个工作树已冻结。

原始结果留在本地，不入库。本仓库只记文件名与哈希。`selftest.result.json` 记录运行上下文。stdout 30,387 B，SHA256 `293141d53d4d25b9bc11b0f4ba6152d8583550258ab06db6374d21f911935e35`。stderr 2,437 B，SHA256 `d19f28c2ba893e2de1a004af4512de752d84d9eab2a9fe41ed0475ae4954f1b9`。

上述回归与插件诊断不证明真实 Host 加载；限定独立 CLI 加载见下节。

### 统一入口真实 full run（2026-12-11）

【实测】统一入口 `selftest --plugins` 真实运行一次，job 7783，owner 收到实际 **rc 0**：`06:51:36.909Z` → `06:59:44.501Z`，**486.066 s**。运行时 **275 项 / 20.311 s / OK**；仓库 unittest **2121 项 / 427.998 s / OK（skipped=11）**。首个统一 run 的失败与 r197 / r221 历史保留，本次通过不删除也不改写那些历史读数。

【实测】stdout 共 **50 个 RUN 段**（2 个 Python + 48 个后缀）。Node 标准 **37 段 / 786 tests / 782 pass / 0 fail / 4 skip**（skip 分布：expectations-regression 3、plan-author 1）；其中原 15 文件 batch 在本 full 为 **335/335 全通过**（只算这一次，不与前文单独复试相加）。selftest 文本另有 **10 段 / 313 条**（20+17+67+42+24+51+25+42+11+14）；doc-gap 的 24/51 与 question-handoff 的 11/14 属不同 runner，各按自身段记，不合成一个统一分母。`observer-ui/client.test` 只声明 PASS、无计数，单列。

【实测】冻结与漂移：**538 个 tracked 文件实际磁盘 sha/bytes 前后 0 drift**，missing / error 均为 0；**95 个 untracked source 只记录路径、未逐个 sha**，因此不宣称全部 source 已冻结。main HEAD `171441ae` 仍是未提交基线，**不是被测 commit**。

【实测】库级单文件同步：`context_budget.md` 的 workspace render 保留目标 **`5864517d…` / 6807 B**，source `2013D21B…` / 6762 B；`required_bytes` 由 66,566 变为 68,082，只对应这一条 entry 的测量变化，其余 109 条历史 entry 未动。layout 仍为 **100 个旧 temp fixture errors**，before/after 集合相同、本轮无新增；**不称全 ws 校验通过**。

【实测】策略 `0.3.3` 窄修只收窄现行授权 scope；25/42/29/10 是针对性计数，不与本 full 相加。0.3.3 历史 tgz sha256 **`7bf94d35…`**、**14 文件**，tgz 与 source 逐文件一致（现行包见顶部 0.3.5）。

【实测】修复后 fresh full（`r295-final-full-v2`，`2026-12-11T08:23:15Z`）**真实通过**：job pwsh 8610 自然结束；started `08:23:15.209Z` → `08:29:24.817Z`，**369.279 s**；`test_rc=0`、`exit=0`、`integrity_ok=true`；538 tracked + 101 relevant untracked（共 639）pre/post complete，无 missing/errors/added/removed/changed，drift 0。Python **275 / 14.099 s OK** + **2150 / 320.074 s OK（skipped=11）**，总 2425（含 skip 11，**不能算 2425 全 pass**）；**49 个后缀段 = 38 Node --test + 10 text selftest + 1 UI text**；Node **791 tests / 787 pass / 4 skip / 0 fail**，text 10 段 313 条全过，UI 只 PASS 无计数；stdout sha256 `F79F822A…`、stderr `CD27B221…`。06:51 与 07:58 均为历史读数；08:23 之后又有 0.3.4 整库 full（`2026-12-11T13:48:22Z`，见顶部「当前结论」），因此本句不再表示当前状态，只作早段历史保留。

【实测】此前 07:58 full 自然失败保留为历史（`r295-final-full`，`07:58:57Z`）：duration 377.582 s；`test_rc=1`、driver exit 2、外壳 exit 1；integrity true；538 tracked + 100 relevant untracked 0 drift；stderr 275 / 16.055 s OK + 2141 / 360.033 s FAILED（failures=2, errors=2, skipped=11）；stdout 414 行仅 2 个 RUN（2 Python），后缀未启动，嵌套 SELFTEST 不能记插件通过。坏点：framework_upgrade / context_budget ERROR、integration / complete_bundle_omission ERROR（`context.py:35` 读 literal `{topic}/TOPIC.md`）、goal_entry / H2 FAIL（限定语）、repro_matrix / doctor FAIL；`research.py instructions` rc 2、FileNotFoundError，stderr 空；R11 tail ValueError 只潜在。修复后这次不再出现。

【实测】并行主结果与合入（早段历史）：SDK 主 **25（12+13）rc 0**（075049Z 批，`22134bc0` plugin_root=main；与顶部 0.3.4 批次 r324 同口径、不同批次）；13 个 SDK lib index + 5 个 plugin before/after 相等（**不是整个 SDK 冻结/RO**）；读取主 **179 rc 0**。e800 context + R12 当时已合入 working tree：candidate `4bba0c8`（当时读数；当前候选 `53ea56b`），main HEAD `171441ae` / index 不动，已验的是 working-tree bytes，**不把 dirty HEAD 当实现提交**。主 instructions 同命令 rc 0、**7310 B**、stderr 0；doctor 0、**8879 B**；旧 7053/8608 是 R12 前读数，不沿用。影响点 214 tests，0 fail/error/skip；当时 discovery 275/2150/2425（现行发现数 275/2211/2486，见顶部）。generic deferred R10/R11 不计 Host 注入；static full 恢复；R12 full missing 拒、补读 green、正文变 PARTIAL 等生产 chain pos/neg；机械 open 9 条、20 entries；**不宣称与源 schema 2 eight 等价**。

【实测】ws 最后 3 必要 entry：framework_expectations source `E16BEEB5…` → target `e2e3e22f…` / 35,815 B；reading_policy `95BD828D…` / 7,842 B；reading_required `666A4FD0…` / 7,891 B；manifest `753595DD…`；20 entries / open 9 / R11 tail 200 / R12 入 schema 1；validate 100 old / 100 after、new_errors=[]；**不称 ws 全绿**，未伪 measurement 历史。

### 独立 CLI 隔离加载（L1）

【实测】真实隔离 CLI 进程只加载 `dsh-base`、便携观察者（0.3.2 与 0.3.3 各一个隔离实例）与只读探针；进程未收到用户 prompt，也未启动 headless runner 或 server；本节只验加载。首轮 r1 进程 rc=0、加载判据全过，但进程继承了宿主 `DSH_PROFILE_DIR=desktop`；因此 r1 只算加载，不算全隔离。启动前夹具预检曾拒绝，修正常量后才创建进程。

【实测】r2 显式覆盖 5 个环境值（`DSH_HOME`、`DSH_AGENTS_HOME`、`DSH_TELEMETRY_DISABLED`、`DSH_PROFILE`、`DSH_PROFILE_DIR`）后单次运行：rc **0**，23 项判据全满足，start→finish 约 **1.62 s**，子进程 pid 已退出。profileContext 的 name/dir/home 与启动器一致；`session-telemetry-otel` effective `disabled=true`；目标观察者 entry 唯一、fiber=2(ACTIVE)、`enabled=true`、`observeOnly=true`、`rootSessionIds=[]`、无 goalObserver 服务；目标模块 SHA256 `D51A7184…`，静态 version `0.3.2`；包与 profile patch 前后无漂移。

【实测】同一 L1 夹具随后用 **0.3.3** 新包（tgz `7BF94D35…`、14 文件、tgz 与 source 逐件一致）再跑一次：rc **0**、23/23、约 **1.83 s**、pid 已退出；profileContext 与 env5 隔离、telemetry effective `disabled=true`、observer entry 唯一/fiber=2、version **0.3.3**、index `D64FB4B7…`、probe `69FE8894…`、patch `38295386…`（接入前占位版 `27E6D634…`）；包与 profile 无漂移。这仍是**独立 CLI 加载级**；SDK 组件集成见下节，本节不把加载当组件集成。

| 来源 | 版本 / SHA256 |
|---|---|
| Node | v24.18.0 |
| CLI built `apps/cli/lib/bin.js` | `1A03DEE1…` |
| base bundle | 0.2.0-rc.2，`8E609BB7…` |
| cordis | 4.0.4，`6A9394C0…` |
| cordis-plugin-loader | 1.0.5，`B57C5075…` |
| 目标包 `index.mjs` | 0.3.2 `D51A7184…`；0.3.3 `D64FB4B7…` |
| r2 stdout / result | `A3A144A5…` / `55410CD4…` |

前置离线 mock 12 项通过不计入本节 23 项真实验收；stderr 为空不等于零发送。CLI built 不等于 GUI 安装 asar，GUI 等价仍未验。

仅证明**本节**限定的独立 CLI 加载（0.3.2 与 0.3.3）；下节 SDK 组件集成是另一层证据，不并入本节；0.3.4 / 0.3.5 的 L1 各为 23/23（见顶部当前结论）；不证明共享 GUI 部署等价、真实 SDK child 多轮/冷恢复（组件级证据见下节与顶部）、真飞书或 remote。

### 真实 SDK 组件集成（r278，本地 temp；0.3.3 历史层）

本节是 **0.3.3** 的历史组件读数（12 + 11 = 23）；0.3.4 的 25 与现行 0.3.5 的分层见顶部「当前结论」。

【实测】便携 0.3.3 实际包（14 件；index `D64FB4B7…`、observer-core `61650939…`）在**真实 cordis Context 组件装配**上 `apply` 成功，`goalObserver` 报 version 0.3.3 / mode continuable。唯一替身是进程内脚本化模型回复；装配范围是 SDK 组件，不是整个 CLI Host，也不等于共享 GUI、生产 provider 或真实模型。runner 只覆盖 `HOME` / `USERPROFILE` / `DSH_HOME` / `DSH_PROFILE_DIR` / `TEMP` 五项，**不等于 L1 的 5 个 DSH override**；它没有设置 `DSH_PROFILE` / `DSH_AGENTS_HOME` / telemetry，故不宣称这些 env 已隔离——隔离来自本 temp cwd、显式指向本 temp 的 SessionPersistence 与固定 adapter。node 由 PATH 解析（本次记录 v24.18.0），不把 argv 写成固定绝对 node 路径。

【实测】Stage A（12/12、rc 0；child `CC0AF446…`；不可变归档 `runs/2026-12-11T070640Z-stage-a`）：真实 AgentLoop / SessionStore / SubagentRuntime / spawn provider / SandboxPolicyService / JSONL 持久化组成的池连续 **3 轮同一 childId**，每轮模型实际请求 `tools=[]`、child `sandbox/mode=read-only`；park 后 run 冷恢复同一 childId；dispose 返回 confirmed（interrupt+drain）且已从 registry 移除；负例「mode 错 + requireReadOnly」被池 fail closed 拒绝。

【实测】Stage B（11/11、rc 0；child `CF649127…`；不可变归档 `2026-12-11T070644Z-stage-b`）：真实 GoalService + goal-round-driver 自行产生 round 1..3（`source.kind=goal`，未手编），**3 main / 3 child**且 3 轮同一 observerSession；每次 child 真实请求 `tools=[]` 且 user 文本含新 policy 三句标记；child 真实 header `parentSession=父会话`、`origin=subagent`；identity.json 真落盘、同 childId、turns=3；goal 终态 `blocked` 由宿主 `maxGoalRounds=3` 正常关闸（`round-limit`），**不是观察者 pause**。

【实测】执行史不是一次通过：Stage A 共 6 次（4 fail / 2 pass），Stage B 共 7 次（5 fail / 2 pass）；早轮只有当时真实 zstd/transcript，原 results/logs 被后次同路径运行覆盖且无备份，**不造副本**。B 轮曾因未挂 `session-query` 续接失败，挂真实服务后通过——这是环境前置，不算插件故障。

【未验】模型按策略自主决策、生产 provider/真实外部模型、真实 Host 加载、共享 GUI 部署；固定回复只证链路，不证智能判断。

### 新 worktree 干净复现（r281，本地）

【实测】新 worktree 公开 `init` 生成 **110 文件**；layout 与 **144 条 link 有效**，其中 **20 条 external 指本 worktree**；ASCII 空格 / decoy install / 中文+空格三个实例文件集合与测量相同；从 decoy cwd 运行 doctor/instructions 时 profile/rules 正文 hash 指本 worktree；缺 reading 或坏 path base 被拒，合法 local contract edit 按 **current bytes** 实读接受（SHA 等于被编辑文件）。**不证明准入通过、读取义务等价或全语义迁移**：portable schema 1 required 4 与源 schema 2 通常 8 的 phase/role 等价仍 unknown，不设合同冻结闸；新 worktree 0 code commit。

## 2026-12-04 干净克隆复现：开发依赖前置与两轮真实读数

【实测】从公开提交 `f41592b` 克隆到全新目录（未改动工作树），用只带标准库的解释器（Python 3.12.14）跑统一入口，**首轮不是绿的**：

| 段 | Ran | 用时 | 结果 |
|---|---|---|---|
| 事务运行时 | 272 | 16.584 s | OK |
| 仓库 unittest | 1589 | 201.129 s | **FAILED**（failures=22, errors=2, skipped=29） |

逐条读原始日志归因：21 项因解释器没有 `pytest`（用例内部要起 `python -m pytest … --junitxml`，子进程 exit 1、`stats{total:0,passed:0}`，表现为「断言失败」）；2 项因没有 `cryptography`（`listen` 启动前拒绝并报 `ChannelUnavailable`）；剩 1 项 `WinError 10053` **原因未确证**，不并入上面两类。

【实测】在仓库外的隔离 venv 里只补 `pytest 9.2.0` 后重跑同一入口：运行时 272 项 OK（27.748 s）；仓库 unittest 1589 项降为 **failures=4, errors=1, skipped=29**（287.981 s）。原先 21 项 pytest 相关红全部消失，佐证上面的归因。

剩余 5 项分三类（**2 项明确缺 `cryptography` + 1 项连接中断未确证 + 2 项 zero-budget**），都**没有改测试或源码**：

- **2 项** `test_channels_cli` 明确因缺 `cryptography`（`listen` 启动前就拒绝并报 `ChannelUnavailable`）。本轮该 4.0 MB 轮子两次下载 `ReadTimeoutError`（同一文件、同一主机），按「不盲重试网络」停手；本机 pip 缓存与已知离线轮子目录里都没有 Windows 版 `cryptography`，因此**缺口如实保留**。
- **1 项**是 `WinError 10053` 本地连接中断，**原因未确证**，不并入 `cryptography` 缺口，也不计入 zero-budget。
- 2 项 zero-budget 用例：`test_bench.test_zero_budget_stops_immediately_but_still_writes_a_summary`（`summary["stopped_early"]` 为 False）与 `test_unfix.test_zero_budget_stops_immediately_but_leaves_a_file`（未见「预算用尽」，而是 `建红相位 worktree 失败：fatal: invalid reference: bebbd68^`）。**原因未确证**，留待独立判断，本轮不作结论。

`skipped=29` 两轮相同。历史节的 11 项跳过指 POSIX worker 与进程组停止，与本轮 29 项不是同一口径，**未逐项归类**，不互相折算。

前置入口见 [requirements-dev.txt](<../requirements-dev.txt>)：`pytest`（保守范围 `>=9,<10`，只实测 9.2.0）+ 复用 [requirements-feishu.txt](<../requirements-feishu.txt>) 的 `cryptography`。装进仓库外的 venv，**不装进共享或系统 Python**；装了这两个包也不等于宿主已加载、通道可用或真实部署完成。

两轮原始日志与逐条取证留在我方的复现临时目录，本仓库不复写私有日志，也不把第二轮当作首轮的替换：首轮红是本次结论的一部分。

## 2026-11-13 历史回归

【实测】统一入口 `python -X utf8 -B research.py selftest --plugins` 退出码0：事务运行时272项通过；仓库unittest共1,270项，其中1,259项通过、11项跳过。Python合计**1,531项通过、11项跳过**，总发现1,542项。Windows跳过的11项仍是POSIX worker与进程组停止，不记为通过。

五个插件另有**285条编号自检全部通过**：指令过滤37、外部事件109、文档遗漏75、观察者运行64（core23 + 接线41）；另加**UI的1组VM显示回归通过**，不把它折算成编号断言。统一入口现在也发现`*.test.mjs`，因此UI测试确实执行。

| 本轮新增证据 | 已证明的行为与限制 |
|---|---|
| 观察者与通知 | 普通目标和round0不介入；首个自动轮介入；模型错误与pause继续；后置读取失败不误block；真人输入不重复；CAS完成先被宿主接受；卸载追踪已存在和已排队goal；通知关闭不spawn。均为模拟宿主，不证明真实加载 |
| UI与配置 | 三元组匹配、原件引用不变、缺原生渲染器降级；真实Node生成五插件配置，UI的Loader disabled生效语义已核；无真实GUI刷新证据 |
| 等待与写页 | DESIGN_*文件和目录拒绝、archive例外；空模板实际安装；R8/R9完整读取路径改写到工作区；接料缺负责人判断退出9、供料后通过 |
| 起跑留证 | gate/control显式null不绕过；分数精确比较；探索与旧格式兼容；minor_fix可走；预检不建run，实际起跑绑定wf_runs；失败零子进程/零远端适配调用 |
| 预期编号 | 对比改前Git基线，预期表和验收表均109个编号、无重复，顺序完全相同 |
| 公开静态检查 | Python AST、JSON、Markdown本地链接及已知私人模式0错误；新增私人通道ID模式。不是穷尽隐私识别 |

完整变更与中性指纹见[同步记录](<FRAMEWORK_SYNC.md>)。新克隆与安装证据单列在本节后续记录；生成配置、模拟宿主和本地测试不证明真实部署完成。

## 2026-11-13 新克隆与安装

【实测】从公开提交克隆到全新目录，使用克隆内CLI初始化空工作区；没有复制原工作目录或忽略文件。主目录和该新克隆均分别运行完整selftest --plugins，结果一致：Python1,531项通过、11项跳过，插件285条编号自检加UI一组通过。以下安装和打包均取自Git已跟踪文件。

| 检查 | 实测结果 |
|---|---|
| 安装清单 | 106个文件，457,458字节；每项目标字节数和SHA256均与回执相等 |
| 链接与路由 | 86份Markdown、132个本地链接、15条组织路由路径、17条完整读取路径通过；13个框架外部引用单列 |
| 空库 | topics与experiments行数均为0；未导入历史研究数据或旧授权 |
| 换机输入 | 五个插件入口生成成功，通知关闭，UI显式Loader开关正确；host_modified=false、host_verified=false |
| 可重建插件包 | 两插件分别实际npm pack与清单verify成功；逐个读取tgz，均恰含6个运行文件，每个文件与源清单SHA256一致 |
| Git公开源码 | 新克隆325个源文件的静态语法、链接与已知私人模式检查0错误 |

压缩包只在本地生成，不加入Git。tgz整体字节可能随npm与压缩实现变化，逐文件哈希才是本次可重建内容的核对依据。以上均不涉及真实模型、宿主安装、通知发送或远端实验。

## 2026-11-13 实际读取路径核验

【实测】独立只读会话从项目入口沿链接找行动依据，并用工具全文读取预期、逐项验收、运行说明、DSH、计划、等待簿、机制、scribe、读取与维护契约。第二次核验全文读取8份当前验收文档；不是只看负责人摘要。能区分goal与推进器并用、真人resume、单一等待落点、scribe返核、两类preflight及真实部署未验。反向测试确认旧换机路径不存在，并沿入口找到当前恢复文档；119份Markdown本地链接扫描0断链。

发现并修正了安装后的必读路径、真实UI开关、历史计数混用、五插件表缺两行及预检退出码漏写2等问题。此处证明文档导航和工具实际读取，不证明真实宿主已自动注入全文。

## 2026-11-09 历史集成回归

在仓库根运行：

```powershell
python -X utf8 -B research.py selftest --plugins
python -X utf8 -B tools/check_repository.py
```

【历史实测 2026-11-09】当次完整回归退出码0：事务运行时272项通过；其余unittest共1,173项，其中1,162项通过、11项跳过。Python合计**1,434项通过、11项跳过**。三个插件另有**221条断言通过**。本次包含监控默认关闭、审计减负、实际实现字节绑定、程序生成短声明、可选判据source、专题三份骨架、旧专题补建与本地/远端/下一轮入口的组合验证。

跳过的 11 项属于 [SSH 后端测试](<../tests/test_ssh_backend.py>)的真实 POSIX worker、硬超时与进程组停止。本机为 Windows；这些用例尚未在 POSIX 机器现场运行。

新增同步规则、109编号对比与中性源指纹见[最新同步记录](<FRAMEWORK_SYNC.md>)。本次还实测全新分层初始化、安装文件哈希与链接、空数据库，以及公开documents命令的幂等补建与空骨架拒收。

## 历史行为证据与持续边界

| 功能 | 实测范围 |
|---|---|
| 空工作区起步并继续下一轮 | [冷启动集成](<../tests/test_cold_start.py>)6 项：公开 init、真实 Git/venv、真实 Monitoring 与 Accounts/Admission、DSHHost 解析合成独立派工日志、真实子进程及退出码、复盘、自动快照与报告、scribe 字节回执；第二轮共用同一预算账户，未知实际费用的两笔预留均保留，未复盘阻断第三轮 |
| 预算授权顺序 | [准入测试](<../tests/test_admission.py>)核可信用户事件的会话内 seq 与跨会话宿主时间；迟到 renew 不能复活已撤回账户；拒绝新实验授权时无实验或事件残留 |
| 意图撤回与替换 | [监控测试](<../tests/test_monitoring.py>)及[公开命令测试](<../tests/test_monitoring_cli.py>)：自然语言原话须有最新、独立 spawn 报告绑定同一动作和同一条原话；无报告或绑定不符均拒且账本不变；旧 JSON 命令兼容 |
| 材料包不被覆盖 | 冻结墙钟与随机数验证 prepare 的追加序号仍能区分；已存在 id 必须拒绝覆盖 |
| 飞书加密收件 | [加密测试](<../tests/test_feishu_encryption.py>)：官方固定向量及本地生成的 challenge、文字和卡片点击，经过验签、AES-256-CBC 解密、认证、DecisionService 入账；假卡片不会批准；全程假凭据、假传输或回环 HTTP |
| 通道入口 | [通道命令测试](<../tests/test_channels_cli.py>)：配置引用不回显凭据；doctor 不构造通道或建库；listen 缺 cryptography 时启动前拒绝且不写库；收件监听只将已认证事件交给裁决服务 |
| 真只读服务 | [只读测试](<../tests/test_readonly_services.py>)：缺库不建、缺 schema 不迁移、写入口拒绝；实际 check/status/authorize-check 不产生业务写入；WAL 无共享内存时拒绝，避免忽略已提交 WAL 数据；已有共享内存的活动库允许 SQLite 读锁更新锁字节 |
| 受管远端执行 | [远端集成](<../tests/test_remote_workflow.py>)47 项：本地与远端共用起跑复核；claim 和发送前复核授权、来源、审计与监控；失败不发送；共享同笔预算、真实 Runtime/Scheduler 资源租约；unknown 保留预算与资源；起跑立即生成 reporting/AI_WORK 投影，投影失败不阻安全取消 |
| 远端停止判定 | [停止安全测试](<../tests/test_ssh_safety.py>)41 项：假进程与假进程组覆盖晚启动、超时、残留子进程、错 token/request/attempt；两个真实本地进程验证锁排他；没有把这些用例称为真实 POSIX 停止 |
| 实际环境指纹 | [环境测试](<../tests/test_ssh_environment.py>)：真实临时 venv 的安装包元数据改变会改变环境指纹，声明包列表不能替代实际探测 |
| 完整指令 | 全文材料生成、逐来源 SHA256 与范围核对；source 143,178 B、bundle 145,597 B、最大来源18,105 B、建议总上限181,996 B；这组数只是测量，不证明模型实际收到全文 |
| 复盘下一轮交接 | [复盘v2测试](<../tests/test_review_continuation.py>)14项：判据与原始证据、成本范围、负责人、是否需批准；旧记录保持 legacy unknown；待批准的交接不签发执行批准；冷启动已使用 require_version2 |
| 普通提问与可信回复 | [问题测试](<../tests/test_questions.py>)39项：真实 Store/Inbox/Delivery、FeishuChannel本地认证及公开CLI；错问题号、歧义、旧时间、非有限时间拒绝；普通待答默认非阻断，enqueue仅排入交付队列 |
| 当前检查与实验关联 | [统一检查](<../tests/test_assurance.py>)39项与[工程问题](<../tests/test_issues.py>)34项：16项清单、旧哈希查重兼容、追加关联、实际冻结预算绑定、阶段正确的远端租约；缺表只读零写，费用未知不假结算 |
| 下一轮与跨专题排序 | [推进组合](<../tests/test_progress_advancement.py>)30项与[远端预检](<../tests/test_progress_remote.py>)17项：真实 Workflow/Admission/Runtime/assurance 组合；静态空超期快照不能绕过可信Inbox，远端用 remote start 命令，检查器缺失不降级；显式候选按冻结阶段和正式资源键排序，不自动启动 |
| 回复来源与时间边界 | [回复绑定](<../tests/test_reply_binding.py>)5项：同号异源需分别实际回复、无来源旧回执不算证明、无效时间不可判、真实只读查询不改库或产生sidecar |
| 公开源文件 | Python AST、JSON、Markdown 本地链接与已知私人模式检查；不声称识别所有可能的私有值 |

上表沿用三插件时期的历史测量；当前五插件与Python计数以前节为准。插件自检与Python unittest分列。Python 内核使用标准库；加密收件测试另使用可选 `cryptography`，本次环境已安装。观察者插件需要Node.js 20.3+，真实 DSH 压缩日志解码需要 Node.js 24+。

## 独立于合成测试的宿主探针

【实测】真实 DSH 子会话的独立派工、父子绑定与报告原文相等已核。真实 scribe 从材料写出八节页面，经持久宿主日志回演核字节，得到 `verification=verified`、`session_verified=true`、`delivery_verified=false`。这不证明用户看到了页面。

【实测】真实目标事件已只读重放；实际受管工具任务与持久日志的绑定已核。任务绑定不证明任务仍活着，也不证明唤醒已送达。目标的进程内自动推进激活状态仍为 unknown。公开仓库不附真实会话标识、日志、页面正文或任务命令。

V1–V3 只有三个合成语义案例的一次独立核。V1 首次报告引用了材料范围之外的未来信息，拒绝后修订通过；不能写成首次通过或机械隔离已证明。另两例分别检查结果夸大与合理探索。样例不等于真实会话中的持续监控已经验收。

## 现场验收与能力边界

以下仍未验证：真实飞书租户加密推送、送达、权限与群 @ 条件；真实 SSH/POSIX 停止；真实云机与正式评测器；平台提交；模型请求的完整指令注入；长期无人值守恢复与唤醒送达。

远端代码与题单上传是部署方的独立步骤，本模块没有自动scp上传入口。公开start按同一个监控开关判断：默认关闭不要求意图原话与报告，用户显式启用后再核可信宿主原话和独立报告。执行授权与预算始终独立核验；测试中的假传输不替代这些前置条件。

停止证明来自绑定到本次 request/token/attempt 的 worker 回执，桥接层没有第三方进程观察源。worker 只核本 job 的进程组，不覆盖子进程主动 `setsid` 逃逸；更强保证需要 cgroup/namespace。Windows 无可靠进程组枚举，实际运行后的终态因此保留 unknown；没有启动过的任务可用 never-launched 证明。停止进程组不等于机器空闲或整机关闭。

本地测试通过不证明研究结论成立，不证明真实授权或实际送达。全部109条预期的对应实现及边界见[迁移功能验收](<EXPECTATIONS_ACCEPTANCE.md>)。

## Git 交付

源码、空配置、契约、模板和合成测试随 Git 交付。测试夹具只包含合成内容；运行数据库、部署配置、真实凭据及私有宿主探针均忽略。推送结果以本地提交与远端 main 实际核对为准。
