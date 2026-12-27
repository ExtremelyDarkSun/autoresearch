// GENERATED-BY: session-<UUID> (2026-11-20 17:03 +08:00)
// LAST-EDIT: DSH agent（2026-11-29 14:30 +08:00）。新增事件式去重的五条回归：已通过请求指纹（含专题/负责人/任期，force_full 不是失效开关）、失败输入指纹（不认摘要措辞与 force_full，只加空行不解锁、真实正文/作业书措辞变化才解锁）、证据只减算同一失败而新增才解锁、持久回执匹配（只认已通过/UUID/可解析时间/同归属）、未读完证据跨轮重列。既有断言未放宽。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。新增「旧页没手改、只交本轮增量」的增量提示回归，并锁住增量并入、无损减字、§1.1 表格与缺料报缺的固定规则；未放宽既有断言。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent, 2026-11-27 15:5x +08:00）。新增「同一页面同一安全读取上限」三条回归：300 KB 级页面提交/复核/发布全程成功且改 1 字节仍拒；复核读到超记录上限判为变化。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-24 18:36 +08:00）。短返回契约、无新增读取、来源缺失/错类型与真实读取反例。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-24 15:5x +08:00）。页长用例改为「不设行数/字节上限」：24,577 B、60 KiB、201 行、1200 行照收；只剩 2 MiB 读取安全上限。
// PREVIOUS-LAST-EDIT: session-<redacted>（2026-11-22 17:40 +08:00）。增加首轮和增量关注检查、意见回传和历史格式兼容回归。
// PREVIOUS-LAST-EDIT: session-<redacted> 主会话（2026-11-22 00:19 +08:00）。24KiB边界回归：锁定常量、UTF8字节计数、超1字节拒绝、200行不变、scanStatus超限记unreadable。
// PURPOSE: 使用独立临时项目验证报告快照与审阅失败边界，不修改研究页面。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-11-29（事件式去重）：新增五条纯函数回归（approvedRequestKey / failureInputKey / sameFailureInputs / matchPublishedReceipt / planReview forcedEvidence），并把「只改 force_full 仍复用」写进既有复用用例。此前：2026-11-29（增量并入整页）：新增一条增量提示回归 —— 页面与基准相同但 summary 有新增判断时，提示仍要求并入对应节、报缺不编造，且不重发全文规则；首轮固定规则另锁增量并入 / 无损减字 / §1.1 表格 / 缺料报缺。 此前：2026-11-27：补「同一页面同一安全读取上限」三条回归 —— 300,0xx B 页面一次提交、复核、发布全部成功（旧实现复核按 256 KiB 重读同一页 ⇒ 发布失败）；改 1 字节仍拒发布；复核读到长过提交上限也算「变化」，证据仍守 64 KiB、作业书仍守默认 256 KiB。 此前：2026-11-24 sources_read修复：短返回契约、无新增读取、来源缺失/错类型与真实读取反例。 此前：2026-11-24：现状页不设页长上限（用户裁定），替换 24KiB / 200 行边界用例为「长页照收 + 只剩 2 MiB 读取安全上限」。此前：2026-11-22：新增首轮和增量关注检查、建议回传保留与历史解析兼容回归。更早：五版；替换旧 12KB 上限测试为 24KiB 边界。
// CUMULATIVE-DELTA-PREV: 四版。补 parseReview 的 sources_read 两条：①同一文件的等价绝对路径（原样/正斜杠/
//   反斜杠/大写/带 ./ 前缀）都接受，显式 root 与反切 root 两条路径都验，且不放宽 requireEvidenceReads；
//   ②同名不同目录、项目外路径、只写 basename 一律拒。
// CUMULATIVE-DELTA-PREV: 三版。审阅输入契约测试改为：首轮 full 给固定规则与全文；后续（含上次 changes_requested、
//   force_full、guide/role 换版、正文大改）一律 delta；reuse 只认上次通过且全部未变。新增行级 patch
//   按 -/+ 可逐行重建当前页面、变更证据/未变证据计数、摘要只在变化时发的断言；结构化
//   parseReview（类别/字段/pass 无 issues/未通过必有 issues/建议不阻断/字符串旧格式拒收）。
//   删除「改动超过 50% 回 full」「force_full 回 full」两条过时前提。
// CUMULATIVE-DELTA-PREV: 二版。夹具增加 roles/scribe.md（ROLE）；补角色全文进 prompt、角色变化让审阅失效、
//   现状页 12KB 上限、reference/HTML 链接重定位且 source.md 保留原字节四条断言。其余失败边界不变。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSubmission, topicPath, GUIDE, ROLE, STATUS_READ_SAFETY_BYTES, parseReview, publishSnapshot, unchanged, projectMatch, inside, scanStatus, reviewPrompt, sha256, requireEvidenceReads, planReview, diffLines, REVIEW_TOOL_REVISION, approvedRequestKey, failureInputKey, sameFailureInputs, matchPublishedReceipt } from './core.mjs';
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROLE_TEXT = '# 只读角色\n只做审阅，不改结论。\n';
/** 一条合法的结构化阻断项：四类之一 + 六字段齐全。 */
const issue = (over = {}) => ({ id: 'I1', category: 'research', location: '第3节 最近实验', problem: '把阶段结果写成整轮完成。', evidence: 'evidence.txt 第1行 result=1 与页面“整轮完成”不符。', change: '改成阶段结果并标次数。', ...over });
/**
 * 按统一差异格式重建当前页面：按 hunk 头的基准行号定位，空格为上下文、`-` 丢弃、`+` 追加。
 * 只用于测试，不导出到 core；重建结果必须逐字节等于当前页面正文。
 * @param {string} before - 基准页面正文。
 * @param {string} patch - diffLines 生成的差异文本。
 * @returns {string} 重建出的页面正文。
 */
function applyPatch(before, patch) {
  const old = before.replace(/\r\n/g, '\n').split('\n'), out = [];
  let cursor = 0;
  for (const line of patch.split('\n')) {
    if (line === '⋯') continue;
    const header = /^@@ -(\d+),(\d+) \+(\d+),(\d+) @@$/.exec(line);
    if (header) {
      const startOld = Number(header[1]) - 1;
      assert.equal(startOld >= cursor, true, 'hunk 基准行号不得回退');
      out.push(...old.slice(cursor, startOld));
      cursor = startOld;
      continue;
    }
    const kind = line[0], text = line.slice(1);
    if (kind === ' ') { assert.equal(old[cursor], text, `上下文行必须与基准第${cursor + 1}行一致`); out.push(old[cursor++]); }
    else if (kind === '-') { assert.equal(old[cursor], text, `删除行必须与基准第${cursor + 1}行一致`); cursor++; }
    else if (kind === '+') out.push(text);
    else throw new Error(`差异行前缀无效：${JSON.stringify(line)}`);
  }
  out.push(...old.slice(cursor));
  return out.join('\n');
}
async function fixture() {
  await fs.mkdir(path.join(project, 'temp/status-review-tests'), { recursive: true });
  const root = await fs.mkdtemp(path.join(project, 'temp/status-review-tests/core-'));
  for (const [p, value] of [[topicPath('fixture'), '# 测试现状\n[证据](<EVIDENCE.md>)\n'], [GUIDE, '# 只读审阅\n'], [ROLE, ROLE_TEXT], ['evidence.txt', 'result=1\n']]) {
    await fs.mkdir(path.dirname(path.join(root, p)), { recursive: true }); await fs.writeFile(path.join(root, p), value);
  }
  const args = { topic: 'fixture', evidence_paths: ['evidence.txt'], summary: '仅测试，不是研究结论。' };
  return { root, args, submission: await buildSubmission(root, args) };
}
const pass = s => ({ verdict: 'pass', status_sha256: s.status.sha256, sources_read: ['evidence.txt'], issues: [] });
test('合法提交生成不同ID，内容指纹稳定，精简prompt不含旧角色全文', async () => {
  const { root, args, submission: s } = await fixture(); const s2 = await buildSubmission(root, args);
  assert.equal(s.status.sha256, s2.status.sha256); assert.notEqual(s.submissionId, s2.submissionId);
  assert.equal(s.role.path, ROLE); assert.equal(s.role.text, ROLE_TEXT);
  assert.equal(reviewPrompt(s).includes(s.role.text), false);
  assert.equal(reviewPrompt(s).includes(s.guide.text), false); assert.equal(reviewPrompt(s).includes(s.status.text), true);
});
test('审阅任务直接给出绑定页面的真实绝对路径并禁止改写目录名（scribe 写面路径）', async () => {
  const { submission: s } = await fixture();
  const prompt = reviewPrompt(s);
  assert.equal(s.status.absolute, await fs.realpath(path.join(s.status.absolute)));
  assert.ok(prompt.includes(`file_path 必须逐字原样使用此真实绝对路径：${s.status.absolute}`), 'scribe 必须拿到可原样复制的真实绝对路径');
  assert.match(prompt, /不要自己拼写、翻译或改写路径中的任何目录名/);
  assert.match(prompt, /其它路径会被执行前拦截，且本轮不发布/);
});
test('专题路径不接受目录穿越或绝对路径', () => {
  for (const name of ['../x', '', 'x/y', 'x\\y', 'C:\\x', '.']) assert.throws(() => topicPath(name));
  assert.equal(inside('C:\\repo', 'C:\\repo2'), false);
});
test('项目目录精确边界，子目录允许，相似兄弟不允许', async () => {
  const { root } = await fixture(); const sibling = root + '-clone'; await fs.mkdir(sibling);
  assert.equal(await projectMatch(root, path.dirname(path.join(root, topicPath('fixture')))), true);
  assert.equal(await projectMatch(root, sibling), false); assert.equal(await projectMatch(root, undefined), false);
});
test('来源缺失、无证据、目录穿越失败', async () => {
  const { root, args } = await fixture();
  for (const evidence_paths of [[], ['missing'], ['../secret'], [path.resolve(root, 'evidence.txt')], [topicPath('fixture')]]) {
    await assert.rejects(buildSubmission(root, { ...args, evidence_paths }));
  }
});
test('非法UTF8和空摘要失败（页面过大不再是失败条件）', async () => {
  const { root, args } = await fixture(); await assert.rejects(buildSubmission(root, { ...args, summary: ' ' }));
  await fs.writeFile(path.join(root, topicPath('fixture')), 'a'.repeat(24577)); await buildSubmission(root, args);
  await fs.writeFile(path.join(root, topicPath('fixture')), Buffer.from([255])); await assert.rejects(buildSubmission(root, args));
});
test('严格解析审阅JSON，不能用自述通过掩盖缺来源', async () => {
  const { submission: s } = await fixture(); assert.equal(parseReview(JSON.stringify(pass(s)), s).verdict, 'pass');
  for (const result of ['pass', '```json\n{}\n```', JSON.stringify({ ...pass(s), status_sha256: 'old' }), JSON.stringify({ ...pass(s), issues: [issue()] }), JSON.stringify({ ...pass(s), sources_read: [] }), '{}']) assert.throws(() => parseReview(result, s));
});
test('增量每轮提供当前SHA与短返回契约，无新证据也须显式sources_read空数组', async () => {
  const { root, args, submission: old } = await fixture();
  await fs.appendFile(old.status.absolute, '本轮只改说明。\n');
  const next = await buildSubmission(root, args);
  assert.equal(planReview(next, {submission:old,review:{verdict:'pass'}}), 'delta');
  assert.equal(next.reviewEvidence.length, 0);
  const prompt = reviewPrompt(next);
  const template = JSON.parse(prompt.split('\n').find(line => line.startsWith('{"verdict":')));
  assert.deepEqual(Object.keys(template), ['verdict','status_sha256','sources_read','issues','suggestions','edits']);
  assert.equal(template.status_sha256,next.status.sha256);
  assert.match(prompt, /没有新读证据也必须写"sources_read":\[\]/);
  assert.match(prompt, /改动了页面却留空，本轮不发布/);
  assert.doesNotMatch(prompt, /待审页面全文|只有四类重大问题阻断通过/);
  assert.equal(parseReview(JSON.stringify({...pass(next),sources_read:[]}),next).verdict,'pass');
});
test('来源字段缺失与类型错误给不同诊断，不代填也不放宽真实读取', async () => {
  const {root, submission:s} = await fixture();
  const missing = {...pass(s)}; delete missing.sources_read;
  assert.throws(()=>parseReview(JSON.stringify(missing),s), error=>error.code==='SCRIBE_RESULT_SCHEMA' && error.field==='sources_read' && error.problem==='missing');
  const rejected={...missing,verdict:'changes_requested',issues:[issue()]};
  assert.throws(()=>parseReview(JSON.stringify(rejected),s),error=>error.code==='SCRIBE_RESULT_SCHEMA' && error.problem==='missing');
  for(const value of [null,'evidence.txt',[{path:'evidence.txt'}],[1]]) {
    assert.throws(()=>parseReview(JSON.stringify({...pass(s),sources_read:value}),s),error=>error.code==='SCRIBE_RESULT_SCHEMA' && error.problem==='type');
  }
  assert.throws(()=>parseReview(JSON.stringify({...pass(s),sources_read:[]}),s),/没有读全本次必读证据/);
  assert.throws(()=>requireEvidenceReads(root,s,[]),/未完整读到当前证据/);
});
test('阻断项必须结构化：六字段齐全、类别只有四类、旧字符串格式一律拒', async () => {
  const { submission: s } = await fixture(); const want = over => JSON.stringify({ ...pass(s), verdict: 'changes_requested', issues: [issue(over)] });
  assert.equal(parseReview(want({}), s).issues[0].category, 'research');
  for (const category of ['authorization', 'safety', 'authenticity', 'research']) assert.equal(parseReview(want({ category }), s).issues[0].category, category);
  const bad = [
    { issues: ['页面第1节缺少来源。'] },                       // 旧的不分级字符串
    { issues: [{ ...issue(), category: 'style' }] },           // 类别不在四类内
    { issues: [{ ...issue(), category: '' }] },
    { issues: [{ ...issue(), evidence: '   ' }] },             // 来源不能是空白
    { issues: [{ ...issue(), change: '' }] },
    { issues: [{ id: 'I1', category: 'research', location: '第1节', problem: 'P', evidence: 'E' }] }, // 缺 change
    { issues: [issue(), issue()] },                            // id 重复
    { issues: [null] },
    { suggestions: [1] },
    { suggestions: [''] },
    { suggestions: '一条建议' },
  ];
  for (const over of bad) assert.throws(() => parseReview(JSON.stringify({ ...pass(s), verdict: 'changes_requested', ...over }), s), undefined, JSON.stringify(over));
});
test('建议不阻断：有 suggestions 但 issues 为空仍是 pass，缺省 suggestions 归一为空数组', async () => {
  const { submission: s } = await fixture();
  const reviewed = parseReview(JSON.stringify({ ...pass(s), suggestions: ['可以补一句代号解释，不阻断。'] }), s);
  assert.equal(reviewed.verdict, 'pass'); assert.equal(reviewed.issues.length, 0); assert.equal(reviewed.suggestions.length, 1);
  assert.deepEqual(parseReview(JSON.stringify(pass(s)), s).suggestions, []);
});
test('未通过必须给结构化阻断项，不能空手拒绝也不能把拒绝当通过', async () => {
  const { submission: s } = await fixture();
  for (const verdict of ['changes_requested', 'insufficient_evidence']) {
    assert.equal(parseReview(JSON.stringify({ ...pass(s), verdict, issues: [issue()] }), s).verdict, verdict);
    assert.throws(() => parseReview(JSON.stringify({ ...pass(s), verdict, issues: [] }), s), /没有给出结构化阻断项/);
  }
});
test('sources_read 认同一文件的等价绝对路径：大小写与斜杠归一，不改真实读取核验', async () => {
  const { root, submission: s } = await fixture();
  const absolute = s.evidence[0].absolute;
  const forms = [
    'evidence.txt',                                   // 项目内相对路径
    absolute,                                         // 原样绝对路径
    absolute.replaceAll('\\', '/'),                   // 正斜杠
    absolute.replaceAll('/', '\\'),                   // 反斜杠
    absolute.toUpperCase(),                           // Windows 大小写不敏感
    './evidence.txt',                                 // 带 ./ 前缀的相对路径
  ];
  for (const form of forms) {
    assert.equal(parseReview(JSON.stringify({ ...pass(s), sources_read: [form] }), s).verdict, 'pass', `应接受：${form}`);
    assert.equal(parseReview(JSON.stringify({ ...pass(s), sources_read: [form] }), s, { root }).verdict, 'pass', `显式 root 也应接受：${form}`);
  }
  // 显式 root 用字符串形式（只传第三参的旧式兼容写法）。
  assert.equal(parseReview(JSON.stringify({ ...pass(s), sources_read: [absolute] }), s, root).verdict, 'pass');
  // 自述通过但一份都没读，仍然拒。
  assert.throws(() => parseReview(JSON.stringify({ ...pass(s), sources_read: [] }), s), /没有读全本次必读证据/);
  // 归一只放宽路径写法，不放宽「真相对于真实 read」：没给观测仍拿不到 requireEvidenceReads。
  assert.throws(() => requireEvidenceReads(root, s, []), /未完整读到/);
});
test('sources_read 不接受同名不同目录、项目外路径，也不退化成只比 basename', async () => {
  const { root, submission: s } = await fixture();
  const absolute = s.evidence[0].absolute;
  const outside = path.resolve(root, '..', 'evidence.txt');
  const decoys = [
    'nested/evidence.txt',                            // 同名不同目录（项目内相对）
    path.join(root, 'nested', 'evidence.txt'),        // 同名不同目录（绝对）
    outside,                                          // 项目外同名文件
    'evidence.txt.bak',                               // 仅基名相似
    path.basename(absolute),                          // 就是 basename 本身——恰好等于相对路径，另外单独验
  ];
  for (const decoy of decoys.slice(0, 4)) {
    assert.throws(() => parseReview(JSON.stringify({ ...pass(s), sources_read: [decoy] }), s), /没有读全本次必读证据/, `应拒绝：${decoy}`);
  }
  // 深层相对路径的证据：只写 basename 不算读到。
  const deep = 'notes/deep/evidence.txt';
  await fs.mkdir(path.dirname(path.join(root, deep)), { recursive: true });
  await fs.writeFile(path.join(root, deep), 'deep=1\n');
  const deepSubmission = await buildSubmission(root, { topic: 'fixture', evidence_paths: [deep], summary: '仅测试，不是研究结论。' });
  const deepPass = { verdict: 'pass', status_sha256: deepSubmission.status.sha256, sources_read: ['evidence.txt'], issues: [] };
  assert.throws(() => parseReview(JSON.stringify(deepPass), deepSubmission), /没有读全本次必读证据/, '只有 basename 不算读到');
  assert.equal(parseReview(JSON.stringify({ ...deepPass, sources_read: [deep] }), deepSubmission).verdict, 'pass');
  assert.equal(parseReview(JSON.stringify({ ...deepPass, sources_read: [deepSubmission.evidence[0].absolute] }), deepSubmission).verdict, 'pass');
  // 项目外但写成绝对路径、且与真实证据同名不同目录：仍拒。
  assert.throws(() => parseReview(JSON.stringify({ ...pass(s), sources_read: [outside.replaceAll('\\', '/')] }), s), /没有读全本次必读证据/);
});
test('页面、来源、作业书、角色变化均使审阅失效', async () => {
  for (const key of ['status', 'guide', 'role', 'evidence']) {
    const { root, submission: s } = await fixture(); const file = key === 'evidence' ? s.evidence[0] : s[key];
    await fs.appendFile(file.absolute, '\nchanged'); await assert.rejects(unchanged(root, s), /变化/);
  }
});
test('现状页不设页长上限：旧24KiB边界与更长页面都可提交且不截断', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  assert.equal(STATUS_READ_SAFETY_BYTES, 2 * 1024 * 1024);
  for (const size of [12289, 23731, 24576, 24577, 60 * 1024]) {
    const body = 'a'.repeat(size);
    await fs.writeFile(page, body);
    const submitted = await buildSubmission(root, args);
    assert.equal(submitted.status.bytes.length, size);
    assert.equal(submitted.status.text, body);
    assert.equal((await scanStatus(root)).get('fixture'), sha256(body));
  }
});
test('不按UTF8字节设限：8192个三字节汉字（24576 B）与再加字节都照收', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  const body = '研'.repeat(8192);
  await fs.writeFile(page, body);
  assert.equal((await buildSubmission(root, args)).status.bytes.length, 24576);
  await fs.appendFile(page, 'a');
  const longer = await buildSubmission(root, args);
  assert.equal(longer.status.bytes.length, 24577);
  assert.equal((await scanStatus(root)).get('fixture'), sha256(body + 'a'));
});
test('不设行数上限：200/201行与上千行都可提交', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  for (const ending of ['', '\n', '\r\n']) {
    for (const n of [200, 201, 1200]) {
      await fs.writeFile(page, Array(n).fill('研究').join('\n') + ending);
      const submitted = await buildSubmission(root, args);
      assert.equal(submitted.status.text, Array(n).fill('研究').join('\n') + ending);
    }
  }
});
test('同一页面同一安全读取上限：300 KB 级页面提交、复核、发布全程成功，改 1 字节仍拒发布', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  const body = '# 测试现状\n' + 'a'.repeat(300_000); // 300,0xx B：超过复核旧默认 256 KiB，仍远低于 2 MiB 安全上限
  await fs.writeFile(page, body);
  const submission = await buildSubmission(root, args);
  assert.equal(submission.status.bytes.length, Buffer.byteLength(body));
  assert.equal(submission.status.maxBytes, STATUS_READ_SAFETY_BYTES, '提交必须记下本次实际生效的读取上限');
  await unchanged(root, submission); // 旧实现：这里按默认 256 KiB 重读同一页 ⇒ SOURCE_TOO_LARGE ⇒ 提交成功也发不出去
  const record = await publishSnapshot(root, 'store', submission, pass(submission), { sessionId: 'scribe-real' });
  assert.deepEqual(await fs.readFile(record.sourcePath), submission.status.bytes, '发布副本仍是原字节');
  await fs.appendFile(page, 'x'); // 同一量级只改 1 字节：判据仍是 sha256，不因上限放宽
  await assert.rejects(unchanged(root, submission), /审阅期间文件发生变化/);
  await assert.rejects(publishSnapshot(root, 'store', submission, pass(submission), { sessionId: 'scribe-real' }), /审阅期间文件发生变化/);
});
test('复核读到超过提交时记录的上限也算变化，不报成另一套上限', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  const submission = await buildSubmission(root, args);
  assert.equal(submission.guide.maxBytes, 256 * 1024, '作业书走默认上限');
  assert.equal(submission.evidence[0].maxBytes, 64 * 1024, '证据走证据上限');
  await fs.writeFile(page, 'a'.repeat(STATUS_READ_SAFETY_BYTES + 1)); // 长过提交时那条记录的上限
  await assert.rejects(unchanged(root, submission), /审阅期间文件发生变化：.*字节/);
  const { root: root2, args: args2, submission: s2 } = await fixture();
  await fs.writeFile(path.join(root2, 'evidence.txt'), 'e'.repeat(64 * 1024 + 1));
  await assert.rejects(unchanged(root2, s2), /审阅期间文件发生变化：evidence\.txt/);
});
test('只剩读取安全上限：超过2MiB的页面拒收且说明不是页长限制', async () => {
  const { root, args } = await fixture(); const page = path.join(root, topicPath('fixture'));
  await fs.writeFile(page, 'a'.repeat(STATUS_READ_SAFETY_BYTES + 1));
  await assert.rejects(buildSubmission(root, args), error => {
    assert.match(error.message, /读取安全上限/);
    assert.match(error.message, /不是页长限制/);
    return true;
  });
  assert.equal((await scanStatus(root)).get('fixture'), 'unreadable');
});
test('通过后生成保留原始字节的快照，并重定位本地链接', async () => {
  const { root, submission: s } = await fixture(); const record = await publishSnapshot(root, 'store', s, pass(s), { sessionId: 'scribe-real' });
  assert.deepEqual(await fs.readFile(record.sourcePath), s.status.bytes);
  const published = await fs.readFile(record.reportPath, 'utf8'); assert.equal(sha256(published), record.reportSha256);
  assert.equal(published.includes(path.dirname(s.status.absolute).split(path.sep).join('/')), true);
  await assert.rejects(publishSnapshot(root, 'store', s, pass(s), { sessionId: 'scribe-real' }));
});
test('快照重定位覆盖 reference 定义与 HTML href/src，source.md 仍是原字节', async () => {
  const { root, args } = await fixture();
  const page = [
    '# 测试现状',
    '',
    '[inline](<EVIDENCE.md>)',
    '',
    '[ref]: EVIDENCE.md "标题"',
    '',
    '<a href="EVIDENCE.md">证据</a> <img src="pic.png">',
    '',
    '[ext](https://example.com/x) [anchor](#sec) [abs](/root/x) [mail](mailto:a@b)',
    '',
  ].join('\n');
  await fs.writeFile(path.join(root, topicPath('fixture')), page);
  const submission = await buildSubmission(root, args);
  const record = await publishSnapshot(root, 'store', submission, pass(submission), { sessionId: 'scribe-real' });
  const rendered = await fs.readFile(record.reportPath, 'utf8');
  const dir = path.dirname(submission.status.absolute).split(path.sep).join('/');
  const at = name => `${dir}/${name}`;
  assert.equal(rendered.includes(`[inline](<${at('EVIDENCE.md')}>)`), true, 'inline 链接照旧重定位');
  assert.equal(rendered.includes(`[ref]: <${at('EVIDENCE.md')}> "标题"`), true, 'reference 定义行必须重定位');
  assert.equal(rendered.includes(`href="${at('EVIDENCE.md')}"`), true, 'HTML href 必须重定位');
  assert.equal(rendered.includes(`src="${at('pic.png')}"`), true, 'HTML img src 必须重定位');
  for (const untouched of ['https://example.com/x', '#sec', '/root/x', 'mailto:a@b']) {
    assert.equal(rendered.includes(untouched), true, `${untouched} 不能被改写`);
  }
  assert.equal(rendered.includes('href="<'), false, 'HTML 属性里不加尖括号');
  assert.deepEqual(await fs.readFile(record.sourcePath), submission.status.bytes, 'source.md 必须保留原始字节');
  assert.equal(sha256(rendered), record.reportSha256);
});
test('拒绝发布未通过结果及项目外快照', async () => {
  const { root, submission: s } = await fixture();
  await assert.rejects(publishSnapshot(root, 'store', s, { ...pass(s), verdict: 'changes_requested' }, {}));
  await assert.rejects(publishSnapshot(root, '../escape', s, pass(s), {}));
});
test('只认真实read返回的当前全文，不用起止范围补中间缺行', async () => {
  const { root, args } = await fixture(); await fs.writeFile(path.join(root, 'evidence.txt'), 'first\nsecond\nthird\n');
  const s = await buildSubmission(root, args);
  const observation = { resultRecorded: true, isError: false, filePath: s.evidence[0].absolute,
    observedLines: [{ number: 1, text: 'first' }, { number: 2, text: 'second' }, { number: 3, text: 'third' }] };
  assert.doesNotThrow(() => requireEvidenceReads(root, s, [observation]));
  for (const bad of [[], [{ ...observation, resultRecorded: false }], [{ ...observation, isError: true }],
    [{ ...observation, observedLines: [observation.observedLines[0], observation.observedLines[2]] }],
    [{ ...observation, observedLines: [{ number: 1, text: 'old' }, ...observation.observedLines.slice(1)] }],
    [{ ...observation, observedLines: undefined, startLine: 1, endLine: 3 }]]) assert.throws(() => requireEvidenceReads(root, s, bad));
});
test('扫描只处理现状页与有效专题目录', async () => {
  const { root, submission: s } = await fixture(); const map = await scanStatus(root); assert.equal(map.get('fixture'), s.status.sha256);
  await fs.appendFile(s.status.absolute, 'change'); assert.notEqual((await scanStatus(root)).get('fixture'), s.status.sha256);
});

test('首次审阅给完整固定规则与全文，之后不给', async () => {
  const { root, args, submission: s } = await fixture();
  assert.equal(planReview(s), 'full');
  const prompt = reviewPrompt(s);
  assert.match(prompt, /审阅与精简scribe/);
  assert.match(prompt, /authorization（/); assert.match(prompt, /safety（/); assert.match(prompt, /authenticity（/); assert.match(prompt, /research（/);
  assert.match(prompt, /只有四类重大问题阻断通过/);
  assert.match(prompt, /不得重算已验收的历史数字/);
  assert.match(prompt, /未列出的部分视为未变，不重开/);
  assert.match(prompt, /非互斥统计不得相加求和/);
  assert.match(prompt, /不得为凑意见补数字或补解释/);
  assert.match(prompt, /不得替负责人补研究判断、补下一步、补数据/);
  // 2026-11-29 增量并入：主agent可只交本轮增量，scribe 并入整页并无损减字；缺料只报缺。
  assert.match(prompt, /主agent作研究决定，也可能只交本轮增量/);
  assert.match(prompt, /本轮增量必须并入整页/);
  assert.match(prompt, /缺数字、缺判据或缺未决就写进suggestions报缺/);
  assert.match(prompt, /不设行数\/字节\/字数目标或门槛/);
  assert.match(prompt, /同一事实保留一个主要落点/);
  assert.match(prompt, /必须用表格展示关注点、原话、来源与本轮回应/);
  assert.match(prompt, /最新一轮放§3最上面/);
  assert.match(prompt, /每条阻断项必须写出具体来源/);
  assert.match(prompt, /其余问题写进 suggestions/);
  assert.match(prompt, /待审页面全文/); assert.match(prompt, /"suggestions"/);
  assert.equal(prompt.includes(s.guide.text), false, '不注入作业书全文');
  assert.equal(prompt.includes(s.role.text), false, '不注入角色全文');
  // 首轮之后同一页面重新提交：已通过且全未变 ⇒ 复用，不重发全文与规则。
  const again = await buildSubmission(root, args); planReview(again, { submission: s, review: { verdict: 'pass' } });
  assert.equal(again.reviewMode, 'reuse'); assert.equal(again.reviewEvidence.length, 0);
  assert.equal(reviewPrompt(again).length < 200, true, '复用不重发全文与规则');
});
test('首轮和增量均检查用户关注，明确回传且不新增格式阻断', async () => {
  const { root, args, submission: old } = await fixture();
  planReview(old);
  const next = await buildSubmission(root, { ...args, summary: '本轮重点回答耗时是否减少。' });
  assert.equal(planReview(next, { submission: old, review: { verdict: 'pass' } }), 'delta');
  for (const current of [old, next]) {
    const prompt = reviewPrompt(current);
    for (const required of ['1.1 用户当前关注与相关原话', '适用原话有无遗漏', '拟发送摘要',
      '消息不足须列缺件', '关注不等于授权', 'AI推断须标明', '固定用户知识画像',
      '每次在suggestions中返回一条', '无问题也须明确返回', '不重开无关内容']) {
      assert.ok(prompt.includes(required), required);
    }
    const response = { ...pass(current), suggestions: ['用户关注检查：关注耗时，无遗漏，本轮摘要已回应。'] };
    assert.deepEqual(parseReview(JSON.stringify(response), current).suggestions, response.suggestions);
  }
  assert.doesNotMatch(reviewPrompt(old), /suggestions 只放不阻断的建议，可为空/);
  // 兼容历史结果，不把表达检查增加为机械发布硬闸。
  assert.deepEqual(parseReview(JSON.stringify(pass(old)), old).suggestions, []);
});

test('上次通过且页面摘要证据规则全未变才复用，其余一律增量', async () => {
  const { root, args, submission: old } = await fixture();
  const passed = { submission: old, review: { verdict: 'pass' } };
  const same = await buildSubmission(root, args);
  assert.equal(planReview(same, passed), 'reuse'); assert.equal(same.reviewEvidence.length, 0);
  // 只改 force_full：同一份已审内容不得因切换开关而重新派审/新建快照（2026-11-29 用户批准口径）。
  // force_full 只在内容确有变化时影响审阅提示，不是缓存失效开关。
  const forced = await buildSubmission(root, { ...args, force_full: true });
  assert.equal(planReview(forced, passed), 'reuse'); assert.equal(forced.reviewEvidence.length, 0);
  assert.equal(forced.reviewMode, 'reuse');
  // 作业书或角色换版后也不复用，但仍走增量。
  const guideNew = await buildSubmission(root, args); await fs.appendFile(guideNew.guide.absolute, '规则变了');
  const afterGuide = await buildSubmission(root, args); assert.equal(planReview(afterGuide, passed), 'delta');
  assert.deepEqual(afterGuide.rulesChanged.map(r => r.key), ['guide']);
  assert.match(reviewPrompt(afterGuide), /审阅作业书：.*sha256=/); assert.match(reviewPrompt(afterGuide), /整份read/);
  const roleNew = await buildSubmission(root, args); await fs.appendFile(roleNew.role.absolute, '角色变了');
  const afterRole = await buildSubmission(root, args); assert.equal(planReview(afterRole, passed), 'delta');
  assert.deepEqual(afterRole.rulesChanged.map(r => r.key), ['guide', 'role'], '两次都改过，两项都算换版');
  assert.match(reviewPrompt(afterRole), /角色说明：.*sha256=/);
});
// ── 2026-11-29：事件式提交的确定性去重（通过复用 / 失败不重提） ──────────────────────────
test('已通过请求指纹含专题、负责人、任期、页面、摘要、规则与证据；force_full 不是失效开关', async () => {
  const { root, args, submission: s } = await fixture();
  const base = approvedRequestKey(s, 1, 'root-fixture');
  assert.equal(approvedRequestKey(await buildSubmission(root, args), 1, 'root-fixture'), base, '同样的内容必须是同一指纹');
  assert.equal(approvedRequestKey(await buildSubmission(root, { ...args, force_full: true }), 1, 'root-fixture'), base, '只切 force_full 不改变指纹');
  assert.notEqual(approvedRequestKey(s, 2, 'root-fixture'), base, '任期不同不能复用');
  assert.notEqual(approvedRequestKey(s, 1, 'other-session'), base, '别的主会话不能复用');
  assert.notEqual(approvedRequestKey(await buildSubmission(root, { ...args, summary: '换个说法。' }), 1, 'root-fixture'), base, '摘要不同就是不同请求（不做同义去重）');
  await fs.appendFile(path.join(root, 'evidence.txt'), 'result=2\n');
  assert.notEqual(approvedRequestKey(await buildSubmission(root, args), 1, 'root-fixture'), base, '证据内容变了不能复用');
});
test('失败输入指纹不认摘要与 force_full，也不被只加空行解锁；真实正文变化才解锁', async () => {
  const { root, args, submission: s } = await fixture();
  const inputs = failureInputKey(s, 1);
  assert.equal(inputs.tool, REVIEW_TOOL_REVISION);
  assert.deepEqual(sameFailureInputs(inputs, failureInputKey(await buildSubmission(root, { ...args, summary: '摘要换了措辞。' }), 1)), true, '换摘要措辞不是修复');
  assert.deepEqual(sameFailureInputs(inputs, failureInputKey(await buildSubmission(root, { ...args, force_full: true }), 1)), true, '切 force_full 不是修复');
  // 只加空行/只加文件头：contentText 归一后不变 ⇒ 仍是同一个失败。
  await fs.appendFile(path.join(root, topicPath('fixture')), '\n\n');
  assert.equal(sameFailureInputs(inputs, failureInputKey(await buildSubmission(root, args), 1)), true, '只加空行不解锁');
  await fs.writeFile(path.join(root, topicPath('fixture')), '<!-- 新文件头 -->\n# 测试现状\n[证据](<EVIDENCE.md>)\n');
  assert.equal(sameFailureInputs(inputs, failureInputKey(await buildSubmission(root, args), 1)), true, '只换独立文件头不解锁');
  // 真实正文变化 / 真实措辞变化都解锁。
  await fs.appendFile(path.join(root, topicPath('fixture')), '新增结论：通过 3 题。\n');
  assert.equal(sameFailureInputs(inputs, failureInputKey(await buildSubmission(root, args), 1)), false, '真实正文变化必须允许再审');
  // 作业书只加空行不解锁；真实措辞变化解锁。
  const before = failureInputKey(await buildSubmission(root, args), 1);
  await fs.appendFile(path.join(root, GUIDE), '\n\n');
  assert.equal(sameFailureInputs(before, failureInputKey(await buildSubmission(root, args), 1)), true, '作业书只加空行不解锁');
  await fs.appendFile(path.join(root, GUIDE), '新增审阅要求。\n');
  assert.equal(sameFailureInputs(before, failureInputKey(await buildSubmission(root, args), 1)), false, '作业书措辞变化必须允许再审');
});
test('失败输入指纹：证据只减或不变算同一个失败，新增证据才解锁；任期与工具版本变化也解锁', async () => {
  const { root, args, submission: s } = await fixture();
  await fs.writeFile(path.join(root, 'evidence2.txt'), 'second\n');
  const both = await buildSubmission(root, { ...args, evidence_paths: ['evidence.txt', 'evidence2.txt'] });
  const wide = failureInputKey(both, 1);
  const narrow = failureInputKey(await buildSubmission(root, args), 1);
  assert.equal(sameFailureInputs(wide, narrow), true, '删证据不能绕过上次失败');
  assert.equal(sameFailureInputs(narrow, wide), false, '新增证据是真实修复，允许再审');
  assert.equal(sameFailureInputs(wide, failureInputKey(both, 2)), false, '换代后重新允许');
  assert.equal(sameFailureInputs(wide, { ...wide, tool: wide.tool + '-fixed' }), false, '工具修复版本变化后重新允许（不永久锁死）');
});
test('持久回执匹配只认已通过、UUID、可解析时间，并按专题/负责人/任期/内容精确匹配', async () => {
  const { root, args, submission: s } = await fixture();
  const key = { topic: 'fixture', statusSha256: s.status.sha256, summarySha256: sha256(s.summary), generation: 1, ownerSession: 'root-fixture',
    guideSha256: s.guide.sha256, roleSha256: s.role.sha256, evidence: [`evidence.txt\u0000${s.evidence[0].sha256}`] };
  const receipt = over => ({ submissionId: '<UUID>', topic: 'fixture', verdict: 'pass', reviewedAt: '2026-11-29T05:00:00.000Z',
    sourceSha256: key.statusSha256, summarySha256: key.summarySha256, guide: { sha256: key.guideSha256 }, role: { sha256: key.roleSha256 },
    ownerGeneration: 1, ownerSession: 'root-fixture', evidence: [{ path: 'evidence.txt', sha256: s.evidence[0].sha256 }], ...over });
  assert.ok(matchPublishedReceipt([receipt()], key), '完整一致要命中');
  assert.equal(matchPublishedReceipt([receipt({ verdict: 'changes_requested' })], key), null, '未通过的回执不能当已通过');
  assert.equal(matchPublishedReceipt([receipt({ submissionId: '../escape' })], key), null, '非 UUID 目录名不能用来拼路径');
  assert.equal(matchPublishedReceipt([receipt({ reviewedAt: '不是时间' })], key), null, '时间不可解析不算');
  assert.equal(matchPublishedReceipt([receipt({ ownerSession: 'other' })], key), null, '别的主会话不能复用');
  assert.equal(matchPublishedReceipt([receipt({ ownerGeneration: 2 })], key), null, '别代际不能复用');
  assert.equal(matchPublishedReceipt([receipt({ summarySha256: sha256('别的摘要') })], key), null, '摘要不同不能复用');
  assert.equal(matchPublishedReceipt([receipt({ evidence: [] })], key), null, '证据集不同不能复用');
  const older = receipt({ submissionId: '<UUID>', reviewedAt: '2026-11-01T00:00:00.000Z' });
  const newest = receipt({ submissionId: '<UUID>', reviewedAt: '2026-11-29T06:00:00.000Z' });
  assert.equal(matchPublishedReceipt([older, newest], key).submissionId, newest.submissionId, '多条命中取最新');
});
test('未读完的必读证据跨轮重列：不因缩成 delta 或页面未变而跳过，也不能退回复用', async () => {
  const { root, args, submission: old } = await fixture();
  const passed = { submission: old, review: { verdict: 'pass' } };
  const next = await buildSubmission(root, args);
  // 正常情况：页面/摘要/证据全未变 ⇒ reuse。
  assert.equal(planReview(next, passed), 'reuse');
  // 上次没读完这条证据 ⇒ 必须重列并强制 delta。
  const again = await buildSubmission(root, args);
  assert.equal(planReview(again, passed, { forcedEvidence: again.evidence }), 'delta');
  assert.deepEqual(again.forcedEvidence, ['evidence.txt']);
  assert.deepEqual(again.reviewEvidence.map(file => file.path), ['evidence.txt'], '未读完的证据必须重新列入必读');
  assert.match(reviewPrompt(again), /没有真正读完的必读证据本轮重新列入/);
  assert.equal(again.inheritedCount, 0, '不许把它算成已审未变证据');
});
test('上次是 changes_requested 时即使页面未变也走增量，表示意见复核', async () => {
  const { root, args, submission: old } = await fixture();
  const rejected = { submission: old, review: { verdict: 'changes_requested' } };
  const same = await buildSubmission(root, args);
  assert.equal(planReview(same, rejected), 'delta');
  assert.equal(same.reviewPatch.text, '', '页面一字未变时差异为空');
  const prompt = reviewPrompt(same);
  assert.match(prompt, /上次结论：changes_requested/);
  assert.match(prompt, /页面正文与基准相同，无行级差异/);
  assert.match(prompt, /上次意见是否已被回应/);
  assert.equal(prompt.includes(old.status.text), false, '不重复整页');
});
test('旧页没手改、只给本轮增量时：增量提示仍要求并入对应节并报缺', async () => {
  const { root, args, submission: old } = await fixture();
  planReview(old);
  const next = await buildSubmission(root, { ...args, summary: '本轮新增：判据是通过题数；下一步复核失败题；未决：样本量。' });
  assert.equal(planReview(next, { submission: old, review: { verdict: 'pass' } }), 'delta');
  assert.equal(next.reviewPatch.text, '', '页面一字未改时差异为空');
  const prompt = reviewPrompt(next);
  assert.match(prompt, /页面旧不是缺陷/);
  assert.match(prompt, /按固定规则并入对应节/);
  assert.match(prompt, /缺数字\/判据\/未决时在suggestions报缺，不编造/);
  assert.match(prompt, /本轮新增：判据是通过题数/, 'summary 本身就是本轮增量，必须投递');
  assert.doesNotMatch(prompt, /待审页面全文|只有四类重大问题阻断通过/);
});
test('增量给精确行级差异，能逐行重建当前页面，且不带整节前后文', async () => {
  const { root, args } = await fixture();
  const page = path.join(root, topicPath('fixture'));
  const text = '# 页\n' + Array.from({ length: 20 }, (_, i) => `第${i + 1}行原样保留。\n`).join('');
  await fs.writeFile(page, text);
  const old = await buildSubmission(root, args);
  const changed = text.replace('第10行原样保留。', '第10行改成本轮结论，仍标阶段。');
  await fs.writeFile(page, changed);
  const next = await buildSubmission(root, args);
  assert.equal(planReview(next, { submission: old, review: { verdict: 'pass' } }), 'delta');
  const patch = next.reviewPatch;
  assert.equal(patch.currentSha256, next.status.sha256);
  assert.equal(patch.baselineSha256, old.status.sha256);
  assert.equal(patch.added, 1); assert.equal(patch.removed, 1); assert.equal(patch.hunks, 1);
  assert.match(patch.text, /^@@ -\d+,\d+ \+\d+,\d+ @@$/m);
  assert.match(patch.text, /^-第10行原样保留。$/m); assert.match(patch.text, /^\+第10行改成本轮结论，仍标阶段。$/m);
  assert.match(patch.text, /^ 第7行原样保留。$/m, '3行上下文');
  assert.equal(patch.text.includes('第1行原样保留。'), false, '远处的未变行不得整节贴回');
  assert.equal(applyPatch(old.status.text, patch.text), next.status.text, '差异必须能重建当前页面');
  const prompt = reviewPrompt(next);
  assert.match(prompt, /行级差异/); assert.match(prompt, /基准页面SHA256：/);
  assert.doesNotMatch(prompt, /待审页面全文/); assert.doesNotMatch(prompt, /只有四类重大问题阻断通过/);
  assert.doesNotMatch(prompt, /不得重算已验收的历史数字/); assert.match(prompt, /"suggestions"/); assert.match(prompt, /"sources_read"/);
});
test('多处远隔改动各自成块，块间用省略标记，仍可重建', async () => {
  const { root, args } = await fixture();
  const page = path.join(root, topicPath('fixture'));
  const lines = Array.from({ length: 30 }, (_, i) => `行${i + 1}：原样。`);
  await fs.writeFile(page, lines.join('\n'));
  const old = await buildSubmission(root, args);
  lines[2] = '行3：改了。'; lines[26] = '行27：也改了。'; lines.splice(15, 0, '行16：新插入一段说明。');
  await fs.writeFile(page, lines.join('\n'));
  const next = await buildSubmission(root, args);
  planReview(next, { submission: old, review: { verdict: 'pass' } });
  const patch = next.reviewPatch.text;
  assert.equal((patch.match(/^@@ /gm) ?? []).length, 3);
  assert.equal(patch.includes('⋯'), true, '块之间不贴未变正文');
  assert.equal(applyPatch(old.status.text, patch), next.status.text);
});
test('大改仍走增量：不因改动比例回到全文', async () => {
  const { root, args, submission: old } = await fixture();
  const passed = { submission: old, review: { verdict: 'pass' } };
  await fs.appendFile(old.status.absolute, '新的研究结果与更正说明。'.repeat(60));
  const next = await buildSubmission(root, args);
  assert.equal(planReview(next, passed), 'delta');
  assert.equal(next.reviewPatch.added > 0, true);
  assert.equal(applyPatch(old.status.text, next.reviewPatch.text), next.status.text);
  assert.equal(planReview(next, passed, { fresh: true }), 'full', '子会话重建才回全文');
  assert.equal(planReview(next, undefined), 'full', '没有基准就是首轮');
});
test('force_full 只提示可读全文，不换模式也不再注入全文', async () => {
  const { root, args, submission: old } = await fixture();
  await fs.appendFile(old.status.absolute, '\n追加一行。');
  const next = await buildSubmission(root, { ...args, force_full: true });
  assert.equal(planReview(next, { submission: old, review: { verdict: 'pass' } }), 'delta');
  const prompt = reviewPrompt(next);
  assert.match(prompt, /可read当前页面全文/);
  assert.equal(prompt.includes(next.status.text), false);
  assert.match(prompt, /行级差异/);
});
test('差异遇 CRLF 与形似标记符的正文行仍可重建', async () => {
  const before = '# 页\r\nA\r\nB\r\nC\r\nD\r\nE\r\n';
  const after = '# 页\r\nA\r\nB2\r\n+ 正文里以加号开头\r\n- 正文里以减号开头\r\n@@ -1,1 +1,1 @@\r\n⋯\r\nE\r\n';
  const patch = diffLines(before, after);
  assert.equal(patch.text.includes('\r'), false, '统一成 LF，行尾不再带 CR');
  assert.match(patch.text, /^\+\+ 正文里以加号开头$/m, '插入行前缀后仍保留原行首字符');
  assert.match(patch.text, /^\+- 正文里以减号开头$/m);
  assert.match(patch.text, /^\+@@ -1,1 \+1,1 @@$/m, '正文里形似 hunk 头的行被前缀区分，不会误当分割');
  assert.match(patch.text, /^\+⋯$/m, '正文里形似省略标记的行同样被前缀区分');
  assert.equal(applyPatch(before, patch.text), after.replace(/\r\n/g, '\n'));
});
test('增量只读取新增或变更证据，未变证据只给计数不给指纹', async () => {
  const { root, args } = await fixture();
  await fs.writeFile(path.join(root, 'e2.txt'), 'second=1\n');
  const old = await buildSubmission(root, { ...args, evidence_paths: ['evidence.txt', 'e2.txt'] });
  await fs.writeFile(path.join(root, 'evidence.txt'), 'result=2\n');
  const next = await buildSubmission(root, { ...args, evidence_paths: ['evidence.txt', 'e2.txt'] });
  assert.equal(planReview(next, { submission: old, review: { verdict: 'pass' } }), 'delta');
  assert.deepEqual(next.reviewEvidence.map(e => e.path), ['evidence.txt']);
  assert.equal(next.inheritedCount, 1);
  const prompt = reviewPrompt(next);
  assert.match(prompt, /未变且已审证据：1 份/);
  assert.equal(prompt.includes(old.evidence.find(e => e.path === 'e2.txt').sha256), false, '未变证据不列指纹');
  assert.throws(() => requireEvidenceReads(root, next, []), /未完整读到/);
});
test('摘要只在变化时发', async () => {
  const { root, args, submission: old } = await fixture();
  await fs.appendFile(old.status.absolute, '\n补一行。');
  const same = await buildSubmission(root, args); planReview(same, { submission: old, review: { verdict: 'pass' } });
  assert.equal(same.summaryChanged, false); assert.match(reviewPrompt(same), /摘要未变，沿用基准/);
  assert.equal(reviewPrompt(same).includes(old.summary), false, '未变不重复贴摘要');
  const other = await buildSubmission(root, { ...args, summary: '换了说法的新摘要。' }); planReview(other, { submission: old, review: { verdict: 'pass' } });
  assert.equal(other.summaryChanged, true); assert.match(reviewPrompt(other), /摘要（本轮变更）：/);
  assert.match(reviewPrompt(other), /换了说法的新摘要。/);
});
test('previous 只用 {submission} 也安全：按未通过处理并兜底基准ID', async () => {
  const { root, args, submission: old } = await fixture();
  await fs.appendFile(old.status.absolute, '\n补一行。');
  const next = await buildSubmission(root, args);
  assert.equal(planReview(next, { submission: old }), 'delta');
  assert.equal(next.baselineId, old.submissionId);
  assert.equal(next.priorVerdict, null);
  assert.match(reviewPrompt(next), /上次结论：未记录/);
});

test('每份证据64KiB，总证据128KiB，超限明示路径不截断', async () => {
  const { root, args } = await fixture(); await fs.writeFile(path.join(root, 'evidence.txt'), 'a'.repeat(64 * 1024 + 1)); await assert.rejects(buildSubmission(root, args), /evidence.txt.*65537\/65536/);
  await fs.writeFile(path.join(root, 'evidence.txt'), 'a'.repeat(64 * 1024)); await fs.writeFile(path.join(root, 'e2.txt'), 'b'.repeat(64 * 1024)); await fs.writeFile(path.join(root, 'e3.txt'), 'c');
  await assert.rejects(buildSubmission(root, { ...args, evidence_paths: ['evidence.txt', 'e2.txt', 'e3.txt'] }), /128KiB/);
});
