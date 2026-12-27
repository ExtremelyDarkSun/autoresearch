import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {stageWorkspaceRelease as stage} from './stage-workspace-release.mjs'

const sha=x=>createHash('sha256').update(x).digest('hex')
const put=(p,data)=>{ fs.mkdirSync(path.dirname(p),{recursive:true}); fs.writeFileSync(p,data) }
const plugin='kernel/hosts/dsh/plugins/workspace-host/'
const entry=plugin+'index.mjs', helper=plugin+'controls.mjs'
const secret='kernel/adapters/temp/topics/test/STATUS.md'
function oldApply() { return 1 }
function newApply() { return 2 }
const source=fn=>`throw Error('never import candidate'); export const apply=${fn}`
const fp=fn=>({disk_entry_sha256:sha(source(fn)),memory_apply_sha256:sha(String(fn))})
function fixture(t) {
  const workspace=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'offline-release-')))
  t.after(()=>fs.rmSync(workspace,{recursive:true,force:true}))
  const dir=path.join(workspace,'.autoresearch','author-releases'),base=path.join(dir,'initial')
  const files={}, candidate={}, local=k=>path.join(workspace,'framework',k)
  const add=(key,text)=>{put(path.join(base,key),text); files[key]=sha(text)}
  for (const name of ['workspace-host','framework-repair','status-review','plan-author','communication','work-round']) {
    const key=['communication','work-round'].includes(name) ? `kernel/adapters/dsh-source/dsh-${name}/index.${name==='communication'?'js':'mjs'}` : `kernel/hosts/dsh/plugins/${name}/index.mjs`
    add(key,source(oldApply)); candidate[name]=fp(oldApply)
  }
  add(secret,'synthetic private data'); add(helper,'old'); add('research.py','base only')
  add('kernel/autoresearch/maintenance.py','old python'); add('kernel/contracts/research_core.md','old contract')
  const raw=JSON.stringify({root:workspace,release:base,files,expected:{candidate}})
  put(base+'.scope.json',raw); put(local(entry),source(newApply)); put(local(helper),'new')
  put(local('research.py'),'unselected'); put(local(plugin+'private.mjs'),'unselected')
  put(local('kernel/autoresearch/maintenance.py'),'new python'); put(local('kernel/contracts/research_core.md'),'new contract')
  return {req:{workspace,baseId:'initial',baseScopeSha256:sha(raw),releaseId:'one',changes:[helper]},base,dir,local}
}

test('连续两版：CLI 与 API 原字节摘要一致，过滤临时数据，不执行入口，不覆盖基版',t=>{
  const {req,base,local}=fixture(t)
  const request=path.join(req.workspace,'request.json')
  put(request,JSON.stringify({...req,changes:[entry],candidateFingerprints:{'workspace-host':fp(newApply)}}))
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./stage-workspace-release.mjs',import.meta.url)),request],{encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  const first=JSON.parse(result.stdout), raw=fs.readFileSync(first.scopePath), s=JSON.parse(raw)
  assert.equal(first.scopeSha256,sha(raw)); assert.equal(first.scopeSha256,sha(JSON.stringify(s)))
  assert.equal(first.authorized,false); assert.equal(first.executed,false)
  assert.equal(s.before[secret],sha('synthetic private data')); assert.equal(fs.existsSync(path.join(first.release,secret)),false)
  assert.equal(s.files[plugin+'private.mjs'],undefined); assert.equal(s.files['research.py'],sha('base only'))
  assert.equal(s.files[helper],sha('old')); assert.deepEqual(s.expected.candidate['workspace-host'],fp(newApply))
  const second=stage({...req,releaseId:'two',baseId:'one',baseScopeSha256:first.scopeSha256})
  const next=JSON.parse(fs.readFileSync(second.scopePath))
  assert.equal(next.base,first.release); assert.deepEqual(next.before,s.files); assert.deepEqual(next.expected.original,s.expected.candidate)
  assert.equal(next.files[helper],sha('new')); assert.deepEqual(next.expected.candidate,next.expected.original)
  put(local(helper),'later'); assert.equal(fs.readFileSync(path.join(second.release,helper),'utf8'),'new')
  assert.equal(sha(fs.readFileSync(base+'.scope.json')),req.baseScopeSha256)
  assert.equal(sha(fs.readFileSync(first.scopePath)),first.scopeSha256)
  assert.throws(()=>stage(req),/conflict/)
})

test('携带文件：Python 内核与契约可随版本更新，旧临时材料被剪除',t=>{
  const {req,local}=fixture(t)
  const changes=['research.py','kernel/autoresearch/maintenance.py','kernel/contracts/research_core.md']
  const r=stage({...req,changes}), s=JSON.parse(fs.readFileSync(r.scopePath))
  assert.equal(r.authorized,false); assert.equal(r.executed,false); assert.deepEqual(r.changes,changes)
  assert.equal(s.files['research.py'],sha('unselected'))
  assert.equal(s.files['kernel/autoresearch/maintenance.py'],sha('new python'))
  assert.equal(s.files['kernel/contracts/research_core.md'],sha('new contract'))
  assert.equal(fs.readFileSync(path.join(r.release,'kernel/contracts/research_core.md'),'utf8'),'new contract')
  assert.equal(fs.readFileSync(path.join(r.release,'kernel/autoresearch/maintenance.py'),'utf8'),'new python')
  assert.equal(s.files[secret],undefined,'越界材料不得随新版本前进')
  assert.ok(r.excludedCount>=1&&r.dropped.includes(secret))
  assert.equal(s.before[secret],sha('synthetic private data'),'基版自身不被改写')
  assert.equal(fs.readFileSync(local('research.py'),'utf8'),'unselected','源码不改写')
})

test('冲突：已有 scope、基版漂移或多文件不写候选',t=>{
  const {req,dir,base}=fixture(t), existing=path.join(dir,'one.scope.json')
  put(existing,'keep'); assert.throws(()=>stage(req),/conflict/); assert.equal(fs.readFileSync(existing,'utf8'),'keep')
  req.releaseId='other'; put(path.join(base,'unknown'),'unexpected'); assert.throws(()=>stage(req),/base drift/)
  fs.unlinkSync(path.join(base,'unknown')); put(path.join(base,helper),'changed'); assert.throws(()=>stage(req),/base drift/)
  assert.equal(fs.existsSync(path.join(dir,'other')),false)
})

test('拒绝：越界、私有目录、重复、错误摘要、缺少或错配入口指纹、硬链接',t=>{
  const {req,dir,local}=fixture(t)
  for (const changes of [[],[helper,helper],[secret],['docs/VERSION_GUIDE.md'],['kernel/adapters/temp/x.md'],[plugin+'../index.mjs'],[plugin+'temp/file.js'],[plugin+'CON.js']])
    assert.throws(()=>stage({...req,changes}),/invalid changes|duplicate path/)
  assert.throws(()=>stage({...req,changes:['kernel/autoresearch/missing.py']}),/ENOENT|invalid changes/)
  for (const releaseId of ['initial','../outside','con','a:b']) assert.throws(()=>stage({...req,releaseId}),/invalid release/)
  assert.throws(()=>stage({...req,baseScopeSha256:sha('wrong')}),/digest/)
  for (const candidateFingerprints of [{},{'workspace-host':fp(oldApply)},{'workspace-host':{disk_entry_sha256:fp(newApply).disk_entry_sha256}}])
    assert.throws(()=>stage({...req,changes:[entry],candidateFingerprints}),/external fingerprint/)
  fs.linkSync(local(helper),local(plugin+'linked.js')); assert.throws(()=>stage(req),/unsafe file/)
  assert.deepEqual(fs.readdirSync(dir).sort(),['initial','initial.scope.json'])
})
