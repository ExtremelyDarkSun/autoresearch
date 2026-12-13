# GENERATED-BY: DSH agent, 2026-12-11
# LAST-EDIT: 2026-12-11
# PURPOSE: 纯叙述重新冻结不使准备过期，原身份及所有实质变化仍可核。
# ORIGIN: FlowCase真实工作流；r149-refreeze-repro。
# CUMULATIVE-DELTA: 正向多版本与事务、负向授权/样本/未知字段/还原/篡改。
import json
from test_workflow import FlowCase, SESSION

class RefreezeNarrationTests(FlowCase):
    def refreeze(self, path, change):
        plan=json.loads((self.ws/path).read_text(encoding='utf-8'))
        change(plan)
        self.flow.gov.freeze_plan(plan,actor='main')
        (self.ws/path).write_text(json.dumps(plan,ensure_ascii=False),encoding='utf-8')
        return plan

    def test_multiple_narration_versions_keep_preparation_and_transaction_check(self):
        built=self.ready();before=self.check(built['plan'])['preparation']
        for text in ['补背景','更清楚的背景']:
            plan=self.refreeze(built['plan'],lambda p:p.update(notes=text))
        gate=self.check(built['plan'])
        self.assertTrue(gate['ok'],gate['problems'])
        self.assertEqual(gate['preparation']['prepared_id'],before['prepared_id'])
        self.assertEqual(gate['preparation']['plan_sha256'],before['plan_sha256'])
        with self.store.transaction() as conn:
            result=self.flow._readonly_launch_recheck(conn,gate['preparation'],plan,
                plan_id='P1',owner_session=SESSION,intent_none=True)
        self.assertTrue(result['ok'],result)
        self.assertEqual(self.run_row_count(),0)
        self.assertEqual(self.marker_lines(),[])

    def test_substantive_refreezes_still_reject(self):
        changes=[lambda p:p['authorization'].update(scope='large'),
                 lambda p:p['case_sets']['target'].append('new'),
                 lambda p:p['execution_argv'].append('new'),
                 lambda p:p.update(unknown_permission=True)]
        for i,change in enumerate(changes):
            with self.subTest(change=i):
                built=self.ready('P'+str(i+1))
                self.refreeze(built['plan'],change)
                gate=self.check(built['plan'])
                self.assertFalse(gate['ok'],gate)
        self.assertEqual(self.run_row_count(),0)

    def test_substantive_intermediate_version_cannot_be_hidden_by_restore(self):
        built=self.ready();original=json.loads((self.ws/built['plan']).read_text(encoding='utf-8'))
        self.refreeze(built['plan'],lambda p:p['authorization'].update(scope='large'))
        self.flow.gov.freeze_plan(original,actor='main')
        (self.ws/built['plan']).write_text(json.dumps(original),encoding='utf-8')
        gate=self.check(built['plan'])
        self.assertFalse(gate['ok'])
        self.assertTrue(any('原始冻结身份' in p for p in gate['problems']),gate['problems'])

    def test_original_frozen_bytes_tamper_rejects_even_when_latest_matches(self):
        built=self.ready()
        self.refreeze(built['plan'],lambda p:p.update(notes='新说明'))
        import sqlite3
        with self.assertRaises(sqlite3.IntegrityError):
            with self.store.transaction() as conn:
                row=conn.execute("SELECT plan_json FROM gov_plans WHERE plan_id='P1' AND version=1").fetchone()
                changed=json.loads(row['plan_json']);changed['notes']='篡改历史'
                conn.execute("UPDATE gov_plans SET plan_json=? WHERE plan_id='P1' AND version=1",[json.dumps(changed)])
        gate=self.check(built['plan'])
        self.assertTrue(gate['ok'],gate['problems'])
        forged=dict(gate['preparation']);forged['plan_sha256']='0'*64
        with self.store.transaction() as conn:
            self.assertFalse(self.flow._prepared_plan_matches(conn,forged))
            rows=self.flow._all(conn,'gov_plans',
                "SELECT version,plan_json FROM gov_plans WHERE plan_id='P1' ORDER BY version")
            from unittest.mock import patch
            incomplete=[rows[0],dict(rows[-1],version=3)]
            with patch.object(self.flow,'_all',return_value=incomplete):
                self.assertFalse(self.flow._prepared_plan_matches(conn,gate['preparation']))
