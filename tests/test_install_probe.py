# GENERATED-BY: Kaggle 自助安装隔离探针测试, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-16 +08:00；既有自动发现测试内加 subTest 覆盖空格路径、set "DSH_CLI=…" 与拒绝猜测，测试发现数不变
# PURPOSE: 只用隔离临时夹具验证 install_probe 的 SDK 根解析、目录形态拒绝、环境/已安装 dsh 推断、专属临时输出、回执核验与失败语义；不启动真实宿主、不写真实配置、不联网。
# ORIGIN: kernel/autoresearch/install_probe.py、tools/probe_kaggle_host.mjs 的 result.json 结构、docs/KAGGLE_HOST.md。
# CUMULATIVE-DELTA: 首版：合成成功/失败回执，动态检查数量（不写死总数），缺测试 SDK 与工作区可用分开，验证受保护位置拒绝与 stdout 越界 result 拒绝；追加同测试内 subTest：引号空格路径、被引用的 set "DSH_CLI=…js" 发现，未引用/相对/未解析/非引号 set 仍拒绝。
from __future__ import annotations

import copy
import json
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parents[1]
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from kernel.autoresearch import install_probe as ip


def _write(path, text='export {}\n'):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')
    return path


def make_core_sdk(base):
    sdk = base / 'sdk'
    _write(sdk / 'packages' / 'compaction' / 'compaction-basic' / 'package.json',
           json.dumps({'name': '@deepseek-ai/dsh-compaction-basic'}) + '\n')
    _write(sdk / 'packages' / 'compaction' / 'compaction-basic' / 'lib' / 'index.js',
           'export function runIncrementalCompaction() {}\n')
    return sdk


def make_probe_sdk(base):
    sdk = make_core_sdk(base)
    for relative in ip.PROBE_SDK_FILES:
        text = json.dumps({'name': '@deepseek-ai/dsh', 'private': True}) + '\n' \
            if relative == 'package.json' else 'export {}\n'
        _write(sdk / relative, text)
    return sdk


def synthetic_result(out_root, run_dir, runtime, *, extra_checks=()):
    checks = [{'name': name, 'ok': True} for name in ip.REQUIRED_PROBE_CHECKS]
    checks.extend(copy.deepcopy(list(extra_checks)))
    return {
        'schema': ip.PROBE_SCHEMA,
        'status': 'pass',
        'errors': [],
        'checks': checks,
        'scope': {
            'runtime_root': str(runtime),
            'repo_root': str(REPO),
            'out_root': str(out_root),
            'run_dir': str(run_dir),
            'mode': 'kaggle-host-generated',
            'external_actions': False,
            'real_model_used': False,
            'real_profile_used': False,
            'plugin_controls': True,
            'workspace': str(run_dir / 'ws'),
            'dsh_home': str(run_dir / 'dsh-home'),
            'dsh_profile_dir': str(run_dir / 'profile'),
            'sdk_profile_dir': str(run_dir / 'sdk-profile'),
            'fragment_out': str(run_dir / 'fragment-out'),
            'fragment_generated': str(run_dir / 'fragment-out' / 'fragment.yml'),
        },
        'kaggle_host': {
            'status': 'fragment-ready-not-loaded',
            'host_loaded': False,
            'plugin_controls': True,
            'initialized_workspace': True,
        },
        'plugin_controls': {
            'enabled': True,
            'initial': {'controls': 'enabled'},
            'final': {'effective': {}},
            'approval_requests': [],
        },
        'adapter_calls': 0,
        'tools': {'schema_sha256': 'a' * 64},
        'unload': {
            'entry_disposed': True,
            'workspace_tools_after_entry_dispose': [],
            'plugin_control_definition_absent_after_entry_dispose': True,
            'service_absent_after_entry_dispose': True,
        },
        'restart_process': {
            'exit_status': 0,
            'parent_pid': 100,
            'child_pid': 101,
            'report': {'workspace_host_absent': True},
        },
        'controls_restart_process': {
            'exit_status': 0,
            'parent_pid': 200,
            'child_pid': 201,
            'report': {
                'sdk_booted': True,
                'loader_active': True,
                'host_present': True,
                'host_active': True,
                'schema_sha256': 'a' * 64,
            },
        },
    }


class InstallProbeTests(unittest.TestCase):
    def setUp(self):
        self._env = mock.patch.dict(os.environ, {}, clear=False)
        self._env.start()
        for key in ip.SDK_ENV_FIELDS + ('DSH_HOME', 'DSH_PROFILE_DIR'):
            os.environ.pop(key, None)
        self.tmp = tempfile.TemporaryDirectory(prefix='install-probe-test-')
        self.base = Path(self.tmp.name).resolve()
        self.sdk = make_probe_sdk(self.base / 'full')

    def tearDown(self):
        self.tmp.cleanup()
        self._env.stop()

    # ---------- SDK 根解析 ----------

    def test_resolve_runtime_explicit_full_and_minimal_core(self):
        self.assertEqual(ip.resolve_runtime(self.sdk), self.sdk.resolve())
        self.assertEqual(ip.resolve_runtime(str(self.sdk)), self.sdk.resolve())
        core = make_core_sdk(self.base / 'core-only')
        self.assertEqual(ip.resolve_runtime(core), core.resolve())

    def test_resolve_runtime_does_not_execute_anything(self):
        with (
            mock.patch.object(ip.shutil, 'which', side_effect=AssertionError('must not look up PATH')),
            mock.patch.object(ip.subprocess, 'run', side_effect=AssertionError('must not execute')),
        ):
            self.assertEqual(ip.resolve_runtime(self.sdk), self.sdk.resolve())

    def test_resolve_runtime_rejects_missing_relative_file_and_asar(self):
        with self.assertRaises(ValueError):
            ip.resolve_runtime(self.base / 'missing-sdk')
        with self.assertRaises(ValueError):
            ip.resolve_runtime(Path('relative-sdk-must-not-be-guessed'))
        with self.assertRaises(ValueError):
            ip.resolve_runtime('')
        file_path = _write(self.base / 'not-a-dir', 'x\n')
        with self.assertRaises(ValueError):
            ip.resolve_runtime(file_path)

        asar_file = _write(self.base / 'app.asar', 'not an archive fixture\n')
        with self.assertRaises(ValueError) as caught:
            ip.resolve_runtime(asar_file)
        self.assertIn('app.asar', str(caught.exception))
        with self.assertRaises(ValueError) as caught:
            ip.resolve_runtime(self.base / 'app.asar' / 'dsh')
        self.assertIn('app.asar', str(caught.exception))

    def test_resolve_runtime_rejects_missing_build_artifacts(self):
        empty_core = make_core_sdk(self.base / 'empty-core')
        _write(empty_core / 'packages' / 'compaction' / 'compaction-basic' / 'lib' / 'index.js', '')
        with self.assertRaises(ValueError) as caught:
            ip.resolve_runtime(empty_core)
        self.assertIn('实际构建产物', str(caught.exception))

        source_only = self.base / 'source-only'
        _write(source_only / 'packages' / 'compaction' / 'compaction-basic' / 'package.json',
               '{"name":"@deepseek-ai/dsh-compaction-basic"}\n')
        _write(source_only / 'packages' / 'compaction' / 'compaction-basic' / 'src' / 'index.ts',
               'export function runIncrementalCompaction() {}\n')
        with self.assertRaises(ValueError):
            ip.resolve_runtime(source_only)

    def test_resolve_runtime_environment_fields_and_explicit_priority(self):
        explicit = self.sdk
        env_a = make_core_sdk(self.base / 'env-a')
        env_b = make_core_sdk(self.base / 'env-b')
        env_c = make_core_sdk(self.base / 'env-c')

        with mock.patch.dict(os.environ, {'AUTORESEARCH_DSH_ROOT': str(env_a)}):
            self.assertEqual(ip.resolve_runtime(), env_a.resolve())
            self.assertEqual(ip.resolve_runtime(explicit), explicit.resolve())

        for field, value in (
            ('AUTORESEARCH_DSH_ROOT', env_a),
            ('KAGGLE_DSH_SDK_ROOT', env_b),
            ('DSH_SDK_ROOT', env_c),
        ):
            with self.subTest(field=field):
                with mock.patch.dict(os.environ, {field: str(value)}):
                    self.assertEqual(ip.resolve_runtime(), value.resolve())

        with mock.patch.dict(os.environ, {
            'AUTORESEARCH_DSH_ROOT': str(env_a),
            'DSH_SDK_ROOT': str(env_b),
        }):
            with self.assertRaises(ValueError) as caught:
                ip.resolve_runtime()
            self.assertIn('不同实体目录', str(caught.exception))

        with mock.patch.dict(os.environ, {
            'AUTORESEARCH_DSH_ROOT': str(env_a),
            'KAGGLE_DSH_SDK_ROOT': str(self.base / 'missing-env-sdk'),
        }):
            with self.assertRaises(ValueError):
                ip.resolve_runtime()

        with mock.patch.dict(os.environ, {'AUTORESEARCH_DSH_ROOT': ''}):
            with mock.patch.object(ip.shutil, 'which', return_value=None):
                with self.assertRaises(ValueError):
                    ip.resolve_runtime()

    def test_resolve_runtime_infers_single_sdk_from_installed_dsh(self):
        infer_sdk = make_core_sdk(self.base / 'infer')
        dsh_entry = _write(infer_sdk / 'bin' / 'dsh.js', '// fixture entry\n')
        with mock.patch.object(ip.shutil, 'which', side_effect=lambda name: str(dsh_entry) if name == 'dsh' else None):
            with mock.patch.object(ip.subprocess, 'run', side_effect=AssertionError('must not execute dsh')):
                self.assertEqual(ip.resolve_runtime(), infer_sdk.resolve())

        shim_sdk = make_core_sdk(self.base / 'shimmed')
        target = _write(shim_sdk / 'bin' / 'dsh.js', '// fixture entry\n')
        shim = _write(self.base / 'shim' / 'dsh.cmd',
                      '@"' + '%~dp0' + os.sep + '..' + os.sep + 'shimmed' + os.sep
                      + 'sdk' + os.sep + 'bin' + os.sep + 'dsh.js" %*\n')
        with mock.patch.object(ip.shutil, 'which', side_effect=lambda name: str(shim) if name == 'dsh' else None):
            self.assertEqual(ip.resolve_runtime(), target.parents[1].resolve())

        spaced_sdk = make_core_sdk(self.base / 'shim sdk with spaces')
        spaced_entry = _write(spaced_sdk / 'apps' / 'cli' / 'lib' / 'bin.js', '// fixture entry\n')
        accepted = {
            'direct-quoted-path-with-spaces': '@"' + str(spaced_entry) + '" %*\n',
            'set-dsh-cli-with-spaces': '@echo off\nsetlocal\nset "DSH_CLI=' + str(spaced_entry)
                                       + '"\nnode "%DSH_CLI%" --profile headless %*\n',
        }
        rejected = {
            'unresolved-variable': 'node "%DSH_CLI%" %*\n',
            'set-without-use': 'set "DSH_CLI=' + str(spaced_entry) + '"\nnode other.js %*\n',
            'set-relative-value': 'set "DSH_CLI=..\\shim sdk with spaces\\sdk\\apps\\cli\\lib\\bin.js"\n'
                                  'node "%DSH_CLI%" %*\n',
            'set-unquoted-syntax': 'set DSH_CLI=' + str(spaced_entry) + '\nnode "%DSH_CLI%" %*\n',
            'set-unresolved-value': 'set "DSH_CLI=%OTHER%\\apps\\cli\\lib\\bin.js"\nnode "%DSH_CLI%" %*\n',
        }
        for case, text in accepted.items():
            with self.subTest(case=case):
                case_shim = _write(self.base / ('shim-' + case) / 'dsh.cmd', text)
                with mock.patch.object(ip.shutil, 'which',
                                       side_effect=lambda name, value=case_shim: str(value) if name == 'dsh' else None):
                    with mock.patch.object(ip.subprocess, 'run', side_effect=AssertionError('must not execute dsh')):
                        self.assertEqual(ip.resolve_runtime(), spaced_sdk.resolve())
        for case, text in rejected.items():
            with self.subTest(case='reject-' + case):
                case_shim = _write(self.base / ('shim-' + case) / 'dsh.cmd', text)
                with mock.patch.object(ip.shutil, 'which',
                                       side_effect=lambda name, value=case_shim: str(value) if name == 'dsh' else None):
                    with mock.patch.object(ip.subprocess, 'run', side_effect=AssertionError('must not execute dsh')):
                        with self.assertRaises(ValueError):
                            ip.resolve_runtime()

        plain = _write(self.base / 'plain' / 'dsh', 'not an sdk root\n')
        with mock.patch.object(ip.shutil, 'which', side_effect=lambda name: str(plain) if name == 'dsh' else None):
            with self.assertRaises(ValueError):
                ip.resolve_runtime()

    # ---------- run_probe 辅助 ----------

    def _fake_probe(self, *, result_factory=None, stdout_factory=None,
                    returncode=0, stderr='', write_result=True):
        calls = []
        state = {}

        def fake_run(argv, **kwargs):
            calls.append((argv, kwargs))
            out_root = Path(argv[argv.index('--out') + 1])
            run_dir = out_root / 'probe-fixture'
            run_dir.mkdir(parents=True, exist_ok=False)
            result_path = run_dir / 'result.json'
            data = result_factory(out_root, run_dir) if result_factory else None
            if data is not None and write_result:
                result_path.write_text(json.dumps(data), encoding='utf-8')
            if stdout_factory:
                stdout_text = stdout_factory(out_root, run_dir, result_path)
            elif result_path.is_file():
                stdout_text = json.dumps({
                    'schema': ip.PROBE_SCHEMA,
                    'status': 'pass' if returncode == 0 else 'fail',
                    'run_dir': str(run_dir),
                    'result': str(result_path),
                    'checks': [],
                    'errors': [],
                })
            else:
                stdout_text = ''
            state.update(out_root=out_root, run_dir=run_dir, result_path=result_path)
            return subprocess.CompletedProcess(argv, returncode, stdout=stdout_text, stderr=stderr)

        return fake_run, calls, state

    @contextmanager
    def _patched(self, fake_run, *, node=True, temp_base=None):
        node_path = _write(self.base / 'bin' / 'node', 'fixture node\n')

        def which(name):
            if name == 'node' and node:
                return str(node_path)
            return None

        with mock.patch.object(ip, '_temp_base', return_value=self.base if temp_base is None else temp_base), \
                mock.patch.object(ip.shutil, 'which', side_effect=which), \
                mock.patch.object(ip.subprocess, 'run', side_effect=fake_run):
            yield

    def _mutated(self, mutate):
        def factory(out_root, run_dir):
            data = synthetic_result(out_root, run_dir, self.sdk)
            mutate(data, out_root, run_dir)
            return data
        return factory

    def _assert_receipt_rejected(self, mutate, *, contains=None):
        fake, calls, _state = self._fake_probe(result_factory=self._mutated(mutate))
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(len(calls), 1)
        self.assertIsInstance(caught.exception, ValueError)
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_result_invalid')
        self.assertNotIn('已加载', str(caught.exception))
        if contains:
            self.assertIn(contains, str(caught.exception))

    # ---------- run_probe 成功与调用形状 ----------

    def test_run_probe_success_uses_required_argv_and_temp_output(self):
        extra = [
            {'name': 'fixture extra check one', 'ok': True},
            {'name': 'fixture extra check two', 'ok': True},
        ]

        def factory(out_root, run_dir):
            return synthetic_result(out_root, run_dir, self.sdk, extra_checks=extra)

        fake, calls, state = self._fake_probe(result_factory=factory)
        with self._patched(fake):
            info = ip.run_probe(self.sdk)

        self.assertEqual(len(calls), 1)
        argv, kwargs = calls[0]
        self.assertEqual(Path(argv[0]).name.lower(), 'node')
        self.assertEqual(argv[1], str(ip.PROBE_SCRIPT))
        self.assertIn('--plugin-controls', argv)
        self.assertEqual(argv[argv.index('--python') + 1], sys.executable)
        self.assertEqual(argv[argv.index('--runtime-root') + 1], str(self.sdk.resolve()))
        out_root = Path(argv[argv.index('--out') + 1])
        self.assertTrue(out_root.name.startswith(ip.TEMP_PREFIX))
        self.assertFalse(ip._within(out_root, ip.REPO))
        self.assertFalse(ip._within(out_root, self.sdk))
        self.assertEqual(kwargs.get('cwd'), str(ip.REPO))
        self.assertFalse(kwargs.get('shell', False))

        self.assertTrue(info['ok'])
        self.assertEqual(info['status'], 'isolated-probe-passed')
        self.assertEqual(info['result'], str(state['result_path']))
        self.assertTrue(Path(info['result']).is_file())
        expected_total = len(ip.REQUIRED_PROBE_CHECKS) + len(extra)
        self.assertEqual(info['checks'], expected_total)
        self.assertEqual(info['checks_passed'], expected_total)
        self.assertEqual(info['checks_total'], expected_total)
        self.assertEqual(info['host_loaded'], 'unverified')
        self.assertFalse(info['model_behavior_verified'])
        self.assertTrue(info['isolation']['external_actions'] is False)
        self.assertTrue(info['isolation']['plugin_controls'] is True)

    def test_run_probe_does_not_hardcode_check_count(self):
        counts = []
        for number in (1, 5):
            extra = [{'name': f'fixture extra check {index}', 'ok': True} for index in range(number)]

            def factory(out_root, run_dir, extra=extra):
                return synthetic_result(out_root, run_dir, self.sdk, extra_checks=extra)

            fake, _calls, _state = self._fake_probe(result_factory=factory)
            with self._patched(fake):
                info = ip.run_probe(self.sdk)
            counts.append(info['checks'])
        self.assertEqual(counts, [len(ip.REQUIRED_PROBE_CHECKS) + 1,
                                  len(ip.REQUIRED_PROBE_CHECKS) + 5])

    def test_run_probe_accepts_receipt_without_optional_nested_sections(self):
        def mutate(data, _out, _run):
            for key in ('schema', 'errors', 'kaggle_host', 'plugin_controls', 'unload',
                        'restart_process', 'controls_restart_process', 'adapter_calls', 'tools'):
                data.pop(key, None)
            data['scope'].pop('mode', None)
            data['scope'].pop('plugin_controls', None)

        fake, _calls, _state = self._fake_probe(result_factory=self._mutated(mutate))
        with self._patched(fake):
            info = ip.run_probe(self.sdk)
        self.assertEqual(info['status'], 'isolated-probe-passed')
        self.assertEqual(info['checks'], len(ip.REQUIRED_PROBE_CHECKS))

    # ---------- run_probe 失败 ----------

    def test_run_probe_failure_does_not_claim_loaded(self):
        def factory(out_root, run_dir):
            data = synthetic_result(out_root, run_dir, self.sdk)
            data['status'] = 'fail'
            data['checks'][0]['ok'] = False
            data['errors'] = ['fixture failure']
            return data

        fake, calls, state = self._fake_probe(result_factory=factory, returncode=1, stderr='fixture failure')
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        exc = caught.exception
        self.assertEqual(len(calls), 1)
        self.assertEqual(getattr(exc, 'code', None), 'probe_failed')
        self.assertEqual(getattr(exc, 'result', None), str(state['result_path']))
        message = str(exc)
        self.assertIn('exit=1', message)
        self.assertIn('真实宿主未加载', message)
        self.assertNotIn('已加载', message)

    def test_run_probe_reports_missing_test_sdk_distinct_from_workspace(self):
        core_only = make_core_sdk(self.base / 'core-only-missing-testkit')
        with mock.patch.object(ip.subprocess, 'run', side_effect=AssertionError('must not execute probe')):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(core_only)
        exc = caught.exception
        self.assertEqual(getattr(exc, 'code', None), 'probe_test_sdk_missing')
        message = str(exc)
        self.assertIn('测试 SDK', message)
        self.assertIn('本地工作区仍可用', message)
        self.assertIn('真实宿主未加载', message)
        self.assertNotIn('已加载', message)

    def test_run_probe_reports_missing_node_without_claiming_loaded(self):
        fake, calls, _state = self._fake_probe(result_factory=lambda out, run: synthetic_result(out, run, self.sdk))
        with self._patched(fake, node=False):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(calls, [])
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_node_missing')
        self.assertIn('本地工作区仍可用', str(caught.exception))
        self.assertNotIn('已加载', str(caught.exception))

    def test_run_probe_reports_missing_module_on_nonzero_exit_as_test_sdk_missing(self):
        fake, calls, _state = self._fake_probe(
            result_factory=lambda out, run: None,
            returncode=1,
            stderr="Error: Cannot find module 'fixture/packages/test-support/agent-loop-testkit/lib/index.js'\n",
        )
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(len(calls), 1)
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_test_sdk_missing')
        message = str(caught.exception)
        self.assertIn('本地工作区仍可用', message)
        self.assertIn('真实宿主未加载', message)
        self.assertNotIn('已加载', message)

    def test_run_probe_rejects_protected_temp_locations_before_running(self):
        fake, calls, _state = self._fake_probe(result_factory=lambda out, run: synthetic_result(out, run, self.sdk))
        bad_locations = [ip.REPO, self.sdk, self.base / '.dsh', self.base / 'profiles-desktop']
        for bad in bad_locations:
            with self.subTest(location=str(bad)):
                if bad not in (ip.REPO, self.sdk):
                    bad.mkdir(parents=True, exist_ok=True)
                with self._patched(fake, temp_base=bad):
                    with self.assertRaises(ValueError) as caught:
                        ip.run_probe(self.sdk)
                self.assertEqual(calls, [])
                self.assertIn('拒绝', str(caught.exception))

    # ---------- 回执结构/隔离标记/关键检查 ----------

    def test_run_probe_rejects_wrong_or_failed_receipt_fields(self):
        cases = [
            ('schema', lambda data, out, run: data.update(schema='other/v1'), 'schema'),
            ('status', lambda data, out, run: data.update(status='fail'), 'status'),
            ('errors', lambda data, out, run: data.update(errors=['boom']), 'errors'),
            ('checks-not-list', lambda data, out, run: data.update(checks=[]), 'checks'),
            ('check-failed', lambda data, out, run: data['checks'][0].update(ok=False), '未通过检查'),
            ('repo-root', lambda data, out, run: data['scope'].update(repo_root=str(self.base / 'other-repo')), 'repo_root'),
            ('runtime-root', lambda data, out, run: data['scope'].update(runtime_root=str(self.base / 'other-sdk')), 'runtime_root'),
            ('out-root', lambda data, out, run: data['scope'].update(out_root=str(self.base / 'other-out')), 'out_root'),
            ('run-dir', lambda data, out, run: data['scope'].update(run_dir=str(out / 'other-run')), 'run_dir'),
            ('workspace-outside', lambda data, out, run: data['scope'].update(workspace=str(out / 'outside-ws')), 'workspace'),
            ('external-actions', lambda data, out, run: data['scope'].update(external_actions=True), 'external_actions'),
            ('real-model', lambda data, out, run: data['scope'].update(real_model_used=True), 'real_model_used'),
            ('real-profile', lambda data, out, run: data['scope'].update(real_profile_used=True), 'real_profile_used'),
            ('plugin-controls', lambda data, out, run: data['scope'].update(plugin_controls=False), 'plugin_controls'),
            ('mode', lambda data, out, run: data['scope'].update(mode='other'), 'mode'),
            ('adapter-calls', lambda data, out, run: data.update(adapter_calls=1), 'adapter_calls'),
            ('host-loaded', lambda data, out, run: data.update(host_loaded='loaded'), 'host_loaded'),
            ('kaggle-host-loaded', lambda data, out, run: data['kaggle_host'].update(host_loaded=True), 'host_loaded'),
            ('kaggle-host-status', lambda data, out, run: data['kaggle_host'].update(status='loaded'), 'kaggle_host.status'),
            ('plugin-controls-disabled', lambda data, out, run: data['plugin_controls'].update(enabled=False), 'plugin_controls.enabled'),
            ('unload-disposed', lambda data, out, run: data['unload'].update(entry_disposed=False), 'entry_disposed'),
            ('unload-tools', lambda data, out, run: data['unload'].update(workspace_tools_after_entry_dispose=['x']), 'workspace_tools_after_entry_dispose'),
            ('restart-exit', lambda data, out, run: data['restart_process'].update(exit_status=1), 'restart_process.exit_status'),
            ('controls-restart-exit', lambda data, out, run: data['controls_restart_process'].update(exit_status=1), 'controls_restart_process.exit_status'),
            ('controls-restart-host', lambda data, out, run: data['controls_restart_process']['report'].update(host_present=False), 'host_present'),
            ('controls-restart-schema', lambda data, out, run: data['controls_restart_process']['report'].update(schema_sha256='b' * 64), 'schema'),
        ]
        for label, mutate, contains in cases:
            with self.subTest(case=label):
                self._assert_receipt_rejected(mutate, contains=contains)

    def test_run_probe_rejects_missing_key_switch_undo_restart_checks(self):
        for removed in (
            'tool schema request_plan_audit', 'host installationObservation has eight tools',
            'plugin controls enabled in host',
            'workspace_plugins disables plan-author at runtime for current session',
            'workspace_plugins undo restores plan-author gate',
            'another process remounts real host with plugin controls',
            'another process sees no enabled workspace-host after restart',
            'all probe writable paths are under run_dir',
            'real model never called',
        ):
            with self.subTest(removed=removed):
                def mutate(data, out, run, removed=removed):
                    data['checks'] = [item for item in data['checks'] if item.get('name') != removed]
                self._assert_receipt_rejected(mutate, contains='缺少关键真实开关/撤销/重启检查')

    def test_run_probe_rejects_result_path_outside_dedicated_temp_output(self):
        outside = self.base / 'outside-result.json'

        def factory(out_root, run_dir):
            data = synthetic_result(out_root, run_dir, self.sdk)
            outside.write_text(json.dumps(data), encoding='utf-8')
            return data

        def stdout_factory(out_root, run_dir, result_path):
            return json.dumps({
                'schema': ip.PROBE_SCHEMA,
                'status': 'pass',
                'run_dir': str(run_dir),
                'result': str(outside),
                'checks': [],
                'errors': [],
            })

        fake, _calls, _state = self._fake_probe(result_factory=factory, stdout_factory=stdout_factory)
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_result_invalid')
        self.assertIn('不在本次专属临时输出内', str(caught.exception))
        self.assertNotIn('已加载', str(caught.exception))

    def test_run_probe_rejects_missing_or_ambiguous_result_file(self):
        fake, _calls, _state = self._fake_probe(
            result_factory=lambda out, run: None,
            stdout_factory=lambda out, run, result_path: json.dumps({
                'schema': ip.PROBE_SCHEMA, 'status': 'pass', 'run_dir': str(run),
                'result': str(result_path), 'checks': [], 'errors': [],
            }),
        )
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_result_missing')

        def two_runs(out_root, run_dir):
            other = out_root / 'probe-other'
            other.mkdir()
            (other / 'result.json').write_text('{}', encoding='utf-8')
            return synthetic_result(out_root, run_dir, self.sdk)

        fake, _calls, _state = self._fake_probe(
            result_factory=two_runs,
            stdout_factory=lambda out, run, result_path: json.dumps({'status': 'pass'}),
        )
        with self._patched(fake):
            with self.assertRaises(ValueError) as caught:
                ip.run_probe(self.sdk)
        self.assertEqual(getattr(caught.exception, 'code', None), 'probe_result_invalid')
        self.assertIn('多个 result.json', str(caught.exception))


if __name__ == '__main__':
    unittest.main(verbosity=2)
