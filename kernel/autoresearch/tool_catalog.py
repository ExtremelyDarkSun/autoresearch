# GENERATED-BY: R98 工具集基础（本 lane 子会话，2026-12-10）
# LAST-EDIT: 2026-12-10（首版）
# PURPOSE: 受控实验工具集**登记与核对**的基础面 —— 登记（adopt 已有脚本 / new 只在明确 scope 建骨架）、
#          证据与 sha256、源码漂移默认拒绝、只到 experimental；并回答「登记表层面能不能把它交给受控执行器」。
# ORIGIN: 源仓库 `AutoDL实验/tool/tool_registry.py`（登记表语义与判据，逐条复用：三种状态 / sha256 绑定 /
#          证据存在性与非空 scope / 重复 ID 与重复路径 / 仓库内路径约束 / 原子写入）与
#          `install/dsh-tool-catalog/adopt.mjs` + 源快照 `kernel/adapters/dsh-source/dsh-tool-catalog/adopt.mjs`
#          （adopt 的判据：真实文件、仓库内、登记前后字节不变、失败闭合）。⛔ 不继承其部署状态与验证读数。
# CUMULATIVE-DELTA: 首版。只做 M 组（工具登记与高风险执行）的**基础面**：M1–M4 的登记/状态/证据/漂移部分。
#           ⛔ 未迁移 `launch_preflight` / `tool_exec` / 远端助手 / 宿主守卫 / 一次性首次验证执行侧；
#           因此本模块**没有执行入口**，`registry_runnable=True` 只表示登记表层面不拦，不等于现在能跑。
"""受控实验工具集登记表（基础面）：哪个脚本被登记、它现在是什么状态、登记表层面能不能交给受控执行器。

结论先说（⛔ 不要把这里读成「工具已经能用」）
============================================

1. **登记 ≠ 授权，也 ≠ 验证。** `register` 只记下 id / 路径 / 用途 / 能力 / 登记时字节，
   状态永远是 `experimental`。只有显式 `verify`（给出真实存在的证据文件与非空验证范围）
   才会把状态改成 `verified`；本模块**从不自动 verify**。
2. **`verified` 是一条可核的断言：** 登记的 `sha256` 必须等于磁盘现值（文件被改过就算漂移，
   立刻不能交给受控执行器），每条证据文件必须真实存在，且每条证据都写了非空 `scope`。
3. **adopt 不改源脚本。** `mode=adopt` 只登记仓库内**已有**的普通文件：不写、不覆盖、不改名；
   登记前后各算一次 sha256，字节变了就失败闭合（`status="source-changed"`）。
4. **new 只建骨架，且必须给明确 scope。** `mode=new` 只用于「确实还没有实现」：目标必须不存在、
   必须落在显式 `--scope` 目录内、父目录必须已存在；已存在实现一律拒（不得重造骨架）。
   骨架存在也不等于实现完成，更不是证据。
5. **没有执行器。** 本仓库未迁移 `tool_exec` / `launch_preflight` / 远端助手 / 宿主守卫，
   `EXECUTOR_AVAILABLE = False` ⇒ 任何工具都**不能**在这里被执行，`registry_runnable=True`
   只回答「登记表层面允不允许交给受控执行器去尝试」，**不是**执行授权，也不是执行成功。
6. **判不了不等于违规。** 未登记只表示登记表里没有它；⛔ 不等于违规、⛔ 不等于已确认高风险、
   ⛔ 更不等于执行成功。本地 `tool/`、`temp/` 下的只读分析脚本**不因本模块**被要求登记
   （M15 分类口径；宿主守卫本身未实装，本模块不判任何 shell 命令）。
7. **一次性首次验证（R402 / M14）未迁移。** 没有已审冻结动作执行器、没有宿主日志批准重放、
   没有 `O_EXCL` claim ⇒ `first_run_prepare` / `first_run_authorize` / `first_run_status`
   **一律 fail closed**，不产出授权、不写 request、不执行；⛔ 本模块不新增任何旁路。

表长什么样（默认 `<root>/kernel/contracts/tool_registry.json`）
=============================================================
```json
{
  "version": 1,
  "tools": [
    {
      "id": "run-eval",
      "path": "kernel/autoresearch/../tool/run_eval.py",
      "purpose": "在评测机上跑一批题，产出 results/",
      "capability": "eval_launch",
      "status": "experimental",
      "sha256": "",
      "evidence": [],
      "mode": "adopt",
      "registration_sha256": "<登记那一刻的磁盘 sha256>"
    }
  ]
}
```

- `path` / `evidence[].path`：相对仓库根或绝对路径都行，但解析后（含符号链接）必须在仓库内，
  且必须是存在的普通文件。
- `capability`：非空能力类别。已知类别见 `CAPABILITIES`（受控执行器白名单
  `HIGH_RISK_CAPABILITIES` + 本地/管理类别 `LOCAL_CAPABILITIES`）；不在表里的类别照常登记，
  但 `capability_known=False`，且**不会**因此获得任何执行资格。
- `status`：只允许 `experimental` / `verified` / `retired`；只有 `verified` 可能通过核对。
- `sha256`：`verify` 记下的磁盘字节；`registration_sha256`：`register` 那一刻读到的字节
  （adopt 用它证明「登记没改源脚本」）。
- 额外字段原样保留，本模块不删。

公开 API
=======
    REPO / REGISTRY_REL / REGISTRY_VERSION / STATUSES / CAPABILITIES / EXECUTOR_AVAILABLE
    registry_path(root=REPO, registry=None) -> Path
    sha256_file(path) -> str
    load_registry(root=REPO, *, registry=None) -> dict
    save_registry(root, data, *, registry=None) -> Path
    register_tool(root, tool_id, path, purpose, capability, *, mode="adopt", scope=None, registry=None) -> dict
    check_tool(tool_id, root=REPO, *, registry=None) -> dict
    check_registry(root=REPO, *, registry=None) -> dict
    verify_tool(root, tool_id, evidence, scope="", *, registry=None) -> dict
    retire_tool(root, tool_id, *, registry=None) -> dict
    list_tools(root=REPO, *, registry=None) -> dict
    first_run_status(root=REPO, *, registry=None) -> dict
    first_run_prepare(root=REPO, *, tool_id=None, action=None, registry=None) -> dict
    first_run_authorize(root=REPO, *, request_id=None, proof=None, registry=None) -> dict
    main(argv=None) -> int

CLI（`python -m kernel.autoresearch.tool_catalog <cmd>`）：`list` / `check [--id]` /
`register --id --path --purpose --capability [--mode adopt|new] [--scope DIR]` /
`verify --id --evidence <file> [--evidence ...] --scope "<范围>"` / `retire --id` / `first-run`。
退出码：0 通过 · 1 有问题（JSON 里 `ok=false`）· 2 命令行用法错（argparse 自己报）。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from typing import Any, Iterable

#: 仓库根：本文件在 `<REPO>/kernel/autoresearch/tool_catalog.py`。
REPO = Path(__file__).resolve().parents[2]
#: 默认登记表相对仓库根的位置（源仓库在 `AutoDL实验/框架/contracts/tool_registry.json`；
#: 目标仓库把契约类文件放在 `kernel/contracts/`）。
REGISTRY_REL = Path("kernel") / "contracts" / "tool_registry.json"
REGISTRY_VERSION = 1
STATUSES = ("experimental", "verified", "retired")
RUNNABLE_STATUS = "verified"
MODES = ("adopt", "new")

#: 受控执行器允许的动作能力（与源仓库 `tool_exec.CAPABILITIES` 同口径；本模块**不**执行它们）。
HIGH_RISK_CAPABILITIES = ("power_on", "remote_execute", "train_launch", "eval_launch", "runtime_change")
#: 管理 / 本地分析类别：可登记、可用只读 CLI，但不因此获得高风险执行权。
LOCAL_CAPABILITIES = ("local_analysis", "management")
CAPABILITIES = HIGH_RISK_CAPABILITIES + LOCAL_CAPABILITIES

#: 本仓库**没有**迁移受控执行器（`tool_exec` / `launch_preflight` / 远端助手 / 宿主守卫）。
#: 因此任何 `registry_runnable=True` 都不表示现在能执行；⛔ 不要读成执行授权。
EXECUTOR_AVAILABLE = False

_TOOL_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")

NOTE_NOT_AUTHORIZATION = (
    "登记不等于授权：登记表只记「哪份文件、什么用途、什么能力、登记时是什么字节」。"
    "verify 只核你给的那些证据文件在不在并记下当前 sha256；它不执行工具代码、"
    "也不证明工具做的事正确，更不证明科学结论成立。登记表是普通 JSON，任何人都能改 —— 它不是安全隔离。"
)

NOTE_UNKNOWN_NOT_VIOLATION = (
    "未登记只表示登记表里没有它：不等于违规，不等于已确认高风险，更不等于执行成功。"
    "本地 tool/ 与 temp/ 下的只读分析不因本模块被要求登记。"
)

NOTE_NO_EXECUTOR = (
    "本仓库没有执行器（tool_exec / launch_preflight / 远端助手 / 宿主守卫均未迁移）："
    "registry_runnable=True 只表示登记表层面不拦，不等于现在能执行，也不构成执行授权。"
)

FIRST_RUN_UNIMPLEMENTED = (
    "一次性首次验证（R402 / M14）在本仓库未迁移：没有 tool_exec 冻结动作执行器、"
    "没有宿主日志批准重放、没有 O_EXCL claim。本模块只登记与核对，"
    "⛔ 不产出授权、⛔ 不写 request、⛔ 不执行任何动作；失败/超时也不重试、不 verify、不改动作、不扩费。"
)


class ToolCatalogError(RuntimeError):
    """登记表本身读不动 / 结构坏 / 路径越界。消息一律中文。"""


# ---------------------------------------------------------------------------
# 登记表位置与哈希
# ---------------------------------------------------------------------------
def registry_path(root: Path | str = REPO, registry: Path | str | None = None) -> Path:
    """登记表的绝对路径（随 root 走，便于测试用临时仓库）。不校验是否在仓库内。"""
    root_path = Path(root).resolve()
    target = Path(registry) if registry else REGISTRY_REL
    if not target.is_absolute():
        target = root_path / target
    return target.resolve()


def _registry_target(root: Path, registry: Path | str | None) -> Path:
    """解析登记表路径并**要求它在仓库内**；越界直接抛错（fail-closed）。"""
    path = registry_path(root, registry)
    try:
        path.relative_to(root)
    except ValueError as exc:
        raise ToolCatalogError(f"登记表路径必须在仓库内：{path}") from exc
    return path


def sha256_file(path: Path | str) -> str:
    """算文件的 sha256（小写十六进制）。只读，不执行。"""
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _resolve_inside(root: Path, raw: Any, what: str) -> tuple[Path | None, str | None]:
    """把表里的路径解析成绝对路径；必须在仓库内（含符号链接解析后）。"""
    if not isinstance(raw, str) or not raw.strip():
        return None, f"{what} 必须是非空字符串路径"
    candidate = Path(raw.strip())
    if not candidate.is_absolute():
        candidate = root / candidate
    try:
        resolved = candidate.resolve()
    except OSError as exc:
        return None, f"{what} 解析失败：{raw}（{exc}）"
    try:
        resolved.relative_to(root)
    except ValueError:
        return None, f"{what} 指向仓库外，不允许：{raw}"
    return resolved, None


def _rel_posix(root: Path, resolved: Path) -> str:
    """仓库内的绝对路径 → 相对仓库根的 posix 字符串（表里只存这一种，便于搬仓库）。"""
    return resolved.relative_to(root).as_posix()


def _require_file(root: Path, raw: Any, what: str) -> tuple[str | None, Path | None, str | None]:
    """解析 + 要求是存在的普通文件。返回 `(相对 posix, 绝对路径, 问题)`。"""
    resolved, err = _resolve_inside(root, raw, what)
    if err:
        return None, None, err
    assert resolved is not None
    if not resolved.exists():
        return None, None, f"{what} 指向的文件不存在：{raw}"
    if not resolved.is_file():
        return None, None, f"{what} 指向的不是普通文件：{raw}"
    return _rel_posix(root, resolved), resolved, None


# ---------------------------------------------------------------------------
# 读 / 写
# ---------------------------------------------------------------------------
def _empty_registry() -> dict:
    return {"version": REGISTRY_VERSION, "tools": []}


def load_registry(root: Path | str = REPO, *, registry: Path | str | None = None) -> dict:
    """读登记表。

    - 文件不存在 ⇒ 返回空表（`version=1`, `tools=[]`），让 `list` / `check` 能给出可读结论；
    - JSON 坏、顶层不是对象、`version` 不是 1、`tools` 不是列表、某条不是对象或缺 `id`
      ⇒ 抛 `ToolCatalogError`（不猜、不静默修）。
    """
    root_path = Path(root).resolve()
    path = _registry_target(root_path, registry)
    if not path.exists():
        return _empty_registry()
    try:
        raw = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise ToolCatalogError(f"登记表读不出来：{path}（{exc}）") from exc
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ToolCatalogError(
            f"登记表不是合法 JSON：{path} 第 {exc.lineno} 行第 {exc.colno} 列（{exc.msg}）"
        ) from exc
    if not isinstance(data, dict):
        raise ToolCatalogError(f"登记表顶层必须是对象：{path}")
    version = data.get("version")
    if isinstance(version, bool) or not isinstance(version, int) or version != REGISTRY_VERSION:
        raise ToolCatalogError(f"登记表 version 必须是整数 {REGISTRY_VERSION}，实际是 {version!r}：{path}")
    tools = data.get("tools")
    if not isinstance(tools, list):
        raise ToolCatalogError(f"登记表 tools 必须是列表：{path}")
    for index, entry in enumerate(tools):
        if not isinstance(entry, dict):
            raise ToolCatalogError(f"登记表 tools[{index}] 必须是对象：{path}")
        tool_id = entry.get("id")
        if not isinstance(tool_id, str) or not tool_id.strip():
            raise ToolCatalogError(f"登记表 tools[{index}].id 必须是非空字符串：{path}")
    return data


def save_registry(root: Path | str, data: dict, *, registry: Path | str | None = None) -> Path:
    """UTF-8 + 同目录临时文件 + `os.replace` 原子替换写入；路径必须在仓库内。"""
    root_path = Path(root).resolve()
    path = _registry_target(root_path, registry)
    if not isinstance(data, dict) or not isinstance(data.get("tools"), list):
        raise ToolCatalogError('拒绝写入：登记表必须是 {"version": 1, "tools": [...]}')
    data["version"] = REGISTRY_VERSION
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, tmp_name = tempfile.mkstemp(prefix=".tool_registry.", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(handle, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(text)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp_name, path)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise
    return path


# ---------------------------------------------------------------------------
# 单条登记的结构检查 / 运行检查
# ---------------------------------------------------------------------------
def _entry_label(entry: dict, index: int | None = None) -> str:
    tool_id = entry.get("id")
    if isinstance(tool_id, str) and tool_id.strip():
        return f"工具 {tool_id!r}"
    return f"tools[{index}]" if index is not None else "工具（缺 id）"


def _structure_problems(entry: dict, root: Path, index: int | None = None) -> list[str]:
    """只校结构：字段齐不齐、路径在不在仓库内、状态取值合不合法。

    ⛔ 这里**不**要求「能运行」：`experimental` / `retired` 只走到这一步。
    ⛔ 证据文件是否存在也**不**在这里判（那是 verified 的条件），否则未验证的工具会被迫先造证据。
    """
    problems: list[str] = []
    label = _entry_label(entry, index)
    if not isinstance(entry, dict):
        return [f"{label} 必须是对象"]

    tool_id = entry.get("id")
    if not isinstance(tool_id, str) or not tool_id.strip():
        problems.append(f"{label}：id 必须是非空字符串")
    elif not _TOOL_ID_RE.match(tool_id.strip()):
        problems.append(
            f"{label}：id 只能用字母、数字、点、下划线、连字符，且以字母或数字开头，实际是 {tool_id!r}"
        )

    resolved, err = _resolve_inside(root, entry.get("path"), f"{label} 的 path")
    if err:
        problems.append(err)
    elif resolved is not None:
        if not resolved.exists():
            problems.append(f'{label}：path 指向的文件不存在：{entry.get("path")}')
        elif not resolved.is_file():
            problems.append(f'{label}：path 指向的不是普通文件：{entry.get("path")}')

    purpose = entry.get("purpose")
    if not isinstance(purpose, str) or not purpose.strip():
        problems.append(f"{label}：缺用途 purpose（一句话说明它做什么、凭什么算它做过）")

    capability = entry.get("capability")
    if not isinstance(capability, str) or not capability.strip():
        problems.append(f"{label}：缺 capability（非空能力类别；见 CAPABILITIES）")

    status = entry.get("status")
    if status not in STATUSES:
        problems.append(f"{label}：status 只能是 experimental / verified / retired，实际是 {status!r}")

    sha = entry.get("sha256")
    if sha not in (None, ""):
        if not isinstance(sha, str) or not _SHA256_RE.match(sha):
            problems.append(f"{label}：sha256 必须是 64 位十六进制字符串，实际是 {sha!r}")

    registration = entry.get("registration_sha256")
    if registration not in (None, ""):
        if not isinstance(registration, str) or not _SHA256_RE.match(registration):
            problems.append(f"{label}：registration_sha256 必须是 64 位十六进制字符串，实际是 {registration!r}")

    mode = entry.get("mode")
    if mode is not None and mode not in MODES:
        problems.append(f"{label}：mode 只能是 adopt / new，实际是 {mode!r}")

    evidence = entry.get("evidence")
    if evidence is None:
        problems.append(f"{label}：缺 evidence 列表（还没证据就写 []）")
    elif not isinstance(evidence, list):
        problems.append(f"{label}：evidence 必须是列表，实际是 {type(evidence).__name__}")
    else:
        for position, item in enumerate(evidence):
            where = f"{label} 的 evidence[{position}]"
            if not isinstance(item, dict):
                problems.append(f"{where} 必须是对象（path + scope）")
                continue
            _item_abs, item_err = _resolve_inside(root, item.get("path"), f"{where}.path")
            if item_err:
                problems.append(item_err)
            scope = item.get("scope", "")
            if scope is not None and not isinstance(scope, str):
                problems.append(f"{where}.scope 必须是字符串，实际是 {type(scope).__name__}")
    return problems


def _verified_problems(entry: dict, root: Path, index: int | None = None) -> list[str]:
    """`verified` 专属判据：sha256 与磁盘一致 + 至少一条证据 + 每条证据文件真实存在且 scope 非空白 + 有 purpose。"""
    problems: list[str] = []
    label = _entry_label(entry, index)

    purpose = entry.get("purpose")
    if not isinstance(purpose, str) or not purpose.strip():
        problems.append(f"{label}：verified 必须有用途 purpose")

    _rel, resolved, err = _require_file(root, entry.get("path"), f"{label} 的 path")
    if err:
        problems.append(err)
    else:
        assert resolved is not None
        actual = sha256_file(resolved)
        stored = entry.get("sha256")
        if not isinstance(stored, str) or not stored.strip():
            problems.append(
                f'{label}：状态是 verified 但没登记 sha256；先跑 verify --id {entry.get("id")} --evidence <证据路径>'
            )
        elif stored.strip().lower() != actual:
            problems.append(
                f"{label}：sha256 漂移 —— 登记的 {stored.strip()[:12]}… 与磁盘现值 {actual[:12]}… 不一致"
                f"（文件被改过，先重跑 verify）"
            )

    evidence = entry.get("evidence")
    if not isinstance(evidence, list) or not evidence:
        problems.append(f"{label}：verified 必须有至少一条 evidence；没有证据就只能停在 experimental")
        return problems
    for position, item in enumerate(evidence):
        where = f"{label} 的 evidence[{position}].path"
        if not isinstance(item, dict):
            problems.append(f"{label} 的 evidence[{position}] 必须是对象（path + scope）")
            continue
        _item_rel, _item_abs, item_err = _require_file(root, item.get("path"), where)
        if item_err:
            problems.append(f"证据缺失：{item_err}")
        scope = item.get("scope")
        if not isinstance(scope, str) or not scope.strip():
            problems.append(
                f"{label} 的 evidence[{position}].scope 为空：verified 的每条证据必须写清验证范围"
                f"（手写空 scope 也拒）"
            )
    return problems


def _run_problems(entry: dict, root: Path, index: int | None = None) -> list[str]:
    """结构 + 登记表层面能不能交给受控执行器。`check_tool` 与 `list` 的 registry_runnable 都用这一份判据。"""
    problems = _structure_problems(entry, root, index)
    status = entry.get("status")
    if status != RUNNABLE_STATUS:
        problems.append(
            f"{_entry_label(entry, index)}：状态是 {status!r}，只有 {RUNNABLE_STATUS} 可能交给受控执行器"
            f"（登记与退役都不等于授权运行）"
        )
    else:
        problems.extend(_verified_problems(entry, root, index))
    return problems


def _known_capability(tool_id: str, root: Path, entry: dict | None) -> bool:
    """这个条目的能力类别是否在 `CAPABILITIES` 里（不在也照常登记，但不算已知能力）。"""
    if entry is None:
        return False
    capability = entry.get("capability")
    return isinstance(capability, str) and capability.strip() in CAPABILITIES


# ---------------------------------------------------------------------------
# 核对
# ---------------------------------------------------------------------------
def check_tool(tool_id: str, root: Path | str = REPO, *, registry: Path | str | None = None) -> dict:
    """登记表层面能不能把这个工具交给受控执行器。

    返回 `{'ok', 'problems', 'tool', 'capability', 'capability_known', 'high_risk_capability',
    'registry_runnable', 'executor_available', 'note'}`。
    `ok=True` 当且仅于：已登记、结构齐全、`status=verified`、sha256 与磁盘一致、证据全在且 scope 非空。
    ⚠️ **即使 `ok=True` 也不能执行**：本仓库没有执行器（`EXECUTOR_AVAILABLE=False`）。
    """
    if not isinstance(tool_id, str) or not tool_id.strip():
        return {"ok": False, "problems": ["tool_id 必须是非空字符串"], "tool": None,
                "capability": None, "capability_known": False, "high_risk_capability": False,
                "registry_runnable": False, "executor_available": EXECUTOR_AVAILABLE,
                "note": NOTE_NO_EXECUTOR}
    tool_id = tool_id.strip()
    root_path = Path(root).resolve()
    try:
        data = load_registry(root_path, registry=registry)
    except ToolCatalogError as exc:
        return {"ok": False, "problems": [str(exc)], "tool": None, "capability": None,
                "capability_known": False, "high_risk_capability": False,
                "registry_runnable": False, "executor_available": EXECUTOR_AVAILABLE,
                "note": NOTE_NO_EXECUTOR}

    matches = [entry for entry in data["tools"] if entry.get("id") == tool_id]
    if not matches:
        return {
            "ok": False,
            "problems": [f"工具未登记：{tool_id!r}；先跑 register 把它记进登记表。" + NOTE_UNKNOWN_NOT_VIOLATION],
            "tool": None,
            "capability": None,
            "capability_known": False,
            "high_risk_capability": False,
            "registry_runnable": False,
            "executor_available": EXECUTOR_AVAILABLE,
            "note": NOTE_NO_EXECUTOR,
        }
    problems: list[str] = []
    if len(matches) > 1:
        problems.append(f"登记表里 id 重复登记 {len(matches)} 次：{tool_id!r}（同一 ID 只能有一条）")
    entry = matches[0]
    problems.extend(_run_problems(entry, root_path))
    capability = entry.get("capability") if isinstance(entry.get("capability"), str) else None
    return {
        "ok": not problems,
        "problems": problems,
        "tool": entry,
        "capability": capability,
        "capability_known": _known_capability(tool_id, root_path, entry),
        "high_risk_capability": capability in HIGH_RISK_CAPABILITIES,
        "registry_runnable": not problems,
        "executor_available": EXECUTOR_AVAILABLE,
        "note": NOTE_NO_EXECUTOR,
    }


def check_registry(root: Path | str = REPO, *, registry: Path | str | None = None) -> dict:
    """全表结构检查（`check` 不带 `--id` 时用）。

    `experimental` / `retired` **只校结构**，不要求通过运行验证；只有 `verified` 的缺失证据会被
    结构检查放过、留给 `check --id` 判。重复 ID / 重复路径在这里判红。
    """
    root_path = Path(root).resolve()
    path = registry_path(root_path, registry)
    try:
        data = load_registry(root_path, registry=registry)
    except ToolCatalogError as exc:
        return {"ok": False, "problems": [str(exc)], "registry": str(path), "count": 0, "tools": []}

    problems: list[str] = []
    if not path.exists():
        problems.append(f"登记表不存在：{path}（按空表处理；没有任何工具可运行）")

    rows: list[dict] = []
    by_id: dict[str, list[int]] = {}
    by_path: dict[str, list[int]] = {}
    for index, entry in enumerate(data["tools"]):
        tool_problems = _structure_problems(entry, root_path, index)
        tool_id = entry.get("id")
        if isinstance(tool_id, str) and tool_id.strip():
            by_id.setdefault(tool_id.strip(), []).append(index)
        resolved, err = _resolve_inside(root_path, entry.get("path"), "entry.path")
        if not err and resolved is not None:
            by_path.setdefault(str(resolved), []).append(index)
        rows.append({
            "id": tool_id,
            "path": entry.get("path"),
            "capability": entry.get("capability"),
            "status": entry.get("status"),
            "ok": not tool_problems,
            "problems": tool_problems,
        })

    for tool_id, indexes in by_id.items():
        if len(indexes) > 1:
            problems.append(f"ID 重复登记 {len(indexes)} 次：{tool_id!r}（tools 索引 {indexes}）")
            for index in indexes:
                rows[index]["ok"] = False
                rows[index]["problems"].append("ID 重复登记")
    for resolved_path, indexes in by_path.items():
        if len(indexes) > 1:
            problems.append(f"同一路径被登记 {len(indexes)} 次：{resolved_path}（tools 索引 {indexes}）")
            for index in indexes:
                rows[index]["ok"] = False
                rows[index]["problems"].append("路径重复登记")

    for row in rows:
        if not row["ok"]:
            problems.append(
                f"工具 {row.get('id')!r}：结构检查未通过（{len(row['problems'])} 条，见该条 problems）"
            )

    return {"ok": not problems, "problems": problems, "registry": str(path),
            "count": len(rows), "tools": rows}


def list_tools(root: Path | str = REPO, *, registry: Path | str | None = None) -> dict:
    """列出登记表（JSON；含 registry_runnable 与能力是否已知）。只读，不执行。"""
    root_path = Path(root).resolve()
    data = load_registry(root_path, registry=registry)
    rows = []
    for entry in data["tools"]:
        evidence = entry.get("evidence")
        capability = entry.get("capability")
        rows.append({
            "id": entry.get("id"),
            "path": entry.get("path"),
            "purpose": entry.get("purpose"),
            "capability": capability,
            "capability_known": isinstance(capability, str) and capability.strip() in CAPABILITIES,
            "status": entry.get("status"),
            "sha256": entry.get("sha256") or "",
            "registration_sha256": entry.get("registration_sha256") or "",
            "mode": entry.get("mode"),
            "evidence_count": len(evidence) if isinstance(evidence, list) else 0,
            "registry_runnable": not _run_problems(entry, root_path),
            "executor_available": EXECUTOR_AVAILABLE,
        })
    return {"ok": True, "registry": str(registry_path(root_path, registry)),
            "version": REGISTRY_VERSION, "count": len(rows), "tools": rows,
            "note": NOTE_NOT_AUTHORIZATION + NOTE_NO_EXECUTOR}


# ---------------------------------------------------------------------------
# 写操作：登记 / 验证 / 退役
# ---------------------------------------------------------------------------
def _skeleton_text(tool_id: str, purpose: str, capability: str) -> str:
    """`mode=new` 只写这个骨架：明确写着「未实现」，⛔ 不冒充可用工具。"""
    return (
        "#!/usr/bin/env python3\n"
        "# -*- coding: utf-8 -*-\n"
        f'# GENERATED-BY: tool_catalog.register(mode="new") 骨架 —— 工具 {tool_id!r}\n'
        f"# PURPOSE: {purpose}\n"
        f"# CAPABILITY: {capability}\n"
        "# CUMULATIVE-DELTA: 首版骨架。这是**未实现的骨架**：登记状态仍是 experimental，\n"
        "#   没有证据就不 verified；⛔ 骨架存在不等于工具可用，也不等于任何执行授权。\n"
        '"""骨架：实现写在下面，测试与证据另备。"""\n'
        "\n"
        "\n"
        "def main(argv=None) -> int:\n"
        '    raise SystemExit("骨架未实现：先写实现并留证据，再 verify（登记≠授权）")\n'
        "\n"
        "\n"
        'if __name__ == "__main__":\n'
        "    raise SystemExit(main())\n"
    )


def register_tool(
    root: Path | str,
    tool_id: Any,
    path: Any,
    purpose: Any,
    capability: Any,
    *,
    mode: str = "adopt",
    scope: Any = None,
    registry: Path | str | None = None,
) -> dict:
    """登记一个工具，初始 `experimental`。

    - `mode="adopt"`（默认）：只登记仓库内**已有**的普通文件；不写、不覆盖、不改名；
      登记前后各算一次 sha256，字节变了就失败闭合。
    - `mode="new"`：只用于确实没有实现的情况 —— 目标必须不存在、必须落在显式 `scope` 目录内、
      父目录必须已存在；写一份明确写着「未实现」的骨架，然后登记成 `experimental`。
      已有实现一律拒（⛔ 不重造骨架）。
    - 不允许覆盖已有 ID；不允许同一路径登记两次（相对/绝对写法归一后比较）。
    - 不写 `sha256`、不写证据（那是 verify 的事）；⛔ 本函数不执行目标工具。
    """
    root_path = Path(root).resolve()
    problems: list[str] = []

    if mode not in MODES:
        problems.append(f"--mode 只能是 {' / '.join(MODES)}，实际是 {mode!r}")

    normalized_id: str | None = None
    if not isinstance(tool_id, str) or not tool_id.strip():
        problems.append("缺 --id：工具 ID 必须是非空字符串")
    else:
        normalized_id = tool_id.strip()
        if not _TOOL_ID_RE.match(normalized_id):
            problems.append(
                f"--id 不合法：{normalized_id!r}（只能用字母、数字、点、下划线、连字符，且以字母或数字开头）"
            )

    if not isinstance(purpose, str) or not purpose.strip():
        problems.append("缺 --purpose：一句话说明这个工具做什么")

    capability_text = capability.strip() if isinstance(capability, str) else ""
    if not capability_text:
        problems.append("缺 --capability：给非空能力类别；已知类别见 CAPABILITIES")

    rel_path: str | None = None
    target: Path | None = None
    if mode == "adopt":
        rel_path, target, path_err = _require_file(root_path, path, "--path")
        if path_err:
            problems.append(
                path_err
                + "（adopt 只登记已有文件；确实没有实现才用 mode=new，且必须给明确的 --scope 目录）"
            )
    elif mode == "new":
        if not isinstance(scope, str) or not scope.strip():
            problems.append("mode=new 必须给 --scope <仓库内目录>：新骨架只能放在明确 scope 内")
            scope_dir = None
        else:
            scope_dir, scope_err = _resolve_inside(root_path, scope, "--scope")
            if scope_err:
                problems.append(scope_err)
                scope_dir = None
            elif scope_dir is None or not scope_dir.is_dir():
                problems.append(f"--scope 必须是仓库内已存在的目录：{scope}")
                scope_dir = None
        target, target_err = _resolve_inside(root_path, path, "--path")
        if target_err:
            problems.append(target_err)
            target = None
        elif target is not None:
            if scope_dir is not None:
                try:
                    target.relative_to(scope_dir)
                except ValueError:
                    problems.append(f"--path 不在 --scope 之内：{path}（scope={scope}）")
            if target.exists() or target.is_symlink():
                problems.append(
                    f"--path 已存在：{path}；已有实现必须用 mode=adopt 登记，⛔ 不重造骨架、不覆盖"
                )
            elif not target.parent.is_dir():
                problems.append(f"--path 的父目录必须已存在：{target.parent}")
            rel_path = _rel_posix(root_path, target)
    if problems:
        return {"ok": False, "problems": problems, "tool": None, "wrote_files": [],
                "status": None, "message": "登记被拒；登记表未被修改。"}

    assert normalized_id is not None and rel_path is not None and target is not None
    try:
        data = load_registry(root_path, registry=registry)
    except ToolCatalogError as exc:
        return {"ok": False, "problems": [str(exc)], "tool": None, "wrote_files": [],
                "status": None, "message": "登记被拒；登记表未被修改。"}

    for existing in data["tools"]:
        if existing.get("id") == normalized_id:
            return {
                "ok": False,
                "problems": [
                    f"已存在同 ID 的工具：{normalized_id!r}（不允许覆盖；要换用途请用新 ID，或先 retire 旧条目）"
                ],
                "tool": None,
                "wrote_files": [],
                "status": None,
                "message": "登记被拒；登记表未被修改。",
            }
        existing_resolved, existing_err = _resolve_inside(root_path, existing.get("path"), "entry.path")
        if not existing_err and existing_resolved == target:
            return {
                "ok": False,
                "problems": [f"这个路径已被 {existing.get('id')!r} 登记：{rel_path}（同一文件不允许登记两次）"],
                "tool": None,
                "wrote_files": [],
                "status": None,
                "message": "登记被拒；登记表未被修改。",
            }

    wrote_files: list[str] = []
    if mode == "new":
        skeleton = _skeleton_text(normalized_id, purpose.strip(), capability_text)
        try:
            with target.open("xb") as stream:
                stream.write(skeleton.encode("utf-8"))
        except FileExistsError:
            return {
                "ok": False,
                "problems": [f"--path 在登记过程中被创建：{rel_path}（已有实现必须用 mode=adopt，⛔ 不覆盖）"],
                "tool": None,
                "wrote_files": [],
                "status": None,
                "message": "登记被拒；登记表未被修改。",
            }
        wrote_files.append(rel_path)

    before = sha256_file(target)
    entry = {
        "id": normalized_id,
        "path": rel_path,
        "purpose": purpose.strip(),
        "capability": capability_text,
        "status": "experimental",
        "sha256": "",
        "evidence": [],
        "mode": mode,
        "registration_sha256": before,
    }
    data["tools"].append(entry)
    try:
        save_registry(root_path, data, registry=registry)
    except BaseException:
        if mode == "new":
            try:
                target.unlink()
            except OSError:
                pass
        raise

    after = sha256_file(target)
    if after != before:
        # 失败闭合：adopt 的结论只对登记时读到的字节成立；登记仍在，但只是 experimental。
        return {
            "ok": False,
            "problems": [
                f"登记期间源脚本字节发生变化（{before[:12]}… → {after[:12]}…）：登记结论只对旧字节成立。",
                f"这条登记仍是 experimental、只绑旧字节；要覆盖新字节请先 retire 它，再用新 ID 重新 adopt/verify。",
            ],
            "tool": entry,
            "wrote_files": wrote_files,
            "status": "source-changed",
            "source_sha256_before": before,
            "source_sha256_after": after,
            "source_unchanged": False,
            "message": "失败闭合：不删登记、不盖新字节；先把文件稳定下来再重跑。",
        }

    if mode == "new":
        message = (
            f"已生成骨架并登记 {normalized_id!r} 为 experimental（写到 {rel_path}）。"
            "⛔ 骨架不等于实现完成：要能交给受控执行器，先写实现、留真证据再 verify。"
        )
    else:
        message = (
            f"已登记 {normalized_id!r} 为 experimental（adopt 只登记、未改源脚本字节 {before[:12]}…）。"
            f"要能交给受控执行器，请跑 verify --id {normalized_id} --evidence <证据路径> --scope <验证范围>。"
        )
    if capability_text not in CAPABILITIES:
        message += (
            f" ⚠️ 能力类别 {capability_text!r} 不在 CAPABILITIES 里：照常登记，但不会因此获得任何执行资格。"
        )
    message += NOTE_NOT_AUTHORIZATION + NOTE_NO_EXECUTOR
    return {
        "ok": True,
        "problems": [],
        "tool": entry,
        "wrote_files": wrote_files,
        "status": "experimental",
        "source_sha256_before": before,
        "source_sha256_after": after,
        "source_unchanged": True,
        "message": message,
    }


def verify_tool(
    root: Path | str,
    tool_id: Any,
    evidence: Iterable[Any],
    scope: str = "",
    *,
    registry: Path | str | None = None,
) -> dict:
    """核证据 + 记当前 sha256，把工具升到 `verified`。

    - 至少要一条 `--evidence`；每条必须是仓库内、真实存在的普通文件。
    - **`--scope` 必填且非空白**：一句话说明这批证据覆盖的验证范围；缺/空白直接拒，状态不升级。
    - **证据以本次给定的为准**（重跑 verify 覆盖上一条证据集合）：它声明的就是「本次验过的范围」。
    - 只读文件、算哈希，⛔ 不执行目标工具；⛔ 不自动 verify（本函数只由显式调用触发）。
    """
    root_path = Path(root).resolve()
    problems: list[str] = []

    normalized_id: str | None = None
    if not isinstance(tool_id, str) or not tool_id.strip():
        problems.append("缺 --id：工具 ID 必须是非空字符串")
    else:
        normalized_id = tool_id.strip()

    if not isinstance(scope, str):
        problems.append("缺 --scope：必须是字符串（一句话说明这批证据的验证范围）")
        scope_text = ""
    else:
        scope_text = scope.strip()
        if not scope_text:
            problems.append("缺 --scope：verified 必须写清这批证据的验证范围（一句话）；空白 scope 不升级状态")

    evidence_list: list[Any] = []
    if isinstance(evidence, (str, bytes)):
        problems.append("--evidence 必须可重复给出路径（不能把一整串当一条）")
    elif evidence is not None:
        evidence_list = list(evidence)
    if not evidence_list:
        problems.append("verify 至少要给一条 --evidence <证据文件路径>（证据只证明你提供的验证范围）")

    evidence_entries: list[dict] = []
    seen: set[str] = set()
    for raw_path in evidence_list:
        rel, _abs, err = _require_file(root_path, raw_path, "证据路径")
        if err:
            problems.append(err)
            continue
        assert rel is not None
        if rel in seen:
            continue
        seen.add(rel)
        evidence_entries.append({"path": rel, "scope": scope_text})

    entry: dict | None = None
    try:
        data = load_registry(root_path, registry=registry)
    except ToolCatalogError as exc:
        return {"ok": False, "problems": [str(exc)], "tool": None, "status": None}

    if normalized_id is not None:
        for candidate in data["tools"]:
            if candidate.get("id") == normalized_id:
                entry = candidate
                break
        if entry is None:
            problems.append(f"未登记的工具：{normalized_id!r}（先 register 再 verify）")
        elif entry.get("status") == "retired":
            problems.append(
                f"工具 {normalized_id!r} 已 retired，不能直接 verify；要恢复请换一个新 ID 重新登记"
            )
        else:
            problems.extend(_structure_problems(entry, root_path))

    if problems or entry is None or normalized_id is None:
        return {"ok": False, "problems": problems, "tool": entry, "status": None}

    _rel, resolved_file, err = _require_file(root_path, entry.get("path"), f"工具 {normalized_id!r} 的 path")
    if err or resolved_file is None:
        return {"ok": False, "problems": [err or "工具文件不可读"], "tool": entry, "status": None}

    entry["sha256"] = sha256_file(resolved_file)
    entry["evidence"] = evidence_entries
    entry["status"] = RUNNABLE_STATUS

    remaining = _verified_problems(entry, root_path)
    if remaining:
        return {"ok": False, "problems": remaining, "tool": entry, "status": None}

    save_registry(root_path, data, registry=registry)
    return {
        "ok": True,
        "problems": [],
        "tool": entry,
        "status": "verified",
        "message": (
            f"已把 {normalized_id!r} 升为 verified：sha256={entry['sha256']}，"
            f"证据 {len(evidence_entries)} 条（scope={scope_text}）。"
            f"证据只证明这些文件在、且工具此刻是这个字节；" + NOTE_NOT_AUTHORIZATION + NOTE_NO_EXECUTOR
        ),
    }


def retire_tool(root: Path | str, tool_id: Any, *, registry: Path | str | None = None) -> dict:
    """把工具标成 `retired`（保留登记与证据，不删除）。重复退役幂等。"""
    if not isinstance(tool_id, str) or not tool_id.strip():
        return {"ok": False, "problems": ["缺 --id：工具 ID 必须是非空字符串"], "tool": None, "status": None}
    normalized_id = tool_id.strip()
    root_path = Path(root).resolve()
    try:
        data = load_registry(root_path, registry=registry)
    except ToolCatalogError as exc:
        return {"ok": False, "problems": [str(exc)], "tool": None, "status": None}

    for entry in data["tools"]:
        if entry.get("id") != normalized_id:
            continue
        if entry.get("status") == "retired":
            return {"ok": True, "problems": [], "tool": entry, "status": "retired",
                    "message": f"工具 {normalized_id!r} 本来就是 retired，无需重复标记。"}
        entry["status"] = "retired"
        save_registry(root_path, data, registry=registry)
        return {"ok": True, "problems": [], "tool": entry, "status": "retired",
                "message": (
                    f"已把 {normalized_id!r} 标成 retired：它现在不能交给受控执行器，但登记与证据都留着，"
                    "历史记录照旧可查。退役只表示「以后别用它跑」。"
                )}
    return {"ok": False, "problems": [f"未登记的工具：{normalized_id!r}"], "tool": None, "status": None}


# ---------------------------------------------------------------------------
# 一次性首次验证（未迁移 ⇒ fail closed）
# ---------------------------------------------------------------------------
def _first_run_closed(**extra: Any) -> dict:
    """一次性首次验证的统一失败闭合返回：不写文件、不授权、不执行。"""
    payload = {
        "ok": False,
        "implemented": False,
        "executed": False,
        "permission_granted": False,
        "authorization": None,
        "request_id": None,
        "wrote_files": [],
        "reason": FIRST_RUN_UNIMPLEMENTED,
        "note": "没有执行器就没有放行路径；⛔ 本模块不新增旁路。",
    }
    payload.update(extra)
    return payload


def first_run_status(root: Path | str = REPO, *, registry: Path | str | None = None) -> dict:
    """只读状态：一次性首次验证未迁移（`implemented=false`，不执行、不授权）。"""
    return _first_run_closed(registry_path=str(registry_path(Path(root).resolve(), registry)))


def first_run_prepare(
    root: Path | str = REPO,
    *,
    tool_id: Any = None,
    action: Any = None,
    registry: Path | str | None = None,
) -> dict:
    """⛔ 未实现：不产出不可变 request，也不打印告知；只回报 fail closed。"""
    return _first_run_closed(tool_id=tool_id, action=action,
                             registry_path=str(registry_path(Path(root).resolve(), registry)))


def first_run_authorize(
    root: Path | str = REPO,
    *,
    request_id: Any = None,
    proof: Any = None,
    registry: Path | str | None = None,
) -> dict:
    """⛔ 未实现：不重放宿主日志、不认任何 proof；只回报 fail closed。"""
    return _first_run_closed(request_id=request_id,
                             proof_ignored=proof is not None,
                             registry_path=str(registry_path(Path(root).resolve(), registry)))


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def _emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="tool_catalog",
        description="受控实验工具集登记表（基础面）：登记 / 核对 / 验证 / 退役；⛔ 不执行目标工具，没有执行器。",
    )
    parser.add_argument("--root", default=None, help="仓库根目录（默认按本文件位置推算）")
    parser.add_argument("--registry", default=None, help="登记表路径（相对仓库根或绝对，必须在仓库内）")
    sub = parser.add_subparsers(dest="command", required=True)

    list_parser = sub.add_parser("list", help="列出登记表（JSON；含 registry_runnable）")
    list_parser.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    list_parser.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")

    check = sub.add_parser("check", help="不给 --id 时全表结构检查；给 --id 时判登记表层面能不能交给受控执行器")
    check.add_argument("--id", dest="tool_id", default=None, help="工具 ID")
    check.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    check.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")

    register = sub.add_parser("register", help="登记一个工具（初始 experimental，不能覆盖已有 ID）")
    register.add_argument("--id", dest="tool_id", required=True)
    register.add_argument("--path", required=True, help="工具文件路径（相对仓库根或绝对，必须在仓库内）")
    register.add_argument("--purpose", required=True, help="一句话说明它做什么")
    register.add_argument("--capability", required=True, help="非空能力类别；已知类别见 CAPABILITIES")
    register.add_argument("--mode", choices=MODES, default="adopt",
                          help="adopt（默认，只登记已有脚本）或 new（只在明确 scope 内建骨架）")
    register.add_argument("--scope", default=None, help="mode=new 必填：新骨架必须落在该仓库内目录")
    register.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    register.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")

    verify = sub.add_parser("verify", help="核证据文件存在并记下当前 sha256，升为 verified")
    verify.add_argument("--id", dest="tool_id", required=True)
    verify.add_argument("--evidence", action="append", default=[],
                        help="证据文件路径，可重复；必须在仓库内且真实存在")
    verify.add_argument("--scope", default="", help="这批证据统一说明的验证范围（一句话；verify 必填，空白拒绝）")
    verify.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    verify.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")

    retire = sub.add_parser("retire", help="标记 retired（保留登记与证据）")
    retire.add_argument("--id", dest="tool_id", required=True)
    retire.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    retire.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")

    first_run = sub.add_parser("first-run", help="一次性首次验证的只读状态（⛔ 未迁移：一律 fail closed）")
    first_run.add_argument("--id", dest="tool_id", default=None, help="工具 ID（仅回显；不产出授权）")
    first_run.add_argument("--root", default=argparse.SUPPRESS, help="仓库根目录")
    first_run.add_argument("--registry", default=argparse.SUPPRESS, help="登记表路径")
    return parser


def _cmd_list(root: Path, registry: str | None) -> int:
    _emit(list_tools(root, registry=registry))
    return 0


def _cmd_check(root: Path, registry: str | None, tool_id: str | None) -> int:
    if tool_id:
        payload = check_tool(tool_id, root=root, registry=registry)
    else:
        payload = check_registry(root, registry=registry)
        payload["note"] = (
            "全表检查只校结构：experimental / retired 不要求通过运行验证；"
            "某个工具能不能交给受控执行器要用 check --id 判。"
            + NOTE_NOT_AUTHORIZATION + NOTE_NO_EXECUTOR
        )
    _emit(payload)
    return 0 if payload["ok"] else 1


def _cmd_register(root: Path, registry: str | None, args: argparse.Namespace) -> int:
    result = register_tool(root, args.tool_id, args.path, args.purpose, args.capability,
                           mode=args.mode, scope=args.scope, registry=registry)
    payload = {
        "ok": result["ok"],
        "id": args.tool_id,
        "problems": result["problems"],
        "tool": result.get("tool"),
        "wrote_files": result.get("wrote_files", []),
        "status": result.get("status"),
        "registry": str(registry_path(root, registry)),
    }
    for key in ("message", "source_sha256_before", "source_sha256_after", "source_unchanged"):
        if result.get(key) is not None:
            payload[key] = result[key]
    _emit(payload)
    return 0 if payload["ok"] else 1


def _cmd_verify(root: Path, registry: str | None, args: argparse.Namespace) -> int:
    result = verify_tool(root, args.tool_id, args.evidence, scope=args.scope, registry=registry)
    payload = {
        "ok": result["ok"],
        "id": args.tool_id,
        "problems": result["problems"],
        "tool": result.get("tool"),
        "status": result.get("status"),
        "registry": str(registry_path(root, registry)),
    }
    if result.get("message"):
        payload["message"] = result["message"]
    _emit(payload)
    return 0 if payload["ok"] else 1


def _cmd_retire(root: Path, registry: str | None, args: argparse.Namespace) -> int:
    result = retire_tool(root, args.tool_id, registry=registry)
    payload = {
        "ok": result["ok"],
        "id": args.tool_id,
        "problems": result["problems"],
        "tool": result.get("tool"),
        "status": result.get("status"),
        "registry": str(registry_path(root, registry)),
    }
    if result.get("message"):
        payload["message"] = result["message"]
    _emit(payload)
    return 0 if payload["ok"] else 1


def _cmd_first_run(root: Path, registry: str | None, args: argparse.Namespace) -> int:
    payload = first_run_prepare(root, tool_id=args.tool_id, registry=registry)
    _emit(payload)
    return 1


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    raw_root = getattr(args, "root", None)
    root = Path(raw_root).expanduser().resolve() if raw_root else REPO
    registry = getattr(args, "registry", None)
    try:
        if args.command == "list":
            return _cmd_list(root, registry)
        if args.command == "check":
            return _cmd_check(root, registry, args.tool_id)
        if args.command == "register":
            return _cmd_register(root, registry, args)
        if args.command == "verify":
            return _cmd_verify(root, registry, args)
        if args.command == "retire":
            return _cmd_retire(root, registry, args)
        if args.command == "first-run":
            return _cmd_first_run(root, registry, args)
        raise ToolCatalogError(f"未知子命令：{args.command}")
    except ToolCatalogError as exc:
        _emit({"ok": False, "problems": [str(exc)]})
        return 1


if __name__ == "__main__":
    if sys.stdout is not None and hasattr(sys.stdout, "reconfigure"):
        try:  # Windows 控制台默认 cp936，中文 JSON 会炸；管道/重定向时也不受影响
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass
    raise SystemExit(main())
