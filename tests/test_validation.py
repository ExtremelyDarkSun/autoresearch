# GENERATED-BY: DSH agent
# LAST-EDIT: 2026-12-10
# PURPOSE: Verify offline adapter tests are executed by the unified selftest entry.
# ORIGIN: kernel.autoresearch.validation.run_tests
# CUMULATIVE-DELTA: Add isolated command-routing, opt-out and failure-propagation cases, including temporary installation and explicit material/binding/staging tools.
import contextlib
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from kernel.autoresearch.validation import run_tests


ADAPTER_TESTS = (
    'continuable-observer.test.mjs',
    'continuable-pool.test.mjs',
    'framework-input.test.mjs',
    'install-continuable.test.mjs',
)


HOST_TOOL_TESTS = (
    'framework-materials.test.mjs',
    'stage-portable-observer.test.mjs',
    'topic-binding.test.mjs',
)


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='validation-tests-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.adapter = self.root / 'kernel/adapters/dsh-source/dsh-goal-observer'
        self.adapter.mkdir(parents=True)
        for name in ADAPTER_TESTS:
            (self.adapter / name).write_text('// fixture\n', encoding='utf-8')
        self.tools = self.root / 'kernel/hosts/dsh/tools'
        self.tools.mkdir(parents=True)
        for name in HOST_TOOL_TESTS:
            (self.tools / name).write_text('// fixture\n', encoding='utf-8')

    def run_entry(self, *, include_plugins=True, fail_adapter=False):
        commands = []

        def execute(argv, **kwargs):
            commands.append((argv, kwargs))
            failed = fail_adapter and '--test' in argv
            return subprocess.CompletedProcess(argv, 17 if failed else 0)

        with patch('kernel.autoresearch.validation.shutil.which', return_value='node'), \
                patch('kernel.autoresearch.validation.subprocess.run', side_effect=execute), \
                contextlib.redirect_stdout(io.StringIO()):
            code = run_tests(self.root, include_plugins=include_plugins)
        return code, commands

    def test_plugins_execute_offline_observer_adapters_once(self):
        code, commands = self.run_entry()
        self.assertEqual(code, 0)
        adapter_commands = [argv for argv, _ in commands if '--test' in argv]
        self.assertEqual(len(adapter_commands), 1)
        self.assertEqual(adapter_commands[0][:2], ['node', '--test'])
        self.assertEqual(set(adapter_commands[0][2:]),
                         {str(self.adapter / name) for name in ADAPTER_TESTS}
                         | {str(self.tools / name) for name in HOST_TOOL_TESTS})
        self.assertIn(str(self.adapter / 'install-continuable.test.mjs'),
                      adapter_commands[0])
        for _, kwargs in commands:
            self.assertEqual(kwargs['cwd'], self.root)
            self.assertNotIn('stdout', kwargs)
            self.assertNotIn('stderr', kwargs)

    def test_without_plugins_does_not_execute_adapters(self):
        code, commands = self.run_entry(include_plugins=False)
        self.assertEqual(code, 0)
        self.assertEqual(len(commands), 2)
        self.assertFalse(any('--test' in argv for argv, _ in commands))

    def test_missing_adapter_tests_fail_before_execution(self):
        with tempfile.TemporaryDirectory(prefix='validation-missing-') as empty:
            with patch('kernel.autoresearch.validation.shutil.which', return_value='node'), \
                    patch('kernel.autoresearch.validation.subprocess.run') as execute, \
                    contextlib.redirect_stderr(io.StringIO()) as errors:
                code = run_tests(Path(empty), include_plugins=True)
        self.assertEqual(code, 2)
        execute.assert_not_called()
        self.assertIn('缺少观察者离线测试', errors.getvalue())

    def test_adapter_failure_reaches_caller(self):
        code, _ = self.run_entry(fail_adapter=True)
        self.assertEqual(code, 17)


if __name__ == '__main__':
    unittest.main()
