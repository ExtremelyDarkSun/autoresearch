# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-17 旧安装证据核验与同目录切换。此前：2026-12-17 按方向、来源版本和前后件绑定逐项裁定。此前：2026-12-17 迁移拒绝未核准的间接规则变更。此前：2026-12-17 受管链接独立迁移。此前：2026-12-17 合并人工确认与独立维护。此前：2026-12-16
# PURPOSE: 更新已有工作区的受管规则，保留本地修改和研究文件；只读预览或仅回退最近一次新版成功同步。
# ORIGIN: project_layout._plan / _render，复用安装时的确定性路径改写和布局清单。
# CUMULATIVE-DELTA: 按原始清单和提交核实引用，独立裁定与授权。此前：保留来源或未决定时不迁移。此前：迁移拒绝未核准的间接规则变更。此前：路径事务与正文登记分离。此前：保留行为确认流程。此前：2026-12-16 增加受限回退、改前/改后哈希回执、严格路径校验、单件原子写与失败恢复；升级前向写入也逐件记录并可逆序恢复，缺失的已登记受管项与非文件目标先报冲突，保留入口显式保留例外；保留原升级界面。
"""Upgrade managed instructions only. Never installs Host plugins or changes topic state."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import uuid
from pathlib import Path, PurePosixPath
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from kernel.autoresearch import project_layout as layout

FRAMEWORK = 'AutoDL实验/框架/'
ENTRY = 'AGENTS.md'
POINTER = '\n\n<!-- behavior-alignment-entry:v1 -->\n开始或恢复持续研究时，整份读取[研究推进入口](<AutoDL实验/框架/instructions/behavior_alignment.md>)。\n'
RECEIPT_VERSION = 2
BACKUP_ROOT = '.autoresearch/upgrades/'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inside(root, relative):
    rel = PurePosixPath(relative)
    if not relative or '\\' in relative or ':' in relative or rel.is_absolute() or '..' in rel.parts:
        raise ValueError('非法受管路径：' + relative)
    target = root / relative
    if not target.resolve().is_relative_to(root):
        raise ValueError('受管路径越界：' + relative)
    for part in (target, *target.parents):
        if part == root:
            break
        if part.is_symlink() or getattr(part, 'is_junction', lambda: False)():
            raise ValueError('受管路径含符号链接或目录联接：' + relative)
    if target.is_file() and target.stat().st_nlink > 1:
        raise ValueError('受管文件存在硬链接：' + relative)
    return target


def allowed(relative):
    return relative == ENTRY or any(relative.startswith(FRAMEWORK + tree + '/')
                                    for tree in layout.FRAMEWORK_TREES)


def _json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8')


def _load_manifest(raw, root):
    manifest = json.loads(raw)
    if not isinstance(manifest, dict):
        raise ValueError('布局清单不是 JSON 对象。')
    if manifest.get('format') != 1 or manifest.get('profile') != 'agent-harness':
        raise ValueError('只支持 format=1 的 agent-harness 工作区，不猜布局。')
    files = manifest.get('files')
    if not isinstance(files, list):
        raise ValueError('布局清单缺少 files 列表。')
    existing = {}
    for entry in files:
        if not isinstance(entry, dict) or not isinstance(entry.get('path'), str):
            raise ValueError('布局清单条目格式非法。')
        rel = entry['path']
        inside(root, rel)
        if rel in existing:
            raise ValueError('清单路径重复：' + rel)
        existing[rel] = entry
    return manifest, existing


def _atomic_write(path, data):
    """单件原子写：同目录临时文件写完后替换。"""
    temp = path.with_name('.' + path.name + '.' + uuid.uuid4().hex + '.tmp')
    try:
        temp.write_bytes(data)
        os.replace(temp, path)
    except BaseException:
        try:
            temp.unlink()
        except OSError:
            pass
        raise


def _is_digest(value):
    return isinstance(value, str) and re.fullmatch(r'[0-9a-f]{64}', value) is not None


def _blocked_target(root, path):
    """目标本身或任一路径分量不是可写的常规文件/目录时返回 True。"""
    if os.path.lexists(path) and not path.is_file():
        return True
    for parent in path.parents:
        if parent == root:
            break
        if os.path.lexists(parent) and not parent.is_dir():
            return True
    return False


_EXTRA_DOCS = {FRAMEWORK + name for name in ('AGENTS.md', 'CONTEXT_LOADING.md', 'OPERATIONS.md')}
_EXTRA_DOCS.add('Kaggle平台/config/agent-harness/README.md')


def _movable(rel):
    return (allowed(rel) or rel in _EXTRA_DOCS) and rel.endswith('.md')


def _prefix_change(raw, source, dest, count):
    old, new = source.as_posix()+'/', dest.as_posix()+'/'
    text = raw.decode('utf8')
    links = [x.removeprefix('<').removesuffix('>') for x in layout._link_targets(text)]
    suffixes = [x[len(old):] for x in links if x.startswith(old)]
    if (not suffixes or type(count) is not int or len(suffixes)!=count or text.count(old)!=count
            or new in text or any(c in new for c in '<>?#()') or any(c.isspace() for c in new)):
        raise ValueError('引用计数或新旧链接边界不符')
    for suffix in suffixes:
        if not re.fullmatch(r'(?:docs|kernel|profiles)/[\w./-]+(?:#[\w.-]+)?',suffix):
            raise ValueError('不支持的框架链接')
        if any(part in ('', '.', '..') for part in suffix.partition('#')[0].split('/')):
            raise ValueError('链接路径异常')
    changed = text.replace(old,new)
    if changed.replace(new,old)!=text:
        raise ValueError('路径不可逆')
    return changed.encode('utf8'), [x.partition('#')[0] for x in suffixes]


def _verified_source(source, rel, sha):
    if not _is_digest(sha):
        return False
    path=inside(source,rel)
    if path.is_file() and digest(path.read_bytes())==sha:
        return True
    if not (source/'.git').exists():
        return False
    # Only read a blob named by the destination template, never execute old framework code.
    env={k:v for k,v in os.environ.items() if not k.upper().startswith('GIT_')}
    env.update(GIT_OPTIONAL_LOCKS='0',GIT_NO_LAZY_FETCH='1',GIT_TERMINAL_PROMPT='0')
    try:
        raw=subprocess.check_output(['git','-C',str(source),'cat-file','blob','HEAD:'+rel],
            stdin=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env,timeout=10)
    except (OSError,subprocess.SubprocessError):
        return False
    return digest(raw)==sha


_BEHAVIORS = {'docs/FIRST_RUN_PROMPT.md': ('R004',),
              'docs/dsh-goal-observer.md': ('R001','R003')}


def _reference_version(folder, links, side):
    # An archive can lack Git metadata. Bind the exact reference set as well as any HEAD.
    commit = None
    if (folder/'.git').exists():
        env = {k:v for k,v in os.environ.items() if not k.upper().startswith('GIT_')}
        env.update(GIT_OPTIONAL_LOCKS='0',GIT_NO_LAZY_FETCH='1',GIT_TERMINAL_PROMPT='0')
        try:
            commit = subprocess.check_output(['git','-C',str(folder),'rev-parse','--verify','HEAD'],
                env=env,stdin=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10).decode('ascii').strip()
        except (OSError,subprocess.SubprocessError) as error:
            raise ValueError('无法核实引用版本') from error
        if not re.fullmatch('[0-9a-f]{40,64}',commit):
            raise ValueError('引用版本无效')
    content = [[key,links[key][side]] for key in sorted(links)]
    return dict(commit=commit,reference_set_sha256=digest(_json_bytes(content)))


def _decision(scope, verify):
    # The host validates the original human event. Neither argv nor a workspace file is trusted.
    result = dict(scope, decision='undecided', event_sha256=None)
    if not callable(verify):
        return result
    answer = verify(json.loads(_json_bytes(scope)))
    if (not isinstance(answer,dict) or answer.get('scope')!=scope or answer.get('source')!='user'
            or answer.get('decision') not in ('adopt_target','retain_source')
            or not _is_digest(answer.get('event_sha256'))):
        return result
    result.update(decision=answer['decision'],event_sha256=answer['event_sha256'])
    return result


def _reference_review(source, repo, links, binding, verify):
    # A named target identifies what must be inspected, never a grant to adopt it.
    scopes = {'docs/FIRST_RUN_PROMPT.md': ['first_run_scope','release_channel','research_start'],
              'docs/dsh-goal-observer.md': ['goal_resume','observer_topic_context']}
    reviews = []
    for target, hashes in sorted(links.items()):
        if hashes[0] == hashes[1]:
            continue
        old, new = (inside(folder,target).read_bytes() for folder in (source,repo))
        if [digest(old),digest(new)] != hashes:
            raise ValueError('引用材料在预览期间变化')
        cosmetic = (target.endswith('.md') and old.replace(b'\r\n',b'\n') == new.replace(b'\r\n',b'\n'))
        kind = 'line_endings_only' if cosmetic else ('behavior_review' if target in scopes else 'unclassified')
        ids = _BEHAVIORS.get(target,()) if not cosmetic else ()
        decisions = [_decision(dict(binding,behavior_id=key,path=target,before_sha256=hashes[0],
                                    after_sha256=hashes[1]),verify) for key in ids]
        adopted = bool(decisions) and all(d['decision']=='adopt_target' for d in decisions)
        verified = bool(decisions) and all(d['decision']!='undecided' for d in decisions)
        reviews.append(dict(path=target,kind=kind,review_topics=[] if cosmetic else scopes.get(target,[]),
                            decisions=decisions,blocks_apply=not (cosmetic or adopted),
                            human_confirmation='verified' if verified else 'not_verified'))
    return reviews


def relocate(workspace, source, *, framework=ROOT, apply=False, expected=None,
             verify_decision=None, authorize=None):
    """Only remap registered absolute Markdown links. Never adopt new rules or ledger bytes."""
    root,repo=Path(workspace).resolve(),Path(framework).resolve(strict=True)
    source=Path(source).resolve(strict=True)
    manifest_path=inside(root,'.autoresearch/layout-manifest.json')
    original=manifest_path.read_bytes()
    manifest,existing=_load_manifest(original,root)
    recorded=manifest.get('framework_root')
    if (not isinstance(recorded,str) or not Path(recorded).is_absolute() or Path(recorded)!=source
            or source==repo or not source.is_dir() or source.is_relative_to(root) or repo.is_relative_to(root)):
        raise ValueError('旧框架来源不匹配或迁移目录无效')
    plan=layout._plan(repo,layout.template_directory(repo),repo/'profiles/agent-harness',
                      'profiles/agent-harness',{'framework':'AutoDL实验','platform':'Kaggle平台'},root)
    sources={item['target']:item for item in plan['files']}
    changes,conflicts,watched,links=[],[],{},{}
    for rel,item in existing.items():
        if not _movable(rel):
            if item.get('framework_references'):
                conflicts.append(rel)
            continue
        definition=sources.get(rel)
        path=inside(root,rel)
        if (not definition or item.get('source')!=definition['source_label'] or
                item.get('origin')!=definition['origin'] or not path.is_file()):
            conflicts.append(rel)
            continue
        old=path.read_bytes()
        if digest(old)!=item.get('sha256') or len(old)!=item.get('bytes'):
            conflicts.append(rel)
            continue
        watched[rel]=digest(old)
        if not item.get('framework_references') and (source.as_posix()+'/').encode() not in old:
            continue
        if not _verified_source(source,item['source'],item.get('source_sha256')):
            conflicts.append(rel)
            continue
        try:
            data,targets=_prefix_change(old,source,repo,item.get('framework_references'))
            for target in targets:
                links[target]=[digest(inside(folder,target).read_bytes()) for folder in (source,repo)]
        except (ValueError,OSError):
            conflicts.append(rel)
            continue
        record=dict(item,sha256=digest(data),bytes=len(data),upgrade=dict(
            previous_sha256=digest(old),framework_root=str(repo),operation='relocate'))
        changes.append((rel,old,data,record))
    for required in (ENTRY,FRAMEWORK+'AGENTS.md',FRAMEWORK+'CONTEXT_LOADING.md',FRAMEWORK+'OPERATIONS.md','Kaggle平台/config/agent-harness/README.md'):
        if required not in existing:
            conflicts.append(required)
    if not changes:
        conflicts.append('no_verified_links')
    result=dict(operation='relocate',ok=not conflicts,applied=False,workspace=str(root),framework_root=str(repo),
                previous_root=str(source),manifest_sha256=digest(original),conflicts=conflicts,
                changes=[x[0] for x in changes],research_files_modified=False,host_loaded='unverified',
                rule_adoption=False,ledger_repair=False,link_target_digests=links,
                changed_link_targets=[k for k,v in links.items() if v[0]!=v[1]],
                preview=[dict(path=rel,before=digest(old),after=digest(data)) for rel,old,data,_ in changes])
    binding = dict(workspace=str(root),manifest_sha256=digest(original),source=str(source),target=str(repo),
                   source_version=_reference_version(source,links,0),target_version=_reference_version(repo,links,1))
    result['reference_review'] = _reference_review(source,repo,links,binding,verify_decision)
    result['blocked_references'] = [r['path'] for r in result['reference_review'] if r['blocks_apply']]
    result['ok'] = not conflicts and not result['blocked_references']
    result['plan_sha256']=digest(_json_bytes(result))
    if conflicts or not apply:
        return result
    if not expected or expected!=result['plan_sha256']:
        raise ValueError('需要与当前预览完全一致的迁移摘要')
    if result['blocked_references']:
        return result
    reviewed = any(r['decisions'] for r in result['reference_review'])
    if reviewed and (not callable(authorize) or authorize(root,'relocate',expected) is not True):
        raise ValueError('行为裁定不代表迁移写入授权')
    def guard():
        if reviewed and (binding['source_version']!=_reference_version(source,links,0)
                         or binding['target_version']!=_reference_version(repo,links,1)):
            raise ValueError('迁移期间引用版本变化')
        for rel,sha in watched.items():
            if digest(inside(root,rel).read_bytes())!=sha:
                raise ValueError('迁移期间文件变化：'+rel)
        for target,hashes in links.items():
            if [digest(inside(folder,target).read_bytes()) for folder in (source,repo)]!=hashes:
                raise ValueError('迁移期间引用目标变化')
    guard()
    for rel,_,_,record in changes:
        watched[rel]=record['sha256']
    manifest['reference_sha256'] = {name: pair[1] for name, pair in links.items()}
    return _commit(root,repo,manifest_path,original,manifest,existing,changes,result,guard)


def upgrade(workspace, *, framework=ROOT, apply=False, install_entry=False):
    root, repo = Path(workspace).resolve(), Path(framework).resolve()
    manifest_path = inside(root, '.autoresearch/layout-manifest.json')
    original_manifest = manifest_path.read_bytes()
    manifest, existing = _load_manifest(original_manifest, root)
    if apply and manifest.get('framework_root') and Path(manifest['framework_root']) != repo:
        raise ValueError('框架目录已改变。先单独预览迁移和引用行为差异。')
    template = layout.template_directory(repo)
    profile = repo / 'profiles/agent-harness'
    plan = layout._plan(repo, template, profile, 'profiles/agent-harness',
                        {'framework': 'AutoDL实验', 'platform': 'Kaggle平台'}, root)
    changes, conflicts, unchanged = [], [], []
    for item in plan['files']:
        rel = item['target']
        if not allowed(rel):
            continue
        path = inside(root, rel)
        # 目标存在但不是常规文件（例如目录）时只报冲突，绝不尝试覆盖。
        if _blocked_target(root, path):
            conflicts.append(rel)
            continue
        old = path.read_bytes() if path.is_file() else None
        previous = existing.get(rel)
        # 已登记的受管项缺失时不重造；重造会让原清单与回执无法一致回退。
        if previous is not None and old is None:
            conflicts.append(rel)
            continue
        data, source_sha, info = layout._render(item, root, plan['planned'])
        preserve_entry = rel == ENTRY and old is not None and install_entry
        if rel == ENTRY and old is not None and b'<!-- behavior-alignment-entry:v1 -->' in old:
            unchanged.append(rel)
            continue
        if preserve_entry:
            data = old + POINTER.encode('utf-8')
        if data == old:
            unchanged.append(rel)
            continue
        if old is not None and (not previous or digest(old) != previous.get('sha256')) and not preserve_entry:
            conflicts.append(rel)
            continue
        record = dict(previous or {}, path=rel, origin=item['origin'], source=item['source_label'],
                      sha256=digest(data), bytes=len(data), source_sha256=source_sha,
                      rewritten=digest(data) != source_sha, links_rewritten=info['links'],
                      framework_references=info['framework_references'], json_paths_rewritten=info['json_paths'])
        record['upgrade'] = {'previous_sha256': digest(old) if old is not None else None,
                             'local_entry_preserved': rel == ENTRY and old is not None and data.startswith(old),
                             'framework_root': str(repo)}
        changes.append((rel, old, data, record))
    result = {'ok': not conflicts, 'applied': False, 'workspace': str(root), 'framework_root': str(repo),
              'changes': [rel for rel, *_ in changes], 'conflicts': conflicts, 'unchanged': len(unchanged),
              'host_loaded': 'unverified', 'research_files_modified': False}
    # 整批冲突先拒绝，不改清单、不建备份、不写任何受管文件。
    if changes or conflicts:
        # 只列候选，不推断用户的选择。冲突项仍由原逻辑整批拒绝。
        result['behavior_review'] = {
            'guide': 'CONTRIBUTING.md',
            'human_confirmation': 'not_verified',
            'instruction': '按研究场景比较本地行为与候选行为。请用户逐项决定。不要让观察者代答。',
            'files': [{'path': rel, 'before': digest(old) if old is not None else None,
                       'candidate': digest(data)} for rel, old, data, _ in changes],
            'local_conflicts': list(conflicts),
        }
    # A path that did not change can now point at different instructions. Do not
    # accept the current checkout as a historical baseline for legacy installations.
    baseline = manifest.get('reference_sha256')
    def inspect_references():
        if not isinstance(baseline, dict) or not baseline:
            return {}
        # A stale local rule may have lost its links. Check the original targets
        # independently of that rule and also include all proposed new links.
        current = layout.reference_digests(repo, baseline)
        current.update(layout.reference_snapshot(repo, ((data, record['framework_references'])
                          for _, _, data, record in changes if not record['upgrade']['local_entry_preserved'])))
        return current
    try:
        live = inspect_references()
    except (OSError, ValueError, TypeError) as exc:
        result.update(ok=False, reference_status='unverifiable', reference_error=str(exc))
        return result
    if not isinstance(baseline, dict) or not baseline or not live:
        result.update(ok=False, reference_status='baseline_unknown',
                      reference_action='请在切换前从候选目录用 --before-switch 比较仍在使用的原版，不能从切换后的目录追认基线。')
        return result
    blocked = sorted(k for k in set(live) | set(baseline) if live.get(k) != baseline.get(k))
    result.update(reference_status='changed' if blocked else 'unchanged', blocked_references=blocked,
                  reference_review=[dict(path=k,before=baseline.get(k),candidate=live.get(k),
                                         behaviors=list(_BEHAVIORS.get(k,())),human_confirmation='not_verified',
                                         blocks_apply=True) for k in blocked])
    if blocked:
        result['ok'] = False
        return result
    def guard():
        if inspect_references() != live:
            raise ValueError('升级期间框架引用发生变化')
    if conflicts or not apply or not changes:
        return result
    return _commit(root,repo,manifest_path,original_manifest,manifest,existing,changes,result,guard)


def _commit(root, repo, manifest_path, original_manifest, manifest, existing, changes, result, guard=None):
    # CAS 再核一次全部改前字节。检测到并发写则整批拒绝。
    if manifest_path.read_bytes() != original_manifest:
        raise ValueError('清单在规划后变化，拒绝写入。')
    for rel, old, *_ in changes:
        path = inside(root, rel)
        if _blocked_target(root, path):
            raise ValueError('目标不是常规文件：' + rel)
        now = path.read_bytes() if path.is_file() else None
        if now != old:
            raise ValueError('文件在规划后变化：' + rel)
    transaction = uuid.uuid4().hex
    backup_rel = BACKUP_ROOT + transaction
    backup = inside(root, backup_rel)
    written, manifest_written, manifest_bytes = [], False, None
    try:
        backup.mkdir(parents=True, exist_ok=False)
        _atomic_write(backup / 'layout-manifest.before.json', original_manifest)
        for rel, old, *_ in changes:
            if old is not None:
                target = inside(root, backup_rel + '/before/' + rel)
                target.parent.mkdir(parents=True, exist_ok=True)
                _atomic_write(target, old)
                if target.read_bytes() != old:
                    raise OSError('备份核验失败：' + rel)
        # 逐文件记录实际改前/改后字节哈希和原清单对应哈希；回执只覆盖现有受管范围。
        rollback_entries = []
        for rel, old, data, record in changes:
            previous = existing.get(rel)
            rollback_entries.append({
                'path': rel,
                'existed_before': old is not None,
                'before_sha256': digest(old) if old is not None else None,
                'after_sha256': digest(data),
                'before_manifest_sha256': previous.get('sha256') if previous is not None else None,
                'after_manifest_sha256': record['sha256'],
            })
        # 不更新旧统计来假装重新测量。升级内容由此次回执逐文件描述。
        for rel, old, data, record in changes:
            path = inside(root, rel)
            if _blocked_target(root, path):
                raise ValueError('目标不是常规文件：' + rel)
            current = path.read_bytes() if path.is_file() else None
            if current != old:
                raise ValueError('写入前文件变化：' + rel)
            path.parent.mkdir(parents=True, exist_ok=True)
            written.append({'path': rel, 'target': path, 'old': old, 'new': data})
            _atomic_write(path, data)
            if path.read_bytes() != data:
                raise OSError('写入核验失败：' + rel)
            existing[rel] = record
        manifest['files'] = list(existing.values())
        manifest['framework_root'] = str(repo)
        manifest['last_upgrade'] = {'transaction': transaction, 'changed': result['changes'],
                                    'host_loaded': 'unverified', 'measurement': 'previous-installation-not-remeasured',
                                    'receipt_version': RECEIPT_VERSION,
                                    'before_manifest_sha256': digest(original_manifest)}
        if guard:
            guard()
            if result.get('operation') in ('relocate', 'reference_switch'):
                manifest['last_upgrade']['operation'] = result['operation']
        manifest_bytes = _json_bytes(manifest)
        if manifest_path.read_bytes() != original_manifest:
            raise ValueError('写清单前发现并发变化。改前件已保留。')
        manifest_written = True
        _atomic_write(manifest_path, manifest_bytes)
        if manifest_path.read_bytes() != manifest_bytes:
            raise OSError('写清单核验失败。')
        result.update(applied=True, backup=str(backup),
                      files=[{'path': rel, 'sha256': digest(data)} for rel, _, data, _ in changes],
                      receipt_version=RECEIPT_VERSION, transaction=transaction,
                      before_manifest_sha256=digest(original_manifest),
                      after_manifest_sha256=digest(manifest_bytes),
                      entries=rollback_entries)
        if guard:
            guard()
        _atomic_write(backup / 'receipt.json', _json_bytes(result))
        return result
    except BaseException as error:
        try:
            recovery_errors, removed = _recover_upgrade(
                root, manifest_path, original_manifest, manifest_bytes,
                written, manifest_written, backup_rel)
        except Exception as recovery_error:
            recovery_errors, removed = ['恢复失败：' + str(recovery_error)], []
        result.update(ok=False, applied=False, conflicts=[],
                      reason='升级写入失败：' + str(error), error=str(error),
                      recovery='failed' if recovery_errors else 'complete',
                      recovery_errors=recovery_errors, manifest_restored=False,
                      backup=str(backup), transaction=transaction,
                      moved_to_backup=removed)
        if isinstance(error, (KeyboardInterrupt, SystemExit)):
            raise
        return result


def _recover_manifest(manifest_path, original, written, errors):
    """把本次写出的清单恢复为 original；遇到并发修改不覆盖。"""
    try:
        current = manifest_path.read_bytes()
        if current == original:
            return
        if current != written:
            errors.append('恢复失败：布局清单已被并发修改，未覆盖。')
            return
        _atomic_write(manifest_path, original)
        if manifest_path.read_bytes() != original:
            errors.append('恢复失败：布局清单写后核验不符。')
    except Exception as error:
        errors.append('恢复失败：布局清单：' + str(error))


def _recover_upgrade(root, manifest_path, original_manifest, manifest_bytes,
                     written, manifest_written, backup_rel):
    """尽力逆序撤销本次升级已写文件并恢复清单；不覆盖并发修改，保留备份。"""
    errors, removed = [], []
    for state in reversed(written):
        rel, target = state['path'], state['target']
        old, new = state['old'], state['new']
        try:
            if os.path.lexists(target) and not target.is_file():
                errors.append('恢复失败，目标不是常规文件：' + rel)
                continue
            current = target.read_bytes() if target.is_file() else None
            if old is not None:
                if current == old:
                    continue
                if current is None:
                    errors.append('恢复失败，文件被删除：' + rel)
                    continue
                if digest(current) != digest(new):
                    errors.append('恢复失败，文件已被并发修改：' + rel)
                    continue
                _atomic_write(target, old)
                if target.read_bytes() != old:
                    errors.append('恢复失败，写后核验不符：' + rel)
            else:
                if current is None:
                    continue
                if digest(current) != digest(new):
                    errors.append('恢复失败，新增文件已被并发修改：' + rel)
                    continue
                destination = inside(root, backup_rel + '/removed/' + rel)
                if os.path.lexists(destination):
                    errors.append('恢复失败，移存目标已存在：' + rel)
                    continue
                destination.parent.mkdir(parents=True, exist_ok=True)
                os.replace(target, destination)
                if (os.path.lexists(target) or not destination.is_file()
                        or digest(destination.read_bytes()) != digest(new)):
                    errors.append('恢复失败，移存文件核验不符：' + rel)
                else:
                    removed.append(str(destination))
        except Exception as error:
            errors.append('恢复失败：' + rel + '：' + str(error))
    if manifest_written:
        _recover_manifest(manifest_path, original_manifest, manifest_bytes, errors)
    return errors, removed


def _recover_rollback(root, manifest_path, after_manifest, before_manifest,
                      written, moved, manifest_written):
    """尽力恢复回退前的已写文件、移存文件与清单；不覆盖并发修改。"""
    errors = []
    for state in reversed(written):
        entry, target = state['entry'], state['target']
        rel = entry['path']
        try:
            current = target.read_bytes() if target.is_file() else None
            if current is None:
                errors.append('恢复失败，文件被删除：' + rel)
                continue
            if current == state['after']:
                continue
            if digest(current) == entry['before_sha256']:
                _atomic_write(target, state['after'])
                if target.read_bytes() != state['after']:
                    errors.append('恢复失败，写后核验不符：' + rel)
            else:
                errors.append('恢复失败，文件已被并发修改：' + rel)
        except Exception as error:
            errors.append('恢复失败：' + rel + '：' + str(error))
    for state, destination in reversed(moved):
        entry, target = state['entry'], state['target']
        rel = entry['path']
        try:
            if destination.is_file() and not os.path.lexists(target):
                data = destination.read_bytes()
                if digest(data) != entry['after_sha256']:
                    errors.append('恢复失败，备份移存文件哈希不符：' + rel)
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                os.replace(destination, target)
                if target.read_bytes() != data:
                    errors.append('恢复失败，移存文件核验不符：' + rel)
            elif os.path.lexists(target) and not os.path.lexists(destination):
                if target.is_file() and digest(target.read_bytes()) == entry['after_sha256']:
                    continue
                errors.append('恢复失败，目标已被并发修改：' + rel)
            else:
                errors.append('恢复失败，移存状态不一致：' + rel)
        except Exception as error:
            errors.append('恢复失败：' + rel + '：' + str(error))
    if manifest_written:
        _recover_manifest(manifest_path, after_manifest, before_manifest, errors)
    return errors


def rollback(workspace, *, apply=False):
    """只读预览或撤销最近一次新版成功同步的受管规则。

    只接受新版成功回执，核验当前清单、原清单、逐文件改前/改后哈希和备份字节；
    不修改 Git、数据库、插件、用户配置或研究文件。新增受管文件移存本次备份。
    """
    root = Path(workspace).resolve()
    manifest_path = inside(root, '.autoresearch/layout-manifest.json')
    if not manifest_path.is_file():
        raise ValueError('工作区缺少布局清单，不能回退。')
    after_manifest = manifest_path.read_bytes()
    manifest, after_files = _load_manifest(after_manifest, root)
    last = manifest.get('last_upgrade')
    transaction = last.get('transaction') if isinstance(last, dict) else None
    if (not isinstance(last, dict) or last.get('receipt_version') != RECEIPT_VERSION
            or not isinstance(transaction, str) or not re.fullmatch(r'[0-9a-f]{32}', transaction)):
        raise ValueError('没有可回退的新版成功同步记录。')
    backup_rel = BACKUP_ROOT + transaction
    backup = inside(root, backup_rel)
    if not backup.is_dir():
        raise ValueError('升级备份不存在：' + transaction)
    receipt_path = inside(root, backup_rel + '/receipt.json')
    before_manifest_path = inside(root, backup_rel + '/layout-manifest.before.json')
    if not receipt_path.is_file() or not before_manifest_path.is_file():
        raise ValueError('升级备份缺少回执或原清单。')
    receipt = json.loads(receipt_path.read_bytes())
    if not isinstance(receipt, dict) or receipt.get('receipt_version') != RECEIPT_VERSION:
        raise ValueError('只接受新版成功升级回执，拒绝旧回执或损坏回执。')
    if receipt.get('ok') is not True or receipt.get('applied') is not True:
        raise ValueError('回执不是成功的同步回执。')
    if (receipt.get('transaction') != transaction
            or receipt.get('backup') != str(backup)
            or receipt.get('workspace') != str(root)):
        raise ValueError('回执与当前工作区或最近事务不匹配。')
    before_manifest = before_manifest_path.read_bytes()
    before_sha = digest(before_manifest)
    after_sha = digest(after_manifest)
    if receipt.get('before_manifest_sha256') != before_sha or last.get('before_manifest_sha256') != before_sha:
        raise ValueError('备份原清单与回执或最近事务不一致。')
    if receipt.get('after_manifest_sha256') != after_sha:
        raise ValueError('当前清单与最近一次成功同步回执不一致。')
    previous, before_files = _load_manifest(before_manifest, root)
    moving = last.get('operation')=='relocate'
    if moving != (receipt.get('operation')=='relocate'):
        raise ValueError('迁移事务类别不匹配')
    if moving and (receipt.get('previous_root')!=previous.get('framework_root') or
                   receipt.get('framework_root')!=manifest.get('framework_root')):
        raise ValueError('迁移根不匹配')
    entries = receipt.get('entries')
    reference_only = last.get('operation') == 'reference_switch'
    if reference_only != (receipt.get('operation') == 'reference_switch'):
        raise ValueError('引用事务类别不匹配')
    if reference_only:
        expected_manifest = dict(previous, last_upgrade=last, reference_sha256=receipt.get('reference_sha256'))
        if (entries != [] or manifest != expected_manifest or 'reference_sha256' in previous
                or not manifest.get('reference_sha256') or receipt.get('framework_root') != previous.get('framework_root')):
            raise ValueError('引用事务包含未登记变更')
    if not isinstance(entries, list) or (not entries and not reference_only):
        raise ValueError('回执缺少有效的逐文件条目。')
    normalized, seen = [], set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError('回执条目格式非法。')
        rel = entry.get('path')
        if not isinstance(rel, str) or not (_movable(rel) if moving else allowed(rel)):
            raise ValueError('回执路径不在受管规则范围：' + str(rel))
        inside(root, rel)
        if rel in seen:
            raise ValueError('回执路径重复：' + rel)
        seen.add(rel)
        before_file_sha = entry.get('before_sha256')
        after_file_sha = entry.get('after_sha256')
        if not _is_digest(after_file_sha):
            raise ValueError('回执改后哈希非法：' + rel)
        if before_file_sha is not None and not _is_digest(before_file_sha):
            raise ValueError('回执改前哈希非法：' + rel)
        if moving and before_file_sha is None:
            raise ValueError('路径迁移不得创建新文件')
        if entry.get('existed_before') is not (before_file_sha is not None):
            raise ValueError('回执改前存在标记与哈希不一致：' + rel)
        normalized.append(entry)
    paths = [entry['path'] for entry in normalized]
    if receipt.get('changes') != paths or last.get('changed') != paths:
        raise ValueError('最近事务的变更列表与回执不一致。')
    files = receipt.get('files')
    if not isinstance(files, list) or len(files) != len(normalized):
        raise ValueError('回执文件列表与逐文件条目不一致。')
    for entry, item in zip(normalized, files):
        if (not isinstance(item, dict) or item.get('path') != entry['path']
                or item.get('sha256') != entry['after_sha256']):
            raise ValueError('回执文件哈希与逐文件条目不一致。')
    diff = {path for path in set(before_files) | set(after_files)
            if before_files.get(path) != after_files.get(path)}
    if diff != seen:
        raise ValueError('回执变更集合与原清单/当前清单差异不一致。')
    for entry in normalized:
        rel = entry['path']
        old, new = before_files.get(rel), after_files.get(rel)
        if (new is None or new.get('sha256') != entry['after_sha256']
                or entry.get('after_manifest_sha256') != entry['after_sha256']):
            raise ValueError('当前清单哈希与回执改后哈希不一致：' + rel)
        upgrade_info = new.get('upgrade')
        if (not isinstance(upgrade_info, dict)
                or upgrade_info.get('previous_sha256') != entry['before_sha256']):
            raise ValueError('当前清单的升级记录与回执改前哈希不一致：' + rel)
        if old is None:
            if entry['before_sha256'] is not None or entry.get('before_manifest_sha256') is not None:
                raise ValueError('原清单缺少改前条目：' + rel)
        elif (entry['before_sha256'] is None
              or entry.get('before_manifest_sha256') != old.get('sha256')):
            raise ValueError('原清单哈希与回执改前记录不一致：' + rel)
        elif entry['before_sha256'] != old.get('sha256'):
            # 只有根入口显式保留本地字节时才允许实际改前哈希与原清单不同。
            preserved = rel == ENTRY and upgrade_info.get('local_entry_preserved') is True
            if not preserved:
                raise ValueError('改前文件与原清单不一致，且不是显式保留入口：' + rel)
    backup_data = {}
    for entry in normalized:
        if entry['before_sha256'] is None:
            continue
        rel = entry['path']
        source = inside(root, backup_rel + '/before/' + rel)
        if not source.is_file():
            raise ValueError('升级备份缺少改前文件：' + rel)
        data = source.read_bytes()
        if digest(data) != entry['before_sha256']:
            raise ValueError('升级备份的改前文件哈希不符：' + rel)
        if moving:
            prior = before_files[rel]
            mapped,_ = _prefix_change(data,Path(previous['framework_root']),Path(manifest['framework_root']),
                                      prior['framework_references'])
            if digest(mapped)!=entry['after_sha256'] or digest(data)!=prior['sha256']:
                raise ValueError('路径迁移前后字节不符')
        backup_data[rel] = data

    conflicts, seen_conflicts = [], set()

    def conflict(rel):
        if rel not in seen_conflicts:
            seen_conflicts.add(rel)
            conflicts.append(rel)

    # 原清单中未参与最近同步的受管文件也必须仍与清单一致，被删也算冲突。
    for rel, record in before_files.items():
        if rel in seen or not (_movable(rel) if moving or reference_only else allowed(rel)):
            continue
        target = inside(root, rel)
        if not target.is_file() or digest(target.read_bytes()) != record.get('sha256'):
            conflict(rel)
    for entry in normalized:
        target = inside(root, entry['path'])
        current = target.read_bytes() if target.is_file() else None
        if current is None or digest(current) != entry['after_sha256']:
            conflict(entry['path'])
    restored = [entry['path'] for entry in normalized if entry['before_sha256'] is not None]
    new_files = [entry['path'] for entry in normalized if entry['before_sha256'] is None]
    result = {'ok': not conflicts, 'applied': False, 'workspace': str(root),
              'transaction': transaction, 'backup': str(backup), 'changes': paths,
              'restore': restored, 'new_files': new_files, 'removed': new_files,
              'conflicts': conflicts, 'host_loaded': 'unverified',
              'research_files_modified': False, 'manifest_restored': False}
    if conflicts:
        result['reason'] = '受管文件或旧有受管文件与最近同步后的状态不一致，拒绝覆盖。'
        return result
    if not apply:
        return result
    # 规划后再次核对清单与当前字节，缩小并发窗口；实际写入仍逐件复核。
    if manifest_path.read_bytes() != after_manifest:
        raise ValueError('清单在回退规划后变化，拒绝写入。')
    removals = {}
    for entry in normalized:
        if entry['before_sha256'] is not None:
            continue
        rel = entry['path']
        destination = inside(root, backup_rel + '/removed/' + rel)
        if os.path.lexists(destination):
            raise ValueError('备份移存目标已存在，拒绝覆盖：' + rel)
        removals[rel] = destination
    states = []
    for entry in normalized:
        target = inside(root, entry['path'])
        current = target.read_bytes() if target.is_file() else None
        if current is None or digest(current) != entry['after_sha256']:
            result.update(ok=False, conflicts=[entry['path']],
                          reason='文件在回退规划后变化，拒绝写入：' + entry['path'])
            return result
        states.append({'entry': entry, 'target': target, 'after': current,
                       'before': backup_data.get(entry['path'])})
    written, moved, manifest_written = [], [], False
    try:
        for state in states:
            entry, target = state['entry'], state['target']
            rel = entry['path']
            current = target.read_bytes() if target.is_file() else None
            if current is None or digest(current) != entry['after_sha256']:
                raise ValueError('回退写入前文件变化：' + rel)
            if entry['before_sha256'] is not None:
                written.append(state)
                _atomic_write(target, state['before'])
                if digest(target.read_bytes()) != entry['before_sha256']:
                    raise OSError('回退写入核验失败：' + rel)
            else:
                destination = removals[rel]
                destination.parent.mkdir(parents=True, exist_ok=True)
                if os.path.lexists(destination):
                    raise ValueError('备份移存目标已存在，拒绝覆盖：' + rel)
                moved.append((state, destination))
                os.replace(target, destination)
                if (os.path.lexists(target) or not destination.is_file()
                        or digest(destination.read_bytes()) != entry['after_sha256']):
                    raise OSError('备份移存核验失败：' + rel)
        if manifest_path.read_bytes() != after_manifest:
            raise ValueError('写清单前发现并发变化，拒绝覆盖。')
        manifest_written = True
        _atomic_write(manifest_path, before_manifest)
        if manifest_path.read_bytes() != before_manifest:
            raise OSError('回退清单核验失败。')
    except BaseException as error:
        recovery_errors = _recover_rollback(root, manifest_path, after_manifest, before_manifest,
                                            written, moved, manifest_written)
        result.update(ok=False, applied=False, conflicts=[],
                      reason='回退写入失败：' + str(error), error=str(error),
                      recovery='failed' if recovery_errors else 'complete',
                      recovery_errors=recovery_errors, manifest_restored=False)
        if isinstance(error, (KeyboardInterrupt, SystemExit)):
            raise
        return result
    result.update(ok=True, applied=True, manifest_restored=True, conflicts=[],
                  files=[{'path': entry['path'], 'sha256': entry['before_sha256']}
                         for entry in normalized if entry['before_sha256'] is not None],
                  moved_to_backup=[str(destination) for _, destination in moved])
    return result


def _clean_checkout(folder, commit):
    """Check actual bytes, not only Git's index or timestamps. Never fetch or run old code."""
    if not isinstance(commit, str) or not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('缺少完整的安装提交')
    env = {k:v for k,v in os.environ.items() if not k.upper().startswith('GIT_')}
    env.update(GIT_OPTIONAL_LOCKS='0', GIT_NO_LAZY_FETCH='1', GIT_NO_REPLACE_OBJECTS='1', GIT_TERMINAL_PROMPT='0')
    def git(*args):
        try:
            return subprocess.check_output(['git','-C',str(folder),*args], env=env, timeout=30,
                                           stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
        except (OSError, subprocess.SubprocessError) as exc:
            raise ValueError('无法验证完整源码') from exc
    if (Path(os.fsdecode(git('rev-parse','--show-toplevel').strip())).resolve() != folder
            or git('rev-parse','HEAD').strip() != commit.encode()
            or git('status','--porcelain','--untracked-files=all')):
        raise ValueError('框架目录或版本不匹配，或有未提交修改')
    tracked = set()
    for row in git('ls-tree','-rz',commit).rstrip(b'\0').split(b'\0'):
        meta, name = row.split(b'\t',1)
        mode, kind, oid = meta.split()
        if mode not in (b'100644',b'100755') or kind != b'blob':
            raise ValueError('不支持的源码条目')
        rel = name.decode('utf8')
        raw = inside(folder,rel).read_bytes()
        if hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest().encode() != oid:
            raise ValueError('源码与提交不一致：'+rel)
        tracked.add(rel)
    return tracked


def legacy_switch(workspace, source, *, framework=ROOT, installation=None, verify_decision=None,
                  apply=False, expected=None, authorize=None, switch_checkout=None):
    """Trusted host only. No argv/manifest claim can attest an earlier installation.

    The caller supplies independent evidence and a reversible compare-and-switch callback.
    This transaction records only linked material; it never replaces workspace rules.
    """
    root, old, new = (Path(x).resolve(strict=True) for x in (workspace, source, framework))
    if old == new or any(a.is_relative_to(b) for a in (root,old,new) for b in (root,old,new) if a != b) or len({root,old,new}) != 3:
        raise ValueError('需要独立的工作区、原安装和候选目录')
    path = inside(root,'.autoresearch/layout-manifest.json')
    original = path.read_bytes()
    manifest, records = _load_manifest(original,root)
    if ('reference_sha256' in manifest or manifest.get('framework_root') != str(old)
            or 'last_upgrade' in manifest or 'upgrade_origin' in manifest or not callable(installation)):
        raise ValueError('仅支持有独立安装证据的原生旧安装')
    evidence = installation(root,old)
    if (not isinstance(evidence,dict) or evidence.get('workspace') != str(root)
            or evidence.get('source') != str(old) or evidence.get('manifest') != original
            or not _is_digest(evidence.get('event_sha256'))):
        raise ValueError('历史安装证据或清单不匹配')
    base = evidence.get('commit')
    tracked = _clean_checkout(old,base)
    target = _reference_version(new,{},0)['commit']
    target_files = _clean_checkout(new,target)
    plan = relocate(root,old,framework=new)
    links = plan['link_target_digests']
    if (plan['conflicts'] or plan['manifest_sha256'] != digest(original) or not links
            or not set(links) <= tracked & target_files):
        raise ValueError('旧安装与候选引用无法完整对照')
    watched = {}
    for rel, record in records.items():
        if not _movable(rel):
            continue
        name = record['source']
        if name not in tracked or digest(inside(old,name).read_bytes()) != record['source_sha256']:
            raise ValueError('旧安装源材料不一致：'+rel)
        watched[rel] = record['sha256']
    binding = dict(workspace=str(root), source=str(old), target=str(new), manifest_sha256=digest(original),
                   installation_sha256=evidence['event_sha256'], source_version=_reference_version(old,links,0),
                   target_version=_reference_version(new,links,1))
    if binding['source_version']['commit'] != base or binding['target_version']['commit'] != target:
        raise ValueError('预检期间提交变化')
    review = _reference_review(old,new,links,binding,verify_decision)
    blocked = [r['path'] for r in review if r['blocks_apply']]
    baseline = {name: pair[0] for name,pair in links.items()}
    after = {name: pair[1] for name,pair in links.items()}
    result = dict(operation='reference_switch', ok=not blocked, applied=False, changes=[], conflicts=[],
                  workspace=str(root), framework_root=str(old), source_sha256=baseline, reference_sha256=after,
                  binding=binding, reference_review=review, blocked_references=blocked,
                  host_loaded='unverified', research_files_modified=False)
    stamp = digest(_json_bytes(result))
    result['plan_sha256'] = stamp
    def guard(version, refs):
        _clean_checkout(old,version)
        if (layout.reference_digests(old,refs) != refs or any(digest(inside(root,k).read_bytes()) != h
                                                           for k,h in watched.items())):
            raise ValueError('安装引用或受管规则在切换期间变化')
    if not apply or blocked:
        return result
    if (expected != stamp or not callable(switch_checkout) or not callable(authorize)
            or authorize(root,'reference_switch',stamp) is not True):
        raise ValueError('缺少与本次计划匹配的独立切换及写入授权')
    _clean_checkout(new,target)
    guard(base,baseline)
    if (path.read_bytes() != original or layout.reference_digests(new,after) != after
            or installation(root,old) != evidence):
        raise ValueError('切换前清单或候选发生变化')
    # The host owns checkout operations. Never force a reset over a concurrent edit.
    def recheck():
        guard(target,after)
    def recover_checkout():
        try:
            if _reference_version(old,{},0)['commit'] != base:
                _clean_checkout(old,target)
                switch_checkout(old,target,base)
            _clean_checkout(old,base)
        except Exception as exc:
            raise ValueError('未确认恢复原框架版本，禁止继续升级') from exc
    try:
        switch_checkout(old,base,target)
        recheck()
        manifest['reference_sha256'] = after
        outcome = _commit(root,old,path,original,manifest,records,[],result,recheck)
    except BaseException:
        recover_checkout()
        raise
    if not outcome['applied']:
        recover_checkout()
        outcome['checkout_restored'] = True
    return outcome


def _historical_references(source, commit, links):
    # A manifest claim is a lookup key, never independent proof of installation.
    if not isinstance(commit,str) or not re.fullmatch('[0-9a-f]{40}',commit):
        return {}
    env = {k:v for k,v in os.environ.items() if not k.upper().startswith('GIT_')}
    env.update(GIT_OPTIONAL_LOCKS='0', GIT_NO_LAZY_FETCH='1', GIT_NO_REPLACE_OBJECTS='1', GIT_TERMINAL_PROMPT='0')
    history = {}
    for name in links:
        try:
            raw = subprocess.check_output(['git','-C',str(source),'cat-file','blob',commit+':'+name],
                stdin=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=env,timeout=10)
        except (OSError,subprocess.SubprocessError):
            continue
        history[name] = digest(raw)
    return history


def _prior_installation(root,manifest,records):
    """Historical receipts are diagnostic evidence, never selectable rollback transactions."""
    active = manifest.get('last_upgrade')
    origins = manifest.get('upgrade_origin', [])
    if not active and 'upgrade_origin' not in manifest:
        return None
    if not isinstance(origins,list) or ('upgrade_origin' in manifest and not origins):
        return dict(status='invalid_history')
    heads = []
    if active:
        heads.append((active,records.get(ENTRY,{}).get('sha256'),'current'))
    for item in reversed(origins):
        if not isinstance(item,dict) or not _is_digest(item.get('before_registration_sha256')):
            return dict(status='invalid_history')
        heads.append((item.get('transaction_record'),item.get('entry_sha256'),'archived'))
    chain,seen = [],set()
    for last,expected,kind in heads:
        while True:
            key = last.get('transaction') if isinstance(last,dict) else None
            if not isinstance(key,str) or not re.fullmatch('[0-9a-f]{32}',key) or key in seen or len(seen)>=32:
                chain.append(dict(status='invalid_or_repeated_transaction'))
                break
            seen.add(key)
            try:
                prefix = BACKUP_ROOT + key + '/'
                receipt = inside(root,prefix+'receipt.json').read_bytes()
                prior = inside(root,prefix+'layout-manifest.before.json').read_bytes()
                old,row = json.loads(prior),json.loads(receipt)
                record = next((f for f in old['files'] if f['path']==ENTRY),{})
                summary = dict(status='local_only',transaction=key,origin=kind,
                               receipt_sha256=digest(receipt),prior_manifest_sha256=digest(prior),
                               prior_is_upgrade=bool(old.get('last_upgrade')),prior_commit=(old.get('framework_git') or {}).get('commit'),
                               receipt_binds_prior=row.get('before_manifest_sha256')==digest(prior),
                               matches_recorded_changes=last.get('changed')==row.get('changes') and row.get('applied') is True)
                if ENTRY in last.get('changed',[]):
                    backup = digest(inside(root,prefix+'before/'+ENTRY).read_bytes())
                    summary.update(entry_backup_sha256=backup,prior_entry_sha256=record.get('sha256'),
                                   entry_backup_matches_prior=record.get('sha256')==backup,
                                   receipt_matches_registered_entry=any(f.get('path')==ENTRY and f.get('sha256')==expected
                                                                        for f in row['files']))
                    if not summary['entry_backup_matches_prior']:
                        summary['intermediate_restore']='unknown'
                chain.append(summary)
                if 'last_upgrade' not in old:
                    break
                last,expected,kind = old['last_upgrade'],record.get('sha256'),'historical'
            except (ValueError,OSError,TypeError,KeyError,AttributeError):
                chain.append(dict(status='unverifiable',transaction=key,origin=kind))
                break
    return dict(chain[0],history=chain,active_transaction=active.get('transaction') if isinstance(active,dict) else None)


def _inspect_install(root,source,repo,installation):
    if any(a.is_relative_to(b) or b.is_relative_to(a) for a,b in ((root,source),(repo,source),(repo,root))):
        raise ValueError('需要互相独立的工作区、原框架和候选目录')
    path = inside(root,'.autoresearch/layout-manifest.json')
    raw = path.read_bytes()
    manifest, records = _load_manifest(raw,root)
    prior = _prior_installation(root,manifest,records)
    old_head = _reference_version(source,{},0)['commit']
    new_head = _reference_version(repo,{},0)['commit']
    plan = before_switch(root,source,framework=repo)
    links = plan['link_target_digests']
    claim = (manifest.get('framework_git') or {}).get('commit')
    if not isinstance(claim,str) or not re.fullmatch('[0-9a-f]{40}',claim):
        claim = None
    history = _historical_references(source,claim,links)
    blockers = []
    if not links or plan['conflicts']:
        blockers.append('managed_links_unverified')
    if claim and old_head != claim:
        blockers.append('recorded_commit_differs_from_checkout')
    if claim and set(history) != set(links):
        blockers.append('recorded_source_incomplete')
    if 'last_upgrade' in manifest or 'upgrade_origin' in manifest:
        blockers.append('prior_upgrade_requires_history_review')
    if plan['reference_status']=='source_drift':
        blockers.append('reference_baseline_mismatch')
    clean = {}
    for label,folder,head in [('source',source,old_head),('candidate',repo,new_head)]:
        try:
            tracked = _clean_checkout(folder,head)
            clean[label] = bool(links) and set(links) <= tracked
        except (ValueError,OSError):
            clean[label] = False
        if not clean[label]:
            blockers.append(label+'_not_verified_clean')
    proof = 'not_supplied'
    if callable(installation):
        try:
            checked = legacy_switch(root,source,framework=repo,installation=installation)
            if checked['binding']['manifest_sha256'] != digest(raw) or checked['source_sha256'] != {k:v[0] for k,v in links.items()}:
                raise ValueError('核验证据变化')
            proof = 'verified_by_host'
        except (ValueError,OSError,KeyError,TypeError):
            proof = 'rejected'
            blockers.append('invalid_installation_evidence')
    if plan['reference_status']=='baseline_unknown' and proof!='verified_by_host':
        blockers.append('independent_installation_record_required')
    if plan['blocked_references']:
        blockers.append('review_required')
    if (path.read_bytes()!=raw or prior!=_prior_installation(root,manifest,records)
            or _reference_version(source,{},0)['commit']!=old_head
            or _reference_version(repo,{},0)['commit']!=new_head
            or before_switch(root,source,framework=repo)!=plan):
        raise ValueError('预检期间清单、版本或引用变化，请重新检查')
    for label,folder,head in [('source',source,old_head),('candidate',repo,new_head)]:
        if clean[label]:
            _clean_checkout(folder,head)
    if path.read_bytes() != raw:
        raise ValueError('预检期间清单发生变化')
    guide = {'R001':'暂停目标只能由用户在宿主界面恢复；区分会话解除激活',
             'R003':'观察者可读取的专题材料范围', 'R004':'首次运行是否自动进入研究'}
    pending = [dict(id=d['behavior_id'],topic=guide[d['behavior_id']],path=r['path'])
               for r in plan['reference_review'] for d in r['decisions']]
    steps = []
    if proof!='verified_by_host' and plan['reference_status']=='baseline_unknown':
        steps.append('请从独立存档核验首次安装记录和历史清单。不要用当前副本代替原始证据。')
    if any(b not in ('review_required','independent_installation_record_required') for b in blockers):
        steps.append('保留当前目录，先比对原始提交、本地修改及历次迁移回执。')
    if pending:
        steps.append('逐项比较正文并核对既有真人裁定。列出审查范围不代表每项行为均有变化。')
    if not blockers:
        steps.append('仅可将对照结果交给受控维护入口；写入和切换另需授权。')
    return dict(plan, ok=not blockers, read_only=True, installation_evidence=proof,
                baseline_reconstructed=proof=='verified_by_host',
                manifest_sha256=digest(raw),recorded_commit=claim,source_commit=old_head,
                candidate_commit=new_head,clean_checkout=clean,blockers=blockers,
                prior_upgrade=prior, compared_targets=len(links), comparison_complete=bool(links) and not plan['conflicts'],
                historical_targets_verified=len(history),historical_drift=sorted(k for k,h in history.items() if h!=links[k][0]),
                changed_targets=sorted(k for k,(a,b) in links.items() if a!=b),
                pending_review=pending,next_steps=steps,write_authorized=False)


def maintenance_preview(argv, *, installation=None):
    parser = argparse.ArgumentParser(prog='research.py maintain',allow_abbrev=False)
    parser.add_argument('--workspace',required=True)
    parser.add_argument('--before-switch',required=True,metavar='CURRENT_FRAMEWORK')
    args = parser.parse_args(argv)
    try:
        result = _inspect_install(Path(args.workspace).resolve(strict=True),
                                  Path(args.before_switch).resolve(strict=True),ROOT,installation)
    except (ValueError,OSError,TypeError,KeyError,AttributeError) as error:
        result = dict(ok=False,applied=False,read_only=True,switch_authorized=False,write_authorized=False,
                      error=str(error),next_steps=['保留原安装，核对清单和版本后重新预检。'])
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return 0 if result['ok'] else 2


def before_switch(workspace, source, *, framework=ROOT):
    """Compare a still-active tree to an independent candidate. Never change Git or grant adoption."""
    plan = relocate(workspace, source, framework=framework)
    manifest = inside(Path(workspace).resolve(), '.autoresearch/layout-manifest.json').read_bytes()
    if digest(manifest) != plan['manifest_sha256']:
        raise ValueError('切换预检期间清单变化')
    baseline = json.loads(manifest).get('reference_sha256')
    current = {k: pair[0] for k, pair in plan['link_target_digests'].items()}
    state = ('baseline_unknown' if not isinstance(baseline, dict) or not baseline
             else 'unchanged' if current == baseline else 'source_drift')
    return dict(operation='before_switch', applied=False, switch_authorized=False,
                ok=plan['ok'] and state == 'unchanged', reference_status=state,
                source=str(source), candidate=str(framework), conflicts=plan['conflicts'],
                reference_review=plan['reference_review'], blocked_references=plan['blocked_references'],
                link_target_digests=plan['link_target_digests'])


def main(argv=None, *, verify_decision=None, authorize=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', required=True)
    parser.add_argument('--apply', action='store_true', help='仅在用户逐项确认行为且允许写入后使用。参数本身不是授权。')
    parser.add_argument('--install-entry', action='store_true', help='保留本地根入口原字节，只追加唯一行为指引链接')
    parser.add_argument('--before-switch', help='从独立候选目录检查当前框架目录。只读，不执行版本切换。')
    parser.add_argument('--relocate-from',help='只迁移登记的框架链接，默认预览')
    parser.add_argument('--plan-sha256',help='执行迁移时必须提供预览摘要，不代替授权')
    parser.add_argument('--rollback',action='store_true')
    args = parser.parse_args(argv)
    if args.before_switch is not None and (not args.before_switch or args.apply or args.install_entry or args.rollback or args.relocate_from is not None or args.plan_sha256):
        parser.error('--before-switch 只能独立预览')
    if args.relocate_from=='' or sum(map(bool,(args.relocate_from,args.rollback,args.install_entry)))>1 or (args.plan_sha256 and not args.relocate_from):
        parser.error('操作互斥，计划摘要仅供迁移使用')
    try:
        if args.before_switch is not None:
            result = before_switch(args.workspace, args.before_switch)
        elif args.relocate_from is not None:
            result=relocate(args.workspace,args.relocate_from,apply=args.apply,expected=args.plan_sha256,
                            verify_decision=verify_decision,authorize=authorize)
        elif args.rollback:
            result=rollback(args.workspace,apply=args.apply)
        else:
            result = upgrade(args.workspace, apply=args.apply, install_entry=args.install_entry)
    except (ValueError, OSError, KeyError, TypeError) as error:
        print(json.dumps({'ok': False, 'error': str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result['ok'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
