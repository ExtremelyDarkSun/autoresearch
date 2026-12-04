// GENERATED-BY: DSH agent (2026-11-25 +08:00)
// LAST-EDIT: DSH agent（2026-11-29 14:36 +08:00）。新增关注分流三条回归：只缺聊天回应时只提示补回复（不出现 submit_topic_report、不要求改页）、纯实现细节判 unrelated 不提示、页面确有缺项时提示合并增量并明确「提交时机仍按五类研究变化自己判断」。判断算法与停止边界未改。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。关注补写提示断言改为「交增量由scribe并入第1.1节表格、不必先手补页」，并反向断言不再出现「亲自更新」；判断逻辑未改。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-25 +08:00)。隔离轮末关注检查，不调用真实模型。
// PURPOSE: 验证未改页面、补写回核、持久预算、取消、版本变化与换负责人隔离。
// ORIGIN: 用户2026-11-25要求。
// CUMULATIVE-DELTA: 2026-11-29（关注分流）：夹具新增 reply 模式（页面有逐字来源、missing 空、回复空），并补「只补回复不催报告 / 纯实现细节 unrelated / 页面缺项提示时机由五类研究变化决定」三条回归。此前：2026-11-29：补写提示断言随新分工改为「交增量由scribe并入第1.1节表格、不必先手补页」，反向断言无「亲自更新」。初版：控制器正反例与无新消息去重。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createFocusHook} from './focus-hook.mjs';
import {readFocusState,writeFocusState} from './focus.mjs';
import {sha256} from './core.mjs';
const human=(id,text)=>({type:'user/message',seq:Number(id.replace(/\D/g,'')),time:Date.now(),data:{id,role:'user',content:[{type:'text',text}],source:{kind:'user'}}});
const assistant=text=>({type:'assistant/message',data:{message:{role:'assistant',content:[{type:'text',text}]}}});
async function harness() {
  const base=path.resolve('temp/status-review-tests');await fs.mkdir(base,{recursive:true});
  const root=await fs.mkdtemp(path.join(base,'focus-hook-'));
  let page='# 现状\n',bound=true,generation=1,calls=0,mode='missing',callback=()=>{};
  const events=[human('u1','逐题记录耗时，失败题也要算。'),assistant('暂未补充。')],steering=[];
  const agent={session:{id:'p1',ownEvents:()=>[...events]},steer:m=>steering.push(m)};
  const bindings=()=>bound?[{id:'fixture',generation}]:[];
  const pool={retain:async()=>({unconfirmed:[]}),run:async request=>{
    calls++;await callback();
    if(mode==='bad')return {stopReason:'completed',output:'不合法输出',sessionId:'c1'};
    if(mode==='timeout')return {stopReason:'timeout',output:'',sessionId:'c1'};
    const input=JSON.parse(request.prompt.split('本轮输入JSON：\n')[1]);
    const covered=mode==='covered';
    // reply：页面已有逐字来源、missing 空、回复空 ⇒ 只缺回复（应只提示补回复，不催写页/提交）。
    const replyOnly=mode==='reply';
    const old=input.prior.items[0]?.id??null;
    const d={message_ids:input.messages.map(m=>m.id),kind:mode==='unrelated'?'unrelated':covered?'covered':replyOnly?'new':old?'supplement':'new',item_id:mode==='unrelated'?null:old,
      summary:'逐题记录成功和失败题耗时',quotes:input.messages.map(m=>({message_id:m.id,quote:m.text.slice(0,100)})),
      page_quote:replyOnly?'页面已有这条关注':covered?'逐题记录成功和失败题耗时':null,
      response_quote:replyOnly?null:covered?'已补齐逐题耗时。':null,
      missing:covered||mode==='unrelated'||replyOnly?'':'页面漏记失败题。'};
    return {stopReason:'completed',sessionId:'c1',output:JSON.stringify({batch_id:input.batchId,status_sha256:input.status.sha256,reply_sha256:input.reply.sha256,decisions:[d]})};
  }};
  const options={root,pool,readPage:async()=>({path:'page.md',text:page,sha256:sha256(page)})};
  let hook=createFocusHook(options);hook.register(agent);
  return {root,agent,events,steering,bindings,pool,run:()=>hook.run({agent,bindings,signal:new AbortController().signal}),
    reload(){hook.dispose();hook=createFocusHook(options);hook.register(agent);},
    stop(){hook.dispose();},calls:()=>calls,setMode:x=>mode=x,setPage:x=>page=x,setCallback:x=>callback=x,setBound:x=>bound=x,setGeneration:x=>generation=x,
    state:()=>readFocusState(root,'fixture'),options};
}
test('只缺聊天回应：只提示补回复，不要求写页或提交报告',async()=>{
  const h=await harness();h.setPage('# 现状\n页面已有这条关注。\n');h.setMode('reply');
  assert.equal((await h.run()).pending,true);
  assert.equal(h.calls(),1);
  const text=h.steering[0].content[0].text;
  assert.match(text,/现状页已经有对应内容/);
  assert.match(text,/不需要为它们改页或提交报告/);
  assert.doesNotMatch(text,/submit_topic_report/, '只缺回复不能催提交报告');
  assert.doesNotMatch(text,/由scribe并入/, '只缺回复不能要求改页');
  assert.doesNotMatch(text,/亲自更新/);
  assert.equal((await h.state()).pending[0].reason,'reply_missing');
});
test('纯实现细节判 unrelated：不建关注、不提示写页、不催提交',async()=>{
  const h=await harness();h.setMode('unrelated');
  assert.equal((await h.run()).pending,false);
  assert.equal(h.steering.length,0);
  assert.equal((await h.state()).pending.length,0);
});
test('页面确有缺项：提示合并增量，并明确提交时机仍按五类研究变化自己判断',async()=>{
  const h=await harness();await h.run();
  const text=h.steering[0].content[0].text;
  assert.match(text,/还没有对应内容/);
  assert.match(text,/submit_topic_report/);
  assert.match(text,/提交时机仍按五类重要研究变化自己判断/);
  assert.match(text,/没有达到提交条件就继续研究/);
  assert.match(text,/同阶段合并/);
  assert.equal((await h.state()).pending[0].reason,'missing');
});

test('未改页面也检查，原批补写后无新用户消息仍回核',async()=>{
  const h=await harness();assert.equal((await h.run()).pending,true);assert.equal(h.calls(),1);assert.match(h.steering[0].content[0].text,/由scribe并入第1\.1节表格/);assert.match(h.steering[0].content[0].text,/不必先手补页/);assert.doesNotMatch(h.steering[0].content[0].text,/亲自更新/);
  h.setMode('covered');h.setPage('# 现状\n逐题记录成功和失败题耗时\n');h.events.push(assistant('已补齐逐题耗时。'));
  assert.equal((await h.run()).pending,false);assert.equal(h.calls(),2);assert.equal((await h.state()).pending.length,0);
  await h.run();assert.equal(h.calls(),2,'不变输入不得重复跑模型');
});
test('同批重载不重复检查，未修订时最终说明一次而非无限补写',async()=>{
  const h=await harness();await h.run();h.reload();await h.run();await h.run();
  assert.equal(h.calls(),1);assert.equal(h.steering.length,2);assert.match(h.steering[1].content[0].text,/尚未完成/);
});
test('同批最多两次补写、三次检查，改页也不能无限重试',async()=>{
  const h=await harness();await h.run();h.setPage('改了一句但未补需求。');await h.run();h.setPage('又改一句仍未补需求。');await h.run();
  h.setPage('继续改页。');h.reload();await h.run();
  assert.equal(h.calls(),3);assert.equal(h.steering.filter(m=>m.content[0].text.includes('由scribe并入第1.1节表格')).length,2);
  assert.equal(h.steering.length,3);
});
test('先发最终说明再改页回核，也只发一次最终说明',async()=>{
  const h=await harness();await h.run();await h.run();
  h.setPage('第一次补写仍不完整。');await h.run();h.setPage('第二次补写仍不完整。');await h.run();
  h.reload();await h.run();assert.equal(h.calls(),3);assert.equal(h.steering.length,3);
  assert.equal(h.steering.filter(m=>m.content[0].text.includes('由scribe并入第1.1节表格')).length,2);
  assert.equal(h.steering.filter(m=>/尚未完成|仍有未完成项/.test(m.content[0].text)).length,1);
});
test('跨轮补充更新同关注，保留原消息来源和稳定身份',async()=>{
  const h=await harness();await h.run();const first=(await h.state()).items[0];
  h.events.push({type:'turn/end'},human('u2','每道题还要区分成功和失败。'),assistant('正在补充。'));await h.run();
  const state=await h.state();assert.equal(state.items.length,1);assert.equal(state.items[0].id,first.id);
  assert.deepEqual(new Set(state.items[0].refs.map(r=>r.message_id)),new Set(['u1','u2']));
});
test('检查期间新用户消息留到下一批，不推进未来消息位置',async()=>{
  const h=await harness();let once=true;h.setCallback(()=>{if(once){h.events.push(human('u2','再加每题峰值内存。'));once=false;}});
  await h.run();assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u1');
  await h.run();assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u2');
});
test('取消/无绑定不发检查，不阻碍已取消或安全退出',async()=>{
  const h=await harness();const abort=new AbortController();abort.abort();
  await createFocusHook(h.options).run({agent:h.agent,bindings:h.bindings,signal:abort.signal});
  h.setBound(false);await h.run();assert.equal(h.calls(),0);
});
test('检查途中换负责人丢弃结果，不写状态不提示旧负责人',async()=>{
  const h=await harness();h.setCallback(()=>h.setBound(false));await h.run();
  assert.equal((await h.state()).revision,0);assert.equal(h.steering.length,0);
});
test('检查途中页面变化、格式失败、超时均不推进用户消息位置',async()=>{
  for(const mode of ['changed','bad','timeout']) {
    const h=await harness();if(mode==='changed')h.setCallback(()=>h.setPage('检查过程中变了。'));else h.setMode(mode);
    await h.run();const state=await h.state();assert.deepEqual(state.cursors,{});assert.equal(h.steering.length,1);
    await h.run();assert.equal(h.calls(),mode==='changed'?2:1,'同失败版本不自动重试，变更版本可用剩余预算回核');
  }
});
test('挂载时没有本轮消息，之后到达的真人消息仍被核对',async()=>{
  const h=await harness();h.events.push({type:'turn/end'});h.reload();await h.run();assert.equal(h.calls(),0);
  h.events.push(human('u2','本轮关注失败题耗时。'),assistant('还没写。'));await h.run();assert.equal(h.calls(),1);
  assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u2');
});
test('未解析图片不会被静默当成没有用户关注',async()=>{
  const h=await harness();h.events[0].data.content.push({type:'image',url:'fixture.png'});await h.run();
  assert.equal(h.calls(),0);assert.equal((await h.state()).revision,1);assert.deepEqual((await h.state()).cursors,{});
  assert.match(h.steering[0].content[0].text,/未解析的图片或附件/);
});
test('已处理cursor消失、损坏状态和未确认旧检查停止均明确失败',async()=>{
  const h=await harness();await h.run();h.events.splice(0,1);assert.equal((await h.run()).pending,true);assert.match(h.steering.at(-1).content[0].text,/不可读取/);
  const other=await harness();other.pool.retain=async()=>({unconfirmed:['old']});await assert.rejects(other.run(),/尚未确认停止/);assert.equal(other.calls(),0);
});
test('同父会话换代继承成功截止，不重扫挂载以来的旧批',async()=>{
  const h=await harness();h.setMode('unrelated');await h.run();
  h.events.push({type:'turn/end'},human('u2','本轮仍无新增要求。'),assistant('已确认。'));h.setGeneration(2);
  await h.run();const state=await h.state();assert.equal(state.cursors['p1::2'].lastBatchMessageIds.length,1);
  assert.deepEqual(state.cursors['p1::2'].lastBatchMessageIds,['u2']);assert.equal(h.calls(),2);
  await h.run();assert.equal(h.calls(),2);
});
test('超过200条的新消息分批，消息不截断也不提前销账',async()=>{
  const h=await harness();h.events.length=0;h.reload();h.setMode('unrelated');
  for(let n=1;n<=250;n++)h.events.push(human('u'+n,'本条不增加研究要求。'));
  h.events.push(assistant('已回应。'));await h.run();
  assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u200');assert.match(h.steering.at(-1).content[0].text,/50条/);
  await h.run();assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u250');assert.equal(h.calls(),2);
});
test('总提示超8MiB自适应缩批，不缩页或截断单条用户原话',async()=>{
  const h=await harness();h.events.length=0;h.reload();h.setMode('unrelated');h.setPage('#\n'+'p'.repeat(2*1024*1024-2));
  for(let n=1;n<=140;n++)h.events.push(human('u'+n,'a'.repeat(64000)));
  h.events.push(assistant('已回应。'));await h.run();
  assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u70');assert.equal(h.calls(),1);
  await h.run();assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u140');assert.equal(h.calls(),2);
});
test('一个专题状态损坏不跳过其它绑定专题，写回冲突也继续检查',async()=>{
  for(const failure of ['read','write']){
    const h=await harness(),logs=[];
    const hook=createFocusHook({...h.options,diagnostic:async(kind,data)=>logs.push({kind,...data}),
      readState:async(root,topic)=>{if(topic==='broken'&&failure==='read')throw new Error('状态损坏');return readFocusState(root,topic);},
      writeState:async(root,topic,previous,next)=>{if(topic==='broken'&&failure==='write')throw new Error('CAS写入冲突');return writeFocusState(root,topic,previous,next);}});
    hook.register(h.agent);
    await hook.run({agent:h.agent,bindings:()=>[{id:'broken',generation:1},{id:'fixture',generation:1}],signal:new AbortController().signal});
    assert.equal(h.calls(),failure==='read'?1:2);assert.ok((await h.state()).cursors['p1::1']);
    assert.ok(logs.some(e=>e.kind==='focus-failed'&&e.topic==='broken'));
    if(failure==='write')assert.ok(logs.some(e=>e.kind==='focus-state-write-failed'));
  }
});
test('持久消息ID不在当前前缀时，凭已配对seq核对后续而不回扫',async()=>{
  const h=await harness();h.setMode('unrelated');await h.run();
  h.events.splice(0,h.events.length,human('u2','这是后续消息。'),assistant('已回应。'));await h.run();
  assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u2');assert.equal(h.calls(),2);
});
test('存储截止比当前全部seq都大时明确报缺，不静默得到无新消息',async()=>{
  const h=await harness();h.events[0].seq=10;h.setMode('unrelated');await h.run();
  h.events.splice(0,h.events.length,human('u2','后续但序号倒退的错误事件。'),assistant('已回应。'));await h.run();
  assert.equal(h.calls(),1);assert.equal((await h.state()).cursors['p1::1'].lastCheckedMessageId,'u1');assert.match(h.steering.at(-1).content[0].text,/无法衔接/);
});
test('挂载时宿主事件接口不可读则明确报错，不吞掉消息边界失败',async()=>{
  const h=await harness();let readable=false;const original=h.agent.session.ownEvents;
  h.agent.session.ownEvents=()=>readable?original():undefined;
  const hook=createFocusHook(h.options);hook.register(h.agent);readable=true;
  await assert.rejects(hook.run({agent:h.agent,bindings:h.bindings,signal:new AbortController().signal}),/挂载时无法建立消息边界/);assert.equal(h.calls(),0);
});
test('检查途中取消或插件卸载不落状态、不继续提示',async()=>{
  for(const mode of ['abort','dispose']){
    const h=await harness(),controller=new AbortController(),hook=createFocusHook(h.options);hook.register(h.agent);
    h.setCallback(()=>{if(mode==='abort')controller.abort();else hook.dispose();});
    await hook.run({agent:h.agent,bindings:h.bindings,signal:controller.signal});
    assert.equal((await h.state()).revision,0);assert.equal(h.steering.length,0);
  }
});
