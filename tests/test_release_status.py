# GENERATED-BY: release diagnostics
# LAST-EDIT: 2026-12-17 查询本地模块图及缓存边界。此前：2026-12-17 区分依赖加载源、磁盘与未知状态。此前：2026-12-17 配置字段三方对照，不输出用户设置。此前：2026-12-17 区分入口指纹与运行证据。此前：2026-12-17
# PURPOSE: Offline checks for partial evidence and private settings.
# ORIGIN: release_status
# CUMULATIVE-DELTA: 区分加载、解析和缓存命中。此前：区分依赖加载源、磁盘与未知状态。此前：配置字段三方对照，不输出用户设置。此前：增加只读版本核验，不将历史快照视为在线状态。此前：initial isolated fixtures
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from tools import release_status as status


class Check(unittest.TestCase):
    def test_no_db_and_three_way_conflict(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d)
            ws=base/'ws'
            dev=base/'dev'
            manifest=ws/'.autoresearch/layout-manifest.json'
            manifest.parent.mkdir(parents=True)
            files=[]
            for dest,src in [('AGENTS.md','project/AGENTS.md'),('Kaggle平台/config/agent-harness/profile.toml','profiles/agent-harness/profile.toml')]:
                for p,value in [(ws/dest,b'private-value'),(dev/src,b'new-default')]:
                    p.parent.mkdir(parents=True,exist_ok=True)
                    p.write_bytes(value)
                files.append(dict(path=dest,source=src,sha256=status.sha(b'base'),source_sha256=status.sha(b'base')))
            manifest.write_text(json.dumps(dict(format=1,profile='agent-harness',files=files)),encoding='utf8')
            with patch.object(status,'git',return_value=b'upstream'):
                result=status.inventory(ws,dev,'a'*40)
            self.assertEqual(result['files'][1]['vs_main'],'possible_conflict')
            self.assertEqual(result['files'][1]['vs_dev'],'possible_conflict')
            self.assertNotIn('private-value',json.dumps(result))
            self.assertEqual(list(manifest.parent.iterdir()),[manifest])
            for bad in ('../private','/private','C:/private','x/../private','x\\y'):
                with self.assertRaises(ValueError):
                    status.read(ws,bad)

    def test_latest_header_is_not_activation(self):
        data=[dict(type='request/header',seq=i,time=i,data=dict(header=dict(tools=[{'name':k}]))) for i,k in enumerate(['work_round','subagent'])]
        result=status.header_status(io.BytesIO(b'\n'.join(json.dumps(e).encode() for e in data)))
        self.assertEqual(result['state'],'historical_header_only')
        self.assertEqual(result['companion_tool_counts']['work_round'],0)
        self.assertEqual(status.header_status([])['state'],'no_header')

    def test_unavailable_is_not_current(self):
        with patch.object(status,'git',return_value=None):
            self.assertEqual(status.source(Path('.'),True)['state'],'main_unavailable')
            self.assertIsNone(status.source(Path('.'),False)['delta'])

        import os,subprocess,sys,time
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            fake=root/'fake.py'
            fake.write_text("""import os,sys,subprocess,time
from pathlib import Path
mode=sys.argv[1]
if mode=='down': sys.exit(128)
if mode=='success': print('a'*40+'\\trefs/heads/main');sys.exit()
child=subprocess.Popen([sys.executable,'-c','import time;time.sleep(8)'],stdout=sys.stdout)
Path(__file__).with_suffix('.'+mode).write_text(str(child.pid))
if mode=='blocked':time.sleep(8)
""",encoding='utf8')
            remote=status._remote_output
            offline=status.source(status.ROOT,False)
            unrelated=subprocess.Popen([sys.executable,'-c','import sys;sys.stdin.read()'],stdin=subprocess.PIPE)
            try:
                for mode in ('success','down','blocked','orphan'):
                    def simulate(cmd,env):
                        return remote([sys.executable,str(fake),mode],env,timeout=1.5)
                    with patch.object(status,'_remote_output',side_effect=simulate):
                        start=time.monotonic()
                        result=status.source(status.ROOT,True)
                    self.assertEqual(result['local'],offline['local'])
                    self.assertIsNone(unrelated.poll())
                    if mode=='success':
                        self.assertEqual(result['main'],'a'*40)
                        continue
                    self.assertEqual(result['state'],'main_unavailable')
                    self.assertIsNone(result['main'])
                    if mode in ('blocked','orphan'):
                        self.assertLess(time.monotonic()-start,5)
                        pid=int(fake.with_suffix('.'+mode).read_text())
                        if os.name=='nt':
                            import ctypes as ct
                            api=ct.WinDLL('kernel32')
                            api.OpenProcess.restype=ct.c_void_p
                            handle=api.OpenProcess(0x100000,False,pid)
                            if handle:
                                try:self.assertEqual(api.WaitForSingleObject(ct.c_void_p(handle),1000),0)
                                finally:api.CloseHandle(ct.c_void_p(handle))
            finally:
                unrelated.communicate(timeout=3)

    def test_preview_without_database(self):
        from kernel.autoresearch.project_layout import initialize_layout
        with tempfile.TemporaryDirectory() as d:
            ws=Path(d)/'sample'
            initialize_layout(status.ROOT,ws)
            db=ws/'.autoresearch/runtime.sqlite3'
            self.assertEqual(db.resolve(),Path(d).resolve()/'sample/.autoresearch/runtime.sqlite3')
            self.assertTrue(db.is_file() and not db.is_symlink())
            db.rename(Path(d)/'isolated-db')
            self.assertFalse(db.exists())
            result=status.preview(ws)
            self.assertTrue(result['upgrade']['ok'])
            self.assertFalse(result['rollback']['ok'])
            self.assertFalse(db.exists())

    def test_call_attempts_are_not_outcomes(self):
        events=[dict(type='tool/call',data=dict(name='work_round',callId=str(i))) for i in range(3)]
        for k,err in [('0',True),('1',False),('foreign',False)]:
            events.append(dict(type='tool/result',data=dict(message=dict(toolCallId=k,isError=err))))
        got=status.header_status([json.dumps(e).encode() for e in events])
        self.assertEqual(got['session_tool_events']['work_round'],dict(attempts=3,paired_ok=1,paired_error=1))

    def test_snapshot_not_live_or_transferable(self):
        root=status.ROOT
        disk=status.entry_hashes(root)
        self.assertTrue(all(disk.values()))
        keys=set(disk)-{'goal-observer','self-repair'}
        fps={k:dict(memory_apply_sha256='0'*64,disk_entry_sha256=disk[k],enabled=True,disk_contains_apply=True) for k in keys}
        sample=dict(schema='workspace-host-release-observation/v1',project_root=str(root),framework_root=str(root),
                    authorized=False,read_only=True,model_behavior_verified=False,observed_session_id='a',target_session='a',
                    fingerprints=fps,components=list(keys-{'workspace-host'}),tool_names=status.TOOLS)
        fps['work-round']['disk_entry_sha256']='1'*64
        record=status.compare_snapshot(sample,root,root,'a')
        self.assertIsNone(record['live_now'])
        self.assertFalse(record['entries']['work-round']['same_entry_on_disk_now'])
        with self.assertRaises(ValueError):
            status.compare_snapshot(sample,root,root,'b')

    def test_profile_three_way_no_values_or_private_keys(self):
        base=b'name="a"\nversion=1\n[evaluation]\nconfigured=false\ncommand=["a"]\n'
        user=b'name="LOCAL_PRIVATE"\nversion=true\nmy_secret_key="PERSONAL"\n[evaluation]\ncommand=["b"]\n'
        new=b'name="upstream"\nversion=1.0\n[evaluation]\nconfigured=true\ncommand=["b"]\n'
        result=status.profile_fields(base,user,new)
        fields={v['field']:v for v in result['changes']}
        self.assertEqual(result['conflict_count'],3)
        self.assertEqual(fields['evaluation.command']['state'],'same_change')
        self.assertTrue(fields['evaluation.configured']['local_deleted'])
        self.assertEqual(fields['<private>']['state'],'local_override')
        for value in ('my_secret_key','LOCAL_PRIVATE','PERSONAL','upstream'):
            self.assertNotIn(value,json.dumps(result))
        self.assertEqual(status.profile_fields(None,user,new)['state'],'baseline_unavailable')
        self.assertEqual(status.profile_fields(base,b'private=???',new),{'state':'invalid_toml'})
        self.assertEqual(status.profile_fields(base,user,None)['state'],'candidate_unavailable')
        self.assertEqual(status.profile_fields(base,base,new)['conflict_count'],0)
        self.assertEqual(status.profile_fields(base,user,user)['conflict_count'],0)

    def test_profile_historical_baseline_must_match(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); ws=root/'ws';items=[]
            for dest,src in [('AGENTS.md','project/AGENTS.md'),('Kaggle平台/config/agent-harness/profile.toml','profiles/agent-harness/profile.toml')]:
                for path,raw in [(ws/dest,b'version=2'),(root/src,b'version=3')]:
                    path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
                items.append(dict(path=dest,source=src,sha256=status.sha(b'version=1'),source_sha256=status.sha(b'version=1'),rewritten=False))
            m=ws/'.autoresearch/layout-manifest.json';m.parent.mkdir();m.write_text(json.dumps(dict(format=1,profile='agent-harness',framework_git={'commit':'a'*40},files=items)))
            for data,state in [(b'version=1','compared'),(b'version=4','baseline_unavailable')]:
                with patch.object(status,'git',return_value=data):
                    row=status.inventory(ws,root,None)['files'][-1]['profile_fields']['vs_dev']
                self.assertEqual(row['state'],state)
                if state=='compared':self.assertEqual(row['conflict_count'],1)
            self.assertEqual(list(m.parent.iterdir()),[m])

    def test_dependency_observation_is_not_live_proof(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            missing=status.dependency_status(root)
            self.assertTrue(all(m['at_observation']=='unknown' for m in missing['modules'].values()))
            packet=dict(scope='selected-esm-load-source/v1',complete=False,modules={})
            for name in status.DEPENDENCIES:
                packet['modules'][name]=dict(state='drift',loader_source_sha256=status.sha(b'a'),disk_sha256=status.sha(b'b'))
                p=root/'kernel/hosts/dsh'/name
                p.parent.mkdir(exist_ok=True,parents=True)
                p.write_bytes(b'a')
            result=status.dependency_status(root,packet)
            self.assertIsNone(result['live_now'])
            self.assertTrue(all(m['observed_source_matches_disk_now'] and m['at_observation']=='drift'
                                for m in result['modules'].values()))
            packet['modules'][name]['state']='match'
            with self.assertRaises(ValueError):status.dependency_status(root,packet)
            packet['modules']['../outside']={}
            with self.assertRaises(ValueError):status.dependency_status(root,packet)

    def test_local_coverage_cannot_supply_new_disk_paths_or_fake_reachable_modules(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            disk=status.coverage_status(root)
            self.assertEqual(disk['counts']['unknown'],len(disk['modules']))
            nodes={k:dict(reached=False,state='unknown',disk_sha256=None,loader_source_sha256=None)
                   for k in disk['modules']}
            evidence=dict(active=False,complete=False,scope='workspace-local-esm/v1',modules=nodes,edges=[],unlisted=0)
            self.assertIsNone(status.coverage_status(root,evidence)['live_now'])
            key=next(iter(nodes))
            nodes[key]['reached']=True
            with self.assertRaises(ValueError):status.coverage_status(root,evidence)
            nodes[key]['reached']=False
            evidence['edges']=[[key,key]]
            with self.assertRaises(ValueError):status.coverage_status(root,evidence)
            evidence['edges']=[]
            nodes['../private.js']=nodes[key]
            with self.assertRaises(ValueError):status.coverage_status(root,evidence)
