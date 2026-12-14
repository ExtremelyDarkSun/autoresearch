// GENERATED-BY: session-<UUID> 的工作轮 Host 插件子会话（DSH agent，2026-12-02）
// LAST-EDIT: 首版（同一会话）。
// CUMULATIVE-DELTA: 首版。为 work-round 提供**可 import** 的 prepare()/apply()：
//   冻结 release（core.mjs + runner.mjs + index.mjs，按内容 sha256 定目录）+ 统一发布事务 publishGroupEntry：
//   首次安装与升级都放 **root 全局单实例**（agents + workRound 服务只注册一次；preset 里的组是每 agent 实例化，
//   ⛔ 不能放组内）。候选文本先用宿主 YAML 方言（entryListSchema，!!js 不求值）跑真实 applyEntryPatches 核验
//   「父级为 root 且全树恰好一条 work-round」，通过后 CAS 发布；改前字节归档。旧的在 preset 组里的入口会被整块删除后迁到 root。
//   prepare 只读（不写 profile、不落 release）；apply 才落 release 并写 profile（由主会话执行）。
// PURPOSE: 安装/升级 work-round 的公开入口；默认只预览，`--apply` 才写。⛔ 本文件不改其它插件项、不动专题。
// ORIGIN: 本目录 dsh-framework-repair/install.mjs 的 prepare/apply 结构；patch 语义取自
//         `@deepseek-ai/cordis-plugin-include`（applyEntryPatches/entryListSchema，经 deps.mjs 显式发现）。
// ⛔ 不连远端、不联网、不重启宿主、不修改真实 profile（除非调用方显式 apply 且给了 profileDir）。
// CUMULATIVE-DELTA(r102, 2026-12-10): 安装器负责生成并核验范围门用的专题绑定模块路径。
//   项目已有 `<projectRoot>/install/dsh-status-review/binding.mjs` ⇒ 不写配置（默认发现即可、保持可移植）；
//   否则把**真实 import 核验过**（存在 + 有 boundTopics）的绝对路径写进入口 config 的 topicBindingModule，
//   因为冻结 release（releases/<hash>/）没有同级 dsh-status-review，只靠源码树布局在 release 里解析不到。
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { digest } from '../dsh-plan-author/install.mjs'
import { PLUGIN_DIR, resolveHostModule } from './deps.mjs'
import { assertFixedScript, defaultScriptPath } from './runner.mjs'

const here = PLUGIN_DIR
/** 权威专题绑定适配器（唯一导出 `boundTopics` 的实现）的仓库内相对位置。 */
const BINDING_RELATIVE = ['dsh-status-review', 'binding.mjs']

/**
 * 解析并**真实 import 核验**专题绑定模块（必须导出 `boundTopics(root, sessionId)`）。
 * 顺序：显式 `spec.topicBindingModule` > `<projectRoot>/install/dsh-status-review/binding.mjs`（已部署项目布局）
 *      > 调用方插件目录的同级 `<pluginDir>/../dsh-status-review/binding.mjs` > 安装器自身的同级（同一结构规则）。
 * ⚠️ 冻结 release（`<pluginDir>/releases/<hash>/`）**没有**同级适配器：所以只要选中的不是「项目 install 布局」，
 *    安装器就必须把这条**已核验的绝对路径**写进入口 config（`topicBindingModule`），否则 release 里默认解析不到。
 * ⛔ 不读 process.cwd()、⛔ 不向上猜祖先；显式给了就不回退（写错直接失败，不静默换一个）。
 * @param {object} [spec] - 输入。
 * @param {string} [spec.pluginDir] - 插件目录（缺省本文件目录）。
 * @param {string} [spec.projectRoot] - 项目根（已部署布局的锚点）。
 * @param {string} [spec.topicBindingModule] - 显式模块（绝对路径或 file: URL）。
 * @returns {Promise<{available: boolean, source: string|null, origin: string, sha256: string|null, explicit: boolean,
 *   error: string|null, tried: Array<{origin: string, path: string, reason: string}>}>} 解析结果。
 */
export async function resolveTopicBindingModule({ pluginDir = here, projectRoot, topicBindingModule } = {}) {
  const tried = []
  const explicitSpec = typeof topicBindingModule === 'string' && topicBindingModule !== '' ? topicBindingModule : undefined
  const candidates = []
  if (explicitSpec !== undefined) {
    candidates.push({ origin: 'config', specifier: explicitSpec })
  } else {
    if (typeof projectRoot === 'string' && projectRoot !== '') {
      candidates.push({ origin: 'project-install', specifier: path.join(projectRoot, 'install', ...BINDING_RELATIVE) })
    }
    for (const dir of [pluginDir, here]) {
      if (typeof dir !== 'string' || dir === '') continue
      const specifier = path.join(dir, '..', ...BINDING_RELATIVE)
      if (candidates.some(item => path.resolve(item.specifier) === path.resolve(specifier))) continue
      candidates.push({ origin: 'plugin-sibling', specifier })
    }
  }
  for (const { origin, specifier } of candidates) {
    if (!(specifier.startsWith('file:') || path.isAbsolute(specifier))) {
      tried.push({ origin, path: specifier, reason: '不是绝对路径或 file: URL（⛔ 不按 cwd 解析）' })
      continue
    }
    const filePath = specifier.startsWith('file:') ? fileURLToPath(specifier) : specifier
    if (!existsSync(filePath)) {
      tried.push({ origin, path: filePath, reason: '文件不存在' })
      continue
    }
    try {
      const module = await import(pathToFileURL(filePath).href)
      if (typeof module.boundTopics !== 'function') {
        tried.push({
          origin, path: filePath,
          reason: `没有导出 boundTopics（导出：${Object.keys(module ?? {}).join('、') || '(无)'}）`,
        })
        continue
      }
      const bytes = await fs.readFile(filePath)
      // 只有「项目 install 布局」是运行时默认发现能自己找到的；其余来源都必须写进 config。
      return { available: true, source: filePath, origin, sha256: digest(bytes), explicit: origin !== 'project-install', error: null, tried }
    } catch (error) {
      tried.push({ origin, path: filePath, reason: error instanceof Error ? error.message : String(error) })
    }
  }
  const detail = tried.map(item => `${item.path} ← ${item.reason}`).join('；')
  const error = explicitSpec !== undefined
    ? `显式 topicBindingModule 不合格（${detail}）：必须存在、可 import、且导出 boundTopics(root, sessionId)。`
    : `读不到专题绑定权威实现 boundTopics（已试：${detail}）：范围门的权威绑定查询缺件时⛔ 不能假装可用；`
      + '可用 spec.topicBindingModule 指定已核验的绝对路径（⛔ 不按 cwd 解析）。'
  return { available: false, source: null, origin: 'none', sha256: null, explicit: explicitSpec !== undefined, error, tried }
}

/**
 * 仓库根：从本文件向上找带 `.git` 或 `research.py` 的目录（迁移后目录深度变过，⛔ 不写死层数）。
 * @param {string} start - 起点目录。
 * @returns {string} 仓库根绝对路径（找不到就退回四层上级，仅作最后的形状兜底）。
 */
export function findRepoRoot(start = here) {
  let current = path.resolve(start)
  for (let depth = 0; depth < 10; depth += 1) {
    if (existsSync(path.join(current, '.git')) || existsSync(path.join(current, 'research.py'))) return current
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  return path.resolve(start, '..', '..', '..', '..')
}

const root = findRepoRoot(here)
/** 冻结进 release 的模块（顺序即哈希输入顺序）。`deps.mjs` 是运行期依赖发现的唯一入口，必须一起冻结。 */
export const MODULES = Object.freeze(['core.mjs', 'deps.mjs', 'runner.mjs', 'index.mjs'])

/**
 * YAML 单引号标量（反斜杠换正斜杠、单引号翻倍；与既有安装记录同口径）。
 * @param {string} value - 原值。
 * @returns {string} YAML 标量。
 */
export const quote = value => "'" + String(value).replaceAll('\\', '/').replaceAll("'", "''") + "'"

/**
 * 列出配置里其它 work-round 入口 id（**同插件多份会让同一工具注册两次**）。
 * @param {string} text - profile patch 全文。
 * @param {string} ownId - 本次安装的入口 id（不算冲突）。
 * @returns {string[]} 其它 work-round id。
 */
export function otherWorkRoundIds(text, ownId) {
  const ids = [...String(text).matchAll(/^[ \t]+- id: (work-round-[a-f0-9]{12})[ \t]*$/gm)].map(match => match[1])
  return [...new Set(ids.filter(id => id !== ownId))]
}

/** 文本里出现的**全部** work-round 入口 id（含与 own 相同的；用于首次安装的 0 入口校验）。 */
export function allWorkRoundIds(text) {
  const ids = [...String(text).matchAll(/^[ \t]+- id: (work-round-[a-f0-9]{12})[ \t]*$/gm)].map(match => match[1])
  return [...new Set(ids)]
}

/**
 * 只读规划：算 release 哈希、目标目录、config 片段；⛔ 不写任何文件。
 * 现有 profile 里若已有**别的** work-round 入口，直接拒绝（要升级请先 rollback/收窄到一条）。
 * @param {object} spec - 规划输入。
 * @param {string} [spec.pluginDir] - 插件目录（缺省本文件目录）。
 * @param {string} [spec.rootDir] - 仓库根（缺省本文件上两级）。
 * @param {string} spec.profileDir - profile 绝对路径。
 * @param {string} [spec.patchPath] - patch 路径（缺省 <profileDir>/cordis.patch.yml；用于检查重复入口）。
 * @param {string} [spec.projectRoot] - 研究工作区根（缺省仓库根）。
 * @param {string} [spec.frameworkRoot] - 显式代码入口根绝对路径（缺省 projectRoot；不会从 rootDir/cwd/祖先推断）。
 * @param {string} [spec.incrementalModule] - 可选增量压缩模块路径（file: URL 或绝对路径）。
 * @param {string} [spec.topicBindingModule] - 可选：范围门用的专题绑定模块（绝对路径或 file: URL，须导出
 *        `boundTopics(root, sessionId)`）。缺省按显式结构根解析：`<projectRoot>/install/dsh-status-review/binding.mjs`
 *        → 插件同级 `../dsh-status-review/binding.mjs`；选不中「项目 install 布局」时会把已核验的绝对路径写进 config。
 * @param {string} [spec.pythonExe] - 可选 Python 解释器。
 * @param {string} [spec.scriptPath] - 可选固定脚本路径（缺省 <项目根>/AutoDL实验/tool/work_round.py）。
 * @returns {Promise<object>} 规划结果。
 */
export async function prepare(spec = {}) {
  const pluginDir = spec.pluginDir ?? here
  const rootDir = spec.rootDir ?? root
  if (typeof spec.profileDir !== 'string' || !path.isAbsolute(spec.profileDir)) throw new Error('prepare 需要绝对路径 profileDir。')
  const moduleBytes = await Promise.all(MODULES.map(name => fs.readFile(path.join(pluginDir, name))))
  const releaseHash = digest(Buffer.concat(moduleBytes))
  // LAST-EDIT: 2026-12-14；显式沿用项目既有版本目录，不接受任意写入目标。
  const keep = spec.keepReleaseRoot === true
  if (keep && (spec.upgrade !== true || !path.isAbsolute(spec.projectRoot ?? ''))) throw new Error('沿用版本目录需要显式 upgrade 和绝对 projectRoot。')
  const releaseRoot = keep ? path.resolve(spec.projectRoot, 'install/dsh-work-round/releases') : path.join(pluginDir, 'releases')
  const release = path.join(releaseRoot, releaseHash)
  const entry = path.join(release, 'index.mjs')
  const id = `work-round-${releaseHash.slice(0, 12)}`
  const patchPath = spec.patchPath ?? path.join(spec.profileDir, 'cordis.patch.yml')
  const current = await fs.readFile(patchPath, 'utf8').catch(error => {
    if (error?.code === 'ENOENT') return ''
    throw error
  })
  const others = otherWorkRoundIds(current, id)
  // 只允许显式 upgrade 替换**唯一**的既有 work-round 入口；否则拒绝追加（同一工具会被注册两次）。
  if (others.length > 0 && spec.upgrade !== true) {
    throw new Error(`profile 里已有别的 work-round 入口（${others.join('、')}）：拒绝再追加一份（同一工具会被注册两次）。`
      + '确认要替换时用 --upgrade（只替换那一条，旧字节会归档 + CAS）；'
      + '或先按旧安装记录 rollback 收窄到一条后再装。')
  }
  if (spec.upgrade === true && others.length > 1) {
    throw new Error(`profile 里有 ${others.length} 个 work-round 入口（${others.join('、')}）：upgrade 只接受恰好一条，请先人工收窄。`)
  }
  const projectRoot = spec.projectRoot ?? rootDir
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) throw new Error('projectRoot 必须是绝对路径。')
  const frameworkRoot = spec.frameworkRoot ?? projectRoot
  if (typeof frameworkRoot !== 'string' || !path.isAbsolute(frameworkRoot)) throw new Error('frameworkRoot 必须是显式绝对路径。')
  if (spec.frameworkRoot !== undefined || spec.scriptPath !== undefined) {
    const scriptPath = spec.scriptPath ?? defaultScriptPath(frameworkRoot)
      ?? path.join(frameworkRoot, 'research.py')
    assertFixedScript({ projectRoot, frameworkRoot, scriptPath })
  }
  // 范围门依赖：权威绑定模块必须在**安装时**就核验出来 —— 冻结 release 里没有同级 dsh-status-review，
  // 所以「默认位置」等于这里写出的精确路径；核验（存在 + 可 import + 有 boundTopics）不过就不发布。
  const topicBinding = await resolveTopicBindingModule({
    pluginDir, projectRoot, topicBindingModule: spec.topicBindingModule,
  })
  if (topicBinding.available !== true) throw new Error(topicBinding.error)
  const configLines = [`projectRoot: ${quote(projectRoot)}`]
  if (spec.frameworkRoot !== undefined) configLines.push(`frameworkRoot: ${quote(frameworkRoot)}`)
  // 默认发现自己就能找到（项目 install 布局）时不写绝对路径：保持配置可移植。
  if (topicBinding.explicit === true) configLines.push(`topicBindingModule: ${quote(topicBinding.source)}`)
  if (typeof spec.scriptPath === 'string' && spec.scriptPath !== '') configLines.push(`scriptPath: ${quote(spec.scriptPath)}`)
  if (typeof spec.pythonExe === 'string' && spec.pythonExe !== '') configLines.push(`pythonExe: ${quote(spec.pythonExe)}`)
  // incrementalModule 是可选钩子：未给就不写进配置（部署时由主会话按兄弟验证结果决定是否接）。
  if (typeof spec.incrementalModule === 'string' && spec.incrementalModule !== '') {
    configLines.push(`incrementalModule: ${quote(spec.incrementalModule)}`)
  }
  // 预览必须反映**真实落点**：root 全局 `- insert:`（不是 preset 的 compaction 组）。
  const patchSnippet = [
    '# 由 kernel/adapters/dsh-source/dsh-work-round/install.mjs apply() 写入：root 全局单实例'
      + '（agents + workRound 服务只注册一次），',
    '# 不放进 preset 的任何组（组内是每 agent 实例化，会重复全局注册）；其余字节原样保留。',
    renderEntryBlock({ id, entry, profileDir: spec.profileDir, configLines }).replace(/\n$/, ''),
  ].join('\n')
  if (keep) {
    if (others.length !== 1 || await fs.realpath(releaseRoot) !== releaseRoot) throw new Error('需要唯一原入口和已有非重定向版本目录。')
    const occupied = await fs.lstat(release).catch(error => { if (error.code !== 'ENOENT') throw error })
    if (occupied) throw new Error('目标版本目录已存在，拒绝覆盖。')
  }
  if (spec.upgrade === true && others.length === 1) {
    const previous = { id: others[0], text: current, releaseRoot: keep ? releaseRoot : undefined }
    const { next } = buildGroupCandidate({ planned: { id, entry, configLines },
      patchText: removeEntryBlock(current, previous.id), profileDir: spec.profileDir })
    const check = await verifyGroupPlacement({ profileDir: spec.profileDir, patchText: next, id, previous })
    if (!check.ok) throw new Error(`upgrade 预览失败：${check.reason}`)
  }
  return {
    id, release, entry, releaseHash, keepReleaseRoot: keep,
    upgradeFrom: spec.upgrade === true && others.length === 1 ? others[0] : undefined,
    requirement: 'root 全局放置（单实例）：旧的在 preset 组里的 work-round 入口也会被整块删除后改放到 root；'
      + '落点核验要求父级为 root 且全树恰好一条 work-round。',
    modules: Object.fromEntries(MODULES.map((name, index) => [name, digest(moduleBytes[index])])),
    files: MODULES.map((name, index) => [name, moduleBytes[index]]),
    configLines,
    // 范围门依赖的模块来源（真实 import 核验过）；explicit=false 表示项目 install 布局默认就能发现。
    topicBinding: {
      available: true, source: topicBinding.source, origin: topicBinding.origin,
      sha256: topicBinding.sha256, explicit: topicBinding.explicit,
      candidates: topicBinding.tried.map(item => ({ origin: item.origin, path: item.path, reason: item.reason })),
    },
    patchSnippet,
    probeInstructions: {
      loadedJson: '加载后读 <诊断目录>/loaded.json（缺省 = stateDir），其中 compaction / incremental / overallCompactionService 为实际探测值；',
      fields: ['ctx.compaction 是否存在', 'constructor.name', 'typeof compactIncremental / compactIncrementalNow',
        'incrementalModule 来源与 sha256', 'topicBinding.origin / source / sha256 / available', 'originalOverallServiceUntouched'],
      bindingNote: '范围门的专题绑定模块来自上面 topicBinding.source（安装时已真实 import 核验 exported boundTopics）；'
        + 'explicit=true 表示该绝对路径已写进入口 config，release 靠它而不是靠源码树布局。',
      noModel: `无模型加载+真实 Python 互通探针：node ${path.join(here, 'probe.mjs')} --release=${release}`,
      pythonOnly: `只做真实 Python 互通：node ${path.join(here, 'probe.mjs')} --python`,
      note: '⛔ loaded.json 不写任何凭据；整体压缩服务保持原样。',
    },
    note: '只读规划：prepare 不写 profile、不落 release；apply() 才落 release 并写 profile（由主会话执行）。',
  }
}

/** 渲染一条完整入口片段（root 全局；保留占位，实际写入走 renderEntryBlock/publishGroupEntry）。 */
/**
 * 从 patch 原文里删掉指定 id 的入口块；**只删这一段的字节**，不做任何换行/空白规范化。
 * 处理要点：
 *  - 用带 offset 的正则在**原始字符串**上定位，CRLF / 多空行原样保留；
 *  - 块结束条件：下一条顶层列表项（缩进 <= 本入口缩进）；
 *  - 只有当同一 `- insert:` 里**没有其它兄弟 entry** 时才把 insert header 一起删；
 *  - 不 trim、不合并空行、不动其它条目。
 * @param {string} text - patch 全文。
 * @param {string} id - 要删的入口 id。
 * @returns {string} 删除后的原文（找不到就原样返回）。
 */
export function removeEntryBlock(text, id) {
  const source = String(text)
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const headerRe = new RegExp(`(^|\\r?\\n)([ \\t]*)- id: ${escaped}[ \\t]*(?=\\r?\\n|$)`, 'm')
  const header = headerRe.exec(source)
  if (header === null) return source
  const headerIndent = header[2].length
  const entryStart = header.index + header[1].length

  // 找块结束：下一条缩进 <= 本入口缩进的列表项（行首 offset）。
  let entryEnd = source.length
  const itemRe = /(^|\r?\n)([ \t]*)- (?=\S)/g
  itemRe.lastIndex = entryStart
  for (let match = itemRe.exec(source); match !== null; match = itemRe.exec(source)) {
    const lineStart = match.index + match[1].length
    if (lineStart <= entryStart) continue
    const lineIndent = match[2].length
    if (lineIndent <= headerIndent) { entryEnd = lineStart; break }
  }

  // 前一行是不是 `- insert:`（更浅缩进）？若是，判断同一 insert 里是否还有别的 entry。
  let start = entryStart
  const before = source.slice(0, entryStart)
  const prevMatch = /(^|\r?\n)([ \t]*)- insert:[ \t]*(\r?\n|$)$/.exec(before)
  if (prevMatch !== null && prevMatch[2].length < headerIndent) {
    const insertIndent = prevMatch[2].length
    const insertStart = prevMatch.index + prevMatch[1].length
    // 找 insert 块结束（下一条缩进 <= insert 的列表项行首）。
    let insertEnd = source.length
    const itemRe2 = /(^|\r?\n)([ \t]*)- (?=\S)/g
    itemRe2.lastIndex = insertStart
    for (let match = itemRe2.exec(source); match !== null; match = itemRe2.exec(source)) {
      const lineStart = match.index + match[1].length
      if (lineStart <= insertStart) continue
      if (match[2].length <= insertIndent) { insertEnd = lineStart; break }
    }
    // 同一 insert 里缩进等于 headerIndent 的 item 有多少个？>1 说明还有兄弟 entry，header 必须保留。
    const region = source.slice(insertStart, insertEnd)
    const siblingRe = new RegExp(`(^|\\r?\\n)[ \\t]{${headerIndent}}- (?=\\S)`, 'g')
    const itemCount = [...region.matchAll(siblingRe)].length
    if (itemCount <= 1) {
      // 只删 insert header 这一行本身（保留它前面/后面的字节与换行）。
      start = insertStart
    }
  }
  return source.slice(0, start) + source.slice(entryEnd)
}

/**
 * 在 patch 原文里找**带 `isolate: {compaction: true}` 的 `- id: compaction` 组**（带 offset 的字节范围）。
 * ⚠️ 仅用于诊断/旧结构迁移时识别旧入口位置；插件本身已改放 root 全局，⛔ 不再装进组内。
 * @param {string} text - patch 全文。
 * @returns {Array<{start: number, end: number, childIndent: number, headerIndent: number, line: number}>} 组范围。
 */
export function findCompactionGroupSpans(text) {
  const source = String(text)
  const spans = []
  const headerRe = /(^|\r?\n)([ \t]*)- id: compaction[ \t]*(?=\r?\n|$)/g
  for (let match = headerRe.exec(source); match !== null; match = headerRe.exec(source)) {
    const start = match.index + match[1].length
    const headerIndent = match[2].length
    let end = source.length
    const itemRe = /(^|\r?\n)([ \t]*)- (?=\S)/g
    itemRe.lastIndex = start
    for (let item = itemRe.exec(source); item !== null; item = itemRe.exec(source)) {
      const lineStart = item.index + item[1].length
      if (lineStart <= start) continue
      if (item[2].length <= headerIndent) { end = lineStart; break }
    }
    const block = source.slice(start, end)
    if (!/(^|\r?\n)[ \t]+compaction:[ \t]*true[ \t]*(\r?\n|$)/.test(block)) continue
    // 组内 config 子项的缩进（跳过组标题行本身，取其后第一条 `- id:`）。
    const afterHeader = block.slice(block.indexOf('\n') + 1)
    const child = /(^|\r?\n)([ \t]+)- id:/.exec(afterHeader)
    const childIndent = child === null ? headerIndent + 2 : child[2].length
    spans.push({ start, end, childIndent, headerIndent, line: source.slice(0, start).split('\n').length })
  }
  return spans
}

/**
 * 把 entry 行插入到指定组的 config 子项末尾（纯字节插入，不重排其余内容）。
 * @param {string} text - patch 全文。
 * @param {object} span - findCompactionGroupSpans 的结果。
 * @param {string[]} rowLines - 已渲染好的行。
 * @returns {string} 新文本。
 */
export function insertIntoGroup(text, span, rowLines) {
  const source = String(text)
  const head = source.slice(0, span.end)
  const tail = source.slice(span.end)
  const needsNewline = head !== '' && !head.endsWith('\n')
  const block = rowLines.join('\n') + '\n'
  return head + (needsNewline ? '\n' : '') + block + tail
}

/** 渲染 root 全局入口块（首次安装与升级统一用它；⛔ 不进 preset 的 compaction 组）。 */
function renderEntryBlock({ id, entry, profileDir, configLines }) {
  return [
    '- insert:',
    `    - id: ${id}`,
    `      name: ${quote(entry)}`,
    '      config:',
    `        profileDir: ${quote(profileDir)}`,
    '        enabled: true',
    ...configLines.map(line => `        ${line}`),
  ].join('\n') + '\n'
}

/** 渲染一条入口行（组内预览/诊断用；实际写入走 renderEntryBlock）。 */
function renderGroupEntry({ id, entry, profileDir, configLines, childIndent }) {
  const pad = ' '.repeat(childIndent)
  const inner = ' '.repeat(childIndent + 2)
  return [
    `${pad}- id: ${id}`,
    `${inner}name: ${quote(entry)}`,
    `${inner}config:`,
    `${inner}  profileDir: ${quote(profileDir)}`,
    `${inner}  enabled: true`,
    ...configLines.map(line => `${inner}  ${line}`),
  ]
}

/**
 * 用真实 patch 算法（vendor/include 的 applyEntryPatches）核验最终位置：
 * 该 entry 必须在 `isolate.compaction === true` 的组里，且同组有 compaction-basic。
 * @param {object} spec - 输入。
 * @returns {Promise<object>} `{ok, reason?, parentId?, scope?}`。
 */
/**
 * 用真实 patch 方言（vendor/include 导出的 `entryListSchema` + js-yaml）解析并核验最终位置：
 * `!!js` 只解析成表达式节点，**不求值**；entry 必须在 `isolate.compaction === true` 的组里且同组有 compaction-basic。
 * ⚠️ 传入的是**候选 patch 文本**（尚未发布），因此落点不对时 profile 一个字节都不用改。
 * @param {object} spec - `{profileDir, patchText, id}`。
 * @returns {Promise<object>} `{ok, reason?, parentId?, scope?}`。
 */
// LAST-EDIT: 2026-12-14；升级只替换插件，不允许默默丢弃原配置。
// CUMULATIVE-DELTA: 复用宿主 YAML 解析器，预览与发布共用配置保留检查。
async function verifyGroupPlacement({ profileDir, patchText, id, previous }) {
  const basePath = path.join(profileDir, 'cordis.yml')
  const baseText = await fs.readFile(basePath, 'utf8').catch(() => undefined)
  if (baseText === undefined) return { ok: false, reason: `缺少 ${basePath}，无法用真实 patch 算法核验落点。` }
  let yaml
  let applyEntryPatches
  let entryListSchema
  try {
    // 迁移后不再有 `vendor/include`：按 profile 的 node_modules 显式发现宿主真实方言。
    const yamlModule = await resolveHostModule('yaml', { profileDir })
    yaml = yamlModule.module.default ?? yamlModule.module
    const includeModule = await resolveHostModule('include', { profileDir })
    ;({ applyEntryPatches, entryListSchema } = includeModule.module)
  } catch (error) {
    return { ok: false, reason: `无法加载真实 patch 方言（entryListSchema/applyEntryPatches）：${error.message}` }
  }
  let data
  let patches
  try {
    // 用 include 自己的 YAML 方言解析：`!!js` 保留为表达式节点（不求值），与宿主加载完全一致。
    data = yaml.load(baseText, { schema: entryListSchema }) ?? []
    patches = yaml.load(String(patchText), { schema: entryListSchema }) ?? []
  } catch (error) {
    return { ok: false, reason: `按真实补丁方言解析失败：${error.message}` }
  }
  const merged = applyEntryPatches(data, patches, () => {})
  // 真实 cordis.yml 的结构不是「config 直接是数组」：preset 入口形如
  //   { id, name: '@deepseek-ai/dsh-agent-preset', config: { id, order, plugins: [...] } }
  // 组又在 plugins 里。所以按真实语义递归：数组 = entry 列表；对象 = 继续向下找数组。
  const walk = (node, parent) => {
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item !== null && typeof item === 'object' && typeof item.id === 'string') {
          if (item.id === id) return { entry: item, parent }
          if (item.config !== undefined) {
            const found = walk(item.config, item)
            if (found !== undefined) return found
          }
        } else if (item !== null && typeof item === 'object') {
          const found = walk(item, parent)
          if (found !== undefined) return found
        }
      }
      return undefined
    }
    if (node !== null && typeof node === 'object') {
      for (const value of Object.values(node)) {
        const found = walk(value, parent)
        if (found !== undefined) return found
      }
    }
    return undefined
  }
  const found = walk(merged, undefined)
  if (found === undefined) return { ok: false, reason: '最终组合里找不到该 entry（patch 没生效或 id 被覆盖）。' }
  const parent = found.parent
  if (parent !== undefined) {
    return { ok: false, reason: `entry 在组 ${parent.id ?? '(未知)'} 里：必须放 root 全局（preset 里的组是每 agent 实例化，会重复全局注册）。` }
  }
  // 全树里只允许这一条 work-round 入口（preset 组里不能残留）。
  const leftovers = []
  const collect = node => {
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item !== null && typeof item === 'object' && typeof item.id === 'string' && /^work-round-[a-f0-9]{12}$/.test(item.id)) leftovers.push(item.id)
        if (item !== null && typeof item === 'object') collect(item.config ?? item)
      }
      return
    }
    if (node !== null && typeof node === 'object') for (const value of Object.values(node)) collect(value)
  }
  collect(merged)
  if (leftovers.length !== 1 || leftovers[0] !== id) {
    return { ok: false, reason: `最终组合里 work-round 入口数量 ${leftovers.length}（${leftovers.join('、')}）：必须恰好一条且在 root。` }
  }
  if (previous) {
    const oldTree = applyEntryPatches(yaml.load(baseText, { schema: entryListSchema }) ?? [],
      yaml.load(previous.text, { schema: entryListSchema }) ?? [], () => {})
    const oldRows = []
    const scan = node => {
      if (!node || typeof node !== 'object') return
      if (typeof node.id === 'string' && /^work-round-[a-f0-9]{12}$/.test(node.id)) oldRows.push(node)
      for (const value of Object.values(node)) scan(value)
    }
    scan(oldTree)
    if (oldRows.length !== 1 || oldRows[0].id !== previous.id || oldRows[0].disabled) {
      return { ok: false, reason: 'upgrade 需要唯一且未禁用的原工作轮入口。' }
    }
    if (previous.releaseRoot) {
      const original = path.resolve(oldRows[0].name ?? '')
      const folder = path.dirname(original), version = path.basename(folder)
      const fixed = path.resolve(oldRows[0].config?.projectRoot ?? '', 'install/dsh-work-round/releases')
      if (!path.isAbsolute(oldRows[0].config?.projectRoot ?? '') || fixed !== previous.releaseRoot || path.dirname(folder) !== fixed
          || !/^[a-f0-9]{64}$/.test(version) || previous.id !== `work-round-${version.slice(0,12)}`
          || path.basename(original) !== 'index.mjs' || await fs.realpath(original) !== original) {
        return { ok: false, reason: '旧入口不在原项目固定版本目录。' }
      }
      const names = existsSync(path.join(folder,'deps.mjs')) ? MODULES : MODULES.filter(n => n !== 'deps.mjs')
      const bytes = await Promise.all(names.map(n => fs.readFile(path.join(folder,n))))
      if (digest(Buffer.concat(bytes)) !== version) return { ok: false, reason: '旧版本指纹不匹配。' }
    }
    const oldConfig = oldRows[0].config ?? {}
    const nextConfig = found.entry.config ?? {}
    for (const [key, value] of Object.entries(oldConfig)) {
      const normalized = v => typeof v === 'string' && ['profileDir','projectRoot','frameworkRoot','scriptPath','pythonExe','incrementalModule','topicBindingModule'].includes(key) && process.platform === 'win32' ? v.replaceAll('\\', '/') : v
      if (!Object.hasOwn(nextConfig, key) || normalized(nextConfig[key]) !== normalized(value)) {
        return { ok: false, reason: `upgrade 未保留原配置 ${key}，拒绝替换。` }
      }
    }
  }
  return { ok: true, scope: 'root-global' }
}

/**
 * 只读的候选落点核验（供 preview/本地检查用；不写 profile、不落 release）。
 * @param {object} spec - `{profileDir, patchText, id}`。
 * @returns {Promise<object>} 与 verifyGroupPlacement 相同。
 */
export async function verifyCandidatePlacement(spec) {
  return verifyGroupPlacement(spec)
}

/**
 * 生成「root 全局插入」的候选 patch 文本（不写盘；preview 与发布共用同一逻辑）。
 * ⛔ 不放进 preset 的 compaction 组：组内是每 agent 实例化，会把全局服务/守卫重复注册。
 * @param {object} spec - `{planned, patchText, profileDir}`。
 * @returns {{next: string}} 候选文本。
 */
export function buildGroupCandidate({ planned, patchText, profileDir }) {
  const block = renderEntryBlock({
    id: planned.id, entry: planned.entry, profileDir, configLines: planned.configLines,
  })
  const head = String(patchText)
  // ⛔ 不对剩余全文 trim/规范化：只在末尾追加 root 块，其余原样保留。
  const next = head === '' || head.endsWith('\n') ? head + block : head + '\n' + block
  return { next }
}

/**
 * 唯一发布事务（首次安装与升级共用）：把入口写进**唯一**的 isolate.compaction 组。
 * 顺序：归档原字节 →（升级时删旧入口）→ 组内字节插入 → 候选文本先核验落点（含 !!js 方言）→ CAS → 写 → 写后核验；
 * 任何失败都不发布或恢复原字节。0 旧入口 = fresh；1 旧入口 = 必须显式 upgrade；缺组/多组直接拒绝。
 * @param {object} spec - 输入。
 * @returns {Promise<object>} 结果。
 */
async function publishGroupEntry({ planned, patchPath, profileDir, outDir, now, upgradeFrom, onBeforeWrite }) {
  const before = await fs.readFile(patchPath)
  const beforeHash = digest(before)
  const text = before.toString('utf8')
  const existing = allWorkRoundIds(text)
  if (upgradeFrom !== undefined) {
    if (existing.length !== 1 || existing[0] !== upgradeFrom) {
      throw new Error(`upgrade 需要恰好一条既有 work-round 入口（当前 ${existing.length} 条：${existing.join('、') || '无'}）。`)
    }
  } else if (existing.length > 0) {
    throw new Error(`已有 work-round 入口（${existing.join('、')}）：首次安装只接受 0 条；要替换请显式 --upgrade。`)
  }
  const stamp = now().toISOString().replace(/[:.]/g, '-')
  const archiveDir = path.join(profileDir, '.plugin-manager', 'archive')
  await fs.mkdir(archiveDir, { recursive: true })
  const archivePath = path.join(archiveDir, `${stamp}-${upgradeFrom ?? 'fresh'}-${upgradeFrom === undefined ? 'install' : 'upgrade'}-before.yml`)
  await fs.writeFile(archivePath, before)
  const stripped = upgradeFrom === undefined ? text : removeEntryBlock(text, upgradeFrom)
  const { next } = buildGroupCandidate({ planned, patchText: stripped, profileDir })
  if (typeof onBeforeWrite === 'function') await onBeforeWrite({ patchPath, before, next })
  // ① 先在**候选文本**上核验落点（!!js 只解析不求值）；不通过就一个字节都不发。
  const placement = await verifyGroupPlacement({ profileDir, patchText: next, id: planned.id,
    previous: upgradeFrom ? { id: upgradeFrom, text, releaseRoot: planned.keepReleaseRoot ? path.dirname(planned.release) : undefined } : undefined })
  if (!placement.ok) throw new Error(`落点核验失败（未发布，profile 未改）：${placement.reason}`)
  // ② CAS：发布前再读一次，字节必须仍是 beforeHash。
  const recheck = digest(await fs.readFile(patchPath))
  if (recheck !== beforeHash) throw new Error(`CAS 失败：patch 在计划后被改动（${beforeHash.slice(0, 12)} ≠ ${recheck.slice(0, 12)}）。`)
  const tmp = `${patchPath}.tmp-${process.pid}-${stamp}`
  await fs.writeFile(tmp, next, 'utf8')
  await fs.rename(tmp, patchPath)
  try {
    const afterText = await fs.readFile(patchPath, 'utf8')
    const newCount = [...afterText.matchAll(new RegExp(`^\\s+- id: ${planned.id}\\s*$`, 'gm'))].length
    const oldCount = upgradeFrom === undefined
      ? 0
      : [...afterText.matchAll(new RegExp(`^\\s+- id: ${upgradeFrom}\\s*$`, 'gm'))].length
    if (newCount !== 1 || oldCount !== 0) {
      throw new Error(`写后核失败：新入口 ${newCount} 条、旧入口 ${oldCount} 条（要求 1/0）。`)
    }
    const afterHash = digest(await fs.readFile(patchPath))
    await fs.mkdir(outDir, { recursive: true })
    const recordPath = path.join(outDir, `${planned.id}.${upgradeFrom === undefined ? 'install' : 'upgrade'}.json`)
    await fs.writeFile(recordPath, JSON.stringify({
      plugin: planned.id, mode: upgradeFrom === undefined ? 'fresh-install' : 'upgrade',
      upgradedFrom: upgradeFrom ?? null, profileDir,
      beforeHash, afterHash, archivePath, placement, at: now().toISOString(),
    }, null, 2) + '\n', 'utf8')
    return {
      recordPath, afterHash, archivePath, beforeHash, upgradeFrom,
      upgraded: upgradeFrom !== undefined, entryCount: newCount, placement,
    }
  } catch (error) {
    // 写后核失败：恢复原字节（归档仍在），⛔ 不留下半装状态。
    await fs.writeFile(patchPath, before)
    throw error
  }
}

/**
 * 落 release + 写 profile（统一发布事务 publishGroupEntry：归档 + root 追加 + 候选核验 + CAS）。⛔ 不重启宿主、不动其它项。
 * @param {object} spec - 安装输入（同 prepare，另加 apply/patchPath/now/onBeforeWrite/upgrade）。
 * @returns {Promise<object>} 安装结果。
 */
export async function apply(spec = {}) {
  const profileDir = spec.profileDir ?? process.env.DSH_PROFILE_DIR
  if (typeof profileDir !== 'string' || !path.isAbsolute(profileDir)) throw new Error('apply 需要绝对路径 profileDir（或 DSH_PROFILE_DIR）。')
  const patchPath = spec.patchPath ?? path.join(profileDir, 'cordis.patch.yml')
  const now = spec.now ?? (() => new Date())
  const planned = await prepare({ ...spec, profileDir })
  const summary = { ...planned, patchPath, profileDir, apply: spec.apply === true }
  if (spec.apply !== true) return { preview: true, ...summary }
  // ① 冻结 release：目录按内容哈希；已存在且字节一致 ⇒ 复用，字节不同 ⇒ 拒绝。
  if (planned.keepReleaseRoot && await fs.realpath(path.dirname(planned.release)) !== path.dirname(planned.release)) throw new Error('版本目录已变化。')
  await fs.mkdir(planned.release, { recursive: !planned.keepReleaseRoot })
  for (const [name, bytes] of planned.files) {
    const dest = path.join(planned.release, name)
    try {
      await fs.writeFile(dest, bytes, { flag: 'wx' })
    } catch (error) {
      if (error.code !== 'EEXIST' || digest(await fs.readFile(dest)) !== digest(bytes)) throw error
    }
    if (digest(await fs.readFile(dest)) !== digest(bytes)) throw new Error(`release 文件字节不一致：${dest}`)
  }
  // ② 统一发布事务：首次安装与升级都走「组内插入 + 候选先验证 + CAS」。
  const outDir = spec.outDir ?? path.join(root, 'temp/work_round_verification')
  await fs.mkdir(outDir, { recursive: true })
  const published = await publishGroupEntry({
    planned, patchPath, profileDir, outDir, now,
    upgradeFrom: planned.upgradeFrom, onBeforeWrite: spec.onBeforeWrite,
  })
  return { applied: true, ...summary, ...published }
}

/**
 * 命令行：默认只打印 prepare 预览；`--apply` 才写（需 DSH_PROFILE_DIR 指向目标 profile）。
 * @returns {Promise<void>}
 */
async function main() {
  const args = new Set(process.argv.slice(2))
  const profileDir = process.env.DSH_PROFILE_DIR
  if (!profileDir || !path.isAbsolute(profileDir)) throw new Error('必须在目标 DSH 会话环境运行（DSH_PROFILE_DIR 必须是绝对路径）。')
  const incrementalModule = [...args].find(arg => arg.startsWith('--incremental-module='))?.slice('--incremental-module='.length)
  const topicBindingModule = [...args].find(arg => arg.startsWith('--topic-binding-module='))?.slice('--topic-binding-module='.length)
  const projectRoot = [...args].find(arg => arg.startsWith('--project-root='))?.slice('--project-root='.length)
  const frameworkRoot = [...args].find(arg => arg.startsWith('--framework-root='))?.slice('--framework-root='.length)
  const pythonExe = [...args].find(arg => arg.startsWith('--python-exe='))?.slice('--python-exe='.length)
  const scriptPath = [...args].find(arg => arg.startsWith('--script-path='))?.slice('--script-path='.length)
  const result = await apply({ profileDir, projectRoot, frameworkRoot, incrementalModule, topicBindingModule, pythonExe, scriptPath, keepReleaseRoot: args.has('--keep-release-root'), apply: args.has('--apply'), upgrade: args.has('--upgrade') })
  console.log(JSON.stringify({ ...result, files: undefined }, null, 2))
}

const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) await main()

/** 供测试：release 目录命名规则。 */
export const releaseDirOf = (pluginDir, releaseHash) => path.join(pluginDir, 'releases', releaseHash)
