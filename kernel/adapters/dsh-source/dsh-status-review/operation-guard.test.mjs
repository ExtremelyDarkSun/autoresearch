// GENERATED-BY: DSH agent (2026-11-22)
// LAST-EDIT: DSH agent (2026-11-22)。操作前检查正反例。
// PURPOSE: 用隔离 SQLite 验证未绑定写入、启动与安全例外。
// ORIGIN: operation-guard.mjs。
// CUMULATIVE-DELTA: 初版。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { checkTopicOperation as check, shellClauses } from './operation-guard.mjs';
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'topic-operation-'));
  const filename = path.join(root, 'AutoDL实验/框架/state/topics.sqlite');
  await fs.mkdir(path.dirname(filename), { recursive: true });
  const topicDir = path.join(root, 'AutoDL实验/实验分析/topics/a');
  const worktree = path.join(root, 'archive/exp_worktrees/a');
  await fs.mkdir(topicDir, { recursive: true }); await fs.mkdir(worktree, { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_session_id TEXT,leader_generation INTEGER,worktree TEXT);
    CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at TEXT);
    CREATE TABLE topic_experiments(exp_id TEXT,topic_id TEXT,active INTEGER);
    INSERT INTO topics VALUES('a','active',1,'session-owner',1,NULL),('b','active',1,NULL,NULL,NULL);
    INSERT INTO topic_sessions VALUES('a','owner',1,'open',NULL);
    INSERT INTO topic_experiments VALUES('exp-1','a',1);`);
  db.prepare('UPDATE topics SET worktree=? WHERE id=?').run(worktree, 'a'); db.close();
  const run = (name, args, owner = 'outsider', cwd = root) => check(root, owner, cwd, name, args);
  const sql = text => { const db = new DatabaseSync(filename); db.exec(text); db.close(); };
  return { root, filename, topicDir, worktree, run, sql };
}
test('未绑定与其它专题负责人不能写页，当前负责人可以写，提醒包含下一步', async () => {
  const h = await fixture(); const args = { file_path: path.join(h.topicDir, 'STATUS.md'), content: 'x' };
  assert.match(h.run('write', args), /本次操作未执行.*a.*session-owner.*show --topic.*claim/);
  assert.equal(h.run('write', args, 'session-owner'), undefined);
  assert.match(h.run('edit', { file_path: 'AutoDL实验/实验分析/topics/b/TOPIC.md' }, 'owner'), /b/);
});
test('交接、旧代际、完成与库恢复立即生效，不用旧缓存', async () => {
  const h = await fixture(); const args = { file_path: path.join(h.topicDir, 'STATUS.md') };
  assert.equal(h.run('edit', args, 'owner'), undefined);
  h.sql("UPDATE topic_sessions SET status='handed_off'"); assert.match(h.run('edit', args, 'owner'), /未执行/);
  h.sql("UPDATE topic_sessions SET status='open'; UPDATE topics SET generation=2 WHERE id='a'"); assert.match(h.run('edit', args, 'owner'), /未执行/);
  h.sql("UPDATE topics SET generation=1,status='completed' WHERE id='a'"); assert.match(h.run('edit', args, 'owner'), /未执行/);
});
test('相对目录、反斜线、大小写和 worktree 都检查，兄弟目录不命中', async () => {
  const h = await fixture();
  assert.match(h.run('edit', { file_path: 'STATUS.md' }, 'outsider', h.topicDir), /未执行/);
  assert.match(h.run('edit', { file_path: path.join(h.worktree, 'submission/agent.yaml') }), /未执行/);
  assert.equal(h.run('edit', { file_path: path.join(h.worktree + '-other', 'x') }), undefined);
  if (process.platform === 'win32') assert.match(h.run('write', { file_path: path.join(h.topicDir, 'status.md').toUpperCase() }), /未执行/);
});
test('只读工具、普通框架维护和专题 shell 读取可用', async () => {
  const h = await fixture();
  for (const name of ['read', 'glob', 'grep', 'job_kill']) assert.equal(h.run(name, { file_path: path.join(h.topicDir, 'STATUS.md') }), undefined);
  assert.equal(h.run('write', { file_path: 'install/dsh-status-review/x.mjs' }), undefined);
  assert.equal(h.run('pwsh', { command: 'Get-Content "AutoDL实验/实验分析/topics/a/STATUS.md"' }), undefined);
});
test('复现未绑定直接运行微调脚本：执行前拒绝，有效负责人放行', async () => {
  const h = await fixture(); const args = { command: 'python -X utf8 -B "AutoDL实验/实验分析/topics/a/run_stage2.py" --scope 37 --machine M1机', run_in_background: true };
  assert.match(h.run('pwsh', args), /未执行/);
  assert.equal(h.run('pwsh', args, 'owner'), undefined);
  assert.match(h.run('pwsh', { command: 'python run_stage2.py --scope 37', workdir: h.topicDir }), /未执行/);
});
test('通用起跑按实验真实归属检查，缺归属拒绝，不猜为已有专题', async () => {
  const h = await fixture();
  for (const script of ['run_eval', 'exp_launch', 'launch_preflight']) {
    const command = `python AutoDL实验/tool/${script}.py --exp exp-1`;
    assert.match(h.run('pwsh', { command }), /未执行/);
    assert.equal(h.run('pwsh', { command }, 'owner'), undefined);
    assert.match(h.run('pwsh', { command: `python AutoDL实验/tool/${script}.py` }, 'owner'), /无法确定/);
  }
});
test('单独帮助可看，--help 不能豁免后续命令，shell 写入受检查', async () => {
  const h = await fixture();
  assert.equal(h.run('pwsh', { command: 'python "AutoDL实验/实验分析/topics/a/run_stage2.py" --help' }), undefined);
  assert.match(h.run('pwsh', { command: 'python AutoDL实验/tool/exp_launch.py --help; Set-Content "AutoDL实验/实验分析/topics/a/STATUS.md" x' }), /未执行/);
  assert.match(h.run('pwsh', { command: 'python "AutoDL实验/实验分析/topics/a/run_stage2.py" --help --scope 37' }), /未执行/);
  assert.match(h.run('pwsh', { command: '"x" | Out-File "AutoDL实验/实验分析/topics/a/STATUS.md"' }), /未执行/);
});
test('独立安全停机不要求绑定，混合命令仍检查启动', async () => {
  const h = await fixture();
  assert.equal(h.run('pwsh', { command: 'shutdown /s /t 0' }), undefined);
  assert.equal(h.run('pwsh', { command: '& "<LOCAL_ROOT>/autodl.ps1" power_off M1机' }), undefined);
  assert.match(h.run('pwsh', { command: '& "<LOCAL_ROOT>/autodl.ps1" power_off M1机; python "AutoDL实验/实验分析/topics/a/run_stage2.py"' }), /未执行/);
});
test('缺库与坏库对明确专题操作拒绝，不新建库，不阻止普通维护', async () => {
  const h = await fixture(); await fs.writeFile(h.filename, 'broken');
  assert.match(h.run('write', { file_path: path.join(h.topicDir, 'STATUS.md') }), /检查不可用/);
  assert.equal(h.run('edit', { file_path: 'install/dsh-status-review/index.mjs' }), undefined);
  const other = path.join(h.root, 'empty'); await fs.mkdir(other);
  assert.match(check(other, 'owner', other, 'edit', { file_path: 'AutoDL实验/实验分析/topics/a/STATUS.md' }), /未执行/);
  assert.equal(await fs.stat(path.join(other, 'AutoDL实验/框架/state/topics.sqlite')).catch(() => null), null);
});
test('内联路径导入、SSH 中的启动与重定向不能省略绑定', async () => {
  const h = await fixture();
  assert.match(h.run('pwsh', { command: `python -c "import importlib.util; p='AutoDL实验/实验分析/topics/a/run_stage2.py'"` }), /未执行/);
  assert.match(h.run('pwsh', { command: 'ssh gpu "python AutoDL实验/tool/run_eval.py --exp exp-1"' }), /未执行/);
  assert.equal(h.run('pwsh', { command: 'ssh gpu "python AutoDL实验/tool/run_eval.py --exp exp-1"' }, 'owner'), undefined);
  assert.match(h.run('pwsh', { command: 'Get-Content x > AutoDL实验/实验分析/topics/a/STATUS.md' }), /未执行/);
  assert.match(h.run('pwsh', { command: 'Remove-Item AutoDL实验/实验分析/topics -Recurse' }, 'owner'), /b/);
  assert.equal(h.run('pwsh', { command: 'python AutoDL实验/tool/exp_launch.py --exp exp-1 --check-only' }), undefined);
});
test('登记的额外 worktree 与目录链接也检查', async () => {
  const h = await fixture();const extra=path.join(h.root,'additional-tree');await fs.mkdir(extra);
  h.sql(`CREATE TABLE topic_worktrees(path TEXT,topic_id TEXT,active INTEGER);`);
  const db=new DatabaseSync(h.filename);db.prepare('INSERT INTO topic_worktrees VALUES(?,?,1)').run(extra,'a');db.close();
  assert.match(h.run('write',{file_path:path.join(extra,'x.txt')}),/未执行/);
  const alias=path.join(h.root,'topic-alias');await fs.symlink(h.topicDir,alias,process.platform==='win32'?'junction':'dir');
  assert.match(h.run('write',{file_path:path.join(alias,'new/STATUS.md')}),/未执行/);
});
test('库损坏时专题目录内的独立读取和停机仍可用，混合启动仍拒绝', async () => {
  const h=await fixture();await fs.writeFile(h.filename,'broken database');
  const workdir=h.topicDir;
  assert.equal(h.run('pwsh',{workdir,command:'shutdown /s /t 0'}),undefined);
  assert.equal(h.run('pwsh',{workdir,command:'Get-Content STATUS.md'}),undefined);
  assert.equal(h.run('pwsh',{workdir,command:'autodl.ps1 power_off gpu'}),undefined);
  assert.match(h.run('pwsh',{workdir,command:'shutdown /s /t 0; python run_eval.py --exp exp-1'}),/未执行/);
});
const originalGitStatus = 'git status --short -- AutoDL实验/tool/ai_work.py AutoDL实验/tool/exp_launch.py AutoDL实验/tool/work_types.py AutoDL实验/tool/test_ai_work.py';
test('git status pathspec 中的启动文件名是只读数据，不要求专题绑定', async () => {
  const h = await fixture();
  assert.equal(h.run('pwsh', { command: originalGitStatus }), undefined);
  assert.equal(h.run('pwsh', { command: 'git.exe status --porcelain=1 -- "AutoDL实验/实验分析/topics/a/exp_launch.py"' }), undefined);
  assert.equal(h.run('pwsh', { command: 'git status --short -- "AutoDL实验/tool/exp_launch.py other.py"' }), undefined);
  await fs.writeFile(h.filename, 'broken database');
  assert.equal(h.run('pwsh', { command: originalGitStatus }), undefined);
  assert.equal(h.run('pwsh', { command: 'git status --short', workdir: h.topicDir }), undefined);
});
test('git status 不能豁免后续启动、写入、重定向、替换与 git 全局配置', async () => {
  const h = await fixture();
  for (const suffix of ['; python AutoDL实验/tool/exp_launch.py', '\npython AutoDL实验/tool/exp_launch.py', ' && python AutoDL实验/tool/exp_launch.py', ' | Set-Content AutoDL实验/实验分析/topics/a/STATUS.md']) {
    assert.match(h.run('pwsh', { command: originalGitStatus + suffix }), /未执行|无法确定/);
  }
  for (const command of [
    'git status --short > AutoDL实验/实验分析/topics/a/STATUS.md',
    'git status --short -- "$(python AutoDL实验/实验分析/topics/a/exp_launch.py)"',
    'git -c core.fsmonitor=AutoDL实验/tool/exp_launch.py status --short',
    'git add -- AutoDL实验/实验分析/topics/a/exp_launch.py',
    'python AutoDL实验/tool/exp_launch.py',
  ]) assert.match(h.run('pwsh', { command }), /未执行|无法确定/);
});
test('引号中的分隔符不是新命令', () => {
  assert.deepEqual(shellClauses('python "a;b.py" --help; Get-Item x'), [['python', 'a;b.py', '--help'], ['Get-Item', 'x']]);
});
