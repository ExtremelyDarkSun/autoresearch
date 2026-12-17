# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-16 人工确认研究行为版本。此前： 2026-12-13
# PURPOSE: 验证升级不会覆盖本地入口、研究数据或宿主设置。
# ORIGIN: tools/upgrade_workspace.py 的升级边界。
# CUMULATIVE-DELTA: 增加逐项确认与本地配置保护。此前： 首版。使用真实模板和隔离临时工作区。
import hashlib
import os
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from kernel.autoresearch.project_layout import initialize_layout
from tools.upgrade_workspace import ROOT, POINTER, inside, upgrade


class WorkspaceUpgradeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'workspace'
        initialize_layout(ROOT, self.root)
        self.entry = self.root / 'AGENTS.md'
        self.manifest = self.root / '.autoresearch/layout-manifest.json'

    def test_behavior_review_reaches_new_workspace(self):
        guide = (self.root / 'AutoDL实验/框架/instructions/behavior_alignment.md').read_text(encoding='utf8')
        for phrase in ('观察者不能代答', '用户本人逐项选择', '只能由用户在宿主 UI 恢复', 'mechanical_only', 'host_attested'):
            self.assertIn(phrase, guide)
        self.assertIn('active+disarmed', self.entry.read_text(encoding='utf8'))

    def stale_entry(self):
        self.entry.write_bytes(b'# Older managed entry\n')
        manifest = json.loads(self.manifest.read_bytes())
        for record in manifest['files']:
            if record['path'] == 'AGENTS.md':
                record['sha256'] = hashlib.sha256(self.entry.read_bytes()).hexdigest()
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')

    def snapshot(self):
        return {p.relative_to(self.root).as_posix(): p.read_bytes()
                for p in self.root.rglob('*') if p.is_file()}

    def test_dry_run_is_zero_write(self):
        self.stale_entry()
        before = self.snapshot()
        result = upgrade(self.root)
        self.assertTrue(result['ok'])
        self.assertIn('AGENTS.md', result['changes'])
        review = result['behavior_review']
        self.assertEqual(review['human_confirmation'], 'not_verified')
        self.assertEqual(review['files'][0]['before'], hashlib.sha256(self.entry.read_bytes()).hexdigest())
        self.assertTrue((ROOT / review['guide']).is_file())
        self.assertFalse(result['applied'])
        self.assertEqual(before, self.snapshot())

    def test_local_changes_refuse_whole_batch(self):
        self.entry.write_bytes(self.entry.read_bytes() + b'\nLocal policy\n')
        before = self.snapshot()
        result = upgrade(self.root, apply=True)
        self.assertEqual(result['conflicts'], ['AGENTS.md'])
        self.assertEqual(result['behavior_review']['local_conflicts'], ['AGENTS.md'])
        self.assertFalse(result['applied'])
        self.assertEqual(before, self.snapshot())

    def test_append_entry_preserves_local_bytes_and_is_idempotent(self):
        base = self.root
        for name, extra in [('managed', b''), ('locally-modified', b'\nLocal policy\n')]:
            with self.subTest(entry=name):
                self.root = base / name
                initialize_layout(ROOT, self.root)
                self.entry = self.root / 'AGENTS.md'
                self.manifest = self.root / '.autoresearch/layout-manifest.json'
                original = self.entry.read_bytes() + extra
                self.entry.write_bytes(original)
                result = upgrade(self.root, apply=True, install_entry=True)
                self.assertTrue(result['applied'])
                self.assertEqual(self.entry.read_bytes(), original + POINTER.encode('utf-8'))
                before = self.snapshot()
                again = upgrade(self.root, apply=True, install_entry=True)
                self.assertFalse(again['applied'])
                self.assertEqual(before, self.snapshot())

    def test_apply_has_verified_backup_and_preserves_research(self):
        self.stale_entry()
        topic = self.root / 'AutoDL实验/实验分析/topics/example'
        topic.mkdir(parents=True)
        evidence = topic / 'STATUS.md'
        evidence.write_bytes(b'Original research evidence\n')
        result = upgrade(self.root, apply=True)
        self.assertTrue(result['applied'])
        self.assertEqual((Path(result['backup']) / 'before/AGENTS.md').read_bytes(), b'# Older managed entry\n')
        self.assertEqual(evidence.read_bytes(), b'Original research evidence\n')
        self.assertEqual(result['host_loaded'], 'unverified')
        manifest = json.loads(self.manifest.read_bytes())
        entry = next(x for x in manifest['files'] if x['path'] == 'AGENTS.md')
        self.assertEqual(entry['sha256'], hashlib.sha256(self.entry.read_bytes()).hexdigest())

    def test_modified_contract_is_not_overwritten(self):
        target = self.root / 'AutoDL实验/框架/contracts/research_core.md'
        target.write_bytes(target.read_bytes() + b'\nLocal requirement\n')
        before = self.snapshot()
        result = upgrade(self.root, apply=True, install_entry=True)
        self.assertIn('AutoDL实验/框架/contracts/research_core.md', result['conflicts'])
        self.assertEqual(before, self.snapshot())

    def test_manifest_traversal_is_rejected_before_write(self):
        manifest = json.loads(self.manifest.read_bytes())
        manifest['files'].append({'path': '../outside.md'})
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        before = self.snapshot()
        with self.assertRaises(ValueError):
            upgrade(self.root, apply=True)
        self.assertEqual(before, self.snapshot())

    def test_managed_targets_reject_parent_links_and_hardlinks(self):
        research = self.root / 'research'
        research.mkdir()
        evidence = research / 'STATUS.md'
        evidence.write_bytes(b'Protected research\n')
        contract_dir = self.root / 'AutoDL实验/框架/contracts'
        parent_alias = contract_dir / 'alias'
        parent_alias.symlink_to(research, target_is_directory=True)
        with self.assertRaises(ValueError):
            inside(self.root, 'AutoDL实验/框架/contracts/alias/STATUS.md')
        hard_alias = contract_dir / 'hard-alias.md'
        os.link(evidence, hard_alias)
        with self.assertRaises(ValueError):
            inside(self.root, 'AutoDL实验/框架/contracts/hard-alias.md')
        self.assertEqual(evidence.read_bytes(), b'Protected research\n')

    def test_no_implicit_profile_or_database_operations(self):
        self.stale_entry()
        with patch('kernel.autoresearch.project_layout._initialize_state', side_effect=AssertionError('state write forbidden')):
            result = upgrade(self.root, apply=True)
        self.assertTrue(result['applied'])
        self.assertFalse(result['research_files_modified'])

    def test_unchanged_workspace_needs_no_transaction(self):
        before = self.snapshot()
        self.assertFalse(upgrade(self.root, apply=True)['applied'])
        self.assertEqual(before, self.snapshot())


if __name__ == '__main__':
    unittest.main()
