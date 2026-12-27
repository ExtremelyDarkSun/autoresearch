# GENERATED-BY: DSH subagent（maintenance-session lane，2026-12-16）
# LAST-EDIT: 2026-12-24 工作区内框架维护入口。此前：2026-12-16 新增纯源码维修模式：无 --workspace 只需源码根，检查源码/Git/工具入口与可选探针；研究依赖延迟导入，探针失败不阻源码维修。
# PURPOSE: 在框架源码根提供只读维护：无 --workspace 时检查现有源码、Git 只读状态、可用工具入口并可选复用 install_probe 探针，不要求会话/工作区/专题/计划/工作轮/插件；带 --workspace 时诊断目标工作区并保留角色冲突拒绝与保护。不写目标工作区、不授权、不代他人执行。
# ORIGIN: research.py maintain 入口；复用 maintenance._is_link/_same_path/inspect_workspace/inspect_framework_git、topic_admission.normalize_session/session_key、topic_binding.query_bound_topics/ReadonlyStore、maintenance_policy.database_report、tools.upgrade_workspace.upgrade(apply=False)、install_probe.run_probe。
# CUMULATIVE-DELTA: 允许经清单核验的直属 framework 源码目录，角色与部署授权不变。此前：角色只核对目标工作区（非宿主身份授权，cwd 只作位置闸不能证明切换会话）；库缺失/损坏/缺表缺列/WAL 不可判时 binding.conflict=null、仅诊断/未核验且不阻断源码与探针；历史干净结束行不误拒；探针独立于目标库状态；纯源码模式不加载 topic_binding/topic_admission 等研究依赖、不检查研究库/专题/计划/工作轮/插件，探针失败只报告不影响编辑维修，不授予研究与部署权限。
"""`research.py maintain [--probe]` 纯源码维修与 `maintain --workspace PATH [--probe]` 目标工作区诊断。

不带 ``--workspace``：在框架源码根检查现有源码、Git 只读状态与工具入口，不要求
``DSH_SESSION_ID``、目标工作区、专题负责人、研究计划、工作轮或插件；``--probe`` 失败只报告，
不阻塞源码编辑维修。带 ``--workspace``：保留原身份/位置/独立性/归属校验与角色冲突拒绝。
两种模式都不写目标工作区/数据库/绑定/清单，不授权研究或部署，也不代他人执行。
"""
from __future__ import annotations
import argparse, json, os, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

SESSION_ENV = 'DSH_SESSION_ID'
HOST_LOADED = 'unverified'
ROLE_SCOPE = 'target_workspace_only'
STATE_DIR = '.autoresearch'
MANIFEST_NAME = 'layout-manifest.json'
LAYOUT_MARKER_NAME = 'workspace-layout.json'
DATABASE_NAME = 'runtime.sqlite3'
DATABASE_REL = f'{STATE_DIR}/{DATABASE_NAME}'
NEXT_STEPS = [
    '本命令只读诊断；角色只核对目标工作区，不等于宿主全局授权或研究状态已隔离/验收。',
    '规则更新、数据库升级与插件安装仍需另行获得授权并走受控执行。']
SOURCE_ROLE_SCOPE = 'source_maintenance_only'
SOURCE_FILES = (
    'research.py',
    'kernel/autoresearch/cli.py',
    'kernel/autoresearch/maintenance_session.py',
    'tests/test_maintenance_session.py',
)
TOOL_SUFFIXES = ('.py', '.mjs', '.js')
SOURCE_NEXT_STEPS = [
    '本命令只读检查现有源码、Git 只读状态与工具入口；不检查研究库/专题/计划/工作轮/插件，不授予研究或部署权限。',
    '探针失败只如实报告，不阻塞源码编辑维修；真实写库、规则更新、插件装载与部署仍按既有权限和受控执行。']


def _maintenance():
    from . import maintenance
    return maintenance


def _topic_admission():
    from . import topic_admission
    return topic_admission


def _topic_binding():
    from . import topic_binding
    return topic_binding


def _maintenance_policy():
    from . import maintenance_policy
    return maintenance_policy


class MaintenanceSessionError(ValueError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code, self.message = str(code), str(message)


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        raise MaintenanceSessionError('invalid_arguments', message)


def _link_in_chain(path):
    maintenance = _maintenance()
    for candidate in (Path(path), *Path(path).parents):
        try:
            if (candidate.exists() or candidate.is_symlink()) and maintenance._is_link(candidate):
                return candidate
        except OSError:
            pass
    return None


def _within(child, root):
    try:
        return child == root or child.is_relative_to(root)
    except ValueError:
        return False


def _overlap(left, right):
    return _within(left, right) or _within(right, left)


def _protected_roots():
    roots = [(Path.home() / '.dsh').resolve()]
    for key in ('DSH_HOME', 'DSH_PROFILE_DIR'):
        raw = os.environ.get(key)
        if isinstance(raw, str) and raw.strip() and not any(ord(ch) < 32 for ch in raw):
            try:
                roots.append(Path(raw).expanduser().resolve())
            except OSError:
                pass
    return roots


def _absolute(raw):
    if isinstance(raw, os.PathLike):
        raw = os.fspath(raw)
    if not isinstance(raw, str) or not raw.strip() or any(ord(ch) < 32 for ch in raw):
        raise MaintenanceSessionError('invalid_arguments', '--workspace 必须是非空路径字符串且不含控制字符')
    path = Path(raw).expanduser()
    return Path(os.path.abspath(str(path if path.is_absolute() else Path.cwd() / path)))


def _current_identity():
    raw = os.environ.get(SESSION_ENV)
    if not isinstance(raw, str) or not raw.strip():
        raise MaintenanceSessionError('identity_unknown', '环境变量 DSH_SESSION_ID 为空：无法识别当前会话身份')
    topic_admission = _topic_admission()
    try:
        return topic_admission.session_key(topic_admission.normalize_session(raw, field=SESSION_ENV))
    except topic_admission.AdmissionDenied as exc:
        raise MaintenanceSessionError(
            'identity_invalid', 'DSH_SESSION_ID 不是完整 UUID（可带一个 session- 前缀）；拒绝继续') from exc


def _require_source_root():
    try:
        cwd, framework = Path.cwd().resolve(strict=True), ROOT.resolve(strict=True)
    except OSError as exc:
        raise MaintenanceSessionError('cwd_unresolvable', f'无法解析 cwd/框架源码根：{exc}') from exc
    same = os.path.normcase(os.path.realpath(str(cwd))) == os.path.normcase(os.path.realpath(str(framework)))
    if not framework.is_dir() or not (same or _maintenance().embedded_framework(cwd, framework)):
        raise MaintenanceSessionError(
            'cwd_not_source_root', '维护入口必须在框架源码根或已登记其直属 framework 的工作区根执行（cwd 只是位置闸，不代表会话角色）')
    return framework


def _validated_workspace(raw, framework):
    maintenance = _maintenance()
    path = _absolute(raw)
    link = _link_in_chain(path)
    if link is not None:
        raise MaintenanceSessionError('workspace_link', f'目标工作区路径包含链接，拒绝跟随：{link.name}')
    resolved = path.resolve()
    if _overlap(resolved, framework) and not maintenance.embedded_framework(resolved, framework):
        raise MaintenanceSessionError('workspace_not_independent', '只允许独立源码根或清单登记的直属 framework，禁止其他重叠')
    if any(_overlap(resolved, protected) for protected in _protected_roots()):
        raise MaintenanceSessionError('workspace_protected', '目标工作区不能位于真实配置目录（.dsh 等）内或包含它们')
    if not resolved.exists():
        raise MaintenanceSessionError('workspace_missing', f'目标工作区不存在：{resolved}')
    if not resolved.is_dir():
        raise MaintenanceSessionError('workspace_not_directory', f'目标工作区不是目录：{resolved}')
    state = resolved / STATE_DIR
    for candidate in (state, state / MANIFEST_NAME, state / LAYOUT_MARKER_NAME, state / DATABASE_NAME):
        if maintenance._is_link(candidate):
            raise MaintenanceSessionError('workspace_link', f'目标工作区状态路径包含链接，拒绝跟随：{candidate.name}')
    return resolved


def _manifest_check(workspace, framework):
    info = _maintenance()._inspect_manifest(workspace, framework)
    status = info.get('status')
    if status != 'ok':
        codes = {'missing': 'workspace_manifest_missing', 'unsupported': 'workspace_manifest_unsupported',
                 'invalid': 'workspace_manifest_invalid'}
        raise MaintenanceSessionError(codes.get(status, 'workspace_manifest_invalid'),
                                      f'目标工作区清单不可用，无法确认归属本框架：{info.get("reason")}')
    if info.get('same_framework_root') is not True:
        code = 'framework_root_mismatch' if info.get('same_framework_root') is False else 'framework_root_unknown'
        raise MaintenanceSessionError(code, '目标工作区清单的 framework_root 与当前框架源码根不一致或无法确认')
    return info


def _binding(state, conflict, *, checked=False, topic_ids=None, code=None, reason=None):
    verified = state in ('clear', 'conflict')
    result = {'checked': bool(checked), 'state': state, 'conflict': conflict,
              'topic_ids': list(topic_ids or []), 'verified': verified, 'diagnostic_only': not verified,
              'scope': ROLE_SCOPE, 'host_role_verified': False,
              'host_identity_authorized': False, 'cwd_proves_session': False}
    if code is not None:
        result['code'] = code
    if reason is not None:
        result['reason'] = reason
    return result


def _raw_session_rows(workspace, database, session):
    """复用 topic_binding 的只读存储与 schema 判据，读当前会话相关的原始任期行。"""
    topic_binding = _topic_binding()
    root = topic_binding._require_absolute('workspace_root', str(workspace))
    db = topic_binding._require_absolute('database_path', str(database))
    topic_binding._require_inside(root, db)
    topic_binding._wal_ambiguity(db, topic_binding._sqlite_header_or_raise(db))
    try:
        conn = topic_binding.ReadonlyStore(db).connect()
    except topic_binding.StoreError as exc:
        raise topic_binding._map_store_error(exc, db) from exc
    try:
        conn.execute('BEGIN')
        topic_binding._require_schema(topic_binding._read_schema(conn))
        rows = conn.execute(
            "SELECT t.id topic_id,t.status topic_status,t.generation topic_generation,"
            "t.leader_generation leader_generation,t.leader_session_id leader_session_id,"
            "s.session_id session_id,s.generation session_generation,"
            "s.status session_status,s.ended_at ended_at "
            "FROM topics t LEFT JOIN topic_sessions s ON s.topic_id=t.id "
            "WHERE lower(CASE WHEN t.leader_session_id LIKE 'session-%' "
            "THEN substr(t.leader_session_id,9) ELSE t.leader_session_id END)=? "
            "OR lower(CASE WHEN s.session_id LIKE 'session-%' "
            "THEN substr(s.session_id,9) ELSE s.session_id END)=?", (session, session))
        return [dict(row) for row in rows]
    except topic_binding.sqlite3.Error as exc:
        raise topic_binding.TopicBindingError(
            'query-failed', f'原始任期行检查失败：{type(exc).__name__}: {exc}') from exc
    finally:
        try:
            if conn.in_transaction:
                conn.execute('ROLLBACK')
        finally:
            conn.close()


def _unclean_topic_ids(rows, session):
    topic_admission = _topic_admission()
    found = set()
    for row in rows:
        leader = topic_admission.session_key(row.get('leader_session_id'))
        member = topic_admission.session_key(row.get('session_id'))
        if leader != session and member != session:
            continue
        ended = row.get('ended_at')
        clean_ended = (member == session and isinstance(ended, str) and bool(ended.strip())
                       and row.get('session_status') != 'open')
        historical = clean_ended and (leader != session or (
            row.get('topic_status') not in ('active', 'paused')
            and row.get('leader_generation') == row.get('topic_generation')
            and row.get('session_generation') == row.get('leader_generation')))
        if not historical:
            found.add(str(row.get('topic_id')))
    return sorted(found)


def _binding_check(workspace, database, session, database_exists):
    if not database_exists:
        return _binding('not_present', None, reason='目标工作区没有 runtime.sqlite3，角色无法核验；仅基本诊断')
    topic_binding = _topic_binding()
    try:
        rows = topic_binding.query_bound_topics(str(workspace), str(database), session)
    except topic_binding.TopicBindingError as exc:
        return _binding('unknown', None, code=exc.code, reason=exc.message)
    ids = sorted({row['id'] for row in rows if isinstance(row, dict) and isinstance(row.get('id'), str)})
    if ids:
        return _binding('conflict', True, checked=True, topic_ids=ids)
    try:
        raw = _raw_session_rows(workspace, database, session)
    except topic_binding.TopicBindingError as exc:
        return _binding('unknown', None, code=exc.code, reason=exc.message)
    except Exception as exc:  # noqa: BLE001 - 不可判断不能当作 clear
        return _binding('unknown', None, code='role_check_failed', reason=f'{type(exc).__name__}: {exc}')
    ids = _unclean_topic_ids(raw, session)
    return (_binding('conflict', True, checked=True, topic_ids=ids) if ids
            else _binding('clear', False, checked=True))


def _rule_diff(workspace, framework):
    try:
        from tools import upgrade_workspace
        preview = upgrade_workspace.upgrade(str(workspace), framework=framework, apply=False)
        if not isinstance(preview, dict):
            raise ValueError('规则差异预览未返回结果对象')
        return {'available': True, 'preview_only': True, 'applied': False, 'ok': preview.get('ok') is True,
                'changes': list(preview.get('changes') or []), 'conflicts': list(preview.get('conflicts') or []),
                'unchanged': preview.get('unchanged'), 'host_loaded': HOST_LOADED,
                'research_files_modified': False, 'network_used': False}
    except Exception as exc:  # noqa: BLE001 - 诊断失败必须如实报告
        return {'available': False, 'preview_only': True, 'applied': False, 'ok': False,
                'code': 'rule_diff_failed', 'changes': [], 'conflicts': [],
                'reason': f'{type(exc).__name__}: {exc}'}


def _database_preview(workspace, diagnosis, database_exists):
    try:
        blockers = list(diagnosis.get('blockers') or [])
        # 库文件缺失且唯一阻断就是它时，按「无可试迁库」报告，而不是当作旧库阻断。
        if not database_exists and blockers == ['storage_missing']:
            blockers = []
        return _maintenance_policy().database_report(
            str(workspace), blockers=blockers, storage=diagnosis.get('storage'),
            database_exists=database_exists, storage_detail=diagnosis.get('storage_detail'))
    except Exception as exc:  # noqa: BLE001 - 预览失败一律阻断，不冒充可用
        return {'decision': 'blocked', 'authorized': False, 'executed': False,
                'reason': f'{type(exc).__name__}: {exc}'}


def _research_state(diagnosis, database_report, binding, database_exists):
    blockers, storage = list(diagnosis.get('blockers') or []), diagnosis.get('storage')
    decision = database_report.get('decision')
    if binding.get('state') == 'unknown':
        status = 'unknown'
    elif storage == 'ready' and not blockers:
        status = 'current'
    elif storage == 'missing' and decision == 'controlled':
        status = 'legacy-preview-only'
    elif (storage == 'missing' and decision == 'not_configured') or (storage == 'missing' and not database_exists):
        status = 'database-missing'
    else:
        status = 'unknown'
    return {'status': status, 'verified': False, 'isolated': False, 'workspace_isolated': 'unverified',
            'blocker_codes': blockers, 'database_decision': decision,
            'binding_state': binding.get('state'),
            'note': '只读诊断；不升级、不隔离、不改写研究状态，不等于研究验收'}


def _run_probe():
    try:
        from . import install_probe
        result = install_probe.run_probe(None)  # 自动 SDK 发现（环境字段 / 已安装 dsh）
    except Exception as exc:  # noqa: BLE001 - 探针失败不能伪造通过
        return {'ok': False, 'status': 'blocked', 'code': getattr(exc, 'code', None) or 'probe_failed',
                'reason': str(exc), 'host_loaded': HOST_LOADED, 'model_behavior_verified': False,
                'note': '隔离探针失败或未运行；未宣称通过，真实宿主未加载'}
    if (not isinstance(result, dict) or result.get('ok') is not True
            or result.get('status') != 'isolated-probe-passed'):
        return {'ok': False, 'status': 'probe-invalid', 'code': 'probe_invalid',
                'reason': '隔离探针未返回通过回执；拒绝当作通过', 'host_loaded': HOST_LOADED,
                'model_behavior_verified': False}
    out = dict(result)
    out['note'] = '隔离探针只验证框架自身的临时隔离；不代表目标研究状态已隔离或验收'
    return out


def _base(ok, *, workspace=None, mode='maintenance-session', role_scope=ROLE_SCOPE):
    return {'ok': bool(ok), 'command': 'maintain', 'mode': mode,
            'host_loaded': HOST_LOADED, 'network_used': False, 'role_scope': role_scope,
            'research_authorized': False, 'deployment_authorized': False,
            'host_role_verified': False, 'host_identity_authorized': False,
            'cwd_proves_session': False,
            'workspace': {'path': str(workspace)} if workspace is not None else None}


def _entry(available, *, code=None, reason=None, identity_ok=False, cwd_verified=False,
           independent=None, belongs=None, links_absent=None, binding=None,
           identity_required=True, workspace_required=True, role_scope=ROLE_SCOPE):
    role_verified = bool((binding or {}).get('verified'))
    identity = ({'source': SESSION_ENV, 'valid': bool(identity_ok), 'format': 'uuid'}
                if identity_required else
                {'source': None, 'required': False, 'valid': None, 'format': None})
    return {'available': bool(available), 'code': code, 'reason': reason, 'read_only': True,
            'real_write': False, 'authorized': False, 'applied': False, 'executed': False,
            'arbitrary_commands': False, 'on_behalf_of_others': False, 'network_used': False,
            'cwd_verified': bool(cwd_verified), 'cwd_proves_session': False,
            'role_verified': role_verified, 'diagnostic_only': bool(available) and not role_verified,
            'role_scope': role_scope, 'host_role_verified': False,
            'host_identity_authorized': False,
            'identity_required': bool(identity_required),
            'workspace_required': bool(workspace_required),
            'research_authorized': False, 'deployment_authorized': False,
            'identity': identity,
            'workspace_independent': independent, 'workspace_belongs_to_framework': belongs,
            'workspace_links_absent': links_absent, 'host_loaded': HOST_LOADED,
            'model_behavior_verified': False}


def _failure(code, reason, *, workspace=None, binding=None, entry=None):
    result = _base(False, workspace=workspace)
    result.update(code=code, error=reason, maintenance_entry=entry or _entry(False, code=code, reason=reason),
                  research_state={'status': 'unknown', 'verified': False, 'isolated': False,
                                  'workspace_isolated': 'unverified',
                                  'note': '维护入口拒绝或未完成；不宣称研究状态可用、隔离或已验收'},
                  next_steps=NEXT_STEPS)
    if binding is not None:
        result['binding'] = binding
    return result


def _source_check(framework):
    files = {}
    for rel in SOURCE_FILES:
        path = framework / rel
        try:
            files[rel] = {'exists': path.is_file()}
        except OSError as exc:
            files[rel] = {'exists': False, 'error': f'{type(exc).__name__}: {exc}'}
    entries = []
    try:
        entries.append({'name': 'research.py', 'path': 'research.py', 'kind': 'cli',
                        'exists': (framework / 'research.py').is_file()})
    except OSError:
        entries.append({'name': 'research.py', 'path': 'research.py', 'kind': 'cli', 'exists': False})
    tools_dir = framework / 'tools'
    try:
        children = sorted(tools_dir.iterdir(), key=lambda item: item.name) if tools_dir.is_dir() else []
    except OSError as exc:
        children, tools_error = [], f'{type(exc).__name__}: {exc}'
    else:
        tools_error = None
    for child in children:
        try:
            if not child.is_file() or child.suffix.lower() not in TOOL_SUFFIXES:
                continue
        except OSError:
            continue
        entries.append({'name': child.name, 'path': f'tools/{child.name}', 'kind': 'tool', 'exists': True})
    result = {'root': str(framework), 'cwd_is_source_root': Path.cwd().resolve() == framework, 'read_only': True,
              'network_used': False, 'imports_executed': False, 'arbitrary_commands': False,
              'files': files,
              'missing_files': sorted(name for name, info in files.items() if not info.get('exists')),
              'tool_entries': entries, 'tool_entry_count': len(entries)}
    if tools_error is not None:
        result['tools_error'] = tools_error
    return result


def _source_git(framework):
    try:
        return _maintenance().inspect_framework_git(framework)
    except Exception as exc:  # noqa: BLE001 - Git 诊断失败不能阻塞源码维修
        return {'available': False, 'is_git': None, 'commit': None, 'branch': None, 'detached': None,
                'tags': [], 'dirty': None, 'unborn': None, 'state': 'unavailable',
                'reason': f'{type(exc).__name__}: {exc}'}


def _execute_source(args):
    framework = _require_source_root()
    source_check = _source_check(framework)
    source_version = _source_git(framework)
    probe, probe_ok = None, True
    if args.probe:
        probe = _run_probe()
        probe_ok = probe.get('ok') is True
    result = _base(True, mode='source-maintenance', role_scope=SOURCE_ROLE_SCOPE)
    result.update(
        source_check=source_check, source_version=source_version,
        maintenance_entry=_entry(True, cwd_verified=True, identity_required=False,
                                 workspace_required=False, role_scope=SOURCE_ROLE_SCOPE),
        research_state={'status': 'not-checked', 'verified': False, 'isolated': False,
                        'workspace_isolated': 'unverified', 'binding_state': 'not-checked',
                        'note': '纯源码维修模式不检查研究库、专题绑定、研究计划、工作轮或插件；不授予研究或部署权限'},
        next_steps=SOURCE_NEXT_STEPS)
    if probe is not None:
        result.update(probe=probe, probe_ok=probe_ok, probe_is_research_isolation=False,
                      probe_does_not_block_source_maintenance=True)
    return result


def _execute(args):
    maintenance = _maintenance()
    session_uuid = _current_identity()
    framework = _require_source_root()
    workspace = _validated_workspace(args.workspace, framework)
    embedded = maintenance.embedded_framework(workspace, framework)
    if Path.cwd().resolve() != framework and not embedded:
        raise MaintenanceSessionError('cwd_not_source_root', '从工作区维护时只能指定当前工作区')
    manifest = _manifest_check(workspace, framework)
    state, database = workspace / STATE_DIR, workspace / DATABASE_REL
    database_exists = database.is_file() and not maintenance._is_link(database) and not maintenance._is_link(state)
    binding = _binding_check(workspace, database, session_uuid, database_exists)
    if binding.get('conflict') is True:
        return _failure(
            'role_conflict', '当前会话已在目标工作区承担专题或存在未干净结束/不一致的任期行，拒绝进入维护会话；未改绑定',
            workspace=workspace, binding=binding,
            entry=_entry(False, code='role_conflict', reason='当前会话与目标工作区存在有效或异常未结束的专题绑定',
                         identity_ok=True, cwd_verified=True, independent=not embedded, belongs=True,
                         links_absent=True, binding=binding))
    diagnosis = maintenance.inspect_workspace(str(workspace))
    database_report = _database_preview(workspace, diagnosis, database_exists)
    source_version = maintenance.inspect_framework_git(framework)
    rule_diff = _rule_diff(workspace, framework)
    research_state = _research_state(diagnosis, database_report, binding, database_exists)
    probe, probe_ok = None, True
    if args.probe:
        probe = _run_probe()
        probe_ok = probe.get('ok') is True
    result = _base(probe_ok, workspace=workspace)
    result.update(
        maintenance_entry=_entry(True, identity_ok=True, cwd_verified=True, independent=not embedded,
                                 belongs=True, links_absent=True, binding=binding),
        workspace={'path': str(workspace), 'independent': not embedded, 'embedded_framework': embedded, 'belongs_to_framework': True,
                   'links_absent': True, 'manifest_status': manifest.get('status'),
                   'database_exists': bool(database_exists)},
        binding=binding, source_version=source_version, rule_diff=rule_diff,
        database_preview=database_report, research_state=research_state, next_steps=NEXT_STEPS)
    if probe is not None:
        result.update(probe=probe, probe_is_research_isolation=False)
    if not probe_ok:
        result.update(code=probe.get('code') or 'probe_failed', error=probe.get('reason') or '隔离探针未通过')
    return result


def _parser():
    parser = _Parser(prog='research.py maintain', allow_abbrev=False,
                     description='框架源码根只读维护：无 --workspace 时检查现有源码、Git 只读状态与工具入口'
                                 '（可选 --probe），不要求会话/工作区/专题/计划/工作轮/插件；'
                                 '带 --workspace 时校验并诊断目标工作区，角色冲突拒绝。均不授权研究或部署。')
    parser.add_argument('--workspace', default=None,
                        help='可选目标工作区路径（必须独立于框架、归属本框架、无链接）；省略即纯源码维修模式')
    parser.add_argument('--probe', action='store_true',
                        help='额外运行既有 DSH Loader 隔离探针（自动发现 SDK；不在目标工作区）；纯源码模式下失败只报告')
    return parser


def main(argv=None):
    raw = list(sys.argv[1:] if argv is None else argv)
    workspace_hint = None
    try:
        args = _parser().parse_args(raw)
        workspace_hint = Path(args.workspace) if args.workspace is not None else None
        result = _execute_source(args) if args.workspace is None else _execute(args)
    except SystemExit:
        raise
    except MaintenanceSessionError as exc:
        result = _failure(exc.code, str(exc), workspace=workspace_hint)
    except Exception as exc:  # noqa: BLE001 - 统一结构化失败，非零退出，不伪造成功
        result = _failure('unexpected_error', f'{type(exc).__name__}: {exc}', workspace=workspace_hint)
    print(json.dumps(result, ensure_ascii=False, indent=2, default=str))
    return 0 if result.get('ok') is True else 2


if __name__ == '__main__':
    raise SystemExit(main())
