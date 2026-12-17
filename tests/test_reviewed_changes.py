# GENERATED-BY: independent maintenance
# LAST-EDIT: 2026-12-17
# PURPOSE: Failure and scope tests with synthetic receipts. No real approvals.
# ORIGIN: tools.reviewed_changes
# CUMULATIVE-DELTA: Separate change approval from write permission.
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
from tools import reviewed_changes as v


class Reviewed(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.ws = Path(temp.name).resolve()
        self.row = b'| 3 | a | b | c | d | e | f | g | h | i |'
        self.tail = b'-fragment\n-remainder\n'
        self.status = self.ws / v.STATUS
        self.manifest = self.ws / v.MANIFEST
        self.status.parent.mkdir(parents=True)
        self.manifest.parent.mkdir()
        self.prefix = b'header\n'+self.row+b'\n'
        self.status.write_bytes(self.prefix+self.tail)
        entries = [dict(path=v.STATUS,source='project/'+v.STATUS)]
        rules = {}
        for name,source in v.RULES.items():
            doc = self.ws / name
            doc.parent.mkdir(parents=True,exist_ok=True)
            doc.write_bytes(b'reviewed')
            ids = ['R001','R002'] if name.endswith('behavior_alignment.md') else ['R001']
            entries.append(dict(path=name,source=source,sha256=v.digest(b'old'),bytes=3,source_sha256=v.digest(b'old')))
            rules[name]=dict(before=b'old',upgrade_sha256=v.digest(b'old'),decisions=ids,
                             replayed=b'reviewed',reviewed_sha256=v.digest(b'reviewed'))
        self.raw = v._json_bytes(dict(format=1,profile='agent-harness',files=entries))
        self.manifest.write_bytes(self.raw)
        common=dict(workspace=str(self.ws),proof_sha256=v.digest(b'proof'),manifest_sha256=v.digest(self.raw))
        self.evidence={v.REGISTER:dict(common,operation=v.REGISTER,decisions={'R001':'adopt','R002':'adopt'},rules=rules),
                       v.REPAIR:dict(common,operation=v.REPAIR,complete_row=self.row,duplicate_tail=self.tail,
                            row_sha256=v.digest(self.row),tail_sha256=v.digest(self.tail),
                            original_sha256=v.digest(self.prefix+self.tail),restored_sha256=v.digest(self.prefix))}
        self.verify=lambda root,op:self.evidence[op]
        self.permit=lambda root,op,token:root==self.ws

    def run_change(self,op):
        plan=v.preview(self.ws,op,self.verify)
        return v.apply(self.ws,op,self.verify,expected=plan['plan_sha256'],authorize=self.permit)

    def undo(self,r):
        return v.rollback(self.ws,r['transaction'],receipt_sha256=r['receipt_sha256'],authorize=self.permit)

    def test_round_trip_and_reverse_order(self):
        import json
        from tools import upgrade_workspace as up
        old = dict(transaction='a'*32,changed=['AGENTS.md'])
        self.raw = v._json_bytes(dict(json.loads(self.raw),last_upgrade=old))
        self.manifest.write_bytes(self.raw)
        self.evidence[v.REGISTER]['manifest_sha256'] = v.digest(self.raw)
        first=self.run_change(v.REGISTER)
        saved = json.loads(self.manifest.read_bytes())
        self.assertNotIn('last_upgrade',saved)
        self.assertEqual(saved['upgrade_origin'][0]['transaction_record'],old)
        self.assertEqual(saved['upgrade_origin'][0]['before_registration_sha256'],v.digest(self.raw))
        self.assertEqual(up._prior_installation(self.ws,saved,{})['status'],'unverifiable')
        with self.assertRaises(ValueError):
            up.rollback(self.ws,apply=True)
        self.assertEqual((self.ws/'AGENTS.md').read_bytes(),b'reviewed')
        self.evidence[v.REPAIR]['manifest_sha256']=v.digest(self.manifest.read_bytes())
        second=self.run_change(v.REPAIR)
        self.assertEqual(self.status.read_bytes(),self.prefix)
        self.undo(second)
        self.undo(first)
        self.assertEqual(self.status.read_bytes(),self.prefix+self.tail)
        self.assertEqual(self.raw,self.manifest.read_bytes())

    def test_no_implicit_evidence_or_consent(self):
        for op in self.evidence:
            for check in (None,lambda *_: {},lambda *_: {'workspace':str(self.ws)}):
                with self.assertRaises(ValueError):v.preview(self.ws,op,check)
            fp=v.preview(self.ws,op,self.verify)['plan_sha256']
            for bad in (None,lambda *_:False,lambda *_:'yes'):
                with self.assertRaises(ValueError):v.apply(self.ws,op,self.verify,expected=fp,authorize=bad)
        self.assertFalse((self.ws/v.BACKUP_ROOT).exists())

    def test_no_extra_authority(self):
        for decisions in ({'R001':'adopt'}, {'R001':'adopt','R002':'adopt','R003':'adopt'}):
            self.evidence[v.REGISTER]['decisions']=decisions
            with self.assertRaises(ValueError):self.run_change(v.REGISTER)

    def test_wrong_original_and_wrong_tail(self):
        self.evidence[v.REGISTER]['rules']['AGENTS.md']['before']=b'not the baseline'
        with self.assertRaises(ValueError):self.run_change(v.REGISTER)
        self.evidence[v.REPAIR]['complete_row']=b'wrong row'
        with self.assertRaises(ValueError):self.run_change(v.REPAIR)
        self.evidence[v.REPAIR]['complete_row']=self.row
        self.evidence[v.REPAIR]['duplicate_tail']=self.tail[:-1]
        with self.assertRaises(ValueError):self.run_change(v.REPAIR)

    def test_races_do_not_overwrite_other_writes(self):
        for op,path in [(v.REPAIR,self.status),(v.REGISTER,self.ws/'AGENTS.md')]:
            def concurrent(*_):
                path.write_bytes(b'new writer')
                return True
            fp=v.preview(self.ws,op,self.verify)['plan_sha256']
            with self.assertRaises(ValueError):v.apply(self.ws,op,self.verify,expected=fp,authorize=concurrent)
            self.assertEqual(path.read_bytes(),b'new writer')
        self.assertEqual(self.manifest.read_bytes(),self.raw)

    def test_receipt_failure_recovers(self):
        write=v._atomic_write
        def fail(path,data):
            if path.name=='review.json':raise OSError('synthetic receipt failure')
            write(path,data)
        with patch.object(v,'_atomic_write',side_effect=fail):
            for op in self.evidence:
                with self.assertRaises(OSError):self.run_change(op)
        self.assertEqual(self.manifest.read_bytes(),self.raw)
        self.assertEqual(self.status.read_bytes(),self.prefix+self.tail)

    def test_rollback_refuses_new_records_and_backup_damage(self):
        r=self.run_change(v.REPAIR)
        self.status.write_bytes(self.prefix+b'new record')
        with self.assertRaises(ValueError):self.undo(r)
        self.assertEqual(self.status.read_bytes(),self.prefix+b'new record')
        self.status.write_bytes(self.prefix)
        (self.ws/v.BACKUP_ROOT/r['transaction']/'before.bin').write_bytes(b'invalid')
        with self.assertRaises(ValueError):self.undo(r)
        self.assertEqual(self.status.read_bytes(),self.prefix)

    def command(self, args, verifier=None, authorizer=None):
        from kernel.autoresearch.cli import main
        import io, json, contextlib
        with contextlib.redirect_stdout(io.StringIO()) as stream:
            code = main(['maintain-reviewed', '--workspace', str(self.ws), *args],
                        review_verifier=verifier, review_authorizer=authorizer)
        result = json.loads(stream.getvalue())
        self.assertEqual(code, 0 if result['ok'] else 2)
        return result

    def test_command_plan_and_denials(self):
        for name in ('register', 'repair'):
            plan = self.command([name], self.verify)
            self.assertFalse(plan['applied'])
            args = [name,'--apply','--plan-sha256',plan['plan_sha256']]
            self.assertEqual(self.command(args)['error'], 'controlled_host_required')
            self.assertEqual(self.command(args,self.verify,lambda *_:False)['error'], 'authorization_denied')
            self.assertEqual(self.command(args+['--stdin-sha256','a'*64],self.verify,self.permit)['error'],
                             'preview_only_packet')
            called=[]
            self.assertFalse(self.command(args[:-1]+['0'*64],self.verify,lambda *a:called.append(a))['ok'])
            self.assertFalse(called)
        self.assertFalse((self.ws/v.BACKUP_ROOT).exists())

    def test_command_rollback_defaults_to_preview(self):
        plan=self.command(['repair'],self.verify)
        r=self.command(['repair','--apply','--plan-sha256',plan['plan_sha256']],self.verify,self.permit)
        args=['rollback','--transaction',r['transaction'],'--receipt-sha256',r['receipt_sha256']]
        def checked(root,op,tx,pin):
            return (root,op,tx,pin)==(self.ws,'rollback',r['transaction'],r['receipt_sha256'])
        self.assertEqual(self.command(args,lambda *_:False)['error'],'unverified_receipt')
        self.assertFalse(self.command(args,checked)['applied'])
        self.assertEqual(self.status.read_bytes(),self.prefix)
        self.assertTrue(self.command(args+['--apply'],checked,self.permit)['restored'])
        self.assertEqual(self.status.read_bytes(),self.prefix+self.tail)

    def test_untrusted_packet_preview_only(self):
        import subprocess,sys,base64,json
        raw=json.dumps(self.evidence[v.REPAIR],default=lambda b:base64.b64encode(b).decode()).encode()
        cmd=[sys.executable,'-I','-S','-B',str(Path(__file__).resolve().parents[1]/'research.py'),
             'maintain-reviewed','repair','--workspace',str(self.ws),'--stdin-sha256',v.digest(raw)]
        def invoke(data,*extra):
            r=subprocess.run([*cmd,*extra],input=data,capture_output=True,timeout=15)
            self.assertNotIn(self.row,r.stdout+r.stderr)
            return json.loads(r.stdout)
        p=invoke(raw)
        self.assertEqual(p['verification'],'untrusted_input')
        self.assertFalse(invoke(raw+b' ')['ok'])
        self.assertFalse(invoke(raw,'--apply','--plan-sha256',p['plan_sha256'])['ok'])
        self.assertEqual(self.status.read_bytes(),self.prefix+self.tail)
