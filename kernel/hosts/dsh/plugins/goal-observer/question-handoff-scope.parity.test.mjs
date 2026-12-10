// GENERATED-BY: DSH 子 agent（scope-round51，2026-12-10 02:28 +08:00，Get-Date 实测）
// LAST-EDIT: 2026-12-10 02:28 +08:00
// PURPOSE: 证明 goal-observer/question-handoff-scope.mjs 是 question-handoff/handoff-scope.mjs 的**逐字镜像**（字节相同）。
// ORIGIN: 父要求单包可加载的生成副本；源文件不改、不冻新标准。
// CUMULATIVE-DELTA: 首版。只读两份文件比较，不写任何文件。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const MIRROR = path.join(HERE, 'question-handoff-scope.mjs')
const SOURCE = path.resolve(HERE, '..', 'question-handoff', 'handoff-scope.mjs')
const sha = buf => createHash('sha256').update(buf).digest('hex')

test('sha256/字节完全相等：goal-observer 镜像是 question-handoff/handoff-scope.mjs 的逐字副本', () => {
  const mirror = readFileSync(MIRROR)
  const source = readFileSync(SOURCE)
  assert.equal(sha(mirror), sha(source))
  assert.deepEqual(mirror, source)
  assert.equal(mirror.length, source.length)
})
