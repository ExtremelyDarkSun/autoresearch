// GENERATED-BY: DSH subagent（continuation-identity-round20，2026-12-07 13:50 +08:00）
// LAST-EDIT: 2026-12-07 13:50 +08:00（`Get-Date` 实测；round20 第二轮：R1 fail-closed / R2 墓碑 / R3 真激活前落盘 + dispose）
// PURPOSE: 默认观察者插件的**独立无工具续接**接线层：把 `continuable.mjs` 的池按 canonical 专题键复用，
//          落盘/恢复身份，并把「续接不可用」显式诊断交给调用方（⛔ 不把 stateless 冒充 continuable）。
// ORIGIN: 参考实现 `kernel/adapters/dsh-source/dsh-goal-observer/{continuable.mjs,continuable-observer.mjs}`；
//         本目录 `continuable.mjs` 是**逐字节**同源副本（来源对齐测试见 continuation.test.mjs）。
//         身份文件判据局部复用参考实现的 identity guard 语义（首次 ENOENT 才可空、读后消失/损坏 fail-closed、
//         盘面墓碑只由真实结论清除），⛔ 不搬 Feishu/通知/默认插件代码，⛔ 不改池。
// CUMULATIVE-DELTA: round20 第二轮修三处（父审查 R1–R3）：
//   R1 `loadIdentity` 不再吞所有错误回空 entries：只有**从未成功读过**的 ENOENT 算首次；坏 JSON / 坏版本 /
//      entries 非对象 / 坏 record / 负预算 / childId / parentSessionId 非法 / 读失败（权限、EISDIR…）一律
//      fail-closed：本轮 0 新 start、0 覆盖盘面，返回 `code:'IDENTITY_UNAVAILABLE'`；盘面恢复原样后同一实例
//      重新读盘、续接同一 childId。
//   R2 `snapshotEntry` 不再硬写 `stopUnconfirmed:false`、不再只落 entries/durable：池 `pendingStops` 的墓碑
//      （旧 childId / 已用 turns / historyChars / parentSessionId / lastError / attempts）一起落盘；reload 用
//      `stopUnconfirmed:true` 恢复（池 restore 会立回同一个闸门），同 key 未确认时 0 新 start；只有池
//      `recover`（宿主两份注册表确凿 absent）或宿主精确 interrupt+drain 确认才允许清墓碑；合法的
//      「旧 child 已消失 ⇒ 换代且预算累计」照旧（清墓碑后仍先复用同一 childId 冷续接）。
//   R3 用 `pool.run` 的 `beforeTurn` 在**真激活之前**落 childId/预算/父身份；写盘失败（临时文件被占/权限）
//      明确 `code:'IDENTITY_WRITE_FAILED'`、0 新 start、旧档逐字节保留、原始写盘错误不被二次 persist 掩盖；
//      neverStarted 身份按池真实结论 `dispose:'dropped'` 清掉。另提供安全 `dispose()`：先快照，再按
//      `pool.dispose()` 真实返回的 confirmed/unconfirmed 合并落盘（confirmed 同 childId 保留为可冷恢复、
//      unconfirmed 保墓碑），返回 `{confirmed,unconfirmed,persisted:'ok'|'failed',persistError}`。
//   ⛔ 不改默认 canonical 文法/ID 面（`objectivePrefix` 只换被剥掉的前缀，默认 `[观察者]` 与旧键一致）。
//   ⛔ 不实现 Feishu placeholder / 默认 spawn 通知 / 材料路径；⛔ 不读 profile、不发网络、不改 goal 预算。
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createContinuationPool } from './continuable.mjs'

const PREFIX = '[观察者]'
// canonical：prefix + 一个 ASCII 空格 + 全角 `专题：` + topic + 中文句号 `。`（与 framework-input/continuable 修复一致）。
const TOPIC_RE = /^ 专题：([A-Za-z0-9_-]{1,96})。/

export function canonicalTopicOf(objective, prefix = PREFIX) {
  const value = String(objective ?? '')
  const head = typeof prefix === 'string' && prefix ? prefix : PREFIX
  if (!value.startsWith(head)) return null
  const hit = TOPIC_RE.exec(value.slice(head.length))
  return hit ? hit[1] : null
}

export function continuationKey(goal, prefix = PREFIX) {
  const topic = canonicalTopicOf(goal?.objective, prefix)
  return JSON.stringify(topic
    ? ['goal-observer-topic', topic]
    : ['goal-observer-goal', String(goal?.id ?? '')])
}

export const IDENTITY_VERSION = 1
// 2026-12-07（§15.10 持久 hold）：带 hold 的身份档必须用旧 v1 loader 会拒绝的 version 2，
// 防止旧代码忽略新字段后照常按普通路径续接/换代；无 hold 的普通档继续写 v1。
export const HELD_IDENTITY_VERSION = 2

// 「本进程曾成功读过/写过这个 identityPath」——只有**从未**成功过的 ENOENT 才算「首次无文件」。
// 成功读过之后文件消失（含损坏档被移走）一律 fail-closed，绝不当成首次去新建 child。
// 同一进程内多个模块副本共享同一 Symbol.for，避免热重载后新旧实例判据不一致。
const IDENTITY_SEEN_KEY = Symbol.for('dsh.goal-observer.continuation-identity-seen.v1')
const identitySeen = globalThis[IDENTITY_SEEN_KEY] ?? (globalThis[IDENTITY_SEEN_KEY] = new Set())

function identityKeyOf(file) {
  const resolved = path.resolve(String(file))
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function schemaErrorOfRecord(record) {
  if (!isPlainObject(record)) return '不是对象'
  if (typeof record.childId !== 'string' || !record.childId) return 'childId 不是非空字符串'
  for (const field of ['turns', 'historyChars', 'attempts']) {
    const value = record[field]
    if (value === undefined) continue
    if (!Number.isSafeInteger(value) || value < 0) return `${field} 不是非负安全整数`
  }
  for (const field of ['route', 'parentSessionId', 'parentId', 'lastError', 'unconfirmedAt', 'heldAt']) {
    const value = record[field]
    if (value === undefined) continue
    if (typeof value !== 'string') return `${field} 不是字符串`
  }
  if (record.stopUnconfirmed !== undefined && typeof record.stopUnconfirmed !== 'boolean') return 'stopUnconfirmed 不是布尔值'
  if (record.held !== undefined && typeof record.held !== 'boolean') return 'held 不是布尔值'
  return null
}

function schemaErrorOfDocument(doc) {
  if (!isPlainObject(doc)) return 'root 不是对象'
  if (doc.version !== IDENTITY_VERSION && doc.version !== HELD_IDENTITY_VERSION) return `version 不是 ${IDENTITY_VERSION}（或带 hold 的 ${HELD_IDENTITY_VERSION}）`
  if (!isPlainObject(doc.entries)) return 'entries 不是对象'
  for (const [key, value] of Object.entries(doc.entries)) {
    if (typeof key !== 'string' || !key) return 'entries 的 key 不是非空字符串'
    const problem = schemaErrorOfRecord(value)
    if (problem) return `entries[${key.slice(0, 60)}] ${problem}`
  }
  return null
}

function normaliseRecord(record) {
  return {
    childId: record.childId,
    turns: Number.isSafeInteger(record.turns) ? record.turns : 0,
    historyChars: Number.isSafeInteger(record.historyChars) ? record.historyChars : 0,
    route: typeof record.route === 'string' ? record.route : '',
    parentSessionId: typeof record.parentSessionId === 'string' ? record.parentSessionId : '',
    stopUnconfirmed: record.stopUnconfirmed === true,
    lastError: typeof record.lastError === 'string' ? record.lastError : '',
    unconfirmedAt: typeof record.unconfirmedAt === 'string' ? record.unconfirmedAt : '',
    attempts: Number.isSafeInteger(record.attempts) ? record.attempts : 0,
    parentId: typeof record.parentId === 'string' ? record.parentId : '',
    held: record.held === true,
    heldAt: typeof record.heldAt === 'string' ? record.heldAt : '',
  }
}

// 身份文件读取：返回 `{ok:true, first, entries}` 或 `{ok:false, code:'IDENTITY_UNAVAILABLE', status, error}`。
// status: first-missing（仅内部）/ missing-after-read / unreadable / corrupt / version / schema。
export function loadIdentity(file) {
  if (!file) return { ok: true, first: false, entries: {}, enabled: false }
  const seenKey = identityKeyOf(file)
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') {
      if (identitySeen.has(seenKey)) {
        return { ok: false, code: 'IDENTITY_UNAVAILABLE', status: 'missing-after-read', error: '身份文件此前已读到过（含损坏档），现在消失了：不当作首次无文件' }
      }
      return { ok: true, first: true, entries: {}, enabled: true }
    }
    return { ok: false, code: 'IDENTITY_UNAVAILABLE', status: 'unreadable', error: `身份文件无法读取：${messageOf(error)}` }
  }
  // 成功取到 bytes 后（parse/schema 之前）就记「已见」：损坏档被移走也不能再当首次。
  identitySeen.add(seenKey)
  let doc
  try {
    doc = JSON.parse(text)
  } catch (error) {
    return { ok: false, code: 'IDENTITY_UNAVAILABLE', status: 'corrupt', error: `身份文件 JSON 损坏：${messageOf(error)}` }
  }
  const problem = schemaErrorOfDocument(doc)
  if (problem) {
    const status = problem.startsWith('version') ? 'version' : 'schema'
    return { ok: false, code: 'IDENTITY_UNAVAILABLE', status, error: `身份文件 schema 不符：${problem}` }
  }
  const entries = {}
  for (const [key, record] of Object.entries(doc.entries)) entries[key] = normaliseRecord(record)
  return { ok: true, first: false, entries, enabled: true }
}

function writeIdentityFile(file, entries) {
  mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  const held = Object.values(entries ?? {}).some((row) => row?.held === true)
  const version = held ? HELD_IDENTITY_VERSION : IDENTITY_VERSION
  const body = `${JSON.stringify({ version, entries }, null, 2)}\n`
  try {
    writeFileSync(tmp, body, 'utf8')
    renameSync(tmp, file)
  } catch (error) {
    // 只清理自己临时文件；原目标文件一个字节都不动。清理失败不改变原始错误。
    try { rmSync(tmp, { force: true }) } catch { /* 清理失败不改变原始错误 */ }
    throw error
  }
  identitySeen.add(identityKeyOf(file))
}

function blockedWrite(message) {
  return Object.assign(new Error(message), { code: 'IDENTITY_WRITE_BLOCKED', reason: 'identity-write-blocked' })
}

function rowFor(source, childId, { stopUnconfirmed = false, record = null } = {}) {
  // source 既可能是池身份条目（childId 在 `id` 上），也可能是盘面/内存里的身份行（`childId`）。
  const sourceChildId = source?.childId ?? source?.id ?? ''
  const same = Boolean(source) && sourceChildId === childId
  const row = {
    childId,
    turns: same && Number.isSafeInteger(source.turns) ? source.turns : 0,
    historyChars: same && Number.isSafeInteger(source.historyChars) ? source.historyChars : 0,
    route: same && typeof source.route === 'string' ? source.route : '',
    parentSessionId: same && typeof source.parentSessionId === 'string' ? source.parentSessionId : '',
    stopUnconfirmed,
  }
  if (stopUnconfirmed && record) {
    row.lastError = record.lastError || '上次卸载时停止未确认（盘面墓碑）'
    row.unconfirmedAt = record.at || (same && typeof source.unconfirmedAt === 'string' ? source.unconfirmedAt : '')
    row.attempts = Number.isSafeInteger(record.attempts) ? record.attempts : (same && Number.isSafeInteger(source.attempts) ? source.attempts : 0)
    row.parentId = typeof record.parentId === 'string' && record.parentId ? record.parentId : (same && typeof source.parentId === 'string' ? source.parentId : '')
  }
  // 2026-12-07（§15.10 持久 hold）：已发送结果未知的持久标记（与 stopUnconfirmed 可同存；运行时 hold 优先）。
  if (source?.held === true) {
    row.held = true
    row.heldAt = typeof source.heldAt === 'string' ? source.heldAt : ''
  }
  return row
}

export async function createObserverContinuation({
  ctx,
  sdk,
  identityFile,
  objectivePrefix = PREFIX,
  maxTurns = 48,
  maxHistoryChars = 3600000,
  // 可选：让本实例的每次 observe 都走「只许已在案的精确同一个 child」严格入口。
  // ⛔ 不会把缺 childId 的调用静默降级成普通轮（缺 childId 一律明确拒绝）。
  existingOnly = false,
  label = '观察者（无工具续接，按专题固定）',
} = {}) {
  const prefix = typeof objectivePrefix === 'string' && objectivePrefix ? objectivePrefix : PREFIX
  const pool = await createContinuationPool(ctx, {
    sdk,
    allow: [],
    maxTurns,
    maxHistoryChars,
    adoptOnParentChange: true,
    detachOnParentGone: true,
    sandboxMode: 'read-only',
    label,
  })
  const identity = { version: IDENTITY_VERSION, entries: {} }
  // 最近一次身份文件不可用的结论（诊断 + 阻断新 start；恢复原文件后按轮重读）。
  let identityFailure = null
  let lastPersist = { at: '', persisted: false, error: '' }
  // 本实例「拥有」的 key（来自盘面恢复或池），落盘时据此区分「本实例已确认释放」与「别的实例/别的专题的盘面身份」。
  const ownedKeys = new Set()
  // 本实例见过/写过的墓碑 key：**只做诊断**，⛔ 不再拿它当「可以清墓碑」的授权（R4）。
  const everTombstoned = new Set()
  // 本实例从**池的 recover 真实结论**拿到的确凿停止证据：key → childId → {action, at}。
  // 只有 (key, 旧 childId) 精确命中且盘面那一行仍是同一个 childId 时才允许用它清墓碑；
  // ⛔ 不能只凭 everTombstoned(key) && !pendingStops 就允许任何 foreign childId（防止磁盘本轮读后变成新 foreign C）。
  const confirmedStops = new Map()
  // 只读审计：本实例确认过的停止结论（用掉的也留着，供诊断/回执核对；⛔ 不参与授权）。
  const confirmedHistory = []
  // 单 key 的身份不可恢复/冲突：本轮该 key 0 start；有这种 key 时整次落盘拒绝覆盖盘面。
  const blockedKeys = new Map()

  function recordConfirmedStop(key, childId, action) {
    if (!key || !childId) return
    let byChild = confirmedStops.get(key)
    if (!byChild) {
      byChild = new Map()
      confirmedStops.set(key, byChild)
    }
    const record = { action: action || 'recovered', at: new Date().toISOString() }
    byChild.set(childId, record)
    confirmedHistory.push({ key, childId, ...record })
  }

  function confirmedStopKeys() {
    return [...confirmedStops.entries()].flatMap(([key, byChild]) =>
      [...byChild.entries()].map(([childId, meta]) => ({ key, childId, action: meta.action, at: meta.at })))
  }

  function tombstoneOf(key) {
    return pool.pendingStops.get(key)
  }

  // 盘面墓碑回灌到池闸门（池唯一闸门是 pendingStops；只设 retired 不够）。
  // ⛔ 这里只搬运盘面已有结论，不实现池的停止/恢复逻辑；childId 不一致时由调用方判成冲突并 fail-closed。
  function adoptDiskTombstone(key, entry, record) {
    if (!record || record.stopUnconfirmed !== true) return
    if (entry.id !== record.childId) return
    if (!pool.pendingStops.has(key)) {
      pool.pendingStops.set(key, {
        childId: entry.id,
        parentId: typeof record.parentId === 'string' ? record.parentId : '',
        lastError: record.lastError || '上次卸载时停止未确认（盘面墓碑）',
        attempts: Number.isSafeInteger(record.attempts) ? record.attempts : 0,
        at: typeof record.unconfirmedAt === 'string' && record.unconfirmedAt ? record.unconfirmedAt : new Date().toISOString(),
        residency: 'unknown',
      })
    }
    entry.retired = true
    if (pool.entries.get(key) === entry && !pool.durable.has(key)) {
      pool.entries.delete(key)
      pool.durable.set(key, entry)
    }
    everTombstoned.add(key)
  }

  // 把盘面身份灌进池（每轮 run 前执行一次，冷恢复/热重载都走这里）。返回无法恢复的 key 列表。
  function seedEntries(entries) {
    const blocked = []
    for (const [key, record] of Object.entries(entries)) {
      ownedKeys.add(key)
      const existing = pool.entries.get(key) ?? pool.durable.get(key)
      if (existing) {
        if (existing.id !== record.childId) {
          blocked.push({ key, reason: `identity-child-conflict：盘面 child=${record.childId}，内存 child=${existing.id}` })
          continue
        }
        if (record.stopUnconfirmed === true) adoptDiskTombstone(key, existing, record)
        continue
      }
      try {
        const result = pool.restore(key, {
          childId: record.childId,
          turns: record.turns,
          historyChars: record.historyChars,
          route: record.route,
          stopUnconfirmed: record.stopUnconfirmed,
          lastError: record.lastError,
          parentSessionId: record.parentSessionId,
          held: record.held === true,
          heldAt: record.heldAt,
        })
        if (record.stopUnconfirmed === true) everTombstoned.add(key)
        if (result?.restored === false && result?.reason && result.reason !== 'exists') {
          blocked.push({ key, reason: `identity-restore-failed：${result.reason}` })
        }
      } catch (error) {
        blocked.push({ key, reason: `identity-restore-failed：${messageOf(error)}` })
      }
    }
    return blocked
  }

  function ensureIdentityReady() {
    if (!identityFile) return { ok: true, first: false, enabled: false }
    const loaded = loadIdentity(identityFile)
    if (!loaded.ok) {
      identityFailure = loaded
      return loaded
    }
    identityFailure = null
    const blocked = seedEntries(loaded.entries)
    blockedKeys.clear()
    for (const item of blocked) blockedKeys.set(item.key, item)
    if (blocked.length) {
      return {
        ok: false,
        code: 'IDENTITY_UNAVAILABLE',
        status: 'restore',
        error: `身份无法恢复/冲突（本轮不新建、不冷续接）：${blocked.map((item) => `${item.key.slice(0, 60)} ${item.reason}`).join('；')}`,
      }
    }
    // 缓存只补缺，不用盘面覆盖本实例更新的内存值；成功落盘时才整体替换。
    for (const [key, record] of Object.entries(loaded.entries)) {
      if (!identity.entries[key]) identity.entries[key] = record
    }
    return { ok: true, first: loaded.first, enabled: true }
  }

  // 池当前身份 + 墓碑的落盘快照（childId/预算/父身份/墓碑标记都在这里，不再硬写 stopUnconfirmed:false）。
  function snapshotEntries() {
    const entries = {}
    const sources = [...pool.entries.values(), ...pool.durable.values()]
    for (const entry of sources) {
      if (!entry?.id) continue
      ownedKeys.add(entry.key)
      const record = tombstoneOf(entry.key)
      if (record) everTombstoned.add(entry.key)
      entries[entry.key] = rowFor(entry, entry.id, { stopUnconfirmed: Boolean(record), record })
    }
    // 墓碑但身份条目已不在（例如池在别处保留的记录）：按旧 childId + 旧预算/父身份保留，绝不换成 0。
    for (const [key, record] of pool.pendingStops) {
      if (entries[key]) continue
      ownedKeys.add(key)
      everTombstoned.add(key)
      entries[key] = rowFor(identity.entries[key], record.childId, { stopUnconfirmed: true, record })
    }
    return entries
  }

  // 写盘前读一遍盘面：文件已读过后消失 / 损坏 / schema 不符 ⇒ 拒绝覆盖（0 overwrite），绝不当成首次无文件。
  function readDiskEntriesForWrite() {
    const seenKey = identityKeyOf(identityFile)
    let text
    try {
      text = readFileSync(identityFile, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') {
        if (identitySeen.has(seenKey)) throw blockedWrite('身份文件此前已读到过，现在消失：拒绝用内存快照重建盘面（0 overwrite）')
        return null
      }
      throw blockedWrite(`身份文件无法读取（${messageOf(error)}）：拒绝覆盖盘面`)
    }
    identitySeen.add(seenKey)
    let doc
    try {
      doc = JSON.parse(text)
    } catch (error) {
      throw blockedWrite(`身份文件 JSON 损坏（${messageOf(error)}）：拒绝覆盖盘面`)
    }
    const problem = schemaErrorOfDocument(doc)
    if (problem) throw blockedWrite(`身份文件 schema 不符（${problem}）：拒绝覆盖盘面`)
    return doc.entries
  }

  // 与盘面合并后写盘：别的实例/别的专题的身份保留；同一 key 的墓碑只有本实例的**确凿停止证据**能清。
  // 证据必须 (key, 旧 childId) 精确命中盘面当时那一行；盘面已换成别的 foreign childId 时一律拒绝覆盖（R4 负例）。
  function writeEntries(entries, { clearedChildIds = new Map() } = {}) {
    if (!identityFile) return { written: false, reason: 'no-identity-file' }
    if (blockedKeys.size) {
      throw blockedWrite(`存在无法恢复/冲突的身份（${[...blockedKeys.keys()].map((key) => key.slice(0, 60)).join('、')}）：拒绝落盘覆盖`)
    }
    const diskEntries = readDiskEntriesForWrite()
    const merged = { ...entries }
    const cleared = []
    const canClear = (key, row) => clearedChildIds.get(key) === row.childId
      || confirmedStops.get(key)?.has(row.childId) === true
    if (diskEntries) {
      for (const [key, row] of Object.entries(diskEntries)) {
        const mine = merged[key]
        if (!mine) {
          // 不是本实例的身份：原样保留（别的实例/别的专题的墓碑与身份都不许被本实例抹掉）。
          if (!ownedKeys.has(key)) { merged[key] = row; continue }
          if (row?.stopUnconfirmed === true) {
            if (!canClear(key, row)) { merged[key] = row; continue }
            cleared.push({ key, childId: row.childId })
          }
          continue
        }
        if (row?.stopUnconfirmed !== true) continue
        if (row.childId !== mine.childId) {
          // 盘面墓碑是另一个 child：只有「这个旧 child 已确凿停止」才能让位；否则拒绝覆盖（本轮 0 start）。
          if (!canClear(key, row)) {
            throw blockedWrite(`盘面 ${key.slice(0, 60)} 的墓碑属于另一个 child（${row.childId}）：本轮没有该 child 的确凿停止证据，拒绝覆盖`)
          }
          cleared.push({ key, childId: row.childId })
          continue
        }
        if (mine.stopUnconfirmed !== true) {
          if (!canClear(key, row)) {
            // 盘面墓碑是同一 child 但本实例没有清除证据：保留保护字段，不降级、不丢 lastError。
            merged[key] = { ...mine, stopUnconfirmed: true, lastError: row.lastError || '停止未确认', unconfirmedAt: row.unconfirmedAt || '', attempts: Number.isSafeInteger(row.attempts) ? row.attempts : 0, parentId: row.parentId || mine.parentId || '' }
          } else {
            cleared.push({ key, childId: row.childId })
          }
        }
      }
    }
    writeIdentityFile(identityFile, merged)
    // 证据是一次性的：真正用掉之后删掉，盘面之后再出现同一 child 的墓碑要重新取证。
    for (const item of cleared) {
      const byChild = confirmedStops.get(item.key)
      if (byChild?.has(item.childId)) {
        byChild.delete(item.childId)
        if (byChild.size === 0) confirmedStops.delete(item.key)
      }
    }
    identity.entries = merged
    lastPersist = { at: new Date().toISOString(), persisted: true, error: '', entries: Object.keys(merged).length }
    return { written: true, entries: merged }
  }

  function persist() {
    return writeEntries(snapshotEntries())
  }

  function identityDiagnostic() {
    return identityFailure
      ? { status: 'unavailable', code: identityFailure.code, detail: identityFailure.status, error: identityFailure.error }
      : { status: 'ok', entries: Object.keys(identity.entries).length }
  }

  function unavailable(key, failure) {
    return {
      status: 'unavailable',
      key,
      code: 'IDENTITY_UNAVAILABLE',
      reason: `identity-${failure.status ?? 'unavailable'}`,
      error: failure.error,
      sessionId: '',
      persisted: false,
      identity: { status: 'unavailable', detail: failure.status ?? '', error: failure.error },
    }
  }

  function unavailableWrite(key, error, { childId = '', dispose = 'kept' } = {}) {
    lastPersist = { at: new Date().toISOString(), persisted: false, error: messageOf(error) }
    return {
      status: 'unavailable',
      key,
      code: 'IDENTITY_WRITE_FAILED',
      reason: 'identity-write-failed',
      error: messageOf(error),
      sessionId: childId,
      dispose,
      persisted: false,
      identity: identityDiagnostic(),
    }
  }

  // ── 严格入口（§15.10 提问转交）：只许用「已在案的精确同一个 child」 ───────────────────────────
  // 保证范围（只到这里）：真激活（startContinuable/sendMessage）之前不探恢复、不清墓碑、不 attach/retire、
  // 不换人、不新建、不写新身份；缺 childId/错 child/错父会话/route 或预算需换代/busy 一律明确拒绝或明确 busy。
  // ⛔ 不保证：真激活之后本轮失败/超时/取消时，池的既有收尾（interrupt+drain、墓碑、退役）仍会执行，
  //    之后的普通轮仍按池逻辑处理 —— 「失败后原观察者还保持」本轮**未解决、不启用实际提问链**。
  function parentSessionOf(parent) {
    return parent?.id ?? parent?.session?.id ?? ''
  }

  function existingOnlyStop(key, required, { status = 'unavailable', code, reason, error, childId = '', dispose = 'kept' } = {}) {
    return {
      status,
      key,
      code,
      reason,
      error,
      sessionId: childId,
      dispose,
      persisted: false,
      persistError: '',
      existingOnly: { requestedChildId: required, childId, protection: 'pre-run-only', runFailure: '' },
    }
  }

  async function observeExistingOnly({ parent, key, prompt, signal, timeoutMs, agentOptions, requireExistingSessionId }) {
    const required = typeof requireExistingSessionId === 'string' ? requireExistingSessionId : ''
    if (!required) {
      return existingOnlyStop(key, '', {
        code: 'NO_EXISTING_CHILD',
        reason: 'missing-required-childId',
        error: '严格入口必须提供非空的 requireExistingSessionId（已在案的 childId）：本轮未新建、未续接、未停止任何 child。',
      })
    }
    const ready = ensureIdentityReady()
    if (!ready.ok) return unavailable(key, ready)
    const blocked = blockedKeys.get(key)
    if (blocked) return unavailable(key, { status: 'restore', error: `身份无法恢复/冲突（本轮不新建、不冷续接）：${blocked.reason}` })
    const entry = pool.entries.get(key) ?? pool.durable.get(key)
    const failBefore = (code, reason, message) => existingOnlyStop(key, required, { code, reason, childId: entry?.id ?? '', error: message })
    if (!entry) {
      return failBefore('NO_EXISTING_CHILD', 'no-existing-child', `池里没有该 key 的在案 child（要求 ${required}）：本轮未新建、未续接、未停止任何 child。`)
    }
    if (entry.id !== required) {
      return failBefore('NO_EXISTING_CHILD', 'child-mismatch', `已在案 childId=${entry.id} 与要求的 ${required} 不一致：本轮未新建、未续接、未停止任何 child。`)
    }
    if (entry.neverStarted === true) {
      return failBefore('NO_EXISTING_CHILD', 'child-not-materialized', `在案条目 ${entry.id} 从未物化（neverStarted）：严格入口拒绝使用，未新建/未续接/未停止任何 child。`)
    }
    // 旧 pending stop / retired：直接 hold —— 不探恢复、不清墓碑、不 attach、不 retire、不写盘。
    if (pool.pendingStops.has(key) || entry.retired === true) {
      const record = pool.pendingStops.get(key)
      const childId = record?.childId || entry.id
      return existingOnlyStop(key, required, {
        code: 'UNCONFIRMED_STOP',
        reason: 'unconfirmed-stop',
        childId,
        error: `该 key 有停止未确认墓碑（childId=${childId}）：本轮不探恢复、不清墓碑、0 新 start、0 interrupt/drain；⛔ 这只保证本轮，后续普通轮仍按池逻辑处理（本修复未解决）。`,
      })
    }
    if (entry.busy === true) {
      return existingOnlyStop(key, required, {
        status: 'busy',
        code: 'CONTINUATION_BUSY',
        reason: 'busy',
        childId: entry.id,
        error: '同一子会话已有任务运行：严格入口只明确回报 busy，不排队、不 retire、不换人（FIFO 排队不在本修复范围）。',
      })
    }
    const parentSession = parentSessionOf(parent)
    if (!parentSession) {
      return failBefore('NO_REPLACEMENT', 'parent-session-unavailable', '无法确定调用方的父会话身份（parent.id/session.id 都为空）：严格入口拒绝收养，未做任何 child 操作。')
    }
    if (entry.parent !== parent && parentSession !== (entry.parentSessionId || '')) {
      return failBefore('NO_REPLACEMENT', 'parent-session-mismatch', `在案条目属于另一个父会话（${entry.parentSessionId || '未知'}）：严格入口不跨父接管，本轮未新建/未续接/未停止。`)
    }
    const route = JSON.stringify(agentOptions)
    if (entry.route !== route) {
      return failBefore('NO_REPLACEMENT', 'route-mismatch', `在案 child 的 route=${entry.route || '未知'} 与本轮 ${route} 不同：换代会新建，严格入口拒绝（未 start/send/stop）。`)
    }
    if ((Number.isSafeInteger(entry.turns) && entry.turns >= maxTurns)
      || (Number.isSafeInteger(entry.historyChars) && entry.historyChars + String(prompt ?? '').length > maxHistoryChars)) {
      return failBefore('NO_REPLACEMENT', 'budget-exhausted', '在案 child 的轮次/历史预算已到线：再跑会换代新建，严格入口拒绝（未 start/send/stop）。')
    }
    // 前置条件全部满足：先按同一身份落一次盘（写不动就不进 run，不因写盘失败把旧 child 停掉）。
    try {
      persist()
    } catch (error) {
      return unavailableWrite(key, error, { childId: entry.id, dispose: 'kept' })
    }
    let beforeTurnFailure = null
    try {
      const result = await pool.run({
        parent,
        key,
        prompt,
        signal,
        timeoutMs,
        agentOptions,
        // 池也按 allowReplacement:false 跳过「停止未确认」的探恢复（两层都挡住）。
        allowReplacement: false,
        requireExistingSessionId: required,
        beforeTurn: () => {
          try {
            persist()
          } catch (error) {
            beforeTurnFailure = error
            throw Object.assign(
              new Error(`身份落盘失败，已在真激活之前中止（不启动 child）：${messageOf(error)}`),
              { code: 'IDENTITY_WRITE_FAILED', reason: 'identity-write-failed', cause: error },
            )
          }
        },
      })
      let persisted = false
      let persistError = ''
      try {
        persisted = persist().written === true
        if (!persisted) persistError = '未落盘'
      } catch (error) {
        persistError = messageOf(error)
      }
      return {
        status: 'completed',
        key,
        ...result,
        persisted,
        persistError,
        deliveryHold: '',
        existingOnly: { requestedChildId: required, childId: result.sessionId, protection: 'existing-child-only', runFailure: '' },
        identity: identityDiagnostic(),
      }
    } catch (error) {
      if (beforeTurnFailure) {
        return unavailableWrite(key, beforeTurnFailure, { childId: error?.dispose === 'dropped' ? '' : entry.id, dispose: error?.dispose || 'kept' })
      }
      // busy 竞态：busy 抛在池的 try/finally 之外，entry.busy 仍是那一轮的值。
      if (pool.entries.get(key)?.busy === true && !error?.code) {
        return existingOnlyStop(key, required, {
          status: 'busy',
          code: 'CONTINUATION_BUSY',
          reason: 'busy',
          childId: entry.id,
          error: '同一子会话已有任务运行：严格入口只明确回报 busy，不排队、不 retire、不换人（FIFO 排队不在本修复范围）。',
        })
      }
      // 失败/超时/取消（新边界）：pre-delivery 失败保留原 child、撤回预留；已尝试 send 的失败保留持久 hold，
      // 不 interrupt/drain/退役；只有默认路径或显式卸载才走既有收尾。如实返回，不重发、不自动恢复。
      let persisted = false
      let persistError = ''
      let deliveryHold = error?.code === 'DELIVERY_UNKNOWN' || error?.reason === 'delivery-unknown' ? 'held' : ''
      try {
        persist()
        persisted = true
      } catch (issue) {
        persistError = messageOf(issue)
        if (error?.reason === 'pre-delivery-failed') {
          // 撤回失败：盘面仍是 v2 held（此前 beforeTurn persist 已成功）；把内存恢复成同样的 hold，
          // 否则后续普通轮会以为没发过而真的发出去。如实报 withdraw-failed，不报原档不变。
          deliveryHold = 'withdraw-failed'
          entry.held = true
          entry.heldAt = entry.heldAt || new Date().toISOString()
          if (entry.turnReserved !== true) {
            entry.turns += 1
            entry.turnReserved = true
          }
          // 盘面历史预算已含本次 prompt 的预留值；内存必须补回同样的量，不能比盘面少。
          entry.historyChars += String(prompt ?? '').length
        }
      }
      const reason = error?.reason ?? 'error'
      const code = error?.code
        || (reason === 'timeout' ? 'CONTINUATION_TIMEOUT' : reason === 'aborted' ? 'CONTINUATION_ABORTED' : 'CONTINUATION_FAILED')
      return {
        status: 'unavailable',
        key,
        code,
        reason,
        error: messageOf(error),
        sessionId: error?.sessionId ?? entry.id,
        dispose: error?.dispose ?? '',
        persisted,
        persistError,
        deliveryHold,
        // 诊断词按真实边界：只许用已在案的 child；已尝试 send 的失败是持久 hold（未解决），不是旧式 teardown。
        existingOnly: {
          requestedChildId: required,
          childId: entry.id,
          protection: 'existing-child-only',
          runFailure: deliveryHold === 'held' || deliveryHold === 'withdraw-failed' ? 'delivery-unknown-held' : 'pre-delivery-kept',
        },
        identity: identityDiagnostic(),
      }
    }
  }

  async function observe({ parent, goal, prompt, signal, timeoutMs, agentOptions = {}, allowReplacement = true, requireExistingSessionId = '' } = {}) {
    const key = continuationKey(goal, prefix)
    // 严格入口：明确要求「只许已在案的精确同一个 child」时走独立分支；默认路径（无这些参数）一字不变。
    if (existingOnly || allowReplacement === false || (typeof requireExistingSessionId === 'string' && requireExistingSessionId)) {
      return observeExistingOnly({ parent, key, prompt, signal, timeoutMs, agentOptions, requireExistingSessionId })
    }
    const ready = ensureIdentityReady()
    if (!ready.ok) return unavailable(key, ready)
    const blocked = blockedKeys.get(key)
    if (blocked) {
      return unavailable(key, { status: 'restore', error: `身份无法恢复/冲突（本轮不新建、不冷续接）：${blocked.reason}` })
    }
    // R4：有「停止未确认」时先显式问池（pool.recover，池自己的判定，不重造）：
    //  · recovered ⇒ 记下 (key, 旧 childId) 的确凿停止证据，允许本轮把盘面那块旧墓碑换成真实新身份；
    //  · hold      ⇒ 池明确说还不能清：本轮 0 start，按池结论返回并保留墓碑，不空跑一遍 run。
    if (pool.pendingStops.has(key)) {
      let recovered = null
      try {
        recovered = await pool.recover(key, { parent })
      } catch {
        recovered = null
      }
      if (recovered?.status === 'recovered' && typeof recovered.childId === 'string' && recovered.childId) {
        recordConfirmedStop(key, recovered.childId, recovered.action)
      } else if (recovered?.status === 'hold') {
        let persisted = false
        let persistError = ''
        try {
          persist()
          persisted = true
        } catch (issue) {
          persistError = messageOf(issue)
        }
        // 2026-12-07：hold 与 stop 墓碑同存时池先给 hold（held/code=DELIVERY_UNKNOWN）：如实报“已发送结果未知”，
        // 不把它降级成 UNCONFIRMED_STOP（那会让后续普通轮以为可以按停止未确认去恢复/换人）。
        const heldHold = recovered.held === true || recovered.code === 'DELIVERY_UNKNOWN'
        return {
          status: 'unavailable',
          key,
          code: heldHold ? 'DELIVERY_UNKNOWN' : 'UNCONFIRMED_STOP',
          reason: heldHold ? 'delivery-unknown' : 'unconfirmed-stop',
          error: heldHold
            ? `子会话上次已发送但结果未知（key=${key} childId=${recovered.childId ?? ''}）：本轮不探恢复、不清墓碑、不停止、0 新 start；只有显式 repair（宿主双注册表 absence）或卸载才能解除。`
            : `子会话停止未确认（key=${key} childId=${recovered.childId ?? ''}：${recovered.reason ?? '停止未确认'}），禁止在该 key 上重建或恢复。`,
          sessionId: recovered.childId ?? '',
          dispose: 'unconfirmed',
          persisted,
          persistError,
          identity: identityDiagnostic(),
        }
      }
    }
    // 已有身份：先落盘，写不动就不进 run（不因为写盘失败把旧 child 停掉，也不新 start）。
    const existing = pool.entries.get(key) ?? pool.durable.get(key)
    if (existing) {
      try {
        persist()
      } catch (error) {
        return unavailableWrite(key, error, { childId: existing.id, dispose: 'kept' })
      }
    }
    let beforeTurnFailure = null
    try {
      const result = await pool.run({
        parent,
        key,
        prompt,
        signal,
        timeoutMs,
        agentOptions,
        // 真激活（startContinuable/sendMessage）之前落身份：childId 一确定就落盘，不等本轮跑完。
        beforeTurn: () => {
          try {
            persist()
          } catch (error) {
            beforeTurnFailure = error
            throw Object.assign(
              new Error(`身份落盘失败，已在真激活之前中止（不启动 child）：${messageOf(error)}`),
              { code: 'IDENTITY_WRITE_FAILED', reason: 'identity-write-failed', cause: error },
            )
          }
        },
      })
      let persisted = false
      let persistError = ''
      try {
        const written = persist()
        persisted = written.written === true
        if (!persisted) persistError = written.reason || '未落盘'
      } catch (error) {
        persistError = messageOf(error)
      }
      return { status: 'completed', key, ...result, persisted, persistError, identity: identityDiagnostic() }
    } catch (error) {
      // 写盘失败是首个错误：不再 persist（不二次覆盖原错、不把旧档洗掉），直接如实返回。
      if (beforeTurnFailure) {
        // 身份还没物化（fresh）时池按 neverStarted 记 dropped；已有身份时按池真实结论报（kept/ok/unconfirmed）。
        const dropped = error?.dispose === 'dropped'
        return unavailableWrite(key, beforeTurnFailure, {
          childId: dropped ? '' : (existing?.id ?? ''),
          dispose: error?.dispose || (existing ? 'kept' : 'dropped'),
        })
      }
      let persisted = false
      let persistError = ''
      try {
        persist()
        persisted = true
      } catch (issue) {
        persistError = messageOf(issue)
      }
      return {
        status: 'unavailable',
        key,
        code: error?.code ?? 'continuation-failed',
        reason: error?.reason ?? 'error',
        error: messageOf(error),
        sessionId: error?.sessionId ?? '',
        dispose: error?.dispose ?? '',
        persisted,
        persistError,
        identity: identityDiagnostic(),
      }
    }
  }

  async function parkFor(goal) {
    const key = continuationKey(goal, prefix)
    const ready = ensureIdentityReady()
    const result = await pool.park(key)
    let persisted = false
    let persistError = ''
    if (!ready.ok) {
      persistError = `身份文件不可用（${ready.status ?? 'unavailable'}）：本轮挂起只留在内存，不写盘`
    } else if (blockedKeys.has(key)) {
      persistError = `身份无法恢复/冲突：本轮挂起只留在内存，不写盘`
    } else {
      try {
        persisted = persist().written === true
      } catch (error) {
        persistError = messageOf(error)
      }
    }
    return { key, ...result, persisted, persistError }
  }

  // 安全卸载：先快照身份，再按池真实结论合并 —— confirmed 同 childId 保留为可冷恢复，unconfirmed 保墓碑。
  // ⛔ 不把「pool.dispose 后 entries 清空」当全部成功；落盘失败如实报 failed 并保留结论。
  async function dispose() {
    const pre = snapshotEntries()
    const settled = await pool.dispose()
    const entries = { ...pre }
    const clearedChildIds = new Map()
    for (const item of settled?.confirmed ?? []) {
      if (!item?.key || !item.childId) continue
      entries[item.key] = rowFor(pre[item.key] ?? identity.entries[item.key], item.childId)
      clearedChildIds.set(item.key, item.childId)
    }
    for (const item of settled?.unconfirmed ?? []) {
      if (!item?.key) continue
      const childId = item.childId || pre[item.key]?.childId
      if (!childId) continue
      entries[item.key] = rowFor(pre[item.key] ?? identity.entries[item.key], childId, { stopUnconfirmed: true, record: item })
    }
    let persisted = 'ok'
    let persistError = ''
    if (!identityFile) {
      persisted = 'failed'
      persistError = '未配置 identityFile：卸载结论无法落盘（重载后不能冷恢复）'
    } else if (identityFailure) {
      persisted = 'failed'
      persistError = `身份文件不可用（${identityFailure.status}）：拒绝用卸载快照覆盖盘面`
    } else {
      try {
        writeEntries(entries, { clearedChildIds })
      } catch (error) {
        persisted = 'failed'
        persistError = messageOf(error)
      }
    }
    return { ...settled, persisted, persistError }
  }

  function status() {
    return {
      identityFile: identityFile ? String(identityFile) : '',
      enabled: Boolean(identityFile),
      identity: identityDiagnostic(),
      persistedAt: lastPersist.at,
      lastPersist,
      entries: [...pool.entries.keys()],
      durable: [...pool.durable.keys()],
      pendingStops: [...pool.pendingStops.entries()].map(([key, record]) => ({ key, childId: record.childId, lastError: record.lastError, attempts: record.attempts })),
      // 诊断用：这些 key 见过墓碑；⛔ 它不是清墓碑的授权（授权只看 confirmedStops 的精确 (key,childId)）。
      tombstonedKeys: [...everTombstoned],
      confirmedStops: confirmedStopKeys(),
      confirmedHistory: [...confirmedHistory],
      // 2026-12-07（§15.10 持久 hold）：这些 key 的 child 上次已发送但结果未知（只在显式 repair/卸载后解除）。
      heldKeys: [...new Set([...pool.entries.values(), ...pool.durable.values()].filter((entry) => entry?.held === true).map((entry) => entry.key))],
      blocked: [...blockedKeys.values()].map((item) => ({ key: item.key, reason: item.reason })),
      objectivePrefix: prefix,
      // 本实例是否「每次 observe 都要求已在案的精确 child」（严格入口）；⛔ 失败语义未解决，别据此承诺身份保持。
      existingOnly: Boolean(existingOnly),
    }
  }

  // 冷恢复：构造时就把盘面身份灌进池（失败只记诊断，不阻断构造；下一轮 observe 会重读）。
  ensureIdentityReady()
  return { pool, identity, observe, parkFor, persist, dispose, status }
}
