# GENERATED-BY: r289 SDK 复现入口
# LAST-EDIT: 2026-12-11（首次提交）：参数化 SDK 根/插件根/node；独占输出目录；A/B 两 case；缺依赖只预检不建 ctx。
# PURPOSE: 在本地已构建的 DSH SDK 上复现观察者插件的真实 Agent/Session/子会话生命周期（固定 provider，不联网、不装依赖）。
# ORIGIN: r278 的 run_stage.py profile/stage-a.mjs stage-b.mjs；只读 import DSH 已构建包，不改 DSH/main/candidate。
# CUMULATIVE-DELTA: 首版。可选工具，不在默认 selftest 必需项；缺 SDK 构建件时非零退出并写明未验，不下载不安装。
"""可选的 SDK 复现入口：A=真实 SDK 池三轮/挂起恢复/停止确认/错模式拒绝；B=真实 goal 轮三轮同 child。

用法（示例）::

    python -X utf8 -B tools/sdk_repro/run_repro.py ^
        --sdk-root "D:\\path\\to\\dsh-checkout" ^
        --node "C:\\Program Files\\nodejs\\node.exe" ^
        --case all

要点：
- `--sdk-root` 必须是**已构建**的 DSH checkout（各包有 `lib/index.js`）。缺构建件就非零退出，不下载、不安装。
- `--plugin-root` 缺省按本文件位置定位（`kernel/hosts/dsh/plugins/goal-observer`），不按 cwd 猜。
- 每次运行在 `--out-root` 下独占创建带时间戳与随机后缀的目录；结果/日志/身份/版本 SHA 都写在本轮目录，不覆盖。
- HOME/DSH_* / TEMP 等全部指向本轮目录；SDK 包只以只读 junction 进本轮的临时 profile，用于解析，不共享写。
- 唯一替身是进程内脚本化模型回复；**不证明**真实模型策略、真实 Host 加载或外部服务。不联网、不下载、不装依赖。
- 本工具不是默认 selftest 必需项；普通项目不装 DSH 也能跑。
"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import json
import os
import pathlib
import secrets
import shutil
import subprocess
import sys
import time

REPO = pathlib.Path(__file__).resolve().parents[2]
DEFAULT_PLUGIN = REPO / "kernel" / "hosts" / "dsh" / "plugins" / "goal-observer"
CASES = pathlib.Path(__file__).resolve().parent / "cases.mjs"

# 直接 import 的 SDK 模块（cases.mjs 用绝对路径加载，profile 的 junction 主要供插件 createRequire 解析）。
REQUIRED_MODULES = [
    "@deepseek-ai/cordis",
    "@deepseek-ai/dsh-agent-loop-testkit",
    "@deepseek-ai/dsh-agent-loop",
    "@deepseek-ai/dsh-goal",
    "@deepseek-ai/dsh-goal-round-driver",
    "@deepseek-ai/dsh-subagent",
    "@deepseek-ai/dsh-subagent-spawn-in-process",
    "@deepseek-ai/dsh-sandbox-policy",
    "@deepseek-ai/dsh-session-persistence-jsonl",
    "@deepseek-ai/dsh-session-query",
    "@deepseek-ai/dsh-session",
    "@deepseek-ai/dsh-llm",
]
# 插件 createRequire 需要的模块（continuable.mjs 的四接口与 sandbox 模块）。
PROFILE_MODULES = [
    "@deepseek-ai/dsh-subagent",
    "@deepseek-ai/dsh-agent",
    "@deepseek-ai/dsh-sandbox-policy",
    "@deepseek-ai/dsh-scope",
    "@deepseek-ai/cordis",
]

ENV_OVERRIDES = [
    "HOME", "USERPROFILE", "DSH_HOME", "DSH_AGENTS_HOME", "DSH_PROFILE",
    "DSH_PROFILE_DIR", "DSH_TELEMETRY_DIR", "TEMP", "TMP",
]


def find_module_dir(sdk_root: pathlib.Path, name: str) -> pathlib.Path | None:
    """在 SDK checkout 的 packages/<group>/<pkg>/package.json 里按 name 定位。"""
    packages = sdk_root / "packages"
    if not packages.is_dir():
        return None
    for group in sorted(packages.iterdir()):
        if not group.is_dir():
            continue
        for pkg in sorted(group.iterdir()):
            manifest = pkg / "package.json"
            if not manifest.is_file():
                continue
            try:
                if json.loads(manifest.read_text(encoding="utf-8")).get("name") == name:
                    return pkg
            except (OSError, ValueError):
                continue
    return None


def precheck(sdk_root: pathlib.Path) -> tuple[dict[str, pathlib.Path], list[str]]:
    """返回 (name -> dir, problems)。problems 非空时调用方必须非零退出，不建 ctx/child。"""
    found: dict[str, pathlib.Path] = {}
    problems: list[str] = []
    for name in REQUIRED_MODULES:
        directory = find_module_dir(sdk_root, name)
        if directory is None:
            problems.append(f"缺少模块：{name}")
            continue
        entry = directory / "lib" / "index.js"
        if not entry.is_file():
            problems.append(f"模块未构建（缺 lib/index.js）：{name} -> {entry}")
            continue
        found[name] = directory
    # cordis 可能在 vendor/ 下（不在 packages/），按实际来源补。
    if "@deepseek-ai/cordis" not in found:
        vendor = sdk_root / "vendor" / "cordis"
        if (vendor / "lib" / "index.js").is_file():
            found["@deepseek-ai/cordis"] = vendor
            problems = [p for p in problems if not p.startswith("缺少模块：@deepseek-ai/cordis")]
    for extra in ["@deepseek-ai/dsh-agent", "@deepseek-ai/dsh-scope"]:
        directory = find_module_dir(sdk_root, extra)
        if directory is not None and (directory / "lib" / "index.js").is_file():
            found[extra] = directory
    return found, problems


def sha256(path: pathlib.Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def make_junction(dest: pathlib.Path, target: pathlib.Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        return
    subprocess.run(["cmd", "/c", "mklink", "/J", str(dest), str(target)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def build_profile(run_dir: pathlib.Path, found: dict[str, pathlib.Path]) -> pathlib.Path:
    profile = run_dir / "profile"
    (profile / "node_modules" / "@deepseek-ai").mkdir(parents=True, exist_ok=True)
    (profile / "package.json").write_text(
        json.dumps({"name": "r289-sdk-repro-profile", "private": True, "type": "module"}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    for name in PROFILE_MODULES:
        target = found.get(name)
        if target is not None:
            make_junction(profile / "node_modules" / "@deepseek-ai" / name.split("/", 1)[1], target)
    return profile


def write_versions(run_dir: pathlib.Path, found: dict[str, pathlib.Path], plugin_root: pathlib.Path) -> dict:
    modules = []
    for name, directory in sorted(found.items()):
        entry = {"name": name, "root": str(directory)}
        manifest = directory / "package.json"
        if manifest.is_file():
            entry["version"] = json.loads(manifest.read_text(encoding="utf-8")).get("version", "")
        lib = directory / "lib" / "index.js"
        entry["lib_index_sha256"] = sha256(lib) if lib.is_file() else ""
        modules.append(entry)
    plugin = {}
    for name in ["index.mjs", "observer-core.mjs", "continuable.mjs", "observer-continuation.mjs", "package.json"]:
        path = plugin_root / name
        plugin[name] = sha256(path) if path.is_file() else ""
    out = {"when_local": _dt.datetime.now().isoformat(timespec="seconds"), "node": None, "modules": modules, "plugin": plugin}
    (run_dir / "versions.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return out


def kill_tree(pid: int) -> None:
    subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def run_case(case: str, run_dir: pathlib.Path, sdk_root: pathlib.Path, plugin_root: pathlib.Path,
             node: str, env: dict[str, str], timeout: int) -> dict:
    case_dir = run_dir / f"case-{case}"
    case_dir.mkdir(parents=True, exist_ok=False)
    stdout_path = case_dir / "stdout.log"
    stderr_path = case_dir / "stderr.log"
    argv = [node, str(CASES), "--case", case, "--sdk-root", str(sdk_root), "--plugin-root", str(plugin_root), "--out-dir", str(case_dir)]
    started = time.time()
    with open(stdout_path, "wb") as out, open(stderr_path, "wb") as err:
        proc = subprocess.Popen(argv, cwd=run_dir, env=env, stdout=out, stderr=err)
        pid = proc.pid
        timed_out = False
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            kill_tree(pid)
            proc.wait()
    elapsed = round(time.time() - started, 3)
    meta = {"case": case, "argv": argv, "pid": pid, "rc": proc.returncode, "elapsed_s": elapsed,
            "timed_out": timed_out, "stdout": str(stdout_path), "stderr": str(stderr_path)}
    result_path = case_dir / "result.json"
    if result_path.is_file():
        meta["result"] = json.loads(result_path.read_text(encoding="utf-8"))
    (case_dir / "run.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return meta


def main() -> int:
    parser = argparse.ArgumentParser(description="可选：在本地已构建 DSH SDK 上复现观察者真实子会话生命周期（固定 provider）。")
    parser.add_argument("--sdk-root", required=True, help="已构建的 DSH checkout 根（各包有 lib/index.js）")
    parser.add_argument("--node", default="", help="node 解释器绝对路径；缺省用 PATH 上的 node")
    parser.add_argument("--plugin-root", default="", help="portable 插件根；缺省按本文件位置定位，不按 cwd 猜")
    parser.add_argument("--out-root", default="", help="运行目录的父目录；缺省用系统临时目录")
    parser.add_argument("--case", choices=["a", "b", "all"], default="all")
    parser.add_argument("--timeout", type=int, default=180, help="每个 case 的秒数上限（默认 180）")
    args = parser.parse_args()

    sdk_root = pathlib.Path(args.sdk_root).resolve()
    plugin_root = pathlib.Path(args.plugin_root).resolve() if args.plugin_root else DEFAULT_PLUGIN
    node = args.node or shutil.which("node") or ""
    if not node or not pathlib.Path(node).is_file():
        print("NODE_MISSING：找不到 node 解释器（请用 --node 指定绝对路径）", file=sys.stderr)
        return 2
    if not (plugin_root / "index.mjs").is_file():
        print(f"PLUGIN_MISSING：插件根下没有 index.mjs：{plugin_root}", file=sys.stderr)
        return 2
    if not sdk_root.is_dir():
        print(f"SDK_PREFLIGHT_FAILED：--sdk-root 不是目录：{sdk_root}", file=sys.stderr)
        return 2
    found, problems = precheck(sdk_root)
    if problems:
        print("SDK_PREFLIGHT_FAILED（未运行，未建 context/child；不下载、不安装）", file=sys.stderr)
        for item in problems:
            print("  - " + item, file=sys.stderr)
        return 2

    out_root = pathlib.Path(args.out_root).resolve() if args.out_root else pathlib.Path(os.environ.get("TEMP", ".")).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    stamp = _dt.datetime.now().strftime("%Y%m%dT%H%M%SZ")
    run_dir = out_root / f"sdk-repro-{stamp}-{secrets.token_hex(4)}"
    try:
        run_dir.mkdir(parents=True, exist_ok=False)
    except FileExistsError:
        print(f"OUT_EXISTS：输出目录已存在（拒绝覆盖）：{run_dir}", file=sys.stderr)
        return 2

    build_profile(run_dir, found)
    for name in ["home", "dsh-home", "dsh-agents-home", "dsh-profile", "dsh-profile-dir", "telemetry", "tmp"]:
        (run_dir / name).mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env.update({
        "HOME": str(run_dir / "home"),
        "USERPROFILE": str(run_dir / "home"),
        "DSH_HOME": str(run_dir / "dsh-home"),
        "DSH_AGENTS_HOME": str(run_dir / "dsh-agents-home"),
        "DSH_PROFILE": str(run_dir / "dsh-profile"),
        "DSH_PROFILE_DIR": str(run_dir / "dsh-profile-dir"),
        "DSH_TELEMETRY_DIR": str(run_dir / "telemetry"),
        "TEMP": str(run_dir / "tmp"),
        "TMP": str(run_dir / "tmp"),
    })

    versions = write_versions(run_dir, found, plugin_root)
    versions["node"] = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
    (run_dir / "versions.json").write_text(json.dumps(versions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    cases = ["a", "b"] if args.case == "all" else [args.case]
    run_meta = {
        "schema": "r289/sdk-repro/run/v1",
        "started_at": _dt.datetime.now().isoformat(timespec="seconds"),
        "argv": sys.argv[1:],
        "sdk_root": str(sdk_root),
        "plugin_root": str(plugin_root),
        "node": node,
        "out_dir": str(run_dir),
        "env_overrides": {k: env[k] for k in ENV_OVERRIDES},
        "cases": [],
    }
    failed = []
    for case in cases:
        meta = run_case(case, run_dir, sdk_root, plugin_root, node, env, args.timeout)
        run_meta["cases"].append(meta)
        result = meta.get("result") or {}
        if meta["rc"] != 0 or result.get("failed"):
            failed.append({"case": case, "rc": meta["rc"], "failed": result.get("failed")})
    run_meta["finished_at"] = _dt.datetime.now().isoformat(timespec="seconds")
    run_meta["failed"] = failed
    (run_dir / "run.json").write_text(json.dumps(run_meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"RUN_DIR {run_dir}")
    for case in run_meta["cases"]:
        result = case.get("result") or {}
        print(f"  case {case['case']}: rc={case['rc']} passed={result.get('passed', '?')} failed={result.get('failed', '?')} pid={case['pid']} elapsed={case['elapsed_s']}s")
    if failed:
        print("FAILED: " + json.dumps(failed, ensure_ascii=False))
        return 1
    print("PASS: A/B 两 case 检查全过（固定 provider；不证明真实模型策略或 Host 部署）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
