// GENERATED-BY: DSH agent (2026-11-25 +08:00)
// LAST-EDIT: DSH agent（2026-12-28 +08:00）。核对成功的诊断（focus-checked）增加 ignoredHistory 计数：整条只引用 prior 历史消息 id 的 decision 不落账，这里留痕，便于区分「模型越界引用」与「本批真的没关注」。判断、预算、固定身份与停止边界未改。
// PREVIOUS-LAST-EDIT: DSH agent（2026-12-15 +08:00）。createFocusHook 支持可选 isEnabled(agent) 动态门：停用时 live() 立即为假，在途关注检查不再写入状态或 steer 主会话；未注入保持旧行为。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-29）。关注遗漏提示改新分工：主会话交关注的研究含义、真实原话来源与本轮回应作为增量，由scribe并入第1.1节表格，不要求先手补页；焦判断算法与权限未改。
// PREVIOUS-LAST-EDIT: DSH agent（2026-11-28）。持续身份每轮仍接收完整当前输入，明确禁止以历史替代当前核对来源。
// PREVIOUS-LAST-EDIT: DSH agent (2026-11-25 +08:00)。独立复核后增加换代截止、分批和逐专题故障隔离。
// PURPOSE: 每轮独立核对真实用户关注，有限补写，不写研究页、不新增发布或实验阻断。
// ORIGIN: TOPICS_RUNBOOK.md §11.1；用户2026-11-25要求每轮检查并合并需求补充。
// CUMULATIVE-DELTA: 2026-11-29（关注分流）：新增 repairText 分组提示与 focusPendingScope 接线 —— 只缺聊天回应 ⇒ 只补回复、不写页不提交报告；页面缺内容 ⇒ 交增量由 scribe 并入；需澄清 ⇒ 只问执行相关问题。纯实现细节由核对器判 unrelated，不进提示。此前：2026-11-29：关注补写提示改为「交增量、由scribe并入第1.1节表格」，不要求主会话先手补页；判断、上限、停止与隔离不变。此前：2026-11-28：固定身份续接任务明确当前输入为核对来源，不用历史页面或旧结论替代。初版：固定消息截止、持久预算、版本回核；补换代继承、seq备用、大小分批和故障隔离。
import {randomUUID} from 'node:crypto';
import {sha256,readProjectFile,topicPath,STATUS_READ_SAFETY_BYTES} from './core.mjs';
import {FOCUS_LIMITS,focusPendingScope,focusPrompt,parseFocusResult,nextFocusState,readFocusState,writeFocusState} from './focus.mjs';
import {collectFocusMessages,focusReply,bootstrapFocusMessages} from './focus-events.mjs';
const cursorKey=(parent,generation)=>`${parent}::${generation}`;
export const focusPoolKey=(parent,topic,generation)=>JSON.stringify([parent.session.id,'focus:'+topic,generation]);
const message=text=>({id:randomUUID(),role:'user',content:[{type:'text',text}],source:{kind:'status-focus'}});
/**
 * 轮末关注提示按「要改哪里」分组，不把三种情况混成一句「交报告」：
 * - 只缺聊天回应（reply）⇒ 只补回复，不写页、不提交报告；
 * - 页面确实缺内容（page）⇒ 交增量由 scribe 并入第 1.1 节，不需要先手补页；
 * - 需要澄清（clarify）⇒ 只问影响执行的问题。
 * 纯实现细节在核对器里已判 unrelated，不会进 unfinished，因此不会触发任何提交提示。
 * @param {object} row - 绑定行（用 row.id 标专题）。
 * @param {object[]} unfinished - nextFocusState 给出的未完成关注。
 * @returns {string} 要注入父会话的一条用户消息正文。
 */
function repairText(row,unfinished) {
  const brief=item=>`- ${item.summary}：${item.missing||'请核对页面和本轮回应。'}`;
  const replies=unfinished.filter(item=>focusPendingScope(item)==='reply');
  const pages=unfinished.filter(item=>focusPendingScope(item)==='page');
  const asks=unfinished.filter(item=>focusPendingScope(item)==='clarify');
  const parts=[];
  if(replies.length)parts.push(`这几项现状页已经有对应内容，只是本轮回复没有回应：\n${replies.map(brief).join('\n')}\n请直接在聊天里回答这些关注；不需要为它们改页或提交报告。`);
  if(pages.length)parts.push(`这几项在现状页里还没有对应内容：\n${pages.map(brief).join('\n')}\n请把这几项的研究含义、真实原话来源与本轮回应作为增量交给submit_topic_report，由scribe并入第1.1节表格；不必先手补页。同一需求补充更新原项，不重复列需求。⛔ 提交时机仍按五类重要研究变化自己判断：同阶段合并成一次；没有达到提交条件就继续研究、把证据留着，不要因为出现缺项就当场提交。`);
  if(asks.length)parts.push(`这几项需要先澄清：\n${asks.map(brief).join('\n')}\n只问影响执行的问题，不要推定授权。`);
  return `用户关注检查发现尚未接住的内容（专题${row.id}）：\n${parts.join('\n')}\n关注不是授权。安全停机不等待检查。`;
}
const versionKey=input=>sha256(JSON.stringify([input.batchId,input.status.sha256,input.reply.sha256,input.prior.items,input.prior.pending]));
const validSeq=value=>Number.isSafeInteger(value)&&value>=0;
export function createFocusHook({root,pool,diagnostic=async()=>{},timeoutMs=120000,agentOptions={},readState=readFocusState,writeState=writeFocusState,readPage=async topic=>readProjectFile(root,topicPath(topic),STATUS_READ_SAFETY_BYTES),isEnabled=()=>true}={}) {
  const active=new Set(),boot=new Map(),faults=new Map(),memo=new Map();let closed=false;
  const enabled=typeof isEnabled==='function'?isEnabled:()=>true;
  const diag=async(kind,data)=>{try{await diagnostic(kind,data);}catch{/* 诊断故障不改变核对结果。 */}};
  const eventsOf=agent=>{const events=agent.session.ownEvents?.();if(!Array.isArray(events))throw new Error('宿主未提供真实会话事件，用户关注检查未完成。');return events;};
  const stillBound=(bindings,row)=>bindings().some(b=>b.id===row.id&&b.generation===row.generation);
  function register(agent) {
    try{const events=eventsOf(agent);boot.set(agent.session.id,{ids:bootstrapFocusMessages(events).map(m=>m.id),lastSeen:collectFocusMessages(events).at(-1)?.id});}
    catch(error){boot.set(agent.session.id,{error:String(error.message??error)});}
  }
  async function run({agent,bindings,signal}) {
    const parent=agent.session.id;
    if(closed||signal?.aborted||active.has(parent))return {pending:false,skipped:true};
    active.add(parent);let pending=false,steered=false;
    const gateOn=()=>{try{return enabled(agent)===true;}catch{return false;}};
    const live=row=>!closed&&!signal?.aborted&&stillBound(bindings,row)&&gateOn();
    const steer=(row,text)=>{if(live(row)){agent.steer(message(text));steered=true;}};
    async function failed(row,error,tag='',notify=true) {
      if(!live(row))return;
      pending=true;
      const reason=String(error.message??error),scope=JSON.stringify([parent,row.id,row.generation]),key=JSON.stringify([tag,reason]);
      await diag('focus-failed',{session:parent,topic:row.id,generation:row.generation,reason});
      if(notify&&faults.get(scope)!==key){
        faults.set(scope,key);
        steer(row,`用户关注检查未完成（专题${row.id}）：${reason} 不会把本批消息标成已处理。请核对真实原话与现状页，并说明未完成部分。此项只作补写提示，不新增实验或发布阻断。安全停机立即执行。`);
      }
    }
    try {
      const rows=bindings(),retained=await pool.retain(agent,rows.map(row=>focusPoolKey(agent,row.id,row.generation)));
      const scopes=new Set(rows.map(row=>JSON.stringify([parent,row.id,row.generation])));
      for(const scope of faults.keys())if(JSON.parse(scope)[0]===parent&&!scopes.has(scope))faults.delete(scope);
      for(const [batch,value] of memo)if(value.parentSession===parent&&!scopes.has(JSON.stringify([parent,value.topic,value.generation])))memo.delete(batch);
      if(!rows.length)return {pending:false};
      if(retained.unconfirmed?.length)throw new Error('上一代关注检查尚未确认停止，不启动新的检查。');
      if(boot.get(parent)?.error)throw new Error('挂载时无法建立消息边界：'+boot.get(parent).error);
      const snapshot=eventsOf(agent),all=collectFocusMessages(snapshot),reply=focusReply(snapshot);
      for(const row of rows) {
        if(!live(row))continue;
        let previous,key,runtime,input,priorFinalNotice=false;
        try {
          previous=await readState(root,row.id);key=cursorKey(parent,row.generation);
          const ownHook=previous.hooks[key]??{};
          // 同一父会话重新接手时继承其最近成功截止，不重扫挂载以来的历史。
          const ownCursor=previous.cursors[key];
          const inherited=ownCursor?null:Object.entries(previous.cursors).filter(([,c])=>c.parentSession===parent)
            .sort((a,b)=>String(b[1].checkedAt).localeCompare(String(a[1].checkedAt)))[0];
          const cursor=ownCursor??inherited?.[1],boundaryHook=ownCursor?ownHook:previous.hooks[inherited?.[0]]??ownHook;
          const last=cursor?.lastCheckedMessageId;
          let fresh;
          if(last) {
            const index=all.findIndex(m=>m.id===last);
            if(index>=0)fresh=all.slice(index+1);
            else if(validSeq(boundaryHook.lastCheckedSeq)&&boundaryHook.lastCheckedId===last&&all.every(m=>validSeq(m.seq))&&all.some(m=>m.seq>boundaryHook.lastCheckedSeq)&&snapshot.reduce((min,e)=>validSeq(e.seq)?Math.min(min,e.seq):min,Infinity)<=boundaryHook.lastCheckedSeq+1)fresh=all.filter(m=>m.seq>boundaryHook.lastCheckedSeq);
            else throw new Error('用户消息检查位置已不可读取或序号无法衔接，不能跳过消息或重置为已处理。');
          } else {
            const initial=boot.get(parent),ids=initial?.ids??bootstrapFocusMessages(snapshot).map(m=>m.id);
            const first=all.findIndex(m=>ids.includes(m.id));
            if(first>=0)fresh=all.slice(first);
            else if(initial?.lastSeen){const boundary=all.findIndex(m=>m.id===initial.lastSeen);if(boundary<0)throw new Error('挂载时的用户消息位置已不可读取。');fresh=all.slice(boundary+1);}
            else fresh=initial?all:[];
          }
          const retryHook=ownHook.pending?ownHook:boundaryHook.pending?boundaryHook:{};
          const retryIds=retryHook.lastBatchIds??[],retry=all.filter(m=>retryIds.includes(m.id));
          if(!fresh.length&&retryHook.pending&&retry.length!==retryIds.length)throw new Error('待回核批次的部分真实用户消息已不可读取。');
          let selected=fresh.length?fresh.slice(0,FOCUS_LIMITS.messages):retryHook.pending?retry:[];
          if(!selected.length) {
            if(previous.pending.length){
              pending=true;
              if(!ownHook.terminal){
                const next={...previous,hooks:{...previous.hooks,[key]:{...ownHook,pending:true,terminal:true,inherited:true,lastBatchIds:[]}}};
                if(!live(row))continue;
                await writeState(root,row.id,previous,next);
                steer(row,`专题${row.id}仍有继承的未处理关注。请读取原消息来源，核对现状页并回应。当前没有可核对的新用户消息，不补造原话或自动销账。安全停机立即执行。`);
              }
            }else if(retryHook.pending&&!retryHook.inherited)throw new Error('待处理关注的真实消息不可读取，不能把它当成已完成。');
            continue;
          }
          const page=await readPage(row.id);
          function makeInput(){
            const batchId=sha256(JSON.stringify([parent,row.id,row.generation,selected.map(m=>[m.id,sha256(m.text),m.unavailable])]));
            return {topic:row.id,generation:row.generation,parentSession:parent,batchId,
              messages:selected.map(m=>({...m,at:Number.isFinite(m.at)&&m.at>0?new Date(m.at).toISOString():null})),status:page,reply,prior:previous};
          }
          let prompt,preparationError;
          // 新消息可按字节预算缩成多个完整批次，不截断单条原话、页面或回复。
          for(;;){
            input=makeInput();
            try{
              if(selected.some(m=>m.unavailable?.length))throw new Error('本批用户消息含未解析的图片或附件，无法完整核对关注。请读取真实附件，不得据此判断没有关注。');
              prompt='这是持续关注检查子会话的一次新任务。只用本次输入JSON核对本批消息、当前页面、当前回复和未决项。会话历史不能替代本次来源，也不能免除本批复核。\n'+focusPrompt(input);
              if(Buffer.byteLength(prompt,'utf8')>FOCUS_LIMITS.promptBytes)throw Object.assign(new Error('用户关注检查完整任务超过提示预算。'),{code:'FOCUS_PROMPT_TOO_LARGE'});
              break;
            }catch(error){
              if(error.code==='FOCUS_PROMPT_TOO_LARGE'&&fresh.length&&selected.length>1){selected=selected.slice(0,Math.max(1,Math.floor(selected.length/2)));continue;}
              preparationError=error;break;
            }
          }
          const stored=ownHook.batchId===input.batchId?ownHook:{batchId:input.batchId,attempts:0,nudges:0,terminal:false};
          runtime={...stored};const cached=memo.get(input.batchId);
          if(cached&&(cached.attempts??0)>=(runtime.attempts??0))runtime={...cached};
          priorFinalNotice=Boolean(runtime.finalNotified);
          const checkKey=versionKey(input);
          if(runtime.checkKey===checkKey||runtime.attempts>=3){
            pending=Boolean(runtime.pending)||pending;
            if(runtime.pending&&!runtime.finalNotified){
              runtime.terminal=true;runtime.finalNotified=true;memo.set(input.batchId,{...runtime,parentSession:parent,topic:row.id,generation:row.generation});
              if(!live(row))continue;
              await writeState(root,row.id,previous,{...previous,hooks:{...previous.hooks,[key]:runtime}});
              memo.delete(input.batchId);
              steer(row,`用户关注检查尚未完成（专题${row.id}）。本批已提醒或达到检查预算，不再自动反复检查。请说明尚未写入或回应的关注。安全停机立即执行。`);
            }
            continue;
          }
          runtime.attempts++;runtime.checkKey=checkKey;runtime.lastBatchIds=selected.map(m=>m.id);memo.set(input.batchId,{...runtime,pending:true,terminal:true,parentSession:parent,topic:row.id,generation:row.generation});
          if(preparationError)throw preparationError;
          await diag('focus-started',{session:parent,topic:row.id,generation:row.generation,batch:input.batchId,messageCount:selected.length,hash:page.sha256});
          const checked=await pool.run({parent:agent,key:focusPoolKey(agent,row.id,row.generation),prompt,signal,timeoutMs,agentOptions});
          signal?.throwIfAborted();if(!live(row))continue;
          if(checked.stopReason!=='completed')throw new Error('关注检查器未完成，不能标记消息已处理。');
          const result=parseFocusResult(checked.output,input);
          if((await readPage(row.id)).sha256!==page.sha256||focusReply(eventsOf(agent)).sha256!==reply.sha256)throw new Error('关注检查期间页面或回复变化，结果未记为完成。');
          const next=nextFocusState(previous,input,result),unfinished=next.pending;
          runtime.pending=unfinished.length>0;runtime.error=null;
          const canRepair=runtime.pending&&runtime.nudges<2;
          const sendFinal=runtime.pending&&!canRepair&&!runtime.finalNotified;
          if(canRepair)runtime.nudges++;
          if(sendFinal){runtime.terminal=true;runtime.finalNotified=true;}
          runtime.checkKey=versionKey({...input,prior:next});
          runtime.lastCheckedId=selected.at(-1).id;
          if(validSeq(selected.at(-1).seq))runtime.lastCheckedSeq=selected.at(-1).seq;
          next.hooks={...next.hooks,[key]:runtime};
          if(!live(row))continue;
          previous=await writeState(root,row.id,previous,next);
          memo.delete(input.batchId);if(!live(row))continue;
          pending=runtime.pending||pending;
          await diag('focus-checked',{session:parent,topic:row.id,batch:input.batchId,pending:unfinished.length,ignoredHistory:result.ignored_history.length,checker:checked.sessionId});
          if(sendFinal)steer(row,`用户关注仍有未完成项（专题${row.id}）。本批已用完两次补写机会，不再自动反复检查。请报告未处理的关注。安全停机立即执行。`);
          if(canRepair)steer(row,repairText(row,unfinished));
          if(fresh.length>selected.length&&!runtime.pending)steer(row,`专题${row.id}还有${fresh.length-selected.length}条已到达用户消息等待下一批核对。本批原话未截断。请继续处理后续消息，不要声称已经全部检查。安全停机立即执行。`);
        }catch(error){
          if(!live(row))continue;
          if(runtime&&input){
            runtime.pending=true;runtime.error=String(error.message??error);runtime.terminal=true;runtime.finalNotified=true;memo.set(input.batchId,{...runtime,parentSession:parent,topic:row.id,generation:row.generation});
            try{await writeState(root,row.id,previous,{...previous,hooks:{...previous.hooks,[key]:runtime}});memo.delete(input.batchId);}
            catch(writeError){await diag('focus-state-write-failed',{session:parent,topic:row.id,reason:String(writeError.message??writeError)});}
          }
          await failed(row,error,input?.batchId??all.at(-1)?.id??'empty',!priorFinalNotice);
          // 一个专题的坏状态、缺页或写入冲突，不中断其余绑定专题。
        }
      }
      return {pending,steered};
    }finally{active.delete(parent);}
  }
  return {register,run,
    forget(agent){
      const parent=agent.session.id;boot.delete(parent);
      for(const [batch,value] of memo)if(value.parentSession===parent)memo.delete(batch);
      for(const key of faults.keys())if(JSON.parse(key)[0]===parent)faults.delete(key);
    },
    dispose(){closed=true;boot.clear();memo.clear();faults.clear();}
  };
}
