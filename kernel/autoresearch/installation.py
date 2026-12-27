# GENERATED-BY: kaggle install lane, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-24 embedded layout; previous: 2026-12-17 六组件目标隔离及受控查询。此前：2026-12-17 六组件模式单列未核验的实例索引引用，保留全量检查。此前：2026-12-16 六组件预检隔离专题。此前： 2026-12-16 增加保留外部观察者的显式兼容模式。此前： 2026-12-16 已有工作区检查改用 validate_runtime_layout（新建仍全量 validate_layout）；独立输出 layout_warnings/layout_diagnostics，并透传 skipped_history_documents，full_document_validation 不冒充完整文档校验通过。
# PURPOSE: 本地安装入口：初始化全新独立工作区，或只读检查已有工作区；显式按需隔离探针或生成 workspace-host 片段；不加载宿主、不改真实配置/数据库。
# ORIGIN: project_layout 的 initialize_layout/validate_layout/validate_runtime_layout、maintenance.inspect_workspace、maintenance_policy、tools.kaggle_host.prepare、install_probe.resolve_runtime/run_probe。
# CUMULATIVE-DELTA: restrict embedded layout to registered framework; previous: 六组件按目标限定挂载与查询。此前：六组件模式单列未核验的实例索引引用，保留全量检查。此前：仅保留观察者的已有工作区片段使用受管范围。此前： 显式六组件模式不挂观察者及其自修，不继承八件部署授权；默认不变。此前： 已有工作区走运行时布局校验（现行清单唯一、必读材料、布局、归属、框架/受管文档链接照旧阻断，仅用户专题证据/历史副本普通缺失引用列 warnings，不声称完整文档校验通过）；诊断字典透传 skipped_history_documents（跳过非受管、非现行必读/路由依赖的历史快照 Markdown 计数，新建/完整校验/历史缺失/权限规则不变）；新建工作区仍走全量 validate_layout；旧库 storage_missing 仍拒绝 install/prepare 并只读预演；单一检查路径；_absolute 接受 PathLike；清单缺失/无效/旧库/非法标记/跨根不递归读文档且不写 out；初始化/检查/探针各扫描一次；host_loaded 固定 unverified；所有结果附 maintenance 只读候选；旧库试迁只走 storage_preview 预览且失败拒绝；prepare 只报告当前工作区已核实片段插件，不授权、不执行、不改开关。
from __future__ import annotations
import argparse, json, os, shutil, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
DEFAULT_WORKSPACE = ROOT.parent / 'kaggle-ws'
HOST_LOADED, SDK_ENV = 'unverified', 'AUTORESEARCH_DSH_ROOT'
if str(ROOT) not in sys.path: sys.path.insert(0, str(ROOT))
from . import install_probe
from .maintenance import inspect_workspace, embedded_framework
from .maintenance_policy import (maintenance_report, plugins_blocked, plugins_controlled,
                                 plugins_not_configured, verify_fragment)
from .project_layout import initialize_layout, validate_layout, validate_runtime_layout
from .work_round import inspect_round_storage
from tools import kaggle_host
class InstallError(ValueError):
    def __init__(self, code, message):
        super().__init__(message); self.code = code
def _is_link(path): return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())
def _within(child, root):
    try: return child == root or child.is_relative_to(root)
    except ValueError: return False
def _overlap(left, right): return _within(left, right) or _within(right, left)
def _link_in_chain(path):
    for candidate in (path, *path.parents):
        try:
            if (candidate.exists() or candidate.is_symlink()) and _is_link(candidate): return candidate
        except OSError: pass
    return None
def _protected_roots():
    roots = [(Path.home() / '.dsh').resolve()]
    for key in ('DSH_HOME', 'DSH_PROFILE_DIR'):
        raw = os.environ.get(key)
        if isinstance(raw, str) and raw.strip():
            try: roots.append(Path(raw).expanduser().resolve())
            except OSError: pass
    return roots
def _absolute(raw, default=None):
    raw = default if raw is None else raw
    raw = os.fspath(raw) if isinstance(raw, os.PathLike) else raw
    if not isinstance(raw, str) or not raw.strip() or any(ord(ch) < 32 for ch in raw):
        raise InstallError('invalid_arguments', '路径参数必须是非空字符串且不含控制字符')
    path = Path(raw).expanduser()
    return Path(os.path.abspath(str(path if path.is_absolute() else Path.cwd() / path)))
def _workspace_hint(raw):
    try: return _absolute(raw, DEFAULT_WORKSPACE)
    except InstallError: return DEFAULT_WORKSPACE
def _runtime_hint(raw):
    raw = os.environ.get(SDK_ENV) if raw is None else raw
    try: return _absolute(raw).resolve() if raw is not None else None
    except (InstallError, OSError, TypeError): return None
def _sdk_path(runtime_root):
    try: path = Path(install_probe.resolve_runtime(runtime_root))
    except (ValueError, OSError, RuntimeError) as exc:
        raise InstallError('sdk_missing', str(exc) or '未找到 DSH SDK') from exc
    if not path.is_dir(): raise InstallError('sdk_missing', 'DSH SDK 必须是目录：' + str(path))
    return path
def _resolve_workspace(raw, runtime):
    path = _absolute(raw, DEFAULT_WORKSPACE)
    if (link := _link_in_chain(path)) is not None:
        raise InstallError('workspace_link', '工作区路径包含链接，拒绝跟随：' + str(link))
    resolved = path.resolve()
    if ((_overlap(resolved, ROOT) and not embedded_framework(resolved, ROOT)) or any(_overlap(resolved, p) for p in _protected_roots())
            or (runtime is not None and _overlap(resolved, runtime))):
        raise InstallError('workspace_protected', '工作区不能位于框架仓库/真实配置/DSH/SDK 内或包含它们：' + str(resolved))
    if resolved.exists() and not resolved.is_dir(): raise InstallError('workspace_not_directory', '工作区目标已存在但不是目录：' + str(resolved))
    return resolved
def _inspect(path, *, fresh=False, companion=False):
    """复用 maintenance 识别受管清单/布局/存储；仅无阻断时才扫描文档链接。

    ``fresh=True`` 仅用于本次新建工作区，走完整 ``validate_layout``；已有工作区走
    ``validate_runtime_layout``（现行清单唯一、必读材料、布局、归属与受管文档照旧阻断，
    仅用户专题证据/历史副本的普通缺失引用独立记录）。运行时口径不冒充完整文档校验通过。
    """
    diagnosis = inspect_workspace(str(path))
    blockers, storage = list(diagnosis['blockers']), diagnosis.get('storage') or 'missing'
    state, database = path / '.autoresearch', path / '.autoresearch/runtime.sqlite3'
    database_exists = database.is_file() and not _is_link(database) and not _is_link(state)
    detail = dict(diagnosis.get('storage_detail') or {}, database_exists=database_exists)
    storage_only = all(code.startswith('storage_') for code in blockers)
    if storage == 'missing':
        detail['reason'] = 'database_missing' if not database_exists else 'round_objects_missing'
        if database_exists and storage_only:
            try:
                rounds = inspect_round_storage(str(path))
                detail.update({k: rounds[k] for k in ('expected_objects', 'existing_objects') if k in rounds})
            except (OSError, ValueError, TypeError): pass
    layout = None
    if not blockers:
        layout = (validate_layout(str(path)) if fresh else validate_runtime_layout(str(path), companion=True) if companion else validate_runtime_layout(str(path)))
        if not layout.get('ok'): blockers.append('layout_validation_failed')
    passed = bool(layout and layout.get('ok'))
    warnings = list((layout or {}).get('warnings') or [])
    diagnostics = {
        'mode': 'not_performed' if layout is None else ('full' if fresh else 'companion' if companion else 'runtime'),
        'full_document_validation': bool(fresh and passed),
        'documents_validated': bool(fresh and passed),
        'warnings': warnings,
        'warning_count': layout.get('warning_count', len(warnings)) if layout else 0,
        'tolerated_missing': list((layout or {}).get('tolerated_missing') or []),
        'tolerated_missing_count': (layout.get('tolerated_missing_count',
                                               len(layout.get('tolerated_missing') or []))
                                    if layout else 0),
        'unverified_topic_references': (layout or {}).get('unverified_topic_references', 0),
        'history_manifests': dict((layout or {}).get('history_manifests') or {}),
        'skipped_history_documents': (layout or {}).get('skipped_history_documents', 0),
        'errors_truncated': bool((layout or {}).get('errors_truncated')),
        'warnings_truncated': bool((layout or {}).get('warnings_truncated')),
    }
    return {'ready': passed and not blockers, 'blockers': blockers,
            'storage': storage, 'storage_detail': detail, 'database_exists': database_exists,
            'layout_errors': list((layout or {}).get('errors') or [])[:20],
            'layout_warnings': warnings, 'layout_diagnostics': diagnostics,
            'full_document_validation': bool(fresh and passed),
            'documents_validated': bool(fresh and passed),
            'layout_validation_scope': ('not_performed' if layout is None
                                        else diagnostics['mode'])}
def _details(info):
    keys = ('storage', 'database_exists', 'storage_detail', 'layout_warnings',
            'layout_diagnostics', 'full_document_validation', 'documents_validated',
            'layout_validation_scope')
    return {} if not info else {k: info.get(k) for k in keys if k in info}
def _result(workspace, *, ok, status, initialized=False, blockers=None, storage=None,
            database_exists=None, storage_detail=None, maintenance_plugins=None, **extra):
    result = {'ok': bool(ok), 'workspace': str(workspace), 'initialized_workspace': bool(initialized),
              'status': status, 'blocker_codes': list(blockers or []), 'storage': storage,
              'host_loaded': HOST_LOADED, 'model_behavior_verified': False}
    if database_exists is not None: result['database_exists'] = bool(database_exists)
    if storage_detail is not None: result['storage_detail'] = storage_detail
    try:
        maintenance = maintenance_report(workspace, blockers=result['blocker_codes'], storage=storage,
                                         database_exists=database_exists, plugins=maintenance_plugins,
                                         storage_detail=storage_detail)
    except Exception as exc:  # 维护候选不能让 install 结果整体崩溃
        maintenance = {
            'database': {'decision': 'blocked',
                         'reason': f'{type(exc).__name__}: {exc}'},
            'plugins': (maintenance_plugins if isinstance(maintenance_plugins, dict)
                        else plugins_not_configured()),
        }
    merged = {**result, **extra}
    merged['maintenance'] = maintenance
    return merged
def _failure(workspace, code, message, *, initialized=False, blockers=None,
             maintenance_plugins=None, **extra):
    codes = list(blockers or [])
    if code not in codes: codes.insert(0, code)
    return _result(workspace, ok=False, status='blocked', initialized=initialized,
                   blockers=codes, error=message, maintenance_plugins=maintenance_plugins, **extra)
def _diagnose(workspace, info, *, initialized=False):
    extra = {'layout_errors': info['layout_errors']} if info.get('layout_errors') else {}
    if info['ready']:
        return _result(workspace, ok=True, status='workspace-ready', initialized=initialized,
                       blockers=[], **_details(info), **extra)
    return _result(workspace, ok=False, status='blocked', initialized=initialized,
                   blockers=info['blockers'] or ['workspace_not_ready'],
                   error='工作区未就绪；不覆盖、不修复、不重新初始化', **_details(info), **extra)
def _initialize_info(workspace):
    try: initialize_layout(ROOT, workspace)
    except (ValueError, OSError) as exc:
        raise InstallError('initialize_failed', f'初始化失败：{exc}') from exc
    return _inspect(workspace, fresh=True)
def _local(workspace, check):
    if not workspace.exists():
        if check: return _result(workspace, ok=True, status='would-initialize', blockers=[],
                                 storage='missing', database_exists=False)
        return _diagnose(workspace, _initialize_info(workspace), initialized=True)
    return _diagnose(workspace, _inspect(workspace))
def _probe(workspace, runtime):
    info = _inspect(workspace) if workspace.exists() else None
    if info is not None and not info['ready']: return _diagnose(workspace, info)
    try: probe = install_probe.run_probe(runtime)
    except (ValueError, OSError, RuntimeError) as exc:
        return _failure(workspace, getattr(exc, 'code', None) or 'probe_failed',
                        '隔离探针失败：' + str(exc), **_details(info))
    if not isinstance(probe, dict): return _failure(workspace, 'probe_failed', '隔离探针未返回结果对象', **_details(info))
    initialized = info is None
    if initialized:
        info = _initialize_info(workspace)
        if not info['ready']: return _diagnose(workspace, info, initialized=True)
    return _result(workspace, ok=True, status='isolated-probe-passed', initialized=initialized,
                   blockers=[], probe=probe, **_details(info))
def _validate_prepare_inputs(args):
    fields = ('provider', 'model', 'session', 'sdk_profile_dir', 'out')
    missing = [f'--{attr.replace("_", "-")}' for attr in fields
               if not isinstance(getattr(args, attr), str) or not getattr(args, attr).strip()]
    if missing: raise InstallError('missing_arguments', '--prepare 需要完整参数：' + '、'.join(missing))
    for attr, pattern in (('provider', kaggle_host.MODEL_RE), ('model', kaggle_host.MODEL_RE),
                          ('session', kaggle_host.SESSION_RE)):
        if not pattern.fullmatch(getattr(args, attr)):
            raise InstallError('invalid_arguments', f'--{attr} 格式不合法；session 必须来自真实目标，不能假造')
def _existing_profile_dir(value):
    raw = Path(value).expanduser()
    if not raw.is_absolute() or any(ord(ch) < 32 for ch in value):
        raise InstallError('invalid_arguments', '--sdk-profile-dir 必须是绝对路径且不含控制字符')
    try: resolved = raw.resolve(strict=True)
    except OSError as exc: raise InstallError('invalid_arguments', '--sdk-profile-dir 必须是已有目录：' + value) from exc
    if not resolved.is_dir(): raise InstallError('invalid_arguments', '--sdk-profile-dir 必须是已有目录：' + value)
    return resolved

def _new_output_dir(value, workspace, runtime, profile):
    raw = Path(value).expanduser()
    if not raw.is_absolute() or any(ord(ch) < 32 for ch in value):
        raise InstallError('invalid_arguments', '--out 必须是绝对路径且不含控制字符')
    path = Path(os.path.abspath(str(raw)))
    if (link := _link_in_chain(path)) is not None: raise InstallError('out_link', '--out 路径包含链接，拒绝跟随：' + str(link))
    resolved = path.resolve()
    blocked = (_overlap(resolved, ROOT) or _overlap(resolved, runtime) or _overlap(resolved, workspace)
               or _overlap(resolved, profile) or any(_overlap(resolved, p) for p in _protected_roots()))
    if blocked: raise InstallError('invalid_arguments', '--out 不能位于仓库/SDK/工作区/SDK profile/真实配置内或与它们互相嵌套：' + str(resolved))
    if any(part == '.dsh' or part.startswith('profiles') for part in resolved.parts):
        raise InstallError('invalid_arguments', '--out 路径不能包含 .dsh 段或以 profiles 开头的目录段')
    if resolved.exists(): raise InstallError('invalid_arguments', '--out 必须是尚不存在的新目录：' + str(resolved))
    return resolved
def _prepare(args, workspace, runtime):
    profile, existed = _existing_profile_dir(args.sdk_profile_dir), workspace.exists()
    out = _new_output_dir(args.out, workspace, runtime, profile)
    if _overlap(workspace, profile): raise InstallError('invalid_arguments', '工作区不能与 --sdk-profile-dir 重叠：' + str(workspace))
    if not shutil.which('node'): raise InstallError('node_missing', '--prepare 需要 PATH 上的 Node.js')
    if existed and not (before := _inspect(workspace, companion=args.keep_observer))['ready']:
        result = _diagnose(workspace, before)
        result['maintenance']['plugins'] = plugins_blocked(
            '已有工作区未就绪，未生成或核实片段自带插件')
        return result
    try:
        info = kaggle_host.prepare(project_root=str(workspace), runtime_root=str(runtime),
                                   sdk_profile_dir=str(profile), provider=args.provider,
                                   model=args.model, session=args.session, out=str(out),
                                   plugin_controls=True, keep_observer=args.keep_observer)
    except (ValueError, OSError, RuntimeError) as exc:
        return _failure(workspace, 'prepare_failed', f'{type(exc).__name__}: {exc}',
                        initialized=(not existed) and workspace.is_dir(),
                        maintenance_plugins=plugins_blocked('prepare 失败，未核实片段自带插件：' + str(exc)))
    if not isinstance(info, dict) or info.get('ok') is not True:
        return _failure(workspace, 'prepare_failed', 'kaggle_host.prepare 未返回成功结果',
                        maintenance_plugins=plugins_blocked('prepare 未返回成功结果，未核实片段自带插件'))
    after, initialized = _inspect(workspace, fresh=not existed, companion=args.keep_observer), bool(info.get('initialized_workspace'))
    if not after['ready']:
        return _failure(workspace, 'prepare_verify_failed', 'kaggle_host.prepare 后工作区校验未通过；片段生成不当作成功',
                        initialized=initialized, blockers=after['blockers'],
                        maintenance_plugins=plugins_blocked('prepare 后工作区校验未通过，未核实片段自带插件'),
                        **_details(after))
    try:
        verified = verify_fragment(out, info, workspace=workspace, session=args.session, keep_observer=args.keep_observer)
        maintenance_plugins = plugins_controlled(verified)
    except (ValueError, OSError, TypeError) as exc:
        reason = '片段实际输出路径/sha256/自带插件核实失败：' + str(exc)
        return _failure(workspace, 'prepare_verify_failed', 'kaggle_host.prepare 片段核实失败：' + str(exc),
                        initialized=initialized, blockers=after['blockers'],
                        maintenance_plugins=plugins_blocked(reason), **_details(after))
    fragment, digest = verified['fragment'], verified['fragment_sha256']
    return _result(workspace, ok=True, status='fragment-ready-not-loaded', initialized=initialized,
                   blockers=[], fragment=fragment, fragment_sha256=digest,
                   **({'runtime_query': {'schema': 'workspace-host-query/v1', 'target_session': args.session,
                                         'transport': 'host-context-only', 'authorized': False}}
                      if args.keep_observer else {}),
                   maintenance_plugins=maintenance_plugins, **_details(after))
def _execute(args):
    if args.keep_observer and not args.prepare: raise InstallError('invalid_arguments', '--keep-observer 只能配合 --prepare 使用')
    if args.check and (args.probe or args.prepare): raise InstallError('invalid_arguments', '--check 只读，不能与 --probe/--prepare 同时使用')
    if args.probe and args.prepare: raise InstallError('invalid_arguments', '--probe 与 --prepare 互斥')
    values = {'--provider': args.provider, '--model': args.model, '--session': args.session,
              '--sdk-profile-dir': args.sdk_profile_dir, '--out': args.out}
    if not args.prepare:
        used = [flag for flag, value in values.items() if value is not None]
        if used: raise InstallError('invalid_arguments', '只有 --prepare 接受参数：' + '、'.join(used))
    if args.prepare: _validate_prepare_inputs(args)
    runtime = _sdk_path(args.runtime_root) if (args.prepare or args.probe) else _runtime_hint(args.runtime_root)
    workspace = _resolve_workspace(args.workspace, runtime)
    if args.prepare: return _prepare(args, workspace, runtime)
    if args.check: return _local(workspace, True)
    if args.probe: return _probe(workspace, runtime)
    return _local(workspace, False)
class _Parser(argparse.ArgumentParser):
    def error(self, message): raise InstallError('invalid_arguments', message)
def _parser():
    parser = _Parser(prog='research.py install', allow_abbrev=False,
                     description='创建/只读检查独立工作区；显式按需隔离探针或生成片段（不加载宿主）。')
    flags = (('--workspace', '工作区路径（默认仓库旁 kaggle-ws，允许相对路径）', False), ('--check', '只读检查；新目录返回 would-initialize，不创建', True),
             ('--probe', '额外运行既有真实 DSH Loader 隔离试用（不在目标工作区）', True), ('--runtime-root', f'DSH SDK 实体目录；省略时读环境 {SDK_ENV}', False),
             ('--keep-observer', '保留外部观察者，仅为已有工作区生成六组件片段，不接管提问', True),
             ('--prepare', '额外复用 kaggle_host.prepare(plugin_controls=True) 生成片段', True), ('--provider', '--prepare 必填：模型提供方', False),
             ('--model', '--prepare 必填：模型名', False), ('--session', '--prepare 必填：真实根会话 id（session-<uuid>）', False),
             ('--sdk-profile-dir', '--prepare 必填：仅用于解析 SDK 的 profile 目录', False), ('--out', '--prepare 必填：尚不存在的新输出目录', False))
    for flag, help_text, switch in flags:
        parser.add_argument(flag, default=False if switch else None,
                            action='store_true' if switch else 'store', help=help_text)
    return parser
def _finalize_maintenance(result, prepare_requested):
    maintenance = result.get('maintenance')
    if not isinstance(maintenance, dict):
        maintenance = maintenance_report(
            result.get('workspace'), blockers=result.get('blocker_codes'), storage=result.get('storage'),
            database_exists=result.get('database_exists'), plugins=plugins_not_configured(),
            storage_detail=result.get('storage_detail'))
        result['maintenance'] = maintenance
    plugins = maintenance.get('plugins')
    if (prepare_requested and result.get('ok') is not True and isinstance(plugins, dict)
            and plugins.get('decision') == 'not_configured'):
        maintenance['plugins'] = plugins_blocked(
            result.get('error') or '--prepare 未完成，未核实片段自带插件')
    return result
def main(argv=None):
    raw = list(sys.argv[1:] if argv is None else argv)
    args = None
    try:
        args = _parser().parse_args(raw)
        result = _execute(args)
    except SystemExit: raise
    except InstallError as exc:
        result = _failure(_workspace_hint(getattr(args, 'workspace', None)), exc.code, str(exc))
    except Exception as exc:  # 统一 JSON，非零退出
        result = _failure(_workspace_hint(getattr(args, 'workspace', None)),
                          'unexpected_error', f'{type(exc).__name__}: {exc}')
    result = _finalize_maintenance(
        result, bool(getattr(args, 'prepare', False)) or '--prepare' in raw)
    print(json.dumps(result, ensure_ascii=False, default=str))
    return 0 if result.get('ok') else 2
if __name__ == '__main__': raise SystemExit(main())
