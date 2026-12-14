# GENERATED-BY: 通用 core 更新（六类工作与通用轮次）
# LAST-EDIT: 2026-12-04 +08:00（沿用 12-03 源规则）。移除任意 argv 执行通道后重写：执行锚点只
#            引用既有执行路径落库的记录，压缩默认不要求；夹具（宿主核验器 / 受控执行器）只在
#            本文件里，⛔ 不是生产实现。
# PURPOSE: 证明两层都只到机械层且拒绝路径真的拒绝：六类工作只决定成果标准不给权限；
#          轮次的串行、暂停不结轮、目标达成 vs 结束未达成、证据哈希与执行锚点、
#          默认不要求压缩 / 显式策略才要求、只读入口不建库、CLI 退出码 0/2/9。
# ORIGIN: 合成临时工作区夹具；⛔ 不含任何真实实验、机器、读数、渠道或比赛信息。
# CUMULATIVE-DELTA: 首版。`FixtureHostVerifier` / `FixtureExecutor` 是测试夹具：生产不注入
#          任何核验器或执行器 ⇒ host 证据、压缩确认、run_evidence 一律不通过（fail-closed）。
"""六类工作与通用轮次的针对性正负测试。

反证口径（不是「跑通就行」）：
1. 没有执行锚点时 `success` **必须**被拒 —— 自写测试日志 / 产物字节不能单独支撑成功；
2. 执行锚点只认既有执行路径落库的 `wf_runs`/`wf_finishes`：未结束 / 别人的 / 早于本轮的都拒；
3. `run_evidence()` 默认拒；只有注入受控执行器且它返回真实 run_id 才登记，⛔ 模块自己不执行；
4. 同一工作线未结束（含 paused）**必须**开不了新轮，数据库触发器也拦得住直接 INSERT；
5. 默认策略**不要求压缩**、finish 后立刻能开下一轮；只有显式 required + 宿主核验器才 pending；
6. 证据 sha 不符 / 空文件 / 路径逃逸 / 早于本轮开始，都进不了机械通过；
7. 只读 status 在全新目录上**不创建**任何文件。
"""

from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
import sqlite3
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch import work_round as wr  # noqa: E402
from kernel.autoresearch import work_types as wt  # noqa: E402
from kernel.autoresearch.cli import main as cli_main  # noqa: E402

SESSION = "session-a"
OTHER = "session-b"
EXP = "exp-1"
LINE = "wl-main"


class FixtureHostVerifier:
    """测试夹具：证明「核验器注入」这条接缝真的被调用。

    ⛔ 不是生产核验器：生产默认没有核验器，因此 `host_attested` 与压缩确认一律失败。
    """

    def __init__(self, *, session=SESSION, verified=True):
        self.calls = []
        self.session = session
        self.verified = verified

    def verify(self, kind, payload):
        self.calls.append((kind, dict(payload or {})))
        if not isinstance(payload, dict):
            return None
        if kind not in ("work_round_evidence", "work_round_compaction"):
            return None
        return {"verified": self.verified,
                "session_id": payload.get("session") or self.session,
                "trust": "fixture-host"}


class FixtureExecutor:
    """测试夹具：模拟「既有受保护执行路径」的执行器。

    ⛔ 它不是生产执行器，也不由本模块提供：生产里要么不注入（`run_evidence` 直接拒），
    要么由调用方的受控路径注入。
    """

    def __init__(self, record, *, run_id="RUN-fix-1"):
        self.record = record
        self.run_id = run_id
        self.calls = []

    def __call__(self, request):
        self.calls.append(request)
        self.record(run_id=self.run_id)
        return {"run_id": self.run_id, "note": "夹具执行器：记录由调用方写入"}


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.ws = Path(self._tmp.name)
        (self.ws / "evidence").mkdir()
        (self.ws / "evidence" / "readings.json").write_text(
            json.dumps({"score": 0.5, "note": "合成夹具"}), encoding="utf-8")
        self.rounds = wr.WorkRounds(self.ws)

    def tearDown(self):
        self._tmp.cleanup()

    # -- 夹具 ---------------------------------------------------------------

    @property
    def db(self):
        return self.ws / ".autoresearch" / "runtime.sqlite3"

    def artifact(self, name="evidence/a.txt", text="合成产物\n"):
        path = self.ws / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        return name

    def ensure_wf_tables(self):
        """用真实 `Workflow` 建 wf_* 表（同一套 DDL，不在测试里重抄一遍）。"""
        from kernel.autoresearch.workflow import Workflow

        Workflow(self.ws, require_monitor_check=False,
                 require_authorization_check=False,
                 require_verified_independence=False)
        return self.db

    def record(self, *, run_id="RUN-fix-1", owner=SESSION, exitcode=0, finished=True,
               started=None, reason="completed"):
        """往既有执行记录表里写一条（夹具：模拟受保护执行路径留下的记录）。"""
        self.ensure_wf_tables()
        now = time.time() if started is None else float(started)
        with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO wf_runs(run_id, prepared_id, plan_id, plan_version,"
                " topic, owner_session, hypothesis_id, hypothesis_text, argv_json, cwd,"
                " gates_json, source_fingerprint, plan_sha256, started_at)"
                " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (run_id, "PREP-fix", "P-" + run_id, 1, "T1", owner, "H1", "夹具假设",
                 json.dumps(["python", "-c", "print(1)"]), str(self.ws),
                 "{}", "f" * 64, "a" * 64, now))
            if finished:
                conn.execute(
                    "INSERT OR REPLACE INTO wf_finishes(run_id, reason, exitcode, signal,"
                    " documentation_status, documentation_detail, finished_at)"
                    " VALUES(?,?,?,?,?,?,?)",
                    (run_id, reason, exitcode, None, "not_attempted", "", now + 0.5))
            conn.commit()
        return run_id

    def begin(self, *, exp=EXP, session=SESSION, workline=LINE,
              objective="证明某一步真的跑过", criteria=("验收项A",), **kwargs):
        return self.rounds.begin(exp=exp, session=session, workline=workline,
                                 objective=objective, criteria=list(criteria), **kwargs)

    def evidence(self, run_id, *, outcome="met", code=None, criterion="c1", **extra):
        entry = {"criterion": criterion, "kind": "execution_record", "run_id": run_id,
                 "plan_id": "P-" + run_id, "outcome": outcome}
        if code is not None:
            entry["code"] = code
        entry.update(extra)
        return entry

    def finish_success(self, round_id, run_id, *, rounds=None, **kwargs):
        rounds = rounds or self.rounds
        return rounds.finish(exp=EXP, round_id=round_id, session=SESSION, verdict="success",
                             evidence=[self.evidence(run_id, code=0)], **kwargs)


# ---------------------------------------------------------------------------
# 六类工作类型
# ---------------------------------------------------------------------------
class TestWorkTypes(unittest.TestCase):
    def test_six_kinds_with_completion_standard(self):
        self.assertEqual(len(wt.KINDS), 6)
        for key, (title, standard) in wt.KINDS.items():
            with self.subTest(kind=key):
                self.assertTrue(title.strip())
                self.assertTrue(standard.strip())
        self.assertEqual(set(wt.KINDS),
                         {"diagnostic", "environment_repair", "data_preparation",
                          "framework_repair", "apparatus_acceptance", "research"})

    def test_default_is_research_and_unknown_rejected(self):
        self.assertEqual(wt.classify({}), "research")
        with self.assertRaises(ValueError):
            wt.classify({"work_type": "随便写的"})

    def test_non_research_needs_objective_and_acceptance(self):
        with self.assertRaises(ValueError):
            wt.validate_work({"work_type": "diagnostic"})
        with self.assertRaises(ValueError):
            wt.validate_work({"work_type": "diagnostic",
                              "work": {"objective": "待填", "acceptance": "排除项清单"}})
        result = wt.validate_work({"work_type": "diagnostic",
                                   "work": {"objective": "定位首错",
                                            "acceptance": "原始日志 + 排除项"}})
        self.assertFalse(result["research_required"])
        self.assertFalse(result["permission_granted"])
        self.assertEqual(result["completion_standard"], wt.KINDS["diagnostic"][1])

    def test_research_requires_no_work_object_but_reports_plan_problems(self):
        result = wt.validate_work({"work_type": "research"})
        self.assertTrue(result["research_required"])
        # 没有完整方案 ⇒ 判据（委托 governance）不通过，但本层不伪造「通过」。
        self.assertFalse(result["plan_complete"])
        self.assertTrue(result["plan_problems"])
        self.assertFalse(result["permission_granted"])

    def test_action_audit_flag_is_shape_only(self):
        self.assertFalse(wt.requires_action_audit({"work_type": "diagnostic"}))
        self.assertTrue(wt.requires_action_audit(
            {"work_type": "diagnostic", "execution_argv": ["python", "x.py"]}))
        self.assertTrue(wt.requires_action_audit(
            {"research": {"implementation": {"tool_actions": ["a1"]}}}))

    def test_plan_problems_delegates_to_governance(self):
        # 空计划必然缺顶层字段 ⇒ governance 的判据给错，本层只投影、不另立一套。
        self.assertTrue(wt.plan_problems({}))


# ---------------------------------------------------------------------------
# begin：串行、暂停、幂等
# ---------------------------------------------------------------------------
class TestBegin(Base):
    def test_requires_frozen_objective_and_criteria(self):
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                              objective="只有目标没有验收项")
        self.assertEqual(ctx.exception.code, 2)
        with self.assertRaises(wr.WorkRoundError):
            self.begin(criteria=("待填",))

    def test_begin_freezes_and_writes_ledger(self):
        result = self.begin(criteria=("验收项A", "验收项B"))
        self.assertTrue(result["ok"])
        self.assertFalse(result["replayed"])
        self.assertEqual([c["id"] for c in result["criteria"]], ["c1", "c2"])
        self.assertEqual(result["claim"], "mechanical_only")
        self.assertTrue(self.db.is_file())
        state = self.rounds.status(exp=EXP)
        self.assertTrue(state["ok"])
        self.assertEqual(len(state["rounds"]), 1)
        self.assertEqual(state["rounds"][0]["state"], "open")

    def test_second_round_same_workline_rejected(self):
        self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.begin(objective="另一个目标")
        self.assertEqual(ctx.exception.code, 9)
        self.assertIn("前轮未结束", str(ctx.exception))

    def test_same_payload_is_idempotent(self):
        first = self.begin()
        again = self.begin()
        self.assertTrue(again["replayed"])
        self.assertEqual(again["round_id"], first["round_id"])
        self.assertEqual(len(self.rounds.status(exp=EXP)["rounds"]), 1)

    def test_paused_still_blocks_and_resume_keeps_round_id(self):
        first = self.begin()
        paused = self.rounds.pause(exp=EXP, round_id=first["round_id"],
                                   session=SESSION, reason="等新装置")
        self.assertEqual(paused["state"], "paused")
        self.assertFalse(paused["compaction"]["required"])
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.begin(objective="暂停期间想开新轮")
        self.assertIn("暂停", str(ctx.exception))
        resumed = self.rounds.resume(exp=EXP, round_id=first["round_id"], session=SESSION)
        self.assertEqual(resumed["round_id"], first["round_id"])
        self.assertEqual(resumed["state"], "open")
        # 暂停 / 恢复都不产生「待压缩」。
        self.assertEqual(self.rounds.pending_compaction(), [])
        replay = self.rounds.resume(exp=EXP, round_id=first["round_id"], session=SESSION)
        self.assertTrue(replay["replayed"])

    def test_cross_exp_same_workline_is_serial(self):
        self.begin(exp="exp-1")
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.begin(exp="exp-2")
        self.assertEqual(ctx.exception.code, 9)
        problems = self.rounds.launch_problems(exp="exp-2", session=SESSION, workline=LINE)
        self.assertTrue(any("别的实验" in item for item in problems), problems)

    def test_other_session_cannot_pause_my_round(self):
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.pause(exp=EXP, round_id=first["round_id"], session=OTHER,
                              reason="替别人暂停")
        self.assertIn("不能替它操作", str(ctx.exception))

    def test_database_trigger_blocks_second_open_round(self):
        self.begin()
        with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute(
                    "INSERT INTO wr_rounds(round_id, exp_id, workline, seq, session,"
                    " work_type, objective, criteria_json, plan_sha256, plan_ref,"
                    " identity, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    ("round-0000000000000001", EXP, LINE, 2, SESSION, "diagnostic",
                     "绕过调用方的第二条", "[]", None, None, "deadbeef", time.time()))

    def test_append_only_ledger_rejects_update(self):
        self.begin()
        with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("UPDATE wr_rounds SET objective='改写'")
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("DELETE FROM wr_events")


# ---------------------------------------------------------------------------
# finish：目标达成 vs 结束未达成 + 证据核验
# ---------------------------------------------------------------------------
class TestFinish(Base):
    def test_success_requires_execution_anchor(self):
        first = self.begin()
        name = self.artifact()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success",
                               evidence=[{"criterion": "c1", "kind": "artifact",
                                          "path": name, "outcome": "met"}])
        self.assertEqual(ctx.exception.code, 9)
        self.assertIn("执行锚点", str(ctx.exception))

    def test_test_result_alone_cannot_prove_success(self):
        first = self.begin()
        log = self.ws / "evidence" / "run.log"
        log.write_text("Ran 3 tests in 0.010s\n\nOK\n", encoding="utf-8")
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success",
                               evidence=[{"criterion": "c1", "kind": "test_result",
                                          "path": "evidence/run.log", "outcome": "met"}])
        self.assertIn("执行锚点", str(ctx.exception))

    def test_success_with_existing_execution_record(self):
        first = self.begin()
        run_id = self.record()
        result = self.finish_success(first["round_id"], run_id)
        self.assertTrue(result["ok"])
        self.assertEqual(result["verdict"], "success")
        self.assertFalse(result["scientific_claim"])
        self.assertEqual(result["claim"], "mechanical_only")
        self.assertEqual(len(result["execution_anchors"]), 1)
        self.assertEqual(result["execution_anchors"][0]["run_id"], run_id)
        # 默认策略不要求压缩：结束即 closed，可以直接开下一轮。
        self.assertFalse(result["compaction"]["required"])
        self.assertEqual(result["state"], "closed")
        self.assertEqual(self.rounds.pending_compaction(), [])
        second = self.begin(objective="确认新项目第一轮不会卡死", criteria=("验收项B",))
        self.assertEqual(second["seq"], 2)

    def test_execution_record_unknown_run_rejected(self):
        first = self.begin()
        self.record(run_id="RUN-real")
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.finish_success(first["round_id"], "RUN-does-not-exist")
        self.assertIn("没有这条执行记录", str(ctx.exception))

    def test_execution_record_unfinished_run_rejected(self):
        first = self.begin()
        self.record(run_id="RUN-open", finished=False)
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.finish_success(first["round_id"], "RUN-open")
        self.assertIn("还没结束", str(ctx.exception))

    def test_execution_record_other_session_rejected(self):
        first = self.begin()
        self.record(run_id="RUN-other", owner=OTHER)
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.finish_success(first["round_id"], "RUN-other")
        self.assertIn("不能认领别人的执行", str(ctx.exception))

    def test_execution_record_before_round_rejected(self):
        self.record(run_id="RUN-old", started=time.time() - 3600)
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.finish_success(first["round_id"], "RUN-old")
        self.assertIn("早于本轮开始", str(ctx.exception))

    def test_execution_record_needs_wf_tables(self):
        """没有既有执行记录表 ⇒ 执行锚点不可判，⛔ 不接受凭空 run_id。"""
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.finish_success(first["round_id"], "RUN-any")
        self.assertIn("没有既有执行记录表", str(ctx.exception))

    def test_execution_record_requires_plan_binding(self):
        """同一会话的旧运行不能被任意借给新轮：缺 plan_id / plan_id 不符 / 计划 sha 不符都拒。"""
        first = self.begin()
        run_id = self.record()
        missing = self.evidence(run_id)
        missing.pop("plan_id")
        with self.subTest(case="缺 plan_id"):
            with self.assertRaises(wr.WorkRoundError) as ctx:
                self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                                   verdict="success", evidence=[missing])
            self.assertIn("必须给 plan_id", str(ctx.exception))
        wrong = self.evidence(run_id)
        wrong["plan_id"] = "P-someone-elses-plan"
        with self.subTest(case="plan_id 不符"):
            with self.assertRaises(wr.WorkRoundError) as ctx:
                self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                                   verdict="success", evidence=[wrong])
            self.assertIn("plan_id", str(ctx.exception))
        # 本轮冻结了计划 sha 时，执行记录必须落在同一份计划上（换一个干净工作区测）。
        with tempfile.TemporaryDirectory() as raw:
            ws = Path(raw)
            rounds = wr.WorkRounds(ws)
            plan = {"work_type": "diagnostic",
                    "work": {"objective": "核对本轮的产物", "acceptance": "原始日志在手"}}
            frozen = rounds.begin(exp=EXP, session=SESSION, workline=LINE, plan=plan)
            db = ws / ".autoresearch" / "runtime.sqlite3"
            from kernel.autoresearch.workflow import Workflow
            Workflow(ws, require_monitor_check=False, require_authorization_check=False,
                     require_verified_independence=False)
            with contextlib.closing(sqlite3.connect(str(db))) as conn:
                conn.execute(
                    "INSERT INTO wf_runs(run_id, prepared_id, plan_id, plan_version, topic,"
                    " owner_session, hypothesis_id, hypothesis_text, argv_json, cwd,"
                    " gates_json, source_fingerprint, plan_sha256, started_at)"
                    " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    ("RUN-other-plan", "PREP-fix", "P-RUN-other-plan", 1, "T1", SESSION,
                     None, None, json.dumps(["python"]), str(ws), "{}", "f" * 64,
                     "a" * 64, time.time()))
                conn.execute(
                    "INSERT INTO wf_finishes(run_id, reason, exitcode, signal,"
                    " documentation_status, documentation_detail, finished_at)"
                    " VALUES(?,?,?,?,?,?,?)",
                    ("RUN-other-plan", "completed", 0, None, "not_attempted", "",
                     time.time() + 1))
                conn.commit()
            with self.subTest(case="计划 sha 不符"):
                with self.assertRaises(wr.WorkRoundError) as ctx:
                    rounds.finish(exp=EXP, round_id=frozen["round_id"], session=SESSION,
                                  verdict="success",
                                  evidence=[{"criterion": "c1", "kind": "execution_record",
                                             "run_id": "RUN-other-plan",
                                             "plan_id": "P-RUN-other-plan",
                                             "outcome": "met"}])
                self.assertIn("计划 sha", str(ctx.exception))
        # 受控执行器拿一条早于本轮的旧运行来交差 ⇒ 同样拒（同一会话也不行）。
        other_line = "wl-other"
        begun = self.rounds.begin(exp=EXP, session=SESSION, workline=other_line,
                                  objective="委托受控执行器", criteria=["验收项A"])
        old = time.time() - 3600
        executor = FixtureExecutor(
            lambda **kwargs: self.record(run_id="RUN-stale", started=old),
            run_id="RUN-stale")
        rounds = wr.WorkRounds(self.ws, executor=executor)
        with self.subTest(case="执行器借旧运行"):
            with self.assertRaises(wr.WorkRoundError) as ctx:
                rounds.run_evidence(exp=EXP, round_id=begun["round_id"], session=SESSION,
                                    request={"plan_id": "P1"})
            self.assertIn("早于本轮开始", str(ctx.exception))

    def test_ended_unmet_requires_reason_and_unmet_evidence(self):
        first = self.begin(criteria=("验收项A", "验收项B"))
        run_id = self.record(run_id="RUN-met", exitcode=0)
        # 只有 met 证据 ⇒ 不能声称「结束未达成」。
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="停止条件已到",
                               evidence=[self.evidence(run_id)])
        self.assertIn("not_met", str(ctx.exception))
        # 缺理由也不行。
        failed = self.record(run_id="RUN-failed", exitcode=3)
        with self.assertRaises(wr.WorkRoundError):
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet",
                               evidence=[self.evidence(failed, outcome="not_met")])
        # 合规的「结束未达成」：一项 not_met + 理由；另一项如实进 unaddressed。
        result = self.rounds.finish(
            exp=EXP, round_id=first["round_id"], session=SESSION, verdict="ended_unmet",
            reason="第 3 项指标未达标，停止条件已到",
            evidence=[self.evidence(failed, outcome="not_met", code=3)])
        self.assertEqual(result["verdict"], "ended_unmet")
        self.assertEqual([row["id"] for row in result["unaddressed"]], ["c2"])
        self.assertFalse(result["scientific_claim"])

    def test_exact_criterion_text_keeps_evidence_and_replay(self):
        first = self.begin()
        entry = self.evidence(self.record(), criterion="验收项A", code=0)
        args = dict(exp=EXP, round_id=first["round_id"], session=SESSION,
                    verdict="success", evidence=[entry])
        result = self.rounds.finish(**args)
        self.assertEqual(entry["criterion"], "验收项A")
        self.assertEqual(result["execution_anchors"][0]["criterion"], "c1")
        self.assertEqual(result["criteria"][0]["evidence_count"], 1)
        self.assertTrue(self.rounds.finish(**args)["replayed"])

    def test_ambiguous_or_partial_criterion_refused(self):
        first = self.begin(criteria=("验收项A", "c1"))
        run_id = self.record()
        for label, problem in [("c1", "歧义"), ("验收项", "未知验收项"), ("验收项A ", "未知验收项")]:
            with self.subTest(label=label), self.assertRaisesRegex(wr.RuleError, problem):
                self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                                   verdict="success", evidence=[self.evidence(run_id, criterion=label)])

    def test_exact_text_does_not_validate_missing_execution(self):
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success", evidence=[self.evidence("RUN-missing", criterion="验收项A")])
        self.assertNotIn("未知验收项", str(ctx.exception))

    def test_unknown_criterion_rejected(self):
        first = self.begin()
        run_id = self.record()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success",
                               evidence=[self.evidence(run_id, criterion="c9")])
        self.assertIn("未知验收项", str(ctx.exception))

    def test_evidence_sha_mismatch_is_integrity_error(self):
        first = self.begin()
        name = self.artifact()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="停止条件已到",
                               evidence=[{"criterion": "c1", "kind": "artifact",
                                          "path": name, "outcome": "not_met",
                                          "sha256": "0" * 64}])
        self.assertEqual(ctx.exception.code, 9)
        self.assertEqual(ctx.exception.kind, "integrity")

    def test_evidence_path_escape_rejected(self):
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="停止条件已到",
                               evidence=[{"criterion": "c1", "kind": "artifact",
                                          "path": "../outside.txt", "outcome": "not_met"}])
        self.assertEqual(ctx.exception.code, 9)

    def test_empty_evidence_file_rejected(self):
        first = self.begin()
        (self.ws / "evidence" / "empty.txt").write_bytes(b"")
        with self.assertRaises(wr.WorkRoundError):
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="停止条件已到",
                               evidence=[{"criterion": "c1", "kind": "artifact",
                                          "path": "evidence/empty.txt", "outcome": "not_met"}])

    def test_stale_artifact_is_not_fresh(self):
        name = self.artifact(name="evidence/old.txt")
        old = time.time() - 3600
        os.utime(self.ws / name, (old, old))
        first = self.begin(criteria=("只用旧产物验收的项", "有执行记录的项"))
        run_id = self.record()
        # 旧产物不能被当本轮达成证据：那一项没有机械通过的证据 ⇒ success 被拒（即使另一项有锚点）。
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success",
                               evidence=[{"criterion": "c1", "kind": "artifact",
                                          "path": name, "outcome": "met"},
                                         {"criterion": "c2", "kind": "execution_record",
                                          "run_id": run_id, "plan_id": "P-" + run_id,
                                          "outcome": "met"}])
        self.assertIn("早于本轮开始", str(ctx.exception))

    def test_metric_must_read_the_actual_number(self):
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="停止条件已到",
                               evidence=[{"criterion": "c1", "kind": "metric",
                                          "path": "evidence/readings.json",
                                          "value": 0.9, "value_path": "score",
                                          "outcome": "not_met"}])
        self.assertIn("不一致", str(ctx.exception))

    def test_finish_is_immutable_but_idempotent(self):
        first = self.begin()
        run_id = self.record()
        evidence = [self.evidence(run_id, code=0)]
        done = self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                                  verdict="success", evidence=evidence)
        replay = self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                                    verdict="success", evidence=evidence)
        self.assertTrue(replay["replayed"])
        self.assertEqual(replay["round_id"], done["round_id"])
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="ended_unmet", reason="想改判")
        self.assertIn("不允许改判", str(ctx.exception))


# ---------------------------------------------------------------------------
# 执行通道：默认没有执行权，只转交注入的受控执行器
# ---------------------------------------------------------------------------
class TestExecutionDelegation(Base):
    def test_run_evidence_without_executor_is_refused(self):
        first = self.begin()
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.run_evidence(exp=EXP, round_id=first["round_id"],
                                     session=SESSION, request={"argv": ["python", "-V"]})
        self.assertIn("没有执行权", str(ctx.exception))
        # ⛔ 拒绝之后库里不能多出任何执行记录（本模块没有执行通道）。
        tables = set()
        if self.db.is_file():
            with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
                tables = {row[0] for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertNotIn("wf_runs", tables)

    def test_cli_has_no_run_evidence_subcommand(self):
        buffer = io.StringIO()
        with contextlib.redirect_stderr(buffer):
            with self.assertRaises(SystemExit) as ctx:
                cli_main(["work-round", "run-evidence"])
        self.assertNotEqual(ctx.exception.code, 0)

    def test_fixture_executor_records_run_and_evidence(self):
        executor = FixtureExecutor(self.record)
        rounds = wr.WorkRounds(self.ws, executor=executor)
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="交给受控执行器", criteria=["验收项A"])
        result = rounds.run_evidence(exp=EXP, round_id=first["round_id"], session=SESSION,
                                     request={"plan_id": "P1"})
        self.assertTrue(result["ok"])
        self.assertEqual(result["evidence"]["kind"], "execution_record")
        self.assertEqual(executor.calls, [{"plan_id": "P1"}])
        done = rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                             verdict="success",
                             evidence=[{"criterion": "c1", "kind": "execution_record",
                                        "run_id": result["run_id"],
                                        "plan_id": "P-" + result["run_id"],
                                        "outcome": "met"}])
        self.assertEqual(done["verdict"], "success")
        self.assertEqual(len(done["execution_anchors"]), 1)

    def test_executor_without_run_id_is_refused(self):
        rounds = wr.WorkRounds(self.ws, executor=lambda request: {"note": "没有 run_id"})
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="执行器不给 run_id", criteria=["验收项A"])
        with self.assertRaises(wr.WorkRoundError) as ctx:
            rounds.run_evidence(exp=EXP, round_id=first["round_id"], session=SESSION,
                                request={"plan_id": "P1"})
        self.assertIn("run_id", str(ctx.exception))


# ---------------------------------------------------------------------------
# 宿主接口：host_attested 与压缩确认（默认不要求压缩）
# ---------------------------------------------------------------------------
class TestHostInterface(Base):
    def _host_evidence(self, round_id, name):
        raw = (self.ws / name).read_bytes()
        return {"criterion": "c1", "kind": "host_attested", "path": name,
                "outcome": "met",
                "host_attested": {"protocol": wr.EVIDENCE_PROTOCOL,
                                  "attested_by": "host-plugin/work-round",
                                  "call_id": "call-1", "exp": EXP, "round_id": round_id,
                                  "session": SESSION, "criterion": "c1", "path": name,
                                  "sha256": hashlib.sha256(raw).hexdigest(),
                                  "outcome": "met", "issued_at": "2026-12-03T00:00:00+08:00"}}

    def test_host_evidence_without_verifier_is_refused(self):
        first = self.begin()
        name = self.artifact()
        entry = self._host_evidence(first["round_id"], name)
        with self.assertRaises(wr.WorkRoundError) as ctx:
            self.rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success", evidence=[entry])
        self.assertIn("未接线宿主核验器", str(ctx.exception))

    def test_host_evidence_with_fixture_verifier_is_anchor(self):
        name = self.artifact()
        verifier = FixtureHostVerifier()
        rounds = wr.WorkRounds(self.ws, host_verifier=verifier)
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="宿主核过的调用配对", criteria=["验收项A"])
        entry = self._host_evidence(first["round_id"], name)
        result = rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                               verdict="success", evidence=[entry])
        self.assertEqual(result["verdict"], "success")
        self.assertEqual(len(result["execution_anchors"]), 1)
        self.assertTrue(any(kind == "work_round_evidence" for kind, _ in verifier.calls))

    def test_default_policy_does_not_require_compaction(self):
        first = self.begin()
        run_id = self.record()
        result = self.finish_success(first["round_id"], run_id)
        self.assertFalse(result["compaction"]["required"])
        self.assertEqual(result["compaction"]["policy"], "none")
        self.assertIn("不压缩", result["compaction"]["note"])
        self.assertEqual(self.rounds.status(exp=EXP)["rounds"][0]["state"], "closed")

    def test_required_policy_needs_verifier(self):
        with self.assertRaises(wr.WorkRoundError) as ctx:
            wr.WorkRounds(self.ws, compaction_policy="required")
        self.assertIn("没注入宿主核验器", str(ctx.exception))

    def test_required_policy_blocks_until_host_ack(self):
        verifier = FixtureHostVerifier()
        rounds = wr.WorkRounds(self.ws, host_verifier=verifier,
                               compaction_policy="required")
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="启用压缩确认策略", criteria=["验收项A"])
        run_id = self.record()
        done = rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                             verdict="success",
                             evidence=[self.evidence(run_id)])
        self.assertTrue(done["compaction"]["required"])
        self.assertTrue(done["compaction"]["pending"])
        self.assertEqual(done["state"], "finished_awaiting_compaction")
        self.assertEqual(len(rounds.pending_compaction()), 1)
        with self.assertRaises(wr.WorkRoundError) as ctx:
            rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                         objective="压缩没确认就想开下一轮", criteria=["验收项B"])
        self.assertIn("压缩未确认", str(ctx.exception))
        # 另一个没有核验器的实例不能代替宿主放行（⛔ 不假装未部署能压）。
        plain = wr.WorkRounds(self.ws)
        attestation = {"protocol": wr.COMPACTION_PROTOCOL, "scope": "round",
                       "session": SESSION, "covers": [first["round_id"]],
                       "summary_sha256": "a" * 64, "attested_by": "host-plugin/work-round",
                       "nonce": "nonce-12345678"}
        with self.assertRaises(wr.WorkRoundError) as ctx:
            plain.ack_compaction(exp=EXP, session=SESSION, attestation=attestation)
        self.assertIn("未接线宿主核验器", str(ctx.exception))
        self.assertEqual(len(rounds.pending_compaction()), 1)
        acked = rounds.ack_compaction(exp=EXP, session=SESSION, attestation=attestation)
        self.assertEqual(acked["acked"], [first["round_id"]])
        self.assertEqual(rounds.pending_compaction(), [])
        second = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                              objective="确认之后的新一轮", criteria=["下一项"])
        self.assertEqual(second["seq"], 2)

    def test_compaction_cannot_cover_other_session(self):
        verifier = FixtureHostVerifier()
        rounds = wr.WorkRounds(self.ws, host_verifier=verifier,
                               compaction_policy="required")
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="别人不能替我压", criteria=["验收项A"])
        run_id = self.record()
        rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                      verdict="success",
                      evidence=[self.evidence(run_id)])
        foreign = FixtureHostVerifier(session=OTHER)
        other = wr.WorkRounds(self.ws, host_verifier=foreign)
        attestation = {"protocol": wr.COMPACTION_PROTOCOL, "scope": "overall",
                       "session": OTHER, "covers": [first["round_id"]],
                       "summary_sha256": "b" * 64, "attested_by": "host-plugin/work-round",
                       "nonce": "nonce-abcdefgh"}
        with self.assertRaises(wr.WorkRoundError) as ctx:
            other.ack_compaction(exp=EXP, session=OTHER, attestation=attestation)
        self.assertIn("不属于签名会话", str(ctx.exception))
        self.assertEqual(len(rounds.pending_compaction()), 1)


# ---------------------------------------------------------------------------
# 只读入口与启动前闸
# ---------------------------------------------------------------------------
class TestReadOnlyAndGate(Base):
    def test_readonly_status_creates_nothing(self):
        fresh = Path(self._tmp.name) / "fresh"
        fresh.mkdir()
        rounds = wr.WorkRounds(fresh, readonly=True)
        state = rounds.status()
        self.assertFalse(state["readable"])
        self.assertEqual(state["rounds"], [])
        self.assertFalse((fresh / ".autoresearch").exists())
        with self.assertRaises(wr.WorkRoundError):
            rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                         objective="只读模式不能开轮", criteria=["A"])

    def test_launch_problems_legacy_is_empty(self):
        fresh = Path(self._tmp.name) / "legacy"
        fresh.mkdir()
        self.assertEqual(wr.WorkRounds(fresh).launch_problems(exp="exp-x"), [])

    def test_launch_problems_follows_round_state(self):
        first = self.begin()
        self.assertEqual(self.rounds.launch_problems(exp=EXP, session=SESSION,
                                                     workline=LINE), [])
        other = self.rounds.launch_problems(exp=EXP, session=OTHER, workline=LINE)
        self.assertTrue(any("打开中的轮次属于" in item for item in other), other)
        self.rounds.pause(exp=EXP, round_id=first["round_id"], session=SESSION,
                          reason="等装置")
        paused = self.rounds.launch_problems(exp=EXP, session=SESSION, workline=LINE)
        self.assertTrue(any("暂停" in item for item in paused), paused)

    def test_precheck_reports_pending_only_when_policy_required(self):
        verifier = FixtureHostVerifier()
        rounds = wr.WorkRounds(self.ws, host_verifier=verifier,
                               compaction_policy="required")
        first = rounds.begin(exp=EXP, session=SESSION, workline=LINE,
                             objective="只读检查看到 pending", criteria=["验收项A"])
        run_id = self.record()
        rounds.finish(exp=EXP, round_id=first["round_id"], session=SESSION,
                      verdict="success",
                      evidence=[self.evidence(run_id)])
        result = rounds.precheck(exp=EXP, workline=LINE, session=SESSION)
        self.assertFalse(result["ok"])
        self.assertTrue(any("压缩未确认" in item for item in result["problems"]),
                        result["problems"])


class TestPlanWorklineAndUnmappableExp(Base):
    """r323：工作线来源（计划对象）与「计划号不可映射为轮次 exp」的边界。

    判据：
    1. `plan_workline()` 只从计划对象取：嵌套优先、顶层兼容；**未声明**照旧；
       **显式写了坏值**（空 / null / 坏类型 / 非 `wl-…` / `work_round` 不是对象）⇒ 给问题，
       ⛔ 不静默降级成「没声明」；
    2. `launch_problems()` 遇到不可映射的计划号**只跳过「本 exp 自己的 open 轮」这一层**：
       本会话待压缩 / 未结束轮、已声明工作线的冲突照旧拒绝，且不追加「实验非法」类理由。
    """

    def test_plan_workline_shapes(self):
        cases = (
            ("nested", {"work_round": {"workline": "wl-main"}}, "wl-main", None),
            ("top_level", {"workline": "wl-legacy"}, "wl-legacy", None),
            ("nested_wins", {"work_round": {"workline": "wl-main"},
                             "workline": "wl-legacy"}, "wl-main", None),
            ("absent", {}, None, None),
            ("empty_work_round", {"work_round": {}}, None, None),
            ("bad_pattern", {"work_round": {"workline": "main line!"}}, None, "不当作"),
            ("bad_type", {"work_round": {"workline": 123}}, None, "不当作"),
            ("empty_string", {"workline": ""}, None, "不当作"),
            ("null_value", {"work_round": {"workline": None}}, None, "不当作"),
            ("not_object", {"work_round": "wl-main"}, None, "不是对象"),
        )
        for label, plan, expected, needle in cases:
            with self.subTest(shape=label):
                value, problem = wr.plan_workline(plan)
                self.assertEqual(value, expected)
                if needle is None:
                    self.assertIsNone(problem)
                else:
                    self.assertIsNotNone(problem)
                    self.assertIn(needle, problem)
        for plan in (None, ["wl-main"], "wl-main"):
            with self.subTest(plan=type(plan).__name__):
                value, problem = wr.plan_workline(plan)
                self.assertIsNone(value)
                self.assertIsNotNone(problem)   # 不可判 ⇒ ⛔ 不当作没声明

    def test_unmappable_exp_keeps_session_level_checks(self):
        self.begin()   # exp-1 在会话 session-a 里仍 open
        problems = self.rounds.launch_problems(exp="第3轮实验", session=SESSION)
        joined = "；".join(problems)
        self.assertIn("不能在这个 exp 上起跑", joined)
        self.assertIn("计划号不满足轮次 exp 形状", joined)
        self.assertNotIn("实验号不合法", "；".join(
            item for item in problems if "不能在这个 exp 上起跑" not in item))
        # 对照：合法形状但本 exp 没有轮次 ⇒ 同一会话判据照旧（不是「不可映射」专属）
        valid = self.rounds.launch_problems(exp="exp-2", session=SESSION)
        self.assertTrue(any("不能在这个 exp 上起跑" in item for item in valid), valid)
        self.assertFalse(any("计划号不满足轮次 exp 形状" in item for item in valid), valid)

    def test_unmappable_exp_with_workline_blocks_on_any_open_round_of_line(self):
        started = self.begin(session=OTHER)
        problems = self.rounds.launch_problems(exp="第3轮实验", session=SESSION,
                                               workline=LINE)
        joined = "；".join(problems)
        self.assertIn("工作线 %s 在别的实验里仍未结束" % LINE, joined)
        self.assertIn(started["round_id"], joined)

    def test_plan_file_workline_bad_value_is_reported_not_ignored(self):
        self.begin()   # 先让 wr_* 表存在（launch_problems 在无表时按 legacy 返回空）
        state_dir = self.ws / ".autoresearch" / "exp-9"
        state_dir.mkdir(parents=True, exist_ok=True)
        (state_dir / "plan.json").write_text(
            json.dumps({"workline": "not-a-line"}, ensure_ascii=False), encoding="utf-8")
        problems = self.rounds.launch_problems(exp="exp-9", session=SESSION)
        self.assertTrue(any("不当作" in item for item in problems), problems)


# ---------------------------------------------------------------------------
# CLI：退出码与库调用一致
# ---------------------------------------------------------------------------
class TestCli(Base):
    def call(self, argv):
        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            code = cli_main(argv)
        return code, json.loads(buffer.getvalue() or "{}")

    def evidence_file(self, payload):
        path = self.ws / "evidence" / ("evidence-%d.json" % len(list(
            (self.ws / "evidence").glob("evidence-*.json"))))
        path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return path

    def test_upgrade_rejects_unrelated_same_named_tables(self):
        import sqlite3
        root = self.ws / 'unrelated'
        db = root / '.autoresearch' / 'runtime.sqlite3'
        db.parent.mkdir(parents=True)
        with contextlib.closing(sqlite3.connect(db)) as conn:
            conn.executescript('CREATE TABLE topics(id TEXT); CREATE TABLE topic_sessions(id TEXT);')
        before = db.read_bytes()
        with self.assertRaises(wr.IntegrityError):
            wr.upgrade_round_storage(root)
        self.assertTrue(before == db.read_bytes())

    def test_explicit_legacy_round_storage_upgrade(self):
        from kernel.autoresearch.runtime.topics import Topics
        import sqlite3
        from unittest.mock import patch
        root = self.ws / 'legacy'
        db = root / '.autoresearch' / 'runtime.sqlite3'
        with self.assertRaises(wr.InputError):
            wr.upgrade_round_storage(root)
        self.assertFalse(root.exists())
        db.parent.mkdir(parents=True)
        Topics(wr.Store(db))
        with contextlib.closing(sqlite3.connect(db)) as conn:
            conn.executescript("""
                INSERT INTO topics(id,title,status,generation,leader_session_id,leader_generation,
                                   created_at,updated_at,updated_by)
                VALUES('keep','合成数据','active',1,'retain',1,'t','t','fixture');
                INSERT INTO topic_sessions(topic_id,session_id,generation,status,opened_at,actor)
                VALUES('keep','retain',1,'open','t','fixture');
            """)
            def existing_snapshot():
                schema = sorted(conn.execute("SELECT type,name,tbl_name,sql FROM sqlite_master "
                                             "WHERE tbl_name NOT GLOB 'wr_*'"))
                rows = {name: list(conn.execute(f'SELECT * FROM "{name}"'))
                        for kind, name, _, _ in schema if kind == 'table'}
                return schema, rows
            initial = existing_snapshot()
            before = db.read_bytes()
            original = wr._create_round_schema
            def interrupt(c):
                original(c)
                if c.execute('PRAGMA database_list').fetchone()[2]:
                    raise RuntimeError('interrupted')
            with patch.object(wr, '_create_round_schema', interrupt), self.assertRaises(RuntimeError):
                wr.upgrade_round_storage(root)
            self.assertTrue(db.read_bytes() == before)
            self.assertTrue(wr.upgrade_round_storage(root)['created'])
            self.assertEqual(existing_snapshot(), initial)
            self.assertEqual(list(conn.execute('PRAGMA foreign_key_check')), [])
            self.assertEqual(list(conn.execute('PRAGMA integrity_check')), [('ok',)])
            status = wr.WorkRounds(root, readonly=True).status()
            self.assertTrue(status['readable'])
            self.assertEqual(status['rounds'], [])
            after = db.read_bytes()
            self.assertFalse(wr.upgrade_round_storage(root)['created'])
            self.assertTrue(db.read_bytes() == after)
            conn.execute('DROP TABLE wr_events')
            partial = db.read_bytes()
            with self.assertRaises(wr.IntegrityError):
                wr.upgrade_round_storage(root)
            self.assertTrue(db.read_bytes() == partial)

    def test_new_layouts_have_readable_empty_round_storage(self):
        import tempfile
        with tempfile.TemporaryDirectory() as base:
            for layout in ('layered', 'bundle'):
                with self.subTest(layout=layout):
                    dest = Path(base) / layout
                    code, receipt = self.call(['init', '--workspace', str(dest), '--layout', layout])
                    self.assertEqual(code, 0, receipt)
                    db = dest / '.autoresearch' / 'runtime.sqlite3'
                    before = db.read_bytes()
                    for action in ('status', 'precheck'):
                        args = ['work-round', action, '--workspace', str(dest)]
                        if action == 'precheck':
                            args.extend(['--session', SESSION])
                        code, result = self.call(args)
                        self.assertEqual(code, 0, result)
                        self.assertTrue(result['ok'])
                        if action == 'status':
                            self.assertTrue(result['readable'] and result['can_begin_next'])
                            for key in ('rounds', 'missing_tables', 'pending_compaction'):
                                self.assertEqual(result[key], [])
                    self.assertTrue(db.read_bytes() == before)

    def test_cli_inspection_does_not_bootstrap_storage(self):
        import sqlite3
        for action in ('status', 'precheck'):
            for mode in ('absent', 'uninitialized', 'ready'):
                with self.subTest(action=action, mode=mode):
                    db = self.ws / (action + '-' + mode) / 'runtime.sqlite3'
                    if mode != 'absent':
                        db.parent.mkdir()
                        with contextlib.closing(sqlite3.connect(db)) as conn:
                            conn.execute('CREATE TABLE unrelated(id INTEGER PRIMARY KEY)')
                        if mode == 'ready':
                            wr.WorkRounds(self.ws, db=db)
                    def snapshot():
                        return {f.name: f.read_bytes() for f in db.parent.iterdir()} if db.parent.exists() else None
                    before = snapshot()
                    argv = ['work-round', action, '--workspace', str(self.ws), '--db', str(db)]
                    if action == 'precheck':
                        argv.extend(['--session', SESSION])
                    code, out = self.call(argv)
                    self.assertTrue(snapshot() == before, 'inspection changed storage')
                    self.assertEqual(code == 0, mode == 'ready', out)
                    if action == 'status':
                        self.assertEqual(out['readable'], mode == 'ready')
                        self.assertEqual(out['can_begin_next'], mode == 'ready')
                        if mode == 'uninitialized':
                            self.assertCountEqual(out['missing_tables'], ['wr_rounds', 'wr_events', 'wr_acks'])

    def test_work_types_cli(self):
        code, out = self.call(["work-types"])
        self.assertEqual(code, 0)
        self.assertEqual(out["count"], 6)
        self.assertFalse(out["permission_granted"])

    def test_round_cli_begin_status_and_refusals(self):
        code, out = self.call(["work-round", "begin", "--workspace", str(self.ws),
                               "--exp", EXP, "--session", SESSION,
                               "--workline", LINE, "--objective", "CLI 开一轮",
                               "--criterion", "验收项A"])
        self.assertEqual(code, 0, out)
        round_id = out["round_id"]
        code, state = self.call(["work-round", "status", "--workspace", str(self.ws),
                                 "--exp", EXP])
        self.assertEqual(code, 0)
        self.assertEqual(state["rounds"][0]["round_id"], round_id)

        # 没有执行锚点 ⇒ 9，而不是 0。
        code, refused = self.call(["work-round", "finish", "--workspace", str(self.ws),
                                   "--exp", EXP, "--session", SESSION,
                                   "--round-id", round_id, "--verdict", "success",
                                   "--evidence", "@" + str(self.evidence_file([]))])
        self.assertEqual(code, 9, refused)
        self.assertIn("执行锚点", refused["error"])

        run_id = self.record()
        evidence = [self.evidence(run_id, code=0)]
        code, done = self.call(["work-round", "finish", "--workspace", str(self.ws),
                                "--exp", EXP, "--session", SESSION,
                                "--round-id", round_id, "--verdict", "success",
                                "--evidence", "@" + str(self.evidence_file(evidence))])
        self.assertEqual(code, 0, done)
        self.assertEqual(done["verdict"], "success")

    def test_cli_input_errors_are_2(self):
        code, out = self.call(["work-round", "begin", "--workspace", str(self.ws),
                               "--exp", EXP, "--session", SESSION,
                               "--workline", LINE, "--objective", "缺验收项"])
        self.assertEqual(code, 2, out)


# ---------------------------------------------------------------------------
# 与既有主链共用同一个 SQLite 库（⛔ 不改 wf_* 表、不替换 workflow 行为）
# ---------------------------------------------------------------------------
class TestStorageInspection(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Path(tmp.name)
        self.db = self.ws / '.autoresearch' / 'runtime.sqlite3'

    def _fixture(self):
        from kernel.autoresearch.runtime.topics import _SCHEMA
        self.db.parent.mkdir(exist_ok=True)
        with contextlib.closing(sqlite3.connect(self.db)) as conn:
            for statement in _SCHEMA:
                conn.execute(statement)
            conn.commit()

    def _check(self, expected):
        import io
        folder = self.db.parent
        def snapshot():
            return {f.name: (f.stat().st_mtime_ns, f.read_bytes()) for f in folder.iterdir() if f.is_file()}
        before = snapshot()
        with contextlib.redirect_stdout(io.StringIO()) as stdout:
            code = wr.main(['inspect-storage', '--workspace', str(self.ws)])
        self.assertEqual(snapshot(), before)
        self.assertEqual(json.loads(stdout.getvalue())['storage'], expected)
        self.assertEqual(code, 0 if expected == 'ready' else 2)

    def test_missing_then_ready(self):
        self._fixture()
        self._check('missing')
        self.assertTrue(wr.upgrade_round_storage(self.ws)['created'])
        self._check('ready')
        self.assertFalse(wr.upgrade_round_storage(self.ws)['created'])

    def test_changed_after_preflight_preserves_new_rows(self):
        import hashlib
        from unittest.mock import patch
        self._fixture()
        with contextlib.closing(sqlite3.connect(self.db)) as c:
            c.executescript("CREATE TABLE notes(value TEXT); INSERT INTO notes VALUES('old');")
        before = self.db.read_bytes()
        reference = wr._storage_reference
        changed = []
        def other_writer():
            with contextlib.closing(sqlite3.connect(self.db)) as c:
                c.execute("UPDATE notes SET value='new'")
                c.commit()
            changed.append(self.db.read_bytes())
            return reference()
        with patch.object(wr, '_storage_reference', other_writer), self.assertRaisesRegex(wr.IntegrityError, '冻结快照不一致'):
            wr.upgrade_round_storage(self.ws, expected_database_sha256=hashlib.sha256(before).hexdigest())
        self.assertEqual(len(changed[0]), len(before))
        self.assertNotEqual(changed[0], before)
        self.assertEqual(self.db.read_bytes(), changed[0])
        self._check('missing')

    def test_frozen_snapshot_holds_write_lock(self):
        import hashlib
        from unittest.mock import patch
        self._fixture()
        digest = hashlib.sha256(self.db.read_bytes()).hexdigest()
        check = wr._check_storage_snapshot
        blocked = []
        def probe(path, expected, conn=None):
            check(path, expected, conn)
            if conn is not None:
                with contextlib.closing(sqlite3.connect(self.db, timeout=0)) as other:
                    with self.assertRaises(sqlite3.OperationalError) as raised:
                        other.execute('BEGIN IMMEDIATE')
                    blocked.append(raised.exception.sqlite_errorcode)
        with patch.object(wr, '_check_storage_snapshot', probe):
            self.assertTrue(wr.upgrade_round_storage(self.ws, expected_database_sha256=digest)['created'])
        self.assertEqual(blocked, [sqlite3.SQLITE_BUSY])
        self._check('ready')

    def test_bad_snapshot_and_sidecar_never_create_tables(self):
        import hashlib
        self._fixture()
        before = self.db.read_bytes()
        for invalid in ('', 'z' * 64, False):
            with self.assertRaises(wr.InputError):
                wr.upgrade_round_storage(self.ws, expected_database_sha256=invalid)
        side = Path(str(self.db) + '-journal')
        side.write_bytes(b'fixture')
        with self.assertRaises(wr.IntegrityError):
            wr.upgrade_round_storage(self.ws, expected_database_sha256=hashlib.sha256(before).hexdigest())
        self.assertEqual(side.read_bytes(), b'fixture')
        self.assertEqual(self.db.read_bytes(), before)

    def test_partial_is_not_missing(self):
        self._fixture()
        with contextlib.closing(sqlite3.connect(self.db)) as conn:
            conn.execute('CREATE TABLE wr_rounds(wrong TEXT)')
        self._check('incompatible')
        with self.assertRaises(wr.IntegrityError):
            wr.upgrade_round_storage(self.ws)
        self._check('incompatible')

    def test_sidecar_is_indeterminate(self):
        self._fixture()
        for suffix in ('-wal', '-shm', '-journal'):
            side = Path(str(self.db) + suffix)
            side.touch()
            self._check('indeterminate')
            side.unlink()

    def test_no_database_creation_or_foreign_schema_acceptance(self):
        with self.assertRaises(wr.InputError):
            wr.inspect_round_storage(self.ws)
        self.assertFalse(self.db.exists())
        self.db.parent.mkdir(exist_ok=True)
        self.db.touch()
        self._check('unrecognized-topics')


class TestSharedDatabase(Base):
    def _tables(self):
        with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
            return {row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'")}

    def test_rounds_share_the_store_but_leave_wf_tables_alone(self):
        self.ensure_wf_tables()
        tables = self._tables()
        self.assertIn("wf_runs", tables)
        first = self.begin()
        tables = self._tables()
        self.assertIn("wr_rounds", tables)
        self.assertIn("wr_events", tables)
        with contextlib.closing(sqlite3.connect(str(self.db))) as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM wf_runs").fetchone()[0], 0)
        self.assertEqual(self.rounds.status(exp=EXP)["rounds"][0]["round_id"],
                         first["round_id"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
