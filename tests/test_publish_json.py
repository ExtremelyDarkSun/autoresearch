# GENERATED-BY: DSH subagent（parent archive-author-13，r321 publish-json lane）
# LAST-EDIT: 2026-12-17 发布隐私检查。此前：2026-12-12 +08:00（首版：JSON 发布坏件修复的定点测试）
# PURPOSE: 只测 `tools/publish_from_kaggle.py` 的发布格式：`.json` 目标**不加**来源头、目标字节等同源、
#          `json.loads` 必须成功；文本/Markdown 来源头保持既有行为；坏 JSON 与凭证命中都是**整批零写**。
# ORIGIN: 被测件 `tools/publish_from_kaggle.py`；夹具全在系统临时目录。
#          ⛔ 不读真实 Kaggle 工作区、⛔ 不碰 `docs/from-kaggle`、⛔ 不读凭证值、⛔ 不联网、⛔ 不连平台。
# LAST-EDIT: 2026-12-12 r490：五类目标碰撞，包括尾部空格/句点，实际发布与 dry-run 都拒绝且保留既有目标。
# CUMULATIVE-DELTA: 验证整批拒绝和清单脱敏。此前：r489-r490：名称碰撞子测试；原 11 个测试方法数量不变，保留全部 JSON/凭证断言。
# PREVIOUS-CUMULATIVE-DELTA: 首版。判据是「可解析 + 结构与源一致 + 目标字节等同源 + manifest 记 source sha256/bytes」；
#          ⛔ 不声明静态检查全绿，⛔ 不改历史 artifact/manifest，⛔ 不扩默认白名单。
"""publish_from_kaggle 的 JSON 发布格式定点测试。"""
from __future__ import annotations

import hashlib
import json
import pathlib
import shutil
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(ROOT / 'tools') not in sys.path:
    sys.path.insert(0, str(ROOT / 'tools'))

import publish_from_kaggle  # noqa: E402

SAMPLE = {'summary': {'tasks': 3, 'passed': 2, 'failed': 1},
          'rows': [{'task': 't1', 'ok': True}, {'task': 't2', 'ok': False}],
          'note': '合成夹具（⛔ 不是真实读数）'}
MARKDOWN = '# 合成说明\n\n- 这条是夹具正文；⛔ 不是真实发布内容。\n'
SECRET_TEXT = 'key: KGAT_abcdefghijklmnop123456'


class PublishJsonTests(unittest.TestCase):
    """每个用例一个临时 src/dest；⛔ 不读真实工作区。"""

    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp(prefix='publish_json_'))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.src = self.tmp / 'src'
        self.src.mkdir()
        self.dest = self.tmp / 'dest'

    def test_private_exports_are_rejected_before_any_write(self):
        from uuid import UUID
        self.write('safe.md', MARKDOWN)
        for value in ['session-' + UUID(int=3).hex[:12], 'session-' + str(UUID(int=3))[:8], 'session-' + str(UUID(int=3)), 'C:' + chr(92) + 'Users' + chr(92) + 'Administrator']:
            self.write('private.json', json.dumps({'path': value}))
            for dry in (True, False):
                with self.assertRaises(SystemExit):
                    publish_from_kaggle.publish(self.src, self.dest, ['safe.md', 'private.json'], dry_run=dry)
                self.assertFalse(self.dest.exists())
        result = publish_from_kaggle.publish(self.src, self.dest, ['safe.md'])
        self.assertEqual(result['source_root'], '<source-workspace>')
        self.assertNotIn(str(self.src), str(json.loads((self.dest / 'MANIFEST.json').read_bytes())))

    def write(self, rel, text, *, path=None):
        target = (path or self.src) / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding='utf-8', newline='\n')
        return target

    def publish(self, files, **kwargs):
        return publish_from_kaggle.publish(self.src, self.dest, files=files, **kwargs)

    # -- 正例：JSON 保持可解析数据 --------------------------------------
    def test_json_target_is_parseable_and_structurally_equal_to_source(self):
        source = self.write('sample.json', json.dumps(SAMPLE, ensure_ascii=False, indent=2) + '\n')
        manifest = self.publish(('sample.json',))
        target = self.dest / 'sample.json'
        raw = target.read_text(encoding='utf-8')
        self.assertNotIn('<!--', raw, '⛔ JSON 目标不能带 HTML 来源头')
        self.assertEqual(json.loads(raw), json.loads(source.read_text(encoding='utf-8')))
        self.assertEqual([entry['to'] for entry in manifest['files']], ['sample.json'])

    def test_json_target_bytes_equal_source_bytes(self):
        """JSON 按源字节原样写：不前置头、也不改换行（文本/Markdown 才走既有 LF 归一）。"""
        source = self.write('sample.json', json.dumps(SAMPLE, ensure_ascii=False, indent=2) + '\n')
        self.publish(('sample.json',))
        self.assertEqual(source.read_bytes(), (self.dest / 'sample.json').read_bytes())

    def test_manifest_records_source_sha256_and_bytes(self):
        source = self.write('sample.json', json.dumps(SAMPLE, ensure_ascii=False) + '\n')
        manifest = self.publish(('sample.json',))
        entry = manifest['files'][0]
        raw = source.read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), entry['sha256'],
                         'MANIFEST 的 sha256 必须是**源**字节的')
        self.assertEqual(len(raw), entry['bytes'])
        # 目标可核：它自身解析出的结构等同源（sha 是源的，目标字节等同源 ⇒ 两者可对）
        self.assertEqual(entry['bytes'], len((self.dest / entry['to']).read_bytes()))
        on_disk = json.loads((self.dest / 'MANIFEST.json').read_text(encoding='utf-8'))
        self.assertEqual(entry['sha256'], on_disk['files'][0]['sha256'])

    # -- 兼容：Markdown 来源头不变 ---------------------------------------
    def test_markdown_header_is_still_added(self):
        source = self.write('notes.md', MARKDOWN)
        self.publish(('notes.md',))
        target = (self.dest / 'notes.md').read_text(encoding='utf-8')
        self.assertTrue(target.startswith('<!-- 来源：Kaggle 工作区 `notes.md`\n'), target[:80])
        self.assertIn('凭证扫描已通过 -->', target)
        self.assertIn(MARKDOWN.strip().splitlines()[0], target)
        self.assertNotEqual(source.read_text(encoding='utf-8'), target,
                            '文本目标仍带来源头（与首版一致）')

    def test_mixed_batch_keeps_both_formats(self):
        self.write('notes.md', MARKDOWN)
        self.write('sample.json', json.dumps(SAMPLE, ensure_ascii=False) + '\n')
        manifest = self.publish(('notes.md', 'sample.json'))
        self.assertEqual(['notes.md', 'sample.json'], [entry['from'] for entry in manifest['files']])
        self.assertTrue((self.dest / 'notes.md').read_text(encoding='utf-8')
                        .startswith('<!-- 来源：Kaggle 工作区'))
        self.assertEqual(json.loads((self.dest / 'sample.json').read_text(encoding='utf-8')), SAMPLE)
        for index, files in enumerate((('a/b.md', 'a__b.md'), ('Note.md', 'note.md'), ('MANIFEST.json',), ('name.md ', 'name.md'), ('MANIFEST.json.',))):
            with self.subTest(collision=files):
                for rel in files:
                    self.write(rel, '{}' if rel.lower().endswith('.json') else '# distinct source: ' + rel + '\n')
                self.dest = self.tmp / ('collision-' + str(index))
                with self.assertRaises(SystemExit) as caught:
                    self.publish(files)
                self.assertIn('目标文件名冲突', str(caught.exception))
                self.assertFalse(self.dest.exists(), '目标冲突必须在任何 mkdir/write 前拒绝')
                with self.assertRaises(SystemExit):
                    self.publish(files, dry_run=True)
                self.assertFalse(self.dest.exists(), 'dry-run 同样拒绝冲突且零写')
                self.dest.mkdir()
                sentinel = self.dest / 'sentinel.txt'
                sentinel.write_text('unchanged', encoding='utf-8')
                with self.assertRaises(SystemExit):
                    self.publish(files)
                self.assertEqual(['sentinel.txt'], sorted(p.name for p in self.dest.iterdir()))
                self.assertEqual('unchanged', sentinel.read_text(encoding='utf-8'))

    # -- 反例：坏 JSON 整批零写 ------------------------------------------
    def test_invalid_json_aborts_whole_batch_before_any_write(self):
        self.write('good.md', MARKDOWN)
        self.write('bad.json', '{"ok": true,  INVALID-MARKER-TEXT')
        with self.assertRaises(SystemExit) as caught:
            self.publish(('good.md', 'bad.json'))
        message = str(caught.exception)
        self.assertIn('bad.json', message)
        self.assertIn('JSON 解析失败', message)
        self.assertNotIn('INVALID-MARKER-TEXT', message, '⛔ 解析异常不回显正文')
        self.assertFalse(self.dest.exists(), '坏 JSON ⇒ 连 dest 目录都不建（整批零写）')

    def test_invalid_json_does_not_touch_existing_dest(self):
        self.write('bad.json', '[1, 2,, 3]')
        self.dest.mkdir()
        sentinel = self.dest / 'sentinel.txt'
        sentinel.write_text('既有文件\n', encoding='utf-8')
        with self.assertRaises(SystemExit):
            self.publish(('bad.json',))
        self.assertEqual(['sentinel.txt'], sorted(item.name for item in self.dest.iterdir()))
        self.assertEqual('既有文件\n', sentinel.read_text(encoding='utf-8'))

    def test_empty_json_is_refused_not_published(self):
        self.write('empty.json', '')
        with self.assertRaises(SystemExit) as caught:
            self.publish(('empty.json',))
        self.assertIn('JSON 解析失败', str(caught.exception))
        self.assertFalse(self.dest.exists())

    def test_non_finite_constants_are_rejected_as_non_standard_json(self):
        """`NaN` / `Infinity` / `-Infinity` 是 Python 扩展、不是标准 JSON ⇒ 与坏 JSON 同样整批零写。"""
        for literal in ('NaN', 'Infinity', '-Infinity'):
            with self.subTest(literal=literal):
                self.dest = self.tmp / ('dest-' + literal.lstrip('-'))
                self.write('good.md', MARKDOWN)
                self.write('finite.json',
                           f'{{"score": {literal}, "note": "ECHO-MARKER-NOT-TO-PRINT"}}')
                with self.assertRaises(SystemExit) as caught:
                    self.publish(('good.md', 'finite.json'))
                message = str(caught.exception)
                self.assertIn('finite.json', message)
                self.assertIn('不是标准 JSON', message)
                self.assertNotIn('ECHO-MARKER-NOT-TO-PRINT', message, '⛔ 不回显正文')
                self.assertFalse(self.dest.exists(), '非有限数字 ⇒ 整批零写')

    # -- 反例：凭证闸仍然 fail-closed ------------------------------------
    def test_secret_hit_still_refuses_and_writes_nothing(self):
        self.write('good.md', MARKDOWN)
        self.write('leaky.json', SECRET_TEXT)
        with self.assertRaises(SystemExit) as caught:
            self.publish(('good.md', 'leaky.json'))
        message = str(caught.exception)
        self.assertIn('拒绝发布', message)
        self.assertNotIn('KGAT_abcdefghijklmnop123456', message, '⛔ 不回显凭证正文')
        self.assertFalse(self.dest.exists(), '凭证命中 ⇒ 整批零写')

    def test_bad_json_after_secret_still_reports_secret_first(self):
        """顺序：先全扫凭证，再做 JSON 预检 —— 真凭证优先 fail-closed。"""
        self.write('leaky.json', json.dumps({'k': SECRET_TEXT}))
        self.write('bad.json', '{oops')
        with self.assertRaises(SystemExit) as caught:
            self.publish(('leaky.json', 'bad.json'))
        self.assertIn('命中疑似凭证模式', str(caught.exception))
        self.assertFalse(self.dest.exists())


if __name__ == '__main__':
    unittest.main()
