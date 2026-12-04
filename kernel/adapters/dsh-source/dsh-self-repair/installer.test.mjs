// GENERATED-BY: DSH 子会话（`install/dsh-self-repair/installer.test.mjs`，本会话独有 owner）
// LAST-EDIT: DSH 子会话（2026-12-01 第 2 版）：按主审两项要求补断言 —— 同 hash 卸载再安装必须复用既有
//   release 记录（createdAt 不得导致冲突）；prepared/applied manifest 必须带 afterSha256/afterBytes。
// ORIGIN: 主会话 2026-12-01 派工 —— 本阶段只做纯本地夹具，⛔ 不写真实 profile；覆盖归档 / 源冻结 /
//   精确配置 / 不覆盖并发 / 回滚只认自己的 afterSha。
// PURPOSE: 在临时夹具（假 repo + 假 selfRoot + 假 profile + 假 4 模块）上验证安装器的字节级不变量与各项拒绝。
// SCOPE: 夹具建在 os.tmpdir() 下；⛔ 不接触真实 profile、⛔ 不加载插件、⛔ 不联网、⛔ 本文件无删除路径。
// CUMULATIVE-DELTA: v1 首版 13 项；v2 = 头补 GENERATED-BY、加「同 hash 重装复用 release 记录」1 项。
//
// 运行: node --test install/dsh-self-repair/installer.test.mjs

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import test from 'node:test'

const INSTALLER = join(import.meta.dirname, 'install.mjs')
const NODE = process.execPath
const MODULES = ['index', 'core', 'host', 'adapters']
const SEED_PATCH = '# fixture profile\n- id: keep-me\n  name: \'@deepseek-ai/dsh-base\'\n'

/** 与宿主同一份公开 atomic-write；解析不到则跳过需要 --execute 的用例。 */
function resolveAtomicSdk() {
  const bases = [process.env.DSH_PROFILE_DIR, '<LOCAL_USER_ROOT>\\.dsh\\profiles\\desktop']
    .filter(value => typeof value === 'string' && value.length > 0)
  for (const base of bases) {
    try {
      return createRequire(join(base, 'package.json')).resolve('@deepseek-ai/dsh-atomic-write')
    } catch {
      // 换下一个候选基
    }
  }
  return null
}

const ATOMIC_SDK = resolveAtomicSdk()
const SDK_ARGS = ATOMIC_SDK === null ? [] : ['--atomic-write', ATOMIC_SDK]
const SKIP_NO_SDK = ATOMIC_SDK === null ? '本机解析不到 @deepseek-ai/dsh-atomic-write' : false

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

/** 假 repo：<tmp>/repo，selfRoot=<tmp>/repo/install/dsh-self-repair，**4 模块就放在 selfRoot 根下**（不是 src/）。 */
function makeWorld({ modules = MODULES, seedPatch = SEED_PATCH } = {}) {
  const repoRoot = mkdtempSync(join(tmpdir(), 'self-repair-installer-'))
  const selfRoot = join(repoRoot, 'install', 'dsh-self-repair')
  mkdirSync(selfRoot, { recursive: true })
  const sourceDir = selfRoot
  for (const name of modules) {
    writeFileSync(join(selfRoot, `${name}.mjs`), `export const moduleName = '${name}'\nexport function apply() {}\n`)
  }
  const profileDir = join(repoRoot, 'profile')
  mkdirSync(profileDir, { recursive: true })
  writeFileSync(join(profileDir, 'cordis.patch.yml'), seedPatch)
  return { repoRoot, selfRoot, sourceDir, profileDir, patchPath: join(profileDir, 'cordis.patch.yml') }
}

function baseArgs(world) {
  return [
    '--self-root', world.selfRoot,
    '--repo-root', world.repoRoot,
    '--profile', world.profileDir,
    '--node-executable', 'C:/fake/node.exe',
  ]
}

function run(args, env = {}) {
  const environment = { ...process.env }
  delete environment.DSH_PROFILE_DIR
  delete environment.DSH_HOME
  delete environment.SELF_REPAIR_ATOMIC_WRITE
  Object.assign(environment, env)
  const result = spawnSync(NODE, [INSTALLER, ...args], { encoding: 'utf8', env: environment })
  let json = null
  try {
    json = JSON.parse(result.stdout)
  } catch {
    json = null
  }
  return { code: result.status, json, stdout: result.stdout, stderr: result.stderr }
}

function releasesOf(world) {
  const dir = join(world.selfRoot, 'releases')
  return existsSync(dir) ? readdirSync(dir) : []
}

test('inspect：源完整、算出 release hash，且不写任何东西', () => {
  const world = makeWorld()
  const out = run(['inspect', ...baseArgs(world)])
  assert.equal(out.code, 0)
  assert.equal(out.json.source.complete, true)
  assert.match(out.json.source.releaseHash, /^[0-9a-f]{64}$/)
  assert.deepEqual(out.json.releases, [])
  assert.equal(existsSync(join(world.selfRoot, 'releases')), false)
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(Buffer.from(SEED_PATCH)))
})

test('prepare 默认 dry-run：给出 id/new entry/config，但不落盘', () => {
  const world = makeWorld()
  const before = readFileSync(world.patchPath)
  const out = run(['prepare', ...baseArgs(world)])
  assert.equal(out.code, 0)
  assert.equal(out.json.executed, false)
  assert.match(out.json.entryId, /^self-repair-[0-9a-f]{12}$/)
  assert.equal(out.json.entryId, `self-repair-${out.json.releaseHash.slice(0, 12)}`)
  // 精确配置：三个显式键，且是绝对路径（不靠 ../.. 反推）。
  assert.equal(out.json.config.repoRoot, world.repoRoot.replaceAll('\\', '/'))
  assert.equal(out.json.config.selfRoot, world.selfRoot.replaceAll('\\', '/'))
  assert.equal(out.json.config.nodeExecutable, 'C:/fake/node.exe')
  assert.ok(out.json.entryText.includes(`repoRoot: '${world.repoRoot.replaceAll('\\', '/')}'`))
  assert.ok(out.json.entryText.includes(`selfRoot: '${world.selfRoot.replaceAll('\\', '/')}'`))
  assert.ok(out.json.entryText.includes("nodeExecutable: 'C:/fake/node.exe'"))
  // entry.name 指向冻结后的 release 目录（内容寻址），不含 ../..
  const expectedName = `${world.selfRoot.replaceAll('\\', '/')}/releases/${out.json.releaseHash}/index.mjs`
  assert.ok(out.json.entryText.includes(`name: '${expectedName}'`))
  assert.equal(out.json.entryText.includes('..'), false)
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(before))
  assert.deepEqual(releasesOf(world), [])
})

test('prepare：不给 --node-executable ⇒ node-executable-required（exit 3），⛔ 不回退 process.execPath', () => {
  const world = makeWorld()
  const out = run(['prepare', '--self-root', world.selfRoot, '--repo-root', world.repoRoot, '--profile', world.profileDir])
  assert.equal(out.code, 3)
  assert.equal(out.json.refusals[0].reason, 'node-executable-required')
  // ⛔ 不得悄悄用 Electron 的 process.execPath 顶上
  assert.equal(out.json.config.nodeExecutable, null)
  assert.equal(out.json.entryText.includes(String(process.execPath).replaceAll('\\', '/')), false)
  assert.deepEqual(releasesOf(world), [])
})

test('prepare：源缺模块 ⇒ source-incomplete（exit 3），不写', () => {
  const world = makeWorld({ modules: ['index', 'core'] })
  const out = run(['prepare', ...baseArgs(world)])
  assert.equal(out.code, 3)
  assert.equal(out.json.reason, 'source-incomplete')
  assert.equal(out.json.missing.length, 2)
  assert.deepEqual(releasesOf(world), [])
})

test('apply 无 --execute ⇒ 默认 dry-run，不冻结不写', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  const before = readFileSync(world.patchPath)
  const out = run(['apply', ...baseArgs(world), ...SDK_ARGS])
  assert.equal(out.code, 0)
  assert.equal(out.json.executed, false)
  assert.ok(typeof out.json.executeRequired === 'string')
  assert.deepEqual(releasesOf(world), [])
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(before))
})

test('apply --execute：冻结 4 模块 + release.json，追加精确 entry，只加不改前缀', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  const before = readFileSync(world.patchPath)
  const out = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(out.code, 0)
  assert.equal(out.json.phase, 'applied')
  assert.equal(out.json.applied, true)

  // ① 源冻结：4 个模块 + release 记录，内容与源一致。
  const releaseDir = join(world.selfRoot, 'releases', out.json.releaseHash)
  for (const name of MODULES) {
    const frozen = readFileSync(join(releaseDir, `${name}.mjs`))
    assert.equal(sha256(frozen), sha256(readFileSync(join(world.sourceDir, `${name}.mjs`))), `${name} 冻结内容应与源一致`)
  }
  const record = JSON.parse(readFileSync(join(releaseDir, 'release.json'), 'utf8'))
  assert.equal(record.releaseHash, out.json.releaseHash)
  assert.equal(record.entryId, out.json.entryId)
  assert.equal(record.modules.length, 4)

  // ② 配置精确 + 只加不改前缀。
  const after = readFileSync(world.patchPath)
  assert.equal(after.subarray(0, before.length).equals(before), true, '原字节必须是前缀')
  assert.equal(sha256(after), out.json.afterSha256)
  const text = after.toString('utf8')
  assert.ok(text.includes(`id: ${out.json.entryId}`))
  assert.ok(text.includes(`repoRoot: '${world.repoRoot.replaceAll('\\', '/')}'`))
  assert.ok(text.includes(`selfRoot: '${world.selfRoot.replaceAll('\\', '/')}'`))
  assert.ok(text.includes("nodeExecutable: 'C:/fake/node.exe'"))

  // ③ 私有归档 + CAS + manifest：都在 profile 私有目录，且保存的是改前完整字节。
  const stateDir = join(world.profileDir, '.self-repair-audit')
  for (const key of ['manifestPath', 'casPath', 'archivePath']) {
    assert.ok(out.json[key].startsWith(stateDir.replaceAll('\\', '/')), `${key} 应在 profile 私有目录`)
  }
  assert.equal(readFileSync(out.json.casPath).equals(before), true)
  assert.equal(readFileSync(out.json.archivePath).equals(before), true)
  const manifest = JSON.parse(readFileSync(out.json.manifestPath, 'utf8'))
  assert.equal(manifest.phase, 'applied')
  assert.ok(typeof manifest.preparedAt === 'string' && manifest.preparedAt.length > 0, 'manifest 必须先 persisted prepared')
  assert.ok(manifest.preparedAt <= manifest.appliedAt)
  assert.equal(manifest.beforeSha256, out.json.beforeSha256)
  assert.equal(manifest.modules.length, 4)
  assert.equal(out.json.writeback.atomic, true)
})

test('重复 id ⇒ duplicate-id（exit 3），不重复追加', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  assert.equal(run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute']).code, 0)
  const first = readFileSync(world.patchPath)
  const again = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(again.code, 3)
  assert.equal(again.json.refusals[0].reason, 'duplicate-id')
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(first))
})

test('多活：盘上已有另一条 controller 入口 ⇒ multiple-live（exit 3）', () => {
  const world = makeWorld({
    seedPatch: `${SEED_PATCH}- insert:\n    - id: self-repair-aaaaaaaaaaaa\n      name: 'C:/elsewhere/releases/x/index.mjs'\n`,
  })
  const out = run(['prepare', ...baseArgs(world)])
  assert.equal(out.code, 3)
  assert.equal(out.json.refusals[0].reason, 'multiple-live')
  assert.deepEqual(out.json.refusals[0].others, ['self-repair-aaaaaaaaaaaa'])
})

test('源漂移：冻结产物被改 ⇒ release-drift（exit 3），不覆盖', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  const out = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(out.code, 0)
  const tampered = out.json.releaseHash
  writeFileSync(join(world.selfRoot, 'releases', tampered, 'core.mjs'), 'export const moduleName = "tampered"\n')
  const frozenAfterTamper = readFileSync(join(world.selfRoot, 'releases', tampered, 'core.mjs'))
  // 换一个干净 profile（不含本入口），这样唯一拒绝理由就是冻结产物漂移，而不是 duplicate-id。
  const cleanProfile = join(world.repoRoot, 'profile-clean')
  mkdirSync(cleanProfile, { recursive: true })
  writeFileSync(join(cleanProfile, 'cordis.patch.yml'), SEED_PATCH)
  const check = run(['prepare', '--self-root', world.selfRoot, '--repo-root', world.repoRoot,
    '--source', world.sourceDir, '--profile', cleanProfile, '--node-executable', 'C:/fake/node.exe'])
  assert.equal(check.code, 3)
  assert.equal(check.json.refusals[0].reason, 'release-drift')
  assert.ok(check.json.refusals[0].problems.includes('sha-mismatch:core'))
  // 不被覆盖：篡改后的字节仍在
  assert.equal(sha256(readFileSync(join(world.selfRoot, 'releases', tampered, 'core.mjs'))), sha256(frozenAfterTamper))
})

test('并发 CAS：--expect-before-sha 不符 ⇒ exit 4，不写 profile / 不建 release', () => {
  const world = makeWorld()
  const before = readFileSync(world.patchPath)
  const out = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute', '--expect-before-sha', 'f'.repeat(64)])
  assert.equal(out.code, 4)
  assert.equal(out.json.refusals[0].reason, 'expect-before-sha-mismatch')
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(before))
  assert.deepEqual(releasesOf(world), [])
})

test('rollback --execute：只回自己的 afterSha，恢复原字节并归档回滚前状态', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  const before = readFileSync(world.patchPath)
  const applied = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(applied.code, 0)
  const withEntry = readFileSync(world.patchPath)

  const planned = run(['rollback', '--profile', world.profileDir, ...SDK_ARGS])
  assert.equal(planned.code, 0)
  assert.equal(planned.json.matchesAppliedState, true)
  assert.equal(planned.json.executed, false)

  const done = run(['rollback', '--profile', world.profileDir, ...SDK_ARGS, '--execute'])
  assert.equal(done.code, 0)
  assert.equal(done.json.rolledBack, true)
  assert.equal(done.json.phase, 'rolled-back')
  assert.equal(done.json.writeback.casRechecked, true)
  assert.equal(readFileSync(world.patchPath).equals(before), true)
  assert.equal(sha256(readFileSync(world.patchPath)), applied.json.beforeSha256)
  assert.equal(sha256(readFileSync(done.json.archivedCurrentTo)), sha256(withEntry))
  // 明确：这是配置回滚，不宣称运行时恢复。
  assert.match(done.json.scope, /不宣称运行时行为已恢复/)
  // 冻结产物与备份一律保留（无删除路径）。
  assert.ok(existsSync(join(world.selfRoot, 'releases', applied.json.releaseHash, 'release.json')))
  assert.ok(existsSync(applied.json.casPath))
  assert.ok(existsSync(applied.json.archivePath))

  const again = run(['rollback', '--profile', world.profileDir, ...SDK_ARGS, '--execute'])
  assert.equal(again.code, 5)
  assert.equal(again.json.reason, 'later-writes-present')
})

test('写后又有人改动 ⇒ rollback 拒绝且不改字节', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  assert.equal(run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute']).code, 0)
  appendFileSync(world.patchPath, '# someone-else\n')
  const tampered = readFileSync(world.patchPath)
  const out = run(['rollback', '--profile', world.profileDir, ...SDK_ARGS, '--execute'])
  assert.equal(out.code, 5)
  assert.equal(out.json.reason, 'later-writes-present')
  assert.equal(sha256(readFileSync(world.patchPath)), sha256(tampered))
})

test('同 hash 卸载再安装：复用既有 release 记录（createdAt 不得冲突），manifest 带 after SHA/bytes', { skip: SKIP_NO_SDK }, () => {
  const world = makeWorld()
  const first = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(first.code, 0)
  const recordPath = join(world.selfRoot, 'releases', first.json.releaseHash, 'release.json')
  const recordBefore = readFileSync(recordPath)

  const uninstall = run(['rollback', '--profile', world.profileDir, ...SDK_ARGS, '--execute'])
  assert.equal(uninstall.code, 0)
  assert.equal(uninstall.json.rolledBack, true)

  const second = run(['apply', ...baseArgs(world), ...SDK_ARGS, '--execute'])
  assert.equal(second.code, 0)
  assert.equal(second.json.releaseHash, first.json.releaseHash)
  // 记录必须原样复用（若每次重写 createdAt，这里会因不可变冲突而失败）
  assert.equal(readFileSync(recordPath).equals(recordBefore), true, 'release.json 必须原样复用')

  // prepared 起就带 afterSha256/afterBytes；定稿后仍与实际字节一致。
  const manifest = JSON.parse(readFileSync(second.json.manifestPath, 'utf8'))
  assert.equal(manifest.phase, 'applied')
  assert.equal(manifest.afterSha256, second.json.afterSha256)
  assert.equal(manifest.afterBytes, readFileSync(world.patchPath).length)
  assert.equal(sha256(readFileSync(world.patchPath)), manifest.afterSha256)
  assert.ok(typeof manifest.preparedAt === 'string' && manifest.preparedAt.length > 0)
})

test('目标是 DSH home ⇒ 拒绝（不动 home patch）', () => {
  const world = makeWorld()
  const out = run(['inspect', '--self-root', world.selfRoot, '--repo-root', world.repoRoot, '--profile', world.profileDir], {
    DSH_HOME: world.profileDir,
  })
  assert.equal(out.code, 3)
  assert.equal(out.json.reason, 'ds-home-refused')
  assert.equal(readFileSync(world.patchPath, 'utf8'), SEED_PATCH)
})
