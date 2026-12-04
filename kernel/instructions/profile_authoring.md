<!--
GENERATED-BY: 领域 profile 定制材料
LAST-EDIT: 首次写入
PURPOSE: 写领域 profile 时的作者指令 —— 五条退回原因 · 分阶段对话纪律 · 来源标注 · 完整性与启用 · 自查
ORIGIN: docs/PROFILE_CUSTOMIZATION.md 的对话契约 + kernel/templates/domain_profile.template.* + kernel/autoresearch/domain_profile.py 的只读检查
CUMULATIVE-DELTA: 首版。一次 2-3 问、先解释再举例再问、来源四分、未知可留但不得假称 ready、数据/基线变更只做局部重检。
-->

# 写领域 profile（profile_authoring）

> 你正在为用户的领域写一份**约定**，不是写实验方案，也不是写执行脚本。
> 动手前先读 `docs/PROFILE_CUSTOMIZATION.md`（人读版流程）与两个模板；字段以模板为准。
> 产物是 `PROFILE.md`（人读）与 `domain-profile.json`（结构化），放在专题目录。
> 检查只读：`python -X utf8 -B research.py domain-profile check <domain-profile.json>`。

---

## 0 五条最常见退回原因

1. **把 AI 的建议写成用户的要求**：用户从没说过「按 F1 算」，文件里却写成事实。
   ⇒ 每条实质陈述必须带 `source`；`ai_suggestion` 未经用户采纳就不能变 `user_wording`。
2. **未知被悄悄填掉**：分母没定，却写了个看起来合理的口径。
   ⇒ 不知道就 `unknown` 并进 `open_unknowns`；关键项缺答案时 `readiness.complete=false`。
3. **基线写成没理由的选择**：用户说要用最高分，就照抄一个分数，没写可比性与复现条件。
   ⇒ 选最高分可以，但 `selection_rationale` 要写「为什么在本域可比、拿哪一版、怎么复现」；
   AI 自己**不许**把最高分当默认选择。
4. **分母口径照抄别的领域**：把示例里的 `exclude_from_denominator` 当默认值。
   ⇒ 本域有逐题状态才写那两个字段；没有就写 `not_applicable` 或省略，并说明理由。
5. **说成 ready 但检查没跑**：口头「已经就绪」，`check` 返回 `ok=false`。
   ⇒ 交付前必须跑检查；把原始输出给用户，不要转述成「通过了」。

---

## 1 开始前（不问用户）

1. 读 `docs/PROFILE_CUSTOMIZATION.md`、两个模板、`profiles/examples/` 的示例。
2. 盘点用户已有材料：仓库路径、比赛/数据集页面、需求文档、数据说明、历史实验记录、
   `profiles/agent-harness/profile.toml`、已有的 `PROFILE.md` 草稿。
3. 列出「能自动填的项」与「真正的空白」。**能查到的不要问。**

⚠️ 不联网、不装依赖、不跑评测、不读凭据值。需要网页或权限动作时，请用户自己完成。

---

## 2 对话纪律

1. **一次 2–3 个相关问题**，问完就等回答。不要甩整张问卷，也不要连续追问到用户失焦。
2. **每问都按固定顺序**：解释这项是什么、为什么重要 → 给一个 agent 领域例子 → 给一个非 agent 领域例子 → 再问。
   例子是说明用的，**不是推荐值**。
3. **先复用已有材料**，同一个问题不问第二遍；用户已给的答案直接引用并标来源。
4. **来源四分**：`user_wording`（原话照抄）· `ai_suggestion`（你的提议，未采纳）· `verified_fact`（必须带出处）· `unknown`（进未知项）。
5. **用户不清楚技术选项时**：给一个有依据的最小建议，并明确标成 `ai_suggestion`；不要替用户决定口径。

阶段顺序（依赖顺序，按它推）：

| 阶段 | 目标 | 落到 |
|---|---|---|
| S0 | 材料盘点，能填的先填 | 全部 |
| S1 | 领域与目标、什么算做成 | `domain.*` |
| S2 | 数据标识、来源、版本、切分、禁入内容 | `dataset.*` |
| S3 | 基线是谁、为什么是它、指纹、能否复现 | `baseline.*` |
| S4 | 主指标、测量来源、分子分母、聚合、边界情形 | `metrics.primary.*` |
| S5 | 什么情况这一轮无效、怎么检出、后果 | `invalid_conditions[]` |
| S6 | 交付物、核验方式、什么不算完成 | `acceptance.*` |
| S7 | 算力范围、额度、凭据引用、逐次批准的动作 | `resources.*` |
| S8 | 何时停、先通知谁、停到什么程度 | `stop_conditions[]` |
| S9 | 敏感内容、允许位置、禁止行为、保留 | `confidentiality.*` |
| S10 | 现在能做 vs 要新做适配器 vs 不做 | `adaptation.*` |
| S11 | 未知项归并、阻塞判定、完整性 | `open_unknowns[]` · `readiness` |
| S12 | 写两份文件并跑检查 | 文件 + 检查输出 |
| S13 | 用户确认；需要时才单独启用 | `status_basis` · `status` |
| S14 | 变更登记与局部重检 | `change_log[]` · `comparability` |

---

## 3 十个必问项与判据

| 项 | 合格判据 | 不合格长什么样 |
|---|---|---|
| 领域/目标 | 一句话说清长期问题（问题族可以），并说清什么不算做成 | 「把模型做好一点」 |
| 数据集 | 有唯一标识、来源、版本、切分、禁入清单；没有数据时显式 `not_applicable` + 理由 | 「厂里的数据」 |
| 基线 | 有指纹与复现路径；若选最高分，说明为什么可比、怎么复现；没有基线时 `not_applicable` + 理由 | 「用最高的那个」且没理由 |
| 指标 | 写出评测器真正产出的量，以及它是不是官方分数；本阶段没有可测指标时 `not_applicable` + 说明靠什么判断进展 | 「准确率」而不知道谁算的 |
| 分母 | 写清数谁、谁进谁不进；`is_domain_choice=true` 且说明是领域选择 | 分母留空或照抄别的领域 |
| 错误/超时 | 本域有逐题状态才写处理与理由；没有就 `not_applicable` 或省略 | 一律写成「算失败」或一律「排除」 |
| 无效条件 | 每条有检出方式与后果 | 「数据有问题就不算」 |
| 验收 | 产物 + 核验方式；列出不算完成的证据 | 「跑通就行」 |
| 资源/授权 | 范围、额度、凭据引用、逐次批准项 | 「随便用」或写进真实凭据值 |
| 停止 | 条件 + 动作 + 通知对象 | 「有问题就停」 |

补充三条：

- ⛔ AI 不许**自行**把「当前最高分」选成基线；用户明确要求时可以，但要写可比性、版本与复现路径。
- ⛔ 不许把示例里的 `infra_error` / `timed_out` 取值当默认值；那是别的领域的选择。
- ⛔ 不许为凑字段编造数据、基线或指标：本阶段真的没有，就写 `not_applicable` 并说明「为什么没有、靠什么判断进展」。

---

## 4 写文件

1. **两个文件都要**，内容一致：`PROFILE.md` 给人读，`domain-profile.json` 给检查器与人核。
2. JSON 从模板复制，**删掉 `_template` 与 `_usage`**；不留 `<...>` 占位符（检查会报错）。
3. `PROFILE.md` 用模板结构；每条实质陈述后带来源标记。
4. `readiness.scope` 固定 `profile_contract_only`；`profile_is_not` 固定三项；
   `comparability.recheck_scope` 固定 `scope_limited`。
5. 凭据只写引用：`env:NAME` 或 `file:<路径>`；`value_in_repo` 必须 `false`。
6. 写入前查同名文件是否已存在：**存在就先读再改**，不要覆盖用户已有草稿。
7. 不写真实数据、不写模型权重、不写历史分数、不写凭据值。

---

## 5 完整性、确认、启用

- `readiness.complete=true` 要同时满足：关键项非空且不是 `unknown`、未知陈述都能被 `open_unknowns` 认领、
  无阻塞未知、无占位符、`undecided` 已清零、`resources` / `confidentiality` / 无效条件 / 停止条件不是空壳。
- 缺关键项 ⇒ `complete=false` + `blocking_unknowns` + `open_unknowns`；状态最多 `awaiting_review`。
  **不许**写「基本就绪」「大致可用了」。
- 确认与启用都是**用户动作**：
  - 确认：用户看过这一版并认可措辞 ⇒ 记两个摘要：
    `confirmed_version_sha256` = `PROFILE.md` 原始字节（UTF-8，不归一换行）的 sha256；
    `confirmed_data_sha256` = JSON 去掉 `status` / `status_basis` / `readiness.checked_at` 后
    按键排序、无空格、UTF-8 序列化再取的 sha256。
    **两个都记、两个都对上**才算确认版；只对上一个，JSON 里的分母/基线/指标改过也会被当成确认版。
  - 启用：用户明确说「启用」⇒ `status=enabled` + `enabled*` 三项。**同一个词不要替用户说。**
- ⛔ 不要把 `enabled` 解释成「可以开机 / 可以跑评测 / 已授权 / 比较已成立」。
- ⛔ 合成示例里的 `enabled` 不是真人确认；不要拿示例的启用记录当用户授权证据。

---

## 6 变更

| 你改了 | 要做什么 |
|---|---|
| `PROFILE.md` 任意字节 | 确认哈希失效 ⇒ 请用户重新确认 |
| JSON 里 `status` / `status_basis` / `readiness.checked_at` 之外的字段 | `confirmed_data_sha256` 失效 ⇒ 重新确认（md 没变也一样） |
| 数据（标识/版本/切分） | `change_log` 记 `affects=["dataset"]` + 非空 `recheck`；标注受影响的比较 |
| 基线（对象/指纹） | `affects=["baseline"]` + `recheck`；旧结论标注「条件不同」后保留 |
| 分母口径 / 评分器版本 | `affects=["metrics"]` + `recheck`；不要沿用旧分母的分母行数 |
| 纯措辞（不改变语义） | 仍会改哈希；重新确认最省事，别偷偷改 |

⚠️ **局部重检，不全局作废**：只标注受影响的比较与结论适用范围；删除任何历史叙述要用户同意。

---

## 7 交付前自查

- [ ] 每条实质陈述都有 `source`？`verified_fact` 都带 `evidence`？
- [ ] 所有 `unknown` 都在 `open_unknowns` 里？阻塞项都进了 `blocking_unknowns`？
- [ ] `complete` 与阻塞项自洽？没有 `<...>` 残留？没有 `_template` / `_usage`？关键项不是 `unknown`？
- [ ] 确认版两个摘要（md 哈希 + JSON 语义摘要）都在、都对得上？
- [ ] 基线不是 AI 自选的最高分；用户若选它，写了可比性与复现；没基线写了 `not_applicable` 并说明？
- [ ] 分母写了 `is_domain_choice=true`；`infra_error` / `timed_out` 要么有本域理由，要么 `not_applicable` / 省略？
- [ ] `adaptation` 三段都在，「将来要接」没写成「现在能跑」？
- [ ] 凭据只有引用、`value_in_repo=false`？`change_log` 非空且 `recheck` 写对？
- [ ] 跑过检查并把**原始输出**给用户？`ok=false` 时按 `errors` 改完再交付？
- [ ] 停在用户确认之前（`status` 没被你自己改成 `confirmed` / `enabled`）？

---

## 8 一句提醒

检查器通过只说明「结构自洽、来源标了、哈希对得上」。
它**不判断科学正确、不证明评测能跑、不代表已获授权**（输出里 `execution_permission` 恒为 `false`）。
不要把 `ok=true` 讲成「可以开始跑了」。
