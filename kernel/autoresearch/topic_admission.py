# GENERATED-BY: DSH subagent（archive-author-12，parent archive-author-13，2026-12-07 11:49 +08:00）
# LAST-EDIT: 2026-12-12 +08:00（r111 reading-discovery：schema 1 清单发现收窄到**当前文档面**；
#            schema 2 旧固定位置、歧义/坏契约判据不变）
# PURPOSE: 专题接手准入的**核心**：内部签发的不可序列化凭据 AdmissionProof（签发 / 摘要 / 只读 / 短期 TTL /
#          签发登记表）与写事务内的 check_decision 前置复核（proof 身份、topic/session/env/generation、
#          canonical workspace_root、db 路径、TTL、reading 判词、**目标正文绑定**、原生 goal 观察 recheck）。
#          ⚠️ 凭据的边界如实说：拒绝普通 dict 与未登记对象；⛔ **不防**同一权限下直接调 `_issue_proof()`、
#          `object.__setattr__`、改模块源码或注入进程 —— 这是原实现也明确的信任边界。
#          ⚠️ 必读闸是**真实只读验证器**（唯一日志 + raw rows + 逐行覆盖），支持两种契约：
#          schema 2（原仓库，main/open、full|tail、workspace 相对）与 schema 1（公开清单，
#          **只取现行已声明义务** researcher/open/scope=full_document，显式 `path_base`，
#          经 `project_layout.discover_named_documents()` 在显式 root 的**当前文档面**唯一发现一份；
#          `temp/`、`archive/`、`历史/` 下的同名副本是临时件/历史归档，不参与判决、也不删不改）。
#          ⛔ 两套义务集合**不等价**，
#          ⛔ 不把 researcher 改写成 main，⛔ 不据此写 F8/H20 整体通过。
# ORIGIN: 原仓库 `AutoDL实验/框架/code/runtime/topic_admission.py`（714 行，sha256 见
#          .local/ws-behavior-acceptance/admission-round11/ 的 AST 差异清单）。窄搬范围：
#          L61-250 `AdmissionDenied` / `_canonical` / `_path_key` / `_canonical_path` /
#          `_db_under_source_root` / `session_key` / `normalize_session` / `align_current_session` /
#          `_gate_path`→`_contract_path` / `_required_entries` / `_verify_complete_entries`；
#          L253-304 `validate_reading_payload`；L423-521 `AdmissionProof` / `_proof_digest` / `_issue_proof`；
#          L527-556 `_native_detail`；L602-672 `check_decision`；L675-714 `admission_record`；
#          L325-413 `run_reading_gate` 的**判据**（执行方式改为复用本仓库 `reading_evidence.evaluate`）。
#          ⛔ 未搬：L307-322 `_load_gate_module`（动态 exec 原仓库脚本）。
#          ⛔ 未改原仓库任何文件、⛔ 未接 `runtime/topics.py` 的 open_session/recover/handoff。
# CUMULATIVE-DELTA: r111（2026-12-12）：修 r107 只读复现到的真实 ws 阻塞 ——
#          `temp/behavior_acceptance/post-entry-20261206-round2/` 预存同名旧清单让
#          `inspect_required_reading()` 被 `reading-contract-ambiguous` 拒（改前字节同样拒，
#          即预存阻塞，不是那次 patch 引入）。`_locate_contract()` 的 schema 1 发现改用
#          `project_layout.discover_named_documents()`：仍委托 `_named_documents()` 做全集枚举，
#          再按**相对 root** 的路径段排除 `temp/` `archive/` `历史/`（现行项目规则里的临时件与
#          历史归档，见 `project/temp/README.md`、`project/DOC_DESIGN.md` §6、
#          实验记录 README §2、根 `AGENTS.md`）⇒ 历史/临时副本不再成为「当前契约」，
#          但 ⛔ 不删不改真实旧证据、⛔ 不按 mtime 挑、⛔ 不按目录优先猜、⛔ 不按 root 祖先名排除
#          （root 位于系统 Temp 下照常）。两份**活跃**清单（默认位置 + 自定义活跃位置）仍
#          ambiguous；只剩历史副本 ⇒ `reading-contract-unavailable`（不回退到历史）；
#          schema 2 旧固定位置、绝对/外部/symlink/坏 JSON/缺 path_base 判据一字未改；
#          `_named_documents()` / `_documents()` 的通用口径（安装、链接校验、`_validate_reading_plans`）
#          未动。⛔ 未部署、未动真实 ws。
#          round29（2026-12-09 18:00）：`_native_detail()` 在 goal-null 时不再把缺必填
#          `max_goal_rounds` 的 create_goal 放进看似可执行的 `next_native_tools`（该列表只留 `get_goal`），
#          改以 `detail.pending_native_tool`（`executable:false`、`blocked_on`/`required_arguments` 标
#          `max_goal_rounds`、`suggested_arguments.objective` 为原文逐字）单列；②步补预算口径
#          （正安全整数、按真人任务要求与任务设置、可依已有资源边界；本入口无预算输入、
#          不替调用方填固定值、不设默认轮数）。⛔ 只是提示语义：⛔ 不改准入/全文比对/预算判据/H20 研究判据。
#          round16（2026-12-07 13:04）：闭合已证实缺口「goal marker 正确但正文不是专题库
#          生成文本也能准入」：
#          ① `prepare_admission()` 用既有 `topic_objective.read_topic_objective()` **只读**真实专题行，
#             以同一份 `build_objective()` 生成期望 objective；调用方 topic dict 只用于对账
#             （objective/criteria/status 必须与 DB 行一致 ⇒ `topic-row-mismatch`），⛔ 不拿调用方正文当来源；
#          ② `verify_native_goal()` 返回的**完整** objective 与期望文本**逐字**比较，不同即
#             `goal-objective-mismatch` 结构化拒绝（detail 明写 marker_matched，⛔ 不把首 marker 等同全文；
#             ⛔ 不自动填 `max_goal_rounds`、⛔ 不另建 goal）；
#          ③ proof 增加 `objective_json` 快照并纳入 `_proof_digest()`；`_issue_proof(objective=…)` 为**必填**；
#          ④ `check_decision(…, conn=…)` 新增**必填**事务连接：用当前专题行 + 纯函数 `build_objective()`
#             重算并逐字复核（`admission-objective-changed` / `admission-schema-missing` /
#             `admission-topic-missing|ambiguous|changed` / `admission-connection-mismatch`）；
#             `runtime/topics.py::_check_admission()` 传的就是写事务的 conn，replay 分支同样复核。
#             `version` 只作诊断（无关字段编辑不误拒）；`status/generation/schema` 各有明确边界。
#          round15（2026-12-07 12:29）：契约适配层新增 schema 1 支持（父委托范围）：
#          ① `_locate_contract()`：schema 2 认旧固定位置（`<root>/AutoDL实验/框架/contracts/`），
#             **其它 schema（含公开 schema 1，即使在默认位置）**一律用既有
#             `project_layout._named_documents()` 在显式 root 发现唯一 `reading_required.json`，
#             0 份 / 多份 / 越界都拒（r111 起改由 `discover_named_documents()` 在**当前文档面**
#             发现，见 CUMULATIVE-DELTA 首条）；
#          ② schema 1 严格解析（role=researcher、phase=open、scope=full_document；anchor 只作导航
#             ⛔ 不缩范围；空/重复/未知键/坏 scope 拒）、`path_base` 必填（workspace|framework；
#             缺或非法 ⇒ `reading-contract-path-base-missing`，⛔ 不静默猜基准），framework 基准 =
#             清单自身 `parent.parent`；所有路径规范化成 workspace 相对并强制包含 root（`../` 允许但不得逃逸）；
#          ③ proof 增加 `contract_json` 快照（schema/role/phase/path_base/manifest 相对路径/SHA/义务 id 集合），
#             `check_decision()` 事务内重算 manifest SHA（`admission-contract-changed` /
#             `admission-contract-missing`），⛔ 准备后换契约不放行；`_issue_proof()` 契约快照为必填，⛔ 无后门；
#          ④ `validate_reading_payload(..., role=...)`：只有角色词汇不同（schema 1 = researcher），
#             其余判据一字未改；`admission_record()` 显式带契约来源与 `equivalence`（等价未证）。
#          round13（2026-12-07 12:01）：`run_reading_gate` 从「固定拒绝」换成真实只读验证器：
#          契约只认原 schema 2（main/open，`full:true` 或 `tail_lines` 正整数，坏形态/重复/未知键/无条目一律拒）；
#          会话日志走 `native_goal_evidence.resolve_unique_log()` + `_host()._decode()`（raw rows，
#          ⛔ 不用 normalized `session()`、⛔ 不接受外部 host/log/root 覆盖、⛔ 不自动重试），
#          核 header 唯一 / version=4 / id=当前会话 / cwd=显式 workspace、stat 前后不一致即不可判；
#          覆盖判定复用 `reading_evidence.evaluate`，产出原 `validate_reading_payload` 接受的
#          role=main/phase=open/session/entries 结构；`unreadable` 与判红分开（缺件/坏契约/坏日志 = 不可读）。
#          生产入口恢复原 required→gate→完整性→native→proof 顺序；`READING_VERIFIER_AVAILABLE` 改为 True。
#          历史（round11/12）：proof 核心移植 + 父复核三处收紧（显式绝对路径 / symlink loop 结构化拒绝 /
#          去掉「不可伪造」的过度声明）；⛔ 未放宽任何一格：普通 dict / 过期 / 跨 topic·session·env·
#          generation·root·db 一律拒；proof 仍需 `reading.ok is True`。
"""专题接手准入核心（proof 签发 + 写事务前置复核 + 真实只读必读闸）。

✅ 已移植并**逐字保留判据**：
  ① session 必须是完整 uuid 且与环境 `DSH_SESSION_ID` 一致（`SESSION_RE` / `session_key` / `align_current_session`）；
  ② db 必须在调用方显式给的 canonical `workspace_root` 之内，且不等于 root 本身；两个路径都**必须先过
     「非空 str + 绝对路径」**再 resolve（⛔ 不按 cwd 解析、⛔ 不 fallback 默认位置；symlink loop 结构化拒绝）；
  ③ proof 的内部签发路径 `_issue_proof()`：`__slots__` + 拒 `__setattr__` + 拒 pickle/JSON +
     `weakref.WeakSet` 签发登记 + sha256 字段摘要 + 120s TTL；`check_decision()` 只认**已登记**对象。
     ⚠️ 这是**不可序列化的内部凭据**，不是密码学凭据：⛔ 不防同一权限者直接调 `_issue_proof()`、
     `object.__setattr__` 改字段、改模块源码或注入进程 —— 与原实现的信任边界一致；
  ④ `check_decision()` 是写事务**内**的前置复核（**必填** `conn` = 当前写事务连接）：proof 身份 / 摘要 /
     topic / session / env 会话 / generation / canonical root / db 路径 / TTL / reading 判词 /
     **目标正文绑定（读当前专题行重算，逐字比）** / 原生 goal 观察 recheck，任一不符即拒；
  ⑤ `run_reading_gate()` 是真实只读验证器：唯一会话日志 → raw rows（真实 Node 解压）→ header/cwd/seq 核验
     → `reading_evidence.evaluate()` 逐行覆盖 → 原判词结构（不可读 ≠ 判红）。

❌ 本轮**仍未做**（因此不能说「公开流程已通过」）：
  · **只做「现行已声明义务」的适配**：schema 1 只取 role=researcher/phase=open 的条目，形态按
    清单逐条声明（默认 `scope=full_document`；唯一显式例外是 `scope=tail_lines` 的专题现状页），
    路径里的 `{topic}` 按当前专题 id 替换。⛔ 不在这里另列固定 id 清单（以
    `kernel/contracts/reading_required.json` 为唯一住所），⛔ 不声明与源 schema 2 的 8 条等价
    （`equivalence='not-proven-vs-source-schema2-eight'`）。
  · **公开契约的其它角色/阶段**（plan/review/monitor/close/write/lesson）本轮不判、不代裁。
  · ⚠️ 目标正文的来源边界：`topic_objective.TOPIC_ID_RE` 只接受 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`
    （不含点、≤64）。本模块的 `TOPIC_RE` 仍按原准入判据允许点，但**带点的 id 拿不到库生成目标**
    ⇒ prepare 以 `topic-id-unsupported` 拒绝（⛔ 不扩观察者解析面、⛔ 不改写 ID）。

⚠️ 这是**绑定前的一次观察要求**，不是 live/current armed 证明；记录字段是
    `observed_at_ms` / `ttl_seconds` / `turn` / `step` / `result_seq` / `call_id` /
    `returned_activation` / `state='observed_armed_at_return'`。⛔ 不用 `liveVerified`。
⚠️ 本模块不写任何专题库、不调用 goal API、不发网络请求、不读 profile。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import time
import weakref
from datetime import datetime, timezone
from pathlib import Path

try:
    from . import native_goal_evidence
except ImportError:  # pragma: no cover
    import native_goal_evidence

try:
    from .native_goal_evidence import NativeGoalError, NativeGoalEvidence
except ImportError:  # pragma: no cover
    from native_goal_evidence import NativeGoalError, NativeGoalEvidence

try:
    from . import reading_evidence
except ImportError:  # pragma: no cover
    import reading_evidence

try:
    from . import project_layout
except ImportError:  # pragma: no cover
    import project_layout

from .topic_objective import (  # noqa: E402 - 只复用纯文本算法与 marker，不复制第二份
    TopicObjectiveError,
    marker_for,
)
from .topic_objective import build_objective as _topic_build_objective  # noqa: E402
from .topic_objective import read_topic_objective as _read_topic_objective  # noqa: E402

#: 专题 id 形状：原 `topic_admission.TOPIC_RE`（L48）**逐字**保留，允许点。
#: ⚠️ 公开 `topic_objective.TOPIC_ID_RE` 是 `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`（不含点），
#:    那是**它自己的入口形状**（求交集于观察者 objective 解析正则）。本模块⛔ 不扩大也不缩小公开规则：
#:    这里用的是原准入判据，含点的 id 在本模块仍合法；两者差异已在 round11 简报如实列出。
TOPIC_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$')
SESSION_RE = re.compile(
    r'^(?:session-)?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-'
    r'[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$')
PROOF_TTL_SECONDS = 120.0
READING_STATES = frozenset(('GREEN', 'MISSING', 'PARTIAL'))

#: 本轮**支持**的必读契约 schema：2 = 原仓库（main/open、full|tail_lines、workspace 相对）；
#: 1 = 公开仓库的现行清单（researcher/open、scope=full_document、显式 path_base）。
#: ⛔ 不把 schema 1 的角色改写成 main，⛔ 不把两者的义务集合说成等价。
READING_CONTRACT_SCHEMAS = frozenset((1, 2))
#: 必读闸能力现状：**验证器已实现**（复用 `reading_evidence.evaluate` + 真实宿主日志）。
#: ⚠️ 「模块可用」≠「公开契约已适配」：本轮只支持公开 schema 1 的**现行已声明义务**。
READING_VERIFIER_AVAILABLE = True
#: 契约 schema 不支持时的拒绝码（⛔ 不许当成「没有必读项」或假绿）。
READING_CONTRACT_UNSUPPORTED = 'reading-contract-unsupported'
#: schema 1 契约**缺** `path_base`（旧清单 / 迁移未做）：⛔ 不静默按某个基准猜，给迁移缺口。
READING_CONTRACT_PATH_BASE_MISSING = 'reading-contract-path-base-missing'
#: 每个 schema 要求的路径基准形态（schema 2 保持旧行为：workspace 相对，允许省略声明）。
READING_PATH_BASES = frozenset(('workspace', 'framework'))
#: schema → (契约角色, 阶段)。schema 1 用公开清单自己的角色词汇（researcher），不伪装成 main。
CONTRACT_ROLE_BY_SCHEMA = {1: 'researcher', 2: 'main'}


class AdmissionDenied(RuntimeError):
    """接手准入拒绝；detail 可带 next_native_tools/objective。"""

    def __init__(self, code, reason, *, detail=None, reading=None, goal=None):
        super().__init__(f'{code}: {reason}')
        self.code = code
        self.reason = reason
        self.detail = detail
        self.reading = reading
        self.goal = goal

    def as_dict(self):
        out = {'ok': False, 'code': self.code, 'reason': self.reason}
        if self.detail is not None:
            out['detail'] = self.detail
        if self.reading is not None:
            out['reading'] = self.reading
        if self.goal is not None:
            out['goal'] = self.goal
        return out


def _canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True,
                      separators=(',', ':'), allow_nan=False)


def _path_key(value):
    try:
        return os.path.normcase(os.path.normpath(str(Path(value).resolve())))
    except (OSError, TypeError, ValueError):
        return ''


def _canonical_path(value, name):
    """canonical 化一个**调用方显式给出的绝对**路径。

    ⚠️ 本轮承诺「显式绝对、不 fallback cwd」：所以在 `resolve()` 之前先判 `is_absolute()`，
    相对路径直接拒绝 —— 否则 `Path('x').resolve()` 会悄悄按 cwd 解析，等于替调用方猜路径。
    `Path.resolve()` 在符号链接环（symlink loop）上抛 `RuntimeError`；这里映射成结构化拒绝，
    ⛔ 不回退到字符串拼接/未解析路径。
    """
    if not isinstance(value, str) or not value.strip():
        raise AdmissionDenied(f'{name}-invalid', f'{name} 必须是非空路径')
    try:
        raw = Path(value)
        absolute = raw.is_absolute()
    except (OSError, ValueError) as exc:
        raise AdmissionDenied(f'{name}-invalid', f'{name} 无法解析：{exc}') from exc
    if not absolute:
        raise AdmissionDenied(
            f'{name}-invalid',
            f'{name} 必须是绝对路径（收到相对路径 {value!r}）：⛔ 不按 cwd 解析、⛔ 不 fallback 默认位置')
    try:
        path = raw.resolve()
    except RuntimeError as exc:  # 符号链接环；resolve 自己判不了
        raise AdmissionDenied(
            f'{name}-invalid', f'{name} 无法解析（可能是符号链接环）：{exc}') from exc
    except (OSError, ValueError) as exc:
        raise AdmissionDenied(f'{name}-invalid', f'{name} 无法解析：{exc}') from exc
    return str(path), _path_key(path)


def _db_under_workspace_root(workspace_root, db_path):
    """db 必须在调用方显式给的 workspace_root 内；proof 只认 canonical root/db。

    原实现（`_db_under_source_root`，L105-118）把 root 固定成源码安装根；本仓库根不是用户工作区，
    所以 root 改成**显式必填参数**，判据（同一盘 / 必须在 root 内 / 不许等于 root 本身）一字未改。
    """
    display, key = _canonical_path(db_path, 'db_path')
    root_display, root_key = _canonical_path(workspace_root, 'workspace_root')
    try:
        common = os.path.commonpath([root_key, key])
    except ValueError as exc:
        raise AdmissionDenied('db-outside-root',
                              f'db_path 与 workspace_root 不在同一个盘：{display}') from exc
    if common != root_key or key == root_key:
        raise AdmissionDenied(
            'db-outside-root',
            f'db_path 必须位于 workspace_root 内：{display}（root={root_display}）')
    return display, root_display


# --------------------------------------------------------------------------- session


def session_key(value):
    if not isinstance(value, str):
        return ''
    text = value.strip()
    if text[:8].lower() == 'session-':
        text = text[8:]
    return text.lower()


def normalize_session(value, *, field='session'):
    if not isinstance(value, str) or not value.strip():
        raise AdmissionDenied('session-missing', f'{field} 必须是非空完整 uuid')
    text = value.strip()
    match = SESSION_RE.match(text)
    if match is None:
        raise AdmissionDenied('session-invalid',
                              f'{field} 不是完整 uuid（可带 session- 前缀）：{text!r}')
    return match.group(1)


def align_current_session(env, target):
    env = dict(os.environ if env is None else env)
    raw = env.get('DSH_SESSION_ID')
    if not isinstance(raw, str) or not raw.strip():
        raise AdmissionDenied('session-context-missing',
                              '环境变量 DSH_SESSION_ID 为空：无法证明当前会话')
    current = normalize_session(raw, field='DSH_SESSION_ID')
    target_norm = normalize_session(target, field='session')
    if session_key(current) != session_key(target_norm):
        raise AdmissionDenied(
            'session-mismatch',
            f'DSH_SESSION_ID（{session_key(current)}）与要绑定的 session'
            f'（{session_key(target_norm)}）不是同一个：⛔ 不许冒名绑定')
    return target_norm


# --------------------------------------------------------------------------- 目标文本


def build_objective(topic_id, objective='', completion_criteria=''):
    """原 `build_objective()`（L167-184）：复用 `topic_objective` 的同一份纯文本算法。

    ⛔ 不复制第二份实现；只把 `TopicObjectiveError` 换成 `AdmissionDenied`（code 原样保留）。
    """
    try:
        return _topic_build_objective(topic_id, objective, completion_criteria)
    except TopicObjectiveError as exc:
        raise AdmissionDenied(exc.code, exc.message) from exc


# --------------------------------------------------------------------------- 目标绑定
#
# 缺口（父已证实）：`verify_native_goal()` 只核 `objective.startswith(marker)`，
# 调用方 topic dict 里的正文只用来拼「建议文本」，从不与 `get_goal` 返回的**完整** objective 比较
# ⇒ 「marker 正确、正文不是专题库生成文本」也能准入。
#
# 本轮闭环：goal objective 的正文**唯一**来源是专题库（`topic_objective.read_topic_objective()`，
# 复用同一份 `build_objective()` 算法）。prepare 把 native 返回的完整 objective 与它**逐字**比较；
# 签发的 proof 绑定这份快照；写事务内用**当前事务的 conn** 读出当前专题行、重算并逐字复比。
# ⛔ 不新建原生工具、⛔ 不重建 goal、⛔ 不改预算、⛔ 不 resume、⛔ 不写库。

#: 目标文本来源标识（写进 proof 快照与判词，便于事后核「这段正文是哪来的」）。
OBJECTIVE_SOURCE = 'topic-objective'
OBJECTIVE_READER = 'kernel.autoresearch.topic_objective.read_topic_objective'
#: native goal 的**完整** objective 与专题库生成文本逐字不同（marker 相同不算）。
GOAL_OBJECTIVE_MISMATCH = 'goal-objective-mismatch'
#: 调用方给的 topic dict 与真实专题行在**目标相关字段**上不一致（防伪造行绕过真实 DB）。
TOPIC_ROW_MISMATCH = 'topic-row-mismatch'
#: 写事务内当前专题行重算出的目标文本已不是签发时绑定的那一份（准备后改正文/标准）。
ADMISSION_OBJECTIVE_CHANGED = 'admission-objective-changed'
#: 写事务内当前专题行的状态/id 已变（签发时是 active）。
ADMISSION_TOPIC_CHANGED = 'admission-topic-changed'
#: 写事务内当前专题库缺 topics 表/缺复核必需列（⛔ 不补、不迁移、不按缺列当空值）。
ADMISSION_SCHEMA_MISSING = 'admission-schema-missing'
#: 写事务内按精确 id 找不到唯一专题行。
ADMISSION_TOPIC_MISSING = 'admission-topic-missing'
ADMISSION_TOPIC_AMBIGUOUS = 'admission-topic-ambiguous'
#: 复核连接不是同一个专题库（或证明不了）⇒ ⛔ 不用别的连接/内存库冒充当前事务的库。
ADMISSION_CONNECTION_MISMATCH = 'admission-connection-mismatch'
#: proof 没有绑定专题库生成的目标文本（⛔ 没有「没绑定就跳过正文复核」的路径）。
ADMISSION_OBJECTIVE_UNBOUND = 'admission-objective-unbound'

#: 目标绑定快照的完整键集合（多一个/少一个都当坏快照；⛔ 不静默丢字段）。
_OBJECTIVE_SNAPSHOT_KEYS = frozenset((
    'source', 'reader', 'topic_id', 'db_status', 'db_version',
    'db_objective', 'db_completion_criteria', 'objective',
    'objective_sha256', 'used_fallback'))
#: 事务内复核**必需**的 topics 列（与 `topic_objective.REQUIRED_TOPIC_COLUMNS` 同源 + generation）。
_CURRENT_TOPIC_COLUMNS = ('id', 'status', 'version', 'objective', 'completion_criteria', 'generation')


def _sha256_text(value):
    return hashlib.sha256(value.encode('utf-8')).hexdigest()


def _read_db_topic_objective(workspace_root, db_path, topic_id):
    """只读一次**真实专题库**，拿规范 goal objective 文本（`[观察者] 专题：<topic>。…`）。

    ⛔ 不接收调用方正文、⛔ 不建库/不写库/不建 -wal/-shm：整条只读边界复用既有
    `topic_objective.read_topic_objective()`（同一份 `build_objective()` 算法、同一套
    WAL sidecar / 缺表缺列 / 精确 id / status 判据）。失败码**原样保留**并在 detail 标出来源：
    `database-missing` / `schema-missing-table` / `schema-missing-column` / `topic-not-found` /
    `topic-status-unusable` / `topic-id-unsupported` / `topic-ambiguous` …
    """
    try:
        reading = _read_topic_objective(workspace_root, db_path, topic_id)
    except TopicObjectiveError as exc:
        raise AdmissionDenied(
            exc.code, f'专题库没有可绑定的目标文本：{exc.message}',
            detail={'objective_source': OBJECTIVE_SOURCE,
                    'objective_reader': OBJECTIVE_READER,
                    'topic_objective_code': exc.code}) from exc
    except AdmissionDenied:
        raise
    except Exception as exc:  # noqa: BLE001 - 读不到就说读不到，⛔ 不返回成功空目标
        raise AdmissionDenied(
            'objective-unreadable',
            f'读专题目标失败：{type(exc).__name__}: {exc}',
            detail={'objective_source': OBJECTIVE_SOURCE,
                    'objective_reader': OBJECTIVE_READER}) from exc
    return reading


def _bind_objective(topic_id, reading):
    """把只读生成结果转成 proof 绑定的快照（只有身份与文本，⛔ 不含 native 返回值）。

    形状不全/坏类型/被改过（sha 对不上）一律拒 —— 绑定不是「可选诊断」，是准入判据的一部分。
    """
    if not isinstance(reading, dict):
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              '目标绑定必须是专题库只读生成的 dict')
    db_topic = reading.get('topic_id')
    if not isinstance(db_topic, str) or db_topic != topic_id:
        raise AdmissionDenied(
            TOPIC_ROW_MISMATCH,
            f'只读生成结果的 topic_id（{db_topic!r}）与请求 {topic_id!r} 不是逐字相等')
    if reading.get('status') != 'active':
        raise AdmissionDenied(
            'topic-not-open',
            f'专题状态是 {reading.get("status")!r}，不是 active：⛔ 不按 paused/终态生成可准入目标')
    db_objective = reading.get('db_objective')
    db_criteria = reading.get('db_completion_criteria')
    objective = reading.get('objective')
    if not isinstance(db_objective, str) or not isinstance(db_criteria, str):
        raise AdmissionDenied(
            'topic-row-invalid',
            '专题行的 objective / completion_criteria 必须是文本（⛔ 不把 NULL/坏类型当空值）')
    if not isinstance(objective, str) or not objective:
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND, '专题库生成的目标文本必须是非空字符串')
    given_sha = reading.get('objective_sha256')
    if given_sha is not None and given_sha != _sha256_text(objective):
        # 只读入口正常路径不带这个字段；带了就必须自洽（防止拼出「文本与 sha 不一致」的快照）。
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              '只读生成结果的目标文本与它自己的 sha256 对不上')
    snapshot = {
        'source': OBJECTIVE_SOURCE,
        'reader': OBJECTIVE_READER,
        'topic_id': db_topic,
        'db_status': reading.get('status'),
        'db_version': reading.get('version'),
        'db_objective': db_objective,
        'db_completion_criteria': db_criteria,
        'objective': objective,
        'objective_sha256': _sha256_text(objective),
        'used_fallback': bool(reading.get('used_fallback')),
    }
    if type(snapshot['db_version']) is not int or snapshot['db_version'] < 0:
        raise AdmissionDenied(
            'topic-version-invalid',
            f'专题行 version 必须是非负整数（收到 {snapshot["db_version"]!r}）：⛔ 不猜、不按 0 处理')
    return snapshot


def _validated_objective_snapshot(topic_id, objective):
    """`_issue_proof()` 的绑定校验：缺字段/坏类型/跨 topic/坏 sha 一律拒（⛔ 无免绑定默认）。"""
    if not isinstance(objective, dict):
        raise AdmissionDenied(
            ADMISSION_OBJECTIVE_UNBOUND,
            'proof 必须绑定专题库生成的目标文本快照（⛔ 不提供「没绑定」的后门）')
    unknown = sorted(set(objective) - _OBJECTIVE_SNAPSHOT_KEYS)
    if unknown:
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              f'目标绑定快照含未知键：{unknown}')
    missing = sorted(_OBJECTIVE_SNAPSHOT_KEYS - set(objective))
    if missing:
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              f'目标绑定快照缺字段：{missing}')
    if objective.get('topic_id') != topic_id:
        raise AdmissionDenied(
            TOPIC_ROW_MISMATCH,
            f'目标绑定快照的 topic_id（{objective.get("topic_id")!r}）不是 {topic_id!r}')
    text = objective.get('objective')
    if not isinstance(text, str) or not text:
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND, '目标绑定快照缺非空 objective 文本')
    if objective.get('objective_sha256') != _sha256_text(text):
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              '目标绑定快照的 objective 与 objective_sha256 不一致')
    return dict(objective)


def _require_topic_dict_matches_db(topic, reading):
    """prepare 的 topic dict 必须与**真实专题行**在目标相关字段上一致。

    ⛔ 这是防「调用方伪造 topic dict 绕过真实 DB」：期望目标文本只从 DB 行生成，dict 的
    `objective` / `completion_criteria` / `status` 只用来对账；不一致就结构化拒绝。
    `version` 只作诊断记录、**不作判据**（无关字段编辑也会 +1，⛔ 不因此误拒）；
    `generation` 不在只读生成结果里 ⇒ 由写事务按当前行复核（见 `check_decision`）。
    """
    db_status = reading.get('status')
    if topic.get('status') != 'active' or db_status != 'active':
        raise AdmissionDenied(
            'topic-not-open',
            f'专题状态必须是 active（dict={topic.get("status")!r} · db={db_status!r}）')
    for name, db_name in (('objective', 'db_objective'),
                          ('completion_criteria', 'db_completion_criteria')):
        given = topic.get(name, '')
        actual = reading.get(db_name)
        if not isinstance(given, str) or given != actual:
            raise AdmissionDenied(
                TOPIC_ROW_MISMATCH,
                f'调用方给的 topic.{name} 与专题库当前行不一致：⛔ 不拿调用方正文当目标来源',
                detail={'objective_source': OBJECTIVE_SOURCE,
                        'objective_reader': OBJECTIVE_READER,
                        'field': name,
                        'given_sha256': _sha256_text(given if isinstance(given, str) else ''),
                        'db_sha256': _sha256_text(actual if isinstance(actual, str) else ''),
                        'db_version': reading.get('version')})
    return True


def _goal_objective_mismatch_detail(*, topic_id, binding, returned):
    """正文不一致的**结构化**判词：贴预期/实际与 sha，并写清只能由真人决定的修法。"""
    expected = binding['objective']
    returned_text = returned if isinstance(returned, str) else None
    return {
        'objective_source': OBJECTIVE_SOURCE,
        'objective_reader': OBJECTIVE_READER,
        'topic_id': topic_id,
        'db_status': binding.get('db_status'),
        'db_version': binding.get('db_version'),
        'expected_objective': expected,
        'returned_objective': returned,
        'expected_sha256': _sha256_text(expected),
        'returned_sha256': _sha256_text(returned_text) if returned_text is not None else None,
        'expected_chars': len(expected),
        'returned_chars': len(returned_text) if returned_text is not None else None,
        # 如实标注：这条拒绝正是「marker 对、正文不对」；marker 相同**不等于**全文相同。
        'marker_matched': (returned_text is not None
                           and returned_text.startswith(marker_for(topic_id))),
        'requires_direct_human': True,
        'next_native_tools': [{'name': 'get_goal', 'arguments': {}}],
        # 预算诊断：`max_goal_rounds` 是 create_goal 的必填项 —— 沿用既有 goal 的额度，或按现行
        # 预算策略取当前真人给的值；本轮⛔ 不代填、⛔ 不给默认额度。
        'max_goal_rounds': {
            'value': None,
            'source': 'existing-goal-budget-or-current-human-budget',
            'note': '必填项，但本轮不代填：优先沿用既有 goal 的 max_goal_rounds，否则按现有预算策略取值',
        },
        'how_to_fix_objective': [
            '⛔ 不要新建同专题 goal：那会顶掉可复用的那个并伪造「目标来自专题库」的来源。',
            '先 `get_goal` 核对该 goal 的 objective 与 phase/activation/额度；本入口只报事实，不代改。',
            '若这个 goal 本就是这个专题的观察者 goal ⇒ 是否用 `update_goal`（action=edit，'
            'objective 用 expected_objective 原文）由**真人**在当前回合决定；⛔ 模型不自行改目标。',
            '需要新建/改 `create_goal` 时，`max_goal_rounds` 是必填项：沿用既有 goal 的额度，'
            '或按现行预算策略取当前真人给的额度；⛔ 不自动填、⛔ 不给默认值，没有可用额度就停在该步。',
            '若原生 goal 属于别的专题（marker 对但正文不是本专题库生成的）⇒ 由真人决定是否重建，'
            '本入口⛔ 不代建、⛔ 不 resume。',
        ],
    }


# --------------------------------------------------------------------------- 必读闸


def _gate_path(workspace_root):
    """原闸位置（**仅作来源标注**）：本仓库不再执行它，判据已由只读验证器承担。"""
    return Path(workspace_root) / 'AutoDL实验' / '框架' / 'code' / 'gates' / 'gate_reading.py'


def _contract_path(workspace_root):
    """原契约位置（L195 逐字保留）：`<root>/AutoDL实验/框架/contracts/reading_required.json`。

    schema 2 的旧行为：只要这个位置有契约就按它判（条目 `role=main`/`phase=open`、路径 workspace 相对）。
    公开 schema 1 不在这个位置，走 `_locate_contract()` 的显式发现（见下）。
    """
    return Path(workspace_root) / 'AutoDL实验' / '框架' / 'contracts' / 'reading_required.json'


#: 各 schema 条目的合法键（多一个都当坏契约；⛔ 不静默忽略不认识的键）。
_CONTRACT_ENTRY_KEYS = {
    2: frozenset(('id', 'role', 'phase', 'path', 'full', 'tail_lines', 'why')),
    1: frozenset(('id', 'role', 'phase', 'path', 'anchor', 'why', 'scope', 'tail_lines')),
}
#: 各 schema 顶层允许的键。schema 2 也接受 `path_base`，但只允许省略或 `workspace`
#: （显式写别的值由 `_load_contract()` 给 `reading-contract-unsupported`，不是静默忽略）。
_CONTRACT_TOP_KEYS = {
    2: frozenset(('schema', 'path_base', '_note', 'entries')),
    1: frozenset(('schema', 'path_base', '_note', 'entries')),
}
#: 绝对路径形态（⛔ 契约里的 path 必须是相对路径）。
_ABS_WINDOWS = re.compile(r'^[A-Za-z]:[\\/]')


def _manifest_sha256(raw):
    return hashlib.sha256(raw).hexdigest()


def _legacy_schema2_contract(path):
    """旧固定位置**只有确实是 schema 2** 时才沿用固定行为；读不了/解析不了/别的 schema 都不算。

    ⚠️ 默认中文安装会把**公开 schema 1** 放在同一个路径上 ⇒ 这里必须先核 schema，
    否则会以「路径巧合」跳过「唯一当前契约」的显式发现（父复核点）。
    """
    try:
        data = json.loads(path.read_bytes().decode('utf-8-sig'))
    except (OSError, UnicodeDecodeError, ValueError):
        return False
    return isinstance(data, dict) and data.get('schema') == 2


def _locate_contract(workspace_root):
    """定位**当前**必读契约：schema 2 认旧固定位置，其余在「当前文档面」里唯一发现。

    - schema 2（原仓库布局）：`<root>/AutoDL实验/框架/contracts/reading_required.json` 存在即为它
      （旧行为保留，不看别处）。
    - 其它（含公开 schema 1，**即使它就落在默认位置**）：在显式 root 的**当前文档面**里发现唯一
      `reading_required.json`（`project_layout.discover_named_documents()`：`temp/`、`archive/`、
      `历史/` 里的同名副本是临时件 / 历史归档，按现行项目规则**不是现行契约** —— 它们既不改名
      也不删除，只是不参与「当前」判决）；0 份或多份一律拒（歧义不挑），再核它是不是合法
      UTF-8 JSON 对象。
    ⛔ 不猜 cwd、⛔ 不读外部 manifest / host / log 覆盖、⛔ 不接受调用方指定路径；
    ⛔ 不按 mtime 挑最新、⛔ 不按目录优先猜一个、⛔ 不为凑唯一删改真实历史证据。
    """
    root_display, root_key = _canonical_path(workspace_root, 'workspace_root')
    legacy = _contract_path(root_display)
    if legacy.is_file() and not legacy.is_symlink() and _legacy_schema2_contract(legacy):
        candidates = [legacy]
    else:
        candidates = project_layout.discover_named_documents(
            root_key, project_layout.READING_PLAN_NAME)
    if not candidates:
        raise AdmissionDenied(
            'reading-contract-unavailable',
            f'没有发现必读清单 {project_layout.READING_PLAN_NAME}：{root_key}'
            '（temp/archive/历史 下的副本是临时件 / 历史归档，不算现行契约）')
    if len(candidates) > 1:
        raise AdmissionDenied(
            'reading-contract-ambiguous',
            f'{root_key} 下有 {len(candidates)} 份必读清单：'
            + ' · '.join(str(item) for item in candidates)
            + '（⛔ 不挑一份、⛔ 不按 mtime 选最新）')
    path = candidates[0]
    try:
        resolved = path.resolve()
    except (OSError, RuntimeError, ValueError) as exc:
        raise AdmissionDenied('reading-contract-unavailable',
                              f'必读清单路径不可解析：{path}（{type(exc).__name__}）') from exc
    if not resolved.is_relative_to(root_key):
        raise AdmissionDenied('reading-contract-unavailable',
                              f'必读清单越出工作区：{resolved}')
    try:
        raw = resolved.read_bytes()
    except OSError as exc:
        raise AdmissionDenied('reading-contract-unavailable',
                              f'必读契约不可读：{resolved}（{type(exc).__name__}）') from exc
    try:
        data = json.loads(raw.decode('utf-8-sig'))
    except (UnicodeDecodeError, ValueError) as exc:
        raise AdmissionDenied('reading-contract-unavailable',
                              f'必读契约不是合法 UTF-8 JSON：{resolved}（{exc}）') from exc
    if not isinstance(data, dict):
        raise AdmissionDenied('reading-contract-unavailable', f'必读契约不是对象：{resolved}')
    return {'path': resolved, 'relative': resolved.relative_to(root_key).as_posix(),
            'data': data, 'sha256': _manifest_sha256(raw)}


def _resolve_contract_path(raw, *, base_dir, root_key, entry_id, manifest_rel):
    """把契约里的路径规范成 **workspace 相对**并强制包含在 root 内。

    允许 `../`（框架基准下通向同一工作区的 `WAITING.md` 之类），但真实路径必须仍在 root 内：
    ⛔ 绝对路径、⛔ 逃逸、⛔ 指向不存在/非文件一律拒。
    """
    if not isinstance(raw, str) or not raw.strip():
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 {entry_id} 缺非空 path')
    text = raw.strip().replace('\\', '/')
    if '\x00' in text or text.startswith('/') or _ABS_WINDOWS.match(text):
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 {entry_id} 必须是相对路径：{raw!r}')
    try:
        resolved = (Path(base_dir) / text).resolve()
    except (OSError, RuntimeError, ValueError) as exc:
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 {entry_id} 路径不可解析：{raw!r}'
                              f'（{type(exc).__name__}）') from exc
    if not resolved.is_relative_to(root_key):
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 {entry_id} 越出工作区：{raw!r}')
    if not resolved.is_file():
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 {entry_id} 指向的文件不存在：{raw!r}')
    return resolved.relative_to(root_key).as_posix()


def _parse_schema2(data, *, manifest_rel, base_dir, root_key, topic):
    """原 schema 2：main/open、`full: true` 或 `tail_lines` 正整数、workspace 相对、`{topic}` 替换。"""
    entries = data.get('entries')
    if not isinstance(entries, list) or not entries:
        raise AdmissionDenied('reading-contract-unavailable', f'必读契约没有 entries：{manifest_rel}')
    out, seen = [], set()
    for index, entry in enumerate(entries):
        if not isinstance(entry, dict):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 不是对象')
        unknown = sorted(set(entry) - _CONTRACT_ENTRY_KEYS[2])
        if unknown:
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 含未知键：{unknown}')
        if entry.get('role', 'main') != 'main' or entry.get('phase', 'open') != 'open':
            continue
        entry_id, rel = entry.get('id'), entry.get('path')
        if not isinstance(entry_id, str) or not entry_id.strip():
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 缺非空 id')
        if not isinstance(rel, str) or not rel.strip():
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id!r} 缺非空 path')
        if entry_id in seen:
            raise AdmissionDenied('reading-contract-unavailable', f'必读契约 id 重复：{entry_id}')
        seen.add(entry_id)
        has_full = entry.get('full') is True
        tail = entry.get('tail_lines')
        has_tail = tail is not None
        if has_full and has_tail:
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id} 同时给了 full 与 tail_lines（只接受恰好一个）')
        if not has_full and not has_tail:
            raise AdmissionDenied(
                'reading-contract-unavailable',
                f'必读契约 {entry_id} 既没有 full: true 也没有 tail_lines: N'
                '（anchor 旧区间形态本轮不支持）')
        if has_tail and (type(tail) is not int or tail <= 0):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id} 的 tail_lines 必须是正整数（收到 {tail!r}）')
        why = entry.get('why', '')
        if not isinstance(why, str):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id} 的 why 必须是字符串')
        out.append({'id': entry_id,
                    'path': _resolve_contract_path(rel.replace('{topic}', topic),
                                                   base_dir=base_dir, root_key=root_key,
                                                   entry_id=entry_id, manifest_rel=manifest_rel),
                    'full': has_full, 'tail_lines': tail if has_tail else None,
                    'why': why, 'anchor': None})
    if not out:
        raise AdmissionDenied('reading-contract-unavailable',
                              '必读契约里没有 role=main phase=open 的条目：⛔ 空的不是绿的')
    return out


def _topic_scoped(value, *, manifest_rel, entry_id, topic):
    """把条目路径里的 ``{topic}`` 换成当前专题 id（与 schema 2 同一替换语义）。

    - 不含占位符 ⇒ 原样返回（旧 schema 1 契约字节与行为都不变）。
    - 含未知占位符（替换后仍留 ``{``/``}``）⇒ 结构化拒，⛔ 不把字面量当路径去猜。
    """
    if not isinstance(value, str) or '{' not in value:
        return value
    text = value.replace('{topic}', topic)
    if '{' in text or '}' in text:
        raise AdmissionDenied(
            'reading-contract-path-invalid',
            f'契约 {manifest_rel} 的 {entry_id} 含未知占位符：{value!r}（只支持 {{topic}}）')
    return text


def _parse_schema1(data, *, manifest_rel, base_dir, root_key, topic):
    """公开 schema 1：**只取现行已声明义务**（role=researcher、phase=open、scope=full_document）。

    - `anchor` 仅作导航：**不缩小**必读范围（默认一律给 `full=True`）。
    - 唯一例外是**显式** `scope=tail_lines` + `tail_lines: N` 条目（源 T1 现状页的真人授权口径）；
      `full_document`/缺省/anchor 都不构成截选许可。
    - `path` 里的 `{topic}` 按**当前专题 id** 替换（与 schema 2 同义）；未知占位符直接拒。
    - ⛔ 不把 researcher 改写成 main；⛔ 不处理其它角色/阶段（它们不是本轮义务）。
    - 空 / 重复 id / 未知键 / 坏 scope / 坏 path_base 一律拒；⛔ 不静默猜基准。
    """
    sub = data.get('entries')
    if not isinstance(sub, list) or not sub:
        raise AdmissionDenied('reading-contract-unavailable', f'必读契约没有 entries：{manifest_rel}')
    out, seen = [], set()
    for index, entry in enumerate(sub):
        if not isinstance(entry, dict):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 不是对象')
        unknown = sorted(set(entry) - _CONTRACT_ENTRY_KEYS[1])
        if unknown:
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 含未知键：{unknown}')
        entry_id = entry.get('id')
        if not isinstance(entry_id, str) or not entry_id.strip():
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 entries[{index}] 缺非空 id')
        if entry_id in seen:
            raise AdmissionDenied('reading-contract-unavailable', f'必读契约 id 重复：{entry_id}')
        seen.add(entry_id)
        if entry.get('role') != CONTRACT_ROLE_BY_SCHEMA[1] or entry.get('phase') != 'open':
            continue
        scope = entry.get('scope')
        tail = entry.get('tail_lines')
        # 显式 tail 例外：只有 scope 明确写 `tail_lines` 的条目才接受末尾 N 行（源 T1 的现状页
        # 授权口径）。⛔ 不把缺省、`full_document` 或 `anchor` 当成截选许可。
        if tail is not None:
            if scope != 'tail_lines':
                raise AdmissionDenied(
                    'reading-contract-unavailable',
                    f'必读契约 {entry_id} 给了 tail_lines，但 scope={scope!r}：'
                    '只有显式 scope=tail_lines 才是允许的例外（⛔ 不用 anchor/缺省截选）')
            if type(tail) is not int or tail <= 0:
                raise AdmissionDenied(
                    'reading-contract-unavailable',
                    f'必读契约 {entry_id} 的 tail_lines 必须是正整数（收到 {tail!r}）')
            full, tail_lines = False, tail
        else:
            # 保持原来的严格口径：没有 tail 例外的条目必须显式写 scope=full_document；
            # 缺 scope / null / 别的值一律拒（⛔ 不因为「没写」就默认整份放行）。
            if scope != 'full_document':
                raise AdmissionDenied(
                    'reading-contract-unavailable',
                    f'必读契约 {entry_id} 的 scope 必须是 full_document（或显式 tail_lines 例外），'
                    f'收到 {scope!r}')
            full, tail_lines = True, None
        anchor = entry.get('anchor')
        if anchor is not None and not isinstance(anchor, str):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id} 的 anchor 必须是字符串或省略')
        why = entry.get('why', '')
        if not isinstance(why, str):
            raise AdmissionDenied('reading-contract-unavailable',
                                  f'必读契约 {entry_id} 的 why 必须是字符串')
        out.append({'id': entry_id,
                    'path': _resolve_contract_path(
                        _topic_scoped(entry.get('path'), manifest_rel=manifest_rel,
                                      entry_id=entry_id, topic=topic),
                        base_dir=base_dir, root_key=root_key, entry_id=entry_id,
                        manifest_rel=manifest_rel),
                    'full': full, 'tail_lines': tail_lines, 'why': why, 'anchor': anchor})
    if not out:
        raise AdmissionDenied(
            'reading-contract-unavailable',
            '必读契约里没有 role=researcher phase=open 的条目：⛔ 空的不是绿的')
    return out


def _load_contract(workspace_root, topic):
    """读 + 解析当前契约，返回 `(entries, meta)`。`meta` 是给判词/快照用的显式来源信息。

    `meta` 里的 `equivalence` 字段是**如实标注**：本轮只证明「这些已声明义务被逐项读完」，
    ⛔ 不证明与源 schema 2 的 8 条等价，⛔ 不据此写 F8/H20 整体通过。
    """
    if not isinstance(topic, str) or not TOPIC_RE.match(topic):
        raise AdmissionDenied('topic-invalid', f'topic 非法：{topic!r}')
    root_display, root_key = _canonical_path(workspace_root, 'workspace_root')
    located = _locate_contract(root_display)
    data = located['data']
    manifest_rel = located['relative']
    schema = data.get('schema')
    if type(schema) is not int or schema not in READING_CONTRACT_SCHEMAS:
        raise AdmissionDenied(
            READING_CONTRACT_UNSUPPORTED,
            f'必读契约 schema={schema!r}，本轮只支持 {sorted(READING_CONTRACT_SCHEMAS)}：'
            '⛔ 不猜契约语义')
    unknown = sorted(set(data) - _CONTRACT_TOP_KEYS[schema])
    if unknown:
        raise AdmissionDenied('reading-contract-unavailable',
                              f'必读契约 {manifest_rel} 顶层含未知键：{unknown}')
    declared_base = data.get('path_base')
    if schema == 2:
        # 旧行为保留：schema 2 的路径就是 workspace 相对；声明只能省略或写 workspace。
        if declared_base is not None and declared_base != 'workspace':
            raise AdmissionDenied(
                READING_CONTRACT_UNSUPPORTED,
                f'schema 2 契约 {manifest_rel} 的 path_base={declared_base!r} 不受支持'
                '（旧行为固定 workspace 相对）')
        base_kind = 'workspace'
    else:
        if declared_base is None:
            raise AdmissionDenied(
                READING_CONTRACT_PATH_BASE_MISSING,
                f'契约 {manifest_rel} 缺 path_base：⛔ 不猜基准；'
                '请在清单顶层显式写 path_base="workspace"（源清单）'
                '或 "framework"（安装到框架目录后的副本）')
        if declared_base not in READING_PATH_BASES:
            raise AdmissionDenied(
                READING_CONTRACT_PATH_BASE_MISSING,
                f'契约 {manifest_rel} 的 path_base={declared_base!r} 非法：'
                f'只接受 {sorted(READING_PATH_BASES)}')
        base_kind = declared_base
    base_dir = root_key if base_kind == 'workspace' else (located['path'].parent.parent)
    if base_kind == 'framework' and not Path(base_dir).is_relative_to(root_key):
        raise AdmissionDenied('reading-contract-path-invalid',
                              f'契约 {manifest_rel} 的 framework 基准越出工作区：{base_dir}')
    parser = _parse_schema2 if schema == 2 else _parse_schema1
    entries = parser(data, manifest_rel=manifest_rel, base_dir=base_dir,
                     root_key=root_key, topic=topic)
    meta = {
        'schema': schema,
        'role': CONTRACT_ROLE_BY_SCHEMA[schema],
        'phase': 'open',
        'path_base': base_kind,
        'manifest': manifest_rel,
        'manifest_sha256': located['sha256'],
        'required_ids': [entry['id'] for entry in entries],
        'read_scope': 'only-these-entries',
        'equivalence': 'not-proven-vs-source-schema2-eight',
    }
    return entries, meta


def _contract_entries(workspace_root, topic):
    return _load_contract(workspace_root, topic)[0]


def _required_entries(workspace_root, topic):
    """原 `(id, path)` 形态（`_verify_complete_entries` 与只读诊断用）。"""
    return [(entry['id'], entry['path']) for entry in _contract_entries(workspace_root, topic)]


def _required_obligations(workspace_root, topic):
    """给 `reading_evidence.evaluate` 的显式义务（只带它认的键）。"""
    return [{'id': entry['id'], 'path': entry['path'], 'full': entry['full'],
             'tail_lines': entry['tail_lines'], 'why': entry['why']}
            for entry in _contract_entries(workspace_root, topic)]


def _verify_complete_entries(payload, required, *, require_green=True):
    reported = {}
    for entry in (payload.get('entries') or []):
        if isinstance(entry, dict) and isinstance(entry.get('id'), str):
            reported[entry['id']] = entry
    missing = [entry_id for entry_id, _rel in required if entry_id not in reported]
    wrong_path = [entry_id for entry_id, rel in required
                  if entry_id in reported and reported[entry_id].get('path') != rel]
    not_green = [entry_id for entry_id, _rel in required
                 if require_green and entry_id in reported
                 and reported[entry_id].get('state') != 'GREEN']
    if missing or wrong_path or not_green:
        detail = {'required': [entry_id for entry_id, _rel in required],
                  'reported': sorted(reported), 'missing': missing,
                  'wrong_path': wrong_path, 'not_green': not_green}
        raise AdmissionDenied(
            'reading-incomplete',
            f'必读集合不完整：缺 {missing} · 路径不符 {wrong_path} · 非 GREEN {not_green}',
            detail=detail)
    return True


def validate_reading_payload(payload, *, session, topic, required=None, role='main'):
    """原 `validate_reading_payload()`（L253-304）逐条判据；新增 `role` 参数只因契约角色词汇不同。

    schema 2 的判词角色是 `main`（默认值，与原实现一致）；schema 1 的现行义务角色是
    `researcher` —— 调用方必须显式传 `role='researcher'`，⛔ 不把 researcher 伪装成 main。
    其余判据（phase/session/entries/状态/重复/required）一字未改。
    """
    if not isinstance(payload, dict):
        raise AdmissionDenied('reading-schema-invalid',
                              f'gate --json 输出不是对象（{type(payload).__name__}）')
    if payload.get('role') != role:
        raise AdmissionDenied('reading-schema-invalid',
                              f'gate JSON role 必须是 {role!r}（{payload.get("role")!r}）')
    if payload.get('phase') != 'open':
        raise AdmissionDenied('reading-schema-invalid',
                              f"gate JSON phase 必须是 'open'（{payload.get('phase')!r}）")
    returned = payload.get('session')
    if not isinstance(returned, str) or not returned.strip():
        raise AdmissionDenied('reading-schema-invalid', 'gate JSON 缺少非空 session')
    try:
        resolved = normalize_session(returned, field='gate.session')
        target = normalize_session(session, field='session')
    except AdmissionDenied as exc:
        raise AdmissionDenied('reading-schema-invalid',
                              f'gate JSON session 不是完整 uuid：{returned!r}') from exc
    if session_key(resolved) != session_key(target):
        raise AdmissionDenied('reading-session-mismatch',
                              f'gate session（{resolved}）不是本次会话（{target}）')
    raw_entries = payload.get('entries')
    if not isinstance(raw_entries, list):
        raise AdmissionDenied('reading-schema-invalid',
                              f"gate JSON entries 必须是列表（{type(raw_entries).__name__}）")
    if not raw_entries:
        raise AdmissionDenied('reading-unverifiable', 'gate JSON entries 为空')
    entries, seen = [], set()
    for index, entry in enumerate(raw_entries):
        if not isinstance(entry, dict):
            raise AdmissionDenied('reading-schema-invalid',
                                  f'gate JSON entries[{index}] 不是对象')
        entry_id, path, state = entry.get('id'), entry.get('path'), entry.get('state')
        if not isinstance(entry_id, str) or not entry_id.strip():
            raise AdmissionDenied('reading-schema-invalid',
                                  f'gate JSON entries[{index}] 缺非空 id')
        if not isinstance(path, str) or not path.strip():
            raise AdmissionDenied('reading-schema-invalid',
                                  f'gate JSON entries[{index}] 缺非空 path')
        if state not in READING_STATES:
            raise AdmissionDenied('reading-schema-invalid',
                                  f'gate JSON entries[{index}] state 非法：{state!r}')
        if entry_id in seen:
            raise AdmissionDenied('reading-schema-invalid',
                                  f'gate JSON entries 的 id 重复：{entry_id!r}')
        seen.add(entry_id)
        entries.append({'id': entry_id, 'path': path, 'state': state,
                        'range': entry.get('range')})
    if required is not None:
        _verify_complete_entries({'entries': entries}, required, require_green=False)
    return entries


def _load_reading_rows(session, workspace_root):
    """一次只读：唯一日志 → raw rows（真实 Node 解压）→ header/seq 结构核验。

    ⛔ 不自动重试（`load_events` 那层 3 次重试**不用**：读日志的中间态必须当场判「不可判」）；
    ⛔ 不接受外部 host / log_path / root 覆盖 —— 只走 `native_goal_evidence._host()` 的可信根；
    ⛔ 不用 `DSHHost.session()` 的 normalized 视图（归一化会掩盖原始行为，这里要 raw rows）。
    """
    root_display, root_key = _canonical_path(workspace_root, 'workspace_root')
    target = normalize_session(session, field='session')
    try:
        log_path = native_goal_evidence.resolve_unique_log(target)
    except NativeGoalError as exc:
        raise AdmissionDenied(
            'reading-unreadable', f'会话日志不可判：{exc.reason}',
            detail={'native_code': exc.code}) from exc
    try:
        before = Path(log_path).stat()
    except OSError as exc:
        raise AdmissionDenied('reading-unreadable',
                              f'会话日志 stat 失败：{log_path}（{type(exc).__name__}）') from exc
    try:
        rows = native_goal_evidence._host()._decode(Path(log_path))
    except NativeGoalError as exc:
        raise AdmissionDenied('reading-unreadable', f'会话日志解不开：{exc.reason}',
                              detail={'native_code': exc.code}) from exc
    except BaseException as exc:  # noqa: BLE001 - 解不开就必须立刻判不可判
        raise AdmissionDenied(
            'reading-unreadable',
            f'会话日志解不开：{log_path}（{type(exc).__name__}: {exc}）') from exc
    try:
        after = Path(log_path).stat()
    except OSError as exc:
        raise AdmissionDenied('reading-unreadable',
                              f'会话日志 stat 失败：{log_path}（{type(exc).__name__}）') from exc
    if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        raise AdmissionDenied(
            'reading-unreadable',
            '读日志期间文件发生变化：本次不可判（⛔ 不自动重试、⛔ 不挑旧字节）')
    clean = _validate_reading_rows(rows, target, root_key, log_path)
    return clean, str(Path(log_path).resolve()), (after.st_size, after.st_mtime_ns)


def _ensure_log_unchanged(log_path, expected):
    """解压之后到判决结束，日志必须没动过：⛔ 不许拿「碰巧含完整 read」的坏日志判绿。"""
    try:
        now = Path(log_path).stat()
    except OSError as exc:
        raise AdmissionDenied('reading-unreadable',
                              f'判决期间会话日志不可读：{log_path}（{type(exc).__name__}）') from exc
    if (now.st_size, now.st_mtime_ns) != tuple(expected):
        raise AdmissionDenied(
            'reading-unreadable',
            '判决期间会话日志发生变化：本次不可判（⛔ 不自动重试、⛔ 不混两个版本的证据）')


def _validate_reading_rows(rows, target, root_key, log_path):
    """raw rows 结构核验：header 唯一 / version 4 / id=当前会话 / cwd=本次 root / seq 唯一。

    判据来源（⛔ 不猜字段名）：header 的 `type`/`id` 由 `host_evidence.DSHHost.session()` 既有核验定义；
    `version=4` 与 `cwd` 取自本仓库 pipeline fixture 的 raw 形状
    （`tests/test_native_goal_evidence.py::header()`），文件名 `session.v4.jsonl.zstd` 也只认 v4。
    完全相同 seq 副本去重（不改变阅读证据：同一 callId 的**不同 seq** 返回仍各自并集），
    同 seq 不同内容 ⇒ 不可判。
    """
    if not isinstance(rows, list) or not rows:
        raise AdmissionDenied('reading-unreadable',
                              f'解码结果不是非空事件列表：{log_path}')
    header, events, by_seq = None, [], {}
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            raise AdmissionDenied('reading-unreadable',
                                  f'会话日志 rows[{index}] 不是对象（{type(row).__name__}）')
        if row.get('type') == 'session':
            if header is not None:
                raise AdmissionDenied('reading-unreadable', '会话日志有多个 session header')
            header = row
            continue
        seq = row.get('seq')
        if type(seq) is not int:
            raise AdmissionDenied('reading-unreadable', f'会话事件缺整数 seq：{row!r:.160}')
        encoded = _canonical(row)
        if seq in by_seq:
            if by_seq[seq] != encoded:
                raise AdmissionDenied('reading-unreadable',
                                      f'同一 seq={seq} 出现不同事件副本：⛔ 不挑一个')
            continue
        by_seq[seq] = encoded
        events.append(row)
    if header is None:
        raise AdmissionDenied('reading-unreadable', '会话日志缺 session header')
    version = header.get('version')
    if type(version) is not int or version != 4:
        raise AdmissionDenied('reading-unreadable',
                              f'会话 header.version={version!r}，只认 v4 日志')
    try:
        header_id = session_key(normalize_session(header.get('id'), field='header.id'))
    except AdmissionDenied as exc:
        raise AdmissionDenied('reading-unreadable',
                              f'会话 header.id 不是完整 uuid：{header.get("id")!r}') from exc
    if header_id != session_key(target):
        raise AdmissionDenied('reading-unreadable',
                              f'会话 header.id（{header_id}）不是本次会话（{session_key(target)}）')
    cwd = header.get('cwd')
    if not isinstance(cwd, str) or not cwd.strip():
        raise AdmissionDenied('reading-unreadable', '会话 header.cwd 缺失：无法证明工作区对齐')
    if _path_key(cwd) != root_key:
        raise AdmissionDenied(
            'reading-unreadable',
            f'会话 header.cwd（{cwd}）与本次 workspace_root（{root_key}）不一致：⛔ 不跨工作区取证据')
    if not events:
        raise AdmissionDenied('reading-unreadable', '会话日志没有事件')
    events.sort(key=lambda event: event['seq'])
    return [header] + events


def _obligations_from_entries(entries):
    return [{'id': entry['id'], 'path': entry['path'], 'full': entry['full'],
             'tail_lines': entry['tail_lines'], 'why': entry['why']} for entry in entries]


def _reading_payload(data, *, session, log_path, contract):
    """把 `reading_evidence.evaluate()` 的结果 + 契约来源信息转成判词结构。

    ⚠️ `role` 是**契约自己的角色词汇**（schema 1 = researcher，schema 2 = main），⛔ 不伪装成 main；
    同时显式带上 schema / path_base / 清单相对路径与 SHA，便于事后核「判的是哪份契约」。
    `equivalence` 字段固定说明「与源 schema 2 的 8 条等价**未证**」。
    """
    resolved = normalize_session(session, field='session')
    entries = [{'id': entry['id'], 'path': entry['path'], 'state': entry['state'],
                'range': entry.get('range'), 'anchor': entry.get('anchor')}
               for entry in data['entries']]
    green = data['verdict'] == 'GREEN' and all(
        entry['state'] == 'GREEN' for entry in entries)
    return {
        'ok': green,
        'rc': 0 if green else 3,
        'verdict': 'GREEN' if green else 'RED',
        'session': resolved,
        'resolved_session': resolved,
        # 契约角色/阶段（schema 1 的现行义务是 researcher/open；不写成 main）
        'role': contract['role'],
        'phase': contract['phase'],
        'contract_schema': contract['schema'],
        'path_base': contract['path_base'],
        'manifest': contract['manifest'],
        'manifest_sha256': contract['manifest_sha256'],
        'required_ids': list(contract['required_ids']),
        'equivalence': contract['equivalence'],
        'tool_calls_read': int(data.get('reads') or 0),
        'truncated_reads': sum(int(entry.get('truncated_reads') or 0)
                               for entry in data['entries']),
        'capped_lines': sum(int(entry.get('capped_lines') or 0) for entry in data['entries']),
        'unverified_reads': sum(int(entry.get('unverified_reads') or 0)
                                for entry in data['entries']),
        'entries': entries,
        'checked_at': _now_iso(),
        'log_path': log_path,
        'seeded': data.get('seeded'),
        'fork_cut': data.get('fork_cut'),
        'bad_rows': int(data.get('bad_rows') or 0),
        'verifier': 'reading_evidence.evaluate',
    }


def run_reading_gate(session, topic, workspace_root, *, contract=None):
    """原 `run_reading_gate()`（L325-413）的**真实只读验证器**版。

    链路（全部只读、无重试、无外部覆盖参数）：
      契约（schema 2 旧行为 / schema 1 现行已声明义务）→ `resolve_unique_log()` 唯一日志 →
      `_host()._decode()` raw rows → header/seq 结构核验 → `reading_evidence.evaluate()` 逐行覆盖。
    `contract` 可由 `prepare_admission()` 传入同一份已解析结果（避免重复发现/解析）；省略时自己解析。
    判词口径与原闸一致：`ok` 只为真时返回；不可读（缺件/坏契约/日志坏/越界）抛
    `reading-unreadable`（**不是判红**）；MISSING/PARTIAL 抛 `reading-red` 并把整份判词挂在
    `AdmissionDenied.reading` 上。
    """
    root_display, _ = _canonical_path(workspace_root, 'workspace_root')
    if contract is None:
        entries, meta = _load_contract(root_display, topic)
    else:
        entries, meta = contract
    obligations = _obligations_from_entries(entries)
    rows, log_path, log_stat = _load_reading_rows(session, root_display)
    try:
        data = reading_evidence.evaluate(rows, obligations, workspace_root=root_display)
    except reading_evidence.ReadingUnreadable as exc:
        raise AdmissionDenied(
            'reading-unreadable', f'必读判据不可判：{exc.message}',
            detail={'log_path': log_path}) from exc
    # 解压 → evaluate 之间日志变过 ⇒ 判决不作数（不拿两个版本的证据拼一个绿）。
    _ensure_log_unchanged(log_path, log_stat)
    payload = _reading_payload(data, session=session, log_path=log_path, contract=meta)
    if payload['verdict'] != 'GREEN':
        raise AdmissionDenied(
            'reading-red',
            f'必读闸判红（{payload["verdict"]}）：有必读页没读满或当前正文已变',
            reading=payload)
    return payload


def inspect_required_reading(workspace_root, topic):
    """只读诊断：解析**当前**必读契约并回必读集合与来源（**不是准入**，不签发任何 proof）。

    返回每条的 `path`（workspace 相对）与形态（`full` / `tail_lines`），外加 schema / path_base /
    清单相对路径与 SHA，方便接线前核对契约是否已适配。⛔ 不声明与源 8 条等价。
    `workspace_root` 与同模块其它接口同一承诺：**显式绝对**；相对路径直接拒绝（⛔ 不按 cwd 解析）。
    """
    if not isinstance(topic, str) or not TOPIC_RE.match(topic):
        raise AdmissionDenied('topic-invalid', f'topic 非法：{topic!r}')
    root_display, _ = _canonical_path(workspace_root, 'workspace_root')
    entries, meta = _load_contract(root_display, topic)
    return {'ok': True,
            'required': [{'id': entry['id'], 'path': entry['path'],
                          'full': entry['full'], 'tail_lines': entry['tail_lines'],
                          'anchor': entry['anchor']}
                         for entry in entries],
            'schema': meta['schema'], 'role': meta['role'], 'phase': meta['phase'],
            'path_base': meta['path_base'], 'manifest': meta['manifest'],
            'manifest_sha256': meta['manifest_sha256'],
            'equivalence': meta['equivalence'], 'not_admission': True}


# --------------------------------------------------------------------------- proof


_PROOF_SENTINEL = object()
_ISSUED_PROOFS = weakref.WeakSet()


class AdmissionProof:
    """内部准入凭据（不可序列化、只读、绑 reading + 契约快照 + 专题库目标快照 + native 观察 + root/db）。"""

    __slots__ = ('topic', 'session', 'env_session', 'generation', 'reading_json',
                 'contract_json', 'objective_json', 'evidence_json', 'repo_root', 'db_path',
                 'issued_at', 'expires_at', '_digest', '__weakref__')

    def __init__(self, *, _sentinel, topic, session, env_session, generation,
                 reading_json, contract_json, objective_json, evidence_json, repo_root, db_path,
                 issued_at, expires_at):
        if _sentinel is not _PROOF_SENTINEL:
            raise TypeError('AdmissionProof 只能由 _issue_proof() 签发')
        object.__setattr__(self, 'topic', topic)
        object.__setattr__(self, 'session', session)
        object.__setattr__(self, 'env_session', env_session)
        object.__setattr__(self, 'generation', generation)
        object.__setattr__(self, 'reading_json', reading_json)
        object.__setattr__(self, 'contract_json', contract_json)
        object.__setattr__(self, 'objective_json', objective_json)
        object.__setattr__(self, 'evidence_json', evidence_json)
        object.__setattr__(self, 'repo_root', repo_root)
        object.__setattr__(self, 'db_path', db_path)
        object.__setattr__(self, 'issued_at', issued_at)
        object.__setattr__(self, 'expires_at', expires_at)
        object.__setattr__(self, '_digest', None)

    def __setattr__(self, name, value):  # pragma: no cover
        raise TypeError('AdmissionProof 是只读的')

    @property
    def reading(self):
        return json.loads(self.reading_json)

    @property
    def contract(self):
        return json.loads(self.contract_json)

    @property
    def objective(self):
        """绑定的专题库目标快照（签发时从真实专题行生成）。"""
        return json.loads(self.objective_json)

    @property
    def evidence(self):
        return json.loads(self.evidence_json)

    def __reduce__(self):
        raise TypeError('AdmissionProof 不可序列化')

    def __reduce_ex__(self, protocol):
        raise TypeError('AdmissionProof 不可序列化')

    def __repr__(self):
        return f'AdmissionProof(topic={self.topic!r}, session={self.session!r})'


def _proof_digest(proof):
    return hashlib.sha256(_canonical({
        'topic': proof.topic, 'session': proof.session,
        'env_session': proof.env_session, 'generation': proof.generation,
        'reading_json': proof.reading_json, 'contract_json': proof.contract_json,
        # 目标绑定必须在摘要里：准备后改专题库正文/标准不能靠「快照字段没进摘要」混过去。
        'objective_json': proof.objective_json,
        'evidence_json': proof.evidence_json,
        'repo_root': proof.repo_root, 'db_path': proof.db_path,
        'issued_at': proof.issued_at, 'expires_at': proof.expires_at,
    }).encode('utf-8')).hexdigest()


def _proof_contract_snapshot(contract):
    """proof 里绑的契约快照：manifest 相对路径 + SHA + schema/基准/义务 id 集合。

    ⛔ 不存正文（只存可复核的身份与集合）；`check_decision` 用它拒「准备后换契约」。
    """
    if not isinstance(contract, dict):
        raise AdmissionDenied('reading-contract-unavailable',
                              'proof 需要契约快照（schema/path_base/manifest/sha）')
    manifest = contract.get('manifest')
    sha = contract.get('manifest_sha256')
    if not isinstance(manifest, str) or not manifest.strip():
        raise AdmissionDenied('reading-contract-unavailable', '契约快照缺 manifest 相对路径')
    if not isinstance(sha, str) or len(sha) != 64:
        raise AdmissionDenied('reading-contract-unavailable', '契约快照缺 manifest sha256')
    ids = contract.get('required_ids')
    if not isinstance(ids, list) or not ids or not all(isinstance(item, str) for item in ids):
        raise AdmissionDenied('reading-contract-unavailable', '契约快照缺 required_ids')
    return {
        'schema': contract.get('schema'),
        'role': contract.get('role'),
        'phase': contract.get('phase'),
        'path_base': contract.get('path_base'),
        'manifest': manifest,
        'manifest_sha256': sha,
        'required_ids': list(ids),
        'equivalence': contract.get('equivalence'),
    }


def _issue_proof(*, topic, session, env_session, generation, reading, evidence,
                 repo_root, db_path, contract, objective, issued_at=None, ttl=None):
    """内部工厂；测试可造同形 proof，但普通 dict 仍不能过 check_decision。

    约束照原实现：`reading` **只作结构要求** —— 必须是一个 dict 且 `ok is True`；
    「真的读过」由**生产验证器**负责，⛔ 内部 factory 不是安全边界、也不证明真实性。
    `evidence` 要一个 dict 观察记录（测试夹具即可），其 `kind` / `state` / `topic` / `session` 会被核。
    `contract` 是**必填**契约快照（manifest 相对路径 + SHA + 义务 id 集合）；
    `objective` 是本轮新增的**必填**目标绑定快照（专题库生成文本 + 原始字段 + sha）；
    ⛔ 两者都没有「无快照」后门：生产路径由 `prepare_admission()` 从同一份已解析契约与
    真实专题行产出，`check_decision()` 再按当前事务连接复核。
    `repo_root` / `db_path` 按同一条口径收紧：必须是非空的**绝对**路径（⛔ 不按 cwd 解析）。
    """
    if not isinstance(topic, str) or not TOPIC_RE.match(topic):
        raise AdmissionDenied('topic-invalid', f'topic 非法：{topic!r}')
    if not isinstance(session, str) or not session:
        raise AdmissionDenied('session-invalid', 'session 必须非空')
    if not isinstance(env_session, str) or not env_session:
        raise AdmissionDenied('session-context-missing', 'proof 必须绑定 env 会话')
    if type(generation) is not int or generation < 0:
        raise AdmissionDenied('generation-invalid', 'proof 需要非负 generation')
    if not isinstance(reading, dict) or reading.get('ok') is not True:
        raise AdmissionDenied('reading-red', 'proof 的 reading 只满足结构要求：需要 dict 且 ok is True')
    if isinstance(evidence, NativeGoalEvidence):
        record = evidence.as_record()
    elif isinstance(evidence, dict):
        record = dict(evidence)
    else:
        raise AdmissionDenied('native-goal-verification-required',
                              'proof 需要 native goal 观察记录')
    if record.get('kind') != 'native-goal-observation':
        raise AdmissionDenied('native-goal-verification-required',
                              'proof evidence 不是 native goal 观察')
    if record.get('state') != 'observed_armed_at_return':
        raise AdmissionDenied('native-goal-verification-required',
                              'proof evidence 不是 observed_armed_at_return')
    if record.get('topic') != topic or session_key(record.get('session')) != session_key(session):
        raise AdmissionDenied('native-goal-verification-required',
                              'proof evidence 的 topic/session 不一致')
    # 同一条「显式绝对、不 fallback cwd」口径：相对路径在这里也拒（不看 cwd）。
    _, root_key = _canonical_path(repo_root, 'repo_root')
    _, db_key = _canonical_path(db_path, 'db_path')
    snapshot = _proof_contract_snapshot(contract)
    bound = _validated_objective_snapshot(topic, objective)
    issued = time.time() if issued_at is None else float(issued_at)
    lifetime = PROOF_TTL_SECONDS if ttl is None else float(ttl)
    proof = AdmissionProof(
        _sentinel=_PROOF_SENTINEL, topic=topic, session=session,
        env_session=env_session, generation=generation,
        reading_json=_canonical(reading), contract_json=_canonical(snapshot),
        objective_json=_canonical(bound), evidence_json=_canonical(record),
        repo_root=root_key, db_path=db_key,
        issued_at=issued, expires_at=issued + lifetime)
    object.__setattr__(proof, '_digest', _proof_digest(proof))
    _ISSUED_PROOFS.add(proof)
    return proof


# --------------------------------------------------------------------------- 总入口


def _native_detail(exc, objective):
    detail = dict(exc.detail or {})
    detail['objective'] = objective
    tools = [{'name': 'get_goal', 'arguments': {}}]
    if detail.get('goal_null'):
        # ⚠️ 不把「缺必填 max_goal_rounds 的 create_goal」放进看似可执行的 `next_native_tools`：
        # 那会变成一次按宿主 schema 缺参的调用。预算由**真人任务要求与任务设置**决定（可依据已有
        # 资源边界），本入口没有预算输入位 ⇒ 可执行的下一步只有 `get_goal`；create_goal 只以
        # **不可执行模板**单列，明确 objective 原文与还缺的必填参数（⛔ 不代填、⛔ 不设默认轮数）。
        detail['pending_native_tool'] = {
            'name': 'create_goal',
            'executable': False,
            'blocked_on': ['max_goal_rounds'],
            'suggested_arguments': {'objective': objective},
            'required_arguments': ['max_goal_rounds'],
            'required_argument_notes': {
                'max_goal_rounds':
                    '正安全整数。额度按真人任务要求和任务设置选择，可依据已有资源边界设定；'
                    '本入口没有预算输入、不替调用方填固定值、不设默认轮数。',
            },
        }
    detail['next_native_tools'] = tools
    detail['requires_direct_human'] = bool(
        detail.get('goal_null') or str(exc.code).startswith('goal-'))
    # 2026-11-29（用户问「绑定专题的会话好像没有主动挂上观察者的能力？」）：
    # 观察者本身没问题 —— 缺的是**挂载动作的顺序说明**。宿主 `create_goal` 只认「当前回合里有真人
    # 消息（`source.kind=user`）且调用方是顶层根 agent」；绑定入口自己没有真人回合，也不该伪造来源。
    # 会话恢复 / 分叉后 goal 会变 disarmed，本模块对 `activation != armed` 判 `goal-disarmed` 且不自动
    # resume。⇒ 把「同一个真人回合内四步连续做完」写进拒绝结果，让会话照着做，而不是反复撞同一面墙。
    # ⛔ 只改说明文字与顺序清单；判据、门槛、`requires_direct_human` 语义一个字不放宽。
    # 2026-12-09 round29：create 那步补 `max_goal_rounds` 的来源口径（正安全整数、按真人任务要求与
    # 任务设置、可依已有资源边界），并写明本入口没有预算输入、不替调用方填固定值。
    # ⛔ 不新增「每次都要问用户批准额度」的要求；⛔ 不沿用任何既有专题的轮数、⛔ 不新设默认值。
    detail['how_to_attach_observer'] = [
        '必须在**同一个真人回合**里连续做完，中途不能换轮、不能先跑别的 shell 或后台作业。',
        '① 原生 `get_goal`：确认当前有没有 goal、是 active 还是 paused/complete、activation 是否 armed。',
        '② 没有 goal 且原生允许 ⇒ `create_goal`：objective 用下面 objective 字段的原文（marker 必须逐字精确）；'
        '`max_goal_rounds` 为正安全整数，额度按真人任务要求和任务设置选择（可依据已有资源边界设定）；'
        '本入口无预算输入、不替调用方填固定值。',
        '③ 再 `get_goal`：确认 phase=active、activation=armed、轮数有余额、objective 以专题 marker 开头。',
        '④ 紧接同步执行 `claim`（或明确异常结束后用 `recover`），中间不要插入别的工具调用。',
        '先检查 phase。phase=paused（即使同时 disarmed）只能由用户在宿主 UI 恢复。主 agent 只提示，不调用 `update_goal(resume)`。'
        '若 blocked、complete 或轮数耗尽，停止并交真人决定。不得清零轮数或另建同目标。',
        '只有 phase=active 且 activation=disarmed、额度有余额、真人在当前回合明确要求继续时，才按宿主允许的方式 resume。'
        '被拒后不重试。绑定入口不代做。',
        '⛔ 绑定入口不会替你建 goal：它没有真人回合，伪造来源等于绕过宿主授权。',
    ]
    return detail


def prepare_admission(*, workspace_root, topic, session, db_path):
    """会话对齐 → **专题库目标绑定** → 必读整份（真实只读验证器）→ 原生 get_goal 观察 →
    完整 objective 逐字比对 → 内部 proof。

    ✅ 顺序与原 `admit()`（L559-599）一致：必读集合 → `run_reading_gate()` → `ok`/entries 完整性
    → `verify_native_goal()` → `_issue_proof()`。任一步失败都**零写入、零签发**。

    与原 `admit()` 的形状差异（判据不放宽）：
      ① `workspace_root` 必须**显式绝对**给出（原实现用 `SOURCE_ROOT = parents[4]` 推安装根；
         公开仓库根不是用户工作区），且⛔ 不 fallback cwd、⛔ 不猜默认库位置；
      ② 必读闸按**当前唯一契约**判：schema 2（main/open、`full` 或 `tail_lines`）与 schema 1
         （researcher/open、`scope=full_document`、显式 `path_base`）各自只取**自己声明的义务**；
         ⛔ 不把 researcher 代 main，⛔ 不声明两者义务集合等价（`equivalence` 如实写未证）；
      ③ 签发的 proof 的 `repo_root` 槽位记的是 canonical `workspace_root`（字段名沿用原模块）。
      ④ 本轮新增**目标绑定**：期望 goal objective 只从**真实专题行**生成
         （`topic_objective.read_topic_objective()`，复用同一份 `build_objective()` 算法）；
         调用方给的 topic dict 只用于对账（objective/criteria/status 必须与 DB 行一致），
         并用它核 id/generation/binding；native 返回的**完整** objective 必须与库生成文本
         **逐字**相同（marker 相同不算）。⛔ 不改 native 引擎、⛔ 不重建 goal、⛔ 不填预算。
    """
    if not isinstance(topic, dict) or not isinstance(topic.get('id'), str):
        raise AdmissionDenied('topic-invalid', 'prepare_admission() 需要专题行（含 id）')
    topic_id = topic['id']
    if not TOPIC_RE.match(topic_id):
        raise AdmissionDenied('topic-invalid', f'topic id 非法：{topic_id!r}')
    generation = topic.get('generation')
    if type(generation) is not int or generation < 0:
        raise AdmissionDenied('generation-invalid', '专题行必须带非负 generation')
    if topic.get('status') != 'active':
        raise AdmissionDenied('topic-not-open',
                              f"专题状态是 {topic.get('status')!r}，不是 active")
    missing = [name for name in ('worktree', 'branch') if not topic.get(name)]
    if missing:
        raise AdmissionDenied('binding-required',
                              '专题还没有工作区绑定：' + ','.join(missing))
    db_display, root_display = _db_under_workspace_root(workspace_root, db_path)
    target = align_current_session(os.environ, session)
    # 目标绑定：**只读一次真实专题库**（不拿调用方正文当来源）。读失败按结构化拒绝往下走，
    # ⛔ 不跳过、⛔ 不返回成功空目标；这一步仍在写事务之外（prepare 从不写库）。
    db_reading = _read_db_topic_objective(root_display, db_display, topic_id)
    _require_topic_dict_matches_db(topic, db_reading)
    binding = _bind_objective(topic_id, db_reading)
    goal_objective = binding['objective']
    # 原 `admit()` 的顺序完全保留（L581-585）：必读集合 → 必读闸 → ok/entries 完整性
    # → 原生 goal 观察 → 签发 proof。⛔ 任一步失败都零写入、零签发。
    # 契约**只解析一次**：同一份 (entries, meta) 同时喂给 gate 与 proof 快照，
    # 避免「prepare 时判的是 A 契约、proof 绑的是 B 契约」这种自相矛盾（同一进程内也不会因
    # 两次发现而漂移；磁盘上的后续变化由 check_decision 的 SHA 复核兜住）。
    entries, contract = _load_contract(root_display, topic_id)
    required = [(entry['id'], entry['path']) for entry in entries]
    reading = run_reading_gate(target, topic_id, root_display,
                               contract=(entries, contract))
    if not isinstance(reading, dict) or reading.get('ok') is not True:
        raise AdmissionDenied('reading-red', '必读闸没有返回 ok:true', reading=reading)
    # 判词必须真的对应这份契约（schema/role/path_base/manifest/SHA 一致）。
    for field, expected in (('contract_schema', contract['schema']),
                            ('role', contract['role']),
                            ('phase', contract['phase']),
                            ('path_base', contract['path_base']),
                            ('manifest', contract['manifest']),
                            ('manifest_sha256', contract['manifest_sha256'])):
        if reading.get(field) != expected:
            raise AdmissionDenied(
                'reading-schema-invalid',
                f'必读判词的 {field} 与契约快照不一致（{reading.get(field)!r} != '
                f'{expected!r}）', reading=reading)
    validate_reading_payload(reading, session=target, topic=topic_id,
                             required=required, role=contract['role'])
    _verify_complete_entries({'entries': reading.get('entries') or []}, required)
    try:
        evidence = native_goal_evidence.verify_native_goal(
            topic=topic_id, session=target, repo_root=root_display)
    except NativeGoalError as exc:
        # 原生观察失败时也要把**库生成**的 objective 给出去（供真人按真实正文处理 goal）。
        raise AdmissionDenied(
            exc.code, exc.reason,
            detail=_native_detail(exc, goal_objective), reading=reading) from exc
    record = evidence.as_record() if isinstance(evidence, NativeGoalEvidence) else dict(evidence)
    returned_objective = record.get('objective')
    if not isinstance(returned_objective, str) or returned_objective != goal_objective:
        # ⚠️ 这正是已证实缺口：marker 相同、正文不是专题库生成文本 ⇒ 必须在签发前拒绝。
        raise AdmissionDenied(
            GOAL_OBJECTIVE_MISMATCH,
            'get_goal 返回的 goal objective 与专题库生成的目标文本不是逐字相同：'
            '⛔ marker 相同不等于全文相同，⛔ 不按调用方正文/前缀放行',
            detail=_goal_objective_mismatch_detail(
                topic_id=topic_id, binding=binding, returned=returned_objective),
            reading=reading)
    return _issue_proof(
        topic=topic_id, session=target, env_session=target, generation=generation,
        reading=reading, evidence=evidence, repo_root=root_display, db_path=db_display,
        contract=contract, objective=binding)


def _current_topic_row(conn, topic_id):
    """**写事务内**按精确 id 读当前专题行（只用调用方传进来的连接，⛔ 不新开只读连接）。

    边界（缺一个都拒，⛔ 不补 schema、不迁移、不把缺列当空值）：
      · schema：topics 表必须在，且复核必需列齐全；
      · 精确 id：`COLLATE BINARY` + 双保险逐字相等；0 行 / 至少 2 行都拒；
      · 行内容：objective / completion_criteria 必须是文本（NULL/坏类型不当空值）。
    `version` 只返回不判（无关字段编辑也会 +1，⛔ 不因此误拒）；`generation` 由调用方比对。
    """
    try:
        tables = {row[0] for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'")}
    except (sqlite3.Error, AttributeError) as exc:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            f'复核连接不可读 schema：{type(exc).__name__}: {exc}') from exc
    if 'topics' not in tables:
        raise AdmissionDenied(
            ADMISSION_SCHEMA_MISSING,
            '写事务内的专题库没有 topics 表：⛔ 不按缺表当空目标、⛔ 不建表/不迁移')
    try:
        columns = {row[1] for row in conn.execute('PRAGMA table_info("topics")')}
    except sqlite3.Error as exc:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            f'复核连接读不到 topics 列：{type(exc).__name__}: {exc}') from exc
    absent = [name for name in _CURRENT_TOPIC_COLUMNS if name not in columns]
    if absent:
        raise AdmissionDenied(
            ADMISSION_SCHEMA_MISSING,
            f'写事务内 topics 表缺复核必需列：{",".join(absent)}（⛔ 不补列、⛔ 不迁移）')
    try:
        rows = conn.execute(
            'SELECT id,status,version,objective,completion_criteria,generation FROM topics '
            'WHERE id=? COLLATE BINARY LIMIT 2', (topic_id,)).fetchall()
    except sqlite3.Error as exc:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            f'复核连接读不到当前专题行：{type(exc).__name__}: {exc}') from exc
    if not rows:
        raise AdmissionDenied(
            ADMISSION_TOPIC_MISSING,
            f'写事务内的专题库里没有 id 与 {topic_id!r} 逐字相等的专题行')
    if len(rows) > 1:
        raise AdmissionDenied(
            ADMISSION_TOPIC_AMBIGUOUS,
            f'写事务内的专题库里 id={topic_id!r} 至少 2 行（表可能 malformed）：⛔ 不随便挑一行')
    # 不依赖调用方连接是否设置 `row_factory`：按 SELECT 的列顺序取值。
    db_id, db_status, db_version, db_objective, db_criteria, db_generation = tuple(rows[0])[:6]
    if db_id != topic_id:
        raise AdmissionDenied(
            ADMISSION_TOPIC_CHANGED,
            f'读到的行 id（{db_id!r}）与请求 {topic_id!r} 不是逐字相等：'
            '⛔ 不按大小写/空白归一后接受')
    if not isinstance(db_objective, str) or not isinstance(db_criteria, str):
        raise AdmissionDenied(
            'topic-row-invalid',
            '当前专题行的 objective / completion_criteria 不是文本：⛔ 不把 NULL/坏类型当空值')
    return {'topic_id': db_id, 'status': db_status, 'version': db_version,
            'objective': db_objective, 'completion_criteria': db_criteria,
            'generation': db_generation}


def _connection_database_key(conn):
    """`PRAGMA database_list` 里的 main 库路径键；证明不了就结构化拒绝。"""
    try:
        rows = conn.execute('PRAGMA database_list').fetchall()
    except (sqlite3.Error, AttributeError) as exc:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            f'复核连接不可用（{type(exc).__name__}）：写事务内复核必须传当前事务的连接') from exc
    for row in rows:
        try:
            name, file = row['name'], row['file']
        except (TypeError, IndexError, KeyError):
            name, file = row[0], row[1]
        if name == 'main':
            return file or ''
    return ''


def _verify_proof_objective(proof, *, topic_id, generation, conn):
    """写事务内复核「proof 绑的目标文本还是当前专题行生成的那一份」。

    判据（顺序固定、失败关闭）：
      ① 连接必须指向**同一个**专题库（`PRAGMA database_list`），⛔ 不用别的库/内存库冒充；
      ② schema：topics 表 + 必需列（缺 ⇒ `admission-schema-missing`，⛔ 不补不迁移）；
      ③ 当前行：精确 id、唯一行、status=active、generation 等于事务里的 generation；
      ④ **目标文本**：用当前行的 objective/completion_criteria 走同一份 `build_objective()`
         纯函数重算，必须与 proof 绑定的文本**逐字**相同；不同 ⇒ `admission-objective-changed`。
         只按「当前生成文本」判，不按历史字节：先改再改回、且文本一致 ⇒ 不新增自造的红闸。
    `version` 只在拒绝 detail 里作诊断，**不作判据**（标题等无关字段编辑也会 +1）。
    """
    binding = proof.objective
    if not isinstance(binding, dict):
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              'proof 没有绑定专题库生成的目标文本：⛔ 不跳过正文复核')
    expected = binding.get('objective')
    if not isinstance(expected, str) or not expected:
        raise AdmissionDenied(ADMISSION_OBJECTIVE_UNBOUND,
                              'proof 绑定的目标文本不是非空字符串')
    if binding.get('topic_id') != topic_id:
        raise AdmissionDenied(
            'admission-topic-mismatch',
            f'proof 绑定快照的 topic_id（{binding.get("topic_id")!r}）不是 {topic_id!r}')
    # proof 内部自洽：原生观察到的完整 objective 必须就是绑定的那一份（prepare 已逐字比过；
    # 这里拒「快照与观察被换成两段文本」的 proof）。
    if proof.evidence.get('objective') != expected:
        raise AdmissionDenied(
            GOAL_OBJECTIVE_MISMATCH,
            'proof 的原生观察正文与它绑定的期望正文不是逐字相同：⛔ 不放行',
            detail=_goal_objective_mismatch_detail(
                topic_id=topic_id, binding=binding,
                returned=proof.evidence.get('objective')),
            reading=proof.reading)
    conn_key = _path_key(_connection_database_key(conn))
    if not conn_key or conn_key != proof.db_path:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            '写事务内复核的连接不是 proof 绑定的那个专题库：'
            f'conn={conn_key or "<unknown>"} · proof.db_path={proof.db_path}',
            reading=proof.reading)
    row = _current_topic_row(conn, topic_id)
    if type(row['generation']) is not int or row['generation'] != generation:
        raise AdmissionDenied(
            'admission-stale-generation',
            f'当前专题行 generation={row["generation"]!r}，事务里={generation!r}',
            reading=proof.reading)
    if row['status'] != 'active':
        raise AdmissionDenied(
            ADMISSION_TOPIC_CHANGED,
            f'专题状态在准备之后变成 {row["status"]!r}，不再是 active：⛔ 旧 proof 不放行',
            detail={'bound_status': binding.get('db_status'),
                    'current_status': row['status'],
                    'current_db_version': row['version']},
            reading=proof.reading)
    try:
        rebuilt = build_objective(topic_id, row['objective'], row['completion_criteria'])
    except AdmissionDenied as exc:
        raise AdmissionDenied(
            ADMISSION_OBJECTIVE_CHANGED,
            f'当前专题行无法重算出可比对的目标文本（{exc.code}）：⛔ 旧 proof 不放行',
            detail={'objective_source': OBJECTIVE_SOURCE,
                    'expected_sha256': _sha256_text(expected),
                    'current_code': exc.code,
                    'bound_db_version': binding.get('db_version'),
                    'current_db_version': row['version']},
            reading=proof.reading) from exc
    if rebuilt != expected:
        raise AdmissionDenied(
            ADMISSION_OBJECTIVE_CHANGED,
            '签发准入后专题行的正文/验收标准被改过：当前生成的目标文本与 proof 绑定的不是逐字相同，'
            '⛔ 旧 proof 不放行（须重新准备）',
            detail={'objective_source': OBJECTIVE_SOURCE,
                    'objective_reader': OBJECTIVE_READER,
                    'expected_sha256': _sha256_text(expected),
                    'current_sha256': _sha256_text(rebuilt),
                    'expected_chars': len(expected),
                    'current_chars': len(rebuilt),
                    'bound_db_objective_sha256': _sha256_text(
                        str(binding.get('db_objective') or '')),
                    'current_db_objective_sha256': _sha256_text(row['objective']),
                    'bound_db_version': binding.get('db_version'),
                    'current_db_version': row['version']},
            reading=proof.reading)
    return True


def check_decision(proof, *, topic_id, session, generation, env, workspace_root, db_path, conn):
    """写事务内复核 proof + TTL/current env/db generation/root/db + 契约 + 目标绑定 + 源日志。

    与原 `check_decision()`（L602-672）逐条同序；⛔ 普通 dict / 未签发 / 摘要不符 / 过期 /
    跨 topic/session/env/generation/root/db 一律拒。新增必填 `workspace_root`（原用模块常量
    `SOURCE_ROOT`）—— 判据不变，只是把「哪个 root」变成显式参数。

    本轮新增**必填** `conn`：必须是**当前写事务的连接**（`Topics._check_admission()` 传的就是
    它）。⛔ 不提供 None 默认、⛔ 没有「没传就跳过 DB 正文复核」的路径；⛔ 不在写事务里另开只读
    连接（避免持锁问题）。replay 分支同样走这里，所以回放也要按**当前正文**复核。
    """
    if generation is None or type(generation) is not int or generation < 0:
        raise AdmissionDenied('generation-invalid',
                              f'check_decision 需要非负 generation（{generation!r}）')
    if conn is None:
        raise AdmissionDenied(
            ADMISSION_CONNECTION_MISMATCH,
            'check_decision 需要当前写事务的连接（conn）：⛔ 不开新连接、⛔ 不跳过 DB 正文复核')
    if env is None:
        raise AdmissionDenied('session-context-missing',
                              'check_decision 必须收到写库时的环境（含 DSH_SESSION_ID）')
    try:
        env_map = dict(env)
    except (TypeError, ValueError) as exc:
        raise AdmissionDenied('session-context-missing',
                              f'check_decision 的 env 不是映射（{type(env).__name__}）') from exc
    if not isinstance(proof, AdmissionProof):
        raise AdmissionDenied('admission-missing',
                              '本调用给的不是内部 AdmissionProof')
    if proof not in _ISSUED_PROOFS:
        raise AdmissionDenied('admission-unissued',
                              '这个 AdmissionProof 不是本模块签发')
    if not isinstance(proof._digest, str) or proof._digest != _proof_digest(proof):
        raise AdmissionDenied('admission-invalid', 'AdmissionProof 字段摘要对不上')
    if proof.topic != topic_id:
        raise AdmissionDenied('admission-topic-mismatch',
                              f'proof topic 是 {proof.topic!r}，不是 {topic_id!r}')
    if session_key(proof.session) != session_key(session):
        raise AdmissionDenied('admission-session-mismatch',
                              f'proof session 是 {proof.session!r}，不是 {session!r}')
    if session_key(proof.env_session) != session_key(proof.session):
        raise AdmissionDenied('admission-session-mismatch',
                              'proof env 会话与目标会话不一致')
    if proof.generation != generation:
        raise AdmissionDenied('admission-stale-generation',
                              f'proof generation={proof.generation}，事务里={generation}',
                              reading=proof.reading, goal=proof.evidence.get('goal'))
    try:
        current = normalize_session(env_map.get('DSH_SESSION_ID'),
                                    field='DSH_SESSION_ID')
    except AdmissionDenied as exc:
        raise AdmissionDenied('session-context-missing',
                              '写库时环境里没有 DSH_SESSION_ID',
                              reading=proof.reading) from exc
    if session_key(current) != session_key(proof.env_session):
        raise AdmissionDenied('admission-session-mismatch',
                              '写库时的 DSH_SESSION_ID 不是签发准入时的会话',
                              reading=proof.reading)
    _, root_key = _canonical_path(workspace_root, 'workspace_root')
    if proof.repo_root != root_key:
        raise AdmissionDenied('admission-root-mismatch',
                              'proof 的 workspace_root 不是当前 root')
    current_db, _ = _db_under_workspace_root(workspace_root, db_path)
    if _path_key(current_db) != proof.db_path:
        raise AdmissionDenied('admission-db-mismatch',
                              'proof 的 db_path 与当前 Topics.store.db_path 不一致')
    now = time.time()
    if proof.issued_at - 60 > now:
        raise AdmissionDenied('admission-invalid', 'proof 签发时间在未来')
    if now > proof.expires_at:
        raise AdmissionDenied('admission-expired',
                              '准入 proof 已过期（120s）',
                              reading=proof.reading)
    if not isinstance(proof.reading, dict) or proof.reading.get('ok') is not True:
        raise AdmissionDenied('admission-missing', 'proof 没有真实必读判词',
                              reading=proof.reading)
    _verify_proof_contract(proof, root_key)
    # 目标绑定复核：用**当前事务的连接**读当前专题行，重算目标文本并与 proof 绑定的逐字比较。
    # ⛔ 不新开只读连接、⛔ 不跳过、⛔ 不拿历史字节当判据（当前文本一致即可通过）。
    _verify_proof_objective(proof, topic_id=topic_id, generation=generation, conn=conn)
    try:
        native_goal_evidence.recheck_native_goal(proof.evidence, repo_root=proof.repo_root)
    except NativeGoalError as exc:
        raise AdmissionDenied(
            exc.code, exc.reason,
            detail=_native_detail(exc, proof.evidence.get('objective', '')),
            reading=proof.reading) from exc
    return True


def _verify_proof_contract(proof, root_key):
    """事务内复核「proof 绑的那份契约**还是原来那份**」。

    只读：解析清单相对路径（必须仍在工作区内、是普通文件）并重算 sha256；与 proof 里的快照比较。
    ⛔ 不自动重试、⛔ 不挑旧字节、⛔ 不因为「新契约也合法」就放行 —— 换契约必须重新准备。
    """
    snapshot = proof.contract
    manifest = snapshot.get('manifest')
    expected = snapshot.get('manifest_sha256')
    try:
        resolved = (Path(root_key) / str(manifest)).resolve()
    except (OSError, RuntimeError, ValueError) as exc:
        raise AdmissionDenied('admission-contract-changed',
                              f'proof 的契约路径不可解析：{manifest!r}（{type(exc).__name__}）',
                              reading=proof.reading) from exc
    if not resolved.is_relative_to(Path(root_key)):
        raise AdmissionDenied('admission-contract-changed',
                              f'proof 的契约路径越出工作区：{manifest!r}',
                              reading=proof.reading)
    if not resolved.is_file():
        raise AdmissionDenied('admission-contract-missing',
                              f'签发准入时的必读契约已不存在：{manifest!r}',
                              reading=proof.reading)
    try:
        raw = resolved.read_bytes()
    except OSError as exc:
        raise AdmissionDenied('admission-contract-changed',
                              f'复核时读不到必读契约：{manifest!r}（{type(exc).__name__}）',
                              reading=proof.reading) from exc
    if hashlib.sha256(raw).hexdigest() != expected:
        raise AdmissionDenied(
            'admission-contract-changed',
            f'必读契约在准备之后被改过：{manifest!r}（⛔ 旧 proof 不放行，须重新准备）',
            reading=proof.reading)
    return True


def admission_record(proof):
    """写进 session_opened 事件/返回 JSON 的真实结果（无 token、无 liveVerified）。"""
    if not isinstance(proof, AdmissionProof):
        raise AdmissionDenied('admission-missing', '没有内部 AdmissionProof 可记录')
    reading = proof.reading
    contract = proof.contract

    def _pick(reading_key, contract_key):
        """判词里有就用判词的（那是 gate 实际判的），没有就回落到 proof 快照（权威来源）。"""
        value = reading.get(reading_key)
        return value if value is not None else contract.get(contract_key)
    evidence = dict(proof.evidence)
    evidence.setdefault('repo_root', proof.repo_root)
    evidence['db_path'] = proof.db_path
    # 目标绑定（本轮新增）：记「期望正文来自哪个库的哪一版」+ sha，便于事后核这段正文的来源；
    # ⛔ 不记 native 文本以外的东西，也⛔ 不把这条写成「goal 已重建 / 预算已给」。
    binding = proof.objective
    objective_record = {
        'bound': True,
        'source': binding.get('source'),
        'reader': binding.get('reader'),
        'topic_id': binding.get('topic_id'),
        'db_status': binding.get('db_status'),
        'db_version': binding.get('db_version'),
        'objective_sha256': binding.get('objective_sha256'),
        'used_fallback': binding.get('used_fallback'),
    }
    goal = {
        'id': evidence.get('goal_id'),
        'revision': evidence.get('revision'),
        'objective': evidence.get('objective'),
        'phase': evidence.get('phase'),
        'activation': evidence.get('returned_activation'),
        'roundsStarted': evidence.get('rounds_started'),
        'maxGoalRounds': evidence.get('max_goal_rounds'),
    }
    return {
        'session': proof.session,
        'env_session': proof.env_session,
        'topic': proof.topic,
        'generation': proof.generation,
        'repo_root': proof.repo_root,
        'db_path': proof.db_path,
        'reading': {
            'ok': reading.get('ok'), 'rc': reading.get('rc'),
            'verdict': reading.get('verdict'), 'session': reading.get('session'),
            'resolved_session': reading.get('resolved_session'),
            # 契约来源（本轮新增）：判的是哪一份、按什么基准、义务 id 集合；⛔ 不等于源 8 条。
            'contract_schema': _pick('contract_schema', 'schema'),
            'role': _pick('role', 'role'),
            'phase': _pick('phase', 'phase'),
            'path_base': _pick('path_base', 'path_base'),
            'manifest': _pick('manifest', 'manifest'),
            'manifest_sha256': _pick('manifest_sha256', 'manifest_sha256'),
            'required_ids': _pick('required_ids', 'required_ids') or [],
            'equivalence': _pick('equivalence', 'equivalence'),
            'tool_calls_read': reading.get('tool_calls_read'),
            'truncated_reads': reading.get('truncated_reads'),
            'capped_lines': reading.get('capped_lines'),
            'unverified_reads': reading.get('unverified_reads'),
            'entries': reading.get('entries') or [],
            'checked_at': reading.get('checked_at'),
            'log_path': reading.get('log_path'),
        },
        'native_goal': evidence,
        'objective': objective_record,
        'goal': goal,
        'issued_at': proof.issued_at,
        'expires_at': proof.expires_at,
    }


def _now_iso():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')
