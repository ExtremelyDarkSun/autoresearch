# GENERATED-BY: DSH agent, 2026-12-11
# LAST-EDIT: 2026-12-11
# PURPOSE: 附加来源可选角色的正反测试；旧来源默认绑定，执行/证据用途优先。
# ORIGIN: test_workflow.FlowCase，权威§15.8.5。
# CUMULATIVE-DELTA: 只用离线临时库和gate，不launch。
import json
from test_workflow import FlowCase, TOPIC, SESSION, WorkflowError

class SourceRoleTests(FlowCase):
    def setup_source(self, refs, *, input_files=None, source_file=False):
        self.background = self.ws / 'evidence' / 'background.md'
        self.background.write_text('历史背景\n', encoding='utf-8')
        payload = self.plan(input_files=input_files)
        path = self.write_plan('P1', payload)
        kwargs = {'sources': refs}
        if source_file:
            (self.ws/'sources.json').write_text(json.dumps(refs), encoding='utf-8')
            kwargs = {'source_file': 'sources.json'}
        prep = self.flow.prepare(topic=TOPIC, plan=path, owner_session=SESSION, **kwargs)
        self.audit()
        self.assertTrue(self.check(path)['ok'])
        return path, prep

    def narrative(self):
        return {'path':'evidence/background.md', 'locator':'L1', 'role':'narrative'}

    def test_explicit_narrative_via_source_file_can_change_without_new_preparation(self):
        path, prep = self.setup_source([self.narrative()], source_file=True)
        self.background.write_text('背景已修订\n', encoding='utf-8')
        gate = self.check(path)
        self.assertTrue(gate['ok'], gate['problems'])
        self.assertEqual(gate['preparation']['prepared_id'], prep['prepared_id'])
        with self.store.transaction() as conn:
            result = self.flow._readonly_launch_recheck(conn, gate['preparation'],
                json.loads((self.ws/path).read_text(encoding='utf-8')), plan_id='P1',
                owner_session=SESSION, intent_none=True)
        self.assertTrue(result['ok'], result)
        self.assertEqual(self.run_row_count(), 0)

    def test_legacy_source_still_binds_bytes(self):
        path, _ = self.setup_source(['evidence/background.md'])
        self.background.write_text('证据变化\n', encoding='utf-8')
        self.assertFalse(self.check(path)['ok'])

    def test_execution_input_overrides_narrative_role(self):
        path, _ = self.setup_source([self.narrative()], input_files=[
            'evidence/readings.md','evidence/background.md'])
        self.background.write_text('输入变化\n', encoding='utf-8')
        self.assertFalse(self.check(path)['ok'])

    def test_evidence_duplicate_wins_in_either_order(self):
        refs=[self.narrative(), {'path':'evidence/background.md','locator':'L1','role':'evidence'}]
        for order in [refs, list(reversed(refs))]:
            with self.subTest(order=order):
                path, _ = self.setup_source(order)
                self.background.write_text('不能借重复项撤销证据绑定\n',encoding='utf-8')
                self.assertFalse(self.check(path)['ok'])

    def test_unknown_role_rejected(self):
        ref=self.narrative();ref['role']='anything'
        with self.assertRaises(WorkflowError):self.setup_source([ref])

    def test_implementation_use_overrides_narrative_role(self):
        path, _ = self.setup_source([{'path':'submission/entry.py', 'locator':'L1-L2', 'role':'narrative'}])
        self.entry.write_text('def parse_args(argv):\n    return []\n', encoding='utf-8')
        self.assertFalse(self.check(path)['ok'])

    def test_review_evidence_overrides_narrative_role(self):
        from unittest.mock import patch
        import hashlib
        def review_sources(conn, topic):
            return {'evidence/background.md': hashlib.sha256(
                (self.ws/'evidence/background.md').read_bytes()).hexdigest()}
        with patch.object(self.flow, '_review_sources', side_effect=review_sources):
            path, _ = self.setup_source([self.narrative()])
        self.background.write_text('复盘证据不能豁免\n',encoding='utf-8')
        self.assertFalse(self.check(path)['ok'])

    def test_missing_narrative_file_still_rejected(self):
        path, _ = self.setup_source([self.narrative()])
        # 不删除：重命名到已核对的临时夹具同目录，模拟原来源不存在。
        destination = self.background.with_name('background.moved.md')
        self.assertEqual(self.background.resolve().parent, (self.ws/'evidence').resolve())
        self.assertEqual(destination.resolve().parent, (self.ws/'evidence').resolve())
        self.assertFalse(destination.exists())
        self.background.rename(destination)
        self.assertFalse(self.check(path)['ok'])
