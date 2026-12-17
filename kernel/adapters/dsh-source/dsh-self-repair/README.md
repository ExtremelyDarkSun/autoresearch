<!-- LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本脱敏。区分原项目材料与可用链接。 -->
> 原项目归档。示例路径与会话标识已脱敏。旧环境的验收记录不代表当前安装状态。
> 当前安装步骤见[快速开始](<../../../../docs/QUICKSTART.md>)。

# dsh-self-repair —— 框架自修的完整链路（已部署 · 可执行）

// GENERATED-BY: archive-author-08 的自修链路主实现（DSH agent，2026-12-01）
// LAST-EDIT: 2026-12-01 最终版：补 controller 已部署事实（release `aabb86ec…`、本会话 native 工具可调用）、
//            真实同会话成功 + 失败回滚证据链接、observer 弱探针未验生产恢复、observer 源码改动未部署；
//            修正旧的 chain 2/2 → 3/3；测试计数按套件分开列（不合并总数）；区分「本地受控 fixture」与「真实 GUI 会话」。
// PURPOSE: 交代这条链的接口、边界、**已验到什么程度**与未验项；⛔ 不把「加载成功」写成「故障已修」。
// ORIGIN: §15.3（S1–S9）；`install/dsh-self-repair/{core,host,index,adapters}.mjs`；`packages/boot/{app-boot,hmr}`、
//         `packages/core/tools` 的公开 API；证据文件在 `temp/self_repair_20261201/out/`。
// CUMULATIVE-DELTA: v1 文档（只有临时 SDK 证据）→ 本版（补真实会话证据、部署事实与未验边界）。

> 对应预期 §15.3（S1–S9）。本文件是**接口 / 边界 / 证据索引**，不是「框架已全部修好」的声明。
> ⛔ 本目录不改专题页、不改 goal 状态、不改旧插件生产配置（observer 的 `repairMessage` 改动**未部署**）。

## 0. 当前事实（一句话）

- **controller 已部署**：profile 里的 entry 指向 `install/dsh-self-repair/releases/aabb86ecea74b2cf422231feebea7313cfadc1a81119851e4b2d1d0326ce0d4b/index.mjs`（4 个模块的字节**分别与冻结清单一致**），
  `ctx.selfRepair` 服务与模型工具 `self_repair` **在本会话里已可直接调用**（真实 `inspect`/`status` 已跑通）。
- **受控本地 Host 全链已真实通过一次**（同会话、同 parent scope）：坏实现 `nonceEcho=false` → `prepare/apply` v2 ⇒ `recovered`
  （entry/release/path 三项 true）→ 换 nonce 仍 v2 → 坏候选 ⇒ `failed-rolled-back`（configRestored/oldBehaviorOk/oldEntryActive 全 true）
  → 再探针回 v2 → 清理 fixture 条目 count 0、补丁恢复到 before 字节。证据见第 6 节。
- **生产 observer 仍只有弱探针**（服务面自报 `goalObserver.version`）⇒ 最多 `loaded-unproven`，**没有**验过「生产故障已恢复」。
- **observer 源码里的 `repairMessage` 改动未部署**（只在源码与 `archive/` 里），生产 release 仍指旧字节。

## 1. 它是什么 / 不是什么

**是**：一条**可参数化、可组合、能执行**的自修链 —— 定位「当前实际在跑的实现和版本」→ 冻结候选源码 →
跑**声明的**本地测试 → CAS 写入 + 公开 Loader 热载 → 在**同一 agent scope** 用带 nonce 的**行为探针**确认新实现
→ 探针不通过就按改前字节回滚并复核旧行为；全程写持久日志，可续接。

**不是**：
- ⛔ 任意内核热修：只支持**明确归属、已声明适配器**的本地 Host 插件；core / npm 包一律 `restart-required`；
- ⛔ 任意命令执行器：测试入口只有适配器声明的那几条 `node --test <仓库内相对路径>`，不接受 argv / shell / 远端；
- ⛔ 影子工具：不注册与被修插件同名的工具冒充原 handler；探针工具由**目标插件自己注册**，走真实工具管线；
- ⛔ 自动修复成功：`recovered` 只在「同 scope 强探针 + 与旧基线可区分 + 自报/模块 hash 归属候选发行」同时成立时出现。

## 2. 文件职责

| 文件 | 职责 |
|---|---|
| `core.mjs` | 纯逻辑 + 组合接口：条目定位（含**引号 id** 三种写法）、定点改写（同目录换 release 哈希 / 单行 name；折行且换目录直接拒）、归属分类、条件指纹、计划冻结、阶段与结论判定、`createSelfRepair()`。⛔ 不 import 宿主包、不碰 fs。 |
| `adapters.mjs` | 适配器注册表：`defineAdapter()`（owner 目录 / 入口 id 形状 / 模块清单 / 声明测试 / 探针 / 自报 / `guard` / `testsBoundToCandidate`），内置 `observer` 适配器 + 受控夹具工厂 `fixtureAdapter()`。 |
| `host.mjs` | 宿主端口：真实 `Entry` 读数、`readProfilePatches` / `prepareProfilePatches` / `reconcileProfilePatches`、`ctx.hmr.runExclusive`、`withFileLock`+`writeFileAtomic`（profile 标准锁）、独立 bundled-Node 子进程跑测试与 import 预检、JSONL 持久日志（`attempt-started` 预写）。 |
| `index.mjs` | Cordis 插件入口：`name='self-repair'`，`inject=['tools','loader','hmr']`；挂 `ctx.selfRepair` + 注册**一个**模型工具 `self_repair`；权限闸用 `sandboxPolicy.resolve({session: exec.agent.session}).mode`。 |
| `core.test.mjs` | 纯逻辑正反例。 |
| `chain.test.mjs` | **真实宿主栈**端到端（真 `cordis` + loader + system-prompt + tools + app-boot + hmr；临时 profile 在 `temp/`）。 |
| `install.mjs` | 安装器（新增/升级 profile entry、CAS、改前归档；由另一位 owner 维护）。 |
| `../dsh-self-repair-fixture/` | 受控故障目标（v1 / v2 / bad），与控制器**物理分开**，含真实行为测试 `target.test.mjs`。 |
| `archive/self_repair_20261201/` | 本 README 与 observer 源码的**改前实际字节**归档 + `SUPERSEDED-BY.md`。 |

## 3. API（可参数化 · 可组合）

```js
import { createSelfRepair } from './core.mjs'
import { getAdapter, adapterIds, registerAdapter } from './adapters.mjs'
import { createHostBindings } from './host.mjs'

const host = createHostBindings(ctx, {
  repoRoot,                 // 必填、绝对路径
  selfRoot,                 // 默认 <repoRoot>/install/dsh-self-repair
  coreRoots,                // 默认 ['<LOCAL_ROOT>']
  stateDir,                 // 默认 <repoRoot>/temp/self_repair（日志与绑定证明）
  appBoot,                  // 可选：注入 @deepseek-ai/dsh-app-boot；缺省按 profile 解析
  atomicWrite,              // 可选：注入 @deepseek-ai/dsh-atomic-write；缺省按 profile 解析
  nodeExecutable,           // **必填** 才能跑测试：bundled Node 绝对路径（⛔ 不回退 process.execPath）
})
const api = createSelfRepair({ host, adapters: { get: getAdapter, ids: adapterIds, register: registerAdapter }, candidateFor: host.candidateFor })

await api.inspect({ targetId })                       // S2：实际 entry/fiber/字节 hash/自报（loaded.json 只作旁证）
await api.prepare({ targetId, testIds: [] })          // S3/S4：冻结候选 + 声明测试 + import 预检 + 旧行为基线
await api.apply({ planId, nonce, agent, signal })     // S5/S6：CAS + 热载 + 同 scope 探针（失败自动回滚）
await api.rollback({ planId, agent, signal })         // S7：显式回滚（要求当前配置仍是那次写入）
await api.status({ targetId })                        // 续接：读全量日志
await api.repair({ targetId, agent, signal })         // 组合面：inspect→prepare→apply（⛔ 不重试）
```

结论取值（`verdict`）：`recovered` · `loaded-unproven` · `failed-rolled-back` ·
`failed-rollback-unconfirmed` · `restart-required` · `unsupported` · `rejected`。

### 模型工具 `self_repair`

`action` ∈ `inspect / prepare / apply / rollback / status / repair`；字段按动作判：空串按「未提供」，
**与该动作无关的非空字段直接拒**（⛔ 不静默忽略实值），`nonce` 不接受空串。
变更类动作要求当前会话**有效文件策略为 `danger-full-access`**且 workspace 覆盖本仓库；不足时**结构化拒绝**
（approval 禁用时不会弹新审批）；`inspect/status` 只读放行。
变更类动作还必须给**真实 agent 对象**（`ctx.agents.get(agent.id) === agent`），计划绑定该 exact 实例，跨主体拿 planId 会被拒。

### 扩展一个受管插件

```js
registerAdapter(defineAdapter({
  id: 'my-plugin', ownerDir: 'install/my-plugin', entryIdPrefix: 'my-plugin-',
  entryModule: 'index.mjs', modules: [{ name: 'index.mjs', source: 'install/my-plugin/index.mjs' }],
  releaseRoot: 'install/my-plugin/releases',
  tests: [{ id: 'offline', argv: ['--test', 'install/my-plugin/test.mjs'] }],  // ⛔ 只能 node --test + 仓库内相对路径
  probe: { kind: 'tool-nonce', strength: 'strong', tool: 'my_probe', expectedMarker: 'v2' },
  selfReport: { service: 'myProbe', field: 'release' },
  exactDisposer: true,            // 没有 exact disposer 的插件一律拒
  testsBoundToCandidate: true,    // 测试真跑冻结候选（读 DSH_SELF_REPAIR_CANDIDATE_* 并产出绑定证明）
}))
```

## 4. 支持到什么程度（如实，按目标分）

| 目标 | 支持 | 依据 |
|---|---|---|
| 受控夹具 `dsh-self-repair-fixture`（本地） | **全链**：坏行为 → 修好 → 同 scope 强探针 → 坏候选回滚 → 清理复原 | 见第 6 节：临时 SDK 3/3 + 真实会话一次全链通过 |
| 生产观察者 `observer` | **仅代码已提供** observer 适配器；当前 Host 只实测过 `inspect`。`apply` 还有 live armed 维护窗口 guard，**条件满足才可能进入**（需当前无 armed 的观察者目标且读得到 agents/goals），且探针只有服务面自报（weak）⇒ 最多 `loaded-unproven`。**生产上从未执行过加载/回滚** | 本会话 `inspect` 实测；`apply/rollback` 无生产执行证据 |
| core / npm 包 | ⛔ 不支持：`restart-required`，不给恢复成功 | 纯逻辑用例 |
| 未知/归属不明/无 exact disposer | ⛔ 拒绝 | 纯逻辑用例 |
| observer 的 `moduleSources` 换候选 | ⛔ 拒绝：observer 的声明测试不绑定冻结候选（不用 import 预检冒充行为回归） | `core.prepare` |

**两种「本地」要分清**：
- **本地受控 fixture**（`install/dsh-self-repair-fixture/`）：探针是强证据，`recovered` 可信；跑在**真实 Host 进程、当前会话、同 parent scope**，
  但它修的是我们自己的夹具，**不代表**任何生产插件被修好。
- **真实 GUI 会话**：`self_repair` 工具已在本会话真实可调用，`inspect`/`status` 已跑通；`apply` 对**生产 observer** 仍只能到
  `loaded-unproven`（弱探针），所以「GUI 里的生产故障是否恢复」**仍未验**。

## 5. 边界（与 §15.3.4 同向，一条不放宽）

1. **权限归属**：只改本框架 / 本工具集源码、文档与同层 `archive/`；不改他人专题页与研究文件。
2. **授权**：普通工程缺陷自修不新增授权；`tool_actions` / `execution_argv` / 换工具 / 真机 / 开机 / 付费 / 线上提交仍按 M7 / M14。
3. **停机**：安全停机与安全取消优先；`apply` 写前看 `signal`，取消后**不写、不 commit、不 reconcile**；写后已取消则**不做回滚重载**（只记残留）。
4. **高风险入口与费用**：不自动 verify、不自动重试、不自动改计划动作、不扩费；同一条件不重复 `apply`（日志预写 `attempt-started`）。
5. **不碰的东西**：⛔ 不改 app-boot 的 WeakMap、⛔ 不自造 loader、⛔ 不手写 `loaded.json`、⛔ 不把 profile 备份写进仓库
   （备份进 `<profile>/.self-repair/backups/`）、⛔ 不动 goal / 专题状态。

## 6. 证据索引（都在 `temp/self_repair_20261201/out/`，⛔ 不进 profile；下表文件名可直接打开）

| 文件 | 说明 |
|---|---|
| `current-session-inspect.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/current-session-inspect.json`） | **工具返回的手工字段摘录，非原始 stdout**：唯一 active 观者 entry、release hash、版本 `0.2.9-research-progress`、policy `danger-full-access` |
| `controller-install-receipt.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/controller-install-receipt.json`） | controller 安装回执（release `aabb86ec…`、profile before/after sha） |
| `live-chain-result.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-result.json`） | live 桥 v1（HMR 嵌套事务被拒，未写入；只作失败留证） |
| `live-chain-result-v2.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-result-v2.json`） | **真实同会话全链通过**：bad(`nonceEcho=false`) → v2 `recovered` → 换 nonce 仍 v2 → bad `failed-rolled-back`（configRestored/oldBehaviorOk/oldEntryActive）→ 再探 v2；**fixture 清理由这份 result-v2 负责（count 0、恢复 before）** |
| `live-chain-result-v2.trigger.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-result-v2.trigger.json`） | `tools/result` 触发过滤的辅助记录（只作诊断，不是成功证据） |
| `live-chain-cleanup-receipt-v2.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-cleanup-receipt-v2.json`） | **移除桥、把 profile 回最终 `d774…`** 的回执（与上一条的 fixture 清理不是同一件事） |
| `live-chain-install-receipt-v2.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-install-receipt-v2.json`） · `live-chain-bridge-config-v2.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-bridge-config-v2.json`） · `live-chain-bridge-plan-v2.json`（未收录的原项目材料：`../../temp/self_repair_20261201/out/live-chain-bridge-plan-v2.json`） | 桥的安装 / 配置 / 计划快照 |

## 7. 测试计数（**按套件分开，不合并总数**）

| 套件 | 结果 | 命令 / 日志 |
|---|---|---|
| 纯逻辑 `core.test.mjs` | 16 pass | `node --test install/dsh-self-repair/core.test.mjs` |
| 受控目标行为 `dsh-self-repair-fixture/target.test.mjs` | 4 pass | `node --test install/dsh-self-repair-fixture/target.test.mjs` |
| **临时公共 SDK 端到端 `chain.test.mjs`** | **3/3 pass**（此前只有两条时是 2/2） | `node --expose-internals --test install/dsh-self-repair/chain.test.mjs` |
| 独立复核（**非 owner 自跑**） | 28 pass | independent-28.utf8.log（未收录的原项目材料：`../../temp/self_repair_20261201/independent/logs/independent-28.utf8.log`） |
| live 桥生命周期 `live-chain.test.mjs` | 8 pass | `node --test temp/self_repair_20261201/live-chain.test.mjs` |
| bootstrap 侧 | 15 pass | `bootstrap-live-chain.fixture.test.mjs`（未收录的原项目材料：`../../temp/self_repair_20261201/bootstrap-live-chain.fixture.test.mjs`） |
| installer 侧（另一套，勿与 bootstrap 混算） | 14 pass | `install/dsh-self-repair/installer.test.mjs` |

> ⛔ 不把上表加总成一个「大数字」：不同套件证据强度不同，chain 3/3 与真实会话那一次是全链证据，其余是边界/契约证据。

## 8. 部署状态（如实）

**已部署**：controller 本体，profile entry 指向 `releases/aabb86ecea74b2cf422231feebea7313cfadc1a81119851e4b2d1d0326ce0d4b/index.mjs`（4 个模块的字节**分别与冻结清单一致**）；
本会话里 `self_repair` 工具的 `inspect` / `status` 已真实成功调用（回执见 `out/current-session-inspect.json`）。

```yaml
- insert:
    - id: self-repair-<release 前 12 位>
      name: '<repo>/install/dsh-self-repair/releases/aabb86ecea74b2cf422231feebea7313cfadc1a81119851e4b2d1d0326ce0d4b/index.mjs'
      config:
        repoRoot: '<仓库根绝对路径>'
        selfRoot: '<仓库>/install/dsh-self-repair'
        nodeExecutable: '<LOCAL_ROOT>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe'
        stateDir: '<仓库>/temp/self_repair'
```

⛔ 以下**未部署**（必须与上面区分）：
- **observer 源码里的 `repairMessage` 新提示**（引导模型走 `self_repair`）—— 只在源码与 `archive/` 里，生产 observer 的 release 仍指旧字节；
- 任何 live 桥 / 受控 fixture 条目（真实会话那次已清理，fixture count `0`）；
- observer 的强行为探针面。

## 9. 已知未做 / 待验（⛔ 不预写成功）

- 生产 observer 的**同 scope 行为探针面**未建立 ⇒ 只能 `loaded-unproven`；
- GUI 生产会话里「observer 故障是否修好」未验（工具与链路可用，证据面不足）；
- 真实 profile 上对生产插件的 `apply` 尚未在授权窗口内跑过一次（受控 fixture 那次不算）；
- observer 的 `repairMessage` 改动部署后需重新冻结其 3 模块 release，并重跑观察者套件。
