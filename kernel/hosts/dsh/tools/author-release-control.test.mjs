// Temporary test profile only. No desktop profile configuration is loaded.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {createHostBindings} from '../../../adapters/dsh-source/dsh-self-repair/host.mjs'
import {attachAuthorMaintenance,createOneUseControl} from './author-release-control.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
test('refuse a binding minted outside the trusted host',async()=>{
 assert.throws(()=>attachAuthorMaintenance({},undefined),/missing reviewed release binding/)
 assert.throws(()=>attachAuthorMaintenance({get(){},provide(){}},{reviewedReleases:{workspace:''}}),/missing host binding/)
})
test('isolated approval, native atomic transaction and guarded rollback',async t=>{
 const dir=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'author-control-')))
 t.after(async()=>{assert.equal(path.dirname(dir),await fs.realpath(os.tmpdir()));assert.match(path.basename(dir),/^author-control-\w{6}$/);await fs.rm(dir,{recursive:true})})
 const patchPath=path.join(dir,'cordis.patch.yml'),before='name: old\n',after='name: new\n'
 await fs.writeFile(path.join(dir,'package.json'),'{}');await fs.writeFile(patchPath,before)
 const plan={workspace:dir,before:sha(before),after:sha(after),from:'name: old',to:'name: new',line:1,release:'test'}
 const exec={agent:{},signal:new AbortController().signal,callId:'test-call'}
 let outcome,available=true,requests=0
 const approval={config:{policy:'ask'},request:async input=>{requests++;assert.equal(input.agent,exec.agent);assert.ok(input.reason.includes(plan.after));return outcome}}
 const ctx={get:k=>k==='approval'?approval:{dir,patchPath}}
 const req=createRequire(path.join(process.env.DSH_PROFILE_DIR||path.join(os.homedir(),'.dsh','profiles','desktop'),'package.json'))
 const atomicWrite=await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-atomic-write')))
 const b=createHostBindings(ctx,{repoRoot:dir,atomicWrite}),target='session-target-fixture'
const control=()=>createOneUseControl(b,plan,exec,()=>available,target)
assert.throws(()=>createOneUseControl(b,plan,exec,()=>available),/missing target session/)
 for(outcome of [undefined,'rejected','unavailable','cancelled','allowed','yolo'])await assert.rejects(control().openApprovedTransaction(plan),/one-time approval/)
 assert.equal(await fs.readFile(patchPath,'utf8'),before)
 outcome='allowed-once';await assert.rejects(control().openApprovedTransaction({...plan,line:3}),/stale request/)
 const gate=control(),tx=await gate.openApprovedTransaction(plan);await assert.rejects(gate.openApprovedTransaction(plan),/stale request/)
 await tx.commit();assert.equal(await fs.readFile(patchPath,'utf8'),after);await tx.rollback();await tx.close();assert.equal(await fs.readFile(patchPath,'utf8'),before)
 const race=await control().openApprovedTransaction(plan);await fs.writeFile(patchPath,'concurrent');await assert.rejects(race.commit(),/CAS/);await race.close();assert.equal(await fs.readFile(patchPath,'utf8'),'concurrent')
 await fs.writeFile(patchPath,before);const revoked=await control().openApprovedTransaction(plan);available=false;await assert.rejects(revoked.commit(),/no longer live/);await revoked.close();assert.equal(await fs.readFile(patchPath,'utf8'),before)
 available=true;approval.config.policy='never';const asksBefore=requests
 const neverGate=control(),neverTx=await neverGate.openApprovedTransaction(plan)
 assert.equal(requests,asksBefore)
 await neverTx.commit();assert.equal(await fs.readFile(patchPath,'utf8'),after)
 await neverTx.rollback();await neverTx.close();assert.equal(await fs.readFile(patchPath,'utf8'),before)
})
