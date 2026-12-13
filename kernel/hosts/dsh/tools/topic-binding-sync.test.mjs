// GENERATED-BY: framework behavior alignment
// LAST-EDIT: 2026-12-13
// PURPOSE: 真实 Python 只读绑定查询与报告同步接缝的隔离测试。
// ORIGIN: topic-binding.mjs 与 topic_binding.py。
// CUMULATIVE-DELTA: 首版。不加载真实 profile，不访问研究库。
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createSyncTopicBindingReader } from './topic-binding.mjs'

const python = process.env.AR_TEST_PYTHON ?? process.env.TEST_PYTHON ?? process.env.PYTHON
  ?? spawnSync('python', ['-c', 'import sys;print(sys.executable)'], {encoding:'utf8',shell:false}).stdout?.trim()
function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'sync-binding-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const database = path.join(root, 'topics.sqlite')
  const script = `import sqlite3,sys
c=sqlite3.connect(sys.argv[1])
c.executescript("CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_generation INTEGER,leader_session_id TEXT); CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at REAL); INSERT INTO topics VALUES('sample','active',2,2,'session-owner'); INSERT INTO topic_sessions VALUES('sample','session-owner',2,'open',NULL);")
c.commit()
c.close()`
  const created = spawnSync(python, ['-X', 'utf8', '-B', '-c', script, database], { stdio: 'inherit', shell: false })
  assert.equal(created.status, 0)
  const executable = python
  assert.ok(executable && path.isAbsolute(executable), 'AR_TEST_PYTHON 必须是显式绝对路径')
  const read = createSyncTopicBindingReader({ workspaceRoot: root, databasePath: database, pythonExecutable: executable })
  return { root, database, read, executable }
}

test('同步查询使用显式权威库，不创建 sidecar，也不改变原库', t => {
  const {root,database,read} = fixture(t)
  const before = createHash('sha256').update(readFileSync(database)).digest('hex')
  assert.deepEqual(read(root, 'session-owner'), [{id:'sample',generation:2,session_id:'session-owner'}])
  assert.deepEqual(read(root, 'session-other'), [])
  assert.equal(createHash('sha256').update(readFileSync(database)).digest('hex'), before)
  assert.deepEqual(readdirSync(root), ['topics.sqlite'])
})

test('交接后同步读取最新绑定，不缓存旧负责人', t => {
  const {root,database,read} = fixture(t)
  assert.equal(read(root, 'session-owner').length, 1)
  const changed = spawnSync(python, ['-X','utf8','-B','-c',
    "import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); c.execute(\"UPDATE topic_sessions SET status='closed'\"); c.commit(); c.close()", database], {stdio:'inherit',shell:false})
  assert.equal(changed.status, 0)
  assert.deepEqual(read(root, 'session-owner'), [])
})

test('缺库和跨项目均失败，不退回旧默认库', t => {
  const {root,read,executable} = fixture(t)
  assert.throws(() => read(tmpdir(), 'session-owner'), /项目根与配置不同/)
  const missing = createSyncTopicBindingReader({workspaceRoot:root,databasePath:path.join(root,'missing.sqlite'),pythonExecutable:executable})
  assert.throws(() => missing(root, 'session-owner'))
  assert.deepEqual(readdirSync(root), ['topics.sqlite'])
})
