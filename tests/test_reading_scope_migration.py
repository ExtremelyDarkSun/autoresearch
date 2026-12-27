# GENERATED-BY: DSH subagent（parent session-<redacted>，align-r281-clean-repro 干净复现 lane）
# LAST-EDIT: 2026-12-12（开/接会话读取义务的适用语义迁移：专题目标/现状＋计划作者/机制进入 open 集）
# PURPOSE: 定点测试「安装件里**实际读到的 target 与 sha**」与「schema1 现行 open 义务集合」：
#          R10/R11 专题占位条目按 `{topic}` 换成具体专题路径并在文件缺失时拒绝；安装/布局校验在
#          **还没有专题实例**时不误判断链；不带占位符的旧本地契约行为不变（后兼容）。
# ORIGIN: 被测件 `kernel/autoresearch/topic_admission.py::_parse_schema1/_topic_scoped` 与
#         `kernel/autoresearch/project_layout.py::_rewrite_reading_plan/_validate_reading_plans`；
#         契约 `kernel/contracts/reading_required.json`。
# CUMULATIVE-DELTA: 首版。⛔ 不建真实 topic/DB、⛔ 不作真实人授权证据、⛔ 不联网、⛔ 不跑 Node。
"""开/接会话读取义务的适用语义：target 与 sha 的定点核验。"""
from __future__ import annotations

import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
import sys  # noqa: E402
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402
from kernel.autoresearch import project_layout  # noqa: E402

TOPIC = 'fx-topic'
CONTRACT_REL = 'AutoDL实验/框架/contracts/reading_required.json'
OPEN_IDS = ['R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12']


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


class InstalledTopicScopeTests(unittest.TestCase):
    """真实安装件（`initialize_layout`）上的 `{topic}` 义务：正例 + 反例 + 后兼容。"""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory(prefix='reading_scope_')
        cls.base = Path(cls.tmp.name).resolve()
        cls.installed = cls.base / 'installed'
        cls.manifest = project_layout.initialize_layout(
            ROOT, cls.installed, ROOT / 'profiles' / 'agent-harness')

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def clone(self, name='clone'):
        target = self.base / name
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(self.installed, target)
        return target

    # -- fixture ---------------------------------------------------------
    def topic_dir(self, ws):
        return ws / 'AutoDL实验' / '实验分析' / 'topics' / TOPIC

    def write_topic_materials(self, ws):
        """合成专题材料（纯读取检查；⛔ 不是真实研究 topic，⛔ 不是授权证据）。"""
        directory = self.topic_dir(ws)
        directory.mkdir(parents=True, exist_ok=True)
        (directory / 'TOPIC.md').write_text(
            f'# {TOPIC}\n\n## 1 最终目的\n合成目标（夹具）\n', encoding='utf-8', newline='\n')
        (directory / 'STATUS.md').write_text(
            f'# {TOPIC} · 研究现状\n\n## 2 一句话现状\n合成现状（夹具）\n', encoding='utf-8',
            newline='\n')

    def contract(self, ws):
        return json.loads((ws / CONTRACT_REL).read_text(encoding='utf-8'))

    def write_contract(self, ws, data):
        (ws / CONTRACT_REL).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n',
                                       encoding='utf-8')

    # -- 安装件：占位条目被改写成框架基准路径，布局校验不误判断链 -------------
    def test_installed_contract_rewrites_topic_paths_against_framework_base(self):
        data = self.contract(self.installed)
        by_id = {entry['id']: entry for entry in data['entries']}
        self.assertEqual('framework', data.get('path_base'))
        self.assertEqual('../实验分析/topics/{topic}/TOPIC.md', by_id['R10']['path'])
        self.assertEqual('../实验分析/topics/{topic}/STATUS.md', by_id['R11']['path'])
        self.assertEqual('../实验记录/EXPERIMENT_RULES.md', by_id['R12']['path'])
        self.assertEqual('open', by_id['R10']['phase'])
        self.assertEqual('open', by_id['R11']['phase'])
        self.assertEqual('open', by_id['R12']['phase'])
        self.assertEqual('full_document', by_id['R12']['scope'])
        self.assertEqual('open', by_id['R2']['phase'])
        self.assertEqual('open', by_id['R8']['phase'])
        # 回执里这两条路径确实被改写（不是原样 project/ 前缀）
        receipt = {entry['path']: entry for entry in self.manifest['files']}
        installed_entry = receipt[CONTRACT_REL]
        self.assertTrue(installed_entry['rewritten'])
        # 20 条 entries 全部按安装基准重写了路径（原 17 条 + R10/R11 专题占位 + R12 实验规则）
        self.assertEqual(20, installed_entry['json_paths_rewritten'])

    def test_layout_check_passes_before_any_topic_exists(self):
        """新建/安装时还没有专题实例 ⇒ ⛔ 不把 `{topic}` 判成断链；前缀目录必须已就位。"""
        result = project_layout.validate_layout(self.installed)
        self.assertTrue(result['ok'], result['errors'])
        self.assertEqual(1, result['reading_manifests'])
        # 20 条 entries（17 + R10/R11 + R12）都参与校验；其中专题占位条目只核前缀
        self.assertEqual(20, result['reading_paths_checked'])

    # -- 正例：缺专题材料拒；有材料则按当前专题 id 选中并回报真实 sha ---------
    def test_missing_topic_material_is_rejected_with_resolved_target(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.installed), TOPIC)
        self.assertEqual('reading-contract-path-invalid', caught.exception.code)
        self.assertIn(f'topics/{TOPIC}/TOPIC.md', caught.exception.reason)

    def test_required_set_and_targets_follow_the_installed_material(self):
        """inspect 层只证明：选中集合、`{topic}` 解析后的 **target 路径**、文件存在。

        ⛔ 不证明宿主已发出 `read`：真实读取判绿由 `test_topic_admission.Schema1ContractChainTests`
        与 `test_reading_contract_adapter` 的读取链承接。这里用**预先写入的 fixture 正文**与其
        预期 sha 证明解析到的确实是那份字节（不是同一路径自比）。
        """
        ws = self.clone('with-topic')
        self.write_topic_materials(ws)
        out = topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual(1, out['schema'])
        self.assertEqual('framework', out['path_base'])
        self.assertEqual('not-proven-vs-source-schema2-eight', out['equivalence'])
        self.assertEqual(OPEN_IDS, [item['id'] for item in out['required']])
        paths = [item['path'] for item in out['required']]
        self.assertEqual(f'AutoDL实验/实验分析/topics/{TOPIC}/TOPIC.md', paths[6])
        self.assertEqual(f'AutoDL实验/实验分析/topics/{TOPIC}/STATUS.md', paths[7])
        self.assertEqual('AutoDL实验/实验记录/EXPERIMENT_RULES.md', paths[8])
        # 唯一显式 tail 例外：专题现状页最近 200 行（沿用源 T1 收窄授权），其余仍是整份。
        self.assertEqual((True, None), (out['required'][6]['full'], out['required'][6]['tail_lines']))
        self.assertEqual((False, 200), (out['required'][7]['full'], out['required'][7]['tail_lines']))
        self.assertEqual((True, None), (out['required'][8]['full'], out['required'][8]['tail_lines']))
        for index, item in enumerate(out['required']):
            if index == 7:
                continue
            self.assertEqual((True, None), (item['full'], item['tail_lines']), item['id'])
        # 选中集合内的每条：解析结果落在本工作区且真实存在（路径解析层断言）
        for item in out['required']:
            with self.subTest(entry=item['id']):
                target = (ws / item['path']).resolve()
                self.assertTrue(target.is_relative_to(ws.resolve()), item['path'])
                self.assertTrue(target.is_file(), item['path'])
        # 已知 fixture 正文 → 预期 sha：解析到的目标必须就是写入的那份字节
        expected = {
            'TOPIC.md': hashlib.sha256(
                f'# {TOPIC}\n\n## 1 最终目的\n合成目标（夹具）\n'.encode('utf-8')).hexdigest(),
            'STATUS.md': hashlib.sha256(
                f'# {TOPIC} · 研究现状\n\n## 2 一句话现状\n合成现状（夹具）\n'.encode('utf-8')
            ).hexdigest(),
        }
        for name, digest in expected.items():
            target = ws / paths[6 if name == 'TOPIC.md' else 7]
            self.assertEqual(digest, sha256(target), name)
            self.assertEqual(sha256(self.topic_dir(ws) / name), digest, name)

    def test_gate_verifier_demands_topic_obligations(self):
        """义务核对层：判词里有前 6 条、缺 R10 ⇒ reading-incomplete（⛔ 不静默缩小分母）。"""
        ws = self.clone('gate-check')
        self.write_topic_materials(ws)
        entries = topic_admission._contract_entries(str(ws), TOPIC)
        required = [(entry['id'], entry['path']) for entry in entries]
        payload = {'entries': [{'id': entry['id'], 'path': entry['path'], 'state': 'GREEN'}
                               for entry in entries if entry['id'] != 'R10']}
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission._verify_complete_entries(payload, required)
        self.assertEqual('reading-incomplete', caught.exception.code)
        self.assertEqual(['R10'], caught.exception.detail['missing'])

    # -- 反例：坏占位符 / 坏前缀 -----------------------------------------
    def test_unknown_placeholder_is_rejected(self):
        ws = self.clone('bad-placeholder')
        data = self.contract(ws)
        for entry in data['entries']:
            if entry['id'] == 'R10':
                entry['path'] = 'project/AutoDL实验/实验分析/topics/{unknown}/TOPIC.md'
        self.write_contract(ws, data)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual('reading-contract-path-invalid', caught.exception.code)
        self.assertIn('未知占位符', caught.exception.reason)

    def test_missing_topic_prefix_directory_is_a_layout_error(self):
        ws = self.clone('bad-prefix')
        data = self.contract(ws)
        for entry in data['entries']:
            if entry['id'] == 'R10':
                entry['path'] = '../不存在/topics/{topic}/TOPIC.md'
        self.write_contract(ws, data)
        result = project_layout.validate_layout(ws)
        self.assertFalse(result['ok'])
        self.assertTrue(any('前缀目录不存在' in error for error in result['errors']),
                        result['errors'])

    def test_tail_exception_needs_explicit_scope(self):
        """tail 只能是**显式**例外：把 scope 改回 full_document 却留着 tail_lines ⇒ 拒。"""
        ws = self.clone('tail-without-scope')
        self.write_topic_materials(ws)
        data = self.contract(ws)
        for entry in data['entries']:
            if entry['id'] == 'R11':
                entry['scope'] = 'full_document'
        self.write_contract(ws, data)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        self.assertIn('tail_lines', caught.exception.reason)

    def test_unknown_scope_is_rejected(self):
        ws = self.clone('bad-scope')
        self.write_topic_materials(ws)
        data = self.contract(ws)
        for entry in data['entries']:
            if entry['id'] == 'R10':
                entry['scope'] = 'anchor_excerpt'
        self.write_contract(ws, data)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)

    def test_missing_scope_is_rejected(self):
        """旧严格口径不变：没有 tail 例外就必须显式 scope=full_document（缺/None 都拒）。"""
        ws = self.clone('missing-scope')
        self.write_topic_materials(ws)
        data = self.contract(ws)
        for entry in data['entries']:
            if entry['id'] == 'R10':
                entry.pop('scope', None)
        self.write_contract(ws, data)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        self.assertIn('scope', caught.exception.reason)

    # -- 后兼容：不带 `{topic}` 的本地合法契约行为不变 ---------------------
    def test_local_contract_without_topic_entries_keeps_old_selection(self):
        ws = self.base / 'legacy-local'
        if ws.exists():
            shutil.rmtree(ws)
        (ws / 'kernel' / 'contracts').mkdir(parents=True)
        for name in ('CONTRACT.md', 'plan.md'):
            shutil.copy2(ROOT / 'kernel' / 'contracts' / name, ws / 'kernel' / 'contracts' / name)
        (ws / 'kernel' / 'contracts' / 'reading_required.json').write_text(json.dumps({
            'schema': 1, 'path_base': 'workspace',
            'entries': [
                {'id': 'R1', 'role': 'researcher', 'phase': 'open',
                 'path': 'kernel/contracts/CONTRACT.md', 'anchor': '## 1 不变量',
                 'why': '夹具', 'scope': 'full_document'},
                {'id': 'R2', 'role': 'researcher', 'phase': 'open',
                 'path': 'kernel/contracts/plan.md', 'anchor': '## 8 写方案的顺序',
                 'why': '夹具', 'scope': 'full_document'},
            ]}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        out = topic_admission.inspect_required_reading(str(ws), TOPIC)
        self.assertEqual(['R1', 'R2'], [item['id'] for item in out['required']])
        self.assertEqual(['kernel/contracts/CONTRACT.md', 'kernel/contracts/plan.md'],
                         [item['path'] for item in out['required']])


if __name__ == '__main__':
    unittest.main()
