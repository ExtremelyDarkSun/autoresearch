# GENERATED-BY: DSH agent（工程委托，2026-12-12 +08:00）
# LAST-EDIT: 2026-12-12 r496：回执统一ASCII转义，消除Windows管道中文可编码但非UTF8的问题。
# PREVIOUS-LAST-EDIT: 2026-12-12 r476：卡片构造后及实际 runner 入口核对完整载荷，拒绝截断或替换。
# PREVIOUS-LAST-EDIT: 2026-12-12 r467：可选 --message-format card，默认 text 不变；卡片无审批按钮。
# PREVIOUS-LAST-EDIT: 2026-12-12 首版。
# PURPOSE: 部署侧最窄兼容桥：把便携 question-notifier 的「完整 text 作为最后 argv」调用面，
#   接到部署显式配置的后端发送模块（build_text_argv / dispatch / default_runner），
#   让「先 JSON 后人话」的旧 CLI 回执变成 notifier 要求的「stdout 只有一条严格 JSON」。
# ORIGIN: none（新文件，工程委托）
# CUMULATIVE-DELTA: r496：唯一stdout回执统一ASCII转义，解析值不变且不依赖本地编码；r467–r469：text 默认不变；显式 card 复用 build_card_argv；可选确认未发后一次完整 text 回退；格式路径回执。
#   无审批按钮、未知不补发、不真发；所有格式沿用同一runner计数与严格回执保护。
#   首版：完整 text 首发与严格回执。
"""question-notifier ↔ 后端发送模块之间的最窄 text 回执桥。

**为什么存在**
便携 `question-notifier.mjs` 要求被调进程的**整个 stdout** 是唯一一条外层 JSON：

    {mode:'commit', sent:true, returncode:0, stdout:'<内层 JSON 字符串>'}
    内层：{ok:true, data:{message_id:'om_...'}}

而既有发送 CLI 的 `_emit()` 是「先打印 JSON，再打印人话」（`[发送成功] …`）。直接把它当
notifier 命令，即使真的发出去了也必然被判 `QUESTION_RECEIPT_INVALID`。本桥**不重写发送**，
只把显式配置的后端模块的函数直接调用一遍，再把结果收敛成 notifier 认的那一条 JSON。

**调用面**（部署侧把本文件当 notifier 的 `command`，notifier 在末尾追加完整原文）：

    <python> tools/notifications/feishu_observer_sender.py \\
        --sender-script <后端模块绝对路径> --chat-id <会话 id> [--commit] <完整 text>

* `--sender-script` 必须显式给**绝对路径**；不猜 PATH、不猜相对路径。
* `--chat-id` 由部署侧显式提供；本文件**不内置**任何会话标识、CLI 路径或凭据。
* `--commit` 才可能真发；第二把钥匙是**后端自己的** `HIL_ALLOW_SEND=1`。本桥不读、不设、
  不伪造这个环境变量，也不自动开 flag。
* `text` 是 argparse 位置参数（最后一个 argv）；空串与含 NUL 直接拒；**不 strip、不截断**。
  ⚠️ 以 `-` 开头的 text 需要调用方自己加 `--` 分隔（argparse 的通用限制，不是本桥的裁剪）。

**复用的后端接口**（要求可调用，且能按下列形状 bind；只依赖这一个已声明契约）：

    build_text_argv(chat_id, markdown, text, idempotency_key) -> list[str]
    dispatch(argv, commit, runner=callable) -> dict
    default_runner(argv) -> dict

`markdown` 与 `idempotency_key` 一律传 `None`。默认 text 不变；显式
`--message-format card` 时仅把完整 text 放入无按钮通知卡片，并改为要求
`build_card_argv(chat_id, card, idempotency_key)`，不要求 text 构造器。
不调用后端 `build_card()` 审批模板，不生成审批编号或默认选项。默认不回退；
显式 `--fallback-text-on-unsent` 只在 commit、卡片构造/dispatch 抛 `SystemExit` 前置拒绝、
且本桥计数 runner 从未进入时尝试一次完整文本。未知回执/已进入 runner/意外异常不回退。
外层回执的 `requested_format` / `last_format` / `text_fallback_attempted` 只记录路径，不代表送达或批准。
本桥**不调用** `_cmd_*` / `_emit`，也**不从 stdout 里抓子串 JSON**——只解析后端返回值。

**回执与退出码**（stdout 永远只有一条 JSON，不混人话；人读诊断一律不写 stdout）

    0  成功：后端 mode=commit / sent=true / returncode=0 / stdout 内层 ok=true 且
       data.message_id 非空 **且** 真实 runner 恰好进入 1 次。
    0  dry-run：后端返回 mode='dry-run' / sent=false，且真实 runner **0 次**（不发、不碰 flag）。
    1  已尝试但未证实：后端给出 commit 形状（mode/sent/整数 returncode/stdout 字符串），
       但 returncode≠0 或内层回执不合格。`sent=false`、`state='unknown'`。
    2  pre-flight 拒绝：参数/接口不合规，或 `dispatch` 在进入本桥计数 runner **之前**拒绝
       （如缺 `HIL_ALLOW_SEND`）。`attempted=false`、`phase='pre-flight'`、`state='not-attempted'`。
    3  结果未知：后端装载失败、真实 runner 异常/`SystemExit`/其它 `BaseException`、回执形状不可信、
       真实 runner 0 次却给了成功形状、真实 runner 被调用 ≥2 次，或 dry-run 里 backend 试图
       调 runner（在真实 `default_runner` 前被拦下，0 真实发送）。`sent=false`、`state='unknown'`。

**证据边界（诚实口径）**
* `attempted` 只表示**真实 `default_runner` 已进入**；包装层被错误 backend 在 dry-run 里调用
  不算发送尝试（`attempted=false`，但仍报 unknown）。
* 装载失败/装载异常 ≠ 「未发」：模块 import 可能有副作用 ⇒ 只报 `state='unknown'`，不宣称未发。
* `attempted=false` 只在「真实 `default_runner` 从未进入」成立时使用；它只对**已声明的后端
  API 契约**成立，不对任意模块保证 0 网络。
* 真实 runner 一旦进入；之后任何异常（含 `SystemExit`）都是 unknown，
  **不能因为进程 exit 2 就推断未发**。
* dry-run 由**本桥强制**：即使在非 commit 调用里 backend 照调 runner，也在 `default_runner`
  之前被拦下；该失败会被记录，backend 即便吞掉异常并伪造 dry-run 成功，也只得到 unknown。
* 不捕 `KeyboardInterrupt`：让它原样上抛，进程不带 JSON 退出；缺 stdout 绝不会被读成成功
  （notifier 会判 RECEIPT_INVALID）。
* 成功要求「真实 runner 恰好 1 次」+「可信的 commit 形状」；后端即便回成功形状但没经过本桥的
  计数 runner，也不 exit 0、不报告送达。真实 `default_runner` 最多进入一次：第 2 次在本桥
  包装层就被阻止（此时首 attempt 已发生 ⇒ unknown，而非 pre-flight）。
* 错误诊断**不回显任意后端异常文本**（`str(exc)` 可能夹带会话标识/正文/凭据）：只用稳定 code、
  白名单化后的异常类型名与本桥固定话术。成功路径的内层 `stdout` 按契约逐字透传，不做递归清洗。

**本桥不负责**：未知结果补发、GUI/卡片回答、无限重试、幂等键、网络实现、打包/部署。后端模块及其依赖
是否就位由部署侧显式提供；本文件也不宣称「独立可用」或「已部署」。
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import importlib.util
import inspect
import json
import re
import sys
from pathlib import Path

EXIT_OK = 0
EXIT_NOT_VERIFIED = 1
EXIT_REFUSED = 2
EXIT_UNKNOWN = 3

PHASE_LOAD = "load"
PHASE_PREFLIGHT = "pre-flight"
PHASE_RUNNER = "runner"

MODE_DRY_RUN = "dry-run"
MODE_COMMIT = "commit"
MODE_REFUSED = "refused"
MODE_UNKNOWN = "unknown"

#: 接住并丢弃后端意外输出的上限（字节近似）。宁可丢，也不把任意后端输出整段外泄。
_SINK_CAP = 8 * 1024


class _RunnerCalledTwice(RuntimeError):
    """计数 runner 的第 2 次进入：本桥保证真实 `default_runner` 最多被调用一次。"""


class _DryRunRunnerBlocked(RuntimeError):
    """dry-run 期间 backend 试图调用 runner：在真实 `default_runner` 之前拦下（0 真实发送）。"""


class _DiscardSink:
    """装载/调用期间的 stdout、stderr 替身：有界记忆后丢弃，绝不转发给真实流。

    为什么不是简单重定向到 stderr：后端输出里可能有会话标识/正文/环境凭据，原样转发等于外泄。
    为什么必须有 `reconfigure`：既有发送模块在**导入时**就 `sys.stdout.reconfigure(...)`，
    没有这个方法会让合法后端以 AttributeError 装载失败（把可用模块误判成坏模块）。
    """

    encoding = "utf-8"
    errors = "replace"

    def __init__(self, cap: int = _SINK_CAP) -> None:
        self._cap = cap
        self._kept = 0

    def write(self, data) -> int:
        if not isinstance(data, str):
            data = str(data)
        room = self._cap - self._kept
        if room > 0:
            self._kept += min(room, len(data))
        return len(data)

    def flush(self) -> None:
        return None

    def reconfigure(self, *args, **kwargs) -> None:
        return None

    def isatty(self) -> bool:
        return False

    def writable(self) -> bool:
        return True


@contextlib.contextmanager
def _quiet_io():
    """把 stdout 与 stderr 都换成丢弃型有界 sink，退出时无条件还原。"""
    out, err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = _DiscardSink(), _DiscardSink()
    try:
        yield
    finally:
        sys.stdout, sys.stderr = out, err


_TYPE_NAME_OK = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,63}")


def _type_name(exc) -> str:
    """只取**异常类型名**（白名单字符 + 限长）进回执；⛔ 绝不回显任意后端异常文本。

    理由：任意后端的 `str(exc)` 可能夹带会话标识、正文或凭据，本桥无从可靠识别，
    所以错误诊断只使用稳定 code + 类型名 + 本桥固定话术。
    """
    name = type(exc).__name__ if exc is not None else "Exception"
    return name if _TYPE_NAME_OK.fullmatch(name) else "Exception"


def _base(mode: str, *, attempted: bool, phase: str, state: str) -> dict:
    """回执公共骨架。`sent` 只在**已证实送达**时为 true，其余一律 false（不伪造）。"""
    return {
        "mode": mode,
        "sent": False,
        "returncode": None,
        "attempted": bool(attempted),
        "phase": phase,
        "state": state,
    }


def _refused(code: str, message: str) -> dict:
    payload = _base(MODE_REFUSED, attempted=False, phase=PHASE_PREFLIGHT, state="not-attempted")
    payload["error"] = {"code": code, "message": message}
    return payload


def _unknown(code: str, message: str, *, attempted: bool, phase: str) -> dict:
    payload = _base(MODE_UNKNOWN, attempted=attempted, phase=phase, state="unknown")
    payload["error"] = {"code": code, "message": message}
    return payload


def _dumps(payload: dict, *, ascii_only: bool = False) -> str:
    """序列化成**一行** JSON；非有限数值默认拒绝（`allow_nan=False`）。"""
    try:
        line = json.dumps(payload, ensure_ascii=ascii_only, separators=(",", ":"), allow_nan=False)
    except (TypeError, ValueError):
        # 理论不可达：所有字段都由本桥构造。留一条极小兜底，仍然只有一条 JSON。
        line = json.dumps(
            _unknown("INTERNAL_SERIALIZATION", "内部序列化失败", attempted=False, phase=PHASE_LOAD),
            ensure_ascii=True, separators=(",", ":"),
        )
    return line + "\n"


def _unique_card_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate card JSON key")
        result[key] = value
    return result


def _card_payload_matches(argv, expected_card):
    try:
        if (not isinstance(argv, list) or not all(isinstance(part, str) for part in argv)
                or argv.count("--content") != 1):
            return False
        actual = json.loads(argv[argv.index("--content") + 1], parse_constant=_reject_non_finite,
                            object_pairs_hook=_unique_card_object)
        return json.dumps(actual, ensure_ascii=False, sort_keys=True) == expected_card
    except (ValueError, TypeError, IndexError):
        return False


class _ReceiptOutput:
    def __init__(self, stream, message_format):
        self.stream = stream
        self.metadata = {"requested_format": message_format, "last_format": message_format,
                         "text_fallback_attempted": False}


def _emit(real_stdout, payload: dict, exit_code: int) -> int:
    """唯一写 stdout 的地方。始终用 ASCII 转义 JSON，解析值不变且不依赖流编码。"""
    if isinstance(real_stdout, _ReceiptOutput):
        payload = {**payload, **real_stdout.metadata}
        real_stdout = real_stdout.stream
    line = _dumps(payload, ascii_only=True)
    try:
        real_stdout.write(line)
        real_stdout.flush()
    except UnicodeEncodeError:
        real_stdout.write(_dumps(payload, ascii_only=True))
        real_stdout.flush()
    return exit_code


def _reject_non_finite(value):
    raise ValueError(f"不接受非有限数值：{value!r}")


def _parse_inner(raw: str):
    """严格解析内层回执；返回 (inner, problem)。不修改、不重排原始字符串。"""
    try:
        inner = json.loads(raw, parse_constant=_reject_non_finite)
    except (ValueError, TypeError):
        return None, "内层 stdout 不是合法 JSON（或含非有限数值）"
    if not isinstance(inner, dict):
        return None, "内层 JSON 不是对象"
    if inner.get("ok") is not True:
        return None, "内层 ok 不是 true"
    data = inner.get("data")
    if not isinstance(data, dict):
        return None, "内层 data 不是对象"
    message_id = data.get("message_id")
    if not isinstance(message_id, str) or not message_id.strip():
        return None, "内层 data.message_id 缺失或为空"
    return inner, None


def _is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_config(args, text) -> tuple[str, str] | None:
    """纯参数校验：在装载后端之前完成，失败即 pre-flight 拒绝（0 次 runner）。"""
    script = args.sender_script
    if not isinstance(script, str) or not script.strip():
        return "SENDER_SCRIPT_INVALID", "--sender-script 必须是非空字符串"
    if "\0" in script:
        return "SENDER_SCRIPT_INVALID", "--sender-script 不能含 NUL"
    path = Path(script)
    if not path.is_absolute():
        return "SENDER_SCRIPT_NOT_ABSOLUTE", "--sender-script 必须是绝对路径（不猜相对路径或 PATH）"
    if not path.is_file():
        return "SENDER_SCRIPT_MISSING", "--sender-script 指向的文件不存在"
    chat_id = args.chat_id
    if not isinstance(chat_id, str) or not chat_id:
        return "CHAT_ID_INVALID", "--chat-id 必须是非空字符串"
    if "\0" in chat_id:
        return "CHAT_ID_INVALID", "--chat-id 不能含 NUL"
    if text is None:
        return "TEXT_MISSING", "缺少最后一个位置参数 text（完整问题原文）"
    if text == "":
        return "TEXT_EMPTY", "text 不能为空串（本桥不补默认内容、不截断）"
    if "\0" in text:
        return "TEXT_HAS_NUL", "text 不能含 NUL"
    return None


def _load_backend(script_path: str):
    """按**显式给定**的绝对路径装载后端模块；不写 sys.path、不猜包名。"""
    path = Path(script_path)
    digest = hashlib.sha256(str(path).encode("utf-8")).hexdigest()[:12]
    name = f"_feishu_observer_sender_backend_{digest}"
    spec = importlib.util.spec_from_file_location(name, str(path))
    if spec is None or spec.loader is None:
        raise RuntimeError("无法为 --sender-script 建立模块规格")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    try:
        spec.loader.exec_module(module)
    except BaseException:
        sys.modules.pop(name, None)
        raise
    return module


def _binds(func, positionals: tuple, keywords: dict) -> bool:
    """用 `inspect.bind` 核对调用形状（不执行函数）。拿不到签名就不据此拒绝。"""
    try:
        signature = inspect.signature(func)
    except (TypeError, ValueError):
        return True
    try:
        signature.bind(*positionals, **keywords)
    except TypeError:
        return False
    return True


def _interface_problem(module, message_format="text") -> tuple[str, str] | None:
    """只检查所选格式需要的构造器；旧 text 后端无需新增 card 接口。"""
    builder = "build_card_argv" if message_format == "card" else "build_text_argv"
    for name in (builder, "dispatch", "default_runner"):
        if not callable(getattr(module, name, None)):
            return "BACKEND_INTERFACE_MISSING", f"backend 缺少可调用接口 {name}"
    checks = (
        (builder, ("chat", {}, None) if message_format == "card" else ("chat", None, "text", None), {}),
        ("dispatch", ("argv", False), {"runner": lambda argv: None}),
        ("default_runner", ("argv",), {}),
    )
    for name, positionals, keywords in checks:
        if not _binds(getattr(module, name), positionals, keywords):
            return "BACKEND_INTERFACE_MISMATCH", f"backend 的 {name} 不接受本桥声明的调用形状"
    return None


def _attempted(state) -> bool:
    """`attempted` 只表示**真实 default_runner 已进入**；被本桥拦下的预览调用不算发送尝试。"""
    return state["real"] > 0


def _from_exception(real_stdout, exc, state) -> int:
    name = _type_name(exc)
    if state["entries"] == 0:
        # dispatch 在进入计数 runner 之前拒绝（缺第二把钥匙、正文含 cmd 元字符等）：
        # 这是我们能证明「本桥没有尝试发送」的唯一分支。
        return _emit(real_stdout, _refused(
            "PREFLIGHT_REFUSED",
            f"backend 在进入计数 runner 之前拒绝（{name}）；不重试、不回显原始诊断"), EXIT_REFUSED)
    if state["real"] == 0:
        # 计数 runner 进了，但在真实 default_runner 之前被拦下（dry-run 保护）。
        return _emit(real_stdout, _unknown(
            "BACKEND_DRY_RUN_SENT",
            f"dry-run 期间 backend 调用了 runner（{name}），已被本桥阻止；真实发送 0 次",
            attempted=False, phase=PHASE_PREFLIGHT), EXIT_UNKNOWN)
    # 真实 runner 已进入：异常只说明结果未知，绝不能推断「未发」。
    return _emit(real_stdout, _unknown(
        "RUNNER_ATTEMPTED_UNKNOWN",
        f"backend runner 已进入后抛出 {name}；结果未知（不回显异常文本）",
        attempted=True, phase=PHASE_RUNNER), EXIT_UNKNOWN)


def _contract_violation(real_stdout, code: str, message: str, state) -> int:
    attempted = _attempted(state)
    phase = PHASE_RUNNER if attempted else PHASE_PREFLIGHT
    return _emit(real_stdout, _unknown(code, message, attempted=attempted, phase=phase), EXIT_UNKNOWN)


def _from_dry_run(real_stdout, result: dict, state) -> int:
    if state["real"] != 0:
        return _contract_violation(
            real_stdout, "BACKEND_DRY_RUN_SENT",
            f"dry-run 不允许真实 runner，实际进入 {state['real']} 次", state)
    if result.get("mode") != MODE_DRY_RUN or result.get("sent") is not False:
        return _contract_violation(
            real_stdout, "BACKEND_DRY_RUN_SHAPE", "dry-run 回执不是 mode='dry-run'/sent=false", state)
    payload = _base(MODE_DRY_RUN, attempted=False, phase=PHASE_PREFLIGHT, state="not-attempted")
    return _emit(real_stdout, payload, EXIT_OK)


def _from_commit(real_stdout, result: dict, state) -> int:
    if "payloadTruncated" in result and result["payloadTruncated"] is not False:
        truncated = result["payloadTruncated"] is True
        payload = _unknown(
            "PAYLOAD_TRUNCATED" if truncated else "PAYLOAD_TRUNCATION_INVALID",
            "后端明确报告载荷截断，不认完整送达，不补发" if truncated
            else "后端载荷截断标记不是布尔值，结果未知，不补发",
            attempted=True, phase=PHASE_RUNNER)
        if truncated:
            payload["payloadTruncated"] = True
        return _emit(real_stdout, payload, EXIT_NOT_VERIFIED)
    mode_ok = result.get("mode") == MODE_COMMIT
    sent_ok = result.get("sent") is True
    returncode = result.get("returncode")
    raw_stdout = result.get("stdout")
    if not (mode_ok and sent_ok and _is_int(returncode)):
        return _contract_violation(
            real_stdout, "BACKEND_COMMIT_SHAPE",
            "backend 回执缺 mode='commit'/sent=true/整数 returncode", state)
    if not isinstance(raw_stdout, str):
        return _contract_violation(
            real_stdout, "BACKEND_STDOUT_NOT_STRING", "backend 回执的 stdout 不是字符串", state)

    _, inner_problem = _parse_inner(raw_stdout)
    blob = raw_stdout.encode("utf-8")
    if returncode != 0 or inner_problem is not None:
        payload = _base(MODE_COMMIT, attempted=True, phase=PHASE_RUNNER, state="unknown")
        payload["returncode"] = returncode
        # 失败路径不回显原始 stdout/stderr，只留可核对的长度与指纹，避免会话标识/正文外泄。
        payload["stdout_bytes"] = len(blob)
        payload["stdout_sha256"] = hashlib.sha256(blob).hexdigest()
        code = "SEND_NOT_VERIFIED" if returncode != 0 else "INNER_RECEIPT_INVALID"
        message = (f"backend returncode={returncode}，没有送达证据" if returncode != 0
                   else inner_problem)
        payload["error"] = {"code": code, "message": message}
        return _emit(real_stdout, payload, EXIT_NOT_VERIFIED)

    # 全部判据成立：原始内层字符串逐字透传（不重新序列化、不改写）。
    payload = _base(MODE_COMMIT, attempted=True, phase=PHASE_RUNNER, state="confirmed")
    payload["sent"] = True
    payload["returncode"] = returncode
    payload["stdout"] = raw_stdout
    return _emit(real_stdout, payload, EXIT_OK)


def _from_result(real_stdout, result, state, args) -> int:
    if not isinstance(result, dict):
        return _contract_violation(real_stdout, "BACKEND_RESULT_INVALID", "dispatch 返回值不是 JSON 对象", state)
    if state["entries"] > 1:
        return _contract_violation(
            real_stdout, "BACKEND_RUNNER_OVER_CALLED",
            f"计数 runner 第 {state['entries']} 次进入已被阻止（真实 runner {state['real']} 次）", state)
    if state["failure"] is not None:
        name = _type_name(state["failure"])
        if not bool(args.commit):
            return _contract_violation(
                real_stdout, "BACKEND_DRY_RUN_SENT",
                f"dry-run 期间 backend 调用了 runner（{name}），已被本桥阻止；真实发送 0 次", state)
        return _contract_violation(
            real_stdout, "BACKEND_RUNNER_FAILED",
            f"backend runner 已进入后抛出 {name}；结果未知（不回显异常文本）", state)
    if not bool(args.commit):
        return _from_dry_run(real_stdout, result, state)
    if state["real"] == 0:
        # 成功形状但本桥的真实 runner 一次都没进入：不 exit 0、不报送达。
        return _contract_violation(
            real_stdout, "BACKEND_RUNNER_NOT_CALLED",
            "dispatch 未经过本桥计数 runner 却返回了结果（不能据此认定已送达）", state)
    return _from_commit(real_stdout, result, state)


class _QuietArgumentParser(argparse.ArgumentParser):
    """argparse 默认 `error()` 会把未知参数原文（可能是正文/会话标识）回显到 stderr。

    这里只打印**静态 usage**（仅参数名）与固定诊断，绝不回显 `message` 或任何输入值。
    `--help` 不受影响：仍由 argparse 打印静态说明并以 0 退出。
    """

    def error(self, message):  # noqa: ARG002 - 刻意丢弃，防止未知参数原文泄露
        self.print_usage(sys.stderr)
        print("参数无效：本桥不回显原始输入值（可能是正文或会话标识）。"
              "下一步：检查 --sender-script/--chat-id/--commit 与最后一个 text 位置参数。",
              file=sys.stderr)
        raise SystemExit(EXIT_REFUSED)


def build_parser() -> argparse.ArgumentParser:
    parser = _QuietArgumentParser(
        description="question-notifier 与后端发送模块之间的最窄 text 回执桥（默认 dry-run）",
        epilog="完整问题原文是最后一个位置参数；本桥只向 stdout 写一条 JSON。",
    )
    parser.add_argument("--sender-script", required=True,
                        help="后端发送模块的绝对路径（由部署侧显式提供）")
    parser.add_argument("--chat-id", required=True,
                        help="目标会话 id（由部署侧显式提供；本文件不内置）")
    parser.add_argument("--commit", action="store_true",
                        help="真的发送；还需后端自己的 HIL_ALLOW_SEND=1")
    parser.add_argument("--message-format", choices=("text", "card"), default="text",
                        help="text 默认；card 仅通知卡片（无审批按钮，不自动回退）")
    parser.add_argument("--fallback-text-on-unsent", action="store_true",
                        help="仅 card：commit 时前置拒绝且 runner 从未进入，最多改发完整文本一次")
    parser.add_argument("text", nargs="?", default=None,
                        help="完整问题原文（不 strip、不截断；以 - 开头时调用方需加 --）")
    return parser


def main(argv=None) -> int:
    real_stdout = sys.stdout
    parser = build_parser()
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        code = exc.code if isinstance(exc.code, int) else EXIT_REFUSED
        if code == 0:                       # --help 一类：保持 argparse 自身行为
            return EXIT_OK
        return _emit(real_stdout, _refused("ARGV_INVALID", "命令行参数无效（usage 见 stderr）"), EXIT_REFUSED)

    text = args.text
    if args.fallback_text_on_unsent and args.message_format != "card":
        return _emit(real_stdout, _refused("FALLBACK_REQUIRES_CARD", "文本回退开关只用于 card 格式"), EXIT_REFUSED)
    problem = _validate_config(args, text)
    if problem is not None:
        return _emit(real_stdout, _refused(*problem), EXIT_REFUSED)

    real_stdout = _ReceiptOutput(real_stdout, args.message_format)
    try:
        with _quiet_io():
            backend = _load_backend(args.sender_script)
    except KeyboardInterrupt:
        raise                                # 不吞中断：宁可无 JSON，也不把中断读成成功
    except BaseException as exc:             # noqa: BLE001 - 装载异常一律 unknown
        return _emit(real_stdout,
                     _unknown("BACKEND_LOAD_FAILED",
                              f"backend 模块装载失败（{_type_name(exc)}）；导入可能有副作用，"
                              f"结果未知（不回显异常文本）",
                              attempted=False, phase=PHASE_LOAD), EXIT_UNKNOWN)

    interface = _interface_problem(backend, args.message_format)
    if interface is None and args.fallback_text_on_unsent:
        interface = _interface_problem(backend, "text")
    if interface is not None:
        return _emit(real_stdout, _refused(*interface), EXIT_REFUSED)

    state = {"entries": 0, "real": 0, "failure": None}

    def counting_runner(runner_argv):
        """本桥唯一的 runner：dry-run 与重复进入都在真实 `default_runner` 之前拦下。

        `entries` 记包装层被调用次数，`real` 记真实 `default_runner` 进入次数。
        dry-run 时即使错误 backend 照调 runner，也不允许发生任何真实发送。
        """
        state["entries"] += 1
        if not bool(args.commit):
            state["failure"] = _DryRunRunnerBlocked("dry-run 不允许调用真实 runner")
            raise state["failure"]
        if state["real"] >= 1:
            state["failure"] = _RunnerCalledTwice(f"runner 第 {state['entries']} 次进入已被阻止")
            raise state["failure"]
        if (real_stdout.metadata["last_format"] == "card"
                and not _card_payload_matches(runner_argv, expected_card)):
            state["failure"] = ValueError("CARD_PAYLOAD_CHANGED")
            raise state["failure"]
        state["real"] += 1
        try:
            return backend.default_runner(runner_argv)
        except KeyboardInterrupt:
            raise
        except BaseException as exc:         # noqa: BLE001
            state["failure"] = exc
            raise

    try:
        with _quiet_io():
            if args.message_format == "card":
                card = {
                    "config": {"wide_screen_mode": True},
                    "header": {"title": {"tag": "plain_text", "content": "观察者提问（通知不代表批准）"}},
                    "elements": [{"tag": "div", "text": {"tag": "plain_text", "content": text}}],
                }
                expected_card = json.dumps(card, ensure_ascii=False, sort_keys=True)
                runner_argv = backend.build_card_argv(args.chat_id, card, None)
                if not _card_payload_matches(runner_argv, expected_card):
                    return _emit(real_stdout, _refused("CARD_PAYLOAD_CHANGED",
                                 "卡片构造器未保留完整载荷，发送前拒绝，不回退"), EXIT_REFUSED)
            else:
                runner_argv = backend.build_text_argv(args.chat_id, None, text, None)
            result = backend.dispatch(runner_argv, bool(args.commit), runner=counting_runner)
    except KeyboardInterrupt:
        raise
    except BaseException as exc:             # noqa: BLE001
        # 只认本进程契约内的前置拒绝 + 精确计数；不认子进程退出码/缺 mid/模糊 sent=false。
        fallback = (args.fallback_text_on_unsent and args.message_format == "card"
                    and bool(args.commit) and isinstance(exc, SystemExit)
                    and state["entries"] == 0 and state["real"] == 0)
        if not fallback:
            return _from_exception(real_stdout, exc, state)
        real_stdout.metadata.update(last_format="text", text_fallback_attempted=True,
                                    fallback_reason="CARD_PREFLIGHT_REFUSED")
        try:
            with _quiet_io():
                runner_argv = backend.build_text_argv(args.chat_id, None, text, None)
                result = backend.dispatch(runner_argv, True, runner=counting_runner)
        except KeyboardInterrupt:
            raise
        except BaseException as fallback_exc:  # noqa: BLE001 - 只有一次，不循环/不递归。
            return _from_exception(real_stdout, fallback_exc, state)

    return _from_result(real_stdout, result, state, args)


if __name__ == "__main__":
    raise SystemExit(main())
