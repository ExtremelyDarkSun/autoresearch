// GENERATED-BY: DSH agent（插件开关控制器离线回归，2026-12-15 +08:00）
// LAST-EDIT: 2026-12-15（首版）
// PURPOSE: 在隔离临时目录内验证 switches.mjs 的优先级、依赖、安全锁定、持久化安全、写失败与并发行为，不连接真实宿主、真实 profile 或真实配置。
// ORIGIN: kernel/hosts/dsh/plugins/workspace-host/switches.mjs 与本次插件开关需求。
// CUMULATIVE-DELTA: 首版：合成工作区与合成会话；覆盖两个会话、两个工作区、默认模板冻结、reset/undo、安全锁定、依赖联动、损坏/硬链接/穿越/写失败/并发。

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createSwitches, PLUGIN_IDS, LOCKED_IDS, SWITCHABLE_IDS } from './switches.mjs'

const BASE = path.resolve(process.env.QA_SWITCH_TMP || path.join(os.tmpdir(), 'dsh-plugin-switches-tests'))
const ALL_INSTALLED = [...PLUGIN_IDS]
const OFF_BY_DEFAULT = new Set(['kaggle-context', 'kaggle-tool-view'])

function baselineInitial(overrides = {}) {
  return {
    ...Object.fromEntries(PLUGIN_IDS.map(id => [id, !OFF_BY_DEFAULT.has(id)])),
    ...overrides,
  }
}

async function rejectsCode(promise, code) {
  await assert.rejects(promise, error => {
    assert.equal(error?.code, code)
    return true
  })
}

async function fixture(t, { name = 'ws' } = {}) {
  await fs.mkdir(BASE, { recursive: true })
  const dir = await fs.mkdtemp(path.join(BASE, 'case-'))
  const ws = path.join(dir, name)
  await fs.mkdir(ws)
  t.after(async () => {
    const relative = path.relative(BASE, dir)
    if (relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)) {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
  return { dir, ws }
}

async function writeTemplate(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2), 'utf8')
  return file
}

function controller(t, ws, options = {}) {
  return createSwitches({
    root: ws,
    installed: options.installed ?? ALL_INSTALLED,
    initial: options.initial ?? baselineInitial(),
    ...(options.defaultsPath === undefined ? {} : { defaultsPath: options.defaultsPath }),
  })
}

test('输入校验、白名单、无持久化读取与两个会话/两个工作区隔离', async t => {
  const { dir, ws } = await fixture(t)
  await rejectsCode(createSwitches(), 'E_SWITCH_INVALID')
  await rejectsCode(createSwitches({ root: 'relative/ws', installed: [], initial: {} }), 'E_SWITCH_INVALID')
  await rejectsCode(createSwitches({ root: path.join(dir, 'missing'), installed: [], initial: {} }), 'E_SWITCH_INVALID_ROOT')
  await rejectsCode(controller(t, ws, { installed: ['plan-author', 'plan-author'] }), 'E_SWITCH_INVALID')
  await rejectsCode(controller(t, ws, { installed: ['plan-author', 'not-a-plugin'] }), 'E_SWITCH_UNKNOWN_PLUGIN')
  await rejectsCode(controller(t, ws, { installed: 'plan-author' }), 'E_SWITCH_INVALID')
  await rejectsCode(controller(t, ws, { initial: { unknown: true } }), 'E_SWITCH_INVALID')
  await rejectsCode(controller(t, ws, { initial: { 'plan-author': 'true' } }), 'E_SWITCH_INVALID')
  await rejectsCode(createSwitches({
    root: ws, installed: ALL_INSTALLED, initial: baselineInitial(), extra: true,
  }), 'E_SWITCH_INVALID')
  await rejectsCode(controller(t, ws, { defaultsPath: 'relative.json' }), 'E_SWITCH_INVALID')
  await rejectsCode(controller(t, ws, { defaultsPath: ws + path.sep + '..' + path.sep + 'escape.json' }), 'E_SWITCH_INVALID')

  const controllerA = await controller(t, ws)
  const status = controllerA.status('session-a')
  assert.equal(status.schema, 'plugin-switches-status/v1')
  assert.deepEqual(Object.keys(status.components).sort(), [...PLUGIN_IDS].sort())
  assert.deepEqual(status.components['plan-author'].installed, true)
  assert.equal(status.components['plan-author'].loaded, true)
  assert.equal(status.components['plan-author'].configured, true)
  assert.equal(status.components['plan-author'].effective, true)
  assert.equal(status.components['kaggle-context'].effective, false)
  assert.equal(status.components['kaggle-context'].reason, 'disabled-by-install-baseline')
  assert.equal(status.persistence.session, 'memory')
  assert.equal(status.persistence.defaults, 'disabled-no-explicit-path')
  assert.equal(controllerA.enabled('plan-author', 'session-a'), true)
  assert.equal(controllerA.enabled('kaggle-context', 'session-b'), false)
  assert.equal(controllerA.enabled('unknown-plugin', 'session-a'), false)
  assert.equal(controllerA.enabled('plan-author', ''), false)
  assert.equal(controllerA.enabled('plan-author', ' session-a '), false)

  await assert.rejects(fs.stat(path.join(ws, '.autoresearch')), { code: 'ENOENT' })

  await controllerA.change('session-a', { scope: 'session', action: 'disable', plugin: 'plan-author' })
  assert.equal(controllerA.enabled('plan-author', 'session-a'), false)
  assert.equal(controllerA.enabled('plan-author', 'session-b'), true)
  assert.equal(controllerA.status('session-a').components['plan-author'].reason, 'disabled-by-session')
  assert.equal(controllerA.status('session-a').components['plan-author'].source, 'session')
  await assert.rejects(fs.stat(path.join(ws, '.autoresearch')), { code: 'ENOENT' })

  controllerA.drop('session-a')
  assert.equal(controllerA.enabled('plan-author', 'session-a'), true)
  assert.equal(controllerA.enabled('plan-author', 'session-b'), true)

  const ws2 = path.join(dir, 'ws2')
  await fs.mkdir(ws2)
  const controllerB = await controller(t, ws2)
  await controllerA.change('session-a', { scope: 'workspace', action: 'disable', plugin: 'status-review' })
  assert.equal(controllerA.enabled('status-review', 'session-a'), false)
  assert.equal(controllerB.enabled('status-review', 'session-b'), true)
  const reloaded = await controller(t, ws)
  assert.equal(reloaded.enabled('status-review', 'session-c'), false)
  assert.equal(reloaded.status('session-c').components['status-review'].reason, 'disabled-by-workspace')
  const reloadedB = await controller(t, ws2)
  assert.equal(reloadedB.enabled('status-review', 'session-c'), true)
})

test('优先级 session > workspace > frozen defaults > baseline，并支持 reset/undo', async t => {
  const { dir, ws } = await fixture(t)
  const defaultsPath = await writeTemplate(path.join(dir, 'defaults.json'), {
    'plan-author': false,
    'kaggle-context': true,
    'goal-observer': false,
  })
  const c = await controller(t, ws, { defaultsPath })
  assert.equal(c.enabled('plan-author', 's1'), false)
  assert.equal(c.enabled('kaggle-context', 's1'), true)
  assert.equal(c.enabled('goal-observer', 's1'), false)
  assert.equal(c.enabled('question-handoff', 's1'), false)
  let state = c.status('s1')
  assert.equal(state.components['plan-author'].source, 'frozen-defaults')
  assert.equal(state.components['plan-author'].configured, false)
  assert.equal(state.components['goal-observer'].reason, 'disabled-by-frozen-defaults')
  assert.equal(state.components['question-handoff'].reason, 'dependency-disabled:goal-observer')
  assert.deepEqual(Object.keys(JSON.parse(await fs.readFile(defaultsPath, 'utf8'))).sort(),
    ['goal-observer', 'kaggle-context', 'plan-author'])

  // workspace 覆盖 frozen defaults。
  await c.change('s1', { scope: 'workspace', action: 'enable', plugin: 'plan-author' })
  assert.equal(c.enabled('plan-author', 's1'), true)
  // session 覆盖 workspace。
  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'plan-author' })
  assert.equal(c.enabled('plan-author', 's1'), false)
  // reset session 回到 workspace 继承。
  await c.change('s1', { scope: 'session', action: 'reset', plugin: 'plan-author' })
  assert.equal(c.enabled('plan-author', 's1'), true)
  assert.equal(c.status('s1').components['plan-author'].source, 'workspace')
  // reset workspace 回到 frozen defaults 继承。
  await c.change('s1', { scope: 'workspace', action: 'reset', plugin: 'plan-author' })
  assert.equal(c.enabled('plan-author', 's1'), false)
  assert.equal(c.status('s1').components['plan-author'].source, 'frozen-defaults')

  // 同范围 undo 恢复上一次修改。
  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), false)
  await c.change('s1', { scope: 'session', action: 'undo', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), true)
  await c.change('s1', { scope: 'workspace', action: 'disable', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), false)
  await c.change('s1', { scope: 'workspace', action: 'undo', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), true)
  await c.change('s1', { scope: 'defaults', action: 'disable', plugin: 'status-review' })
  await c.change('s1', { scope: 'defaults', action: 'undo', plugin: 'status-review' })
  assert.equal(JSON.parse(await fs.readFile(defaultsPath, 'utf8'))['status-review'], undefined)
  await rejectsCode(c.change('s1', { scope: 'defaults', action: 'undo', plugin: 'status-review' }), 'E_SWITCH_NO_UNDO')

  // 撤销历史按插件独立，且 reset 也计一次可撤销修改。
  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'status-review' })
  await c.change('s1', { scope: 'session', action: 'reset', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), true)
  await c.change('s1', { scope: 'session', action: 'undo', plugin: 'status-review' })
  assert.equal(c.enabled('status-review', 's1'), false)

  // 会话不写入模板或工作区文件。
  const templateText = await fs.readFile(defaultsPath, 'utf8')
  assert.doesNotMatch(templateText, /session|s1|identity/i)
  const workspaceText = await fs.readFile(path.join(ws, '.autoresearch', 'plugin-switches.json'), 'utf8')
  assert.doesNotMatch(workspaceText, /session|s1|identity/i)
})

test('默认模板在新 ws 建立时冻结一次，已存在 ws 不受之后默认值修改影响', async t => {
  const { dir, ws } = await fixture(t)
  const defaultsPath = await writeTemplate(path.join(dir, 'defaults.json'), { 'plan-author': false })
  const first = await controller(t, ws, { defaultsPath })
  assert.equal(first.enabled('plan-author', 's1'), false)

  // 外部直接改模板后重载已存在 ws，仍用冻结值。
  await writeTemplate(defaultsPath, { 'plan-author': true })
  const second = await controller(t, ws, { defaultsPath })
  assert.equal(second.enabled('plan-author', 's2'), false)

  // 新建另一个 ws 才取当前模板。
  const ws2 = path.join(dir, 'ws2')
  await fs.mkdir(ws2)
  const fresh = await controller(t, ws2, { defaultsPath })
  assert.equal(fresh.enabled('plan-author', 's1'), true)

  // 通过 defaults 作用域修改模板：影响以后新建 ws，不影响当前已存在 ws。
  await fresh.change('s1', { scope: 'defaults', action: 'disable', plugin: 'kaggle-context' })
  assert.equal(JSON.parse(await fs.readFile(defaultsPath, 'utf8'))['kaggle-context'], false)
  assert.equal(fresh.enabled('kaggle-context', 's1'), false)
  const ws3 = path.join(dir, 'ws3')
  await fs.mkdir(ws3)
  const later = await controller(t, ws3, { defaultsPath })
  assert.equal(later.enabled('kaggle-context', 's1'), false)
  assert.equal(later.enabled('plan-author', 's1'), true)
  const oldStill = await controller(t, ws, { defaultsPath })
  assert.equal(oldStill.enabled('plan-author', 's1'), false)

  // 模板已损坏时，已存在 ws 仍只读自己的冻结状态，不读取也不改写模板。
  await fs.writeFile(defaultsPath, '{broken', 'utf8')
  const oldWithBrokenTemplate = await controller(t, ws, { defaultsPath })
  assert.equal(oldWithBrokenTemplate.enabled('plan-author', 's1'), false)
})

test('依赖联动：communication、goal-observer、question-handoff、self-repair', async t => {
  const { ws } = await fixture(t)
  const c = await controller(t, ws)
  for (const id of ['communication', 'goal-observer', 'question-handoff', 'self-repair', 'plan-author']) {
    assert.equal(c.enabled(id, 's1'), true, id)
  }

  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'communication' })
  let state = c.status('s1')
  assert.equal(state.components.communication.effective, false)
  assert.equal(state.components['goal-observer'].effective, false)
  assert.equal(state.components['goal-observer'].reason, 'dependency-disabled:communication')
  assert.equal(state.components['self-repair'].effective, false)
  assert.equal(state.components['self-repair'].reason, 'dependency-disabled:goal-observer')
  assert.equal(state.components['question-handoff'].effective, false)
  assert.equal(state.components['question-handoff'].reason, 'dependency-disabled:goal-observer,communication')
  assert.equal(state.components['plan-author'].effective, true)
  assert.equal(c.enabled('goal-observer', 's1'), false)
  assert.equal(c.enabled('self-repair', 's1'), false)
  assert.equal(c.enabled('question-handoff', 's1'), false)

  // 依赖关闭时可记录配置为开，但实际仍不生效，报告依赖原因。
  await c.change('s1', { scope: 'session', action: 'enable', plugin: 'goal-observer' })
  state = c.status('s1')
  assert.equal(state.components['goal-observer'].configured, true)
  assert.equal(state.components['goal-observer'].effective, false)
  assert.equal(state.components['goal-observer'].reason, 'dependency-disabled:communication')

  await c.change('s1', { scope: 'session', action: 'reset', plugin: 'communication' })
  assert.equal(c.enabled('communication', 's1'), true)
  assert.equal(c.enabled('goal-observer', 's1'), true)
  assert.equal(c.enabled('self-repair', 's1'), true)
  assert.equal(c.enabled('question-handoff', 's1'), true)

  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'goal-observer' })
  state = c.status('s1')
  assert.equal(state.components.communication.effective, true)
  assert.equal(state.components['self-repair'].reason, 'dependency-disabled:goal-observer')
  assert.equal(state.components['question-handoff'].reason, 'dependency-disabled:goal-observer')
  await c.change('s1', { scope: 'session', action: 'reset', plugin: 'goal-observer' })
  assert.equal(c.enabled('self-repair', 's1'), true)
  assert.equal(c.enabled('question-handoff', 's1'), true)

  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'question-handoff' })
  state = c.status('s1')
  assert.equal(state.components['question-handoff'].effective, false)
  assert.equal(state.components['goal-observer'].effective, true)
  assert.equal(state.components['self-repair'].effective, true)
  await c.change('s1', { scope: 'session', action: 'reset', plugin: 'question-handoff' })
  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'self-repair' })
  state = c.status('s1')
  assert.equal(state.components['self-repair'].effective, false)
  assert.equal(state.components['goal-observer'].effective, true)

  // 未安装不得启用；即使初始基准为 true 也不实际生效。
  const partialInstalled = SWITCHABLE_IDS.filter(id => id !== 'kaggle-context')
  const partial = await controller(t, ws, {
    installed: partialInstalled,
    initial: baselineInitial({ 'kaggle-context': true }),
  })
  const partialState = partial.status('s1')
  assert.equal(partialState.components['kaggle-context'].installed, false)
  assert.equal(partialState.components['kaggle-context'].configured, true)
  assert.equal(partialState.components['kaggle-context'].effective, false)
  assert.equal(partialState.components['kaggle-context'].reason, 'not-installed')
  assert.equal(partial.enabled('kaggle-context', 's1'), false)
  await rejectsCode(
    partial.change('s1', { scope: 'session', action: 'enable', plugin: 'kaggle-context' }),
    'E_SWITCH_NOT_INSTALLED',
  )
})

test('安全锁定明确拒绝，报告自动化关闭不变成无审发布', async t => {
  const { dir, ws } = await fixture(t)
  const defaultsPath = await writeTemplate(path.join(dir, 'defaults.json'), {})
  const c = await controller(t, ws, {
    defaultsPath,
    initial: baselineInitial({ 'kaggle-context': true, 'kaggle-tool-view': true }),
  })

  for (const id of LOCKED_IDS) {
    assert.equal(c.enabled(id, 's1'), true, id)
    const state = c.status('s1').components[id]
    assert.equal(state.locked, true, id)
    assert.equal(state.switchable, false, id)
    assert.equal(state.restricted, true, id)
    assert.equal(state.cannotDisable, true, id)
    assert.equal(state.reason, 'locked', id)
    assert.match(state.reasonText, /安全锁定/, id)
    assert.equal(state.effective, true, id)
    assert.equal(state.configured, true, id)
    await rejectsCode(
      c.change('s1', { scope: 'session', action: 'disable', plugin: id }),
      'E_SWITCH_LOCKED',
    )
    await rejectsCode(
      c.change('s1', { scope: 'workspace', action: 'disable', plugin: id }),
      'E_SWITCH_LOCKED',
    )
    await rejectsCode(
      c.change('s1', { scope: 'defaults', action: 'disable', plugin: id }),
      'E_SWITCH_LOCKED',
    )
    assert.equal(c.enabled(id, 's1'), true, id)
  }

  // 模板也不得关闭安全锁定项。
  const lockedTemplate = await writeTemplate(path.join(dir, 'locked.json'), { 'work-round': false })
  const ws2 = path.join(dir, 'ws2')
  await fs.mkdir(ws2)
  await rejectsCode(controller(t, ws2, { defaultsPath: lockedTemplate }), 'E_SWITCH_LOCKED')
  await assert.rejects(fs.stat(path.join(ws2, '.autoresearch')), { code: 'ENOENT' })

  // 报告自动化可关，但状态必须明确不可提交或仍需审阅，不能无审发布。
  await c.change('s1', { scope: 'session', action: 'disable', plugin: 'status-review' })
  const review = c.status('s1').components['status-review']
  assert.equal(review.effective, false)
  assert.match(review.notice, /不可提交或仍需审阅/)
  assert.match(review.notice, /不能变成无审发布/)
  assert.equal(c.enabled('status-review', 's1'), false)
  // 不关闭安全守卫/审批/维修救援入口。
  for (const id of LOCKED_IDS) assert.equal(c.enabled(id, 's1'), true, id)
  const planAuthor = c.status('s1').components['plan-author']
  assert.match(planAuthor.notice, /审批/)
})

test('defaultsPath 未提供时拒绝 defaults 修改，显式模板支持 reset 与新建 ws 生效', async t => {
  const { dir, ws } = await fixture(t)
  const c = await controller(t, ws)
  await rejectsCode(
    c.change('s1', { scope: 'defaults', action: 'disable', plugin: 'plan-author' }),
    'E_SWITCH_DEFAULTS_UNAVAILABLE',
  )
  await assert.rejects(fs.stat(path.join(ws, '.autoresearch')), { code: 'ENOENT' })

  const defaultsPath = path.join(dir, 'new-defaults.json')
  // 模板尚不存在：新建 ws 冻结空默认并产出一个工作区状态文件，但不创建模板。
  const c2 = await controller(t, ws, { defaultsPath })
  await assert.rejects(fs.stat(defaultsPath), { code: 'ENOENT' })
  const stateFile = path.join(ws, '.autoresearch', 'plugin-switches.json')
  const before = await fs.readFile(stateFile, 'utf8')
  assert.match(before, /\"frozenDefaults\": \{\}/)
  await assert.rejects(fs.stat(defaultsPath), { code: 'ENOENT' })

  // 显式改默认值才创建模板文件；只写插件布尔值。
  await c2.change('s1', { scope: 'defaults', action: 'enable', plugin: 'kaggle-context' })
  const templateText = await fs.readFile(defaultsPath, 'utf8')
  assert.deepEqual(JSON.parse(templateText), { 'kaggle-context': true })
  assert.doesNotMatch(templateText, /session|identity/i)
  // 当前已存在 ws 的冻结默认不变，新 ws 取新默认。
  assert.equal(c2.enabled('kaggle-context', 's1'), false)
  assert.equal(await fs.readFile(stateFile, 'utf8'), before)
  const ws2 = path.join(dir, 'ws2')
  await fs.mkdir(ws2)
  const fresh = await controller(t, ws2, { defaultsPath })
  assert.equal(fresh.enabled('kaggle-context', 's1'), true)

  // reset 从模板去除该插件，undo 恢复。
  await c2.change('s1', { scope: 'defaults', action: 'reset', plugin: 'kaggle-context' })
  assert.deepEqual(JSON.parse(await fs.readFile(defaultsPath, 'utf8')), {})
  await c2.change('s1', { scope: 'defaults', action: 'undo', plugin: 'kaggle-context' })
  assert.deepEqual(JSON.parse(await fs.readFile(defaultsPath, 'utf8')), { 'kaggle-context': true })
  const ws3 = path.join(dir, 'ws3')
  await fs.mkdir(ws3)
  const later = await controller(t, ws3, { defaultsPath })
  assert.equal(later.enabled('kaggle-context', 's1'), true)
})

test('持久化安全：损坏不重置、拒绝硬链接/穿越、写失败内存不变、外部删除不静默重置', async t => {
  const { dir, ws } = await fixture(t)
  await fs.mkdir(path.join(ws, '.autoresearch'))
  const statePath = path.join(ws, '.autoresearch', 'plugin-switches.json')
  await fs.writeFile(statePath, '{broken', 'utf8')
  await rejectsCode(controller(t, ws), 'E_SWITCH_CORRUPT')
  assert.equal(await fs.readFile(statePath, 'utf8'), '{broken')

  await fs.writeFile(statePath, JSON.stringify({ schema: 'wrong', frozenDefaults: {}, workspace: {} }), 'utf8')
  const wrongSchema = await fs.readFile(statePath, 'utf8')
  await rejectsCode(controller(t, ws), 'E_SWITCH_CORRUPT')
  assert.equal(await fs.readFile(statePath, 'utf8'), wrongSchema)

  // 模板损坏不覆盖、不创建状态目录。
  const wsBadTemplate = path.join(dir, 'ws-bad-template')
  await fs.mkdir(wsBadTemplate)
  const badTemplate = await writeTemplate(path.join(dir, 'bad-template.json'), '{oops')
  await rejectsCode(controller(t, wsBadTemplate, { defaultsPath: badTemplate }), 'E_SWITCH_CORRUPT')
  assert.equal(await fs.readFile(badTemplate, 'utf8'), '{oops')
  await assert.rejects(fs.stat(path.join(wsBadTemplate, '.autoresearch')), { code: 'ENOENT' })

  // 模板不能包含会话/身份字段。
  const identityTemplate = await writeTemplate(path.join(dir, 'identity.json'), { sessionId: 's1' })
  const wsIdentity = path.join(dir, 'ws-identity')
  await fs.mkdir(wsIdentity)
  await rejectsCode(controller(t, wsIdentity, { defaultsPath: identityTemplate }), 'E_SWITCH_CORRUPT')
  assert.deepEqual(JSON.parse(await fs.readFile(identityTemplate, 'utf8')), { sessionId: 's1' })

  // 硬链接状态文件必须拒绝，且不改原内容。
  const { ws: linkWs } = await fixture(t, { name: 'link-ws' })
  await fs.mkdir(path.join(linkWs, '.autoresearch'))
  const realFile = path.join(linkWs, 'other.json')
  const validState = JSON.stringify({ schema: 'workspace-plugin-switches/v1', frozenDefaults: {}, workspace: {} }) + '\n'
  await fs.writeFile(realFile, validState, 'utf8')
  let hardlinkOk = true
  try {
    await fs.link(realFile, path.join(linkWs, '.autoresearch', 'plugin-switches.json'))
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOSYS', 'EXDEV', 'UNSUPPORTED'].includes(error.code)) hardlinkOk = false
    else throw error
  }
  if (hardlinkOk) {
    await rejectsCode(controller(t, linkWs), 'E_SWITCH_UNSAFE_FILE')
    assert.equal(await fs.readFile(realFile, 'utf8'), validState)
  } else {
    t.diagnostic('hardlink unsupported in this environment; skipped hardlink assertion')
  }

  // 写失败（状态目录被普通文件占用）时内存不变。
  const { ws: failWs } = await fixture(t, { name: 'fail-ws' })
  const failController = await controller(t, failWs)
  await fs.writeFile(path.join(failWs, '.autoresearch'), 'not a directory', 'utf8')
  await rejectsCode(
    failController.change('s1', { scope: 'workspace', action: 'disable', plugin: 'plan-author' }),
    'E_SWITCH_UNSAFE_FILE',
  )
  assert.equal(failController.enabled('plan-author', 's1'), true)
  assert.equal(failController.status('s1').workspaceOverrides['plan-author'], undefined)
  // 工作区写失败后会话开关仍只在内存生效。
  await failController.change('s1', { scope: 'session', action: 'disable', plugin: 'plan-author' })
  assert.equal(failController.enabled('plan-author', 's1'), false)
  assert.equal(failController.enabled('plan-author', 's2'), true)

  // 已观测到的状态文件被外部删除，后续工作区写入拒绝而不是无声重置。
  const { dir: delDir, ws: delWs } = await fixture(t, { name: 'del-ws' })
  const template = await writeTemplate(path.join(delDir, 'defaults.json'), { 'plan-author': false })
  const delController = await controller(t, delWs, { defaultsPath: template })
  const delState = path.join(delWs, '.autoresearch', 'plugin-switches.json')
  await fs.unlink(delState)
  await rejectsCode(
    delController.change('s1', { scope: 'workspace', action: 'enable', plugin: 'plan-author' }),
    'E_SWITCH_CONCURRENT',
  )
  assert.equal(delController.enabled('plan-author', 's1'), false)
})

test('并发写入串行合并、会话切换不串味、onChange 与 dispose 边界', async t => {
  const { ws } = await fixture(t)
  const c1 = await controller(t, ws)
  const c2 = await controller(t, ws)
  await Promise.all([
    c1.change('s1', { scope: 'workspace', action: 'disable', plugin: 'plan-author' }),
    c2.change('s2', { scope: 'workspace', action: 'disable', plugin: 'status-review' }),
  ])
  const reloaded = await controller(t, ws)
  const state = reloaded.status('s3')
  assert.equal(state.components['plan-author'].effective, false)
  assert.equal(state.components['status-review'].effective, false)
  assert.equal(state.workspaceOverrides['plan-author'], false)
  assert.equal(state.workspaceOverrides['status-review'], false)
  assert.doesNotMatch(await fs.readFile(path.join(ws, '.autoresearch', 'plugin-switches.json'), 'utf8'), /session|s1|s2|identity/i)

  // 同一控制器的并发会话修改各自独立。
  const { ws: ws2 } = await fixture(t, { name: 'ws2' })
  const c3 = await controller(t, ws2)
  await Promise.all([
    c3.change('session-a', { scope: 'session', action: 'disable', plugin: 'plan-author' }),
    c3.change('session-b', { scope: 'session', action: 'disable', plugin: 'status-review' }),
  ])
  assert.equal(c3.enabled('plan-author', 'session-a'), false)
  assert.equal(c3.enabled('status-review', 'session-a'), true)
  assert.equal(c3.enabled('plan-author', 'session-b'), true)
  assert.equal(c3.enabled('status-review', 'session-b'), false)

  // onChange 同步通知并支持退订；drop 清理会话覆盖。
  const events = []
  const off = c3.onChange(event => events.push(event))
  await c3.change('session-a', { scope: 'session', action: 'enable', plugin: 'plan-author' })
  assert.equal(events.length, 1)
  assert.equal(events[0].sessionId, 'session-a')
  assert.equal(events[0].scope, 'session')
  assert.equal(events[0].plugin, 'plan-author')
  assert.equal(events[0].state.components['plan-author'].effective, true)
  off()
  c3.drop('session-a')
  assert.equal(events.length, 1)

  // dispose 只清本控制器内存，不写文件、不宣称已关闭安全项。
  const beforeFiles = await fs.readdir(path.join(ws2, '.autoresearch')).catch(() => [])
  c3.dispose()
  assert.equal(c3.enabled('plan-author', 'session-b'), false)
  assert.equal(c3.enabled('work-round', 'session-b'), false)
  assert.throws(() => c3.status('session-b'), error => error?.code === 'E_SWITCH_DISPOSED')
  await rejectsCode(
    c3.change('session-b', { scope: 'session', action: 'disable', plugin: 'plan-author' }),
    'E_SWITCH_DISPOSED',
  )
  assert.throws(() => c3.drop('session-b'), error => error?.code === 'E_SWITCH_DISPOSED')
  const afterFiles = await fs.readdir(path.join(ws2, '.autoresearch')).catch(() => [])
  assert.deepEqual(afterFiles.sort(), beforeFiles.sort())
  c3.dispose()
})

test('非法 change 输入严格拒绝', async t => {
  const { ws } = await fixture(t)
  const c = await controller(t, ws, { installed: ALL_INSTALLED.filter(id => id !== 'kaggle-context') })
  await rejectsCode(c.change('', { scope: 'session', action: 'disable', plugin: 'plan-author' }), 'E_SWITCH_INVALID_SESSION')
  await rejectsCode(c.change(' s1 ', { scope: 'session', action: 'disable', plugin: 'plan-author' }), 'E_SWITCH_INVALID_SESSION')
  await rejectsCode(c.change('s1', null), 'E_SWITCH_INVALID')
  await rejectsCode(c.change('s1', { scope: 'session', action: 'disable', plugin: 'plan-author', extra: true }), 'E_SWITCH_INVALID')
  await rejectsCode(c.change('s1', { scope: 'global', action: 'disable', plugin: 'plan-author' }), 'E_SWITCH_INVALID')
  await rejectsCode(c.change('s1', { scope: 'session', action: 'toggle', plugin: 'plan-author' }), 'E_SWITCH_INVALID')
  await rejectsCode(c.change('s1', { scope: 'session', action: 'disable', plugin: 'nope' }), 'E_SWITCH_UNKNOWN_PLUGIN')
  await rejectsCode(c.change('s1', { scope: 'session', action: 'disable' }), 'E_SWITCH_UNKNOWN_PLUGIN')
  await rejectsCode(c.change('s1', { scope: 'session', action: 'enable', plugin: 'kaggle-context' }), 'E_SWITCH_NOT_INSTALLED')
  assert.equal(c.enabled('plan-author', 's1'), true)
})
