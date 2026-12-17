// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
// LAST-EDIT: 2026-12-15，catalog 维护（DSH agent）
// PURPOSE: catalog-core 的离线夹具 —— 判定表逐类、拒绝必带出口、缺口计算、复用/新建两条路线、轮末提醒口径、骨架模板、台账行。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-12-15（catalog）：新增 isRoutineUnknownCommand 正反例；轮末提醒改为未知/格式仅简短提示、完整登记/验收只给确认高风险；缺失/未识别类别不冒充高风险或格式；拒绝类别分组回归。
// 2026-11-27 新增 9 组：local-script 分类、远端脚本不被本地类掩护、直连 SSH/开机仍拒、
//   unknown 文案（需人工判断、不暗示高风险）、出口先复用后新建、缺口 next 顺序与语义验收提示、
//   scaffold 模式解析、登记参数走 --path、语义验收三条。
// 首版（2026-11-26）：13 项。
// round5（2026-11-27，独立复核）：新增复合命令 6 条反例 + 只读管道/引号内 `|` 用例 + 缺口磁盘核验用例。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

import {
  ACCEPTANCE_HINTS,
  CAPABILITIES,
  CONFIRMED_HIGH_RISK_CLASSES,
  FORMAT_REJECT_CLASSES,
  adapterFixture,
  adapterSkeleton,
  classify,
  commandOf,
  gapReport,
  isRoutineUnknownCommand,
  ledgerLine,
  localScriptOf,
  pythonScriptOf,
  registerCommandArgs,
  resolveScaffoldMode,
  routeHint,
  turnReminderText,
  validToolId,
} from './catalog-core.mjs'

const ALLOW = [
  ['受控执行', 'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp exp-1 --action train-once --execute', 'controlled'],
  ['启动前置', 'python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp exp-1 --print-ssh', 'preflight'],
  ['评测启动', 'python -X utf8 -B AutoDL实验/tool/exp_launch.py --exp exp-1 --tasks-file temp/t.txt', 'eval-launch'],
  ['评测启动 run_eval', 'python -X utf8 -B AutoDL实验/tool/run_eval.py --topic finetune --limit 3', 'eval-launch'],
  ['安全停机 power_off', '& "<LOCAL_ROOT>/autodl.ps1" power_off M1机', 'safety-stop'],
  ['安全停机 safety-stop', 'python -X utf8 -B AutoDL实验/tool/rsh.py safety-stop', 'safety-stop'],
  ['安全停机 taskkill', 'taskkill /PID 1234 /F', 'safety-stop'],
  ['只读前缀', 'Get-ChildItem "AutoDL实验\\tool" | Select-Object Name', 'read-only'],
  ['只读 grep', 'grep -r "power_on" AutoDL实验/tool', 'read-only'],
  ['只读 Select-String', 'Select-String -LiteralPath x.md -Pattern power_on', 'read-only'],
  ['git status 启动文件名仅为 pathspec', 'git status --short -- AutoDL实验/tool/ai_work.py AutoDL实验/tool/exp_launch.py AutoDL实验/tool/work_types.py AutoDL实验/tool/test_ai_work.py', 'unknown'],
  ['判不了', 'python -X utf8 -B AutoDL实验/tool/status_pack.py --topic finetune --check', 'unknown'],
]

const DENY = [
  ['直接开机 autodl.ps1', '& "<LOCAL_ROOT>/autodl.ps1" power_on M4机', 'direct-power-on'],
  ['直接开机 平台接口', 'curl -X POST https://api.autodl.com/api/v1/instance/power_on', 'direct-power-on'],
  ['直接开机 无卡', 'python temp/nocard/nocard_on.py --machine M1机', 'direct-power-on'],
  ['直接远端 ssh', 'ssh -p 23456 root@connect.autodl.com', 'direct-remote'],
  ['直接远端 scp', 'scp temp/demo.tar root@host:/root/', 'direct-remote'],
  ['直接远端 paramiko', 'python -c "import paramiko; c=paramiko.SSHClient()"', 'direct-remote'],
  [
    '专题自写启动脚本',
    'python -X utf8 -B "AutoDL实验/实验分析/topics/demo/run_stage2.py" --scope 37 --machine M1机',
    'topic-launch-script',
  ],
]

test('放行类逐条命中正确类别', () => {
  for (const [label, command, klass] of ALLOW) {
    const verdict = classify(command)
    assert.equal(verdict.klass, klass, `${label} 应为 ${klass}，实际 ${verdict.klass}`)
    assert.equal(verdict.allow, true, `${label} 应放行`)
    assert.equal(verdict.message, undefined, `${label} 放行时不该带拒绝文案`)
  }
})

test('拒绝类逐条命中正确类别，且都带可执行出口', () => {
  for (const [label, command, klass] of DENY) {
    const verdict = classify(command)
    assert.equal(verdict.klass, klass, `${label} 应为 ${klass}，实际 ${verdict.klass}`)
    assert.equal(verdict.allow, false, `${label} 应拒绝`)
    assert.equal(typeof verdict.message, 'string', `${label} 必须有拒绝文案`)
    assert.ok(verdict.message.length > 20, `${label} 拒绝文案要有内容`)
    assert.match(verdict.message, /tool_exec|tool_catalog_gap|tool_catalog_scaffold|launch_preflight/, `${label} 必须给出下一步`)
  }
})

test('空命令放行，不误伤', () => {
  for (const value of ['', '   ', null, undefined]) {
    const verdict = classify(value)
    assert.equal(verdict.allow, true)
    assert.equal(verdict.klass, 'none')
  }
})

test('正文里说「没开机」不该被当开机拦', () => {
  for (const command of ['echo 未开机', 'Write-Output "没开机、没训练"', 'pwsh -Command "echo 当前未开机"']) {
    assert.equal(classify(command).allow, true, `${command} 不该被拦`)
  }
})

test('正文里提到 ssh 不该被拦（只在命令位置才算连远端）', () => {
  for (const command of [
    'node -e "console.log(\'说明：ssh 与开机都不许直调\')"',
    'Select-String -LiteralPath x.md -Pattern "ssh|power_on"',
    'Get-Content docs/README.md | Select-String ssh',
  ]) {
    const verdict = classify(command)
    assert.equal(verdict.allow, true, `${command} 不该被拦，实际类别 ${verdict.klass}`)
  }
  for (const command of ['ssh host', 'cd /tmp; ssh host', 'true && ssh host', 'echo x | ssh host']) {
    assert.equal(classify(command).allow, false, `${command} 应被拦`)
  }
})

test('commandOf 支持对象、字符串与缺字段', () => {
  assert.equal(commandOf({ command: 'ssh host' }), 'ssh host')
  assert.equal(commandOf({ cmd: 'ssh host' }), 'ssh host')
  assert.equal(commandOf('ssh host'), 'ssh host')
  assert.equal(commandOf({ description: '没有命令行' }), '')
  assert.equal(commandOf(null), '')
})

test('pythonScriptOf 取 basename', () => {
  assert.equal(pythonScriptOf('python -X utf8 -B "AutoDL实验/a/run_stage2.py" --x'), 'run_stage2.py')
  assert.equal(pythonScriptOf('echo hi'), '')
})

test('台账行字段齐全且被拒标记正确', () => {
  const denied = ledgerLine({ session: 'session-x', tool: 'pwsh', verdict: classify('ssh host'), command: 'ssh host' })
  assert.equal(denied.verdict, 'denied')
  assert.equal(denied.class, 'direct-remote')
  assert.equal(denied.session, 'session-x')
  assert.match(denied.at, /^\d{4}-\d{2}-\d{2}T/)
  const allowed = ledgerLine({ session: 'session-x', tool: 'pwsh', verdict: classify('ls'), command: 'ls' })
  assert.equal(allowed.verdict, 'allowed')
})

test('缺口计算：开机没工具是缺口，评测有工具不是', () => {
  const registry = {
    tools: [
      { id: 'run-eval', capability: 'eval_launch', status: 'verified' },
      { id: 'experiment-launch', capability: 'eval_launch', status: 'verified' },
      { id: 'half-made', capability: 'power_on', status: 'experimental' },
    ],
  }
  const power = gapReport(registry, 'power_on')
  assert.equal(power.gap, true, '只有 experimental 也算缺口')
  assert.deepEqual(power.verified, [])
  assert.deepEqual(power.registered, ['half-made'])
  assert.ok(power.next.length >= 1)
  const evalGap = gapReport(registry, 'eval_launch')
  // round6：没给 root ⇒ 未做磁盘核验，不能算 usable（信息不足，不是已确认不可用）
  assert.equal(evalGap.gap, true)
  assert.equal(evalGap.usable, null)
  assert.equal(evalGap.checks[0].current.state, 'unchecked')
  assert.match(evalGap.next.join('\n'), /没做磁盘核验|unchecked/)
  assert.deepEqual(evalGap.verified, ['run-eval', 'experiment-launch'])
})

test('能力集合与执行器一致', () => {
  assert.deepEqual(CAPABILITIES, ['power_on', 'remote_execute', 'train_launch', 'eval_launch', 'runtime_change'])
})

test('工具 id 规则', () => {
  assert.equal(validToolId('autodl-power'), true)
  assert.equal(validToolId('ab'), false)
  assert.equal(validToolId('AutoDL'), false)
  assert.equal(validToolId('bad id'), false)
  assert.equal(validToolId(12), false)
})

test('骨架含文件头、能力、契约与拒绝成功的语义', () => {
  const source = adapterSkeleton({ id: 'autodl-power', capability: 'power_on', purpose: '开机适配器', at: '2026-11-26 19:12 +08:00', session: 'session-x' })
  assert.match(source, /GENERATED-BY: session-x/)
  assert.match(source, /capability=power_on/)
  assert.match(source, /--execute/)
  assert.match(source, /幂等/)
  assert.match(source, /TODO/)
  assert.match(source, /tool_registry\.py verify/)
  assert.match(source, /return 0 if result\.get\("ok"\) else 1/)
})

test('夹具内容断言：会跑 --help、dry-run 与 --execute，且以 FIXTURE= 结尾', () => {
  const fixture = adapterFixture({ id: 'autodl-power', at: '2026-11-26 19:12 +08:00', session: 'session-x' })
  assert.match(fixture, /test_autodl-power\.py/)
  assert.match(fixture, /"--help"/)
  assert.match(fixture, /FIXTURE=/)
  assert.doesNotMatch(fixture, /requests|http|socket/, '夹具不许联网')
})

// ---------------------------------------------------------------- 2026-11-27 新增回归

test('本地只读分析单独成类：不再被当成 unknown', () => {
  const samples = [
    'python -X utf8 -B temp/read_subsession.py "<LOCAL_USER_ROOT>/.dsh/sessions/abc"',
    'python -X utf8 -B "temp/an20261031/peek_rows.py" 20',
    'python -X utf8 -B AutoDL实验/tool/trace_judge.py --trace temp/x.json',
  ]
  for (const command of samples) {
    const verdict = classify(command)
    assert.equal(verdict.klass, 'local-script', `${command} 应为 local-script，实际 ${verdict.klass}`)
    assert.equal(verdict.allow, true)
    assert.equal(verdict.message, undefined, '放行不带拒绝文案')
  }
})

test('带远端/启动语义的本地脚本不被「本地只读」掩护', () => {
  const unknownSamples = [
    'python -X utf8 -B temp/an20261031/remote_tail.py 25',
    'python -X utf8 -B temp/_r900_run_action.py set-deadman',
    'python -X utf8 -B AutoDL实验/tool/upload_subset.py --task-list x.txt',
    'python -X utf8 -B AutoDL实验/tool/status_pack.py --topic finetune --check',
    'python -c "import os; print(os.listdir(\'temp\'))"',
  ]
  for (const command of unknownSamples) {
    const verdict = classify(command)
    assert.equal(verdict.klass, 'unknown', `${command} 不该被归成本地只读，实际 ${verdict.klass}`)
    assert.equal(verdict.allow, true, 'unknown 仍然放行（权限没变）')
  }
  // 复合命令（&&）不再按 unknown 放行：含非只读子句 ⇒ composite-unlisted 拒绝。
  const composite = classify('cd temp && python -X utf8 -B temp/read_subsession.py x')
  assert.equal(composite.klass, 'composite-unlisted')
  assert.equal(composite.allow, false)
})

test('复合命令不再靠前缀/子串短路（独立复核 P1-1 反例）', () => {
  const bypasses = [
    'ls; ssh root@host',
    'Get-Content x.log; & "<LOCAL_ROOT>/autodl.ps1" power_on M4机',
    'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute; ssh root@host',
    'Get-ChildItem | Remove-Item -Recurse -Force',
    'cat AutoDL实验/tool/rsh.py; scp x root@host:/root/',
    'ssh root@host; python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute',
  ]
  for (const command of bypasses) {
    const verdict = classify(command)
    assert.equal(verdict.allow, false, `${command} 必须整体拒绝，实际 ${verdict.klass}`)
    assert.ok(verdict.message && verdict.message.length > 0, `${command} 必须带可执行出口`)
  }
  // 受控入口 / 停机只认单子句：拼上任何命令都不再算受控/停机。
  assert.equal(classify('python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute; echo done').allow, false)
  assert.equal(classify('& "<LOCAL_ROOT>/autodl.ps1" power_off M1机; echo done').allow, false)
  // 只读管道：每段都是只读前缀才放行（引号里的 | 不切）。
  assert.equal(classify('Get-ChildItem -Recurse | Select-Object Name').klass, 'read-only')
  assert.equal(classify('Select-String -LiteralPath x.md -Pattern "ssh|power_on"').allow, true, '引号里的 | 不该被拆')
})

test('单个 & 也是连接符；命令替换里的危险命令要拒（round6 补漏）', () => {
  for (const command of [
    'ls & ssh root@host',
    'Get-Content x & "<LOCAL_ROOT>/autodl.ps1" power_on M4机',
    'echo $(ssh root@host)',
    'echo `scp x root@host:/root/`',
    'Get-ChildItem & "<LOCAL_ROOT>/autodl.ps1" power_off M1机',
  ]) {
    const verdict = classify(command)
    assert.equal(verdict.allow, false, `${command} 必须拒绝，实际 ${verdict.klass}`)
    assert.ok(verdict.message && verdict.message.length > 0, `${command} 要带出口`)
  }
  // 普通替换（不含硬拒绝命令）不该误杀
  assert.equal(classify('echo $(Get-Date)').allow, true)
  // 单条只读命令仍放行
  assert.equal(classify('Get-Content x.log').klass, 'read-only')
})

test('回归：直连 SSH / 平台开机 / 自写启动脚本仍然拒绝', () => {
  for (const command of [
    'ssh -p 23456 root@connect.autodl.com',
    'scp temp/demo.tar root@host:/root/',
    'python -c "import paramiko; c=paramiko.SSHClient()"',
    '& "<LOCAL_ROOT>/autodl.ps1" power_on M4机',
    'python temp/nocard/nocard_on.py --machine M1机',
    'python -X utf8 -B "AutoDL实验/实验分析/topics/demo/run_stage2.py" --scope 37 --machine M1机',
    'python -X utf8 -B temp/read_subsession.py x; ssh host',
  ]) {
    assert.equal(classify(command).allow, false, `${command} 应仍然被拒`)
  }
})

test('轮末提醒：unknown 只提示需人工判断，不暗示高风险；本地只读不触发', () => {
  assert.equal(turnReminderText({ denied: 0, unknown: 0, controlled: 0 }), null)
  assert.equal(turnReminderText({ denied: 0, unknown: 0, controlled: 1 }), null, '走过受控入口不提')
  const unknownOnly = turnReminderText({ denied: 0, unknown: 2 })
  assert.match(unknownOnly, /需人工判断/)
  assert.match(unknownOnly, /判不了/)
  assert.match(unknownOnly, /放行不等于执行/)
  assert.doesNotMatch(unknownOnly, /高风险命令被拒/)
  assert.doesNotMatch(unknownOnly, /没有一次走受控入口/)
  assert.doesNotMatch(unknownOnly, /格式\/白名单/, 'unknown 不许说成格式拒绝')
  assert.doesNotMatch(unknownOnly, /register --path/, 'unknown 不带完整登记说明')
  assert.doesNotMatch(unknownOnly, /语义验收：/, 'unknown 不带完整验收说明')
  // 缺少分类信息：不得按旧口径把 denied 全算成已确认高风险。
  const both = turnReminderText({ denied: 1, unknown: 1 })
  assert.match(both, /缺少分类信息/)
  assert.match(both, /需人工判断/)
  assert.match(both, /放行不等于执行/)
  assert.doesNotMatch(both, /1 条高风险命令被拒/, '缺失分类不可说高风险')
  assert.doesNotMatch(both, /格式\/白名单/, '缺失分类不可说格式')
  assert.doesNotMatch(both, /没有一次走受控入口/)
})

test('轮末提醒：缺失/未识别类别不冒充高风险或格式；已知混合分类分别计数', () => {
  const missing = turnReminderText({ denied: 2, deniedClasses: { 'direct-remote': 1 } })
  assert.match(missing, /1 条高风险命令被拒/)
  assert.match(missing, /另有 1 条被拒命令缺少分类信息/)
  assert.doesNotMatch(missing, /格式\/白名单/, '缺失的 1 条不可算格式')
  const unknownClass = turnReminderText({ denied: 2, deniedClasses: { 'weird-class': 1 } })
  assert.match(unknownClass, /未识别类别/)
  assert.match(unknownClass, /weird-class/)
  assert.match(unknownClass, /需人工判断/)
  assert.doesNotMatch(unknownClass, /高风险命令被拒/)
  assert.doesNotMatch(unknownClass, /格式\/白名单/)
  const mixedUnknownClass = turnReminderText({ denied: 3, deniedClasses: { 'direct-power-on': 1, 'new-class': 2 } })
  assert.match(mixedUnknownClass, /1 条高风险命令被拒/)
  assert.match(mixedUnknownClass, /另有 2 条被拒命令属于未识别类别/)
  assert.doesNotMatch(mixedUnknownClass, /格式\/白名单/)
  const emptyClasses = turnReminderText({ denied: 1, deniedClasses: null })
  assert.match(emptyClasses, /缺少分类信息/)
  assert.doesNotMatch(emptyClasses, /高风险命令被拒/)
  assert.doesNotMatch(emptyClasses, /格式\/白名单/)
})

test('轮末提醒：格式拒绝只给简短准确提示，确认高风险才带完整登记/验收说明', () => {
  const formatOnly = turnReminderText({ denied: 2, unknown: 0, controlled: 0, deniedClasses: { 'composite-unlisted': 2 } })
  assert.match(formatOnly, /格式\/白名单/)
  assert.match(formatOnly, /高风险守卫没有放松/)
  assert.match(formatOnly, /放行不等于执行/)
  assert.match(formatOnly, /需人工判断/)
  assert.doesNotMatch(formatOnly, /高风险命令被拒/)
  assert.doesNotMatch(formatOnly, /register --path/, '格式拒绝不带完整登记说明')
  assert.doesNotMatch(formatOnly, /语义验收：/, '格式拒绝不带完整验收说明')
  const confirmed = turnReminderText({ denied: 1, deniedClasses: { 'direct-remote': 1 } })
  assert.match(confirmed, /register --path/, '确认高风险保留完整登记说明')
  assert.match(confirmed, /语义验收：/)
  assert.match(confirmed, /启动≠训练成功/)
  assert.match(confirmed, /登记不等于已验证/)
  const mixed = turnReminderText({
    denied: 2,
    unknown: 1,
    deniedClasses: { 'direct-power-on': 1, 'composite-unlisted': 1 },
  })
  assert.match(mixed, /1 条高风险命令被拒/)
  assert.match(mixed, /另有 1 条只是格式\/白名单拒绝/)
  assert.match(mixed, /需人工判断/)
  assert.match(mixed, /register --path/, '混合里有确认高风险仍附完整说明')
  assert.match(mixed, /语义验收：/)
})

test('拒绝类别分组：只有直接开机/远端/自写启动脚本算确认高风险，结构拒绝归格式', () => {
  assert.deepEqual([...CONFIRMED_HIGH_RISK_CLASSES], ['direct-power-on', 'direct-remote', 'topic-launch-script'])
  for (const klass of ['composite-unlisted', 'composite-entry', 'composite-substitution', 'script-block', 'redirect-unprovable']) {
    assert.ok(FORMAT_REJECT_CLASSES.includes(klass), `${klass} 应归格式拒绝`)
    const reminder = turnReminderText({ denied: 1, deniedClasses: { [klass]: 1 } })
    assert.match(reminder, /格式\/白名单/)
    assert.doesNotMatch(reminder, /高风险命令被拒/)
  }
})

test('轮末 unknown 计数豁免：仅纯单条 pwd / git rev-parse --verify HEAD / git status 形状', () => {
  // classify 与放行结果保持不变（仍为 unknown 放行），豁免只服务计数。
  const routine = [
    'pwd',
    '  pwd  ',
    'git rev-parse --verify HEAD',
    'git --no-optional-locks status --short --branch',
    'git --no-optional-locks  status --short --branch',
    'git --no-optional-locks status --short --branch --',
    'git --no-optional-locks status --short --branch -- install/agent-instruction-filter',
    'git --no-optional-locks status --short --branch -- install/agent-instruction-filter install/dsh-tool-catalog install/dsh-framework-repair install/dsh-goal-observer',
  ]
  for (const command of routine) {
    assert.equal(isRoutineUnknownCommand(command), true, `应豁免：${command}`)
    const verdict = classify(command)
    assert.equal(verdict.allow, true, `放行结果不变：${command}`)
    assert.equal(verdict.klass, 'unknown', `分类不变：${command}`)
  }
  const rejected = [
    '',
    'pwd $HOME',
    'pwd $(Get-Date)',
    'pwd `hostname`',
    'pwd > out.txt',
    'pwd 2>&1',
    'pwd && Get-Date',
    'pwd; Get-Date',
    'pwd & ssh host',
    'pwd | Out-File x',
    'pwd\nGet-Date',
    'pwd\n',
    'git rev-parse --verify HEAD^{commit}',
    'git rev-parse --verify HEAD~1',
    'git rev-parse --verify "HEAD"',
    "git rev-parse --verify 'HEAD'",
    'git rev-parse --verify $HEAD',
    'git rev-parse --verify HEAD > x',
    'git rev-parse --verify HEAD; ssh host',
    'git rev-parse --verify HEAD && git status',
    'git status --short --branch',
    'git --no-optional-locks status',
    'git --no-optional-locks status --short --branch -- "install/x"',
    "git --no-optional-locks status --short --branch -- 'install/x'",
    'git --no-optional-locks status --short --branch -- $dir',
    'git --no-optional-locks status --short --branch -- install/$name',
    'git --no-optional-locks status --short --branch -- install/x*',
    'git --no-optional-locks status --short --branch -- ../outside',
    'git --no-optional-locks status --short --branch -- /abs/path',
    'git --no-optional-locks status --short --branch -- install\\x',
    'git --no-optional-locks status --short --branch -- install/x;ssh host',
    'git --no-optional-locks status --short --branch | cat',
    'git --no-optional-locks status --short --branch && ssh host',
    'git --no-optional-locks status --short --branch > out.txt',
    'git --no-optional-locks status --short --branch\n-- install/x',
    'git --no-optional-locks status --short --branch install/x',
    'python -X utf8 -B temp/read_subsession.py x',
    'git ls-remote --symref https://example.invalid/repo.git HEAD',
  ]
  for (const command of rejected) {
    assert.equal(isRoutineUnknownCommand(command), false, `不该豁免：${JSON.stringify(command)}`)
  }
})

// 2026-12-02（§15.6 同批）：真实 ledger 里的 composite-unlisted 是**格式/白名单**拒绝，不是确认高风险动作。
test('轮末提醒按真实分类区分：composite-unlisted 不得写成「高风险命令被拒」', () => {
  const formatOnly = turnReminderText({ denied: 1, unknown: 0, controlled: 0, deniedClasses: { 'composite-unlisted': 1 } })
  assert.ok(formatOnly, '仍要提醒（命令确实被拒了）')
  assert.doesNotMatch(formatOnly, /高风险命令被拒/, '格式拒绝不能说成确认高风险')
  assert.doesNotMatch(formatOnly, /被拒的是高风险动作/)
  assert.match(formatOnly, /格式\/白名单/)
  assert.match(formatOnly, /高风险守卫没有放松/, '措辞变了也不能让人以为守卫放松')
  assert.match(formatOnly, /拆成单条|受控入口/, '要给可执行出口')
})
test('轮末提醒按真实分类区分：确认高风险与格式拒绝同时出现时分栏计数', () => {
  const mixed = turnReminderText({ denied: 3, deniedClasses: { 'direct-remote': 1, 'composite-unlisted': 2 } })
  assert.match(mixed, /1 条高风险命令被拒/)
  assert.match(mixed, /被拒的是高风险动作/)
  assert.match(mixed, /另有 2 条只是格式\/白名单拒绝/)
})
test('轮末提醒按真实分类区分：确认高风险单独出现仍是旧口径文案', () => {
  const confirmed = turnReminderText({ denied: 1, deniedClasses: { 'direct-power-on': 1 } })
  assert.match(confirmed, /1 条高风险命令被拒/)
  assert.match(confirmed, /launch_preflight\.py → tool_exec\.py/)
})

test('出口文案统一为「先复用已有脚本，确实没有才新建」，且两条路都不绕过 verify', () => {
  const hint = routeHint('power_on')
  assert.match(hint, /register --path/)
  assert.match(hint, /scaffold/)
  assert.match(hint, /verify/)
  assert.match(hint, /tool_exec/)
  for (const command of [
    '& "<LOCAL_ROOT>/autodl.ps1" power_on M4机',
    'ssh host',
    'python -X utf8 -B "AutoDL实验/实验分析/topics/demo/run_stage2.py" --scope 37 --machine M1机',
  ]) {
    const verdict = classify(command)
    assert.equal(verdict.allow, false)
    assert.match(verdict.message, /register --path/, `${verdict.klass} 的出口要先说复用`)
    assert.match(verdict.message, /tool_catalog_scaffold|scaffold/)
    assert.match(verdict.message, /verify/)
  }
})

test('缺口计算：next 先给复用路线，并带语义验收提示', () => {
  const registry = { tools: [{ id: 'half-made', capability: 'power_on', status: 'experimental' }] }
  const report = gapReport(registry, 'power_on')
  assert.equal(report.gap, true)
  assert.match(report.next[0], /register --path/, 'next 第一条必须先说复用已有脚本')
  assert.ok(report.next.some((line) => /scaffold/.test(line)), '确实没有实现时才 scaffold')
  assert.equal(report.acceptance_hints.length, 3)
  assert.ok(report.acceptance_hints.some((line) => /启动≠训练成功/.test(line)))
  assert.ok(report.acceptance_hints.some((line) => /登记不等于已验证/.test(line)))
  const ready = gapReport({ tools: [{ id: 'ok-tool', capability: 'eval_launch', status: 'verified' }] }, 'eval_launch')
  assert.equal(ready.gap, true, '无 root 时未核磁盘 ⇒ 不能报 gap=false')
  assert.equal(ready.usable, null)
  assert.match(ready.next.join('\n'), /没做磁盘核验|unchecked/)
  assert.ok(ready.next.some((line) => /register --path/.test(line)))
})

test('scaffold 模式解析：默认新建，有 source 即复用；互斥参数报错', () => {
  assert.deepEqual(resolveScaffoldMode({}), { mode: 'new', problems: [] })
  assert.deepEqual(resolveScaffoldMode({ mode: 'new' }), { mode: 'new', problems: [] })
  assert.deepEqual(resolveScaffoldMode({ source: 'AutoDL实验/tool/x.py' }), { mode: 'adopt', problems: [] })
  assert.deepEqual(resolveScaffoldMode({ mode: 'adopt', source: 'AutoDL实验/tool/x.py' }), { mode: 'adopt', problems: [] })
  assert.equal(resolveScaffoldMode({ mode: 'adopt' }).problems.length, 1, 'adopt 缺 source 要报错')
  assert.equal(resolveScaffoldMode({ mode: 'new', source: 'AutoDL实验/tool/x.py' }).problems.length, 1, 'new 不接受 source')
  assert.equal(resolveScaffoldMode({ mode: 'rename' }).problems.length, 1, '未知 mode 要报错')
})

test('登记参数固定走 --path（复用已有脚本的唯一口径）', () => {
  const args = registerCommandArgs({ id: 'my-tool', source: 'AutoDL实验/tool/collect_run.py', purpose: '收集运行产物', capability: 'remote_execute' })
  assert.deepEqual(args.slice(0, 5), ['-X', 'utf8', '-B', 'AutoDL实验/tool/tool_registry.py', 'register'])
  assert.equal(args[args.indexOf('--id') + 1], 'my-tool')
  assert.equal(args[args.indexOf('--path') + 1], 'AutoDL实验/tool/collect_run.py')
  assert.equal(args[args.indexOf('--capability') + 1], 'remote_execute')
})

test('语义验收提示三条齐全，且不许把「完成标记」当验收', () => {
  assert.equal(ACCEPTANCE_HINTS.length, 3)
  assert.ok(ACCEPTANCE_HINTS.some((line) => /启动≠训练成功/.test(line)))
  assert.ok(ACCEPTANCE_HINTS.some((line) => /登记不等于已验证/.test(line)))
  assert.ok(ACCEPTANCE_HINTS.some((line) => /继续取证|缺证据/.test(line)))
  const first = ACCEPTANCE_HINTS[0]
  assert.match(first, /产物/, '要查产物有没有真的更新/落盘')
  assert.match(first, /更新|保存/, '要查实际保存，不只进程起来')
  assert.match(first, /完整/, '回收包要核下载完整性')
  assert.match(first, /完成标记只当线索/, '完成标记不能当验收结论')
})

test('复用路线示例是完整可执行模板（含必填 --id 与带引号路径）', () => {
  const hint = routeHint('power_on')
  assert.match(hint, /register --id <工具id>/)
  assert.match(hint, /--path "<仓库内脚本>"/)
  assert.match(hint, /--purpose "<一句话用途>"/)
  assert.match(hint, /--capability power_on/)
  assert.match(hint, /引号/, '要写明路径含空格必须加引号')
  assert.match(hint, /--id\/--purpose\/--capability 都必填/)
  assert.match(hint, /tool_catalog_scaffold[\s\S]*mode=new/, '确实没有实现才新建')
  assert.match(hint, /verify/)
  assert.match(hint, /tool_exec/)
})

test('缺口：verified 但磁盘字节变了 ⇒ 不算可用，并给 check 完整建议', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-gap-'))
  const scriptRel = 'AutoDL实验/tool/tool.py'
  const evidenceRel = 'AutoDL实验/框架/verification/tc/ev.txt'
  await fs.mkdir(path.join(root, 'AutoDL实验/tool'), { recursive: true })
  await fs.mkdir(path.join(root, 'AutoDL实验/框架/verification/tc'), { recursive: true })
  await fs.writeFile(path.join(root, evidenceRel), 'evidence\n')
  const shaV1 = createHash('sha256').update('v1\n').digest('hex')
  const registry = {
    tools: [
      { id: 't1', capability: 'remote_execute', status: 'verified', path: scriptRel, sha256: shaV1, purpose: 'x', evidence: [{ path: evidenceRel, scope: 'x' }] },
    ],
  }
  await fs.writeFile(path.join(root, scriptRel), 'v2\n')
  const changed = gapReport(registry, 'remote_execute', { root })
  assert.equal(changed.gap, true, '字节变了不能报 gap=false')
  assert.equal(changed.usable, null)
  assert.match(changed.next.join('\n'), /字节已变/)
  assert.match(changed.next.join('\n'), /tool_registry\.py check --id t1/)
  assert.match(changed.registry_note, /登记表状态/)

  await fs.writeFile(path.join(root, scriptRel), 'v1\n')
  const ok = gapReport(registry, 'remote_execute', { root })
  assert.equal(ok.gap, false)
  assert.equal(ok.usable, 't1')
  assert.match(ok.next.join('\n'), /基础核验通过/)
  assert.match(ok.registry_note, /不等价 executor/)

  await fs.rm(path.join(root, evidenceRel))
  const missingEvidence = gapReport(registry, 'remote_execute', { root })
  assert.equal(missingEvidence.gap, true, '证据文件缺失也不能说可用')
  await fs.rm(root, { recursive: true, force: true })
})

// ---------------------------------------------------------------- round7（b16 复核）

test('嵌套/解释器替换 fail-closed；简单 $(Get-Date) 与普通引号文本不误杀', () => {
  const samples = [
    'cat $( (ssh root@host) )',
    'cat $( (scp x root@h:/root/) )',
    'cat $(bash -c "ssh root@host")',
    'cat $(sh -c "ssh root@host")',
    'cat $(powershell -Command "ssh root@host")',
    `cat $(python -c "import os; os.system('ssh root@host')")`,
    'cat $(ssh root@host',
  ]
  for (const command of samples) {
    assert.equal(classify(command).allow, false, `${command} 必须 fail-closed`)
  }
  assert.equal(classify('cat $(Get-Date)').allow, true, '简单只读叶子放行')
  assert.equal(classify('echo "hello world"').allow, true, '引号内普通文本不误杀')
  assert.equal(classify('Select-String -LiteralPath x -Pattern "ssh|power_on"').allow, true)
})

test('重定向不误拆：2>&1 / >&2 / &>file / *>&1 保留为单段', () => {
  for (const command of [
    'tail -n 40 x.log 2>&1',
    'Get-ChildItem 2>&1 | Select-Object Name',
    'python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a 2>&1',
    'Get-ChildItem *>&1 | Select-Object Name',
  ]) {
    assert.equal(classify(command).allow, true, `${command} 不该被 & 拆成复合命令`)
  }
  assert.equal(classify('tail -n 40 x.log 2>&1').klass, 'read-only')
  assert.equal(classify('python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a 2>&1').klass, 'controlled')
})

test('gap 基础核验与 registry 同口径：不是普通文件/仓库外/空 scope/空 purpose 都不算 usable', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-gap7-'))
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-gap7-out-'))
  const mk = async (rel, body) => {
    const abs = path.join(root, rel)
    await fs.mkdir(path.dirname(abs), { recursive: true })
    await fs.writeFile(abs, body)
    return abs
  }
  const script = await mk('AutoDL实验/tool/tool.py', 'good\n')
  const sha = createHash('sha256').update('good\n').digest('hex')
  await mk('AutoDL实验/框架/verification/ev.txt', 'ev\n')
  await fs.mkdir(path.join(root, 'AutoDL实验/框架/verification/dir-ev'), { recursive: true })
  await fs.writeFile(path.join(outside, 'outside.py'), 'outside\n')
  const base = {
    id: 'good',
    capability: 'remote_execute',
    status: 'verified',
    path: 'AutoDL实验/tool/tool.py',
    sha256: sha,
    purpose: 'test',
    evidence: [{ path: 'AutoDL实验/框架/verification/ev.txt', scope: 'ok' }],
  }
  const registry = {
    tools: [
      base,
      { ...base, id: 'evidence-dir', evidence: [{ path: 'AutoDL实验/框架/verification/dir-ev', scope: 'x' }] },
      { ...base, id: 'scope-empty', evidence: [{ path: 'AutoDL实验/框架/verification/ev.txt', scope: '   ' }] },
      { ...base, id: 'no-purpose', purpose: '  ' },
      { ...base, id: 'path-traversal', path: '../outside.py' },
      { ...base, id: 'evidence-traversal', evidence: [{ path: '../outside.py', scope: 'x' }] },
      { ...base, id: 'abs-path', path: script },
      { ...base, id: 'junction-path', path: 'AutoDL实验/tool/linked/tool.py' },
    ],
  }
  // 造一个仓库内 junction 指向仓库外（Windows 可建；建不了就把该条视为 outside 不适用）
  let junctionOk = true
  try {
    await fs.symlink(outside, path.join(root, 'AutoDL实验/tool/linked'), 'junction')
  } catch {
    junctionOk = false
  }
  const report = gapReport(registry, 'remote_execute', { root })
  const byId = Object.fromEntries(report.checks.map((check) => [check.id, check.current.state]))
  assert.equal(byId.good, 'current_valid')
  assert.equal(byId['evidence-dir'], 'evidence_not_file')
  assert.equal(byId['scope-empty'], 'needs_scope')
  assert.equal(byId['no-purpose'], 'needs_purpose')
  assert.equal(byId['path-traversal'], 'outside')
  assert.equal(byId['evidence-traversal'], 'evidence_outside')
  assert.equal(byId['abs-path'], 'current_valid')
  if (junctionOk) assert.equal(byId['junction-path'], 'outside')
  assert.equal(report.usable, 'good', '只有 current_valid 才 usable（abs-path 也 valid）')
  assert.equal(report.gap, false)
  await fs.rm(root, { recursive: true, force: true })
  await fs.rm(outside, { recursive: true, force: true })
})

// ---------------------------------------------------------------- round8（2c 验收报告的 P1 + 边界）

test('受控/前置/评测只认实际被执行的脚本，payload 里出现文件名不再放行（P1）', () => {
  const bad = [
    'python temp/evil.py --machine 176 --label tool_exec.py',
    'python temp/evil.py --serve-lora x --title launch_preflight.py',
    'ssh root@h tool_exec.py',
  ]
  for (const command of bad) {
    assert.equal(classify(command).allow, false, `${command} 必须拒绝`)
  }
  // 真受控入口 + action 载荷含 power_on：仍然 controlled（载荷归 tool_exec 内部 gate 管）
  const real = classify('python AutoDL实验/tool/tool_exec.py --action power_on --exp e')
  assert.equal(real.klass, 'controlled')
  assert.equal(real.allow, true)
  // 只读取正文提到词：不误拒
  assert.equal(classify('grep -n power_on x.log').klass, 'read-only')
  assert.equal(classify('Select-String -LiteralPath x -Pattern "ssh|power_on"').klass, 'read-only')
})

test('前置重定向后再跟危险命令：剥掉重定向看实际命令，判不了就拒', () => {
  assert.equal(classify('&> out.txt ssh root@host').allow, false)
  assert.equal(classify('&>out.txt ssh root@host').allow, false)
  assert.equal(classify('> out.txt ssh root@host').allow, false)
  assert.equal(classify('&> out.txt').allow, true, '只有重定向没有命令时不算危险')
})

test('gap：登记 sha 大写也能认（与 registry lower() 同口径）', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-gap8-'))
  await fs.mkdir(path.join(root, 'AutoDL实验/tool'), { recursive: true })
  await fs.mkdir(path.join(root, 'AutoDL实验/框架/verification'), { recursive: true })
  const script = path.join(root, 'AutoDL实验/tool/tool.py')
  await fs.writeFile(script, 'v1\n')
  await fs.writeFile(path.join(root, 'AutoDL实验/框架/verification/ev.txt'), 'ev\n')
  const sha = createHash('sha256').update('v1\n').digest('hex')
  const registry = {
    tools: [
      {
        id: 'upper',
        capability: 'remote_execute',
        status: 'verified',
        path: 'AutoDL实验/tool/tool.py',
        sha256: sha.toUpperCase(),
        purpose: 'x',
        evidence: [{ path: 'AutoDL实验/框架/verification/ev.txt', scope: 'x' }],
      },
    ],
  }
  const report = gapReport(registry, 'remote_execute', { root })
  assert.equal(report.checks[0].current.state, 'current_valid')
  assert.equal(report.usable, 'upper')
  await fs.rm(root, { recursive: true, force: true })
})

test('mutation：在 temp 副本里关掉「非已知入口先硬拒」，对应反例必须变红（不改真源码）', async () => {
  const source = await fs.readFile(path.join(import.meta.dirname, 'catalog-core.mjs'), 'utf8')
  const mutated = source.replace('if (!executedKnown) {', 'if (false && !executedKnown) {')
  assert.notEqual(mutated, source, 'mutation 必须真的改到源码')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-mutant-'))
  const mutantPath = path.join(dir, 'catalog-core.mut.mjs')
  await fs.writeFile(mutantPath, mutated)
  const mutant = await import(pathToFileURL(mutantPath).href)
  const bypasses = ['ssh root@h tool_exec.py', 'python temp/evil.py --machine 176 --label tool_exec.py']
  for (const command of bypasses) {
    assert.equal(mutant.classify(command).allow, true, `mutant 应放行（证明测试能抓到这个破坏）：${command}`)
    assert.equal(classify(command).allow, false, `真源码必须拒绝：${command}`)
  }
  await fs.rm(dir, { recursive: true, force: true })
})

// ---------------------------------------------------------------- round9（2c round8 P1：脚本块）

test('PowerShell 脚本块里的执行体不能被只读前缀背书（P1）', () => {
  const bad = [
    'Where-Object { ssh root@h } -InputObject 1',
    'Where-Object -FilterScript { ssh root@h }',
    '& { ssh root@h }',
    '&{ssh root@h}',
    'Where-Object { power_on } -InputObject 1',
    'Where-Object { (ssh root@h) }',
    'Where-Object { { ssh root@h } }',
    'Where-Object { bash -c "ssh root@h" }',
    'Where-Object { ssh root@h',
  ]
  for (const command of bad) {
    assert.equal(classify(command).allow, false, `${command} 必须拒绝`)
  }
  // 常用纯过滤仍是只读；引号里的 {power_on} 与受控 payload JSON 不误杀
  assert.equal(classify('Get-Process | Where-Object { $_.CPU -gt 1 }').klass, 'read-only')
  assert.equal(classify('Where-Object { $_.Name -like "a*" }').klass, 'read-only')
  assert.equal(classify('Where-Object { $_.Name -eq "x" -or $_.CPU -gt 2 }').allow, true)
  assert.equal(classify('grep -n "{power_on}" x.log').klass, 'read-only')
  assert.equal(
    classify(`python AutoDL实验/tool/tool_exec.py --action a --params '{"power_on": true}'`).klass,
    'controlled',
  )
})

test('mutation：关掉脚本块扫描后，{ ssh } 反例必须变红（temp 副本，不改真源码）', async () => {
  const source = await fs.readFile(path.join(import.meta.dirname, 'catalog-core.mjs'), 'utf8')
  const mutated = source.replace('    const blockDenied = scriptBlockDeny(text)\n    if (blockDenied !== null) return blockDenied', '    const blockDenied = null\n    if (blockDenied !== null) return blockDenied')
  assert.notEqual(mutated, source, 'mutation 必须真的改到源码')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tc-block-mutant-'))
  const mutantPath = path.join(dir, 'catalog-core.mut.mjs')
  await fs.writeFile(mutantPath, mutated)
  const mutant = await import(pathToFileURL(mutantPath).href)
  for (const command of ['Where-Object { ssh root@h } -InputObject 1', '& { ssh root@h }']) {
    assert.equal(mutant.classify(command).allow, true, `mutant 应放行：${command}`)
    assert.equal(classify(command).allow, false, `真源码必须拒绝：${command}`)
  }
  await fs.rm(dir, { recursive: true, force: true })
})

// ---------------------------------------------------------------- round10（真正的“实际脚本”解析）

test('实际脚本只看首 token 的 python 与脚本参数，不扫描 payload（round8 P1 同因收尾）', () => {
  // 修前红：ssh 后面的 python 会被旧 regex 扫到 → controlled 放行
  assert.equal(classify('ssh root@h python tool_exec.py --exp e').allow, false)
  assert.equal(classify('ssh root@h python tool_exec.py --exp e').klass, 'direct-remote')
  // 修前红：payload 里的 tool_exec.py 被当成脚本 → controlled 放行
  const inline = classify(`python -c "print('tool_exec.py')" --label power_on`)
  assert.equal(inline.allow, false)
  // -m 不是 .py 入口，不能给受控豁免
  assert.notEqual(classify('python -m tool_exec --exp e').klass, 'controlled')
  // 真受控：单/双引号路径 + flags 都要认
  assert.equal(classify('python -X utf8 -B AutoDL实验/tool/tool_exec.py --action power_on').klass, 'controlled')
  assert.equal(classify('python -X utf8 -B "AutoDL实验/tool/tool_exec.py" --action power_on').klass, 'controlled')
  assert.equal(classify(`python -X utf8 -B 'AutoDL实验/tool/tool_exec.py' --action power_on`).klass, 'controlled')
  // PowerShell 调用运算符 + 带引号的 python 路径
  assert.equal(classify('& "C:/Python/python.exe" "C:/work/tool_exec.py" --exp e').klass, 'controlled')
})

// ---------------------------------------------------------------- round11（KNOWN_ENTRY 末尾锚定、无开头 ^）

test('KNOWN_ENTRY 必须精确整个 basename：evil_tool_exec.py 不能冒充受控入口', () => {
  // 修前红：以 tool_exec.py 结尾的 evil_tool_exec.py 会命中 known → 跳过 hardDeny → unknown 放行
  const evilTool = classify('python temp/evil_tool_exec.py --machine 176')
  assert.equal(evilTool.allow, false)
  const evilPreflight = classify('python temp/evil_launch_preflight.py --serve-lora x')
  assert.equal(evilPreflight.allow, false)
  // 真入口不受影响
  assert.equal(classify('python AutoDL实验/tool/tool_exec.py --action power_on').klass, 'controlled')
  assert.equal(classify('python AutoDL实验/tool/tool_registry.py check --id x').allow, true)
})

// ---------------------------------------------------------------- round12（纯文案）

test('文案统一：登记不等于已验证 / 一次性首次验证许可 / 不自动重试（R402 口径）', () => {
  const hint = ACCEPTANCE_HINTS[1]
  assert.match(hint, /登记不等于已验证/)
  assert.match(hint, /experimental 或源码漂移默认拒/)
  assert.match(hint, /一次性首次验证许可/)
  assert.match(hint, /经 tool_exec 执行一次/)
  assert.match(hint, /失败\/超时也不自动重试/)
  assert.match(hint, /不自动 verify/)
  assert.match(hint, /prepare\/authorize\/status 只本地/)
  assert.match(hint, /M12 沉默通道未实现/)
  const route = routeHint('power_on')
  assert.match(route, /默认都要 verify/)
  assert.match(route, /一次性首次验证许可/)
  const gap = gapReport({ tools: [] }, 'power_on').next.join('\n')
  assert.match(gap, /默认都要 verify/)
  assert.match(gap, /一次性首次验证许可/)
})
