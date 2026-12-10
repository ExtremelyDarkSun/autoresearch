# GENERATED-BY: DSH subagent（binding-round5 离线接缝测试，2026-12-07）
# LAST-EDIT: 2026-12-07 12:09 +08:00（topic-entry-round14：夹具适配强制准入——给显式临时根并
#            patch 准入边界，只为继续测**只读绑定算法**；⛔ 这些夹具不算「新准入通过」）。
# PURPOSE: 证明 `kernel/autoresearch/topic_binding.py` 的只读绑定查询真的照原 binding SQL 判绑定
#          （当前代际 · open 且 ended_at NULL · active/paused · leader/session 精确规范化 · topic id 安全过滤），
#          并证明缺库/坏库/缺表/缺列/WAL 歧义都**不会**被伪装成「成功空 rows」。
# ORIGIN: kernel/adapters/dsh-source/dsh-status-review/binding.mjs（SQL 语义）；
#          kernel/autoresearch/runtime/topics.py（真实 schema 与会话/任期语义）；
#          tests/test_readonly_services.py 的 WAL 夹具写法（wal_autocheckpoint=0；no-shm 只复制合成 writer 主库+wal 再关 writer）。
# CUMULATIVE-DELTA: 2026-12-07（topic-entry-round14）`Topics.open_session` 起必须显式根并过准入；
#          本文件是**只读绑定算法**的回归，setUp 里给出临时 `workspace_root` 并 patch
#          `prepare_admission/check_decision/admission_record` 三项（仅此三项；⛔ 生产无测试开关），
#          明确**不**把这里当新准入通过的证据（准入由 tests/test_topic_admission_entry.py 覆盖）。
# 边界: 全部是测试自己临时目录里的**合成库**（fixture 写入：create_topic/open_session/raw INSERT/UPDATE 只发生在合成库上）：
#       ⛔ 不打开任何真实专题库、⛔ 不建真实工作区、⛔ 不联网、⛔ 不读 profile、⛔ 不跑评测、⛔ 不安装任何东西。
#       WAL 边界只核「主库与 -wal 字节不变、文件集合不增」；⛔ 不承诺 -shm（SQLite 锁文件）内部字节不变。
"""只读专题绑定查询的真实行为测试（合成 SQLite 库）。"""
from __future__ import annotations

import hashlib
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
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch.runtime import topics as topics_module  # noqa: E402
from kernel.autoresearch.runtime.store import Store  # noqa: E402
from kernel.autoresearch.runtime.topics import Topics  # noqa: E402
from kernel.autoresearch.topic_binding import (  # noqa: E402
    TopicBindingError,
    main as topic_binding_main,
    query_bound_topics,
)

NOW = '2026-01-01T00:00:00.000Z'


def _sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _file_names(directory: Path) -> list[str]:
    return sorted(path.name for path in Path(directory).iterdir() if path.is_file())


def _file_shas(directory: Path) -> dict[str, str]:
    return {path.name: _sha(path) for path in sorted(Path(directory).iterdir()) if path.is_file()}


class BindingFixture(unittest.TestCase):
    """一个显式 workspaceRoot + 一个真实 schema 的合成专题库。"""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='topic_binding_')
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name) / 'ws'
        self.root.mkdir()
        self.state = self.root / 'state'
        self.state.mkdir()
        self.db = self.state / 'topics.sqlite'
        # 只读绑定算法回归：准入边界用替身（⛔ 不算新准入通过；见文件头 CUMULATIVE-DELTA）。
        for patcher in (
            mock.patch.object(topics_module, 'prepare_admission', return_value=object()),
            mock.patch.object(topics_module, 'check_decision', return_value=None),
            mock.patch.object(topics_module, 'admission_record', return_value={}),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.topics = Topics(Store(self.db), workspace_root=str(self.root))
        self._make_bindings()

    # ── fixture 写入（只写合成库） ────────────────────────────────────────

    def raw(self, sql: str, args: tuple = ()) -> None:
        conn = self.topics.store.connect()
        try:
            conn.execute(sql, args)
        finally:
            conn.close()

    def start(self, topic_id: str, session_id: str) -> dict:
        topic = self.topics.create_topic(topic_id, title=f'专题 {topic_id}')
        self.topics.configure_workspace(
            topic_id, topic['version'],
            absolute_path=str(self.root / f'wt-{topic_id}'), branch=f'branch-{topic_id}',
        )
        self.topics.open_session(topic_id, session_id, expected_generation=0)
        return self.topics.get_topic(topic_id)

    def insert_raw_binding(self, topic_id: str, session_id: str, *, generation: int = 1) -> None:
        """直接按**现有 schema**插入一行绑定（给会被正则过滤的 id 用）。"""
        self.raw(
            'INSERT INTO topics (id,title,objective,completion_criteria,priority,status,version,'
            'generation,leader_session_id,leader_generation,created_at,updated_at,updated_by) '
            'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            (topic_id, '合成注入行', '', '', 2, 'active', 0, generation, session_id, generation, NOW, NOW, 'fixture'),
        )
        self.raw(
            'INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,note,actor) '
            'VALUES(?,?,?,?,?,?,?)',
            (topic_id, session_id, generation, 'open', NOW, '', 'fixture'),
        )

    def _make_bindings(self) -> None:
        # 有效：active + paused（父预期：专题 active/paused 都算当前有效绑定）。
        self.start('alpha', 'session-alpha')
        self.start('beta', 'beta-lead')
        beta = self.topics.get_topic('beta')
        self.topics.set_topic_status(
            'beta', 'paused', beta['version'],
            session_id='beta-lead', generation=1, reason='fixture 暂停',
        )
        # 代际 stale：leader_generation 不再等于当前 generation。
        self.start('stale', 'session-stale')
        self.raw("UPDATE topics SET generation=2 WHERE id='stale'")
        # JOIN 代际：t.generation=leader_generation=1 不变，但任期行 generation 被改成 2 ⇒ 不许命中。
        self.start('join-stale', 'session-join-stale')
        self.raw("UPDATE topic_sessions SET generation=2 WHERE topic_id='join-stale'")
        # 任期结束：status='closed' 与 status='open' 但 ended_at 非空，两种都要排除。
        self.start('closed', 'session-closed')
        self.raw("UPDATE topic_sessions SET status='closed' WHERE topic_id='closed'")
        self.start('ended-open', 'session-ended-open')
        self.raw("UPDATE topic_sessions SET ended_at=? WHERE topic_id='ended-open'", (NOW,))
        # 专题终态：completed / archived 不能算有效绑定（即使任期行还开着）。
        self.start('done', 'session-done')
        self.raw("UPDATE topics SET status='completed' WHERE id='done'")
        self.start('arch', 'session-arch')
        self.raw("UPDATE topics SET status='archived' WHERE id='arch'")
        # session 前缀规范化：leader 无前缀 / session 有前缀（norm-a）；反过来（norm-b）。
        self.start('norm-a', 'session-plain-norm-a')
        self.raw("UPDATE topics SET leader_session_id='plain-norm-a' WHERE id='norm-a'")
        self.start('norm-b', 'norm-b')
        self.raw("UPDATE topics SET leader_session_id='session-norm-b' WHERE id='norm-b'")
        # topic id 注入 / 非安全 id：SQL 会命中，但返回前必须按 regex 过滤掉。
        self.insert_raw_binding('bad" OR 1=1 --', 'session-inject-a')
        self.insert_raw_binding('专题甲', 'session-inject-b')
        self.insert_raw_binding('a' * 100, 'session-inject-c')
        # 尾随换行：Python 的 `$` 允许它，正则意图是整串 id ⇒ 必须用 fullmatch 排除。
        self.insert_raw_binding('bad\n', 'session-inject-d')
        self.insert_raw_binding('bad\u2028', 'session-inject-e')

    # ── 断言辅助 ──────────────────────────────────────────────────────────

    def rows(self, session_id: str) -> list[dict]:
        return query_bound_topics(str(self.root), str(self.db), session_id)

    def assert_ids(self, session_id: str, expected: list[str]) -> None:
        self.assertEqual([row['id'] for row in self.rows(session_id)], expected)
        for row in self.rows(session_id):
            self.assertEqual(sorted(row), ['generation', 'id', 'session_id'])

    def assert_binding_error(self, code: str, database: Path | None = None, session_id: str = 'session-alpha') -> TopicBindingError:
        with self.assertRaises(TopicBindingError) as caught:
            query_bound_topics(str(self.root), str(database if database is not None else self.db), session_id)
        self.assertEqual(caught.exception.code, code, str(caught.exception))
        return caught.exception


class ValidBindingTests(BindingFixture):
    def test_active_and_paused_topics_are_current_bindings(self):
        self.assert_ids('session-alpha', ['alpha'])
        self.assertEqual(self.rows('session-alpha'), [{'id': 'alpha', 'generation': 1, 'session_id': 'session-alpha'}])
        self.assert_ids('beta-lead', ['beta'])

    def test_session_prefix_is_normalized_on_both_sides(self):
        # leader 无前缀 + session 有前缀。
        self.assert_ids('plain-norm-a', ['norm-a'])
        self.assert_ids('session-plain-norm-a', ['norm-a'])
        # leader 有前缀 + session 无前缀。
        self.assert_ids('norm-b', ['norm-b'])
        self.assert_ids('session-norm-b', ['norm-b'])
        # 一轮只差一个 session- 前缀才算同一会话；多写一个前缀不等价。
        self.assert_ids('session-session-norm-b', [])

    def test_wrong_leader_or_session_gives_no_rows(self):
        self.assert_ids('session-someone-else', [])
        self.assert_ids('session-alph', [])
        self.assert_ids('alpha-other', [])
        # 分别杀 leader 条件与 session 条件（不只是换一个陌生会话 id）。
        self.raw("UPDATE topics SET leader_session_id='other-leader' WHERE id='alpha'")
        try:
            self.assert_ids('session-alpha', [])
        finally:
            self.raw("UPDATE topics SET leader_session_id='session-alpha' WHERE id='alpha'")
        self.assert_ids('session-alpha', ['alpha'])
        self.raw("UPDATE topic_sessions SET session_id='other-session' WHERE topic_id='alpha' AND generation=1")
        try:
            self.assert_ids('alpha', [])
            self.assert_ids('session-alpha', [])
        finally:
            self.raw("UPDATE topic_sessions SET session_id='session-alpha' WHERE topic_id='alpha' AND generation=1")
        self.assert_ids('session-alpha', ['alpha'])

    def test_stale_generation_is_excluded(self):
        # t.generation != t.leader_generation。
        self.assert_ids('session-stale', [])
        # t.generation == t.leader_generation，但 JOIN 的 s.generation 不相等。
        stale = self.topics.get_topic('join-stale')
        self.assertEqual(stale['generation'], stale['leader_generation'])
        self.assert_ids('session-join-stale', [])

    def test_closed_or_ended_session_is_excluded(self):
        self.assert_ids('session-closed', [])
        self.assert_ids('session-ended-open', [])

    def test_completed_and_archived_topics_are_excluded(self):
        self.assert_ids('session-done', [])
        self.assert_ids('session-arch', [])

    def test_unsafe_topic_ids_are_filtered_out(self):
        self.assert_ids('session-inject-a', [])
        self.assert_ids('session-inject-b', [])
        self.assert_ids('session-inject-c', [])
        self.assert_ids('session-inject-d', [])
        self.assert_ids('session-inject-e', [])

    def test_success_does_not_modify_database_bytes_or_add_files(self):
        before_shas = _file_shas(self.state)
        before_names = _file_names(self.state)
        self.assert_ids('session-alpha', ['alpha'])
        self.assertEqual(_file_names(self.state), before_names, '只读查询不许新建文件')
        self.assertEqual(_file_shas(self.state), before_shas, '只读查询不许改库字节')


class ReadFailureTests(BindingFixture):
    def test_missing_database_is_a_structured_failure_not_empty_rows(self):
        missing = self.root / 'state' / 'missing.sqlite'
        error = self.assert_binding_error('database-missing', database=missing)
        self.assertIn('不存在', str(error))
        self.assertFalse(missing.exists(), '缺库时不许建库')

    def test_bad_database_is_a_structured_failure(self):
        bad = self.root / 'state' / 'bad.sqlite'
        bad.write_bytes(b'this is not a sqlite database, just bytes')
        before = _sha(bad)
        self.assert_binding_error('database-not-sqlite', database=bad)
        self.assertEqual(_sha(bad), before, '坏库也不许被改写')

    def test_missing_table_is_a_structured_failure(self):
        directory = self.root / 'no-table'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute('CREATE TABLE unrelated(x INTEGER)')
            conn.commit()
        finally:
            conn.close()
        self.assert_binding_error('schema-missing-table', database=database)

    def test_missing_column_is_a_structured_failure(self):
        directory = self.root / 'no-column'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute('CREATE TABLE topics(id TEXT, status TEXT)')
            conn.execute('CREATE TABLE topic_sessions(topic_id TEXT, session_id TEXT, status TEXT, ended_at TEXT)')
            conn.commit()
        finally:
            conn.close()
        error = self.assert_binding_error('schema-missing-column', database=database)
        self.assertIn('leader_generation', str(error))

    def test_relative_paths_are_rejected(self):
        with self.assertRaises(TopicBindingError) as caught:
            query_bound_topics('ws', str(self.db), 'session-alpha')
        self.assertEqual(caught.exception.code, 'invalid-argument')
        with self.assertRaises(TopicBindingError) as caught:
            query_bound_topics(str(self.root), 'state/topics.sqlite', 'session-alpha')
        self.assertEqual(caught.exception.code, 'invalid-argument')

    def test_database_outside_workspace_root_is_rejected(self):
        outside = Path(self._tmp.name) / 'outside.sqlite'
        shutil.copyfile(self.db, outside)
        self.assert_binding_error('database-outside-workspace', database=outside)
        # 库等于 root（目录）也不算「位于 root 之内」。
        self.assert_binding_error('database-outside-workspace', database=self.root)

    def test_workspace_root_must_be_an_existing_directory(self):
        missing_root = Path(self._tmp.name) / 'no-such-root'
        with self.assertRaises(TopicBindingError) as caught:
            query_bound_topics(str(missing_root), str(self.db), 'session-alpha')
        self.assertEqual(caught.exception.code, 'workspace-root-invalid')
        self.assertFalse(missing_root.exists(), '不许创建 workspaceRoot')

    def test_unresolvable_path_fails_closed_without_opening_store(self):
        from unittest import mock

        # Path.resolve 失败（OSError / 路径循环 RuntimeError）⇒ 必须 path-unresolvable，且不许打开库。
        for failure in (OSError('unresolvable path'), RuntimeError('symlink loop')):
            with self.subTest(failure=type(failure).__name__):
                connect = mock.Mock(side_effect=AssertionError('查询在路径不可判时不该打开只读库'))
                with mock.patch.object(Path, 'resolve', side_effect=failure):
                    with mock.patch('kernel.autoresearch.topic_binding.ReadonlyStore.connect', connect):
                        with self.assertRaises(TopicBindingError) as caught:
                            query_bound_topics(str(self.root), str(self.db), 'session-alpha')
                self.assertEqual(caught.exception.code, 'path-unresolvable')
                connect.assert_not_called()

    def test_junction_escape_is_rejected(self):
        target = Path(self._tmp.name) / 'junction-target'
        target.mkdir()
        shutil.copyfile(self.db, target / 'topics.sqlite')
        link = self.root / 'jump'
        reason = ''
        if os.name == 'nt':
            created = subprocess.run(
                ['cmd', '/c', 'mklink', '/J', str(link), str(target)],
                capture_output=True, text=True, encoding='utf-8', errors='replace',
            )
            reason = f'{created.stdout}{created.stderr}'
            linked = created.returncode == 0 and link.exists()
        else:
            try:
                os.symlink(target, link, target_is_directory=True)
                linked = True
            except OSError as exc:  # pragma: no cover - 只在无符号链接权限的平台上
                reason = str(exc)
                linked = False
        if not linked:
            self.skipTest(f'本机不允许创建 junction/symlink（如实 skip，不是通过）：{reason}')
        try:
            error = self.assert_binding_error('database-outside-workspace', database=link / 'topics.sqlite')
            self.assertIn('canonical', str(error))
        finally:
            if os.name == 'nt':
                try:
                    link.rmdir()
                except OSError:  # pragma: no cover - 清理由临时目录兜底
                    pass
            else:  # pragma: no cover - 非 Windows 清理
                try:
                    link.unlink()
                except OSError:
                    pass


class WalBoundaryTests(BindingFixture):
    """WAL sidecar 边界：只核主库/-wal 字节与文件集合；⛔ 不承诺 -shm 内部字节不变。"""

    def _start_wal_writer(self, database: Path) -> sqlite3.Connection:
        writer = sqlite3.connect(str(database))
        writer.execute('PRAGMA journal_mode=WAL')
        writer.execute('PRAGMA wal_autocheckpoint=0')
        return writer

    def test_checkpointed_wal_without_sidecars_creates_no_files(self):
        directory = self.root / 'wal-clean'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        topics = Topics(Store(database), workspace_root=str(self.root))
        topic = topics.create_topic('wal-clean-topic', title='干净 WAL')
        topics.configure_workspace('wal-clean-topic', topic['version'], absolute_path=str(self.root / 'wt-wal'), branch='b-wal')
        topics.open_session('wal-clean-topic', 'session-wal-clean', expected_generation=0)
        writer = self._start_wal_writer(database)
        writer.execute('PRAGMA wal_checkpoint(TRUNCATE)')
        writer.close()
        for suffix in ('-wal', '-shm'):
            self.assertFalse(Path(str(database) + suffix).exists(), f'checkpoint 后不应残留 {suffix}')

        before_names = _file_names(directory)
        before_sha = _sha(database)
        rows = query_bound_topics(str(self.root), str(database), 'session-wal-clean')
        self.assertEqual([row['id'] for row in rows], ['wal-clean-topic'])
        self.assertEqual(_file_names(directory), before_names, '干净 WAL 只读不许新建 -wal/-shm')
        self.assertEqual(sorted(before_names), ['topics.sqlite'])
        self.assertEqual(_sha(database), before_sha, '干净 WAL 主库字节不许变')

    def test_wal_without_shared_memory_fails_conservatively_without_creating_files(self):
        # 合成 writer 主库 + -wal（wal_autocheckpoint=0），复制成 no-shm 夹具后再关 writer。
        source_dir = self.root / 'wal-source'
        source_dir.mkdir()
        source = source_dir / 'topics.sqlite'
        shutil.copyfile(self.db, source)
        writer = self._start_wal_writer(source)
        try:
            writer.execute(
                'INSERT INTO topics (id,title,objective,completion_criteria,priority,status,version,'
                'generation,leader_session_id,leader_generation,created_at,updated_at,updated_by) '
                'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                ('wal-source-topic', 'WAL 源', '', '', 2, 'active', 0, 1, 'session-wal-source', 1, NOW, NOW, 'fixture'),
            )
            writer.execute(
                'INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,note,actor) '
                'VALUES(?,?,?,?,?,?,?)',
                ('wal-source-topic', 'session-wal-source', 1, 'open', NOW, '', 'fixture'),
            )
            writer.commit()
            self.assertTrue(Path(str(source) + '-wal').is_file())
            fixture_dir = self.root / 'wal-noshm'
            fixture_dir.mkdir()
            fixture = fixture_dir / 'topics.sqlite'
            shutil.copyfile(source, fixture)
            shutil.copyfile(str(source) + '-wal', str(fixture) + '-wal')
        finally:
            writer.execute('PRAGMA wal_checkpoint(TRUNCATE)')
            writer.close()

        self.assertFalse(Path(str(fixture) + '-shm').exists(), '夹具必须真的没有 -shm')
        before_names = _file_names(fixture_dir)
        before_shas = _file_shas(fixture_dir)
        error = self.assert_binding_error('database-wal-ambiguous', database=fixture, session_id='session-wal-source')
        self.assertIn('-shm', str(error))
        self.assertEqual(_file_names(fixture_dir), before_names, 'WAL 歧义失败不许创建 -shm/-wal')
        self.assertEqual(_file_shas(fixture_dir), before_shas, 'WAL 歧义失败不许改主库/-wal 字节')

    def test_live_wal_reads_uncheckpointed_committed_value(self):
        directory = self.root / 'wal-live'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        topics = Topics(Store(database), workspace_root=str(self.root))
        topic = topics.create_topic('live-alpha', title='WAL 主库')
        topics.configure_workspace('live-alpha', topic['version'], absolute_path=str(self.root / 'wt-live'), branch='b-live')
        topics.open_session('live-alpha', 'session-live', expected_generation=0)

        writer = self._start_wal_writer(database)
        self.addCleanup(writer.close)
        try:
            writer.execute(
                'INSERT INTO topics (id,title,objective,completion_criteria,priority,status,version,'
                'generation,leader_session_id,leader_generation,created_at,updated_at,updated_by) '
                'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                ('live-beta', 'WAL 未 checkpoint', '', '', 2, 'active', 0, 1, 'session-live-beta', 1, NOW, NOW, 'fixture'),
            )
            writer.execute(
                'INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,note,actor) '
                'VALUES(?,?,?,?,?,?,?)',
                ('live-beta', 'session-live-beta', 1, 'open', NOW, '', 'fixture'),
            )
            writer.commit()
            # writer 保持打开：-wal 里是已提交但未 checkpoint 的数据。
            wal = Path(str(database) + '-wal')
            shm = Path(str(database) + '-shm')
            self.assertTrue(wal.is_file())
            self.assertTrue(shm.is_file())
            before_names = _file_names(directory)
            before_main = _sha(database)
            before_wal = _sha(wal)

            self.assertEqual([row['id'] for row in query_bound_topics(str(self.root), str(database), 'session-live-beta')], ['live-beta'])
            self.assertEqual([row['id'] for row in query_bound_topics(str(self.root), str(database), 'session-live')], ['live-alpha'])

            self.assertEqual(_file_names(directory), before_names, '只读不许新增文件（-wal/-shm 原本就在）')
            self.assertEqual(_sha(database), before_main, '只读不许改主库字节')
            self.assertEqual(_sha(wal), before_wal, '只读不许改 -wal 字节')
        finally:
            writer.execute('PRAGMA wal_checkpoint(TRUNCATE)')


class CliTests(BindingFixture):
    def run_cli(self, *argv: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, '-X', 'utf8', '-B', '-m', 'kernel.autoresearch.topic_binding', *argv],
            cwd=str(ROOT), capture_output=True, text=True, encoding='utf-8', errors='replace',
        )

    def test_cli_success_is_structured_json(self):
        result = self.run_cli('--workspace-root', str(self.root), '--database', str(self.db), '--session-id=session-alpha')
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertEqual(payload, {'ok': True, 'rows': [{'id': 'alpha', 'generation': 1, 'session_id': 'session-alpha'}]})
        self.assertEqual(result.stderr.strip(), '')

    def test_cli_failures_are_structured_json(self):
        missing = self.root / 'state' / 'missing.sqlite'
        result = self.run_cli('--workspace-root', str(self.root), '--database', str(missing), '--session-id=session-alpha')
        self.assertEqual(result.returncode, 2)
        payload = json.loads(result.stdout)
        self.assertEqual(payload['ok'], False)
        self.assertEqual(payload['code'], 'database-missing')
        self.assertTrue(payload['error'])
        self.assertFalse(missing.exists())

    def test_cli_main_returns_zero_with_rows(self):
        import contextlib
        import io

        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            code = topic_binding_main([
                '--workspace-root', str(self.root), '--database', str(self.db), '--session-id=alpha',
            ])
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(buffer.getvalue())['rows'], [{'id': 'alpha', 'generation': 1, 'session_id': 'session-alpha'}])


if __name__ == '__main__':
    unittest.main(verbosity=2)
