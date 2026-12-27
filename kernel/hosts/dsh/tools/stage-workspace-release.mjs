// Offline only: node stage-workspace-release.mjs <request.json>
// {workspace,baseId,baseScopeSha256,releaseId,changes:[frameworkRelativePath,...],
//  candidateFingerprints?:{component:{disk_entry_sha256,memory_apply_sha256}}}
// changes may be plugin entry code (.mjs/.js/.cjs under a component root, needs an external
// memory apply fingerprint when changed) or carried files (research.py, kernel/{adapters/dsh-source,
// autoresearch,contracts,hosts/dsh,instructions,roles,templates} .mjs/.cjs/.js/.json/.py/.md, bytes only).
// Material the carry policy excludes is dropped from the new release, never copied forward;
// excludedCount/dropped report that pruning of legacy snapshots.
// Use an independently pinned base and externally measured changed-entry fingerprints.
// Neither staging nor the returned raw scope digest grants permission to load code.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const check = (ok, why) => { if (!ok) throw Error('stage-workspace-release: '+why) }
const hash = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
const record = x => x && typeof x==='object' && !Array.isArray(x)
const device = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i
const plugins = 'kernel/hosts/dsh/plugins/'
const adapters = 'kernel/adapters/dsh-source/'
const entries = {
  'workspace-host':plugins+'workspace-host/index.mjs',
  'framework-repair':plugins+'framework-repair/index.mjs',
  'status-review':plugins+'status-review/index.mjs',
  'plan-author':plugins+'plan-author/index.mjs',
  communication:adapters+'dsh-communication/index.js',
  'work-round':adapters+'dsh-work-round/index.mjs',
  'tool-catalog':adapters+'dsh-tool-catalog/index.js'
}
const roots = Object.values(entries).map(file=>path.posix.dirname(file)+'/')
const valid = key => typeof key==='string' && key.split('/').every(p=>
  /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(p) && !p.endsWith('.') && !device.test(p))
const excluded = /(^|\/)(temp|tmp|verification|topics|store|logs|evidence|node_modules|__pycache__|private|secrets)(\/|$)/i
const carry = key => !excluded.test(key) && (key==='research.py' ||
  /^kernel\/(adapters\/dsh-source|autoresearch|contracts|hosts\/dsh|instructions|roles|templates)\/.+\.(m?js|cjs|json|py|md)$/.test(key))
// Entry code changes move a plugin's apply function and need externally measured fingerprints.
// Carried changes (Python kernel, contracts, instructions, roles, templates, JSON) only move bytes
// inside the release tree; they must never be the only way to smuggle excluded material back in.
const entryCode = key => /\.(m?js|cjs)$/.test(key) &&
  roots.some(root=>key.startsWith(root) && !key.slice(root.length).includes('/'))
const changeable = key => valid(key) && !excluded.test(key) && (entryCode(key) || carry(key))

function directory(dir) {
  check(fs.lstatSync(dir).isDirectory() && fs.realpathSync.native(dir)===dir,'unsafe directory '+dir)
}
function read(file) {
  const st=fs.lstatSync(file)
  check(st.isFile() && st.nlink===1 && fs.realpathSync.native(file)===file,'unsafe file '+file)
  return fs.readFileSync(file)
}
function verifyBase(base, before) {
  directory(base)
  const seen=new Set()
  function walk(dir) {
    for (const item of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,item.name)
      if (item.isDirectory()) { directory(file); walk(file); continue }
      const key=path.relative(base,file).split(path.sep).join('/')
      check(item.isFile() && Object.hasOwn(before,key) && sha(read(file))===before[key],'base drift '+key)
      seen.add(key)
    }
  }
  walk(base)
  check(seen.size===Object.keys(before).length,'incomplete base')
}
function expectedFor(original, before, files, provided) {
  check(record(original) && record(provided),'missing fingerprints')
  const candidate={}, used=new Set()
  for (const name of Object.keys(original)) check(Object.hasOwn(entries,name),'unknown fingerprint')
  for (const [name,key] of Object.entries(entries)) {
    const old=original[name], changed=before[key]!==files[key]
    if (name==='tool-catalog' && !old && !changed) continue
    check(hash(before[key]) && old?.disk_entry_sha256===before[key] && hash(old.memory_apply_sha256),'missing base fingerprint '+name)
    const fp=changed ? provided[name] : old
    check(hash(files[key]) && fp?.disk_entry_sha256===files[key] && hash(fp.memory_apply_sha256),'external fingerprint required '+name)
    if (changed) used.add(name)
    candidate[name]={disk_entry_sha256:files[key],memory_apply_sha256:fp.memory_apply_sha256}
  }
  check(Object.keys(provided).every(k=>used.has(k)),'unexpected fingerprint')
  return {original,candidate,live_host:false}
}

export function stageWorkspaceRelease({workspace,baseId,baseScopeSha256,releaseId,changes,candidateFingerprints={}}) {
  check(typeof workspace==='string' && path.resolve(workspace)===workspace,'canonical workspace required')
  check([baseId,releaseId].every(id=>typeof id==='string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(id) && !device.test(id)) && baseId!==releaseId,'invalid release id')
  check(Array.isArray(changes) && changes.length && changes.every(changeable),'invalid changes')
  const framework=path.join(workspace,'framework'), state=path.join(workspace,'.autoresearch'), dir=path.join(state,'author-releases')
  for (const p of [workspace,framework,state,dir]) directory(p)
  const base=path.join(dir,baseId), release=path.join(dir,releaseId), scopePath=release+'.scope.json'
  check(!fs.lstatSync(release,{throwIfNoEntry:false}) && !fs.lstatSync(scopePath,{throwIfNoEntry:false}),'release conflict')
  const raw=read(base+'.scope.json')
  check(sha(raw)===baseScopeSha256,'base digest mismatch')
  const prior=JSON.parse(raw), before=prior.files
  check(prior.root===workspace && prior.release===base && record(before),'wrong base scope')
  const names=Object.keys(before)
  check(names.every(k=>valid(k) && hash(before[k])),'invalid base manifest')
  verifyBase(base,before)
  const selected=new Set(changes), keys=[...new Set([...names.filter(carry),...changes])].sort()
  check(selected.size===changes.length && new Set(keys.map(k=>k.toLowerCase())).size===keys.length,'duplicate path')
  const payload=new Map(), files={}
  for (const key of keys) {
    const bytes=read(path.join(selected.has(key)?framework:base,key))
    files[key]=sha(bytes)
    check(selected.has(key) ? files[key]!==before[key] : files[key]===before[key], 'unchanged or stale '+key)
    payload.set(key,bytes)
  }
  const expected=expectedFor(prior.expected?.candidate,before,files,candidateFingerprints)
  // Use the same bytes as JSON.stringify(scope) in the host's transaction plan.
  const scope=JSON.stringify({root:workspace,base,release,before,files,expected})
  // Exclusive creation; the scope is the last write. Never clean up another writer's files.
  fs.mkdirSync(release)
  for (const [key,bytes] of payload) {
    const out=path.join(release,key)
    fs.mkdirSync(path.dirname(out),{recursive:true})
    directory(path.dirname(out))
    fs.writeFileSync(out,bytes,{flag:'wx'})
  }
  verifyBase(release,files)
  verifyBase(base,before)
  check(sha(read(base+'.scope.json'))===baseScopeSha256,'stale base scope')
  fs.writeFileSync(scopePath,scope,{flag:'wx'})
  const dropped=names.filter(k=>!carry(k))
  return {releaseId,release,scopePath,scopeSha256:sha(scope),changes,excludedCount:dropped.length,dropped:dropped.slice(0,20),
    authorized:false,executed:false}
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    check(process.argv.length===3,'expected one request JSON file')
    console.log(JSON.stringify(stageWorkspaceRelease(JSON.parse(read(path.resolve(process.argv[2])).toString('utf8').replace(/^\uFEFF/,''))),null,2))
  } catch (err) { console.error(err.message); process.exitCode=1 }
}
