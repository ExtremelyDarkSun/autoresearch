# GENERATED-BY: 通用 core 更新（六类工作与通用轮次）
# LAST-EDIT: 2026-12-11（r323）工作线来源与不可映射计划号：新增 `plan_workline()` / `is_round_exp()`
#            （闸从调用方 plan_obj 显式取工作线；显式坏值失败关闭），`launch_problems()` 不再因
#            计划号形状提前 return[] —— 会话级待压缩 / 未结束轮与工作线冲突照旧，只跳过
#            「本 exp 自己的 open 轮」；隐式 `<root>/.autoresearch/<exp>/plan.json` 仅旧用法兜底。
# LAST-EDIT: 2026-12-11（r281）文档口径 + 拒绝文案：`launch_problems()` 已由 `Workflow._gate`
#            第 9 步只读调用（受控起跑网真拒绝），不再写「未插进 Workflow.start()」；「打开中的轮次
#            属于别人」那条补上阻挡的 round_id 与继续位置（§15.9.2-1）。⛔ 判据与阈值未改。
# LAST-EDIT: 2026-12-04 +08:00（沿用 12-03 源规则）。移除任意 argv 执行通道：本模块**不执行**
#            任何命令，执行锚点只引用既有受保护执行路径已落库的运行记录；压缩默认不要求。
# CUMULATIVE-DELTA: 首版。串行轮次、机械证据、无执行旁路及可选宿主压缩接口。
# PURPOSE: 通用工作轮次生命周期（begin 冻结目标与验收项 · pause / resume 暂停不结轮 ·
#          finish 机械核证据并区分 success / ended_unmet · status 只读派生 · ack-compaction 只登记
#          宿主压缩确认状态）。⛔ 不联网、不开机、不读远端、不改 profile、⛔ 不自动 verify、
#          ⛔ 不把「文件存在 / 布尔成功 / 日志写着 OK」当验证通过。
# ORIGIN: 语义来自源仓库 `AutoDL实验/tool/work_round.py`（唯一真源账 + 跨工作线串行 +
#         暂停不是结束 + 六类工作 + 机械证据阶梯），按目标内核改写：账落目标现有 SQLite
#         （`.autoresearch/runtime.sqlite3`，与 Store / Governance / Workflow 同库），
#         互斥用 `BEGIN IMMEDIATE` 写事务 + 数据库触发器。
#         ⛔ 不代表任何真实部署、压缩服务或验证状态。
"""通用工作轮次：begin / pause / resume / finish / status / ack-compaction。

与既有 `workflow.py` 的关系（⛔ 不是全链替换）
=============================================

* **独立模块**：轮次账是自建表（`wr_*`），不写 `wf_*`，也不改 `Workflow` 的 prepare / check /
  start / finish / review 任何行为 ⇒ 旧路径行为不变。
* **同一个库**：默认落 `.autoresearch/runtime.sqlite3`，同一套 `BEGIN IMMEDIATE` 事务与
  append-only 触发器。只读入口用 `runtime.store.ReadonlyStore`（不建库、不建目录）。
* **可选接缝，已被受控起跑网关调用**：`precheck()` / `launch_problems()` 是给启动前闸用的
  **只读**查询。自 2026-12-11（r281）起 `Workflow._gate` 第 9 步（check / start 共用同一闸）
  以只读方式调用 `launch_problems()`，同一工作线的未结束 / 待压缩状态会在起跑前真正拒绝；
  ⛔ 仍未替换 `Workflow` 的 prepare / check / start / finish / review 任何判据，也不发执行资格。
  **工作线从哪来（2026-12-11 r323 对齐）**：闸把**手中已解析的计划对象**交给 `plan_workline()`
  再显式传 `workline=`；隐式文件路径 `<root>/.autoresearch/<exp>/plan.json` 只是旧别名的
  兜底（`launch_problems(allow_implicit_workline=…)`，默认 True 保直接调用；闸在有实际计划时
  传 False ⇒ 过期文件不覆盖「计划未声明」也不注入错误拦截），主链计划不在那儿
  （`lifecycle.plan_projection` 写 `topics/<topic>/plans/<plan>/plan.json`）。
  显式写了坏工作线 ⇒ 报错拒绝（⛔ 不静默当成「没声明」）；计划号不是 exp 形状时只跳过
  「本 exp 自己的 open 轮」这一层，会话级待压缩 / 未结束轮与工作线级判据照旧。
* **没有执行权**：本模块不 import subprocess、不 spawn、不开机。`run_evidence()` 只把请求交给
  **调用方注入的受控执行器**，未注入一律拒；执行锚点只认既有执行路径已经落库的 `wf_runs` /
  `wf_finishes` 记录，或宿主核验器核过的证据。

身份三要素
==========

`exp`（实验 / 工作单元号）· `session`（负责人会话）· `workline`（`wl-…`，一条**串行**工作线）。
一条 workline 可以先后跨多个 exp；同一 workline 同时只许一轮「未结束」（open 或 paused）。

状态机
======

    open --pause--> paused --resume--> open
      |                                  |
      +--------------- finish -----------> finished / closed

默认**不要求压缩**（`compaction_policy="none"`）：finish 后即可开下一轮。
只有宿主接口实际接线（注入核验器）并显式 `compaction_policy="required"` 时才要求压缩确认：
`compaction={required:true,pending:true}`，下一轮 begin 前必须由宿主核实确认（⛔ 不假装未部署能压）。

CLI 侧接线的唯一方式：`--compaction-policy required` + 两把**不同域**密钥（`--attest-key` /
`--evidence-key`，缺省读 `WORK_ROUND_ATTEST_KEY` / `WORK_ROUND_EVIDENCE_KEY`）。它构造
`HostKeyVerifier`：核 Host 签出的 `work-round-evidence/1` 与 `work-round-compaction/1` 的
HMAC-SHA256（待签 = 去 `hmac` 的 canonical JSON），并要求压缩确认的 `summary_path` 字节 sha256
与证词一致。⛔ 没有密钥 / 密钥同域 / hmac 不符 / 产物字节不符一律不确认，轮次保持 pending。

证据阶梯（`finish(verdict='success')` 的硬要求）
===============================================

| kind | 只证明什么 | 能不能当执行锚点 |
|---|---|---|
| `execution_record` | 库里存在一条**本轮之后开始**、已结束、负责人一致、退出码与声明相符的 `wf_runs`/`wf_finishes` 记录 | ✅ 是（仍是本地库 + 文件系统，⛔ 不是密码学证明） |
| `host_attested` | 注入的宿主核验器核过配对，并逐字绑回 exp/round/session/criterion/path/sha256/outcome | ✅ 是（必须核验器返回 `verified=True`） |
| `test_result` | 日志里 `Ran N` / `OK` / `FAILED` 与 outcome 一致 —— 只是字节与解析一致 | ❌ 不能单独支撑 |
| `artifact` | 文件在、非空、sha256 相符、mtime 晚于本轮开始 | ❌ 不能单独支撑 |
| `metric` | 用 `value_path` 真的从证据文件取到数并与声明值一致 | ❌ 不能单独支撑 |

⇒ `success` 要求每个冻结验收项都有机械通过的 met + fresh 证据，**并且**至少一条执行锚点；
结果里用 `execution_anchors` 与 `weak_criteria` 如实标注哪些项只有字节级证据。

宿主接口（⛔ 不移植私人密钥）
============================

`WorkRounds(..., host_verifier=…)` 接受任何带 `verify(kind, payload) -> dict` 的对象（也可传
可调用对象）。kind 为 `"work_round_evidence"`（配对证据）或 `"work_round_compaction"`（压缩确认）。
核验器必须返回 `{"verified": True, "session_id": "<session-…>"}`（可带自定义 `trust`）。
没有核验器 / 返回不实 ⇒ 一律不通过：⛔ 没有「只核形状」的旁路，⛔ 本模块不读密钥、不签名、不部署。

CLI（`python research.py work-round <子命令>`；输出 JSON）
========================================================

    0 = 通过 / 已登记 · 2 = 输入错误 · 9 = 规则拒绝或完整性红

        begin   --workspace W --exp E --session S --workline wl-main [--plan P] \
                [--objective …] [--criterion …] [--work-type …] [--compaction-policy required]
        pause   --workspace W --exp E --session S --round-id R --reason …
        resume  --workspace W --exp E --session S --round-id R
        finish  --workspace W --exp E --session S --round-id R --verdict success \
                --evidence @evidence.json [--compaction-policy required]
        status  --workspace W [--exp E] [--workline wl-…] [--round-id R] [--compaction-policy required]
        precheck --workspace W [--exp E] [--workline wl-…] [--compaction-policy required]
        ack-compaction --workspace W --exp E --session S --attestation @host_ack.json \
                [--scope round|overall] [--covers R …] --compaction-policy required

⛔ CLI **没有**执行类子命令：执行只能走既有的受保护路径（并留下 `wf_runs` 记录）。
"""
from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
from pathlib import Path

from . import work_types
from .runtime.store import ReadonlyStore, Store, StoreError, canonical_json

#: 证据只到机械层：任何返回里都带它，⛔ 不要把它读成「结论正确」。
CLAIM = "mechanical_only"

VERDICTS = ("success", "ended_unmet", "paused")
EVIDENCE_KINDS = ("artifact", "metric", "test_result", "execution_record", "host_attested")
OUTCOMES = ("met", "not_met", "inconclusive")
#: 只有这两类能当执行锚点；`test_result` / `artifact` / `metric` 只算辅助。
ANCHOR_KINDS = ("execution_record", "host_attested")
#: 压缩策略：默认不要求；只有宿主接口实际接线时才可用 "required"。
COMPACTION_POLICIES = ("none", "required")
COMPACTION_PROTOCOL = "work-round-compaction/1"
EVIDENCE_PROTOCOL = "work-round-evidence/1"
#: Host 两把**不同域**密钥的环境变量名（与 Host 插件 core.mjs 的 ATTEST_KEY_ENV / EVIDENCE_KEY_ENV 同名）。
ATTEST_KEY_ENV = "WORK_ROUND_ATTEST_KEY"
EVIDENCE_KEY_ENV = "WORK_ROUND_EVIDENCE_KEY"
#: 密钥最小长度（与 Host 侧 attestKeyBytes 的 <16 拒绝对齐）。
MIN_SECRET_CHARS = 16
#: 压缩确认里被接受的自由度（⛔ 不接受其它 scope 值）。
ACK_SCOPES = ("round", "overall")

STATE_DIR = ".autoresearch"
DB_NAME = "runtime.sqlite3"
#: 只读入口在调用方没显式给 session 时读这个环境变量（中性名字，不绑定具体宿主）。
SESSION_ENV = "RESEARCH_SESSION_ID"

EXP_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
SESSION_RE = re.compile(r"^session-[A-Za-z0-9][A-Za-z0-9._-]{0,79}$")
WORKLINE_RE = re.compile(r"^wl-[A-Za-z0-9][A-Za-z0-9._-]{0,62}$")
ROUND_RE = re.compile(r"^round-[0-9a-f]{16}$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")

_DDL = (
    "CREATE TABLE IF NOT EXISTS wr_rounds(\n"
    " round_id TEXT PRIMARY KEY, exp_id TEXT NOT NULL, workline TEXT NOT NULL,\n"
    " seq INTEGER NOT NULL, session TEXT NOT NULL, work_type TEXT NOT NULL,\n"
    " objective TEXT NOT NULL, criteria_json TEXT NOT NULL, plan_sha256 TEXT,\n"
    " plan_ref TEXT, identity TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS wr_events(\n"
    " id INTEGER PRIMARY KEY, round_id TEXT NOT NULL, kind TEXT NOT NULL,\n"
    " payload_json TEXT NOT NULL, actor TEXT NOT NULL, created_at REAL NOT NULL)",
    "CREATE TABLE IF NOT EXISTS wr_acks(\n"
    " ack_id TEXT PRIMARY KEY, session TEXT NOT NULL, scope TEXT NOT NULL,\n"
    " covers_json TEXT NOT NULL, summary_sha256 TEXT, attestation_json TEXT NOT NULL,\n"
    " attestation_sha256 TEXT NOT NULL, nonce TEXT NOT NULL, trust TEXT NOT NULL,\n"
    " actor TEXT NOT NULL, created_at REAL NOT NULL, UNIQUE(nonce))",
)

_APPEND_ONLY_TABLES = ("wr_rounds", "wr_events", "wr_acks")

#: 「同一条工作线同时只许一轮未结束」在**数据库层**保证：第二个 INSERT 被触发器打断，
#: 不只靠调用方先查一遍（两个进程同时 begin 都不会双开）。
_CLAIM_TRIGGERS = (
    "CREATE TRIGGER IF NOT EXISTS wr_rounds_one_open_line BEFORE INSERT ON wr_rounds\n"
    "WHEN EXISTS(SELECT 1 FROM wr_rounds r WHERE r.workline = NEW.workline\n"
    "            AND NOT EXISTS(SELECT 1 FROM wr_events e\n"
    "                           WHERE e.round_id = r.round_id AND e.kind = 'round_finish'))\n"
    "BEGIN SELECT RAISE(ABORT, 'work_round: workline already has an unfinished round'); END",
)

__all__ = [
    "CLAIM", "VERDICTS", "EVIDENCE_KINDS", "OUTCOMES", "ANCHOR_KINDS",
    "COMPACTION_POLICIES", "COMPACTION_PROTOCOL", "EVIDENCE_PROTOCOL", "SESSION_ENV",
    "ATTEST_KEY_ENV", "EVIDENCE_KEY_ENV", "MIN_SECRET_CHARS", "ACK_SCOPES",
    "WorkRoundError", "InputError", "RuleError", "IntegrityError",
    "WorkRounds", "HostKeyVerifier", "normalize_session", "plan_workline",
    "is_round_exp", "main",
]


# ---------------------------------------------------------------------------
# 异常：CLI 退出码与库调用共用一套语义
# ---------------------------------------------------------------------------
class WorkRoundError(ValueError):
    """基类。继承 ValueError：既有 `except (OSError, ValueError, TypeError)` 的入口不会漏 traceback。"""

    kind = "error"

    def __init__(self, message, *, code=2, problems=None):
        super().__init__(message)
        self.code = 9 if code == 9 else 2
        self.problems = list(problems or [])


class InputError(WorkRoundError):
    kind = "input"


class RuleError(WorkRoundError):
    """串行冲突 / 结束判据不成立 / 未授权的压缩确认 ⇒ exit 9。"""

    kind = "rule"

    def __init__(self, message, *, problems=None):
        super().__init__(message, code=9, problems=problems)


class IntegrityError(WorkRoundError):
    """sha256 不符 / 证据字节被改 / 账不可读 ⇒ exit 9。"""

    kind = "integrity"

    def __init__(self, message, *, problems=None):
        super().__init__(message, code=9, problems=problems)


# ---------------------------------------------------------------------------
# 小工具
# ---------------------------------------------------------------------------
def _sha(value) -> str:
    return hashlib.sha256(canonical_json(value).encode("utf-8")).hexdigest()


def _sha_bytes(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def _text(value, label, *, required=True):
    if value is None:
        if required:
            raise InputError(f"{label}不能为空")
        return None
    if not isinstance(value, str) or not value.strip():
        raise InputError(f"{label}必须是非空字符串")
    value = value.strip()
    if work_types.PLACEHOLDER.match(value):
        raise InputError(f"{label}是占位符，不算真内容：{value}")
    return value


def validate_exp(exp) -> str:
    """实验 / 工作单元号：纯 token，不许路径分隔、`..` 或绝对路径。"""
    if not isinstance(exp, str) or not EXP_RE.match(exp) or ".." in exp or exp.endswith("."):
        raise InputError(f"实验号不合法（须字母数字开头的 token）：{exp!r}")
    return exp


def is_round_exp(value) -> bool:
    """这个值能不能当作轮次 exp（`EXP_RE` 形状）。

    只回答形状，不判「这个实验该不该跑」：返回 False 表示**本 exp 自己的 open 轮**这一层
    无从判（计划号是自由文本时就是这种情形），⛔ 不表示实验非法、也⛔ 不表示没有未结束轮次。
    """
    return isinstance(value, str) and bool(EXP_RE.match(value)) \
        and ".." not in value and not value.endswith(".")


def plan_workline(plan):
    """从计划对象取「这条计划属于哪条串行工作线」。返回 ``(workline, problem)``。

    口径（与 `_plan_workline` 的文件口径一致，嵌套优先、顶层兼容）：

    * **未声明**（没有 ``work_round.workline`` 也没有顶层 ``workline``）⇒ ``(None, None)``：
      旧计划 / 不打算登记轮次的本地工作照旧，⛔ 不因「没写」拒绝；
    * **合法 `wl-…`** ⇒ ``(workline, None)``；
    * **显式写了却不可用**（空串 / ``null`` / bad 类型 / 不匹配 `wl-<token>` / ``work_round``
      不是对象）⇒ ``(None, "<问题句>")``：⛔ 不静默降级成「没声明」—— 写错的工作线不该
      悄悄变成「不分线」，那会让同一串行工作线上并行起跑。

    本函数**只读**、不碰库；返回值里的 problem 由调用方决定怎么呈现（闸里记问题并拒绝）。
    """
    if not isinstance(plan, dict):
        return None, "计划必须是 JSON 对象才能取工作线：⛔ 不当作「没声明工作线」"
    candidates = []
    raw = plan.get("work_round")
    if raw is not None:
        if not isinstance(raw, dict):
            return None, ("计划里的 work_round 显式给了但不是对象"
                          f"（要 {{\"workline\": \"wl-…\"}}，实际 {type(raw).__name__}）："
                          "⛔ 不当作「没声明工作线」")
        if "workline" in raw:
            candidates.append(("work_round.workline", raw.get("workline")))
    if "workline" in plan:
        candidates.append(("workline", plan.get("workline")))
    for field, value in candidates:
        if isinstance(value, str):
            token = value.strip()
            if token and WORKLINE_RE.match(token):
                return token, None
        return None, (f"计划的 {field} 显式给了但不可用（要求 wl-<字母数字开头的 token>）："
                      f"{value!r} ⇒ ⛔ 不当作「没声明工作线」；改成合法值或删掉该字段")
    return None, None


def normalize_session(value):
    """把宿主给的会话号整成 `session-<id>`：`session-…` 原样，裸 id 加前缀，其余返回 None。"""
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not value:
        return None
    if SESSION_RE.match(value):
        return value
    if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,79}", value):
        return "session-" + value
    return None


def validate_session(session) -> str:
    if not isinstance(session, str) or not SESSION_RE.match(session):
        raise InputError(f"会话号不合法（须 session-<id>）：{session!r}")
    return session


def validate_workline(workline) -> str:
    if not isinstance(workline, str) or not WORKLINE_RE.match(workline):
        raise InputError(f"工作线号不合法（须 wl-<token>）：{workline!r}")
    return workline


def validate_round_id(round_id) -> str:
    if not isinstance(round_id, str) or not ROUND_RE.match(round_id):
        raise InputError(f"轮次号不合法（须 round-<16 位十六进制>）：{round_id!r}")
    return round_id


# ---------------------------------------------------------------------------
# 本地核验器：把 Host 已经签出的 HMAC 在 Python 侧真的验一遍
# ---------------------------------------------------------------------------
def _hmac_hex(secret: str, body) -> str:
    """HMAC-SHA256(utf8(secret), canonical JSON body)：与 Host 插件 core.mjs 的待签口径逐字节一致。"""
    return hmac.new(secret.strip().encode("utf-8"),
                    canonical_json(body).encode("utf-8"),
                    hashlib.sha256).hexdigest()


class HostKeyVerifier:
    """用 Host 注入到环境变量的两把域密钥，核 Host 签出的配对证据与压缩确认。

    设计口径（⛔ 不弱化、⛔ 不假装）：

    * **两个域、两把密钥**：配对证据用 `WORK_ROUND_EVIDENCE_KEY`，压缩确认用
      `WORK_ROUND_ATTEST_KEY`；同一把 secret 同时出现在两个域 ⇒ 拒绝（否则一个域被攻破可跨域伪造）。
    * **只认 Host 已经签过的字节**：`hmac` 必须是 64 位十六进制，待签字节 = 去掉 `hmac` 后的 canonical
      JSON；校验用 `hmac.compare_digest`，长度/形状不对一律不通过。
    * **压缩确认必须绑到真实产物**：给了 `summary_path` 就必须在仓库内、是普通文件、且文件字节 sha256
      等于证词里的 `summary_sha256` —— 这就是「真实覆盖」的字节证据；对不上就不确认。
    * **失败即保持 pending**：本类只返回 `{"verified": False, "reason": …}`，不抛异常去改变轮次状态；
      `WorkRounds` 见到未通过就不写 ack。
    * ⛔ 本类不读密钥文件、不签名、不派生密钥、不部署；密钥只从显式参数或环境变量来。
    """

    def __init__(self, *, evidence_key=None, attest_key=None, workspace=None, environ=None):
        env = dict(os.environ if environ is None else environ)
        self.evidence_key = evidence_key if evidence_key is not None else env.get(EVIDENCE_KEY_ENV)
        self.attest_key = attest_key if attest_key is not None else env.get(ATTEST_KEY_ENV)
        self.root = Path(workspace).resolve() if workspace is not None else Path.cwd()

    @staticmethod
    def _secret_problem(secret, label, env_name) -> str | None:
        if not isinstance(secret, str) or not secret.strip():
            return f"没有配置{label}（环境变量 {env_name}）：Host 密钥缺失时一律不确认"
        if len(secret.strip()) < MIN_SECRET_CHARS:
            return (f"{label}太短（{len(secret.strip())} < {MIN_SECRET_CHARS} 字符，环境变量 {env_name}）："
                    "与 Host 侧判据不一致，一律不确认")
        return None

    def _same_secret(self) -> bool:
        left = self.attest_key.strip() if isinstance(self.attest_key, str) else ""
        right = self.evidence_key.strip() if isinstance(self.evidence_key, str) else ""
        return bool(left) and left == right

    def _repo_file(self, rel):
        """把仓库内相对路径解析成真实文件（⛔ 绝对路径 / `..` / 符号链接一律拒）。"""
        if not isinstance(rel, str) or not rel.strip():
            raise RuleError("压缩确认的 summary_path 必须是非空字符串")
        rel = rel.strip().replace("\\", "/")
        if rel.startswith("/") or re.match(r"^[A-Za-z]:", rel) or ".." in rel.split("/"):
            raise RuleError(f"summary_path 必须是工作区内相对路径（不许绝对路径 / `..`）：{rel}")
        current = self.root
        for part in [p for p in rel.split("/") if p not in ("", ".")]:
            current = current / part
            if current.is_symlink():
                raise RuleError(f"summary_path 经过符号链接（拒绝按链接身份记录）：{rel}")
        try:
            current.relative_to(self.root)
        except ValueError:
            raise RuleError(f"summary_path 越出工作区：{rel}")
        if not current.exists():
            raise RuleError(f"summary_path 指向的文件不存在：{rel}")
        if current.is_dir() or not current.is_file():
            raise RuleError(f"summary_path 必须是普通文件：{rel}")
        return current.relative_to(self.root).as_posix(), current

    def _verify_evidence(self, payload) -> dict:
        problems: list[str] = []
        if not isinstance(payload, dict):
            return {"verified": False, "reason": "配对证据不是对象"}
        if payload.get("protocol") != EVIDENCE_PROTOCOL:
            problems.append(f"protocol 必须是 {EVIDENCE_PROTOCOL}：{payload.get('protocol')!r}")
        session = payload.get("session")
        if not isinstance(session, str) or not SESSION_RE.match(session):
            problems.append(f"配对证据缺合法 session：{session!r}")
        call_id = payload.get("call_id")
        if not isinstance(call_id, str) or not call_id.strip():
            problems.append("配对证据缺 call_id（Host 核过的调用配对必须可指认）")
        declared = payload.get("hmac")
        if not isinstance(declared, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", declared or ""):
            problems.append("配对证据缺 64 位十六进制 hmac（配置了证据密钥就必须签名）")
        secret_problem = self._secret_problem(self.evidence_key, "配对证据密钥", EVIDENCE_KEY_ENV)
        if secret_problem:
            problems.append(secret_problem)
        if self._same_secret():
            problems.append("压缩确认密钥与配对证据密钥相同：两个域必须用不同 secret（⛔ 拒绝跨域复用）")
        if problems:
            return {"verified": False, "reason": "；".join(dict.fromkeys(problems))}
        body = {key: value for key, value in payload.items() if key != "hmac"}
        if not hmac.compare_digest(_hmac_hex(self.evidence_key, body), str(declared).lower()):
            return {"verified": False,
                    "reason": "配对证据的 hmac 与证据密钥不符（Host 签名不可信 / 字节被改）"}
        return {"verified": True, "session_id": session, "trust": "host-hmac"}

    def _verify_compaction(self, payload) -> dict:
        problems: list[str] = []
        if not isinstance(payload, dict):
            return {"verified": False, "reason": "压缩确认不是对象"}
        if payload.get("protocol") != COMPACTION_PROTOCOL:
            problems.append(f"protocol 必须是 {COMPACTION_PROTOCOL}：{payload.get('protocol')!r}")
        session = payload.get("session")
        if not isinstance(session, str) or not SESSION_RE.match(session):
            problems.append(f"压缩确认缺合法 session：{session!r}")
        scope = payload.get("scope")
        if scope not in ACK_SCOPES:
            problems.append(f"压缩确认 scope 只接受 {' / '.join(ACK_SCOPES)}：{scope!r}")
        covers = payload.get("covers")
        if not isinstance(covers, list) or not covers or not all(isinstance(v, str) for v in covers):
            problems.append("压缩确认 covers 必须是非空的轮次号列表")
        nonce = payload.get("nonce")
        if not isinstance(nonce, str) or len(nonce.strip()) < 8:
            problems.append("压缩确认缺有效 nonce（一次性防重放）")
        summary_sha = payload.get("summary_sha256")
        if not isinstance(summary_sha, str) or not SHA_RE.match(summary_sha.lower()):
            problems.append("压缩确认的 summary_sha256 必须是 64 位十六进制（压缩产物字节摘要）")
        declared = payload.get("hmac")
        if not isinstance(declared, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", declared or ""):
            problems.append("压缩确认缺 64 位十六进制 hmac（配置了压缩确认密钥就必须签名）")
        secret_problem = self._secret_problem(self.attest_key, "压缩确认密钥", ATTEST_KEY_ENV)
        if secret_problem:
            problems.append(secret_problem)
        if self._same_secret():
            problems.append("压缩确认密钥与配对证据密钥相同：两个域必须用不同 secret（⛔ 拒绝跨域复用）")
        if problems:
            return {"verified": False, "reason": "；".join(dict.fromkeys(problems))}
        # 真实产物字节：给了 summary_path 就必须逐字节对上，⛔ 不接受「只有摘要字符串」。
        summary_rel, summary_bytes = None, None
        if payload.get("summary_path") is not None:
            try:
                summary_rel, path = self._repo_file(payload.get("summary_path"))
                summary_bytes = path.read_bytes()
            except (RuleError, OSError) as exc:
                return {"verified": False, "reason": f"压缩确认的 summary_path 不可用：{exc}"}
            actual = _sha_bytes(summary_bytes)
            if actual != summary_sha.lower():
                return {"verified": False,
                        "reason": f"压缩产物的字节 sha256 与证词不符（{summary_rel}）："
                                  f"证词 {summary_sha.lower()[:16]}… 实际 {actual[:16]}…"}
        body = {key: value for key, value in payload.items() if key != "hmac"}
        if not hmac.compare_digest(_hmac_hex(self.attest_key, body), str(declared).lower()):
            return {"verified": False,
                    "reason": "压缩确认的 hmac 与确认密钥不符（Host 签名不可信 / 字节被改）"}
        return {"verified": True, "session_id": session, "trust": "hmac",
                "summary_path": summary_rel, "summary_sha256": summary_sha.lower()}

    def verify(self, kind, payload) -> dict:
        """`verify(kind, payload) -> dict`：与 `WorkRounds(host_verifier=…)` 的接口一致。"""
        if kind == "work_round_evidence":
            return self._verify_evidence(payload)
        if kind == "work_round_compaction":
            return self._verify_compaction(payload)
        return {"verified": False, "reason": f"不认识的核验种类：{kind!r}"}


# ---------------------------------------------------------------------------
# 工作轮：一个工作区一个实例（多进程安全靠 SQLite 写事务 + 触发器）
# ---------------------------------------------------------------------------
def _create_round_schema(conn):
    for statement in (*_DDL, *_CLAIM_TRIGGERS):
        conn.execute(statement)
    for table in _APPEND_ONLY_TABLES:
        for operation in ('UPDATE', 'DELETE'):
            conn.execute(
                f"CREATE TRIGGER IF NOT EXISTS {table}_no_{operation.lower()} BEFORE {operation} ON {table} "
                f"BEGIN SELECT RAISE(ABORT, '{table} is append-only'); END")


def _round_storage_path(workspace):
    path = Path(workspace).absolute() / STATE_DIR / DB_NAME
    if not path.is_file() or path.resolve() != path or path.stat().st_nlink != 1:
        raise InputError('需要现有工作区的独立数据库文件')
    return path


def _round_objects(conn):
    return set(conn.execute("SELECT type,name,tbl_name,sql FROM sqlite_master "
                            "WHERE lower(name) GLOB 'wr_*' OR lower(tbl_name) GLOB 'wr_*'"))


def _topic_objects(conn):
    return set(conn.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name IN "
                            "('topics','topic_sessions','topic_sessions_one_live',"
                            "'topic_sessions_session_generation')"))


def _storage_reference():
    from .runtime.topics import _SCHEMA as topic_schema
    reference = sqlite3.connect(':memory:')
    try:
        for statement in topic_schema:
            reference.execute(statement)
        _create_round_schema(reference)
        return _topic_objects(reference), _round_objects(reference)
    finally:
        reference.close()


def inspect_round_storage(workspace):
    """只检查静止数据库的结构。结果不代表工作轮已确认或允许升级。"""
    path = _round_storage_path(workspace)
    expected_topics, expected = _storage_reference()

    def snapshot():
        if any(Path(str(path) + suffix).exists() for suffix in ('-wal', '-shm', '-journal')):
            return None
        stat = path.stat()
        return stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns

    before = snapshot()
    if before is None:
        return {'ok': False, 'storage': 'indeterminate', 'reason': 'sqlite-sidecar'}
    try:
        conn = sqlite3.connect(path.as_uri() + '?mode=ro&immutable=1', uri=True, timeout=0)
        try:
            conn.execute('PRAGMA query_only=ON')
            conn.execute('PRAGMA trusted_schema=OFF')
            topics, existing = _topic_objects(conn), _round_objects(conn)
        finally:
            conn.close()
    except sqlite3.Error:
        return {'ok': False, 'storage': 'indeterminate', 'reason': 'sqlite-read'}
    if snapshot() != before:
        return {'ok': False, 'storage': 'indeterminate', 'reason': 'database-changed'}
    if len(expected_topics) != 4 or topics != expected_topics:
        return {'ok': False, 'storage': 'unrecognized-topics'}
    state = 'ready' if existing == expected else ('incompatible' if existing else 'missing')
    return {'ok': state == 'ready', 'storage': state,
            'expected_objects': len(expected), 'existing_objects': len(existing)}


def _check_storage_snapshot(path, expected_sha256, conn=None):
    if not isinstance(expected_sha256, str) or not re.fullmatch('[0-9a-f]{64}', expected_sha256):
        raise InputError('需要冻结数据库的 SHA-256')
    if any(Path(str(path) + suffix).exists() for suffix in ('-wal', '-shm', '-journal')):
        raise IntegrityError('数据库存在日志或共享文件，未升级')
    if conn is None:
        return
    # 读取持有写事务的同一连接，避免另开文件描述符后关闭导致 POSIX 文件锁释放。
    if not conn.in_transaction or not hasattr(conn, 'serialize'):
        raise IntegrityError('无法核对事务内数据库快照，未升级')
    size = conn.execute('PRAGMA page_count').fetchone()[0] * conn.execute('PRAGMA page_size').fetchone()[0]
    if size != path.stat().st_size or size > 64 * 1024 * 1024:
        raise IntegrityError('数据库长度不一致或超出 64 MiB 快照限制，未升级')
    if hashlib.sha256(conn.serialize()).hexdigest() != expected_sha256:
        raise IntegrityError('数据库与冻结快照不一致，未升级')


def upgrade_round_storage(workspace, *, expected_database_sha256=None):
    """仅供显式维护调用。冻结请求在同一写事务内核对快照，再创建缺失结构。"""
    path = _round_storage_path(workspace)
    if expected_database_sha256 is not None:
        _check_storage_snapshot(path, expected_database_sha256)
    expected_topics, expected = _storage_reference()
    objects, topic_objects = _round_objects, _topic_objects
    conn = sqlite3.connect(path.as_uri() + '?mode=rw', uri=True, timeout=0)
    try:
        with conn:
            conn.execute('BEGIN IMMEDIATE')
            if expected_database_sha256 is not None:
                _check_storage_snapshot(path, expected_database_sha256, conn)
            if len(expected_topics) != 4 or topic_objects(conn) != expected_topics:
                raise IntegrityError('未识别到工作区专题存储')
            existing = objects(conn)
            if existing and existing != expected:
                raise IntegrityError('工作轮结构不完整或版本不一致，未升级')
            if not existing:
                _create_round_schema(conn)
                if objects(conn) != expected:
                    raise IntegrityError('工作轮结构校验失败')
        return {'ok': True, 'created': not existing, 'tables': list(_APPEND_ONLY_TABLES)}
    finally:
        conn.close()


class WorkRounds:
    """通用工作轮次。

    参数
    ----
    workspace : 工作区根（必须已存在）。
    db        : 状态库路径；默认 `<workspace>/.autoresearch/runtime.sqlite3`（与既有各层同库）。
    host_verifier : 可选宿主核验器（`verify(kind, payload) -> dict` 或可调用对象）。
        ⛔ 不给 ⇒ `host_attested` 证据与压缩确认一律不通过（fail-closed）。
    executor  : 可选**受控执行器**（`executor(request) -> dict`）。给了才允许 `run_evidence()`
        把请求转交给它；⛔ 本模块自己**不执行**任何命令，也没有默认执行器。
    compaction_policy : "none"（默认，不要求压缩）| "required"（要求宿主压缩确认）。
        "required" 必须同时注入 `host_verifier`，否则拒绝构造——⛔ 不制造「永远压不掉」的轮次。
    clock     : 可选 `() -> float`；只影响本层记录时间与新鲜度判定。
    readonly  : True ⇒ 只允许 status / precheck / launch_problems，⛔ 不建库、不建表、不写盘。

    ⚠️ 本类不签发任何授权，也不获得任何新的执行能力：执行只能走既有的受保护路径。
    """

    def __init__(self, workspace, *, db=None, host_verifier=None, executor=None,
                 compaction_policy="none", clock=None, readonly=False):
        if not isinstance(workspace, (str, Path)):
            raise InputError("workspace 必须是路径")
        self.root = Path(workspace).resolve()
        if not self.root.is_dir():
            raise InputError(f"工作区不存在：{self.root}")
        if compaction_policy not in COMPACTION_POLICIES:
            raise InputError("compaction_policy 只接受 " + " / ".join(COMPACTION_POLICIES))
        if compaction_policy == "required" and host_verifier is None:
            raise InputError("compaction_policy='required' 但没注入宿主核验器："
                             "轮次会永远停在待压缩（⛔ 不制造压不掉的轮次）")
        self.db = Path(db).resolve() if db is not None else (self.root / STATE_DIR / DB_NAME)
        self.readonly = bool(readonly)
        self.clock = clock or time.time
        self.host_verifier = host_verifier
        self.executor = executor
        self.compaction_policy = compaction_policy
        self._store = None
        if not self.readonly:
            self.db.parent.mkdir(parents=True, exist_ok=True)
            self._store = Store(self.db)
            with self._store.transaction() as conn:
                _create_round_schema(conn)

    # -- 基础设施 -----------------------------------------------------------

    def _now(self) -> float:
        value = self.clock()
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            raise InputError("clock() 必须返回有限数值时间戳")
        return float(value)

    def _require_write(self):
        if self.readonly:
            raise InputError("只读模式：begin / pause / resume / finish / run_evidence / "
                             "ack-compaction 需要可写工作区")

    def _connect_ro(self):
        return ReadonlyStore(self.db).connect()

    # -- 读：全部派生，⛔ 不写第二份状态文件 --------------------------------

    def _load(self) -> dict:
        """读账。库不存在 / 表未建 ⇒ `readable=False`（**不是**「一轮都没有」的假状态）。"""
        empty = {"readable": False, "missing_tables": [], "rounds": [], "events": [],
                 "acks": []}
        if not self.db.is_file():
            return empty
        try:
            conn = self._connect_ro()
        except StoreError as exc:
            raise IntegrityError(f"状态库不可判（只读打开失败）：{exc}") from exc
        try:
            names = {row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            missing = [name for name in _APPEND_ONLY_TABLES if name not in names]
            if missing:
                return dict(empty, missing_tables=missing)
            rounds = [dict(row) for row in conn.execute(
                "SELECT * FROM wr_rounds ORDER BY created_at, rowid")]
            events = [dict(row) for row in conn.execute(
                "SELECT * FROM wr_events ORDER BY id")]
            acks = [dict(row) for row in conn.execute(
                "SELECT * FROM wr_acks ORDER BY created_at, rowid")]
        finally:
            conn.close()
        return {"readable": True, "missing_tables": [], "rounds": rounds,
                "events": events, "acks": acks}

    @staticmethod
    def _project(loaded) -> dict:
        """把「轮 + 事件 + 确认」重放成状态（纯函数）。"""
        rounds = {}
        for row in loaded["rounds"]:
            try:
                criteria = json.loads(row["criteria_json"])
            except (TypeError, ValueError, json.JSONDecodeError):
                criteria = []
            rounds[row["round_id"]] = {
                "round_id": row["round_id"], "exp": row["exp_id"],
                "workline": row["workline"], "seq": row["seq"], "session": row["session"],
                "work_type": row["work_type"], "objective": row["objective"],
                "criteria": criteria, "plan_sha256": row["plan_sha256"],
                "plan_ref": row["plan_ref"], "identity": row["identity"],
                "started_at": row["created_at"],
                "pauses": [], "resumes": [], "finish": None, "delegated": [], "ack": None,
            }
        for event in loaded["events"]:
            target = rounds.get(event["round_id"])
            if target is None:
                continue
            try:
                payload = json.loads(event["payload_json"])
            except (TypeError, ValueError, json.JSONDecodeError):
                payload = {"unparsable": True}
            payload = dict(payload) if isinstance(payload, dict) else {"value": payload}
            payload["_event_at"] = event["created_at"]
            kind = event["kind"]
            if kind == "round_pause":
                target["pauses"].append(payload)
            elif kind == "round_resume":
                target["resumes"].append(payload)
            elif kind == "round_finish" and target["finish"] is None:
                target["finish"] = payload
            elif kind == "execution_delegated":
                target["delegated"].append(payload)
        for ack in loaded["acks"]:
            try:
                covers = json.loads(ack["covers_json"])
            except (TypeError, ValueError, json.JSONDecodeError):
                covers = []
            for round_id in covers:
                if round_id in rounds:
                    rounds[round_id]["ack"] = ack
        for item in rounds.values():
            if item["finish"] is None:
                # 暂停**不是**结束：暂停中的轮次仍占着工作线，resume 后同 round_id 继续。
                item["paused"] = (bool(item["pauses"])
                                  and len(item["pauses"]) > len(item["resumes"]))
                item["state"] = "paused" if item["paused"] else "open"
            elif (item["finish"].get("compaction") or {}).get("pending") and item["ack"] is None:
                item["state"] = "finished_awaiting_compaction"
            else:
                item["state"] = "closed"
        return {"rounds": rounds, "acks": loaded["acks"]}

    @staticmethod
    def _busy(item) -> bool:
        """`open` / `paused` 都算「本轮未结束」——暂停不释放工作线。"""
        return item.get("state") in ("open", "paused")

    def _line_rounds(self, projection, workline) -> list[dict]:
        return [item for item in projection["rounds"].values() if item["workline"] == workline]

    def _pending_in(self, projection, workline=None) -> list[dict]:
        return [item for item in projection["rounds"].values()
                if item["state"] == "finished_awaiting_compaction"
                and (workline is None or item["workline"] == workline)]

    # -- 写：事务内查重 + 追加（BEGIN IMMEDIATE 串行化并发写） ----------------

    def _append(self, conn, round_id, kind, payload, actor):
        conn.execute(
            "INSERT INTO wr_events(round_id, kind, payload_json, actor, created_at) "
            "VALUES(?,?,?,?,?)",
            (round_id, kind, canonical_json(payload), actor, self._now()))
        return conn.execute("SELECT last_insert_rowid()").fetchone()[0]

    @staticmethod
    def _criteria(raw) -> list[dict]:
        if raw in (None, [], ()):
            return []
        if isinstance(raw, str):
            raw = [raw]
        if not isinstance(raw, (list, tuple)):
            raise InputError("criteria 必须是字符串列表")
        out, seen = [], set()
        for index, item in enumerate(raw, 1):
            text = _text(item, f"第 {index} 个验收项")
            if text in seen:
                raise InputError(f"验收项重复（同一项不能占两个编号）：{text}")
            seen.add(text)
            out.append({"id": f"c{len(out) + 1}", "text": text})
        return out

    def _defaults_from_plan(self, plan) -> tuple[str | None, list[str], str]:
        """从计划里取默认目标 / 验收项；⛔ 不替调用方编造验收标准。"""
        objective, criteria = None, []
        work = plan.get("work") if isinstance(plan.get("work"), dict) else {}
        if isinstance(work.get("objective"), str) and work["objective"].strip():
            objective = work["objective"].strip()
        if isinstance(work.get("acceptance"), str) and work["acceptance"].strip():
            criteria = [work["acceptance"].strip()]
        research = plan.get("research") if isinstance(plan.get("research"), dict) else {}
        if not criteria:
            criterion = research.get("criterion") if isinstance(
                research.get("criterion"), dict) else {}
            measure = criterion.get("measure")
            if isinstance(measure, str) and measure.strip():
                text = measure.strip()
                threshold = criterion.get("threshold")
                if isinstance(threshold, (str, int, float)) and str(threshold).strip():
                    text = f"{text}（判定：{threshold}）"
                criteria = [text]
        if objective is None:
            for key in ("goal_link", "hypothesis_id"):
                value = research.get(key)
                if isinstance(value, str) and value.strip():
                    objective = value.strip()
                    break
        return objective, criteria, work_types.classify(plan)

    def _plan_of(self, exp, plan, plan_path):
        if plan is not None:
            if not isinstance(plan, dict):
                raise InputError("plan 必须是 JSON 对象")
            return plan, None
        path = Path(plan_path) if plan_path else (self.root / STATE_DIR / exp / "plan.json")
        if not Path(path).is_file():
            return None, None
        try:
            obj = json.loads(Path(path).read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise InputError(f"计划读不出来：{path}：{exc}") from exc
        if not isinstance(obj, dict):
            raise InputError(f"计划必须是 JSON 对象：{path}")
        path = Path(path).resolve()
        try:
            rel = path.relative_to(self.root).as_posix()
        except ValueError:
            rel = path.as_posix()
        return obj, rel

    # -- begin --------------------------------------------------------------

    def begin(self, *, exp, session, workline, plan=None, plan_path=None,
              objective=None, criteria=None, work_type=None, note=None) -> dict:
        """冻结本轮「可验收目标 + 验收项」并开一轮（同一 workline 同时只许一轮未结束）。

        幂等：同一 payload（同 exp / workline / session / 计划 sha / 目标 / 验收项）重复 begin
        ⇒ 返回原 round_id 且 `replayed=True`，不追加第二条轮次。
        """
        self._require_write()
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        workline = validate_workline(workline)
        document, plan_ref = self._plan_of(exp, plan, plan_path)

        kind = work_types.classify(document) if document is not None else (
            work_type or "research")
        if work_type is not None and work_type not in work_types.KINDS:
            raise InputError("work_type 须为：" + ", ".join(work_types.KINDS))
        if document is not None and work_type is not None and work_type != kind:
            raise InputError(f"work_type={work_type} 与计划里的 work_type={kind} 不一致")
        plan_problems = None
        if document is not None:
            # 非 research 走最小计划；research 仍要完整方案（判据在 governance，本层不复制）。
            contract = work_types.validate_work(
                document if "work_type" in document else dict(document, work_type=kind))
            plan_problems = contract.get("plan_problems")
            if kind == "research" and not isinstance(document.get("research"), dict) \
                    and not criteria:
                raise InputError("research 类轮次仍要完整研究方案：plan.research 缺"
                                 "（⛔ 最小计划只适用于五类工程工作）")

        objective_text = _text(objective, "本轮目标", required=False)
        criteria_raw = criteria
        if document is not None:
            default_objective, default_criteria, _ = self._defaults_from_plan(document)
            objective_text = objective_text or default_objective
            if not criteria_raw:
                criteria_raw = default_criteria
        if not objective_text:
            raise InputError("缺本轮可验收目标：给 objective 或在计划里写 work.objective / "
                             "research.goal_link")
        frozen = self._criteria(criteria_raw)
        if not frozen:
            raise InputError("缺验收项：给 criteria 或在计划里写 work.acceptance / "
                             "research.criterion.measure（⛔ 没有验收项就无法判断这一轮算不算结束）")

        if plan is not None:
            plan_sha = _sha(plan)
        elif document is not None:
            plan_sha = _sha(document)
        else:
            plan_sha = None
        if plan_ref and plan_sha is not None:
            # 计划来自文件：sha 用**文件字节**（与既有 prepare / 冻结口径一致）。
            try:
                plan_sha = _sha_bytes(Path(plan_ref).read_bytes()
                                      if Path(plan_ref).is_absolute()
                                      else (self.root / plan_ref).read_bytes())
            except OSError:
                pass

        identity = _sha({"exp": exp, "workline": workline, "session": session,
                         "plan_sha256": plan_sha, "objective": objective_text,
                         "criteria": frozen})
        with self._store.transaction() as conn:
            loaded = self._load()
            projection = self._project(loaded)
            line = self._line_rounds(projection, workline)
            for item in line:
                if not self._busy(item):
                    continue
                if item["state"] == "paused":
                    raise RuleError(
                        f"工作线 {workline} 的轮次 {item['round_id']}（{item['exp']} · "
                        f"{item['session']}）处于**暂停**：暂停不释放工作线，先 resume 再继续，"
                        "或直接 finish 这一轮")
                # 幂等重放：同一 payload 在未结束的轮次上重复 begin ⇒ 返回原轮次，不追加。
                if item.get("identity") == identity:
                    return {"ok": True, "replayed": True, "round_id": item["round_id"],
                            "seq": item["seq"], "state": item["state"], "exp": item["exp"],
                            "workline": workline, "session": item["session"],
                            "work_type": item["work_type"], "objective": item["objective"],
                            "criteria": item["criteria"], "claim": CLAIM,
                            "plan_problems": plan_problems,
                            "note": "同一 payload 重复 begin：返回原轮次，未追加事件"}
                raise RuleError(
                    f"工作线 {workline} 前轮未结束（{item['round_id']} · {item['exp']} · "
                    f"{item['session']}）⇒ 同一串行工作线不能并行开新轮；先 finish 该轮")
            pending = self._pending_in(projection, workline)
            if pending:
                raise RuleError(
                    "前一轮已结束但压缩未确认（本工作区启用了压缩确认策略）：" +
                    "、".join(f"{p['round_id']}({p['exp']})" for p in pending) +
                    " ⇒ 先由宿主出 ack-compaction")
            seq = len(line) + 1
            round_id = "round-" + _sha({"identity": identity, "seq": seq})[:16]
            conn.execute(
                "INSERT INTO wr_rounds(round_id, exp_id, workline, seq, session, work_type,"
                " objective, criteria_json, plan_sha256, plan_ref, identity, created_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (round_id, exp, workline, seq, session, kind, objective_text,
                 canonical_json(frozen), plan_sha, plan_ref, identity, self._now()))
            try:
                self._store.ensure_experiment(exp, goal=objective_text, _connection=conn)
            except (StoreError, ValueError):
                # 实验登记失败不影响轮次账本身（非法 id 已被 validate_exp 挡过）。
                pass
            event_id = self._append(conn, round_id, "round_begin", {
                "schema": 1, "exp": exp, "workline": workline, "session": session,
                "work_type": kind, "objective": objective_text, "criteria": frozen,
                "plan_sha256": plan_sha, "plan_ref": plan_ref, "note": note,
                "plan_problems": plan_problems, "compaction_policy": self.compaction_policy,
                "claim": CLAIM, "permission_granted": False,
            }, session)
            return {"ok": True, "replayed": False, "round_id": round_id, "seq": seq,
                    "state": "open", "exp": exp, "workline": workline, "session": session,
                    "work_type": kind, "objective": objective_text, "criteria": frozen,
                    "plan_sha256": plan_sha, "plan_ref": plan_ref,
                    "plan_problems": plan_problems, "event_id": event_id, "claim": CLAIM,
                    "note": "目标与验收项已冻结；⛔ 本轮不放行任何命令 / 权限"}

    # -- pause / resume -----------------------------------------------------

    def _target(self, projection, round_id, exp, session=None) -> dict:
        item = projection["rounds"].get(round_id)
        if item is None:
            raise InputError(f"找不到轮次 {round_id}（先 begin；⛔ 不凭空操作一轮）")
        if item["exp"] != exp:
            raise RuleError(f"轮次 {round_id} 属于 {item['exp']}，不是 {exp}")
        if session is not None and item["session"] != session:
            raise RuleError(f"轮次 {round_id} 的负责人是 {item['session']}，"
                            f"当前会话 {session} 不能替它操作（⛔ 不许代签）")
        return item

    def pause(self, *, exp, round_id, session, reason, blockers=(), note=None) -> dict:
        """暂停本轮（**不是结束**）：`state='paused'`，同 round_id，resume 后继续。

        ⚠️ 暂停仍占工作线：同 workline 不能 begin 新轮；⛔ 不写 compaction（暂停没有「待压缩」）。
        """
        self._require_write()
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        round_id = validate_round_id(round_id)
        reason_text = _text(reason, "暂停理由")
        blocker_list = [str(b) for b in (blockers or ()) if str(b).strip()]
        with self._store.transaction() as conn:
            projection = self._project(self._load())
            item = self._target(projection, round_id, exp, session)
            if item["finish"] is not None:
                raise RuleError(f"轮次 {round_id} 已结束，不能再暂停（新目标请开新轮）")
            if item["state"] == "paused":
                previous = item["pauses"][-1]
                if previous.get("reason") == reason_text \
                        and previous.get("blockers") == blocker_list:
                    return {"ok": True, "replayed": True, "round_id": round_id,
                            "state": "paused", "verdict": "paused", "paused": True,
                            "compaction": {"required": False, "pending": False},
                            "claim": CLAIM,
                            "note": "同一暂停请求重复提交：返回原状态，未追加事件"}
                raise RuleError(f"轮次 {round_id} 已在暂停中（已有暂停理由）；⛔ 不叠第二条暂停，"
                                "继续就先 resume")
            event_id = self._append(conn, round_id, "round_pause", {
                "reason": reason_text, "blockers": blocker_list, "note": note,
                "exp": exp, "workline": item["workline"], "claim": CLAIM}, session)
            return {"ok": True, "replayed": False, "round_id": round_id, "state": "paused",
                    "verdict": "paused", "paused": True, "exp": exp,
                    "workline": item["workline"], "reason": reason_text,
                    "blockers": blocker_list, "event_id": event_id,
                    "compaction": {"required": False, "pending": False}, "claim": CLAIM,
                    "note": "暂停不是结束：同 round_id，resume 继续；仍占工作线，⛔ 不产生待压缩"}

    def resume(self, *, exp, round_id, session, note=None) -> dict:
        """恢复暂停中的本轮（**同 round_id**，不新建轮次）。幂等：连按两次只追加一次。"""
        self._require_write()
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        round_id = validate_round_id(round_id)
        with self._store.transaction() as conn:
            projection = self._project(self._load())
            item = self._target(projection, round_id, exp, session)
            if item["finish"] is not None:
                raise RuleError(f"轮次 {round_id} 已结束，不能 resume（新目标请开新轮）")
            if item["state"] != "paused":
                if item["pauses"] and len(item["resumes"]) >= len(item["pauses"]):
                    return {"ok": True, "replayed": True, "round_id": round_id,
                            "state": "open", "paused": False, "claim": CLAIM,
                            "note": "这一轮暂停已恢复过：返回原状态，未追加事件"}
                raise RuleError(f"轮次 {round_id} 当前不是暂停状态（state={item['state']}）")
            event_id = self._append(conn, round_id, "round_resume", {
                "note": note, "exp": exp, "workline": item["workline"], "claim": CLAIM},
                session)
            return {"ok": True, "replayed": False, "round_id": round_id, "state": "open",
                    "paused": False, "exp": exp, "workline": item["workline"],
                    "event_id": event_id, "claim": CLAIM,
                    "note": "已恢复同一轮次；⛔ 不新建轮、⛔ 不放行任何命令"}

    # -- 证据机械核验（⛔ 只证明字节与形状，不证明科学结论） ------------------

    def _repo_file(self, rel) -> tuple[str, Path, bytes]:
        if not isinstance(rel, str) or not rel.strip():
            raise InputError("证据缺 path")
        rel = rel.strip().replace("\\", "/")
        if rel.startswith("/") or re.match(r"^[A-Za-z]:", rel) or ".." in rel.split("/"):
            raise RuleError(f"证据路径必须是工作区内相对路径（不许绝对路径 / `..`）：{rel}")
        current = self.root
        for part in [p for p in rel.split("/") if p not in ("", ".")]:
            current = current / part
            if current.is_symlink():
                raise RuleError(f"证据路径经过符号链接（拒绝按链接身份记录）：{rel}")
        try:
            current.relative_to(self.root)
        except ValueError:
            raise RuleError(f"证据路径越出工作区：{rel}")
        if not current.exists():
            raise InputError(f"证据文件不存在：{rel}")
        if current.is_dir() or not current.is_file():
            raise RuleError(f"证据必须是普通文件（目录 / 设备文件不接受）：{rel}")
        raw = current.read_bytes()
        if not raw:
            raise RuleError(f"证据文件是空文件（空文件不能当证据）：{rel}")
        return current.relative_to(self.root).as_posix(), current, raw

    @staticmethod
    def _parse_test_log(text: str) -> dict:
        ran = None
        for pattern in (r"(?m)^Ran (\d+) tests?\b", r"(?m)^(\d+) tests? collected",
                        r"(?m)^=+ (\d+) passed"):
            match = re.search(pattern, text)
            if match:
                ran = int(match.group(1))
                break
        failed = 0
        for pattern in (r"(?m)^FAILED \((.*)\)", r"(?m)^(\d+) failed"):
            match = re.search(pattern, text)
            if match:
                failed = int(match.group(1)) if match.group(1).strip().isdigit() else 1
                break
        ok = None
        if re.search(r"(?m)^OK\b", text):
            ok = True
        elif failed or re.search(r"(?m)^FAILED\b", text):
            ok = False
        return {"ran": ran, "failed": failed, "ok": ok}

    @staticmethod
    def _resolve_pointer(document, pointer):
        tokens = ([token.replace("~1", "/").replace("~0", "~")
                   for token in pointer.split("/")[1:]]
                  if pointer.startswith("/") else pointer.split("."))
        node = document
        for token in tokens:
            if token == "":
                continue
            if isinstance(node, list):
                try:
                    node = node[int(token)]
                except (ValueError, IndexError) as exc:
                    raise KeyError(f"列表下标 {token} 不可用") from exc
            elif isinstance(node, dict):
                if token not in node:
                    raise KeyError(f"缺键 {token}")
                node = node[token]
            else:
                raise KeyError(f"路径 {token} 处不是对象 / 列表")
        return node

    @classmethod
    def _values_match(cls, expected, actual) -> tuple[bool, str]:
        if isinstance(expected, dict):
            if not isinstance(actual, dict):
                return False, f"证据文件里该位置是 {type(actual).__name__}，不是对象"
            for key, want in expected.items():
                if key not in actual:
                    return False, f"证据文件缺键 {key}"
                ok, why = cls._values_match(want, actual[key])
                if not ok:
                    return False, f"{key}: {why}"
            return True, ""
        if isinstance(expected, bool) or isinstance(actual, bool):
            return (expected == actual), f"{expected!r} != {actual!r}"
        return (expected == actual), f"{expected!r} != {actual!r}"

    def _check_evidence(self, entry, *, item, allow_preexisting) -> dict:
        if not isinstance(entry, dict):
            raise InputError("每条证据必须是 JSON 对象")
        kind = entry.get("kind")
        if kind not in EVIDENCE_KINDS:
            raise InputError(f"证据 kind 只接受 {'/'.join(EVIDENCE_KINDS)}：{kind!r}")
        outcome = entry.get("outcome") or "inconclusive"
        if outcome not in OUTCOMES:
            raise InputError(f"证据 outcome 只接受 {'/'.join(OUTCOMES)}：{outcome!r}")
        checked = {"path": None, "sha256": None, "bytes": None, "kind": kind,
                   "outcome": outcome, "criterion": entry.get("criterion"),
                   "note": entry.get("note"), "verified": True, "problems": [],
                   "fresh": True, "preexisting": False, "trust": None,
                   "execution_evidence": False, "claim": CLAIM}
        # `execution_record` 可以不带文件（只引用库里已有的执行记录）；其余种类必须有真字节。
        if kind != "execution_record" or entry.get("path"):
            rel, path, raw = self._repo_file(entry.get("path"))
            digest = _sha_bytes(raw)
            declared = entry.get("sha256")
            if declared is not None:
                declared = str(declared).lower()
                if not SHA_RE.match(declared):
                    raise InputError(f"证据 sha256 不是 64 位十六进制：{rel}")
                if declared != digest:
                    raise IntegrityError(f"证据与声明 sha256 不符（拒绝用未核字节当证据）：{rel} "
                                         f"声明 {declared[:16]}… 实际 {digest[:16]}…")
            checked.update({"path": rel, "sha256": digest, "bytes": len(raw)})
            try:
                mtime = path.stat().st_mtime
            except OSError as exc:
                raise InputError(f"证据读不到 mtime：{rel}：{exc}") from exc
            if mtime + 1.0 < item["started_at"]:
                checked["fresh"] = False
                checked["preexisting"] = True
                if not allow_preexisting:
                    checked["verified"] = False
                    checked["problems"].append(
                        "产物早于本轮开始时间（不能当本轮新证据；确需引用请显式 "
                        "allow_preexisting）")
        if kind == "execution_record":
            self._check_execution_record(entry, checked, item=item)
        elif kind == "test_result":
            raw = (self.root / checked["path"]).read_bytes()
            parsed = self._parse_test_log(raw.decode("utf-8", "replace"))
            checked["parsed"] = parsed
            # ⚠️ 边界：普通文件里的 `Ran N / OK` 只是字节与解析一致，不证明测试真的被执行过。
            checked["trust"] = "bytes+parse-only"
            if parsed["ran"] is None:
                checked["verified"] = False
                checked["problems"].append(
                    "测试日志里解析不出 `Ran N tests` / `N passed`（⛔ 不能凭文件存在当测试通过）")
            elif outcome == "met" and parsed["ok"] is not True:
                checked["verified"] = False
                checked["problems"].append("声明 met 但日志不是 OK（可能是 FAILED / 无法判定）")
            elif outcome == "not_met" and parsed["ok"] is True:
                checked["verified"] = False
                checked["problems"].append("声明 not_met 但日志是 OK（结论与证据相反）")
        elif kind == "artifact":
            checked["trust"] = "bytes-only"
        elif kind == "metric":
            self._check_metric((self.root / checked["path"]).read_bytes(), entry, checked)
        elif kind == "host_attested":
            self._check_host_attested(entry, checked, item=item, outcome=outcome)
        checked["problems"] = list(dict.fromkeys(checked["problems"]))
        return checked

    def _check_execution_record(self, entry, checked, *, item) -> None:
        """执行锚点：只引用**既有受保护执行路径**已经落库的 `wf_runs` / `wf_finishes`。

        ⛔ 本模块自己不会产生这种记录（不执行任何命令）；这里只做只读核对：
        记录存在、已结束、负责人一致、运行开始不早于本轮、退出码与声明相符。
        """
        run_id = entry.get("run_id")
        if not isinstance(run_id, str) or not run_id.strip():
            checked["verified"] = False
            checked["problems"].append("execution_record 必须给 run_id（引用既有执行记录）")
            return
        try:
            conn = self._connect_ro()
        except StoreError as exc:
            checked["verified"] = False
            checked["problems"].append(f"状态库不可判：{exc}")
            return
        try:
            names = {row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            if not {"wf_runs", "wf_finishes"} <= names:
                checked["verified"] = False
                checked["problems"].append(
                    "本工作区没有既有执行记录表（wf_runs / wf_finishes）：⛔ 通用轮次工具"
                    "不能自己造执行记录")
                return
            run = conn.execute("SELECT * FROM wf_runs WHERE run_id=?", (run_id,)).fetchone()
            finish = conn.execute(
                "SELECT * FROM wf_finishes WHERE run_id=?", (run_id,)).fetchone()
        finally:
            conn.close()
        if run is None:
            checked["verified"] = False
            checked["problems"].append(f"库里没有这条执行记录：{run_id}")
            return
        if finish is None:
            checked["verified"] = False
            checked["problems"].append(
                f"执行记录 {run_id} 还没结束：⛔ 未结束的运行不能当本轮达成证据")
            return
        exitcode = finish["exitcode"]
        checked["execution"] = {
            "run_id": run_id, "plan_id": run["plan_id"], "topic": run["topic"],
            "owner_session": run["owner_session"], "started_at": run["started_at"],
            "finished_at": finish["finished_at"], "exitcode": exitcode,
            "reason": finish["reason"],
            "argv": json.loads(run["argv_json"]) if isinstance(run["argv_json"], str) else None,
        }
        problems = checked["problems"]
        if run["owner_session"] != item["session"]:
            problems.append(f"该执行记录的负责人是 {run['owner_session']}，"
                            f"本轮负责人是 {item['session']}（⛔ 不能认领别人的执行）")
        # 显式绑定：同一会话的**旧运行**不能被任意借给新轮（⛔ 不接受「同 session 就行」）。
        plan_id = entry.get("plan_id")
        if not isinstance(plan_id, str) or not plan_id.strip():
            problems.append("execution_record 必须给 plan_id，显式绑定本轮的既是执行计划"
                            "（⛔ 不接受同一会话的任意旧运行）")
        elif run["plan_id"] != plan_id.strip():
            problems.append(f"执行记录的 plan_id={run['plan_id']} 与声明的 "
                            f"{plan_id.strip()} 不一致")
        if item.get("plan_sha256") and run["plan_sha256"] != item["plan_sha256"]:
            problems.append("执行记录的计划 sha 与本轮冻结计划不一致（不是同一份计划）")
        try:
            started = float(run["started_at"])
        except (TypeError, ValueError):
            started = None
        if started is not None and started + 1.0 < item["started_at"]:
            problems.append("该执行记录早于本轮开始时间（不是本轮的尝试）")
        if started is None:
            problems.append("执行记录没有可比的开始时间（无法证明发生在本轮之后）")
        declared = entry.get("code")
        if declared is not None:
            if exitcode is None:
                problems.append("该执行记录没有退出码（无法核对声明值）")
            elif int(declared) != int(exitcode):
                problems.append(f"声明的 code={declared} 与记录里的退出码 {exitcode} 不一致")
        if checked["outcome"] == "met" and exitcode != 0:
            problems.append(f"声明 met 但执行退出码 {exitcode}（非零退出不能当达成）")
        elif checked["outcome"] == "not_met" and exitcode == 0:
            problems.append("声明 not_met 但执行退出码 0（结论与证据相反，⛔ 不接受改标签）")
        if problems:
            checked["verified"] = False
            return
        # 仍是本地库 + 文件系统：⛔ 不是密码学证明，只证明「既有执行路径留下了这条记录」。
        checked["trust"] = "store-execution-record(store+fs)"
        checked["execution_evidence"] = True

    def _check_metric(self, raw, entry, checked) -> None:
        declared = entry.get("value")
        pointer = entry.get("value_path")
        checked["trust"] = "bytes+parse-only"
        if declared is None:
            checked["verified"] = False
            checked["problems"].append(
                "metric 证据必须给 value（期望值），⛔ 不接受凭印象填数")
            return
        if not isinstance(pointer, str) or not pointer.strip():
            checked["verified"] = False
            checked["problems"].append(
                "metric 证据必须给 value_path（证据文件里取数的 JSON 指针 / 点路径），"
                "⛔ 没有它就等于没读过数字")
            return
        try:
            document = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            checked["verified"] = False
            checked["problems"].append(f"metric 证据文件不是可解析 JSON，取不到数：{exc}")
            return
        try:
            actual = self._resolve_pointer(document, pointer)
        except KeyError as exc:
            checked["verified"] = False
            checked["problems"].append(
                f"metric 的 value_path 在证据文件里取不到值：{pointer}（{exc}）")
            return
        checked.update({"value_path": pointer, "value_actual": actual,
                        "value_declared": declared})
        ok, why = self._values_match(declared, actual)
        checked["value_match"] = ok
        if not ok:
            checked["verified"] = False
            checked["problems"].append(f"声明值与证据文件里的实测值不一致：{why}")

    def _check_host_attested(self, entry, checked, *, item, outcome) -> None:
        """宿主配对证据：**必须**由注入的核验器核过，并逐字段绑回本轮。

        ⛔ 不认只有 `attested_by` / `call_id` 的形状：没有核验器一律不算机械通过；
        ⛔ 本模块不读密钥、不签名、不部署。
        """
        host = entry.get("host_attested")
        if not isinstance(host, dict):
            checked["verified"] = False
            checked["problems"].append("host_attested 证据必须给 host_attested 对象")
            return
        problems = checked["problems"]
        if host.get("protocol") != EVIDENCE_PROTOCOL:
            problems.append(f"host_attested.protocol 必须是 {EVIDENCE_PROTOCOL}："
                            f"{host.get('protocol')!r}")
        call_id = host.get("call_id")
        if not isinstance(call_id, str) or not call_id.strip():
            problems.append("host_attested 缺 call_id（宿主核过的调用配对必须可指认）")
        bindings = {"exp": item["exp"], "round_id": item["round_id"],
                    "session": item["session"], "criterion": entry.get("criterion"),
                    "path": checked["path"], "sha256": checked["sha256"],
                    "outcome": outcome}
        for key, want in bindings.items():
            if want is None:
                problems.append(f"host_attested 无法绑定 {key}（本轮上下文缺该值）")
            elif host.get(key) != want:
                problems.append(f"host_attested 的 {key} 与本次证据不一致："
                                f"签的是 {host.get(key)!r}，实际 {want!r}")
        checked["host_attested"] = dict(host)
        checked["trust"] = "host-unverified"
        if problems:
            checked["verified"] = False
            return
        verdict = self._ask_host("work_round_evidence", host)
        if verdict is None:
            checked["verified"] = False
            problems.append("未接线宿主核验器（host_verifier）：未核过的 host 证据不能当达成证据")
            return
        if verdict.get("verified") is not True:
            checked["verified"] = False
            problems.append(f"宿主核验器未通过：{verdict.get('reason') or verdict}")
            return
        if verdict.get("session_id") not in (None, item["session"]):
            checked["verified"] = False
            problems.append(f"宿主核验器核到的会话 {verdict.get('session_id')} "
                            f"与轮次负责人 {item['session']} 不一致")
            return
        checked["trust"] = str(verdict.get("trust") or "host-verified")
        checked["execution_evidence"] = True

    def _ask_host(self, kind, payload):
        verifier = self.host_verifier
        if verifier is None:
            return None
        try:
            if hasattr(verifier, "verify"):
                result = verifier.verify(kind, payload)
            elif callable(verifier):
                result = verifier(kind, payload)
            else:
                return {"verified": False, "reason": "host_verifier 既不可调用也没有 verify()"}
        except (TypeError, ValueError, KeyError, OSError) as exc:
            return {"verified": False, "reason": f"宿主核验器报错：{type(exc).__name__}: {exc}"}
        return result if isinstance(result, dict) else None

    # -- run_evidence：只转交给注入的受控执行器（⛔ 本模块不执行任何命令） ----

    def run_evidence(self, *, exp, round_id, session, request) -> dict:
        """把一次执行请求交给**调用方注入的受控执行器**，并登记它返回的 run_id。

        ⛔ 本模块不 import subprocess、不 spawn、不开机、不受理自由命令：没有注入 `executor`
        ⇒ 直接拒（默认 fail-closed）。执行本身必须走既有的受保护路径（留下 `wf_runs` 记录），
        这里只把「这一轮委托了哪次执行」记进轮次账，并把它变成可核的 `execution_record` 证据。

        `request` 是交给执行器的不透明对象（本模块不解释、不执行）；执行器必须返回
        `{"run_id": "<既有执行路径的 run_id>"}`（可带说明字段）。
        """
        self._require_write()
        if self.executor is None:
            raise RuleError("本工具没有执行权：未注入受控执行器（executor）⇒ 拒绝。"
                            "执行必须走既有受保护路径，这里只接受它留下的 run_id")
        if request is None:
            raise InputError("request 不能为空（交给受控执行器的请求由调用方定义）")
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        round_id = validate_round_id(round_id)
        projection = self._project(self._load())
        item = self._target(projection, round_id, exp, session)
        if item["finish"] is not None:
            raise RuleError(f"轮次 {round_id} 已结束：⛔ 不能事后补执行")
        try:
            result = self.executor(request)
        except (OSError, ValueError, TypeError) as exc:
            raise InputError(f"受控执行器拒绝 / 失败：{type(exc).__name__}: {exc}") from exc
        if not isinstance(result, dict):
            raise RuleError("受控执行器必须返回对象（至少含 run_id）")
        run_id = result.get("run_id")
        if not isinstance(run_id, str) or not run_id.strip():
            raise RuleError("受控执行器没有返回 run_id：无法绑定既有执行记录")
        self._require_finished_run(run_id.strip(), item)
        with self._store.transaction() as conn:
            event_id = self._append(conn, round_id, "execution_delegated", {
                "exp": exp, "workline": item["workline"], "session": session,
                "run_id": run_id.strip(), "request_sha256": _sha(request),
                "executor": type(self.executor).__name__, "claim": CLAIM,
                "note": "只记录「这一轮委托了哪次执行」；⛔ 不证明结果正确，执行由调用方的受控路径负责",
            }, session)
        return {"ok": True, "run_id": run_id.strip(), "round_id": round_id,
                "event_id": event_id, "claim": CLAIM,
                "evidence": {"kind": "execution_record", "run_id": run_id.strip(),
                             "outcome": "inconclusive"},
                "note": "已登记委托；把 evidence 交给 finish 时还要给 criterion 与 outcome"}

    def _require_finished_run(self, run_id, item) -> dict:
        """核对既有执行记录存在、已结束、负责人一致（⛔ 只读，不产生任何执行）。"""
        try:
            conn = self._connect_ro()
        except StoreError as exc:
            raise RuleError(f"状态库不可判：{exc}") from exc
        try:
            names = {row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}
            if not {"wf_runs", "wf_finishes"} <= names:
                raise RuleError("本工作区没有既有执行记录表（wf_runs / wf_finishes）："
                                "⛔ 通用轮次工具不能自己造执行记录")
            run = conn.execute("SELECT * FROM wf_runs WHERE run_id=?", (run_id,)).fetchone()
            finish = conn.execute(
                "SELECT * FROM wf_finishes WHERE run_id=?", (run_id,)).fetchone()
        finally:
            conn.close()
        if run is None:
            raise RuleError(f"执行器返回的 run_id 在库里不存在：{run_id}")
        if finish is None:
            raise RuleError(f"执行记录 {run_id} 还没结束：⛔ 未结束的运行不能登记进本轮")
        if run["owner_session"] != item["session"]:
            raise RuleError(f"执行记录 {run_id} 属于 {run['owner_session']}，"
                            f"不是本轮负责人 {item['session']}（⛔ 不许认领）")
        try:
            started = float(run["started_at"])
        except (TypeError, ValueError) as exc:
            raise RuleError(f"执行记录 {run_id} 没有可比的开始时间：{exc}") from exc
        # 只接受**本轮开始之后**的运行：同一会话的旧运行不能被借给新轮当锚点。
        if started + 1.0 < item["started_at"]:
            raise RuleError(f"执行记录 {run_id} 早于本轮开始时间：⛔ 旧运行不能当本轮的尝试")
        if item.get("plan_sha256") and run["plan_sha256"] != item["plan_sha256"]:
            raise RuleError(f"执行记录 {run_id} 的计划 sha 与本轮冻结计划不一致（不是同一份计划）")
        return {"run_id": run_id, "exitcode": finish["exitcode"], "topic": run["topic"],
                "plan_id": run["plan_id"]}

    # -- finish -------------------------------------------------------------

    def finish(self, *, exp, round_id, session, verdict, evidence=(), summary=None,
               reason=None, blockers=(), allow_preexisting=False) -> dict:
        """结束本轮：核机械证据与判据，区分 success / ended_unmet，并按策略处理压缩。

        ⚠️ `verdict='paused'` 只为**兼容**：等价于 `pause()`（暂停不是结束，不写待压缩）。

        幂等：完全相同的 (verdict, reason, summary, 证据清单) 重复提交 ⇒ `replayed=True`；
        参数不同 ⇒ 拒绝（⛔ 不允许把已结束的轮次改判）。
        """
        if verdict == "paused":
            result = self.pause(exp=exp, round_id=round_id, session=session,
                                reason=reason, blockers=blockers)
            return dict(result, mapped_from="finish(verdict=paused)",
                        note=result.get("note", "") +
                        "（finish(verdict='paused') 已映射为 pause：本轮仍是当前轮，可 resume）")
        self._require_write()
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        round_id = validate_round_id(round_id)
        if verdict not in VERDICTS:
            raise InputError(f"verdict 只接受 {'/'.join(VERDICTS)}：{verdict!r}")
        reason_text = _text(reason, "结束理由", required=False)
        summary_text = _text(summary, "本轮摘要", required=False)
        blocker_list = [str(b) for b in (blockers or ()) if str(b).strip()]
        if isinstance(evidence, dict):
            evidence = [evidence]
        if evidence in (None, ()):
            evidence = []
        if not isinstance(evidence, (list, tuple)):
            raise InputError("evidence 必须是条目列表或单个条目对象")
        entries = [dict(entry) for entry in evidence]
        fingerprints = [self._fingerprint(entry) for entry in entries]

        with self._store.transaction() as conn:
            projection = self._project(self._load())
            item = self._target(projection, round_id, exp, session)
            if item["finish"] is not None:
                previous = item["finish"]
                same = (previous.get("verdict") == verdict
                        and previous.get("reason") == reason_text
                        and previous.get("summary") == summary_text
                        and previous.get("evidence_fingerprint") == fingerprints)
                if same:
                    return {"ok": True, "replayed": True, "round_id": round_id,
                            "verdict": previous.get("verdict"), "state": item["state"],
                            "compaction": previous.get("compaction"), "claim": CLAIM,
                            "scientific_claim": False,
                            "note": "完全相同的结束请求重复提交：返回原结果，未追加事件"}
                raise RuleError(f"轮次 {round_id} 已结束（verdict={previous.get('verdict')}）；"
                                "⛔ 不允许改判 / 二次结束，新目标请开新轮")
            known = [criterion["id"] for criterion in item["criteria"]]
            checked, by_criterion = [], {}
            for entry in entries:
                criterion = entry.get("criterion")
                if not isinstance(criterion, str) or not criterion.strip():
                    raise InputError("每条证据必须给 criterion。请填写冻结的验收项编号或完整原文。")
                matches = [row["id"] for row in item["criteria"]
                           if criterion in (row["id"], row["text"])]
                if not matches:
                    raise RuleError(f"证据指向未知验收项 {criterion}"
                                    f"（本轮冻结的验收项是 {known}）")
                if len(matches) != 1:
                    raise RuleError(f"验收项有歧义：{criterion} 对应多个编号 {matches}。请改用唯一的编号或原文。")
                # 先用请求原值核验宿主签名。只在核验结果中按冻结编号归组。
                result = self._check_evidence(entry, item=item,
                                              allow_preexisting=allow_preexisting)
                result["criterion"] = matches[0]
                checked.append(result)
                by_criterion.setdefault(matches[0], []).append(result)
            per_criterion = []
            for criterion in item["criteria"]:
                rows = by_criterion.get(criterion["id"], [])
                verified = [row for row in rows if row["verified"]]
                outcomes = [row["outcome"] for row in verified]
                outcome = ("met" if outcomes and all(value == "met" for value in outcomes)
                           else "not_met" if "not_met" in outcomes
                           else "inconclusive")
                per_criterion.append({
                    "id": criterion["id"], "text": criterion["text"],
                    "outcome": outcome if verified else "unverified",
                    "verified": bool(verified),
                    "fresh": any(row["fresh"] for row in verified) if verified else False,
                    "anchor": any(row.get("execution_evidence") for row in verified),
                    "evidence_count": len(rows),
                    "trust": sorted({str(row.get("trust") or "unknown") for row in rows}),
                    "problems": [problem for row in rows for problem in row["problems"]][:6],
                })
            problems, unaddressed = self._verdict_problems(
                verdict, reason_text, per_criterion)
            if problems:
                raise RuleError("结束判据不成立：" + "；".join(dict.fromkeys(problems)),
                                problems=problems)
            anchors = [{"criterion": row["criterion"], "kind": row["kind"],
                        "path": row["path"], "sha256": row["sha256"],
                        "run_id": (row.get("execution") or {}).get("run_id"),
                        "trust": row.get("trust")}
                       for row in checked
                       if row.get("verified") and row.get("execution_evidence")]
            weak = [row["id"] for row in per_criterion
                    if row["verified"] and not row["anchor"]]
            summary_sha = _sha({"verdict": verdict, "round_id": round_id,
                                "criteria": per_criterion, "summary": summary_text,
                                "reason": reason_text})
            if self.compaction_policy == "required":
                request_id = "cmp-" + _sha({"round_id": round_id,
                                            "summary_sha256": summary_sha})[:16]
                compaction = {"required": True, "pending": True, "policy": "required",
                              "request_id": request_id, "summary_sha256": summary_sha,
                              "note": "本工作区启用了压缩确认：下一轮 begin 前要有宿主确认"}
            else:
                # 默认策略：⛔ 不假装未部署能压 —— 明确写出「本工作区没启用压缩确认」。
                compaction = {"required": False, "pending": False, "policy": "none",
                              "note": "本工作区未启用压缩确认（宿主接口未接线 / 策略为 none）；"
                                      "⛔ 本工具不压缩、也不宣称已压缩"}
            event_id = self._append(conn, round_id, "round_finish", {
                "verdict": verdict, "reason": reason_text, "summary": summary_text,
                "blockers": blocker_list, "criteria": per_criterion,
                "unaddressed": unaddressed, "execution_anchors": anchors,
                "weak_criteria": weak,
                "evidence": [{key: row[key] for key in
                              ("criterion", "path", "kind", "sha256", "outcome",
                               "verified", "fresh", "trust", "problems")} for row in checked],
                "evidence_fingerprint": fingerprints, "compaction": compaction,
                "exp": exp, "workline": item["workline"], "claim": CLAIM,
                "scientific_claim": False,
            }, session)
            return {"ok": True, "replayed": False, "round_id": round_id, "verdict": verdict,
                    "state": "finished_awaiting_compaction" if compaction["pending"]
                    else "closed",
                    "exp": exp, "workline": item["workline"], "criteria": per_criterion,
                    "unaddressed": unaddressed, "execution_anchors": anchors,
                    "weak_criteria": weak,
                    "evidence": [{"criterion": row["criterion"], "path": row["path"],
                                  "kind": row["kind"], "sha256": row["sha256"],
                                  "outcome": row["outcome"], "verified": row["verified"],
                                  "fresh": row["fresh"], "trust": row.get("trust"),
                                  "execution_evidence": bool(row.get("execution_evidence"))}
                                 for row in checked],
                    "compaction": compaction, "event_id": event_id, "claim": CLAIM,
                    "scientific_claim": False,
                    "note": "只登记结束与机械证据：⛔ 不宣称结论正确；机械证据不等于科学验证"}

    @staticmethod
    def _fingerprint(entry) -> dict:
        if not isinstance(entry, dict):
            return {"unparsable": str(entry)[:200]}
        keep = ("criterion", "kind", "path", "sha256", "run_id", "code", "outcome",
                "value", "value_path")
        return {key: entry.get(key) for key in keep if key in entry}

    @staticmethod
    def _verdict_problems(verdict, reason, per_criterion) -> tuple[list[str], list[dict]]:
        """返回 `(阻断问题, 未取证验收项)`。

        * success：**每个**冻结验收项都要有机械通过且 fresh 的 met 证据，且至少一条执行锚点；
        * ended_unmet：要有结束理由 + 至少一项机械通过且 not_met / inconclusive；其余项如实列进
          `unaddressed`（⛔ 不假装已验收）；
        * paused：只要理由（这条通常已被 `finish(verdict='paused')` 映射到 pause）。
        """
        problems: list[str] = []
        unaddressed: list[dict] = []
        if verdict == "success":
            for row in per_criterion:
                if not row["verified"]:
                    problems.append(f"验收项 {row['id']} 没有机械通过的证据：" +
                                    ("；".join(row["problems"][:2]) if row["problems"]
                                     else "缺证据"))
                elif row["outcome"] != "met":
                    problems.append(f"验收项 {row['id']} 的证据结论是 {row['outcome']}，不是 met"
                                    "（⛔ 不能把未达成标成成功）")
                elif not row["fresh"]:
                    problems.append(f"验收项 {row['id']} 只有早于本轮开始的旧产物，"
                                    "不算本轮达成证据")
            if not any(row["anchor"] for row in per_criterion):
                problems.append(
                    "success 至少要有**一条真实执行锚点**：既有执行路径落库的 execution_record "
                    "或宿主核验过的 host_attested。测试日志 / 产物字节只是「文件里这么写着」，"
                    "⛔ 不能单独证明这些动作真的执行过")
        elif verdict == "ended_unmet":
            if not reason:
                problems.append("ended_unmet 必须给结束 / 停止理由（reason）")
            unmet = [row for row in per_criterion
                     if row["verified"] and row["outcome"] in ("not_met", "inconclusive")]
            if not unmet:
                problems.append("ended_unmet 至少要有**一项**机械通过且结论为 not_met / "
                                "inconclusive 的证据（⛔ 不许只改标签绕门）")
            for row in per_criterion:
                if row["evidence_count"] == 0:
                    unaddressed.append({"id": row["id"], "text": row["text"],
                                        "reason": "本轮没有为这项提供任何证据"})
                elif not row["verified"]:
                    problems.append(f"验收项 {row['id']} 的证据没通过机械核验：" +
                                    "；".join(row["problems"][:2]))
        else:  # paused
            if not reason:
                problems.append("paused 必须给暂停理由（reason）")
        return problems, unaddressed

    # -- 只读派生 -----------------------------------------------------------

    def rounds(self, *, workline=None) -> list[dict]:
        projection = self._project(self._load())
        items = sorted(projection["rounds"].values(),
                       key=lambda row: (row["started_at"], row["seq"]))
        if workline is not None:
            validate_workline(workline)
            items = [row for row in items if row["workline"] == workline]
        return items

    def pending_compaction(self, *, workline=None) -> list[dict]:
        """只读：所有「已结束且本轮启用了压缩确认、但还没被确认」的轮。"""
        out = [{"round_id": row["round_id"], "exp": row["exp"],
                "workline": row["workline"], "session": row["session"],
                "verdict": (row["finish"] or {}).get("verdict"),
                "request_id": ((row["finish"] or {}).get("compaction") or {}).get("request_id")}
               for row in self._pending_in(self._project(self._load()), workline)]
        out.sort(key=lambda row: row.get("round_id") or "")
        return out

    def status(self, *, exp=None, workline=None, round_id=None) -> dict:
        """只读投影：全部由账派生，⛔ 不写第二份状态文件。"""
        if exp is not None:
            validate_exp(exp)
        if workline is not None:
            validate_workline(workline)
        loaded = self._load()
        projection = self._project(loaded)
        items = sorted(projection["rounds"].values(),
                       key=lambda row: (row["started_at"], row["seq"]))
        can_begin = loaded['readable'] and self._can_begin(projection, workline)
        if exp is not None:
            items = [row for row in items if row["exp"] == exp]
        if workline is not None:
            items = [row for row in items if row["workline"] == workline]
        if round_id is not None:
            validate_round_id(round_id)
            items = [row for row in items if row["round_id"] == round_id]
        pending = [{"round_id": row["round_id"], "exp": row["exp"],
                    "workline": row["workline"], "session": row["session"],
                    "verdict": (row["finish"] or {}).get("verdict"),
                    "request_id": ((row["finish"] or {}).get("compaction") or {})
                    .get("request_id")}
                   for row in items if row["state"] == "finished_awaiting_compaction"]
        return {
            "ok": loaded["readable"], "readable": loaded["readable"],
            "missing_tables": loaded["missing_tables"],
            "compaction_policy": self.compaction_policy,
            "rounds": [{
                "round_id": row["round_id"], "exp": row["exp"],
                "workline": row["workline"], "seq": row["seq"],
                "session": row["session"], "work_type": row["work_type"],
                "objective": row["objective"], "criteria": row["criteria"],
                "state": row["state"], "started_at": row["started_at"],
                "paused": row["state"] == "paused",
                "pause": ({"reason": row["pauses"][-1].get("reason"),
                           "blockers": row["pauses"][-1].get("blockers"),
                           "count": len(row["pauses"]),
                           "resumed_count": len(row["resumes"])}
                          if row["pauses"] else None),
                "verdict": (row["finish"] or {}).get("verdict"),
                "reason": (row["finish"] or {}).get("reason"),
                "criteria_result": (row["finish"] or {}).get("criteria"),
                "execution_anchors": (row["finish"] or {}).get("execution_anchors"),
                "weak_criteria": (row["finish"] or {}).get("weak_criteria"),
                "delegated_executions": len(row["delegated"]),
                "compaction": {
                    "required": bool(((row["finish"] or {}).get("compaction") or {})
                                     .get("required")),
                    "pending": row["state"] == "finished_awaiting_compaction",
                    "request_id": ((row["finish"] or {}).get("compaction") or {})
                    .get("request_id"),
                    "acked_at": (row["ack"] or {}).get("created_at"),
                    "ack_scope": (row["ack"] or {}).get("scope"),
                    "ack_trust": (row["ack"] or {}).get("trust"),
                },
            } for row in items],
            "pending_compaction": pending,
            "can_begin_next": can_begin,
            "exp": exp, "workline": workline, "round_id": round_id,
            "source": "wr_rounds / wr_events / wr_acks（SQLite 同库）",
            "claim": CLAIM, "scientific_claim": False,
            "note": "全部由库里的轮次账派生；⛔ 不写第二份状态文件，⛔ 不代表科学结论",
        }

    @staticmethod
    def _can_begin(projection, workline) -> bool:
        for item in projection["rounds"].values():
            if workline is not None and item["workline"] != workline:
                continue
            if WorkRounds._busy(item):
                return False
            if item["state"] == "finished_awaiting_compaction":
                return False
        return True

    def precheck(self, *, exp=None, workline=None, session=None) -> dict:
        """begin 前的只读检查（⛔ 不抢锁、不写盘）。"""
        session = normalize_session(session or os.environ.get(SESSION_ENV))
        state = self.status(workline=workline)
        problems = []
        if not state["readable"]:
            problems.append("轮次账不可判：状态库或 wr_* 表不存在"
                            "（⛔ 不当作「一轮都没有」）")
        busy = [row for row in state["rounds"] if row["state"] in ("open", "paused")]
        if workline is not None and busy:
            row = busy[-1]
            problems.append(f"工作线 {workline} 有未结束轮次 {row['round_id']}"
                            f"（{row['exp']} / {row['session']} · {row['state']}）⇒ 先 finish")
        if workline is not None and state["pending_compaction"]:
            problems.append("有已结束轮的压缩未确认：" +
                            "、".join(row["round_id"] for row in state["pending_compaction"]))
        if exp is not None:
            validate_exp(exp)
            own = [row for row in state["rounds"] if row["exp"] == exp]
            if not own:
                problems.append(f"本 exp {exp} 还没有任何轮次：先 begin 冻结目标与验收项")
            elif session is not None and own[-1]["session"] != session:
                problems.append(f"本 exp 最近的轮次属于 {own[-1]['session']}，"
                                "当前会话不能接手")
        return {"ok": not problems, "problems": problems, "workline": workline,
                "session": session, "status": state, "claim": CLAIM}

    def launch_problems(self, *, exp, session=None, workline=None,
                        allow_implicit_workline=True) -> list[str]:
        """启动前闸的**只读**接缝：**无轮次归属 ⇒ 返回 []**（旧实验照旧，⛔ 不误伤）。

        判据（跨 exp，因为一条工作线可以跨实验）——按「判断需不需要 exp」分三层：

          ① 本会话有任何「已结束且待压缩确认」的轮次 ⇒ 拒（**不依赖 exp**）；
          ② 本工作线在**别的 exp** 仍有 open / paused 轮次 ⇒ 拒（exp 不可映射时按保守口径：
             该工作线上任何未结束轮都算「别的实验」，⛔ 不当作没有冲突）；
          ③ 本 exp 自己的轮次：没有 open 轮（或只有 paused）⇒ 拒；open 轮的负责人必须等于
             当前会话（**只在 exp 形状可映射时判**）；
          ④ 本会话在别处还有 open / paused ⇒ 拒（**不依赖 exp**，⛔ 不被计划号形状短路）。

        ⚠️ `exp` 是**计划号**（生产由 `Workflow._gate` 第 9 步传入，不保证是 `wf`/`wr` 的
        token 形状）。计划号不是 `EXP_RE` 形状时**只跳过 ③ 这一层**（本 exp 自己的 open 轮
        无从判），① / ② / ④ 照旧 —— ⛔ 不因为一个自由文本计划号就把整段闸跳过（那等于
        静默失效），也⛔ 不把「不可映射」当成「实验非法」：不追加任何拒绝理由，边界由闸写进
        `checks.work_round` 的 `exp_mapped` / `note`。

        `allow_implicit_workline`（**显式开关，默认 True 保旧用法**）：
          * True（默认）⇒ `workline is None` 时仍按旧别名读
            `<root>/.autoresearch/<exp>/plan.json`（直接调用本接缝、手里没有计划对象的旧用法）；
          * False ⇒ **不读那个文件**：调用方已经给了真实计划（哪怕它没声明工作线），
            ⛔ 不允许一份过期的隐式文件覆盖「实际计划未声明」或注入别的工作线造成错误拦截。
            `Workflow._work_round_gate` 在 `plan is not None` 时固定传 False。

        ⛔ 本函数**不写盘**（`readonly=True` 构造即可），也⛔ 不给任何执行资格。自 2026-12-11
        （r281）起它是生产调用（`Workflow._gate` 第 9 步），不再只是「等调用方的接缝」。
        """
        if not self.db.is_file():
            return []
        exp_problem = None
        try:
            exp = validate_exp(exp)
        except InputError as exc:
            # 计划号形状不可映射：只跳过 ③（本 exp 自己的 open 轮），其余判据照旧执行。
            exp_problem = str(exc)
            exp = None
        if workline is not None:
            validate_workline(workline)
        session = normalize_session(session or os.environ.get(SESSION_ENV))
        try:
            state = self.status()
        except (OSError, ValueError, TypeError) as exc:
            return [f"轮次账不可判（拒绝据此启动）：{exc}"]
        if not state["readable"]:
            # 库在但没有 wr_* 表 ⇒ 这套轮次账还没启用（旧工作区照旧，⛔ 不误伤旧实验）。
            return []
        workline_problem = None
        if workline is None and exp is not None and allow_implicit_workline:
            # legacy 隐式路径：**只有调用方明确允许**（默认；手里没有真实计划）才读这个文件。
            workline, workline_problem = self._plan_workline(exp)
        rounds = state["rounds"]
        problems: list[str] = []
        if workline_problem is not None:
            problems.append(workline_problem)
        # ① 本会话待压缩：不依赖 exp 能不能映射。
        if session is not None:
            mine = [row for row in state["pending_compaction"]
                    if row["session"] == session]
            if mine:
                problems.append("本会话有已结束但压缩未确认的轮次，下一轮不能开始：" +
                                "、".join(f"{row['round_id']}({row['exp']})" for row in mine))
        # ② 工作线跨 exp 串行：exp 不可映射时把该线所有未结束轮都算「别的实验」（保守）。
        if workline is not None:
            elsewhere = [row for row in rounds
                         if row["workline"] == workline
                         and (exp is None or row["exp"] != exp)
                         and row["state"] in ("open", "paused")]
            if elsewhere:
                problems.append(
                    f"工作线 {workline} 在别的实验里仍未结束：" +
                    "、".join(f"{row['round_id']}({row['exp']} · {row['state']})"
                             for row in elsewhere) +
                    " ⇒ 同一串行工作线不能并行起跑")
        if exp is not None:
            own = [row for row in rounds if row["exp"] == exp]
            if own or workline is not None:
                own_open = [row for row in own if row["state"] == "open"]
                own_paused = [row for row in own if row["state"] == "paused"]
                if own_paused and not own_open:
                    problems.append(f"本 exp 的轮次 {own_paused[-1]['round_id']} 处于暂停："
                                    "先 resume 再启动")
                elif not own_open:
                    problems.append("本 exp 还没有打开的轮次：先 work-round begin 冻结目标与验收项")
                elif session is not None and own_open[-1]["session"] != session:
                    # 「返回阻挡的轮次及继续位置」（§15.9.2-1）：点明是哪一轮、属于谁、怎么接手。
                    problems.append(f"打开中的轮次属于 {own_open[-1]['session']}，"
                                    f"当前会话不能接手启动（阻挡的轮次 {own_open[-1]['round_id']}："
                                    "先由原会话 finish，或按同一会话继续）")
            elif session is not None:
                mine = [row for row in rounds if row["session"] == session
                        and row["state"] in ("open", "paused")]
                if mine:
                    problems.append(
                        "本会话仍有未结束的轮次，不能在这个 exp 上起跑：" +
                        "、".join(f"{row['round_id']}({row['exp']} · {row['workline']} · "
                                 f"{row['state']})" for row in mine[:4]) +
                        " ⇒ 先 finish 那一轮（或在计划里声明 workline 以便分线）")
        elif session is not None:
            # exp 不可映射：③ 跳过（壳里没有可判的 exp），④ 照旧 —— 会话级判据不被形状短路。
            mine = [row for row in rounds if row["session"] == session
                    and row["state"] in ("open", "paused")]
            if mine:
                problems.append(
                    "本会话仍有未结束的轮次，不能在这个 exp 上起跑：" +
                    "、".join(f"{row['round_id']}({row['exp']} · {row['workline']} · "
                             f"{row['state']})" for row in mine[:4]) +
                    " ⇒ 先 finish 那一轮（或在计划里声明 workline 以便分线；"
                    f"计划号不满足轮次 exp 形状：{exp_problem}）")
        return problems

    def _plan_workline(self, exp):
        """legacy 隐式路径：`<root>/.autoresearch/<exp>/plan.json` 里的工作线。

        返回 ``(workline, problem)``：文件不存在 / 读不出来 ⇒ ``(None, None)``（旧行为：
        ⛔ 不据此拒绝）；文件里**显式写了坏值** ⇒ ``(None, problem)``（⛔ 不静默当成没声明）。

        ⚠️ 生产主链的计划落在 `topics/<topic>/plans/<plan>/plan.json`（`lifecycle.plan_projection`），
        不在这个路径上；`Workflow._gate` 现在把**手中已解析的 plan_obj** 直接交给
        `launch_problems(workline=…)`，本路径只服务「调用方没给计划」的旧用法。
        """
        path = self.root / STATE_DIR / exp / "plan.json"
        if not path.is_file():
            return None, None
        try:
            plan = json.loads(path.read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            return None, None
        if not isinstance(plan, dict):
            return None, None
        return plan_workline(plan)

    # -- ack-compaction：只登记宿主接口状态（⛔ 不移植密钥、不部署） -----------

    def ack_compaction(self, *, exp, session, attestation, round_ids=None, scope=None):
        """登记宿主签出的压缩确认：把被覆盖的 pending 轮标成 closed。

        ⛔ 本模块**没有**密钥、不做 HMAC、不接受调用方自报的 `attested_by`：
        必须由注入的 `host_verifier` 对 `("work_round_compaction", 证词)` 返回
        `{"verified": True, "session_id": …}`。未接线 ⇒ 拒绝，轮次保持 pending。
        """
        self._require_write()
        exp = validate_exp(exp)
        session = validate_session(normalize_session(session) or session)
        att = self._attestation(attestation)
        if att.get("protocol") != COMPACTION_PROTOCOL:
            raise RuleError(f"attestation.protocol 必须是 {COMPACTION_PROTOCOL}："
                            f"{att.get('protocol')!r}")
        nonce = att.get("nonce")
        if not isinstance(nonce, str) or len(nonce.strip()) < 8:
            raise RuleError("attestation 缺有效 nonce（一次性防重放）")
        scope_value = scope or att.get("scope")
        if scope_value not in ("round", "overall"):
            raise RuleError(f"attestation.scope 只接受 round / overall：{scope_value!r}")
        if scope and att.get("scope") and scope != att.get("scope"):
            raise RuleError(f"命令行 scope={scope} 与证词 scope={att.get('scope')} 不一致"
                            "（⛔ 不能放大覆盖范围）")
        covers = att.get("covers")
        if not isinstance(covers, list) or not covers or not all(
                isinstance(value, str) for value in covers):
            raise RuleError("attestation.covers 必须是非空的轮次号列表")
        summary_sha = att.get("summary_sha256")
        if not isinstance(summary_sha, str) or not SHA_RE.match(summary_sha.lower()):
            raise RuleError("attestation.summary_sha256 必须是 64 位十六进制（压缩产物字节摘要）")
        owner = att.get("session")
        if not isinstance(owner, str) or not SESSION_RE.match(owner):
            raise RuleError("attestation.session 必须是签出这份确认的会话（session-<id>）")
        if owner != session:
            raise RuleError(f"证词签名会话 {owner} 与当前调用会话 {session} 不一致："
                            "⛔ 不能替别的会话做压缩确认")
        if round_ids:
            if sorted(set(round_ids)) != sorted(set(covers)):
                raise RuleError("命令行 covers 与证词 covers 不一致："
                                f"证词 {sorted(set(covers))} · 命令行 {sorted(set(round_ids))}；"
                                "⛔ 覆盖集合只能由宿主在证词里签出")
        verdict = self._ask_host("work_round_compaction", att)
        if verdict is None:
            raise RuleError("未接线宿主核验器（host_verifier）：压缩确认无法核验 ⇒ 拒绝放行，"
                            "轮次保持 pending（⛔ 没有 shape-only 旁路）")
        if verdict.get("verified") is not True:
            raise RuleError(f"宿主核验器未通过压缩确认：{verdict.get('reason') or verdict}")
        if verdict.get("session_id") not in (None, session):
            raise RuleError(f"宿主核验器核到的会话 {verdict.get('session_id')} "
                            f"与调用会话 {session} 不一致")
        attestation_sha = _sha(att)
        wanted = sorted(set(covers))
        trust = str(verdict.get("trust") or "host-verified")
        # 只有真验过 HMAC 的核验器才算「密码学确认」；其它 trust 如实标 False，⛔ 不冒充 hmac。
        hmac_verified = trust in ("hmac", "host-hmac")
        with self._store.transaction() as conn:
            projection = self._project(self._load())
            mine = {row["round_id"]: row for row in projection["rounds"].values()}
            for row in projection["acks"]:
                if row.get("nonce") == nonce and row.get("attestation_sha256") == attestation_sha:
                    return {"ok": True, "replayed": True, "acked": wanted,
                            "scope": row.get("scope"), "trust": row.get("trust"),
                            "hmac_verified": str(row.get("trust")) in ("hmac", "host-hmac"),
                            "summary_sha256": summary_sha.lower(),
                            "attestation_sha256": attestation_sha, "claim": CLAIM,
                            "note": "同一份压缩确认重复提交：返回原结果，未追加事件"}
            unknown = [round_id for round_id in wanted if round_id not in mine]
            if unknown:
                raise RuleError(f"covers 里有不存在的轮次：{unknown}")
            not_pending = [round_id for round_id in wanted
                           if mine[round_id]["state"] != "finished_awaiting_compaction"]
            if not_pending:
                raise RuleError("covers 里的轮次不在「待压缩」状态"
                                f"（⛔ 不能给未结束 / 已确认的轮补确认）：{not_pending}")
            foreign = [round_id for round_id in wanted
                       if mine[round_id]["session"] != session]
            if foreign:
                raise RuleError("covers 里有不属于签名会话的轮次（⛔ 独立会话不能整体压到"
                                "别的会话）：" + "、".join(
                                    f"{round_id}({mine[round_id]['session']})"
                                    for round_id in foreign))
            ack_id = "ack-" + _sha({"nonce": nonce, "covers": wanted})[:16]
            try:
                conn.execute(
                    "INSERT INTO wr_acks(ack_id, session, scope, covers_json, summary_sha256,"
                    " attestation_json, attestation_sha256, nonce, trust, actor, created_at)"
                    " VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    (ack_id, session, scope_value, canonical_json(wanted), summary_sha.lower(),
                     canonical_json(att), attestation_sha, nonce, trust, session, self._now()))
            except sqlite3.IntegrityError as exc:
                # nonce 唯一索引：同一证词并发提交时第二个会被数据库打断（⛔ 不静默覆盖）。
                raise RuleError(f"压缩确认被数据库拒绝（nonce 重复 / 记录冲突）：{exc}") from exc
            self._append(conn, wanted[0], "compaction_ack", {
                "scope": scope_value, "covers": wanted, "nonce": nonce,
                "attestation_sha256": attestation_sha, "session": session,
                "exp": exp, "hmac_verified": hmac_verified, "claim": CLAIM,
            }, session)
            return {"ok": True, "replayed": False, "acked": wanted, "scope": scope_value,
                    "trust": trust, "hmac_verified": hmac_verified,
                    "attestation_sha256": attestation_sha,
                    "summary_sha256": summary_sha.lower(), "ack_id": ack_id,
                    "exp": exp,
                    "worklines": sorted({mine[round_id]["workline"] for round_id in wanted}),
                    "claim": CLAIM,
                    "note": "只登记压缩确认；⛔ 不宣称压缩内容正确，也不代表研究结论"}

    @staticmethod
    def _attestation(attestation) -> dict:
        if isinstance(attestation, dict):
            return dict(attestation)
        if isinstance(attestation, (str, os.PathLike)):
            path = Path(attestation)
            if not path.is_file():
                raise InputError(f"压缩确认证词不存在：{path}")
            try:
                obj = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise InputError(f"压缩确认证词读不出来：{path}：{exc}") from exc
            if not isinstance(obj, dict):
                raise InputError("压缩确认证词必须是 JSON 对象")
            return obj
        raise InputError("attestation 必须是 JSON 对象或证词文件路径")


# ---------------------------------------------------------------------------
# CLI（⛔ 没有执行类子命令）
# ---------------------------------------------------------------------------
def _load_json_arg(value, label):
    if value is None:
        return None
    if isinstance(value, str) and value.startswith("@"):
        path = Path(value[1:])
        if not path.is_file():
            raise InputError(f"{label} 文件不存在：{path}")
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise InputError(f"{label} 读不出来：{path}：{exc}") from exc
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError) as exc:
        raise InputError(f"{label} 既不是 @文件 也不是 JSON：{exc}") from exc


def _add_policy(parser):
    """给会用到压缩策略 / 宿主核验的子命令加同一组开关（默认 none ⇒ 与既有行为完全一致）。"""
    parser.add_argument(
        "--compaction-policy", choices=list(COMPACTION_POLICIES), default="none",
        help="none（默认，不要求压缩确认）| required（要求宿主确认；需同时给两把域密钥）")
    parser.add_argument(
        "--attest-key", help=f"压缩确认密钥（缺省读环境变量 {ATTEST_KEY_ENV}；⛔ 不接受短于 {MIN_SECRET_CHARS} 字符）")
    parser.add_argument(
        "--evidence-key", help=f"配对证据密钥（缺省读环境变量 {EVIDENCE_KEY_ENV}；与压缩确认密钥不同域）")
    return parser


def _parser():
    parser = argparse.ArgumentParser(prog="work-round", description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)

    storage = sub.add_parser('inspect-storage', help='只读检查工作区的工作轮存储结构')
    storage.add_argument('--workspace', required=True)
    begin = sub.add_parser("begin", help="冻结本轮目标与验收项并开一轮")
    begin.add_argument("--workspace", default=".")
    begin.add_argument("--db")
    begin.add_argument("--exp", required=True)
    begin.add_argument("--session", required=True)
    begin.add_argument("--workline", required=True)
    begin.add_argument("--plan", help="计划文件路径（存在则按它的 work_type / 目标 / 验收项取默认）")
    begin.add_argument("--objective")
    begin.add_argument("--criterion", action="append")
    begin.add_argument("--work-type", choices=sorted(work_types.KINDS))
    begin.add_argument("--note")
    _add_policy(begin)

    pause = sub.add_parser("pause", help="暂停本轮（不是结束）")
    pause.add_argument("--workspace", default=".")
    pause.add_argument("--db")
    pause.add_argument("--exp", required=True)
    pause.add_argument("--session", required=True)
    pause.add_argument("--round-id", required=True)
    pause.add_argument("--reason", required=True)
    pause.add_argument("--blocker", action="append")
    pause.add_argument("--note")

    resume = sub.add_parser("resume", help="恢复暂停中的本轮（同 round_id）")
    resume.add_argument("--workspace", default=".")
    resume.add_argument("--db")
    resume.add_argument("--exp", required=True)
    resume.add_argument("--session", required=True)
    resume.add_argument("--round-id", required=True)
    resume.add_argument("--note")

    finish = sub.add_parser("finish", help="结束本轮并核机械证据")
    finish.add_argument("--workspace", default=".")
    finish.add_argument("--db")
    finish.add_argument("--exp", required=True)
    finish.add_argument("--session", required=True)
    finish.add_argument("--round-id", required=True)
    finish.add_argument("--verdict", required=True, choices=list(VERDICTS))
    finish.add_argument("--evidence", help="@证据文件 或 JSON 数组")
    finish.add_argument("--summary")
    finish.add_argument("--reason")
    finish.add_argument("--blocker", action="append")
    finish.add_argument("--allow-preexisting", action="store_true")
    _add_policy(finish)

    status = sub.add_parser("status", help="只读派生：轮次、待压缩、能否开新轮")
    status.add_argument("--workspace", default=".")
    status.add_argument("--db")
    status.add_argument("--exp")
    status.add_argument("--workline")
    status.add_argument("--round-id")
    _add_policy(status)

    precheck = sub.add_parser("precheck", help="begin 前的只读检查")
    precheck.add_argument("--workspace", default=".")
    precheck.add_argument("--db")
    precheck.add_argument("--exp")
    precheck.add_argument("--workline")
    precheck.add_argument("--session")
    _add_policy(precheck)

    ack = sub.add_parser("ack-compaction", help="登记宿主压缩确认（需注入核验器，CLI 默认拒绝）")
    ack.add_argument("--workspace", default=".")
    ack.add_argument("--db")
    ack.add_argument("--exp", required=True)
    ack.add_argument("--session", required=True)
    ack.add_argument("--attestation", required=True)
    ack.add_argument("--scope", choices=list(ACK_SCOPES))
    ack.add_argument("--covers", action="append")
    _add_policy(ack)
    return parser


def _host_verifier(args):
    """按 CLI 参数/环境变量构造核验器；策略为 none 时不注入（与既有行为一致）。"""
    if getattr(args, "compaction_policy", "none") != "required":
        return None
    return HostKeyVerifier(
        evidence_key=getattr(args, "evidence_key", None),
        attest_key=getattr(args, "attest_key", None),
        workspace=args.workspace,
    )


def main(argv=None) -> int:
    args = _parser().parse_args(list(argv or []))

    def dump(value):
        print(json.dumps(value, ensure_ascii=False, indent=2, default=str))

    try:
        if args.command == 'inspect-storage':
            result = inspect_round_storage(args.workspace)
            dump(result)
            return 0 if result['ok'] else 2
        policy = getattr(args, "compaction_policy", "none")
        rounds = WorkRounds(args.workspace, db=args.db,
                            readonly=args.command in ('status', 'precheck'),
                            compaction_policy=policy, host_verifier=_host_verifier(args))
        if args.command == "begin":
            result = rounds.begin(exp=args.exp, session=args.session, workline=args.workline,
                                  plan_path=args.plan, objective=args.objective,
                                  criteria=args.criterion, work_type=args.work_type,
                                  note=args.note)
        elif args.command == "pause":
            result = rounds.pause(exp=args.exp, round_id=args.round_id, session=args.session,
                                  reason=args.reason, blockers=args.blocker or (),
                                  note=args.note)
        elif args.command == "resume":
            result = rounds.resume(exp=args.exp, round_id=args.round_id, session=args.session,
                                   note=args.note)
        elif args.command == "finish":
            evidence = _load_json_arg(args.evidence, "证据") if args.evidence else ()
            result = rounds.finish(exp=args.exp, round_id=args.round_id, session=args.session,
                                   verdict=args.verdict, evidence=evidence,
                                   summary=args.summary, reason=args.reason,
                                   blockers=args.blocker or (),
                                   allow_preexisting=args.allow_preexisting)
        elif args.command == "status":
            result = rounds.status(exp=args.exp, workline=args.workline,
                                   round_id=args.round_id)
        elif args.command == "precheck":
            result = rounds.precheck(exp=args.exp, workline=args.workline,
                                     session=args.session)
        else:
            result = rounds.ack_compaction(exp=args.exp, session=args.session,
                                           attestation=args.attestation,
                                           round_ids=args.covers, scope=args.scope)
    except WorkRoundError as exc:
        dump({"ok": False, "kind": exc.kind, "error": str(exc),
              "problems": exc.problems, "claim": CLAIM})
        return exc.code
    except (OSError, ValueError, TypeError, KeyError) as exc:
        dump({"ok": False, "kind": "input",
              "error": f"{type(exc).__name__}: {exc}", "claim": CLAIM})
        return 2
    dump(result)
    return 0 if result.get("ok") else 2


if __name__ == "__main__":
    raise SystemExit(main())
