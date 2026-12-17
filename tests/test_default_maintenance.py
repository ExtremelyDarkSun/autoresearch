# GENERATED-BY: default maintenance controlled-database tests, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-17 使用合成会话。此前：2026-12-16 策略 controlled 子测试的 mock 预览改用完整六键 inputs 与真实 sha，不再用 fixture:true 最小预览；补历史 temp/archive 失效清单下内存试迁受控但完整 validate_layout 失败、非历史重复与第三方未知路径仍阻断子测试。
# PURPOSE: 用隔离临时工作区黑盒验证 install、install --check、update --apply 遇已有旧库时只读返回受控数据库预览（decision=controlled、requires_backup:true、requires_confirmation:false、requires_controlled_execution:true、authorized:false、executed:false、数据库无写入、个人开关字节保留），并覆盖部分库、缺库、跨根、插件非内置与异常路径；同时覆盖历史 temp/archive 失效清单下内存试迁受控但完整 validate_layout 失败、旧库与临时件零改写，非历史目录重复任一现行清单及未知第三方路径仍阻断。
# ORIGIN: 基于 tests/test_installation.py 的本地合成旧库夹具（topics 旧 schema 覆盖 runtime.sqlite3）与既有 install/maintenance CLI。
# CUMULATIVE-DELTA: 测试身份显式构造。此前：首版；复核补 54 表正常库与 scope_sha256 核对、真实部分结构、sidecar、试迁中断/数据变动无落盘负例；本轮按决策区分 requires_confirmation/requires_backup/requires_controlled_execution，验证 blocked 不放行、current/not_configured 不要求备份、有阻断或跨根不报 current、非内置插件拒绝、已有个人开关字节保留及预览异常路径；后补 database_only/read_only 范围下历史断链仍可内存试迁但完整 layout-check 失败、无效路由拒绝且零改写子测试；再补历史 temp/archive 下失效 context_routes.json/reading_required.json 仍可内存试迁返回 controlled 但完整 validate_layout 失败且旧库与临时件零改写、非历史目录重复任一现行清单仍阻断、未知第三方路径不能排除的子测试；全部使用临时目录、合成 SQLite 夹具与本机 Python，不联网、不调用受控入口、不读写真实配置/数据库/宿主/专题、不启动宿主。

"""默认维护的受控数据库预览黑盒测试。

只通过 ``research.py`` 子进程观察 install / --check / update --apply 的 JSON
与工作区文件字节；旧库夹具来自 ``tests/test_installation.py``。

契约：已有旧库（工作轮对象为 0、专题旧结构完整）只读返回
``maintenance.database.decision == "controlled"``、``authorized is False``、
``executed is False``，并在 ``database.preview`` 中给出 ``scope_sha256``、
``inputs``、``existing_objects``、``expected_objects``、``preserved_tables``、
``integrity``、``rollback_verified``。操作不得改写数据库或工作区，个人插件开关
字节必须保留。部分库拒绝漂移升级；缺库时不得重建数据库；跨根时必须拒绝且零写入。
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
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
SWITCHES_REL = ".autoresearch/plugin-switches.json"
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
EXPECTED_OBJECTS = 13

# 有效的 plugin-switches.json（schema 与布尔值符合 workspace-host 校验；保留个人覆盖值）。
SWITCHES_TEXT = (
    "{\n"
    '  "schema": "workspace-plugin-switches/v1",\n'
    '  "frozenDefaults": {\n'
    '    "communication": true,\n'
    '    "goal-observer": true,\n'
    '    "self-repair": false,\n'
    '    "question-handoff": false,\n'
    '    "plan-author": false,\n'
    '    "status-review": false,\n'
    '    "kaggle-context": true,\n'
    '    "kaggle-tool-view": false\n'
    "  },\n"
    '  "workspace": {\n'
    '    "status-review": true,\n'
    '    "kaggle-context": false,\n'
    '    "plan-author": false\n'
    "  }\n"
    "}\n"
)


def sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def snapshot(root: Path) -> dict:
    """记录目录下全部目录与文件字节摘要（不比较 mtime）。"""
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


def round_object_count(database: Path) -> int:
    """按工作轮对象的同一口径统计 wr_* 对象（表、索引、触发器）。"""
    uri = Path(database).resolve().as_uri() + "?mode=ro&immutable=1"
    conn = sqlite3.connect(uri, uri=True)
    try:
        conn.execute("PRAGMA query_only=ON")
        return conn.execute(
            "SELECT count(*) FROM sqlite_master "
            "WHERE lower(name) GLOB 'wr_*' OR lower(tbl_name) GLOB 'wr_*'"
        ).fetchone()[0]
    finally:
        conn.close()


def table_names(database: Path) -> list:
    uri = Path(database).resolve().as_uri() + "?mode=ro&immutable=1"
    conn = sqlite3.connect(uri, uri=True)
    try:
        conn.execute("PRAGMA query_only=ON")
        conn.execute("PRAGMA trusted_schema=OFF")
        return [row[0] for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
    finally:
        conn.close()


def remove_sidecars(database: Path) -> None:
    for suffix in ("-wal", "-shm", "-journal"):
        sidecar = Path(str(database) + suffix)
        if sidecar.is_file() or sidecar.is_symlink():
            sidecar.unlink()


def scope_digest(inputs: dict) -> str:
    raw = json.dumps(inputs, ensure_ascii=False, sort_keys=True,
                     separators=(",", ":")).encode("utf8")
    return hashlib.sha256(raw).hexdigest()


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
             "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00", "fixture"),
        )
        conn.commit()
    finally:
        conn.close()
    remove_sidecars(database)


class DefaultMaintenanceTests(unittest.TestCase):
    maxDiff = 4000

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="default-maint-test-")
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name).resolve()
        self.home = self.base / "home"
        self.home.mkdir()

    # -- 夹具与子进程 -------------------------------------------------------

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

    def run_json(self, *args, entry=ENTRY):
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(entry), *map(str, args)],
            cwd=str(self.base), env=self.make_env(), stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=240,
        )
        text = proc.stdout.decode("utf-8", errors="replace")
        error = proc.stderr.decode("utf-8", errors="replace")
        try:
            data = json.loads(text)
        except ValueError:
            self.fail(
                f"CLI 必须输出统一 JSON（exit={proc.returncode}）: "
                f"stdout={text!r}; stderr={error!r}")
        self.assertIsInstance(data, dict)
        return proc, data

    def make_workspace(self, name):
        ws = self.base / name
        proc, data = self.run_json("install", "--workspace", ws)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data.get("ok"), True, data)
        self.assertTrue((ws / DB_REL).is_file())
        return ws

    def install_legacy_database(self, ws, *, partial=False):
        """按 test_installation.py 的旧库夹具覆盖工作区数据库，并写入个人开关。"""
        from kernel.autoresearch.runtime.topics import _SCHEMA as TOPIC_SCHEMA

        legacy = self.base / f"legacy-{ws.name}.sqlite3"
        conn = sqlite3.connect(legacy)
        try:
            for statement in TOPIC_SCHEMA:
                conn.execute(statement)
            conn.execute(
                "INSERT INTO topics(id,title,status,created_at,updated_at,updated_by)"
                " VALUES(?,?,?,?,?,?)",
                ("legacy-topic", "独立模拟旧库专题", "active",
                 "2026-01-01T00:00:00+00:00", "2026-01-01T00:00:00+00:00", "fixture"),
            )
            if partial:
                from kernel.autoresearch.work_round import _DDL as ROUND_DDL
                ack_ddl = next(s for s in ROUND_DDL if "wr_acks(" in s)
                conn.execute(ack_ddl)
            conn.commit()
        finally:
            conn.close()

        state = ws / ".autoresearch"
        for sidecar in list(state.glob("runtime.sqlite3*")):
            if sidecar.is_file() or sidecar.is_symlink():
                sidecar.unlink()
        database = ws / DB_REL
        database.write_bytes(legacy.read_bytes())
        switches = ws / SWITCHES_REL
        switches.write_bytes(SWITCHES_TEXT.encode("utf-8"))
        return switches

    def make_normal_legacy_workspace(self, name):
        """保留正常库全部 54 张非工作轮表，只去掉工作轮对象并写入个人开关。"""
        ws = self.make_workspace(name)
        database = ws / DB_REL
        drop_round_objects(database)
        insert_legacy_topic(database)
        switches = ws / SWITCHES_REL
        switches.write_bytes(SWITCHES_TEXT.encode("utf-8"))
        return ws, database

    def expected_preview_inputs(self, ws):
        database = ws / DB_REL
        return {
            "workspace": str(ws),
            "framework": str(ROOT.resolve()),
            "layout_sha256": sha(ws / MANIFEST_REL),
            "database_sha256": sha(database),
            "program_sha256": sha(ROOT / "kernel/autoresearch/work_round.py"),
            "operation": "initialize-missing-only/v1",
        }

    # -- 断言 ---------------------------------------------------------------

    def assert_decision_contract(self, report, decision):
        """决策字段必须有实际差异，且不得声称已授权或已执行。"""
        self.assertIsInstance(report, dict, report)
        self.assertEqual(report.get("decision"), decision, report)
        self.assertIs(report.get("authorized"), False, report)
        self.assertIs(report.get("executed"), False, report)
        if decision == "controlled":
            self.assertIs(report.get("requires_backup"), True, report)
            self.assertIs(report.get("requires_confirmation"), False, report)
            self.assertIs(report.get("requires_controlled_execution"), True, report)
        elif decision == "blocked":
            self.assertIs(report.get("requires_backup"), False, report)
            self.assertIs(report.get("requires_confirmation"), True, report)
            self.assertIs(report.get("requires_controlled_execution"), True, report)
        else:
            self.assertIs(report.get("requires_backup"), False, report)
            self.assertIs(report.get("requires_confirmation"), False, report)
            self.assertIs(report.get("requires_controlled_execution"), False, report)

    def assert_controlled_preview(self, payload, *, existing_objects):
        maintenance = payload.get("maintenance")
        self.assertIsInstance(maintenance, dict, f"缺少 maintenance 对象: {payload}")
        database = maintenance.get("database")
        self.assertIsInstance(database, dict, f"缺少 maintenance.database: {payload}")
        self.assert_decision_contract(database, "controlled")

        for key in ("authorized", "executed"):
            if key in database:
                value = database[key]
            elif key in payload:
                value = payload[key]
            else:
                self.fail(f"缺少 {key}（maintenance.database 或顶层）: {payload}")
            self.assertIs(value, False, f"{key} 必须为 false: {payload}")

        preview = database.get("preview")
        if not isinstance(preview, dict):
            top_database = payload.get("database")
            if isinstance(top_database, dict):
                if isinstance(top_database.get("preview"), dict):
                    preview = top_database["preview"]
                elif "scope_sha256" in top_database:
                    preview = top_database
        self.assertIsInstance(preview, dict, f"缺少 database.preview: {payload}")
        for key in ("scope_sha256", "inputs", "existing_objects", "expected_objects",
                    "preserved_tables", "integrity", "rollback_verified"):
            self.assertIn(key, preview, f"database.preview 缺字段 {key}: {preview}")

        self.assertIsInstance(preview["scope_sha256"], str, preview)
        self.assertRegex(preview["scope_sha256"], SHA256_RE)
        self.assertTrue(preview["inputs"], f"preview.inputs 不得为空: {preview}")
        self.assertEqual(preview["existing_objects"], existing_objects, preview)
        self.assertEqual(preview["expected_objects"], EXPECTED_OBJECTS, preview)
        self.assertIsInstance(preview["preserved_tables"], int, preview)
        self.assertNotIsInstance(preview["preserved_tables"], bool, preview)
        self.assertGreaterEqual(preview["preserved_tables"], 1, preview)
        self.assertEqual(preview["integrity"], "ok", preview)
        self.assertIs(preview["rollback_verified"], True, preview)

    def assert_no_authorization(self, payload):
        """对未规定预览契约的阻断场景，至少不得声称已授权或已执行。"""
        database = (payload.get("maintenance") or {}).get("database")
        for target in (database, payload):
            if not isinstance(target, dict):
                continue
            for key in ("authorized", "executed"):
                if key in target:
                    self.assertIs(target[key], False, f"{key} 不得为真: {payload}")
        if isinstance(database, dict) and isinstance(database.get("decision"), str):
            self.assert_decision_contract(database, database["decision"])

    def iter_operations(self, ws):
        return (
            ("install --check", ("install", "--check", "--workspace", ws), "install"),
            ("install", ("install", "--workspace", ws), "install"),
            ("update --apply", ("update", "--workspace", ws, "--apply"), "update"),
        )

    def assert_blocked(self, proc, data, *, kind, label):
        message = f"{label} 必须阻断: rc={proc.returncode}, payload={data}"
        self.assertNotEqual(proc.returncode, 0, message)
        self.assertIs(data.get("ok"), False, message)
        if kind == "install":
            self.assertIs(data.get("initialized_workspace"), False, message)
        else:
            self.assertIs(data.get("applied"), False, message)

    # -- 旧库：受控只读预览与零改写 ----------------------------------------

    def test_existing_legacy_database_is_controlled_readonly_and_preserves_switches(self):
        ws = self.make_workspace("legacy-ws")
        switches = self.install_legacy_database(ws, partial=False)
        database = ws / DB_REL
        self.assertEqual(round_object_count(database), 0)
        before = snapshot(ws)
        database_before = sha(database)
        switches_before = switches.read_bytes()

        for label, args, kind in self.iter_operations(ws):
            with self.subTest(operation=label):
                proc, data = self.run_json(*args)
                self.assert_blocked(proc, data, kind=kind, label=label)
                if kind == "install":
                    self.assertIs(data.get("database_exists"), True, data)
                self.assert_controlled_preview(data, existing_objects=0)
                self.assertEqual(snapshot(ws), before, label + "：工作区发生改写")
                self.assertEqual(sha(database), database_before, label + "：数据库字节变化")
                self.assertEqual(switches.read_bytes(), switches_before,
                                 label + "：个人插件开关字节变化")

        workspace_switches = json.loads(switches.read_text(encoding="utf-8"))["workspace"]
        self.assertEqual(workspace_switches, {
            "status-review": True,
            "kaggle-context": False,
            "plan-author": False,
        })

        # -- 同一测试方法内补决策矩阵、插件与异常路径子测试（不增加发现数） ----

        from kernel.autoresearch import maintenance_policy, storage_preview
        from tools.kaggle_host import COMPONENTS

        expected_inputs = self.expected_preview_inputs(ws)
        valid_preview = {
            "scope_sha256": scope_digest(expected_inputs),
            "inputs": expected_inputs,
            "existing_objects": 0,
            "expected_objects": EXPECTED_OBJECTS,
            "preserved_tables": 54,
            "integrity": "ok",
            "rollback_verified": True,
        }
        decision_cases = (
            ("current", dict(blockers=[], storage="ready"), "current"),
            ("not_configured",
             dict(blockers=[], storage="missing", database_exists=False),
             "not_configured"),
            ("blocked_with_framework_blocker",
             dict(blockers=["framework_root_mismatch"], storage="ready"),
             "blocked"),
            ("blocked_with_storage_blocker",
             dict(blockers=["storage_sidecar"], storage="invalid"),
             "blocked"),
        )
        for name, kwargs, expected in decision_cases:
            with self.subTest(policy_case=name):
                report = maintenance_policy.database_report(ws, **kwargs)
                self.assert_decision_contract(report, expected)
                if expected == "blocked":
                    self.assertNotEqual(report.get("decision"), "current")
        with self.subTest(policy_case="controlled"):
            with mock.patch.object(storage_preview, "preview_upgrade",
                                   return_value=valid_preview):
                report = maintenance_policy.database_report(
                    ws, blockers=["storage_missing"], storage="missing",
                    database_exists=True)
            self.assert_decision_contract(report, "controlled")
            self.assertEqual(report.get("preview"), valid_preview)
        for exc in (ValueError("合成拒绝"), ImportError("合成缺模块"),
                    OSError("合成读取失败")):
            with self.subTest(policy_case="preview_exception",
                              exc=type(exc).__name__):
                with mock.patch.object(storage_preview, "preview_upgrade",
                                       side_effect=exc):
                    report = maintenance_policy.database_report(
                        ws, blockers=["storage_missing"], storage="missing",
                        database_exists=True)
                self.assert_decision_contract(report, "blocked")
                self.assertIn(type(exc).__name__, report.get("reason") or "")
                self.assertNotIn("preview", report)
        self.assertEqual(switches.read_bytes(), switches_before,
                         "策略决策核对不得改写个人插件开关")

        builtin = list(COMPONENTS)
        with self.subTest(plugin_case="builtin_controlled"):
            plugin = maintenance_policy.plugins_controlled({
                "components": ["plan-author", "work-round"],
                "plugin_ids": ["workspace-host"],
                "fragment": "fixture-fragment.yml",
                "fragment_sha256": "b" * 64,
            })
            self.assert_decision_contract(plugin, "controlled")
            self.assertEqual(plugin.get("plugin_ids"), ["workspace-host"])
            for candidate in plugin.get("candidates", []):
                self.assertIs(candidate.get("authorized"), False)
                self.assertIs(candidate.get("executed"), False)
        rejected_plugins = (
            ("non_builtin_component",
             {"components": ["plan-author", "third-party-plugin"],
              "plugin_ids": ["workspace-host"]}),
            ("global_plugin_id",
             {"components": builtin, "plugin_ids": ["global-plugin"]}),
            ("third_party_plugin_id",
             {"components": builtin,
              "plugin_ids": ["workspace-host", "third-party"]}),
            ("missing_plugin_id", {"components": builtin}),
            ("duplicate_component",
             {"components": ["plan-author", "plan-author"],
              "plugin_ids": ["workspace-host"]}),
            ("empty_components",
             {"components": [], "plugin_ids": ["workspace-host"]}),
            ("global_scope",
             {"components": builtin, "plugin_ids": ["workspace-host"],
              "scope": "global"}),
            ("not_object", None),
        )
        for name, verified in rejected_plugins:
            with self.subTest(plugin_case=name):
                with self.assertRaises(ValueError):
                    maintenance_policy.plugins_controlled(verified)
        with self.subTest(plugin_case="blocked"):
            self.assert_decision_contract(
                maintenance_policy.plugins_blocked("合成拒绝"), "blocked")
        with self.subTest(plugin_case="not_configured"):
            self.assert_decision_contract(
                maintenance_policy.plugins_not_configured(), "not_configured")

        from uuid import UUID
        session = f"session-{UUID(int=1)}"

        def fragment_text(names=builtin, plugin_id="workspace-host"):
            return (
                "- insert:\n"
                f"    - id: {plugin_id}\n"
                "      config:\n"
                "        components:\n"
                + "".join(f"          - '{name}'\n" for name in names)
            )

        policy_out = self.base / "policy-fragment"
        policy_out.mkdir()
        policy_fragment = policy_out / "fragment.yml"
        policy_fragment.write_text(fragment_text(), encoding="utf-8")
        policy_info = {
            "fragment": str(policy_fragment),
            "fragment_sha256": sha(policy_fragment),
            "components": builtin,
            "project_root": str(ws),
            "framework_root": str(ROOT),
            "session": session,
            "plugin_controls": True,
        }
        with self.subTest(verify_case="valid_builtin"):
            verified = maintenance_policy.verify_fragment(
                policy_out, policy_info, workspace=ws, session=session)
            self.assertEqual(verified.get("components"), builtin)
            self.assertEqual(verified.get("plugin_ids"), ["workspace-host"])
        verify_cases = (
            ("non_builtin_component",
             fragment_text(["plan-author", "third-party-plugin"]), {}),
            ("third_party_plugin_id",
             fragment_text(plugin_id="third-party"), {}),
            ("cross_root", fragment_text(),
             {"framework_root": str(self.base / "another-framework")}),
            ("wrong_workspace", fragment_text(),
             {"project_root": str(self.base / "another-workspace")}),
            ("wrong_session", fragment_text(),
             {"session": f"session-{UUID(int=2)}"}),
            ("plugin_controls_off", fragment_text(),
             {"plugin_controls": False}),
            ("bad_components_report", fragment_text(),
             {"components": ["plan-author"]}),
            ("sha_mismatch", fragment_text(),
             {"fragment_sha256": "0" * 64}),
        )
        for name, text, overrides in verify_cases:
            with self.subTest(verify_case=name):
                case_out = self.base / ("policy-fragment-" + name)
                case_out.mkdir()
                case_fragment = case_out / "fragment.yml"
                case_fragment.write_text(text, encoding="utf-8")
                info = {
                    **policy_info,
                    "fragment": str(case_fragment),
                    "fragment_sha256": sha(case_fragment),
                    **overrides,
                }
                with self.assertRaises(ValueError):
                    maintenance_policy.verify_fragment(
                        case_out, info, workspace=ws, session=session)
        with self.subTest(verify_case="missing_fragment"):
            missing_out = self.base / "policy-fragment-missing"
            missing_out.mkdir()
            with self.assertRaises(ValueError):
                maintenance_policy.verify_fragment(
                    missing_out,
                    {**policy_info,
                     "fragment": str(missing_out / "fragment.yml")},
                    workspace=ws, session=session)
        with self.subTest(verify_case="not_object"):
            with self.assertRaises(ValueError):
                maintenance_policy.verify_fragment(
                    policy_out, None, workspace=ws, session=session)

    # -- 部分库：拒绝漂移升级，不授权、不执行、不改写 --------------------------

    def test_partial_database_is_refused_without_authorization_or_rewrite(self):
        ws = self.make_workspace("partial-ws")
        switches = self.install_legacy_database(ws, partial=True)
        database = ws / DB_REL
        existing = round_object_count(database)
        self.assertGreater(existing, 0)
        self.assertLess(existing, EXPECTED_OBJECTS)
        before = snapshot(ws)
        database_before = sha(database)
        switches_before = switches.read_bytes()

        for label, args, kind in self.iter_operations(ws):
            with self.subTest(operation=label):
                proc, data = self.run_json(*args)
                self.assert_blocked(proc, data, kind=kind, label=label)
                if kind == "install":
                    self.assertIs(data.get("database_exists"), True, data)
                self.assert_no_authorization(data)
                report = (data.get("maintenance") or {}).get("database") or {}
                self.assertNotEqual(report.get("decision"), "controlled",
                                    label + "：部分库被误判为受控")
                self.assertEqual(snapshot(ws), before, label + "：工作区发生改写")
                self.assertEqual(sha(database), database_before, label + "：数据库字节变化")
                self.assertEqual(switches.read_bytes(), switches_before,
                                 label + "：个人插件开关字节变化")

    # -- 缺库：拒绝重建，不创建数据库 ----------------------------------------

    def test_missing_database_is_blocked_without_creating_or_rewriting(self):
        ws = self.make_workspace("no-db-ws")
        state = ws / ".autoresearch"
        for sidecar in list(state.glob("runtime.sqlite3*")):
            if sidecar.is_file() or sidecar.is_symlink():
                sidecar.unlink()
        switches = ws / SWITCHES_REL
        switches.write_bytes(SWITCHES_TEXT.encode("utf-8"))
        before = snapshot(ws)
        switches_before = switches.read_bytes()
        self.assertFalse((ws / DB_REL).exists())

        for label, args, kind in self.iter_operations(ws):
            with self.subTest(operation=label):
                proc, data = self.run_json(*args)
                self.assert_blocked(proc, data, kind=kind, label=label)
                if kind == "install":
                    self.assertIs(data.get("database_exists"), False, data)
                self.assert_no_authorization(data)
                self.assertFalse((ws / DB_REL).exists(), label + "：缺库时不得重建数据库")
                self.assertEqual(snapshot(ws), before, label + "：工作区发生改写")
                self.assertEqual(switches.read_bytes(), switches_before,
                                 label + "：个人插件开关字节变化")

    # -- 跨根：拒绝且零改写 --------------------------------------------------

    def test_cross_root_manifest_is_rejected_without_any_rewrite(self):
        ws = self.make_workspace("cross-ws")
        switches = self.install_legacy_database(ws, partial=False)
        manifest = ws / MANIFEST_REL
        doc = json.loads(manifest.read_text(encoding="utf-8"))
        doc["framework_root"] = str(self.base / "another-framework")
        manifest.write_text(
            json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        database = ws / DB_REL
        before = snapshot(ws)
        database_before = sha(database)
        switches_before = switches.read_bytes()

        for label, args, kind in self.iter_operations(ws):
            with self.subTest(operation=label):
                proc, data = self.run_json(*args)
                self.assert_blocked(proc, data, kind=kind, label=label)
                blockers = [str(code) for code in (data.get("blocker_codes") or [])]
                self.assertTrue(
                    any("framework_root" in code for code in blockers),
                    f"{label} 未给出跨根阻断: {data}")
                self.assert_no_authorization(data)
                self.assertEqual(snapshot(ws), before, label + "：跨根拒绝时发生改写")
                self.assertEqual(sha(database), database_before,
                                 label + "：跨根拒绝时数据库字节变化")
                self.assertEqual(switches.read_bytes(), switches_before,
                                 label + "：跨根拒绝时个人插件开关字节变化")

        from kernel.autoresearch import maintenance, storage_preview
        fake = {"blockers": ["storage_missing"], "storage": "missing"}
        with mock.patch.object(maintenance, "inspect_workspace", lambda _ws: fake):
            with self.assertRaises(ValueError):
                storage_preview.preview_upgrade(ws)
        self.assertEqual(snapshot(ws), before, "跨根清单被预览误放行")
        self.assertEqual(sha(database), database_before, "跨根清单预览改写数据库")

    # -- 正常 54 表旧库：scope 摘要精确、原库不变 ------------------------------

    def test_normal_54_table_legacy_database_preview_matches_scope_and_is_readonly(self):
        from kernel.autoresearch import maintenance, storage_preview

        ws, database = self.make_normal_legacy_workspace("normal-54-ws")
        manifest_doc = json.loads((ws / MANIFEST_REL).read_text(encoding="utf-8"))
        self.assertTrue(maintenance._same_path(manifest_doc["framework_root"], ROOT))
        self.assertEqual(Path(manifest_doc["framework_root"]).resolve(), ROOT.resolve())
        self.assertEqual(Path(maintenance.ROOT).resolve(), ROOT.resolve())
        names = table_names(database)
        preserved = [name for name in names
                     if not name.lower().startswith(("wr_", "sqlite_"))]
        self.assertEqual(len(preserved), 54)
        self.assertEqual(round_object_count(database), 0)

        before = snapshot(ws)
        database_before = sha(database)
        expected_inputs = self.expected_preview_inputs(ws)
        result = storage_preview.preview_upgrade(ws)
        self.assertEqual(result["inputs"], expected_inputs)
        self.assertEqual(result["scope_sha256"], scope_digest(expected_inputs))
        self.assertEqual(result["existing_objects"], 0)
        self.assertEqual(result["expected_objects"], EXPECTED_OBJECTS)
        self.assertEqual(result["preserved_tables"], 54)
        self.assertEqual(result["integrity"], "ok")
        self.assertIs(result["rollback_verified"], True)
        self.assertEqual(snapshot(ws), before, "正常库预览发生改写")
        self.assertEqual(sha(database), database_before, "正常库预览改写数据库字节")
        self.assertFalse(any(Path(str(database) + suffix).exists()
                             for suffix in ("-wal", "-shm", "-journal")))

        for label, args, kind in self.iter_operations(ws):
            with self.subTest(operation=label):
                proc, data = self.run_json(*args)
                self.assert_blocked(proc, data, kind=kind, label=label)
                self.assert_controlled_preview(data, existing_objects=0)
                preview = data["maintenance"]["database"]["preview"]
                self.assertEqual(preview["scope_sha256"], result["scope_sha256"])
                self.assertEqual(preview["inputs"], expected_inputs)
                self.assertEqual(preview["preserved_tables"], 54)
                self.assertEqual(snapshot(ws), before, label + "：正常库发生改写")
                self.assertEqual(sha(database), database_before,
                                 label + "：正常库数据库字节变化")

        # -- 仅内存数据库试迁：历史断链可预览，结构/路由故障仍阻断 ---------------
        from kernel.autoresearch import project_layout

        with self.subTest(preview_case="historical_broken_document_link"):
            link_ws, link_db = self.make_normal_legacy_workspace("history-link-ws")
            history = link_ws / "docs" / "历史" / "OLD.md"
            history.parent.mkdir(parents=True)
            history.write_text(
                "[旧记录](../missing-history.md)\n", encoding="utf-8")
            layout = project_layout.validate_layout(link_ws)
            self.assertIs(layout.get("ok"), False, layout)
            self.assertTrue(
                any("missing-history.md" in str(error)
                    for error in layout.get("errors") or []),
                layout)
            proc, checked = self.run_json("layout-check", "--workspace", link_ws)
            self.assertNotEqual(proc.returncode, 0, checked)
            self.assertIs(checked.get("ok"), False, checked)
            before = snapshot(link_ws)
            database_before = sha(link_db)
            result = storage_preview.preview_upgrade(link_ws)
            self.assertEqual(result.get("scope"), "database_only")
            self.assertIs(result.get("read_only"), True)
            self.assertIs(result.get("documents_validated"), False)
            self.assertEqual(result.get("existing_objects"), 0)
            self.assertEqual(result.get("expected_objects"), EXPECTED_OBJECTS)
            self.assertIs(result.get("rollback_verified"), True)
            self.assertEqual(snapshot(link_ws), before,
                             "历史断链预览发生改写")
            self.assertEqual(sha(link_db), database_before,
                             "历史断链预览改写数据库字节")

        with self.subTest(preview_case="invalid_context_route"):
            route_ws, route_db = self.make_normal_legacy_workspace("invalid-route-ws")
            routes_path = route_ws / "AutoDL实验" / "框架" / "context_routes.json"
            routes_doc = json.loads(routes_path.read_text(encoding="utf-8"))
            routes_doc["routes"][0]["entry"] = str(ROOT / "AGENTS.md")
            routes_path.write_text(
                json.dumps(routes_doc, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8")
            before = snapshot(route_ws)
            database_before = sha(route_db)
            layout = project_layout.validate_layout(route_ws)
            self.assertIs(layout.get("ok"), False, layout)
            with self.assertRaises(ValueError):
                storage_preview.preview_upgrade(route_ws)
            self.assertEqual(snapshot(route_ws), before,
                             "无效路由预览发生改写")
            self.assertEqual(sha(route_db), database_before,
                             "无效路由预览改写数据库字节")

        from kernel.autoresearch import maintenance_policy

        # -- 历史目录失效清单：内存试迁受控，完整 validate_layout 仍失败且零改写 --
        history_manifests = (
            ("context_routes.json", "{ 坏 JSON"),
            ("reading_required.json", json.dumps({
                "schema": 1,
                "path_base": "workspace",
                "entries": [{"id": "R1",
                             "path": "missing-history-reading.md"}],
            }, ensure_ascii=False, indent=2) + "\n"),
        )
        for history_dir in ("temp", "archive"):
            for manifest_name, manifest_text in history_manifests:
                with self.subTest(preview_case="historical_invalid_manifest",
                                  history_dir=history_dir,
                                  manifest=manifest_name):
                    hist_ws, hist_db = self.make_normal_legacy_workspace(
                        "history-invalid-" + history_dir + "-"
                        + manifest_name.split(".")[0])
                    artifact = hist_ws / history_dir / "nested" / manifest_name
                    artifact.parent.mkdir(parents=True)
                    artifact.write_text(manifest_text, encoding="utf-8")
                    artifact_rel = artifact.relative_to(hist_ws).as_posix()
                    before = snapshot(hist_ws)
                    database_before = sha(hist_db)
                    artifact_before = artifact.read_bytes()

                    layout = project_layout.validate_layout(hist_ws)
                    self.assertIs(layout.get("ok"), False, layout)
                    self.assertTrue(
                        any(artifact_rel in str(error)
                            for error in layout.get("errors") or []),
                        f"完整布局未报告历史失效清单 {artifact_rel}: {layout}")

                    result = storage_preview.preview_upgrade(hist_ws)
                    self.assertEqual(result.get("scope"), "database_only")
                    self.assertIs(result.get("read_only"), True)
                    self.assertIs(result.get("documents_validated"), False)
                    self.assertEqual(result.get("existing_objects"), 0)
                    self.assertEqual(result.get("expected_objects"),
                                     EXPECTED_OBJECTS)
                    self.assertIs(result.get("rollback_verified"), True)

                    report = maintenance_policy.database_report(
                        hist_ws, blockers=["storage_missing"],
                        storage="missing", database_exists=True)
                    self.assert_decision_contract(report, "controlled")
                    self.assertEqual(
                        report.get("preview", {}).get("scope_sha256"),
                        result.get("scope_sha256"))

                    self.assertEqual(snapshot(hist_ws), before,
                                     "历史失效清单预览发生改写")
                    self.assertEqual(sha(hist_db), database_before,
                                     "历史失效清单预览改写数据库字节")
                    self.assertEqual(artifact.read_bytes(), artifact_before,
                                     "历史失效清单预览改写临时件")

        # -- 非历史目录重复任一现行清单：仍阻断且零改写 -------------------------
        for manifest_name in ("context_routes.json", "reading_required.json"):
            with self.subTest(preview_case="non_history_duplicate_manifest",
                              manifest=manifest_name):
                dup_ws, dup_db = self.make_normal_legacy_workspace(
                    "duplicate-" + manifest_name.split(".")[0] + "-ws")
                duplicate = (dup_ws / "docs" / "current-copy" / manifest_name)
                duplicate.parent.mkdir(parents=True)
                if manifest_name == "context_routes.json":
                    active = (dup_ws / "AutoDL实验" / "框架"
                              / "context_routes.json")
                    duplicate.write_bytes(active.read_bytes())
                else:
                    duplicate.write_text(json.dumps({
                        "schema": 1,
                        "path_base": "workspace",
                        "entries": [{"id": "R1", "path": "AGENTS.md"}],
                    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                before = snapshot(dup_ws)
                database_before = sha(dup_db)

                with self.assertRaises(ValueError):
                    storage_preview.preview_upgrade(dup_ws)
                report = maintenance_policy.database_report(
                    dup_ws, blockers=["storage_missing"], storage="missing",
                    database_exists=True)
                self.assert_decision_contract(report, "blocked")

                self.assertEqual(snapshot(dup_ws), before,
                                 "非历史重复清单预览发生改写")
                self.assertEqual(sha(dup_db), database_before,
                                 "非历史重复清单预览改写数据库字节")

        # -- 未知第三方路径不能排除：其中的同名现行清单仍算活动清单 ---------------
        for manifest_name in ("context_routes.json", "reading_required.json"):
            with self.subTest(preview_case="unknown_third_party_not_excluded",
                              manifest=manifest_name):
                third_ws, third_db = self.make_normal_legacy_workspace(
                    "third-party-" + manifest_name.split(".")[0] + "-ws")
                if manifest_name == "context_routes.json":
                    payload = (third_ws / "AutoDL实验" / "框架"
                               / "context_routes.json").read_bytes()
                else:
                    payload = (json.dumps({
                        "schema": 1,
                        "path_base": "workspace",
                        "entries": [{"id": "R1", "path": "AGENTS.md"}],
                    }, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
                artifact = (third_ws / "third_party" / "unknown-vendor"
                            / manifest_name)
                artifact.parent.mkdir(parents=True)
                artifact.write_bytes(payload)
                before = snapshot(third_ws)
                database_before = sha(third_db)

                with self.assertRaises(ValueError):
                    storage_preview.preview_upgrade(third_ws)
                report = maintenance_policy.database_report(
                    third_ws, blockers=["storage_missing"], storage="missing",
                    database_exists=True)
                self.assert_decision_contract(report, "blocked")

                self.assertEqual(snapshot(third_ws), before,
                                 "第三方未知路径预览发生改写")
                self.assertEqual(sha(third_db), database_before,
                                 "第三方未知路径预览改写数据库字节")

    # -- 真实部分结构：拒绝且不误判、不落盘 ------------------------------------

    def test_real_partial_structures_are_refused_without_rewrite_or_misjudgment(self):
        from kernel.autoresearch import maintenance, storage_preview

        ws = self.make_workspace("real-partial-ws")
        database = ws / DB_REL
        (ws / SWITCHES_REL).write_bytes(SWITCHES_TEXT.encode("utf-8"))
        remove_sidecars(database)
        insert_legacy_topic(database)
        baseline = database.read_bytes()
        fake = {"blockers": ["storage_missing"], "storage": "missing"}

        def run_sql(*statements):
            conn = sqlite3.connect(database)
            try:
                conn.execute("PRAGMA foreign_keys=OFF")
                for statement in statements:
                    conn.execute(statement)
                conn.commit()
            finally:
                conn.close()
            remove_sidecars(database)

        def drop_round_triggers():
            conn = sqlite3.connect(database)
            try:
                names = [row[0] for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='trigger' "
                    "AND lower(name) GLOB 'wr_*'")]
                for name in names:
                    quoted = '"' + name.replace('"', '""') + '"'
                    conn.execute(f"DROP TRIGGER {quoted}")
                conn.commit()
            finally:
                conn.close()
            remove_sidecars(database)

        variants = (
            ("missing_claim_trigger",
             lambda: run_sql("DROP TRIGGER wr_rounds_one_open_line"), True),
            ("tables_without_triggers", drop_round_triggers, True),
            ("only_some_round_tables",
             lambda: run_sql("DROP TABLE wr_events", "DROP TABLE wr_acks"), True),
            ("topics_missing_live_index",
             lambda: run_sql("DROP INDEX topic_sessions_one_live"), False),
        )
        for name, mutate, round_partial in variants:
            with self.subTest(structure=name):
                remove_sidecars(database)
                database.write_bytes(baseline)
                remove_sidecars(database)
                mutate()
                existing = round_object_count(database)
                if round_partial:
                    self.assertGreater(existing, 0)
                    self.assertLess(existing, EXPECTED_OBJECTS)
                else:
                    self.assertEqual(existing, EXPECTED_OBJECTS)
                before = snapshot(ws)
                database_before = sha(database)

                proc, data = self.run_json("update", "--workspace", ws, "--apply")
                self.assert_blocked(proc, data, kind="update", label=name)
                report = (data.get("maintenance") or {}).get("database") or {}
                self.assertEqual(report.get("decision"), "blocked", data)
                self.assert_no_authorization(data)
                self.assertEqual(snapshot(ws), before, name + "：部分结构被改写")
                self.assertEqual(sha(database), database_before,
                                 name + "：部分结构数据库字节变化")
                self.assertFalse(any(Path(str(database) + suffix).exists()
                                     or Path(str(database) + suffix).is_symlink()
                                     for suffix in ("-wal", "-shm", "-journal")))

                with mock.patch.object(maintenance, "inspect_workspace",
                                       lambda _ws: fake):
                    with self.assertRaises(ValueError):
                        storage_preview.preview_upgrade(ws)
                self.assertEqual(snapshot(ws), before, name + "：部分结构预览被改写")
                self.assertEqual(sha(database), database_before,
                                 name + "：部分结构预览改写数据库")

    # -- sidecar：拒绝且不误判、不落盘 ----------------------------------------

    def test_sidecars_are_refused_without_rewrite_or_false_controlled(self):
        from kernel.autoresearch import maintenance, storage_preview

        ws, database = self.make_normal_legacy_workspace("sidecar-ws")
        fake = {"blockers": ["storage_missing"], "storage": "missing"}
        for suffix in ("-wal", "-shm", "-journal"):
            with self.subTest(sidecar=suffix):
                sidecar = Path(str(database) + suffix)
                payload = ("SQLite" + suffix + " fixture").encode("ascii")
                sidecar.write_bytes(payload)
                try:
                    before = snapshot(ws)
                    database_before = sha(database)
                    proc, data = self.run_json("update", "--workspace", ws, "--apply")
                    self.assert_blocked(proc, data, kind="update",
                                        label="sidecar " + suffix)
                    report = (data.get("maintenance") or {}).get("database") or {}
                    self.assertEqual(report.get("decision"), "blocked", data)
                    self.assert_no_authorization(data)
                    self.assertEqual(snapshot(ws), before, suffix + "：工作区发生改写")
                    self.assertEqual(sha(database), database_before,
                                     suffix + "：数据库字节变化")
                    self.assertEqual(sidecar.read_bytes(), payload)

                    with mock.patch.object(maintenance, "inspect_workspace",
                                           lambda _ws: fake):
                        with self.assertRaises(ValueError):
                            storage_preview.preview_upgrade(ws)
                    self.assertEqual(snapshot(ws), before, suffix + "：sidecar 预览发生改写")
                    self.assertEqual(sha(database), database_before,
                                     suffix + "：sidecar 预览改写数据库")
                    self.assertEqual(sidecar.read_bytes(), payload)
                finally:
                    sidecar.unlink()

    # -- 试迁中断/数据变动：失败不落盘、不误判 ----------------------------------

    def test_interrupted_trial_migration_and_preserved_data_change_write_nothing(self):
        from kernel.autoresearch import maintenance, storage_preview, work_round

        ws, database = self.make_normal_legacy_workspace("interrupted-ws")
        fake = {"blockers": ["storage_missing"], "storage": "missing"}
        original = work_round._create_round_schema
        before = snapshot(ws)
        database_before = sha(database)

        def is_reference(conn):
            return conn.execute("SELECT count(*) FROM topics").fetchone()[0] == 0

        def interrupted(conn):
            if is_reference(conn):
                return original(conn)
            conn.execute(work_round._DDL[0])
            raise RuntimeError("模拟试迁中断")

        with mock.patch.object(maintenance, "inspect_workspace", lambda _ws: fake), \
                mock.patch.object(work_round, "_create_round_schema", interrupted):
            with self.assertRaises(ValueError):
                storage_preview.preview_upgrade(ws)
        self.assert_no_failure_writes(ws, database, before, database_before)

        def mutated(conn):
            if is_reference(conn):
                return original(conn)
            original(conn)
            conn.execute("UPDATE topics SET title=? WHERE id=?",
                         ("被篡改标题", "legacy-topic"))

        with mock.patch.object(maintenance, "inspect_workspace", lambda _ws: fake), \
                mock.patch.object(work_round, "_create_round_schema", mutated):
            with self.assertRaises(ValueError) as caught:
                storage_preview.preview_upgrade(ws)
        self.assertIn("旧表数据发生变化", str(caught.exception))
        self.assert_no_failure_writes(ws, database, before, database_before)

    # -- 配额与 SQLite 设置：超限先拒、临时存储入内存、trusted_schema=OFF -------------

    def test_oversized_database_is_rejected_before_full_read(self):
        from kernel.autoresearch import maintenance, storage_preview

        ws, database = self.make_normal_legacy_workspace("oversized-ws")
        remove_sidecars(database)
        database.unlink()
        with database.open("wb") as stream:
            stream.truncate(64 * 1024 * 1024 + 1)
        stat_before = database.stat()
        fake = {"blockers": ["storage_missing"], "storage": "missing"}
        with mock.patch.object(maintenance, "inspect_workspace", lambda _ws: fake), \
                mock.patch.object(storage_preview, "_manifest_snapshot",
                                  side_effect=AssertionError("超限前读取了清单快照")):
            with self.assertRaises(ValueError) as caught:
                storage_preview.preview_upgrade(ws)
        self.assertIn("64 MiB", str(caught.exception))
        after = database.stat()
        self.assertEqual((after.st_size, after.st_mtime_ns),
                         (stat_before.st_size, stat_before.st_mtime_ns))
        self.assertFalse(any(Path(str(database) + suffix).exists()
                             or Path(str(database) + suffix).is_symlink()
                             for suffix in ("-wal", "-shm", "-journal")))

    def test_preview_sets_memory_temp_store_and_trusted_schema_off(self):
        from kernel.autoresearch import storage_preview

        ws, _database = self.make_normal_legacy_workspace("sqlite-flags-ws")
        original_connect = sqlite3.connect
        statements = []

        def traced_connect(*args, **kwargs):
            conn = original_connect(*args, **kwargs)
            conn.set_trace_callback(statements.append)
            return conn

        with mock.patch.object(storage_preview.sqlite3, "connect", traced_connect):
            result = storage_preview.preview_upgrade(ws)
        self.assertIs(result["rollback_verified"], True)
        self.assertIn("PRAGMA temp_store=MEMORY", statements)
        self.assertIn("PRAGMA trusted_schema=OFF", statements)

    def assert_no_failure_writes(self, ws, database, before, database_before):
        self.assertEqual(snapshot(ws), before, "试迁失败后工作区发生改写")
        self.assertEqual(sha(database), database_before, "试迁失败后数据库字节变化")
        self.assertEqual(round_object_count(database), 0, "试迁失败后残留工作轮对象")
        self.assertFalse(any(Path(str(database) + suffix).exists()
                             or Path(str(database) + suffix).is_symlink()
                             for suffix in ("-wal", "-shm", "-journal")))


if __name__ == "__main__":
    unittest.main(verbosity=2)
