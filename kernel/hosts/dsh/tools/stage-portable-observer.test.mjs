// GENERATED-BY: DSH subagent（round4 离线 staging 回归，2026-12-06）
// LAST-EDIT: 首版。
// PURPOSE: `stage-portable-observer.mjs` 的离线回归 —— 用**仓库快照原件**装出一个只改 2 处的 staged 观察者，
//          再用真实 `generate` / `apply` 接线验证：材料 ready/5 项/真实 file 与 sha/guidance 逐字、跨轮刷新、
//          缺材料 unavailable 进 prompt、`notifyQuestion` 走**显式合成 binding 模块**（topic-unbound / binding-read-failed）。
// ORIGIN: 快照 `continuable-observer.mjs` 的 L33 import 行与 L1680 默认库路径；`framework-materials.mjs`（材料读取器）；
//         原观察者测试里的假池/假 agent/goal 形状（`fixture`、`handoffFixture`）。
// 边界: 纯离线。材料/scope/binding 全在 os.tmpdir() 合成；合成 binding **只**返回 []，⛔ 不是真实 dsh-status-review 实现、
//       ⛔ 不读任何真实专题库、⛔ 不证明旧 `install/dsh-status-review/binding.mjs` 默认位置兼容或数据库迁移。
//       ⛔ 不读 profile / 不联网 / 不安装 / 不调真实模型或发送器；spawn 用 trap（真发一次都不允许）。
// 运行: node kernel/hosts/dsh/tools/stage-portable-observer.test.mjs
//       本文件也在 `python -X utf8 -B research.py selftest --plugins` 的显式离线测试清单中。
// CUMULATIVE-DELTA: 首版 8 条（stage 结构/2 处精确替换与反向还原、真实 generate 材料接线、跨轮刷新、缺材料 unavailable、
//   notifyQuestion 显式模块 topic-unbound、binding 被删/无导出 ⇒ binding-read-failed、负例拒绝覆写与越界）。

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync,
  unlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { pathToFileURL } from 'node:url'

import {
  stagePortableObserver, OUTPUT_FILES, SNAPSHOT_OBSERVER, SNAPSHOT_CONTINUABLE, MATERIALS_MODULE,
  IMPORT_BEFORE, IMPORT_AFTER, FILE_BEFORE, FILE_AFTER,
} from './stage-portable-observer.mjs'
import { guidance as upstreamGuidance } from '../../../adapters/dsh-source/dsh-goal-observer/framework-input.mjs'

const WORK = mkdtempSync(path.join(tmpdir(), 'stage-portable-observer-test-'))
const MARK = '（合成夹具，⛔ 非真实研究材料）'
let seq = 0

after(() => rmSync(WORK, { recursive: true, force: true }))

const shaBytes = buffer => createHash('sha256').update(buffer).digest('hex')
const lines = list => list.join('\n')

const EXP_LINES = [
  `# 合成预期表${MARK}`, // 1
  '合成说明：由测试生成。', // 2
  '## 0.6 合成节奏', // 3
  '- 合成要点 A', // 4
  '- 合成要点 B', // 5
  '## 0.7 合成后段', // 6
  '无关正文', // 7
  '| 编号 | 应发生的行为 |', // 8
  '| --- | --- |', // 9
  '| **B10** | 合成审批超时（测试用） |', // 10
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

function makeTrees({ expText = lines(EXP_LINES), rulesText = lines(RULES_LINES) } = {}) {
  seq += 1
  const materialRoot = path.join(WORK, `mats-${seq}`)
  const scopeRoot = path.join(WORK, `scope-${seq}`)
  const expRel = path.join('policy', 'EXPECTATIONS.md')
  const rulesRel = path.join('policy', 'RULES.md')
  mkdirSync(path.join(materialRoot, 'policy'), { recursive: true })
  writeFileSync(path.join(materialRoot, expRel), expText, 'utf8')
  writeFileSync(path.join(materialRoot, rulesRel), rulesText, 'utf8')
  mkdirSync(path.join(scopeRoot, 'project'), { recursive: true })
  return {
    materialRoot, scopeRoot, expRel, rulesRel,
    expAbs: path.join(materialRoot, expRel), rulesAbs: path.join(materialRoot, rulesRel),
    inside: path.join(scopeRoot, 'project'),
  }
}

/** 合成 binding 模块：顶层记导入/调用计数，boundTopics 只返回 []；⛔ 不碰真实专题库。 */
function synthBinding({ exportBound = true } = {}) {
  seq += 1
  const dir = path.join(WORK, `binding-${seq}`)
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'binding.mjs')
  writeFileSync(file, [
    '// 合成 binding（⛔ 不是真实 dsh-status-review 实现；不读任何真实数据库）',
    'globalThis.__stageBindingImports = (globalThis.__stageBindingImports ?? 0) + 1',
    'globalThis.__stageBindingCalls = globalThis.__stageBindingCalls ?? []',
    exportBound
      ? 'export function boundTopics(root, sessionId) { globalThis.__stageBindingCalls.push([root, sessionId]); return [] }'
      : 'export function notBoundTopics() { return [] }',
    '',
  ].join('\n'), 'utf8')
  return { file, dir }
}

function stageFor({ trees, binding, outputDir }) {
  return stagePortableObserver({
    outputDir: outputDir ?? path.join(WORK, `stage-${seq += 1}`),
    scopeRoot: trees.scopeRoot,
    materialRoot: trees.materialRoot,
    sourceFiles: { expectations: trees.expRel, rules: trees.rulesRel },
    bindingModule: binding.file,
  })
}

async function importStaged(outDir) {
  return await import(pathToFileURL(path.join(outDir, OUTPUT_FILES.observer)).href)
}

// ── 原观察者测试里的假池/假 agent/goal 形状（只保留这条接线需要的部分）──
const GOAL = { id: 'g1', revision: 1, objective: '[观察者] 专题：staging-topic。目标：测试' }
const CONFIG = {
  enabled: true, timeoutMs: 1000, maxTokens: 1000, contextChars: 24000, askTimeoutMs: 60,
  identityPath: '', diagnosticsPath: '',
}
const ctx = { logger: { warn() {}, info() {} } }
const MARK_PROMPT = '本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n'

function fakeAgent(inside) {
  return {
    id: 'p', appended: [], followups: [],
    session: {
      id: 'p', header: { id: 'p', cwd: inside },
      requestHeader: () => ({ config: { provider: 'fake', model: 'model' } }),
      append: (type, data) => { /* 记录可见消息，不落盘 */ },
      snapshotEvents: () => [],
    },
    followup(message) { this.followups.push(message) },
  }
}

function fakePool(responses) {
  const runs = []
  const entries = new Map(), durable = new Map()
  const pool = {
    entries, durable, pendingStops: new Map(), runs,
    retain: async () => {}, reset: async () => {},
    isInternalMessage: message => message?.source?.kind === 'subagent-settled',
    park: async () => ({ parked: false, reason: 'missing' }),
    restore: () => ({ restored: true }),
    dispose: async () => ({ confirmed: [], unconfirmed: [], settled: [] }),
    run: async args => {
      runs.push(args)
      const next = responses.shift() ?? '{"action":"continue","instruction":"核对材料"}'
      entries.set(args.key, { id: 'child-observer', key: args.key, turns: runs.length, historyChars: 0, route: '', retired: false, busy: false })
      return { sessionId: 'child-observer', turn: runs.length, fresh: runs.length === 1, output: next }
    },
  }
  return { runs, pool }
}

function parseInput(run) {
  const index = run.prompt.indexOf(MARK_PROMPT)
  assert.ok(index >= 0, 'pool.run 的 prompt 缺少固定分隔符（接线没走到 observerInput？）')
  return JSON.parse(run.prompt.slice(index + MARK_PROMPT.length))
}

async function generateOnce(mod, pool, agent, round = 1) {
  return await mod.generate(ctx, agent, GOAL, { round }, [], CONFIG, new AbortController().signal, pool)
}

/** handoff 夹具：runtime 只提供 goalObserver；⛔ 不注入 boundTopics、⛔ 不返回真修复服务/通知通道。 */
function handoffFixture(mod, { agent, spawnTrap }) {
  const provided = new Map(), effects = [], goalCalls = [], repairSubmits = []
  const pool = fakePool([]).pool
  const runtime = {
    logger: { warn() {}, info() {} },
    on() { return () => {} },
    provide(name, value) { provided.set(name, value) },
    effect(fn) { effects.push(fn); return () => {} },
    get(name) {
      // 修复服务只给「计调用」的 trap（⛔ 不是真服务）；通知通道一律不给。
      if (name === 'frameworkRepair') return { submit: input => { repairSubmits.push(input); return Promise.resolve({ requestId: 'trap-repair', status: 'experimental' }) } }
      if (name === 'notifier' || name === 'feishu') return undefined
      return provided.get(name)
    },
    agents: { get: id => (id === agent.id ? agent : undefined) },
    goals: {
      get: () => undefined,
      disarm: () => goalCalls.push('disarm'), pause: () => goalCalls.push('pause'),
      resume: () => goalCalls.push('resume'), block: () => goalCalls.push('block'),
    },
  }
  const applied = mod.apply(runtime, { enabled: true, timeoutMs: 200, maxTokens: 1000, identityPath: '', diagnosticsPath: '' }, { createContinuationPool: async () => pool })
  return {
    applied, provided, effects, goalCalls, repairSubmits, pool, runtime, agent, spawnTrap,
    /** 每个 case 都执行卸载清理，并核对仍无真实 goal 改动。 */
    dispose: async () => {
      for (const factory of [...effects].reverse()) {
        const cleanup = factory()
        if (typeof cleanup === 'function') await cleanup()
      }
    },
  }
}

const hookQuestion = (id = 'pick') => ({ id, question: `请选择 ${id} 的执行方式`, header: `标题 ${id}`, options: [{ label: `${id}-a` }, { label: `${id}-b` }] })
const hookRequest = questions => ({ questions, signal: new AbortController().signal })

function handoffAgent(cwd) {
  const agent = fakeAgent(cwd)
  agent.session.header.parentSession = undefined
  return agent
}

// ═════════════════════════ 1. stage 结构 + 精确替换 ═════════════════════════
test('正例｜stage 产出 4 文件；两处精确替换各 1 次，反向还原与源逐字一致', () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-structure-${seq += 1}`)
  const manifest = stageFor({ trees, binding, outputDir: out })

  assert.deepEqual(readdirSync(out).sort(), Object.values(OUTPUT_FILES).sort(), '输出目录只应有约定的 4 个文件')
  const patched = readFileSync(path.join(out, OUTPUT_FILES.observer), 'utf8')
  const source = readFileSync(SNAPSHOT_OBSERVER, 'utf8')
  assert.equal(patched.split(IMPORT_AFTER).length - 1, 1, 'import 行必须只剩 1 处改写')
  assert.equal(patched.split(FILE_AFTER).length - 1, 1, 'binding 行必须只剩 1 处改写')
  assert.ok(!patched.includes(FILE_BEFORE), '⛔ 不许残留旧 install 默认库路径')
  assert.ok(!patched.includes("path.join(projectRoot, 'install'"), '⛔ 任何 install 默认路径都不许残留')
  // 反向还原 = 只有这两处被动过（多改一个字都会红）。
  assert.equal(patched.replace(IMPORT_AFTER, IMPORT_BEFORE).replace(FILE_AFTER, FILE_BEFORE), source,
    '除两处替换外必须与快照原件逐字相同')

  assert.equal(manifest.patches.length, 2)
  for (const patch of manifest.patches) {
    assert.equal(patch.matches, 1, `${patch.id} 命中次数`)
    assert.ok(source.includes(patch.before))
    assert.ok(patched.includes(patch.after))
  }
  assert.deepEqual(manifest.patches.map(p => p.id).sort(), ['binding-file', 'import-bindingModule'])

  // 池是逐字节复制；bridge 是显式来源。
  assert.equal(shaBytes(readFileSync(path.join(out, OUTPUT_FILES.continuable))), shaBytes(readFileSync(SNAPSHOT_CONTINUABLE)))
  const bridge = readFileSync(path.join(out, OUTPUT_FILES.bridge), 'utf8')
  assert.ok(bridge.includes(`export const projectRoot = ${JSON.stringify(trees.scopeRoot)}`))
  assert.ok(bridge.includes(`export const bindingModule = ${JSON.stringify(binding.file)}`))
  assert.ok(bridge.includes(pathToFileURL(MATERIALS_MODULE).href), 'bridge 必须绝对 fileURL import 仓库材料读取器')
  assert.ok(bridge.includes('⛔ 不是可分发安装包'))
  // manifest 口径
  assert.equal(manifest.notDistributable, true)
  assert.equal(manifest.deployed, false)
  assert.equal(manifest.installed, false)
  assert.equal(manifest.kind, 'local-offline-staging')
  assert.deepEqual(Object.keys(manifest.config).sort(), [
    'bindingModule', 'bindingModuleBytes', 'bindingModuleFileUrl', 'bindingModuleSha256', 'materialRoot', 'materialRootCanonical',
    'outputDir', 'outputDirCanonical', 'scopeRoot', 'scopeRootCanonical', 'sourceFiles',
  ].sort())
  assert.ok(!/profile|credential|api[_-]?key|token/i.test(JSON.stringify(manifest.config)), '⛔ manifest 配置不许出现 profile/凭据')
  assert.ok(manifest.verificationLimits.some(text => text.includes('不证明旧 install/dsh-status-review')))
  assert.ok(manifest.verificationLimits.some(text => text.includes('manifest.json 自身的 sha')), '要写明自 hash 不自洽由外部记录')
  // binding 记录 canonical 路径 + fileURL + 文件 sha（stage 不执行模块）
  const canonicalBinding = statSync(binding.file) && path.join(realpathSync(path.dirname(binding.file)), path.basename(binding.file))
  assert.equal(manifest.config.bindingModule, canonicalBinding)
  assert.equal(manifest.config.bindingModuleFileUrl, pathToFileURL(canonicalBinding).href)
  assert.equal(manifest.config.bindingModuleSha256, shaBytes(readFileSync(binding.file)))
  assert.equal(manifest.config.bindingModuleBytes, readFileSync(binding.file).length)
  // outputs 只记其它 3 件（⛔ 不自记 manifest），且逐项对真实 Buffer
  assert.deepEqual(manifest.outputs.map(o => o.name).sort(), [OUTPUT_FILES.bridge, OUTPUT_FILES.continuable, OUTPUT_FILES.observer].sort())
  for (const entry of manifest.outputs) {
    const bytes = readFileSync(path.join(out, entry.name))
    assert.equal(shaBytes(bytes), entry.sha256, `${entry.name} 的 sha 必须是真实 Buffer 的 sha`)
    assert.equal(bytes.length, entry.bytes, `${entry.name} 的字节数必须真实`)
  }
  assert.ok(!manifest.outputs.some(o => o.name === OUTPUT_FILES.manifest), '⛔ manifest 不许记自身 sha（自 hash 不自洽）')
  assert.equal(JSON.parse(readFileSync(path.join(out, OUTPUT_FILES.manifest), 'utf8')).tool, 'stage-portable-observer')
})

// ═════════════════════════ 2. 真实 generate 接线 ═════════════════════════
test('正例｜真实 generate：frameworkExpectations=ready 5 项，file 映射/hash 真实，guidance 逐字', async () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-generate-${seq += 1}`)
  stageFor({ trees, binding, outputDir: out })
  const mod = await importStaged(out)

  const { runs, pool } = fakePool(['{"action":"continue","instruction":"核对材料"}'])
  const agent = fakeAgent(trees.inside)
  await generateOnce(mod, pool, agent)

  const input = parseInput(runs[0])
  const framework = input.frameworkExpectations
  assert.equal(framework.status, 'ready', JSON.stringify(framework))
  assert.equal(framework.materials.length, 5)
  // 真实映射路径 + 文件字节 sha（不是逻辑旧路径、不是替换后的字符串）
  assert.equal(framework.materials[0].file, trees.expRel)
  assert.equal(framework.materials[1].file, trees.rulesRel)
  assert.equal(framework.materials[0].sha256, shaBytes(readFileSync(trees.expAbs)))
  assert.equal(framework.materials[1].sha256, shaBytes(readFileSync(trees.rulesAbs)))
  assert.ok(framework.materials.every(m => m.sourceLogicalFile && m.file), '每项都要有真实路径与逻辑来源两个字段')
  assert.ok(!JSON.stringify(framework).includes('U+FFFD'))
  assert.equal(framework.guidance, upstreamGuidance, 'guidance 必须逐字沿用上游')
  assert.deepEqual(input.pendingAsks, [], '本例不带 ask')
  // scope 内才 ready；scope 外不注入（材料一次都不读）
  const outside = fakeAgent(path.join(WORK, `outside-${seq += 1}`))
  mkdirSync(outside.session.header.cwd, { recursive: true })
  const outsideRun = fakePool(['{"action":"continue","instruction":"x"}'])
  await generateOnce(mod, outsideRun.pool, outside)
  assert.equal(parseInput(outsideRun.runs[0]).frameworkExpectations, undefined, 'scope 外不该有 materials 字段')
})

// ═════════════════════════ 3. 跨轮刷新 + 4. 缺材料 unavailable ═════════════════════════
test('正例｜材料变更后第二轮重新读盘（sha/正文都刷新）；删掉后真实 prompt 里变 unavailable', async () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-refresh-${seq += 1}`)
  stageFor({ trees, binding, outputDir: out })
  const mod = await importStaged(out)

  const { runs, pool } = fakePool([
    '{"action":"continue","instruction":"第一轮"}',
    '{"action":"continue","instruction":"第二轮"}',
    '{"action":"continue","instruction":"第三轮"}',
  ])
  const agent = fakeAgent(trees.inside)
  await generateOnce(mod, pool, agent, 1)
  const first = parseInput(runs[0]).frameworkExpectations
  assert.equal(first.status, 'ready')

  // 改变 0.6 段内容 ⇒ sha 与正文都必须变
  const updated = lines([EXP_LINES[0], EXP_LINES[1], EXP_LINES[2], '- 合成要点 A', '- 合成要点 A2', ...EXP_LINES.slice(4)])
  writeFileSync(trees.expAbs, updated, 'utf8')
  await generateOnce(mod, pool, agent, 2)
  const second = parseInput(runs[1]).frameworkExpectations
  assert.equal(second.status, 'ready')
  assert.notEqual(second.materials[0].sha256, first.materials[0].sha256, '第二轮必须重新读盘，不能吃缓存')
  assert.equal(second.materials[0].sha256, shaBytes(readFileSync(trees.expAbs)))
  assert.match(second.materials[0].text, /合成要点 A2/)

  // 删掉材料 ⇒ 真实进 prompt 的是 unavailable（不改选材语义、不静默退回公开索引）
  unlinkSync(trees.expAbs)
  await generateOnce(mod, pool, agent, 3)
  const third = parseInput(runs[2]).frameworkExpectations
  assert.equal(third.status, 'unavailable')
  assert.ok(third.error && third.error.length > 0, 'unavailable 必须带原因')
  assert.ok(!third.materials, '⛔ 不可用时不许塞一份旧材料冒充 ready')
})

// ═════════════════════════ 5. notifyQuestion 走显式合成 binding ═════════════════════════
test('正例｜apply+notifyQuestion 走显式合成 binding（不注入 boundTopics）：topic-unbound，非 binding-read-failed', async () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-notify-${seq += 1}`)
  stageFor({ trees, binding, outputDir: out })
  const mod = await importStaged(out)
  const agent = handoffAgent(trees.inside)

  const spawns = []
  mod.__setObserverSpawn((bin, argv) => { spawns.push({ bin, argv }); return { on() {}, unref() {} } })
  mod.__resetObserverNotifyThrottle()
  const callsBefore = (globalThis.__stageBindingCalls ?? []).length
  const fixture = handoffFixture(mod, { agent, spawnTrap: spawns })
  await fixture.applied
  const service = fixture.provided.get('goalObserver')
  assert.equal(service.questionHandoffApi, '1')

  const receipt = await service.notifyQuestion(agent, hookRequest([hookQuestion('rel')]))
  assert.equal(receipt.ok, false)
  assert.equal(receipt.error.step, 'topic-unbound', `应 topic-unbound，实得 ${JSON.stringify(receipt.error)}`)
  assert.notEqual(receipt.error.step, 'binding-read-failed')
  assert.equal(receipt.error.silent, true)
  // 真的 import 了显式模块，并把 scopeRoot 当 root 传下去
  const calls = globalThis.__stageBindingCalls ?? []
  assert.equal(calls.length, callsBefore + 1, '必须真的调用合成 binding 模块')
  assert.deepEqual(calls.at(-1), [trees.scopeRoot, 'p'])
  assert.ok((globalThis.__stageBindingImports ?? 0) >= 1, '显式模块必须真的被 import')
  assert.deepEqual(spawns, [], '⛔ 静默路径不许 spawn（真发一次都不行）')
  assert.deepEqual(fixture.goalCalls, [], '⛔ 不许改真实 goal')
  assert.equal(fixture.pool.runs.length, 0, '⛔ 未绑定不许跑观察者')
  assert.deepEqual(fixture.repairSubmits, [], '⛔ 静默路径不许派修')
  assert.equal(fixture.runtime.get('notifier'), undefined, '⛔ 不提供真实通知通道')
  assert.equal(fixture.runtime.get('feishu'), undefined, '⛔ 不提供真实通道')
  await fixture.dispose()
  assert.deepEqual(fixture.goalCalls, [], '✅ 卸载清理执行后仍无真实 goal 改动')
})

// ═════════════════════════ 6/7. binding 缺失 / 无导出 ⇒ binding-read-failed ═════════════════════════
async function notifyWithBinding({ mutate }) {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-badbinding-${seq += 1}`)
  stageFor({ trees, binding, outputDir: out })
  if (mutate) mutate(binding)
  const mod = await importStaged(out)
  const agent = handoffAgent(trees.inside)
  const spawns = []
  mod.__setObserverSpawn(() => { spawns.push(1); return { on() {}, unref() {} } })
  mod.__resetObserverNotifyThrottle()
  const fixture = handoffFixture(mod, { agent })
  await fixture.applied
  const receipt = await fixture.provided.get('goalObserver').notifyQuestion(agent, hookRequest([hookQuestion('bad')]))
  await fixture.dispose()
  return { receipt, spawns, fixture }}

test('负例｜stage 后 binding 文件被删 ⇒ binding-read-failed（不是 topic-unbound）', async () => {
  const { receipt, spawns, fixture } = await notifyWithBinding({ mutate: binding => unlinkSync(binding.file) })
  assert.equal(receipt.error.step, 'binding-read-failed', JSON.stringify(receipt.error))
  assert.notEqual(receipt.error.step, 'topic-unbound')
  assert.match(receipt.error.reason, /binding|绑定读取失败/i)
  assert.deepEqual(spawns, [])
  assert.deepEqual(fixture.goalCalls, [])
  assert.equal(fixture.pool.runs.length, 0, '⛔ 读不到绑定不许跑观察者')
  assert.deepEqual(fixture.repairSubmits, [], '⛔ 静默早退不许派修')
})

test('负例｜binding 模块没有导出 boundTopics ⇒ binding-read-failed，原因写明没有导出', async () => {
  const trees = makeTrees()
  const binding = synthBinding({ exportBound: false })
  const out = path.join(WORK, `stage-noexport-${seq += 1}`)
  stageFor({ trees, binding, outputDir: out })
  const mod = await importStaged(out)
  const agent = handoffAgent(trees.inside)
  const spawns = []
  mod.__setObserverSpawn((bin, argv) => { spawns.push({ bin, argv }); return { on() {}, unref() {} } })
  mod.__resetObserverNotifyThrottle()
  const fixture = handoffFixture(mod, { agent })
  await fixture.applied
  const receipt = await fixture.provided.get('goalObserver').notifyQuestion(agent, hookRequest([hookQuestion('noexport')]))
  await fixture.dispose()
  assert.equal(receipt.error.step, 'binding-read-failed', JSON.stringify(receipt.error))
  assert.match(receipt.error.reason, /没有导出 boundTopics|binding\.mjs/i)
  assert.deepEqual(spawns, [])
  assert.equal(fixture.pool.runs.length, 0, '⛔ 无导出不许跑观察者')
  assert.deepEqual(fixture.repairSubmits, [], '⛔ 静默早退不许派修')
  assert.deepEqual(fixture.goalCalls, [], '⛔ 不许改真实 goal')
})

test('负例｜祖先 junction 把 outputDir 绕进 scope 树：canonical 判定必须拒绝，且 scope 树无写入', (t) => {
  const trees = makeTrees()
  const binding = synthBinding()
  const link = path.join(WORK, `escape-link-${seq += 1}`)
  let linkError = ''
  try {
    symlinkSync(trees.scopeRoot, link, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    linkError = error.message
  }
  if (linkError) {
    t.skip(`本机不允许创建 junction/symlink（如实 skip，不是通过）：${linkError}`)
    return
  }
  const escapedOut = path.join(link, 'nested-out')
  // 词法上 escapedOut 不在 scope 树内；canonical 上它在 scopeRoot 里 ⇒ 必须拒绝。
  let threw
  try {
    stageFor({ trees, binding, outputDir: escapedOut })
  } catch (error) {
    threw = error
  }
  assert.ok(threw, 'widened 词法路径必须被 canonical 判定挡住')
  assert.match(threw.message, /canonical|不得位于/)
  assert.ok(!existsSync(path.join(trees.scopeRoot, 'nested-out')), '⛔ 被拒后 scope 树里不许出现输出目录')
  assert.ok(!existsSync(escapedOut), '⛔ 被拒后不许创建输出目录')
})

// ═════════════════════════ 8. stage 负例 ═════════════════════════
test('负例｜outputDir 已存在：拒绝覆写且原字节不变', () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const out = path.join(WORK, `stage-exists-${seq += 1}`)
  mkdirSync(out, { recursive: true })
  const marker = path.join(out, 'marker.txt')
  writeFileSync(marker, '既有内容，⛔ 不许被覆盖\n', 'utf8')
  const before = shaBytes(readFileSync(marker))
  assert.throws(() => stageFor({ trees, binding, outputDir: out }), /已存在|拒绝覆写/)
  assert.equal(shaBytes(readFileSync(marker)), before, '被拒后既有文件字节必须不变')
  assert.deepEqual(readdirSync(out), ['marker.txt'], '⛔ 被拒时不许写入任何新文件')
})

test('负例｜相对路径 / outputDir 在 scope 或 material 树内 / 是二者祖先 / binding 不存在：全部拒绝', () => {
  const trees = makeTrees()
  const binding = synthBinding()
  const base = { outputDir: path.join(WORK, `stage-neg-${seq += 1}`), scopeRoot: trees.scopeRoot, materialRoot: trees.materialRoot, sourceFiles: { expectations: trees.expRel, rules: trees.rulesRel }, bindingModule: binding.file }

  assert.throws(() => stagePortableObserver({ ...base, scopeRoot: 'relative/scope' }), /绝对路径/)
  assert.throws(() => stagePortableObserver({ ...base, materialRoot: 'relative/mats' }), /绝对路径/)
  assert.throws(() => stagePortableObserver({ ...base, outputDir: 'relative/out' }), /绝对路径/)
  assert.throws(() => stagePortableObserver({ ...base, bindingModule: 'relative/binding.mjs' }), /绝对路径/)
  assert.throws(() => stagePortableObserver({ ...base, outputDir: path.join(trees.scopeRoot, 'nested-out') }), /不得位于 scopeRoot 或 materialRoot 之内/)
  assert.throws(() => stagePortableObserver({ ...base, outputDir: path.join(trees.materialRoot, 'nested-out') }), /不得位于 scopeRoot 或 materialRoot 之内/)
  assert.throws(() => stagePortableObserver({ ...base, outputDir: trees.scopeRoot }), /不得位于 scopeRoot 或 materialRoot 之内|已存在/)
  assert.throws(() => stagePortableObserver({ ...base, outputDir: path.dirname(trees.scopeRoot) }), /祖先|已存在/)
  assert.throws(() => stagePortableObserver({ ...base, bindingModule: path.join(WORK, 'no-such-binding.mjs') }), /bindingModule 文件不存在/)
  assert.throws(() => stagePortableObserver({ ...base, sourceFiles: { expectations: '../escape.md', rules: trees.rulesRel } }), /不得含 \.\./)
  assert.throws(() => stagePortableObserver({ ...base, sourceFiles: { expectations: path.join(trees.materialRoot, 'x.md'), rules: trees.rulesRel } }), /相对路径/)
  assert.ok(!existsSync(base.outputDir), '全部被拒后不该留下输出目录')
})
