# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-13
# PURPOSE: 验证报告插件部署参数不会静默丢失或绑定错误项目。
# ORIGIN: gen-profile-patch.mjs 与 prepare_new_machine.py。
# CUMULATIVE-DELTA: 首版。只跑本地生成器，不写 profile。
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = ROOT / 'kernel/hosts/dsh/tools/gen-profile-patch.mjs'


class StatusReviewDeploymentTests(unittest.TestCase):
    def setUp(self):
        self.node = shutil.which('node')
        if not self.node:
            self.skipTest('Node.js required')
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def render(self, **config):
        data = self.root / 'deployment.json'
        settings = {'pluginPath': str(ROOT / 'kernel/hosts/dsh/plugins/status-review')}
        settings.update(config)
        data.write_text(json.dumps({'workspace': str(self.root), 'plugins': {'status-review': settings}}), encoding='utf-8')
        output = self.root / 'result.txt'
        with output.open('wb') as stream:
            result = subprocess.run([self.node, str(GENERATOR), '--deployment', str(data)],
                                    stdout=stream, stderr=subprocess.STDOUT, cwd=ROOT)
        return result.returncode, output.read_text(encoding='utf-8')

    def test_default_is_disabled_with_real_mjs_entry(self):
        code, text = self.render()
        self.assertEqual(code, 0, text)
        self.assertIn('id: status-review', text)
        self.assertIn('enabled: false', text)
        self.assertIn('status-review/index.mjs', text)
        self.assertIn(str(self.root), text)

    def test_explicit_enabled_and_supported_options_survive(self):
        code, text = self.render(enabled=True, projectRoot=str(self.root), profileDir=str(self.root / 'profile'),
                                 databasePath=str(self.root / 'runtime.sqlite3'), pythonExecutable=str(self.root / 'python.exe'),
                                 timeoutMs=700000, focusTimeoutMs=150000,
                                 agentOptions={'provider': 'test-provider', 'model': 'test-model'})
        self.assertEqual(code, 0, text)
        self.assertIn('enabled: true', text)
        self.assertIn('databasePath:', text)
        self.assertIn('runtime.sqlite3', text)
        self.assertIn('pythonExecutable:', text)
        self.assertIn('timeoutMs: 700000', text)
        self.assertIn('focusTimeoutMs: 150000', text)
        self.assertIn('test-model', text)

    def test_wrong_root_is_rejected(self):
        code, text = self.render(projectRoot=str(self.root / 'other'))
        self.assertEqual(code, 1, text)
        self.assertIn('同一路径', text)
        self.assertNotIn('id: status-review', text)

    def test_unknown_option_is_not_silently_dropped(self):
        code, text = self.render(storeRelative='../outside')
        self.assertEqual(code, 1, text)
        self.assertIn('不静默丢弃', text)

    def test_invalid_values_rejected(self):
        for config in ({'enabled': 'yes'}, {'profileDir': 'relative'}, {'timeoutMs': 0},
                       {'databasePath': str(self.root / 'topics.sqlite')},
                       {'pythonExecutable': 'relative'},
                       {'agentOptions': {'model': 'missing-provider'}}):
            with self.subTest(config=config):
                code, text = self.render(**config)
                self.assertEqual(code, 1, text)

    def test_prepare_includes_review_without_enabling_it(self):
        from kernel.autoresearch.project_layout import initialize_layout
        from tools.prepare_new_machine import prepare
        workspace = self.root / 'workspace'
        initialize_layout(ROOT, workspace)
        prepared = prepare(workspace, profile_dir=self.root / 'profile')
        deployment = json.loads(Path(prepared['deployment']).read_bytes())
        report = deployment['plugins']['status-review']
        self.assertFalse(report['enabled'])
        self.assertEqual(report['projectRoot'], workspace.as_posix())
        self.assertEqual(report['profileDir'], (self.root / 'profile').as_posix())
        self.assertEqual(report['databasePath'], (workspace / '.autoresearch/runtime.sqlite3').as_posix())
        self.assertTrue(Path(report['pythonExecutable']).is_absolute())
        self.assertFalse(prepared['host_modified'])


if __name__ == '__main__':
    unittest.main()
