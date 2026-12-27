// GENERATED-BY: DSH agent (2026-11-22)
// LAST-EDIT: 2026-12-18 接入显式 databasePath 与已配置的 boundTopics，便携工作区不再固定读旧 topics.sqlite。
// PURPOSE: 专题写入与可识别实验启动在执行前核对有效负责人。
// ORIGIN: binding.mjs 的当前负责人查询。
// CUMULATIVE-DELTA: 支持调用方显式传入 databasePath/boundTopics；缺省保持旧库路径兼容。只读与独立停机放行，不自动接手。
import path from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { boundTopics } from './binding.mjs';
const TOPICS = 'AutoDL实验/实验分析/topics';
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const LAUNCH = /(?:^|[\\/])(?:run_eval|exp_launch|launch_preflight)\.py$/i;
const READ = /^(?:get-content|get-item|get-childitem|select-string|test-path|get-filehash|resolve-path|read|glob|grep|cat|head|tail|ls|pwd|select-object|where-object|foreach-object|out-string|format-table|measure-object)$/i;
const STOP = /^(?:shutdown(?:\.exe)?|power_off|stop-process|taskkill(?:\.exe)?)$/i;
const norm = value => path.resolve(value).toLowerCase();
const inside = (base, target) => { const rel = path.relative(norm(base), norm(target)); return !rel || rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel); };
// 新文件也解析最近已存在的父目录，避免链接目录绕过或误判。
function canonical(value) {
  const tail = []; let current = path.resolve(value);
  while (!existsSync(current)) { const parent = path.dirname(current); if (parent === current) return path.resolve(value); tail.unshift(path.basename(current)); current = parent; }
  return path.join(realpathSync(current), ...tail);
}
function catalog(root, databasePath) {
  const file = databasePath === undefined ? path.join(root, 'AutoDL实验/框架/state/topics.sqlite') : path.resolve(databasePath);
  if (!existsSync(file)) return { topics: [], experiments: [] };
  if (!inside(realpathSync(root), realpathSync(file))) throw new Error('专题数据库位于项目外。');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const cols = db.prepare('PRAGMA table_info(topics)').all().map(row => row.name);
    const topics = db.prepare(`SELECT id,leader_session_id,status,${cols.includes('worktree') ? 'worktree' : 'NULL AS worktree'} FROM topics`).all();
    const hasExperiments = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='topic_experiments'").get();
    const experiments = hasExperiments ? db.prepare('SELECT exp_id,topic_id FROM topic_experiments WHERE active=1').all() : [];
    const hasWorktrees = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='topic_worktrees'").get();
    if (hasWorktrees) for (const row of db.prepare('SELECT path,topic_id FROM topic_worktrees WHERE active=1').all()) {
      topics.push({ id: row.topic_id, worktree: row.path });
    }
    return { topics, experiments };
  } finally { db.close(); }
}
function targetTopics(root, cwd, candidate, rows, ancestors = false) {
  if (typeof candidate !== 'string' || !candidate || candidate.includes('\n')) return [];
  const full = path.resolve(cwd, candidate.replaceAll('\\', path.sep));
  const real = canonical(full);
  const result = new Set();
  // 同时检查原路径与真实路径，不能从专题目录链接出去免除责任。
  for (const location of [full, real]) {
    if (ancestors && inside(location, path.join(root, TOPICS))) {
      for (const row of rows) result.add(row.id);
      if (!rows.length) result.add('unregistered-topics');
    }
    const relative = path.relative(path.join(root, TOPICS), location);
    if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
      const topic = relative.split(path.sep)[0];
      if (ID.test(topic)) result.add(rows.find(row => row.id.toLowerCase() === topic.toLowerCase())?.id || topic);
    }
    for (const row of rows) if (row.worktree && inside(canonical(path.resolve(root, row.worktree)), location)) result.add(row.id);
  }
  return [...result];
}
// 只分析显式工具参数。分隔符只在引号外切分，防止 --help 跨命令放行写入。
export function shellClauses(text) {
  const clauses = []; let tokens = [], token = '', quote = null;
  const flush = () => { if (token) tokens.push(token); token = ''; };
  const clause = () => { flush(); if (tokens.length) clauses.push(tokens); tokens = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) { if (text[i + 1] === quote) { token += ch; i++; } else quote = null; }
      else token += ch;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch) && ch !== '\n' && ch !== '\r') flush();
    else if (ch === ';' || ch === '\n' || ch === '\r' || ch === '|' || ch === '&') clause();
    else token += ch;
  }
  clause(); return clauses;
}
// git 只放行精确的 status 形状；不接受全局 -c/别名/其它子命令。
// -- 后是 pathspec 数据，即使命中启动脚本名也不是脚本执行。
function gitStatusReadOnly(tokens) {
  if (!/^(?:git|git\.exe)$/i.test(tokens[0]) || tokens[1] !== 'status') return false;
  if (tokens.some(t => /[$`<>(){}]/.test(t))) return false;
  let paths = false;
  for (const token of tokens.slice(2)) {
    if (paths) continue;
    if (token === '--') { paths = true; continue; }
    if (!/^(?:--short|-s|--branch|-b|--porcelain(?:=[12])?|--untracked-files(?:=(?:no|normal|all))?)$/.test(token)) return false;
  }
  return true;
}
function flag(tokens, name) {
  const i = tokens.findIndex(t => t === name || t.startsWith(name + '='));
  return i < 0 ? null : tokens[i].startsWith(name + '=') ? tokens[i].slice(name.length + 1) : tokens[i + 1];
}
function classify(root, cwd, name, args, rows, experiments) {
  const found = new Set(); let launch = false, unknownLaunch = false;
  if (name === 'write' || name === 'edit') {
    for (const topic of targetTopics(root, cwd, args.file_path, rows)) found.add(topic);
  } else if (name === 'pwsh') {
    const shellCwd = path.resolve(cwd, args.workdir || '.');
    for (const outerTokens of shellClauses(args.command || '')) {
      // SSH / python -c 的引用字符串也可能包含启动命令。
      const tokens = outerTokens.flatMap(token => /(?:run_eval|exp_launch|launch_preflight)\.py\s/.test(token) ? shellClauses(token).flat() : [token]);
      const first = path.basename(tokens[0]).toLowerCase();
      // 仅放行独立可识别的停机调用，不用整条命令中的 stop 字样豁免其它操作。
      if (STOP.test(first) || /autodl\.ps1$/i.test(first) && tokens[1] === 'power_off') continue;
      if (gitStatusReadOnly(tokens)) continue;
      if (READ.test(first) && !tokens.some(t => /(?:^|\d)>{1,2}/.test(t) || /\$\(|`/.test(t))) continue;
      const scripts = tokens.filter(t => /\.(?:py|ps1|sh)$/i.test(t));
      const python = /^(?:python(?:\d+(?:\.\d+)*)?(?:\.exe)?|py(?:\.exe)?)$/i.test(first);
      const helpOnly = python && scripts.length === 1 && tokens.slice(tokens.indexOf(scripts[0]) + 1).length === 1 && ['--help', '-h'].includes(tokens.at(-1));
      if (helpOnly) continue;
      const checkAt = tokens.indexOf('--check-only'), separatorAt = tokens.indexOf('--');
      if (python && scripts.length === 1 && /(?:^|[\\/])exp_launch\.py$/i.test(scripts[0]) && checkAt > tokens.indexOf(scripts[0]) && (separatorAt < 0 || checkAt < separatorAt) && !tokens.some(t => /(?:^|\d)>{1,2}/.test(t))) continue;
      const ancestors = /^(?:remove-item|move-item|copy-item|rm|rmdir|mv|cp)$/i.test(first);
      for (const token of tokens) {
        for (const topic of targetTopics(root, shellCwd, token, rows, ancestors)) found.add(topic);
        for (const match of token.replaceAll('\\', '/').matchAll(/AutoDL实验\/实验分析\/topics\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,95})(?=\/|[\s'"),]|$)/g)) found.add(match[1]);
      }
      if (scripts.some(s => LAUNCH.test(s))) {
        launch = true;
        const explicit = flag(tokens, '--topic');
        const exp = flag(tokens, '--exp') || flag(tokens, '--exp-id');
        const owners = experiments.filter(row => row.exp_id === exp).map(row => row.topic_id);
        if (explicit && ID.test(explicit)) found.add(explicit);
        for (const topic of owners) found.add(topic);
        // 不拿会话已有的其它专题来猜实验归属。
        if (!explicit && !owners.length) unknownLaunch = true;
      }
    }
  }
  return { topics: [...new Set([...found].map(id => rows.find(row => row.id.toLowerCase() === id.toLowerCase())?.id || id))], launch, unknownLaunch };
}
/** 返回拒绝原因，undefined 表示允许。每次重新查询，不缓存负责人。 */
export function checkTopicOperation(root, sessionId, cwd, name, args = {}, options = {}) {
  if (!['write', 'edit', 'pwsh'].includes(name)) return;
  const databasePath = options?.databasePath;
  if (name === 'pwsh') {
    const clauses = shellClauses(args.command || '');
    const independentSafe = clauses.length && clauses.every(tokens => {
      if (tokens.some(t => /(?:^|\d)>{1,2}|\$\(|`|[{}]/.test(t))) return false;
      const first = path.basename(tokens[0]).toLowerCase();
      return gitStatusReadOnly(tokens) || STOP.test(first) || /autodl\.ps1$/i.test(first) && tokens[1] === 'power_off' || READ.test(first);
    });
    if (independentSafe) return;
  }
  try {
    const data = catalog(root, databasePath);
    const operation = classify(root, cwd, name, args, data.topics, data.experiments);
    if (!operation.topics.length && !operation.launch) return;
    if (operation.unknownLaunch) return '专题绑定检查：无法确定本次实验归属。请先注册实验与专题的关联，再从启动入口重试。只读检查请使用 read、glob、grep。安全停机不等待绑定。';
    const readOwned = typeof options?.boundTopics === 'function' ? options.boundTopics : boundTopics;
    const owned = new Set(readOwned(root, sessionId).map(row => row.id));
    const missing = operation.topics.filter(topic => !owned.has(topic));
    if (!missing.length) return;
    const details = missing.map(topic => {
      const row = data.topics.find(row => row.id === topic);
      return `${topic}（${row?.leader_session_id ? '登记负责人：' + row.leader_session_id : '当前无有效负责人'}）`;
    }).join('、');
    const databaseLabel = databasePath === undefined
      ? 'AutoDL实验/框架/state/topics.sqlite'
      : path.relative(root, path.resolve(databasePath)).replaceAll('\\', '/');
    return `专题绑定检查：本次操作未执行。当前会话不是以下专题的有效负责人：${details}。请先执行 topic_cli.py --db ${databaseLabel} show --topic <专题>。按 TOPICS_RUNBOOK.md §3 完成必读和原生 goal 检查，再执行 claim 或有依据的 recover。不要自动接管其它会话的专题。绑定成功后重试。只读查看与安全停机不要求绑定。`;
  } catch (error) {
    // 库损坏不能影响普通文件维护，但明确专题目标与启动路径必须拒绝。
    const explicit = JSON.stringify(args).replaceAll('\\\\', '/').replaceAll('\\', '/');
    if (explicit.includes(TOPICS) || /(?:run_eval|exp_launch|launch_preflight)\.py/.test(explicit) || inside(path.join(root, TOPICS), cwd)) {
      return `专题绑定检查不可用，本次操作未执行：${error.message}。请先修复专题库。安全停机可单独执行。`;
    }
  }
}
