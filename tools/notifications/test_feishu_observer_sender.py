# GENERATED-BY: DSH agent（工程委托，2026-12-12 +08:00）
# LAST-EDIT: 2026-12-12 r496：新增流编码独立性测试，6组编码/内容组合。
# PURPOSE: 只测 tools/notifications/feishu_observer_sender.py 的离线适配语义：
#   argv 末位完整 text、dry-run 0 次 runner、pre-flight 拒绝 vs 已尝试 unknown、
#   exactly-1-runner 与严格内外层回执、失败不回显敏感信息、不调用后端 `_emit`/`_cmd_*`。
#   ⛔ 全部用假 backend 模块 + 假 runner；不导入、不执行真实发送模块，不联网、不真发。
# ORIGIN: none（新文件，工程委托）
# CUMULATIVE-DELTA: r496新增流编码独立性测试（cp936/UTF8/ASCII×中文/emoji）；首版跑法（仓库根）：python -X utf8 -B -m pytest tools/notifications/test_feishu_observer_sender.py -q
"""聚焦回归：最窄 text 回执桥的边界。"""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
BRIDGE_PATH = HERE / "feishu_observer_sender.py"

_SPEC = importlib.util.spec_from_file_location("feishu_observer_sender_under_test", BRIDGE_PATH)
bridge = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(bridge)

PYTHON = sys.executable
# 刻意不是 `oc_` + 32 hex 的形态，避免测试文件本身命中仓库的私人通道 ID 扫描。
CHAT = "oc_bridge_probe_room"
SAMPLE_TEXT = '问题：选哪个？\n1. "A" 选项\n2. |B| 选项\n<尾注> & 100%'
INNER_OK = '{"ok": true, "data": {"message_id": "om_fake_0001"}}'

BACKEND_TEMPLATE = '''\
import json
import os
import sys

LOG = __LOG__
CFG = __CFG__
SENTINEL = "SECRET_SENTINEL_XYZ"

if CFG.get("reconfigure_streams"):
    # 既有发送模块在导入时就 reconfigure 两个流；桥的 sink 必须兼容，不能把可用模块判成坏模块。
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

if CFG.get("import_raises_sentinel"):
    raise RuntimeError(SENTINEL)


def _rec(kind, **fields):
    with open(LOG, "a", encoding="utf-8") as handle:
        handle.write(json.dumps(dict(kind=kind, **fields), ensure_ascii=False) + "\\n")


_rec("import")


def _emit(result):
    raise AssertionError("桥不得调用 backend._emit")


def _cmd_text(args):
    raise AssertionError("桥不得调用 backend._cmd_text")


def build_text_argv(chat_id, markdown, text, idempotency_key):
    _rec("build", chat_id=chat_id, markdown=markdown, text=text,
         idempotency_key=idempotency_key)
    if CFG.get("build_raises_sentinel"):
        raise RuntimeError(SENTINEL)
    if CFG.get("build_raises"):
        raise SystemExit(CFG.get("build_message", "build refused"))
    return ["fake-cli", "--chat-id", chat_id, "--text", text]


if CFG.get("supports_card"):
    def build_card_argv(chat_id, card, idempotency_key):
        if CFG.get("truncate_card"):
            card["elements"][0]["text"]["content"] = card["elements"][0]["text"]["content"][:5]
        _rec("build-card", chat_id=chat_id, card=card, idempotency_key=idempotency_key)
        return ["fake-cli", "--content", json.dumps(card, ensure_ascii=False)]


def default_runner(argv):
    _rec("runner", argv=argv, flag=os.environ.get("HIL_ALLOW_SEND"))
    if CFG.get("runner_raises_sentinel"):
        raise RuntimeError(SENTINEL)
    if CFG.get("runner_raises_keyboard"):
        raise KeyboardInterrupt()
    if CFG.get("runner_raises_systemexit"):
        raise SystemExit(2)
    if CFG.get("runner_raises_error"):
        detail = CFG.get("runner_error", "boom")
        if CFG.get("runner_error_includes_input"):
            detail = detail + " " + " ".join(str(part) for part in argv) + " HIL_ALLOW_SEND=1"
        raise RuntimeError(detail)
    return {"returncode": CFG.get("returncode", 0),
            "stdout": CFG.get("stdout", __INNER_OK__),
            "stderr": ""}


def dispatch(argv, commit, runner=None):
    _rec("dispatch", commit=bool(commit), flag=os.environ.get("HIL_ALLOW_SEND"))
    if CFG.get("mutate_card_dispatch") and "--content" in argv:
        argv[argv.index("--content") + 1] = '{}'
    if CFG.get("card_refused") and "--content" in argv:
        raise SystemExit("card-only preflight refused")
    if CFG.get("card_crashed") and "--content" in argv:
        raise RuntimeError("card-only unexpected crash")
    if runner is None:
        runner = default_runner
    if CFG.get("dispatch_raises_sentinel"):
        raise RuntimeError(SENTINEL)
    if CFG.get("prints_noise"):
        print("noise from backend", argv)
        print("noise to stderr", file=sys.stderr)
    if not commit:
        if CFG.get("dry_run_calls_runner"):
            runner(argv)
        if CFG.get("dry_run_swallows_runner"):
            try:
                runner(argv)
            except BaseException:
                pass
        return {"mode": "dry-run", "sent": False, "argv": argv}
    if CFG.get("success_without_runner"):
        return {"mode": "commit", "sent": True, "returncode": 0, "stdout": __INNER_OK__}
    if CFG.get("miss_flag") and os.environ.get("HIL_ALLOW_SEND") != "1":
        raise SystemExit("拒绝发送：缺第二把钥匙。")
    if CFG.get("raise_before_runner"):
        raise SystemExit(CFG.get("raise_message", "preflight refused"))
    result = runner(argv)
    if CFG.get("call_twice"):
        try:
            runner(argv)
        except BaseException:
            pass
    if CFG.get("raise_after_runner"):
        raise SystemExit(2)
    receipt = {"mode": CFG.get("result_mode", "commit"),
               "sent": CFG.get("result_sent", True), **result}
    if "payloadTruncated" in CFG:
        receipt["payloadTruncated"] = CFG["payloadTruncated"]
    return receipt
'''


@contextlib.contextmanager
def env_flag(value):
    """临时设置/清除第二把钥匙，退出时恢复原值（本桥自己不读也不改它）。"""
    saved = os.environ.get("HIL_ALLOW_SEND")
    if value is None:
        os.environ.pop("HIL_ALLOW_SEND", None)
    else:
        os.environ["HIL_ALLOW_SEND"] = value
    try:
        yield
    finally:
        if saved is None:
            os.environ.pop("HIL_ALLOW_SEND", None)
        else:
            os.environ["HIL_ALLOW_SEND"] = saved


def notifier_accepts(raw):
    """复刻 question-notifier.mjs 的 parseReceipt 判据（只读口径，不 import 它）。"""
    try:
        outer = json.loads(raw)
    except ValueError:
        return False, None
    if not isinstance(outer, dict) or outer.get("mode") != "commit" or outer.get("sent") is not True:
        return False, None
    if not isinstance(outer.get("returncode"), int) or isinstance(outer.get("returncode"), bool):
        return False, None
    if outer.get("returncode") != 0 or not isinstance(outer.get("stdout"), str) or not outer["stdout"].strip():
        return False, None
    try:
        inner = json.loads(outer["stdout"])
    except ValueError:
        return False, None
    if not isinstance(inner, dict) or inner.get("ok") is not True:
        return False, None
    data = inner.get("data")
    if not isinstance(data, dict) or not isinstance(data.get("message_id"), str) or not data["message_id"].strip():
        return False, None
    return True, data["message_id"]


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="bridge-tests-")
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name)
        self.log = self.dir / "calls.jsonl"
        self._seq = 0

    # ---- 夹具 -----------------------------------------------------------

    def make_backend(self, **cfg):
        self._seq += 1
        path = self.dir / f"fake_backend_{self._seq}.py"
        source = (BACKEND_TEMPLATE
                  .replace("__LOG__", repr(str(self.log)))
                  .replace("__CFG__", repr(cfg))
                  .replace("__INNER_OK__", repr(INNER_OK)))
        path.write_text(source, encoding="utf-8")
        return path

    def records(self):
        if not self.log.is_file():
            return []
        return [json.loads(line) for line in self.log.read_text(encoding="utf-8").splitlines() if line.strip()]

    def kinds(self):
        return [item["kind"] for item in self.records()]

    def run_inproc(self, backend_path, *extra, text=SAMPLE_TEXT):
        argv = ["--sender-script", str(backend_path), "--chat-id", CHAT, *extra, text]
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(io.StringIO()):
            rc = bridge.main(argv)
        return rc, buf.getvalue()

    def run_inproc_full(self, backend_path, *extra, text=SAMPLE_TEXT):
        argv = ["--sender-script", str(backend_path), "--chat-id", CHAT, *extra, text]
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            rc = bridge.main(argv)
        return rc, out.getvalue(), err.getvalue()

    def run_cli(self, backend_path, *extra, text=SAMPLE_TEXT, flag="1"):
        argv = [PYTHON, "-X", "utf8", "-B", str(BRIDGE_PATH),
                "--sender-script", str(backend_path), "--chat-id", CHAT, *extra, text]
        env = {key: value for key, value in os.environ.items() if key != "HIL_ALLOW_SEND"}
        if flag is not None:
            env["HIL_ALLOW_SEND"] = flag
        return subprocess.run(argv, capture_output=True, text=True, encoding="utf-8", env=env)

    @staticmethod
    def payload(raw):
        return json.loads(raw)

    def test_reported_payload_truncation_overrides_success_receipt(self):
        backend = self.make_backend(payloadTruncated=True)
        proc = self.run_cli(backend, "--commit")
        self.assertNotEqual(0, proc.returncode)
        payload = self.payload(proc.stdout)
        self.assertEqual("unknown", payload["state"])
        self.assertTrue(payload["payloadTruncated"])
        self.assertEqual("PAYLOAD_TRUNCATED", payload["error"]["code"])
        self.assertFalse(notifier_accepts(proc.stdout)[0])
        self.assertEqual(1, self.kinds().count("runner"))

    def test_payload_truncation_flag_false_preserves_strict_success(self):
        backend = self.make_backend(payloadTruncated=False)
        proc = self.run_cli(backend, "--commit")
        self.assertEqual(0, proc.returncode)
        self.assertTrue(notifier_accepts(proc.stdout)[0])

    def test_payload_truncation_malformed_flag_is_unknown(self):
        for value in ("true", "false", 0, None):
            with self.subTest(value=value):
                backend = self.make_backend(payloadTruncated=value)
                proc = self.run_cli(backend, "--commit")
                self.assertNotEqual(0, proc.returncode)
                payload = self.payload(proc.stdout)
                self.assertEqual("PAYLOAD_TRUNCATION_INVALID", payload["error"]["code"])
                self.assertNotIn("payloadTruncated", payload)

    def test_card_duplicate_json_keys_cannot_pass_integrity_check(self):
        card = {"elements": [{"text": {"content": "完整🙂"}}]}
        expected = json.dumps(card, ensure_ascii=False, sort_keys=True)
        normal = json.dumps(card, ensure_ascii=False, indent=2)
        self.assertTrue(bridge._card_payload_matches(["fake", "--content", normal], expected))
        ambiguous = '{"elements": [],' + normal.lstrip()[1:]
        self.assertFalse(bridge._card_payload_matches(["fake", "--content", ambiguous], expected))
        nested = normal.replace('"content":', '"content": "被替换", "content":')
        self.assertFalse(bridge._card_payload_matches(["fake", "--content", nested], expected))

    def test_card_dispatch_payload_mutation_never_reaches_real_runner(self):
        backend = self.make_backend(supports_card=True, mutate_card_dispatch=True)
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertNotEqual(0, proc.returncode)
        self.assertFalse(self.payload(proc.stdout)["attempted"])
        self.assertFalse(self.payload(proc.stdout)["text_fallback_attempted"])
        self.assertNotIn("runner", self.kinds())
        self.assertNotIn("build", self.kinds())

    def test_card_builder_truncation_is_rejected_before_dispatch(self):
        backend = self.make_backend(supports_card=True, truncate_card=True)
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertEqual(2, proc.returncode)
        payload = self.payload(proc.stdout)
        self.assertEqual("CARD_PAYLOAD_CHANGED", payload["error"]["code"])
        self.assertEqual("not-attempted", payload["state"])
        self.assertFalse(payload["text_fallback_attempted"])
        self.assertNotIn("runner", self.kinds())
        self.assertNotIn("dispatch", self.kinds())
        self.assertNotIn("build", self.kinds())

    def test_card_full_payload_no_approval_actions(self):
        backend = self.make_backend(supports_card=True)
        proc = self.run_cli(backend, "--message-format", "card", "--commit")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertTrue(notifier_accepts(proc.stdout)[0])
        builds = [r for r in self.records() if r["kind"] == "build-card"]
        self.assertEqual(1, len(builds))
        card = builds[0]["card"]
        self.assertEqual(SAMPLE_TEXT, card["elements"][0]["text"]["content"])
        self.assertEqual("plain_text", card["elements"][0]["text"]["tag"])
        self.assertTrue(all(e["tag"] != "action" for e in card["elements"]))
        self.assertEqual(1, self.kinds().count("runner"))
        self.assertNotIn("build", self.kinds())

    def test_card_missing_interface_is_refused_without_text_fallback(self):
        backend = self.make_backend()
        rc, raw = self.run_inproc(backend, "--message-format", "card", "--commit")
        self.assertEqual(2, rc)
        self.assertEqual("not-attempted", self.payload(raw)["state"])
        self.assertNotIn("runner", self.kinds())
        self.assertNotIn("build", self.kinds())

    def test_card_dry_run_never_enters_runner(self):
        backend = self.make_backend(supports_card=True)
        rc, raw = self.run_inproc(backend, "--message-format", "card")
        self.assertEqual(0, rc)
        self.assertEqual("dry-run", self.payload(raw)["mode"])
        self.assertNotIn("runner", self.kinds())
        self.assertEqual(1, self.kinds().count("build-card"))

    def test_card_runner_error_stays_unknown_and_never_falls_back(self):
        backend = self.make_backend(supports_card=True, runner_raises_systemexit=True)
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertEqual(3, proc.returncode)
        self.assertEqual("unknown", self.payload(proc.stdout)["state"])
        self.assertTrue(self.payload(proc.stdout)["attempted"])
        self.assertEqual(1, self.kinds().count("runner"))
        self.assertNotIn("build", self.kinds())

    def test_card_unsent_fallback_preserves_full_ordered_text_once(self):
        backend = self.make_backend(supports_card=True, card_refused=True)
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertTrue(notifier_accepts(proc.stdout)[0])
        self.assertEqual(2, self.kinds().count("dispatch"))
        self.assertEqual(1, self.kinds().count("build-card"))
        self.assertEqual(1, self.kinds().count("build"))
        self.assertEqual(1, self.kinds().count("runner"))
        self.assertEqual(SAMPLE_TEXT, next(r for r in self.records() if r["kind"] == "build")["text"])

    def test_card_refusal_without_optin_never_falls_back(self):
        backend = self.make_backend(supports_card=True, card_refused=True)
        rc, raw = self.run_inproc(backend, "--message-format", "card", "--commit")
        self.assertEqual(2, rc)
        self.assertNotIn("build", self.kinds())
        self.assertNotIn("runner", self.kinds())

    def test_card_fallback_cannot_loop_after_second_refusal(self):
        backend = self.make_backend(supports_card=True, card_refused=True, raise_before_runner=True)
        rc, raw = self.run_inproc(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertEqual(2, rc)
        self.assertEqual(2, self.kinds().count("dispatch"))
        self.assertEqual(1, self.kinds().count("build"))
        self.assertNotIn("runner", self.kinds())

    def test_card_missing_mid_cannot_trigger_text_even_with_optin(self):
        backend = self.make_backend(supports_card=True, stdout='{"ok":true,"data":{}}')
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertNotEqual(0, proc.returncode)
        self.assertEqual("unknown", self.payload(proc.stdout)["state"])
        self.assertEqual(1, self.kinds().count("runner"))
        self.assertNotIn("build", self.kinds())

    def test_card_unexpected_exception_cannot_trigger_text(self):
        backend = self.make_backend(supports_card=True, card_crashed=True)
        rc, raw = self.run_inproc(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertNotEqual(0, rc)
        self.assertNotIn("build", self.kinds())
        self.assertNotIn("runner", self.kinds())

    def test_card_dry_run_with_fallback_optin_still_never_sends(self):
        backend = self.make_backend(supports_card=True, card_refused=True)
        rc, raw = self.run_inproc(backend, "--message-format", "card", "--fallback-text-on-unsent")
        self.assertNotEqual(0, rc)
        self.assertFalse(self.payload(raw)["text_fallback_attempted"])
        self.assertNotIn("build", self.kinds())
        self.assertNotIn("runner", self.kinds())

    def test_card_nonzero_result_with_optin_is_unknown_not_unsent(self):
        backend = self.make_backend(supports_card=True, returncode=2)
        proc = self.run_cli(backend, "--message-format", "card", "--fallback-text-on-unsent", "--commit")
        self.assertNotEqual(0, proc.returncode)
        payload = self.payload(proc.stdout)
        self.assertEqual("unknown", payload["state"])
        self.assertFalse(payload["text_fallback_attempted"])
        self.assertEqual("card", payload["last_format"])
        self.assertEqual(1, self.kinds().count("runner"))
        self.assertNotIn("build", self.kinds())

    def test_text_mode_rejects_fallback_before_backend_import(self):
        backend = self.make_backend()
        rc, raw = self.run_inproc(backend, "--fallback-text-on-unsent", "--commit")
        self.assertEqual(2, rc)
        self.assertEqual([], self.records())

    # ---- 正例：完整 text 首发 --------------------------------------------

    def test_cli_commit_success_is_single_json_notifier_can_parse(self):
        backend = self.make_backend()
        proc = self.run_cli(backend, "--commit")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        lines = [line for line in proc.stdout.splitlines() if line.strip()]
        self.assertEqual(len(lines), 1, "stdout 必须只有一条 JSON，不得混人话")
        ok, message_id = notifier_accepts(proc.stdout.strip())
        self.assertTrue(ok, proc.stdout)
        self.assertEqual(message_id, "om_fake_0001")
        payload = self.payload(proc.stdout)
        self.assertEqual(payload["mode"], "commit")
        self.assertIs(payload["sent"], True)
        self.assertEqual(payload["returncode"], 0)
        self.assertIs(payload["attempted"], True)
        self.assertEqual(payload["phase"], "runner")
        self.assertNotIn("argv", payload)
        self.assertNotIn(CHAT, proc.stdout)

    def test_full_multiline_text_reaches_builder_verbatim(self):
        backend = self.make_backend()
        proc = self.run_cli(backend, "--commit")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        build = [item for item in self.records() if item["kind"] == "build"]
        self.assertEqual(len(build), 1)
        self.assertEqual(build[0]["text"], SAMPLE_TEXT, "完整原文必须逐字到达 builder，不 strip/不截断")
        self.assertEqual(build[0]["chat_id"], CHAT)
        self.assertIsNone(build[0]["markdown"], "本桥只发 text，不传 markdown")
        self.assertIsNone(build[0]["idempotency_key"], "本桥不加幂等键")
        runner = [item for item in self.records() if item["kind"] == "runner"]
        self.assertEqual(len(runner), 1)
        self.assertEqual(runner[0]["argv"][-1], SAMPLE_TEXT)

    def test_backend_emit_is_never_called(self):
        backend = self.make_backend()
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 0, raw)
        # 假 backend 的 _emit/_cmd_text 一旦被调用就抛 AssertionError；能走到这里即可证明未调用。
        self.assertEqual(self.kinds(), ["import", "build", "dispatch", "runner"])

    def test_cli_argparse_error_does_not_echo_input(self):
        backend = self.make_backend()
        proc = self.run_cli(backend, "--commit", "--evil-SECRET_SENTINEL_XYZ")
        self.assertEqual(proc.returncode, 2, proc.stderr)
        lines = [line for line in proc.stdout.splitlines() if line.strip()]
        self.assertEqual(len(lines), 1, "解析失败也必须只输出一条 JSON")
        payload = self.payload(proc.stdout)
        self.assertIs(payload["sent"], False)
        self.assertEqual(payload["error"]["code"], "ARGV_INVALID")
        self.assertNotIn("SECRET_SENTINEL_XYZ", proc.stderr, "argparse 不得回显未知参数原文")
        self.assertNotIn(CHAT, proc.stderr, "argparse 不得回显 chat-id")
        self.assertNotIn("完整问题", proc.stderr, "argparse 不得回显正文")
        self.assertEqual(self.kinds(), [], "解析失败不得装载 backend（0 import / 0 runner）")

    def test_help_prints_static_usage_and_exits_zero(self):
        buf, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(err):
            rc = bridge.main(["--help"])
        self.assertEqual(rc, 0)
        self.assertIn("usage:", buf.getvalue())
        self.assertIn("--sender-script", buf.getvalue())
        self.assertNotIn("SECRET", buf.getvalue())

    # ---- dry-run ---------------------------------------------------------

    def test_dry_run_never_calls_runner_and_keeps_json_only(self):
        backend = self.make_backend()
        with env_flag(None):
            proc = self.run_cli(backend)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        payload = self.payload(proc.stdout)
        self.assertEqual(payload["mode"], "dry-run")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False)
        self.assertEqual(payload["phase"], "pre-flight")
        self.assertEqual(payload["state"], "not-attempted")
        self.assertNotIn("runner", self.kinds())
        self.assertNotIn("argv", payload)

    def test_dry_run_calling_runner_is_blocked_before_real_runner(self):
        backend = self.make_backend(dry_run_calls_runner=True)
        rc, raw = self.run_inproc(backend)
        payload = self.payload(raw)
        self.assertEqual(rc, 3, "dry-run 里 backend 调 runner 必须非 0 退出")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False, "被本桥拦下的预览调用不算真实发送尝试")
        self.assertEqual(payload["phase"], "pre-flight")
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["error"]["code"], "BACKEND_DRY_RUN_SENT")
        self.assertEqual(self.kinds().count("runner"), 0, "真实 default_runner 必须 0 次")

    def test_dry_run_backend_swallowing_block_is_not_success(self):
        backend = self.make_backend(dry_run_swallows_runner=True)
        rc, raw = self.run_inproc(backend)
        payload = self.payload(raw)
        self.assertEqual(rc, 3, "backend 吞掉拦截异常并伪造 dry-run 成功也不行")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False)
        self.assertEqual(payload["mode"], "unknown")
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["error"]["code"], "BACKEND_DRY_RUN_SENT")
        self.assertEqual(self.kinds().count("runner"), 0, "真实 default_runner 必须 0 次")

    # ---- pre-flight 拒绝（0 次 runner） vs 已尝试 unknown ------------------

    def test_missing_second_key_is_preflight_refused_before_runner(self):
        backend = self.make_backend(miss_flag=True)
        with env_flag(None):
            proc = self.run_cli(backend, "--commit", flag=None)
        self.assertEqual(proc.returncode, 2, proc.stderr)
        payload = self.payload(proc.stdout)
        self.assertEqual(payload["mode"], "refused")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False)
        self.assertEqual(payload["phase"], "pre-flight")
        self.assertEqual(payload["state"], "not-attempted")
        self.assertEqual(payload["error"]["code"], "PREFLIGHT_REFUSED")
        self.assertNotIn("runner", self.kinds(), "pre-flight 拒绝不得触 runner")
        self.assertIsNone(os.environ.get("HIL_ALLOW_SEND"), "桥不得自动打开第二把钥匙")

    def test_empty_text_is_refused_without_touching_backend(self):
        backend = self.make_backend()
        rc, raw = self.run_inproc(backend, "--commit", text="")
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(raw)["error"]["code"], "TEXT_EMPTY")
        self.assertEqual(self.records(), [], "参数拒绝不得装载/调用 backend")

    def test_nul_text_is_refused(self):
        backend = self.make_backend()
        rc, raw = self.run_inproc(backend, "--commit", text="a\0b")
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(raw)["error"]["code"], "TEXT_HAS_NUL")
        self.assertEqual(self.records(), [])

    def test_relative_or_missing_sender_script_is_refused(self):
        backend = self.make_backend()
        relative = ["--sender-script", "tools/does_not_exist.py", "--chat-id", CHAT, "--commit", SAMPLE_TEXT]
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(io.StringIO()):
            rc = bridge.main(relative)
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(buf.getvalue())["error"]["code"], "SENDER_SCRIPT_NOT_ABSOLUTE")

        missing = ["--sender-script", str(self.dir / "gone.py"), "--chat-id", CHAT, "--commit", SAMPLE_TEXT]
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(io.StringIO()):
            rc = bridge.main(missing)
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(buf.getvalue())["error"]["code"], "SENDER_SCRIPT_MISSING")
        self.assertEqual(self.records(), [])

    def test_backend_interface_missing_or_mismatched_is_preflight_refused(self):
        missing = self.dir / "missing_interface.py"
        missing.write_text("def dispatch(argv, commit, runner=None):\n    return {}\n", encoding="utf-8")
        rc, raw = self.run_inproc(missing, "--commit")
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(raw)["error"]["code"], "BACKEND_INTERFACE_MISSING")
        self.assertIs(self.payload(raw)["attempted"], False)

        mismatched = self.dir / "mismatched_interface.py"
        mismatched.write_text(
            "def build_text_argv(chat_id, markdown, text, idempotency_key):\n"
            "    return ['x']\n"
            "def default_runner(argv):\n"
            "    return {}\n"
            "def dispatch(argv, commit):\n"      # 不接受 runner=
            "    return {}\n",
            encoding="utf-8")
        rc, raw = self.run_inproc(mismatched, "--commit")
        self.assertEqual(rc, 2)
        self.assertEqual(self.payload(raw)["error"]["code"], "BACKEND_INTERFACE_MISMATCH")

    def test_backend_import_failure_is_unknown_not_unsent(self):
        broken = self.dir / "broken_backend.py"
        broken.write_text("raise RuntimeError('import boom')\n", encoding="utf-8")
        rc, raw = self.run_inproc(broken, "--commit")
        payload = self.payload(raw)
        self.assertEqual(rc, 3)
        self.assertEqual(payload["mode"], "unknown")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False)
        self.assertEqual(payload["phase"], "load")
        self.assertEqual(payload["state"], "unknown", "import 失败不得宣称未发")
        self.assertEqual(payload["error"]["code"], "BACKEND_LOAD_FAILED")

    def test_runner_systemexit_after_entry_is_unknown_not_unsent(self):
        backend = self.make_backend(runner_raises_systemexit=True)
        proc = self.run_cli(backend, "--commit")
        payload = self.payload(proc.stdout)
        self.assertEqual(proc.returncode, 3, "runner 已进入 ⇒ 不能因 exit 2 认未发")
        self.assertIs(payload["attempted"], True)
        self.assertEqual(payload["phase"], "runner")
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["error"]["code"], "RUNNER_ATTEMPTED_UNKNOWN")
        self.assertEqual(self.kinds().count("runner"), 1)

    def test_runner_exception_is_unknown_and_not_retried(self):
        backend = self.make_backend(runner_raises_error=True)
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 3)
        payload = self.payload(raw)
        self.assertIs(payload["attempted"], True)
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(self.kinds().count("runner"), 1, "不得自动重试")

    def test_keyboardinterrupt_propagates_without_success_json(self):
        backend = self.make_backend(runner_raises_keyboard=True)
        argv = ["--sender-script", str(backend), "--chat-id", CHAT, "--commit", SAMPLE_TEXT]
        buf = io.StringIO()
        with self.assertRaises(KeyboardInterrupt):
            with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(io.StringIO()):
                bridge.main(argv)
        self.assertEqual(buf.getvalue(), "", "中断时缺 stdout 不能被读成成功")
        self.assertEqual(self.kinds().count("runner"), 1)

    # ---- exactly-1-runner 与可信 source 字段 -----------------------------

    def test_success_shape_without_runner_call_is_not_success(self):
        backend = self.make_backend(success_without_runner=True)
        proc = self.run_cli(backend, "--commit")
        payload = self.payload(proc.stdout)
        self.assertEqual(proc.returncode, 3, "0 次 runner 即使回成功形状也不能 exit 0")
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], False)
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["error"]["code"], "BACKEND_RUNNER_NOT_CALLED")
        self.assertNotIn("runner", self.kinds())

    def test_runner_called_twice_blocks_second_real_call(self):
        backend = self.make_backend(call_twice=True)
        proc = self.run_cli(backend, "--commit")
        payload = self.payload(proc.stdout)
        self.assertEqual(proc.returncode, 3)
        self.assertIs(payload["sent"], False)
        self.assertIs(payload["attempted"], True, "首 attempt 已发生 ⇒ 不是 pre-flight")
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["error"]["code"], "BACKEND_RUNNER_OVER_CALLED")
        self.assertEqual(self.kinds().count("runner"), 1, "真实 default_runner 最多进入一次")

    # ---- 严格内外层 / 不伪造 ---------------------------------------------

    def test_nonzero_returncode_is_not_verified(self):
        backend = self.make_backend(returncode=2)
        proc = self.run_cli(backend, "--commit")
        payload = self.payload(proc.stdout)
        self.assertEqual(proc.returncode, 1)
        self.assertEqual(payload["mode"], "commit")
        self.assertIs(payload["sent"], False)
        self.assertEqual(payload["state"], "unknown")
        self.assertEqual(payload["returncode"], 2)
        self.assertEqual(payload["error"]["code"], "SEND_NOT_VERIFIED")
        self.assertNotIn("stdout", payload, "失败路径不回显原始 stdout")
        self.assertEqual(len(payload["stdout_sha256"]), 64)

    def test_inner_ok_false_is_not_verified(self):
        backend = self.make_backend(stdout='{"ok": false, "data": {"message_id": "om_x"}}')
        rc, raw = self.run_inproc(backend, "--commit")
        payload = self.payload(raw)
        self.assertEqual(rc, 1)
        self.assertIs(payload["sent"], False)
        self.assertEqual(payload["error"]["code"], "INNER_RECEIPT_INVALID")

    def test_inner_missing_message_id_is_not_verified(self):
        backend = self.make_backend(stdout='{"ok": true, "data": {}}')
        rc, raw = self.run_inproc(backend, "--commit")
        payload = self.payload(raw)
        self.assertEqual(rc, 1)
        self.assertIs(payload["sent"], False)
        self.assertEqual(payload["error"]["code"], "INNER_RECEIPT_INVALID")
        self.assertNotIn("message_id", payload)

    def test_truncated_inner_json_is_not_verified(self):
        backend = self.make_backend(stdout='{"ok": true, "data": {"message_id"')
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 1)
        self.assertEqual(self.payload(raw)["error"]["code"], "INNER_RECEIPT_INVALID")

    def test_returncode_false_is_not_treated_as_zero(self):
        backend = self.make_backend(returncode=False)
        rc, raw = self.run_inproc(backend, "--commit")
        payload = self.payload(raw)
        self.assertEqual(rc, 3)
        self.assertIs(payload["sent"], False)
        self.assertEqual(payload["error"]["code"], "BACKEND_COMMIT_SHAPE")

    def test_sent_not_strict_true_is_unknown(self):
        backend = self.make_backend(result_sent=1)
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 3)
        self.assertEqual(self.payload(raw)["error"]["code"], "BACKEND_COMMIT_SHAPE")

    def test_stdout_not_string_is_unknown(self):
        backend = self.make_backend(stdout={"ok": True, "data": {"message_id": "om_x"}})
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 3)
        self.assertEqual(self.payload(raw)["error"]["code"], "BACKEND_STDOUT_NOT_STRING")

    # ---- 不泄露 ---------------------------------------------------------

    def test_error_text_does_not_echo_backend_exception_details(self):
        backend = self.make_backend(runner_raises_error=True, runner_error_includes_input=True)
        proc = self.run_cli(backend, "--commit")
        self.assertEqual(proc.returncode, 3, proc.stderr)
        self.assertNotIn(CHAT, proc.stdout, "不得回显完整 chat-id")
        self.assertNotIn("完整问题", proc.stdout, "不得回显正文")
        self.assertNotIn("HIL_ALLOW_SEND=1", proc.stdout, "不得回显凭据样式")
        self.assertNotIn("fake-cli", proc.stdout, "不得回显后端 argv")
        self.assertIn("RuntimeError", proc.stdout, "只允许稳定异常类型名")
        self.assertNotIn("argv", self.payload(proc.stdout))

    def test_backend_exception_sentinels_never_reach_stdout_or_stderr(self):
        for flag in ("import_raises_sentinel", "build_raises_sentinel",
                     "dispatch_raises_sentinel", "runner_raises_sentinel"):
            with self.subTest(flag=flag):
                if self.log.exists():
                    self.log.unlink()
                backend = self.make_backend(**{flag: True})
                rc, raw, err = self.run_inproc_full(backend, "--commit")
                self.assertNotEqual(rc, 0, flag)
                payload = self.payload(raw)
                self.assertIs(payload["sent"], False, flag)
                self.assertNotIn("SECRET_SENTINEL_XYZ", raw, "后端异常文本不得进 stdout")
                self.assertNotIn("SECRET_SENTINEL_XYZ", err, "后端异常文本不得进 stderr")
                self.assertNotIn(CHAT, raw, flag)

    def test_backend_import_reconfigure_streams_is_tolerated(self):
        backend = self.make_backend(reconfigure_streams=True)
        rc, raw = self.run_inproc(backend, "--commit")
        self.assertEqual(rc, 0, raw)
        self.assertIs(self.payload(raw)["sent"], True)

    def test_backend_prints_do_not_pollute_stdout(self):
        backend = self.make_backend(prints_noise=True)
        rc, raw, err = self.run_inproc_full(backend, "--commit")
        self.assertEqual(rc, 0, raw)
        self.assertTrue(notifier_accepts(raw)[0], raw)
        self.assertNotIn("noise", raw, "后端意外 print 不得污染 stdout")
        self.assertNotIn("noise", err, "后端意外 print 不得外泄到 stderr")

    def test_env_flag_is_not_mutated_by_bridge(self):
        backend = self.make_backend()
        with env_flag("1"):
            rc, _ = self.run_inproc(backend, "--commit")
            self.assertEqual(rc, 0)
            self.assertEqual(os.environ.get("HIL_ALLOW_SEND"), "1", "桥不得自动改/删 flag")
        with env_flag(None):
            rc, _ = self.run_inproc(backend)
            self.assertEqual(rc, 0)
            self.assertIsNone(os.environ.get("HIL_ALLOW_SEND"))


class ReceiptEncodingTests(unittest.TestCase):
    def test_wire_json_is_utf8_safe_independent_of_stream_encoding(self):
        for encoding in ("cp936", "utf-8", "ascii"):
            for message in ("内容被截断", "内容被截断🙂"):
                with self.subTest(encoding=encoding, message=message):
                    raw = io.BytesIO()
                    stream = io.TextIOWrapper(raw, encoding=encoding, write_through=True)
                    payload = {"payloadTruncated": True, "error": {"message": message}}
                    self.assertEqual(bridge._emit(stream, payload, 3), 3)
                    wire = raw.getvalue()
                    self.assertTrue(wire.isascii())
                    self.assertEqual(json.loads(wire.decode("utf-8")), payload)
                    stream.detach()


if __name__ == "__main__":
    unittest.main()
