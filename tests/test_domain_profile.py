# GENERATED-BY: DSH agent
# LAST-EDIT: 2026-12-03
# PURPOSE: 领域配置结构、版本漂移（md 与 JSON 双摘要）、未知伪装完整和非授权边界的离线正负测试。
# ORIGIN: domain_profile.py 契约。
# CUMULATIVE-DELTA: 补 JSON 语义漂移、未知认领、凭据白名单与错误类型回归。全部使用合成输入。
import copy
import hashlib
import unittest
from kernel.autoresearch.domain_profile import _semantics_digest, check_profile


def claim(text, source='ai_suggestion', evidence=None):
    return {'text': text, 'source': source, 'evidence': evidence or []}


def fixture():
    return {
        'schema_version': 1, 'kind': 'domain-profile', 'profile_id': 'synthetic',
        'title': '合成领域配置', 'status': 'draft', 'status_basis': {'enabled': False},
        'readiness': {'complete': True, 'scope': 'profile_contract_only', 'blocking_unknowns': [],
                      'checked_at': '2026-01-01'},
        'domain': {key: claim('合成说明') for key in ('question', 'objective', 'task_type', 'success_definition')},
        'dataset': {key: claim('合成数据身份') for key in ('identity', 'source', 'version', 'splits')},
        'baseline': {'label': claim('固定划分上的简单对照'), 'kind': 'naive_control',
                     'selection_rationale': claim('固定划分上的简单对照'),
                     'fingerprint': claim('固定划分上的简单对照')},
        'metrics': {'primary': {'name': claim('error'), 'direction': 'lower_is_better',
                                'measurement_source': claim('预测文件'), 'aggregation': claim('mean'),
                                'denominator': {'definition': claim('有效样本'), 'rationale': claim('按领域规则定义'),
                                                'is_domain_choice': True, 'infra_error_handling': 'not_applicable',
                                                'timed_out_handling': 'not_applicable'}}},
        'invalid_conditions': [{'id': 'IV1', 'condition': '泄漏', 'detection': '核哈希',
                                'consequence': 'not_scored', 'source': 'user_wording', 'evidence': []}],
        'acceptance': {'deliverables': [{'item': '预测'}], 'verification_steps': ['复算'], 'owner': claim('研究者')},
        'resources': {'compute_scope': claim('本地 CPU'), 'allowed_targets': [claim('本工作区')],
                      'budget': {'currency': 'cny', 'max_total': None},
                      'credentials': [], 'existing_authorization': claim('none')},
        'stop_conditions': [{'id': 'ST1', 'condition': '超时', 'action': 'finish_round',
                             'notify': '用户', 'source': 'user_wording', 'evidence': []}],
        'confidentiality': {'sensitive_items': [claim('合成数据')]},
        'adaptation': {'supported_now': [], 'requires_new_adapter': [], 'not_supported': [],
                       'profile_is_not': ['experiment_plan', 'action_launcher', 'scoring_result']},
        'comparability': {'recheck_scope': 'scope_limited'}, 'provenance': {}, 'open_unknowns': [],
        'change_log': [{'version': 1, 'affects': ['none'], 'recheck': []}],
    }


def confirm(data, raw=b'synthetic profile\n'):
    data['status'] = 'enabled'
    data['status_basis'] = {'enabled': True, 'confirmed_by': 'synthetic-user',
                            'confirmed_at': 'synthetic-time', 'enabled_by': 'synthetic-user',
                            'enabled_at': 'synthetic-time',
                            'confirmed_version_sha256': hashlib.sha256(raw).hexdigest(),
                            'confirmed_data_sha256': _semantics_digest(data)}
    return data


class DomainProfileTests(unittest.TestCase):
    def test_complete_draft_does_not_enable_or_authorize(self):
        result = check_profile(fixture())
        self.assertTrue(result['ok'], result['errors'])
        self.assertTrue(result['contract_complete'])
        self.assertFalse(result['enabled_for_context'])
        self.assertFalse(result['execution_permission'])

    def test_blocking_unknown_is_valid_draft_not_complete(self):
        data = fixture()
        data['readiness'].update(complete=False, blocking_unknowns=['dataset.version'])
        self.assertTrue(check_profile(data)['ok'])
        self.assertFalse(check_profile(data)['contract_complete'])

    def test_blocking_cannot_be_complete(self):
        data = fixture()
        data['readiness']['blocking_unknowns'] = ['metric']
        self.assertFalse(check_profile(data)['ok'])

    def test_placeholder_rejected(self):
        data = fixture()
        data['title'] = '<用户填写>'
        self.assertFalse(check_profile(data)['ok'])

    def test_verified_fact_requires_evidence(self):
        data = fixture()
        data['dataset']['identity']['source'] = 'verified_fact'
        self.assertFalse(check_profile(data)['ok'])

    def test_enabled_requires_matching_markdown(self):
        data = confirm(fixture())
        raw = b'synthetic profile\n'
        result = check_profile(data, markdown_bytes=raw)
        self.assertTrue(result['ok'], result['errors'])
        self.assertTrue(result['enabled_for_context'])
        self.assertEqual(result['confirmation_provenance'], 'declared_not_authenticated')
        self.assertFalse(check_profile(data, markdown_bytes=raw + b'changed')['ok'])
        self.assertFalse(check_profile(data)['ok'])

    def test_json_semantic_drift_breaks_confirmation_even_if_markdown_matches(self):
        data = confirm(fixture())
        raw = b'synthetic profile\n'
        self.assertTrue(check_profile(data, markdown_bytes=raw)['ok'])
        drifted = copy.deepcopy(data)
        drifted['metrics']['primary']['denominator']['definition']['text'] = '改成另一个分母'
        result = check_profile(drifted, markdown_bytes=raw)
        self.assertFalse(result['ok'])
        self.assertFalse(result['enabled_for_context'])
        self.assertTrue(any('JSON语义已漂移' in error for error in result['errors']))
        # 只改元字段（status_basis / readiness.checked_at）不算语义漂移，但仍需 md 一致
        meta = copy.deepcopy(data)
        meta['status_basis']['confirmed_by'] = '另一个声明人'
        meta['readiness']['checked_at'] = '2026-02-02'
        self.assertTrue(check_profile(meta, markdown_bytes=raw)['ok'])

    def test_confirmation_requires_data_digest(self):
        data = confirm(fixture())
        del data['status_basis']['confirmed_data_sha256']
        self.assertFalse(check_profile(data, markdown_bytes=b'synthetic profile\n')['ok'])

    def test_unknown_in_required_field_cannot_be_complete(self):
        data = fixture()
        data['domain']['success_definition'] = claim('待定', source='unknown')
        data['open_unknowns'] = [{'id': 'U1', 'topic': '成功定义', 'affects': ['domain'], 'blocking': False}]
        result = check_profile(data)
        self.assertFalse(result['ok'])
        self.assertFalse(result['contract_complete'])

    def test_unknown_claim_needs_unrelated_bookkeeping_does_not_pass_complete(self):
        data = fixture()
        data['metrics']['primary']['tie_break'] = claim('未知', source='unknown')
        data['open_unknowns'] = [{'id': 'U1', 'topic': '实验机额度', 'affects': ['resources'],
                                  'blocking': False}]
        self.assertFalse(check_profile(data)['ok'])

    def test_unknown_claim_covered_by_unknown_entry_is_ok(self):
        data = fixture()
        data['metrics']['primary']['tie_break'] = claim('未知', source='unknown')
        data['open_unknowns'] = [{'id': 'U1', 'topic': '主指标并列时怎么处理', 'affects': ['metrics'],
                                  'blocking': False}]
        result = check_profile(data)
        self.assertTrue(result['ok'], result['errors'])
        self.assertTrue(result['contract_complete'])

    def test_unknown_without_bookkeeping_rejected_even_in_draft(self):
        data = fixture()
        data['readiness']['complete'] = False
        data['metrics']['primary']['tie_break'] = claim('未知', source='unknown')
        self.assertFalse(check_profile(data)['ok'])

    def test_secret_value_rejected(self):
        data = fixture()
        data['resources']['credentials'] = [{'reference': 'env:EXAMPLE_TOKEN', 'value_in_repo': False,
                                             'token': 'synthetic'}]
        self.assertFalse(check_profile(data)['ok'])

    def test_credential_extra_key_or_nested_object_rejected(self):
        for extra in ({'Token': 'synthetic-value-123'}, {'api_key': 'sk-synthetic-0123456789'},
                      {'note': {'secret': 'synthetic-value-123'}}):
            data = fixture()
            entry = {'purpose': '拉取题单包', 'reference': 'env:EXAMPLE_TOKEN', 'value_in_repo': False}
            entry.update(extra)
            data['resources']['credentials'] = [entry]
            self.assertFalse(check_profile(data)['ok'], extra)

    def test_secret_shaped_key_outside_credentials_rejected(self):
        data = fixture()
        data['resources']['api_token'] = 'sk-synthetic-0123456789abcdef'
        self.assertFalse(check_profile(data)['ok'])

    def test_unresolved_denominator_rejected(self):
        data = fixture()
        data['metrics']['primary']['denominator']['timed_out_handling'] = 'undecided'
        self.assertFalse(check_profile(data)['ok'])

    def test_dataset_change_requires_local_recheck(self):
        data = fixture()
        data['change_log'] = [{'version': 2, 'affects': ['dataset'], 'recheck': []}]
        self.assertFalse(check_profile(data)['ok'])
        data['change_log'][0]['recheck'] = ['比较数据身份与既有基线']
        self.assertTrue(check_profile(data)['ok'])

    def test_change_log_affects_wrong_type_returns_error_not_crash(self):
        for affects in ('dataset', 5, [{'dataset': True}], {'dataset': True}):
            data = fixture()
            data['change_log'] = [{'version': 2, 'affects': affects, 'recheck': []}]
            result = check_profile(data)
            self.assertFalse(result['ok'], repr(affects))

    def test_complete_rejects_settings_shell_blocks(self):
        cases = []
        data = fixture()
        data['resources']['allowed_targets'] = []
        cases.append(data)
        data = fixture()
        data['confidentiality'] = {}
        cases.append(data)
        data = fixture()
        data['invalid_conditions'] = []
        cases.append(data)
        data = fixture()
        data['stop_conditions'] = []
        cases.append(data)
        data = fixture()
        del data['resources']['compute_scope']
        cases.append(data)
        for item in cases:
            self.assertFalse(check_profile(item)['ok'])
        # complete=false 时允许这些块是空的（草稿形态）
        blocked = fixture()
        blocked['readiness'].update(complete=False, blocking_unknowns=['confidentiality.retention'])
        blocked['confidentiality'] = {}
        blocked['resources'] = {'credentials': [], 'budget': {'max_total': None}}
        blocked['invalid_conditions'] = []
        blocked['stop_conditions'] = []
        self.assertTrue(check_profile(blocked)['ok'], check_profile(blocked)['errors'])

    def test_bad_types_return_errors(self):
        self.assertFalse(check_profile([])['ok'])
        self.assertFalse(check_profile('text')['ok'])
        for key in ('metrics', 'resources', 'baseline', 'readiness', 'confidentiality', 'adaptation'):
            data = fixture()
            data[key] = []
            self.assertFalse(check_profile(data)['ok'], key)
        data = fixture()
        data['readiness']['blocking_unknowns'] = {'dataset.version': True}
        self.assertFalse(check_profile(data)['ok'])
        data = fixture()
        data['open_unknowns'] = ['数据集版本']
        self.assertFalse(check_profile(data)['ok'])


if __name__ == '__main__':
    unittest.main()
