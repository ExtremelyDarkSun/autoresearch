"""Read-only DSH v4 session tree usage. Requires Python 3.10+ and zstandard."""
import argparse
import io
import json
import os
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import zstandard

ID = re.compile(r'(?:session-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')
NAME = 'session.v4.jsonl.zstd'
KEYS = ('inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens')


def stamp(s):
    t = datetime.fromisoformat(s.replace('Z', '+00:00'))
    if t.tzinfo is None:
        raise ValueError('include timezone')
    return int(t.timestamp() * 1000)


def iso(ms):
    return datetime.fromtimestamp(ms/1000, timezone.utc).isoformat()


def stream(path):
    with path.open('rb') as f, io.BufferedReader(zstandard.ZstdDecompressor().stream_reader(f, read_across_frames=True)) as src:
        for line in src:
            if not line.endswith(b'\n'):
                raise ValueError('incomplete record')
            yield line


def header(path):
    if path.resolve() != path or not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError('unsafe path')
    data = json.loads(next(stream(path)))
    if data['id'] != path.parent.name:
        raise ValueError('identity mismatch')
    return data


def samples(events):
    # Same turn/step replaces the preceding usage, except across explicit retries.
    rows, last, missing = [], None, set()
    for e in events:
        kind, d = e['type'], e['data']
        key = (d['turn'], d['step'])
        if kind == 'llm/retry-started':
            if last == key:
                last = None
            continue
        u = d.get('usage') if kind == 'assistant/message' else None
        if u is None:
            for part in reversed(d.get('stream') or []):
                chunk = part.get('chunk', part)
                if chunk.get('type') == 'usage':
                    u = chunk.get('usage')
                    break
        if u is None:
            if key != last:
                missing.add(key)
            continue
        missing.discard(key)
        values = tuple(u[k] if i < 2 else u.get(k, 0) for i, k in enumerate(KEYS))
        if not all(type(x) is int and x >= 0 for x in values):
            raise ValueError('invalid usage')
        row = (e['time'], e['seq'], values)
        if last == key:
            if rows[-1][2] != values:
                rows[-1] = row
        else:
            rows.append(row)
        last = key
    return rows, len(missing)


def report(home, sid, start=None, end=None, detail=False):
    if not ID.fullmatch(sid) or (start is not None and end is not None and start >= end):
        raise ValueError('invalid session ID or time range')
    paths = list((home/'sessions').glob('*/'+sid+'/'+NAME))
    if len(paths) != 1:
        raise ValueError('session missing or ambiguous')
    root = paths[0]
    head = header(root)
    lo = max(head['createdAt'], start if start is not None else head['createdAt'])
    files, children, warnings = {sid: root}, defaultdict(list), []
    for path in root.parents[1].glob('*/'+NAME):
        if path == root:
            continue
        try:
            h = header(path)
            parent = h.get('parentSession')
            if parent:
                children[parent].append(h['id'])
                files[h['id']] = path
        except (OSError, ValueError, KeyError, TypeError, StopIteration, zstandard.ZstdError):
            warnings.append('unreadable sibling header; tree may be incomplete')
    queue, seen, agents, times = [(sid, None)], set(), [], []
    for ident, parent in queue:
        if ident in seen:
            raise ValueError('cycle or duplicate session')
        seen.add(ident)
        queue.extend((child, ident) for child in sorted(children[ident]))
        p = files[ident]
        try:
            meta = header(p)
            if parent and meta.get('parentSession') != parent:
                raise ValueError('parent changed')
            if meta.get('isSeeded') or meta.get('inheritedEventCount'):
                warnings.append(ident+': inherited history; verify attribution before comparison')
            data = (json.loads(l) for l in stream(p) if any(k in l[:125] for k in (b'"assistant/message"', b'"assistant/attempt"', b'"llm/retry-started"')))
            rows, missing = samples(e for e in data if e['type'] in ('assistant/message','assistant/attempt','llm/retry-started'))
        except (OSError, ValueError, KeyError, TypeError, StopIteration, zstandard.ZstdError):
            if not parent:
                raise
            warnings.append(ident+': unreadable child usage')
            continue
        if missing:
            warnings.append(ident+': usage missing for some steps in source')
        rows = [r for r in rows if r[0] >= lo and (end is None or r[0] < end)]
        times.extend(t for t, _, _ in rows)
        counts = {k: sum(r[2][i] for r in rows) for i, k in enumerate(KEYS)}
        agent = dict(id=ident, parent=parent, tokens=sum(counts.values()), requests=len(rows), buckets=counts)
        if detail:
            agent['settlements'] = [dict(seq=n, utc=iso(t), tokens=sum(v)) for t,n,v in rows]
        agents.append(agent)
    total = sum(a['tokens'] for a in agents)
    for a in agents:
        a['sharePct'] = round(100*a['tokens']/total, 2) if total else None
    hi = end if end is not None else max(times, default=lo)
    hours = (hi-lo)/3600000
    return dict(scope='same DSH project, linked descendants only', startUTC=iso(lo), endUTC=iso(hi) if times else None,
                totalTokens=total if times else None, tokensPerHour=round(total/hours, 2) if times and hours>0 else None,
                agents=agents, warnings=sorted(set(warnings)), attribution='requires evidence; cache hits are not research outcomes')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('session')
    p.add_argument('--since', type=stamp)
    p.add_argument('--until', type=stamp)
    p.add_argument('--detail', action='store_true', help='include per-attempt time, sequence and tokens only')
    a = p.parse_args()
    home = Path(os.environ.get('DSH_HOME') or Path.home()/'.dsh').expanduser().absolute()
    try:
        r = report(home, a.session, a.since, a.until, a.detail)
    except (OSError, ValueError, KeyError, TypeError, StopIteration, zstandard.ZstdError) as exc:
        p.error('cannot verify requested DSH log: '+type(exc).__name__)
    print(json.dumps(r, ensure_ascii=True))


if __name__ == '__main__':
    main()
