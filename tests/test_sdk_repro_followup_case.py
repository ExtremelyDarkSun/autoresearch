# GENERATED-BY: r396 ask-followup SDK case（父 session-<redacted> 指派，2026-12-12）
# LAST-EDIT: 2026-12-12 r463：既有案例选择测试覆盖实际摘要，不将单 case 写成 A/B 全过。
# PURPOSE: 覆盖 `tools/sdk_repro` 的 ask-followup 入口边界：CLI 枚举/预检失败、case 归类、
#          独立模块可复用性（无硬编码本机路径）、以及 11 条 raw 判据的形状校验；不跑真实 SDK case。
# ORIGIN: `tools/sdk_repro/{run_repro.py,cases.mjs,followup-case.mjs}`（被测件）。
# CUMULATIVE-DELTA: 首版。⛔ 不联网、⛔ 不 import SDK、⛔ 不把 mock 结果当 SDK 证据。
"""ask-followup 入口边界测试（不依赖已构建 SDK）。"""
from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNNER = ROOT / "tools" / "sdk_repro" / "run_repro.py"
CASES = ROOT / "tools" / "sdk_repro" / "cases.mjs"
FOLLOWUP = ROOT / "tools" / "sdk_repro" / "followup-case.mjs"
_SPEC = importlib.util.spec_from_file_location("sdk_repro_runner_under_test", RUNNER)
runner = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(runner)

#: 与 cases.mjs 实际写出的 result.json 同形；asks-followup 的真实判据是 11 条（这里只验形状，不伪造 SDK 证据）。
FOLLOWUP_RESULT = {
    "schema": "r289/sdk-repro/case/v1",
    "case": "ask-followup",
    "checks": [{"name": f"check-{index}", "ok": index < 10} for index in range(11)],
    "passed": 10,
    "failed": ["check-10"],
}


class CaseSelectionTests(unittest.TestCase):
    """ask-followup 显式启用；默认 all 仍是 A/B；插件文件集不变。"""

    def test_ask_followup_uses_goal_observer(self):
        self.assertEqual("goal-observer", runner.case_kind(["ask-followup"]))
        self.assertEqual("plan-author", runner.case_kind(["plan-author"]))
        self.assertEqual("goal-observer", runner.case_kind(["a", "b"]))
        for cases in (["a"], ["b"], ["a", "b"], ["ask-followup"], ["plan-author"]):
            with self.subTest(cases=cases):
                message = runner.success_message(cases)
                self.assertIn("case " + ", ".join(cases) + " 检查全过", message)
                self.assertIn("不证明真实模型策略或 Host 部署", message)
                if cases != ["a", "b"]:
                    self.assertNotIn("A/B", message)
                self.assertEqual(cases == ["plan-author"], "同 childId 两轮链路" in message)

    def test_plugin_files_and_extra_modules_unchanged(self):
        self.assertEqual(["index.mjs", "observer-core.mjs", "continuable.mjs",
                          "observer-continuation.mjs", "package.json"], runner.PLUGIN_FILES["goal-observer"])
        self.assertEqual([], runner.PLUGIN_EXTRA_MODULES["goal-observer"])
        self.assertEqual(["@deepseek-ai/dsh-tools"], runner.PLUGIN_EXTRA_MODULES["plan-author"])

    def test_cases_dispatches_ask_followup_module(self):
        text = CASES.read_text(encoding="utf-8")
        self.assertIn("ask-followup", text)
        self.assertIn("followup-case.mjs", text)
        self.assertIn("runAskFollowup", text)


class FollowupModuleBoundaryTests(unittest.TestCase):
    """独立模块：不改旧 case 判据，不硬编码本机路径，11 条 record 判据保持。"""

    def test_module_exists_and_exports_runner(self):
        text = FOLLOWUP.read_text(encoding="utf-8")
        self.assertIn("export async function runAskFollowup", text)
        self.assertEqual(11, text.count("record('"))

    def test_no_host_specific_absolute_paths(self):
        text = FOLLOWUP.read_text(encoding="utf-8")
        for marker in ("C:\\\\Users", "ar-parallel", "autoresearch-final", "Program Files\\\\agent"):
            self.assertNotIn(marker, text, marker)

    def test_no_network_or_real_sender_tokens(self):
        text = FOLLOWUP.read_text(encoding="utf-8")
        for marker in ("fetch(", "http://", "https://", "child_process"):
            self.assertNotIn(marker, text, marker)


class CliBoundaryTests(unittest.TestCase):
    """CLI 形状：ask-followup 可枚举；缺 SDK 在建模目录之前非零退出。"""

    def test_help_lists_ask_followup(self):
        proc = subprocess.run([sys.executable, "-X", "utf8", "-B", str(RUNNER), "--help"],
                              capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("ask-followup", proc.stdout)
        self.assertIn("a,b,plan-author,ask-followup,all", proc.stdout)

    def test_missing_sdk_fails_before_creating_run_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            out_root = Path(tmp) / "out"
            proc = subprocess.run([
                sys.executable, "-X", "utf8", "-B", str(RUNNER),
                "--case", "ask-followup", "--sdk-root", str(Path(tmp) / "empty-sdk"),
                "--node", sys.executable, "--out-root", str(out_root),
            ], capture_output=True, text=True, encoding="utf-8")
            self.assertNotEqual(0, proc.returncode)
            self.assertIn("SDK_PREFLIGHT_FAILED", proc.stderr)
            self.assertFalse(out_root.exists() and any(out_root.iterdir()))

    def test_node_check_when_node_available(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node 不可用")
        proc = subprocess.run([node, "--check", str(FOLLOWUP)], capture_output=True, text=True,
                              encoding="utf-8")
        self.assertEqual(0, proc.returncode, proc.stderr)


class ResultShapeTests(unittest.TestCase):
    """11 条 raw 判据：失败项必须能被重算；摘要-only 或计数不符不接受。"""

    def test_11_check_result_shape_accepted(self):
        self.assertEqual([], runner.validate_case_result(FOLLOWUP_RESULT))

    def test_summary_without_checks_rejected(self):
        self.assertTrue(runner.validate_case_result({"schema": "r289/sdk-repro/case/v1",
                                                     "case": "ask-followup", "passed": 11, "failed": []}))

    def test_passed_must_equal_recomputed_checks(self):
        bad = dict(FOLLOWUP_RESULT, passed=11)
        self.assertTrue(runner.validate_case_result(bad))

    def test_failed_must_match_checks(self):
        bad = dict(FOLLOWUP_RESULT, failed=[])
        self.assertTrue(runner.validate_case_result(bad))


if __name__ == "__main__":
    unittest.main()
