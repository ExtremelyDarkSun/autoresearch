// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
// LAST-EDIT: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27)
// PURPOSE: 把 tool-catalog 插件装进当前 DSH profile —— 按内容指纹生成 release、先归档改前配置、默认预览、支持回滚；不重启宿主。
// ORIGIN: none（安装方式对齐 install/dsh-status-review/install.mjs）
// CUMULATIVE-DELTA: 2026-11-27 `modules` 加 `adopt.mjs`。round2（主复核意见 3/4）：
//   ① 升级改用 install-lib.applyUpgrade —— 真实 profile 的 `name:` 是 YAML 折叠多行（第 932 行 `name: 'C:/Program`
//      + 第 933 行续 `Files/...`），旧实现只替换单行会留下续行把 YAML 弄坏；现在整段标量一起换掉，config 不动；
//   ② release 用 writeFrozenRelease（wx + 字节一致核对），不再用 flag:'w' 覆盖已冻结的 release；
//   ③ 写配置前再读一次并 ensureUnchanged（并发 hash 核对），别人改过就拒绝写。
// 首版（2026-11-26）：只追加一个顶层条目；改前字节先归档；回滚用改前哈希校验。
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { applyUpgrade, digest, ensureUnchanged, inspectFrozenRelease, writeFrozenRelease } from './install-lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const quote = (value) => "'" + String(value).replaceAll('\\', '/').replaceAll("'", "''") + "'"
const args = new Set(process.argv.slice(2))

const profile = process.env.DSH_PROFILE_DIR
if (!profile || !path.isAbsolute(profile)) throw new Error('必须在目标 DSH 会话环境运行：DSH_PROFILE_DIR 缺失。')
const realProfile = await fs.realpath(profile)
const patchPath = path.join(realProfile, 'cordis.patch.yml')
// ⚠️ release 目录只拷这里列出的文件；index.js 的 import 目标必须全在列表里（2026-11-27 加 adopt.mjs）。
const modules = ['index.js', 'catalog-core.mjs', 'adopt.mjs']
const idPrefix = 'tool-catalog'

if (args.has('--rollback')) {
  const recordPath = [...args].find((a) => a.startsWith('--record='))?.slice('--record='.length)
  if (!recordPath) throw new Error('回滚须指定 --record=<安装记录路径>。')
  const record = JSON.parse(await fs.readFile(recordPath, 'utf8'))
  if (record.patchPath !== patchPath) throw new Error('回滚记录不是当前 profile。')
  const current = await fs.readFile(patchPath)
  if (digest(current) !== record.afterHash) throw new Error('配置已有其它修改，拒绝覆盖。请只禁用本插件的条目。')
  const backup = (await fs.readFile(record.backupPath)).subarray(0, record.beforeBytes)
  if (digest(backup) !== record.beforeHash) throw new Error('改前字节校验失败。')
  if (!args.has('--apply')) {
    console.log('回滚预览通过。加 --apply 才恢复实际字节。')
    process.exit(0)
  }
  await fs.writeFile(patchPath, backup)
  console.log(JSON.stringify({ restored: true, patchPath, sha256: digest(backup) }))
  process.exit(0)
}

const bytes = await Promise.all(modules.map((file) => fs.readFile(path.join(here, file))))
const releaseHash = digest(Buffer.concat(bytes))
const releaseDir = path.join(here, 'releases', releaseHash)
const entry = path.join(releaseDir, 'index.js')
const id = `${idPrefix}-${releaseHash.slice(0, 12)}`
const upgrading = args.has('--upgrade')

const before = await fs.readFile(patchPath)
const text = before.toString('utf8')
// ⚠️ 新增插件必须包在 `- insert:` 下面。写成顶层 `- id: ...` 会被当成「改某个已有插件的设置」，
//    而那个 id 不存在 ⇒ 宿主静默忽略、什么都不加载（2026-11-26 踩过，重启也没用）。
const existing = new RegExp(`^\\s{4}- id: ${idPrefix}-[a-f0-9]{12}\\s*$`, 'm')
if (existing.test(text) && !upgrading) {
  throw new Error(`配置里已经有 ${idPrefix}-<hash> 插入条目；要换版本请加 --upgrade。`)
}

const segment = [
  `# GENERATED-BY: session-<UUID> (DSH agent, ${new Date().toISOString()})`,
  '# PURPOSE: 工具集强制与缺口补齐（仅本项目、会执行 shell 的会话）。',
  '# 回滚：删除本 insert 条目，或用 install.mjs --rollback --record=<记录> --apply。',
  '- insert:',
  `    - id: ${id}`,
  `      name: ${quote(entry)}`,
  '      config:',
  `        projectRoot: ${quote(root)}`,
  `        profileDir: ${quote(realProfile)}`,
  '',
].join('\n')

// 预览不写 release（README 承诺「默认不改任何文件」）：只读核对哪些要新建 / 可复用 / 冲突。
if (!args.has('--apply')) {
  const planned = await inspectFrozenRelease(releaseDir, here, modules)
  const plannedConfig = upgrading
    ? applyUpgrade(text, { idPrefix, id, entry })
    : { text: `${text}${segment}`, replacedName: null, removedLines: 0 }
  console.log(
    JSON.stringify(
      {
        preview: true,
        patchPath,
        beforeBytes: before.length,
        beforeHash: digest(before),
        release: releaseHash,
        releasePlan: planned,
        entry,
        segment,
        upgradePlan: {
          replacedName: plannedConfig.replacedName,
          removedLines: plannedConfig.removedLines,
          bytesAfter: Buffer.byteLength(plannedConfig.text),
        },
      },
      null,
      2,
    ),
  )
  process.exit(0)
}

// 改前件先落盘，再改配置。
const backupDir = path.join(here, 'archive', `install_${stamp}`)
await fs.mkdir(backupDir, { recursive: true })
const backupPath = path.join(backupDir, 'cordis.patch.yml')
await fs.writeFile(backupPath, before)
if (digest(await fs.readFile(backupPath)) !== digest(before)) throw new Error('改前归档字节不一致，拒绝改配置。')

// release 先落地（wx + 字节一致核对；冲突直接拒绝，不覆盖冻结件）。
const release = await writeFrozenRelease(releaseDir, here, modules)

let after
if (upgrading) {
  // 升级：id 行与 `name:` 标量整段一起换（折叠多行会被折叠成一行），config 与其它条目逐字保留。
  after = Buffer.from(applyUpgrade(text, { idPrefix, id, entry }).text, 'utf8')
} else {
  after = Buffer.concat([before, Buffer.from(segment, 'utf8')])
}

// 并发检查：开始读到的字节必须仍是现在的字节，否则别人改过 ⇒ 不写。
ensureUnchanged(before, await fs.readFile(patchPath), patchPath)
await fs.writeFile(patchPath, after)

const recordPath = path.join(root, 'temp', `install_${stamp}_${idPrefix}.json`)
await fs.mkdir(path.dirname(recordPath), { recursive: true })
const record = {
  appliedAt: new Date().toISOString(),
  patchPath,
  plugin: id,
  entry,
  backupPath,
  beforeBytes: before.length,
  beforeHash: digest(before),
  afterHash: digest(await fs.readFile(patchPath)),
  releaseFiles: release,
}
await fs.writeFile(recordPath, JSON.stringify(record, null, 2))
console.log(JSON.stringify({ applied: true, recordPath, id, entry, afterHash: record.afterHash,
  note: '只改了 profile 配置。必须再核宿主的 loaded.json 与真实拒绝探针，不能只凭这条说已生效。' }))
