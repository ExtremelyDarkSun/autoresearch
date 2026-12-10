# GENERATED-BY: observer deployment integration
# LAST-EDIT: 2026-12-10（r104-generated-identity：续接/身份六字段 + 默认项目隔离身份根）
# PURPOSE: Verify observer config is deployable, strictly opt-in and preserves notification boundaries.
# ORIGIN: current gen-profile-patch and prepare_new_machine interfaces
# CUMULATIVE-DELTA: 2026-12-10 新增续接/身份字段的部署验收：显式六字段逐字段保留、默认身份根落在
#   <workspace>/.autoresearch/goal-observer/identity.json（多个 workspace 彼此隔离、⛔ 不落 profile 根）、
#   stateless 不写身份根、相对/空/非法/越界值一律 exit 1 且不产出 patch（fail-closed）。
#   保持出厂口径：enabled 默认 false、observeOnly/questionHandoff 省略即不写、notification 默认关闭。
# CUMULATIVE-DELTA: 2026-12-10 `render()` 原来把 deployment.workspace 固定写成临时父目录：fresh_machine 用例
#   用 prepare 产出的 plugins 渲染时，plan-author.projectRoot（真实工作区）与父目录不一致，生成器正确拒绝。
#   现在 helper 允许显式传 workspace，fresh_machine 传 prepare 记录的那份；并补错根负例（父目录 / 第三个根）
#   与「不显式给 projectRoot 时按 workspace 绑」正向用例。Cover both entry forms, providers, invalid inputs and default-off notification.
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = ROOT / 'kernel/hosts/dsh/tools/gen-profile-patch.mjs'


class ObserverDeploymentTests(unittest.TestCase):
    def setUp(self):
        self.node = shutil.which('node')
        if not self.node:
            self.skipTest('Node.js required for actual deployment rendering')
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def render(self, plugins, only=None, workspace=None):
        """把插件配置渲染成 patch 片段。

        `workspace` 省略时用本用例的临时根；部署参数里的 workspace 必须与 prepare 产出的那份一致，
        否则显式 projectRoot（plan-author / framework-repair）会被生成器的同根校验正确拒绝。
        """
        data = self.root / 'deployment.json'
        target_workspace = Path(workspace) if workspace is not None else self.root
        data.write_text(json.dumps({'workspace': target_workspace.as_posix(), 'plugins': plugins}), encoding='utf-8')
        target = self.root / 'patch.yml'
        argv = [self.node, str(GENERATOR), '--deployment', str(data), '--out', str(target)]
        if only:
            argv += ['--only', only]
        log = self.root / 'log.txt'
        with log.open('wb') as output:
            result = subprocess.run(argv, stdout=output, stderr=subprocess.STDOUT, cwd=ROOT)
        return result.returncode, target.read_text(encoding='utf-8') if target.exists() else '', log.read_text(encoding='utf-8')

    def test_fresh_machine_generates_both_plugins_with_notifications_off(self):
        from kernel.autoresearch.project_layout import initialize_layout
        from tools.prepare_new_machine import prepare
        workspace = self.root / 'workspace'
        initialize_layout(ROOT, workspace)
        setup = prepare(workspace)
        data = json.loads(Path(setup['deployment']).read_text(encoding='utf-8'))
        plugins = data['plugins']
        self.assertEqual(data['workspace'], workspace.as_posix())
        self.assertNotEqual(data['workspace'], self.root.as_posix())
        self.assertEqual(plugins['plan-author']['projectRoot'], data['workspace'])
        self.assertTrue(plugins['goal-observer']['enabled'])
        self.assertTrue(plugins['goal-observer-ui']['enabled'])
        self.assertFalse(plugins['goal-observer']['notification']['enabled'])
        self.assertEqual(plugins['goal-observer']['notification']['command'], [])
        # 部署参数的 workspace 必须是 prepare 记录的真实工作区，不是本用例的父临时目录。
        code, text, log = self.render(plugins, workspace=data['workspace'])
        self.assertEqual(code, 0, log)
        self.assertIn('id: goal-observer\n', text)
        self.assertIn('id: goal-observer-ui\n', text)
        self.assertIn('disabled: false', text)
        self.assertIn('notification:\n          enabled: false', text)
        self.assertIn(f"projectRoot: '{data['workspace']}'", text)
        self.assertNotIn(f"projectRoot: '{self.root.as_posix()}'", text)
        self.assertFalse(setup['host_modified'])

    def test_wrong_root_deployment_is_rejected_not_rebound(self):
        """错根负例：plan-author.projectRoot 与 deployment.workspace 不一致时拒绝，不静默改写。"""
        from kernel.autoresearch.project_layout import initialize_layout
        from tools.prepare_new_machine import prepare
        workspace = self.root / 'workspace'
        initialize_layout(ROOT, workspace)
        setup = prepare(workspace)
        data = json.loads(Path(setup['deployment']).read_text(encoding='utf-8'))
        plugins = data['plugins']
        # 旧 helper 的写法：workspace 写成父目录 ⇒ 与 prepare 记下的 projectRoot 不一致。
        code, text, log = self.render(plugins, workspace=self.root)
        self.assertEqual(code, 1, log)
        self.assertEqual(text, '')
        self.assertIn('不是同一路径', log)
        # 显式给第三个根（既不是父目录也不是工作区）同样拒绝，且不写片段。
        wrong = self.root / 'elsewhere'
        plugins['plan-author']['projectRoot'] = wrong.as_posix()
        code, text, log = self.render(plugins, workspace=data['workspace'])
        self.assertEqual(code, 1, log)
        self.assertEqual(text, '')
        self.assertIn('不是同一路径', log)

    def test_plan_author_without_project_root_binds_workspace(self):
        """不显式给 projectRoot 时按 deployment.workspace 绑定作用域，不丢配置。"""
        plugin_path = (ROOT / 'kernel/hosts/dsh/plugins/plan-author/index.mjs').as_posix()
        code, text, log = self.render(
            {'plan-author': {'enabled': False, 'pluginPath': plugin_path}}, workspace=self.root)
        self.assertEqual(code, 0, log)
        self.assertIn(f"projectRoot: '{self.root.as_posix()}'", text)
        self.assertIn('enabled: false', text)

    def test_empty_observer_configs_stay_disabled(self):
        code, text, log = self.render({'goal-observer': {}, 'goal-observer-ui': {}})
        self.assertEqual(code, 0, log)
        self.assertIn("name: '@autoresearch/dsh-goal-observer'", text)
        self.assertIn("name: '@autoresearch/dsh-goal-observer-ui'", text)
        self.assertEqual(text.count('enabled: false'), 3)
        self.assertIn('disabled: true', text)
        self.assertIn('timeoutMs: 60000', text)
        self.assertIn('maxTokens: 1800', text)

    def test_directory_paths_resolve_runtime_entries(self):
        code, text, log = self.render({
            'goal-observer': {'pluginPath': (ROOT / 'kernel/hosts/dsh/plugins/goal-observer').as_posix()},
            'goal-observer-ui': {'pluginPath': (ROOT / 'kernel/hosts/dsh/plugins/goal-observer-ui').as_posix()},
        })
        self.assertEqual(code, 0, log)
        self.assertIn('goal-observer/index.mjs', text)
        self.assertIn('goal-observer-ui/index.js', text)

    def test_model_selection_is_not_silently_lost(self):
        code, text, log = self.render({'goal-observer': {'provider': 'test-provider', 'model': 'test-model'}})
        self.assertEqual(code, 0, log)
        self.assertIn("provider: 'test-provider'", text)
        self.assertIn("model: 'test-model'", text)

    def test_invalid_observer_inputs_never_create_patch(self):
        for config in ({'enabled': 'true'}, {'objectivePrefix': ''}, {'timeoutMs': 0},
                       {'contextChars': 1}, {'provider': 'one-only'},
                       {'provider': 2, 'model': 3}, {'provider': '', 'model': ''},
                       {'notification': {'throttleMs': 86400001}},
                       {'notification': {'enabled': 'true'}},
                       {'notification': {'enabled': True, 'command': []}},
                       {'notification': {'enabled': True, 'command': 'shell string'}}):
            with self.subTest(config=config):
                code, text, log = self.render({'goal-observer': config})
                self.assertEqual(code, 1, log)
                self.assertEqual(text, '')
                self.assertNotIn('TypeError', log)

    def test_multiline_policy_preserves_exact_text_in_yaml_scalar(self):
        policy = '遵守用户目标。\n不把消息当作授权。\n包含 "引号" 与 \\ 路径。'
        code, text, log = self.render({'goal-observer': {'policy': policy}})
        self.assertEqual(code, 0, log)
        line = next(row.strip() for row in text.splitlines() if row.strip().startswith('policy:'))
        self.assertEqual(json.loads(line.removeprefix('policy:').strip()), policy)

    def test_null_plugin_config_is_rejected_cleanly(self):
        code, text, log = self.render({'goal-observer': None})
        self.assertEqual(code, 1, log)
        self.assertEqual(text, '')
        self.assertNotIn('TypeError', log)

    def test_unknown_only_fails_with_diagnostic(self):
        code, text, log = self.render({'goal-observer': {}}, only='unknown-plugin')
        self.assertEqual(code, 1, log)
        self.assertEqual(text, '')
        self.assertIn('不认识', log)
        self.assertNotIn('TypeError', log)

    def test_notification_argv_and_cwd_remain_explicit(self):
        code, text, log = self.render({'goal-observer': {'notification': {
            'enabled': True, 'command': ['python', 'notify.py', '--destination', 'synthetic-target'],
            'cwd': self.root.as_posix(), 'throttleMs': 0}}})
        self.assertEqual(code, 0, log)
        self.assertIn("- 'synthetic-target'", text)
        self.assertIn('throttleMs: 0', text)
        self.assertIn(self.root.as_posix(), text)

    # ── r104：续接/身份六字段透传 + 默认项目隔离身份根（修「默认 continuable 0 次模型」）───────────
    def test_continuation_fields_are_preserved_verbatim(self):
        """显式给的六项续接/身份字段必须原样进生成物（⛔ 不再静默丢弃）。"""
        identity = (self.root / 'state/custom-identity.json').as_posix()
        profile = (self.root / 'deploy-profile').as_posix()
        code, text, log = self.render({'goal-observer': {
            'enabled': True, 'mode': 'continuable',
            'identityPath': identity, 'profileDir': profile,
            'maxTurns': 12, 'maxHistoryChars': 500000,
            'rootSessionIds': ['session-main', 'session-2'],
            'disarmOnDispose': False,
        }})
        self.assertEqual(code, 0, log)
        self.assertIn(f"identityPath: '{identity}'", text)
        self.assertIn(f"profileDir: '{profile}'", text)
        self.assertIn('maxTurns: 12', text)
        self.assertIn('maxHistoryChars: 500000', text)
        self.assertIn("rootSessionIds:\n          - 'session-main'\n          - 'session-2'", text)
        self.assertIn('disarmOnDispose: false', text)
        # 显式 identityPath 优先，默认根不得再出现。
        self.assertNotIn('.autoresearch/goal-observer/identity.json', text)

    def test_default_identity_root_is_project_isolated_and_spec_isolated(self):
        """默认身份根：只落在各自 workspace 的 .autoresearch 下；两个 workspace 彼此隔离；⛔ 不落 profile 根。"""
        first_ws = self.root / 'ws-a'
        second_ws = self.root / 'ws-b'
        for workspace in (first_ws, second_ws):
            workspace.mkdir(parents=True, exist_ok=True)
        expected_a = (first_ws / '.autoresearch/goal-observer/identity.json').as_posix()
        expected_b = (second_ws / '.autoresearch/goal-observer/identity.json').as_posix()
        self.assertNotEqual(expected_a, expected_b)
        for workspace, expected, other in (
                (first_ws, expected_a, expected_b), (second_ws, expected_b, expected_a)):
            with self.subTest(workspace=workspace.name):
                code, text, log = self.render(
                    {'goal-observer': {'enabled': True, 'mode': 'continuable'}}, workspace=workspace)
                self.assertEqual(code, 0, log)
                self.assertIn(f"identityPath: '{expected}'", text)
                self.assertNotIn(other, text)
                # 有根约束：绝对路径、就在本 workspace 的状态根下。
                self.assertTrue(expected.startswith(workspace.as_posix() + '/'))
                self.assertNotIn('profileDir:', text)
                # 出厂口径未被这次修复打开。
                self.assertIn('notification:\n          enabled: false', text)
                self.assertNotIn('questionHandoff:', text)
                self.assertNotIn('observeOnly:', text)

    def test_stateless_mode_does_not_write_identity_root(self):
        """显式退回 stateless 时不需要身份根：旧输出不变（⛔ 不硬塞 identityPath）。"""
        code, text, log = self.render({'goal-observer': {'enabled': True, 'mode': 'stateless'}})
        self.assertEqual(code, 0, log)
        self.assertIn("mode: 'stateless'", text)
        self.assertNotIn('identityPath:', text)
        self.assertNotIn('profileDir:', text)

    def test_continuation_field_errors_fail_closed(self):
        """相对路径 / 空值 / null / 非布尔 / 越界整数一律 exit 1，且不产出 patch（⛔ 不猜默认）。"""
        relative = 'state/identity.json'
        for config in (
                {'identityPath': relative},
                {'identityPath': ''},
                {'identityPath': '   '},
                {'identityPath': None},
                {'identityPath': 123},
                {'profileDir': relative},
                {'profileDir': ''},
                {'profileDir': None},
                {'maxTurns': 0},
                {'maxTurns': 1001},
                {'maxTurns': 1.5},
                {'maxTurns': '48'},
                {'maxTurns': None},
                {'maxHistoryChars': 1999},
                {'maxHistoryChars': 200000001},
                {'maxHistoryChars': '3600000'},
                {'rootSessionIds': None},
                {'rootSessionIds': 'session-main'},
                {'rootSessionIds': [1]},
                {'rootSessionIds': ['']},
                {'rootSessionIds': ['session-main', '   ']},
                {'rootSessionIds': ['a\nb']},
                {'disarmOnDispose': None},
                {'disarmOnDispose': 'false'},
                {'disarmOnDispose': 0},
        ):
            with self.subTest(config=config):
                code, text, log = self.render({'goal-observer': config})
                self.assertEqual(code, 1, log)
                self.assertEqual(text, '')
                self.assertNotIn('TypeError', log)

    def test_empty_root_session_ids_matches_zero_roots(self):
        """显式 `rootSessionIds: []` 是合法值（匹配 0 个根），⛔ 不能被当成省略放大成全局。"""
        code, text, log = self.render({'goal-observer': {'rootSessionIds': []}})
        self.assertEqual(code, 0, log)
        self.assertIn('rootSessionIds: []', text)


if __name__ == '__main__':
    unittest.main()
