// GENERATED-BY: DSH subagent（round4 离线 staging，2026-12-06）
// LAST-EDIT: 首版。仅把仓库快照原件按**两处精确替换**装进 outputDir，并附 manifest 与同名 bridge。
// PURPOSE: 库（⛔ 不默认执行）：给「可核验的离线观察者接线」用 —— 把 dsh-source 快照的观察者 + 续接池 + 材料读取桥
//          装到一个**显式指定、必须不存在**的输出目录里，供测试 import 真实的 generate/apply 接线。
// ORIGIN: kernel/adapters/dsh-source/dsh-goal-observer/{continuable-observer.mjs,continuable.mjs}（快照原件，只读）
//          + kernel/hosts/dsh/tools/framework-materials.mjs（材料读取器，显式来源）。
// API:
//   export function stagePortableObserver({outputDir, scopeRoot, materialRoot, sourceFiles, bindingModule})
//     → manifest 对象；同时写出 4 个文件：
//       continuable-observer.mjs（只改 2 处）、continuable.mjs（逐字节复制）、framework-input.mjs（bridge）、manifest.json
//   参数：
//     · outputDir / scopeRoot / materialRoot / bindingModule：**必须绝对路径**（⛔ 不读 process.cwd、⛔ 不猜项目）；
//     · outputDir 必须**不存在**（拒覆写），且不得是 scopeRoot/materialRoot 本身、不得位于二者之内、也不得是二者祖先；
//     · bindingModule 必须是**已存在的文件**；缺失=参数不合格，拒 stage（运行期文件被删由观察者自己报 binding-read-failed）；
//     · sourceFiles：{expectations, rules}，materialRoot 内的相对路径；**材料正文由运行期 reader 读**，stage 不强读
//       （材料缺失/不合规在运行期表现为 unavailable，⛔ 不在 stage 阶段预判真研究材料）。
//   精确替换（各 1 次；不符或非最小改动即抛错、不写任何文件）：
//     (1) `import { buildFrameworkExpectations, projectRoot } from './framework-input.mjs'`
//         → 加 `bindingModule` 标识符（同文件由 bridge 提供这三个导出）；
//     (2) `const file = path.join(projectRoot, 'install', 'dsh-status-review', 'binding.mjs')`
//         → `const file = bindingModule`（bridge 导出显式模块路径）。
//     用**不带缩进的子串**替换，保留原缩进；写盘前做「反向还原后与源逐字相同」自证。
// 边界（必须随读）：
//   · 输出是**本机离线 staging**，⛔ 不是可分发安装包、⛔ 未安装、⛔ 未部署、⛔ 未热加载、⛔ 未注册到宿主。
//   · 不含 profile / 凭据 / SDK / 模型 / 发送器；不读 process.cwd；不创建假 `install/`、不创建原框架树。
//   · bridge 令 `projectRoot = scopeRoot`，而观察者把这个 root 同时作为 `boundTopics(root, sessionId)` 的参数
//     ⇒ **只能证明显式 binding 模块接线**；⛔ 不证明旧 `install/dsh-status-review/binding.mjs` 默认库位置兼容，
//     ⛔ 也不证明任何数据库迁移或真实专题库可用。
//   · manifest 里的源 sha 是**本次实际读到的字节 sha**；若与上游冻结值不同，按实际记录，⛔ 不伪造冻结。
// 运行测试: node kernel/hosts/dsh/tools/stage-portable-observer.test.mjs

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { TextDecoder } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
// 仓库内绝对依赖：按**本模块位置**解析（⛔ 不读 cwd、⛔ 不猜项目根）。
const REPO_ROOT = path.resolve(HERE, '../../../..')
export const SNAPSHOT_DIR = path.join(REPO_ROOT, 'kernel', 'adapters', 'dsh-source', 'dsh-goal-observer')
export const SNAPSHOT_OBSERVER = path.join(SNAPSHOT_DIR, 'continuable-observer.mjs')
export const SNAPSHOT_CONTINUABLE = path.join(SNAPSHOT_DIR, 'continuable.mjs')
export const MATERIALS_MODULE = path.join(HERE, 'framework-materials.mjs')

export const IMPORT_BEFORE = "import { buildFrameworkExpectations, projectRoot } from './framework-input.mjs'"
export const IMPORT_AFTER = "import { buildFrameworkExpectations, projectRoot, bindingModule } from './framework-input.mjs'"
export const FILE_BEFORE = "const file = path.join(projectRoot, 'install', 'dsh-status-review', 'binding.mjs')"
export const FILE_AFTER = 'const file = bindingModule'

export const OUTPUT_FILES = Object.freeze({
  observer: 'continuable-observer.mjs',
  continuable: 'continuable.mjs',
  bridge: 'framework-input.mjs',
  manifest: 'manifest.json',
})

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

function requireAbsolute(name, value) {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`参数不合格：${name} 必须是绝对路径`)
  if (!path.isAbsolute(value)) throw new Error(`参数不合格：${name} 必须是绝对路径（${value}）`)
  return path.resolve(value)
}

function insideOf(parent, child) {
  const rel = path.relative(parent, child)
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep))
}

/** 规范路径：从最近的**已存在**祖先 realpath 出发，再接剩余段。
 *  ⛔ 不用纯词法比较：outputDir 尚不存在时，词法路径会被 junction/symlink 祖先绕进 scope/material 树。 */
function canonicalize(target) {
  let current = path.resolve(target)
  const tail = []
  while (!existsSync(current)) {
    const parent = path.dirname(current)
    if (parent === current) break
    tail.unshift(path.basename(current))
    current = parent
  }
  const base = existsSync(current) ? realpathSync(current) : current
  return tail.length ? path.join(base, ...tail) : base
}

function validate(options) {
  const { outputDir, scopeRoot, materialRoot, sourceFiles, bindingModule } = options ?? {}
  const out = requireAbsolute('outputDir', outputDir)
  const scope = requireAbsolute('scopeRoot', scopeRoot)
  const material = requireAbsolute('materialRoot', materialRoot)
  const binding = requireAbsolute('bindingModule', bindingModule)

  const files = sourceFiles ?? {}
  const mapped = {}
  for (const key of ['expectations', 'rules']) {
    const rel = files[key]
    if (typeof rel !== 'string' || rel.length === 0) throw new Error(`参数不合格：sourceFiles.${key} 缺失`)
    if (path.isAbsolute(rel)) throw new Error(`参数不合格：sourceFiles.${key} 必须是 materialRoot 内的相对路径`)
    if (rel.split(/[\\/]+/).includes('..')) throw new Error(`参数不合格：sourceFiles.${key} 不得含 ..`)
    mapped[key] = rel
  }

  if (existsSync(out)) throw new Error(`输出目录已存在，拒绝覆写：${out}`)

  if (!existsSync(binding)) throw new Error(`参数不合格：bindingModule 文件不存在：${binding}`)
  if (!statSync(binding).isFile()) throw new Error(`参数不合格：bindingModule 不是文件：${binding}`)
  for (const [name, file] of [['快照观察者', SNAPSHOT_OBSERVER], ['快照池', SNAPSHOT_CONTINUABLE], ['材料读取器', MATERIALS_MODULE]]) {
    if (!existsSync(file)) throw new Error(`仓库内依赖缺失（${name}）：${file}`)
  }

  // containment 用**canonical** 比较（含尚未存在的 output 段），挡住祖先 junction/symlink 逃逸。
  const outCanonical = canonicalize(out)
  const scopeCanonical = canonicalize(scope)
  const materialCanonical = canonicalize(material)
  if (insideOf(scopeCanonical, outCanonical) || insideOf(materialCanonical, outCanonical)) {
    throw new Error(`输出目录不得位于 scopeRoot 或 materialRoot 之内（canonical）：${outCanonical}`)
  }
  if (insideOf(outCanonical, scopeCanonical) || insideOf(outCanonical, materialCanonical)) {
    throw new Error(`输出目录不得是 scopeRoot/materialRoot 的祖先（canonical）：${outCanonical}`)
  }
  return {
    out, outCanonical,
    scope, scopeCanonical,
    material, materialCanonical,
    binding: realpathSync(binding), // binding 也按 canonical 记录（便于复核/加载同一文件）
    sourceFiles: mapped,
  }
}

function applyExactPatches(source) {
  const patches = [
    { id: 'import-bindingModule', description: '框架输入 import 行加 bindingModule 标识符', before: IMPORT_BEFORE, after: IMPORT_AFTER },
    { id: 'binding-file', description: 'loadBoundTopics 的默认库路径换成 bridge 导出的显式模块路径', before: FILE_BEFORE, after: FILE_AFTER },
  ]
  let text = source
  for (const patch of patches) {
    const matches = text.split(patch.before).length - 1
    patch.matches = matches
    if (matches !== 1) throw new Error(`精确替换不符：${patch.id} 期望 1 处，实际 ${matches} 处（拒绝写出）`)
    text = text.replace(patch.before, patch.after)
  }
  // 最小性自证：把两处 after 还原成 before 必须与源逐字相同（多改一个字都不允许）。
  const roundTrip = text.replace(IMPORT_AFTER, IMPORT_BEFORE).replace(FILE_AFTER, FILE_BEFORE)
  if (roundTrip !== source) throw new Error('精确替换不是最小改动：反向还原后与源不一致（拒绝写出）')
  if (text.includes("path.join(projectRoot, 'install'")) throw new Error('替换后仍残留 install 默认库路径（拒绝写出）')
  if (!text.includes("from './continuable.mjs'") || !text.includes("from './framework-input.mjs'")) {
    throw new Error('替换后相对 import 不符合预期（拒绝写出）')
  }
  return { text, patches }
}

function bridgeText({ scope, material, sourceFiles, binding }) {
  const url = pathToFileURL(MATERIALS_MODULE).href
  return [
    '// GENERATED-BY: stage-portable-observer.mjs（本机离线 staging 的 bridge，⛔ 不是可分发安装包）',
    '// 只给 staged 观察者提供它需要的三个导出：projectRoot / bindingModule / buildFrameworkExpectations。',
    '// ⚠️ projectRoot = 显式 scopeRoot；观察者把它同时当 boundTopics(root, sessionId) 的 root 参数，',
    '//    ⇒ 只证明显式 binding 模块接线，⛔ 不证明旧 install/dsh-status-review 默认库位置或任何数据库迁移。',
    `// 仓库内绝对依赖：${MATERIALS_MODULE}`,
    `import { createFrameworkMaterialsReader } from ${JSON.stringify(url)};`,
    `export const projectRoot = ${JSON.stringify(scope)};`,
    `export const bindingModule = ${JSON.stringify(binding)};`,
    'export const buildFrameworkExpectations = createFrameworkMaterialsReader({',
    '  scopeRoot: projectRoot,',
    `  materialRoot: ${JSON.stringify(material)},`,
    '  sourceFiles: {',
    `    expectations: ${JSON.stringify(sourceFiles.expectations)},`,
    `    rules: ${JSON.stringify(sourceFiles.rules)},`,
    '  },',
    '});',
    '',
  ].join('\n')
}

const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/** 以 Buffer 读源文件 → 严格 UTF-8 解码（BOM 保留为 U+FEFF）→ 往返核 verify。
 *  ⛔ 不用 readFileSync(...,'utf8') 之后重新编码取 hash：那样得到的 sha 不保证是文件字节的 sha。 */
function readSourceStrict(file) {
  const bytes = readFileSync(file)
  let text
  try {
    text = UTF8_DECODER.decode(bytes)
  } catch (error) {
    throw new Error(`快照源不是合法 UTF-8（拒绝 stage）：${file}（${error.message}）`)
  }
  if (!Buffer.from(text, 'utf8').equals(bytes)) throw new Error(`快照源 UTF-8 往返不一致（拒绝 stage）：${file}`)
  return { bytes, text, sha256: sha256(bytes) }
}

export function stagePortableObserver(options) {
  const config = validate(options)

  const observer = readSourceStrict(SNAPSHOT_OBSERVER)
  const continuable = readSourceStrict(SNAPSHOT_CONTINUABLE)
  const bindingBytes = readFileSync(config.binding)
  const { text: patchedObserver, patches } = applyExactPatches(observer.text)
  const bridge = bridgeText(config)

  // 先算好全部字节，再创建目录：任何校验失败都不留半成品。
  // ⚠️ manifest 只记录**其它生成物**的 sha/bytes，⛔ 不记录自身（自 hash 不可能自洽）；manifest.json 的实际 sha 由外部 runner 记录。
  const outputs = [
    { name: OUTPUT_FILES.observer, role: 'patched observer（仅 2 处精确替换）', bytes: Buffer.from(patchedObserver, 'utf8') },
    { name: OUTPUT_FILES.continuable, role: '逐字节复制的续接池', bytes: continuable.bytes },
    { name: OUTPUT_FILES.bridge, role: 'bridge：显式 projectRoot/bindingModule/材料读取器', bytes: Buffer.from(bridge, 'utf8') },
  ]
  const manifest = {
    tool: 'stage-portable-observer',
    generatedAt: new Date().toISOString(),
    kind: 'local-offline-staging',
    notDistributable: true,
    deployed: false,
    installed: false,
    config: {
      outputDir: config.out,
      outputDirCanonical: config.outCanonical,
      scopeRoot: config.scope,
      scopeRootCanonical: config.scopeCanonical,
      materialRoot: config.material,
      materialRootCanonical: config.materialCanonical,
      sourceFiles: config.sourceFiles,
      bindingModule: config.binding, // canonical 绝对路径（stage 时不执行该模块）
      bindingModuleFileUrl: pathToFileURL(config.binding).href,
      bindingModuleSha256: sha256(bindingBytes),
      bindingModuleBytes: bindingBytes.length,
    },
    repositoryDependencies: [
      { role: '快照观察者', path: SNAPSHOT_OBSERVER, sha256: observer.sha256, bytes: observer.bytes.length, encoding: 'utf-8（严格解码 + 往返核验）' },
      { role: '快照续接池', path: SNAPSHOT_CONTINUABLE, sha256: continuable.sha256, bytes: continuable.bytes.length, encoding: '二进制逐字节复制' },
      { role: '材料读取器', path: MATERIALS_MODULE, sha256: sha256(readFileSync(MATERIALS_MODULE)), bytes: statSync(MATERIALS_MODULE).size },
    ],
    patches: patches.map(p => ({ id: p.id, description: p.description, matches: p.matches, before: p.before, after: p.after })),
    outputs: outputs.map(o => ({ name: o.name, role: o.role, sha256: sha256(o.bytes), bytes: o.bytes.length })),
    verificationLimits: [
      '仅本机离线 staging：未安装、未部署、未注册到宿主、未热加载；⛔ 不是可分发安装包。',
      'bridge 只证明显式 binding 模块接线；⛔ 不证明旧 install/dsh-status-review/binding.mjs 默认库位置兼容，也不证明数据库迁移。',
      '材料 ready/unavailable 由仓库 framework-materials.mjs 决定；staging 不校验真实研究材料正文。',
      '源文件 sha 为本次实际读到的字节 sha；若与上游冻结值不同，以本 manifest 为准，不伪造冻结。',
      'manifest.json 自身的 sha/bytes 不在 outputs 里（自 hash 不自洽），由外部记录。',
      '不含 profile / 凭据 / SDK / 模型 / 发送器；不读 process.cwd。',
    ],
  }
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`

  mkdirSync(config.out, { recursive: false })
  for (const output of outputs) writeFileSync(path.join(config.out, output.name), output.bytes)
  writeFileSync(path.join(config.out, OUTPUT_FILES.manifest), manifestText, 'utf8')
  return JSON.parse(manifestText)
}
