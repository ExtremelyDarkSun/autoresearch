# GENERATED-BY: portable extraction / repository bootstrap, 2026-11-09 +08:00
# LAST-EDIT: portable framework synchronization, 2026-11-09
# PURPOSE: Portable project entrypoint or verification.
# ORIGIN: none
# CUMULATIVE-DELTA: 2026-11-09 同步研究判据、三态审计、小修、完整读取及研究报告规则。
"""Complete instruction bundles: measure first, then verify captured host input."""
from __future__ import annotations
import hashlib
import re
from pathlib import Path
from .profiles import load_profile, validate_profile, required_instructions


def _reading_scope(entry, label):
    """按机器清单规范取读取形态：默认整份；只有显式 `scope=tail_lines` 才是末尾 N 行例外。

    ⛔ 与 `topic_admission._parse_schema1` 同口径：缺 scope / null / 未知值 / 坏 tail 一律拒，
    ⛔ 不把缺省或 anchor 当截选许可。
    """
    scope = entry.get('scope')
    tail = entry.get('tail_lines')
    if tail is not None:
        if scope != 'tail_lines':
            raise ValueError(f'{label}: tail_lines 只允许用于显式 scope=tail_lines 的例外')
        if type(tail) is not int or tail <= 0:
            raise ValueError(f'{label}: tail_lines 必须是正整数')
        return False, tail
    if scope != 'full_document':
        raise ValueError(f'{label}: 必读条目必须显式 scope=full_document（或 tail_lines 例外）')
    return True, None


def _topic_scoped_path(value, label):
    """`{topic}` ⇒ 返回 True（交给具体接手解析）；未知占位符 ⇒ 拒；其余 False。"""
    if '{' not in value:
        return False
    remaining = value.replace('{topic}', '')
    if '{' in remaining or '}' in remaining:
        raise ValueError(f'{label}: 含未知占位符，只支持 {{topic}}')
    return True


def instruction_manifest(repo_root, profile_path):
    """测量**通用**指令包（不绑定具体专题）。

    与专题的接口：`reading_required.json` 里带 `{topic}` 的义务（专题目标/现状）**不在这里
    假装读过**——它们进入 `deferred`，并声明「须按具体专题解析」；本通用包既不生成字面
    `{topic}` 路径，也不编造目标正文。其它条目按清单形态读（默认整份；显式 `tail_lines`
    只取末尾 N 行，⛔ 不悄悄升格成全文）。
    """
    root = Path(repo_root).resolve()
    profile = load_profile(profile_path)
    errors = validate_profile(profile)
    if errors:
        raise ValueError('; '.join(errors))
    import json
    reading_path = root / 'kernel' / 'contracts' / 'reading_required.json'
    reading = json.loads(reading_path.read_text(encoding='utf-8-sig'))
    # 静态包输入（根入口 + 内核指令 + 契约正文 + 机读清单本身）：原语义是**全部整份进包**，
    # 不能因为它们在 reading_required 里也有条目就被去重掉。
    static_paths = [root / 'AGENTS.md']
    static_paths += sorted((root / 'kernel' / 'instructions').glob('*.md'))
    static_paths += sorted((root / 'kernel' / 'contracts').glob('*.md'))
    static_paths.append(reading_path)
    specs, order = {}, []
    for candidate in static_paths:
        path = candidate.resolve()
        if path not in specs:
            order.append(path)
            specs[path] = {'scope': 'full_document', 'tail_lines': None, 'content': None}
    deferred = []
    for index, entry in enumerate(reading.get('entries', [])):
        if not isinstance(entry, dict) or not isinstance(entry.get('path'), str) or not entry['path'].strip():
            raise ValueError('reading_required entry must contain a nonempty path')
        label = 'reading_required entries[%s]' % (entry.get('id') or index)
        full, tail_lines = _reading_scope(entry, label)
        raw_path = entry['path']
        if _topic_scoped_path(raw_path, label):
            deferred.append({'id': entry.get('id'), 'path': raw_path, 'scope': entry.get('scope'),
                             'tail_lines': tail_lines, 'why': entry.get('why'),
                             'requires_topic': True,
                             'reason': '专题专属义务：须按具体专题 id 解析后才能读取'})
            continue
        candidate = (root / raw_path).resolve()
        if not candidate.is_relative_to(root):
            raise ValueError('kernel reading path escapes the repository')
        content = candidate.read_text(encoding='utf-8-sig')
        if entry.get('anchor') and entry['anchor'] not in content:
            raise ValueError('missing reading anchor: ' + raw_path + ' ' + entry['anchor'])
        spec = {'scope': 'full_document' if full else 'tail_lines', 'tail_lines': tail_lines,
                'content': None if full else _tail(content, tail_lines)}
        # 优先级：清单里**显式**的 tail 例外覆盖静态全量默认（⛔ 不被「先来的 full spec」去重成全文）；
        # 其余重复路径保持先到者（静态包在前）。
        if candidate in specs:
            if not full:
                specs[candidate] = spec
        else:
            order.append(candidate)
            specs[candidate] = spec
    for relative in profile.get('instructions', {}).get('required', []):
        path = (Path(profile['_profile_dir']) / relative).resolve()
        if path not in specs:
            order.append(path)
            specs[path] = {'scope': 'full_document', 'tail_lines': None, 'content': None}
    unique, documents = set(), []
    for path in order:
        if path in unique:
            continue
        unique.add(path)
        spec = specs[path]
        raw = path.read_bytes()
        text = spec['content'] if spec['content'] is not None else raw.decode('utf-8-sig')
        label = path.relative_to(root).as_posix() if path.is_relative_to(root) else str(path)
        document = {'source': label, 'sha256': hashlib.sha256(
            text.encode('utf-8') if spec['content'] is not None else raw).hexdigest(),
                    'bytes': len(text.encode('utf-8') if spec['content'] is not None else raw),
                    'utf16_chars': len(text.encode('utf-16-le')) // 2,
                    'content': text, 'scope': spec['scope']}
        if spec['tail_lines'] is not None:
            document['tail_lines'] = spec['tail_lines']
        documents.append(document)
    total = sum(d['bytes'] for d in documents)
    result = {'format': 1, 'profile': profile['id'], 'documents': documents,
              'source_bytes': total, 'largest_source_bytes': max((d['bytes'] for d in documents), default=0)}
    bundle = render_bundle(result)
    result['bundle_bytes'] = len(bundle.encode('utf-8'))
    result['suggested_max_bytes'] = result['bundle_bytes'] + max(16384, result['bundle_bytes'] // 4)
    result['note'] = 'This is a measured bundle plus headroom; verify actual host input after installing it.'
    result['deferred'] = deferred
    result['deferred_note'] = ('本通用包未包含这些专题专属义务，也不主张它们已被注入；'
                               '接手具体专题时按该专题 id 解析后再读。')
    return result


def _tail(text, tail_lines):
    """末尾 N 行（与 reading 证据的 tail 区间同义）；短文件即整份。"""
    lines = text.splitlines()
    selected = lines[-tail_lines:] if tail_lines < len(lines) else lines
    return '\n'.join(selected) + ('\n' if text.endswith('\n') else '')


def render_bundle(manifest):
    return '\n\n'.join(f"<!-- REQUIRED-SOURCE: {d['source']} SHA256: {d['sha256']} -->\n{d['content']}" for d in manifest['documents']) + '\n'


def public_manifest(manifest):
    return {k: ([{a: b for a, b in d.items() if a != 'content'} for d in v] if k == 'documents' else v)
            for k, v in manifest.items()}


def verify_injection(manifest, captured):
    text = captured.decode('utf-8-sig') if isinstance(captured, bytes) else captured
    text = text.replace('\r\n', '\n')
    missing = [d['source'] for d in manifest['documents'] if d['content'].replace('\r\n', '\n').strip() not in text]
    omission_lines = re.findall(r'(?im)^Workspace instruction budget[^\n]*\bomitted\b[^\n]*', text)
    deferred = [item.get('id') for item in manifest.get('deferred') or []]
    return {'complete': not missing and not omission_lines, 'missing': missing,
            'omission_lines': omission_lines, 'checked_sources': len(manifest['documents']),
            'deferred_pending': deferred, 'complete_includes_deferred': False,
            'scope': 'Checks the supplied captured text only; does not authenticate its host provenance.',
            'deferred_note': ('complete 只覆盖本包已包含的文档；deferred_pending 里的专题专属义务'
                              '没被检查，也⛔ 不代表已注入。') if deferred else ''}
