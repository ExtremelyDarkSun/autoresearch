// Explicit host-side plugin; install outside workspace-host's reload scope.
// Trust only loader configuration and the native tool execution context.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {attachAuthorMaintenance} from '../../tools/author-release-control.mjs'

export const name='workspace-maintenance'
export const inject=['agents','profileContext','sandboxPolicy','approval','hmr']
const check=(ok,why)=>{if(!ok)throw Error('workspace-maintenance: '+why)}

export async function apply(ctx,config={}) {
  if(config.enabled!==true)return
  const {workspace,frameworkRoot,owner,target}=config.binding??{}
  check([workspace,frameworkRoot,owner,target].every(x=>typeof x==='string'&&x.trim()),'missing host binding')
  const reviewFile=config.reviewFile
  check(typeof reviewFile==='string' && path.isAbsolute(reviewFile) && path.resolve(reviewFile)===reviewFile &&
    [workspace,frameworkRoot].every(root=>{
      const rel=path.relative(root,reviewFile)
      return path.isAbsolute(rel) || rel.startsWith('..'+path.sep)
    }),'review file must be outside workspace and framework')
  async function pin(release){
    const st=await fs.lstat(reviewFile)
    check(st.isFile() && st.nlink===1 && st.size<=1024*1024 && await fs.realpath(reviewFile)===reviewFile,'unsafe review file')
    const record=JSON.parse(await fs.readFile(reviewFile,'utf8'))
    check(record.workspace===workspace && record.frameworkRoot===frameworkRoot && record.owner===owner && record.target===target &&
      record.reviewed && Object.hasOwn(record.reviewed,release),'unreviewed request')
    const digest=record.reviewed[release]
    check(typeof digest==='string' && /^[a-f0-9]{64}$/.test(digest),'invalid review digest')
    return digest
  }
  const profile=ctx.get('profileContext',false)
  check(profile?.dir && path.isAbsolute(profile.dir),'missing trusted profile')
  const require=createRequire(path.join(profile.dir,'package.json'))
  const {defineTool}=await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href)
  const {request}=await attachAuthorMaintenance(ctx,{reviewedReleases:{workspace,frameworkRoot,owner,target}})
  const lifetime=new AbortController(), mounts=new Map(), consumed=new Set()
  let busy=false
  // owner 为 '*' 时是角色模式：本工作区任意根会话都能发起；固定 id 时仍只认那一个会话。
  function owns(agent){
    const h=agent?.session?.header
    return (owner==='*' || agent?.session?.id===owner) && h?.cwd && path.isAbsolute(h.cwd) && path.resolve(h.cwd)===workspace &&
      h.origin!=='subagent' && !h.parentSession && (h.delegationDepth??0)===0 && ctx.agents.get(agent.id)===agent &&
      [...ctx.agents.roots()].includes(agent)
  }
  function mount({agent}){
    if(lifetime.signal.aborted || !owns(agent) || mounts.has(agent))return
    const tool=defineTool({
      name:'workspace_host_release',
      description:'仅限本工作区的根会话（配置为角色模式）或配置指定的维护根会话。请求切换至已审工作区插件版本，须宿主逐次批准；不接受路径、摘要或授权参数。',
      parameters:{release:{type:'string',required:true,description:'已审发布编号'}},
      output:{schema:{type:'string'},render:(_args,text)=>[{type:'text',text}]},
      isConcurrencySafe:()=>false,
      async execute(args,exec){
        check(!lifetime.signal.aborted,'revoked')
        check(!busy,'busy')
        const release=args?.release
        check(args && Object.keys(args).length===1 && Object.hasOwn(args,'release') && typeof release==='string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(release),'unreviewed request')
        check(exec?.agent===agent && owns(agent) && ctx.get('profileContext',false)===profile &&
          typeof exec.callId==='string' && exec.callId.trim() && !consumed.has(exec.callId) &&
          exec.signal instanceof AbortSignal && !exec.signal.aborted,'invalid maintenance turn')
        check(ctx.get('sandboxPolicy',false)?.resolve({session:agent.session})?.mode==='danger-full-access','file policy denied')
        // The native call ID is a private one-use ticket, never an argument or a service.
        consumed.add(exec.callId);busy=true
        try {
          const signal=AbortSignal.any([lifetime.signal,exec.signal])
          const digest=await pin(release)
          const verifyReview=async()=>{
            check(!signal.aborted && owns(agent) && ctx.get('sandboxPolicy',false)?.resolve({session:agent.session})?.mode==='danger-full-access' && await pin(release)===digest,'review revoked')
          }
          const result=await request({agent,callId:exec.callId,signal,verifyReview},release,digest)
          return JSON.stringify({release,state:result.state,fingerprints:result.fingerprints,model_behavior_verified:false})
        } finally {busy=false}
      }
    })
    mounts.set(agent,agent.ctx.inject(['tools'],scope=>scope.tools.register(tool)))
  }
  const stop=ctx.on('agent/created',mount)
  ctx.effect(()=>async()=>{
    lifetime.abort();stop()
    await Promise.all([...mounts.values()].map(f=>f.dispose()))
    mounts.clear();consumed.clear()
  })
  for(const agent of ctx.agents.list())mount({agent})
}
