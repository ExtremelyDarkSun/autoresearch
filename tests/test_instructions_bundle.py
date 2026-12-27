# GENERATED-BY: DSH subagent（parent session-<redacted>，align-r281-clean-repro）
# LAST-EDIT: 2026-12-12（通用无专题指令包：{topic} 义务 defer、tail 只取末尾 N、complete 不冒充 deferred）
# PURPOSE: 定点测试 `kernel/autoresearch/context.py` 的通用指令包接口：`research.py instructions`
#          在**不绑定专题**时必须成功，并在 `deferred` 里明确声明专题专属义务（R10/R11）；
#          `verify_injection` 的 `complete` 不得让人以为 deferred 已被包含。
# ORIGIN: 被测件 context.py（生产 bundle 逻辑）+ topic_admission 的 scope/占位符规范。
# CUMULATIVE-DELTA: 首版。⛔ 不建真实 topic/DB、⛔ 不联网、⛔ 不当宿主已读证据。
"""通用无专题指令包的定点测试。"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import kernel.autoresearch.context as context  # noqa: E402

PROFILE = ROOT / 'profiles' / 'agent-harness'


class GenericBundleTests(unittest.TestCase):
    def test_cli_instructions_succeeds_with_deferred_topic_obligations(self):
        proc = subprocess.run(
            [sys.executable, '-X', 'utf8', '-B', 'research.py', 'instructions'],
            cwd=str(ROOT), capture_output=True, text=True, encoding='utf-8', errors='replace')
        self.assertEqual(0, proc.returncode, proc.stderr[-800:])
        manifest = json.loads(proc.stdout)
        deferred = {item['id']: item for item in manifest['deferred']}
        self.assertEqual(['R10', 'R11'], [item['id'] for item in manifest['deferred']])
        self.assertEqual('tail_lines', deferred['R11']['scope'])
        self.assertEqual(200, deferred['R11']['tail_lines'])
        self.assertTrue(all('{topic}' not in item['source'] for item in manifest['documents']))
        # ⛔ 不生成字面 {topic} 路径、不编造专题目标正文
        self.assertFalse(any('{topic}' in (item.get('content') or '')[:200]
                             for item in manifest['documents']))
        self.assertIn('接手具体专题', manifest['deferred_note'])

    def test_verify_injection_does_not_claim_deferred_included(self):
        manifest = context.instruction_manifest(ROOT, PROFILE)
        bundle = context.render_bundle(manifest)
        result = context.verify_injection(manifest, bundle)
        self.assertTrue(result['complete'])
        self.assertEqual(['R10', 'R11'], result['deferred_pending'])
        self.assertIs(False, result['complete_includes_deferred'])
        self.assertIn('没被检查', result['deferred_note'])
        # deferred 不出现在 documents 里（没有被当成本包正文）
        self.assertFalse(any('topics/{topic}' in item['source'] for item in manifest['documents']))

    def test_static_bundle_inputs_are_still_fully_included(self):
        """旧兼容：根入口/主 session 指令/读取政策/机读清单本身仍整份在包里（⛔ 不被清单去重掉）。"""
        manifest = context.instruction_manifest(ROOT, PROFILE)
        by_source = {item['source']: item for item in manifest['documents']}
        for relative in ('AGENTS.md', 'kernel/instructions/main_session.md',
                         'kernel/contracts/reading_policy.md',
                         'kernel/contracts/reading_required.json'):
            with self.subTest(source=relative):
                document = by_source[relative]
                self.assertEqual('full_document', document['scope'])
                self.assertEqual((ROOT / relative).read_text(encoding='utf-8'),
                                 document['content'])
        bundle = context.render_bundle(manifest)
        self.assertTrue(context.verify_injection(manifest, bundle)['complete'])
        self.assertFalse(context.verify_injection(
            manifest, bundle.replace(by_source['AGENTS.md']['content'], ''))['complete'])


class ScopeAndTailTests(unittest.TestCase):
    """用临时 root + 假 profile 只测 context 层的清单形态处理（不读真实仓库）。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='instructions_bundle_')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        (self.root / 'kernel' / 'instructions').mkdir(parents=True)
        (self.root / 'kernel' / 'contracts').mkdir(parents=True)
        (self.root / 'AGENTS.md').write_text('# 入口\n', encoding='utf-8')
        (self.root / 'kernel' / 'instructions' / 'x.md').write_text('# 指令\n', encoding='utf-8')
        self.profile = {'id': 'unit', '_profile_dir': str(self.root), 'instructions': {'required': []}}
        self.patch = mock.patch.multiple(context, load_profile=mock.Mock(return_value=self.profile),
                                         validate_profile=mock.Mock(return_value=[]))
        self.patch.start()
        self.addCleanup(self.patch.stop)

    def contract(self, entries):
        path = self.root / 'kernel' / 'contracts' / 'reading_required.json'
        path.write_text(json.dumps({'schema': 1, 'entries': entries}, ensure_ascii=False),
                        encoding='utf-8')
        return path

    def test_tail_entry_reads_only_last_lines_but_full_entry_stays_full(self):
        body = '\n'.join(f'第 {index:03d} 行' for index in range(1, 251)) + '\n'
        doc = self.root / 'kernel' / 'contracts' / 'status.md'
        doc.write_text(body, encoding='utf-8')
        full_doc = self.root / 'kernel' / 'contracts' / 'full.md'
        full_doc.write_text(body, encoding='utf-8')
        self.contract([
            {'id': 'R1', 'role': 'researcher', 'phase': 'open',
             'path': 'kernel/contracts/status.md', 'anchor': '第 001 行',
             'why': '夹具', 'scope': 'tail_lines', 'tail_lines': 200},
            {'id': 'R2', 'role': 'researcher', 'phase': 'open',
             'path': 'kernel/contracts/full.md', 'anchor': '第 001 行',
             'why': '夹具', 'scope': 'full_document'},
        ])
        manifest = context.instruction_manifest(self.root, PROFILE)
        by_id = {item['source']: item for item in manifest['documents']}
        rows = [item for item in manifest['documents'] if item['source'] == 'kernel/contracts/status.md']
        self.assertEqual(1, len(rows), '静态包与清单同一路径必须去重为一份')
        tail = rows[0]
        self.assertEqual('tail_lines', tail['scope'])
        self.assertEqual(200, tail['tail_lines'])
        self.assertEqual('第 051 行', tail['content'].splitlines()[0])
        self.assertEqual('第 250 行', tail['content'].splitlines()[-1])
        self.assertEqual(len(body.splitlines()), len(by_id['kernel/contracts/full.md']['content'].splitlines()))
        self.assertEqual('full_document', by_id['kernel/contracts/full.md']['scope'])

    def test_unknown_scope_and_placeholder_are_rejected(self):
        doc = self.root / 'kernel' / 'contracts' / 'a.md'
        doc.write_text('正文\n', encoding='utf-8')
        self.contract([{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                        'path': 'kernel/contracts/a.md', 'why': '夹具', 'scope': 'anchor_excerpt'}])
        with self.assertRaises(ValueError):
            context.instruction_manifest(self.root, PROFILE)
        self.contract([{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                        'path': 'kernel/contracts/{unknown}.md', 'why': '夹具',
                        'scope': 'full_document'}])
        with self.assertRaises(ValueError):
            context.instruction_manifest(self.root, PROFILE)

    def test_tail_without_explicit_scope_is_rejected(self):
        doc = self.root / 'kernel' / 'contracts' / 'a.md'
        doc.write_text('正文\n', encoding='utf-8')
        self.contract([{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                        'path': 'kernel/contracts/a.md', 'why': '夹具',
                        'scope': 'full_document', 'tail_lines': 200}])
        with self.assertRaises(ValueError):
            context.instruction_manifest(self.root, PROFILE)


if __name__ == '__main__':
    unittest.main()
