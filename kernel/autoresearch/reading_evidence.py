# GENERATED-BY: DSH subagent（reading-round12 读取证据组件移植，2026-12-07 11:54 +08:00）
# LAST-EDIT: 2026-12-07 11:54 +08:00（`Get-Date` 实测；首版）。
# PURPOSE: 把原闸 `AutoDL实验/框架/code/gates/gate_reading.py`（1878 行）里**判据本体**（L0-L2 常量/
#          纯解析/几何匹配 + `judge()` 覆盖算法）移植成**显式 root** 的只读组件：输入是宿主会话
#          **raw rows** + 调用方显式给的**绝对 workspace_root** + 显式 **obligations**
#          （`full: true` 或 `tail_lines: N`），输出三态判词（MISSING / PARTIAL / GREEN）。
#          ⛔ 不做契约适配（不读 `reading_required.json`、不做 role/phase 路由）、⛔ 不接
#          `prepare_admission`、⛔ 不发现会话 / 不解码日志 / 不碰真实 `~/.dsh`、⛔ 无 CLI / DB /
#          安装 / profile / ws 改动。
# ORIGIN: 原仓库 `AutoDL实验/框架/code/gates/gate_reading.py`
#          （1878 行 / 102,876 B / sha256 见 reading-round12/ast_compare 输出的 origin 字段）
#          的 L0-L2 与 `judge()`/`render()`；口径正文本 `AutoDL实验/框架/contracts/reading.md`
#          （§1 证据只认本会话亲自 read、§5 整份区间 1..最后非空行、§6 绿≠工具保证全文）。
#          fixture 形状与真实 Node 压缩 helper 复用 `tests/test_native_goal_evidence.py`（只 import
#          其**函数/常量**，⛔ 不 import TestCase 类，避免 unittest 发现后重复跑）。
# CUMULATIVE-DELTA: 首版。**逐字复用**（AST 同构，见 mapping.json）：`LINE_NO`/`LINE_CAP`/
#          `TRUNC_HINT`/`READ_DEFAULT_LIMIT`/`READ_PAGE_LINES`/`READ_PAGE_CHARS`/`last_content_line`/
#          `capped_lines`/`tool_markers`/`shown_spans`/`match_result`/`merge_cover`/`covered`/
#          `page_plan`/`attach_observations`/`seed_cut`/`require_seed_cut`/`read_tool_calls`/
#          `read_results`/`judge`/`render`。**改变的**：①全部 IO 入口把模块全局 `REPO` /
#          `DEFAULT_SESSIONS_ROOT` 换成**显式参数** `workspace_root`（同进程判多个 ws 不互相污染）；
#          ②`normalize()` 收紧为 containerment：绝对路径必须在 root 内、相对路径不得用 `..` 逃出
#          root，越界 ⇒ `ReadingUnreadable`（原实现越界时退化成「按绝对路径比较」，会给逃逸留口子）；
#          ③输入从「zstd 文本」改成 **raw rows 列表**（解码交给调用方，通常 `DSHHost._decode`）；
#          ④obligations 只接受 `full: true` 或 `tail_lines: N`（二者**恰好一个**）；原实现保留的
#          `anchor` 旧区间形态在本组件里是**坏形态**（⇒ unreadable），理由是契约适配本轮不做；
#          ⑤新增 `evaluate()`（= 原 `main()` 的判定段，但只回结构与判词，不含 argparse / 会话发现 /
#          `live_sec` 新鲜度警告）；⑥`page_plan` 的 `lines` 必填（原实现 `lines=None` 时读 `REPO` 盘）。
#          ⛔ 未移植：会话身份/唯一日志选择（`all_session_logs`/`pick_session*`/`resolve_session`）、
#          `decode_log`/`NODE_DECODE`、契约加载与 role/phase 路由、`missing_required`、CLI 与退出码。
"""读取证据：宿主 raw rows × 显式 workspace_root × 显式 obligations。

它判什么
--------
✅ 每一份「必读义务」是否被**本会话亲自发出**的 `read` 调用、以**当前正文**逐行读到：
   只认 `tool/call(name=read)` + 配对的 `tool/result` 文本；覆盖只认返回里 `<行号>: <正文>`
   与当前文件同号行逐行相同（`rstrip()` 归一）；同一 `callId` 的多份返回取并集；
   seeded/fork 会话只认 `session/end-seed`(`data.inherited is True`) 最大 seq **之后**的 call/result；
   义务形态是整份（`full: true`，区间 1..最后非空行）或末尾 N 行（`tail_lines: N`）。

❌ 不判
------
「读懂了」；请求的 `offset/limit` 覆盖了文件（⛔ 那是**请求**，不是证据）；工具在模型侧做过但
日志里没留痕的裁剪；角色的语义义务（那是契约适配层的事）；也不做任何会话发现/解码/真实宿主访问。
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

# ── L0：常量与正则（逐字复用原闸）─────────────────────────────────────────────

LINE_NO = re.compile(r"^(\d+): ?")
#: 单行超长的裁剪标记，实测字形 `…正文… (line truncated to 2000 chars)`（2000 是工具的上限）。
LINE_CAP = re.compile(r"\(line truncated to (\d+) chars\)")
#: 非行号行里的字样才算「工具自己说的话」；正文行一定带行号，所以文档里提到这些词不会误判。
TRUNC_HINT = re.compile(r"Output capped|Output truncated|truncated to its tail|middle pruned|pruned", re.I)
#: `read` 工具不传 limit 时的默认上限（与工具契约一致）。
READ_DEFAULT_LIMIT = 2000
#: 「照抄」的分页**双上限**（任一条到顶就收页）。
READ_PAGE_LINES = 250
READ_PAGE_CHARS = 22000
#: 义务形态的合法键（本轮只做契约适配之前的两形态）。
OBLIGATION_KEYS = frozenset(("id", "path", "full", "tail_lines", "why", "anchor"))


class ReadingUnreadable(RuntimeError):
    """读不到 / 不可判 ⇒ 调用方必须当**硬失败**（⛔ 不许当成「没有必读项」）。"""

    code = "reading-unreadable"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = str(message)

    def as_dict(self) -> dict:
        return {"ok": False, "code": self.code, "error": self.message}


# ── 路径：显式 root + containment ────────────────────────────────────────────


def _root(workspace_root: Any) -> Path:
    """workspace_root 必须是**已存在的绝对目录**；⛔ 不接受相对路径（会随 cwd 漂）。"""
    if not isinstance(workspace_root, (str, Path)):
        raise ReadingUnreadable(f"workspace_root 必须是路径（收到 {type(workspace_root).__name__}）")
    root = Path(workspace_root)
    if not root.is_absolute():
        raise ReadingUnreadable(f"workspace_root 必须是绝对路径：{root}")
    try:
        resolved = root.resolve()
    except OSError as exc:
        raise ReadingUnreadable(f"workspace_root 解析失败：{root}（{exc}）") from exc
    if not resolved.is_dir():
        raise ReadingUnreadable(f"workspace_root 不是目录：{resolved}")
    return resolved


def locate(path: Any, workspace_root: Any) -> tuple[Path, str]:
    """把契约里的 `path` 解析成 `(绝对路径, root 内 posix 相对路径小写)`。

    containment（2026-12-07 收紧，原实现越界会退化成「按绝对路径比较」）：
    - 相对路径按 root 解析；用 `..` 逃出 root ⇒ 拒；
    - 绝对路径必须在 root 内；符号链接/junction 解析后越界也拒；
    - 其余形态（空、非字符串、含 NUL）⇒ 拒。
    """
    root = _root(workspace_root)
    if not isinstance(path, str) or not path.strip():
        raise ReadingUnreadable(f"义务 path 必须是非空字符串（收到 {path!r}）")
    text = path.replace("\\", "/").strip()
    if "\x00" in text:
        raise ReadingUnreadable("path 不得含 NUL")
    candidate = Path(text)
    if not candidate.is_absolute():
        candidate = root / candidate
    try:
        resolved = candidate.resolve()
    except OSError as exc:
        raise ReadingUnreadable(f"path 解析失败：{path}（{exc}）") from exc
    if not resolved.is_relative_to(root):
        raise ReadingUnreadable(f"path 越出工作区根：{path} ⇒ {resolved}（根：{root}）")
    relative = resolved.relative_to(root).as_posix()
    if not relative or relative == ".":
        raise ReadingUnreadable(f"path 指向工作区根自身：{path}")
    # 比较键沿用原实现的大小写归一（Windows 语义）；显示仍用解析后的真实相对路径。
    return resolved, relative.lower()


def normalize(path: Any, workspace_root: Any) -> str:
    """原 `normalize()` 的**只读替代**：只给比较键（root 内 posix 相对、小写），带 containment。"""
    return locate(path, workspace_root)[1]


def doc_lines(path: Any, workspace_root: Any) -> list[str]:
    """读当前文件的正文行（UTF-8 容错）；判「正文是否相同」的唯一基准。缺件 ⇒ 硬失败。"""
    absolute, _relative = locate(path, workspace_root)
    if not absolute.is_file():
        raise ReadingUnreadable(f"必读文件不存在：{absolute}")
    try:
        return absolute.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError as exc:
        raise ReadingUnreadable(f"必读文件读不动：{absolute}（{exc}）") from exc


def doc_mtime_ms(path: Any, workspace_root: Any) -> int:
    """文件 mtime（ms）。只作诊断与 `strict_mtime` 用；⛔ 默认不当新鲜度硬闸。"""
    absolute, _relative = locate(path, workspace_root)
    try:
        return int(absolute.stat().st_mtime * 1000)
    except OSError:
        return 0


def last_content_line(lines: list[str]) -> int:
    """最后一个**非空**行的行号（1-based）。文件末尾的空行不参与「读完」判据。"""
    n = len(lines)
    while n > 0 and not lines[n - 1].strip():
        n -= 1
    return n


# ── L1：纯文本解析（rows 版，逐字复用判据）────────────────────────────────────


def _rows(rows: Any) -> list[dict]:
    if not isinstance(rows, list):
        raise ReadingUnreadable(f"会话事件必须是 rows 列表（收到 {type(rows).__name__}）")
    return [row for row in rows if isinstance(row, dict)]


def seed_cut(rows: Any) -> tuple[bool, int | None]:
    """判 seeded / fork 会话的继承边界，返回 `(is_seeded, cut)`。

    ⛔ 父会话的 read 不算本会话证据：`cut` = 所有 `session/end-seed` 事件里
    `data.inherited is True` 的 **最大 seq**；普通 `{}` 的压缩种子**不算** cut。
    """
    is_seeded = False
    seen_header = False
    cuts: list[int] = []
    for row in _rows(rows):
        kind = row.get("type")
        if kind == "session" and not seen_header:
            seen_header = True
            is_seeded = row.get("isSeeded") is True
            continue
        if kind != "session/end-seed":
            continue
        data = row.get("data") or {}
        seq = row.get("seq")
        if isinstance(data, dict) and data.get("inherited") is True and isinstance(seq, int):
            cuts.append(seq)
    return is_seeded, (max(cuts) if cuts else None)


def require_seed_cut(rows: Any) -> tuple[bool, int | None]:
    """`seed_cut` + fail-closed：seeded 却找不到 inherited cut ⇒ 硬失败。"""
    is_seeded, cut = seed_cut(rows)
    if is_seeded and cut is None:
        raise ReadingUnreadable(
            "seeded/fork 会话缺 `session/end-seed`（`data.inherited is True`）边界 ⇒ "
            "无法区分继承前缀与本会话的 read（⛔ 父会话的 read 不能算本会话证据）"
        )
    return is_seeded, cut


def read_tool_calls(
    rows: Any, *, cut: int | None = None, stats: dict[str, int] | None = None
) -> tuple[list[dict[str, Any]], int]:
    """抽 `tool/call` 里的 read 调用（**请求**，不是证据）。返回 `(calls, bad_rows)`。

    `cut` 存在时，**seq 缺失或 seq <= cut 的 read 一律丢弃**（继承前缀不算亲自读过）；
    被丢弃的条数走 `stats["ignored"]`（不改返回值形状）。
    """
    calls: list[dict[str, Any]] = []
    bad = 0
    ignored = 0
    for row in _rows(rows):
        if row.get("type") != "tool/call":
            continue
        data = row.get("data") or {}
        if not isinstance(data, dict):
            bad += 1
            continue
        if data.get("name") != "read":
            continue
        t = row.get("time")
        t_ms = int(t) if isinstance(t, (int, float)) and t > 0 else None
        if cut is not None:
            seq = row.get("seq")
            if not isinstance(seq, int) or seq <= cut:
                ignored += 1
                continue
        raw = data.get("arguments")
        try:
            args = json.loads(raw) if isinstance(raw, str) else dict(raw or {})
        except (TypeError, ValueError):
            bad += 1
            continue
        if not isinstance(args, dict):
            bad += 1
            continue
        fp = args.get("file_path") or args.get("path")
        if not isinstance(fp, str) or not fp.strip():
            continue
        try:
            off = int(args.get("offset") or 1)
        except (TypeError, ValueError):
            off = 1
        try:
            lim = int(args.get("limit") or READ_DEFAULT_LIMIT)
        except (TypeError, ValueError):
            lim = READ_DEFAULT_LIMIT
        if lim <= 0:
            lim = READ_DEFAULT_LIMIT
        calls.append(
            {
                "call_id": data.get("callId"),
                "seq": row.get("seq"),
                "time_ms": t_ms,
                "file_path": fp,
                "start": max(off, 1),
                "end": max(off, 1) + lim,
            }
        )
    if stats is not None:
        stats["ignored"] = ignored
    return calls, bad


def read_results(rows: Any, *, cut: int | None = None) -> dict[str, list[str]]:
    """抽 `tool/result` 的返回文本，键 = 对应 `read` callId，值 = **全部副本**（不覆盖）。"""
    out: dict[str, list[str]] = {}
    for row in _rows(rows):
        if row.get("type") != "tool/result":
            continue
        if cut is not None:
            seq = row.get("seq")
            if not isinstance(seq, int) or seq <= cut:
                continue
        data = row.get("data") or {}
        if not isinstance(data, dict):
            continue
        msg = data.get("message") or {}
        if not isinstance(msg, dict):
            msg = {}
        source = msg.get("source") or {}
        cid = msg.get("toolCallId") or data.get("toolCallId") or (
            source.get("callId") if isinstance(source, dict) else None)
        if not isinstance(cid, str) or not cid:
            continue
        content = msg.get("content") or []
        if not isinstance(content, list):
            continue
        parts = [
            item["text"]
            for item in content
            if isinstance(item, dict) and isinstance(item.get("text"), str)
        ]
        if parts:
            out.setdefault(cid, []).append("\n".join(parts))
    return out


def shown_spans(result_text: str) -> list[tuple[int, int]]:
    """从返回文本里的行号还原区间（1-based，含首不含尾）——**只作诊断 / 自检**。"""
    nums = sorted({int(m.group(1)) for m in (LINE_NO.match(ln) for ln in result_text.splitlines()) if m})
    spans: list[list[int]] = []
    for n in nums:
        if spans and n <= spans[-1][1]:
            spans[-1][1] = max(spans[-1][1], n + 1)
        else:
            spans.append([n, n + 1])
    return [(a, b) for a, b in spans]


def capped_lines(result_text: str) -> int:
    """数「正文被单行上限截掉」的行数（行号 + 标记贴近该行上限 `pos >= N-50`）。"""
    n = 0
    for ln in result_text.splitlines():
        m = LINE_NO.match(ln)
        if not m:
            continue
        body = ln[m.end():]
        c = LINE_CAP.search(body)
        if c and c.start() >= int(c.group(1)) - 50:
            n += 1
    return n


def tool_markers(result_text: str) -> list[str]:
    """工具自己加的行（不是正文行）——它们不带行号，正文行一定带。"""
    out: list[str] = []
    for ln in result_text.splitlines():
        s = ln.strip()
        if not s or LINE_NO.match(ln):
            continue
        if s.startswith(("<path>", "<type>", "<content>", "</content>")):
            continue
        out.append(s)
    return out


def attach_observations(
    calls: list[dict[str, Any]], results: dict[str, list[str]]
) -> dict[str, int]:
    """把「请求的行区间」换成「原始返回文本」。返回统计（用于判词）。

    ⚠️ `spans` 不是证据：覆盖由 `judge()` 拿真实返回正文与当前文件逐行比对算。
    """
    stat = {"truncated": 0, "capped_lines": 0, "unverified": 0}
    for c in calls:
        texts = results.get(c.get("call_id") or "") or []
        if not texts:
            c.update(has_result=False, texts=[], capped_lines=0, marker_trunc=False, result_parts=0)
            stat["unverified"] += 1
            continue
        caps = max((capped_lines(raw) for raw in texts), default=0)
        marker = any(any(TRUNC_HINT.search(m) for m in tool_markers(raw)) for raw in texts)
        c.update(has_result=True, texts=texts, capped_lines=caps, marker_trunc=marker,
                 result_parts=len(texts))
        if marker:
            stat["truncated"] += 1
        stat["capped_lines"] += caps
    return stat


# ── L2：区间几何与逐行匹配（逐字复用判据）───────────────────────────────────────


def merge_cover(intervals: list[tuple[int, int]]) -> list[tuple[int, int]]:
    if not intervals:
        return []
    intervals = sorted(intervals)
    out = [list(intervals[0])]
    for s, e in intervals[1:]:
        if s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return [(a, b) for a, b in out]


def covered(start: int, end: int, ranges: list[tuple[int, int]]) -> bool:
    """只按行号区间的旧判据（保留给诊断；`judge()` 用逐行正文比对）。"""
    for a, b in merge_cover(ranges):
        if a <= start and end <= b:
            return True
    return False


def page_plan(path: str, start: int, end_inclusive: int, lines: list[str]) -> list[str]:
    """把「要读的区间」切成每条都不会被单次返回上限截断的可照抄 `read` 命令序列。

    双上限：≤READ_PAGE_LINES 行 **或** ≤READ_PAGE_CHARS 字符，先到者收页；末页正好停在末行。
    单行本身超预算时照样整行读（一行不能被 read 拆开）⇒ 每页至少一行，不会死循环。
    """
    first = max(int(start), 1)
    last = max(int(end_inclusive), first)
    cmds: list[str] = []
    off = first
    while off <= last:
        n_lines = 0
        n_chars = 0
        while off + n_lines <= last:
            i = off + n_lines - 1
            cost = (len(lines[i]) if i < len(lines) else 0) + 1
            if n_lines and (n_lines >= READ_PAGE_LINES or n_chars + cost > READ_PAGE_CHARS):
                break
            n_lines += 1
            n_chars += cost
        cmds.append(f'read  file_path="{path}"  offset={off}  limit={n_lines}')
        off += n_lines
    return cmds


def match_result(
    result_text: str, lines: list[str], total: int
) -> tuple[set[int], set[int], set[int]]:
    """逐行核「返回的正文」与「当前文件」是否相同，返回 `(命中, 不符, 单行被截)` 行号集合。

    判覆盖**只认命中的行号**：行号在、正文是旧版本（**同长度换字也算**）⇒ 不算读过；
    单行被上限截断（正文不相等 + 标记贴尾）单独记「单行被截」——同样不贡献覆盖。
    归一化只做 `rstrip()`：缩进、空行、内部空白必须与文件一致；末尾空白不计。
    """
    matched: set[int] = set()
    bad: set[int] = set()
    capped: set[int] = set()
    for ln in result_text.splitlines():
        m = LINE_NO.match(ln)
        if not m:
            continue
        try:
            n = int(m.group(1))
        except ValueError:
            continue
        if n < 1 or n > total:
            continue
        body = ln[m.end():]
        if body.rstrip() == lines[n - 1].rstrip():
            matched.add(n)
            continue
        bad.add(n)
        c = LINE_CAP.search(body)
        if c and c.start() >= int(c.group(1)) - 50:
            capped.add(n)
    return matched, bad, capped


# ── 义务形态与必读区间（显式 root；本轮不做契约适配）──────────────────────────


def validate_obligations(obligations: Any) -> list[dict[str, Any]]:
    """义务结构自检：空 / 坏形态一律硬失败（⛔ 不许读成「没有必读项」）。

    接受形态**恰好一个**：`full: true`（整份）或 `tail_lines: N`（正整数，末尾 N 行）。
    `anchor` 旧区间形态在本组件里是坏形态（契约适配本轮不做，⛔ 不静默降级）。
    """
    if not isinstance(obligations, list) or not obligations:
        raise ReadingUnreadable("义务列表为空：⛔ 零条适用条目不许判绿（原闸 exit 4 同义）")
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for i, entry in enumerate(obligations):
        if not isinstance(entry, dict):
            raise ReadingUnreadable(f"义务 entries[{i}] 不是对象")
        unknown = sorted(set(entry) - OBLIGATION_KEYS)
        if unknown:
            raise ReadingUnreadable(f"义务 entries[{i}] 含未知键：{unknown}")
        eid = entry.get("id")
        if not isinstance(eid, str) or not eid.strip():
            raise ReadingUnreadable(f"义务 entries[{i}] 缺 id")
        if eid in seen:
            raise ReadingUnreadable(f"义务 id 重复：{eid}")
        seen.add(eid)
        path = entry.get("path")
        if not isinstance(path, str) or not path.strip():
            raise ReadingUnreadable(f"义务 {eid} 缺 path")
        has_full = entry.get("full") is True
        has_tail = "tail_lines" in entry and entry.get("tail_lines") is not None
        if has_full and has_tail:
            raise ReadingUnreadable(f"义务 {eid} 同时给了 full 与 tail_lines（本轮只接受恰好一个）")
        if not has_full and not has_tail:
            raise ReadingUnreadable(
                f"义务 {eid} 既没有 full: true 也没有 tail_lines: N"
                f"（anchor 旧形态不在本组件支持范围）")
        if has_tail:
            tail = entry.get("tail_lines")
            if type(tail) is not int or tail <= 0:
                raise ReadingUnreadable(f"义务 {eid} 的 tail_lines 必须是正整数（收到 {tail!r}）")
        why = entry.get("why", "")
        if not isinstance(why, str):
            raise ReadingUnreadable(f"义务 {eid} 的 why 必须是字符串")
        out.append({"id": eid, "path": path, "full": has_full,
                    "tail_lines": entry.get("tail_lines") if has_tail else None,
                    "why": why})
    return out


def required_range(entry: dict[str, Any], workspace_root: Any) -> tuple[int, int, int]:
    """现算必读区间 `[start, end)`（1-based，含 start 不含 end）。返回 `(start, end, total)`。"""
    lines = doc_lines(entry["path"], workspace_root)
    total = len(lines)
    last = last_content_line(lines)
    if last == 0:
        raise ReadingUnreadable(f"必读文件没有正文：{entry['path']}（空文件不可能「读完」）")
    tail = entry.get("tail_lines")
    if tail:
        start = max(1, last - int(tail) + 1)
        return start, last + 1, total
    if entry.get("full"):
        return 1, last + 1, total
    raise ReadingUnreadable(
        f"义务 {entry.get('id')} 既没有 full 也没有 tail_lines：⛔ 不许静默当成「没有必读项」")


# ── 判决（逐字复用 judge/render 的判据，IO 全部走显式 root）────────────────────


def judge(
    calls: list[dict[str, Any]],
    results: dict[str, list[str]],
    obligations: Any,
    *,
    workspace_root: Any,
    strict_mtime: bool = False,
) -> list[dict[str, Any]]:
    """对每条义务出三态判词。`calls`/`results` 必须是**已按 cut 过滤**的本会话调用/返回。"""
    entries = validate_obligations(obligations)
    out: list[dict[str, Any]] = []
    for entry in entries:
        st, en, total = required_range(entry, workspace_root)
        want = normalize(entry["path"], workspace_root)
        hit = []
        for c in calls:
            try:
                key = normalize(c.get("file_path"), workspace_root)
            except ReadingUnreadable:
                # 调用里的路径越界/坏形态 ⇒ 不算命中（⛔ 不因此把义务判绿）。
                continue
            if key == want:
                hit.append(c)
        lines = doc_lines(entry["path"], workspace_root)
        mtime = doc_mtime_ms(entry["path"], workspace_root)
        matched: set[int] = set()
        bad: set[int] = set()
        capped: set[int] = set()
        truncated = 0
        unverified = 0
        result_parts = 0
        last_ms: int | None = None
        for c in hit:
            texts = c.get("texts") or []
            if not texts:
                # 日志里没有这次 read 的返回 ⇒ 不可核 ⇒ 不贡献「看见」的证据（fail-closed）
                unverified += 1
                continue
            result_parts += len(texts)
            if c.get("marker_trunc"):
                truncated += 1
            t = c.get("time_ms")
            if isinstance(t, int):
                last_ms = t if last_ms is None else max(last_ms, t)
            for raw in texts:
                m, b, cp = match_result(raw, lines, total)
                matched |= m
                bad |= b
                capped |= cp
        want_range = set(range(st, en))
        seen_lines = matched & want_range
        missing = want_range - matched
        capped_open = capped - matched
        bad_here = (bad - matched) & want_range
        miss_cap = missing & capped_open
        miss_bad = missing & bad_here
        if not hit:
            state, reason = "MISSING", "没读过"
        elif strict_mtime and (last_ms is None or last_ms < mtime):
            state, reason = "PARTIAL", "旧证据（strict_mtime：读取早于文档改动）"
        elif not missing:
            state, reason = "GREEN", ""
        elif miss_cap and (miss_bad - miss_cap):
            state, reason = (
                "PARTIAL",
                f"有过长行读不全（单行被截 {len(miss_cap)} 行）"
                f"· 另有 {len(miss_bad - miss_cap)} 行正文与当前版本不一致",
            )
        elif miss_cap:
            state, reason = "PARTIAL", f"有过长行读不全（单行被截 {len(miss_cap)} 行，不可验证）"
        elif miss_bad:
            state, reason = "PARTIAL", f"有 {len(miss_bad)} 行正文与当前版本不一致（旧版本？）"
        else:
            state, reason = "PARTIAL", "行号没盖住整份"
        pages = page_plan(entry["path"], st, en - 1, lines)
        out.append(
            {
                "id": entry["id"],
                "path": entry["path"],
                "anchor": entry.get("anchor", ""),
                "full": bool(entry.get("full")),
                "tail_lines": entry.get("tail_lines"),
                "why": entry.get("why", ""),
                "range": [st, en - 1],
                "lines": en - st,
                "file_lines": total,
                "reads": len(hit),
                "result_parts": result_parts,
                "truncated_reads": truncated,
                "capped_lines": len(capped_open),
                "unverified_reads": unverified,
                "lines_matched": len(seen_lines),
                "lines_mismatched": len(miss_bad),
                "lines_missing": len(missing),
                "doc_mtime_ms": mtime,
                "last_read_ms": last_ms,
                "strict_mtime": bool(strict_mtime),
                "state": state,
                "reason": reason,
                "read_args": pages[0],
                "read_pages": pages,
            }
        )
    return out


def _where(r: dict[str, Any]) -> str:
    """判词里的「读哪一块」：整份条目说整份，tail 条目说末尾 N 行。"""
    if r.get("full"):
        return f"整份（行 {r['range'][0]}–{r['range'][1]}）"
    if r.get("tail_lines"):
        return f"末尾 {r['tail_lines']} 行（行 {r['range'][0]}–{r['range'][1]}）"
    return f"行 {r['range'][0]}–{r['range'][1]}"


def render(
    results: list[dict[str, Any]],
    session: str = "",
    role: str = "",
    phase: str = "",
    bad: int = 0,
    *,
    cut: int | None = None,
    inherited_reads_ignored: int = 0,
) -> str:
    """判词（形态沿用原闸：READING=… MISSING=… PARTIAL=… + 每条三态行 + 可照抄分页）。"""
    missing = [r for r in results if r["state"] == "MISSING"]
    partial = [r for r in results if r["state"] == "PARTIAL"]
    verdict = "GREEN" if results and not missing and not partial else "RED"
    n_trunc = sum(r.get("truncated_reads", 0) for r in results)
    n_capped = sum(r.get("capped_lines", 0) for r in results)
    n_unver = sum(r.get("unverified_reads", 0) for r in results)
    out = [
        f"READING={verdict}  MISSING={len(missing)}  PARTIAL={len(partial)}  "
        f"UNREADABLE=0  TRUNCATED={n_trunc}  LINE_TRUNCATED={n_capped}  "
        f"UNVERIFIED_READS={n_unver}  session={session}  role={role}  phase={phase}"
    ]
    if cut is not None:
        out.append(f"  继承前缀已忽略：fork_cut={cut} · 丢弃的继承 read={inherited_reads_ignored}")
    if bad:
        out.append(f"  ⚠️ 日志里有 {bad} 行解析不动（已跳过；不影响结论，但要如实报）")
    for r in results:
        if r["state"] == "GREEN":
            note = f"  正文命中 {r.get('lines_matched', r['lines'])}/{r['lines']} 行（逐行相同）"
            out.append(f"  [过] {r['id']}  {r['path']}  {_where(r)}{note}")
            continue
        tag = "缺" if r["state"] == "MISSING" else "部分"
        out.append(
            f"  [{tag}] {r['id']}  {r['path']}  {_where(r)}"
            f"（共 {r['lines']} 行）  read 次数={r['reads']}"
            f"  正文命中={r.get('lines_matched', 0)}  正文不符={r.get('lines_mismatched', 0)}"
            f"  单行被截={r.get('capped_lines', 0)}  被截断={r.get('truncated_reads', 0)}"
            f"{('  ← ' + r['reason']) if r.get('reason') else ''}"
        )
        out.append(f"        为什么必读：{r['why']}")
        pages = r.get("read_pages") or [r["read_args"]]
        if len(pages) == 1:
            out.append(f"        照抄：{pages[0]}")
        else:
            out.append(
                f"        照抄（共 {len(pages)} 页 · 每页 ≤{READ_PAGE_LINES} 行 / ≤{READ_PAGE_CHARS} 字符）：")
            out.extend(f"          {cmd}" for cmd in pages)
    return "\n".join(out)


def evaluate(
    rows: Any,
    obligations: Any,
    *,
    workspace_root: Any,
    strict_mtime: bool = False,
) -> dict[str, Any]:
    """对外唯一入口：raw rows + 绝对 workspace_root + 显式 obligations ⇒ 结构与三态判词。

    seeded/fork：`require_seed_cut()` 先硬判；`cut` 同时施加在 **call 与 result 两侧**
    （继承前缀里的 read/返回都不算本会话证据）。返回的 `entries` 保留原闸形态的三态字段。
    """
    entries = validate_obligations(obligations)  # 先判义务：空/坏形态 ⇒ 不浪费解析
    is_seeded, cut = require_seed_cut(rows)
    stats: dict[str, int] = {"ignored": 0}
    calls, bad = read_tool_calls(rows, cut=cut, stats=stats)
    results = read_results(rows, cut=cut)
    observations = attach_observations(calls, results)
    verdict_entries = judge(calls, results, entries, workspace_root=workspace_root,
                            strict_mtime=strict_mtime)
    return {
        "workspace_root": str(_root(workspace_root)),
        "seeded": is_seeded,
        "fork_cut": cut,
        "inherited_reads_ignored": stats["ignored"],
        "rows": len(_rows(rows)),
        "reads": len(calls),
        "bad_rows": bad,
        "observations": observations,
        "entries": verdict_entries,
        "verdict": "GREEN" if verdict_entries and all(
            e["state"] == "GREEN" for e in verdict_entries) else "RED",
        "not_admission": True,
    }
