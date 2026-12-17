# GENERATED-BY: kaggle_host installer lane (2026-12-15 +08:00)
# LAST-EDIT: 2026-12-15 +08:00，改为少量端到端测试：隔离合成目录，无固定盘符/固定 UUID。
# PREVIOUS-LAST-EDIT: 2026-12-15 21:00，新增 --plugin-controls/--plugin-defaults-path 的 opt-in、模板外部路径与不读模板验证。
# PURPOSE: 离线验证 tools/kaggle_host.py 的有效配置生成、已有工作区只读校验、失败路径、初始禁止与拒覆写；不启动宿主、不写真实配置。
# ORIGIN: tools/kaggle_host.py、research.py init/layout-check、kernel/autoresearch/work_round.py inspect-storage、gen-profile-patch.mjs。
# CUMULATIVE-DELTA: 移除 v2/land/rollback 与真实 SDK 依赖；只用临时合成 DSH SDK 根与合成 profile 目录。
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import uuid
from unittest import mock

from tools import kaggle_host as kh

REPO = Path(__file__).resolve().parents[1]


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def snapshot(root: Path) -> dict:
    return {
        path.relative_to(root).as_posix(): sha(path)
        for path in sorted(root.rglob('*')) if path.is_file()
    }


def make_sdk(base: Path) -> Path:
    sdk = base / 'sdk'
    package = sdk / 'packages' / 'compaction' / 'compaction-basic'
    (package / 'lib').mkdir(parents=True)
    (package / 'package.json').write_text(
        json.dumps({'name': '@deepseek-ai/dsh-compaction-basic'}) + '\n', encoding='utf-8')
    (package / 'lib' / 'index.js').write_text(
        'export function runIncrementalCompaction() {}\n', encoding='utf-8')
    return sdk


class KaggleHostTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which('node'):
            raise RuntimeError('需要 Node.js 24（node）在 PATH 上')
        cls._env = mock.patch.dict(os.environ, {}, clear=False)
        cls._env.start()
        cls.tmp = tempfile.TemporaryDirectory(prefix='kaggle-host-test-')
        cls.base = Path(cls.tmp.name).resolve()
        cls.home = cls.base / 'home'
        cls.home.mkdir()
        os.environ['HOME'] = str(cls.home)
        os.environ['USERPROFILE'] = str(cls.home)
        os.environ.pop('DSH_HOME', None)
        os.environ.pop('DSH_PROFILE_DIR', None)
        cls.sdk = make_sdk(cls.base)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()
        cls._env.stop()

    def setUp(self):
        self.dir = self.base / uuid.uuid4().hex
        self.dir.mkdir()
        self.sdk_profile = self.dir / 'sdk-profile'
        self.sdk_profile.mkdir()
        self.session = 'session-' + str(uuid.uuid4())

    def common(self, **overrides):
        values = dict(
            project_root=str(self.dir / 'ws'),
            runtime_root=str(self.sdk),
            sdk_profile_dir=str(self.sdk_profile),
            provider='fixture',
            model='offline',
            session=self.session,
            out=str(self.dir / 'out'),
        )
        values.update(overrides)
        return values

    def test_new_workspace_generates_formal_fragment_only(self):
        info = kh.prepare(**self.common())
        ws = (self.dir / 'ws').resolve()
        out = (self.dir / 'out').resolve()
        self.assertTrue(info['ok'], info)
        self.assertEqual(info['status'], 'fragment-ready-not-loaded')
        self.assertTrue(info['initialized_workspace'])
        self.assertFalse(info['host_loaded'])
        self.assertFalse(info['model_behavior_verified'])
        self.assertEqual(info['framework_root'], str(REPO.resolve()))
        self.assertEqual(info['project_root'], str(ws))
        self.assertEqual(info['components'], list(kh.COMPONENTS))
        self.assertTrue((ws / '.autoresearch/runtime.sqlite3').is_file())
        self.assertTrue((ws / '.autoresearch/layout-manifest.json').is_file())
        self.assertEqual([path.name for path in out.iterdir()], ['fragment.yml'])
        fragment_path = out / 'fragment.yml'
        self.assertEqual(info['fragment'], str(fragment_path))
        self.assertEqual(info['fragment_sha256'], sha(fragment_path))
        fragment = fragment_path.read_text(encoding='utf-8')
        self.assertEqual(fragment.count('- insert:'), 1)
        self.assertIn('id: workspace-host', fragment)
        self.assertIn('disabled: false', fragment)
        self.assertIn(f"projectRoot: '{ws}'", fragment)
        self.assertIn(f"frameworkRoot: '{REPO.resolve()}'", fragment)
        self.assertIn(f"databasePath: '{ws / '.autoresearch' / 'runtime.sqlite3'}'", fragment)
        self.assertIn(f"profileDir: '{self.sdk_profile.resolve()}'", fragment)
        self.assertIn(f"pythonExecutable: '{Path(sys.executable).resolve()}'", fragment)
        self.assertIn("provider: 'fixture'", fragment)
        self.assertIn("model: 'offline'", fragment)
        self.assertIn(f"- '{self.session}'", fragment)
        self.assertNotIn('installationNonce', fragment)
        for component in kh.COMPONENTS:
            self.assertIn(f"- '{component}'", fragment)

    def test_existing_workspace_is_checked_read_only(self):
        ws = self.dir / 'ws'
        kh.prepare(**self.common())
        before = snapshot(ws)
        out2 = self.dir / 'out2'
        info = kh.prepare(**self.common(out=str(out2)))
        self.assertTrue(info['ok'], info)
        self.assertFalse(info['initialized_workspace'])
        self.assertEqual(info['project_root'], str(ws.resolve()))
        self.assertEqual(snapshot(ws), before)
        self.assertEqual([path.name for path in out2.iterdir()], ['fragment.yml'])

        # 破坏只读校验：坏布局与坏存储都要拒绝，且不创建 --out。
        bad = self.dir / 'bad'
        shutil.copytree(ws, bad / 'ws')
        broken = bad / 'ws' / 'AGENTS.md'
        broken.write_text(broken.read_text(encoding='utf-8') + '\n[x](./missing.md)\n', encoding='utf-8')
        out3 = bad / 'out'
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(bad / 'ws'), out=str(out3)))
        self.assertFalse(out3.exists())

        corrupt = self.dir / 'corrupt'
        shutil.copytree(ws, corrupt)
        (corrupt / '.autoresearch/runtime.sqlite3').write_bytes(b'not a sqlite database')
        out4 = self.dir / 'out4'
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(corrupt), out=str(out4)))
        self.assertFalse(out4.exists())

    def test_rejects_existing_out_and_nested_paths(self):
        out = self.dir / 'out'
        out.mkdir()
        sentinel = out / 'keep.txt'
        sentinel.write_text('keep\n', encoding='utf-8')
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common())
        self.assertEqual(sentinel.read_text(encoding='utf-8'), 'keep\n')
        self.assertFalse((out / 'fragment.yml').exists())
        self.assertFalse((self.dir / 'ws').exists())

        project = self.dir / 'ws2'
        nested = self.dir / 'outer' / 'ws2'
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(project), out=str(project / 'out')))
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(nested), out=str(self.dir / 'outer')))
        self.assertFalse(project.exists())
        self.assertFalse(nested.exists())
        self.assertFalse((self.dir / 'outer').exists())

    def test_rejects_repo_protected_profile_and_deployment_paths(self):
        in_repo = REPO / 'temp' / ('kaggle-host-must-not-exist-' + uuid.uuid4().hex)
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(out=str(in_repo)))
        self.assertFalse(in_repo.exists())

        under_home_dsh = self.home / '.dsh' / ('kaggle-host-must-not-exist-' + uuid.uuid4().hex)
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(out=str(under_home_dsh)))
        self.assertFalse(under_home_dsh.exists())

        env_profile = self.dir / 'env-profile'
        with mock.patch.dict(os.environ, {'DSH_PROFILE_DIR': str(env_profile)}):
            with self.assertRaises(kh.HostError):
                kh.prepare(**self.common(out=str(env_profile / 'out')))
        self.assertFalse(env_profile.exists())

        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(out=str(self.sdk_profile / 'out')))
        self.assertFalse((self.sdk_profile / 'out').exists())

        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(out=str(self.sdk / 'out')))
        self.assertFalse((self.sdk / 'out').exists())

    def test_rejects_invalid_inputs_and_existing_non_workspace(self):
        base = self.common()
        cases = (
            dict(base, session='session-not-a-uuid'),
            dict(base, provider='bad provider'),
            dict(base, model='bad model'),
            dict(base, runtime_root=str(self.dir / 'missing-sdk')),
            dict(base, sdk_profile_dir=str(self.dir / 'missing-profile')),
        )
        for case in cases:
            with self.assertRaises(kh.HostError):
                kh.prepare(**case)
        self.assertFalse((self.dir / 'ws').exists())
        self.assertFalse((self.dir / 'out').exists())

        existing = self.dir / 'profile-like'
        existing.mkdir()
        (existing / 'package.json').write_text('{"name":"not-a-workspace"}\n', encoding='utf-8')
        before = snapshot(existing)
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(existing)))
        self.assertEqual(snapshot(existing), before)
        self.assertFalse((self.dir / 'out').exists())

        empty = self.dir / 'empty'
        empty.mkdir()
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(project_root=str(empty)))
        self.assertEqual(list(empty.iterdir()), [])
        self.assertFalse((self.dir / 'out').exists())

    def test_plugin_controls_opt_in_and_explicit_defaults_template(self):
        template = self.dir / 'future-defaults.json'
        template.write_text(json.dumps({'plan-author': False}) + '\n', encoding='utf-8')
        before = sha(template)
        info = kh.prepare(**self.common(plugin_controls=True, plugin_defaults_path=str(template)))
        self.assertTrue(info['ok'], info)
        self.assertTrue(info['plugin_controls'])
        self.assertEqual(info['plugin_defaults_path'], str(template.resolve()))
        fragment = Path(info['fragment']).read_text(encoding='utf-8')
        self.assertIn('pluginControls: true', fragment)
        self.assertIn(f"pluginDefaultsPath: '{template.resolve()}'", fragment)
        self.assertEqual(sha(template), before)

        default_info = kh.prepare(**self.common(
            project_root=str(self.dir / 'ws-default'), out=str(self.dir / 'out-default')))
        self.assertTrue(default_info['ok'], default_info)
        self.assertFalse(default_info['plugin_controls'])
        self.assertIsNone(default_info['plugin_defaults_path'])
        default_fragment = Path(default_info['fragment']).read_text(encoding='utf-8')
        self.assertNotIn('pluginControls', default_fragment)
        self.assertNotIn('pluginDefaultsPath', default_fragment)
        # 已存在工作区不接受新的默认模板路径，避免旧 ws 被新默认值污染。
        existing_out = self.dir / 'out-existing-defaults'
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(
                project_root=str(self.dir / 'ws-default'), out=str(existing_out),
                plugin_controls=True, plugin_defaults_path=str(template)))
        self.assertFalse(existing_out.exists())

    def test_plugin_defaults_requires_controls_and_external_path(self):
        template = self.dir / 'future-defaults.json'
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(plugin_defaults_path=str(template)))
        with self.assertRaises(kh.HostError):
            kh.prepare(**self.common(plugin_controls='true'))
        ws = self.dir / 'ws'
        ws.mkdir()
        for bad in ('relative.json', str(ws / '.autoresearch' / 'plugin-switches.json')):
            with self.assertRaises(kh.HostError):
                kh.prepare(**self.common(plugin_controls=True, plugin_defaults_path=bad))
        self.assertFalse((self.dir / 'out').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
