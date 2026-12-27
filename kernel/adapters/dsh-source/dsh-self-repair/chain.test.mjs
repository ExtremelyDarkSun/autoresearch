// GENERATED-BY: session-<redacted> 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: 同会话第二版。按审阅修：Shim 真正 provide profileContext；host 创建后先断言 patchPath 落在临时 profile
//            才做任何读写；删除互相矛盾的旧 id 断言；不再删除共享的内容寻址 release（保留证据）；备份断言按「临时 profile
//            私有目录」判（真实生产再另判不在仓库）。
// PURPOSE: 真实宿主栈集成验收：vendor 里的真 `@deepseek-ai/cordis` + `cordis-plugin-loader` + `dsh-system-prompt`
//          + `dsh-tools` + `dsh-app-boot`(mountRootInclude / reconcileProfilePatches) + `dsh-hmr`，临时 profile 在
//          `temp/self_repair_20261201/`，受控目标用**独立目录** `install/dsh-self-repair-fixture/`。
//          验的是：旧行为(v1) → prepare(声明测试) → apply(CAS+真实热载) → 同 scope 带 nonce 强探针拿到 v2 → 换掉 id
//          → 坏候选(v2-bad) 探针失败 → 按改前字节回滚且旧行为复现；以及同条件不重复、双重活入口拒绝、测试非 0 拒绝。
//          ⛔ 不碰生产 profile（有断言）、⛔ 不装任何插件项、⛔ 不起模型、⛔ 不联网。
// ORIGIN: `packages/boot/app-boot/src/index.ts` L273 reconcileProfilePatches / L538 mountRootInclude；
//          `packages/boot/hmr/src/index.ts` L139 runExclusive；`packages/core/tools/src/index.ts` register/execute。
// CUMULATIVE-DELTA: 首版 → 第二版（安全断言与清理策略）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { createHostBindings } from './host.mjs'
import { createSelfRepair, isInside } from './core.mjs'
import { defineAdapter, registerAdapter, getAdapter, adapterIds } from './adapters.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '../..')
const FIXTURE_DIR = 'install/dsh-self-repair-fixture'
const NODE = process.env.DSH_SELF_REPAIR_NODE
  ?? '<LOCAL_ROOT>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe'
const RUNTIME_ROOT = process.env.DSH_RUNTIME_ROOT ?? '<LOCAL_ROOT>'
const sha = bytes => createHash('sha256').update(bytes).digest('hex')

/** 真实应用的解析根：apps/cli 的依赖里同时有 cordis / loader / timer / hmr / tools / app-boot / system-prompt。 */
const appRequire = createRequire(path.join(RUNTIME_ROOT, 'apps/cli/package.json'))
const loadFrom = async (req, spec) => import(pathToFileURL(req.resolve(spec)).href)

/** 每个用例的临时工作区（全在 REPO/temp 下）。 */
async function makeWorkspace(label) {
  const root = path.join(REPO, 'temp/self_repair_20261201/chain', `${label}-${randomUUID().slice(0, 8)}`)
  const dirs = { root, profile: path.join(root, 'profile'), home: path.join(root, 'home'), config: path.join(root, 'config'), state: path.join(root, 'state') }
  for (const dir of Object.values(dirs)) await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dirs.profile, 'package.json'), JSON.stringify({ name: 'self-repair-chain-profile', private: true, dsh: { profile: { bundles: [] } } }, null, 2))
  await fs.writeFile(path.join(dirs.config, 'cordis.yml'), '[]\n')
  await fs.writeFile(path.join(dirs.home, 'cordis.patch.yml'), '[]\n')
  dirs.profileValue = {
    name: label,
    dir: dirs.profile,
    patchPath: path.join(dirs.profile, 'cordis.patch.yml'),
    installAnchor: dirs.profile,
    cwd: dirs.profile,
    home: dirs.home,
    startedBundles: [],
    overlays: [],
    telemetryDisabledEnv: undefined,
  }
  return dirs
}

/**
 * 起一套真实宿主服务（Loader / Timer / SystemPrompt / Tools + profileContext shim + 真实 HMR）。
 * ⚠️ profileContext 必须**真的 provide**：否则 host.patchPath() 会经 DSH_PROFILE_DIR 落到真实 profile，
 * 测试就可能读写生产配置。调用方随后必须断言 patchPath 指向临时 profile（见 assertTemporaryProfile）。
 * @param {object} profileValue - 临时 profile 事实。
 * @returns {Promise<object>} 栈。
 */
async function mountHost(profileValue) {
  const { Context } = await loadFrom(appRequire, '@deepseek-ai/cordis')
  const Loader = (await loadFrom(appRequire, '@deepseek-ai/cordis-plugin-loader')).default
  const Timer = (await loadFrom(appRequire, '@deepseek-ai/cordis-plugin-timer')).default
  const Hmr = (await loadFrom(appRequire, '@deepseek-ai/dsh-hmr')).default
  const SystemPromptMod = await loadFrom(appRequire, '@deepseek-ai/dsh-system-prompt')
  const tools = await loadFrom(appRequire, '@deepseek-ai/dsh-tools')
  const appBoot = await loadFrom(appRequire, '@deepseek-ai/dsh-app-boot')
  const ctx = new Context()
  await ctx.plugin(Loader)
  await ctx.plugin(Timer)
  await ctx.plugin(SystemPromptMod.default ?? SystemPromptMod)
  await ctx.plugin(tools.default ?? tools.ToolRuntime)
  await ctx.plugin({
    name: 'self-repair-test-profile-shim',
    apply(inner) {
      inner.provide('profileContext', profileValue)
      inner.provide('appReady', { onReady(callback) { callback(); return () => {} } })
    },
  })
  return {
    ctx, appBoot,
    hmrFiber: undefined,
    async mountHmr() {
      // base 必须是绝对 file URL：裸 Context 的 baseUrl 未设置，HMR 会用 new URL('.', undefined) 抛 Invalid URL。
      this.hmrFiber = await ctx.plugin(Hmr, { base: pathToFileURL(`${REPO}/`).href, root: [], ignored: [], debounce: 0 })
    },
  }
}

/** 收尾：把 HMR 的 watcher 关掉，否则 chokidar 会吊住事件循环让测试进程不退出。 */
function cleanup(stack) {
  return (async () => {
    try { await stack?.hmrFiber?.dispose?.() } catch { /* 已释放 */ }
  })()
}

/** 铁闸：host 认定的补丁路径必须就是临时 profile 内那条，否则立刻中止（防误写生产 profile）。 */
function assertTemporaryProfile(host, dirs) {
  assert.equal(host.patchPath(), dirs.profileValue.patchPath, 'host.patchPath() 必须是临时 profile 的补丁')
  assert.ok(isInside(host.patchPath(), dirs.root), 'host.patchPath() 必须落在临时工作区内')
}

/** 写一份只含一条受管入口的补丁文件（引号 id + 单行 name）。 */
function patchWith(entry) {
  return [
    '# 无关注释：自修必须逐字节保留',
    '- insert:',
    `    - id: '${entry.id}'`,
    `      name: '${entry.name.replaceAll('\\', '/')}'`,
    '      config:',
    '        enabled: true',
    '',
  ].join('\n')
}

/** 同一 owner 下按变体造适配器（releaseRoot 在 owner 目录内，符合归属校验）。 */
function adapterFor(variant, marker) {
  const adapter = defineAdapter({
    id: `fixture-${variant}`,
    ownerDir: FIXTURE_DIR,
    entryIdPrefix: 'self-repair-probe-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source: `${FIXTURE_DIR}/target-${variant}.mjs` }],
    releaseRoot: `${FIXTURE_DIR}/releases`,
    tests: [{ id: 'fixture-offline', argv: ['--test', `${FIXTURE_DIR}/target.test.mjs`] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe', nonceField: 'nonce', expectedMarker: marker },
    selfReport: { service: 'selfRepairProbe', field: 'release' },
    exactDisposer: true,
    testsBoundToCandidate: true,
  })
  try { registerAdapter(adapter) } catch (error) { if (!/已存在/u.test(String(error?.message))) throw error }
  return adapter
}

test('真实 Loader 全链路：v1 → 修好 v2（recovered）→ 坏候选回滚到 v2', async (t) => {
  if (await fs.stat(NODE).catch(() => undefined) === undefined) {
    t.skip(`没有 bundled node：${NODE}`)
    return
  }
  const dirs = await makeWorkspace('chain')
  const v1 = adapterFor('v1', 'v1')
  const v2 = adapterFor('v2', 'v2')
  const bad = adapterFor('bad', 'v2-bad')

  const hostStack = await mountHost(dirs.profileValue)
  t.after(() => cleanup(hostStack))
  const { ctx, appBoot } = hostStack
  assert.ok(ctx.loader.internal !== undefined, '需要 --expose-internals 才能挂真实 HMR')
  const host = createHostBindings(ctx, {
    repoRoot: REPO,
    selfRoot: path.join(REPO, 'install/dsh-self-repair'),
    coreRoots: [RUNTIME_ROOT],
    stateDir: dirs.state,
    appBoot,
    atomicWrite: await loadFrom(appRequire, '@deepseek-ai/dsh-atomic-write'),
    nodeExecutable: NODE,
    timeoutMs: 120_000,
  })
  assertTemporaryProfile(host, dirs)
  // v1 先落一个 release（内容寻址），再把临时补丁写成「唯一一条 v1 受管入口」。
  const frozenV1 = await host.candidateFor({ adapter: v1 })
  await host.stageRelease({ adapter: v1, candidate: frozenV1 })
  await fs.writeFile(dirs.profileValue.patchPath, patchWith({ id: frozenV1.entryId, name: frozenV1.entryPath }))
  await hostStack.mountHmr()
  const includeEntry = await appBoot.mountRootInclude(ctx, path.join(dirs.config, 'cordis.yml'), appBoot.readProfilePatches('dsh', dirs.profileValue))
  assert.ok(includeEntry !== undefined, '根 Include 条目必须挂上')
  await ctx.loader.await()

  // 旧行为基线：v1 的工具必须真的可见、能执行并回显 nonce。
  const baseline = await host.probe({ spec: v1.probe, nonce: `baseline-${randomUUID()}`, adapter: v1 })
  assert.equal(baseline.present, true, 'v1 探针工具必须可见')
  assert.equal(baseline.marker, 'v1')
  assert.equal(baseline.nonceEcho, true)

  // 伪 loaded.json：只作旁证，不许参与结论。
  await fs.writeFile(path.join(dirs.state, 'loaded.json'), JSON.stringify({ version: 'v9-fake', loadedAt: '2026-12-01T00:00:00.000Z', pid: process.pid }))

  const api = createSelfRepair({ host, adapters: { get: getAdapter, ids: adapterIds, register: registerAdapter }, candidateFor: host.candidateFor })

  // S2：定位正在运行的实现与版本。
  const inspected = await api.inspect({ targetId: 'fixture-v2', adapterId: 'fixture-v2' })
  assert.equal(inspected.classification.kind, 'managed')
  assert.equal(inspected.entryId, frozenV1.entryId)
  assert.equal(inspected.inspection.fiberActive, true)
  assert.equal(inspected.inspection.sourceSha256, frozenV1.modules[0].sha256, '定位到的是真正在跑的那份字节')
  assert.equal(inspected.inspection.loadedHint.version, 'v9-fake', 'loaded.json 只作旁证读出来')
  assert.equal(inspected.inspection.selfReport.value, 'v1')

  // S3/S4：冻结候选 + 真跑声明测试 + 独立子进程 import 预检。
  const prepared = await api.prepare({ targetId: 'fixture-v2', adapterId: 'fixture-v2' })
  assert.equal(prepared.ok, true, JSON.stringify(prepared))
  assert.equal(prepared.plan.tests[0].exitCode, 0, '声明测试必须真跑并 0 退出')
  // S4 绑定：宿主必须收到「真的 import 了冻结候选」的证明（hash + marker），而不只是一个 env 路径。
  const boundProof = JSON.parse(await fs.readFile(path.join(dirs.state, `bound-${prepared.plan.candidate.releaseSha256.slice(0, 12)}.json`), 'utf8'))
  assert.equal(boundProof.sha256, prepared.plan.candidate.releaseSha256, '绑定证明必须指向冻结候选的字节')
  assert.equal(boundProof.marker, 'v2', '绑定证明必须来自候选实现自己的读数')
  assert.equal(prepared.plan.probe.strength, 'strong')
  assert.equal(prepared.plan.condition.distinguishable, true)
  assert.equal(prepared.plan.baseline.marker, 'v1')

  // 安全反例：取消（aborted）在写前 ⇒ 一个字节都不写、不进 commit/reconcile。
  const beforeAbort = sha(await fs.readFile(dirs.profileValue.patchPath))
  const aborted = new AbortController()
  aborted.abort()
  const cancelled = await api.apply({ planId: prepared.plan.planId, signal: aborted.signal, nonce: `aborted-${randomUUID()}` })
  assert.equal(cancelled.verdict, 'rejected')
  assert.match(cancelled.refusal, /已取消/u)
  assert.equal(sha(await fs.readFile(dirs.profileValue.patchPath)), beforeAbort, '取消后配置不得被写入')

  // S5/S6：CAS 写入 + 公开 reconcile 热载 + 同 scope 带 nonce 强探针。
  const applied = await api.apply({ planId: prepared.plan.planId, nonce: `apply-${randomUUID()}` })
  assert.equal(applied.verdict, 'recovered', JSON.stringify(applied.stages))
  assert.equal(applied.recovered, true)
  assert.equal(applied.evidence.loadedEntry.entryOk, true)
  assert.equal(applied.evidence.loadedEntry.releaseOk, true)
  assert.equal(applied.evidence.probe.marker, 'v2')
  assert.equal(applied.evidence.probe.nonceEcho, true)
  const afterV2 = await fs.readFile(dirs.profileValue.patchPath, 'utf8')
  assert.doesNotMatch(afterV2, new RegExp(`- id: '${frozenV1.entryId}'`), '旧生产入口 id 必须被换掉')
  assert.match(afterV2, /# 无关注释：自修必须逐字节保留/u, '无关字节必须保留')
  const afterV2Sha = sha(Buffer.from(afterV2, 'utf8'))

  // 同条件不自动反复 apply。
  const repeat = await api.apply({ planId: prepared.plan.planId, nonce: `again-${randomUUID()}` })
  assert.equal(repeat.verdict, 'rejected')
  assert.match(repeat.refusal, /同一条件已执行过/u)

  // S7：坏候选（能加载但不回显 nonce）⇒ 判红 + 回滚到 v2 并复现旧行为。
  const preparedBad = await api.prepare({ targetId: 'fixture-bad', adapterId: 'fixture-bad' })
  assert.equal(preparedBad.ok, true, JSON.stringify(preparedBad))
  assert.equal(preparedBad.plan.baseline.marker, 'v2', '坏候选的基线是当前运行的 v2')
  const appliedBad = await api.apply({ planId: preparedBad.plan.planId, nonce: `bad-${randomUUID()}` })
  assert.equal(appliedBad.verdict, 'failed-rolled-back', JSON.stringify(appliedBad.stages))
  assert.equal(appliedBad.recovered, false)
  assert.equal(appliedBad.evidence.rollback.rolledBack, true)
  assert.equal(appliedBad.evidence.rollback.readback.marker, 'v2')
  const afterRollback = await fs.readFile(dirs.profileValue.patchPath, 'utf8')
  assert.equal(sha(Buffer.from(afterRollback, 'utf8')), afterV2Sha, '回滚必须精确回到 v2 那批字节')
  const afterRollbackProbe = await host.probe({ spec: v2.probe, nonce: `post-${randomUUID()}`, adapter: v2 })
  assert.equal(afterRollbackProbe.marker, 'v2')
  assert.equal(afterRollbackProbe.nonceEcho, true)

  // 备份落在**本临时 profile 的私有目录**（真实生产另判「不在仓库」；这里 profile 本身在 temp 里，故按目录关系判）。
  assert.ok(isInside(applied.evidence.backupPath, path.join(dirs.profile, '.self-repair')), `备份必须在 profile 的 .self-repair 下：${applied.evidence.backupPath}`)
  assert.ok((await fs.stat(path.dirname(path.dirname(applied.evidence.backupPath)))).isDirectory())
  assert.equal(applied.evidence.backupBytes, Buffer.byteLength(patchWith({ id: frozenV1.entryId, name: frozenV1.entryPath }), 'utf8'))

  // 双重活受管入口 ⇒ prepare 拒绝（旧 handler 仍在时不许改）。
  const doubled = `${afterRollback}- id: 'self-repair-probe-ffffffffffff'\n  name: '${frozenV1.entryPath.replaceAll('\\', '/')}'\n  config:\n    enabled: true\n`
  await fs.writeFile(dirs.profileValue.patchPath, doubled)
  await host.applyPatches({ appBoot, requiredIds: [] })
  const doubledPrep = await api.prepare({ targetId: 'fixture-v2', adapterId: 'fixture-v2' })
  assert.equal(doubledPrep.ok, false)
  assert.match(doubledPrep.refusal, /活动的受管入口|多条/u)
})

test('声明测试非 0 ⇒ prepare 直接拒（不进加载，也不写配置）', async (t) => {
  const dirs = await makeWorkspace('testfail')
  const failingRel = 'temp/self_repair_20261201/chain/failing.test.mjs'
  const failingAbs = path.join(REPO, failingRel)
  await fs.mkdir(path.dirname(failingAbs), { recursive: true })
  await fs.writeFile(failingAbs, "import {test} from 'node:test'\nimport assert from 'node:assert/strict'\ntest('always fails', () => { assert.equal(1, 2) })\n")
  const adapter = defineAdapter({
    id: 'fixture-failing-test',
    ownerDir: FIXTURE_DIR,
    entryIdPrefix: 'self-repair-probe-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source: `${FIXTURE_DIR}/target-v1.mjs` }],
    releaseRoot: `${FIXTURE_DIR}/releases`,
    tests: [{ id: 'always-failing', argv: ['--test', failingRel] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe', nonceField: 'nonce', expectedMarker: 'v2' },
    exactDisposer: true,
  })
  try { registerAdapter(adapter) } catch (error) { if (!/已存在/u.test(String(error?.message))) throw error }

  const hostStack = await mountHost(dirs.profileValue)
  t.after(() => cleanup(hostStack))
  const { ctx, appBoot } = hostStack
  const host = createHostBindings(ctx, { repoRoot: REPO, coreRoots: [RUNTIME_ROOT], stateDir: dirs.state, appBoot, atomicWrite: await loadFrom(appRequire, '@deepseek-ai/dsh-atomic-write'), nodeExecutable: NODE })
  assertTemporaryProfile(host, dirs)
  const seed = adapterFor('v1', 'v1')
  const frozenSeed = await host.candidateFor({ adapter: seed })
  await host.stageRelease({ adapter: seed, candidate: frozenSeed })
  await fs.writeFile(dirs.profileValue.patchPath, patchWith({ id: frozenSeed.entryId, name: frozenSeed.entryPath }))
  await hostStack.mountHmr()
  await appBoot.mountRootInclude(ctx, path.join(dirs.config, 'cordis.yml'), appBoot.readProfilePatches('dsh', dirs.profileValue))
  await ctx.loader.await()
  const before = sha(await fs.readFile(dirs.profileValue.patchPath))
  const api = createSelfRepair({ host, adapters: { get: getAdapter, ids: adapterIds, register: registerAdapter }, candidateFor: host.candidateFor })
  const prepared = await api.prepare({ targetId: 'fixture-failing-test', adapterId: 'fixture-failing-test' })
  assert.equal(prepared.ok, false, JSON.stringify(prepared))
  assert.equal(prepared.verdict, 'rejected')
  assert.match(prepared.refusal, /未全过|测试/u)
  assert.equal(sha(await fs.readFile(dirs.profileValue.patchPath)), before, '测试不通过时配置一个字节都不许动')
})

test('service 面转发：ctx.selfRepair.prepare/apply 走 index 插件（不是直调 core）', async (t) => {
  const dirs = await makeWorkspace('service')
  const adapter = adapterFor('v2', 'v2')
  const seedAdapter = adapterFor('v1', 'v1')
  const hostStack = await mountHost(dirs.profileValue)
  t.after(() => cleanup(hostStack))
  const { ctx, appBoot } = hostStack
  // 注入服务面需要的 sandboxPolicy（真实接口形状：resolve({session}) → {mode, workspaceRoot}）。
  await ctx.plugin({
    name: 'self-repair-test-sandbox-policy',
    apply(inner) {
      inner.provide('sandboxPolicy', { resolve: () => ({ mode: 'danger-full-access', workspaceRoot: REPO }) })
    },
  })
  const host = createHostBindings(ctx, { repoRoot: REPO, coreRoots: [RUNTIME_ROOT], stateDir: dirs.state, appBoot, atomicWrite: await loadFrom(appRequire, '@deepseek-ai/dsh-atomic-write'), nodeExecutable: NODE })
  assertTemporaryProfile(host, dirs)
  const frozenSeed = await host.candidateFor({ adapter: seedAdapter })
  await host.stageRelease({ adapter: seedAdapter, candidate: frozenSeed })
  await fs.writeFile(dirs.profileValue.patchPath, patchWith({ id: frozenSeed.entryId, name: frozenSeed.entryPath }))
  await hostStack.mountHmr()
  await appBoot.mountRootInclude(ctx, path.join(dirs.config, 'cordis.yml'), appBoot.readProfilePatches('dsh', dirs.profileValue))
  await ctx.loader.await()

  // 真正挂 index 插件（这就是宿主里的挂载路径），而不是直接调用 core 工厂。
  const pluginModule = await import(`${pathToFileURL(path.join(HERE, 'index.mjs')).href}?mount=${Date.now()}`)
  const fiber = await ctx.plugin(pluginModule, {
    repoRoot: REPO,
    stateDir: dirs.state,
    appBoot,
    atomicWrite: await loadFrom(appRequire, '@deepseek-ai/dsh-atomic-write'),
    nodeExecutable: NODE,
    coreRoots: [RUNTIME_ROOT],
  })
  t.after(async () => { try { await fiber.dispose() } catch { /* 已释放 */ } })
  const service = ctx.get('selfRepair')
  assert.ok(service !== undefined && typeof service.prepare === 'function', '必须 provide selfRepair 服务')
  assert.ok(ctx.tools.get('self_repair') !== undefined, '必须注册 self_repair 工具')
  assert.ok(ctx.tools.schemas().some(schema => schema.name === 'self_repair'), '工具必须出现在 schemas 里')

  const agent = { id: 'agent-service-face', session: { id: 'session-service-face' } }
  const inspected = await service.inspect({ targetId: adapter.id, agent })
  assert.equal(inspected.classification.kind, 'managed')
  // moduleSources 走 core 的映射；index ⛔ 不再二次映射（否则会被判「两字段同时给」）。
  const prepared = await service.prepare({ targetId: adapter.id, adapterId: adapter.id, moduleSources: { 'target.mjs': `${FIXTURE_DIR}/target-v2.mjs` }, agent })
  assert.equal(prepared.ok, true, JSON.stringify(prepared))
  const applied = await service.apply({ planId: prepared.plan.planId, nonce: `service-${randomUUID()}`, agent })
  assert.equal(applied.verdict, 'recovered', JSON.stringify(applied.stages))
  assert.equal(applied.evidence.probe.marker, 'v2')

  // 变更动作缺真实 agent ⇒ 结构化拒绝（不按 root 默认获权）。
  const noAgent = await service.apply({ planId: prepared.plan.planId, nonce: `noagent-${randomUUID()}` })
  assert.equal(noAgent.verdict, 'rejected')
  assert.equal(noAgent.refusedBy, 'scope')
})
