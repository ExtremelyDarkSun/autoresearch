<!--
GENERATED-BY: r289 SDK 复现入口
LAST-EDIT: 2026-12-11（合并前修正）
PURPOSE: 说明可选的 SDK 复现入口：在本地已构建 DSH SDK 上跑观察者真实子会话生命周期（固定 provider）。
ORIGIN: r278 的真实 SDK 集成验收（Stage A/B），提纯为仓库内可复用脚本；不依赖原 temp 绝对路径。
CUMULATIVE-DELTA: 2026-12-11：UTC 时间戳说明、junction 不承诺写保护、环境变量覆盖准确列、入口文件前后 SHA 边界、cmd 元字符路径限制、B 增 goal-observer 事件断言。
-->
# SDK 复现入口（可选）

在**本地已构建**的 DSH checkout 上，用唯一替身（进程内脚本化模型回复）复现观察者插件的真实 Agent / Session / 子会话生命周期。它**不是**默认 selftest 必需项：不装 DSH 也能跑项目其它部分。

## 运行条件

- 一个已构建的 DSH checkout：预检只核对直接 import 的 12 个模块与插件解析用的 4 个模块的 `lib/index.js`（缺构建件非零退出，**不下载、不安装**）。这些模块的**传递依赖**不在预检内，导入期缺依赖会如实非零，此时仍未建 context/child。
- node 解释器（用 `--node` 指定绝对路径最稳）。
- Windows（脚本用 junction 建立解析入口；junction **不提供写保护**，也不改源包 ACL/属性，因此不承诺源包不可写）；不需要网络、外部模型或凭据。
- 路径不要含 `& | < > ^ % ! " '` 等 cmd 元字符：脚本在建 run 前预检拒绝并非零退出（0 spawn）。

## 用法

```powershell
python -X utf8 -B tools/sdk_repro/run_repro.py `
    --sdk-root "D:\path\to\dsh-checkout" `
    --node "C:\Program Files\nodejs\node.exe" `
    --case all
```

- `--plugin-root` 缺省按本文件位置定位 `kernel/hosts/dsh/plugins/goal-observer`，不按 cwd 猜。
- 每次运行在 `--out-root`（缺省系统临时目录）下**独占创建** `sdk-repro-<UTC 时间戳>-<随机后缀>/`，不覆盖旧结果。
- 该目录内：`run.json`（argv/pid/rc/耗时/环境覆盖/入口 SHA 前后）、`versions.json`（SDK 模块 version + lib SHA、插件文件 SHA）、`case-a|b/`（stdout/stderr/result.json/run.meta.json）、隔离的 `home/`、`dsh-*`、`tmp/`、`profile/`。
- 每 case 默认 180 s 上限；超时会杀掉自己那棵进程树。杀树后 10 s 仍无法确认退出时记 `cleanup_unconfirmed=true` 并整体非零（不把未确认写成“已回收”）。
- 初版（2026-12-11 早段）目录名里的 `Z` 实际是本地 UTC+8 的字符串；本次修正后时间戳为真 UTC。旧目录与 JSON 保持原字节，不重命名、不改写；这不影响两 case 的 22 项检查。

## 它证明什么、不证明什么

- 证明：真实 SDK 组件能建真实 Agent/Session/子会话，portable 插件能 apply、能按真实 goal 轮介入；child 请求 `tools=[]`、`sandbox/mode=read-only`、`header.parentSession` 正确、identity 落盘同 childId；父 session 恰有 3 条 `source.kind=goal-observer` 且其 `source.observerSession` 等于本 childId；挂起/恢复、停止确认与错模式 fail-closed 行为。
- 不证明：真实模型按策略自主判断、真实 Host 加载/部署、外部服务与网络行为。固定 provider 输出只证链路；进程内固定 adapter 不等于网络阻断。

## 边界

- 只读 import DSH 已构建包；SDK 包以 junction 进入本轮临时 profile，**仅供模块解析**（不施加写保护、不改 ACL/属性）。
- 入口 SHA 只覆盖已记录的 13 个模块 `lib/index.js` 与插件 5 件：`run.json` 的 `entrance_sha256_before/after` 只说明这些记录前后一致，**不**声称整个 SDK 目录被冻结。
- 环境变量只覆盖 `HOME USERPROFILE DSH_HOME DSH_AGENTS_HOME DSH_PROFILE DSH_PROFILE_DIR DSH_TELEMETRY_DIR TEMP TMP`，其余继承；另显式设 `DSH_TELEMETRY_DISABLED=1`。这不等于所有 `DSH_*` 都已隔离，也不证明所有 credentials 都不可达。
- 不复制 credentials / 真实 session / identity；失败如实非零退出；缺依赖只做本地预检，不建 context/child。
