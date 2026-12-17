<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

<!--
GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 13:10 +08:00)
LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 15:13 +08:00)（标注方案未采用、禁止按旧说明安装，记录原生创建权限缺口，撤回热更新泛化结论）
PURPOSE: 记录专题准入桥的线协议、判定表、安装与回滚步骤、安全边界。
ORIGIN: none
CUMULATIVE-DELTA: 首版候选保留；默认轮数 20、请求字段白名单、完整 session uuid。2026-11-20：用户选择只改项目，本方案未采用且未安装；说明创建权限缺口与安装失败结论的边界，旧安装步骤仅作追溯。
-->

# @local/dsh-topic-admission（未采用的候选方案，请勿安装）

> **状态：未安装，项目不再依赖此方案。** 用户选择“只改项目，不改 DSH”。本目录保留本轮候选实现及离线测试，供追溯，不是部署入口。当前项目接手方案改为核对既有原生 goal 工具的真实短时返回；实现与验证以 读取契约（旧版引用，参见[公开版相关说明](<../../../contracts/reading_policy.md>)） 为准。以下安装步骤及状态表仅记录旧候选方案，不应执行，也不证明真实宿主已经生效。

> **权限复核缺口：** 本候选桥的 `ctx.goals.create` 没有复用原生 `create_goal` 工具的直接人类回合权限检查。只检查 loopback、token 与活会话不能代替该权限。因此不能把本桥的离线通过视为可部署验收；本轮没有安装或运行其真实建 goal 路径。

宿主侧专题准入桥。给**指定工作目录**里**活着的那个会话**保证一个真实的 `[观察者]` 原生 goal；它不伪造会话、不写会话日志、不替人恢复被停下的目标。

## 它解决什么

专题接手的 Python 侧（`topic_cli.py` 一类）无法直接调宿主 goal 服务：`/api` 的 Typert RPC 要浏览器 cookie，外部进程拿不到；而 `ctx.goals` 只接受**注册表里那一个 Agent 实例**，自造一个 id 会被 `GOAL_AGENT_NOT_LIVE` 拒绝。本插件在宿主进程内持有 `ctx.agents` / `ctx.goals`，对外只暴露一个本机 HTTP 端点。

## 线协议

`apply` 时生成随机 token（`randomBytes(32)`），写 descriptor，并注册路由；**认证只比内存里的 token**，descriptor 事后被改也不会被当成新凭据。

descriptor（默认 `temp/topic_admission/host.json`；POSIX 平台上写 0600，Windows 由该目录 ACL 决定，写入走临时文件 + rename）：

```json
{
  "protocol": 1,
  "endpoint": "http://127.0.0.1:19387/topic-admission",
  "token": "<32 字节 base64url>",
  "createdAt": "2026-11-20T05:10:00.000Z",
  "projectRoot": "<LOCAL_ROOT>\\<WORKSPACE_NAME>",
  "pid": 8840,
  "version": "0.1.0"
}
```

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/topic-admission/health` | `{ok,plugin,version,protocol,pid,endpoint}`，同样要 token |
| POST | `/topic-admission/ensure-goal` | 创建或沿用 goal，返回真实 view |

请求头：`Authorization: Bearer <token>`（也接受 `x-topic-admission-token`）、`Content-Type: application/json`。只接受回环 `remoteAddress`；带 `Origin` 一律 403。

请求体：

```json
{ "session": "<DSH_SESSION_ID 原样，带不带 session- 前缀都归一化>",
  "topic": "combo-optimize",
  "objective": "[观察者] 专题：combo-optimize。本轮的假设台账与停止条件……",
  "projectRoot": "<LOCAL_ROOT>\\<WORKSPACE_NAME>" }
```

字段是**白名单**：只接受 `session` / `topic` / `objective`（必需）与 `projectRoot`（可选）；出现任何其他字段（例如 `maxGoalRounds`）直接 400，避免“带个参数就当作被授权”。轮数不由调用方决定：插件固定使用配置的 `defaultMaxGoalRounds`（默认 **20**，与运行手册示例一致），且必须 ≤ `maxGoalRoundsLimit`（默认同为 20；运维要放大时才显式改）。

`session` 必须是**完整 uuid**（可带或不带 `session-` 前缀），不是 uuid 一律 400；插件对两种写法都去注册表里试，响应回注册表里的**精确 id**（可能不带前缀）。

成功：`{ok:true, session, topic, goal:{id,revision,objective,phase,activation,roundsStarted,maxGoalRounds,createdAt,updatedAt}, action:"created"|"reused"}`。
失败：`{ok:false, code, message, ...}`，HTTP 400/401/403/405/409/413/415/500。

## 判定表（全部 fail-closed，插件不调用 resume/pause/complete/clear）

| 当前状态 | 结果 |
|---|---|
| 无 goal | `create` → 回读校验 `phase=active`、`activation=armed`、id/revision 一致 → `created` |
| `phase=complete` | `create`（宿主允许替换）→ `created` |
| `phase=active` + 同 topic marker + `armed` + 有余额 | `reused`，不写任何状态 |
| `phase=active` + 别的 topic | 409 `goal-conflict`，不覆盖 |
| `phase=active` + `disarmed` | 409 `goal-disarmed`，提示真人 resume |
| `paused` / `blocked` | 409 `goal-paused` / `goal-blocked` |
| `roundsStarted ≥ maxGoalRounds` | 409 `goal-budget-exhausted` |
| session 不在活注册表 | 409 `session-not-live` |
| 会话 `header.cwd` ≠ 配置 `projectRoot`（或缺失） | 403 `project-mismatch` |
| 创建后回读不符 | 500 `readback-mismatch`，不返回成功 |

marker 以中文句号收尾（`[观察者] 专题：<topic>。`），所以 `abc` 与 `abc-def` 不会互相误判；解析取头部之后**第一个**句号，objective 在句号后可以继续写正文。

## 安装（不重启那台正在跑的宿主）

先做离线自检（不需要宿主、不联网、不写真实状态）：

```powershell
node install\dsh-topic-admission\selftest.mjs      # 期望 PASS 39/39
node -e "import('<WORKSPACE_ROOT>/install/dsh-topic-admission/index.js').then(m=>console.log(m.name,m.inject))"
```

`dsh plugin --profile desktop add …` 会被拒（`dsh/lib/bin.js` 里写着 desktop 由 Electron 应用独占）。当前会话也没有 `plugin_manager` 工具，所以走**运行中宿主自己的 operator RPC**：在已登录的 GUI 页面（`http://127.0.0.1:19387`）的 DevTools 控制台里执行，cookie 自动带上。

```js
// 1) 安装（本地绝对路径 bundle）
await (await fetch('/api/pluginManager/installBundle', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    type: 'client-request', rpcId: 'install-topic-admission-1',
    method: 'pluginManager/installBundle',
    payload: { args: { spec: '<LOCAL_ROOT>\\<WORKSPACE_NAME>\\install\\dsh-topic-admission' } },
  }),
})).json()
// 期望 result.ok === true 且 application === 'applied'（不是 restart-required）
```

```js
// 2) 核对 bundle 与插件行
await (await fetch('/api/pluginManager/listBundles', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ type: 'client-request', rpcId: 'lb-1', method: 'pluginManager/listBundles', payload: { args: {} } }),
})).json()
await (await fetch('/api/pluginManager/listPlugins', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ type: 'client-request', rpcId: 'lp-1', method: 'pluginManager/listPlugins', payload: { args: {} } }),
})).json()
// 期望 @local/dsh-topic-admission installed=true enabled=true；topic-admission 行 phase='active'
```

```powershell
# 3) 桥自证：读 descriptor（token 不落日志），打 health
$d = Get-Content 'temp\topic_admission\host.json' -Raw | ConvertFrom-Json
Invoke-RestMethod -Uri "$($d.endpoint)/health" -Headers @{ Authorization = "Bearer $($d.token)" }
# 期望 {ok:true, plugin:'topic-admission', version:'0.1.0', protocol:1, pid:<宿主 pid>}
```

回滚：同一个 console 调 `pluginManager/removeBundle`，`payload.args = { name: '@local/dsh-topic-admission' }`；或插件页停用。卸载会先移除路由，再按 token 自证删 descriptor。

> 本机实测（2026-11-20 13:20）：直接往 `~/.dsh/profiles/desktop/cordis.patch.yml` 追加一条绝对路径插件行，24 秒内路由仍 404，descriptor 未生成，随后已按备份回滚并核对原 hash。这只证明该次尝试未生效，**不能推出“改 patch 文件不会热生效”**。后续读源码确认宿主会监视 profile patch；当次条目是否用了正确的 `insert` 结构未完成独立验证。用户已选择不改宿主，本轮不再尝试。

## 安全边界

- **只在本机回环**：非 `127.0.0.1/::1` 一律 403，即使有人把宿主 bind 到 `0.0.0.0`。
- **没有浏览器面**：带 `Origin` 即拒，响应无 CORS 头；不收 query token、不读 cookie。
- **token 只在内存与 descriptor 文件里**；descriptor 只用于发现，不参与认证；文件被换掉不会放行新 token。
- **身份不伪造**：session 必须命中 `ctx.agents` 的活实例（完整 uuid），且 `header.cwd` 必须等于配置的 `projectRoot`。
- **不越权改状态**：插件只会 `get`/`create`；`resume`/`pause`/`complete`/`clear` 一次都没调用，停机授权留给人。
- **失败即关闭**：descriptor 写不进去就不挂路由（apply 抛错）；任何回读不符都返回 5xx，不返回“成功”。

## 已知限制

- marker 前缀由配置固定（`objectivePrefix`/`topicLabel`/`markerSuffix`）；核心若改口径必须同步。
- 只在 profile 组合了 `webServer` 时可用（desktop/web profile 满足；纯 headless 组合没有该服务，fiber 会等它）。
- 同名替换受 ESM 模块缓存影响，需要重启；升级请改包名或新路径。
- 一个宿主进程只有一个实例；多个 profile 各自写自己的 descriptor。

## 自检覆盖

`selftest.mjs` 用假 ctx 驱动 `apply`，39 条：配置校验、descriptor 字段、token 三种结果、非回环、Origin、404/405/415/400/413、字段白名单、非 uuid 会话、marker 边界、session 归一化（裸 uuid 与带前缀两种注册键）、不活会话、cwd 不符、创建+回读（默认 20 轮）、沿用、冲突、paused、blocked、disarmed、额度耗尽、完成替换、回读不符、状态读取失败、descriptor 被改、卸载自证删除、路由移除、进程内服务暴露。
