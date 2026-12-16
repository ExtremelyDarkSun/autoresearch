# GENERATED-BY: maintenance policy lane, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-16 复核：按决策区分确认/备份/受控执行约束；有阻断不得报 current；插件仅收内置 workspace-host；函数分行。
# PURPOSE: 为 install（含 --check）与 update（含 --apply）生成 maintenance.database/plugins；只读预览、不写数据库、不装插件、不改开关。
# ORIGIN: installation.py、maintenance.py 的维护诊断；storage_preview.preview_upgrade；tools.kaggle_host.prepare 与固定八件 COMPONENTS。
# CUMULATIVE-DELTA: 仅常规 controlled 候选要求备份且无需再问维护意愿，仍要求受控执行、未授权未执行；blocked 要求确认且不可直接执行；current/not_configured 不要求备份；不同框架根或有阻断不得报 current；全局/第三方/跨根/非内置插件不能成为受控候选；验证路径覆盖未授权、非内置拒绝、开关保留与异常。
from __future__ import annotations

import hashlib
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHA_RE = re.compile(r'^[0-9a-f]{64}$')
NAME_RE = re.compile(r'^[a-z0-9][a-z0-9-]{0,63}$')
DATABASE_REL = '.autoresearch/runtime.sqlite3'
BUILTIN_PLUGIN_ID = 'workspace-host'
PREVIEW_KEYS = (
    'scope_sha256',
    'inputs',
    'existing_objects',
    'expected_objects',
    'preserved_tables',
    'integrity',
    'rollback_verified',
)


def _constraints(decision):
    """按决策返回明确约束；只有常规 controlled 候选要求备份。"""
    base = {'authorized': False, 'executed': False}
    if decision == 'controlled':
        return {
            **base,
            'requires_confirmation': False,
            'requires_controlled_execution': True,
            'requires_backup': True,
        }
    if decision in ('current', 'not_configured'):
        return {
            **base,
            'requires_confirmation': False,
            'requires_controlled_execution': False,
            'requires_backup': False,
        }
    return {
        **base,
        'requires_confirmation': True,
        'requires_controlled_execution': True,
        'requires_backup': False,
    }


def _report(decision, reason=None, **extra):
    return {
        'decision': decision,
        'reason': reason,
        **_constraints(decision),
        **extra,
    }


def _is_link(path):
    return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())


def _same_path(left, right):
    return os.path.normcase(os.path.realpath(str(left))) == os.path.normcase(
        os.path.realpath(str(right)))


def database_file_exists(workspace):
    try:
        state = Path(workspace) / '.autoresearch'
        database = state / 'runtime.sqlite3'
        return (
            database.is_file()
            and not _is_link(state)
            and not _is_link(database)
        )
    except (OSError, TypeError, ValueError):
        return False


def _identity(database):
    try:
        stat = database.stat()
        return (
            stat.st_dev,
            stat.st_ino,
            stat.st_nlink,
            stat.st_size,
            stat.st_mtime_ns,
        )
    except OSError:
        return None


def _sidecars(database):
    return tuple(
        Path(str(database) + suffix).exists()
        for suffix in ('-wal', '-shm', '-journal')
    )


def _check_preview(preview):
    if not isinstance(preview, dict) or preview.get('ok') is False:
        raise ValueError('试迁预览未返回通过结果')
    missing = [key for key in PREVIEW_KEYS if key not in preview]
    if missing:
        raise ValueError('试迁预览缺少核验字段：' + '、'.join(missing))
    if (
        not isinstance(preview['scope_sha256'], str)
        or not SHA_RE.fullmatch(preview['scope_sha256'])
    ):
        raise ValueError('试迁预览 scope_sha256 非法')
    if not isinstance(preview['inputs'], dict) or not preview['inputs']:
        raise ValueError('试迁预览 inputs 为空')
    if preview['integrity'] != 'ok' or preview['rollback_verified'] is not True:
        raise ValueError('试迁预览完整性或回滚核验未通过')
    existing = preview['existing_objects']
    expected = preview['expected_objects']
    preserved = preview['preserved_tables']
    if isinstance(existing, bool) or existing != 0:
        raise ValueError('试迁预览存在旧工作轮对象')
    if (
        isinstance(expected, bool)
        or not isinstance(expected, int)
        or expected <= 0
    ):
        raise ValueError('试迁预览期望对象数量非法')
    if (
        isinstance(preserved, bool)
        or not isinstance(preserved, int)
        or preserved < 1
    ):
        raise ValueError('试迁预览保留表数量非法')


def database_report(workspace, *, blockers=None, storage=None, database_exists=None,
                    storage_detail=None):
    blockers = [code for code in (blockers or []) if isinstance(code, str)]
    if storage == 'ready' and not blockers:
        return _report('current')
    if blockers != ['storage_missing']:
        if blockers:
            detail = storage_detail.get('reason') if isinstance(storage_detail, dict) else None
            return _report(
                'blocked',
                reason=detail or '工作区存在其他阻断，拒绝试迁',
            )
        exists = (
            database_file_exists(workspace)
            if database_exists is None
            else bool(database_exists)
        )
        if not exists and storage in (None, 'missing'):
            return _report('not_configured', reason='没有可试迁的已有数据库')
        return _report('blocked', reason='存储状态不满足唯一 storage_missing，拒绝试迁')
    exists = (
        database_file_exists(workspace)
        if database_exists is None
        else bool(database_exists)
    )
    if storage not in (None, 'missing') or not exists:
        return _report('blocked', reason='数据库不存在或状态不匹配，拒绝试迁')
    database = Path(workspace) / DATABASE_REL
    before, sidecars = _identity(database), _sidecars(database)
    try:
        from .storage_preview import preview_upgrade
        preview = preview_upgrade(Path(workspace).resolve())
        _check_preview(preview)
    except (ImportError, ValueError, OSError) as exc:
        return _report(
            'blocked',
            reason=f'试迁预览拒绝（{type(exc).__name__}）：{exc}',
        )
    if before != _identity(database) or sidecars != _sidecars(database):
        return _report('blocked', reason='试迁预览改动了数据库或生成旁文件，拒绝候选')
    return _report('controlled', preview=preview)


def _plugin_report(decision, reason=None, **extra):
    return _report(decision, reason, **extra)


def plugins_not_configured(reason=None):
    return _plugin_report(
        'not_configured',
        reason or '未指定插件目标',
        candidates=[],
    )


def plugins_blocked(reason):
    return _plugin_report(
        'blocked',
        str(reason) if reason else '插件目标非法或未通过核实',
        candidates=[],
    )


def _builtin_components():
    try:
        from tools.kaggle_host import COMPONENTS
    except (ImportError, AttributeError) as exc:
        raise ValueError('无法核实内置组件清单：' + str(exc)) from exc
    return tuple(COMPONENTS)


def plugins_controlled(verified):
    if not isinstance(verified, dict):
        raise ValueError('没有已核实的插件候选')
    components = verified.get('components')
    if not isinstance(components, (list, tuple)) or not components:
        raise ValueError('没有已核实的插件候选')
    names = list(components)
    if any(
        not isinstance(name, str) or not NAME_RE.fullmatch(name)
        for name in names
    ):
        raise ValueError('片段自带插件名非法：' + repr(components))
    if len(set(names)) != len(names):
        raise ValueError('片段自带插件组件重复：' + repr(components))
    builtin = _builtin_components()
    non_builtin = [name for name in names if name not in builtin]
    if non_builtin:
        raise ValueError(
            '非内置插件组件不能作为受控候选：' + '、'.join(non_builtin))
    plugin_ids = verified.get('plugin_ids')
    if (
        not isinstance(plugin_ids, (list, tuple))
        or list(plugin_ids) != [BUILTIN_PLUGIN_ID]
    ):
        raise ValueError(
            '只有内置 workspace-host 插件才能作为受控候选：'
            + repr(plugin_ids))
    scope = verified.get('scope')
    if scope not in (None, 'workspace', 'workspace-host'):
        raise ValueError('全局/第三方/跨根插件不能作为受控候选：' + repr(scope))
    candidates = [
        {'id': name, 'authorized': False, 'executed': False}
        for name in names
    ]
    return _plugin_report(
        'controlled',
        None,
        candidates=candidates,
        plugin_ids=list(plugin_ids),
        fragment=verified.get('fragment'),
        fragment_sha256=verified.get('fragment_sha256'),
    )


def maintenance_report(workspace, *, blockers=None, storage=None,
                       database_exists=None, plugins=None, storage_detail=None):
    database = database_report(
        workspace,
        blockers=blockers,
        storage=storage,
        database_exists=database_exists,
        storage_detail=storage_detail,
    )
    plugins = (
        plugins
        if isinstance(plugins, dict)
        else plugins_not_configured()
    )
    return {'database': database, 'plugins': plugins}


def _unquote(token):
    token = token.strip()
    if token.startswith('#') or not token:
        return ''
    if ' #' in token:
        token = token.split(' #', 1)[0].strip()
    if (
        len(token) >= 2
        and token[0] == token[-1]
        and token[0] in ("'", '"')
    ):
        token = token[1:-1]
    return token.strip()


def _clean_component(token):
    name = _unquote(token)
    if not NAME_RE.fullmatch(name):
        raise ValueError('片段自带插件名非法：' + repr(name))
    return name


def _parse_components(text):
    lines = text.splitlines()
    for index, line in enumerate(lines):
        match = re.match(r'^(\s*)components:\s*(.*?)\s*$', line)
        if not match:
            continue
        indent = len(match.group(1))
        inline = match.group(2).split('#', 1)[0].strip()
        if inline.startswith('[') and inline.endswith(']'):
            inner = inline[1:-1].strip()
            tokens = (
                [part for part in inner.split(',') if part.strip()]
                if inner
                else []
            )
            names = [_clean_component(token) for token in tokens]
        elif inline:
            names = [_clean_component(inline)]
        else:
            names = []
            for following in lines[index + 1:]:
                if not following.strip() or following.lstrip().startswith('#'):
                    continue
                current = len(following) - len(following.lstrip())
                if current <= indent:
                    break
                item = re.match(r'^\s*-\s*(.*?)\s*$', following)
                if not item:
                    break
                names.append(_clean_component(item.group(1)))
        if not names:
            raise ValueError('片段 components 为空')
        return names
    return []


def _parse_plugin_ids(text):
    found = []
    for line in text.splitlines():
        match = re.match(r'^\s*(?:-\s*)?id:\s*(.*?)\s*$', line)
        if not match:
            continue
        name = _unquote(match.group(1))
        if name not in found:
            found.append(name)
    return found


def verify_fragment(out, info, *, workspace, session):
    from tools.kaggle_host import COMPONENTS, SESSION_RE
    if not isinstance(info, dict):
        raise ValueError('prepare 未返回结果对象')
    raw, digest = info.get('fragment'), info.get('fragment_sha256')
    if not isinstance(raw, str) or not raw.strip():
        raise ValueError('prepare 未返回片段路径')
    if not isinstance(digest, str) or not SHA_RE.fullmatch(digest):
        raise ValueError('prepare 未返回合法的 fragment_sha256')
    components = list(COMPONENTS)
    if info.get('components') != components:
        raise ValueError('prepare 回报的组件不是固定八件')
    project = info.get('project_root')
    if (
        not isinstance(project, str)
        or not workspace
        or not _same_path(project, workspace)
    ):
        raise ValueError('prepare 项目根不是当前工作区')
    framework = info.get('framework_root')
    if not isinstance(framework, str) or not _same_path(framework, ROOT):
        raise ValueError('prepare 框架根不是当前框架')
    if (
        not isinstance(session, str)
        or not SESSION_RE.fullmatch(session)
        or info.get('session') != session
    ):
        raise ValueError('prepare 会话不是当前目标会话')
    if info.get('plugin_controls') is not True:
        raise ValueError('prepare 未启用 plugin_controls')
    out_path = Path(out)
    expected = out_path / 'fragment.yml'
    candidate = Path(raw)
    if not candidate.is_absolute() or not _same_path(candidate, expected):
        raise ValueError('片段实际输出路径不是 --out/fragment.yml：' + raw)
    if _is_link(out_path) or _is_link(expected) or not out_path.is_dir():
        raise ValueError('输出目录或片段是链接或不存在，拒绝')
    try:
        resolved = expected.resolve(strict=True)
        resolved_out = out_path.resolve(strict=True)
    except OSError as exc:
        raise ValueError('片段文件无法解析：' + str(exc)) from exc
    if (
        resolved != resolved_out / 'fragment.yml'
        or not expected.is_file()
        or expected.is_symlink()
    ):
        raise ValueError('片段路径偏离 --out/fragment.yml，拒绝')
    entries = list(out_path.iterdir())
    if (
        [path.name for path in entries] != ['fragment.yml']
        or any(_is_link(path) for path in entries)
    ):
        raise ValueError('输出目录存在链接或其他文件，拒绝')
    try:
        data = expected.read_bytes()
    except OSError as exc:
        raise ValueError('片段读取失败：' + str(exc)) from exc
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError('片段 sha256 与 prepare 回报不一致')
    if b'installationNonce' in data:
        raise ValueError('片段包含 installationNonce，拒绝继承授权')
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError as exc:
        raise ValueError('片段不是合法 UTF-8：' + str(exc)) from exc
    plugin_ids = _parse_plugin_ids(text)
    if plugin_ids != [BUILTIN_PLUGIN_ID]:
        raise ValueError(
            '片段插件必须是唯一内置 workspace-host，拒绝全局/第三方/非内置插件：'
            + repr(plugin_ids))
    parsed = _parse_components(text)
    if not parsed:
        raise ValueError('片段未声明 components')
    if len(set(parsed)) != len(parsed):
        raise ValueError('片段组件重复')
    non_builtin = [name for name in parsed if name not in set(components)]
    if non_builtin:
        raise ValueError(
            '片段包含非内置插件组件：' + '、'.join(non_builtin))
    if parsed != components:
        raise ValueError('片段组件与 prepare 回报的固定八件不一致')
    return {
        'fragment': str(resolved),
        'fragment_sha256': digest,
        'components': components,
        'plugin_ids': plugin_ids,
    }
