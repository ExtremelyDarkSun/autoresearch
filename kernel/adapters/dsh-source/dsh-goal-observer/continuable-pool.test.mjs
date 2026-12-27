// GENERATED-BY: session-<redacted> 主会话（2026-11-22 10:2x +08:00）
// LAST-EDIT: session-<UUID> 的子会话（DSH agent，2026-11-29 18:5x +08:00，research_recovery）。共 18 条新正反例：宿主双注册表 absence、旧 child 仍活、同 session 新实例、Session-only、弱信号不算停止、跨 key、幂等/probe 只读、heldStops 接线、精确活父在场时仍能重试停机，以及 5 条关闭竞态（恢复 await / beforeTurn / 调用方取消 / 复用 child 的 sendMessage 路径 / stopForReplace 的 drain 期间 dispose）。⛔ 未改既有 24 条语义，只新增。
// PREVIOUS-LAST-EDIT: session-<UUID> 的接管子会话（DSH agent，2026-11-27 17:1x +08:00）。第六批补三条：同 key 墓碑上的 run 抛 `UNCONFIRMED_STOP`（类型/旧 childId/0 次新 start）、`dispose()` 返回 `confirmed[{key,childId}]`（真实 drain 成功才算确认）、换代未确认也带同一类型。⛔ 未改既有 82 版用例语义，只新增。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 17:4x +08:00）。按独立复核 C2 补三条：busy 期间 park 的请求要在 abort 后让身份转 durable、re-arm 冷恢复仍同一 childId；同 key 并发仍拒绝；没有挂起请求的普通异常仍退休（不把失败当挂起）。改前件 archive/rootcause_20261127_0c6fc9d1_round2/。
// PREVIOUS-LAST-EDIT: session-<redacted>（子会话，2026-11-27）。新增两条根因回归：白名单外 schema 只记 unexpectedTools（不再令观察者崩）、allow 内缺工具与模型请求含禁工具仍硬错（执行面一点没放宽）。改前件 archive/rootcause_20261127_459de28f/。
// PREVIOUS-LAST-EDIT: session-<redacted> 主会话（2026-11-22 14:2x +08:00）。新增 park（挂起不释放）与 restore（盘面身份冷恢复；假宿主 sendMessage 模拟冷续接物化）用例。
// PURPOSE: 观察者专用池副本的收养/挂起/恢复选项、白名单核验口径与默认行为回归。
// ORIGIN: install/dsh-goal-observer/continuable.mjs 的 2026-11-22 二批改动 + 2026-11-27 白名单口径。
// CUMULATIVE-DELTA: 2026-11-29（research_recovery）：夹具补宿主双注册表（ctx.agents+sessions）、可选 strictAncestry、dropChild/loadSession；新增 14 条正反例（见 LAST-EDIT）—— 可证已停只有「双注册表都没有」或「精确活父真 interrupt+drain 成功」，弱信号一律不算。
// CUMULATIVE-DELTA-PREV: 2026-11-27（复核 C2）：⑦makeHarness 可注入工具声明；⑧白名单外 schema 记录不抛错、tool_catalog_* 视为宿主注入；⑨allow 缺 read 仍抛错、llm/stream 含禁工具仍抛错（执行权限未放宽）。此前：①adoptOnParentChange；②detachOnParentGone；③默认关闭；④预算与 reset；⑤park；⑥restore。
import {test} from 'node:test';import assert from 'node:assert/strict';
import {createContinuationPool} from './continuable.mjs';
const parentA={id:'A',session:{id:'A'}};const parentB={id:'B',session:{id:'B'}};
// 2026-11-27（复核 P1-2）：夹具按真实宿主契约建模 —— interrupt/drain 都要求「精确活祖先」
// （ctx.agents.get(caller.id) === caller，身份相等），否则抛 UNAUTHORIZED；releaseParent 模拟父会话释放。
// 2026-11-29（research_recovery）：补宿主的两份注册表 `ctx.agents` 与 `sessions`（判「还有没有活运行时」必须两份都成功查过），
// 以及可选的 strictAncestry（宿主还会核 activation.ancestry.has(parent) —— 同 session 换新实例时这条会拒），
// dropChild/loadSession 用来分别模拟「宿主已把 child 回收」与「Agent 没了但 Session 还在」。
function makeHarness(toolNames=[],sandboxMode='read-only',opts={}){
  const handlers=new Map();const children=new Map();const parents=new Map([['A',parentA],['B',parentB]]);const drained=[];const interrupted=[];const sent=[];const started=[];const cleared=[];
  const sessions=new Map();const ancestry=new Map();
  let cleanupIndex=0;
  const unauthorized=message=>Object.assign(new Error(message),{code:'UNAUTHORIZED'});
  const mkChild=id=>{
    const events=[{type:'sandbox/mode',data:{mode:sandboxMode}}];
    const hooks=new Map();
    const child={session:{id,ownEvents:()=>events},whenIdle:()=>Promise.resolve(),ctx:{tools:{schemas:()=>toolNames.map(name=>({name})),presentAs(){},restrict(){},guard(){}},on:(n,f)=>hooks.set(n,f)}};
    child.ctx.__self=child;
    return {child,hooks};
  };
  const ctx={
    on:(name,fn)=>{handlers.set(name,fn);const first=cleanupIndex++===0;return()=>{cleared.push(name);if(opts.throwFirstCleanup===true&&first)throw new Error('cleanup boom');};},
    get:name=>name==='sessions'?{get:id=>sessions.get(id)}:undefined,
    subagents:{
      startContinuable:async spec=>{started.push(spec.childId);const {child}=mkChild(spec.childId);children.set(spec.childId,child);sessions.set(spec.childId,{id:spec.childId});ancestry.set(spec.childId,spec.request.parent);
        await handlers.get('agent/created')({agent:child});
        if(opts.hangStart===true){await new Promise(()=>{});}
        await handlers.get('llm/stream')({sessionId:spec.childId,tools:[]}, async()=>({}));
        return {childId:spec.childId};},
      sendMessage:async(parent,id,content)=>{sent.push({parent:parent.session.id,id,content});
        // 2026-11-29（跨主会话接手）：按真实宿主建模 —— sendMessage 走同一条 lineage 闸，
        // 比的是 child 持久 header 的 parentSession **会话 id**（不是一个父对象），
        // 否则宿主抛 UNAUTHORIZED（`belongs to another parent session`）。
        // ⇒ 同一主会话换新 agent 实例仍合法；换成另一个主会话才被拒。
        if(children.has(id)&&(ancestry.get(id)?.id??ancestry.get(id))!==parent.id){
          throw Object.assign(new Error(`subagent "${id}" belongs to another parent session`),{code:'UNAUTHORIZED'});
        }
        // 模拟宿主冷续接：sendMessage 按需物化该 childId 的代理并补挂创建/模型钩子。
        if(!children.has(id)){const {child}=mkChild(id);children.set(id,child);sessions.set(id,{id});ancestry.set(id,parent);await handlers.get('agent/created')({agent:child});}
        await handlers.get('llm/stream')({sessionId:id,tools:[]}, async()=>({}));
        return 'm';},
      drainContinuableChildren:async(parent,ids)=>{
        if(ctx.agents.get(parent?.id)!==parent)throw unauthorized('selected child teardown requires the exact live parent agent');
        if(opts.strictAncestry===true&&![...ids].every(id=>ancestry.get(id)===parent))throw unauthorized('selected child teardown requires the exact live parent agent');
        drained.push({parent:parent.session.id,ids:[...ids]});},
      interrupt:(id,spec)=>{
        if(spec?.kind==='ancestor'&&ctx.agents.get(spec.agent?.id)!==spec.agent)throw unauthorized(`interrupting "${id}" requires the exact live ancestor agent`);
        if(opts.strictAncestry===true&&spec?.kind==='ancestor'&&ancestry.get(id)!==spec.agent)throw unauthorized(`interrupting "${id}" is not a live descendant of agent "${spec.agent?.id}"`);
        interrupted.push({id,kind:spec?.kind});},
    },
    agents:{get:id=>children.get(id)??parents.get(id)},
  };
  const sdk={scope:{scopeOf:c=>c.__self},sandboxPolicy:{setSandboxMode(){}},agent:{foldConsumedWork:()=>({end:{data:{reason:{kind:'completed'}}}})},subagent:{finalAssistantOutput:()=>[{type:'text',text:'ok'}]}};
  return {ctx,sdk,drained,interrupted,sent,handlers,parents,started,cleared,children,sessions,ancestry,
    releaseParent:id=>parents.delete(id),replaceParent:(id,next)=>{parents.set(id,next);return next},
    dropChild:id=>{children.delete(id);sessions.delete(id)},loadSession:id=>{sessions.set(id,{id})}};
}
async function runOnce(pool,parent,key,prompt='x'){return await pool.run({parent,key,prompt,timeoutMs:1000});}
// ══════════════ 2026-11-29 跨主会话接手：宿主只认 child 持久 header 的 parentSession ══════════════
// 现场：finetune 专题换主会话后连续 11 轮 `belongs to another parent session`，观察者整段缺席。
// 判据（读宿主源码 continuation-activation.ts 的 authorizeLineage + coldResume）：
//  ① 同一主会话换 agent 实例 ⇒ 收养（改记 parent），续接同一 childId；
//  ② 换主会话 ⇒ 旧 childId 在宿主上不可由新会话续接。必须先确认旧 child 已无活运行时，
//     才能另建新的观察者 child；预算（turns/historyChars）接着累计，不重置；
//  ③ 旧 child 仍活且本会话无权停 ⇒ 0 新 start + HANDOVER_HOLD，不硬发、不冒充续接。
test('同一主会话换 agent 实例：收养并续接同一 childId，不退休、不排空',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  const sameSessionNewInstance=h.replaceParent('A',{id:'A',session:{id:'A'}});
  const r2=await runOnce(pool,sameSessionNewInstance,'k');
  assert.equal(r2.sessionId,r1.sessionId,'同主会话换实例仍复用同一观察者');
  assert.equal(h.drained.length,0);assert.equal(h.interrupted.length,0);
});
test('换主会话且旧 child 已被宿主回收：另建新观察者 child，预算接着累计',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  const turnsBefore=pool.entries.get('k').turns;
  await pool.disposeParent(parentA);
  h.dropChild(r1.sessionId); // 宿主在父会话结束时回收其后代
  h.releaseParent('A');
  const r2=await runOnce(pool,parentB,'k');
  assert.notEqual(r2.sessionId,r1.sessionId,'换主会话不能沿用旧 childId');
  assert.equal(r2.fresh,true);
  assert.ok(h.started.includes(r2.sessionId),'新观察者是本会话新起的 child');
  assert.equal(h.sent.length,0,'换主会话不走 sendMessage（那条路会被宿主拒）');
  const row=pool.entries.get('k');
  assert.equal(row.parentSessionId,'B','盘面记下创建它的新父会话');
  assert.ok(row.turns>=turnsBefore,'轮次预算接着累计，不因换身份清零');
});
test('换主会话且旧 child 仍活：只有旧父的精确活实例能真停掉它，之后另建新 child',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  // 旧父仍在注册表里且是精确活实例 ⇒ 宿主接受 interrupt+drain。
  const r2=await runOnce(pool,parentB,'k');
  assert.notEqual(r2.sessionId,r1.sessionId);
  assert.equal(h.interrupted.length,1,'先停旧 child 才换新');
  assert.equal(h.drained.length,1);
  assert.ok(h.drained[0].ids.includes(r1.sessionId));
});
test('换主会话且旧 child 仍活、本会话无权停：HANDOVER_HOLD，0 次新 start',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  h.releaseParent('A'); // 旧父会话已释放 ⇒ 新会话拿不到精确活祖先，停不掉旧 child
  const startedBefore=h.started.length;
  await assert.rejects(runOnce(pool,parentB,'k'),error=>{
    assert.equal(error.code,'HANDOVER_HOLD');
    assert.equal(error.sessionId,r1.sessionId);
    return true;
  });
  assert.equal(h.started.length,startedBefore,'不得新建观察者 child');
  assert.equal(h.sent.length,0,'不得硬发一条注定被拒的续接消息');
  assert.equal(pool.pendingStops.has('k'),false,'这不是停止未确认，不造墓碑');
});
test('换主会话且旧 child 状态无法核验：HANDOVER_HOLD，不猜成已停止',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  // 两份注册表都读不到 ⇒ 宿主状态 unknown（不是 absent）。
  const broken={...h.ctx,agents:{get(){throw new Error('registry unavailable')}},get:name=>name==='sessions'?{get(){throw new Error('registry unavailable')}}:undefined};
  const pool2=await createContinuationPool(broken,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  pool2.restore('k',{childId:r1.sessionId,parentSessionId:'A'});
  await assert.rejects(runOnce(pool2,parentB,'k'),error=>error.code==='HANDOVER_HOLD');
  assert.equal(h.started.length,1,'无法核验时不得新建');
});
test('默认关闭：换父会话仍退休排空，保持原行为',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r1=await runOnce(pool,parentA,'k');const r2=await runOnce(pool,parentB,'k');
  assert.notEqual(r2.sessionId,r1.sessionId);
  assert.equal(h.drained.length,1);assert.equal(h.drained[0].parent,'A');assert.equal(h.interrupted.length,1);
});
test('预算与reset对挂起条目仍生效：超限退休并排空',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:2,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  await pool.disposeParent(parentA);
  // 同一主会话换新 agent 实例（不是换主会话）：收养后预算照旧累计。
  const a2=h.replaceParent('A',{id:'A',session:{id:'A'}});
  const r2=await runOnce(pool,a2,'k');
  assert.equal(r2.sessionId,r1.sessionId);
  const r3=await runOnce(pool,a2,'k');
  assert.notEqual(r3.sessionId,r1.sessionId);assert.ok(h.drained.some(d=>d.ids.includes(r1.sessionId)));
});
test('reset 能退休挂起条目（两次非法输出后丢弃观察者会话的路径）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,detachOnParentGone:true});
  const r1=await runOnce(pool,parentA,'k');
  await pool.disposeParent(parentA);
  await pool.reset('k');
  assert.ok(h.interrupted.some(x=>x.id===r1.sessionId));
});
test('park：非忙条目挂起到 durable，恢复后同 childId 续接；缺 key 如实报告',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r1=await runOnce(pool,parentA,'k');
  const parked=await pool.park('k');
  assert.deepEqual(parked,{parked:true});
  assert.equal(pool.entries.size,0);assert.equal(pool.durable.size,1);
  const r2=await runOnce(pool,parentA,'k');
  assert.equal(r2.sessionId,r1.sessionId);
  const missing=await pool.park('nope');
  assert.equal(missing.parked,false);assert.equal(missing.reason,'missing');
});
test('restore：从盘面身份冷恢复，run 走 sendMessage 续接同一 childId；已存在不覆盖',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const restored=pool.restore('k',{childId:'cold-restored-child',turns:5,historyChars:1234,route:'{}'});
  assert.deepEqual(restored,{restored:true});
  assert.equal(pool.durable.get('k').id,'cold-restored-child');assert.equal(pool.durable.get('k').turns,5);
  const r1=await runOnce(pool,parentA,'k');
  assert.equal(r1.sessionId,'cold-restored-child');assert.equal(r1.fresh,false);
  assert.ok(h.sent.some(s=>s.id==='cold-restored-child'&&s.parent==='A'));
  assert.equal(pool.entries.get('k').id,'cold-restored-child'); // run 后条目从 durable 转正到 entries
  const again=pool.restore('k',{childId:'another',turns:1,historyChars:1,route:'{}'});
  assert.equal(again.restored,false);assert.equal(again.reason,'exists');
  assert.equal(pool.entries.get('k').id,'cold-restored-child');
});
// ══════════════ 2026-11-27 根因回归（session-<redacted>）：白名单按实际可调用核验 ══════════════
test('白名单外的工具声明只记 unexpectedTools，不再令观察者整轮崩；宿主注入名不算漂移',async()=>{
  const h=makeHarness(['read','tool_catalog_gap','tool_catalog_scaffold','dsh_mobile_ping']);
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  assert.deepEqual(r.registryTools,['dsh_mobile_ping','read','tool_catalog_gap','tool_catalog_scaffold'],'全部声明都在 registryTools 里如实登记');
  assert.deepEqual(r.unexpectedTools,['dsh_mobile_ping'],'只有真漂移项被记下，宿主注入名不计');
  assert.equal(r.sandboxMode,'read-only');
  // 可调用集合仍按 allow 过滤（view() 的 tools 字段），这里直接核池内条目，避免被假宿主的空 tools 请求覆盖。
  assert.deepEqual(pool.entries.get('k').security.registryTools,r.registryTools);
});
test('执行面一点没放宽：allow 内缺工具仍硬错，模型请求含 allow 外工具仍硬错，非只读仍硬错',async()=>{
  const missing=makeHarness(['tool_catalog_gap']);
  const pool1=await createContinuationPool(missing.ctx,{sdk:missing.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  await assert.rejects(runOnce(pool1,parentA,'k'),/缺少read工具/);
  const h=makeHarness(['read']);
  const pool2=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool2,parentA,'k');
  await assert.rejects(async()=>h.handlers.get('llm/stream')({sessionId:r.sessionId,tools:[{name:'pwsh'}]},async()=>({})),/禁止的工具/);
  // 只读模式仍是硬错：沙箱被改成可写即拒绝。
  const writable=makeHarness(['read'],'danger-full-access');
  const pool3=await createContinuationPool(writable.ctx,{sdk:writable.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  await assert.rejects(runOnce(pool3,parentA,'k'),/未保持只读模式/);
});

// ══════════════ 2026-11-27 复核 C2：暂停打断运行会让下次恢复换人（先写用例，后改源码）══════════════
// 独立预期：
//  1) run 进行中（busy）调 park：不得假装挂起成功，必须记下「挂起请求」；
//  2) 随后 abort（暂停打断正在跑的观察）：旧身份必须转 durable，不能 retire；
//  3) re-arm 冷恢复：下一次 run 复用同一 childId（fresh=false），不是新人；
//  4) 并发：同 key 第二次 run 仍拒绝；
//  5) 没有暂停请求的普通异常仍退休（不把失败当挂起保留）。
function makeSlowHarness(sandboxMode='read-only'){
  const handlers=new Map();const children=new Map();const drained=[];const interrupted=[];const sent=[];const sessions=new Map();
  const mkChild=(id)=>{const events=[{type:'sandbox/mode',data:{mode:sandboxMode}}];const hooks=new Map();
    const child={session:{id,ownEvents:()=>events},whenIdle:()=>Promise.resolve(),ctx:{tools:{schemas:()=>[{name:'read'}],presentAs(){},restrict(){},guard(){}},on:(n,f)=>hooks.set(n,f)}};
    child.ctx.__self=child;return child;};
  const ctx={on:(name,fn)=>{handlers.set(name,fn);return()=>{};},get:name=>name==='sessions'?{get:id=>sessions.get(id)}:undefined,subagents:{
    // 启动后永不返回：模拟「观察正在跑」。abort 由 bounded 处理。
    startContinuable:async spec=>{const child=mkChild(spec.childId);children.set(spec.childId,child);sessions.set(spec.childId,{id:spec.childId});await handlers.get('agent/created')({agent:child});await new Promise(()=>{});},
    sendMessage:async(parent,id,content)=>{sent.push({parent:parent.session.id,id,content});
      if(!children.has(id)){const child=mkChild(id);children.set(id,child);sessions.set(id,{id});await handlers.get('agent/created')({agent:child});}
      await handlers.get('llm/stream')({sessionId:id,tools:[]},async()=>({}));return 'm';},
    drainContinuableChildren:async(parent,ids)=>{drained.push({parent:parent.session.id,ids:[...ids]});},
    interrupt:(id,spec)=>interrupted.push({id,kind:spec?.kind})},agents:{get:id=>children.get(id)}};
  const sdk={scope:{scopeOf:c=>c.__self},sandboxPolicy:{setSandboxMode(){}},agent:{foldConsumedWork:()=>({end:{data:{reason:{kind:'completed'}}}})},subagent:{finalAssistantOutput:()=>[{type:'text',text:'ok'}]}};
  return {ctx,sdk,children,sessions,sent,drained,interrupted,handlers};
}
test('C2：busy 期间 park 请求在 abort 后转 durable，re-arm 冷恢复仍是同一 childId',async()=>{
  const h=makeSlowHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  const ac=new AbortController();
  const pending=pool.run({parent:parentA,key:'k',prompt:'跑观察',timeoutMs:5000,signal:ac.signal}).catch(e=>e);
  await new Promise(r=>setTimeout(r,10));
  assert.equal(pool.entries.has('k'),true,'run 进行中应已有条目');
  const childId=pool.entries.get('k').id;
  const busyParked=await pool.park('k');
  assert.equal(busyParked.parked,false,'busy 期间不能假装已挂起');
  assert.equal(busyParked.reason,'busy');
  ac.abort(); // 暂停打断正在运行的观察
  const err=await pending;
  assert.ok(err instanceof Error);
  assert.equal(pool.durable.has('k'),true,'暂停打断的运行必须留在 durable（否则下次恢复换人）');
  assert.equal(pool.durable.get('k').id,childId,'durable 里必须还是旧 childId');
  assert.equal(pool.entries.has('k'),false);
  const again=await runOnce(pool,parentA,'k');
  assert.equal(again.sessionId,childId,'re-arm 后必须复用同一 childId');
  assert.equal(again.fresh,false);
});
test('C2：同一 key 并发 run 仍拒绝（不许两个任务跑进同一观察者）',async()=>{
  const h=makeSlowHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:['read'],maxTurns:8,maxHistoryChars:1000000});
  const ac=new AbortController();
  const pending=pool.run({parent:parentA,key:'k',prompt:'跑观察',timeoutMs:5000,signal:ac.signal}).catch(e=>e);
  await new Promise(r=>setTimeout(r,10));
  await assert.rejects(pool.run({parent:parentA,key:'k',prompt:'第二个',timeoutMs:1000}),/同一子会话已有任务运行/);
  ac.abort();await pending;
});
test('C2：没有暂停请求的普通异常仍退休，不把失败当挂起',async()=>{
  const h=makeHarness([]);
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  await runOnce(pool,parentA,'k');
  h.ctx.subagents.sendMessage=async()=>{throw new Error('模拟非暂停失败')};
  await assert.rejects(runOnce(pool,parentA,'k'),/模拟非暂停失败/);
  assert.equal(pool.durable.has('k'),false,'普通异常不许当挂起保留');
  assert.equal(pool.entries.has('k'),false);
});

// ══════════════ 2026-11-27 复核 P1-2：retire 的真实宿主契约（精确活祖先 / drain 确认）══════════════
test('P1-2：父 agent 已释放 ⇒ retire 记 unconfirmed、保留 key+childId、同 key 禁止重建',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  h.releaseParent('A');                       // 模拟父会话先被释放
  const result=await pool.reset('k');          // 走 retire
  assert.equal(result.dispose,'unconfirmed','父已不在案不许当已停止');
  assert.equal(h.interrupted.length,0,'没有精确活祖先时不许调用 interrupt');
  assert.equal(h.drained.length,0,'没有精确活祖先时不许 drain');
  assert.ok(pool.pendingStops.has('k'),'必须留墓碑');
  assert.equal(pool.pendingStops.get('k').childId,r.sessionId,'墓碑里保留 childId');
  assert.ok(pool.durable.has('k'),'身份条目保留，供人工/后续重试');
  await assert.rejects(pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000}),/停止未确认/);
  assert.equal(pool.entries.has('k'),false,'同 key 不许静默重建');
});
test('P1-2：同 id 但父对象换了新实例 ⇒ 也不算活祖先（ancestry 只认原对象）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  await runOnce(pool,parentA,'k');
  h.replaceParent('A',{id:'A',session:{id:'A'}});   // 同 sessionId、不同对象
  const result=await pool.reset('k');
  assert.equal(result.dispose,'unconfirmed');
  assert.equal(h.interrupted.length,0);
  assert.ok(pool.pendingStops.has('k'));
});
test('P1-2：精确活祖先回来后才允许重试；成功后清墓碑',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  await runOnce(pool,parentA,'k');
  h.releaseParent('A');
  await pool.reset('k');
  assert.ok(pool.pendingStops.has('k'));
  h.parents.set('A',parentA);                  // 原对象重新在案
  const [retried]=await pool.retryPendingStops();
  assert.equal(retried.retried,true,'精确活祖先回来才允许重试');
  assert.equal(pool.pendingStops.has('k'),false,'成功才清墓碑');
  assert.equal(pool.durable.has('k'),false);
  assert.ok(h.interrupted.some(x=>x.id===retried.childId),'重试要真的发出中断');
});
test('P1-2：同 childId 不许绑到另一个 key（P2-1）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k1');
  await assert.rejects(async()=>pool.restore('k2',{childId:r.sessionId}),/另一个 key|拒绝重复绑定/);
  assert.equal(pool.durable.has('k2'),false);
});
test('P1-2：dispose 用 allSettled 且必清 hook；未确认项不写成已停',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  h.releaseParent('A');
  const summary=await pool.dispose();
  assert.equal(summary.unconfirmed.length,1,'未确认项要如实报');
  assert.equal(summary.unconfirmed[0].childId,r.sessionId);
  assert.equal(pool.entries.size,0,'entries 清空');
  assert.ok(pool.durable.has('k'),'未确认身份不当作已停，保留');
});


// ══════════════ 2026-11-27 复核 P1-2 连通路径（运行层 E2E）══════════════
test('P1-2 E2E：route 变化 + 父已释放 ⇒ retire 未确认时本次 run 中止，0 次新 start',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:false});
  const first=await pool.run({parent:parentA,key:'k',prompt:'第一轮',timeoutMs:1000,agentOptions:{model:'a'}});
  h.releaseParent('A');
  const startsBefore=h.started.length;
  await assert.rejects(pool.run({parent:parentA,key:'k',prompt:'换路由',timeoutMs:1000,agentOptions:{model:'b'}}),/停止未确认|中止本次换代/);
  assert.equal(h.started.length,startsBefore,'停止未确认时不许再 start 新 child');
  assert.ok(pool.pendingStops.has('k'),'要留墓碑');
  assert.equal(pool.pendingStops.get('k').childId,first.sessionId);
});
test('P1-2 E2E：catch 分支按 retire 真实结果报 disposal=unconfirmed（不假报 ok）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  await pool.run({parent:parentA,key:'k',prompt:'第一轮',timeoutMs:1000});
  h.releaseParent('A');
  h.ctx.subagents.sendMessage=async()=>{throw new Error('模拟运行失败')};
  const error=await pool.run({parent:parentA,key:'k',prompt:'第二轮',timeoutMs:1000}).then(()=>null,failure=>failure);
  assert.ok(error,'应当抛错');
  assert.equal(error.dispose,'unconfirmed','释放状态必须如实是 unconfirmed');
  assert.match(error.message,/释放状态：unconfirmed/);
  assert.doesNotMatch(error.message,/释放状态：ok/);
});
test('P1-2 E2E：dispose 清 hook 时第一项抛错，其余两项仍要清',async()=>{
  const h=makeHarness([],'read-only',{throwFirstCleanup:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  await pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000});
  await pool.dispose();
  assert.equal(h.cleared.length,3,'三个 hook 都要被调用（第一项抛错也不许挡住后两项）');
});


// ══════════════ 2026-11-27 复核：dispose 与 run rejection 并发 retire 同一 entry ══════════════
test('P1-2 并发：run 的 catch 与 dispose 同时退休同一 entry ⇒ 只 interrupt/drain 一次，结论一致',async()=>{
  const h=makeHarness([],'read-only',{hangStart:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const ac=new AbortController();
  const running=pool.run({parent:parentA,key:'k',prompt:'长跑',timeoutMs:5000,signal:ac.signal}).catch(error=>error);
  await new Promise(r=>setTimeout(r,10));
  ac.abort();
  const [runError,disposed]=await Promise.all([running,pool.dispose()]);
  assert.ok(runError instanceof Error);
  assert.equal(h.interrupted.length,1,'interrupt 只发一次（共享同一次确认）');
  assert.equal(h.drained.length,1,'drain 只做一次');
  assert.equal(disposed.unconfirmed.length,0,'活祖先在案：应确认停止，不留墓碑');
  assert.ok(['ok','unconfirmed'].includes(runError.dispose),'run 的 disposal 要如实');
  assert.equal(runError.dispose,'ok','两次并发结论必须一致（不能一边 ok 一边 unconfirmed）');
});

// ══════════════ 2026-11-27 第六批（接管）：UNCONFIRMED_STOP 类型 + dispose 的 confirmed 账 ══════════════
// 目的：让 observer 能把「停止未确认」和普通临时故障分开（不维修循环），并让卸载后的第二次落盘
// 按 dispose 的真实结果合并，而不是靠「abort 后的瞬时 busy」猜。
test('第六批：同 key 墓碑上的 run 抛 UNCONFIRMED_STOP（带 childId），0 次新 start',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  h.releaseParent('A');
  await pool.reset('k');
  assert.ok(pool.pendingStops.has('k'));
  const starts=h.started.length;
  const error=await pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000}).then(()=>null,failure=>failure);
  assert.ok(error,'墓碑必须拦住同 key');
  assert.equal(error.type,'UNCONFIRMED_STOP','错误必须带明确类型（不许当普通故障）');
  assert.equal(error.code,'UNCONFIRMED_STOP');
  assert.equal(error.reason,'unconfirmed-stop');
  assert.equal(error.sessionId,r.sessionId,'错误里要带旧 childId');
  assert.equal(error.dispose,'unconfirmed');
  assert.equal(error.key,'k');
  assert.match(error.message,/禁止在该 key 上重建或恢复/);
  assert.equal(h.started.length,starts,'墓碑压着时不许新建 child');
  assert.equal(h.drained.length,0);
});
test('第六批：dispose 返回 confirmed[{key,childId}]，只有真实 drain 成功才算确认',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  const summary=await pool.dispose();
  assert.deepEqual((summary.confirmed??[]).map(item=>[item.key,item.childId]),[['k',r.sessionId]],'确认停止要带 key + childId 回传给调用方');
  assert.equal(summary.unconfirmed.length,0);
  assert.equal(h.drained.length,1);
  assert.ok(h.interrupted.some(item=>item.id===r.sessionId));
});
test('第六批：换代未确认也用同一 UNCONFIRMED_STOP 类型（route 变化 + 父已释放）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const first=await pool.run({parent:parentA,key:'k',prompt:'第一轮',timeoutMs:1000,agentOptions:{model:'a'}});
  h.releaseParent('A');
  const starts=h.started.length;
  const error=await pool.run({parent:parentA,key:'k',prompt:'换路由',timeoutMs:1000,agentOptions:{model:'b'}}).then(()=>null,failure=>failure);
  assert.ok(error);
  assert.equal(error.type,'UNCONFIRMED_STOP');
  assert.equal(error.sessionId,first.sessionId);
  assert.equal(error.dispose,'unconfirmed');
  assert.equal(h.started.length,starts,'停止未确认时不许再 start 新 child');
  assert.ok(pool.pendingStops.has('k'));
});

// ══════════════ 2026-11-29 research_recovery：观察者永久缺席的「可证」恢复 ══════════════
// 现场（实测，不是推测）：temp/goal_observer_runtime/identity.json 里 finetune/43f8c86a… 与
// trace-waste/846cf259… 都是 `stopUnconfirmed:true` + `lastError:"缺少父 agent 实例"`；
// events.jsonl 04:08:33Z 卸载时两条，07:24:45Z 某一轮 observer-round-hold 之后观察者再没跑过。
// 根因：墓碑只能靠「精确活祖先对象回来」解除，而卸载时条目的 `parent` 常常是 undefined（盘面冷恢复来的条目
// 本来就不带父对象）⇒ 新实例每轮都被同一块墓碑挡住，永久缺席。
// 口径（这一节就是判据）：
//  · 可证「已停止」只有两种：①宿主两份注册表（ctx.agents + sessions）**都成功查过且都查不到**该 child；
//    ②旧 child 仍活 且 调用方自己这个活父 agent 让宿主真的 interrupt+drain 成功（宿主还认它的活 Agent）。
//  · 缺任一份注册表 / 任一探测抛错 ⇒ unknown，保持墓碑（不把「我读不到」当「它没在跑」）。
//  · Agent 已不在但 Session 还活着 ⇒ 宿主 drain 对非 resident 目标是空操作，**不算**确认停止。
//  · 等一会儿 / busy:false / 删掉墓碑 / 换 route 都不算停止。
function orphanTombstone(pool,key,childId){
  const entry=pool.entries.get(key)??pool.durable.get(key);
  pool.entries.delete(key);
  entry.parent=undefined;entry.parentSessionId=undefined;entry.retired=true;entry.busy=false;
  pool.durable.set(key,entry);
  pool.pendingStops.set(key,{childId,parentId:'',lastError:'缺少父 agent 实例',attempts:1,at:new Date().toISOString()});
  return entry;
}
test('R1：卸载时条目没有父实例、但宿主两份注册表都没有该 child ⇒ 按已确认停止（不再造永久墓碑）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  h.dropChild(r.sessionId);                       // 宿主已回收：agents 与 sessions 都查不到
  orphanTombstone(pool,'k',r.sessionId);          // 卸载时条目没有父对象（现场形态）
  const summary=await pool.dispose();
  assert.deepEqual(summary.confirmed.map(item=>[item.key,item.childId]),[['k',r.sessionId]],'没有可停的东西 ⇒ 直接算确认停止');
  assert.equal(summary.confirmed[0].confirmedBy,'absent');
  assert.equal(summary.unconfirmed.length,0,'不许再留墓碑');
  assert.equal(pool.pendingStops.size,0);
  assert.equal(h.interrupted.length,0,'没有活运行时就不许发 interrupt');
  assert.equal(h.drained.length,0,'没有活运行时就不许 drain');
});
test('R1b（反例）：同样的「没有父实例」但宿主仍持有该 child ⇒ 仍是未确认，绝不写成已停',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const r=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r.sessionId);          // 只把父对象摘掉，child 其实还活着
  const summary=await pool.dispose();
  assert.equal(summary.confirmed.length,0,'活的 child 不许当已停');
  assert.equal(summary.unconfirmed.length,1);
  assert.equal(summary.unconfirmed[0].childId,r.sessionId);
  assert.equal(pool.pendingStops.get('k').residency,'live');
  assert.equal(h.interrupted.length,0,'没有精确活祖先仍不许 interrupt');
  assert.ok(pool.durable.has('k'),'身份保留，等可证结论');
});
test('R2：盘面墓碑 + 宿主无活运行时 ⇒ 本轮自动解除并冷续接同一 childId（0 次新 start）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  const restored=pool.restore('k',{childId:'<UUID>',turns:0,historyChars:0,route:'{}',stopUnconfirmed:true,lastError:'缺少父 agent 实例'});
  assert.equal(restored.unconfirmed,true);
  assert.ok(pool.pendingStops.has('k'));
  const starts=h.started.length;
  const r=await pool.run({parent:parentA,key:'k',prompt:'本轮观察',timeoutMs:1000});
  assert.equal(r.sessionId,'<UUID>','必须复用同一个观察者身份');
  assert.equal(r.fresh,false,'走冷续接，不是换人');
  assert.equal(h.started.length,starts,'0 次新 start');
  assert.ok(h.sent.some(s=>s.id==='<UUID>'&&s.parent==='A'));
  assert.equal(pool.pendingStops.size,0);
  assert.equal(pool.entries.get('k').id,'<UUID>');
  assert.equal(pool.entries.get('k').retired,false,'恢复后不许还是 retired（否则 llm/stream 会拒模型请求）');
  await h.handlers.get('llm/stream')({sessionId:'<UUID>',tools:[]},async()=>({}));
});
test('R3：墓碑 + 旧 child 仍活着 + 调用方是精确活父 ⇒ 先 interrupt+drain 确认停止，再换新 childId',async()=>{
  const h=makeHarness([],'read-only',{strictAncestry:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  const starts=h.started.length;
  const r2=await pool.run({parent:parentA,key:'k',prompt:'第二轮',timeoutMs:1000});
  assert.notEqual(r2.sessionId,r1.sessionId,'确认停止后才换新身份');
  assert.equal(h.started.length,starts+1,'只新建一个 child');
  assert.deepEqual(h.interrupted.map(x=>x.id),[r1.sessionId],'必须真的发出 interrupt');
  assert.ok(h.drained.some(d=>d.ids.includes(r1.sessionId)),'必须真的 drain 确认');
  assert.equal(pool.pendingStops.size,0);
});
test('R4（反例）：墓碑 + 旧 child 仍活着 + 父会话没有活实例 ⇒ 保持 hold（0 次新 start、0 次 interrupt）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  h.releaseParent('A');                            // 现场：父会话只是被释放，旧 child 可能还活着
  const starts=h.started.length;
  const error=await pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000}).then(()=>null,failure=>failure);
  assert.ok(error);
  assert.equal(error.type,'UNCONFIRMED_STOP');
  assert.equal(error.residency,'live');
  assert.equal(error.sessionId,r1.sessionId);
  assert.equal(h.started.length,starts,'活着又没有精确活祖先 ⇒ 绝对不许新 start');
  assert.equal(h.interrupted.length,0,'不许伪造 ancestor 去 interrupt');
  assert.ok(pool.pendingStops.has('k'));
});
test('R5（反例）：同一 session 换了新的父 agent 实例（宿主 ancestry 只认当时物化的对象）⇒ 仍然 hold',async()=>{
  const h=makeHarness([],'read-only',{strictAncestry:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  const parentA2={id:'A',session:{id:'A'}};
  h.replaceParent('A',parentA2);                   // 同 sessionId、新对象（宿主已注册这个新对象）
  const starts=h.started.length;
  const error=await pool.run({parent:parentA2,key:'k',prompt:'x',timeoutMs:1000}).then(()=>null,failure=>failure);
  assert.ok(error);
  assert.equal(error.type,'UNCONFIRMED_STOP','宿主拒了 interrupt/drain 就必须如实保持未确认');
  assert.equal(error.residency,'live');
  assert.equal(h.started.length,starts,'0 次新 start');
  assert.equal(h.interrupted.length,0,'宿主没接受 interrupt（ancestry 不认新实例）');
  assert.ok(pool.pendingStops.has('k'));
});
test('R6：同一 session 换了新父实例、但宿主已回收该 child ⇒ 仍能恢复并复用同一 childId',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  h.dropChild(r1.sessionId);                       // 宿主已回收 ⇒ 换不换实例都不影响结论
  const parentA2={id:'A',session:{id:'A'}};
  h.replaceParent('A',parentA2);
  const starts=h.started.length;
  const r2=await pool.run({parent:parentA2,key:'k',prompt:'x',timeoutMs:1000});
  assert.equal(r2.sessionId,r1.sessionId);
  assert.equal(r2.fresh,false);
  assert.equal(h.started.length,starts,'0 次新 start');
  assert.equal(h.sent.at(-1).parent,'A');
  assert.equal(pool.pendingStops.size,0);
});
test('R7（反例）：宿主两份注册表缺一不可 ⇒ unknown 保持墓碑（不把「读不到」当「没在跑」）',async()=>{
  // (a) 没有 sessions 注册表
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  pool.restore('k',{childId:'c1',stopUnconfirmed:true,lastError:'缺少父 agent 实例'});
  const savedGet=h.ctx.get;
  h.ctx.get=undefined;
  const a=await pool.recover('k',{parent:parentA});
  assert.equal(a.status,'hold');
  assert.equal(a.probe.state,'unknown');
  assert.match(a.reason,/sessions/);
  assert.ok(pool.pendingStops.has('k'));
  assert.equal(h.started.length,0);
  h.ctx.get=savedGet;
  // (b) 没有 agents 注册表
  const h2=makeHarness();
  const pool2=await createContinuationPool(h2.ctx,{sdk:h2.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  pool2.restore('k',{childId:'c2',stopUnconfirmed:true});
  h2.ctx.agents=undefined;
  const b=await pool2.recover('k',{parent:parentA});
  assert.equal(b.status,'hold');
  assert.equal(b.probe.state,'unknown');
  assert.ok(pool2.pendingStops.has('k'));
  // (c) 探测本身抛错也算 unknown
  const h3=makeHarness();
  const pool3=await createContinuationPool(h3.ctx,{sdk:h3.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  pool3.restore('k',{childId:'c3',stopUnconfirmed:true});
  h3.ctx.agents={get(){throw new Error('boom')}};
  const c=await pool3.recover('k',{parent:parentA});
  assert.equal(c.status,'hold');
  assert.equal(c.probe.state,'unknown');
  assert.match(c.reason,/boom/);
});
test('R8（反例）：Agent 已不在但 sessions 里 Session 还活着 ⇒ 仍按未停处理（drain 空操作不算确认）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  h.children.delete(r1.sessionId);                 // Agent 没了
  h.loadSession(r1.sessionId);                     // Session 还在
  const probe=pool.probe('k');
  assert.equal(probe.residency.state,'live');
  assert.equal(probe.residency.agent,false);
  assert.equal(probe.residency.session,true);
  const starts=h.started.length;
  const error=await pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000}).then(()=>null,failure=>failure);
  assert.ok(error);
  assert.equal(error.type,'UNCONFIRMED_STOP');
  assert.equal(h.started.length,starts);
  assert.ok(pool.pendingStops.has('k'));
});
test('R9（反例）：等一会儿、busy:false、换 route 都不是停止',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  orphanTombstone(pool,'k',r1.sessionId);
  pool.durable.get('k').busy=false;                 // 「busy:false」不是停止证据
  h.releaseParent('A');
  await new Promise(r=>setTimeout(r,30));           // 「过了一段时间」不是停止证据
  const starts=h.started.length;
  const error=await pool.run({parent:parentA,key:'k',prompt:'换 route',timeoutMs:1000,agentOptions:{model:'b'}}).then(()=>null,failure=>failure);
  assert.ok(error);
  assert.equal(error.type,'UNCONFIRMED_STOP','有墓碑时不许借 route 变化换代绕过');
  assert.equal(error.residency,'live');
  assert.equal(h.started.length,starts);
  assert.ok(pool.pendingStops.has('k'));
});
test('R10：跨 key 不许误收养，一个 key 的墓碑不影响另一个 key',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const a=await runOnce(pool,parentA,'k1');
  orphanTombstone(pool,'k1',a.sessionId);
  await assert.rejects(async()=>pool.restore('k2',{childId:a.sessionId}),/另一个 key|拒绝重复绑定/);
  assert.equal(pool.durable.has('k2'),false,'跨 key 不许绑定同一 childId');
  const b=await runOnce(pool,parentA,'k2');
  assert.notEqual(b.sessionId,a.sessionId);
  assert.ok(pool.pendingStops.has('k1'),'k1 的墓碑原样保留');
  assert.equal(pool.pendingStops.get('k1').childId,a.sessionId);
  assert.equal(pool.entries.get('k2').id,b.sessionId,'k1 的结论不许改写 k2 的身份');
});
test('R11：recover 幂等且只读诊断不建 child；解墓碑后下一轮仍是同一 childId',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  pool.restore('k',{childId:'cold-1',turns:0,historyChars:0,route:'{}',stopUnconfirmed:true,lastError:'缺少父 agent 实例'});
  const before=pool.probe('k');
  assert.equal(before.tombstone,true);
  assert.equal(before.residency.state,'absent');
  assert.equal(h.started.length,0);
  const first=await pool.recover('k',{parent:parentA});
  const second=await pool.recover('k',{parent:parentA});
  assert.equal(first.status,'recovered');
  assert.equal(first.action,'confirmed-absent');
  assert.equal(second.status,'none','重复调用不再有闸门');
  assert.equal(h.started.length,0,'recover 不新建 child');
  assert.equal(h.interrupted.length,0,'recover 不 interrupt');
  const r=await runOnce(pool,parentA,'k');
  assert.equal(r.sessionId,'cold-1');
  assert.equal(pool.probe('k').tombstone,false);
});
// 接线整合（不改 observer 本体，只把 glue 的义务钉成用例）：
// 观察者当前在 pre-step 里 `if (heldStops.has(key)) return next()` —— 它挡在 generate()/pool.run 之前，
// 所以池的「run 前闸门」在同实例里永远到不了。glue 必须在 hold 分支先调 `pool.recover(key,{parent:agent})`，
// 拿到 recovered 后把同 key 同 childId 的 stopUnconfirmed:false 合回 identity.json，再解 hold。
// 这条用例只证明池侧契约（解 hold 必须是 0 次新 start 且下一轮真的跑到同一 childId）。
test('整合：heldStops 挡在 pool.run 之前时，同 key 的 pool.recover 能安全解除并让下一轮真的跑到观察（0 新 start）',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  pool.restore('k',{childId:'43f8-live-child',turns:0,historyChars:0,route:'{}',stopUnconfirmed:true,lastError:'缺少父 agent 实例'});
  h.releaseParent('A');                             // 旧父实例不在了 ⇒ 旧路径只会一直 hold
  const heldStops=new Set(['k']);                   // glue 侧状态（按 observer 现有语义模拟）
  const heldRound=async()=>{ if(heldStops.has('k')) return 'skipped'; return (await runOnce(pool,parentA,'k')).sessionId };
  assert.equal(await heldRound(),'skipped','关键事实：hold 挡在 pool.run 之前，池新规则根本到不了');
  const released=await pool.recover('k',{parent:parentA});
  assert.equal(released.status,'recovered','宿主已回收 ⇒ 可证解除');
  assert.equal(released.action,'confirmed-absent');
  assert.equal(h.started.length,0);
  heldStops.delete('k');                            // glue 在 confirmed 回写磁盘后解 hold
  assert.equal(await heldRound(),'43f8-live-child','下一轮真的跑到了同一个观察者');
  assert.equal(h.started.length,0,'仍然 0 次新 start');
  assert.equal(h.sent.at(-1).id,'43f8-live-child');
});
// R12（主会话 2026-11-29 读出的逻辑缺陷回归）：
// `attachParent` 曾把「调用方有权限」和「我们改写了 entry.parent」混成一个 `attached` 布尔 ——
// `previous === parent`（条目本来就是那个精确活父）时返回 false ⇒ `resolvePendingStop` 里
// `probe live && attached` 永远不成立 ⇒ 上次停机失败/暂时停不掉之后就算条件改善也永远 hold，
// 只有「换个父对象」才碰巧能重试。判据必须是 `authorized`（权限有效），不是 `changed`（有没有改写）。
test('R12：条目本来就是那个精确活父（没有改写 entry.parent）⇒ 条件改善后必须能重试停机，不是永远 hold',async()=>{
  const h=makeHarness([],'read-only',{strictAncestry:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');          // entry.parent 就是 parentA（精确活父）
  // 现场形态：上一轮停机没成功 ⇒ 原父对象留在 durable + 墓碑（parent 没有被清掉）
  const entry=pool.entries.get('k');
  pool.entries.delete('k'); entry.retired=true; entry.busy=false;
  pool.durable.set('k',entry);
  pool.pendingStops.set('k',{childId:r1.sessionId,parentId:'A',lastError:'子会话停止未确认',attempts:1,at:new Date().toISOString(),residency:'live'});
  assert.equal(pool.durable.get('k').parent,parentA);
  // ① 临时故障（宿主 interrupt 抛错）⇒ 仍 hold，且不许把原父对象改掉
  const realInterrupt=h.ctx.subagents.interrupt;
  h.ctx.subagents.interrupt=()=>{throw new Error('模拟临时故障')};
  const degraded=await pool.recover('k',{parent:parentA});
  assert.equal(degraded.status,'hold');
  assert.equal(degraded.attached.authorized,true,'权限有效（调用方就是这个会话的精确活 agent）');
  assert.equal(degraded.attached.changed,false,'本次没有改写 entry.parent');
  assert.equal(pool.durable.get('k').parent,parentA,'原父对象必须原样保留');
  assert.ok(pool.pendingStops.has('k'));
  assert.equal(h.started.length,1,'不新建 child');
  // ② 条件改善（临时故障消失）⇒ 同一父对象、同一 childId，必须真的停机并换代
  h.ctx.subagents.interrupt=realInterrupt;
  const recovered=await pool.recover('k',{parent:parentA});
  assert.equal(recovered.status,'recovered','authorized 必须按权限判，不按是否改写 entry.parent 判');
  assert.equal(recovered.action,'stopped-live-child');
  assert.equal(recovered.attached.authorized,true);
  assert.equal(recovered.attached.changed,false,'本来就是同一个父对象');
  assert.deepEqual(h.interrupted.map(x=>x.id),[r1.sessionId],'必须真的发出 interrupt');
  assert.ok(h.drained.some(d=>d.ids.includes(r1.sessionId)));
  assert.equal(pool.pendingStops.size,0);
  const r2=await runOnce(pool,parentA,'k');
  assert.notEqual(r2.sessionId,r1.sessionId,'确认停止后才换新身份');
  assert.equal(h.started.length,2);
});
test('R13（反例）：调用方不是宿主注册表里该会话的精确活 agent ⇒ 不许走停机，保持 hold（0 次 interrupt）',async()=>{
  const h=makeHarness([],'read-only',{strictAncestry:true});
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');
  const entry=pool.entries.get('k');
  pool.entries.delete('k'); entry.retired=true; entry.busy=false; pool.durable.set('k',entry);
  pool.pendingStops.set('k',{childId:r1.sessionId,parentId:'A',lastError:'子会话停止未确认',attempts:1,at:new Date().toISOString(),residency:'live'});
  const parentA2={id:'A',session:{id:'A'}};
  h.replaceParent('A',parentA2);                      // 宿主注册表里现在是另一个对象
  const starts=h.started.length, interrupts=h.interrupted.length;
  const result=await pool.recover('k',{parent:{id:'A',session:{id:'A'}}});
  assert.equal(result.status,'hold');
  assert.equal(result.attached.authorized,false);
  assert.match(result.reason,/精确活 agent/);
  assert.equal(h.interrupted.length,interrupts,'非精确活父不许走停机');
  assert.equal(h.started.length,starts);
  assert.ok(pool.pendingStops.has('k'));
  assert.equal(pool.durable.get('k').parent,parentA,'别人来问不许改掉原父对象');
});
// ══════════════ 2026-11-29 关闭竞态（独立审查）：await 之后必须复检 closed / aborted ══════════════
// run() 在 `await resolvePendingStop(...)`、`await beforeTurn(...)` 之后如果不再复检，dispose() 已经
// closed 且清掉了三个 hook（只读/白名单/guard），此时再 start 会得到一个**不受本池管住**的新激活。
// 两条反例都要求：0 次新 start、0 次 sendMessage、结束时 entries/durable/pendingStops 全空。
test('R14（关闭竞态）：恢复 await 期间 dispose ⇒ 0 次新 start / 0 次 send，且不留未管理条目',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
  pool.restore('k',{childId:'43f8-dead',turns:0,historyChars:0,route:'{}',stopUnconfirmed:true,lastError:'缺少父 agent 实例'});
  const starts=h.started.length,sent=h.sent.length;
  const pending=pool.run({parent:parentA,key:'k',prompt:'本轮观察',timeoutMs:1000}).then(()=>null,error=>error);
  const disposed=await pool.dispose();            // 与 run 的 await 交错：closed + hook 已清
  const error=await pending;
  assert.ok(error,'关闭后这一轮必须失败，不许静默新建或续接');
  assert.match(error.message,/已关闭/);
  assert.equal(h.started.length,starts,'0 次新 start');
  assert.equal(h.sent.length,sent,'0 次 sendMessage');
  assert.equal(pool.entries.size,0,'不留未管理条目');
  assert.equal(pool.durable.size,0);
  assert.equal(pool.pendingStops.size,0);
  // 盘面那条旧身份是上一实例物化过的，按宿主 absence 确认停止是合理的；但这一轮**没有**新身份被伪造出来。
  assert.equal((disposed.confirmed??[]).filter(item=>item.childId!=='43f8-dead').length,0,'不许冒出新 childId');
});
test('R15（关闭竞态）：beforeTurn 悬挂期间 dispose ⇒ 0 次新 start / 0 次 send，且不留未管理条目',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  let release;const held=new Promise(resolve=>{release=resolve});
  const starts=h.started.length,sent=h.sent.length;
  const pending=pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000,beforeTurn:async()=>{await held}}).then(()=>null,error=>error);
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(pool.entries.get('k')?.busy,true,'beforeTurn 期间这一轮在跑');
  const disposed=await pool.dispose();            // 卸载发生在 beforeTurn 里面
  release();
  const error=await pending;
  assert.ok(error);
  assert.match(error.message,/已关闭|取消/);
  assert.match(error.message,/dropped/,'从没物化的身份按 dropped 报，不冒充已确认停止');
  assert.equal(h.started.length,starts,'0 次新 start');
  assert.equal(h.sent.length,sent,'0 次 sendMessage');
  assert.equal(pool.entries.size,0,'不留未管理条目');
  assert.equal(pool.durable.size,0);
  assert.equal(pool.pendingStops.size,0);
  assert.equal((disposed.confirmed??[]).length,0,'没物化过的随机 childId 不许写进 confirmed');
  assert.ok(disposed.settled.includes('dropped'),'身份按 dropped 处理');
});
test('R16（关闭竞态·反例）：调用方 signal 在 beforeTurn 期间取消 ⇒ 同样 0 次新 start / 0 次 send',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000});
  const ac=new AbortController();
  const starts=h.started.length,sent=h.sent.length;
  const pending=pool.run({parent:parentA,key:'k',prompt:'x',timeoutMs:1000,signal:ac.signal,beforeTurn:async()=>{ac.abort()}}).then(()=>null,error=>error);
  const error=await pending;
  assert.ok(error);
  assert.equal(h.started.length,starts,'取消后不许新 start');
  assert.equal(h.sent.length,sent,'取消后不许 sendMessage');
  assert.equal(pool.entries.size,0);
  assert.equal(pool.durable.size,0);
  assert.equal(pool.pendingStops.size,0);
});
test('R17（关闭竞态）：复用已有 child 的 sendMessage 路径，beforeTurn 悬挂期间 dispose ⇒ 本轮 0 次 send',async()=>{
  const h=makeHarness();
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true});
  const r1=await runOnce(pool,parentA,'k');                 // 首轮：start 一次，child 已在案
  const startedAfterFirst=h.started.length,sentAfterFirst=h.sent.length;
  let release;const held=new Promise(resolve=>{release=resolve});
  const pending=pool.run({parent:parentA,key:'k',prompt:'第二轮',timeoutMs:5000,beforeTurn:async()=>{await held}}).then(()=>null,error=>error);
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(pool.entries.get('k')?.busy,true,'第二轮在 beforeTurn 里');
  const disposed=await pool.dispose();                      // 卸载发生在 beforeTurn 里面
  release();
  const error=await pending;
  assert.ok(error);
  assert.match(error.message,/已关闭/);
  assert.equal(h.started.length,startedAfterFirst,'0 次新 start');
  assert.equal(h.sent.length,sentAfterFirst,'本轮 0 次 sendMessage（不把首轮的 start 算进来）');
  assert.equal(h.sent.filter(item=>item.id===r1.sessionId).length,0,'本轮没有走 sendMessage 续接这条已有 child');
  assert.equal(pool.entries.size,0,'不留未管理条目');
  assert.equal(pool.durable.size,0);
  assert.equal(pool.pendingStops.size,0);
  assert.deepEqual((disposed.confirmed??[]).map(item=>[item.key,item.childId]),[['k',r1.sessionId]],'已有 child 按真实结论确认停止');
});
test('R18（关闭竞态）：换代停机（stopForReplace 的 drain）期间 dispose ⇒ 停机照常完成，但不 new start child',async()=>{
  const h=makeHarness();
  let releaseDrain;const drainGate=new Promise(resolve=>{releaseDrain=resolve});
  const realDrain=h.ctx.subagents.drainContinuableChildren;
  h.ctx.subagents.drainContinuableChildren=async(parent,ids)=>{await drainGate;return realDrain(parent,ids)};
  const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,disposeGraceMs:1000});
  const r1=await runOnce(pool,parentA,'k');                 // route {}
  const starts=h.started.length;
  const pending=pool.run({parent:parentA,key:'k',prompt:'换 route',timeoutMs:1000,agentOptions:{model:'b'}}).then(()=>null,error=>error);
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(h.interrupted.length,1,'换代必须先真的 interrupt 旧 child');
  const disposePromise=pool.dispose();                      // drain 还没回来时卸载
  releaseDrain();
  const disposed=await disposePromise;
  const error=await pending;
  assert.ok(error,'关闭后这一轮必须失败');
  assert.match(error.message,/已关闭/);
  assert.equal(h.started.length,starts,'dispose 之后不许 start 新 child');
  assert.deepEqual((disposed.confirmed??[]).map(item=>[item.key,item.childId]),[['k',r1.sessionId]],'安全 retire 仍要走完并如实确认');
  assert.equal(pool.entries.size,0,'不留未管理条目');
  assert.equal(pool.durable.size,0);
  assert.equal(pool.pendingStops.size,0);
});
// ══════════════ 2026-12-04（FRAMEWORK_EXPECTATIONS §15.10）：转交路径禁止换代（allowReplacement:false） ══════════════
// 动机：提问事件转交必须交给「原观察者」。parent/route/预算任一触发换代时，原实现会 stopForReplace 停掉旧 child
// 再 startContinuable 建一个新的——那等于用提问事件换人。这里要求：在停旧/建新之前抛 NO_REPLACEMENT，0 次新 start、
// 旧 child 不被中断。默认 allowReplacement=true，老路径行为一字不变。
const noReplacement = error => Boolean(error && error.code === 'NO_REPLACEMENT');
test('§15.10 正例：allowReplacement:false + 同一 childId ⇒ 正常续接（0 新 start）', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const second = await pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId });
  assert.equal(h.started.length, 1, '第二个轮次不许新建 child');
  assert.equal(second.sessionId, first.sessionId, '仍是同一个观察者 child');
  assert.deepEqual(h.sent.map(item => item.id), [first.sessionId], '走 sendMessage 续接');
});
test('§15.10 反例：route 漂移触发换代 ⇒ 抛 NO_REPLACEMENT、0 新 start、旧 child 不被停', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, agentOptions: { provider: 'other', model: 'm' }, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => noReplacement(error),
  );
  assert.equal(h.started.length, 1, '⛔ 不许新建第二个观察者');
  assert.equal(h.interrupted.length, 0, '⛔ 不许中断旧 child');
  assert.equal(h.drained.length, 0, '⛔ 不许 drain 旧 child');
  assert.equal(pool.entries.get('k')?.id, first.sessionId, '原观察者条目仍在');
});
test('§15.10 反例：历史预算到线 ⇒ 抛 NO_REPLACEMENT、0 新 start', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 1, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => noReplacement(error),
  );
  assert.equal(h.started.length, 1, '预算到线也不许为转交新建 child');
  assert.equal(h.interrupted.length + h.drained.length, 0);
});
test('§15.10 反例：条目属于另一个父会话 ⇒ 抛 NO_REPLACEMENT（⛔ 不派新观察者来转交）', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  await assert.rejects(
    () => pool.run({ parent: parentB, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => noReplacement(error),
  );
  assert.equal(h.started.length, 1);
  assert.equal(pool.entries.get('k')?.id, first.sessionId);
});
test('§15.10 反例：池里没有在案条目 / childId 不一致 ⇒ 抛 NO_REPLACEMENT、0 新 start', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'missing', prompt: 'x', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: 'child-x' }),
    error => noReplacement(error),
  );
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: 'child-other' }),
    error => noReplacement(error),
  );
  assert.equal(h.started.length, 1);
  assert.equal(pool.entries.get('k')?.id, first.sessionId);
});
test('§15.10 正例：同一主会话换 agent 实例仍收养（parentSessionId 相同不算替换）', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const sameSession = h.replaceParent('A', { id: 'A', session: { id: 'A' } });
  const second = await pool.run({ parent: sameSession, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId });
  assert.equal(h.started.length, 1, '同一主会话换实例不需要新建 child');
  assert.equal(second.sessionId, first.sessionId);
});
// ── 2026-12-07（§15.10 真激活前）：beforeTurn 抛错/取消时，strict 不许 retire 旧 child ──
// 现实路径：wrapper 在 pool.run 之前已成功 persist 一次；pool.run 的 beforeTurn 里第二次 persist 可能临时写/rename 失败。
// 旧代码随后仍 retire 旧 child —— 等于「真激活前失败」也换人。要求：只有 allowReplacement:false、已有在案条目、
// 尚未真正调用 startContinuable/sendMessage（deliveryAttempted=false）、池未关闭、条目未 retired 时，本轮不 retire；
// 明确 dispose:'kept'、reason=pre-delivery-failed；默认 allowReplacement:true 的既有收尾一字不变。
const assertPreDeliveryKept = error => Boolean(error && error.dispose === 'kept' && error.reason === 'pre-delivery-failed' && error.code === 'PRE_DELIVERY_FAILED');

test('§15.10 真激活前：beforeTurn 抛错（模拟第二次写盘失败）⇒ strict 不 retire、0 新 start/send/stop、条目与预算保留', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const entry = pool.entries.get('k');
  assert.equal(entry.turns, 1);
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId,
      beforeTurn: () => { throw Object.assign(new Error('模拟 beforeTurn 第二次写盘失败'), { code: 'EISDIR' }); } }),
    error => assertPreDeliveryKept(error),
  );
  assert.equal(h.started.length, 1, '真激活前失败却新 start 了 child');
  assert.equal(h.sent.length, 0, '真激活前失败却发了 sendMessage');
  assert.equal(h.interrupted.length, 0, '真激活前失败却 interrupt 了旧 child');
  assert.equal(h.drained.length, 0, '真激活前失败却 drain 了旧 child');
  assert.equal(pool.entries.get('k')?.id, first.sessionId, '旧条目被丢了');
  assert.equal(pool.entries.get('k')?.turns, 1, '预算被改');
  assert.equal(pool.entries.get('k')?.busy, false);
  assert.equal(pool.durable.size, 0);
  assert.equal(pool.pendingStops.size, 0);
});

test('§15.10 真激活前：beforeTurn 期间取消（尚未 delivery）⇒ strict 不 retire、0 新 start/send/stop', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const controller = new AbortController();
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, signal: controller.signal, allowReplacement: false, requireExistingSessionId: first.sessionId,
      beforeTurn: () => { controller.abort(new Error('用户取消')); } }),
    error => assertPreDeliveryKept(error),
  );
  assert.equal(h.started.length, 1);
  assert.equal(h.sent.length, 0);
  assert.equal(h.interrupted.length, 0);
  assert.equal(h.drained.length, 0);
  assert.equal(pool.entries.get('k')?.id, first.sessionId);
  assert.equal(pool.entries.get('k')?.turns, 1);
});

test('§15.10 真激活前：默认路径（allowReplacement:true）beforeTurn 抛错仍按既有收尾 retire（未改默认）', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000,
      beforeTurn: () => { throw new Error('模拟 beforeTurn 失败'); } }),
    error => error.dispose !== 'kept',
  );
  assert.equal(h.interrupted.length, 1, '默认路径的既有收尾被 strict guard 改掉了');
  assert.equal(h.drained.length, 1);
  assert.equal(h.sent.length, 0);
  assert.equal(pool.entries.size, 0);
});
// ── 2026-12-07（§15.10 持久 hold）：已尝试 send 后不明失败 ──
test('§15.10 持久 hold：strict 成功预留 1 轮且不双计；已发送失败保留 hold、普通 run 被挡；显式 repair(absent) 同 childId 解除', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  assert.equal(pool.entries.get('k').turns, 1);
  const second = await pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId });
  assert.equal(second.sessionId, first.sessionId);
  assert.equal(second.turn, 2, '严格成功没有沿用预留轮');
  assert.equal(pool.entries.get('k').turns, 2);
  assert.equal(pool.entries.get('k').held, undefined);
  // 已发送失败：本轮 foldConsumedWork 报 error（send 已经发生）。
  h.sdk.agent.foldConsumedWork = () => ({ end: { data: { reason: { kind: 'error' } } } });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: 'z', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => error.code === 'DELIVERY_UNKNOWN' && error.dispose === 'kept',
  );
  const held = pool.entries.get('k');
  assert.equal(held?.held, true, '已发送失败没有留 hold');
  assert.equal(held?.turns, 3, '已发送失败没有预留轮');
  assert.equal(h.interrupted.length, 0, '已发送失败却 interrupt');
  assert.equal(h.drained.length, 0, '已发送失败却 drain');
  assert.equal(h.started.length, 1);
  const sentAfterFail = h.sent.length;
  await assert.rejects(() => pool.run({ parent: parentA, key: 'k', prompt: 'w', timeoutMs: 1000 }), error => error.code === 'DELIVERY_UNKNOWN');
  assert.equal(h.sent.length, sentAfterFail, 'hold 期间普通 run 仍发了 send');
  assert.equal((await pool.recover('k', { parent: parentA })).status, 'hold', '自动 recover 触碰了 hold');
  h.dropChild(first.sessionId);
  const repair = await pool.recover('k', { parent: parentA, deliveryUnknown: true });
  assert.equal(repair.status, 'recovered');
  assert.equal(repair.childId, first.sessionId);
  h.sdk.agent.foldConsumedWork = () => ({ end: { data: { reason: { kind: 'completed' } } } });
  const resumed = await pool.run({ parent: parentA, key: 'k', prompt: 'v', timeoutMs: 1000 });
  assert.equal(resumed.sessionId, first.sessionId);
  assert.equal(resumed.turn, 4, 'repair 后预算被回退或多计');
  assert.equal(h.started.length, 1);
});

test('§15.10 持久 hold：send 同步抛按未知已启动保留 hold，不 retire', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const original = h.ctx.subagents.sendMessage;
  h.ctx.subagents.sendMessage = () => { throw new Error('sync reject'); };
  try {
    await assert.rejects(
      () => pool.run({ parent: parentA, key: 'k', prompt: 'y', timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
      error => error.code === 'DELIVERY_UNKNOWN' && error.dispose === 'kept',
    );
  } finally {
    h.ctx.subagents.sendMessage = original;
  }
  assert.equal(pool.entries.get('k')?.held, true);
  assert.equal(pool.entries.get('k')?.turns, 2);
  assert.equal(h.interrupted.length + h.drained.length, 0);
});
// ── 2026-12-07（§15.10 历史预算）：已尝试的 prompt 必须计入 historyChars，不能停在旧值 ──
test('§15.10 历史预算：已发送失败后 historyChars 不得停在旧值；repair(absent) 后重复大 prompt 必须预算拒绝、0 新增 send', async () => {
  const h = makeHarness();
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000, adoptOnParentChange: true });
  const first = await pool.run({ parent: parentA, key: 'k', prompt: 'x', timeoutMs: 1000 });
  const oldChars = pool.entries.get('k').historyChars;
  const big = 'y'.repeat(600);
  h.sdk.agent.foldConsumedWork = () => ({ end: { data: { reason: { kind: 'error' } } } });
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: big, timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => error.code === 'DELIVERY_UNKNOWN',
  );
  assert.equal(pool.entries.get('k')?.historyChars, oldChars + big.length, '已尝试的 prompt 没有计入历史预算（不回退不等于实际尝试也计入）');
  h.dropChild(first.sessionId);
  const repair = await pool.recover('k', { parent: parentA, deliveryUnknown: true });
  assert.equal(repair.status, 'recovered');
  const repaired = pool.entries.get('k') ?? pool.durable.get('k');
  assert.equal(repaired?.historyChars, oldChars + big.length, 'repair 把历史预算减了');
  h.sdk.agent.foldConsumedWork = () => ({ end: { data: { reason: { kind: 'completed' } } } });
  const sentBefore = h.sent.length;
  await assert.rejects(
    () => pool.run({ parent: parentA, key: 'k', prompt: big, timeoutMs: 1000, allowReplacement: false, requireExistingSessionId: first.sessionId }),
    error => error.code === 'NO_REPLACEMENT',
  );
  assert.equal(h.sent.length, sentBefore, '预算到线仍发了 send');
});

// ══════════════ 2026-12-17 framework-defect：正常结束但没有文本最终回答不是调用失败 ══════════════
// 现场：`completed` + 空 output ⇒ 旧池 `throw new Error('子会话没有本轮最终回答。')`，
// 于是整轮观察被判成框架故障（失败计数 + 派修 + 飞书）并在 catch 里 retire 掉这个 child（换人）。
test('空最终回答（正例）：不抛错、返回 empty:true、身份保留且预算照记（0 次 interrupt/drain）', async () => {
  const h = makeHarness();
  h.sdk.subagent.finalAssistantOutput = () => [];
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000 });
  const first = await runOnce(pool, parentA, 'k');
  assert.equal(first.stopReason, 'completed');
  assert.equal(first.output, '', '空回答如实返回空串');
  assert.equal(first.empty, true, '必须带 empty:true，调用方才能区分空回答与有答案');
  assert.equal(first.emptyReason, 'no-assistant-text');
  assert.equal(h.interrupted.length, 0, '空回答不是故障：不许 stop 掉观察者 child');
  assert.equal(pool.pendingStops.has('k'), false, '空回答不留停止墓碑');
  const second = await runOnce(pool, parentA, 'k');
  assert.equal(second.sessionId, first.sessionId, '空回答之后仍复用同一 childId');
  assert.equal(second.turn, first.turn + 1, '空回答这一轮照记轮次预算');
});

test('空回答归因：只有 reasoning 块 ⇒ emptyReason=reasoning-only（仍不抛错、不退休、不把 reasoning 当正文）', async () => {
  const h = makeHarness();
  h.sdk.subagent.finalAssistantOutput = () => [{ type: 'reasoning', text: '{"action":"continue"}' }];
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000 });
  const result = await runOnce(pool, parentA, 'k');
  assert.equal(result.output, '');
  assert.equal(result.empty, true);
  assert.equal(result.emptyReason, 'reasoning-only');
  assert.equal(h.interrupted.length, 0);
  assert.equal(pool.pendingStops.has('k'), false);
});

test('空回答对照：有文本回答时 empty=false、无 emptyReason、output 原样返回', async () => {
  const h = makeHarness();
  h.sdk.subagent.finalAssistantOutput = () => [{ type: 'text', text: 'ok' }];
  const pool = await createContinuationPool(h.ctx, { sdk: h.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000 });
  const result = await runOnce(pool, parentA, 'k');
  assert.equal(result.empty, false);
  assert.equal(result.emptyReason, undefined);
  assert.equal(result.output, 'ok');
});
