# GENERATED-BY: DSH agent
# LAST-EDIT: 2026-12-03
# PURPOSE: 只读检查领域配置的结构、来源、确认版本和启用边界。
# ORIGIN: profile 定制对话输出契约。
# CUMULATIVE-DELTA: 首版。不执行命令、不联网、不读取凭据值、不写文件。
"""Domain agreement checks. Completeness never grants execution permission."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

SOURCES = {'user_wording', 'ai_suggestion', 'verified_fact', 'unknown'}
STATUSES = {'draft', 'awaiting_review', 'confirmed', 'enabled', 'retired'}
HANDLING = {'exclude_from_denominator', 'count_as_failed', 'report_separately',
            'undecided', 'not_applicable'}
BLOCKS = ('domain', 'dataset', 'baseline', 'metrics', 'acceptance', 'resources',
          'confidentiality', 'adaptation', 'comparability', 'provenance')
# 确认摘要要排除的元字段：status / status_basis 记录确认与启用本身（含摘要），
# 把它们算进去会自指；readiness.checked_at 只是自检时间戳，不改变语义。
META_EXCLUDED_TOP = ('status', 'status_basis')
META_EXCLUDED_READINESS = ('checked_at',)
ALLOWED_CREDENTIAL_KEYS = {'purpose', 'reference', 'value_in_repo'}
SECRET_KEY_PATTERN = re.compile(
    r'(secret|token|password|passwd|api[_-]?key|apikey|access[_-]?key|private[_-]?key|credential)',
    re.IGNORECASE)
SECRET_REFERENCE_PREFIXES = ('env:', 'file:')
_SHA256 = re.compile(r'[0-9a-f]{64}')
EMPTY_TEXTS = {'待定', '未定', '未知', 'tbd', 'todo', 'fixme'}


def _semantics_digest(data):
    """确认摘要：JSON 去掉 status / status_basis / readiness.checked_at 后的规范化 sha256。"""
    clone = {key: value for key, value in data.items() if key not in META_EXCLUDED_TOP}
    readiness = clone.get('readiness')
    if isinstance(readiness, dict):
        clone['readiness'] = {key: value for key, value in readiness.items()
                              if key not in META_EXCLUDED_READINESS}
    payload = json.dumps(clone, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(payload.encode('utf-8')).hexdigest()


def _unknown_tokens(unknowns, blocking):
    """open_unknowns / blocking_unknowns 里可用来认领未知陈述的路径或块名。"""
    tokens = set()
    for item in unknowns if isinstance(unknowns, list) else []:
        if not isinstance(item, dict):
            continue
        for key in ('id', 'topic'):
            value = item.get(key)
            if isinstance(value, str) and value.strip():
                tokens.add(value.strip())
        affects = item.get('affects')
        if isinstance(affects, list):
            tokens.update(x.strip() for x in affects if isinstance(x, str) and x.strip())
    for item in blocking if isinstance(blocking, list) else []:
        if isinstance(item, str) and item.strip():
            tokens.add(item.strip())
    return {token.strip('.') for token in tokens if token.strip('.')}


def _covered(at, tokens):
    """未知陈述能否被某个未知项认领：路径前缀，或裸块名等于首段。"""
    path = at[5:] if at.startswith('root.') else ''
    path = path.replace('[', '.').replace(']', '').rstrip('.')
    head = path.split('.')[0]
    for token in tokens:
        if path == token or path.startswith(token + '.'):
            return True
        if '.' not in token and token == head:
            return True
    return False


def _filled(value):
    """complete=true 时「这一项有实质答案」：不能是空串、不能是 unknown 来源、不能只写待定。"""
    if isinstance(value, dict):
        text = value.get('text')
        if not isinstance(text, str) or not text.strip():
            return False
        return value.get('source') != 'unknown'
    if isinstance(value, str):
        return bool(value.strip()) and value.strip().lower() not in EMPTY_TEXTS
    return bool(value)


def _secret_like(value):
    return (isinstance(value, str) and len(value.strip()) >= 8
            and not value.strip().startswith(SECRET_REFERENCE_PREFIXES)
            and '<' not in value)


def check_profile(data, *, markdown_bytes=None):
    """Check supplied data. Caller explicitly supplies public PROFILE bytes only."""
    errors, warnings = [], []
    if not isinstance(data, dict):
        return _result(['领域配置必须是JSON对象'], [], False, False)
    def need(test, message):
        if not test:
            errors.append(message)
    need(type(data.get('schema_version')) is int and data['schema_version'] == 1,
         'schema_version必须为整数1')
    need(data.get('kind') == 'domain-profile', 'kind必须为domain-profile')
    need(isinstance(data.get('profile_id'), str) and bool(data.get('profile_id', '').strip()),
         'profile_id不能为空')
    need(isinstance(data.get('status'), str) and data.get('status') in STATUSES, 'status不在允许状态中')
    need('_template' not in data and '_usage' not in data, '请生成实例，不能直接检查模板')
    for key in BLOCKS:
        need(isinstance(data.get(key), dict), key + '必须为对象')
    for key in ('invalid_conditions', 'stop_conditions', 'open_unknowns', 'change_log'):
        need(isinstance(data.get(key), list), key + '必须为数组')
    readiness = data.get('readiness') if isinstance(data.get('readiness'), dict) else {}
    basis = data.get('status_basis') if isinstance(data.get('status_basis'), dict) else {}
    complete = readiness.get('complete') is True
    need(type(readiness.get('complete')) is bool, 'readiness.complete必须为布尔值')
    need(readiness.get('scope') == 'profile_contract_only', 'readiness.scope必须为profile_contract_only')
    blocking = readiness.get('blocking_unknowns')
    need(isinstance(blocking, list), 'blocking_unknowns必须为数组')
    if isinstance(blocking, list):
        need(all(isinstance(x, str) and bool(x.strip()) for x in blocking),
             'blocking_unknowns条目必须是非空字符串路径')
    if blocking:
        need(not complete, '有阻断未知时complete不能为true')
    unknowns = data.get('open_unknowns', [])
    if isinstance(unknowns, list):
        for item in unknowns:
            need(isinstance(item, dict), 'open_unknowns条目必须为对象')
            if isinstance(item, dict) and 'blocking' in item:
                need(type(item['blocking']) is bool, 'open_unknowns[].blocking必须为布尔值')
    if isinstance(unknowns, list) and any(isinstance(x, dict) and x.get('blocking') is True for x in unknowns):
        need(not complete, 'open_unknowns仍有阻断项，不能声明完整')
    if re.search(r'<[^<>\n]+>', json.dumps(data, ensure_ascii=False)):
        need(False, '实例仍有<...>占位符')

    unknown_tokens = _unknown_tokens(unknowns, blocking)

    def walk(value, at='root'):
        if isinstance(value, dict):
            if 'text' in value and 'source' in value:
                need(isinstance(value['text'], str) and bool(value['text'].strip()), at + ':陈述不能为空')
                need(isinstance(value['source'], str) and value['source'] in SOURCES, at + ':来源不合法')
                evidence = value.get('evidence')
                need(isinstance(evidence, list) and all(isinstance(x, str) and x.strip() for x in evidence),
                     at + ':evidence必须为字符串数组（可为空数组，但verified_fact不得为空）')
                if value['source'] == 'verified_fact':
                    need(bool(evidence), at + ':verified_fact缺证据出处')
                if value['source'] == 'unknown':
                    need(bool(unknown_tokens), at + ':未知必须列入open_unknowns或blocking_unknowns')
                    if complete:
                        need(_covered(at, unknown_tokens),
                             at + ':complete=true时这条未知必须能被某个未知项认领（affects/blocking_unknowns 写路径或块名）')
            for key, item in value.items():
                if SECRET_KEY_PATTERN.search(key) and _secret_like(item):
                    need(False, at + '.' + key + ':疑似秘密值，凭据只能写env:NAME或file:引用')
                walk(item, at + '.' + key)
        elif isinstance(value, list):
            for index, item in enumerate(value):
                walk(item, at + '[' + str(index) + ']')
    walk(data)

    if complete:
        for block, fields in {'domain': ('question', 'objective', 'task_type', 'success_definition'),
                              'dataset': ('identity', 'source', 'version', 'splits'),
                              'baseline': ('label', 'kind', 'selection_rationale', 'fingerprint'),
                              'acceptance': ('deliverables', 'verification_steps', 'owner')}.items():
            item = data.get(block, {})
            if isinstance(item, dict):
                for field in fields:
                    need(_filled(item.get(field)),
                         block + '.' + field + '缺失、为空或标成unknown（complete=true时必须给出实质答案）')
    metrics = data.get('metrics', {})
    primary = metrics.get('primary', {}) if isinstance(metrics, dict) else {}
    if not isinstance(primary, dict):
        primary = {}
        need(False, 'metrics.primary必须为对象')
    denominator = primary.get('denominator', {})
    if not isinstance(denominator, dict):
        denominator = {}
        need(False, '指标分母必须为对象')
    if complete:
        for field in ('name', 'direction', 'measurement_source', 'aggregation'):
            need(_filled(primary.get(field)), 'metrics.primary.' + field + '不能为空或标成unknown')
        need(_filled(denominator.get('definition')), '必须说明指标分母（不能留unknown）')
        need(_filled(denominator.get('rationale')), '必须说明本领域的分母依据（不能留unknown）')
    need(denominator.get('is_domain_choice') is True, '分母必须声明is_domain_choice=true')
    for field in ('infra_error_handling', 'timed_out_handling'):
        value = denominator.get(field)
        if value is not None:
            need(isinstance(value, str) and value in HANDLING, field + '取值不合法')
            if complete:
                need(value != 'undecided', field + '尚未确定，不能声明完整')
    baseline = data.get('baseline', {})
    if isinstance(baseline, dict):
        rationale = baseline.get('selection_rationale', {})
        rationale_text = rationale.get('text', '') if isinstance(rationale, dict) else rationale
        if rationale_text in ('当前最高分', '最高分', 'current highest score'):
            need(False, '基线选择必须解释可比性，不能只写当前最高分')
    resources = data.get('resources', {})
    if isinstance(resources, dict):
        credentials = resources.get('credentials', [])
        need(isinstance(credentials, list), 'credentials必须为数组')
        if isinstance(credentials, list):
            for item in credentials:
                if not isinstance(item, dict):
                    need(False, 'credentials条目必须为对象')
                    continue
                need(item.get('value_in_repo') is False, '凭据值不得进入仓库')
                need(bool(re.fullmatch(r'(env:[A-Za-z_][A-Za-z0-9_]*|file:.+)', str(item.get('reference', '')))),
                     '凭据只能写env:NAME或file:引用')
                # 白名单而不是黑名单键名：任何多余键都可能是藏秘密值的地方。
                extra = sorted(set(item) - ALLOWED_CREDENTIAL_KEYS)
                need(not extra, '凭据条目只允许purpose/reference/value_in_repo，多余键=' + ','.join(map(str, extra)))
                for key, value in item.items():
                    if key == 'value_in_repo':
                        continue
                    need(isinstance(value, str) and bool(value.strip()),
                         '凭据条目' + str(key) + '必须是非空字符串引用，不能是对象或疑似秘密值')
        budget = resources.get('budget', {})
        if isinstance(budget, dict) and budget.get('max_total') is None:
            warnings.append('总额度未知。本检查不授权费用或外部操作。')
        if complete:
            need(_filled(resources.get('compute_scope')), 'resources.compute_scope不能为空（complete=true时）')
            need(isinstance(budget, dict) and (_filled(budget.get('currency')) or budget.get('max_total') is not None),
                 'resources.budget必须是写明币种或额度上限的对象，不能是空壳')
            need(any(isinstance(resources.get(key), list) and bool(resources.get(key))
                     for key in ('allowed_targets', 'forbidden_targets')),
                 'resources的允许/禁止目标至少写一项，不能是空壳')
    if complete:
        confidentiality = data.get('confidentiality', {})
        if isinstance(confidentiality, dict):
            need(any(isinstance(confidentiality.get(key), list) and bool(confidentiality.get(key))
                     for key in ('sensitive_items', 'allowed_locations', 'prohibited')),
                 'confidentiality至少要写敏感项/允许位置/禁止行为之一，不能是空壳')
        else:
            need(False, 'confidentiality必须为对象')
        need(bool(data.get('invalid_conditions')), 'complete=true时必须写无效条件，不能是空壳')
        need(bool(data.get('stop_conditions')), 'complete=true时必须写停止条件，不能是空壳')
    adaptation = data.get('adaptation', {})
    if isinstance(adaptation, dict):
        for key in ('supported_now', 'requires_new_adapter', 'not_supported'):
            need(isinstance(adaptation.get(key), list), 'adaptation.' + key + '必须为数组')
        need(adaptation.get('profile_is_not') == ['experiment_plan', 'action_launcher', 'scoring_result'],
             'profile_is_not必须保留三项边界')
    comparability = data.get('comparability', {})
    if isinstance(comparability, dict):
        need(comparability.get('recheck_scope') == 'scope_limited', '比较条件变化必须局部重检')
    changes = data.get('change_log', [])
    need(isinstance(changes, list) and bool(changes), 'change_log不能为空')
    if isinstance(changes, list):
        for item in changes:
            need(isinstance(item, dict), 'change_log条目必须为对象')
            if not isinstance(item, dict):
                continue
            affects = item.get('affects', [])
            need(isinstance(affects, list) and all(isinstance(x, str) for x in affects),
                 'change_log[].affects必须为字符串数组')
            if isinstance(affects, list) and all(isinstance(x, str) for x in affects):
                if set(affects) & {'dataset', 'baseline', 'metrics'}:
                    need(bool(item.get('recheck')), '数据、基线或指标变化必须说明局部重检范围')

    confirmed = data.get('status') in {'confirmed', 'enabled'}
    markdown_matches = False
    data_matches = False
    if confirmed:
        need(complete, '确认或启用状态必须具有完整领域约定')
        digest = basis.get('confirmed_version_sha256')
        need(isinstance(digest, str) and bool(_SHA256.fullmatch(digest)), '确认版本必须有PROFILE.md的SHA256')
        data_digest = basis.get('confirmed_data_sha256')
        need(isinstance(data_digest, str) and bool(_SHA256.fullmatch(data_digest)),
             '确认版本必须有JSON语义摘要confirmed_data_sha256（只绑md哈希会让改过的JSON继续算确认版）')
        need(bool(basis.get('confirmed_by')) and bool(basis.get('confirmed_at')), '缺确认者或确认时间')
        need(markdown_bytes is not None, '确认状态需要同目录PROFILE.md或显式--markdown')
        if markdown_bytes is not None:
            need(isinstance(markdown_bytes, (bytes, bytearray)), 'markdown_bytes必须是bytes')
            if isinstance(markdown_bytes, (bytes, bytearray)) and isinstance(digest, str):
                markdown_matches = hashlib.sha256(markdown_bytes).hexdigest() == digest
                need(markdown_matches, '确认版本已漂移，需重新确认')
        if isinstance(data_digest, str) and _SHA256.fullmatch(data_digest):
            data_matches = _semantics_digest(data) == data_digest
            need(data_matches,
                 '确认后JSON语义已漂移（status/status_basis/readiness.checked_at 之外的字段被改过），需重新确认')
    if data.get('status') == 'enabled':
        need(basis.get('enabled') is True and bool(basis.get('enabled_by')) and bool(basis.get('enabled_at')),
             '启用状态缺显式启用记录')
    elif 'enabled' in basis:
        need(type(basis.get('enabled')) is bool, 'status_basis.enabled必须为布尔值')
        need(basis.get('enabled') is not True, '非enabled状态不能声明enabled=true')
    warnings.append('来源、确认人与时间是本地声明，未认证真人身份。检查不证明科学正确或评测可用。')
    return _result(errors, warnings, complete,
                   data.get('status') == 'enabled' and markdown_matches and data_matches and not errors)


def _result(errors, warnings, complete, enabled):
    return {'ok': not errors, 'contract_complete': complete and not errors,
            'enabled_for_context': enabled, 'errors': errors, 'warnings': warnings,
            'execution_permission': False, 'scientific_verdict': None,
            'confirmation_provenance': 'declared_not_authenticated', 'external_actions': False}


def main(argv=None):
    parser = argparse.ArgumentParser(description='只读检查领域约定，不判断科研正确，不证明可执行或已获授权。')
    sub = parser.add_subparsers(dest='action', required=True)
    check = sub.add_parser('check', help='核结构、来源声明和确认版本，不写文件')
    check.add_argument('path')
    check.add_argument('--markdown', help='确认的PROFILE.md。默认读取JSON同目录文件')
    args = parser.parse_args(argv)
    try:
        path = Path(args.path)
        data = json.loads(path.read_text(encoding='utf-8-sig'))
        markdown = Path(args.markdown) if args.markdown else path.parent / 'PROFILE.md'
        raw = markdown.read_bytes() if markdown.is_file() else None
        result = check_profile(data, markdown_bytes=raw)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result['ok'] else 2
    except (ValueError, OSError, TypeError) as exc:
        print(json.dumps({'ok': False, 'error': str(exc), 'execution_permission': False}, ensure_ascii=False))
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
