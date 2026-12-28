// Trusted host only. No CLI, model mutation tool, profile discovery or automatic mounting.
// Pass reviewed author-release scope data from the deployment owner, never tool arguments.
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {createHostBindings} from '../../../adapters/dsh-source/dsh-self-repair/host.mjs'
import {createOneUseControl} from './author-release-control.mjs'

const sha = x => createHash('sha256').update(x).digest('hex')
const check = (ok,msg) => { if (!ok) throw Error('workspace-release: '+msg) }
const entry = 'kernel/hosts/dsh/plugins/workspace-host/index.mjs'
const hash = x => typeof x==='string' && /^[a-f0-9]{64}$/.test(x)
const id = x => typeof x==='string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(x)

async function verifyTree(dir,files,complete) {
  check(await fs.realpath(dir)===dir && hash(files[entry]),'invalid tree')
  for (const [name,digest] of Object.entries(files)) {
    check(name.split('/').every(p=>/^[\p{L}\p{N}_.-]+$/u.test(p)&&!p.endsWith('.')) && hash(digest),'invalid file')
    const file=path.join(dir,name), st=await fs.lstat(file)
    check(st.isFile() && st.nlink===1 && await fs.realpath(file)===file && sha(await fs.readFile(file))===digest,'drift '+name)
  }
  if (complete) for (const f of await fs.readdir(dir,{recursive:true,withFileTypes:true})) {
    const key=path.relative(dir,path.join(f.parentPath,f.name)).split(path.sep).join('/')
    check(f.isDirectory() || (f.isFile() && Object.hasOwn(files,key)),'unexpected release file')
  }
}

// The original directory advances with each release; frameworkRoot remains the configuration root.
function delta(s,bytes,frameworkRoot,scopeSha256) {
  const text=bytes.toString('utf8'), lines=text.split(/\r?\n/), at=lines.indexOf('    - id: workspace-host')
  const line=dir=>`      name: '${pathToFileURL(path.join(dir,entry)).href}'`
  const from=line(s.base), to=line(s.release)
  check(Buffer.from(text).equals(bytes) && at>=0 && text.match(/^\s*- id: workspace-host\s*$/gm)?.length===1 &&
    lines[at+1]===from && text.split(from).length===2 && !text.includes(to) &&
    lines[at+2]==='      disabled: false' && lines[at+3]==='      config:' && lines[at+4]==='        enabled: true' &&
    lines[at+5]===`        projectRoot: '${s.root}'` && lines[at+6]===`        frameworkRoot: '${frameworkRoot}'` &&
    lines.slice(0,at).some(l=>l.startsWith('# GENERATED-BY: gen-profile-patch.mjs')),'unexpected profile entry')
  return Object.freeze({workspace:s.root,release:path.basename(s.release),line:at+2,from,to,
    before:sha(bytes),after:sha(text.replace(from,to)),scopeSha256})
}

const entries = {
  'workspace-host':entry,
  'framework-repair':'kernel/hosts/dsh/plugins/framework-repair/index.mjs',
  'status-review':'kernel/hosts/dsh/plugins/status-review/index.mjs',
  'plan-author':'kernel/hosts/dsh/plugins/plan-author/index.mjs',
  'communication':'kernel/adapters/dsh-source/dsh-communication/index.js',
  'work-round':'kernel/adapters/dsh-source/dsh-work-round/index.mjs',
  'tool-catalog':'kernel/adapters/dsh-source/dsh-tool-catalog/index.js'
}

export function attachWorkspaceRelease(ctx,{workspace,frameworkRoot:framework,owner,target}) {
  // owner/target 既可以是固定会话 id，也可以是 '*'（角色模式）：
  //   '*' 表示「发起者 = 任意本工作区根会话」「观察目标 = 本工作区另一个空闲根会话（必须唯一）」。
  // 角色模式不放宽任何一条实质校验：仍要求逐次审核摘要、danger-full-access、一次性 callId、其余会话空闲。
  const role=value=>value==='*'
  check([workspace,framework].every(p=>typeof p==='string' && path.isAbsolute(p) && path.resolve(p)===p) &&
    workspace!==framework && typeof owner==='string' && owner.trim() && typeof target==='string' && target.trim() &&
    (role(owner)||role(target)||owner!==target),'invalid host scope')
  const releases=path.join(workspace,'.autoresearch','author-releases')
  check(framework===path.join(workspace,'framework') || path.dirname(framework)===path.dirname(workspace),'untrusted framework layout')
  const slot='workspaceHost_'+sha(workspace.replaceAll('\\','/').toLowerCase()).slice(0,16)
  const service=()=>ctx.get(slot,false)
  const status=Object.freeze({inspect(root){
    return {attached:root===workspace && ctx.get('workspaceReleaseStatus',false)===status,
      observationAvailable:root===workspace && typeof service()?.releaseObservation==='function',authorized:false}
  }})
  check(!ctx.get('workspaceReleaseStatus',false),'already attached')
  ctx.provide('workspaceReleaseStatus',status) // never publish the writer
  let busy=false
  return async function deploy(exec,scope) {
    check(!busy,'busy'); busy=true
    try {
      const raw=JSON.stringify(scope), s=JSON.parse(raw), staged=d=>path.dirname(d)===releases && id(path.basename(d)) && path.join(releases,path.basename(d))===d
      check(s.root===workspace && staged(s.release) && (s.base===framework || staged(s.base)) && s.base!==s.release,'invalid release scope')
      const b=createHostBindings(ctx,{repoRoot:framework}), profile=b.profileContext
      const approval=ctx.get('approval',false), agent=exec?.agent
      const rootFor=session=>[...ctx.agents.roots()].filter(a=>a.session?.id===session && a.session.header?.cwd && path.resolve(a.session.header.cwd)===workspace)
      // 角色模式下发起者就是本次调用的根会话；观察目标是本工作区里「另一个」根会话。
      const ownerSession=role(owner)?agent?.session?.id:owner
      const otherRoots=role(target)?[...ctx.agents.roots()].filter(a=>a!==agent && a.session?.id && a.session.header?.cwd && path.resolve(a.session.header.cwd)===workspace):rootFor(target)
      // 角色模式：观察目标必须是「宿主真的能观察」的那个会话。workspace-host 在 companion 模式下只认
      // externalObserver.rootSessionIds 里钉死的那一个，所以这里逐个试 releaseObservation（只读），
      // 谁能观察就用谁；两者都没命中就明确报错，而不是拿一个看起来合理的会话硬上。
      let observed
      if(role(target)){
        const probe=service()
        check(typeof probe?.releaseObservation==='function','release observation unavailable')
        for(const candidate of otherRoots){
          try{ await probe.releaseObservation(candidate.session.id); observed=candidate; break }catch{}
        }
        check(observed,'no observable root session: workspace-host is pinned to another session')
      }else observed=otherRoots[0]
      check(!role(target)||otherRoots.length>=1,'invalid observation target')
      // 每个条件单独报错，出问题能一眼看出是哪一条挡住，不用猜。
      // 静默条件：只有「本工作区的根会话」必须空闲——正在跑的子会话不阻塞换版（换的是它们下次重载时才生效的入口）。
      // 发起者的整条祖先链都不算「忙」：驱动本次调用的父会话、祖父会话在等待期间本来就是 running。
      const ancestors=(()=>{const out=new Set(),seen=new Set();let id=agent?.session?.header?.parentSession
        while(id&&!seen.has(id)){seen.add(id);out.add(id)
          const next=[...ctx.agents.list()].find(x=>x.session?.id===id)?.session?.header?.parentSession
          id=next}
        return out})()
      const quiet=a=>a===agent || a.status==='idle' || ancestors.has(a.session?.id) ||
        a.session?.header?.origin==='subagent' || Boolean(a.session?.header?.parentSession) ||
        a.session?.header?.origin==='subagent' || Boolean(a.session?.header?.parentSession)
      const live=()=>{
        const agents=[...ctx.agents.list()]
        const me=ctx.agents.get(ownerSession===agent?.session?.id?agent.id:'')??rootFor(ownerSession)[0]
        const others=role(target)?[...ctx.agents.roots()].filter(a=>a!==agent && a.session?.id && a.session.header?.cwd && path.resolve(a.session.header.cwd)===workspace):rootFor(target)
        return status.inspect(workspace).attached && ctx.get('profileContext',false)?.patchPath===profile?.patchPath &&
          approvalReady(ctx.get('approval',false))===approvalReady(approval) &&
          me===agent && others.length>=1 && others.includes(observed) &&
          agents.includes(agent) && agents.includes(observed) && agents.every(a=>ctx.agents.get(a.id)===a && quiet(a))
      }
      const why=()=>{
        const agents=[...ctx.agents.list()]
        const me=ctx.agents.get(ownerSession===agent?.session?.id?agent.id:'')??rootFor(ownerSession)[0]
        const others=role(target)?[...ctx.agents.roots()].filter(a=>a!==agent && a.session?.id && a.session.header?.cwd && path.resolve(a.session.header.cwd)===workspace):rootFor(target)
        if(!status.inspect(workspace).attached)return 'release status not attached'
        if(ctx.get('profileContext',false)?.patchPath!==profile?.patchPath)return 'profile context changed'
        if(approvalReady(ctx.get('approval',false))!==approvalReady(approval))return 'approval service changed'
        if(me!==agent)return 'caller is not the configured owner'
        if(others.length<1)return 'no other live root session in workspace'
        if(!others.includes(observed))return 'observation target changed'
        if(!agents.includes(agent)||!agents.includes(observed))return 'agent detached'
        const busy=agents.filter(a=>!(ctx.agents.get(a.id)===a&&quiet(a))).map(a=>a.session?.header?.origin??'agent')
        if(busy.length)return 'another root session is busy: '+busy.join(',')
        return 'unknown'
      }
      const approvalReady=a=>typeof a?.request==='function'
      check(profile?.dir && profile.patchPath===path.resolve(profile.dir,'cordis.patch.yml') && agent && exec.callId && exec.signal,
        'busy or unavailable approval/context')
      check(live(),'busy or unavailable approval/context: '+why())
      const patch=await fs.lstat(profile.patchPath)
      check(patch.isFile() && patch.nlink===1 && await fs.realpath(profile.patchPath)===profile.patchPath,'invalid profile file')
      const boot=await b.resolveAppBoot()
      check(boot?.module?.reconcileProfilePatches && boot.module.readProfilePatches,'no public loader')
      return await b.exclusive(async()=>{
        const verify=async()=>{
          await verifyTree(s.base,s.before,s.base!==framework)
          await verifyTree(s.release,s.files,true)
        }
        await verify()
        const plan=delta(s,(await b.readPatch()).bytes,framework,sha(raw))
        const original=service()
        let baseline
        async function observe(key) {
          const api=service(), o=await api.releaseObservation(observed.session.id), next=key==='candidate'
          check(api===service() && (!next || api!==original) && o.schema==='workspace-host-release-observation/v1' && o.read_only===true && o.authorized===false &&
            o.host_pid===process.pid && o.project_root===workspace && o.framework_root===framework && o.target_session===observed.session.id && o.observed_session_id===observed.session.id &&
            o.profile_sha256===(next?plan.after:plan.before) && o.tool_names.includes('workspace_framework_repair'),'wrong observation')
          const expected=s.expected[key], files=next?s.files:s.before
          const names=Object.keys(o.fingerprints)
          check(['workspace-host','plan-author','work-round'].every(name=>Object.hasOwn(expected,name)) &&
            Object.keys(entries).every(name=>name==='tool-catalog'||names.includes(name)) &&
            Object.keys(expected).every(name=>names.includes(name)) && (!baseline || Object.keys(baseline).every(name=>names.includes(name))), 'incomplete fingerprints')
          for (const name of names) {
            check(Object.hasOwn(entries,name),'unknown fingerprint')
            const file=entries[name], f=o.fingerprints[name], fp=expected[name], prior=baseline?.[name]
            // Old scopes pin only three apply functions. For omitted entries require
            // unchanged, manifest-pinned bytes and the same live apply across reloads.
            check(hash(files[file]) && f?.enabled===true && f.disk_contains_apply===true &&
              f.disk_entry_sha256===files[file] && hash(f.memory_apply_sha256) &&
              (fp ? fp.disk_entry_sha256===files[file] && fp.memory_apply_sha256===f.memory_apply_sha256 :
                s.before[file]===s.files[file] && (!next || prior) && (!prior || prior.memory_apply_sha256===f.memory_apply_sha256)) &&
              (next || !prior || prior.memory_apply_sha256===f.memory_apply_sha256),'fingerprint '+name)
          }
          baseline ??= structuredClone(o.fingerprints)
          return o.fingerprints
        }
        async function refresh(key) {
          const r=await b.reconcileInside({appBoot:boot.module,requiredIds:['workspace-host']})
          check(!r.failures.length && !r.warnings.length,'reload failed')
          return observe(key)
        }
        await observe('original')
        const tx=await createOneUseControl(b,plan,exec,live,observed.session.id).openApprovedTransaction(plan)
        try {
          await verify(); await observe('original'); await exec.verifyReview?.()
          check(original===service() && live(),'stale host')
          try {
            await tx.commit()
            const fingerprints=await refresh('candidate')
            await verify()
            check((await b.readPatch()).sha256===plan.after && live() && !exec.signal.aborted,'postflight drift')
            return {state:'loaded',plan,fingerprints,model_behavior_verified:false}
          } catch (cause) {
            const current=(await b.readPatch()).sha256
            check(current===plan.after || current===plan.before,'rollback conflict; no overwrite')
            if (current===plan.after) await tx.rollback()
            await refresh('original'); await verifyTree(s.base,s.before,s.base!==framework)
            check((await b.readPatch()).sha256===plan.before,'rollback not verified')
            throw Error('workspace-release: original restored',{cause})
          }
        } finally { await tx.close() }
      })
    } finally { busy=false }
  }
}
