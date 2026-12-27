// GENERATED-BY: 实现子会话（父 上游维护会话（身份已脱敏），2026-11-28 16:20 +08:00）
// LAST-EDIT: 2026-12-24 author feedback modules; previously: 首版。只测 `--upgrade` 的导出逻辑（定点替换 / CAS / 归档 / 回读核验），用**临时 profile 夹具**，
//   ⛔ 不碰真实 profile、不写真实 releases、不重启宿主。
// PURPOSE: 离线验证安装器升级路线：唯一入口才升级、多入口/无入口拒绝、无关配置逐字节保留、
//          并发修改拒绝、改前字节归档、记录与 loaded 查验（未更新不冒充生效）。
// ORIGIN: install/dsh-plan-author/install.mjs 的 `upgrade` / `planUpgrade` / `entryIdsOf` / `findEntry` / `inspectLoaded`。
// CUMULATIVE-DELTA: include feedback, ledger and topic-store. Previously: 首版 8 例。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { upgrade, planUpgrade, entryIdsOf, findEntry, inspectLoaded, digest } from './install.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '../..');
// 测试根：默认落系统临时目录（可用 PLAN_AUTHOR_TEST_ROOT 覆盖），⛔ 不往源码树里写夹具。
const testRoot = process.env.PLAN_AUTHOR_TEST_ROOT ?? path.join(os.tmpdir(), 'dsh-plan-author-installer-tests');
const sha = value => createHash('sha256').update(value).digest('hex');
const OLD_ID = 'plan-author-aaaaaaaaaaaa';

/** 造一个临时 profile + 临时插件目录（模块字节随机，使 release 哈希与真实部署无关）。 */
async function fixture({ entries = 1, unrelated = true, entryPath = 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'a'.repeat(64) + '/index.mjs', withName = true } = {}) {
  await fs.mkdir(testRoot, { recursive: true });
  const root = await fs.mkdtemp(path.join(testRoot, 'case-'));
  const profileDir = path.join(root, 'profile');
  const pluginDir = path.join(root, 'plugin');
  const outDir = path.join(root, 'out');
  const loadedPath = path.join(root, 'loaded.json');
  await fs.mkdir(profileDir, { recursive: true });
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(outDir, { recursive: true });
  // 续接池现在取**同目录** continuable.mjs，所以夹具目录里也必须有它（否则 release 哈希口径不成立）。
  for (const [name, text] of [['ledger.mjs',''],['feedback.mjs',''],['topic-store.mjs',''],['continuable.mjs', 'export const pool = 1;\n'], ['prompt.mjs', 'export const prompt = 1;\n'], ['result.mjs', 'export const result = 1;\n'], ['index.mjs', 'export default 1;\n']]) {
    await fs.writeFile(path.join(pluginDir, name), `${text}// ${Math.random()}\n`);
  }
  const parts = ['# 用户自己的配置（不得被改动）\n- id: some-stable-plugin\n  name: \'C:/x/stable.mjs\'\n  config:\n    enabled: true\n'];
  if (entries >= 1) {
    parts.push(`- insert:\n    - id: ${OLD_ID}\n${withName ? `      name: '${entryPath}'\n` : ''}      config:\n        profileDir: 'C:/p'\n        enabled: true\n        timeoutMs: 900000\n`);
  }
  if (entries >= 2) {
    parts.push(`- insert:\n    - id: plan-author-bbbbbbbbbbbb\n      name: 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/${'b'.repeat(64)}/index.mjs'\n      config:\n        enabled: true\n`);
  }
  if (unrelated) parts.push('- id: trailing-plugin\n  name: \'C:/x/trailing.mjs\'\n  disabled: true\n');
  const patchPath = path.join(profileDir, 'cordis.patch.yml');
  await fs.writeFile(patchPath, parts.join(''));
  return { root, profileDir, pluginDir, outDir, loadedPath, patchPath };
}

test('预览不写盘：报出新旧入口与哈希，profile 字节不变', async () => {
  const f = await fixture();
  const before = await fs.readFile(f.patchPath);
  const result = await upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir });
  assert.equal(result.preview, true);
  assert.equal(result.previousPlugin, OLD_ID);
  assert.match(result.plugin, /^plan-author-[a-f0-9]{12}$/);
  assert.notEqual(result.plugin, OLD_ID);
  assert.ok(result.afterHash !== result.beforeHash);
  assert.deepEqual(await fs.readFile(f.patchPath), before, '预览不得改 profile');
  assert.equal(await fs.stat(f.outDir).then(() => true), true);
  const files = await fs.readdir(f.outDir);
  assert.deepEqual(files, [], '预览不得写安装记录');
});

test('没有生产入口就拒绝，并指向普通安装（不猜着新装）', async () => {
  const f = await fixture({ entries: 0 });
  await assert.rejects(
    upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir }),
    /没有 plan-author 生产入口/,
  );
});

test('多条生产入口就拒绝：不在无法确定唯一生产项时升级', async () => {
  const f = await fixture({ entries: 2 });
  await assert.rejects(
    upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir }),
    /多条 plan-author 生产入口/,
  );
});

test('name 行无法识别就拒绝：不猜改写位置', async () => {
  const f = await fixture({ withName: false });
  await assert.rejects(
    upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir }),
    /name 行无法识别|找不到入口|没有可识别|没有 name: 行/,
  );
});

test('入口不是本插件 release 形状时拒绝改写', async () => {
  const f = await fixture({ entryPath: 'C:/somewhere/else/index.mjs' });
  await assert.rejects(
    upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir }),
    /不是本插件的 release 入口/,
  );
});

test('apply：id 与 name 同时换到新 release，无关配置逐字节保留，写记录与改前归档', async () => {
  const f = await fixture();
  const before = await fs.readFile(f.patchPath);
  const result = await upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir, apply: true });
  assert.equal(result.applied, true);
  assert.equal(result.failedAfterWrite, undefined, '不得出现「已写盘但核验失败」');
  const after = await fs.readFile(f.patchPath);
  const afterText = after.toString('utf8');
  // ① 唯一入口 = 新 id，旧 id 消失；name 指向新 release（两处都换）。
  const ids = entryIdsOf(afterText);
  assert.deepEqual(ids, [result.plugin]);
  assert.ok(afterText.includes(`- id: ${result.plugin}`), 'id 行必须换成新 id');
  // name 行按 YAML 单引号口径写正斜杠（与既有 profile 一致），故按归一后的路径比对。
  assert.ok(afterText.includes(`name: '${result.entry.replaceAll('\\', '/')}'`), 'name 行必须指向新 release');
  assert.equal(afterText.includes(OLD_ID), false, '旧 id 不得残留');
  // ② 无关字节保留：把新 id 与 name 一起换回旧值后与改前件逐字节一致。
  const restored = planUpgrade({
    text: afterText,
    oldId: result.plugin,
    newId: result.previousPlugin,
    oldEntry: result.entry,
    newEntry: result.previousEntry,
  }).after;
  assert.equal(sha(Buffer.from(restored, 'utf8')), sha(before));
  // ③ 改前归档：去尾部 SUPERSEDED 行后与改前件一致。
  const archived = await fs.readFile(result.backupPath);
  assert.equal(sha(archived.subarray(0, before.length)), sha(before));
  // ④ 安装记录。
  const record = JSON.parse(await fs.readFile(result.recordPath, 'utf8'));
  assert.equal(record.kind, 'upgrade');
  assert.equal(record.plugin, result.plugin);
  assert.equal(record.previousPlugin, OLD_ID);
  assert.equal(record.afterHash, digest(after));
  assert.equal(record.probes, 0);
  assert.equal(record.unrelatedBytesPreserved, true);
  // ⑤ release 目录写入且哈希与 id 前缀一致。
  assert.equal(path.basename(result.release), result.releaseHash);
  assert.equal(sha(await fs.readFile(path.join(result.release, 'continuable.mjs'))), result.modules['continuable.mjs']);
});

test('回归：只换 name 不换 id 的写法会在写盘后失败——现在两处一起换，一次成功', async () => {
  const f = await fixture();
  const result = await upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir, apply: true });
  // 这就是 P1 的现场：若只换 name，写后 `idsAfter[0] === newId` 必失败、且没有安装记录。
  assert.equal(result.applied, true);
  const recordExists = await fs.access(result.recordPath).then(() => true);
  assert.equal(recordExists, true, '成功路径必须留下安装记录');
  const text = await fs.readFile(f.patchPath, 'utf8');
  assert.equal(entryIdsOf(text)[0], result.plugin);
  assert.equal(entryIdsOf(text)[0] === OLD_ID, false);
});

test('并发修改拒绝覆盖：写前重读不一致就停，且不覆盖别人的改动', async () => {
  const f = await fixture();
  const original = await fs.readFile(f.patchPath, 'utf8');
  const raced = '\n# 另一个会话刚加的配置\n- id: someone-else\n  name: \'C:/x/race.mjs\'\n';
  await assert.rejects(
    upgrade({
      patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir, apply: true,
      onBeforeWrite: async () => { await fs.appendFile(f.patchPath, raced); },
    }),
    /并发修改。拒绝覆盖/,
  );
  const now = await fs.readFile(f.patchPath, 'utf8');
  assert.equal(now, original + raced, '并发的改动必须完整保留，升级整体未生效');
  assert.equal(entryIdsOf(now).includes(OLD_ID), true, '旧入口仍在');
  assert.equal((await fs.readdir(f.outDir)).length, 0, '被拒时不得留下安装记录');
});

test('planUpgrade 同时换 id 与 name；同一 id 出现两次就拒（不猜改哪一处）', async () => {
  const f = await fixture();
  const text = await fs.readFile(f.patchPath, 'utf8');
  const result = planUpgrade({
    text, oldId: OLD_ID, newId: 'plan-author-cccccccccccc',
    oldEntry: 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'a'.repeat(64) + '/index.mjs',
    newEntry: 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'c'.repeat(64) + '/index.mjs',
  });
  assert.deepEqual(result.replaced, { id: 1, entry: 1 });
  assert.ok(result.after.includes('- id: plan-author-cccccccccccc'));
  assert.ok(result.after.includes('c'.repeat(64)));
  assert.throws(
    () => planUpgrade({
      text: `${text}- id: ${OLD_ID}\n`, oldId: OLD_ID, newId: 'plan-author-cccccccccccc',
      oldEntry: 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'a'.repeat(64) + '/index.mjs',
      newEntry: 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'c'.repeat(64) + '/index.mjs',
    }),
    /出现 2 次/,
  );
});

test('同一源码重复升级是 noop：不重复写盘、不改字节', async () => {
  const f = await fixture();
  const first = await upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir, apply: true });
  const afterFirst = await fs.readFile(f.patchPath);
  const second = await upgrade({ patchPath: f.patchPath, pluginDir: f.pluginDir, rootDir: project, outDir: f.outDir, apply: true });
  assert.equal(second.noop, true);
  assert.deepEqual(await fs.readFile(f.patchPath), afterFirst);
  assert.equal(first.plugin, second.plugin);
});

test('loaded 查验：路径不符就说运行时未更新，读不到也不冒充生效', async () => {
  const f = await fixture();
  const expected = 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'c'.repeat(64) + '/index.mjs';
  await fs.writeFile(f.loadedPath, JSON.stringify({ loadedAt: '2026-11-28T04:09:26Z', pid: 1, runtimeEntry: 'C:/old/releases/aaaa/index.mjs' }));
  const stale = await inspectLoaded({ loadedPath: f.loadedPath, expectedEntry: expected });
  assert.equal(stale.readable, true);
  assert.equal(stale.runtimeUpdated, false);
  assert.match(stale.note, /运行时仍是旧字节/);
  await fs.writeFile(f.loadedPath, JSON.stringify({ loadedAt: '2026-11-28T08:30:00Z', pid: 1, runtimeEntry: `file:///${expected.replaceAll('\\', '/')}` }));
  const fresh = await inspectLoaded({ loadedPath: f.loadedPath, expectedEntry: expected });
  assert.equal(fresh.runtimeUpdated, true);
  const missing = await inspectLoaded({ loadedPath: path.join(f.root, 'nope.json'), expectedEntry: expected });
  assert.equal(missing.readable, false);
  assert.equal(missing.runtimeUpdated, false);
});

test('findEntry 只读定位：拿到 id 行与 name 标量，缩进原样保留', async () => {
  const f = await fixture();
  const text = await fs.readFile(f.patchPath, 'utf8');
  const found = findEntry(text, OLD_ID);
  assert.match(found.idLine, /plan-author-aaaaaaaaaaaa/);
  assert.match(found.nameRaw, /releases\/a{64}\/index\.mjs/);
  assert.equal(found.indent, '      ');
  assert.equal(found.entry, 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/' + 'a'.repeat(64) + '/index.mjs');
  assert.deepEqual(entryIdsOf(text), [OLD_ID]);
});

test('真实 profile 的折行 name（YAML 折行）也能读：只换 64 位哈希，行数与排版不变', async () => {
  // 复刻真实 profile 里被重排后的外观：长路径折成两行。
  const hash = 'a'.repeat(64);
  const nextHash = 'b'.repeat(64);
  const dir = 'C:/Program Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases';
  const text = '# 用户配置\n- insert:\n    - id: plan-author-aaaaaaaaaaaa\n'
    + `      name: 'C:/Program\n        Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/${hash}/index.mjs'\n`
    + "      config:\n        profileDir: 'C:/p'\n        enabled: true\n- id: tail\n  name: 'C:/x/tail.mjs'\n";
  const found = findEntry(text, OLD_ID);
  assert.equal(found.folded, true);
  assert.equal(found.entry, `${dir}/${hash}/index.mjs`, '折行必须按 YAML 规则折成空格后读成一个路径');
  const planned = planUpgrade({ text, oldId: OLD_ID, newId: 'plan-author-bbbbbbbbbbbb', oldEntry: found.entry, newEntry: `${dir}/${nextHash}/index.mjs` });
  assert.equal(planned.mode, 'hash');
  assert.equal(planned.after.split('\n').length, text.split('\n').length, '折行外观不得被重排');
  assert.ok(planned.after.includes(`name: 'C:/Program\n        Files/autoresearch/kernel/hosts/dsh/plugins/plan-author/releases/${nextHash}/index.mjs'`));
  assert.ok(planned.after.includes('- id: plan-author-bbbbbbbbbbbb'));
  // 逆向换回必须逐字节还原。
  const back = planUpgrade({
    text: planned.after, oldId: 'plan-author-bbbbbbbbbbbb', newId: OLD_ID,
    oldEntry: `${dir}/${nextHash}/index.mjs`, newEntry: found.entry,
  }).after;
  assert.equal(sha(Buffer.from(back, 'utf8')), sha(Buffer.from(text, 'utf8')));
});
