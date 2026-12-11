<!--
GENERATED-BY: r289 SDK 复现入口
LAST-EDIT: 2026-12-11（合并前修正）
PURPOSE: 说明可选的 SDK 复现入口：在本地已构建 DSH SDK 上跑观察者真实子会话生命周期（固定 provider）。
ORIGIN: r278 的真实 SDK 集成验收（Stage A/B），提纯为仓库内可复用脚本；不依赖原 temp 绝对路径。
CUMULATIVE-DELTA: 2026-12-11：UTC 时间戳说明、junction 不承诺写保护、环境变量覆盖准确列、入口文件前后 SHA 边界、cmd 元字符路径限制、B 增 goal-observer 事件断言。
-->
# SDK 复现入口（可选）

在**本地已构建**的 DSH checkout 上，用唯一替身（进程内脚本化模型回复）复现插件的真实 Agent / Session / 子会话生命周期。它**不是**默认 selftest 必需项：不装 DSH 也能跑项目其它部分。

默认 `--case all` 仍只跑 A/B（goal-observer）；`--case plan-author` 是**显式启用**的独立 case（plan-author 插件两轮同作者链路）；`--case ask-followup` 是**显式启用**的 goal-observer 11 项 followup 检查（同线程内存 raw），都不改变 A/B 语义。

## 运行条件

- 一个已构建的 DSH checkout：预检只核对直接 import 的 12 个模块、插件解析用的 4 个模块与**本轮 case 组显式需要的额外包**（`plan-author` 另需 `@deepseek-ai/dsh-tools`）的 `lib/index.js`（缺构建件非零退出，**不下载、不安装**）。这些模块的**传递依赖**不在预检内，导入期缺依赖会如实非零，此时仍未建 context/child。
- node 解释器（用 `--node` 指定绝对路径最稳）。
- Windows（脚本用 junction 建立解析入口；junction **不提供写保护**，也不改源包 ACL/属性，因此不承诺源包不可写）；不需要网络、外部模型或凭据。
- 路径不要含 `& | < > ^ % ! " '` 等 cmd 元字符：脚本在建 run 前预检拒绝并非零退出（0 spawn）。

## 用法

```powershell
python -X utf8 -B tools/sdk_repro/run_repro.py `
    --sdk-root "D:\path\to\dsh-checkout" `
    --node "C:\Program Files\nodejs\node.exe" `
    --case all

python -X utf8 -B tools/sdk_repro/run_repro.py `
    --sdk-root "D:\path\to\dsh-checkout" `
    --node "C:\Program Files\nodejs\node.exe" `
    --case plan-author

python -X utf8 -B tools/sdk_repro/run_repro.py `
    --sdk-root "D:\path\to\dsh-checkout" `
    --node "C:\Program Files\nodejs\node.exe" `
    --case ask-followup `
    --plugin-root "D:\path\to\repo\kernel\hosts\dsh\plugins\goal-observer"
```

- `--case`：`a`／`b`／`all`（旧 A/B；`all` 默认仍只跑 A/B）、`plan-author` 或 `ask-followup`（显式启用）；`--plugin-root` 缺省按 case 组定位（A/B / ask-followup → `goal-observer`，`plan-author` → `plan-author`），不按 cwd 猜。
- 每次运行在 `--out-root`（缺省系统临时目录）下**独占创建** `sdk-repro-<UTC 时间戳>-<随机后缀>/`，不覆盖旧结果。
- 该目录内：`run.json`（argv/pid/rc/耗时/环境覆盖/入口 SHA 前后）、`versions.json`（SDK 模块 version + lib SHA、**本轮插件**文件 SHA）、`case-<case>/`（stdout/stderr/result.json/run.meta.json）、隔离的 `home/`、`dsh-*`、`tmp/`、`profile/`。
- 每 case 默认 180 s 上限；超时会杀掉自己那棵进程树。杀树后 10 s 仍无法确认退出时记 `cleanup_unconfirmed=true` 并整体非零（不把未确认写成“已回收”）。
- 结果没有 fail-open：case 结果缺失/空、`schema`/`passed`/`failed`/`checks` 不合本文件声明的形状、或入口 SHA 前后不一致，都会并入 `run.json.failed` 并整体非零（两份 entrance manifest 原样留档）。
- 初版（2026-12-11 早段）目录名里的 `Z` 实际是本地 UTC+8 的字符串；本次修正后时间戳为真 UTC。旧目录与 JSON 保持原字节，不重命名、不改写；这不影响两 case 的 22 项检查。

## 它证明什么、不证明什么

- 证明（A/B）：真实 SDK 组件能建真实 Agent/Session/子会话，portable 插件能 apply、能按真实 goal 轮介入；child 请求 `tools=[]`、`sandbox/mode=read-only`、`header.parentSession` 正确、identity 落盘同 childId；父 session 恰有 3 条 `source.kind=goal-observer` 且其 `source.observerSession` 等于本 childId；挂起/恢复、停止确认与错模式 fail-closed 行为。
- 证明（`plan-author`）：真实 parent agent-loop 经工具调用三轮（同 parent；同 workflow 两轮 + 新 workflow 一轮）——宿主实际 `subagents.startContinuable/sendMessage` 调用计数为 start=2/send=1；同 workflow 两轮复用**同一 childId**（2 次 child LLM 请求同 session），同 parent 的新 workflow 是不同的 child；v2 声明 baseline=v1 且版本递增；child 无工具、read-only、`header.parentSession` 正确、`spawn` 非 fork；**四类材料各自的内容值 marker**（design objective / fact text / outcome summary / review 原文，review `id=R1`、`about_version=v1`、`source=fixture`）在对应轮次的 child prompt 里可核，且第 1 轮不假装有结果/审阅；第 1 轮 child 独有输出句子出现在第 2 轮 child 实际请求 messages（历史保留，不是重新注入 v2 schema）；tool result 是完整正文而非路径，`plan_text`/`sha256` 由 **独立复算**（不 import 生产 formatter，按 string/object 规范）与 tool result、盘面正文逐字对应；v1 投影在第二轮父 system、v2 完整正文与结束标记在第二轮工具结果之后的下一次真实父请求（无完整性警告）；父 chat 私密 marker 与父 system 独有 marker（含 currentPlanSection 草稿声明）不出现在 child 请求；child 真实会话 JSONL 可逐 JSON 读出 2 assistant/message + 2 turn/end（`user/message>=2`，spawn 首轮可能有空 prompt 占位），父 JSONL 3 个 `tool/result`。
- 证明（`plan-author` 负例，独立 Context/state 子目录，不污染主正例）：盘面已有 v1 时缺 v2 `baseline_version` 在**该次** start/send 0 增长下被拒（`PLAN_AUTHOR_BASELINE_REQUIRED`）；模型在 v2 轮回退成 v1 被拒（`PLAN_RESULT_VERSION_NOT_ADVANCING`），该次 `send=1` 确已续接过，且只断言 version/revision/plan_text/plan_sha256/history 长度不变（允许 turns/historyChars/updatedAt 变化）；错 baseline（`v9`）被拒（`PLAN_AUTHOR_BASELINE_MISMATCH`）且该次 start/send 不增长。
- 证明（`ask-followup`，仅在其成功运行后声明）：真实 local SDK 装配 + 固定 scripted provider 下 **11/11**：notice 首次出现在父 provider request、replay 同 source 不同 id、timeout 过滤后新增 user 消息仅 1、voided / human block 可达。**另有独立临时冻结探针对照 9/11→11/11（同一冻结 fixture）；不与本仓库新入口这次 11/11 合并**（新入口未测修前 9/11）。**raw 是进程内内存数组（不是磁盘 JSONL）**；1.4 s 级退出前磁盘 JSONL 未 flush，**不称重启恢复**；不证明真实模型 / 真飞书 / 真实 Host。
- 会话 JSONL 解码说明：cases.mjs 按 zstd MAGIC 扫帧拼接只是**本 case 的临时便利**，不声称通用 zstd parser；坏行/坏帧必须抛错（fail），不静默跳过。
- 不证明：真实模型按策略自主判断、真实 Host 加载/部署、外部服务与网络行为；也不证明两轮正文在研究语义上"更好"（夹具正文是合成文本）。固定 provider 输出只证链路；进程内固定 adapter 不等于网络阻断。

## 边界

- 只读 import DSH 已构建包；SDK 包以 junction 进入本轮临时 profile，**仅供模块解析**（不施加写保护、不改 ACL/属性）。
- 入口 SHA 只覆盖已记录的 13 个模块 `lib/index.js` 与插件 5 件：`run.json` 的 `entrance_sha256_before/after` 只说明这些记录前后一致，**不**声称整个 SDK 目录被冻结。
- 环境变量只覆盖 `HOME USERPROFILE DSH_HOME DSH_AGENTS_HOME DSH_PROFILE DSH_PROFILE_DIR DSH_TELEMETRY_DIR TEMP TMP`，其余继承；另显式设 `DSH_TELEMETRY_DISABLED=1`。这不等于所有 `DSH_*` 都已隔离，也不证明所有 credentials 都不可达。
- 不复制 credentials / 真实 session / identity；失败如实非零退出；缺依赖只做本地预检，不建 context/child。
