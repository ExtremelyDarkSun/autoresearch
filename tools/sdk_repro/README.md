<!--
GENERATED-BY: r289 SDK 复现入口
LAST-EDIT: 2026-12-11（首次提交）
PURPOSE: 说明可选的 SDK 复现入口：在本地已构建 DSH SDK 上跑观察者真实子会话生命周期（固定 provider）。
ORIGIN: r278 的真实 SDK 集成验收（Stage A/B），提纯为仓库内可复用脚本；不依赖原 temp 绝对路径。
CUMULATIVE-DELTA: 首版。A=真实 SDK 池三轮/挂起恢复/停止确认/错模式拒绝；B=真实 goal 轮三轮同 child + tools[] + policy + identity + header。
-->
# SDK 复现入口（可选）

在**本地已构建**的 DSH checkout 上，用唯一替身（进程内脚本化模型回复）复现观察者插件的真实 Agent / Session / 子会话生命周期。它**不是**默认 selftest 必需项：不装 DSH 也能跑项目其它部分。

## 运行条件

- 一个已构建的 DSH checkout：各包有 `lib/index.js`（缺构建件会非零退出，**不下载、不安装**）。
- node 解释器（用 `--node` 指定绝对路径最稳）。
- Windows（脚本用 junction 做只读解析）；不需要网络、外部模型或凭据。

## 用法

```powershell
python -X utf8 -B tools/sdk_repro/run_repro.py `
    --sdk-root "D:\path\to\dsh-checkout" `
    --node "C:\Program Files\nodejs\node.exe" `
    --case all
```

- `--plugin-root` 缺省按本文件位置定位 `kernel/hosts/dsh/plugins/goal-observer`，不按 cwd 猜。
- 每次运行在 `--out-root`（缺省系统临时目录）下**独占创建** `sdk-repro-<时间戳>-<随机后缀>/`，不覆盖旧结果。
- 该目录内：`run.json`（argv/pid/rc/耗时/环境覆盖）、`versions.json`（SDK 模块 version + lib SHA、插件文件 SHA）、`case-a|b/`（stdout/stderr/result.json/run.meta.json）、隔离的 `home/`、`dsh-*`、`tmp/`、`profile/`。
- 每 case 默认 180 s 上限；超时会杀掉自己那棵进程树。

## 它证明什么、不证明什么

- 证明：真实 SDK 组件能建真实 Agent/Session/子会话，portable 插件能 apply、能按真实 goal 轮介入；child 请求 `tools=[]`、`sandbox/mode=read-only`、`header.parentSession` 正确、identity 落盘同 childId；挂起/恢复、停止确认与错模式 fail-closed 行为。
- 不证明：真实模型按策略自主判断、真实 Host 加载/部署、外部服务与网络行为。固定 provider 输出只证链路。

## 边界

- 只读 import DSH 已构建包；SDK 包以只读 junction 进入本轮临时 profile，不共享写。
- 不复制 credentials / 真实 session / identity；HOME、DSH_*、TEMP 全部指向本轮目录。
- 失败如实非零退出；缺依赖只做本地预检，不建 context/child。
