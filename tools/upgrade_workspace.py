# GENERATED-BY: framework behavior alignment
# LAST-EDIT: 2026-12-16 人工确认研究行为版本。此前： 2026-12-13
# PURPOSE: 更新已有工作区的受管规则，保留本地修改和研究文件。
# ORIGIN: project_layout._plan / _render，复用安装时的确定性路径改写。
# CUMULATIVE-DELTA: 增加逐项确认与本地配置保护。此前： 首版。默认只读。显式 apply 后备份旧字节，拒绝冲突与路径越界。
"""Upgrade managed instructions only. Never installs Host plugins or changes topic state."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from kernel.autoresearch import project_layout as layout

FRAMEWORK = 'AutoDL实验/框架/'
ENTRY = 'AGENTS.md'
POINTER = '\n\n<!-- behavior-alignment-entry:v1 -->\n开始或恢复持续研究时，整份读取[研究推进入口](<AutoDL实验/框架/instructions/behavior_alignment.md>)。\n'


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


def upgrade(workspace, *, framework=ROOT, apply=False, install_entry=False):
    root, repo = Path(workspace).resolve(), Path(framework).resolve()
    manifest_path = inside(root, '.autoresearch/layout-manifest.json')
    original_manifest = manifest_path.read_bytes()
    manifest = json.loads(original_manifest)
    if manifest.get('format') != 1 or manifest.get('profile') != 'agent-harness':
        raise ValueError('只支持 format=1 的 agent-harness 工作区，不猜布局。')
    existing = {}
    for entry in manifest['files']:
        rel = entry['path']
        inside(root, rel)
        if rel in existing:
            raise ValueError('清单路径重复：' + rel)
        existing[rel] = entry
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
        old = path.read_bytes() if path.is_file() else None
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
        previous = existing.get(rel)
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
    if conflicts or not apply or not changes:
        return result
    # CAS 再核一次全部改前字节。检测到并发写则整批拒绝。
    if manifest_path.read_bytes() != original_manifest:
        raise ValueError('清单在规划后变化，拒绝写入。')
    for rel, old, *_ in changes:
        path = inside(root, rel)
        now = path.read_bytes() if path.is_file() else None
        if now != old:
            raise ValueError('文件在规划后变化：' + rel)
    transaction = uuid.uuid4().hex
    backup = inside(root, '.autoresearch/upgrades/' + transaction)
    backup.mkdir(parents=True, exist_ok=False)
    (backup / 'layout-manifest.before.json').write_bytes(original_manifest)
    for rel, old, *_ in changes:
        if old is not None:
            target = backup / 'before' / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(old)
            if target.read_bytes() != old:
                raise OSError('备份核验失败：' + rel)
    # 不更新旧统计来假装重新测量。升级内容由此次回执逐文件描述。
    for rel, old, data, record in changes:
        path = inside(root, rel)
        current = path.read_bytes() if path.is_file() else None
        if current != old:
            raise ValueError('写入前文件变化：' + rel)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        if path.read_bytes() != data:
            raise OSError('写入核验失败：' + rel)
        existing[rel] = record
    manifest['files'] = list(existing.values())
    manifest['framework_root'] = str(repo)
    manifest['last_upgrade'] = {'transaction': transaction, 'changed': result['changes'],
                                'host_loaded': 'unverified', 'measurement': 'previous-installation-not-remeasured'}
    if manifest_path.read_bytes() != original_manifest:
        raise ValueError('写清单前发现并发变化。改前件已保留。')
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    result.update(applied=True, backup=str(backup),
                  files=[{'path': rel, 'sha256': digest(data)} for rel, _, data, _ in changes])
    (backup / 'receipt.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', required=True)
    parser.add_argument('--apply', action='store_true', help='仅在用户逐项确认行为且允许写入后使用。参数本身不是授权。')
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
