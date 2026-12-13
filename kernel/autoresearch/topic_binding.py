# GENERATED-BY: DSH subagent（binding-round5 离线接缝，2026-12-07）
# LAST-EDIT: 首版（2026-12-07）。只读绑定查询 + 显式绝对库路径 CLI。
# PURPOSE: 供 Node 宿主工具按**显式绝对库路径**查询「当前会话有效专题绑定」；⛔ 不建库、⛔ 不迁移 schema、
#          ⛔ 不创建 -wal/-shm、⛔ 不推 cwd、⛔ 不 fallback 旧 `install/dsh-status-review` 默认库位置。
# ORIGIN: kernel/adapters/dsh-source/dsh-status-review/binding.mjs 的 SQL（当前代际 · open 且未结束任期 ·
#          active/paused · leader 与 session 两端都要精确规范化）＋ kernel/autoresearch/runtime/store.py 的
#          `ReadonlyStore.connect()`（WAL 库按 sidecar 实况选 mode=ro / immutable=1，读不创建文件）。
# CUMULATIVE-DELTA: 首版。CLI：
#            python -X utf8 -B -m kernel.autoresearch.topic_binding \
#                --workspace-root ABS --database ABS --session-id SID
#          成功 stdout 只输出 {"ok":true,"rows":[{"id":...,"generation":...,"session_id":...}]}（rc 0）；
#          失败输出 {"ok":false,"code":...,"error":...}（rc 2）。缺库 / 坏库 / 缺表 / 缺列 / WAL 歧义
#          ⛔ 一律不返回成功空 rows。查询在**一次只读事务快照**里完成，`finally` 关连接。
# 边界：只读给定库（含合成库）；⛔ 不写、⛔ 不建目录、⛔ 不联网、⛔ 不读 profile、⛔ 不调 SDK。
"""只读查询「当前会话有效专题绑定」，库路径必须显式且绝对。

接口（父已定）：

* `query_bound_topics(workspace_root, database_path, session_id)` → `[{id, generation, session_id}]`
  - `workspace_root` / `database_path` 必须是**绝对路径**；canonical 化后库必须**位于** root 之内
    （拒绝越界、junction/symlink 逃逸）；
  - 复用 `ReadonlyStore.connect()`：不建库、不迁移、不创建 -wal/-shm；
  - SQL 语义与原 `binding.mjs` 一致：`t.leader_generation=t.generation`、任期 `status='open'` 且
    `ended_at IS NULL`、专题 `status IN ('active','paused')`，leader 与 session 两端都按「去掉一个
    `session-` 前缀」后的值精确比较；
  - 返回行按 topic id 安全 regex（`^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$`）过滤。
* 失败抛 `TopicBindingError`（带 `.code`）；CLI 把它转成 `{ok:false, code, error}`。

读不到的就说读不到：缺库 / 坏库 / 缺表 / 缺列 / WAL 歧义都抛错，⛔ 不返回伪装成「没有绑定」的空 rows。
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch.runtime.store import (  # noqa: E402
    ReadonlyStore,
    StoreError,
    sqlite_header,
)

#: 与 binding.mjs 逐字相同的 topic id 安全过滤（防注入进观察者侧的通知键）。
TOPIC_ID_RE = re.compile(r'^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$')

#: 与原 binding.mjs 的 SQL 逐字同义（只把两个 `?` 留给调用方传 bare(sessionId)）。
BINDING_SQL = """SELECT t.id,t.generation,s.session_id FROM topics t
      JOIN topic_sessions s ON s.topic_id=t.id AND s.generation=t.leader_generation
      WHERE t.leader_generation=t.generation AND s.status='open' AND s.ended_at IS NULL
      AND t.status IN ('active','paused')
      AND (CASE WHEN t.leader_session_id LIKE 'session-%' THEN substr(t.leader_session_id,9) ELSE t.leader_session_id END)=?
      AND (CASE WHEN s.session_id LIKE 'session-%' THEN substr(s.session_id,9) ELSE s.session_id END)=?"""

#: 查询前必须真实存在的表与列（缺一个就报不可判，⛔ 不按新 schema 补）。
REQUIRED_SCHEMA = {
    'topics': ('id', 'status', 'generation', 'leader_generation', 'leader_session_id'),
    'topic_sessions': ('topic_id', 'session_id', 'generation', 'status', 'ended_at'),
}


class TopicBindingError(RuntimeError):
    """结构化只读绑定失败；`code` 给 Node 侧映射（观察者统一映射成 binding-read-failed）。"""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = str(code)
        self.message = str(message)


def _bare_session_id(value: Any) -> str:
    """与原 binding.mjs 的 `bare()` 同义：非字符串 ⇒ 空；只去掉**一个** `session-` 前缀。"""
    if not isinstance(value, str):
        return ''
    return value[8:] if value.startswith('session-') else value


def _require_absolute(name: str, value: Any) -> Path:
    if not isinstance(value, (str, bytes, os.PathLike)) or isinstance(value, bytes):
        raise TopicBindingError('invalid-argument', f'{name} 必须是显式绝对路径（收到 {type(value).__name__}）')
    text = str(value)
    if not text.strip():
        raise TopicBindingError('invalid-argument', f'{name} 必须是非空绝对路径')
    if not os.path.isabs(text):
        raise TopicBindingError(
            'invalid-argument',
            f'{name} 必须是绝对路径（收到 {text!r}）；⛔ 不推 cwd、⛔ 不用旧 install 默认路径',
        )
    return Path(text)


def _canonical(path: Path) -> str:
    """规范路径：从最近的**已存在**祖先 realpath 出发，再接剩余段（挡 junction/symlink 逃逸）。

    ⛔ 解析失败（OSError / 路径循环 RuntimeError）**不放行**：退化成词法绝对路径会把「没核过的位置」
    当成已核验包含 ⇒ 一律 `path-unresolvable` 失败关闭。
    """
    try:
        resolved = path.resolve(strict=False)
    except (OSError, RuntimeError) as exc:
        raise TopicBindingError(
            'path-unresolvable',
            f'路径无法 canonical 化（拒绝按词法放行）：{path}（{type(exc).__name__}: {exc}）',
        ) from exc
    return os.path.normcase(str(resolved))


def _require_inside(root: Path, database: Path) -> None:
    root_canonical = _canonical(root)
    database_canonical = _canonical(database)
    try:
        relative = os.path.relpath(database_canonical, root_canonical)
    except ValueError as exc:
        # 跨驱动器等无法比较的情形=无法证明包含 ⇒ 结构化失败，⛔ 不泄漏未结构化异常。
        raise TopicBindingError(
            'database-outside-workspace',
            f'无法比较库与工作区根的相对路径（跨盘/不可判）：database={database_canonical} '
            f'root={root_canonical}（{type(exc).__name__}: {exc}）',
        ) from exc
    if relative in ('.', os.pardir) or relative.startswith(os.pardir + os.sep) or os.path.isabs(relative):
        raise TopicBindingError(
            'database-outside-workspace',
            f'专题库不在显式工作区根内（canonical）：database={database_canonical} root={root_canonical}',
        )


def _sqlite_header_or_raise(database: Path) -> dict:
    try:
        size = database.stat().st_size
    except OSError as exc:
        raise TopicBindingError('database-missing', f'专题库不存在或不可读（只读不建库）：{database}（{exc}）') from exc
    if size == 0:
        raise TopicBindingError('database-not-sqlite', f'专题库是 0 字节文件，不是 SQLite 库：{database}')
    header = sqlite_header(database)
    if header is None:
        raise TopicBindingError('database-not-sqlite', f'专题库不是 SQLite（文件头不符）⇒ 不可判：{database}')
    return header


def _wal_ambiguity(database: Path, header: dict) -> None:
    """WAL 头 + 有 -wal 无 -shm：可能缺未 checkpoint 的已提交数据 ⇒ 保守失败（⛔ 不静默读旧主库）。"""
    if header.get('read_version') != 2:
        return
    wal = Path(str(database) + '-wal')
    shm = Path(str(database) + '-shm')
    if wal.is_file() and not shm.is_file():
        raise TopicBindingError(
            'database-wal-ambiguous',
            f'WAL 主库存在 -wal 但没有 -shm：可能缺尚未 checkpoint 的已提交数据；只读不能静默按旧主库读，'
            f'也不能创建 -shm ⇒ 不可判：{database}',
        )


def _read_schema(conn: sqlite3.Connection) -> dict:
    """同一事务快照里读 `sqlite_master` + `PRAGMA table_info`；只报真实存在的表/列。"""
    tables = {}
    names = [row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")]
    for name in names:
        quoted = str(name).replace('"', '""')
        tables[str(name)] = frozenset(row[1] for row in conn.execute(f'PRAGMA table_info("{quoted}")'))
    return tables


def _require_schema(schema: dict) -> None:
    missing_tables = [name for name in REQUIRED_SCHEMA if name not in schema]
    if missing_tables:
        raise TopicBindingError(
            'schema-missing-table',
            f'专题库缺少必需表：{",".join(missing_tables)}（⛔ 不按新 schema 建表、⛔ 不迁移）',
        )
    for table, columns in REQUIRED_SCHEMA.items():
        missing = [column for column in columns if column not in schema[table]]
        if missing:
            raise TopicBindingError(
                'schema-missing-column',
                f'表 {table} 缺少必需列：{",".join(missing)}（⛔ 不补列、⛔ 不迁移）',
            )


def _map_store_error(exc: StoreError, database: Path) -> TopicBindingError:
    text = str(exc)
    if '不是 SQLite' in text:
        return TopicBindingError('database-not-sqlite', f'{text}（{database}）')
    if '不存在' in text:
        return TopicBindingError('database-missing', f'{text}（{database}）')
    if '-wal' in text or '-shm' in text or 'WAL' in text or '不可判' in text:
        return TopicBindingError('database-wal-ambiguous', f'{text}（{database}）')
    return TopicBindingError('database-unreadable', f'{text}（{database}）')


def query_bound_topics(workspace_root: Any, database_path: Any, session_id: Any) -> list[dict]:
    """只读查询当前会话的有效专题绑定。

    * 只查**显式绝对库路径**：root 与 database 都必须绝对；canonical 化后 database 必须位于 root 内
      （拒绝 `..` 越界与 junction/symlink 逃逸）；⛔ 不推 cwd、⛔ 不 fallback 旧默认库位置。
    * 复用一个 `ReadonlyStore.connect()` 连接，在**一次只读事务快照**里做 schema 核对 + 查询；
      `finally` 里回滚（如仍开事务）并关连接；读不创建 -wal/-shm。
    * 缺库 / 坏库 / 缺表 / 缺列 / WAL 歧义 ⇒ 抛 `TopicBindingError`，⛔ 不返回成功空 rows。
    """
    root = _require_absolute('workspace_root', workspace_root)
    database = _require_absolute('database_path', database_path)
    if not root.is_dir():
        raise TopicBindingError('workspace-root-invalid', f'工作区根不是已存在目录：{root}（⛔ 不创建）')
    _require_inside(root, database)
    if not database.is_file():
        raise TopicBindingError('database-missing', f'专题库不存在（只读不建库）：{database}')
    header = _sqlite_header_or_raise(database)
    _wal_ambiguity(database, header)

    bare = _bare_session_id(session_id)
    store = ReadonlyStore(database)
    try:
        conn = store.connect()
    except StoreError as exc:
        raise _map_store_error(exc, database) from exc

    try:
        conn.execute('BEGIN')
        schema = _read_schema(conn)
        _require_schema(schema)
        if not bare:
            return []
        try:
            rows = [dict(row) for row in conn.execute(BINDING_SQL, (bare, bare))]
        except sqlite3.Error as exc:
            raise TopicBindingError('query-failed', f'绑定查询失败：{type(exc).__name__}: {exc}') from exc
        return [
            {'id': row['id'], 'generation': row['generation'], 'session_id': row['session_id']}
            for row in rows
            # fullmatch：Python 的 `$` 允许尾随换行，而安全正则的意图是**整串** id。
            if isinstance(row.get('id'), str) and TOPIC_ID_RE.fullmatch(row['id'])
        ]
    except sqlite3.Error as exc:
        raise TopicBindingError('query-failed', f'读专题库失败：{type(exc).__name__}: {exc}') from exc
    finally:
        try:
            if conn.in_transaction:
                conn.execute('ROLLBACK')
        finally:
            conn.close()


def _emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, sort_keys=True) + '\n')
    sys.stdout.flush()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog='python -m kernel.autoresearch.topic_binding',
        description='只读查询当前会话有效专题绑定；库路径必须显式且绝对。',
    )
    parser.add_argument('--workspace-root', required=True, help='显式绝对工作区根（canonical 必须包含库）')
    parser.add_argument('--database', required=True, help='显式绝对专题库路径（⛔ 不 fallback 旧默认位置）')
    parser.add_argument('--session-id', required=True, help='会话 ID（server 侧按去掉一个 session- 前缀精确比较）')
    args = parser.parse_args(argv)
    try:
        rows = query_bound_topics(args.workspace_root, args.database, args.session_id)
    except TopicBindingError as exc:
        _emit({'ok': False, 'code': exc.code, 'error': exc.message})
        return 2
    except Exception as exc:  # noqa: BLE001 - CLI 必须把任何未预期失败说成失败，⛔ 不静默成功
        _emit({'ok': False, 'code': 'query-failed', 'error': f'{type(exc).__name__}: {exc}'})
        return 2
    _emit({'ok': True, 'rows': rows})
    return 0


if __name__ == '__main__':
    sys.exit(main())
