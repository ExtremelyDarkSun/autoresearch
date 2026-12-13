# GENERATED-BY: portable extraction / repository bootstrap (2026-11-09 +08:00)
# LAST-EDIT: 2026-11-26 执行投影 / 研究投影分层（叙述变动不再作废审计与来源字节；授权/实现/argv/题单/
#   判据机器读项仍逐项绑定）+ 工程修复记录（不新增研究复审、不占审计额度、不发执行许可）+ 非研究工作最小契约投影
#   + 现状页取消 3 轮硬上限（同轮去重只提示 scribe）。
# PURPOSE: 通用研究治理层 —— 事前方案校验与冻结哈希、独立方案审计的版本绑定与次数上限、专项意图的来源与节点监控、
#          经验候选的四处置与修订失效、角色包/委派登记、必读与文档冷件台账。全部是本地 append-only 登记，不联网、不伪造授权。
# ORIGIN: none（新文件）。机制抽取自上游组件 plan_audit.md / plan_audit.py / plan_audit_host.py / intent_monitor.md /
#         research_lessons.md / trajectory_review.md / reading_required.json / CONTRACT.md / CONTEXT_LOADING.md /
#         DOC_MAINTENANCE.md 与 EXPERIMENT_RULES.md 的事前设计、三类对照、结果分支表；只保留与具体赛事无关的通用部分，
#         源头的个人渠道与实例值一律不带。
# CUMULATIVE-DELTA: 2026-11-26 治理与报告行为更新：
#         ① 新增**投影分层**（照源 `plan_audit.py` 的 projection / exec_projection 语义，不搬整个文件）：
#            `plan_projection(plan, scope)` 把关键字段展平成逐叶表，`research` 侧 = 关键叶子去掉
#            `implementation` / `execution` / `execution_argv` 与**纯叙述叶子**（窄口径来自
#            `audit_support.auto_minor`：locator、证据引用、why/note/rationale/summary/…
#            /open_questions），`execution` 侧 = 执行参数与实现身份/动作/字节（含说明文字）。
#            `plan_fingerprint()` 改为**实质**指纹（研究 + 执行，去掉纯叙述）；审计绑定用更窄的
#            `plan_research_fingerprint()`：改一句动机/说明文字不再让上一轮审计作废，
#            而授权、题单、判据机器读项、实现与执行参数照样逐项绑定（⛔ 没放宽任何安全入口）。
#         ② `freeze_plan()` 同时报 `execution_review_required` 与 `narration_only`：执行侧变了要
#            实现/工程复核，不是研究复审。
#         ③ 新增 `record_engineering_fix()`：普通工程修复只记一条自查回执（带真实测试证据、绑当前源码
#            字节、研究投影必须未变、动作/argv/授权一律不许动），**不新增研究复审、不占审计额度**，
#            也不发执行许可；`_assert_implementation_current()` 认这条回执，但只认它覆盖得住的实现侧改动。
#         ④ 新增 `work_review_requirement()`：非研究工作 + 无高风险动作 ⇒ 只要最小 work 目标与验收，
#            明确写「仅表示不需要研究审阅，不授予执行许可」（⛔ 不进三态判词、不发许可）。
#         ⑤ `validate_status_page()` 取消「第 3 节最多最近 3 轮」硬上限，历史按需保留；
#            `status_page_notes()` 只把同轮重复块提示给 scribe（去重由 scribe 做，⛔ 不静默合并）。
#         判据可分辨性（R394）并入 validate_plan（2026-11-13）：
#         计划显式写 `criteria.gate` / `criteria.control`（或 `research.criterion` 下）或显式 `mode=confirmatory` 时，
#         核 k/n 有限数值与界、方向只认 le/ge（可沿用 criteria.direction 的 increase/decrease 映射）、对照必须有 source，
#         且门槛不得被对照读数满足（相等也算没有分辨力）；缺/非法材料一律出错误。探索性与旧格式（没写 mode）不新增义务。
#         声明按**键存在**判（显式 `gate: null` / `control: null` 也拒，⛔ 不能靠空值绕开）；比值用
#         `fractions.Fraction` 精确比较（巨大整数不触发 float 溢出，近差与相等都不被抹平）。
#         2026-11-09 宿主证据绑定改造：① 敏感动作（关闭审计 / 豁免 / 扩额）的 expected 命令对象由本层按动作参数
#         构造，调用方只能给 proof（{session_id, seq}），不接受 caller 自带的 expected / created_at / report；
#         ② 时序判定用宿主返回的 created_at，缺时间一律拒；③ audit_independence 的 payload 绑定 owner / actor /
#         prepared_id / 报告全文（record_audit_file 用六键短声明），审计会话与 actor 对不上直接拒；④ 新增可信
#         extend（每次 +1，每次都要新的可信用户命令，不能自扩；不设固定次数上限）；⑤ 新增 K11 历史启动识别（只认真实 workflow 启动记录，未来新轮不能豁免，
#         做不到可信历史就显式未实现）；⑥ 修 check_start 的 closed 未评估缺口与未登记来源放行缺口；
#         ⑦ `authorization` 与 `execution` 进入 KEY_FIELDS：授权范围、运行单元和指纹变化都需要重新审计。
#         没有 verifier 时一切自述只标 declared（永不冒充 verified）。

"""通用研究治理层。

这一层解决的问题：**研究的每一步都可以自述做了，但自述不能当证据。**
所以每条治理记录都带两样东西 —— 一个可核的绑定值（哈希 / 版本号 / 题集）与一个**来源等级**
（`declared` = 本地自述；`verified` = 由注入的 verifier 用真实宿主证据核过）。

三条硬边界
==========

1. **不联网、不读凭据、不起进程。** 本模块只读写调用方给的 `runtime.Store`。
2. **不伪造授权与读证据。** 没有注入 verifier 时，任何「用户批准了」「宿主证明它读了」
   的记录只能是 `declared`；需要 `verified` 的路径直接抛 `GovernanceError`。
3. **成功校验 ≠ 官方结论。** `validate_plan()` 只判方案形状是否可审、可冻结；
   它不判断假设对不对，也不产出任何通过率。

对外接口
========

    validate_plan(plan) -> list[str]              # 纯函数，不碰 store
    criterion_distinguishability_problems(plan)   # 纯函数：门槛不得被对照读数满足（R394）
    plan_key_fields(plan) -> dict
    plan_leaves(plan) -> dict                     # 关键字段展平成 {叶路径: 值}
    plan_projection(plan, scope=…) -> dict        # 纯函数：研究投影 / 执行投影
    plan_fingerprint(plan) -> str                 # 实质指纹（研究 + 执行，去掉纯叙述）
    plan_research_fingerprint(plan) -> str        # 研究投影指纹（审计绑定 / key_fingerprint）
    plan_execution_fingerprint(plan) -> str       # 执行侧投影指纹（实现/工程复核绑定）
    plan_substantive_fingerprint(plan) -> str     # 两侧合起来的实质指纹（报告侧用）
    projection_changes(before, after) -> dict     # research / execution / narration 分类
    is_governance_plan(document) -> bool          # 不是本层计划就按字节核（fail-closed）
    work_review_requirement(plan) -> dict         # 非研究工作最小契约（⛔ 不发执行许可）
    Governance(store, *, verifier=None, policy=None, experiment_id=None)
    Governance.__init__ 会建自己的表（幂等），不改 store 的表与触发器。

宿主证据的绑定口径（2026-11-09）
================================

四个敏感动作（`policy_off` · `waiver` · `audit_extend` · `audit_independence`）的用户/子会话
证据由**本层**构造完整 payload 交给注入的 verifier（生产是 `host_evidence.DSHHost`）：

* 调用方只能给 **proof**：`{"session_id": ..., "seq": ...}`；给别的键（尤其是 `expected` /
  `created_at` / `report`）直接拒 —— 否则「拿无关动作的真实命令关审计」就能走通。
* 用户命令的 `expected` 由本层按动作参数现算（见 `policy_command()` / `waive_command()` /
  `extend_command()`），verifier 必须核「真实用户消息里的命令 == expected」。
* 时序判定只用**宿主返回的 created_at**（真实消息时间）。缺时间 ⇒ 不可判 ⇒ 拒。
* `audit_independence` 的 payload 绑定 owner（prepare 记录的负责人）、actor（报告署名的审计会话）、
  `prepared_id` 与报告全文（`record_audit_file` 用六键短声明 + 报告文件 SHA256）。审计会话号
  出现时必须与 actor 一致，否则直接拒。

`legacy_exempt` 只认**真实过去的启动记录**（同库 `wf_runs`，且启动早于本层第一次看到该方案），
只说明「不追溯新审计要求」，`audited` 恒为 False；新轮次或做不到可信历史时 fail-closed
并保留显式 `unimplemented` 标记，不伪造豁免。

`plan` 的关键字段集合 = `KEY_FIELDS`，但**审计绑定用的是研究投影**（`plan_projection`）：
改关键字段里的实质叶子（目标 / 假设 / 运算单元 / 判据机器读项 / 题单 / 授权 / 预算 / 分支）
⇒ 指纹变 ⇒ 必须重新审计；只改纯叙述叶子（`locator`、证据引用换文件、`why` / `note` /
`rationale` / `summary` 一类说明文字）⇒ 研究投影不变 ⇒ **不要求重新审计**
（来源：上游 plan_audit.md §6.1 的教训 —— 改一句动机就让上一轮审计作废，反过来压制了修改；
投影口径见源 `plan_audit.py` 的 `projection` / `exec_projection`）。
执行侧（`execution` / `execution_argv` / `implementation` 与实现文件字节）单独走执行投影：
它变了要的是**实现/工程复核**（`record_engineering_fix`）或重新 prepare，不是研究复审；
但 `authorization` 仍在研究投影里（⛔ 授权变化不能当叙述）。

审计报告（2026-11-09 减负）
===========================

* 最小集：`decision` / `decision_reason` / `focus`（三项）/ `issues`；`coverage` 与
  `history_search` 可选，`coverage` 只是分类留痕，⛔ 不是必填的七项表。
* `issue.sources` 可省略或 `[]`（写了每条给真实 `path`，`locator` 可选）；`unknown` 不再必建 issue；
  ⛔ 不再收 `minor_fix_paths` / `paths` 授权表。
* `correct_audit` 只收**非阻断**小修：自动小修（定位 / 证据引用换文件 / 普通说明文字）直接记，
  绑定说明文字用 `wording_only: [{path, before, after, why}]` 逐字段申报（工具只核字段位置与前后原文）；
  机器读项 / 题单 / 执行参数 / 实现路径与字节 / 装置身份变了 ⇒ 重新 prepare + 复审。
* 给了 `workspace` 时，`implementation.files` 的路径与**磁盘实际字节**进绑定（`gov_audit_materials`）：
  准备后文件一变，旧准备 / 旧报告都不覆盖当前实现。没给 `workspace` 就只绑声明内容（不冒充已核）。
* 短声明由 `audit_declaration()` / CLI `audit-declaration` 程序生成（恰好六键、只读、不写记录），
  `record_audit_file` 核「声明 ↔ 报告文件原始字节」。
"""

from __future__ import annotations

import hashlib
import json
import math
from fractions import Fraction
from pathlib import Path
import re
import sqlite3
import time

from kernel.autoresearch.runtime.store import StoreError, canonical_json

# ---------------------------------------------------------------------------
# 常量：方案的关键字段与枚举
# ---------------------------------------------------------------------------

#: 参与指纹的字段。改其中任何一个 ⇒ 旧审计不再覆盖。
#: ⚠️ `authorization`（scope / series_id / reservation_id / decision_id）也在这里：
#: 它决定这一轮算小样本还是大规模 / 线上提交，属于**实质授权**，⛔ 不能当措辞改动免重审。
#: 但它**不强制每份计划都写**（没有预算准入的轮次可以不带）；见 `REQUIRED_KEY_FIELDS`。
KEY_FIELDS = (
    "id",
    "goal",
    "hypothesis",
    "change_set",
    "criteria",
    "baseline",
    "case_sets",
    "previous_passes",
    "branches",
    "budget",
    "input_files",
    "authorization",
    "execution",
)

#: 方案必须写出的顶层字段；authorization 与 execution 可省略，写了就参与审计指纹。
REQUIRED_KEY_FIELDS = tuple(key for key in KEY_FIELDS if key not in ('authorization', 'execution'))

#: 只影响叙述的字段。改它们**不**触发重新审计。
WORDING_FIELDS = ("title", "notes", "rationale", "summary", "open_questions", "why")

#: 投影协议版本（进指纹）。投影是**本层新口径**：旧记录没有它 ⇒ 仍按旧的全绑定口径复验，
#: ⛔ 不自动迁移旧行、不拿当前计划补造历史快照。
PROJECTION_VERSION = "plan-v1"

#: **执行侧**的顶层字段：执行参数与实现（含实现说明文字）。
#: 研究投影**不**绑它们（改它们要的是实现/工程复核，不是研究复审）；
#: 执行投影只绑它们（⛔ 研究侧叶子不进执行投影）。
EXECUTION_SIDE_FIELDS = ("execution", "execution_argv", "implementation")

#: 执行侧里的**动作身份**叶子：`id` / `tool` / `argv` / `command` / `cwd` / `env` 一变，
#: ⛔ 普通工程修复回执兜不住，必须重新 prepare + 复审（源 plan_audit.py 的 M7 口径）。
ACTION_IDENTITY_LEAVES = frozenset({
    "id", "tool", "argv", "command", "cwd", "env", "action", "mode",
})

#: 非研究工作、且没有高风险动作材料时的**最小成果标准**判词。
#: ⚠️ 它**不是**审计三态判词（⛔ 不进 `DECISIONS` / `proceed`），也**不是**执行许可。
WORK_NOT_REQUIRED = "not_required"
WORK_NOT_REQUIRED_LABEL = "本类工作不需要研究审阅（⛔ 没有执行判词，不代表可执行）"

#: **纯叙述叶子白名单（显式，⛔ 不递归、不按“常见叙述键”猜）**。
#: 只有这里列出的路径才**不**进研究投影 ⇒ 改它不作废审计。别的一律照旧绑定。
NARRATION_EXACT_PATHS = frozenset({
    "criteria.source",          # 判据出处引用（判据机器读项仍绑）
})
#: 叶子名恰好是定位：同一个文件里的行号修正，不改变「验什么」。
#: ⚠️ `research.*` 与 `__unknown_top_level.*` 下**一律不**适用（未知/研究字段整块绑）。
NARRATION_LEAF_NAMES = frozenset({"locator"})
#: 整棵子树是纯解释的字段（当前为空：`input_files` 可能是**真实执行输入**，
#: 不能默认当证据引用 ⇒ 一律绑定；要换证据引用请走 `correct` 的自动小修，那不改审计指纹）。
NARRATION_PREFIXES = ()
#: `criteria.*` 下确知只改解释的说明叶子。⚠️ `criteria.gate.*` / `criteria.control.*`（比较条件）
#: 与 `k` / `n` / `direction` / `source` 一律**不进**这里 ⇒ 比较条件永远进研究投影。
CRITERIA_TEXT_LEAVES = frozenset({"why", "note", "rationale", "summary", "implication"})

#: 出现即算「带高风险动作材料」的字段：此时**不**适用「非研究 ⇒ 不需研究审阅」的便利口径，
#: 执行前仍要走既有计划动作/放行入口（本层不发任何许可）。
HIGH_RISK_ACTION_FIELDS = ("authorization", "execution", "execution_argv")

#: 工程修复回执只认这些**执行类**工具调用（宿主回传的 tool_calls）；写文件类调用不算跑测。
ENGINEERING_TEST_TOOLS = ("exec", "shell", "bash", "pwsh", "powershell", "run", "test",
                          "command")

CASE_SET_KINDS = ("target", "regression", "control")
BRANCH_KINDS = ("support", "contradict", "inconclusive")
DIRECTIONS = ("increase", "decrease")

AUDIT_CATEGORIES = (
    "hypothesis",
    "design",
    "criterion",
    "history",
    "cost",
    "branches",
    "activation",
)

#: 七个词只是 **issue 的分类词**（2026-11-09 减负：⛔ 不再是必填的七项 coverage 表）。
AUDIT_VERDICTS = ("ok", "issue", "unknown")
#: 三个审查重点：研究问题/目标 · 设计实现测量的基本正确性 · 会改变决定的历史限制。
FOCUS_KEYS = ("question_goal", "design_interpretation", "history_constraints")
#: 程序生成的六键短声明（键恰好这些）。它绑报告文件的**原始字节** sha256。
DECLARATION_KEYS = ("prepared_id", "decision", "decision_reason", "report_file",
                    "report_sha256", "issues")
DISPOSITIONS = ("accepted", "declined", "needs_user")
WAIVER = "waiver"

INTENT_STATES = ("none", "active", "blocked", "closed")
INTENT_TRIGGERS = ("result_analysis", "user_update", "material_deviation")
INTENT_REASONS = ("achieved", "withdrawn", "replaced", "unsatisfiable")
MONITOR_VERDICTS = ("on_track", "drifting", "blocked", "achieved", "unachievable")

LESSON_OPTIONS = ("keep", "keep-edited", "keep-pending", "drop")
LESSON_STATUS = {
    "keep": "confirmed",
    "keep-edited": "confirmed",
    "keep-pending": "confirmed-pending",
    "drop": "dropped",
}

ROLE_NAMES = (
    "researcher",
    "planner",
    "runner",
    "scribe",
    "independent-reviewer",
    "intent-monitor",
    "trajectory-reviewer",
)

#: 人读现状页的八节（顺序即页序）。缺一节 = 没写完。
LEGACY_STATUS_SECTIONS = (
    "范围与目标", "你的要求", "当前结论", "证据", "还没做成的事",
    "需要你拍板", "证据在哪", "自推进状态",
)
STATUS_SECTIONS = (
    "你的要求", "一句话现状", "最近实验", "已定 / 已否 / 待定",
    "本轮改了什么", "这轮结论依赖的未验证前提", "证据在哪", "下一步研究",
)

DOC_TIERS = ("hot", "cold")

INDEPENDENCE_DECLARED = "declared"
INDEPENDENCE_VERIFIED = "verified"

#: `correct_audit` 里「准备后新增用户原话」负责人自查块的**版本标记**（唯一可认版本）。
#: ⚠️ 只有本层**新校验后**写进 `governance_audit_corrected` 事件的规范化绑定才可认；
#: `gov_audit_corrections.detail_json` 的历史行可能原样保存过调用方输入（含任意附加字段），
#: ⛔ 读取方不得凭那里的键放行。
USER_UPDATE_WORDING_ONLY_VERSION = "user-update-wording-only/v1"
#: 该块每条的**严格**字段集：多一键或少一键都拒（未知字段不得成为隐形凭据）。
USER_UPDATE_WORDING_ONLY_FIELDS = (
    "workflow_prepared_id", "source_session", "seq", "quote", "why",
)

#: 用户在真实消息里必须原样发的那条命令的 action 名（宿主逐键核相等）。
POLICY_COMMAND = "plan_audit_policy"
WAIVE_COMMAND = "plan_audit_waive"
EXTEND_COMMAND = "plan_audit_extend"

#: 调用方能给的宿主证据只有这两个键。**不许带 expected / created_at / report**：
#: expected 由本层构造，created_at 只能由宿主返回。
PROOF_KEYS = ("session_id", "seq")

#: 扩额**不设固定次数上限**（源契约 K12 只要求「再准备须可信用户 extend，不能自扩」）。
#: 每次 extend 只 +1，且每次都要一条**新的**真实用户命令（命令含 used/limit/key_fingerprint 防重放）；
#: ⛔ 没有任何参数或 policy 能让本层自己加额度。

#: 宿主消息时间允许比本机时间快多少秒（时钟偏移容忍）。超过就判「未来时间不可信」。
USER_TIME_FUTURE_TOLERANCE = 5.0

#: 历史豁免只说明「不追溯」，绝不等于审过。
LEGACY_LABEL = "历史豁免：规则生效前已启动，不追溯（未审计，不等于审过）"
LEGACY_UNIMPLEMENTED = (
    "unimplemented: 做不到可信历史启动记录 ⇒ legacy_exempt 不可用（显式未实现；不追溯不等于可伪造豁免）"
)

_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
PATH_KEYS = ("path", "cold_path", "index_path")


def _bare_session(value) -> str:
    """去掉可选的 `session-` 前缀，用于比较「是不是同一个会话」。"""
    text = value.strip()
    return text[len("session-"):] if text.startswith("session-") else text


def _same_identity(left, right) -> bool:
    if not (_text(left) and _text(right)):
        return False
    return _bare_session(left) == _bare_session(right)


#: 公开别名：跨模块核对「是不是同一个会话」时用它（口径与 `_same_identity` 完全相同：
#: 只做 `session-` 前缀规范化，⛔ 不把 `main` / `local-cli` 这类角色串当真实会话）。
same_identity = _same_identity


class GovernanceError(ValueError):
    """治理操作被拒。`errors` 属性带逐条原因（便于 CLI 一次列全）。"""

    def __init__(self, message, errors=None):
        super().__init__(message)
        self.errors = list(errors or [])


# ---------------------------------------------------------------------------
# 纯函数：校验与指纹
# ---------------------------------------------------------------------------


def _text(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _finite(value) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(float(value))
    )


def _non_negative_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _positive_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _relative_path(value) -> bool:
    if not _text(value):
        return False
    text = value.replace("\\", "/")
    if text.startswith("/") or re.match(r"^[A-Za-z]:/", text):
        return False
    return ".." not in text.split("/")


def _hypothesis_key(plan: dict):
    """`hypothesis` 允许写成一句话，也允许写成 `{id, text}`。

    写成对象时才有 `id` 可用来核「同一轮只改一个假设下的整组改动」。
    """
    hypothesis = plan.get("hypothesis")
    if isinstance(hypothesis, dict):
        return hypothesis.get("id")
    return None


# ---------------------------------------------------------------------------
# 判据可分辨性（R394）
# ---------------------------------------------------------------------------

#: 门槛方向：`le` = 越小越好（实际值 ≤ 门槛即通过），`ge` = 越大越好。
GATE_DIRECTIONS = ("le", "ge")
#: `criteria.direction`（旧字段）到门槛方向的映射：`decrease` 越小越好、`increase` 越大越好。
_DIRECTION_TO_GATE = {"decrease": "le", "increase": "ge"}


def _criterion_holders(plan: dict) -> tuple[dict, dict]:
    """判据容器的两种合法写法：顶层 `criteria` 与 `research.criterion`（后者为兼容写法）。"""
    criteria = plan.get("criteria")
    research = plan.get("research")
    nested = research.get("criterion") if isinstance(research, dict) else None
    return (criteria if isinstance(criteria, dict) else {},
            nested if isinstance(nested, dict) else {})


def _criterion_block(holder: dict, nested: dict, key: str):
    """先认顶层 `criteria.<key>`，再认 `research.criterion.<key>`；返回 (块, 标签)。

    ⚠️ **标签只表示「键存在」**：显式写 `"gate": null` 也返回标签（块是 None）。调用方必须用
    标签判「有没有声明」，⛔ 不能用「块不是 None」判 —— 否则 `gate: null` 会被当成没声明而放行。
    """
    if key in holder:
        return holder.get(key), f"criteria.{key}"
    if key in nested:
        return nested.get(key), f"research.criterion.{key}"
    return None, None


def _criterion_number(value) -> bool:
    """k / n 的数值口径：有限实数。

    * 布尔不算数值；
    * `float` 必须是有限数（`NaN` / `Infinity` 拒）；
    * `int` **任意大小**都精确接受（不转 float，避免巨大整数 `float()` 溢出或抹平差异）。
    """
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    if isinstance(value, float):
        return math.isfinite(value)
    return True


def _ratio(value) -> Fraction:
    """把 k / n 变成精确分数：int 精确；float 取其精确二进制值（不做浮点除法）。"""
    return Fraction(value)


def _ratio_display(value: Fraction) -> str:
    """比值的可读显示：一般用小数；巨大整数转 float 会溢出时退回精确分数。"""
    try:
        return f"{float(value):.3f}"
    except (OverflowError, ValueError):  # pragma: no cover - 只影响显示
        return f"{value.numerator}/{value.denominator}（精确分数）"


def _criterion_counts(block, label: str, errors: list[str]):
    """读 `{k, n}` 并核「有限实数 + 0 ≤ k ≤ n + n > 0」。返回 (k, n) 或 None。"""
    if label is None:  # pragma: no cover - 调用方已先判「键在不在」
        errors.append("缺少门槛 / 对照块：要写机器可读的 k / n，⛔ 不从门槛文本里猜数")
        return None
    if block is None:
        errors.append(
            f"{label} 是 null：显式写空等于没有材料（⛔ 不能靠 null 绕开声明义务），"
            "要写机器可读的 k / n")
        return None
    if not isinstance(block, dict):
        errors.append(f"{label} 必须是对象 {{k, n, …}}，实际 {type(block).__name__}")
        return None
    values = []
    for name in ("k", "n"):
        value = block.get(name)
        if not _criterion_number(value):
            errors.append(
                f"{label}.{name} 必须是有限数值，实际 {value!r}（布尔值不算数值，"
                "NaN / Infinity 一律拒）")
            return None
        values.append(value)
    k, n = values
    if n <= 0:
        errors.append(f"{label}.n 必须 > 0，实际 {n!r}")
        return None
    if k < 0 or k > n:
        errors.append(f"{label} 越界：k={k!r} / n={n!r}（要求 0 ≤ k ≤ n）")
        return None
    return k, n


def criterion_distinguishability_problems(plan: dict) -> list[str]:
    """R394：门槛不得被对照读数满足，且两端材料必须机器可读。**纯函数**。

    只在这两种情形新增义务，其余保持原语义：

    * 计划**声明**了 `criteria.gate` 或 `criteria.control`（或写在 `research.criterion` 下）——
      判「声明」看**键在不在**：显式写 `gate: null` / `control: null` 也触发义务并被拒，
      ⛔ 不能用 null 绕开；
    * 计划**显式**声明 `criteria.mode == "confirmatory"`。

    探索性（`mode=exploratory`）与旧格式（没写 `mode`）**不**新增门槛义务：探索性不强制
    数字阈值，旧计划不凭空恢复已撤销的阈值要求，因此这里直接返回空列表（除非它们自己声明了
    `gate` / `control`）。

    显式声明时逐项核：`k/n` 是有限实数且在界内、方向只认 `le` / `ge`、对照读数必须有出处；
    **等于对照也算没有分辨力**（`le` 时 gate ≥ control、`ge` 时 gate ≤ control 都拒）。
    比值用 `fractions.Fraction` **精确比较**：⛔ 不用 float 除法（小比值会下溢成 0、
    巨大整数的近差会被抹平），巨大整数的 `k/n` 也按精确分数判。
    材料缺失或非法一律出错误 —— ⛔ 「没写对照」不能在闸里当绿灯。
    """
    if not isinstance(plan, dict):
        return []
    holder, nested = _criterion_holders(plan)
    gate, gate_label = _criterion_block(holder, nested, "gate")
    control, control_label = _criterion_block(holder, nested, "control")
    # ⚠️ 判「声明」只看键在不在（标签非 None）：gate/control 写成 null 也必须触发并被拒。
    declared = gate_label is not None or control_label is not None
    confirmatory = holder.get("mode") == "confirmatory" or nested.get("mode") == "confirmatory"
    if not declared and not confirmatory:
        return []

    errors: list[str] = []
    if gate_label is None:
        errors.append(
            "确认性判据缺少 criteria.gate：要写 {k, n, direction}（le=越小越好 / ge=越大越好）；"
            "门槛必须机器可读，⛔ 不从 threshold 或中文句子猜")
    elif gate is None:
        errors.append(
            f"{gate_label} 是 null：显式写空等于没有材料（⛔ 不能靠 null 绕开声明义务），"
            "要写 {k, n, direction}（le=越小越好 / ge=越大越好）")
    if control_label is None:
        errors.append(
            "确认性判据缺少 criteria.control：要写对照组在同一量上的实测读数 {k, n, source}；"
            "没写对照就无法判「跑完分不分得出」")
    elif control is None:
        errors.append(
            f"{control_label} 是 null：显式写空等于没有材料（⛔ 不能靠 null 绕开声明义务），"
            "要写对照组在同一量上的实测读数 {k, n, source}")
    if errors:
        return errors

    gate_counts = _criterion_counts(gate, gate_label, errors)
    control_counts = _criterion_counts(control, control_label, errors)
    source = control.get("source") if isinstance(control, dict) else None
    if not _text(source):
        errors.append(
            f"{control_label}.source 必须是非空字符串：对照读数要有出处"
            "（哪一轮 / 哪个文件），⛔ 不能只写一个数字")
    if errors:
        return errors

    legacy_direction = holder.get("direction") or nested.get("direction")
    mapped = _DIRECTION_TO_GATE.get(legacy_direction) if isinstance(legacy_direction, str) else None
    raw_direction = gate.get("direction") if isinstance(gate, dict) else None
    if raw_direction is None:
        if mapped is None:
            errors.append(
                f"缺少方向：{gate_label}.direction 写 le / ge，"
                "或写 criteria.direction = increase / decrease")
            return errors
        direction = mapped
    else:
        direction = str(raw_direction).strip().lower()
        if direction not in GATE_DIRECTIONS:
            errors.append(
                f"{gate_label}.direction 只认 {' / '.join(GATE_DIRECTIONS)}，实际 {raw_direction!r}")
            return errors
        if mapped is not None and mapped != direction:
            errors.append(
                f"方向声明冲突：{gate_label}.direction={direction!r} 与 "
                f"criteria.direction={legacy_direction!r}（应为 {mapped!r}）不一致")
            return errors

    gate_k, gate_n = gate_counts
    control_k, control_n = control_counts
    gate_value = _ratio(gate_k) / _ratio(gate_n)
    control_value = _ratio(control_k) / _ratio(control_n)
    violated = gate_value >= control_value if direction == "le" else gate_value <= control_value
    if violated:
        relation = "不更严（门槛 ≥ 对照读数）" if direction == "le" else "不更高（门槛 ≤ 对照读数）"
        errors.append(
            f"门槛被对照读数满足：{gate_label} {gate_k}/{gate_n}={_ratio_display(gate_value)} vs "
            f"{control_label} {control_k}/{control_n}={_ratio_display(control_value)}，门槛{relation} ⇒ "
            "对照自己不做事也可能过线（等于对照也算没有分辨力）；门槛必须严格比对照严")
    return errors


def validate_plan(plan: dict) -> list[str]:
    """返回错误列表（空 = 可以冻结）。**纯函数**：不读文件、不碰 store。

    这一层只判「方案能不能被独立审计」，不判断假设成立与否。
    所有数值必须是有限数；**布尔值不算数值**（`True` 不能当 1 用）。
    """
    errors: list[str] = []

    if not isinstance(plan, dict):
        return ["plan 必须是 dict"]

    for key in REQUIRED_KEY_FIELDS:
        if key not in plan:
            errors.append(f"缺少顶层字段 {key}")
    if errors and any(item.endswith("缺少顶层字段 id") for item in errors):
        return errors

    # ---- id / goal ----
    if "id" in plan and not _text(plan.get("id")):
        errors.append("id 必须是非空字符串")
    if "goal" in plan and not _text(plan.get("goal")):
        errors.append("goal 必须是非空字符串（这一轮要回答的问题）")

    # ---- hypothesis ----
    hypothesis = plan.get("hypothesis")
    if "hypothesis" in plan:
        if isinstance(hypothesis, str):
            if not hypothesis.strip():
                errors.append("hypothesis 必须是非空字符串，或 {id, text} 对象")
        elif isinstance(hypothesis, dict):
            if not _text(hypothesis.get("id")):
                errors.append("hypothesis.id 必须是非空字符串")
            if not _text(hypothesis.get("text")):
                errors.append("hypothesis.text 必须是可证伪的一句话")
        else:
            errors.append("hypothesis 必须是字符串或 {id, text} 对象")

    # ---- change_set：一个假设下的整组改动 ----
    change_set = plan.get("change_set")
    if "change_set" in plan:
        if not isinstance(change_set, list):
            errors.append("change_set 必须是数组")
        elif not change_set:
            errors.append("change_set 不能为空：一次改动至少要有一项，且必须写清它属于哪个假设")
        else:
            seen_ids: set[str] = set()
            keys: set = set()
            for index, item in enumerate(change_set):
                label = f"change_set[{index}]"
                if isinstance(item, str):
                    if not item.strip():
                        errors.append(f"{label} 不能是空白字符串")
                    continue
                if not isinstance(item, dict):
                    errors.append(f"{label} 必须是字符串或对象")
                    continue
                if not _text(item.get("description")):
                    errors.append(f"{label}.description 必须非空（改了什么）")
                change_id = item.get("id")
                if change_id is not None:
                    if not _text(change_id):
                        errors.append(f"{label}.id 必须是非空字符串")
                    elif change_id in seen_ids:
                        errors.append(f"{label}.id 与前面的改动重复：{change_id}")
                    else:
                        seen_ids.add(change_id)
                if "hypothesis_id" in item:
                    value = item.get("hypothesis_id")
                    if not _text(value):
                        errors.append(f"{label}.hypothesis_id 必须是非空字符串")
                    else:
                        keys.add(value)
            if len(keys) > 1:
                errors.append(
                    "change_set 里出现多个 hypothesis_id："
                    f"{sorted(keys)}；一次一轮只允许改**一个假设下的整组改动**"
                )
            elif keys:
                declared = _hypothesis_key(plan)
                only = next(iter(keys))
                if declared is None:
                    errors.append(
                        "change_set 写了 hypothesis_id，但 hypothesis 没写成 {id, text} 对象 ⇒ 无法核对"
                    )
                elif only != declared:
                    errors.append(
                        f"change_set 的 hypothesis_id={only!r} 与 hypothesis.id={declared!r} 不一致"
                    )

    # ---- criteria：判据与出处 ----
    criteria = plan.get("criteria")
    if "criteria" in plan:
        if not isinstance(criteria, dict):
            errors.append("criteria 必须是对象")
        else:
            exploratory = criteria.get("mode") == "exploratory"
            if criteria.get("mode", "confirmatory") not in ("exploratory", "confirmatory"):
                errors.append("criteria.mode 必须是 exploratory 或 confirmatory")
            # 2026-11-09（源 J1）：`criteria.source` 不再机械必填（探索/确认都不强制）；
            # 显式写了就必须是字符串（空串允许），占位/缺失都由审计者按需判断。
            required = ("metric", "observation", "interpretation_boundary", "conditions", "stop_condition") if exploratory else ("metric", "direction", "threshold")
            for key in required:
                if key not in criteria:
                    errors.append(f"缺少 criteria.{key}")
                elif exploratory and not _text(criteria.get(key)):
                    errors.append(f"criteria.{key} 必须非空")
            if "metric" in criteria and not _text(criteria.get("metric")):
                errors.append("criteria.metric 必须非空（量什么）")
            if "direction" in criteria and criteria.get("direction") not in DIRECTIONS:
                errors.append(
                    f"criteria.direction 必须是 {' 或 '.join(DIRECTIONS)}，"
                    f"实际 {criteria.get('direction')!r}"
                )
            if "threshold" in criteria:
                if not _finite(criteria.get("threshold")):
                    errors.append(
                        f"criteria.threshold 必须是有限数值，实际 {criteria.get('threshold')!r}"
                        "（布尔值不算数值）"
                    )
            if "source" in criteria and not isinstance(criteria.get("source"), str):
                errors.append(
                    "criteria.source 若给必须是字符串（空串允许；⛔ 不再机械要求出处）"
                )

    # ---- baseline ----
    baseline = plan.get("baseline")
    if "baseline" in plan:
        if not isinstance(baseline, dict):
            errors.append("baseline 必须是对象")
        else:
            if not _text(baseline.get("label")):
                errors.append("baseline.label 必须非空（这一轮对照的是谁）")
            if not _text(baseline.get("fingerprint")):
                errors.append("baseline.fingerprint 必须非空（对照件的内容指纹）")

    # ---- case_sets：三类对照 ----
    case_sets = plan.get("case_sets")
    if "case_sets" in plan:
        if not isinstance(case_sets, dict):
            errors.append("case_sets 必须是对象")
        else:
            values: dict[str, list[str]] = {}
            for kind in CASE_SET_KINDS:
                if kind not in case_sets:
                    errors.append(f"缺少 case_sets.{kind}")
                    continue
                items = case_sets.get(kind)
                if not isinstance(items, list):
                    errors.append(f"case_sets.{kind} 必须是数组")
                    continue
                cleaned: list[str] = []
                for index, item in enumerate(items):
                    if not _text(item):
                        errors.append(f"case_sets.{kind}[{index}] 必须是非空字符串")
                        continue
                    cleaned.append(item)
                duplicates = sorted({x for x in cleaned if cleaned.count(x) > 1})
                if duplicates:
                    errors.append(
                        f"case_sets.{kind} 里有重复题号 {duplicates}："
                        "同一题在题单里出现两次，后一次会覆盖前一次的落点"
                    )
                values[kind] = cleaned
            if "target" in values and not values["target"]:
                errors.append("case_sets.target 不能为空：这一轮要读的那个量得至少有一道题产生它")
            for left, right in (("target", "regression"), ("target", "control"), ("regression", "control")):
                if left in values and right in values:
                    overlap = sorted(set(values[left]) & set(values[right]))
                    if overlap:
                        errors.append(
                            f"case_sets.{left} 与 case_sets.{right} 重叠 {overlap}："
                            "同一个题号不能同时扮演两种对照角色"
                        )

    # ---- previous_passes：历史已通过项必须留在回归集合里 ----
    previous = plan.get("previous_passes")
    if "previous_passes" in plan:
        if not isinstance(previous, list):
            errors.append("previous_passes 必须是数组")
        else:
            bad = [item for item in previous if not _text(item)]
            if bad:
                errors.append(f"previous_passes 里必须全是非空字符串，问题项：{bad[:5]}")
            cleaned_prev = [item for item in previous if _text(item)]
            duplicates = sorted({x for x in cleaned_prev if cleaned_prev.count(x) > 1})
            if duplicates:
                errors.append(f"previous_passes 里有重复项 {duplicates}")
            regression = None
            if isinstance(case_sets, dict) and isinstance(case_sets.get("regression"), list):
                regression = [x for x in case_sets["regression"] if _text(x)]
            if regression is not None:
                missing = sorted(set(cleaned_prev) - set(regression))
                if missing:
                    errors.append(
                        "previous_passes 必须被 case_sets.regression 覆盖，缺："
                        f"{missing}（历史已通过的题不许从回归集合里掉出去）"
                    )

    # ---- branches：结果分支表 ----
    branches = plan.get("branches")
    if "branches" in plan:
        if not isinstance(branches, dict):
            errors.append("branches 必须是对象")
        else:
            actions: dict[str, str] = {}
            for kind in BRANCH_KINDS:
                if kind not in branches:
                    errors.append(f"缺少 branches.{kind}")
                    continue
                branch = branches.get(kind)
                if not isinstance(branch, dict):
                    errors.append(f"branches.{kind} 必须是对象（至少含 action）")
                    continue
                action = branch.get("action")
                if not _text(action):
                    errors.append(f"branches.{kind}.action 必须非空：这一支出现时下一步做什么")
                else:
                    actions[kind] = action.strip()
            if len(actions) == len(BRANCH_KINDS) and len(set(actions.values())) == 1:
                errors.append(
                    "branches 三支的 action 完全相同："
                    "三支行动一样等于没有分支表（支撑/反驳/判不了要导向不同下一步）"
                )

    # ---- budget ----
    budget = plan.get("budget")
    if "budget" in plan:
        if not isinstance(budget, dict):
            errors.append("budget 必须是对象")
        else:
            if "max_cost_units" not in budget:
                errors.append("缺少 budget.max_cost_units")
            elif not _non_negative_int(budget.get("max_cost_units")):
                errors.append(
                    f"budget.max_cost_units 必须是 ≥0 的整数，实际 {budget.get('max_cost_units')!r}"
                )
            if "max_seconds" not in budget:
                errors.append("缺少 budget.max_seconds")
            elif not _positive_int(budget.get("max_seconds")):
                errors.append(
                    f"budget.max_seconds 必须是 >0 的整数，实际 {budget.get('max_seconds')!r}"
                )
            for key, value in budget.items():
                if key in ("max_cost_units", "max_seconds"):
                    continue
                if _finite(value):
                    continue
                if isinstance(value, bool):
                    errors.append(f"budget.{key} 是布尔值：布尔不算数值，请写清是什么单位")
                elif isinstance(value, (int, float)):
                    errors.append(f"budget.{key} 不是有限数值：{value!r}")

    # ---- input_files：相对路径清单 ----
    input_files = plan.get("input_files")
    if "input_files" in plan:
        if not isinstance(input_files, list):
            errors.append("input_files 必须是数组")
        else:
            for index, item in enumerate(input_files):
                if not _relative_path(item):
                    errors.append(
                        f"input_files[{index}] 必须是仓库内相对路径（不许绝对路径、不许含 '..'），"
                        f"实际 {item!r}"
                    )

    # ---- authorization：预算准入声明（写了才进指纹，也是最容易被当成「措辞」偷改的一处）----
    if "authorization" in plan:
        authorization = plan.get("authorization")
        if not isinstance(authorization, dict):
            errors.append("authorization 必须是对象（scope / series_id / reservation_id / decision_id）")
        else:
            for key in ("series_id", "reservation_id"):
                if key in authorization and not _text(authorization.get(key)):
                    errors.append(f"authorization.{key} 写了就必须是非空字符串")
            if "scope" in authorization \
                    and authorization.get("scope") not in ("small", "large", "submission"):
                errors.append("authorization.scope 必须是 small / large / submission")

    # ---- 判据可分辨性（R394）：只在显式 gate/control 或显式 confirmatory 时新增义务 ----
    errors.extend(criterion_distinguishability_problems(plan))

    return errors


def work_review_requirement(plan: dict) -> dict:
    """非研究工作 + 无高风险动作 ⇒ 只要最小 `work` 目标与验收。**只读投影，不写记录。**

    返回的 `decision="not_required"` 只表示**不需要研究审阅**：
    `permission_granted` / `execution_permission` 恒为 False，⛔ 它不是审计三态判词
    （不进 `proceed`）、不是执行许可、也不能让「只被打了标签」的工作绕过既有计划动作入口。

    fail-closed 口径：缺 / 未知 `work_type`、不是研究工作但 `work.objective` +
    `work.acceptance` 不成立、`work_types` 模块不可用 ⇒ 一律按 `research` 处理（需要研究审阅）。
    显式写了 `authorization` / `execution` / `execution_argv` 或实现动作材料 ⇒ 标
    `action_material=True`：仍需既有计划动作审查，⛔ 本层不因此放宽。
    """
    result = {
        "work_type": "research",
        "research_review_required": True,
        "decision": None,
        "label": "需要研究审阅（走既有 prepare_audit + record_audit）",
        "permission_granted": False,
        "execution_permission": False,
        "action_material": False,
        "work": None,
        "problems": [],
        "claim": "mechanical_only",
    }
    if not isinstance(plan, dict):
        result["problems"].append("计划必须是 JSON 对象")
        return result
    try:
        from .work_types import WorkTypeError, classify, requires_action_audit, validate_work
    except (ImportError, ModuleNotFoundError):  # pragma: no cover - 仅在裁剪内核上出现
        result["problems"].append(
            "未接入 work_types：工作类型不可判 ⇒ 按 research 处理（fail-closed）")
        return result
    try:
        kind = classify(plan)
        action_material = bool(requires_action_audit(plan))
    except (WorkTypeError, ValueError) as exc:
        result["problems"].append(f"工作类型不可判：{exc} ⇒ 按 research 处理")
        return result
    action_material = action_material or any(key in plan for key in HIGH_RISK_ACTION_FIELDS)
    result.update(work_type=kind, action_material=action_material)
    if kind == "research":
        return result
    try:
        contract = validate_work(plan)
    except (WorkTypeError, ValueError) as exc:
        result["problems"].append(f"最小工作契约不成立：{exc} ⇒ 按 research 处理")
        return result
    result.update({
        "decision": WORK_NOT_REQUIRED,
        "label": WORK_NOT_REQUIRED_LABEL,
        "research_review_required": False,
        "work": {"objective": contract.get("objective"),
                 "acceptance": contract.get("acceptance"),
                 "completion_standard": contract.get("completion_standard")},
    })
    if action_material:
        result["problems"].append(
            "计划里带动作材料（execution / execution_argv / authorization / tool_actions）："
            "执行前仍走既有计划动作审查，⛔ 本层不因此放宽，也不发执行许可")
    return result


def _normalize(value):
    """指纹归一化：只做「顺序不影响语义」的那几处排序，不改内容。"""
    if isinstance(value, dict):
        return {str(key): _normalize(item) for key, item in sorted(value.items())}
    if isinstance(value, list):
        return [_normalize(item) for item in value]
    return value


def plan_key_fields(plan: dict) -> dict:
    """取出参与指纹的关键字段（缺的记为 None，保持键集合稳定）。

    `authorization` 只在计划里写了的时候才进指纹：没有预算准入的轮次不带它，
    旧方案的指纹因此不变；一旦写了，改 scope / series_id / reservation_id /
    decision_id 都会让旧审计失效（不是措辞改动）。
    """
    if not isinstance(plan, dict):
        return {}
    fields: dict = {}
    for key in KEY_FIELDS:
        if key in ('authorization', 'execution'):
            continue
        value = plan.get(key)
        if key in ("previous_passes", "input_files") and isinstance(value, list):
            value = sorted(str(item) for item in value)
        if key == "case_sets" and isinstance(value, dict):
            value = {
                kind: sorted(str(x) for x in value.get(kind, []))
                if isinstance(value.get(kind), list)
                else value.get(kind)
                for kind in sorted(set(value) | set(CASE_SET_KINDS))
            }
        fields[key] = _normalize(value)
    for key in ("execution_argv", "implementation", "authorization", "execution"):
        if key in plan:
            fields[key] = _normalize(plan[key])
    return fields


def plan_leaves(plan: dict) -> dict:
    """把参与指纹的关键字段展平成 `{叶路径: 值}`。**纯函数、fail-closed**。

    列表用 `.i` 下标（与 `audit_support.leaves` 同口径）：改第 2 题的题号与改整份题单都会各自
    落成具体叶子路径，于是「这条改动是不是只改了措辞」可以逐条判，而不是整份计划一刀切。

    ⚠️ **认不出的字段默认按实质绑**，⛔ 不静默忽略、也⛔ 不按字段名猜成叙述：

    * `research`（及 `research.criterion` 下的门槛/对照）：整棵子树**原样进表**；
    * 其它**不认识**的顶层字段：整块进 `__unknown_top_level.*`（任何改动都会换指纹）。
    """
    from .audit_support import leaves
    if not isinstance(plan, dict):
        return {}
    fields = plan_key_fields(plan)
    if "research" in plan:
        # 本层可能把研究判据写在 `research.criterion` 下（兼容写法）：整棵绑定，⛔ 不逐键筛。
        fields["research"] = _normalize(plan["research"])
    unknown = {key: plan[key] for key in sorted(plan) if key not in _KNOWN_PLAN_KEYS}
    if unknown:
        fields["__unknown_top_level"] = _normalize(unknown)
    return leaves(fields)


def _execution_side(path: str) -> bool:
    """这条叶子属于执行侧吗（实现 / 执行参数）。"""
    return path.split(".")[0] in EXECUTION_SIDE_FIELDS


def _narration_leaf(path: str) -> bool:
    """纯叙述叶子：只改解释、定位或证据引用，不改「验什么 · 怎么判 · 怎么跑」。

    ⚠️ 这是**显式白名单**（⛔ 不递归、⛔ 不按字段名猜、⛔ 不碰研究 / 未知字段）：

    * 精确路径 `criteria.source`（判据出处引用；机器读项仍绑）；
    * 叶子名恰好是 `locator`（行号修正）—— 但 `research.*` / `__unknown_top_level.*` 下**不**适用；
    * `criteria.*` 下的 `why` / `note` / `rationale` / `summary` / `implication`（纯解释），
      但 `criteria.gate.*` / `criteria.control.*`（比较条件）与 `k` / `n` / `direction` / `source`
      **永远**不进这里 ⇒ 比较条件一定进研究投影。

    白名单之外的路径一律按实质绑：未知顶层字段（`__unknown_top_level.*`）、`research.*`（整棵）、
    `hypothesis.text`、`implementation.*`、`input_files`（可能是真实执行输入）、题单、授权、预算、
    分支、假设编号都**不会**被当措辞删掉。
    """
    if _execution_side(path):
        return False
    parts = path.split(".")
    if parts[0] in ("research", "__unknown_top_level"):
        # fail-closed：研究语义与未知字段整块保留，⛔ 连 `.locator` 也不放过。
        return False
    if path in NARRATION_EXACT_PATHS:
        return True
    if parts[0] in NARRATION_PREFIXES:
        return True
    if parts[-1] in NARRATION_LEAF_NAMES:
        return True
    if parts[0] == "criteria" and len(parts) >= 2 and parts[1] not in ("gate", "control"):
        return parts[-1] in CRITERIA_TEXT_LEAVES
    return False


def plan_projection(plan: dict, *, scope: str = "research") -> dict:
    """研究 / 执行投影：`{'version', 'scope', 'leaves'}`。**纯函数**。

    * `scope="research"`：参与研究审计绑定的叶子 = 关键叶子去掉执行侧与纯叙述叶子。
      改动机 / 说明文字 / 证据引用换文件**不换**指纹；改授权、目标、假设、题单、判据机器读项、
      对照、分支、预算仍换 —— ⛔ 没有放宽任何安全入口。
    * `scope="execution"`：执行侧投影 = 执行参数 + 实现身份/动作/字节（含实现五项说明文字，
      因为它们描述「跑的是不是这份改动」）。⛔ 研究侧叶子不进执行投影。

    投影只决定「要不要重新审 / 复核」：⛔ 不判研究结论、⛔ 不发执行许可。
    """
    if scope not in ("research", "execution"):
        raise GovernanceError(f"scope 必须是 research / execution，实际 {scope!r}")
    leaves_all = plan_leaves(plan)
    if scope == "research":
        kept = {path: value for path, value in leaves_all.items()
                if not _execution_side(path) and not _narration_leaf(path)}
    else:
        kept = {path: value for path, value in leaves_all.items() if _execution_side(path)}
    return {"version": PROJECTION_VERSION, "scope": scope, "leaves": kept}


def plan_research_fingerprint(plan: dict) -> str:
    """**研究投影**指纹（审计绑定用：`gov_plans.key_fingerprint` / 报告绑定）。

    改叙述字段 / 纯说明文字 ⇒ 不变（上一轮审计仍然覆盖这一版）；
    改关键实质（目标 / 假设 / 对照 / 判据机器读项 / 题单 / 授权 / 预算 / 分支）⇒ 一定变。
    ⚠️ 执行侧（执行参数 / 实现）**不**在这里：它们由 `plan_execution_fingerprint()` 绑，
    并由 `_assert_implementation_current()` 在放行入口强制核对（⛔ 不是「移出指纹就放行」）。
    """
    return _digest(plan_projection(plan, scope="research"))


def plan_execution_fingerprint(plan: dict) -> str:
    """**执行投影**指纹：执行参数与实现身份/字节那一侧（实现/工程复核绑它）。"""
    return _digest(plan_projection(plan, scope="execution"))


def plan_substantive_fingerprint(plan: dict) -> str:
    """研究投影 + 执行投影合起来的**实质指纹**（报告侧判「来源是不是真变了」用它）。"""
    return _digest({"research": plan_projection(plan, scope="research"),
                    "execution": plan_projection(plan, scope="execution")})


def plan_fingerprint(plan: dict) -> str:
    """实质指纹（研究 + 执行，去掉纯叙述）：**任何**实质改动都会变。

    与旧口径的差别只有一处：**纯叙述叶子**（显式白名单）不再计入。
    要拿「审计绑定用」的那个更窄的研究指纹，用 `plan_research_fingerprint()`。
    """
    return plan_substantive_fingerprint(plan)


def projection_changes(before: dict, after: dict) -> dict:
    """两份计划之间的变化分类：`research` / `execution` / `narration`（含新增与删除叶子）。"""
    old_leaves, new_leaves = plan_leaves(before), plan_leaves(after)
    changed = sorted(path for path in set(old_leaves) | set(new_leaves)
                     if old_leaves.get(path) != new_leaves.get(path))
    execution = [path for path in changed if _execution_side(path)]
    narration = [path for path in changed if not _execution_side(path) and _narration_leaf(path)]
    research = [path for path in changed
                if not _execution_side(path) and not _narration_leaf(path)]
    return {"research": research, "execution": execution, "narration": narration,
            "all": changed}


#: 本层认识的计划顶层键（`is_governance_plan` 用它做 fail-closed：出现别的顶层键就不是本层计划，
#: 于是不会被投影当成「没变」，而是按字节核）。
_KNOWN_PLAN_KEYS = frozenset(KEY_FIELDS) | frozenset(WORDING_FIELDS) | {
    "execution_argv", "research",
}


def is_governance_plan(document) -> bool:
    """这份 JSON 是**本层可核的治理计划**吗。

    其它 shape（工作流自己的 plan.json、任意配置）一律按字节核 ⇒ fail-closed：
    ⛔ 不拿投影去判「没变」，否则形状不认识时会把实质改动误判成叙述。
    """
    if not isinstance(document, dict):
        return False
    if set(document) - _KNOWN_PLAN_KEYS:
        return False
    return (_text(document.get("id"))
            and isinstance(document.get("criteria"), dict)
            and isinstance(document.get("baseline"), dict)
            and isinstance(document.get("case_sets"), dict))


def _digest(value) -> str:
    return hashlib.sha256(canonical_json(value).encode("utf-8")).hexdigest()


def _validate_sources(errors: list[str], sources, label: str) -> None:
    """来源只要求 `path` 可追溯（真实文件由调用方核）；`locator` 可选、失配只作诊断。"""
    if sources is None:
        return
    if not isinstance(sources, list):
        errors.append(f"{label} 若给必须是数组（可为 []）")
        return
    for index, source in enumerate(sources):
        if not isinstance(source, dict) or not _text(source.get("path")):
            errors.append(f"{label}[{index}] 必须是 {{path, locator?}}（path 必填）")
        elif "locator" in source and not isinstance(source["locator"], str):
            errors.append(f"{label}[{index}].locator 若给必须是字符串（只作辅助）")


def validate_audit_report(report) -> list[str]:
    """核审计报告的**最小内容集**（2026-11-09 减负）。

    * `coverage` / `history_search` / `prepared_id` 可省略；`coverage` 给了才轻核
      （键属七类、`verdict` 三值、`note` 非空、`sources` 可空）—— ⛔ 不再要求恰好七项，
      ⛔ 不再要求 `ok` / `unknown` 各建一条同 category 的 issue；
    * `issue.sources` 可省略或 `[]`（写了每条给真实 `path`，`locator` 可选、失配不拒收）；
    * 三态一致性、`blocking` 的 `why_blocking`、`decision=minor_fix` 至少一条 issue 保留；
    * ⛔ 不再收 `minor_fix_paths`：逐字段小修授权已撤销（措辞用 `correct`，实质变化重新 prepare）。
    """
    errors: list[str] = []
    if not isinstance(report, dict):
        return ["report 必须是 dict"]
    if report.get("minor_fix_paths"):
        errors.append(
            "minor_fix_paths 已撤销（2026-11-09 减负）：普通说明文字/证据引用换文件用 correct 直接记，"
            "实质变化重新 prepare + 复审；报告里不要再写授权表")
    coverage = report.get("coverage")
    if coverage is not None:
        if not isinstance(coverage, dict):
            errors.append("report.coverage 若给必须是对象（可只写实际看过的项）")
            coverage = {}
        for key, item in coverage.items():
            if key not in AUDIT_CATEGORIES:
                errors.append(f"coverage 有未知审项：{key}（七类只是分类词，不是必填表）")
                continue
            if not isinstance(item, dict) or item.get("verdict") not in AUDIT_VERDICTS:
                errors.append(f"coverage.{key}.verdict 必须是 {'/'.join(AUDIT_VERDICTS)}")
                continue
            if not _text(item.get("note")):
                errors.append(f"coverage.{key}.note 必须非空（看到了什么）")
            _validate_sources(errors, item.get("sources"), f"coverage.{key}.sources")
    issues = report.get("issues")
    if not isinstance(issues, list):
        errors.append("report.issues 必须是数组（没有就给 []）")
        issues = []
    issue_ids: set[str] = set()
    for index, issue in enumerate(issues):
        if not isinstance(issue, dict):
            errors.append(f"issues[{index}] 必须是对象")
            continue
        issue_id = issue.get("id")
        if not _text(issue_id):
            errors.append(f"issues[{index}].id 必须非空")
        elif issue_id in issue_ids:
            errors.append(f"issues[{index}].id 重复：{issue_id}")
        else:
            issue_ids.add(issue_id)
        category = issue.get("category")
        if category is not None and category not in AUDIT_CATEGORIES:
            errors.append(f"issues[{index}].category 若给必须是七类之一（只作分类）")
        if not isinstance(issue.get("blocking"), bool):
            errors.append(f"issues[{index}].blocking 必须是布尔值")
        for key in ("problem", "consequence", "suggestion"):
            if not _text(issue.get(key)):
                errors.append(f"issues[{index}].{key} 必须非空")
        _validate_sources(errors, issue.get("sources"), f"issues[{index}].sources")
        if issue.get("blocking") is True and not _text(issue.get("why_blocking")):
            errors.append("重大阻断必须写 why_blocking（为什么跑完也判不了 / 结论必然说不清）")
    # coverage 判 unknown 时：同 category 的问题要写清会不会阻止解释（没有问题就不要求）。
    if isinstance(coverage, dict):
        for category, item in coverage.items():
            if not isinstance(item, dict) or item.get("verdict") != "unknown":
                continue
            for issue in issues:
                if isinstance(issue, dict) and issue.get("category") == category:
                    reason = "why_blocking" if issue.get("blocking") else "why_not_blocking"
                    if not _text(issue.get(reason)):
                        errors.append(f"coverage.{category} 判 unknown，对应问题必须写 {reason}")
    resolves = report.get("resolves", [])
    if not isinstance(resolves, list):
        errors.append("report.resolves 必须是数组")
    else:
        for index, item in enumerate(resolves):
            if not isinstance(item, dict) or not _text(item.get("report_id")) \
                    or not _text(item.get("issue_id")) or not _text(item.get("reason")):
                errors.append(f"resolves[{index}] 必须是 {{report_id, issue_id, reason, sources}}")
            elif not isinstance(item.get("sources"), list) or not item["sources"]:
                errors.append(f"resolves[{index}].sources 必须是非空数组")
    decision = report.get("decision")
    if decision is None:
        errors.append("报告必须给三态 decision（proceed/minor_fix/blocked）；"
                      "旧格式报告只用于复验历史，不再新收")
        return errors
    if decision not in ("proceed", "minor_fix", "blocked"):
        errors.append("decision 必须是 proceed/minor_fix/blocked")
    if not _text(report.get("decision_reason")):
        errors.append("decision_reason 必须非空（1–3 句关键研究理由）")
    focus = report.get("focus")
    if not isinstance(focus, dict) or set(focus) != set(FOCUS_KEYS) \
            or not all(_text(focus.get(key)) for key in FOCUS_KEYS):
        errors.append("focus 必须恰好三项非空审查重点：" + "/".join(FOCUS_KEYS))
    blocking = any(isinstance(x, dict) and x.get("blocking") is True for x in issues)
    if decision in ("proceed", "minor_fix") and blocking:
        errors.append("proceed/minor_fix 不允许 blocking issue")
    if decision == "blocked" and not blocking:
        errors.append("blocked 必须有 blocking issue")
    if decision == "minor_fix" and not issues:
        errors.append("minor_fix 必须至少一条 issue")
    return errors


# ---------------------------------------------------------------------------
# 治理层
# ---------------------------------------------------------------------------

_SCHEMA = (
    "CREATE TABLE IF NOT EXISTS gov_audit_corrections(\n"
    " id INTEGER PRIMARY KEY, report_id TEXT NOT NULL, old_fingerprint TEXT NOT NULL,\n"
    " new_fingerprint TEXT NOT NULL, detail_json TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_policy(\n"
    "  id INTEGER PRIMARY KEY, scope TEXT NOT NULL, target TEXT NOT NULL,\n"
    "  mode TEXT NOT NULL, actor TEXT NOT NULL, evidence_json TEXT NOT NULL,\n"
    "  independence TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_plans(\n"
    "  plan_id TEXT NOT NULL, version INTEGER NOT NULL, fingerprint TEXT NOT NULL,\n"
    "  key_fingerprint TEXT NOT NULL, plan_json TEXT NOT NULL, actor TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL, PRIMARY KEY(plan_id, version))",
    "CREATE TABLE IF NOT EXISTS gov_audits(\n"
    "  prepared_id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, plan_version INTEGER NOT NULL,\n"
    "  key_fingerprint TEXT NOT NULL, owner TEXT NOT NULL, note TEXT NOT NULL,\n"
    "  index_no INTEGER NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL,\n"
    "  UNIQUE(plan_id, key_fingerprint, index_no))",
    "CREATE TABLE IF NOT EXISTS gov_audit_reports(\n"
    "  report_id TEXT PRIMARY KEY, prepared_id TEXT NOT NULL,\n"
    "  plan_id TEXT NOT NULL, key_fingerprint TEXT NOT NULL,\n"
    "  report_json TEXT NOT NULL, independence TEXT NOT NULL,\n"
    "  evidence_json TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_audit_responses(\n"
    "  id INTEGER PRIMARY KEY, report_id TEXT NOT NULL, issue_id TEXT NOT NULL,\n"
    "  disposition TEXT NOT NULL, reason TEXT NOT NULL, sources_json TEXT NOT NULL,\n"
    "  actor TEXT NOT NULL, created_at REAL NOT NULL,\n"
    "  UNIQUE(report_id, issue_id))",
    "CREATE TABLE IF NOT EXISTS gov_waivers(\n"
    "  id INTEGER PRIMARY KEY, report_id TEXT NOT NULL, issue_id TEXT NOT NULL,\n"
    "  key_fingerprint TEXT NOT NULL, reason TEXT NOT NULL, evidence_json TEXT NOT NULL,\n"
    "  independence TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL,\n"
    "  UNIQUE(report_id, issue_id))",
    "CREATE TABLE IF NOT EXISTS gov_audit_extensions(\n"
    "  id INTEGER PRIMARY KEY, plan_id TEXT NOT NULL, key_fingerprint TEXT NOT NULL,\n"
    "  used_before INTEGER NOT NULL, limit_before INTEGER NOT NULL,\n"
    "  user_created_at REAL NOT NULL, independence TEXT NOT NULL,\n"
    "  evidence_json TEXT NOT NULL, reason TEXT NOT NULL, actor TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_audit_materials(\n"
    "  prepared_id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, plan_version INTEGER NOT NULL,\n"
    "  implementation_json TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_legacy_exemptions(\n"
    "  id INTEGER PRIMARY KEY, plan_id TEXT NOT NULL, key_fingerprint TEXT NOT NULL,\n"
    "  run_id TEXT NOT NULL, started_at REAL NOT NULL, basis TEXT NOT NULL,\n"
    "  evidence_json TEXT NOT NULL, reason TEXT NOT NULL, actor TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL, UNIQUE(plan_id, run_id))",
    "CREATE TABLE IF NOT EXISTS gov_engineering_fixes(\n"
    "  fix_id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, plan_version INTEGER NOT NULL,\n"
    "  prepared_id TEXT NOT NULL, research_fingerprint TEXT NOT NULL,\n"
    "  implementation_json TEXT NOT NULL, changed_paths_json TEXT NOT NULL,\n"
    "  tests_json TEXT NOT NULL, issue_id TEXT, basis TEXT NOT NULL,\n"
    "  reason TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_intents(\n"
    "  intent_id TEXT PRIMARY KEY, state TEXT NOT NULL, quote TEXT NOT NULL,\n"
    "  source_session TEXT NOT NULL, source_seq INTEGER NOT NULL,\n"
    "  actor TEXT NOT NULL, created_at REAL NOT NULL, updated_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_intent_events(\n"
    "  id INTEGER PRIMARY KEY, intent_id TEXT NOT NULL, kind TEXT NOT NULL,\n"
    "  detail_json TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_user_updates(\n"
    "  id INTEGER PRIMARY KEY, source_session TEXT NOT NULL, seq INTEGER NOT NULL,\n"
    "  quote TEXT NOT NULL, created_at REAL NOT NULL, UNIQUE(source_session, seq))",
    "CREATE TABLE IF NOT EXISTS gov_intent_assessments(\n"
    "  id INTEGER PRIMARY KEY, source_session TEXT NOT NULL, covers_seq INTEGER NOT NULL,\n"
    "  decision TEXT NOT NULL, quote TEXT NOT NULL, intent_id TEXT,\n"
    "  answer_seq INTEGER, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_intent_triggers(\n"
    "  trigger_id TEXT PRIMARY KEY, intent_id TEXT NOT NULL, kind TEXT NOT NULL,\n"
    "  detail TEXT NOT NULL, covered_by TEXT, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_intent_reports(\n"
    "  report_id TEXT PRIMARY KEY, intent_id TEXT NOT NULL, covers_json TEXT NOT NULL,\n"
    "  user_seq INTEGER NOT NULL, verdict TEXT NOT NULL, basis TEXT NOT NULL,\n"
    "  independence TEXT NOT NULL, evidence_json TEXT NOT NULL, actor TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)",
    "CREATE TABLE IF NOT EXISTS gov_lessons(\n"
    "  candidate_id TEXT NOT NULL, rev INTEGER NOT NULL, title TEXT NOT NULL,\n"
    "  method TEXT NOT NULL, method_hash TEXT NOT NULL, body_json TEXT NOT NULL,\n"
    "  actor TEXT NOT NULL, created_at REAL NOT NULL, PRIMARY KEY(candidate_id, rev))",
    "CREATE TABLE IF NOT EXISTS gov_lesson_confirmations(\n"
    "  id INTEGER PRIMARY KEY, candidate_id TEXT NOT NULL, rev INTEGER NOT NULL,\n"
    "  method_hash TEXT NOT NULL, option TEXT NOT NULL, quote TEXT NOT NULL,\n"
    "  source TEXT NOT NULL, source_session TEXT, source_seq INTEGER,\n"
    "  independence TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_roles(\n"
    "  id INTEGER PRIMARY KEY, role TEXT NOT NULL, path TEXT NOT NULL,\n"
    "  sha256 TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_delegations(\n"
    "  id INTEGER PRIMARY KEY, child_session TEXT NOT NULL, role TEXT NOT NULL,\n"
    "  rolepack_sha TEXT NOT NULL, prompt_sha TEXT NOT NULL, parent_session TEXT NOT NULL,\n"
    "  independence TEXT NOT NULL, evidence_json TEXT NOT NULL, actor TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_reads(\n"
    "  id INTEGER PRIMARY KEY, path TEXT NOT NULL, sha256 TEXT NOT NULL, role TEXT NOT NULL,\n"
    "  session TEXT NOT NULL, independence TEXT NOT NULL, evidence_json TEXT NOT NULL,\n"
    "  created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_docs(\n"
    "  id INTEGER PRIMARY KEY, doc_id TEXT NOT NULL, tier TEXT NOT NULL,\n"
    "  path TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL,\n"
    "  limit_bytes INTEGER, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS gov_doc_rolls(\n"
    "  id INTEGER PRIMARY KEY, doc_id TEXT NOT NULL, hot_sha_before TEXT NOT NULL,\n"
    "  hot_bytes_before INTEGER NOT NULL, cold_path TEXT NOT NULL, cold_sha TEXT NOT NULL,\n"
    "  index_path TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
)

_APPEND_ONLY_TABLES = (
    "gov_audit_corrections",
    "gov_audit_materials",
    "gov_plans",
    "gov_audit_reports",
    "gov_audit_responses",
    "gov_waivers",
    "gov_audit_extensions",
    "gov_legacy_exemptions",
    "gov_engineering_fixes",
    "gov_lesson_confirmations",
    "gov_roles",
    "gov_delegations",
    "gov_reads",
    "gov_docs",
    "gov_doc_rolls",
    "gov_user_updates",
    "gov_intent_assessments",
    "gov_intent_events",
)


class Governance:
    """治理登记簿。复用 `runtime.Store` 的事务与事件流。

    参数
    ----
    store : `kernel.autoresearch.runtime.store.Store` 实例（file-backed sqlite）。
    verifier : 可选。任何带 `verify(kind, payload) -> dict|None` 的对象。
        - 返回 dict 且 `verified is True` ⇒ 该条记录标 `verified`；
        - 返回 None / 抛异常 / 没有注入 verifier ⇒ 该条记录只能标 `declared`。
    policy : 可选 dict，覆盖默认政策（见 `DEFAULT_POLICY`）。
    experiment_id : 可选。给了就把事件挂在该实验号下（必须已存在于 store），
        不给则事件不挂实验（`exp_id=NULL`）。
    clock : 可选 `() -> float`。本层自己的时间来源（默认 `time.time`），用于登记时间戳与
        「宿主消息时间不得在未来」判定。⛔ 用户证据的时间永远取宿主返回的 `created_at`。

    **没有任何方法会自己造出一条 `verified`。** 独立性、授权、宿主读证据
    三者都只能由注入的 verifier 提供。
    """

    DEFAULT_POLICY = {
        # 审计默认必审（fail-closed）：删配置、什么都不写都还是 required。
        "audit_mode": "required",
        # 每个方案版本最多审几次。扩额需要用户在真实通道里裁决，本层不伪造。
        "max_audits": 2,
        # 要求审计者独立性由 verifier 核过（默认 False ⇒ declared 只作提示）。
        "require_verified_independence": False,
        # 关闭审计是否必须有 verifier 核过的用户证据（默认 True，且不可由 policy 关掉）。
        "policy_off_requires_verified_evidence": True,
        # 关闭审计的用户证据必须晚于该方案最后一次 prepare（防「先准备再偷偷关」）。
        "policy_off_after_prepare": True,
        # 没有专项意图时是否仍拦「未评估的用户原话」。
        "block_unassessed_without_intent": True,
    }

    #: 这几条不允许被 policy 关掉（否则等于关掉整层的安全阀）。
    LOCKED_POLICY = ("policy_off_requires_verified_evidence", "policy_off_after_prepare")

    def __init__(self, store, *, verifier=None, policy=None, experiment_id=None,
                 clock=None, workspace=None):
        if store is None or not hasattr(store, "transaction"):
            raise GovernanceError("Governance 需要一个 runtime.store.Store 实例")
        self.store = store
        self.verifier = verifier
        self.experiment_id = experiment_id
        #: 可选工作区根。给了才核 `implementation.files` 的**磁盘实际字节**
        #: （准备后文件被改 ⇒ 审计不再覆盖当前实现）；没给就只绑声明内容，不冒充已核字节。
        self.workspace = str(workspace) if workspace is not None else None
        #: 本层自己的时间来源。只用于「宿主时间不得在未来」这类判定与登记时间戳；
        #: **用户证据的时间永远取宿主返回的 created_at**，不取调用方自报、也不取这里。
        self.clock = clock or time.time
        merged = dict(self.DEFAULT_POLICY)
        if policy:
            if not isinstance(policy, dict):
                raise GovernanceError("policy 必须是 dict")
            for key, value in policy.items():
                if key in self.LOCKED_POLICY and value is not True:
                    raise GovernanceError(
                        f"policy.{key} 不能被关掉：它是本层的安全阀（关闭审计要真证据）"
                    )
                if key not in self.DEFAULT_POLICY:
                    raise GovernanceError(
                        f"policy.{key} 不是已知政策名；已知：{', '.join(sorted(self.DEFAULT_POLICY))}"
                    )
                merged[key] = value
        self.policy = merged
        with self.store.transaction() as conn:
            for statement in _SCHEMA:
                conn.execute(statement)
            for table in _APPEND_ONLY_TABLES:
                conn.execute(
                    f"CREATE TRIGGER IF NOT EXISTS {table}_no_update BEFORE UPDATE ON {table} "
                    f"BEGIN SELECT RAISE(ABORT, '{table} is append-only'); END"
                )
                conn.execute(
                    f"CREATE TRIGGER IF NOT EXISTS {table}_no_delete BEFORE DELETE ON {table} "
                    f"BEGIN SELECT RAISE(ABORT, '{table} is append-only'); END"
                )
            conn.execute(
                "CREATE TRIGGER IF NOT EXISTS gov_intents_no_delete BEFORE DELETE ON gov_intents "
                "BEGIN SELECT RAISE(ABORT, 'gov_intents rows are never deleted'); END"
            )

    # -- 内部 ---------------------------------------------------------------

    def _now(self) -> float:
        value = self.clock()
        if not _finite(value):
            raise GovernanceError("clock() 必须返回有限数值时间戳")
        return float(value)

    def _emit(self, conn, kind: str, actor: str, payload: dict) -> None:
        try:
            self.store.emit(conn, self.experiment_id, kind, actor, payload)
        except StoreError as exc:  # FK 失败等
            raise GovernanceError(
                f"事件落账失败（experiment_id={self.experiment_id!r}）：{exc}"
            ) from exc

    def _require_text(self, value, name: str) -> str:
        if not _text(value):
            raise GovernanceError(f"{name} 必须是非空字符串，实际 {value!r}")
        return value

    def _require_sha(self, value, name: str) -> str:
        if not isinstance(value, str) or not _SHA_RE.match(value):
            raise GovernanceError(f"{name} 必须是 64 位小写十六进制 sha256，实际 {value!r}")
        return value

    def _verify(self, kind: str, evidence) -> tuple[str, dict]:
        """调 verifier。**不捕获就升级**：拿不到 verified 就只能是 declared。"""
        if self.verifier is None or evidence is None:
            return INDEPENDENCE_DECLARED, {}
        try:
            result = self.verifier.verify(kind, evidence)
        except Exception:  # noqa: BLE001 - verifier 坏掉不等于核过
            return INDEPENDENCE_DECLARED, {"error": "verifier raised"}
        if isinstance(result, dict) and result.get("verified") is True:
            return INDEPENDENCE_VERIFIED, dict(result)
        return INDEPENDENCE_DECLARED, {"result": result}

    # -- 宿主证据：proof 由调用方给，expected 由本层构造 ---------------------

    def _proof(self, evidence, kind: str) -> dict:
        """只从调用方证据里取 `{session_id, seq}`。

        **不接受调用方自带 `expected` / `created_at` / `report`**：expected 必须由本层
        按动作参数构造，时间必须由宿主返回。给别的键一律拒 —— 否则「拿另一条真实用户
        命令（或另一份动作的 expected）去关这个动作」的路径就成立了。
        """
        if evidence is None:
            raise GovernanceError(
                f"{kind} 需要宿主证据 proof={{session_id, seq}}：没有证据就不能核真实用户/子会话"
            )
        if not isinstance(evidence, dict):
            raise GovernanceError(f"{kind} 的宿主证据必须是一个对象：{{session_id, seq}}")
        if set(evidence) == {"proof"}:
            inner = evidence["proof"]
        elif set(evidence) == set(PROOF_KEYS):
            inner = evidence
        else:
            extra = sorted(set(evidence) - set(PROOF_KEYS) - {"proof"})
            raise GovernanceError(
                f"{kind} 的宿主证据只能含 {list(PROOF_KEYS)}（或 {{'proof': {{…}}}}）；"
                f"⛔ 不接受调用方自带 expected/created_at/report 等字段"
                f"（多出：{extra or '嵌套 proof 之外的键'}）"
            )
        if not isinstance(inner, dict) or set(inner) != set(PROOF_KEYS):
            raise GovernanceError(f"{kind} 的 proof 必须恰好是 {list(PROOF_KEYS)}")
        session = inner["session_id"]
        seq = inner["seq"]
        if not _text(session) or any(ch.isspace() for ch in session) or len(session) > 200:
            raise GovernanceError("proof.session_id 必须是非空、无空白的会话标识")
        if not _non_negative_int(seq):
            raise GovernanceError("proof.seq 必须是 ≥0 的整数（宿主消息序号）")
        return {"session_id": session.strip(), "seq": seq}

    def _verify_user_command(self, kind: str, expected: dict, evidence) -> dict:
        """核「真实用户消息里恰好有 expected 这条命令」。

        `expected` 由调用方动作参数**在本层**构造，调用方只能给 proof。
        硬要求（缺一条都抛错，不降级成 declared）：
        * 宿主结果必须回传它核过的 `command`，且与 expected **逐键相等**（⛔ 不许省略）；
        * `created_at` 必须是可判定的宿主时间，且不得比本机时间快超过
          `USER_TIME_FUTURE_TOLERANCE` 秒（未来时间不可信）；
        * 回传的 `session_id` 去掉可选的 `session-` 前缀后必须等于 proof 的会话号；
        * 回传的 `seq` 必须精确等于 proof 的 seq。
        """
        proof = self._proof(evidence, kind)
        if self.verifier is None:
            raise GovernanceError(
                f"{kind} 需要注入宿主核验器（生产用 host_evidence.DSHost）："
                "没有核验器就不能核真实用户证据；本层不会把自述当授权"
            )
        payload = {"proof": proof, "expected": expected}
        try:
            result = self.verifier.verify(kind, payload)
        except Exception as exc:  # noqa: BLE001 - 核验器坏掉不等于核过
            raise GovernanceError(
                f"{kind} 的宿主核验失败：{type(exc).__name__}: {exc}"
            ) from exc
        if not isinstance(result, dict) or result.get("verified") is not True:
            raise GovernanceError(f"{kind} 需要宿主返回 verified=True；拿不到就不放行")
        command = result.get("command")
        if command is None:
            raise GovernanceError(
                f"{kind} 的宿主结果没有回传核过的 command：无法证明核的是这条命令 ⇒ 拒绝"
            )
        if command != expected:
            raise GovernanceError(
                f"{kind} 的宿主核验命令与本次动作构造的 expected 不一致："
                "另一条（别的动作 / 别的目标）的用户命令不能关这个动作"
            )
        created = result.get("created_at")
        if not _finite(created) or float(created) <= 0:
            raise GovernanceError(
                f"{kind} 的宿主结果没有可判定的 created_at：时序不可判 ⇒ 拒绝"
                "（时间只能来自宿主消息记录，不接受调用方自报）"
            )
        now = self._now()
        if float(created) > now + USER_TIME_FUTURE_TOLERANCE:
            raise GovernanceError(
                f"{kind} 的宿主消息时间在未来（{float(created):.0f} > 本机 {now:.0f} + "
                f"{USER_TIME_FUTURE_TOLERANCE:.0f}s）：不可信 ⇒ 拒绝"
            )
        session = result.get("session_id")
        if not _text(session):
            raise GovernanceError(
                f"{kind} 的宿主结果缺 session_id：无法确认核的是哪个会话的消息 ⇒ 拒绝"
            )
        if not _same_identity(session, proof["session_id"]):
            raise GovernanceError(
                f"{kind} 的宿主核过的会话与 proof 不一致：{session!r} != "
                f"{proof['session_id']!r} ⇒ 拒绝"
            )
        seq = result.get("seq")
        if not _non_negative_int(seq):
            raise GovernanceError(f"{kind} 的宿主结果缺合法的 seq：无法确认核的是哪条消息 ⇒ 拒绝")
        if seq != proof["seq"]:
            raise GovernanceError(
                f"{kind} 的宿主核过的 seq 与 proof 不一致：{seq!r} != {proof['seq']!r} ⇒ 拒绝"
            )
        if result.get("kind") not in (None, kind):
            raise GovernanceError(f"{kind} 的宿主结果 kind={result.get('kind')!r} 对应不上")
        return {
            "expected": expected,
            "proof": proof,
            "created_at": float(created),
            "session_id": session,
            "seq": seq,
            "rpc_id": result.get("rpc_id"),
            "command_sha256": result.get("command_sha256"),
            "source": result.get("source"),
        }

    def _verify_independence(self, prepared: dict, actor: str, document: dict,
                             evidence) -> tuple[str, dict]:
        """核审计者独立性：payload 绑定 owner / actor / prepared_id / 报告全文。

        没证据或核验器没核过 ⇒ `declared`（不冒充 verified）；核验成功但会话号/owner/
        材料标识与记录对不上 ⇒ 直接抛错（这是被篡改的绑定，不是「没核过」）。
        """
        if evidence is None:
            return INDEPENDENCE_DECLARED, {}
        if self.verifier is None:
            return INDEPENDENCE_DECLARED, {"reason": "no verifier injected"}
        try:
            proof = self._proof(evidence, "audit_independence")
        except GovernanceError as exc:
            return INDEPENDENCE_DECLARED, {"error": str(exc)}
        payload = {
            "proof": proof,
            "owner_session": prepared["owner"],
            "prepared_id": prepared["prepared_id"],
            "report": document,
        }
        try:
            result = self.verifier.verify("audit_independence", payload)
        except Exception as exc:  # noqa: BLE001 - 核验器坏掉不等于核过
            return INDEPENDENCE_DECLARED, {"error": f"{type(exc).__name__}: {exc}"}
        if not isinstance(result, dict) or result.get("verified") is not True:
            return INDEPENDENCE_DECLARED, {"result": result if isinstance(result, dict) else None}
        session = result.get("session_id")
        if not _text(session):
            raise GovernanceError(
                "宿主说核过了，但没有给出审计会话号：无法把独立性与报告署名人绑定，拒绝登记"
            )
        if not _same_identity(session, actor):
            raise GovernanceError(
                "宿主核过的审计会话与报告署名 actor 不一致 ⇒ 独立性不可信，拒绝登记"
            )
        if _same_identity(session, prepared["owner"]):
            raise GovernanceError("宿主核过的审计会话就是方案负责人自己 ⇒ 不独立，拒绝登记")
        owner = result.get("owner_session")
        if not _text(owner):
            raise GovernanceError("宿主结果缺 owner_session：无法绑定负责人，拒绝登记")
        if not _same_identity(owner, prepared["owner"]):
            raise GovernanceError("宿主核过的 owner 与 prepare 记录的负责人不一致，拒绝登记")
        echoed = result.get("prepared_id")
        if not _text(echoed):
            raise GovernanceError("宿主结果缺 prepared_id：无法绑定被审材料，拒绝登记")
        if echoed != prepared["prepared_id"]:
            raise GovernanceError("宿主核过的被审材料标识与这次 prepare 不一致，拒绝登记")
        verified = {
            "proof": proof,
            "owner_session": prepared["owner"],
            "prepared_id": prepared["prepared_id"],
            "document_sha256": _digest(document),
            "session_id": session,
            "seq": result.get("seq", proof["seq"]),
            "created_at": result.get("created_at"),
            "tool_call_id": result.get("tool_call_id"),
            "source": result.get("source"),
        }
        return INDEPENDENCE_VERIFIED, verified

    def _proof_reused(self, conn, table: str, proof: dict) -> bool:
        """同一条宿主消息（session_id, seq）不能用两次来关不同动作。

        旧库缺这张表 ⇒ 视为「没消费过」（只读兼容；真正写库的实例会先建表）。
        """
        if not self._table_exists(conn, table):
            return False
        for row in self._rows(conn, f"SELECT evidence_json FROM {table}"):
            try:
                payload = json.loads(row["evidence_json"] or "{}")
            except ValueError:
                continue
            stored = payload.get("proof") if isinstance(payload, dict) else None
            if isinstance(stored, dict) and stored.get("session_id") == proof["session_id"] \
                    and stored.get("seq") == proof["seq"]:
                return True
        return False

    @staticmethod
    def _user_created(evidence_json: str):
        """从已登记的宿主结果里取 created_at（宿主时间）。取不到返回 None。"""
        try:
            payload = json.loads(evidence_json or "{}")
        except ValueError:
            return None
        value = payload.get("created_at") if isinstance(payload, dict) else None
        return float(value) if _finite(value) else None

    def _row(self, conn, sql: str, params=()):
        row = conn.execute(sql, params).fetchone()
        return dict(row) if row else None

    def _rows(self, conn, sql: str, params=()):
        return [dict(row) for row in conn.execute(sql, params).fetchall()]

    @staticmethod
    def _table_exists(conn, name: str) -> bool:
        return conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)
        ).fetchone() is not None

    def _count(self, conn, table: str, plan_id: str) -> int:
        """数一个方案在某张登记表里的行数。**旧库缺表视为 0**（只读兼容）。"""
        if not self._table_exists(conn, table):
            return 0
        row = self._row(conn, f"SELECT COUNT(*) AS n FROM {table} WHERE plan_id=?", (plan_id,))
        return int(row["n"]) if row else 0

    # ------------------------------------------------------------------
    # 政策
    # ------------------------------------------------------------------

    def policy_command(self, *, scope: str, target: str, mode: str) -> dict:
        """用户在真实消息里必须原样发出的关闭命令（由本层构造，调用方不能挑）。"""
        return {"action": POLICY_COMMAND, "scope": scope, "target": target, "mode": mode}

    def set_policy(self, *, scope: str, target: str, mode: str, actor: str, evidence=None) -> dict:
        """写一条审计政策。**升级不设门槛，降级要真用户消息。**

        `mode="off"` 的三条硬要求：
        * 必须由注入的宿主核验器核过一条**真实用户消息**，且消息里的命令与
          `policy_command(scope, target, mode)` 逐键相等（调用方只能给 proof）；
        * 时序判定用宿主返回的 `created_at`，且必须**严格晚于**该方案最后一次
          `prepare_audit`（防「先准备、再偷偷关掉」）；缺时间不可判 ⇒ 拒；
        * 同一条用户消息不能重复用来关闭（`(session_id, seq)` 只能用一次）。
        """
        if scope not in ("global", "plan", "role"):
            raise GovernanceError(f"scope 必须是 global / plan / role，实际 {scope!r}")
        if mode not in ("required", "off"):
            raise GovernanceError(f"mode 必须是 required / off，实际 {mode!r}")
        self._require_text(target, "target")
        self._require_text(actor, "actor")
        expected = self.policy_command(scope=scope, target=target, mode=mode)
        independence = INDEPENDENCE_DECLARED
        verified: dict = {}
        if mode == "off":
            verified = self._verify_user_command("policy_off", expected, evidence)
            independence = INDEPENDENCE_VERIFIED
            created = verified["created_at"]
            with self.store.transaction() as conn:
                if scope == "plan":
                    last = self._row(
                        conn,
                        "SELECT MAX(created_at) AS t FROM gov_audits WHERE plan_id=?",
                        (target,),
                    )
                    if last and last.get("t") is not None and created <= float(last["t"]):
                        raise GovernanceError(
                            "关闭审计的用户消息早于该方案最后一次 prepare_audit ⇒ 拒绝"
                            "（先准备、再偷偷关掉的路径必须堵住）"
                        )
                if self._proof_reused(conn, "gov_policy", verified["proof"]):
                    raise GovernanceError("这条用户消息已经用于关闭过政策：同一条决定不能重复消费")
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_policy(scope,target,mode,actor,evidence_json,independence,created_at)"
                " VALUES(?,?,?,?,?,?,?)",
                (scope, target, mode, actor, canonical_json(verified or {}), independence, self._now()),
            )
            self._emit(conn, "governance_policy", actor,
                       {"scope": scope, "target": target, "mode": mode,
                        "independence": independence})
        return {"scope": scope, "target": target, "mode": mode,
                "independence": independence, "expected": expected}

    def audit_policy(self, plan_id: str | None = None) -> dict:
        """当前生效政策：plan 级 > global 级 > 默认 required。

        关闭记录只有在**晚于该方案最后一次 prepare** 时才对它生效（宿主返回的
        created_at 判；取不到时间的关闭记录一律不生效 ⇒ 回到 required）。这样即使
        历史库里有一条写在 prepare 之前的 off，也不会被拿来免审。
        """
        with self.store.transaction() as conn:
            rows = self._rows(conn, "SELECT * FROM gov_policy ORDER BY id")
            last_prep = None
            if plan_id:
                last = self._row(
                    conn,
                    "SELECT MAX(created_at) AS t FROM gov_audits WHERE plan_id=?",
                    (plan_id,),
                )
                last_prep = last.get("t") if last else None
        effective = {"mode": "required", "source": "default(fail-closed)",
                     "independence": None, "plan_checked": bool(plan_id),
                     "off_ignored": []}
        for row in rows:
            applies = (row["scope"] == "global" and row["target"] in ("*", "")) \
                or (plan_id is not None and row["scope"] == "plan" and row["target"] == plan_id)
            if not applies:
                continue
            if row["mode"] == "off":
                created = self._user_created(row["evidence_json"])
                if created is None:
                    effective["off_ignored"].append(
                        {"policy_id": row["id"], "reason": "没有宿主 created_at，关闭记录不生效"})
                    continue
                if last_prep is not None and created <= float(last_prep):
                    effective["off_ignored"].append(
                        {"policy_id": row["id"],
                         "reason": "关闭早于该方案最后一次 prepare，不生效"})
                    continue
            effective = {"mode": row["mode"], "source": f"{row['scope']}@{row['id']}",
                         "independence": row["independence"],
                         "plan_checked": bool(plan_id),
                         "off_ignored": effective["off_ignored"]}
        return effective

    # ------------------------------------------------------------------
    # 方案冻结
    # ------------------------------------------------------------------

    def freeze_plan(self, plan: dict, *, actor: str) -> dict:
        """校验并冻结一个方案版本。

        返回 `{plan_id, version, fingerprint, key_fingerprint, reaudit_required,
        execution_review_required, narration_only}`。

        * `reaudit_required=False` ⇒ **研究投影**没变（只有叙述 / 说明文字变了，或根本没变），
          上一轮审计仍然覆盖这一版 —— 这是「改一句动机不该让审计作废」那条教训；
        * `execution_review_required=True` ⇒ 执行侧（执行参数 / 实现身份与字节）变了：
          要的是实现/工程复核（`record_engineering_fix`）或重新 prepare，**不是**研究复审；
        * `narration_only=True` ⇒ 这次只动了纯叙述叶子：不重新审、也不重新供料。
        """
        self._require_text(actor, "actor")
        errors = validate_plan(plan)
        if errors:
            raise GovernanceError("方案校验不通过，不能冻结：" + "；".join(errors), errors)
        plan_id = plan["id"]
        key_fp = plan_research_fingerprint(plan)
        exec_fp = plan_execution_fingerprint(plan)
        fingerprint = _digest(plan)
        with self.store.transaction() as conn:
            last = self._row(
                conn,
                "SELECT version, key_fingerprint, plan_json FROM gov_plans WHERE plan_id=?"
                " ORDER BY version DESC LIMIT 1",
                (plan_id,),
            )
            version = (last["version"] + 1) if last else 1
            previous = json.loads(last["plan_json"]) if last else None
            changes = projection_changes(previous, plan) if previous is not None else {
                "research": [], "execution": [], "narration": [], "all": []}
            execution_review = bool(changes["execution"])
            research_changed = (True if last is None else last["key_fingerprint"] != key_fp)
            # `reaudit_required` 仍是「这一版要不要重新走 prepare + 复审」的保守口径：
            # 研究投影变了、或执行侧变了（要重新绑执行材料）都是 True；
            # **只有纯叙述变动**才是 False（`narration_only=True`）。
            reaudit = research_changed or execution_review
            narration_only = bool(changes["narration"]) and not research_changed \
                and not execution_review
            conn.execute(
                "INSERT INTO gov_plans(plan_id,version,fingerprint,key_fingerprint,plan_json,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?)",
                (plan_id, version, fingerprint, key_fp, canonical_json(plan), actor, self._now()),
            )
            self._emit(conn, "governance_plan_frozen", actor,
                       {"plan_id": plan_id, "version": version,
                        "key_fingerprint": key_fp, "execution_fingerprint": exec_fp,
                        "reaudit_required": reaudit,
                        "research_reaudit_required": research_changed,
                        "execution_review_required": execution_review,
                        "narration_only": narration_only})
        return {
            "plan_id": plan_id,
            "version": version,
            "fingerprint": fingerprint,
            "key_fingerprint": key_fp,
            "execution_fingerprint": exec_fp,
            "reaudit_required": reaudit,
            "research_reaudit_required": research_changed,
            "execution_review_required": execution_review,
            "narration_only": narration_only,
            "changed_paths": changes,
        }

    def latest_plan(self, plan_id: str) -> dict | None:
        with self.store.transaction() as conn:
            row = self._row(
                conn,
                "SELECT * FROM gov_plans WHERE plan_id=? ORDER BY version DESC LIMIT 1",
                (plan_id,),
            )
        if not row:
            return None
        row["plan"] = json.loads(row.pop("plan_json"))
        return row

    # ------------------------------------------------------------------
    # 独立方案审计
    # ------------------------------------------------------------------

    def prepare_audit(self, plan_id: str, *, actor: str, owner: str | None = None,
                      note: str = "") -> dict:
        """为当前方案版本准备一次独立审计。

        硬规则：
        * 政策 `off` ⇒ 拒绝准备（不存在「关了又偷偷审」的半状态）；
        * 每个方案（跨版本累计）默认最多 `max_audits` 次（默认 2 = 首审 + 一次增量复审），
          再要就用可信 `extend_audit()` 每次 +1；**每次扩额都要新的真实用户命令，不能自我扩额**；
        * `owner`（负责人）不能等于 `actor`（准备者）；
        * 返回的 `prepared_id` **绑定当前关键字段指纹**，报告必须带同一个；
        * 有 `workspace` 时还绑 `implementation.files` 的**磁盘实际字节**（`gov_audit_materials`）：
          准备后文件一变，旧准备 / 旧报告都不再覆盖当前实现。
        """
        self._require_text(actor, "actor")
        plan = self.latest_plan(plan_id)
        if plan is None:
            raise GovernanceError(f"方案 {plan_id!r} 还没有冻结过：先 freeze_plan()")
        materials = self._execution_materials(plan["plan"])
        policy = self.audit_policy(plan_id)
        if policy["mode"] == "off":
            raise GovernanceError(
                f"审计政策是 off（{policy['source']}）⇒ 不能准备审计；"
                "要恢复必须先写一条 required"
            )
        owner = owner or actor
        self._require_text(owner, "owner")
        # ⚠️ 这里**不**要求 owner != actor：准备审计通常就是负责人自己做的。
        # 独立性要求落在**审计者**身上（record_audit 时核 owner != auditor）。
        key_fp = plan["key_fingerprint"]
        with self.store.transaction() as conn:
            used = self._count(conn, "gov_audits", plan_id)
            extensions = self._count(conn, "gov_audit_extensions", plan_id)
            limit = int(self.policy["max_audits"]) + int(extensions)
            if used >= limit:
                raise GovernanceError(
                    f"这个方案累计已经审过 {used} 次，达到上限 {limit}"
                    f"（首审 + 增量复审 {int(self.policy['max_audits'])} 次，"
                    f"已扩额 {extensions} 次）；"
                    "扩额必须由可信 extend_audit() 用**新的**真实用户命令逐次加，"
                    "本层不提供自我扩额入口"
                )
            index_no = used + 1
            prepared_id = "PREP-" + _digest(
                [plan_id, plan["version"], key_fp, index_no, owner]
            )[:16]
            conn.execute(
                "INSERT INTO gov_audits(prepared_id,plan_id,plan_version,key_fingerprint,owner,note,index_no,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?)",
                (prepared_id, plan_id, plan["version"], key_fp, owner, note or "",
                 index_no, actor, self._now()),
            )
            conn.execute(
                "INSERT INTO gov_audit_materials(prepared_id,plan_id,plan_version,"
                "implementation_json,created_at) VALUES(?,?,?,?,?)",
                (prepared_id, plan_id, plan["version"], canonical_json(materials), self._now()),
            )
            self._emit(conn, "governance_audit_prepared", actor,
                       {"prepared_id": prepared_id, "plan_id": plan_id,
                        "version": plan["version"], "key_fingerprint": key_fp,
                        "execution_fingerprint": materials.get("execution_fingerprint"),
                        "index_no": index_no, "limit": limit})
        return {
            "prepared_id": prepared_id,
            "plan_id": plan_id,
            "plan_version": plan["version"],
            "key_fingerprint": key_fp,
            "execution_fingerprint": materials.get("execution_fingerprint"),
            "audit_index": index_no,
            "limit": limit,
            "remaining": limit - index_no,
        }

    # -- 实现文件字节与执行侧投影绑定（2026-11-09 / 2026-11-26）---------------

    def _implementation_snapshot(self, plan: dict):
        """有 workspace 时算 `implementation.files` 的磁盘实际字节；没有返回 None。"""
        workspace = getattr(self, "workspace", None)
        if workspace is None:
            return None
        from .audit_support import implementation_snapshot
        try:
            return implementation_snapshot(workspace, plan)
        except ValueError as exc:
            raise GovernanceError(f"实现文件不可核：{exc}") from exc

    def _execution_materials(self, plan: dict) -> dict:
        """准备时绑定的**执行侧材料**：执行/实现投影的逐叶表 + 实现文件磁盘字节。

        ⚠️ 旧行（本改造之前）只存了 `{相对路径: {sha256, bytes}}` 或 `None`；
        `_stored_execution_materials()` 会把它们归一成同一形状（旧行没有投影 ⇒ 仍只核字节）。
        """
        projection = plan_projection(plan, scope="execution")
        return {
            "projection_version": PROJECTION_VERSION,
            "execution_leaves": projection["leaves"],
            "execution_fingerprint": _digest(projection),
            "implementation_files": self._implementation_snapshot(plan),
        }

    def _implementation_materials(self, conn, prepared_id: str):
        """这次 prepare 绑定的材料原始行（旧库缺表 / 没绑过 ⇒ None）。"""
        if not self._table_exists(conn, "gov_audit_materials"):
            return None
        row = self._row(conn, "SELECT * FROM gov_audit_materials WHERE prepared_id=?",
                        (prepared_id,))
        if not row:
            return None
        try:
            return json.loads(row["implementation_json"])
        except ValueError:
            return None

    @staticmethod
    def _stored_execution_materials(stored):
        """把新/旧两种材料形状归一：`{execution_leaves|None, implementation_files|None}`。

        旧行（纯字节快照或 `null`）没有执行侧投影 ⇒ `execution_leaves=None`
        （只核字节，⛔ 不拿当前计划补造历史投影）。
        """
        if isinstance(stored, dict) and "execution_leaves" in stored:
            files = stored.get("implementation_files")
            return {"execution_leaves": stored.get("execution_leaves") or {},
                    "implementation_files": files if isinstance(files, dict) else None,
                    "projection_version": stored.get("projection_version")}
        if isinstance(stored, dict):
            return {"execution_leaves": None, "implementation_files": stored,
                    "projection_version": None}
        return {"execution_leaves": None, "implementation_files": None,
                "projection_version": None}

    def _assert_implementation_current(self, conn, prepared: dict,
                                       allow_implementation_paths=()) -> dict:
        """**执行侧当前性**：被审版本的执行投影 / 实现字节必须仍等于最新方案的实际状态。

        这是「改了代码就不能直接放行」的入口，专门堵住「执行参数与实现不在研究指纹里」这件事：

        * 基线 = 被审版本（`prepared["plan_version"]`）的执行侧投影与实现字节；
          基线优先用 prepare 时落下的材料，旧行没有投影时**从同一版本的 `plan_json` 现算**
          （不拿当前计划补造历史，也不因此漏检）；
        * 最新版本（`ORDER BY version DESC`）的执行侧投影或实现字节一变 ⇒ 失败，
          **除非**有已登记的工程修复回执（`record_engineering_fix`）精确覆盖当前状态；
        * `allow_implementation_paths` 只给 `correct` 的 `wording_only` 用（已逐字段核过前后原文
          的说明文字），⛔ 不接受任意路径、⛔ 不覆盖执行参数与动作身份。

        返回诊断字典；任何不匹配都抛 `GovernanceError`（调用方照旧 fail-closed）。
        """
        stored = self._stored_execution_materials(
            self._implementation_materials(conn, prepared["prepared_id"]))
        baseline_row = self._row(
            conn, "SELECT plan_json FROM gov_plans WHERE plan_id=? AND version=?",
            (prepared["plan_id"], prepared["plan_version"]))
        if baseline_row is None:
            raise GovernanceError("被审方案版本不存在 ⇒ 不能核对执行侧当前性")
        latest_row = self._row(
            conn, "SELECT plan_json, version FROM gov_plans WHERE plan_id=?"
            " ORDER BY version DESC LIMIT 1", (prepared["plan_id"],))
        if latest_row is None:
            raise GovernanceError("被审方案不存在 ⇒ 不能核对执行侧当前性")
        baseline_plan = json.loads(baseline_row["plan_json"])
        latest_plan = json.loads(latest_row["plan_json"])

        # 1) 实现文件字节（路径 + 磁盘实际内容）
        baseline_files = stored["implementation_files"]
        if baseline_files is None:
            baseline_files = self._implementation_snapshot(baseline_plan)
        if baseline_files is not None:
            current_files = self._implementation_snapshot(latest_plan)
            if current_files != baseline_files:
                covered = self._engineering_fix_covering(conn, prepared["plan_id"], latest_plan)
                if covered is None:
                    raise GovernanceError(
                        "实现文件路径或磁盘字节在准备后变过 ⇒ 旧审计不覆盖当前实现；"
                        "普通工程修复请用 record_engineering_fix 记一条带测试证据的回执，"
                        "否则重新 prepare + 复审（⛔ 不能当小修）")
                return {"checked": True, "engineering_fix_id": covered["fix_id"],
                        "execution_fingerprint": covered["execution_fingerprint"]}

        # 2) 执行侧投影（执行参数 / 实现身份 / 动作 / 说明文字）
        baseline_leaves = stored["execution_leaves"]
        if baseline_leaves is None:
            baseline_leaves = plan_projection(baseline_plan, scope="execution")["leaves"]
        current_leaves = plan_projection(latest_plan, scope="execution")["leaves"]
        allowed = {str(path) for path in allow_implementation_paths or ()}
        changed = sorted(path for path in set(baseline_leaves) | set(current_leaves)
                         if baseline_leaves.get(path) != current_leaves.get(path)
                         and path not in allowed)
        if changed:
            covered = self._engineering_fix_covering(conn, prepared["plan_id"], latest_plan)
            if covered is None:
                raise GovernanceError(
                    "执行参数或实现身份在准备后变过（" + "、".join(changed[:6])
                    + ("…" if len(changed) > 6 else "") + "）⇒ 旧审计不覆盖当前实现；"
                    "实现侧改动请用 record_engineering_fix 记一条回执，"
                    "执行参数 / 动作改成别的则重新 prepare + 复审")
            return {"checked": True, "engineering_fix_id": covered["fix_id"],
                    "changed_paths": changed,
                    "execution_fingerprint": covered["execution_fingerprint"]}
        return {"checked": True, "execution_fingerprint": None}

    # -- 普通工程修复回执（2026-11-26）：不新增研究复审、不占审计额度 ----------

    def _engineering_fix_covering(self, conn, plan_id: str, plan: dict):
        """有没有一条工程修复回执**覆盖当前实现状态**（⛔ 不覆盖执行参数 / 动作身份变化）。

        三个绑定缺一不可：① 研究投影与研究审计时一致；② 执行侧投影等于回执记录的那一份；
        ③ 实现文件磁盘字节等于回执记录的快照。缺一条返回 None（fail-closed）。
        """
        if not self._table_exists(conn, "gov_engineering_fixes"):
            return None
        current_research = plan_research_fingerprint(plan)
        current_execution = plan_execution_fingerprint(plan)
        current_bytes = self._implementation_snapshot(plan)
        rows = self._rows(
            conn,
            "SELECT * FROM gov_engineering_fixes WHERE plan_id=?"
            " ORDER BY created_at DESC, rowid DESC", (plan_id,))
        for row in rows:
            if row["research_fingerprint"] != current_research:
                continue
            try:
                stored = json.loads(row["implementation_json"])
            except ValueError:
                continue
            if not isinstance(stored, dict):
                continue
            if stored.get("execution_fingerprint") != current_execution:
                continue
            if stored.get("implementation_files") != current_bytes:
                continue
            return {"fix_id": row["fix_id"],
                    "execution_fingerprint": stored.get("execution_fingerprint")}
        return None

    def _declared_engineering_tests(self, tests, current_bytes) -> list:
        """把 `tests` 解析成**声明**（路径 / 文件哈希 / 命令 / 声明的被测源码哈希）。

        ⚠️ 这里只核「声明写得规不规整、指向的源码哈希是不是当前实现」；
        ⛔ 真实跑过的证明只能来自宿主（见 `_verify_engineering_evidence`）。
        """
        declared, seen = [], set()
        authors = {meta["sha256"] for meta in (current_bytes or {}).values()}
        root = Path(self.workspace).resolve()
        for index, item in enumerate(tests):
            if not isinstance(item, dict):
                raise GovernanceError(f"tests[{index}] 必须是对象 {{path}}")
            rel = item.get("path")
            if not _relative_path(rel):
                raise GovernanceError(
                    f"tests[{index}].path 必须是工作区内相对路径（不许绝对路径、不许含 '..'）")
            rel = rel.replace("\\", "/").strip()
            if rel in seen:
                raise GovernanceError(f"tests 里重复证据文件：{rel}")
            seen.add(rel)
            path = root / rel
            if path.resolve() != root and root not in path.resolve().parents:
                raise GovernanceError(f"tests[{index}] 证据文件不在工作区内：{rel}")
            if not path.is_file():
                raise GovernanceError(f"tests[{index}] 证据文件不存在：{rel}")
            raw = path.read_bytes()
            try:
                document = json.loads(raw.decode("utf-8-sig"))
            except (UnicodeDecodeError, ValueError) as exc:
                raise GovernanceError(
                    f"tests[{index}] 证据必须是 UTF-8 JSON 对象：{rel}（{exc}）") from exc
            if not isinstance(document, dict):
                raise GovernanceError(f"tests[{index}] 证据必须是 JSON 对象：{rel}")
            exit_code = document.get("exit_code")
            if not isinstance(exit_code, int) or isinstance(exit_code, bool) or exit_code != 0:
                raise GovernanceError(
                    f"tests[{index}] 的 exit_code 必须是整数 0（失败/未知的测试不能当证据）：{rel}")
            command = document.get("command")
            if not _text(command):
                raise GovernanceError(f"tests[{index}] 证据缺 command（跑了什么）：{rel}")
            source_sha = document.get("source_sha256")
            if not isinstance(source_sha, str) or not _SHA_RE.match(source_sha):
                raise GovernanceError(
                    f"tests[{index}] 证据缺 64 位 source_sha256（被测源码的哈希）：{rel}")
            if source_sha not in authors:
                raise GovernanceError(
                    f"tests[{index}] 证据针对的源码字节不是当前实现"
                    f"（source_sha256={source_sha[:12]}… 不在当前实现文件哈希里）：⛔ 拒绝")
            declared.append({"path": rel, "sha256": hashlib.sha256(raw).hexdigest(),
                             "exit_code": exit_code, "command": command,
                             "source_sha256": source_sha})
        return declared

    def _verify_engineering_evidence(self, plan_id: str, declared: list, evidence) -> dict:
        """工程修复证据必须由**注入的宿主核验器**核过；⛔ 自写 JSON 不算真实跑测。

        宿主 `verify("engineering_fix", {proof, plan_id, tests})` 必须回传它真实见过的
        **执行类** tool call：`command` 与声明相等、`exit_code == 0`、`source_sha256`
        等于声明的当前实现字节。缺一条就拒，⛔ 不降级成「自述通过」。
        """
        if evidence is None:
            raise GovernanceError(
                "工程修复回执必须有宿主核过的测试证据 proof={session_id, seq}："
                "自写 JSON（exit_code / command / source_sha256）不算真实跑测（⛔ 不接受自报）；"
                "没有可信证据就重新 prepare + 复审")
        if self.verifier is None:
            raise GovernanceError(
                "没有注入宿主核验器 ⇒ 工程修复回执 fail-closed 拒绝"
                "（⛔ 本层不把自报证据当真）；请改用 prepare_audit + record_audit 重新复审")
        proof = self._proof(evidence, "engineering_fix")
        payload = {"proof": proof, "plan_id": plan_id, "tests": declared}
        try:
            result = self.verifier.verify("engineering_fix", payload)
        except Exception as exc:  # noqa: BLE001 - 核验器坏掉不等于核过
            raise GovernanceError(
                f"工程修复的宿主核验失败：{type(exc).__name__}: {exc}") from exc
        if not isinstance(result, dict) or result.get("verified") is not True:
            raise GovernanceError("宿主没有核过这次工程修复的测试：不放行")
        session = result.get("session_id")
        if not _text(session) or not _same_identity(session, proof["session_id"]):
            raise GovernanceError("宿主核过的会话与 proof 不一致 ⇒ 拒绝")
        seq = result.get("seq")
        if not _non_negative_int(seq) or seq != proof["seq"]:
            raise GovernanceError("宿主核过的 seq 与 proof 不一致 ⇒ 拒绝")
        calls = result.get("tool_calls")
        if not isinstance(calls, list) or not calls:
            raise GovernanceError(
                "宿主没有回传核过的执行类 tool call（命令 / 退出码 / 源码哈希）⇒ 拒绝")
        missing = []
        matched = []
        for item in declared:
            hit = None
            for call in calls:
                if not isinstance(call, dict) or call.get("ok") is not True:
                    continue
                if str(call.get("tool") or "") not in ENGINEERING_TEST_TOOLS:
                    continue
                if str(call.get("command") or "") != item["command"]:
                    continue
                if call.get("exit_code") != 0:
                    continue
                if str(call.get("source_sha256") or "") != item["source_sha256"]:
                    continue
                hit = call
                break
            if hit is None:
                missing.append(item["path"])
            else:
                matched.append({"tool": hit.get("tool"), "command": hit.get("command"),
                                "exit_code": hit.get("exit_code"),
                                "source_sha256": hit.get("source_sha256"),
                                "tool_call_id": hit.get("tool_call_id"),
                                "seq": hit.get("seq")})
        if missing:
            raise GovernanceError(
                "宿主证据里没有这些测试的真实成功执行记录（同命令 / 退出码 0 / 当前源码哈希）："
                + "、".join(missing[:5]) + " ⇒ ⛔ 拒绝（自写文件不能代替跑过的测试）")
        return {"proof": proof, "session_id": session, "seq": seq,
                "created_at": result.get("created_at"),
                "source": result.get("source"), "tool_calls": matched}

    def record_engineering_fix(self, plan_id: str, *, actor: str, reason: str,
                               tests: list, issue_id: str | None = None,
                               evidence=None) -> dict:
        """登记一条**普通工程修复**回执（⛔ 不是独立研究复审，也⛔ 不是执行许可）。

        只覆盖**实现侧**：实现文件字节、实现文件身份、实现说明文字。
        ⛔ 动执行参数（`execution` / `execution_argv`）或动作身份（`tool_actions[i]` 的
        id / tool / argv / cwd / env）一律拒 —— 那要重新 prepare + 复审。

        硬要求（缺一条就拒）：

        * 方案已冻结，且**已有一份研究审计报告**（工程回执不能替代研究首审）；
        * 研究投影（问题 / 假设 / 依据 / 判据 / 题单 / 授权 / 预算 / 分支）与被审版本**完全一致**；
        * 变了的核心字段必须全在实现侧，且没有动作身份变化；
        * `tests` 非空，每条指向工作区内真实证据文件；文件里的 `exit_code` / `command` /
          `source_sha256` 只是**声明**，⛔ 不拿它当跑测证明；
        * **必须**给宿主核过的 `evidence={session_id, seq}`：宿主 `verify("engineering_fix", …)`
          要回传它真实见过的执行类 tool call（同 `command`、`exit_code == 0`、`source_sha256`
          等于当前实现字节）。没有注入核验器 ⇒ 直接拒 —— ⛔ 自写 JSON 不算真实跑测；
        * 必须配 `workspace`（没有 workspace 就核不了字节，⛔ 不接受自述）。

        边界写清：`research_review_added=False`、`research_audit_consumed=False`、
        `permission_granted=False` —— ⛔ 这条回执不代表可执行，也不判断结果正确。
        """
        self._require_text(plan_id, "plan_id")
        self._require_text(actor, "actor")
        self._require_text(reason, "reason")
        if not isinstance(tests, list) or not tests:
            raise GovernanceError("工程修复必须给 tests 证据（至少一条本地证据文件）")
        if getattr(self, "workspace", None) is None:
            raise GovernanceError(
                "工程修复必须配 workspace：没有 workspace 就核不了实现字节（⛔ 不接受自述）")
        plan = self.latest_plan(plan_id)
        if plan is None:
            raise GovernanceError(f"方案 {plan_id!r} 还没有冻结过：先 freeze_plan()")
        current_plan = plan["plan"]
        current_bytes = self._implementation_snapshot(current_plan)
        if not current_bytes:
            raise GovernanceError(
                "当前方案没有可核的实现文件（implementation.files）⇒ 工程修复没有字节可绑")
        declared = self._declared_engineering_tests(tests, current_bytes)
        host_evidence = self._verify_engineering_evidence(plan_id, declared, evidence)
        with self.store.transaction() as conn:
            report_row = self._row(
                conn,
                "SELECT * FROM gov_audit_reports WHERE plan_id=?"
                " ORDER BY created_at DESC, rowid DESC LIMIT 1", (plan_id,))
            if report_row is None:
                raise GovernanceError(
                    "这个方案还没有研究审计报告：工程修复不能替代研究审阅"
                    "（先 prepare_audit + record_audit）")
            prepared = self._row(conn, "SELECT * FROM gov_audits WHERE prepared_id=?",
                                 (report_row["prepared_id"],))
            baseline_row = None
            if prepared is not None:
                baseline_row = self._row(
                    conn, "SELECT * FROM gov_plans WHERE plan_id=? AND version=?",
                    (plan_id, prepared["plan_version"]))
            if baseline_row is None:
                raise GovernanceError("找不到被审版本 ⇒ 先重新 prepare + 复审")
            baseline_plan = json.loads(baseline_row["plan_json"])
            changes = projection_changes(baseline_plan, current_plan)
            if changes["research"]:
                raise GovernanceError(
                    "研究投影也变过（" + "、".join(changes["research"][:6])
                    + ("…" if len(changes["research"]) > 6 else "")
                    + "）⇒ 工程修复不能替代研究复审，请重新 prepare + 复审")
            forbidden = []
            for path in changes["execution"]:
                root = path.split(".")[0]
                if root in ("execution", "execution_argv"):
                    forbidden.append(path)
                elif root == "implementation" and "tool_actions" in path \
                        and path.rsplit(".", 1)[-1] in ACTION_IDENTITY_LEAVES:
                    forbidden.append(path)
            if forbidden:
                raise GovernanceError(
                    "执行参数 / 动作身份变了（" + "、".join(forbidden[:6])
                    + ("…" if len(forbidden) > 6 else "")
                    + "）⇒ 工程修复不能吞掉这些改动，请重新 prepare + 复审")
            # 纯代码字节改动**不在**计划叶子里，但同样是实现变化：两次字节快照不等就算真实改动。
            stored = self._stored_execution_materials(
                self._implementation_materials(conn, prepared["prepared_id"])) \
                if prepared is not None else {"implementation_files": None}
            baseline_bytes = stored["implementation_files"]
            if baseline_bytes is None:
                baseline_bytes = self._implementation_snapshot(baseline_plan)
            if not changes["execution"] and baseline_bytes == current_bytes:
                raise GovernanceError(
                    "实现侧没有任何变化：工程修复回执只用于记录**真实**实现改动"
                    "（⛔ 不重复登记空回执）")
            previous_fix = self._engineering_fix_covering(conn, plan_id, current_plan)
            if previous_fix is not None:
                raise GovernanceError(
                    f"当前实现状态已经由 {previous_fix['fix_id']} 覆盖过："
                    "同一次工程修复不重复登记")
        research_fp = plan_research_fingerprint(current_plan)
        execution_fp = plan_execution_fingerprint(current_plan)
        materials = {"execution_fingerprint": execution_fp,
                     "execution_leaves": plan_projection(current_plan, scope="execution")["leaves"],
                     "implementation_files": current_bytes}
        basis = "audited_issue" if _text(issue_id) else "autonomous"
        fix_id = "FIX-" + _digest([plan_id, plan["version"], research_fp, execution_fp,
                                  declared, host_evidence, basis])[:12]
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_engineering_fixes(fix_id,plan_id,plan_version,prepared_id,"
                "research_fingerprint,implementation_json,changed_paths_json,tests_json,"
                "issue_id,basis,reason,actor,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (fix_id, plan_id, plan["version"], report_row["prepared_id"], research_fp,
                 canonical_json(materials), canonical_json(changes["execution"]),
                 canonical_json({"tests": declared, "host": host_evidence}),
                 issue_id if _text(issue_id) else None, basis,
                 reason, actor, self._now()),
            )
            self._emit(conn, "governance_engineering_fix", actor,
                       {"fix_id": fix_id, "plan_id": plan_id,
                        "changed_paths": len(changes["execution"]),
                        "research_unchanged": True, "basis": basis})
        return {
            "fix_id": fix_id,
            "plan_id": plan_id,
            "plan_version": plan["version"],
            "basis": basis,
            "changed_paths": changes["execution"],
            "research_unchanged": True,
            "research_review_added": False,
            "research_audit_consumed": False,
            "permission_granted": False,
            "note": "只表示这次工程修复已按回执留证并重新冻结实现，不新增研究复审、不占审计额度；"
                    "⛔ 不等于可执行，也不判断结果正确",
        }

    def engineering_state(self, plan_id: str) -> dict:
        """只读：这个方案的工程修复回执、当前实现是否已被覆盖、研究投影是否仍一致。"""
        self._require_text(plan_id, "plan_id")
        plan = self.latest_plan(plan_id)
        base = {"plan_id": plan_id, "exists": plan is not None, "fixes": [],
                "current_covered": None, "research_fingerprint": None,
                "execution_fingerprint": None, "problems": []}
        if plan is None:
            base["problems"].append("方案不存在")
            return base
        current_plan = plan["plan"]
        base["research_fingerprint"] = plan_research_fingerprint(current_plan)
        base["execution_fingerprint"] = plan_execution_fingerprint(current_plan)
        with self.store.transaction() as conn:
            rows = self._rows(
                conn, "SELECT * FROM gov_engineering_fixes WHERE plan_id=?"
                " ORDER BY created_at, rowid", (plan_id,))
            covered = self._engineering_fix_covering(conn, plan_id, current_plan)
            report_row = self._row(
                conn, "SELECT * FROM gov_audit_reports WHERE plan_id=?"
                " ORDER BY created_at DESC, rowid DESC LIMIT 1", (plan_id,))
        base["fixes"] = [{"fix_id": row["fix_id"], "plan_version": row["plan_version"],
                          "basis": row["basis"], "issue_id": row["issue_id"],
                          "changed_paths": json.loads(row["changed_paths_json"]),
                          "tests": json.loads(row["tests_json"])} for row in rows]
        base["current_covered"] = None if covered is None else covered["fix_id"]
        if report_row is None:
            base["problems"].append("还没有研究审计报告：工程回执不能替代研究审阅")
        elif plan_research_fingerprint(current_plan) != report_row["key_fingerprint"]:
            base["problems"].append(
                "研究投影与最近一份审计报告不一致 ⇒ 需要重新 prepare + 复审（不是工程修复）")
        return base

    def record_audit(self, prepared_id: str, report: dict, *, actor: str, evidence=None,
                     _host_document: dict | None = None) -> dict:
        """登记一份独立审计报告（2026-11-09 减负后的最小集）。

        * 报告必须给三态 `decision` / `decision_reason` / `focus`（三项）+ `issues`；
          `coverage` 可选：⛔ 不再要求七项逐项填表、`ok` 项举证、`unknown` 建 issue；
        * `issue.sources` 可省略或 `[]`；`locator` 可选、失配只作诊断；
        * ⛔ 不再收 `minor_fix_paths`（逐字段小修授权已撤销，措辞走 `correct`）；
        * 报告可以不手抄 `prepared_id`（由参数绑定），写了就必须一致；
        * 版本绑定：必须绑当前 `key_fingerprint`；有 workspace 时还核
          `implementation.files` 的**磁盘实际字节**（准备后文件变过 ⇒ 拒）。

        `evidence` 只能给 `{session_id, seq}`；独立性 payload 由本层构造（owner / actor /
        prepared_id / 报告全文；`record_audit_file` 用六键短声明）。宿主没核过 ⇒
        `declared`；核过但会话号与 actor 对不上 ⇒ 直接拒。
        """
        self._require_text(actor, "actor")
        if not isinstance(report, dict):
            raise GovernanceError("report 必须是 dict")
        if report.get("prepared_id") and report["prepared_id"] != prepared_id:
            raise GovernanceError("report.prepared_id 与参数不一致")
        errors = validate_audit_report(report)
        if errors:
            raise GovernanceError("审计报告不合规，拒绝登记：" + "；".join(errors), errors)
        issues = report["issues"]
        resolves = report.get("resolves", [])

        # 第一段只读：先把「谁在审、绑哪一版、要关哪些旧问题」核清，再去做宿主核验
        #（宿主包里有文件 IO / 子进程，不能握着写事务）。
        with self.store.transaction() as conn:
            prepared = self._row(
                conn, "SELECT * FROM gov_audits WHERE prepared_id=?", (prepared_id,)
            )
            if prepared is None:
                raise GovernanceError(f"没有这个 prepared_id：{prepared_id!r}")
            if _same_identity(prepared["owner"], actor):
                raise GovernanceError(
                    "审计者不能是方案负责人（owner）：独立审计必须是另一个会话"
                )
            existing = self._row(
                conn, "SELECT report_id FROM gov_audit_reports WHERE prepared_id=?",
                (prepared_id,),
            )
            if existing:
                raise GovernanceError(
                    f"这次 prepare 已经登记过报告（{existing['report_id']}）；一次准备只收一份报告"
                )
            latest = self._row(
                conn,
                "SELECT version, key_fingerprint FROM gov_plans WHERE plan_id=?"
                " ORDER BY version DESC LIMIT 1",
                (prepared["plan_id"],),
            )
            if latest is None or latest["key_fingerprint"] != prepared["key_fingerprint"]:
                raise GovernanceError(
                    "方案关键字段在这一轮审计期间变过 ⇒ 这份报告不能绑定当前版本；"
                    "请对新版本重新 prepare + 复审"
                )
            self._assert_implementation_current(conn, prepared)
            for resolved in resolves:
                previous = self._row(conn, "SELECT * FROM gov_audit_reports WHERE report_id=? AND plan_id=?", (resolved["report_id"], prepared["plan_id"]))
                if not previous or not any(x.get("id") == resolved["issue_id"] for x in json.loads(previous["report_json"]).get("issues", [])):
                    raise GovernanceError("resolves 必须指向同计划的既有问题")

        # 第二段：宿主核验独立性。payload 由本层构造（owner / actor / prepared_id / 报告全文）。
        document = report if _host_document is None else _host_document
        independence, verified = self._verify_independence(prepared, actor, document, evidence)

        # 第三段重新开写事务：期间若冒出第二份报告、版本变了或实现字节变了，仍然拒。
        with self.store.transaction() as conn:
            existing = self._row(
                conn, "SELECT report_id FROM gov_audit_reports WHERE prepared_id=?",
                (prepared_id,),
            )
            if existing:
                raise GovernanceError(
                    f"这次 prepare 已经登记过报告（{existing['report_id']}）；一次准备只收一份报告"
                )
            latest = self._row(
                conn,
                "SELECT version, key_fingerprint FROM gov_plans WHERE plan_id=?"
                " ORDER BY version DESC LIMIT 1",
                (prepared["plan_id"],),
            )
            if latest is None or latest["key_fingerprint"] != prepared["key_fingerprint"]:
                raise GovernanceError(
                    "方案关键字段在这一轮审计期间变过 ⇒ 这份报告不能绑定当前版本；"
                    "请对新版本重新 prepare + 复审"
                )
            self._assert_implementation_current(conn, prepared)
            report_id = "AUD-" + _digest([prepared_id, report])[:12]
            conn.execute(
                "INSERT INTO gov_audit_reports(report_id,prepared_id,plan_id,key_fingerprint,"
                "report_json,independence,evidence_json,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?)",
                (report_id, prepared_id, prepared["plan_id"], prepared["key_fingerprint"],
                 canonical_json(report), independence, canonical_json(verified), actor, self._now()),
            )
            self._emit(conn, "governance_audit_recorded", actor,
                       {"report_id": report_id, "prepared_id": prepared_id,
                        "plan_id": prepared["plan_id"], "independence": independence,
                        "issues": len(issues)})
        return {
            "report_id": report_id,
            "plan_id": prepared["plan_id"],
            "key_fingerprint": prepared["key_fingerprint"],
            "independence": independence,
            "blocking_open": [issue["id"] for issue in issues
                              if isinstance(issue, dict) and issue.get("blocking") is True],
        }

    def correct_audit(self, report_id: str, corrections: list, *, actor: str) -> dict:
        """主会话对**非阻断**问题的自查小修记录（不增加审计次数）。

        * 自动小修（定位修正 / 证据引用换文件 / 普通说明文字）直接记，`sources` 可 `[]`；
        * 绑定字段的**说明文字**用 `wording_only: [{path, before, after, why}]` 逐字段申报；
          `before` 必须是**被审版本**原文、`after` 必须是**当前**原文；
        * ⛔ 不再有 `minor_fix_paths` / `paths` 授权表；机器读项 / 题单 / 执行参数 /
          实现文件字节 / 装置身份 / 研究问题变了 ⇒ 拒，重新 prepare + 复审；
        * 工具只核字段位置与前后原文，⛔ 判不了语义：`what` / `self_check` 是负责人的自查背书。
        * 可选 `user_update_wording_only: [{workflow_prepared_id, source_session, seq, quote, why}]`：
          逐条声明「准备之后新增的这条用户原话不改变授权边界 / 运行身份 / 比较条件」。
          只核**结构**（身份 / 准备绑定 / 逐字原文 / 只许 prepare 之后新增），⛔ 判不了语义；
          结论只写进 `governance_audit_corrected` 事件里的**规范化绑定 + 版本标记**，
          ⛔ 不把这条声明塞进 `gov_audit_corrections.detail_json` 让别人凭旧 raw 字段放行。
        """
        from .audit_support import auto_minor, changes, leaves, minor_path, wording_capable
        self._require_text(actor, "actor")
        if not isinstance(corrections, list) or not corrections:
            raise GovernanceError("corrections 必须是非空数组")
        with self.store.transaction() as conn:
            row = self._row(conn, "SELECT * FROM gov_audit_reports WHERE report_id=?", (report_id,))
            if not row:
                raise GovernanceError("报告不存在")
            report = json.loads(row["report_json"])
            if report.get("decision") not in ("proceed", "minor_fix"):
                raise GovernanceError(
                    "只有非阻断报告（proceed/minor_fix）可使用 correct；阻断须 resolves 或用户 waive")
            prepared = self._row(conn, "SELECT * FROM gov_audits WHERE prepared_id=?",
                                 (row["prepared_id"],))
            if prepared is None:
                raise GovernanceError("这份报告缺被审材料记录")
            if not _same_identity(actor, prepared["owner"]):
                raise GovernanceError("小修必须由方案负责人登记")
            before = self._row(conn, "SELECT * FROM gov_plans WHERE plan_id=? AND version=?",
                               (row["plan_id"], prepared["plan_version"]))
            after = self._row(conn, "SELECT * FROM gov_plans WHERE plan_id=? ORDER BY version DESC LIMIT 1",
                              (row["plan_id"],))
            if before is None or after is None:
                raise GovernanceError("找不到被审版本或当前版本，无法核对小修")
            old_plan, new_plan = json.loads(before["plan_json"]), json.loads(after["plan_json"])
            old_leaves, new_leaves = leaves(old_plan), leaves(new_plan)
            changed = changes(old_plan, new_plan)
            issues = {x["id"]: x for x in report.get("issues", [])}
            claims: dict[str, dict] = {}
            wf_bindings: list[dict] = []
            wf_seen: set[tuple[str, int]] = set()
            wf_by_index: dict[int, list[dict]] = {}
            for index, item in enumerate(corrections):
                if not isinstance(item, dict):
                    raise GovernanceError(
                        "每条小修必须是对象 {issue_id?, what, self_check, sources?, wording_only?}")
                raw_claims = item.get("wording_only") or []
                if not isinstance(raw_claims, list):
                    raise GovernanceError("wording_only 须为逐字段列表")
                for raw in raw_claims:
                    if not isinstance(raw, dict):
                        raise GovernanceError("wording_only 的每条须为 {path, before, after, why}")
                    path = raw.get("path")
                    if not isinstance(path, str) or not path.strip():
                        raise GovernanceError("wording_only.path 须为非空字符串")
                    path = path.strip()
                    if path in claims:
                        raise GovernanceError("同一字段重复声明 wording_only：" + path)
                    if not wording_capable(path):
                        raise GovernanceError(
                            "这个字段不在 wording_only 白名单（机器读参数/题单/判据/argv/"
                            "实现文件字节/装置身份/假设编号都不行）：" + path)
                    if path not in changed:
                        raise GovernanceError("wording_only 声明的字段在本次改动里没有变化：" + path)
                    before_text, after_text = raw.get("before"), raw.get("after")
                    if not isinstance(before_text, str) or not before_text.strip() \
                            or not isinstance(after_text, str) or not after_text.strip():
                        raise GovernanceError("wording_only 须逐字段给前后原文 before/after：" + path)
                    if old_leaves.get(path) != before_text:
                        raise GovernanceError("wording_only 的 before 不是被审版本的原文：" + path)
                    if new_leaves.get(path) != after_text:
                        raise GovernanceError("wording_only 的 after 与当前方案原文不符：" + path)
                    if not _text(raw.get("why")):
                        raise GovernanceError("wording_only.why 必须非空（为什么只是措辞）")
                    claims[path] = dict(path=path, before=before_text, after=after_text,
                                        why=raw["why"])
                raw_updates = item.get("user_update_wording_only")
                if raw_updates is None:
                    raw_updates = []          # 键省略 / 显式 null = 没有声明
                if not isinstance(raw_updates, list):
                    # ⛔ 不吃 `or []`：显式 false / 0 / '' / {} 是「给错了」，不是「没给」。
                    raise GovernanceError(
                        "user_update_wording_only 若给必须是数组（可为 []）；实际 "
                        + type(raw_updates).__name__)
                updates = []
                for raw in raw_updates:
                    binding = self._user_update_wording_only(
                        conn, raw, actor=actor, audited=prepared, report_id=report_id,
                        seen=wf_seen)
                    wf_bindings.append(binding)
                    updates.append(binding)
                if updates:
                    wf_by_index[index] = updates
            # 准备时绑定过实现字节 / 执行侧投影的：磁盘或执行参数一变就不许记小修
            #（真实实现变更要 `record_engineering_fix` 或重新复审）。⛔ 只有已逐字段核过前后
            # 原文的 `wording_only` 说明文字可以放行。
            self._assert_implementation_current(conn, prepared,
                                                allow_implementation_paths=claims.keys())
            key_changed = [path for path in changed
                           if path.split(".")[0] in KEY_FIELDS
                           or path.split(".")[0] in ("execution_argv", "implementation",
                                                     "authorization", "execution")]
            rejected = [path for path in key_changed if not minor_path(path, claims)]
            if rejected:
                raise GovernanceError(
                    "核心字段已变或不是允许的小修改动（问题/比较/解释/执行参数/题单/实现链路），"
                    "不能记成小修：" + ",".join(rejected[:6])
                    + ("…" if len(rejected) > 6 else "")
                    + "。要么改回去，要么重新 prepare + 复审")
            items, seen = [], set()
            for index, item in enumerate(corrections):
                issue_id = item.get("issue_id")
                if issue_id is not None:
                    issue = issues.get(issue_id)
                    if issue is None:
                        raise GovernanceError("小修记录指向不存在的问题：" + str(issue_id))
                    if issue_id in seen:
                        raise GovernanceError("同一批重复记录同一条小修")
                    seen.add(issue_id)
                    if issue.get("blocking"):
                        raise GovernanceError("阻断问题不能用小修关闭：须复审 resolves 或用户 waive")
                if not _text(item.get("what")):
                    raise GovernanceError("小修必须写 what（改了什么）")
                if not _text(item.get("self_check")):
                    raise GovernanceError("小修必须写 self_check（怎么确认只是措辞 / 定位）")
                sources = item.get("sources") or []
                if not isinstance(sources, list):
                    raise GovernanceError("correction.sources 若给必须是数组（可为 []）")
                for source in sources:
                    if not isinstance(source, dict) or not _text(source.get("path")):
                        raise GovernanceError("correction.sources 每条必须是 {path, locator?}")
                entry = dict(
                    issue_id=issue_id, what=item["what"], self_check=item["self_check"],
                    sources=sources,
                    wording_only=[claims[x["path"]] for x in (item.get("wording_only") or [])])
                if wf_by_index.get(index):
                    entry["user_update_wording_only"] = wf_by_index[index]
                items.append(entry)
            # ⚠️ 落盘的是**已校验的规范化条目**（`items`），⛔ 不再原样保存调用方输入：
            #    历史行里可能带着任意附加字段，读取方不得凭它们放行。
            detail = canonical_json(items)
            cursor = conn.execute(
                "INSERT INTO gov_audit_corrections(report_id,old_fingerprint,new_fingerprint,"
                "detail_json,actor,created_at) VALUES(?,?,?,?,?,?)",
                (report_id, row["key_fingerprint"], after["key_fingerprint"], detail,
                 actor, self._now()))
            event_payload = {"report_id": report_id, "changed_paths": changed,
                             "wording_only": sorted(claims)}
            if wf_bindings:
                # 版本标记与规范化绑定由本层现算，⛔ 不接受调用方覆盖；带上修正行 ID 与
                # 该行 detail 的 sha256，让「事件 ↔ 修正行 ↔ 准备 ↔ 原话」四者可对账。
                event_payload["user_update_wording_only"] = {
                    "version": USER_UPDATE_WORDING_ONLY_VERSION,
                    "report_id": report_id,
                    "plan_id": prepared["plan_id"],
                    "corrections_row_id": cursor.lastrowid,
                    "detail_sha256": hashlib.sha256(detail.encode("utf-8")).hexdigest(),
                    "items": [dict(binding) for binding in wf_bindings],
                }
            self._emit(conn, "governance_audit_corrected", actor, event_payload)
        return {"report_id": report_id, "key_fingerprint": after["key_fingerprint"],
                "reaudit_required": False, "changed_paths": changed,
                "auto_minor": sorted(path for path in changed if auto_minor(path)),
                "wording_only": sorted(claims),
                "user_update_wording_only": [
                    {"workflow_prepared_id": item["prepared_id"], "seq": item["seq"]}
                    for item in wf_bindings]}

    def _user_update_wording_only(self, conn, raw, *, actor, audited, report_id, seen):
        """核一条「准备后新增用户原话」的负责人自查声明（`correct_audit` 的可选块）。

        只核**结构**，⛔ 判不了语义：

        * 逐字段严格 = `USER_UPDATE_WORDING_ONLY_FIELDS`，多一键或少一键都拒
          （否则未知字段会成为隐形凭据）；
        * `workflow_prepared_id` 必须指向**真实**的 `wf_preparations` 行，且 `plan_id` 与这份
          审计报告一致（跨计划不许借用别人的准备）；
        * `source_session` 与那条 wf 准备的 `owner_session` 同一（只做 `session-` 前缀规范化），
          `actor` 同时等于 wf 负责人与 `gov_audits.owner` —— ⛔ 不把 `main` 这类角色串当真实会话；
        * `seq` 必须是该会话**已登记**的真实原话（`gov_user_updates`），`quote` 与登记原文
          **逐字相同**；
        * 只准 `prepare` **之后新增**的原话：快照里已有的 seq 一律拒（原话身份不能被事后
          改写 / 补签），且 `seq` 必须大于快照里的原话高水位（⛔ 不许预先声明不存在 /
          还没到的 seq）。这样「这条准备之后才出现」是机制判定，不靠人说。

        ⚠️ 这是负责人的**语义自查背书**：机器只证明「这条原话 · 这个身份 · 这个准备」，
        ⛔ 不能证明「把撤权 / 改比较条件谎报成纯措辞」会被识别出来。
        """
        if not isinstance(raw, dict):
            raise GovernanceError("user_update_wording_only 的每条须为对象")
        extra = sorted(set(raw) - set(USER_UPDATE_WORDING_ONLY_FIELDS))
        if extra:
            raise GovernanceError(
                "user_update_wording_only 含不允许的字段：" + ",".join(extra))
        missing = [name for name in USER_UPDATE_WORDING_ONLY_FIELDS if name not in raw]
        if missing:
            raise GovernanceError(
                "user_update_wording_only 缺字段：" + ",".join(missing))
        prepared_id = raw["workflow_prepared_id"]
        source_session = raw["source_session"]
        seq = raw["seq"]
        quote = raw["quote"]
        why = raw["why"]
        self._require_text(prepared_id, "user_update_wording_only.workflow_prepared_id")
        self._require_text(source_session, "user_update_wording_only.source_session")
        if not isinstance(seq, int) or isinstance(seq, bool) or seq <= 0:
            raise GovernanceError("user_update_wording_only.seq 必须是正整数（不是 bool）")
        if not isinstance(quote, str) or not quote.strip():
            raise GovernanceError("user_update_wording_only.quote 必须是被登记原话的逐字原文")
        self._require_text(why, "user_update_wording_only.why")
        if (prepared_id, seq) in seen:
            raise GovernanceError(
                f"同一批重复声明同一条原话：{prepared_id} seq={seq}")
        seen.add((prepared_id, seq))
        if not self._table_exists(conn, "wf_preparations"):
            raise GovernanceError(
                "这条库没有 wf_preparations：原话自查必须绑定真实的 prepare 记录")
        wf_prep = self._row(
            conn, "SELECT * FROM wf_preparations WHERE prepared_id=?", (prepared_id,))
        if wf_prep is None:
            raise GovernanceError(
                f"user_update_wording_only.workflow_prepared_id 指向的准备不存在：{prepared_id}")
        if wf_prep["plan_id"] != audited["plan_id"]:
            raise GovernanceError(
                f"准备 {prepared_id} 属于计划 {wf_prep['plan_id']!r}，与这份报告的计划 "
                f"{audited['plan_id']!r} 不一致：不许跨计划绑定")
        owner_session = wf_prep["owner_session"]
        if not _same_identity(source_session, owner_session):
            raise GovernanceError(
                f"user_update_wording_only.source_session {source_session!r} 与准备记录的负责人 "
                f"{owner_session!r} 不是同一个会话")
        if not _same_identity(actor, owner_session):
            raise GovernanceError(
                "原话自查必须由该准备的负责人会话登记：actor 与 wf 负责人不一致"
                "（⛔ 不用 'main' / 'local-cli' 这类角色串冒充真实会话）")
        if not _same_identity(actor, audited["owner"]):
            raise GovernanceError("原话自查的 actor 也必须是这次审计登记的负责人")
        try:
            snapshot = json.loads(wf_prep["snapshot_json"])
        except (TypeError, ValueError):
            raise GovernanceError("准备记录损坏（snapshot 读不出）⇒ 不能核原话自查") from None
        frozen = snapshot.get("user_updates") if isinstance(snapshot, dict) else None
        if not isinstance(frozen, dict):
            raise GovernanceError("准备记录缺用户原话快照 ⇒ 不能核原话自查")
        if str(seq) in frozen:
            raise GovernanceError(
                f"seq={seq} 在 prepare 快照里已存在：快照内的原话身份不能被事后改写 / 补签，"
                "要改只能重新 prepare")
        high = 0
        for key in frozen:
            try:
                high = max(high, int(key))
            except (TypeError, ValueError):
                raise GovernanceError("准备记录的用户原话快照键不是 seq ⇒ 不可判") from None
        if seq <= high:
            raise GovernanceError(
                f"只允许声明 prepare 之后新增的用户原话：seq={seq} 不大于快照原话高水位 {high}")
        update = self._row(
            conn, "SELECT quote FROM gov_user_updates WHERE source_session=? AND seq=?",
            (owner_session, seq))
        if update is None:
            raise GovernanceError(
                f"seq={seq} 不是 {owner_session!r} 已登记的用户原话：⛔ 不许预先声明未来或不存在的 seq")
        if quote != update["quote"]:
            raise GovernanceError(
                f"user_update_wording_only.quote 与 seq={seq} 的登记原文不逐字相同")
        return {
            "prepared_id": prepared_id,
            "plan_id": wf_prep["plan_id"],
            "report_id": report_id,
            "owner_session": owner_session,
            "source_session": source_session,
            "seq": seq,
            "quote_sha256": hashlib.sha256(quote.encode("utf-8")).hexdigest(),
            "quote_chars": len(quote),
            "why": why,
        }

    def record_audit_file(self, prepared_id: str, path: str, declaration: dict, *,
                          actor: str, evidence=None) -> dict:
        """从报告文件登记审计：核「短声明（六键）↔ 报告文件字节 SHA256」后登记。

        * 六键短声明 = `prepared_id` / `decision` / `decision_reason` / `report_file` /
          `report_sha256` / `issues[{id,blocking}]`；多一键或少一键都拒；
        * 短声明由 `audit_declaration()` / `governance audit-declaration` **程序生成**，
          审计者原样发出（⛔ 不手写、不改 sha）；
        * `declaration.report_sha256` 必须等于报告文件的**原始字节** SHA256（换文件即拒）；
        * 宿主核验的文档是这条短声明（审计者真实回传的就是它）；payload 里仍带
          owner / actor / prepared_id，`record_audit` 负责核会话与署名人一致。
        """
        from .audit_support import load_bound_report
        if not isinstance(declaration, dict):
            raise GovernanceError("短声明必须是对象（六键：prepared_id/decision/decision_reason/"
                                  "report_file/report_sha256/issues）")
        if declaration.get("prepared_id") != prepared_id:
            raise GovernanceError("短声明的 prepared_id 与 --prepared-id 不一致")
        try:
            report = load_bound_report(path, declaration, prepared_id)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise GovernanceError(f"报告文件与短声明不一致，拒绝登记：{exc}") from exc
        return self.record_audit(prepared_id, report, actor=actor, evidence=evidence,
                                 _host_document=declaration)

    def audit_declaration(self, plan_id: str, report_path: str, *,
                          prepared_id: str | None = None) -> dict:
        """生成六键短声明（只读：不写记录、不占额度、不冒充审计者）。

        字段全是机械值：`prepared_id` 取真实 prepare（优先用参数 / 报告里写的），
        `decision` / `decision_reason` / `issues` 抄报告文件，`report_file` /
        `report_sha256` 由文件路径与**原始字节**算出。审计者确认报告文件是最终版后，
        把打印出的 JSON 原样作为**唯一一条**消息发出（宿主仍核可见正文与声明一致）。
        """
        self._require_text(plan_id, "plan_id")
        path = Path(report_path)
        try:
            raw = path.read_bytes()
            report = json.loads(raw.decode("utf-8-sig"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise GovernanceError(f"读不了报告文件：{exc}") from exc
        errors = validate_audit_report(report)
        if errors:
            raise GovernanceError("审计报告不合规，不能生成短声明：" + "；".join(errors), errors)
        wanted = prepared_id or report.get("prepared_id")
        with self.store.transaction() as conn:
            if wanted:
                prepared = self._row(conn, "SELECT * FROM gov_audits WHERE prepared_id=?",
                                     (wanted,))
            else:
                prepared = self._row(
                    conn, "SELECT * FROM gov_audits WHERE plan_id=?"
                          " ORDER BY index_no DESC LIMIT 1", (plan_id,))
            if prepared is None:
                raise GovernanceError(
                    f"方案 {plan_id!r} 还没有可用的 prepare：先 audit-prepare（或给了错的 --prepared-id）")
            if prepared["plan_id"] != plan_id:
                raise GovernanceError("prepared_id 不属于这个方案")
            latest = self._row(
                conn, "SELECT key_fingerprint FROM gov_plans WHERE plan_id=?"
                      " ORDER BY version DESC LIMIT 1", (plan_id,))
            if latest is None or latest["key_fingerprint"] != prepared["key_fingerprint"]:
                raise GovernanceError(
                    "方案关键字段在 prepare 后变过 ⇒ 先重新 prepare + 复审")
            self._assert_implementation_current(conn, prepared)
        result = {
            "prepared_id": prepared["prepared_id"],
            "decision": report["decision"],
            "decision_reason": report["decision_reason"],
            "report_file": str(path.resolve()),
            "report_sha256": hashlib.sha256(raw).hexdigest(),
            "issues": [{"id": item["id"], "blocking": item["blocking"]}
                       for item in report["issues"]],
        }
        if set(result) != set(DECLARATION_KEYS):
            raise GovernanceError("短声明键集不对：" + ",".join(DECLARATION_KEYS))
        return result

    def waive_command(self, report_id: str, issue_id: str) -> dict:
        """豁免动作的用户命令（由本层按报告与当前关键指纹现算）。"""
        self._require_text(report_id, "report_id")
        self._require_text(issue_id, "issue_id")
        with self.store.transaction() as conn:
            report = self._row(conn, "SELECT * FROM gov_audit_reports WHERE report_id=?",
                               (report_id,))
            if report is None:
                raise GovernanceError(f"没有这份审计报告：{report_id!r}")
            issues = {x.get("id") for x in json.loads(report["report_json"]).get("issues", [])
                      if isinstance(x, dict)}
            if issue_id not in issues:
                raise GovernanceError(f"issue_id={issue_id!r} 不在这份报告的 issues 里")
            plan = self._row(
                conn, "SELECT version, key_fingerprint FROM gov_plans WHERE plan_id=?"
                      " ORDER BY version DESC LIMIT 1", (report["plan_id"],))
            if plan is None or plan["key_fingerprint"] != report["key_fingerprint"]:
                raise GovernanceError(
                    "方案关键字段已经变过 ⇒ 这份报告的阻断与豁免都不覆盖当前版本；先复审"
                )
        return {"action": WAIVE_COMMAND, "plan_id": report["plan_id"],
                "report_id": report_id, "issue_id": issue_id,
                "key_fingerprint": report["key_fingerprint"]}

    def waive(self, report_id: str, issue_id: str, *, reason: str, evidence, actor: str) -> dict:
        """人工豁免一条审计意见。**必须有宿主核过的真实用户命令。**

        三条硬要求：① 命令由本层按 `{action, plan_id, report_id, issue_id,
        key_fingerprint}` 构造，调用方只能给 proof；② 用户消息时间（宿主 created_at）
        必须不早于这份报告 —— 人不可能在报告存在之前就看过它；③ 命令绑当前关键指纹，
        方案实质一变，豁免自动失效。
        """
        self._require_text(actor, "actor")
        self._require_text(reason, "reason")
        expected = self.waive_command(report_id, issue_id)
        verified = self._verify_user_command("waiver", expected, evidence)
        with self.store.transaction() as conn:
            report = self._row(
                conn, "SELECT * FROM gov_audit_reports WHERE report_id=?", (report_id,)
            )
            if report is None:
                raise GovernanceError(f"没有这份审计报告：{report_id!r}")
            if verified["created_at"] < float(report["created_at"]):
                raise GovernanceError(
                    "豁免的用户消息早于这份审计报告 ⇒ 那时这份报告还不存在；不能用来关它"
                )
            existing = self._row(
                conn, "SELECT id FROM gov_waivers WHERE report_id=? AND issue_id=?",
                (report_id, issue_id),
            )
            if existing:
                raise GovernanceError("这条意见已经豁免过")
            if self._proof_reused(conn, "gov_waivers", verified["proof"]):
                raise GovernanceError("这条用户消息已经用于豁免过：同一条决定不能重复消费")
            conn.execute(
                "INSERT INTO gov_waivers(report_id,issue_id,key_fingerprint,reason,evidence_json,"
                "independence,actor,created_at) VALUES(?,?,?,?,?,?,?,?)",
                (report_id, issue_id, report["key_fingerprint"], reason,
                 canonical_json(verified), INDEPENDENCE_VERIFIED, actor, self._now()),
            )
            self._emit(conn, "governance_waiver", actor,
                       {"report_id": report_id, "issue_id": issue_id,
                        "key_fingerprint": report["key_fingerprint"]})
        return {"report_id": report_id, "issue_id": issue_id,
                "independence": INDEPENDENCE_VERIFIED,
                "key_fingerprint": report["key_fingerprint"],
                "expected": expected}

    # ------------------------------------------------------------------
    # 审计额度：可信 extend（每次 +1，不设自我扩额的入口）
    # ------------------------------------------------------------------

    def audit_budget(self, plan_id: str) -> dict:
        """只读：这个方案（跨版本累计）用了多少、当前上限多少、是否可扩。

        `limit = max_audits + extensions`；扩额次数本身**没有固定上限**（K12 只要求
        每次都要可信用户 extend），所以这里不报 `max_extensions`。
        """
        self._require_text(plan_id, "plan_id")
        with self.store.transaction() as conn:
            used = self._count(conn, "gov_audits", plan_id)
            extensions = self._count(conn, "gov_audit_extensions", plan_id)
        limit = int(self.policy["max_audits"]) + int(extensions)
        return {"plan_id": plan_id, "used": int(used), "limit": int(limit),
                "extensions": int(extensions),
                "remaining": max(int(limit) - int(used), 0),
                "exhausted": int(used) >= int(limit),
                "can_extend": int(used) >= int(limit)}

    def extend_command(self, plan_id: str) -> dict:
        """扩额动作的用户命令（由本层按当前额度现算，含 used/limit 防重放）。"""
        plan = self.latest_plan(plan_id)
        if plan is None:
            raise GovernanceError(f"方案 {plan_id!r} 还没有冻结过")
        budget = self.audit_budget(plan_id)
        if budget["used"] < budget["limit"]:
            raise GovernanceError(
                f"审计额度还没用满（{budget['used']}/{budget['limit']}）：不能预先加额度"
            )
        return {"action": EXTEND_COMMAND, "plan_id": plan_id,
                "used": budget["used"], "limit": budget["limit"],
                "key_fingerprint": plan["key_fingerprint"]}

    def extend_audit(self, plan_id: str, *, evidence, actor: str, reason: str = "") -> dict:
        """可信用户扩额：只在额度用满后 +1。**每次都要一条新的真实用户命令。**

        用户命令由 `extend_command()` 现算（含 `used` / `limit` / 当前关键指纹）：
        旧指令在额度变化后对不上 ⇒ 不能拿一次批准反复扩。缺宿主时间、命令不等、
        核验器缺失、同一条消息重复消费一律拒；**没有任何参数能绕过用户命令加额度**。
        扩额次数本身不设固定上限：用户每次明确授权一条新命令就能再加一次。
        """
        self._require_text(actor, "actor")
        expected = self.extend_command(plan_id)
        verified = self._verify_user_command("audit_extend", expected, evidence)
        with self.store.transaction() as conn:
            used = self._count(conn, "gov_audits", plan_id)
            extensions = self._count(conn, "gov_audit_extensions", plan_id)
            limit = int(self.policy["max_audits"]) + int(extensions)
            if int(used) != expected["used"] or int(limit) != expected["limit"]:
                raise GovernanceError(
                    "额度在核验期间变了 ⇒ 这条用户命令不能用于当前状态，请重新确认"
                )
            last = self._row(conn, "SELECT MAX(created_at) AS t FROM gov_audits WHERE plan_id=?",
                             (plan_id,))
            if last and last.get("t") is not None \
                    and verified["created_at"] < float(last["t"]):
                raise GovernanceError(
                    "扩额的用户消息早于最后一轮审计 ⇒ 那时人还没看到审计结果；不能用来扩额"
                )
            if self._proof_reused(conn, "gov_audit_extensions", verified["proof"]):
                raise GovernanceError("这条用户消息已经用于扩额过：同一条决定不能重复消费")
            plan = self._row(
                conn, "SELECT key_fingerprint FROM gov_plans WHERE plan_id=?"
                      " ORDER BY version DESC LIMIT 1", (plan_id,))
            conn.execute(
                "INSERT INTO gov_audit_extensions(plan_id,key_fingerprint,used_before,"
                "limit_before,user_created_at,independence,evidence_json,reason,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?)",
                (plan_id, (plan or {}).get("key_fingerprint", ""), int(used), int(limit),
                 verified["created_at"], INDEPENDENCE_VERIFIED, canonical_json(verified),
                 reason or "", actor, self._now()),
            )
            self._emit(conn, "governance_audit_extended", actor,
                       {"plan_id": plan_id, "extensions": int(extensions) + 1,
                        "limit": int(limit) + 1, "used": int(used)})
        budget = self.audit_budget(plan_id)
        return {"plan_id": plan_id, "expected": expected,
                "independence": INDEPENDENCE_VERIFIED, **budget}

    # ------------------------------------------------------------------
    # K11 历史轮次：只认真实过去的启动记录；不追溯 ≠ 审过
    # ------------------------------------------------------------------

    def _workflow_runs(self, plan_id: str) -> list[dict]:
        """读同一个库里 workflow 的真实启动记录（K11 的历史启动来源）。

        表不存在（没接过执行主链）⇒ 返回空 ⇒ 调用方走「显式未实现」，不猜。
        """
        with self.store.transaction() as conn:
            if not self._table_exists(conn, "wf_runs"):
                return []
            try:
                rows = self._rows(
                    conn, "SELECT * FROM wf_runs WHERE plan_id=? ORDER BY started_at",
                    (plan_id,))
            except sqlite3.OperationalError:
                return []
        return rows

    def _first_governance_time(self, conn, plan_id: str):
        """本层第一次看到这个方案的时间（冻结或第一次准备审计）。"""
        plan = conn.execute(
            "SELECT MIN(created_at) AS t FROM gov_plans WHERE plan_id=?", (plan_id,)
        ).fetchone()
        audit = conn.execute(
            "SELECT MIN(created_at) AS t FROM gov_audits WHERE plan_id=?", (plan_id,)
        ).fetchone()
        values = [row["t"] for row in (plan, audit) if row is not None and row["t"] is not None]
        return min(values) if values else None

    def legacy_state(self, plan_id: str) -> dict:
        """只读：这个方案现在算不算**真实历史轮次**。

        `legacy_exempt=True` 只表示「规则生效前已起跑，不追溯新审计要求」；
        `audited` 恒为 False，`label` 逐字写「未审计，不等于审过」。
        """
        plan = self.latest_plan(plan_id)
        base = {"plan_id": plan_id, "legacy_exempt": False, "audited": False,
                "available": False, "runs": [], "exempted_runs": [],
                "reason": None, "label": "未审计", "unimplemented": False,
                "key_fingerprint": None}
        if plan is None:
            base["reason"] = "方案不存在"
            return base
        base["key_fingerprint"] = plan["key_fingerprint"]
        runs = self._workflow_runs(plan_id)
        base["runs"] = [{"run_id": run.get("run_id"), "started_at": run.get("started_at")}
                        for run in runs]
        if not runs:
            base["reason"] = LEGACY_UNIMPLEMENTED
            base["unimplemented"] = True
            return base
        valid = [run for run in runs if _finite(run.get("started_at"))]
        if not valid:
            base["reason"] = LEGACY_UNIMPLEMENTED + "（启动记录没有可判定的 started_at）"
            base["unimplemented"] = True
            return base
        with self.store.transaction() as conn:
            first = self._first_governance_time(conn, plan_id)
            if self._table_exists(conn, "gov_legacy_exemptions"):
                exemptions = [row for row in self._rows(
                    conn, "SELECT * FROM gov_legacy_exemptions WHERE plan_id=?", (plan_id,))
                    if row["key_fingerprint"] == plan["key_fingerprint"]]
            else:
                exemptions = []
        gated = [run for run in valid
                 if first is not None and float(run["started_at"]) >= float(first)]
        if gated:
            base["gated_runs"] = [{"run_id": run["run_id"], "started_at": run["started_at"]}
                                  for run in gated]
            base["reason"] = (
                "有启动记录晚于本层第一次看到该方案 ⇒ 那是受治理的新轮次，不能豁免；新轮走当前审计"
            )
            return base
        covered = {row["run_id"] for row in exemptions}
        base["available"] = True
        uncovered = [run["run_id"] for run in valid if run["run_id"] not in covered]
        if uncovered:
            base["uncovered_runs"] = uncovered
            base["reason"] = (f"真实历史启动记录还没有登记豁免：{uncovered} ⇒ 先 legacy_exempt"
                              "（只豁免历史要求，不算审过）")
            return base
        base.update(legacy_exempt=True, audited=False, label=LEGACY_LABEL,
                    exempted_runs=sorted(covered), reason=None)
        return base

    def legacy_exempt(self, plan_id: str, *, actor: str, reason: str, evidence=None) -> dict:
        """登记「历史轮次不追溯新审计要求」。**只认真实过去的启动记录。**

        硬要求（缺一条就 fail-closed，且错误里带 `unimplemented` 标记而不是造豁免）：
        * 同库 `wf_runs` 里必须有这个方案的真实启动记录（workflow 起跑时落的那条）；
        * 每条启动时间必须可判、在过去、且**早于本层第一次看到该方案的时间** ——
          受治理之后才起的轮次（含未来新轮）一律不能豁免；
        * 豁免绑当前关键字段指纹：方案实质一变，豁免不再覆盖。

        `evidence`（宿主可信来源）可选；给了就必须是 `legacy_start` 且宿主核过时间。
        生产 `DSHost` 目前不提供这种 kind ⇒ 这条路径会 fail-closed，不伪造。
        """
        self._require_text(actor, "actor")
        self._require_text(reason, "reason")
        plan = self.latest_plan(plan_id)
        if plan is None:
            raise GovernanceError(
                "方案还没有冻结过：历史豁免要绑当前关键字段指纹，先 freeze_plan()",
                ["legacy_plan_not_frozen"])
        runs = self._workflow_runs(plan_id)
        if not runs:
            raise GovernanceError(LEGACY_UNIMPLEMENTED,
                                  ["legacy_untrusted_history", "unimplemented"])
        valid = [run for run in runs if _finite(run.get("started_at"))]
        if not valid:
            raise GovernanceError(
                LEGACY_UNIMPLEMENTED + "（启动记录没有可判定的 started_at）",
                ["legacy_untrusted_history", "unimplemented"])
        now = self._now()
        with self.store.transaction() as conn:
            first = self._first_governance_time(conn, plan_id)
            if self._table_exists(conn, "gov_legacy_exemptions"):
                existing = {row["run_id"] for row in self._rows(
                    conn, "SELECT * FROM gov_legacy_exemptions WHERE plan_id=?", (plan_id,))
                    if row["key_fingerprint"] == plan["key_fingerprint"]}
            else:
                existing = set()
        pending = []
        for run in valid:
            started = float(run["started_at"])
            if started > now:
                raise GovernanceError(
                    "启动记录的时间在未来 ⇒ 不可信，不能当历史轮次",
                    ["legacy_future_start"])
            if first is not None and started >= float(first):
                raise GovernanceError(
                    "这条启动记录晚于本层第一次看到该方案 ⇒ 是受治理的轮次（或新轮），不能豁免；"
                    "新轮必须走当前审计",
                    ["legacy_new_round"])
            if run["run_id"] not in existing:
                pending.append(run)
        if not pending:
            return self.legacy_state(plan_id)
        basis = "workflow_start_record"
        verified: dict = {}
        if evidence is not None:
            proof = self._proof(evidence, "legacy_start")
            with self.store.transaction() as conn:
                reused = self._proof_reused(conn, "gov_legacy_exemptions", proof)
            if reused:
                raise GovernanceError("这条用户/宿主证据已经用于历史豁免", ["legacy_proof_reused"])
            if len(pending) != 1:
                raise GovernanceError(
                    "一条可信来源证据只能绑一条启动记录；有多条历史 run 时逐条给证据",
                    ["legacy_evidence_ambiguous"])
            if self.verifier is None:
                raise GovernanceError(
                    "给了宿主证据但没有核验器：不能把历史启动记成可信来源",
                    ["legacy_untrusted_history", "unimplemented"])
            target = pending[0]
            payload = {"proof": proof, "plan_id": plan_id, "run_id": target["run_id"],
                       "started_at": float(target["started_at"])}
            try:
                result = self.verifier.verify("legacy_start", payload)
            except Exception as exc:  # noqa: BLE001 - 不支持就是不可用，不猜
                raise GovernanceError(
                    f"宿主不能核历史启动（legacy_start）：{type(exc).__name__}: {exc}；"
                    "这条路径保留为显式未实现，不伪造豁免",
                    ["legacy_untrusted_history", "unimplemented"]) from exc
            if not isinstance(result, dict) or result.get("verified") is not True:
                raise GovernanceError("宿主没有核过这条历史启动证据",
                                      ["legacy_untrusted_history"])
            if not _finite(result.get("created_at")):
                raise GovernanceError("宿主结果缺 created_at：历史启动时间不可判，拒绝",
                                      ["legacy_untrusted_history"])
            if result.get("run_id") not in (None, target["run_id"]):
                raise GovernanceError("宿主核过的 run_id 与本地启动记录不一致",
                                      ["legacy_binding_mismatch"])
            if result.get("started_at") is not None \
                    and float(result["started_at"]) != float(target["started_at"]):
                raise GovernanceError("宿主核过的启动时间与本地记录不一致",
                                      ["legacy_binding_mismatch"])
            verified = {"proof": proof, "created_at": float(result["created_at"]),
                        "run_id": target["run_id"],
                        "started_at": float(target["started_at"]),
                        "session_id": result.get("session_id"), "source": result.get("source")}
            basis = "host_evidence"
        with self.store.transaction() as conn:
            for run in pending:
                try:
                    conn.execute(
                        "INSERT INTO gov_legacy_exemptions(plan_id,key_fingerprint,"
                        "run_id,started_at,basis,evidence_json,reason,actor,created_at)"
                        " VALUES(?,?,?,?,?,?,?,?,?)",
                        (plan_id, plan["key_fingerprint"], run["run_id"],
                         float(run["started_at"]), basis, canonical_json(verified),
                         reason, actor, self._now()),
                    )
                except sqlite3.IntegrityError as exc:
                    raise GovernanceError(
                        "这条历史启动记录已经按另一版关键指纹登记过豁免：当前版本是新设计，"
                        "必须走当前审计（不能拿旧轮次的启动记录豁免新设计）",
                        ["legacy_binding_mismatch"]) from exc
            self._emit(conn, "governance_legacy_exempt", actor,
                       {"plan_id": plan_id, "runs": [run["run_id"] for run in pending],
                        "audited": False, "basis": basis})
        state = self.legacy_state(plan_id)
        state["basis"] = basis
        return state

    def respond_audit(self, report_id: str, dispositions: list, *, actor: str) -> dict:
        """登记主会话对每条审计意见的处置。

        每个 `issue_id` 都要有处置，且 `accepted` / `declined` / `needs_user`
        三选一 + `reason` + `sources` 非空；同一份报告里一条意见只能处置一次。
        """
        self._require_text(actor, "actor")
        if not isinstance(dispositions, list) or not dispositions:
            raise GovernanceError("dispositions 必须是非空数组（每条意见都要有处置）")
        errors: list[str] = []
        cleaned: list[dict] = []
        for index, item in enumerate(dispositions):
            if not isinstance(item, dict):
                errors.append(f"dispositions[{index}] 必须是对象")
                continue
            issue_id = item.get("issue_id")
            if not _text(issue_id):
                errors.append(f"dispositions[{index}].issue_id 必须非空")
            if item.get("disposition") not in DISPOSITIONS:
                errors.append(
                    f"dispositions[{index}].disposition 必须是 {'/'.join(DISPOSITIONS)}"
                )
            if not _text(item.get("reason")):
                errors.append(f"dispositions[{index}].reason 必须非空（不许写「已考虑」）")
            sources = item.get("sources")
            if not isinstance(sources, list) or not sources:
                errors.append(f"dispositions[{index}].sources 必须是非空数组")
            cleaned.append(item)
        if errors:
            raise GovernanceError("处置记录不合规：" + "；".join(errors), errors)

        with self.store.transaction() as conn:
            report = self._row(
                conn, "SELECT * FROM gov_audit_reports WHERE report_id=?", (report_id,)
            )
            if report is None:
                raise GovernanceError(f"没有这份审计报告：{report_id!r}")
            payload = json.loads(report["report_json"])
            known = {issue["id"] for issue in payload.get("issues", [])
                     if isinstance(issue, dict) and _text(issue.get("id"))}
            recorded = []
            for item in cleaned:
                issue_id = item["issue_id"]
                if issue_id not in known:
                    raise GovernanceError(
                        f"issue_id={issue_id!r} 不在这份报告的 issues 里"
                    )
                duplicate = self._row(
                    conn,
                    "SELECT id FROM gov_audit_responses WHERE report_id=? AND issue_id=?",
                    (report_id, issue_id),
                )
                if duplicate:
                    raise GovernanceError(
                        f"报告 {report_id} 的意见 {issue_id} 已经处置过；同一批不许重复处置"
                    )
                conn.execute(
                    "INSERT INTO gov_audit_responses(report_id,issue_id,disposition,reason,"
                    "sources_json,actor,created_at) VALUES(?,?,?,?,?,?,?)",
                    (report_id, issue_id, item["disposition"], item["reason"],
                     canonical_json(item["sources"]), actor, self._now()),
                )
                recorded.append(issue_id)
            self._emit(conn, "governance_audit_responded", actor,
                       {"report_id": report_id, "issues": recorded})
        return {"report_id": report_id, "recorded": recorded}

    def audit_state(self, plan_id: str) -> dict:
        """三态投影。所有历史阻断跨版本存活；历史豁免不称 audited。只读。"""
        from .audit_state import audit_state
        return audit_state(self, plan_id)

    # ------------------------------------------------------------------
    # 专项意图与节点监控
    # ------------------------------------------------------------------

    def sync_user_update(self, *, source_session: str, seq: int, quote: str) -> dict:
        """登记一条**真实到达过**的用户原话（来自会话记录的高水位同步）。"""
        self._require_text(source_session, "source_session")
        self._require_text(quote, "quote")
        if not isinstance(seq, int) or isinstance(seq, bool) or seq <= 0:
            raise GovernanceError(f"seq 必须是正整数，实际 {seq!r}")
        with self.store.transaction() as conn:
            existing = self._row(
                conn,
                "SELECT id FROM gov_user_updates WHERE source_session=? AND seq=?",
                (source_session, seq),
            )
            if existing:
                return {"source_session": source_session, "seq": seq, "created": False}
            conn.execute(
                "INSERT INTO gov_user_updates(source_session,seq,quote,created_at)"
                " VALUES(?,?,?,?)",
                (source_session, seq, quote, self._now()),
            )
            self._emit(conn, "governance_user_update", "sync",
                       {"source_session": source_session, "seq": seq})
        return {"source_session": source_session, "seq": seq, "created": True}

    def create_intent(self, intent_id: str, *, quote: str, source_session: str, seq: int,
                      actor: str, acceptance: str = "") -> dict:
        """建一条专项意图。**必须指到一句用户原话**（会话号 + seq + 逐字引文）。

        判据（原契约 §2）：有**具体验收对象 + 持续要求**才算专项意图。
        本方法不替你判断语义，只强制「来源可追」；判断错了在这里看不出来。
        """
        self._require_text(intent_id, "intent_id")
        self._require_text(quote, "quote")
        self._require_text(source_session, "source_session")
        if not isinstance(seq, int) or isinstance(seq, bool) or seq <= 0:
            raise GovernanceError("seq 必须是正整数：专项意图必须能指到一条真实用户原话")
        with self.store.transaction() as conn:
            existing = self._row(
                conn, "SELECT state FROM gov_intents WHERE intent_id=?", (intent_id,)
            )
            if existing:
                raise GovernanceError(
                    f"意图 {intent_id!r} 已存在（state={existing['state']}）；"
                    "旧意图不复活，要新开就换 id"
                )
            now = self._now()
            conn.execute(
                "INSERT INTO gov_intents(intent_id,state,quote,source_session,source_seq,"
                "actor,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                (intent_id, "active", quote, source_session, seq, actor, now, now),
            )
            conn.execute(
                "INSERT INTO gov_intent_events(intent_id,kind,detail_json,actor,created_at)"
                " VALUES(?,?,?,?,?)",
                (intent_id, "intent_created",
                 canonical_json({"quote": quote, "source_session": source_session,
                                 "seq": seq, "acceptance": acceptance, "actor": actor}),
                 actor, now),
            )
            self._emit(conn, "governance_intent", actor,
                       {"intent_id": intent_id, "state": "active", "seq": seq})
        return {"intent_id": intent_id, "state": "active", "source_seq": seq}

    def assess_update(self, *, source_session: str, covers_seq: int, decision: str,
                      quote: str, actor: str, answer_seq: int | None = None,
                      intent_id: str | None = None) -> dict:
        """登记一次**对用户原话的显式判断**（`intent` 或 `none`）。

        判 `none` 时必须给 `answer_seq` —— 指向用户**回答那句**消息，且必须晚于
        被评估的那句（原契约 §2 的「先问用户」：主会话自己的技术判断不算数）。
        """
        self._require_text(source_session, "source_session")
        self._require_text(quote, "quote")
        self._require_text(actor, "actor")
        if decision not in ("intent", "none"):
            raise GovernanceError("decision 必须是 intent / none")
        if not isinstance(covers_seq, int) or isinstance(covers_seq, bool) or covers_seq <= 0:
            raise GovernanceError("covers_seq 必须是正整数")
        if decision == "none":
            if not isinstance(answer_seq, int) or isinstance(answer_seq, bool):
                raise GovernanceError(
                    "判 none 必须给 answer_seq：要有用户对「这句要不要立为意图」的回答"
                )
            if answer_seq <= covers_seq:
                raise GovernanceError(
                    "answer_seq 必须晚于被评估的那句（cover_seq < answer_seq）"
                )
        if decision == "intent":
            self._require_text(intent_id, "intent_id")
            with self.store.transaction() as conn:
                row = self._row(conn, "SELECT state FROM gov_intents WHERE intent_id=?",
                                (intent_id,))
            if row is None:
                raise GovernanceError(f"意图 {intent_id!r} 不存在：先 create_intent()")
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_intent_assessments(source_session,covers_seq,decision,quote,"
                "intent_id,answer_seq,actor,created_at) VALUES(?,?,?,?,?,?,?,?)",
                (source_session, covers_seq, decision, quote, intent_id, answer_seq,
                 actor, self._now()),
            )
            self._emit(conn, "governance_assess", actor,
                       {"source_session": source_session, "covers_seq": covers_seq,
                        "decision": decision, "intent_id": intent_id})
        return {"source_session": source_session, "covers_seq": covers_seq,
                "decision": decision, "answer_seq": answer_seq}

    def register_trigger(self, intent_id: str, kind: str, detail: str, *, actor: str,
                         trigger_id: str | None = None) -> dict:
        """登记一个监控触发点。

        三类：`result_analysis`（结果分析之后、下一轮方向之前）·
        `user_update`（用户补充/纠正）· `material_deviation`（跑了别的包/读数异常）。
        ⛔ 普通心跳不触发：这里没有 heartbeat 这一类。
        """
        self._require_text(intent_id, "intent_id")
        self._require_text(detail, "detail")
        self._require_text(actor, "actor")
        if kind not in INTENT_TRIGGERS:
            raise GovernanceError(
                f"kind 必须是 {'/'.join(INTENT_TRIGGERS)}；普通心跳不构成触发"
            )
        with self.store.transaction() as conn:
            intent = self._row(conn, "SELECT state FROM gov_intents WHERE intent_id=?",
                               (intent_id,))
            if intent is None:
                raise GovernanceError(f"意图 {intent_id!r} 不存在")
            if intent["state"] == "closed":
                raise GovernanceError("意图已 closed：不再产生新触发")
            trigger_id = trigger_id or "TRG-" + _digest(
                [intent_id, kind, detail, self._now()]
            )[:12]
            existing = self._row(
                conn, "SELECT trigger_id FROM gov_intent_triggers WHERE trigger_id=?",
                (trigger_id,),
            )
            if existing:
                return {"trigger_id": trigger_id, "created": False}
            conn.execute(
                "INSERT INTO gov_intent_triggers(trigger_id,intent_id,kind,detail,covered_by,"
                "actor,created_at) VALUES(?,?,?,?,NULL,?,?)",
                (trigger_id, intent_id, kind, detail, actor, self._now()),
            )
            self._emit(conn, "governance_trigger", actor,
                       {"trigger_id": trigger_id, "intent_id": intent_id, "kind": kind})
        return {"trigger_id": trigger_id, "intent_id": intent_id, "kind": kind,
                "created": True}

    def record_monitor_report(self, intent_id: str, report: dict, *, actor: str,
                              evidence=None) -> dict:
        """登记一份独立监控报告，并**覆盖**它声明的触发点。

        报告必须给：`covers.trigger_ids`（覆盖哪些触发）· `covers.user_seq`
        （读到哪条用户原话）· `verdict`（`on_track`/`drifting`/`blocked`/
        `achieved`/`unachievable`）· `basis`（凭什么这么判）。
        """
        self._require_text(intent_id, "intent_id")
        self._require_text(actor, "actor")
        if not isinstance(report, dict):
            raise GovernanceError("report 必须是 dict")
        covers = report.get("covers")
        if not isinstance(covers, dict):
            raise GovernanceError("report.covers 必须是对象（trigger_ids + user_seq）")
        trigger_ids = covers.get("trigger_ids")
        if not isinstance(trigger_ids, list) or not trigger_ids:
            raise GovernanceError("covers.trigger_ids 必须是非空数组（覆盖了哪些触发）")
        user_seq = covers.get("user_seq")
        if not isinstance(user_seq, int) or isinstance(user_seq, bool) or user_seq < 0:
            raise GovernanceError("covers.user_seq 必须是 ≥0 的整数（读到哪条用户原话）")
        verdict = report.get("verdict")
        if verdict not in MONITOR_VERDICTS:
            raise GovernanceError(f"verdict 必须是 {'/'.join(MONITOR_VERDICTS)}")
        if not _text(report.get("basis")):
            raise GovernanceError("basis 必须非空：要指到原始结果/规则，不是「看起来没问题」")
        independence, verified = self._verify("monitor_independence", evidence)
        with self.store.transaction() as conn:
            intent = self._row(conn, "SELECT * FROM gov_intents WHERE intent_id=?",
                               (intent_id,))
            if intent is None:
                raise GovernanceError(f"意图 {intent_id!r} 不存在")
            open_triggers = [
                row["trigger_id"] for row in self._rows(
                    conn,
                    "SELECT trigger_id FROM gov_intent_triggers WHERE intent_id=?"
                    " AND covered_by IS NULL",
                    (intent_id,),
                )
            ]
            missing = sorted(set(open_triggers) - set(trigger_ids))
            if missing:
                raise GovernanceError(
                    f"这份报告没有覆盖未处理的触发点 {missing}；"
                    "没覆盖到的触发 = 没处理"
                )
            unknown = sorted(set(trigger_ids) - set(open_triggers)
                             - {row["trigger_id"] for row in self._rows(
                                 conn,
                                 "SELECT trigger_id FROM gov_intent_triggers WHERE intent_id=?",
                                 (intent_id,))})
            if unknown:
                raise GovernanceError(f"trigger_ids 里有不存在的触发：{unknown}")
            report_id = "MON-" + _digest([intent_id, report, actor])[:12]
            conn.execute(
                "INSERT INTO gov_intent_reports(report_id,intent_id,covers_json,user_seq,"
                "verdict,basis,independence,evidence_json,actor,created_at,revoked)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,0)",
                (report_id, intent_id, canonical_json(covers), user_seq, verdict,
                 report["basis"], independence, canonical_json(verified), actor, self._now()),
            )
            for trigger_id in trigger_ids:
                conn.execute(
                    "UPDATE gov_intent_triggers SET covered_by=? WHERE trigger_id=?",
                    (report_id, trigger_id),
                )
            self._emit(conn, "governance_monitor_report", actor,
                       {"report_id": report_id, "intent_id": intent_id,
                        "verdict": verdict, "independence": independence})
        return {"report_id": report_id, "intent_id": intent_id,
                "verdict": verdict, "independence": independence,
                "covered": list(trigger_ids)}

    def block_intent(self, intent_id: str, *, reason: str, actor: str) -> dict:
        """暂时受阻 ⇒ `blocked`。**受阻不是失败**：失败继续 active。"""
        self._require_text(reason, "reason")
        return self._set_intent_state(intent_id, "blocked", actor=actor,
                                      detail={"reason": reason}, kind="intent_blocked")

    def unblock_intent(self, intent_id: str, *, actor: str) -> dict:
        return self._set_intent_state(intent_id, "active", actor=actor,
                                      detail={}, kind="intent_unblocked")

    def _set_intent_state(self, intent_id: str, state: str, *, actor: str,
                          detail: dict, kind: str) -> dict:
        self._require_text(intent_id, "intent_id")
        self._require_text(actor, "actor")
        with self.store.transaction() as conn:
            row = self._row(conn, "SELECT * FROM gov_intents WHERE intent_id=?",
                            (intent_id,))
            if row is None:
                raise GovernanceError(f"意图 {intent_id!r} 不存在")
            if row["state"] == "closed":
                raise GovernanceError("意图已 closed：不复活，新开就换 id")
            if row["state"] == state:
                return {"intent_id": intent_id, "state": state, "changed": False}
            conn.execute(
                "UPDATE gov_intents SET state=?,updated_at=? WHERE intent_id=?",
                (state, self._now(), intent_id),
            )
            conn.execute(
                "INSERT INTO gov_intent_events(intent_id,kind,detail_json,actor,created_at)"
                " VALUES(?,?,?,?,?)",
                (intent_id, kind, canonical_json(detail), actor, self._now()),
            )
            self._emit(conn, "governance_intent_state", actor,
                       {"intent_id": intent_id, "state": state})
        return {"intent_id": intent_id, "state": state, "changed": True}

    def close_intent(self, intent_id: str, *, reason: str, evidence, report_id: str,
                     actor: str, replacement_intent_id: str | None = None) -> dict:
        """闭合一条意图。**四条理由之外的闭合一律拒绝。**

        四条：`achieved`（达成）· `withdrawn`（用户撤回）· `replaced`（用户替换）·
        `unsatisfiable`（当前条件下做不到）。

        硬要求（缺一条就拒）：
        * `report_id` 必须是该意图的一份**仍 current** 的独立监控报告（覆盖全部触发、
          读到最新用户原话）；
        * `evidence` 非空，且撤回/替换要带用户原话（`quote`+`session`+`seq`）；
        * `unsatisfiable` 必须由报告 `verdict="unachievable"` 支撑；
        明确不许：单轮失败、主 agent 说「没路了」、超时、监控觉得没得盯。
        """
        self._require_text(intent_id, "intent_id")
        self._require_text(actor, "actor")
        if reason not in INTENT_REASONS:
            raise GovernanceError(
                f"闭合理由必须是 {'/'.join(INTENT_REASONS)}；单轮失败/自述没路/超时都不许当理由"
            )
        if not evidence:
            raise GovernanceError("闭合必须带证据：达成要指到原始结果，撤回/替换要指到用户原话")
        with self.store.transaction() as conn:
            row = self._row(conn, "SELECT * FROM gov_intents WHERE intent_id=?",
                            (intent_id,))
            if row is None:
                raise GovernanceError(f"意图 {intent_id!r} 不存在")
            if row["state"] == "closed":
                raise GovernanceError("意图已 closed")
            report = self._row(conn, "SELECT * FROM gov_intent_reports WHERE report_id=?",
                               (report_id,))
            if report is None or report["intent_id"] != intent_id:
                raise GovernanceError("闭合必须引用这个意图自己的一份监控报告")
            if report["revoked"]:
                raise GovernanceError("引用的监控报告已过期（revoked）⇒ 不能作为闭合依据")
            open_triggers = self._rows(
                conn,
                "SELECT trigger_id FROM gov_intent_triggers WHERE intent_id=?"
                " AND covered_by IS NULL",
                (intent_id,),
            )
            if open_triggers:
                raise GovernanceError(
                    f"还有未处理的触发点 {[r['trigger_id'] for r in open_triggers]}；"
                    "闭合前必须由仍 current 的报告覆盖"
                )
            covers = json.loads(report["covers_json"])
            trigger_ids = covers.get("trigger_ids") or []
            if not trigger_ids:
                raise GovernanceError("报告没有覆盖任何触发点 ⇒ 不能当最后一次独立检查")
            if reason == "unsatisfiable" and report["verdict"] != "unachievable":
                raise GovernanceError(
                    "unsatisfiable 必须由监控报告判 unachievable 支撑；"
                    "主 agent 自述「走不通」不算"
                )
            if reason in ("withdrawn", "replaced"):
                if not isinstance(evidence, dict) or not _text(evidence.get("quote")) \
                        or not _text(evidence.get("session")) or not isinstance(
                            evidence.get("seq"), int):
                    raise GovernanceError(
                        "撤回/替换必须带用户原话（quote + session + seq）；「用户说不用了」不算来源"
                    )
            if reason == "replaced":
                self._require_text(replacement_intent_id, "replacement_intent_id")
                target = self._row(conn, "SELECT state FROM gov_intents WHERE intent_id=?",
                                   (replacement_intent_id,))
                if target is None or target["state"] != "active":
                    raise GovernanceError("替换目标必须是一条现存的 active 意图")
            conn.execute(
                "UPDATE gov_intents SET state=?,updated_at=? WHERE intent_id=?",
                ("closed", self._now(), intent_id),
            )
            conn.execute(
                "INSERT INTO gov_intent_events(intent_id,kind,detail_json,actor,created_at)"
                " VALUES(?,?,?,?,?)",
                (intent_id, "intent_closed",
                 canonical_json({"reason": reason, "evidence": evidence,
                                 "report_id": report_id,
                                 "replacement": replacement_intent_id}), actor, self._now()),
            )
            self._emit(conn, "governance_intent_closed", actor,
                       {"intent_id": intent_id, "reason": reason,
                        "report_id": report_id})
        return {"intent_id": intent_id, "state": "closed", "reason": reason,
                "report_id": report_id}

    def intent_state(self, intent_id: str) -> dict:
        """只读：这条意图现在缺什么才算被盯住了。"""
        with self.store.transaction() as conn:
            row = self._row(conn, "SELECT * FROM gov_intents WHERE intent_id=?",
                            (intent_id,))
            if row is None:
                return {"intent_id": intent_id, "exists": False,
                        "problems": ["意图不存在"]}
            triggers = self._rows(
                conn,
                "SELECT * FROM gov_intent_triggers WHERE intent_id=? AND covered_by IS NULL",
                (intent_id,),
            )
            reports = self._rows(
                conn,
                "SELECT * FROM gov_intent_reports WHERE intent_id=? AND revoked=0"
                " ORDER BY created_at DESC",
                (intent_id,),
            )
            updates = self._rows(
                conn,
                "SELECT * FROM gov_user_updates WHERE source_session=? ORDER BY seq",
                (row["source_session"],),
            )
            assessments = self._rows(
                conn,
                "SELECT * FROM gov_intent_assessments WHERE source_session=?"
                " ORDER BY covers_seq",
                (row["source_session"],),
            )
        latest = reports[0] if reports else None
        problems: list[str] = []
        if triggers:
            problems.append(f"{len(triggers)} 个触发点未被覆盖："
                            f"{[t['trigger_id'] for t in triggers]}")
        if latest is None:
            problems.append("还没有一份仍 current 的监控报告")
        else:
            covers = json.loads(latest["covers_json"])
            assessed_seq = max([a["covers_seq"] for a in assessments], default=0)
            if updates:
                top = max(u["seq"] for u in updates)
                if top > int(covers.get("user_seq", 0)):
                    problems.append(
                        f"有更新的用户原话未被这份报告读到（seq {int(covers.get('user_seq', 0))}"
                        f" < {top}）⇒ 报告过期"
                    )
                if top > assessed_seq and row["state"] in ("none", "closed"):
                    problems.append(
                        f"有已同步未评估的用户原话（评估水位 {assessed_seq} < {top}）"
                    )
        return {
            "intent_id": intent_id,
            "exists": True,
            "state": row["state"],
            "quote": row["quote"],
            "source_session": row["source_session"],
            "source_seq": row["source_seq"],
            "open_triggers": [t["trigger_id"] for t in triggers],
            "latest_report": None if latest is None else {
                "report_id": latest["report_id"],
                "verdict": latest["verdict"],
                "independence": latest["independence"],
                "user_seq": latest["user_seq"],
            },
            "problems": problems,
        }

    def check_start(self, *, intent_id: str | None = None, source_session: str | None = None) -> dict:
        """进入下一轮之前的一次检查。**只读**。

        返回 `{allow, problems, diagnostics, source_registered}`。`allow=False` ⇒ 不放行。

        这一层只判「登记过的账有没有缺口」，但**不给假绿**：

        * `closed` 的意图**不**直接放行：closed 只说明不派新监控，仍拦「已同步未评估」
          的用户原话（修 L1 的 closed 分支缺口）；
        * 没有专项意图是正常状态（不派监控），但**来源会话必须已知**：没给来源、或该会话
          从没登记过用户原话水位 ⇒ 不可判 ⇒ 不放行（修 L1「未登记会话放行」缺口）；
        * 给了 `source_session` 但它不是该意图的来源 ⇒ 不可判 ⇒ 不放行。

        语义识别（什么算专项意图、什么算执行偏差）仍靠主会话；完整监控主链在
        `monitoring.Monitoring.check_start`，本函数不冒充它。
        """
        problems: list[str] = []
        diagnostics: list[str] = []
        if intent_id is None:
            diagnostics.append("没有专项意图 ⇒ 不派监控（这是正常状态，不是缺口）")
            if not _text(source_session):
                problems.append(
                    "没有来源会话：无法核未评估的用户原话与监控遗漏（不可判 ⇒ 不放行）；"
                    "请给 --source-session"
                )
                return {"allow": False, "problems": problems,
                        "diagnostics": diagnostics, "source_registered": False}
            with self.store.transaction() as conn:
                updates = self._row(
                    conn,
                    "SELECT MAX(seq) AS top FROM gov_user_updates WHERE source_session=?",
                    (source_session,),
                )
                assessed = self._row(
                    conn,
                    "SELECT MAX(covers_seq) AS top FROM gov_intent_assessments"
                    " WHERE source_session=?",
                    (source_session,),
                )
                registered = self._row(
                    conn,
                    "SELECT (SELECT COUNT(*) FROM gov_user_updates WHERE source_session=?)"
                    " + (SELECT COUNT(*) FROM gov_intent_assessments WHERE source_session=?)"
                    " + (SELECT COUNT(*) FROM gov_intents WHERE source_session=?) AS n",
                    (source_session, source_session, source_session),
                )["n"]
            if not registered:
                problems.append(
                    f"来源会话 {source_session!r} 未登记（没有用户原话水位）⇒ 不可判，拒绝放行；"
                    "先 sync_user_update 登记真实原话"
                )
                return {"allow": False, "problems": problems,
                        "diagnostics": diagnostics, "source_registered": False}
            top = int(updates["top"] or 0)
            done = int(assessed["top"] or 0)
            if self.policy.get("block_unassessed_without_intent") and top > done:
                problems.append(
                    f"有已同步未评估的用户原话（评估水位 {done} < {top}）⇒ 先 assess_update"
                )
            return {"allow": not problems, "problems": problems,
                    "diagnostics": diagnostics, "source_registered": True}

        with self.store.transaction() as conn:
            row = self._row(conn, "SELECT * FROM gov_intents WHERE intent_id=?",
                            (intent_id,))
        if row is None:
            return {"allow": False, "problems": [f"意图 {intent_id!r} 不存在"],
                    "diagnostics": diagnostics, "source_registered": False}
        if _text(source_session) and not _same_identity(source_session, row["source_session"]):
            problems.append(
                f"给的来源会话与意图登记的不一致：{source_session!r} != "
                f"{row['source_session']!r} ⇒ 不可判，拒绝放行"
            )
        if row["state"] == "closed":
            diagnostics.append("意图已 closed ⇒ 不派监控；但 closed ≠ 用户原话都评估过")
        state = self.intent_state(intent_id)
        problems.extend(state["problems"])
        if row["state"] == "blocked":
            problems.append("意图处于 blocked：阻碍解除前不放行新方向（blocked ≠ closed）")
        return {"allow": not problems, "problems": problems,
                "diagnostics": diagnostics, "source_registered": True}

    # ------------------------------------------------------------------
    # 经验候选：四种处置 + 修订使旧确认失效
    # ------------------------------------------------------------------

    def add_lesson_candidate(self, candidate: dict, *, actor: str) -> dict:
        """新增一条经验候选（REV=1，status=pending）。

        必填：`candidate_id` · `title` · `method`（**这一行被确认绑定**）·
        `premise` · `applicable_when` · `basis` · `boundaries` · `evidence_level`。
        """
        self._require_text(actor, "actor")
        if not isinstance(candidate, dict):
            raise GovernanceError("candidate 必须是 dict")
        errors = []
        for key in ("candidate_id", "title", "method", "premise", "applicable_when",
                    "basis", "boundaries", "evidence_level"):
            if not _text(candidate.get(key)):
                errors.append(f"candidate.{key} 必须非空")
        if candidate.get("evidence_level") not in ("unverified", "supported"):
            errors.append("candidate.evidence_level 必须是 unverified / supported")
        if errors:
            raise GovernanceError("经验候选不合规：" + "；".join(errors), errors)
        candidate_id = candidate["candidate_id"]
        with self.store.transaction() as conn:
            existing = self._row(
                conn, "SELECT rev FROM gov_lessons WHERE candidate_id=?"
                " ORDER BY rev DESC LIMIT 1", (candidate_id,)
            )
            if existing:
                raise GovernanceError(
                    f"候选 {candidate_id!r} 已存在（REV {existing['rev']}）；"
                    "改条目请用 revise_lesson() 升 REV，不许重写"
                )
            method_hash = hashlib.sha256(candidate["method"].strip().encode("utf-8")).hexdigest()
            conn.execute(
                "INSERT INTO gov_lessons(candidate_id,rev,title,method,method_hash,body_json,"
                "actor,created_at) VALUES(?,?,?,?,?,?,?,?)",
                (candidate_id, 1, candidate["title"], candidate["method"], method_hash,
                 canonical_json(candidate), actor, self._now()),
            )
            self._emit(conn, "governance_lesson_candidate", actor,
                       {"candidate_id": candidate_id, "rev": 1})
        return {"candidate_id": candidate_id, "rev": 1,
                "method_hash": method_hash, "status": "pending"}

    def revise_lesson(self, candidate_id: str, changes: dict, *, actor: str) -> dict:
        """改一条候选：**REV +1**，并把 status 打回 pending。

        ⚠️ 这是本层的核心防线：**旧确认只对它确认过的那一版成立。**
        改了任何正文 ⇒ REV 变 ⇒ 记录里的 `CONFIRMED_REV` 失配 ⇒ 旧确认自动失效。
        """
        self._require_text(actor, "actor")
        if not isinstance(changes, dict) or not changes:
            raise GovernanceError("changes 必须是非空 dict")
        with self.store.transaction() as conn:
            latest = self._row(
                conn, "SELECT * FROM gov_lessons WHERE candidate_id=?"
                " ORDER BY rev DESC LIMIT 1", (candidate_id,)
            )
            if latest is None:
                raise GovernanceError(f"候选 {candidate_id!r} 不存在")
            body = json.loads(latest["body_json"])
            body.update(changes)
            body["candidate_id"] = candidate_id
            for key in ("title", "method", "premise", "applicable_when", "basis",
                        "boundaries", "evidence_level"):
                if not _text(body.get(key)):
                    raise GovernanceError(f"修订后 candidate.{key} 不能为空")
            rev = latest["rev"] + 1
            method_hash = hashlib.sha256(body["method"].strip().encode("utf-8")).hexdigest()
            conn.execute(
                "INSERT INTO gov_lessons(candidate_id,rev,title,method,method_hash,body_json,"
                "actor,created_at) VALUES(?,?,?,?,?,?,?,?)",
                (candidate_id, rev, body["title"], body["method"], method_hash,
                 canonical_json(body), actor, self._now()),
            )
            self._emit(conn, "governance_lesson_revised", actor,
                       {"candidate_id": candidate_id, "rev": rev})
        return {"candidate_id": candidate_id, "rev": rev, "method_hash": method_hash,
                "status": "pending", "invalidates_previous_confirmation": True}

    def confirm_lesson(self, candidate_id: str, *, rev: int, option: str, quote: str,
                       source: str, actor: str, source_session: str | None = None,
                       source_seq: int | None = None, evidence=None) -> dict:
        """登记人的逐条确认。四选一：`keep` / `keep-edited` / `keep-pending` / `drop`。

        两项绑定必须同时对上：`rev` 与 `method_hash`（由当前 REV 的 method 现算）。
        对不上 ⇒ 拒绝（那份确认是对旧版本说的）。
        来源必须写明，且**原话逐字**；没有原话不算确认。
        """
        self._require_text(actor, "actor")
        self._require_text(quote, "quote")
        self._require_text(source, "source")
        if option not in LESSON_OPTIONS:
            raise GovernanceError(f"option 必须是 {'/'.join(LESSON_OPTIONS)}")
        independence, verified = self._verify("lesson_confirmation", evidence)
        with self.store.transaction() as conn:
            row = self._row(
                conn, "SELECT * FROM gov_lessons WHERE candidate_id=? AND rev=?",
                (candidate_id, rev),
            )
            if row is None:
                latest = self._row(
                    conn, "SELECT rev FROM gov_lessons WHERE candidate_id=?"
                    " ORDER BY rev DESC LIMIT 1", (candidate_id,)
                )
                raise GovernanceError(
                    f"没有 REV {rev}（当前最新 REV {latest['rev'] if latest else None}）⇒"
                    "确认必须指向一个真实存在的版本"
                )
            latest = self._row(
                conn, "SELECT rev, method_hash FROM gov_lessons WHERE candidate_id=?"
                " ORDER BY rev DESC LIMIT 1", (candidate_id,)
            )
            if latest["rev"] != rev:
                raise GovernanceError(
                    f"候选已改到 REV {latest['rev']}，你确认的是 REV {rev} ⇒ 旧确认对新版本不成立，"
                    "请对最新 REV 重新确认"
                )
            conn.execute(
                "INSERT INTO gov_lesson_confirmations(candidate_id,rev,method_hash,option,quote,"
                "source,source_session,source_seq,independence,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (candidate_id, rev, row["method_hash"], option, quote, source,
                 source_session, source_seq, independence, actor, self._now()),
            )
            self._emit(conn, "governance_lesson_confirmed", actor,
                       {"candidate_id": candidate_id, "rev": rev, "option": option,
                        "independence": independence})
        return {"candidate_id": candidate_id, "rev": rev, "option": option,
                "status": LESSON_STATUS[option], "independence": independence}

    def lesson_state(self, candidate_id: str) -> dict:
        """只读：当前 REV、生效的确认、以及**已失效**的旧确认有哪些。"""
        with self.store.transaction() as conn:
            latest = self._row(
                conn, "SELECT * FROM gov_lessons WHERE candidate_id=?"
                " ORDER BY rev DESC LIMIT 1", (candidate_id,)
            )
            if latest is None:
                return {"candidate_id": candidate_id, "exists": False,
                        "status": "missing", "problems": ["候选不存在"]}
            confirmations = self._rows(
                conn,
                "SELECT * FROM gov_lesson_confirmations WHERE candidate_id=? ORDER BY id",
                (candidate_id,),
            )
        valid = [c for c in confirmations
                 if c["rev"] == latest["rev"] and c["method_hash"] == latest["method_hash"]]
        stale = [{"rev": c["rev"], "option": c["option"],
                  "why": "REV 或 METHOD 与当前版本不一致"} for c in confirmations
                 if c not in valid]
        status = "pending" if not valid else LESSON_STATUS[valid[-1]["option"]]
        problems = []
        if stale and status == "pending":
            problems.append(f"{len(stale)} 条旧确认已因修订失效 ⇒ 必须重新确认")
        return {
            "candidate_id": candidate_id,
            "exists": True,
            "rev": latest["rev"],
            "method_hash": latest["method_hash"],
            "status": status,
            "confirmation": None if not valid else {
                "rev": valid[-1]["rev"], "option": valid[-1]["option"],
                "independence": valid[-1]["independence"],
                "quote": valid[-1]["quote"], "source": valid[-1]["source"],
            },
            "stale_confirmations": stale,
            "problems": problems,
        }

    def lessons(self, *, status: str | None = None) -> list:
        """列出候选（默认全部）。`status=confirmed` 只给可当依据的条目。"""
        with self.store.transaction() as conn:
            ids = [row["candidate_id"] for row in self._rows(
                conn, "SELECT DISTINCT candidate_id FROM gov_lessons ORDER BY candidate_id")]
        out = []
        for candidate_id in ids:
            state = self.lesson_state(candidate_id)
            if status and state["status"] != status:
                continue
            out.append(state)
        return out

    # ------------------------------------------------------------------
    # 角色包与委派
    # ------------------------------------------------------------------

    def register_rolepack(self, role: str, *, path: str, sha256: str, actor: str) -> dict:
        """登记一份角色提示词的内容哈希。派工时按它核「跑的提示词是哪一版」。"""
        self._require_text(actor, "actor")
        if role not in ROLE_NAMES:
            raise GovernanceError(f"role 必须是 {', '.join(ROLE_NAMES)} 之一")
        self._require_text(path, "path")
        self._require_sha(sha256, "sha256")
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_roles(role,path,sha256,actor,created_at) VALUES(?,?,?,?,?)",
                (role, path, sha256, actor, self._now()),
            )
            self._emit(conn, "governance_rolepack", actor,
                       {"role": role, "sha256": sha256})
        return {"role": role, "sha256": sha256}

    def record_delegation(self, *, child_session: str, role: str, parent_session: str,
                          rolepack_sha: str, prompt_sha: str, actor: str,
                          evidence=None) -> dict:
        """登记一次委派。`rolepack_sha` 必须等于该角色最近一次登记的值。

        独立性只由 verifier 提供；没有 verifier ⇒ `declared`（表示「本地自述派了」）。
        """
        self._require_text(child_session, "child_session")
        self._require_text(parent_session, "parent_session")
        self._require_text(actor, "actor")
        if role not in ROLE_NAMES:
            raise GovernanceError(f"role 必须是 {', '.join(ROLE_NAMES)} 之一")
        self._require_sha(rolepack_sha, "rolepack_sha")
        self._require_sha(prompt_sha, "prompt_sha")
        if child_session == parent_session:
            raise GovernanceError("child_session 不能等于 parent_session")
        independence, verified = self._verify("delegation", evidence)
        with self.store.transaction() as conn:
            latest = self._row(
                conn, "SELECT sha256 FROM gov_roles WHERE role=? ORDER BY id DESC LIMIT 1",
                (role,),
            )
            if latest is None:
                raise GovernanceError(f"角色 {role!r} 还没有登记过角色包：先 register_rolepack()")
            if latest["sha256"] != rolepack_sha:
                raise GovernanceError(
                    f"rolepack_sha 与登记的 {role} 角色包不一致（登记 {latest['sha256'][:12]}…，"
                    f"收到 {rolepack_sha[:12]}…）⇒ 派的可能不是这一版提示词"
                )
            conn.execute(
                "INSERT INTO gov_delegations(child_session,role,rolepack_sha,prompt_sha,"
                "parent_session,independence,evidence_json,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?)",
                (child_session, role, rolepack_sha, prompt_sha, parent_session,
                 independence, canonical_json(verified), actor, self._now()),
            )
            self._emit(conn, "governance_delegation", actor,
                       {"child_session": child_session, "role": role,
                        "independence": independence})
        return {"child_session": child_session, "role": role,
                "independence": independence}

    # ------------------------------------------------------------------
    # 必读台账（只记 declared / verified，不判断「读过」）
    # ------------------------------------------------------------------

    def record_read(self, *, path: str, sha256: str, role: str, session: str,
                    evidence=None) -> dict:
        """登记一次「读了某份必读件」。

        ⚠️ 默认只能记 `declared`：**本地自述读到 ≠ 宿主证明读过**。
        要 `verified`，必须注入能读宿主 read 事件的 verifier。
        """
        self._require_text(path, "path")
        self._require_text(role, "role")
        self._require_text(session, "session")
        self._require_sha(sha256, "sha256")
        independence, verified = self._verify("read", evidence)
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_reads(path,sha256,role,session,independence,evidence_json,"
                "created_at) VALUES(?,?,?,?,?,?,?)",
                (path, sha256, role, session, independence, canonical_json(verified),
                 self._now()),
            )
            self._emit(conn, "governance_read", session,
                       {"path": path, "role": role, "independence": independence})
        return {"path": path, "role": role, "independence": independence}

    def reading_state(self, *, role: str | None = None) -> dict:
        with self.store.transaction() as conn:
            if role:
                rows = self._rows(conn, "SELECT * FROM gov_reads WHERE role=?", (role,))
            else:
                rows = self._rows(conn, "SELECT * FROM gov_reads")
        return {
            "n_reads": len(rows),
            "by_independence": {
                "declared": sum(1 for row in rows if row["independence"] == INDEPENDENCE_DECLARED),
                "verified": sum(1 for row in rows if row["independence"] == INDEPENDENCE_VERIFIED),
            },
            "note": "declared 只表示自述读过；不是宿主证明",
        }

    # ------------------------------------------------------------------
    # 文档维护：热件上限与冷件滚动
    # ------------------------------------------------------------------

    def register_doc(self, doc_id: str, *, tier: str, path: str, bytes_: int, sha256: str,
                     limit_bytes: int | None = None, actor: str) -> dict:
        """登记一份文档的当前版本。`hot` 必须给上限（到线就滚）。"""
        self._require_text(doc_id, "doc_id")
        self._require_text(path, "path")
        self._require_text(actor, "actor")
        self._require_sha(sha256, "sha256")
        if tier not in DOC_TIERS:
            raise GovernanceError(f"tier 必须是 {'/'.join(DOC_TIERS)}")
        if not isinstance(bytes_, int) or isinstance(bytes_, bool) or bytes_ < 0:
            raise GovernanceError("bytes_ 必须是 ≥0 的整数")
        if tier == "hot" and not _positive_int(limit_bytes):
            raise GovernanceError("hot 文档必须给 limit_bytes（热件没有上限就必然漂）")
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_docs(doc_id,tier,path,bytes,sha256,limit_bytes,actor,created_at)"
                " VALUES(?,?,?,?,?,?,?,?)",
                (doc_id, tier, path, bytes_, sha256, limit_bytes, actor, self._now()),
            )
            self._emit(conn, "governance_doc", actor,
                       {"doc_id": doc_id, "tier": tier, "bytes": bytes_})
        return {"doc_id": doc_id, "tier": tier, "bytes": bytes_, "over_limit":
                tier == "hot" and bytes_ > int(limit_bytes)}

    def roll_cold(self, doc_id: str, *, cold_path: str, cold_sha: str, index_path: str,
                  hot_sha_before: str, hot_bytes_before: int, actor: str) -> dict:
        """把已结案的部分滚进冷件。

        三条硬要求：① 冷件是**搬运**不是删除，必须给冷件路径与哈希；
        ② 必须给**索引**路径（没有索引的冷件等于丢失）；
        ③ `hot_sha_before` 必须等于最近一次登记的 hot 版本哈希 ——
        否则说明算哈希之后又有人写过，滚动的基线不对。
        """
        self._require_text(doc_id, "doc_id")
        self._require_text(cold_path, "cold_path")
        self._require_text(index_path, "index_path")
        self._require_text(actor, "actor")
        self._require_sha(cold_sha, "cold_sha")
        self._require_sha(hot_sha_before, "hot_sha_before")
        if not isinstance(hot_bytes_before, int) or isinstance(hot_bytes_before, bool) \
                or hot_bytes_before < 0:
            raise GovernanceError("hot_bytes_before 必须是 ≥0 的整数")
        with self.store.transaction() as conn:
            latest = self._row(
                conn, "SELECT * FROM gov_docs WHERE doc_id=? ORDER BY id DESC LIMIT 1",
                (doc_id,),
            )
            if latest is None:
                raise GovernanceError(f"文档 {doc_id!r} 没有登记过")
            if latest["tier"] != "hot":
                raise GovernanceError("只有 hot 文档需要滚动")
            if latest["sha256"] != hot_sha_before:
                raise GovernanceError(
                    "hot_sha_before 与最近登记的哈希不一致 ⇒ 算哈希之后文件又变过，"
                    "滚动基线不对（先重读、重新登记，再滚）"
                )
            if cold_path == latest["path"]:
                raise GovernanceError("冷件路径不能等于热件路径（那是覆盖，不是搬运）")
            conn.execute(
                "INSERT INTO gov_doc_rolls(doc_id,hot_sha_before,hot_bytes_before,cold_path,"
                "cold_sha,index_path,actor,created_at) VALUES(?,?,?,?,?,?,?,?)",
                (doc_id, hot_sha_before, hot_bytes_before, cold_path, cold_sha,
                 index_path, actor, self._now()),
            )
            self._emit(conn, "governance_doc_roll", actor,
                       {"doc_id": doc_id, "cold_path": cold_path,
                        "index_path": index_path})
        return {"doc_id": doc_id, "cold_path": cold_path, "index_path": index_path}

    def doc_status(self) -> dict:
        """只读：哪些热件超上限、哪些滚动缺索引、每个文档最后滚到哪。"""
        with self.store.transaction() as conn:
            docs = self._rows(conn, "SELECT * FROM gov_docs ORDER BY id")
            rolls = self._rows(conn, "SELECT * FROM gov_doc_rolls ORDER BY id")
        latest: dict[str, dict] = {}
        for row in docs:
            latest[row["doc_id"]] = row
        per_doc_roll = {}
        for row in rolls:
            per_doc_roll[row["doc_id"]] = row
        over_limit = []
        missing_index = []
        for doc_id, row in latest.items():
            if row["tier"] == "hot" and row["limit_bytes"] is not None \
                    and row["bytes"] > row["limit_bytes"]:
                over_limit.append({"doc_id": doc_id, "path": row["path"],
                                   "bytes": row["bytes"], "limit_bytes": row["limit_bytes"]})
        for doc_id, roll in per_doc_roll.items():
            if not _text(roll["index_path"]):
                missing_index.append(doc_id)
        return {
            "n_docs": len(latest),
            "hot_over_limit": over_limit,
            "cold_missing_index": missing_index,
            "last_rolls": {
                doc_id: {"cold_path": roll["cold_path"], "index_path": roll["index_path"],
                         "hot_sha_before": roll["hot_sha_before"]}
                for doc_id, roll in per_doc_roll.items()
            },
            "problems": (
                [f"热件超上限：{item['doc_id']}" for item in over_limit]
                + [f"冷件缺索引：{doc_id}" for doc_id in missing_index]
            ),
        }


# ---------------------------------------------------------------------------
# 人读现状页的节检查（模板在 kernel/templates/status_page.template.md）
# ---------------------------------------------------------------------------


def _validate_status_structure(text: str, sections) -> list[str]:
    """检查一份人读现状页是否八节齐全。

    只查节标题在不在、顺序对不对；**不判断内容真假** —— 内容真假要靠证据文件。

    匹配口径：先去掉 `#` 与行首序号，**先按整串相等找**，找不到再退回子串匹配。
    这样「证据」与「证据在哪」不会被互相误配 —— 它们是两节：
    前者是「每条结论对应的关键证据摘要」，后者是「原始证据文件的链接清单」。
    """
    errors: list[str] = []
    if not isinstance(text, str) or not text.strip():
        return ["现状页是空的：八节一个都没有"]
    headings = [line.strip() for line in text.splitlines() if line.startswith("#")]
    normalised = [_normalise_heading(line) for line in headings]
    positions: list[tuple[int, int]] = []
    used: set[int] = set()
    for index, section in enumerate(sections):
        position = None
        for candidate, heading in enumerate(normalised):
            if candidate not in used and heading == section:
                position = candidate
                break
        if position is None:
            for candidate, heading in enumerate(normalised):
                if candidate in used:
                    continue
                # 子串兜底：如果这个标题正好是**另一节**的整名，不算命中。
                # 否则「证据在哪」会被当成「证据」，于是两节互相顶替、各少一节却看不出。
                if heading in sections and heading != section:
                    continue
                if section in heading:
                    position = candidate
                    break
        if position is None:
            errors.append(f"缺少第 {index + 1} 节「{section}」")
        else:
            used.add(position)
            positions.append((index, position))
    for (left_index, left_at), (right_index, right_at) in zip(positions, positions[1:]):
        if right_at < left_at:
            errors.append(
                f"节顺序不对：第 {right_index + 1} 节「{sections[right_index]}」"
                f"出现在第 {left_index + 1} 节「{sections[left_index]}」之前"
            )
    return errors


def _normalise_heading(line: str) -> str:
    """去掉 `#` 与行首序号（`1 ` / `1.` / `第1节`），保留节名。"""
    text = re.sub(r"^#+\s*", "", line).strip()
    text = re.sub(r"^第?\s*\d+\s*[.、,)]?\s*节?\s*", "", text).strip()
    return text


def validate_status_page(text: str, *, legacy: bool = False) -> list[str]:
    """研究八节及四段结构。旧页显式 legacy 只读兼容。

    带 `> SCAFFOLD:` 标记的仍是待填写骨架（占位标题齐全也会通过结构检查）⇒ 一律不能验收。
    骨架由主会话/模板生成，scribe 写完正文后删除该标记。

    ⚠️ 2026-11-26：**取消「第 3 节最多最近 3 轮」的硬上限** —— 历史按需保留（必要历史不能因为
    轮数多就被判不合规）；页长同样不设硬限。同一轮重复块的取舍由 scribe 处理，
    `status_page_notes()` 只把重复块**提示**出来，⛔ 本函数不因此报错、也不静默合并。
    """
    if isinstance(text, str) and re.search(r"(?m)^> SCAFFOLD:", text):
        return ["研究现状页仍是待填写骨架，不能验收"]
    sections = LEGACY_STATUS_SECTIONS if legacy else STATUS_SECTIONS
    errors = _validate_status_structure(text, sections)
    if errors or legacy:
        return errors
    matches = list(re.finditer(r"(?m)^##(?!#)\s+.*$", text))
    if len(matches) != 8:
        return ["研究页必须有八个二级标题"]
    bodies = [text[m.end():matches[i+1].start() if i+1 < len(matches) else len(text)].strip() for i,m in enumerate(matches)]
    for i, body in enumerate(bodies):
        if not body:
            errors.append(f"第 {i+1} 节没有内容")
    recent = bodies[2]
    if '暂无实验，未起跑' not in recent:
        blocks = re.split(r'(?m)^###\s+', recent)[1:]
        if not blocks:
            errors.append("第 3 节实验须用三级标题分块")
        for block in blocks:
            positions = [block.find(label) for label in ('假设', '判据', '设置', '结果')]
            if any(x < 0 for x in positions) or positions != sorted(positions):
                errors.append("每个实验块须按假设→判据→设置→结果组织")
            if '来源' not in block:
                errors.append("实验块缺来源")
    return errors


def status_page_notes(text: str) -> list[str]:
    """现状页的**非阻断**提示（只提示 scribe，⛔ 不当错误、⛔ 不自动合并）。

    现在只做一件事：第 3 节同一轮出现重复块时提示「同轮去重由 scribe 处理」。
    轮数 / 页长不再有硬上限，所以这里**不**报「超几轮」。
    """
    notes: list[str] = []
    if not isinstance(text, str) or not text.strip():
        return notes
    matches = list(re.finditer(r"(?m)^##(?!#)\s+.*$", text))
    if len(matches) != len(STATUS_SECTIONS):
        return notes
    recent = text[matches[2].end():matches[3].start()].strip()
    if '暂无实验，未起跑' in recent:
        return notes
    titles = [block.splitlines()[0].strip() for block in
              re.split(r'(?m)^###\s+', recent)[1:] if block.strip()]
    seen: dict[str, int] = {}
    for title in titles:
        seen[title] = seen.get(title, 0) + 1
    duplicates = sorted(title for title, count in seen.items() if count > 1)
    if duplicates:
        notes.append(
            "第 3 节同一轮出现重复块（" + "、".join(duplicates[:5])
            + "）：同一轮只留一块，去重由 scribe 处理（⛔ 本工具不自动合并、也不因此拒收）")
    return notes
