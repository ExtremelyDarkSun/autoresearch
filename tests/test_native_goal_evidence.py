# LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
# GENERATED-BY: DSH subagent（native-engine-round9 有界本地移植，2026-12-07 01:48 +08:00；本轮 Get-Date 实测）
# LAST-EDIT: 2026-12-07 01:59 +08:00（**只改文件头时间戳，用例/断言一行未动**；时间取自 `Get-Date`
#            实测）。此前同一份测试的实质修正：真实 Node 解压链的压缩脚本每帧补 `\n` 记录分隔符
#            （CRLF 平台的残留 `\r` 曾掩盖该缺陷），fixture 源文件用 `newline='\n'` 强制 LF +
#            断言源里无 `\r`；产品引擎一行未动，用例数仍 67。首版 01:48 +08:00。公开内核
#            `kernel/autoresearch/native_goal_evidence.py` 的
#            离线公共测试：合成事件 + 临时可信根，⛔ 不读真实 `~/.dsh`。
# PURPOSE: 守住「原生 get_goal 返回观察」的判据本体不被移植改宽：调用/结果精确配对、最新
#          goal call 优先、goal/change 快照、armed/active/budget、TTL/future skew、fork cut、
#          同步 shell 自锚与唯一未完成边界、同 seq / 同 callId 副本歧义、唯一 v4 日志定位。
#          另守住三处**适配**边界：可信根不依赖 `DSH_HOME`、匹配路径不得逃出 sessions 根、
#          `_decode_log` 只把 `DSHHost._decode` 的 raw rows 交回原 normalizer（原
#          `_load_gate` 那条对原仓库的依赖已删除），以及生产入口没有 log_path/now/events/
#          decoder/root/goal 这类绕路参数。
# ORIGIN: 原仓库 `D:\example-workspace\AutoDL实验\框架\code\runtime\
#          test_native_goal_evidence.py`（388 行 / 36 个测试）里的**纯 fixture 形状**
#          （`goal` / `result_payload` / `call` / `result` / `session_event` / `header` /
#          `events` / `verify`）——本文件是本仓库**独立**副本，逐字保留判据输入形状，
#          ⛔ 不再 import 原仓库绝对路径、⛔ 不复制弱化引擎（引擎来自本仓库移植件）。
#          判据语义来源：`框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md` H1（L492）/ H20（L523）。
#          新增边界来自本轮移植决定：可信根改用 `kernel/autoresearch/host_evidence.py` 的
#          `DSHHost()` 默认根（不采信 `DSH_HOME`）、`_decode_log` 走 `DSHHost._decode`。
# CUMULATIVE-DELTA: 首版。36 条原测试形状全部保留（仅「日志怎么来」相关的 4 条按新适配改写：
#          歧义/唯一/重试/同 seq 冲突改用 `mock.patch.object(n, '_host', ...)` 注入临时
#          `DSHHost`，⛔ 不再 `mock.patch.dict(DSH_HOME)`）。新增：可信根不受 `DSH_HOME` 影响、
#          `session.v4` 唯一性（v3 不顶替）、匹配路径逃出 sessions 根即拒、raw rows →
#          原 normalizer → `_verify_events` 的端到端回环、goal/change 快照 objective 显式正反例、
#          `verify_native_goal` / `recheck_native_goal` 的生产入口语义与「无参数绕路」、
#          `NativeGoalEvidence` 只读性、`_load_gate` 已删除。全部临时目录/内存夹具。
#          2026-12-07 02:20 补两条真实 Node 24 解压链（本机没 Node/无 Zstandard 时显式 skip），
#          并修好它们的**帧分隔符**：每帧压 `line + '\n'`，源文件强制 LF —— 之前 CRLF 平台的
#          残留 `\r` 会掩盖「帧里没分隔符」这个缺陷（Linux LF 会粘成 `{...}{...}`）。
"""原生 goal 证据引擎（公开内核移植版）的离线测试。

⛔ 这里**没有**真实宿主验收：不读真实 `~/.dsh`、不调 goal API/SDK、不建 goal、不 claim、
不写 SQLite、不造 AdmissionProof。合成事件只能证明「判据按源码拒绝/接受什么」，不能证明
真实日志上跑通，也不能证明 H20 的「同一真人回合 get→create→get→claim」四步。
"""
from __future__ import annotations

import ast
import copy
import hashlib
import inspect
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
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from kernel.autoresearch import native_goal_evidence as n  # noqa: E402
from kernel.autoresearch.host_evidence import DSHHost  # noqa: E402

SESSION = '11111111-1111-4111-8111-111111111111'
OTHER = '22222222-2222-4222-8222-222222222222'
TOPIC = 'finetune'
MARKER = f'[观察者] 专题：{TOPIC}。'
GOAL_ID = 'goal-1'
OTHER_GOAL_ID = '22222222-2222-4222-8222-222222222222'


def _current_entry_name():
    """本进程真实入口的文件名（直接跑 = 本文件；`-m unittest` = unittest 的 `__main__`）。

    这不是放宽判据：被测 `_current_entry_tokens()` 本来就以 `__main__.__file__` /
    `sys.argv[0]` 作为自锚来源；fixture 只是把**同一个真实事实**写进合成 shell 命令，
    好让「同步 self-anchor」正例在两种运行方式下都成立。负例用别的程序名——它在两个来源里
    都不出现，所以拒得掉。
    """
    main = sys.modules.get('__main__')
    entry = getattr(main, '__file__', None)
    if isinstance(entry, str) and entry:
        return Path(entry).name
    if sys.argv and isinstance(sys.argv[0], str) and sys.argv[0]:
        return Path(sys.argv[0]).name
    raise AssertionError('找不到当前入口文件名，无法构造同步 self-anchor fixture')


SELF_ENTRY = _current_entry_name()
SHELL_COMMAND = f'python {SELF_ENTRY} --run'


# ── fixture（形状来自原仓库 test_native_goal_evidence.py，本仓库独立副本）─────────────


def goal(**overrides):
    value = {'id': GOAL_ID, 'revision': 1, 'objective': MARKER + '目标：x。',
             'phase': 'active', 'roundsStarted': 0, 'maxGoalRounds': 10}
    value.update(overrides)
    return value


def result_payload(g='<default>', activation='armed'):
    return json.dumps({'goal': goal() if g == '<default>' else g,
                       'activation': activation}, ensure_ascii=False)


def call(seq, name, cid, args, *, turn=1, step=1, time_ms=1_000_000):
    return {'type': 'tool/call', 'seq': seq, 'time': time_ms, 'data': {
        'name': name, 'callId': cid, 'arguments': json.dumps(args),
        'turn': turn, 'step': step}}


def result(seq, cid, text, *, turn=1, step=1, time_ms=1_000_100, is_error=False,
           text_parts=None):
    content = text_parts if text_parts is not None else [{'type': 'text', 'text': text}]
    return {'type': 'tool/result', 'seq': seq, 'time': time_ms, 'data': {
        'turn': turn, 'step': step, 'message': {
            'role': 'tool', 'toolCallId': cid,
            'source': {'kind': 'tool', 'callId': cid},
            'content': content, 'isError': is_error, 'id': 'm-' + str(seq)}}}


def session_event(header_value):
    return {'type': 'session', 'data': header_value}


def header(**overrides):
    value = {'type': 'session', 'version': 4, 'id': SESSION,
             'createdAt': 1, 'cwd': str(ROOT), 'isSeeded': False,
             'delegationDepth': 0, 'agentPreset': 'standard'}
    value.update(overrides)
    return value


def events(*, goal_value='<default>', activation='armed', phase='active',
           rounds=0, max_rounds=10, header_value=None, source_kind='goal',
           result_time=1_000_100, now_ms=1_001_000, include_goal=True,
           after_result=None, shell=True, shell_step=2,
           shell_command=SHELL_COMMAND, goal_change=None, end_seed_cut=None,
           reload_after=None, extra_message=None):
    """与原生日志形状一致的合成事件列表（`_verify_events` 直接吃的那一层）。"""
    hdr = header_value if header_value is not None else header()
    g = goal() if goal_value == '<default>' else goal_value
    if g is not None:
        g = dict(g)
        g['phase'] = phase
        g['roundsStarted'] = rounds
        g['maxGoalRounds'] = max_rounds
    ev = [session_event(hdr), {'type': 'turn/start', 'seq': 1, 'time': 2,
                               'data': {'turn': 1}}]
    if end_seed_cut is not None:
        ev.append({'type': 'session/end-seed', 'seq': end_seed_cut, 'time': 3,
                   'data': {'inherited': True}})
    ev.append({'type': 'user/message', 'seq': 2, 'time': 4, 'data': {
        'role': 'user', 'content': [{'type': 'text', 'text': 'go'}],
        'source': {'kind': source_kind, 'goalId': GOAL_ID, 'revision': 1,
                   'round': rounds} if source_kind == 'goal' else {'kind': source_kind}}})
    if goal_change is not None:
        ev.append({'type': 'goal/change', 'seq': 3, 'time': 5, 'data': {
            'kind': 'goal/change', 'operation': goal_change,
            'goal': {'id': GOAL_ID, 'revision': 1, 'phase': phase,
                     'roundsStarted': rounds, 'maxGoalRounds': max_rounds},
            'updatedAt': 5}})
    if include_goal:
        cid = 'call-get'
        ev.append(call(10, 'get_goal', cid, {}, time_ms=result_time - 2))
        ev.append(result(11, cid, result_payload(g, activation),
                         time_ms=result_time))
    if reload_after is not None:
        ev.append({'type': 'request/header', 'seq': 20, 'time': 6,
                   'data': {'header': {'config': {}}, 'reason': reload_after}})
    if after_result:
        ev.extend(after_result)
    if extra_message:
        ev.extend(extra_message)
    if shell:
        ev.append({'type': 'step/end', 'seq': 30, 'time': 7,
                   'data': {'turn': 1, 'step': 1}})
        ev.append({'type': 'step/start', 'seq': 31, 'time': 8,
                   'data': {'turn': 1, 'step': shell_step}})
        ev.append({'type': 'assistant/message', 'seq': 32, 'time': 9,
                   'data': {'turn': 1, 'step': shell_step,
                            'message': {'role': 'assistant', 'content': []}}})
        ev.append(call(33, 'pwsh', 'call-shell',
                       {'command': shell_command}, step=shell_step, time_ms=10))
    return ev


def raw_rows(**kw):
    """真实 raw rows 形状：header 行是**扁平**的（`type=session` + 字段在顶层，无 data 包裹）。

    原仓库 fixture 的 `session_event()` 把 header 包在 `data` 里，那只适用于直接喂
    `_verify_events`；过 `_load_events_once` 时必须用宿主真实的首行形状。
    """
    ev = events(**kw)
    header_row = dict(ev[0]['data'])
    return [header_row] + ev[1:]


def verify(ev, *, topic=TOPIC, session=SESSION, now_ms=1_001_000, repo_root=ROOT):
    return n._verify_events(
        ev, topic=topic, session=session, repo_root=repo_root,
        log_path=ROOT / 'synthetic.log',
        now_ms=n._now_ms() if now_ms is None else now_ms)


class NativePositiveTests(unittest.TestCase):
    def test_positive_records_observation_not_live(self):
        record = verify(events())
        self.assertEqual('observed_armed_at_return', record['state'])
        self.assertEqual('armed', record['returned_activation'])
        self.assertEqual('active', record['phase'])
        self.assertEqual(SESSION, record['session'])
        self.assertEqual('current-shell', record['invocation_boundary'])
        self.assertNotIn('liveVerified', record)
        self.assertNotIn('armed', record)  # 只允许 returned_activation

    def test_self_anchor_fixture_matches_real_entry(self):
        """fixture 的自锚名必须是本进程真实 token，否则正例就是假的（自检，不是放宽判据）。"""
        self.assertIn(SELF_ENTRY, n._current_entry_tokens())
        self.assertTrue(n._shell_matches_current_program(
            call(33, 'pwsh', 'call-shell', {'command': SHELL_COMMAND}, step=2)))

    def test_goal_change_before_result_must_match(self):
        record = verify(events(goal_change='create'))
        self.assertEqual(GOAL_ID, record['goal_id'])

    def test_subagent_notification_after_witness_does_not_invalidate(self):
        ev = events(extra_message=[
            {'type': 'user/message', 'seq': 40, 'time': 11, 'data': {
                'role': 'user', 'content': [{'type': 'text', 'text': 'notice'}],
                'source': {'kind': 'agent-message', 'senderSessionId': SESSION}}}])
        verify(ev)

    def test_truncated_copy_after_witness_uses_complete_original(self):
        ev = events(after_result=[
            result(12, 'call-get', '[... tool result middle pruned ...]', time_ms=1_000_050)])
        record = verify(ev, now_ms=1_001_000)
        self.assertEqual(11, record['result_seq'])

    def test_consistent_complete_copy_uses_earliest_original(self):
        ev = events(after_result=[
            result(12, 'call-get', result_payload(), time_ms=1_000_099)])
        record = verify(ev, now_ms=1_001_000)
        self.assertEqual(11, record['result_seq'])

    def test_future_time_within_30s_allowed(self):
        verify(events(result_time=1_030_000), now_ms=1_001_000)

    def test_fork_seed_witness_after_cut(self):
        record = verify(events(header_value=header(isSeeded=True), end_seed_cut=5))
        self.assertEqual(5, record['fork_cut_seq'])


class GoalChangeSnapshotTests(unittest.TestCase):
    """goal/change 快照里的 objective **显式**对齐才算「两份正文一致」。

    ⚠️ fixture 的 `goal_change='create'` 事件本来**不含** `data.goal.objective`；所以不能拿
    它冒充「两份 objective 一致」。这里显式补字段再逐字核对，并用改坏快照的反例证明
    `_check_goal_snapshot()` 在字段是 str 时**确实比较**（不是只记录）。
    """

    def test_snapshot_objective_explicitly_matches_then_mismatch_rejected(self):
        ev = events(goal_change='create')
        change = next(e for e in ev if e.get('type') == 'goal/change')
        self.assertNotIn('objective', change['data']['goal'])
        change['data']['goal']['objective'] = MARKER + '目标：x。'
        get_result = next(e for e in ev
                          if e.get('type') == 'tool/result' and e.get('seq') == 11)
        payload = json.loads(get_result['data']['message']['content'][0]['text'])
        self.assertEqual(payload['goal']['objective'],
                         change['data']['goal']['objective'])
        record = verify(ev)
        self.assertEqual(MARKER + '目标：x。', record['objective'])

        bad = events(goal_change='create')
        bad_change = next(e for e in bad if e.get('type') == 'goal/change')
        bad_change['data']['goal']['objective'] = MARKER + '目标：快照里的别的正文。'
        with self.assertRaises(n.NativeGoalError) as caught:
            verify(bad)
        self.assertEqual('native-goal-changed', caught.exception.code)


class NativeNegativeTests(unittest.TestCase):
    def assert_code(self, code, ev, **kw):
        with self.assertRaises(n.NativeGoalError) as caught:
            verify(ev, **kw)
        self.assertEqual(code, caught.exception.code, caught.exception.reason)
        return caught.exception

    def test_no_get_goal(self):
        ev = events(include_goal=False)
        err = self.assert_code('native-goal-verification-required', ev)
        self.assertEqual([{'name': 'get_goal', 'arguments': {}}],
                         err.detail['next_native_tools'])

    def test_goal_null_next_create_get(self):
        ev = events(goal_value=None, activation=None)
        err = self.assert_code('native-goal-verification-required', ev)
        self.assertTrue(err.detail['goal_null'])
        self.assertEqual('get_goal', err.detail['next_native_tools'][0]['name'])
        self.assertEqual('create_goal', err.detail['next_native_tools'][1]['name'])
        # ⛔ 拒绝详情只是**说明**：本模块不代创建 goal、不 resume。
        self.assertEqual(['get_goal', 'create_goal', 'get_goal'],
                         [item['name'] for item in err.detail['next_native_tools']])

    def test_marker_mismatch(self):
        ev = events(goal_value={'id': GOAL_ID, 'revision': 1,
                                'objective': 'maintenance goal',
                                'phase': 'active', 'roundsStarted': 0,
                                'maxGoalRounds': 10})
        self.assert_code('goal-topic-mismatch', ev)

    def test_marker_half_width_colon_and_leading_space_rejected(self):
        good = MARKER + '目标：x。'
        for case, objective in (
                ('half-width-colon', good.replace('专题：', '专题:', 1)),
                ('missing-colon', good.replace('专题：', '专题', 1)),
                ('leading-space', ' ' + good),
                ('other-topic', good.replace(TOPIC, 'other', 1))):
            with self.subTest(case=case):
                self.assert_code('goal-topic-mismatch',
                                 events(goal_value=goal(objective=objective)))

    def test_paused_and_disarmed_and_exhausted(self):
        self.assert_code('goal-unusable', events(phase='paused'))
        self.assert_code('goal-unusable', events(phase='complete'))
        self.assert_code('goal-disarmed', events(activation='disarmed'))
        self.assert_code('goal-budget-exhausted', events(rounds=10, max_rounds=10))
        self.assert_code('goal-budget-exhausted', events(rounds=11, max_rounds=10))
        # one left ⇒ 接受；0 cap 先在 schema 被拒。
        verify(events(rounds=9, max_rounds=10))
        self.assert_code('native-goal-schema-invalid',
                         events(rounds=0, max_rounds=0))

    def test_later_goal_change_rejected(self):
        ev = events(after_result=[
            {'type': 'goal/change', 'seq': 12, 'time': 11, 'data': {
                'kind': 'goal/change', 'operation': 'pause',
                'goal': {'id': GOAL_ID, 'revision': 2, 'phase': 'paused'}}}])
        self.assert_code('native-goal-changed', ev)

    def test_later_failed_update_rejects_without_old_success(self):
        cid = 'call-update'
        ev = events(after_result=[
            call(12, 'update_goal', cid, {'action': 'pause'}, step=2),
            result(13, cid, 'Error: no', step=2, is_error=True)])
        self.assert_code('native-goal-changed', ev)

    def test_latest_goal_call_must_be_get_goal(self):
        for name in ('create_goal', 'update_goal'):
            with self.subTest(tool=name):
                cid = f'call-{name}'
                ev = events(after_result=[
                    call(12, name, cid, {}, step=2),
                    result(13, cid, result_payload(), step=2)])
                self.assert_code('native-goal-changed', ev)

    def test_stale_and_future_over_30s(self):
        self.assert_code('native-goal-stale', events(result_time=1_000_000),
                         now_ms=1_200_001)
        self.assert_code('native-goal-stale', events(result_time=1_040_000),
                         now_ms=1_001_000)

    def test_new_direct_user_input_invalidates(self):
        ev = events(extra_message=[
            {'type': 'user/message', 'seq': 40, 'time': 11, 'data': {
                'role': 'user', 'content': [], 'source': {'kind': 'user'}}}])
        self.assert_code('native-goal-changed', ev)

    def test_resume_reload_invalidates_series_does_not(self):
        verify(events(reload_after='series'))
        ev = events(reload_after='resume')
        self.assert_code('native-goal-changed', ev)

    def test_fork_cut_after_witness_invalidates(self):
        ev = events(header_value=header(isSeeded=True), end_seed_cut=12)
        self.assert_code('native-goal-stale', ev)

    def test_fork_cut_must_precede_call_not_only_result(self):
        ev = events(header_value=header(isSeeded=True), end_seed_cut=10)
        self.assert_code('native-goal-stale', ev)

    def test_header_id_mismatch(self):
        ev = events(header_value=header(id='33333333-3333-4333-8333-333333333333'))
        self.assert_code('native-goal-session-mismatch', ev)

    def test_header_id_not_full_uuid_rejected(self):
        ev = events(header_value=header(id='session-1111'))
        self.assert_code('native-goal-session-mismatch', ev)

    def test_subagent_session_rejected(self):
        ev = events(header_value=header(origin='subagent', delegationDepth=1))
        self.assert_code('native-goal-verification-required', ev)

    def test_turn_closed_rejected(self):
        ev = events()
        ev.append({'type': 'turn/end', 'seq': 50, 'time': 20,
                   'data': {'turn': 1, 'reason': {'kind': 'completed'}}})
        self.assert_code('native-goal-verification-required', ev)

    def test_shell_boundary_missing_completed_parallel_and_wrong_program(self):
        self.assert_code('native-goal-verification-required', events(shell=False))
        ev = events()
        ev.append(result(34, 'call-shell', '{}', step=2, time_ms=11))
        self.assert_code('native-goal-verification-required', ev)
        ev = events()
        ev.append(call(34, 'pwsh', 'call-shell-2',
                       {'command': 'python topic_cli.py claim'}, step=3))
        self.assert_code('native-goal-replay-without-native-call', ev)
        ev = events(shell_step=1)
        self.assert_code('native-goal-replay-without-native-call', ev)
        ev = events(shell_command='python unrelated_native_engine.py')
        self.assert_code('native-goal-replay-without-native-call', ev)

    def test_background_shell_rejected(self):
        ev = events()
        for item in ev:
            if item.get('seq') == 33:
                item['data']['arguments'] = json.dumps({
                    'command': SHELL_COMMAND, 'run_in_background': True})
        self.assert_code('native-goal-verification-required', ev)

    def test_other_tool_result_after_witness_rejected(self):
        ev = events(after_result=[
            {'type': 'tool/result', 'seq': 34, 'time': 11, 'data': {
                'turn': 1, 'step': 2, 'message': {
                    'role': 'tool', 'toolCallId': 'other',
                    'source': {'kind': 'tool', 'callId': 'other'},
                    'content': [{'type': 'text', 'text': 'x'}], 'isError': False}}}])
        self.assert_code('native-goal-replay-without-native-call', ev)

    def test_empty_goal_id_and_bad_activation_schema(self):
        bad = goal()
        bad['id'] = ''
        self.assert_code('native-goal-schema-invalid', events(goal_value=bad))
        self.assert_code('native-goal-schema-invalid',
                         events(goal_value=goal(), activation=None))
        self.assert_code('native-goal-schema-invalid',
                         events(goal_value=goal(revision=0)))
        self.assert_code('native-goal-schema-invalid',
                         events(goal_value=goal(unexpected='x')))

    def test_result_without_fresh_get_call_rejected(self):
        ev = events()
        ev = [e for e in ev if not (e.get('type') == 'tool/call' and e.get('seq') == 10)]
        self.assert_code('native-goal-verification-required', ev)

    def test_later_old_get_copy_after_new_failed_get_rejected(self):
        # 新 get_goal 失败；旧 get_goal 的完整副本在更晚 seq 被重放，不能倒回旧成功。
        cid_new = 'call-get-new'
        ev = events(after_result=[
            call(40, 'get_goal', cid_new, {}, step=2),
            result(41, cid_new, 'Error: no goal', step=2, is_error=True),
            result(42, 'call-get', result_payload(), time_ms=1_000_099)])
        self.assert_code('native-goal-verification-required', ev)

    def test_error_and_complete_copy_conflict_rejected(self):
        ev = events(after_result=[
            result(12, 'call-get', 'Error: boom', time_ms=1_000_099, is_error=True)])
        self.assert_code('native-goal-ambiguous-result', ev)

    def test_ambiguous_complete_copies_rejected(self):
        ev = events(after_result=[
            result(12, 'call-get', result_payload(goal(revision=2)), time_ms=1_000_099)])
        self.assert_code('native-goal-ambiguous-result', ev)

    def test_step_must_be_positive_integer(self):
        ev = events()
        for item in ev:
            if item.get('seq') == 10:
                item['data']['step'] = 0
            if item.get('seq') == 11:
                item['data']['step'] = 0
        self.assert_code('native-goal-schema-invalid', ev)

    def test_get_goal_arguments_must_be_empty(self):
        ev = events()
        for item in ev:
            if item.get('seq') == 10:
                item['data']['arguments'] = json.dumps({'session': OTHER})
        self.assert_code('native-goal-schema-invalid', ev)

    def test_result_call_id_contradiction_rejected(self):
        ev = events()
        for item in ev:
            if item.get('seq') == 11:
                item['data']['message']['source']['callId'] = 'call-other'
        self.assert_code('native-goal-verification-required', ev)

    def test_topic_cli_in_other_script_shell_not_trusted(self):
        ev = events(shell_command='python topic_cli.py claim')
        self.assert_code('native-goal-replay-without-native-call', ev)


class NativeGoalEvidenceTypeTests(unittest.TestCase):
    """`NativeGoalEvidence` 只能由本模块签发、只读、`as_record()` 每次给新 dict。"""

    def test_only_issued_by_module_and_read_only(self):
        record = verify(events())
        with self.assertRaises(TypeError):
            n.NativeGoalEvidence(record, _sentinel=object())
        issued = n.NativeGoalEvidence(record, _sentinel=n._EVIDENCE_SENTINEL)
        with self.assertRaises(TypeError):
            issued.record_json = '{}'
        first = issued.as_record()
        first['state'] = 'tampered'
        self.assertEqual('observed_armed_at_return', issued.as_record()['state'])
        self.assertEqual(record['result_sha256'], issued.as_record()['result_sha256'])
        json.loads(issued.record_json)  # 必须是合法 JSON


class ResolveLogTests(unittest.TestCase):
    """唯一日志定位：完整 uuid 归一后恰好一份 `session.v4.jsonl.zstd`。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='native_goal_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.sessions = self.trusted / 'sessions'
        self.sessions.mkdir(parents=True)

    def _log(self, directory, *, name='session.v4.jsonl.zstd', payload=b'x'):
        target = directory / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
        return target

    def _host_patch(self):
        return mock.patch.object(n, '_host', return_value=DSHHost(self.trusted))

    def test_unique_session_exact_one(self):
        directory = self.sessions / 'project' / ('session-' + SESSION)
        expected = self._log(directory)
        with self._host_patch():
            path = n.resolve_unique_log(SESSION)
        self.assertEqual(expected.resolve(), path)

    def test_unique_session_ambiguity_rejected(self):
        self._log(self.sessions / 'project' / SESSION)
        self._log(self.sessions / 'project' / ('session-' + SESSION))
        with self._host_patch():
            with self.assertRaises(n.NativeGoalError) as caught:
                n.resolve_unique_log('session-' + SESSION)
        self.assertEqual('native-goal-session-ambiguous', caught.exception.code)

    def test_short_or_invalid_session_id_rejected(self):
        for value in ('session-1111', 'not-a-uuid', '', '1111-1111'):
            with self.subTest(session=value):
                with self.assertRaises(n.NativeGoalError) as caught:
                    n.resolve_unique_log(value)
                self.assertIn(caught.exception.code,
                              ('session-missing', 'session-invalid'))

    def test_v4_file_is_required_and_v3_does_not_substitute(self):
        directory = self.sessions / 'project' / ('session-' + SESSION)
        self._log(directory, name='session.v3.jsonl.zstd')
        with self._host_patch():
            with self.assertRaises(n.NativeGoalError) as caught:
                n.resolve_unique_log(SESSION)
        self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_two_versions_do_not_make_it_ambiguous(self):
        directory = self.sessions / 'project' / ('session-' + SESSION)
        self._log(directory, name='session.v3.jsonl.zstd')
        expected = self._log(directory)
        with self._host_patch():
            path = n.resolve_unique_log(SESSION)
        self.assertEqual(expected.resolve(), path)

    def test_missing_sessions_root_fails_closed(self):
        with mock.patch.object(n, '_host',
                               return_value=DSHHost(self.base / 'nope')):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.resolve_unique_log(SESSION)
        self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_matching_path_escaping_sessions_root_rejected(self):
        """匹配文件 resolve 后必须在可信 sessions 根内；越界即拒，不改挑另一份。"""
        outside = self.base / 'outside' / ('session-' + SESSION) / 'session.v4.jsonl.zstd'
        outside.parent.mkdir(parents=True, exist_ok=True)
        outside.write_bytes(b'x')
        with self._host_patch():
            with mock.patch.object(Path, 'rglob', return_value=iter([outside])):
                with self.assertRaises(n.NativeGoalError) as caught:
                    n.resolve_unique_log(SESSION)
        self.assertEqual('native-goal-unavailable', caught.exception.code)
        self.assertIn('越出可信 sessions 根', caught.exception.reason)

    def test_symlinked_log_escaping_root_rejected(self):
        """真实符号链接版本（缺建链权限时跳过，但上面的形状测试已覆盖同一判据）。"""
        outside = self.base / 'outside-file.jsonl.zstd'
        outside.write_bytes(b'x')
        directory = self.sessions / 'project' / ('session-' + SESSION)
        directory.mkdir(parents=True, exist_ok=True)
        link = directory / 'session.v4.jsonl.zstd'
        try:
            os.symlink(outside, link)
        except (OSError, NotImplementedError) as exc:  # Windows 非开发者模式
            self.skipTest(f'本机无法创建符号链接：{type(exc).__name__}: {exc}')
        with self._host_patch():
            with self.assertRaises(n.NativeGoalError) as caught:
                n.resolve_unique_log(SESSION)
        self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_trusted_root_ignores_dsh_home(self):
        """**不 mock `_host`**：真实 `DSHHost()` 的默认根必须落在 `Path.home()/.dsh`。

        为什么不能用 `_host` 替身：那只证明「resolve 用了 `_host().root`」，防不住将来有人把
        `DSH_HOME` 读回 `_host()` 里；只查 `_sessions_root` 源码也覆盖不到 `_host`。
        这里 `Path.home` 被临时替身接管（**真实 home 绝不读**），`DSH_HOME` 指向一个有日志的
        decoy：正向必须选 fake home 下的日志，反向（fake home 下没有日志）必须报「在可信根下
        找不到」，且消息里是 fake home 的 sessions 根。
        """
        fake_home = self.base / 'fake-home'
        real = self._log(fake_home / '.dsh' / 'sessions' / 'project'
                         / ('session-' + SESSION))
        decoy_home = self.base / 'decoy-home'
        decoy = self._log(decoy_home / 'sessions' / 'decoy-project'
                          / ('session-' + SESSION))
        with mock.patch.object(Path, 'home', return_value=fake_home), \
                mock.patch.dict(os.environ, {'DSH_HOME': str(decoy_home)}, clear=False):
            self.assertEqual((fake_home / '.dsh' / 'sessions').resolve(),
                             n._sessions_root())
            self.assertEqual(real.resolve(), n.resolve_unique_log(SESSION))
        # 反向：fake home 下没有日志，只有 `DSH_HOME` 指的 decoy 有 ⇒ 必须在可信根下找不到。
        real.unlink()
        with mock.patch.object(Path, 'home', return_value=fake_home), \
                mock.patch.dict(os.environ, {'DSH_HOME': str(decoy_home)}, clear=False):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.resolve_unique_log(SESSION)
        self.assertEqual('native-goal-unavailable', caught.exception.code)
        self.assertTrue(decoy.is_file(), 'decoy 仍在，说明拒绝不是因为它不存在')
        self.assertIn(str((fake_home / '.dsh' / 'sessions').resolve()),
                      caught.exception.reason)

    def test_sessions_root_does_not_read_dsh_home(self):
        """证据根只看 `_host().root`；函数体里没有 `os.environ`（AST 判，不判注释）。"""
        tree = ast.parse(inspect.getsource(n))
        node = next(item for item in ast.walk(tree)
                    if isinstance(item, ast.FunctionDef) and item.name == '_sessions_root')
        attributes = {item.attr for item in ast.walk(node)
                      if isinstance(item, ast.Attribute)}
        self.assertNotIn('environ', attributes)
        names = {item.id for item in ast.walk(node) if isinstance(item, ast.Name)}
        self.assertNotIn('os', names)
        called = {item.func.id for item in ast.walk(node)
                  if isinstance(item, ast.Call) and isinstance(item.func, ast.Name)}
        self.assertIn('_host', called)


class DecodeAdapterTests(unittest.TestCase):
    """`_decode_log` 只把 `DSHHost._decode` 的 raw rows 交回原 normalizer。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='native_goal_decode_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.path = self.base / 'session.v4.jsonl.zstd'
        self.path.write_bytes(b'not-real-zstd')

    def _host(self, decoder):
        return DSHHost(self.trusted, decoder=decoder)

    def test_original_repo_loader_is_gone(self):
        """删掉的是**代码**里的原仓库动态加载器（注释/文档还会提到它，那是差异说明）。"""
        tree = ast.parse(inspect.getsource(n))
        functions = {node.name for node in ast.walk(tree)
                     if isinstance(node, ast.FunctionDef)}
        self.assertNotIn('_load_gate', functions)
        imported = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(alias.name.split('.')[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module.split('.')[0])
        self.assertNotIn('importlib', imported)
        called = set()
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            called.add(node.func.attr if isinstance(node.func, ast.Attribute)
                       else getattr(node.func, 'id', ''))
        self.assertNotIn('exec_module', called)
        self.assertNotIn('spec_from_file_location', called)

    def test_decode_returns_rows_and_normalizer_accepts_them(self):
        rows = raw_rows()
        with mock.patch.object(n, '_host',
                               return_value=self._host(lambda path: copy.deepcopy(rows))):
            decoded = n._decode_log(self.path)  # 不传 repo_root：解码不再依赖它
        self.assertIsInstance(decoded, list)
        self.assertEqual(len(rows), len(decoded))
        with mock.patch.object(n, '_host',
                               return_value=self._host(lambda path: copy.deepcopy(rows))):
            loaded = n.load_events(self.path, ROOT)
            record = verify(loaded)
        self.assertEqual(11, record['result_seq'])
        self.assertEqual(SESSION, record['header_id'])

    def test_decode_error_maps_to_unavailable(self):
        def boom(path):
            raise ValueError('坏帧')
        with mock.patch.object(n, '_host', return_value=self._host(boom)):
            with self.assertRaises(n.NativeGoalError) as caught:
                n._decode_log(self.path)
        self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_non_list_rows_rejected(self):
        for value in ('a string', {'rows': []}, None):
            with self.subTest(value=type(value).__name__):
                with mock.patch.object(n, '_host',
                                       return_value=self._host(lambda path, v=value: v)):
                    with self.assertRaises(n.NativeGoalError) as caught:
                        n._load_events_once(self.path, ROOT)
                self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_normalizer_rejects_bad_shapes(self):
        rows = raw_rows()
        cases = {
            'two-headers': rows + [rows[0]],
            'no-header': rows[1:],
            'non-int-seq': rows[:2] + [{'type': 'turn/start', 'seq': '1'},
                                       {'type': 'turn/start', 'seq': 9,
                                        'time': 3, 'data': {'turn': 1}}],
            'no-events': [rows[0]],
            'not-object': [rows[0], 'oops'],
        }
        for case, payload in cases.items():
            with self.subTest(case=case):
                with mock.patch.object(n, '_host',
                                       return_value=self._host(
                                           lambda path, v=payload: list(v))):
                    with self.assertRaises(n.NativeGoalError) as caught:
                        n._load_events_once(self.path, ROOT)
                self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_load_retries_then_fails_closed(self):
        rows = raw_rows()
        with mock.patch.object(n, '_decode_log', side_effect=[
                n.NativeGoalError('native-goal-unavailable', 'partial'),
                list(rows)]):
            loaded = n.load_events(Path('ignored'), ROOT)
        self.assertTrue(any(e.get('type') == 'session' for e in loaded))
        with mock.patch.object(n, '_decode_log', side_effect=[
                n.NativeGoalError('native-goal-unavailable', 'partial')] * 3):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.load_events(Path('ignored'), ROOT)
        self.assertEqual('native-goal-unavailable', caught.exception.code)

    def test_conflicting_same_seq_copies_rejected(self):
        rows = raw_rows()
        duplicate = dict(rows[1])
        duplicate['data'] = {'turn': 999}
        with mock.patch.object(n, '_decode_log', return_value=list(rows) + [duplicate]):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.load_events(Path('ignored'), ROOT)
        self.assertEqual('native-goal-ambiguous-result', caught.exception.code)

    def test_identical_same_seq_copy_is_deduped(self):
        rows = raw_rows()
        with mock.patch.object(n, '_decode_log', return_value=list(rows) + [dict(rows[1])]):
            loaded = n.load_events(Path('ignored'), ROOT)
        self.assertEqual(11, verify(loaded)['result_seq'])


class ProductionEntryTests(unittest.TestCase):
    """生产入口：`verify_native_goal` / `recheck_native_goal`（只用临时可信根替身）。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='native_goal_entry_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.directory = self.trusted / 'sessions' / 'project' / ('session-' + SESSION)
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'
        self.log.write_bytes(b'fixture')
        self.rows = raw_rows(result_time=n._now_ms() - 1_000)

    def _patch(self, env_session=SESSION):
        host = DSHHost(self.trusted, decoder=lambda path: copy.deepcopy(self.rows))
        patches = [mock.patch.object(n, '_host', return_value=host),
                   mock.patch.dict(os.environ, {'DSH_SESSION_ID': env_session}
                                   if env_session is not None
                                   else {}, clear=False)]
        for patch in patches:
            patch.start()
            self.addCleanup(patch.stop)

    def test_env_session_id_required(self):
        self._patch(env_session=None)
        os.environ.pop('DSH_SESSION_ID', None)
        with self.assertRaises(n.NativeGoalError) as caught:
            n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
        self.assertEqual('session-context-missing', caught.exception.code)

    def test_env_session_id_must_match_target(self):
        self._patch(env_session=OTHER)
        with self.assertRaises(n.NativeGoalError) as caught:
            n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
        self.assertEqual('session-mismatch', caught.exception.code)

    def test_verify_issues_evidence_and_recheck_passes(self):
        """整链：真实 raw header() + events()[1:] → `_decode` → `load_events` → `_verify_events`。

        这条才是生产入口的贯通证明（`header_id` 必须是真 header 的 id）。注意它不同于原仓库
        `ResolveAndRetryTests.test_load_retries_then_fails_closed` 那条弱断言（只 assert 存在
        session 事件）；这里断言的是 `verify_native_goal()` 真的返回了 `NativeGoalEvidence`。
        """
        self._patch()
        evidence = n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
        self.assertIsInstance(evidence, n.NativeGoalEvidence)
        record = evidence.as_record()
        self.assertEqual('observed_armed_at_return', record['state'])
        self.assertEqual(str(self.log.resolve()), record['log_path'])
        self.assertEqual(SESSION, record['session'])
        self.assertEqual(SESSION, record['header_id'], 'raw header.id 必须一路贯通到 record')
        self.assertEqual('goal-1', record['goal_id'])
        self.assertIsNone(n.recheck_native_goal(evidence, repo_root=ROOT))

    def test_recheck_rejects_after_log_changes(self):
        self._patch()
        evidence = n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
        self.rows.append({'type': 'goal/change', 'seq': 60, 'time': 99, 'data': {
            'kind': 'goal/change', 'operation': 'pause',
            'goal': {'id': GOAL_ID, 'revision': 2, 'phase': 'paused'}}})
        with self.assertRaises(n.NativeGoalError) as caught:
            n.recheck_native_goal(evidence, repo_root=ROOT)
        self.assertEqual('native-goal-changed', caught.exception.code)

    def test_recheck_rejects_moved_log_path(self):
        self._patch()
        record = verify(events(result_time=n._now_ms() - 1_000), now_ms=None)
        record['log_path'] = str(self.base / 'elsewhere.jsonl.zstd')
        with self.assertRaises(n.NativeGoalError) as caught:
            n.recheck_native_goal(record, repo_root=ROOT)
        self.assertEqual('native-goal-changed', caught.exception.code)

    def test_verify_has_no_bypass_parameters(self):
        params = inspect.signature(n.verify_native_goal).parameters
        self.assertEqual(['topic', 'session', 'repo_root'], list(params))
        for name, param in params.items():
            with self.subTest(name=name):
                self.assertIs(inspect.Parameter.KEYWORD_ONLY, param.kind)
        self._patch()
        for extra, value in (('log_path', self.log), ('now_ms', 0), ('now', 0),
                             ('events', []), ('decoder', None), ('root', self.base),
                             ('goal', {}), ('evidence', {})):
            with self.subTest(extra=extra):
                with self.assertRaises(TypeError):
                    n.verify_native_goal(topic=TOPIC, session=SESSION,
                                         repo_root=ROOT, **{extra: value})

    def test_recheck_has_no_bypass_parameters(self):
        params = inspect.signature(n.recheck_native_goal).parameters
        self.assertEqual(['evidence', 'repo_root'], list(params))
        self.assertIs(inspect.Parameter.KEYWORD_ONLY, params['repo_root'].kind)
        for extra in ('log_path', 'now_ms', 'events', 'root', 'decoder'):
            with self.subTest(extra=extra):
                with self.assertRaises(TypeError):
                    n.recheck_native_goal({}, repo_root=ROOT, **{extra: None})

    def test_module_has_no_cli_or_network_surface(self):
        source = inspect.getsource(n)
        for banned in ('requests', 'urllib', 'http.client', 'socket', 'sqlite3',
                       'subprocess'):
            with self.subTest(banned=banned):
                self.assertNotIn(f'import {banned}', source)
        self.assertNotIn('argparse', source)


_COMPRESS_SCRIPT = r'''
const fs = require('node:fs');
const zlib = require('node:zlib');
const [source, target] = process.argv.slice(2);
// 每帧必须自己带回记录分隔符 `\n`：否则解压出来的 JSONL 会粘成 {...}{...}（Extra data）。
// ⛔ 不能指望输入行尾还留着分隔符——那正是 CRLF 平台上因残留 `\r` 而侥幸通过的原因。
const lines = fs.readFileSync(source, 'utf8').split('\n').filter(line => line.length > 0);
const frames = lines.map(line => zlib.zstdCompressSync(Buffer.from(line + '\n', 'utf8')));
fs.writeFileSync(target, Buffer.concat(frames));
'''


class RealNodeDecodeChainTests(unittest.TestCase):
    """真实解压链：临时 zstd 日志 → 真实 `DSHHost(node=…, decoder=None)` → verify / recheck。

    ⚠️ 这**仍然不是**真实宿主验收：日志是本测试自己压到**临时可信根**里的合成事件，
    会话 uuid 也是合成的；它只证明「原 normalizer + 真实 zstd 解码器 + 生产入口」这条链能走通。

    Node 缺失/不支持 Zstandard 时**显式 skip**（不静默当成通过）。子进程都不做 pipe 捕获：
    压缩用 stdout/stderr=DEVNULL/stderr 文件，解码走 `DSHHost._decode` 自己的 DEVNULL + stderr 文件。
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='native_goal_node_')
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        self.trusted = self.base / 'trusted'
        self.directory = (self.trusted / 'sessions' / 'project'
                          / ('session-' + SESSION))
        self.directory.mkdir(parents=True)
        self.log = self.directory / 'session.v4.jsonl.zstd'

    def _node(self):
        node = shutil.which('node')
        if not node:
            self.skipTest('本机没有 Node.js，跳过真实 zstd 解压链（合成 decoder 路径已另测）')
        probe = subprocess.run(
            [node, '-e',
             'process.exit(typeof require("node:zlib").zstdCompressSync === "function"'
             ' && typeof require("node:zlib").zstdDecompressSync === "function" ? 0 : 3)'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if probe.returncode != 0:
            self.skipTest(f'本机 Node.js 不支持 Zstandard（rc={probe.returncode}）')
        return node

    def _compress(self, node, rows):
        """把 rows 每行压成一个独立 zstd frame（多帧拼接，与真实日志形状一致）。

        源文件强制 LF（`newline='\\n'`）：Windows 默认 CRLF 会让行尾留 `\\r`，从而掩盖
        「帧里没带记录分隔符」这个缺陷 —— 本机就必须跑在无 CR 的条件下。
        """
        source = self.base / 'rows.jsonl'
        source.write_text(
            '\n'.join(json.dumps(row, ensure_ascii=False) for row in rows) + '\n',
            encoding='utf-8', newline='\n')
        self.assertNotIn(b'\r', source.read_bytes(),
                         'fixture 源行必须是纯 LF，否则测不到无 CR 的条件')
        script = self.base / 'compress.cjs'
        script.write_text(_COMPRESS_SCRIPT, encoding='utf-8')
        error = self.base / 'compress.err.txt'
        with error.open('wb') as stream:
            done = subprocess.run([node, str(script), str(source), str(self.log)],
                                  stdin=subprocess.DEVNULL,
                                  stdout=subprocess.DEVNULL, stderr=stream)
        if done.returncode != 0:
            detail = error.read_text(encoding='utf-8', errors='replace')[-800:]
            self.fail(f'临时 zstd fixture 生成失败（rc={done.returncode}）：{detail}')

    def test_real_zstd_log_through_production_entry(self):
        node = self._node()
        rows = raw_rows(result_time=n._now_ms() - 1_000)
        self._compress(node, rows)
        self.assertTrue(self.log.is_file())
        host = DSHHost(self.trusted, node=node)  # decoder=None ⇒ 真实 Node 解压
        self.assertIsNone(host._decoder)
        self.assertEqual('dsh-persistent-log', host.evidence_source)
        with mock.patch.object(n, '_host', return_value=host), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            evidence = n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
            record = evidence.as_record()
            self.assertEqual(SESSION, record['header_id'])
            self.assertEqual(str(self.log.resolve()), record['log_path'])
            self.assertEqual(
                hashlib.sha256(result_payload().encode('utf-8')).hexdigest(),
                record['result_sha256'])
            self.assertIsNone(n.recheck_native_goal(evidence, repo_root=ROOT))

    def test_truncated_zstd_log_fails_closed(self):
        """只写半帧 ⇒ `native-goal-unavailable`（不把坏日志读成旧证据）。"""
        node = self._node()
        rows = raw_rows(result_time=n._now_ms() - 1_000)
        self._compress(node, rows)
        raw = self.log.read_bytes()
        self.log.write_bytes(raw[:-8])
        host = DSHHost(self.trusted, node=node)
        with mock.patch.object(n, '_host', return_value=host), \
                mock.patch.dict(os.environ, {'DSH_SESSION_ID': SESSION}, clear=False):
            with self.assertRaises(n.NativeGoalError) as caught:
                n.verify_native_goal(topic=TOPIC, session=SESSION, repo_root=ROOT)
        self.assertEqual('native-goal-unavailable', caught.exception.code)


if __name__ == '__main__':
    unittest.main(verbosity=2)
