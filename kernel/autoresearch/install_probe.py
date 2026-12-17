# GENERATED-BY: Kaggle 自助安装隔离探针入口, 2026-12-16 +08:00
# LAST-EDIT: 2026-12-16 +08:00；_shim_targets 识别被实际引用的 set "DSH_CLI=…js" 赋值（含空格路径），仍不执行 shim
# PURPOSE: 解析实体 DSH SDK 根，以专属临时输出调用既有 tools/probe_kaggle_host.mjs 并核验隔离回执；不加载真实桌面、不写真实 profile、不调用模型。
# ORIGIN: docs/KAGGLE_HOST.md、tools/probe_kaggle_host.mjs、tools/kaggle_host.py、kernel/hosts/dsh/plugins/kaggle-context/kaggle-context.test.mjs 中已有 SDK 根环境字段。
# CUMULATIVE-DELTA: 2026-12-16 精简重复实现，保留显式/环境/已安装 dsh 解析优先级、app.asar 与构建产物拒绝、专属临时输出、SDK/回执关键检查及既有错误码/测试接口；_shim_targets 仅解析 shim 内实际引用的 set "NAME=绝对…js" 与既有直接引号入口，拒绝未解析/相对/未引用赋值。
from __future__ import annotations

import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PROBE_SCRIPT = REPO / 'tools' / 'probe_kaggle_host.mjs'
PROBE_SCHEMA = 'kaggle-host-probe/v1'
PROBE_TIMEOUT_SECONDS = 900
TEMP_PREFIX = 'kaggle-install-probe-'
SDK_ENV_FIELDS = ('AUTORESEARCH_DSH_ROOT', 'KAGGLE_DSH_SDK_ROOT', 'DSH_SDK_ROOT')
CORE_SDK_FILES = ('packages/compaction/compaction-basic/package.json', 'packages/compaction/compaction-basic/lib/index.js')
PROBE_SDK_FILES = (
    'package.json', 'vendor/loader/lib/index.js', 'vendor/cordis/lib/index.js', 'packages/boot/app-boot/lib/index.js',
    'packages/core/tools/lib/index.js', 'packages/core/agent/lib/index.js', 'packages/core/scope/lib/index.js', 'packages/core/agent-loop/lib/index.js',
    'packages/sandbox/sandbox-policy/lib/index.js', 'packages/util/atomic-write/lib/index.js', 'packages/test-support/agent-loop-testkit/lib/index.js',
    'packages/session/session-persistence-jsonl/lib/index.js', 'packages/llm/token-meter/lib/index.js', 'packages/llm/llm/lib/index.js',
    'packages/session-query/session-query/lib/index.js', 'packages/subagent/subagent/lib/index.js', 'packages/subagent/subagent-spawn-in-process/lib/index.js',
)
REQUIRED_PROBE_CHECKS = (
    'tool schema request_plan_audit', 'host installationObservation has eight tools',
    'all probe writable paths are under run_dir', 'plugin controls enabled in host', 'workspace_plugins disables plan-author at runtime for current session',
    'workspace_plugins undo restores plan-author gate', 'another process remounts real host with plugin controls',
    'another process sees no enabled workspace-host after restart', 'real model never called')
_MISSING_SDK_PATTERNS = ('Cannot find module', 'Cannot find package', 'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND', 'agent-loop-testkit')

class RuntimeResolutionError(ValueError):
    def __init__(self, code, message):
        super().__init__(message); self.code = code

class ProbeError(ValueError):
    def __init__(self, code, message, *, result=None, checks=None):
        super().__init__(message); self.code = code
        self.result = self.result_path = result; self.checks = checks

def _has_asar_part(path):
    return any(part.lower().endswith(('.asar', '.asar.unpacked')) for part in Path(path).parts)
def _nonempty_file(path):
    try: return path.is_file() and path.stat().st_size > 0
    except OSError: return False
def _resolve_loose(value):
    if value is None: return None
    try: return Path(value).resolve(strict=False)
    except (TypeError, ValueError, OSError, RuntimeError): return None
def _canon(value): return None if (path := _resolve_loose(value)) is None else os.path.normcase(str(path))
def _same_path(left, right): return (key := _canon(left)) is not None and key == _canon(right)
def _within(child, root):
    child_path, root_path = _resolve_loose(child), _resolve_loose(root)
    if child_path is None or root_path is None: return False
    try: return os.path.commonpath([os.path.normcase(str(child_path)), os.path.normcase(str(root_path))]) == os.path.normcase(str(root_path))
    except ValueError: return False

def _core_missing(root): return [relative for relative in CORE_SDK_FILES if not _nonempty_file(root / relative)]
def _is_core_sdk(root):
    try: return root.is_dir() and not _has_asar_part(root) and not _core_missing(root)
    except OSError: return False
def _validate_sdk(path, *, source):
    if _has_asar_part(path): raise RuntimeResolutionError('runtime_invalid', f'{source} 指向 app.asar 归档或归档内部路径，不是可用的实体 DSH SDK 目录：{path}')
    try: resolved = Path(path).resolve(strict=True)
    except (OSError, RuntimeError) as exc: raise RuntimeResolutionError('runtime_invalid', f'{source} 无法解析为真实 DSH SDK 目录：{path}（{exc}）') from exc
    if not resolved.is_dir() or _has_asar_part(resolved): raise RuntimeResolutionError('runtime_invalid', f'{source} 不是可用的实体 DSH SDK 目录：{resolved}')
    missing = _core_missing(resolved)
    if missing: raise RuntimeResolutionError('runtime_invalid', f'{source} 不是可用的 DSH SDK 根（缺少实际构建产物）：{missing}；{resolved}')
    return resolved
def _explicit_candidate(value, *, source):
    if isinstance(value, os.PathLike): value = os.fspath(value)
    if not isinstance(value, str) or not value.strip(): raise RuntimeResolutionError('runtime_invalid', f'{source} 必须是非空路径字符串')
    if any(ord(ch) < 32 for ch in value): raise RuntimeResolutionError('runtime_invalid', f'{source} 不能包含控制字符')
    candidate = Path(value)
    if not candidate.is_absolute(): raise RuntimeResolutionError('runtime_invalid', f'{source} 必须是绝对路径（不按当前工作目录猜测）：{value}')
    return _validate_sdk(candidate, source=source)

_SHIM_SET = re.compile(r'(?im)^\s*set\s+"([A-Za-z_][A-Za-z0-9_]*)=([^"\r\n]+)"\s*$')
_SHIM_JS = re.compile(r'"([^"\r\n]+?\.(?:js|mjs|cjs))"', re.IGNORECASE)
def _shim_targets(shim):
    try: text = Path(shim).read_bytes()[:131072].decode('utf-8', errors='ignore')
    except OSError: return []
    base = str(Path(shim).parent) + os.sep
    for pattern in (r'%~dp0[\\/]', r'%~dp0', r'%dp0%[\\/]', r'%dp0%'):
        text = re.sub(pattern, lambda _match, value=base: value, text, flags=re.IGNORECASE)
    targets, seen = [], set()
    def add(token):
        token = token.strip()
        if not token or '%' in token: return
        target = Path(token)
        if not target.is_absolute(): target = Path(shim).parent / target
        try: target = target.resolve(strict=True)
        except (OSError, RuntimeError): return
        if not target.is_file(): return
        key = _canon(target)
        if key not in seen:
            seen.add(key); targets.append(target)
    for match in _SHIM_SET.finditer(text):
        name, value = match.group(1), match.group(2).strip()
        if not value or '%' in value or Path(value).suffix.lower() not in ('.js', '.mjs', '.cjs'): continue
        if not Path(value).is_absolute(): continue
        if re.search(r'"%' + re.escape(name) + r'%"', text, flags=re.IGNORECASE): add(value)
    for token in _SHIM_JS.findall(text): add(token)
    return targets
def _find_sdk_ancestor(start):
    try: current = Path(start).resolve(strict=True)
    except (OSError, RuntimeError): return None
    current = current.parent if current.is_file() else current
    while not _is_core_sdk(current) and current.parent != current: current = current.parent
    return current if _is_core_sdk(current) else None
def _infer_from_dsh():
    found = shutil.which('dsh')
    if not found: return None
    try: executable = Path(found).resolve(strict=True)
    except (OSError, RuntimeError): return None
    candidates = [executable]
    if executable.suffix.lower() in ('.cmd', '.bat'): candidates.extend(_shim_targets(executable))
    roots = {}
    for candidate in candidates:
        root = _find_sdk_ancestor(candidate)
        if root is not None: roots.setdefault(_canon(root), root)
    if len(roots) > 1:
        raise RuntimeResolutionError('runtime_ambiguous', '已安装的 dsh 推断出多个实体 SDK 根，拒绝任选其一：' + '、'.join(map(str, roots.values())))
    return next(iter(roots.values()), None)
def resolve_runtime(runtime_root=None) -> Path:
    """解析单个真实 DSH SDK：显式参数 > 明确环境字段 > 已安装 dsh 所在实体根；只读检查，不执行候选。"""
    if runtime_root is not None: return _explicit_candidate(runtime_root, source='--runtime-root')
    resolved = []
    for name in SDK_ENV_FIELDS:
        value = os.environ.get(name)
        if value is not None and value.strip(): resolved.append((name, _explicit_candidate(value, source=name)))
    if resolved:
        unique = {}
        for name, path in resolved: unique.setdefault(_canon(path), (name, path))
        if len(unique) > 1:
            details = '、'.join(f'{name}={path}' for name, path in resolved)
            raise RuntimeResolutionError('runtime_ambiguous', f'多个 DSH SDK 环境字段指向不同实体目录，拒绝任选其一：{details}')
        return next(iter(unique.values()))[1]
    inferred = _infer_from_dsh()
    if inferred is not None: return _validate_sdk(inferred, source='已安装 dsh 可执行文件所在根')
    raise RuntimeResolutionError('runtime_missing', '找不到可用的实体 DSH SDK 目录：请显式传 --runtime-root 或设置 AUTORESEARCH_DSH_ROOT'
                                 '（也支持 KAGGLE_DSH_SDK_ROOT / DSH_SDK_ROOT）；app.asar 与无构建产物的目录不可用；未加载任何宿主。')

def _temp_base():
    base = Path(tempfile.gettempdir())
    try: base = base.resolve(strict=True)
    except (OSError, RuntimeError) as exc: raise ProbeError('probe_temp_unavailable', f'无法解析系统临时目录：{base}（{exc}）') from exc
    if not base.is_dir(): raise ProbeError('probe_temp_unavailable', f'系统临时目录不是目录：{base}')
    return base
def _protected_roots(runtime):
    roots = [REPO, runtime, Path.home() / '.dsh']
    for key in ('DSH_HOME', 'DSH_PROFILE_DIR', *SDK_ENV_FIELDS):
        value = os.environ.get(key)
        if value and value.strip() and not any(ord(ch) < 32 for ch in value): roots.append(_resolve_loose(value))
    return [root for root in roots if root is not None]
def _check_output_location(path, runtime):
    for root in _protected_roots(runtime):
        if _within(path, root): raise ProbeError('probe_protected_location', f'拒绝把隔离探针输出写到受保护位置：{path}（命中 {root}）')
    try: parts = [part.lower() for part in Path(path).parts]
    except (TypeError, ValueError) as exc: raise ProbeError('probe_protected_location', f'临时输出路径无效：{path}（{exc}）') from exc
    if any(part == '.dsh' or part.startswith('profiles') for part in parts): raise ProbeError('probe_protected_location', f'拒绝把隔离探针输出写到 .dsh 或 profiles 路径：{path}')
def _new_temp_output(runtime):
    base = _temp_base(); _check_output_location(base, runtime)
    try: out_root = Path(tempfile.mkdtemp(prefix=TEMP_PREFIX, dir=str(base))).resolve(strict=True)
    except OSError as exc: raise ProbeError('probe_temp_unavailable', f'无法创建专属临时输出目录：{base}（{exc}）') from exc
    try: _check_output_location(out_root, runtime)
    except BaseException: shutil.rmtree(out_root, ignore_errors=True); raise
    return out_root

def _probe_env():
    env = dict(os.environ)
    for key in ('NODE_OPTIONS', 'NODE_PATH', 'PYTHONPATH', 'PYTHONSTARTUP'): env.pop(key, None)
    env.update(PYTHONDONTWRITEBYTECODE='1', DSH_TELEMETRY_DISABLED='1')
    return env
def _text(value):
    return '' if value is None else value.decode('utf-8', errors='replace') if isinstance(value, bytes) else str(value)
def _parse_json_object(text):
    text = text.strip()
    if not text: return None
    try: value = json.loads(text)
    except ValueError:
        start, end = text.find('{'), text.rfind('}')
        if start < 0 or end <= start: return None
        try: value = json.loads(text[start:end + 1])
        except ValueError: return None
    return value if isinstance(value, dict) else None
def _locate_result(stdout_data, out_root):
    if isinstance(stdout_data, dict) and 'result' in stdout_data:
        raw = stdout_data.get('result')
        if not isinstance(raw, str) or not raw.strip(): raise ProbeError('probe_result_invalid', '隔离探针 stdout 的 result 字段不是有效路径')
        candidate = Path(raw)
        if not candidate.is_absolute(): candidate = REPO / candidate
        resolved = _resolve_loose(candidate)
        if resolved is None or not _within(resolved, out_root): raise ProbeError('probe_result_invalid', f'隔离探针回报的 result 路径不在本次专属临时输出内：{raw}')
        if resolved.is_file(): return resolved
        raise ProbeError('probe_result_missing', f'隔离探针回报的 result 文件不存在：{resolved}；真实宿主未加载、未验证模型行为。', result=str(resolved))
    try: matches = [path.resolve(strict=False) for path in out_root.glob('probe-*/result.json') if path.is_file() and _within(path, out_root)]
    except OSError: matches = []
    if len(matches) == 1: return matches[0].resolve(strict=False)
    if not matches: raise ProbeError('probe_result_missing', f'专属临时输出内没有结构化 result.json：{out_root}；真实宿主未加载、未验证模型行为。')
    raise ProbeError('probe_result_invalid', f'专属临时输出内出现多个 result.json，无法确认本次回执：{out_root}')
def _read_result(path):
    try: data = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError, UnicodeError) as exc: raise ProbeError('probe_result_invalid', f'结构化 result.json 无法读取或不是合法 JSON：{path}（{exc}）', result=str(path)) from exc
    if not isinstance(data, dict): raise ProbeError('probe_result_invalid', f'结构化 result.json 不是 JSON 对象：{path}', result=str(path))
    return data

def _probe_failure(exit_code, diagnostic, *, result=None, checks=None, details=()):
    code = 'probe_test_sdk_missing' if any(p in diagnostic for p in _MISSING_SDK_PATTERNS) else 'probe_failed'
    note = '隔离探针缺少测试 SDK 依赖或无法加载 SDK 模块；本地工作区仍可用，' if code == 'probe_test_sdk_missing' else '隔离探针失败；'
    message = f'{note}exit={exit_code}；真实宿主未加载，未验证模型行为。' + (' ' + '；'.join(details) if details else '')
    if result: message += f' result={result}'
    return ProbeError(code, message, result=result, checks=checks)

def _validate_probe_result(result, result_path, out_root, runtime):
    bad = []
    def expect(ok, message): return ok or bad.append(message)
    schema = result.get('schema')
    expect(schema is None or schema == PROBE_SCHEMA, f'schema 不是 {PROBE_SCHEMA}：{schema!r}')
    expect(result.get('status') == 'pass', f'status 不是 pass：{result.get("status")!r}')
    expect('errors' not in result or (isinstance(result['errors'], list) and not result['errors']), f'errors 非空或结构无效：{result.get("errors")!r}')
    checks = result.get('checks'); total = len(checks) if isinstance(checks, list) and checks else None
    expect(total is not None, 'checks 必须是非空列表')
    if total is not None:
        valid = [item for item in checks if isinstance(item, dict) and isinstance(item.get('name'), str)]; expect(len(valid) == len(checks), 'checks 结构无效')
        failed = [item['name'] for item in valid if item.get('ok') is not True]; expect(not failed, '存在未通过检查：' + '、'.join(failed[:12]))
        missing = [name for name in REQUIRED_PROBE_CHECKS if name not in {item['name'] for item in valid}]; expect(not missing, '缺少关键真实开关/撤销/重启检查：' + '、'.join(missing))
    scope = result.get('scope')
    expect(isinstance(scope, dict), 'scope 缺失或不是对象')
    if isinstance(scope, dict):
        for key, expected, label in (('repo_root', REPO, '不是当前框架仓库'), ('runtime_root', runtime, '不是本次 SDK 根'), ('out_root', out_root, '不是本次专属临时输出')):
            expect(_same_path(scope.get(key), expected), f'scope.{key} {label}：{scope.get(key)!r}')
        raw_run = scope.get('run_dir'); run_dir = _resolve_loose(raw_run) if isinstance(raw_run, str) and raw_run.strip() else None
        expect(run_dir is not None, 'scope.run_dir 缺失')
        if run_dir is not None:
            expect(_same_path(run_dir, result_path.parent), 'scope.run_dir 与 result.json 所在目录不一致')
            expect(_within(run_dir, out_root), 'scope.run_dir 不在本次专属临时输出内')
            for key in ('workspace', 'dsh_home', 'dsh_profile_dir', 'sdk_profile_dir', 'fragment_out', 'fragment_generated', 'plugin_defaults_path'):
                expect(scope.get(key) is None or (isinstance(scope.get(key), str) and _within(scope.get(key), run_dir)), f'scope.{key} 不在隔离 run_dir 内')
        for key in ('external_actions', 'real_model_used', 'real_profile_used'):
            expect(scope.get(key) is False, f'隔离标记 scope.{key} 必须为 false')
        expect('plugin_controls' not in scope or scope['plugin_controls'] is True, 'scope.plugin_controls 必须为 true')
        expect('mode' not in scope or scope['mode'] == 'kaggle-host-generated', f'scope.mode 不是 kaggle-host-generated：{scope.get("mode")!r}')
    expect('adapter_calls' not in result or result['adapter_calls'] == 0, f'adapter_calls 必须为 0：{result.get("adapter_calls")!r}')
    expect('host_loaded' not in result or result['host_loaded'] in (None, False, 'unverified'), '回执的 host_loaded 必须为 false 或 unverified')
    kaggle = result.get('kaggle_host'); expect(kaggle is None or isinstance(kaggle, dict), 'kaggle_host 结构无效')
    if isinstance(kaggle, dict):
        expect('status' not in kaggle or kaggle['status'] == 'fragment-ready-not-loaded', f'kaggle_host.status 不是未加载片段状态：{kaggle.get("status")!r}')
        expect('host_loaded' not in kaggle or kaggle['host_loaded'] in (False, 'unverified'), 'kaggle_host.host_loaded 必须为 false')
    controls = result.get('plugin_controls'); expect(controls is None or (isinstance(controls, dict) and controls.get('enabled') is True), 'plugin_controls.enabled 必须为 true')
    unload = result.get('unload'); expect(unload is None or isinstance(unload, dict), 'unload 结构无效')
    if isinstance(unload, dict):
        for key, message in (('entry_disposed', 'unload.entry_disposed 必须为 true'), ('plugin_control_definition_absent_after_entry_dispose', '卸载后 workspace_plugins 必须不存在'), ('service_absent_after_entry_dispose', 'unload.service_absent_after_entry_dispose 必须为 true')):
            expect(key not in unload or unload[key] is True, message)
        expect('workspace_tools_after_entry_dispose' not in unload or unload['workspace_tools_after_entry_dispose'] == [], 'unload.workspace_tools_after_entry_dispose 必须为空')
    tools = result.get('tools'); tool_hash = tools.get('schema_sha256') if isinstance(tools, dict) else None
    for key in ('controls_restart_process', 'restart_process'):
        process = result.get(key)
        if process is None: continue
        expect(isinstance(process, dict), f'{key} 结构无效')
        if not isinstance(process, dict): continue
        expect('exit_status' not in process or process['exit_status'] == 0, f'{key}.exit_status 必须为 0')
        expect(not (isinstance(process.get('parent_pid'), int) and process.get('parent_pid') == process.get('child_pid')), f'{key} 子进程 pid 必须不同于父进程')
        report = process.get('report'); expect(report is None or isinstance(report, dict), f'{key}.report 结构无效')
        if isinstance(report, dict):
            flags = ('sdk_booted', 'loader_active', 'host_present', 'host_active') if key == 'controls_restart_process' else ('workspace_host_absent',)
            for flag in flags: expect(flag not in report or report[flag] is True, f'{key}.report.{flag} 必须为 true')
            expect(key != 'controls_restart_process' or tool_hash is None or 'schema_sha256' not in report or report['schema_sha256'] == tool_hash, '重启回执的研究工具 schema 摘要与本次不一致')
    if bad: raise ProbeError('probe_result_invalid', '隔离探针回执校验失败：' + '；'.join(bad), result=str(result_path), checks=total)
    return total or 0

def run_probe(runtime_root: Path) -> dict:
    """在专属临时输出中运行既有真实 Loader 隔离探针并核验结构化回执；失败不宣称真实宿主已加载。"""
    runtime = resolve_runtime(runtime_root) if runtime_root is not None else resolve_runtime()
    if not _nonempty_file(PROBE_SCRIPT): raise ProbeError('probe_script_missing', f'缺少既有隔离探针脚本：{PROBE_SCRIPT}；真实宿主未加载、未验证模型行为。')
    missing = [relative for relative in PROBE_SDK_FILES if not _nonempty_file(runtime / relative)]
    if missing: raise ProbeError('probe_test_sdk_missing', '隔离探针缺少测试 SDK 依赖或构建产物：' + '、'.join(missing[:12]) + f'（共 {len(missing)} 项）；SDK 根：{runtime}。本地工作区仍可用；真实宿主未加载，未验证模型行为。')
    node = shutil.which('node')
    if not node: raise ProbeError('probe_node_missing', '运行隔离探针需要 Node.js（PATH 上找不到 node）；本地工作区仍可用；真实宿主未加载，未验证模型行为。')
    python = sys.executable
    if not python or not _nonempty_file(Path(python)): raise ProbeError('probe_python_missing', f'sys.executable 不可用：{python!r}；未运行隔离探针，真实宿主未加载、未验证模型行为。')
    out_root = _new_temp_output(runtime)
    argv = [str(node), str(PROBE_SCRIPT), '--plugin-controls', '--python', python, '--runtime-root', str(runtime), '--out', str(out_root)]
    try:
        completed = subprocess.run(argv, cwd=str(REPO), env=_probe_env(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=PROBE_TIMEOUT_SECONDS, shell=False)
    except subprocess.TimeoutExpired as exc:
        detail = _text(exc.stderr or exc.stdout).strip()[-1000:]
        raise ProbeError('probe_timeout', f'隔离探针超时（{PROBE_TIMEOUT_SECONDS} 秒）；真实宿主未加载、未验证模型行为。' + (f' 输出尾部：{detail}' if detail else '')) from exc
    except OSError as exc: raise ProbeError('probe_failed', f'无法启动隔离探针（{exc}）；真实宿主未加载、未验证模型行为。') from exc
    stdout_text, stderr_text = _text(completed.stdout), _text(completed.stderr); exit_code = getattr(completed, 'returncode', None)
    try:
        result_path = _locate_result(_parse_json_object(stdout_text), out_root); result_data = _read_result(result_path)
    except ProbeError as exc:
        if exit_code == 0: raise
        detail = (stderr_text or stdout_text).strip()[-1500:]
        raise _probe_failure(exit_code, stderr_text + '\n' + stdout_text, result=getattr(exc, 'result', None),
                             details=(f'输出尾部：{detail}',) if detail else ()) from exc
    if exit_code != 0:
        checks = result_data.get('checks') if isinstance(result_data, dict) else None; raw_errors = result_data.get('errors') if isinstance(result_data, dict) else None
        failed = [str(item.get('name')) for item in checks if isinstance(item, dict) and item.get('ok') is not True] if isinstance(checks, list) else []; errors = [str(item) for item in raw_errors] if isinstance(raw_errors, list) else []
        details = []
        if failed: details.append('未通过检查：' + '、'.join(failed[:12]))
        if errors: details.append('errors：' + '；'.join(errors)[:1000])
        tail = (stderr_text or stdout_text).strip()[-1000:]
        if tail: details.append('输出尾部：' + tail)
        raise _probe_failure(exit_code, '\n'.join([*errors, *failed, stderr_text, stdout_text]), result=str(result_path),
                             checks=len(checks) if isinstance(checks, list) else None, details=details)
    total = _validate_probe_result(result_data, result_path, out_root, runtime)
    return {'ok': True, 'status': 'isolated-probe-passed', 'result': str(result_path), 'result_path': str(result_path), 'run_dir': str(Path(result_data['scope']['run_dir']).resolve()),
            'out_root': str(out_root), 'runtime_root': str(runtime), 'checks': total, 'checks_passed': total, 'checks_total': total, 'schema': PROBE_SCHEMA,
            'isolation': {'external_actions': False, 'real_model_used': False, 'real_profile_used': False, 'plugin_controls': True, 'host_loaded': 'unverified', 'model_behavior_verified': False},
            'host_loaded': 'unverified', 'model_behavior_verified': False}
