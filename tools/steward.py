# GENERATED-BY: DSH agent, 2026-12-16
# LAST-EDIT: 2026-12-16 修正：按守卫定义内计划 topic 访问、缺失拒绝与专题状态查询证据识别 research_binding；维护会话阻止混用的归属检查仍为冲突保护；旧工程范围拒绝中间目录链接，链接检测覆盖 Windows 重解析点，遍历限界不预取全部条目，跳过硬链接，失败不回显目标文本。
# PURPOSE: 独立只读地检查指定便携框架根；仅用标准库读取源码与现行文档，不导入、不执行、不写入目标。
# ORIGIN: 用户要求；保留只读、限界、中文/JSON 与跳过边界，删除不可靠的名称过度匹配。
# CUMULATIVE-DELTA: 首版后：硬前置仅覆盖维护路径内的绑定/审查/归属守卫定义与调用点；研究绑定需定义内明确计划 topic 访问、缺失拒绝与专题状态查询；归属/冲突检查证据不足时标人工核实；文档近似改用等长桶相似度；增加旧工具范围兼容与安全扫盘边界。
"""只读框架体检。用法：python -I -S -B tools/steward.py [--root PATH] [--json]；仅标准库，ast.parse 只解析不执行；输出仅相对路径、位置、规模与标签。"""
from __future__ import annotations

import argparse
import ast
import copy
import hashlib
import itertools
import json
import os
import re
import stat
import sys
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

SCHEMA = "steward-report/2"
MAX_PY_BYTES = MAX_MD_BYTES = 256 * 1024
MAX_PY_FILES = MAX_MD_FILES = 300
MAX_ENTRIES, MAX_DEPTH, MAX_DOC_PARAS, MAX_NEAR_PAIRS = 6000, 14, 5000, 120000
MAX_CANDIDATES, MAX_CALL_SITES, MAX_OCCURRENCES, MAX_ERRORS = 30, 8, 6, 20
MIN_DOC_PARA, MIN_PROSE, NEAR_MIN_CHARS, NEAR_RATIO = 60, 25, 60, 0.85
BOUNDS = dict(
    max_py_bytes=MAX_PY_BYTES,
    max_md_bytes=MAX_MD_BYTES,
    max_py_files=MAX_PY_FILES,
    max_md_files=MAX_MD_FILES,
    max_dir_entries=MAX_ENTRIES,
    max_depth=MAX_DEPTH,
    max_doc_paragraphs=MAX_DOC_PARAS,
    max_near_pairs=MAX_NEAR_PAIRS,
    max_candidates=MAX_CANDIDATES,
    min_doc_paragraph_chars=MIN_DOC_PARA,
    min_prose_chars=MIN_PROSE,
)
SKIP_DIRS = {
    ".git", ".hg", ".svn", ".pytest_cache", "__pycache__", ".mypy_cache", ".ruff_cache",
    ".venv", "venv", "node_modules", "site-packages", "tests", "test", "fixtures",
    "testdata", "test_data", "archive", "archives", "archived", "history", "historical",
    "old", "legacy", "backup", "backups", "snapshot", "snapshots", "cold", "历史", "归档",
    "冷件", "temp", "tmp", "cache", ".cache", "dist", "build", "state", "runs", "logs",
    "data", "results", "submission", "output", "outputs", "records", "private", "users",
    "user", "home", "config", "configs", "settings", ".dsh", ".autoresearch", ".local",
}
SKIP_DOC_NAMES = re.compile(
    r"^(requests|changelog|history|ledger|archive|archived|old|legacy|snapshot|backup|cold)([_.-]|$)",
    re.I,
)
COPYRIGHT = re.compile(
    r"^(GENERATED-BY|LAST-EDIT|PREVIOUS-LAST-EDIT|PURPOSE|ORIGIN|CUMULATIVE-DELTA)\b",
    re.I,
)
LEGACY_FILES = ("AutoDL实验/tool/ws-round-storage.py", "AutoDL实验/tool/tool_exec.py")
LEGACY_DIR = "AutoDL实验/tool"
MAINT = {
    "maintenance", "maintain", "update", "upgrade", "install", "repair", "recover",
    "recovery", "doctor", "diagnose", "diagnostic", "preflight", "steward", "migration",
    "migrate",
}
BINDING = {"binding", "bindings", "bind", "bound"}
REVIEW = {"review", "reviewed", "reviewer", "audit", "audited", "auditor"}
CONFLICT = {"conflict", "owner", "role"}
MIXING = {"conflict", "mixing", "mixed", "misuse"}
GUARD = {
    "check", "checks", "require", "requires", "verify", "validate", "ensure", "guard",
    "assert", "block", "deny", "allow", "eligible", "precondition",
}
ACTION = {
    "query", "get", "lookup", "load", "read", "find", "inspect", "state", "status",
}
FAIL = {
    "fail", "failed", "failure", "error", "denied", "blocked", "mismatch", "invalid",
    "forbidden", "refuse", "refused",
}
PROTECT = MIXING
TOPIC_QUERY = {
    "status", "state", "query", "lookup", "get", "read", "load", "select", "fetch",
    "find", "inspect",
}
_TOKEN_RE = re.compile(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|[0-9]+")
_SPLIT_RE = re.compile(r"[^A-Za-z0-9]+")
_BULLET_RE = re.compile(r"^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+")
_FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
_IGNORED = (
    ast.Load, ast.Store, ast.Del, ast.operator, ast.unaryop, ast.cmpop, ast.boolop,
    ast.expr_context,
)


def _tok(*names):
    out = set()
    for name in names:
        for part in _SPLIT_RE.split(str(name or "")):
            out.update(match.group().lower() for match in _TOKEN_RE.finditer(part))
    return out


def _link(item):
    try:
        if isinstance(item, os.DirEntry):
            if item.is_symlink():
                return True
            info = item.stat(follow_symlinks=False)
        else:
            path = Path(item)
            if path.is_symlink():
                return True
            probe = getattr(path, "is_junction", None)
            if callable(probe) and probe():
                return True
            info = os.lstat(path)
        if stat.S_ISLNK(info.st_mode):
            return True
        attributes = getattr(info, "st_file_attributes", 0)
        reparse_flag = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)
        return bool(attributes & reparse_flag)
    except OSError:
        return True


def _maintenance(rel):
    return (
        rel in LEGACY_FILES
        or Path(rel).name in {"ws-round-storage.py", "tool_exec.py"}
        or bool(_tok(*rel.split("/")) & MAINT)
    )


def _skip_dir(name):
    low = name.casefold()
    return low in SKIP_DIRS or name in SKIP_DIRS or low.startswith("from-") or low.endswith("-source")


def _legacy(root):
    root = Path(root)
    for prefix in (Path(LEGACY_DIR), Path(".")):
        directory = root
        unsafe = False
        if prefix != Path("."):
            for part in prefix.parts:
                if part in ("", "."):
                    continue
                directory = directory / part
                if not os.path.lexists(directory):
                    unsafe = True
                    break
                try:
                    info = os.lstat(directory)
                except OSError:
                    unsafe = True
                    break
                if _link(directory) or not stat.S_ISDIR(info.st_mode):
                    unsafe = True
                    break
            if unsafe:
                if os.path.lexists(root / prefix):
                    return [], 1
                continue
        candidates = [
            (prefix / name, directory / name)
            for name in ("ws-round-storage.py", "tool_exec.py")
        ]
        present = False
        files = []
        skipped = 0
        for rel_path, path in candidates:
            if not os.path.lexists(path):
                continue
            present = True
            try:
                info = os.lstat(path)
            except OSError:
                skipped += 1
                continue
            if _link(path) or not stat.S_ISREG(info.st_mode):
                skipped += 1
                continue
            files.append((rel_path.as_posix(), path))
        if present:
            return files, skipped
    return None


def _collect(root):
    st, py, md = defaultdict(int), [], []
    legacy_result = _legacy(root)
    if legacy_result is not None:
        legacy, skipped_links = legacy_result
        st["legacy_scope"] = st["entries"] = len(legacy) + skipped_links
        st["links_skipped"] += skipped_links
        return legacy, [], st
    stack = [("", root, 0)]
    while stack:
        rel_dir, abs_dir, depth = stack.pop()
        if depth > MAX_DEPTH:
            st["depth_over_limit"] += 1
            continue
        try:
            with os.scandir(abs_dir) as iterator:
                remaining = MAX_ENTRIES - st["entries"]
                if remaining < 0:
                    st["entries_over_limit"] += 1
                    return _sorted_files(py), _sorted_files(md), st
                batch = list(itertools.islice(iterator, remaining + 1))
        except OSError:
            st["unreadable"] += 1
            continue
        overflow = len(batch) > remaining
        if overflow:
            batch = batch[:remaining]
        batch.sort(key=lambda item: item.name)
        subdirs = []
        for entry in batch:
            st["entries"] += 1
            name = entry.name
            rel = f"{rel_dir}/{name}" if rel_dir else name
            if name.startswith("."):
                continue
            if _link(entry):
                st["links_skipped"] += 1
                continue
            try:
                if entry.is_dir(follow_symlinks=False):
                    if _skip_dir(name):
                        st["scope_dirs_skipped"] += 1
                    else:
                        subdirs.append((rel, entry.path, depth + 1))
                    continue
                if not entry.is_file(follow_symlinks=False):
                    st["nonregular_skipped"] += 1
                    continue
            except OSError:
                st["unreadable"] += 1
                continue
            low = name.casefold()
            if low.endswith(".py") and not (
                low.startswith("test_") or low.endswith("_test.py") or low == "conftest.py"
            ):
                if len(py) >= MAX_PY_FILES:
                    st["py_over_limit"] += 1
                else:
                    py.append((rel, entry.path))
            elif low.endswith(".md") and not SKIP_DOC_NAMES.search(name):
                if len(md) >= MAX_MD_FILES:
                    st["md_over_limit"] += 1
                else:
                    md.append((rel, entry.path))
        if overflow:
            st["entries"] += 1
            st["entries_over_limit"] += 1
            return _sorted_files(py), _sorted_files(md), st
        stack.extend(reversed(subdirs))
    return _sorted_files(py), _sorted_files(md), st


def _sorted_files(items):
    return sorted(items, key=lambda item: item[0])


def _read(rel, path, limit, st, errors):
    def fail(reason, key):
        st[key] += 1
        if len(errors) < MAX_ERRORS:
            errors.append({"file": rel, "reason": reason})
        return None

    try:
        info = os.lstat(path)
    except OSError:
        return fail("stat_error", "unreadable")
    if _link(path) or not stat.S_ISREG(info.st_mode):
        st["links_skipped"] += 1
        return None
    if info.st_nlink != 1:
        st["links_skipped"] += 1
        st["hardlinks_skipped"] += 1
        return None
    if info.st_size > limit:
        return fail("too_large", "oversized_skipped")
    try:
        with open(path, "rb") as stream:
            current = os.fstat(stream.fileno())
            if (
                (current.st_ino, current.st_dev) != (info.st_ino, info.st_dev)
                or current.st_nlink != 1
            ):
                st["links_skipped"] += 1
                return None
            data = stream.read(limit + 1)
    except OSError:
        return fail("read_error", "unreadable")
    if len(data) > limit:
        return fail("too_large", "oversized_skipped")
    return data


def _decode(rel, data, st, errors):
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        st["decode_errors"] += 1
        if len(errors) < MAX_ERRORS:
            errors.append({"file": rel, "reason": "not_utf8"})
        return None


class _Norm(ast.NodeTransformer):
    def __init__(self, shape=False):
        self.shape = shape

    def generic_visit(self, node):
        node = super().generic_visit(node)
        if self.shape:
            if isinstance(node, ast.Name):
                node.id = "_"
            elif isinstance(node, ast.arg):
                node.arg = "_"
            elif isinstance(node, ast.Constant):
                node.value = "<" + type(node.value).__name__ + ">"
        return node


def _sig(node, shape=False):
    clone = copy.deepcopy(node)
    if isinstance(clone, (ast.FunctionDef, ast.AsyncFunctionDef)):
        clone.name = "_"
    return ast.dump(_Norm(shape).visit(clone), include_attributes=False)


def _sha(text):
    return hashlib.sha256(text.encode("utf-8", "replace")).hexdigest()


def _nodes(node):
    return sum(1 for item in ast.walk(node) if not isinstance(item, _IGNORED))


def _funcs(tree):
    found, stack = [], [(tree, "")]
    while stack:
        node, prefix = stack.pop()
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                qual = f"{prefix}.{child.name}" if prefix else child.name
                if not isinstance(child, ast.ClassDef):
                    found.append((child, qual))
                stack.append((child, qual))
            else:
                stack.append((child, prefix))
    return sorted(found, key=lambda pair: (pair[0].lineno, pair[0].col_offset))


def _body(node):
    body = list(node.body)
    if (
        body
        and isinstance(body[0], ast.Expr)
        and isinstance(body[0].value, ast.Constant)
        and isinstance(body[0].value.value, str)
    ):
        body = body[1:]
    return [item for item in body if not isinstance(item, ast.Pass)]


def _feature(node):
    kinds = (
        ast.Call, ast.Compare, ast.BoolOp, ast.If, ast.For, ast.AsyncFor, ast.While,
        ast.Try, ast.With, ast.AsyncWith, ast.comprehension, ast.Lambda,
    )
    return any(isinstance(item, kinds) for item in ast.walk(node))


def _substantive(node):
    body = _body(node)
    return (
        bool(body)
        and not node.name.startswith("__")
        and not (len(body) == 1 and isinstance(body[0], ast.Return))
        and _nodes(node) >= 14
        and _feature(node)
    )


def _cname(node):
    if isinstance(node, ast.Call):
        if isinstance(node.func, ast.Name):
            return node.func.id
        if isinstance(node.func, ast.Attribute):
            return node.func.attr
    return None


def _call_tokens(call):
    tokens = set()

    def visit(expr):
        if isinstance(expr, ast.Name):
            tokens.update(_tok(expr.id))
        elif isinstance(expr, ast.Attribute):
            tokens.update(_tok(expr.attr))
            visit(expr.value)

    visit(call.func)
    for argument in call.args:
        visit(argument)
    for keyword in call.keywords:
        visit(keyword.value)
    return tokens


def _concept(tokens):
    if tokens & CONFLICT:
        return "conflict_protection"
    if tokens & REVIEW:
        return "research_review"
    return "research_binding" if tokens & BINDING else None


def _concept_of(name):
    return _concept(_tok(name))


def _mentions(node, call, names):
    return any(
        item is call or (isinstance(item, ast.Name) and item.id in names)
        for item in ast.walk(node)
    )


def _is_conflict_text(text):
    if "冲突" in text or "混用" in text:
        return True
    return bool(_tok(text) & MIXING)


def _if_kind(node):
    block = monitor = protect = False
    for stmt in node.body + node.orelse:
        for item in ast.walk(stmt):
            if isinstance(item, ast.Constant) and isinstance(item.value, str):
                toks = _tok(item.value)
                protect |= _is_conflict_text(item.value)
                block |= bool(toks & (FAIL | MIXING)) or "冲突" in item.value or "混用" in item.value
            elif isinstance(item, (ast.Name, ast.Attribute)):
                name = item.id if isinstance(item, ast.Name) else item.attr
                protect |= bool(_tok(name) & MIXING)
            if isinstance(item, ast.Raise):
                block = True
            elif isinstance(item, ast.Call) and _tok(_cname(item) or "") & FAIL:
                block = True
            elif isinstance(item, ast.Return) and isinstance(item.value, ast.Dict):
                monitor = True
                for key, val in zip(item.value.keys, item.value.values):
                    if isinstance(key, ast.Constant) and isinstance(key.value, str):
                        const = isinstance(val, ast.Constant)
                        block |= key.value == "ok" and const and val.value is False
                        block |= key.value == "error" and not (
                            const and val.value in (None, "", False)
                        )
            elif isinstance(item, ast.Return) and isinstance(
                item.value, (ast.List, ast.Tuple, ast.Set)
            ):
                monitor = True
    if block:
        return "blocking", protect
    if monitor:
        return "isolation_or_monitoring", False
    return "manual_verification", False


def _bindings(func, guards):
    mapping = {}
    for node in ast.walk(func):
        if (
            isinstance(node, (ast.Assign, ast.AnnAssign))
            and isinstance(node.value, ast.Call)
            and _cname(node.value) in guards
        ):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            for target in targets:
                if isinstance(target, ast.Name):
                    mapping.setdefault(id(node.value), set()).add(target.id)
    return mapping


def _classify(func, call, names):
    flags = []
    protect = False
    for node in ast.walk(func):
        if isinstance(node, ast.If) and _mentions(node.test, call, names):
            kind, flag = _if_kind(node)
            flags.append(kind)
            protect = protect or flag
    if flags:
        return ("blocking" if "blocking" in flags else "manual_verification"), protect
    for node in ast.walk(func):
        if (
            isinstance(node, ast.Return)
            and isinstance(node.value, (ast.Dict, ast.List, ast.Tuple, ast.Set))
            and _mentions(node.value, call, names)
        ):
            return "isolation_or_monitoring", False
    return "manual_verification", False


def _definition_blocks(node):
    return any(isinstance(item, ast.Raise) for item in ast.walk(node))


def _definition_rejects(node):
    if _definition_blocks(node):
        return True
    for item in ast.walk(node):
        if isinstance(item, ast.If) and _if_kind(item)[0] == "blocking":
            return True
    return False


def _combine_calls(sites):
    kinds = {site["classification"] for site in sites}
    if "blocking" in kinds:
        return "blocking"
    return "manual_verification" if "manual_verification" in kinds else "isolation_or_monitoring"


def _dedupe(sites):
    seen = {}
    for site in sites:
        seen.setdefault(
            (site["file"], site["line"], site["function"], site["classification"]),
            site,
        )
    return [seen[key] for key in sorted(seen)]


def _definition_strings(func):
    strings = []
    for statement in _body(func):
        for item in ast.walk(statement):
            if isinstance(item, ast.Constant) and isinstance(item.value, str):
                strings.append(item.value)
    return strings


def _definition_tokens(func):
    tokens = set()
    for statement in _body(func):
        for item in ast.walk(statement):
            if isinstance(item, ast.Name):
                tokens.update(_tok(item.id))
            elif isinstance(item, ast.Attribute):
                tokens.update(_tok(item.attr))
            elif isinstance(item, ast.Constant) and isinstance(item.value, str):
                tokens.update(_tok(item.value))
            elif isinstance(item, ast.arg):
                tokens.update(_tok(item.arg))
            elif isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and item is not func:
                tokens.update(_tok(item.name))
    return tokens


def _is_topic_access(expr):
    if isinstance(expr, ast.Attribute) and expr.attr == "topic":
        return True
    if isinstance(expr, ast.Subscript):
        key = expr.slice
        if isinstance(key, ast.Constant) and key.value == "topic":
            return True
    if isinstance(expr, ast.Call):
        func = expr.func
        if isinstance(func, ast.Attribute) and func.attr in {"get", "pop", "setdefault"}:
            if (
                expr.args
                and isinstance(expr.args[0], ast.Constant)
                and expr.args[0].value == "topic"
            ):
                return True
        if isinstance(func, ast.Name) and func.id == "getattr":
            if (
                len(expr.args) >= 2
                and isinstance(expr.args[1], ast.Constant)
                and expr.args[1].value == "topic"
            ):
                return True
    return False


def _topic_access(func):
    names = set()
    direct = False
    for node in ast.walk(func):
        if isinstance(node, ast.Assign):
            if _is_topic_access(node.value):
                direct = True
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        names.add(target.id)
        elif isinstance(node, ast.AnnAssign):
            if node.value is not None and _is_topic_access(node.value):
                direct = True
                if isinstance(node.target, ast.Name):
                    names.add(node.target.id)
        elif isinstance(node, ast.If) and _contains_topic_access(node.test):
            direct = True
    if not direct:
        direct = any(_is_topic_access(item) for item in ast.walk(func))
    return direct, names


def _contains_topic_access(expr):
    return any(_is_topic_access(item) for item in ast.walk(expr))


def _mentions_topic_test(test, names):
    for item in ast.walk(test):
        if isinstance(item, ast.Name) and item.id in names:
            return True
        if _is_topic_access(item):
            return True
    return False


def _missing_topic_rejection(func):
    direct, names = _topic_access(func)
    if not direct and not names:
        return False
    for node in ast.walk(func):
        if isinstance(node, ast.If) and _mentions_topic_test(node.test, names):
            if _if_kind(node)[0] == "blocking":
                return True
        if isinstance(node, ast.Assert) and _mentions_topic_test(node.test, names):
            return True
    return False


def _topic_status_query(func):
    for node in ast.walk(func):
        if isinstance(node, ast.Call):
            tokens = _call_tokens(node)
            if tokens & {"topic", "topics"} and tokens & TOPIC_QUERY:
                return True
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            text = node.value.casefold()
            if "topic" in text and "select" in text:
                return True
    return False


def _has_topic_requirement(func):
    direct, _ = _topic_access(func)
    return bool(direct and _missing_topic_rejection(func) and _topic_status_query(func))


def _has_conflict_protection(func):
    if _definition_tokens(func) & MIXING:
        return True
    return any(
        "冲突" in text or "混用" in text
        for text in _definition_strings(func)
    )


def _has_review_requirement(func):
    if not (_definition_tokens(func) & REVIEW):
        return False
    return _definition_rejects(func)


def _strong_definition_kind(node, name):
    if _has_topic_requirement(node):
        return "research_binding"
    if _has_conflict_protection(node):
        return "conflict_protection"
    if _has_review_requirement(node):
        return "research_review"
    return None


def _definition_kind(node, name, call_site_conflict):
    if _has_topic_requirement(node):
        return "research_binding", [
            "plan_topic_access",
            "missing_topic_rejection",
            "topic_status_query",
        ]
    if _has_conflict_protection(node):
        return "conflict_protection", ["definition_conflict_or_mixing_evidence"]
    if _has_review_requirement(node):
        return "research_review", ["review_rejection_evidence"]
    tokens = _tok(name)
    if (tokens & CONFLICT) and not (tokens & BINDING):
        return "manual_verification", ["insufficient_definition_evidence"]
    if call_site_conflict:
        return "conflict_protection", ["call_site_conflict_evidence"]
    if tokens & BINDING:
        return "research_binding", ["name_binding_only"]
    if tokens & REVIEW:
        return "research_review", ["name_review_only"]
    return "manual_verification", ["insufficient_definition_evidence"]


def _advice(classification, kind, evidence):
    if classification == "manual_verification":
        return "AST 证据不足以判断是否阻断；请人工核实调用上下文与现行权限边界。"
    if classification == "isolation_or_monitoring":
        return "该处只用于隔离检查或监测输出；与阻断条件分开标注，是否保持现状由人工复核。"
    if kind == "conflict_protection":
        return "冲突/归属检查用于阻止会话混用，属于保护而非要求维护绑定研究；保留现有语义，由人工核对调用点。"
    if kind == "research_binding" and any(
        item in evidence
        for item in ("plan_topic_access", "missing_topic_rejection", "topic_status_query")
    ):
        return "该守卫定义明确访问计划 topic、缺失即拒绝并查询专题状态，属于研究绑定前置；建议改成维护独立核权并保留身份保护，由人工复核。"
    target = "研究绑定" if kind == "research_binding" else "研究审查"
    return f"维护路径调用或判定{target}前置；核对是否确需，保留既有权限与阻断语义，由人工复核。"


def analyze_preconditions(parsed):
    definitions = {}
    guard_names = set()
    for rel, tree in parsed:
        if not _maintenance(rel):
            continue
        for node, qual in _funcs(tree):
            tokens = _tok(node.name)
            if not (tokens & GUARD):
                continue
            if _strong_definition_kind(node, node.name) or _concept(tokens):
                definitions.setdefault(node.name, (rel, node, qual))
                guard_names.add(node.name)
    external = set()
    for rel, tree in parsed:
        if not _maintenance(rel):
            continue
        for node in ast.walk(tree):
            name = _cname(node)
            if name and name not in guard_names:
                tokens = _tok(name)
                if _concept(tokens) and tokens & (GUARD | ACTION):
                    external.add(name)
    all_guards = guard_names | external
    call_sites = defaultdict(list)
    conflict_sites = set()
    for rel, tree in parsed:
        if not _maintenance(rel):
            continue
        for func, qual in _funcs(tree):
            bindings = _bindings(func, all_guards)
            for node in ast.walk(func):
                name = _cname(node)
                if name in all_guards:
                    classification, protect = _classify(
                        func, node, bindings.get(id(node), set())
                    )
                    call_sites[name].append({
                        "file": rel,
                        "line": node.lineno,
                        "function": qual,
                        "classification": classification,
                    })
                    if protect:
                        conflict_sites.add(name)
    findings = []
    for name in sorted(all_guards):
        item = definitions.get(name)
        if item is not None:
            rel, node, qual = item
            kind, evidence = _definition_kind(node, name, name in conflict_sites)
            if kind == "manual_verification":
                classification = "manual_verification"
            else:
                classification = (
                    "blocking"
                    if _definition_blocks(node)
                    else _combine_calls(call_sites.get(name, []))
                    if call_sites.get(name)
                    else "manual_verification"
                )
            guard = {
                "defined": True,
                "name": name,
                "file": rel,
                "line": node.lineno,
                "function": qual,
            }
        else:
            kind = _concept_of(name) or "manual_verification"
            evidence = ["name_tokens"]
            classification = (
                _combine_calls(call_sites.get(name, []))
                if call_sites.get(name)
                else "manual_verification"
            )
            guard = {
                "defined": False,
                "name": name,
                "file": None,
                "line": None,
                "function": None,
            }
        sites = _dedupe(call_sites.get(name, []))
        if kind == "manual_verification":
            classification = "manual_verification"
            for site in sites:
                site["classification"] = "manual_verification"
        for site in sites:
            site["kind"] = kind
        findings.append({
            "kind": kind,
            "classification": classification,
            "role": "guard",
            "guard": guard,
            "call_sites": sites[:MAX_CALL_SITES],
            "evidence": evidence,
        })
    findings.sort(key=lambda item: (
        0 if item["classification"] == "blocking" else 1 if item["classification"] == "manual_verification" else 2,
        item["guard"].get("file") or "",
        item["guard"].get("line") or 0,
        item["guard"]["name"],
    ))
    labels = {
        "blocking": "阻断",
        "isolation_or_monitoring": "监测/隔离",
        "manual_verification": "人工核实",
    }
    selected = findings[:MAX_CANDIDATES]
    for number, item in enumerate(selected, 1):
        item["id"] = f"pre-{number}"
        item["label_zh"] = labels[item["classification"]]
        item["suggestion"] = _advice(item["classification"], item["kind"], item.get("evidence", []))
        for site in item["call_sites"]:
            site["label_zh"] = labels[site["classification"]]
    return selected, len(findings) > MAX_CANDIDATES


def analyze_duplicate_code(parsed):
    funcs = []
    for rel, tree in parsed:
        for node, qual in _funcs(tree):
            if _substantive(node):
                funcs.append({
                    "rel": rel,
                    "node": node,
                    "qual": qual,
                    "line": node.lineno,
                    "nodes": _nodes(node),
                    "exact": _sha(_sig(node)),
                    "shape": _sha(_sig(node, True)),
                })
    exact, shape = defaultdict(list), defaultdict(list)
    for index, item in enumerate(funcs):
        exact[item["exact"]].append(index)
        shape[item["shape"]].append(index)

    def locations(indexes):
        return [
            {
                "file": funcs[i]["rel"],
                "line": funcs[i]["line"],
                "function": funcs[i]["qual"],
            }
            for i in sorted(indexes)
        ]

    def worthy(locs, nodes):
        minimum = 14 if any(_maintenance(loc["file"]) for loc in locs) else 25
        return nodes >= minimum

    candidates, exact_sets = [], []
    for indexes in exact.values():
        locs = locations(indexes)
        nodes = max((funcs[i]["nodes"] for i in indexes), default=0)
        if len(indexes) > 1 and worthy(locs, nodes):
            exact_sets.append(frozenset(indexes))
            candidates.append({
                "kind": "duplicate_function",
                "match": "exact_normalized_ast",
                "confidence": "high",
                "nodes": nodes,
                "locations": locs,
            })
    for indexes in shape.values():
        locs = locations(indexes)
        key = frozenset(indexes)
        nodes = max((funcs[i]["nodes"] for i in indexes), default=0)
        if (
            len(indexes) > 1
            and len({funcs[i]["rel"] for i in indexes}) > 1
            and key not in exact_sets
            and not any(key & group for group in exact_sets)
            and nodes >= 25
        ):
            candidates.append({
                "kind": "duplicate_function",
                "match": "shape_normalized_ast",
                "confidence": "medium",
                "nodes": nodes,
                "locations": locs,
            })
    members = {i for group in exact_sets for i in group}
    blocks = defaultdict(list)
    for index, item in enumerate(funcs):
        window = _body(item["node"])[:3]
        module = ast.Module(body=window, type_ignores=[])
        nodes = _nodes(module)
        if len(window) == 3 and nodes >= 25 and _feature(module):
            blocks[_sha(_sig(module))].append((index, window[0].lineno, nodes))
    for occurrences in blocks.values():
        indexes = {x[0] for x in occurrences}
        locs = [
            {
                "file": funcs[i]["rel"],
                "line": line,
                "function": funcs[i]["qual"],
            }
            for i, line, _ in sorted(occurrences, key=lambda x: (funcs[x[0]]["rel"], x[1]))
        ]
        nodes = max(x[2] for x in occurrences)
        if (
            len(indexes) > 1
            and len({funcs[i]["rel"] for i in indexes}) > 1
            and not indexes & members
            and worthy(locs, nodes)
        ):
            candidates.append({
                "kind": "duplicate_statement_block",
                "match": "exact_normalized_ast",
                "confidence": "high",
                "nodes": nodes,
                "locations": locs,
            })
    order = {"exact_normalized_ast": 0, "shape_normalized_ast": 1}
    candidates.sort(key=lambda c: (
        0 if c["kind"] == "duplicate_function" else 1,
        order.get(c["match"], 2),
        -c["nodes"],
        -len(c["locations"]),
        c["locations"][0]["file"],
        c["locations"][0]["line"],
    ))
    selected = candidates[:MAX_CANDIDATES]
    for number, item in enumerate(selected, 1):
        item["id"] = f"code-{number}"
        target = "语句块" if item["kind"] == "duplicate_statement_block" else "函数或逻辑"
        item["suggestion"] = f"核对重复{target}能否提取共享函数或统一入口；保留各调用方的阻断与权限语义，由人工复核。"
    return selected, len(candidates) > MAX_CANDIDATES


def _flush(buffer, output):
    block, raw = list(buffer), " ".join(line for _, line in buffer).strip()
    if not raw:
        return
    if COPYRIGHT.match(raw):
        output.append((block, None, "metadata"))
        return
    prose = re.sub(r"`[^`]*`", "", re.sub(r"!?\[[^\]]*\]\([^)]*\)", "", raw))
    count = sum(1 for ch in prose if ch.isalnum())
    text = re.sub(r"`([^`]*)`", r"\1", re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", raw))
    text = re.sub(r"^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+", "", text)
    key = "".join(
        ch
        for ch in re.sub(r"[*_~]+", "", text).strip().casefold()
        if ch.isalnum()
    )
    if count < MIN_PROSE or (text and count / len(text) < 0.35):
        status = "pointer"
    elif len(key) < MIN_DOC_PARA:
        status = "short"
    else:
        status = "ok"
    output.append((block, key, status))


def _extract(text):
    blocks, buffer, comment, fence = [], [], False, None

    def flush():
        if buffer:
            _flush(buffer, blocks)
            buffer.clear()

    for number, line in enumerate(text.splitlines(), 1):
        stripped = line.strip()
        if comment:
            comment = "-->" not in stripped
            continue
        if fence is not None:
            fence = None if stripped.startswith(fence) else fence
            continue
        if stripped.startswith("<!--"):
            comment = "-->" not in stripped
            flush()
            blocks.append(([(number, line)], None, "metadata"))
            continue
        match = _FENCE_RE.match(stripped)
        if match:
            fence = match.group(1)
            flush()
        elif not stripped or stripped[0] in "#|" or re.fullmatch(r"[-*_:\s]{3,}", stripped):
            flush()
        else:
            if _BULLET_RE.match(line):
                flush()
            buffer.append((number, line))
    flush()
    extracted = [
        {
            "line_start": block[0][0],
            "line_end": block[-1][0],
            "chars": len(key),
            "hash": _sha(key),
            "key": key,
            "file": None,
        }
        for block, key, status in blocks
        if status == "ok"
    ]
    return extracted, blocks


def analyze_duplicate_docs(docs):
    paragraphs = []
    stats = {
        "paragraphs_total": 0,
        "short": 0,
        "pointer": 0,
        "metadata": 0,
        "over_limit": 0,
        "near_pairs_over_limit": 0,
    }
    for rel, text in docs:
        extracted, blocks = _extract(text)
        for _, _, status in blocks:
            if status in stats:
                stats[status] += 1
        stats["paragraphs_total"] += len(extracted)
        for item in extracted:
            if len(paragraphs) >= MAX_DOC_PARAS:
                stats["over_limit"] += 1
            else:
                item["file"] = rel
                paragraphs.append(item)
    groups, by_hash, buckets, checked, capped = [], {}, defaultdict(list), 0, False
    for item in paragraphs:
        group = by_hash.get(item["hash"])
        if group is None and not capped:
            for candidate in buckets[len(item["key"]) // 20]:
                checked += 1
                if checked > MAX_NEAR_PAIRS:
                    stats["near_pairs_over_limit"] = 1
                    capped = True
                    break
                if SequenceMatcher(None, item["key"], candidate["key"]).ratio() >= NEAR_RATIO:
                    group = candidate
                    break
        if group is None:
            group = {"key": item["key"], "members": []}
            groups.append(group)
            buckets[len(item["key"]) // 20].append(group)
        by_hash.setdefault(item["hash"], group)
        group["members"].append(item)
    candidates = []
    for group in groups:
        members = sorted(group["members"], key=lambda item: (item["file"], item["line_start"]))
        if len(members) < 2:
            continue
        exact = len({item["hash"] for item in members}) == 1
        candidates.append({
            "kind": "duplicate_doc_paragraph",
            "match": "exact" if exact else "near",
            "confidence": "high" if exact else "medium",
            "fingerprint": _sha(group["key"])[:12],
            "file_count": len({item["file"] for item in members}),
            "occurrence_count": len(members),
            "normalized_chars": max(item["chars"] for item in members),
            "occurrences": [
                {
                    "file": item["file"],
                    "line_start": item["line_start"],
                    "line_end": item["line_end"],
                    "chars": item["chars"],
                }
                for item in members[:MAX_OCCURRENCES]
            ],
            "suggestion": "核对是否可保留单一维护说明源，其余改为指向该源的指针并只留差异；保持现行规则效力，由人工确认。",
        })
    candidates.sort(key=lambda item: (
        0 if item["match"] == "exact" else 1,
        -item["normalized_chars"] * item["occurrence_count"],
        item["occurrences"][0]["file"],
        item["occurrences"][0]["line_start"],
    ))
    selected = candidates[:MAX_CANDIDATES]
    for number, item in enumerate(selected, 1):
        item["id"] = f"doc-{number}"
    return selected, len(candidates) > MAX_CANDIDATES, stats


def inspect_root(root):
    root = Path(root)
    report = {
        "schema": SCHEMA,
        "ok": False,
        "root": ".",
        "scope": "current",
        "summary": {},
        "preconditions": [],
        "duplicate_code": [],
        "duplicate_docs": [],
        "precondition_summary": {},
        "bounds": dict(BOUNDS),
        "skipped": {},
        "incomplete": False,
        "incomplete_reasons": [],
        "errors": [],
        "notes": [
            "只读静态检查：不导入、不执行目标代码，不写目标文件。",
            "仅覆盖当前源码/文档的 UTF-8 Python 与 Markdown；跳过链接、测试、历史、用户与配置类路径。",
            "候选需人工核实后再决定是否精简；报告不替代权限与审查结论。",
        ],
    }

    def error(code, message):
        report["error"] = {"code": code, "message": message}
        return report

    try:
        info = os.lstat(root)
    except OSError:
        return error("root_invalid", "根目录不存在或不可读取")
    if _link(root):
        return error("root_link_refused", "根目录是链接或 junction，拒绝跟随")
    if not stat.S_ISDIR(info.st_mode):
        return error("root_invalid", "根路径不是目录")
    try:
        with os.scandir(root) as iterator:
            next(iterator, None)
        py_files, md_files, st = _collect(root)
    except OSError:
        return error("root_unreadable", "根目录不可读取")
    if st["legacy_scope"]:
        report["scope"] = "legacy_tool_subset"
        report["notes"].append("旧工程根仅只读 AutoDL实验/tool 下的工作轮存储与执行器两文件，不扫描实验用户数据。")
    here, errors, parsed, docs = Path(__file__).resolve(), [], [], []
    for rel, path in py_files:
        try:
            if Path(path).resolve() == here:
                continue
        except OSError:
            pass
        data = _read(rel, path, MAX_PY_BYTES, st, errors)
        text = _decode(rel, data, st, errors) if data is not None else None
        if text is None:
            continue
        try:
            parsed.append((rel, ast.parse(text, filename=rel, mode="exec")))
            st["python_files"] += 1
        except (SyntaxError, ValueError, RecursionError, MemoryError):
            st["parse_errors"] += 1
            if len(errors) < MAX_ERRORS:
                errors.append({"file": rel, "reason": "python_parse_error"})
    for rel, path in md_files:
        data = _read(rel, path, MAX_MD_BYTES, st, errors)
        text = _decode(rel, data, st, errors) if data is not None else None
        if text is not None:
            docs.append((rel, text))
            st["markdown_files"] += 1
    if not parsed and not docs:
        report.update({
            "ok": False,
            "incomplete": True,
            "errors": errors[:MAX_ERRORS],
            "skipped": dict(st),
            "error": {"code": "no_valid_input", "message": "没有可读取的有效 Python 或 Markdown 输入"},
        })
        return report
    preconditions, pre_truncated = analyze_preconditions(parsed)
    duplicate_code, code_truncated = analyze_duplicate_code(parsed)
    duplicate_docs, doc_truncated, ds = analyze_duplicate_docs(docs)
    reasons = [
        message
        for flag, message in [
            (st["parse_errors"] or st["decode_errors"] or st["unreadable"],
             "部分目标文件不可解析或不可读取"),
            (st["oversized_skipped"], "存在超大文件已跳过"),
            (any(st[key] for key in (
                "py_over_limit", "md_over_limit", "entries_over_limit", "depth_over_limit",
            )), "文件数量或遍历深度超过上限，部分路径未检查"),
            (ds["over_limit"], "文档长文段数量超过上限，部分段落未检查"),
            (ds["near_pairs_over_limit"], "近似段落比较达到上限，近似检测不完整"),
            (pre_truncated or code_truncated or doc_truncated, "候选数量超过上限，输出已截断"),
        ]
        if flag
    ]
    counts = Counter(item["classification"] for item in preconditions)
    kinds = Counter(item["kind"] for item in preconditions)
    summary = {
        "python_files": st["python_files"],
        "markdown_files": st["markdown_files"],
        "preconditions": len(preconditions),
        "duplicate_code_groups": len(duplicate_code),
        "duplicate_doc_groups": len(duplicate_docs),
        "incomplete": bool(reasons),
    }
    report.update({
        "ok": True,
        "incomplete": bool(reasons),
        "incomplete_reasons": reasons,
        "summary": summary,
        "preconditions": preconditions,
        "duplicate_code": duplicate_code,
        "duplicate_docs": duplicate_docs,
        "precondition_summary": {
            "total": len(preconditions),
            "blocking": counts.get("blocking", 0),
            "isolation_or_monitoring": counts.get("isolation_or_monitoring", 0),
            "manual_verification": counts.get("manual_verification", 0),
            "conflict_protection": kinds.get("conflict_protection", 0),
        },
        "skipped": dict(
            st,
            doc_short_paragraphs=ds["short"],
            doc_pointer_paragraphs=ds["pointer"],
            doc_metadata_paragraphs=ds["metadata"],
            doc_paragraphs_over_limit=ds["over_limit"],
            near_pairs_over_limit=ds["near_pairs_over_limit"],
        ),
        "errors": errors[:MAX_ERRORS],
    })
    return report


def render_human(report):
    if not report.get("ok"):
        error = report.get("error") or {}
        return f"steward 只读体检失败：{error.get('message', '未知错误')}（{error.get('code', 'error')}）"
    labels = {
        "blocking": "阻断",
        "isolation_or_monitoring": "监测/隔离",
        "manual_verification": "人工核实",
    }
    summary, pre = report["summary"], report["precondition_summary"]
    lines = [
        f"steward 只读体检：Python {summary['python_files']} 个，文档 {summary['markdown_files']} 个；不完整={'是' if report['incomplete'] else '否'}",
        f"一、硬前置：阻断 {pre['blocking']}，监测/隔离 {pre['isolation_or_monitoring']}，人工核实 {pre['manual_verification']}（其中冲突保护 {pre['conflict_protection']}）",
    ]
    for item in report["preconditions"]:
        guard = item["guard"]
        lines.append(
            f"- [{labels[item['classification']]}] {guard.get('file') or '未定义'}:{guard.get('line') or '-'} {guard.get('name') or '-'}（{item['kind']}）"
        )
        lines.extend(
            f"  调用点 {site['file']}:{site['line']} {site['function']} [{labels[site['classification']]}]"
            for site in item["call_sites"]
        )
        lines.append("  建议：" + item["suggestion"])
    if not report["preconditions"]:
        lines.append("- 维护/诊断/更新路径未发现研究绑定或研究审查硬前置候选。")
    lines.append(f"二、重复校验/逻辑：{len(report['duplicate_code'])} 组")
    for item in report["duplicate_code"]:
        lines.append(
            f"- [{item['match']}/{item['confidence']}] {len(item['locations'])} 处，{item['nodes']} 节点"
        )
        lines.extend(
            f"  {loc['file']}:{loc['line']} {loc['function']}" for loc in item["locations"]
        )
        lines.append("  建议：" + item["suggestion"])
    lines.append(f"三、重复维护指令/长文段：{len(report['duplicate_docs'])} 组")
    for item in report["duplicate_docs"]:
        lines.append(
            f"- [{'精确' if item['match'] == 'exact' else '近似'}/{item['confidence']}] {item['file_count']} 个文件、{item['occurrence_count']} 处、最长 {item['normalized_chars']} 字"
        )
        lines.extend(
            f"  {loc['file']}:{loc['line_start']}-{loc['line_end']}（{loc['chars']} 字）"
            for loc in item["occurrences"]
        )
        lines.append("  建议：" + item["suggestion"])
    if not report["duplicate_docs"]:
        lines.append("- 未发现达到阈值的长文段重复。")
    skipped = report["skipped"]
    lines.append("四、边界与不完整标识")
    lines.append(
        f"- 跳过链接 {skipped.get('links_skipped', 0)}，非普通文件 {skipped.get('nonregular_skipped', 0)}，超限文件 {skipped.get('oversized_skipped', 0)}，解析/读取错误 {skipped.get('parse_errors', 0) + skipped.get('decode_errors', 0) + skipped.get('unreadable', 0)}"
    )
    if report["incomplete_reasons"]:
        lines.append("- 不完整原因：" + "；".join(report["incomplete_reasons"]))
    else:
        lines.append("- 本次范围内未触发上限或解析错误。")
    lines.append("- 报告仅含相对路径、位置、规模与结构化标签，不输出目标原文；不可据此自动删除或改写目标。")
    return "\n".join(lines)


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError, OSError):
            pass
    parser = argparse.ArgumentParser(
        prog="steward.py",
        description="独立只读体检便携框架：硬前置、重复校验逻辑与重复长文段。",
    )
    parser.add_argument("--root", default=None, help="框架根目录；默认是本脚本上层的上层")
    parser.add_argument("--json", action="store_true", help="输出机器 JSON")
    args = parser.parse_args(argv)
    root = Path(args.root) if args.root is not None else Path(__file__).resolve().parent.parent
    report = inspect_root(root)
    print(json.dumps(report, ensure_ascii=False, indent=2) if args.json else render_human(report))
    return 0 if report.get("ok") else 2


if __name__ == "__main__":
    raise SystemExit(main())
