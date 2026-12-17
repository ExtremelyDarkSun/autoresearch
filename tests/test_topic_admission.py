# GENERATED-BY: DSH subagent（archive-author-12，parent archive-author-13，2026-12-07 11:49 +08:00）
# LAST-EDIT: 2026-12-09 17:56 +08:00（round29：goal-null hint 不再给可执行缺参 create_goal）
# PURPOSE: 证明 `kernel/autoresearch/topic_admission.py` 的 proof 核心真的按原 `topic_admission.py` 的判据工作：
#          伪 dict / 自造 proof / 摘要被改 / 过期 / 未来签发 / 跨 topic·session·env·generation·root·db 全拒；
#          生产入口在 reading 验证器缺失时**固定** `reading-verifier-unavailable` 且不签发任何 proof；
#          `check_decision` 在**真实 BEGIN IMMEDIATE 写事务**里放行则后续写落盘、拒绝则一行不写。
# ORIGIN: kernel/autoresearch/topic_admission.py（被测实现）；
#          原仓库 `AutoDL实验/框架/code/runtime/topic_admission.py` L423-521 / L602-672 / L675-714
#          （proof 签发·摘要·TTL·写事务复核·记录形状）与同目录 `test_topic_admission.py` 的用例分组；
#          kernel/autoresearch/native_goal_evidence.py（recheck/verify 的真实签名，测试里显式 patch）；
#          kernel/autoresearch/runtime/topics.py + store.py（真实 topics schema 与 BEGIN IMMEDIATE）。
# CUMULATIVE-DELTA: 首版。⛔ 不读宿主日志、⛔ 不调真实 goal、⛔ 不碰真实专题库、⛔ 不联网、⛔ 不装插件、
#          ⛔ 不改任何产品文件。native 观察记录与 reading 判词都是**测试夹具**（本仓库没有 gate），
#          所以本文件⛔ 不证明「读取证据已接上」——它证明的是「没有证据时一律拒绝」。
#          2026-12-07 补：按验收要求把**夹具来源**写清并加一条反向证据 ——
#          ① `reading={'ok': True, ...}` 与 `evidence_record()` 复用原 test_topic_admission.py
#            L50-75 的夹具形状（`fake_reading` / `evidence_record`），**不是**真实读取/真实 goal 证据；
#          ② `recheck_native_goal` / `verify_native_goal` 全程 patch，**mock 不是真实证据**；
#          ③ 本轮**没有**新增真实 native 压缩日志链（原 L305-383 的 synthetic zstd → 真 loader → admit
#            端到端用例**未移植**，见 round11 简报缺口）；
#          ④ 新增 `test_post_gate_chain_is_structurally_complete_with_fixtures`：用**夹具**证明
#            「gate 之后把真实 reading 原样传入、并核 required 完整性」这段链路没写坏（防 `reading={}`
#            那种永红缺陷）；⛔ 该用例不是生产证据，通过也不代表准入可用。
#            ⛔ 已按父要求**删除**「公开 Topics.open_session 还没接准入」这类把移植缺口固化成回归契约的
#            断言：未接入状态只写在 round11 简报里，不写进测试成功数。
#          round29（2026-12-09 18:00）：goal-null hint 用例改为 2 条 —— 可执行列表只剩 `get_goal`
#          （⛔ 不含缺必填 `max_goal_rounds` 的 create_goal）、`pending_native_tool` 为
#          `executable:false` 模板且 `required_arguments=['max_goal_rounds']`、objective 逐字、
#          ⛔ 无固定轮数（20/40/60）；8 条 `how_to_attach_observer` 与 `requires_direct_human` 不变。
#          round16（2026-12-07 13:04）：闭合已证实缺口「marker 正确但正文不是专题库生成文本也能准入」：
#          ① `AdmissionCase` 先建**真实专题行**，期望目标文本用生产同一份 `read_topic_objective()` 生成；
#          ② 新增 `ObjectiveBindingTests`（16 条）：marker 对但正文错 / 正文对但标准错 / 伪造 topic dict /
#            缺库·缺表·缺列 / 准备后改正文或标准在事务内拒 / 无关字段编辑不误拒 / 绑定进摘要 /
#            行缺失·表缺失·状态或代际变化·连接不是同一个库；
#          ③ `RealReadingGateTests` 新增 5 条（真 zstd/Node/native/reading 链）：正例绑定真实库正文、
#            marker 对正文错拒、正文对标准错拒、准备后改正文/标准在事务内拒、只改标题不误拒；
#          ④ `check_decision` 新增**必填** `conn`（当前写事务连接）⇒ 本文件的 `check()` 助手显式传连接。
"""专题接手准入核心的真实行为测试（临时 SQLite + 显式 patch 的 native recheck）。"""
from __future__ import annotations

import hashlib
import inspect
import json
import os
import pickle
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
TESTS = Path(__file__).resolve().parent
for entry in (ROOT, TESTS):
    if str(entry) not in sys.path:
        sys.path.insert(0, str(entry))

import kernel.autoresearch.topic_admission as topic_admission  # noqa: E402
from kernel.autoresearch import native_goal_evidence as nge  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402
from kernel.autoresearch.native_goal_evidence import NativeGoalError  # noqa: E402
from kernel.autoresearch.runtime.store import Store  # noqa: E402
from kernel.autoresearch.runtime.topics import Topics  # noqa: E402
from kernel.autoresearch.topic_objective import read_topic_objective  # noqa: E402

#: 只复用 fixture 的 `raw_rows`/`header`/压缩 helper 常量；⛔ 不 import 其 TestCase 类。
import test_native_goal_evidence as native_fixture  # noqa: E402

TOPIC = 'finetune'
TOPIC_DOTTED = 'finetune.v2'          # 原 TOPIC_RE 允许点；公开 topic_objective 的入口形状不允许
SESSION = '11111111-1111-4111-8111-111111111111'
SESSION_B = '22222222-2222-4222-8222-222222222222'
ENV_A = {'DSH_SESSION_ID': SESSION}
MARKER = '[观察者] 专题：finetune。'
#: 夹具里**真实专题行**的正文/验收标准（期望 goal objective 由它们在库里生成）。
TOPIC_OBJECTIVE = '提高线上分数：把 X 类题通过率从 A 提到 B'
TOPIC_CRITERIA = '线上分数提高且推理时间不增加'


def evidence_record(*, session=SESSION, topic=TOPIC, objective=None):
    """原生观察记录的**夹具**形状（字段与 native_goal_evidence 产出一致，但值是自己造的）。"""
    return {
        'kind': 'native-goal-observation',
        'session': session,
        'topic': topic,
        'state': 'observed_armed_at_return',
        'observed_at_ms': int(time.time() * 1000) - 1000,
        'ttl_seconds': 120.0,
        'turn': 1, 'step': 1, 'result_seq': 11, 'call_id': 'call-get',
        'goal_id': 'goal-1', 'revision': 1, 'phase': 'active',
        'returned_activation': 'armed',
        'rounds_started': 0, 'max_goal_rounds': 10,
        'objective': objective if objective is not None else MARKER + '目标：x。',
        'objective_sha256': '0' * 64, 'result_sha256': '1' * 64,
        'repo_root': str(ROOT), 'log_path': 'synthetic.log',
        'invocation_boundary': 'current-shell', 'shell_call_seq': 33,
    }


def reading_payload(*, session=SESSION, ok=True, verdict='GREEN'):
    return {
        'ok': ok, 'rc': 0 if ok else 3, 'verdict': verdict, 'session': session,
        'role': 'main', 'phase': 'open', 'tool_calls_read': 3,
        'truncated_reads': 0, 'capped_lines': 0, 'unverified_reads': 0,
        'entries': [{'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'GREEN'}],
        'checked_at': 'test',
    }


class AdmissionCase(unittest.TestCase):
    """每个用例一份临时 workspace_root（= 临时目录），库放在它里面。

    本轮起 prepare 的期望目标文本**只从真实专题行生成**，所以夹具先建一条真库行；
    `expected_objective` 用生产同一份 `read_topic_objective()` 算（⛔ 不另写一套算法、
    ⛔ 不放宽「正文必须逐字相同」）。
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='topic_admission_round11_')
        self.addCleanup(self.tmp.cleanup)
        self.ws = Path(self.tmp.name).resolve()
        self.state = self.ws / 'state'
        self.state.mkdir()
        self.db = self.state / 'topics.sqlite'
        self.topic = {
            'id': TOPIC, 'status': 'active', 'generation': 0,
            'worktree': str(self.ws / 'wt'), 'branch': 'finetune-b1',
            'objective': TOPIC_OBJECTIVE,
            'completion_criteria': TOPIC_CRITERIA,
        }
        # 真实专题行：prepare 的目标绑定读的就是这一行。
        self.writer = Topics(Store(self.db), workspace_root=str(self.ws))
        self.writer.create_topic(TOPIC, title='finetune', objective=TOPIC_OBJECTIVE,
                                 completion_criteria=TOPIC_CRITERIA)
        self.writer.configure_workspace(TOPIC, 0, absolute_path=str(self.ws / 'wt'),
                                        branch='finetune-b1')
        self.db_reading = read_topic_objective(str(self.ws), str(self.db), TOPIC)
        self.expected_objective = self.db_reading['objective']
        self.objective_binding = topic_admission._bind_objective(TOPIC, self.db_reading)
        self.env_patch = mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False)
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)
        self.recheck_patch = mock.patch.object(
            topic_admission.native_goal_evidence, 'recheck_native_goal', return_value=None)
        self.recheck = self.recheck_patch.start()
        self.addCleanup(self.recheck_patch.stop)
        self.verify_patch = mock.patch.object(
            topic_admission.native_goal_evidence, 'verify_native_goal',
            return_value=self.evidence())
        self.verify = self.verify_patch.start()
        self.addCleanup(self.verify_patch.stop)

    def evidence(self, **override):
        """原生观察**夹具**：默认正文 = 专题库生成文本（否则 prepare 应当拒绝）。"""
        values = {'objective': self.expected_objective}
        values.update(override)
        return evidence_record(**values)

    def prepare(self, **override):
        topic = dict(self.topic)
        topic.update(override.pop('topic', {}))
        return topic_admission.prepare_admission(
            workspace_root=override.pop('workspace_root', str(self.ws)),
            topic=topic,
            session=override.pop('session', SESSION),
            db_path=override.pop('db_path', str(self.db)))

    CONTRACT_REL = 'AutoDL实验/框架/contracts/reading_required.json'

    def contract_snapshot(self, **override):
        """给 `_issue_proof()` 造一份**真实存在**的契约快照（check_decision 会复核其 SHA）。"""
        path = self.ws / self.CONTRACT_REL
        path.parent.mkdir(parents=True, exist_ok=True)
        doc = {'schema': 2, 'entries': [
            {'id': 'R1', 'role': 'main', 'phase': 'open',
             'path': 'docs/TOPIC.md', 'full': True, 'why': '夹具'}]}
        path.write_text(json.dumps(doc, ensure_ascii=False), encoding='utf-8')
        (self.ws / 'docs').mkdir(exist_ok=True)
        (self.ws / 'docs' / 'TOPIC.md').write_text('正文\n', encoding='utf-8')
        snapshot = {
            'schema': 2, 'role': 'main', 'phase': 'open', 'path_base': 'workspace',
            'manifest': self.CONTRACT_REL,
            'manifest_sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'required_ids': ['R1'],
            'equivalence': 'not-proven-vs-source-schema2-eight',
        }
        snapshot.update(override)
        return snapshot

    def issue(self, **override):
        return topic_admission._issue_proof(
            topic=override.pop('topic', TOPIC),
            session=override.pop('session', SESSION),
            env_session=override.pop('env_session', SESSION),
            generation=override.pop('generation', 0),
            reading=override.pop('reading', reading_payload()),
            evidence=override.pop('evidence', self.evidence()),
            repo_root=override.pop('repo_root', str(self.ws)),
            db_path=override.pop('db_path', str(self.db)),
            contract=override.pop('contract', None) or self.contract_snapshot(),
            objective=override.pop('objective', None) or self.objective_binding,
            issued_at=override.pop('issued_at', None),
            ttl=override.pop('ttl', None))

    def check(self, proof, **override):
        """事务内复核的测试夹具：默认开一条**真实库连接**（`conn` 必填，⛔ 不跳过 DB 正文复核）。"""
        conn = override.pop('conn', None)
        opened = None
        if conn is None:
            opened = Store(self.db).connect()
            conn = opened
        try:
            return topic_admission.check_decision(
                proof,
                topic_id=override.pop('topic_id', TOPIC),
                session=override.pop('session', SESSION),
                generation=override.pop('generation', 0),
                env=override.pop('env', ENV_A),
                workspace_root=override.pop('workspace_root', str(self.ws)),
                db_path=override.pop('db_path', str(self.db)),
                conn=conn)
        finally:
            if opened is not None:
                opened.close()

    def open_gate(self, **reading_override):
        """透明协调夹具：把必读闸换成**与当前契约一致**的显式假判词。

        ⚠️ 只替换 `run_reading_gate` 这一层（真实读取链由 `RealReadingGateTests` 与
        `test_topic_admission_entry.py` 的真实 zstd/Node 用例负责）；DB 目标绑定、native 观察
        比对、事务内复核都**真跑**，⛔ 不用 mock 伪造 `check_decision` 通过。
        """
        self.contract_snapshot()  # 写一份真实存在的 schema 2 契约文件
        entries, meta = topic_admission._load_contract(str(self.ws), TOPIC)
        payload = {
            'ok': True, 'rc': 0, 'verdict': 'GREEN', 'session': SESSION,
            'role': meta['role'], 'phase': meta['phase'],
            'contract_schema': meta['schema'], 'path_base': meta['path_base'],
            'manifest': meta['manifest'],
            'manifest_sha256': meta['manifest_sha256'],
            'required_ids': list(meta['required_ids']),
            'entries': [{'id': entry['id'], 'path': entry['path'], 'state': 'GREEN'}
                        for entry in entries],
        }
        payload.update(reading_override)
        patcher = mock.patch.object(topic_admission, 'run_reading_gate', return_value=payload)
        patcher.start()
        self.addCleanup(patcher.stop)
        return meta


# --------------------------------------------------------------------------- 生产入口


class PrepareAdmissionTests(AdmissionCase):
    def test_signature_is_explicit_and_requires_workspace_root(self):
        parameters = inspect.signature(topic_admission.prepare_admission).parameters
        self.assertEqual(['workspace_root', 'topic', 'session', 'db_path'], list(parameters))
        for name in ('workspace_root', 'topic', 'session', 'db_path'):
            self.assertEqual(inspect.Parameter.KEYWORD_ONLY, parameters[name].kind)
        with self.assertRaises(TypeError):
            topic_admission.prepare_admission(topic=self.topic, session=SESSION,
                                             db_path=str(self.db))
        with self.assertRaises(TypeError):
            topic_admission.prepare_admission(workspace_root=str(self.ws), session=SESSION,
                                             db_path=str(self.db))

    def test_no_admit_alias_can_be_mistaken_for_a_working_entrypoint(self):
        # ⛔ 不导出 admit：入口名是 prepare_admission（要显式 root/契约/日志齐全才可能过）。
        self.assertFalse(hasattr(topic_admission, 'admit'))
        # 验证器已实现且两种契约 schema 都支持（能力为真），但「能力可用」不等于「义务等价」。
        self.assertIs(True, topic_admission.READING_VERIFIER_AVAILABLE)
        self.assertEqual(frozenset((1, 2)), topic_admission.READING_CONTRACT_SCHEMAS)
        self.assertEqual({'researcher': 1, 'main': 2},
                         {role: schema for schema, role
                          in topic_admission.CONTRACT_ROLE_BY_SCHEMA.items()})

    def test_db_outside_workspace_root_rejected(self):
        outside = tempfile.TemporaryDirectory(prefix='outside_db_')
        self.addCleanup(outside.cleanup)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(db_path=str(Path(outside.name) / 'x.sqlite'))
        self.assertEqual('db-outside-root', caught.exception.code)
        self.verify.assert_not_called()

    def test_db_equal_to_workspace_root_rejected(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(db_path=str(self.ws))
        self.assertEqual('db-outside-root', caught.exception.code)

    def test_session_spoofing_rejected_before_reading(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(session=SESSION_B)
        self.assertEqual('session-mismatch', caught.exception.code)
        self.verify.assert_not_called()

    def test_missing_env_session_rejected(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.prepare()
        self.assertEqual('session-context-missing', caught.exception.code)

    def test_topic_row_predicates_are_kept(self):
        cases = [
            ({'status': 'paused'}, 'topic-not-open'),
            ({'status': 'completed'}, 'topic-not-open'),
            ({'worktree': ''}, 'binding-required'),
            ({'branch': None}, 'binding-required'),
            ({'generation': -1}, 'generation-invalid'),
            ({'generation': None}, 'generation-invalid'),
        ]
        for override, code in cases:
            with self.subTest(override=override):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare(topic=override)
                self.assertEqual(code, caught.exception.code)

    def test_invalid_topic_id_rejected(self):
        for bad in ('', '-x', 'a/b', 'x' * 65, '有中文'):
            with self.subTest(bad=bad):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare(topic={'id': bad})
                self.assertIn(caught.exception.code, ('topic-invalid',))

    def test_dotted_topic_id_is_rejected_by_the_objective_source_not_widened(self):
        # 准入 `TOPIC_RE` 仍按原判据接受点；但**目标文本来源**（`topic_objective.TOPIC_ID_RE`，
        # 观察者解析 ∩ 原准入的交集，≤64 不含点）不接受点 ⇒ prepare 在拿不到库生成目标时拒绝。
        # ⛔ 不扩大观察者解析面、⛔ 不改写 ID 后接受。
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(topic={'id': TOPIC_DOTTED})
        self.assertEqual('topic-id-unsupported', caught.exception.code)
        self.assertEqual(topic_admission.OBJECTIVE_SOURCE,
                         caught.exception.detail['objective_source'])
        self.verify.assert_not_called()
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_missing_contract_refused_before_native_and_without_proof(self):
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        # 失败点必须早于 native goal 观察，且不签发任何 proof。
        self.verify.assert_not_called()
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_reading_gate_needs_contract_and_log_and_never_fakes_green(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.run_reading_gate(SESSION, TOPIC, str(self.ws))
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        self.assertIs(True, topic_admission.READING_VERIFIER_AVAILABLE)


class ExplicitAbsolutePathTests(AdmissionCase):
    """「显式绝对、不 fallback cwd」的反例：相对路径与 symlink loop 都必须结构化拒绝。"""

    def test_relative_workspace_root_rejected(self):
        for bad in ('state', '.', '..', 'relative/ws'):
            with self.subTest(bad=bad):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare(workspace_root=bad)
                self.assertEqual('workspace_root-invalid', caught.exception.code)
                self.assertIn('绝对路径', caught.exception.reason)

    def test_relative_db_path_rejected(self):
        for bad in ('state/topics.sqlite', 'topics.sqlite', './x.sqlite'):
            with self.subTest(bad=bad):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare(db_path=bad)
                self.assertEqual('db_path-invalid', caught.exception.code)
                self.assertIn('绝对路径', caught.exception.reason)

    def test_resolve_runtime_error_is_mapped_not_degraded(self):
        # Path.resolve() 在符号链接环上抛 RuntimeError；⛔ 不许退化成字符串拼接。
        with mock.patch.object(Path, 'resolve', side_effect=RuntimeError('symlink loop')):
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.prepare()
        self.assertIn(caught.exception.code, ('db_path-invalid', 'workspace_root-invalid'))
        self.assertIn('符号链接环', caught.exception.reason)

    def test_issue_proof_requires_absolute_root_and_db(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(repo_root='relative/ws')
        self.assertEqual('repo_root-invalid', caught.exception.code)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(db_path='relative/topics.sqlite')
        self.assertEqual('db_path-invalid', caught.exception.code)

    def test_check_decision_requires_absolute_workspace_root(self):
        proof = self.issue()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof, workspace_root='relative/ws')
        self.assertEqual('workspace_root-invalid', caught.exception.code)

    def test_inspect_required_reading_requires_absolute_root(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading('relative/ws', TOPIC)
        self.assertEqual('workspace_root-invalid', caught.exception.code)


# --------------------------------------------------------------------------- 必读谓词（只读诊断）


class RequiredReadingPredicateTests(AdmissionCase):
    def contract(self, entries, *, schema=2, path_base='omit', create_files=True):
        path = self.ws / 'AutoDL实验' / '框架' / 'contracts' / 'reading_required.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        body = {'entries': entries}
        if schema is not None:
            body['schema'] = schema
        if path_base != 'omit':
            body['path_base'] = path_base
        if create_files:
            for entry in entries:
                raw = entry.get('path') if isinstance(entry, dict) else None
                if not isinstance(raw, str) or not raw.strip():
                    continue
                text = raw.replace('{topic}', TOPIC).replace('\\', '/')
                if text.startswith('/') or text.startswith('..') or ':' in text:
                    continue
                target = self.ws / text
                target.parent.mkdir(parents=True, exist_ok=True)
                if not target.exists():
                    target.write_text('正文\n', encoding='utf-8', newline='\n')
        path.write_text(json.dumps(body, ensure_ascii=False), encoding='utf-8')
        return path

    def test_missing_contract_is_structured_refusal(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)

    def test_contract_without_main_open_entries_is_not_green(self):
        self.contract([
            {'id': 'R1', 'role': 'researcher', 'phase': 'open', 'path': 'a.md', 'full': True},
            {'id': 'R2', 'role': 'main', 'phase': 'plan', 'path': 'b.md', 'full': True},
        ])
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        self.assertIn('空的不是绿的', caught.exception.reason)

    def test_schema1_model_is_supported_only_with_explicit_path_base(self):
        # 旧清单（缺 path_base）⇒ 迁移缺口，⛔ 不猜基准。
        self.contract([{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                        'path': 'docs/A.md', 'scope': 'full_document'}], schema=1)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual(topic_admission.READING_CONTRACT_PATH_BASE_MISSING,
                         caught.exception.code)
        # 显式 path_base=workspace + researcher/open/full_document ⇒ 只返回这 4 类义务。
        self.contract([
            {'id': 'R1', 'role': 'researcher', 'phase': 'open',
             'path': 'docs/A.md', 'anchor': '# 标题', 'scope': 'full_document', 'why': 'x'},
            {'id': 'R2', 'role': 'researcher', 'phase': 'plan',
             'path': 'docs/B.md', 'scope': 'full_document', 'why': 'x'},
            {'id': 'D1', 'role': 'scribe', 'phase': 'write',
             'path': 'docs/C.md', 'scope': 'full_document', 'why': 'x'},
        ], schema=1, path_base='workspace')
        out = topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual(1, out['schema'])
        self.assertEqual('researcher', out['role'])
        self.assertEqual('workspace', out['path_base'])
        self.assertEqual(['R1'], [item['id'] for item in out['required']])
        # anchor 只作导航：义务仍是整份
        self.assertIs(True, out['required'][0]['full'])
        self.assertIsNone(out['required'][0]['tail_lines'])
        # 坏 path_base ⇒ 同样是缺口码（不静默按 workspace 猜）
        self.contract([{'id': 'R1', 'role': 'researcher', 'phase': 'open',
                        'path': 'docs/A.md', 'scope': 'full_document'}],
                      schema=1, path_base='repo')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual(topic_admission.READING_CONTRACT_PATH_BASE_MISSING,
                         caught.exception.code)

    def test_bad_entry_shapes_are_refused(self):
        cases = [
            ('anchor-only', {'id': 'R1', 'role': 'main', 'phase': 'open',
                             'path': 'docs/A.md', 'anchor': '## 1'}),
            ('both-full-and-tail', {'id': 'R1', 'path': 'docs/A.md',
                                    'full': True, 'tail_lines': 200}),
            ('tail-zero', {'id': 'R1', 'path': 'docs/A.md', 'tail_lines': 0}),
            ('tail-bool', {'id': 'R1', 'path': 'docs/A.md', 'tail_lines': True}),
            ('empty-path', {'id': 'R1', 'path': '  ', 'full': True}),
            ('unknown-key', {'id': 'R1', 'path': 'docs/A.md', 'full': True, 'note': 'x'}),
        ]
        for name, entry in cases:
            with self.subTest(name=name):
                self.contract([entry])
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    topic_admission.inspect_required_reading(str(self.ws), TOPIC)
                self.assertEqual('reading-contract-unavailable', caught.exception.code)

    def test_duplicate_id_refused(self):
        self.contract([
            {'id': 'R1', 'path': 'docs/A.md', 'full': True},
            {'id': 'R1', 'path': 'docs/B.md', 'full': True},
        ])
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual('reading-contract-unavailable', caught.exception.code)
        self.assertIn('重复', caught.exception.reason)

    def test_required_entries_filter_and_topic_substitution(self):
        self.contract([
            {'id': 'R1', 'role': 'main', 'phase': 'open', 'path': 'docs/{topic}/TOPIC.md',
             'full': True},
            {'id': 'R2', 'role': 'main', 'phase': 'open', 'path': 'docs/RULES.md',
             'tail_lines': 200},
            {'id': 'R3', 'role': 'researcher', 'phase': 'open', 'path': 'docs/OTHER.md',
             'full': True},
            {'id': 'R4', 'role': 'main', 'phase': 'plan', 'path': 'docs/PLAN.md',
             'full': True},
        ])
        out = topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertTrue(out['ok'])
        self.assertIs(True, out['not_admission'])
        self.assertEqual(
            [{'id': 'R1', 'path': 'docs/finetune/TOPIC.md', 'full': True,
              'tail_lines': None, 'anchor': None},
             {'id': 'R2', 'path': 'docs/RULES.md', 'full': False,
              'tail_lines': 200, 'anchor': None}],
            out['required'])
        self.assertEqual([('R1', 'docs/finetune/TOPIC.md'), ('R2', 'docs/RULES.md')],
                         topic_admission._required_entries(str(self.ws), TOPIC))

    def test_invalid_topic_id_refused_by_inspect(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.inspect_required_reading(str(self.ws), 'a/b')
        self.assertEqual('topic-invalid', caught.exception.code)


class ReadingPayloadSchemaTests(unittest.TestCase):
    REQUIRED = [('R1', 'docs/TOPIC.md')]

    def validate(self, payload, **kw):
        return topic_admission.validate_reading_payload(
            payload, session=kw.pop('session', SESSION), topic=TOPIC, **kw)

    def test_valid_payload_passes_and_normalizes_session_prefix(self):
        payload = {'role': 'main', 'phase': 'open', 'session': 'session-' + SESSION,
                   'entries': [{'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'GREEN',
                                'range': [1, 9]}]}
        entries = self.validate(payload, required=self.REQUIRED)
        self.assertEqual([{'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'GREEN',
                           'range': [1, 9]}], entries)

    def test_schema_refusals(self):
        base = {'role': 'main', 'phase': 'open', 'session': SESSION,
                'entries': [{'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'GREEN'}]}
        cases = [
            ('not-a-dict', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('role', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('phase', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('session', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('entries-type', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('entries-empty', 'reading-unverifiable', 'reading-unverifiable'),
            ('dup-id', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('bad-state', 'reading-schema-invalid', 'reading-schema-invalid'),
            ('session-mismatch', 'reading-session-mismatch', 'reading-session-mismatch'),
        ]
        for name, expected, _label in cases:
            with self.subTest(name=name):
                payload = dict(base)
                if name == 'not-a-dict':
                    payload = ['x']
                elif name == 'role':
                    payload['role'] = 'researcher'
                elif name == 'phase':
                    payload['phase'] = 'plan'
                elif name == 'session':
                    payload['session'] = ''
                elif name == 'entries-type':
                    payload['entries'] = 'x'
                elif name == 'entries-empty':
                    payload['entries'] = []
                elif name == 'dup-id':
                    payload['entries'] = base['entries'] + [dict(base['entries'][0])]
                elif name == 'bad-state':
                    payload['entries'] = [{'id': 'R1', 'path': 'docs/TOPIC.md',
                                           'state': 'RED'}]
                elif name == 'session-mismatch':
                    payload['session'] = SESSION_B
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.validate(payload)
                self.assertEqual(expected, caught.exception.code)

    def test_required_completeness_mismatch(self):
        payload = {'role': 'main', 'phase': 'open', 'session': SESSION,
                   'entries': [{'id': 'R1', 'path': 'docs/OTHER.md', 'state': 'GREEN'}]}
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.validate(payload, required=self.REQUIRED)
        self.assertEqual('reading-incomplete', caught.exception.code)
        self.assertEqual(['R1'], caught.exception.detail['wrong_path'])

    def test_missing_entry_and_not_green_are_distinguished(self):
        payload = {'role': 'main', 'phase': 'open', 'session': SESSION,
                   'entries': [{'id': 'R1', 'path': 'docs/TOPIC.md', 'state': 'PARTIAL'}]}
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission._verify_complete_entries(payload, self.REQUIRED)
        self.assertEqual(['R1'], caught.exception.detail['not_green'])
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission._verify_complete_entries({'entries': []}, self.REQUIRED)
        self.assertEqual(['R1'], caught.exception.detail['missing'])


# --------------------------------------------------------------------------- proof 安全


class ProofSafetyTests(AdmissionCase):
    def test_plain_dict_and_self_made_proof_rejected(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check({'topic': TOPIC, 'ok': True})
        self.assertEqual('admission-missing', caught.exception.code)
        with self.assertRaises(TypeError):
            topic_admission.AdmissionProof(
                _sentinel=object(), topic=TOPIC, session=SESSION, env_session=SESSION,
                generation=0, reading_json='{}', evidence_json='{}',
                repo_root='', db_path='', issued_at=0.0, expires_at=0.0)

    def test_pickle_and_json_are_blocked(self):
        proof = self.issue()
        with self.assertRaises(TypeError):
            pickle.dumps(proof)
        with self.assertRaises(TypeError):
            json.dumps(proof)
        with self.assertRaises(TypeError):
            proof.repo_root = 'x'

    def test_digest_tamper_rejected(self):
        proof = self.issue()
        self.assertEqual(proof._digest, topic_admission._proof_digest(proof))
        object.__setattr__(proof, 'generation', 99)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-invalid', caught.exception.code)

    def test_unissued_proof_rejected_even_if_shape_matches(self):
        proof = self.issue()
        clone = object.__new__(topic_admission.AdmissionProof)
        for slot in topic_admission.AdmissionProof.__slots__:
            if slot == '__weakref__':
                continue
            object.__setattr__(clone, slot, getattr(proof, slot))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(clone)
        self.assertEqual('admission-unissued', caught.exception.code)

    def test_expired_and_future_proofs_rejected(self):
        expired = self.issue(ttl=-1)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(expired)
        self.assertEqual('admission-expired', caught.exception.code)
        future = self.issue(issued_at=time.time() + 600)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(future)
        self.assertEqual('admission-invalid', caught.exception.code)

    def test_cross_topic_session_env_generation_root_db_rejected(self):
        proof = self.issue()
        other_ws = tempfile.TemporaryDirectory(prefix='other_ws_')
        self.addCleanup(other_ws.cleanup)
        # 同一个 root 里的另一条库：用来区分「在 root 内但 proof 不是这条库」与「跑出 root」。
        other_db = self.state / 'other.sqlite'
        cases = [
            ('topic', {'topic_id': 'other'}, 'admission-topic-mismatch'),
            ('session', {'session': SESSION_B}, 'admission-session-mismatch'),
            ('env', {'env': {'DSH_SESSION_ID': SESSION_B}}, 'admission-session-mismatch'),
            ('env-missing', {'env': {}}, 'session-context-missing'),
            ('generation', {'generation': 3}, 'admission-stale-generation'),
            ('root', {'workspace_root': other_ws.name}, 'admission-root-mismatch'),
            ('db-other-inside-root', {'db_path': str(other_db)}, 'admission-db-mismatch'),
            ('db-outside-root', {'workspace_root': other_ws.name,
                                 'db_path': str(Path(other_ws.name) / 'x.sqlite')},
             'admission-root-mismatch'),
        ]
        for name, override, code in cases:
            with self.subTest(name=name):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.check(proof, **override)
                self.assertEqual(code, caught.exception.code)

    def test_reading_must_be_ok_true_at_issue(self):
        # 夹具 reading 也必须过 `ok is True`：⛔ 不接受 False / True(bare bool) / 缺字段。
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(reading={'ok': False, 'verdict': 'RED'})
        self.assertEqual('reading-red', caught.exception.code)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(reading=True)
        self.assertEqual('reading-red', caught.exception.code)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.issue(reading={'verdict': 'GREEN'})
        self.assertEqual('reading-red', caught.exception.code)

    def test_evidence_shape_is_enforced(self):
        cases = [
            ('non-dict', 'x', 'native-goal-verification-required'),
            ('kind', {'kind': 'other'}, 'native-goal-verification-required'),
            ('state', {'kind': 'native-goal-observation',
                       'state': 'observed_disarmed'}, 'native-goal-verification-required'),
            ('topic', {'kind': 'native-goal-observation',
                       'state': 'observed_armed_at_return',
                       'topic': 'other', 'session': SESSION},
             'native-goal-verification-required'),
            ('session', {'kind': 'native-goal-observation',
                         'state': 'observed_armed_at_return',
                         'topic': TOPIC, 'session': SESSION_B},
             'native-goal-verification-required'),
        ]
        for name, evidence, code in cases:
            with self.subTest(name=name):
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.issue(evidence=evidence)
                self.assertEqual(code, caught.exception.code)

    def test_record_shape_has_no_forged_verdict(self):
        record = topic_admission.admission_record(self.issue())
        self.assertEqual(TOPIC, record['topic'])
        self.assertEqual(SESSION, record['session'])
        self.assertEqual(SESSION, record['env_session'])
        self.assertEqual(0, record['generation'])
        self.assertNotIn('liveVerified', record)
        self.assertNotIn('liveVerified', record['reading'])
        self.assertEqual('goal-1', record['goal']['id'])
        self.assertEqual('armed', record['goal']['activation'])
        self.assertEqual('observed_armed_at_return', record['native_goal']['state'])
        self.assertIn('expires_at', record)
        with self.assertRaises(topic_admission.AdmissionDenied):
            topic_admission.admission_record({'nothing': True})


# --------------------------------------------------------------------------- 原生 recheck


class NativeRecheckTests(AdmissionCase):
    def test_recheck_pass_returns_true(self):
        self.assertIs(True, self.check(self.issue()))
        self.recheck.assert_called_once()
        # 复核必须拿 proof 记录的 canonical root，而不是进程 cwd。
        self.assertEqual(topic_admission._path_key(self.ws),
                         self.recheck.call_args.kwargs['repo_root'])

    def test_recheck_failure_maps_code_and_detail(self):
        self.recheck.side_effect = NativeGoalError(
            'native-goal-stale', '已超时', detail={'next_native_tools': []})
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(self.issue())
        exc = caught.exception
        self.assertEqual('native-goal-stale', exc.code)
        detail = exc.detail
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}], detail['next_native_tools'])
        self.assertIs(False, detail['requires_direct_human'])
        self.assertTrue(detail['objective'].startswith(MARKER))

    def test_goal_codes_set_requires_direct_human_and_attach_order(self):
        self.recheck.side_effect = NativeGoalError(
            'goal-disarmed', '会话恢复后 goal 变 disarmed')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(self.issue())
        detail = caught.exception.detail
        self.assertIs(True, detail['requires_direct_human'])
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}], detail['next_native_tools'])
        self.assertEqual(8, len(detail['how_to_attach_observer']))

        # R001: phase takes precedence, even if a paused goal is also disarmed.
        for code, phase in [('goal-unusable', 'paused'), ('goal-disarmed', 'active')]:
            with self.subTest(phase=phase):
                error = NativeGoalError(code, 'fixture', detail={'goal': {'phase': phase, 'activation': 'disarmed'}})
                hint = topic_admission._native_detail(error, MARKER)
                self.assertEqual([{'name': 'get_goal', 'arguments': {}}], hint['next_native_tools'])
                self.assertNotIn('pending_native_tool', hint)
                self.assertTrue(hint['requires_direct_human'])
                steps = hint['how_to_attach_observer']
                self.assertIn('phase=paused', steps[5])
                self.assertIn('只能由用户在宿主 UI 恢复', steps[5])
                self.assertIn('不调用 `update_goal(resume)`', steps[5])
                self.assertIn('只有 phase=active 且 activation=disarmed', steps[6])
                self.assertIn('真人在当前回合明确要求继续', steps[6])
                self.assertIn('宿主允许', steps[6])
                self.assertIn('被拒后不重试', steps[6])

    def test_goal_null_hint_keeps_create_goal_out_of_executable_tools(self):
        """没有预算来源时，⛔ 不把缺必填 `max_goal_rounds` 的 create_goal 当成可执行调用。

        预算由真人任务要求与已有资源边界决定；本入口没有预算输入位 ⇒ 可执行的下一步只有
        `get_goal`，create_goal 以**不可执行模板**单独给出（等预算来源）。
        """
        self.recheck.side_effect = NativeGoalError(
            'native-goal-verification-required', '没有 goal', detail={'goal_null': True})
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(self.issue())
        detail = caught.exception.detail
        # 可执行列表里只有 get_goal：⛔ 不出现缺参的 create_goal
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}], detail['next_native_tools'])
        self.assertNotIn('create_goal',
                         [tool['name'] for tool in detail['next_native_tools']])
        template = detail['pending_native_tool']
        self.assertEqual('create_goal', template['name'])
        self.assertIs(False, template['executable'])
        self.assertEqual(['max_goal_rounds'], template['required_arguments'])
        self.assertEqual(['max_goal_rounds'], template['blocked_on'])
        # objective 逐字 = detail.objective（proof 里的原生观察记录），⛔ 不从别处重拼
        self.assertEqual(self.expected_objective, detail['objective'])
        self.assertEqual({'objective': self.expected_objective},
                         template['suggested_arguments'])
        self.assertIs(True, detail['requires_direct_human'])
        # 同回合四步挂载说明保留（条数不变）
        self.assertEqual(8, len(detail['how_to_attach_observer']))

    def test_goal_null_template_requires_budget_without_any_fixed_number(self):
        """模板只标「缺 max_goal_rounds」，⛔ 不写死 20/40/60，也⛔ 不新设默认额度。"""
        self.recheck.side_effect = NativeGoalError(
            'native-goal-verification-required', '没有 goal', detail={'goal_null': True})
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(self.issue())
        detail = caught.exception.detail
        template = detail['pending_native_tool']
        self.assertNotIn('max_goal_rounds', template['suggested_arguments'])
        note = template['required_argument_notes']['max_goal_rounds']
        self.assertIn('正安全整数', note)
        self.assertIn('真人任务要求', note)
        self.assertIn('不替调用方填固定值', note)
        self.assertIn('不设默认轮数', note)
        rendered = json.dumps(template, ensure_ascii=False)
        for banned in ('20', '40', '60'):
            with self.subTest(banned=banned):
                self.assertIsNone(re.search(rf'(?<!\d){banned}(?!\d)', rendered))
        step = detail['how_to_attach_observer'][2]
        self.assertIn('max_goal_rounds', step)
        self.assertIn('正安全整数', step)
        self.assertIn('真人任务要求', step)
        self.assertIn('本入口无预算输入', step)
        self.assertIn('不替调用方填固定值', step)
        self.assertIsNone(re.search(r'(?<!\d)(20|40|60)(?!\d)', step))

    def test_objective_is_built_from_topic_row_by_the_same_algorithm(self):
        objective = topic_admission.build_objective(
            TOPIC, self.topic['objective'], self.topic['completion_criteria'])
        self.assertTrue(objective.startswith(MARKER))
        self.assertIn('验收标准：', objective)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.build_objective(TOPIC, 'x' * 20000)
        self.assertEqual('objective-too-long', caught.exception.code)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            topic_admission.build_objective(TOPIC, 'a\x00b')
        self.assertEqual('objective-invalid', caught.exception.code)


# --------------------------------------------------------------------------- 真实只读必读闸（真 Node 解压）


def _node_bin():
    node = shutil.which('node')
    if not node:
        return None
    probe = subprocess.run(
        [node, '-e',
         'process.exit(typeof require("node:zlib").zstdCompressSync === "function"'
         ' && typeof require("node:zlib").zstdDecompressSync === "function" ? 0 : 3)'],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return node if probe.returncode == 0 else None


def _compress_rows(base, node, rows, target):
    """每记录一帧 zstd（多帧拼接，与真实日志形状一致）；源行强制纯 LF。"""
    source = Path(base) / 'rows.jsonl'
    source.write_text(
        '\n'.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n',
        encoding='utf-8', newline='\n')
    script = Path(base) / 'compress.cjs'
    script.write_text(native_fixture._COMPRESS_SCRIPT, encoding='utf-8')
    error = Path(base) / 'compress.err.txt'
    with error.open('wb') as stream:
        done = subprocess.run([node, str(script), str(source), str(target)],
                              stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL, stderr=stream)
    if done.returncode != 0:
        detail = error.read_text(encoding='utf-8', errors='replace')[-600:]
        raise AssertionError(f'zstd fixture 生成失败（rc={done.returncode}）：{detail}')


class RealReadingGateTests(unittest.TestCase):
    """真实链：**每记录一帧 zstd → 真 Node 解压 → run_reading_gate → prepare → proof → recheck**。

    patch 只有三样（父授权的三处）：`native_goal_evidence._host` 指向**临时可信根**、
    `_current_entry_tokens` 指向夹具入口（只为满足原生 goal 的同步 shell 自锚）、`DSH_SESSION_ID`。
    ⛔ **不 mock** `reading_evidence.evaluate` / `verify_native_goal` / `recheck_native_goal` ——
    它们都真的跑在同一条解压出来的 raw rows 上；⛔ 不碰真实 `~/.dsh`、⛔ 不联网、⛔ 不调真实 goal。
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='topic_admission_gate_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.ws = (self.base / 'ws').resolve()
        (self.ws / 'docs' / 'finetune').mkdir(parents=True)
        (self.ws / 'state').mkdir()
        self.db = self.ws / 'state' / 'topics.sqlite'
        # 真实专题行：expected goal objective 由它生成，native goal 必须逐字等于它。
        self.writer = Topics(Store(self.db), workspace_root=str(self.ws))
        self.writer.create_topic(TOPIC, title='finetune', objective=TOPIC_OBJECTIVE,
                                 completion_criteria=TOPIC_CRITERIA)
        self.writer.configure_workspace(TOPIC, 0, absolute_path=str(self.ws / 'wt'),
                                        branch='finetune-b1')
        self.goal_text = topic_admission.build_objective(
            TOPIC, TOPIC_OBJECTIVE, TOPIC_CRITERIA)
        self.topic_doc = self.ws / 'docs' / 'finetune' / 'TOPIC.md'
        self.rules_doc = self.ws / 'docs' / 'RULES.md'
        self.topic_lines = ['甲 alpha', '乙 beta', '丙 gamma']
        self.rules_lines = [f'规则 {index:03d}' for index in range(1, 21)]
        self.write_docs()
        self.contract()
        self.directory = self.trusted / 'sessions' / 'project' / ('session-' + SESSION)
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'
        self.env = mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.tokens = mock.patch.object(nge, '_current_entry_tokens',
                                        return_value={'topic_cli.py'})
        self.tokens.start()
        self.addCleanup(self.tokens.stop)
        self.node = _node_bin()
        if not self.node:
            self.skipTest('本机没有可用 Node.js/Zstandard：跳过真实解压链')
        self.host_patch = mock.patch.object(
            nge, '_host', return_value=DSHHost(self.trusted, node=self.node))
        self.host_patch.start()
        self.addCleanup(self.host_patch.stop)

    # ── fixture ─────────────────────────────────────────────────────────

    def write_docs(self):
        self.topic_doc.write_text('\n'.join(self.topic_lines) + '\n',
                                  encoding='utf-8', newline='\n')
        self.rules_doc.write_text('\n'.join(self.rules_lines) + '\n',
                                  encoding='utf-8', newline='\n')

    def contract(self, entries=None, *, schema=2):
        entries = entries if entries is not None else [
            {'id': 'R1', 'role': 'main', 'phase': 'open',
             'path': 'docs/{topic}/TOPIC.md', 'full': True, 'why': '专题目标'},
            {'id': 'R2', 'role': 'main', 'phase': 'open',
             'path': 'docs/RULES.md', 'full': True, 'why': '规则'},
        ]
        path = self.ws / 'AutoDL实验' / '框架' / 'contracts' / 'reading_required.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        body = {'schema': schema, 'entries': entries}
        path.write_text(json.dumps(body, ensure_ascii=False), encoding='utf-8', newline='\n')
        return path

    def read_pair(self, *, seq, cid, path, lines, offset=1, limit=2000, shown=None):
        shown = lines if shown is None else shown
        text = '\n'.join(f'{offset + index}: {line}'
                         for index, line in enumerate(shown))
        return [native_fixture.call(seq, 'read', cid,
                                    {'file_path': path, 'offset': offset, 'limit': limit},
                                    time_ms=nge._now_ms() - 3_000),
                native_fixture.result(seq + 1, cid, text, time_ms=nge._now_ms() - 2_000)]

    def rows(self, *, read_pairs=(), header_value=None, goal_objective=None):
        header = header_value if header_value is not None else \
            native_fixture.header(cwd=str(self.ws))
        rows = native_fixture.raw_rows(
            goal_value=native_fixture.goal(
                objective=self.goal_text if goal_objective is None else goal_objective),
            result_time=nge._now_ms() - 1_000,
            shell_command='python topic_cli.py --run',
            header_value=header)
        cut = next(index for index, row in enumerate(rows)
                   if isinstance(row.get('seq'), int) and row['seq'] >= 10)
        return rows[:cut] + list(read_pairs) + rows[cut:]

    def build_log(self, rows):
        _compress_rows(self.base, self.node, rows, self.log)
        self.assertNotIn(b'\r', (self.base / 'rows.jsonl').read_bytes())

    def topic(self):
        return self.writer.get_topic(TOPIC)

    def prepare(self):
        return topic_admission.prepare_admission(
            workspace_root=str(self.ws), topic=self.topic(), session=SESSION,
            db_path=str(self.db))

    def check(self, proof):
        conn = Store(self.db).connect()
        try:
            return topic_admission.check_decision(
                proof, topic_id=TOPIC, session=SESSION, generation=0, env=ENV_A,
                workspace_root=str(self.ws), db_path=str(self.db), conn=conn)
        finally:
            conn.close()

    def green_pairs(self):
        return (self.read_pair(seq=4, cid='call-read-topic',
                               path='docs/finetune/TOPIC.md', lines=self.topic_lines)
                + self.read_pair(seq=6, cid='call-read-rules',
                                 path='docs/RULES.md', lines=self.rules_lines))

    # ── 正例：整链 ──────────────────────────────────────────────────────

    def test_real_chain_green_then_proof_then_recheck(self):
        rows = self.rows(read_pairs=self.green_pairs())
        self.build_log(rows)
        proof = self.prepare()
        reading = proof.reading
        self.assertEqual('GREEN', reading['verdict'])
        self.assertIs(True, reading['ok'])
        self.assertEqual('main', reading['role'])
        self.assertEqual('open', reading['phase'])
        self.assertEqual(SESSION, reading['session'])
        self.assertEqual(['R1', 'R2'], [entry['id'] for entry in reading['entries']])
        self.assertTrue(all(entry['state'] == 'GREEN' for entry in reading['entries']))
        self.assertEqual('reading_evidence.evaluate', reading['verifier'])
        self.assertEqual(str(self.log.resolve()), reading['log_path'])
        self.assertEqual('observed_armed_at_return', proof.evidence['state'])
        # 目标绑定：期望正文就是**真实专题行**生成的那一份，native 返回的完整正文与它逐字相同。
        self.assertEqual(self.goal_text, proof.objective['objective'])
        self.assertEqual(self.goal_text, proof.evidence['objective'])
        self.assertEqual('topic-objective', proof.objective['source'])
        self.assertEqual(topic_admission.OBJECTIVE_READER, proof.objective['reader'])
        self.assertFalse(proof.objective['used_fallback'])
        # 可复用原 goal：夹具里只有 get_goal 见证，没有任何 create_goal（不新建、不覆盖）。
        call_names = [row.get('data', {}).get('name') for row in rows
                      if row.get('type') == 'tool/call']
        self.assertIn('get_goal', call_names)
        self.assertNotIn('create_goal', call_names)
        # 写事务内复核：真实 recheck 会重新解压同一条日志并比整份记录；
        # 目标绑定也在这条真实库连接上按当前专题行复核。
        self.assertIs(True, self.check(proof))
        record = topic_admission.admission_record(proof)
        self.assertEqual('GREEN', record['reading']['verdict'])
        self.assertNotIn('liveVerified', record)
        self.assertIs(True, record['objective']['bound'])
        self.assertEqual(topic_admission.OBJECTIVE_SOURCE, record['objective']['source'])

    # ── 反例：marker 对但正文不是专题库生成的 ────────────────────────────

    def test_marker_correct_but_foreign_body_is_rejected_by_real_chain(self):
        """已证实缺口：`objective.startswith(marker)` 为真但正文不是库生成文本 ⇒ 必须拒绝。"""
        rows = self.rows(read_pairs=self.green_pairs(),
                         goal_objective=MARKER + '目标：另一个专题的正文。')
        self.build_log(rows)
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        exc = caught.exception
        self.assertEqual('goal-objective-mismatch', exc.code)
        self.assertIs(True, exc.detail['marker_matched'])
        self.assertEqual(self.goal_text, exc.detail['expected_objective'])
        self.assertEqual(MARKER + '目标：另一个专题的正文。', exc.detail['returned_objective'])
        self.assertNotEqual(exc.detail['expected_sha256'], exc.detail['returned_sha256'])
        self.assertIs(True, exc.detail['requires_direct_human'])
        # ⛔ 不自动给额度、⛔ 不给 create_goal 建议；只标出必填项该走既有预算
        self.assertIsNone(exc.detail['max_goal_rounds']['value'])
        self.assertEqual('existing-goal-budget-or-current-human-budget',
                         exc.detail['max_goal_rounds']['source'])
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}],
                         exc.detail['next_native_tools'])
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_right_body_but_different_criteria_is_rejected_by_real_chain(self):
        """正文逐字相同、只有验收标准不同 ⇒ 生成文本不同 ⇒ 仍必须拒绝。"""
        foreign = (MARKER + '目标：' + TOPIC_OBJECTIVE
                   + '。验收标准：另一套验收条件。')
        self.assertNotEqual(self.goal_text, foreign)
        rows = self.rows(read_pairs=self.green_pairs(), goal_objective=foreign)
        self.build_log(rows)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('goal-objective-mismatch', caught.exception.code)
        self.assertNotEqual(caught.exception.detail['expected_sha256'],
                            caught.exception.detail['returned_sha256'])

    # ── 反例：准备后改专题库正文/标准（真实库 + 真实链）────────────────────

    def test_db_objective_changed_after_prepare_is_rejected_in_transaction(self):
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'], objective='被改过的正文')
        edited_text = topic_admission.build_objective(TOPIC, '被改过的正文', TOPIC_CRITERIA)
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        exc = caught.exception
        self.assertEqual('admission-objective-changed', exc.code)
        self.assertEqual(topic_admission._sha256_text(self.goal_text),
                         exc.detail['expected_sha256'])
        self.assertEqual(topic_admission._sha256_text(edited_text),
                         exc.detail['current_sha256'])
        self.assertNotEqual(exc.detail['bound_db_version'], exc.detail['current_db_version'])
        # 测试自己预先改的字段保留：复核只拒绝，⛔ 不回滚、⛔ 不写库。
        after = self.writer.get_topic(TOPIC)
        self.assertEqual('被改过的正文', after['objective'])
        self.assertEqual(current['version'] + 1, after['version'])
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_db_criteria_changed_after_prepare_is_rejected_in_transaction(self):
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'],
                                     completion_criteria='另一套验收条件。')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-objective-changed', caught.exception.code)
        self.assertEqual('另一套验收条件。', self.writer.get_topic(TOPIC)['completion_criteria'])

    def test_unrelated_title_edit_does_not_reject(self):
        """无关字段编辑只让 version +1：⛔ 不因此误拒（version 只作诊断）。"""
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'], title='改标题不改目标')
        self.assertIs(True, self.check(proof))

    # ── 反例：判红（MISSING / PARTIAL）────────────────────────────────────

    def test_missing_reading_page_is_red(self):
        pairs = self.read_pair(seq=4, cid='call-read-topic',
                               path='docs/finetune/TOPIC.md', lines=self.topic_lines)
        self.build_log(self.rows(read_pairs=pairs))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        states = {entry['id']: entry['state']
                  for entry in caught.exception.reading['entries']}
        self.assertEqual({'R1': 'GREEN', 'R2': 'MISSING'}, states)

    def test_changed_current_text_is_partial_red(self):
        pairs = self.green_pairs()
        self.build_log(self.rows(read_pairs=pairs))
        # 读完之后改正文 ⇒ 返回里的行与当前文件不再逐行相同
        self.rules_lines = [line + '（已改）' for line in self.rules_lines]
        self.write_docs()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        entry = [item for item in caught.exception.reading['entries']
                 if item['id'] == 'R2'][0]
        self.assertEqual('PARTIAL', entry['state'])

    def test_tail_200_is_green_where_full_is_red(self):
        self.rules_lines = [f'规则 {index:03d}' for index in range(1, 261)]
        self.write_docs()
        tail = self.rules_lines[-200:]
        pairs = (self.read_pair(seq=4, cid='call-read-topic',
                                path='docs/finetune/TOPIC.md', lines=self.topic_lines)
                 + self.read_pair(seq=6, cid='call-read-rules', path='docs/RULES.md',
                                  lines=self.rules_lines, offset=61, shown=tail))
        self.build_log(self.rows(read_pairs=pairs))
        self.contract([
            {'id': 'R1', 'path': 'docs/{topic}/TOPIC.md', 'full': True},
            {'id': 'R2', 'path': 'docs/RULES.md', 'tail_lines': 200},
        ])
        proof = self.prepare()
        self.assertEqual('GREEN', proof.reading['verdict'])
        entry = [item for item in proof.reading['entries'] if item['id'] == 'R2'][0]
        self.assertEqual([61, 260], entry['range'])
        # 同一批 rows、换成 full ⇒ 一定红（证明 tail 例外不是「全文都算读过」）
        self.contract([
            {'id': 'R1', 'path': 'docs/{topic}/TOPIC.md', 'full': True},
            {'id': 'R2', 'path': 'docs/RULES.md', 'full': True},
        ])
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        self.assertEqual('PARTIAL', [item for item in caught.exception.reading['entries']
                                     if item['id'] == 'R2'][0]['state'])

    def test_duplicate_result_copies_are_unioned(self):
        first = self.rules_lines[:10]
        rest = self.rules_lines[10:]
        pairs = (self.read_pair(seq=4, cid='call-read-topic',
                                path='docs/finetune/TOPIC.md', lines=self.topic_lines)
                 + self.read_pair(seq=6, cid='call-read-rules', path='docs/RULES.md',
                                  lines=self.rules_lines, shown=first)
                 + self.read_pair(seq=8, cid='call-read-rules', path='docs/RULES.md',
                                  lines=self.rules_lines, offset=11, shown=rest))
        self.build_log(self.rows(read_pairs=pairs))
        proof = self.prepare()
        entry = [item for item in proof.reading['entries'] if item['id'] == 'R2'][0]
        self.assertEqual('GREEN', entry['state'])
        self.assertEqual(3, proof.reading['tool_calls_read'])

    # ── 反例：不可读（不是判红）──────────────────────────────────────────

    def test_wrong_header_is_unreadable(self):
        cases = [
            ('version', native_fixture.header(cwd=str(self.ws), version=3)),
            ('session', native_fixture.header(cwd=str(self.ws), id=SESSION_B)),
            ('cwd', native_fixture.header(cwd=str(self.base))),
        ]
        for name, header in cases:
            with self.subTest(name=name):
                self.build_log(self.rows(read_pairs=self.green_pairs(),
                                         header_value=header))
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare()
                self.assertEqual('reading-unreadable', caught.exception.code)

    def test_missing_log_is_unreadable(self):
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-unreadable', caught.exception.code)
        self.assertEqual('native-goal-unavailable',
                         caught.exception.detail['native_code'])

    def test_ambiguous_log_is_unreadable(self):
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        second = self.trusted / 'sessions' / 'other' / ('session-' + SESSION)
        second.mkdir(parents=True)
        (second / 'session.v4.jsonl.zstd').write_bytes(self.log.read_bytes())
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-unreadable', caught.exception.code)
        self.assertEqual('native-goal-session-ambiguous',
                         caught.exception.detail['native_code'])

    def test_missing_doc_on_disk_is_contract_path_invalid(self):
        self.topic_doc.unlink()  # 契约里有、盘上没有 ⇒ 契约不可用（⛔ 不是判红、⛔ 不是静默跳过）
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-contract-path-invalid', caught.exception.code)

    def test_truncated_log_is_unreadable(self):
        self.build_log(self.rows(read_pairs=self.green_pairs()))
        raw = self.log.read_bytes()
        self.log.write_bytes(raw[:-8])
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-unreadable', caught.exception.code)

    def test_schema1_without_path_base_is_refused_before_touching_the_log(self):
        self.contract([
            {'id': 'R1', 'role': 'researcher', 'phase': 'open',
             'path': 'kernel/contracts/CONTRACT.md', 'scope': 'full_document'},
        ], schema=1)
        # 故意**不写日志**：契约（迁移缺口）先拒绝 ⇒ 顺序是 required → gate，不是先解码再判。
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual(topic_admission.READING_CONTRACT_PATH_BASE_MISSING,
                         caught.exception.code)


# --------------------------------------------------------------------------- 公开 schema 1 的真实链


class Schema1ContractChainTests(unittest.TestCase):
    """公开 schema 1 的**真实链**：`initialize_layout` 安装 → 真实 raw read/goal zstd → Node →
    prepare → proof → `check_decision`。

    ⛔ 不 mock `reading_evidence.evaluate` / `verify_native_goal` / `recheck_native_goal`；
    patch 只有三样（父授权）：`native_goal_evidence._host` 指临时可信根、`_current_entry_tokens`
    指夹具入口、`DSH_SESSION_ID`。
    ⚠️ 它只证明「公开清单**现行已声明的 9 条 open 义务**（含 `{topic}` 专题目标/现状两条与实验规则
    R12）被逐项读完即可准入」；⛔ 不证明与源 schema 2 的 8 条等价（`equivalence` 仍是
    `not-proven-vs-source-schema2-eight`），⛔ 不写 F8/H20 整体通过。
    """

    CONTRACT_REL = 'AutoDL实验/框架/contracts/reading_required.json'
    OPEN_PATHS = {
        'R1': 'AutoDL实验/框架/contracts/CONTRACT.md',
        'R2': 'AutoDL实验/框架/contracts/plan.md',
        'R6': 'AutoDL实验/框架/contracts/context_budget.md',
        'R7': 'AutoDL实验/框架/contracts/framework_expectations.md',
        'R8': 'AutoDL实验/实验分析/MECHANISMS.md',
        'R9': 'AutoDL实验/实验分析/WAITING.md',
        'R10': f'AutoDL实验/实验分析/topics/{TOPIC}/TOPIC.md',
        'R11': f'AutoDL实验/实验分析/topics/{TOPIC}/STATUS.md',
        'R12': 'AutoDL实验/实验记录/EXPERIMENT_RULES.md',
    }
    OPEN_IDS = ['R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12']

    def setUp(self):
        from kernel.autoresearch.project_layout import initialize_layout
        self.tmp = tempfile.TemporaryDirectory(prefix='topic_admission_schema1_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name).resolve()
        self.ws = self.base / 'workspace'
        initialize_layout(ROOT, self.ws, ROOT / 'profiles' / 'agent-harness')
        # 合成专题材料（纯读取检查用；⛔ 不是真实研究 topic，⛔ 不作真实人授权证据）
        for name, text in (('TOPIC.md', '# 合成专题\n\n## 1 最终目的\n合成目标（夹具）\n'),
                           ('STATUS.md', '# 合成专题 · 研究现状\n\n## 2 一句话现状\n合成现状（夹具）\n')):
            path = self.ws / 'AutoDL实验' / '实验分析' / 'topics' / TOPIC / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8', newline='\n')
        self.trusted = self.base / 'trusted'
        self.directory = self.trusted / 'sessions' / 'project' / ('session-' + SESSION)
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'
        self.db = self.ws / 'state' / 'topics.sqlite'
        self.db.parent.mkdir(parents=True, exist_ok=True)
        # 真实专题行：expected goal objective 由它生成（native goal 必须逐字等于它）。
        self.writer = Topics(Store(self.db), workspace_root=str(self.ws))
        self.writer.create_topic(TOPIC, title='finetune', objective=TOPIC_OBJECTIVE,
                                 completion_criteria=TOPIC_CRITERIA)
        self.writer.configure_workspace(TOPIC, 0, absolute_path=str(self.ws / 'wt'),
                                        branch='finetune-b1')
        self.goal_text = topic_admission.build_objective(
            TOPIC, TOPIC_OBJECTIVE, TOPIC_CRITERIA)
        self.env = mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.tokens = mock.patch.object(nge, '_current_entry_tokens',
                                        return_value={'topic_cli.py'})
        self.tokens.start()
        self.addCleanup(self.tokens.stop)
        self.node = _node_bin()
        if not self.node:
            self.skipTest('本机没有可用 Node.js/Zstandard：跳过真实解压链')
        self.host_patch = mock.patch.object(
            nge, '_host', return_value=DSHHost(self.trusted, node=self.node))
        self.host_patch.start()
        self.addCleanup(self.host_patch.stop)

    # -- fixture ---------------------------------------------------------
    def lines_of(self, entry_id):
        return (self.ws / self.OPEN_PATHS[entry_id]).read_text(
            encoding='utf-8').splitlines()

    def read_pair(self, seq, entry_id, *, limit_lines=None):
        lines = self.lines_of(entry_id)
        shown = lines if limit_lines is None else lines[:limit_lines]
        text = '\n'.join(f'{index}: {line}' for index, line in enumerate(shown, 1))
        path = self.OPEN_PATHS[entry_id]
        return [native_fixture.call(seq, 'read', f'call-{entry_id}',
                                    {'file_path': path, 'offset': 1, 'limit': 2000},
                                    time_ms=nge._now_ms() - 3_000),
                native_fixture.result(seq + 1, f'call-{entry_id}', text,
                                      time_ms=nge._now_ms() - 2_000)]

    def build_log(self, *, entry_ids=('R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R12'),
                  limit_lines=None):
        rows = native_fixture.raw_rows(
            goal_value=native_fixture.goal(objective=self.goal_text),
            result_time=nge._now_ms() - 1_000,
            shell_command='python topic_cli.py --run',
            header_value=native_fixture.header(cwd=str(self.ws)))
        # 把 goal witness 挪到 seq 22/23，给现行 9 组 read（4..21，18 行）腾位置
        # （read 必须在 witness 之前；30/31/32/33 是夹具自己的 step/shell 行，⛔ 不占用）。
        for row in rows:
            if row.get('seq') == 10:
                row['seq'] = 22
            elif row.get('seq') == 11:
                row['seq'] = 23
        pairs = []
        seq = 4
        for entry_id in entry_ids:
            pairs.extend(self.read_pair(seq, entry_id, limit_lines=limit_lines))
            seq += 2
        cut = next(index for index, row in enumerate(rows)
                   if isinstance(row.get('seq'), int) and row['seq'] >= 22)
        rows = rows[:cut] + pairs + rows[cut:]
        _compress_rows(self.base, self.node, rows, self.log)
        return rows

    def topic(self):
        return self.writer.get_topic(TOPIC)

    def prepare(self):
        return topic_admission.prepare_admission(
            workspace_root=str(self.ws), topic=self.topic(), session=SESSION,
            db_path=str(self.db))

    def check(self, proof):
        conn = Store(self.db).connect()
        try:
            return topic_admission.check_decision(
                proof, topic_id=TOPIC, session=SESSION, generation=0, env=ENV_A,
                workspace_root=str(self.ws), db_path=str(self.db), conn=conn)
        finally:
            conn.close()

    def test_ascii_contract_layout_after_install_is_wired_end_to_end(self):
        """⚠️ 透明标注：ASCII 布局是**实际安装完成后在本用例里构造**的。

        `initialize_layout()` 只按模板里的中文目录安装（它不原生支持任意目录名）。本用例保留它装出的
        真实契约正文与 WAITING，然后在**临时工作区内部**把唯一 manifest 与四个选定必读文件搬到
        ASCII 路径，manifest 保持 `path_base='framework'`，并**按新基准重算全部 entries 的相对路径**
        （非选中条目仍指向原文件、原文件保留）。目的只有一个：证明适配层不依赖中文目录名。
        ⛔ 不删真实任何文件；原中文 manifest 只改名（先核绝对路径确在本临时 ws）。
        """
        import os as _os
        old_manifest = topic_admission._contract_path(str(self.ws))
        self.assertTrue(old_manifest.is_file())
        self.assertEqual(old_manifest.resolve(), (self.ws / self.CONTRACT_REL).resolve())
        self.assertTrue(old_manifest.resolve().is_relative_to(self.ws))
        old_base = old_manifest.resolve().parent.parent

        ascii_selected = {
            'R1': 'research/contracts/CONTRACT.md',
            'R2': 'research/contracts/plan.md',
            'R6': 'research/contracts/context_budget.md',
            'R7': 'research/contracts/framework_expectations.md',
            'R8': 'notes/MECHANISMS.md',
            'R9': 'notes/WAITING.md',
            'R10': f'notes/topics/{TOPIC}/TOPIC.md',
            'R11': f'notes/topics/{TOPIC}/STATUS.md',
            'R12': 'notes/rules/EXPERIMENT_RULES.md',
        }
        new_manifest_rel = 'research/contracts/reading_required.json'
        new_base = self.ws / 'research'

        data = json.loads(old_manifest.read_text(encoding='utf-8'))
        by_id = {entry['id']: entry for entry in data['entries']}
        for entry in data['entries']:
            # 专题占位条目按当前专题 id 解析出真实文件再搬家（搬家后路径不再含占位符）。
            target = (old_base / entry['path'].replace('{topic}', TOPIC)).resolve()
            new_target = target
            if entry['id'] in ascii_selected:
                new_target = self.ws / ascii_selected[entry['id']]
                new_target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(target, new_target)
            entry['path'] = _os.path.relpath(new_target, new_base).replace(_os.sep, '/')
        self.assertEqual('framework', data.get('path_base'))
        new_manifest = self.ws / new_manifest_rel
        new_manifest.parent.mkdir(parents=True, exist_ok=True)
        new_manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n',
                                encoding='utf-8')
        # 原唯一 manifest 改名（不再是 reading_required.json），原文件一个不删。
        safe_name = old_manifest.with_name('reading_required.installed-ascii.bak.json')
        old_manifest.rename(safe_name)
        self.assertFalse(old_manifest.exists())
        self.assertTrue(safe_name.is_file())

        # fixture 断言：manifest 与 9 条选定路径全部 ASCII，且仍指向真实文件
        self.assertTrue(new_manifest_rel.isascii())
        for entry_id, rel in ascii_selected.items():
            with self.subTest(entry=entry_id):
                self.assertTrue(rel.isascii(), rel)
                self.assertTrue((self.ws / rel).is_file(), rel)
                self.assertEqual(
                    os.path.relpath(self.ws / rel, new_base).replace(os.sep, '/'),
                    by_id[entry_id]['path'])

        # 非选中条目也按新基准重算过：原文件保留、目标仍可打开（⛔ 不因换位置丢其它角色路径）
        for entry in data['entries']:
            if entry['id'] in ascii_selected:
                continue
            self.assertTrue((new_base / entry['path']).resolve().is_file(), entry['id'])

        self.CONTRACT_REL = new_manifest_rel
        self.OPEN_PATHS = dict(ascii_selected)

        # 唯一发现 + 元数据（schema 1 / researcher / framework / 现行 9 条）
        located = topic_admission._locate_contract(str(self.ws))
        self.assertEqual(new_manifest_rel, located['relative'])
        out = topic_admission.inspect_required_reading(str(self.ws), TOPIC)
        self.assertEqual(1, out['schema'])
        self.assertEqual('researcher', out['role'])
        self.assertEqual('framework', out['path_base'])
        self.assertEqual(new_manifest_rel, out['manifest'])
        self.assertEqual(self.OPEN_IDS,
                         [item['id'] for item in out['required']])
        self.assertEqual([ascii_selected[item['id']] for item in out['required']],
                         [item['path'] for item in out['required']])
        self.assertTrue(all(item['path'].isascii() for item in out['required']))

        # 真实链：raw 读取 9 个 ASCII 文件 → Node → prepare → check（⛔ 不 mock verifier）
        self.build_log()
        proof = self.prepare()
        self.assertEqual(1, proof.reading['contract_schema'])
        self.assertEqual('researcher', proof.reading['role'])
        self.assertEqual('framework', proof.contract['path_base'])
        self.assertEqual(new_manifest_rel, proof.contract['manifest'])
        self.assertEqual(self.OPEN_IDS, proof.reading['required_ids'])
        self.assertTrue(all(entry['state'] == 'GREEN' for entry in proof.reading['entries']))
        self.assertIs(True, self.check(proof))

    # -- 正例 ------------------------------------------------------------
    def test_public_schema1_chain_reaches_proof_and_recheck(self):
        self.build_log()
        proof = self.prepare()
        reading = proof.reading
        self.assertEqual(1, reading['contract_schema'])
        self.assertEqual('researcher', reading['role'])
        self.assertEqual('open', reading['phase'])
        self.assertEqual('framework', reading['path_base'])
        self.assertEqual(self.CONTRACT_REL, reading['manifest'])
        self.assertEqual('not-proven-vs-source-schema2-eight', reading['equivalence'])
        self.assertEqual(self.OPEN_IDS, reading['required_ids'])
        self.assertEqual(self.OPEN_IDS,
                         [entry['id'] for entry in reading['entries']])
        self.assertTrue(all(entry['state'] == 'GREEN' for entry in reading['entries']))
        contract = proof.contract
        self.assertEqual(1, contract['schema'])
        self.assertEqual('researcher', contract['role'])
        self.assertEqual(self.CONTRACT_REL, contract['manifest'])
        self.assertEqual(
            hashlib.sha256((self.ws / self.CONTRACT_REL).read_bytes()).hexdigest(),
            contract['manifest_sha256'])
        self.assertIs(True, self.check(proof))
        record = topic_admission.admission_record(proof)
        self.assertEqual(1, record['reading']['contract_schema'])
        self.assertEqual('researcher', record['reading']['role'])
        self.assertEqual('framework', record['reading']['path_base'])
        self.assertEqual(self.CONTRACT_REL, record['reading']['manifest'])
        self.assertNotIn('liveVerified', record)
        # ⛔ 不写 F8/H20 整体通过
        self.assertNotIn('F8', repr(record))
        self.assertNotIn('H20', repr(record))

    # -- 反例 ------------------------------------------------------------
    def test_missing_any_open_obligation_is_red(self):
        for missing in self.OPEN_IDS:
            with self.subTest(missing=missing):
                keep = tuple(item for item in self.OPEN_IDS if item != missing)
                self.build_log(entry_ids=keep)
                with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                    self.prepare()
                self.assertEqual('reading-red', caught.exception.code)
                states = {entry['id']: entry['state']
                          for entry in caught.exception.reading['entries']}
                self.assertEqual('MISSING', states[missing])

    def test_unread_experiment_rules_under_old_entry_set_is_still_green(self):
        """**改前反例（可测）**：把 R12 从临时安装件的契约里去掉（= 改前的 8 条集合）后，
        同一批 8 条 read 仍然判绿 ⇒ 机械证据：**从未读实验规则也可能 GREEN**。

        ⚠️ 只在临时工作区的安装副本上删条目；⛔ 不改仓库契约、⛔ 不声明与源 schema 2 的 8 条等价。
        """
        contract_path = self.ws / self.CONTRACT_REL
        data = json.loads(contract_path.read_text(encoding='utf-8'))
        data['entries'] = [entry for entry in data['entries'] if entry['id'] != 'R12']
        contract_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n',
                                 encoding='utf-8')
        self.build_log(entry_ids=[item for item in self.OPEN_IDS if item != 'R12'])
        proof = self.prepare()
        self.assertEqual('GREEN', proof.reading['verdict'])
        self.assertNotIn('R12', proof.reading['required_ids'])
        self.assertEqual('not-proven-vs-source-schema2-eight', proof.reading['equivalence'])

    def test_unread_experiment_rules_is_red_and_reading_it_turns_green(self):
        """**现行契约**：同一批 read 缺 R12 ⇒ `reading-red`（R12=MISSING）；补读 R12 后回 GREEN。

        读取走现有真实链（raw rows → 真 Node 解压 → 行号: 正文逐行比对当前字节），
        ⛔ 不 mock `reading_evidence.evaluate`、⛔ 不伪造 host_attested。
        """
        without = [item for item in self.OPEN_IDS if item != 'R12']
        self.build_log(entry_ids=without)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        states = {entry['id']: entry['state'] for entry in caught.exception.reading['entries']}
        self.assertEqual('MISSING', states['R12'])
        for entry_id in without:
            self.assertEqual('GREEN', states[entry_id])

        # 补读实验规则（真实 read 配对）后同一契约判绿，且核的是**整份**当前字节
        self.build_log()
        proof = self.prepare()
        self.assertEqual('GREEN', proof.reading['verdict'])
        self.assertEqual(self.OPEN_IDS, proof.reading['required_ids'])
        entries = {entry['id']: entry for entry in proof.reading['entries']}
        rules = entries['R12']
        self.assertEqual('GREEN', rules['state'])
        self.assertEqual('AutoDL实验/实验记录/EXPERIMENT_RULES.md', rules['path'])
        self.assertTrue((self.ws / rules['path']).is_file())
        # 整份读：没有截断 / 单行被削，且 read 调用数覆盖全部现行义务
        self.assertEqual(0, proof.reading['truncated_reads'])
        self.assertEqual(0, proof.reading['capped_lines'])
        self.assertGreaterEqual(proof.reading['tool_calls_read'], len(self.OPEN_IDS))
        self.assertIs(True, self.check(proof))

    def test_experiment_rules_current_bytes_change_turns_partial(self):
        """当前字节变了 ⇒ R12 从 GREEN 变 PARTIAL（读的是**现行**正文，不是一次性背书）。"""
        self.build_log()
        target = self.ws / self.OPEN_PATHS['R12']
        text = target.read_text(encoding='utf-8')
        target.write_text(text.replace('## 0 一句话', '## 0 一句话（改前件已变）', 1),
                          encoding='utf-8', newline='\n')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        states = {entry['id']: entry['state'] for entry in caught.exception.reading['entries']}
        self.assertEqual('PARTIAL', states['R12'])

    def test_anchor_excerpt_is_not_full_reading(self):
        # anchor 只作导航：只读开头 20 行 ⇒ 通用文档 PARTIAL ⇒ 判红（⛔ 不因 anchor 命中就算读过）；
        # 专题条目是 tail 例外/短骨架，整份读仍是 GREEN。
        self.build_log(limit_lines=20)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('reading-red', caught.exception.code)
        states = {entry['id']: entry['state'] for entry in caught.exception.reading['entries']}
        for entry_id in ('R1', 'R2', 'R6', 'R7', 'R8', 'R9', 'R12'):
            self.assertEqual('PARTIAL', states[entry_id])
        for entry_id in ('R10', 'R11'):
            self.assertEqual('GREEN', states[entry_id])

    def test_contract_swap_after_prepare_is_rejected(self):
        self.build_log()
        proof = self.prepare()
        path = self.ws / self.CONTRACT_REL
        data = json.loads(path.read_text(encoding='utf-8'))
        data['entries'] = [entry for entry in data['entries'] if entry['id'] != 'R9']
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-contract-changed', caught.exception.code)
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_deleted_contract_after_prepare_is_rejected(self):
        self.build_log()
        proof = self.prepare()
        (self.ws / self.CONTRACT_REL).unlink()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-contract-missing', caught.exception.code)


# --------------------------------------------------------------------------- 真实写事务（**核心**，非端到端）


class WriteTransactionTests(AdmissionCase):
    """⚠️ 范围的准确说法：**「核验核心在一个真实 BEGIN IMMEDIATE 临时事务里被调用」**。

    ⛔ 这**不是** `Topics.open_session` 的端到端准入证明：`boot()` 只建专题与绑定（不调
    `open_session`，因为公开入口现在**也要**跑准入，本用例不为它造真实日志链），
    事务里的 `check_decision(...) + INSERT/UPDATE` 是**测试自己手写**的接线形状（对应原 `_open()`
    第一句 `_check_admission()`），只证明「拒绝时一行不写、放行时后续写才落盘」。
    夹具：proof 由 `_issue_proof()` 造（reading/evidence 都是夹具），`recheck_native_goal` 被 patch。
    """

    def boot(self):
        """专题行已由 `AdmissionCase.setUp()` 建成**真实库行**；这里只备好工作区并返回句柄。"""
        (self.ws / 'wt').mkdir(parents=True, exist_ok=True)
        return Topics(Store(self.db), workspace_root=str(self.ws))

    def test_accept_inside_real_transaction_then_write_commits(self):
        topics = self.boot()
        self.assertEqual(0, topics.get_topic(TOPIC)['generation'])
        proof = self.issue(generation=0)
        with topics.store.transaction() as conn:
            self.assertIs(True, self.check(proof, generation=0, conn=conn))
            conn.execute(
                "INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,actor)"
                " VALUES (?,?,1,'open','1999-01-01T00:00:00Z','main')", (TOPIC, SESSION))
            conn.execute("UPDATE topics SET generation=1, updated_by='admission-ok'"
                         " WHERE id=?", (TOPIC,))
        topic = topics.get_topic(TOPIC)
        self.assertEqual('admission-ok', topic['updated_by'])
        self.assertEqual(1, topic['generation'])
        self.assertEqual(1, len(topics.list_sessions(TOPIC)))

    def test_rejection_inside_real_transaction_writes_nothing(self):
        topics = self.boot()
        before_topic = topics.get_topic(TOPIC)
        before_sessions = topics.list_sessions(TOPIC)
        stale = self.issue(generation=0)  # proof 绑的是旧代际
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            with topics.store.transaction() as conn:
                self.check(stale, generation=1, conn=conn)
                conn.execute("UPDATE topics SET updated_by='must-not-land' WHERE id=?", (TOPIC,))
                conn.execute(
                    "INSERT INTO topic_sessions (topic_id,session_id,generation,status,opened_at,actor)"
                    " VALUES (?,?,?,'open','1999-01-01T00:00:00Z','main')",
                    (TOPIC, SESSION_B, 99))
        self.assertEqual('admission-stale-generation', caught.exception.code)
        after_topic = topics.get_topic(TOPIC)
        self.assertEqual(before_topic['updated_by'], after_topic['updated_by'])
        self.assertEqual(before_topic['version'], after_topic['version'])
        self.assertEqual(before_topic['generation'], after_topic['generation'])
        self.assertEqual(len(before_sessions), len(topics.list_sessions(TOPIC)))
        self.assertIsNone(topics.leader(TOPIC))

    def test_plain_dict_inside_real_transaction_writes_nothing(self):
        topics = self.boot()
        before = topics.get_topic(TOPIC)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            with topics.store.transaction() as conn:
                self.check({'ok': True}, generation=0, conn=conn)
                conn.execute("UPDATE topics SET updated_by='must-not-land' WHERE id=?", (TOPIC,))
        self.assertEqual('admission-missing', caught.exception.code)
        self.assertEqual(before['updated_by'], topics.get_topic(TOPIC)['updated_by'])

    def test_db_path_must_match_the_store_used_in_the_transaction(self):
        topics = self.boot()
        other = self.state / 'other.sqlite'
        Store(other)
        proof = self.issue(generation=0)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            with topics.store.transaction() as conn:
                self.check(proof, generation=0, db_path=str(other), conn=conn)
                conn.execute("UPDATE topics SET updated_by='must-not-land' WHERE id=?", (TOPIC,))
        self.assertEqual('admission-db-mismatch', caught.exception.code)
        self.assertNotEqual('must-not-land', topics.get_topic(TOPIC)['updated_by'])

    def test_transaction_is_real_begin_immediate(self):
        self.boot()
        with Store(self.db).transaction() as conn:
            mode = conn.execute('PRAGMA journal_mode').fetchone()[0]
            self.assertIn(str(mode).lower(), ('delete', 'wal', 'truncate', 'persist', 'memory'))
            self.assertTrue(conn.in_transaction)
            with self.assertRaises(sqlite3.OperationalError):
                conn.execute('BEGIN IMMEDIATE')  # 已经在写事务里，不能再开一个


# --------------------------------------------------------------------------- 目标正文绑定（round16）
#
# 已证实缺口：`verify_native_goal()` 只核 `objective.startswith(marker)`，而 prepare 从来不用专题库里
# 的正文生成期望目标 —— ⇒「marker 正确、正文不是专题库生成文本」也能准入。
# 这一段只做**协调级**负例/正例（reading 闸换成与契约一致的显式假判词），真实 zstd/Node/native/
# reading 链在 `RealReadingGateTests` 与 `tests/test_topic_admission_entry.py`。

class ObjectiveBindingTests(AdmissionCase):
    def test_marker_only_foreign_body_is_rejected_before_proof(self):
        self.verify.return_value = self.evidence(objective=MARKER + '目标：别的专题的正文。')
        self.open_gate()
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        exc = caught.exception
        self.assertEqual('goal-objective-mismatch', exc.code)
        self.assertIs(True, exc.detail['marker_matched'])
        self.assertEqual(self.expected_objective, exc.detail['expected_objective'])
        self.assertEqual(MARKER + '目标：别的专题的正文。', exc.detail['returned_objective'])
        self.assertNotEqual(exc.detail['expected_sha256'], exc.detail['returned_sha256'])
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}],
                         exc.detail['next_native_tools'])
        self.assertIsNone(exc.detail['max_goal_rounds']['value'])
        self.assertEqual('existing-goal-budget-or-current-human-budget',
                         exc.detail['max_goal_rounds']['source'])
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_db_objective_and_criteria_generate_the_expected_text(self):
        """正例：期望正文 == 真实库行按同一算法生成的那一份（⛔ 不是调用方拼的）。"""
        self.open_gate()
        proof = self.prepare()
        self.assertEqual(self.expected_objective, proof.objective['objective'])
        self.assertEqual(topic_admission._sha256_text(self.expected_objective),
                         proof.objective['objective_sha256'])
        self.assertEqual(TOPIC_OBJECTIVE, proof.objective['db_objective'])
        self.assertEqual(TOPIC_CRITERIA, proof.objective['db_completion_criteria'])
        self.assertIs(True, self.check(proof))

    def test_same_body_but_different_criteria_is_rejected(self):
        foreign = topic_admission.build_objective(TOPIC, TOPIC_OBJECTIVE, '另一套验收条件')
        self.assertNotEqual(self.expected_objective, foreign)
        self.verify.return_value = self.evidence(objective=foreign)
        self.open_gate()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare()
        self.assertEqual('goal-objective-mismatch', caught.exception.code)
        self.assertIs(True, caught.exception.detail['marker_matched'])

    def test_forged_topic_dict_cannot_bypass_the_real_db_row(self):
        self.open_gate()
        before = len(topic_admission._ISSUED_PROOFS)
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(topic={'objective': '调用方伪造的正文'})
        exc = caught.exception
        self.assertEqual('topic-row-mismatch', exc.code)
        self.assertEqual('objective', exc.detail['field'])
        self.assertEqual(topic_admission.OBJECTIVE_SOURCE, exc.detail['objective_source'])
        self.assertNotEqual(exc.detail['given_sha256'], exc.detail['db_sha256'])
        # 目标绑定在必读闸/原生观察之前就拒绝：⛔ 不先跑一遍再放行
        self.verify.assert_not_called()
        self.assertEqual(before, len(topic_admission._ISSUED_PROOFS))

    def test_missing_database_is_structured(self):
        absent = self.state / 'absent.sqlite'
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(db_path=str(absent))
        self.assertEqual('database-missing', caught.exception.code)
        self.assertEqual(topic_admission.OBJECTIVE_SOURCE,
                         caught.exception.detail['objective_source'])
        self.verify.assert_not_called()
        self.assertFalse(absent.exists(), '⛔ 只读生成不许建库')

    def test_schema_without_topics_table_is_structured(self):
        bare = self.state / 'bare.sqlite'
        conn = sqlite3.connect(str(bare))
        try:
            conn.execute('CREATE TABLE other(x)')
            conn.commit()
        finally:
            conn.close()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(db_path=str(bare))
        self.assertEqual('schema-missing-table', caught.exception.code)
        self.verify.assert_not_called()

    def test_schema_missing_required_column_is_structured(self):
        partial = self.state / 'partial.sqlite'
        conn = sqlite3.connect(str(partial))
        try:
            conn.execute('CREATE TABLE topics(id TEXT PRIMARY KEY, status TEXT, version INTEGER)')
            conn.commit()
        finally:
            conn.close()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.prepare(db_path=str(partial))
        self.assertEqual('schema-missing-column', caught.exception.code)
        self.verify.assert_not_called()

    def test_db_objective_changed_after_prepare_is_rejected_in_transaction(self):
        self.open_gate()
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'], objective='准备后改的正文')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        exc = caught.exception
        self.assertEqual('admission-objective-changed', exc.code)
        self.assertEqual(topic_admission._sha256_text(self.expected_objective),
                         exc.detail['expected_sha256'])
        # 只测试自己预先改的字段保留（复核不回滚、不写库）
        after = self.writer.get_topic(TOPIC)
        self.assertEqual('准备后改的正文', after['objective'])
        self.assertEqual(current['version'] + 1, after['version'])

    def test_db_criteria_changed_after_prepare_is_rejected_in_transaction(self):
        self.open_gate()
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'],
                                     completion_criteria='准备后改的验收标准')
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-objective-changed', caught.exception.code)

    def test_unrelated_title_edit_does_not_false_reject(self):
        self.open_gate()
        proof = self.prepare()
        current = self.writer.get_topic(TOPIC)
        self.writer.set_topic_fields(TOPIC, current['version'], title='只改标题')
        self.assertIs(True, self.check(proof))

    def test_bound_objective_is_covered_by_the_digest(self):
        self.open_gate()
        proof = self.prepare()
        forged = dict(proof.objective)
        forged['objective'] = '[观察者] 专题：finetune。目标：伪造。'
        object.__setattr__(proof, 'objective_json', topic_admission._canonical(forged))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-invalid', caught.exception.code)

    def test_current_row_missing_at_transaction_time_is_structured(self):
        self.open_gate()
        proof = self.prepare()
        conn = Store(self.db).connect()
        try:
            conn.execute('PRAGMA foreign_keys=OFF')
            conn.execute('BEGIN IMMEDIATE')
            conn.execute('DELETE FROM topics WHERE id=?', (TOPIC,))
            conn.execute('COMMIT')
        finally:
            conn.close()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-topic-missing', caught.exception.code)

    def test_topics_table_missing_at_transaction_time_is_structured(self):
        self.open_gate()
        proof = self.prepare()
        conn = Store(self.db).connect()
        try:
            conn.execute('PRAGMA foreign_keys=OFF')
            conn.execute('BEGIN IMMEDIATE')
            conn.execute('DROP TABLE topics')
            conn.execute('COMMIT')
        finally:
            conn.close()
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-schema-missing', caught.exception.code)

    def test_status_change_after_prepare_is_rejected(self):
        self.open_gate()
        proof = self.prepare()
        with Store(self.db).transaction() as conn:
            conn.execute("UPDATE topics SET status='paused' WHERE id=?", (TOPIC,))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-topic-changed', caught.exception.code)

    def test_row_generation_mismatch_is_rejected(self):
        self.open_gate()
        proof = self.prepare()
        with Store(self.db).transaction() as conn:
            conn.execute('UPDATE topics SET generation=5 WHERE id=?', (TOPIC,))
        with self.assertRaises(topic_admission.AdmissionDenied) as caught:
            self.check(proof)
        self.assertEqual('admission-stale-generation', caught.exception.code)

    def test_connection_must_be_the_bound_database(self):
        self.open_gate()
        proof = self.prepare()
        other = self.state / 'other-round16.sqlite'
        Store(other)
        wrong = Store(other).connect()
        try:
            with self.assertRaises(topic_admission.AdmissionDenied) as caught:
                self.check(proof, conn=wrong)
        finally:
            wrong.close()
        self.assertEqual('admission-connection-mismatch', caught.exception.code)


if __name__ == '__main__':
    unittest.main(verbosity=2)
