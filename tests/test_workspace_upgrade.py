# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-17 合并人工确认与独立维护。此前：2026-12-16
# PURPOSE: 验证升级与受限回退不会覆盖本地修改、研究数据或宿主设置。
# ORIGIN: tools/upgrade_workspace.py 的升级边界与新版回退契约。
# CUMULATIVE-DELTA: 保留行为确认流程。此前：2026-12-16 增加回退预览、仅撤销最近一次、篡改/缺件拒绝、新增文件移存备份、单件原子写和失败恢复测试；补充升级前向写入中途/回执失败恢复、缺失已登记项与非文件目标冲突、并发修改保护和伪造改前备份拒绝测试；保留原升级测试。
import hashlib
import os
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from kernel.autoresearch.project_layout import initialize_layout
import tools.upgrade_workspace as upgrade_module
from tools.upgrade_workspace import ROOT, POINTER, inside, rollback, upgrade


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

        raw = self.manifest.read_bytes()
        manifest = json.loads(raw)
        guide = 'docs/dsh-goal-observer.md'
        manifest['reference_sha256'][guide] = '0' * 64
        self.manifest.write_text(json.dumps(manifest), encoding='utf8')
        before = self.snapshot()
        for apply in (False, True):
            result = upgrade(self.root, apply=apply)
            self.assertFalse(result['ok'])
            self.assertFalse(result['applied'])
            self.assertEqual(result['blocked_references'], [guide])
            self.assertEqual(self.snapshot(), before)
        del manifest['reference_sha256']
        self.manifest.write_text(json.dumps(manifest), encoding='utf8')
        before = self.snapshot()
        result = upgrade(self.root, apply=True, install_entry=True)
        self.assertEqual(result['reference_status'], 'baseline_unknown')
        self.assertEqual(self.snapshot(), before)
        self.manifest.write_bytes(raw)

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

    def make_two_stale_managed_files(self):
        self.stale_entry()
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        contract = self.root / contract_rel
        contract.write_bytes(b'# Older contract\n')
        manifest = json.loads(self.manifest.read_bytes())
        for record in manifest['files']:
            if record['path'] == contract_rel:
                record['sha256'] = hashlib.sha256(contract.read_bytes()).hexdigest()
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        applied = upgrade(self.root, apply=True)
        self.assertTrue(applied['applied'])
        self.assertEqual(set(applied['changes']), {'AGENTS.md', contract_rel})
        return applied, contract_rel, contract

    def managed_snapshot(self):
        return {rel: data for rel, data in self.snapshot().items()
                if not rel.startswith('.autoresearch/upgrades/')}

    def make_update_and_new_managed(self):
        """一个已登记旧件待更新，另一个受管项作为普通新增。"""
        self.stale_entry()
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        contract = self.root / contract_rel
        manifest = json.loads(self.manifest.read_bytes())
        manifest['files'] = [record for record in manifest['files']
                             if record['path'] != contract_rel]
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        contract.unlink()
        return contract_rel, contract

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

    def test_missing_registered_managed_file_is_conflict_not_recreated(self):
        self.stale_entry()
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        contract = self.root / contract_rel
        contract.unlink()
        before = self.snapshot()
        result = upgrade(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertIn(contract_rel, result['conflicts'])
        self.assertFalse(contract.exists())
        self.assertEqual(before, self.snapshot())

    def test_non_file_targets_are_conflicts_before_write(self):
        base = Path(self.temp.name)
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        for name, registered in (('registered-dir', True), ('new-dir', False)):
            with self.subTest(case=name):
                self.root = base / name
                initialize_layout(ROOT, self.root)
                self.manifest = self.root / '.autoresearch/layout-manifest.json'
                contract = self.root / contract_rel
                contract.unlink()
                if not registered:
                    manifest = json.loads(self.manifest.read_bytes())
                    manifest['files'] = [record for record in manifest['files']
                                         if record['path'] != contract_rel]
                    self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
                contract.mkdir()
                before = self.snapshot()
                result = upgrade(self.root, apply=True)
                self.assertFalse(result['ok'])
                self.assertFalse(result['applied'])
                self.assertIn(contract_rel, result['conflicts'])
                self.assertTrue(contract.is_dir())
                self.assertEqual(before, self.snapshot())

    def test_upgrade_failure_mid_write_restores_bytes_and_keeps_backup(self):
        contract_rel, contract = self.make_update_and_new_managed()
        before = self.managed_snapshot()
        real_write = upgrade_module._atomic_write
        calls = {'n': 0}

        def failing(path, data):
            calls['n'] += 1
            if calls['n'] == 4:
                raise OSError('simulated upgrade mid-write failure')
            return real_write(path, data)

        with patch.object(upgrade_module, '_atomic_write', failing):
            result = upgrade(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'complete')
        self.assertEqual(result['recovery_errors'], [])
        self.assertIn('simulated upgrade mid-write failure', result['error'])
        self.assertEqual(before, self.managed_snapshot())
        backup = Path(result['backup'])
        self.assertTrue(backup.is_dir())
        self.assertTrue((backup / 'layout-manifest.before.json').is_file())
        self.assertTrue((backup / 'before/AGENTS.md').is_file())
        self.assertFalse(contract.exists())

    def test_upgrade_receipt_write_failure_restores_all_and_archives_new_file(self):
        contract_rel, contract = self.make_update_and_new_managed()
        before = self.managed_snapshot()
        real_write = upgrade_module._atomic_write
        calls = {'n': 0}

        def failing(path, data):
            calls['n'] += 1
            if calls['n'] == 6:
                raise OSError('simulated receipt write failure')
            return real_write(path, data)

        with patch.object(upgrade_module, '_atomic_write', failing):
            result = upgrade(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'complete')
        self.assertEqual(result['recovery_errors'], [])
        self.assertIn('simulated receipt write failure', result['error'])
        self.assertEqual(before, self.managed_snapshot())
        backup = Path(result['backup'])
        self.assertFalse((backup / 'receipt.json').exists())
        archived = backup / 'removed' / contract_rel
        self.assertTrue(archived.is_file())
        self.assertIn(str(archived), result['moved_to_backup'])
        self.assertTrue((backup / 'before/AGENTS.md').is_file())

    def test_upgrade_recovery_does_not_overwrite_concurrent_edit(self):
        contract_rel, contract = self.make_update_and_new_managed()
        before = self.managed_snapshot()
        real_write = upgrade_module._atomic_write
        calls, edited = {'n': 0}, {}

        def interfering(path, data):
            calls['n'] += 1
            if Path(path) == contract and not edited:
                self.entry.write_bytes(b'concurrent user edit\n')
                edited['path'] = self.entry
                edited['rel'] = 'AGENTS.md'
                raise OSError('simulated second write failure')
            return real_write(path, data)

        with patch.object(upgrade_module, '_atomic_write', interfering):
            result = upgrade(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'failed')
        self.assertTrue(result['recovery_errors'])
        self.assertEqual(edited['path'].read_bytes(), b'concurrent user edit\n')
        expected = {rel: data for rel, data in before.items() if rel != edited['rel']}
        after = self.managed_snapshot()
        self.assertEqual(after.pop(edited['rel']), b'concurrent user edit\n')
        self.assertEqual(expected, after)
        backup = Path(result['backup'])
        self.assertTrue(backup.is_dir())
        self.assertTrue((backup / 'before/AGENTS.md').is_file())

    def test_rollback_refuses_forged_before_backup_for_non_preserved_entry(self):
        self.stale_entry()
        applied = upgrade(self.root, apply=True)
        backup = Path(applied['backup'])
        forged = b'# forged local before\n'
        (backup / 'before/AGENTS.md').write_bytes(forged)
        receipt_path = backup / 'receipt.json'
        receipt = json.loads(receipt_path.read_bytes())
        entry = next(item for item in receipt['entries'] if item['path'] == 'AGENTS.md')
        entry['before_sha256'] = hashlib.sha256(forged).hexdigest()
        receipt_path.write_text(json.dumps(receipt, ensure_ascii=False), encoding='utf-8')
        before = self.snapshot()
        with self.assertRaises(ValueError):
            rollback(self.root, apply=True)
        self.assertEqual(before, self.snapshot())

    def test_rollback_preview_is_zero_write_and_restores_managed_rule(self):
        self.stale_entry()
        original_manifest = self.manifest.read_bytes()
        config = self.root / 'Kaggle平台/config/agent-harness/profile.toml'
        config_before = config.read_bytes()
        topic = self.root / 'AutoDL实验/实验分析/topics/example'
        topic.mkdir(parents=True)
        evidence = topic / 'STATUS.md'
        evidence.write_bytes(b'Original research evidence\n')
        applied = upgrade(self.root, apply=True)
        self.assertTrue(applied['applied'])
        upgraded = self.snapshot()
        preview = rollback(self.root)
        self.assertTrue(preview['ok'])
        self.assertFalse(preview['applied'])
        self.assertIn('AGENTS.md', preview['changes'])
        self.assertEqual(preview['conflicts'], [])
        self.assertEqual(preview['host_loaded'], 'unverified')
        self.assertEqual(upgraded, self.snapshot())
        result = rollback(self.root, apply=True)
        self.assertTrue(result['ok'])
        self.assertTrue(result['applied'])
        self.assertEqual(result['host_loaded'], 'unverified')
        self.assertEqual(self.entry.read_bytes(), b'# Older managed entry\n')
        self.assertEqual(self.manifest.read_bytes(), original_manifest)
        self.assertEqual(config.read_bytes(), config_before)
        self.assertEqual(evidence.read_bytes(), b'Original research evidence\n')
        self.assertTrue(Path(result['backup']).is_dir())
        self.assertFalse(result['research_files_modified'])

    def test_rollback_only_reverts_latest_successful_upgrade(self):
        self.stale_entry()
        self.assertTrue(upgrade(self.root, apply=True)['applied'])
        entry_after_first = self.entry.read_bytes()
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        contract = self.root / contract_rel
        contract.write_bytes(b'# Older contract\n')
        manifest = json.loads(self.manifest.read_bytes())
        for record in manifest['files']:
            if record['path'] == contract_rel:
                record['sha256'] = hashlib.sha256(contract.read_bytes()).hexdigest()
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        before_second_manifest = self.manifest.read_bytes()
        second = upgrade(self.root, apply=True)
        self.assertTrue(second['applied'])
        self.assertEqual(second['changes'], [contract_rel])
        result = rollback(self.root, apply=True)
        self.assertTrue(result['applied'])
        self.assertEqual(self.entry.read_bytes(), entry_after_first)
        self.assertEqual(contract.read_bytes(), b'# Older contract\n')
        self.assertEqual(self.manifest.read_bytes(), before_second_manifest)

    def test_rollback_without_new_sync_record_is_rejected(self):
        before = self.snapshot()
        with self.assertRaises(ValueError):
            rollback(self.root, apply=True)
        self.assertEqual(before, self.snapshot())

    def test_rollback_refuses_edited_or_deleted_changed_file(self):
        base = Path(self.temp.name)
        for name in ('changed-edited', 'changed-deleted'):
            with self.subTest(case=name):
                self.root = base / name
                initialize_layout(ROOT, self.root)
                self.entry = self.root / 'AGENTS.md'
                self.manifest = self.root / '.autoresearch/layout-manifest.json'
                self.stale_entry()
                self.assertTrue(upgrade(self.root, apply=True)['applied'])
                if name.endswith('edited'):
                    self.entry.write_bytes(self.entry.read_bytes() + b'\nlocal after upgrade\n')
                else:
                    self.entry.unlink()
                before = self.snapshot()
                result = rollback(self.root, apply=True)
                self.assertFalse(result['ok'])
                self.assertFalse(result['applied'])
                self.assertIn('AGENTS.md', result['conflicts'])
                self.assertEqual(before, self.snapshot())

    def test_rollback_refuses_edited_or_deleted_unchanged_managed_file(self):
        base = Path(self.temp.name)
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        for name in ('unchanged-edited', 'unchanged-deleted'):
            with self.subTest(case=name):
                self.root = base / name
                initialize_layout(ROOT, self.root)
                self.entry = self.root / 'AGENTS.md'
                self.manifest = self.root / '.autoresearch/layout-manifest.json'
                self.stale_entry()
                self.assertTrue(upgrade(self.root, apply=True)['applied'])
                contract = self.root / contract_rel
                if name.endswith('edited'):
                    contract.write_bytes(contract.read_bytes() + b'\nlocal after upgrade\n')
                else:
                    contract.unlink()
                before = self.snapshot()
                result = rollback(self.root, apply=True)
                self.assertFalse(result['ok'])
                self.assertFalse(result['applied'])
                self.assertIn(contract_rel, result['conflicts'])
                self.assertEqual(before, self.snapshot())

    def test_rollback_rejects_old_or_damaged_receipt_and_backup(self):
        self.stale_entry()
        applied = upgrade(self.root, apply=True)
        backup = Path(applied['backup'])
        receipt = backup / 'receipt.json'
        original_receipt = receipt.read_bytes()
        original_before = (backup / 'before/AGENTS.md').read_bytes()
        original_manifest_backup = (backup / 'layout-manifest.before.json').read_bytes()
        entry_after = self.entry.read_bytes()
        manifest_after = self.manifest.read_bytes()

        def refused():
            with self.assertRaises(ValueError):
                rollback(self.root, apply=True)
            self.assertEqual(self.entry.read_bytes(), entry_after)
            self.assertEqual(self.manifest.read_bytes(), manifest_after)

        old_receipt = json.loads(original_receipt)
        old_receipt.pop('receipt_version', None)
        receipt.write_text(json.dumps(old_receipt), encoding='utf-8')
        refused()
        receipt.write_bytes(original_receipt)

        (backup / 'before/AGENTS.md').write_bytes(original_before + b'damaged')
        refused()
        (backup / 'before/AGENTS.md').write_bytes(original_before)

        (backup / 'layout-manifest.before.json').write_bytes(original_manifest_backup + b' ')
        refused()
        (backup / 'layout-manifest.before.json').write_bytes(original_manifest_backup)

        tampered_receipt = json.loads(original_receipt)
        tampered_receipt['entries'][0]['after_sha256'] = '0' * 64
        receipt.write_text(json.dumps(tampered_receipt), encoding='utf-8')
        refused()
        receipt.write_bytes(original_receipt)

        (backup / 'before/AGENTS.md').unlink()
        refused()

    def test_rollback_rejects_manifest_and_receipt_path_tampering(self):
        self.stale_entry()
        applied = upgrade(self.root, apply=True)
        research = self.root / 'research/STATUS.md'
        research.parent.mkdir()
        research.write_bytes(b'Protected research\n')
        entry_after = self.entry.read_bytes()
        manifest_after = self.manifest.read_bytes()
        receipt_path = Path(applied['backup']) / 'receipt.json'
        original_receipt = json.loads(receipt_path.read_text(encoding='utf-8'))
        for bad_path in ('research/STATUS.md',
                         'AutoDL实验/框架/contracts/../../../../research/STATUS.md'):
            with self.subTest(path=bad_path):
                tampered = json.loads(json.dumps(original_receipt))
                tampered['entries'][0]['path'] = bad_path
                tampered['changes'] = [bad_path]
                tampered['files'][0]['path'] = bad_path
                receipt_path.write_text(json.dumps(tampered), encoding='utf-8')
                with self.assertRaises(ValueError):
                    rollback(self.root, apply=True)
                self.assertEqual(research.read_bytes(), b'Protected research\n')
                self.assertEqual(self.entry.read_bytes(), entry_after)
                self.assertEqual(self.manifest.read_bytes(), manifest_after)
        receipt_path.write_text(json.dumps(original_receipt), encoding='utf-8')
        manifest = json.loads(self.manifest.read_bytes())
        manifest['files'].append({'path': '../outside.md'})
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        with self.assertRaises(ValueError):
            rollback(self.root, apply=True)
        self.assertEqual(self.entry.read_bytes(), entry_after)

    def test_rollback_moves_new_managed_file_into_backup(self):
        contract_rel = 'AutoDL实验/框架/contracts/research_core.md'
        contract = self.root / contract_rel
        expected = contract.read_bytes()
        manifest = json.loads(self.manifest.read_bytes())
        manifest['files'] = [record for record in manifest['files'] if record['path'] != contract_rel]
        self.manifest.write_text(json.dumps(manifest), encoding='utf-8')
        contract.unlink()
        before_manifest = self.manifest.read_bytes()
        entry_before = self.entry.read_bytes()
        applied = upgrade(self.root, apply=True)
        self.assertTrue(applied['applied'])
        self.assertEqual(applied['changes'], [contract_rel])
        self.assertTrue(contract.is_file())
        result = rollback(self.root, apply=True)
        self.assertTrue(result['applied'])
        self.assertEqual(result['new_files'], [contract_rel])
        self.assertFalse(contract.exists())
        archived = Path(result['backup']) / 'removed' / contract_rel
        self.assertEqual(archived.read_bytes(), expected)
        self.assertEqual(self.manifest.read_bytes(), before_manifest)
        self.assertEqual(self.entry.read_bytes(), entry_before)
        self.assertTrue((Path(result['backup']) / 'receipt.json').is_file())

    def test_rollback_restores_preserved_local_entry(self):
        original = self.entry.read_bytes() + b'\nLocal policy\n'
        self.entry.write_bytes(original)
        before_manifest = self.manifest.read_bytes()
        applied = upgrade(self.root, apply=True, install_entry=True)
        self.assertTrue(applied['applied'])
        self.assertEqual(self.entry.read_bytes(), original + POINTER.encode('utf-8'))
        result = rollback(self.root, apply=True)
        self.assertTrue(result['applied'])
        self.assertEqual(self.entry.read_bytes(), original)
        self.assertEqual(self.manifest.read_bytes(), before_manifest)

    def test_rollback_manifest_write_failure_recovers_files(self):
        _, _, _ = self.make_two_stale_managed_files()
        after_upgrade = self.snapshot()
        original_write = Path.write_bytes
        calls = {'n': 0}

        def failing(path, data):
            calls['n'] += 1
            if calls['n'] == 3:
                raise OSError('simulated manifest write failure')
            return original_write(path, data)

        with patch.object(Path, 'write_bytes', failing):
            result = rollback(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'complete')
        self.assertIn('simulated manifest write failure', result['error'])
        self.assertEqual(after_upgrade, self.snapshot())

    def test_rollback_failure_mid_write_recovers_and_keeps_backup(self):
        applied, _, _ = self.make_two_stale_managed_files()
        backup = Path(applied['backup'])
        receipt_bytes = (backup / 'receipt.json').read_bytes()
        after_upgrade = self.snapshot()
        original_write = Path.write_bytes
        calls = {'n': 0}

        def failing(path, data):
            calls['n'] += 1
            if calls['n'] == 2:
                raise OSError('simulated mid-write failure')
            return original_write(path, data)

        with patch.object(Path, 'write_bytes', failing):
            result = rollback(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'complete')
        self.assertEqual(result['recovery_errors'], [])
        self.assertIn('simulated mid-write failure', result['error'])
        self.assertEqual(after_upgrade, self.snapshot())
        self.assertEqual((backup / 'receipt.json').read_bytes(), receipt_bytes)
        self.assertTrue((backup / 'before/AGENTS.md').is_file())

    def test_rollback_recovery_failure_is_reported_and_preserves_backup(self):
        applied, _, _ = self.make_two_stale_managed_files()
        backup = Path(applied['backup'])
        receipt_bytes = (backup / 'receipt.json').read_bytes()
        original_write = Path.write_bytes
        calls = {'n': 0}

        def failing(path, data):
            calls['n'] += 1
            if calls['n'] in (2, 3):
                raise OSError('simulated failure ' + str(calls['n']))
            return original_write(path, data)

        with patch.object(Path, 'write_bytes', failing):
            result = rollback(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'failed')
        self.assertTrue(result['recovery_errors'])
        self.assertTrue(backup.is_dir())
        self.assertEqual((backup / 'receipt.json').read_bytes(), receipt_bytes)
        self.assertTrue((backup / 'before/AGENTS.md').is_file())

    def test_rollback_recovery_does_not_overwrite_concurrent_edit(self):
        applied, _, _ = self.make_two_stale_managed_files()
        first_target = self.root / applied['changes'][0]
        real_replace = os.replace
        calls = {'n': 0}

        def interfering(source, destination):
            calls['n'] += 1
            if calls['n'] == 2:
                raise OSError('simulated second write failure')
            real_replace(source, destination)
            if calls['n'] == 1:
                Path(destination).write_bytes(b'concurrent user edit\n')

        with patch('tools.upgrade_workspace.os.replace', interfering):
            result = rollback(self.root, apply=True)
        self.assertFalse(result['ok'])
        self.assertFalse(result['applied'])
        self.assertEqual(result['recovery'], 'failed')
        self.assertTrue(result['recovery_errors'])
        self.assertEqual(first_target.read_bytes(), b'concurrent user edit\n')
        self.assertTrue((Path(result['backup']) / 'receipt.json').is_file())


if __name__ == '__main__':
    unittest.main()
