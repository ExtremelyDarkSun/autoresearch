// GENERATED-BY: session-<redacted> (2026-11-21)
// LAST-EDIT: session-<UUID> 的接管子会话 (DSH agent, 2026-11-27 18:3x +08:00)。新增 parent-gone 四例（授权拒绝 / 超时 / 同key与新代际拦截 / 活父对照），夹具加 parentGone 与 drainReject。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话 (2026-11-27 15:5x +08:00)。夹具的 leak 改成「模型真的看到白名单外工具」；新增注册表多出插件/全新工具、缺 read、工具面缺件三条回归。
// PREVIOUS-LAST-EDIT: session-<redacted> (2026-11-21 19:37 +08:00)
// PURPOSE: 离线验证原生continuable适配器的生命周期、隔离与事件边界，含固定身份（sticky）模式。
// ORIGIN: continuable.mjs公开接口。
// CUMULATIVE-DELTA: 2026-11-27（parent-gone 停止语义）：新增四例——①父不在册且 interrupt/drain 授权拒绝 ⇒ disposeParent 必须回传 DISPOSE_UNCONFIRMED、留墓碑、不写 stoppedAt、不报已退休；②同 key 与同 scope 新代际（含同 sessionId 新实例）都不得建新 child；③drain 永不返回（超时）同样不得当已停；④活父 + drain 失败对照，原因不得归成 parent-gone。夹具新增 parentGone / drainReject 两个开关，旧 212 例语义不变。 此前（2026-11-27）：夹具的 `leak` 改成「模型请求真的带上白名单外工具」（注册表多一个名字不等于可调用）；新增三条回归 —— 注册表多出 `tool_catalog_gap` / `tool_catalog_scaffold` 与一个全新工具名时子会话照常跑、这些名字在 `registryTools` 可见但不在模型工具表里且 guard 拒绝执行、`read` 仍可执行；缺 `read` 拒；工具面缺 `guard` 时 fail closed。 此前：2026-11-21 19:37：新增sticky固定身份用例（轮数/字符预算不换、路由键序不换、真实路由变化拒绝、timeout与cancel确认停止后同childId续接、未确认停止拒绝并发与换新、停止确认只用一个总预算、BUSY不退休运行中身份、换代与父销毁仍清理、错误code与reason非空、dispose报告）；旧模式用例逐条保留，行为不变。
import {test} from 'node:test';import assert from 'node:assert/strict';
import {createContinuationPool} from './continuable.mjs';
function fixture(options={}){
 const handlers=new Map(),children=new Map(),persisted=new Map(),requests=[],drains=[],interrupts=[];let turn=0;
 const on=(name,fn)=>{const a=handlers.get(name)??[];a.push(fn);handlers.set(name,a);return ()=>{handlers.set(name,a.filter(f=>f!==fn));};};
 const emit=async(name,payload)=>{for(const fn of handlers.get(name)??[])await fn(payload);};
 const parent={session:{id:'parent'},inbox:{remove(){}}};
 const sdk={scope:{scopeOf:c=>c.child},sandboxPolicy:{setSandboxMode:(session,mode)=>session.events.push({type:'sandbox/mode',data:{mode}})},agent:{foldConsumedWork:events=>({end:events.findLast(e=>e.type==='turn/end')})},subagent:{finalAssistantOutput:events=>events.findLast(e=>e.type==='assistant/message')?.data.message.content}};
 async function materialize(id,allow){
  const events=persisted.get(id)??[];persisted.set(id,events);
  const child={id,session:{id,events,ownEvents:()=>[...events]},ctx:{}};child.ctx.child=child;
  // 注册表 = allow + 宿主/插件注入的工具（真实宿主对所有会话都挂，但不是本子会话被授予的能力）。
  // omitRead 用来验「read 等必需工具必须具备」；missingTool 用来验工具面缺一件时 fail closed。
  const registry=[...allow,...options.injected??[],...options.localSubagent?['subagent']:[]].filter(name=>!(options.omitRead&&name==='read'));
  child.ctx.tools={restrict(){},schemas:()=>registry.map(name=>({name})),presentAs(mode){assert.equal(mode,'native');},guard(fn){child.guard=fn;}};
  if(options.missingTool)delete child.ctx.tools[options.missingTool];
  child.localHandlers=new Map();child.ctx.on=(name,fn)=>{child.localHandlers.set(name,fn);};child.whenIdle=()=>child.work;
  children.set(id,child);await emit('agent/created',{agent:child});return child;
 }
 async function drive(child,content){
  requests.push({id:child.id,prompt:content[0].text});
  // 原生投递被接受时先落 user/message，之后才可能进入 step；取消/超时都不撤销这条记录。
  child.session.events.push({type:'user/message',data:{message:{content}}});
  const assembly={tools:child.ctx.tools.schemas(child)};
  const visible=await child.localHandlers.get('system-prompt/assemble')(assembly,{},async()=>assembly);
  // leak 模拟「模型真的看到了白名单外的工具」这一种泄漏（注册表多一个名字不等于可调用，见 options.injected）。
  const modelTools=options.leak?[...visible.tools,{name:'write'}]:visible.tools;
  for(const fn of handlers.get('llm/stream')??[])fn({sessionId:child.id,tools:modelTools},()=>[]);
  if(options.hang)return new Promise(()=>{});
  if(options.fail)throw new Error('模拟调用失败');
  const events=child.session.events;
  events.push({type:'step/start',data:{turn:++turn}},{type:'tool/call',data:{name:'read',callId:'r'+turn}},
   {type:'assistant/message',data:{message:{content:[{type:'text',text:'answer-'+turn}]}}},{type:'turn/end',data:{reason:{kind:options.stopReason??'completed'}}});
 }
 // parentGone：父会话被宿主从 ctx.agents 移除（子会话不因此被回收，见 2026-11-27 复核）。
 const ctx={on,agents:{get:id=>id===parent.session.id?(options.parentGone?undefined:parent):children.get(id)},subagents:{
  async startContinuable(spec){if(options.startDelay)await options.startDelay;
   // startFailReject：还没建出持久会话就失败，childId 不得作废，但首轮规则也没进去。
   if(options.startFailReject)throw new Error('模拟start失败');
   if(options.startDelayReject){await options.startDelayReject;throw new Error('模拟start延迟失败');}
   const c=await materialize(spec.childId,spec.request.toolFilter.allow);c.work=drive(c,spec.request.prompt);c.work.catch(()=>{});return {childId:spec.childId,messageId:'initial'};},
  async sendMessage(_parent,id,content){const c=children.get(id)??await materialize(id,options.allow??[]);c.work=drive(c,content);c.work.catch(()=>{});return 'followup';},
  interrupt(id,auth){
   // 父不在册时宿主只认精确活祖先 ⇒ 拒绝（本轮复核口径）。
   if(options.parentGone)throw new Error('interrupt 需要精确活祖先');
   assert.equal(auth.agent,parent);assert.equal(auth.kind,'ancestor');interrupts.push(id);
  },
  async drainContinuableChildren(_parent,ids){drains.push(...ids);if(options.drainHang)return new Promise(()=>{});if(options.parentGone)throw new Error('drain 授权拒绝：祖先不在 ctx.agents');if(options.drainReject)throw new Error('模拟 drain 失败');for(const id of ids)children.delete(id);}
 }};
 return {ctx,sdk,parent,emit,children,persisted,requests,drains,interrupts,options};
}
const run=(pool,h,key='a',other={})=>pool.run({parent:h.parent,key,prompt:'本轮任务',timeoutMs:1000,...other});

test('同key续接同一childId，各轮只返回当前后缀，不继承父历史',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:[]});
 const a=await run(pool,h),b=await run(pool,h);assert.equal(a.sessionId,b.sessionId);assert.equal(a.fresh,true);assert.equal(b.fresh,false);assert.equal(b.turn,2);assert.equal(b.events.filter(e=>e.type==='tool/call').length,1);assert.equal(b.output,'answer-2');assert.deepEqual(b.tools,[]);assert.equal(a.sticky,false);await pool.dispose();
});
test('冷恢复保持持久childId和本轮事件边界',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk});const a=await run(pool,h);h.children.delete(a.sessionId);const b=await run(pool,h);assert.equal(a.sessionId,b.sessionId);assert.equal(b.events.filter(e=>e.type==='tool/call').length,1);await pool.dispose();
});
test('目标版本或专题任期变化释放旧child，父会话相互隔离',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk});const a=await run(pool,h,'generation1');await pool.retain(h.parent,['generation2']);const b=await run(pool,h,'generation2');assert.notEqual(a.sessionId,b.sessionId);assert(h.drains.includes(a.sessionId));assert.equal(pool.has('generation1'),false);await pool.disposeParent(h.parent);assert.equal(pool.entries.size,0);await pool.dispose();
});
test('轮数和历史预算触发重建，重建前可补充全文输入',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,maxTurns:1});const a=await run(pool,h);const b=await run(pool,h,'a',{beforeTurn:({fresh})=>{assert(fresh);return '完整当前上下文';}});assert.notEqual(a.sessionId,b.sessionId);assert.equal(h.requests[1].prompt,'完整当前上下文');await pool.dispose();
 const h2=fixture();const p2=await createContinuationPool(h2.ctx,{sdk:h2.sdk,maxHistoryChars:20});const c=await run(p2,h2),d=await run(p2,h2);assert.notEqual(c.sessionId,d.sessionId);await p2.dispose();
});
test('模型请求真的带上白名单外工具时拒绝，read白名单禁止write执行',async()=>{
 const h=fixture({leak:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk});await assert.rejects(run(p,h),/白名单/);await p.dispose();
 const h2=fixture({allow:['read']});const p2=await createContinuationPool(h2.ctx,{sdk:h2.sdk,allow:['read']});const a=await run(p2,h2);const c=h2.children.get(a.sessionId);assert.match(c.guard({name:'write'}),/禁止/);assert.equal(c.guard({name:'read'}),undefined);await p2.dispose();
});
test('注册表多出插件与全新工具不再崩：模型不可见、执行被拒，read等必需工具必须具备',async()=>{
 // 2026-11-26 工具集插件给所有会话注入 tool_catalog_gap / tool_catalog_scaffold，旧写法（注册表当白名单）
 // 让焦点检查 / scribe / 观察者一启动就崩；三个名字的硬编码豁免只是暂修。这里用「注入的两个 + 一个将来才会有的新工具名
 // + 真实的写工具 write」验：注册表可见 ≠ 模型可见 ≠ 可执行。
 const injected=['tool_catalog_gap','tool_catalog_scaffold','brand_new_plugin_tool','write'];
 const h=fixture({allow:['read','glob','grep'],injected});
 const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,allow:['read','glob','grep']});
 const a=await run(pool,h);const child=h.children.get(a.sessionId);
 assert.deepEqual(a.registryTools,['brand_new_plugin_tool','glob','grep','read','tool_catalog_gap','tool_catalog_scaffold','write'],'注册表如实列出注入的工具');
 const assembly={tools:child.ctx.tools.schemas(child)};
 const visible=await child.localHandlers.get('system-prompt/assemble')(assembly,{},async()=>assembly);
 assert.deepEqual(visible.tools.map(tool=>tool.name).sort(),['glob','grep','read'],'注入的工具（含 write）不得进模型工具表');
 assert.deepEqual(a.tools,['glob','grep','read'],'实际模型请求里的工具就是白名单集合');
 assert.deepEqual(a.modelTools,undefined,'未经 pre-step 时视图不伪造模型工具集合');
 for(const name of ['tool_catalog_gap','tool_catalog_scaffold','brand_new_plugin_tool','write'])assert.match(child.guard({name}),/禁止/,`${name} 必须不可执行`);
 assert.equal(child.guard({name:'read'}),undefined,'read 必须可执行');
 await pool.dispose();
});
test('缺 read 或工具面少一件时 fail closed，不退回按注册表判',async()=>{
 const noRead=fixture({allow:['read','glob'],omitRead:true});
 const p1=await createContinuationPool(noRead.ctx,{sdk:noRead.sdk,allow:['read','glob']});
 await assert.rejects(run(p1,noRead),/缺少read工具/);await p1.dispose();
 const noGuard=fixture({allow:['read'],missingTool:'guard'});
 const p2=await createContinuationPool(noGuard.ctx,{sdk:noGuard.sdk,allow:['read']});
 await assert.rejects(run(p2,noGuard),/工具面不可核/);await p2.dispose();
});
test('预取消不创建，运行取消和超时撤销身份且有限等待',async()=>{
 const h=fixture({hang:true,drainHang:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,disposeGraceMs:5});const c=new AbortController();c.abort();await assert.rejects(run(p,h,'a',{signal:c.signal}));assert.equal(h.requests.length,0);
 await assert.rejects(run(p,h,'a',{timeoutMs:5}),e=>e.reason==='timeout'&&e.dispose==='unconfirmed');assert.equal(p.entries.size,0);await p.dispose();
});
test('失败和截断不复用脏会话，保留截断输出供上层重试',async()=>{
 const h=fixture({stopReason:'max-tokens'});const p=await createContinuationPool(h.ctx,{sdk:h.sdk});await assert.rejects(run(p,h),e=>e.stopReason==='max-tokens'&&e.output==='answer-1');assert.equal(p.entries.size,0);await p.dispose();
});
test('宿主局部subagent工具从模型schema隐藏，执行guard仍拒绝',async()=>{
 const h=fixture({localSubagent:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk});const a=await run(p,h);
 assert.deepEqual(a.registryTools,['subagent']);assert.deepEqual(a.tools,[]);assert.match(h.children.get(a.sessionId).guard({name:'subagent'}),/禁止/);await p.dispose();
});
test('内部settled通知不作为新用户事件送给父agent',async()=>{
 const h=fixture();const p=await createContinuationPool(h.ctx,{sdk:h.sdk});const a=await run(p,h);let removed;
 const msg={id:'notice',source:{kind:'subagent-settled',senderSessionId:a.sessionId}};
 assert(p.isInternalMessage(msg));await h.emit('agent/inbox/inserted',{agent:{inbox:{remove:id=>{removed=id;}}},message:msg});assert.equal(removed,'notice');assert(!p.isInternalMessage({source:{kind:'user'}}));await p.dispose();
});

test('sticky：轮数与历史预算不换身份，同一childId多轮且只返回本轮后缀',async()=>{
 const h=fixture({allow:['read']});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read'],maxTurns:1,maxHistoryChars:10});
 const a=await run(pool,h),b=await run(pool,h),c=await run(pool,h);
 assert.equal(a.sessionId,b.sessionId);assert.equal(b.sessionId,c.sessionId);
 assert.equal(a.fresh,true);assert.equal(c.fresh,false);assert.equal(c.turn,3);
 assert.equal(c.events.filter(e=>e.type==='tool/call').length,1);assert.equal(c.output,'answer-3');
 assert.equal(c.budget.turnsExceeded,true);assert.equal(c.sticky,true);
 assert.deepEqual(c.tools,['read']);assert.equal(pool.describe('a').status,'ready');
 assert.equal(h.drains.length,0);assert.equal(pool.has('a'),true);
 await pool.dispose();
});
test('sticky：模型路由键序变化不换身份，真实路由变化明确拒绝且不退休',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});
 const a=await run(pool,h,'a',{agentOptions:{provider:'p',model:'m',nested:{a:1,b:2}}});
 // 只有键序不同：必须视为同一路由，不换代、不拒绝。
 const b=await run(pool,h,'a',{agentOptions:{nested:{b:2,a:1},model:'m',provider:'p'}});
 assert.equal(a.sessionId,b.sessionId);assert.equal(b.fresh,false);assert.equal(b.turn,2);
 const before=pool.describe('a').childId;
 await assert.rejects(run(pool,h,'a',{agentOptions:{provider:'p',model:'other'}}),
  e=>e.code==='STICKY_ROUTE_CHANGED'&&e.reason==='route-changed'&&e.sessionId===before&&e.actualRoute!==e.expectedRoute);
 assert.equal(pool.describe('a').childId,before);assert.equal(h.drains.length,0);assert.equal(pool.has('a'),true);
 await pool.dispose();
});
test('sticky：timeout中断并确认停止后保留childId，下一轮继续同一会话',async()=>{
 const h=fixture({hang:true,allow:['read']});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read'],stopGraceMs:60});
 const error=await run(pool,h,'a',{timeoutMs:5}).then(()=>undefined,e=>e);
 assert(error);assert.equal(error.reason,'timeout');assert.equal(error.dispose,'retained');assert.equal(error.sticky,true);
 assert.equal(typeof error.code,'string');assert(error.code.length>0);
 const id=pool.describe('a').childId;assert(error.sessionId===id);
 assert(h.interrupts.includes(id));assert(h.drains.includes(id));
 assert.equal(pool.has('a'),true);assert.equal(pool.describe('a').unstopped,false);
 // 放开夹具：下一轮必须仍用同一 childId（已被 drain 释放，走 sendMessage 冷恢复同一持久会话）。
 h.options.hang=false;delete h.options.drainHang;
 const next=await run(pool,h,'a');
 assert.equal(next.sessionId,id);assert.equal(next.fresh,false);assert.equal(next.turn,1);
 assert.equal(next.output,'answer-1');assert.equal(next.events.filter(e=>e.type==='tool/call').length,1);
 assert.equal(h.requests.filter(r=>r.id===id).length,2);
 await pool.dispose();
});
test('sticky：取消同样确认停止并保留身份，不自动换新',async()=>{
 const h=fixture({hang:true});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:60});
 const controller=new AbortController();
 setTimeout(()=>controller.abort(),5);
 const error=await run(pool,h,'a',{signal:controller.signal,timeoutMs:10000}).then(()=>undefined,e=>e);
 assert(error);assert.equal(error.reason,'aborted');assert.equal(error.dispose,'retained');
 assert.equal(pool.entries.size,1);assert.equal(h.drains.length>0,true);
 assert.equal(pool.describe('a').unstopped,false);assert.equal(pool.has('a'),true);
 controller.abort();
 await pool.dispose();
});
test('sticky：无效结束与空回答不换身份，错误reason不为undefined',async()=>{
 const h=fixture({stopReason:'max-tokens'});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});
 await assert.rejects(run(pool,h),e=>{assert.equal(e.reason,'incomplete');assert.equal(e.stopReason,'max-tokens');assert.equal(e.output,'answer-1');assert.equal(e.dispose,'retained');return true;});
 const id=pool.describe('a').childId;
 await assert.rejects(run(pool,h,'a'),e=>e.sessionId===id&&e.reason==='incomplete');
 assert.equal(pool.describe('a').childId,id);assert.equal(pool.describe('a').turns,0);
 assert.equal(pool.has('a'),true);
 await pool.dispose();
});
test('sticky：未确认停止时拒绝并发与换新，只报一条清晰错误',async()=>{
 const h=fixture({hang:true,drainHang:true});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const error=await run(pool,h,'a',{timeoutMs:5}).then(()=>undefined,e=>e);
 assert(error);assert.equal(error.code,'UNCONFIRMED_STOP');assert.equal(error.reason,'unconfirmed-stop');
 assert.equal(error.dispose,'unconfirmed');assert.equal(pool.describe('a').unstopped,true);
 assert.equal(pool.describe('a').status,'unconfirmed-stop');
 const starts=h.requests.length;
 const again=await run(pool,h,'a').then(()=>undefined,e=>e);
 assert.equal(again.code,'UNCONFIRMED_STOP');assert.equal(h.requests.length,starts);
 assert.equal(pool.entries.size,1);
 const id=pool.describe('a').childId;
 assert(again.message.includes(id));
 await pool.dispose();
});
test('sticky：停止确认只有一个总预算，不叠加成两份宽限',async()=>{
 const h=fixture({hang:true,drainHang:true});const budget=80;
 const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:budget,disposeGraceMs:5000});
 const started=Date.now();
 const error=await run(pool,h,'a',{timeoutMs:1}).then(()=>undefined,e=>e);
 const elapsed=Date.now()-started;
 assert(error);assert.equal(error.code,'UNCONFIRMED_STOP');
 // 至少用掉这份预算（确实等过），且远小于"两份宽限"的 5000ms。
 assert(elapsed>=budget-20,`停止太快，未用满预算：${elapsed}ms`);
 assert(elapsed<2000,`停止确认叠加成了多份宽限：${elapsed}ms`);
 delete h.options.drainHang;
 await pool.dispose();
});
test('sticky：运行中并发调用报BUSY且不退休运行中的身份',async()=>{
 const h=fixture({hang:true});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20});
 const controller=new AbortController();
 const first=run(pool,h,'a',{signal:controller.signal,timeoutMs:10000});
 while(!h.requests.length)await new Promise(r=>setTimeout(r,1));
 const id=pool.describe('a').childId;
 assert.equal(pool.describe('a').status,'running');
 const busy=await run(pool,h,'a').then(()=>undefined,e=>e);
 assert.equal(busy.code,'BUSY');assert.equal(busy.reason,'busy');
 assert.equal(pool.describe('a').childId,id);assert.equal(h.drains.length,0);
 controller.abort();await first.then(()=>{},()=>{});
 assert.equal(pool.has('a'),true);
 await pool.dispose();
});
test('sticky：换代与父销毁仍然退休清理',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});
 const a=await run(pool,h,'gen1');
 const report=await pool.retain(h.parent,['gen2']);
 assert.deepEqual(report.retired,[a.sessionId]);assert.deepEqual(report.unconfirmed,[]);
 assert.equal(pool.has('gen1'),false);assert.equal(pool.describe('gen1'),undefined);
 assert(h.drains.includes(a.sessionId));
 const b=await run(pool,h,'gen2');assert.notEqual(a.sessionId,b.sessionId);
 const gone=await pool.disposeParent(h.parent);
 assert.deepEqual(gone.retired,[b.sessionId]);assert.equal(pool.entries.size,0);
 await pool.dispose();
});
test('sticky：首轮建会话就失败时 fresh 仍为 true，重试仍发全文且 childId 不变',async()=>{
 const h=fixture({startFailReject:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read'],stopGraceMs:50});
 const first=await run(p,h,'a',{beforeTurn:({fresh})=>{assert.equal(fresh,true);return undefined;}}).then(()=>undefined,e=>e);
 assert(first);assert.equal(first.reason,'error');
 const id=p.describe('a').childId;
 assert.equal(p.describe('a').bootstrapDelivered,false);
 assert.equal(p.describe('a').needsBootstrap,true);
 // 第二次仍必须是首轮全文：这条会话从没收到过 prompt，省掉就等于没 bootstrap。
 h.options.startFailReject=false;
 let seen;
 const second=await run(p,h,'a',{beforeTurn:({fresh})=>{seen=fresh;return undefined;}});
 assert.equal(seen,true);assert.equal(second.sessionId,id);assert.equal(second.fresh,true);
 assert.equal(p.describe('a').bootstrapDelivered,true);assert.equal(p.describe('a').needsBootstrap,false);
 await p.dispose();
});
test('sticky：已投递但被取消（turns仍为0）不得再发首轮全文',async()=>{
 const h=fixture({hang:true,allow:['read']});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read'],stopGraceMs:50});
 const controller=new AbortController();setTimeout(()=>controller.abort(),5);
 const error=await run(p,h,'a',{signal:controller.signal,timeoutMs:10000}).then(()=>undefined,e=>e);
 assert(error);assert.equal(error.reason,'aborted');
 const id=p.describe('a').childId;
 assert.equal(p.describe('a').turns,0);assert.equal(p.describe('a').bootstrapDelivered,true);
 h.options.hang=false;
 let seen;
 const next=await run(p,h,'a',{beforeTurn:({fresh})=>{seen=fresh;return undefined;}});
 assert.equal(seen,false,);assert.equal(next.fresh,false);assert.equal(next.sessionId,id);
 assert.equal(next.output,'answer-1');
 await p.dispose();
});
test('sticky：已 materialize 但首轮未被接受时仍算未 bootstrap',async()=>{
 // startContinuable 建出了本地子会话却抛错：会话存在但一条用户消息都没有。
 const h=fixture({allow:['read']});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read'],stopGraceMs:50});
 const original=h.ctx.subagents.startContinuable;
 h.ctx.subagents.startContinuable=async spec=>{h.ctx.subagents.__child=await (async()=>{const events=[];const child={id:spec.childId,session:{id:spec.childId,events,ownEvents:()=>[...events]},ctx:{}};child.ctx.child=child;child.ctx.tools={restrict(){},schemas:()=>[{name:'read'}],presentAs(){},guard(){}};child.localHandlers=new Map();child.ctx.on=(n,f)=>{child.localHandlers.set(n,f);};child.whenIdle=()=>Promise.resolve();h.children.set(spec.childId,child);await h.emit('agent/created',{agent:child});return child;})();throw new Error('接受前失败');};
 const error=await run(p,h,'a').then(()=>undefined,e=>e);
 assert(error);
 // 本地子会话确实建过（失败后被停止确认释放，但身份记得它建过），会话里却没有 user/message。
 assert.equal(p.describe('a').created,true);
 assert.equal(p.describe('a').bootstrapDelivered,false);
 assert.equal(p.describe('a').needsBootstrap,true);
 h.ctx.subagents.startContinuable=original;
 let seen;
 const next=await run(p,h,'a',{beforeTurn:({fresh})=>{seen=fresh;return undefined;}});
 assert.equal(seen,true);assert.equal(next.fresh,true);
 await p.dispose();
});
test('sticky：换代时旧身份停止未确认，同key不得建新身份（不并发）',async()=>{
 const h=fixture({hang:true,drainHang:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const running=run(p,h,'k',{timeoutMs:200}).then(v=>({ok:v}),e=>e);
 while(!h.requests.length)await new Promise(r=>setTimeout(r,1));
 const report=await p.retain(h.parent,[]);
 assert.equal(report.retired.length,0);assert.equal(report.unconfirmed.length,1);
 const ghostId=report.unconfirmed[0];
 assert.equal(p.has('k'),true);assert.equal(p.describe('k').status,'unconfirmed-stop');assert.equal(p.describe('k').childId,ghostId);
 const starts=h.requests.length;
 const again=await run(p,h,'k').then(()=>undefined,e=>e);
 assert.equal(again.code,'UNCONFIRMED_STOP');assert.equal(again.sessionId,ghostId);
 assert.equal(h.requests.length,starts,'旧身份没停就建了新身份');
 assert.equal(p.describe('k').childId,ghostId);
 await running;
 await p.dispose();
});
test('sticky：换代后旧身份未确认停止，换新key也不得并发建新身份',async()=>{
 const h=fixture({hang:true,drainHang:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 // 真实键形如 JSON.stringify([父会话, 主题, 代际])：换代时第 3 段变、前两段不变。
 const g1=JSON.stringify(['parent','topic',1]),g2=JSON.stringify(['parent','topic',2]);
 const running=run(p,h,g1,{timeoutMs:200}).then(v=>({ok:v}),e=>e);
 while(!h.requests.length)await new Promise(r=>setTimeout(r,1));
 // 换代：key 从第 1 代变成第 2 代，旧身份 drain 挂住 ⇒ 墓碑压在旧 key 上。
 const report=await p.retain(h.parent,[g2]);
 assert.equal(report.unconfirmed.length,1);
 const ghostId=report.unconfirmed[0];
 assert.equal(p.has(g1),true);
 // ⛔ key 变了也必须拦：只查同 key 会放行「旧代没停、新代照建」。
 const starts=h.requests.length;
 const blocked=await run(p,h,g2).then(()=>undefined,e=>e);
 assert.equal(blocked.code,'UNCONFIRMED_STOP');assert.equal(blocked.sessionId,ghostId);
 assert.equal(h.requests.length,starts,'旧身份没停就换了新 key 建了新身份');
 assert.equal(p.has(g2),false);
 // 墓碑记在它自己的旧 key 下（has/describe 仍按 key 查），但阻断覆盖同父同主题的换代键。
 assert.equal(p.describe(g1).status,'unconfirmed-stop');
 assert.equal(p.describe(g1).childId,ghostId);
 await running;
 const again=await p.retain(h.parent,[]);
 assert.equal(again.unconfirmed.length,1,'后续 retain 必须继续重核墓碑，不能只拦第一次');
 await p.dispose();
});
test('sticky：正常仍绑定的不同专题身份不被同代旧墓碑误拦',async()=>{
 // 造一个未确认墓碑，然后让另一个专题（同父会话）正常跑：不该被别的专题的旧身份拦住。
 const h=fixture({hang:true,drainHang:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const a1=JSON.stringify(['parent','topic-a',1]),b1=JSON.stringify(['parent','topic-b',1]);
 const running=run(p,h,a1,{timeoutMs:200}).then(v=>({ok:v}),e=>e);
 while(!h.requests.length)await new Promise(r=>setTimeout(r,1));
 const report=await p.retain(h.parent,[b1]);
 assert.equal(report.unconfirmed.length,1);
 await running;
 // 旧身份停不住 ⇒ 同主题换代仍拦（这是本意）；不同专题必须照常跑。
 const blocked=await run(p,h,a1).then(()=>undefined,e=>e);
 assert.equal(blocked.code,'UNCONFIRMED_STOP');
 h.options.hang=false;
 const other=await run(p,h,b1,{timeoutMs:1000});
 assert.equal(other.stopReason,'completed','不同专题应完成而不只是返回带身份的错误');
 assert.notEqual(other.sessionId,report.unconfirmed[0]);
 await p.dispose();
});
test('sticky：白名单与只读核查不放宽，模型真看到白名单外工具与递归委派仍拒绝',async()=>{
 const h=fixture({leak:true});const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,allow:['read','glob','grep']});
 const error=await run(pool,h).then(()=>undefined,e=>e);
 assert(error);assert.match(error.message,/白名单/);assert.equal(typeof error.reason,'string');assert(error.reason.length>0);
 await pool.dispose();
 const h2=fixture({allow:['read']});const p2=await createContinuationPool(h2.ctx,{sdk:h2.sdk,sticky:true,allow:['read']});
 const a=await run(p2,h2);const child=h2.children.get(a.sessionId);
 assert.match(child.guard({name:'write'}),/禁止/);assert.equal(child.guard({name:'read'}),undefined);
 assert.equal(child.guard({name:'subagent'}),'本子会话禁止该工具。');
 await p2.dispose();
});
test('sticky：错误对象统一带code与非空reason',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});
 await assert.rejects(pool.run({parent:h.parent,key:'',prompt:'x'}),e=>e.code==='BAD_KEY'&&e.reason==='invalid-input');
 await assert.rejects(pool.run({parent:h.parent,key:'k',prompt:123}),e=>e.code==='BAD_PROMPT'&&e.reason==='invalid-input');
 await pool.dispose();
 await assert.rejects(run(pool,h),e=>e.code==='POOL_CLOSED'&&e.reason==='closed');
});
test('sticky：dispose报告释放结果并可重复调用',async()=>{
 const h=fixture();const pool=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});
 const a=await run(pool,h);
 const report=await pool.dispose();
 assert.deepEqual(report.retired,[a.sessionId]);assert.deepEqual(report.unconfirmed,[]);
 const again=await pool.dispose();
 assert.deepEqual(again,{retired:[],unconfirmed:[]});
});
test('sticky：内部settled通知不作为新用户事件送给父agent',async()=>{
 const h=fixture();const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true});const a=await run(p,h);let removed;
 const msg={id:'notice',source:{kind:'subagent-settled',senderSessionId:a.sessionId}};
 assert(p.isInternalMessage(msg));await h.emit('agent/inbox/inserted',{agent:{inbox:{remove:id=>{removed=id;}}},message:msg});
 assert.equal(removed,'notice');assert(!p.isInternalMessage({source:{kind:'user'}}));await p.dispose();
});
// ── 2026-11-27：父会话消失（parent-gone）不得当作「已停」 ─────────────────────────
// 假宿主口径：父不在 ctx.agents ⇒ interrupt/drain 都被授权拒绝；宿主不回收子会话。
// 因此「父没了」只能解释为什么确认不了，不能证明子会话停了；判定必须回到 unconfirmed。
test('parent-gone：父不在册且 interrupt/drain 拒绝 ⇒ 未确认停止，不写 stoppedAt，不报已退休',async()=>{
 const h=fixture();const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const key=JSON.stringify(['parent','topic',3]);
 const a=await run(p,h,key);
 h.options.parentGone=true;
 const error=await p.disposeParent(h.parent).then(()=>undefined,e=>e);
 assert(error,'父不在册时释放未确认必须回传错误（否则 scribe-dispose-unconfirmed 诊断永不触发）');
 assert.equal(error.code,'DISPOSE_UNCONFIRMED');assert.equal(error.reason,'unconfirmed-stop');
 assert.deepEqual(error.unconfirmed,[a.sessionId]);
 assert.match(error.message,/父会话/);
 assert.equal(p.has(key),true,'未确认必须留墓碑');
 const d=p.describe(key);
 assert.equal(d.status,'unconfirmed-stop');assert.equal(d.childId,a.sessionId);
 assert.equal(d.stoppedAt,undefined,'没确认停就不能写 stoppedAt');
 assert.equal(d.dispose,'unconfirmed');
 assert(h.children.has(a.sessionId),'假宿主不回收子会话：旧身份应仍在，不能被当成已停');
 await p.dispose();
});
test('parent-gone：同 key 与同 scope 新 generation 都不得建新 child（含同 sessionId 新实例）',async()=>{
 const h=fixture();const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const g1=JSON.stringify(['parent','topic',3]),g2=JSON.stringify(['parent','topic',4]);
 const a=await run(p,h,g1);
 h.options.parentGone=true;
 const report=await p.disposeParent(h.parent).then(()=>undefined,e=>e);
 assert.equal(report.code,'DISPOSE_UNCONFIRMED');
 const starts=h.requests.length,childCount=h.children.size;
 const same=await run(p,h,g1).then(()=>undefined,e=>e);
 assert.equal(same.code,'UNCONFIRMED_STOP','同 key 不得建新身份');
 const next=await run(p,h,g2).then(()=>undefined,e=>e);
 assert.equal(next.code,'UNCONFIRMED_STOP','同父同主题的新代际也不得建新身份');
 // 同一 sessionId 换了 agent 实例：墓碑按父会话 id + 主题认，不看对象相等。
 const parent2={session:{id:'parent'},inbox:{remove(){}}};
 const fresh=await p.run({parent:parent2,key:g2,prompt:'本轮任务',timeoutMs:1000}).then(()=>undefined,e=>e);
 assert.equal(fresh.code,'UNCONFIRMED_STOP','新实例同 scope 也不得绕过');
 assert.equal(h.requests.length,starts,'旧身份没停就建了新身份');
 assert.equal(h.children.size,childCount,'不得多出第二个子会话');
 assert.equal(p.describe(g1).childId,a.sessionId);
 await p.dispose();
});
test('parent-gone：drain 永不返回（超时）⇒ 仍未确认，不得当已停',async()=>{
 const h=fixture({drainHang:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const key=JSON.stringify(['parent','topic',5]);
 const a=await run(p,h,key);h.options.parentGone=true;
 const t0=Date.now();
 const error=await p.disposeParent(h.parent).then(()=>undefined,e=>e);
 assert(error,'超时不是停止证据，必须回传未确认');
 assert.equal(error.code,'DISPOSE_UNCONFIRMED');
 assert.deepEqual(error.unconfirmed,[a.sessionId]);
 assert.match(error.message,/父会话/);
 assert.equal(p.describe(key).stoppedAt,undefined);
 assert.equal(p.has(key),true,'超时也必须留墓碑');
 assert(h.children.has(a.sessionId));
 assert(Date.now()-t0<2000,'不该把超时拖成无限等待');
 await p.dispose();
});
test('父在册但 drain 失败 ⇒ 同样未确认并通过 disposeParent 回传原因（对照）',async()=>{
 const h=fixture({drainReject:true});const p=await createContinuationPool(h.ctx,{sdk:h.sdk,sticky:true,stopGraceMs:20,disposeGraceMs:20});
 const key=JSON.stringify(['parent','topic',6]);
 const a=await run(p,h,key);
 const error=await p.disposeParent(h.parent).then(()=>undefined,e=>e);
 assert(error);assert.equal(error.code,'DISPOSE_UNCONFIRMED');
 assert.deepEqual(error.unconfirmed,[a.sessionId]);
 assert.doesNotMatch(error.message,/父会话已不在/,'父仍在册时不得归因成 parent-gone');
 assert.equal(p.describe(key).status,'unconfirmed-stop');
 await p.dispose();
});

