<!--
GENERATED-BY: 领域 profile 定制材料
LAST-EDIT: 首次写入
PURPOSE: 面向人的领域 profile 定制材料 —— 可直接复制的开场 prompt、分阶段对话脚本、来源标注、完整性与启用/重检规则
ORIGIN: docs/profiles.md 的 profile 层边界 + kernel/autoresearch/domain_profile.py 的只读检查契约 + kernel/templates/domain_profile.template.*
CUMULATIVE-DELTA: 首版。含 check 命令与输出语义（enabled_for_context ≠ 执行许可、确认人仅 declared）、合成示例不算真人确认、数据/基线变更只做局部重检。
-->

# 领域 profile 定制：对话材料

> 一句话：**先把「这个领域怎么算做了」谈清楚并写成两份文件，再谈实验。**
> 这份文档给人看：它给出一个可以直接粘给 AI 的开场 prompt、一段按阶段推进的对话脚本，
> 以及「什么时候这份 profile 能算写全、什么时候只能算草稿」的判据。
> 它**不发起**任何模型调用、评测、开机、提交或联网动作；它也不是实验方案。

读者：要给一个新领域做定制的项目负责人，以及执行这项工作的人/AI。
AI 侧的执行纪律另见 `kernel/instructions/profile_authoring.md`；字段以模板为准：

- 人读模板：[domain_profile.template.md](../kernel/templates/domain_profile.template.md)
- 结构化模板：[domain_profile.template.json](../kernel/templates/domain_profile.template.json)
- 合成示例：[profiles/examples/](../profiles/examples/)

---

## 1 产物是什么，和现有 `profile.toml` 什么关系

定制一份领域 profile 产出**两个文件**，放在专题自己的目录里：

| 文件 | 给谁读 | 作用 |
|---|---|---|
| `PROFILE.md` | 人 | 人读版约定：领域、数据、基线、分母、无效条件、验收、授权、停止、保密、未知项 |
| `domain-profile.json` | 机器（只读检查）与人 | 同一份约定的结构化版；`check` 校验的对象；确认哈希记录在这里 |

它和仓库已有的 `profiles/agent-harness/profile.toml` **不是同一层**，不要混写：

| | `profile.toml`（评测适配器配置） | `domain-profile.json` / `PROFILE.md`（领域约定） |
|---|---|---|
| 回答 | 评测命令怎么拼、结果文件叫什么、轨迹目录在哪、预算键叫什么 | 这个领域的数据是什么、基线是谁、分母怎么数、什么算无效、谁能授权、何时停 |
| 范围 | 只在「被优化对象是 agent harness」时成立 | 任意领域（表格、CV、NLP、harness、自定义） |
| 是否可执行 | 可以生成评测 argv（`build_command`） | **不能**；它不生成命令、不启动进程 |
| 校验 | `research.py profile` / `profiles/agent-harness/checks/cli.py` | `research.py domain-profile check` |

⇒ 做 agent harness 项目时，两个文件**都要**：`profile.toml` 管接线，领域 profile 管口径。

---

## 2 可直接复制的开场 prompt

把下面整段粘给有文件读写能力的 AI（把 `<工作目录>` 换成你希望放文件的目录）：

```text
请为我的研究项目定制一份「领域 profile」，产出两个文件：
<工作目录>/PROFILE.md 和 <工作目录>/domain-profile.json。

先读，再问：
1) 完整读 docs/PROFILE_CUSTOMIZATION.md、kernel/instructions/profile_authoring.md、
   kernel/templates/domain_profile.template.md、kernel/templates/domain_profile.template.json，
   看一眼 profiles/examples/ 下的三个合成示例。
2) 盘点我已经给你的材料（仓库路径、比赛/数据集页面、数据说明、历史实验记录、
   profiles/agent-harness/profile.toml、已有的 PROFILE.md 草稿）。能从这些材料查到的，不要再问我。

再按文档的分阶段脚本推进，每条纪律都要守：
- 一次只问 2 到 3 个相关问题，不要甩一张大问卷。
- 每一问先解释这一项是什么、为什么重要，再给一个 agent 领域例子和一个非 agent 领域例子，最后才问我。
- 我说的话照抄进「用户原话」；你自己的建议单独标「AI建议」；你能核实的写「已证实」并留出处；
  我答不上来的写「未知」并列入未知项。不要用推测填空，也不要把你的建议写成我的要求。
- 先复用已有材料，同一个问题不要问第二遍。

硬边界：
- 不要替我把「当前最高分」选成基线；基线要写清「为什么是它」。
- 指标分母、以及 infra_error / timed_out 怎么记，由我的领域性质决定；不要套示例里的取值当默认值。
- 只允许本地读取、写配置和运行下方只读检查。不联网、不跑评测、不开机器、不另调用模型、不提交 git、不外发内容。
- 不要写成实验方案，不要写「下一步改什么」，也不要承诺将来能接什么。

收尾：
- 用模板写两个文件（JSON 删掉 _template / _usage），按实际情况标 status。
- 缺关键项就把 readiness.complete 写成 false，并列出 blocking_unknowns；不许说成 ready / 就绪 / 可以用。
- 跑一次检查并把原始输出给我：
  python -X utf8 -B research.py domain-profile check <工作目录>/domain-profile.json
- 然后停下来等我确认。不要自己改 status，不要自己启用。
```

---

## 3 对话总则（四条，先于脚本）

1. **每项都按同一个顺序**：解释含义 → 给 agent 例子 → 给非 agent 例子 → 再问。例子是说明用的，不是推荐值。
2. **一次 2–3 个相关问题**：一轮问完就等回答，不要连续追问到对方失焦。
3. **先复用已有材料**：仓库、比赛页、数据说明、历史记录、`profile.toml` 里已经写了的，直接引用并标来源，不重复问。
4. **来源四分**，每句话都要能归类：

   | 标记 | 含义 | 写进 JSON |
   |---|---|---|
   | 【用户原话】 | 用户自己说的 | `"source": "user_wording"`（有原话就引原话） |
   | 【AI建议】 | AI 提的，用户没确认 | `"source": "ai_suggestion"`（确认前不得写成用户要求） |
   | 【已证实】 | 有人核过并留下出处 | `"source": "verified_fact"` + 非空 `evidence` |
   | 【未知】 | 现在没有答案 | `"source": "unknown"` + 进 `open_unknowns` |

   ⛔ 三种常见污染：把 AI 的建议写成用户要求；把「用户说过」写成「已证实」；把「未知」用合理推测填掉。

---

## 4 分阶段脚本

阶段顺序是**依赖顺序**：先有领域的成功定义，才谈得上数据和分母。
标记 `[可跳过]` 的阶段是因为材料里已经有答案 —— 跳过后要写明「从哪份材料得到的」。

### S0 交接与材料盘点（先做，通常不问）

**先解释**：这一轮不产出结论，只产出「约定」。我会先看你已有的材料，避免问已经写过的东西。
**做什么**：读 `profile.toml`、已有 `PROFILE.md`、需求文档、数据说明、历史实验记录；列出能自动填的项与真正的空白。
**问**（最多 1 个）：这份项目里，哪些内容是你认为已经定死的、不用再讨论的？

### S1 领域与目标

**先解释**：领域 profile 的第一层是「这个问题是什么、什么算答完」。它是**长期约定**：问题可以写成问题族，
不要求是可被一次否掉的当前假设（那是实验方案的事）。它决定后面所有字段的含义。
**agent 例子**：被优化的对象是一个 harness ——「在固定题单与固定预算下，改检索工具对通过率的影响」。
**非 agent 例子**：表格二分类 ——「只用历史静态特征时，模型对流失客户的排序能力是否优于无信息基线」。
**问（2–3 个）**：
1. 这个领域要长期回答的问题（或问题族）是什么？现在最想先弄清哪一段？
2. 什么算做成了（产出什么、谁来核）？什么明确不算（例如「进程起来」「提交成功」）？
3. 哪些在范围内、哪些明确不在？
**落到**：`domain.question`（问题族可以）· `domain.objective` · `domain.task_type` · `domain.success_definition` · `domain.in_scope` · `domain.out_of_scope`

### S2 数据集与切分

**先解释**：数据是「同一件事」的前提。两次读数能不能比，先看数据是不是同一份、切分是不是同一刀。
**agent 例子**：合成题单 12 题，target 7 + regression 5，题单 sha256 冻结后两侧共用。
**非 agent 例子**：表格数据 70/15/15 分层随机、固定种子，测试标签只有评分脚本能读。
**问（2–3 个）**：
1. 数据/题单的唯一标识是什么（比赛 slug、数据集 id、内部编号、文件哈希）？
2. 切分怎么定：随机、时间、分组？训练/验证/测试谁能看见？
3. 哪些内容绝对不能进可执行工作区（隐藏测试、答案、gold、未来数据、参考补丁）？
**落到**：`dataset.identity` · `dataset.source` · `dataset.version` · `dataset.splits` · `dataset.immutability` · `dataset.leakage_prohibitions` · `dataset.access`

⚠️ **本阶段真的没有数据**（例如系统研发早期、还在定接口）时：写 `not_applicable` 并说明「为什么现在没有」，
不要为了凑字段编一个数据集。缺数据的 profile 仍可以写全 —— 它说清的是「现在没有」这件事本身。

### S3 基线

**先解释**：基线是「对照」。它必须能被重跑、有指纹，否则两侧比较没有意义。
**agent 例子**：冻结的上一版 harness 配置在同一题单上的读数（prior_run）。
**非 agent 例子**：常数先验预测器（naive_control），同一评分脚本可精确复现。
**问（2–3 个）**：
1. 这一阶段对照的是谁？它现在在哪（代码、权重、提交号）？
2. 为什么是它 —— 是官方基线、上次运行、还是朴素对照？它在本域为什么可比、能不能复现？
3. 现在还没有基线，还是先按 `not_applicable` 记着？
**落到**：`baseline.label` · `baseline.kind` · `baseline.selection_rationale` · `baseline.fingerprint` · `baseline.reproduction` · `baseline.excluded_candidates`（可空）

⚠️ **AI 不得自行把「当前最高分」选成基线。** 最高分常不可复现、无版本记录，还可能用了本域不允许的信息。
如果**用户明确要**用最高分当基线，就把「为什么在本域可比、拿哪一版、怎么复现」写进 `selection_rationale`；
如果这一阶段**还没有基线**，写 `not_applicable` 并说明原因。被排除的候选**可列可不列**，空数组合法。

### S4 指标与分母（这一阶段最容易出错）

**先解释**：指标不是一个数字，是「分子 / 分母 / 谁产出它 / 并列和空分母怎么办」。
分母尤其重要：同样叫「通过率」，分母数谁不同，结论会相反。
**agent 例子**：分母 = 两侧都进入计分的题；超时算该题失败（预算由 harness 自己消耗），环境错误排除并单列。
**非 agent 例子**：分母 = 分数有限且标签在的验证行；单一确定性评分脚本没有逐题状态机，环境错误与超时写 `not_applicable`，由「整轮无效」处理。
**问（2–3 个）**：
1. 主指标全名是什么？它是官方评分、本地代理，还是本地读数？与官方分数是不是同一个量？
2. 分母到底数什么？哪些情况进、哪些不进？
3. 你这个领域有没有逐题的 `infra_error` / `timed_out`？如果有，它们怎么记（排除分母 / 算失败 / 单列 / 未定）？为什么？
**落到**：`metrics.primary.{name,direction,measurement_source,measurement_source_detail,numerator,denominator,aggregation,edge_cases,tie_break}` · `metrics.secondary` · `metrics.not_metrics`

⚠️ 分母口径与两类错误的处理都**由领域定义**。示例里三种取值都有，**都不是默认值**。
`undecided` 合法（写进未知项），但 `readiness.complete=true` 时不允许还是 `undecided`。

### S5 无效条件

**先解释**：先说清「什么情况下这一轮不算数」，再说怎么跑，否则环境错误很容易被读成模型不行。
**agent 例子**：题集或测量配置与对照不一致 ⇒ 重跑；轨迹命中泄漏 ⇒ 不计分。
**非 agent 例子**：测试行进入训练 ⇒ 不计分；种子与对照不同 ⇒ 重跑。
**问（2–3 个）**：
1. 哪些情况会让你完全不认这一轮的结果（数据泄漏、切分不同、评测器崩溃、超预算）？
2. 每种情况怎么检出（哪个字段、哪份日志、哪条检查）？
3. 检出后是重跑、不计分、送审，还是直接停？
**落到**：`invalid_conditions[]`（`consequence`：`rerun_required` / `not_scored` / `stop` / `needs_review`）

### S6 成果验收

**先解释**：验收看的是产物，不是过程。「进程起来」「请求 200」「日志没报错」都不构成完成。
**agent 例子**：逐题结果 JSONL + 轨迹 + 两侧读数 + 配对比较记录。
**非 agent 例子**：模型产物（可重新加载）+ 预测文件（行数对得上）+ 读数（含分母与无效行计数）+ 复现入口。
**问（2–3 个）**：
1. 交付时必须有哪些产物，各自的核验方式是什么？
2. 哪些证据看起来像完成、但你明确不认？
3. 谁负责核过并接受？
**落到**：`acceptance.deliverables` · `acceptance.not_sufficient` · `acceptance.verification_steps` · `acceptance.owner`

### S7 资源与授权

**先解释**：这一层回答「能花什么、动哪些机器、哪些动作每次都要单独批准」。它同时是成本边界与动作边界。
**agent 例子**：指定一台实例，整轮 2 GPU 小时，开机/关机/超预算逐次批准。
**非 agent 例子**：纯本地 CPU，≤4 核、每轮 ≤30 分钟、无付费，外发与上传逐次批准。
**问（2–3 个）**：
1. 算力范围是什么（本地、哪台机器/实例、GPU 与内存上限）？哪些目标明确禁止？
2. 额度是多少（币种、整轮、单轮、时长），覆盖哪些步骤？超了怎么办？
3. 凭据用什么引用（环境变量名 / 私有文件路径）？哪些动作必须每次单独批准？
**落到**：`resources.{compute_scope,allowed_targets,forbidden_targets,budget,credentials,requires_explicit_approval,existing_authorization}`

⚠️ 凭据只写引用，**不写值**。`max_total=null` 表示「未设上限 / 不涉及付费」（例如纯本地），**不构成阻断**；
但只有真需要付费资源时才向用户要额度。

### S8 停止条件

**先解释**：停止条件提前写，不要等出问题再商量。它管的是「什么时候收手」，不是「什么时候开始」。
**agent 例子**：预算用尽 ⇒ 安全停机并核实际状态；连续 3 题环境错误 ⇒ 停下问人。
**非 agent 例子**：连续 3 轮无有效读数 ⇒ 停下问人；发现泄漏 ⇒ 安全停机并保留现场。
**问（2–3 个）**：
1. 什么情况必须停（额度、连续无效、规则冲突、截止到期）？
2. 停之前要先通知谁、用什么方式？
3. 停止是「暂停等人」还是「结束本轮」？
**落到**：`stop_conditions[]`（`action`：`safe_stop` / `pause_and_ask` / `finish_round` / `escalate`）

### S9 保密

**先解释**：这一项决定哪些内容不能出现在工作区、日志、报告和外部服务里。它也会反过来限制可用的算力。
**agent 例子**：隐藏测试、gold 轨迹、内部主机名不进 git、不进日志、不外发。
**非 agent 例子**：厂内数据不外传、不上传；报告里只写路径别名。
**问（2–3 个）**：
1. 哪些内容算敏感（凭据、私有数据、客户信息、内部路径）？
2. 它们允许出现在哪、明确禁止出现在哪？
3. 保留多久、谁可以删、删之前要留什么证据？
**落到**：`confidentiality.{sensitive_items,allowed_locations,prohibited,retention}`

### S10 现有与未来适配界限

**先解释**：把「现在就能做」和「要新做适配器才能做」分开写。混在一起时，未来计划会被当成现有能力。
**agent 例子**：「题单/结果/轨迹协议与配对比较」现在能用；「官方线上评测」要新接账号与入口。
**非 agent 例子**：「本地评分脚本产出 JSON 读数」现在能用；「线上排行榜提交」不在范围。
**问（2–3 个）**：
1. 现有入口里，哪些已经能支撑这个领域（说得出依据）？
2. 哪些必须新做适配器/协议（缺什么）？
3. 哪些明确不打算支持，为什么？
**落到**：`adaptation.{supported_now,requires_new_adapter,not_supported,profile_is_not,note}`

### S11 未知项归并与完整性判定

**先解释**：未知可以留着，但要把它们记账，并判断哪些是「没它就没法比较」的关键项。
**agent 例子**：本地读数与官方评分的差幅未知（非阻塞，标注外推边界）。
**非 agent 例子**：数据切分方式、基线指纹、事件匹配容差未知（阻塞，`complete=false`）。
**问（2–3 个）**：
1. 现在还答不上的有哪些？各自影响哪个判断？
2. 哪些必须在你确认之前解决，哪些可以先留着（写进外推边界）？
3. 谁来补、下一步怎么补？
**落到**：`open_unknowns[]` · `readiness.{complete,scope,blocking_unknowns}`

### S12 写文件并跑检查

**做什么**：按模板写 `PROFILE.md` 与 `domain-profile.json`（JSON 删掉 `_template` / `_usage`），
逐条填来源标记，跑检查并把原始输出给用户。
**落到**：两个文件 + `check` 输出

### S13 确认与显式启用

**先解释**：确认是「人看过这一版、认可这些措辞」；启用是「允许把它当作 AI 的默认领域上下文」。
两者都不是「允许执行」。**先确认，再单独启用**。
**问**：
1. 这一版措辞你有要改的吗？（改完要重新确认，哈希会变）
2. 确认后要不要现在启用？启用只表示可作上下文，不表示可以开机或跑评测。
**落到**：`status_basis.{confirmed_version_sha256,confirmed_data_sha256,confirmed_by,confirmed_at,enabled,enabled_by,enabled_at}` · `status`

### S14 变更与局部重检

**先解释**：数据或基线一改，受影响的比较就不能直接比了；但**整份历史叙述不作废**，只加注适用范围。
**问（2–3 个）**：
1. 这次改了什么（数据、基线、分母口径、评分器版本、切分）？
2. 哪些旧读数、旧结论受影响？需要怎么标注？
3. 改动本身要不要重新确认（改 `PROFILE.md` 就会改哈希）？
**落到**：`change_log[]`（`affects` 命中 `dataset` / `baseline` / `metrics` 时必须写 `recheck`）· `comparability.narrative_policy`

---

## 5 完整性（`readiness.complete`）与「不许假称 ready」

`complete` 只回答一件事：**这份领域约定写全了没有**。它不表示能执行、不表示已验证、不表示可以宣布结论。

`check` 在 `complete=true` 时逐项要求以下内容非空（缺一项就报错）：

| 区块 | 必须非空 |
|---|---|
| 领域 | `question` · `objective` · `task_type` · `success_definition` |
| 数据 | `identity` · `source` · `version` · `splits` |
| 基线 | `label` · `kind` · `selection_rationale` · `fingerprint` |
| 指标 | `name` · `direction` · `measurement_source` · `denominator.definition` · `denominator.rationale` · `aggregation` |
| 验收 | `deliverables` · `verification_steps` · `owner` |

⚠️ **`not_applicable` 是合法答案，不是缺项。** 系统研发早期这类领域可能真的没有数据、没有基线、没有可测指标：
写 `not_applicable` 并说明「为什么现在不适用、这一阶段靠什么判断进展」，比编一个对象诚实，也不会被当成缺项。
但它只在**说明清楚**时合法；只写三个字 `not_applicable` 而没有理由，等于没写。

另有六条一致规则：

1. `readiness.blocking_unknowns` 非空 ⇒ `complete` 必须 `false`。
2. `open_unknowns` 里还有 `blocking=true` ⇒ `complete` 必须 `false`。
3. `complete=true` 时，`infra_error_handling` / `timed_out_handling` 不得是 `undecided`。
4. 全文件不得残留 `<...>` 占位符。
5. 标了 `unknown` 的陈述必须能被某个未知项认领：`open_unknowns[].affects` 或 `blocking_unknowns` 里写了对应块名/路径。
6. `complete=true` 时，关键项（domain / dataset / baseline / acceptance 的必填字段、主指标与分母）不得是 `unknown`；
   `resources` / `confidentiality` / 无效条件 / 停止条件不得是空壳。

**合法形态**：`draft` + `complete=false` + 三条阻塞未知项（见 `profiles/examples/synthetic-blocked/`）。
**不合法**：明明缺关键项却把 `complete` 写成 `true`，或口头说「基本就绪」。缺关键项时最多到 `awaiting_review`。

---

## 6 检查命令与输出怎么读

```text
python -X utf8 -B research.py domain-profile check <domain-profile.json>
python -X utf8 -B research.py domain-profile check <domain-profile.json> --markdown <PROFILE.md>
```

- 不传 `--markdown` 时，读 JSON 同目录的 `PROFILE.md`。
- 检查是**只读**的：不写文件、不联网、不读凭据值、不起子进程。
- 等价入口（当某个 checkout 的 `research.py` 还没接线时）：
  `python -X utf8 -B -m kernel.autoresearch.domain_profile check <domain-profile.json>`

输出是一个 JSON，关键字段与读法：

| 字段 | 读法 |
|---|---|
| `ok` | 有没有结构性错误。`false` 时按 `errors` 逐条改，别猜 |
| `contract_complete` | 约定是否写全**且**无错误 |
| `enabled_for_context` | 是否可作 **AI 默认领域上下文**。⛔ 它**不是**执行许可 |
| `execution_permission` | 恒为 `false`：这个检查永远不授权任何外部动作 |
| `scientific_verdict` | 恒为 `null`：检查不判断科研结论 |
| `confirmation_provenance` | 恒为 `declared_not_authenticated`：确认人与时间只是本地声明，未认证真人身份 |
| `external_actions` | 恒为 `false`：不发起任何外部动作 |
| `warnings` | 需要人看一眼的提醒（例如额度未知、确认来源未认证） |
| `errors` | 必须改的项；`ok=false` 时退出码为 2 |

确认状态下还会核两件硬事：

1. `status_basis.confirmed_version_sha256` 是否等于同目录 `PROFILE.md` **文件原始字节**
   （UTF-8，不做换行归一）的 sha256；
2. `status_basis.confirmed_data_sha256` 是否等于 JSON 去掉 `status` / `status_basis` /
   `readiness.checked_at` 后**按键排序、无空格、UTF-8** 序列化再取的 sha256。

任何一项不一致 ⇒「确认版本已漂移，需重新确认」。第二个摘要挡的是「md 一字未改、JSON 里的分母/基线/指标被悄悄改掉」。
这两个摘要都只写在 JSON 的 `status_basis` 里，不写进被摘要的内容（否则自指）。

---

## 7 确认、启用与变更

三件事别混：

| | 含义 | 谁做 | 写在哪 |
|---|---|---|---|
| 写全 | `readiness.complete=true` | AI 起草 + 自检 | `readiness` |
| 确认 | 人看过这一版并认可措辞 | 真人 | `status_basis.confirmed_*`（含 `PROFILE.md` 的 sha256 与 JSON 语义摘要） |
| 启用 | 允许作为 AI 默认领域上下文 | 真人 | `status=enabled` + `status_basis.enabled*` |

规则：

1. **`draft` / `awaiting_review` 不得当默认口径**；`confirmed` 可人工引用；只有 `enabled` 才作默认上下文。
2. **`enabled` 只表示「可作上下文」**：不表示允许开机、跑评测、提交、外发，也不表示某次比较已成立。
   检查器的 `execution_permission` 恒为 `false` 就是在说这件事。
3. **合成示例里的 `enabled` 不是真人确认**（见 `profiles/examples/README.md`）。任何真实项目里，
   `confirmed_by` / `enabled_by` 只能由真人确认后填；检查器把它们一律记成 `declared`，不认证身份。
4. **改了 `PROFILE.md`，或改了 JSON 里 `status` / `status_basis` / `readiness.checked_at` 之外的任何字段，
   都要重新确认**（md 哈希或 JSON 语义摘要会变）。只改元字段也要重跑检查，但不能拿旧摘要冒充新确认。
5. **改了数据或基线**：
   - 在 `change_log` 里登记 `affects` 与 `recheck`（命中 `dataset` / `baseline` / `metrics` 时 `recheck` 不能为空）；
   - 把受影响的比较标成「条件不同、不可直接对比」；
   - **旧叙述保留**并加注适用范围（`narrative_policy`），删除历史要用户同意。这叫**局部重检，不全局作废**。

---

## 8 十条边界（配置纪律与机械检查边界）

这十条是**配置纪律**，检查器只能机械核结构、来源标注、摘要一致与启用记录。
`not_applicable` 是否真的成立、科学理由是否充分、结论是否可信，都要**人**判断，检查器不判。

1. 领域 profile **不是实验方案**：它不说这一轮改什么、不提假设分支；`domain.question` 可以写问题族，不要求可被一次否掉。
2. 领域 profile **不发起任何动作**：不调模型、不跑评测、不开机、不联网、不提交。
3. **基线不由 AI 自动选「当前最高分」**；用户要选它就写清可比性与复现条件；没有基线写 `not_applicable` 并说明。
4. **分母口径由领域定义**：`infra_error` / `timed_out` 记不记分母是领域选择，不是通用真理；
   本域没有这类状态时写 `not_applicable` 或省略。
5. **未知可以保留**，但缺关键项时不得假称 ready。
6. **凭据只写引用**（`env:NAME` / `file:<路径>`），`value_in_repo` 必须 `false`。
7. **示例只是合成夹具**：不能当真实数据、真实读数或真实授权使用。
8. **确认 ≠ 启用 ≠ 执行许可**：三者分开记录。
9. **数据/基线变更只做局部重检**：标注受影响的比较，不整篇作废旧结论。
10. 定制流程**不改** CLI、README、AGENTS，也不写回公共模板；部署值只放在专题自己的目录。

---

## 9 交接清单（做完对话后逐条核）

- [ ] `PROFILE.md` 与 `domain-profile.json` 都在专题目录，且内容一致（状态、阻塞项、分母口径）
- [ ] 每条实质陈述都有来源标记；`【已证实】` 都带出处
- [ ] 关键项都有答案；没有答案的都进了 `open_unknowns`，影响比较的标成阻塞
- [ ] 基线没有由 AI 自选最高分；用户选它时写了可比性与复现；没基线写了 `not_applicable` 并说明
- [ ] 分母口径写清；本域若没有 `infra_error` / `timed_out`，写 `not_applicable` 或省略并说明；本阶段没有可测指标时写清不适用
- [ ] 无效条件、验收、资源、停止、保密五块都在，且都不是空壳
- [ ] `adaptation` 三段都在；「将来要接」没有被写成「现在能跑」
- [ ] `python -X utf8 -B research.py domain-profile check <json>` 返回 `ok=true`
- [ ] 确认版的两个摘要（`confirmed_version_sha256` / `confirmed_data_sha256`）都和当前文件对得上
- [ ] 检查输出里的 `enabled_for_context` / `execution_permission` / `confirmation_provenance` 被正确解读并转述给用户
- [ ] 停在用户确认之前：`status` 未被 AI 自行改成 `confirmed` / `enabled`
