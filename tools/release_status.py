# GENERATED-BY: framework integration
# LAST-EDIT: 2026-12-17 对联网 Git 查询实施整棵进程树的限时。此前：2026-12-17 查询本地模块图及缓存边界。此前：2026-12-17 区分依赖加载源、磁盘与未知状态。此前：2026-12-17 配置字段三方对照，不输出用户设置。此前：2026-12-17 区分入口指纹与运行证据。此前：2026-12-17
# PURPOSE: Compare official main, development and managed rules without a research runtime.
# ORIGIN: existing manifest, Git and upgrade preflight APIs
# CUMULATIVE-DELTA: 隔离远端子进程与管道。此前：区分加载、解析和缓存命中。此前：区分依赖加载源、磁盘与未知状态。此前：配置字段三方对照，不输出用户设置。此前：增加只读版本核验，不将历史快照视为在线状态。此前：read-only baseline; unknown runtime evidence is not success.
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = 'https://github.com/ExtremelyDarkSun/autoresearch.git'
MAIN = 'refs/heads/main'
COMPONENTS = ('plan-author', 'status-review', 'communication', 'tool-catalog',
              'framework-repair', 'work-round', 'goal-observer', 'self-repair')


def _remote_output(cmd, env, timeout=15):
    """Bound the remote helper tree, including inherited stdout after Git exits."""
    import time
    deadline = time.monotonic() + timeout
    proc = job = None
    try:
        if os.name == 'nt':
            import ctypes as ct
            from ctypes import wintypes as wt
            api = ct.WinDLL('kernel32', use_last_error=True)
            for name, result, args in (
                ('CreateJobObjectW',wt.HANDLE,(ct.c_void_p,wt.LPCWSTR)),
                ('AssignProcessToJobObject',wt.BOOL,(wt.HANDLE,wt.HANDLE)),
                ('TerminateJobObject',wt.BOOL,(wt.HANDLE,wt.UINT)),
                ('CloseHandle',wt.BOOL,(wt.HANDLE,))):
                fn = getattr(api,name)
                fn.argtypes,fn.restype = args,result
            job = api.CreateJobObjectW(None,None)
            if not job:
                return None
            # No Git process can start until this private worker belongs to our job.
            worker = ('import subprocess as s,sys; '
                      'sys.exit(s.call(sys.argv[1:],stdin=s.DEVNULL) '
                      'if sys.stdin.buffer.read(1)==b"1" else 125)')
            proc = subprocess.Popen([sys.executable,'-I','-S','-B','-c',worker,*cmd],env=env,
                                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
            if not api.AssignProcessToJobObject(job,proc._handle):
                return None
            gate = b'1'
        else:
            import signal
            proc = subprocess.Popen(cmd,env=env,start_new_session=True,stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
            gate = None
        remaining = deadline-time.monotonic()
        if remaining <= 0:
            return None
        output,_ = proc.communicate(gate,timeout=remaining)
        return output if proc.returncode==0 else None
    except (OSError,subprocess.SubprocessError):
        return None
    finally:
        if job:
            api.TerminateJobObject(job,124)
            api.CloseHandle(job)
        elif proc is not None and os.name != 'nt':
            try:
                os.killpg(proc.pid,signal.SIGKILL)
            except ProcessLookupError:
                pass
        if proc is not None:
            # Never retry communicate() without a deadline: a descendant may own the pipe.
            try:
                if proc.poll() is None:
                    proc.kill()
                proc.wait(timeout=0.5)
            except (OSError,subprocess.TimeoutExpired):
                pass
            if proc.stdin is not None:
                proc.stdin.close()
            if proc.stdout is not None and not getattr(proc,'stdout_thread',None):
                proc.stdout.close()


def git(root, *args):
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith('GIT_')}
    env.update(GIT_TERMINAL_PROMPT='0', GIT_OPTIONAL_LOCKS='0', GIT_NO_LAZY_FETCH='1')
    cmd = ['git', '-C', str(root), '-c', 'core.fsmonitor=false', *args]
    if args and args[0]=='ls-remote':
        return _remote_output(cmd,env)
    try:
        return subprocess.check_output(cmd,
            stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env, timeout=15)
    except (OSError, subprocess.SubprocessError):
        return None


def source(root, online):
    def text(*args):
        value = git(root, *args)
        return None if value is None else value.decode('utf8', 'replace').strip()
    status = git(root, 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all')
    local = dict(head=text('rev-parse', '--verify', 'HEAD'), branch=text('branch', '--show-current'),
                 changes=None if status is None else [x.decode('utf8','replace') for x in status.split(b'\0') if x])
    report = dict(repository=PUBLIC, ref=MAIN, main=None, local=local, state='offline', delta=None)
    if not online:
        return report
    raw = text('ls-remote', '--refs', PUBLIC, MAIN)
    if not raw or not re.fullmatch('[0-9a-f]{40}\trefs/heads/main', raw):
        return dict(report, state='main_unavailable')
    oid = report['main'] = raw.split()[0]
    counts = text('rev-list', '--left-right', '--count', oid+'...HEAD')
    changed = git(root, 'diff', '--no-ext-diff', '--no-textconv', '--name-only', '-z', oid, '--')
    if not counts or changed is None or status is None or text('rev-parse','--is-shallow-repository')!='false':
        return dict(report, state='comparison_unavailable')
    behind, ahead = map(int, counts.split())
    paths = [x.decode('utf8','replace') for x in changed.split(b'\0') if x]
    candidates = text('log', '--format=%H', oid+'..HEAD')
    report.update(state='compared',delta=dict(main_only=behind, local_only=ahead, changed_paths=paths,
        local_commits=None if candidates is None else candidates.splitlines(),
        same_checkout=local['head']==oid and not status and not paths))
    return report


def read(root, rel):
    if not isinstance(rel,str) or any(not x or x in ('.','..') or ':' in x or '\\' in x or x.rstrip(' .')!=x for x in rel.split('/')):
        raise ValueError('unsafe path')
    p = root
    for part in rel.split('/'):
        p = p / part
        if p.is_symlink() or getattr(p,'is_junction',lambda:False)():
            raise ValueError('linked path')
    if not p.is_file() or p.stat().st_nlink!=1 or p.stat().st_size>16_000_000:
        raise ValueError('not an independent regular file')
    return p.read_bytes()


def sha(raw):
    return hashlib.sha256(raw).hexdigest() if raw is not None else None


def profile_fields(base, local, candidate):
    """Compare values locally. Never return private keys, values, or TOML diagnostics."""
    if base is None or candidate is None:
        return {'state':'baseline_unavailable' if base is None else 'candidate_unavailable'}
    try:
        import tomllib
        versions=[tomllib.loads(raw.decode('utf8')) for raw in (base,local,candidate)]
    except ImportError:
        return {'state':'toml_unavailable'}
    except (ValueError,RecursionError,OverflowError):
        return {'state':'invalid_toml'}
    public=set('id version name description evaluation.command evaluation.configured evaluation.result_file evaluation.trace_dir evaluation.result_schema_version instructions.required trace.tool_names trace.read_tools trace.edit_tools trace.command_tools workspace.allowed_roots workspace.forbidden_path_patterns workspace.ignore_paths leak.sensitive_fragments leak.include_observations schema.tasklist schema.results schema.trace schema.tasklist_example schema.results_example schema.trace_example'.split())
    missing=object()
    def typed(v):
        if isinstance(v,dict):
            return ('table',tuple((k,typed(v[k])) for k in sorted(v)))
        if isinstance(v,list):
            return ('array',tuple(map(typed,v)))
        return (type(v),repr(v))
    changes=[]
    def visit(path,a,b,c):
        if all(isinstance(v,dict) for v in (a,b,c)):
            for k in sorted(set(a)|set(b)|set(c)):
                visit((*path,k),a.get(k,missing),b.get(k,missing),c.get(k,missing))
            return
        # Deletion or replacing a whole table is one change, never an implicit merge.
        x,y,z=map(typed,(a,b,c))
        if x==y==z:
            return
        state=('same_change' if y==z else 'default_changed' if x==y else
               'local_override' if x==z else 'conflict')
        field='.'.join(path)
        changes.append(dict(field=field if field in public and all('.' not in k for k in path) else '<private>',
                            state=state,local_deleted=b is missing,default_deleted=c is missing))
    try:
        visit((),*versions)
    except RecursionError:
        return {'state':'invalid_toml'}
    return dict(state='compared',conflict_count=sum(c['state']=='conflict' for c in changes),changes=changes)


def inventory(ws, root, main):
    raw = read(ws, '.autoresearch/layout-manifest.json')
    m = json.loads(raw)
    if m['format']!=1 or m['profile']!='agent-harness' or not isinstance(m['files'],list):
        raise ValueError('unsupported manifest')
    rows, seen = [], set()
    for f in m['files']:
        rel = f['path']
        if rel.casefold() in seen:
            raise ValueError('duplicate target')
        seen.add(rel.casefold())
        if rel in ('AGENTS.md','RULES.md'):
            src = 'project/'+rel
        elif rel.startswith(('AutoDL实验/框架/contracts/','AutoDL实验/框架/instructions/')):
            src = 'kernel/'+rel.split('/',2)[2]
        elif rel.startswith('Kaggle平台/config/agent-harness/'):
            src = 'profiles/'+rel.split('/',2)[2]
        else:
            continue
        if any(x in ('..','.') or not x or ':' in x or '\\' in x for x in src.split('/')) or f['source']!=src or not all(re.fullmatch('[a-f0-9]{64}',f[k]) for k in ('sha256','source_sha256')):
            raise ValueError('invalid provenance')
        local_bytes = read(ws,rel)
        actual = sha(local_bytes)
        try:
            dev_bytes = read(root,src)
            dev = sha(dev_bytes)
        except (ValueError,OSError):
            dev_bytes = dev = None
        official_bytes = git(root,'cat-file','blob',main+':'+src) if main else None
        official = sha(official_bytes)
        local_edit = actual!=f['sha256']
        def classify(candidate):
            if not candidate:
                return 'unknown'
            if not f.get('rewritten',True) and candidate==actual:
                return 'identical_bytes'
            if candidate==f['source_sha256']:
                return 'local_override' if local_edit else 'source_unchanged'
            return 'possible_conflict' if local_edit else 'upstream_change'
        rows.append(dict(path=rel, source=src, registered=f['sha256'], actual=actual, local_edit=local_edit,
                         registered_source=f['source_sha256'], main_source=official, dev_source=dev,
                         vs_main=classify(official),vs_dev=classify(dev)))
        if src=='profiles/agent-harness/profile.toml':
            # A commit label alone is not a baseline. Require exact original installed bytes.
            origin=(m.get('framework_git') or {}).get('commit')
            base=None
            if f.get('rewritten') is False and f['sha256']==f['source_sha256']:
                for raw_candidate in (local_bytes,official_bytes,dev_bytes):
                    if sha(raw_candidate)==f['sha256']:
                        base=raw_candidate
                        break
                if base is None and isinstance(origin,str) and re.fullmatch('[a-f0-9]{40}',origin):
                    historical=git(root,'cat-file','blob',origin+':'+src)
                    if sha(historical)==f['sha256']:
                        base=historical
            rows[-1]['profile_fields']={'vs_main':profile_fields(base,local_bytes,official_bytes),
                                        'vs_dev':profile_fields(base,local_bytes,dev_bytes)}
    if not rows or 'agents.md' not in seen:
        raise ValueError('missing managed rules')
    baseline = m.get('framework_git') or {}
    return dict(manifest_sha256=sha(raw), recorded_commit=baseline.get('commit'),
                last_transaction=(m.get('last_upgrade') or {}).get('transaction'),files=rows)


def preview(ws):
    # Always run only the checker distribution's own trusted preview, never code from --root.
    sys.path.insert(0, str(ROOT))
    from tools.upgrade_workspace import upgrade, rollback
    out = {}
    for fn in (upgrade,rollback):
        try:
            result = fn(ws,apply=False)
            out[fn.__name__] = {k:result[k] for k in ('ok','applied','conflicts','changes','transaction') if k in result}
        except (ValueError,OSError,KeyError,TypeError,AttributeError) as err:
            out[fn.__name__] = dict(ok=False, reason=type(err).__name__)
    return out


TOOLS = ('propose_experiment_plan','request_plan_audit','submit_topic_report','tool_catalog_gap',
         'tool_catalog_scaffold','work_round','workspace_framework_repair','workspace_plugins')


ENTRY_PATHS = {k: 'kernel/hosts/dsh/plugins/'+k+'/index.mjs' for k in
               ('workspace-host','plan-author','status-review','framework-repair','goal-observer')}
for key in ('work-round','tool-catalog','self-repair','communication'):
    ENTRY_PATHS[key]='kernel/adapters/dsh-source/dsh-'+key+'/index.'+('js' if key in ('tool-catalog','communication') else 'mjs')


def entry_hashes(root):
    hashes={}
    for key,rel in ENTRY_PATHS.items():
        try:
            hashes[key]=sha(read(root,rel))
        except (OSError,ValueError):
            hashes[key]=None
    return hashes


DEPENDENCIES = ('plugins/workspace-host/switches.mjs','plugins/workspace-host/controls.mjs',
                'plugins/plan-author/prompt.mjs','plugins/plan-author/result.mjs','tools/topic-binding.mjs')


def dependency_status(root, evidence=None):
    modules = {}
    if evidence is not None:
        if (evidence.get('scope')!='selected-esm-load-source/v1' or evidence.get('complete') is not False
                or set(evidence['modules'])!=set(DEPENDENCIES)):
            raise ValueError('dependency scope mismatch')
    for name in DEPENDENCIES:
        try:
            disk=sha(read(root,'kernel/hosts/dsh/'+name))
        except (ValueError,OSError):
            disk=None
        loaded=original=None
        state='unknown'
        if evidence is not None:
            record=evidence['modules'][name]
            loaded,original=record['loader_source_sha256'],record['disk_sha256']
            if any(v is not None and not re.fullmatch('[0-9a-f]{64}',v) for v in (loaded,original)):
                raise ValueError('dependency digest invalid')
            if loaded and original:
                state='match' if loaded==original else 'drift'
            if record['state']!=state:
                raise ValueError('dependency comparison inconsistent')
        modules[name]=dict(disk_now=disk,observed_loader_source=loaded,disk_at_observation=original,
                           at_observation=state,observed_source_matches_disk_now=(loaded==disk if loaded and disk else None))
    return dict(modules=modules,complete=False,live_now=None)


def coverage_status(root, evidence=None):
    # Only the checker’s own manifest can select local paths. A saved packet cannot.
    names=json.loads(read(ROOT,'kernel/hosts/dsh/dependency-coverage.json'))
    allowed=set(names)
    wrapper='hosts/dsh/plugins/workspace-host/index.mjs'
    if not names or len(names)!=len(allowed) or wrapper not in allowed:
        raise ValueError('invalid local module inventory')
    nodes={}
    edges=[]
    unlisted=None
    reachable=set()
    if evidence is not None:
        nodes=evidence['modules']
        edges=evidence['edges']
        unlisted=evidence['unlisted']
        if (evidence['scope']!='workspace-local-esm/v1' or evidence['complete'] is not False
                or type(evidence['active']) is not bool or set(nodes)!=allowed
                or type(unlisted) is not int or unlisted<0 or not isinstance(edges,list)
                or len(edges)>len(names)**2):
            raise ValueError('invalid coverage scope')
        adjacency={name:set() for name in names}
        for u,v in edges:
            if u not in allowed or v not in allowed or v in adjacency[u]:
                raise ValueError('invalid dependency edge')
            adjacency[u].add(v)
        pending=[wrapper] if evidence['active'] else []
        while pending:
            name=pending.pop()
            if name not in reachable:
                reachable.add(name)
                pending.extend(adjacency[name])
        if any(u not in reachable for u,v in edges):
            raise ValueError('disconnected dependency edge')
    rows={}
    for name in names:
        path=name.partition('?')[0]
        try:
            current=sha(read(root,'kernel/'+path))
        except (OSError,ValueError):
            current=None
        source=prior=None
        state='unknown'
        if nodes:
            item=nodes[name]
            source,prior=item['loader_source_sha256'],item['disk_sha256']
            if (item['reached'] is not (name in reachable) or (source is not None and name not in reachable)
                    or any(v is not None and not re.fullmatch('[0-9a-f]{64}',v) for v in (source,prior))):
                raise ValueError('invalid coverage evidence')
            if source and prior:
                state='match' if source==prior else 'drift'
            if item['state']!=state:
                raise ValueError('inconsistent module state')
        rows[name]=dict(disk_now=current,observed_source=source,observed_disk=prior,at_observation=state,
                        observed_source_matches_disk_now=(source==current if source and current else None))
    return dict(state='unverified_historical_snapshot' if nodes else 'disk_only',live_now=None,
                complete=False,unlisted=unlisted,modules=rows,edge_count=len(edges),
                counts={s:sum(r['at_observation']==s for r in rows.values()) for s in ('match','drift','unknown')})


def compare_snapshot(snapshot,root,ws,sid):
    # A copied observation is never proof of current activation, authority, or model behavior.
    expected=set(ENTRY_PATHS)-{'goal-observer','self-repair'}
    if (snapshot.get('schema')!='workspace-host-release-observation/v1' or
            snapshot['observed_session_id']!=sid or snapshot['target_session']!=sid or
            Path(snapshot['project_root']).resolve()!=ws or Path(snapshot['framework_root']).resolve()!=root or
            snapshot['authorized'] is not False or snapshot['model_behavior_verified'] is not False or
            snapshot['read_only'] is not True or set(snapshot['fingerprints'])!=expected or
            sorted(snapshot['components'])!=sorted(expected-{'workspace-host'}) or
            sorted(snapshot['tool_names'])!=sorted(TOOLS)):
        raise ValueError('scope mismatch')
    disk=entry_hashes(root)
    entries={}
    for key,item in snapshot['fingerprints'].items():
        if not all(re.fullmatch('[0-9a-f]{64}',item[k]) for k in ('memory_apply_sha256','disk_entry_sha256')):
            raise ValueError('invalid digest')
        if not all(isinstance(item[k],bool) for k in ('disk_contains_apply','enabled')):
            raise ValueError('invalid flag')
        entries[key]={k:item[k] for k in ('memory_apply_sha256','disk_entry_sha256','disk_contains_apply','enabled')}
        entries[key]['same_entry_on_disk_now']=None if not disk[key] else disk[key]==item['disk_entry_sha256']
    return dict(state='unverified_historical_snapshot',entries=entries,live_now=None,behavior_verified=None,
                dependencies=dependency_status(root,snapshot.get('dependencies')),
                coverage=coverage_status(root,snapshot.get('coverage')))


def header_status(stream):
    latest = None
    pending, seen = {}, set()
    calls={k:dict(attempts=0, paired_ok=0, paired_error=0) for k in TOOLS}
    for line in stream:
        if not any(t in line[:100] for t in (b'request/header',b'tool/call',b'tool/result')):
            continue
        obj = json.loads(line)
        data=obj.get('data',{})
        if obj.get('type')=='request/header':
            latest = obj
        elif obj.get('type')=='tool/call':
            name,ident=data.get('name'),data.get('callId')
            if name in calls:
                calls[name]['attempts']+=1
            if ident:
                if ident in seen:
                    raise ValueError('ambiguous tool call')
                seen.add(ident)
                if name in calls:
                    pending[ident]=name
        elif obj.get('type')=='tool/result':
            msg=data.get('message',{})
            name=pending.pop(msg.get('toolCallId'),None)
            if name and isinstance(msg.get('isError'),bool):
                calls[name]['paired_error' if msg['isError'] else 'paired_ok']+=1
    if latest is None:
        return {'state':'no_header','session_tool_events':calls}
    tools = latest['data']['header']['tools']
    if not isinstance(tools,list) or not all(isinstance(t.get('name'),str) for t in tools):
        raise ValueError('invalid tools')
    names = [t['name'] for t in tools]
    return dict(state='historical_header_only', seq=latest['seq'], timestamp_ms=latest['time'],
                total=len(names), session_tool_events=calls, companion_tool_counts={k:names.count(k) for k in TOOLS})


def session_status(ws,sid):
    import io
    import zstandard
    if not re.fullmatch(r'(?:session-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}',sid):
        raise ValueError('invalid session')
    home=Path.home()/'.dsh'
    proj=json.loads(read(home,'storages/session_projcache/sessions/'+sid+'.json'))
    identity=proj['record']['identity']
    if not Path(identity['cwd']).is_absolute() or Path(identity['cwd']).resolve()!=ws:
        raise ValueError('workspace mismatch')
    paths=list((home/'sessions').glob('*/'+sid+'/session.v4.jsonl.zstd'))
    if len(paths)!=1:
        raise ValueError('session not unique')
    path=paths[0]
    if path.resolve()!=path or not path.is_file() or path.stat().st_nlink!=1:
        raise ValueError('unsafe session')
    with path.open('rb') as f, io.BufferedReader(zstandard.ZstdDecompressor().stream_reader(f,read_across_frames=True)) as stream:
        return header_status(stream)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root', type=Path, default=ROOT)
    p.add_argument('--online',action='store_true',help='只读查询官方 GitHub main，不写入本地分支')
    p.add_argument('--workspace',type=Path)
    p.add_argument('--preview',action='store_true',help='调用当前维护工具自带的受管规则升级和回退预览')
    p.add_argument('--session',help='optional local DSH request header metadata; requires zstandard and --workspace')
    p.add_argument('--observation',type=Path,help='Compare a previous snapshot with disk; not a live host query')
    p.add_argument('--coverage',type=Path,help='Compare untrusted local ESM evidence with disk; no workspace or session required')
    args=p.parse_args()
    if args.observation and not args.session:
        p.error('observation requires workspace and session')
    if args.session and not args.workspace:
        p.error('session requires workspace')
    root=args.root.resolve(strict=True)
    if args.preview and (root!=ROOT or not args.workspace):
        p.error('preview requires own root and workspace')
    if not (root/'.git').exists():
        p.error('use a Git checkout root')
    result=source(root,args.online)
    result['entry_disk_sha256']=entry_hashes(root)
    result['dependencies']=dependency_status(root)
    try:
        packet=None
        if args.coverage:
            path=args.coverage.absolute()
            packet=json.loads(read(path.parent,path.name))
            if not isinstance(packet,dict):
                raise ValueError('expected a coverage object')
        result['coverage']=coverage_status(root,packet)
    except (ValueError,OSError,TypeError,KeyError,AttributeError):
        result['coverage']={'state':'rejected'}
    result['host']={k:dict(loaded_version=None,active=None,behavior_verified=None) for k in COMPONENTS}
    if args.workspace:
        ws=args.workspace.resolve()
        if args.observation:
            path=args.observation.absolute()
            try:
                snapshot=json.loads(read(path.parent,path.name))
                result['historical_host']=compare_snapshot(snapshot,root,ws,args.session)
            except (ValueError,OSError,TypeError,KeyError,AttributeError):
                result['historical_host']={'state':'rejected'}
        if args.session:
            try:
                result['session']=session_status(ws,args.session)
            except Exception as err:
                result['session']=dict(state='unavailable',reason=type(err).__name__)
        try:
            result['workspace']=inventory(ws,root,result['main'])
            if args.preview:
                result['previews']=preview(ws)
        except (ValueError,OSError,KeyError,TypeError,AttributeError,ImportError) as err:
            result['workspace_error']=type(err).__name__
    print(json.dumps(result,ensure_ascii=True,indent=2))
    return 2 if result['coverage']['state']=='rejected' or result.get('historical_host',{}).get('state')=='rejected' or 'workspace_error' in result or args.online and result['state']!='compared' else 0


if __name__=='__main__':
    raise SystemExit(main())
