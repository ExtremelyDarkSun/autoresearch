// Synthetic profile, approval and Loader only. Load the actual isolated entry bytes.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {bindReviewedReleases} from './workspace-release-host.mjs'
const sha=x=>createHash('sha256').update(x).digest('hex')

for(const sibling of [true,false]) for(const policy of ['ask','never']) test(`${sibling?'sibling legacy':'embedded'} (${policy}): deny busy and missing grants; publish twice; compensate stale memory; preserve concurrent edits`,async t=>{
  const temp=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'ws-deploy-')))
  const workspace=path.join(temp,'ws')
  t.after(async()=>{
    assert.equal(path.dirname(temp),await fs.realpath(os.tmpdir()))
    assert.match(path.basename(temp),/^ws-deploy-\w{6}$/)
    await fs.rm(temp,{recursive:true})
  })
  const dir=path.join(workspace,'profile'), patchPath=path.join(dir,'cordis.patch.yml')
  const framework=sibling?path.join(temp,'framework-old'):path.join(workspace,'framework'), entry='kernel/hosts/dsh/plugins/workspace-host/index.mjs'
  const extras={'framework-repair':'kernel/hosts/dsh/plugins/framework-repair/index.mjs','status-review':'kernel/hosts/dsh/plugins/status-review/index.mjs',
    'communication':'kernel/adapters/dsh-source/dsh-communication/index.js','work-round':'kernel/adapters/dsh-source/dsh-work-round/index.mjs',
    'plan-author':'kernel/hosts/dsh/plugins/plan-author/index.mjs',...(sibling?{'tool-catalog':'kernel/adapters/dsh-source/dsh-tool-catalog/index.js'}:{})}
  const stable='function apply(){return true}', stableFp={disk_entry_sha256:sha(stable),memory_apply_sha256:sha(stable)}
  async function stub(name,source){
    const mod=path.join(dir,'node_modules','@deepseek-ai',name)
    await fs.mkdir(mod,{recursive:true});await fs.writeFile(path.join(mod,'index.js'),source)
  }
  await stub('dsh-app-boot',`exports.readProfilePatches=async()=>[];exports.reconcileProfilePatches=async(root,p,m,ids)=>{if(ids.join()!=='workspace-host')throw Error('wrong target');await root.reload();return []}`)
  await stub('dsh-atomic-write',`exports.withFileLock=async(p,fn)=>fn();exports.writeFileAtomic=require('node:fs/promises').writeFile`)
  await fs.writeFile(path.join(dir,'package.json'),'{}')
  async function make(n){
    const base=n?path.join(workspace,'.autoresearch','author-releases','r'+n):framework
    const fn=`function apply(){return ${n}}`, source='export '+fn, file=path.join(base,entry)
    await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,source)
    const fp={disk_entry_sha256:sha(source),memory_apply_sha256:sha(fn)}
    const files={[entry]:sha(source)}, expected={'workspace-host':fp}
    for(const [name,rel] of Object.entries({...extras,fixture:'kernel/temp/框架/实验分析/example.md'})){
      await fs.mkdir(path.dirname(path.join(base,rel)),{recursive:true});await fs.writeFile(path.join(base,rel),stable)
      files[rel]=sha(stable)
      if(name!=='fixture' && (!sibling || ['plan-author','work-round'].includes(name)))expected[name]=stableFp
    }
    return {base,files,url:pathToFileURL(file).href,expected}
  }
  const versions=await Promise.all([0,1,2,3].map(make))
  const scope=i=>({root:workspace,base:versions[i].base,release:versions[i+1].base,before:versions[i].files,files:versions[i+1].files,
    expected:{original:versions[i].expected,candidate:versions[i+1].expected}})
  const patch=i=>`# GENERATED-BY: gen-profile-patch.mjs\n    - id: workspace-host\n      name: '${versions[i].url}'\n      disabled: false\n      config:\n        enabled: true\n        projectRoot: '${workspace}'\n        frameworkRoot: '${framework}'\n`
  await fs.writeFile(patchPath,patch(0))
  const agents=['maintenance','target'].map(id=>({id,session:{id,header:{cwd:workspace}},status:'idle'}))
  const exec={agent:agents[0],signal:new AbortController().signal,callId:'isolated'}
  let grant,mode,requests=0,reloads=0
  const services={profileContext:{dir,patchPath},approval:{config:{policy},request:async()=>{requests++;return grant}}}
  const ctx={agents:{list:()=>agents,roots:()=>agents,get:id=>agents.find(a=>a.id===id)},hmr:{runExclusive:f=>f()},
    provide:(k,v)=>{services[k]=v},get:k=>services[k],root:{async reload(){
      reloads++
      const text=await fs.readFile(patchPath,'utf8'), url=text.match(/name: '([^']+)'/)[1]
      const mod=await import(url), bytes=await fs.readFile(new URL(url))
      const fp={enabled:true,disk_contains_apply:true,disk_entry_sha256:sha(bytes),memory_apply_sha256:sha(mod.apply.toString())}
      services['workspaceHost_'+sha(workspace.replaceAll('\\','/').toLowerCase()).slice(0,16)]={async releaseObservation(session){
        const fingerprints={'workspace-host':fp}
        for(const name of Object.keys(extras)) fingerprints[name]={...stableFp,enabled:true,disk_contains_apply:true}
        if(mod.apply()===3){
          fingerprints['framework-repair'].memory_apply_sha256=sha('stale')
          if(mode==='conflict')await fs.writeFile(patchPath,'other writer')
        }
        return {schema:'workspace-host-release-observation/v1',read_only:true,authorized:false,host_pid:process.pid,project_root:workspace,
          framework_root:mode==='wrong-root'?temp:framework,target_session:session,observed_session_id:session,profile_sha256:sha(text),tool_names:['workspace_framework_repair'],
          fingerprints}
      }}
    }}}
  await ctx.root.reload()
  const request=bindReviewedReleases(ctx,{workspace,frameworkRoot:framework,owner:'maintenance',target:'target'})
  const deploy=async(exec,s)=>{
    const raw=JSON.stringify(s)
    await fs.writeFile(s.release+'.scope.json',raw)
    return request(exec,path.basename(s.release),sha(raw))
  }
  await assert.rejects(deploy(exec,{...scope(0),base:temp}),/invalid release scope/)
  await assert.rejects(request(exec,'r1',sha('other')),/scope digest/)
  mode='wrong-root';await assert.rejects(deploy(exec,scope(0)),/wrong observation/);mode=undefined
  const traversal=scope(0);traversal.files={...traversal.files,'../other':sha('bad')}
  await assert.rejects(deploy(exec,traversal),/invalid file/)
  assert.equal(services.workspaceReleaseStatus.inspect(workspace).authorized,false)
  agents[1].status='busy';await assert.rejects(deploy(exec,scope(0)),/busy/);agents[1].status='idle'
  assert.equal(requests,0)
  if(policy==='ask'){
    for(grant of [undefined,'rejected','allowed'])await assert.rejects(deploy(exec,scope(0)),/no one-time approval/)
    assert.equal(await fs.readFile(patchPath,'utf8'),patch(0));assert.equal(reloads,1)
    grant='allowed-once'
  }else assert.equal(requests,0)
  for(const i of [0,1]){
    assert.equal((await deploy(exec,scope(i))).state,'loaded')
    assert.equal(await fs.readFile(patchPath,'utf8'),patch(i+1))
  }
  await assert.rejects(deploy(exec,scope(0)),/unexpected profile entry/)
  await assert.rejects(deploy(exec,scope(2)),/original restored/)
  assert.equal(await fs.readFile(patchPath,'utf8'),patch(2));assert.equal(reloads,5)
  mode='conflict';await assert.rejects(deploy(exec,scope(2)),/rollback conflict/)
  assert.equal(await fs.readFile(patchPath,'utf8'),'other writer')
  if(policy==='never')assert.equal(requests,0)
})
