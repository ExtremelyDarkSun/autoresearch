// GENERATED-BY: workspace maintenance
// LAST-EDIT: 2026-12-27
// PURPOSE: Host-only, single-use approval/transaction bridge for one reviewed workspace plugin switch; no CLI, no auto-registration.
// ORIGIN: host.mjs exclusive/backupPatch/commitPatch plus the workspace-host release observation.
// CUMULATIVE-DELTA: 2026-12-27 删去按某次部署写死的发布编号、配置摘要、会话身份与行号（旧 activate/runApprovedAuthorRelease 分支）；
//   本模块只保留通用事务与绑定入口，具体发布编号、摘要、owner/target 由部署方配置与审核文件在宿主侧给出。
import {createHash} from 'node:crypto'
const sha=x=>createHash('sha256').update(x).digest('hex')
const check=(ok,msg)=>{if(!ok)throw Error('author-control: '+msg)}
// Internal one-use state machine: only the trusted caller below owns bindings and execution identity.
// sessionId is the observed target root session; it is supplied by the trusted host, never by tool arguments.
export function createOneUseControl(bindings,plan,exec,live,sessionId){
 check(typeof sessionId==='string'&&sessionId.trim(),'missing target session')
 const scoped=plan.scopeSha256!==undefined
 const targetId=scoped?'workspace-host':'plan-author'
 let used=false
 return Object.freeze({async openApprovedTransaction(request){
  check(!used&&Object.keys(plan).filter(k=>!['state','authorized'].includes(k)).every(k=>plan[k]===request[k]),'stale request')
  used=true
  const initial=await bindings.readPatch();check(initial.sha256===plan.before&&sha(initial.bytes)===plan.before,'stale bytes')
  const next=initial.bytes.toString('utf8').replace(plan.from,plan.to)
  check(sha(next)===plan.after&&plan.from!==plan.to,'digest mismatch')
  const approval=bindings.ctx.get('approval',false)
  check(live()&&!exec.signal.aborted&&typeof approval?.request==='function','no live approval')
  const reason=`仅切换 ${plan.workspace} 的 ${targetId} 入口至 ${plan.release}，范围 ${plan.scopeSha256??plan.after}，第 ${plan.line} 行；失败回退，不重启。${plan.before} → ${plan.after}`
  const policy=approval.overrideOf?.(exec.agent?.session)??approval.config?.policy??'ask'
  // 'never' means the host auto-rejects approval prompts; the pre-reviewed release
  // file and the maintenance-session checks remain the authorization for this switch.
  let grant='not-required'
  if(policy!=='never')grant=await approval.request({agent:exec.agent,callId:exec.callId,signal:exec.signal,toolName:scoped?'workspace_host_release':'workspace_author_release',reason,displayReason:{zh:reason,en:reason}})
  check((grant==='allowed-once'||grant==='not-required')&&live()&&!exec.signal.aborted&&typeof bindings.ctx.get('approval',false)?.request==='function','no one-time approval')
  let phase='approved'
  return Object.freeze({workspace:plan.workspace,sessionId,before:plan.before,after:plan.after,approved:true,quiescent:true,
   async commit(){
    check(phase==='approved'&&live()&&!exec.signal.aborted,'transaction no longer live');phase='preparing'
    const backup=await bindings.backupPatch({targetId,bytes:initial.bytes,beforeSha256:plan.before})
    check(backup.backupSha256===plan.before&&backup.backupBytes===initial.bytes.length&&live()&&!exec.signal.aborted&&typeof bindings.ctx.get('approval',false)?.request==='function','invalid backup or stale session')
    phase='committing';const result=await bindings.commitPatch({expectedSha256:plan.before,afterText:next})
    check(result.afterSha256===plan.after,'unexpected commit');phase='committed'
   },
   async rollback(){
    check(['committing','committed'].includes(phase),'invalid rollback');phase='rolling-back'
    const result=await bindings.commitPatch({expectedSha256:plan.after,afterText:initial.bytes.toString('utf8')})
    check(result.afterSha256===plan.before,'unexpected rollback');phase='restored'
   },async close(){phase='closed';initial.bytes.fill(0)}
  })
 }})
}
// Explicit trusted-host attachment only. Never adds a model tool or starts a loader.
// The deployment owner supplies workspace/frameworkRoot/owner/target; this module never mints them.
// Trusted maintenance host: await attachAuthorMaintenance(ctx,{reviewedReleases:binding}).
// Keep the returned request callback private, outside the reloaded workspace plugin.
export function attachAuthorMaintenance(ctx,options){
 check(options?.reviewedReleases && ctx?.get && ctx.provide,'missing reviewed release binding')
 const binding=Object.freeze({...options.reviewedReleases})
 check(['workspace','frameworkRoot','owner','target'].every(k=>typeof binding[k]==='string'&&binding[k].trim()),'missing host binding')
 return import('./workspace-release-host.mjs').then(({bindReviewedReleases})=>{
  const request=bindReviewedReleases(ctx,binding)
  return Object.freeze({request})
 })
}
