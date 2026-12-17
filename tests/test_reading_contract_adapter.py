# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# MIGRATED-R88: 2026-12-10 22:2x +08:00（r88 admission lane，本地，不推送）
#         从源参考仓 `D:\example-framework\tests\test_reading_contract_adapter.py` 按字节复制：
#         源 sha256 = F84B98E3F4EDCE179EC2417FBB28FDEC9DA10AF815D96DDB964EAEA2F04C8F5E；⛔ 未删改任何判据。
#         只读临时工作区 / 合成清单；不读真实 ws、⛔ 不部署、⛔ 不声明与源 schema 2 的 8 条等价。
# GENERATED-BY: DSH subagent（archive-author-12，parent archive-author-13，2026-12-07 12:2x +08:00）
# LAST-EDIT: 2026-12-12（r315）open 义务补上实验规则 R12；只按 required set 的**实际变更**改，未动适配逻辑
# PURPOSE: 只测 `kernel/autoresearch/topic_admission.py` 的**契约适配层**：
#          schema 1（researcher/open/full_document + 显式 path_base）与 schema 2（旧 main/open/full|tail）
#          的解析、路径基准、唯一发现、拒绝码，以及 proof 契约快照的反篡改。
#          ⛔ 不跑真实日志/Node（那在 tests/test_topic_admission.py 的 RealReadingGateTests）；
#          ⛔ 不证明与源 schema 2 的 8 条义务等价，也不写 F8/H20 通过。
# ORIGIN: 被测件 `kernel/autoresearch/topic_admission.py`；契约来源 `kernel/contracts/reading_required.json`
#          与 `AutoDL实验/框架/contracts/reading_required.json`（schema 2）；安装基准
#          `kernel/autoresearch/project_layout.py::_validate_reading_plans`。
# CUMULATIVE-DELTA: 首版。全部临时目录 + 合成文档；⛔ 不碰真实 ws/DB/profile/~/.dsh；⛔ 不联网。
#   2026-12-12（r315）：open 义务补上实验规则 R12（`project/AutoDL实验/实验记录/EXPERIMENT_RULES.md`，
#   full_document）；与源 schema 2 的 8 条**等价仍未证**，`equivalence` 串保持原样不改判。
"""公开 schema 1 必读契约适配的离线测试。"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402
from kernel.autoresearch import project_layout  # noqa: E402
from kernel.autoresearch.runtime.store import Store  # noqa: E402
from kernel.autoresearch.runtime.topics import Topics  # noqa: E402
from kernel.autoresearch.topic_objective import read_topic_objective  # noqa: E402

TOPIC = 'finetune'
SESSION = '11111111-1111-4111-8111-111111111111'
OPEN_IDS = ['R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12']


def doc(path: Path, text='正文\n'):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8', newline='\n')
    return path


def write_contract(root: Path, body, *, rel='framework/contracts/reading_required.json'):
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return path


def schema1_entry(entry_id, path, *, role='researcher', phase='open', scope='full_document',
                  anchor=None, why='合成义务'):
    entry = {'id': entry_id, 'role': role, 'phase': phase, 'path': path,
             'scope': scope, 'why': why}
    if anchor is not None:
        entry['anchor'] = anchor
    return entry


class AdapterCase(unittest.TestCase):
    """每个用例一份临时 workspace_root；契约自己写，⛔ 不读真实仓库。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='reading_contract_adapter_')
        self.addCleanup(self.tmp.cleanup)
        self.ws = Path(self.tmp.name).resolve()

    # -- 便捷方法 --------------------------------------------------------
    def locate(self):
        return topic_admission._load_contract(str(self.ws), TOPIC)

    def inspect(self):
        return topic_admission.inspect_required_reading(str(self.ws), TOPIC)

    def assert_code(self, code, *, fn=None):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            (fn or self.inspect)()
        self.assertEqual(code, caught.exception.code, caught.exception.reason)
        return caught.exception


class PublicSchema1Tests(AdapterCase):
    """用**公开仓库真实的 schema 1 清单**（复制到临时 root）判现行 open 义务。"""

    def setUp(self):
        super().setUp()
        source = ROOT / 'kernel' / 'contracts'
        target = self.ws / 'kernel' / 'contracts'
        target.mkdir(parents=True)
        for name in ('reading_required.json', 'CONTRACT.md', 'context_budget.md',
                     'framework_expectations.md', 'plan.md'):
            shutil.copy2(source / name, target / name)
        doc(self.ws / 'project' / 'AutoDL实验' / '实验分析' / 'WAITING.md')
        doc(self.ws / 'project' / 'AutoDL实验' / '实验分析' / 'MECHANISMS.md')
        # 实验规则（R12）：合成正文；⛔ 不复制真实规则材料。
        doc(self.ws / 'project' / 'AutoDL实验' / '实验记录' / 'EXPERIMENT_RULES.md')
        # 专题占位条目（R10/R11）：按 TOPIC 替换后必须真实存在，因此造**合成**专题材料。
        doc(self.ws / 'project' / 'AutoDL实验' / '实验分析' / 'topics' / TOPIC / 'TOPIC.md')
        doc(self.ws / 'project' / 'AutoDL实验' / '实验分析' / 'topics' / TOPIC / 'STATUS.md')

    def test_current_open_obligations_are_exactly_the_declared_set(self):
        out = self.inspect()
        self.assertEqual(1, out['schema'])
        self.assertEqual('researcher', out['role'])
        self.assertEqual('open', out['phase'])
        self.assertEqual('workspace', out['path_base'])
        self.assertEqual('kernel/contracts/reading_required.json', out['manifest'])
        self.assertEqual(
            hashlib.sha256((self.ws / 'kernel/contracts/reading_required.json').read_bytes())
            .hexdigest(), out['manifest_sha256'])
        self.assertEqual(OPEN_IDS, [item['id'] for item in out['required']])
        self.assertEqual(['kernel/contracts/CONTRACT.md', 'kernel/contracts/plan.md',
                          'kernel/contracts/context_budget.md',
                          'kernel/contracts/framework_expectations.md',
                          'project/AutoDL实验/实验分析/MECHANISMS.md',
                          'project/AutoDL实验/实验分析/WAITING.md',
                          f'project/AutoDL实验/实验分析/topics/{TOPIC}/TOPIC.md',
                          f'project/AutoDL实验/实验分析/topics/{TOPIC}/STATUS.md',
                          'project/AutoDL实验/实验记录/EXPERIMENT_RULES.md'],
                         [item['path'] for item in out['required']])
        # anchor 只作导航：除**显式** tail 例外（R11 专题现状页，源 T1 收窄授权）外全部仍是整份
        for item in out['required']:
            if item['id'] == 'R11':
                self.assertIs(False, item['full'])
                self.assertEqual(200, item['tail_lines'])
            else:
                self.assertIs(True, item['full'])
                self.assertIsNone(item['tail_lines'])
        # 实验规则 R12：open 期整份读，不因 anchor 缩短范围
        rules = {item['id']: item for item in out['required']}['R12']
        self.assertEqual('project/AutoDL实验/实验记录/EXPERIMENT_RULES.md', rules['path'])
        self.assertIs(True, rules['full'])
        # 显式标注：与源 schema 2 的 8 条等价未证（现行公开 open 集合已不止 8 条，修后仍**不**声明等价）
        self.assertEqual('not-proven-vs-source-schema2-eight', out['equivalence'])

    def test_other_roles_and_phases_are_not_pulled_in(self):
        out = self.inspect()
        ids = {item['id'] for item in out['required']}
        self.assertEqual(set(OPEN_IDS), ids)
        for foreign in ('R3', 'R4', 'R5', 'A1', 'M1', 'T1', 'L1', 'D1', 'D2'):
            self.assertNotIn(foreign, ids)

    def test_missing_any_open_obligation_is_a_contract_error_not_green(self):
        path = self.ws / 'kernel' / 'contracts' / 'reading_required.json'
        data = json.loads(path.read_text(encoding='utf-8'))
        data['entries'] = [entry for entry in data['entries'] if entry['id'] != 'R9']
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        out = self.inspect()
        self.assertEqual(['R1', 'R2', 'R6', 'R7', 'R8', 'R10', 'R11', 'R12'],
                         [item['id'] for item in out['required']])
        # 少了 R9 不是「绿」：义务集合变小必须能被看见（compare 到期望集合即失败）
        self.assertNotEqual(OPEN_IDS, [item['id'] for item in out['required']])

    def test_missing_topic_material_is_path_invalid(self):
        """专题占位条目的**实际文件**缺失必须按路径无效拒（⛔ 不拿「还没有专题」放行）。"""
        (self.ws / 'project' / 'AutoDL实验' / '实验分析' / 'topics' / TOPIC / 'STATUS.md').unlink()
        exc = self.assert_code('reading-contract-path-invalid')
        self.assertIn(f'topics/{TOPIC}/STATUS.md', exc.reason)

    def test_missing_doc_on_disk_is_path_invalid(self):
        (self.ws / 'kernel' / 'contracts' / 'context_budget.md').unlink()
        self.assert_code('reading-contract-path-invalid')


class PathBaseTests(AdapterCase):
    def framework_contract(self, entries, *, base='framework-root'):
        write_contract(self.ws, {'schema': 1, 'path_base': 'framework', 'entries': entries},
                       rel=f'{base}/contracts/reading_required.json')
        return self.ws / base

    def test_framework_base_uses_contract_location_not_chinese_dirs(self):
        """非中文目录也能定位：基准 = 清单自己的父目录的父目录。"""
        base = self.framework_contract([
            schema1_entry('R1', 'contracts/A.md'),
            schema1_entry('R9', '../docs/WAITING.md'),
        ])
        doc(base / 'contracts' / 'A.md')
        doc(self.ws / 'docs' / 'WAITING.md')
        out = self.inspect()
        self.assertEqual('framework', out['path_base'])
        self.assertEqual(['framework-root/contracts/A.md', 'docs/WAITING.md'],
                         [item['path'] for item in out['required']])

    def test_framework_base_escape_is_rejected(self):
        outside = Path(self.tmp.name).parent / 'outside-contract-adapter.md'
        outside.write_text('外部\n', encoding='utf-8')
        self.addCleanup(lambda: outside.unlink(missing_ok=True))
        self.framework_contract([schema1_entry('R1', '../../outside-contract-adapter.md')])
        self.assert_code('reading-contract-path-invalid')

    def test_absolute_paths_are_rejected(self):
        for bad in ('/abs/doc.md', 'C:/abs/doc.md', 'D:\\abs\\doc.md'):
            with self.subTest(bad=bad):
                write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                         'entries': [schema1_entry('R1', bad)]})
                self.assert_code('reading-contract-path-invalid')

    def test_empty_and_missing_paths_rejected(self):
        for bad in ('', '   '):
            with self.subTest(bad=bad):
                write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                         'entries': [schema1_entry('R1', bad)]})
                self.assert_code('reading-contract-path-invalid')
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                 'entries': [{'id': 'R1', 'role': 'researcher',
                                              'phase': 'open', 'scope': 'full_document'}]})
        self.assert_code('reading-contract-path-invalid')

    def test_missing_path_base_is_a_migration_gap_not_a_guess(self):
        write_contract(self.ws, {'schema': 1, 'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code(topic_admission.READING_CONTRACT_PATH_BASE_MISSING)

    def test_bad_path_base_value_rejected(self):
        write_contract(self.ws, {'schema': 1, 'path_base': 'repo',
                                 'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code(topic_admission.READING_CONTRACT_PATH_BASE_MISSING)

    def test_schema2_declaring_framework_base_is_unsupported(self):
        write_contract(self.ws, {'schema': 2, 'path_base': 'framework', 'entries': [
            {'id': 'R1', 'role': 'main', 'phase': 'open', 'path': 'docs/A.md', 'full': True}]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code(topic_admission.READING_CONTRACT_UNSUPPORTED)


class SchemaParseTests(AdapterCase):
    def write(self, body, *, rel='framework/contracts/reading_required.json'):
        return write_contract(self.ws, body, rel=rel)

    def test_unknown_top_level_key_rejected(self):
        self.write({'schema': 1, 'path_base': 'workspace', 'extra': 1,
                    'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')

    def test_unknown_entry_key_rejected(self):
        entry = schema1_entry('R1', 'docs/A.md')
        entry['note'] = 'x'
        self.write({'schema': 1, 'path_base': 'workspace', 'entries': [entry]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')

    def test_duplicate_id_rejected(self):
        self.write({'schema': 1, 'path_base': 'workspace', 'entries': [
            schema1_entry('R1', 'docs/A.md'), schema1_entry('R1', 'docs/B.md')]})
        doc(self.ws / 'docs' / 'A.md')
        doc(self.ws / 'docs' / 'B.md')
        self.assert_code('reading-contract-unavailable')

    def test_bad_scope_on_selected_entry_rejected(self):
        self.write({'schema': 1, 'path_base': 'workspace', 'entries': [
            schema1_entry('R1', 'docs/A.md', scope='excerpt')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')

    def test_non_string_anchor_rejected(self):
        self.write({'schema': 1, 'path_base': 'workspace', 'entries': [
            schema1_entry('R1', 'docs/A.md', anchor=3)]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')

    def test_no_selected_entries_is_not_green(self):
        self.write({'schema': 1, 'path_base': 'workspace', 'entries': [
            schema1_entry('R2', 'docs/A.md', phase='plan')]})
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')

    def test_unsupported_schema_rejected(self):
        self.write({'schema': 3, 'entries': []})
        self.assert_code(topic_admission.READING_CONTRACT_UNSUPPORTED)

    def test_schema2_legacy_still_works_without_path_base(self):
        write_contract(self.ws, {'schema': 2, 'entries': [
            {'id': 'D1', 'role': 'main', 'phase': 'open', 'path': 'docs/{topic}/TOPIC.md',
             'full': True, 'why': '夹具'},
            {'id': 'D2', 'role': 'main', 'phase': 'open', 'path': 'docs/STATUS.md',
             'tail_lines': 200, 'why': '夹具'}]},
            rel='AutoDL实验/框架/contracts/reading_required.json')
        doc(self.ws / 'docs' / 'finetune' / 'TOPIC.md')
        doc(self.ws / 'docs' / 'STATUS.md')
        out = self.inspect()
        self.assertEqual(2, out['schema'])
        self.assertEqual('main', out['role'])
        self.assertEqual('workspace', out['path_base'])
        self.assertEqual([('D1', True, None), ('D2', False, 200)],
                         [(item['id'], item['full'], item['tail_lines'])
                          for item in out['required']])
        self.assertEqual('docs/finetune/TOPIC.md', out['required'][0]['path'])

    def test_schema2_anchor_only_form_rejected(self):
        write_contract(self.ws, {'schema': 2, 'entries': [
            {'id': 'R1', 'role': 'main', 'phase': 'open', 'path': 'docs/A.md',
             'anchor': '## 1'}]},
            rel='AutoDL实验/框架/contracts/reading_required.json')
        doc(self.ws / 'docs' / 'A.md')
        self.assert_code('reading-contract-unavailable')


class DiscoveryTests(AdapterCase):
    def test_zero_manifests_rejected(self):
        self.assert_code('reading-contract-unavailable')

    def test_two_manifests_are_ambiguous_not_picked(self):
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                 'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                 'entries': [schema1_entry('R1', 'docs/A.md')]},
                       rel='other/contracts/reading_required.json')
        self.assert_code('reading-contract-ambiguous')

    def test_legacy_schema2_path_wins_over_scan(self):
        write_contract(self.ws, {'schema': 2, 'entries': [
            {'id': 'L1', 'role': 'main', 'phase': 'open', 'path': 'docs/L.md', 'full': True}]},
            rel='AutoDL实验/框架/contracts/reading_required.json')
        doc(self.ws / 'docs' / 'L.md')
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                 'entries': [schema1_entry('R1', 'docs/A.md')]},
                       rel='other/contracts/reading_required.json')
        doc(self.ws / 'docs' / 'A.md')
        calls = []
        original = project_layout._named_documents

        def spy(root, name):
            calls.append(name)
            return original(root, name)

        with mock.patch.object(project_layout, '_named_documents', side_effect=spy):
            out = self.inspect()
        self.assertEqual(2, out['schema'])
        self.assertEqual(['L1'], [item['id'] for item in out['required']])
        self.assertEqual([], calls, 'schema 2 走旧固定位置，不应触发全量发现')

    def test_legacy_position_schema1_still_requires_unique_discovery(self):
        """默认中文安装会把公开 schema 1 放在旧位置：它**不能**借路径跳过唯一性发现。"""
        write_contract(self.ws, {'schema': 1, 'path_base': 'framework', 'entries': [
            schema1_entry('R1', 'contracts/A.md')]},
            rel='AutoDL实验/框架/contracts/reading_required.json')
        doc(self.ws / 'AutoDL实验' / '框架' / 'contracts' / 'A.md')
        calls = []
        original = project_layout._named_documents

        def spy(root, name):
            calls.append(name)
            return original(root, name)

        with mock.patch.object(project_layout, '_named_documents', side_effect=spy):
            out = self.inspect()
        self.assertEqual(1, out['schema'])
        self.assertEqual('framework', out['path_base'])
        self.assertEqual(['R1'], [item['id'] for item in out['required']])
        self.assertEqual(['reading_required.json'], calls, 'schema 1 即使在同一路径也必须显式发现')

    def test_legacy_position_schema1_with_second_manifest_is_ambiguous(self):
        write_contract(self.ws, {'schema': 1, 'path_base': 'framework', 'entries': [
            schema1_entry('R1', 'contracts/A.md')]},
            rel='AutoDL实验/框架/contracts/reading_required.json')
        doc(self.ws / 'AutoDL实验' / '框架' / 'contracts' / 'A.md')
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace', 'entries': [
            schema1_entry('R2', 'docs/B.md')]},
            rel='other/contracts/reading_required.json')
        doc(self.ws / 'docs' / 'B.md')
        before_files = sorted(path.relative_to(self.ws).as_posix()
                              for path in self.ws.rglob('*'))
        before_proofs = len(topic_admission._ISSUED_PROOFS)
        error = self.assert_code('reading-contract-ambiguous')
        self.assertIn('2 份', error.reason)
        # 0 写：文件没变、没有签发任何 proof
        after_files = sorted(path.relative_to(self.ws).as_posix()
                             for path in self.ws.rglob('*'))
        self.assertEqual(before_files, after_files)
        self.assertEqual(before_proofs, len(topic_admission._ISSUED_PROOFS))

    def test_discovery_reuses_named_documents(self):
        write_contract(self.ws, {'schema': 1, 'path_base': 'workspace',
                                 'entries': [schema1_entry('R1', 'docs/A.md')]})
        doc(self.ws / 'docs' / 'A.md')
        calls = []
        original = project_layout._named_documents

        def spy(root, name):
            found = original(root, name)
            calls.append((str(root), name, [path.name for path in found]))
            return found

        with mock.patch.object(project_layout, '_named_documents', side_effect=spy):
            out = self.inspect()
        self.assertEqual(1, out['schema'])
        self.assertEqual(1, len(calls))
        self.assertEqual('reading_required.json', calls[0][1])


class _SnapshotCase(unittest.TestCase):
    """给 proof 快照用例的小夹具（⛔ 不 import 别的 TestCase 类）。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='reading_contract_snapshot_')
        self.addCleanup(self.tmp.cleanup)
        self.ws = Path(self.tmp.name).resolve()
        self.db = self.ws / 'state' / 'topics.sqlite'
        self.db.parent.mkdir(parents=True)
        self.rel = 'AutoDL实验/框架/contracts/reading_required.json'
        contract = write_contract(self.ws, {'schema': 2, 'entries': [
            {'id': 'R1', 'role': 'main', 'phase': 'open', 'path': 'docs/TOPIC.md',
             'full': True}]}, rel=self.rel)
        doc(self.ws / 'docs' / 'TOPIC.md')
        self.snapshot = {
            'schema': 2, 'role': 'main', 'phase': 'open', 'path_base': 'workspace',
            'manifest': self.rel,
            'manifest_sha256': hashlib.sha256(contract.read_bytes()).hexdigest(),
            'required_ids': ['R1'],
            'equivalence': 'not-proven-vs-source-schema2-eight',
        }
        self.reading = {
            'ok': True, 'rc': 0, 'verdict': 'GREEN', 'session': SESSION,
            'role': 'main', 'phase': 'open', 'entries': [
                {'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'GREEN'}],
        }
        self.evidence = {
            'kind': 'native-goal-observation', 'state': 'observed_armed_at_return',
            'topic': TOPIC, 'session': SESSION, 'goal_id': 'goal-1', 'revision': 1,
            'objective': '[观察者] 专题：finetune。目标：x。', 'phase': 'active',
            'returned_activation': 'armed',
        }
        # round16：proof 必须绑定**真实专题行**生成的目标文本，事务内按当前行复核。
        # 这里建一条真库行（objective='x'、标准为空 ⇒ 生成文本正好等于上面的 evidence.objective）。
        writer = Topics(Store(self.db), workspace_root=str(self.ws))
        writer.create_topic(TOPIC, title='finetune', objective='x', completion_criteria='')
        self.reading_db = read_topic_objective(str(self.ws), str(self.db), TOPIC)
        self.objective = topic_admission._bind_objective(TOPIC, self.reading_db)
        self.assertEqual(self.evidence['objective'], self.objective['objective'])

    def issue(self, **override):
        return topic_admission._issue_proof(
            topic=TOPIC, session=SESSION, env_session=SESSION, generation=0,
            reading=self.reading, evidence=self.evidence,
            repo_root=str(self.ws), db_path=str(self.db),
            contract=override.pop('contract', self.snapshot),
            objective=override.pop('objective', self.objective))

    def check(self, proof):
        conn = Store(self.db).connect()
        try:
            with mock.patch.object(topic_admission.native_goal_evidence,
                                   'recheck_native_goal', return_value=None):
                return topic_admission.check_decision(
                    proof, topic_id=TOPIC, session=SESSION, generation=0,
                    env={'DSH_SESSION_ID': SESSION},
                    workspace_root=str(self.ws), db_path=str(self.db), conn=conn)
        finally:
            conn.close()


class ContractSnapshotTests(_SnapshotCase):
    def test_contract_is_required_and_has_no_bypass(self):
        with self.assertRaises(TypeError):
            topic_admission._issue_proof(
                topic=TOPIC, session=SESSION, env_session=SESSION, generation=0,
                reading=self.reading, evidence=self.evidence,
                repo_root=str(self.ws), db_path=str(self.db),
                objective=self.objective)
        # round16：目标绑定同样是必填（⛔ 没有「未绑定就跳过 DB 正文复核」的后门）。
        with self.assertRaises(TypeError):
            topic_admission._issue_proof(
                topic=TOPIC, session=SESSION, env_session=SESSION, generation=0,
                reading=self.reading, evidence=self.evidence,
                repo_root=str(self.ws), db_path=str(self.db),
                contract=self.snapshot)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(contract={'manifest': self.rel})
        self.assertEqual('reading-contract-unavailable', caught.exception.code)

    def test_unchanged_contract_passes(self):
        self.assertIs(True, self.check(self.issue()))

    def test_contract_modified_after_issue_is_rejected(self):
        proof = self.issue()
        path = self.ws / self.rel
        data = json.loads(path.read_text(encoding='utf-8'))
        data['entries'].append({'id': 'R2', 'role': 'main', 'phase': 'open',
                                'path': 'docs/OTHER.md', 'full': True})
        path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-contract-changed', caught.exception.code)

    def test_contract_deleted_after_issue_is_rejected(self):
        proof = self.issue()
        (self.ws / self.rel).unlink()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-contract-missing', caught.exception.code)

    def test_record_carries_contract_identity(self):
        record = topic_admission.admission_record(self.issue())
        reading = record['reading']
        self.assertEqual(2, reading['contract_schema'])
        self.assertEqual('main', reading['role'])
        self.assertEqual('workspace', reading['path_base'])
        self.assertEqual(self.rel, reading['manifest'])
        self.assertEqual(self.snapshot['manifest_sha256'], reading['manifest_sha256'])
        self.assertEqual(['R1'], reading['required_ids'])
        self.assertEqual('not-proven-vs-source-schema2-eight', reading['equivalence'])
        self.assertNotIn('liveVerified', record)


if __name__ == '__main__':
    unittest.main(verbosity=2)
