# GENERATED-BY: maintenance policy scope tests, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-16 收紧：旧式最小 inputs 不再兼容而一律 blocked；新增白名单外 inputs 键、workspace/框架根不回绑的负例；摘要字段改 expected_backup_sha256；预览未知字段不输出。
# PURPOSE: 离线验证 database_report/maintenance_report 的 controlled 候选附工作区级维护范围摘要 ws-round-storage，且不授权、不执行、不输出命令、不写库。
# ORIGIN: kernel/autoresearch/maintenance_policy.database_report 与 storage_preview.preview_upgrade；复用 research.py install 合成旧库夹具。
# CUMULATIVE-DELTA: 本轮：旧式最小 inputs 由兼容改为 blocked 并验证零写入；负例补白名单外 inputs 键、外工作区、外框架根（均重算摘要仍拒）；摘要断言改 expected_backup_sha256 且不含 backup_sha256；伪造预览未知字段不进入报告。首版：覆盖正例范围 sha256 与声明、maintenance_report 透传、外部批准参数拒绝、预览自带批准/命令字段忽略、非法预览字段与部分/损坏旧库阻断且工作区字节不变；全部使用临时目录、合成 SQLite 夹具与本机 Python，不联网、不调用受控入口、不读写真实配置/数据库/宿主/专题。
"""维护范围摘要回归与负例测试。"""

from __future__ import annotations

import hashlib
import json
import os
import re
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
DB_REL = ".autoresearch/runtime.sqlite3"
MANIFEST_REL = ".autoresearch/layout-manifest.json"
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
EXPECTED_OBJECTS = 13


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


def scope_digest(inputs: dict) -> str:
    raw = json.dumps(inputs, ensure_ascii=False, sort_keys=True,
                     separators=(",", ":")).encode("utf8")
    return hashlib.sha256(raw).hexdigest()


def remove_sidecars(database: Path) -> None:
    for suffix in ("-wal", "-shm", "-journal"):
        sidecar = Path(str(database) + suffix)
        if sidecar.is_file() or sidecar.is_symlink():
            sidecar.unlink()


def drop_round_objects(database: Path) -> None:
    conn = sqlite3.connect(database)
    try:
        conn.execute("PRAGMA foreign_keys=OFF")
        for kind in ("trigger", "table"):
            names = [row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type=? "
                "AND lower(name) GLOB 'wr_*'", (kind,))]
            for name in names:
                quoted = '"' + name.replace('"', '""') + '"'
                conn.execute(f"DROP {kind.upper()} {quoted}")
        conn.commit()
    finally:
        conn.close()
    remove_sidecars(database)


def insert_legacy_topic(database: Path) -> None:
    conn = sqlite3.connect(database)
    try:
        conn.execute(
            "INSERT OR REPLACE INTO topics"
            "(id,title,status,created_at,updated_at,updated_by)"
            " VALUES(?,?,?,?,?,?)",
            ("legacy-topic", "独立模拟旧库专题", "active",
             "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00",
             "fixture"),
        )
        conn.commit()
    finally:
        conn.close()
    remove_sidecars(database)


class MaintenancePolicyScopeTests(unittest.TestCase):
    maxDiff = 4000

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="maint-scope-test-")
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name).resolve()
        self.home = self.base / "home"
        self.home.mkdir()

    def make_env(self):
        cleared = {
            "AUTORESEARCH_DSH_ROOT", "KAGGLE_DSH_SDK_ROOT", "DSH_SDK_ROOT",
            "DSH_HOME", "DSH_PROFILE_DIR", "DSH_PROFILE", "PYTHONPATH",
        }
        env = {
            key: value for key, value in os.environ.items()
            if key.upper() not in cleared
        }
        env["HOME"] = str(self.home)
        env["USERPROFILE"] = str(self.home)
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        return env

    def make_legacy_workspace(self, name):
        ws = self.base / name
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(ENTRY), "install",
             "--workspace", str(ws)],
            cwd=str(self.base), env=self.make_env(),
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.PIPE, timeout=240,
        )
        text = proc.stdout.decode("utf-8", errors="replace")
        data = json.loads(text)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data.get("ok"), True, data)
        database = ws / DB_REL
        drop_round_objects(database)
        insert_legacy_topic(database)
        return ws, database

    def assert_no_authorization(self, report):
        self.assertIs(report.get("authorized"), False, report)
        self.assertIs(report.get("executed"), False, report)
        if report.get("decision") == "controlled":
            self.assertIs(report.get("requires_backup"), True, report)
            self.assertIs(report.get("requires_confirmation"), False, report)
            self.assertIs(report.get("requires_controlled_execution"), True,
                          report)
        else:
            self.assertIs(report.get("requires_backup"), False, report)
            self.assertIs(report.get("requires_confirmation"), True, report)
            self.assertIs(report.get("requires_controlled_execution"), True,
                          report)

    def valid_preview(self, ws):
        inputs = {
            "workspace": str(ws.resolve()),
            "framework": str(ROOT.resolve()),
            "layout_sha256": "a" * 64,
            "database_sha256": "b" * 64,
            "program_sha256": "c" * 64,
            "operation": "initialize-missing-only/v1",
        }
        return {
            "scope_sha256": scope_digest(inputs),
            "inputs": inputs,
            "existing_objects": 0,
            "expected_objects": EXPECTED_OBJECTS,
            "preserved_tables": 54,
            "integrity": "ok",
            "rollback_verified": True,
            "scope": "database_only",
            "read_only": True,
            "documents_validated": False,
        }

    def run_policy(self, ws, **extra):
        from kernel.autoresearch import maintenance_policy
        return maintenance_policy.database_report(
            ws, blockers=["storage_missing"], storage="missing",
            database_exists=True, **extra)

    # -- 正例：精确范围摘要与只读 ---------------------------------------------

    def test_controlled_legacy_database_scope_summary_is_exact_and_readonly(self):
        from kernel.autoresearch import maintenance_policy, storage_preview

        ws, database = self.make_legacy_workspace("scope-positive")
        before = snapshot(ws)
        database_before = sha(database)
        report = self.run_policy(ws)
        self.assertEqual(report.get("decision"), "controlled", report)
        self.assert_no_authorization(report)
        preview = report.get("preview")
        scope = report.get("maintenance_scope")
        self.assertIsInstance(preview, dict, report)
        self.assertIsInstance(scope, dict, report)
        self.assertEqual(scope.get("operation"), "ws-round-storage")
        self.assertEqual(scope.get("operation_version"),
                         "initialize-missing-only/v1")
        inputs = preview["inputs"]
        self.assertEqual(scope.get("source_sha256"), inputs["program_sha256"])
        self.assertEqual(scope.get("program_sha256"), inputs["program_sha256"])
        self.assertEqual(scope.get("database_sha256"),
                         inputs["database_sha256"])
        self.assertEqual(scope.get("layout_sha256"), inputs["layout_sha256"])
        self.assertEqual(scope.get("scope_sha256"), preview["scope_sha256"])
        self.assertEqual(scope["source_sha256"],
                         sha(ROOT / "kernel/autoresearch/work_round.py"))
        self.assertEqual(scope["database_sha256"], database_before)
        self.assertEqual(scope["layout_sha256"], sha(ws / MANIFEST_REL))
        self.assertEqual(scope["scope_sha256"], scope_digest(inputs))
        for key in ("source_sha256", "database_sha256", "layout_sha256",
                    "scope_sha256"):
            self.assertRegex(scope[key], SHA_RE, key)
        self.assertEqual(scope.get("workspace"), str(ws.resolve()))
        self.assertEqual(scope.get("framework"), str(ROOT.resolve()))
        self.assertIs(scope.get("only_missing_round_objects"), True)
        self.assertEqual(scope.get("existing_round_objects"), 0)
        self.assertEqual(scope.get("expected_round_objects"),
                         EXPECTED_OBJECTS)
        self.assertIs(scope.get("preserve_existing_data"), True)
        self.assertEqual(scope.get("preserved_tables"),
                         preview["preserved_tables"])
        self.assertIs(scope.get("requires_backup"), True)
        self.assertIs(scope.get("verify_backup"), True)
        self.assertEqual(scope.get("expected_backup_sha256"),
                         scope["database_sha256"])
        self.assertNotIn("backup_sha256", scope)
        self.assertIs(scope.get("retry_on_failure"), False)
        self.assertEqual(scope.get("scope"), "workspace")
        self.assertIs(scope.get("research_scope"), False)
        self.assertIs(scope.get("requires_controlled_execution"), True)
        self.assertIs(scope.get("authorized"), False)
        self.assertIs(scope.get("executed"), False)
        for key in ("command", "commands", "argv", "execute", "approved",
                    "approval"):
            self.assertNotIn(key, scope, key)
        dumped = json.dumps(report, ensure_ascii=False)
        self.assertNotIn("--execute", dumped)
        self.assertNotIn("--workspace", dumped)
        self.assertNotIn("python", dumped)

        wrapped = maintenance_policy.maintenance_report(
            ws, blockers=["storage_missing"], storage="missing")
        self.assertEqual(wrapped.get("database"), report)
        self.assertEqual(wrapped.get("plugins", {}).get("decision"),
                         "not_configured")
        self.assertEqual(snapshot(ws), before, "维护范围报告改写工作区")
        self.assertEqual(sha(database), database_before,
                         "维护范围报告改写数据库")

        # 直接走真实预览也能得到同一范围摘要。
        with mock.patch.object(storage_preview, "preview_upgrade",
                               return_value=self.valid_preview(ws)):
            fake_report = self.run_policy(ws)
        self.assertEqual(fake_report.get("decision"), "controlled",
                         fake_report)
        self.assertEqual(
            fake_report["maintenance_scope"]["scope_sha256"],
            scope_digest(fake_report["preview"]["inputs"]))

    def test_other_decisions_omit_scope_summary(self):
        from kernel.autoresearch import maintenance_policy

        ws = self.base / "decisions-ws"
        ws.mkdir()
        cases = (
            (dict(blockers=[], storage="ready"), "current"),
            (dict(blockers=[], storage="missing", database_exists=False),
             "not_configured"),
            (dict(blockers=["framework_root_mismatch"], storage="ready"),
             "blocked"),
            (dict(blockers=["storage_sidecar"], storage="invalid"),
             "blocked"),
        )
        for kwargs, decision in cases:
            with self.subTest(decision=decision, kwargs=kwargs):
                report = maintenance_policy.database_report(ws, **kwargs)
                self.assertEqual(report.get("decision"), decision, report)
                self.assert_not_in_summary(report, decision)
                wrapped = maintenance_policy.maintenance_report(
                    ws, **{k: v for k, v in kwargs.items()})
                self.assertEqual(wrapped["database"].get("decision"),
                                 decision)
                self.assert_not_in_summary(wrapped["database"], decision)

    def assert_not_in_summary(self, report, decision):
        self.assertIs(report.get("authorized"), False, report)
        self.assertIs(report.get("executed"), False, report)
        self.assertNotIn("maintenance_scope", report)
        if decision == "controlled":
            self.assertIs(report.get("requires_backup"), True, report)
        else:
            self.assertIs(report.get("requires_backup"), False, report)

    # -- 缺失：旧式最小 inputs 一律阻断 ---------------------------------------

    def test_legacy_minimal_preview_without_full_inputs_is_blocked(self):
        from kernel.autoresearch import storage_preview

        ws = self.base / "compat-ws"
        ws.mkdir()
        legacy = {
            "scope_sha256": "a" * 64,
            "inputs": {"fixture": True},
            "existing_objects": 0,
            "expected_objects": EXPECTED_OBJECTS,
            "preserved_tables": 54,
            "integrity": "ok",
            "rollback_verified": True,
        }
        before = snapshot(ws)
        with mock.patch.object(storage_preview, "preview_upgrade",
                               return_value=legacy):
            report = self.run_policy(ws)
        self.assertEqual(report.get("decision"), "blocked", report)
        self.assert_no_authorization(report)
        self.assertNotIn("preview", report)
        self.assertNotIn("maintenance_scope", report)
        self.assertIn("试迁预览拒绝", report.get("reason") or "")
        self.assertEqual(snapshot(ws), before)

    # -- 负例：非法/不完整/部分旧库一律阻断 -----------------------------------

    def test_invalid_previews_are_blocked_without_scope_or_writes(self):
        from kernel.autoresearch import storage_preview

        ws = self.base / "invalid-ws"
        ws.mkdir()
        base = self.valid_preview(ws)

        def mutate(mutator):
            preview = json.loads(json.dumps(base))
            mutator(preview)
            return preview

        def with_digest(mutator):
            preview = mutate(mutator)
            preview["scope_sha256"] = scope_digest(preview["inputs"])
            return preview

        cases = (
            ("not_dict", None),
            ("ok_false", mutate(lambda p: p.update(ok=False))),
            ("missing_scope_sha256", mutate(lambda p: p.pop("scope_sha256"))),
            ("missing_inputs", mutate(lambda p: p.pop("inputs"))),
            ("missing_integrity", mutate(lambda p: p.pop("integrity"))),
            ("bad_scope_sha256", mutate(
                lambda p: p.update(scope_sha256="A" * 64))),
            ("short_scope_sha256", mutate(
                lambda p: p.update(scope_sha256="a" * 63))),
            ("scope_sha256_mismatch", mutate(
                lambda p: p["inputs"].update(database_sha256="d" * 64))),
            ("empty_inputs", mutate(lambda p: p.update(inputs={}))),
            ("inputs_not_dict", mutate(lambda p: p.update(inputs=[]))),
            ("partial_inputs", mutate(
                lambda p: p["inputs"].pop("program_sha256"))),
            ("extra_inputs_key", with_digest(
                lambda p: p["inputs"].update(extra=True))),
            ("foreign_workspace", with_digest(
                lambda p: p["inputs"].update(
                    workspace=str(self.base / "other-ws")))),
            ("foreign_framework", with_digest(
                lambda p: p["inputs"].update(
                    framework=str(self.base / "another-framework")))),
            ("bad_operation", mutate(
                lambda p: p["inputs"].update(operation="other"))),
            ("bad_program_sha", mutate(
                lambda p: p["inputs"].update(program_sha256="x" * 64))),
            ("bad_database_sha", mutate(
                lambda p: p["inputs"].update(database_sha256="a" * 63))),
            ("bad_layout_sha", mutate(
                lambda p: p["inputs"].update(layout_sha256=None))),
            ("empty_workspace", mutate(
                lambda p: p["inputs"].update(workspace=""))),
            ("integrity_not_ok", mutate(
                lambda p: p.update(integrity="bad"))),
            ("rollback_false", mutate(
                lambda p: p.update(rollback_verified=False))),
            ("rollback_one", mutate(
                lambda p: p.update(rollback_verified=1))),
            ("existing_objects_partial", mutate(
                lambda p: p.update(existing_objects=1))),
            ("existing_objects_bool", mutate(
                lambda p: p.update(existing_objects=False))),
            ("expected_objects_wrong", mutate(
                lambda p: p.update(expected_objects=12))),
            ("expected_objects_zero", mutate(
                lambda p: p.update(expected_objects=0))),
            ("expected_objects_bool", mutate(
                lambda p: p.update(expected_objects=True))),
            ("preserved_tables_zero", mutate(
                lambda p: p.update(preserved_tables=0))),
            ("preserved_tables_bool", mutate(
                lambda p: p.update(preserved_tables=True))),
            ("scope_not_database_only", mutate(
                lambda p: p.update(scope="full"))),
            ("read_only_false", mutate(lambda p: p.update(read_only=False))),
            ("documents_validated_true", mutate(
                lambda p: p.update(documents_validated=True))),
        )
        for name, preview in cases:
            with self.subTest(case=name):
                before = snapshot(ws)
                with mock.patch.object(storage_preview, "preview_upgrade",
                                       return_value=preview):
                    report = self.run_policy(ws)
                self.assertEqual(report.get("decision"), "blocked",
                                 (name, report))
                self.assert_no_authorization(report)
                self.assertNotIn("maintenance_scope", report, name)
                self.assertNotIn("preview", report, name)
                self.assertIn("试迁预览拒绝", report.get("reason") or "",
                              name)
                self.assertEqual(snapshot(ws), before, name)

        for exc in (ValueError("合成拒绝"), ImportError("合成缺模块"),
                    OSError("合成读取失败")):
            with self.subTest(case=type(exc).__name__):
                with mock.patch.object(storage_preview, "preview_upgrade",
                                       side_effect=exc):
                    report = self.run_policy(ws)
                self.assertEqual(report.get("decision"), "blocked", report)
                self.assert_no_authorization(report)
                self.assertNotIn("maintenance_scope", report)
                self.assertIn(type(exc).__name__, report.get("reason") or "")

    def test_partial_and_corrupt_legacy_databases_are_blocked_readonly(self):
        for name in ("partial-round", "corrupt"):
            with self.subTest(database=name):
                ws, database = self.make_legacy_workspace(name + "-ws")
                if name == "partial-round":
                    from kernel.autoresearch.work_round import _DDL
                    ack_ddl = next(s for s in _DDL if "wr_acks(" in s)
                    conn = sqlite3.connect(database)
                    try:
                        conn.execute(ack_ddl)
                        conn.commit()
                    finally:
                        conn.close()
                    remove_sidecars(database)
                else:
                    database.write_bytes(b"not a sqlite database")
                    remove_sidecars(database)
                before = snapshot(ws)
                database_before = sha(database)
                report = self.run_policy(ws)
                self.assertEqual(report.get("decision"), "blocked", report)
                self.assert_no_authorization(report)
                self.assertNotIn("maintenance_scope", report)
                self.assertNotIn("preview", report)
                self.assertEqual(snapshot(ws), before, name + "：工作区被改写")
                self.assertEqual(sha(database), database_before,
                                 name + "：数据库被改写")
                self.assertFalse(any(
                    Path(str(database) + suffix).exists()
                    or Path(str(database) + suffix).is_symlink()
                    for suffix in ("-wal", "-shm", "-journal")))

    # -- 负例：外部批准、自批与命令字段不被接受 -------------------------------

    def test_external_approval_arguments_and_forged_preview_fields_ignored(self):
        from kernel.autoresearch import maintenance_policy, storage_preview

        ws = self.base / "forged-ws"
        ws.mkdir()
        for kwargs in (
            {"authorized": True},
            {"approved": True},
            {"approval": True},
            {"execute": True},
            {"apply": True},
            {"maintenance_scope": {"authorized": True}},
        ):
            with self.subTest(argument=next(iter(kwargs))):
                with self.assertRaises(TypeError):
                    self.run_policy(ws, **kwargs)
                with self.assertRaises(TypeError):
                    maintenance_policy.maintenance_report(
                        ws, blockers=["storage_missing"], storage="missing",
                        **kwargs)

        forged = self.valid_preview(ws)
        forged.update({
            "authorized": True,
            "executed": True,
            "approved": True,
            "approval": True,
            "command": "python ws-round-storage.py --execute",
            "argv": ["--execute"],
            "maintenance_scope": {
                "operation": "ws-round-storage",
                "authorized": True,
                "executed": True,
                "approved": True,
            },
            "scope_summary": {"authorized": True},
            "unknown_field": "未授权字段",
        })
        before = snapshot(ws)
        with mock.patch.object(storage_preview, "preview_upgrade",
                               return_value=forged):
            report = self.run_policy(ws)
        self.assertEqual(report.get("decision"), "controlled", report)
        self.assert_no_authorization(report)
        scope = report.get("maintenance_scope")
        self.assertIsInstance(scope, dict, report)
        self.assertIs(scope.get("authorized"), False)
        self.assertIs(scope.get("executed"), False)
        for key in ("approved", "approval", "command", "argv",
                    "maintenance_scope", "scope_summary"):
            self.assertNotIn(key, scope, key)
        for key in ("authorized", "executed", "approved", "approval",
                    "command", "argv", "maintenance_scope", "scope_summary",
                    "unknown_field"):
            self.assertNotIn(key, report.get("preview", {}), key)
        self.assertEqual(snapshot(ws), before)
        self.assertNotIn("--execute", json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    unittest.main(verbosity=2)
