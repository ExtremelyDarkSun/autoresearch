// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 17:16 +08:00)
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27 15:5x +08:00)。催审路径改用现状页安全读取上限，补 300 KB 级页面仍催审的接线回归。
// PREVIOUS-LAST-EDIT: session-<UUID> (DSH agent, 2026-11-26 15:38 +08:00)。链接级移除、present 快照提示与「被拦不算没发布」的接线回归。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-25 +08:00）。增加未改页面、失败后新原话及只读关注检查的接线回归。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-24 18:36 +08:00）。三次省字段不发布不自动重试，同身份显式重提恢复。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-22)。新增未绑定写入和交接后拒绝的工具接线回归。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21 19:46 +08:00)。跨代停止未确认、提示抑制与恢复的接线回归。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21)。原生续接接线、预算重建和历史read反例。
// PREVIOUS-LAST-EDIT: session-<redacted>（2026-11-21 11:05 +08:00）。绑定隔离与增量审阅修复。
// LAST-EDIT: DSH agent（2026-11-29 14:32 +08:00）。事件式提交的接线回归：相同已通过请求复用原回执与链接（不派scribe、不新建快照、force_full 不破例）、scribe 改页后用改后页面 key 命中、快照 source.md 被改后必须重派、相同失败不因摘要措辞/force_full/删证据重派而真实补证据可再审、scribe 改页后失败同参数重提不重派、热重载后从持久回执恢复（同 root 重新 apply；换主会话或改 source 不恢复）、取消与停止未确认不被去重抢先、轮末一次软提示、present 拒绝文案不催重交。三条「同输入立刻重提成功」的旧用例改成「先真实修复再提」，未削弱既有安全断言。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。新增「旧页未手改、只交 summary 增量」接线回归：提示必须带增量、并入后直接发布、回执无 ack 字段；既有改页留痕/无留痕/越界三条不放宽。此前关注检查固定身份接线回归：多轮同 childId、同批补写回核、超时/未确认停止后恢复、换代与双专题隔离。主补196000字符页面覆盖预算，并修复原有blocked-links断言的异步落盘竞态；不减弱断言。
// PURPOSE: 使用真实DSH工具schema与替身服务验证插件接线、隔离及发布约束。
// ORIGIN: none
// CUMULATIVE-DELTA: 2026-11-29（增量并入整页）：新增一条接线回归 —— 旧页未手改时 summary 作为增量投递、scribe 改页后直接发布、回执 summary 与 summarySha256 对得上且不新增 ack 字段。 此前：2026-11-28：关注检查改为同父会话+专题+任期固定同一 childId 的接线回归（旧实现按一次性检查）。此前：2026-11-27：催审（`agent/turn-stopping`）与提交用同一个现状页安全读取上限，补「300 KB 级页面照常催审且不算不可读」的回归。 此前： 2026-11-26：未审链接改在链接级移除（正文保留）；present 拒绝给出已审快照路径；只被拦过链接时不催审；被拦目标进 `blocked-links` 诊断。 此前： 2026-11-25：增加未改页面、失败后新原话及只读关注检查的接线回归。 此前： 2026-11-24 sources_read修复：三次省字段不发布不自动重试，同身份显式重提恢复。 此前：2026-11-22：新增未绑定写入和启动的拒绝、只读停机例外与交接即时失效的接线回归。2026-11-21：原生续接接线、预算重建和历史read反例。 四版。夹具支持 topics 缺失/不可读/恢复、inject 抛错、fiber.state 覆盖；新增 present 逐参数与挂载失败 fail-closed 断言。
//   二版。夹具补 roles/scribe.md（ROLE）；断言角色全文进了审阅 prompt；
//   新增「快照被改后 stream/present 都不再放行」的篡改反例。其余接线断言不变。
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply } from './index.mjs';
import { GUIDE, ROLE, topicPath, sha256 } from './core.mjs';
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ROLE_TEXT = '# 只读角色\n只做审阅，不改结论。\n';
/**
 * 建一个隔离夹具并跑 apply。
 * @param {'pass'|'reject'|'skip_read'|'changed'|'cancelled'} mode - 替身 scribe 的行为。
 * @param {{topics?: 'dir'|'missing'|'file', brokenRootAgent?: boolean, fiberState?: number}} [options] - 夹具变体。
 * @returns {Promise<object>} 夹具句柄。
 */
async function harness(mode = 'pass', options = {}) {
  await fs.mkdir(path.join(project, 'temp/status-review-tests'), { recursive: true });
  const root = await fs.mkdtemp(path.join(project, 'temp/status-review-tests/index-'));
  const topics = options.topics ?? 'dir';
  if (topics === 'dir') {
    const fixture = path.join(root, topicPath('fixture'));
    await fs.mkdir(path.dirname(fixture), { recursive: true });
    await fs.writeFile(fixture, '# 夹具\n');
  } else if (topics === 'file') {
    const blocked = path.join(root, 'AutoDL实验/实验分析/topics');
    await fs.mkdir(path.dirname(blocked), { recursive: true });
    await fs.writeFile(blocked, '不是目录，readdir 会 ENOTDIR\n');
  }
  for (const [relative, text] of [[GUIDE, '# 只读审阅\n'], [ROLE, ROLE_TEXT], ['evidence.txt', 'test-only\n'], ...(options.extraEvidence ? [['evidence2.txt', 'second-evidence\n']] : [])]) {
    await fs.mkdir(path.dirname(path.join(root, relative)), { recursive: true }); await fs.writeFile(path.join(root, relative), text);
  }
  await fs.mkdir(path.join(root,'AutoDL实验/框架/state'),{recursive:true});
  const dbFile=path.join(root,'AutoDL实验/框架/state/topics.sqlite');
  const db=new DatabaseSync(dbFile);
  db.exec(`CREATE TABLE topics(id TEXT PRIMARY KEY,status TEXT,generation INTEGER,leader_session_id TEXT,leader_generation INTEGER);
    CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at TEXT);`);
  if(options.bound !== false) { db.exec("INSERT INTO topics VALUES('fixture','active',1,'session-root-fixture',1); INSERT INTO topic_sessions VALUES('fixture','root-fixture',1,'open',NULL);"); }
  db.close();
  const setBinding=(enabled=true) => { const db=new DatabaseSync(dbFile); db.exec(enabled ? "UPDATE topics SET leader_session_id='root-fixture'; UPDATE topic_sessions SET status='open';" : "UPDATE topics SET leader_session_id=NULL; UPDATE topic_sessions SET status='closed';"); db.close(); };
  const handlers = new Map(); const definitions = new Map(); const guards = []; const steering = []; const prompts = []; let starts = 0;
  const scoped = { tools: { register(def) { definitions.set(def.name, def); }, guard(fn) { guards.push(fn); } }, systemPrompt: { section() {} } };
  const fiberState = options.fiberState;
  const makeInject = () => (_names, callback) => {
    callback(scoped);
    return { dispose: async () => {}, ...fiberState === undefined ? {} : { state: fiberState } };
  };
  const agent = { session: { id: 'root-fixture', header: { cwd: root }, ownEvents:()=>options.parentEvents??[] }, steer(message) { steering.push(message); }, ctx: { inject: makeInject() } };
  const brokenAgent = { session: { id: 'broken-root', header: { cwd: root } }, steer(message) { steering.push(message); }, ctx: { inject() { throw new Error('inject boom'); } } };
  const other = { session: { id: 'other', header: { cwd: root + '-clone' } }, ctx: { inject() { throw new Error('不可给其它项目注册'); } } };
  const child = { session: { id: 'child', header: { cwd: root, origin: 'subagent', delegationDepth: 1 } }, ctx: { inject() { throw new Error('不可给子会话注册'); } } };
  await fs.mkdir(root + '-clone');
  const roots = options.brokenRootAgent ? [agent, brokenAgent] : [agent];
  const ctx = {
    agents: { roots: () => roots, list: () => [...roots, other, child] },
    tools: { schemas: () => ['read', 'glob', 'grep'].map(name => ({ name })) },
    subagents: {
      registerProvider: () => () => {},
      async start(_name, request) {
        starts++;
        prompts.push(request.prompt[0].text);
        if(request.prompt[0].text.includes('本轮输入JSON：')) {
          // 超时/未确认夹具：模型调用永不返回，只有池超时与停止确认能结束这一轮。
          if(focusHold) return {id:'focus-fixture',localAgent:{session:{ownEvents:()=>[{type:'sandbox/mode',data:{mode:'read-only'}}]}},dispose:async()=>{},result:new Promise(()=>{})};
          const text=request.prompt[0].text;
          const input=JSON.parse(text.slice(text.lastIndexOf('本轮输入JSON：')+'本轮输入JSON：'.length));
          const prior=input.prior??{items:[]};
          // 同批复核必须引用已有关注 id，不能拿 null 另建一条。
          const decisions=input.messages.map(m=>{
            const known=(prior.items??[]).find(item=>(item.refs??[]).some(ref=>ref.message_id===m.id));
            return {message_ids:[m.id],kind:known?'supplement':'new',item_id:known?.id??null,
              summary:'逐题记录耗时，含失败题',quotes:[{message_id:m.id,quote:m.text}],
              page_quote:null,response_quote:null,missing:'第1.1节尚未记录逐题耗时。'};
          });
          const result={batch_id:input.batchId,status_sha256:input.status.sha256,reply_sha256:input.reply.sha256,decisions};
          return {id:'focus-fixture',localAgent:{session:{ownEvents:()=>[{type:'sandbox/mode',data:{mode:'read-only'}}]}},dispose:async()=>{},result:Promise.resolve({stopReason:'completed',output:[{type:'text',text:JSON.stringify(result)}]})};
        }
        const hash = /页面SHA256：([a-f0-9]+)/.exec(request.prompt[0].text)[1];
        const result = { verdict: mode.startsWith('reject') ? 'changes_requested' : 'pass', status_sha256: hash,
          sources_read: mode.includes('read_evidence2') ? ['evidence.txt', 'evidence2.txt'] : ['evidence.txt'], suggestions:[], issues: mode.startsWith('reject') ? [{id:'I1',category:'authenticity',location:'第1节',problem:'缺少来源。',evidence:'evidence.txt 第1行',change:'补来源指针。'}] : [] };
        if(mode==='missing_sources') delete result.sources_read;
        if(mode==='object_sources') result.sources_read=[{path:'evidence.txt'}];
        // 沙箱模式由池在 agent/created 里设置（本轮可写池 = workspace-write），夹具不再自己写死 read-only。
        const events = [];
        if (!mode.includes('skip_read')) {
          // 按磁盘当前内容读全 evidence.txt：证据被改写后必须读到新内容才算读完。
          const primary = (await fs.readFile(path.join(root, 'evidence.txt'), 'utf8')).replace(/\r\n/g, '\n').split('\n');
          events.push({ type: 'tool/call', data: { name: 'read', callId: 'read1', arguments: JSON.stringify({ file_path: 'evidence.txt' }) } },
            { type: 'tool/result', data: { message: { toolCallId: 'read1', content: [] }, meta: { path: path.join(root, 'evidence.txt'), offset: 1, totalLines: primary.length, lines: primary.map((line, index) => ({ number: index + 1, text: line })) } } });
        }
        // 读第二份证据（删证据/补证据场景需要真的读全，不能靠少交证据跳过核验）。
        if (mode.includes('read_evidence2')) {
          const text = await fs.readFile(path.join(root, 'evidence2.txt'), 'utf8');
          const all = text.replace(/\r\n/g, '\n').split('\n');
          events.push({ type: 'tool/call', data: { name: 'read', callId: 'read2', arguments: JSON.stringify({ file_path: 'evidence2.txt' }) } },
            { type: 'tool/result', data: { message: { toolCallId: 'read2', content: [] }, meta: { path: path.join(root, 'evidence2.txt'), offset: 1, totalLines: all.length, lines: all.map((line, index) => ({ number: index + 1, text: line })) } } });
        }
        // 读作业书（换版规则必须整份 read 才允许发布）。
        if (mode.includes('read_guide')) {
          const text = await fs.readFile(path.join(root, GUIDE), 'utf8');
          const all = text.replace(/\r\n/g, '\n').split('\n');
          events.push({ type: 'tool/call', data: { name: 'read', callId: 'read3', arguments: JSON.stringify({ file_path: GUIDE }) } },
            { type: 'tool/result', data: { message: { toolCallId: 'read3', content: [] }, meta: { path: path.join(root, GUIDE), offset: 1, totalLines: all.length, lines: all.map((line, index) => ({ number: index + 1, text: line })) } } });
        }
        if (mode === 'changed') await fs.appendFile(path.join(root, 'evidence.txt'), 'changed\n');
        // 2026-11-29：scribe 可写精简。三个新模式覆盖「改页并留痕 / 改页不留痕 / 越界改别的文件」。
        if (['edit_page', 'edit_page_no_edits', 'edit_sibling'].includes(mode)) {
          await fs.appendFile(path.join(root, topicPath('fixture')), '## 精简二\n同一读数压成一处。\n');
          if (mode === 'edit_sibling') await fs.writeFile(path.join(root, 'AutoDL实验/实验分析/topics/fixture/TOPIC.md'), '越界写\n');
          if (mode !== 'edit_page_no_edits') result.edits = [{ action: 'compress', location: '第2节', reason: '同一事实重复叙述', infoLoss: '不丢：读数与解释边界仍在第3节' }];
        }
        if (mode === 'cancelled') throw new Error('已取消');
        return { id: 'scribe-fixture', localAgent: { session: { ownEvents: () => events } }, dispose: async () => {},
          result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: JSON.stringify(result) }] }) };
      },
    },
    effect() {},
    on(name, fn) { const list = handlers.get(name) ?? []; list.push(fn); handlers.set(name, list); },
  };
  const children=new Map(),coldChildren=new Map(),drained=[];
  let focusHold=options.focusHold??false;
  ctx.agents.get=id=>children.get(id);
  const drive=async(child,content)=>{
    const assembly={tools:child.ctx.tools.schemas(child)};
    const visible=await child.localHandlers.get('system-prompt/assemble')(assembly,{},async()=>assembly);
    for(const fn of handlers.get('llm/stream')??[])fn({sessionId:child.id,tools:visible.tools},()=>[]);
    const run=await ctx.subagents.start('mock',{prompt:content});
    const result=await run.result;
    child.events.push(...run.localAgent.session.ownEvents(),{type:'step/start',data:{turn:child.turn++}},
      {type:'assistant/message',data:{message:{content:result.output}}},{type:'turn/end',data:{reason:{kind:'completed'}}});
  };
  ctx.subagents.startContinuable=async spec=>{
    const child={id:spec.childId,turn:1,events:[],ctx:{},session:{id:spec.childId}};
    child.session.ownEvents=()=>[...child.events];child.ctx.child=child;
    let toolAllow=['read','glob','grep'];
    child.ctx.tools={restrict({allow}){toolAllow=allow;},schemas:()=>toolAllow.map(name=>({name})),presentAs(){},guard(){}};
    child.localHandlers=new Map();child.ctx.on=(name,fn)=>{child.localHandlers.set(name,fn);};
    child.whenIdle=()=>child.work;
    children.set(spec.childId,child);
    for(const fn of handlers.get('agent/created')??[])await fn({agent:child});
    child.work=drive(child,spec.request.prompt);child.work.catch(()=>{});
    return {childId:spec.childId,messageId:'m1'};
  };
  ctx.subagents.sendMessage=async(_parent,id,content)=>{const child=children.get(id)??coldChildren.get(id);children.set(id,child);child.work=drive(child,content);child.work.catch(()=>{});return 'm2';};
  ctx.subagents.interrupt=()=>{};
  ctx.subagents.drainContinuableChildren=async(_parent,ids)=>{for(const id of ids){drained.push(id);coldChildren.set(id,children.get(id));children.delete(id);}};
  const continuationSdk={scope:{scopeOf:c=>c.child},sandboxPolicy:{setSandboxMode:(session,mode)=>children.get(session.id).events.push({type:'sandbox/mode',data:{mode}})},
    agent:{foldConsumedWork:events=>({end:events.findLast(e=>e.type==='turn/end')})},subagent:{finalAssistantOutput:events=>events.findLast(e=>e.type==='assistant/message')?.data.message.content}};
  const config = { projectRoot: root, ...(options.focusTimeoutMs === undefined ? {} : {focusTimeoutMs:options.focusTimeoutMs}) };
  await apply(ctx, config, {continuationSdk});
  /** 模拟宿主热重载：同一个 root、同一个父会话重新 apply。内存去重缓存会丢，只能靠持久回执恢复。 */
  const remount = async () => { await apply(ctx, config, {continuationSdk}); };
  const invoke = (override = {}) => definitions.get('submit_topic_report')?.execute({ topic: 'fixture', evidence_paths: ['evidence.txt'], summary: '仅测试。', force_full: false, ...override },
    { agent, signal: new AbortController().signal });
  const events = async () => {
    try {
      const text = await fs.readFile(path.join(root, 'temp/status_review_runtime/events.jsonl'), 'utf8');
      return text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  const loaded = async () => JSON.parse(await fs.readFile(path.join(root, 'temp/status_review_runtime/loaded.json'), 'utf8'));
  return { root, dbFile, setBinding, setMode:value=>{mode=value;}, childIds:()=>[...new Set([...children.keys(),...coldChildren.keys()])], drained, setFocusHold:value=>{focusHold=value;}, ctx, agent, brokenAgent, definitions, guards, handlers, steering, prompts, starts: () => starts, invoke, remount, events, loaded, topicFixture: path.join(root, topicPath('fixture')) };
}
async function collect(stream) { const chunks = []; for await (const chunk of stream) chunks.push(chunk); return chunks; }
async function* response(text) {
  yield { type: 'text-delta', index: 0, text };
  yield { type: 'block-end', index: 0, block: { type: 'text', text } };
  yield { type: 'finish', reason: { kind: 'stop' } };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const humanMessage=(id,text,seq)=>({type:'user/message',seq,time:Date.now(),data:{id,role:'user',source:{kind:'user'},content:[{type:'text',text}]}});
const assistantMessage=text=>({type:'assistant/message',data:{message:{role:'assistant',content:[{type:'text',text}]}}});
const FOCUS_MARKER='本轮输入JSON：';
/** 取每次关注检查实际投递的完整输入 JSON（不是从实现字符串推断结论）。 */
const focusInputs=h=>h.prompts.filter(p=>p.includes(FOCUS_MARKER)).map(p=>JSON.parse(p.slice(p.lastIndexOf(FOCUS_MARKER)+FOCUS_MARKER.length)));
test('页面完全未修改也派用户关注检查并具体提醒补写',async()=>{
  const parentEvents=[{type:'user/message',time:Date.now(),data:{id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'每道题耗时都要写，失败题也算。'}]}},{type:'assistant/message',data:{message:{content:[{type:'text',text:'还没写入。'}]}}}];
  const h=await harness('pass',{parentEvents});
  for(const fn of h.handlers.get('agent/turn-stopping'))await fn({agent:h.agent,signal:new AbortController().signal});
  assert.equal(h.starts(),1);assert.match(h.steering[0].content[0].text,/由scribe并入第1\.1节表格/);assert.match(h.steering[0].content[0].text,/不必先手补页/);assert.doesNotMatch(h.steering[0].content[0].text,/请亲自更新现状页/);assert.equal(h.steering.length,1,'已发关注提示时不叠加普通催审');
  assert.deepEqual(h.ctx.agents.get(h.childIds()[0]).ctx.tools.schemas(),[],'关注检查器不暴露任何工具');
  assert.equal((await h.events()).filter(e=>e.kind==='focus-checked').length,1);
  assert.equal((await h.loaded()).userFocusPolicy,'turn-stop-v1');
});
test('上次报告失败不屏蔽后来的真实用户补充，未绑定则不派关注检查',async()=>{
  const parentEvents=[];const h=await harness('reject',{parentEvents});await h.invoke();
  parentEvents.push({type:'user/message',time:Date.now(),data:{id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'还要写失败题耗时。'}]}},{type:'assistant/message',data:{message:{content:[{type:'text',text:'暂未更新。'}]}}});
  for(const fn of h.handlers.get('agent/turn-stopping'))await fn({agent:h.agent,signal:new AbortController().signal});
  assert.equal(h.starts(),2);assert.match(h.steering[0].content[0].text,/用户关注检查发现/);
  const unbound=await harness('pass',{bound:false,parentEvents});
  for(const fn of unbound.handlers.get('agent/turn-stopping'))await fn({agent:unbound.agent,signal:new AbortController().signal});
  assert.equal(unbound.starts(),0);assert.equal(unbound.steering.length,0);
});
test('关注未决不把已审快照误报未审，原发布授权仍按哈希有效',async()=>{
  const parentEvents=[];const h=await harness('pass',{parentEvents});const report=await h.invoke();
  const target=/\[查看本轮已审报告\]\(<(.+)>\)/.exec(report)[1];
  parentEvents.push({type:'user/message',time:Date.now(),data:{id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'还需要补逐题耗时。'}]}},{type:'assistant/message',data:{message:{content:[{type:'text',text:'待补充。'}]}}});
  for(const fn of h.handlers.get('agent/turn-stopping'))await fn({agent:h.agent,signal:new AbortController().signal});
  assert.match(h.steering[0].content[0].text,/用户关注检查发现/);
  assert.equal(h.guards[0]({agent:h.agent,name:'present',arguments:{files:[{path:target}]}}),undefined);
  assert.match(h.guards[0]({agent:h.agent,name:'present',arguments:{files:[{path:topicPath('fixture')}]}}),/未审/);
});
test('关注状态损坏后仍保留原页面变化催审，不会静默封死交付路径',async()=>{
  const parentEvents=[{type:'user/message',time:Date.now(),data:{id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'补充耗时。'}]}}];
  const h=await harness('pass',{parentEvents});
  const stateFile=path.join(h.root,'AutoDL实验/框架/state/status_review_focus/fixture/state.json');await fs.mkdir(path.dirname(stateFile),{recursive:true});await fs.writeFile(stateFile,'{坏JSON');
  for(const fn of h.handlers.get('agent/turn-stopping'))await fn({agent:h.agent,signal:new AbortController().signal});
  assert.match(h.steering[0].content[0].text,/检查未完成/);
  await fs.appendFile(h.topicFixture,'\n新增研究结果。');
  for(const fn of h.handlers.get('agent/turn-stopping'))await fn({agent:h.agent,signal:new AbortController().signal});
  assert.match(h.steering.at(-1).content[0].text,/本轮报告尚未发布/);assert.equal(h.starts(),0);
});
test('关注检查等待期间绑定库损坏，故障处理不再抛出未捕获异常',async()=>{
  const parentEvents=[{type:'user/message',time:Date.now(),data:{id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'补充耗时。'}]}}];
  const h=await harness('pass',{parentEvents}),start=h.ctx.subagents.start;
  h.ctx.subagents.start=async(...args)=>{const result=await start(...args);await fs.writeFile(h.dbFile,'broken-sqlite');return result;};
  for(const fn of h.handlers.get('agent/turn-stopping'))await assert.doesNotReject(fn({agent:h.agent,signal:new AbortController().signal}));
  assert.equal(h.steering.length,0,'负责人身份已不可验证时不继续给旧负责人提示');
  assert.ok((await h.events()).some(e=>e.kind==='binding-read-failed'));
});

// ── 关注检查固定身份：同父会话 + 专题 + 任期续接同一 childId ──────────────────
// 旧实现按一次性检查（maxTurns:1 会换人）；这里只看可观察接线：同一 childId、每轮完整输入、零工具。
test('多轮关注检查续接同一 childId：同批补写回核与新消息都不换人',async()=>{
  const parentEvents=[humanMessage('u1','每道题耗时都要写，失败题也算。',1)];
  const h=await harness('pass',{parentEvents});
  await fs.appendFile(h.topicFixture,'\n'+ '完整研究条件。'.repeat(28000));
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  await stop();
  assert.equal(h.starts(),1);
  const [id]=h.childIds();assert.equal(typeof id,'string');
  // 同批：主会话补写页面和回复后回核，仍是同一个检查器
  await fs.appendFile(h.topicFixture,'\n1.1 逐题耗时（含失败题）。\n');
  parentEvents.push(assistantMessage('已补逐题耗时。'));
  await stop();
  assert.equal(h.starts(),2);
  assert.deepEqual(h.childIds(),[id]);
  // 新用户消息：仍续同一 childId（检查器轮数预算只作诊断，不换人）
  parentEvents.push(humanMessage('u2','还要区分成功和失败题。',2),assistantMessage('已补区分。'));
  await stop();
  assert.equal(h.starts(),3);
  assert.deepEqual(h.childIds(),[id]);
  // 每轮投递的都是完整当前核对输入（当前页面全文 + 本批消息 + prior），不是增量差异
  const inputs=focusInputs(h);
  assert.equal(inputs.length,3);
  assert.ok(inputs[0].status.text.length>180000,'首轮完整页面就超过历史字符提示预算，后续仍必须续接');
  assert.deepEqual(inputs.map(input=>input.messages.map(message=>message.id)),[['u1'],['u1'],['u2']]);
  assert.match(inputs[1].status.text,/1\.1 逐题耗时/);
  assert.notEqual(inputs[0].status.sha256,inputs[1].status.sha256,'同批复核要看到补写后的新页面');
  assert.ok(inputs[1].prior.items.some(item=>item.refs.some(ref=>ref.message_id==='u1')),'同批复核要带上已有关注，不能假装第一次');
  // 关注检查器始终零工具
  assert.deepEqual(h.ctx.agents.get(id).ctx.tools.schemas(),[]);
});
test('关注检查相同输入不重复调用，也不新建检查器',async()=>{
  const h=await harness('pass',{parentEvents:[humanMessage('u1','逐题耗时。',1)]});
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  await stop();
  const calls=h.starts(),[id]=h.childIds();
  await stop();
  assert.equal(h.starts(),calls,'相同页面/回复/消息不得再调模型');
  assert.deepEqual(h.childIds(),[id]);
  assert.match(h.steering.at(-1).content[0].text,/尚未完成/);
});
test('关注检查超时：确认停止后才用同一 childId 恢复',async()=>{
  const h=await harness('pass',{parentEvents:[humanMessage('u1','逐题耗时。',1)],focusTimeoutMs:30});
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  h.setFocusHold(true);
  await stop();
  assert.equal(h.starts(),1);
  const [id]=h.childIds();
  assert.match(h.steering.at(-1).content[0].text,/检查未完成/);
  // 同一失败输入不自动重试；主会话补写后回核，确认停止后仍用同一个 childId
  h.setFocusHold(false);
  await fs.appendFile(h.topicFixture,'\n1.1 已补逐题耗时。\n');
  await stop();
  assert.equal(h.starts(),2);
  assert.deepEqual(h.childIds(),[id]);
  assert.deepEqual(h.ctx.agents.get(id).ctx.tools.schemas(),[]);
});
test('关注检查停止未确认：不换新身份，确认后才续同一 childId',async()=>{
  const h=await harness('pass',{parentEvents:[humanMessage('u1','逐题耗时。',1)],focusTimeoutMs:30});
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  const drain=h.ctx.subagents.drainContinuableChildren;
  h.ctx.subagents.drainContinuableChildren=async()=>{throw new Error('模拟停止未确认');};
  h.setFocusHold(true);
  await stop();
  assert.equal(h.starts(),1);
  const [id]=h.childIds();
  assert.match(h.steering.at(-1).content[0].text,/未确认/);
  // 变更输入后仍不得并发新建或换人；第二次失败沿用最终说明预算（不重复提示），以诊断证明拒绝原因
  await fs.appendFile(h.topicFixture,'\n先补一条。\n');
  await stop();
  assert.equal(h.starts(),1,'未确认停止时不得再启动新检查');
  assert.deepEqual(h.childIds(),[id]);
  const failed=(await h.events()).filter(entry=>entry.kind==='focus-failed');
  assert.equal(failed.length,2);
  assert.ok(failed[1].reason.includes(id),'第二次必须指向同一个未确认停止的身份');
  // 停止真正确认后，补写回核才续同一身份
  h.ctx.subagents.drainContinuableChildren=drain;
  h.setFocusHold(false);
  await fs.appendFile(h.topicFixture,'\n1.1 已补逐题耗时。\n');
  await stop();
  assert.equal(h.starts(),2);
  assert.deepEqual(h.childIds(),[id]);
});
test('关注检查按任期固定：同任期内同一 childId，换代先确认停止再换新身份',async()=>{
  const parentEvents=[humanMessage('u1','逐题耗时。',1)];
  const h=await harness('pass',{parentEvents});
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  await stop();
  const first=h.childIds()[0];
  // 同一父会话、同一专题，任期 1 → 2
  const db=new DatabaseSync(h.dbFile);
  db.exec("UPDATE topics SET generation=2,leader_generation=2; UPDATE topic_sessions SET status='closed'; INSERT INTO topic_sessions VALUES('fixture','root-fixture',2,'open',NULL);");
  db.close();
  parentEvents.push(humanMessage('u2','失败题也要算耗时。',2),assistantMessage('已补。'));
  await stop();
  const ids=h.childIds();
  assert.equal(ids.length,2,'换代后应是新检查器');
  assert.ok(ids.includes(first));
  assert.notEqual(ids.find(id=>id!==first),first);
  assert.equal(h.starts(),2);
  assert.ok(h.drained.includes(first),'旧任期的检查器必须先确认停止');
});
test('两个绑定专题各用独立检查器，互不复用也不互相换人',async()=>{
  const parentEvents=[humanMessage('u1','逐题耗时。',1)];
  const h=await harness('pass',{parentEvents});
  const db=new DatabaseSync(h.dbFile);
  db.exec("INSERT INTO topics VALUES('fixture2','active',1,'root-fixture',1); INSERT INTO topic_sessions VALUES('fixture2','root-fixture',1,'open',NULL);");
  db.close();
  const second=path.join(h.root,topicPath('fixture2'));
  await fs.mkdir(path.dirname(second),{recursive:true});await fs.writeFile(second,'# 第二个专题\n');
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  await stop();
  assert.equal(h.starts(),2);
  const ids=h.childIds();assert.equal(ids.length,2);
  assert.deepEqual(new Set(focusInputs(h).map(input=>input.topic)),new Set(['fixture','fixture2']));
  parentEvents.push(humanMessage('u2','还要区分成功失败。',2),assistantMessage('已补。'));
  await stop();
  assert.equal(h.starts(),4);
  assert.deepEqual(new Set(h.childIds()),new Set(ids));
});
test('增量来源格式失败不发布不重派身份；相同输入返回原失败，真实改写后才再审', async () => {
  const h=await harness();
  await h.invoke();
  const ids=h.childIds();
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  const before=(await fs.readdir(store)).sort();
  h.setMode('missing_sources');
  // 每一轮先真实改写页面正文（研究输入变化）才会重新派审；相同输入不再自动重提。
  for(let i=0;i<3;i++) {
    await fs.appendFile(h.topicFixture,`第${i+1}轮研究结果。\n`);
    await assert.rejects(h.invoke(),/缺少顶层sources_read/);
    assert.equal(h.starts(),i+2,'一次显式提交只调用一次，不自动重试');
    assert.deepEqual((await fs.readdir(store)).sort(),before,'失败不写新快照');
    assert.deepEqual(h.childIds(),ids,'同任期不换身份');
    assert.match(h.prompts.at(-1),/"sources_read"/);
    assert.doesNotMatch(h.prompts.at(-1),/待审页面全文|只有四类重大问题阻断通过/);
    // 相同输入重提：回原失败，不重派。
    await assert.rejects(h.invoke(),/本条与上次失败输入相同/);
    assert.equal(h.starts(),i+2,'相同失败输入不得再派scribe');
  }
  const failures=(await h.events()).filter(e=>e.kind==='review-failed');
  assert.equal(failures.length,3);
  assert.ok(failures.every(e=>e.code==='SCRIBE_RESULT_SCHEMA' && e.problem==='missing' && e.topic==='fixture'));
  h.setMode('pass');
  await fs.appendFile(h.topicFixture,'第4轮研究结果。\n');
  assert.match(await h.invoke(),/本轮已审报告/);
  assert.deepEqual(h.childIds(),ids);
});
test('缺少sources_read也不推造来源声明或写快照',async()=>{
  const h=await harness('missing_sources');
  await assert.rejects(h.invoke(),/缺少顶层sources_read/);
  assert.equal(h.starts(),1);
  const failures=(await h.events()).filter(e=>e.kind==='review-failed');
  assert.equal(failures[0].problem,'missing');
  await assert.rejects(fs.readdir(path.join(h.root,'AutoDL实验/框架/state/status_review')),/ENOENT/);
});
test('工具只挂目标项目根会话，子会话与相似路径项目不挂', async () => {
  const h = await harness(); assert.equal(h.definitions.size, 1);
  assert.deepEqual((await h.loaded()).mountedSessions, ['root-fixture']);
});
test('提交自动派一次scribe，只有实际read且通过才生成链接', async () => {
  const h = await harness(); const result = await h.invoke(); assert.equal(h.starts(), 1);
  assert.equal(h.prompts[0].includes(ROLE_TEXT), false, '不重复注入旧角色全文');
  assert.match(result, /查看本轮已审报告/); assert.match(result, /审阅会话：/);
  const target = /\[查看本轮已审报告\]\(<(.+)>\)/.exec(result)[1]; await fs.access(target);
  assert.equal(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }] } }), undefined);
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }, { path: topicPath('fixture') }] } }), /未审/);
});
test('快照被改过之后 stream 与 present 都不再放行（篡改反例）', async () => {
  const h = await harness(); const result = await h.invoke();
  const target = /\[查看本轮已审报告\]\(<(.+)>\)/.exec(result)[1];
  const hook = h.handlers.get('llm/stream').at(-1);
  const link = `已审报告：${target}`;
  const intact = await collect(hook({ sessionId: h.agent.session.id }, () => response(link)));
  assert.equal(intact.find(c => c.type === 'text-delta').text.includes(target), true, '未篡改时应原样放行');
  await fs.appendFile(target, '\n人工改过\n');
  const tampered = await collect(hook({ sessionId: h.agent.session.id }, () => response(link)));
  assert.equal(tampered.find(c => c.type === 'text-delta').text, '已审报告：〔未审链接已移除〕', '篡改后只销掉那条链接，正文保留');
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }] } }), /未审/);
});
test('present 的 description/嵌套参数里的未审链接也被拦', async () => {
  const h = await harness(); const result = await h.invoke();
  const target = /\[查看本轮已审报告\]\(<(.+)>\)/.exec(result)[1];
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }], description: `另见 ${topicPath('fixture')}` } }), /未审/);
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [], description: `见 ${topicPath('fixture')}` } }), /未审/);
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }], extra: { note: [{ text: `见 ${topicPath('fixture')}` }] } } }), /未审/);
});
test('present 的已审路径不因 JSON 转义而误拦', async () => {
  const h = await harness(); const result = await h.invoke();
  const target = /\[查看本轮已审报告\]\(<(.+)>\)/.exec(result)[1];
  assert.equal(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }], description: `本轮已审：${target}` } }), undefined);
  assert.equal(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }], meta: { note: target } } }), undefined);
});
test('topics 缺失（ENOENT）不阻塞挂载', async () => {
  const h = await harness('pass', { topics: 'missing' });
  assert.equal(h.definitions.size, 1);
  assert.deepEqual((await h.loaded()).mountedSessions, ['root-fixture']);
});
test('其它专题路径损坏不影响工具挂载', async () => {
 const h=await harness('pass',{topics:'file',bound:false}); assert.equal(h.definitions.size,1);
 const link=`[页](<${topicPath('fixture')}>)`;
 const chunks=await collect(h.handlers.get('llm/stream').at(-1)({sessionId:h.agent.session.id},()=>response(link)));
 assert.equal(chunks[0].text,link);
});
test('inject 抛错不毁会话创建，未绑定坏会话不拦其它专题', async () => {
  const h = await harness('pass', { brokenRootAgent: true });
  assert.equal(h.definitions.size, 1, '只有好会话挂工具');
  assert.deepEqual((await h.loaded()).mountedSessions.sort(), ['broken-root', 'root-fixture']);
  assert.equal((await h.events()).some(e => e.kind === 'mount-unavailable' && e.stage === 'inject' && e.session === 'broken-root'), true);
  const link = `[现状页](<${topicPath('fixture')}>)`;
  const chunks = await collect(h.handlers.get('llm/stream').at(-1)({ sessionId: 'broken-root' }, () => response(link)));
  assert.equal(chunks.find(c => c.type === 'text-delta').text, link);
});
test('fiber.state 非 ACTIVE 时记录 guard unavailable', async () => {
  const h = await harness('pass', { fiberState: 3 });
  assert.equal(h.definitions.size, 1, 'inject 回调已执行，工具已注册');
  await tick();
  const events = await h.events();
  assert.equal(events.some(e => e.kind === 'mount-unavailable' && e.stage === 'inject-state' && e.fiberState === 3), true);
});
test('审阅有问题返回意见但不发布', async () => {
  const h = await harness('reject'); const result = JSON.parse(await h.invoke()); assert.equal(result.published, false); assert.equal(result.issues.length, 1);
  await assert.rejects(fs.access(path.join(h.root, 'AutoDL实验/框架/state/status_review')));
});
test('只自称读过而无真实read证据必须失败', async () => {
  const h = await harness('skip_read'); await assert.rejects(h.invoke(), /未完整读到/);
});
test('证据变化和取消不得生成发布链接', async () => {
  for (const mode of ['changed', 'cancelled']) { const h = await harness(mode); await assert.rejects(h.invoke()); }
});
test('未审链接在显示前被销掉、正文保留，非目标会话保持原流', async () => {
  const h = await harness(); const hook = h.handlers.get('llm/stream').at(-1); const link = `结论先给你。[现状页](<${topicPath('fixture')}>)`;
  const chunks = await collect(hook({ sessionId: h.agent.session.id }, () => response(link)));
  assert.equal(chunks.find(c => c.type === 'text-delta').text, '结论先给你。〔未审链接已移除〕');
  // blocked-links 诊断异步写盘。等待目标记录，不把流结束误当日志已落盘。
  const deadline=Date.now()+1000;
  let blockedLogged=false;
  while(!blockedLogged&&Date.now()<deadline){
    blockedLogged=(await h.events()).some(e=>e.kind==='blocked-links'&&e.blocked?.[0]?.includes('STATUS.md'));
    if(!blockedLogged)await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.equal(blockedLogged,true,'被拦目标要进诊断日志');
  const foreign = await collect(hook({ sessionId: 'other' }, () => response(link)));
  assert.equal(foreign[0].text, link);
});
test('遗漏提交在结束hook补提示，不声称能撤回原消息', async () => {
  const h = await harness(); await fs.appendFile(h.topicFixture, '修改\n');
  await h.handlers.get('agent/turn-stopping')[0]({ agent: h.agent, signal: new AbortController().signal });
  assert.equal(h.steering.length, 1); assert.match(h.steering[0].content[0].text, /submit_topic_report/);
});
test('只有未审链接被拦、正文没变时不催审（2026-11-26 回归）', async () => {
  const h = await harness();
  const hook = h.handlers.get('llm/stream').at(-1);
  await collect(hook({ sessionId: h.agent.session.id }, () => response(`见 [页面](<${topicPath('fixture')}>)`)));
  await h.handlers.get('agent/turn-stopping')[0]({ agent: h.agent, signal: new AbortController().signal });
  assert.equal(h.steering.length, 0, '被拦链接不等于没发布，不再据此催审');
});
test('present 拒绝时说清本轮已审快照路径，而不是让人再交一次', async () => {
  const h = await harness();
  const result = await h.invoke();
  const target = /\[查看本轮已审报告\]\(<(.+)>\)/.exec(result)[1];
  const denied = h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: topicPath('fixture') }] } });
  assert.match(denied, /已审快照是/);
  assert.equal(denied.replaceAll('\\', '/').includes(target), true, '拒绝文案要给出刚发布、仍放行的快照路径');
  assert.match(h.guards[0]({ agent: h.agent, name: 'present', arguments: { files: [{ path: target }] } }) ?? '', /^$|undefined|已审/, '已审快照路径本身应放行');
});
test('工具不可用的会话不催提交，也不因 baseline 为空崩', async () => {
  const h = await harness('pass', { topics: 'file' });
  await h.handlers.get('agent/turn-stopping')[0]({ agent: h.agent, signal: new AbortController().signal });
  assert.equal(h.steering.length, 0);
});
test('结束时的安全取消不等审阅', async () => {
  const h = await harness(); const controller = new AbortController(); controller.abort();
  await h.handlers.get('agent/turn-stopping')[0]({ agent: h.agent, signal: controller.signal }); assert.equal(h.steering.length, 0);
});
test('profileDir 只接受绝对路径（相对路径直接拒，不猜）', async () => {
  const ctx = { agents: { roots: () => [], list: () => [] }, subagents: { registerProvider: () => () => {} }, effect() {} };
  await assert.rejects(apply(ctx, { projectRoot: project, profileDir: './profiles/desktop' }), /profileDir必须是绝对路径/);
});

test('未绑定不催审、不拦流、不接管提交',async()=>{
 const h=await harness('pass',{bound:false}); await fs.appendFile(h.topicFixture,'别人修改\n');
 await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent}); assert.equal(h.steering.length,0);
 await assert.rejects(h.invoke(),/未有效绑定/); assert.equal(h.starts(),0);
 let advanced=false; async function* source(){yield {type:'text-delta',index:0,text:'即时'};advanced=true;yield {type:'finish',reason:{kind:'stop'}};}
 const stream=h.handlers.get('llm/stream').at(-1)({sessionId:h.agent.session.id},()=>source());
 await stream.next();assert.equal(advanced,false,'未绑定不等待后续输出');
});
test('绑定A不处理B变化或B链接，提交B拒绝',async()=>{
 const h=await harness();const b=path.join(h.root,topicPath('finetune'));await fs.mkdir(path.dirname(b),{recursive:true});await fs.writeFile(b,'别的会话改动');
 await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,0);
 await assert.rejects(h.invoke({topic:'finetune'}),/未有效绑定/);
 const link=`[B](<${topicPath('finetune')}>)`;
 const chunks=await collect(h.handlers.get('llm/stream').at(-1)({sessionId:h.agent.session.id},()=>response(link)));assert.equal(chunks[0].text,link);
 assert.equal(h.guards[0]({agent:h.agent,name:'present',arguments:{files:[{path:topicPath('finetune')}]}}),undefined);
});
test('交接释放后旧会话不催审、不提交',async()=>{
 const h=await harness();await fs.appendFile(h.topicFixture,'修改');h.setBinding(false);
 await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,0);await assert.rejects(h.invoke(),/未有效绑定/);
});
test('同内容再次提交与只改空白不重派，研究数字变化重派',async()=>{
 const h=await harness();await h.invoke();await h.invoke();assert.equal(h.starts(),1);
 await fs.appendFile(h.topicFixture,'\n  \n');await h.invoke();assert.equal(h.starts(),1);
 await fs.appendFile(h.topicFixture,'结果=2\n');await h.invoke();assert.equal(h.starts(),2);
});
test('只改文件头和空白不催审，真实措辞变化仍催审',async()=>{
 const h=await harness();await fs.writeFile(h.topicFixture,'<!-- header -->\n# 夹具  \n\n');await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,0);
 await fs.appendFile(h.topicFixture,'结果变了');await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,1);
});

test('同版本只催审一次，改正文后重新提醒',async()=>{
 const h=await harness();await fs.appendFile(h.topicFixture,'结果=2');const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});await stop();await stop();assert.equal(h.steering.length,1);await fs.appendFile(h.topicFixture,'结果=3');await stop();assert.equal(h.steering.length,2);
});
test('页面到 300 KB 级仍照常催审：催审与提交同一个现状页安全读取上限',async()=>{
 // 旧实现这里按 readProjectFile 默认 256 KiB 读页 ⇒ 抛 SOURCE_TOO_LARGE 被当成「页面不可读」吞掉 ⇒ 页面改了也不催审。
 const h=await harness();
 await fs.writeFile(h.topicFixture,'# 夹具\n'+'a'.repeat(300_000));
 const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
 await stop();
 assert.equal(h.steering.length,1,'大页面有正文变化时必须读得出来并催审');
 assert.equal((await h.events()).some(e=>e.kind==='binding-page-unreadable'),false,'300 KB 页面不是不可读');
 await fs.appendFile(h.topicFixture,'\n结果=2\n');
 await stop();
 assert.equal(h.steering.length,2,'大页面再次改正文仍要催审');
});
test('未通过的相同提交返回已有意见，不重复派scribe',async()=>{
 const h=await harness('reject');await h.invoke();const next=JSON.parse(await h.invoke());assert.equal(h.starts(),1);assert.equal(next.published,false);assert.equal(next.reused,true);
});

test('真实审阅续接同一任期子会话，证据必须来自本轮read',async()=>{
 const h=await harness();await h.invoke();
 await fs.appendFile(h.topicFixture,'\n结果变更，仍是夹具。\n');await h.invoke({summary:'第二次夹具提交。'});
 const passed=(await h.events()).filter(e=>e.kind==='review-passed');assert.equal(passed.length,2);assert.equal(passed[0].reviewer,passed[1].reviewer);
 const original=h.ctx.subagents.start;
 h.ctx.subagents.start=async(...args)=>{const r=await original(...args);return {...r,localAgent:{session:{ownEvents:()=>[]}}};};
 await fs.appendFile(path.join(h.root,'evidence.txt'),'新证据\n');
 await assert.rejects(h.invoke({summary:'新证据却未在本轮读取。'}),/未完整读到/);
});
test('第九次真实审阅仍用原身份与差异消息，复用结果不占轮数',async()=>{
 const h=await harness();
 for(let i=1;i<=9;i++)await h.invoke({summary:'第'+i+'次夹具摘要。'});
 const passed=(await h.events()).filter(e=>e.kind==='review-passed');assert.equal(passed.length,9);
 assert.equal(passed[0].reviewer,passed[7].reviewer);assert.equal(passed[7].reviewer,passed[8].reviewer);
 assert.match(h.prompts[8],/审阅模式：delta/);assert.equal(h.starts(),9);
 await h.invoke({summary:'第9次夹具摘要。'});assert.equal(h.starts(),9);
});

test('拒绝也是下次差异基准，但不授予发布授权',async()=>{
 const h=await harness('reject');await h.invoke();
 await fs.appendFile(h.topicFixture,'\n已补来源。\n');h.setMode('pass');await h.invoke();
 assert.match(h.prompts[1],/审阅模式：delta/);assert.match(h.prompts[1],/上次结论：changes_requested/);
 assert.match(h.prompts[1],/\+已补来源/);assert.doesNotMatch(h.prompts[1],/只有四类重大问题阻断通过|主agent写页并作研究决定/);
 const ev=await h.events();assert.equal(ev.find(e=>e.kind==='review-rejected').reviewer,ev.find(e=>e.kind==='review-passed').reviewer);
});
test('拒绝后未变且已真读的证据无需重读',async()=>{
 const h=await harness('reject');await h.invoke();await fs.appendFile(h.topicFixture,'\n修订。\n');h.setMode('skip_read');
 assert.match(await h.invoke(),/查看本轮已审报告/);assert.match(h.prompts[1],/未变且已审证据：1 份/);
});
test('拒绝中未读的证据不能混入沿用缓存',async()=>{
 const h=await harness('reject_skip_read');await h.invoke();await fs.appendFile(h.topicFixture,'\n修订。\n');h.setMode('skip_read');
 await assert.rejects(h.invoke(),/未完整读到/);assert.match(h.prompts[1],/本次必读直接证据/);
 // 同一失败输入再提：回原失败、不重派（scribe 这次读没读不算输入变化）。
 await assert.rejects(h.invoke(),/本条与上次失败输入相同/);assert.equal(h.starts(),2);
 // 真实改写页面后才允许再审。
 await fs.appendFile(h.topicFixture,'\n再修订一次。\n');h.setMode('pass');assert.match(await h.invoke(),/查看本轮已审报告/);
});
test('首次任务已投递但失败后续接原身份，只给差异而不重发bootstrap',async()=>{
 const h=await harness('cancelled');await assert.rejects(h.invoke(),/已取消/);const ids=h.childIds();assert.equal(ids.length,1);
 // 同输入重提：回原失败，不重派（取消也是失败输入的一部分）。
 await assert.rejects(h.invoke(),/本条与上次失败输入相同/);assert.equal(h.starts(),1);
 // 真实改写页面后才允许再审，仍续同一身份。
 await fs.appendFile(h.topicFixture,'\n真实修订。\n');h.setMode('pass');assert.match(await h.invoke(),/查看本轮已审报告/);assert.deepEqual(h.childIds(),ids);
 assert.match(h.prompts[0],/审阅模式：full/);assert.match(h.prompts[1],/审阅模式：delta/);assert.doesNotMatch(h.prompts[1],/只有四类重大问题阻断通过|主agent写页并作研究决定/);
});
test('拒绝或失败后结束钩子不自动催审，包括后续正文修订',async()=>{
 for(const mode of ['reject','skip_read','cancelled']){
  const h=await harness(mode);try{await h.invoke();}catch{}
  await fs.appendFile(h.topicFixture,'\n正文变化。\n');await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,0,mode);
 }
});
test('跨代停止未确认会阻断新身份，失败不催审，停止确认后可恢复',async()=>{
 const h=await harness();await h.invoke();const initial=h.childIds()[0];
 const originalDrain=h.ctx.subagents.drainContinuableChildren;
 h.ctx.subagents.drainContinuableChildren=async()=>{throw new Error('模拟停止未确认');};
 const db=new DatabaseSync(h.dbFile);
 db.exec("UPDATE topics SET generation=2,leader_generation=2; UPDATE topic_sessions SET status='closed'; INSERT INTO topic_sessions VALUES('fixture','root-fixture',2,'open',NULL);");db.close();
 await assert.rejects(h.invoke(),/尚未确认停止/);
 await h.handlers.get('agent/turn-stopping')[0]({agent:h.agent});assert.equal(h.steering.length,0);
 await assert.rejects(h.invoke(),/尚未确认停止/);assert.equal(h.starts(),1);assert.deepEqual(h.childIds(),[initial]);
 h.ctx.subagents.drainContinuableChildren=originalDrain;
 assert.match(await h.invoke(),/查看本轮已审报告/);assert.equal(h.starts(),2);assert.equal(h.childIds().length,2);
});
test('force_full和大幅修改只授权读全文，不重复首轮长指令',async()=>{
 const h=await harness();await h.invoke();await fs.appendFile(h.topicFixture,'大改正文。\n'.repeat(60));await h.invoke({force_full:true});
 assert.match(h.prompts[1],/审阅模式：delta/);assert.match(h.prompts[1],/可read当前页面全文/);assert.doesNotMatch(h.prompts[1],/只有四类重大问题阻断通过|主agent写页并作研究决定/);assert.equal(h.childIds().length,1);
});
test('未绑定会话的写入在执行前拒绝，读取与停机放行，不派审阅',async()=>{
  const h=await harness('pass',{bound:false}); const guard=h.guards[0];
  const call=(name,args)=>guard({agent:h.agent,name,arguments:args});
  assert.match(call('write',{file_path:h.topicFixture,content:'不得写入'}),/本次操作未执行/);
  assert.match(call('pwsh',{command:'python AutoDL实验/实验分析/topics/fixture/run_stage2.py'}),/本次操作未执行/);
  assert.equal(call('read',{file_path:h.topicFixture}),undefined);
  assert.equal(call('pwsh',{command:'shutdown /s /t 0'}),undefined);
  assert.equal(h.starts(),0); assert.equal(h.steering.length,0);
  assert.equal((await h.loaded()).operationBindingPolicy,'pre-execution-v1');
});
test('接手后可写，交接后同一个工具检查立即拒绝',async()=>{
  const h=await harness();const call=()=>h.guards[0]({agent:h.agent,name:'edit',arguments:{file_path:h.topicFixture}});
  assert.equal(call(),undefined);h.setBinding(false);assert.match(call(),/未执行/);h.setBinding(true);assert.equal(call(),undefined);
});
test('换版规则未实际读完时不可发布，重试仍要求读取，不能复用未发布pass',async()=>{
 const h=await harness();await h.invoke();await fs.appendFile(path.join(h.root,GUIDE),'\n规则变化。\n');
 await assert.rejects(h.invoke(),/未完整读到当前证据/);
 // 相同输入重提：回原失败，不重派；不会因为「换版规则没读完」被摘要或 force_full 绕过。
 await assert.rejects(h.invoke({force_full:true,summary:'换个措辞。'}),/本条与上次失败输入相同/);
 assert.equal(h.starts(),2);
 // 真实改写页面正文（研究输入变化）后才允许再审；这次 scribe 读全作业书，规则读取要求仍生效。
 await fs.appendFile(h.topicFixture,'\n按新规则补了来源。\n');h.setMode('read_guide');
 assert.match(await h.invoke(),/查看本轮已审报告/);
 assert.equal(h.starts(),3);assert.match(h.prompts[2],/规则来源已换版，本轮必须整份read/);assert.equal(h.childIds().length,1);
});

// ── 2026-11-29：scribe 从只读改为「可写精简」，改完即发布、不需要二次提交或验收 ────────────
test('scribe 直接精简页面：用改后字节发布，回执与诊断都留痕',async()=>{
  const h=await harness('edit_page');const report=await h.invoke();
  const target=/\[查看本轮已审报告\]\(<(.+)>\)/.exec(report)[1];
  assert.match(report,/scribe 已直接精简页面/);
  assert.match(report,/无需二次提交或验收/);
  assert.match(report,/页面改动：删 \d+ 行 \/ 增 \d+ 行/);
  assert.match(h.prompts[0],/主agent可能只交本轮增量/,'旧页未手改也必须按增量整页');
  const dir=path.dirname(target);
  const receipt=JSON.parse(await fs.readFile(path.join(dir,'receipt.json'),'utf8'));
  assert.equal(receipt.edits.reported.length,1,'改动留痕必须进回执');
  assert.equal(receipt.edits.reported[0].action,'compress');
  assert.notEqual(receipt.reviewedStatusSha256,receipt.sourceSha256,'审阅版本与发布版本应不同');
  assert.equal(receipt.sourceSha256,sha256(await fs.readFile(h.topicFixture)),'发布版本必须是改后的页面');
  assert.match(await fs.readFile(path.join(dir,'STATUS.md'),'utf8'),/精简二/,'快照必须是精简后的内容');
  assert.ok((await h.events()).some(event=>event.kind==='scribe-edited'),'改动要落诊断');
});
test('旧页未手改、只交 summary 增量：并入后直接发布，不要求二次提交',async()=>{
  const increment='本轮新增：通过 3 题；判据是单题通过；下一步复核失败题；未决：样本量。';
  const h=await harness('edit_page');const report=await h.invoke({summary:increment});
  const target=/\[查看本轮已审报告\]\(<(.+)>\)/.exec(report)[1];
  assert.match(h.prompts[0],/本轮新增：通过 3 题/,'summary 必须作为增量投递给scribe');
  assert.match(h.prompts[0],/先把本轮增量并入对应节|本轮增量必须并入整页/);
  assert.match(report,new RegExp(increment.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  const receipt=JSON.parse(await fs.readFile(path.join(path.dirname(target),'receipt.json'),'utf8'));
  assert.equal(receipt.summary,increment);
  assert.equal(receipt.summarySha256,sha256(increment));
  assert.equal(Object.hasOwn(receipt,'ack'),false,'不新增作者验收字段');
  assert.equal((await h.events()).some(event=>event.kind==='published'),true);
});
test('scribe 改了页面却没有留痕则不发布',async()=>{
  const h=await harness('edit_page_no_edits');
  await assert.rejects(h.invoke(),/没有留下改动痕迹/);
  assert.equal((await h.events()).some(event=>event.kind==='published'),false);
});
test('scribe 动了专题目录内其它文件则不发布',async()=>{
  const h=await harness('edit_sibling');
  await assert.rejects(h.invoke(),/STATUS\.md 以外的文件：TOPIC\.md/);
  assert.equal((await h.events()).some(event=>event.kind==='published'),false);
});

// ── 2026-11-29：事件式提交 —— 相同已通过请求复用、相同失败不重提、轮末软提示 ────────────────
const reportLink = text => /\[查看本轮已审报告\]\(<(.+)>\)/.exec(text)[1];
test('完全相同的已通过请求复用原回执与链接：不派scribe、不新建快照，force_full 也不破例',async()=>{
  const h=await harness();const first=await h.invoke();
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  const before=(await fs.readdir(store)).sort();
  const again=await h.invoke();
  assert.equal(h.starts(),1,'相同已通过请求不得重派scribe');
  assert.deepEqual((await fs.readdir(store)).sort(),before,'不得新建UUID快照');
  assert.equal(reportLink(again),reportLink(first),'必须返回原链接');
  assert.match(again,/本次请求与该已审版本完全相同/);
  // force_full 只是开关，不是缓存失效：同一份已审内容不重新派审、不新建快照。
  const forced=await h.invoke({force_full:true});
  assert.equal(h.starts(),1);assert.deepEqual((await fs.readdir(store)).sort(),before);
  assert.equal(reportLink(forced),reportLink(first));
  assert.ok((await h.events()).filter(event=>event.kind==='approved-reused').length>=2);
});
test('scribe 改过页面后，重复请求用改后页面 key 命中同一回执',async()=>{
  const h=await harness('edit_page');const first=await h.invoke();
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  const before=(await fs.readdir(store)).sort();
  const again=await h.invoke();
  assert.equal(h.starts(),1,'改后页面就是已审版本，重复请求不得再派scribe');
  assert.deepEqual((await fs.readdir(store)).sort(),before);
  assert.equal(reportLink(again),reportLink(first));
});
test('快照的 source.md 被改过之后不再复用通过：必须真的重派审阅',async()=>{
  const h=await harness();const first=await h.invoke();
  const target=reportLink(first);const dir=path.dirname(target);
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  const before=(await fs.readdir(store)).sort();
  await fs.appendFile(path.join(dir,'source.md'),'\n人工改过原字节\n');
  const second=await h.invoke();
  assert.equal(h.starts(),2,'source 快照失效后必须重派审阅，不能靠 reuse 伪造 pass');
  assert.equal((await fs.readdir(store)).sort().length,before.length+1,'这次应有新的发布件');
  assert.notEqual(reportLink(second),target);
});
test('相同失败不自动重提：改摘要措辞、切 force_full、删证据都不重派；真实补证据才再审',async()=>{
  const evidence=['evidence.txt','evidence2.txt'];
  const h=await harness('skip_read',{extraEvidence:true});
  await assert.rejects(h.invoke({evidence_paths:evidence}),/没有读全本次必读证据|未完整读到/);
  assert.equal(h.starts(),1);
  for(const override of [{summary:'换个措辞。'},{force_full:true},{summary:'再换个说法。',force_full:true}]){
    await assert.rejects(h.invoke({evidence_paths:evidence,...override}),/本条与上次失败输入相同/);
    assert.equal(h.starts(),1,'改摘要/切 force_full 不得重派scribe');
  }
  // 删证据也不能绕过：欠读证据仍待核，仍是同一个失败。
  await assert.rejects(h.invoke({evidence_paths:['evidence.txt']}),/本条与上次失败输入相同/);
  assert.equal(h.starts(),1,'删证据不得绕过上次失败');
  // 真实补证据（内容变化）后才允许再审。
  await fs.appendFile(path.join(h.root,'evidence2.txt'),'repaired line\n');
  h.setMode('pass_read_evidence2');
  assert.match(await h.invoke({evidence_paths:evidence}),/查看本轮已审报告/);
  assert.equal(h.starts(),2,'真实修复后才重派');
});
test('scribe 改页后才失败：同参数重提不重派，真实修证据后才再审，未审改后页不进发布件',async()=>{
  const evidence=['evidence.txt','evidence2.txt'];
  const h=await harness('edit_page_no_edits',{extraEvidence:true});
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  await assert.rejects(h.invoke({evidence_paths:evidence}),/没有读全本次必读证据|没有留下改动痕迹/);
  assert.equal(h.starts(),1);
  assert.equal((await fs.readdir(store).catch(()=>[])).length,0,'未通过审阅的改后页不能当已发布');
  // scribe 自己改过页面：同参数重提仍必须回原失败，不能再派一次审阅。
  await assert.rejects(h.invoke({evidence_paths:evidence}),/本条与上次失败输入相同/);
  assert.equal(h.starts(),1);
  await fs.appendFile(path.join(h.root,'evidence.txt'),'result=2\n');
  h.setMode('pass_read_evidence2');
  assert.match(await h.invoke({evidence_paths:evidence}),/查看本轮已审报告/);
  assert.equal(h.starts(),2,'真实修证据后才允许再审');
});
test('已有失败缓存时取消与停止未确认仍先阻断，不被去重提前返回',async()=>{
  const h=await harness('skip_read');await assert.rejects(h.invoke(),/未完整读到/);
  const aborted=new AbortController();aborted.abort();
  await assert.rejects(h.definitions.get('submit_topic_report').execute({topic:'fixture',evidence_paths:['evidence.txt'],summary:'仅测试。',force_full:false},{agent:h.agent,signal:aborted.signal}),/取消|abort|中断/i);
  h.ctx.subagents.drainContinuableChildren=async()=>{throw new Error('模拟停止未确认');};
  const db=new DatabaseSync(h.dbFile);
  db.exec("UPDATE topics SET generation=2,leader_generation=2; UPDATE topic_sessions SET status='closed'; INSERT INTO topic_sessions VALUES('fixture','root-fixture',2,'open',NULL);");db.close();
  const error=await h.invoke().then(()=>null,value=>value);
  assert.match(String(error?.message??error),/尚未确认停止/,'停止未确认必须在去重之前抛出');
  assert.equal(error?.code===undefined||error.code!=='REVIEW_FAILURE_CACHED',true);
});
test('轮末正文变化只给一次软提示：要求先判断实质变化、可沿用旧快照，不命令必须提交',async()=>{
  const h=await harness();
  const stop=()=>h.handlers.get('agent/turn-stopping')[0]({agent:h.agent,signal:new AbortController().signal});
  // 多 goal / 多轮但正文没变：不催
  for(let i=0;i<3;i++)await stop();
  assert.equal(h.steering.length,0,'正文没变不得催提交');
  // 只改文件头与空白：contentText 相同，不催
  await fs.writeFile(h.topicFixture,'<!-- header -->\n# 夹具  \n\n');
  await stop();assert.equal(h.steering.length,0);
  // 正文变化：一次软提示
  await fs.appendFile(h.topicFixture,'结果=3\n');await stop();
  assert.equal(h.steering.length,1);
  const text=h.steering[0].content[0].text;
  assert.match(text,/先判断是否出现实质变化/);
  assert.match(text,/沿用上次已审快照/);
  assert.match(text,/不必为排版、措辞或轮数提交/);
  assert.match(text,/真人明确要求报告/);
  assert.doesNotMatch(text,/必须提交/);
  for(let i=0;i<3;i++)await stop();
  assert.equal(h.steering.length,1,'同一正文版本只提示一次');
});
test('热重载后从持久回执恢复同一份已通过内容：不重派、链接相同；换主会话或改 source 都不恢复',async()=>{
  const h=await harness();const first=await h.invoke();const starts=h.starts();
  const store=path.join(h.root,'AutoDL实验/框架/state/status_review');
  const before=(await fs.readdir(store)).sort();
  await h.remount();
  const again=await h.invoke();
  assert.equal(h.starts(),starts,'热重载后不得重派scribe');
  assert.deepEqual((await fs.readdir(store)).sort(),before,'热重载后不得新建快照');
  assert.equal(reportLink(again),reportLink(first),'必须返回原回执里的链接');
  assert.ok((await h.events()).some(event=>event.kind==='approved-reused'),'恢复路径要留诊断');
  // 回执里的负责人不是本会话：不恢复，必须真审。
  const receiptFile=path.join(path.dirname(reportLink(first)),'receipt.json');
  const receipt=JSON.parse(await fs.readFile(receiptFile,'utf8'));
  await fs.writeFile(receiptFile,JSON.stringify({...receipt,ownerSession:'some-other-session'},null,2));
  await h.remount();
  assert.match(await h.invoke(),/查看本轮已审报告/);
  assert.equal(h.starts(),starts+1,'别的主会话的已审件不能拿来复用');
  // 原字节副本被改：不恢复，必须真审。
  const tampered=await harness();const t=await tampered.invoke();const tStarts=tampered.starts();
  await fs.appendFile(path.join(path.dirname(reportLink(t)),'source.md'),'\n人工改过\n');
  await tampered.remount();
  assert.match(await tampered.invoke(),/查看本轮已审报告/);
  assert.equal(tampered.starts(),tStarts+1,'source 快照被改后不能从回执恢复');
});
test('present 拒绝文案不催重交：已有快照优先返回，连页面改过也给出上次快照',async()=>{
  const h=await harness();const report=await h.invoke();
  const target=reportLink(report);
  const same=h.guards[0]({agent:h.agent,name:'present',arguments:{files:[{path:topicPath('fixture')}]}});
  assert.match(same,/已审快照是/);assert.ok(same.replaceAll('\\','/').includes(target));
  assert.match(same,/不必为此重新提交/);
  await fs.appendFile(h.topicFixture,'\n后续改动\n');
  const stale=h.guards[0]({agent:h.agent,name:'present',arguments:{files:[{path:topicPath('fixture')}]}});
  assert.match(stale,/已审快照是/);assert.ok(stale.replaceAll('\\','/').includes(target));
  assert.match(stale,/没有实质变化就直接沿用/);
  assert.doesNotMatch(stale,/请先调用/);
  const never=await harness();const none=never.guards[0]({agent:never.agent,name:'present',arguments:{files:[{path:topicPath('fixture')}]}});
  assert.match(none,/事件式/);assert.doesNotMatch(none,/必须/);
});

