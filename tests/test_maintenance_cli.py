# GENERATED-BY: maintenance CLI black-box acceptance
# LAST-EDIT: 2026-12-24 include docs fixture; previously: 2026-12-16（补充插件开关字节不变、本地 Git 元数据、缺失布局标记与 sqlite 旁文件拒绝 apply）
# PURPOSE: 黑盒验收 research.py version/update/rollback：只读预览、受管规则升级、最近一次回滚与安全边界。
# ORIGIN: 用户要求的统一维护接口与 tools/upgrade_workspace 的受管规则边界。
# CUMULATIVE-DELTA: copy all linked docs in test framework; previously: 首版。仅用 subprocess 调真实 CLI；临时合成工作区；无网络；Windows/Linux 通用。
#   2026-12-16 增补有效 plugin-switches.json 在 update/rollback 前后字节一致的断言；
#   新增临时真实本地 Git 仓库（无网络、显式本地身份）校验 framework_git 的 commit/branch/dirty
#   及非 Git 子目录不误识别父仓；新增缺失布局标记、sqlite 旁文件拒绝 --apply 且零写入测试。
"""维护 CLI 的独立黑盒测试。

只通过 ``research.py`` 子进程与文件系统观察验收，不 import 仓库内模块，
不调用真实 Git 网络/远端，也不触碰仓库外的真实配置或专题；本地 Git 夹具
只使用临时目录与显式本地身份。
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
RESEARCH = REPO / 'research.py'
MANIFEST_REL = '.autoresearch/layout-manifest.json'
LAYOUT_REL = '.autoresearch/workspace-layout.json'
DB_REL = '.autoresearch/runtime.sqlite3'
INTENT_POLICY_REL = '.autoresearch/intent_monitor_policy.json'
PLUGIN_SWITCHES_REL = '.autoresearch/plugin-switches.json'
# 有效的 plugin-switches.json（schema 与布尔值符合 workspace-host 校验；安全锁定项未关闭）。
PLUGIN_SWITCHES_TEXT = (
    '{\n'
    '  "schema": "workspace-plugin-switches/v1",\n'
    '  "frozenDefaults": {\n'
    '    "communication": true,\n'
    '    "goal-observer": true,\n'
    '    "self-repair": false,\n'
    '    "question-handoff": false,\n'
    '    "plan-author": false,\n'
    '    "status-review": false,\n'
    '    "kaggle-context": true,\n'
    '    "kaggle-tool-view": false\n'
    '  },\n'
    '  "workspace": {\n'
    '    "status-review": true,\n'
    '    "kaggle-context": false\n'
    '  }\n'
    '}\n')
ENTRY = 'AGENTS.md'
CORE = 'AutoDL实验/框架/contracts/research_core.md'
INSTRUCTION = 'AutoDL实验/框架/instructions/behavior_alignment.md'
TEMPLATE_FILE = 'AutoDL实验/框架/templates/trajectory_review.template.md'


def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def tree_state(root):
    """记录目录下全部目录与文件字节摘要（不比较 mtime）。"""
    root = Path(root)
    files, dirs = {}, []
    for path in sorted(root.rglob('*')):
        relative = path.relative_to(root).as_posix()
        if path.is_symlink():
            files[relative] = 'symlink:' + os.readlink(path)
        elif path.is_dir():
            dirs.append(relative)
        elif path.is_file():
            files[relative] = sha256_file(path)
    return {'files': files, 'dirs': dirs}


class MaintenanceCliTests(unittest.TestCase):
    maxDiff = 4000

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix='maint-cli-')
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.cwd = self.base / 'cwd'
        self.cwd.mkdir()

    # ---- 子进程与 JSON 契约 -------------------------------------------------

    def _env(self):
        env = os.environ.copy()
        env['PYTHONUTF8'] = '1'
        env['PYTHONIOENCODING'] = 'utf-8'
        env['PYTHONDONTWRITEBYTECODE'] = '1'
        return env

    def _run_script(self, script, *args, cwd=None):
        return subprocess.run(
            [sys.executable, '-X', 'utf8', '-B', str(script), *[str(a) for a in args]],
            cwd=str(cwd or self.cwd), env=self._env(), capture_output=True,
            encoding='utf-8', errors='replace', timeout=240)

    def run_raw(self, *args):
        return self._run_script(RESEARCH, *args)

    def run_json(self, *args):
        return self.run_json_at(RESEARCH, *args)

    def run_json_at(self, script, *args):
        proc = self._run_script(script, *args)
        try:
            payload = json.loads(proc.stdout)
        except ValueError:
            self.fail('CLI 未输出合法 JSON：script=%r args=%r rc=%s\nstdout=%r\nstderr=%r'
                      % (script, args, proc.returncode, proc.stdout, proc.stderr))
        self.assertIsInstance(payload, dict, 'CLI JSON 顶层必须是对象：%r' % (payload,))
        return proc, payload

    def run_git(self, cwd, *args):
        """只操作临时本地仓库：显式隔离全局配置，不联网、不依赖本机身份。"""
        env = self._env()
        env['GIT_CONFIG_NOSYSTEM'] = '1'
        env['GIT_CONFIG_GLOBAL'] = os.devnull
        env['GIT_TERMINAL_PROMPT'] = '0'
        proc = subprocess.run(
            ['git', '-C', str(cwd), *[str(a) for a in args]],
            cwd=str(self.cwd), env=env, capture_output=True,
            encoding='utf-8', errors='replace', timeout=60)
        self.assertEqual(proc.returncode, 0,
                         'git %r 失败：\nstdout=%s\nstderr=%s'
                         % (args, proc.stdout, proc.stderr))
        return proc.stdout.strip()

    def assert_json_contract(self, payload, *, need_applied=True):
        self.assertIn('ok', payload)
        self.assertIsInstance(payload['ok'], bool)
        self.assertIn('host_loaded', payload)
        self.assertEqual(payload['host_loaded'], 'unverified')
        if need_applied:
            self.assertIn('applied', payload)
            self.assertIsInstance(payload['applied'], bool)

    def assert_exit_matches(self, proc, payload, context=''):
        message = '%s rc=%s payload=%r stderr=%r' % (
            context, proc.returncode, payload, proc.stderr)
        if payload.get('ok') is True:
            self.assertEqual(proc.returncode, 0, '成功必须零退出：' + message)
        else:
            self.assertNotEqual(proc.returncode, 0, '失败必须非零退出：' + message)

    def assert_failure(self, proc, payload, context=''):
        self.assert_json_contract(payload)
        self.assertIs(payload['ok'], False, context)
        self.assertIs(payload['applied'], False, context)
        self.assertNotEqual(proc.returncode, 0, context + ' 失败必须非零退出')

    # ---- 临时工作区与快照 ---------------------------------------------------

    def init_workspace(self, name='ws', framework=None):
        ws = self.base / name
        if framework is None:
            proc = self.run_raw('init', '--workspace', ws)
        else:
            proc = self._run_script(Path(framework) / 'research.py', 'init', '--workspace', ws)
        self.assertEqual(proc.returncode, 0,
                         'init 失败：\nstdout=%s\nstderr=%s' % (proc.stdout, proc.stderr))
        self.assertTrue((ws / MANIFEST_REL).is_file())
        return ws

    def assert_tree_unchanged(self, before, after, context=''):
        self.assertEqual(before['dirs'], after['dirs'], context + '：目录发生变化')
        self.assertEqual(sorted(before['files']), sorted(after['files']),
                         context + '：文件集合发生变化')
        changed = sorted(key for key in before['files']
                         if before['files'][key] != after['files'][key])
        self.assertEqual(changed, [], context + '：文件字节发生变化')

    def manifest(self, ws):
        return json.loads((ws / MANIFEST_REL).read_bytes().decode('utf-8'))

    def manifest_entry(self, ws, rel):
        return next((entry for entry in self.manifest(ws)['files']
                     if entry.get('path') == rel), None)

    def hashes(self, ws, rels):
        return {rel: sha256_file(ws / rel) for rel in rels}

    def assert_protected(self, ws, expected, context=''):
        self.assertEqual(self.hashes(ws, expected), expected,
                         context + '：受保护文件发生变化')

    def db_state(self, ws):
        return {path.name: sha256_file(path)
                for path in sorted((ws / '.autoresearch').glob('runtime.sqlite3*'))
                if path.is_file()}

    def remove_database(self, ws):
        for path in (ws / '.autoresearch').glob('runtime.sqlite3*'):
            if path.is_file() or path.is_symlink():
                path.unlink()

    def simulate_old(self, ws, rels):
        """构造旧版受管文件，并让清单哈希与这些旧字节匹配。"""
        manifest_path = ws / MANIFEST_REL
        manifest = json.loads(manifest_path.read_bytes().decode('utf-8'))
        entries = {entry['path']: entry for entry in manifest['files']}
        old = {}
        for rel in rels:
            path = ws / rel
            data = path.read_bytes() + ('\n<!-- synthetic historical managed revision: %s -->\n'
                                        % rel).encode('utf-8')
            path.write_bytes(data)
            entry = entries[rel]
            entry['sha256'] = hashlib.sha256(data).hexdigest()
            entry['bytes'] = len(data)
            old[rel] = data
        manifest_path.write_bytes(
            (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
        return old

    def add_user_assets(self, ws):
        """加入本地规则、虚拟专题、开关与中文入口，并返回必须保持不变的路径。"""
        rules = ws / 'RULES.md'
        rules.write_bytes(rules.read_bytes()
                          + '\n<!-- 本地自定义规则：不得被框架升级覆盖 -->\n'.encode('utf-8'))
        extra = {
            'LOCAL_RULES.md': '本地追加规则\n',
            'AutoDL实验/框架/contracts/local_custom_rule.md':
                '# 自定义规则\n\n只属于本工作区。\n',
            'AutoDL实验/实验分析/topics/demo-topic/TOPIC.md':
                '# 虚拟专题\n\n合成夹具，不属于任何真实专题。\n',
            'AutoDL实验/实验分析/topics/demo-topic/STATUS.md':
                '# 专题状态\n\n研究中。\n',
            'AutoDL实验/实验分析/topics/demo-topic/results/run-1.json':
                '{"ok": true, "metric": 0.5}\n',
            INTENT_POLICY_REL: '{"enabled": true}\n',
            PLUGIN_SWITCHES_REL: PLUGIN_SWITCHES_TEXT,
        }
        for rel, text in extra.items():
            path = ws / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(text.encode('utf-8'))
        return [
            'RULES.md', 'LOCAL_RULES.md',
            'AutoDL实验/框架/contracts/local_custom_rule.md',
            'AutoDL实验/实验分析/topics/demo-topic/TOPIC.md',
            'AutoDL实验/实验分析/topics/demo-topic/STATUS.md',
            'AutoDL实验/实验分析/topics/demo-topic/results/run-1.json',
            INTENT_POLICY_REL, PLUGIN_SWITCHES_REL, LAYOUT_REL,
            'AutoDL实验/AGENTS.md', 'AutoDL实验/框架/AGENTS.md',
            'AutoDL实验/实验分析/topics/AGENTS.md', 'Kaggle平台/AGENTS.md',
            'AutoDL实验/框架/context_routes.json',
            'Kaggle平台/config/agent-harness/profile.toml',
            'DOC_MAINTENANCE.md',
        ]

    def copy_framework(self, other):
        other = Path(other)
        ignore = shutil.ignore_patterns('__pycache__', '*.pyc', '*.pyo')
        for part in ('kernel', 'profiles', 'project', 'tools', 'docs'):
            shutil.copytree(REPO / part, other / part, ignore=ignore)
        shutil.copy2(RESEARCH, other / 'research.py')
        return other

    def make_other_framework(self, name='other-framework'):
        return self.copy_framework(self.base / name)

    def identifies(self, value, ws):
        target = Path(ws).resolve()
        found = []

        def collect(item):
            if isinstance(item, str):
                found.append(item)
            elif isinstance(item, dict):
                for child in item.values():
                    collect(child)
            elif isinstance(item, (list, tuple)):
                for child in item:
                    collect(child)

        collect(value)
        for text in found:
            try:
                if Path(text).resolve() == target:
                    return True
            except (OSError, ValueError):
                continue
        return False

    # ---- CLI 与 version -----------------------------------------------------

    def test_help_preserves_existing_and_new_commands(self):
        proc = self.run_raw('--help')
        self.assertEqual(proc.returncode, 0, proc.stderr)
        for name in ('init', 'layout-check', 'version', 'update', 'rollback'):
            self.assertIn(name, proc.stdout)

    def test_version_without_workspace_is_readonly_json(self):
        before = tree_state(self.cwd)
        proc, payload = self.run_json('version')
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, 'version')
        self.assertIs(payload['ok'], True)
        self.assertIn('framework_git', payload)
        self.assert_tree_unchanged(before, tree_state(self.cwd), 'version（无工作区）')

    def test_version_with_workspace_reports_ready_storage_readonly(self):
        ws = self.init_workspace()
        before = tree_state(ws)
        proc, payload = self.run_json('version', '--workspace', ws)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, 'version --workspace')
        self.assertIs(payload['ok'], True)
        self.assertIn('framework_git', payload)
        self.assertIn('workspace', payload)
        self.assertTrue(payload['workspace'])
        self.assertTrue(self.identifies(payload['workspace'], ws),
                        'workspace 信息未标识工作区：%r' % (payload['workspace'],))
        self.assertEqual(payload.get('storage'), 'ready')
        self.assert_tree_unchanged(before, tree_state(ws), 'version --workspace')

    def test_version_diagnoses_missing_storage_and_plain_directory_readonly(self):
        ws = self.init_workspace('ws-missing')
        self.remove_database(ws)
        before = tree_state(ws)
        proc, payload = self.run_json('version', '--workspace', ws)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, 'version 缺存储')
        self.assertIn('framework_git', payload)
        self.assertIn('workspace', payload)
        self.assertTrue(payload['workspace'])
        self.assertIsInstance(payload.get('storage'), str)
        self.assertTrue(payload['storage'])
        self.assertNotEqual(payload['storage'], 'ready')
        self.assert_tree_unchanged(before, tree_state(ws), 'version 缺存储')
        self.assertFalse((ws / DB_REL).exists(), 'version 不得重建数据库')

        plain = self.base / 'not-a-workspace'
        plain.mkdir()
        before_plain = tree_state(plain)
        proc, payload = self.run_json('version', '--workspace', plain)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, 'version 普通目录')
        self.assertIn('framework_git', payload)
        self.assertIn('workspace', payload)
        self.assertIsInstance(payload.get('storage'), str)
        self.assertTrue(payload['storage'])
        self.assertNotEqual(payload['storage'], 'ready')
        self.assert_tree_unchanged(before_plain, tree_state(plain), 'version 普通目录')

    # ---- init 布局与保留 ----------------------------------------------------

    def test_init_chinese_entries_layout_survive_update_and_rollback(self):
        ws = self.init_workspace()
        entries = [
            'AGENTS.md', 'AutoDL实验/AGENTS.md', 'AutoDL实验/框架/AGENTS.md',
            'AutoDL实验/实验分析/topics/AGENTS.md', 'Kaggle平台/AGENTS.md',
            'AutoDL实验/框架/contracts/CONTRACT.md',
            'AutoDL实验/框架/instructions/behavior_alignment.md',
        ]
        for rel in entries:
            self.assertTrue((ws / rel).is_file(), rel)
        layout_bytes = (ws / LAYOUT_REL).read_bytes()
        layout_doc = json.loads(layout_bytes.decode('utf-8'))
        self.assertEqual(layout_doc.get('schema'), 1)
        self.assertEqual(layout_doc.get('directories'), {
            'topics': 'AutoDL实验/实验分析/topics',
            'worktrees': 'AutoDL实验/实验分析/worktrees',
            'environments': 'AutoDL实验/实验记录/environments',
            'plans': 'AutoDL实验/框架/state/plans',
        })
        proc, payload = self.run_json('layout-check', '--workspace', ws)
        self.assertEqual(proc.returncode, 0, payload)
        self.assertIs(payload.get('ok'), True)

        old = self.simulate_old(ws, [CORE, ENTRY])
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'update --apply')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        for rel in entries:
            self.assertTrue((ws / rel).is_file(), rel)
        self.assertEqual((ws / LAYOUT_REL).read_bytes(), layout_bytes,
                         'update 不得改写布局标记')
        proc, payload = self.run_json('layout-check', '--workspace', ws)
        self.assertEqual(proc.returncode, 0, payload)
        self.assertIs(payload.get('ok'), True)

        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'rollback --apply')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        self.assertEqual((ws / CORE).read_bytes(), old[CORE])
        self.assertEqual((ws / ENTRY).read_bytes(), old[ENTRY])
        for rel in entries:
            self.assertTrue((ws / rel).is_file(), rel)
        self.assertEqual((ws / LAYOUT_REL).read_bytes(), layout_bytes,
                         'rollback 不得改写布局标记')
        proc, payload = self.run_json('layout-check', '--workspace', ws)
        self.assertEqual(proc.returncode, 0, payload)
        self.assertIs(payload.get('ok'), True)

    # ---- update / rollback 主流程 ------------------------------------------

    def test_update_preview_apply_idempotent_and_rollback_exact(self):
        ws = self.init_workspace('ws')
        ref = self.init_workspace('ref')
        keep = self.add_user_assets(ws)
        protected = self.hashes(ws, keep)
        plugin_bytes = (ws / PLUGIN_SWITCHES_REL).read_bytes()
        self.assertEqual(plugin_bytes, PLUGIN_SWITCHES_TEXT.encode('utf-8'))
        self.assertEqual(json.loads(plugin_bytes.decode('utf-8')).get('schema'),
                         'workspace-plugin-switches/v1')
        db_before = self.db_state(ws)
        old = self.simulate_old(ws, [CORE, INSTRUCTION, ENTRY])
        before = tree_state(ws)

        proc, payload = self.run_json('update', '--workspace', ws)
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'update 预览')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], False)
        self.assert_tree_unchanged(before, tree_state(ws), 'update 预览')

        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'update --apply')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        for rel in (CORE, INSTRUCTION, ENTRY):
            self.assertEqual((ws / rel).read_bytes(), (ref / rel).read_bytes(), rel)
            self.assertEqual(self.manifest_entry(ws, rel)['sha256'],
                             sha256_file(ws / rel), rel)
        self.assert_protected(ws, protected, 'update --apply 后')
        self.assertEqual((ws / PLUGIN_SWITCHES_REL).read_bytes(), plugin_bytes,
                         'update --apply 不得改写 plugin-switches.json')
        self.assertEqual(self.db_state(ws), db_before, 'update --apply 不得改数据库')
        after_update = tree_state(ws)

        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '重复 update --apply')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], False)
        self.assert_tree_unchanged(after_update, tree_state(ws), '重复 update --apply')

        proc, payload = self.run_json('rollback', '--workspace', ws)
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'rollback 预览')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], False)
        self.assert_tree_unchanged(after_update, tree_state(ws), 'rollback 预览')

        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, 'rollback --apply')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        for rel in (CORE, INSTRUCTION, ENTRY):
            self.assertEqual((ws / rel).read_bytes(), old[rel], rel)
            self.assertEqual(self.manifest_entry(ws, rel)['sha256'],
                             sha256_file(ws / rel), rel)
        self.assert_protected(ws, protected, 'rollback --apply 后')
        self.assertEqual((ws / PLUGIN_SWITCHES_REL).read_bytes(), plugin_bytes,
                         'rollback --apply 不得改写 plugin-switches.json')
        self.assertEqual(self.db_state(ws), db_before, 'rollback --apply 不得改数据库')
        after_rollback = tree_state(ws)

        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '重复 rollback --apply')
        self.assertIsNot(payload.get('applied'), True)
        self.assert_tree_unchanged(after_rollback, tree_state(ws), '重复 rollback --apply')

    def test_rollback_restores_only_latest_successful_sync(self):
        ws = self.init_workspace('ws')
        ref = self.init_workspace('ref')
        self.simulate_old(ws, [CORE, INSTRUCTION])
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '第一次更新')
        self.assertIs(payload['applied'], True)
        self.assertEqual((ws / CORE).read_bytes(), (ref / CORE).read_bytes())
        self.assertEqual((ws / INSTRUCTION).read_bytes(), (ref / INSTRUCTION).read_bytes())

        intermediate = (ws / CORE).read_bytes() + b'\n<!-- synthetic intermediate revision -->\n'
        (ws / CORE).write_bytes(intermediate)
        manifest_path = ws / MANIFEST_REL
        manifest = json.loads(manifest_path.read_bytes().decode('utf-8'))
        entry = next(item for item in manifest['files'] if item['path'] == CORE)
        entry['sha256'] = hashlib.sha256(intermediate).hexdigest()
        entry['bytes'] = len(intermediate)
        manifest_path.write_bytes(
            (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))

        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '第二次更新')
        self.assertIs(payload['applied'], True)

        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '回滚最近一次')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        self.assertEqual((ws / CORE).read_bytes(), intermediate)
        self.assertEqual((ws / INSTRUCTION).read_bytes(), (ref / INSTRUCTION).read_bytes(),
                         'rollback 不得回退更早一次同步')

    def test_update_added_managed_file_is_removed_by_rollback(self):
        ws = self.init_workspace('ws')
        ref = self.init_workspace('ref')
        target = ws / TEMPLATE_FILE
        target.unlink()
        manifest_path = ws / MANIFEST_REL
        manifest = json.loads(manifest_path.read_bytes().decode('utf-8'))
        manifest['files'] = [item for item in manifest['files']
                             if item['path'] != TEMPLATE_FILE]
        manifest_path.write_bytes(
            (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
        local = ws / 'AutoDL实验/框架/contracts/local_custom_rule.md'
        local.write_bytes('# 自定义规则\n\n不得删除。\n'.encode('utf-8'))
        local_hash = sha256_file(local)
        self.assertFalse(target.exists())
        self.assertIsNone(self.manifest_entry(ws, TEMPLATE_FILE))

        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '补回新增受管文件')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        self.assertTrue(target.is_file())
        self.assertEqual(target.read_bytes(), (ref / TEMPLATE_FILE).read_bytes())
        self.assertEqual(self.manifest_entry(ws, TEMPLATE_FILE)['sha256'],
                         sha256_file(target))

        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '回滚新增受管文件')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], True)
        self.assertFalse(target.exists(),
                         'rollback 必须恢复到旧版不存在该受管文件的状态')
        self.assertIsNone(self.manifest_entry(ws, TEMPLATE_FILE))
        self.assertEqual(sha256_file(local), local_hash)
        self.assertEqual((ws / CORE).read_bytes(), (ref / CORE).read_bytes())

    # ---- 冲突与存储边界 -----------------------------------------------------

    def test_update_conflict_keeps_whole_batch_unchanged(self):
        ws = self.init_workspace()
        old = self.simulate_old(ws, [CORE, INSTRUCTION])
        local_rule = ws / 'AutoDL实验/框架/contracts/status_page.md'
        local_rule.write_bytes(local_rule.read_bytes()
                               + '\n<!-- 本地用户修改：冲突保留 -->\n'.encode('utf-8'))
        entry = ws / ENTRY
        entry.write_bytes(entry.read_bytes()
                          + '\n<!-- 本地用户入口修改 -->\n'.encode('utf-8'))
        before = tree_state(ws)
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_failure(proc, payload, 'update 冲突')
        self.assert_tree_unchanged(before, tree_state(ws), 'update 冲突')
        self.assertEqual((ws / CORE).read_bytes(), old[CORE])
        if 'conflicts' in payload:
            self.assertIn('AutoDL实验/框架/contracts/status_page.md', payload['conflicts'])
            self.assertIn(ENTRY, payload['conflicts'])

    def test_rollback_conflict_keeps_whole_batch_unchanged(self):
        ws = self.init_workspace()
        self.simulate_old(ws, [CORE, INSTRUCTION])
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '准备 rollback 冲突')
        self.assertIs(payload['applied'], True)
        target = ws / CORE
        target.write_bytes(target.read_bytes()
                           + '\n<!-- 同步后本地修改 -->\n'.encode('utf-8'))
        before = tree_state(ws)
        proc, payload = self.run_json('rollback', '--workspace', ws, '--apply')
        self.assert_failure(proc, payload, 'rollback 冲突')
        self.assert_tree_unchanged(before, tree_state(ws), 'rollback 冲突')

    def test_missing_storage_is_reported_and_apply_refused(self):
        ws = self.init_workspace('ws-missing-apply')
        self.simulate_old(ws, [CORE, ENTRY])
        self.remove_database(ws)
        before = tree_state(ws)
        proc, payload = self.run_json('version', '--workspace', ws)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '缺存储 version')
        self.assertIsInstance(payload.get('storage'), str)
        self.assertTrue(payload['storage'])
        self.assertNotEqual(payload['storage'], 'ready')
        self.assert_tree_unchanged(before, tree_state(ws), '缺存储 version')
        self.assertFalse((ws / DB_REL).exists())

        proc, payload = self.run_json('update', '--workspace', ws)
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '缺存储 update 预览')
        self.assert_tree_unchanged(before, tree_state(ws), '缺存储 update 预览')

        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_failure(proc, payload, '缺存储 update --apply')
        self.assert_tree_unchanged(before, tree_state(ws), '缺存储 update --apply')
        self.assertFalse((ws / DB_REL).exists())

        ws2 = self.init_workspace('ws-missing-rollback')
        self.simulate_old(ws2, [CORE, ENTRY])
        proc, payload = self.run_json('update', '--workspace', ws2, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '准备 rollback 的同步')
        self.assertIs(payload['applied'], True)
        self.remove_database(ws2)
        before2 = tree_state(ws2)
        proc, payload = self.run_json('rollback', '--workspace', ws2, '--apply')
        self.assert_failure(proc, payload, '缺存储 rollback --apply')
        self.assert_tree_unchanged(before2, tree_state(ws2), '缺存储 rollback --apply')
        self.assertFalse((ws2 / DB_REL).exists())

    def test_missing_layout_marker_refuses_apply(self):
        ws = self.init_workspace('ws-missing-layout')
        self.simulate_old(ws, [CORE, ENTRY])
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '准备缺失布局回滚')
        self.assertIs(payload['applied'], True)
        (ws / LAYOUT_REL).unlink()
        before = tree_state(ws)
        for command in ('update', 'rollback'):
            proc, payload = self.run_json(command, '--workspace', ws, '--apply')
            self.assert_failure(proc, payload, '缺失布局 %s --apply' % command)
            self.assertIn('layout_marker_missing', payload.get('blocker_codes') or [], payload)
            self.assert_tree_unchanged(before, tree_state(ws),
                                       '缺失布局 %s --apply' % command)
        self.assertFalse((ws / LAYOUT_REL).exists(), '拒绝 apply 不得补写布局标记')
        proc, payload = self.run_json('version', '--workspace', ws)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '缺失布局 version')
        self.assertIn('layout_marker_missing', payload.get('blocker_codes') or [], payload)
        self.assert_tree_unchanged(before, tree_state(ws), '缺失布局 version')
        self.assertFalse((ws / LAYOUT_REL).exists())

    def test_sqlite_sidecar_refuses_apply(self):
        ws = self.init_workspace('ws-sidecar')
        self.simulate_old(ws, [CORE, ENTRY])
        proc, payload = self.run_json('update', '--workspace', ws, '--apply')
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '准备旁文件回滚')
        self.assertIs(payload['applied'], True)
        sidecar = Path(str(ws / DB_REL) + '-wal')
        sidecar.write_bytes(b'synthetic sqlite sidecar\n')
        before = tree_state(ws)
        for command in ('update', 'rollback'):
            proc, payload = self.run_json(command, '--workspace', ws, '--apply')
            self.assert_failure(proc, payload, 'sqlite 旁文件 %s --apply' % command)
            self.assertIn('storage_sidecar', payload.get('blocker_codes') or [], payload)
            self.assert_tree_unchanged(before, tree_state(ws),
                                       'sqlite 旁文件 %s --apply' % command)
        self.assertEqual(sidecar.read_bytes(), b'synthetic sqlite sidecar\n',
                         '拒绝 apply 不得删除或改写 sqlite 旁文件')

    # ---- 框架目录与跨框架诊断 ----------------------------------------------

    def test_framework_git_metadata_local_and_non_git_not_in_parent(self):
        if shutil.which('git') is None:
            self.skipTest('本机无 git，跳过非网络本地 Git 元数据测试')
        source = self.make_other_framework('gitsrc')
        framework = self.base / 'gitclone'
        # 临时真实本地仓库：只用本地 init/add/commit/clone，显式本地身份，不联网。
        self.run_git(source, 'init')
        self.run_git(source, 'symbolic-ref', 'HEAD', 'refs/heads/synthetic-main')
        self.run_git(source, 'config', 'user.name', 'Synthetic User')
        self.run_git(source, 'config', 'user.email', 'synthetic@example.invalid')
        self.run_git(source, 'config', 'commit.gpgsign', 'false')
        self.run_git(source, 'config', 'core.autocrlf', 'false')
        self.run_git(source, 'add', '-A')
        self.run_git(source, 'commit', '-m', 'synthetic framework snapshot')
        self.run_git(self.base, 'clone', '--no-hardlinks', str(source), str(framework))
        self.run_git(framework, 'config', 'core.autocrlf', 'false')
        expected = self.run_git(framework, 'rev-parse', 'HEAD')

        proc, payload = self.run_json_at(framework / 'research.py', 'version')
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '本地合成 Git version')
        self.assertIs(payload.get('ok'), True)
        git_info = payload['framework_git']
        for key in ('commit', 'branch', 'dirty'):
            self.assertIn(key, git_info)
        self.assertIs(git_info['is_git'], True)
        self.assertIs(git_info['available'], True)
        self.assertEqual(git_info['commit'], expected)
        self.assertEqual(git_info['branch'], 'synthetic-main')
        self.assertIs(git_info['dirty'], False)

        (framework / 'synthetic-untracked.txt').write_bytes(b'local change\n')
        proc, payload = self.run_json_at(framework / 'research.py', 'version')
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '本地合成 Git dirty version')
        git_info = payload['framework_git']
        self.assertEqual(git_info['commit'], expected)
        self.assertEqual(git_info['branch'], 'synthetic-main')
        self.assertIs(git_info['dirty'], True)

        # 放在父 Git 仓库内的非 Git 框架子目录不得被误识别为父仓。
        nested = self.copy_framework(framework / 'n')
        self.assertFalse((nested / '.git').exists())
        proc, payload = self.run_json_at(nested / 'research.py', 'version')
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '父仓内非 Git 子目录 version')
        self.assertIs(payload.get('ok'), True)
        nested_git = payload['framework_git']
        for key in ('commit', 'branch', 'dirty'):
            self.assertIn(key, nested_git)
        self.assertIs(nested_git['is_git'], False)
        self.assertIs(nested_git['available'], False)
        self.assertIsNone(nested_git['commit'])
        self.assertIsNone(nested_git['branch'])
        self.assertIsNone(nested_git['dirty'])

    def test_framework_repository_is_not_accepted_as_workspace(self):
        watched = ['AGENTS.md', 'research.py', 'kernel/autoresearch/cli.py',
                   'tools/upgrade_workspace.py']
        before_hashes = {rel: sha256_file(REPO / rel) for rel in watched}
        flagged = ('.autoresearch', 'AutoDL实验')
        before_flags = {name: (REPO / name).exists() for name in flagged}
        for args in (('update', '--workspace', REPO, '--apply'),
                     ('rollback', '--workspace', REPO, '--apply')):
            proc, payload = self.run_json(*args)
            self.assert_failure(proc, payload, '框架仓库作为 ws：%r' % (args,))
            self.assert_protected(REPO, before_hashes, '框架仓库 --apply')
            self.assertEqual({name: (REPO / name).exists() for name in flagged},
                             before_flags)

        for command in ('update', 'rollback'):
            proc, payload = self.run_json(command, '--workspace', REPO)
            self.assert_failure(proc, payload, '框架仓库作为 ws 预览：' + command)
            self.assert_protected(REPO, before_hashes, '框架仓库预览')

        proc, payload = self.run_json('version', '--workspace', REPO)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '框架仓库 version')
        self.assertIn('framework_git', payload)
        self.assertIn('workspace', payload)
        self.assertIsInstance(payload.get('storage'), str)
        self.assertTrue(payload['storage'])
        self.assertNotEqual(payload['storage'], 'ready')
        self.assert_protected(REPO, before_hashes, '框架仓库 version')
        self.assertEqual({name: (REPO / name).exists() for name in flagged},
                         before_flags)

    def test_cross_framework_workspace_readonly_diagnostics_and_apply_refused(self):
        other = self.make_other_framework()
        foreign = self.init_workspace('foreign', framework=other)
        self.assertEqual(Path(self.manifest(foreign)['framework_root']).resolve(),
                         other.resolve())

        # 由另一框架目录真实完成一次受管规则同步（清单/回执绑定该框架根）。
        self.simulate_old(foreign, [CORE, ENTRY])
        other_run = self._run_script(
            other / 'research.py', 'update', '--workspace', foreign, '--apply')
        self.assertEqual(other_run.returncode, 0,
                         'other framework update failed:\n%s\n%s'
                         % (other_run.stdout, other_run.stderr))
        other_payload = json.loads(other_run.stdout)
        self.assertIs(other_payload.get('ok'), True)
        self.assertIs(other_payload.get('applied'), True)
        self.assertEqual(Path(self.manifest(foreign)['framework_root']).resolve(),
                         other.resolve())

        # 当前框架只读诊断与预览：可用且不写；两个 --apply 都拒绝。
        before = tree_state(foreign)
        proc, payload = self.run_json('version', '--workspace', foreign)
        self.assert_json_contract(payload, need_applied=False)
        self.assert_exit_matches(proc, payload, '异框架 version')
        self.assertIs(payload['ok'], True)
        self.assertEqual(payload.get('storage'), 'ready')
        self.assertIn('framework_git', payload)
        self.assertTrue(payload.get('workspace'))
        self.assert_tree_unchanged(before, tree_state(foreign), '异框架 version')

        proc, payload = self.run_json('update', '--workspace', foreign)
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '异框架 update 预览')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], False)
        self.assert_tree_unchanged(before, tree_state(foreign), '异框架 update 预览')

        proc, payload = self.run_json('rollback', '--workspace', foreign)
        self.assert_json_contract(payload)
        self.assert_exit_matches(proc, payload, '异框架 rollback 预览')
        self.assertIs(payload['ok'], True)
        self.assertIs(payload['applied'], False)
        self.assert_tree_unchanged(before, tree_state(foreign), '异框架 rollback 预览')

        proc, payload = self.run_json('update', '--workspace', foreign, '--apply')
        self.assert_failure(proc, payload, '异框架 update --apply')
        self.assert_tree_unchanged(before, tree_state(foreign), '异框架 update --apply')

        proc, payload = self.run_json('rollback', '--workspace', foreign, '--apply')
        self.assert_failure(proc, payload, '异框架 rollback --apply')
        self.assert_tree_unchanged(before, tree_state(foreign), '异框架 rollback --apply')


if __name__ == '__main__':
    unittest.main()
