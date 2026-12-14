// GENERATED-BY: DSH 2026-12-14
// LAST-EDIT: 2026-12-14，工作区工具集。
// PURPOSE: 仅向工作区开放登记查询和试验登记，不提供执行和验证。
// ORIGIN: kernel/autoresearch/tool_catalog.py 的 list/register 接口。
// CUMULATIVE-DELTA: 固定模块路径、串行登记、显式无执行器。
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { realpath, mkdir, lstat } from 'node:fs/promises'
const run = promisify(execFile)
const script = fileURLToPath(new URL('../../../../autoresearch/tool_catalog.py', import.meta.url))
const scope = '.autoresearch/tool-scaffolds'
const capabilities = new Set(['power_on','remote_execute','train_launch','eval_launch','runtime_change'])
export function workspaceCatalog(root, python) {
  if (!path.isAbsolute(root) || !path.isAbsolute(python)) throw new Error('absolute paths required')
  let tail = Promise.resolve()
  async function invoke(argv) {
    const parent = path.join(root,'.autoresearch')
    if (path.relative(parent,await realpath(parent))) throw new Error('redirected workspace')
    const registry = await lstat(path.join(parent,'tool_registry.json')).catch(err=>{if(err.code!=='ENOENT') throw err})
    if (registry && !registry.isFile()) throw new Error('invalid registry')
    if (argv.includes('--mode=new')) {
      const target = path.join(root,scope)
      await mkdir(target).catch(err=>{if(err.code!=='EEXIST') throw err})
      if (path.relative(target,await realpath(target))) throw new Error('redirected scope')
    }
    const cmd = ['-I','-X','utf8','-B',script,'--root',root,'--registry','.autoresearch/tool_registry.json',...argv]
    let stdout
    try { ({stdout} = await run(python,cmd,{cwd:path.dirname(script),windowsHide:true,timeout:15000,maxBuffer:2097152})) }
    catch (err) {
      if (err.code !== 1 || !err.stdout || err.killed) throw err
      const result = JSON.parse(err.stdout)
      if (result.ok !== false) throw err
      return result
    }
    const result = JSON.parse(stdout)
    if (result.ok !== true) throw new Error('catalog response unavailable')
    return result
  }
  return {
    async gap(capability) {
      if (!capabilities.has(capability)) throw new Error('invalid capability')
      await tail
      const data = await invoke(['list'])
      if (!Array.isArray(data.tools)) throw new Error('catalog list unavailable')
      const tools = data.tools.filter(t => t.capability === capability)
      return {ok:true,capability,tools,registry_gap:!tools.some(t=>t.registry_runnable===true),executor_available:false,available:false,note:data.note}
    },
    register({id,capability,purpose,source,mode}) {
      const task = tail.then(async () => {
        if (!/^[a-z][a-z0-9-]{2,39}$/.test(id) || !capabilities.has(capability) || !['new','adopt'].includes(mode) || !purpose.trim() || /[\r\n\0]/.test(purpose)) throw new Error('invalid registration')
        const file = mode === 'new' ? `${scope}/${id}.py` : source
        if (!file || path.isAbsolute(file) || file.includes(':') || file.split(/[\\/]/).includes('..')) throw new Error('invalid source')
        if (mode === 'adopt' && path.relative(path.join(root,file),await realpath(path.join(root,file)))) throw new Error('redirected source')
        const result = await invoke(['register',`--mode=${mode}`,`--id=${id}`,`--path=${file}`,`--purpose=${purpose}`,`--capability=${capability}`,...(mode==='new'?[`--scope=${scope}`]:[])])
        if (result.ok && (result.status!=='experimental' || result.id!==id)) throw new Error('unexpected registration response')
        return {...result,executor_available:false,available:false}
      })
      tail = task.catch(()=>{})
      return task
    },
  }
}
