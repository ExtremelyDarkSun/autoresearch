// GENERATED-BY: DSH agent, 2026-12-11
// LAST-EDIT: 2026-12-12（r404 H12）：补有效 q 的不可解析选项计数、模型自报字段不可降级、submit 元数据保留。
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
// ── r404 H12：有效 q 的不可解析选项分类（只计数，不归一化、不丢原始选项） ──────────────
test('含 label 的简单对象与字符串选项保持原完整 options 与嵌套值，不引入 unparsedOptions', () => {
  const ask = [{ q: '选择运行方式，最高费用100元', options: [
    { key: 'a', label: '直接运行', detail: { cost: 100, scope: '本地' } },
    'b=暂不运行，保留现场',
  ] }]
  const result = parse({ ask })
  assert.deepEqual(result.ask, ask)                       // 旧返回形状：没有 unparsedOptions 键
  assert.equal('unparsedOptions' in result.ask[0], false)
})
test('null/数字/数组/空串/空对象逐条计入实际条数，原 q 与完整 options 不丢', () => {
  const q = '是否运行？最高费用100元'
  const options = [null, 7, ['x=数组'], '', {}]
  const result = parse({ ask: [{ q, options }] })
  assert.equal(result.ask[0].unparsedOptions, 5)           // 显式期望：null/7/数组/空串/空对象 共 5
  assert.equal(result.ask[0].q, q)
  assert.deepEqual(result.ask[0].options, options)
})
test('模型自报 unparsed/allowed/selectedOption 不降低实际计数、不产生批准字段', () => {
  const result = parse({ ask: [{
    q: '是否运行？', options: [null, { label: '运行' }],
    unparsedOptions: 0, unparsed: 0, allowed: true, selectedOption: 'yes',
  }] })
  assert.equal(result.ask[0].unparsedOptions, 1)           // 只数实际 raw options：null 一条
  assert.equal('allowed' in result.ask[0], false)
  assert.equal('selectedOption' in result.ask[0], false)
  assert.equal('unparsed' in result.ask[0], false)
})
test('submit 带不可解析选项仍保留 submit/restart 元数据，不改变分类入口', () => {
  const result = parse({ ask: [{ q: '是否线上提交？', options: [null], submit: true, restart: true, requiresHuman: true }] })
  assert.equal(result.ask[0].submit, true)
  assert.equal(result.ask[0].restart, true)
  assert.equal(result.ask[0].requiresHuman, true)
  assert.equal(result.ask[0].unparsedOptions, 1)
  assert.deepEqual(result.ask[0].options, [null])
})
