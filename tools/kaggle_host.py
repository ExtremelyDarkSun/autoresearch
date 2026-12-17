# GENERATED-BY: kaggle_host installer lane (2026-12-15 +08:00)
# LAST-EDIT: 2026-12-16 六组件预检隔离专题。此前： 2026-12-16 增加保留外部观察者的显式兼容模式。此前： 2026-12-16 已有工作区预检改为按包导入复用 project_layout.validate_runtime_layout（新建仍用全量 validate_layout）；回执附 layout_warnings/layout_diagnostics（含 skipped_history_documents）且不声称完整文档校验通过。
# PURPOSE: 用显式输入、research.py init、现有工作轮存储检查、运行时布局校验与 gen-profile-patch.mjs 生成 workspace-host 八组件正式片段；不复制框架整树、不写仓库/现有 profile/用户 .dsh/真实部署路径、不加载宿主。
# ORIGIN: research.py、kernel/autoresearch/project_layout.py、kernel/autoresearch/work_round.py、kernel/hosts/dsh/tools/gen-profile-patch.mjs、kernel/hosts/dsh/plugins/workspace-host/index.mjs。
# CUMULATIVE-DELTA: 仅保留观察者的已有工作区片段使用受管范围。此前： 显式六组件模式不挂观察者及其自修，不继承八件部署授权；默认不变。此前： 已有工作区预检复用 validate_runtime_layout（现行清单唯一、必读材料、布局、归属、框架/受管文档链接照旧阻断；仅用户专题证据/历史副本普通缺失引用列 layout_warnings/layout_diagnostics 并透传 skipped_history_documents 跳过计数），新建仍走完整 validate_layout；--kaggle-context/--kaggle-tool-view/--plugin-controls 默认关；--plugin-defaults-path 仅随 plugin-controls 用于新工作区；清单无效或跨根先拒绝不读后续；生成器只走 stdout，产物仅 fragment.yml。
from __future__ import annotations
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
PYTHON = Path(sys.executable).resolve()
COMPONENTS = ('self-repair', 'goal-observer', 'tool-catalog', 'communication',
              'framework-repair', 'plan-author', 'status-review', 'work-round')
COMPANION_COMPONENTS = tuple(c for c in COMPONENTS if c not in ('goal-observer', 'self-repair'))
SESSION_RE = re.compile(r'session-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')
MODEL_RE = re.compile(r'[a-zA-Z0-9][a-zA-Z0-9._:/-]*')
FRAMEWORK_FILES = ('research.py', 'kernel/autoresearch/work_round.py',
                   'kernel/hosts/dsh/tools/gen-profile-patch.mjs',
                   'kernel/hosts/dsh/plugins/workspace-host/index.mjs',
                   'kernel/hosts/dsh/plugins/workspace-host/switches.mjs',
                   'kernel/hosts/dsh/plugins/workspace-host/controls.mjs')

class HostError(ValueError):
    """显式拒绝或真实失败；命令行以 JSON 输出并非零退出。"""

def _abs(value, label):
    if not isinstance(value, str) or not value.strip():
        raise HostError(f'{label} 必填')
    path = Path(value)
    if not path.is_absolute() or any(ord(ch) < 32 for ch in value):
        raise HostError(f'{label} 必须是绝对路径且不含控制字符：{value!r}')
    return path

def _resolve(path, *, strict=False):
    try:
        return path.resolve(strict=strict)
    except OSError as exc:
        raise HostError(f'路径无法解析：{path}（{exc}）') from exc

def _within(child, root): return child == root or child.is_relative_to(root)
def _overlap(left, right): return _within(left, right) or _within(right, left)
def _is_link(path): return path.is_symlink() or bool(getattr(path, 'is_junction', lambda: False)())
def _link_in_chain(path):
    for candidate in (path, *path.parents):
        try:
            if (candidate.exists() or candidate.is_symlink()) and _is_link(candidate): return candidate
        except OSError: pass
    return None
def _digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()

def _protected_roots():
    return [_resolve(Path.home() / '.dsh')] + [
        _resolve(Path(os.environ[key])) for key in ('DSH_HOME', 'DSH_PROFILE_DIR') if os.environ.get(key)]

def _run(argv, label):
    env = dict(os.environ)
    env['PYTHONDONTWRITEBYTECODE'] = '1'
    env['PATH'] = str(PYTHON.parent) + os.pathsep + env.get('PATH', '')
    try:
        result = subprocess.run(argv, cwd=str(REPO), env=env, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=180, shell=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise HostError(f'{label} 无法执行：{exc}') from exc
    if result.returncode != 0:
        text = (result.stdout + b'\n' + result.stderr).decode('utf-8', errors='replace').strip()
        raise HostError(f'{label} 失败（exit={result.returncode}）：{text[-2000:]}')
    return result.stdout

def _research_json(*args, label):
    text = _run([str(PYTHON), '-X', 'utf8', '-B', str(REPO / 'research.py'), *args], label).decode('utf-8', errors='replace')
    try:
        data = json.loads(text)
    except ValueError as exc:
        raise HostError(f'{label} 输出不是合法 JSON：{exc}') from exc
    if not isinstance(data, dict):
        raise HostError(f'{label} 输出不是 JSON 对象')
    return data

def _project_layout():
    """按包导入复用 project_layout（避免与 tools 之间循环依赖；不复制校验实现）。"""
    if str(REPO) not in sys.path:
        sys.path.insert(0, str(REPO))
    from kernel.autoresearch import project_layout
    return project_layout

def _check_workspace(workspace, *, fresh=False, companion=False):
    database = workspace / '.autoresearch/runtime.sqlite3'
    manifest = workspace / '.autoresearch/layout-manifest.json'
    if not database.is_file() or not manifest.is_file():
        raise HostError('--project-root 已存在但不是 research.py init 建立的工作区；请换全新目录或先初始化')
    if _is_link(workspace / '.autoresearch') or _is_link(manifest) or _is_link(database):
        raise HostError('工作区状态目录、清单或数据库是链接，拒绝跟随')
    try:
        doc = json.loads(manifest.read_bytes())
    except (OSError, ValueError) as exc:
        raise HostError('工作区清单无效：' + str(exc)) from exc
    if not isinstance(doc, dict) or doc.get('format') != 1 or doc.get('profile') != 'agent-harness':
        raise HostError('工作区清单无效：只支持 format=1 的 agent-harness 工作区')
    recorded = doc.get('framework_root')
    if not isinstance(recorded, str) or not recorded.strip():
        raise HostError('工作区清单缺少 framework_root，拒绝继续')
    if os.path.normcase(os.path.realpath(recorded)) != os.path.normcase(os.path.realpath(REPO)):
        raise HostError('工作区清单 framework_root 跨根，拒绝继续：' + recorded)
    before = (_digest(database), _digest(manifest))
    layout_module = _project_layout()
    if fresh:
        layout = layout_module.validate_layout(str(workspace))
    elif companion:
        layout = layout_module.validate_runtime_layout(str(workspace), companion=True)
    else:
        layout = layout_module.validate_runtime_layout(str(workspace))
    if layout.get('ok') is not True:
        raise HostError('layout-check 未通过：' + '；'.join(str(x) for x in (layout.get('errors') or [])[:5]))
    storage = _research_json('work-round', 'inspect-storage', '--workspace', str(workspace), label='work-round inspect-storage')
    if storage.get('ok') is not True or storage.get('storage') != 'ready':
        raise HostError(f"工作轮存储检查未通过：{storage.get('storage') or storage.get('reason') or storage}")
    if before != (_digest(database), _digest(manifest)):
        raise HostError('工作区只读校验期间状态文件发生变化，拒绝继续')
    passed = layout.get('ok') is True
    warnings = list(layout.get('warnings') or [])
    return {
        'layout_warnings': warnings,
        'layout_diagnostics': {
            'mode': 'full' if fresh else 'companion' if companion else 'runtime',
            'full_document_validation': bool(fresh and passed),
            'documents_validated': bool(fresh and passed),
            'warnings': warnings,
            'warning_count': layout.get('warning_count', len(warnings)),
            'tolerated_missing': list(layout.get('tolerated_missing') or []),
            'tolerated_missing_count': layout.get(
                'tolerated_missing_count', len(layout.get('tolerated_missing') or [])),
            'history_manifests': dict(layout.get('history_manifests') or {}),
            'skipped_history_documents': layout.get('skipped_history_documents', 0),
            'errors_truncated': bool(layout.get('errors_truncated')),
            'warnings_truncated': bool(layout.get('warnings_truncated')),
        },
        'full_document_validation': bool(fresh and passed),
        'documents_validated': bool(fresh and passed),
        'layout_validation_scope': 'full' if fresh else 'companion' if companion else 'runtime',
    }

def _generate(workspace, runtime, sdk_profile, provider, model, session, out,
              kaggle_context=False, kaggle_tool_view=False,
              plugin_controls=False, plugin_defaults_path=None, keep_observer=False):
    node = shutil.which('node')
    if not node:
        raise HostError('需要 Node.js 24：PATH 上找不到 node')
    host = {'enabled': True, 'runtimeRoot': str(runtime), 'profileDir': str(sdk_profile),
            'pythonExecutable': str(PYTHON), 'provider': provider, 'model': model,
            'rootSessionIds': [session]}
    if keep_observer:
        host['keepObserver'] = True
    if kaggle_context:
        host['kaggleContext'] = True
    if kaggle_tool_view:
        host['kaggleToolView'] = True
    if plugin_controls:
        host['pluginControls'] = True
    if plugin_defaults_path is not None:
        host['pluginDefaultsPath'] = plugin_defaults_path
    deployment = {'workspace': str(workspace), 'plugins': {'workspace-host': host}}
    with tempfile.TemporaryDirectory(prefix='kaggle-host-') as tmp:
        deployment_path = Path(tmp) / 'deployment.json'
        deployment_path.write_text(json.dumps(deployment, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        raw = _run([node, str(REPO / 'kernel/hosts/dsh/tools/gen-profile-patch.mjs'),
                    '--deployment', str(deployment_path)], 'gen-profile-patch.mjs')
    try:
        output = raw.decode('utf-8')
    except UnicodeDecodeError as exc:
        raise HostError('生成器 stdout 不是合法 UTF-8') from exc
    marker = '\n条目：'
    if output.count(marker) != 1:
        raise HostError('生成器 stdout 不是单一完整片段')
    text, tail = output.split(marker, 1)
    if not tail.splitlines() or tail.splitlines()[0] != 'workspace-host':
        raise HostError('生成器 stdout 片段不是单一 workspace-host 条目')
    expected = text.encode('utf-8')
    if text.count('- insert:') != 1 or 'id: workspace-host' not in text or 'disabled: false' not in text:
        raise HostError('生成的片段不是单一启用的 workspace-host 条目')
    if 'installationNonce' in text:
        raise HostError('片段意外包含 installationNonce（不继承绑定授权）')
    for component in (COMPANION_COMPONENTS if keep_observer else COMPONENTS):
        if f"- '{component}'" not in text:
            raise HostError(f'生成的片段缺少组件：{component}')
    if kaggle_context and 'kaggleContext: true' not in text:
        raise HostError('生成的片段缺少 kaggleContext: true')
    if kaggle_tool_view and 'kaggleToolView: true' not in text:
        raise HostError('生成的片段缺少 kaggleToolView: true')
    if plugin_controls and 'pluginControls: true' not in text:
        raise HostError('生成的片段缺少 pluginControls: true')
    if not plugin_controls and 'pluginControls' in text:
        raise HostError('未启用 --plugin-controls 时片段不得包含 pluginControls')
    if plugin_defaults_path is not None and 'pluginDefaultsPath:' not in text:
        raise HostError('生成的片段缺少 pluginDefaultsPath')
    if _is_link(out) or out.exists() or out.is_symlink():
        raise HostError(f'--out 必须是尚不存在的新目录：{out}')
    try:
        out.mkdir(parents=True, exist_ok=False)
    except OSError as exc:
        raise HostError('--out 创建失败：' + str(exc)) from exc
    fragment = out / 'fragment.yml'
    try:
        with open(fragment, 'xb') as handle:
            handle.write(expected)
        if _is_link(fragment) or not fragment.is_file() or fragment.read_bytes() != expected:
            raise HostError('片段产物与生成器原始期望字节不一致')
        entries = list(out.iterdir())
        if [path.name for path in entries] != ['fragment.yml'] or any(_is_link(path) for path in entries):
            raise HostError('--out 只能包含非链接的 fragment.yml')
    except OSError as exc:
        if fragment.is_file() and not _is_link(fragment):
            fragment.unlink()
        try: out.rmdir()
        except OSError: pass
        raise HostError('片段独占写入失败：' + str(exc)) from exc
    except HostError:
        if fragment.is_file() and not _is_link(fragment):
            fragment.unlink()
        try: out.rmdir()
        except OSError: pass
        raise
    return fragment

def prepare(*, project_root, runtime_root, sdk_profile_dir, provider, model, session, out,
            kaggle_context=False, kaggle_tool_view=False,
            plugin_controls=False, plugin_defaults_path=None, keep_observer=False):
    """创建全新独立工作区（或只读校验已有工作区），只在新目录写出 fragment.yml。"""
    for label, value in (('--kaggle-context', kaggle_context), ('--kaggle-tool-view', kaggle_tool_view),
                         ('--plugin-controls', plugin_controls)):
        if not isinstance(value, bool):
            raise HostError(f'{label} 必须是布尔值')
    if plugin_defaults_path is not None and not isinstance(plugin_defaults_path, str):
        raise HostError('--plugin-defaults-path 必须是路径字符串')
    if plugin_defaults_path is not None and not plugin_controls:
        raise HostError('--plugin-defaults-path 需要同时显式 --plugin-controls')
    if not isinstance(keep_observer, bool) or (keep_observer and not plugin_controls):
        raise HostError('keep_observer 需要布尔值且启用时必须带 plugin_controls')
    missing = [item for item in FRAMEWORK_FILES if not (REPO / item).is_file()]
    if missing:
        raise HostError('本仓库缺少框架入口：' + '、'.join(missing))
    probe = 'python.exe' if os.name == 'nt' else 'python3'
    if not PYTHON.is_file() or not (PYTHON.parent / probe).is_file():
        raise HostError(f'sys.executable 或同目录的 {probe} 不可用：{PYTHON}')
    runtime = _resolve(_abs(runtime_root, '--runtime-root'), strict=True)
    package = runtime / 'packages/compaction/compaction-basic'
    if not (package / 'package.json').is_file() or not (package / 'lib/index.js').is_file():
        raise HostError(f'--runtime-root 缺 packages/compaction/compaction-basic：{runtime}')
    sdk_profile = _resolve(_abs(sdk_profile_dir, '--sdk-profile-dir'), strict=True)
    if not sdk_profile.is_dir():
        raise HostError(f'--sdk-profile-dir 必须是已有目录：{sdk_profile}')
    for label, value, pattern in (('--provider', provider, MODEL_RE), ('--model', model, MODEL_RE),
                                  ('--session', session, SESSION_RE)):
        if not isinstance(value, str) or not pattern.fullmatch(value):
            raise HostError(f'{label} 必须是合法的提供方/模型/session 标识')
    project_abs, out_abs = _abs(project_root, '--project-root'), _abs(out, '--out')
    for label, raw_path in (('--project-root', project_abs), ('--out', out_abs)):
        link = _link_in_chain(raw_path)
        if link is not None:
            raise HostError(f'{label} 路径包含链接，拒绝跟随：{link}')
    project, out_path = _resolve(project_abs), _resolve(out_abs)
    for label, path in (('--project-root', project), ('--out', out_path)):
        blocked = (_within(path, REPO) or _within(path, runtime)
                   or any(_within(path, root) for root in _protected_roots()) or _overlap(path, sdk_profile))
        if blocked:
            raise HostError(f'{label} 位于仓库/真实配置/部署路径或与 SDK profile 重叠，拒绝：{path}')
    if any(part == '.dsh' or part.startswith('profiles') for part in out_path.parts):
        raise HostError('--out 路径不能包含 .dsh 段或以 profiles 开头的目录段')
    if out_path.exists() or out_path.is_symlink():
        raise HostError(f'--out 必须是尚不存在的新目录：{out_path}')
    defaults_path = None
    if plugin_defaults_path is not None:
        defaults_path = _resolve(_abs(plugin_defaults_path, '--plugin-defaults-path'))
        blocked_defaults = (_within(defaults_path, REPO) or _within(defaults_path, runtime)
                            or any(_within(defaults_path, root) for root in _protected_roots())
                            or _overlap(defaults_path, sdk_profile) or _within(defaults_path, project))
        if blocked_defaults:
            raise HostError(f'--plugin-defaults-path 必须是独立于工作区/仓库/真实配置的外部绝对路径：{defaults_path}')
        if any(part == '.dsh' or part.startswith('profiles') for part in defaults_path.parts):
            raise HostError('--plugin-defaults-path 不能位于 .dsh 或 profiles 段内')
        if defaults_path.exists() and (defaults_path.is_symlink() or not defaults_path.is_file()):
            raise HostError(f'--plugin-defaults-path 已存在但不是普通文件：{defaults_path}')
    if _overlap(out_path, project):
        raise HostError('--out 不能与工作区相同或互相嵌套')
    if keep_observer and not project.is_dir():
        raise HostError('keep_observer 只用于已有工作区')
    if project.exists() or project.is_symlink():
        if project.is_symlink() or not project.is_dir():
            raise HostError(f'--project-root 已存在但不是普通目录：{project}')
        initialized = False
    else:
        initialized = True
        _run([str(PYTHON), '-X', 'utf8', '-B', str(REPO / 'research.py'), 'init', '--workspace', str(project)], 'research.py init')
        if not (project / '.autoresearch/runtime.sqlite3').is_file():
            raise HostError('research.py init 返回成功但没有生成空工作区状态库')
    workspace = _resolve(project, strict=True)
    if not initialized and plugin_defaults_path is not None:
        raise HostError('--plugin-defaults-path 仅用于新工作区；现有工作区不接受新默认模板（避免污染已存在 ws）')
    layout_info = _check_workspace(workspace, fresh=initialized, companion=keep_observer)
    fragment = _generate(workspace, runtime, sdk_profile, provider, model, session, out_path,
                         kaggle_context=kaggle_context, kaggle_tool_view=kaggle_tool_view,
                         plugin_controls=plugin_controls, keep_observer=keep_observer,
                         plugin_defaults_path=str(defaults_path) if defaults_path is not None else None)
    result = {'ok': True, 'status': 'fragment-ready-not-loaded', 'initialized_workspace': initialized,
              'framework_root': str(REPO), 'project_root': str(workspace), 'runtime_root': str(runtime),
              'sdk_profile_dir': str(sdk_profile), 'provider': provider, 'model': model, 'session': session,
              'fragment': str(fragment), 'fragment_sha256': _digest(fragment), 'components': list(COMPANION_COMPONENTS if keep_observer else COMPONENTS),
              'kaggle_context': kaggle_context, 'kaggle_tool_view': kaggle_tool_view,
              'plugin_controls': plugin_controls,
              'plugin_defaults_path': str(defaults_path) if defaults_path is not None else None,
              'host_loaded': False, 'model_behavior_verified': False}
    result.update(layout_info)
    return result

def build_parser():
    parser = argparse.ArgumentParser(
        description='创建独立新工作区并生成 workspace-host 八组件正式片段（未加载；不写仓库/profile）。',
        allow_abbrev=False)
    for name, help_text in (
        ('--project-root', '全新工作区绝对路径，或已由 research.py init 初始化的已有工作区'),
        ('--runtime-root', 'DSH SDK 根绝对路径（含 packages/compaction/compaction-basic）'),
        ('--sdk-profile-dir', '仅用于解析 SDK 的 profile 目录绝对路径（只读，不写入）'),
        ('--provider', '模型提供方'), ('--model', '模型名'),
        ('--session', '目标根会话 id（session-<uuid>）'),
        ('--out', '尚不存在的新目录绝对路径；只写出 fragment.yml'),
    ):
        parser.add_argument(name, required=True, help=help_text)
    parser.add_argument('--kaggle-context', action='store_true',
                        help='透传 kaggleContext=true（默认关闭；只写配置，不自动接入 SDK 指令加载）')
    parser.add_argument('--kaggle-tool-view', action='store_true',
                        help='透传 kaggleToolView=true（默认关闭；宿主加载后按会话/cwd/权限投影工具展示）')
    parser.add_argument('--plugin-controls', action='store_true',
                        help='显式 opt-in：透传 pluginControls=true 注册 workspace_plugins 管理入口（默认关，不影响八项研究工具）')
    parser.add_argument('--plugin-defaults-path', default=None,
                        help='与新工作区默认模板文件同级的外部绝对路径（仅随 --plugin-controls 使用；不读取/创建模板）')
    return parser

def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        result = prepare(project_root=args.project_root, runtime_root=args.runtime_root,
                         sdk_profile_dir=args.sdk_profile_dir, provider=args.provider,
                         model=args.model, session=args.session, out=args.out,
                         kaggle_context=args.kaggle_context, kaggle_tool_view=args.kaggle_tool_view,
                         plugin_controls=args.plugin_controls, plugin_defaults_path=args.plugin_defaults_path)
    except HostError as exc:
        result = {'ok': False, 'status': 'rejected', 'error': str(exc), 'host_loaded': False}
    except Exception as exc:
        result = {'ok': False, 'status': 'error', 'error': f'{type(exc).__name__}: {exc}', 'host_loaded': False}
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result.get('ok') else 2


if __name__ == '__main__':
    raise SystemExit(main())
