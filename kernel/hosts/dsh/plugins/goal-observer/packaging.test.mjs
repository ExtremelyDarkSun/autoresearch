// GENERATED-BY: DSH subagent, 2026-12-11（r153 安装包形态回归）
// LAST-EDIT: 2026-12-15：按入口 index.mjs 实际相对依赖（静态 from 与动态 import()）核对 files，覆盖新增 repair-dispatch.mjs。
// PREVIOUS-LAST-EDIT: 2026-12-11：首版。按 package.json.files 复制到独立夹具目录后真实 import 入口并 apply；
//            负控在第二份夹具里删掉 ask-lifecycle.mjs 再 import，必须报 ERR_MODULE_NOT_FOUND。
// PURPOSE: 挡住「源码测试全绿、安装包少文件」这类缺口——本插件 index.mjs 静态 import 的每个相对模块
//          都必须在 files 清单里（r153 之前 ask-lifecycle.mjs 缺失，复制后 import 直接 ERR_MODULE_NOT_FOUND）。
// ORIGIN: 复现证据 temp/r153-repro/repro.json（r153 修复前按旧清单复制 + 动态 import 入口的真实报错）；
//         清单解析与 pack.mjs 的 packagedFiles() 同源口径（只读 package.json.files + package.json 自身）。
// CUMULATIVE-DELTA: 首版。三个约束：
//   ① 只用 package.json.files 复制（等价 npm pack 的收录集合），不跑 npm pack、不联网、不加镜像打包实现；
//   ② 测试文件本身绝不进包——断言 files 里没有本测试、夹具里也没有任何 *.test.mjs；
//   ③ 夹具是自建临时目录（os.tmpdir 下 mkdtemp），不读共享 Host/profile，删除/清理前先核绝对路径在夹具内。
// 边界：仓内 files 清单是本插件自报口径，**不是 npm 实际产物证据**；真实 tgz/安装/宿主加载未在此验证。

import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createSimHost } from './test-sim-host.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG = join(HERE, 'package.json')
const TEST_FILE = 'packaging.test.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** 入口 index.mjs 的所有相对依赖（静态 from 与动态 import()）；每个都必须在 files 里。 */
function entryRelativeImports(source) {
  const specs = new Set()
  for (const match of source.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.\/[^'"]+)['"]/g)) {
    specs.add(match[1].slice(2))
  }
  return [...specs].sort()
}

/** 绝对路径包含判定：删除/清理夹具前用它自证目标在自建目录内（不靠字符串前缀）。 */
function assertInside(root, target, label) {
  const base = resolve(root)
  const full = resolve(target)
  const inside = full === base || full.startsWith(base + sep)
  assert.ok(inside, `${label}：目标不在自建夹具目录内（root=${base} target=${full}）`)
  return full
}

/** 按 package.json.files 建一份「安装包形态」夹具。
 *  本插件的 files 全是单文件条目；出现目录条目就显式失败，⛔ 不用有损的简化复制假装成功。 */
function makePackageFixture() {
  const pkg = JSON.parse(readFileSync(PKG, 'utf8'))
  const entries = ['package.json', ...(pkg.files ?? [])]
  const dir = mkdtempSync(join(tmpdir(), 'dsh-goal-observer-pkg-'))
  const copied = []
  for (const entry of entries) {
    const source = join(HERE, entry)
    assert.ok(existsSync(source), `files 清单里的 ${entry} 在源码目录不存在（清单本身不一致）`)
    assert.ok(statSync(source).isFile(), `files 清单里的 ${entry} 不是单文件条目；本夹具不支持目录条目`)
    const bytes = readFileSync(source)
    const target = assertInside(dir, join(dir, entry), `复制 ${entry}`)
    mkdirSync(dirname(target), { recursive: true })
    assert.ok(!existsSync(target), `夹具里已存在 ${entry}，拒绝覆写`)
    copyVerified(bytes, target)
    copied.push({ path: entry, sha256: sha256(bytes), bytes: bytes.length })
  }
  return { dir, entries, copied }
}

/** 逐字节写盘并回读自证（复制口径 = npm pack 收录文件的原字节）。 */
function copyVerified(bytes, target) {
  writeFileSync(target, bytes)
  assert.equal(sha256(readFileSync(target)), sha256(bytes), `复制后字节不一致：${target}`)
}

function cleanup(dir) {
  // 清理前先核绝对路径：只允许删 os.tmpdir 下自建的 dsh-goal-observer-pkg-* 目录。
  assertInside(tmpdir(), dir, '清理夹具')
  assert.match(dir, /dsh-goal-observer-pkg-/, `拒绝清理非本测试自建的目录：${dir}`)
  rmSync(dir, { recursive: true, force: true })
}

test('安装包形态：按 files 清单复制后可真实 import 入口并 apply', async (t) => {
  const fix = makePackageFixture()
  try {
    // ① 清单自证：入口静态依赖必须都在包里；测试文件不在包里。
    assert.ok(fix.entries.includes('index.mjs'), 'files 必须含入口 index.mjs')
    const imported = entryRelativeImports(readFileSync(join(HERE, 'index.mjs'), 'utf8'))
    assert.ok(imported.includes('repair-dispatch.mjs'), '入口必须静态 import repair-dispatch.mjs（清单断言不得脱离源码）')
    for (const file of imported) {
      assert.ok(fix.entries.includes(file), `files 必须含 index.mjs 的相对依赖 ${file}`)
    }
    assert.ok(!fix.entries.includes(TEST_FILE), '测试文件不得进入包清单')
    assert.deepEqual(
      readdirSync(fix.dir).filter((name) => name.endsWith('.test.mjs')),
      [],
      '夹具（安装包形态）里不得出现任何 *.test.mjs',
    )

    // ② 真实 import 复制过去的入口（不是 import 仓库里的 index.mjs）。
    const entry = pathToFileURL(join(fix.dir, 'index.mjs')).href
    const mod = await import(entry)
    assert.equal(mod.name, 'goal-observer')
    assert.equal(typeof mod.apply, 'function', '复制后的入口必须导出 apply')
    assert.ok(Array.isArray(mod.inject), '复制后的入口必须导出 inject')

    // ③ 真实 apply：用仓库内离线假宿主（不读共享 Host/profile），证明复制件的依赖链能跑起来。
    const host = createSimHost()
    try {
      mod.apply(host.ctx, { enabled: true, mode: 'stateless' })
      assert.equal(host.provided.goalObserver?.version, mod.PLUGIN_VERSION, 'apply 必须真的跑起来（provide goalObserver）')
      assert.equal(host.provided.goalObserver?.mode, 'stateless')
    } finally {
      host.dispose()
    }
    t.diagnostic(`夹具：${fix.dir}（${fix.copied.length} 个文件，含 package.json）`)
  } finally {
    cleanup(fix.dir)
  }
})

test('负控：删掉夹具副本里的 ask-lifecycle.mjs 后 import 必须失败', async (t) => {
  const fix = makePackageFixture()
  try {
    const target = assertInside(fix.dir, join(fix.dir, 'ask-lifecycle.mjs'), '删除目标')
    assert.ok(existsSync(target), '负控前提：夹具里应存在 ask-lifecycle.mjs')
    unlinkSync(target)
    assert.ok(!existsSync(target), '负控前提：删除后文件必须不在了')
    // 副本是独立目录 ⇒ 独立 URL ⇒ 必走真实磁盘解析，不会被前面的成功 import 缓存。
    await assert.rejects(
      import(pathToFileURL(join(fix.dir, 'index.mjs')).href),
      (error) => {
        t.diagnostic(`负控真实报错：${error?.name} ${error?.code} ${error?.message}`)
        assert.equal(error?.code, 'ERR_MODULE_NOT_FOUND', '缺依赖必须是模块不存在，而不是别的失败')
        assert.match(String(error?.message), /ask-lifecycle\.mjs/, '报错必须点名缺失的 ask-lifecycle.mjs')
        return true
      },
      '缺 ask-lifecycle.mjs 时 import 入口必须失败（否则说明清单缺陷不可被这类测试发现）',
    )
  } finally {
    cleanup(fix.dir)
  }
})
