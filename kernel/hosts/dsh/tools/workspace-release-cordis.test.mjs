// Real Cordis fibers, isolated modules/profile. No desktop boot, model or network.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {resolveHostModule,dshHomeRoots} from '../../../adapters/dsh-source/dsh-work-round/deps.mjs'
import * as maintenance from '../plugins/workspace-maintenance/index.mjs'
import {stageWorkspaceRelease} from './stage-workspace-release.mjs'
const sha=x=>createHash('sha256').update(x).digest('hex')
const entries={
  'workspace-host':'kernel/hosts/dsh/plugins/workspace-host/index.mjs',
  'framework-repair':'kernel/hosts/dsh/plugins/framework-repair/index.mjs',
  'plan-author':'kernel/hosts/dsh/plugins/plan-author/index.mjs',
  'status-review':'kernel/hosts/dsh/plugins/status-review/index.mjs',
  'communication':'kernel/adapters/dsh-source/dsh-communication/index.js',
  'work-round':'kernel/adapters/dsh-source/dsh-work-round/index.mjs'
}

test('Cordis maintenance tool: owner only, revoke/remount, deny stale review, v1 to staged v2, bad fingerprint restores v2',async t=>{
  const {module}=await resolveHostModule('cordis',{profileDir:path.join(dshHomeRoots()[0],'profiles')})
  const ctx=new module.Context()
  const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'release-cordis-')))
  const workspace=path.join(temp,'ws'),frameworkRoot=path.join(temp,'framework-base')
  const dir=path.join(temp,'profile'),patchPath=path.join(dir,'cordis.patch.yml')
  const slot='workspaceHost_'+sha(workspace.replaceAll('\\','/').toLowerCase()).slice(0,16)
  let fiber,adapter,grant,asks=0
  t.after(async()=>{
    await adapter?.dispose()
    await fiber?.dispose()
    assert.equal(path.dirname(temp),await fs.realpath(os.tmpdir()))
    assert.match(path.basename(temp),/^release-cordis-\w{6}$/)
    await fs.rm(temp,{recursive:true})
  })
  async function put(file,text){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,text)}
  await put(path.join(dir,'package.json'),'{}')
  await put(path.join(dir,'node_modules/@deepseek-ai/dsh-atomic-write/index.js'),`exports.withFileLock=async(p,f)=>f();exports.writeFileAtomic=require('node:fs/promises').writeFile`)
  await put(path.join(dir,'node_modules/@deepseek-ai/dsh-app-boot/index.js'),`exports.readProfilePatches=async()=>[];exports.reconcileProfilePatches=async(root,p,m,ids)=>{if(ids.join()!=='workspace-host')throw Error('wrong target');await root.get('fixtureLoader').reload();return []}`)
  async function stage(n){
    const base=n?path.join(workspace,'.autoresearch','author-releases',`v${n}`):frameworkRoot
    const sourceRoot=n===2?path.join(workspace,'framework'):base
    const pkg='kernel/adapters/dsh-source/package.json'
    const files={[pkg]:sha('{"type":"module"}')},expected={}
    await put(path.join(sourceRoot,pkg),'{"type":"module"}')
    for(const [name,rel] of Object.entries(entries)){
      const fn=name==='workspace-host'?`function apply(ctx){ctx.provide('${slot}',ctx.get('fixtureLoader').service(${n},apply))}`:`function apply(){return '${name}-${n}'}`
      const source='export '+fn
      await put(path.join(sourceRoot,rel),source)
      files[rel]=sha(source);expected[name]={disk_entry_sha256:sha(source),memory_apply_sha256:sha(fn)}
    }
    return {base,files,expected,url:pathToFileURL(path.join(base,entries['workspace-host'])).href}
  }
  const versions=await Promise.all([0,1,2,3].map(stage))
  const patch=n=>`# GENERATED-BY: gen-profile-patch.mjs\n    - id: workspace-host\n      name: '${versions[n].url}'\n      disabled: false\n      config:\n        enabled: true\n        projectRoot: '${workspace}'\n        frameworkRoot: '${frameworkRoot}'\n`
  await put(patchPath,patch(0))
  const tools=await resolveHostModule('tools',{profileDir:path.join(dshHomeRoots()[0],'profiles')})
  await put(path.join(dir,'node_modules/@deepseek-ai/dsh-tools/package.json'),'{"type":"module","main":"index.js"}')
  await put(path.join(dir,'node_modules/@deepseek-ai/dsh-tools/index.js'),`export {defineTool} from ${JSON.stringify(pathToFileURL(tools.file).href)}`)
  const agents=['owner','target'].map(id=>({id,session:{id,header:{cwd:workspace}},status:'idle',ctx:new module.Context()}))
  let mode='danger-full-access'
  ctx.provide('sandboxPolicy',{resolve:()=>({mode})})
  ctx.provide('agents',{list:()=>agents,roots:()=>agents,get:id=>agents.find(a=>a.id===id)})
  ctx.provide('profileContext',{dir,patchPath})
  let revokeReview=false
  ctx.provide('approval',{config:{policy:'ask'},request:async input=>{
    assert.equal(input.toolName,'workspace_host_release');assert.equal(input.agent,agents[0])
    asks++;if(revokeReview)await approve([])
    return grant
  }})
  ctx.provide('hmr',{runExclusive:f=>f()})
  const loads=[]
  ctx.provide('fixtureLoader',{
    async reload(){
      const text=await fs.readFile(patchPath,'utf8'),url=text.match(/name: '([^']+)'/)[1]
      await fiber?.dispose()
      assert.equal(ctx.get(slot,false),undefined)
      fiber=ctx.plugin(await import(url),{});await fiber.await()
      loads.push(ctx.get(slot).version)
    },
    service(version,apply){
      const current=versions[version]
      return {version,async releaseObservation(session){
        const fingerprints={}
        for(const [name,rel] of Object.entries(entries)){
          const file=path.join(current.base,rel),bytes=await fs.readFile(file)
          const fn=name==='workspace-host'?apply:(await import(pathToFileURL(file).href)).apply
          const source=Function.prototype.toString.call(fn)
          fingerprints[name]={enabled:true,disk_contains_apply:bytes.includes(Buffer.from(source)),disk_entry_sha256:sha(bytes),memory_apply_sha256:sha(source)}
        }
        return {schema:'workspace-host-release-observation/v1',read_only:true,authorized:false,host_pid:process.pid,
          project_root:workspace,framework_root:frameworkRoot,target_session:'target',observed_session_id:session,
          profile_sha256:sha(await fs.readFile(patchPath)),tool_names:['workspace_framework_repair'],fingerprints}
      }}
    }
  })
  await ctx.get('fixtureLoader').reload()
  assert.equal(ctx.get('workspaceReleaseStatus',false),undefined)
  const reviewed={}
  for(const n of [1,2,3]){
    const from=versions[n-1],to=versions[n],candidate=structuredClone(to.expected)
    if(n===2){
      const staged=stageWorkspaceRelease({workspace,baseId:'v1',baseScopeSha256:reviewed.v1,releaseId:'v2',
        changes:Object.values(entries),candidateFingerprints:candidate})
      assert.equal(staged.authorized,false);assert.equal(staged.executed,false)
      assert.equal(staged.release,to.base)
      const raw=await fs.readFile(staged.scopePath)
      assert.equal(sha(raw),staged.scopeSha256);assert.deepEqual(JSON.parse(raw).files,to.files)
      reviewed.v2=staged.scopeSha256
      continue
    }
    if(n===3)candidate['framework-repair'].memory_apply_sha256=sha('wrong apply')
    const raw=JSON.stringify({root:workspace,base:from.base,release:to.base,before:from.files,files:to.files,expected:{original:from.expected,candidate}})
    await put(to.base+'.scope.json',raw)
    reviewed[`v${n}`]=sha(raw)
  }
  const binding={workspace,frameworkRoot,owner:'owner',target:'target'}
  const reviewFile=path.join(temp,'review','approved.json')
  const approve=ids=>put(reviewFile,JSON.stringify({...binding,reviewed:Object.fromEntries(ids.map(id=>[id,reviewed[id]]))}))
  await approve(['v1'])
  let dispatch,serial=0
  agents[0].ctx.provide('tools',{register(tool){
    assert.equal(dispatch,undefined);assert.equal(tool.name,'workspace_host_release')
    dispatch=tool.execute
    return ()=>{assert.equal(dispatch,tool.execute);dispatch=undefined}
  }})
  agents[1].ctx.provide('tools',{register(){assert.fail('target must not receive the maintenance tool')}})
  const turn=(agent=agents[0])=>({agent,signal:new AbortController().signal,callId:`turn-${++serial}`})
  const mount=async enabled=>{
    adapter=ctx.plugin(maintenance,{enabled,binding,reviewFile});await adapter.await()
  }
  await mount(false);assert.equal(dispatch,undefined);await adapter.dispose()
  await mount(true)
  const status=ctx.get('workspaceReleaseStatus')
  assert.equal(status.request,undefined);assert.equal(status.inspect(workspace).authorized,false)
  assert.equal(ctx.get('tools',false),undefined)
  const old=dispatch
  await adapter.dispose()
  assert.equal(dispatch,undefined);assert.equal(ctx.get('workspaceReleaseStatus',false),undefined)
  const first=turn(),args={release:'v1'}
  await assert.rejects(old(args,first),/revoked/)
  await mount(true)
  assert.notEqual(dispatch,old);await assert.rejects(old(args,first),/revoked/)
  for(const extra of [{digest:sha('fake')},{path:reviewFile},{authorized:true},{exec:{callId:'fake'}}])
    await assert.rejects(dispatch({...args,...extra},turn()),/unreviewed request/)
  await assert.rejects(dispatch(args,turn(agents[1])),/invalid maintenance turn/)
  await assert.rejects(dispatch({release:'v2'},turn()),/unreviewed request/)
  mode='workspace-write';await assert.rejects(dispatch(args,turn()),/file policy denied/);mode='danger-full-access'
  agents[1].status='busy';await assert.rejects(dispatch(args,turn()),/busy/);agents[1].status='idle'
  assert.equal(asks,0);assert.deepEqual(loads,[0])
  const publish=async n=>JSON.parse(await dispatch({release:`v${n}`},turn()))
  await assert.rejects(dispatch(args,first),/no one-time approval/)
  await assert.rejects(dispatch(args,first),/invalid maintenance turn/)
  assert.deepEqual(loads,[0]);grant='allowed-once'
  revokeReview=true
  await assert.rejects(publish(1),/unreviewed request/)
  assert.deepEqual(loads,[0]);assert.equal(await fs.readFile(patchPath,'utf8'),patch(0))
  revokeReview=false
  for(const n of [1,2]){
    await approve([`v${n}`])
    const result=await publish(n)
    assert.equal(result.state,'loaded');assert.equal(ctx.get(slot).version,n)
    assert.equal(result.fingerprints['workspace-host'].memory_apply_sha256,versions[n].expected['workspace-host'].memory_apply_sha256)
  }
  await approve(['v3'])
  await assert.rejects(publish(3),e=>/original restored/.test(e.message)&&/fingerprint framework-repair/.test(e.cause?.message))
  assert.deepEqual(loads,[0,1,2,3,2]);assert.equal(asks,5)
  assert.equal(await fs.readFile(patchPath,'utf8'),patch(2))
  const restored=await ctx.get(slot).releaseObservation('target')
  for(const [name,fp] of Object.entries(versions[2].expected))assert.deepEqual(restored.fingerprints[name],{...fp,enabled:true,disk_contains_apply:true})
  // never policy: no approval prompt, but review file and fingerprint checks still gate the switch.
  ctx.get('approval').config.policy='never'
  const asksBefore=asks
  await assert.rejects(publish(3),e=>/original restored/.test(e.message)&&/fingerprint framework-repair/.test(e.cause?.message))
  assert.equal(asks,asksBefore)
  assert.deepEqual(loads,[0,1,2,3,2,3,2])
})
