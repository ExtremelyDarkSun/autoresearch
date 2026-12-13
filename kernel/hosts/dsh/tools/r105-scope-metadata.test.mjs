// GENERATED-BY: DSH agent（r105 第五批本地窄集成，2026-12-12）
// PURPOSE: 固定 `kernel/hosts/dsh/plugins/goal-observer/package.json` 的
//   `questionHandoffMirror` 元数据与**源/镜像真实字节**三者一致：
//   元数据 `sourceSha256` == 源 `question-handoff/handoff-scope.mjs` sha256 == 镜像
//   `goal-observer/question-handoff-scope.mjs` sha256；镜像就是源的逐字副本。
// ORIGIN: kernel/hosts/dsh/plugins/goal-observer/package.json 的 questionHandoffMirror；
//         源文件 kernel/hosts/dsh/plugins/question-handoff/handoff-scope.mjs。
// CUMULATIVE-DELTA: 首版。只做小断言，不复制 parity 判据（字节相等仍由
//   question-handoff-scope.parity.test.mjs 独立断言），⛔ 不自动计算 expect 求绿，
//   ⛔ 不改任何生产代码；元数据此前仍是旧镜像哈希 51153ea3…（镜像同步后过期）。
// 边界: 纯本地只读（读两个 .mjs 与一个 package.json 的真实字节）；⛔ 不联网、⛔ 不调模型、
//   ⛔ 不读 profile/session/topic 库、⛔ 不写任何文件。
// 运行: node kernel/hosts/dsh/tools/r105-scope-metadata.test.mjs

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'

import { REPO_ROOT } from './topic-binding.mjs'

const PLUGIN_DIR = path.join(REPO_ROOT, 'kernel/hosts/dsh/plugins/goal-observer')
const PACKAGE_PATH = path.join(PLUGIN_DIR, 'package.json')
const MIRROR_PATH = path.join(PLUGIN_DIR, 'question-handoff-scope.mjs')

async function sha256OfBytes(file) {
  const bytes = await readFile(file)
  return createHash('sha256').update(bytes).digest('hex')
}

test('questionHandoffMirror 元数据与源/镜像真实字节三者一致', async () => {
  const pkg = JSON.parse(await readFile(PACKAGE_PATH, 'utf8'))
  const meta = pkg.questionHandoffMirror

  assert.ok(meta && typeof meta === 'object' && !Array.isArray(meta),
    'package.json 缺少 questionHandoffMirror 元数据')
  assert.equal(typeof meta.source, 'string', 'questionHandoffMirror.source 必须是字符串')
  assert.match(meta.sourceSha256 ?? '', /^[0-9a-f]{64}$/,
    'questionHandoffMirror.sourceSha256 必须是 64 位小写十六进制 sha256')

  const sourcePath = path.resolve(PLUGIN_DIR, meta.source)
  const sourceSha = await sha256OfBytes(sourcePath)
  const mirrorSha = await sha256OfBytes(MIRROR_PATH)

  // 元数据 ↔ 源
  assert.equal(meta.sourceSha256, sourceSha,
    `元数据 sourceSha256 与实际源文件不一致（元数据 ${meta.sourceSha256}，源 ${sourceSha}）`)
  // 镜像 ↔ 源（逐字副本）
  assert.equal(mirrorSha, sourceSha,
    `镜像与源不逐字一致（镜像 ${mirrorSha}，源 ${sourceSha}）`)
  // 元数据 ↔ 镜像（三者闭合成环）
  assert.equal(meta.sourceSha256, mirrorSha,
    `元数据 sourceSha256 与镜像字节不一致（元数据 ${meta.sourceSha256}，镜像 ${mirrorSha}）`)
})
