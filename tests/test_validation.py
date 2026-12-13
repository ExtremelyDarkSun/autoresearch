# GENERATED-BY: DSH agent
# LAST-EDIT: 2026-12-13 15:45 +08:00：工作区封装纳入统一入口，当前必需 Node 清单 31 项。
# PREVIOUS-LAST-EDIT: 2026-12-10
# PURPOSE: Verify the unified selftest entry actually routes the offline behavior suites.
# ORIGIN: kernel.autoresearch.validation.run_tests
# CUMULATIVE-DELTA: 2026-12-13：显式加入 workspace-host/plugin.test.mjs，当前必需 Node 清单 31 项。
#   此前显式加入 root-separation.test.mjs 时为 30 项；
#   新增定点缺件零子进程与失败码透传断言，保留旧逐条缺件、真实路由及精确 argv/stdio 断言。
#   下述 28 项为历史数量。r484：Python 通知适配测试显式接线、缺件拒绝、错误码透传；
#   真实无害进程探针同时核对 Python 标记。默认不含插件仍只运行原两组。
#   Pin the portable-observer entry/pool/handoff suites, the r88 handoff
#   wiring, the materials/binding/staging tools and the adapter suite as explicit required
#   behavior tests. Assert real argv/cwd/stdio, one execution per file, missing files are
#   red before any subprocess, opt-out never starts Node, and a harmless real Node process
#   proves the route end to end. Test helpers such as test-continuation-host.mjs are not
#   behavior entries.
#   2026-12-11 第七批：把跨语言 work-round adapter 的六条行为测试（core/runner/index/
#   install/interop/cordis-load）加入显式必需清单 —— 第六批路由探针实测它们一条都不在
#   统一入口命令图里。清单固定为 28 条（7 旧 adapter/tools + 6 work-round + 13 便携
#   观察者 + 2 handoff），逐条缺失仍在任何子进程前返回 2；work-round 用显式清单而
#   不是自动 glob，文件被删/改名不会静默失去覆盖。
import contextlib
import io
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from kernel.autoresearch.validation import REQUIRED_OFFLINE_TESTS, run_tests


# Explicit behavior entries: each file below must exist and run exactly once.
ADAPTER_TESTS = (
    'kernel/adapters/dsh-source/dsh-goal-observer/continuable-observer.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/continuable-pool.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/framework-input.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/install-continuable.test.mjs',
)

# Cross-language work-round adapter: round-end compaction / installer / runner behavior.
# 显式列出（不靠自动 glob），删了或改名就红，不会静默失去覆盖。
WORK_ROUND_ADAPTER_TESTS = (
    'kernel/adapters/dsh-source/dsh-work-round/core.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/runner.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/index.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/install.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/interop.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/cordis-load.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/root-separation.test.mjs',
)

HOST_TOOL_TESTS = (
    'kernel/hosts/dsh/tools/framework-materials.test.mjs',
    'kernel/hosts/dsh/tools/stage-portable-observer.test.mjs',
    'kernel/hosts/dsh/tools/topic-binding.test.mjs',
)

ADAPTER_TOOL_TESTS = ADAPTER_TESTS + WORK_ROUND_ADAPTER_TESTS + HOST_TOOL_TESTS

# The extracted portable observer package keeps its behavior tests next to the plugin.
PORTABLE_OBSERVER_TESTS = (
    'kernel/hosts/dsh/plugins/goal-observer/continuation.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-continuable.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-handoff.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-real-pool.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/expectations-regression.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/observe-only.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/observer-turn-queue.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-protocol.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-provider.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-provider.wrapper.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-scope.parity.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-notifier.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/root-scope.test.mjs',
)

QUESTION_HANDOFF_TESTS = (
    'kernel/hosts/dsh/plugins/question-handoff/handoff-core.test.mjs',
    'kernel/hosts/dsh/plugins/question-handoff/r88-handoff-wiring.test.mjs',
)

WORKSPACE_HOST_TESTS = ('kernel/hosts/dsh/plugins/workspace-host/plugin.test.mjs',)
NOTIFICATION_TESTS = ('tools/notifications/notifier-bridge.test.mjs',)
REQUIRED_PLUGIN_TESTS = PORTABLE_OBSERVER_TESTS + QUESTION_HANDOFF_TESTS + WORKSPACE_HOST_TESTS
REQUIRED_TESTS = ADAPTER_TOOL_TESTS + REQUIRED_PLUGIN_TESTS + NOTIFICATION_TESTS


def write_fixture(root, relative, text='// fixture\n'):
    path = Path(root) / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')
    return path


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='validation-tests-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        for relative in REQUIRED_TESTS:
            write_fixture(self.root, relative)
        write_fixture(self.root, 'tools/notifications/test_feishu_observer_sender.py', '# fixture\n')
        # Not a behavior entry: the helper is imported by portable observer tests.
        write_fixture(self.root,
                      'kernel/hosts/dsh/plugins/goal-observer/test-continuation-host.mjs')

    def run_entry(self, *, include_plugins=True, fail=None):
        commands = []

        def execute(argv, **kwargs):
            commands.append((list(argv), kwargs))
            code = 0 if fail is None else fail(argv)
            return subprocess.CompletedProcess(argv, code)

        with patch('kernel.autoresearch.validation.shutil.which', return_value='node'), \
                patch('kernel.autoresearch.validation.subprocess.run', side_effect=execute), \
                contextlib.redirect_stdout(io.StringIO()):
            code = run_tests(self.root, include_plugins=include_plugins)
        return code, commands

    @staticmethod
    def node_commands(commands):
        return [argv for argv, _ in commands if argv and argv[0] == 'node']

    @staticmethod
    def called_paths(node_commands):
        paths = []
        for argv in node_commands:
            args = argv[2:] if '--test' in argv else argv[1:]
            paths.extend(Path(arg) for arg in args)
        return paths

    def test_plugins_execute_offline_behavior_suite_once(self):
        code, commands = self.run_entry()
        self.assertEqual(code, 0)

        # 当前含工作区封装与代码根分离专项，共 31 条；此前为 30 条。
        self.assertEqual(len(REQUIRED_TESTS), 31)
        self.assertEqual(len(REQUIRED_OFFLINE_TESTS), 31)
        self.assertEqual(sorted(REQUIRED_OFFLINE_TESTS), sorted(REQUIRED_TESTS))

        node = self.node_commands(commands)
        self.assertEqual(len(node), 2 + len(REQUIRED_PLUGIN_TESTS))
        self.assertEqual(node[0][:2], ['node', '--test'])
        self.assertEqual([Path(arg) for arg in node[0][2:]],
                         [self.root / relative for relative in ADAPTER_TOOL_TESTS])
        self.assertEqual([Path(argv[1]) for argv in node[1:-1]],
                         [self.root / relative for relative in REQUIRED_PLUGIN_TESTS])
        self.assertEqual(node[-1], ['node', '--test',
                                    str(self.root / NOTIFICATION_TESTS[0])])

        called = self.called_paths(node)
        self.assertEqual(sorted(os.path.normcase(str(path)) for path in called),
                         sorted(os.path.normcase(str(self.root / relative))
                                for relative in REQUIRED_TESTS))
        self.assertIn(str(self.root / 'kernel/hosts/dsh/plugins/goal-observer/entry-real-pool.test.mjs'),
                      [arg for argv in node for arg in argv])
        self.assertIn(str(self.root / 'kernel/hosts/dsh/plugins/question-handoff/r88-handoff-wiring.test.mjs'),
                      [arg for argv in node for arg in argv])

        # work-round 当前七条必须以真实路径进入命令图（不是摘要/自动发现顺带）。
        argv_args = [arg for argv in node for arg in argv]
        for relative in WORK_ROUND_ADAPTER_TESTS:
            self.assertIn(str(self.root / relative), argv_args)

        # A helper module is not an assertion entry and must never be launched as one.
        self.assertFalse(any('test-continuation-host.mjs' in arg
                             for argv in node for arg in argv))

        for argv, kwargs in commands:
            self.assertEqual(kwargs['cwd'], self.root)
            self.assertEqual(kwargs['stdin'], subprocess.DEVNULL)
            self.assertIsNone(kwargs['stdout'])
            self.assertIsNone(kwargs['stderr'])
            self.assertNotIn('capture_output', kwargs)
            self.assertNotEqual(kwargs.get('stdout'), subprocess.PIPE)
            self.assertNotEqual(kwargs.get('stderr'), subprocess.PIPE)

        with self.subTest('未来插件测试仍由有边界发现路由'):
            future = write_fixture(self.root,
                                   'kernel/hosts/dsh/plugins/goal-observer/future-behavior.test.mjs')
            selftest = write_fixture(self.root,
                                     'kernel/hosts/dsh/plugins/future-plugin/selftest.mjs')
            future_code, future_commands = self.run_entry()
            self.assertEqual(future_code, 0)
            future_paths = self.called_paths(self.node_commands(future_commands))
            self.assertIn(future, future_paths)
            self.assertIn(selftest, future_paths)
            future.unlink()
            selftest.unlink()

        with self.subTest('传入 root 优先于 CWD 诱饵'):
            with tempfile.TemporaryDirectory(prefix='validation-decoy-') as decoy_tmp:
                decoy = Path(decoy_tmp).resolve()
                write_fixture(decoy,
                              'kernel/hosts/dsh/plugins/question-handoff/r88-handoff-wiring.test.mjs')
                write_fixture(decoy,
                              'kernel/adapters/dsh-source/dsh-goal-observer/continuable-pool.test.mjs')
                previous = os.getcwd()
                os.chdir(decoy)
                try:
                    decoy_code, decoy_commands = self.run_entry()
                finally:
                    os.chdir(previous)
            self.assertEqual(decoy_code, 0)
            for argv, kwargs in decoy_commands:
                self.assertEqual(kwargs['cwd'], self.root)
                for arg in argv:
                    if Path(arg).is_absolute():
                        self.assertFalse(
                            os.path.normcase(str(arg)).startswith(
                                os.path.normcase(str(decoy))),
                            f'命令错误地使用了 CWD 诱饵：{arg}')
            self.assertEqual(sorted(os.path.normcase(str(path))
                                    for path in self.called_paths(self.node_commands(decoy_commands))),
                             sorted(os.path.normcase(str(self.root / relative))
                                    for relative in REQUIRED_TESTS))

        with self.subTest('临时无害 Node 测试真实小进程端到端'):
            self.assert_real_node_route()

    def test_root_separation_is_required_and_failure_reaches_caller(self):
        relative = 'kernel/adapters/dsh-source/dsh-work-round/root-separation.test.mjs'
        target = self.root / relative
        self.assertIn(relative, REQUIRED_OFFLINE_TESTS)
        code, commands = self.run_entry()
        self.assertEqual(code, 0)
        called = self.called_paths(self.node_commands(commands))
        self.assertEqual(called.count(target), 1)
        code, commands = self.run_entry(fail=lambda argv: 41 if str(target) in argv else 0)
        self.assertEqual(code, 41)
        self.assertIn(str(target), commands[-1][0])
        target.unlink()
        with patch('kernel.autoresearch.validation.shutil.which', return_value='node'), \
                patch('kernel.autoresearch.validation.subprocess.run') as execute, \
                contextlib.redirect_stderr(io.StringIO()) as errors:
            code = run_tests(self.root, include_plugins=True)
        self.assertEqual(code, 2)
        execute.assert_not_called()
        self.assertIn(str(target), errors.getvalue())

    def test_without_plugins_does_not_execute_adapters(self):
        code, commands = self.run_entry(include_plugins=False)
        self.assertEqual(code, 0)
        self.assertEqual(len(commands), 2)
        for argv, kwargs in commands:
            self.assertNotEqual(argv[0], 'node')
            self.assertNotIn('--test', argv)
            self.assertEqual(kwargs['cwd'], self.root)
            self.assertIsNone(kwargs['stdout'])
            self.assertIsNone(kwargs['stderr'])
        self.assertEqual(commands[0][0][5:8], ['unittest', 'discover', '-s'])
        self.assertFalse(any('plugins' in arg for argv, _ in commands for arg in argv))

    def test_missing_required_tests_fail_before_execution(self):
        def run_missing(root):
            with patch('kernel.autoresearch.validation.shutil.which', return_value='node'), \
                    patch('kernel.autoresearch.validation.subprocess.run') as execute, \
                    contextlib.redirect_stderr(io.StringIO()) as errors:
                code = run_tests(root, include_plugins=True)
            return code, execute, errors.getvalue()

        with self.subTest('空仓库'):
            with tempfile.TemporaryDirectory(prefix='validation-empty-') as empty:
                code, execute, errors = run_missing(Path(empty))
            self.assertEqual(code, 2)
            execute.assert_not_called()
            self.assertIn('缺少必需离线行为测试', errors)

        with self.subTest('只有旧的 13 条显式 adapter/tools 不算覆盖'):
            with tempfile.TemporaryDirectory(prefix='validation-old-') as old:
                root = Path(old)
                for relative in ADAPTER_TOOL_TESTS:
                    write_fixture(root, relative)
                code, execute, errors = run_missing(root)
            self.assertEqual(code, 2)
            execute.assert_not_called()
            self.assertIn('缺少必需离线行为测试', errors)

        # 当前 31 条逐条缺失都必须在任何子进程之前返回 2，且错误里点名缺的那条。
        for relative in REQUIRED_TESTS:
            with self.subTest('逐条缺失', path=relative):
                with tempfile.TemporaryDirectory(prefix='validation-gap-') as gap:
                    root = Path(gap)
                    for candidate in REQUIRED_TESTS:
                        if candidate != relative:
                            write_fixture(root, candidate)
                    code, execute, errors = run_missing(root)
                self.assertEqual(code, 2)
                execute.assert_not_called()
                self.assertIn(Path(relative).name, errors)

        with self.subTest('缺 Node.js 返回 2'):
            with tempfile.TemporaryDirectory(prefix='validation-no-node-') as no_node:
                root = Path(no_node)
                for relative in REQUIRED_TESTS:
                    write_fixture(root, relative)
                with patch('kernel.autoresearch.validation.shutil.which', return_value=None), \
                        patch('kernel.autoresearch.validation.subprocess.run') as execute, \
                        contextlib.redirect_stderr(io.StringIO()) as errors:
                    code = run_tests(root, include_plugins=True)
            self.assertEqual(code, 2)
            execute.assert_not_called()
            self.assertIn('缺少 Node.js', errors.getvalue())

    def test_notification_python_suite_is_explicitly_routed(self):
        relative = 'tools/notifications/test_feishu_observer_sender.py'
        target = write_fixture(self.root, relative, '# fixture\n')
        expected = [sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover',
                    '-s', 'tools/notifications', '-p', 'test_feishu_observer_sender.py', '-q']
        code, commands = self.run_entry()
        self.assertEqual(code, 0)
        self.assertEqual(sum(argv == expected for argv, _ in commands), 1)
        code, commands = self.run_entry(fail=lambda argv: 39 if argv == expected else 0)
        self.assertEqual(code, 39)
        self.assertEqual(commands[-1][0], expected)
        target.unlink()
        code, commands = self.run_entry()
        self.assertEqual(code, 2)
        self.assertEqual(commands, [])

    def test_notification_interpreter_and_bounded_scope(self):
        decoy = write_fixture(self.root, 'temp/notifier-bridge.test.mjs')
        with patch.dict(os.environ, {'AR_TEST_PYTHON': 'invalid-inherited-python'}):
            code, commands = self.run_entry()
        self.assertEqual(code, 0)
        target = str(self.root / NOTIFICATION_TESTS[0])
        notification = [(argv, kwargs) for argv, kwargs in commands if target in argv]
        self.assertEqual(len(notification), 1)
        self.assertEqual(notification[0][1]['env']['AR_TEST_PYTHON'], sys.executable)
        self.assertFalse(any(str(decoy) in argv for argv, _ in commands))
        code, commands = self.run_entry(fail=lambda argv: 37 if target in argv else 0)
        self.assertEqual(code, 37)
        self.assertIn(target, commands[-1][0])

    def test_adapter_failure_reaches_caller(self):
        code, commands = self.run_entry(
            fail=lambda argv: 17 if '--test' in argv else 0)
        self.assertEqual(code, 17)
        self.assertEqual(len(commands), 4)
        self.assertTrue(self.node_commands(commands))

        r88 = str(self.root / 'kernel/hosts/dsh/plugins/question-handoff/r88-handoff-wiring.test.mjs')

        def fail_plugin(argv):
            return 23 if r88 in argv else 0

        code, commands = self.run_entry(fail=fail_plugin)
        self.assertEqual(code, 23)
        self.assertTrue(self.node_commands(commands))
        self.assertIn(r88, commands[-1][0])

    def assert_real_node_route(self):
        if shutil.which('node') is None:
            with tempfile.TemporaryDirectory(prefix='validation-e2e-no-node-') as no_node:
                root = Path(no_node)
                for relative in REQUIRED_TESTS:
                    write_fixture(root, relative)
                with patch('kernel.autoresearch.validation.shutil.which', return_value=None), \
                        patch('kernel.autoresearch.validation.subprocess.run') as execute:
                    code = run_tests(root, include_plugins=True)
            self.assertEqual(code, 2)
            execute.assert_not_called()
            return

        with tempfile.TemporaryDirectory(prefix='validation-e2e-') as real:
            root = Path(real).resolve()
            for relative in ('kernel/autoresearch/runtime/test_ok.py', 'tests/test_ok.py'):
                write_fixture(root, relative,
                              'import unittest\n\n'
                              'class Ok(unittest.TestCase):\n'
                              '    def test_ok(self):\n'
                              '        pass\n')
            markers = root / 'markers'
            markers.mkdir()
            for relative in REQUIRED_TESTS:
                write_fixture(root, relative, self.node_fixture(relative))
            write_fixture(root, 'tools/notifications/test_feishu_observer_sender.py',
                          'import unittest\nfrom pathlib import Path\nimport os\n'
                          'class NotificationProbe(unittest.TestCase):\n'
                          '    def test_routed(self):\n'
                          '        Path(os.environ["VALIDATION_TEST_MARKER_DIR"], "notification-python.log").write_text("ran")\n')
            with patch.dict(os.environ, {'VALIDATION_TEST_MARKER_DIR': str(markers)}), \
                    contextlib.redirect_stdout(io.StringIO()):
                code = run_tests(root, include_plugins=True)
            self.assertEqual(code, 0)
            self.assertEqual((markers / 'notification-python.log').read_text(), 'ran')
            for relative in REQUIRED_TESTS:
                log = markers / (Path(relative).name + '.log')
                self.assertTrue(log.is_file(), f'真实 Node 进程没有执行 {relative}')
                self.assertEqual(log.read_text(encoding='utf-8').splitlines(), ['ran'],
                                 f'{relative} 没有且仅执行一次')

    @staticmethod
    def node_fixture(relative):
        imports = ("import { appendFileSync } from 'node:fs'\n"
                   "import path from 'node:path'\n"
                   "import { fileURLToPath } from 'node:url'\n")
        body = ("const here = fileURLToPath(import.meta.url)\n"
                "appendFileSync(path.join(process.env.VALIDATION_TEST_MARKER_DIR, "
                "path.basename(here) + '.log'), 'ran\\n')\n")
        if relative in ADAPTER_TOOL_TESTS:
            imports += "import test from 'node:test'\nimport assert from 'node:assert'\n"
            body += "test('harmless route probe', () => { assert.equal(1 + 1, 2) })\n"
        return imports + body


if __name__ == '__main__':
    unittest.main()
