// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:15 +08:00)
// LAST-EDIT: session-<UUID> (DSH agent, 2026-11-26 15:38 +08:00)
// PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 17:15 +08:00)
// PURPOSE: stream.mjs 的离线验收：碎片、整块、只 block-end、异常、超限、编码、多块、allow、混合链接、消息/stream 一致、tool-call 不动。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-11-26：按「只删那条未审链接、正文保留」的口径重写断言，新增 LINK_REMOVED 与跨块兜底用例。此前：首版，node 自带 test runner，无外部依赖。
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_MAX_BYTES,
  LINK_REMOVED,
  REPLACEMENT,
  StatusReviewError,
  findStatusTargets,
  guardStream,
  rewriteText,
} from './stream.mjs'

const allowNothing = () => false

function source(chunks) {
  return (async function* () {
    for (const chunk of chunks) yield chunk
  })()
}

function asStream(input) {
  return input !== null && typeof input === 'object' && typeof input[Symbol.asyncIterator] === 'function'
    ? input
    : source(input)
}

function throwingSource(chunks, error) {
  return (async function* () {
    for (const chunk of chunks) yield chunk
    throw error
  })()
}

async function collect(chunks, options = {}) {
  const out = []
  for await (const chunk of guardStream(asStream(chunks), { allowReportPath: allowNothing, ...options })) out.push(chunk)
  return out
}

async function collectCounted(chunks, options = {}) {
  const out = []
  let error
  try {
    for await (const chunk of guardStream(asStream(chunks), { allowReportPath: allowNothing, ...options })) out.push(chunk)
  } catch (caught) {
    error = caught
  }
  return { out, error }
}

/** 复刻 BlockAssembler：有 block-end 用整块，否则用累加 delta。 */
function assemble(chunks) {
  const partials = new Map()
  const order = []
  const ensure = (index, type) => {
    let partial = partials.get(index)
    if (partial === undefined) {
      partial = { type, text: '', args: '', block: undefined, id: undefined, name: undefined }
      partials.set(index, partial)
      order.push(index)
    }
    return partial
  }
  for (const chunk of chunks) {
    switch (chunk.type) {
      case 'block-start':
        ensure(chunk.index, chunk.blockType)
        break
      case 'text-delta': {
        const partial = ensure(chunk.index, 'text')
        if (partial.block === undefined) partial.text += chunk.text
        break
      }
      case 'reasoning-delta': {
        const partial = ensure(chunk.index, 'reasoning')
        if (partial.block === undefined) partial.text += chunk.text
        break
      }
      case 'tool-call-delta': {
        const partial = ensure(chunk.index, 'tool-call')
        if (partial.block === undefined) {
          partial.id = chunk.id
          if (chunk.name !== undefined) partial.name = chunk.name
          partial.args += chunk.argumentsDelta
        }
        break
      }
      case 'block-end': {
        const partial = ensure(chunk.index, chunk.block.type)
        if (partial.block === undefined) partial.block = chunk.block
        break
      }
      default:
        break
    }
  }
  return order.map((index) => {
    const partial = partials.get(index)
    if (partial.block !== undefined) return partial.block
    if (partial.type === 'text') return { type: 'text', text: partial.text }
    if (partial.type === 'reasoning') return { type: 'reasoning', text: partial.text }
    return { type: 'tool-call', id: partial.id, name: partial.name, arguments: partial.args }
  })
}

function messageText(chunks) {
  return assemble(chunks).filter((block) => block.type === 'text').map((block) => block.text).join('')
}

function deltaText(chunks) {
  const byIndex = new Map()
  for (const chunk of chunks) {
    if (chunk.type === 'text-delta') byIndex.set(chunk.index, (byIndex.get(chunk.index) ?? '') + chunk.text)
  }
  return byIndex
}

function blockText(chunks) {
  const byIndex = new Map()
  for (const chunk of chunks) {
    if (chunk.type === 'block-end' && chunk.block?.type === 'text') byIndex.set(chunk.index, chunk.block.text)
  }
  return byIndex
}

function assertConsistent(chunks) {
  const deltas = deltaText(chunks)
  const blocks = blockText(chunks)
  for (const [index, text] of blocks) assert.equal(deltas.get(index) ?? '', text, `块 ${index} 的 delta 与 block-end 文本不一致`)
  for (const [index, text] of deltas) if (blocks.has(index)) assert.equal(blocks.get(index), text, `块 ${index} 的 block-end 与 delta 不一致`)
}

function assertNoStatusAnywhere(chunks) {
  const serialized = JSON.stringify(chunks)
  assert.equal(/status\.md/i.test(serialized), false, `输出里仍能看到 STATUS.md：${serialized.slice(0, 400)}`)
}

/** 不变量：重写后的正文里，再扫一遍不应有未审目标。 */
function assertNoBlockedTarget(text) {
  const again = findStatusTargets(text, () => false)
  assert.equal(again.blocked.length, 0, `重写后仍留未审目标：${JSON.stringify(again.blocked)} / ${text.slice(0, 200)}`)
}

const finish = (reason = { kind: 'stop' }, extra = {}) => ({ type: 'finish', reason, ...extra })
const usage = { type: 'usage', usage: { inputTokens: 3, outputTokens: 4 } }

test('默认上限是 2 MiB', () => {
  assert.equal(DEFAULT_MAX_BYTES, 2 * 1024 * 1024)
})

test('缺少 allowReportPath 时直接拒绝（不默认放行）', async () => {
  await assert.rejects(
    async () => {
      for await (const _ of guardStream(source([finish()]), {})) { /* 不应到达 */ }
    },
    (error) => error instanceof TypeError,
  )
})

test('碎片：链接被拆到多个 text-delta 也只移除那条链接，正文保留', async () => {
  const pieces = ['看这里 ', '[专题](', 'temp/STA', 'TUS', '.md', ')', ' 末尾']
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    ...pieces.map((text) => ({ type: 'text-delta', index: 0, text })),
    { type: 'block-end', index: 0, block: { type: 'text', text: pieces.join('') } },
    finish(),
  ]
  const out = await collect(chunks)
  assert.equal(messageText(out), `看这里 ${LINK_REMOVED} 末尾`)
  assert.equal(deltaText(out).get(0), `看这里 ${LINK_REMOVED} 末尾`)
  assertNoBlockedTarget(messageText(out))
  assertConsistent(out)
})

test('完整原块：只有 block-end、没有任何 delta 也能重写并补齐 delta', async () => {
  const text = '章节见 temp/STATUS.md 第 3 节'
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    finish(),
  ]
  const out = await collect(chunks)
  assert.equal(messageText(out), `章节见 ${LINK_REMOVED} 第 3 节`)
  assert.equal(deltaText(out).get(0), `章节见 ${LINK_REMOVED} 第 3 节`)
  assertConsistent(out)
  assertNoBlockedTarget(messageText(out))
})

test('只 block-end + core 签发快照路径：原样放行并保留 replayState', async () => {
  const reportPath = '<WORKSPACE_ROOT>/temp/topic_reports/abc/STATUS.md'
  const text = `已审阅：[快照](${reportPath})`
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    finish({ kind: 'stop' }, { replayState: { blocks: [{ type: 'text', text }] } }),
  ]
  const seen = []
  const out = await collect(chunks, {
    allowReportPath: (path) => {
      seen.push(path)
      return path === reportPath
    },
  })
  assert.equal(messageText(out), text)
  assert.deepEqual(out.at(-1), chunks.at(-1))
  assert.ok(seen.includes(reportPath), 'allowReportPath 应收到精确快照路径')
})

test('上游异常：不吐任何 chunk，原样抛出', async () => {
  const boom = new Error('boom')
  const { out, error } = await collectCounted(
    throwingSource([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'temp/STATUS.md' },
    ], boom),
  )
  assert.equal(out.length, 0)
  assert.equal(error, boom)
})

test('超限：不吐任何 chunk，抛 OVER_CAP', async () => {
  const { out, error } = await collectCounted([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'x'.repeat(4096) },
    finish(),
  ], { maxBytes: 256 })
  assert.equal(out.length, 0)
  assert.ok(error instanceof StatusReviewError)
  assert.equal(error.code, 'OVER_CAP')
})

test('缺 finish：不吐任何 chunk，抛 NO_FINISH', async () => {
  const { out, error } = await collectCounted([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '正常文本' },
  ])
  assert.equal(out.length, 0)
  assert.ok(error instanceof StatusReviewError)
  assert.equal(error.code, 'NO_FINISH')
})

test('编码与写法：百分号/反斜线/file:/html/代码段/引用式全部被销掉', async () => {
  const cases = [
    '见 temp%2FSTATUS.md 说明',
    '见 %53TATUS.md 说明',
    '见 temp\\STATUS.md 说明',
    '见 file:///C:/x/STATUS.md 说明',
    '见 <a href="temp/STATUS.md">专题</a>',
    '见 `temp/STATUS.md` 说明',
    '[r]: temp/STATUS.md',
    '见 [专题](STATUS.md)',
    '见 ./STATUS.md',
  ]
  for (const text of cases) {
    const chunks = [
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text },
      { type: 'block-end', index: 0, block: { type: 'text', text } },
      finish(),
    ]
    const out = await collect(chunks)
    assertNoBlockedTarget(messageText(out))
    assertConsistent(out)
  }
})

test('rewriteText：只动被拦的那条，已审快照与普通说明原样保留', () => {
  const allowed = 'C:/x/state/status_review/7f3a/STATUS.md'
  const allow = (path) => path === allowed
  const text = [
    `结论：数据。`,
    `已审快照：[报告](<${allowed}>)`,
    `未审页面：[页面](<temp/STATUS.md>)`,
    '正文里提到 STATUS.md 这个名字不算链接。',
  ].join('\n')
  const result = rewriteText(text, allow)
  assert.match(result.text, /已审快照：\[报告\]\(<C:\/x\/state\/status_review\/7f3a\/STATUS\.md>\)/)
  assert.match(result.text, /未审页面：〔未审链接已移除〕/)
  assert.match(result.text, /正文里提到 STATUS\.md 这个名字不算链接。/)
  assert.deepEqual(result.removed, ['temp/STATUS.md'])
  assert.equal(findStatusTargets(result.text, allow).blocked.length, 0, '重写后不应再有未审目标')
})

test('多块：STATUS 与 .md 被拆到两个 text 块（只在拼接后成立）才整条替换', async () => {
  const first = '详见 temp/STATUS'
  const second = '.md 第 3 节'
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: first },
    { type: 'block-end', index: 0, block: { type: 'text', text: first } },
    { type: 'block-start', index: 1, blockType: 'text' },
    { type: 'text-delta', index: 1, text: second },
    { type: 'block-end', index: 1, block: { type: 'text', text: second } },
    finish(),
  ]
  const out = await collect(chunks)
  assert.equal(messageText(out), REPLACEMENT)
  assert.equal(deltaText(out).get(0), REPLACEMENT)
  assert.equal(deltaText(out).get(1), '')
  assertConsistent(out)
  assertNoStatusAnywhere(out)
})

test('allow：只有精确快照路径放行，近似路径仍拦', async () => {
  const allowedPath = '<WORKSPACE_ROOT>/temp/topic_reports/abc/STATUS.md'
  const allow = (path) => path === allowedPath
  const allowedText = `快照 ${allowedPath}`
  const blockedText = '<WORKSPACE_ROOT>/temp/topic_reports/other/STATUS.md'

  const allowedOut = await collect([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: allowedText },
    { type: 'block-end', index: 0, block: { type: 'text', text: allowedText } },
    finish(),
  ], { allowReportPath: allow })
  assert.equal(messageText(allowedOut), allowedText)

  const blockedOut = await collect([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: blockedText },
    { type: 'block-end', index: 0, block: { type: 'text', text: blockedText } },
    finish(),
  ], { allowReportPath: allow })
  assert.equal(messageText(blockedOut), LINK_REMOVED)
})

test('allow：百分号编码的快照路径先解码再 exact 查', async () => {
  const allowedPath = '<WORKSPACE_ROOT>/temp/topic_reports/abc/STATUS.md'
  const encoded = '<LOCAL_ROOT>/<WORKSPACE_NAME>/temp/topic_reports/abc/STATUS.md'
  const out = await collect([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: `快照 ${encoded}` },
    { type: 'block-end', index: 0, block: { type: 'text', text: `快照 ${encoded}` } },
    finish(),
  ], { allowReportPath: (path) => path === allowedPath })
  assert.match(messageText(out), /topic_reports\/abc\/STATUS\.md$/)
})

test('一致性与不动 tool-call：链接被销掉、工具参数/usage/finish reason 原样', async () => {
  const args = JSON.stringify({ path: 'temp/STATUS.md', topic: 'combo-optimize' })
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '报告见 temp/STATUS.md' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '报告见 temp/STATUS.md' } },
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 1, id: 'call-1', name: 'submit_topic_report', argumentsDelta: args },
    { type: 'block-end', index: 1, block: { type: 'tool-call', id: 'call-1', name: 'submit_topic_report', arguments: args } },
    usage,
    finish({ kind: 'tool-calls' }, { replayState: { blocks: [] } }),
  ]
  const out = await collect(chunks)
  assert.equal(messageText(out), `报告见 ${LINK_REMOVED}`)
  assertConsistent(out)

  const toolDelta = out.find((chunk) => chunk.type === 'tool-call-delta')
  assert.equal(toolDelta.argumentsDelta, args)
  const toolBlock = out.find((chunk) => chunk.type === 'block-end' && chunk.block.type === 'tool-call')
  assert.deepEqual(toolBlock.block, chunks.at(-3).block)
  assert.deepEqual(out.find((chunk) => chunk.type === 'usage'), usage)
  assert.deepEqual(out.find((chunk) => chunk.type === 'finish').reason, { kind: 'tool-calls' })

  // 重写过文本 ⇒ 删除 opaque replayState，避免旧块回放。
  const settled = out.find((chunk) => chunk.type === 'finish')
  assert.equal(Object.hasOwn(settled, 'replayState'), false)
})

test('单纯讨论 STATUS.md（无路径）不拦', async () => {
  const text = 'STATUS.md 的格式由 scribe 维护，本轮不改。'
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    finish({ kind: 'stop' }, { replayState: { blocks: [] } }),
  ]
  const out = await collect(chunks)
  assert.deepEqual(out, chunks)
})

test('干净消息原样通过（含 replayState）', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '一切正常。' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '一切正常。' } },
    usage,
    finish({ kind: 'stop' }, { replayState: { blocks: [{ type: 'text', text: '一切正常。' }] } }),
  ]
  const out = await collect(chunks)
  assert.deepEqual(out, chunks)
})

test('中断：aborted finish 丢掉全部文本但不吐原文、不加提示语', async () => {
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'temp/STATUS.md 还没写完' },
    { type: 'block-end', index: 0, block: { type: 'text', text: 'temp/STATUS.md 还没写完' } },
    finish({ kind: 'aborted', failure: { message: 'cancelled', code: 'ABORTED' } }),
  ]
  const info = []
  const out = await collect(chunks, { onBlocked: (entry) => info.push(entry) })
  assert.equal(messageText(out), '')
  assert.equal(JSON.stringify(out).includes('STATUS'), false)
  assert.equal(JSON.stringify(out).includes(REPLACEMENT), false)
  assert.deepEqual(out.find((chunk) => chunk.type === 'finish').reason, { kind: 'aborted', failure: { message: 'cancelled', code: 'ABORTED' } })
  assert.equal(info.length, 1)
  assert.equal(info[0].reason, 'aborted')
})

test('onBlocked：报告未审原因、模式与被拦目标', async () => {
  const info = []
  await collect([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '见 temp/STATUS.md' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '见 temp/STATUS.md' } },
    finish(),
  ], { onBlocked: (entry) => info.push(entry) })
  assert.equal(info.length, 1)
  assert.equal(info[0].reason, 'status-unreviewed')
  assert.equal(info[0].mode, 'link')
  assert.deepEqual(info[0].blocked, ['temp/STATUS.md'])
  assert.deepEqual(info[0].removed, ['temp/STATUS.md'])
  assert.equal(info[0].finishKind, 'stop')
})

test('onBlocked 抛错不影响数据面', async () => {
  const out = await collect([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '见 temp/STATUS.md' },
    finish(),
  ], { onBlocked: () => { throw new Error('audit boom') } })
  assert.equal(messageText(out), `见 ${LINK_REMOVED}`)
})

test('index.mjs 兼容：工具输出里的绝对快照链接（尖括号/无尖括号/反斜线）都放行', async () => {
  const path = await import('node:path')
  // 与 index.mjs 第 18 行的 normalPath 完全一致：resolve + 正斜线 + 小写。
  const normalPath = (value) => path.resolve(value).replaceAll('\\', '/').toLowerCase()
  const reportPath = '<LOCAL_ROOT>\\<WORKSPACE_NAME>\\AutoDL实验\\框架\\state\\status_review\\7f3a\\STATUS.md'
  const allowed = new Set([normalPath(reportPath)])
  const allowReportPath = (candidate) => allowed.has(normalPath(candidate))
  const texts = [
    `[查看本轮已审报告](<${reportPath.replaceAll('\\', '/')}>)`,
    `[查看本轮已审报告](<WORKSPACE_ROOT>/AutoDL实验/框架/state/status_review/7f3a/STATUS.md)`,
    `快照 ${reportPath}`,
  ]
  for (const text of texts) {
    const chunks = [
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text },
      { type: 'block-end', index: 0, block: { type: 'text', text } },
      finish(),
    ]
    const out = await collect(chunks, { allowReportPath })
    assert.equal(messageText(out), text, `已审快照被误拦：${text}`)
  }
})

test('mixedlinks：findStatusTargets 逐路径判定（index.tools.guard 把 present 每个 path 包 Markdown 的用法）', async () => {
  const path = await import('node:path')
  const normalPath = (value) => path.resolve(value).replaceAll('\\', '/').toLowerCase()
  const reportPath = '<LOCAL_ROOT>\\<WORKSPACE_NAME>\\AutoDL实验\\框架\\state\\status_review\\7f3a\\STATUS.md'
  const allowed = new Set([normalPath(reportPath)])
  const allowReportPath = (candidate) => allowed.has(normalPath(candidate))

  const ok = findStatusTargets(`[文件](<${reportPath.replaceAll('\\', '/')}>)`, allowReportPath)
  assert.equal(ok.blocked.length, 0, '已审快照不应被判未审')
  assert.equal(ok.allowed.length, 1)

  const bad = findStatusTargets('[文件](temp/STATUS.md)', allowReportPath)
  assert.equal(bad.blocked.length, 1)
  assert.equal(bad.allowed.length, 0)
  assert.equal(bad.blocked[0].target, 'temp/STATUS.md')
})

test('mixedlinks：同一消息一条已审 + 一条未审 ⇒ 只销未审那条，已审链接保留', async () => {
  const path = await import('node:path')
  const normalPath = (value) => path.resolve(value).replaceAll('\\', '/').toLowerCase()
  const reportPath = '<LOCAL_ROOT>\\<WORKSPACE_NAME>\\AutoDL实验\\框架\\state\\status_review\\7f3a\\STATUS.md'
  const allowed = new Set([normalPath(reportPath)])
  const allowReportPath = (candidate) => allowed.has(normalPath(candidate))
  const text = `已审：[快照](<${reportPath.replaceAll('\\', '/')}>)\n未审见 temp/STATUS.md`
  const chunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'block-end', index: 0, block: { type: 'text', text } },
    finish(),
  ]
  const info = []
  const out = await collect(chunks, { allowReportPath, onBlocked: (entry) => info.push(entry) })
  const rendered = messageText(out)
  assert.match(rendered, /state\/status_review\/7f3a\/STATUS\.md/, '已审快照应保留')
  assert.match(rendered, /未审见 〔未审链接已移除〕/)
  assert.equal(findStatusTargets(rendered, allowReportPath).blocked.length, 0)
  assert.equal(info.length, 1)
  assert.deepEqual(info[0].blocked, ['temp/STATUS.md'])
  assert.equal(info[0].allowed.length, 1)
  assertConsistent(out)
})
