// Explicit integration for the trusted maintenance host, outside workspace-host's reload scope.
// const request = bindReviewedReleases(ctx, {workspace,frameworkRoot,owner,target})
// For each maintenance turn: await request(exec, reviewedReleaseId, externallyPinnedScopeSha256).
// Keep the callback private. Neither the digest nor the host binding comes from tool arguments.
// No apply hook, automatic mount, approval grant or configuration discovery.
import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {attachWorkspaceRelease} from './workspace-release.mjs'

export function bindReviewedReleases(ctx,binding) {
  const deploy=attachWorkspaceRelease(ctx,binding)
  const dir=path.join(binding.workspace,'.autoresearch','author-releases')
  return async function request(exec,release,digest) {
    if (typeof release!=='string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(release) ||
        typeof digest!=='string' || !/^[a-f0-9]{64}$/.test(digest)) throw Error('invalid reviewed release')
    const file=path.join(dir,release+'.scope.json'), st=await fs.lstat(file)
    if (!st.isFile() || st.nlink!==1 || await fs.realpath(file)!==file) throw Error('invalid scope file')
    const raw=await fs.readFile(file)
    if (createHash('sha256').update(raw).digest('hex')!==digest) throw Error('scope digest mismatch')
    const scope=JSON.parse(raw)
    if (scope.release!==path.join(dir,release)) throw Error('release mismatch')
    return deploy(exec,scope)
  }
}
