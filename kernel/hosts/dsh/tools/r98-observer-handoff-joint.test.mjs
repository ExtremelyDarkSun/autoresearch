// GENERATED-BY: DSH 集成子会话（r98-third-integration，2026-12-10 +08:00，`Get-Date` 实测）
// PURPOSE: r98 第三批联合链路的离线回归——**真实生成器输出配置** → **真实 goal-observer 插件**
//          （真 continuable 包装/真池 + 假 SDK/假模型输出，允许）→ **真实 goalObserver.questionHandoffApi /
//          notifyQuestion**（不是假 notifyQuestion）→ **真实 question-handoff 薄桥**（真实 agent/pre-step
//          来源记录；request 原生 payload 无 source）→ **固定 topicBinding 只读服务**（真 reader
//          kernel/hosts/dsh/tools/topic-binding.mjs + 临时合成 SQLite）。
// 允许：假 SDK、假模型输出、临时 SQLite、临时 identity/profile 根。
// 禁止：真实模型、真实 GUI/宿主 profile、真实 ws/真实专题库/真实 DSH session 日志。
// 边界：⛔ 不代表真实 Cordis 装载 / 真实 SDK / 真实宿主 / 真实专题库；只证明代码级接线在同一个假宿主里成立。
//       本文件是 r98 唯一新增测试；不改任何产品文件。
//
// 已知跨 lane 缺口与 r104 修复（⛔ 不掩盖、不弱化 B/C）：
//   ① 【r104 已修，A 由诊断断言升级为修复验收】gen-profile-patch.mjs 的 buildObserver 原来丢 identityPath /
//     profileDir / maxTurns / maxHistoryChars / rootSessionIds / disarmOnDispose 六项（observer-core 的
//     normalizeSettings 接受这 6 项），导致没有 profileDir 或 DSH_PROFILE_DIR 时默认 continuable 每轮只给一条
//     「续接不可用（no-identity-path）」诊断、0 次模型调用。现在 buildObserver 六项显式透传，并在
//     mode=continuable 且没给 identityPath 时默认写 `<workspace>/.autoresearch/goal-observer/identity.json`
//     （项目隔离根；⛔ 不落共享 profile、⛔ 不靠 cwd/祖先/DSH_PROFILE_DIR 兜底）。
//   ② 【r104 已修】prepare_new_machine.py 生成的 goal-observer 条目现在带显式 identityPath（并可选透传
//     profileDir）；README §9 的措辞同步纠正。
//   仍保留的边界：B/C 夹具依旧**显式补** identityPath/profileDir（profile 根是部署方必须另行给出的输入，
//   生成器不编造）；⛔ 不改产品代码来掩盖缺口，也不回退 stateless。
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  apply as applyObserver,
  __setObserverClock,
  __setObserverContinuationFactory,
  __setObserverSpawn,
} from '../plugins/goal-observer/index.mjs'
import { createObserverContinuation } from '../plugins/goal-observer/observer-continuation.mjs'
import { makeHost } from '../plugins/goal-observer/test-continuation-host.mjs'
import { SIM_NOW } from '../plugins/goal-observer/test-sim-host.mjs'
import { apply as applyBridge } from '../plugins/question-handoff/index.js'
import { apply as applyTopicBinding } from '../plugins/topic-binding/index.mjs'
import { REPO_ROOT } from './topic-binding.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GENERATOR = path.join(HERE, 'gen-profile-patch.mjs')
const GOAL_OBSERVER_ENTRY = path.join(REPO_ROOT, 'kernel/hosts/dsh/plugins/goal-observer/index.mjs')
const QUESTION_HANDOFF_ENTRY = path.join(REPO_ROOT, 'kernel/hosts/dsh/plugins/question-handoff/index.js')
const TOPIC_BINDING_ENTRY = path.join(REPO_ROOT, 'kernel/hosts/dsh/plugins/topic-binding/index.mjs')

const ROOTS = []
function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), 'r98-joint-'))
  ROOTS.push(dir)
  return dir
}
after(() => {
  for (const dir of ROOTS.splice(0)) {
    assert.ok(path.isAbsolute(dir), '临时根必须是绝对路径')
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(tmpdir()), '只删本测试在系统临时目录下建的目录')
    assert.ok(path.basename(dir).startsWith('r98-joint-'), '只删本测试新建的目录')
    rmSync(dir, { recursive: true, force: true })
  }
})

// ── 显式 Python 发现（与 topic-binding.test.mjs 同口径；失败即 fail，⛔ 不 skip） ────────────
function discoverPython() {
  const candidates = []
  const override = process.env.AUTORESEARCH_TEST_PYTHON
  if (override) candidates.push({ bin: override, argv: ['-c', 'import sys;print(sys.executable)'], source: 'env:AUTORESEARCH_TEST_PYTHON' })
  else {
    candidates.push({ bin: 'python', argv: ['-c', 'import sys;print(sys.executable)'], source: 'PATH:python' })
    candidates.push({ bin: 'py', argv: ['-3', '-c', 'import sys;print(sys.executable)'], source: 'PATH:py -3' })
  }
  const attempts = []
  for (const candidate of candidates) {
    if (override && !path.isAbsolute(candidate.bin)) {
      attempts.push({ source: candidate.source, error: 'AUTORESEARCH_TEST_PYTHON 不是绝对路径' })
      continue
    }
    const found = spawnSync(candidate.bin, candidate.argv, { encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 })
    attempts.push({ source: candidate.source, status: found.status })
    if (found.status !== 0) continue
    const executable = String(found.stdout ?? '').trim().split(/\r?\n/).filter(Boolean).at(-1) ?? ''
    if (!path.isAbsolute(executable) || !existsSync(executable) || !statSync(executable).isFile()) continue
    return { executable, source: candidate.source, attempts }
  }
  throw new Error(`无法发现显式 Python 解释器（失败即 fail）：${JSON.stringify(attempts)}`)
}

const PYTHON = discoverPython()

// ── 临时真实 SQLite：用公共 Store/Topics 建 schema 与「当前会话有效绑定」行 ─────────────────
// ⚠️ 与 topic-binding.test.mjs 同形：合成库 + 显式临时根；`open_session` 的准入三项只在本夹具进程内替身，
//    ⛔ 生产无开关，⛔ 跑通不等于准入通过（准入由 tests/test_topic_admission_entry.py 覆盖）。
const FIXTURE_SCRIPT = String.raw`
import json
import sys
from pathlib import Path
from unittest import mock

repo = Path(sys.argv[1])
workspace = Path(sys.argv[2])
database = Path(sys.argv[3])
session_id = sys.argv[4]
topic_id = sys.argv[5]

sys.path.insert(0, str(repo))
from kernel.autoresearch.runtime import topics as topics_module
from kernel.autoresearch.runtime.store import Store
from kernel.autoresearch.runtime.topics import Topics

database.parent.mkdir(parents=True, exist_ok=True)
patchers = [
    mock.patch.object(topics_module, 'prepare_admission', return_value=object()),
    mock.patch.object(topics_module, 'check_decision', return_value=None),
    mock.patch.object(topics_module, 'admission_record', return_value={}),
]
for patcher in patchers:
    patcher.start()
try:
    topics = Topics(Store(database), workspace_root=str(workspace))
    created = topics.create_topic(topic_id, title='r98 合成专题')
    topics.configure_workspace(topic_id, created['version'], absolute_path=str(workspace / 'wt'), branch='b-r98')
    topics.open_session(topic_id, session_id, expected_generation=0)
finally:
    for patcher in reversed(patchers):
        patcher.stop()
print(json.dumps({'ok': True, 'database': str(database), 'topic': topic_id, 'session': session_id}))
`

function buildBindingFixture({ workspace, database, sessionId, topicId }) {
  const script = path.join(path.dirname(database), 'make-binding-fixture.py')
  writeFileSync(script, `# r98 合成夹具（⛔ 非真实专题库）\n${FIXTURE_SCRIPT}`, 'utf8')
  const run = spawnSync(PYTHON.executable, ['-X', 'utf8', '-B', script, REPO_ROOT, workspace, database, sessionId, topicId], {
    cwd: REPO_ROOT, encoding: 'utf8', shell: false, windowsHide: true, timeout: 60000,
  })
  assert.equal(run.status, 0, `合成绑定夹具失败：stdout=${run.stdout} stderr=${run.stderr}`)
  const summary = JSON.parse(String(run.stdout).trim())
  assert.equal(summary.ok, true, run.stdout)
  return summary
}

// ── 真实生成器：跑 CLI，产出 YAML，再解析出各插件 config 块（只解析生成器自己的极小 YAML 形状） ──
function runGenerator(deployment) {
  const root = tempRoot()
  const deploymentPath = path.join(root, 'deployment.json')
  writeFileSync(deploymentPath, `${JSON.stringify(deployment, null, 2)}\n`, 'utf8')
  const run = spawnSync(process.execPath, [GENERATOR, '--deployment', deploymentPath], {
    cwd: REPO_ROOT, encoding: 'utf8', shell: false, windowsHide: true, timeout: 120000,
  })
  assert.equal(run.status, 0, `生成器必须成功（真实 CLI）：stdout=${run.stdout} stderr=${run.stderr}`)
  return { yaml: String(run.stdout), deploymentPath }
}

function unquoteScalar(raw) {
  const text = raw.trim()
  if (text === '[]') return []
  if (text === '{}') return {}
  if (text === 'true') return true
  if (text === 'false') return false
  if (text === 'null') return null
  if (/^-?\d+$/.test(text)) return Number(text)
  if (text.startsWith("'") && text.endsWith("'") && text.length >= 2) return text.slice(1, -1).replace(/''/g, "'")
  if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) return JSON.parse(text)
  return text
}

/** 生成器 yaml() 的对应解析器：只支持它自己会写出的 mapping / 标量数组 / 嵌套对象。 */
function parseMapping(lines) {
  let index = 0
  const indentOf = line => line.length - line.trimStart().length
  function readBlock(indent) {
    const out = {}
    while (index < lines.length) {
      const line = lines[index]
      if (!line.trim()) { index++; continue }
      const lead = indentOf(line)
      if (lead < indent) break
      if (lead > indent) throw new Error(`生成器 YAML 缩进异常：${JSON.stringify(line)}`)
      const body = line.slice(indent)
      const colon = body.indexOf(': ')
      if (colon === -1) {
        if (!body.endsWith(':')) throw new Error(`无法解析生成器 YAML 行：${JSON.stringify(line)}`)
        const key = body.slice(0, -1).trim()
        index++
        const next = lines[index]
        if (next === undefined || !next.trim() || indentOf(next) <= indent) { out[key] = {}; continue }
        const childIndent = indentOf(next)
        if (next.trimStart().startsWith('- ')) {
          const list = []
          while (index < lines.length) {
            const item = lines[index]
            if (!item.trim()) { index++; continue }
            if (indentOf(item) !== childIndent || !item.trimStart().startsWith('- ')) break
            list.push(unquoteScalar(item.trimStart().slice(2)))
            index++
          }
          out[key] = list
        } else {
          out[key] = readBlock(childIndent)
        }
        continue
      }
      out[body.slice(0, colon).trim()] = unquoteScalar(body.slice(colon + 2))
      index++
    }
    return out
  }
  return readBlock(0)
}

function parseGeneratedConfigs(yamlText) {
  const lines = yamlText.split(/\r?\n/)
  const blocks = {}
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '- insert:') continue
    const idMatch = /^ {4}- id: (.+)$/.exec(lines[i + 1] ?? '')
    if (!idMatch) throw new Error(`生成器 YAML 缺 id 行：${JSON.stringify(lines[i + 1])}`)
    const id = idMatch[1].trim()
    let configLines = []
    let j = i + 2
    for (; j < lines.length; j++) {
      const line = lines[j]
      if (line === '- insert:' || /^ {4}- id: /.test(line)) break
      if (/^ {6}config:$/.test(line)) {
        const collected = []
        let k = j + 1
        for (; k < lines.length; k++) {
          const inner = lines[k]
          if (inner === '- insert:' || /^ {4}- id: /.test(inner)) break
          if (inner.trim() === '') continue
          if (!inner.startsWith('        ')) break
          collected.push(inner.slice(8))
        }
        configLines = collected
        j = k - 1
        break
      }
    }
    blocks[id] = parseMapping(configLines)
    i = j
  }
  return blocks
}

// ── 假宿主 + 真包装/真池（假 SDK） + 真桥 + 真 binding 服务 ───────────────────────────────
function buildChain({ workspace, sessionId, objective }) {
  const host = makeHost()
  const logs = []
  host.ctx.logger = {
    info: (message) => { logs.push(['info', String(message)]) },
    warn: (message) => { logs.push(['warn', String(message)]) },
    debug: (message) => { logs.push(['debug', String(message)]) },
  }
  const goalState = {
    id: 'goal-r98', revision: 1, objective, phase: 'active', activation: 'armed',
    roundsStarted: 1, maxGoalRounds: 8,
  }
  const goalCalls = { get: 0, complete: [], pause: [], block: [], disarm: [] }
  host.ctx.goals = {
    get(agent) {
      goalCalls.get++
      if (host.agents.get(agent?.id) !== agent) throw new Error('agent is not live')
      return { ...goalState }
    },
    complete(agent, ref) { goalCalls.complete.push({ id: ref?.id, revision: ref?.revision }); throw new Error('测试不完成') },
    pause() { goalCalls.pause.push(1); throw new Error('观察侧不得 pause') },
    block() { goalCalls.block.push(1); throw new Error('观察侧不得 block') },
    disarm(agent) {
      goalCalls.disarm.push(agent?.id)
      goalState.activation = 'disarmed'
      return { ...goalState }
    },
  }
  const llmCalls = []
  host.ctx.llm = {
    stream(params) {
      llmCalls.push(params)
      return (async function* () { yield { type: 'finish', reason: { kind: 'stop' } } })()
    },
  }
  const provided = {}
  const receipts = []
  const cleanups = []
  host.ctx.provide = (name, value) => {
    // 只记录回执；notifyQuestion 仍是**真实 provider**，⛔ 不替换实现。
    if (name === 'goalObserver') {
      provided[name] = {
        ...value,
        notifyQuestion: async (agent, payload) => {
          const receipt = await value.notifyQuestion(agent, payload)
          receipts.push(receipt)
          return receipt
        },
      }
      return
    }
    provided[name] = value
  }
  host.ctx.effect = (callback) => { cleanups.push(callback()) }
  host.ctx.get = (name) => {
    if (name === 'agents') return host.ctx.agents
    if (name === 'goals') return host.ctx.goals
    if (name === 'sessions') return { get: (id) => host.sessions.get(id) }
    if (name === 'frameworkRepair') return undefined
    // topicBinding 由真实 provider 插件 provide（固定服务名），这里只按名字取。
    return provided[name]
  }
  host.ctx.agents.roots = () => [...host.agents.values()]
  host.ctx.agents.list = () => [...host.agents.values()]

  const parentEvents = []
  const appended = []
  const followups = []
  const parent = {
    id: sessionId,
    options: { provider: 'fake-p', model: 'fake-m' },
    session: {
      id: sessionId,
      header: { id: sessionId, cwd: workspace },
      events: parentEvents,
      snapshotEvents: () => parentEvents,
      requestHeader: () => ({ config: { provider: 'fake-p', model: 'fake-m' } }),
      append(type, data) {
        const event = { type, data, seq: parentEvents.length + 1 }
        parentEvents.push(event)
        appended.push(event)
        return event
      },
    },
    followup(message) { followups.push(message) },
    inbox: {
      nextStep: [],
      nextTurn: [],
      prepend(bucket, message) {
        const list = bucket === 'next-turn' ? this.nextTurn : this.nextStep
        if (!list.some((candidate) => candidate.id === message.id)) list.unshift(message)
      },
    },
  }
  host.agents.set(parent.id, parent)

  const preSteps = []
  const questionHooks = []
  const originalOn = host.ctx.on
  host.ctx.on = (event, handler, options) => {
    if (event === 'agent/pre-step') preSteps.push(handler)
    if (event === 'user-questions/request') questionHooks.push(handler)
    return originalOn(event, handler, options)
  }

  // 假 SDK 的「模型输出」：默认是观察者判定 JSON；提问转交轮用测试预先放好的 ACK JSON。
  let pendingSay = null
  let nonce = 0
  const starts = []
  const sends = []
  const originalStart = host.ctx.subagents.startContinuable
  const originalSend = host.ctx.subagents.sendMessage
  host.ctx.subagents.startContinuable = async (request) => {
    const child = await originalStart(request)
    starts.push({ childId: request?.childId })
    child.say(pendingSay ?? JSON.stringify({ action: 'continue', instruction: `r98 本轮指令 ${++nonce}`, evidence: `假SDK当轮输出 ${nonce}` }))
    pendingSay = null
    return child
  }
  host.ctx.subagents.sendMessage = async (agent, childId, content, options) => {
    const child = await originalSend(agent, childId, content, options)
    sends.push({ childId })
    child.say(pendingSay ?? JSON.stringify({ action: 'continue', instruction: `r98 本轮指令 ${++nonce}`, evidence: `假SDK当轮输出 ${nonce}` }))
    pendingSay = null
    return child
  }

  function dispatchPreStep(messages, signal = new AbortController().signal) {
    const chain = [...preSteps]
    let index = -1
    const next = async () => {
      index++
      const hook = chain[index]
      if (!hook) return { kind: 'enter', messages: [...messages] }
      return hook({ agent: parent, messages, signal }, next)
    }
    return next()
  }
  function goalRoundMessage(round) {
    return {
      id: `m-goal-${round}`,
      role: 'user',
      source: { kind: 'goal', goalId: goalState.id, revision: goalState.revision, round },
      content: [{ type: 'text', text: `<goal_round>第 ${round} 轮</goal_round>` }],
    }
  }
  function userMessage(text = '继续') {
    return { id: `m-user-${++nonce}`, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] }
  }
  function contextMessage() {
    return { id: 'm-ctx', role: 'user', source: { kind: 'runtime-context' }, content: [{ type: 'text', text: '上下文' }] }
  }
  function setGoal(patch) { Object.assign(goalState, patch); return { ...goalState } }

  return {
    host, parent, goalState, goalCalls, llmCalls, provided, receipts, cleanups, preSteps, questionHooks,
    starts, sends, appended, followups, dispatchPreStep, goalRoundMessage, userMessage, contextMessage, setGoal,
    setPendingSay(text) { pendingSay = text },
    logs,
  }
}

function installRealWrapper(chain, identityFile) {
  __setObserverContinuationFactory(async ({ ctx, config, identityFile: file, profileDir }) => {
    assert.equal(ctx, chain.host.ctx, '入口必须用真宿主 ctx 建真包装')
    assert.equal(file, identityFile, '入口传的 identityFile 必须与夹具一致')
    assert.equal(typeof profileDir, 'string', '入口必须把 profileDir 传到包装工厂')
    const real = await createObserverContinuation({
      ctx,
      sdk: chain.host.sdk,
      identityFile,
      maxTurns: config.maxTurns,
      maxHistoryChars: config.maxHistoryChars,
      objectivePrefix: config.objectivePrefix,
    })
    return real
  })
}

function emitNotifierReceipt(child, messageId = 'om_r98') {
  const inner = JSON.stringify({ ok: true, data: { message_id: messageId } })
  child.stdout.emit('data', Buffer.from(JSON.stringify({ mode: 'commit', sent: true, returncode: 0, stdout: inner }), 'utf8'))
  child.emit('close', 0)
}

function installFakeNotifier(sink, { hold = false } = {}) {
  __setObserverSpawn((file, argv, options) => {
    const record = { file, argv, options }
    const child = new EventEmitter()
    child.stdout = new EventEmitter()
    child.stderr = new EventEmitter()
    child.stdout.unref = () => {}
    child.stderr.unref = () => {}
    child.unref = () => {}
    record.child = child
    sink.push(record)
    if (!hold) setImmediate(() => emitNotifierReceipt(child))
    return child
  })
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function until(check, label, limit = 5000) {
  const started = Date.now()
  while (Date.now() - started < limit) {
    if (check()) return
    await sleep(5)
  }
  throw new Error(`等待超时：${label}`)
}

/** 同平台路径比较口径（Windows 忽略分隔符与大小写）；只用于断言，不参与生成。 */
const normalizePath = value => (process.platform === 'win32'
  ? String(value).replaceAll('\\', '/').toLowerCase()
  : String(value))

/** 目录列项（不存在就返回空）：只用于断言「profile 根没被写」。 */
function readdirSafe(dir) {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

const QUESTIONS = [
  { id: 'q1', question: '选哪个方案？', header: '选择', multiSelect: false, options: [{ label: 'A（Recommended）', description: '快' }, { label: 'B', description: '稳' }] },
  { id: 'q2', question: '还要一起做哪些？', multiSelect: true, options: [{ label: 'x', description: '先做 x' }, { label: 'y', description: '再做 y' }] },
]
const ackFor = requestId => JSON.stringify({ received: { requestId, questionIds: QUESTIONS.map((item) => item.id), count: QUESTIONS.length } })

const sqliteSidecars = databasePath => [databasePath, `${databasePath}-wal`, `${databasePath}-shm`]
function removeDatabaseFiles(databasePath) {
  for (const file of sqliteSidecars(databasePath)) rmSync(file, { force: true })
}

function deploymentFor({ workspace, databasePath, identityAware }) {
  const notifierExe = path.join(workspace, 'fake-notifier.exe')
  return {
    workspace: workspace.replaceAll('\\', '/'),
    plugins: {
      'goal-observer': {
        enabled: true,
        pluginPath: GOAL_OBSERVER_ENTRY,
        objectivePrefix: '[观察者]',
        timeoutMs: 30000,
        maxTokens: 16000,
        contextChars: 24000,
        questionHandoff: { enabled: true, workspaceRoot: workspace.replaceAll('\\', '/'), bindingService: 'topicBinding' },
        notification: { enabled: true, command: [notifierExe.replaceAll('\\', '/')], throttleMs: 0 },
        ...(identityAware ? { identityPath: path.join(workspace, 'goal-observer/identity.json').replaceAll('\\', '/') } : {}),
      },
      'question-handoff': {
        enabled: true,
        pluginPath: QUESTION_HANDOFF_ENTRY,
        projects: [workspace.replaceAll('\\', '/')],
        bindingService: 'topicBinding',
        bindingTimeoutMs: 5000,
      },
      'topic-binding': {
        enabled: true,
        pluginPath: TOPIC_BINDING_ENTRY,
        workspaceRoot: workspace.replaceAll('\\', '/'),
        databasePath: databasePath.replaceAll('\\', '/'),
        pythonExecutable: PYTHON.executable.replaceAll('\\', '/'),
      },
    },
  }
}

test.beforeEach(() => {
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
  __setObserverContinuationFactory(null)
})
test.afterEach(() => {
  __setObserverContinuationFactory(null)
  __setObserverSpawn(null)
  __setObserverClock(() => SIM_NOW)
})

test('A 修复验收：真实生成器默认身份根（项目隔离）+ 显式 profileDir ⇒ 真 observer/真池一次模型替身调用、identity.json 落在预期 scope、无 DSH_PROFILE_DIR 也跑通', async () => {
  const root = tempRoot()
  const workspace = path.join(root, 'ws')
  mkdirSync(workspace, { recursive: true })
  // 部署方显式给出的 profile 根（本用例里是临时目录替身；⛔ 不是本人/共享 profile，也不存在真实 SDK）。
  const profileDir = path.join(root, 'deploy-profile')
  mkdirSync(profileDir, { recursive: true })
  const expectedIdentity = path.join(workspace, '.autoresearch', 'goal-observer', 'identity.json')

  // ── ① 真实 CLI：默认 continuable 配置必须自带项目隔离身份根；profileDir 显式透传。────────────
  const { yaml } = runGenerator({
    workspace: workspace.replaceAll('\\', '/'),
    plugins: {
      'goal-observer': {
        enabled: true,
        pluginPath: GOAL_OBSERVER_ENTRY,
        profileDir: profileDir.replaceAll('\\', '/'),
      },
    },
  })
  const configs = parseGeneratedConfigs(yaml)
  const observer = configs['goal-observer']
  assert.equal(observer.enabled, true)
  assert.equal(observer.mode, 'continuable')
  // 默认身份根：绝对、落在 workspace 的项目隔离状态根下（⛔ 不是 cwd / 任意祖先 / 共享 profile）。
  assert.equal(typeof observer.identityPath, 'string', '默认 continuable 必须写出 identityPath')
  assert.equal(path.isAbsolute(observer.identityPath), true, '身份根必须是绝对路径')
  assert.equal(normalizePath(observer.identityPath), normalizePath(expectedIdentity),
    '默认身份根必须是 <workspace>/.autoresearch/goal-observer/identity.json')
  assert.equal(normalizePath(observer.identityPath).startsWith(`${normalizePath(workspace)}/.autoresearch/`), true,
    '身份根必须被 workspace 的 .autoresearch 状态根约束')
  assert.equal(normalizePath(observer.identityPath).includes(normalizePath(profileDir)), false,
    '⛔ 默认身份文件不得落进 profile 根（共享原 profile 不写）')
  // 显式参数逐字段保留：profileDir 原样出现在生成结果里。
  assert.equal(normalizePath(observer.profileDir), normalizePath(profileDir))
  assert.match(yaml, /^\s*profileDir: '/m)
  // 默认口径未被测试打开：observeOnly / questionHandoff 仍不写（出厂关闭），notification 仍关闭。
  assert.equal(Object.hasOwn(observer, 'observeOnly'), false, 'observeOnly 省略口径不变（⛔ 生成器不替用户打开）')
  assert.equal(Object.hasOwn(observer, 'questionHandoff'), false, 'questionHandoff 省略口径不变（出厂关闭）')
  assert.equal(observer.notification.enabled, false, 'notification 默认仍关闭')

  // ── ② 真链路：删掉 DSH_PROFILE_DIR（不靠环境变量兜底），只按生成器输出 apply。──────────────
  const saved = process.env.DSH_PROFILE_DIR
  delete process.env.DSH_PROFILE_DIR
  try {
    const chain = buildChain({ workspace, sessionId: 'session-main', objective: '[观察者] 专题：alpha。目标：r104 身份根修复' })
    installFakeNotifier([])
    // 真包装：断言入口把**生成器写出的那个身份文件**传给包装（不是夹具另编的路径）。
    installRealWrapper(chain, observer.identityPath)
    applyObserver(chain.host.ctx, observer)
    const result = await chain.dispatchPreStep([chain.goalRoundMessage(2)])

    assert.equal(result.kind, 'enter', '原生 goal 轮必须照常继续（fail-open）')
    assert.equal(chain.llmCalls.length, 0, '默认 continuable 不得回退无状态直调（0 次 ctx.llm.stream）')
    assert.equal(chain.starts.length, 1, '有身份根时必须真 start 一个 child（真池，不是 stateless 直调）')
    const childId = chain.starts[0].childId
    const diagnosis = chain.appended.filter(event => event.type === 'user/message' && event.data?.source?.kind === 'goal-observer-error')
    assert.equal(diagnosis.length, 0, `不得再出现 no-identity-path 诊断：${JSON.stringify(diagnosis)}`)
    const injected = result.messages.at(-1)
    assert.equal(injected.source.kind, 'goal-observer', '当轮必须注入真观察者指令（不是 error 诊断）')
    assert.equal(injected.source.mode, 'continuable')
    assert.equal(injected.source.observerSession, childId, '来源必须带真池返回的 childId')
    // 一次模型替身调用：假 SDK 的当轮输出确实被吃进观察者消息（⛔ 不假称真实模型）。
    assert.match(injected.content[0].text, /r98 本轮指令 1/, '假 SDK 当轮输出必须真的进消息（恰好一次调用）')

    // ── ③ identity.json 落在生成器输出的 scope（不是别处），并记下真实 childId。───────────────
    assert.ok(existsSync(observer.identityPath), `identity.json 必须落在生成器写出的位置：${observer.identityPath}`)
    assert.equal(normalizePath(observer.identityPath), normalizePath(expectedIdentity))
    assert.equal(path.dirname(observer.identityPath).replaceAll('\\', '/').endsWith('/.autoresearch/goal-observer'), true)
    const savedIdentity = JSON.parse(readFileSync(observer.identityPath, 'utf8'))
    assert.ok(JSON.stringify(savedIdentity).includes(childId), 'identity.json 必须记下真池返回的 childId')
    // ⛔ 没有把身份/状态写进 profile 根（共享原 profile 不实际写）。
    assert.equal(existsSync(path.join(profileDir, 'goal-observer')), false, '⛔ 身份目录不得出现在 profile 根下')
    assert.deepEqual(readdirSafe(profileDir), [], 'profile 根必须保持为空（只读解析，不写产物）')
  } finally {
    if (saved === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = saved
  }
})

test('B 真链：生成器配置 + 真池/真 questionHandoffApi + 真薄桥 + 真 topicBinding（送一次、答案原样、settle 一次、不阻断 GUI）', async () => {
  const root = tempRoot()
  const workspace = path.join(root, 'ws')
  mkdirSync(path.join(workspace, '.autoresearch'), { recursive: true })
  const databasePath = path.join(workspace, '.autoresearch', 'runtime.sqlite3')
  const identityPath = path.join(root, 'identity.json')
  const sessionId = 'session-main'

  buildBindingFixture({ workspace, database: databasePath, sessionId, topicId: 'alpha' })

  const { yaml } = runGenerator(deploymentFor({ workspace, databasePath, identityAware: false }))
  const configs = parseGeneratedConfigs(yaml)
  // 夹具显式补部署方必须另行给出的身份根（生成器不产出；见测试 A 的缺口实证）。
  const observerConfig = { ...configs['goal-observer'], identityPath, profileDir: root }

  const chain = buildChain({ workspace, sessionId, objective: '[观察者] 专题：alpha。目标：r98 真链' })
  const notifications = []
  // 通知保持悬挂，先让 GUI 答复：验证「答复先到 ⇒ settle 生效、迟到回执不改写」。
  installFakeNotifier(notifications, { hold: true })
  installRealWrapper(chain, identityPath)

  applyBridge(chain.host.ctx, configs['question-handoff'])
  applyTopicBinding(chain.host.ctx, configs['topic-binding'])
  applyObserver(chain.host.ctx, observerConfig)
  assert.equal(typeof chain.provided.topicBinding?.boundTopics, 'function', '固定 topicBinding 服务必须由真 provider 注册')
  assert.equal(Object.isFrozen(chain.provided.topicBinding), true, '绑定服务必须冻结（只含 boundTopics）')

  // ① 真 pre-step 的普通观察轮：真包装/真池建出该专题的 child。
  const goalRound = await chain.dispatchPreStep([chain.goalRoundMessage(2)])
  assert.equal(goalRound.kind, 'enter')
  assert.equal(chain.llmCalls.length, 0, '默认 continuable 不得直调 ctx.llm.stream')
  assert.equal(chain.starts.length, 1, '首轮必须真 start 一个 child')
  const childId = chain.starts[0].childId
  const injected = goalRound.messages.at(-1)
  assert.equal(injected.source.kind, 'goal-observer')
  assert.equal(injected.source.mode, 'continuable')
  assert.equal(injected.source.observerSession, childId)

  // ② 真人轮次：桥的 agent/pre-step 记录 source.kind=user（request 原生 payload 没有 source）。
  await chain.dispatchPreStep([chain.userMessage()])

  // ③ 提问事件：真实薄桥 → 真实 goalObserver.notifyQuestion → 真池严格续接同一 child → 假 SDK ACK → 真 notifier。
  const answer = { answers: [{ id: 'q1', selected: ['B'] }, { id: 'q2', selected: ['x'] }] }
  const answerBox = {}
  answerBox.promise = new Promise((resolve, reject) => { answerBox.resolve = resolve; answerBox.reject = reject })
  const request = { wait: { callId: 'r98-call-1' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  assert.equal(Object.hasOwn(request, 'source'), false, '真实 request payload 没有 source 字段')
  chain.setPendingSay(ackFor('r98-call-1'))

  let nextCalls = 0
  const returned = chain.questionHooks.at(-1)(request, () => { nextCalls++; return answerBox.promise })
  assert.equal(nextCalls, 0, '绑定是异步只读服务：桥先做有界读取，之后才 next()')
  assert.equal(chain.receipts.length, 0, 'next() 之前桥还没有开始转交')
  await until(() => nextCalls === 1, '绑定读取后 GUI 原路 next()')
  assert.equal(chain.sends.length, 0, 'next() 时观察者回合还没开始（GUI 不等模型）')

  await until(() => notifications.length === 1, '观察者通知（真 notifier 回执）')
  assert.equal(chain.receipts.length, 1, '必须拿到真实 notifyQuestion 回执')
  const receipt = chain.receipts[0]
  assert.equal(receipt.ok, true)
  assert.equal(receipt.topicId, 'alpha')
  assert.equal(receipt.childId, childId, '必须转交给同一专题的原 child，不新建')
  assert.equal(chain.sends.length, 1, '只发一次（同一 child 的 sendMessage）')

  // 通知正文必须带完整问题与全部选项（原文，不改写）。
  const notifyArgv = notifications[0].argv
  const notifyText = notifyArgv.at(-1)
  assert.match(notifyText, /选哪个方案？/)
  assert.match(notifyText, /A（Recommended）.*快/)
  assert.match(notifyText, /B.*稳/)
  assert.match(notifyText, /x.*先做 x/)
  assert.match(notifyText, /y.*再做 y/)
  assert.match(notifyText, /请回到 GUI/)
  assert.match(notifyText, /待真人回答/)
  assert.match(notifyText, /不代表真人已答/)

  // ④ 真人答复先到（通知已 spawn、回执未确认）：settle 必须生效且答案原样。
  answerBox.resolve(answer)
  assert.equal(await returned, answer, 'GUI 必须拿到原样答案对象')
  assert.deepEqual(await receipt.settled, { status: 'answered', ok: true })
  assert.equal(receipt.state, 'answered', '答复先到 ⇒ 回执 settle 成 answered')
  assert.equal(receipt.answer, answer, 'settle 的答案必须是原对象（未复制、未改写）')
  // 迟到的发送确认只如实记录「已尝试发送」，⛔ 不改写成 notified/已答。
  emitNotifierReceipt(notifications[0].child)
  await sleep(200)
  assert.equal(receipt.status(), 'answered', '迟到回执不得覆盖 answered')
  assert.equal(receipt.sendAttempted, true)
  assert.equal(chain.sends.length, 1, '答案只送一次，不得再起第二轮')
  assert.equal(notifications.length, 1)

  // ⑤ 同一 callId 重放：不重复转交、不重复通知。
  const replayBox = {}
  replayBox.promise = new Promise(resolve => { replayBox.resolve = resolve })
  const replayRequest = { wait: { callId: 'r98-call-1' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  const replayed = chain.questionHooks.at(-1)(replayRequest, () => replayBox.promise)
  await sleep(100)
  assert.equal(notifications.length, 1, '同一 callId 不得二次通知')
  assert.equal(chain.receipts.length, 1, '同一 callId 必须复用同一回执，不新建')
  const replayAnswer = { answers: [{ id: 'q1', selected: ['A'] }] }
  replayBox.resolve(replayAnswer)
  assert.equal(await replayed, replayAnswer, '重放的 GUI 答案仍原样返回')

  // ⑥ 非真人轮次（source.kind=runtime-context）：静默跳过、不通知、不反馈。
  await chain.dispatchPreStep([chain.contextMessage()])
  const skipBox = {}
  skipBox.promise = new Promise(resolve => { skipBox.resolve = resolve })
  const skipRequest = { wait: { callId: 'r98-call-2' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  const skipped = chain.questionHooks.at(-1)(skipRequest, () => skipBox.promise)
  await sleep(100)
  assert.equal(chain.receipts.length, 1, '非真人轮次的提问不得转交')
  assert.equal(notifications.length, 1)
  assert.equal(chain.followups.length, 0, '非真人轮次静默跳过，不打扰主 agent')
  skipBox.resolve({ answers: [] })
  await skipped
})

test('C 真链失败分类：未绑定静默、读库失败明确（不派修）且都不阻断 GUI；取消走真实 cancel', async () => {
  const root = tempRoot()
  const workspace = path.join(root, 'ws')
  mkdirSync(path.join(workspace, '.autoresearch'), { recursive: true })
  const databasePath = path.join(workspace, '.autoresearch', 'runtime.sqlite3')
  const identityPath = path.join(root, 'identity.json')
  const sessionId = 'session-main'

  // 合成库只把 topic 绑到**别的会话**：session-main 读得到库，但没有绑定行。
  buildBindingFixture({ workspace, database: databasePath, sessionId: 'session-other', topicId: 'alpha' })

  const { yaml } = runGenerator(deploymentFor({ workspace, databasePath, identityAware: false }))
  const configs = parseGeneratedConfigs(yaml)
  const observerConfig = { ...configs['goal-observer'], identityPath, profileDir: root }

  const chain = buildChain({ workspace, sessionId, objective: '[观察者] 专题：alpha。目标：r98 失败分类' })
  const notifications = []
  installFakeNotifier(notifications, { hold: true })
  installRealWrapper(chain, identityPath)

  applyBridge(chain.host.ctx, configs['question-handoff'])
  applyTopicBinding(chain.host.ctx, configs['topic-binding'])
  applyObserver(chain.host.ctx, observerConfig)
  assert.equal(typeof chain.provided.topicBinding?.boundTopics, 'function', '固定 topicBinding 服务必须由真 provider 注册')
  await chain.dispatchPreStep([chain.goalRoundMessage(2)])
  assert.equal(chain.starts.length, 1)

  // ⑥a 未绑定（空行数组）：静默不转交、无反馈。
  await chain.dispatchPreStep([chain.userMessage()])
  const unboundBox = {}
  unboundBox.promise = new Promise(resolve => { unboundBox.resolve = resolve })
  const unboundRequest = { wait: { callId: 'r98-unbound' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  const unbound = chain.questionHooks.at(-1)(unboundRequest, () => unboundBox.promise)
  await sleep(300)
  assert.equal(chain.receipts.length, 0, '未绑定不应调用 notifyQuestion')
  assert.equal(chain.followups.length, 0, '未绑定是静默，不是失败反馈')
  assert.equal(notifications.length, 0)
  unboundBox.resolve({ answers: [] })
  assert.deepEqual(await unbound, { answers: [] }, '未绑定时 GUI 答案原样返回')

  // ⑥b 读库失败（库文件没了）：明确失败 + 点名步骤 + 不派修；GUI 照常。
  removeDatabaseFiles(databasePath)
  const failedBox = {}
  failedBox.promise = new Promise(resolve => { failedBox.resolve = resolve })
  const failedRequest = { wait: { callId: 'r98-read-failed' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  const failed = chain.questionHooks.at(-1)(failedRequest, () => failedBox.promise)
  await until(() => chain.followups.length === 1, '读库失败的可见反馈')
  const notice = chain.followups[0]
  assert.equal(notice.source.kind, 'question-handoff-error')
  assert.equal(notice.source.step, 'binding-read-failed')
  assert.match(notice.content[0].text, /没有自动派工/)
  assert.match(notice.content[0].text, /没有做到/)
  assert.equal(chain.receipts.length, 0, '读库失败不得当成调用观察者')
  assert.equal(notifications.length, 0)
  failedBox.resolve({ answers: [{ id: 'q1', selected: ['A'] }] })
  assert.deepEqual(await failed, { answers: [{ id: 'q1', selected: ['A'] }] })

  // ⑥c 取消：GUI 在「观察者已走到通知、回执尚未确认」时取消（ASK_CANCELLED）⇒ 桥调用真实 receipt.cancel；
  //     已发生的发送只能如实记为尝试，⛔ 不得改写成 notified / 已送达。
  buildBindingFixture({ workspace, database: databasePath, sessionId, topicId: 'alpha' })
  await chain.dispatchPreStep([chain.userMessage()])
  const cancelBox = {}
  cancelBox.promise = new Promise((resolve, reject) => { cancelBox.resolve = resolve; cancelBox.reject = reject })
  const cancelRequest = { wait: { callId: 'r98-cancel' }, questions: QUESTIONS, signal: new AbortController().signal, agent: chain.parent }
  chain.setPendingSay(ackFor('r98-cancel'))
  const cancelReturned = chain.questionHooks.at(-1)(cancelRequest, () => cancelBox.promise)
  // 立刻挂上处理器：这个 promise 会以 ASK_CANCELLED 拒绝，测试稍后才检查（避免 unhandled rejection）。
  const cancelOutcome = cancelReturned.then(value => ({ value }), error => ({ error }))
  await until(() => notifications.length === 1, '观察者真的走到通知发送（回执未确认）')
  const cancelReceipt = chain.receipts[0]
  assert.equal(cancelReceipt.ok, true)
  assert.notEqual(cancelReceipt.status(), 'notified', '回执不能先被写成已通知')
  cancelBox.reject(Object.assign(new Error('用户取消'), { code: 'ASK_CANCELLED' }))
  await until(() => cancelReceipt.state === 'cancelled', '回执被取消（不把取消当答复）')
  emitNotifierReceipt(notifications[0].child)
  await sleep(300)
  assert.equal(cancelReceipt.status(), 'cancelled', '取消后不得改写成已通知/已答')
  assert.equal(cancelReceipt.sendAttempted, true, '已发生的发送必须如实记录为「已尝试」')
  assert.deepEqual(await cancelReceipt.settled, { status: 'cancelled', ok: false, reason: 'cancelled' })
  assert.equal(chain.receipts.length, 1, '只转交一次，取消不重试')
  const cancelResult = await cancelOutcome
  assert.equal(cancelResult.error?.code, 'ASK_CANCELLED', 'GUI 取消错误必须原样上抛（不吞成答案）')
})
