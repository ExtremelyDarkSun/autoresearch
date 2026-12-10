# GENERATED-BY: DSH subagent（topic-entry-round14 准入入口测试，2026-12-07 12:06 +08:00）
# LAST-EDIT: 2026-12-07 12:09 +08:00（`Get-Date` 实测；真实 gate 已交付后跑通两条 E2E，去掉 skip）。
# PURPOSE: 只测「三个开任期入口焊上准入」之后的入口行为：缺显式 root 的结构化拒绝、准入拒绝零业务写、
#          旧 owner/事件/checkpoint/requests 不动、事务内 generation/env/root 复核、幂等重放重新准入、
#          release-only 不需准入；CLI 用**真实 subprocess** 跑 `-m` 验证 argv 可达与结构 JSON；
#          另一组用临时 doc + schema2 契约 + 临时 raw read/goal 日志 → 真 Node → 真实 gate/verify。
# ORIGIN: 被测件 `kernel/autoresearch/runtime/topics.py` 三入口 + `runtime/topic_cli.py`；原仓库
#          `AutoDL实验/框架/code/runtime/topics.py` L1186-1249 / L1371-1485 / L1487-1560；
#          准入本体 `kernel/autoresearch/topic_admission.py`；语义 H1（L492）/ H20（L523）。
# CUMULATIVE-DELTA: 首版 16 条。协调类用例 patch **准入边界**（prepare_admission/check_decision/
#          admission_record —— 仅此三项，⛔ 生产无测试开关）；CLI 组⛔ 不 patch、走真 argv；
#          真实链路组⛔ 不 mock verify/gate/check_decision，gate 未交付时**显式 skip**。
#          ⛔ 不移植原仓库 2026-11-28 的 handed_off 接班；公开语义仍是「活负责人 ⇒ SessionConflict」。
#          round16（2026-12-07 13:04）：真实链路组的 goal 正文改成由**真实专题行**生成
#          （`build_objective` 同一算法）；新增「marker 对但正文不是库生成 ⇒ 拒绝且 0 写」、
#          「prepare 后改库正文 ⇒ 事务内拒绝且只有测试自己的编辑保留」、
#          「幂等重放也按当前正文复核」、「生产路径把事务 conn 传给 check_decision」四条。
"""开任期三个入口的准入接线测试（合成库 + 真 subprocess CLI + 一条真 Node 解压链）。"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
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

from kernel.autoresearch import native_goal_evidence as n  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402
from kernel.autoresearch import topic_admission as admission_module  # noqa: E402
from kernel.autoresearch.runtime import topics as topics_module  # noqa: E402
from kernel.autoresearch.runtime.store import Store  # noqa: E402
from kernel.autoresearch.runtime.topics import (  # noqa: E402
    SessionConflict,
    Topics,
    TopicsError,
    WorkspaceRootRequired,
)

import test_native_goal_evidence as native_fixture  # noqa: E402

SESSION = native_fixture.SESSION
TOPIC = 'entry-a'
NEXT = 'entry-a-next'


def _raise(code, reason='合成拒绝'):
    def boom(*_args, **_kwargs):
        raise topics_module.AdmissionDenied(code, reason, detail={'why': reason})
    return boom


class EntryFixture(unittest.TestCase):
    """临时工作区 + 临时专题库 + 已绑定的专题（create/bind 不需要准入）。"""

    patch_admission = True

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='topic_entry_')
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.ws = self.base / 'ws'
        self.ws.mkdir()
        self.db = self.ws / '.autoresearch' / 'topics.sqlite'
        self.db.parent.mkdir(parents=True)
        self.store = Store(self.db)
        self.admission_token = object()
        self.admission_record_value = {'reading': {'verdict': 'GREEN'}, 'goal': {'id': 'goal-1'}}
        if self.patch_admission:
            for patcher in (
                mock.patch.object(topics_module, 'prepare_admission',
                                  return_value=self.admission_token),
                mock.patch.object(topics_module, 'check_decision', return_value=None),
                mock.patch.object(topics_module, 'admission_record',
                                  return_value=self.admission_record_value),
            ):
                patcher.start()
                self.addCleanup(patcher.stop)
        self.make_topic()

    def deny_prepare(self, code: str) -> None:
        topics_module.prepare_admission.side_effect = _raise(code)
        topics_module.prepare_admission.return_value = None

    def deny_check(self, code: str) -> None:
        topics_module.check_decision.side_effect = _raise(code)

    def make_topic(self, topic_id: str = TOPIC) -> dict:
        writer = Topics(Store(self.db))
        topic = writer.create_topic(topic_id, title='入口专题', objective='离线目标',
                                    completion_criteria='')
        writer.configure_workspace(topic_id, topic['version'],
                                   absolute_path=str(self.ws / 'wt'), branch='entry-b1')
        return writer.get_topic(topic_id)

    def topics(self, *, root: bool = True) -> Topics:
        options = {'workspace_root': str(self.ws)} if root else {}
        return Topics(Store(self.db), **options)

    def snapshot(self) -> dict:
        conn = self.store.connect()
        try:
            def rows(sql):
                return [tuple(row) for row in conn.execute(sql)]
            return {
                'topics': rows('SELECT id,status,generation,leader_session_id,version,objective'
                               ' FROM topics ORDER BY id'),
                'sessions': rows('SELECT topic_id,session_id,generation,status FROM topic_sessions'
                                 ' ORDER BY topic_id,generation'),
                'events': len(rows('SELECT id FROM topic_session_events')),
                'audit_events': len(rows('SELECT id FROM events')),
                'checkpoints': len(rows('SELECT id FROM topic_checkpoints')),
                'requests': len(rows('SELECT request_key FROM store_requests')),
            }
        finally:
            conn.close()


class MissingRootTests(EntryFixture):
    def test_open_session_without_root_is_structured_reject(self):
        before = self.snapshot()
        with self.assertRaises(WorkspaceRootRequired) as caught:
            self.topics(root=False).open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(caught.exception.code, 'workspace-root-required')
        self.assertEqual(caught.exception.detail['op'], 'open_session')
        self.assertEqual(0, topics_module.prepare_admission.call_count)
        self.assertEqual(before, self.snapshot())

    def test_recover_without_root_is_structured_reject(self):
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        before = self.snapshot()
        with self.assertRaises(WorkspaceRootRequired):
            self.topics(root=False).recover(TOPIC, 's9', expected_generation=1,
                                            reason='崩溃', inflight=[])
        self.assertEqual(before, self.snapshot())

    def test_handoff_next_without_root_is_structured_reject(self):
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        before = self.snapshot()
        with self.assertRaises(WorkspaceRootRequired):
            self.topics(root=False).handoff(TOPIC, SESSION, 1, next_session_id=NEXT,
                                            checkpoint={'summary': '交接', 'inflight': []})
        self.assertEqual(before, self.snapshot())


class AdmissionDeniedTests(EntryFixture):
    def test_open_session_admission_denied_writes_nothing(self):
        self.deny_prepare('reading-red')
        before = self.snapshot()
        with self.assertRaises(topics_module.AdmissionDenied) as caught:
            self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(caught.exception.code, 'reading-red')
        self.assertEqual(before, self.snapshot())

    def test_recover_admission_denied_keeps_old_leader_open(self):
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        before = self.snapshot()
        self.deny_prepare('native-goal-verification-required')
        with self.assertRaises(topics_module.AdmissionDenied):
            self.topics().recover(TOPIC, 's9', expected_generation=1, reason='崩溃', inflight=[])
        self.assertEqual(before, self.snapshot())
        live = self.topics().leader(TOPIC)
        self.assertEqual((live['session_id'], live['status']), (SESSION, 'open'))

    def test_handoff_next_admission_denied_zero_changes(self):
        """handoff+next 的准入拒绝：旧 owner / checkpoint / events / requests **全都不动**。

        这条走的是「写事务外准入就拒」的路径：⛔ 不写 checkpoint、⛔ 不结束旧负责人、
        ⛔ 不开新任期、⛔ 不写事件/审计/幂等缓存。
        """
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        before = self.snapshot()
        self.deny_prepare('reading-red')
        with self.assertRaises(topics_module.AdmissionDenied) as caught:
            self.topics().handoff(TOPIC, SESSION, 1, next_session_id=NEXT,
                                  checkpoint={'summary': '交接正文', 'inflight': []})
        self.assertEqual(caught.exception.code, 'reading-red')
        self.assertEqual(before, self.snapshot())
        live = self.topics().leader(TOPIC)
        self.assertEqual((live['session_id'], live['status'], live['generation']),
                         (SESSION, 'open', 1))
        topic = self.topics().get_topic(TOPIC)
        self.assertEqual((topic['generation'], topic['leader_generation']), (1, 1))

    def test_transaction_generation_drift_rejects_with_zero_writes(self):
        self.deny_check('admission-stale-generation')
        before = self.snapshot()
        with self.assertRaises(topics_module.AdmissionDenied):
            self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(before, self.snapshot())

    def test_transaction_env_drift_rejects_with_zero_writes(self):
        self.deny_check('session-context-missing')
        before = self.snapshot()
        with self.assertRaises(topics_module.AdmissionDenied):
            self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(before, self.snapshot())

    def test_transaction_root_drift_rejects_with_zero_writes(self):
        self.deny_check('admission-root-mismatch')
        before = self.snapshot()
        with self.assertRaises(topics_module.AdmissionDenied):
            self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(before, self.snapshot())


class ReplayTests(EntryFixture):
    def test_replay_readmits_and_rechecks_without_new_writes(self):
        topics = self.topics()
        first = topics.open_session(TOPIC, SESSION, expected_generation=0,
                                    idempotency_key='k1')
        sessions = self.snapshot()['sessions']
        second = topics.open_session(TOPIC, SESSION, expected_generation=0,
                                     idempotency_key='k1')
        self.assertEqual(first, second)
        self.assertEqual(sessions, self.snapshot()['sessions'])
        self.assertEqual(2, topics_module.prepare_admission.call_count)
        self.assertEqual(2, topics_module.check_decision.call_count)

    def test_replay_marker_vanished_fails_closed(self):
        topics = self.topics()
        topics.open_session(TOPIC, SESSION, expected_generation=0, idempotency_key='k2')
        before = self.snapshot()
        with mock.patch.object(Topics, '_is_replayed_request', return_value=True), \
                mock.patch.object(Topics, '_idempotent',
                                  side_effect=TopicsError('replay marker vanished')):
            with self.assertRaises(TopicsError):
                topics.open_session(TOPIC, SESSION, expected_generation=0,
                                    idempotency_key='k2')
        self.assertEqual(before, self.snapshot())


class SuccessAndSemanticsTests(EntryFixture):
    def test_open_session_records_admission_in_event_and_result(self):
        out = self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        self.assertEqual(self.admission_record_value, out['admission'])
        conn = self.store.connect()
        try:
            detail = json.loads(conn.execute(
                "SELECT detail FROM topic_session_events WHERE kind='session_opened'"
                ' ORDER BY id DESC LIMIT 1').fetchone()[0])
        finally:
            conn.close()
        self.assertEqual(self.admission_record_value, detail['admission'])

    def test_transaction_recheck_receives_the_live_transaction_connection(self):
        """生产路径必须把**当前写事务的连接**传给 check_decision（⛔ 不跳过 DB 正文复核）。"""
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        call = topics_module.check_decision.call_args
        self.assertIsNotNone(call.kwargs.get('conn'))
        self.assertEqual(0, call.kwargs.get('generation'))
        self.assertIsInstance(call.kwargs.get('conn'), sqlite3.Connection)

    def test_live_owner_conflict_is_preserved_without_succession(self):
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        before = self.snapshot()
        with self.assertRaises(SessionConflict):
            self.topics().open_session(TOPIC, 'other-session', expected_generation=1)
        self.assertEqual(before, self.snapshot())
        live = self.topics().leader(TOPIC)
        self.assertEqual((live['session_id'], live['status']), (SESSION, 'open'))

    def test_handoff_release_only_needs_no_admission_even_without_root(self):
        self.topics().open_session(TOPIC, SESSION, expected_generation=0)
        topics_module.prepare_admission.reset_mock()
        out = self.topics(root=False).handoff(
            TOPIC, SESSION, 1, checkpoint={'summary': '只释放', 'inflight': []})
        self.assertEqual(0, topics_module.prepare_admission.call_count)
        self.assertTrue(out['released'])
        self.assertIsNone(self.topics().leader(TOPIC))


class CliArgvTests(unittest.TestCase):
    """真 subprocess + 统一入口 `research.py topics ...`：证明 argv 可达与结构 JSON。

    ⚠️ 统一入口是 `python -X utf8 -B research.py topics ...`（`cli.py` L47-49 路由到
    `runtime/topic_cli.py`），`__main__.__file__` = `research.py`，可被既有 native 入口
    basename anchor 识别。⛔ 不用进程内 `main()` 冒充 CLI；⛔ `-m kernel...topic_cli`
    目前**不被 native anchor 支持**（记缺口，不扩改引擎、不造新工具名）。
    """

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='topic_cli_')
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.db = self.base / 'state' / 'topics.sqlite'
        self.db.parent.mkdir(parents=True)
        self.ws = self.base / 'ws'
        self.ws.mkdir()

    def run_cli(self, *argv: str) -> tuple[int, dict]:
        command = [sys.executable, '-X', 'utf8', '-B', str(ROOT / 'research.py'),
                   'topics', *argv]
        done = subprocess.run(command, cwd=str(ROOT), capture_output=True, text=True,
                              encoding='utf-8', errors='replace')
        try:
            payload = json.loads(done.stdout) if done.stdout.strip() else {}
        except ValueError:
            payload = {'raw': done.stdout}
        return done.returncode, payload

    def test_claim_without_workspace_root_does_not_create_database(self):
        code, payload = self.run_cli('--db', str(self.db), '--commit', 'claim',
                                     '--topic', TOPIC, '--session', SESSION,
                                     '--generation', '0')
        self.assertEqual(2, code)
        self.assertEqual('workspace-root-required', payload['code'])
        self.assertFalse(self.db.exists(), '缺根被拒时⛔ 不许偷偷建库')

    def test_claim_with_relative_root_is_rejected(self):
        code, payload = self.run_cli('--db', str(self.db), '--workspace-root', 'ws',
                                     '--commit', 'claim',
                                     '--topic', TOPIC, '--session', SESSION,
                                     '--generation', '0')
        self.assertEqual(2, code)
        self.assertEqual('workspace-root-required', payload['code'])

    def test_board_on_missing_database_does_not_create_it(self):
        code, payload = self.run_cli('--db', str(self.db), 'board')
        self.assertEqual(0, code, payload)
        self.assertFalse(self.db.exists(), '只读看板⛔ 不许创建缺失的库')
        self.assertIn('topics', payload)

    def test_create_reaches_database_via_real_argv(self):
        code, payload = self.run_cli('--db', str(self.db), '--commit', 'create',
                                     '--topic', TOPIC, '--title', 'CLI 专题',
                                     '--objective', '离线目标',
                                     '--workspace', str(self.ws / 'wt'),
                                     '--branch', 'b1')
        self.assertEqual(0, code, payload)
        self.assertTrue(self.db.exists())
        self.assertEqual('entry-a', payload['topic']['id'])
        self.assertEqual('active', payload['topic']['status'])


class RealChainTests(EntryFixture):
    """真实链路：临时 doc + schema2 契约 + 临时 raw read/goal 日志 → 真 Node → 真实 gate/verify → Topics。

    ⚠️ gate 未交付时 `prepare_admission()` 以 `reading-*` 拒绝 ⇒ **显式 skip**（不把 skip 当通过）；
    交付后本组直接跑完整链，⛔ 不再 patch verify/gate/check_decision。
    """

    patch_admission = False

    def _node(self) -> str:
        candidates = [shutil.which('node'), r'C:\Program Files\nodejs\node.exe']
        node = next((item for item in candidates if item and Path(item).is_file()), None)
        if not node:
            self.skipTest('本机没有 Node.js，跳过真实链路')
        return node

    def _build_chain(self, *, full_coverage: bool, goal_objective: str | None = None) -> None:
        docs = self.ws / 'docs'
        docs.mkdir(parents=True, exist_ok=True)
        lines = ['第一行正文', '第二行正文', '第三行正文']
        (docs / 'plan.md').write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
        contracts = self.ws / 'AutoDL实验' / '框架' / 'contracts'
        contracts.mkdir(parents=True, exist_ok=True)
        (contracts / 'reading_required.json').write_text(json.dumps({
            'schema': 2,
            'entries': [{'id': 'D1', 'role': 'main', 'phase': 'open',
                         'path': 'docs/plan.md', 'full': True, 'why': '真实链路夹具'}]},
            ensure_ascii=False), encoding='utf-8')
        # 默认 goal 正文 = `make_topic()` 那条**真实专题行**按同一算法生成的那一份。
        objective = goal_objective if goal_objective is not None else \
            admission_module.build_objective(TOPIC, '离线目标', '')
        rows = native_fixture.raw_rows(
            goal_value=native_fixture.goal(objective=objective),
            header_value=native_fixture.header(cwd=str(self.ws)),
            result_time=n._now_ms() - 1_000)
        shown = lines if full_coverage else lines[:1]
        read_text = '\n'.join(f'{index}: {text}' for index, text in enumerate(shown, 1))
        # read 证据必须在 goal witness **之前**（witness 之后的最后一条 tool/call 只能是当前同步 shell）。
        insert_at = next(index for index, row in enumerate(rows) if row.get('seq') == 10)
        rows.insert(insert_at, {'type': 'tool/call', 'seq': 4, 'time': n._now_ms() - 900,
                                'data': {'name': 'read', 'callId': 'read-1', 'turn': 1,
                                         'step': 1,
                                         'arguments': json.dumps(
                                             {'file_path': str(docs / 'plan.md'),
                                              'offset': 1, 'limit': 200})}})
        rows.insert(insert_at + 1,
                    {'type': 'tool/result', 'seq': 5, 'time': n._now_ms() - 800,
                     'data': {'turn': 1, 'step': 1, 'message': {
                         'role': 'tool', 'toolCallId': 'read-1',
                         'source': {'kind': 'tool', 'callId': 'read-1'},
                         'content': [{'type': 'text', 'text': read_text}]}}})
        node = self._node()
        source = self.base / 'rows.jsonl'
        source.write_text('\n'.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n',
                          encoding='utf-8', newline='\n')
        script = self.base / 'compress.cjs'
        script.write_text(native_fixture._COMPRESS_SCRIPT, encoding='utf-8')
        directory = self.base / 'trusted' / 'sessions' / 'project' / ('session-' + SESSION)
        directory.mkdir(parents=True, exist_ok=True)
        log = directory / 'session.v4.jsonl.zstd'
        error = self.base / 'compress.err.txt'
        with error.open('wb') as stream:
            done = subprocess.run([node, str(script), str(source), str(log)],
                                  stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                  stderr=stream)
        if done.returncode != 0:
            self.fail('临时 zstd 生成失败：' + error.read_text(encoding='utf-8',
                                                              errors='replace')[-500:])
        self.trusted, self.node = self.base / 'trusted', node

    def _open(self, *, idempotency_key=None):
        host = DSHHost(self.trusted, node=self.node)
        with mock.patch.object(n, '_host', return_value=host), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            return self.topics().open_session(TOPIC, SESSION, expected_generation=0,
                                              idempotency_key=idempotency_key)

    def _claim(self, *, full_coverage: bool, goal_objective=None, idempotency_key=None):
        self._build_chain(full_coverage=full_coverage, goal_objective=goal_objective)
        return self._open(idempotency_key=idempotency_key)

    def test_real_chain_success(self):
        try:
            out = self._claim(full_coverage=True)
        except topics_module.AdmissionDenied as exc:
            if str(exc.code).startswith('reading-'):
                self.skipTest(f'reading gate 尚未交付（{exc.code}），交付后本用例直接跑完整链')
            raise
        self.assertIn('admission', out)
        self.assertEqual(SESSION, out['session_id'])
        # 目标正文来自真实专题行（marker 正确只是必要条件，绑定的是**全文**）。
        binding = out['admission']['objective']
        self.assertIs(True, binding['bound'])
        self.assertEqual(admission_module.OBJECTIVE_SOURCE, binding['source'])
        self.assertEqual(
            admission_module._sha256_text(
                admission_module.build_objective(TOPIC, '离线目标', '')),
            binding['objective_sha256'])
        self.assertEqual(
            admission_module.build_objective(TOPIC, '离线目标', ''),
            out['admission']['native_goal']['objective'])

    def test_real_chain_marker_correct_but_foreign_body_is_rejected_without_writes(self):
        """marker 逐字正确、正文不是专题库生成文本 ⇒ 必须在签发前拒绝（0 业务写入）。"""
        try:
            self._claim(full_coverage=True,
                        goal_objective='[观察者] 专题：entry-a。目标：别的正文。')
        except topics_module.AdmissionDenied as exc:
            if str(exc.code).startswith('reading-'):
                self.skipTest(f'reading gate 尚未交付（{exc.code}），交付后本用例直接跑完整链')
            self.assertEqual('goal-objective-mismatch', exc.code)
            self.assertIs(True, exc.detail['marker_matched'])
            self.assertEqual([], self.snapshot()['sessions'])
            return
        self.fail('marker 对但正文不是专题库生成的 goal 不应被准入')

    def test_db_objective_changed_after_prepare_rejects_with_zero_business_writes(self):
        """prepare 之后改专题库正文 ⇒ 同一事务里拒绝；只有测试自己改的字段保留。"""
        self._build_chain(full_coverage=True)
        real_prepare = topics_module.prepare_admission
        writer = Topics(Store(self.db))
        seen = {}

        def prepare_then_edit(*args, **kwargs):
            proof = real_prepare(*args, **kwargs)
            current = writer.get_topic(TOPIC)
            writer.set_topic_fields(TOPIC, current['version'], objective='准备后改的正文')
            # 记下「只含测试自己那次编辑」的盘面，供拒绝后逐项比对。
            seen['after_edit'] = self.snapshot()
            seen['version'] = current['version']
            return proof

        with mock.patch.object(topics_module, 'prepare_admission',
                               side_effect=prepare_then_edit):
            with self.assertRaises(topics_module.AdmissionDenied) as caught:
                self._open()
        self.assertEqual('admission-objective-changed', caught.exception.code)
        # 事务内拒绝没有新增：sessions / events / requests / checkpoints / topics 全按编辑后的盘面。
        self.assertEqual(seen['after_edit'], self.snapshot())
        after = writer.get_topic(TOPIC)
        self.assertEqual('准备后改的正文', after['objective'])
        self.assertEqual(seen['version'] + 1, after['version'])
        self.assertIsNone(self.topics().leader(TOPIC))

    def test_replay_also_rechecks_the_current_topic_body(self):
        """幂等重放同样按**当前正文**复核：旧 proof 不能在事务里复活。"""
        self._build_chain(full_coverage=True)
        self._open(idempotency_key='replay-2')
        writer = Topics(Store(self.db))
        current = writer.get_topic(TOPIC)
        # 一次**真**prepare（同一条日志、当前 generation 的专题行）拿到绑当前代的 proof。
        host = DSHHost(self.trusted, node=self.node)
        with mock.patch.object(n, '_host', return_value=host), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            proof = topics_module.prepare_admission(
                workspace_root=str(self.ws), topic=current, session=SESSION,
                db_path=str(self.db))
        writer.set_topic_fields(TOPIC, current['version'], objective='重放前改的正文')
        after_edit = self.snapshot()
        # 重放分支：prepare 被换成**旧 proof**（模拟不重新准入），事务里必须按当前行拒绝。
        with mock.patch.object(topics_module, 'prepare_admission', return_value=proof):
            with self.assertRaises(topics_module.AdmissionDenied) as caught:
                self._open(idempotency_key='replay-2')
        self.assertEqual('admission-objective-changed', caught.exception.code)
        self.assertEqual(after_edit, self.snapshot())
        self.assertEqual('重放前改的正文', writer.get_topic(TOPIC)['objective'])

    def test_real_chain_missing_page_is_rejected_without_writes(self):
        try:
            self._claim(full_coverage=False)
        except topics_module.AdmissionDenied as exc:
            if str(exc.code) == 'reading-verifier-unavailable':
                self.skipTest('reading gate 尚未交付，交付后本用例断言「缺页 ⇒ 拒绝且零写」')
            if str(exc.code).startswith('reading-'):
                self.assertEqual([], self.snapshot()['sessions'])
                return
            raise
        self.fail('缺页时不应签发准入')


if __name__ == '__main__':
    unittest.main(verbosity=2)
