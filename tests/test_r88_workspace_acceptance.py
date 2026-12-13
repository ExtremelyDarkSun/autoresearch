# GENERATED-BY: r88 workspace acceptance lane
# LAST-EDIT: 2026-12-10
# PURPOSE: 用真实 initialize_layout/prepare 建临时工作区，验收部署参数绑定、作用域、默认通知与材料来源。
# ORIGIN: tools/prepare_new_machine.py、kernel/autoresearch/project_layout.py、kernel/hosts/dsh/tools/gen-profile-patch.mjs
# CUMULATIVE-DELTA: 首版。覆盖：deployment.workspace 是工作区而不是父目录；插件作用域/路径不越出工作区；
#   观察者默认通知关闭；材料（策略/插件/入口/外部引用）来自框架仓库而不是父目录诱饵；缺件不伪装 ready。
#   只建、只读临时工作区：不碰真实已授权工作区，不部署 profile，不启动模型，不联网。
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from kernel.autoresearch.project_layout import initialize_layout, validate_layout
from tools.prepare_new_machine import prepare

ROOT = Path(__file__).resolve().parents[1]
PLUGINS = ROOT / 'kernel/hosts/dsh/plugins'


def leaf_paths(value, prefix=''):
    """递归列出部署参数里的字符串叶子，便于逐条核对路径归属。"""
    if isinstance(value, dict):
        for key, item in value.items():
            yield from leaf_paths(item, f'{prefix}.{key}' if prefix else str(key))
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from leaf_paths(item, f'{prefix}[{index}]')
    elif isinstance(value, str):
        yield prefix, value


class R88WorkspaceAcceptanceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        # 父目录只当「不该被读、不该被写」的诱饵容器；真实工作区是它的子目录。
        self.parent = Path(self.tmp.name)
        self.workspace = self.parent / '新电脑工作区'
        self.manifest = initialize_layout(ROOT, self.workspace)
        self.setup = prepare(self.workspace)
        self.deployment_path = Path(self.setup['deployment'])
        self.deployment = json.loads(self.deployment_path.read_text(encoding='utf-8'))
        self.plugins = self.deployment['plugins']

    def test_deployment_binds_real_workspace_not_parent(self):
        """deployment.workspace 必须是真实工作区；父目录不承载部署状态。"""
        self.assertEqual(self.deployment['workspace'], self.workspace.as_posix())
        self.assertNotEqual(self.deployment['workspace'], self.parent.as_posix())
        self.assertTrue(Path(self.deployment['workspace']).is_dir())
        self.assertEqual(self.setup['topics'], 'AutoDL实验/实验分析/topics')
        self.assertTrue((self.workspace / self.setup['topics']).is_dir())
        # 部署输入与回执都落在工作区里的 .autoresearch，父目录不留部署状态。
        self.assertTrue(self.deployment_path.is_relative_to(self.workspace))
        self.assertFalse((self.parent / '.autoresearch').exists())
        self.assertFalse((self.parent / 'install/agent-instruction-filter.policy.json').exists())
        self.assertEqual(hashlib.sha256(self.deployment_path.read_bytes()).hexdigest(),
                         self.setup['sha256'])

    def test_plugin_scope_and_paths_come_from_workspace_and_framework(self):
        """作用域落在工作区，程序入口来自框架仓库：两边都不串到父目录。"""
        for name in ('doc-gap', 'autodl-events'):
            self.assertEqual(self.plugins[name]['projects'], [self.workspace.as_posix()], name)
        self.assertEqual(self.plugins['plan-author']['projectRoot'], self.workspace.as_posix())
        self.assertEqual(Path(self.setup['targets_db']),
                         self.workspace / '.autoresearch/runtime.sqlite3')
        self.assertTrue(Path(self.plugins['agent-instruction-filter']['policyPath'])
                        .is_relative_to(self.workspace))
        self.assertTrue(Path(self.setup['targets_db']).is_relative_to(self.workspace))
        for name, config in self.plugins.items():
            plugin_path = config.get('pluginPath')
            if plugin_path is None:
                continue
            self.assertTrue(Path(plugin_path).is_relative_to(ROOT), name)
            self.assertTrue(Path(plugin_path).is_relative_to(PLUGINS), name)
        argv = self.setup['schedule_argv']
        worker = Path(argv[1])
        self.assertTrue(worker.is_relative_to(ROOT / 'kernel/autoresearch/backends/autodl'), str(worker))
        for flag in ('--workspace', '--targets-db'):
            value = Path(argv[argv.index(flag) + 1])
            self.assertTrue(value.is_relative_to(self.workspace), flag)
        # 部署参数里出现在临时根下的路径只能落在工作区里，不能落在父目录。
        for key, value in leaf_paths(self.deployment):
            path = Path(value)
            if not path.is_absolute() or not path.is_relative_to(self.parent):
                continue
            self.assertTrue(path.is_relative_to(self.workspace), f'{key}={value}')

    def test_default_notifications_off_and_patch_keeps_workspace_root(self):
        """默认通知关闭；完整部署参数能渲染成片段，且片段绑定真实工作区。"""
        observer = self.plugins['goal-observer']
        self.assertTrue(observer['enabled'])
        self.assertFalse(observer['notification']['enabled'])
        self.assertEqual(observer['notification']['command'], [])
        self.assertEqual(observer['notification']['throttleMs'], 300000)
        self.assertTrue(self.plugins['goal-observer-ui']['enabled'])
        self.assertFalse(self.plugins['plan-author']['enabled'])
        self.assertFalse(self.plugins['doc-gap']['enabled'])
        node = shutil.which('node')
        if not node:
            self.skipTest('Node.js 未安装：patch 渲染尚未验证')
        argv = list(self.setup['next_argv'])
        argv[0] = node
        log = self.parent / 'generator.log'
        with log.open('wb') as stream:
            run = subprocess.run(argv, stdout=stream, stderr=subprocess.STDOUT, cwd=ROOT)
        self.assertEqual(run.returncode, 0, log.read_text(encoding='utf-8'))
        patch = (self.workspace / '.autoresearch/setup/profile.patch.yml').read_text(encoding='utf-8')
        self.assertIn("notification:\n          enabled: false", patch)
        self.assertIn(f"projectRoot: '{self.workspace.as_posix()}'", patch)
        self.assertNotIn(f"projectRoot: '{self.parent.as_posix()}'", patch)
        self.assertIn("mode: 'filter'", patch)
        self.assertIn('childOnly: true', patch)

    def test_material_sources_do_not_leak_from_parent_directory(self):
        """父目录放同名诱饵（策略/部署参数）时，材料仍来自框架仓库与真实工作区。"""
        decoy_parent = self.parent / '父目录诱饵'
        decoy = decoy_parent / 'install'
        decoy.mkdir(parents=True)
        (decoy / 'agent-instruction-filter.policy.json').write_text(
            '{"version": 2, "defaultRule": {"mode": "drop"}, "rules": []}\n', encoding='utf-8')
        (decoy_parent / 'deployment.json').write_text(
            json.dumps({'workspace': decoy_parent.as_posix(), 'plugins': {}}), encoding='utf-8')
        workspace = decoy_parent / '工作区'
        manifest = initialize_layout(ROOT, workspace)
        setup = prepare(workspace)
        data = json.loads(Path(setup['deployment']).read_text(encoding='utf-8'))
        self.assertEqual(data['workspace'], workspace.as_posix())
        self.assertEqual(data['plugins']['plan-author']['projectRoot'], workspace.as_posix())
        source = ROOT / 'project/install/agent-instruction-filter.policy.json'
        self.assertEqual((workspace / 'install/agent-instruction-filter.policy.json').read_text(encoding='utf-8'),
                         source.read_text(encoding='utf-8'))
        self.assertNotEqual(json.loads((workspace / 'install/agent-instruction-filter.policy.json')
                                       .read_text(encoding='utf-8'))['rules'], [])
        # 父目录诱饵原样保留：prepare 读的是工作区里的策略，不是父目录那份。
        self.assertEqual(json.loads((decoy / 'agent-instruction-filter.policy.json')
                                    .read_text(encoding='utf-8'))['rules'], [])
        # 清单记录的材料来源是框架仓库根，模板/内核材料都从 ROOT 来。
        self.assertEqual(Path(manifest['framework_root']), ROOT)
        self.assertEqual(manifest['template'], 'project')
        self.assertTrue(all(item['origin'] in {'template', 'framework', 'profile', 'generated'}
                            for item in manifest['files']))
        checked = validate_layout(workspace)
        self.assertTrue(checked['ok'], checked['errors'][:5])
        for record in checked['external_links']:
            self.assertTrue(Path(record['framework']).resolve().is_relative_to(ROOT), record)
        # 父目录自己的 deployment.json 诱饵原样保留；部署参数里落在父目录下的路径只能是工作区里的。
        self.assertEqual(json.loads((decoy_parent / 'deployment.json').read_text(encoding='utf-8'))['workspace'],
                         decoy_parent.as_posix())
        for key, value in leaf_paths(data):
            if value.startswith(decoy_parent.as_posix()) and value != data['workspace']:
                self.assertTrue(value.startswith(workspace.as_posix() + '/'), f'{key}={value}')

    def test_missing_material_is_not_reported_ready(self):
        """缺件（入口文件/插件源码）时拒绝准备，不写部署输入、不伪装 ready。"""
        broken = self.parent / '缺件工作区'
        initialize_layout(ROOT, broken)
        target = broken / 'AutoDL实验/实验分析/topics/AGENTS.md'
        self.assertTrue(target.is_file())
        target.unlink()
        self.assertFalse(validate_layout(broken)['ok'])
        with self.assertRaisesRegex(ValueError, '未通过'):
            prepare(broken)
        self.assertFalse((broken / '.autoresearch/setup/deployment.json').exists())
        # 插件源码缺失（框架副本不完整）同样拒绝，且不改写已有部署输入。
        before = self.deployment_path.read_bytes()
        empty_framework = self.parent / '空框架'
        empty_framework.mkdir()
        with self.assertRaisesRegex(ValueError, '缺少插件入口'):
            prepare(self.workspace, framework=empty_framework)
        self.assertEqual(self.deployment_path.read_bytes(), before)

    def test_prepare_is_idempotent_and_declares_not_deployed(self):
        """重复准备结果一致；回执明确 host 未改、未核、未注册任务与「不能据此宣称」。"""
        self.assertEqual(prepare(self.workspace), self.setup)
        self.assertFalse(self.setup['host_modified'])
        self.assertFalse(self.setup['host_verified'])
        self.assertFalse(self.setup['tasks_registered'])
        self.assertFalse(self.setup['original_implementation'])
        self.assertIn('不能据此宣称', self.setup['note'])
        self.assertTrue(validate_layout(self.workspace)['ok'])


if __name__ == '__main__':
    unittest.main()
