# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-24 工作区内框架维护入口。此前：2026-12-16
# PURPOSE: 更新已有工作区的受管规则，保留本地修改和研究文件；只读预览或仅回退最近一次新版成功同步。
# ORIGIN: project_layout._plan / _render，复用安装时的确定性路径改写和布局清单。
# CUMULATIVE-DELTA: 允许经清单核验的直属 framework 源码目录，角色与部署授权不变。此前：2026-12-16 增加受限回退、改前/改后哈希回执、严格路径校验、单件原子写与失败恢复；升级前向写入也逐件记录并可逆序恢复，缺失的已登记受管项与非文件目标先报冲突，保留入口显式保留例外；保留原升级界面。
"""Upgrade managed instructions only. Never installs Host plugins or changes topic state."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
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
    if rel.parts and rel.parts[0].casefold() == 'framework' and (root / 'framework' / 'research.py').is_file():
        raise ValueError('工作区受管文件不能覆盖内嵌框架源码：' + relative)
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


def upgrade(workspace, *, framework=ROOT, apply=False, install_entry=False):
    root, repo = Path(workspace).resolve(), Path(framework).resolve()
    manifest_path = inside(root, '.autoresearch/layout-manifest.json')
    original_manifest = manifest_path.read_bytes()
    manifest, existing = _load_manifest(original_manifest, root)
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
    if conflicts or not apply or not changes:
        return result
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
    _, before_files = _load_manifest(before_manifest, root)
    entries = receipt.get('entries')
    if not isinstance(entries, list) or not entries:
        raise ValueError('回执缺少有效的逐文件条目。')
    normalized, seen = [], set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError('回执条目格式非法。')
        rel = entry.get('path')
        if not isinstance(rel, str) or not allowed(rel):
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
        backup_data[rel] = data

    conflicts, seen_conflicts = [], set()

    def conflict(rel):
        if rel not in seen_conflicts:
            seen_conflicts.add(rel)
            conflicts.append(rel)

    # 原清单中未参与最近同步的受管文件也必须仍与清单一致，被删也算冲突。
    for rel, record in before_files.items():
        if rel in seen or not allowed(rel):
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


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', required=True)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--install-entry', action='store_true', help='保留本地根入口原字节，只追加唯一行为指引链接')
    args = parser.parse_args(argv)
    try:
        result = upgrade(args.workspace, apply=args.apply, install_entry=args.install_entry)
    except (ValueError, OSError, KeyError, TypeError) as error:
        print(json.dumps({'ok': False, 'error': str(error)}, ensure_ascii=False))
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result['ok'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
