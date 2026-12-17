# GENERATED-BY: installation interface black-box tests, 2026-12-15 +08:00
# LAST-EDIT: 2026-12-17 六组件模式单列未核验的实例索引引用，保留全量检查。此前：2026-12-16 台账写面与固定规则负例。此前： 2026-12-16 合成专题零访问与必需依赖拒绝。此前： 2026-12-16 验证保留外部观察者的显式片段。此前： 2026-12-16 无SDK负例改隔离PATH、清空全部SDK键并mock shutil.which，恢复 dsh.cmd 识别后的 sdk_missing 检测
# PURPOSE: 用隔离临时夹具黑盒验证 install 的中文分层新建、预览只读、重复不覆盖、旧库阻断且数据库/开关零改变、跨根/冲突/链接/保护路径不写、非法参数不先初始化、默认无参数安装、prepare 片段与 probe 边界。
# ORIGIN: 用户要求的统一 install 接口（research.py install、kernel/autoresearch/install_probe.py），复用现有 research.py init/layout-check 与 tools.kaggle_host.prepare。
# CUMULATIVE-DELTA: 六组件模式单列未核验的实例索引引用，保留全量检查。此前：五种合法台账、伪来源与结构损坏。此前： 检查受管边界和默认全量对照。此前： 覆盖六件片段及原工作区字节不变。此前： 首版；2026-12-16 默认无参数用例在临时小框架副本中运行，断言默认工作区只落在副本旁且检查/新建/重复执行正确；--prepare 遇清单 framework_root 跨根必须非零且不生成 out、不改工作区/sdk profile 字节；旧库缺工作轮对象与数据库文件不存在分别断言 database_exists 与 storage_detail.reason；无SDK负例子进程PATH指向空夹具目录并清除 AUTORESEARCH_DSH_ROOT/KAGGLE_DSH_SDK_ROOT/DSH_SDK_ROOT，进程内无SDK解析显式 mock shutil.which 且清空SDK键，保留原失败断言并断言 sdk_missing；全部使用临时目录、合成 SDK 夹具与本机 Python/Node，不联网、不读写真实 profile/SDK/模型、不启动宿主。

"""``research.py install`` 的黑盒安装测试。

只从命令行入口和约定的辅助模块公开函数观察行为；夹具全部建在临时目录。
缺少实现（例如还没有 ``install`` 子命令或 ``install_probe`` 模块）时测试应失败，
不会用 skip 冒充通过。需要 Node 的 prepare 生成器用例若本机确无 Node 会显式 skip
并写明原因，不伪造 ``fragment-ready-not-loaded``。
"""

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
import uuid
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

ENTRY = ROOT / "research.py"
CHINESE_LAYOUT = {
    "topics": "AutoDL实验/实验分析/topics",
    "worktrees": "AutoDL实验/实验分析/worktrees",
    "environments": "AutoDL实验/实验记录/environments",
    "plans": "AutoDL实验/框架/state/plans",
}
CORE_KEYS = (
    "ok", "workspace", "initialized_workspace", "status", "blocker_codes",
    "storage", "host_loaded", "model_behavior_verified",
)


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


def make_sdk(base: Path) -> Path:
    """最小合成 SDK 目录（不是真实 SDK，不启动任何宿主）。"""
    sdk = base / "sdk"
    package = sdk / "packages" / "compaction" / "compaction-basic"
    (package / "lib").mkdir(parents=True)
    (package / "package.json").write_text(
        json.dumps({"name": "@deepseek-ai/dsh-compaction-basic"}) + "\n", encoding="utf-8")
    (package / "lib" / "index.js").write_text(
        "export function runIncrementalCompaction() {}\n", encoding="utf-8")
    return sdk


def copy_minimal_framework(destination: Path) -> Path:
    """复制一个临时小框架副本（不含 Git/测试/历史临时目录），仅供默认路径安装用例。"""
    ignore = shutil.ignore_patterns(
        ".git", "temp", "tests", ".pytest_cache", "__pycache__", "*.pyc", "*.pyo")
    shutil.copytree(ROOT, destination, ignore=ignore)
    return destination


class InstallTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="kaggle-install-test-")
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name).resolve()
        self.home = self.base / "home"
        self.home.mkdir()
        self.isolated_bin = self.base / "isolated-empty-bin"
        self.isolated_bin.mkdir()

    # -- 夹具与调用 ---------------------------------------------------------

    def make_env(self, **extra):
        env = {
            key: value for key, value in os.environ.items()
            if key.upper() not in {
                "AUTORESEARCH_DSH_ROOT", "KAGGLE_DSH_SDK_ROOT", "DSH_SDK_ROOT",
                "DSH_HOME", "DSH_PROFILE_DIR", "DSH_PROFILE", "PYTHONPATH",
            }
        }
        env["HOME"] = str(self.home)
        env["USERPROFILE"] = str(self.home)
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        for key, value in extra.items():
            for existing in [name for name in env if name.upper() == key.upper()]:
                env.pop(existing, None)
            if value is not None:
                env[key] = value
        return env

    def run_install(self, args, *, env=None, cwd=None, json_output=True, entry=ENTRY):
        proc = subprocess.run(
            [sys.executable, "-X", "utf8", "-B", str(entry), "install", *map(str, args)],
            cwd=str(cwd or self.base), env=env if env is not None else self.make_env(),
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            timeout=180,
        )
        text = proc.stdout.decode("utf-8", errors="replace")
        error = proc.stderr.decode("utf-8", errors="replace")
        if not json_output:
            return proc, None
        try:
            data = json.loads(text)
        except ValueError:
            self.fail(
                f"install 必须输出统一 JSON（exit={proc.returncode}）: "
                f"stdout={text!r}; stderr={error!r}")
        self.assertIsInstance(data, dict)
        return proc, data

    def assert_core(self, data, workspace, *, initialized):
        for key in CORE_KEYS:
            self.assertIn(key, data, f"统一 JSON 缺字段 {key}: {data}")
        self.assertEqual(Path(data["workspace"]), Path(workspace).resolve())
        self.assertIsInstance(data["initialized_workspace"], bool)
        self.assertEqual(data["initialized_workspace"], initialized)
        self.assertIsInstance(data["blocker_codes"], list)
        self.assertEqual(data["host_loaded"], "unverified")
        self.assertIs(data["model_behavior_verified"], False)

    def make_workspace(self, name="ws"):
        workspace = self.base / name
        proc, data = self.run_install(["--workspace", workspace])
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        return workspace

    def assert_chinese_layered(self, workspace):
        workspace = Path(workspace)
        for relative in CHINESE_LAYOUT.values():
            self.assertTrue((workspace / relative).is_dir(), relative)
        marker = json.loads(
            (workspace / ".autoresearch/workspace-layout.json").read_text(encoding="utf-8"))
        self.assertEqual(marker["directories"], CHINESE_LAYOUT)
        self.assertTrue((workspace / "AGENTS.md").is_file())
        self.assertTrue((workspace / ".autoresearch/layout-manifest.json").is_file())
        self.assertTrue((workspace / ".autoresearch/runtime.sqlite3").is_file())

    # -- 本地新建与预览 -----------------------------------------------------

    def test_local_install_creates_chinese_layered_workspace_without_node_or_sdk(self):
        empty_bin = self.base / "empty-bin"
        empty_bin.mkdir()
        ws = self.base / "rel-ws"
        env = self.make_env(PATH=str(empty_bin))
        proc, data = self.run_install(
            ["--workspace", "rel-ws"], cwd=self.base, env=env)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "workspace-ready")
        self.assertEqual(data["blocker_codes"], [])
        self.assertEqual(data["storage"], "ready")
        self.assert_core(data, ws, initialized=True)
        self.assert_chinese_layered(ws)

    def test_check_preview_reports_would_initialize_and_never_writes(self):
        empty_bin = self.base / "empty-bin"
        empty_bin.mkdir()
        env = self.make_env(PATH=str(empty_bin))
        preview = self.base / "preview-ws"
        proc, data = self.run_install(
            ["--check", "--workspace", preview], env=env)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "would-initialize")
        self.assertEqual(data["blocker_codes"], [])
        self.assert_core(data, preview, initialized=False)
        self.assertFalse(preview.exists())

        ws = self.make_workspace("ready-ws")
        before = snapshot(ws)
        proc, data = self.run_install(["--check", "--workspace", ws], env=env)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "workspace-ready")
        self.assert_core(data, ws, initialized=False)
        self.assertEqual(snapshot(ws), before)

    def test_repeat_install_does_not_overwrite_existing_workspace(self):
        ws = self.make_workspace()
        sentinel = ws / "keep-me.txt"
        sentinel.write_text("原样保留\n", encoding="utf-8")
        agents = ws / "AGENTS.md"
        agents.write_text(agents.read_text(encoding="utf-8") + "\n<!-- local keep -->\n",
                          encoding="utf-8")
        before = snapshot(ws)

        proc, data = self.run_install(["--workspace", ws])
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "workspace-ready")
        self.assert_core(data, ws, initialized=False)
        self.assertEqual(snapshot(ws), before)
        self.assertEqual(sentinel.read_text(encoding="utf-8"), "原样保留\n")
        self.assertIn("local keep", agents.read_text(encoding="utf-8"))

    def test_default_no_argument_install_check_new_and_repeat_stay_beside_temp_framework_copy(self):
        framework = copy_minimal_framework(self.base / "framework-copy")
        entry = framework / "research.py"
        default_ws = (framework.parent / "kaggle-ws").resolve()
        actual_sibling = (ROOT.parent / "kaggle-ws").resolve()
        actual_before = actual_sibling.exists()
        empty_bin = self.base / "empty-bin"
        empty_bin.mkdir()
        env = self.make_env(PATH=str(empty_bin))

        proc, data = self.run_install(["--check"], env=env, cwd=self.base, entry=entry)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "would-initialize")
        self.assertEqual(data["blocker_codes"], [])
        self.assertEqual(Path(data["workspace"]), default_ws)
        self.assertFalse(default_ws.exists())
        self.assertNotEqual(default_ws, actual_sibling)
        self.assertFalse(default_ws.is_relative_to(ROOT.resolve()))

        proc, data = self.run_install([], env=env, cwd=self.base, entry=entry)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "workspace-ready")
        self.assertEqual(data["storage"], "ready")
        self.assertEqual(Path(data["workspace"]), default_ws)
        self.assert_core(data, default_ws, initialized=True)
        self.assert_chinese_layered(default_ws)

        before = snapshot(default_ws)
        proc, data = self.run_install([], env=env, cwd=self.base, entry=entry)
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "workspace-ready")
        self.assert_core(data, default_ws, initialized=False)
        self.assertEqual(snapshot(default_ws), before)
        self.assertEqual(actual_sibling.exists(), actual_before)

    # -- 旧库、缺库与阻断不写 -----------------------------------------------

    def test_legacy_database_without_work_round_objects_is_blocked_and_unchanged(self):
        from kernel.autoresearch.runtime.topics import _SCHEMA as TOPIC_SCHEMA

        ws = self.make_workspace()
        legacy = self.base / "legacy-seed.sqlite3"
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
            conn.commit()
        finally:
            conn.close()
        database = ws / ".autoresearch/runtime.sqlite3"
        for suffix in ("-wal", "-shm", "-journal"):
            sidecar = Path(str(database) + suffix)
            if sidecar.exists():
                sidecar.unlink()
        database.write_bytes(legacy.read_bytes())
        switches = ws / ".autoresearch/plugin-switches.json"
        switches.write_text(
            json.dumps({"workspace": {"plan-author": False}}, ensure_ascii=False) + "\n",
            encoding="utf-8")
        before = snapshot(ws)
        database_before = sha(database)
        switches_before = switches.read_bytes()

        for args in (["--check", "--workspace", ws], ["--workspace", ws]):
            proc, data = self.run_install(args)
            self.assertNotEqual(proc.returncode, 0, data)
            self.assertIs(data["ok"], False, data)
            self.assertEqual(data["status"], "blocked")
            self.assertIn("storage_missing", data["blocker_codes"])
            self.assertNotEqual(data["storage"], "ready")
            self.assertIs(data.get("database_exists"), True, data)
            detail = data.get("storage_detail") or {}
            self.assertEqual(detail.get("reason"), "round_objects_missing", data)
            self.assertGreater(detail.get("expected_objects", 0), 0, data)
            self.assertEqual(detail.get("existing_objects"), 0, data)
            self.assertNotEqual(detail.get("reason"), "database_missing", data)
            self.assert_core(data, ws, initialized=False)
            self.assertEqual(snapshot(ws), before)
            self.assertEqual(sha(database), database_before)
            self.assertEqual(switches.read_bytes(), switches_before)

    def test_existing_workspace_without_database_is_blocked_not_reinitialized(self):
        ws = self.make_workspace("no-db-ws")
        database = ws / ".autoresearch/runtime.sqlite3"
        database.unlink()
        before = snapshot(ws)

        proc, data = self.run_install(["--workspace", ws])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(data["status"], "blocked")
        self.assertNotEqual(data["status"], "would-initialize")
        self.assertTrue(data["blocker_codes"])
        self.assertNotEqual(data["storage"], "ready")
        self.assertIs(data.get("database_exists"), False, data)
        detail = data.get("storage_detail") or {}
        self.assertEqual(detail.get("reason"), "database_missing", data)
        self.assertNotEqual(detail.get("reason"), "round_objects_missing", data)
        self.assert_core(data, ws, initialized=False)
        self.assertFalse(database.exists())
        self.assertEqual(snapshot(ws), before)

    # -- 非法参数不先初始化 -------------------------------------------------

    def test_invalid_arguments_never_initialize_workspace_or_out(self):
        sdk = make_sdk(self.base)
        profile = self.base / "sdk-profile"
        profile.mkdir()
        session = "session-" + str(uuid.uuid4())
        prepare_base = [
            "--runtime-root", sdk, "--provider", "fixture", "--model", "offline",
            "--session", session, "--sdk-profile-dir", profile,
        ]
        cases = []
        ws1, out1 = self.base / "bad1-ws", self.base / "bad1-out"
        cases.append(([
            "--check", "--probe", "--workspace", ws1, "--runtime-root", sdk,
        ], ws1, None))
        ws2, out2 = self.base / "bad2-ws", self.base / "bad2-out"
        cases.append(([
            "--check", "--prepare", "--workspace", ws2, "--out", out2, *prepare_base,
        ], ws2, out2))
        ws3, out3 = self.base / "bad3-ws", self.base / "bad3-out"
        cases.append(([
            "--probe", "--prepare", "--workspace", ws3, "--out", out3, *prepare_base,
        ], ws3, out3))
        ws4, out4 = self.base / "bad4-ws", self.base / "bad4-out"
        cases.append(([
            "--prepare", "--workspace", ws4, "--out", out4, "--runtime-root", sdk,
            "--model", "offline", "--session", session, "--sdk-profile-dir", profile,
        ], ws4, out4))
        ws5, out5 = self.base / "bad5-ws", self.base / "bad5-out"
        cases.append(([
            "--prepare", "--workspace", ws5, "--out", out5, "--runtime-root", sdk,
            "--provider", "fixture", "--model", "bad model", "--session", session,
            "--sdk-profile-dir", profile,
        ], ws5, out5))
        ws6, out6 = self.base / "bad6-ws", self.base / "bad6-out"
        cases.append(([
            "--prepare", "--workspace", ws6, "--out", out6, "--runtime-root", sdk,
            "--provider", "fixture", "--model", "offline", "--session", "session-not-uuid",
            "--sdk-profile-dir", profile,
        ], ws6, out6))
        ws7, out7 = self.base / "bad7-ws", self.base / "bad7-out"
        cases.append(([
            "--prepare", "--workspace", ws7, "--out", out7, "--provider", "fixture",
            "--model", "offline", "--session", session, "--sdk-profile-dir", profile,
        ], ws7, out7))

        env = self.make_env(PATH=str(self.isolated_bin))
        for args, workspace, out in cases:
            proc, _ = self.run_install(args, json_output=False, env=env)
            self.assertNotEqual(proc.returncode, 0, args)
            self.assertFalse(Path(workspace).exists(), f"非法参数先初始化了工作区: {args}")
            if out is not None:
                self.assertFalse(Path(out).exists(), f"非法参数先创建了输出目录: {args}")

    # -- 跨根 / 冲突 / 链接 / 保护配置 --------------------------------------

    def test_cross_root_and_non_workspace_conflicts_are_blocked_without_writes(self):
        ws = self.make_workspace("cross-ws")
        manifest = ws / ".autoresearch/layout-manifest.json"
        doc = json.loads(manifest.read_text(encoding="utf-8"))
        doc["framework_root"] = str(self.base / "another-framework")
        manifest.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n",
                            encoding="utf-8")
        before = snapshot(ws)
        proc, data = self.run_install(["--workspace", ws])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(data["status"], "blocked")
        self.assertTrue(data["blocker_codes"])
        self.assert_core(data, ws, initialized=False)
        self.assertEqual(snapshot(ws), before)

        existing = self.base / "existing-not-workspace"
        existing.mkdir()
        (existing / "sentinel.txt").write_text("别动\n", encoding="utf-8")
        before = snapshot(existing)
        proc, data = self.run_install(["--workspace", existing])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(data["status"], "blocked")
        self.assertEqual(snapshot(existing), before)
        self.assertFalse((existing / ".autoresearch").exists())

    def test_prepare_out_conflict_and_protected_out_paths_do_not_write(self):
        sdk = make_sdk(self.base)
        profile = self.base / "sdk-profile"
        profile.mkdir()
        session = "session-" + str(uuid.uuid4())
        common = [
            "--runtime-root", sdk, "--provider", "fixture", "--model", "offline",
            "--session", session, "--sdk-profile-dir", profile,
        ]

        existing_out = self.base / "existing-out"
        existing_out.mkdir()
        (existing_out / "keep.txt").write_text("别动\n", encoding="utf-8")
        before = snapshot(existing_out)
        ws = self.base / "prepare-conflict-ws"
        proc, data = self.run_install([
            "--prepare", "--workspace", ws, "--out", existing_out, *common])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(snapshot(existing_out), before)
        self.assertFalse((existing_out / "fragment.yml").exists())
        self.assertFalse(ws.exists())

        profile_before = snapshot(profile)
        for index, protected_out in enumerate((sdk / "out", profile / "out")):
            workspace = self.base / f"protected-prepare-ws-{index}"
            proc, data = self.run_install([
                "--prepare", "--workspace", workspace, "--out", protected_out, *common])
            self.assertNotEqual(proc.returncode, 0, data)
            self.assertIs(data["ok"], False, data)
            self.assertFalse(workspace.exists())
            self.assertFalse(protected_out.exists())
        self.assertEqual(snapshot(profile), profile_before)

    def test_symlink_paths_and_protected_config_are_never_written(self):
        outside = self.base / "outside"
        outside.mkdir()
        (outside / "keep.txt").write_text("别动\n", encoding="utf-8")
        link = self.base / "ws-link"
        try:
            os.symlink(outside, link, target_is_directory=True)
        except (OSError, NotImplementedError) as exc:
            self.skipTest(f"本机不允许创建目录 symlink，未验证链接路径：{exc}")
        before = snapshot(outside)
        proc, data = self.run_install(["--workspace", link])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(snapshot(outside), before)
        self.assertFalse((outside / ".autoresearch").exists())

        ws = self.make_workspace("db-link-ws")
        database = ws / ".autoresearch/runtime.sqlite3"
        outside_db = self.base / "outside.sqlite3"
        outside_db.write_bytes(b"outside-protected-bytes")
        database.unlink()
        try:
            os.symlink(outside_db, database)
        except (OSError, NotImplementedError) as exc:
            self.skipTest(f"本机不允许创建文件 symlink，未验证链接路径：{exc}")
        ws_before = snapshot(ws)
        outside_before = sha(outside_db)
        proc, data = self.run_install(["--workspace", ws])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(snapshot(ws), ws_before)
        self.assertEqual(sha(outside_db), outside_before)

        dsh_home = self.base / "dsh-home"
        dsh_home.mkdir()
        (dsh_home / "keep.txt").write_text("别动\n", encoding="utf-8")
        profile_dir = self.base / "real-profile-like"
        profile_dir.mkdir()
        (profile_dir / "keep.txt").write_text("别动\n", encoding="utf-8")
        home_dsh = self.home / ".dsh"
        home_dsh.mkdir(parents=True)
        (home_dsh / "keep.txt").write_text("别动\n", encoding="utf-8")
        for root, env_extra in (
            (dsh_home, {"DSH_HOME": str(dsh_home)}),
            (profile_dir, {"DSH_PROFILE_DIR": str(profile_dir)}),
            (home_dsh, {}),
        ):
            workspace = root / "ws"
            before = snapshot(root)
            proc, data = self.run_install(
                ["--workspace", workspace], env=self.make_env(**env_extra))
            self.assertNotEqual(proc.returncode, 0, data)
            self.assertIs(data["ok"], False, data)
            self.assertFalse(workspace.exists())
            self.assertEqual(snapshot(root), before)

    # -- prepare / probe 接口 ----------------------------------------------

    def test_prepare_generates_formal_fragment_with_plugin_controls(self):
        if not shutil.which("node"):
            self.skipTest("本机无 Node.js，未运行 prepare 片段生成器；不伪造片段成功")
        sdk = make_sdk(self.base)
        profile = self.base / "sdk-profile"
        profile.mkdir()
        profile_before = snapshot(profile)
        ws = self.base / "prepare-ws"
        out = self.base / "prepare-out"
        session = "session-" + str(uuid.uuid4())
        proc, data = self.run_install([
            "--prepare", "--workspace", ws, "--runtime-root", sdk,
            "--provider", "fixture", "--model", "offline", "--session", session,
            "--sdk-profile-dir", profile, "--out", out,
        ])
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "fragment-ready-not-loaded")
        self.assertEqual(data["blocker_codes"], [])
        self.assert_core(data, ws, initialized=True)
        self.assert_chinese_layered(ws)
        fragment = out / "fragment.yml"
        self.assertEqual(Path(data["fragment"]), fragment.resolve())
        self.assertEqual(data["fragment_sha256"], sha(fragment))
        self.assertEqual([path.name for path in out.iterdir()], ["fragment.yml"])
        text = fragment.read_text(encoding="utf-8")
        self.assertIn("pluginControls: true", text)
        self.assertEqual(text.count("- insert:"), 1)
        self.assertEqual(snapshot(profile), profile_before)

        before = snapshot(ws)
        companion = self.base / 'keep-out'
        proc, data = self.run_install([
            '--prepare', '--keep-observer', '--workspace', ws, '--runtime-root', sdk,
            '--provider', 'fixture', '--model', 'offline', '--session', session,
            '--sdk-profile-dir', profile, '--out', companion,
        ])
        self.assertEqual(proc.returncode, 0, data)
        text = (companion / 'fragment.yml').read_text(encoding='utf8')
        self.assertIn('externalObserver:', text)
        self.assertNotIn('goal-observer', text)
        self.assertNotIn('self-repair', text)
        self.assertEqual(snapshot(ws), before)
        self.assertEqual(snapshot(profile), profile_before)

        # 不传 --runtime-root 时，显式环境变量 AUTORESEARCH_DSH_ROOT 同样可用。
        ws2 = self.base / "prepare-env-ws"
        out2 = self.base / "prepare-env-out"
        proc, data = self.run_install([
            "--prepare", "--workspace", ws2, "--provider", "fixture",
            "--model", "offline", "--session", session,
            "--sdk-profile-dir", profile, "--out", out2,
        ], env=self.make_env(AUTORESEARCH_DSH_ROOT=str(sdk)))
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "fragment-ready-not-loaded")
        self.assertEqual(Path(data["fragment"]), (out2 / "fragment.yml").resolve())
        self.assertEqual(data["fragment_sha256"], sha(out2 / "fragment.yml"))
        self.assertEqual(snapshot(profile), profile_before)

    def test_companion_scope(self):
        ws, sdk, profile = self.base / 'scoped', make_sdk(self.base), self.base / 'probe-profile'
        profile.mkdir()
        self.assertEqual(self.run_install(['--workspace', ws])[0].returncode, 0)
        topics = ws / CHINESE_LAYOUT['topics']
        sample = topics / 'sealed-fixture' / 'ONLY.md'
        sample.parent.mkdir()
        sample.write_text('[invalid](missing.md)', encoding='utf8')
        (sample.parent / 'context_routes.json').write_text('{}', encoding='utf8')
        # 子进程审计钩子随进程退出，不改父进程；默认检查是正对照。
        script = r"""
import sys, json, os
from pathlib import Path
from kernel.autoresearch import installation, project_layout
root, topics = map(Path, sys.argv[1:3])
seen = []
def audit(event, args):
    if event in ('open','os.scandir') and isinstance(args[0],str) and Path(args[0]).is_relative_to(topics):
        if Path(args[0]) != topics / 'AGENTS.md':
            seen.append([event, args[0]])
sys.addaudithook(audit)
if len(sys.argv) == 3:
    data = project_layout.validate_layout(root)
    assert not data['ok'] and any(e=='open' and p.endswith('ONLY.md') for e,p in seen), seen
else:
    code = installation.main(sys.argv[3:])
    assert not seen, seen
    sys.exit(code)
"""
        cmd = [sys.executable, '-X', 'utf8', '-B', '-c', script, str(ws), str(topics)]
        def check(name, error=None):
            out = self.base / name
            proc = subprocess.run(cmd + ['--prepare', '--keep-observer', '--workspace', str(ws),
                '--runtime-root', str(sdk), '--provider', 'fixture', '--model', 'offline',
                '--session', 'session-'+str(uuid.uuid4()), '--sdk-profile-dir', str(profile),
                '--out', str(out)], cwd=ROOT, capture_output=True, encoding='utf8')
            self.assertNotIn('Traceback', proc.stderr, proc.stderr)
            data = json.loads(proc.stdout)
            if error:
                self.assertNotEqual(proc.returncode, 0, data)
                self.assertIn(error, str(data), data)
                self.assertFalse(out.exists())
            else:
                self.assertEqual(proc.returncode, 0, data)
                self.assertEqual(data['layout_validation_scope'], 'companion')
                self.assertEqual(data['status'], 'fragment-ready-not-loaded')
                self.assertTrue((out / 'fragment.yml').is_file())
            return data
        check('valid')
        subprocess.run(cmd, cwd=ROOT, check=True)
        from kernel.autoresearch import project_layout as layout
        originals = {rel: (ws / rel).read_bytes() for rel in layout._LEDGER_SLOTS}
        table = lambda n: '| ' + ' | '.join(['fixture'] * n) + ' |'
        for rel, original in originals.items():
            path = ws / rel
            lines = original.decode('utf8').splitlines()
            if path.name == 'WAITING.md':
                lines[51] = '### W1 · 临时夹具　状态：等读数　登记：2026-12-16\n- 原因\n- 条件\n- 后续'
            elif path.name == '_INDEX.md':
                lines.insert(16, table(5))
            elif path.name == 'EXPERIMENT_LOG.md':
                lines.extend(['## 会话 001 — 2026-12-16', '仅测试'])
            elif path.name == 'EXPERIMENT_STATUS.md':
                lines.insert(62, table(10))
            else:
                lines.insert(47, table(5))
            path.write_bytes(('\n'.join(lines)+'\n').encode())
        check('valid-ledgers')
        index = topics.parent / '_INDEX.md'
        saved = index.read_bytes()
        def index_ref(target):
            index.write_bytes(saved.replace(b'| fixture |', ('| [reference](<'+target+'>) |').encode(),1))
        index_ref('topics/fixture/UNKNOWN.md')
        diag = check('index-lexical')['layout_diagnostics']
        self.assertEqual(diag['unverified_topic_references'],1)
        self.assertEqual(diag['tolerated_missing_count'],0)
        self.assertFalse(diag['documents_validated'])
        self.assertFalse(layout.validate_layout(ws)['ok'])
        for ref in ['topics/../outside.md','topics/fixture/%2e%2e.md','topics/fixture/CON.md',
                    'topics/fixture/nested/other.md','topics/fixture/other.md:stream',
                    'topics/fixture/other.md?x','../escape.md','//server/share']:
            index_ref(ref)
            check('bad-index-link','索引引用路径异常')
        index.write_bytes(saved)
        status = ws / 'AutoDL实验/实验记录/EXPERIMENT_STATUS.md'
        log = ws / 'AutoDL实验/实验记录/EXPERIMENT_LOG.md'
        for path, broken in [(status,status.read_bytes()+b'|short|row|\n'),
                             (log,log.read_bytes().replace(b'append-only',b'overwrite')),
                             (log,b'\xff')]:
            saved = path.read_bytes()
            path.write_bytes(broken)
            check('broken-ledger', '六组件预检拒绝')
            path.write_bytes(saved)
        marker = ws / '.autoresearch/layout-manifest.json'
        saved = marker.read_bytes()
        manifest = json.loads(saved)
        next(item for item in manifest['files'] if item['path']==log.relative_to(ws).as_posix())['source']='fake'
        marker.write_bytes(json.dumps(manifest).encode())
        check('wrong-source', '摘要不一致')
        marker.write_bytes(saved)
        rule = ws / 'AutoDL实验/框架/contracts/context_budget.md'
        saved = rule.read_bytes()
        rule.write_bytes(saved + b'\nunknown revision\n')
        check('unknown-rule', 'context_budget.md')
        rule.write_bytes(saved)

        routes = ws / 'AutoDL实验/框架/context_routes.json'
        original = routes.read_bytes()
        for value, error in [(sample.relative_to(ws).as_posix(), '涉及隔离专题'), ('../outside.md', '越界')]:
            data = json.loads(original)
            data['routes'][0]['required'].append(value)
            routes.write_text(json.dumps(data), encoding='utf8')
            check('invalid-route', error)
        routes.write_bytes(original)
        (ws / 'RULES.md').write_bytes(b'damaged')
        check('damaged', '摘要不一致')

    def test_prepare_with_cross_root_manifest_is_blocked_without_out_or_byte_changes(self):
        if not shutil.which("node"):
            self.skipTest("本机无 Node.js，未运行 prepare 片段生成器；不伪造片段成功")
        sdk = make_sdk(self.base)
        profile = self.base / "sdk-profile"
        profile.mkdir()
        session = "session-" + str(uuid.uuid4())
        common = [
            "--runtime-root", sdk, "--provider", "fixture", "--model", "offline",
            "--session", session, "--sdk-profile-dir", profile,
        ]
        ws = self.base / "prepare-cross-ws"
        control_out = self.base / "prepare-cross-control-out"
        proc, data = self.run_install([
            "--prepare", "--workspace", ws, "--out", control_out, *common])
        self.assertEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], True, data)
        self.assertEqual(data["status"], "fragment-ready-not-loaded")

        other = self.base / "another-framework"
        (other / "kernel" / "contracts").mkdir(parents=True)
        (other / "profiles").mkdir()
        manifest = ws / ".autoresearch/layout-manifest.json"
        doc = json.loads(manifest.read_text(encoding="utf-8"))
        self.assertNotEqual(Path(doc["framework_root"]).resolve(), other.resolve())
        doc["framework_root"] = str(other)
        manifest.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n",
                            encoding="utf-8")

        before_ws = snapshot(ws)
        before_profile = snapshot(profile)
        before_sdk = snapshot(sdk)
        out = self.base / "prepare-cross-out"
        proc, data = self.run_install([
            "--prepare", "--workspace", ws, "--out", out, *common])
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertEqual(data["status"], "blocked")
        self.assertFalse(out.exists())
        self.assertFalse((out / "fragment.yml").exists())
        self.assertEqual(snapshot(ws), before_ws)
        self.assertEqual(snapshot(profile), before_profile)
        self.assertEqual(snapshot(sdk), before_sdk)

    def test_probe_without_sdk_is_blocked_and_never_claims_pass(self):
        ws = self.base / "probe-ws"
        env = self.make_env(PATH=str(self.isolated_bin))
        proc, data = self.run_install(["--probe", "--workspace", ws], env=env)
        self.assertNotEqual(proc.returncode, 0, data)
        self.assertIs(data["ok"], False, data)
        self.assertIn("sdk_missing", data["blocker_codes"], data)
        self.assertNotEqual(data["status"], "isolated-probe-passed")
        self.assertNotIn("isolated-probe-passed", json.dumps(data, ensure_ascii=False))
        self.assertIn("status", data)
        self.assertIn("blocker_codes", data)
        self.assertEqual(data.get("host_loaded"), "unverified")
        self.assertIs(data.get("model_behavior_verified"), False)

    def test_install_probe_helpers_resolve_runtime_and_report_failures(self):
        from kernel.autoresearch import install_probe

        sdk = make_sdk(self.base)
        missing = self.base / "missing-sdk"
        sdk_keys = {"AUTORESEARCH_DSH_ROOT", "KAGGLE_DSH_SDK_ROOT", "DSH_SDK_ROOT"}
        clean_env = {
            key: value for key, value in os.environ.items()
            if key.upper() not in sdk_keys
        }
        with mock.patch.dict(os.environ, clean_env, clear=True):
            with mock.patch.object(install_probe.shutil, "which", return_value=None):
                with self.assertRaises(ValueError):
                    install_probe.resolve_runtime(None)
                with self.assertRaises(ValueError):
                    install_probe.resolve_runtime(missing)
                resolved = install_probe.resolve_runtime(sdk)
                self.assertIsInstance(resolved, Path)
                self.assertEqual(resolved, sdk.resolve())
            with mock.patch.dict(os.environ, {
                "AUTORESEARCH_DSH_ROOT": str(sdk),
            }, clear=False):
                self.assertEqual(install_probe.resolve_runtime(None), sdk.resolve())
            with mock.patch.dict(os.environ, {
                "AUTORESEARCH_DSH_ROOT": str(missing),
            }, clear=False):
                with self.assertRaises(ValueError):
                    install_probe.resolve_runtime(None)
                self.assertEqual(install_probe.resolve_runtime(sdk), sdk.resolve())
            with self.assertRaises(ValueError):
                install_probe.run_probe(missing)


if __name__ == "__main__":
    unittest.main(verbosity=2)
