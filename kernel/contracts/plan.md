<!--
GENERATED-BY: portable extraction / repository bootstrap (2026-11-09 +08:00)
LAST-EDIT: 2026-12-11 §11 补「准备后新增用户原话」的负责人自查例外（R167）：只对 prepare 之后新增的原话，接口是 `correct_audit` 的 `user_update_wording_only` 五字段；快照内已有原话的改写/删除仍过期；机制只核身份/准备绑定/逐字原文，语义靠负责人自查，不增审阅次数、不授新权
PREVIOUS-LAST-EDIT: 2026-12-11 §11 改正准备过期的口径：保留原始冻结身份，核授权、实际执行与比较条件，不把主文档整份内容变更都判过期（R152）；探索性、旧格式与其余各节义务不变
PREVIOUS-LAST-EDIT-2: 2026-11-13 补「门槛与对照要机器可读」（R394）与「预检/起跑记录」（R395）两段；探索性与旧格式义务不变
PURPOSE: 一次实验的「事前设计」正文 —— 假设、一次一组同假设改动、判据与出处、三类对照与历史已通过项、结果分支、预算，以及冻结与指纹
ORIGIN: none（新文件）。抽取自上游 EXPERIMENT_RULES.md §1.1/§1.2/§1.3/§1.5/§1.9 与 plan_audit.md §4/§6，去掉了题单规模阈值与个人渠道
CUMULATIVE-DELTA: 2026-12-11 §11 增补（R167）：`correct_audit` 的可选 `user_update_wording_only` 只覆盖 prepare **之后新增**的用户原话，逐条严格五字段、需非阻断报告、负责人身份须同时等于 prepare 的 `owner_session` 与报告 owner、原话须逐字且在高水位之后；快照内已有原话的改写/删除仍过期。机器不判语义，不增审阅次数、不授新权，只认事件里的规范化绑定。
PREVIOUS-CUMULATIVE-DELTA: 2026-12-11 改正 §11 的准备过期口径（R152）：保留原始冻结身份，核授权、实际执行与比较条件；隐式主文档与 `role=narrative` 只核路径存在，`input_files` / `implementation` / 旧复盘证据仍按字节核；用户原话仍严格核，未放宽。
PREVIOUS-CUMULATIVE-DELTA-2: 2026-11-09 判据source可选，新模板默认探索性；2026-11-09 增加复盘v2的下一步判据、证据、成本、负责人及审批说明；历史兼容但缺字段保留unknown。此前补齐探索性停止条件及来源、方向证据边界、工具变更与上下文纪律；生产主链加入四锚点、实现五项与文件定位、实际argv和共享预算授权绑定。
  2026-11-13 增补：§3.1 显式 `gate`/`control`（或显式 confirmatory）时门槛必须机器可读且不得被对照读数满足（R394）；§11 只读预检记录与实际起跑记录的区分（R395，预检不冒充已启动）。探索性不强制数字阈值、旧格式不添新义务的既有语义未改。
-->

# 方案契约（一次一轮）

> 机器可读版本：`kernel/contracts/plan.schema.json`；校验函数：`governance.validate_plan()`。
> 这份文件解释**为什么**要这些字段，schema 说明**是什么**。

---

## 1 一条原则：预期先写，再动手

凡是「跑一次看看」的改动，都先写方案再执行。方案是**事前**的，不许事后补。
方案一旦冻结（`freeze_plan`），改关键字段就要重新审计；只改叙述字段不用（§6）。

⛔ 方案不是承诺结果。它承诺的是：**这一轮要读的量、判据、对照、分支、预算，开跑前就定了。**

---

## 2 一次一轮只改「一个假设下的整组改动」

| 概念 | 含义 |
|---|---|
| **假设** | 一句**可被否掉**的话。写 `{id, text}` 时 `id` 是这组改动的归属键 |
| **整组改动** | 为验证这一个假设，一次要改的所有东西。允许一组多项 |
| **不是** | 「一次只改一个变量」——那会把一个假设拆成十轮，成本翻十倍 |

`change_set` 的写法：

```json
"change_set": [
  {"id": "c1", "description": "把入口参数收紧到只接受整数", "hypothesis_id": "H1"},
  {"id": "c2", "description": "补一条回归用例覆盖这次修复",   "hypothesis_id": "H1"}
]
```

判据（`validate_plan` 机械判）：

* `change_set` 非空；
* 每项必须有 `description`；
* 写了 `hypothesis_id` ⇒ 必须与 `hypothesis.id` 一致；
* 出现**两个不同的** `hypothesis_id` ⇒ 拒（那说明这一轮在测两个假设，读数分不开）。

⚠️ 一个 `description` 要能回答「改了什么」，不是「想让它变好」。

---

## 3 探索性观察与确认性门槛

新模板默认探索性，使用 `mode=exploratory`，写 `metric`、`observation`、`interpretation_boundary`、`conditions`、`stop_condition`。它不强制数字门槛。`source`可选，不为每条研究判据强制附原文背书。确认性实验用 `mode=confirmatory`，或沿用未写mode的旧格式，保留门槛与解释理由。

```json
"criteria": {
  "metric": "通过题数",
  "direction": "increase",
  "threshold": 1,
  "source": "上一轮读数 docs/results_20261108.jsonl（逐题核对）"
}
```

| 字段 | 判据 |
|---|---|
| `metric` | 非空，且是**这一个设计能产出的量** |
| `direction` | `increase` / `decrease` |
| `threshold` | 有限数（`NaN` / `Infinity` / `true` 一律拒） |
| `source` | 可选字符串。有实际来源时保留定位，不设硬必填 |

⚠️ 阈值不是「拍一个数」：要能说出它在什么条件下成立。
⚠️ 「差 1 题算不算显著」这类问题不在本层判 —— 本层检查形状，不能保证阈值合理或来源支撑结论。

### 3.1 门槛与对照要机器可读（R394）

计划**显式**写了 `criteria.gate` / `criteria.control`（或写在 `research.criterion` 下），或者**显式**写
`mode=confirmatory` 时，`validate_plan()` 另核一组东西。⚠️「写了没有」看**键在不在**：显式写
`"gate": null` / `"control": null` 也算声明，会被判材料不足并拒（⛔ 不能靠空值绕开义务）。

```json
"criteria": {
  "metric": "通过题数",
  "direction": "increase",
  "threshold": 2,
  "gate":    {"k": 3, "n": 6, "direction": "ge"},
  "control": {"k": 1, "n": 6, "source": "上一轮同 6 题基线实测 1/6"}
}
```

- `k` / `n` 必须是**有限数值**（布尔、`NaN`、`Infinity` 都拒），且 `0 ≤ k ≤ n`、`n > 0`；
- 方向只认 `le`（越小越好）/ `ge`（越大越好），也可沿用 `criteria.direction` 的 `decrease` / `increase` 映射；
  两处都写且互相矛盾 ⇒ 拒；
- 对照读数必须写 `source`：没出处的数字事后无法复核；
- **门槛不得被对照读数满足**：`le` 时 `gate ≥ control`、`ge` 时 `gate ≤ control` 都拒 ——
  等于对照也算没有分辨力（那种轮次跑完也分不出「规则生效」与「本来就这样」）。
- 缺字段 / 非法数字 / 没写对照来源一律出错误：⛔ 「没声明对照」不能在闸里当绿灯。
- 比值按**精确分数**比较（不是浮点除法）：巨大整数的 `k/n` 不会溢出，`10^18/(10^18+1)` 这种近差
  与「恰好等于对照」也不会被浮点抹平。

探索性（`mode=exploratory`）与旧格式（没写 `mode`）**不**新增这项义务：探索性仍不强制数字阈值，
旧计划也不会凭空恢复已撤销的阈值要求。

---

## 4 三类对照，且历史已通过项一题都不能掉

```json
"case_sets": {
  "target":     ["t1", "t2"],
  "regression": ["r1", "r2"],
  "control":    ["c1"]
},
"previous_passes": ["r1"]
```

| 类 | 回答什么问题 | 缺了会怎样 |
|---|---|---|
| `target` | 改动**有没有用** | 没有可读的量，这一轮白跑 |
| `regression` | 改动**有没有害** | 答不出「本来能过的题被做坏了吗」 |
| `control` | 变化是不是**装置/波动**造成的 | 分不清「模型变差」与「这批题本来就难」 |

硬规则（机械判）：

* `target` 非空；
* 三类之间**不许重叠**（同一题不能同时扮演两种角色）；
* 同一类内**不许重复题号**（后一次会覆盖前一次的落点）；
* **`previous_passes` ⊂ `regression`** —— 历史已通过的题一题都不许从回归集合里掉出去。

⚠️ `previous_passes` 只能收**在同一个测量装置上**确实通过过的题。换了装置、换了模型、
换了预算，旧通过就不算这一类的依据。

---

## 5 结果分支表：三支行动必须不同

```json
"branches": {
  "support":      {"action": "把 c1 进下一轮，继续同假设"},
  "contradict":   {"action": "回退 c1，改假设"},
  "inconclusive": {"action": "先补一轮重复读数，不改配置"}
}
```

判据：

* 三支都要有 `action`（这一支出现时**下一步做什么**）；
* 三支 `action` **不许完全相同** —— 一样等于没有分支表；
* 「判不了」是**允许的结果**，不许事后编一个收获。

⚠️ 「跑不完 / 装置级失败」这一支并入 `inconclusive`，但**不许**并进「失败」：
它说明这次没测出东西，不是模型不行。

---

## 6 预算与冻结

```json
"budget": {"max_cost_units": 10, "max_seconds": 600}
```

| 字段 | 判据 |
|---|---|
| `max_cost_units` | ≥0 的**整数**（`true` 不算 1） |
| `max_seconds` | >0 的整数 |

⛔ 本仓库**不预填**任何预算数值，也不提供隐藏默认值。要跑就显式给。

**冻结与指纹**：`freeze_plan()` 存两样东西 ——

| 东西 | 是什么 | 什么时候变 |
|---|---|---|
| `fingerprint` | 整份方案的哈希 | 改任何字段都变 |
| `key_fingerprint` | **关键字段**（`governance.KEY_FIELDS`）的哈希 | 只有改关键字段才变 |

⇒ 改 `notes` / `title` / `rationale` 这类**叙述字段**：`reaudit_required=False`，
上一版审计**继续覆盖**。这是有意的取舍：不让「改一句动机」把审计作废，
否则修改会被审计成本压住。代价是：叙述层与审计时看到的版本可以有差异。

---

## 7 输入文件清单

`input_files` 是**这一轮依据哪些文件**做判断：相对路径、不含 `..`。

判据：`validate_plan` 只查形状与相对性；**文件在不在、内容是不是那一版**由审计者的
`sources{path, locator}` 承担（I3）。⛔ 不许写「见上轮报告」这种没法定位的引用。

---

## 8 写方案的顺序（照做，六步）

1. 写一句**可被否掉**的假设（`hypothesis`）。
2. 列出验证它需要的**整组改动**（`change_set`）。
3. 先确定探索性或确认性。写观察、解释边界和条件。确认性实验再写有出处的门槛（`criteria`）。
4. 选题：`target` 产生那个量；`regression` 包含全部 `previous_passes`；`control` 视情况。
5. 写三支结果分支，确认三支行动不同（`branches`）。
6. 给预算与输入文件（`budget` / `input_files`），跑 `validate_plan()`，再 `freeze_plan()`。

⛔ 顺序反了（先跑再看判据）就是事后编判据 —— 审计会退回来，而且它是对的。


## 9 机制、实现与方向的判断

分开回答机制是否实际执行，以及这一版实现是否值得采用。一次实现失败只支持对应条件下的实现结论。

一个方向可以有多版实现。多版没有被采用，仍不能用实现数量代替否定方向的证据。如果假设是某种写法能触发自主发现或采用，未采用可以否定这条具体假设。不能将它外推成整个方向无效。

## 10 条件与预算权衡

实验结论写适用条件、收益、代价和下一条假设。样本量与重复次数只支持相应范围的解释，不设跨任务通用的固定重复数。

单项耗时上限乘任务数是整批预算的保守充分条件，不一定是必要条件。依赖提前结束的计划须核实尾部耗时、安全余量及超限风险。均值不能保证整批不超限。具体平台规则和预算值由实例及 profile 提供。

## 11 真实执行准备与四个锚点

[研究执行主链](<../autoresearch/workflow.py>)的 `prepare` 检查：

1. `hypothesis`：假设编号与可被证据否定的陈述。
2. `criteria`：观测量、条件、解释边界及出处；确认性门槛另给理由，探索性给停止条件。
3. `execution_argv`：实际执行的字符串数组。检查和启动均逐项比对，不能用近似命令替代。
4. `implementation`：`expected_behavior`（预期行为）、`load_path`（加载位置）、`trigger`（触发条件）、`observation`（怎样观察）、`non_activation`（未生效的表现），以及 `files[{path,locator}]`。

上述内容不能用占位符替代。准备记录保留**原始冻结身份**（`plan_id`、版本号、`plan_sha256`）；
过期不从当前文件重算，核的是授权、实际执行与比较条件：后续每一版只要与原始版本**实质指纹**相同就复用 ——
研究侧含目标、假设、判据与 `gate` / `control` 比较条件、题单、预算与 `authorization`，
执行侧含 `execution_argv`、`execution` 与 `implementation`；专题目标或完成条件变了同样过期。
原版本的字节必须仍可核，且从它起**每一版**都要实质不变：⛔ 中间改过实质再还原到原样不能绕过
（逐版核，不只看首尾）；只改叙述的新冻结版本按同一条件复用，不因「最后一版看起来没变」豁免。
专题主文档作为**隐式来源**是叙述：内容可变，但**路径必须存在**；改路径或改专题目录仍过期。
`--source-file` 的条目**默认 `evidence`**，只有显式写 `role=narrative` 才按叙述处理。
计划的 `input_files`、`implementation.files`、`provision.json` 与旧复盘证据仍把同名文件拉回字节核验 ——
即使同时被声明为 narrative 也照字节核，⛔ 不能靠标记豁免。
该会话的**用户原话**默认逐条严格核：prepare 快照里已有的原话被改写或删除 ⇒ 过期，只能重新 prepare。
唯一例外是 prepare **之后新增**的原话：负责人在 `correct_audit` 的 `user_update_wording_only`
（严格五字段 `workflow_prepared_id` / `source_session` / `seq` / `quote` / `why`）里逐条自查，
声明它不改变授权边界、运行身份与比较条件；须已有非阻断报告（`proceed` / `minor_fix`），
`actor` 同时是那条 prepare 的 `owner_session` 与报告负责人（只做 `session-` 前缀规范化，⛔ 不用
`main` / `local-cli` 冒充），`seq` 须在快照高水位之后且是真实登记原话、`quote` 逐字相同。
机制只核身份 / 准备绑定 / 逐字原文，**语义靠负责人自查**，⛔ 不判断也不自动改变授权；
不增审阅次数、不授新权；结论只写进 `governance_audit_corrected` 事件的规范化绑定，
⛔ 不凭调用方自报的附加字段放行。
只改 mtime 不过期。已经启动的轮次不得补造事前准备。

`authorization` 显式声明 `scope`、`series_id` 和 `reservation_id`；扩大测试与线上提交还需对应 `decision_id`。计划成本只是事前声明，必须另有真实用户授权的共享预算账号和足额预留；不得由计划本身生成额度。`authorization` 参与关键指纹，不能当作措辞小修。

真实起跑通过 [统一 CLI](<../autoresearch/workflow_cli.py>)。结束保存真实退出码与原因，安全停止不等待写页或预算结算。前轮未复盘不得开新轮；复验已否定假设须给新的条件和依据。运行结束、研究复盘、scribe 研究页验收与实际送达分别记录。

**预检与实际起跑是两条记录（R395）**：只读 `workflow preflight`（与 `check` 共用同一段闸）在**全部当前
必需检查通过**时才产出记录，绑定冻结计划的 sha256、实际 argv、UTC 时间与本次检查结果，写
`kind="preflight"`、`launched=false`；真正的起跑记录才有 `run_id`（`kind="launch"`）。预检通过**不等于**
已启动，也不构成执行授权；任一关不过 ⇒ 不写记录、不给可起跑命令。⛔ 记录不能由调用方自报「已通过」补造。

## 12 复盘与下一步交接

公开 `workflow review` 对新复盘要求 `schema_version=2`，模板见[复盘模板](<../templates/workflow.review.template.json>)。原有结果总结、判词、分支、证据和主文档判决定位仍须完整，另给 `continuation`：

- `criterion` 与 `criterion_evidence[{path,locator}]`：下一步受什么研究判据约束，依据在哪。登记时核定位并保存文件哈希。
- `cost_scope{scope,max_cost_units,basis}`：下一步费用上限覆盖哪些任务与动作；可附 `series_id` / `reservation_id`。未知费用不能写成零。`none` 只用于零付费动作；付费 scope 的上限必须大于零。
- `next_owner`：谁继续推进。
- `needs_approval` 与 `approval_reason`：明确是否需要专项批准及原因；`large` / `submission` 必须为 true，可附 `decision_id`。

复盘可以把「先申请批准，再决定是否执行」作为下一步，不要求未来实验已经获批。上述字段只记录研究交接，不签发预算、审批或执行授权；下一次实际执行仍核真实准入。调用方不能自报 `approved` 作为证明。

旧复盘的原始字节和历史账目不改写。API 仍能读取和登记旧格式；公开命令须显式给 `--legacy-record` 才导入旧格式。缺少的费用、负责人或审批信息投影为 unknown，不补造。
