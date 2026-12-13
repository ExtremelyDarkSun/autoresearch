# GENERATED-BY: DSH subagent（reading-round12 读取证据组件测试，2026-12-07 11:55 +08:00）
# LAST-EDIT: 2026-12-07 11:55 +08:00（`Get-Date` 实测；首版）。
# PURPOSE: 只测 `kernel/autoresearch/reading_evidence.py` 这一件只读组件：raw rows + 显式绝对
#          workspace_root + 显式 obligations ⇒ 三态判词。守住「请求 ≠ 证据」「只认当前正文逐行
#          命中」「同 callId 多副本并集」「seeded/fork 双边 cut」「tail-200 例外」「越界与坏形态
#          硬失败」「多 workspace 不互相污染」，并跑一条**真实 Node 解压**的临时 zstd（不 mock
#          decoder，复用既有 `DSHHost._decode`）。
# ORIGIN: 被测件 `kernel/autoresearch/reading_evidence.py`；判据来源原闸
#          `AutoDL实验/框架/code/gates/gate_reading.py`（L0-L2 + `judge()`/`render()`）与口径正文
#          `AutoDL实验/框架/contracts/reading.md`；fixture/压缩 helper 复用
#          `tests/test_native_goal_evidence.py`（只 import 函数/常量，⛔ 不 import TestCase 类）。
# CUMULATIVE-DELTA: 首版 16 条。全部合成 rows + 临时目录里的合成文档；⛔ 不读真实 `~/.dsh` /
#          真实会话 / 真实 DB / profile / ws；⛔ 不调 SDK / 网络；⛔ 不改产品、契约或文档。
#          ⚠️ 真 Node 那一条用的是**临时自造**的压缩日志，只证明「raw rows 能过组件」，
#          不证明真实宿主日志上的行为。
"""读取证据组件（reading_evidence）的离线测试。"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for entry in (ROOT, TESTS):
    if str(entry) not in sys.path:
        sys.path.insert(0, str(entry))

from kernel.autoresearch import reading_evidence as r  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402

#: 只复用 fixture 的压缩 helper 常量；⛔ 不 import 其 TestCase 类（否则会重复跑别人的用例）。
import test_native_goal_evidence as native_fixture  # noqa: E402

SESSION = '11111111-1111-4111-8111-111111111111'


def header(*, seeded=False) -> dict:
    return {'type': 'session', 'version': 4, 'id': SESSION, 'createdAt': 1,
            'cwd': '/synthetic/ws', 'isSeeded': seeded, 'delegationDepth': 0}


def call(seq, cid, path, *, offset=1, limit=r.READ_DEFAULT_LIMIT, name='read', time_ms=1_000):
    return {'type': 'tool/call', 'seq': seq, 'time': time_ms, 'data': {
        'name': name, 'callId': cid,
        'arguments': json.dumps({'file_path': path, 'offset': offset, 'limit': limit}),
        'turn': 1, 'step': 1}}


def result(seq, cid, text, *, time_ms=1_001, is_error=False):
    return {'type': 'tool/result', 'seq': seq, 'time': time_ms, 'data': {
        'turn': 1, 'step': 1, 'message': {
            'role': 'tool', 'toolCallId': cid,
            'source': {'kind': 'tool', 'callId': cid},
            'content': [{'type': 'text', 'text': text}], 'isError': is_error}}}


def end_seed(seq, *, inherited=True):
    return {'type': 'session/end-seed', 'seq': seq, 'time': 2,
            'data': {'inherited': True} if inherited else {}}


def rows(*items, seeded=False) -> list:
    return [header(seeded=seeded)] + list(items)


def numbered(lines: list[str], start: int = 1) -> str:
    return '\n'.join(f'{start + i}: {text}' for i, text in enumerate(lines))


class ReadingFixture(unittest.TestCase):
    """临时 workspace：显式绝对 root + 合成文档；每例独立目录。"""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='reading_evidence_')
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.ws = self.base / 'ws'
        (self.ws / 'docs').mkdir(parents=True)
        self.full = ['alpha 甲', 'beta 乙', 'gamma 丙', 'delta 丁', 'epsilon 戊', 'zeta 己']
        (self.ws / 'docs' / 'full.md').write_text(
            '\n'.join(self.full) + '\n', encoding='utf-8', newline='\n')
        self.tail = [f'line-{i:03d} 内容' for i in range(1, 261)]
        (self.ws / 'docs' / 'tail.md').write_text(
            '\n'.join(self.tail) + '\n', encoding='utf-8', newline='\n')
        (self.ws / 'docs' / 'empty.md').write_text('', encoding='utf-8')
        (self.base / 'outside').mkdir()
        self.outside = self.base / 'outside' / 'secret.md'
        self.outside.write_text('外部正文\n', encoding='utf-8')

    # ── 义务 / 求值 ─────────────────────────────────────────────────────

    def full_obligation(self, path='docs/full.md', eid='F1') -> dict:
        return {'id': eid, 'path': path, 'full': True, 'why': '合成必读'}

    def evaluate(self, rows_value, obligations, **kw):
        return r.evaluate(rows_value, obligations, workspace_root=self.ws, **kw)

    def state(self, rows_value, obligations, **kw) -> str:
        return self.evaluate(rows_value, obligations, **kw)['entries'][0]['state']


class FullDocumentTests(ReadingFixture):
    def test_current_text_full_coverage_is_green(self):
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(self.full))),
            [self.full_obligation()])
        self.assertEqual('GREEN', data['verdict'])
        entry = data['entries'][0]
        self.assertEqual('GREEN', entry['state'])
        self.assertEqual([1, 6], entry['range'])
        self.assertEqual(6, entry['lines_matched'])
        self.assertEqual(6, entry['lines'])
        self.assertEqual(1, entry['reads'])
        self.assertTrue(data['not_admission'])
        self.assertEqual(str(self.ws.resolve()), data['workspace_root'])

    def test_request_covers_file_but_result_does_not_is_not_evidence(self):
        """⛔ 请求 offset/limit 覆盖整份 ≠ 读到：证据只认返回正文里的行。"""
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md', offset=1, limit=2000),
                 result(3, 'c1', numbered(self.full[:2]))),
            [self.full_obligation()])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual('RED', data['verdict'])
        self.assertEqual(4, entry['lines_missing'])
        self.assertIn('行号没盖住整份', entry['reason'])

    def test_same_length_replacement_is_rejected(self):
        replaced = list(self.full)
        replaced[2] = 'GAMMA 丙'  # 同长度换字：行号与行数都对不上正文
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(replaced))),
            [self.full_obligation()])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual(1, entry['lines_mismatched'])
        self.assertIn('正文与当前版本不一致', entry['reason'])

    def test_duplicate_result_copies_are_unioned(self):
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md'),
                 result(3, 'c1', numbered(self.full[:3]), time_ms=1_001),
                 result(4, 'c1', numbered(self.full[3:], start=4), time_ms=1_002)),
            [self.full_obligation()])
        entry = data['entries'][0]
        self.assertEqual('GREEN', entry['state'])
        self.assertEqual(2, entry['result_parts'])
        self.assertEqual(6, entry['lines_matched'])

    def test_middle_pruned_copy_is_partial_and_counted(self):
        text = numbered(self.full[:2]) + '\n[... tool result middle pruned ...]\n' + numbered(
            [self.full[3]], start=4)
        data = self.evaluate(rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', text)),
                             [self.full_obligation()])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual(1, entry['truncated_reads'])
        self.assertEqual(3, entry['lines_missing'])  # 只剩 1,2,4 ⇒ 缺 3,5,6

    def test_capped_single_line_is_not_verifiable(self):
        # 真实工具的裁剪标记出现在**接近该行上限**的位置：造一条 2100 字符的行，返回里前 2000 字符 + 后缀。
        long_line = 'x' * 2100
        (self.ws / 'docs' / 'long.md').write_text(long_line + '\n短行\n', encoding='utf-8',
                                                 newline='\n')
        text = f'1: {"x" * 2000} (line truncated to 2000 chars)\n2: 短行'
        data = self.evaluate(rows(call(2, 'c1', 'docs/long.md'), result(3, 'c1', text)),
                             [{'id': 'L1', 'path': 'docs/long.md', 'full': True, 'why': '长行'}])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual(1, entry['capped_lines'])
        self.assertIn('单行被截', entry['reason'])

    def test_missing_result_for_call_is_unverified_not_green(self):
        """原闸口径：调用在、返回缺 ⇒ 不是 MISSING 而是不可核（unverified）+ 行号没盖住。"""
        data = self.evaluate(rows(call(2, 'c1', 'docs/full.md')), [self.full_obligation()])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual(1, entry['unverified_reads'])
        self.assertEqual('RED', data['verdict'])


class TailLinesTests(ReadingFixture):
    def test_tail_200_reads_only_the_last_200_lines(self):
        obligation = {'id': 'T1', 'path': 'docs/tail.md', 'tail_lines': 200, 'why': 'STATUS 尾 200'}
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/tail.md', offset=61, limit=200),
                 result(3, 'c1', numbered(self.tail[60:], start=61))),
            [obligation])
        entry = data['entries'][0]
        self.assertEqual('GREEN', entry['state'])
        self.assertEqual([61, 260], entry['range'])
        self.assertEqual(200, entry['lines'])
        self.assertEqual(260, entry['file_lines'])
        self.assertEqual('末尾 200 行', r._where(entry).split('（')[0])

    def test_tail_200_does_not_accept_the_head_of_the_file(self):
        obligation = {'id': 'T1', 'path': 'docs/tail.md', 'tail_lines': 200, 'why': 'STATUS 尾 200'}
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/tail.md', offset=1, limit=200),
                 result(3, 'c1', numbered(self.tail[:200]))),
            [obligation])
        self.assertEqual('PARTIAL', data['entries'][0]['state'])

    def test_tail_lines_larger_than_file_means_whole_file(self):
        obligation = {'id': 'S1', 'path': 'docs/full.md', 'tail_lines': 200, 'why': '短文件'}
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(self.full))),
            [obligation])
        self.assertEqual('GREEN', data['entries'][0]['state'])
        self.assertEqual([1, 6], data['entries'][0]['range'])


class HardFailureTests(ReadingFixture):
    def test_empty_or_malformed_obligations_are_unreadable(self):
        bad_cases = {
            'empty-list': [],
            'not-a-list': {'entries': []},
            'entry-not-object': ['docs/full.md'],
            'missing-id': [{'path': 'docs/full.md', 'full': True}],
            'dup-id': [self.full_obligation(), self.full_obligation()],
            'missing-path': [{'id': 'X', 'full': True}],
            'both-forms': [{'id': 'X', 'path': 'docs/full.md', 'full': True, 'tail_lines': 3}],
            'neither-form': [{'id': 'X', 'path': 'docs/full.md'}],
            'anchor-only': [{'id': 'X', 'path': 'docs/full.md', 'anchor': '## 1'}],
            'tail-not-int': [{'id': 'X', 'path': 'docs/full.md', 'tail_lines': '3'}],
            'tail-zero': [{'id': 'X', 'path': 'docs/full.md', 'tail_lines': 0}],
            'unknown-key': [{'id': 'X', 'path': 'docs/full.md', 'full': True, 'scope': 'full_document'}],
        }
        for name, obligations in bad_cases.items():
            with self.subTest(case=name):
                with self.assertRaises(r.ReadingUnreadable):
                    self.evaluate(rows(), obligations)
                self.assertEqual('reading-unreadable', r.ReadingUnreadable('x').code)

    def test_missing_file_is_unreadable_not_green(self):
        with self.assertRaises(r.ReadingUnreadable) as caught:
            self.evaluate(rows(call(2, 'c1', 'docs/nope.md'),
                               result(3, 'c1', numbered(self.full))),
                          [self.full_obligation('docs/nope.md')])
        self.assertIn('不存在', caught.exception.message)

    def test_empty_file_is_unreadable(self):
        with self.assertRaises(r.ReadingUnreadable) as caught:
            self.evaluate(rows(call(2, 'c1', 'docs/empty.md'), result(3, 'c1', '1: x')),
                          [self.full_obligation('docs/empty.md')])
        self.assertIn('没有正文', caught.exception.message)

    def test_pretend_reads_of_other_tools_do_not_count(self):
        data = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md', name='grep'),
                 result(3, 'c1', numbered(self.full))),
            [self.full_obligation()])
        self.assertEqual('MISSING', data['entries'][0]['state'])
        self.assertEqual(0, data['entries'][0]['reads'])

    def test_escaping_paths_are_rejected(self):
        inside = str((self.ws / 'docs' / 'full.md').resolve())
        outside = str(self.outside.resolve())
        for candidate in (outside, '../outside/secret.md', '../outside/../outside/secret.md'):
            with self.subTest(path=candidate):
                with self.assertRaises(r.ReadingUnreadable) as caught:
                    r.normalize(candidate, self.ws)
                self.assertIn('越出工作区根', caught.exception.message)
        # 绝对路径在 root 内、以及反斜杠写法，都归一成同一个比较键。
        self.assertEqual('docs/full.md', r.normalize(inside, self.ws))
        self.assertEqual('docs/full.md', r.normalize('docs\\full.md', self.ws))

    def test_workspace_root_must_be_existing_absolute_directory(self):
        for candidate in ('ws', str(self.ws / 'docs' / 'full.md'), str(self.base / 'nope')):
            with self.subTest(root=candidate):
                with self.assertRaises(r.ReadingUnreadable):
                    r.normalize('docs/full.md', candidate)

    def test_module_has_no_mutable_path_globals(self):
        for name in ('REPO', 'DEFAULT_SESSIONS_ROOT', 'CONTRACT', 'SESSION_LOG'):
            with self.subTest(name=name):
                self.assertFalse(hasattr(r, name), f'reading_evidence 不应有模块级路径全局 {name}')
        source = Path(r.__file__).read_text(encoding='utf-8')
        self.assertNotIn('Path.home()', source)
        self.assertNotIn('parents[4]', source)
        self.assertNotIn('os.environ', source)


class SeededForkTests(ReadingFixture):
    def test_seeded_session_without_inherited_cut_is_unreadable(self):
        data = rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(self.full)),
                    end_seed(10, inherited=False), seeded=True)
        with self.assertRaises(r.ReadingUnreadable) as caught:
            self.evaluate(data, [self.full_obligation()])
        self.assertIn('缺 `session/end-seed`', caught.exception.message)

    def test_inherited_prefix_reads_are_ignored_on_both_sides(self):
        inherited = rows(
            call(2, 'parent', 'docs/full.md'), result(3, 'parent', numbered(self.full)),
            end_seed(10),
            call(11, 'own', 'docs/full.md', offset=1, limit=1),
            result(12, 'own', numbered(self.full[:1])),
            seeded=True)
        data = self.evaluate(inherited, [self.full_obligation()])
        self.assertTrue(data['seeded'])
        self.assertEqual(10, data['fork_cut'])
        self.assertEqual(1, data['inherited_reads_ignored'])
        entry = data['entries'][0]
        self.assertEqual('PARTIAL', entry['state'])  # 父会话的完整 read 不算本会话证据
        self.assertEqual(1, entry['reads'])

    def test_own_post_cut_full_read_is_green(self):
        data = rows(call(2, 'parent', 'docs/full.md'), result(3, 'parent', numbered(self.full)),
                    end_seed(10),
                    call(11, 'own', 'docs/full.md'), result(12, 'own', numbered(self.full)),
                    seeded=True)
        result_payload = self.evaluate(data, [self.full_obligation()])
        self.assertEqual('GREEN', result_payload['entries'][0]['state'])
        self.assertEqual(1, result_payload['inherited_reads_ignored'])

    def test_non_inherited_end_seed_is_not_a_cut(self):
        data = rows(call(2, 'own', 'docs/full.md'), result(3, 'own', numbered(self.full)),
                    end_seed(10, inherited=False), seeded=False)
        payload = self.evaluate(data, [self.full_obligation()])
        self.assertIsNone(payload['fork_cut'])
        self.assertEqual('GREEN', payload['entries'][0]['state'])


class MultiWorkspaceTests(ReadingFixture):
    def test_two_roots_do_not_pollute_each_other(self):
        other = self.base / 'ws2'
        (other / 'docs').mkdir(parents=True)
        other_lines = ['另一个 workspace 的第 1 行']
        (other / 'docs' / 'full.md').write_text(other_lines[0] + '\n', encoding='utf-8',
                                                newline='\n')
        obligation = [self.full_obligation()]
        first = r.evaluate(rows(call(2, 'a', 'docs/full.md'),
                                result(3, 'a', numbered(other_lines))),
                           obligation, workspace_root=other)
        second = r.evaluate(rows(call(4, 'b', 'docs/full.md'),
                                 result(5, 'b', numbered(self.full))),
                            obligation, workspace_root=self.ws)
        third = r.evaluate(rows(call(6, 'c', 'docs/full.md'),
                                result(7, 'c', numbered(other_lines))),
                           obligation, workspace_root=other)
        self.assertEqual('GREEN', first['verdict'])
        self.assertEqual('GREEN', second['verdict'])
        self.assertEqual('GREEN', third['verdict'])
        self.assertEqual([1, 1], first['entries'][0]['range'])
        self.assertEqual([1, 6], second['entries'][0]['range'])
        self.assertEqual(str(other.resolve()), first['workspace_root'])
        self.assertEqual(str(self.ws.resolve()), second['workspace_root'])

    def test_same_relative_path_wrong_root_is_not_green(self):
        other = self.base / 'ws2'
        (other / 'docs').mkdir(parents=True)
        (other / 'docs' / 'empty.md').write_text('', encoding='utf-8')
        with self.assertRaises(r.ReadingUnreadable):
            r.evaluate(rows(call(2, 'a', 'docs/empty.md'), result(3, 'a', '1: x')),
                       [self.full_obligation('docs/empty.md')], workspace_root=other)


class RenderAndPagePlanTests(ReadingFixture):
    def test_render_keeps_source_shape_and_gives_pages(self):
        obligation = [self.full_obligation()]
        missing = self.evaluate(rows(), obligation)
        text = r.render(missing['entries'], 'sess', 'researcher', 'open', 0)
        self.assertIn('READING=RED', text)
        self.assertIn('MISSING=1', text)
        self.assertIn('照抄：read  file_path="docs/full.md"  offset=1  limit=6', text)
        green = self.evaluate(
            rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(self.full))), obligation)
        self.assertIn('READING=GREEN', r.render(green['entries']))

    def test_page_plan_never_emits_limit_equal_to_whole_file(self):
        big = [f'line-{i:04d}' for i in range(1, 1201)]
        pages = r.page_plan('docs/big.md', 1, 1200, big)
        self.assertGreater(len(pages), 1)
        self.assertTrue(all(f'limit={1200}' not in cmd for cmd in pages))
        self.assertEqual(1, int(pages[0].split('offset=')[1].split()[0]))


class RealNodeDecodeTests(ReadingFixture):
    """真实 Node 解压链：临时 zstd（每记录一帧）→ `DSHHost._decode` → 组件判绿。

    ⚠️ 日志是**本次测试自己压的合成 rows**；它只证明「raw rows 能过组件」，
    不证明真实宿主会话日志上的行为。Node 缺失/不支持 Zstandard 时显式 skip。
    """

    def _node(self) -> str:
        candidates = [shutil.which('node'), r'C:\Program Files\nodejs\node.exe']
        node = next((item for item in candidates if item and Path(item).is_file()), None)
        if not node:
            self.skipTest('本机没有 Node.js，跳过真实解压链')
        probe = subprocess.run(
            [node, '-e',
             'process.exit(typeof require("node:zlib").zstdCompressSync === "function"'
             ' && typeof require("node:zlib").zstdDecompressSync === "function" ? 0 : 3)'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if probe.returncode != 0:
            self.skipTest(f'本机 Node.js 不支持 Zstandard（rc={probe.returncode}）')
        return node

    def test_raw_rows_from_real_zstd_decode_are_green(self):
        node = self._node()
        payload = rows(call(2, 'c1', 'docs/full.md'), result(3, 'c1', numbered(self.full)))
        source = self.base / 'rows.jsonl'
        source.write_text(
            '\n'.join(json.dumps(row, ensure_ascii=False) for row in payload) + '\n',
            encoding='utf-8', newline='\n')
        self.assertNotIn(b'\r', source.read_bytes())
        script = self.base / 'compress.cjs'
        script.write_text(native_fixture._COMPRESS_SCRIPT, encoding='utf-8')
        directory = self.base / 'trusted' / 'sessions' / 'project' / ('session-' + SESSION)
        directory.mkdir(parents=True)
        log = directory / 'session.v4.jsonl.zstd'
        error = self.base / 'compress.err.txt'
        with error.open('wb') as stream:
            done = subprocess.run([node, str(script), str(source), str(log)],
                                  stdin=subprocess.DEVNULL,
                                  stdout=subprocess.DEVNULL, stderr=stream)
        if done.returncode != 0:
            self.fail('临时 zstd 生成失败：' + error.read_text(encoding='utf-8',
                                                             errors='replace')[-500:])
        decoded = DSHHost(self.base / 'trusted', node=node)._decode(log)
        self.assertIsInstance(decoded, list)
        self.assertEqual(len(payload), len(decoded))
        data = r.evaluate(decoded, [self.full_obligation()], workspace_root=self.ws)
        self.assertEqual('GREEN', data['verdict'])
        self.assertEqual(6, data['entries'][0]['lines_matched'])
        self.assertEqual(3, data['rows'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
