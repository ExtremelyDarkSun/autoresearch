// node workspace-version.mjs request.json — disk inventory only, no host interaction.
// {action:'list',workspace} | {action:'prepare',...stageRequest} |
// {action:'mark',workspace,releaseId,scopeSha256,note?,at?,sourceCommit?} | {action:'status',workspace,profilePatch?} |
// {action:'inspect'|'compare'|'restore',workspace,baseId,baseScopeSha256,
//  historyId?,historyScopeSha256?,releaseId?,ancestors?:[{releaseId,scopeSha256}]}
// compare: base -> history. restore: pin each intermediate parent nearest first.
// mark only records a stable pointer in .autoresearch/version-ledger.json; every digest still has to
// come from an independent review. status additionally reads a profile patch read-only, which shows
// what the host is *configured* to load, never what it has actually loaded.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {execFileSync} from 'node:child_process'
import {stageWorkspaceRelease} from './stage-workspace-release.mjs'

const sha=x=>createHash('sha256').update(x).digest('hex')
const hash=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
const object=x=>x!==null && typeof x==='object' && !Array.isArray(x)
const check=(ok,why)=>{ if (!ok) throw Error('workspace-version: '+why) }
const reserved=/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i
const validId=x=>typeof x==='string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(x) && !reserved.test(x)
const segment=x=>/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(x) && !x.endsWith('.') && !reserved.test(x)
const plugins='kernel/hosts/dsh/plugins/', adapters='kernel/adapters/dsh-source/'
const entries={
  'workspace-host':plugins+'workspace-host/index.mjs', 'framework-repair':plugins+'framework-repair/index.mjs',
  'status-review':plugins+'status-review/index.mjs', 'plan-author':plugins+'plan-author/index.mjs',
  communication:adapters+'dsh-communication/index.js', 'work-round':adapters+'dsh-work-round/index.mjs',
  'tool-catalog':adapters+'dsh-tool-catalog/index.js'
}
function directory(dir) {
  check(fs.lstatSync(dir).isDirectory() && fs.realpathSync.native(dir)===dir,'unsafe directory')
}
function read(file) {
  const st=fs.lstatSync(file)
  check(st.isFile() && st.nlink===1 && fs.realpathSync.native(file)===file,'unsafe file')
  return fs.readFileSync(file)
}
function manifest(files) {
  check(object(files),'missing manifest')
  const keys=Object.keys(files)
  check(keys.every(k=>k.split('/').every(segment) && hash(files[k])) &&
    new Set(keys.map(k=>k.toLowerCase())).size===keys.length,'invalid manifest')
}
function tree(dir,files) {
  let count=0
  function walk(current) {
    directory(current)
    for (const item of fs.readdirSync(current,{withFileTypes:true})) {
      const file=path.join(current,item.name)
      if (item.isDirectory()) { walk(file); continue }
      const k=path.relative(dir,file).split(path.sep).join('/')
      check(item.isFile() && Object.hasOwn(files,k) && sha(read(file))===files[k],'tree drift')
      count++
    }
  }
  walk(dir)
  check(count===Object.keys(files).length,'incomplete tree')
}
function fingerprints(files,values) {
  check(object(values) && Object.keys(values).every(name=>Object.hasOwn(entries,name)),'invalid fingerprints')
  for (const [name,key] of Object.entries(entries)) {
    if (name==='tool-catalog' && !Object.hasOwn(values,name)) continue
    const fp=values[name]
    check(hash(files[key]) && object(fp) && fp.disk_entry_sha256===files[key] && hash(fp.memory_apply_sha256),'missing or stale fingerprint '+name)
  }
}
function load(dir,workspace,id,digest) {
  check(validId(id) && hash(digest),'invalid version pin')
  const release=path.join(dir,id), raw=read(release+'.scope.json')
  check(sha(raw)===digest,'scope digest mismatch')
  const s=JSON.parse(raw)
  check(s.root===workspace && s.release===release && typeof s.base==='string' && s.base!==release &&
    (s.base===path.join(workspace,'framework') || (validId(path.basename(s.base)) && path.join(dir,path.basename(s.base))===s.base)),'wrong scope')
  manifest(s.files); manifest(s.before)
  fingerprints(s.files,s.expected?.candidate); fingerprints(s.before,s.expected?.original)
  for (const [name,key] of Object.entries(entries)) {
    const a=s.expected.original[name], b=s.expected.candidate[name]
    check(s.before[key]===s.files[key] ? equal(a,b) : a && b,'inconsistent fingerprint '+name)
  }
  tree(release,s.files)
  return s
}
function diff(from,to) {
  const added=[],removed=[],changed=[]
  for (const k of [...new Set([...Object.keys(from),...Object.keys(to)])].sort()) {
    if (!Object.hasOwn(from,k)) added.push(k)
    else if (!Object.hasOwn(to,k)) removed.push(k)
    else if (from[k]!==to[k]) changed.push(k)
  }
  return {added,removed,changed}
}
function restorable(k) {
  // Match stage's carry policy; never silently turn an incomplete copy into a restore.
  return !/(^|\/)(temp|tmp|verification|topics|store|logs|evidence|node_modules|__pycache__|private|secrets)(\/|$)/i.test(k) &&
    (k==='research.py' || /^kernel\/(adapters\/dsh-source|autoresearch|contracts|hosts\/dsh|instructions|roles|templates)\/.+\.(m?js|cjs|json|py|md)$/.test(k))
}
function restore(req,dir,current,history,delta) {
  const {workspace,baseId,baseScopeSha256,historyId,historyScopeSha256,releaseId,ancestors=[]}=req
  check(validId(releaseId) && Array.isArray(ancestors),'invalid restore request')
  const release=path.join(dir,releaseId), scopePath=release+'.scope.json'
  check(!fs.lstatSync(release,{throwIfNoEntry:false}) && !fs.lstatSync(scopePath,{throwIfNoEntry:false}),'release conflict')
  check(Object.values(delta).some(a=>a.length),'same content')
  const keys=Object.keys(history.files)
  check(keys.every(restorable),'history contains excluded files')
  const pins=[{releaseId:baseId,scopeSha256:baseScopeSha256},...ancestors,{releaseId:historyId,scopeSha256:historyScopeSha256}]
  check(new Set(pins.map(p=>p.releaseId)).size===pins.length,'repeated version')
  let child=current
  for (const pin of pins.slice(1)) {
    const parent=pin.releaseId===historyId ? history : load(dir,workspace,pin.releaseId,pin.scopeSha256)
    check(child.base===parent.release && equal(child.before,parent.files) && equal(child.expected.original,parent.expected.candidate),'history mismatch')
    child=parent
  }
  const expected={original:current.expected.candidate,candidate:history.expected.candidate,live_host:false}
  for (const [name,key] of Object.entries(entries)) {
    const a=expected.original[name], b=expected.candidate[name]
    check(current.files[key]===history.files[key] ? equal(a,b) : a && b,'incompatible fingerprints')
  }
  const scope=JSON.stringify({root:workspace,base:current.release,release,before:current.files,files:history.files,expected,
    restoreFrom:pins.map(({releaseId,scopeSha256})=>({releaseId,scopeSha256}))})
  // Stage only accepts framework overlays; restore also needs exact historical deletions.
  fs.mkdirSync(release)
  for (const key of keys) {
    const bytes=read(path.join(history.release,key)), dest=path.join(release,key)
    check(sha(bytes)===history.files[key],'stale history')
    let parent=release
    for (const part of key.split('/').slice(0,-1)) {
      parent=path.join(parent,part)
      if (!fs.lstatSync(parent,{throwIfNoEntry:false})) fs.mkdirSync(parent)
      directory(parent)
    }
    fs.writeFileSync(dest,bytes,{flag:'wx'})
  }
  for (const pin of pins) load(dir,workspace,pin.releaseId,pin.scopeSha256)
  tree(release,history.files)
  fs.writeFileSync(scopePath,scope,{flag:'wx'})
  return {releaseId,release,scopePath,scopeSha256:sha(scope),delta}
}

// Never run Git inside an arbitrary request's workspace or a packaged candidate.
function sourceGit(workspace) {
  const cwd=path.join(workspace,'framework')
  if (cwd!==fileURLToPath(new URL('../../../../',import.meta.url)).replace(/[\\/]$/,'') || !fs.existsSync(path.join(cwd,'.git'))) return null
  try {
    directory(cwd); directory(path.join(cwd,'.git'))
    const git=(...args)=>execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:5000}).trim()
    if (path.resolve(git('rev-parse','--show-toplevel'))!==cwd) return null
    const status=git('status','--porcelain','--ignore-submodules=all','--untracked-files=normal')
    const lines=status?status.split(/\r?\n/).filter(Boolean):[]
    return {commit:git('rev-parse','HEAD'),dirty:lines.length>0,
      changed:lines.filter(line=>!line.startsWith('??')).length,
      untracked:lines.filter(line=>line.startsWith('??')).length}
  } catch { return null }
}
const ledgerSchema='workspace-version-ledger/v1'
// 本地提交号只在 ledger 里做「版本 ↔ 提交」的记录，不进 scope（审计面固定）。
const commitPin = x => typeof x==='string' && /^[a-f0-9]{7,40}$/.test(x)
function ledgerFile(state) { return path.join(state,'version-ledger.json') }
function readLedger(state) {
  const file=ledgerFile(state)
  if (!fs.lstatSync(file,{throwIfNoEntry:false})) return {schema:ledgerSchema,stable:null,history:[]}
  const value=JSON.parse(read(file).toString('utf8'))
  check(value && value.schema===ledgerSchema && Array.isArray(value.history) &&
    (value.stable===null || (object(value.stable) && validId(value.stable.releaseId) && hash(value.stable.scopeSha256))),'invalid ledger')
  check(value.history.every(x=>object(x) && validId(x.releaseId) && hash(x.scopeSha256)),'invalid ledger history')
  check((value.stable?.sourceCommit===undefined || commitPin(value.stable.sourceCommit)) &&
    value.history.every(x=>x.sourceCommit===undefined || commitPin(x.sourceCommit)),'invalid ledger commit')
  return value
}
function writeLedger(state,value) {
  const file=ledgerFile(state), temporary=file+'.tmp-'+process.pid
  check(!fs.lstatSync(temporary,{throwIfNoEntry:false}),'stale ledger temporary')
  fs.writeFileSync(temporary,JSON.stringify(value,null,2)+'\n',{flag:'wx'})
  fs.renameSync(temporary,file)
}
function inventory(dir) {
  return fs.readdirSync(dir).filter(n=>n.endsWith('.scope.json')).map(n=>n.slice(0,-11)).filter(validId).sort()
    .map(releaseId=>({releaseId,observedScopeSha256:sha(read(path.join(dir,releaseId+'.scope.json'))),verified:false}))
}
function stableView(ledger,releases) {
  const known=new Set(releases.map(r=>r.releaseId))
  const stable=ledger.stable && known.has(ledger.stable.releaseId) ? ledger.stable : null
  const previous=[...ledger.history].reverse().find(x=>known.has(x.releaseId) && x.releaseId!==stable?.releaseId) ?? null
  return {stable,previousStable:previous}
}
// Read-only view of what the host is configured to load. Never a loading proof.
function configuredEntry(workspace,profilePatch) {
  check(typeof profilePatch==='string' && path.resolve(profilePatch)===profilePatch,'canonical profile patch required')
  const st=fs.lstatSync(profilePatch)
  check(st.isFile() && st.nlink===1 && fs.realpathSync.native(profilePatch)===profilePatch,'unsafe profile patch')
  const relative=path.relative(workspace,profilePatch)
  check(path.isAbsolute(relative) || relative.startsWith('..'+path.sep),'profile patch must be outside the workspace')
  const lines=fs.readFileSync(profilePatch,'utf8').split(/\r?\n/), at=lines.indexOf('    - id: workspace-host')
  check(at>=0,'no workspace-host entry')
  const name=lines.slice(at+1,at+8).find(line=>/^\s+name: '/.test(line))
  check(typeof name==='string','no entry name')
  const entry=name.trim().replace(/^name:\s*/,'').replace(/^'|'$/g,'')
  const release=entry.match(/author-releases\/([a-z0-9][a-z0-9_-]{0,63})\//i)
  return {entry,releaseId:release?release[1]:null,line:at+1,readOnly:true,live:false,verified:false,
    note:'只读读取 profile 配置，显示宿主被配置加载的版本；不等于已实际加载，也不构成授权'}
}
// Windows editors and PowerShell add a UTF-8 BOM; strip it before parsing a request file.
const text=bytes=>bytes.toString('utf8').replace(/^\uFEFF/,'')
export function workspaceVersion(req) {
  const {workspace,action,baseId,baseScopeSha256,historyId,historyScopeSha256}=req
  check(typeof workspace==='string' && path.resolve(workspace)===workspace,'canonical workspace required')
  const state=path.join(workspace,'.autoresearch'), dir=path.join(state,'author-releases')
  for (const p of [workspace,state,dir]) directory(p)
  const info={action,authorized:false,executed:false,liveHostVerified:false,approved:false}
  if (action==='list'||action==='status') {
    const ledger=readLedger(state), releases=inventory(dir), {stable,previousStable}=stableView(ledger,releases)
    const git=sourceGit(workspace)
    const marked=releases.map(r=>({...r,stable:r.releaseId===stable?.releaseId}))
    // 版本 ↔ 本地提交的对应关系只来自 ledger（最新一条同编号记录为准），不从 scope 推。
    const releaseSourceCommits={}
    for (const item of ledger.history) if (item.sourceCommit) releaseSourceCommits[item.releaseId]=item.sourceCommit
    if (stable?.sourceCommit) releaseSourceCommits[stable.releaseId]=stable.sourceCommit
    const view={...info,releases:marked,stable,previousStable,releaseSourceCommits,localFrameworkGit:git,
      unpublished:git?{dirty:git.dirty,changed:git.changed,untracked:git.untracked}:null}
    if (action==='list') return view
    return {...view,configured:req.profilePatch?configuredEntry(workspace,req.profilePatch):null}
  }
  if (action==='mark') {
    const {releaseId,scopeSha256,note,at,sourceCommit}=req
    check(typeof note==='undefined'||(typeof note==='string'&&note.length<=200),'invalid note')
    check(typeof at==='undefined'||(typeof at==='string'&&!Number.isNaN(Date.parse(at))),'invalid timestamp')
    check(typeof sourceCommit==='undefined'||commitPin(sourceCommit),'invalid source commit')
    load(dir,workspace,releaseId,scopeSha256)
    const ledger=readLedger(state)
    const entry={releaseId,scopeSha256,at:at??new Date().toISOString(),note:note??null,
      ...(sourceCommit?{sourceCommit}:{})}
    ledger.stable=entry
    ledger.history=[...ledger.history.filter(x=>x.releaseId!==releaseId),entry].slice(-50)
    writeLedger(state,ledger)
    const releases=inventory(dir)
    return {...info,stable:entry,previousStable:stableView(ledger,releases).previousStable,
      releaseSourceCommits:Object.fromEntries(ledger.history.filter(x=>x.sourceCommit).map(x=>[x.releaseId,x.sourceCommit])),
      ledger:ledgerFile(state),note:'只记录稳定指针；摘要仍须独立审核固定，本操作不部署、不切换运行版本'}
  }
  check(['inspect','compare','prepare','restore'].includes(action),'unknown action')
  const current=load(dir,workspace,baseId,baseScopeSha256)
  if (action==='inspect') return {...info,baseId,baseScopeSha256,parent:path.basename(current.base),fileCount:Object.keys(current.files).length,
    delta:diff(current.before,current.files),localFrameworkGit:sourceGit(workspace)}
  if (action==='prepare') return {...info,localFrameworkGit:sourceGit(workspace),...stageWorkspaceRelease(req)}
  const history=load(dir,workspace,historyId,historyScopeSha256), delta=diff(current.files,history.files)
  if (action==='compare') return {...info,baseId,historyId,delta}
  return {...info,...restore(req,dir,current,history,delta)}
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    check(process.argv.length===3,'expected request JSON')
    console.log(JSON.stringify(workspaceVersion(JSON.parse(text(read(path.resolve(process.argv[2]))))),null,2))
  } catch (err) { console.error(err.message); process.exitCode=1 }
}
