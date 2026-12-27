// GENERATED-BY: session-<UUID> (2026-11-20 17:16 +08:00)
// LAST-EDIT: DSH agent（2026-11-25 +08:00）。内容版本包含关注检查核心、消息适配和轮末控制器。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-22)。内容版本纳入 operation-guard 运行模块。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21)。2026-11-21：内容版本发布纳入continuable运行模块。
// PREVIOUS-LAST-EDIT: session-<redacted>（2026-11-21 11:05 +08:00）。绑定隔离与增量审阅修复。
// PURPOSE: 为当前DSH profile追加独立插件项，先保存实际字节，支持不覆盖并发配置的回滚。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-11-25：内容版本包含关注检查核心、消息适配和轮末控制器。 此前： 2026-11-22：发布纳入 operation-guard.mjs。2026-11-21：内容版本发布纳入continuable运行模块。 默认预览，归档实际配置字节后追加独立项；运行模块按内容指纹部署，显式传profileDir；探针支持独立ID、入口与完整作业书和角色夹具；安全回滚不覆盖并发配置；不重启宿主。
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'temp/status_review_verification');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const quote = s => "'" + s.replaceAll('\\', '/').replaceAll("'", "''") + "'";
const profile = process.env.DSH_PROFILE_DIR;
if (!profile || !path.isAbsolute(profile)) throw new Error('必须在目标DSH会话环境运行，DSH_PROFILE_DIR不可缺失。');
const patchPath = path.join(await fs.realpath(profile), 'cordis.patch.yml');
const args = new Set(process.argv.slice(2));
await fs.mkdir(out, { recursive: true });
if (args.has('--rollback')) {
  const recordPath = [...args].find(a => a.startsWith('--record='))?.slice('--record='.length);
  if (!recordPath) throw new Error('回滚须指定--record=<安装记录路径>。');
  const record = JSON.parse(await fs.readFile(recordPath, 'utf8'));
  if (record.patchPath !== patchPath) throw new Error('回滚记录不是当前profile。');
  const current = await fs.readFile(patchPath);
  if (digest(current) !== record.afterHash) throw new Error('配置已有其它修改。拒绝覆盖。请仅禁用本插件项。');
  const backup = (await fs.readFile(record.backupPath)).subarray(0, record.beforeBytes);
  if (digest(backup) !== record.beforeHash) throw new Error('改前字节校验失败。');
  if (!args.has('--apply')) { console.log('回滚预览通过。加--apply才恢复实际字节。'); process.exit(0); }
  await fs.writeFile(patchPath, backup);
  console.log(JSON.stringify({ restored: true, patchPath, sha256: digest(backup) })); process.exit(0);
}
const probe = args.has('--probe');
const disableProbe = args.has('--disable-probe');
const option = prefix => [...args].find(a => a.startsWith(prefix))?.slice(prefix.length);
const probeId = option('--probe-id=') ?? 'status-review-probe';
if (!/^[a-z0-9-]+$/.test(probeId)) throw new Error('探针ID必须为小写字母、数字与横线。');
const id = probe || disableProbe ? probeId : 'status-review';
const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const upgrading = args.has('--upgrade');
const moduleNames = ['core.mjs', 'host.mjs', 'stream.mjs', 'binding.mjs', 'operation-guard.mjs', 'continuable.mjs', 'focus.mjs', 'focus-events.mjs', 'focus-hook.mjs', 'index.mjs'];
const moduleBytes = await Promise.all(moduleNames.map(file => fs.readFile(path.join(sourceDir, file))));
const releaseHash = digest(Buffer.concat(moduleBytes));
const release = path.join(sourceDir, 'releases', releaseHash);
const probeEntry = option('--probe-entry=') ?? 'temp/status_review_verification/probe.mjs';
const entry = probe ? path.resolve(root, probeEntry) : path.join(release, 'index.mjs');
if (probe && !disableProbe) await fs.access(entry);
const fixture = path.join(out, probeId + '-fixture');
const resultPath = path.join(out, probeId + '-result.json');
const before = await fs.readFile(patchPath);
const text = before.toString('utf8');
if (!disableProbe && !upgrading && new RegExp(`^\\s+- id: ${id}${probe ? '' : '(?:-[a-f0-9]{12})?'}\\s*$`, 'm').test(text)) throw new Error('插件insert项已经存在。升级用--upgrade，不重复安装。');
if (upgrading && (probe || disableProbe)) throw new Error('--upgrade只用于正式插件。');
const upgradePattern = /(^[ \t]*- id: )status-review(?:-[a-f0-9]{12})?(\r?\n[ \t]*name: )'[^']+'/gm;
if (upgrading && [...text.matchAll(upgradePattern)].length !== 1) throw new Error('升级要求唯一的status-review入口。拒绝猜测或覆盖其它配置。');
let segment = `\n# GENERATED-BY: session-<UUID> (${new Date().toISOString()})\n# PURPOSE: 仅本项目的专题报告只读审阅。原有配置不变。\n`;
if (disableProbe) segment += `- id: ${probeId}\n  disabled: true\n`;
else {
  segment += `- insert:\n    - id: ${id}\n      name: ${quote(entry)}\n      config:\n`;
  segment += `        profileDir: ${quote(profile)}\n`;
  if (probe) segment += `        fixtureRoot: ${quote(fixture)}\n        outputPath: ${quote(resultPath)}\n        projectDir: ${quote(release)}\n`;
  else segment += `        enabled: true\n        projectRoot: ${quote(root)}\n        timeoutMs: 600000\n        agentOptions:\n          provider: deepseek-official\n          model: deepseek-flash\n`;
}
console.log(JSON.stringify({ preview: !args.has('--apply'), patchPath, plugin: id, beforeBytes: before.length,
  beforeHash: digest(before), entry: disableProbe ? null : entry }));
if (!args.has('--apply')) process.exit(0);
if (!disableProbe) {
  await fs.mkdir(release, { recursive: true });
  for (let i = 0; i < moduleNames.length; i++) {
    const dest = path.join(release, moduleNames[i]);
    try { await fs.writeFile(dest, moduleBytes[i], { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST' || digest(await fs.readFile(dest)) !== digest(moduleBytes[i])) throw error; }
  }
}
if (probe) {
  const files = {
    'evidence.txt': '用途：DSH插件审阅链路验收。\n研究实验：未启动。\n测量结果：没有。\n',
    'AutoDL实验/实验分析/topics/fixture/STATUS.md': '# 插件链路测试页\n\n## 1 你的要求\n验证自动只读审阅。此页不是研究报告。\n## 2 一句话现状\n只有隔离夹具，没有研究实验。\n## 3 最近实验\n暂无实验，未起跑。本页仅用于插件验收。\n## 4 已定 / 已否 / 待定\n不作科学结论。插件是否可用由工具执行结果判断。\n## 5 本轮改了什么\n准备隔离测试页面，没有修改真实研究页。\n## 6 这轮结论依赖的未验证前提\n尚未根据本页声称插件通过。\n## 7 证据在哪\n[夹具证据](<../../../../evidence.txt>)\n## 8 下一步研究（未启动）\n无研究动作。等待插件验收结果。\n',
  };
  for (const [relative, body] of Object.entries(files)) {
    const dest = path.join(fixture, relative); await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, body, { flag: 'wx' });
  }
  for (const relative of ['AutoDL实验/框架/SCRIBE_STATUS_PROMPT.md', 'AutoDL实验/框架/roles/scribe.md']) {
    await fs.mkdir(path.dirname(path.join(fixture, relative)), { recursive: true });
    await fs.copyFile(path.join(root, relative), path.join(fixture, relative), fs.constants.COPYFILE_EXCL);
  }
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDir = path.join(profile, '.plugin-manager', 'manual-backup-' + stamp + '-status-review');
await fs.mkdir(backupDir, { recursive: true });
const backupPath = path.join(backupDir, 'cordis.patch.yml');
const appended = Buffer.from(`\n# SUPERSEDED-BY: ${patchPath} (${new Date().toISOString()})\n`, 'utf8');
await fs.writeFile(backupPath, Buffer.concat([before, appended]), { flag: 'wx' });
const verified = (await fs.readFile(backupPath)).subarray(0, before.length);
if (digest(verified) !== digest(before)) throw new Error('改前归档字节不一致。拒绝改配置。');
if (digest(await fs.readFile(patchPath)) !== digest(before)) throw new Error('配置并发变化。拒绝覆盖。');
const after = upgrading ? Buffer.from(text.replace(upgradePattern, (_match, prefix, namePrefix) => prefix + 'status-review-' + releaseHash.slice(0,12) + namePrefix + quote(entry)), 'utf8') : Buffer.concat([before, Buffer.from(segment, 'utf8')]);
await fs.writeFile(patchPath, after);
const recordPath = path.join(out, `install_${stamp}_${id}.json`);
const record = { appliedAt: new Date().toISOString(), patchPath, plugin: id, backupPath,
  beforeBytes: before.length, beforeHash: digest(before), afterHash: digest(after) };
await fs.writeFile(recordPath, JSON.stringify(record, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ applied: true, recordPath, afterHash: record.afterHash,
  note: '仅更新profile配置。尚须检查宿主loaded标记和真实调用结果，不能仅据此宣称已生效。' }));
