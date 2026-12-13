// GENERATED-BY: DSH subagent（材料来源适配器，2026-12-06）
// LAST-EDIT: 2026-12-06 收尾修正（父会话复核）：①读缓存改按 canonical `source.abs` 键 —— 两个逻辑来源映射同一真实文件时只读一次；
//   ②保留上游 30000 检查，并在**映射后**数组上再校验一次（新增 `sourceLogicalFile`、`file` 换成真实相对路径后序列化会变长）；
//   ③补五要素头与「四段章节 + B10，共 5 项」措辞；④读原始 Buffer + 严格 UTF-8 解码（非法即 unavailable，BOM 保留为 U+FEFF），
//   并按**实际 bytes 长度**复核同一 1 MiB cap（stat 检查保留），避免「U+FFFD 替换后 sha 不真却仍 ready」。
//   ⛔ 无研究/审批语义变更，⛔ 未改快照与旧 observer。
// PURPOSE: 把「框架材料原文」从**硬编码项目路径**改成**显式配置来源**的宿主侧读取器；
//          给主会话/观察者接入方提供同一份选材（四段章节 + B10，共 5 项）与同一段 guidance，但来源、scope 边界与失败语义全部显式。
// ORIGIN: 上轮 source 快照 `continuable-observer.test.mjs` 的 3 条材料路径失败（L84/L1396/L2116：期望 'ready' 实得 'unavailable'），
//         根因是快照 `framework-input.mjs` 把来源硬编码成 `AutoDL实验/…`；本工具把来源抽成显式配置，不改那两份原件。
// API:
//   createFrameworkMaterialsReader({scopeRoot, materialRoot, sourceFiles: {expectations, rules}}, dependencies?)
//     → (agent) => undefined | {status:'ready', guidance, materials[]} | {status:'unavailable', guidance, error, instruction}
//   · scopeRoot / materialRoot：**必须是绝对路径**；⛔ 不读 process.cwd、⛔ 不猜项目、⛔ 不按模块位置回溯仓库根。
//   · sourceFiles.expectations / sourceFiles.rules：materialRoot 内的**相对路径**，映射到真实文件；
//     每个来源都做 canonical realpath 校验，`..` 段、绝对路径、symlink/junction 越界一律拒绝。
//   · dependencies 只接受 `{fs: {readFileSync, realpathSync, statSync}}` 供测试注入读 spy；
//     ⛔ 不接真实 SDK / 模型 / 发送器 / 网络。
// 返回：
//   · undefined：agent 不在 scopeRoot 内（或缺 cwd / cwd 非绝对路径）⇒ **不读任何材料**。
//   · ready：`materials[]` 逐段给 `{file, sourceLogicalFile, heading, lineStart, lineEnd, text, sha256}`。
//     `file` 是**真实映射文件相对 materialRoot 的路径**（审计用真实读到的位置）；
//     `sourceLogicalFile` 是上游框架输入模块使用的逻辑路径（本仓库内没有该文件，⛔ 不能拿它冒充已读位置）。
//   · unavailable：缺配置 / 材料缺失或越界 / 章节缺失或重复 / B10 不唯一 / >1 MiB（stat 与读到的 bytes 各核一次）
//     / 不是合法 UTF-8 / 选材 >30000 字符（上游一次 + 映射后一次）。
//     ⛔ 不退回公开的 109 编号索引（kernel/contracts/framework_expectations.md），也不静默截断。
//   · 编码：读原始 Buffer，严格 UTF-8 解码（`fatal:true`）；BOM 保留为 U+FEFF（`ignoreBOM:true`），
//     所以 `sha256` 是**文件字节**的 sha；⛔ 不把非法字节替换成 U+FFFD 后仍称原文。
// 复用声明：只复用 dsh-source 快照 `framework-input.mjs` 的**纯选材逻辑**（`selectMaterials`）与 `guidance` 文案；
//   ⛔ 不复用它的 `projectRoot` / `buildFrameworkExpectations`（那两处按模块位置猜仓库根、按 cwd 判范围）。
//   ⚠️ 但 import 该模块时**它自己的顶层初始化仍会执行**：`structuralRoot(moduleDir)` 只按模块自身位置推仓库根，
//   `detectLayout(projectRoot)` 再对该根做两组锚点的只读 `statSync` 探测（upstream：`AutoDL实验/框架/…` 与
//   `AutoDL实验/实验记录/…`；portable：`kernel/contracts/framework_expectations.md` 与 `research_core.md`），
//   ⛔ 不再向上找根，并导出推断出的 `projectRoot` / `projectLayout`。
//   本模块**不采用**那个推断根（也从不按它读文件），但因此**不能宣称 import 过程零路径探测**——只是探测只读、无副作用。
//   这是**仓库内依赖**：本模块单独打包到宿主时会缺 `../../../adapters/dsh-source/.../framework-input.mjs`，
//   ⛔ 不代表可单文件分发；打包需随附该纯选材模块（或在发布件里冻结同一实现）。
// 语义边界：只说明「选入了哪几段原文」，⛔ 不称全文已注入、⛔ 不称已读全部规则、⛔ 不产生任何授权/批准。
// 运行测试: node kernel/hosts/dsh/tools/framework-materials.test.mjs
//          也已列入本仓库 `research.py selftest --plugins` 的显式离线测试清单。
// CUMULATIVE-DELTA: 首版显式来源适配器（scope/material 双根 + sourceFiles 映射 + realpath 越界拦截 + 失败即 unavailable）。
//   ⛔ 未接线到观察者/宿主，⛔ 未改 kernel/adapters/dsh-source 快照与 kernel/hosts/dsh/plugins/goal-observer。
// PORT-NOTE（2026-12-10 迁入 autoresearch-final 副本）：代码逐字迁入，仅更新两处过期注释
//   （import 副作用说明里的 `resolveProjectRoot()` / 「向上最多 6 级找根」，以及「自检 --plugins 会发现 tools/*.test.mjs」）。
//   · 现行 `selectMaterials(readSource, layout = 'upstream')` 的默认仍是 upstream 那五处锚点，所以本适配器继续
//     按 `AutoDL实验/…` 两份**逻辑来源**映射真实文件，⛔ 不会拿 kernel/contracts 的中性化契约冒充原项目原文；
//     要改用 portable 契约必须显式传 layout 并改 LOGICAL_SOURCES —— 本副本**不做**这件事。
//   · scope/material 双根、realpath 越界拦截、严格 UTF-8 解码与字节级 sha、缺件即 unavailable 的语义逐字未变。

import { readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { TextDecoder } from 'node:util'
import { guidance, selectMaterials } from '../../../adapters/dsh-source/dsh-goal-observer/framework-input.mjs'

/** 单个源文件的字节上限（沿用上游 framework-input.mjs 的口径）。 */
export const MAX_FILE_BYTES = 1024 * 1024
/** 选材（四段章节 + B10，共 5 项）序列化后的字符上限（沿用上游 30000 口径，不静默截断）。
 *  上游 selectMaterials 先用它自己那份数组检查一次；本模块在映射元数据加进来后再按同一上限检查最终数组。 */
export const MAX_MATERIALS_CHARS = 30000

/** 上游框架输入模块使用的逻辑路径；本仓库内没有这些文件，只作为 `sourceLogicalFile` 记录。 */
export const LOGICAL_SOURCES = Object.freeze({
  expectations: 'AutoDL实验/框架/FRAMEWORK_EXPECTATIONS_2026-10-10.md',
  rules: 'AutoDL实验/实验记录/EXPERIMENT_RULES.md',
})

export const UNAVAILABLE_INSTRUCTION = '无法读取本 scope 的框架材料原文。先让主 agent 核查配置的 materialRoot 与 sourceFiles 映射。'
  + '不得据缺失材料推定批准、扩大测试、启动待批动作或宣称完成；也不得改用公开编号索引代替原文。'
  + '可以继续不依赖缺失材料的已授权工作。'

const DEFAULT_FS = { readFileSync, realpathSync, statSync }
const REQUIRED_KEYS = ['expectations', 'rules']

// 严格 UTF-8 解码：非法字节 ⇒ 抛错（上层转 unavailable），⛔ 不替换成 U+FFFD 冒充原文。
// `ignoreBOM: true` ⇒ BOM 保留为 U+FEFF 字符，与文件字节一一对应（这样上游算出的 sha 才等于文件字节 sha）；
// ⛔ 不静默去 BOM、⛔ 不做换行/空白归一（交上游的仍是解码后的原样文本）。
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

function decodeUtf8Strict(bytes, rel) {
  try {
    return UTF8_DECODER.decode(bytes)
  } catch (error) {
    throw new Error(`材料不是合法 UTF-8：${rel}（${error.message}）`)
  }
}

function isInside(rootReal, candidateReal) {
  const rel = path.relative(rootReal, candidateReal)
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep))
}

function unavailable(error) {
  return { status: 'unavailable', guidance, error, instruction: UNAVAILABLE_INSTRUCTION }
}

/** 配置一次校验，不碰磁盘：缺项/相对根/越界相对路径都变成可回传的错误文本（⇒ unavailable，⛔ 不是 ready）。 */
function normalizeConfig(options) {
  const { scopeRoot, materialRoot, sourceFiles } = options ?? {}
  for (const [name, value] of [['scopeRoot', scopeRoot], ['materialRoot', materialRoot]]) {
    if (typeof value !== 'string' || value.length === 0) return { error: `缺少显式配置：${name} 必须是绝对路径` }
    if (!path.isAbsolute(value)) return { error: `${name} 必须是绝对路径（不读 process.cwd、不猜项目）：${value}` }
  }
  const files = sourceFiles ?? {}
  const mapped = {}
  for (const key of REQUIRED_KEYS) {
    const rel = files[key]
    if (typeof rel !== 'string' || rel.length === 0) return { error: `未配置材料来源：sourceFiles.${key}` }
    if (path.isAbsolute(rel)) return { error: `材料来源必须是 materialRoot 内的相对路径：${key}=${rel}` }
    if (rel.split(/[\\/]+/).includes('..')) return { error: `材料来源不得含 ..：${key}=${rel}` }
    mapped[key] = rel
  }
  return { scopeRoot, materialRoot, ...mapped }
}

/**
 * 建一个材料读取器。返回的函数对同一 agent 幂等：每次调用都重新读盘。
 * @param {{scopeRoot: string, materialRoot: string, sourceFiles: {expectations: string, rules: string}}} options
 * @param {{fs?: {readFileSync?: Function, realpathSync?: Function, statSync?: Function}}} [dependencies]
 */
export function createFrameworkMaterialsReader(options, dependencies = {}) {
  const fs = { ...DEFAULT_FS, ...(dependencies?.fs ?? {}) }
  const config = normalizeConfig(options)

  return function readFrameworkMaterials(agent) {
    if (config.error) return unavailable(config.error) // 默认无配置：⛔ 不是 ready，也不读材料

    const cwd = agent?.session?.header?.cwd
    if (typeof cwd !== 'string' || cwd.length === 0 || !path.isAbsolute(cwd)) return undefined

    let scopeReal
    try {
      scopeReal = fs.realpathSync(config.scopeRoot)
      if (!fs.statSync(scopeReal).isDirectory()) return unavailable(`scopeRoot 不是目录：${config.scopeRoot}`)
    } catch (error) {
      return unavailable(`scopeRoot 不存在或不可读：${config.scopeRoot}（${error.message}）`)
    }
    let cwdReal
    try { cwdReal = fs.realpathSync(cwd) } catch { return undefined } // 会话目录不存在 ⇒ 不在 scope，不猜
    if (!isInside(scopeReal, cwdReal)) return undefined

    try {
      const materialReal = fs.realpathSync(config.materialRoot)
      if (!fs.statSync(materialReal).isDirectory()) throw new Error(`materialRoot 不是目录：${config.materialRoot}`)

      // 每个来源做 canonical 校验：真实路径必须仍在 materialRoot 内（挡住 ../ 与 symlink/junction 越界）。
      const sources = {}
      for (const key of REQUIRED_KEYS) {
        const rel = config[key]
        const real = fs.realpathSync(path.join(materialReal, rel))
        if (!isInside(materialReal, real)) throw new Error(`材料来源越界（realpath 不在 materialRoot 内）：${key}=${rel}`)
        if (!fs.statSync(real).isFile()) throw new Error(`材料来源不是文件：${key}=${rel}`)
        sources[LOGICAL_SOURCES[key]] = { abs: real, rel: path.relative(materialReal, real) }
      }

      // 同轮每**真实文件**只读一次：缓存键按 canonical `abs`，两个逻辑来源映射同一文件时也只读一次；
      // 跨轮重新读（cache 每次调用新建）。
      // 读原始 bytes → 按 bytes 长度复核 1 MiB（stat 检查保留，防 stat 与 read 之间的变化）→ 严格 UTF-8 解码。
      // ⛔ 不用 readFileSync(..., 'utf8')：它把非法字节换成 U+FFFD，段头仍合法时照样 ready，
      //    于是上游 selectMaterials 算出的 sha 变成「替换后字符串」的 sha，不再是文件字节的 sha。
      const cache = new Map()
      const readSource = logical => {
        const source = sources[logical]
        if (!source) throw new Error(`上游选材请求了未配置来源：${logical}`)
        if (!cache.has(source.abs)) {
          if (fs.statSync(source.abs).size > MAX_FILE_BYTES) throw new Error(`源文件超过 1 MiB：${source.rel}`)
          const bytes = fs.readFileSync(source.abs) // 不给编码 ⇒ 拿到原始 Buffer
          if (!Buffer.isBuffer(bytes)) throw new Error(`材料读取未返回原始 bytes：${source.rel}`)
          if (bytes.length > MAX_FILE_BYTES) throw new Error(`源文件超过 1 MiB：${source.rel}`)
          cache.set(source.abs, decodeUtf8Strict(bytes, source.rel))
        }
        return cache.get(source.abs)
      }

      const materials = selectMaterials(readSource).map(material => ({
        ...material,
        file: sources[material.file].rel, // 真实映射相对路径：审计按它定位
        sourceLogicalFile: material.file, // 上游逻辑路径：⚠️ 本仓库内不存在，⛔ 不是已读位置
      }))
      // 上游已按它那份数组检查过 30000；映射后新增 sourceLogicalFile、file 换成真实相对路径，序列化会变长，
      // 所以对**最终 mapped 数组**再检查一次。两条都保留，⛔ 不静默截断、⛔ 不丢元数据换绿。
      if (JSON.stringify(materials).length > MAX_MATERIALS_CHARS) {
        throw new Error(`选入预期含映射元数据后超过 ${MAX_MATERIALS_CHARS} 字符，须复核范围，不能静默截断`)
      }
      return { status: 'ready', guidance, materials }
    } catch (error) {
      return unavailable(error.message)
    }
  }
}
