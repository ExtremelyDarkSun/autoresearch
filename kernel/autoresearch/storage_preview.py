# GENERATED-BY: DSH subagent, 2026-12-15 +08:00
# LAST-EDIT: 2026-12-24 工作区内框架维护入口。此前：2026-12-16 内存试迁结构校验显式启用 current_only=True：只接受 1 份活动路由与 1 份活动阅读清单；原有字段/路径检查与只读预览不变
# PURPOSE: 只读预览工作轮存储升级：原库不写、不输出表数据、不保存私有副本
# ORIGIN: 用户要求（同根 maintenance.inspect_workspace、受管清单、布局标记与 project_layout 路由/阅读登记/结构校验；复用 work_round._create_round_schema 做内存升级/回滚预览）
# CUMULATIVE-DELTA: 允许经清单核验的直属 framework 源码目录，角色与部署授权不变。此前：2026-12-16 `_validate_database_structure` 显式传 `current_only=True`，按现行面排除 temp/archive/历史副本，要求活动路由与活动阅读清单各恰好 1 份（冲突或缺件仍拒绝），require_local 与全部原有字段/路径校验保留；只影响内存试迁，不改完整 layout-check、安装与宿主。此前：首版 scope_sha256/inputs 算法兼容 ws-round-storage.py；复核补快照前后框架根校验、64 MiB 先判后读、临时存储入内存与 trusted_schema=OFF；本轮以 database_only/read_only 范围取代完整 layout 文档链接校验，结构/路由故障仍阻断，结果明确不代表文档校验通过。
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

from . import maintenance, project_layout, work_round, workspace_layout

_STATE_DIR = '.autoresearch'
_MANIFEST_NAME = 'layout-manifest.json'
_DATABASE_NAME = 'runtime.sqlite3'
_SIDECARS = ('-wal', '-shm', '-journal')
_MAX_BYTES = 64 * 1024 * 1024
_EXPECTED_TOPIC_OBJECTS = 4
_EXPECTED_ROUND_OBJECTS = 13
_OPERATION = 'initialize-missing-only/v1'


def _is_link(path: Path) -> bool:
    return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())


def _fingerprint(path: Path) -> str:
    if not path.is_absolute() or not path.is_file() or path.resolve() != path \
            or path.stat().st_nlink != 1:
        raise ValueError('目标必须是独立的普通文件')
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def _has_sidecars(database: Path) -> bool:
    return any(Path(str(database) + suffix).exists() or _is_link(Path(str(database) + suffix))
               for suffix in _SIDECARS)


def _manifest_snapshot(path: Path):
    if not path.is_absolute() or not path.is_file() or path.resolve() != path \
            or path.stat().st_nlink != 1 or _is_link(path):
        raise ValueError('清单必须是独立的普通文件')
    before = _identity(path)
    data = path.read_bytes()
    if len(data) != before[3] or _identity(path) != before:
        raise ValueError('清单在读取期间发生变化')
    return data, hashlib.sha256(data).hexdigest()


def _require_manifest_authorized(workspace: Path, framework: Path) -> None:
    info = maintenance._inspect_manifest(workspace, framework)
    if not isinstance(info, dict) or info.get('status') != 'ok' \
            or info.get('same_framework_root') is not True:
        raise ValueError('工作区清单未通过框架根核对')


def _check_manifest_document(data: bytes, framework: Path) -> None:
    try:
        doc = json.loads(data.decode('utf-8'))
    except (UnicodeDecodeError, ValueError) as exc:
        raise ValueError('工作区清单不是合法 UTF-8 JSON') from exc
    if not isinstance(doc, dict) or doc.get('format') != 1 \
            or doc.get('profile') != 'agent-harness':
        raise ValueError('只支持 format=1 的 agent-harness 工作区')
    recorded = doc.get('framework_root')
    if not isinstance(recorded, str) or not recorded.strip():
        raise ValueError('清单缺少 framework_root，无法确认框架根')
    recorded_path = Path(recorded)
    if not recorded_path.is_absolute():
        raise ValueError('清单 framework_root 必须是绝对路径')
    try:
        canonical = recorded_path.resolve(strict=True)
    except OSError as exc:
        raise ValueError('清单 framework_root 无法解析') from exc
    if not maintenance._same_path(canonical, framework):
        raise ValueError('清单 framework_root 与当前框架根不匹配')


def _identity(database: Path):
    stat = database.stat()
    return (stat.st_dev, stat.st_ino, stat.st_nlink, stat.st_size, stat.st_mtime_ns)


def _master_without_round(conn):
    rows = conn.execute('SELECT type,name,tbl_name,sql FROM sqlite_master').fetchall()
    items = []
    for row in rows:
        name, table = str(row[1] or ''), str(row[2] or '')
        if name.lower().startswith('wr_') or table.lower().startswith('wr_'):
            continue
        items.append((str(row[0] or ''), name, table, str(row[3] or '')))
    return sorted(items)


def _preserved_table_names(conn) -> list[str]:
    rows = conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall()
    return [str(row[0]) for row in rows
            if not str(row[0]).lower().startswith('wr_')
            and not str(row[0]).lower().startswith('sqlite_')]


def _table_digest(conn, name: str) -> str:
    quoted = '"' + name.replace('"', '""') + '"'
    cursor = conn.execute(f'SELECT * FROM {quoted}')
    digest = hashlib.sha256()
    columns = tuple(item[0] for item in (cursor.description or ()))
    digest.update(repr(columns).encode('utf-8', errors='backslashreplace'))
    for row in cursor:
        digest.update(repr(tuple(row)).encode('utf-8', errors='backslashreplace'))
    return digest.hexdigest()


def _check_integrity(conn) -> None:
    rows = conn.execute('PRAGMA integrity_check').fetchall()
    if rows != [('ok',)]:
        raise ValueError('数据库完整性校验失败')
    if conn.execute('PRAGMA foreign_key_check').fetchall():
        raise ValueError('数据库外键校验失败')


def _validate_database_structure(workspace: Path) -> None:
    """只校验布局标记、机器清单结构与路由/阅读路径；不扫描 Markdown 文档链接。"""
    try:
        layout = workspace_layout.resolve_layout(workspace)
    except (ValueError, OSError) as exc:
        raise ValueError('工作区布局标记无效：' + str(exc)) from exc
    if not layout.marked or layout.directories() != workspace_layout.CHINESE_LAYOUT_DIRECTORIES:
        raise ValueError('工作区布局标记未通过')
    generated = (workspace / _STATE_DIR / _MANIFEST_NAME).is_file()
    routes = project_layout._validate_context_routes(
        workspace, require_local=True, current_only=True)
    reading = project_layout._validate_reading_plans(workspace, current_only=True)
    errors = []
    errors.extend(routes.get('errors') or [])
    errors.extend(reading.get('errors') or [])
    errors.extend(project_layout._structure_errors(workspace, generated, routes, reading))
    if routes.get('manifests') != 1:
        errors.append('活动 context_routes.json 必须恰好一份，实际 '
                      + str(routes.get('manifests')) + ' 份')
    if reading.get('manifests') != 1:
        errors.append('活动 reading_required.json 必须恰好一份，实际 '
                      + str(reading.get('manifests')) + ' 份')
    if errors:
        raise ValueError('工作区结构或路由校验未通过：' + '；'.join(str(item) for item in errors))


def _preview(workspace: Path) -> dict:
    workspace = Path(workspace)
    if not workspace.is_absolute():
        raise ValueError('工作区必须是绝对路径')
    if not workspace.is_dir():
        raise ValueError('工作区不存在或不是目录')
    if workspace.resolve() != workspace:
        raise ValueError('工作区路径必须已解析且不含链接')
    framework = Path(maintenance.ROOT).resolve()
    if not framework.is_dir() or framework.resolve(strict=True) != framework:
        raise ValueError('框架目录无效')
    if (workspace.is_relative_to(framework) or framework.is_relative_to(workspace)) and not maintenance.embedded_framework(workspace, framework):
        raise ValueError('工作区与框架目录必须独立')
    diagnosis = maintenance.inspect_workspace(workspace)
    if not isinstance(diagnosis, dict) or diagnosis.get('blockers') != ['storage_missing'] \
            or diagnosis.get('storage') != 'missing':
        raise ValueError('工作区诊断必须仅有 storage_missing')
    _validate_database_structure(workspace)

    state = workspace / _STATE_DIR
    manifest = state / _MANIFEST_NAME
    database = state / _DATABASE_NAME
    if _is_link(state) or _is_link(manifest) or _is_link(database):
        raise ValueError('状态目录、清单或数据库是链接，拒绝跟随')
    if not manifest.is_file():
        raise ValueError('缺少工作区清单')
    if not database.is_file() or database.resolve() != database \
            or database.stat().st_nlink != 1 or _is_link(database):
        raise ValueError('数据库必须是独立的常规文件')
    if _has_sidecars(database):
        raise ValueError('数据库存在日志或共享文件，不能确认静止状态')
    before_identity = _identity(database)
    size = before_identity[3]
    if size <= 0 or size > _MAX_BYTES:
        raise ValueError('数据库为空或超出 64 MiB 快照限制')

    _require_manifest_authorized(workspace, framework)
    layout_data, layout_sha = _manifest_snapshot(manifest)
    _check_manifest_document(layout_data, framework)
    data = database.read_bytes()
    if len(data) != size or len(data) > _MAX_BYTES:
        raise ValueError('数据库快照长度不一致或超出 64 MiB 限制')
    if _identity(database) != before_identity or _has_sidecars(database):
        raise ValueError('数据库在预览期间发生变化或产生日志')
    database_sha = hashlib.sha256(data).hexdigest()
    program = framework / 'kernel/autoresearch/work_round.py'
    program_sha = _fingerprint(program)
    inputs = {'workspace': str(workspace), 'framework': str(framework),
              'layout_sha256': layout_sha, 'database_sha256': database_sha,
              'program_sha256': program_sha, 'operation': _OPERATION}
    digest = hashlib.sha256(json.dumps(inputs, ensure_ascii=False, sort_keys=True,
                                       separators=(',', ':')).encode('utf8')).hexdigest()

    expected_topics, expected_round = work_round._storage_reference()
    if len(expected_topics) != _EXPECTED_TOPIC_OBJECTS \
            or len(expected_round) != _EXPECTED_ROUND_OBJECTS:
        raise ValueError('工作轮期望结构数量不符合 4/13')

    conn = sqlite3.connect(':memory:', isolation_level=None)
    try:
        conn.execute('PRAGMA temp_store=MEMORY')
        conn.execute('PRAGMA trusted_schema=OFF')
        if not hasattr(conn, 'deserialize'):
            raise ValueError('当前 SQLite 不支持内存快照')
        conn.deserialize(data)
        conn.execute('PRAGMA temp_store=MEMORY')
        conn.execute('PRAGMA trusted_schema=OFF')
        conn.execute('PRAGMA foreign_keys=ON')
        page_count = conn.execute('PRAGMA page_count').fetchone()[0]
        page_size = conn.execute('PRAGMA page_size').fetchone()[0]
        if page_count * page_size != len(data) or len(data) > _MAX_BYTES:
            raise ValueError('数据库快照长度不一致或超出 64 MiB 限制')
        conn.execute('BEGIN IMMEDIATE')
        if not conn.in_transaction:
            raise ValueError('无法开启内存写事务')
        try:
            topics_before = work_round._topic_objects(conn)
            if topics_before != expected_topics:
                raise ValueError('未识别到工作区专题存储')
            existing_before = work_round._round_objects(conn)
            if existing_before:
                raise ValueError('工作轮结构已存在或不完整，拒绝漂移升级')
            master_before = _master_without_round(conn)
            tables_before = _preserved_table_names(conn)
            digests_before = {name: _table_digest(conn, name) for name in tables_before}
            _check_integrity(conn)
            work_round._create_round_schema(conn)
            if not conn.in_transaction:
                raise ValueError('升级模拟脱离事务')
            existing_after = work_round._round_objects(conn)
            if existing_after != expected_round or len(existing_after) != _EXPECTED_ROUND_OBJECTS:
                raise ValueError('工作轮结构校验失败')
            if work_round._topic_objects(conn) != expected_topics:
                raise ValueError('专题结构发生变化')
            if _master_without_round(conn) != master_before:
                raise ValueError('旧表结构发生变化')
            digests_after = {name: _table_digest(conn, name) for name in tables_before}
            if digests_after != digests_before:
                raise ValueError('旧表数据发生变化')
            _check_integrity(conn)
            conn.execute('ROLLBACK')
            if conn.in_transaction:
                raise ValueError('回滚未完成')
            if work_round._round_objects(conn):
                raise ValueError('回滚校验失败')
            if work_round._topic_objects(conn) != expected_topics:
                raise ValueError('回滚校验失败')
            if _master_without_round(conn) != master_before:
                raise ValueError('回滚后旧表结构发生变化')
            if {name: _table_digest(conn, name)
                    for name in _preserved_table_names(conn)} != digests_before:
                raise ValueError('回滚后旧表数据发生变化')
            _check_integrity(conn)
            rollback_verified = True
        except BaseException:
            if conn.in_transaction:
                conn.execute('ROLLBACK')
            raise
    finally:
        conn.close()

    if _has_sidecars(database) or _identity(database) != before_identity:
        raise ValueError('数据库在预览期间发生变化或产生日志')
    if _fingerprint(database) != database_sha:
        raise ValueError('数据库在预览期间发生变化')
    _require_manifest_authorized(workspace, framework)
    final_layout, final_layout_sha = _manifest_snapshot(manifest)
    if final_layout_sha != layout_sha:
        raise ValueError('清单在预览期间发生变化')
    _check_manifest_document(final_layout, framework)
    if _fingerprint(program) != program_sha:
        raise ValueError('框架源码在预览期间发生变化')
    return {'scope_sha256': digest, 'inputs': inputs,
            'existing_objects': len(existing_before),
            'expected_objects': len(expected_round),
            'preserved_tables': len(tables_before),
            'integrity': 'ok', 'rollback_verified': rollback_verified,
            'scope': 'database_only', 'read_only': True,
            'documents_validated': False,
            'document_validation': 'not_performed',
            'layout_validation': 'not_performed',
            'note': '仅内存数据库试迁预览；不校验 Markdown 文档链接，不代表文档校验通过'}


def preview_upgrade(workspace: Path) -> dict:
    """只读预览工作轮结构升级；不改原库、不保存副本、不返回表数据。"""
    try:
        return _preview(workspace)
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f'存储升级预览失败（{type(exc).__name__}）') from exc
