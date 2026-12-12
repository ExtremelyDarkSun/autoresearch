# GENERATED-BY: r289 SDK 复现入口
# LAST-EDIT: r463：成功摘要按实际 cases 输出，修正单案例被写成 A/B 的错误；执行和 fail-closed 判据不变。
# PREVIOUS-LAST-EDIT: r396 ask-followup：新增显式 `--case ask-followup`（独立 followup-case.mjs 接现有 runner；沿用已冻结 11 条判据）；A/B/plan-author 选择与 fail-closed 验收未改。
# PREVIOUS-LAST-EDIT: r330 plan-author：新增显式 `--case plan-author`（独立插件/额外 dsh-tools 只经 temp junction）；结果验收改 fail-closed（缺/空 result、schema/passed/failed/checks 不合规、入口 SHA drift 都整体非零）；默认 all 仍只跑 A/B。
# PURPOSE: 在本地已构建的 DSH SDK 上复现观察者插件的真实 Agent/Session/子会话生命周期（固定 provider，不联网、不装依赖）。
# ORIGIN: r278 的 run_stage.py profile/stage-a.mjs stage-b.mjs；只读 import DSH 已构建包，不改 DSH/main/candidate。
# CUMULATIVE-DELTA: 2026-12-11：①时间戳改 UTC aware（旧目录名里的 Z 实为本地 UTC+8，不重命名不改写）；②README/注释不再声称 junction 写保护；③记录入口 13+5 文件 before/after SHA（只证记录一致，不称物理只读）；④kill 树后 wait(timeout=10)，确认不了退出记 cleanup_unconfirmed 且非零；⑤预检拒绝 cmd 元字符路径。
"""可选的 SDK 复现入口：A=真实 SDK 池三轮/挂起恢复/停止确认/错模式拒绝；B=真实 goal 轮三轮同 child；
`--case plan-author`=真实 parent agent-loop 经工具调用两轮（同 workflow/同 parent 同 childId、v1→v2），显式启用。
`--case ask-followup`=真实 followup→inbox spliced→pre-step→父 provider request 的资格戳链（固定 provider + fake sender），显式启用。

用法（示例）::

    python -X utf8 -B tools/sdk_repro/run_repro.py ^
        --sdk-root "D:\\path\\to\\dsh-checkout" ^
        --node "C:\\Program Files\\nodejs\\node.exe" ^
        --case all

要点：
- `--sdk-root` 必须是**已构建**的 DSH checkout（各包有 `lib/index.js`）。缺构建件就非零退出，不下载、不安装。
- 预检只核对直接 import 的 12 个模块与插件解析用的 4 个模块的 `lib/index.js`；它们的**传递依赖**不在预检内，导入期报错会如实非零（此时仍未建 context/child）。
- `--plugin-root` 缺省按本文件位置定位（`kernel/hosts/dsh/plugins/goal-observer`），不按 cwd 猜。
- 每次运行在 `--out-root` 下独占创建带 UTC 时间戳与随机后缀的目录；结果/日志/身份/版本 SHA 都写在本轮目录，不覆盖。
- HOME/USERPROFILE/DSH_HOME/DSH_AGENTS_HOME/DSH_PROFILE/DSH_PROFILE_DIR/DSH_TELEMETRY_DIR/TEMP/TMP 指向本轮目录，其余环境变量继承；并显式设 `DSH_TELEMETRY_DISABLED=1`。这只是测试侧隔离，不等于所有 DSH_* 都已隔离，也不证明凭据不可达。
- SDK 包以 junction 进入本轮临时 profile，**仅供模块解析**：不施加写保护、不改 ACL/属性，因此不承诺源包不可写。
- 唯一替身是进程内脚本化模型回复；固定 adapter 不等于网络阻断。**不证明**真实模型策略、真实 Host 加载或外部服务。本工具不下载、不安装依赖。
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
DEFAULT_PLUGIN_PLAN_AUTHOR = REPO / "kernel" / "hosts" / "dsh" / "plugins" / "plan-author"
CASES = pathlib.Path(__file__).resolve().parent / "cases.mjs"

#: 每个 case 组的插件根与插件入口件；⛔ 不按旧 observer 5 件去声称冻结了别的插件。
PLUGIN_FILES = {
    "goal-observer": ["index.mjs", "observer-core.mjs", "continuable.mjs", "observer-continuation.mjs", "package.json"],
    "plan-author": ["index.mjs", "continuable.mjs", "prompt.mjs", "result.mjs", "package.json"],
}
#: 只由对应 case 需要、且必须经本轮 temp profile junction 解析的额外 SDK 包（不写 SDK、不装包）。
PLUGIN_EXTRA_MODULES = {
    "goal-observer": [],
    "plan-author": ["@deepseek-ai/dsh-tools"],
}


def case_kind(cases: list[str]) -> str:
    """case 组 → 插件种类。`plan-author` 用 plan-author；`ask-followup` 与 all/ab 都用 goal-observer。"""
    return "plan-author" if cases == ["plan-author"] else "goal-observer"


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
# 除上面这些键被覆盖外，其余环境变量原样继承；另外显式追加 DSH_TELEMETRY_DISABLED=1（不属于路径覆盖）。
CMD_UNSAFE_CHARS = set('&|<>^%!"\'')
FIXED_ENTRY_FILES = {
    "sdk": ["lib/index.js"],
    "plugin": ["index.mjs", "observer-core.mjs", "continuable.mjs", "observer-continuation.mjs", "package.json"],
}


def utc_now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


def utc_stamp(moment: _dt.datetime) -> str:
    return moment.strftime("%Y%m%dT%H%M%SZ")


def utc_iso(moment: _dt.datetime) -> str:
    return moment.astimezone(_dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def cmd_unsafe_values(*values: str) -> list[str]:
    """预检：cmd.exe 的 mklink 参数路径里不接受这些元字符（含引号），也不接受换行。"""
    bad = []
    for value in values:
        text = str(value)
        if any(char in CMD_UNSAFE_CHARS for char in text) or "\n" in text or "\r" in text:
            bad.append(text)
    return bad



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


def precheck(sdk_root: pathlib.Path, extra_modules: list[str] | None = None) -> tuple[dict[str, pathlib.Path], list[str]]:
    """返回 (name -> dir, problems)。problems 非空时调用方必须非零退出，不建 ctx/child。

    `extra_modules` 是**本轮 case 组**显式需要的额外包（如 plan-author 的 dsh-tools）：同样要求
    已构建，缺就如实失败；⛔ 不为它下载/安装。
    """
    found: dict[str, pathlib.Path] = {}
    problems: list[str] = []
    for name in REQUIRED_MODULES + list(extra_modules or []):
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
    """建目录联接只用于模块解析：junction 不提供写保护，也不改源包的 ACL/属性。"""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        return
    subprocess.run(["cmd", "/c", "mklink", "/J", str(dest), str(target)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def entrance_manifest(found: dict[str, pathlib.Path], plugin_root: pathlib.Path,
                      plugin_files: list[str] | None = None) -> dict:
    """记录入口文件（SDK 各包 lib/index.js + **本轮插件**入口件）的 SHA；只证记录一致，不声称物理只读。"""
    sdk = {}
    for name, directory in sorted(found.items()):
        lib = directory / "lib" / "index.js"
        sdk[name] = sha256(lib) if lib.is_file() else ""
    plugin = {}
    for name in (plugin_files or FIXED_ENTRY_FILES["plugin"]):
        path = plugin_root / name
        plugin[name] = sha256(path) if path.is_file() else ""
    return {"sdk_lib_index": sdk, "plugin": plugin}


def build_profile(run_dir: pathlib.Path, found: dict[str, pathlib.Path],
                  extra_profile_modules: list[str] | None = None) -> pathlib.Path:
    profile = run_dir / "profile"
    (profile / "node_modules" / "@deepseek-ai").mkdir(parents=True, exist_ok=True)
    (profile / "package.json").write_text(
        json.dumps({"name": "r289-sdk-repro-profile", "private": True, "type": "module"}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    for name in list(PROFILE_MODULES) + list(extra_profile_modules or []):
        target = found.get(name)
        if target is not None:
            make_junction(profile / "node_modules" / "@deepseek-ai" / name.split("/", 1)[1], target)
    return profile


def write_versions(run_dir: pathlib.Path, found: dict[str, pathlib.Path], plugin_root: pathlib.Path,
                   plugin_files: list[str] | None = None) -> dict:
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
    for name in (plugin_files or FIXED_ENTRY_FILES["plugin"]):
        path = plugin_root / name
        plugin[name] = sha256(path) if path.is_file() else ""
    out = {"when_local": _dt.datetime.now().astimezone().isoformat(timespec="seconds"), "node": None, "modules": modules, "plugin": plugin}
    (run_dir / "versions.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return out


def kill_tree(pid: int) -> None:
    subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def validate_case_result(result) -> list[str]:
    """按 `cases.mjs` **实际写出**的 case 结果形状核验；rc=0 但结果缺失/空/不自洽 ⇒ 问题清单非空。

    形状（cases.mjs:313-332）：`schema='r289/sdk-repro/case/v1'`、`checks` 为非空数组、
    `passed` 为**非负 int（排 bool）**、`failed` 为字符串数组，且 passed+len(failed)==len(checks)。
    ⛔ 不臆造新 schema，也不把"没有 result"当成通过。
    """
    if not isinstance(result, dict) or not result:
        return ["case 没有写出可用 result.json（缺失或空对象）"]
    problems = []
    if result.get("schema") != "r289/sdk-repro/case/v1":
        problems.append(f"result.schema 不是 r289/sdk-repro/case/v1：{result.get('schema')!r}")
    checks = result.get("checks")
    if not isinstance(checks, list) or len(checks) < 1:
        problems.append("result.checks 必须是至少 1 项的数组")
        checks = []
    # 逐项按 cases.mjs 实际写出形状核：dict / name 非空 str / ok 必须是 bool；
    # 再由 checks **重算** passed 与 failed 名单（顺序同 cases 现逻辑），⛔ 不让自报计数自成证据。
    names: list[object] = []
    ok_values: list[object] = []
    for index, item in enumerate(checks):
        if not isinstance(item, dict):
            problems.append(f"result.checks[{index}] 必须是对象（实际 {type(item).__name__}）")
            names.append(None)
            ok_values.append(None)
            continue
        name = item.get("name")
        ok = item.get("ok")
        if not isinstance(name, str) or name.strip() == "":
            problems.append(f"result.checks[{index}].name 必须是非空字符串（收到 {name!r}）")
        if type(ok) is not bool:
            problems.append(f"result.checks[{index}].ok 必须是 bool（收到 {ok!r}）")
        names.append(name)
        ok_values.append(ok)
    passed = result.get("passed")
    if type(passed) is not int or passed < 0:
        problems.append(f"result.passed 必须是非负整数（排 bool）：{passed!r}")
    failed = result.get("failed")
    if not isinstance(failed, list) or any(not isinstance(item, str) for item in failed):
        problems.append("result.failed 必须是字符串数组")
    else:
        recomputed_passed = sum(1 for ok in ok_values if ok is True)
        recomputed_failed = [name for name, ok in zip(names, ok_values)
                             if ok is not True and isinstance(name, str)]
        if type(passed) is int and passed != recomputed_passed:
            problems.append(f"result.passed={passed} 与 checks 重算的 {recomputed_passed} 不符")
        if failed != recomputed_failed:
            problems.append(f"result.failed 名单与 checks 重算不一致：写 {failed!r}，重算 {recomputed_failed!r}")
    return problems


def collect_failures(case_results: list[dict], entrance_equal: bool) -> list[dict]:
    """把 case 结果与入口 SHA 一致性折成 failed 列表；空列表才是成功（fail-closed，不 fail-open）。"""
    failed = []
    for meta in case_results:
        # 结果可以是任意 JSON 类型（缺/空/str/list 都可能）：先归一，⛔ 不在非 dict 上 .get 抛出而丢 run.json。
        raw_result = meta.get("result")
        result_problems = validate_case_result(raw_result)
        result = raw_result if isinstance(raw_result, dict) else {}
        result_failed = result.get("failed")
        if meta.get("rc") != 0 or result_problems or result_failed or meta.get("cleanup_unconfirmed"):
            failed.append({"case": meta.get("case"), "rc": meta.get("rc"),
                           "failed": result_failed,
                           "result_type": type(raw_result).__name__ if raw_result is not None else "missing",
                           "result_problems": result_problems,
                           "cleanup_unconfirmed": meta.get("cleanup_unconfirmed")})
    if not entrance_equal:
        # 入口前后 SHA 不一致不是"仅记录"：直接并入 failed ⇒ 整体非零；两份 manifest 原样留在 run.json。
        failed.append({"case": "entrance-sha256", "detail": "入口文件 SHA 前后不一致（manifest 已留档）",
                       "entrance_sha256_equal": False})
    return failed


def run_case(case: str, run_dir: pathlib.Path, sdk_root: pathlib.Path, plugin_root: pathlib.Path,
             node: str, env: dict[str, str], timeout: int) -> dict:
    case_dir = run_dir / f"case-{case}"
    case_dir.mkdir(parents=True, exist_ok=False)
    stdout_path = case_dir / "stdout.log"
    stderr_path = case_dir / "stderr.log"
    argv = [node, str(CASES), "--case", case, "--sdk-root", str(sdk_root), "--plugin-root", str(plugin_root), "--out-dir", str(case_dir)]
    started = time.time()
    cleanup_unconfirmed = False
    cleanup_detail = ""
    with open(stdout_path, "wb") as out, open(stderr_path, "wb") as err:
        proc = subprocess.Popen(argv, cwd=run_dir, env=env, stdout=out, stderr=err)
        pid = proc.pid
        timed_out = False
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            kill_tree(pid)
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                # 杀树后 10s 仍无法确认退出：如实记未确认，不当“已回收”。
                cleanup_unconfirmed = True
                cleanup_detail = "taskkill /T /F 后 10s 仍无法确认子进程退出"
    elapsed = round(time.time() - started, 3)
    meta = {"case": case, "argv": argv, "pid": pid, "rc": proc.returncode, "elapsed_s": elapsed,
            "timed_out": timed_out, "cleanup_unconfirmed": cleanup_unconfirmed,
            "cleanup_detail": cleanup_detail, "stdout": str(stdout_path), "stderr": str(stderr_path)}
    result_path = case_dir / "result.json"
    if result_path.is_file():
        meta["result"] = json.loads(result_path.read_text(encoding="utf-8"))
    (case_dir / "run.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return meta


def success_message(cases: list[str]) -> str:
    detail = "同 childId 两轮链路；" if cases == ["plan-author"] else ""
    return ("PASS: case " + ", ".join(cases) + " 检查全过（固定 provider；"
            + detail + "不证明真实模型策略或 Host 部署）")


def main() -> int:
    parser = argparse.ArgumentParser(description="可选：在本地已构建 DSH SDK 上复现观察者真实子会话生命周期（固定 provider）。")
    parser.add_argument("--sdk-root", required=True, help="已构建的 DSH checkout 根（各包有 lib/index.js）")
    parser.add_argument("--node", default="", help="node 解释器绝对路径；缺省用 PATH 上的 node")
    parser.add_argument("--plugin-root", default="", help="portable 插件根；缺省按本文件位置定位，不按 cwd 猜")
    parser.add_argument("--out-root", default="", help="运行目录的父目录；缺省用系统临时目录")
    parser.add_argument("--case", choices=["a", "b", "plan-author", "ask-followup", "all"], default="all",
                        help="case 组：a/b/all（旧观察者；all 默认仍只跑 A/B）、plan-author 或 ask-followup（显式启用）")
    parser.add_argument("--timeout", type=int, default=180, help="每个 case 的秒数上限（默认 180）")
    args = parser.parse_args()

    cases = ["a", "b"] if args.case == "all" else [args.case]
    kind = case_kind(cases)
    plugin_files = PLUGIN_FILES[kind]
    extra_modules = PLUGIN_EXTRA_MODULES[kind]
    default_plugin = DEFAULT_PLUGIN_PLAN_AUTHOR if kind == "plan-author" else DEFAULT_PLUGIN
    sdk_root = pathlib.Path(args.sdk_root).resolve()
    plugin_root = pathlib.Path(args.plugin_root).resolve() if args.plugin_root else default_plugin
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
    found, problems = precheck(sdk_root, extra_modules)
    if problems:
        print("SDK_PREFLIGHT_FAILED（未运行，未建 context/child；不下载、不安装）", file=sys.stderr)
        for item in problems:
            print("  - " + item, file=sys.stderr)
        return 2

    out_root = pathlib.Path(args.out_root).resolve() if args.out_root else pathlib.Path(os.environ.get("TEMP", ".")).resolve()
    unsafe = cmd_unsafe_values(sdk_root, plugin_root, out_root, node)
    if unsafe:
        print("PATH_UNSUPPORTED（cmd 元字符路径，未运行、未建目录、未 spawn；换不含 & | < > ^ % ! \" ' 的路径）", file=sys.stderr)
        for item in unsafe:
            print("  - " + item, file=sys.stderr)
        return 2
    out_root.mkdir(parents=True, exist_ok=True)
    run_started = utc_now()
    run_dir = out_root / f"sdk-repro-{utc_stamp(run_started)}-{secrets.token_hex(4)}"
    try:
        run_dir.mkdir(parents=True, exist_ok=False)
    except FileExistsError:
        print(f"OUT_EXISTS：输出目录已存在（拒绝覆盖）：{run_dir}", file=sys.stderr)
        return 2

    entrance_before = entrance_manifest(found, plugin_root, plugin_files)
    build_profile(run_dir, found, extra_modules)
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
        "DSH_TELEMETRY_DISABLED": "1",
    })

    versions = write_versions(run_dir, found, plugin_root, plugin_files)
    versions["node"] = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
    (run_dir / "versions.json").write_text(json.dumps(versions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    run_meta = {
        "schema": "r289/sdk-repro/run/v1",
        "started_at": utc_iso(run_started),
        "argv": sys.argv[1:],
        "sdk_root": str(sdk_root),
        "plugin_root": str(plugin_root),
        "node": node,
        "out_dir": str(run_dir),
        "env_overrides": {k: env[k] for k in ENV_OVERRIDES},
        "env_extra": {"DSH_TELEMETRY_DISABLED": env.get("DSH_TELEMETRY_DISABLED", "")},
        "env_note": "仅覆盖上面列出的键，其余继承；固定 adapter 不等于网络阻断",
        "entrance_sha256_before": entrance_before,
        "cases": [],
    }
    failed = []
    for case in cases:
        meta = run_case(case, run_dir, sdk_root, plugin_root, node, env, args.timeout)
        run_meta["cases"].append(meta)
    entrance_after = entrance_manifest(found, plugin_root, plugin_files)
    run_meta["entrance_sha256_after"] = entrance_after
    run_meta["entrance_sha256_equal"] = entrance_after == entrance_before
    failed = collect_failures(run_meta["cases"], run_meta["entrance_sha256_equal"])
    run_meta["errors"] = [str(item.get("result_problems") or item.get("detail") or item.get("case"))
                          for item in failed]
    run_meta["finished_at"] = utc_iso(utc_now())
    run_meta["failed"] = failed
    (run_dir / "run.json").write_text(json.dumps(run_meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"RUN_DIR {run_dir}")
    for case in run_meta["cases"]:
        raw_result = case.get("result")
        result = raw_result if isinstance(raw_result, dict) else {}
        print(f"  case {case['case']}: rc={case['rc']} passed={result.get('passed', '?')} failed={result.get('failed', '?')} pid={case['pid']} elapsed={case['elapsed_s']}s")
    if failed:
        print("FAILED: " + json.dumps(failed, ensure_ascii=False))
        return 1
    print(success_message(cases))
    return 0


if __name__ == "__main__":
    sys.exit(main())
