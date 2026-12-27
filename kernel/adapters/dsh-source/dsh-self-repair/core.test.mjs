// GENERATED-BY: session-<redacted> 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: 同会话首版。
// PURPOSE: 纯逻辑层正反例：条目定位/定点改写（含引号 id 与折行 name）、归属分类、条件指纹、
//          探针比较（nonce 不等于新实现）、可区分性、结论判定、适配器声明白名单、请求归一化、权限闸。
//          ⛔ 不 import 宿主包、⛔ 不碰真实 profile、⛔ 不起进程。
// ORIGIN: install/dsh-self-repair/{core,adapters,index}.mjs。
// CUMULATIVE-DELTA: 首版。每条断言都指向预期 §15.3 的一个判据（S2/S3/S6/S7/S8）或一条拒绝边界。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  classifyTarget,
  compareProbeSignal,
  conditionsOf,
  countEntryId,
  distinguishability,
  isInside,
  makeStages,
  newBehaviorExpectation,
  parseEntry,
  quote,
  rewriteEntry,
  rollbackExpectation,
  sha256,
  stableJson,
  verdictOf,
} from './core.mjs'
import { defineAdapter, fixtureAdapter, observerAdapter, getAdapter } from './adapters.mjs'
import { normalizeRequest, authorizeMutation } from './index.mjs'

const REPO = 'C:/Example Projects/synthetic-workspace'
const SELF_ROOT = `${REPO}/install/dsh-self-repair`
const OLD_HASH = 'a'.repeat(64)
const NEW_HASH = 'b'.repeat(64)

/** 一份带引号 id、折行 name、且夹着无关键的最小补丁夹具。 */
const PATCH = [
  '# 无关注释：必须逐字节保留',
  "- id: 'other-plugin-abc123abc123'",
  "  name: 'C:/somewhere/other/index.mjs'",
  '  config:',
  '    enabled: true',
  '- insert:',
  "    - id: 'self-repair-probe-111111111111'",
  "      name: 'C:/Example",
  `        Projects/synthetic-workspace/install/dsh-self-repair-fixture/releases/${OLD_HASH}/target.mjs'`,
  '      config:',
  '        enabled: true',
  '',
].join('\n')

test('countEntryId 认三种引号形式，且不会把裸正则漏掉的引号 id 算漏', () => {
  assert.equal(countEntryId(PATCH, 'self-repair-probe-111111111111'), 1)
  assert.equal(countEntryId(PATCH, 'other-plugin-abc123abc123'), 1)
  assert.equal(countEntryId(PATCH, 'self-repair-probe-999999999999'), 0)
  const doubleQuoted = '- id: "self-repair-probe-222222222222"\n  name: \'x\'\n'
  assert.equal(countEntryId(doubleQuoted, 'self-repair-probe-222222222222'), 1)
  const bare = '- id: self-repair-probe-333333333333\n  name: \'x\'\n'
  assert.equal(countEntryId(bare, 'self-repair-probe-333333333333'), 1)
})

test('parseEntry 读出折行 name 与缩进；同一 id 出现两次必须拒', () => {
  const parsed = parseEntry(PATCH, 'self-repair-probe-111111111111')
  assert.equal(parsed.name, `${REPO}/install/dsh-self-repair-fixture/releases/${OLD_HASH}/target.mjs`)
  assert.equal(parsed.folded, true)
  assert.equal(parsed.plain, false, '引号写的 id 要标成非裸值')
  const twice = `${PATCH}\n- id: 'self-repair-probe-111111111111'\n  name: 'x'\n`
  assert.throws(() => parseEntry(twice, 'self-repair-probe-111111111111'), /出现 2 次/u)
})

test('rewriteEntry：折行 name 走同目录哈希替换，无关字节逐字节保留（含注释与其它条目）', () => {
  const newName = `${REPO}/install/dsh-self-repair-fixture/releases/${NEW_HASH}/target.mjs`
  const rewritten = rewriteEntry({
    text: PATCH,
    oldId: 'self-repair-probe-111111111111',
    newId: 'self-repair-probe-aaaaaaaaaaaa',
    newName,
  })
  assert.equal(rewritten.mode, 'hash', '同目录只换哈希：折行外观不变')
  assert.match(rewritten.after, /^[ \t]*- id: 'self-repair-probe-aaaaaaaaaaaa'$/mu)
  assert.match(rewritten.after, /# 无关注释：必须逐字节保留/u)
  assert.match(rewritten.after, /^- id: 'other-plugin-abc123abc123'$/mu)
  assert.equal(countEntryId(rewritten.after, 'self-repair-probe-111111111111'), 0)
  assert.ok(rewritten.after.includes(NEW_HASH))
  assert.ok(!rewritten.after.includes(OLD_HASH))
  // 反向改写必须精确回到原文：这是「无关字节零改动」的自检手段。
  const back = rewriteEntry({
    text: rewritten.after,
    oldId: 'self-repair-probe-aaaaaaaaaaaa',
    newId: 'self-repair-probe-111111111111',
    newName: `${REPO}/install/dsh-self-repair-fixture/releases/${OLD_HASH}/target.mjs`,
  })
  assert.equal(back.after, PATCH)
})

test('rewriteEntry：单行 name 走 span 替换；折行且目录不同一律拒（不猜排版）', () => {
  const single = "- id: 'self-repair-probe-222222222222'\n  name: 'C:/r/install/x/releases/aaaa/target.mjs'\n"
  const rewritten = rewriteEntry({
    text: single,
    oldId: 'self-repair-probe-222222222222',
    newId: 'self-repair-probe-bbbbbbbbbbbb',
    newName: 'C:/r/install/x/releases/bbbb/target.mjs',
  })
  assert.equal(rewritten.mode, 'span')
  assert.match(rewritten.after, /name: 'C:\/r\/install\/x\/releases\/bbbb\/target\.mjs'/u)
  assert.throws(() => rewriteEntry({
    text: PATCH,
    oldId: 'self-repair-probe-111111111111',
    newId: 'self-repair-probe-cccccccccccc',
    newName: 'C:/elsewhere/other/target.mjs',
  }), /折行/u)
})

test('quote 保持 YAML 单引号口径', () => {
  assert.equal(quote("C:\\a b\\c'd.mjs"), "'C:/a b/c''d.mjs'")
})

test('classifyTarget：自修自身 / core 包 / 未知目标 / 归属不符 / 无 exact disposer 全拒', () => {
  const base = { repoRoot: REPO, selfRoot: SELF_ROOT, coreRoots: ['<LOCAL_ROOT>'] }
  const fixture = fixtureAdapter({ variant: 'v2', source: 'install/dsh-self-repair-fixture/target-v2.mjs', marker: 'v2' })
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'self-repair-probe-111111111111',
    entryName: `${REPO}/install/dsh-self-repair-fixture/releases/aaaa/target.mjs`,
  }).kind, 'managed')
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'self-repair-probe-111111111111',
    entryName: `${SELF_ROOT}/releases/aaaa/index.mjs`,
  }).kind, 'self-target')
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'self-repair-probe-111111111111',
    entryName: '<LOCAL_ROOT>/packages/core/tools/lib/index.js',
  }).kind, 'core-package')
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'self-repair-probe-111111111111',
    entryName: '<LOCAL_ROOT>/node_modules/@deepseek-ai/x/index.js',
  }).kind, 'core-package')
  assert.equal(classifyTarget({
    ...base, adapter: undefined, entryId: 'x', entryName: `${REPO}/install/x/index.mjs`,
  }).kind, 'unsupported')
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'goal-observer-continuable-111111111111',
    entryName: `${REPO}/install/dsh-self-repair-fixture/releases/aaaa/target.mjs`,
  }).kind, 'unsupported', '条目形状不匹配适配器 ⇒ 不猜归属')
  assert.equal(classifyTarget({
    ...base, adapter: fixture, entryId: 'self-repair-probe-111111111111',
    entryName: `${REPO}/install/other-plugin/index.mjs`,
  }).kind, 'unsupported', '入口不在 owner 目录内 ⇒ 归属不明')
  const noDisposer = defineAdapter({
    id: 'fixture-nodisposer',
    ownerDir: 'install/dsh-self-repair-fixture',
    entryIdPrefix: 'self-repair-nodisposer-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source: 'install/dsh-self-repair-fixture/target-v1.mjs' }],
    releaseRoot: 'install/dsh-self-repair-fixture/releases',
    tests: [{ id: 'fixture-offline', argv: ['--test', 'install/dsh-self-repair-fixture/target.test.mjs'] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe', expectedMarker: 'v2' },
    exactDisposer: false,
  })
  const verdict = classifyTarget({
    ...base, adapter: noDisposer, entryId: 'self-repair-nodisposer-111111111111',
    entryName: `${REPO}/install/dsh-self-repair-fixture/releases/aaaa/target.mjs`,
  })
  assert.equal(verdict.kind, 'unsupported')
  assert.match(verdict.reason, /exact disposer/u)
})

test('observer 适配器：入口形状对、探针 weak、且没有候选 marker（只能 loaded-unproven）', () => {
  assert.equal(getAdapter('observer').id, 'observer')
  assert.ok(observerAdapter.entryIdPattern.test('goal-observer-continuable-111111111111'))
  assert.equal(observerAdapter.probe.kind, 'service-surface')
  assert.equal(observerAdapter.probe.strength, 'weak')
  assert.equal(observerAdapter.probe.expectedMarker, undefined)
  const distinguish = distinguishability(observerAdapter, { present: true })
  assert.equal(distinguish.distinguishable, false)
})

test('defineAdapter 白名单：任意 argv / 远端解释器 / 越界路径全拒', () => {
  const base = {
    id: 'fixture-bad-adapter',
    ownerDir: 'install/dsh-self-repair-fixture',
    entryIdPrefix: 'self-repair-probe-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source: 'install/dsh-self-repair-fixture/target-v1.mjs' }],
    releaseRoot: 'install/dsh-self-repair-fixture/releases',
    tests: [{ id: 'fixture-offline', argv: ['--test', 'install/dsh-self-repair-fixture/target.test.mjs'] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe', expectedMarker: 'v2' },
    exactDisposer: true,
  }
  assert.doesNotThrow(() => defineAdapter(base))
  assert.throws(() => defineAdapter({ ...base, tests: [{ id: 'xx', argv: ['--eval', 'x'] }] }), /node --test/u)
  assert.throws(() => defineAdapter({ ...base, tests: [{ id: 'xx', argv: ['--test', 'C:/Windows/x.mjs'] }] }), /仓库内相对路径/u)
  assert.throws(() => defineAdapter({ ...base, tests: [{ id: 'xx', argv: ['--test', 'ssh'] }] }), /远端/u)
  assert.throws(() => defineAdapter({ ...base, tests: [{ id: 'xx', argv: ['--test', ['a']] }] }), /不安全参数/u)
  assert.throws(() => defineAdapter({ ...base, modules: [{ name: 'a.mjs', source: 'C:/outside/a.mjs' }] }), /仓库内相对路径/u)
  assert.throws(() => defineAdapter({ ...base, tests: [] }), /至少一条测试/u)
  assert.throws(() => defineAdapter({ ...base, probe: { kind: 'shell', strength: 'strong' } }), /未知探针形态/u)
})

test('probe 比较：nonce 回显不足以证明新实现；未知保留 unknown', () => {
  const baseline = { present: true, marker: 'v1', selfReport: 'v1' }
  const expectedNew = { present: true, marker: 'v2', nonceEcho: true }
  // 旧 handler 也会 echo nonce —— marker 仍是 v1 ⇒ 不通过。
  const oldEcho = compareProbeSignal({ present: true, marker: 'v1', nonceEcho: true, selfReport: 'v1' }, expectedNew)
  assert.equal(oldEcho.match, false)
  assert.equal(oldEcho.unknown, false)
  // 新实现但没回显 nonce ⇒ 不通过。
  const noNonce = compareProbeSignal({ present: true, marker: 'v2', nonceEcho: false }, expectedNew)
  assert.equal(noNonce.match, false)
  // 完全一致 ⇒ 通过。
  assert.equal(compareProbeSignal({ present: true, marker: 'v2', nonceEcho: true }, expectedNew).match, true)
  // 缺读数 / 缺期望 ⇒ unknown，⛔ 不当通过。
  assert.equal(compareProbeSignal(undefined, expectedNew).unknown, true)
  assert.equal(compareProbeSignal({ present: true }, undefined).unknown, true)
  assert.equal(compareProbeSignal({ present: true }, { present: true }).match, true)
  // present 缺失 ⇒ unknown，⛔ 不许把 undefined 当 false（缺证据 ≠ 旧行为不存在）。
  assert.equal(compareProbeSignal({ marker: 'v2' }, expectedNew).unknown, true)
  assert.equal(compareProbeSignal({ present: true }, { present: undefined }).unknown, true)
  // 旧基线不可见 ⇒ 新出现即可归属。
  assert.equal(compareProbeSignal({ present: true, marker: 'v2', nonceEcho: true }, { present: true, marker: 'v2', nonceEcho: true }).match, true)
  assert.deepEqual(rollbackExpectation({ present: true, marker: 'v2', selfReport: 'v2' }), { present: true, marker: 'v2', selfReport: 'v2', nonceEcho: true })
  // 没有基线 / 基线报错 / present 非布尔 ⇒ 未知，⛔ 不伪造 {present:false}。
  assert.equal(rollbackExpectation(undefined), undefined)
  assert.equal(rollbackExpectation({ present: true, error: 'unknown tool' }), undefined)
  assert.equal(rollbackExpectation({ marker: 'v1' }), undefined)
})

test('可区分性：候选 marker 等于旧基线 ⇒ 只能 loaded-unproven（不能让调用方设成旧值骗绿）', () => {
  const adapter = fixtureAdapter({ variant: 'v2', source: 'install/dsh-self-repair-fixture/target-v2.mjs', marker: 'v2' })
  assert.equal(distinguishability(adapter, { present: true, marker: 'v1' }).distinguishable, true)
  assert.equal(distinguishability(adapter, { present: true, marker: 'v2' }).distinguishable, false)
  assert.equal(distinguishability(adapter, { present: false }).distinguishable, true)
  const noMarker = defineAdapter({
    id: 'fixture-nomarker',
    ownerDir: 'install/dsh-self-repair-fixture',
    entryIdPrefix: 'self-repair-nomarker-',
    entryModule: 'target.mjs',
    modules: [{ name: 'target.mjs', source: 'install/dsh-self-repair-fixture/target-v1.mjs' }],
    releaseRoot: 'install/dsh-self-repair-fixture/releases',
    tests: [{ id: 'fixture-offline', argv: ['--test', 'install/dsh-self-repair-fixture/target.test.mjs'] }],
    probe: { kind: 'tool-nonce', strength: 'strong', tool: 'self_repair_probe' },
    exactDisposer: true,
  })
  assert.equal(distinguishability(noMarker, { present: true, marker: 'v1' }).distinguishable, false)
  assert.deepEqual(newBehaviorExpectation(adapter, { present: true, marker: 'v1' }), { present: true, nonceEcho: true, marker: 'v2' })
})

test('verdictOf：只有同 scope 强探针 + 可区分才 recovered；弱证据/伪 loaded/回滚失败各有结论', () => {
  const loaded = [{ id: 'loaded', ok: true }, { id: 'probe-ok', ok: true }]
  assert.equal(verdictOf(loaded, { wrote: true, probeStrength: 'strong', distinguishable: true }).verdict, 'recovered')
  assert.equal(verdictOf(loaded, { wrote: true, probeStrength: 'strong', distinguishable: false }).verdict, 'loaded-unproven')
  assert.equal(verdictOf(loaded, { wrote: true, probeStrength: 'weak', distinguishable: true }).verdict, 'loaded-unproven')
  // 伪 loaded（只有 loaded.json/装载记录）：没有 probe-ok 阶段 ⇒ 不给 recovered。
  assert.equal(verdictOf([{ id: 'loaded', ok: true }], { wrote: true, probeStrength: 'strong', distinguishable: true }).verdict, 'loaded-unproven')
  // 回滚成立 ⇒ 问题未修。
  assert.equal(verdictOf([{ id: 'loaded', ok: true }, { id: 'probe-ok', ok: false }, { id: 'rolled-back', ok: true }, { id: 'old-probe-ok', ok: true }], {
    wrote: true, rolledBack: true, oldBehaviorOk: true, probeStrength: 'strong', distinguishable: true,
  }).verdict, 'failed-rolled-back')
  // 回滚没确认 ⇒ failed-rollback-unconfirmed（不是「需要人」，但也不冒报恢复）。
  assert.equal(verdictOf([{ id: 'loaded', ok: true }, { id: 'probe-ok', ok: false }], {
    wrote: true, rolledBack: false, oldBehaviorOk: false, probeStrength: 'strong', distinguishable: true,
  }).verdict, 'failed-rollback-unconfirmed')
  // 写入前被拒。
  assert.equal(verdictOf([{ id: 'source-frozen', ok: false }], { wrote: false }).verdict, 'rejected')
  // core 包 ⇒ restart-required，永远不给 recovered。
  assert.equal(verdictOf(loaded, { wrote: true, probeStrength: 'strong', distinguishable: true, targetKind: 'core-package' }).verdict, 'restart-required')
  assert.equal(verdictOf(loaded, { wrote: true, probeStrength: 'strong', distinguishable: true, targetKind: 'unsupported' }).verdict, 'unsupported')
})

test('conditionsOf / makeStages：条件指纹稳定、阶段只追加', () => {
  const a = conditionsOf({ targetId: 'x', entryId: 'e', tests: [{ id: 't', sha: '1' }] })
  const b = conditionsOf({ entryId: 'e', tests: [{ id: 't', sha: '1' }], targetId: 'x' })
  assert.equal(a, b)
  assert.notEqual(a, conditionsOf({ targetId: 'x', entryId: 'e', tests: [{ id: 't', sha: '2' }] }))
  const trace = makeStages()
  trace.step('inspected', true)
  trace.fail('loaded', 'boom')
  assert.deepEqual(trace.stages.map(stage => `${stage.id}:${stage.ok}`), ['inspected:true', 'loaded:false'])
  assert.equal(sha256('a'), sha256(Buffer.from('a')))
  assert.equal(stableJson({ b: 1, a: 2 }), '{"a":2,"b":1}')
})

test('isInside 大小写/分隔符无关，但不会把前缀相同的兄弟目录算进去', () => {
  assert.equal(isInside('c:\\EXAMPLE PROJECTS\\synthetic-workspace\\install\\x', REPO), true)
  assert.equal(isInside(`${REPO}2/install/x`, REPO), false)
})

test('normalizeRequest：按动作判字段，空串按未提供，nonce 不接受空串，无关实值不许静默忽略', () => {
  assert.deepEqual(normalizeRequest({ action: 'inspect', targetId: 'observer' }), { action: 'inspect', targetId: 'observer' })
  // 空串 / 空数组 = 未提供（可选字段）
  assert.deepEqual(normalizeRequest({ action: 'inspect', targetId: '', testIds: [] }), { action: 'inspect' })
  // 与动作无关的**非空**字段 ⇒ 拒，不静默忽略
  assert.throws(() => normalizeRequest({ action: 'apply', planId: 'p', targetId: 'observer' }), /不接受这些字段/u)
  // 相关字段照收
  assert.deepEqual(normalizeRequest({ action: 'apply', planId: 'p', nonce: 'n-1' }), { action: 'apply', planId: 'p', nonce: 'n-1' })
  assert.throws(() => normalizeRequest({ action: 'apply', planId: 'p', nonce: '' }), /不接受空串/u)
  assert.throws(() => normalizeRequest({ action: 'unknown' }), /未知 action/u)
  assert.throws(() => normalizeRequest({ action: 'prepare', moduleSources: { 'target.mjs': '' } }), /非空字符串/u)
  assert.throws(() => normalizeRequest({ action: 'prepare', moduleSources: ['x'] }), /必须是/u)
})

test('authorizeMutation：只读动作放行；非 danger-full-access、workspace 不覆盖仓库一律结构化拒绝', () => {
  assert.deepEqual(authorizeMutation({ action: 'inspect', policy: { available: false }, repoRoot: REPO }), { ok: true })
  assert.deepEqual(authorizeMutation({ action: 'status', policy: { available: false }, repoRoot: REPO }), { ok: true })
  const full = { available: true, mode: 'danger-full-access', workspaceRoot: REPO }
  assert.deepEqual(authorizeMutation({ action: 'apply', policy: full, repoRoot: REPO }), { ok: true })
  const workspaceWrite = { available: true, mode: 'workspace-write', workspaceRoot: REPO }
  const denied = authorizeMutation({ action: 'apply', policy: workspaceWrite, repoRoot: REPO })
  assert.equal(denied.ok, false)
  assert.match(denied.reason, /danger-full-access/u)
  const otherProject = { available: true, mode: 'danger-full-access', workspaceRoot: '<LOCAL_ROOT>/other_project' }
  const deniedOther = authorizeMutation({ action: 'repair', policy: otherProject, repoRoot: REPO })
  assert.equal(deniedOther.ok, false)
  assert.match(deniedOther.reason, /不覆盖本仓库/u)
  const unknown = authorizeMutation({ action: 'apply', policy: { available: false, why: 'no sandboxPolicy' }, repoRoot: REPO })
  assert.equal(unknown.ok, false)
  assert.match(unknown.reason, /无法确认/u)
})

test('路径构造与窗口检查不依赖真实仓库（假 repo 布局也能跑）', () => {
  const fake = path.resolve('C:/fake-repo')
  assert.equal(isInside(`${fake}/install/dsh-self-repair-fixture/releases/x/target.mjs`, `${fake}/install/dsh-self-repair-fixture`), true)
  assert.equal(classifyTarget({
    adapter: fixtureAdapter({ variant: 'v2', source: 'install/dsh-self-repair-fixture/target-v2.mjs', marker: 'v2' }),
    entryId: 'self-repair-probe-111111111111',
    entryName: `${fake}/install/dsh-self-repair-fixture/releases/x/target.mjs`,
    selfRoot: `${fake}/install/dsh-self-repair`,
    repoRoot: fake,
    coreRoots: ['<LOCAL_ROOT>'],
  }).kind, 'managed')
})
