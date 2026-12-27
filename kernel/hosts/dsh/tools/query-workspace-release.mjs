// GENERATED-BY: independent maintenance
// LAST-EDIT: 2026-12-17
// PURPOSE: Read the live service only from an existing trusted host context.
// CUMULATIVE-DELTA: Bind the prepared fragment to a live workspace, session and process.
import path from 'node:path'
import {createHash} from 'node:crypto'

// No Loader import, endpoint, automatic mounting or authorization from a saved packet.
export async function queryWorkspaceRelease(ctx, prepared, sessionId) {
  const query=prepared?.runtime_query
  const root=prepared?.workspace, digest=prepared?.fragment_sha256
  if (prepared?.ok!==true || prepared.status!=='fragment-ready-not-loaded' ||
      query?.schema!=='workspace-host-query/v1' || query.transport!=='host-context-only' ||
      query.authorized!==false || !/^session-[a-zA-Z0-9_-]+$/.test(sessionId) || query.target_session!==sessionId ||
      typeof root!=='string' || !path.isAbsolute(root) || !/^[a-f0-9]{64}$/.test(digest)) throw Error('query: invalid scope')
  const key=path.resolve(root).replaceAll('\\','/').toLowerCase()
  const slot='workspaceHost_'+createHash('sha256').update(key).digest('hex').slice(0,16)
  const api=ctx.get(slot,false)
  if (!api || typeof api.releaseObservation!=='function') throw Error('query: unavailable')
  const result=await api.releaseObservation(sessionId)
  if (ctx.get(slot,false)!==api || result.schema!=='workspace-host-release-observation/v1' ||
      result.host_pid!==process.pid || result.project_root!==root || result.target_session!==sessionId ||
      result.observed_session_id!==sessionId || result.candidate_sha256!==digest || result.authorized!==false ||
      result.read_only!==true || result.model_behavior_verified!==false) throw Error('query: scope changed')
  return result
}
