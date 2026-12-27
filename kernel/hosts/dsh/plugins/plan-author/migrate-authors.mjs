// GENERATED-BY: topic author maintenance
// LAST-EDIT: 2026-12-24
// PURPOSE: prepare a reviewed, offline migration without touching legacy records
// ORIGIN: host plan-author schema 2 and topic-store schema 1
// CUMULATIVE-DELTA: preserve provenance, refuse implicit or cross-parent adoption
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {digest,fingerprint,nonempty,putOnce} from './ledger.mjs'
const hash=s=>createHash('sha256').update(s).digest('hex')
// Called by a maintenance host, not exposed to the research agent. Source membership
// must be verified outside the old state: legacy records never carried a topic id.
export async function migrateAuthors({stateDir,agent,resolveAuthorBinding,verifySource,selectedChildId,selection,expectedDigest}) {
 const binding=await resolveAuthorBinding(agent),parentSessionId=agent.session.id
 const {workspace,topic,generation}=binding??{}
 if(!nonempty(workspace)||!path.isAbsolute(workspace)||!nonempty(topic)||!Number.isSafeInteger(generation)||generation<1||!nonempty(parentSessionId)||!nonempty(selectedChildId)||!Array.isArray(selection)||!selection.length) throw Error('MIGRATION_BINDING_REQUIRED')
 const file=path.join(stateDir,'topic-authors',digest(['topic-author',workspace,topic])+'.json')
 const sources=[],workflows=[],context=[],seen=new Set()
 let selected
 for(const {workflowId,summary,evidence} of selection) {
   if(![workflowId,summary,evidence].every(nonempty)||seen.has(workflowId)) throw Error('MIGRATION_INVALID_SELECTION')
   seen.add(workflowId)
   const raw=await fs.readFile(path.join(stateDir,hash(parentSessionId+'\n'+workflowId).slice(0,16)+'.json'))
   const r=JSON.parse(raw)
   if(r.parentSessionId!==parentSessionId||r.workflowId!==workflowId||!nonempty(r.childId)||r.stopUnconfirmed||!nonempty(r.plan_text)||hash(r.plan_text)!==r.plan_sha256||!Number.isSafeInteger(r.revision)||r.revision<1||r.version!=='v'+r.revision||!Number.isSafeInteger(r.turns)||r.turns<1||!nonempty(r.route)) throw Error('MIGRATION_INVALID_SOURCE')
   const src={childId:r.childId,parentSessionId,workflowId,plan_sha256:r.plan_sha256,state_sha256:hash(raw)}
   if(await verifySource({binding,source:{...src},selected:r.childId===selectedChildId,evidence})!==true) throw Error('MIGRATION_UNVERIFIED_SOURCE')
   if(r.childId===selectedChildId) {if(selected)throw Error('MIGRATION_DUPLICATE_CHILD');selected=r}
   sources.push(src);workflows.push({...r,originalChildId:r.childId,childId:selectedChildId})
   context.push({workflowId,version:r.version,summary,evidence})
 }
 if(!selected||JSON.stringify(context).length>24000) throw Error('MIGRATION_SELECTION_REQUIRED')
 const snapshot={schemaVersion:1,...binding,parentSessionId,childId:selectedChildId,route:selected.route,turns:selected.turns,historyChars:selected.historyChars??0,stopUnconfirmed:false,workflows,migration:{sources,context:JSON.stringify(context)}}
 const checksum=fingerprint(snapshot)
 if(expectedDigest===undefined)return {preview:true,checksum,sources,selectedChildId}
 if(checksum!==expectedDigest) throw Error('MIGRATION_CHANGED')
 await fs.mkdir(path.dirname(file),{recursive:true});const lock=file+'.lock'
 await fs.writeFile(lock,String(process.pid),{flag:'wx'})
 try {
   if(fingerprint(await resolveAuthorBinding(agent))!==fingerprint(binding))throw Error('MIGRATION_BINDING_CHANGED')
   for(const s of sources) if(hash(await fs.readFile(path.join(stateDir,hash(parentSessionId+'\n'+s.workflowId).slice(0,16)+'.json')))!==s.state_sha256)throw Error('MIGRATION_CHANGED')
   if(!await putOnce(file,{...snapshot,updatedAt:new Date().toISOString()}))throw Error('MIGRATION_TARGET_EXISTS')
   return {preview:false,checksum,file}
 } finally { await fs.unlink(lock) }
}
