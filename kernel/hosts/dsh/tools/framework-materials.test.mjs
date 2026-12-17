// LAST-EDIT: 2026-12-17 | CUMULATIVE-DELTA: 公开副本使用可移植路径或合成标识。
// GENERATED-BY: DSH subagent（材料来源适配器回归，2026-12-06）
// LAST-EDIT: 2026-12-06 收尾修正（父会话复核）：补「双逻辑来源映射同一真实文件 ⇒ 仍只读一次」「映射后元数据把选材推出 30000 ⇒ unavailable」
//          两条回归；再补「非法 UTF-8（段头仍合法）⇒ unavailable」「BOM/普通 UTF-8 的 sha == 文件字节 sha」
//          「stat 报小但读取到的 bytes 仍超 1 MiB ⇒ unavailable」三条（先红后绿，raw 均留证）。
// PURPOSE: `framework-materials.mjs` 的离线回归 —— 显式来源映射、scope 隔离、失败如实 unavailable、
//          realpath 越界拦截、同轮只读一次与跨轮重读、严格 UTF-8 与字节级 sha，全部用**合成临时文件**（⛔ 不复制任何真实研究材料）。
// ORIGIN: 上轮 source 快照 `continuable-observer.test.mjs` 的 3 条材料路径失败（L84/L1396/L2116：
//         frameworkExpectations.status 期望 'ready' 实得 'unavailable'，因为快照 framework-input.mjs
//         硬编码 `AutoDL实验/…` 源文件）；本文件只验证新适配器，⛔ 不改快照、⛔ 不改旧 observer。
// 边界: 纯离线。fixture 全在 os.tmpdir() 下合成；⛔ 不读真实 profile / 不联网 / 不安装 / 不调模型/发送器；
//       ⛔ 不使用 process.cwd 作为来源（唯一的 cwd 相关断言是「不依赖它」）。
// 运行: node kernel/hosts/dsh/tools/framework-materials.test.mjs
//       本文件也在 `python -X utf8 -B research.py selftest --plugins` 的显式离线测试清单中。
// CUMULATIVE-DELTA: 首版 14 条（映射/行号/sha/scope/缺配置/章节/B10/1MiB/30000/越界/symlink/缓存/instruction）；
//   收尾修正 +2 条（combined 双映射读次数、映射后 30000），编码/字节轮 +3 条（非法 UTF-8、BOM 与普通 UTF-8 的字节 sha、
//   stat 报小但 bytes 超 1 MiB）。共 19 条。⛔ 无研究/审批语义变更。
// PORT-NOTE（2026-12-10 迁入 autoresearch-final 副本）：本文件从 `D:\example-framework` 逐字迁入；
//   唯一适配是「B10 缺行/重复」两格的**错误文案期望**（该格注释已写明原因：现行上游 row() 措辞变了）。
//   期望仍要求错误原文同时含 `B10` 与「不唯一或缺失」⇒ 仍是同一条负例断言，⛔ 未弱化、⛔ 未删除；
//   其余 18 条断言与原文件逐字相同。

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  mkdirSync, mkdtempSync, readFileSync, realpathSync as realRealpath, rmSync, statSync as realStat,
  symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'

import { createFrameworkMaterialsReader, LOGICAL_SOURCES } from './framework-materials.mjs'
import { guidance as upstreamGuidance, selectMaterials as upstreamSelectMaterials } from '../../../adapters/dsh-source/dsh-goal-observer/framework-input.mjs'

const WORK = mkdtempSync(path.join(tmpdir(), 'framework-materials-test-'))
const MARK = '（合成夹具，⛔ 非真实研究材料）'
let seq = 0

after(() => rmSync(WORK, { recursive: true, force: true }))

const sha = text => createHash('sha256').update(text).digest('hex')
const shaBytes = buffer => createHash('sha256').update(buffer).digest('hex')
const lines = list => list.join('\n')

// ── 合成材料：段头与上游选材规格逐字对齐（`## 0.6 ` / `#### 1.2.3 ` / `#### 1.2.4 ` / `### 1.14.1 ` / `| **B10** |`）──
const EXP_LINES = [
  `# 合成预期表${MARK}`, // 1
  '合成说明：由测试生成，不复制任何真实材料正文。', // 2
  '## 0.6 合成节奏', // 3
  '- 合成要点 A', // 4
  '- 合成要点 B', // 5
  '## 0.7 合成后段', // 6
  '无关正文', // 7
  '| 编号 | 应发生的行为 |', // 8
  '| --- | --- |', // 9
  '| **B10** | 合成审批超时（测试用），不复制真实规则 |', // 10
  '尾部无关行', // 11
]
const RULES_LINES = [
  `# 合成实验规则${MARK}`, // 1
  '## 1.2 合成节', // 2
  '#### 1.2.3 合成子节', // 3
  '规则正文 123', // 4
  '#### 1.2.4 合成子节', // 5
  '规则正文 124', // 6
  '## 1.14 合成节', // 7
  '### 1.14.1 合成子节', // 8
  '规则正文 1141', // 9
]
const EXP = lines(EXP_LINES)
const RULES = lines(RULES_LINES)

const agentAt = cwd => ({ session: { id: 'synthetic-scope-session', header: { cwd } } })

/** 读 spy：只包 readFileSync（统计「材料被读了几次」），realpath/stat 用真实现。 */
function spyFs() {
  const reads = []
  return {
    reads,
    fs: {
      readFileSync: (file, ...rest) => { reads.push(String(file)); return readFileSync(file, ...rest) },
      realpathSync: realRealpath,
      statSync: realStat,
    },
  }
}

/** 造一套目录：materialRoot 与 scopeRoot 分离，材料故意放在与上游不同的相对路径下。 */
function build({ expectations = EXP, rules = RULES, expRel = path.join('policy', 'EXPECTATIONS.md'), rulesRel = path.join('policy', 'rules', 'EXPERIMENT_RULES.md'), deps } = {}) {
  seq += 1
  const materialRoot = path.join(WORK, `mats-${seq}`)
  const scopeRoot = path.join(WORK, `scope-${seq}`)
  const abs = rel => path.join(materialRoot, rel)
  mkdirSync(path.dirname(abs(expRel)), { recursive: true })
  mkdirSync(path.dirname(abs(rulesRel)), { recursive: true })
  // 允许直接写 Buffer（非法 UTF-8 / BOM 夹具需要精确控制字节）。
  writeFileSync(abs(expRel), expectations, typeof expectations === 'string' ? 'utf8' : undefined)
  writeFileSync(abs(rulesRel), rules, typeof rules === 'string' ? 'utf8' : undefined)
  mkdirSync(path.join(scopeRoot, 'project'), { recursive: true })
  const reader = createFrameworkMaterialsReader(
    { scopeRoot, materialRoot, sourceFiles: { expectations: expRel, rules: rulesRel } },
    deps,
  )
  return {
    materialRoot,
    scopeRoot,
    inside: path.join(scopeRoot, 'project'),
    outside: path.join(WORK, `outside-${seq}`),
    expAbs: abs(expRel),
    rulesAbs: abs(rulesRel),
    expRel,
    rulesRel,
    reader,
  }
}

test('正例｜不同目录布局显式映射：5 段选材、真实相对路径、上游逻辑路径、行号与 sha 准确', () => {
  const w = build()
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'ready', JSON.stringify(result))
  assert.equal(result.materials.length, 5)
  assert.deepEqual(
    result.materials.map(m => m.heading),
    ['## 0.6 合成节奏', '#### 1.2.3 合成子节', '#### 1.2.4 合成子节', '### 1.14.1 合成子节', 'B10 审批超时'],
  )
  // 真实映射路径 vs 上游逻辑路径必须分开记，不能拿逻辑路径冒充已读位置。
  // 相对路径按平台 native 分隔符返回（path.relative 的输出），所以期望值也用 path.join 拼。
  assert.deepEqual(result.materials.map(m => m.file), [
    w.expRel, w.rulesRel, w.rulesRel, w.rulesRel, w.expRel,
  ])
  assert.deepEqual(result.materials.map(m => m.sourceLogicalFile), [
    LOGICAL_SOURCES.expectations, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.expectations,
  ])
  assert.ok(result.materials.every(m => m.file !== m.sourceLogicalFile))
  // 行号按 1 基、首尾都含（与上游 selectMaterials 同口径）。
  assert.deepEqual(result.materials.map(m => [m.lineStart, m.lineEnd]), [[3, 5], [3, 4], [5, 6], [8, 9], [10, 10]])
  // 逐段正文单独校验（防止「拿到数组就自称通过」）。
  assert.equal(result.materials[0].text, '## 0.6 合成节奏\n- 合成要点 A\n- 合成要点 B')
  assert.equal(result.materials[1].text, '#### 1.2.3 合成子节\n规则正文 123')
  assert.equal(result.materials[2].text, '#### 1.2.4 合成子节\n规则正文 124')
  assert.equal(result.materials[3].text, '### 1.14.1 合成子节\n规则正文 1141')
  assert.equal(result.materials[4].text, EXP_LINES[9])
  // sha 是真实文件的 sha（两段来自同一文件 ⇒ 同一值）。
  assert.equal(result.materials[0].sha256, sha(EXP))
  assert.equal(result.materials[4].sha256, sha(EXP))
  assert.equal(result.materials[1].sha256, sha(RULES))
  // 只说明「选入了哪几段原文」：⛔ 不是全文、⛔ 不是授权。
  assert.ok(!result.materials[0].text.includes('尾部无关行'), '⛔ 选材不能整文件倒出')
  assert.ok(!result.materials[0].text.includes('## 0.7'), '⛔ 选材不能越过段末')
  assert.equal(result.guidance, upstreamGuidance, 'guidance 必须原文复用上游，不自行改写研究/审批语义')
  assert.ok(result.guidance.includes('不是新的真人授权'))
  for (const key of Object.keys(result)) assert.doesNotMatch(key, /auth|grant|inject/i, `⛔ 结果里不该有 ${key} 这种授权/注入口径`)
})

test('负例｜非本 scope：返回 undefined 且一次材料都不读', () => {
  const spy = spyFs()
  const w = build({ deps: { fs: spy.fs } })
  const sibling = `${w.scopeRoot}-sibling`
  mkdirSync(sibling, { recursive: true })

  for (const [label, cwd] of [['同级目录', w.outside], ['前缀相同的兄弟目录', sibling], ['父目录', WORK]]) {
    const result = w.reader(agentAt(cwd))
    assert.equal(result, undefined, `${label}：非本 scope 必须 undefined`)
  }
  assert.deepEqual(spy.reads, [], '非本 scope 连材料都不该读')
})

test('负例｜cwd 缺失/相对/非字符串：一律 undefined，不猜当前目录', () => {
  const spy = spyFs()
  const w = build({ deps: { fs: spy.fs } })
  const cases = [
    ['无 agent', undefined],
    ['空对象', {}],
    ['缺 session', { session: {} }],
    ['缺 header', { session: { header: {} } }],
    ['相对 cwd', agentAt('project')],
    ['空串 cwd', agentAt('')],
    ['cwd 不是字符串', { session: { header: { cwd: 42 } } }],
    ['cwd 指向不存在的目录', agentAt(path.join(w.scopeRoot, 'no-such-dir'))],
  ]
  for (const [label, agent] of cases) assert.equal(w.reader(agent), undefined, `${label}：应 undefined`)
  assert.deepEqual(spy.reads, [], 'undefined 分支不许读材料')
})

test('负例｜无配置 / 相对根：默认不是 ready，且零读取', () => {
  const spy = spyFs()
  const w = build({ deps: { fs: spy.fs } })
  const inScope = agentAt(w.inside)
  const readers = [
    ['完全无参', createFrameworkMaterialsReader(undefined, { fs: spy.fs })],
    ['空对象', createFrameworkMaterialsReader({}, { fs: spy.fs })],
    ['缺 materialRoot', createFrameworkMaterialsReader({ scopeRoot: w.scopeRoot, sourceFiles: { expectations: w.expRel, rules: w.rulesRel } }, { fs: spy.fs })],
    ['缺 sourceFiles', createFrameworkMaterialsReader({ scopeRoot: w.scopeRoot, materialRoot: w.materialRoot }, { fs: spy.fs })],
    ['相对 scopeRoot', createFrameworkMaterialsReader({ scopeRoot: '.', materialRoot: w.materialRoot, sourceFiles: { expectations: w.expRel, rules: w.rulesRel } }, { fs: spy.fs })],
    ['相对 materialRoot', createFrameworkMaterialsReader({ scopeRoot: w.scopeRoot, materialRoot: 'mats', sourceFiles: { expectations: w.expRel, rules: w.rulesRel } }, { fs: spy.fs })],
  ]
  for (const [label, reader] of readers) {
    const result = reader(inScope)
    assert.equal(result?.status, 'unavailable', `${label}：默认无配置 ⛔ 不是 ready`)
    assert.match(result.error, /绝对路径|未配置|缺少/, `${label}：错误要指明配置问题，实得 ${result.error}`)
    assert.equal(result.instruction, '无法读取本 scope 的框架材料原文。先让主 agent 核查配置的 materialRoot 与 sourceFiles 映射。'
      + '不得据缺失材料推定批准、扩大测试、启动待批动作或宣称完成；也不得改用公开编号索引代替原文。'
      + '可以继续不依赖缺失材料的已授权工作。')
  }
  assert.deepEqual(spy.reads, [], '配置不合格时不许尝试读材料')
})

test('负例｜章节缺失或重复、B10 不唯一：unavailable（不静默截断、不退回公开索引）', () => {
  const cases = [
    ['缺 0.6 段', { expectations: lines(EXP_LINES.filter((_, i) => i !== 2)) }, /章节不唯一或缺失/],
    ['重复 1.2.3', { rules: lines([...RULES_LINES, '#### 1.2.3 重复子节', '重复正文']) }, /章节不唯一或缺失/],
    // B10 格的错误文案由上游 framework-input.mjs 的 row() 决定，两版措辞不同：
    //   旧版「审批超时规则 B10 不唯一或缺失」；现行版「预期行不唯一或缺失：| **B10** |（命中 N 处）」。
    // 这里只要求「B10」与「不唯一或缺失」同时出现在错误原文里（⛔ 未减少断言，只是不锁死词序）。
    ['缺 B10 行', { expectations: lines(EXP_LINES.filter(line => !line.startsWith('| **B10** |'))) }, /B10[^\n]*不唯一或缺失|不唯一或缺失[^\n]*B10/],
    ['重复 B10 行', { expectations: lines([...EXP_LINES, '| **B10** | 重复超时行 |']) }, /B10[^\n]*不唯一或缺失|不唯一或缺失[^\n]*B10/],
  ]
  for (const [label, patch, pattern] of cases) {
    const spy = spyFs()
    const w = build({ ...patch, deps: { fs: spy.fs } })
    const result = w.reader(agentAt(w.inside))
    assert.equal(result.status, 'unavailable', `${label}：应 unavailable`)
    assert.match(result.error, pattern, `${label}：错误原文应可定位，实得 ${result.error}`)
    assert.ok(spy.reads.length > 0, `${label}：这轮确实读过材料，失败不是空转`)
  }
})

test('负例｜只有公开 109 编号索引形态：内容不足 ⇒ unavailable，且不回退读别的文件', () => {
  const publicIndex = lines([
    '# 框架行为预期：可复用验收基准（合成 public-index 形态，⛔ 不是真实材料）',
    '## 完整编号表',
    '| 编号 | 应发生的行为 |',
    '| --- | --- |',
    '| A1 | 原生 goal 接续。 |',
    '| H2 | 观察者从后续自动 goal 轮介入。 |',
  ])
  const spy = spyFs()
  const w = build({ expectations: publicIndex, deps: { fs: spy.fs } })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable')
  assert.match(result.error, /章节不唯一或缺失/)
  const rootPrefix = realRealpath(w.materialRoot) + path.sep
  for (const file of spy.reads) {
    assert.ok(String(file).startsWith(rootPrefix), `⛔ 不许读 materialRoot 之外的文件（实得 ${file}）`)
  }
  assert.ok(!spy.reads.some(file => String(file).includes('framework_expectations.md')), '⛔ 不许退回公开索引文件')
})

test('负例｜单文件超过 1 MiB：unavailable，且在读之前就拒绝', () => {
  const spy = spyFs()
  const big = `${EXP_LINES[0]}\n${'x'.repeat(1024 * 1024 + 16)}`
  const w = build({ expectations: big, deps: { fs: spy.fs } })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable')
  assert.match(result.error, /超过 1 MiB/)
  assert.deepEqual(spy.reads, [], '超限文件不应该被读进内存')
})

test('负例｜选材超过 30000 字符：unavailable（不静默截断）', () => {
  const oversized = lines([
    EXP_LINES[0],
    '## 0.6 合成节奏',
    '字'.repeat(30500),
    '## 0.7 合成后段',
    '| **B10** | 合成审批超时 |',
  ])
  const spy = spyFs()
  const w = build({ expectations: oversized, deps: { fs: spy.fs } })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable')
  assert.match(result.error, /30000/)
  assert.equal(spy.reads.length, 2, '两个文件各读一次后才判超限')
})

test('负例｜映射越界（../ 与绝对路径）：配置阶段就拒绝，零读取', () => {
  seq += 1
  const materialRoot = path.join(WORK, `mats-${seq}`)
  const scopeRoot = path.join(WORK, `scope-${seq}`)
  mkdirSync(path.join(materialRoot, 'policy'), { recursive: true })
  mkdirSync(scopeRoot, { recursive: true })
  writeFileSync(path.join(WORK, 'outside.md'), EXP_LINES[0], 'utf8')
  writeFileSync(path.join(materialRoot, 'policy', 'EXPECTATIONS.md'), EXP, 'utf8')
  writeFileSync(path.join(materialRoot, 'policy', 'RULES.md'), RULES, 'utf8')

  const spy = spyFs()
  const readers = [
    ['../ 越界', { expectations: '../outside.md', rules: 'policy/RULES.md' }, /不得含 \.\./],
    ['子目录内 ../ 越界', { expectations: 'policy/../../outside.md', rules: 'policy/RULES.md' }, /不得含 \.\./],
    ['绝对路径', { expectations: path.join(WORK, 'outside.md'), rules: 'policy/RULES.md' }, /相对路径/],
  ]
  for (const [label, sourceFiles, pattern] of readers) {
    const reader = createFrameworkMaterialsReader({ scopeRoot, materialRoot, sourceFiles }, { fs: spy.fs })
    const result = reader(agentAt(scopeRoot))
    assert.equal(result.status, 'unavailable', `${label}：应 unavailable`)
    assert.match(result.error, pattern, `${label}：实得 ${result.error}`)
  }
  assert.deepEqual(spy.reads, [], '越界映射不该触发任何读取')
})

test('负例｜symlink/junction 越界：realpath 判定后拒绝（系统不支持创建则如实 skip）', (t) => {
  const spy = spyFs()
  const w = build({ deps: { fs: spy.fs } })
  const escapeDir = path.join(WORK, `escape-${seq}`)
  mkdirSync(escapeDir, { recursive: true })
  writeFileSync(path.join(escapeDir, 'EXPECTATIONS.md'), EXP, 'utf8')
  const link = path.join(w.materialRoot, 'link')
  let linkError = ''
  try {
    symlinkSync(escapeDir, link, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    linkError = error.message
  }
  if (linkError) {
    t.skip(`本机不允许创建 symlink/junction（如实 skip，不是通过）：${linkError}`)
    return
  }
  const reader = createFrameworkMaterialsReader(
    { scopeRoot: w.scopeRoot, materialRoot: w.materialRoot, sourceFiles: { expectations: 'link/EXPECTATIONS.md', rules: w.rulesRel } },
    { fs: spy.fs },
  )
  const result = reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable', 'junction 指向 materialRoot 外 ⇒ 必须 unavailable')
  assert.match(result.error, /越界/)
  assert.deepEqual(spy.reads, [], '越界目标不该被读')
})

test('负例｜正文含非法 UTF-8 字节（段头仍合法）⇒ unavailable，⛔ 不把替换字符当原文', () => {
  // 段头本身是合法 ASCII：旧实现用 readFileSync(...,'utf8') 会把 0xC3 0x28 换成 U+FFFD 后照样 ready，
  // 于是 selectMaterials 算的 sha 是「替换后的字符串」而不是文件字节的 sha —— 这就是本条要拦的假证据。
  const invalidBytes = Buffer.concat([
    Buffer.from(lines([EXP_LINES[0], EXP_LINES[1], '## 0.6 合成节奏']), 'utf8'),
    Buffer.from([0x0a, 0xc3, 0x28, 0x0a]), // 0xC3 后面必须跟 0x80–0xBF，0x28 非法
    Buffer.from(lines(EXP_LINES.slice(5)), 'utf8'),
  ])
  const w = build({ expectations: invalidBytes })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable', `⛔ 非法 UTF-8 不能 ready（实得 ${result.status}）`)
  assert.match(result.error, /UTF-8/i, `错误原文应指明编码问题，实得 ${result.error}`)
  // 顺带证伪旧行为：解码后再算 sha 会与真实字节 sha 不同（这里只是把事实写清，不作为通过条件）。
  assert.notEqual(sha(Buffer.from(invalidBytes).toString('utf8')), shaBytes(invalidBytes))
})

test('正例｜UTF-8 BOM 与普通 UTF-8：sha 都等于文件原始字节的 sha（⛔ 不静默去 BOM）', () => {
  const bom = Buffer.from([0xef, 0xbb, 0xbf])
  const withBom = Buffer.concat([bom, Buffer.from(EXP, 'utf8')])
  const bomWorld = build({ expectations: withBom })
  const bomResult = bomWorld.reader(agentAt(bomWorld.inside))
  assert.equal(bomResult.status, 'ready', JSON.stringify(bomResult))
  assert.equal(bomResult.materials[0].sha256, shaBytes(withBom), 'BOM 字节保留时，sha 才等于文件字节 sha')
  assert.notEqual(bomResult.materials[0].sha256, shaBytes(Buffer.from(EXP, 'utf8')), '⛔ BOM 若被静默剥掉就会和去掉后的字节 sha 撞上')

  const plain = build()
  const plainResult = plain.reader(agentAt(plain.inside))
  assert.equal(plainResult.status, 'ready')
  assert.equal(plainResult.materials[0].sha256, shaBytes(Buffer.from(EXP, 'utf8')), '普通 UTF-8：解码往返不改变 sha')
  assert.equal(plainResult.materials[0].text, plainResult.materials[0].text.trim(), '正常 UTF-8 交上游的文本不变（选材语义不动）')
})

test('负例｜stat 报小、读取到的原始字节仍超 1 MiB：按 bytes 再核一次 ⇒ unavailable', () => {
  // 只对 expectations 文件假报 size（模拟 stat 与 read 之间的变化），其余 stat 用真实现。
  const lyingStat = (file, ...rest) => {
    if (String(file).endsWith('EXPECTATIONS.md')) return { size: 10, isFile: () => true, isDirectory: () => false }
    return realStat(file, ...rest)
  }
  const bigText = lines([EXP_LINES[0], '## 0.6 合成节奏', '字'.repeat(350000), '## 0.7 合成后段', '| **B10** | 合成审批超时 |'])
  assert.ok(Buffer.byteLength(bigText, 'utf8') > 1024 * 1024, '夹具本身必须超过 1 MiB 字节')
  const w = build({ expectations: bigText, deps: { fs: { readFileSync, realpathSync: realRealpath, statSync: lyingStat } } })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable', '⛔ 只看 stat 会放过这种情况')
  assert.match(result.error, /超过 1 MiB/, `必须由原始 bytes 长度那次检查拒绝，实得 ${result.error}`)
})

test('正例｜同轮每文件只读一次；跨轮重读并更新 sha 与行号（不缓存旧盘面）', () => {
  const spy = spyFs()
  const w = build({ deps: { fs: spy.fs } })
  const first = w.reader(agentAt(w.inside))
  assert.equal(first.status, 'ready')
  assert.equal(spy.reads.length, 2, '同一轮两个文件各读一次（0.6 与 B10 共用一次读）')

  // 盘面变化：0.6 段多一行 ⇒ 段末行号后移，sha 变化；B10 行号也随之后移。
  const updated = lines([
    EXP_LINES[0], EXP_LINES[1], EXP_LINES[2], EXP_LINES[3], '- 合成要点 A2', EXP_LINES[4],
    ...EXP_LINES.slice(5),
  ])
  writeFileSync(w.expAbs, updated, 'utf8')

  const second = w.reader(agentAt(w.inside))
  assert.equal(second.status, 'ready')
  assert.equal(spy.reads.length, 4, '跨轮必须重新读（不同调用不共享缓存）')
  assert.notEqual(second.materials[0].sha256, first.materials[0].sha256, 'sha 要跟着盘面变')
  assert.equal(second.materials[0].sha256, sha(updated))
  assert.deepEqual([second.materials[0].lineStart, second.materials[0].lineEnd], [3, 6])
  assert.deepEqual([second.materials[4].lineStart, second.materials[4].lineEnd], [11, 11])
  assert.match(second.materials[0].text, /合成要点 A2/)
  // 规则文件没变，但仍是本轮重新读的同一份内容。
  assert.equal(second.materials[1].sha256, sha(RULES))
})

test('正例｜同一组目录两套映射互不串：各 reader 只报自己的真实路径', () => {
  seq += 1
  const materialRoot = path.join(WORK, `mats-${seq}`)
  const scopeRoot = path.join(WORK, `scope-${seq}`)
  mkdirSync(path.join(materialRoot, 'a'), { recursive: true })
  mkdirSync(path.join(materialRoot, 'b'), { recursive: true })
  mkdirSync(scopeRoot, { recursive: true })
  writeFileSync(path.join(materialRoot, 'a', 'EXPECTATIONS.md'), EXP, 'utf8')
  writeFileSync(path.join(materialRoot, 'a', 'RULES.md'), RULES, 'utf8')
  writeFileSync(path.join(materialRoot, 'b', 'EXPECTATIONS.md'), EXP, 'utf8')
  writeFileSync(path.join(materialRoot, 'b', 'RULES.md'), RULES, 'utf8')
  const agent = agentAt(scopeRoot)
  const relA = { expectations: path.join('a', 'EXPECTATIONS.md'), rules: path.join('a', 'RULES.md') }
  const relB = { expectations: path.join('b', 'EXPECTATIONS.md'), rules: path.join('b', 'RULES.md') }
  const readerA = createFrameworkMaterialsReader({ scopeRoot, materialRoot, sourceFiles: relA })
  const readerB = createFrameworkMaterialsReader({ scopeRoot, materialRoot, sourceFiles: relB })
  assert.equal(readerA(agent).materials[0].file, relA.expectations)
  assert.equal(readerB(agent).materials[0].file, relB.expectations)
  assert.equal(readerA(agent).materials[4].file, relA.expectations)
})

test('正例｜两个逻辑来源映射同一真实文件：只读一次，sourceLogicalFile 仍区分来源', () => {
  // 合并文件同时含四段章节 + B10；expectations 与 rules 都指向它 —— 逻辑来源两个、真实文件一个。
  const combined = lines([
    `# 合成合并文件${MARK}`, // 1
    '## 0.6 合成节奏', // 2
    '- 合成要点 A', // 3
    '## 0.7 合成后段', // 4
    '#### 1.2.3 合成子节', // 5
    '规则正文 123', // 6
    '#### 1.2.4 合成子节', // 7
    '规则正文 124', // 8
    '## 1.14 合成节', // 9
    '### 1.14.1 合成子节', // 10
    '规则正文 1141', // 11
    '## 1.15 合成尾声', // 12（用来封住 1.14.1 段；B10 行不能直接跟在段末，否则会被算进上一段）
    '| **B10** | 合成审批超时 |', // 13
  ])
  const spy = spyFs()
  seq += 1
  const materialRoot = path.join(WORK, `mats-${seq}`)
  const scopeRoot = path.join(WORK, `scope-${seq}`)
  const rel = path.join('combined', 'FRAMEWORK.md')
  mkdirSync(path.join(materialRoot, 'combined'), { recursive: true })
  mkdirSync(scopeRoot, { recursive: true })
  writeFileSync(path.join(materialRoot, rel), combined, 'utf8')

  const reader = createFrameworkMaterialsReader(
    { scopeRoot, materialRoot, sourceFiles: { expectations: rel, rules: rel } },
    { fs: spy.fs },
  )
  const result = reader(agentAt(scopeRoot))
  assert.equal(result.status, 'ready', JSON.stringify(result))
  assert.equal(spy.reads.length, 1, `同一真实文件只该读一次（实得 ${spy.reads.length} 次）`)
  assert.equal(result.materials.length, 5)
  assert.ok(result.materials.every(m => m.file === rel), '同一文件的各段都报同一个真实相对路径')
  assert.deepEqual(result.materials.map(m => m.sourceLogicalFile), [
    LOGICAL_SOURCES.expectations, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.rules, LOGICAL_SOURCES.expectations,
  ], '逻辑来源仍要逐段区分，不能因为共用文件就合并成一个来源')
  assert.deepEqual(result.materials.map(m => [m.lineStart, m.lineEnd]), [[2, 3], [5, 6], [7, 8], [10, 11], [13, 13]])
  assert.equal(result.materials[3].text, '### 1.14.1 合成子节\n规则正文 1141', '1.14.1 段到下一个标题为止，不吞 B10 行')
})

test('负例｜scopeRoot 指向文件 / 不存在：unavailable，不把一切当成 scope 外', (t) => {
  const w = build()
  const fileAsScope = path.join(WORK, `not-a-dir-${seq}.txt`)
  writeFileSync(fileAsScope, 'synthetic', 'utf8')

  const asFile = createFrameworkMaterialsReader(
    { scopeRoot: fileAsScope, materialRoot: w.materialRoot, sourceFiles: { expectations: w.expRel, rules: w.rulesRel } },
  )(agentAt(w.inside))
  assert.equal(asFile.status, 'unavailable', 'scopeRoot 是文件 ⇒ 应 unavailable')
  assert.match(asFile.error, /不是目录/)

  const gone = createFrameworkMaterialsReader(
    { scopeRoot: path.join(WORK, 'no-such-scope-dir'), materialRoot: w.materialRoot, sourceFiles: { expectations: w.expRel, rules: w.rulesRel } },
  )(agentAt(w.inside))
  assert.equal(gone.status, 'unavailable', 'scopeRoot 不存在 ⇒ 应 unavailable（⛔ 不是静默 undefined）')
  assert.match(gone.error, /不存在或不可读/)
})

test('负例｜映射后元数据把选材推出 30000：unavailable（上游数组本身仍在限内）', () => {
  // 上游 selectMaterials 只按它自己那份数组（file=逻辑长路径）检查 30000；本适配器又加 sourceLogicalFile、
  // 并把 file 换成真实相对路径 ⇒ 最终 mapped 数组会变长。这里按「上游序列化 + 实测映射增量」精确算填充量，
  // 不拍脑袋定阈值：目标是「上游刚好贴在上限之下、映射后刚好越界」。
  const fill = n => lines([
    EXP_LINES[0],
    '## 0.6 合成节奏',
    '字'.repeat(n),
    '## 0.7 合成后段',
    '| 编号 | 应发生的行为 |',
    '| --- | --- |',
    '| **B10** | 合成审批超时 |',
  ])
  const readAll = (exp, rules) => logical => (logical === LOGICAL_SOURCES.expectations ? exp : rules)
  const upstreamLen = n => JSON.stringify(upstreamSelectMaterials(readAll(fill(n), RULES))).length
  // n≥1 之后每多一个字，段内文本 +1 字符、JSON +1（CJK 不转义）；n=0→1 有一次性偏移（空行在 trim 时被吃掉），
  // 所以斜率用 1→2 两点测，填充量也按 n=1 的基准算。
  const slope = upstreamLen(2) - upstreamLen(1)
  assert.equal(slope, 1, `上游 JSON 长度应随填充量线性 +1 字/字符（实测 ${slope}）`)

  // 映射增量用远低于上限的同一形态实测（结构一致 ⇒ 增量恒定）。
  const small = build({ expectations: fill(0) })
  const smallResult = small.reader(agentAt(small.inside))
  assert.equal(smallResult.status, 'ready', JSON.stringify(smallResult))
  const mappedOverhead = JSON.stringify(smallResult.materials).length - upstreamLen(0)
  assert.ok(mappedOverhead > 2, `映射后应显著更长（实测增量 ${mappedOverhead}）`)

  const target = 30000 - Math.floor(mappedOverhead / 2) // 上游 ≤30000，映射后 >30000
  const padding = 1 + (target - upstreamLen(1))
  assert.ok(padding > 1000, `填充量 ${padding} 太小，这一格测不出边界`)
  const big = build({ expectations: fill(padding) })
  assert.equal(upstreamLen(padding), target, '上游长度应精确落在目标值')
  assert.ok(target <= 30000, `上游数组必须仍在限内（实得 ${target}）`)
  assert.ok(target + mappedOverhead > 30000, `映射后必须越界（${target}+${mappedOverhead}）`)

  const result = big.reader(agentAt(big.inside))
  assert.equal(result.status, 'unavailable', '映射后越界必须 unavailable，⛔ 不静默返回超限结果')
  assert.match(result.error, /含映射元数据/, `必须由最终 mapped 数组那次检查报错，实得 ${result.error}`)
  assert.doesNotMatch(result.error, /^选入预期超过 30000 字符，须复核范围，不能静默截断$/, '⛔ 不能是上游那次检查')
})

test('诊断｜unavailable 的 instruction 只给核查方向：不授权、不把缺失当同意', () => {
  const w = build({ expectations: lines(EXP_LINES.filter((_, i) => i !== 2)) })
  const result = w.reader(agentAt(w.inside))
  assert.equal(result.status, 'unavailable')
  assert.match(result.instruction, /不得据缺失材料推定批准/)
  assert.match(result.instruction, /不得改用公开编号索引代替原文/)
  // 「可以继续不依赖缺失材料的已授权工作」是既有授权范围内的继续，⛔ 不是把缺失材料当批准；这里只禁「新增批准」口径。
  assert.doesNotMatch(result.instruction, /视为已批准|已获批准|按默认批准|批准通过|可以启动待批/)
  assert.equal(result.guidance, upstreamGuidance, 'unavailable 也返回同一段 guidance（说明这是参考原文而非授权）')
})
