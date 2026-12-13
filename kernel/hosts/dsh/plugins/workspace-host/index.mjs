// GENERATED-BY: session-fb38419a-ee19-4534-bdce-848d4337a396（DSH agent，2026-12-13 15:13 +08:00）。
// LAST-EDIT: 2026-12-13 15:45 +08:00，同一会话；三插件隔离接线与生命周期回归通过。
// PURPOSE: 在独立工作区加载现有研究插件，保留父作用域的工作轮服务。
// ORIGIN: kernel/adapters/dsh-source/dsh-work-round/index.mjs 与现有 plan-author/status-review 插件。
// CUMULATIVE-DELTA: 显式根与便携绑定接线；按项目认领诊断服务；仅隔离 workRound；生命周期随封装释放。
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import * as workRound from '../../../../adapters/dsh-source/dsh-work-round/index.mjs'
import * as planAuthor from '../plan-author/index.mjs'
import * as statusReview from '../status-review/index.mjs'
import { createSyncTopicBindingReader } from '../../tools/topic-binding.mjs'

export const name = 'workspace-host'
export const inject = ['agents', 'subagents', 'tools']
const COMPONENTS = Object.freeze(['plan-author', 'status-review', 'work-round'])
const RESERVED = ['enabled', 'projectRoot', 'frameworkRoot', 'databasePath', 'pythonExecutable', 'pythonExe', 'profileDir']
const fold = value => path.resolve(value).replaceAll('\\', '/').toLowerCase()
const contains = (parent, child) => {
  const rel = path.relative(fold(parent), fold(child))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}
function absolute(key, value) {
  if (typeof value !== 'string' || !path.isAbsolute(value)) throw new Error(`workspace-host: ${key} 必须是显式绝对路径。`)
  return value
}
export function serviceName(projectRoot) {
  return 'workspaceHost_' + createHash('sha256').update(fold(projectRoot)).digest('hex').slice(0, 16)
}

export async function apply(ctx, config = {}) {
  if (config.enabled === false) return
  const projectRoot = await fs.realpath(absolute('projectRoot', config.projectRoot))
  if (!(await fs.stat(projectRoot)).isDirectory()) throw new Error('workspace-host: projectRoot 必须是目录。')
  const frameworkRoot = await fs.realpath(absolute('frameworkRoot', config.frameworkRoot))
  if (!(await fs.stat(frameworkRoot)).isDirectory()) throw new Error('workspace-host: frameworkRoot 必须是目录。')
  const profileDir = absolute('profileDir', config.profileDir)
  const databasePath = absolute('databasePath', config.databasePath)
  const pythonExecutable = absolute('pythonExecutable', config.pythonExecutable)
  const components = config.components ?? COMPONENTS
  if (!Array.isArray(components) || components.length === 0 || new Set(components).size !== components.length
    || components.some(item => !COMPONENTS.includes(item))) throw new Error('workspace-host: components 必须是不重复的固定插件名称。')
  for (const key of ['workRound', 'planAuthor', 'statusReview']) {
    const options = config[key]
    if (options !== undefined && (options === null || typeof options !== 'object' || Array.isArray(options))) {
      throw new Error(`workspace-host: ${key} 必须是配置对象。`)
    }
    if (RESERVED.some(field => Object.hasOwn(options ?? {}, field))) throw new Error(`workspace-host: ${key} 不得覆盖工作区、代码根、数据库、解释器或 profile。`)
  }
  const parentRoot = ctx.get('workRound')?.policy?.()?.projectRoot
  if (typeof parentRoot === 'string' && (contains(parentRoot, projectRoot) || contains(projectRoot, parentRoot))) {
    throw new Error('workspace-host: 项目范围与现有工作轮范围重叠，拒绝重复挂载。')
  }
  const boundTopics = createSyncTopicBindingReader({ workspaceRoot: projectRoot, databasePath, pythonExecutable })
  const scoped = ctx.isolate('workRound')
  const children = []
  const slot = serviceName(projectRoot)
  const current = () => {
    const service = scoped.get('workRound')
    if (service === undefined) throw new Error('workspace-host: 工作轮子插件尚未提供服务。')
    return service
  }
  // Cordis 的唯一服务名同时阻止同一 canonical 工作区被不同版本的封装重复加载。
  // 当前只支持旧项目加一个附加工作区；不隐式放开更多项目之间的范围关系。
  ctx.provide('workspaceHost', Object.freeze({ projectRoot, serviceName: slot }))
  ctx.provide(slot, Object.freeze({
    projectRoot, frameworkRoot, components: [...components],
    async ready() { await Promise.all(children.map(child => child.await())); return { components: [...components], projectRoot } },
    policy: () => current().policy(),
    probe: sessionId => current().probe(sessionId),
    sessionView: sessionId => current().sessionView(sessionId),
    boundTopics: sessionId => boundTopics(projectRoot, sessionId),
    binding: Object.freeze({ databasePath, pythonExecutable, source: new URL('../../tools/topic-binding.mjs', import.meta.url).href }),
  }))
  const common = { enabled: true, projectRoot, profileDir }
  try {
    if (components.includes('plan-author')) children.push(scoped.plugin(planAuthor, { ...config.planAuthor, ...common }))
    if (components.includes('status-review')) children.push(scoped.plugin(statusReview, {
      ...config.statusReview, ...common, databasePath, pythonExecutable,
    }))
    if (components.includes('work-round')) {
      const portableWorkRound = {
        ...workRound,
        apply: (childCtx, options) => workRound.apply(childCtx, options, { boundTopics }),
      }
      children.push(scoped.plugin(portableWorkRound, {
        ...config.workRound, ...common, frameworkRoot, pythonExe: pythonExecutable,
      }))
    }
  } catch (error) {
    await Promise.allSettled(children.map(child => child.dispose()))
    throw error
  }
  ctx.effect(() => async () => { await Promise.allSettled(children.map(child => child.dispose())) })
}
