// GENERATED-BY: independent release diagnostics
// LAST-EDIT: 2026-12-24 author feedback modules; previously: 2026-12-17 查询本地模块图及缓存边界。此前：2026-12-17
// PURPOSE: capture returned ESM source bytes before isolated Loader imports, never infer them from disk.
// ORIGIN: Node synchronous module hooks, opt-in only
// CUMULATIVE-DELTA: include feedback, ledger and topic-store. Previously: 区分加载、解析和缓存命中。此前：bounded dependency coverage; no runtime bootstrap on import.
import * as Module from 'node:module'
import {createHash} from 'node:crypto'
import {readFileSync,lstatSync,realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const files = ['plugins/workspace-host/switches.mjs','plugins/workspace-host/controls.mjs',
  'plugins/plan-author/feedback.mjs','plugins/plan-author/ledger.mjs','plugins/plan-author/topic-store.mjs',
  'plugins/plan-author/prompt.mjs','plugins/plan-author/result.mjs','tools/topic-binding.mjs']
const urls = new Map(files.map(name=>[new URL(name,import.meta.url).href,name]))
const hash = bytes=>createHash('sha256').update(bytes).digest('hex')
const kernel=new URL('../../',import.meta.url)
const wrapper='hosts/dsh/plugins/workspace-host/index.mjs'
const tracer='hosts/dsh/dependency-observation.mjs'
const key=url=>url?.startsWith(kernel.href)?url.slice(kernel.href.length):null
let active, graph

export function captureDependencyLoads() {
  if (active || !Module.registerHooks) throw Error('dependency hook unavailable')
  const seen=new Map()
  const edges=new Map(),sources=new Map()
  const hook=Module.registerHooks({resolve(spec,context,next){
    const result=next(spec,context)
    const parent=key(context.parentURL),child=key(result.url)
    if(parent && child && child!==tracer){
      if(!edges.has(parent)) edges.set(parent,new Set())
      edges.get(parent).add(child)
    }
    return result
  },load(url,context,next){
    const record=next(url,context)
    const name=key(url)
    if(name && name!==tracer){
      const bytes=record.source
      sources.set(name,!sources.has(name) && record.format==='module' && bytes!=null ? hash(bytes) : null)
    }
    if (urls.has(url)) {
      const bytes=record.source
      seen.set(url,!seen.has(url) && record.format==='module' && bytes!=null ? hash(bytes) : null)
    }
    return record
  }})
  graph={edges,sources}
  active=seen
  return ()=>{ if(active===seen){hook.deregister();active=undefined;graph=undefined} }
}
export function observeDependencies() {
  const result={}
  for (const [url,name] of urls) {
    let disk=null
    try {
      const p=fileURLToPath(url), info=lstatSync(p)
      if(info.isFile() && info.nlink===1 && info.size<=8388608 && realpathSync.native(p)===p)
        disk=hash(readFileSync(p))
    } catch {}
    const loaded=active?.get(url)??null
    result[name]={loader_source_sha256:loaded,disk_sha256:disk,
      state:!loaded||!disk?'unknown':loaded===disk?'match':'drift'}
  }
  return {scope:'selected-esm-load-source/v1',complete:false,modules:result}
}

// Bounded to dependencies reached from the live wrapper. Loader cache hits without
// a corresponding load hook never acquire an inferred source hash.
export function observeCoverage() {
  const names=JSON.parse(readFileSync(new URL('./dependency-coverage.json',import.meta.url),'utf8'))
  const allowed=new Set(names), seen=new Set(), pending=[wrapper], edges=[]
  let unlisted=0
  while(graph && pending.length){
    const name=pending.pop()
    if(seen.has(name)) continue
    seen.add(name)
    if(!allowed.has(name)) unlisted++
    for(const child of graph.edges.get(name)??[]){
      if(allowed.has(name)&&allowed.has(child)) edges.push([name,child])
      pending.push(child)
    }
  }
  const modules={}
  for(const name of names){
    if(!/^(?:hosts\/dsh|adapters\/dsh-source)\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.m?js(?:\?v=[0-9.]+)?$/.test(name)) throw Error('invalid coverage path')
    let disk=null
    try {
      const p=fileURLToPath(new URL(name,kernel)),info=lstatSync(p)
      if(info.isFile() && info.nlink===1 && info.size<=8388608 && realpathSync.native(p)===p)
        disk=hash(readFileSync(p))
    } catch {}
    const reached=seen.has(name)
    const loaded=reached?graph.sources.get(name)??null:null
    modules[name]={reached,loader_source_sha256:loaded,disk_sha256:disk,
      state:!loaded||!disk?'unknown':loaded===disk?'match':'drift'}
  }
  return {scope:'workspace-local-esm/v1',complete:false,active:!!graph,unlisted,edges,modules}
}
