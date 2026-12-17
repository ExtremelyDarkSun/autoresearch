# GENERATED-BY: local framework maintenance
# LAST-EDIT: 2026-12-17 裁定范围与授权拒绝测试。此前：2026-12-17 迁移拒绝未核准的间接规则变更。此前：2026-12-17
# PURPOSE: Exercise reversible path-only upgrades without a live host.
# ORIGIN: tools.upgrade_workspace transaction and layout template
# CUMULATIVE-DELTA: 绑定裁定，拒绝过期版本。此前：迁移拒绝未核准的间接规则变更。此前：Verify drift, concurrency and recovery in isolated workspaces.
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from tools import upgrade_workspace as up


class Relocation(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.ws = Path(tmp.name) / 'sample'
        self.old = Path(tmp.name) / 'previous'
        up.layout.initialize_layout(up.ROOT, self.ws)
        self.manifest = self.ws / '.autoresearch/layout-manifest.json'
        doc = json.loads(self.manifest.read_bytes())
        doc['framework_root'] = str(self.old)
        for entry in doc['files']:
            if not entry.get('framework_references'):
                continue
            p = self.ws / entry['path']
            data, targets = up._prefix_change(p.read_bytes(), up.ROOT, self.old, entry['framework_references'])
            p.write_bytes(data)
            entry.update(bytes=len(data), sha256=up.digest(data))
            for name in [entry['source'], *targets]:
                target = self.old / name
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes((up.ROOT / name).read_bytes())
        self.manifest.write_bytes(up._json_bytes(doc))
        self.original = {r['path']:(self.ws / r['path']).read_bytes() for r in doc['files']}
        self.original['.autoresearch/layout-manifest.json'] = self.manifest.read_bytes()
        self.plan = up.relocate(self.ws, self.old)
        self.assertTrue(self.plan['ok'],self.plan['conflicts'])
        self.assertFalse(self.plan['applied'])
        self.assertFalse((self.ws / up.BACKUP_ROOT).exists())

    def apply(self):
        return up.relocate(self.ws, self.old, apply=True, expected=self.plan['plan_sha256'])

    def assert_restored(self):
        for rel, raw in self.original.items():
            self.assertEqual((self.ws / rel).read_bytes(), raw, rel)

    def test_roundtrip(self):
        comparison = up.before_switch(self.ws, self.old)
        self.assertTrue(comparison['ok'])
        self.assertFalse(comparison['switch_authorized'])
        ref = self.old / 'docs/dsh-goal-observer.md'
        previous = ref.read_bytes()
        ref.write_bytes(previous + b'\nfixture drift\n')
        changed = up.before_switch(self.ws, self.old)
        self.assertEqual(changed['reference_status'], 'source_drift')
        self.assertFalse(changed['ok'])
        ref.write_bytes(previous)
        manifest = json.loads(self.manifest.read_bytes())
        del manifest['reference_sha256']
        self.manifest.write_bytes(up._json_bytes(manifest))
        legacy = up.before_switch(self.ws, self.old)
        self.assertFalse(legacy['ok'])
        self.assertEqual(legacy['reference_status'], 'baseline_unknown')
        # No inference from the current checkout or an unverified manifest claim.
        for verifier in (None, lambda *_: {}, lambda *_: {'manifest': b'forged'}):
            with self.assertRaises(ValueError):
                up.legacy_switch(self.ws, self.old, installation=verifier, apply=True)
        self.assertFalse((self.ws / up.BACKUP_ROOT).exists())
        from kernel.autoresearch import cli
        import contextlib, io
        stream = io.StringIO()
        with contextlib.redirect_stdout(stream):
            code = cli.main(['maintain','--workspace',str(self.ws),'--before-switch',str(self.old)])
        report = json.loads(stream.getvalue())
        self.assertEqual(code, 2)
        self.assertFalse(report['switch_authorized'] or report['write_authorized'] or report['applied'])
        self.assertIn('independent_installation_record_required',report['blockers'])
        self.assertEqual(report['installation_evidence'],'not_supplied')
        self.assertEqual(json.loads(self.manifest.read_bytes()),manifest)
        self.manifest.write_bytes(self.original['.autoresearch/layout-manifest.json'])
        self.assert_restored()
        self.assertTrue(self.apply()['applied'])
        self.assertTrue(up.rollback(self.ws)['ok'])
        self.assertTrue(up.rollback(self.ws,apply=True)['manifest_restored'])
        self.assert_restored()

    def test_wrong_root_or_source(self):
        with self.assertRaises(ValueError):
            up.relocate(self.ws, self.old.parent)
        first = self.plan['changes'][0]
        entry = next(r for r in json.loads(self.manifest.read_bytes())['files'] if r['path']==first)
        (self.old / entry['source']).write_bytes(b'changed')
        self.assertIn(first,self.apply()['conflicts'])
        self.assert_restored()

    def test_preview_must_still_match(self):
        with self.assertRaises(ValueError):
            up.relocate(self.ws,self.old,apply=True)
        rel = next(iter(self.plan['link_target_digests']))
        (self.old / rel).write_bytes(b'new link destination')
        with self.assertRaises(ValueError):
            self.apply()
        self.assert_restored()

    def test_unregistered_change(self):
        name = self.plan['changes'][0]
        (self.ws / name).write_bytes(b'private rule')
        self.assertIn(name,self.apply()['conflicts'])
        self.assertEqual((self.ws / name).read_bytes(),b'private rule')
        self.assertFalse((self.ws / up.BACKUP_ROOT).exists())

    def test_interrupt_and_concurrent_edit(self):
        first, second = self.plan['changes'][:2]
        write = up._atomic_write
        for edit in (False,True):
            def inject(path, data):
                write(path,data)
                if path==self.ws / first and data!=self.original[first]:
                    if edit:
                        (self.ws / second).write_bytes(b'concurrent')
                    else:
                        raise OSError('after write')
            with patch.object(up,'_atomic_write',side_effect=inject):
                result = self.apply()
            self.assertFalse(result['applied'])
            self.assertEqual(result['recovery'],'complete')
            if edit:
                self.original[second] = b'concurrent'
            self.assert_restored()

    def test_target_changes_cannot_be_adopted_by_plan_hash(self):
        for name in ('docs/FIRST_RUN_PROMPT.md','docs/dsh-goal-observer.md','kernel/autoresearch/decisions.py'):
            target=self.old/name
            data=target.read_bytes()
            target.write_bytes(data+b'\nchanged policy')
            plan=up.relocate(self.ws,self.old)
            self.assertFalse(plan['ok'])
            self.assertEqual(plan['blocked_references'],[name])
            self.assertFalse(up.relocate(self.ws,self.old,apply=True,expected=plan['plan_sha256'])['applied'])
            target.write_bytes(data)
            self.assert_restored()
            self.assertFalse((self.ws/up.BACKUP_ROOT).exists())

    def test_line_endings_are_not_behavior(self):
        target=self.old/'docs/FIRST_RUN_PROMPT.md'
        raw=target.read_bytes()
        target.write_bytes(raw.replace(b'\r\n',b'\n') if b'\r\n' in raw else raw.replace(b'\n',b'\r\n'))
        plan=up.relocate(self.ws,self.old)
        self.assertTrue(plan['ok'])
        self.assertEqual(plan['reference_review'][0]['kind'],'line_endings_only')

    def test_reference_decisions_bind_event_scope_and_separate_permission(self):
        name='docs/dsh-goal-observer.md'
        doc=self.old/name
        doc.write_bytes(doc.read_bytes()+b'\nfixture-only observer behavior')
        def preview(verify=None, **kwargs):
            return up.relocate(self.ws,self.old,verify_decision=verify,**kwargs)
        plan=preview()
        self.assertFalse(plan['ok'])
        decisions=plan['reference_review'][0]['decisions']
        self.assertEqual([r['behavior_id'] for r in decisions],['R001','R003'])
        scopes={d['behavior_id']:{k:v for k,v in d.items() if k not in ('decision','event_sha256')} for d in decisions}
        def simulate(scope):
            return dict(source='user',scope=scopes[scope['behavior_id']],event_sha256=up.digest(b'fixture'),decision='adopt_target')
        for field,value in [('source','observer'),('event_sha256',None),('decision','retain_source'),('decision','yes')]:
            blocked=preview(lambda scope:dict(simulate(scope),**{field:value}))
            self.assertFalse(blocked['ok'])
        for key in ('workspace','manifest_sha256','source_version','target_version','before_sha256','after_sha256','behavior_id'):
            def wrong(scope):
                return dict(simulate(scope),scope=dict(scope,**{key:'changed'}))
            self.assertFalse(preview(wrong)['ok'])
        self.assertFalse(preview(lambda scope:simulate(scope) if scope['behavior_id']=='R001' else None)['ok'])
        accepted=preview(simulate)
        self.assertTrue(accepted['ok'])
        with self.assertRaises(ValueError):preview(simulate,apply=True,expected=accepted['plan_sha256'])
        self.assert_restored()
        permit=lambda root,op,pin:root==self.ws and op=='relocate' and pin==accepted['plan_sha256']
        self.assertTrue(preview(simulate,apply=True,expected=accepted['plan_sha256'],authorize=permit)['applied'])
        self.assertTrue(up.rollback(self.ws,apply=True)['manifest_restored'])
        self.assert_restored()
        doc.write_bytes(doc.read_bytes()+b'\nnewer')
        self.assertFalse(preview(simulate)['ok'])
        with self.assertRaises(ValueError):preview(simulate,apply=True,expected=accepted['plan_sha256'],authorize=permit)
        self.assert_restored()
