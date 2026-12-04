// GENERATED-BY: portable migration (DSH agent, 2026-12-04 +08:00)
// LAST-EDIT: portable migration (DSH agent, 2026-12-04 +08:00)
// PURPOSE: 用**真实 CLI** 复现 gen-profile-patch 对本插件的接线边界：默认只生成「关」模板、显式 enabled:true 被拒、
//   缺 pluginPath / pluginPath 不是绝对路径被拒、目录自动补 index.js 并落到 `name:` 上。
// ORIGIN: none（本插件交付要求；生成器实现见 ../../tools/gen-profile-patch.mjs，⛔ 本文件不改它、只当黑盒调用）
// CUMULATIVE-DELTA: 首版。⛔ 不联网、不写 profile、不安装任何东西：部署参数写进系统临时目录，
//   生成结果只走 stdout，全程不传 --out。
//
// 用法：node selftest-gen-wiring.mjs

import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLI = path.resolve(HERE, '..', '..', 'tools', 'gen-profile-patch.mjs')
// workspace 用中性夹具绝对路径：只有「绝对」这件事是生成器的要求，具体目录不重要。
const WORKSPACE = path.resolve('__fixture__', 'workspace')
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'question-handoff-gen-'))
let fileIndex = 0

let passed = 0
const failures = []

/**
 * 跑一次生成器 CLI（黑盒）。
 * @param {object} deployment 部署参数对象。
 * @param {string[]} [extraArgs] 追加参数（例如 --only）。
 * @returns {{status:number|null,stdout:string,stderr:string}} 进程结果。
 */
function runCli(deployment, extraArgs = []) {
  fileIndex += 1
  const file = path.join(tmpDir, `deployment-${fileIndex}.json`)
  fs.writeFileSync(file, JSON.stringify(deployment), 'utf8')
  const result = spawnSync(process.execPath, [CLI, '--deployment', file, ...extraArgs], {
    encoding: 'utf8',
    cwd: HERE,
    windowsHide: true,
  })
  if (result.error) throw new Error(`CLI 没跑起来：${result.error.message}`)
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

/**
 * 单一插件的部署参数。
 * @param {object} plugin question-handoff 的配置。
 * @returns {object} deployment。
 */
function deploy(plugin) {
  return { workspace: WORKSPACE, plugins: { 'question-handoff': plugin } }
}

/**
 * 同步检查：失败只记录，不中断后面。
 * @param {string} label 检查名。
 * @param {Function} fn 检查体。
 * @returns {void}
 */
function check(label, fn) {
  try {
    fn()
    passed += 1
    console.log(`  ok   ${label}`)
  } catch (error) {
    failures.push(`${label}: ${error.message}`)
    console.log(`  FAIL ${label}\n       ${error.message}`)
  }
}

console.log('question-handoff × gen-profile-patch 接线自检（真实 CLI）')

check('生成器 CLI 存在（本插件只当黑盒调用，不修改它）', () => {
  assert.ok(fs.existsSync(CLI), `找不到 ${CLI}`)
  const text = fs.readFileSync(CLI, 'utf8')
  assert.match(text, /'question-handoff'/, '生成器必须已登记 question-handoff')
})

check('默认参数（不给 enabled）：只生成关闭模板 + projects[workspace] + 默认服务名', () => {
  const result = runCli(deploy({ pluginPath: HERE }))
  assert.equal(result.status, 0, `应生成成功，实际退出码 ${result.status}：${result.stderr}`)
  const out = result.stdout
  assert.match(out, /- id: question-handoff/, '必须生成 question-handoff 条目')
  assert.match(out, /^\s*enabled: false$/m, '必须是 enabled: false')
  assert.match(out, /^\s*observerService: 'goalObserver'$/m, '默认观察者服务名')
  assert.match(out, /^\s*bindingService: 'questionHandoffBindings'$/m, '默认绑定服务名')
  assert.match(out, /^\s*repairService: 'frameworkRepair'$/m, '默认修复服务名')
  assert.ok(out.includes(WORKSPACE), 'projects 必须是部署侧 workspace')
  assert.match(out, /^\s*projects:$/m)
})

check('pluginPath 给目录：自动补 index.js（不是 .mjs），路径原样进 name', () => {
  const result = runCli(deploy({ pluginPath: HERE }))
  assert.equal(result.status, 0, result.stderr)
  const expected = `${HERE.replace(/[\\/]+$/, '')}/index.js`
  assert.ok(result.stdout.includes(`name: '${expected}'`), `name 应为目录 + /index.js，实际输出：\n${result.stdout}`)
})

check('显式 enabled:true：被拒（exit 1），且不产出任何生成物', () => {
  const result = runCli(deploy({ enabled: true, pluginPath: HERE }))
  assert.equal(result.status, 1, `必须是输入不合法退出码 1，实际 ${result.status}`)
  assert.match(result.stderr, /question-handoff/, '拒绝理由必须点名插件')
  assert.match(result.stderr, /关闭模板|不能启用|缺少兼容观察者/, '拒绝理由必须说明当前缺依赖')
  assert.equal(result.stdout.trim(), '', '被拒时不得往 stdout 输出生成物')
})

check('缺 pluginPath：被拒（exit 1）并点名 pluginPath 必须是绝对路径', () => {
  const result = runCli(deploy({}))
  assert.equal(result.status, 1, `实际退出码 ${result.status}`)
  assert.match(result.stderr, /question-handoff\.pluginPath 必须是本地源码绝对路径/)
  assert.equal(result.stdout.trim(), '', '被拒时不得输出生成物')
})

check('pluginPath 是相对路径：同样被拒（exit 1）', () => {
  const result = runCli(deploy({ pluginPath: 'plugins/question-handoff' }))
  assert.equal(result.status, 1, `实际退出码 ${result.status}`)
  assert.match(result.stderr, /question-handoff\.pluginPath 必须是本地源码绝对路径/)
})

check('--only question-handoff：只产出一个条目（不夹带别的插件）', () => {
  const result = runCli(deploy({ pluginPath: HERE }), ['--only', 'question-handoff'])
  assert.equal(result.status, 0, result.stderr)
  const blocks = result.stdout.split('- insert:').length - 1
  assert.equal(blocks, 1, `只该有 1 个 insert，实际 ${blocks}`)
  assert.match(result.stdout, /- id: question-handoff/)
})

check('生成≠生效：全程没有 --out，没有写 profile，也没有创建部署文件以外的产物', () => {
  const files = fs.readdirSync(tmpDir)
  assert.ok(files.every(name => name.endsWith('.json')), `临时目录里只该有部署参数，实际：${files.join(', ')}`)
})

check('清理临时部署参数', () => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

console.log(`\nquestion-handoff × gen-profile-patch：${passed} 通过，${failures.length} 失败`)
if (failures.length > 0) {
  process.exitCode = 1
  for (const failure of failures) console.log(`  - ${failure}`)
}
