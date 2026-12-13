# GENERATED-BY: r95 压缩闭环子会话（DSH agent，2026-12-04 +08:00）
# LAST-EDIT: 2026-12-04 +08:00
# CUMULATIVE-DELTA: 首版。补「Host 签出的 HMAC 在 Python 侧真的验过」这条跨语言接缝：
#   `HostKeyVerifier`（两把不同域密钥 + summary 产物字节）、CLI `--compaction-policy required`
#   以及「finish → 待压缩 → 宿主 ack → 下一轮 begin」的完整闭环与全部拒绝分支。
# PURPOSE: 让「压缩确认」不是「写个布尔就解锁」：核验器缺失 / 密钥同域 / hmac 不符 /
#          产物字节不符 / 覆盖别的会话 / 重放同一 nonce 都必须保持 pending 或如实重放。
# ORIGIN: kernel/adapters/dsh-source/dsh-work-round/core.mjs 的 buildAttestation / signHostAttestedEntry
#         （canonical JSON + HMAC-SHA256(utf8(secret), body-without-hmac)）与
#         框架预期 §15.9.3/§15.9.4（宿主写可信压缩回执才能解除待整理）。
# ⛔ 不读真实密钥、不连远端、不写真实工作区：全部在 tempfile 里造合成证据，密钥是本次测试生成的。
from __future__ import annotations

import contextlib
import hashlib
import hmac
import io
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch import work_round as wr  # noqa: E402
from kernel.autoresearch.runtime.store import canonical_json  # noqa: E402

SESSION = "session-r95"
OTHER = "session-r95-other"
EXP = "exp-r95"
LINE = "wl-r95"
#: 只在本次测试里生成的两把**不同域**密钥；⛔ 绝不复用任何真实 key。
ATTEST_KEY = "r95-attest-key-0123456789abcdef"
EVIDENCE_KEY = "r95-evidence-key-0123456789abcdef"


def sign(body, secret):
    """与 Host `core.mjs` 逐字节一致的签名：HMAC-SHA256(utf8(secret), canonical JSON of body)。"""
    return hmac.new(secret.strip().encode("utf-8"),
                    canonical_json(body).encode("utf-8"),
                    hashlib.sha256).hexdigest()


def ssha(text):
    return hashlib.sha256(str(text).encode("utf-8")).hexdigest()


def make_evidence(*, exp, round_id, session, criterion, call_id, path, sha256,
                  outcome="met", secret=EVIDENCE_KEY):
    body = {
        "protocol": wr.EVIDENCE_PROTOCOL,
        "attested_by": "dsh-host-plugin/work-round",
        "call_id": call_id,
        "exp": exp,
        "round_id": round_id,
        "session": session,
        "criterion": criterion,
        "path": path,
        "sha256": sha256,
        "outcome": outcome,
        "issued_at": "2026-12-04T00:00:00.000Z",
    }
    entry = {
        "criterion": criterion, "kind": "host_attested", "outcome": outcome,
        "call_id": call_id, "path": path, "sha256": sha256,
        "host_attested": dict(body, hmac=sign(body, secret)),
    }
    return entry


def make_attestation(*, round_id, session, summary_path, summary_text, scope="round",
                     covers=None, nonce=None, secret=ATTEST_KEY, outcome="compacted"):
    body = {
        "protocol": wr.COMPACTION_PROTOCOL,
        "attested_by": "dsh-host-plugin/work-round",
        "session": session,
        "scope": scope,
        "covers": list(covers if covers is not None else [round_id]),
        "round_id": round_id,
        "summary_sha256": ssha(summary_text),
        "summary_path": summary_path,
        "nonce": nonce or ("nonce-" + hashlib.sha256(
            f"{round_id}{scope}{summary_text}".encode("utf-8")).hexdigest()[:24]),
        "issued_at": "2026-12-04T00:00:00.000Z",
        "outcome": outcome,
    }
    return dict(body, hmac=sign(body, secret))


class Base(unittest.TestCase):
    """合成工作区：一个转移证据文件 + 一条既有执行记录（当执行锚点）。"""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.ws = Path(self._tmp.name)
        (self.ws / "evidence").mkdir()
        (self.ws / "evidence" / "paired.json").write_text(
            json.dumps({"call": "call-1", "result": "ok"}, ensure_ascii=False), encoding="utf-8")
        self.paired_rel = "evidence/paired.json"
        self.paired_sha = hashlib.sha256(
            (self.ws / self.paired_rel).read_bytes()).hexdigest()
        self.verifier = wr.HostKeyVerifier(
            evidence_key=EVIDENCE_KEY, attest_key=ATTEST_KEY, workspace=self.ws)

    def tearDown(self):
        self._tmp.cleanup()

    # -- 夹具 ---------------------------------------------------------------

    def rounds(self, *, policy="required"):
        return wr.WorkRounds(self.ws, compaction_policy=policy, host_verifier=self.verifier)

    def begin(self, rounds, *, exp=EXP, session=SESSION, workline=LINE, objective="闭环目标",
              criteria=("判据A",)):
        return rounds.begin(exp=exp, session=session, workline=workline,
                            objective=objective, criteria=list(criteria))

    def finish(self, rounds, round_id, *, session=SESSION, exp=EXP, summary="本轮做了 A，看到 B",
               verdict="success", evidence=None, **kwargs):
        if evidence is None:
            evidence = [make_evidence(
                exp=exp, round_id=round_id, session=session, criterion="c1",
                call_id="call-1", path=self.paired_rel, sha256=self.paired_sha)]
        return rounds.finish(exp=exp, round_id=round_id, session=session, verdict=verdict,
                             evidence=evidence, summary=summary, **kwargs)

    def write_summary(self, round_id, text="压缩产物：本轮新增区间的摘要"):
        rel = f"temp/work_round/{EXP}/{round_id}.summary.txt"
        path = self.ws / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return rel, text


class TestHostKeyVerifier(Base):
    def test_evidence_signature_is_really_checked(self):
        entry = make_evidence(exp=EXP, round_id="round-0123456789abcdef", session=SESSION,
                              criterion="c1", call_id="call-1", path=self.paired_rel,
                              sha256=self.paired_sha)
        verdict = self.verifier.verify("work_round_evidence", entry["host_attested"])
        self.assertTrue(verdict["verified"])
        self.assertEqual(verdict["session_id"], SESSION)
        self.assertEqual(verdict["trust"], "host-hmac")

        tampered = dict(entry["host_attested"])
        tampered["sha256"] = "0" * 64
        self.assertFalse(self.verifier.verify("work_round_evidence", tampered)["verified"])

    def test_evidence_with_wrong_key_is_rejected(self):
        entry = make_evidence(exp=EXP, round_id="round-0123456789abcdef", session=SESSION,
                              criterion="c1", call_id="call-1", path=self.paired_rel,
                              sha256=self.paired_sha, secret="another-evidence-key-0123456789")
        verdict = self.verifier.verify("work_round_evidence", entry["host_attested"])
        self.assertFalse(verdict["verified"])
        self.assertIn("hmac", verdict["reason"])

    def test_missing_key_fails_closed(self):
        verifier = wr.HostKeyVerifier(evidence_key=None, attest_key=None, workspace=self.ws,
                                      environ={})
        entry = make_evidence(exp=EXP, round_id="round-0123456789abcdef", session=SESSION,
                              criterion="c1", call_id="call-1", path=self.paired_rel,
                              sha256=self.paired_sha)
        verdict = verifier.verify("work_round_evidence", entry["host_attested"])
        self.assertFalse(verdict["verified"])
        self.assertIn(wr.EVIDENCE_KEY_ENV, verdict["reason"])
        # 没密钥时压缩确认同样 fail-closed（⛔ 没有 shape-only 旁路）
        rel, text = self.write_summary("round-0123456789abcdef")
        att = make_attestation(round_id="round-0123456789abcdef", session=SESSION,
                               summary_path=rel, summary_text=text)
        self.assertFalse(verifier.verify("work_round_compaction", att)["verified"])

    def test_short_key_and_same_secret_across_domains_are_rejected(self):
        short = wr.HostKeyVerifier(evidence_key="short", attest_key=ATTEST_KEY, workspace=self.ws)
        entry = make_evidence(exp=EXP, round_id="round-0123456789abcdef", session=SESSION,
                              criterion="c1", call_id="call-1", path=self.paired_rel,
                              sha256=self.paired_sha, secret="short")
        self.assertFalse(short.verify("work_round_evidence", entry["host_attested"])["verified"])

        same = wr.HostKeyVerifier(evidence_key=ATTEST_KEY, attest_key=ATTEST_KEY, workspace=self.ws)
        rel, text = self.write_summary("round-0123456789abcdef")
        att = make_attestation(round_id="round-0123456789abcdef", session=SESSION,
                               summary_path=rel, summary_text=text)
        verdict = same.verify("work_round_compaction", att)
        self.assertFalse(verdict["verified"])
        self.assertIn("不同", verdict["reason"])

    def test_compaction_attestation_requires_real_summary_bytes(self):
        round_id = "round-0123456789abcdef"
        rel, text = self.write_summary(round_id)
        att = make_attestation(round_id=round_id, session=SESSION, summary_path=rel,
                               summary_text=text)
        ok = self.verifier.verify("work_round_compaction", att)
        self.assertTrue(ok["verified"], ok)
        self.assertEqual(ok["summary_sha256"], ssha(text))

        # 文件字节被改：⛔ 不能靠「证词里的 sha 看起来对」就确认
        (self.ws / rel).write_text(text + "（被改写）", encoding="utf-8")
        changed = self.verifier.verify("work_round_compaction", att)
        self.assertFalse(changed["verified"])
        self.assertIn("字节 sha256", changed["reason"])

    def test_summary_path_must_stay_inside_workspace(self):
        outside = self.ws.parent / "outside-summary.txt"
        outside.write_text("外部", encoding="utf-8")
        self.addCleanup(lambda: outside.unlink(missing_ok=True))
        att = make_attestation(round_id="round-0123456789abcdef", session=SESSION,
                               summary_path="../outside-summary.txt", summary_text="外部")
        verdict = self.verifier.verify("work_round_compaction", att)
        self.assertFalse(verdict["verified"])
        self.assertIn("summary_path", verdict["reason"])


class TestPolicyRequiredClosedLoop(Base):
    def test_finish_enters_pending_and_blocks_next_begin_until_ack(self):
        rounds = self.rounds()
        first = self.begin(rounds)
        self.assertTrue(first["ok"])
        done = self.finish(rounds, first["round_id"])
        self.assertTrue(done["ok"], done)
        self.assertEqual(done["state"], "finished_awaiting_compaction")
        self.assertTrue(done["compaction"]["required"])
        self.assertTrue(done["compaction"]["pending"])
        request_id = done["compaction"]["request_id"]
        self.assertTrue(isinstance(request_id, str) and request_id)

        # ① begin 前查 pending：必须真的拒绝，且点名是哪一轮
        with self.assertRaises(wr.RuleError) as caught:
            self.begin(rounds)
        self.assertIn(first["round_id"], str(caught.exception))

        status = rounds.status(exp=EXP)
        self.assertEqual(len(status["pending_compaction"]), 1)
        self.assertFalse(status["can_begin_next"])
        self.assertEqual(status["rounds"][0]["compaction"]["request_id"], request_id)

        # ② 真实覆盖（证词 + 产物字节）→ ack
        rel, text = self.write_summary(first["round_id"])
        att = make_attestation(round_id=first["round_id"], session=SESSION,
                               summary_path=rel, summary_text=text)
        ack = rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att)
        self.assertTrue(ack["ok"], ack)
        self.assertTrue(ack["hmac_verified"])
        self.assertEqual(ack["trust"], "hmac")
        self.assertEqual(ack["acked"], [first["round_id"]])

        # ③ 同一份证词重放：幂等，不追加第二条 ack
        replay = rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att)
        self.assertTrue(replay["replayed"])
        self.assertTrue(replay["hmac_verified"])

        after = rounds.status(exp=EXP)
        self.assertTrue(after["can_begin_next"])
        self.assertEqual(after["pending_compaction"], [])
        self.assertEqual(after["rounds"][0]["compaction"]["ack_trust"], "hmac")

        # ④ 下一轮 begin 现在才允许
        second = self.begin(rounds, objective="第二轮目标", criteria=("判据B",))
        self.assertTrue(second["ok"])
        self.assertNotEqual(second["round_id"], first["round_id"])
        self.assertEqual(second["seq"], 2)

    def test_ack_without_host_signature_keeps_pending(self):
        rounds = self.rounds()
        first = self.begin(rounds)
        self.finish(rounds, first["round_id"])
        rel, text = self.write_summary(first["round_id"])
        # 用错域密钥签的证词：必须是「拒绝 + 保持 pending」，⛔ 不能顺手确认
        att = make_attestation(round_id=first["round_id"], session=SESSION, summary_path=rel,
                               summary_text=text, secret=EVIDENCE_KEY)
        with self.assertRaises(wr.RuleError):
            rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att)
        self.assertEqual(rounds.status(exp=EXP)["pending_compaction"][0]["round_id"],
                         first["round_id"])
        with self.assertRaises(wr.RuleError):
            self.begin(rounds)

    def test_ack_cannot_cover_another_session(self):
        rounds = self.rounds()
        mine = self.begin(rounds)
        self.finish(rounds, mine["round_id"])
        rel, text = self.write_summary(mine["round_id"])
        att = make_attestation(round_id=mine["round_id"], session=SESSION, summary_path=rel,
                               summary_text=text)
        with self.assertRaises(wr.RuleError):
            rounds.ack_compaction(exp=EXP, session=OTHER, attestation=dict(att, session=OTHER))
        self.assertEqual(rounds.status(exp=EXP)["pending_compaction"][0]["round_id"],
                         mine["round_id"])

    def test_overall_scope_ack_is_recorded_as_overall(self):
        rounds = self.rounds()
        first = self.begin(rounds)
        self.finish(rounds, first["round_id"])
        rel, text = self.write_summary(first["round_id"])
        att = make_attestation(round_id=first["round_id"], session=SESSION, summary_path=rel,
                               summary_text=text, scope="overall")
        ack = rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att, scope="overall")
        self.assertTrue(ack["ok"], ack)
        self.assertEqual(ack["scope"], "overall")
        self.assertEqual(rounds.status(exp=EXP)["rounds"][0]["compaction"]["ack_scope"], "overall")

    def test_cli_required_policy_round_trip(self):
        """真实 CLI：`--compaction-policy required` 才产生 pending，ack 后才允许下一轮。"""

        def run(argv, env=None):
            buffer = io.StringIO()
            previous = {key: os.environ.get(key) for key in
                        (wr.ATTEST_KEY_ENV, wr.EVIDENCE_KEY_ENV)}
            if env is not None:
                os.environ.update(env)
            try:
                with contextlib.redirect_stdout(buffer):
                    code = wr.main(argv)
            finally:
                for key, value in previous.items():
                    if value is None:
                        os.environ.pop(key, None)
                    else:
                        os.environ[key] = value
            return code, json.loads(buffer.getvalue())

        common = ["--workspace", str(self.ws), "--exp", EXP, "--session", SESSION,
                  "--compaction-policy", "required"]

        def argv_for(command, *rest):
            # argparse：子命令必须在最前，`--workspace/--exp/...` 是各子命令自己的参数。
            return [command, *common, *rest]

        code, begun = run(argv_for("begin", "--workline", LINE, "--objective", "CLI 闭环",
                                   "--criterion", "判据A"),
                          env={wr.ATTEST_KEY_ENV: ATTEST_KEY, wr.EVIDENCE_KEY_ENV: EVIDENCE_KEY})
        self.assertEqual(code, 0, begun)
        round_id = begun["round_id"]

        evidence_file = self.ws / "_evidence.json"
        evidence_file.write_text(json.dumps([make_evidence(
            exp=EXP, round_id=round_id, session=SESSION, criterion="c1", call_id="call-1",
            path=self.paired_rel, sha256=self.paired_sha)], ensure_ascii=False), encoding="utf-8")
        code, finished = run(argv_for("finish", "--round-id", round_id, "--verdict", "success",
                                      "--evidence", "@" + str(evidence_file),
                                      "--summary", "CLI：做了 A"),
                             env={wr.ATTEST_KEY_ENV: ATTEST_KEY, wr.EVIDENCE_KEY_ENV: EVIDENCE_KEY})
        self.assertEqual(code, 0, finished)
        self.assertEqual(finished["state"], "finished_awaiting_compaction")
        self.assertTrue(finished["compaction"]["pending"])

        # 没有 ack 时 CLI begin 必须 exit 9（规则拒绝），⛔ 不是 0
        code, refused = run(argv_for("begin", "--workline", LINE, "--objective", "第二轮",
                                     "--criterion", "判据B"),
                            env={wr.ATTEST_KEY_ENV: ATTEST_KEY, wr.EVIDENCE_KEY_ENV: EVIDENCE_KEY})
        self.assertEqual(code, 9, refused)
        self.assertIn(round_id, refused["error"])

        rel, text = self.write_summary(round_id)
        attestation_file = self.ws / "_attest.json"
        attestation_file.write_text(json.dumps(make_attestation(
            round_id=round_id, session=SESSION, summary_path=rel, summary_text=text),
            ensure_ascii=False), encoding="utf-8")
        code, acked = run(argv_for("ack-compaction", "--attestation", str(attestation_file),
                                   "--scope", "round", "--covers", round_id),
                          env={wr.ATTEST_KEY_ENV: ATTEST_KEY, wr.EVIDENCE_KEY_ENV: EVIDENCE_KEY})
        self.assertEqual(code, 0, acked)
        self.assertTrue(acked["hmac_verified"])

        code, second = run(argv_for("begin", "--workline", LINE, "--objective", "第二轮",
                                    "--criterion", "判据B"),
                           env={wr.ATTEST_KEY_ENV: ATTEST_KEY, wr.EVIDENCE_KEY_ENV: EVIDENCE_KEY})
        self.assertEqual(code, 0, second)
        self.assertEqual(second["seq"], 2)

    def test_cli_default_policy_is_unchanged(self):
        """默认（不带 --compaction-policy）仍是 none：finish 不产生待压缩，也不读任何密钥。"""
        rounds = wr.WorkRounds(self.ws)  # 默认 none + 无核验器
        first = self.begin(rounds)
        done = self.finish(rounds, first["round_id"], verdict="ended_unmet",
                           evidence=[{"criterion": "c1", "kind": "artifact",
                                      "path": self.paired_rel, "outcome": "inconclusive"}],
                           reason="本轮只做到了取证，目标未达成")
        self.assertFalse(done["compaction"]["required"])
        self.assertFalse(done["compaction"]["pending"])
        self.assertEqual(done["state"], "closed")
        self.assertTrue(self.begin(rounds, objective="第二轮", criteria=("判据B",))["ok"])


class TestOverallServiceUntouched(Base):
    def test_required_policy_needs_verifier_at_construction(self):
        with self.assertRaises(wr.InputError):
            wr.WorkRounds(self.ws, compaction_policy="required")

    def test_verifier_is_not_asked_when_policy_is_none(self):
        class Boom:
            def verify(self, kind, payload):  # pragma: no cover - 不应被调用
                raise AssertionError("policy=none 不该调用核验器")

        rounds = wr.WorkRounds(self.ws, host_verifier=Boom())
        first = self.begin(rounds)
        self.finish(rounds, first["round_id"],
                    evidence=[{"criterion": "c1", "kind": "artifact",
                               "path": self.paired_rel, "outcome": "inconclusive"}],
                    verdict="ended_unmet", reason="本轮只做到了取证")
        status = rounds.status(exp=EXP)
        self.assertFalse(status["rounds"][0]["compaction"]["required"])
        self.assertFalse(status["rounds"][0]["compaction"]["pending"])

    def test_ack_survives_reload(self):
        """宿主重载后仍凭持久状态恢复确认（⛔ 不是内存里的布尔）。"""
        rounds = self.rounds()
        first = self.begin(rounds)
        self.finish(rounds, first["round_id"])
        rel, text = self.write_summary(first["round_id"])
        att = make_attestation(round_id=first["round_id"], session=SESSION,
                               summary_path=rel, summary_text=text)
        rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att)

        reloaded = self.rounds()
        status = reloaded.status(exp=EXP)
        self.assertEqual(status["pending_compaction"], [])
        self.assertEqual(status["rounds"][0]["compaction"]["ack_trust"], "hmac")
        self.assertTrue(status["can_begin_next"])
        self.assertTrue(self.begin(reloaded, objective="重载后第二轮", criteria=("判据B",))["ok"])

    def test_ack_timestamp_is_recorded(self):
        rounds = self.rounds()
        first = self.begin(rounds)
        self.finish(rounds, first["round_id"])
        rel, text = self.write_summary(first["round_id"])
        att = make_attestation(round_id=first["round_id"], session=SESSION,
                               summary_path=rel, summary_text=text)
        before = time.time()
        rounds.ack_compaction(exp=EXP, session=SESSION, attestation=att)
        acked_at = rounds.status(exp=EXP)["rounds"][0]["compaction"]["acked_at"]
        self.assertIsInstance(acked_at, float)
        self.assertGreaterEqual(acked_at, before - 1.0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
