// Offline only: node pack-maintenance-package.mjs <request.json>
// {framework:<canonical abs dir>,out:<canonical abs dir that must not exist>,version?:'x.y.z'}
// 从本地框架源码重新生成"已审工作区更新"正式安装包（不读 profile、不装、不启用、不重启、不联网）。
// 包的运行模块闭包固定；任何相对依赖必须落在闭包内，裸依赖只允许 node: 内建。
// 返回的摘要只用于核对，不是审核记录，也不构成授权。
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const sha=x=>createHash('sha256').update(x).digest('hex')
const check=(ok,why)=>{if(!ok)throw Error('pack-maintenance-package: '+why)}
const config='kernel/hosts/dsh/plugins/workspace-maintenance/'
const modules=[config+'index.mjs',
  'kernel/hosts/dsh/tools/author-release-control.mjs',
  'kernel/hosts/dsh/tools/workspace-release-host.mjs',
  'kernel/hosts/dsh/tools/workspace-release.mjs',
  'kernel/adapters/dsh-source/dsh-self-repair/host.mjs',
  'kernel/adapters/dsh-source/dsh-self-repair/core.mjs']
const docs=[config+'README.md']
const patchYml=`- insert:
    - id: workspace-maintenance
      name: './${config}index.mjs'
      disabled: true
      config:
        enabled: false
        binding:
          workspace: ''
          frameworkRoot: ''
          owner: ''
          target: ''
        reviewFile: ''
`
function specifiers(text){
  const out=new Set(), add=re=>{for(const m of text.matchAll(re))out.add(m[1])}
  add(/(?:^|[\s;])(?:import|export)[^;'"`]*?\bfrom\s*['"]([^'"]+)['"]/g)
  add(/(?:^|[\s;])import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)
  add(/(?:^|[\s;])import\s+['"]([^'"]+)['"]/g)
  return [...out]
}
function unique(dir){
  const st=fs.lstatSync(dir)
  check(st.isDirectory()&&fs.realpathSync.native(dir)===dir,'unsafe directory '+dir)
}
function bytes(file){
  const st=fs.lstatSync(file)
  check(st.isFile()&&st.nlink===1&&fs.realpathSync.native(file)===file,'unsafe file '+file)
  return fs.readFileSync(file)
}
export function packMaintenancePackage({framework,out,version='1.0.0'}){
  check(typeof framework==='string'&&path.resolve(framework)===framework,'canonical framework required')
  check(typeof out==='string'&&path.resolve(out)===out,'canonical out required')
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version),'invalid version')
  unique(framework); unique(path.dirname(out))
  check(!fs.lstatSync(out,{throwIfNoEntry:false}),'out already exists')
  const known=new Set([...modules,...docs])
  const plan=new Map()
  for(const key of [...modules,...docs]){
    const data=bytes(path.join(framework,key))
    plan.set(key,data)
  }
  for(const key of modules){
    const text=plan.get(key).toString('utf8')
    for(const spec of specifiers(text)){
      if(spec.startsWith('node:'))continue
      check(spec.startsWith('./')||spec.startsWith('../'),'external dependency '+key+' -> '+spec)
      const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(key),spec))
      check(known.has(resolved),'dependency outside package '+key+' -> '+spec)
      check(plan.has(resolved),'missing module '+resolved)
    }
  }
  const pkg=JSON.stringify({
    name:'dsh-workspace-maintenance',version,private:true,type:'module',
    description:'Reviewed workspace plugin releases for a designated maintenance session. Disabled by default.',
    main:'./'+config+'index.mjs',
    exports:{'.':'./'+config+'index.mjs','./package.json':'./package.json','./cordis.patch.yml':'./cordis.patch.yml'},
    files:['kernel','cordis.patch.yml','README.md','SHA256SUMS.txt'],
    dsh:{bundle:{patch:'./cordis.patch.yml'}}
  },null,2)+'\n'
  plan.set('package.json',Buffer.from(pkg));plan.set('cordis.patch.yml',Buffer.from(patchYml))
  check(!plan.has('SHA256SUMS.txt'),'sums collision')
  fs.mkdirSync(out)
  for(const [key,data] of plan){
    const file=path.join(out,key)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    unique(path.dirname(file))
    fs.writeFileSync(file,data,{flag:'wx'})
  }
  const written=[]
  for(const item of fs.readdirSync(out,{recursive:true,withFileTypes:true})){
    const key=path.relative(out,path.join(item.parentPath,item.name)).split(path.sep).join('/')
    if(item.isDirectory()){unique(path.join(item.parentPath,item.name));continue}
    check(item.isFile()&&plan.has(key),'unexpected file '+key)
    check(sha(bytes(path.join(out,key)))===sha(plan.get(key)),'byte drift '+key)
    written.push(key)
  }
  written.sort()
  check(written.length===plan.size,'incomplete package')
  const sums=written.map(key=>`${sha(plan.get(key))}  ${key}`).join('\n')+'\n'
  fs.writeFileSync(path.join(out,'SHA256SUMS.txt'),sums,{flag:'wx'})
  return {ok:true,out,version,modules:modules.length,docs:docs.length,
    files:written.map(key=>({path:key,sha256:sha(plan.get(key))})),
    sumsSha256:sha(Buffer.from(sums)),authorized:false,executed:false,installed:false,enabled:false,hostLoaded:false}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    check(process.argv.length===3,'expected one request JSON file')
    const req=JSON.parse(bytes(path.resolve(process.argv[2])).toString('utf8').replace(/^\uFEFF/,''))
    console.log(JSON.stringify(packMaintenancePackage(req),null,2))
  }catch(err){console.error(err.message);process.exitCode=1}
}
