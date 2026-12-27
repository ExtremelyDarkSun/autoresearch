# GENERATED-BY: r330 plan-author SDK case（父 session-<redacted> 指派，2026-12-12）
# LAST-EDIT: 首版
# PURPOSE: 覆盖 `tools/sdk_repro/run_repro.py` 的 fail-closed 边界与 plan-author case 的隔离接线：
#          结果缺失/空/不自洽、failed 非空、入口 SHA drift 必须红；正常形状与旧 A/B 行为必须绿；
#          plan-author 只显式启用，默认 all 仍是 A/B；dsh-tools 只经 temp profile junction 解析。
# ORIGIN: `tools/sdk_repro/{run_repro.py,cases.mjs}`（被测件）；本文件不 import SDK、不跑真实 case。
# CUMULATIVE-DELTA: 首版。⛔ 不联网、⛔ 不改生产源码、⛔ 不把 mock 结果当成 SDK case 证据。
"""runner 结果验收与 case 选择的边界测试（不依赖已构建 SDK）。"""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNNER = ROOT / "tools" / "sdk_repro" / "run_repro.py"
_SPEC = importlib.util.spec_from_file_location("sdk_repro_runner_under_test", RUNNER)
runner = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(runner)

#: 与 cases.mjs 实际写出的 result.json 逐字同形（schema/checks/passed/failed）。
GOOD_RESULT = {
    "schema": "r289/sdk-repro/case/v1",
    "case": "plan-author",
    "checks": [{"name": "a", "ok": True}, {"name": "b", "ok": False}],
    "passed": 1,
    "failed": ["b"],
}


class ValidateCaseResultTests(unittest.TestCase):
    """rc=0 但没有可用结果 ⇒ 不能算成功。"""

    def test_accepts_real_shaped_result(self):
        self.assertEqual([], runner.validate_case_result(GOOD_RESULT))

    def test_accepts_all_green_result(self):
        self.assertEqual([], runner.validate_case_result(
            {"schema": "r289/sdk-repro/case/v1", "checks": [{"name": "a", "ok": True}], "passed": 1, "failed": []}))

    def test_missing_or_empty_result_is_problem(self):
        for bad in (None, {}, "not-a-dict", 0):
            self.assertTrue(runner.validate_case_result(bad), bad)

    def test_wrong_schema_is_problem(self):
        bad = dict(GOOD_RESULT, schema="r289/sdk-repro/case/v0")
        self.assertTrue(runner.validate_case_result(bad))

    def test_passed_missing_or_bool_is_problem(self):
        missing = {key: value for key, value in GOOD_RESULT.items() if key != "passed"}
        self.assertTrue(runner.validate_case_result(missing))
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, passed=True)))
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, passed=-1)))

    def test_failed_must_be_string_list(self):
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, failed=1)))
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, failed=[1])))

    def test_checks_must_be_non_empty_list(self):
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, checks=[])))
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, checks=None)))

    def test_inconsistent_counts_is_problem(self):
        self.assertTrue(runner.validate_case_result(dict(GOOD_RESULT, passed=2)))



    def test_passed_must_equal_recomputed_checks(self):
        bad = {"schema": "r289/sdk-repro/case/v1", "checks": [{"name": "x", "ok": False}],
               "passed": 1, "failed": []}
        self.assertTrue(runner.validate_case_result(bad))

    def test_failed_names_must_match_checks(self):
        bad = {"schema": "r289/sdk-repro/case/v1",
               "checks": [{"name": "x", "ok": True}, {"name": "y", "ok": False}],
               "passed": 1, "failed": ["x"]}
        self.assertTrue(runner.validate_case_result(bad))

    def test_ok_must_be_real_bool(self):
        for ok in ("false", "true", 1, 0, None):
            bad = {"schema": "r289/sdk-repro/case/v1", "checks": [{"name": "x", "ok": ok}],
                   "passed": 1, "failed": []}
            self.assertTrue(runner.validate_case_result(bad), ok)

    def test_checks_items_must_be_objects_with_non_empty_name(self):
        for checks in (["x"], [{"ok": True}], [{"name": "", "ok": True}], [{"name": 1, "ok": True}]):
            bad = {"schema": "r289/sdk-repro/case/v1", "checks": checks, "passed": 1, "failed": []}
            self.assertTrue(runner.validate_case_result(bad), checks)

    def test_duplicate_names_allowed_when_recomputed_matches(self):
        good = {"schema": "r289/sdk-repro/case/v1",
                "checks": [{"name": "a", "ok": True}, {"name": "a", "ok": False}],
                "passed": 1, "failed": ["a"]}
        self.assertEqual([], runner.validate_case_result(good))

class CollectFailuresTests(unittest.TestCase):
    """整体判定：case 失败、结果失败项、清理未确认、入口 SHA drift 都必须进 failed。"""

    def test_all_green_is_empty(self):
        green = {"schema": "r289/sdk-repro/case/v1", "checks": [{"name": "a", "ok": True}], "passed": 1, "failed": []}
        meta = {"case": "a", "rc": 0, "result": green, "cleanup_unconfirmed": False}
        self.assertEqual([], runner.collect_failures([meta], True))

    def test_result_failed_non_empty_is_failure(self):
        meta = {"case": "a", "rc": 0, "result": GOOD_RESULT, "cleanup_unconfirmed": False}
        failed = runner.collect_failures([meta], True)
        self.assertEqual(["a"], [item["case"] for item in failed])

    def test_rc0_missing_result_is_failure(self):
        meta = {"case": "a", "rc": 0, "result": None}
        failed = runner.collect_failures([meta], True)
        self.assertEqual(["a"], [item["case"] for item in failed])
        self.assertTrue(failed[0]["result_problems"])

    def test_cleanup_unconfirmed_is_failure(self):
        meta = {"case": "a", "rc": 0, "result": {"schema": "r289/sdk-repro/case/v1",
                                                  "checks": [{"name": "a", "ok": True}], "passed": 1, "failed": []},
                "cleanup_unconfirmed": True}
        self.assertEqual(["a"], [item["case"] for item in runner.collect_failures([meta], True)])

    def test_entrance_drift_is_failure(self):
        meta = {"case": "a", "rc": 0, "result": {"schema": "r289/sdk-repro/case/v1",
                                                  "checks": [{"name": "a", "ok": True}], "passed": 1, "failed": []}}
        failed = runner.collect_failures([meta], False)
        self.assertEqual(["entrance-sha256"], [item["case"] for item in failed])
        self.assertFalse(failed[0]["entrance_sha256_equal"])



    def test_non_dict_result_fails_without_raising(self):
        for result in (["x"], "oops", [1, 2]):
            meta = {"case": "a", "rc": 0, "result": result}
            failed = runner.collect_failures([meta], True)
            self.assertEqual(["a"], [item["case"] for item in failed], result)
            self.assertTrue(failed[0]["result_problems"])
            self.assertIn(failed[0]["result_type"], {"list", "str"})

class CaseSelectionTests(unittest.TestCase):
    """默认 all 仍 A/B；plan-author 只显式启用；插件 5 件按 case 组取。"""

    def test_all_keeps_old_ab(self):
        self.assertEqual("goal-observer", runner.case_kind(["a", "b"]))
        self.assertEqual("goal-observer", runner.case_kind(["a"]))

    def test_plan_author_is_explicit(self):
        self.assertEqual("plan-author", runner.case_kind(["plan-author"]))

    def test_plan_author_plugin_files_are_its_own(self):
        files = runner.PLUGIN_FILES["plan-author"]
        self.assertEqual(["index.mjs", "continuable.mjs", "prompt.mjs", "result.mjs", "package.json"], files)
        self.assertEqual(["index.mjs", "observer-core.mjs", "continuable.mjs",
                          "observer-continuation.mjs", "package.json"], runner.PLUGIN_FILES["goal-observer"])

    def test_dsh_tools_is_only_required_for_plan_author(self):
        self.assertEqual(["@deepseek-ai/dsh-tools"], runner.PLUGIN_EXTRA_MODULES["plan-author"])
        self.assertEqual([], runner.PLUGIN_EXTRA_MODULES["goal-observer"])

    def test_entrance_manifest_uses_given_plugin_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            plugin = Path(tmp)
            (plugin / "index.mjs").write_text("x", encoding="utf-8")
            (plugin / "prompt.mjs").write_text("y", encoding="utf-8")
            manifest = runner.entrance_manifest({}, plugin, ["index.mjs", "prompt.mjs"])
            self.assertEqual({"index.mjs", "prompt.mjs"}, set(manifest["plugin"]))
            default = runner.entrance_manifest({}, plugin)
            self.assertEqual(set(runner.FIXED_ENTRY_FILES["plugin"]), set(default["plugin"]))


class ProfileJunctionTests(unittest.TestCase):
    """额外包只经本轮 temp profile junction 解析；不写 SDK、不装包。"""

    def test_extra_module_junction_only_when_requested(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sdk_pkg = base / "sdk-tools"
            (sdk_pkg / "lib").mkdir(parents=True)
            (sdk_pkg / "lib" / "index.js").write_text("//", encoding="utf-8")
            found = {"@deepseek-ai/dsh-tools": sdk_pkg}
            run_dir = base / "run"
            run_dir.mkdir()
            runner.build_profile(run_dir, found)
            bare = run_dir / "profile" / "node_modules" / "@deepseek-ai" / "dsh-tools"
            self.assertFalse(os.path.lexists(bare))
            runner.build_profile(run_dir, found, ["@deepseek-ai/dsh-tools"])
            self.assertTrue(os.path.lexists(bare))


class PrecheckTests(unittest.TestCase):
    """缺构建件必须如实失败（列出缺失），不下载不安装。"""

    def test_empty_sdk_reports_every_required_module(self):
        with tempfile.TemporaryDirectory() as tmp:
            found, problems = runner.precheck(Path(tmp))
            self.assertEqual({}, found)
            self.assertTrue(any("@deepseek-ai/dsh-agent-loop" in item for item in problems))
            self.assertFalse(any("dsh-tools" in item for item in problems))

    def test_plan_author_precheck_also_requires_dsh_tools(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, problems = runner.precheck(Path(tmp), ["@deepseek-ai/dsh-tools"])
            self.assertTrue(any("@deepseek-ai/dsh-tools" in item for item in problems))


class MainFailClosedTests(unittest.TestCase):
    """main() 层：结果缺失/空 与 入口 SHA drift 都必须整体非零，且 manifest 原样留档。"""

    def _run_main(self, meta, entrance_side_effect):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            sdk = base / "sdk"
            sdk.mkdir()
            plugin = base / "plugin"
            plugin.mkdir()
            (plugin / "index.mjs").write_text("// fixture plugin root\n", encoding="utf-8")
            out_root = base / "out"
            argv = ["run_repro.py", "--sdk-root", str(sdk), "--node", sys.executable,
                    "--plugin-root", str(plugin), "--case", "plan-author", "--out-root", str(out_root)]
            with mock.patch.object(runner, "precheck", return_value=({}, [])), \
                 mock.patch.object(runner, "run_case", side_effect=lambda *a, **k: dict(meta)), \
                 mock.patch.object(runner, "entrance_manifest", side_effect=entrance_side_effect), \
                 mock.patch.object(sys, "argv", argv):
                rc = runner.main()
            run_dirs = sorted(out_root.glob("sdk-repro-*"))
            self.assertEqual(1, len(run_dirs))
            run_json = json.loads((run_dirs[0] / "run.json").read_text(encoding="utf-8"))
            self.assertTrue((run_dirs[0] / "run.json").is_file())
            return rc, run_json

    def test_main_missing_result_rc0_is_nonzero(self):
        meta = {"case": "plan-author", "rc": 0, "pid": 1, "elapsed_s": 0.0, "cleanup_unconfirmed": False}
        rc, run_json = self._run_main(meta, lambda *a, **k: {"plugin": {}, "sdk_lib_index": {}})
        self.assertEqual(1, rc)
        self.assertEqual(["plan-author"], [item["case"] for item in run_json["failed"]])
        self.assertTrue(run_json["failed"][0]["result_problems"])

    def test_main_entrance_drift_is_nonzero_and_keeps_both_manifests(self):
        green = {"schema": "r289/sdk-repro/case/v1", "checks": [{"name": "a", "ok": True}], "passed": 1, "failed": []}
        meta = {"case": "plan-author", "rc": 0, "pid": 1, "elapsed_s": 0.0,
                "cleanup_unconfirmed": False, "result": green}
        manifests = [{"plugin": {"index.mjs": "aaa"}, "sdk_lib_index": {}},
                     {"plugin": {"index.mjs": "bbb"}, "sdk_lib_index": {}}]
        rc, run_json = self._run_main(meta, lambda *a, **k: manifests.pop(0))
        self.assertEqual(1, rc)
        self.assertFalse(run_json["entrance_sha256_equal"])
        self.assertNotEqual(run_json["entrance_sha256_before"], run_json["entrance_sha256_after"])
        self.assertEqual({"plugin": {"index.mjs": "bbb"}, "sdk_lib_index": {}},
                         run_json["entrance_sha256_after"])
        self.assertIn("entrance-sha256", [item.get("case") for item in run_json["failed"]])


    def test_main_non_dict_result_keeps_run_json_and_entrance_manifests(self):
        meta = {"case": "plan-author", "rc": 0, "pid": 1, "elapsed_s": 0.0, "cleanup_unconfirmed": False,
                "result": "oops"}
        same = {"plugin": {"index.mjs": "same"}, "sdk_lib_index": {}}
        rc, run_json = self._run_main(meta, lambda *a, **k: same)
        self.assertEqual(1, rc)
        self.assertIn("plan-author", [item.get("case") for item in run_json["failed"]])
        self.assertIn("entrance_sha256_before", run_json)
        self.assertIn("entrance_sha256_after", run_json)
        self.assertIn("errors", run_json)
        self.assertTrue(run_json["errors"])


class CliTests(unittest.TestCase):
    """CLI 形状：plan-author 显式可选；预检失败在建模目录之前就非零退出。"""

    def test_help_lists_plan_author_and_keeps_all(self):
        proc = subprocess.run([sys.executable, "-X", "utf8", "-B", str(RUNNER), "--help"],
                              capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("plan-author", proc.stdout)
        self.assertIn("a,b,plan-author,ask-followup,all", proc.stdout)

    def test_missing_sdk_fails_before_creating_run_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            out_root = Path(tmp) / "out"
            proc = subprocess.run([
                sys.executable, "-X", "utf8", "-B", str(RUNNER),
                "--case", "plan-author", "--sdk-root", str(Path(tmp) / "empty-sdk"),
                "--node", sys.executable, "--out-root", str(out_root),
            ], capture_output=True, text=True, encoding="utf-8")
            self.assertNotEqual(0, proc.returncode)
            self.assertIn("SDK_PREFLIGHT_FAILED", proc.stderr)
            self.assertFalse(out_root.exists() and any(out_root.iterdir()))


if __name__ == "__main__":
    unittest.main()
