// GENERATED-BY: DSH 子会话（专题方案作者续接）。
// LAST-EDIT: 2026-12-25 DSH 维护子会话。此前：新增专题作者存储、串行派工、停机墓碑与独立方案版本。
// PURPOSE: 一份快照原子绑定宿主 childId、作者预算和各工作流；不从旧方案猜专题。
// ORIGIN: 本目录 index.mjs 与 continuable.mjs 的 park/restore、禁止换人契约。
// CUMULATIVE-DELTA: 2026-12-25 在原设计事务内续接一次原作者确认，反馈不开放此入口。此前：设计与反馈共用作者事务；仅设计提交方案，失败只记作者轮次与停机状态。
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const hash = text => createHash('sha256').update(text).digest('hex');
const error = (code, message, extra) => Object.assign(new Error(message), { code, ...extra });
const count = n => Number.isSafeInteger(n) && n >= 0;
const text = v => typeof v === 'string' && v.trim() !== '';

export async function resolveBinding(config, agent) {
  if (config.resolveAuthorBinding === undefined) return null;
  const value = await config.resolveAuthorBinding(agent);
  if (value === null) return null;
  const { topic, generation, workspace } = value ?? {};
  if (!text(topic) || !text(workspace) || !path.isAbsolute(workspace) || !count(generation) || generation < 1) {
    throw error('PLAN_AUTHOR_BINDING_INVALID', '专题作者绑定不完整，拒绝退回普通工作流。');
  }
  return Object.freeze({ topic, generation, workspace });
}

// 排他创建覆盖多个插件实例。异常退出遗留的锁不能按时间猜测失效，须人工核验宿主。
async function acquire(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  try { await fs.writeFile(lock, String(process.pid), { flag: 'wx' }); }
  catch (cause) {
    if (cause.code !== 'EEXIST') throw cause;
    throw error('PLAN_AUTHOR_BUSY', '专题作者已有操作或上次异常退出，须待返回或核验宿主后解除锁。');
  }
  return () => fs.unlink(lock);
}

async function read(file) {
  let raw;
  try { raw = await fs.readFile(file, 'utf8'); }
  catch (cause) { if (cause.code === 'ENOENT') return; throw cause; }
  try { return JSON.parse(raw); }
  catch (cause) { throw error('PLAN_RESTORE_REQUIRED', '专题作者状态损坏，不新建身份。', { cause }); }
}

async function save(file, data) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), { flag: 'wx' });
    await fs.rename(tmp, file);
  } catch (cause) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw error('PLAN_AUTHOR_STATE_WRITE_FAILED', `专题作者状态写入失败：${cause.message}`, { cause });
  }
}

// 迁移保留旧文件；只能由专题入口收养原身份。只读索引不把历史正文投给无绑定会话。
export async function migratedWorkflows(stateDir, stateIndex) {
  if (stateIndex.size === 0) return new Set();
  const dir = path.join(stateDir, 'topic-authors');
  const names = await fs.readdir(dir).catch(cause => {
    if (cause.code === 'ENOENT') return [];
    throw cause;
  });
  const keys = new Set(), children = new Set();
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const row = await read(path.join(dir, name));
    if (!row?.migration) continue;
    if (!Array.isArray(row.migration.sources) || !text(row.parentSessionId) || !text(row.childId)) {
      throw error('PLAN_RESTORE_REQUIRED', '专题作者迁移索引损坏，无法安全挂载旧身份。');
    }
    children.add(row.childId);
    for (const source of row.migration.sources) {
      if (!text(source?.workflowId) || !text(source.childId)) throw error('PLAN_RESTORE_REQUIRED', '迁移来源缺少身份。');
      children.add(source.childId);
      keys.add(`${source.parentSessionId ?? row.parentSessionId}::${source.workflowId}`);
    }
  }
  for (const [key, row] of stateIndex) if (children.has(row.childId)) keys.add(key);
  return keys;
}

export function createTopicStore({ stateDir, pool, maxTurns, maxWorkflows, timeoutMs, routeFor, savedSessions, releaseSaved }) {
  const files = new Map();
  const active = new Set();
  const entryFor = key => pool.entries.get(key) ?? pool.durable.get(key);

  async function open({ binding, agent, exec, workflowId, agentOptions, check, existing = false, legacyFile }) {
    const { topic, workspace, generation } = binding;
    const parentSessionId = agent.session.id;
    const route = JSON.stringify(agentOptions);
    const key = JSON.stringify(['topic-author', workspace, topic]);
    const file = path.join(stateDir, 'topic-authors', `${hash(key)}.json`);
    const unlock = await acquire(file);
    try {
      const disk = await read(file);
      if (disk === undefined && [...files.values()].includes(file)) {
        throw error('PLAN_RESTORE_REQUIRED', '已知专题作者状态缺失，禁止重建身份。');
      }
      if (disk === undefined && legacyFile && await fs.lstat(legacyFile).catch(cause => {
        if (cause.code !== 'ENOENT') throw cause;
        return null;
      })) {
        throw error('PLAN_RESTORE_REQUIRED', '同父会话已有旧版方案记录，须先离线迁移到专题作者；禁止重建身份。');
      }
      const author = disk === undefined ? {
        schemaVersion: 1, topic, workspace, generation, parentSessionId, route,
        turns: 0, historyChars: 0, stopUnconfirmed: false, workflows: [],
      } : disk;
      const reject = message => { throw error('PLAN_RESTORE_REQUIRED', message, { childId: author?.childId }); };
      if (author?.schemaVersion !== 1 || author.topic !== topic || author.workspace !== workspace ||
          author.generation !== generation || author.parentSessionId !== parentSessionId ||
          !count(author.turns) || !count(author.historyChars) || !Array.isArray(author.workflows) ||
          typeof author.stopUnconfirmed !== 'boolean' || (disk !== undefined && !text(author.childId))) {
        reject('专题作者状态损坏、任期或父会话不符，禁止换人。');
      }
      if (author.stopUnconfirmed || pool.pendingStops.has(key)) {
        throw error('PLAN_AUTHOR_UNCONFIRMED_STOP', '专题作者上次停止未确认，不支持自动解除；须由宿主核验。');
      }
      if (author.route !== route) reject('专题作者模型路由已变化，禁止更换身份。');
      const records = new Map();
      for (const row of author.workflows) {
        if (!text(row?.workflowId) || records.has(row.workflowId) || row.childId !== author.childId ||
            row.parentSessionId !== parentSessionId || !count(row.revision) || !row.revision ||
            row.version !== `v${row.revision}` || !text(row.plan_text) || hash(row.plan_text) !== row.plan_sha256) {
          reject('专题方案记录与作者、版本或正文摘要不一致。');
        }
        records.set(row.workflowId, row);
      }
      const record = records.get(workflowId);
      if (!record && existing) throw error('PLAN_AUTHOR_WORKFLOW_REQUIRED', '反馈必须指向当前专题已有方案工作流。');
      if (!record && records.size >= maxWorkflows) throw error('PLAN_AUTHOR_WORKFLOW_LIMIT', '专题方案工作流数量已达上限。');
      if (disk && !entryFor(key)) {
        const result = pool.restore(key, author);
        if (!result.restored) reject(`专题作者恢复失败：${result.reason}`);
      }
      const entry = entryFor(key);
      if (entry?.id !== author.childId || (entry && (entry.route !== route || entry.turns !== author.turns))) {
        reject('专题作者身份、路由或轮次与续接池不一致。');
      }
      if (disk) files.set(author.childId, file);
      await check();
      let running, result, started = false, closed = false, dirty = false;
      const persist = async () => {
        dirty = true;
        author.updatedAt = new Date().toISOString();
        await save(file, author);
        dirty = false;
        files.set(author.childId, file);
      };
      const verify = async () => {
        await check();
        if (JSON.stringify(routeFor(agent)) !== route) throw error('PLAN_AUTHOR_ROUTE_MISMATCH', '执行期间模型路由已变化。');
      };
      const checkBudget = () => {
        if (author.turns >= maxTurns) throw error('PLAN_AUTHOR_TURN_LIMIT', `专题作者轮次已达上限 ${maxTurns}，更换工作流不能重置预算。`);
      };
      let confirmed = false;
      async function dispatch(prompt, remaining) {
        checkBudget();
        await verify();
        result = await pool.run({ parent: agent, key, prompt, signal: exec.signal, timeoutMs: remaining(), agentOptions,
          ...(author.childId ? { allowReplacement: false, requireExistingSessionId: author.childId } : {}),
          beforeTurn: ({ fresh, sessionId }) => {
            remaining();
            running = entryFor(key);
            if (fresh !== !author.childId || sessionId !== running?.id || (author.childId && sessionId !== author.childId)) reject('专题作者续接身份不一致。');
          },
        });
        if (result.sessionId !== running.id || result.turn !== author.turns + 1) reject('专题作者返回身份或轮次不符。');
        author.childId = result.sessionId;
        author.turns = result.turn;
        author.historyChars = running.historyChars;
        author.lastFailure = null;
        await verify();
        if (existing) await persist();
        return result;
      }
      active.add(file);
      return {
        record: record && structuredClone(record),
        turns: author.turns,
        migrationContext: !author.migration?.contextApplied && text(author.migration?.context) ? author.migration.context : '',
        checkBudget,
        get materialized() { return Boolean(running?.child || result); },
        async run(prompt) {
          if (closed || started) throw error('PLAN_AUTHOR_BUSY', '每次操作只能派工一次。');
          started = true;
          return dispatch(prompt, () => timeoutMs);
        },
        async confirmSyntax(first, prompt, remaining) {
          if (closed || existing || confirmed || !first || first !== result || !author.childId) {
            reject('局部改正必须续接本次设计的原作者，且只能一次。');
          }
          confirmed = true;
          return dispatch(prompt, remaining);
        },
        async commit(plan) {
          await verify();
          records.set(workflowId, plan);
          const prior = author.workflows, migration = author.migration;
          author.workflows = [...records.values()];
          if (migration && !migration.contextApplied) author.migration = { ...migration, contextApplied: true };
          try { await persist(); } catch (cause) {
            author.workflows = prior;
            author.migration = migration;
            throw cause;
          }
          return file;
        },
        async fail(cause) {
          if (!running) return;
          // 持有本轮精确条目，即使池已 retire，也不会误收同父并发的审计 child。
          if (!author.childId && !running.child && !pool.pendingStops.has(key)) return;
          author.childId ??= running.id;
          const events = running.child?.session?.ownEvents?.() ?? [];
          author.turns = Math.max(author.turns, running.turns, events.filter(e => e.type === 'turn/end').length);
          author.historyChars = Math.max(author.historyChars, running.historyChars);
          author.stopUnconfirmed ||= cause?.dispose === 'unconfirmed' || pool.pendingStops.has(key);
          author.lastFailure = { workflowId, code: cause?.code ?? 'PLAN_AUTHOR_FAILED', message: String(cause?.message ?? cause), at: new Date().toISOString() };
          await persist();
        },
        async close() {
          closed = true;
          active.delete(file);
          if (!dirty && !author.stopUnconfirmed && pool.pendingStops.has(key)) {
            author.stopUnconfirmed = true;
            await persist();
          }
          if (dirty) return; // 盘面未能证明最新身份/轮次，保留锁，禁止下次静默重建。
          if (result?.session) {
            savedSessions.set(result.session, { key, childId: result.sessionId, turns: result.turn });
            releaseSaved(result.session);
          }
          await unlock();
        },
      };
    } catch (cause) { await unlock(); throw cause; }
  }

  async function markStops(unconfirmed) {
    for (const childId of unconfirmed) {
      const file = files.get(childId);
      if (!file || active.has(file)) continue;
      const unlock = await acquire(file);
      const author = await read(file);
      if (author?.childId === childId) await save(file, { ...author, stopUnconfirmed: true });
      await unlock();
    }
  }
  return { open, markStops };
}
