# MIGRATED-R88: 2026-12-10 22:2x +08:00（r88 admission lane，本地，不推送）
#         从源参考仓 `C:\Program Files\agent\autoresearch\tests\test_source_reading_contract.py` 按字节复制：
#         源 sha256 = 6DF4D4C9D3068D1AB8027EBCD34D6210578BB12B3AA1CB5A1F6A395A404BDF9E；⛔ 未删改任何判据。
#         只读：源清单（`AutoDL实验/框架/contracts/reading_required.json`）按字节复制到临时 ws，
#         8 份正文全是 `synthetic fixture only` 合成短正文；⛔ 不读真实必读正文、⛔ 不写 F8/H20。
# GENERATED-BY: DSH subagent（source-reading-eight-round17，parent session-<redacted>，2026-12-07）
# LAST-EDIT: 2026-12-07（首版；只新增测试，不改任何产品/文档/源 oracle）
# PURPOSE: 只加工程验证：把**源 schema 2 的 8 条必读义务**（7 full + T1 tail_lines=200）按**实际字节**
#          复制到临时工作区，用真实 Node 解压的 v4 zstd 日志跑
#          `topic_admission.run_reading_gate`，逐项证明：
#          ① 8 条形状（R1/R2/R3/T1/R5/R6/R7/R8）在现有适配器里都能被真实 read 返回满足（GREEN）；
#          ② 缺掉其中任意一条 ⇒ RED（8 个子用例）；
#          ③ T1 只读 199 行 ⇒ RED；T1 读满 200 行但有 1 行**同长度错字** ⇒ RED；
#          ④ 7 份 full 文档任一被截断 ⇒ RED（7 个子用例）。
#          ⛔ 不改判据、不 mock 证据判词、不调用 `prepare_admission`/Topics 的新 DB 接口。
# ORIGIN: 被测件 `kernel/autoresearch/topic_admission.py` 的 `run_reading_gate`（真实只读验证器）、
#          `kernel/autoresearch/reading_evidence.py` 的 `evaluate/judge`；
#          源契约 `C:\Program Files\agent\kaggle_competition\AutoDL实验\框架\contracts\reading_required.json`
#          （schema 2、main/open、8 条；**只读**，本测试只复制字节，不读其中任何真实必读正文）；
#          raw log fixture 复用 `tests/test_native_goal_evidence.py` 的纯函数
#          `header/raw_rows/call/result/_COMPRESS_SCRIPT`（⛔ 不 import 其 TestCase 类，避免重复发现）。
# CUMULATIVE-DELTA: 首版。临时目录 + 合成正文（每行都带 `synthetic fixture only` 标记）；
#          T1 合成 237 行，只读实际最后 200 行；7 份 full 合成短正文，读整份。
#          ⛔ 不碰真实 ws/DB/profile/~/.dsh/真实专题现状页；⛔ 不联网；⛔ 不写 F8/H20。
"""源 schema 2 八条义务的真实只读闸测试（临时 workspace + 真实 zstd/Node）。

这证明什么（实际覆盖）
----------------------
- 现有 `run_reading_gate` 适配器能按源 schema 2 的**条目形状**（7 条 `full: true` + T1
  `tail_lines: 200`、`{topic}` 以 `finetune` 替换、workspace 相对路径）逐条判绿：
  8 条 ID、契约 schema=2、role=main、phase=open、manifest 相对路径与 SHA、T1 区间 38..237
  （237 行文件的最后 200 行）都在判词里被核到。
- 覆盖判据是**真实 read 返回文本**逐行与当前文件比对：缺任何一条 ⇒ MISSING/RED；
  T1 少读 1 行（199 行）⇒ PARTIAL/RED；T1 读满 200 行但 1 行同长度错字 ⇒ PARTIAL/RED；
  7 份 full 任一截断 ⇒ PARTIAL/RED。
- 链路是真的：测试自己写 v4 raw rows → 每记录一帧 zstd → 真实 Node 解压 → `run_reading_gate`
  → `reading_evidence.evaluate`。

这不证明什么（明确不覆盖）
--------------------------
- ⛔ **不证明**源 schema 2 的 8 条与公开 schema 1 的 4 条（R1/R6/R7/R9）等价；两者义务集合不同，
  本测试只针对源 8 条形状，不据此写公开 4 条通过，也⛔ 不写 F8/H20。
- ⛔ 不证明真实专题现状页（源 `STATUS.md`）可读：本测试的 8 份文件都是临时工作区里的
  **合成正文**，每行都标 `synthetic fixture only`；`finetune` 只是 `{topic}` 的夹具替换值，
  这个 synthetic topic 只存在于临时 fixture，⛔ 不冒称人类新开的测试根会话。
- ⛔ 不调用 `prepare_admission` / Topics / 任何 DB 接口；不测准入 proof、不测原生 goal 观察。
- ⛔ 只证明 `run_reading_gate` 这一层；不证明真实宿主的 `~/.dsh` 日志、不证明真实人类 read。
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for entry in (ROOT, TESTS):
    if str(entry) not in sys.path:
        sys.path.insert(0, str(entry))

import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402
from kernel.autoresearch import native_goal_evidence as nge  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402

#: 只复用 raw rows / 压缩 helper 的**纯函数**；⛔ 不 import 其 TestCase 类。
import test_native_goal_evidence as native_fixture  # noqa: E402

SESSION = '11111111-1111-4111-8111-111111111111'
TOPIC = 'finetune'
CONTRACT_REL = 'AutoDL实验/框架/contracts/reading_required.json'

#: 源 schema 2 清单（只读）。本机没有源 oracle 时默认指向一个不存在的占位文件，
#: 相关用例按既有逻辑 skip；换机器时用环境变量 `SOURCE_READING_CONTRACT` 显式给绝对路径。
_RC_ENV = os.environ.get('SOURCE_READING_CONTRACT')
SOURCE_MANIFEST = (Path(_RC_ENV) if _RC_ENV
                   else Path(__file__).with_name('_source_reading_contract_not_provided.json'))

#: 源清单的 8 条 ID（顺序 = 清单顺序；⛔ 不重排成公开 schema 1 的 4 条）。
EXPECTED_IDS = ['R1', 'R2', 'R3', 'T1', 'R5', 'R6', 'R7', 'R8']
FULL_IDS = ['R1', 'R2', 'R3', 'R5', 'R6', 'R7', 'R8']
FULL_DOCS = {
    'R1': 'AutoDL实验/框架/CONTEXT_LOADING.md',
    'R2': 'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md',
    'R3': 'AutoDL实验/框架/TOPICS_RUNBOOK.md',
    'R5': 'AutoDL实验/实验记录/EXPERIMENT_RULES.md',
    'R6': 'AutoDL实验/框架/PLAN_AUTHORING.md',
    'R7': 'AutoDL实验/框架/LOOP_RUNBOOK.md',
    'R8': 'AutoDL实验/实验分析/MECHANISMS.md',
}
TAIL_DOC = 'AutoDL实验/实验分析/topics/finetune/STATUS.md'
TAIL_TOTAL = 237
TAIL_REQUIRED = 200
TAIL_START = TAIL_TOTAL - TAIL_REQUIRED + 1  # 38：最后 200 行的首行行号


def _node_bin():
    """真实 Node + Zstandard 可用才返回路径；缺失返回 None（调用方显式 skip）。"""
    node = shutil.which('node')
    if not node:
        return None
    probe = subprocess.run(
        [node, '-e',
         'process.exit(typeof require("node:zlib").zstdCompressSync === "function"'
         ' && typeof require("node:zlib").zstdDecompressSync === "function" ? 0 : 3)'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return node if probe.returncode == 0 else None


def _compress_rows(base, node, rows, target):
    """每记录一帧 zstd（多帧拼接，与真实日志形状一致）；源行强制纯 LF。"""
    source = Path(base) / 'rows.jsonl'
    source.write_text(
        '\n'.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n',
        encoding='utf-8', newline='\n')
    if b'\r' in source.read_bytes():
        raise AssertionError('fixture 源行必须是无 CR 的纯 LF')
    script = Path(base) / 'compress.cjs'
    script.write_text(native_fixture._COMPRESS_SCRIPT, encoding='utf-8')
    error = Path(base) / 'compress.err.txt'
    with error.open('wb') as stream:
        done = subprocess.run([node, str(script), str(source), str(target)],
                              stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL, stderr=stream)
    if done.returncode != 0:
        detail = error.read_text(encoding='utf-8', errors='replace')[-600:]
        raise AssertionError(f'zstd fixture 生成失败（rc={done.returncode}）：{detail}')


def _synthetic(entry_id, count):
    """合成正文：每行都显式标 `synthetic fixture only`，⛔ 不冒充任何真实文档正文。"""
    return [f'synthetic fixture only | {entry_id} line {index:03d} | 测试合成短正文'
            for index in range(1, count + 1)]


class SourceSchema2EightObligationsTests(unittest.TestCase):
    """临时 workspace + 临时可信根 + 真实 zstd/Node；只调用 `run_reading_gate` 与只读诊断。

    patch 只有一处：`native_goal_evidence._host` 指向**临时可信根**（`DSHHost(self.trusted)`）。
    本路径确实不需要 `DSH_SESSION_ID`（session 是显式参数）也不需要 `_current_entry_tokens`
    （那属于原生 goal 同步 shell 自锚，`run_reading_gate` 不经过它）——所以不额外 patch，
    避免把「没用到的东西」也 mock 掉。⛔ 不 mock `reading_evidence.evaluate` / `judge`。
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='source_reading_round17_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.ws = (self.base / 'ws').resolve()
        self.ws.mkdir()
        if not SOURCE_MANIFEST.is_file():
            self.skipTest(f'源 schema 2 清单不存在（只读 oracle 未提供）：{SOURCE_MANIFEST}')
        self.node = _node_bin()
        if not self.node:
            self.skipTest('本机没有可用 Node.js/Zstandard：跳过真实 zstd/Node 链（不是通过）')

        self.directory = (self.trusted / 'sessions' / 'project'
                          / ('session-' + SESSION))
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'

        # 1) 源契约按**实际字节**复制到临时 ws 的固定位置（⛔ 不编辑、不重新序列化）。
        self.source_bytes = SOURCE_MANIFEST.read_bytes()
        self.source_sha = hashlib.sha256(self.source_bytes).hexdigest()
        self.contract = self.ws / CONTRACT_REL
        self.contract.parent.mkdir(parents=True, exist_ok=True)
        self.contract.write_bytes(self.source_bytes)
        self.assertEqual(self.source_bytes, self.contract.read_bytes())

        # 2) 8 份合成正文：7 份 full 短正文；T1 237 行（只读最后 200 行）。
        self.docs = {}
        for entry_id in FULL_IDS:
            rel = FULL_DOCS[entry_id]
            self.docs[entry_id] = (rel, _synthetic(entry_id, 5))
        self.docs['T1'] = (TAIL_DOC, _synthetic('T1', TAIL_TOTAL))
        for entry_id in EXPECTED_IDS:
            rel, lines = self.docs[entry_id]
            path = self.ws / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')

        # 3) 唯一可信根（临时）：只换 host 工厂，不换判据。
        self.host_patch = mock.patch.object(
            nge, '_host', return_value=DSHHost(self.trusted, node=self.node))
        self.host_patch.start()
        self.addCleanup(self.host_patch.stop)

    # ── fixture：raw rows / 真实 read 返回 ────────────────────────────────

    def windows(self):
        """默认读取窗口：7 份 full = 整份；T1 = 实际最后 200 行（offset=38）。"""
        out = {}
        for entry_id in EXPECTED_IDS:
            rel, lines = self.docs[entry_id]
            if entry_id == 'T1':
                out[entry_id] = (TAIL_START, TAIL_REQUIRED, lines[-TAIL_REQUIRED:])
            else:
                out[entry_id] = (1, 2000, lines)
        return out

    def read_pair(self, *, seq, cid, rel, shown, offset, limit):
        text = '\n'.join(f'{offset + index}: {line}'
                         for index, line in enumerate(shown))
        return [
            native_fixture.call(
                seq, 'read', cid,
                {'file_path': str(self.ws / rel), 'offset': offset, 'limit': limit},
                time_ms=nge._now_ms() - 3_000),
            native_fixture.result(seq + 1, cid, text, time_ms=nge._now_ms() - 2_000),
        ]

    def pairs(self, windows):
        pairs = []
        seq = 100
        for entry_id in EXPECTED_IDS:
            if entry_id not in windows:
                continue
            offset, limit, shown = windows[entry_id]
            rel, _lines = self.docs[entry_id]
            pairs.extend(self.read_pair(seq=seq, cid='call-read-' + entry_id,
                                        rel=rel, shown=shown, offset=offset, limit=limit))
            seq += 2
        return pairs

    def rows(self, pairs):
        # 真实 raw rows 形状 + 本会话的 read call/result；read 的 seq 都大于既有事件。
        return list(native_fixture.raw_rows(
            header_value=native_fixture.header(cwd=str(self.ws), id=SESSION),
            shell_command='python source_reading_fixture.py --run')) + list(pairs)

    def gate(self, windows):
        _compress_rows(self.base, self.node, self.rows(self.pairs(windows)), self.log)
        return topic_admission.run_reading_gate(SESSION, TOPIC, str(self.ws))

    def denied(self, windows):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.gate(windows)
        self.assertEqual('reading-red', caught.exception.code, caught.exception.reason)
        self.assertIsNotNone(caught.exception.reading)
        return caught.exception.reading

    # ── 正例 ─────────────────────────────────────────────────────────────

    def test_source_manifest_bytes_and_all_eight_obligations_are_green(self):
        """源契约逐字节复制、8 条元数据正确、真实 read 全绿（非公开 4 条等价）。"""
        self.assertEqual(self.source_bytes, self.contract.read_bytes())
        self.assertEqual(self.source_sha, hashlib.sha256(self.contract.read_bytes()).hexdigest())

        out = topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual(2, out['schema'])
        self.assertEqual('main', out['role'])
        self.assertEqual('open', out['phase'])
        self.assertEqual('workspace', out['path_base'])
        self.assertEqual(CONTRACT_REL, out['manifest'])
        self.assertEqual(self.source_sha, out['manifest_sha256'])
        self.assertEqual(EXPECTED_IDS, [item['id'] for item in out['required']])
        self.assertEqual([self.docs[entry_id][0] for entry_id in EXPECTED_IDS],
                         [item['path'] for item in out['required']])
        for item in out['required']:
            if item['id'] == 'T1':
                self.assertIs(False, item['full'])
                self.assertEqual(TAIL_REQUIRED, item['tail_lines'])
            else:
                self.assertIs(True, item['full'])
                self.assertIsNone(item['tail_lines'])

        payload = self.gate(self.windows())
        self.assertEqual('GREEN', payload['verdict'])
        self.assertIs(True, payload['ok'])
        self.assertEqual(2, payload['contract_schema'])
        self.assertEqual('main', payload['role'])
        self.assertEqual('open', payload['phase'])
        self.assertEqual(CONTRACT_REL, payload['manifest'])
        self.assertEqual(self.source_sha, payload['manifest_sha256'])
        self.assertEqual(EXPECTED_IDS, payload['required_ids'])
        self.assertEqual('not-proven-vs-source-schema2-eight', payload['equivalence'])
        self.assertEqual(str(self.log.resolve()), payload['log_path'])
        self.assertEqual(8, payload['tool_calls_read'])
        self.assertEqual(0, payload['truncated_reads'])
        self.assertEqual(0, payload['capped_lines'])
        self.assertEqual(0, payload['unverified_reads'])

        entries = {entry['id']: entry for entry in payload['entries']}
        self.assertEqual(EXPECTED_IDS, [entry['id'] for entry in payload['entries']])
        self.assertTrue(all(entry['state'] == 'GREEN' for entry in payload['entries']),
                        entries)
        for entry_id in FULL_IDS:
            rel, lines = self.docs[entry_id]
            self.assertEqual(rel, entries[entry_id]['path'])
            self.assertEqual([1, len(lines)], entries[entry_id]['range'])
        self.assertEqual(TAIL_DOC, entries['T1']['path'])
        self.assertEqual([TAIL_START, TAIL_TOTAL], entries['T1']['range'])
        self.assertEqual(TAIL_REQUIRED, entries['T1']['range'][1] - entries['T1']['range'][0] + 1)

    # ── 反例一：8 条里缺任意一条 ─────────────────────────────────────────

    def test_missing_any_one_of_the_eight_obligations_is_red(self):
        """逐条欠读：每条都必须 RED，且只有欠读那条不是 GREEN。"""
        for missing in EXPECTED_IDS:
            with self.subTest(missing=missing):
                windows = self.windows()
                del windows[missing]
                reading = self.denied(windows)
                states = {entry['id']: entry['state'] for entry in reading['entries']}
                self.assertEqual(sorted(EXPECTED_IDS), sorted(states))
                self.assertEqual('MISSING', states[missing])
                self.assertEqual([missing],
                                 [entry_id for entry_id, state in states.items()
                                  if state != 'GREEN'])
                self.assertEqual(7, sum(1 for state in states.values() if state == 'GREEN'))

    # ── 反例二：T1 只给 199 行 ───────────────────────────────────────────

    def test_tail_199_lines_is_red(self):
        """T1 只读最后 199 行（少 1 行）⇒ PARTIAL/RED，不是「差不多算读完」。"""
        windows = self.windows()
        _rel, lines = self.docs['T1']
        windows['T1'] = (TAIL_START + 1, TAIL_REQUIRED - 1, lines[-(TAIL_REQUIRED - 1):])
        reading = self.denied(windows)
        entry = [item for item in reading['entries'] if item['id'] == 'T1'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual([TAIL_START, TAIL_TOTAL], entry['range'])
        self.assertEqual([], [item['id'] for item in reading['entries']
                              if item['id'] != 'T1' and item['state'] != 'GREEN'])

    # ── 反例三：T1 读满 200 行但有同长度错字 ─────────────────────────────

    def test_tail_200_with_same_length_typo_is_red(self):
        """读满 200 行，但其中 1 行正文同长度换字 ⇒ 不算读过（逐行比对，不比长度）。"""
        windows = self.windows()
        _rel, lines = self.docs['T1']
        shown = list(lines[-TAIL_REQUIRED:])
        index = 100
        original = shown[index]
        replacement = ('X' if original[0] != 'X' else 'Y') + original[1:]
        self.assertEqual(len(original), len(replacement))
        self.assertNotEqual(original, replacement)
        shown[index] = replacement
        windows['T1'] = (TAIL_START, TAIL_REQUIRED, shown)
        reading = self.denied(windows)
        entry = [item for item in reading['entries'] if item['id'] == 'T1'][0]
        self.assertEqual('PARTIAL', entry['state'])
        self.assertEqual([TAIL_START, TAIL_TOTAL], entry['range'])
        self.assertEqual([], [item['id'] for item in reading['entries']
                              if item['id'] != 'T1' and item['state'] != 'GREEN'])

    # ── 反例四：7 份 full 文档任一截断 ───────────────────────────────────

    def test_any_truncated_full_document_is_red(self):
        """7 份 full 文档逐个截成 1 行 ⇒ 对应条目 PARTIAL/RED，其余仍 GREEN。"""
        for truncated in FULL_IDS:
            with self.subTest(truncated=truncated):
                windows = self.windows()
                _rel, lines = self.docs[truncated]
                self.assertGreater(len(lines), 1)
                windows[truncated] = (1, 1, lines[:1])
                reading = self.denied(windows)
                entry = [item for item in reading['entries']
                         if item['id'] == truncated][0]
                self.assertEqual('PARTIAL', entry['state'])
                self.assertEqual([1, len(lines)], entry['range'])
                self.assertEqual([truncated],
                                 [item['id'] for item in reading['entries']
                                  if item['state'] != 'GREEN'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
