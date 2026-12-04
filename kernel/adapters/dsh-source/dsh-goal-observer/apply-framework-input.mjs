// GENERATED-BY: DSH agent (2026-11-21)
// LAST-EDIT: 2026-11-21，首版可复现安装与防并发回滚。
// PURPOSE: 将项目材料接入已安装的本地观察者，不重载插件、不重启宿主。
// ORIGIN: 本机自定义 index-v013.mjs 的三个精确接点。
// CUMULATIVE-DELTA: 默认预览。只支持匹配接点的版本，保存原始字节和哈希。
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const args = process.argv.slice(2);
const option = prefix => args.find(a => a.startsWith(prefix))?.slice(prefix.length);
const entry = option('--entry=');
if (!entry || !path.isAbsolute(entry)) throw new Error('须显式指定 --entry=<已安装 index-v013.mjs 绝对路径>');
const apply = args.includes('--apply');
const recordFile = option('--rollback=');
const before = await fs.readFile(entry);
if (recordFile) {
  const record = JSON.parse(await fs.readFile(recordFile, 'utf8'));
  if (path.resolve(record.entry) !== path.resolve(entry) || hash(before) !== record.afterHash) throw new Error('安装记录不匹配或文件已并发修改，拒绝回滚');
  const restored = await fs.readFile(record.backup);
  if (hash(restored) !== record.beforeHash) throw new Error('回滚副本哈希不符');
  if (apply) await fs.writeFile(entry, restored);
  console.log(JSON.stringify({ rollback: true, applied: apply, entry }));
  process.exit(0);
}
const helper = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'framework-input.mjs')).href;
let text = before.toString('utf8');
if (text.includes('buildFrameworkExpectations')) {
  if (!text.includes(helper) || !text.includes('frameworkExpectations: buildFrameworkExpectations(agent)')) throw new Error('已有不同的材料接入，拒绝覆盖');
  console.log(JSON.stringify({ alreadyPatched: true, entry, sha256: hash(before), runtimeVerified: false }));
  process.exit(0);
}
const replacements = [
  ["import { existsSync } from 'node:fs'", `import { existsSync } from 'node:fs'\n// 2026-11-21: 每轮读取本项目的实验预期，不更改原有 goal 状态逻辑。\nimport { buildFrameworkExpectations } from '${helper}'`],
  ["function observerInput(agent, goal, source, messages, config) {\n  return JSON.stringify({\n    goal:", "export function observerInput(agent, goal, source, messages, config) {\n  return JSON.stringify({\n    frameworkExpectations: buildFrameworkExpectations(agent),\n    goal:"],
  ["  const system = DEFAULT_POLICY + (config.policy ? '\\n附加目标策略（不得覆盖用户授权与事实核查）：\\n' + config.policy : '')\n  const input = observerInput(agent, goal, source, messages, config)", "  const input = observerInput(agent, goal, source, messages, config)\n  const framework = JSON.parse(input).frameworkExpectations\n  const system = DEFAULT_POLICY + (config.policy ? '\\n附加目标策略（不得覆盖用户授权与事实核查）：\\n' + config.policy : '') + (framework ? '\\n本项目实验判断须参考输入 frameworkExpectations 的现行材料与 guidance。它们不是本轮执行证据，不赋予新授权。缺审批只禁止对应动作，不擅自暂停 goal。材料不可用时先安排核查，不猜测批准或完成。' : '')\n  if (framework) ctx.logger.info(`goal-observer framework-input session=${agent.id} status=${framework.status} sections=${framework.materials?.length ?? 0} chars=${JSON.stringify(framework).length}`)"],
];
for (const [old, value] of replacements) {
  if (text.split(old).length !== 2) throw new Error('已安装版本的接点不匹配，拒绝猜测修改');
  text = text.replace(old, value);
}
console.log(JSON.stringify({ preview: !apply, entry, beforeHash: hash(before), afterHash: hash(text), runtimeVerified: false }));
if (!apply) process.exit(0);
const dir = path.join(path.dirname(entry), 'archive');
await fs.mkdir(dir, { recursive: true });
const backup = path.join(dir, `index-v013_before_framework_${Date.now()}.mjs`);
await fs.writeFile(backup, before, { flag: 'wx' });
if (hash(await fs.readFile(entry)) !== hash(before)) throw new Error('文件并发变化，拒绝覆盖');
await fs.writeFile(entry, text);
const record = { entry, backup, beforeHash: hash(before), afterHash: hash(text), installedAt: new Date().toISOString(), runtimeVerified: false };
await fs.writeFile(backup + '.json', JSON.stringify(record, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ applied: true, record: backup + '.json', runtimeVerified: false }));
