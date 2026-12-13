// GENERATED-BY: DSH agent（工程验收委托，2026-12-12 +08:00）
// LAST-EDIT: 2026-12-12 r496：第9例扩展到生命周期最终分类，断言非零失败与截断标记同时保留。
// PURPOSE: 真实接线验收：用真实 question-notifier 的 createQuestionNotifier 经 node child_process.spawn
//   拉起真实 Python bridge 进程（fake backend 模块 + fake runner，只写测试标记文件），证明
//   「notifier ↔ bridge ↔ fake backend」契约闭环，并捕获真实子进程 stdout/stderr/exit code/计数。
//   ⛔ 不导入真实发送模块/真实 default_runner、不联网、不真发；文本不构成授权。
// ORIGIN: none（新文件，验收委托）
// CUMULATIVE-DELTA: r496：第9例锁住真实本地Python非零回执→notifier→lifecycle的截断标记与不批准；r469：8 条真实接线 case，新增通知卡片、一次文本回退和未知不补发；只用 fake backend。
//   跑法（仓库根，node 用已知 node 可执行文件）：
//   AR_TEST_PYTHON=<绝对 python> node --test tools/notifications/notifier-bridge.test.mjs
//   未提供 AR_TEST_PYTHON 时全部 skip 并写明理由（不猜 PATH、不硬编码机器路径）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn as nodeSpawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createQuestionNotifier } from '../../kernel/hosts/dsh/plugins/goal-observer/question-notifier.mjs'
import { createAskLifecycle } from '../../kernel/hosts/dsh/plugins/goal-observer/ask-lifecycle.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(HERE, '..', '..')
const BRIDGE = path.join(REPO_ROOT, 'tools', 'notifications', 'feishu_observer_sender.py')
const LOG_ROOT = path.join(REPO_ROOT, 'temp', 'r430-notifier-bridge')

// 刻意不是 `oc_` + 32 hex 的形态，避免测试文件命中私人通道 ID 扫描。
const CHAT = 'oc_notifier_bridge_room'
// 完整 text：首字符 `-`、引号、竖线、重定向符、脱字符、百分号、多行、中文、emoji、制表、反引号。
// ⚠️ 这里只证明 bridge 把原文逐字交给 fake builder，不宣称真实 .cmd 通道能发这些字符。
const FULL_TEXT = '- 首行："引号" | & < > ^ 100%\n第二行：中文🙂\n\t制表与 \'单引号\' 和 `反引号`'

const PYTHON = process.env.AR_TEST_PYTHON
const PYTHON_OK = typeof PYTHON === 'string'
  && path.isAbsolute(PYTHON)
  && existsSync(PYTHON)
const SKIP = PYTHON_OK
  ? false
  : 'AR_TEST_PYTHON 未提供或不是存在的绝对路径；测试不猜 PATH、不硬编码机器 python 路径'

const BACKEND_SOURCE = `\
import json
import os

CONFIG = json.loads(open(os.path.join(os.path.dirname(__file__), "config.json"), encoding="utf-8").read())
LOG = CONFIG["log"]


def _rec(kind, **fields):
    with open(LOG, "a", encoding="utf-8") as handle:
        handle.write(json.dumps(dict(kind=kind, **fields), ensure_ascii=False) + "\\n")


def build_text_argv(chat_id, markdown, text, idempotency_key):
    _rec("build", chat_id=chat_id, markdown=markdown, text=text,
         idempotency_key=idempotency_key)
    return ["fake-cli", "--chat-id", chat_id, "--text", text]


def build_card_argv(chat_id, card, idempotency_key):
    _rec("build-card", chat_id=chat_id, card=card, idempotency_key=idempotency_key)
    return ["fake-cli", "--content", json.dumps(card, ensure_ascii=False)]


def default_runner(argv):
    _rec("runner", argv=argv)
    behavior = CONFIG.get("runner", "ok")
    if behavior == "raise-systemexit":
        raise SystemExit(2)
    if behavior == "raise-error":
        raise RuntimeError("fake runner boom")
    if behavior == "invalid-inner":
        return {"returncode": 0, "stdout": '{"ok": true, "data": {}}', "stderr": ""}
    if behavior == "bad-json":
        return {"returncode": 0, "stdout": "{not json", "stderr": ""}
    return {"returncode": 0,
            "stdout": json.dumps({"ok": True, "data": {"message_id": "om_fake_wiring_0001"}}),
            "stderr": ""}


def dispatch(argv, commit, runner=None):
    _rec("dispatch", commit=bool(commit))
    if CONFIG.get("card_refused") and "--content" in argv:
        raise SystemExit("card-only preflight refusal")
    if runner is None:
        runner = default_runner
    if not commit:
        if CONFIG.get("dry_run_calls_runner"):
            try:
                runner(argv)
            except BaseException:
                if not CONFIG.get("dry_run_swallow"):
                    raise
        return {"mode": "dry-run", "sent": False, "argv": argv}
    if CONFIG.get("miss_flag") and os.environ.get("HIL_ALLOW_SEND") != "1":
        raise SystemExit("拒绝发送：缺第二把钥匙。")
    result = runner(argv)
    receipt = {"mode": "commit", "sent": True, "argv": argv, **result}
    if "payloadTruncated" in CONFIG:
        receipt["payloadTruncated"] = CONFIG["payloadTruncated"]
    return receipt
`

const CASES = new Map()

function readRecords(logPath) {
  if (!existsSync(logPath)) return []
  return readFileSync(logPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
}

function caseDir(name) {
  const dir = mkdtempSync(path.join(tmpdir(), `r430-${name}-`))
  if (!CASES.has(name)) CASES.set(name, [])
  CASES.get(name).push(dir)
  return dir
}

function writeBackend(dir, config) {
  const logPath = path.join(dir, 'calls.jsonl')
  const configPath = path.join(dir, 'config.json')
  const backendPath = path.join(dir, 'fake_backend.py')
  writeFileSync(configPath, JSON.stringify({ log: logPath, ...config }, null, 2), 'utf8')
  writeFileSync(backendPath, BACKEND_SOURCE, 'utf8')
  return { backendPath, logPath }
}

function makeSpawnWrapper(flag) {
  const calls = []
  const raw = { stdout: '', stderr: '' }
  const env = { ...process.env }
  delete env.HIL_ALLOW_SEND
  if (flag !== undefined) env.HIL_ALLOW_SEND = flag
  const spawn = (exe, argv, opts) => {
    calls.push({ exe, argv: [...argv], opts: { ...opts } })
    // 真实 child：只加环境覆盖与旁路采集，不伪造 close/stdout/receipt。
    const child = nodeSpawn(exe, argv, { ...opts, env })
    child.stdout?.on('data', (chunk) => {
      raw.stdout += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk ?? '')
    })
    child.stderr?.on('data', (chunk) => {
      raw.stderr += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk ?? '')
    })
    return child
  }
  return { calls, raw, spawn }
}

function writeCaseLog(name, payload) {
  mkdirSync(LOG_ROOT, { recursive: true })
  writeFileSync(path.join(LOG_ROOT, `${name}.json`),
    JSON.stringify(payload, null, 2) + '\n', 'utf8')
}

async function runCase(name, { text, commit, flag, config, card = false, fallback = false }) {
  const dir = caseDir(name)
  const { backendPath, logPath } = writeBackend(dir, config || {})
  const wrapper = makeSpawnWrapper(flag)
  const command = [
    PYTHON, BRIDGE,
    '--sender-script', backendPath,
    '--chat-id', CHAT,
    ...(commit ? ['--commit'] : []),
    ...(card ? ['--message-format', 'card'] : []),
    ...(fallback ? ['--fallback-text-on-unsent'] : []),
    '--', // 固定结束 prefix：完整 text（可能以 - 开头）作为最后一个 argv
  ]
  const send = createQuestionNotifier({
    command,
    timeoutMs: 20000,
    maxTextChars: 24000,
    spawn: wrapper.spawn,
  })
  const result = await send({ text })
  const records = readRecords(logPath)
  const payload = {
    case: name,
    argv: { text, commit: Boolean(commit), flag: flag ?? null },
    spawnCount: wrapper.calls.length,
    spawnArgv: wrapper.calls.map((call) => ({ exe: call.exe, argv: call.argv })),
    result,
    raw: wrapper.raw,
    records,
  }
  writeCaseLog(name, payload)
  rmSync(dir, { recursive: true, force: true })
  return { result, wrapper, records, raw: wrapper.raw, logPath }
}

function oneLineJson(raw) {
  const lines = String(raw || '').split('\n').filter((line) => line.trim())
  assert.equal(lines.length, 1, `stdout 必须只有一条 JSON，实际 ${lines.length} 行：${raw}`)
  return JSON.parse(lines[0])
}

test('① commit + fake 成功：真实 notifier 返回 ok/om_fake，outer 单 JSON、inner 严格，text 逐字到 builder', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case01-success', {
    text: FULL_TEXT, commit: true, flag: '1', config: {},
  })
  assert.deepEqual(result, { ok: true, messageId: 'om_fake_wiring_0001', exitCode: 0, reason: '' })
  assert.equal(wrapper.calls.length, 1, '必须恰好 1 次 spawn')
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.mode, 'commit')
  assert.equal(outer.sent, true)
  assert.equal(outer.returncode, 0)
  assert.equal(typeof outer.stdout, 'string')
  const inner = JSON.parse(outer.stdout)
  assert.equal(inner.ok, true)
  assert.equal(inner.data.message_id, 'om_fake_wiring_0001')
  const build = records.filter((item) => item.kind === 'build')
  assert.equal(build.length, 1)
  assert.equal(build[0].text, FULL_TEXT, '完整 text 必须逐字到达 fake builder（含首 - / 引号 / 换行 / 特殊字符）')
  assert.equal(build[0].chat_id, CHAT)
  assert.equal(build[0].markdown, null)
  assert.equal(build[0].idempotency_key, null)
  const runner = records.filter((item) => item.kind === 'runner')
  assert.equal(runner.length, 1, '真实 runner 恰好 1 次')
})

test('② dry-run + 错误 backend 强行 call runner（吞异常）：notifier 失败、0 真实 runner、1 spawn', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case02-dryrun-runner', {
    text: FULL_TEXT, commit: false, config: { dry_run_calls_runner: true, dry_run_swallow: true },
  })
  assert.equal(result.ok, false)
  assert.equal(result.exitCode, 3)
  assert.equal(result.code, 'QUESTION_EXIT_NONZERO')
  assert.equal(wrapper.calls.length, 1, '不得重发')
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.mode, 'unknown')
  assert.equal(outer.sent, false)
  assert.equal(outer.attempted, false)
  assert.equal(outer.error.code, 'BACKEND_DRY_RUN_SENT')
  assert.equal(records.filter((item) => item.kind === 'runner').length, 0, 'dry-run 真实 runner 必须 0 次')
})

test('③ 缺 fake backend 第二把钥匙：notifier 失败、真实 bridge pre-flight refusal、0 runner、1 spawn', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case03-missing-key', {
    text: FULL_TEXT, commit: true, flag: undefined, config: { miss_flag: true },
  })
  assert.equal(result.ok, false)
  assert.equal(result.exitCode, 2)
  assert.equal(result.code, 'QUESTION_EXIT_NONZERO')
  assert.equal(wrapper.calls.length, 1, '不得重发')
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.mode, 'refused')
  assert.equal(outer.attempted, false)
  assert.equal(outer.phase, 'pre-flight')
  assert.equal(outer.state, 'not-attempted')
  assert.equal(outer.error.code, 'PREFLIGHT_REFUSED')
  assert.equal(records.filter((item) => item.kind === 'runner').length, 0, 'pre-flight 不得触 runner')
})

test('④ runner 1 次但内层缺 message_id：notifier 失败、不补发、1 spawn、1 runner', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case04-invalid-inner', {
    text: FULL_TEXT, commit: true, flag: '1', config: { runner: 'invalid-inner' },
  })
  assert.equal(result.ok, false)
  assert.equal(result.exitCode, 1)
  assert.equal(result.code, 'QUESTION_EXIT_NONZERO')
  assert.equal(wrapper.calls.length, 1, '不得补发/重发')
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.mode, 'commit')
  assert.equal(outer.sent, false)
  assert.equal(outer.state, 'unknown')
  assert.equal(outer.error.code, 'INNER_RECEIPT_INVALID')
  assert.equal(records.filter((item) => item.kind === 'runner').length, 1)
})

test('⑤ runner 已进入后 SystemExit：notifier 失败、真实 unknown raw、1 spawn、1 runner（不判未发）', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case05-runner-systemexit', {
    text: FULL_TEXT, commit: true, flag: '1', config: { runner: 'raise-systemexit' },
  })
  assert.equal(result.ok, false)
  assert.equal(result.exitCode, 3)
  assert.equal(result.code, 'QUESTION_EXIT_NONZERO')
  assert.equal(wrapper.calls.length, 1, '不得重发')
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.mode, 'unknown')
  assert.equal(outer.sent, false)
  assert.equal(outer.attempted, true, 'runner 已进入即 attempted=true，不能因 runner 的 exit 2 判未发')
  assert.equal(outer.phase, 'runner')
  assert.equal(outer.state, 'unknown')
  assert.equal(outer.error.code, 'RUNNER_ATTEMPTED_UNKNOWN')
  assert.equal(records.filter((item) => item.kind === 'runner').length, 1)
})

test('⑥ card：完整原文进入无审批按钮卡片，真实回执保留格式路径', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case06-card-success', {
    text: FULL_TEXT, commit: true, flag: '1', card: true,
  })
  assert.equal(result.ok, true)
  assert.equal(wrapper.calls.length, 1)
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.requested_format, 'card')
  assert.equal(outer.last_format, 'card')
  assert.equal(outer.text_fallback_attempted, false)
  const card = records.find(r => r.kind === 'build-card').card
  assert.equal(card.elements[0].text.content, FULL_TEXT)
  assert.equal(card.elements.some(e => e.tag === 'action'), false)
  assert.equal(records.filter(r => r.kind === 'runner').length, 1)
})

test('⑦ card 前置拒绝：同一进程只回退一次完整文本，回执可核对', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case07-card-text-fallback', {
    text: FULL_TEXT, commit: true, flag: '1', card: true, fallback: true, config: { card_refused: true },
  })
  assert.equal(result.ok, true)
  assert.equal(wrapper.calls.length, 1)
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.requested_format, 'card')
  assert.equal(outer.last_format, 'text')
  assert.equal(outer.text_fallback_attempted, true)
  assert.equal(outer.fallback_reason, 'CARD_PREFLIGHT_REFUSED')
  assert.equal(records.filter(r => r.kind === 'build-card').length, 1)
  assert.equal(records.filter(r => r.kind === 'build').length, 1)
  assert.equal(records.find(r => r.kind === 'build').text, FULL_TEXT)
  assert.equal(records.filter(r => r.kind === 'dispatch').length, 2)
  assert.equal(records.filter(r => r.kind === 'runner').length, 1)
})

test('⑧ card runner 后异常：即便启用回退仍 unknown、0 text、1 spawn', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case08-card-unknown', {
    text: FULL_TEXT, commit: true, flag: '1', card: true, fallback: true, config: { runner: 'raise-systemexit' },
  })
  assert.equal(result.ok, false)
  assert.equal(wrapper.calls.length, 1)
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.state, 'unknown')
  assert.equal(outer.attempted, true)
  assert.equal(outer.last_format, 'card')
  assert.equal(outer.text_fallback_attempted, false)
  assert.equal(records.filter(r => r.kind === 'runner').length, 1)
  assert.equal(records.filter(r => r.kind === 'build').length, 0)
})

test('⑨ fallback text 明确报告截断：保留原因、notifier 失败、不再补发', { skip: SKIP }, async () => {
  const { result, wrapper, records } = await runCase('case09-fallback-truncated', {
    text: FULL_TEXT, commit: true, flag: '1', card: true, fallback: true,
    config: { card_refused: true, payloadTruncated: true },
  })
  assert.equal(result.ok, false)
  assert.equal(wrapper.calls.length, 1)
  const outer = oneLineJson(wrapper.raw.stdout)
  assert.equal(outer.state, 'unknown')
  assert.equal(outer.payloadTruncated, true)
  assert.equal(outer.error.code, 'PAYLOAD_TRUNCATED')
  assert.equal(outer.last_format, 'text')
  assert.equal(outer.text_fallback_attempted, true)
  assert.equal(records.filter(r => r.kind === 'runner').length, 1)
  assert.equal(records.filter(r => r.kind === 'build').length, 1)
  assert.equal(records.find(r => r.kind === 'build').text, FULL_TEXT)
  assert.equal(records.filter(r => r.kind === 'dispatch').length, 2)
  assert.equal(result.payloadTruncated, true)
  assert.equal(result.code, 'QUESTION_EXIT_NONZERO')
  const notices=[]
  const manager=createAskLifecycle({send:async()=>result,persist:async()=>{},deliver:async value=>notices.push(value),isCurrent:()=>true})
  const state=await manager.ask({goalId:'synthetic-bridge',revision:1,q:FULL_TEXT,options:[]})
  assert.equal(state.payloadTruncated,true)
  assert.equal(notices.length,1)
  assert.equal(notices[0].verdict,'payload-truncated')
  assert.deepEqual(notices[0].outcome,{allowed:false,continueWork:true,selectedOption:null})
})

process.on('exit', () => {
  for (const dirs of CASES.values()) {
    for (const dir of dirs) {
      try {
        rmSync(dir, { recursive: true, force: true })
      } catch {
        /* 清理失败不影响测试结论 */
      }
    }
  }
})
