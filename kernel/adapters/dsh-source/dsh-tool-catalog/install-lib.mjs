// GENERATED-BY: session-<UUID> 的框架子会话（DSH agent, 2026-11-27）
// LAST-EDIT: 同上（首版）
// PURPOSE: install.mjs 的可测逻辑 —— 折叠 name 标量的整段替换、冻结 release 的 wx + 字节一致核对、配置并发改动检查；全部纯文本/真实小目录，便于夹具。
// ORIGIN: none（主复核意见 3/4：真实 profile 的 name 是 YAML 折叠多行，单行替换会留下续行把 YAML 弄坏；
//   release 已存在时不能用 flag:'w' 覆盖冻结件；写配置前要核并发哈希）
// CUMULATIVE-DELTA: 首版。提供 findNameScalar / replaceNameScalar / applyUpgrade / writeFrozenRelease / digest / ensureUnchanged。
//   不改 install.mjs 的安装语义，只把这几段抽出来做成可测函数。
// 2026-11-27 round3（实机部署时发现）：`replaceNameScalar` 现在把 `name:` 路径里的反斜杠归一成正斜杠 ——
//   第一次 `--upgrade --apply` 把 `<LOCAL_ROOT> 原样写进单引号 YAML（虽然宿主能加载），
//   但和旧条目写法不一致；归一后第二次 apply 纠正。见 archive/rootcause_20261127_archive-scope-17/round3/。
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')

/**
 * 找 `name:` 键的引号标量区间（支持 YAML 折叠多行）。
 * 返回 `{ start, end, indent, quote, value, raw }`；找不到返回 null；引号不闭合抛错。
 * @param {string[]} lines
 * @param {number} fromIndex
 * @param {number} [toIndex] 条目结束行（不含）；默认到文件尾
 */
export function findNameScalar(lines, fromIndex = 0, toIndex = lines.length) {
  const end = Math.min(toIndex, lines.length)
  for (let i = Math.max(0, fromIndex); i < end; i += 1) {
    const match = /^(\s*)name:\s*(.*)$/.exec(lines[i])
    if (match === null) continue
    const indent = match[1]
    const rest = match[2]
    const quote = rest[0]
    if (quote !== "'" && quote !== '"') {
      // 未加引号的 plain scalar 也可能折叠；本安装器只认带引号写法（实际 profile 就是带引号的）。
      throw new Error(`name 行不是带引号的标量（第 ${i + 1} 行）：${lines[i]}`)
    }
    let value = ''
    let j = i
    let text = rest
    let offset = 1 // 跳过开引号
    for (;;) {
      let closed = -1
      let k = offset
      while (k < text.length) {
        if (quote === "'" && text[k] === "'" && text[k + 1] === "'") {
          value += "'"
          k += 2
          continue
        }
        if (text[k] === quote) {
          closed = k
          break
        }
        value += text[k]
        k += 1
      }
      if (closed >= 0) {
        if (text.slice(closed + 1).trim() !== '') {
          throw new Error(`name 标量闭合行还有多余内容（第 ${j + 1} 行）：${lines[j]}`)
        }
        return { start: i, end: j, indent, quote, value, raw: lines.slice(i, j + 1).join('\n') }
      }
      // 未闭合：进入下一行（YAML 折叠会把续行的缩进折掉，值里只留一个空格）
      value += ' '
      j += 1
      if (j >= lines.length) throw new Error(`name 标量引号未闭合（从第 ${i + 1} 行起）`)
      text = lines[j].replace(/^\s+/, '')
      offset = 0
    }
  }
  return null
}

/**
 * 把 `name:` 标量整段替换成**单行**（折叠的续行一并吃掉），其余行逐字不动。
 * 路径统一用正斜杠 —— 与 `install.mjs` 的 `quote()` 一致；Windows 反斜杠在单引号 YAML 里
 * 虽然合法，但会让新条目与旧条目写法不一致（2026-11-27 实机部署时踩到，第二次 apply 纠正）。
 * @param {string} text - 整份 YAML 文本。
 * @param {string} newValue - 新的 name 值（绝对路径，可带反斜杠）。
 * @param {number} [fromIndex]
 * @param {number} [toIndex] 条目结束行（不含）；越过就不算本条目的 name
 * @returns {{text: string, removedLines: number, value: string}}
 */
export function replaceNameScalar(text, newValue, fromIndex = 0, toIndex = undefined) {
  const lines = text.split('\n')
  const span = findNameScalar(lines, fromIndex, toIndex ?? lines.length)
  if (span === null) throw new Error('--upgrade 没找到本条目的 name 行（不会去改下一个插件的 name）。')
  const escaped = String(newValue).replaceAll('\\', '/').replaceAll("'", "''")
  const replacement = `${span.indent}name: '${escaped}'`
  const nextLines = [...lines.slice(0, span.start), replacement, ...lines.slice(span.end + 1)]
  return { text: nextLines.join('\n'), removedLines: span.end - span.start, value: span.value }
}

/**
 * 升级：替换 insert 块里的 id 行与 name 标量整段，config 与其它条目逐字保留。
 * 找不到 id 行 / name 行即抛错（不猜）。
 * @param {string} text
 * @param {{idPrefix: string, id: string, entry: string}} args
 */
export function applyUpgrade(text, { idPrefix, id, entry }) {
  const lines = text.split('\n')
  const idLine = new RegExp(`^\\s{4}- id: ${idPrefix}-[a-f0-9]{12}$`)
  const index = lines.findIndex((line) => idLine.test(line))
  if (index < 0) throw new Error('--upgrade 没找到已有的 tool-catalog 插入条目。')
  // 条目边界：id 行之后、下一条以 `- ` 开头的列表项之前。name 只在条目内找，
  // 否则「catalog 缺 name」会改到下一个插件的 name（独立复核 P2-1 实测）。
  const nextEntry = lines.findIndex((line, i) => i > index && /^\s{0,4}- /.test(line))
  const entryEnd = nextEntry < 0 ? lines.length : nextEntry
  const withNewId = [...lines.slice(0, index), `    - id: ${id}`, ...lines.slice(index + 1)].join('\n')
  const result = replaceNameScalar(withNewId, entry, index + 1, entryEnd)
  return { text: result.text, replacedName: result.value, removedLines: result.removedLines }
}

/**
 * 只读预览：release 目录里哪些文件要新建、哪些字节一致可复用、哪些冲突（不可覆盖）。
 * 不写任何文件（预览用这个，--apply 才走 writeFrozenRelease）。
 * @returns {Promise<{create: string[], reuse: string[], conflict: string[]}>}
 */
export async function inspectFrozenRelease(releaseDir, here, modules) {
  const create = []
  const reuse = []
  const conflict = []
  for (const file of modules) {
    const source = await fs.readFile(path.join(here, file))
    const target = path.join(releaseDir, file)
    try {
      const existing = await fs.readFile(target)
      if (existing.equals(source)) reuse.push(file)
      else conflict.push(file)
    } catch (error) {
      if (error?.code === 'ENOENT') create.push(file)
      else throw error
    }
  }
  return { create, reuse, conflict }
}

/**
 * 冻结 release：已存在就**只允许复用**（wx + 字节一致核对），绝不覆盖。
 * @returns {Promise<{created: string[], reused: string[], releaseDir: string}>}
 */
export async function writeFrozenRelease(releaseDir, here, modules) {
  await fs.mkdir(releaseDir, { recursive: true })
  const created = []
  const reused = []
  for (const file of modules) {
    const source = await fs.readFile(path.join(here, file))
    const target = path.join(releaseDir, file)
    try {
      await fs.writeFile(target, source, { flag: 'wx' })
      created.push(file)
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
      const existing = await fs.readFile(target)
      if (!existing.equals(source)) {
        throw new Error(`release 已有文件与当前源码字节不一致，拒绝覆盖冻结件：${target}`)
      }
      reused.push(file)
    }
  }
  return { created, reused, releaseDir }
}

/**
 * 写配置前的并发检查：本次运行开始时读到的字节必须仍是现在的字节。
 * @param {Buffer} before
 * @param {Buffer} current
 * @param {string} patchPath
 */
export function ensureUnchanged(before, current, patchPath) {
  if (!Buffer.from(before).equals(Buffer.from(current))) {
    throw new Error(`配置在本次运行期间被其它进程改过（${
      digest(before).slice(0, 12)
    }… → ${digest(current).slice(0, 12)}…），拒绝写入：${patchPath}`)
  }
}
