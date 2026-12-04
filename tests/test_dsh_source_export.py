# GENERATED-BY: agent implementation, 2026-12-04 +08:00
# LAST-EDIT: 2026-12-04 +08:00
# PURPOSE: 验证白名单源码快照导出器的安全边界：白名单、秘密拒绝、runtime 排除、无 apply 不写、sha 一致。
# ORIGIN: tools/export_dsh_source.py 首版；find_secrets 与 check_repository.PRIVATE 复用口径。
# CUMULATIVE-DELTA: 首版。合成夹具，不连远端、不读真实身份、不写仓库目标。
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tools.check_repository import PRIVATE
from tools.export_dsh_source import ExportError, export_snapshot
from tools.publish_from_kaggle import find_secrets

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools" / "export_dsh_source.py"
FIXTURE = "fixture-workspace"


def _plugin_file(src: Path, component: str, rel: str, text: str) -> Path:
    path = src / "install" / component / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    # 固定写 LF，避免 Windows text mode 把夹具悄悄写成 CRLF。
    path.write_bytes(text.encode("utf-8"))
    return path


def _write_framework(src: Path, core: str = "export const value = 1\n") -> Path:
    _plugin_file(src, "dsh-framework-repair", "core.mjs", core)
    _plugin_file(src, "dsh-framework-repair", "README.md", "# framework fixture\n")
    return src


def _all_framework(src: Path) -> None:
    for rel in (
        "README.md", "core.mjs", "core.test.mjs", "index.mjs", "index.test.mjs",
        "install.mjs", "install.test.mjs", "integration.test.mjs",
    ):
        _plugin_file(src, "dsh-framework-repair", rel, f"// {rel}\n")


def _private_free(text: str) -> bool:
    return not find_secrets(text) and not any(p.search(text) for _, p in PRIVATE)


def _component(manifest: dict, name: str) -> dict:
    return next(item for item in manifest["components"]
                if item["component"] == name)


class DshSourceExportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.src = Path(self.tmp.name) / FIXTURE
        (self.src / "install").mkdir(parents=True)

    def test_whitelist_only_and_runtime_excluded(self):
        _all_framework(self.src)
        _plugin_file(self.src, "dsh-framework-repair", "notes.txt", "not whitelisted\n")
        (self.src / "install/dsh-framework-repair/releases/r1").mkdir(parents=True)
        (self.src / "install/dsh-framework-repair/releases/r1/index.mjs").write_text(
            "// release\n", encoding="utf-8")
        (self.src / "install/dsh-framework-repair/archive").mkdir()
        (self.src / "install/dsh-framework-repair/archive/old.mjs").write_text(
            "// old\n", encoding="utf-8")
        (self.src / "install/dsh-framework-repair/node_modules/dep").mkdir(parents=True)
        (self.src / "install/dsh-framework-repair/node_modules/dep/index.js").write_text(
            "// dep\n", encoding="utf-8")
        for name in ("acceptance.json", "loaded.json", "bundle.tgz"):
            (self.src / "install/dsh-framework-repair" / name).write_text(
                "{}\n", encoding="utf-8")

        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out", apply=False)
        manifest = result["manifest"]
        included = {item["path"] for item in manifest["files"]
                    if item["status"] == "included"}
        self.assertEqual(included, {
            f"install/dsh-framework-repair/{rel}" for rel in (
                "README.md", "core.mjs", "core.test.mjs", "index.mjs",
                "index.test.mjs", "install.mjs", "install.test.mjs",
                "integration.test.mjs")
        })
        component = _component(manifest, "dsh-framework-repair")
        reasons = {item["path"]: item["reason"] for item in component["excluded"]}
        self.assertEqual(reasons["install/dsh-framework-repair/notes.txt"],
                         "not-whitelisted")
        self.assertEqual(reasons["install/dsh-framework-repair/acceptance.json"],
                         "runtime-acceptance")
        self.assertEqual(reasons["install/dsh-framework-repair/loaded.json"],
                         "runtime-output")
        self.assertEqual(reasons["install/dsh-framework-repair/bundle.tgz"],
                         "artifact")
        for directory in ("releases/", "archive/", "node_modules/"):
            entry = reasons[f"install/dsh-framework-repair/{directory}"]
            self.assertEqual(entry, "excluded-directory")
        self.assertEqual(manifest["summary"]["excluded_files"], 7)
        self.assertFalse((Path(self.tmp.name) / "out").exists(), "dry-run 不许建目标")

    def test_secret_hit_blocks_file_and_does_not_leak_value(self):
        token = "KGAT_" + "abcdefghijklmnop123456"
        _write_framework(self.src, f"const token = '{token}'\n")
        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out", apply=True)
        manifest = result["manifest"]
        blocked = [item for item in manifest["files"] if item["status"] == "blocked"]
        self.assertEqual([item["path"] for item in blocked],
                         ["install/dsh-framework-repair/core.mjs"])
        self.assertEqual(blocked[0]["reason"], "secret-pattern")
        self.assertIn("secret_patterns", blocked[0]["detail"])
        self.assertNotIn(token, json.dumps(manifest, ensure_ascii=False))
        self.assertNotIn(token, (Path(self.tmp.name) / "out/MANIFEST.json")
                         .read_text(encoding="utf-8"))
        self.assertNotIn(token, (Path(self.tmp.name) / "out/README.md")
                         .read_text(encoding="utf-8"))

    def test_real_channel_identity_requires_explicit_conversion(self):
        channel = "oc_" + "a" * 32
        _plugin_file(self.src, "dsh-goal-observer", "continuable-observer.mjs",
                     f"const chat = '{channel}'\n")
        _plugin_file(self.src, "dsh-goal-observer", "README.md", "# goal\n")

        plain = export_snapshot(self.src, dest=Path(self.tmp.name) / "plain", apply=False)
        blocked = [item for item in plain["manifest"]["files"]
                   if item["status"] == "blocked"]
        self.assertEqual(blocked[0]["reason"], "private-channel-identity")
        self.assertNotIn(channel, json.dumps(plain["manifest"], ensure_ascii=False))

        converted = export_snapshot(
            self.src, dest=Path(self.tmp.name) / "converted", apply=True,
            convert_channel_id=True)
        core = self.src / "install/dsh-goal-observer/continuable-observer.mjs"
        exported = (Path(self.tmp.name) / "converted/dsh-goal-observer"
                    / "continuable-observer.mjs").read_text(encoding="utf-8")
        self.assertIn("<PRIVATE_CHANNEL_ID>", exported)
        self.assertNotIn(channel, exported)
        self.assertNotIn(channel, json.dumps(converted["manifest"], ensure_ascii=False))
        conversion = [item for item in converted["manifest"]["conversions"]
                      if item["path"].endswith("continuable-observer.mjs")]
        self.assertEqual(conversion[0]["kind"], "channel-id")
        self.assertEqual(conversion[0]["count"], 1)
        self.assertTrue(_private_free(exported))
        self.assertFalse(core.read_bytes().endswith(b"<PRIVATE_CHANNEL_ID>"))
        readme = (Path(self.tmp.name) / "converted/README.md").read_text(
            encoding="utf-8")
        self.assertIn("--convert-channel-id", readme)
        self.assertIn("新的空目录", readme)

    def test_root_and_session_are_parameterized_and_export_is_private_free(self):
        session = "session-" + "11111111-2222-3333-4444-555555555555"
        root = str(self.src).replace("\\", "/")
        text = (
            f"// GENERATED-BY: {session}\n"
            f"const root = '{root}'\n"
            f"const name = '{FIXTURE}'\n"
        )
        _write_framework(self.src, text)
        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out", apply=True)
        exported = (Path(self.tmp.name) / "out/dsh-framework-repair/core.mjs"
                    ).read_text(encoding="utf-8")
        self.assertIn("session-<UUID>", exported)
        self.assertIn("<WORKSPACE_ROOT>", exported)
        self.assertIn("<WORKSPACE_NAME>", exported)
        self.assertNotIn(session, exported)
        self.assertNotIn(root, exported)
        self.assertTrue(_private_free(exported))
        kinds = {item["kind"] for item in result["manifest"]["conversions"]}
        self.assertTrue({"uuid", "workspace-root", "workspace-name"} <= kinds)
        dumped = json.dumps(result["manifest"], ensure_ascii=False)
        self.assertNotIn(root, dumped)
        self.assertNotIn(session, dumped)

    def test_sha_consistency_and_dry_run_matches_apply(self):
        _all_framework(self.src)
        out = Path(self.tmp.name) / "out"
        dry = export_snapshot(self.src, dest=out, apply=False,
                              only=["dsh-framework-repair"])["manifest"]
        applied = export_snapshot(self.src, dest=out, apply=True,
                                  only=["dsh-framework-repair"])["manifest"]
        self.assertTrue(out.is_dir())
        dry_items = {item["path"]: item for item in dry["files"]
                     if item["status"] == "included"}
        for item in applied["files"]:
            if item["status"] != "included":
                continue
            path = out / item["export_path"]
            actual = path.read_bytes()
            self.assertEqual(item["export_sha256"],
                             hashlib.sha256(actual).hexdigest())
            source = (self.src / item["path"]).read_bytes()
            self.assertEqual(item["source_sha256"],
                             hashlib.sha256(source).hexdigest())
            self.assertEqual(dry_items[item["path"]]["source_sha256"],
                             item["source_sha256"])
            self.assertEqual(dry_items[item["path"]]["export_sha256"],
                             item["export_sha256"])
            # 无转换文件必须保持源字节一致。
            if not item["transformations"]:
                self.assertEqual(item["source_sha256"], item["export_sha256"])
        self.assertTrue((out / "MANIFEST.json").is_file())
        self.assertTrue((out / "README.md").is_file())
        self.assertIn("--strict", (out / "README.md").read_text(encoding="utf-8"))

    def test_no_apply_never_writes_and_destination_is_never_cleaned(self):
        _write_framework(self.src)
        out = Path(self.tmp.name) / "out"
        export_snapshot(self.src, dest=out, apply=False)
        self.assertFalse(out.exists())

        out.mkdir()
        sentinel = out / "sentinel.txt"
        sentinel.write_text("keep me\n", encoding="utf-8")
        with self.assertRaisesRegex(ExportError, "不自动清理"):
            export_snapshot(self.src, dest=out, apply=True)
        self.assertEqual(sentinel.read_text(encoding="utf-8"), "keep me\n")
        self.assertEqual([p.name for p in out.iterdir()], ["sentinel.txt"])

    def test_missing_whitelist_entries_are_recorded_not_invented(self):
        _write_framework(self.src)
        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out",
                                 apply=False)
        manifest = result["manifest"]
        component = _component(manifest, "dsh-framework-repair")
        self.assertEqual(len(component["missing"]), 6)
        self.assertTrue(all(item["reason"] == "whitelist-entry-not-found"
                            for item in component["missing"]))
        self.assertFalse(manifest["summary"]["complete"])

    def test_test_sentinel_and_machine_names_are_neutralized_with_records(self):
        sentinel = "secret: 'must-not-be-recorded'"
        machine = "008" + "机"
        _plugin_file(self.src, "dsh-work-round", "index.test.mjs",
                     f"const config = {{ {sentinel} }}\n")
        _plugin_file(self.src, "dsh-work-round", "core.mjs", "// core\n")
        _plugin_file(self.src, "dsh-status-review", "operation-guard.test.mjs",
                     f"const host = '{machine}'\n")
        _plugin_file(self.src, "dsh-status-review", "core.mjs", "// core\n")

        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out",
                                 apply=True)
        manifest = result["manifest"]
        self.assertEqual(manifest["summary"]["blocked"], 0)
        work = (Path(self.tmp.name) / "out/dsh-work-round/index.test.mjs"
                ).read_text(encoding="utf-8")
        status = (Path(self.tmp.name) / "out/dsh-status-review/operation-guard.test.mjs"
                  ).read_text(encoding="utf-8")
        self.assertNotIn("must-not-be-recorded", work)
        self.assertIn("secret: '<redacted>'", work)
        self.assertNotIn(machine, status)
        self.assertIn("M1机", status)
        kinds = [item["kind"] for item in manifest["conversions"]]
        self.assertIn("test-sentinel-secret", kinds)
        self.assertIn("machine-name-fixture", kinds)
        self.assertTrue(_private_free(work))
        self.assertTrue(_private_free(status))

    def test_crlf_source_is_exported_as_lf_with_consistent_manifest(self):
        core = self.src / "install/dsh-framework-repair/core.mjs"
        core.parent.mkdir(parents=True)
        raw = b"export const a = 1\r\nexport const b = 2\r\n"
        core.write_bytes(raw)
        _plugin_file(self.src, "dsh-framework-repair", "README.md",
                     "# framework fixture\n")

        out = Path(self.tmp.name) / "out"
        result = export_snapshot(self.src, dest=out, apply=True,
                                 only=["dsh-framework-repair"])
        expected = b"export const a = 1\nexport const b = 2\n"
        actual = (out / "dsh-framework-repair/core.mjs").read_bytes()
        self.assertEqual(actual, expected)
        self.assertNotIn(b"\r\n", actual)

        item = next(entry for entry in result["manifest"]["files"]
                    if entry["path"] == "install/dsh-framework-repair/core.mjs")
        self.assertEqual(item["source_sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(item["export_sha256"], hashlib.sha256(expected).hexdigest())
        self.assertEqual(item["bytes"], len(expected))
        kinds = {entry["kind"]: entry for entry in item["transformations"]}
        self.assertEqual(kinds["line-ending-normalization"]["count"], 2)
        self.assertEqual(kinds["line-ending-normalization"]["replacement"], "LF")

        self.assertNotIn(b"\r\n", (out / "README.md").read_bytes())
        self.assertNotIn(b"\r\n", (out / "MANIFEST.json").read_bytes())

    def test_strict_refuses_incomplete_snapshot(self):
        token = "KGAT_" + "abcdefghijklmnop123456"
        _write_framework(self.src, f"const token = '{token}'\n")
        out = Path(self.tmp.name) / "out"
        with self.assertRaisesRegex(ExportError, "strict"):
            export_snapshot(self.src, dest=out, apply=True, strict=True)
        self.assertFalse(out.exists())

    def test_dependencies_are_reported(self):
        _write_framework(
            self.src,
            "import {x} from './helper.mjs'\n"
            "import y from '@deepseek-ai/dsh-goal'\n"
            "import fs from 'node:fs'\n"
            "const v = process.env.DSH_TEST_VALUE\n",
        )
        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out",
                                 apply=False)
        deps = _component(result["manifest"],
                          "dsh-framework-repair")["dependencies"]
        self.assertIn("node:fs", deps["builtin"])
        self.assertIn("@deepseek-ai/dsh-goal", deps["host"])
        self.assertIn("DSH_TEST_VALUE", deps["env"])
        self.assertIn("helper.mjs", " ".join(deps["unresolved_local"]))

    def test_bare_uuid_message_id_and_machine_paths_are_neutralized(self):
        bare_uuid = "2890abcd" + "-" + "1111-2222-3333-" + "444444444444"
        message_id = "om_" + "x" + "a" * 31
        python313 = "C:" + "\\" + "Python313" + "\\" + "python.exe"
        dsh_docs = ("C:" + "\\" + "Program Files" + "\\" + "dsh"
                    + "\\" + "docs" + "\\" + "note.md")
        _write_framework(
            self.src,
            "const child = '" + bare_uuid + "'\n"
            "const receipt = '" + message_id + "'\n"
            "const fallback = '" + python313 + "'\n"
            "const doc = '" + dsh_docs + "'\n",
        )
        result = export_snapshot(self.src, dest=Path(self.tmp.name) / "out",
                                 apply=True)
        exported = (Path(self.tmp.name) / "out/dsh-framework-repair/core.mjs"
                    ).read_text(encoding="utf-8")
        self.assertIn("<UUID>", exported)
        self.assertIn("om_<redacted>", exported)
        self.assertIn("<LOCAL_ROOT>", exported)
        self.assertNotIn(bare_uuid, exported)
        self.assertNotIn(message_id, exported)
        self.assertNotIn("Python313", exported)
        self.assertNotIn("Program Files", exported)
        self.assertTrue(_private_free(exported))
        kinds = {item["kind"] for item in result["manifest"]["conversions"]}
        self.assertTrue({"uuid", "message-id", "local-python-root",
                         "local-program-root"} <= kinds)
        self.assertNotIn(bare_uuid, json.dumps(result["manifest"], ensure_ascii=False))
        self.assertNotIn(message_id, json.dumps(result["manifest"], ensure_ascii=False))

    def test_source_symlink_outside_component_is_rejected(self):
        outside = Path(self.tmp.name) / "outside.mjs"
        outside.write_text("export const stolen = 1\n", encoding="utf-8")
        link = self.src / "install/dsh-framework-repair/core.mjs"
        link.parent.mkdir(parents=True)
        try:
            os.symlink(outside, link)
        except OSError as exc:  # pragma: no cover - 取决于机器权限
            self.skipTest(f"当前环境不能创建 symlink：{exc}")

        out = Path(self.tmp.name) / "out"
        with self.assertRaisesRegex(ExportError, "解析到组件外"):
            export_snapshot(self.src, dest=out, apply=True)
        self.assertFalse(out.exists())

    def test_destination_symlink_and_linked_ancestor_are_rejected(self):
        _write_framework(self.src)
        real = Path(self.tmp.name) / "real"
        real.mkdir()
        out = Path(self.tmp.name) / "out"
        try:
            os.symlink(real, out, target_is_directory=True)
        except OSError as exc:  # pragma: no cover - 取决于机器权限
            self.skipTest(f"当前环境不能创建 symlink：{exc}")

        with self.assertRaisesRegex(ExportError, "symlink"):
            export_snapshot(self.src, dest=out, apply=True)
        self.assertEqual(list(real.iterdir()), [])

        linked = Path(self.tmp.name) / "linked"
        os.symlink(real, linked, target_is_directory=True)
        nested = linked / "out"
        with self.assertRaisesRegex(ExportError, "祖先"):
            export_snapshot(self.src, dest=nested, apply=True)

    def test_cli_exit_codes_are_explicit(self):
        _all_framework(self.src)
        ok = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(TOOL),
             "--src", str(self.src), "--only", "dsh-framework-repair"],
            cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=120, stdin=subprocess.DEVNULL,
        )
        self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
        self.assertIn("将导出", ok.stdout)

        token = "KGAT_" + "abcdefghijklmnop123456"
        _write_framework(self.src, f"const token = '{token}'\n")
        partial = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(TOOL),
             "--src", str(self.src), "--only", "dsh-framework-repair"],
            cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=120, stdin=subprocess.DEVNULL,
        )
        self.assertEqual(partial.returncode, 2, partial.stdout + partial.stderr)
        self.assertIn("blocked=1", partial.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
