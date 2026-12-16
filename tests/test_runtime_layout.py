# GENERATED-BY: runtime layout fix lane (session subagent), 2026-12-16 +08:00
# LAST-EDIT: 2026-12-16 运行时跳过非受管、非现行必读/路由依赖的历史快照 Markdown（不打开旧副本），旧测试分开检查跳过计数与现行警告；补 installation/kaggle_host/install --check 诊断字典透传 skipped_history_documents 与新建全量仍为 0 的回归；新增旧绝对路径/越界副本无需访问、受管文件丢失、必读/路由文件藏在 temp 仍严格检查的回归。
# PURPOSE: 仅用临时合成工作区验证 validate_runtime_layout 与 validate_layout 的边界、install 已有工作区诊断、kaggle_host 预检与旧库阻断。
# ORIGIN: 用户要求修复已有研究工作区用户专题历史实验链接缺失导致安装失败；复用 kernel.autoresearch.project_layout/installation 与 tools.kaggle_host。
# CUMULATIVE-DELTA: 2026-12-16 历史副本整篇跳过并统计 skipped_history_documents；受管文件存在性与现行路由/必读依赖（含藏在 temp 的文件）继续严格。首版覆盖新建全量校验、专题证据/历史副本普通缺失警告、现行清单唯一与重复/损坏、必读材料缺失、根入口/框架受管文档断链、绝对路径/越界/符号链接与清单归属，以及旧库 storage_missing 仍阻断并只读预览；全部使用临时目录、合成工作区与合成 SQLite 夹具，不联网、不读写真实工作区/配置，不启动宿主。
"""运行时布局校验与完整布局校验的合成工作区回归测试。"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch import installation  # noqa: E402
from kernel.autoresearch import project_layout  # noqa: E402
from tools import kaggle_host  # noqa: E402

ENTRY = ROOT / "research.py"
TOPICS_REL = "AutoDL实验/实验分析/topics"
WORKTREES_REL = "AutoDL实验/实验分析/worktrees"
ROUTES_REL = "AutoDL实验/框架/context_routes.json"
READING_REL = "AutoDL实验/框架/contracts/reading_required.json"


def sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def snapshot(root: Path) -> dict:
    root = Path(root)
    result = {}
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root).as_posix()
        if path.is_symlink():
            result[rel] = "link:" + os.readlink(path)
        elif path.is_file():
            result[rel] = sha(path)
        elif path.is_dir():
            result[rel] = "dir"
    return result


class RuntimeLayoutTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory(prefix="runtime-layout-test-")
        cls.base = Path(cls._tmp.name).resolve()
        cls.installed = cls.base / "installed"
        project_layout.initialize_layout(
            ROOT, cls.installed, ROOT / "profiles" / "agent-harness")

    @classmethod
    def tearDownClass(cls):
        cls._tmp.cleanup()

    def setUp(self):
        self.ws = self.base / self._testMethodName
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)

    # -- 夹具 -----------------------------------------------------------------

    def write(self, relative, text):
        path = self.ws / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
        return path

    def topic_evidence(self, name="fx-topic", body="[证据](<./artifacts/run-1/result.json>)\n"):
        return self.write(TOPICS_REL + "/" + name + "/EVIDENCE_2026-01-01.md", body)

    def run_entry(self, *args):
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(ENTRY), *map(str, args)],
            cwd=str(self.base), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, timeout=180,
            env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1",
                 "PYTHONIOENCODING": "utf-8"})
        text = proc.stdout.decode("utf-8", errors="replace")
        try:
            data = json.loads(text)
        except ValueError:
            self.fail(f"输出不是 JSON（exit={proc.returncode}）: {text!r} "
                      f"stderr={proc.stderr.decode('utf-8', errors='replace')!r}")
        return proc, data

    # -- 新建/干净工作区 ------------------------------------------------------

    def test_new_workspace_clean_runtime_and_full_validation_agree(self):
        runtime = project_layout.validate_runtime_layout(self.installed)
        full = project_layout.validate_layout(self.installed)
        self.assertIs(runtime.get("ok"), True, runtime.get("errors"))
        self.assertIs(full.get("ok"), True, full.get("errors"))
        self.assertEqual(runtime.get("errors"), [])
        self.assertEqual(runtime.get("warnings"), [])
        self.assertEqual(runtime.get("validation_mode"), "runtime")
        self.assertIs(runtime.get("full_document_validation"), False)
        self.assertIs(runtime.get("documents_validated"), False)
        self.assertEqual(runtime.get("tolerated_missing_count"), 0)
        self.assertEqual(runtime.get("skipped_history_documents"), 0)
        self.assertIs(runtime.get("read_only"), True)

        info = installation._inspect(self.installed)
        self.assertIs(info["ready"], True, info)
        self.assertIs(info["full_document_validation"], False)
        self.assertIs(info["documents_validated"], False)
        self.assertEqual(info["layout_validation_scope"], "runtime")
        self.assertEqual(info["layout_diagnostics"]["skipped_history_documents"], 0)

        host = kaggle_host._check_workspace(self.installed, fresh=True)
        self.assertEqual(host["layout_validation_scope"], "full")
        self.assertEqual(host["layout_diagnostics"]["skipped_history_documents"], 0)

    # -- 专题证据与历史副本：仅运行时放行，完整校验仍失败 ----------------------

    def test_topic_evidence_and_history_missing_references_are_warnings_only(self):
        evidence = self.topic_evidence()
        status = self.write(
            TOPICS_REL + "/fx-topic/STATUS.md",
            "[旧证据](./EVIDENCE_2025-01-01.md)\n")
        frozen = self.write(
            WORKTREES_REL + "/fx-wt/frozen_context/TOPIC.md",
            "[冻结快照](../../../missing-snapshot-output.md)\n")
        history_files = [
            self.write("temp/history-copy/OLD.md", "[旧件](../../missing-old-temp.md)\n"),
            self.write("archive/OLD.md", "[旧件](../missing-old-archive.md)\n"),
            self.write("docs/历史/OLD.md", "[旧件](../missing-old-history.md)\n"),
        ]
        originals = {path: path.read_bytes() for path in
                     [evidence, status, frozen, *history_files]}
        before = snapshot(self.ws)

        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), True, runtime.get("errors"))
        self.assertEqual(runtime.get("errors"), [])
        self.assertEqual(runtime.get("skipped_history_documents"), 3)
        self.assertGreaterEqual(runtime.get("tolerated_missing_count", 0), 3)
        self.assertTrue(runtime.get("warnings"))
        categories = {item["category"] for item in runtime.get("tolerated_missing") or []}
        self.assertIn("user-topic-evidence", categories)
        self.assertIn("user-worktree-copy", categories)
        self.assertNotIn("history-copy", categories)
        joined = " ".join(runtime.get("warnings") or [])
        for target in ("result.json", "EVIDENCE_2025-01-01.md",
                       "missing-snapshot-output.md"):
            self.assertIn(target, joined)
        self.assertIn("已跳过 3 份", joined)
        for skipped in ("missing-old-temp.md", "missing-old-archive.md",
                        "missing-old-history.md"):
            self.assertNotIn(skipped, joined)
        self.assertIs(runtime.get("full_document_validation"), False)
        self.assertIs(runtime.get("documents_validated"), False)

        full = project_layout.validate_layout(self.ws)
        self.assertIs(full.get("ok"), False, full)
        full_errors = " ".join(full.get("errors") or [])
        self.assertIn("result.json", full_errors)
        for skipped in ("missing-old-temp.md", "missing-old-archive.md",
                        "missing-old-history.md"):
            self.assertIn(skipped, full_errors)

        info = installation._inspect(self.ws)
        self.assertIs(info["ready"], True, info)
        self.assertEqual(info["blockers"], [])
        self.assertEqual(info["layout_errors"], [])
        self.assertTrue(info["layout_warnings"])
        self.assertIs(info["full_document_validation"], False)
        self.assertEqual(info["layout_validation_scope"], "runtime")
        self.assertGreaterEqual(
            info["layout_diagnostics"]["tolerated_missing_count"], 3)
        self.assertEqual(info["layout_diagnostics"]["skipped_history_documents"], 3)

        proc, data = self.run_entry("install", "--check", "--workspace", self.ws)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data.get("ok"), True, data)
        self.assertEqual(data.get("status"), "workspace-ready")
        self.assertTrue(data.get("layout_warnings"))
        self.assertIs(data.get("full_document_validation"), False)
        self.assertIs(data.get("documents_validated"), False)
        self.assertEqual(
            data["layout_diagnostics"]["skipped_history_documents"], 3)

        proc, checked = self.run_entry("layout-check", "--workspace", self.ws)
        self.assertNotEqual(proc.returncode, 0, checked)
        self.assertIs(checked.get("ok"), False, checked)

        for path, raw in originals.items():
            self.assertEqual(path.read_bytes(), raw, "专题/历史原件被改写：" + str(path))
        self.assertEqual(snapshot(self.ws), before, "只读校验改写了工作区")

    def test_history_manifest_copies_are_ignored_but_full_validation_still_fails(self):
        self.topic_evidence()
        self.write("temp/history-copy/context_routes.json", "{ 坏 JSON")
        self.write("archive/nested/reading_required.json", json.dumps({
            "schema": 1, "path_base": "workspace",
            "entries": [{"id": "R1", "path": "missing-history-reading.md"}],
        }, ensure_ascii=False, indent=2) + "\n")
        self.write("历史/old/context_routes.json", json.dumps({
            "format": 1, "full_document": True,
            "history_is_current_instruction": False,
            "routes": [{"id": "old", "entry": "missing-old-entry.md", "required": []}],
        }, ensure_ascii=False, indent=2) + "\n")

        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), True, runtime.get("errors"))
        self.assertEqual(runtime.get("routes_manifests"), 1)
        self.assertEqual(runtime.get("reading_manifests"), 1)
        self.assertIn("context_routes.json", runtime.get("history_manifests", {}))
        self.assertIn("reading_required.json", runtime.get("history_manifests", {}))
        self.assertTrue(any("历史/临时目录" in message
                            for message in runtime.get("warnings") or []))
        self.assertIs(runtime.get("full_document_validation"), False)

        full = project_layout.validate_layout(self.ws)
        self.assertIs(full.get("ok"), False, full)
        self.assertGreaterEqual(full.get("routes_manifests"), 2)
        self.assertTrue(any("多份 context_routes.json" in error
                            for error in full.get("errors") or []), full)

        info = installation._inspect(self.ws)
        self.assertIs(info["ready"], True, info)
        self.assertIs(info["full_document_validation"], False)

    def test_history_old_absolute_and_out_of_bounds_copies_are_not_opened(self):
        old_target = self.base / "old-framework/kernel/decisions.py"
        old_target.parent.mkdir(parents=True, exist_ok=True)
        old_target.write_text("# old\n", encoding="utf-8")
        outside_missing = self.base / "outside-missing-history-target.md"
        history = self.write(
            "temp/history-snapshot/OLD.md",
            "[旧绝对路径](" + old_target.as_posix() + ")\n"
            "[旧越界相对](../../../../outside-missing-history-target.md)\n"
            "[旧绝对缺失](" + outside_missing.as_posix() + ")\n")
        before = snapshot(self.ws)
        original_read_text = Path.read_text
        history_key = str(history).casefold()

        def guarded(path, *args, **kwargs):
            if str(path).casefold() == history_key:
                raise AssertionError("跳过的历史副本不应被打开：" + str(path))
            return original_read_text(path, *args, **kwargs)

        with mock.patch.object(Path, "read_text", guarded):
            runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), True, runtime.get("errors"))
        self.assertEqual(runtime.get("errors"), [])
        self.assertEqual(runtime.get("tolerated_missing_count"), 0)
        self.assertEqual(runtime.get("skipped_history_documents"), 1)
        joined = " ".join(runtime.get("warnings") or [])
        self.assertIn("已跳过 1 份", joined)
        self.assertIn("temp/history-snapshot/OLD.md", joined)
        self.assertEqual(snapshot(self.ws), before)

        info = installation._inspect(self.ws)
        self.assertIs(info["ready"], True, info)
        self.assertEqual(
            info["layout_diagnostics"]["skipped_history_documents"], 1)
        host = kaggle_host._check_workspace(self.ws)
        self.assertEqual(
            host["layout_diagnostics"]["skipped_history_documents"], 1)
        self.assertEqual(snapshot(self.ws), before)

        full = project_layout.validate_layout(self.ws)
        self.assertIs(full.get("ok"), False, full)
        full_errors = " ".join(full.get("errors") or [])
        self.assertIn("old-framework", full_errors)
        self.assertIn("outside-missing-history-target.md", full_errors)

    def test_managed_missing_and_required_file_inside_temp_still_checked(self):
        managed = self.ws / "temp/README.md"
        self.assertTrue(managed.is_file())
        self.write("temp/README.md", managed.read_text(encoding="utf-8")
                   + "\n[x](./missing-managed-temp.md)\n")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("missing-managed-temp.md" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))
        self.assertEqual(runtime.get("skipped_history_documents"), 0)

        self.ws = self.base / (self._testMethodName + "-managed-missing")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        (self.ws / "temp/README.md").unlink()
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("temp/README.md" in error and "受管" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-required-in-temp")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        required_in_temp = self.write(
            "temp/hidden-required.md", "[必读](./missing-from-required-in-temp.md)\n")
        route_in_temp = self.write(
            "temp/hidden-route.md", "[路由](./missing-from-route-in-temp.md)\n")
        reading_path = self.ws / READING_REL
        reading = json.loads(reading_path.read_text(encoding="utf-8"))
        reading["entries"].append({
            "id": "HIDDEN", "role": "researcher", "phase": "open",
            "path": "../../temp/hidden-required.md", "scope": "full_document"})
        reading_path.write_text(json.dumps(reading, ensure_ascii=False, indent=2) + "\n",
                                encoding="utf-8")
        routes_path = self.ws / ROUTES_REL
        routes = json.loads(routes_path.read_text(encoding="utf-8"))
        routes["routes"].append({
            "id": "hidden", "prefix": "", "entry": "temp/hidden-route.md",
            "required": []})
        routes_path.write_text(json.dumps(routes, ensure_ascii=False, indent=2) + "\n",
                               encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        errors = " ".join(runtime.get("errors") or [])
        self.assertIn("missing-from-required-in-temp.md", errors)
        self.assertIn("missing-from-route-in-temp.md", errors)
        self.assertEqual(runtime.get("skipped_history_documents"), 0)
        self.assertTrue(required_in_temp.is_file())
        self.assertTrue(route_in_temp.is_file())

    # -- 真实入口、框架受管文档、必读材料损坏/冲突与越界仍阻断 ----------------

    def test_real_root_and_framework_managed_broken_links_still_block(self):
        cases = [
            ("AGENTS.md", "\n[x](./missing-root-entry.md)\n"),
            ("AutoDL实验/框架/CONTEXT_LOADING.md", "\n[x](./missing-framework-doc.md)\n"),
            ("AutoDL实验/框架/contracts/CONTRACT.md", "\n[x](./missing-contract.md)\n"),
            ("Kaggle平台/config/agent-harness/RULES.md", "\n[x](./missing-profile-doc.md)\n"),
        ]
        for index, (relative, snippet) in enumerate(cases):
            with self.subTest(document=relative):
                target = self.ws / relative
                original = target.read_bytes()
                self.write(relative, target.read_text(encoding="utf-8") + snippet)
                runtime = project_layout.validate_runtime_layout(self.ws)
                self.assertIs(runtime.get("ok"), False, runtime)
                self.assertTrue(
                    any("missing-" in error for error in runtime.get("errors") or []),
                    runtime.get("errors"))
                self.assertIs(runtime.get("full_document_validation"), False)
                info = installation._inspect(self.ws)
                self.assertIs(info["ready"], False, info)
                self.assertIn("layout_validation_failed", info["blockers"])
                with self.assertRaises(kaggle_host.HostError):
                    kaggle_host._check_workspace(self.ws)
                target.write_bytes(original)

    def test_required_reading_damage_and_active_manifest_conflicts_block(self):
        required = self.ws / "AutoDL实验/框架/contracts/CONTRACT.md"
        self.assertTrue(required.is_file())
        required.unlink()
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("CONTRACT.md" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-reading-json")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        (self.ws / READING_REL).write_text("{ 坏 JSON", encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("不是合法 JSON" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-duplicate-reading")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        self.write("docs/current-copy/reading_required.json", json.dumps({
            "schema": 1, "path_base": "workspace",
            "entries": [{"id": "R1", "role": "researcher", "phase": "open",
                         "path": "AGENTS.md", "scope": "full_document"}],
        }, ensure_ascii=False, indent=2) + "\n")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertGreaterEqual(runtime.get("reading_manifests"), 2)
        self.assertTrue(any("多份现行 reading_required.json" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-duplicate-routes")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        self.write("docs/current-copy/context_routes.json",
                   (self.ws / ROUTES_REL).read_text(encoding="utf-8"))
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertGreaterEqual(runtime.get("routes_manifests"), 2)
        self.assertTrue(any("多份现行 context_routes.json" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-missing-routes")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        (self.ws / ROUTES_REL).unlink()
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("缺少现行 context_routes.json" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

    def test_out_of_bounds_absolute_symlink_and_ownership_damage_block(self):
        outside_existing = self.base / "outside-existing.md"
        outside_existing.write_text("# outside\n", encoding="utf-8")
        outside_missing = self.base / "outside-missing.md"
        doc = self.ws / TOPICS_REL / "fx-topic/EVIDENCE_2026-01-01.md"
        doc.parent.mkdir(parents=True, exist_ok=True)
        relative_existing = os.path.relpath(outside_existing, doc.parent).replace(os.sep, "/")
        relative_missing = os.path.relpath(outside_missing, doc.parent).replace(os.sep, "/")
        doc.write_text(
            "[越界存在](" + relative_existing + ")\n"
            "[越界缺失](" + relative_missing + ")\n"
            "[绝对缺失](" + outside_missing.as_posix() + ")\n",
            encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertEqual(runtime.get("tolerated_missing_count"), 0)
        self.assertTrue(any("outside-missing.md" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))
        self.assertTrue(any("outside-existing.md" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-link")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        linked_outside = self.base / "linked-outside"
        linked_outside.mkdir(exist_ok=True)
        link = self.ws / TOPICS_REL / "fx-topic/escape-link"
        link.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.symlink(linked_outside, link, target_is_directory=True)
        except (OSError, NotImplementedError) as exc:
            self.skipTest(f"本机不允许创建目录 symlink，未验证链接越界：{exc}")
        self.write(TOPICS_REL + "/fx-topic/EVIDENCE_2026-01-01.md",
                   "[符号链接](<./escape-link/missing-through-link.md>)\n")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertEqual(runtime.get("tolerated_missing_count"), 0)

        self.ws = self.base / (self._testMethodName + "-layout")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        (self.ws / ".autoresearch/workspace-layout.json").write_text(
            "{ 坏 JSON", encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("布局标记无效" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))

        self.ws = self.base / (self._testMethodName + "-ownership")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        manifest = self.ws / ".autoresearch/layout-manifest.json"
        data = json.loads(manifest.read_text(encoding="utf-8"))
        data["framework_root"] = str(self.base / "not-a-framework")
        manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                            encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("framework_root" in error
                            for error in runtime.get("errors") or []),
                        runtime.get("errors"))
        info = installation._inspect(self.ws)
        self.assertIs(info["ready"], False, info)
        with self.assertRaises(kaggle_host.HostError):
            kaggle_host._check_workspace(self.ws)

        self.ws = self.base / (self._testMethodName + "-cross-root")
        if self.ws.exists():
            shutil.rmtree(self.ws)
        shutil.copytree(self.installed, self.ws)
        other_fw = self.base / "other-framework"
        (other_fw / "kernel" / "contracts").mkdir(parents=True, exist_ok=True)
        (other_fw / "profiles").mkdir(parents=True, exist_ok=True)
        manifest = self.ws / ".autoresearch/layout-manifest.json"
        data = json.loads(manifest.read_text(encoding="utf-8"))
        data["framework_root"] = str(other_fw)
        manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                            encoding="utf-8")
        runtime = project_layout.validate_runtime_layout(self.ws)
        self.assertIs(runtime.get("ok"), False, runtime)
        self.assertTrue(any("跨根" in error for error in runtime.get("errors") or []),
                        runtime.get("errors"))
        info = installation._inspect(self.ws)
        self.assertIs(info["ready"], False, info)
        self.assertIn("framework_root_mismatch", info["blockers"])
        with self.assertRaises(kaggle_host.HostError):
            kaggle_host._check_workspace(self.ws)

    # -- kaggle_host 预检：已有工作区运行时、新建仍全量 ------------------------

    def test_kaggle_host_precheck_uses_runtime_for_existing_and_full_for_new(self):
        self.topic_evidence()
        self.write("temp/history-copy/OLD.md", "[旧件](../../missing-old-temp.md)\n")
        result = kaggle_host._check_workspace(self.ws)
        self.assertIs(result["full_document_validation"], False)
        self.assertEqual(result["layout_validation_scope"], "runtime")
        self.assertTrue(result["layout_warnings"])
        self.assertTrue(result["layout_diagnostics"]["tolerated_missing"])
        self.assertEqual(
            result["layout_diagnostics"]["skipped_history_documents"], 1)
        # 把同一工作区当作「本次新建」走全量口径时必须拒绝。
        with self.assertRaises(kaggle_host.HostError):
            kaggle_host._check_workspace(self.ws, fresh=True)

        self.write("AGENTS.md", (self.ws / "AGENTS.md").read_text(encoding="utf-8")
                   + "\n[x](./missing-entry.md)\n")
        with self.assertRaises(kaggle_host.HostError):
            kaggle_host._check_workspace(self.ws)

    # -- 旧库仍阻断 install/prepare 并保留只读预览 -----------------------------

    def test_legacy_database_still_blocks_and_preview_is_read_only(self):
        from kernel.autoresearch.runtime.topics import _SCHEMA as TOPIC_SCHEMA

        self.topic_evidence()
        legacy = self.base / (self._testMethodName + "-legacy.sqlite3")
        conn = sqlite3.connect(legacy)
        try:
            for statement in TOPIC_SCHEMA:
                conn.execute(statement)
            conn.execute(
                "INSERT INTO topics(id,title,status,created_at,updated_at,updated_by)"
                " VALUES(?,?,?,?,?,?)",
                ("legacy-topic", "合成旧库专题", "active",
                 "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00", "fixture"))
            conn.commit()
        finally:
            conn.close()
        database = self.ws / ".autoresearch/runtime.sqlite3"
        for suffix in ("-wal", "-shm", "-journal"):
            sidecar = Path(str(database) + suffix)
            if sidecar.exists():
                sidecar.unlink()
        database.write_bytes(legacy.read_bytes())
        before = snapshot(self.ws)

        proc, data = self.run_entry("install", "--check", "--workspace", self.ws)
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data.get("ok"), False, data)
        self.assertEqual(data.get("status"), "blocked")
        self.assertIn("storage_missing", data.get("blocker_codes", []))
        self.assertNotIn("layout_validation_failed", data.get("blocker_codes", []))
        self.assertIs(data.get("database_exists"), True, data)
        self.assertEqual((data.get("storage_detail") or {}).get("reason"),
                         "round_objects_missing")
        self.assertEqual(data.get("layout_validation_scope"), "not_performed")
        self.assertIs(data.get("full_document_validation"), False)
        self.assertIs(data.get("documents_validated"), False)
        maintenance = (data.get("maintenance") or {}).get("database") or {}
        self.assertEqual(maintenance.get("decision"), "controlled", maintenance)
        self.assertIs(maintenance.get("authorized"), False)
        self.assertIs(maintenance.get("executed"), False)
        self.assertEqual(snapshot(self.ws), before, "旧库阻断/预演改写了工作区")


if __name__ == "__main__":
    unittest.main(verbosity=2)
