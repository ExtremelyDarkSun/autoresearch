# GENERATED-BY: agent implementation, 2026-12-04 +08:00
# LAST-EDIT: 2026-12-04 +08:00
# PURPOSE: 验证派生清单的生成/只读校验边界：原 MANIFEST 不可改、当前字节必须对上、新变更必须红、excluded 语义保留。
# ORIGIN: tools/check_dsh_overlay_manifest.py 首版；format1 快照的 export_path/export_sha256/excluded 口径。
# CUMULATIVE-DELTA: 首版。合成夹具，不读真实快照、不联网、不写仓库目标。
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from tools.check_dsh_overlay_manifest import (
    OverlayError,
    _entries_digest,
    _summarize,
    check,
    generate,
)

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools" / "check_dsh_overlay_manifest.py"
COMPONENT = "alpha"

KEEP_TEXT = "export const keep = 1\n"
PATCH_TEXT = "export const value = 1\n"


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _put(path: Path, text: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.encode("utf-8"))
    return path


def _file_entry(rel: str, text: str) -> dict:
    sha = _sha256(text)
    return {
        "path": f"install/{COMPONENT}/{rel}",
        "export_path": f"{COMPONENT}/{rel}",
        "status": "included",
        "source_sha256": sha,
        "export_sha256": sha,
        "bytes": len(text.encode("utf-8")),
        "transformations": [],
        "scan": {"secret_patterns": [], "private_labels": []},
    }


def _base_manifest(entries: list, excluded: list | None = None) -> dict:
    excluded = excluded or []
    return {
        "format": 1,
        "kind": "dsh-host-source-snapshot",
        "generated_at_utc": "2026-01-01T00:00:00Z",
        "deployable": False,
        "portable": False,
        "status": "source-only",
        "note": "源快照，未部署。",
        "snapshot_id": "a" * 64,
        "components": [
            {
                "component": COMPONENT,
                "source_component": f"install/{COMPONENT}",
                "source_revision": "b" * 64,
                "version": None,
                "files": entries,
                "blocked": [],
                "missing": [],
                "excluded": excluded,
                "dependencies": {},
            }
        ],
        "files": entries,
        "conversions": [],
        "summary": {
            "whitelisted": len(entries),
            "included": len(entries),
            "blocked": 0,
            "missing": 0,
            "excluded_files": 0,
            "components_with_blockers": [],
            "complete": True,
        },
    }


EXCLUDED = [
    {"path": f"install/{COMPONENT}/archive/", "reason": "excluded-directory",
     "files": 3},
    {"path": f"install/{COMPONENT}/notes.log", "reason": "artifact"},
]


class OverlayFixture:
    """最小 format1 快照：一个未改文件、一个将被补丁的文件、原 excluded 记录。"""

    def __init__(self, root: Path):
        self.root = root
        self.snapshot = root / "dsh-source"
        self.base = self.snapshot / "MANIFEST.json"
        self.overlay = self.snapshot / "LOCAL_OVERLAYS.json"
        self.keep = _put(self.snapshot / COMPONENT / "keep.mjs", KEEP_TEXT)
        self.patched = _put(self.snapshot / COMPONENT / "patched.mjs", PATCH_TEXT)
        manifest = _base_manifest(
            [_file_entry("keep.mjs", KEEP_TEXT),
             _file_entry("patched.mjs", PATCH_TEXT)],
            EXCLUDED,
        )
        self.base.write_bytes(
            (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        # 导出之后的本地修复：同长度改字节，证明「文件在」不算完整。
        _put(self.patched, "export const value = 2\n")
        # 导出之后新增（原 MANIFEST 没有这条）。
        self.added = _put(self.snapshot / COMPONENT / "added.mjs",
                          "export const added = true\n")

    def generate(self) -> dict:
        return generate(snapshot=self.snapshot, output=self.overlay)

    def check(self) -> dict:
        return check(snapshot=self.snapshot)

    def load_overlay(self) -> dict:
        return json.loads(self.overlay.read_text(encoding="utf-8"))

    def forge(self, mutate) -> None:
        """改派生清单后把自身摘要/计数补齐，让被检验的只剩目标缺陷。"""
        overlay = self.load_overlay()
        mutate(overlay)
        overlay["entries_sha256"] = _entries_digest(overlay["entries"])
        overlay["summary"] = _summarize(
            overlay["entries"], overlay["base"]["included"])
        self.overlay.write_text(
            json.dumps(overlay, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8")

    def entry(self, overlay: dict, rel: str) -> dict:
        return next(item for item in overlay["entries"]
                    if item["export_path"] == rel)


def _snapshot_listing(snapshot: Path) -> list:
    return sorted(p.relative_to(snapshot).as_posix()
                  for p in snapshot.rglob("*") if p.is_file())


class OverlayManifestTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.fixture = OverlayFixture(Path(self.tmp.name))

    def test_generate_then_read_only_check_is_green(self):
        before = _snapshot_listing(self.fixture.snapshot)
        outcome = self.fixture.generate()
        self.assertEqual(outcome["summary"]["unchanged"], 1)
        self.assertEqual(outcome["summary"]["modified"], 1)
        self.assertEqual(outcome["summary"]["added"], 1)
        self.assertEqual(outcome["summary"]["deleted"], 0)
        self.assertTrue(self.fixture.overlay.is_file())

        listing = _snapshot_listing(self.fixture.snapshot)
        result = self.fixture.check()
        self.assertTrue(result["ok"], result["errors"])
        self.assertEqual(result["counts"]["total"], 3)
        self.assertEqual(result["changes"], [f"{COMPONENT}/patched.mjs"])
        self.assertEqual(result["added"], [f"{COMPONENT}/added.mjs"])
        # 只读：校验前后磁盘文件集合不变。
        self.assertEqual(_snapshot_listing(self.fixture.snapshot), listing)
        self.assertIn(f"{COMPONENT}/keep.mjs", before + listing)

    def test_overlay_records_base_and_current_and_base_manifest_sha(self):
        self.fixture.generate()
        overlay = self.fixture.load_overlay()
        base_raw = self.fixture.base.read_bytes()
        self.assertEqual(overlay["base"]["manifest_sha256"],
                         hashlib.sha256(base_raw).hexdigest())
        self.assertEqual(overlay["base"]["status"], "source-only")
        self.assertIs(overlay["base"]["deployable"], False)
        self.assertIs(overlay["base"]["portable"], False)
        self.assertEqual(overlay["base"]["included"], 2)
        patched = self.fixture.entry(overlay, f"{COMPONENT}/patched.mjs")
        self.assertEqual(patched["state"], "modified")
        self.assertEqual(patched["base"]["export_sha256"], _sha256(PATCH_TEXT))
        self.assertEqual(patched["current"]["sha256"],
                         _sha256("export const value = 2\n"))
        added = self.fixture.entry(overlay, f"{COMPONENT}/added.mjs")
        self.assertEqual(added["state"], "added")
        self.assertIsNone(added["base"])
        unchanged = self.fixture.entry(overlay, f"{COMPONENT}/keep.mjs")
        self.assertEqual(unchanged["state"], "unchanged")
        self.assertEqual(unchanged["base"]["export_sha256"],
                         unchanged["current"]["sha256"])

    def test_check_red_when_current_file_changes_same_length(self):
        self.fixture.generate()
        _put(self.fixture.keep, "export const keep = 9\n")  # 长度不变
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any(f"{COMPONENT}/keep.mjs" in line and "当前字节" in line
                            for line in result["errors"]), result["errors"])

    def test_check_red_when_new_source_file_is_not_registered(self):
        self.fixture.generate()
        _put(self.fixture.snapshot / COMPONENT / "late.mjs", "export const late = 1\n")
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("未登记" in line and "late.mjs" in line
                            for line in result["errors"]), result["errors"])

    def test_check_red_when_declared_file_disappears(self):
        self.fixture.generate()
        self.fixture.keep.unlink()
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("keep.mjs" in line and "没有" in line
                            for line in result["errors"]), result["errors"])

    def test_deleted_is_recorded_not_silently_dropped(self):
        self.fixture.generate()
        original_base = self.fixture.base.read_bytes()
        self.fixture.keep.unlink()
        self.fixture.generate()
        overlay = self.fixture.load_overlay()
        entry = self.fixture.entry(overlay, f"{COMPONENT}/keep.mjs")
        self.assertEqual(entry["state"], "deleted")
        self.assertIsNone(entry["current"])
        self.assertEqual(entry["base"]["export_sha256"], _sha256(KEEP_TEXT))
        self.assertTrue(self.fixture.check()["ok"])
        self.assertEqual(self.fixture.base.read_bytes(), original_base)

    def test_check_red_when_overlay_entry_edited_without_digest(self):
        self.fixture.generate()
        overlay = self.fixture.load_overlay()
        self.fixture.entry(overlay, f"{COMPONENT}/patched.mjs")["current"]["sha256"] = \
            "0" * 64
        self.fixture.overlay.write_text(
            json.dumps(overlay, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8")
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("entries_sha256" in line for line in result["errors"]),
                        result["errors"])

    def test_check_red_when_overlay_entry_self_consistent_but_wrong(self):
        def mutate(overlay):
            self.fixture.entry(overlay, f"{COMPONENT}/patched.mjs")["current"] = {
                "sha256": "1" * 64, "bytes": 24}

        self.fixture.generate()
        self.fixture.forge(mutate)
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("当前字节" in line and "patched.mjs" in line
                            for line in result["errors"]), result["errors"])

    def test_check_red_when_base_manifest_bytes_change(self):
        self.fixture.generate()
        with self.fixture.base.open("ab") as handle:
            handle.write(b"\n")
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("manifest_sha256" in line for line in result["errors"]),
                        result["errors"])

    def test_check_red_when_source_only_status_is_rewritten(self):
        manifest = json.loads(self.fixture.base.read_text(encoding="utf-8"))
        manifest["status"] = "deployed"
        manifest["deployable"] = True
        self.fixture.base.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8")
        self.fixture.generate()  # 用被改过的原 MANIFEST 生成，绑定会跟着变
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("portable=false" in line or "source-only" in line
                            for line in result["errors"]), result["errors"])

    def test_base_manifest_hash_cannot_be_zeroed(self):
        def mutate(overlay):
            entry = self.fixture.entry(overlay, f"{COMPONENT}/patched.mjs")
            entry["base"]["export_sha256"] = "0" * 64

        self.fixture.generate()
        self.fixture.forge(mutate)
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("源 hash 不能捏造" in line for line in result["errors"]),
                        result["errors"])

    def test_unsafe_entry_paths_are_rejected(self):
        cases = {
            "traversal": "../../escape.mjs",
            "absolute": "/escape.mjs",
            "backslash": "alpha\\..\\escape.mjs",
            "unknown-component": "beta/escape.mjs",
        }
        self.fixture.generate()
        good = self.fixture.load_overlay()
        for label, path in cases.items():
            forged = json.loads(json.dumps(good))
            forged["entries"].append({
                "export_path": path,
                "state": "added",
                "base": None,
                "current": {"sha256": "2" * 64, "bytes": 3},
            })
            forged["entries_sha256"] = _entries_digest(forged["entries"])
            forged["summary"] = _summarize(forged["entries"], 2)
            self.fixture.overlay.write_text(
                json.dumps(forged, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8")
            result = self.fixture.check()
            self.assertFalse(result["ok"], label)
            self.assertTrue(any("export_path" in line for line in result["errors"]),
                            f"{label}: {result['errors']}")

    def test_symlink_inside_component_is_red(self):
        outside = Path(self.tmp.name) / "outside.mjs"
        _put(outside, "export const stolen = 1\n")
        self.fixture.generate()
        self.fixture.keep.unlink()
        try:
            os.symlink(outside, self.fixture.keep)
        except (OSError, NotImplementedError) as exc:  # pragma: no cover - 平台权限
            self.skipTest(f"当前环境不能创建 symlink：{exc.__class__.__name__}")
        result = self.fixture.check()
        self.assertFalse(result["ok"])
        self.assertTrue(any("symlink" in line or "链接" in line
                            for line in result["errors"]), result["errors"])

    def test_excluded_paths_are_ignored_and_need_not_exist(self):
        self.fixture.generate()
        component = self.fixture.snapshot / COMPONENT
        _put(component / "archive" / "old.mjs", "export const old = 1\n")
        _put(component / "temp" / "scratch.mjs", "export const s = 1\n")
        _put(component / "notes.log", "log line\n")
        _put(component / ".env", "TOKEN=placeholder\n")
        _put(component / "build" / "bundle.mjs", "export const b = 1\n")
        result = self.fixture.check()
        self.assertTrue(result["ok"], result["errors"])
        # 原 excluded 目录本就不存在，也不要求它存在。
        self.assertFalse((component / "releases").exists())
        overlay = self.fixture.load_overlay()
        self.assertIn(f"{COMPONENT}/archive",
                      overlay["scope"]["excluded_directories"])
        self.assertIn(f"{COMPONENT}/notes.log",
                      overlay["scope"]["excluded_files"])

    def test_generate_refuses_to_write_base_or_readme(self):
        original_base = self.fixture.base.read_bytes()
        with self.assertRaisesRegex(OverlayError, "MANIFEST"):
            generate(snapshot=self.fixture.snapshot, output=self.fixture.base)
        self.assertEqual(self.fixture.base.read_bytes(), original_base)

        readme = _put(self.fixture.snapshot / "README.md", "# snapshot\n")
        readme_bytes = readme.read_bytes()
        with self.assertRaisesRegex(OverlayError, "README"):
            generate(snapshot=self.fixture.snapshot, output=readme)
        self.assertEqual(readme.read_bytes(), readme_bytes)

        foreign = _put(self.fixture.snapshot / "other.json", "{}\n")
        with self.assertRaisesRegex(OverlayError, "拒绝覆盖"):
            generate(snapshot=self.fixture.snapshot, output=foreign)
        self.assertEqual(foreign.read_text(encoding="utf-8"), "{}\n")

        outside = Path(self.tmp.name) / "elsewhere.json"
        with self.assertRaisesRegex(OverlayError, "快照目录内"):
            generate(snapshot=self.fixture.snapshot, output=outside)
        self.assertFalse(outside.exists())

        with self.assertRaisesRegex(OverlayError, "显式 --output"):
            generate(snapshot=self.fixture.snapshot)
        self.assertFalse((self.fixture.snapshot / "LOCAL_OVERLAYS.json").exists())

    def test_cli_exit_codes(self):
        base = [sys.executable, "-X", "utf8", "-B", str(TOOL),
                "--snapshot", str(self.fixture.snapshot)]
        generated = subprocess.run(
            base + ["--generate", "--output", str(self.fixture.overlay)],
            cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=180, stdin=subprocess.DEVNULL)
        self.assertEqual(generated.returncode, 0, generated.stdout + generated.stderr)
        self.assertIn("已生成派生清单", generated.stdout)

        kept = subprocess.run(
            base, cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=180, stdin=subprocess.DEVNULL)
        self.assertEqual(kept.returncode, 0, kept.stdout + kept.stderr)
        self.assertIn("结论：绿", kept.stdout)

        _put(self.fixture.snapshot / COMPONENT / "late.mjs", "export const late = 1\n")
        red = subprocess.run(
            base, cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=180, stdin=subprocess.DEVNULL)
        self.assertEqual(red.returncode, 1, red.stdout + red.stderr)
        self.assertIn("结论：红", red.stdout)

        refused = subprocess.run(
            base + ["--generate"], cwd=str(ROOT), capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=180,
            stdin=subprocess.DEVNULL)
        self.assertEqual(refused.returncode, 2, refused.stdout + refused.stderr)
        self.assertIn("拒绝执行", refused.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
