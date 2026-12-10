# GENERATED-BY: DSH subagent（objective-round7 离线接缝测试，2026-12-07）
# LAST-EDIT: 首版（2026-12-07）。真实 SQLite 合成库 + 真实 CLI 子进程的正反例，含 WAL sidecar 边界。
# PURPOSE: 证明 `kernel/autoresearch/topic_objective.py` 真的按原 `topic_admission.py` 的纯文本算法
#          生成 `[观察者] 专题：<topic>。` 开头的 goal objective，并且只从专题库那一个专题行取值：
#          Unicode 正文/条件逐字一致、空 objective 走原固定占位正文、DB 更新后版本与正文一致变化、
#          前缀/点/超长/换行 id 拒、64/65 边界、路径越界、缺库坏库缺表列、坏类型、终态专题、
#          malformed 同 id 多行、超长/控制字符、CLI 成败、WAL 双 sidecar 读到未 checkpoint 新值、
#          WAL 缺 SHM 保守失败；并核「只读一次快照 + finally 回滚 + 关连接」与「不新建/不改库字节」。
# ORIGIN: kernel/autoresearch/topic_objective.py（被测实现）；
#          原仓库 `AutoDL实验/框架/code/runtime/topic_admission.py`
#          L163-184 `marker_for` / `build_objective`（原纯文本算法，测试里的期望值是**独立的字面常量**，
#          ⛔ 不调用被测函数自己算 expected）；L566-595 的准入阶段**不在**本模块范围；
#          kernel/autoresearch/runtime/topics.py（真实 topics schema 与字段语义）；
#          tests/test_topic_binding.py 的 fixture/WAL 写法（wal_autocheckpoint=0；no-shm 只复制主库+wal）。
# CUMULATIVE-DELTA: 首版。25→26 条：新增「同一读快照期间真实 WAL 并发提交 ⇒ 本次全旧、下一次
#          全新」的隔离用例，以及「CLI 不能覆盖 DB 正文 / 不能自述身份（argparse usage + rc 2，
#          不是 {ok:false} JSON）」的契约用例；快照用例补了失败路径的 finally 回滚/关连接检查与
#          malformed 同 id 三行（文案只声称「至少 2 行」）。全部用例只用测试自己临时目录里的**合成库**：
#          ⛔ 不打开任何真实专题库、⛔ 不建真实工作区、⛔ 不碰真实 goal / profile、⛔ 不联网、
#          ⛔ 不跑评测、⛔ 不安装任何东西。WAL 边界只核「主库与 -wal 字节不变、文件集合不增」；
#          ⛔ 不承诺 -shm（SQLite 锁文件）内部字节不变。
"""只读专题目标文本生成入口的真实行为测试（合成 SQLite 库）。"""
from __future__ import annotations

import hashlib
import json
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

from kernel.autoresearch.runtime.store import ReadonlyStore, Store  # noqa: E402
from kernel.autoresearch.runtime.topics import Topics  # noqa: E402
from kernel.autoresearch.topic_objective import (  # noqa: E402
    TopicObjectiveError,
    read_topic_objective,
)

NOW = '2026-01-01T00:00:00.000Z'

# ── 独立期望常量（⛔ 不用被测函数算，逐字对照原算法） ───────────────────────────
ALPHA_BODY = '把 证据 写全（中文 / emoji ✅）'
ALPHA_CRITERIA = '产物齐全，sha 对得上，且能加载'
ALPHA_OBJECTIVE = (
    '[观察者] 专题：alpha。目标：把 证据 写全（中文 / emoji ✅）。'
    '验收标准：产物齐全，sha 对得上，且能加载。'
)
FALLBACK_OBJECTIVE = (
    '[观察者] 专题：bare。目标：（专题 objective 未填写；按该专题 TOPIC.md 的目标推进）。'
)


def _sha(path: Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _file_names(directory: Path) -> list[str]:
    return sorted(path.name for path in Path(directory).iterdir() if path.is_file())


def _file_shas(directory: Path) -> dict[str, str]:
    return {path.name: _sha(path) for path in sorted(Path(directory).iterdir()) if path.is_file()}


class ObjectiveFixture(unittest.TestCase):
    """一个显式 workspaceRoot + 一个真实 public Topics schema 的合成专题库。"""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='topic_objective_')
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name) / 'ws'
        self.root.mkdir()
        self.state = self.root / 'state'
        self.state.mkdir()
        self.db = self.state / 'topics.sqlite'
        self.topics = Topics(Store(self.db))
        self._make_topics()

    # ── fixture 写入（只写合成库；Store.connect 是 autocommit，不需要 commit） ──

    def raw(self, sql: str, args: tuple = ()) -> None:
        conn = self.topics.store.connect()
        try:
            conn.execute(sql, args)
        finally:
            conn.close()

    def insert_topic(
        self, topic_id: str, *, objective='', criteria='', status: str = 'active', version=0,
    ) -> None:
        """按现有 public schema 直插一行（给会被 id 形状拒掉 / 需要坏类型的行用）。"""
        self.raw(
            'INSERT INTO topics (id,title,objective,completion_criteria,priority,status,version,'
            'generation,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
            (topic_id, f'合成 {topic_id}', objective, criteria, 2, status, version, 0,
             NOW, NOW, 'fixture'),
        )

    def _make_topics(self) -> None:
        self.topics.create_topic(
            'alpha', title='专题 alpha', objective=ALPHA_BODY,
            completion_criteria=ALPHA_CRITERIA,
        )
        # 有正文、无完成条件：末尾不应多补句号，也不该凭空造「验收标准」。
        self.topics.create_topic('no-criteria', title='只有目标', objective='只写目标')
        # 空 objective / 空条件：走原算法固定占位正文。
        self.topics.create_topic('bare', title='空目标专题')
        # paused：本入口**可读**，但结果仍是 not_admission、不 resume（与原准入 active-only 不同义）。
        self.topics.create_topic('paused-one', title='暂停专题', objective='暂停也要能读')
        self.raw("UPDATE topics SET status='paused' WHERE id='paused-one'")
        # 终态：completed / archived 都不许当目标来源。
        self.topics.create_topic('done', title='已完成专题', objective='完成后的旧目标')
        self.raw("UPDATE topics SET status='completed' WHERE id='done'")
        self.topics.create_topic('arch', title='已归档专题', objective='归档后的旧目标')
        self.raw("UPDATE topics SET status='archived' WHERE id='arch'")
        # 前缀兄弟：'alpha' 与 'alpha2' 各自独立，不许前缀冒充。
        self.topics.create_topic('alpha2', title='前缀兄弟', objective='另一个专题的目标')

    # ── 断言辅助 ──────────────────────────────────────────────────────────

    def read(self, topic_id: str, database: Path | None = None) -> dict:
        return read_topic_objective(
            str(self.root), str(database if database is not None else self.db), topic_id)

    def assert_error(
        self, code: str, topic_id: str = 'alpha', database: Path | None = None,
    ) -> TopicObjectiveError:
        with self.assertRaises(TopicObjectiveError) as caught:
            self.read(topic_id, database)
        self.assertEqual(caught.exception.code, code, str(caught.exception))
        return caught.exception


class ValidObjectiveTests(ObjectiveFixture):
    def test_unicode_body_and_criteria_match_original_algorithm_verbatim(self):
        result = self.read('alpha')
        self.assertEqual(result['topic_id'], 'alpha')
        self.assertEqual(result['status'], 'active')
        self.assertEqual(result['version'], 0)
        self.assertEqual(result['db_objective'], ALPHA_BODY)
        self.assertEqual(result['db_completion_criteria'], ALPHA_CRITERIA)
        self.assertEqual(result['marker'], '[观察者] 专题：alpha。')
        self.assertEqual(result['objective'], ALPHA_OBJECTIVE)
        self.assertTrue(result['objective'].startswith('[观察者] 专题：alpha。'))
        self.assertIs(result['used_fallback'], False)
        # 边界声明：只生成文本，不是准入、不建 goal。
        self.assertIs(result['not_admission'], True)
        self.assertIs(result['does_not_create_goal'], True)

    def test_empty_objective_uses_the_fixed_fallback_body_not_a_fake_db_value(self):
        result = self.read('bare')
        self.assertEqual(result['db_objective'], '')
        self.assertEqual(result['db_completion_criteria'], '')
        self.assertEqual(result['objective'], FALLBACK_OBJECTIVE)
        self.assertIs(result['used_fallback'], True)

    def test_criteria_ending_with_full_stop_is_not_doubled(self):
        self.topics.create_topic(
            'ends-with-stop', title='条件已带句号', objective='目标正文',
            completion_criteria='产物齐全。',
        )
        result = self.read('ends-with-stop')
        self.assertEqual(
            result['objective'],
            '[观察者] 专题：ends-with-stop。目标：目标正文。验收标准：产物齐全。',
        )

    def test_db_texts_are_returned_raw_while_generated_text_is_stripped(self):
        # 原算法 `.strip()`：生成文本去空白，但 `db_*` 必须是数据库原文（⛔ 不冒充已清理的值）。
        self.insert_topic('spaced', objective='  前后空格  ', criteria='条件  ')
        result = self.read('spaced')
        self.assertEqual(result['db_objective'], '  前后空格  ')
        self.assertEqual(result['db_completion_criteria'], '条件  ')
        self.assertEqual(
            result['objective'], '[观察者] 专题：spaced。目标：前后空格。验收标准：条件。')

    def test_objective_text_cannot_forge_the_marker_prefix(self):
        """正文里自带 marker 也只是正文：生成结果的逐字前缀仍指向**本专题**。"""
        self.insert_topic('spoof', objective='[观察者] 专题：other。目标：假的')
        result = self.read('spoof')
        self.assertEqual(
            result['objective'],
            '[观察者] 专题：spoof。目标：[观察者] 专题：other。目标：假的。',
        )
        self.assertEqual(result['marker'], '[观察者] 专题：spoof。')

    def test_paused_topic_generates_text_but_result_is_not_admission(self):
        result = self.read('paused-one')
        self.assertEqual(result['status'], 'paused')
        self.assertEqual(result['objective'], '[观察者] 专题：paused-one。目标：暂停也要能读。')
        # paused 只说明「可读」，⛔ 不表示准入通过、⛔ 不表示可以 resume。
        self.assertIs(result['not_admission'], True)
        self.assertIs(result['does_not_create_goal'], True)

    def test_db_updates_change_version_body_and_generated_text_together(self):
        first = self.read('alpha')
        self.assertEqual(first['version'], 0)
        self.assertEqual(first['objective'], ALPHA_OBJECTIVE)
        self.topics.set_topic_fields(
            'alpha', 0, objective='新目标正文', completion_criteria='新验收条件')
        second = self.read('alpha')
        self.assertEqual(second['version'], 1)
        self.assertEqual(second['db_objective'], '新目标正文')
        self.assertEqual(second['db_completion_criteria'], '新验收条件')
        self.assertEqual(
            second['objective'], '[观察者] 专题：alpha。目标：新目标正文。验收标准：新验收条件。')
        self.assertNotEqual(first['objective'], second['objective'])
        # 再过一版：版本继续单调前进，文本跟着最新库值走。
        self.topics.set_topic_fields('alpha', 1, objective='第三版目标')
        third = self.read('alpha')
        self.assertEqual(third['version'], 2)
        self.assertEqual(third['db_objective'], '第三版目标')
        self.assertEqual(
            third['objective'], '[观察者] 专题：alpha。目标：第三版目标。验收标准：新验收条件。')

    def test_topic_id_shape_is_the_intersection_and_never_rewritten(self):
        # 64 字符（原准入上限 ∩ 观察者 objective 解析的 1-96 不含点形状）整串可读。
        full = 'a' * 64
        self.insert_topic(full, objective='64 字符专题')
        self.assertEqual(self.read(full)['topic_id'], full)
        # 65 字符 / 含点 / 尾随换行 / 前后空白：都是**本入口不支持**的形状 ⇒ 结构化拒绝。
        for bad in ('a' * 65, 'dots.id', 'abc.def', 'trail\n', ' alpha', 'alpha '):
            with self.subTest(topic_id=bad):
                error = self.assert_error('topic-id-unsupported', bad)
                self.assertIn('不支持', str(error))
                self.assertIn('0,63', str(error))
        # 前缀不命中：'alph' 不是 'alpha'。
        self.assert_error('topic-not-found', 'alph')
        # 前缀兄弟各有自己的目标，不许串味。
        self.assertEqual(
            self.read('alpha2')['objective'],
            '[观察者] 专题：alpha2。目标：另一个专题的目标。',
        )

    def test_completed_and_archived_topics_are_unusable(self):
        for topic_id, status in (('done', 'completed'), ('arch', 'archived')):
            with self.subTest(topic_id=topic_id):
                error = self.assert_error('topic-status-unusable', topic_id)
                self.assertIn(status, str(error))
                self.assertIn('不 resume', str(error))

    def test_unknown_topic_is_not_reported_as_an_empty_objective(self):
        error = self.assert_error('topic-not-found', 'nope')
        self.assertIn('不返回成功空目标', str(error))

    def test_null_and_wrong_typed_fields_are_rejected_not_treated_as_empty(self):
        # public schema 里 objective/completion_criteria 是 NOT NULL，正常的坏值只能来自
        # malformed 表（缺约束/被改过）：这里用一个**列齐全但没约束**的合成表，逐行测坏类型。
        directory = self.root / 'bad-types'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute(
                'CREATE TABLE topics(id TEXT, status TEXT, version, '
                'objective, completion_criteria)')
            conn.executemany(
                'INSERT INTO topics VALUES(?,?,?,?,?)',
                [
                    ('null-body', 'active', 0, None, ''),
                    ('int-criteria', 'active', 0, '正文', 123),
                    ('neg-version', 'active', -1, '正文', ''),
                    ('str-version', 'active', 'abc', '正文', ''),
                    ('null-version', 'active', None, '正文', ''),
                ],
            )
            conn.commit()
        finally:
            conn.close()
        error = self.assert_error('topic-row-invalid', 'null-body', database=database)
        self.assertIn('objective', str(error))
        self.assertIn('NULL', str(error))
        error = self.assert_error('topic-row-invalid', 'int-criteria', database=database)
        self.assertIn('completion_criteria', str(error))
        error = self.assert_error('topic-version-invalid', 'neg-version', database=database)
        self.assertIn('-1', str(error))
        self.assert_error('topic-version-invalid', 'str-version', database=database)
        self.assert_error('topic-version-invalid', 'null-version', database=database)

    def test_overlong_objective_and_control_characters_are_rejected(self):
        # 边界：marker 18 + '目标：' 3 + body + '。' 1 = 20000 字符是**允许**的。
        self.insert_topic('long-one', objective='字' * 19978)
        self.assertEqual(len(self.read('long-one')['objective']), 20000)
        self.insert_topic('too-long', objective='字' * 19990)
        error = self.assert_error('objective-too-long', 'too-long')
        self.assertIn('20000', str(error))
        self.insert_topic('ctrl', objective='正常\x07正文')
        self.assert_error('objective-invalid', 'ctrl')

    def test_success_does_not_modify_database_bytes_or_add_files(self):
        before_names = _file_names(self.state)
        before_shas = _file_shas(self.state)
        self.assertEqual(
            self.read('alpha')['objective'], ALPHA_OBJECTIVE)
        self.assertEqual(_file_names(self.state), before_names, '只读生成不许新建文件')
        self.assertEqual(_file_shas(self.state), before_shas, '只读生成不许改库字节')

    def test_read_uses_one_begin_snapshot_then_rolls_back_and_closes(self):
        recorded = _RecordingConnection(ReadonlyStore.connect)
        # 用普通函数（描述符会绑定 store）当替身，而不是直接塞 bound method / 实例。
        patch = lambda store: recorded.connect_to(store)  # noqa: E731 - 只在这里当替身用
        with mock.patch.object(ReadonlyStore, 'connect', patch):
            result = self.read('alpha')
        self.assertEqual(result['objective'], ALPHA_OBJECTIVE)
        self.assertTrue(recorded.closed, '读连接必须关闭')
        statements = [sql for sql, _ in recorded.executed]
        self.assertIn('BEGIN', statements, '必须在一次只读 BEGIN 快照里读')
        self.assertIn('ROLLBACK', statements, 'finally 必须回滚（不留下写事务）')
        self.assertNotIn('COMMIT', statements, '只读入口不许提交')
        first_select = next(
            index for index, sql in enumerate(statements)
            if sql.lstrip().upper().startswith('SELECT'))
        self.assertLess(statements.index('BEGIN'), first_select, 'BEGIN 必须早于任何 SELECT')
        self.assertLess(statements.index('BEGIN'), statements.index('ROLLBACK'))
        # 精确读取必须是参数化 + COLLATE BINARY + LIMIT 2（防 collation 误命中 / malformed 多行）。
        topic_queries = [
            (sql, args) for sql, args in recorded.executed
            if 'FROM topics' in sql and '?' in sql
        ]
        self.assertEqual(len(topic_queries), 1, '同快照里只做一次专题行精确读取')
        sql, args = topic_queries[0]
        self.assertEqual(args, ('alpha',))
        self.assertIn('COLLATE BINARY', sql)
        self.assertIn('LIMIT 2', sql)

        # 失败路径同样要在 `finally` 里回滚 + 关连接（⛔ 不许把开事务的句柄漏出去）。
        bad_directory = self.root / 'snapshot-bad'
        bad_directory.mkdir()
        bad_database = bad_directory / 'topics.sqlite'
        conn = sqlite3.connect(str(bad_database))
        try:
            conn.execute(
                'CREATE TABLE topics(id TEXT, status TEXT, version, objective, completion_criteria)')
            conn.execute(
                'INSERT INTO topics VALUES(?,?,?,?,?)', ('null-body', 'active', 0, None, ''))
            conn.commit()
        finally:
            conn.close()
        for code, topic_id, database in (
            ('topic-status-unusable', 'done', None),
            ('topic-row-invalid', 'null-body', bad_database),
        ):
            with self.subTest(code=code):
                recorded.reset()
                with mock.patch.object(ReadonlyStore, 'connect', patch):
                    self.assert_error(code, topic_id, database)
                failure_statements = [sql for sql, _ in recorded.executed]
                self.assertTrue(recorded.closed, f'{code} 失败路径也必须关连接')
                self.assertIn('ROLLBACK', failure_statements, f'{code} 失败路径也必须回滚')
                self.assertNotIn('COMMIT', failure_statements, f'{code} 失败路径也不许提交')


class _RecordingConnection:
    """把 `ReadonlyStore.connect` 换成记录器：记 SQL/参数、关没关，其余委托真实连接。"""

    def __init__(self, real_connect):
        self._real_connect = real_connect
        self.executed: list[tuple[str, tuple]] = []
        self.closed = False
        self._conn = None

    def connect_to(self, store):
        """接上一条真实只读连接，自己作为记录代理返回（`finally` 关的就是这里的 close）。"""
        self._conn = self._real_connect(store)
        return self

    def reset(self):
        """同一测试里复用记录器再跑一次（清掉上一次的 SQL 与关闭标记）。"""
        self.executed = []
        self.closed = False
        self._conn = None

    def execute(self, sql, *args):
        self.executed.append((sql, tuple(args[0]) if args and isinstance(args[0], tuple) else ()))
        return self._conn.execute(sql, *args)

    @property
    def in_transaction(self):
        return self._conn.in_transaction

    def close(self):
        self.closed = True
        self._conn.close()

    def __getattr__(self, name):
        return getattr(self._conn, name)


class IdentityBoundaryTests(ObjectiveFixture):
    def test_binary_collation_keeps_topic_identity_exact(self):
        directory = self.root / 'collate'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute(
                'CREATE TABLE topics(id TEXT PRIMARY KEY COLLATE NOCASE, status TEXT, '
                'version INTEGER, objective TEXT, completion_criteria TEXT)')
            conn.execute(
                'INSERT INTO topics VALUES(?,?,?,?,?)', ('ALPHA', 'active', 0, '大写专题目标', ''))
            conn.commit()
        finally:
            conn.close()
        # 列默认 NOCASE 也不许把 'alpha' 误命中 'ALPHA'。
        self.assert_error('topic-not-found', 'alpha', database=database)
        # 命中时 topic_id 取 DB 实际值，⛔ 不做大小写/空白归一。
        result = self.read('ALPHA', database=database)
        self.assertEqual(result['topic_id'], 'ALPHA')
        self.assertEqual(
            result['objective'], '[观察者] 专题：ALPHA。目标：大写专题目标。')

    def test_duplicate_rows_in_malformed_table_are_ambiguous(self):
        """没有主键的 malformed 表里同 id 两行：⛔ 不随便挑一行当权威。"""
        directory = self.root / 'duplicate'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute(
                'CREATE TABLE topics(id TEXT, status TEXT, version INTEGER, '
                'objective TEXT, completion_criteria TEXT)')
            conn.executemany(
                'INSERT INTO topics VALUES(?,?,?,?,?)',
                [
                    ('dup', 'active', 0, '甲目标', ''),
                    ('dup', 'active', 0, '乙目标', ''),
                    ('dup', 'active', 0, '丙目标', ''),
                ],
            )
            conn.commit()
        finally:
            conn.close()
        error = self.assert_error('topic-ambiguous', 'dup', database=database)
        # LIMIT 2 只看到前 2 行 ⇒ 文案只能声称「至少 2 行」，不报精确总数。
        self.assertIn('至少 2 行', str(error))


class ReadFailureTests(ObjectiveFixture):
    def test_relative_paths_are_rejected(self):
        for root, database in (('ws', str(self.db)), (str(self.root), 'state/topics.sqlite')):
            with self.subTest(root=root, database=database):
                with self.assertRaises(TopicObjectiveError) as caught:
                    read_topic_objective(root, database, 'alpha')
                self.assertEqual(caught.exception.code, 'invalid-argument')
                self.assertIn('绝对路径', str(caught.exception))

    def test_database_outside_workspace_root_is_rejected(self):
        outside = Path(self._tmp.name) / 'outside.sqlite'
        shutil.copyfile(self.db, outside)
        before = _sha(outside)
        error = self.assert_error('database-outside-workspace', 'alpha', database=outside)
        self.assertIn('canonical', str(error))
        self.assertEqual(_sha(outside), before, '越界库也不许被读坏/改写')
        # 库等于 root（目录）也不算「位于 root 之内」。
        self.assert_error('database-outside-workspace', 'alpha', database=self.root)

    def test_workspace_root_must_be_an_existing_directory(self):
        missing_root = Path(self._tmp.name) / 'no-such-root'
        with self.assertRaises(TopicObjectiveError) as caught:
            read_topic_objective(str(missing_root), str(self.db), 'alpha')
        self.assertEqual(caught.exception.code, 'workspace-root-invalid')
        self.assertFalse(missing_root.exists(), '不许创建 workspaceRoot')

    def test_missing_and_bad_database_are_structured_failures(self):
        missing = self.root / 'state' / 'missing.sqlite'
        self.assert_error('database-missing', 'alpha', database=missing)
        self.assertFalse(missing.exists(), '缺库时不许建库')
        bad = self.root / 'state' / 'bad.sqlite'
        bad.write_bytes(b'this is not a sqlite database, just bytes')
        before = _sha(bad)
        self.assert_error('database-not-sqlite', 'alpha', database=bad)
        self.assertEqual(_sha(bad), before, '坏库也不许被改写')

    def test_missing_table_and_missing_columns_are_structured_failures(self):
        no_table = self.root / 'no-table'
        no_table.mkdir()
        database = no_table / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute('CREATE TABLE unrelated(x INTEGER)')
            conn.commit()
        finally:
            conn.close()
        self.assert_error('schema-missing-table', 'alpha', database=database)

        directory = self.root / 'no-column'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        conn = sqlite3.connect(str(database))
        try:
            conn.execute('CREATE TABLE topics(id TEXT, status TEXT, version INTEGER)')
            conn.commit()
        finally:
            conn.close()
        error = self.assert_error('schema-missing-column', 'alpha', database=database)
        self.assertIn('objective', str(error))
        self.assertIn('completion_criteria', str(error))


class WalBoundaryTests(ObjectiveFixture):
    """WAL sidecar 边界：只核主库/-wal 字节与文件集合；⛔ 不承诺 -shm 内部字节不变。"""

    def _start_wal_writer(self, database: Path) -> sqlite3.Connection:
        writer = sqlite3.connect(str(database))
        writer.execute('PRAGMA journal_mode=WAL')
        writer.execute('PRAGMA wal_autocheckpoint=0')
        return writer

    def test_live_wal_reads_uncheckpointed_new_value_without_creating_files(self):
        directory = self.root / 'wal-live'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        topics = Topics(Store(database))
        topics.create_topic('live-alpha', title='WAL 专题', objective='旧目标正文')
        writer = self._start_wal_writer(database)
        self.addCleanup(writer.close)
        try:
            writer.execute(
                'UPDATE topics SET objective=?,completion_criteria=?,version=version+1 '
                'WHERE id=?',
                ('WAL 里未 checkpoint 的新目标', 'WAL 新条件', 'live-alpha'),
            )
            writer.commit()
            wal = Path(str(database) + '-wal')
            shm = Path(str(database) + '-shm')
            self.assertTrue(wal.is_file(), '夹具必须有 -wal')
            self.assertTrue(shm.is_file(), 'writer 还开着时 -shm 应在')
            before_names = _file_names(directory)
            before_main = _sha(database)
            before_wal = _sha(wal)

            result = read_topic_objective(str(self.root), str(database), 'live-alpha')
            # 主库尚未 checkpoint，新值只在 -wal 里：必须读到新值，⛔ 不许静默读旧主库。
            self.assertEqual(result['db_objective'], 'WAL 里未 checkpoint 的新目标')
            self.assertEqual(result['db_completion_criteria'], 'WAL 新条件')
            self.assertEqual(result['version'], 1)
            self.assertEqual(
                result['objective'],
                '[观察者] 专题：live-alpha。目标：WAL 里未 checkpoint 的新目标。'
                '验收标准：WAL 新条件。',
            )
            self.assertEqual(_file_names(directory), before_names, '只读不许新增文件')
            self.assertEqual(_sha(database), before_main, '只读不许改主库字节')
            self.assertEqual(_sha(wal), before_wal, '只读不许改 -wal 字节')
        finally:
            writer.execute('PRAGMA wal_checkpoint(TRUNCATE)')

    def test_wal_without_shared_memory_fails_conservatively_without_creating_files(self):
        source_dir = self.root / 'wal-source'
        source_dir.mkdir()
        source = source_dir / 'topics.sqlite'
        shutil.copyfile(self.db, source)
        writer = self._start_wal_writer(source)
        try:
            writer.execute("UPDATE topics SET objective='只在 -wal 里的新目标' WHERE id='alpha'")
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
        error = self.assert_error('database-wal-ambiguous', 'alpha', database=fixture)
        self.assertIn('-shm', str(error))
        self.assertEqual(_file_names(fixture_dir), before_names, 'WAL 歧义失败不许创建 -shm/-wal')
        self.assertEqual(_file_shas(fixture_dir), before_shas, 'WAL 歧义失败不许改主库/-wal 字节')

    def test_snapshot_is_isolated_from_a_commit_that_lands_mid_read(self):
        """真实 WAL 并发：schema 读完、专题行还没读时，另一个 writer 提交新值。

        下一次读必须看到**新值**，而本次读必须三者（正文/条件/版本）全旧 —— 这证明的是
        WAL 里同一只读事务的一致快照，而不是「日志里出现过 BEGIN 字样」。
        """
        directory = self.root / 'wal-race'
        directory.mkdir()
        database = directory / 'topics.sqlite'
        topics = Topics(Store(database))
        topics.create_topic(
            'race-one', title='并发切换', objective='旧正文', completion_criteria='旧条件')
        writer = self._start_wal_writer(database)

        def _finish():
            try:
                writer.execute('PRAGMA wal_checkpoint(TRUNCATE)')
            finally:
                writer.close()

        self.addCleanup(_finish)
        # 先做一次「值不变」的写入并提交：确保 -wal/-shm 真的存在，本次读才会走 mode=ro 的
        # 共享内存读路径（否则 ReadonlyStore 会选 immutable=1，看不到并发提交）。
        writer.execute("UPDATE topics SET objective='旧正文' WHERE id='race-one'")
        writer.commit()
        self.assertTrue(Path(str(database) + '-wal').is_file(), '夹具必须真的处于 WAL')
        self.assertTrue(Path(str(database) + '-shm').is_file(), '夹具必须有 -shm')
        real_connect = ReadonlyStore.connect
        committed: list[bool] = []

        def commit_new_values():
            writer.execute(
                'UPDATE topics SET objective=?,completion_criteria=?,version=version+1 '
                'WHERE id=?',
                ('新正文', '新条件', 'race-one'),
            )
            writer.commit()
            committed.append(True)

        with mock.patch.object(
                ReadonlyStore, 'connect',
                lambda store: _RaceConnection(real_connect(store), commit_new_values)):
            during = read_topic_objective(str(self.root), str(database), 'race-one')
        self.assertTrue(committed, '并发写必须在本次读的 BEGIN 快照期间真的提交成功')
        # 本次读：三者全是提交前的一致旧值（不是「随便挑一条新一条旧」）。
        self.assertEqual(during['db_objective'], '旧正文')
        self.assertEqual(during['db_completion_criteria'], '旧条件')
        self.assertEqual(during['version'], 0)
        self.assertEqual(during['objective'], '[观察者] 专题：race-one。目标：旧正文。验收标准：旧条件。')
        # 下一次读（新事务）才看到新值。
        after = read_topic_objective(str(self.root), str(database), 'race-one')
        self.assertEqual(after['db_objective'], '新正文')
        self.assertEqual(after['db_completion_criteria'], '新条件')
        self.assertEqual(after['version'], 1)
        self.assertEqual(after['objective'], '[观察者] 专题：race-one。目标：新正文。验收标准：新条件。')


class _RaceConnection:
    """真实只读连接 + 在**专题行查询真正执行之前**触发一次外部写（制造 WAL 并发提交）。

    触发点选在这里而不是「第一条 SELECT 之后」：此时 `_read_schema()` 已经把 schema 读完，
    只读事务的快照已经建立，而专题行还没读 —— 时序确定，不依赖行取用/步进的细节。
    """

    def __init__(self, real, before_topic_read):
        self._conn = real
        self._before_topic_read = before_topic_read
        self._fired = False

    def execute(self, sql, *args):
        if not self._fired and 'FROM topics' in sql and '?' in sql:
            self._fired = True
            self._before_topic_read()
        return self._conn.execute(sql, *args)

    @property
    def in_transaction(self):
        return self._conn.in_transaction

    def close(self):
        self._conn.close()

    def __getattr__(self, name):
        return getattr(self._conn, name)


class CliTests(ObjectiveFixture):
    def run_cli(self, *argv: str) -> subprocess.CompletedProcess:
        return subprocess.run(
            [sys.executable, '-X', 'utf8', '-B', '-m', 'kernel.autoresearch.topic_objective',
             *argv],
            cwd=str(ROOT), capture_output=True, text=True, encoding='utf-8', errors='replace',
        )

    def test_cli_success_prints_only_generated_text_fields(self):
        result = self.run_cli(
            '--workspace-root', str(self.root), '--database', str(self.db),
            '--topic-id', 'alpha',
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        payload = json.loads(result.stdout)
        self.assertTrue(payload['ok'])
        self.assertEqual(payload['objective'], ALPHA_OBJECTIVE)
        self.assertEqual(payload['topic_id'], 'alpha')
        self.assertEqual(payload['version'], 0)
        self.assertIs(payload['not_admission'], True)
        self.assertIs(payload['does_not_create_goal'], True)
        # ⛔ 不输出任何伪造的 native API 执行 / goal 状态证明：字段集合就是全部输出。
        self.assertEqual(
            sorted(payload),
            ['db_completion_criteria', 'db_objective', 'does_not_create_goal', 'marker',
             'not_admission', 'objective', 'ok', 'status', 'topic_id', 'used_fallback', 'version'],
        )
        self.assertEqual(result.stderr.strip(), '')

    def test_cli_failures_are_structured_with_rc2(self):
        missing = self.root / 'state' / 'missing.sqlite'
        cases = [
            (('--database', str(missing), '--topic-id', 'alpha'), 'database-missing'),
            (('--database', str(self.db), '--topic-id', 'dots.id'), 'topic-id-unsupported'),
            (('--database', str(self.db), '--topic-id', 'done'), 'topic-status-unusable'),
        ]
        for extra, code in cases:
            with self.subTest(code=code):
                result = self.run_cli('--workspace-root', str(self.root), *extra)
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                payload = json.loads(result.stdout)
                self.assertIs(payload['ok'], False)
                self.assertEqual(payload['code'], code)
                self.assertTrue(payload['error'])
                self.assertNotIn('objective', payload)
        self.assertFalse(missing.exists(), '失败路径也不许建库')

    def test_cli_cannot_override_db_values_or_declare_an_identity(self):
        """完整合法参数之后追加覆盖/自述参数 ⇒ argparse usage 错误，⛔ 不是成功 JSON。

        ⚠️ 这类**参数用法错误**与「查询/生成失败」不同：argparse 把 usage 打到 stderr、rc 2，
        不走 `{ok:false, code, error}`。这里只断言 rc 与「没有成功输出」，不强行 json.loads usage。
        """
        base = ['--workspace-root', str(self.root), '--database', str(self.db),
                '--topic-id', 'alpha']
        for extra in (
            ('--objective', '伪造正文'),
            ('--completion-criteria', '伪造条件'),
            ('--session-id', 'fake-session'),
            ('--activation', 'armed'),
        ):
            with self.subTest(extra=extra):
                result = self.run_cli(*base, *extra)
                self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
                self.assertIn('unrecognized arguments', result.stderr)
                self.assertNotIn('"ok": true', result.stdout)
                self.assertNotIn('[观察者]', result.stdout)
                self.assertNotIn('伪造正文', result.stdout)


if __name__ == '__main__':
    unittest.main(verbosity=2)
