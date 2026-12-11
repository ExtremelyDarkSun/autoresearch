# GENERATED-BY: r159 用户原话「准备后新增」自查绑定（correct_audit 最小扩展）
# LAST-EDIT: 2026-12-11（r168）新增第 14 项永久回归：同批对旧 prep A 与当前 prep B 登记同一
#   seq 的自查必须放行当前 prep（定位键 = (prepared_id, seq)，完整绑定逐项对账）；旧 13 项不变。
# LAST-EDIT: 2026-12-11（r161）新增该类用例：正向 check + 事务内再核、未声明仍拒、
#   计划/argv/题单/实现字节不放宽、跨 owner / 跨 plan / 跨 prep / 伪造事件全拒。
# PURPOSE: 证明 J2 的用户原话口径只对**准备后新增且无自查声明**的原话判过期，且
#          计划授权 / argv / 题单 / 实现字节 / 旧 raw 附加字段等一律不因此放宽。
# ORIGIN: 复用 tests/test_workflow.FlowCase（真实 SQLite 治理库 + 临时工作区）；无真实实验。
# CUMULATIVE-DELTA: 首版。只为新接口写针对性用例；不改旧夹具的角色语义（旧的 `main` 仍照旧）。

"""用户原话自查绑定（`correct_audit.user_update_wording_only`）的针对性测试。

判据：

1. 准备之后新增**纯措辞**原话 + 负责人按真实会话登记自查 ⇒ `check` 与
   `_readonly_launch_recheck` 都放行，`prepared_id` 不变、审计次数不增、0 run / 0 marker；
2. 同一条原话**没有**自查 ⇒ 仍拒（默认不忽略新消息）；
3. 计划授权 / argv / 题单 / 实现字节变了 ⇒ 即使有自查也拒；
4. 跨 owner / 跨 plan / 跨 prep / 错 quote / 未来 seq / bool seq / 旧 seq ⇒ 写自查时就拒；
5. 旧 `detail_json` 附加字段、缺版本标记或不匹配的事件都**不能**放行。

边界：机器只核身份 / 原文 / 版本 / 对账，⛔ 不证明「把撤权谎报成措辞」能被识别。
"""

from __future__ import annotations

import hashlib
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for _extra in (str(ROOT), str(ROOT / "tests")):
    if _extra not in sys.path:
        sys.path.insert(0, _extra)

from kernel.autoresearch import governance as g  # noqa: E402
from kernel.autoresearch.workflow import WorkflowError  # noqa: E402
from test_workflow import (  # noqa: E402
    REVIEWER_SESSION,
    SESSION,
    TOPIC,
    FlowCase,
    audit_report,
)

WORDING_QUOTE = ("补一句措辞说明：报告里的‘实验组’可写成‘本轮设置’；"
                 "目标、授权、题单、对照、指标和执行参数都不变。")
AUTH_QUOTE = "我改主意了：这轮授权直接扩到大规模 large，预留换成 R-2，线上提交也一并开。"


class UserUpdateWordingOnlyCase(FlowCase):
    """每个用例一份全新临时治理库（FlowCase.setUp/tearDown）。"""

    # -- 夹具 ---------------------------------------------------------------

    def ready_with_owner(self, plan_id="P1"):
        """prepare + 一份**以真实 SESSION 为 owner**的审计报告。

        ⛔ 不改 `FlowCase.audit()` 的旧默认（actor="main"）；这里只用真实会话当 owner，
        因为新接口要求 actor == wf 负责人 == gov 审计 owner。
        """
        built = self.prepare(plan_id)
        self.audit_as_owner(plan_id)
        return built

    def audit_as_owner(self, plan_id="P1"):
        prepared = self.flow.gov.prepare_audit(plan_id, actor=SESSION, owner=SESSION)
        self.flow.gov.record_audit(
            prepared["prepared_id"], audit_report(prepared["prepared_id"]),
            actor=REVIEWER_SESSION,
            evidence={"session_id": REVIEWER_SESSION, "seq": 7})
        return prepared

    def report_id(self, plan_id="P1"):
        state = self.flow.gov.audit_state(plan_id)
        self.assertTrue(state["ok"], state)
        return state["report_id"]

    def declare(self, prepared_id, seq, quote, *, actor=SESSION, plan_id="P1",
                why="只是措辞：授权 / 运行身份 / 比较条件都没动"):
        return self.flow.gov.correct_audit(
            self.report_id(plan_id),
            [{"what": "登记准备后新增的用户原话自查",
              "self_check": why,
              "user_update_wording_only": [{
                  "workflow_prepared_id": prepared_id,
                  "source_session": actor,
                  "seq": seq,
                  "quote": quote,
                  "why": why}]}],
            actor=actor)

    def append_quote(self, seq, quote):
        return self.flow.gov.sync_user_update(source_session=SESSION, seq=seq, quote=quote)

    def recheck(self, built, *, plan_id="P1", owner_session=SESSION):
        gate = self.check(built["plan"])
        self.assertIsNotNone(gate.get("preparation"), gate)
        with self.store.transaction() as conn:
            return self.flow._readonly_launch_recheck(
                conn, gate["preparation"],
                json.loads((self.ws / built["plan"]).read_text(encoding="utf-8")),
                plan_id=plan_id, owner_session=owner_session, intent_none=True)

    def j2(self, problems):
        return [item for item in problems if "用户原话" in item]

    # -- ① 正向：纯措辞 + 自查 ⇒ 放行（check 与事务内再核）-------------------

    def test_wording_quote_with_declaration_passes_check_and_recheck(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        self.assertTrue(self.check(built["plan"])["ok"])
        audits_before = self.flow.gov.audit_state("P1")["audits_used"]

        self.append_quote(2, WORDING_QUOTE)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertEqual(len(self.j2(gate["problems"])), 1, gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])

        self.declare(prepared_id, 2, WORDING_QUOTE)

        gate = self.check(built["plan"])
        self.assertTrue(gate["ok"], gate["problems"])
        self.assertEqual(gate["preparation"]["prepared_id"], prepared_id)
        recheck = self.recheck(built)
        self.assertTrue(recheck["ok"], recheck)
        # 事件只声明语义自查：不占审计额度、不产生运行、不写 marker。
        self.assertEqual(self.flow.gov.audit_state("P1")["audits_used"], audits_before)
        self.assertEqual(self.run_row_count(), 0)
        self.assertEqual(self.marker_lines(), [])

    # -- ② 反向：没有自查 ⇒ 仍拒（含事务内再核）----------------------------

    def test_undeclared_wording_quote_still_rejected(self):
        built = self.ready_with_owner()
        self.append_quote(2, WORDING_QUOTE)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate)
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])
        recheck = self.recheck(built)
        self.assertFalse(recheck["ok"], recheck)
        self.assertEqual([item["kind"] for item in recheck["failures"]],
                         ["preparation_sources"])
        with self.assertRaises(WorkflowError):
            self.launch(built["plan"])
        self.assertEqual(self.run_row_count(), 0)
        self.assertEqual(self.marker_lines(), [])

    def test_authorization_quote_undeclared_still_rejected(self):
        built = self.ready_with_owner()
        self.append_quote(2, AUTH_QUOTE)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate)
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])
        self.assertEqual(self.run_row_count(), 0)

    # -- ③ 自查不放宽：计划授权 / argv / 题单 / 实现字节仍拒 ----------------

    def test_plan_and_bytes_changes_still_reject_even_with_declaration(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        self.append_quote(2, WORDING_QUOTE)
        self.declare(prepared_id, 2, WORDING_QUOTE)
        self.assertTrue(self.check(built["plan"])["ok"])

        plan_path = self.ws / built["plan"]
        original = plan_path.read_text(encoding="utf-8")
        entry_bytes = self.entry.read_bytes()
        changes = [
            ("授权", lambda payload: payload["authorization"].update(scope="large")),
            ("argv", lambda payload: payload["execution_argv"].append("changed")),
            ("题单", lambda payload: payload["case_sets"]["target"].append("t3")),
            ("对照", lambda payload: payload["criteria"]["control"].update(k=2)),
            ("目标", lambda payload: payload.update(goal="改研究目标")),
        ]
        try:
            for label, change in changes:
                with self.subTest(label=label):
                    payload = json.loads(original)
                    change(payload)
                    plan_path.write_text(
                        json.dumps(payload, ensure_ascii=False), encoding="utf-8")
                    gate = self.check(built["plan"])
                    self.assertFalse(gate["ok"], (label, gate["problems"]))
                    plan_path.write_text(original, encoding="utf-8")
            self.entry.write_text("raise RuntimeError('changed')\n", encoding="utf-8")
            gate = self.check(built["plan"])
            self.assertFalse(gate["ok"], gate["problems"])
            self.assertTrue(any("来源内容变了" in item for item in gate["problems"]),
                            gate["problems"])
            self.assertEqual(self.run_row_count(), 0)
            self.assertEqual(self.marker_lines(), [])
        finally:
            plan_path.write_text(original, encoding="utf-8")
            self.entry.write_bytes(entry_bytes)

    # -- ④ 写自查时就必须拒的各类 ------------------------------------------

    def test_cross_plan_rejected(self):
        built = self.ready_with_owner()
        self.append_quote(2, WORDING_QUOTE)
        other = self.prepare("P2")
        self.audit_as_owner("P2")
        with self.assertRaises(g.GovernanceError) as ctx:
            self.declare(other["prepared"]["prepared_id"], 2, WORDING_QUOTE)
        self.assertIn("不一致", str(ctx.exception))

    def test_cross_owner_rejected(self):
        built = self.ready_with_owner()
        self.append_quote(2, WORDING_QUOTE)
        foreign = self.flow.prepare(topic=TOPIC, plan=built["plan"],
                                    owner_session="session-other")
        with self.assertRaises(g.GovernanceError) as ctx:
            self.declare(foreign["prepared_id"], 2, WORDING_QUOTE, actor=SESSION)
        self.assertIn("负责人", str(ctx.exception))
        # 角色串不能冒充会话：actor 用 'main' 也拒
        with self.assertRaises(g.GovernanceError):
            self.declare(foreign["prepared_id"], 2, WORDING_QUOTE, actor="main")

    def test_cross_prep_needs_declaration_for_latest(self):
        built = self.ready_with_owner()
        stale = built["prepared"]["prepared_id"]
        fresh = self.flow.prepare(topic=TOPIC, plan=built["plan"], owner_session=SESSION)
        self.append_quote(2, WORDING_QUOTE)
        # 先给**旧的** prepared 作证：写时可过，但闸用的是最新 prepared ⇒ 仍拒
        self.declare(stale, 2, WORDING_QUOTE)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])
        # 绑最新 prepared 后才放行
        self.declare(fresh["prepared_id"], 2, WORDING_QUOTE)
        gate = self.check(built["plan"])
        self.assertTrue(gate["ok"], gate["problems"])
        self.assertTrue(self.recheck(built)["ok"])

    def test_wrong_quote_future_seq_bool_seq_old_seq_rejected(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        self.append_quote(2, WORDING_QUOTE)

        with self.assertRaises(g.GovernanceError) as ctx:
            self.declare(prepared_id, 2, WORDING_QUOTE + "（改写）")
        self.assertIn("逐字", str(ctx.exception))
        with self.assertRaises(g.GovernanceError) as ctx:
            self.declare(prepared_id, 99, WORDING_QUOTE)
        self.assertIn("已登记", str(ctx.exception))
        for bad in (True, 0, -2, "2", 2.0):
            with self.subTest(seq=bad):
                with self.assertRaises(g.GovernanceError):
                    self.declare(prepared_id, bad, WORDING_QUOTE)
        # 旧 seq（prepare 快照里已有）不能被补签
        with self.assertRaises(g.GovernanceError) as ctx:
            self.declare(prepared_id, 1, "先把通过题数从 3 提到 4，别动题单")
        self.assertIn("快照", str(ctx.exception))
        # 非 list 的显式错误值不能被当成「没声明」
        for bad in (False, 0, "", {}):
            with self.subTest(value=bad):
                with self.assertRaises(g.GovernanceError) as ctx:
                    self.flow.gov.correct_audit(
                        self.report_id("P1"),
                        [{"what": "x", "self_check": "y",
                          "user_update_wording_only": bad}], actor=SESSION)
                self.assertIn("数组", str(ctx.exception))

    # -- ⑤ 旧 raw 附加字段 / 缺版本 / 不匹配事件都不能放行 ------------------

    def test_legacy_raw_field_and_bad_events_cannot_exempt(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        quote_sha = hashlib.sha256(WORDING_QUOTE.encode("utf-8")).hexdigest()
        self.append_quote(2, WORDING_QUOTE)

        # 旧口径：detail_json 里塞任意附加字段（历史行就是这样原样保存调用方输入的）
        state = self.flow.gov.audit_state("P1")
        legacy = [{"what": "旧记录", "self_check": "旧自称",
                   "user_update_wording_only": [{
                       "workflow_prepared_id": prepared_id, "source_session": SESSION,
                       "seq": 2, "quote": WORDING_QUOTE, "quote_sha256": quote_sha,
                       "why": "旧记录自称只是措辞"}]}]
        with self.store.transaction() as conn:
            conn.execute(
                "INSERT INTO gov_audit_corrections(report_id,old_fingerprint,new_fingerprint,"
                "detail_json,actor,created_at) VALUES(?,?,?,?,?,?)",
                (state["report_id"], state["key_fingerprint"], state["key_fingerprint"],
                 json.dumps(legacy, ensure_ascii=False), SESSION, 0))
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])

        # 事件缺版本标记 / 版本不认：保守忽略，不抛异常、也不放行
        for payload in (
                {"report_id": state["report_id"], "user_update_wording_only": {
                    "report_id": state["report_id"], "plan_id": "P1",
                    "corrections_row_id": 1, "detail_sha256": "0" * 64,
                    "items": [{"prepared_id": prepared_id, "owner_session": SESSION,
                               "seq": 2, "quote_sha256": quote_sha}]}},
                {"report_id": state["report_id"], "user_update_wording_only": {
                    "version": "user-update-wording-only/v0",
                    "plan_id": "P1", "corrections_row_id": 1,
                    "detail_sha256": "0" * 64}},
        ):
            with self.store.transaction() as conn:
                self.store.emit(conn, None, "governance_audit_corrected", SESSION, payload)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])

        # 正确事件（本层现算的版本 + 修正行对账）才放行
        self.declare(prepared_id, 2, WORDING_QUOTE)
        gate = self.check(built["plan"])
        self.assertTrue(gate["ok"], gate["problems"])
        self.assertTrue(self.recheck(built)["ok"])

    # -- ⑥ 第二条新原话不能被旧声明覆盖 ------------------------------------

    def test_second_new_quote_needs_its_own_declaration(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        self.append_quote(2, WORDING_QUOTE)
        self.declare(prepared_id, 2, WORDING_QUOTE)
        self.assertTrue(self.check(built["plan"])["ok"])

        second = "再来一条：报告措辞统一成‘本轮设置’。"
        self.append_quote(3, second)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])
        self.assertFalse(self.recheck(built)["ok"])

        self.declare(prepared_id, 3, second)
        gate = self.check(built["plan"])
        self.assertTrue(gate["ok"], gate["problems"])

    # -- ⑥.1 同批两个 prepare 说同一句原话：定位键必须是 (prepared_id, seq) ----------

    def test_same_batch_two_preps_same_seq_lets_current_prep_pass(self):
        """r168 永久回归：一次 correct_audit 里先旧 prep A、后当前 prep B 登记同一 seq。

        旧实现以 `seq` 为解析键（first-wins）只留 A ⇒ 当前准备 B 被误拒；定位键必须
        是 `(prepared_id, seq)`，且仍保留完整绑定的逐项相等（⛔ 不回退 hash-only）。
        """
        built = self.prepare("P1")
        prep_a = built["prepared"]["prepared_id"]
        self.audit_as_owner("P1")
        fresh = self.flow.prepare(topic=TOPIC, plan=built["plan"], owner_session=SESSION)
        prep_b = fresh["prepared_id"]
        self.assertNotEqual(prep_a, prep_b)
        self.assertEqual(self.check(built["plan"])["preparation"]["prepared_id"], prep_b)
        self.append_quote(2, WORDING_QUOTE)

        def binding(prep, why):
            return {"workflow_prepared_id": prep, "source_session": SESSION,
                    "seq": 2, "quote": WORDING_QUOTE, "why": why}

        result = self.flow.gov.correct_audit(
            self.report_id("P1"),
            [{"what": "同批给旧 prep 与当前 prep 登记同一条原话自查",
              "self_check": "同一句原话；先旧后新，两者都是真实准备",
              "user_update_wording_only": [binding(prep_a, "旧准备"),
                                           binding(prep_b, "当前准备")]}],
            actor=SESSION)
        self.assertEqual(len(result["user_update_wording_only"]), 2)

        with self.store.transaction() as conn:
            detail = conn.execute(
                "SELECT detail_json FROM gov_audit_corrections ORDER BY id DESC LIMIT 1"
            ).fetchone()["detail_json"]
            parsed = self.flow._stored_user_update_bindings(detail)
        self.assertEqual(set(parsed), {(prep_a, 2), (prep_b, 2)})

        gate = self.check(built["plan"])
        self.assertTrue(gate["ok"], gate["problems"])
        self.assertEqual(gate["preparation"]["prepared_id"], prep_b)
        recheck = self.recheck(built)
        self.assertTrue(recheck["ok"], recheck)
        self.assertEqual(self.run_row_count(), 0)
        self.assertEqual(self.marker_lines(), [])

    # -- ⑦ 伪造「新版事件」：对不回修正行 / 借别的计划 / 换别的 prepare ----------

    def test_event_items_must_match_stored_correction_row(self):
        built = self.ready_with_owner()
        prepared_id = built["prepared"]["prepared_id"]
        quote_sha = hashlib.sha256(WORDING_QUOTE.encode("utf-8")).hexdigest()
        self.append_quote(2, WORDING_QUOTE)
        # 一条**不含**原话声明的普通修正行：事件再像也不能凭空放行
        self.flow.gov.correct_audit(
            self.report_id("P1"), [{"what": "普通小修", "self_check": "没有原话声明"}],
            actor=SESSION)
        with self.store.transaction() as conn:
            row = conn.execute("SELECT id,detail_json FROM gov_audit_corrections"
                               " ORDER BY id DESC LIMIT 1").fetchone()
        detail_sha = hashlib.sha256(row["detail_json"].encode("utf-8")).hexdigest()
        state = self.flow.gov.audit_state("P1")
        forged = {"report_id": state["report_id"], "user_update_wording_only": {
            "version": g.USER_UPDATE_WORDING_ONLY_VERSION,
            "report_id": state["report_id"], "plan_id": "P1",
            "corrections_row_id": row["id"], "detail_sha256": detail_sha,
            "items": [{"prepared_id": prepared_id, "plan_id": "P1",
                       "report_id": state["report_id"], "owner_session": SESSION,
                       "source_session": SESSION, "seq": 2, "quote_sha256": quote_sha,
                       "quote_chars": len(WORDING_QUOTE), "why": "伪造"}]}}
        with self.store.transaction() as conn:
            self.store.emit(conn, None, "governance_audit_corrected", SESSION, forged)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])

    def test_event_cannot_borrow_another_plans_report(self):
        built = self.ready_with_owner()
        p2 = self.prepare("P2")
        self.audit_as_owner("P2")
        self.append_quote(2, WORDING_QUOTE)
        # P2 自己的自查是合法的（它的报告 / 修正行 / 准备都对得上）
        self.declare(p2["prepared"]["prepared_id"], 2, WORDING_QUOTE, plan_id="P2")
        with self.store.transaction() as conn:
            row = conn.execute("SELECT id,detail_json,report_id FROM gov_audit_corrections"
                               " ORDER BY id DESC LIMIT 1").fetchone()
        detail_sha = hashlib.sha256(row["detail_json"].encode("utf-8")).hexdigest()
        quote_sha = hashlib.sha256(WORDING_QUOTE.encode("utf-8")).hexdigest()
        # 伪造：事件块自称 P1，实际借的是 P2 的真实报告与修正行
        forged = {"report_id": row["report_id"], "user_update_wording_only": {
            "version": g.USER_UPDATE_WORDING_ONLY_VERSION,
            "report_id": row["report_id"], "plan_id": "P1",
            "corrections_row_id": row["id"], "detail_sha256": detail_sha,
            "items": [{"prepared_id": built["prepared"]["prepared_id"], "plan_id": "P1",
                       "report_id": row["report_id"], "owner_session": SESSION,
                       "source_session": SESSION, "seq": 2, "quote_sha256": quote_sha,
                       "quote_chars": len(WORDING_QUOTE), "why": "借 P2 的报告"}]}}
        with self.store.transaction() as conn:
            self.store.emit(conn, None, "governance_audit_corrected", SESSION, forged)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])

    def test_event_cannot_reuse_old_prep_binding_for_current_prep(self):
        built = self.ready_with_owner()
        old_prep = built["prepared"]["prepared_id"]
        fresh = self.flow.prepare(topic=TOPIC, plan=built["plan"], owner_session=SESSION)
        current_prep = fresh["prepared_id"]
        self.append_quote(2, WORDING_QUOTE)
        # 对**旧** prepare 的声明合法落账（stored detail 记的是 old_prep）
        self.declare(old_prep, 2, WORDING_QUOTE)
        with self.store.transaction() as conn:
            row = conn.execute("SELECT id,detail_json FROM gov_audit_corrections"
                               " ORDER BY id DESC LIMIT 1").fetchone()
        detail_sha = hashlib.sha256(row["detail_json"].encode("utf-8")).hexdigest()
        quote_sha = hashlib.sha256(WORDING_QUOTE.encode("utf-8")).hexdigest()
        state = self.flow.gov.audit_state("P1")
        # 伪造：同一句原话、同一 seq / hash，但把 prepared_id 换成当前准备
        forged = {"report_id": state["report_id"], "user_update_wording_only": {
            "version": g.USER_UPDATE_WORDING_ONLY_VERSION,
            "report_id": state["report_id"], "plan_id": "P1",
            "corrections_row_id": row["id"], "detail_sha256": detail_sha,
            "items": [{"prepared_id": current_prep, "plan_id": "P1",
                       "report_id": state["report_id"], "owner_session": SESSION,
                       "source_session": SESSION, "seq": 2, "quote_sha256": quote_sha,
                       "quote_chars": len(WORDING_QUOTE), "why": "换成本轮准备"}]}}
        with self.store.transaction() as conn:
            self.store.emit(conn, None, "governance_audit_corrected", SESSION, forged)
        gate = self.check(built["plan"])
        self.assertFalse(gate["ok"], gate["problems"])
        self.assertIn("未经负责人自查", self.j2(gate["problems"])[0])
        # 换成对当前准备的**真实**声明才放行
        self.declare(current_prep, 2, WORDING_QUOTE)
        self.assertTrue(self.check(built["plan"])["ok"])
        self.assertTrue(self.recheck(built)["ok"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
