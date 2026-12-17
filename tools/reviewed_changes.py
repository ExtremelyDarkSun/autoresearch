# GENERATED-BY: independent framework maintenance
# LAST-EDIT: 2026-12-17 回退前只读核对。此前：2026-12-17
# PURPOSE: Independent single-file transactions with externally verified evidence.
# ORIGIN: upgrade_workspace atomic writes and scoped rollback.
# CUMULATIVE-DELTA: 允许只读回退预检。此前：No implicit authorizer, CLI apply switch or evidence supplied by the workspace.
"""The deployment adapter must authenticate decisions, replay and scope outside the workspace.

The verifier is trusted executable code, never a workspace JSON claim. A review does not
confer write permission. No production adapter is installed by this module.
"""
import json
from pathlib import Path
import re
import uuid

from tools.upgrade_workspace import (BACKUP_ROOT, _atomic_write, _is_digest, _json_bytes,
                                     _load_manifest, digest, inside)

MANIFEST = '.autoresearch/layout-manifest.json'
STATUS = 'AutoDL实验/实验记录/EXPERIMENT_STATUS.md'
REGISTER = 'register-reviewed-rules'
REPAIR = 'remove-verified-duplicate-tail'
RULES = {'AGENTS.md': 'project/AGENTS.md'}
for _path in ('contracts/context_budget.md', 'contracts/framework_expectations.md',
              'instructions/main_session.md', 'instructions/behavior_alignment.md'):
    RULES['AutoDL实验/框架/'+_path] = 'kernel/'+_path


def _require(condition, reason):
    if not condition:
        raise ValueError(reason)


def _prepare(root, operation, verify):
    _require(operation in (REGISTER, REPAIR) and callable(verify), '缺少独立证据核验器或事务类型无效')
    evidence = verify(root, operation)
    _require(isinstance(evidence, dict) and evidence.get('workspace') == str(root)
             and evidence.get('operation') == operation and _is_digest(evidence.get('proof_sha256')),
             '缺少配对证据或范围不符')
    watched = {}

    def read(rel):
        data = inside(root, rel).read_bytes()
        watched[rel] = digest(data)
        return data

    raw = read(MANIFEST)
    manifest, entries = _load_manifest(raw, root)
    _require(evidence.get('manifest_sha256') == digest(raw), '清单不属于已审版本')
    if operation == REGISTER:
        target, before = MANIFEST, raw
        decisions = evidence.get('decisions')
        _require(decisions == {'R001':'adopt', 'R002':'adopt'}, '真人决定不完整或含额外行为')
        rules = evidence.get('rules')
        _require(isinstance(rules, dict) and set(rules) == set(RULES), '已审文件集合不符')
        for rel, source in RULES.items():
            record, proof = entries[rel], rules[rel]
            ids = ['R001','R002'] if rel.endswith('/behavior_alignment.md') else ['R001']
            _require(record['source'] == source and proof['decisions'] == ids
                     and _is_digest(record.get('source_sha256')) and _is_digest(record.get('sha256'))
                     and digest(proof['before']) == record['sha256'] == proof['upgrade_sha256']
                     and len(proof['before']) == record['bytes'], '来源、裁定或改前件不一致：'+rel)
            updated = read(rel)
            _require(updated == proof['replayed'] and digest(updated) == proof['reviewed_sha256']
                     and updated != proof['before'], '当前字节不等于已审重放结果：'+rel)
            record.update(bytes=len(updated), sha256=digest(updated), rewritten=digest(updated)!=record['source_sha256'],
                          reviewed_version={'previous_sha256':digest(proof['before']), 'decisions':ids,
                                            'proof_sha256':evidence['proof_sha256']})
        # Do not re-label an earlier upgrade as the current rollback candidate.
        if 'last_upgrade' in manifest:
            history = manifest.setdefault('upgrade_origin', [])
            _require(isinstance(history, list), '升级来源格式非法')
            history.append(dict(transaction_record=manifest.pop('last_upgrade'),
                                before_registration_sha256=digest(raw),
                                entry_sha256=entries['AGENTS.md']['reviewed_version']['previous_sha256']))
        after = _json_bytes(manifest)
    else:
        target, before = STATUS, read(STATUS)
        _require(entries[STATUS]['source']=='project/'+STATUS, '台账来源不匹配')
        row, tail = evidence['complete_row'], evidence['duplicate_tail']
        _require(isinstance(tail,bytes) and tail and len(tail.splitlines()) == 2
                 and not any(line.lstrip().startswith(b'|') for line in tail.splitlines())
                 and before.endswith(tail) and digest(before)==evidence['original_sha256']
                 and digest(tail)==evidence['tail_sha256'], '不是已核实的精确末尾残片')
        after = before[:-len(tail)]
        _require(after.endswith(b'\n') and digest(after)==evidence['restored_sha256']
                 and isinstance(row,bytes) and row.count(b'|') == 11 and row.endswith(b'|')
                 and digest(row)==evidence['row_sha256'] and re.match(rb'^\| [0-9]+ \|',row), '完整行或保留前缀不符')
        prefix = row.split(b'|',2)[0]+b'|'+row.split(b'|',2)[1]+b'|'
        _require([line for line in after.splitlines() if line.startswith(prefix)]==[row], '原文缺失或编号重复')
    plan = dict(operation=operation, workspace=str(root), target=target, before=digest(before),
                after=digest(after), watched=watched, proof_sha256=evidence['proof_sha256'])
    return plan, before, after


def preview(workspace, operation, verify):
    plan, _, _ = _prepare(Path(workspace).resolve(strict=True), operation, verify)
    return dict(plan, plan_sha256=digest(_json_bytes(plan)), applied=False)


def _guard(root, plan, expected):
    for rel, sha in plan['watched'].items():
        if rel == plan['target']:
            sha = expected
        _require(digest(inside(root,rel).read_bytes())==sha, '文件并发变化：'+rel)


def _replace(root, plan, old, new, finish):
    target = inside(root, plan['target'])
    _guard(root,plan,digest(old))
    try:
        _atomic_write(target,new)
        _guard(root,plan,digest(new))
        finish()
    except BaseException as exc:
        current = inside(root,plan['target']).read_bytes()
        if current == new:
            _atomic_write(target,old)
            _require(target.read_bytes()==old, '自动恢复核验失败')
        elif current != old:
            raise RuntimeError('并发修改，未覆盖，请检查备份') from exc
        raise


def apply(workspace, operation, verify, *, expected, authorize):
    root = Path(workspace).resolve(strict=True)
    plan, old, new = _prepare(root,operation,verify)
    fingerprint = digest(_json_bytes(plan))
    _require(expected == fingerprint and callable(authorize) and authorize(root,operation,fingerprint) is True,
             '预览变化或缺少独立写入许可')
    tx = uuid.uuid4().hex
    rel = BACKUP_ROOT+tx+'/'
    _guard(root,plan,plan['before'])
    inside(root,rel).mkdir(parents=True,exist_ok=False)
    backup = inside(root,rel+'before.bin')
    _atomic_write(backup,old)
    _require(backup.read_bytes()==old,'改前备份损坏')
    receipt = dict(transaction=tx, plan=plan, plan_sha256=fingerprint)
    path = inside(root,rel+'review.json')
    _replace(root,plan,old,new,lambda: _atomic_write(path,_json_bytes(receipt)))
    return dict(receipt,applied=True,receipt_sha256=digest(_json_bytes(receipt)))


def rollback(workspace, tx, *, receipt_sha256, authorize, preview_only=False):
    root = Path(workspace).resolve(strict=True)
    _require(re.fullmatch('[a-f0-9]{32}',tx), '事务编号无效')
    rel = BACKUP_ROOT+tx+'/'
    data = inside(root,rel+'review.json').read_bytes()
    _require(digest(data)==receipt_sha256, '回执已变化')
    receipt = json.loads(data)
    plan = receipt['plan']
    op = plan['operation']
    _require(receipt['transaction']==tx and receipt['plan_sha256']==digest(_json_bytes(plan))
             and plan['workspace']==str(root) and op in (REGISTER,REPAIR)
             and plan['target']==(MANIFEST if op==REGISTER else STATUS)
             and set(plan['watched'])==({MANIFEST,*RULES} if op==REGISTER else {MANIFEST,STATUS})
             and plan['watched'][plan['target']]==plan['before'], '回执与事务范围不符')
    old = inside(root,rel+'before.bin').read_bytes()
    current = inside(root,plan['target']).read_bytes()
    _require(digest(old)==plan['before'] and digest(current)==plan['after'], '备份或改后文件变化')
    if preview_only:
        _guard(root,plan,plan['after'])
        return dict(transaction=tx,operation=op,target=plan['target'],applied=False,
                    current=plan['after'],restoring=plan['before'])
    _require(callable(authorize) and authorize(root,'rollback:'+op,receipt_sha256) is True, '缺少回滚授权')
    _replace(root,plan,current,old,lambda: None)
    return dict(transaction=tx,restored=True,sha256=digest(old))
