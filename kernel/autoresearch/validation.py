# GENERATED-BY: portable extraction / repository bootstrap, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-13 15:45 +08:00：显式纳入工作区三插件并存回归，当前 Node 必需清单 31 项。
# PREVIOUS-LAST-EDIT: 2026-12-12 r484：统一插件自检显式执行通知适配器 Python 测试。
# PREVIOUS-LAST-EDIT: 2026-12-12 显式纳入通知桥接线测试并使用当前 Python 解释器。
# PURPOSE: Portable project entrypoint or verification.
# ORIGIN: none
# CUMULATIVE-DELTA: 2026-12-13：Node 必需清单增至 31 项，新增 workspace-host/plugin.test.mjs。
#   此前清单增至 30 项，新增 work-round/root-separation.test.mjs；
#   缺件仍在任何子进程前拒绝，当前 work-round 显式行为测试为 7 条。下述 29/28 为历史数量。
#   r484：29 项 Node 必需清单之外，显式核对并执行 1 项 Python 通知测试文件；
#   sys.executable + 精确文件模式，缺失在任何子进程前拒绝，失败码透传，仅 --plugins 接线。
#   2026-12-12 新增显式通知桥测试，当时 Node 必需清单 29；
#   include_plugins 使用 sys.executable 覆盖 AR_TEST_PYTHON，防继承环境导致全跳过。
#   2026-12-11 跨语言 work-round adapter（core/runner/index/install/
#   interop/cordis-load）六条行为测试进入必需清单：第六批路由探针实测它们一条都不在
#   统一入口命令图里（_discovered_plugin_tests 只扫 plugins/*，_discovered_tool_tests
#   只扫 tools/*）。这里是**显式清单**而不是自动 glob —— 文件被删/改名会在任何子进程
#   前返回 2，不会静默失去覆盖；未来发现仍只限定 adapter/plugins/tools 目录，不扫
#   temp/祖先/个人路径。必需清单共 28 条（7 旧 adapter/tools + 6 work-round +
#   13 便携观察者入口/池/转交 + 2 question-handoff）。--plugins 在显式 adapter/tools
#   之外，路由便携观察者 entry-real-pool / entry-continuable / question-handoff 行为
#   测试与 question-handoff core + r88-wiring；必需测试缺件在任何子进程前返回 2，
#   插件仍有边界发现，按真实路径去重，stdout/stderr 继承不建 pipe，失败码原样透传。
#   2026-11-13 接入观察者、补足推进器与当前读取导航。 Independent kernel and target profile integration.
"""Run genuine isolated regression checks without subprocess output pipes."""
import os
from pathlib import Path
import shutil
import subprocess
import sys


# Explicit offline allowlist. Installer tests copy code into a temporary repo/profile.
OBSERVER_ADAPTER_TESTS = (
    'kernel/adapters/dsh-source/dsh-goal-observer/continuable-observer.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/continuable-pool.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/framework-input.test.mjs',
    'kernel/adapters/dsh-source/dsh-goal-observer/install-continuable.test.mjs',
    # 跨语言 work-round adapter：原六条行为测试 + 代码根分离专项。显式列出（不靠
    # glob），删了或改名就在任何子进程前返回 2，不会静默失去覆盖。
    'kernel/adapters/dsh-source/dsh-work-round/core.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/runner.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/index.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/install.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/interop.test.mjs',
    'kernel/adapters/dsh-source/dsh-work-round/cordis-load.test.mjs',
    # 当前七条：保留原六条，并显式纳入代码根/数据根分离与 legacy 参数兼容。
    'kernel/adapters/dsh-source/dsh-work-round/root-separation.test.mjs',
    'kernel/hosts/dsh/tools/framework-materials.test.mjs',
    'kernel/hosts/dsh/tools/stage-portable-observer.test.mjs',
    'kernel/hosts/dsh/tools/topic-binding.test.mjs',
)

# The portable observer keeps its behavior tests next to the plugin. These are the
# default-continuable / real-pool / question-handoff paths, not the old smoke scripts.
PORTABLE_OBSERVER_TESTS = (
    'kernel/hosts/dsh/plugins/goal-observer/continuation.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-continuable.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-handoff.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/entry-real-pool.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/expectations-regression.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/observe-only.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/observer-turn-queue.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-protocol.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-provider.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-provider.wrapper.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-handoff-scope.parity.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/question-notifier.test.mjs',
    'kernel/hosts/dsh/plugins/goal-observer/root-scope.test.mjs',
)

QUESTION_HANDOFF_TESTS = (
    'kernel/hosts/dsh/plugins/question-handoff/handoff-core.test.mjs',
    'kernel/hosts/dsh/plugins/question-handoff/r88-handoff-wiring.test.mjs',
)

WORKSPACE_HOST_TESTS = ('kernel/hosts/dsh/plugins/workspace-host/plugin.test.mjs',)
NOTIFICATION_TESTS = ('tools/notifications/notifier-bridge.test.mjs',)

REQUIRED_OFFLINE_TESTS = (OBSERVER_ADAPTER_TESTS + PORTABLE_OBSERVER_TESTS
                          + QUESTION_HANDOFF_TESTS + WORKSPACE_HOST_TESTS + NOTIFICATION_TESTS)


def _path_key(path):
    return os.path.normcase(str(Path(path).resolve()))


def _unique(paths):
    seen = set()
    result = []
    for path in paths:
        key = _path_key(path)
        if key not in seen:
            seen.add(key)
            result.append(path)
    return result


def _discovered_plugin_tests(root):
    """Bounded discovery: only the bundled plugin roots, never temp/reference trees."""
    found = []
    plugins = root / 'kernel/hosts/dsh/plugins'
    if not plugins.is_dir():
        return found
    for plugin in sorted(plugins.glob('*')):
        if not plugin.is_dir():
            continue
        candidates = (set(plugin.glob('selftest*.mjs')) | set(plugin.glob('selftest*.js'))
                      | set(plugin.glob('*.test.mjs')) | set(plugin.glob('*.test.js')))
        found.extend(sorted(candidates))
    return found


def _discovered_tool_tests(root):
    tools = root / 'kernel/hosts/dsh/tools'
    if not tools.is_dir():
        return []
    return sorted(tools.glob('*.test.mjs')) + sorted(tools.glob('*.test.js'))


def run_tests(root, include_plugins=False):
    root = Path(root).resolve()
    (root/'temp').mkdir(exist_ok=True)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', PYTHONUTF8='1')
    commands = [[sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover', '-s', 'kernel/autoresearch/runtime', '-p', 'test_*.py', '-q'],
                [sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py', '-q']]
    if include_plugins:
        node = shutil.which('node')
        if not node:
            print('缺少 Node.js，无法执行插件自检。', file=sys.stderr)
            return 2
        required = [root / relative for relative in REQUIRED_OFFLINE_TESTS]
        required.append(root / 'tools/notifications/test_feishu_observer_sender.py')
        missing = [str(test) for test in required if not test.is_file()]
        if missing:
            print('缺少必需离线行为测试：' + ', '.join(missing), file=sys.stderr)
            return 2
        commands.append([sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover',
                         '-s', 'tools/notifications', '-p', 'test_feishu_observer_sender.py', '-q'])
        adapter_tool_tests = _unique([root / relative for relative in OBSERVER_ADAPTER_TESTS]
                                     + _discovered_tool_tests(root))
        adapter_tool_keys = {_path_key(test) for test in adapter_tool_tests}
        plugin_tests = _unique([root / relative for relative in PORTABLE_OBSERVER_TESTS]
                               + [root / relative for relative in QUESTION_HANDOFF_TESTS]
                               + [root / relative for relative in WORKSPACE_HOST_TESTS]
                               + _discovered_plugin_tests(root))
        commands.append([node, '--test', *(str(test) for test in adapter_tool_tests)])
        for test in plugin_tests:
            if _path_key(test) in adapter_tool_keys:
                continue
            commands.append([node, str(test)])
        env['AR_TEST_PYTHON'] = sys.executable
        for relative in NOTIFICATION_TESTS:
            commands.append([node, '--test', str(root / relative)])
    for argv in commands:
        print('RUN:', ' '.join(argv), flush=True)
        # Windows: inherit stdout/stderr. Pipes are what raise EPERM in confined hosts.
        result = subprocess.run(argv, cwd=root, env=env, stdin=subprocess.DEVNULL,
                                stdout=None, stderr=None)
        if result.returncode:
            return result.returncode
    return 0
