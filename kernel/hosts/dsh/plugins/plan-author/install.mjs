// PORTING: 上游 plan-author 安装器移植件。差异：续接池固定取**同目录** continuable.mjs（上游取另一个插件目录）；
//   安装记录默认目录改成可参数化（PLAN_AUTHOR_OUT 或系统临时目录），不默认写进源码树。
// GENERATED-BY: 上游生成会话（身份已脱敏） (DSH agent, 2026-11-28)
// LAST-EDIT: 2026-12-24 author feedback modules; previously: 实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 16:20 +08:00）。
//   新增 `--upgrade`：只替换 profile 里**唯一一条** plan-author 生产项的 name 行（保留其它全部字节），
//   CAS 当前原件哈希防并发、归档改前实际字节 + 安装记录、写后回读核验「入口唯一 / 无关字节零改动 / 无 probe」；
//   并把可测逻辑导出（entryIdsOf / findEntry / planUpgrade / upgrade / inspectLoaded），主流程只在直接运行时跑。
//   原来的 `--rollback` CAS（整文件还原）**不放宽**：无关修改导致它失效是正确的防护。
// PURPOSE: 为当前 DSH profile 追加 plan-author 插件项与（可选）native 验收探针项，或安全升级已装的生产项：
//          固定 release（含**同目录** continuable.mjs 的字节）+ 改前字节归档 + 安装记录。
//          默认只预览，--apply 才写配置；不重启宿主、不改模型路由、不动其它插件项。
// ORIGIN: 上游另一插件的安装器（未随本移植携带）的 profile 修改方式（备份实际字节、拒绝覆盖并发配置、可回滚）。
// CUMULATIVE-DELTA: include feedback, ledger and topic-store. Previously: 本版加 --upgrade（定点替换 + CAS + 回读核验）与导出式可测结构；初版发布平面；上一版加 --probe。
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
/** 安装记录目录：可用 PLAN_AUTHOR_OUT 覆盖；默认落系统临时目录，⛔ 不默认往源码树里写东西。 */
const defaultOut = process.env.PLAN_AUTHOR_OUT ?? path.join(os.tmpdir(), 'plan_author_verification');
/** 续接池固定取**同目录**副本（随本插件交付），不跨插件目录取别的实现的字节。 */
const poolPath = path.join(here, 'continuable.mjs');
/** 生产入口 id 的形状：`plan-author-<release 前 12 位>`。probe 项是 `plan-author-probe`，不匹配。 */
export const ENTRY_RE = /^[ \t]+- id: (plan-author-[a-f0-9]{12})[ \t]*$/gm;
/** 本插件 release 入口的期望形状：`…/releases/<64 位哈希>/index.mjs`（不绑定目录前缀，夹具与真实部署同口径）。 */
const RELEASE_ENTRY_RE = /[\\/]releases[\\/][a-f0-9]{64}[\\/]index\.mjs$/i;
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
/** YAML 单引号字符串：反斜杠换正斜杠、单引号翻倍（与历史安装记录同一口径）。 */
export const quote = value => "'" + value.replaceAll('\\', '/').replaceAll("'", "''") + "'";

/**
 * 列出配置里所有 plan-author 生产入口 id（顺序按文件出现顺序）。
 * @param {string} text - profile patch 全文。
 * @returns {string[]} 入口 id 列表。
 */
export function entryIdsOf(text) {
  return [...text.matchAll(ENTRY_RE)].map(match => match[1]);
}

/**
 * 解析 `name:` 的单引号标量，**支持 YAML 折行**（单引号字符串跨行时，换行折成一个空格）。
 * 真实 profile 里被 profile 写入方重排过，长路径就是折行的；不认折行就会读不到入口。
 * @param {string} text - 全文。
 * @param {number} from - 块起点（id 行之后）。
 * @param {number} to - 块终点（下一条 `- id:` 行或文件尾）。
 * @returns {{value: string, start: number, end: number, raw: string, folded: boolean}} 标量与原文跨度。
 */
function parseNameScalar(text, from, to) {
  const block = text.slice(from, to);
  const key = /^[ \t]+name:[ \t]*/m.exec(block);
  if (key === null) throw new Error('该条目内没有 name: 行：拒绝猜测改写位置。');
  const keyStart = from + key.index;
  let cursor = keyStart + key[0].length;
  if (text[cursor] !== "'") throw new Error('name: 不是单引号标量：拒绝改写无法确认边界的值。');
  cursor += 1;
  const fragments = [];
  let fragmentStart = cursor;
  let folded = false;
  while (cursor <= text.length) {
    const lineEnd = text.indexOf('\n', cursor) === -1 ? text.length : text.indexOf('\n', cursor);
    const line = text.slice(cursor, lineEnd);
    const closeAt = line.indexOf("'");
    if (closeAt !== -1) {
      fragments.push(text.slice(fragmentStart, cursor + closeAt));
      const end = cursor + closeAt + 1;
      if (!/^[ \t]*$/.test(text.slice(end, lineEnd))) throw new Error('name: 闭合引号后还有内容：拒绝猜测。');
      const value = fragments.map(part => part.trim()).filter(part => part !== '').join(' ');
      const raw = text.slice(keyStart, end);
      return { value, start: keyStart, end, raw, folded, indent: /^[ \t]*/.exec(raw)[0] };
    }
    folded = true;
    fragments.push(text.slice(fragmentStart, lineEnd));
    if (lineEnd === text.length) break;
    cursor = lineEnd + 1;
    while (text[cursor] === ' ' || text[cursor] === '\t') cursor += 1;
    fragmentStart = cursor;
  }
  throw new Error('name: 单引号标量没有闭合引号：拒绝猜测。');
}

/**
 * 定位唯一一条入口的 id 行与 name 标量（只读，不做任何改写）。
 * @param {string} text - profile patch 全文。
 * @param {string} id - 入口 id。
 * @returns {{idLine: string, entry: string, nameRaw: string, nameStart: number, nameEnd: number, folded: boolean}} 定位结果。
 */
export function findEntry(text, id) {
  const idRe = new RegExp(`^[ \\t]+- id: ${id}[ \\t]*$`, 'm');
  const match = idRe.exec(text);
  if (match === null) throw new Error(`找不到入口 ${id}。`);
  // 只看这一条自己的块：到下一个 `- id:` 行为止（否则会误取别的条目的 name 行）。
  const blockStart = match.index + match[0].length;
  const next = /^[ \t]*- id: /m.exec(text.slice(blockStart));
  const blockEnd = next === null ? text.length : blockStart + next.index;
  const parsed = parseNameScalar(text, blockStart, blockEnd);
  return {
    idLine: match[0],
    entry: parsed.value,
    nameRaw: parsed.raw,
    indent: parsed.indent,
    nameStart: parsed.start,
    nameEnd: parsed.end,
    folded: parsed.folded,
  };
}

/**
 * 规划升级：**只**把唯一生产项的 id 与 name 一起换到新 release，其它字节一律不动。
 * ⚠️ id 必须一起换：生产入口 id 就是 `plan-author-<release 前 12 位>`，只换 name 会留下与 release 不符的旧 id，
 * 且写后「入口唯一且等于新 id」的核验必然失败（已在写盘之后）。
 * 两种改写模式：① 新旧入口同目录同文件名 ⇒ 只换 64 位 release 哈希（真实 profile 的折行外观因此保持不变）；
 * ② 目录不同 ⇒ 整段替换 name 标量（此时要求它没有折行，否则拒绝——不猜 YAML 折行排版）。
 * @param {{text: string, oldId: string, newId: string, oldEntry: string, newEntry: string}} spec - 全文与新老 id/入口。
 * @returns {{after: string, replaced: {id: number, entry: number}, mode: 'hash'|'span'}} 新全文与命中方式。
 */
export function planUpgrade({ text, oldId, newId, oldEntry, newEntry }) {
  if (!/^plan-author-[a-f0-9]{12}$/.test(newId)) throw new Error(`新入口 id 形状不对（${newId}）。`);
  const norm = value => String(value).replaceAll('\\', '/');
  const oldNorm = norm(oldEntry);
  const newNorm = norm(newEntry);
  if (!RELEASE_ENTRY_RE.test(oldNorm)) throw new Error(`现有入口不是本插件的 release 入口（${oldEntry}）：拒绝改写来源不明的条目。`);
  if (!RELEASE_ENTRY_RE.test(newNorm)) throw new Error(`新入口形状不对（${newEntry}）：必须是 …/releases/<hash>/index.mjs。`);
  const idRe = new RegExp(`^([ \\t]*- id: )${oldId}([ \\t]*)$`, 'm');
  const idHits = [...text.matchAll(new RegExp(`^[ \\t]*- id: ${oldId}[ \\t]*$`, 'gm'))].length;
  if (idHits !== 1) throw new Error(`旧入口 id 在配置里出现 ${idHits} 次（要求恰好 1 次）：拒绝猜测改写哪一处。`);
  const found = findEntry(text, oldId);
  if (norm(found.entry) !== oldNorm) {
    throw new Error(`配置里的入口路径（${found.entry}）与安装记录/预期（${oldEntry}）不一致：拒绝改写。`);
  }
  if (oldId === newId && oldNorm === newNorm) throw new Error('新旧入口相同：无需升级。');
  const oldHash = /releases\/([a-f0-9]{64})\/index\.mjs$/.exec(oldNorm)[1];
  const newHash = /releases\/([a-f0-9]{64})\/index\.mjs$/.exec(newNorm)[1];
  const oldDir = oldNorm.slice(0, oldNorm.lastIndexOf('/releases/'));
  const newDir = newNorm.slice(0, newNorm.lastIndexOf('/releases/'));
  const withId = text.replace(idRe, (_match, head, tail) => `${head}${newId}${tail}`);
  let after;
  let mode;
  if (oldDir === newDir) {
    // 同目录：只换哈希，字节数与折行外观不变（真实 profile 走这条）。
    const hashHits = text.split(oldHash).length - 1;
    if (hashHits !== 1) throw new Error(`旧 release 哈希在配置里出现 ${hashHits} 次（要求恰好 1 次）：拒绝改写。`);
    const hashAt = text.indexOf(oldHash);
    if (hashAt < found.nameStart || hashAt + oldHash.length > found.nameEnd) {
      throw new Error('旧 release 哈希不在该条目的 name 值内：拒绝改写。');
    }
    after = withId.replace(oldHash, newHash);
    mode = 'hash';
  } else {
    if (found.folded) throw new Error('name 值是 YAML 折行且新旧目录不同：拒绝猜排版，请用 --rollback + 普通安装。');
    // 保留原缩进（nameStart 指向缩进起点），否则会把行内键提到列 0、写坏 YAML。
    after = `${withId.slice(0, found.nameStart)}${found.indent}name: ${quote(newNorm)}${withId.slice(found.nameEnd)}`;
    mode = 'span';
  }
  if (after === text) throw new Error('规划改写没有产生变化：拒绝当作升级。');
  return { after, replaced: { id: 1, entry: 1 }, mode };
}

/**
 * 读 loaded.json 判断「运行时是否已经加载新字节」。⛔ 读不到或路径不符就如实说没更新，不冒充生效。
 * @param {{loadedPath: string, expectedEntry: string}} spec - loaded.json 路径与期望入口。
 * @returns {Promise<object>} 查验结果。
 */
export async function inspectLoaded({ loadedPath, expectedEntry }) {
  let loaded;
  try {
    loaded = JSON.parse(await fs.readFile(loadedPath, 'utf8'));
  } catch (error) {
    return { loadedJson: loadedPath, readable: false, reason: error.message, runtimeUpdated: false };
  }
  const raw = typeof loaded.runtimeEntry === 'string' ? loaded.runtimeEntry : undefined;
  const entry = raw === undefined ? undefined : (raw.startsWith('file:') ? fileURLToPath(raw) : raw);
  const runtimeUpdated = entry !== undefined && path.resolve(entry) === path.resolve(expectedEntry);
  return {
    loadedJson: loadedPath,
    readable: true,
    loadedAt: loaded.loadedAt ?? null,
    pid: loaded.pid ?? null,
    runtimeEntry: entry ?? null,
    expectedEntry,
    runtimeUpdated,
    note: runtimeUpdated
      ? '运行时已加载新 release 的入口（loaded.json 记录与期望一致）。'
      : '配置已更新但运行时仍是旧字节：需宿主重新加载该插件项（HMR 重挂或重启）后 loaded.json 才会指向新入口。',
  };
}

/**
 * 安全升级：定点替换唯一生产入口。预览不写盘；--apply 时先落 release、归档改前字节、CAS 后写入、回读核验。
 * @param {object} [options] - 选项。
 * @param {string} options.patchPath - profile 的 cordis.patch.yml 绝对路径。
 * @param {string} [options.pluginDir] - 插件目录（默认本文件所在目录）。
 * @param {string} [options.rootDir] - 仓库根（默认本文件的上两级）。
 * @param {string} [options.outDir] - 安装记录目录。
 * @param {boolean} [options.apply] - 是否真的写盘。
 * @param {() => Date} [options.now] - 时间源（测试注入）。
 * @param {() => Promise<void>} [options.onBeforeWrite] - 写前钩子（测试用来模拟并发改动）。
 * @returns {Promise<object>} 升级结果摘要。
 */
export async function upgrade({
  patchPath, pluginDir = here, rootDir = root, outDir = defaultOut, apply = false, now = () => new Date(), onBeforeWrite,
} = {}) {
  if (typeof patchPath !== 'string' || patchPath === '') throw new Error('升级需要 profile 的 cordis.patch.yml 路径。');
  const before = await fs.readFile(patchPath);
  const text = before.toString('utf8');
  const ids = entryIdsOf(text);
  if (ids.length === 0) throw new Error('profile 里没有 plan-author 生产入口：请用普通安装（不带 --upgrade）。');
  if (ids.length > 1) {
    throw new Error(`profile 里有多条 plan-author 生产入口（${ids.join('、')}）：拒绝在无法确定唯一生产项时升级。`
      + '请先人工收窄到一条（本安装器不会被要求挑一条猜）。');
  }
  const oldId = ids[0];
  const found = findEntry(text, oldId);
  // release 口径与普通安装一致：pool 字节 + 各模块字节的内容哈希（pool 取同目录固定副本）。
  const poolSource = poolPath;
  const poolBytes = await fs.readFile(poolSource);
  const modules = ['prompt.mjs', 'result.mjs', 'index.mjs', 'feedback.mjs', 'ledger.mjs', 'topic-store.mjs'];
  const moduleBytes = await Promise.all(modules.map(name => fs.readFile(path.join(pluginDir, name))));
  const releaseHash = digest(Buffer.concat([poolBytes, ...moduleBytes]));
  const newId = `plan-author-${releaseHash.slice(0, 12)}`;
  const release = path.join(pluginDir, 'releases', releaseHash);
  const newEntry = path.join(release, 'index.mjs');
  const common = {
    patchPath, plugin: newId, previousPlugin: oldId, entry: newEntry, previousEntry: found.entry,
    release, releaseHash, poolSource, poolSha256: digest(poolBytes),
    modules: Object.fromEntries([['continuable.mjs', digest(poolBytes)], ...modules.map((name, index) => [name, digest(moduleBytes[index])])]),
  };
  if (newId === oldId) return { noop: true, ...common, note: '当前源码字节与已装 release 相同：无需升级，未改任何字节。' };
  const planned = planUpgrade({ text, oldId, newId, oldEntry: found.entry, newEntry });
  const after = Buffer.from(planned.after, 'utf8');
  const beforeHash = digest(before);
  const afterHash = digest(after);
  const stamp = now().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(path.dirname(patchPath), '.plugin-manager', `manual-backup-${stamp}-upgrade-${newId}`);
  const backupPath = path.join(backupDir, 'cordis.patch.yml');
  const recordPath = path.join(outDir, `install_${stamp}_upgrade-${newId}.json`);
  const summary = {
    ...common,
    rewriteMode: planned.mode,
    beforeBytes: before.length,
    afterBytes: after.length,
    beforeHash,
    afterHash,
    backupPath,
    recordPath,
    unrelatedBytesPreserved: true,
    entryCountBefore: ids.length,
    probeEntriesBefore: (text.match(/plan-author-probe/g) ?? []).length,
  };
  if (!apply) return { preview: true, ...summary };
  if (summary.probeEntriesBefore > 0) {
    throw new Error('profile 里还有 plan-author-probe 项：先 --rollback 撤掉探针项再升级（生产只允许一个入口）。');
  }
  // ① 落 release：同名目录按内容哈希，已存在且字节不同就拒绝。
  await fs.mkdir(release, { recursive: true });
  const files = [['continuable.mjs', poolBytes], ...modules.map((name, index) => [name, moduleBytes[index]])];
  for (const [name, bytes] of files) {
    const dest = path.join(release, name);
    try {
      await fs.writeFile(dest, bytes, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST' || digest(await fs.readFile(dest)) !== digest(bytes)) throw error;
    }
  }
  // ② 归档改前实际字节（只多一行 SUPERSEDED 标记；与历史备份同一口径）。
  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(backupPath, Buffer.concat([before, Buffer.from(`\n# SUPERSEDED-BY-UPGRADE: ${patchPath} (${now().toISOString()})\n`, 'utf8')]), { flag: 'wx' });
  const archived = await fs.readFile(backupPath);
  if (digest(archived.subarray(0, before.length)) !== beforeHash) throw new Error('改前归档字节不一致。拒绝改配置。');
  // ③ 并发闸：写前重读必须仍是同一份字节（CURRENT == 读取时）。
  if (typeof onBeforeWrite === 'function') await onBeforeWrite();
  if (digest(await fs.readFile(patchPath)) !== beforeHash) throw new Error('配置在升级期间被并发修改。拒绝覆盖。');
  // ④ 写入 + 回读核验。
  await fs.writeFile(patchPath, after);
  const written = await fs.readFile(patchPath);
  if (digest(written) !== afterHash) throw new Error('写入后字节与预期不符：拒绝当作成功。');
  const writtenText = written.toString('utf8');
  const idsAfter = entryIdsOf(writtenText);
  if (idsAfter.length !== 1 || idsAfter[0] !== newId) {
    throw new Error(`升级后生产入口不唯一（${idsAfter.join('、') || '无'}）：expected 恰一条 ${newId}。`);
  }
  const writtenFound = findEntry(writtenText, newId);
  if (writtenFound.entry.replaceAll('\\', '/') !== newEntry.replaceAll('\\', '/')) throw new Error('升级后 name 指向的入口与预期不一致：拒绝当作成功。');
  // 无关字节保留：把新 id 与 name 一起换回旧值，必须逐字节还原成改前件。
  const restored = Buffer.from(planUpgrade({
    text: writtenText, oldId: newId, newId: oldId, oldEntry: newEntry, newEntry: found.entry,
  }).after, 'utf8');
  if (digest(restored) !== beforeHash) throw new Error('升级改动了无关字节：拒绝当作成功。');
  if ((writtenText.match(/plan-author-probe/g) ?? []).length !== 0) throw new Error('升级后出现 plan-author-probe 项：拒绝。');
  await fs.writeFile(recordPath, JSON.stringify({
    appliedAt: now().toISOString(), kind: 'upgrade', ...summary,
    probes: 0,
    note: '只替换唯一生产项的 name 行；profile 其它字节逐字节保留；改前实际字节在 backupPath。',
  }, null, 2), { flag: 'wx' });
  return {
    applied: true, ...summary,
    probes: 0,
    loaded: await inspectLoaded({ loadedPath: path.join(rootDir, 'temp/plan_author/loaded.json'), expectedEntry: newEntry }),
  };
}

/**
 * 向 profile 追加一个独立插件项（原有行为不变）。
 * @param {{patchPath: string, outDir: string, id: string, entry: string, configLines: string[], note: string, profile: string, apply: boolean, now: () => Date}} spec - 插件项规格。
 * @returns {Promise<object>} 结果。
 */
export async function appendEntry(spec) {
  const before = await fs.readFile(spec.patchPath);
  const text = before.toString('utf8');
  if (new RegExp(`^\\s+- id: ${spec.id}\\s*$`, 'm').test(text)) throw new Error(`入口 ${spec.id} 已存在。拒绝重复安装。`);
  const segment = `\n# GENERATED-BY: plan-author install.mjs (${spec.now().toISOString()})\n# PURPOSE: ${spec.note}。原有配置不变。\n`
    // 出厂关闭：本插件在未经验证的宿主接口上不乐观启用，装载后由人复核再显式改成 enabled: true。
    + `- insert:\n    - id: ${spec.id}\n      name: ${quote(spec.entry)}\n      config:\n        profileDir: ${quote(spec.profile)}\n        enabled: false\n`
    + spec.configLines.map(line => `        ${line}\n`).join('');
  if (!spec.apply) return { preview: true, patchPath: spec.patchPath, plugin: spec.id, entry: spec.entry, beforeBytes: before.length, beforeHash: digest(before) };
  const stamp = spec.now().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(spec.profile, '.plugin-manager', `manual-backup-${stamp}-${spec.id}`);
  await fs.mkdir(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, 'cordis.patch.yml');
  await fs.writeFile(backupPath, Buffer.concat([before, Buffer.from(`\n# SUPERSEDED-BY: ${spec.patchPath} (${spec.now().toISOString()})\n`, 'utf8')]), { flag: 'wx' });
  const verified = (await fs.readFile(backupPath)).subarray(0, before.length);
  if (digest(verified) !== digest(before)) throw new Error('改前归档字节不一致。拒绝改配置。');
  if (digest(await fs.readFile(spec.patchPath)) !== digest(before)) throw new Error('配置并发变化。拒绝覆盖。');
  const after = Buffer.concat([before, Buffer.from(segment, 'utf8')]);
  await fs.writeFile(spec.patchPath, after);
  const recordPath = path.join(spec.outDir, `install_${stamp}_${spec.id}.json`);
  await fs.writeFile(recordPath, JSON.stringify({
    appliedAt: spec.now().toISOString(), patchPath: spec.patchPath, plugin: spec.id, entry: spec.entry, backupPath,
    beforeBytes: before.length, beforeHash: digest(before), afterHash: digest(after),
  }, null, 2), { flag: 'wx' });
  return { applied: true, recordPath, afterHash: digest(after), plugin: spec.id, entry: spec.entry };
}

/**
 * 命令行主流程：仅在直接运行本文件时执行（被测试 import 时不跑）。
 * @returns {Promise<void>}
 */
async function main() {
  const profile = process.env.DSH_PROFILE_DIR;
  if (!profile || !path.isAbsolute(profile)) throw new Error('必须在目标 DSH 会话环境运行，DSH_PROFILE_DIR 不可缺失。');
  const patchPath = path.join(await fs.realpath(profile), 'cordis.patch.yml');
  const out = defaultOut;
  const args = new Set(process.argv.slice(2));
  const apply = args.has('--apply');
  const now = () => new Date();
  await fs.mkdir(out, { recursive: true });

  if (args.has('--rollback')) {
    const recordPath = [...args].find(arg => arg.startsWith('--record='))?.slice('--record='.length);
    if (!recordPath) throw new Error('回滚须指定 --record=<安装记录路径>。');
    const record = JSON.parse(await fs.readFile(recordPath, 'utf8'));
    if (record.patchPath !== patchPath) throw new Error('回滚记录不是当前 profile。');
    const current = await fs.readFile(patchPath);
    if (digest(current) !== record.afterHash) throw new Error('配置已有其它修改。拒绝覆盖。请仅禁用本插件项。');
    const backup = (await fs.readFile(record.backupPath)).subarray(0, record.beforeBytes);
    if (digest(backup) !== record.beforeHash) throw new Error('改前字节校验失败。');
    if (!apply) { console.log('回滚预览通过。加 --apply 才恢复实际字节。'); process.exit(0); }
    await fs.writeFile(patchPath, backup);
    console.log(JSON.stringify({ restored: true, patchPath, plugin: record.plugin, sha256: digest(backup) }));
    process.exit(0);
  }

  if (args.has('--upgrade')) {
    const result = await upgrade({ patchPath, apply, now });
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  if (args.has('--probe')) {
    // ⚠️ 真实 native 探针**没有随本次移植携带**（它跑真实模型两轮）。这里只留结构：
    // 找不到 native-probe.mjs 就直接失败，⛔ 不导出「看起来能用」的探针入口。
    const probeEntry = path.join(here, 'native-probe.mjs');
    await fs.access(probeEntry);
    const probeStamp = now().toISOString().replace(/[:.]/g, '-');
    const probeOut = path.join(out, `probe-result-${probeStamp}.json`);
    const probeResult = await appendEntry({
      patchPath, outDir: out, apply, now, profile: await fs.realpath(profile),
      id: 'plan-author-probe',
      entry: probeEntry,
      note: 'plan-author 的真实 native 验收探针（只碰夹具目录，不碰专题）',
      configLines: [
        `projectRoot: ${quote(root)}`,
        `fixtureRoot: ${quote(path.join(out, 'fixture'))}`,
        `stateDir: ${quote(path.join(profile, '.plugin-manager', 'state', 'plan-author'))}`,
        `outputPath: ${quote(probeOut)}`,
        'maxTokens: 8192',
      ],
    });
    console.log(JSON.stringify({ ...probeResult, probeOutput: probeOut }));
    process.exit(0);
  }

  // 固定续接池字节：取**同目录** continuable.mjs（随本插件交付的副本），部署后不依赖别的插件目录。
  const poolSource = poolPath;
  const poolBytes = await fs.readFile(poolSource);
  const modules = ['prompt.mjs', 'result.mjs', 'index.mjs', 'feedback.mjs', 'ledger.mjs', 'topic-store.mjs'];
  const moduleBytes = await Promise.all(modules.map(name => fs.readFile(path.join(here, name))));
  const releaseHash = digest(Buffer.concat([poolBytes, ...moduleBytes]));
  const release = path.join(here, 'releases', releaseHash);
  const entryPath = path.join(release, 'index.mjs');
  const id = 'plan-author-' + releaseHash.slice(0, 12);
  // 生产入口只允许一个：多版本并存会让同一个工具被注册两次。
  // 已有其它生产入口时**不静默挑一条替换**：要么 --upgrade（唯一一条时），要么 --rollback 旧记录后再装。
  {
    const current = (await fs.readFile(patchPath, 'utf8'));
    const existing = entryIdsOf(current);
    const others = existing.filter(item => item !== id);
    if (others.length > 0) {
      throw new Error(`profile 里已有生产 plan-author 入口（${others.join('、')}）：拒绝同时挂第二份（同一工具会被注册两次）。`
        + '唯一一条且只是版本落后时用 install.mjs --upgrade（定点替换 + CAS）；需要整文件还原时才用 --rollback --record=<旧安装记录>。');
    }
  }
  if (apply) {
    await fs.mkdir(release, { recursive: true });
    const files = [['continuable.mjs', poolBytes], ...modules.map((name, index) => [name, moduleBytes[index]])];
    for (const [name, bytes] of files) {
      const dest = path.join(release, name);
      try { await fs.writeFile(dest, bytes, { flag: 'wx' }); } catch (error) {
        if (error.code !== 'EEXIST' || digest(await fs.readFile(dest)) !== digest(bytes)) throw error;
      }
    }
  }
  const result = await appendEntry({
    patchPath, outDir: out, apply, now, profile: await fs.realpath(profile),
    id,
    entry: entryPath,
    note: '独立只读方案作者会话（propose_experiment_plan）',
    configLines: [`projectRoot: ${quote(root)}`, 'timeoutMs: 900000'],
  });
  console.log(JSON.stringify({
    ...result,
    releaseHash,
    release,
    poolSource,
    poolSha256: digest(poolBytes),
    modules: Object.fromEntries([['continuable.mjs', digest(poolBytes)], ...modules.map((name, index) => [name, digest(moduleBytes[index])])]),
    note: '只更新 profile 配置；不重启宿主、不改模型路由、不动其它插件项。部署后须核对 loaded.json 与实际调用结果。',
  }));
}

const invokedDirectly = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) await main();
