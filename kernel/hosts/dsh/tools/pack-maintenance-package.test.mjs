// Offline only: packs from the real source tree into a temporary directory; never installs or enables anything.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {packMaintenancePackage as pack} from './pack-maintenance-package.mjs'

const sha=x=>createHash('sha256').update(x).digest('hex')
const repo=path.resolve(fileURLToPath(new URL('../../../../',import.meta.url)))
const plug='kernel/hosts/dsh/plugins/workspace-maintenance/'
const modules=[plug+'index.mjs','kernel/hosts/dsh/tools/author-release-control.mjs',
  'kernel/hosts/dsh/tools/workspace-release-host.mjs','kernel/hosts/dsh/tools/workspace-release.mjs',
  'kernel/adapters/dsh-source/dsh-self-repair/host.mjs','kernel/adapters/dsh-source/dsh-self-repair/core.mjs']
const docs=[plug+'README.md']
const tmp=t=>{const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'pack-maint-')));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir}
function copyTree(from,into){
  for(const key of [...modules,...docs]){
    const dest=path.join(into,key)
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.copyFileSync(path.join(from,key),dest)
  }
}

test('从源码出包：闭包完整、摘要可复核、默认禁用、不安装',t=>{
  const dir=tmp(t),out=path.join(dir,'pkg')
  const result=pack({framework:repo,out,version:'1.2.3'})
  assert.equal(result.ok,true)
  assert.equal(result.installed,false);assert.equal(result.enabled,false);assert.equal(result.hostLoaded,false)
  assert.equal(result.authorized,false);assert.equal(result.executed,false);assert.equal(result.version,'1.2.3')
  assert.equal(result.modules,6);assert.equal(result.docs,1)
  const listed=result.files.map(f=>f.path)
  for(const key of [...modules,...docs,'package.json','cordis.patch.yml'])assert.ok(listed.includes(key),key)
  assert.equal(listed.length,modules.length+docs.length+2)
  const sums=fs.readFileSync(path.join(out,'SHA256SUMS.txt'),'utf8')
  assert.equal(sha(Buffer.from(sums)),result.sumsSha256)
  const rows=sums.trimEnd().split('\n').map(line=>line.split('  '))
  assert.deepEqual(rows.map(r=>r[1]).sort(),listed.filter(k=>k!=='SHA256SUMS.txt').sort())
  for(const [digest,key] of rows)assert.equal(sha(fs.readFileSync(path.join(out,key))),digest,key)
  const pkg=JSON.parse(fs.readFileSync(path.join(out,'package.json'),'utf8'))
  assert.equal(pkg.main,'./'+plug+'index.mjs');assert.equal(pkg.version,'1.2.3')
  assert.deepEqual(pkg.dsh,{bundle:{patch:'./cordis.patch.yml'}})
  const patch=fs.readFileSync(path.join(out,'cordis.patch.yml'),'utf8')
  assert.match(patch,/^ {4}- id: workspace-maintenance$/m)
  assert.equal(patch.match(/- id: workspace-maintenance/g).length,1)
  assert.match(patch,/disabled: true/);assert.match(patch,/enabled: false/)
  assert.doesNotMatch(patch,/\{\{|\$\{/)
  assert.throws(()=>pack({framework:repo,out,version:'1.2.3'}),/out already exists/)
})

test('拒绝：包外依赖、非 node 裸依赖、非规范路径、越界版本号',t=>{
  const dir=tmp(t),fake=path.join(dir,'framework');copyTree(repo,fake)
  const entry=path.join(fake,plug+'index.mjs'),original=fs.readFileSync(entry,'utf8')
  for(const [extra,expect] of [["import x from 'lodash'\n",/external dependency/],
    ["import y from '../../../../../../outside.mjs'\n",/dependency outside package/]]){
    fs.writeFileSync(entry,original+extra)
    assert.throws(()=>pack({framework:fake,out:path.join(dir,'a')}),expect)
    assert.equal(fs.existsSync(path.join(dir,'a')),false)
  }
  fs.writeFileSync(entry,original)
  fs.unlinkSync(path.join(fake,'kernel/hosts/dsh/tools/workspace-release.mjs'))
  assert.throws(()=>pack({framework:fake,out:path.join(dir,'b')}),/ENOENT|unsafe file/)
  copyTree(repo,fake)
  assert.throws(()=>pack({framework:fake+path.sep,out:path.join(dir,'c')}),/canonical|unsafe/)
  assert.throws(()=>pack({framework:repo,out:path.join(dir,'d'),version:'v1'}),/invalid version/)
})

test('CLI 与 API 同字节结果，硬链接与符号链接被拒',t=>{
  const dir=tmp(t),outA=path.join(dir,'cli'),outB=path.join(dir,'api')
  const request=path.join(dir,'request.json')
  fs.writeFileSync(request,JSON.stringify({framework:repo,out:outA,version:'0.1.0'}))
  const cli=spawnSync(process.execPath,[fileURLToPath(new URL('./pack-maintenance-package.mjs',import.meta.url)),request],{encoding:'utf8'})
  assert.equal(cli.status,0,cli.stderr)
  const fromCli=JSON.parse(cli.stdout), fromApi=pack({framework:repo,out:outB,version:'0.1.0'})
  assert.equal(fromCli.sumsSha256,fromApi.sumsSha256)
  assert.deepEqual(fromCli.files,fromApi.files)
  const fake=path.join(dir,'linked');copyTree(repo,fake)
  const target=path.join(fake,plug+'README.md'),copy=path.join(dir,'readme-copy.md')
  fs.copyFileSync(target,copy);fs.unlinkSync(target);fs.linkSync(copy,target)
  assert.throws(()=>pack({framework:fake,out:path.join(dir,'e')}),/unsafe file/)
  const fake2=path.join(dir,'symlinked');copyTree(repo,fake2)
  const t2=path.join(fake2,plug+'README.md'),c2=path.join(dir,'readme-copy2.md')
  fs.copyFileSync(t2,c2);fs.unlinkSync(t2);fs.symlinkSync(c2,t2)
  assert.throws(()=>pack({framework:fake2,out:path.join(dir,'f')}),/unsafe file|ENOENT/)
})
