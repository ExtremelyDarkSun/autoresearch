# GENERATED-BY: 通用 core 更新（六类工作与通用轮次）
# LAST-EDIT: 2026-12-04 +08:00（沿用 12-03 源规则；只加六类工作契约，未改既有判据）
# PURPOSE: 六类工作类型只决定「这一轮的成果标准 / 风险独立性」，绝不赋予执行、授权或提权资格；
#          research 的完整方案仍由既有 `governance.validate_plan()` / `workflow.prepare()` 判，
#          本模块不复制第二套门槛。
# ORIGIN: 语义来自源仓库 `AutoDL实验/tool/work_types.py`（六类 KINDS / requires_action_audit /
#         validate_work），按目标内核的计划形状（`work` 对象、`execution_argv`、
#         `research.implementation.tool_actions`）改写；⛔ 不含专题号、机器、账号、读数，
#         ⛔ 不代表任何真实部署或验证状态。
# CUMULATIVE-DELTA: 首版。新增 `plan_problems()`：把完整方案判据**委托**给 governance 的只读投影，
#         本模块不另写一套；`permission_granted` 恒为 False；`action_audit_required` 只表示
#         「计划里带了动作材料」，不等于判断这些命令低风险。
"""六类工作类型与最小工作契约（离线、无宿主、无远端）。

设计口径
========

1. **类型只决定成果标准，不决定权限。** `permission_granted` 恒为 False：一个 `diagnostic`
   轮次不比 `research` 轮次「更安全」，也不因此获得任何执行资格。
2. **风险独立性**：`research` 需要完整研究方案（假设 / 判据 / 对照 / 解释边界），
   由既有 `governance.validate_plan()` 判；其余五类是工程工作，只需要
   `work.objective` + `work.acceptance` 两句话——但这两句必须是真内容，不能是 `待填` / `TODO`。
3. **`action_audit_required` 只是「计划里带了动作材料」的形状判据**（显式 `execution_argv`
   或 `research.implementation.tool_actions`）。返回 False **不**证明任意命令是低风险，
   ⛔ 不要拿它当放行依据。
4. **不判科学。** 本模块不认识「结果正确」，只回答「这一轮该按什么标准收尾」。

公开 API
========

    KINDS                                  # {类型: (中文名, 成果标准)}
    classify(plan) -> str                  # 校验并返回类型；未知类型直接拒
    requires_action_audit(plan) -> bool    # 只判形状，不判风险
    validate_work(plan) -> dict            # 最小契约；不合法抛 ValueError
    plan_problems(plan) -> list[str]       # 完整方案判据的只读投影（委托 governance）
    describe() -> dict                     # 六类清单 + 边界声明（无 plan 时用）
    main(argv) -> int                      # CLI：`work-types [--plan P]`

CLI（`python research.py work-types [--plan <计划.json>]`）：0 通过 / 2 输入或契约不合法。
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

KINDS = {
    "diagnostic": ("诊断取证", "原始证据、已知原因、排除项与未决项"),
    "environment_repair": ("环境装配与修复", "修复内容、针对性检查、环境清单与必要回退办法"),
    "data_preparation": ("数据与资产准备", "来源、处理规则、数量与质量检查、产物版本"),
    "framework_repair": ("工具与框架修复", "故障复现、针对性测试、必要的原操作复试"),
    "apparatus_acceptance": ("装置验收", "实际产物、身份、完整性与关键功能检查"),
    "research": ("研究实验", "研究设计、对照、指标、实际结果与解释边界"),
}

#: 整段是占位词 ⇒ 不算真内容（与 `workflow._filled` 同口径的**小子集**：这里只拒明显占位）。
PLACEHOLDER = re.compile(r"^(待填|待补|待定|TODO|TBD|缺失|未知)[：:]?$", re.I)


class WorkTypeError(ValueError):
    """工作契约不成立。继承 ValueError：既有 `except (OSError, ValueError, TypeError)` 入口不受影响。"""


def _text(value, label):
    """真内容判定：非空、非占位。返回 stripped 文本或抛错。"""
    if not isinstance(value, str) or not value.strip():
        raise WorkTypeError(f"{label} 必须是非空字符串")
    stripped = value.strip()
    if PLACEHOLDER.match(stripped):
        raise WorkTypeError(f"{label} 是占位符，不算真内容：{stripped}")
    return stripped


def classify(plan) -> str:
    """返回工作类型；`work_type` 缺省按 `research`（最严成果标准），未知值直接拒。"""
    if not isinstance(plan, dict):
        raise WorkTypeError("计划必须是 JSON 对象")
    kind = plan.get("work_type", "research")
    if not isinstance(kind, str) or kind not in KINDS:
        raise WorkTypeError("work_type 须为：" + ", ".join(KINDS))
    return kind


def requires_action_audit(plan) -> bool:
    """只识别计划里**是否携带动作材料**；返回 False 并不证明任意命令是低风险。"""
    if not isinstance(plan, dict):
        raise WorkTypeError("计划必须是 JSON 对象")
    research = plan.get("research") or {}
    if not isinstance(research, dict):
        raise WorkTypeError("research 必须是对象")
    implementation = research.get("implementation") or {}
    if not isinstance(implementation, dict):
        raise WorkTypeError("research.implementation 必须是对象")
    return bool(implementation.get("tool_actions")
                or research.get("execution_argv")
                or plan.get("execution_argv"))


def validate_work(plan) -> dict:
    """最小工作契约。

    * `research`：要求完整研究方案 → 本模块**不自己判**，把 `plan_problems()` 的结果带回去；
    * 其余五类：要求 `work.objective` + `work.acceptance` 两句真内容。

    返回值里 `permission_granted` 恒为 False，`completion_standard` 是该类的成果标准。
    """
    kind = classify(plan)
    out = {
        "work_type": kind,
        "title": KINDS[kind][0],
        "completion_standard": KINDS[kind][1],
        "permission_granted": False,
        "action_audit_required": requires_action_audit(plan),
        "claim": "mechanical_only",
    }
    if kind == "research":
        problems = plan_problems(plan)
        out.update({"research_required": True, "plan_problems": problems,
                    "plan_complete": not problems})
        return out
    work = plan.get("work")
    if not isinstance(work, dict):
        raise WorkTypeError("非研究工作须有 work 对象（objective 与 acceptance）")
    out.update({
        "research_required": False,
        "objective": _text(work.get("objective"), "work.objective"),
        "acceptance": _text(work.get("acceptance"), "work.acceptance"),
    })
    return out


def plan_problems(plan) -> list[str]:
    """完整方案判据的**只读投影**：委托 `governance.validate_plan()`，本模块不另立一套。

    这样做是为了避免「两份判据说两套话」：research 轮次的方案门槛仍由既有实现决定。
    导入失败（例如被剥离的内核）⇒ 返回一条明确的 `unknown` 而不是静默放行。
    """
    try:
        from .governance import validate_plan
    except (ImportError, ModuleNotFoundError):  # pragma: no cover - 仅在裁剪内核上出现
        return ["未接入 governance.validate_plan：完整方案判据不可判（⛔ 不当作通过）"]
    try:
        return list(validate_plan(plan))
    except (TypeError, ValueError, KeyError) as exc:
        return [f"方案判据不可判：{type(exc).__name__}: {exc}"]


def describe() -> dict:
    """六类清单与边界声明（没有计划文件时的默认输出）。"""
    return {
        "types": {key: {"title": title, "completion_standard": standard}
                  for key, (title, standard) in KINDS.items()},
        "count": len(KINDS),
        "permission_granted": False,
        "scientific_claim": False,
        "claim": "mechanical_only",
        "note": "类型只决定成果标准与风险独立性；⛔ 不赋予执行授权，也不判断结果正确",
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="work-types", description=__doc__.splitlines()[0])
    parser.add_argument("--plan", help="只读核对本地工作计划；⛔ 不执行其中任何命令")
    args = parser.parse_args(list(argv or []))

    def dump(value):
        print(json.dumps(value, ensure_ascii=False, indent=2, default=str))

    if not args.plan:
        dump({"ok": True, **describe()})
        return 0
    path = Path(args.plan)
    try:
        plan = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        dump({"ok": False, "kind": "input", "error": f"计划读不出来：{path}：{exc}"})
        return 2
    try:
        result = validate_work(plan)
    except (WorkTypeError, ValueError) as exc:
        dump({"ok": False, "kind": "input", "error": str(exc)})
        return 2
    dump({"ok": True, **result})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
