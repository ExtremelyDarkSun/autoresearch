import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {workspaceVersion as run} from './workspace-version.mjs'

const sha=x=>createHash('sha256').update(x).digest('hex')
const put=(file,data)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data)}
const plugin='kernel/hosts/dsh/plugins/workspace-host/', entry=plugin+'index.mjs', helper=plugin+'new.mjs'
function applyA(){return 'A'}
function applyB(){return 'B'}
const source=fn=>`throw Error('must not execute'); export const apply=${fn}`
const fp=fn=>({disk_entry_sha256:sha(source(fn)),memory_apply_sha256:sha(String(fn))})
const scope=r=>JSON.parse(fs.readFileSync(r.scopePath))
const pin=r=>({releaseId:r.releaseId,scopeSha256:r.scopeSha256})
const base=r=>({baseId:r.releaseId,baseScopeSha256:r.scopeSha256})
const history=r=>({historyId:r.releaseId,historyScopeSha256:r.scopeSha256})
function fixture(t,secret=false) {
  const workspace=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'local-version-')))
  t.after(()=>fs.rmSync(workspace,{recursive:true,force:true}))
  const dir=path.join(workspace,'.autoresearch','author-releases'), release=path.join(dir,'a'), framework=path.join(workspace,'framework')
  const files={},candidate={}
  for(const name of ['workspace-host','framework-repair','plan-author','status-review','communication','work-round']) {
    const k=['communication','work-round'].includes(name)?`kernel/adapters/dsh-source/dsh-${name}/index.${name==='communication'?'js':'mjs'}`:`kernel/hosts/dsh/plugins/${name}/index.mjs`
    put(path.join(release,k),source(applyA)); files[k]=sha(source(applyA)); candidate[name]=fp(applyA)
  }
  if(secret){const k='kernel/adapters/temp/test/STATUS.md';put(path.join(release,k),'private');files[k]=sha('private')}
  const raw=JSON.stringify({root:workspace,base:framework,release,before:files,files,expected:{original:candidate,candidate,live_host:false}})
  const a={release,releaseId:'a',scopePath:release+'.scope.json',scopeSha256:sha(raw)}
  put(a.scopePath,raw); put(path.join(framework,entry),source(applyB)); put(path.join(framework,helper),'new')
  const b=run({workspace,action:'prepare',...base(a),releaseId:'b',changes:[entry,helper],candidateFingerprints:{'workspace-host':fp(applyB)}})
  return {workspace,dir,a,b,req:{workspace,action:'restore',...base(b),...history(a),releaseId:'c'}}
}
test('A→B→A内容→B内容：新目录、独立文件、增删、固定指纹、CLI 查询及多代链',t=>{
  const {workspace,a,b,req}=fixture(t)
  const request=path.join(workspace,'list.json');put(request,JSON.stringify({action:'list',workspace}))
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./workspace-version.mjs',import.meta.url)),request],{encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).releases.map(r=>[r.releaseId,r.verified]),[['a',false],['b',false]])
  const inspect=run({...req,action:'inspect'})
  assert.equal(inspect.parent,'a'); assert.equal(inspect.liveHostVerified,false); assert.equal(inspect.localFrameworkGit,null)
  assert.deepEqual(run({...req,action:'compare'}).delta,{changed:[entry],removed:[helper],added:[]})
  const c=run(req), d=run({...req,...base(c),...history(b),releaseId:'d'})
  for (const [candidate,parent,prior] of [[c,b,a],[d,c,b]]) {
    const s=scope(candidate)
    assert.equal(s.base,parent.release); assert.deepEqual(s.before,scope(parent).files)
    assert.deepEqual(s.files,scope(prior).files); assert.deepEqual(s.expected.candidate,scope(prior).expected.candidate)
    assert.equal(candidate.authorized,false);assert.equal(candidate.executed,false);assert.equal(candidate.approved,false)
    assert.equal(sha(fs.readFileSync(candidate.scopePath)),candidate.scopeSha256)
    assert.equal(fs.lstatSync(path.join(candidate.release,entry)).nlink,1)
    assert.equal(fs.readFileSync(path.join(candidate.release,entry),'utf8'),fs.readFileSync(path.join(prior.release,entry),'utf8'))
  }
  assert.equal(fs.existsSync(path.join(c.release,helper)),false);assert.equal(fs.existsSync(path.join(d.release,helper)),true)
  const multi={...req,...base(d),releaseId:'e'}
  assert.throws(()=>run(multi),/history mismatch/)
  const e=run({...multi,ancestors:[pin(c),pin(b)]}); assert.deepEqual(scope(e).files,scope(a).files)
  for(const r of [a,b,c,d]) assert.equal(sha(fs.readFileSync(r.scopePath)),r.scopeSha256)
})
test('标记稳定版本与只读状态：指针可查、摘要须匹配、不部署、不读工作区外无关文件',t=>{
  const {workspace,a,b}=fixture(t), ledger=path.join(workspace,'.autoresearch','version-ledger.json')
  const outside=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'local-version-profile-')))
  t.after(()=>fs.rmSync(outside,{recursive:true,force:true}))
  assert.equal(fs.existsSync(ledger),false); assert.equal(run({workspace,action:'list'}).stable,null)
  assert.throws(()=>run({workspace,action:'mark',releaseId:'a',scopeSha256:sha('bad')}),/digest/)
  assert.throws(()=>run({workspace,action:'mark',releaseId:'../a',scopeSha256:a.scopeSha256}),/invalid version pin/)
  assert.throws(()=>run({workspace,action:'mark',releaseId:'a',scopeSha256:a.scopeSha256,at:'not-a-date'}),/invalid timestamp/)
  assert.throws(()=>run({workspace,action:'mark',releaseId:'a',scopeSha256:a.scopeSha256,sourceCommit:'not-hex'}),/invalid source commit/)
  assert.equal(fs.existsSync(ledger),false,'失败不落盘')
  const first=run({workspace,action:'mark',releaseId:'a',scopeSha256:a.scopeSha256,at:'2026-01-01T00:00:00.000Z',note:'首个稳定版'})
  assert.equal(first.stable.releaseId,'a'); assert.equal(first.authorized,false); assert.equal(first.executed,false)
  assert.match(first.note,/不部署/); assert.equal(fs.existsSync(ledger),true)
  const second=run({workspace,action:'mark',releaseId:'b',scopeSha256:b.scopeSha256,at:'2026-01-02T00:00:00.000Z',sourceCommit:'abcdef1'})
  assert.equal(second.stable.releaseId,'b'); assert.equal(second.previousStable.releaseId,'a')
  assert.equal(second.stable.sourceCommit,'abcdef1')
  const listed=run({workspace,action:'list'})
  assert.deepEqual(listed.releases.map(r=>[r.releaseId,r.stable]),[['a',false],['b',true]])
  assert.equal(listed.stable.releaseId,'b'); assert.equal(listed.unpublished,null)
  assert.deepEqual(listed.releaseSourceCommits,{b:'abcdef1'},'只记有提交号的条目')
  const patchFile=path.join(outside,'cordis.patch.yml')
  put(patchFile,`# GENERATED-BY: gen-profile-patch.mjs\n    - id: workspace-host\n      name: 'file:///${b.release.replaceAll('\\','/')}/kernel/hosts/dsh/plugins/workspace-host/index.mjs'\n      disabled: false\n`)
  const status=run({workspace,action:'status',profilePatch:patchFile})
  assert.equal(status.configured.releaseId,'b'); assert.equal(status.configured.live,false)
  assert.equal(status.configured.readOnly,true); assert.equal(status.liveHostVerified,false)
  assert.equal(status.releases.length,2); assert.equal(status.approved,false)
  const inside=path.join(workspace,'cordis.patch.yml'); put(inside,'name: x\n')
  assert.throws(()=>run({workspace,action:'status',profilePatch:inside}),/outside the workspace/)
  fs.unlinkSync(patchFile)
  assert.throws(()=>run({workspace,action:'status',profilePatch:patchFile}),/ENOENT/)
  assert.equal(fs.readFileSync(path.join(a.release,entry),'utf8'),source(applyA),'标记不改版本内容')
  put(ledger,JSON.stringify({schema:'workspace-version-ledger/v1',stable:{releaseId:'b',scopeSha256:b.scopeSha256,sourceCommit:'zz'},history:[]}))
  assert.throws(()=>run({workspace,action:'list'}),/invalid ledger commit/,'手改 ledger 塞非法提交号必须被拒')
})

test('拒绝冲突、错误摘要、越界、未固定历史和基版漂移',t=>{
  const {a,b,req,dir}=fixture(t)
  for(const patch of [{releaseId:'b'},{baseScopeSha256:sha('bad')},{historyScopeSha256:undefined},{historyId:'../a'},{releaseId:'con'},{releaseId:'../x'},{ancestors:[pin(a)]}]) assert.throws(()=>run({...req,...patch}))
  put(path.join(b.release,helper),'drift');assert.throws(()=>run(req),/tree drift/)
  put(path.join(b.release,helper),'new');fs.linkSync(path.join(a.release,entry),path.join(dir,'alias'));assert.throws(()=>run(req),/unsafe file/)
  assert.equal(fs.existsSync(path.join(dir,'c')),false)
})
test('拒绝已重新固定但与历史不对应的父路径、清单、指纹或非法路径',t=>{
  const {b,req,dir}=fixture(t), original=scope(b)
  for(const mutate of [s=>s.base=path.join(dir,'unrelated'),s=>s.before[helper]=sha('bad'),s=>delete s.expected.original.communication,
    s=>s.expected.candidate['workspace-host'].disk_entry_sha256=sha('stale'),s=>s.expected.original['workspace-host'].memory_apply_sha256=sha('unrelated'),s=>s.files['../x']=sha('x')]) {
    const s=structuredClone(original);mutate(s);const raw=JSON.stringify(s);put(b.scopePath,raw)
    assert.throws(()=>run({...req,baseScopeSha256:sha(raw)}),/history mismatch|fingerprint|invalid manifest/)
  }
  assert.equal(fs.existsSync(path.join(dir,'c')),false)
})
test('历史含临时研究材料时拒绝，不复制且不假称精确恢复',t=>{
  const {req,dir}=fixture(t,true);assert.throws(()=>run(req),/excluded/);assert.equal(fs.existsSync(path.join(dir,'c')),false)
})
