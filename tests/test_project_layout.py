# GENERATED-BY: project layout module tests, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-12 +08:00（新增 `MarkdownCodeSampleTests`：围栏/行内代码样例不算链接，
#            同时锁住围栏外同字面、围栏旁与 `temp/` 下真实断链、路由/必读清单、遮罩不挪坐标）
# PURPOSE: 用临时合成仓库验证模板安装的不覆盖、正文复制、回执、链接重写、空状态与只读校验。
# ORIGIN: 用户要求（有意义临时夹具；不依赖真实 project 模板即可运行）
# CUMULATIVE-DELTA: 2026-12-12 新增 8 个用例，针对 `temp/` 抓取笔记里 C++ lambda
#   `auto worker = [&](int) {` 被当链接的假断链：围栏内/行内代码内的样例不报；围栏外同一
#   字面仍是链接；围栏旁、`temp/` 下的真断链、路由 required 与必读 entries 路径照样 fail；
#   `mask_markdown_code` 长度/换行/偏移与原文一致，按 match 偏移算行号不会错位。
#   既有用例未改、未弱化，也未改集合范围与错误上限。
#   2026-12-10 从源仓 `autoresearch/tests/test_project_layout.py` 逐字迁入 4 个
#   path_base 回归（安装副本声明 framework 且源清单字节不动 / 校验按声明基准且坏值报错 /
#   workspace 基准按工作区根解析 / 旧清单缺 path_base 按 workspace 兼容），并补
#   `from kernel.autoresearch import project_layout` 导入；既有 24 个用例未改、未弱化。
#   2026-11-09 templates副本与框架链接一并安装；跨框架引用与命名模式按实际边界断言。
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest

from kernel.autoresearch import project_layout
from kernel.autoresearch.project_layout import initialize_layout, validate_layout
from kernel.autoresearch.runtime.store import Store
from kernel.autoresearch.runtime.topics import Topics

PROFILE_TOML = '''id = "agent-harness"
version = 1

[evaluation]
command = []
configured = false
result_file = "task_results.jsonl"

[instructions]
required = ["RULES.md"]

[limits]
'''

ROUTES = {
    'format': 1,
    'full_document': True,
    'history_is_current_instruction': False,
    'routes': [
        {'id': 'root', 'prefix': '', 'entry': 'AGENTS.md', 'required': ['RULES.md', 'PROJECT.md']},
        {'id': 'framework', 'prefix': 'AutoDL实验/框架/',
         'entry': 'AutoDL实验/框架/AGENTS.md',
         'required': ['../kernel/contracts/CONTRACT.md', 'AutoDL实验/框架/CONTEXT_LOADING.md']},
        {'id': 'platform', 'prefix': 'Kaggle平台/', 'entry': 'Kaggle平台/AGENTS.md',
         'required': ['../profiles/agent-harness/RULES.md']},
    ],
}


def build_framework(base):
    """合成一个最小框架仓库：kernel 三棵树、docs、profile 与 project 模板。"""
    root = Path(base) / 'framework'
    files = {
        'kernel/contracts/CONTRACT.md':
            '# 契约\n\n- [计划](<./plan.md>)\n- [角色](<../roles/researcher.md>)\n'
            '- [决策服务](<../autoresearch/decisions.py>)\n- [验收记录](<../../docs/EXPECTATIONS.md>)\n',
        'kernel/contracts/plan.md': '# 计划\n\n[规则](<../instructions/main_session.md>)\n',
        'kernel/contracts/reading_required.json': json.dumps(
            {'schema': 1, 'entries': [
                {'id': 'R1', 'role': 'researcher', 'path': 'kernel/contracts/CONTRACT.md',
                 'anchor': '## 1', 'scope': 'full_document'},
                {'id': 'R2', 'role': 'researcher', 'path': 'kernel/instructions/main_session.md',
                 'anchor': '## 2', 'scope': 'full_document'}]},
            ensure_ascii=False, indent=2) + '\n',
        'kernel/instructions/main_session.md': '# 主会话\n\n[契约](<../contracts/CONTRACT.md>)\n',
        'kernel/roles/researcher.md': '# 研究者\n\n[契约](<../contracts/plan.md>)\n',
        'kernel/templates/status_page.template.md': '# 现状页骨架\n\n[契约](<../contracts/CONTRACT.md>)\n',
        'kernel/autoresearch/decisions.py': '# 不在复制范围内的内核源码\n',
        'docs/EXPECTATIONS.md': '# 验收记录\n',
        'profiles/agent-harness/profile.toml': PROFILE_TOML,
        'profiles/agent-harness/RULES.md': '# profile 规则\n\n[契约](<../../kernel/contracts/CONTRACT.md>)\n',
        'project/AGENTS.md':
            '# 项目入口\n\n框架路径：@FRAMEWORK@\n\n'
            '- [规则](<RULES.md>)\n- [契约](<../kernel/contracts/CONTRACT.md>)\n'
            '- [profile 规则](<../profiles/agent-harness/RULES.md>)\n',
        'project/RULES.md': '# 规则\n\n[入口](<AGENTS.md>)\n[维护](<../kernel/contracts/plan.md>)\n',
        'project/PROJECT.md': '# 项目事实\n\n[入口](<AGENTS.md>)\n',
        'project/DOC_MAINTENANCE.md': '# 文档维护\n\n[入口](<AGENTS.md>)\n',
        'project/ORGANIZATION_MAP.md': '# 组织地图\n',
        'project/INSTALL.md': '# 安装\n\npython -B "@FRAMEWORK@/research.py" --help\n',
        'project/.gitignore': 'template-only/\n!README.md\n',
        'project/data/README.md': '# 数据\n\n[入口](<../AGENTS.md>)\n',
        'project/Kaggle平台/AGENTS.md':
            '# 平台入口\n\n[profile 规则](<../../profiles/agent-harness/RULES.md>)\n',
        'project/AutoDL实验/框架/AGENTS.md':
            '# 框架入口\n\n- [契约](<../../../kernel/contracts/CONTRACT.md>)\n'
            '- [契约副本](<../../../kernel/contracts/CONTRACT.md>)\n'
            '- [profile 规则](<../../../profiles/agent-harness/RULES.md>)\n'
            '- [加载边界](<CONTEXT_LOADING.md>)\n',
        'project/AutoDL实验/框架/CONTEXT_LOADING.md':
            '# 加载边界\n\n[契约](<../../../kernel/contracts/plan.md>)\n',
        'project/AutoDL实验/框架/context_routes.json':
            json.dumps(ROUTES, ensure_ascii=False, indent=2) + '\n',
    }
    for relative, text in files.items():
        path = root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8', newline='\n')
    (root / 'project/binary.bin').write_bytes(b'\x00\x01\x02synthetic')
    (root / 'project/__pycache__').mkdir(parents=True, exist_ok=True)
    (root / 'project/__pycache__/cached.pyc').write_bytes(b'not-a-source')
    (root / 'project/.autoresearch').mkdir(parents=True, exist_ok=True)
    (root / 'project/.autoresearch/stale.json').write_text('{"old": true}\n', encoding='utf-8')
    return root


def links_of(path):
    """给出 Markdown 里的行内链接目标（去掉尖括号）。"""
    import re
    pattern = re.compile(r'!?\[[^\[\]\n]*\]\(\s*(<[^<>\n]*>|[^()\s]*)\s*\)')
    values = []
    for match in pattern.finditer(Path(path).read_text(encoding='utf-8')):
        target = match.group(1)
        values.append(target[1:-1] if target.startswith('<') and target.endswith('>') else target)
    return values


def tree_snapshot(root):
    """记录目录树的大小、mtime 与内容摘要，用于证明校验没有写文件。"""
    snapshot = {}
    for current, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            path = Path(current) / name
            if path.is_symlink():
                continue
            raw = path.read_bytes()
            snapshot[path.relative_to(root).as_posix()] = (
                len(raw), path.stat().st_mtime_ns, hashlib.sha256(raw).hexdigest())
    return snapshot


class ProjectLayoutTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='layout-tests-')
        self.addCleanup(self.tmp.cleanup)
        self.root = build_framework(self.tmp.name)
        self.dest = Path(self.tmp.name) / 'workspace'

    def install(self, **kwargs):
        return initialize_layout(self.root, self.dest, self.root / 'profiles/agent-harness', **kwargs)

    # ---- 目标边界 -------------------------------------------------------

    def test_installs_versioned_document_templates(self):
        manifest = self.install()
        relative = 'AutoDL实验/框架/templates/status_page.template.md'
        self.assertTrue((self.dest / relative).is_file())
        self.assertTrue(any(item['path'] == relative for item in manifest['files']))
        self.assertIn('../contracts/CONTRACT.md', (self.dest / relative).read_text(encoding='utf-8'))

    def test_refuses_existing_destination_without_touching_it(self):
        self.dest.mkdir()
        (self.dest / 'kept.txt').write_text('原样\n', encoding='utf-8')
        with self.assertRaises(ValueError):
            self.install()
        self.assertEqual([path.name for path in self.dest.iterdir()], ['kept.txt'])
        self.assertEqual((self.dest / 'kept.txt').read_text(encoding='utf-8'), '原样\n')

    def test_refuses_destination_inside_framework(self):
        with self.assertRaises(ValueError):
            initialize_layout(self.root, self.root / 'installed', self.root / 'profiles/agent-harness')
        with self.assertRaises(ValueError):
            initialize_layout(self.root, self.root, self.root / 'profiles/agent-harness')
        self.assertFalse((self.root / 'installed').exists())

    def test_allows_local_demo_directory_inside_framework(self):
        manifest = initialize_layout(self.root, self.root / '.local/demo',
                                     self.root / 'profiles/agent-harness')
        self.assertTrue((self.root / '.local/demo/AGENTS.md').is_file())
        self.assertTrue(validate_layout(self.root / '.local/demo')['ok'], manifest['files'])

    # ---- 复制与回执 -----------------------------------------------------

    def test_copies_bodies_and_receipts_match_written_files(self):
        manifest = self.install()
        self.assertTrue((self.dest / 'binary.bin').read_bytes() == b'\x00\x01\x02synthetic')
        self.assertEqual((self.dest / '.gitignore').read_text(encoding='utf-8'), 'template-only/\n!README.md\n')
        self.assertFalse((self.dest / '__pycache__').exists())
        self.assertFalse((self.dest / '.autoresearch/stale.json').exists())
        on_disk = json.loads((self.dest / '.autoresearch/layout-manifest.json').read_text(encoding='utf-8'))
        self.assertEqual(on_disk['files'], manifest['files'])
        for record in manifest['files']:
            raw = (self.dest / record['path']).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), record['sha256'], record['path'])
            self.assertEqual(len(raw), record['bytes'], record['path'])
            self.assertNotIn(':\\', record['source'], '回执不得含私有绝对源路径')
            self.assertFalse(record['source'].startswith('/'), record['source'])
        sources = {record['source'] for record in manifest['files']}
        self.assertIn('kernel/contracts/CONTRACT.md', sources)
        self.assertIn('profiles/agent-harness/RULES.md', sources)
        self.assertTrue(any(source.startswith('project/') for source in sources))
        self.assertEqual(manifest['state']['empty'], True)
        self.assertFalse(manifest['host_activation'].startswith('已加载'))

    def test_empty_state_runtime_and_no_monitoring_enable_file(self):
        self.install()
        database = self.dest / '.autoresearch/runtime.sqlite3'
        self.assertTrue(database.is_file())
        self.assertEqual(Topics(Store(database)).list_topics(), [])
        created = sorted(path.name for path in (self.dest / '.autoresearch').iterdir()
                         if path.suffix != '.sqlite3-wal' and path.suffix != '.sqlite3-shm')
        self.assertNotIn('monitoring.json', created)
        for current, _, filenames in os.walk(self.dest):
            for name in filenames:
                self.assertFalse(name.lower().startswith('monitoring'), name)

    # ---- 链接重写 -------------------------------------------------------

    def test_validate_rejects_invalid_workspace_layout_marker(self):
        self.install()
        marker = self.dest / '.autoresearch/workspace-layout.json'
        marker.write_text('{"schema":1,"directories":{"topics":"../outside"}}\n', encoding='utf-8')
        before = marker.read_bytes()
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('布局标记无效' in error for error in result['errors']))
        self.assertEqual(marker.read_bytes(), before)

    def test_rewrites_template_links_and_placeholder_only_in_copies(self):
        self.install()
        agents = links_of(self.dest / 'AGENTS.md')
        self.assertIn('AutoDL实验/框架/contracts/CONTRACT.md', agents)
        self.assertIn('Kaggle平台/config/agent-harness/RULES.md', agents)
        text = (self.dest / 'AGENTS.md').read_text(encoding='utf-8')
        self.assertIn(self.root.resolve().as_posix(), text)
        self.assertNotIn('@FRAMEWORK@', text)
        template = (self.root / 'project/AGENTS.md').read_text(encoding='utf-8')
        self.assertIn('@FRAMEWORK@', template)
        self.assertIn('../kernel/contracts/CONTRACT.md', template)

    def test_rewrites_framework_contract_links_across_kernel_subdirectories(self):
        self.install()
        contract = self.dest / 'AutoDL实验/框架/contracts/CONTRACT.md'
        targets = links_of(contract)
        self.assertIn('plan.md', targets)
        self.assertIn('../roles/researcher.md', targets)
        plan = links_of(self.dest / 'AutoDL实验/框架/contracts/plan.md')
        self.assertIn('../instructions/main_session.md', plan)
        for document in (self.dest / 'AutoDL实验/框架').rglob('*.md'):
            for target in links_of(document):
                if target.startswith(('#', 'http', 'mailto')) or '<' in target:
                    continue
                resolved = Path(target) if Path(target).is_absolute() else (document.parent / target)
                self.assertTrue(resolved.exists(), f'{document} -> {target}')

    def test_rewrites_route_and_reading_manifests_to_local_paths(self):
        self.install()
        routes = json.loads((self.dest / 'AutoDL实验/框架/context_routes.json').read_text(encoding='utf-8'))
        self.assertIs(routes['full_document'], True)
        self.assertIs(routes['history_is_current_instruction'], False)
        by_id = {route['id']: route for route in routes['routes']}
        self.assertEqual(by_id['root']['entry'], 'AGENTS.md')
        self.assertEqual(by_id['framework']['required'][0], 'AutoDL实验/框架/contracts/CONTRACT.md')
        self.assertEqual(by_id['platform']['required'][0], 'Kaggle平台/config/agent-harness/RULES.md')
        for route in routes['routes']:
            for value in [route['entry'], *route['required']]:
                self.assertTrue((self.dest / value).is_file(), value)
        reading = json.loads((self.dest / 'AutoDL实验/框架/contracts/reading_required.json').read_text(encoding='utf-8'))
        self.assertEqual([entry['path'] for entry in reading['entries']],
                         ['contracts/CONTRACT.md', 'instructions/main_session.md'])
        for entry in reading['entries']:
            self.assertTrue((self.dest / 'AutoDL实验/框架' / entry['path']).is_file())

    def test_installed_reading_manifest_declares_framework_base(self):
        """安装副本必须显式声明 path_base='framework'，且源清单字节不动（⛔ 不猜基准）。"""
        source = self.root / 'kernel/contracts/reading_required.json'
        before = source.read_bytes()
        self.install()
        installed = json.loads((self.dest / 'AutoDL实验/框架/contracts/reading_required.json')
                               .read_text(encoding='utf-8'))
        self.assertEqual('framework', installed.get('path_base'))
        self.assertEqual(source.read_bytes(), before)
        self.assertNotIn('path_base', json.loads(before.decode('utf-8')))
        # 改写后的路径相对框架目录，按 path_base 解析才对得上
        self.assertEqual(['contracts/CONTRACT.md', 'instructions/main_session.md'],
                         [entry['path'] for entry in installed['entries']])

    def test_validate_uses_declared_path_base(self):
        self.install()
        result = validate_layout(self.dest)
        self.assertTrue(result['ok'], result['errors'])
        # 把安装副本的基准改错 ⇒ 校验必须报错（不静默按另一个基准过）
        path = self.dest / 'AutoDL实验/框架/contracts/reading_required.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['path_base'] = 'repo'
        path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
        broken = validate_layout(self.dest)
        self.assertFalse(broken['ok'])
        self.assertTrue(any('path_base' in error for error in broken['errors']), broken['errors'])

    def test_workspace_base_manifest_validates_against_workspace_root(self):
        root = Path(self.tmp.name) / 'workspace-base-root'
        (root / 'kernel/contracts').mkdir(parents=True)
        (root / 'kernel/contracts/CONTRACT.md').write_text('# 契约\n', encoding='utf-8')
        (root / 'kernel/contracts/reading_required.json').write_text(json.dumps(
            {'schema': 1, 'path_base': 'workspace',
             'entries': [{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                          'path': 'kernel/contracts/CONTRACT.md',
                          'scope': 'full_document'}]}, ensure_ascii=False), encoding='utf-8')
        result = project_layout._validate_reading_plans(root)
        self.assertEqual([], result['errors'])
        self.assertEqual(1, result['manifests'])
        self.assertEqual(1, result['paths_checked'])
        # 同一份清单若按 framework 基准解释就会指错 ⇒ 证明基准不是猜的
        (root / 'kernel/contracts/CONTRACT.md').unlink()
        self.assertFalse(project_layout._validate_reading_plans(root)['errors'] == [])

    def test_legacy_manifest_without_path_base_defaults_to_workspace(self):
        root = Path(self.tmp.name) / 'legacy-root'
        (root / 'kernel/contracts').mkdir(parents=True)
        (root / 'kernel/contracts/CONTRACT.md').write_text('# 契约\n', encoding='utf-8')
        (root / 'kernel/contracts/reading_required.json').write_text(json.dumps(
            {'schema': 1, 'entries': [{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                                       'path': 'kernel/contracts/CONTRACT.md',
                                       'scope': 'full_document'}]}, ensure_ascii=False),
            encoding='utf-8')
        self.assertEqual([], project_layout._validate_reading_plans(root)['errors'])

    # ---- 只读校验 -------------------------------------------------------

    def test_validate_reports_ok_and_counts_measured_paths(self):
        manifest = self.install()
        result = validate_layout(self.dest)
        self.assertTrue(result['ok'], result['errors'])
        self.assertTrue(result['read_only'])
        self.assertGreater(result['documents'], 10)
        self.assertEqual(result['routes_manifests'], 1)
        self.assertEqual(result['route_paths_checked'], 8)
        self.assertEqual(result['reading_manifests'], 1)
        self.assertEqual(result['reading_paths_checked'], 2)
        self.assertEqual(len(result['external_links']), 2)
        self.assertTrue(all(item['framework'].endswith('framework') for item in result['external_links']))
        measured = manifest['entry_measurement']['routes']
        self.assertEqual([route['id'] for route in measured], ['root', 'framework', 'platform'])
        for route in measured:
            self.assertTrue(route['entry']['workspace_local'], route)
            for item in route['required']:
                self.assertTrue(item['workspace_local'], item)
                self.assertGreater(item['bytes'], 0)
        self.assertEqual(manifest['measurement']['entry_bytes'],
                         sum(route['entry']['bytes'] for route in measured))
        self.assertIn('首轮注入', manifest['entry_measurement']['note'])

    def test_validate_detects_broken_link_and_pattern_is_not_error(self):
        self.install()
        rules = self.dest / 'RULES.md'
        rules.write_text(rules.read_text(encoding='utf-8') + '\n[断](<missing.md>)\n', encoding='utf-8')
        broken = validate_layout(self.dest)
        self.assertFalse(broken['ok'])
        self.assertTrue(any('missing.md' in error for error in broken['errors']))
        rules.write_text(rules.read_text(encoding='utf-8').replace('missing.md', '<热件>_cold/INDEX.md'),
                         encoding='utf-8')
        pattern = validate_layout(self.dest)
        self.assertTrue(pattern['ok'], pattern['errors'])
        self.assertEqual(len(pattern['patterns']), 1)

    def test_validate_rejects_absolute_path_outside_declared_framework(self):
        self.install()
        outside = Path(self.tmp.name) / 'outside.md'
        outside.write_text('# 外部\n', encoding='utf-8')
        rules = self.dest / 'RULES.md'
        rules.write_text(rules.read_text(encoding='utf-8') + '\n[外](<' + outside.as_posix() + '>)\n',
                         encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('不属于已声明的框架仓库' in error for error in result['errors']))

    def test_validate_enforces_route_booleans_and_missing_required(self):
        self.install()
        path = self.dest / 'AutoDL实验/框架/context_routes.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['history_is_current_instruction'] = True
        data['routes'][0]['required'] = ['GONE.md']
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('history_is_current_instruction' in error for error in result['errors']))
        self.assertTrue(any('GONE.md' in error for error in result['errors']))
        data['history_is_current_instruction'] = False
        data['full_document'] = False
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertTrue(any('full_document' in error
                            for error in validate_layout(self.dest)['errors']))

    def test_validate_is_read_only(self):
        self.install()
        before = tree_snapshot(self.dest)
        validate_layout(self.dest)
        validate_layout(self.root / 'project')
        self.assertEqual(tree_snapshot(self.dest), before)

    def test_validate_empty_directory_is_not_ok(self):
        empty = Path(self.tmp.name) / 'empty'
        empty.mkdir()
        result = validate_layout(empty)
        self.assertFalse(result['ok'])
        self.assertEqual(result['documents'], 0)
        self.assertTrue(any('context_routes.json' in error for error in result['errors']))

    def test_validate_generated_project_requires_route_manifest(self):
        self.install()
        (self.dest / 'AutoDL实验/框架/context_routes.json').unlink()
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('context_routes.json' in error for error in result['errors']))

    def test_validate_generated_project_requires_reading_plan_and_root_documents(self):
        self.install()
        (self.dest / 'AutoDL实验/框架/contracts/reading_required.json').unlink()
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('reading_required.json' in error for error in result['errors']))

        second = Path(self.tmp.name) / 'workspace-two'
        initialize_layout(self.root, second, self.root / 'profiles/agent-harness')
        (second / 'DOC_MAINTENANCE.md').unlink()
        missing = validate_layout(second)
        self.assertFalse(missing['ok'])
        self.assertTrue(any('DOC_MAINTENANCE.md' in error for error in missing['errors']))

    def test_validate_generated_project_rejects_external_route_path(self):
        self.install()
        path = self.dest / 'AutoDL实验/框架/context_routes.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['routes'][0]['entry'] = (self.root / 'kernel/contracts/CONTRACT.md').resolve().as_posix()
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('工作区本地路径' in error for error in result['errors']))

    def test_validate_template_allows_framework_references_but_flags_them(self):
        result = validate_layout(self.root / 'project')
        self.assertTrue(result['ok'], result['errors'])
        self.assertGreater(result['links_checked'], 0)
        self.assertTrue(result['external_links'])
        self.assertTrue(all(item['framework'].endswith('framework') for item in result['external_links']))

    # ---- 符号链接 -------------------------------------------------------

    def symlink_or_skip(self, link, target):
        try:
            link.symlink_to(target)
        except (OSError, NotImplementedError, AttributeError):
            self.skipTest('当前环境不允许建立符号链接')

    def test_broken_destination_symlink_is_refused(self):
        elsewhere = Path(self.tmp.name) / 'uncreated-target'
        self.symlink_or_skip(self.dest, elsewhere)
        with self.assertRaises(ValueError):
            self.install()
        self.assertFalse(elsewhere.exists())
        self.assertTrue(self.dest.is_symlink())

    def test_profile_symlink_escape_is_refused_before_creating_destination(self):
        secret = Path(self.tmp.name) / 'secret.md'
        secret.write_text('# 私有\n', encoding='utf-8')
        self.symlink_or_skip(self.root / 'profiles/agent-harness/LEAK.md', secret)
        with self.assertRaises(ValueError):
            self.install()
        self.assertFalse(self.dest.exists())

    def test_template_symlink_is_not_copied(self):
        secret = Path(self.tmp.name) / 'secret.md'
        secret.write_text('# 私有\n', encoding='utf-8')
        self.symlink_or_skip(self.root / 'project/leak.md', secret)
        manifest = self.install()
        self.assertFalse((self.dest / 'leak.md').exists())
        self.assertIn('project/leak.md', [item['source'] for item in manifest['skipped']])
        self.assertTrue(validate_layout(self.dest)['ok'])

    def test_validate_flags_workspace_symlink_escape(self):
        self.install()
        secret = Path(self.tmp.name) / 'secret.md'
        secret.write_text('# 私有\n', encoding='utf-8')
        self.symlink_or_skip(self.dest / 'linked.md', secret)
        rules = self.dest / 'RULES.md'
        rules.write_text(rules.read_text(encoding='utf-8') + '\n[逃](<linked.md>)\n', encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('符号链接' in error for error in result['errors']))


class MarkdownCodeSampleTests(unittest.TestCase):
    """围栏代码块 / 行内代码里的样例不算链接；集合范围与其它校验一条不松。

    对照真实缺陷：工作区 ``temp/`` 下一份抓取笔记里 C++ lambda ``auto worker = [&](int) {``
    被行内链接正则当成 ``[&](int)``，报出两条假断链。这里锁住的边界是：
    * 围栏内与行内代码内的样例不报；
    * 同一字面在围栏外仍是链接（不做按字符串的豁免）；
    * 围栏旁边的真实断链、``temp/`` 下的真实断链、路由/必读清单路径照样 fail。
    """

    CPP_SAMPLE = ('```cpp\n'
                  'auto worker = [&](int) {\n'
                  '    return 0;\n'
                  '};\n'
                  '```\n')

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='layout-code-')
        self.addCleanup(self.tmp.cleanup)
        self.root = build_framework(self.tmp.name)
        self.dest = Path(self.tmp.name) / 'workspace'
        initialize_layout(self.root, self.dest, self.root / 'profiles/agent-harness')
        self.scratch = self.dest / 'temp'

    def write_scratch(self, name, text):
        path = self.scratch / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8', newline='\n')
        return path

    def test_fenced_cpp_lambda_is_not_a_link(self):
        before = validate_layout(self.dest)
        self.assertTrue(before['ok'], before['errors'])
        self.write_scratch('nb-notes.md', '# 抓取笔记\n\n' + self.CPP_SAMPLE)
        result = validate_layout(self.dest)
        # 文件确实被枚举（全树仍扫 temp），只是里面的代码样例不算链接
        self.assertEqual(result['documents'], before['documents'] + 1)
        self.assertTrue(result['ok'], result['errors'])

    def test_inline_code_sample_is_not_a_link(self):
        self.write_scratch('inline.md', '样例：`[示意](missing.md)` 只是代码。\n')
        result = validate_layout(self.dest)
        self.assertTrue(result['ok'], result['errors'])

    def test_lambda_literal_outside_fence_is_still_a_link(self):
        self.write_scratch('outside.md', '围栏外同一字面：[&](int) 仍是链接。\n')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('int' in error for error in result['errors']), result['errors'])

    def test_real_broken_link_next_to_fence_is_still_reported(self):
        self.write_scratch('mixed.md',
                           self.CPP_SAMPLE + '\n[真断链](<missing-real.md>)\n')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('missing-real.md' in error for error in result['errors']),
                        result['errors'])
        self.assertFalse(any('链接打不开 int' in error for error in result['errors']),
                         result['errors'])

    def test_real_broken_link_inside_temp_is_still_reported(self):
        self.write_scratch('plain.md', '[真断链](<missing-temp.md>)\n')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('missing-temp.md' in error for error in result['errors']),
                        result['errors'])

    def test_route_required_path_is_still_enforced_with_fenced_sample(self):
        self.write_scratch('nb.md', self.CPP_SAMPLE)
        path = self.dest / 'AutoDL实验/框架/context_routes.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['routes'][0]['required'] = ['GONE.md']
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('GONE.md' in error for error in result['errors']), result['errors'])

    def test_reading_plan_path_is_still_enforced_with_fenced_sample(self):
        self.write_scratch('nb.md', self.CPP_SAMPLE)
        path = self.dest / 'AutoDL实验/框架/contracts/reading_required.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['entries'][0]['path'] = 'GONE-READING.md'
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        result = validate_layout(self.dest)
        self.assertFalse(result['ok'])
        self.assertTrue(any('GONE-READING.md' in error for error in result['errors']),
                        result['errors'])

    def test_external_framework_reference_is_still_tracked(self):
        self.write_scratch('nb.md', self.CPP_SAMPLE)
        result = validate_layout(self.dest)
        self.assertTrue(result['ok'], result['errors'])
        self.assertTrue(result['external_links'])
        self.assertTrue(all(item['framework'].endswith('framework')
                            for item in result['external_links']))
        self.assertEqual(result['routes_manifests'], 1)
        self.assertEqual(result['reading_manifests'], 1)

    def test_mask_preserves_length_and_line_offsets(self):
        """遮罩不许挪动坐标：按 masked 的 match 偏移算出的行号必须与原文一致。"""
        text = ('# 笔记\n\n' + self.CPP_SAMPLE + '\n[真断链](<missing-real.md>)\n'
                '\n行内：`[示意](x.md)` 后面还有 [真](<nope.md>)\n')
        masked = project_layout.mask_markdown_code(text)
        self.assertEqual(len(masked), len(text))
        self.assertEqual(masked.count('\n'), text.count('\n'))
        starts = [match.start() for match in project_layout._LINK.finditer(masked)]
        self.assertTrue(starts)
        self.assertEqual([masked.count('\n', 0, index) for index in starts],
                         [text.count('\n', 0, index) for index in starts])
        targets = [match.group('target') for match in project_layout._LINK.finditer(masked)]
        self.assertNotIn('int', targets)
        self.assertEqual(targets, ['<missing-real.md>', '<nope.md>'])


if __name__ == '__main__':
    unittest.main()
