# GENERATED-BY: R98 工具集基础（本 lane 子会话，2026-12-10）
# LAST-EDIT: 2026-12-10（首版；先红后修：本文件先落、模块后写）
# PURPOSE: 离线单测 kernel/autoresearch/tool_catalog.py 的**基础面**：登记必填与有空格路径、
#          adopt 不改源字节、new 只在明确 scope 且不重造已有实现、登记只到 experimental、
#          证据/哈希真实且漂移默认拒绝、未登记不等于违规、无执行器时一次性首次验证 fail closed。
# ORIGIN: 源仓库 AutoDL实验/tool/tool_registry.py 与其 test_tool_registry.py、install/dsh-tool-catalog/adopt.mjs、
#          源快照 kernel/adapters/dsh-source/dsh-tool-catalog/adopt.mjs（只读复用判据，不继承其部署状态）。
# CUMULATIVE-DELTA: 首版。全部用临时仓库根；⛔ 不联网、⛔ 不执行目标工具、⛔ 不碰真实登记表、⛔ 不开机/连远端。
"""`tool_catalog.py` 的离线单测（工具集基础面，不是 M 组整组验收）。

为什么这样测
------------
- **每个测试一个临时仓库根**：`--root` 指过去，登记表落在临时目录；真实仓库的
  `kernel/contracts/tool_registry.json` 在类前后比对，证明单测一个字节都没碰它。
- **不执行任何目标工具**：假工具只是带文本的小文件；被测模块本身只读文件、算哈希。
- **CLI 走 `main(argv)`**：等价命令行，但不另起进程，避开 Windows 管道/编码噪声。
- **负例优先**：缺字段、错 scope、缺证据、空 scope、哈希漂移、重复 ID/路径、仓库外路径、
  坏 JSON、未知能力、首次验证无执行器 —— 都要「失败闭合且不写 verified」。
"""
from __future__ import annotations

import hashlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

from kernel.autoresearch import tool_catalog as tc

REPO = Path(__file__).resolve().parents[1]
REAL_REGISTRY = REPO / "kernel" / "contracts" / "tool_registry.json"


def _snapshot(path: Path):
    """真实登记表的快照：不存在就是 None；存在就记 mtime + sha256。"""
    if not path.exists():
        return None
    return (path.stat().st_mtime_ns, hashlib.sha256(path.read_bytes()).hexdigest())


class CatalogTestCase(unittest.TestCase):
    """公共夹具：临时仓库根 + 假工具 + 假证据 + CLI 调用器 + 真实登记表守卫。"""

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._real_before = _snapshot(REAL_REGISTRY)

    @classmethod
    def tearDownClass(cls):
        if _snapshot(REAL_REGISTRY) != cls._real_before:
            raise AssertionError(f"单测改动了真实登记表，必须立刻查：{REAL_REGISTRY}")
        super().tearDownClass()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root / "kernel" / "contracts").mkdir(parents=True)
        (self.root / "tools" / "工具 空间").mkdir(parents=True)
        (self.root / "evidence").mkdir()
        self.tool = self._make("tools/run_eval.py", 'print("eval")\n')
        self.other = self._make("tools/other.py", 'print("other")\n')
        self.ev = self._make("evidence/run1.md", "# 第一轮证据\n")
        self.ev2 = self._make("evidence/run2.md", "# 第二轮证据\n")

    # --- 夹具 -----------------------------------------------------------
    @property
    def registry_file(self) -> Path:
        return self.root / "kernel" / "contracts" / "tool_registry.json"

    def _make(self, rel: str, text: str) -> Path:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return path

    def _sha(self, path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    def _outside_file(self) -> Path:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name).resolve() / "outside.py"
        path.write_text('print("outside")\n', encoding="utf-8")
        return path

    def _write_registry(self, tools: list, version: int = 1) -> None:
        self.registry_file.parent.mkdir(parents=True, exist_ok=True)
        payload = {"version": version, "tools": tools}
        self.registry_file.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    def _read_registry(self) -> dict:
        return json.loads(self.registry_file.read_text(encoding="utf-8"))

    def _entry(self, **overrides) -> dict:
        base = {
            "id": "run-eval",
            "path": "tools/run_eval.py",
            "purpose": "在评测机上跑一批题",
            "capability": "eval_launch",
            "status": "experimental",
            "sha256": "",
            "evidence": [],
        }
        base.update(overrides)
        return base

    def _verified_entry(self, **overrides) -> dict:
        base = self._entry(
            status="verified",
            sha256=self._sha(self.tool),
            evidence=[{"path": "evidence/run1.md", "scope": "一轮 22 题"}],
        )
        base.update(overrides)
        return base

    def _run_cli(self, *argv: str, root: Path | None = None):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = tc.main(["--root", str(root or self.root), *argv])
        text = buf.getvalue().strip()
        return code, (json.loads(text) if text else {})


# ---------------------------------------------------------------------------
# 读表 / 写表
# ---------------------------------------------------------------------------
class CatalogStorageTests(CatalogTestCase):
    def test_default_registry_path_and_repo_pointer(self):
        self.assertEqual(tc.registry_path(self.root), self.registry_file)
        self.assertEqual(Path(tc.REPO).resolve(), REPO)
        self.assertEqual(tc.REGISTRY_VERSION, 1)

    def test_missing_registry_is_empty_table(self):
        data = tc.load_registry(self.root)
        self.assertEqual(data, {"version": 1, "tools": []})
        table = tc.check_registry(self.root)
        self.assertFalse(table["ok"])
        self.assertIn("登记表不存在", " ".join(table["problems"]))
        code, out = self._run_cli("list")
        self.assertEqual(code, 0)
        self.assertEqual(out["count"], 0)

    def test_bad_json_raises_chinese_error(self):
        self.registry_file.write_text("{oops", encoding="utf-8")
        with self.assertRaises(tc.ToolCatalogError) as caught:
            tc.load_registry(self.root)
        self.assertIn("JSON", str(caught.exception))

    def test_wrong_version_and_tools_shape_rejected(self):
        self._write_registry([], version=2)
        with self.assertRaises(tc.ToolCatalogError):
            tc.load_registry(self.root)
        self.registry_file.write_text(json.dumps({"version": 1, "tools": {}}), encoding="utf-8")
        with self.assertRaises(tc.ToolCatalogError):
            tc.load_registry(self.root)

    def test_save_is_utf8_atomic_and_keeps_extra_keys(self):
        data = {"version": 1, "tools": [], "note": "额外的表级字段"}
        path = tc.save_registry(self.root, data)
        self.assertEqual(path, self.registry_file)
        self.assertTrue(self.registry_file.read_bytes().endswith(b"\n"))
        self.assertEqual(self._read_registry()["note"], "额外的表级字段")
        leftovers = list(self.registry_file.parent.glob(".tool_registry.*"))
        self.assertEqual(leftovers, [])

    def test_registry_path_outside_root_rejected(self):
        outside = self._outside_file().parent / "tool_registry.json"
        with self.assertRaises(tc.ToolCatalogError):
            tc.save_registry(self.root, {"version": 1, "tools": []}, registry=outside)
        self.assertFalse(outside.exists())


# ---------------------------------------------------------------------------
# 登记：adopt / new / 必填 / 重复 / 越界
# ---------------------------------------------------------------------------
class RegisterTests(CatalogTestCase):
    def test_adopt_records_experimental_and_never_touches_source(self):
        before = self._sha(self.tool)
        result = tc.register_tool(
            self.root, "run-eval", "tools/run_eval.py", "在评测机上跑一批题", "eval_launch"
        )
        self.assertTrue(result["ok"], result["problems"])
        entry = result["tool"]
        self.assertEqual(entry["status"], "experimental")
        self.assertEqual(entry["sha256"], "")
        self.assertEqual(entry["evidence"], [])
        self.assertEqual(entry["registration_sha256"], before)
        self.assertEqual(entry["mode"], "adopt")
        self.assertEqual(self._sha(self.tool), before)
        self.assertEqual(result["wrote_files"], [])
        self.assertEqual(self.tool.read_text(encoding="utf-8"), 'print("eval")\n')
        self.assertEqual(self._read_registry()["tools"][0]["id"], "run-eval")

    def test_adopt_accepts_path_with_spaces(self):
        path = "tools/工具 空间/my tool.py"
        self._make(path, 'print("spaced")\n')
        result = tc.register_tool(self.root, "spaced-tool", path, "带空格的路径", "local_analysis")
        self.assertTrue(result["ok"], result["problems"])
        self.assertEqual(result["tool"]["path"], path)
        self.assertEqual(self._read_registry()["tools"][0]["path"], path)
        checked = tc.check_tool("spaced-tool", root=self.root)
        self.assertFalse(checked["ok"])
        self.assertFalse(any("不存在" in p for p in checked["problems"]))

    def test_missing_required_field_rejected_and_writes_nothing(self):
        cases = (
            ("", "tools/run_eval.py", "用途", "eval_launch"),
            ("run-eval", "tools/run_eval.py", "", "eval_launch"),
            ("run-eval", "tools/run_eval.py", "用途", ""),
            ("run-eval", "tools/nope.py", "用途", "eval_launch"),
        )
        for tool_id, path, purpose, capability in cases:
            result = tc.register_tool(self.root, tool_id, path, purpose, capability)
            self.assertFalse(result["ok"], (tool_id, path, purpose, capability))
        self.assertFalse(self.registry_file.exists())

    def test_duplicate_id_and_duplicate_path_rejected(self):
        first = tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        self.assertTrue(first["ok"])
        again = tc.register_tool(self.root, "run-eval", "tools/other.py", "另一用途", "eval_launch")
        self.assertFalse(again["ok"])
        self.assertIn("同 ID", " ".join(again["problems"]))
        same_path = tc.register_tool(self.root, "other-id", "tools/run_eval.py", "用途", "eval_launch")
        self.assertFalse(same_path["ok"])
        self.assertIn("已被", " ".join(same_path["problems"]))
        self.assertEqual(len(self._read_registry()["tools"]), 1)

    def test_adopt_missing_file_rejected_and_points_to_new(self):
        result = tc.register_tool(self.root, "ghost", "tools/ghost.py", "用途", "eval_launch")
        self.assertFalse(result["ok"])
        joined = " ".join(result["problems"])
        self.assertIn("adopt", joined)
        self.assertIn("new", joined)

    def test_new_requires_explicit_scope_inside_root(self):
        target = "tools/工具 空间/新工具.py"
        no_scope = tc.register_tool(self.root, "fresh", target, "新工具", "local_analysis", mode="new")
        self.assertFalse(no_scope["ok"])
        self.assertIn("scope", " ".join(no_scope["problems"]))
        outside = self._outside_file().parent
        bad_scope = tc.register_tool(
            self.root, "fresh", target, "新工具", "local_analysis", mode="new", scope=str(outside)
        )
        self.assertFalse(bad_scope["ok"])
        wrong_scope = tc.register_tool(
            self.root, "fresh", target, "新工具", "local_analysis", mode="new", scope="evidence"
        )
        self.assertFalse(wrong_scope["ok"])
        self.assertFalse((self.root / target).exists())
        self.assertFalse(self.registry_file.exists())

    def test_new_creates_skeleton_once_and_never_rebuilds_existing(self):
        target = "tools/工具 空间/新工具.py"
        result = tc.register_tool(
            self.root, "fresh", target, "新工具", "local_analysis", mode="new", scope="tools/工具 空间"
        )
        self.assertTrue(result["ok"], result["problems"])
        self.assertEqual(result["status"], "experimental")
        self.assertEqual(result["wrote_files"], [target])
        text = (self.root / target).read_text(encoding="utf-8")
        self.assertIn("骨架", text)
        self.assertEqual(result["tool"]["status"], "experimental")
        listed = tc.list_tools(self.root)["tools"]
        self.assertEqual([row["id"] for row in listed], ["fresh"])
        before = (self.root / target).read_bytes()
        again = tc.register_tool(
            self.root, "fresh", target, "新工具", "local_analysis", mode="new", scope="tools/工具 空间"
        )
        self.assertFalse(again["ok"])
        self.assertIn("已存在", " ".join(again["problems"]))
        self.assertEqual((self.root / target).read_bytes(), before)

    def test_bad_mode_and_outside_path_rejected(self):
        bad_mode = tc.register_tool(
            self.root, "x", "tools/run_eval.py", "用途", "local_analysis", mode="rebuild"
        )
        self.assertFalse(bad_mode["ok"])
        outside = self._outside_file()
        escaped = tc.register_tool(self.root, "x", str(outside), "用途", "local_analysis")
        self.assertFalse(escaped["ok"])
        parent_escape = tc.register_tool(self.root, "x", "../外面.py", "用途", "local_analysis")
        self.assertFalse(parent_escape["ok"])

    def test_unknown_capability_registers_but_is_flagged_unknown(self):
        result = tc.register_tool(self.root, "mystery", "tools/other.py", "未知能力", "mystery_cap")
        self.assertTrue(result["ok"], result["problems"])
        self.assertIn("CAPABILITIES", result.get("message", ""))
        checked = tc.check_tool("mystery", root=self.root)
        self.assertFalse(checked["ok"])
        self.assertFalse(checked["capability_known"])
        self.assertFalse(checked["high_risk_capability"])


# ---------------------------------------------------------------------------
# 核对 / 证据 / 漂移 / 结构
# ---------------------------------------------------------------------------
class CheckTests(CatalogTestCase):
    def test_experimental_is_not_runnable(self):
        tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        checked = tc.check_tool("run-eval", root=self.root)
        self.assertFalse(checked["ok"])
        self.assertTrue(any("experimental" in p for p in checked["problems"]))
        self.assertFalse(checked["executor_available"])

    def test_unregistered_is_not_violation(self):
        checked = tc.check_tool("nope", root=self.root)
        self.assertFalse(checked["ok"])
        joined = " ".join(checked["problems"])
        self.assertIn("未登记", joined)
        self.assertIn("不等于违规", joined)
        self.assertIn("不等于已确认高风险", joined)
        self.assertIsNone(checked["tool"])

    def test_verify_then_runnable_and_drift_rejected(self):
        tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        verified = tc.verify_tool(self.root, "run-eval", ["evidence/run1.md"], scope="一轮 22 题")
        self.assertTrue(verified["ok"], verified["problems"])
        self.assertEqual(verified["tool"]["sha256"], self._sha(self.tool))
        checked = tc.check_tool("run-eval", root=self.root)
        self.assertTrue(checked["ok"], checked["problems"])
        self.assertFalse(checked["executor_available"])
        self.tool.write_text('print("changed")\n', encoding="utf-8")
        drifted = tc.check_tool("run-eval", root=self.root)
        self.assertFalse(drifted["ok"])
        joined = " ".join(drifted["problems"])
        self.assertIn("漂移", joined)
        self.assertIn("文件被改过", joined)
        row = tc.list_tools(self.root)["tools"][0]
        self.assertFalse(row["registry_runnable"])

    def test_verify_rejects_missing_evidence_and_keeps_experimental(self):
        tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        bad = tc.verify_tool(self.root, "run-eval", ["evidence/nope.md"], scope="一轮")
        self.assertFalse(bad["ok"])
        entry = self._read_registry()["tools"][0]
        self.assertEqual(entry["status"], "experimental")
        self.assertEqual(entry["sha256"], "")
        self.assertEqual(entry["evidence"], [])

    def test_verify_rejects_blank_scope_and_unknown_and_retired(self):
        tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        blank = tc.verify_tool(self.root, "run-eval", ["evidence/run1.md"], scope="   ")
        self.assertFalse(blank["ok"])
        self.assertEqual(self._read_registry()["tools"][0]["status"], "experimental")
        unknown = tc.verify_tool(self.root, "ghost", ["evidence/run1.md"], scope="一轮")
        self.assertFalse(unknown["ok"])
        tc.retire_tool(self.root, "run-eval")
        retired = tc.verify_tool(self.root, "run-eval", ["evidence/run1.md"], scope="一轮")
        self.assertFalse(retired["ok"])
        self.assertEqual(self._read_registry()["tools"][0]["status"], "retired")

    def test_verified_missing_evidence_file_is_not_runnable(self):
        tc.register_tool(self.root, "run-eval", "tools/run_eval.py", "用途", "eval_launch")
        tc.verify_tool(self.root, "run-eval", ["evidence/run1.md"], scope="一轮")
        self.ev.unlink()
        checked = tc.check_tool("run-eval", root=self.root)
        self.assertFalse(checked["ok"])
        self.assertIn("证据缺失", " ".join(checked["problems"]))

    def test_handwritten_verified_without_sha_or_scope_rejected(self):
        self._write_registry([self._verified_entry(sha256="")])
        self.assertFalse(tc.check_tool("run-eval", root=self.root)["ok"])
        self._write_registry([self._verified_entry(evidence=[{"path": "evidence/run1.md", "scope": "  "}])])
        self.assertFalse(tc.check_tool("run-eval", root=self.root)["ok"])
        self._write_registry([self._verified_entry(evidence=[])])
        self.assertFalse(tc.check_tool("run-eval", root=self.root)["ok"])

    def test_bad_status_outside_path_and_duplicate_id_flagged(self):
        outside = self._outside_file()
        self._write_registry(
            [
                self._entry(status="trusted"),
                self._entry(id="abs", path=str(outside), status="experimental"),
                self._entry(id="dup", status="experimental"),
                self._entry(id="dup", path="tools/other.py", status="experimental"),
            ]
        )
        table = tc.check_registry(self.root)
        self.assertFalse(table["ok"])
        joined = " ".join(table["problems"])
        self.assertIn("ID 重复登记", joined)
        self.assertIn("status", " ".join(table["tools"][0]["problems"]))
        self.assertFalse(tc.check_tool("abs", root=self.root)["ok"])
        self.assertFalse(tc.check_tool("dup", root=self.root)["ok"])

    def test_registry_bad_json_returns_problem_not_crash(self):
        self.registry_file.write_text("{", encoding="utf-8")
        checked = tc.check_tool("run-eval", root=self.root)
        self.assertFalse(checked["ok"])
        self.assertTrue(checked["problems"])


# ---------------------------------------------------------------------------
# CLI 与一次性首次验证（无执行器 ⇒ fail closed）
# ---------------------------------------------------------------------------
class CliTests(CatalogTestCase):
    def test_cli_register_check_verify_list_retire_flow(self):
        code, out = self._run_cli(
            "register", "--id", "run-eval", "--path", "tools/run_eval.py",
            "--purpose", "跑评测", "--capability", "eval_launch",
        )
        self.assertEqual(code, 0, out)
        self.assertEqual(out["tool"]["status"], "experimental")
        code, out = self._run_cli("check", "--id", "run-eval")
        self.assertEqual(code, 1, out)
        code, out = self._run_cli(
            "verify", "--id", "run-eval", "--evidence", "evidence/run1.md", "--scope", "一轮 22 题"
        )
        self.assertEqual(code, 0, out)
        self.assertEqual(out["tool"]["status"], "verified")
        code, out = self._run_cli("check", "--id", "run-eval")
        self.assertEqual(code, 0, out)
        self.assertTrue(out["ok"])
        code, out = self._run_cli("list")
        self.assertEqual(code, 0, out)
        self.assertEqual(out["count"], 1)
        self.assertTrue(out["tools"][0]["registry_runnable"])
        self.assertEqual(out["tools"][0]["mode"], "adopt")
        code, out = self._run_cli("retire", "--id", "run-eval")
        self.assertEqual(code, 0, out)
        code, out = self._run_cli("check", "--id", "run-eval")
        self.assertEqual(code, 1, out)

    def test_cli_root_after_subcommand_and_custom_registry(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = tc.main(["check", "--id", "ghost", "--root", str(self.root)])
        self.assertEqual(code, 1)
        self.assertIn("未登记", buf.getvalue())
        alt = "kernel/contracts/alt_registry.json"
        buf = io.StringIO()
        with redirect_stdout(buf):
            code = tc.main([
                "--root", str(self.root), "--registry", alt,
                "register", "--id", "alt", "--path", "tools/other.py",
                "--purpose", "备用表", "--capability", "local_analysis",
            ])
        self.assertEqual(code, 0, buf.getvalue())
        self.assertTrue((self.root / alt).is_file())
        self.assertFalse(self.registry_file.exists())

    def test_cli_bad_registry_json_exit_one(self):
        self.registry_file.write_text("{", encoding="utf-8")
        code, out = self._run_cli("check")
        self.assertEqual(code, 1)
        self.assertFalse(out["ok"])

    def test_first_run_is_unimplemented_and_writes_nothing(self):
        before = {p.relative_to(self.root).as_posix() for p in self.root.rglob("*") if p.is_file()}
        status = tc.first_run_status(self.root)
        self.assertFalse(status["ok"])
        self.assertFalse(status["implemented"])
        self.assertFalse(status["executed"])
        self.assertFalse(status["permission_granted"])
        prepared = tc.first_run_prepare(self.root, tool_id="run-eval", action="train-once")
        self.assertFalse(prepared["ok"])
        self.assertFalse(prepared["implemented"])
        self.assertFalse(prepared["executed"])
        authorized = tc.first_run_authorize(self.root, request_id="req-1", proof={"session_id": "s", "seq": 1})
        self.assertFalse(authorized["ok"])
        self.assertFalse(authorized["executed"])
        code, out = self._run_cli("first-run", "--id", "run-eval")
        self.assertEqual(code, 1)
        self.assertFalse(out["implemented"])
        self.assertIn("未迁移", out["reason"])
        self.assertIn("tool_exec", out["reason"])
        after = {p.relative_to(self.root).as_posix() for p in self.root.rglob("*") if p.is_file()}
        self.assertEqual(after, before)


class CliSubprocessTests(CatalogTestCase):
    """真实子进程跑生产 CLI（`python -m kernel.autoresearch.tool_catalog`），仍是临时 scope + 合成证据。"""

    def _cli(self, *argv: str, root: Path):
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", "-m", "kernel.autoresearch.tool_catalog",
             "--root", str(root), *argv],
            cwd=str(REPO), capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=120, stdin=subprocess.DEVNULL,
        )
        blob = proc.stdout + proc.stderr
        try:
            payload = json.loads(proc.stdout) if proc.stdout.strip() else {}
        except json.JSONDecodeError:
            payload = {}
        return proc.returncode, payload, blob

    def test_real_cli_adopt_keeps_bytes_and_failure_does_not_verify(self):
        path = "tools/工具 空间/my tool.py"
        tool = self._make(path, 'print("spaced")\n')
        before = self._sha(tool)
        code, out, blob = self._cli(
            "register", "--id", "demo-tool", "--path", path,
            "--purpose", "带空格的临时脚本", "--capability", "local_analysis", root=self.root,
        )
        self.assertEqual(code, 0, blob)
        self.assertEqual(out["tool"]["status"], "experimental")
        self.assertEqual(self._sha(tool), before)
        self.assertEqual(tool.read_text(encoding="utf-8"), 'print("spaced")\n')

        code, out, blob = self._cli("check", "--id", "demo-tool", root=self.root)
        self.assertEqual(code, 1, blob)
        self.assertEqual(out["executor_available"], False)

        code, out, blob = self._cli(
            "verify", "--id", "demo-tool", "--evidence", "evidence/nope.md", "--scope", "一轮", root=self.root
        )
        self.assertEqual(code, 1, blob)
        entry = json.loads((self.root / "kernel/contracts/tool_registry.json").read_text(encoding="utf-8"))["tools"][0]
        self.assertEqual(entry["status"], "experimental")
        self.assertEqual(entry["sha256"], "")

        code, out, blob = self._cli(
            "verify", "--id", "demo-tool", "--evidence", "evidence/run1.md", "--scope", "一轮 22 题", root=self.root
        )
        self.assertEqual(code, 0, blob)
        self.assertEqual(out["tool"]["sha256"], before)

        code, out, blob = self._cli("check", "--id", "demo-tool", root=self.root)
        self.assertEqual(code, 0, blob)
        self.assertTrue(out["registry_runnable"])
        self.assertFalse(out["executor_available"])

        tool.write_text('print("changed")\n', encoding="utf-8")
        code, out, blob = self._cli("check", "--id", "demo-tool", root=self.root)
        self.assertEqual(code, 1, blob)
        self.assertIn("漂移", out["problems"][0])

    def test_real_cli_new_wrong_scope_and_unregistered_and_first_run(self):
        target = "tools/工具 空间/新工具.py"
        code, _out, blob = self._cli(
            "register", "--id", "fresh", "--path", target, "--purpose", "新工具",
            "--capability", "local_analysis", "--mode", "new", "--scope", "evidence", root=self.root,
        )
        self.assertEqual(code, 1, blob)
        self.assertFalse((self.root / target).exists())
        self.assertFalse((self.root / "kernel/contracts/tool_registry.json").exists())

        code, out, blob = self._cli("check", "--id", "ghost", root=self.root)
        self.assertEqual(code, 1, blob)
        self.assertIn("未登记", " ".join(out["problems"]))
        self.assertIn("不等于违规", " ".join(out["problems"]))

        code, out, blob = self._cli("first-run", "--id", "ghost", root=self.root)
        self.assertEqual(code, 1, blob)
        self.assertFalse(out["implemented"])
        self.assertFalse(out["executed"])
        self.assertIn("未迁移", out["reason"])
        self.assertFalse((self.root / "kernel/contracts/tool_registry.json").exists())


if __name__ == "__main__":
    unittest.main()
