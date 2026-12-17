// GENERATED-BY: archive-author-08 的自修链路实现子会话（DSH agent，2026-12-01）
// LAST-EDIT: 同会话首版。纯逻辑层，不 import 任何宿主包、不碰 fs —— 所有 I/O 由 host.mjs 注入，
//            这样正反例可以在真实 Loader 之外的纯函数层被逐一钉住（见 core.test.mjs）。
// PURPOSE: 框架自修链路的纯逻辑内核：条目定位与定点改写、目标归属分类、条件指纹、
//          计划冻结、执行阶段与结论判定。对应预期 §15.3 的 S2/S3/S4/S8/S9 判据。
// ORIGIN: `install/dsh-plan-author/install.mjs` 的 entryIdsOf/findEntry/planUpgrade（定点改写 + 折行 name）
//         与 `install/dsh-goal-observer/install-continuable.mjs` 的活入口识别；宿主侧接口见 host.mjs 头。
// CUMULATIVE-DELTA: 首版。⛔ 不含任何“自动修复已成功”的自证路径：verdict 只在阶段证据齐全时才返回
//          recovered，且行为证据必须来自同 scope 的带 nonce 探针（weak 探针最多 loaded-unproven）。
import { createHash } from 'node:crypto'

/** 计划/记录格式版本。宿主升级后旧计划一律不认。 */
export const SCHEMA = 1

/** 阶段 id：一条链的全部可核环节（顺序即执行顺序）。 */
export const STAGES = Object.freeze([
  'inspected',        // S2：loader 实际 entry/fiber/源码 hash 定位
  'classified',       // 归属与可修性判定（managed / core / self / unknown）
  'source-frozen',    // S3：候选源码字节 + sha 冻结
  'tests-passed',     // S4：声明测试的真实退出码全 0
  'release-staged',   // S5：新 release 落盘并回读 sha 一致
  'backed-up',        // S7：改前配置实际字节归档并复核
  'cas-ok',           // 并发闸：写前配置字节与读取时一致
  'patch-written',    // 配置写入并回读 sha 一致、目标条目唯一
  'loaded',           // S5：Loader 内出现新 entry 且 fiber 激活
  'probe-ok',         // S6：同 scope 带 nonce 的行为探针通过
  'rolled-back',      // S7：失败后按改前字节回滚
  'old-probe-ok',     // S7：回滚后旧行为探针复现
])

/** 结论取值（⛔ 不许把非 recovered 的读数写成已恢复）。 */
export const VERDICTS = Object.freeze([
  'recovered',                  // 仅当同 scope 强探针通过
  'loaded-unproven',            // 加载成功但只有弱证据/无行为探针
  'failed-rolled-back',         // 失败已按改前字节回滚且旧行为复现（问题未修）
  'failed-rollback-unconfirmed', // 回滚/旧行为复核没成立：记录残留、不冒报恢复；普通工程错仍可由 agent 查因后重新 prepare
  'restart-required',           // 目标是 core/npm 包，热载不成立，需重启（不给恢复成功）
  'unsupported',                // 没有该目标的适配器 / 缺公开入口
  'rejected',                   // 写入前就被拒（漂移/并发/归属/自修自身）
])

/** 精确的 sha256 十六进制。接受 Buffer / Uint8Array / string。 */
export function sha256(input) {
  return createHash('sha256').update(input).digest('hex')
}

/** 统一成注释里用的正斜杠路径（Windows 下比较与记录同口径）。 */
export function normPath(value) {
  return String(value).replaceAll('\\', '/')
}

/** 大小写不敏感 + 正斜杠的包含判定；不解析符号链接（那由宿主 realpath 负责）。 */
export function isInside(child, parent) {
  const a = normPath(child).toLowerCase().replace(/\/+$/, '')
  const b = normPath(parent).toLowerCase().replace(/\/+$/, '')
  return a === b || a.startsWith(b + '/')
}

/** YAML 单引号标量：反斜杠换正斜杠、单引号翻倍（与既有安装器同一口径）。 */
export function quote(value) {
  return "'" + String(value).replaceAll('\\', '/').replaceAll("'", "''") + "'"
}

/**
 * 目标条目 id 的行级正则。`id` 可能被写成裸值、单引号或双引号三种形式
 * （真实 profile 被重排过，裸正则 `- id: X` 会漏掉带引号的那条 —— 2026-12-01 独立验收指出）。
 * @param {string} id - 条目 id（已是受控字符集）。
 * @returns {RegExp} 带 `gm` 的锚行正则，捕获组 1=前缀、2=单引号值、3=双引号值、4=裸值、5=尾空白。
 */
export function idLinePattern(id) {
  const escaped = String(id).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  return new RegExp(`^([ \\t]*- id:[ \\t]*)(?:'(${escaped})'|"(${escaped})"|(${escaped}))([ \\t]*)$`, 'gmu')
}

/**
 * 数出配置里该 id 出现几次（三种引号形式都算）。要求恰好 1 才允许改写。
 * @param {string} text - profile 补丁全文。
 * @param {string} id - 条目 id。
 * @returns {number} 出现次数。
 */
export function countEntryId(text, id) {
  return [...text.matchAll(idLinePattern(id))].length
}

/**
 * 解析 `name:` 的单引号标量，支持 YAML 折行（折行按空格拼接）。拒绝猜测边界。
 * 与 plan-author 的实现同口径，但这里导出并额外返回原始跨度，便于定点替换。
 * @param {string} text - 全文。
 * @param {number} from - 块起点（id 行之后）。
 * @param {number} to - 块终点。
 * @returns {{value: string, start: number, end: number, raw: string, folded: boolean, indent: string}} 标量与跨度。
 */
export function parseNameScalar(text, from, to) {
  const block = text.slice(from, to)
  const key = /^[ \t]+name:[ \t]*/mu.exec(block)
  if (key === null) throw new Error('该条目内没有 name: 行：拒绝猜测改写位置。')
  const keyStart = from + key.index
  let cursor = keyStart + key[0].length
  if (text[cursor] !== "'") throw new Error('name: 不是单引号标量：拒绝改写无法确认边界的值。')
  const indent = /^[ \t]*/u.exec(text.slice(keyStart))[0]
  cursor += 1
  const fragments = []
  let fragmentStart = cursor
  let folded = false
  while (cursor <= text.length) {
    const lineEnd = text.indexOf('\n', cursor) === -1 ? text.length : text.indexOf('\n', cursor)
    const line = text.slice(cursor, lineEnd)
    const closeAt = line.indexOf("'")
    if (closeAt !== -1) {
      fragments.push(text.slice(fragmentStart, cursor + closeAt))
      const end = cursor + closeAt + 1
      if (!/^[ \t]*$/u.test(text.slice(end, lineEnd))) throw new Error('name: 闭合引号后还有内容：拒绝猜测。')
      const value = fragments.map(part => part.trim()).filter(part => part !== '').join(' ')
      return { value, start: keyStart, end, raw: text.slice(keyStart, end), folded, indent }
    }
    folded = true
    fragments.push(text.slice(fragmentStart, lineEnd))
    if (lineEnd === text.length) break
    cursor = lineEnd + 1
    while (text[cursor] === ' ' || text[cursor] === '\t') cursor += 1
    fragmentStart = cursor
  }
  throw new Error('name: 单引号标量没有闭合引号：拒绝猜测。')
}

/**
 * 定位唯一一条目标条目：id 行、块边界、name 标量跨度。只读，不改写。
 * @param {string} text - profile 补丁全文。
 * @param {string} id - 目标条目 id。
 * @returns {{idLine: string, idLineStart: number, idLineEnd: number, plain: boolean, name: string, nameStart: number, nameEnd: number, folded: boolean, indent: string}} 定位结果。
 */
export function parseEntry(text, id) {
  const hits = [...text.matchAll(idLinePattern(id))]
  if (hits.length === 0) throw new Error(`找不到条目 ${id}。`)
  if (hits.length > 1) throw new Error(`条目 ${id} 在配置里出现 ${hits.length} 次（含引号形式）：要求恰好 1 次，拒绝猜测改哪一条。`)
  const hit = hits[0]
  const idLineStart = hit.index
  const idLineEnd = idLineStart + hit[0].length
  const rest = text.slice(idLineEnd)
  const next = /^[ \t]*- id:[ \t]/mu.exec(rest)
  const blockEnd = idLineEnd + (next === null ? rest.length : next.index)
  const plain = hit[4] !== undefined
  const parsed = parseNameScalar(text, idLineEnd, blockEnd)
  return {
    idLine: hit[0],
    idLineStart,
    idLineEnd,
    plain,
    name: parsed.value,
    nameStart: parsed.start,
    nameEnd: parsed.end,
    folded: parsed.folded,
    indent: parsed.indent,
  }
}

/**
 * 只改目标条目：id 值（保持原引号风格）与 name 标量。其它字节一律不动。
 * ⚠️ 同 ID 只换 name 不会触发宿主增量装载（2026-11-23 实测），所以 id 必须一起换。
 * 两种改写模式：
 * ① `hash`：新旧入口同目录、只有 64 位 release 哈希不同 ⇒ **只替换那个哈希**（真实 profile 的折行外观不变）；
 * ② `span`：非折行 ⇒ 整段替换 name 标量；
 * ③ 折行且目录不同 ⇒ 拒绝（⛔ 不猜 YAML 折行排版）。
 * @param {{text: string, oldId: string, newId: string, newName: string}} spec - 改写规格。
 * @returns {{after: string, mode: 'hash'|'span', beforeId: string, afterId: string}} 改写结果。
 */
export function rewriteEntry({ text, oldId, newId, newName }) {
  const found = parseEntry(text, oldId)
  if (!/^[a-z][a-z0-9-]*[0-9a-f]{12}$/u.test(newId)) throw new Error(`新条目 id 形状不对（${newId}）。`)
  const hit = idLinePattern(oldId).exec(text)
  if (hit === null) throw new Error(`找不到条目 ${oldId} 的 id 行。`)
  const quoteStyle = hit[2] !== undefined ? "'" : hit[3] !== undefined ? '"' : ''
  const newIdLine = `${hit[1]}${quoteStyle}${newId}${quoteStyle}${hit[5]}`
  const withId = text.slice(0, hit.index) + newIdLine + text.slice(hit.index + hit[0].length)
  const shift = newIdLine.length - hit[0].length
  const oldNorm = normPath(found.name)
  const newNorm = normPath(newName)
  const hashOf = value => /releases\/([0-9a-f]{64})\//iu.exec(value)?.[1]
  const dirOf = value => value.slice(0, value.lastIndexOf('/releases/'))
  const oldHash = hashOf(oldNorm)
  const newHash = hashOf(newNorm)
  if (oldHash !== undefined && newHash !== undefined && oldHash !== newHash && dirOf(oldNorm) === dirOf(newNorm)) {
    // ① 同目录只换哈希：无论折行与否都能精确命中，且字节外观不变。
    const occurrences = withId.split(oldHash).length - 1
    if (occurrences !== 1) throw new Error(`旧 release 哈希在配置里出现 ${occurrences} 次（要求恰好 1 次）：拒绝改写。`)
    const at = withId.indexOf(oldHash)
    const nameStart = found.nameStart + shift
    const nameEnd = found.nameEnd + shift
    if (at < nameStart || at + oldHash.length > nameEnd) throw new Error('旧 release 哈希不在该条目的 name 值内：拒绝改写。')
    return { after: withId.replace(oldHash, newHash), mode: 'hash', beforeId: oldId, afterId: newId }
  }
  if (found.folded) throw new Error('name 是 YAML 折行且新旧目录不同：拒绝猜排版（请把条目写成单行或用同目录 release 升级）。')
  const reparsed = parseEntry(withId, newId)
  return {
    after: `${withId.slice(0, reparsed.nameStart)}${reparsed.indent}name: ${quote(newName)}${withId.slice(reparsed.nameEnd)}`,
    mode: 'span',
    beforeId: oldId,
    afterId: newId,
  }
}

/**
 * 归属分类：这条链只能修「明确归属的本地 Host 插件」。core / npm 包 / 未知 / 自修自身都拒绝。
 * @param {{adapter: object|undefined, entryId: string, entryName: string, selfRoot: string, repoRoot: string, coreRoots: readonly string[]}} spec - 分类输入。
 * @returns {{kind: 'managed'|'core-package'|'self-target'|'unsupported', editable: boolean, reason: string}} 分类结果。
 */
export function classifyTarget({ adapter, entryId, entryName, selfRoot, repoRoot, coreRoots }) {
  const source = normPath(entryName)
  if (isInside(source, selfRoot)) {
    return { kind: 'self-target', editable: false, reason: '目标是自修控制器自身：拒绝让控制器改自己的加载路径（会失去回滚能力）。' }
  }
  for (const root of coreRoots) {
    if (isInside(source, root) || source.toLowerCase().includes('/node_modules/')) {
      return { kind: 'core-package', editable: false, reason: `目标落在核心包/依赖树（${root}）：热载不成立，只能 restart-required。` }
    }
  }
  if (adapter === undefined) {
    return { kind: 'unsupported', editable: false, reason: '没有该目标的适配器：不为未知插件猜归属，拒绝执行。' }
  }
  if (!adapter.entryIdPattern.test(entryId)) {
    return { kind: 'unsupported', editable: false, reason: `条目 ${entryId} 不匹配适配器 ${adapter.id} 的受管入口形状：拒绝改写非本插件条目。` }
  }
  if (!isInside(source, `${repoRoot}/${adapter.ownerDir}`)) {
    return { kind: 'unsupported', editable: false, reason: `条目入口 ${entryName} 不在 owner 目录 ${adapter.ownerDir} 下：归属不明，拒绝。` }
  }
  if (adapter.exactDisposer !== true) {
    return { kind: 'unsupported', editable: false, reason: '适配器未声明 exact disposer：不假装能安全卸载未知注册。' }
  }
  return { kind: 'managed', editable: true, reason: `受管本地插件 ${adapter.id}（owner ${adapter.ownerDir}）。` }
}

/** 稳定 JSON：键排序，便于算条件指纹。 */
export function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * 条件指纹：同一条件不自动反复 apply 的依据（根 / 条目 / 源码 / 配置 / 测试 / 探针声明）。
 * @param {object} condition - 条件字段。
 * @returns {string} sha256 十六进制。
 */
export function conditionsOf(condition) {
  return sha256(stableJson({ schema: SCHEMA, ...condition }))
}

/** 计划 id：条件指纹 + 目标 + 候选，便于持久日志续接。 */
export function planIdOf({ targetId, conditions }) {
  return `${targetId}-${conditions.slice(0, 16)}`
}

/**
 * 冻结计划。任何一条前置不满足都在这里拒，⛔ 不进 apply。
 * @param {object} spec - 计划输入。
 * @returns {object} 冻结计划。
 */
export function buildPlan(spec) {
  const {
    targetId, adapter, classification, inspection, candidate, tests, probe, condition, now,
  } = spec
  if (classification.editable !== true) {
    return { ok: false, refusal: classification.reason, verdict: classification.kind === 'core-package' ? 'restart-required' : 'rejected' }
  }
  const failedTests = tests.filter(test => test.exitCode !== 0)
  if (failedTests.length > 0) {
    return { ok: false, refusal: `声明的测试未全过：${failedTests.map(test => `${test.id}=${test.exitCode}`).join('、')}`, verdict: 'rejected' }
  }
  if (tests.length === 0) return { ok: false, refusal: '没有声明任何测试入口：拒绝无证据的加载。', verdict: 'rejected' }
  const conditions = conditionsOf(condition)
  const plan = {
    schema: SCHEMA,
    planId: planIdOf({ targetId, conditions }),
    createdAt: now(),
    targetId,
    adapter: adapter.id,
    ownerDir: adapter.ownerDir,
    entry: { id: inspection.entryId, name: inspection.entryName, fiberState: inspection.fiberState, sourceSha256: inspection.sourceSha256 },
    candidate: {
      modules: candidate.modules,
      releaseDir: candidate.releaseDir,
      releaseSha256: candidate.releaseSha256,
      entryPath: candidate.entryPath,
      entryId: candidate.entryId,
      expectedProbe: candidate.expectedProbe,
    },
    tests: tests.map(test => ({ id: test.id, exitCode: test.exitCode, argv: test.argv, sourceSha256: test.sourceSha256, outputSha256: test.outputSha256, tail: test.tail })),
    probe,
    conditions,
    patch: { path: inspection.patchPath, sha256: inspection.patchSha256, beforeBytes: inspection.patchBytes },
  }
  return { ok: true, plan }
}

/**
 * 读阶段表得出唯一结论。⛔ 只有同 scope 强探针通过才算 recovered。
 * @param {Array<{id: string, ok: boolean, detail?: string}>} stages - 已跑阶段。
 * @param {{probeStrength?: 'strong'|'weak'|'none', wrote?: boolean, rolledBack?: boolean, oldBehaviorOk?: boolean, targetKind?: string}} facts - 判定事实。
 * @returns {{verdict: string, reason: string, recovered: boolean}} 结论。
 */
export function verdictOf(stages, facts = {}) {
  const byId = new Map(stages.map(stage => [stage.id, stage]))
  const ok = id => byId.get(id)?.ok === true
  const failed = id => byId.has(id) && byId.get(id).ok !== true
  if (facts.targetKind === 'core-package') {
    return { verdict: 'restart-required', reason: '目标是核心包/依赖：热载不成立，需重启宿主；不给恢复成功。', recovered: false }
  }
  if (facts.targetKind === 'unsupported' || facts.targetKind === 'self-target') {
    return { verdict: facts.targetKind === 'self-target' ? 'rejected' : 'unsupported', reason: '目标不可由本控制器热修。', recovered: false }
  }
  const preWriteFail = failed('inspected') || failed('classified') || failed('source-frozen') || failed('tests-passed') || failed('release-staged') || failed('backed-up') || failed('cas-ok')
  if (facts.wrote !== true) {
    if (preWriteFail) {
      const first = stages.find(stage => stage.ok !== true)
      return { verdict: 'rejected', reason: `写入前被拒：${first?.id} — ${first?.detail ?? ''}`, recovered: false }
    }
    return { verdict: 'rejected', reason: '没有发生写入，链路未到加载环节。', recovered: false }
  }
  if (ok('loaded') && ok('probe-ok') && facts.probeStrength === 'strong' && facts.distinguishable === true) {
    return { verdict: 'recovered', reason: '同 scope 带 nonce 的行为探针命中可归属新实现、且与旧基线可区分。', recovered: true }
  }
  if (facts.rolledBack === true) {
    return ok('old-probe-ok') && facts.oldBehaviorOk === true
      ? { verdict: 'failed-rolled-back', reason: '新实现未通过验证，已按改前字节回滚且旧行为复现；问题未修。', recovered: false }
      : { verdict: 'failed-rollback-unconfirmed', reason: '已尝试回滚但旧行为未复现：记录残留，⛔ 不写已修复；普通工程错由 agent 查因后重新 prepare（⛔ 不原样盲重试）。', recovered: false }
  }
  if (ok('loaded')) {
    // 探针阶段存在且失败 ⇒ 这是失败且未确认回滚，⛔ 不许降级成「已加载但未证明」。
    if (failed('probe-ok')) {
      return { verdict: 'failed-rollback-unconfirmed', reason: '加载成立但行为探针失败、且回滚未确认：记录残留，⛔ 不写已恢复。', recovered: false }
    }
    return { verdict: 'loaded-unproven', reason: '已加载，但只有弱证据/没有同 scope 行为探针：不算恢复。', recovered: false }
  }
  return { verdict: 'failed-rollback-unconfirmed', reason: '加载未成立且回滚未确认：记录残留状态，需按日志查因后重新 prepare。', recovered: false }
}

/** 一条持久日志行（JSONL）。宿主只追加，不重写历史。 */
export function journalLine(record) {
  return JSON.stringify({ schema: SCHEMA, at: new Date().toISOString(), ...record }) + '\n'
}

/** 探针证据强度：strong=同 scope 行为差异；weak=只有自报/服务面；none=拿不到。 */
export const PROBE_STRENGTHS = Object.freeze(['strong', 'weak', 'none'])

/**
 * 比较一次探针读数与期望。**未知一律保留 unknown，⛔ 不当作通过**。
 * `present` 必须是显式 true/false；缺读数、缺期望、`present` 缺失或带 error 都算 unknown。
 * @param {{present?: boolean, marker?: string, nonceEcho?: boolean, selfReport?: string, error?: string}|undefined} actual - 实际读数。
 * @param {{present: boolean, marker?: string, nonceEcho?: boolean, selfReport?: string}|undefined} expected - 期望读数。
 * @returns {{match: boolean, unknown: boolean, why: string}} 比较结果。
 */
export function compareProbeSignal(actual, expected) {
  if (expected === undefined || (expected.present !== true && expected.present !== false)) {
    return { match: false, unknown: true, why: '没有可判定的期望读数：保留 unknown，不算通过。' }
  }
  if (actual === undefined) return { match: false, unknown: true, why: '探针没有返回读数：保留 unknown。' }
  if (actual.error !== undefined) return { match: false, unknown: false, why: `探针报错：${actual.error}` }
  if (actual.present !== true && actual.present !== false) {
    return { match: false, unknown: true, why: `探针读数缺 present（${String(actual.present)}）：保留 unknown，⛔ 不当成「不存在」。` }
  }
  if (actual.present !== expected.present) {
    return { match: false, unknown: false, why: `探针可见性不符：实际 present=${actual.present}，期望 ${expected.present}。` }
  }
  if (expected.present === false) return { match: true, unknown: false, why: '探针工具/服务按期望不可见（旧行为基线）。' }
  for (const field of ['marker', 'selfReport']) {
    if (expected[field] === undefined) continue
    if (actual[field] === undefined) return { match: false, unknown: true, why: `实际读数缺 ${field}：保留 unknown。` }
    if (actual[field] !== expected[field]) return { match: false, unknown: false, why: `${field} 不符：实际 ${actual[field]}，期望 ${expected[field]}。` }
  }
  if (expected.nonceEcho === true && actual.nonceEcho !== true) {
    return { match: false, unknown: false, why: '探针没有原样回显 nonce：不能证明走的是本次调用链。' }
  }
  return { match: true, unknown: false, why: '读数与期望一致。' }
}

/**
 * 回滚核验的期望：**用 apply 前实测的旧行为基线**，⛔ 不用候选的期望（那是新行为的期望）。
 * ⚠️ 基线无法判定时返回 `undefined`（= 未知），⛔ 不许伪造 `{present:false}` 把缺证据说成「旧行为不可见」。
 * @param {{present?: boolean, marker?: string, nonceEcho?: boolean, selfReport?: string, error?: string}|undefined} baseline - apply 前的实测读数。
 * @returns {{present: boolean, marker?: string, nonceEcho?: boolean, selfReport?: string}|undefined} 回滚期望或 undefined（未知）。
 */
export function rollbackExpectation(baseline) {
  if (baseline === undefined || baseline.error !== undefined) return undefined
  if (baseline.present !== true && baseline.present !== false) return undefined
  return {
    present: baseline.present,
    ...baseline.marker !== undefined ? { marker: baseline.marker } : {},
    ...baseline.selfReport !== undefined ? { selfReport: baseline.selfReport } : {},
    ...baseline.present === true ? { nonceEcho: true } : {},
  }
}

/**
 * 判别「新行为与旧基线是否可区分」。nonce 只证明这次调用发生过 —— 旧 handler 也会 echo nonce，
 * 所以**不能**拿 nonce 当新实现证据。判据：
 * ① 适配器必须声明候选 marker；
 * ② 旧基线必须**明确 present:false 且无 error** 才证明「旧探针不存在」⇒ 新出现即可归属；
 * ③ 旧基线 present:true 但缺 marker ⇒ 无法判别 ⇒ 最多 loaded-unproven；
 * ④ marker 与旧基线相同 ⇒ 区分不了新旧 ⇒ 最多 loaded-unproven。
 * ⛔ 基线未知（undefined / 带 error / present 非布尔）不许当「旧不存在」。
 * @param {object} adapter - 适配器。
 * @param {{present?: boolean, marker?: string, selfReport?: string, error?: string}|undefined} baseline - apply 前实测基线。
 * @returns {{distinguishable: boolean, why: string}} 判定。
 */
export function distinguishability(adapter, baseline) {
  const expected = adapter?.probe?.expectedMarker
  if (typeof expected !== 'string' || expected === '') {
    return { distinguishable: false, why: '适配器没有声明候选 marker：无法把行为归属到候选发行，最多 loaded-unproven。' }
  }
  if (baseline === undefined) return { distinguishable: false, why: '没有旧行为基线：无法判别新旧，最多 loaded-unproven。' }
  if (baseline.error !== undefined) return { distinguishable: false, why: `旧基线读数报错（${baseline.error}）：保留 unknown，最多 loaded-unproven。` }
  if (baseline.present === false) {
    return { distinguishable: true, why: '旧基线明确不可见（present:false 且无 error）：新出现读数即可归属候选发行。' }
  }
  if (baseline.present !== true) {
    return { distinguishable: false, why: `旧基线 present 不是显式 true/false（${String(baseline.present)}）：保留 unknown，最多 loaded-unproven。` }
  }
  if (typeof baseline.marker !== 'string' || baseline.marker === '') {
    return { distinguishable: false, why: '旧基线可见但没有 marker：无法判别新旧，最多 loaded-unproven。' }
  }
  if (baseline.marker === expected) {
    return { distinguishable: false, why: `候选 marker 与旧基线相同（${expected}）：nonce/marker 都区分不了新旧，最多 loaded-unproven。` }
  }
  return { distinguishable: true, why: `旧基线 marker=${baseline.marker} 与候选 marker=${expected} 不同：行为可区分。` }
}

/**
 * 新实现的期望读数：marker 由**适配器声明**（⛔ 不接受调用方自报通过），
 * selfReport 默认要求「与旧基线不同」，只声明了期望值时才按声明值比。
 * @param {object} adapter - 适配器。
 * @param {{present: boolean, marker?: string, selfReport?: string}|undefined} baseline - 旧行为基线。
 * @returns {{present: boolean, marker?: string, nonceEcho?: boolean, selfReport?: string}|undefined} 期望。
 */
export function newBehaviorExpectation(adapter, baseline) {
  const spec = adapter?.probe
  if (spec === undefined || spec.kind === 'none') return undefined
  if (spec.kind === 'service-surface') return { present: true }
  const expected = { present: true, nonceEcho: true }
  if (typeof spec.expectedMarker === 'string') expected.marker = spec.expectedMarker
  if (typeof spec.expectedSelfReport === 'string') expected.selfReport = spec.expectedSelfReport
  return expected
}

/** 阶段记录器：顺序追加、失败不抛（结论由 verdictOf 判）。 */
export function makeStages() {
  const stages = []
  return {
    stages,
    step(id, ok, detail) {
      const record = { id, ok: ok === true, ...detail === undefined ? {} : { detail: String(detail).slice(0, 500) } }
      stages.push(record)
      return record.ok
    },
    fail(id, detail) {
      return this.step(id, false, detail)
    },
  }
}

/**
 * 自修链路的组合接口（S8）：可参数化、可组合、能执行。
 * 所有 I/O 由 ports 注入；本函数不 import fs，也不碰任何私有宿主状态。
 * @param {{host: object, adapters: object, candidateFor: Function}} ports - 端口集合。
 * @returns {{inspect: Function, prepare: Function, apply: Function, rollback: Function, status: Function}} 链路 API。
 */
export function createSelfRepair({ host, adapters, candidateFor }) {
  /** 进程内已冻结的计划（不写盘：计划本身含改前配置正文，⛔ 不落持久文件）。 */
  const plans = new Map()
  /** 交易互斥：同一 planId 不允许两个 apply/rollback 并发双过 pre-check（持久日志防跨重载）。 */
  const inFlight = new Set()

  /** 从配置全文里列出适配器受管入口 id（**保留重复**：同一 id 的裸写 + 引号写各算一条，⛔ 不 Set 去重）。 */
  function managedEntryIds(text, adapter) {
    if (adapter === undefined) return []
    const ids = []
    const pattern = new RegExp(`^[ \\t]*- id:[ \\t]*(?:'(${adapter.entryIdPrefix}[0-9a-f]{12})'|"(${adapter.entryIdPrefix}[0-9a-f]{12})"|(${adapter.entryIdPrefix}[0-9a-f]{12}))[ \\t]*$`, 'gmu')
    for (const match of text.matchAll(pattern)) ids.push(match[1] ?? match[2] ?? match[3])
    return ids
  }

  /** S2：定位「当前实际在跑的那份」——loader 行 + 磁盘字节 + 发行指纹 + 自报（loaded.json 只作旁证）。 */
  async function inspect({ targetId, adapterId, entryId } = {}) {
    const adapter = adapters.get(adapterId ?? targetId)
    const patch = await host.readPatch()
    const entryIds = managedEntryIds(patch.text, adapter)
    let reason
    let resolvedEntryId = entryId ?? (entryIds.length === 1 ? entryIds[0] : undefined)
    if (adapter !== undefined && entryIds.length > 1) {
      // 多条受管入口：拒绝猜。旧版本残留本身就是要报出来的事实。
      reason = `配置里有多条 ${adapter.id} 受管入口（${entryIds.join('、')}）：拒绝在无法确定唯一生产入口时改写。`
    }
    const inspection = adapter === undefined || resolvedEntryId === undefined
      ? { entryId: resolvedEntryId, entryName: undefined, fiberState: null, fiberActive: false, duplicateEntries: 0, loaderSiblings: [], releaseReadable: false, selfReport: { known: false, why: '没有适配器或唯一入口。' }, loadedHint: { readable: false }, pid: process.pid, at: host.now().toISOString() }
      : await host.inspectEntry({ entryId: resolvedEntryId, adapter })
    const classification = classifyTarget({
      adapter,
      entryId: resolvedEntryId ?? '',
      entryName: inspection.entryName ?? '',
      selfRoot: host.selfRoot,
      repoRoot: host.repoRoot,
      coreRoots: host.coreRoots,
    })
    return {
      ok: true,
      targetId,
      adapterId: adapter?.id,
      patch: { path: patch.path, sha256: patch.sha256, bytes: patch.bytes.length },
      entryIds,
      entryId: resolvedEntryId,
      inspection,
      classification,
      ...reason === undefined ? {} : { refusal: reason },
    }
  }

  /** S3/S4：冻结候选源码与声明测试，产出可校验的计划（⛔ 不写任何文件）。 */
  async function prepare({ targetId, adapterId, entryId, candidate, moduleSources, testIds, agent, signal } = {}) {
    const adapter = adapters.get(adapterId ?? targetId)
    if (adapter === undefined) {
      return { ok: false, verdict: 'unsupported', refusal: `没有目标 ${adapterId ?? targetId} 的适配器：未知目标拒绝。` }
    }
    // 显式映射：`moduleSources` 是「模块名 → 相对路径」的简写，⛔ 不许被静默丢弃。
    if (moduleSources !== undefined) {
      if (candidate?.modules !== undefined) return { ok: false, verdict: 'rejected', refusal: 'candidate.modules 与 moduleSources 不能同时给。' }
      candidate = { modules: moduleSources }
    }
    // 候选覆盖（moduleSources / candidate.modules）只有「声明测试真的跑冻结候选」的适配器才允许；
    // 否则那些测试跑的是 repo 源、覆盖不到替代候选 ⇒ 明确拒绝，⛔ 不用 import 预检冒充行为回归。
    if (candidate?.modules !== undefined && adapter.testsBoundToCandidate !== true) {
      return { ok: false, verdict: 'rejected', refusal: `适配器 ${adapter.id} 的声明测试没有绑定冻结候选（testsBoundToCandidate=false）：拒绝用 moduleSources 换候选（测试会覆盖不到新字节）。` }
    }
    const current = await inspect({ targetId, adapterId, entryId })
    if (current.refusal !== undefined) return { ok: false, verdict: 'rejected', refusal: current.refusal, inspection: current.inspection }
    // 多重受管入口：**按 Loader 里实际活动条目**判，不只看配置文本的 regex 计数
    // （带 inline comment 或另一处 id 写法时文本计数可能漏，旧 handler 仍在）。
    const activeSiblings = (current.inspection.loaderSiblings ?? []).filter(item => item.fiberActive === true)
    if (activeSiblings.length > 1) {
      return {
        ok: false,
        verdict: 'rejected',
        refusal: `Loader 里有 ${activeSiblings.length} 条活动的受管入口（${activeSiblings.map(item => item.id).join('、')}）：旧 handler 仍在，拒绝在归属不唯一时改写。`,
        inspection: current.inspection,
      }
    }
    if (current.classification.editable !== true) {
      return {
        ok: false,
        verdict: current.classification.kind === 'core-package' ? 'restart-required' : 'rejected',
        refusal: current.classification.reason,
        inspection: current.inspection,
      }
    }
    const declared = adapter.tests.map(test => test.id)
    const wanted = testIds === undefined ? declared : testIds
    const unknownTests = wanted.filter(id => !declared.includes(id))
    if (unknownTests.length > 0) {
      return { ok: false, verdict: 'rejected', refusal: `未声明的测试入口：${unknownTests.join('、')}（⛔ 不接受任意命令行）。` }
    }
    let frozen
    try {
      frozen = await candidateFor({ adapter, override: candidate?.modules })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `候选源码冻结失败：${String(error?.message ?? error)}` }
    }
    // S3：先落发行（按内容哈希），再对**冻结字节本身**做 import 预检 —— 语法错/顶层 throw 在这里就暴露，
    // 不是「复制过去就算过」。这一步不改 profile，只落下不会覆盖的内容寻址目录。
    let staged
    try {
      staged = await host.stageRelease({ adapter, candidate: frozen })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `冻结候选落发行失败：${String(error?.message ?? error)}` }
    }
    let preflight
    try {
      preflight = await host.importPreflight({ adapter, candidate: frozen, signal })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `冻结候选 import 预检失败（${frozen.entryPath}）：${String(error?.message ?? error)}`, candidateImport: { entryPath: frozen.entryPath } }
    }
    // S4：真实退出码。任何一条非 0 都不进加载。
    let tests
    try {
      tests = await host.runTests({ tests: adapter.tests.filter(test => wanted.includes(test.id)), candidate: frozen, adapter, signal })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `声明测试未能执行或已取消：${String(error?.message ?? error)}` }
    }
    // 漂移重核：测试前后都要重新读**磁盘源码与测试文件**，不能只信内存里的 bytes。
    let drift
    try {
      drift = await host.assertNoDrift({ adapter, candidate: frozen, tests })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `候选或测试在 prepare 期间漂移：${String(error?.message ?? error)}`, tests }
    }
    // 旧行为基线：回滚要按它核（⛔ 不用候选期望）。nonce 只证明这次调用发生过，旧 handler 也会 echo。
    const baselineNonce = host.randomId()
    let baseline
    try {
      baseline = await host.probe({ spec: adapter.probe, agent, nonce: baselineNonce, adapter })
    } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: `旧行为基线探针抛错：${String(error?.message ?? error)}（⛔ 缺基线不进加载）`, tests }
    }
    // 可区分性：候选 marker 必须与旧基线不同（旧探针不可见也算可区分），否则最多 loaded-unproven。
    const distinguish = distinguishability(adapter, baseline)
    const probeStrength = adapter.probe.strength === 'strong' && distinguish.distinguishable ? 'strong' : (adapter.probe.kind === 'none' ? 'none' : 'weak')
    const expectedSelfReport = typeof adapter.probe?.expectedSelfReport === 'string'
      ? adapter.probe.expectedSelfReport
      : undefined
    const condition = {
      targetId,
      adapterId: adapter.id,
      entryId: current.entryId,
      entryName: current.inspection.entryName,
      loadedSourceSha256: current.inspection.sourceSha256,
      releaseSha256: current.inspection.releaseSha256,
      patchSha256: current.patch.sha256,
      candidateReleaseSha256: frozen.releaseSha256,
      candidateEntryId: frozen.entryId,
      tests: tests.map(test => ({ id: test.id, sourceSha256: test.sourceSha256 })),
      probeKind: adapter.probe.kind,
      expectedMarker: adapter.probe.expectedMarker ?? null,
      expectedSelfReport: expectedSelfReport ?? null,
      baseline: { present: baseline.present === true, marker: baseline.marker ?? null, selfReport: baseline.selfReport ?? null },
      distinguishable: distinguish.distinguishable,
      candidateImportOk: preflight.ok === true,
    }
    const built = buildPlan({
      targetId,
      adapter,
      classification: current.classification,
      inspection: {
        entryId: current.entryId,
        entryName: current.inspection.entryName,
        fiberState: current.inspection.fiberState,
        sourceSha256: current.inspection.sourceSha256,
        patchPath: current.patch.path,
        patchSha256: current.patch.sha256,
        patchBytes: current.patch.bytes,
      },
      candidate: {
        modules: frozen.modules.map(mod => ({ name: mod.name, sha256: mod.sha256 })),
        releaseDir: frozen.releaseDir,
        releaseSha256: frozen.releaseSha256,
        entryPath: frozen.entryPath,
        entryId: frozen.entryId,
        expectedProbe: adapter.probe,
      },
      tests,
      probe: adapter.probe,
      condition,
      now: host.now,
    })
    if (built.ok !== true) return { ok: false, verdict: built.verdict, refusal: built.refusal, tests }
    // 一次读取同时拿到 bytes/text/sha，并**显式比对** prepare 开始时那一份；变了就结构化拒绝（⛔ 不重试）。
    const finalPatch = await host.readPatch()
    if (finalPatch.sha256 !== current.patch.sha256) {
      return {
        ok: false,
        verdict: 'rejected',
        refusal: '配置在 prepare 期间发生变化（CAS 绑定失败）：重新 prepare（⛔ 不把新正文绑到旧 hash 上）。',
        observe: { expectedSha256: current.patch.sha256, observedSha256: finalPatch.sha256 },
        tests,
      }
    }
    const plan = {
      ...built.plan,
      modules: frozen.modules,
      beforeText: finalPatch.text,
      baseline,
      expectedSelfReport,
      probeKind: adapter.probe.kind,
      probeStrength,
      distinguishable: distinguish.distinguishable,
      distinguishWhy: distinguish.why,
      stagedImport: preflight,
      driftAtPrepare: drift,
      conditionFacts: condition,
      // 主体绑定：内存里保存**exact agent 实例**；落盘只留可序列化的 ownerId。
      agent: agent ?? undefined,
      ownerId: typeof agent?.id === 'string' ? agent.id : undefined,
    }
    plans.set(plan.planId, plan)
    await host.journalAppend({ kind: 'prepared', targetId, planId: plan.planId, ownerId: plan.ownerId ?? null, conditions: plan.conditions, tests: plan.tests.map(test => ({ id: test.id, exitCode: test.exitCode, sourceSha256: test.sourceSha256 })), candidateImport: preflight.ok === true })
    return {
      ok: true,
      plan: {
        planId: plan.planId,
        targetId,
        adapterId: adapter.id,
        entry: plan.entry,
        candidate: plan.candidate,
        tests: plan.tests,
        conditions: plan.conditions,
        condition: plan.conditionFacts,
        probe: { kind: plan.probeKind, strength: plan.probeStrength },
        baseline: plan.baseline,
        candidateImport: preflight,
      },
    }
  }

  /** 同条件不自动反复 apply：日志里已有 attempt-started / applied 记录就拒（看**全量**日志，⛔ 只看末 N 条）。 */
  async function assertNotRepeated(plan) {
    const records = await host.journalRecent()
    const same = records.filter(record => (record.kind === 'attempt-started' || record.kind === 'applied') && record.conditions === plan.conditions)
    if (same.length > 0) {
      const last = same[same.length - 1]
      const why = last.kind === 'attempt-started'
        ? `已有未收尾的执行记录（planId=${last.planId ?? '?'}，说明上次写后可能崩溃）`
        : `已执行过（planId=${last.planId ?? '?'}，verdict=${last.verdict ?? '?'}）`
      throw new Error(`同一条件${why}：⛔ 不自动反复 apply。源码/配置/证据变化后重新 prepare。`)
    }
  }

  /** 回滚：按改前实际字节恢复配置 + 重新加载旧条目 + 旧行为探针复核。 */
  async function doRollback({ plan, agent, reason }) {
    const record = { rolledBack: false, oldBehaviorOk: false, detail: '' }
    try {
      const patch = await host.readPatch()
      const afterSha = sha256(Buffer.from(plan.afterText, 'utf8'))
      if (patch.sha256 !== afterSha) throw new Error('当前配置已不是本次写入后的字节：拒绝盲回滚（可能有人改过）。')
      const appBoot = (await host.resolveAppBoot()).module
      if (appBoot === undefined) throw new Error('app-boot 不可用：无法把旧补丁代重新加载回 Loader。')
      await host.exclusive(async () => {
        await host.commitPatch({ afterText: plan.beforeText, expectedSha256: afterSha })
        record.configRestored = true
        return host.reconcileInside({ appBoot, requiredIds: [plan.entry.id] })
      })
      const state = await host.loaderState({ entryId: plan.entry.id, adapter: adapters.get(plan.adapter) })
      record.oldEntryActive = state.fiberActive === true
      const readback = await host.probe({ spec: adapters.get(plan.adapter).probe, agent, nonce: host.randomId(), adapter: adapters.get(plan.adapter) })
      record.readback = readback
      const compare = compareProbeSignal(readback, rollbackExpectation(plan.baseline))
      record.oldBehaviorOk = compare.match === true
      record.rolledBack = record.oldEntryActive && compare.match === true
      record.detail = compare.why
      if (reason !== undefined) record.reason = reason
      return record
    } catch (error) {
      record.detail = String(error?.message ?? error)
      return record
    }
  }

  /** 计划主体校验：apply/rollback 必须由**同一个 exact agent 实例**发起（⛔ 不接受别的 scope 拿 planId 篡用）。 */
  function assertSameOwner(plan, agent) {
    if (plan.agent === undefined) return
    if (agent !== plan.agent) {
      const who = typeof agent?.id === 'string' ? agent.id : 'undefined'
      throw new Error(`计划属主不匹配：prepare 由 ${plan.ownerId ?? 'unknown'} 发起，本次是 ${who}；⛔ 不接受跨主体执行（nonce/probe 必须同 owner）。`)
    }
  }

  /** 应用计划（外层只做交易互斥：同一 planId 不许并发双过 pre-check）。 */
  async function apply(options = {}) {
    const planId = options.planId
    if (typeof planId === 'string' && inFlight.has(planId)) {
      return { ok: false, verdict: 'rejected', refusal: '同一计划正在执行：拒绝并发 apply（⛔ 不双过 pre-check）。', planId }
    }
    if (typeof planId === 'string') inFlight.add(planId)
    try {
      return await applyLocked(options)
    } finally {
      if (typeof planId === 'string') inFlight.delete(planId)
    }
  }

  /** 应用计划：加载 → 同 scope 带 nonce 探针 → 失败按改前字节回滚。 */
  async function applyLocked({ planId, nonce, agent, signal } = {}) {
    const plan = plans.get(planId)
    if (plan === undefined) {
      return { ok: false, verdict: 'rejected', refusal: '计划不存在或已过期：重新 prepare（⛔ 不接受按 planId 直接重放）。' }
    }
    try { assertSameOwner(plan, agent) } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: String(error?.message ?? error), planId }
    }
    try { await assertNotRepeated(plan) } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: String(error?.message ?? error), planId }
    }
    const trace = makeStages()
    const adapter = adapters.get(plan.adapter)
    if (signal?.aborted === true) {
      return { ok: false, verdict: 'rejected', refusal: '已取消（aborted）：未做任何写入。', planId, recovered: false }
    }
    const evidence = { planId, adapterId: plan.adapter, entryBefore: plan.entry.id, nonce: typeof nonce === 'string' && nonce !== '' ? nonce : host.randomId() }
    let wrote = false
    let rolledBack = false
    const finish = async (facts = {}) => {
      const verdict = verdictOf(trace.stages, {
        wrote,
        rolledBack,
        oldBehaviorOk: facts.oldBehaviorOk === true,
        probeStrength: plan.probeStrength,
        distinguishable: plan.distinguishable === true,
        targetKind: facts.targetKind,
      })
      const record = {
        ok: verdict.verdict === 'recovered',
        verdict: verdict.verdict,
        reason: verdict.reason,
        recovered: verdict.recovered === true,
        planId,
        targetId: plan.targetId,
        ownerId: plan.ownerId ?? null,
        stages: trace.stages,
        evidence: { ...evidence, ...facts },
        conditions: plan.conditions,
      }
      await host.journalAppend({ kind: 'applied', ...record })
      return record
    }
    // ③ CAS：配置字节必须仍是 prepare 时那一份。
    if (!trace.step('cas-ok', (await host.readPatch()).sha256 === plan.patch.sha256, '配置必须与 prepare 时逐字节一致')) {
      return finish({})
    }
    // ② 源码漂移：已加载模块、**磁盘上的候选源码与测试文件**都必须仍是冻结的那份（⛔ 只信内存 bytes）。
    const before = await host.inspectEntry({ entryId: plan.entry.id, adapter })
    trace.step('inspected', before.fiberActive === true && before.sourceSha256 === plan.entry.sourceSha256, `loaded=${before.sourceSha256 ?? '?'} expected=${plan.entry.sourceSha256 ?? '?'}`)
    let drift
    try {
      drift = await host.assertNoDrift({ adapter, candidate: { modules: plan.modules }, tests: plan.tests })
      trace.step('source-frozen', true, '磁盘候选与测试文件与冻结一致')
    } catch (error) {
      trace.fail('source-frozen', `候选/测试在 prepare 之后漂移：${String(error?.message ?? error)}`)
    }
    trace.step('classified', adapter !== undefined && adapter.exactDisposer === true, '适配器与 exact disposer')
    if (trace.stages.some(stage => stage.ok !== true)) return finish({})
    // 持久 attempt 预写：**任何 profile 变更之前**先落一条 attempt-started。写不进去就拒绝（⛔ 不靠文档宣称 durable）。
    // 崩溃留下的 attempt-started 会让同条件永久拒跑（只能诊断 / 换 conditions 重新 prepare）。
    try {
      await host.journalAppend({
        kind: 'attempt-started',
        planId,
        targetId: plan.targetId,
        ownerId: plan.ownerId ?? null,
        conditions: plan.conditions,
        candidateEntryId: plan.candidate.entryId,
        nonce: evidence.nonce,
      })
    } catch (error) {
      trace.fail('backed-up', `attempt 日志写入失败：${String(error?.message ?? error)}`)
      return { ok: false, verdict: 'rejected', refusal: `执行前持久日志写入失败（未做任何写入）：${String(error?.message ?? error)}`, planId }
    }
    // ④ 落 release（内容寻址；已存在且字节不同直接拒）＋ 冻结字节 import 预检。
    let staged
    try {
      staged = await host.stageRelease({ adapter, candidate: { ...plan.candidate, modules: plan.modules } })
      trace.step('release-staged', staged.releaseSha256 === plan.candidate.releaseSha256, staged.releaseDir)
      const preflight = await host.importPreflight({ adapter, candidate: { ...plan.candidate, modules: plan.modules } })
      evidence.candidateImport = preflight
    } catch (error) {
      trace.fail('release-staged', String(error?.message ?? error))
      return finish({})
    }
    // ⑤ 定点改写 + 无关字节零改动自检。
    let rewritten
    try {
      rewritten = rewriteEntry({ text: plan.beforeText, oldId: plan.entry.id, newId: plan.candidate.entryId, newName: plan.candidate.entryPath })
      const restored = rewriteEntry({ text: rewritten.after, oldId: plan.candidate.entryId, newId: plan.entry.id, newName: plan.entry.name })
      if (restored.after !== plan.beforeText) throw new Error('改写动了无关字节：拒绝写入。')
      plan.afterText = rewritten.after
    } catch (error) {
      trace.fail('backed-up', `定点改写失败：${String(error?.message ?? error)}`)
      return finish({})
    }
    // ⑥ 改前实际字节归档（落 profile 私有目录，⛔ 不进仓库）。
    let backup
    try {
      backup = await host.backupPatch({ targetId: plan.targetId, bytes: Buffer.from(plan.beforeText, 'utf8'), beforeSha256: plan.patch.sha256 })
      evidence.backupPath = backup.backupPath
      evidence.backupSha256 = backup.backupSha256
      evidence.backupBytes = backup.backupBytes
      trace.step('backed-up', true, backup.backupPath)
    } catch (error) {
      trace.fail('backed-up', String(error?.message ?? error))
      return finish({})
    }
    // ⑦ 维护窗口内的 CAS 写入 + 加载（HMR 事务里一次做完，避免自动重载插进来）。
    let loaded
    try {
      const appBoot = (await host.resolveAppBoot()).module
      if (appBoot === undefined) throw new Error('app-boot 不可用：没有公开加载入口。')
      loaded = await host.exclusive(async () => {
        // 适配器前置 guard：在维护窗口内、紧邻 commit 前**实时**复核（⛔ 不用旧缓存、⛔ 不停其它会话）。
        const guard = await host.assertAdapterGuard({ adapter })
        evidence.adapterGuard = guard
        if (signal?.aborted === true) throw new Error('已取消：写前中止（配置未改）。')
        const committed = await host.commitPatch({ afterText: plan.afterText, expectedSha256: plan.patch.sha256 })
        wrote = true
        evidence.afterSha256 = committed.afterSha256
        trace.step('patch-written', true)
        return host.reconcileInside({ appBoot, requiredIds: [plan.candidate.entryId] })
      })
      evidence.loadMode = loaded.mode
      if (loaded.note !== undefined) evidence.loadNote = loaded.note
      const state = await host.loaderState({ entryId: plan.candidate.entryId, adapter })
      // ⚠️ 两个 hash 不能混比：entry 模块 hash 比 entry 模块的候选 hash；整 release 指纹比 releaseSha256。
      const entryModuleHash = plan.modules.find(mod => mod.name === adapter.entryModule)?.sha256
      const entryOk = entryModuleHash !== undefined && state.sourceSha256 === entryModuleHash
      const releaseOk = state.releaseSha256 === plan.candidate.releaseSha256
      const pathOk = state.modulePath !== undefined && normPath(state.modulePath).toLowerCase() === normPath(plan.candidate.entryPath).toLowerCase()
      const stateOk = state.fiberActive === true && pathOk && entryOk && releaseOk
      evidence.loadedEntry = {
        id: plan.candidate.entryId,
        fiberActive: state.fiberActive,
        modulePath: state.modulePath,
        entryModuleSha256: state.sourceSha256,
        expectedEntryModuleSha256: entryModuleHash,
        releaseSha256: state.releaseSha256,
        expectedReleaseSha256: plan.candidate.releaseSha256,
        entryOk,
        releaseOk,
        pathOk,
      }
      trace.step('loaded', stateOk, stateOk ? `mode=${loaded.mode}` : `Loader 里没有激活的候选入口或 hash 不符（entry=${String(entryOk)} release=${String(releaseOk)} path=${String(pathOk)}）`)
    } catch (error) {
      trace.fail('loaded', String(error?.message ?? error))
    }
    // ⑨ 同 scope 行为探针（带 nonce，走 tools 全链）+ 归属核对。写后任何异常都要收敛成失败记录并安全回滚，
    //    不能因为探针抛错就直接退出；安全停机/取消优先：不为了回滚重载去挡停机，只如实记未确认。
    try {
      if (trace.stages.find(stage => stage.id === 'loaded')?.ok === true) {
        const readback = await host.probe({ spec: adapter.probe, agent, nonce: evidence.nonce, adapter })
        evidence.probe = readback
        evidence.attribution = {
          handlerMarker: readback.marker ?? null,
          expectedMarker: adapter.probe.expectedMarker ?? null,
          selfReport: readback.selfReport ?? null,
          baselineSelfReport: plan.baseline?.selfReport ?? null,
          distinguishable: plan.distinguishable === true,
          why: plan.distinguishWhy,
        }
        const expected = newBehaviorExpectation(adapter, plan.baseline)
        const compare = compareProbeSignal(readback, expected)
        trace.step('probe-ok', compare.match === true, compare.why)
      }
    } catch (error) {
      trace.fail('probe-ok', `探针抛错：${String(error?.message ?? error)}`)
      evidence.probeError = String(error?.message ?? error)
    }
    const probeOk = trace.stages.find(stage => stage.id === 'probe-ok')?.ok === true
    if (!probeOk) {
      const cancelled = signal?.aborted === true
      if (cancelled) {
        // 停机/取消优先：不为了回滚重载去挡停机，只记录残留状态（⛔ 不写已恢复）。
        evidence.rollback = { rolledBack: false, oldBehaviorOk: false, detail: '取消/停机期间不做回滚重载：残留未确认。' }
        evidence.cancelled = true
        rolledBack = false
        return finish({ oldBehaviorOk: false })
      }
      const rollback = await doRollback({ plan, agent, reason: 'probe-not-passed' })
      rolledBack = rollback.rolledBack === true
      evidence.rollback = rollback
      trace.step('rolled-back', rollback.rolledBack === true || rollback.configRestored === true, rollback.detail ?? '')
      trace.step('old-probe-ok', rollback.oldBehaviorOk === true, rollback.detail ?? '')
      return finish({ oldBehaviorOk: rollback.oldBehaviorOk === true })
    }
    // 探针通过但只有弱证据（服务面 / 与旧基线不可区分）：加载成立，但 ⛔ 不算恢复、也不回滚。
    return finish({ oldBehaviorOk: false })
  }

  /** 显式回滚（人工/工具触发）：要求 planId 对应的写入仍是当前配置，且由同一 owner 发起。 */
  async function rollback({ planId, agent } = {}) {
    const plan = plans.get(planId)
    if (plan === undefined) return { ok: false, verdict: 'rejected', refusal: '计划不存在或已过期：重新 prepare。' }
    try { assertSameOwner(plan, agent) } catch (error) {
      return { ok: false, verdict: 'rejected', refusal: String(error?.message ?? error), planId }
    }
    if (plan.afterText === undefined) return { ok: false, verdict: 'rejected', refusal: '该计划还没有执行过 apply：没有可回滚的写入。' }
    const result = await doRollback({ plan, agent, reason: 'explicit-rollback' })
    const verdict = result.rolledBack === true ? 'failed-rolled-back' : 'failed-rollback-unconfirmed'
    const record = { ok: false, verdict, recovered: false, planId, targetId: plan.targetId, ownerId: plan.ownerId ?? null, rollback: result, reason: '显式回滚：问题未修，⛔ 不写已恢复。' }
    await host.journalAppend({ kind: 'rollback', ...record, conditions: plan.conditions })
    return record
  }

  /** 续接：读持久日志，报上次到哪一步、失败原因、是否可再推进。 */
  async function status({ targetId } = {}) {
    const all = await host.journalRecent()
    const recent = all.slice(-400)
    const mine = targetId === undefined ? recent : recent.filter(record => record.targetId === targetId)
    const last = mine[mine.length - 1]
    return {
      ok: true,
      journalPath: host.journalPath,
      records: mine.length,
      last: last === undefined ? undefined : {
        kind: last.kind,
        planId: last.planId,
        verdict: last.verdict,
        reason: last.reason,
        at: last.at,
        conditions: last.conditions,
      },
      resumable: last !== undefined && (last.kind === 'prepared' || last.verdict === 'failed-rolled-back' || last.verdict === 'failed-rollback-unconfirmed' || last.verdict === 'loaded-unproven'),
      note: '续接只读日志：⛔ 不据此自动重跑；源码/配置/证据变化后重新 prepare。',
    }
  }

  /**
   * 一次调用走完整条链（S8 的组合面）：inspect → prepare（含声明测试）→ apply（含加载 + nonce 探针 + 失败回滚）。
   * ⛔ 不自动重试、⛔ 不自动生成补丁代码、⛔ 不接受任意命令；agent 先按普通 edit 改好源码再调用本函数。
   * @param {{targetId: string, adapterId?: string, entryId?: string, candidate?: object, testIds?: string[], agent?: object, nonce?: string}} options - 参数。
   * @returns {Promise<object>} 组合结果。
   */
  async function repair(options = {}) {
    const inspected = await inspect(options)
    if (inspected.refusal !== undefined || inspected.classification.editable !== true) {
      const verdict = inspected.classification.kind === 'core-package' ? 'restart-required' : inspected.classification.kind === 'unsupported' ? 'unsupported' : 'rejected'
      return { ok: false, verdict, stage: 'inspect', refusal: inspected.refusal ?? inspected.classification.reason, inspect: inspected }
    }
    const prepared = await prepare(options)
    if (prepared.ok !== true) {
      return { ok: false, verdict: prepared.verdict ?? 'rejected', stage: 'prepare', refusal: prepared.refusal, tests: prepared.tests, inspect: inspected }
    }
    const applied = await apply({ planId: prepared.plan.planId, nonce: options.nonce, agent: options.agent, signal: options.signal })
    return {
      ...applied,
      stage: 'apply',
      inspect: { entryId: inspected.entryId, entryName: inspected.inspection.entryName, sourceSha256: inspected.inspection.sourceSha256, selfReport: inspected.inspection.selfReport },
      plan: prepared.plan,
    }
  }

  return { inspect, prepare, apply, rollback, status, repair, plans }
}
