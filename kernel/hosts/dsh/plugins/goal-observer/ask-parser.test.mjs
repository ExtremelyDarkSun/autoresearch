// GENERATED-BY: DSH agent, 2026-12-11
// PURPOSE: 验证观察者解析不丢问题、选项或伪造批准。
// ORIGIN: parseDecision 现有接口及导出源 ask.q/options 字段。
// CUMULATIVE-DELTA: 首次增加 ask 丢失的正反测试。
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDecision } from './observer-core.mjs'
const parse = extra => parseDecision(JSON.stringify({ action: 'continue', instruction: '继续本地核验', ...extra }))
test('合法问题保留完整有序选项与尾部费用', () => {
  const ask = [{ q: '是否运行？最高费用100元', options: ['no=暂不运行', 'yes=运行，最高费用100元'] }]
  assert.deepEqual(parse({ ask }).ask, ask)
})
test('对象选项完整保留嵌套条件，不把标签当完整选项', () => {
  const ask = [{ q: '选择', options: [{ key: 'a', label: '运行', detail: { cost: 100 } }] }]
  assert.deepEqual(parse({ ask }).ask, ask)
})
test('超长文本保留原文，解析层不悄悄截掉尾部限制', () => {
  const q = '条件'.repeat(600) + '费用不得超过100元'
  assert.equal(parse({ ask: [{ q, options: ['a=否'] }] }).ask[0].q, q)
})
test('坏问题丢弃而不作废继续指令，不接受模型自报批准字段', () => {
  const result = parse({ ask: [null, [], { q: '' }, { q: '有效', allowed: true, selectedOption: 'yes', options: ['yes=同意'] }] })
  assert.equal(result.action, 'continue')
  assert.deepEqual(result.ask, [{ q: '有效', options: ['yes=同意'] }])
})
test('无ask保持旧返回形状，结束决策不携带问题', () => {
  assert.deepEqual(parse({}), { action: 'continue', instruction: '继续本地核验', evidence: '' })
  assert.equal(parseDecision(JSON.stringify({action: 'complete', evidence: '证据', ask: [{q:'问'}]})).ask, undefined)
})
