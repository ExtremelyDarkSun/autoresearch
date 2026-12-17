# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# MIGRATED-R88: 2026-12-10 22:2x +08:00（r88 admission lane，本地，不推送）
#         从源参考仓 `D:\example-framework\tests\test_topic_goal_pipeline.py` 按字节复制：
#         源 sha256 = 03303BFA20269F7FFDEE255B2DE7EDC4D04A11BAE74409F1D12ECA23337CFD9A。
#         ⛔ 未删改原 12 条判据（原头注整段保留）；本 lane 只**新增**文末「准入集成验收（r88）」一节，
#         并为此加两条 import（真实准入模块 + 已迁准入测试的 Node/Zstandard 纯 helper）。
#         证明范围仍以原头注为准：合成库 / 合成事件 / 临时可信根，不是真实宿主，更不是研究结论。
# GENERATED-BY: DSH subagent（pipeline-round10 跨模块集成测试，2026-12-07 02:07 +08:00）
# LAST-EDIT: 2026-12-07 02:07 +08:00（`Get-Date` 实测；首版）。
# PURPOSE: 只测「现有两件产品能不能接起来」：专题库 → `read_topic_objective()` 生成的 goal objective
#          文本 → 合成 goal 事件 → 临时可信根里的真实 zstd 日志 → `DSHHost._decode`（真 Node 24）→
#          `verify_native_goal()` / `recheck_native_goal()`。⛔ 不新增/不改产品功能、⛔ 不发明弱化的
#          AdmissionProof、⛔ 不接线任何入口；只做测试。
# ORIGIN: 产品件 `kernel/autoresearch/topic_objective.py`（只读文本生成）与
#          `kernel/autoresearch/native_goal_evidence.py`（原生观察判据）；判据语义来自原仓库
#          `框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md` H1（L492，objective 由 DB 生成、逐字
#          `[观察者] 专题：<topic>。`、有 max_goal_rounds）与 H20（L523，缺 goal 时
#          get→create→get，绑定入口不建 goal、不 resume、不自动 resume）；fixture 形状与真实 Node
#          压缩 helper 复用 `tests/test_native_goal_evidence.py`（只 import 其**函数/常量**，⛔ 不
#          import 其 TestCase 类，避免 unittest 发现后重复跑）；DB fixture 写法沿用
#          `tests/test_topic_objective.py`（真实 public topics schema，合成库）。
# CUMULATIVE-DELTA: 首版 **12 条**（按实际 discovery 读数：4+1+1+3+1+2）。**产品只读临时 DB/日志；
#          夹具创建并更新临时数据**（合成 SQLite、合成事件、临时 trusted root），不是「整个测试只读」；
#          ⛔ 不读真实 `~/.dsh` / 真实 DB / 真实 goal；⛔ 不调 SDK/HTTP/goal API；⛔ 不安装/改 profile/ws。
#          覆盖：中文 DB 目标与 criteria 生成后原生观察成功（本机真实解码，临时数据）、空 objective 的固定
#          fallback、marker 必须配本专题、goal/change 快照 objective 显式一致与不一致、goal phase
#          暂停/`complete`、disarmed、预算耗尽、DB 更新后重新生成可观察、**旧正文同 marker 仍被引擎
#          接受**（这是原引擎「不验证 DB 正文来源」的既有边界，如实断言、⛔ 不为理想预期改它）、
#          未知专题生成器拒绝但手写 marker 可被引擎接受（同一既有边界）、DB 更新不影响已签发观察的
#          recheck（引擎只读日志，且本测试**不构成事务准入**）、`NativeGoalEvidence` ≠ `AdmissionProof`、
#          导入 fixture 未漏进 TestCase。⚠️ 不冒充完整 H20：本文件不建真实 goal、不证明真人创建授权、
#          不 claim、不证明「同一真人回合四步」，也不证明观察者介入。
"""# 专题目标文本 → 原生 goal 观察 的跨模块集成测试（合成库 + 临时可信根）。

两件产品各自都有单测；本文件只问一个问题：**A 产出的文本喂给 B 的真实生产入口，会怎样**。
所以这里既不复述 A 的算法细节，也不放宽 B 的判据，只把两边的既有边界（包括不理想的边界）
如实钉住。
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for entry in (ROOT, TESTS):
    if str(entry) not in sys.path:
        sys.path.insert(0, str(entry))

from kernel.autoresearch import native_goal_evidence as n  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402
from kernel.autoresearch.runtime.store import Store  # noqa: E402
from kernel.autoresearch.runtime.topics import Topics  # noqa: E402
from kernel.autoresearch.topic_objective import (  # noqa: E402
    TopicObjectiveError,
    read_topic_objective,
)

#: 只复用 fixture **函数/常量**；⛔ 不 `from ... import <TestCase>`（否则本模块会多跑一遍别人的用例）。
import test_native_goal_evidence as native_fixture  # noqa: E402

#: 复用已迁移准入测试里的**纯 helper**（真实 Node/Zstandard 探测与逐帧压缩）；
#: ⛔ 只 import 模块对象，不把它的 TestCase 类拉进本模块命名空间（见 EvidenceShapeTests 的漏入断言）。
import test_topic_admission as admission_fixture  # noqa: E402
import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402

SESSION = native_fixture.SESSION

#: 独立字面期望（⛔ 不用被测函数自己算）。
CN_TOPIC = 'pipe-cn'
CN_BODY = '把 证据 写全（中文 / emoji ✅）'
CN_CRITERIA = '产物齐全，sha 对得上'
CN_OBJECTIVE = (
    '[观察者] 专题：pipe-cn。目标：把 证据 写全（中文 / emoji ✅）。'
    '验收标准：产物齐全，sha 对得上。'
)
EMPTY_TOPIC = 'pipe-empty'
EMPTY_OBJECTIVE = (
    '[观察者] 专题：pipe-empty。目标：（专题 objective 未填写；按该专题 TOPIC.md 的目标推进）。'
)
KEEP_TOPIC = 'pipe-keep'
KEEP_BODY = '第一版目标正文'
KEEP_CRITERIA = '第一版验收条件'
PAUSED_TOPIC = 'pipe-paused'
UNKNOWN_TOPIC = 'pipe-unknown'
NOW = '2026-01-01T00:00:00.000Z'


class PipelineFixture(unittest.TestCase):
    """真实临时 SQLite（public topics schema）+ 临时 trusted root；每次用完即清。"""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='pipeline_round10_')
        self.addCleanup(self._tmp.cleanup)
        base = Path(self._tmp.name)
        self.root = base / 'ws'
        self.root.mkdir()
        state = self.root / 'state'
        state.mkdir()
        self.db = state / 'topics.sqlite'
        self.topics = Topics(Store(self.db))
        self.topics.create_topic(CN_TOPIC, title='中文目标专题', objective=CN_BODY,
                                 completion_criteria=CN_CRITERIA)
        self.topics.create_topic(EMPTY_TOPIC, title='空目标专题')
        self.topics.create_topic(KEEP_TOPIC, title='会改正文的专题', objective=KEEP_BODY,
                                 completion_criteria=KEEP_CRITERIA)
        self.topics.create_topic(PAUSED_TOPIC, title='暂停专题', objective='暂停也要能读')
        self._raw("UPDATE topics SET status='paused' WHERE id=?", (PAUSED_TOPIC,))
        self.trusted = base / 'trusted'
        self.directory = self.trusted / 'sessions' / 'project' / ('session-' + SESSION)
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'
        self._node_path = None

    # ── DB 侧 ────────────────────────────────────────────────────────────

    def _raw(self, sql: str, args: tuple = ()) -> None:
        conn = self.topics.store.connect()
        try:
            conn.execute(sql, args)
        finally:
            conn.close()

    def generated(self, topic_id: str = CN_TOPIC) -> dict:
        return read_topic_objective(str(self.root), str(self.db), topic_id)

    # ── 事件 / 压缩 / 本机真实解码（临时数据；复用 native 测试的 fixture 与压缩 helper）────

    def rows(self, objective: str | None = None, *, topic_id: str = CN_TOPIC, **kw) -> list:
        """合成 raw rows：header 扁平（真实首行形状），goal.objective 用 DB 生成的文本。

        header 的 `cwd` 指向本测试的**合成工作区**，与 `verify`/`recheck` 传的 `repo_root` 同一个根，
        这样 DB、观察记录、证据根三者不跨工作区。
        """
        text = self.generated(topic_id)['objective'] if objective is None else objective
        kw.setdefault('result_time', n._now_ms() - 1_000)
        kw.setdefault('header_value', native_fixture.header(cwd=str(self.root)))
        return native_fixture.raw_rows(
            goal_value=native_fixture.goal(objective=text), **kw)

    def node(self) -> str:
        if self._node_path is not None:
            return self._node_path
        node = shutil.which('node')
        if not node:
            self.skipTest('本机没有 Node.js，跳过真实 zstd 解压链（产品判据另有注入 decoder 的覆盖）')
        probe = subprocess.run(
            [node, '-e',
             'process.exit(typeof require("node:zlib").zstdCompressSync === "function"'
             ' && typeof require("node:zlib").zstdDecompressSync === "function" ? 0 : 3)'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if probe.returncode != 0:
            self.skipTest(f'本机 Node.js 不支持 Zstandard（rc={probe.returncode}）')
        self._node_path = node
        return node

    def write_log(self, rows: list) -> str:
        """把 rows 每行压成一个独立 zstd frame（**每帧自己带 `\\n`**），写进唯一 v4 日志。"""
        node = self.node()
        source = Path(self._tmp.name) / 'rows.jsonl'
        source.write_text(
            '\n'.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n',
            encoding='utf-8', newline='\n')
        self.assertNotIn(b'\r', source.read_bytes(), 'fixture 源必须是纯 LF，否则测不到无 CR 条件')
        script = Path(self._tmp.name) / 'compress.cjs'
        script.write_text(native_fixture._COMPRESS_SCRIPT, encoding='utf-8')
        error = Path(self._tmp.name) / 'compress.err.txt'
        with error.open('wb') as stream:
            done = subprocess.run([node, str(script), str(source), str(self.log)],
                                  stdin=subprocess.DEVNULL,
                                  stdout=subprocess.DEVNULL, stderr=stream)
        if done.returncode != 0:
            detail = error.read_text(encoding='utf-8', errors='replace')[-800:]
            self.fail(f'临时 zstd fixture 生成失败（rc={done.returncode}）：{detail}')
        return node

    def host(self, node: str) -> DSHHost:
        return DSHHost(self.trusted, node=node)  # decoder=None ⇒ 走真实 Node 解压

    def verify(self, topic_id: str = CN_TOPIC, *, rows: list | None = None):
        """整链：DB → 生成文本 → 合成事件 → 本机真实解码 → 真实生产入口（`repo_root` = 本测试工作区）。"""
        node = self.write_log(self.rows(topic_id=topic_id) if rows is None else rows)
        with mock.patch.object(n, '_host', return_value=self.host(node)), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            return n.verify_native_goal(topic=topic_id, session=SESSION, repo_root=self.root)

    def verify_code(self, topic_id: str, rows: list) -> str:
        node = self.write_log(rows)
        with mock.patch.object(n, '_host', return_value=self.host(node)), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.verify_native_goal(topic=topic_id, session=SESSION, repo_root=self.root)
        return caught.exception.code

    def recheck(self, evidence) -> None:
        """只测**引擎侧复核**，并让它在临时可信根替身下跑（⛔ 不让它落到真实 `~/.dsh`）。

        ⚠️ 本测试**没有**写事务，也没有环境/DB/generation 复核 ⇒ 这里通过**不构成事务准入**，
        只说明「同一证据根、同一日志下复核仍然一致」。
        """
        node = self.node()
        with mock.patch.object(n, '_host', return_value=self.host(node)), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            self.assertIsNone(n.recheck_native_goal(evidence, repo_root=self.root))

    def with_goal_change(self, objective: str | None = None, *, topic_id: str = CN_TOPIC,
                         snapshot_objective: str | None = None) -> list:
        rows = self.rows(objective, topic_id=topic_id, goal_change='create')
        change = next(row for row in rows if row.get('type') == 'goal/change')
        change['data']['goal']['objective'] = (
            snapshot_objective if snapshot_objective is not None
            else (self.generated(topic_id)['objective'] if objective is None else objective))
        return rows


class GeneratedObjectiveAcceptedTests(PipelineFixture):
    def test_db_generated_chinese_objective_through_real_zstd_verify(self):
        evidence = self.verify()
        self.assertIsInstance(evidence, n.NativeGoalEvidence)
        record = evidence.as_record()
        self.assertEqual(CN_OBJECTIVE, record['objective'])
        self.assertEqual(hashlib.sha256(CN_OBJECTIVE.encode('utf-8')).hexdigest(),
                         record['objective_sha256'])
        self.assertEqual(self.generated()['marker'], '[观察者] 专题：pipe-cn。')
        self.assertEqual('observed_armed_at_return', record['state'])
        self.assertEqual('armed', record['returned_activation'])
        self.assertEqual('active', record['phase'])
        self.assertEqual(SESSION, record['header_id'])
        self.assertEqual(str(self.log.resolve()), record['log_path'])
        # DB、header.cwd、记录的 repo_root 必须是**同一个**合成工作区。
        self.assertEqual(str(self.root.resolve()), record['repo_root'])
        self.recheck(evidence)

    def test_empty_objective_fallback_text_is_observable(self):
        result = self.generated(EMPTY_TOPIC)
        self.assertIs(result['used_fallback'], True)
        self.assertEqual(EMPTY_OBJECTIVE, result['objective'])
        evidence = self.verify(EMPTY_TOPIC)
        self.assertEqual(EMPTY_OBJECTIVE, evidence.as_record()['objective'])

    def test_generated_text_for_other_topic_is_rejected_as_mismatch(self):
        rows = self.rows(topic_id=EMPTY_TOPIC)  # 正文 marker 指向 pipe-empty
        self.assertEqual('goal-topic-mismatch', self.verify_code(CN_TOPIC, rows))

    def test_paused_db_topic_still_generates_text_but_paused_goal_is_rejected(self):
        # 跨层：DB status=paused 只影响生成器（仍给文本、但 not_admission）；引擎看的是 **goal phase**。
        generated = self.generated(PAUSED_TOPIC)
        self.assertEqual('paused', generated['status'])
        self.assertIs(generated['not_admission'], True)
        self.assertEqual('[观察者] 专题：pipe-paused。目标：暂停也要能读。', generated['objective'])
        self.assertEqual('goal-unusable',
                         self.verify_code(PAUSED_TOPIC, self.rows(topic_id=PAUSED_TOPIC,
                                                                  phase='paused')))
        self.assertEqual('goal-unusable',
                         self.verify_code(PAUSED_TOPIC, self.rows(topic_id=PAUSED_TOPIC,
                                                                  phase='complete')))


class GoalChangeSnapshotTests(PipelineFixture):
    def test_snapshot_objective_matches_generated_text_and_mismatch_rejected(self):
        rows = self.with_goal_change()
        change = next(row for row in rows if row.get('type') == 'goal/change')
        self.assertEqual(self.generated()['objective'], change['data']['goal']['objective'])
        evidence = self.verify(rows=rows)
        self.assertEqual(CN_OBJECTIVE, evidence.as_record()['objective'])
        bad = self.with_goal_change(snapshot_objective=(
            '[观察者] 专题：pipe-cn。目标：快照里的别的正文。'))
        self.assertEqual('native-goal-changed', self.verify_code(CN_TOPIC, bad))


class GoalStateRejectionTests(PipelineFixture):
    def test_disarmed_and_budget_exhausted_rejected(self):
        self.assertEqual('goal-disarmed',
                         self.verify_code(CN_TOPIC, self.rows(activation='disarmed')))
        self.assertEqual('goal-budget-exhausted',
                         self.verify_code(CN_TOPIC, self.rows(rounds=10, max_rounds=10)))
        # 还剩一轮 ⇒ 接受（预算判据在引擎侧，与 DB 无关）。
        record = self.verify(CN_TOPIC, rows=self.rows(rounds=9, max_rounds=10)).as_record()
        self.assertEqual(9, record['rounds_started'])
        self.assertEqual(10, record['max_goal_rounds'])


class DbEvolutionTests(PipelineFixture):
    def test_db_update_regenerates_a_new_observable_objective(self):
        first = self.generated(KEEP_TOPIC)
        self.topics.set_topic_fields(KEEP_TOPIC, first['version'],
                                     objective='第二版目标正文',
                                     completion_criteria='第二版验收条件')
        second = self.generated(KEEP_TOPIC)
        self.assertEqual(first['version'] + 1, second['version'])
        self.assertNotEqual(first['objective'], second['objective'])
        self.assertEqual('[观察者] 专题：pipe-keep。目标：第二版目标正文。验收标准：第二版验收条件。',
                         second['objective'])
        evidence = self.verify(KEEP_TOPIC, rows=self.rows(topic_id=KEEP_TOPIC))
        self.assertEqual(second['objective'], evidence.as_record()['objective'])

    def test_old_body_with_same_marker_is_still_accepted_by_the_engine(self):
        """**既有边界，如实钉住**：引擎只核 marker 前缀，不验证正文是否仍等于 DB 当前值。

        改库之后拿**旧正文**（marker 相同）造的 goal，`verify_native_goal()` 仍然接受 ——
        这不是本测试要修的东西，也不该为「理想预期」去改引擎；只能如实断言并标注。
        """
        old = self.generated(KEEP_TOPIC)
        self.topics.set_topic_fields(KEEP_TOPIC, old['version'],
                                     objective='改过的正文', completion_criteria='改过的条件')
        new = self.generated(KEEP_TOPIC)
        self.assertNotEqual(old['objective'], new['objective'])
        self.assertTrue(old['objective'].startswith('[观察者] 专题：pipe-keep。'))
        evidence = self.verify(KEEP_TOPIC, rows=self.rows(old['objective'], topic_id=KEEP_TOPIC))
        record = evidence.as_record()
        self.assertEqual(old['objective'], record['objective'])
        self.assertNotEqual(new['objective'], record['objective'])
        # 引擎只把 objective 当**观察到的字符串**记录，不声称它等于 DB 当前值。
        self.assertNotIn('db_objective', record)
        self.assertNotIn('db_version', record)

    def test_recheck_ignores_db_changes_because_the_engine_reads_only_the_log(self):
        evidence = self.verify(KEEP_TOPIC, rows=self.rows(topic_id=KEEP_TOPIC))
        self.topics.set_topic_fields(KEEP_TOPIC, self.generated(KEEP_TOPIC)['version'],
                                     objective='签发之后又改了一次')
        node = self.node()
        with mock.patch.object(n, '_host', return_value=self.host(node)), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            # ⚠️ 只测引擎复核；没有写事务、没有环境/DB/generation 复核 ⇒ 不构成事务准入。
            self.assertIsNone(n.recheck_native_goal(evidence, repo_root=self.root))


class UnknownTopicBoundaryTests(PipelineFixture):
    def test_unknown_topic_rejected_by_generator_but_marker_only_engine_accepts(self):
        with self.assertRaises(TopicObjectiveError) as caught:
            self.generated(UNKNOWN_TOPIC)
        self.assertEqual('topic-not-found', caught.exception.code)
        # 同一个未注册 id，正文是**手写**的匹配 marker ⇒ 原引擎接受（它不读 DB）。
        handwritten = '[观察者] 专题：pipe-unknown。目标：手写正文。'
        evidence = self.verify(UNKNOWN_TOPIC, rows=self.rows(handwritten, topic_id=CN_TOPIC))
        record = evidence.as_record()
        self.assertEqual(UNKNOWN_TOPIC, record['topic'])
        self.assertEqual(handwritten, record['objective'])


class EvidenceShapeTests(PipelineFixture):
    def test_evidence_is_observation_not_admission_proof(self):
        evidence = self.verify()
        record = evidence.as_record()
        self.assertEqual('native-goal-observation', record['kind'])
        self.assertEqual('observed_armed_at_return', record['state'])
        # ⛔ 没有 live 证明字段，也没有真人/准入字段；引擎不签发 AdmissionProof。
        for banned in ('liveVerified', 'armed', 'directHuman', 'admission', 'proof', 'claim'):
            with self.subTest(banned=banned):
                self.assertNotIn(banned, record)
        self.assertIs(self.generated()['not_admission'], True)
        self.assertIs(self.generated()['does_not_create_goal'], True)

    def test_imported_fixture_does_not_leak_foreign_test_cases(self):
        """导入 native fixture 只能带函数/常量；TestCase 类绝不能进本模块命名空间（会重复跑）。"""
        leaked = [name for name, value in globals().items()
                  if isinstance(value, type) and issubclass(value, unittest.TestCase)
                  and value.__module__ != __name__]
        self.assertEqual([], leaked)
        self.assertEqual(native_fixture.__name__, 'test_native_goal_evidence')


# ══════════════════════════════════════════════════════════════════════════════
# 准入集成验收（r88 **新增**；不是又一次日志观察）
#
# 为什么另起一节：本文件原有的 12 条只把「专题库生成的正文」接到 native 观测，**没有**走进准入入口；
# 已迁的 `tests/test_topic_admission.py::RealReadingGateTests` 只用了 **2** 条必读义务。本节把四组
# 集成测试关心的事**接在一条链上**：源 schema 2 的 **8 条**义务形状的 read 配对 + 真实 `get_goal`
# 的 tool-call/result 读回 → 同一条合成 zstd 日志 → `prepare_admission()` → 真实写事务里的
# `check_decision(conn=)`。然后逐项把「marker 相同、正文不同」「缺完整阅读证据」「错会话」「过期」
# 「准备后改库」拒掉，并要求每次拒绝都 **0 接手写、0 签发**；最后证明 schema 1 的 8 条**不能**冒充
# schema 2 的 8 条。
#
# ⛔ 不读真实 `~/.dsh` / 真实日志 / 真实专题库；⛔ 不调真实 goal / HTTP；⛔ 不改任何产品判据，
# ⛔ 不把 `native` 层说成已核 DB 全文（native 仍只强校 marker；DB 全文比对在准入层）。
# 这不证明真实宿主已部署，也不证明研究结论成立。
# ══════════════════════════════════════════════════════════════════════════════

ACCEPT_TOPIC = 'finetune'
ACCEPT_BODY = '把 证据 写全（中文 / emoji ✅）'
ACCEPT_CRITERIA = '产物齐全，sha 对得上'
ACCEPT_MARKER = '[观察者] 专题：finetune。'
#: 源 schema 2 的 8 条义务 id（顺序 = 清单顺序；⛔ 不重排成公开 schema 1 的 4 条）。
SCHEMA2_IDS = ['R1', 'R2', 'R3', 'T1', 'R5', 'R6', 'R7', 'R8']
#: 8 条义务的**形状**（路径照抄源清单的相对位置；正文是合成夹具，每行都标 `synthetic`）。
SCHEMA2_DOCS = {
    'R1': 'AutoDL实验/框架/CONTEXT_LOADING.md',
    'R2': 'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md',
    'R3': 'AutoDL实验/框架/TOPICS_RUNBOOK.md',
    'T1': 'AutoDL实验/实验分析/topics/{topic}/STATUS.md',
    'R5': 'AutoDL实验/实验记录/EXPERIMENT_RULES.md',
    'R6': 'AutoDL实验/框架/PLAN_AUTHORING.md',
    'R7': 'AutoDL实验/框架/LOOP_RUNBOOK.md',
    'R8': 'AutoDL实验/实验分析/MECHANISMS.md',
}
TAIL_TOTAL = 237
TAIL_REQUIRED = 200
TAIL_START = TAIL_TOTAL - TAIL_REQUIRED + 1
#: 公开 schema 1 现行的 9 条（researcher/open，含 `{topic}` 专题目标/现状两条与实验规则 R12）；
#: ⛔ 与上面 8 条不是同一集合，也不等价。
PUBLIC_SCHEMA1_IDS = ['R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12']


def _schema2_rel(entry_id: str) -> str:
    return SCHEMA2_DOCS[entry_id].replace('{topic}', ACCEPT_TOPIC)


def _synthetic_doc(entry_id: str, count: int) -> list:
    """合成正文：每行都显式标 `synthetic fixture only`，⛔ 不冒充任何真实文档正文。"""
    return [f'synthetic fixture only | {entry_id} line {index:03d} | 测试合成短正文'
            for index in range(1, count + 1)]


def _write_schema2_contract(root: Path) -> Path:
    """把源 8 条义务的**形状**写成 schema 2 清单（路径/形态照抄，正文仍是合成夹具）。"""
    entries = []
    for entry_id in SCHEMA2_IDS:
        entry = {'id': entry_id, 'role': 'main', 'phase': 'open',
                 'path': SCHEMA2_DOCS[entry_id], 'why': '合成义务'}
        if entry_id == 'T1':
            entry['tail_lines'] = TAIL_REQUIRED
        else:
            entry['full'] = True
        entries.append(entry)
    path = root / 'AutoDL实验' / '框架' / 'contracts' / 'reading_required.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps({'schema': 2, 'entries': entries}, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8', newline='\n')
    return path


def _forbidden_home(*_args, **_kwargs):
    raise AssertionError('准入链不应读真实 home：⛔ 不许落到真实 ~/.dsh 日志')


class AdmissionIntegrationAcceptanceTests(unittest.TestCase):
    """8 条义务 shape + 真实 get_goal 读回 → `prepare_admission` → 写事务内 `check_decision`。

    patch 只有两处（与已迁准入测试同一口径）：`native_goal_evidence._host` 指向**临时可信根**、
    `DSH_SESSION_ID`。⛔ 不 mock `reading_evidence.evaluate` / `verify_native_goal` /
    `recheck_native_goal` / `check_decision`：它们都真跑在同一条真 Node 解压出来的 raw rows 上。
    """

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix='r88_admission_acceptance_')
        self.addCleanup(self._tmp.cleanup)
        self.base = Path(self._tmp.name)
        self.trusted = self.base / 'trusted'
        self.ws = (self.base / 'ws').resolve()
        self.ws.mkdir()
        (self.ws / 'state').mkdir()
        self.db = self.ws / 'state' / 'topics.sqlite'
        # 真实临时 SQLite（public topics schema）：期望正文的唯一来源是这条真实专题行。
        self.topics = Topics(Store(self.db), workspace_root=str(self.ws))
        self.topics.create_topic(ACCEPT_TOPIC, title='验收专题', objective=ACCEPT_BODY,
                                 completion_criteria=ACCEPT_CRITERIA)
        self.topics.configure_workspace(ACCEPT_TOPIC, 0, absolute_path=str(self.ws / 'wt'),
                                        branch='finetune-b1')
        self.expected = topic_admission.build_objective(ACCEPT_TOPIC, ACCEPT_BODY,
                                                        ACCEPT_CRITERIA)
        self.docs = {entry_id: _synthetic_doc(entry_id,
                                              TAIL_TOTAL if entry_id == 'T1' else 5)
                     for entry_id in SCHEMA2_IDS}
        for entry_id in SCHEMA2_IDS:
            path = self.ws / _schema2_rel(entry_id)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('\n'.join(self.docs[entry_id]) + '\n',
                            encoding='utf-8', newline='\n')
        self.contract = _write_schema2_contract(self.ws)
        self.directory = self.trusted / 'sessions' / 'project' / ('session-' + SESSION)
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'
        self.node = admission_fixture._node_bin()
        if not self.node:
            self.skipTest('本机没有可用 Node.js/Zstandard：跳过真实压缩/解压链（不是通过）')
        host_patch = mock.patch.object(n, '_host',
                                       return_value=DSHHost(self.trusted, node=self.node))
        host_patch.start()
        self.addCleanup(host_patch.stop)
        env_patch = mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False)
        env_patch.start()
        self.addCleanup(env_patch.stop)

    # ── fixture ─────────────────────────────────────────────────────────
    def read_pairs(self, *, skip=(), t1_shown: int = TAIL_REQUIRED, seq_start: int = 12) -> list:
        """8 条义务的 `read` call/result 配对（真实返回形状：`行号: 正文`）。"""
        rows, seq = [], seq_start
        for entry_id in SCHEMA2_IDS:
            if entry_id in skip:
                continue
            lines = self.docs[entry_id]
            if entry_id == 'T1':
                shown = lines[-t1_shown:]
                offset, limit = TAIL_TOTAL - t1_shown + 1, t1_shown
            else:
                shown, offset, limit = lines, 1, 2000
            text = '\n'.join(f'{offset + index}: {line}'
                             for index, line in enumerate(shown))
            call_id = 'call-read-' + entry_id
            rows.append(native_fixture.call(
                seq, 'read', call_id,
                {'file_path': str(self.ws / _schema2_rel(entry_id)),
                 'offset': offset, 'limit': limit},
                time_ms=n._now_ms() - 3_000))
            rows.append(native_fixture.result(seq + 1, call_id, text,
                                              time_ms=n._now_ms() - 2_000))
            seq += 2
        return rows

    def rows(self, *, objective: str | None = None, read_pairs: list | None = None) -> list:
        """同一条日志：8 条 read 配对在前，真实 `get_goal` call/result 在后（原生判据要求）。

        ⚠️ 顺序不是夹具口味：`native_goal_evidence._current_shell()` 要求 witness（`get_goal` 返回）
        之后的事件只能是**一个尚未完成的**同步 shell call —— 所以真实日志里 read 配对必然在 goal
        之后**不出现**带返回的 tool/call。这里因此把 read 配对放在 `get_goal` 之前，
        `step/end`→`step/start`→`pwsh` 的自锚尾部照原 fixture 保留。
        """
        header = native_fixture.header(cwd=str(self.ws))
        goal_value = native_fixture.goal(
            objective=self.expected if objective is None else objective)
        rows = [
            header,
            {'type': 'turn/start', 'seq': 1, 'time': 2, 'data': {'turn': 1}},
            {'type': 'user/message', 'seq': 2, 'time': 4, 'data': {
                'role': 'user', 'content': [{'type': 'text', 'text': 'go'}],
                'source': {'kind': 'goal', 'goalId': native_fixture.GOAL_ID,
                           'revision': 1, 'round': 0}}},
        ]
        rows.extend(list(read_pairs or []))
        rows.extend([
            native_fixture.call(40, 'get_goal', 'call-get', {},
                                time_ms=n._now_ms() - 1_000),
            native_fixture.result(41, 'call-get',
                                  native_fixture.result_payload(goal_value, 'armed'),
                                  time_ms=n._now_ms()),
            {'type': 'step/end', 'seq': 60, 'time': 7, 'data': {'turn': 1, 'step': 1}},
            {'type': 'step/start', 'seq': 61, 'time': 8, 'data': {'turn': 1, 'step': 2}},
            {'type': 'assistant/message', 'seq': 62, 'time': 9, 'data': {
                'turn': 1, 'step': 2, 'message': {'role': 'assistant', 'content': []}}},
            native_fixture.call(63, 'pwsh', 'call-shell',
                                {'command': native_fixture.SHELL_COMMAND},
                                step=2, time_ms=10),
        ])
        return rows

    def build_log(self, rows: list) -> None:
        admission_fixture._compress_rows(self.base, self.node, rows, self.log)
        self.assertNotIn(b'\r', (self.base / 'rows.jsonl').read_bytes(),
                         'fixture 源必须是纯 LF，否则测不到无 CR 条件')

    def db_fingerprint(self):
        """库的**逻辑指纹**（专题行内容 + 各表行数）：用来证明拒绝时 0 接手写。"""
        conn = Store(self.db).connect()
        try:
            tables = sorted(row[0] for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"))
            counts = tuple((table, conn.execute(
                f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]) for table in tables)
            row = conn.execute(
                'SELECT id,status,version,objective,completion_criteria,generation,'
                'updated_by FROM topics WHERE id=? COLLATE BINARY',
                (ACCEPT_TOPIC,)).fetchone()
        finally:
            conn.close()
        return counts, tuple(row) if row is not None else None

    def prepare(self, *, session: str = SESSION):
        return topic_admission.prepare_admission(
            workspace_root=str(self.ws), topic=self.topics.get_topic(ACCEPT_TOPIC),
            session=session, db_path=str(self.db))

    def check_in_transaction(self, proof, *, session: str = SESSION, generation: int = 0):
        """在**真实写事务**里跑复核；放行后才允许后续写落盘（拒绝则一行不写）。"""
        topics = Topics(Store(self.db), workspace_root=str(self.ws))
        with topics.store.transaction() as conn:
            topic_admission.check_decision(
                proof, topic_id=ACCEPT_TOPIC, session=session, generation=generation,
                env={'DSH_SESSION_ID': session}, workspace_root=str(self.ws),
                db_path=str(self.db), conn=conn)
            conn.execute("INSERT INTO topic_sessions"
                         " (topic_id,session_id,generation,status,opened_at,actor)"
                         " VALUES (?,?,1,'open','1999-01-01T00:00:00Z','main')",
                         (ACCEPT_TOPIC, SESSION))
            conn.execute("UPDATE topics SET generation=1, updated_by='admission-ok'"
                         " WHERE id=?", (ACCEPT_TOPIC,))
        return topics

    # ── 正例：8 条义务 + 真实 goal 读回 → 准入 → 写事务复核 → 落盘 ────────
    def test_eight_obligations_pair_with_real_goal_readback_through_real_chain(self):
        """专题库生成的**完整** goal 正文与真实 `get_goal` tool-call/result 读回逐字配对。"""
        rows = self.rows(read_pairs=self.read_pairs())
        self.build_log(rows)
        before = self.db_fingerprint()
        proofs_before = len(topic_admission._ISSUED_PROOFS)

        proof = self.prepare()

        # 准备阶段：0 写库、0 签发前的中间态（prepare 只在最后签发一份 proof）。
        self.assertEqual(before, self.db_fingerprint(), 'prepare 改动了专题库')
        self.assertEqual(proofs_before + 1, len(topic_admission._ISSUED_PROOFS))

        reading = proof.reading
        self.assertEqual('GREEN', reading['verdict'])
        self.assertIs(True, reading['ok'])
        self.assertEqual(2, reading['contract_schema'])
        self.assertEqual('main', reading['role'])
        self.assertEqual('open', reading['phase'])
        self.assertEqual(SCHEMA2_IDS, reading['required_ids'])
        self.assertEqual(SCHEMA2_IDS, [entry['id'] for entry in reading['entries']])
        self.assertTrue(all(entry['state'] == 'GREEN' for entry in reading['entries']))
        self.assertEqual(8, reading['tool_calls_read'])
        self.assertEqual(0, reading['truncated_reads'])
        self.assertEqual(0, reading['unverified_reads'])
        # 8 条义务里 T1 是 tail 200：判词里的区间必须是最后 200 行，⛔ 不是整份
        t1 = next(entry for entry in reading['entries'] if entry['id'] == 'T1')
        self.assertEqual([TAIL_START, TAIL_TOTAL], t1['range'])
        # 目标绑定：期望正文 == 真实专题行按同一算法生成的那一份；native 读回必须**逐字**相同。
        self.assertEqual(self.expected, proof.objective['objective'])
        self.assertEqual(self.expected, proof.evidence['objective'])
        self.assertEqual('topic-objective', proof.objective['source'])
        self.assertEqual(topic_admission.OBJECTIVE_READER, proof.objective['reader'])
        self.assertIs(False, proof.objective['used_fallback'])
        # **配对**：必读判词与原生观测来自**同一条**合成日志（同一次落盘、同一绝对路径）。
        self.assertEqual(self.log.resolve(), Path(reading['log_path']).resolve())
        self.assertEqual(self.log.resolve(), Path(proof.evidence['log_path']).resolve())
        # 真实 `get_goal` 见证：有 get_goal，⛔ 没有任何 create_goal（不新建、不覆盖目标）。
        call_names = [row.get('data', {}).get('name') for row in rows
                      if row.get('type') == 'tool/call']
        self.assertIn('get_goal', call_names)
        self.assertNotIn('create_goal', call_names)

        # 真实写事务：复核通过后才允许后续写落盘。
        topics = self.check_in_transaction(proof)
        after = topics.get_topic(ACCEPT_TOPIC)
        self.assertEqual('admission-ok', after['updated_by'])
        self.assertEqual(1, after['generation'])
        self.assertEqual(1, len(topics.list_sessions(ACCEPT_TOPIC)))

        record = topic_admission.admission_record(proof)
        self.assertEqual('GREEN', record['reading']['verdict'])
        self.assertEqual(SCHEMA2_IDS, record['reading']['required_ids'])
        self.assertEqual('not-proven-vs-source-schema2-eight',
                         record['reading']['equivalence'])
        self.assertIs(True, record['objective']['bound'])
        self.assertEqual(topic_admission.OBJECTIVE_SOURCE, record['objective']['source'])
        self.assertEqual(self.expected, record['goal']['objective'])
        for banned in ('liveVerified', 'directHuman'):
            self.assertNotIn(banned, record)

    # ── 反例一：marker 相同、正文不是专题库生成的那一份 ─────────────────────
    def test_same_marker_different_body_is_denied_with_zero_takeover_writes(self):
        foreign_bodies = {
            'another-topic-body': ACCEPT_MARKER + '目标：另一个专题的正文。',
            'same-body-other-criteria': (
                ACCEPT_MARKER + '目标：' + ACCEPT_BODY + '。验收标准：另一套验收条件。'),
        }
        for label, objective in foreign_bodies.items():
            with self.subTest(case=label):
                self.assertTrue(objective.startswith(ACCEPT_MARKER),
                                '反例必须与专题 marker 相同，才测得到「marker 不算全文」')
                self.assertNotEqual(self.expected, objective)
                self.build_log(self.rows(objective=objective, read_pairs=self.read_pairs()))
                before = self.db_fingerprint()
                proofs_before = len(topic_admission._ISSUED_PROOFS)
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare()
                exc = caught.exception
                self.assertEqual('goal-objective-mismatch', exc.code)
                self.assertIs(True, exc.detail['marker_matched'])
                self.assertEqual(self.expected, exc.detail['expected_objective'])
                self.assertEqual(objective, exc.detail['returned_objective'])
                self.assertNotEqual(exc.detail['expected_sha256'],
                                    exc.detail['returned_sha256'])
                self.assertEqual(before, self.db_fingerprint())
                self.assertEqual(proofs_before, len(topic_admission._ISSUED_PROOFS))

    # ── 反例二：缺完整阅读证据（MISSING / 少 1 行的 PARTIAL）────────────────
    def test_incomplete_reading_evidence_is_denied_with_zero_takeover_writes(self):
        for missing in ('R8', 'R3'):
            with self.subTest(missing=missing):
                self.build_log(self.rows(read_pairs=self.read_pairs(skip=(missing,))))
                before = self.db_fingerprint()
                proofs_before = len(topic_admission._ISSUED_PROOFS)
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare()
                exc = caught.exception
                self.assertEqual('reading-red', exc.code)
                states = {entry['id']: entry['state']
                          for entry in exc.reading['entries']}
                self.assertEqual('MISSING', states[missing])
                self.assertEqual([missing],
                                 [entry_id for entry_id, state in states.items()
                                  if state != 'GREEN'])
                self.assertEqual(before, self.db_fingerprint())
                self.assertEqual(proofs_before, len(topic_admission._ISSUED_PROOFS))
        # T1 只读 199 行（少 1 行）⇒ PARTIAL/RED：⛔ 不是「差不多算读完」。
        self.build_log(self.rows(read_pairs=self.read_pairs(t1_shown=TAIL_REQUIRED - 1)))
        before = self.db_fingerprint()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        exc = caught.exception
        self.assertEqual('reading-red', exc.code)
        states = {entry['id']: entry['state'] for entry in exc.reading['entries']}
        self.assertEqual('PARTIAL', states['T1'])
        self.assertEqual(['T1'],
                         [entry_id for entry_id, state in states.items()
                          if state != 'GREEN'])
        self.assertEqual(before, self.db_fingerprint())

    # ── 反例三：错会话（准备阶段 / 写事务阶段都不许冒名）────────────────────
    def test_wrong_session_is_denied_at_both_stages_with_zero_takeover_writes(self):
        self.build_log(self.rows(read_pairs=self.read_pairs()))
        before = self.db_fingerprint()
        proofs_before = len(topic_admission._ISSUED_PROOFS)
        with mock.patch.dict(os.environ, {'DSH_SESSION_ID': native_fixture.OTHER}, clear=False):
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.prepare()
        self.assertEqual('session-mismatch', caught.exception.code)
        self.assertEqual(before, self.db_fingerprint())
        self.assertEqual(proofs_before, len(topic_admission._ISSUED_PROOFS))
        # 写事务阶段：签发时是 SESSION，事务里拿别的会话 ⇒ 拒绝，且一行不写。
        proof = self.prepare()
        edited = self.db_fingerprint()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check_in_transaction(proof, session=native_fixture.OTHER)
        self.assertEqual('admission-session-mismatch', caught.exception.code)
        self.assertEqual(edited, self.db_fingerprint())

    # ── 反例四：过期 proof（120s TTL）在写事务里被拒 ────────────────────────
    def test_expired_proof_is_denied_in_write_transaction_with_zero_takeover_writes(self):
        self.build_log(self.rows(read_pairs=self.read_pairs()))
        proof = self.prepare()
        before = self.db_fingerprint()
        clock = mock.Mock()
        clock.time.return_value = proof.expires_at + 5.0
        with mock.patch.object(topic_admission, 'time', clock):
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.check_in_transaction(proof)
        self.assertEqual('admission-expired', caught.exception.code)
        self.assertEqual(before, self.db_fingerprint(),
                         '过期拒绝后库被改过（应是 0 接手写）')

    # ── 反例五：准备后改库正文（当前事务内按当前行重算复核）──────────────────
    def test_db_objective_edited_after_prepare_is_denied_in_transaction(self):
        self.build_log(self.rows(read_pairs=self.read_pairs()))
        proof = self.prepare()
        current = self.topics.get_topic(ACCEPT_TOPIC)
        self.topics.set_topic_fields(ACCEPT_TOPIC, current['version'],
                                    objective='准备之后被改过的正文')
        edited = self.db_fingerprint()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check_in_transaction(proof)
        self.assertEqual('admission-objective-changed', caught.exception.code)
        self.assertEqual(edited, self.db_fingerprint(),
                         '复核只拒绝：⛔ 不回滚、⛔ 不代写')
        self.assertEqual('准备之后被改过的正文',
                         self.topics.get_topic(ACCEPT_TOPIC)['objective'])

    # ── schema 1（现行 9 条公开义务）⛔ 不冒充 schema 2（8 条）等价 ───────────────
    def test_schema1_four_obligations_do_not_substitute_for_schema2_eight(self):
        schema2 = topic_admission.inspect_required_reading(str(self.ws), ACCEPT_TOPIC)
        # 公开 schema 1 清单按字节复制到**另一个**临时 root：旧位置 + 显式 path_base=workspace。
        ws1 = self.base / 'ws-schema1'
        ws1.mkdir()
        for name in ('reading_required.json', 'CONTRACT.md', 'context_budget.md',
                     'framework_expectations.md', 'plan.md'):
            target = ws1 / 'kernel' / 'contracts' / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / 'kernel' / 'contracts' / name, target)
        analysis = ws1 / 'project' / 'AutoDL实验' / '实验分析'
        analysis.mkdir(parents=True, exist_ok=True)
        (analysis / 'WAITING.md').write_text('合成等待册\n', encoding='utf-8', newline='\n')
        (analysis / 'MECHANISMS.md').write_text('# 跨专题机制清单\n\n合成机制册\n',
                                                encoding='utf-8', newline='\n')
        # 实验规则（R12）：合成正文；⛔ 不复制真实规则材料。
        rules = ws1 / 'project' / 'AutoDL实验' / '实验记录'
        rules.mkdir(parents=True, exist_ok=True)
        (rules / 'EXPERIMENT_RULES.md').write_text('# 合成实验规则\n\n## 1 开工前的研究要求\n合成\n',
                                                   encoding='utf-8', newline='\n')
        topics = analysis / 'topics' / ACCEPT_TOPIC
        topics.mkdir(parents=True, exist_ok=True)
        (topics / 'TOPIC.md').write_text('# 合成专题\n\n## 1 最终目的\n合成目标\n',
                                         encoding='utf-8', newline='\n')
        (topics / 'STATUS.md').write_text('# 合成专题 · 研究现状\n\n## 2 一句话现状\n合成现状\n',
                                          encoding='utf-8', newline='\n')
        schema1 = topic_admission.inspect_required_reading(str(ws1), ACCEPT_TOPIC)

        ids2 = [item['id'] for item in schema2['required']]
        ids1 = [item['id'] for item in schema1['required']]
        self.assertEqual(SCHEMA2_IDS, ids2)
        self.assertEqual(PUBLIC_SCHEMA1_IDS, ids1)
        self.assertNotEqual(set(ids1), set(ids2))
        self.assertEqual(2, schema2['schema'])
        self.assertEqual(1, schema1['schema'])
        self.assertEqual('main', schema2['role'])
        self.assertEqual('researcher', schema1['role'])
        # 两侧都**显式**标注等价未证（schema 1 判绿也不写「源 8 条通过」）。
        self.assertEqual('not-proven-vs-source-schema2-eight', schema2['equivalence'])
        self.assertEqual('not-proven-vs-source-schema2-eight', schema1['equivalence'])

        # 机制：schema 2 的绿判词**过不了** schema 1 的义务核对（role 与 required 都对不上）。
        self.build_log(self.rows(read_pairs=self.read_pairs()))
        proof = self.prepare()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.validate_reading_payload(
                dict(proof.reading), session=SESSION, topic=ACCEPT_TOPIC,
                required=[(item['id'], item['path']) for item in schema1['required']],
                role='researcher')
        self.assertEqual('reading-schema-invalid', caught.exception.code)
        # 反过来：只有 schema 1 的现行 9 条 ⇒ 对 schema 2 的 8 条是「必读集合不完整」。
        schema1_payload = {
            'ok': True, 'verdict': 'GREEN', 'session': SESSION, 'role': 'researcher',
            'phase': 'open', 'contract_schema': 1,
            'entries': [{'id': item['id'], 'path': item['path'], 'state': 'GREEN'}
                        for item in schema1['required']],
        }
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.validate_reading_payload(
                schema1_payload, session=SESSION, topic=ACCEPT_TOPIC,
                required=[(item['id'], item['path']) for item in schema2['required']],
                role='researcher')
        self.assertEqual('reading-incomplete', caught.exception.code)
        self.assertEqual(SCHEMA2_IDS, caught.exception.detail['required'])
        self.assertEqual(sorted(PUBLIC_SCHEMA1_IDS), caught.exception.detail['reported'])

    # ── 合成 Node 压缩日志可用；⛔ 绝不读真实 DSH 日志 ──────────────────────
    def test_synthetic_node_zstd_log_is_usable_and_real_home_is_never_read(self):
        rows = self.rows(read_pairs=self.read_pairs())
        self.build_log(rows)
        raw = self.log.read_bytes()
        self.assertEqual(b'\x28\xb5\x2f\xfd', raw[:4],
                         '合成日志不是真实 zstd frame（Node zstdCompressSync）')
        decoded = DSHHost(self.trusted, node=self.node)._decode(self.log)
        self.assertEqual(len(rows), len(decoded), '真实 Node 解压出的行数与写入不一致')
        self.assertEqual(rows[0], decoded[0])
        # 整条准入链里⛔ 不许碰真实 home：碰了就直接失败（不是「大概没读」）。
        with mock.patch.object(Path, 'home', _forbidden_home):
            proof = self.prepare()
        self.assertEqual('GREEN', proof.reading['verdict'])
        # 对照：默认真实宿主根**确实**会去读 home ⇒ 上面的护栏有区分力，不是永真断言。
        fake_home = self.base / 'fake-home'
        with mock.patch.object(Path, 'home', return_value=fake_home):
            self.assertEqual((fake_home / '.dsh').resolve(), DSHHost().root)
        # 证据根只可能是本次临时可信根。
        self.assertEqual(self.log.resolve(), Path(proof.reading['log_path']).resolve())
        self.assertTrue(Path(proof.reading['log_path']).resolve()
                        .is_relative_to(self.trusted.resolve()))
        # 对照：把非 zstd 内容伪装成 `session.v4.jsonl.zstd` ⇒ 链路只能拒绝。
        trusted_plain = self.base / 'trusted-plain'
        directory = trusted_plain / 'sessions' / 'project' / ('session-' + SESSION)
        directory.mkdir(parents=True)
        (directory / 'session.v4.jsonl.zstd').write_bytes(b'{"type": "session"}\n')
        proofs_before = len(topic_admission._ISSUED_PROOFS)
        with mock.patch.object(n, '_host',
                               return_value=DSHHost(trusted_plain, node=self.node)):
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.prepare()
        self.assertEqual('reading-unreadable', caught.exception.code)
        self.assertEqual(proofs_before, len(topic_admission._ISSUED_PROOFS))


if __name__ == '__main__':
    unittest.main(verbosity=2)
