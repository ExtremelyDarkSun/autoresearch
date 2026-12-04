<!--
GENERATED-BY: 领域 profile 定制材料（首版示例索引）
LAST-EDIT: 首次写入
PURPOSE: profiles/examples/ 的索引 —— 说明这三个合成领域 profile 各演示什么、怎么自查、哪些结论不能从这里拿走
ORIGIN: docs/PROFILE_CUSTOMIZATION.md 与 kernel/templates/domain_profile.template.*；与 profiles/agent-harness/examples/（协议样例）不是同一类东西
CUMULATIVE-DELTA: 首版。补「合成启用不是真人确认」「分母取值不是通用真理」两条边界。
-->

# profiles/examples · 合成领域 profile 示例

> ⚠️ **这里全部是合成内容**：不对应任何真实比赛、真实数据集、真实机器或真实结论。
> 目录里没有凭据、没有真实数据、没有历史分数。示例里的 `confirmed_by` / `enabled_by` 都是**夹具占位**。

---

## 1 三个示例各演示什么

| 目录 | 领域类型 | 状态 | 演示的重点 |
|---|---|---|---|
| `synthetic-tabular/` | 非 agent（表格二分类） | `confirmed`（未启用） | 单一确定性评分脚本没有逐题状态机 ⇒ 分母写 `not_applicable`；基线不是最高分 |
| `synthetic-agent-eval/` | agent（harness 题单通过率） | `enabled`（夹具） | 超时算失败、环境错误排除并单列；题量变更只做**局部重检**，不全局作废旧叙述 |
| `synthetic-blocked/` | 自定义（时序事件检测） | `draft` | **合法但没写全**：未知保留、`complete=false`、明确不得说成 ready |

每个目录都有一对文件：

- `PROFILE.md` —— 人读版（有来源标记、有未知项）
- `domain-profile.json` —— 结构化版（`check` 校验的对象）

---

## 2 两条不能带走的结论

1. **分母取值不是通用真理。** 三个示例对 `infra_error` / `timed_out` 的处理不同
   （`not_applicable` / 排除并单列 + 算失败 / `undecided`），因为三个领域的评测性质不同。
   ⛔ 不要把示例里的取值抄成自己领域的默认值。
2. **合成的 `enabled` 不是真人确认。** `synthetic-agent-eval` 是 `enabled`，只用来演示字段形状。
   检查器对它输出 `enabled_for_context=true` 的同时恒为 `execution_permission=false`，
   并把确认来源记成 `declared_not_authenticated`；**不能拿去当「已启用 / 已获授权」的证据**。

---

## 3 自查（只读，不执行任何动作）

```text
python -X utf8 -B research.py domain-profile check profiles/examples/synthetic-tabular/domain-profile.json
python -X utf8 -B research.py domain-profile check profiles/examples/synthetic-agent-eval/domain-profile.json
python -X utf8 -B research.py domain-profile check profiles/examples/synthetic-blocked/domain-profile.json
```

要看别的 markdown 作为确认版本（默认读同目录 `PROFILE.md`）：

```text
python -X utf8 -B research.py domain-profile check <domain-profile.json> --markdown <PROFILE.md>
```

检查器只核结构、来源标注、确认哈希与启用记录一致性；**它不判断科研结论、不证明评测能跑、不代表已获授权**。
`confirmed` / `enabled` 状态的期望结果：`ok=true`、哈希与同目录 `PROFILE.md` 的原始字节一致。
改了 `PROFILE.md` 的任何字节而未重新确认 ⇒ 检查会报「确认版本已漂移」。

---

## 4 与 `profiles/agent-harness/examples/` 的区别

| | `profiles/agent-harness/examples/` | `profiles/examples/`（本目录） |
|---|---|---|
| 内容 | 题单 / 结果 / 轨迹的**协议样例** | **领域约定**的一对人读 + 结构化文件 |
| 给谁用 | 结果适配器、离线检查 CLI | 人的定制对话、AI 的默认领域上下文 |
| 是否带约定 | 不带；它只管数据形状 | 带；它说「这个领域怎么算做了」 |
