# GENERATED-BY: DSH subagent（maintenance-session tests，2026-12-16）
# LAST-EDIT: 2026-12-16 补经 research.py maintain 入口、阻断含 profiles 在内研究依赖的隔离进程用例。
# PURPOSE: 用临时合成工作区与隔离进程黑盒验证 research.py maintain 的两种只读入口：无 --workspace 的纯源码维修（不要求 DSH_SESSION_ID/工作区/专题/计划/工作轮/插件，研究依赖延迟导入，探针失败不影响编辑维修，不授研究或部署权限）；带 --workspace 的原诊断（身份只来自 DSH_SESSION_ID、严格 UUID、无冒名参数、去一个 session- 并小写归一、cwd 只作位置闸、工作区独立/归属本框架/无链接、目标工作区角色冲突/异常任期拒绝、旧库内存试迁、未知库保留基本诊断且不冒充隔离、--probe 复用 run_probe 且不被旧库/坏库阻断）。
# ORIGIN: kernel/autoresearch/maintenance_session.py；复用 runtime.topics._SCHEMA、work_round._create_round_schema、workspace_layout 默认标记与 project_layout 路由/阅读清单夹具。
# CUMULATIVE-DELTA: 首版后补角色负例与未知库仅诊断/探针独立断言；本轮补纯源码模式：无参数且无 DSH_SESSION_ID 成功、Git/源码/工具入口只读报告、探针失败仍 ok、隔离进程阻断 topic_binding/topic_admission 导入后仍可导入并运行、研究入口不被调用、非法参数仍拒绝；补经 research.py maintain 入口阻断含 profiles 的研究依赖仍成功且被阻断模块未被导入；全部使用临时目录与合成 SQLite，不联网、不读写真实 profile/SDK/数据库/宿主、不启动宿主；探针只 mock 既有 run_probe，不伪造真实宿主加载。
"""``research.py maintain`` 的黑盒/进程内只读测试。"""

from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

ENTRY = ROOT / "research.py"
SESSION = "12345678-1234-4123-8123-123456789abc"
OTHER_SESSION = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"
DB_REL = ".autoresearch/runtime.sqlite3"
MANIFEST_REL = ".autoresearch/layout-manifest.json"
LAYOUT_REL = ".autoresearch/workspace-layout.json"


def sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def snapshot(root: Path) -> dict:
    root = Path(root)
    if not root.exists() and not root.is_symlink():
        return {}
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


def remove_sidecars(database: Path) -> None:
    for suffix in ("-wal", "-shm", "-journal"):
        sidecar = Path(str(database) + suffix)
        if sidecar.is_file() or sidecar.is_symlink():
            sidecar.unlink()


class MaintainSessionTests(unittest.TestCase):
    maxDiff = 5000

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="maintain-session-test-")
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name).resolve()
        self.home = self.base / "home"
        self.home.mkdir()
        self._old_cwd = os.getcwd()

    def tearDown(self):
        os.chdir(self._old_cwd)

    # -- 夹具 ---------------------------------------------------------------

    def write_minimal_documents(self, ws: Path) -> None:
        (ws / "AGENTS.md").write_text("入口\n", encoding="utf-8")
        (ws / "RULES.md").write_text("规则\n", encoding="utf-8")
        (ws / "DOC_MAINTENANCE.md").write_text("维护\n", encoding="utf-8")
        (ws / "context_routes.json").write_text(json.dumps({
            "full_document": True,
            "history_is_current_instruction": False,
            "routes": [{"id": "main", "full_document": True,
                        "entry": "AGENTS.md", "required": ["RULES.md"]}],
        }, ensure_ascii=False) + "\n", encoding="utf-8")
        (ws / "reading_required.json").write_text(json.dumps({
            "path_base": "workspace",
            "entries": [{"id": "rules", "path": "RULES.md"}],
        }, ensure_ascii=False) + "\n", encoding="utf-8")

    def make_workspace(self, name: str, *, kind: str, topic: dict | None = None,
                       rows: list | None = None) -> Path:
        """kind: old（仅专题旧库）/ current（含工作轮表）/ corrupt / missing / cross。"""
        from kernel.autoresearch import work_round, workspace_layout
        from kernel.autoresearch.runtime.topics import _SCHEMA as TOPIC_SCHEMA

        ws = self.base / name
        state = ws / ".autoresearch"
        state.mkdir(parents=True)
        framework = self.base / "another-framework" if kind == "cross" else ROOT.resolve()
        (state / "layout-manifest.json").write_text(json.dumps({
            "format": 1, "profile": "agent-harness",
            "framework_root": str(framework), "files": [],
        }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (state / "workspace-layout.json").write_text(
            json.dumps(workspace_layout.default_layout_document(), ensure_ascii=False,
                       indent=2) + "\n", encoding="utf-8")
        self.write_minimal_documents(ws)
        if kind == "missing":
            return ws
        database = ws / DB_REL
        if kind == "corrupt":
            database.write_bytes(b"this-is-not-a-sqlite-database\x00\x01")
            return ws
        conn = sqlite3.connect(database)
        try:
            for statement in TOPIC_SCHEMA:
                conn.execute(statement)
            if kind == "current" or kind == "cross":
                work_round._create_round_schema(conn)
            if topic is not None:
                generation = topic.get("generation", 1)
                conn.execute(
                    "INSERT INTO topics(id,title,status,created_at,updated_at,updated_by,"
                    "generation,leader_generation,leader_session_id) VALUES(?,?,?,?,?,?,?,?,?)",
                    (topic["id"], "合成专题", topic["status"],
                     "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00", "fixture",
                     generation, topic.get("leader_generation", generation),
                     topic["leader"]))
            if topic is not None and rows is None:
                rows = [{"topic_id": topic["id"], "session_id": topic["session"],
                         "generation": topic.get("generation", 1), "status": "open",
                         "ended_at": None}]
            for row in rows or []:
                conn.execute(
                    "INSERT INTO topic_sessions(topic_id,session_id,generation,status,"
                    "opened_at,ended_at,actor) VALUES(?,?,?,?,?,?,?)",
                    (row["topic_id"], row["session_id"], row.get("generation", 1),
                     row["status"], "2026-01-01T00:00:00+00:00", row.get("ended_at"),
                     "fixture"))
            conn.commit()
        finally:
            conn.close()
        remove_sidecars(database)
        return ws

    def run_inprocess(self, args, *, session=SESSION, probe=None):
        from kernel.autoresearch import maintenance_session

        os.chdir(ROOT)
        saved = os.environ.get("DSH_SESSION_ID")
        if session is None:
            os.environ.pop("DSH_SESSION_ID", None)
        else:
            os.environ["DSH_SESSION_ID"] = session
        out = io.StringIO()
        try:
            if probe is not None:
                with mock.patch.object(
                        __import__("kernel.autoresearch.install_probe", fromlist=["x"]),
                        "run_probe", probe):
                    with contextlib.redirect_stdout(out):
                        code = maintenance_session.main(list(map(str, args)))
            else:
                with contextlib.redirect_stdout(out):
                    code = maintenance_session.main(list(map(str, args)))
        finally:
            if saved is None:
                os.environ.pop("DSH_SESSION_ID", None)
            else:
                os.environ["DSH_SESSION_ID"] = saved
        try:
            data = json.loads(out.getvalue())
        except ValueError:
            self.fail(f"CLI 必须输出统一 JSON: {out.getvalue()!r}")
        self.assertIsInstance(data, dict)
        return code, data

    def clean_env(self, *, session=None):
        env = {key: value for key, value in os.environ.items()
               if key.upper() not in {"DSH_SESSION_ID", "DSH_HOME", "DSH_PROFILE_DIR",
                                      "DSH_PROFILE", "PYTHONPATH", "AUTORESEARCH_DSH_ROOT",
                                      "KAGGLE_DSH_SDK_ROOT", "DSH_SDK_ROOT"}}
        env["HOME"] = str(self.home)
        env["USERPROFILE"] = str(self.home)
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        if session is not None:
            env["DSH_SESSION_ID"] = session
        return env

    def run_cli(self, args, *, cwd, session=SESSION):
        return subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(ENTRY), "maintain", *map(str, args)],
            cwd=str(cwd), env=self.clean_env(session=session), stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)

    # -- 帮助与身份/位置 -----------------------------------------------------

    def test_help_and_no_impersonation_argument(self):
        proc = self.run_cli(["--help"], cwd=ROOT)
        text = proc.stdout.decode("utf-8", errors="replace")
        self.assertEqual(proc.returncode, 0, text)
        self.assertIn("--workspace", text)
        self.assertIn("--probe", text)

        ws = self.make_workspace("impersonate-ws", kind="missing")
        proc = self.run_cli(["--workspace", ws, "--session-id", SESSION], cwd=ROOT)
        self.assertNotEqual(proc.returncode, 0)
        data = json.loads(proc.stdout.decode("utf-8", errors="replace"))
        self.assertIs(data["ok"], False)
        self.assertIs(data["maintenance_entry"]["available"], False)
        self.assertEqual(data["code"], "invalid_arguments")

    def test_source_mode_runs_without_workspace_or_identity(self):
        for session in (None, "not-a-uuid"):
            with self.subTest(session=session):
                code, data = self.run_inprocess([], session=session)
                self.assertEqual(code, 0, data)
                self.assertIs(data["ok"], True)
                self.assertEqual(data["mode"], "source-maintenance")
                self.assertIsNone(data["workspace"])
                self.assertIs(data["research_authorized"], False)
                self.assertIs(data["deployment_authorized"], False)
                entry = data["maintenance_entry"]
                self.assertIs(entry["available"], True)
                self.assertIs(entry["read_only"], True)
                self.assertIs(entry["authorized"], False)
                self.assertIs(entry["diagnostic_only"], True)
                self.assertIs(entry["identity_required"], False)
                self.assertIs(entry["workspace_required"], False)
                self.assertEqual(entry["role_scope"], "source_maintenance_only")
                self.assertNotIn("binding", data)
                self.assertNotIn("database_preview", data)
                self.assertEqual(data["research_state"]["status"], "not-checked")
                self.assertIs(data["research_state"]["isolated"], False)
                check = data["source_check"]
                self.assertEqual(Path(check["root"]), ROOT.resolve())
                self.assertIs(check["cwd_is_source_root"], True)
                self.assertIs(check["read_only"], True)
                self.assertIs(check["network_used"], False)
                self.assertIs(check["imports_executed"], False)
                self.assertEqual(check["missing_files"], [])
                paths = {item["path"] for item in check["tool_entries"]}
                self.assertIn("research.py", paths)
                self.assertIn("tools/smoke.py", paths)
                self.assertGreaterEqual(check["tool_entry_count"], 2)
                version = data["source_version"]
                for key in ("available", "is_git", "commit", "branch", "dirty", "state"):
                    self.assertIn(key, version)
                if version.get("is_git") is True:
                    self.assertIsInstance(version.get("commit"), str)

        proc = self.run_cli([], cwd=self.base, session=None)
        self.assertNotEqual(proc.returncode, 0)
        data = json.loads(proc.stdout.decode("utf-8", errors="replace"))
        self.assertIs(data["ok"], False)
        self.assertEqual(data["code"], "cwd_not_source_root")

    def test_source_mode_probe_failure_does_not_block_editing_maintenance(self):
        def fail(_runtime):
            raise RuntimeError("合成探针不可用")

        code, data = self.run_inprocess(["--probe"], session=None, probe=fail)
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertEqual(data["mode"], "source-maintenance")
        self.assertIs(data["probe"]["ok"], False)
        self.assertIs(data["probe_ok"], False)
        self.assertIs(data["probe_is_research_isolation"], False)
        self.assertIs(data["probe_does_not_block_source_maintenance"], True)
        self.assertIs(data["maintenance_entry"]["available"], True)
        self.assertEqual(data["source_check"]["missing_files"], [])

        passed = mock.Mock(return_value={"ok": True, "status": "isolated-probe-passed"})
        code, data = self.run_inprocess(["--probe"], session=None, probe=passed)
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertIs(data["probe"]["ok"], True)
        self.assertIs(data["probe_ok"], True)
        passed.assert_called_once_with(None)

    def test_source_mode_ignores_broken_research_modules_and_binding(self):
        from kernel.autoresearch import maintenance_session

        with mock.patch.object(maintenance_session, "_binding_check",
                               side_effect=AssertionError("纯源码模式不得检查研究库绑定")), \
             mock.patch.object(maintenance_session, "_topic_binding",
                               side_effect=ImportError("broken topic_binding")), \
             mock.patch.object(maintenance_session, "_topic_admission",
                               side_effect=ImportError("broken topic_admission")):
            code, data = self.run_inprocess([], session=None)
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertEqual(data["mode"], "source-maintenance")
        self.assertNotIn("binding", data)

    def test_source_mode_isolated_process_blocks_research_module_imports(self):
        driver = (
            "import importlib.abc, sys\n"
            "class Block(importlib.abc.MetaPathFinder):\n"
            "    def find_spec(self, fullname, path=None, target=None):\n"
            "        if fullname in {'kernel.autoresearch.topic_binding', "
            "'kernel.autoresearch.topic_admission'}:\n"
            "            raise ImportError('blocked ' + fullname)\n"
            "        return None\n"
            "sys.meta_path.insert(0, Block())\n"
            "sys.path.insert(0, sys.argv[1])\n"
            "from kernel.autoresearch import maintenance_session\n"
            "raise SystemExit(maintenance_session.main([]))\n")
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", "-c", driver, str(ROOT)],
            cwd=str(ROOT), env=self.clean_env(session=None), stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
        text = proc.stdout.decode("utf-8", errors="replace")
        stderr = proc.stderr.decode("utf-8", errors="replace")
        self.assertEqual(proc.returncode, 0, text + "\n" + stderr)
        data = json.loads(text)
        self.assertIs(data["ok"], True)
        self.assertEqual(data["mode"], "source-maintenance")
        self.assertIs(data["maintenance_entry"]["identity_required"], False)

    def test_source_mode_isolated_process_blocks_research_dependencies_including_profiles(self):
        driver = (
            "import importlib.abc, runpy, sys\n"
            "BLOCKED = {\n"
            "    'kernel.autoresearch.profiles',\n"
            "    'kernel.autoresearch.context',\n"
            "    'kernel.autoresearch.project_layout',\n"
            "    'kernel.autoresearch.workflow',\n"
            "    'kernel.autoresearch.governance',\n"
            "    'kernel.autoresearch.decisions',\n"
            "    'kernel.autoresearch.monitoring',\n"
            "    'kernel.autoresearch.progress',\n"
            "    'kernel.autoresearch.reporting',\n"
            "    'kernel.autoresearch.evaluation_runner',\n"
            "    'kernel.autoresearch.topic_binding',\n"
            "    'kernel.autoresearch.topic_admission',\n"
            "    'kernel.autoresearch.install_probe',\n"
            "}\n"
            "class Block(importlib.abc.MetaPathFinder):\n"
            "    def find_spec(self, fullname, path=None, target=None):\n"
            "        if fullname in BLOCKED:\n"
            "            raise ImportError('blocked research module ' + fullname)\n"
            "        return None\n"
            "sys.meta_path.insert(0, Block())\n"
            "entry = sys.argv[1]\n"
            "sys.argv = [entry, 'maintain']\n"
            "try:\n"
            "    runpy.run_path(entry, run_name='__main__')\n"
            "except SystemExit as exc:\n"
            "    code = exc.code if isinstance(exc.code, int) else 2\n"
            "else:\n"
            "    code = 0\n"
            "loaded = sorted(name for name in BLOCKED if name in sys.modules)\n"
            "if loaded:\n"
            "    raise AssertionError('blocked research modules imported: ' + repr(loaded))\n"
            "raise SystemExit(code)\n")
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", "-c", driver, str(ENTRY)],
            cwd=str(ROOT), env=self.clean_env(session=None), stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180)
        text = proc.stdout.decode("utf-8", errors="replace")
        stderr = proc.stderr.decode("utf-8", errors="replace")
        self.assertEqual(proc.returncode, 0, text + "\n" + stderr)
        data = json.loads(text)
        self.assertIs(data["ok"], True)
        self.assertEqual(data["mode"], "source-maintenance")
        self.assertIsNone(data["workspace"])
        self.assertIs(data["maintenance_entry"]["available"], True)
        self.assertIs(data["maintenance_entry"]["identity_required"], False)
        self.assertIs(data["research_authorized"], False)
        self.assertIs(data["deployment_authorized"], False)
        self.assertNotIn("binding", data)

    def test_source_mode_invalid_arguments_still_rejected(self):
        for args in (["--session-id", SESSION], ["--unknown"], ["--workspace"]):
            with self.subTest(args=args):
                code, data = self.run_inprocess(args, session=None)
                self.assertEqual(code, 2, data)
                self.assertIs(data["ok"], False)
                self.assertEqual(data["code"], "invalid_arguments")

    def test_unknown_identity_and_wrong_cwd_are_rejected(self):
        ws = self.make_workspace("identity-ws", kind="current")
        for label, session in (("missing", None), ("empty", "   "), ("not-uuid", "abc")):
            with self.subTest(identity=label):
                proc = self.run_cli(["--workspace", ws], cwd=ROOT, session=session)
                self.assertNotEqual(proc.returncode, 0)
                data = json.loads(proc.stdout.decode("utf-8", errors="replace"))
                self.assertIs(data["ok"], False)
                self.assertIs(data["maintenance_entry"]["available"], False)
                self.assertIn(data["code"], {"identity_unknown", "identity_invalid"})
                self.assertIs(data["research_state"]["isolated"], False)
                self.assertEqual(data["research_state"]["workspace_isolated"], "unverified")

        before = snapshot(ws)
        proc = self.run_cli(["--workspace", ws], cwd=self.base)
        self.assertNotEqual(proc.returncode, 0)
        data = json.loads(proc.stdout.decode("utf-8", errors="replace"))
        self.assertEqual(data["code"], "cwd_not_source_root")
        self.assertIs(data["maintenance_entry"]["available"], False)
        self.assertEqual(snapshot(ws), before)

        proc = self.run_cli(["--workspace", ws], cwd=ROOT, session="session-" + SESSION)
        self.assertEqual(proc.returncode, 0, proc.stdout.decode("utf-8", errors="replace"))

    # -- 当前库与旧库 --------------------------------------------------------

    def test_current_database_is_read_only_and_not_claimed_isolated(self):
        ws = self.make_workspace("current-ws", kind="current")
        before = snapshot(ws)
        database = ws / DB_REL
        database_before = sha(database)
        code, data = self.run_inprocess(["--workspace", ws])
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertIs(data["maintenance_entry"]["available"], True)
        self.assertIs(data["maintenance_entry"]["read_only"], True)
        self.assertIs(data["maintenance_entry"]["real_write"], False)
        self.assertIs(data["maintenance_entry"]["authorized"], False)
        self.assertEqual(data["binding"]["state"], "clear")
        self.assertIs(data["binding"]["conflict"], False)
        self.assertEqual(data["database_preview"]["decision"], "current")
        self.assertIs(data["database_preview"]["authorized"], False)
        self.assertIs(data["database_preview"]["executed"], False)
        self.assertEqual(data["research_state"]["status"], "current")
        self.assertIs(data["research_state"]["isolated"], False)
        self.assertEqual(data["research_state"]["workspace_isolated"], "unverified")
        self.assertIs(data["rule_diff"]["applied"], False)
        self.assertIs(data["rule_diff"]["available"], True)
        self.assertEqual(snapshot(ws), before, "只读维护改写了目标工作区")
        self.assertEqual(sha(database), database_before)
        self.assertFalse(any(Path(str(database) + suffix).exists()
                             for suffix in ("-wal", "-shm", "-journal")))

    def test_legacy_database_preview_is_memory_only_and_read_only(self):
        ws = self.make_workspace("legacy-ws", kind="old")
        before = snapshot(ws)
        database = ws / DB_REL
        database_before = sha(database)
        code, data = self.run_inprocess(["--workspace", ws])
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertIs(data["maintenance_entry"]["available"], True)
        report = data["database_preview"]
        self.assertEqual(report["decision"], "controlled", report)
        self.assertIs(report["authorized"], False)
        self.assertIs(report["executed"], False)
        self.assertIs(report["requires_backup"], True)
        self.assertIs(report["requires_controlled_execution"], True)
        preview = report["preview"]
        self.assertEqual(preview["scope"], "database_only")
        self.assertIs(preview["read_only"], True)
        self.assertEqual(preview["existing_objects"], 0)
        self.assertEqual(preview["expected_objects"], 13)
        self.assertEqual(preview["integrity"], "ok")
        self.assertIs(preview["rollback_verified"], True)
        self.assertEqual(data["research_state"]["status"], "legacy-preview-only")
        self.assertIs(data["research_state"]["isolated"], False)
        self.assertIs(data["research_state"]["verified"], False)
        self.assertEqual(snapshot(ws), before, "旧库预览改写了工作区")
        self.assertEqual(sha(database), database_before, "旧库预览改写了数据库")
        self.assertFalse(any(Path(str(database) + suffix).exists()
                             for suffix in ("-wal", "-shm", "-journal")))

    def test_missing_and_corrupt_database_are_diagnosed_without_isolated_claim(self):
        for kind, expected_status in (("missing", "database-missing"), ("corrupt", "unknown")):
            with self.subTest(kind=kind):
                ws = self.make_workspace(f"{kind}-ws", kind=kind)
                before = snapshot(ws)
                code, data = self.run_inprocess(["--workspace", ws])
                self.assertEqual(code, 0, data)
                self.assertIs(data["ok"], True)
                self.assertIs(data["maintenance_entry"]["available"], True)
                self.assertEqual(data["research_state"]["status"], expected_status)
                self.assertIs(data["research_state"]["isolated"], False)
                self.assertIs(data["research_state"]["verified"], False)
                self.assertEqual(data["research_state"]["workspace_isolated"], "unverified")
                self.assertIs(data["maintenance_entry"]["role_verified"], False)
                self.assertIs(data["maintenance_entry"]["diagnostic_only"], True)
                self.assertEqual(data["maintenance_entry"]["role_scope"], "target_workspace_only")
                self.assertIs(data["maintenance_entry"]["host_role_verified"], False)
                self.assertIs(data["maintenance_entry"]["cwd_proves_session"], False)
                self.assertIsNone(data["binding"]["conflict"])
                self.assertIs(data["binding"]["verified"], False)
                self.assertIs(data["binding"]["diagnostic_only"], True)
                self.assertEqual(data["binding"]["scope"], "target_workspace_only")
                if kind == "missing":
                    self.assertEqual(data["database_preview"]["decision"], "not_configured")
                    self.assertEqual(data["binding"]["state"], "not_present")
                    self.assertFalse((ws / DB_REL).exists(), "缺库不得被重建")
                else:
                    self.assertEqual(data["database_preview"]["decision"], "blocked")
                    self.assertEqual(data["binding"]["state"], "unknown")
                self.assertEqual(snapshot(ws), before)
                self.assertFalse(any(Path(str(ws / DB_REL) + suffix).exists()
                                     for suffix in ("-wal", "-shm", "-journal")))

    # -- 角色冲突 ------------------------------------------------------------

    def test_role_conflict_paused_unfinished_is_rejected_before_probe(self):
        for status in ("paused", "active"):
            with self.subTest(topic_status=status):
                name = f"conflict-{status}-ws"
                ws = self.make_workspace(name, kind="current", topic={
                    "id": "legacy-topic", "status": status,
                    "leader": "session-" + SESSION, "session": SESSION})
                before = snapshot(ws)
                probe = mock.Mock(return_value={"ok": True, "status": "isolated-probe-passed"})
                code, data = self.run_inprocess(["--workspace", ws, "--probe"], probe=probe)
                self.assertEqual(code, 2, data)
                self.assertIs(data["ok"], False)
                self.assertEqual(data["code"], "role_conflict")
                self.assertIs(data["maintenance_entry"]["available"], False)
                self.assertIs(data["binding"]["conflict"], True)
                self.assertEqual(data["binding"]["state"], "conflict")
                self.assertIn("legacy-topic", data["binding"]["topic_ids"])
                self.assertNotIn(SESSION, json.dumps(data, ensure_ascii=False))
                self.assertIs(data["research_state"]["isolated"], False)
                probe.assert_not_called()
                self.assertEqual(snapshot(ws), before)

        # 另一个会话不冲突
        ws = self.make_workspace("other-session-ws", kind="current", topic={
            "id": "legacy-topic", "status": "paused",
            "leader": "session-" + SESSION, "session": SESSION})
        code, data = self.run_inprocess(["--workspace", ws], session=OTHER_SESSION)
        self.assertEqual(code, 0, data)
        self.assertEqual(data["binding"]["state"], "clear")
        self.assertIs(data["binding"]["conflict"], False)

    # -- 异常任期 / 大小写前缀 / 历史干净结束 ---------------------------------

    def test_inconsistent_tenure_rows_are_rejected_before_probe(self):
        stamp = "2026-01-01T00:00:00+00:00"
        cases = [
            ("leader-gen", {"id": "topic-leader-gen", "status": "active",
                            "leader": "session-" + SESSION, "generation": 2,
                            "leader_generation": 1},
             [{"topic_id": "topic-leader-gen", "session_id": SESSION, "generation": 1,
               "status": "open", "ended_at": None}], SESSION),
            ("session-gen", {"id": "topic-session-gen", "status": "active",
                             "leader": "session-" + SESSION},
             [{"topic_id": "topic-session-gen", "session_id": SESSION, "generation": 2,
               "status": "open", "ended_at": None}], SESSION),
            ("open-ended", {"id": "topic-ended", "status": "active",
                            "leader": "session-" + SESSION},
             [{"topic_id": "topic-ended", "session_id": SESSION, "generation": 1,
               "status": "open", "ended_at": stamp}], SESSION),
            ("closed-unended", {"id": "topic-closed", "status": "active",
                                "leader": "session-" + SESSION},
             [{"topic_id": "topic-closed", "session_id": SESSION, "generation": 1,
               "status": "closed", "ended_at": None}], SESSION),
            ("completed-open", {"id": "topic-completed", "status": "completed",
                                "leader": "session-" + SESSION},
             [{"topic_id": "topic-completed", "session_id": SESSION, "generation": 1,
               "status": "open", "ended_at": None}], SESSION),
            ("bad-id", {"id": "bad id!", "status": "active",
                        "leader": "session-" + SESSION},
             [{"topic_id": "bad id!", "session_id": SESSION, "generation": 1,
               "status": "open", "ended_at": None}], SESSION),
            ("leader-mismatch-leader-side",
             {"id": "topic-mismatch", "status": "active", "leader": "session-" + SESSION},
             [{"topic_id": "topic-mismatch", "session_id": OTHER_SESSION, "generation": 1,
               "status": "open", "ended_at": None}], SESSION),
            ("leader-mismatch-session-side",
             {"id": "topic-mismatch", "status": "active", "leader": "session-" + SESSION},
             [{"topic_id": "topic-mismatch", "session_id": OTHER_SESSION, "generation": 1,
               "status": "open", "ended_at": None}], OTHER_SESSION),
        ]
        for name, topic, rows, env_session in cases:
            with self.subTest(case=name):
                ws = self.make_workspace(f"bad-{name}-ws", kind="current",
                                         topic=topic, rows=rows)
                before = snapshot(ws)
                probe = mock.Mock(return_value={"ok": True, "status": "isolated-probe-passed"})
                code, data = self.run_inprocess(
                    ["--workspace", ws, "--probe"], session=env_session, probe=probe)
                self.assertEqual(code, 2, data)
                self.assertIs(data["ok"], False)
                self.assertEqual(data["code"], "role_conflict", data)
                self.assertIs(data["maintenance_entry"]["available"], False)
                self.assertEqual(data["binding"]["state"], "conflict")
                self.assertIs(data["binding"]["conflict"], True)
                self.assertTrue(data["binding"]["topic_ids"])
                self.assertIs(data["research_state"]["isolated"], False)
                self.assertIs(data["research_state"]["verified"], False)
                self.assertEqual(data["research_state"]["workspace_isolated"], "unverified")
                probe.assert_not_called()
                self.assertEqual(snapshot(ws), before)

    def test_session_prefix_and_case_are_normalized(self):
        upper = SESSION.upper()
        ws = self.make_workspace("case-ws", kind="current", topic={
            "id": "case-topic", "status": "active",
            "leader": "session-" + upper,
        }, rows=[{"topic_id": "case-topic", "session_id": upper, "generation": 1,
                  "status": "open", "ended_at": None}])
        before = snapshot(ws)
        code, data = self.run_inprocess(
            ["--workspace", ws], session="session-" + SESSION.lower())
        self.assertEqual(code, 2, data)
        self.assertEqual(data["code"], "role_conflict")
        self.assertIs(data["binding"]["conflict"], True)
        self.assertEqual(snapshot(ws), before)

    def test_clean_closed_history_is_not_a_conflict(self):
        stamp = "2026-01-01T00:00:00+00:00"
        for name, topic, rows in (
            ("completed", {"id": "done-topic", "status": "completed",
                           "leader": "session-" + SESSION},
             [{"topic_id": "done-topic", "session_id": SESSION, "generation": 1,
               "status": "closed", "ended_at": stamp}]),
            ("handed-off", {"id": "active-topic", "status": "active",
                            "leader": "session-" + OTHER_SESSION},
             [{"topic_id": "active-topic", "session_id": SESSION, "generation": 1,
               "status": "closed", "ended_at": stamp}]),
        ):
            with self.subTest(case=name):
                ws = self.make_workspace(f"history-{name}-ws", kind="current",
                                         topic=topic, rows=rows)
                before = snapshot(ws)
                code, data = self.run_inprocess(["--workspace", ws])
                self.assertEqual(code, 0, data)
                self.assertEqual(data["binding"]["state"], "clear")
                self.assertIs(data["binding"]["conflict"], False)
                self.assertIs(data["binding"]["verified"], True)
                self.assertIs(data["maintenance_entry"]["role_verified"], True)
                self.assertEqual(snapshot(ws), before)

    def test_unknown_database_keeps_diagnostics_and_probe_independent(self):
        for kind in ("missing", "corrupt"):
            with self.subTest(kind=kind):
                ws = self.make_workspace(f"probe-unknown-{kind}-ws", kind=kind)
                before = snapshot(ws)
                probe = mock.Mock(return_value={
                    "ok": True, "status": "isolated-probe-passed",
                    "host_loaded": "unverified", "model_behavior_verified": False})
                code, data = self.run_inprocess(
                    ["--workspace", ws, "--probe"], probe=probe)
                self.assertEqual(code, 0, data)
                self.assertIs(data["ok"], True)
                self.assertIs(data["maintenance_entry"]["available"], True)
                self.assertIs(data["maintenance_entry"]["diagnostic_only"], True)
                self.assertIs(data["maintenance_entry"]["role_verified"], False)
                self.assertIsNone(data["binding"]["conflict"])
                self.assertIn("source_version", data)
                self.assertIn("rule_diff", data)
                self.assertIs(data["probe"]["ok"], True)
                self.assertIs(data["probe_is_research_isolation"], False)
                self.assertIs(data["research_state"]["isolated"], False)
                self.assertEqual(data["research_state"]["workspace_isolated"], "unverified")
                probe.assert_called_once_with(None)
                self.assertEqual(snapshot(ws), before)
                self.assertFalse(any(Path(str(ws / DB_REL) + suffix).exists()
                                     for suffix in ("-wal", "-shm", "-journal")))

    # -- 归属/独立性 ---------------------------------------------------------

    def test_cross_root_workspace_is_rejected_read_only(self):
        ws = self.make_workspace("cross-ws", kind="cross")
        before = snapshot(ws)
        code, data = self.run_inprocess(["--workspace", ws])
        self.assertEqual(code, 2, data)
        self.assertIs(data["ok"], False)
        self.assertEqual(data["code"], "framework_root_mismatch")
        self.assertIs(data["maintenance_entry"]["available"], False)
        self.assertEqual(snapshot(ws), before)

    # -- 隔离探针 ------------------------------------------------------------

    def test_probe_runs_for_legacy_database_and_does_not_isolate_research_state(self):
        ws = self.make_workspace("probe-legacy-ws", kind="old")
        before = snapshot(ws)
        mocked = mock.Mock(return_value={
            "ok": True, "status": "isolated-probe-passed", "checks": 7,
            "host_loaded": "unverified", "model_behavior_verified": False})
        os.chdir(ROOT)
        saved = os.environ.get("DSH_SESSION_ID")
        os.environ["DSH_SESSION_ID"] = SESSION
        out = io.StringIO()
        from kernel.autoresearch import install_probe, maintenance_session
        try:
            with mock.patch.object(install_probe, "run_probe", mocked):
                with contextlib.redirect_stdout(out):
                    code = maintenance_session.main(["--workspace", str(ws), "--probe"])
        finally:
            if saved is None:
                os.environ.pop("DSH_SESSION_ID", None)
            else:
                os.environ["DSH_SESSION_ID"] = saved
        data = json.loads(out.getvalue())
        self.assertEqual(code, 0, data)
        self.assertIs(data["ok"], True)
        self.assertIs(data["maintenance_entry"]["available"], True)
        self.assertEqual(data["database_preview"]["decision"], "controlled")
        self.assertEqual(data["research_state"]["status"], "legacy-preview-only")
        self.assertIs(data["research_state"]["isolated"], False)
        self.assertIs(data["probe"]["ok"], True)
        self.assertIs(data["probe_is_research_isolation"], False)
        mocked.assert_called_once_with(None)
        self.assertEqual(snapshot(ws), before, "隔离探针改写了目标工作区")

    def test_probe_failure_is_not_reported_as_success(self):
        from kernel.autoresearch import install_probe

        ws = self.make_workspace("probe-fail-ws", kind="current")
        before = snapshot(ws)

        def fail(_runtime):
            raise install_probe.ProbeError("probe_test_sdk_missing", "缺少测试 SDK 依赖")

        code, data = self.run_inprocess(["--workspace", ws, "--probe"], probe=fail)
        self.assertEqual(code, 2, data)
        self.assertIs(data["ok"], False)
        self.assertIs(data["maintenance_entry"]["available"], True)
        self.assertIs(data["probe"]["ok"], False)
        self.assertEqual(data["probe"]["code"], "probe_test_sdk_missing")
        self.assertEqual(data["code"], "probe_test_sdk_missing")
        self.assertIs(data["research_state"]["isolated"], False)
        self.assertEqual(snapshot(ws), before)


if __name__ == "__main__":
    unittest.main()
