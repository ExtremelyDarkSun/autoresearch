# GENERATED-BY: portable extraction / repository bootstrap, 2026-11-09 +08:00
# LAST-EDIT: 2026-12-10 接入观察者、显式接线工具与临时安装回归。
# PURPOSE: Portable project entrypoint or verification.
# ORIGIN: none
# CUMULATIVE-DELTA: 2026-12-10 --plugins 执行显式列出的新版观察者离线测试，含隔离的安装器夹具，缺件拒绝、失败透传。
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
    'kernel/hosts/dsh/tools/framework-materials.test.mjs',
    'kernel/hosts/dsh/tools/stage-portable-observer.test.mjs',
    'kernel/hosts/dsh/tools/topic-binding.test.mjs',
)


def run_tests(root, include_plugins=False):
    root = Path(root)
    (root/'temp').mkdir(exist_ok=True)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', PYTHONUTF8='1')
    commands = [[sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover', '-s', 'kernel/autoresearch/runtime', '-p', 'test_*.py', '-q'],
                [sys.executable, '-X', 'utf8', '-B', '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py', '-q']]
    if include_plugins:
        node = shutil.which('node')
        if not node:
            print('缺少 Node.js，无法执行插件自检。', file=sys.stderr)
            return 2
        adapter_tests = [root / relative for relative in OBSERVER_ADAPTER_TESTS]
        missing = [str(test) for test in adapter_tests if not test.is_file()]
        if missing:
            print('缺少观察者离线测试：' + ', '.join(missing), file=sys.stderr)
            return 2
        commands.append([node, '--test', *(str(test) for test in adapter_tests)])
        for plugin in sorted((root/'kernel/hosts/dsh/plugins').glob('*')):
            candidates = (set(plugin.glob('selftest*.mjs')) | set(plugin.glob('selftest*.js'))
                          | set(plugin.glob('*.test.mjs')) | set(plugin.glob('*.test.js')))
            for test in sorted(candidates):
                commands.append([node, str(test)])
    for argv in commands:
        print('RUN:', ' '.join(argv), flush=True)
        result = subprocess.run(argv, cwd=root, env=env, stdin=subprocess.DEVNULL)
        if result.returncode:
            return result.returncode
    return 0
