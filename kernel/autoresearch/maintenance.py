# GENERATED-BY: maintenance CLI lane, 2026-12-15 +08:00
# LAST-EDIT: 2026-12-24 工作区内框架维护入口。此前：2026-12-16 维护候选精简字段；update 结果仍附 maintenance.database/plugins。
# PURPOSE: 工作区维护：只读版本诊断、受管规则更新与最近一次同步回滚；不联网、不改 Git/数据库/宿主
# ORIGIN: 首版；用户要求复用 tools.upgrade_workspace、workspace_layout、work_round 与 recovery；维护候选复用 maintenance_policy
# CUMULATIVE-DELTA: 允许经清单核验的直属 framework 源码目录，角色与部署授权不变。此前：apply 要求标准中文布局标记；清单路径用 inside 校验；Git 用 status --porcelain=v2 --branch 一次读取并另查 tags；回执只保留 changes/conflicts/backup；update 附 maintenance 只读候选，旧库仅唯一 storage_missing 且已有库时试迁预览，失败拒绝，不授权、不执行、不改开关。
from __future__ import annotations
import argparse, json, os, subprocess, sys
from pathlib import Path
from .maintenance_policy import maintenance_report, plugins_not_configured
from .workspace_layout import CHINESE_LAYOUT_DIRECTORIES, resolve_layout
ROOT = Path(__file__).resolve().parents[2]; HOST_LOADED = 'unverified'
MANIFEST_REL = '.autoresearch/layout-manifest.json'; LAYOUT_MARKER_REL = '.autoresearch/workspace-layout.json'
DATABASE_REL = '.autoresearch/runtime.sqlite3'; NEXT = ['本工具不联网、不改 Git、数据库或宿主；host_loaded 固定为 unverified。']
GIT_EMPTY = {'available': False, 'is_git': None, 'commit': None, 'branch': None, 'detached': None,
             'tags': [], 'dirty': None, 'unborn': None, 'state': 'unavailable', 'reason': None}
def _is_link(path): return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())
def _same_path(left, right):
    return os.path.normcase(os.path.realpath(str(left))) == os.path.normcase(os.path.realpath(str(right)))
def embedded_framework(workspace, framework):
    """Only the explicitly registered direct child is an allowed co-location."""
    root, source = Path(workspace), Path(framework)
    if not root.is_absolute() or source != root / 'framework': return False
    marker = root / MANIFEST_REL
    if any(_is_link(p) for p in (root, source, marker.parent, marker)): return False
    try:
        if root.resolve(strict=True) != root or source.resolve(strict=True) != source: return False
        if not marker.is_file() or marker.stat().st_nlink != 1: return False
        doc = json.loads(marker.read_bytes())
        return (isinstance(doc, dict) and doc.get('format') == 1 and doc.get('profile') == 'agent-harness'
                and isinstance(doc.get('files'), list) and doc.get('framework_root') == str(source))
    except (OSError, ValueError, RuntimeError): return False

def _run_git(root, args):
    try:
        from .recovery import _git_env
        env = _git_env(None)
        env.pop('GIT_CONFIG_NOSYSTEM', None); env.pop('GIT_CONFIG_GLOBAL', None)
        return subprocess.run(['git', '-C', str(root), *args], stdin=subprocess.DEVNULL,
                              capture_output=True, text=True, encoding='utf-8',
                              errors='replace', env=env, timeout=10)
    except Exception:
        return None
def inspect_framework_git(framework=None):
    root = Path(ROOT if framework is None else framework)
    if not root.is_dir(): return dict(GIT_EMPTY, reason='框架目录不存在：' + str(root))
    if not (root / '.git').exists():
        return dict(GIT_EMPTY, is_git=False, state='not-git', reason='不是独立 Git 工作树根（可能在父目录仓库内）')
    status = _run_git(root, ['--no-optional-locks', 'status', '--porcelain=v2', '--branch'])
    if status is None: return dict(GIT_EMPTY, reason='无法运行 git（缺失或超时）；未伪造版本信息')
    if status.returncode != 0:
        return dict(GIT_EMPTY, is_git=False, state='not-git', reason='不是 Git 工作树；未伪造提交、分支或标签')
    lines = status.stdout.splitlines()
    fields = {l.split(' ', 2)[1]: l.split(' ', 2)[2].strip() for l in lines if l.startswith('# branch.')}
    oid, raw = fields.get('branch.oid'), fields.get('branch.head')
    unborn = oid == '(initial)'; commit = None if unborn or oid is None else oid
    branch = None if raw in (None, '(detached)') else raw
    dirty = any(line.strip() and not line.startswith('#') for line in lines)
    tags = _run_git(root, ['tag', '--points-at', commit]) if commit else None
    tags = sorted({x.strip() for x in tags.stdout.splitlines() if x.strip()}) if tags and tags.returncode == 0 else []
    return dict(GIT_EMPTY, available=True, is_git=True, commit=commit, branch=branch, detached=branch is None,
                dirty=dirty, unborn=unborn, tags=tags, state='unborn' if unborn else ('dirty' if dirty else 'clean'))
def _inspect_manifest(root, framework):
    info = {'path': MANIFEST_REL, 'status': 'missing', 'framework_root': None,
            'same_framework_root': None, 'reason': '缺少 ' + MANIFEST_REL}
    path = root / MANIFEST_REL
    if _is_link(root / '.autoresearch') or _is_link(path):
        return dict(info, status='invalid', reason='状态目录或清单是链接，拒绝跟随')
    if not path.exists(): return info
    try:
        doc = json.loads(path.read_bytes())
        if not isinstance(doc, dict): raise ValueError('清单必须是 JSON 对象')
        if doc.get('format') != 1 or doc.get('profile') != 'agent-harness':
            return dict(info, status='unsupported', reason='只支持 format=1 的 agent-harness 工作区')
        files = doc.get('files')
        if not isinstance(files, list): raise ValueError('清单 files 必须是数组')
        seen = set()
        for entry in files:
            rel = entry.get('path') if isinstance(entry, dict) else None
            if not isinstance(rel, str) or not rel or rel in seen: raise ValueError('清单路径无效或重复')
            _upgrade_module().inside(root, rel); seen.add(rel)
    except (OSError, ValueError, ImportError) as exc:
        return dict(info, status='invalid', reason='清单无效：' + str(exc))
    recorded = doc.get('framework_root')
    ok = isinstance(recorded, str) and bool(recorded.strip())
    return dict(info, status='ok', framework_root=recorded if ok else None,
                reason=None if ok else '清单缺少 framework_root，无法确认框架根',
                same_framework_root=_same_path(recorded, framework) if ok else None)
def _inspect_layout(root):
    info = {'path': LAYOUT_MARKER_REL, 'status': 'invalid', 'marked': None, 'directories': None, 'reason': None}
    if _is_link(root / '.autoresearch') or _is_link(root / LAYOUT_MARKER_REL):
        return dict(info, reason='状态目录或布局标记是链接，拒绝跟随')
    try:
        public = resolve_layout(root).as_public()
    except (ValueError, OSError) as exc:
        return dict(info, reason=str(exc))
    marked = bool(public.get('marked'))
    return dict(info, status='marked' if marked else 'legacy', marked=marked, directories=public.get('directories'))
def _inspect_storage(root):
    database = root / DATABASE_REL
    info = {'path': DATABASE_REL, 'reason': None}
    if _is_link(root / '.autoresearch') or _is_link(database):
        return 'invalid', dict(info, reason='状态目录或数据库是链接，拒绝跟随')
    if not database.exists(): return 'missing', dict(info, reason='数据库文件不存在')
    try:
        if not database.is_file() or database.stat().st_nlink != 1: raise ValueError('数据库不是独立的常规文件')
        from .work_round import inspect_round_storage; result = inspect_round_storage(str(root))
    except (OSError, ValueError, TypeError) as exc:
        return 'invalid', dict(info, reason=str(exc))
    return str(result.get('storage') or 'indeterminate'), dict(info, reason=result.get('reason'))
def inspect_workspace(workspace):
    root, framework = Path(workspace).resolve(), Path(ROOT).resolve()
    manifest, layout = _inspect_manifest(root, framework), _inspect_layout(root)
    storage, detail = _inspect_storage(root)
    blockers = []
    status = manifest['status']
    if status != 'ok':
        blockers.append({'missing': 'manifest_missing', 'unsupported': 'manifest_unsupported',
                         'invalid': 'manifest_invalid'}[status])
    elif manifest.get('same_framework_root') is not True:
        blockers.append('framework_root_mismatch' if manifest.get('same_framework_root') is False
                        else 'framework_root_unknown')
    if layout['status'] == 'invalid': blockers.append('workspace_layout_invalid')
    elif not layout['marked']: blockers.append('layout_marker_missing')
    elif layout['directories'] != CHINESE_LAYOUT_DIRECTORIES: blockers.append('layout_not_chinese')
    if root == framework: blockers.append('workspace_is_framework')
    if storage != 'ready':
        blockers.append('storage_missing' if storage == 'missing' else
                        'storage_sidecar' if detail.get('reason') == 'sqlite-sidecar' else 'storage_not_ready')
    return {'path': str(root), 'manifest': manifest, 'layout': layout, 'storage': storage,
            'storage_detail': detail, 'blockers': blockers, 'ready': not blockers}
def _upgrade_module():
    if str(ROOT) not in sys.path: sys.path.insert(0, str(ROOT))
    from tools import upgrade_workspace
    return upgrade_workspace
_RESULT_KEYS = ('ok', 'applied', 'changes', 'conflicts', 'backup', 'restore', 'new_files', 'removed',
                'reason', 'error', 'recovery', 'recovery_errors', 'preview_available', 'preview_reason')
def _update_maintenance(workspace, *, blockers, storage, storage_detail=None):
    return maintenance_report(workspace, blockers=blockers, storage=storage,
                              storage_detail=storage_detail)
def _run_command(command, workspace, apply):
    if workspace is None: raise ValueError('需要 --workspace PATH')
    if not Path(workspace).is_dir():
        missing = {'ok': False, 'applied': False, 'host_loaded': HOST_LOADED, 'command': command,
                   'workspace': str(workspace), 'framework_root': str(ROOT.resolve()), 'storage': 'missing',
                   'blocker_codes': ['workspace_missing'], 'error': '工作区不存在或不是目录：' + str(workspace),
                   'ready_to_apply': False, 'next_steps': NEXT, 'network_used': False}
        if command == 'update':
            missing['maintenance'] = _update_maintenance(
                workspace, blockers=['workspace_missing'], storage='missing')
        return missing
    diagnosis = inspect_workspace(workspace)
    blockers = diagnosis['blockers']
    result, error = None, None
    try:
        module = _upgrade_module()
        action = module.upgrade if command == 'update' else getattr(module, 'rollback', None)
        if command == 'update' and diagnosis['manifest']['status'] != 'ok':
            error = '清单不可用：' + str(diagnosis['manifest'].get('reason'))
        elif callable(action):
            result = action(workspace, apply=apply and not blockers,
                            **({'framework': ROOT} if command == 'update' else {}))
        else:
            error = '当前框架的 tools/upgrade_workspace.py 没有可调用的 rollback'
    except (ValueError, OSError, TypeError, KeyError, AttributeError, RuntimeError, ImportError) as exc:
        cross = any(c in ('framework_root_mismatch', 'framework_root_unknown') for c in blockers)
        if command == 'rollback' and not apply and cross:
            result = {'ok': True, 'applied': False, 'preview_available': False,
                      'preview_reason': f'{type(exc).__name__}: {exc}'}
        else:
            error = f'{type(exc).__name__}: {exc}'
    payload = {key: result[key] for key in _RESULT_KEYS if isinstance(result, dict) and key in result}
    ok = result is not None and bool(payload.get('ok')) and not error and not (apply and blockers)
    applied = apply and bool(payload.get('applied')) and ok
    if error: payload['error'] = error
    payload.update(ok=ok, applied=applied, host_loaded=HOST_LOADED, command=command,
                   workspace=str(workspace), framework_root=str(Path(ROOT).resolve()),
                   storage=diagnosis.get('storage'), manifest=diagnosis.get('manifest'),
                   layout=diagnosis.get('layout'), blocker_codes=list(blockers),
                   ready_to_apply=bool(ok and not blockers), next_steps=NEXT, network_used=False)
    if command == 'update':
        payload['maintenance'] = _update_maintenance(
            diagnosis.get('path') or workspace, blockers=blockers,
            storage=diagnosis.get('storage'), storage_detail=diagnosis.get('storage_detail'))
    return payload
def version(workspace=None):
    root = Path(ROOT)
    payload = {'ok': True, 'command': 'version', 'host_loaded': HOST_LOADED,
               'framework_root': str(root.resolve()) if root.exists() else str(root),
               'framework_git': inspect_framework_git(root), 'workspace': None, 'storage': None,
               'network_used': False, 'next_steps': NEXT}
    if workspace is None: return payload
    requested = Path(workspace)
    if not requested.is_dir():
        return dict(payload, ok=False, storage='missing', workspace={'path': str(requested),
                    'exists': requested.exists(), 'is_dir': False},
                    error='工作区不存在或不是目录：' + str(requested))
    diagnosis = inspect_workspace(requested.resolve())
    payload.update(workspace={'path': diagnosis['path'], 'exists': True, 'is_dir': True},
                   manifest=diagnosis['manifest'], layout=diagnosis['layout'],
                   storage=diagnosis['storage'], storage_detail=diagnosis['storage_detail'],
                   blocker_codes=diagnosis['blockers'], ready_to_apply=diagnosis['ready'])
    return payload
def _parser():
    parser = argparse.ArgumentParser(prog='research.py', description='维护命令：只读诊断、受管规则更新与回滚。')
    sub = parser.add_subparsers(dest='command', required=True)
    for name in ('version', 'update', 'rollback'):
        item = sub.add_parser(name, help=name + ' 维护命令')
        item.add_argument('--workspace', required=name != 'version', default=None, help='工作区路径')
        if name != 'version': item.add_argument('--apply', action='store_true', help='真正写入')
    return parser
def main(argv=None):
    args = _parser().parse_args(list(sys.argv[1:] if argv is None else argv))
    try:
        result = (version(args.workspace) if args.command == 'version'
                  else _run_command(args.command, args.workspace, args.apply))
    except Exception as exc:
        result = {'ok': False, 'host_loaded': HOST_LOADED, 'command': args.command, 'network_used': False,
                  'error': f'{type(exc).__name__}: {exc}', 'next_steps': NEXT, 'applied': False, 'storage': None}
        if args.command == 'update':
            result['maintenance'] = _update_maintenance(
                args.workspace, blockers=['unexpected_error'], storage=None)
    print(json.dumps(result, ensure_ascii=False, indent=2, default=str))
    return 0 if result.get('ok') else 2
def update(workspace, *, apply=False): return _run_command('update', workspace, apply)
def rollback(workspace, *, apply=False): return _run_command('rollback', workspace, apply)
if __name__ == '__main__':
    raise SystemExit(main())
