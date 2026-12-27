// GENERATED-BY: session-<redacted> 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: 同会话首版。
// PURPOSE: 目标适配器注册表。一条自修链只能修「明确归属的本地 Host 插件」，归属、入口形状、
//          源码模块、可跑测试、探针形态都由适配器声明；扩展只能通过 defineAdapter 声明式追加，
//          ⛔ 不接受任意 argv、⛔ 不接受远端/联网命令、⛔ 不接受 shell 字符串。
// ORIGIN: 观察者 `install/dsh-goal-observer/{continuable-observer,continuable,framework-input}.mjs` 与其
//          release 目录/入口 id 口径（install-continuable.mjs 的 `goal-observer-continuable-<12hex>`）；
//          工具注册与作用域口径见 `@deepseek-ai/dsh-tools` 的 ToolRuntime.register/get/schemas/execute。
// CUMULATIVE-DELTA: 首版。observer 适配器的探针只有服务面自报 ⇒ strength=weak，最多 loaded-unproven；
//          fixture 适配器用真实注册的工具做 nonce 行为探针，strength=strong（只在本地夹具里用）。
import { normPath } from './core.mjs'

/** 允许出现在声明 argv 里的正则：只允许 node --test + 仓库内相对路径。 */
const SAFE_ARG = /^[A-Za-z0-9._/@-]+$/u
/** 明令拒绝的远端/联网/解释器词（防止把适配器当通用执行器用）。 */
const FORBIDDEN_ARG = /(?:^|\/)(?:ssh|scp|sftp|curl|wget|nc|powershell|pwsh|cmd|bash|sh|python3?)(?:\/|$)/iu

/**
 * 校验并登记一个适配器。扩展点只有这里：声明式、白名单化，不能塞任意命令。
 * @param {object} spec - 适配器声明。
 * @returns {object} 不可变适配器。
 */
export function defineAdapter(spec) {
  const {
    id, ownerDir, entryIdPrefix, entryModule, modules, releaseRoot, tests, probe, exactDisposer, selfReport, note, guard,
    testsBoundToCandidate,
  } = spec
  if (!/^[a-z][a-z0-9-]{2,40}$/u.test(String(id))) throw new Error('适配器 id 形状不对（小写字母开头，a-z0-9-，3–41 字符）。')
  if (!/^[a-z][a-z0-9-]*$/u.test(String(entryIdPrefix))) throw new Error('entryIdPrefix 形状不对。')
  if (typeof ownerDir !== 'string' || ownerDir.includes('..') || ownerDir.startsWith('/') || /^[A-Za-z]:/u.test(ownerDir)) {
    throw new Error('ownerDir 必须是仓库内相对路径。')
  }
  if (typeof releaseRoot !== 'string' || releaseRoot.includes('..') || /^[A-Za-z]:/u.test(releaseRoot)) {
    throw new Error('releaseRoot 必须是仓库内相对路径。')
  }
  if (!Array.isArray(modules) || modules.length === 0) throw new Error('模块声明不能为空。')
  for (const mod of modules) {
    if (!/^[A-Za-z0-9._-]+$/u.test(String(mod.name)) || mod.name.includes('..')) throw new Error(`模块名不合法：${mod.name}`)
    if (typeof mod.source !== 'string' || mod.source.includes('..') || /^[A-Za-z]:/u.test(mod.source) || mod.source.startsWith('/')) {
      throw new Error(`模块源必须是仓库内相对路径：${mod.source}`)
    }
  }
  if (!modules.some(mod => mod.name === entryModule)) throw new Error('entryModule 必须在 modules 里。')
  if (!Array.isArray(tests) || tests.length === 0) throw new Error('必须声明至少一条测试入口：拒绝无证据加载。')
  for (const test of tests) {
    if (!/^[a-z0-9-]{2,40}$/u.test(String(test.id))) throw new Error(`测试 id 不合法：${test.id}`)
    if (!Array.isArray(test.argv) || test.argv.length < 2) throw new Error(`测试 ${test.id} 的 argv 至少要有 --test 与文件。`)
    if (test.argv[0] !== '--test') throw new Error(`测试 ${test.id} 只允许 node --test 形态（argv[0] 必须是 --test）。`)
    for (const arg of test.argv.slice(1)) {
      if (typeof arg !== 'string') throw new Error(`测试 ${test.id} 含不安全参数：${String(arg)}`)
      // 先判绝对路径/越界：这才是最该说清楚的那条边界。
      if (arg.startsWith('/') || /^[A-Za-z]:/u.test(arg) || arg.includes('..')) throw new Error(`测试 ${test.id} 只允许仓库内相对路径：${arg}`)
      if (FORBIDDEN_ARG.test(arg)) throw new Error(`测试 ${test.id} 不允许远端/解释器参数：${arg}`)
      if (!SAFE_ARG.test(arg)) throw new Error(`测试 ${test.id} 含不安全参数：${arg}`)
    }  }
  const probeSpec = probe ?? { kind: 'none', strength: 'none' }
  if (!['tool-nonce', 'service-surface', 'none'].includes(probeSpec.kind)) throw new Error(`未知探针形态：${probeSpec.kind}`)
  if (!['strong', 'weak', 'none'].includes(probeSpec.strength)) throw new Error(`未知探针强度：${probeSpec.strength}`)
  if (guard !== undefined && (typeof guard !== 'string' || !/^[a-z][a-z0-9-]{2,40}$/u.test(guard))) throw new Error('adapter.guard 必须是已登记的 guard id。')
  if (probeSpec.kind === 'tool-nonce' && !/^[a-z][a-z0-9_]{2,60}$/u.test(String(probeSpec.tool))) {
    throw new Error('tool-nonce 探针必须声明受控工具名。')
  }
  return Object.freeze({
    id,
    ownerDir: normPath(ownerDir),
    entryIdPrefix,
    entryIdPattern: new RegExp(`^${entryIdPrefix}[0-9a-f]{12}$`, 'u'),
    entryModule,
    modules: Object.freeze(modules.map(mod => Object.freeze({ name: mod.name, source: normPath(mod.source) }))),
    releaseRoot: normPath(releaseRoot),
    tests: Object.freeze(tests.map(test => Object.freeze({ id: test.id, argv: Object.freeze([...test.argv]), cwd: test.cwd ?? '.' }))),
    probe: Object.freeze({ ...probeSpec }),
    selfReport: selfReport === undefined ? undefined : Object.freeze({ ...selfReport }),
    exactDisposer: exactDisposer === true,
    guard: guard ?? undefined,
    // 声明测试是否**真的**跑冻结候选（通过 DSH_SELF_REPAIR_CANDIDATE_* 环境变量 import 该入口）。
    // observer 的旧测试只读 repo 模块：默认源与声明一致 + 前后 hash 相等可以绑定；但 moduleSources 换成别的候选时
    // 那些测试覆盖不到，所以必须在 prepare 里拒绝 override，⛔ 不用 import 预检冒充行为回归。
    testsBoundToCandidate: testsBoundToCandidate === true,
    note: note ?? '',
  })
}

/**
 * 观察者生产入口的适配器。
 * ⚠️ 探针只有服务面自报（`goalObserver.version` 等），⛔ 不是行为探针 ⇒ strength=weak：
 * 本适配器最多给出 `loaded-unproven`，⛔ 不宣称生产观察者故障已恢复。
 * 测试只跑观察者自带的离线用例（同目录 *.test.mjs），不联网、不起模型。
 */
export const observerAdapter = defineAdapter({
  id: 'observer',
  ownerDir: 'install/dsh-goal-observer',
  entryIdPrefix: 'goal-observer-continuable-',
  entryModule: 'continuable-observer.mjs',
  modules: [
    { name: 'continuable-observer.mjs', source: 'install/dsh-goal-observer/continuable-observer.mjs' },
    { name: 'continuable.mjs', source: 'install/dsh-goal-observer/continuable.mjs' },
    { name: 'framework-input.mjs', source: 'install/dsh-goal-observer/framework-input.mjs' },
  ],
  releaseRoot: 'install/dsh-goal-observer/releases',
  tests: [
    { id: 'observer-offline', argv: ['--test', 'install/dsh-goal-observer/continuable-observer.test.mjs'] },
    { id: 'observer-pool-offline', argv: ['--test', 'install/dsh-goal-observer/continuable-pool.test.mjs'] },
    { id: 'observer-input-offline', argv: ['--test', 'install/dsh-goal-observer/framework-input.test.mjs'] },
  ],
  probe: { kind: 'service-surface', strength: 'weak', service: 'goalObserver' },
  selfReport: { service: 'goalObserver', field: 'version' },
  exactDisposer: true,
  // 观察者是生产入口：apply 前必须在本进程内实时确认没有 armed 的观察者目标（⛔ 不用旧的 audit 缓存）。
  guard: 'live-observer-armed',
  note: '观察者是明确归属的本地 Host 插件；服务面探针 Weak，行为恢复须另立探针面；apply 前有 live 维护窗口 guard。',
})

/**
 * 受控夹具适配器工厂：受控目标住在**独立目录** `install/dsh-self-repair-fixture/`（与控制器物理分开，
 * 否则「拒绝改自己」的保护会把合法目标也拒掉）。只用于本机无模型、无外部动作的链路验收，
 * ⛔ 不指向生产观察者，⛔ 不注入故障到生产插件。
 * ⚠️ `marker` 是**候选实现自己的读数**（声明在此，⛔ 不由调用方传入），用于把行为归属到候选发行；
 * 它与旧基线相同时控制器只给 loaded-unproven。
 * @param {{variant: string, source: string, marker: string}} spec - 变体名、模块源（仓库内相对路径）、候选 marker。
 * @returns {object} 适配器。
 */
export function fixtureAdapter({ variant, source, marker }) {
  return defineAdapter({
    id: `fixture-${variant}`,
    ownerDir: 'install/dsh-self-repair-fixture',
    entryIdPrefix: 'self-repair-probe-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source }],
    releaseRoot: 'install/dsh-self-repair-fixture/releases',
    tests: [{ id: 'fixture-offline', argv: ['--test', 'install/dsh-self-repair-fixture/target.test.mjs'] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe', nonceField: 'nonce', expectedMarker: marker },
    selfReport: { service: 'selfRepairProbe', field: 'release' },
    exactDisposer: true,
    testsBoundToCandidate: true,
    note: `受控故障夹具 ${variant}：注册 self_repair_probe 工具，回 {marker,nonce}，marker=${marker}。`,
  })
}

/** 内置适配器（扩展只能追加到这里 + defineAdapter，⛔ 不硬编码分支在链路里）。 */
const REGISTRY = new Map([['observer', observerAdapter]])

/**
 * 按 id 取适配器。
 * @param {string} id - 适配器/目标 id。
 * @returns {object|undefined} 适配器。
 */
export function getAdapter(id) {
  return REGISTRY.get(id)
}

/**
 * 追加一个显式声明的适配器（测试与将来新增受管插件用）。重复 id 直接拒。
 * @param {object} adapter - defineAdapter 的产物。
 * @returns {object} 该适配器。
 */
export function registerAdapter(adapter) {
  if (REGISTRY.has(adapter.id)) throw new Error(`适配器 ${adapter.id} 已存在：拒绝静默覆盖。`)
  REGISTRY.set(adapter.id, adapter)
  return adapter
}

/** 当前已登记适配器 id 列表（只读展示用）。 */
export function adapterIds() {
  return [...REGISTRY.keys()]
}
