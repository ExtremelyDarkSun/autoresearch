# GENERATED-BY: DSH agent, 2026-12-16
# LAST-EDIT: 2026-12-16 第三版：补计划专题证据识别 research_binding、证据不足 owner 转人工核实、维护会话冲突保护保留，及旧工程中间目录链接、Windows 重解析点、有界 scandir、硬链接与失败不泄露文本场景。
# PURPOSE: 用合成临时夹具验证 tools.steward 的只读体检行为与正反例，不触碰真实框架。
# ORIGIN: 用户要求；仅标准库与临时目录。
# CUMULATIVE-DELTA: 在第二版基础上更新旧工程 owner 断言为人工核实，并新增研究绑定证据、冲突保护保留与安全边界断言；既有场景保留。
from __future__ import annotations

import json
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.dont_write_bytecode = True

from tools import steward


REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / "tools" / "steward.py"
LONG_TEXT = (
    "维护框架会话必须先在源码根核对工作区归属并在只有只读诊断证据时继续运行，"
    "不得修改真实配置目录或跳过人工复核，并且所有规则更新仍须保留既有权限边界与原始证据。"
)


def _write(root, rel, text, mode="w"):
    path = Path(root) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    if mode == "wb":
        path.write_bytes(text)
    else:
        path.write_text(text, encoding="utf-8")
    return path


def _run_cli(args, cwd, timeout=60):
    command = [sys.executable, "-I", "-S", "-B", str(SCRIPT), *args]
    return subprocess.run(
        command, cwd=str(cwd), capture_output=True, text=True,
        encoding="utf-8", errors="replace", timeout=timeout,
    )


class StewardPreconditionTests(unittest.TestCase):
    def test_blocking_monitoring_and_manual_are_distinguished(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "kernel/maintenance.py", """
def check_binding(path):
    status = query_status(path)
    return status

def blocking(path):
    status = check_binding(path)
    if status.get('conflict') is True:
        return {'ok': False, 'error': 'role_conflict'}
    return {'ok': True}

def monitoring(path):
    status = check_binding(path)
    return {'binding_state': status.get('state')}

def manual(path):
    status = check_binding(path)
    decision = decide(status)
    return {'decision': decision}
""")
            report = steward.inspect_root(folder)
            findings = report["preconditions"]
            by_name = {}
            for item in findings:
                by_name.setdefault(item["guard"]["name"], set()).add(item["classification"])
            self.assertIn("blocking", by_name["check_binding"])
            # The same guard also has non-blocking callers; call-site detail keeps both.
            item = [f for f in findings if f["guard"]["name"] == "check_binding"][0]
            self.assertEqual(item["classification"], "blocking")
            self.assertEqual(item["kind"], "conflict_protection")
            classifications = {site["classification"] for site in item["call_sites"]}
            self.assertIn("blocking", classifications)
            self.assertIn("isolation_or_monitoring", classifications)
            self.assertIn("manual_verification", classifications)
            for finding in findings:
                self.assertNotIn("删权限", finding["suggestion"])
                self.assertNotIn("删除权限", finding["suggestion"])

    def test_review_guard_and_non_maintenance_path_excluded(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/update_workspace.py", """
def require_review(plan):
    if not plan.get('review_ready'):
        raise ValueError('review required')
    return True

def run(plan):
    if not plan.get('review_ready'):
        return {'ok': False, 'error': 'review_missing'}
    return {'ok': True}
""")
            _write(folder, "lib/helpers.py", """
def check_review(plan):
    if not plan.get('review_ready'):
        raise ValueError('review required')
    return True

def run(plan):
    check_review(plan)
    return {'ok': True}
""")
            report = steward.inspect_root(folder)
            findings = report["preconditions"]
            files = {item["guard"]["file"] for item in findings}
            self.assertIn("tools/update_workspace.py", files)
            self.assertNotIn("lib/helpers.py", files)
            self.assertTrue(any(item["kind"] == "research_review" for item in findings))
            self.assertTrue(any(item["classification"] == "blocking" for item in findings))

    def test_legacy_root_reads_only_tool_scope_and_insufficient_owner_is_manual(self):
        with tempfile.TemporaryDirectory() as folder:
            tool_exec = (
                "def check_owner(root, exp):\n"
                "    if not exp:\n"
                "        raise ValueError('missing owner')\n"
                "    return {'ok': True}\n"
                "\n"
                "def execute(root, exp):\n"
                "    if not check_owner(root, exp)['ok']:\n"
                "        return {'ok': False, 'error': 'owner-mismatch'}\n"
                "    return {'ok': True}\n")
            storage = (
                "def check_first_run(root, exp):\n"
                "    if not check_owner(root, exp)['ok']:\n"
                "        return 'owner-mismatch'\n"
                "    return 'checked-not-executed'\n")
            _write(folder, "AutoDL实验/tool/tool_exec.py", tool_exec)
            _write(folder, "AutoDL实验/tool/ws-round-storage.py", storage)
            _write(folder, "AutoDL实验/实验分析/topics/user.md", LONG_TEXT + "\n")
            report = steward.inspect_root(folder)
            self.assertEqual(report["scope"], "legacy_tool_subset")
            self.assertEqual(report["summary"]["markdown_files"], 0)
            item = [f for f in report["preconditions"]
                    if f["guard"]["name"] == "check_owner"][0]
            self.assertEqual(item["kind"], "manual_verification")
            self.assertEqual(item["classification"], "manual_verification")
            self.assertTrue(all(
                site["classification"] == "manual_verification"
                for site in item["call_sites"]
            ))
            sites = {(site["file"], site["line"]) for site in item["call_sites"]}
            self.assertIn(("AutoDL实验/tool/tool_exec.py", 7), sites)
            self.assertIn(("AutoDL实验/tool/ws-round-storage.py", 2), sites)
            self.assertNotIn("实验分析", json.dumps(report, ensure_ascii=False))
            tool_root = steward.inspect_root(Path(folder) / "AutoDL实验" / "tool")
            self.assertEqual(tool_root["scope"], "legacy_tool_subset")

    def test_owner_without_topic_evidence_is_manual_even_when_callers_block(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/maintenance.py", (
                "def check_owner(root, exp):\n"
                "    if not exp:\n"
                "        raise ValueError('missing owner')\n"
                "    return {'ok': True}\n"
                "\n"
                "def run(root, exp):\n"
                "    owner = check_owner(root, exp)\n"
                "    if not owner['ok']:\n"
                "        return {'ok': False, 'error': 'role_conflict'}\n"
                "    return {'ok': True}\n"
            ))
            report = steward.inspect_root(folder)
            item = [f for f in report["preconditions"]
                    if f["guard"]["name"] == "check_owner"][0]
            self.assertEqual(item["kind"], "manual_verification")
            self.assertEqual(item["classification"], "manual_verification")
            self.assertTrue(all(
                site["classification"] == "manual_verification"
                for site in item["call_sites"]
            ))

    def test_topic_requirement_evidence_marks_research_binding(self):
        with tempfile.TemporaryDirectory() as folder:
            tool_exec = (
                "import json\n"
                "\n"
                "def check_owner(root, exp):\n"
                "    plan = json.loads((root / exp / 'plan.json').read_text())\n"
                "    topics = plan.get('topic')\n"
                "    topics = topics if isinstance(topics, list) else [topics]\n"
                "    if not topics or not all(isinstance(t, str) and t for t in topics):\n"
                "        raise ValueError('计划缺有效 topic')\n"
                "    rows = query_topic_status(exp)\n"
                "    return {'ok': bool(rows)}\n"
                "\n"
                "def execute(root, exp):\n"
                "    if not check_owner(root, exp)['ok']:\n"
                "        return {'ok': False, 'error': 'owner-mismatch'}\n"
                "    return {'ok': True}\n")
            storage = (
                "import tool_exec\n"
                "\n"
                "def check_first_run(root, exp):\n"
                "    if not tool_exec.check_owner(root, exp)['ok']:\n"
                "        return 'owner-mismatch'\n"
                "    return 'checked-not-executed'\n")
            _write(folder, "AutoDL实验/tool/tool_exec.py", tool_exec)
            _write(folder, "AutoDL实验/tool/ws-round-storage.py", storage)
            report = steward.inspect_root(folder)
            item = [f for f in report["preconditions"]
                    if f["guard"]["name"] == "check_owner"][0]
            self.assertEqual(item["kind"], "research_binding")
            self.assertEqual(item["classification"], "blocking")
            self.assertIn("plan_topic_access", item["evidence"])
            self.assertIn("missing_topic_rejection", item["evidence"])
            self.assertIn("topic_status_query", item["evidence"])
            self.assertIn("维护独立核权", item["suggestion"])
            self.assertIn("身份保护", item["suggestion"])
            storage_sites = [
                site for site in item["call_sites"]
                if site["file"] == "AutoDL实验/tool/ws-round-storage.py"
                and site["function"] == "check_first_run"
            ]
            self.assertTrue(storage_sites)
            self.assertTrue(all(
                site["kind"] == "research_binding"
                and site["classification"] == "blocking"
                for site in storage_sites
            ))

    def test_topic_evidence_uses_definition_not_owner_name(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/maintenance.py", (
                "def verify_plan(plan, db):\n"
                "    topic = plan.topic\n"
                "    if not topic:\n"
                "        return {'ok': False, 'error': 'topic required'}\n"
                "    row = db.topic_status(topic)\n"
                "    return {'ok': row is not None}\n"
                "\n"
                "def run(plan, db):\n"
                "    if not verify_plan(plan, db)['ok']:\n"
                "        return {'ok': False, 'error': 'owner-mismatch'}\n"
                "    return {'ok': True}\n"
            ))
            report = steward.inspect_root(folder)
            item = [f for f in report["preconditions"]
                    if f["guard"]["name"] == "verify_plan"][0]
            self.assertEqual(item["kind"], "research_binding")
            self.assertEqual(item["classification"], "blocking")
            self.assertEqual(item["guard"]["file"], "tools/maintenance.py")

    def test_binding_check_blocking_mixing_remains_conflict_protection(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/maintenance_session.py", (
                "def _binding(state, conflict):\n"
                "    return {'state': state, 'conflict': conflict}\n"
                "\n"
                "def _binding_check(workspace, session):\n"
                "    rows = query_bound_topics(workspace, session)\n"
                "    if rows:\n"
                "        return _binding('conflict', True)\n"
                "    return _binding('clear', False)\n"
                "\n"
                "def run(workspace, session):\n"
                "    binding = _binding_check(workspace, session)\n"
                "    if binding.get('conflict') is True:\n"
                "        return {'ok': False, 'error': 'role_conflict'}\n"
                "    return {'ok': True}\n"
            ))
            report = steward.inspect_root(folder)
            item = [f for f in report["preconditions"]
                    if f["guard"]["name"] == "_binding_check"][0]
            self.assertEqual(item["kind"], "conflict_protection")
            self.assertEqual(item["classification"], "blocking")
            self.assertTrue(all(
                site["kind"] == "conflict_protection" for site in item["call_sites"]
            ))

    def test_insufficient_evidence_is_manual(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/maintenance_session.py", """
def check_binding(path):
    return read_status(path)

def run(path):
    status = check_binding(path)
    return hand_off(status)

def bool_branch(path):
    status = check_binding(path)
    if status.get('unknown'):
        return True
    return False
""")
            report = steward.inspect_root(folder)
            manual = [item for item in report["preconditions"]
                      if item["classification"] == "manual_verification"]
            self.assertTrue(manual)
            self.assertTrue(any(
                any(site["classification"] == "manual_verification"
                    for site in item["call_sites"])
                for item in report["preconditions"]))


class StewardDuplicateCodeTests(unittest.TestCase):
    def test_substantive_duplicate_functions_are_reported(self):
        with tempfile.TemporaryDirectory() as folder:
            body = """
def validate_relpath(child, root):
    try:
        candidate = root / child
        if candidate.is_symlink():
            return None
        resolved = candidate.resolve(strict=True)
        return resolved if resolved.is_relative_to(root) else None
    except (OSError, ValueError):
        return None
"""
            _write(folder, "tools/a.py", body)
            _write(folder, "tools/b.py", body)
            report = steward.inspect_root(folder)
            groups = report["duplicate_code"]
            self.assertTrue(any(
                group["kind"] == "duplicate_function"
                and group["match"] == "exact_normalized_ast"
                and {loc["file"] for loc in group["locations"]}
                == {"tools/a.py", "tools/b.py"}
                for group in groups))
            self.assertTrue(all("suggestion" in group for group in groups))

    def test_same_file_exact_duplicate_functions(self):
        with tempfile.TemporaryDirectory() as folder:
            body = """
def validate_child(child, root):
    candidate = root / child
    if candidate.is_symlink():
        return None
    resolved = candidate.resolve(strict=True)
    return resolved if resolved.is_relative_to(root) else None
"""
            second = body.replace("validate_child", "validate_entry")
            _write(folder, "tools/a.py", body + second)
            report = steward.inspect_root(folder)
            self.assertTrue(any(
                group["kind"] == "duplicate_function"
                and [loc["file"] for loc in group["locations"]]
                == ["tools/a.py", "tools/a.py"]
                for group in report["duplicate_code"]))

    def test_short_boilerplate_is_excluded(self):
        with tempfile.TemporaryDirectory() as folder:
            text = """
class Thing:
    def __init__(self, value):
        self.value = value
    def __repr__(self):
        return 'Thing'
    def name(self):
        return self.value
    def empty(self):
        pass
"""
            _write(folder, "tools/a.py", text)
            _write(folder, "tools/b.py", text)
            report = steward.inspect_root(folder)
            self.assertEqual(report["duplicate_code"], [])

    def test_shape_duplicate_renamed_variables(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/a.py", """
def apply_limit(item, limit):
    text = str(item.get('text', ''))
    if len(text) > limit:
        text = text[:limit]
    return text.strip().lower()
""")
            _write(folder, "tools/b.py", """
def trim_entry(entry, cap):
    value = str(entry.get('text', ''))
    if len(value) > cap:
        value = value[:cap]
    return value.strip().lower()
""")
            report = steward.inspect_root(folder)
            self.assertTrue(any(
                group["match"] == "shape_normalized_ast"
                for group in report["duplicate_code"]))

    def test_duplicate_statement_block(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/a.py", """
def first(payload):
    marker = payload.get('marker')
    values = [item.strip().lower() for item in payload.get('values', [])]
    if not values:
        raise ValueError('empty values')
    checksum = sum(len(value) for value in values)
    return marker, checksum
""")
            _write(folder, "tools/b.py", """
def second(payload):
    marker = payload.get('marker')
    values = [item.strip().lower() for item in payload.get('values', [])]
    if not values:
        raise ValueError('empty values')
    checksum = sum(len(value) for value in values)
    return checksum, marker
""")
            report = steward.inspect_root(folder)
            self.assertTrue(any(
                group["kind"] == "duplicate_statement_block"
                for group in report["duplicate_code"]))


class StewardDuplicateDocTests(unittest.TestCase):
    def test_duplicate_long_paragraph_is_located_without_text(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "docs/a.md", "<!--\nGENERATED-BY: x\n-->\n\n" + LONG_TEXT + "\n")
            _write(folder, "docs/b.md",
                   "<!-- " + LONG_TEXT + " -->\n\n" + LONG_TEXT + "\n")
            report = steward.inspect_root(folder)
            groups = report["duplicate_docs"]
            self.assertEqual(len(groups), 1)
            group = groups[0]
            self.assertEqual(group["match"], "exact")
            self.assertEqual({item["file"] for item in group["occurrences"]},
                             {"docs/a.md", "docs/b.md"})
            serialized = json.dumps(report, ensure_ascii=False)
            self.assertNotIn(LONG_TEXT, serialized)
            self.assertNotIn("GENERATED-BY", serialized)

    def test_pointer_metadata_fence_and_short_text_are_excluded(self):
        with tempfile.TemporaryDirectory() as folder:
            pointer = "[参见维护说明](<https://example.invalid/a>) " * 8
            fenced = "```text\n" + LONG_TEXT + "\n```\n"
            short = "维护说明见上。"
            _write(folder, "docs/a.md", "\n".join([pointer, fenced, short, LONG_TEXT[:20]]))
            _write(folder, "docs/b.md", "\n".join([pointer, fenced, short, LONG_TEXT[:20]]))
            report = steward.inspect_root(folder)
            self.assertEqual(report["duplicate_docs"], [])

    def test_near_duplicate_is_reported_as_near(self):
        with tempfile.TemporaryDirectory() as folder:
            near = LONG_TEXT.replace("不得修改真实配置目录", "也不能修改真实配置目录")
            _write(folder, "docs/a.md", LONG_TEXT + "\n")
            _write(folder, "docs/b.md", near + "\n")
            report = steward.inspect_root(folder)
            self.assertTrue(any(group["match"] == "near"
                                for group in report["duplicate_docs"]))


class StewardBoundaryTests(unittest.TestCase):
    def test_missing_corrupt_and_oversized_targets(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/bad_syntax.py", "def broken(:\n")
            _write(folder, "tools/bad_encoding.py", b"\xff\xfe\x00bad", mode="wb")
            _write(folder, "tools/huge.py", b"#" * (steward.MAX_PY_BYTES + 10), mode="wb")
            _write(folder, "tools/good.py", "def ok():\n    return 1\n")
            report = steward.inspect_root(folder)
            self.assertTrue(report["ok"])
            self.assertTrue(report["incomplete"])
            reasons = {item["reason"] for item in report["errors"]}
            self.assertIn("python_parse_error", reasons)
            self.assertIn("not_utf8", reasons)
            self.assertIn("too_large", reasons)
            self.assertEqual(report["summary"]["python_files"], 1)
            missing = steward.inspect_root(Path(folder) / "missing")
            self.assertFalse(missing["ok"])
            self.assertEqual(missing["error"]["code"], "root_invalid")

    def test_no_valid_input_is_not_green(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/bad_syntax.py", "def broken(:\n")
            report = steward.inspect_root(folder)
            self.assertFalse(report["ok"])
            self.assertEqual(report["error"]["code"], "no_valid_input")
        with tempfile.TemporaryDirectory() as folder:
            report = steward.inspect_root(folder)
            self.assertFalse(report["ok"])
            self.assertEqual(report["error"]["code"], "no_valid_input")

    def test_scope_exclusions_and_links(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "docs/a.md", LONG_TEXT + "\n")
            _write(folder, "docs/b.md", LONG_TEXT + "\n")
            for rel in ("docs/archive/a.md", "docs/历史/a.md", "tests/test_a.py",
                        "user/docs.md", ".hidden.md", "temp/a.md", "docs/from-kaggle/x.md",
                        "kernel/adapters/dsh-source/a.md", "tools/config.json"):
                _write(folder, rel, LONG_TEXT + "\n")
            outside = Path(tempfile.mkdtemp())
            try:
                _write(outside, "x.md", LONG_TEXT + "\n")
                link = Path(folder) / "docs" / "linked"
                try:
                    os.symlink(outside, link, target_is_directory=True)
                except OSError:
                    link = None
                report = steward.inspect_root(folder)
                self.assertTrue(report["ok"])
                paths = json.dumps(report, ensure_ascii=False)
                for forbidden in ("tests/test_a.py", "user/docs.md", "archive/",
                                  "历史/", "from-kaggle", "dsh-source"):
                    self.assertNotIn(forbidden, paths)
                if link is not None:
                    self.assertGreaterEqual(report["skipped"]["links_skipped"], 1)
                    refused = steward.inspect_root(link)
                    self.assertFalse(refused["ok"])
                    self.assertEqual(refused["error"]["code"], "root_link_refused")
            finally:
                shutil.rmtree(outside, ignore_errors=True)

    def test_malicious_target_is_not_executed_and_nothing_is_written(self):
        with tempfile.TemporaryDirectory() as folder:
            marker = Path(folder) / "executed.txt"
            secret = "SECRET_TOKEN_NOT_TO_PRINT_9f3a"
            _write(folder, "tools/evil.py", f"""
import os
open({str(marker)!r}, 'w').write('ran')
SECRET = '{secret}'

def check_alpha(value):
    if not value:
        raise ValueError('{secret}')
    return value.strip().lower()
""")
            _write(folder, "tools/evil_b.py", f"""
def check_beta(value):
    if not value:
        raise ValueError('{secret}')
    return value.strip().lower()
""")
            _write(folder, "docs/evil.md", f"# title\n\n{secret} {LONG_TEXT}\n")
            before = sorted((str(p), p.stat().st_size)
                            for p in Path(folder).rglob("*"))
            report = steward.inspect_root(folder)
            after = sorted((str(p), p.stat().st_size)
                           for p in Path(folder).rglob("*"))
            self.assertEqual(before, after)
            self.assertFalse(marker.exists())
            self.assertNotIn(secret, json.dumps(report, ensure_ascii=False))
            self.assertFalse((Path(folder) / "tools" / "__pycache__").exists())

    def test_legacy_intermediate_directory_link_does_not_escape(self):
        secret = "LEGACY_LINK_SECRET_NOT_TO_PRINT_4b7c"
        with tempfile.TemporaryDirectory() as outside:
            _write(outside, "tool/tool_exec.py", (
                "def check_owner(root, exp):\n"
                f"    secret = {secret!r}\n"
                "    if not exp:\n"
                "        raise ValueError('missing owner')\n"
                "    return {'ok': True}\n"
            ))
            _write(outside, "tool/ws-round-storage.py", (
                "def check_first_run(root, exp):\n"
                "    return 'checked-not-executed'\n"
            ))
            for mode in ("parent", "tool"):
                with tempfile.TemporaryDirectory() as folder:
                    root = Path(folder)
                    if mode == "parent":
                        link = root / "AutoDL实验"
                        target = Path(outside)
                    else:
                        parent = root / "AutoDL实验"
                        parent.mkdir(parents=True)
                        link = parent / "tool"
                        target = Path(outside) / "tool"
                    try:
                        os.symlink(target, link, target_is_directory=True)
                    except OSError:
                        continue
                    report = steward.inspect_root(root)
                    self.assertFalse(report["ok"])
                    self.assertEqual(report["summary"].get("python_files", 0), 0)
                    self.assertNotIn(secret, json.dumps(report, ensure_ascii=False))
                    self.assertNotIn(secret, steward.render_human(report))

    def test_hard_links_are_skipped(self):
        secret = "HARDLINK_SECRET_NOT_TO_PRINT_8d21"
        with tempfile.TemporaryDirectory() as folder, tempfile.TemporaryDirectory() as outside:
            source = _write(outside, "secret.py", (
                "def check_alpha(value):\n"
                f"    secret = {secret!r}\n"
                "    if not value:\n"
                "        raise ValueError('missing')\n"
                "    return value.strip().lower()\n"
            ))
            target = Path(folder) / "tools" / "hard.py"
            target.parent.mkdir(parents=True)
            try:
                os.link(source, target)
            except OSError:
                self.skipTest("hard links unavailable")
            _write(folder, "tools/good.py", "def ok():\n    return 1\n")
            report = steward.inspect_root(folder)
            self.assertGreaterEqual(report["skipped"].get("hardlinks_skipped", 0), 1)
            self.assertEqual(report["summary"]["python_files"], 1)
            self.assertNotIn(secret, json.dumps(report, ensure_ascii=False))
            self.assertNotIn(secret, steward.render_human(report))

    def test_windows_reparse_point_is_treated_as_link(self):
        with tempfile.TemporaryDirectory() as folder:
            path = _write(folder, "tools/a.py", "def ok():\n    return 1\n")
            info = os.stat(path)
            fake = types.SimpleNamespace(
                st_mode=info.st_mode,
                st_file_attributes=getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400),
                st_nlink=1,
                st_ino=info.st_ino,
                st_dev=info.st_dev,
                st_size=info.st_size,
            )
            with mock.patch.object(steward.os, "lstat", return_value=fake):
                with mock.patch.object(steward.Path, "is_junction", lambda self: False, create=True):
                    self.assertTrue(steward._link(path))

    def test_scandir_is_bounded_before_sorting(self):
        with tempfile.TemporaryDirectory() as folder:
            for index in range(40):
                _write(folder, f"tools/f{index}.py", "def f():\n    return 1\n")
            original_scandir = steward.os.scandir
            original_limit = steward.MAX_ENTRIES
            consumed = {"count": 0}

            class CountingScandir:
                def __init__(self, path):
                    self._inner = original_scandir(path)

                def __enter__(self):
                    self._iterator = self._inner.__enter__()
                    return self._wrap()

                def __exit__(self, *args):
                    return self._inner.__exit__(*args)

                def _wrap(self):
                    for entry in self._iterator:
                        consumed["count"] += 1
                        yield entry

            try:
                steward.os.scandir = lambda path: CountingScandir(path)
                steward.MAX_ENTRIES = 5
                report = steward.inspect_root(folder)
            finally:
                steward.os.scandir = original_scandir
                steward.MAX_ENTRIES = original_limit
            self.assertTrue(report["incomplete"])
            self.assertGreater(report["skipped"]["entries_over_limit"], 0)
            self.assertLess(consumed["count"], 20)

    def test_failure_paths_do_not_leak_target_text(self):
        secret = "FAILURE_SECRET_NOT_TO_PRINT_c93e"
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/bad_syntax.py", f"def broken(:\n    secret = {secret!r}\n")
            _write(folder, "tools/bad_encoding.py",
                   b"\xff\xfe\x00" + secret.encode("utf-8"), mode="wb")
            _write(folder, "tools/good.py", "def ok():\n    return 1\n")
            report = steward.inspect_root(folder)
            self.assertTrue(report["incomplete"])
            serialized = json.dumps(report, ensure_ascii=False)
            human = steward.render_human(report)
            self.assertNotIn(secret, serialized)
            self.assertNotIn(secret, human)
            self.assertEqual(
                {item["reason"] for item in report["errors"]},
                {"python_parse_error", "not_utf8"},
            )

    def test_bounds_are_marked_incomplete(self):
        with tempfile.TemporaryDirectory() as folder:
            for index in range(4):
                _write(folder, f"docs/{index}.md", LONG_TEXT + "\n")
            original = steward.MAX_MD_FILES
            try:
                steward.MAX_MD_FILES = 2
                report = steward.inspect_root(folder)
            finally:
                steward.MAX_MD_FILES = original
            self.assertTrue(report["incomplete"])
            self.assertGreater(report["skipped"]["md_over_limit"], 0)


class StewardCliTests(unittest.TestCase):
    def test_cli_json_and_human_outputs(self):
        with tempfile.TemporaryDirectory() as folder:
            _write(folder, "tools/a.py", "def f(x):\n    return x.get('a')\n")
            result = _run_cli(["--root", folder, "--json"], folder)
            self.assertEqual(result.returncode, 0, result.stderr)
            report = json.loads(result.stdout)
            self.assertEqual(report["schema"], steward.SCHEMA)
            self.assertTrue(report["ok"])
            self.assertIn("preconditions", report)
            human = _run_cli(["--root", folder], folder)
            self.assertEqual(human.returncode, 0, human.stderr)
            self.assertIn("只读体检", human.stdout)
            self.assertIn("硬前置", human.stdout)
            missing = _run_cli(["--root", str(Path(folder) / "missing"), "--json"], folder)
            self.assertEqual(missing.returncode, 2)
            self.assertFalse(json.loads(missing.stdout)["ok"])

    def test_copied_script_default_root_and_external_root(self):
        with tempfile.TemporaryDirectory() as folder:
            framework = Path(folder) / "framework"
            _write(framework, "docs/a.md", LONG_TEXT + "\n")
            _write(framework, "docs/b.md", LONG_TEXT + "\n")
            target = framework / "tools" / "steward.py"
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(SCRIPT, target)
            result = subprocess.run(
                [sys.executable, "-I", "-S", "-B", str(target), "--json"],
                cwd=str(framework), capture_output=True, text=True,
                encoding="utf-8", errors="replace", timeout=60,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            report = json.loads(result.stdout)
            self.assertTrue(report["ok"])
            self.assertTrue(any(group["occurrences"][0]["file"] == "docs/a.md"
                                for group in report["duplicate_docs"]))
            copied = Path(folder) / "outside" / "steward.py"
            copied.parent.mkdir(parents=True)
            shutil.copy2(SCRIPT, copied)
            external = subprocess.run(
                [sys.executable, "-I", "-S", "-B", str(copied),
                 "--root", str(framework), "--json"],
                cwd=str(copied.parent), capture_output=True, text=True,
                encoding="utf-8", errors="replace", timeout=60,
            )
            self.assertEqual(external.returncode, 0, external.stderr)
            self.assertTrue(json.loads(external.stdout)["ok"])


if __name__ == "__main__":
    unittest.main()
