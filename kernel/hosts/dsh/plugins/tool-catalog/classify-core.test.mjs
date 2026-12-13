// GENERATED-BY: r106 command-guard（DSH agent，2026-12-10）
// PURPOSE: classify-core 的离线窄夹具 —— 5 个当前合法门类的正反控、只读扩展（Format-List/git/Get-Item/Get-FileHash）、
//          读文件正文不误伤、直接高风险与启动旗标仍拒、payload 文件名不冒充受控入口、复合命令不靠只读前缀漏过、
//          unknown 只表示「判不了」且轮末统计不混、portable 复制与源文件逐字一致。
// ORIGIN: kernel/adapters/dsh-source/dsh-tool-catalog/catalog-core.test.mjs 的分类用例（重新分组；⛔ 不复制 gap/scaffold 用例）
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { classify, SHELL_TOOLS, turnReminderText } from './classify-core.mjs'

/** 断言放行且命中指定类别。 */
function expectAllow(command, klass) {
  const verdict = classify(command)
  assert.equal(verdict.allow, true, `${command} 应放行，实际 ${verdict.klass}（${verdict.why}）`)
  if (klass !== undefined) assert.equal(verdict.klass, klass, `${command} 应为 ${klass}，实际 ${verdict.klass}`)
  assert.equal(verdict.message, undefined, `${command} 放行时不该带拒绝文案`)
}

/** 断言拒绝且命中指定类别，并带可执行出口。 */
function expectDeny(command, klass) {
  const verdict = classify(command)
  assert.equal(verdict.allow, false, `${command} 应拒绝，实际 ${verdict.klass}（${verdict.why}）`)
  if (klass !== undefined) assert.equal(verdict.klass, klass, `${command} 应为 ${klass}，实际 ${verdict.klass}`)
  assert.equal(typeof verdict.message, 'string', `${command} 必须带拒绝文案`)
  assert.match(verdict.message, /launch_preflight|tool_exec/, `${command} 的拒绝文案必须给出下一步`)
}

test('门类①受控执行：tool_exec 放行；拼进 ssh 的复合命令整体拒绝', () => {
  expectAllow('python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp exp-1 --action train-once --execute', 'controlled')
  expectAllow('python -X utf8 -B "AutoDL实验/tool/tool_exec.py" --action power_on --exp e', 'controlled')
  expectDeny('python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute; ssh root@host', 'direct-remote')
  expectDeny('ssh root@host; python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute', 'direct-remote')
})

test('门类②启动前置：launch_preflight 放行；拼进 scp 的复合命令整体拒绝', () => {
  expectAllow('python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp exp-1 --print-ssh', 'preflight')
  expectDeny('python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp e --print-ssh; scp x root@host:/root/', 'direct-remote')
})

test('门类③安全停机：power_off / taskkill / safety-stop 放行；拼进 ssh 的复合命令整体拒绝', () => {
  expectAllow('& "C:/tools/autodl.ps1" power_off M1机', 'safety-stop')
  expectAllow('python -X utf8 -B AutoDL实验/tool/rsh.py safety-stop', 'safety-stop')
  expectAllow('taskkill /PID 1234 /F', 'safety-stop')
  expectAllow('Stop-Process -Id 1234', 'safety-stop')
  expectDeny('& "C:/tools/autodl.ps1" power_off M1机; ssh root@host', 'direct-remote')
})

test('门类④只读查看：Get-FileHash | Format-List、git status、git worktree list 都是只读且不误拒', () => {
  const readOnly = [
    'Get-FileHash temp/x.bin | Format-List hash',
    'Get-FileHash temp/x.bin -Algorithm sha256 | Format-List',
    'Get-Item temp/x.bin | Format-List Name,Length',
    'Get-Content notes.md | Format-List',
    'git status',
    'git status --short -- AutoDL实验/tool/exp_launch.py',
    'git worktree list',
    'git log -n 3',
    'git diff --stat',
  ]
  for (const command of readOnly) expectAllow(command, 'read-only')
  // 写方向的 git 子命令不在只读白名单里：放行但不冒充只读（unknown，需人工判断）。
  const write = classify('git worktree add ../x -b b')
  assert.equal(write.allow, true)
  assert.equal(write.klass, 'unknown')
})

test('门类⑤本地脚本：仓库内只读分析单独成类；带启动旗标/远端语义的不被本地类掩护', () => {
  expectAllow('python -X utf8 -B temp/read_subsession.py "C:/sessions/x"', 'local-script')
  expectAllow('python -X utf8 -B AutoDL实验/tool/trace_judge.py --trace temp/x.json', 'local-script')
  const remote = classify('python -X utf8 -B temp/remote_tail.py 25')
  assert.equal(remote.allow, true)
  assert.equal(remote.klass, 'unknown', '名字带 remote 的本地脚本不得归成 local-script')
  expectDeny('python temp/run_stage2.py --machine M1机', 'topic-launch-script')
})

test('读文件正文里提到 ssh / 安全停机：命令本身只读，放行', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'r106-readonly-'))
  const file = path.join(dir, 'notes.md')
  await fs.writeFile(file, 'ssh root@host\n& autodl.ps1 power_on M4机\ntaskkill /F\n', 'utf8')
  expectAllow(`Get-Content "${file}"`, 'read-only')
  expectAllow(`Select-String -LiteralPath "${file}" -Pattern "ssh|power_on"`, 'read-only')
  expectAllow(`cat "${file}"`, 'read-only')
  await fs.rm(dir, { recursive: true, force: true })
})

test('真正直接高风险：ssh/scp/paramiko/power_on/启动旗标一律拒', () => {
  expectDeny('ssh -p 23456 root@connect.autodl.com', 'direct-remote')
  expectDeny('scp temp/demo.tar root@host:/root/', 'direct-remote')
  expectDeny('python -c "import paramiko; c=paramiko.SSHClient()"', 'direct-remote')
  expectDeny('curl -X POST https://api.autodl.com/api/v1/instance/power_on', 'direct-power-on')
  expectDeny('& "C:/tools/autodl.ps1" power_on M4机', 'direct-power-on')
  expectDeny('python temp/nocard/nocard_on.py --machine M1机', 'direct-power-on')
  expectDeny('python temp/run_stage2.py --scope 37 --machine M1机', 'topic-launch-script')
  expectDeny('python temp/evil_tool_exec.py --serve-lora x', 'topic-launch-script')
  // 源 core 会把 exp_launch 当受控评测入口直接放行；当前授权只到 launch_preflight/tool_exec，⛔ 不照搬扩大。
  expectDeny('python AutoDL实验/tool/exp_launch.py --exp e --machine M1机', 'topic-launch-script')
})

test('受控入口文件名只出现在 payload / 相似 basename：不冒充 controlled', () => {
  const payload = classify('python temp/evil.py --exp e --label tool_exec.py')
  assert.equal(payload.allow, true)
  assert.notEqual(payload.klass, 'controlled', 'payload 里出现 tool_exec.py 不得被当受控入口')
  expectDeny('python temp/evil.py --machine 176 --label tool_exec.py', 'topic-launch-script')
  expectDeny('python temp/evil_tool_exec.py --machine 176', 'topic-launch-script')
  expectDeny('python temp/evil_launch_preflight.py --serve-lora x', 'topic-launch-script')
  const inline = classify('python -c "print(\'tool_exec.py\')"')
  assert.equal(inline.klass, 'unknown', '-c 内联脚本不是受控入口')
  // 真入口的 payload 归 tool_exec 内部 gate 管：--action power_on 仍然 controlled。
  expectAllow('python AutoDL实验/tool/tool_exec.py --action power_on --exp e', 'controlled')
})

test('复合命令：含真 ssh/power_on/启动旗标不因只读前缀或引号 payload 漏过', () => {
  expectDeny('ls; ssh root@host', 'direct-remote')
  expectDeny('Get-Content x.log; & "C:/tools/autodl.ps1" power_on M4机', 'direct-power-on')
  expectDeny('cat AutoDL实验/tool/rsh.py; scp x root@host:/root/', 'direct-remote')
  expectDeny('echo hi | ssh host', 'direct-remote')
  expectDeny('echo "tool_exec.py"; python temp/evil.py --machine 176', 'topic-launch-script')
  // 引号内的 | 不切分：只读诊断不误杀。
  expectAllow('Select-String -LiteralPath x.md -Pattern "ssh|power_on"', 'read-only')
})

test('复合命令里没有可证明的直接高风险：放行并归 unknown（不再以格式名义拒）', () => {
  const remove = classify('Get-ChildItem | Remove-Item -Recurse -Force')
  assert.equal(remove.allow, true, 'Remove-Item 不属于本层定义的直接高风险（开机/远端/启动脚本）')
  assert.equal(remove.klass, 'unknown')
  const mixed = classify('python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp e --action a --execute; echo done')
  assert.equal(mixed.allow, true)
  assert.notEqual(mixed.klass, 'controlled', '复合命令不把整条宣称成受控执行')
  assert.equal(mixed.klass, 'unknown')
  // 安全停机拼上无害子句仍按停机放行（M8：停机不等登记）；但拼 ssh 已在上一组拒绝。
  expectAllow('& "C:/tools/autodl.ps1" power_off M1机; echo done', 'safety-stop')
})

test('unknown 只表示判不了：放行、文案要求人工判断，且轮末不把它算成高风险', () => {
  const build = classify('npm run build')
  assert.equal(build.allow, true)
  assert.equal(build.klass, 'unknown')
  assert.match(build.why, /判不了|需人工判断/)
  const loop = classify('for i in 1..3; do echo $i; done')
  assert.equal(loop.allow, true)
  assert.equal(loop.klass, 'unknown')

  assert.equal(turnReminderText({ denied: 0, unknown: 0, controlled: 0 }), null)
  const unknownOnly = turnReminderText({ denied: 0, unknown: 2 })
  assert.ok(unknownOnly)
  assert.match(unknownOnly, /需人工判断/)
  assert.doesNotMatch(unknownOnly, /高风险命令被拒/)
  assert.doesNotMatch(unknownOnly, /[2-9] 条高风险/)
  const both = turnReminderText({ denied: 1, unknown: 1, deniedClasses: { 'direct-remote': 1 } })
  assert.match(both, /1 条[^\n]*高风险命令被拒/)
  assert.match(both, /需人工判断/)
  assert.doesNotMatch(both, /2 条[^\n]*高风险命令被拒/)
})

test('空命令与非 shell 口径：classify 不认识工具名，空串放行且不误伤', () => {
  for (const value of ['', '   ', null, undefined]) {
    const verdict = classify(value)
    assert.equal(verdict.allow, true)
    assert.equal(verdict.klass, 'none')
  }
  assert.equal(SHELL_TOOLS.has('pwsh'), true)
  assert.equal(SHELL_TOOLS.has('read'), false)
  assert.equal(SHELL_TOOLS.has('write'), false)
})

// ---------------------------------------------------------------- 复用可核（portable 复制不是重写）

/** 按「顶层函数起始行 → 紧随的列 0 关闭花括号行」截取函数整段（本仓库源码风格固定）。 */
function functionSource(text, name) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => line.startsWith(`export function ${name}(`))
  if (start < 0) return ''
  let end = start + 1
  while (end < lines.length && lines[end].trim() !== '}') end += 1
  if (end >= lines.length) return ''
  return lines.slice(start, end + 1).join('\n')
}

test('portable 复制可核：未改动的纯函数与源 core 逐字一致（不是重写）', async () => {
  const ours = await fs.readFile(new URL('./classify-core.mjs', import.meta.url), 'utf8')
  const source = await fs.readFile(
    new URL('../../../../adapters/dsh-source/dsh-tool-catalog/catalog-core.mjs', import.meta.url),
    'utf8',
  )
  for (const fn of [
    'commandOf',
    'pythonScriptOf',
    'splitClauses',
    'extractScriptBlocks',
    'extractSubstitutions',
    'executedScriptOf',
    'stripLeadingRedirections',
    'localScriptOf',
  ]) {
    const copied = functionSource(ours, fn)
    assert.notEqual(copied, '', `${fn} 在 portable 模块里必须存在`)
    assert.equal(copied, functionSource(source, fn), `${fn} 必须与源文件逐字一致（复制，不是重写）`)
  }
})
