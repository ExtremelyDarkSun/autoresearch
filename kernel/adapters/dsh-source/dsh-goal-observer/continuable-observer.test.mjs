// GENERATED-BY: session-<redacted> (2026-11-21)
// LAST-EDIT: 2026-12-12 r485：取消后重新登记等实际 spawn，不改次数/取消/超时判据。
// CUMULATIVE-DELTA: r485：整组失败 1!==2 后，确认 pre-step 与持久化后发送不同步；
//   复用 untilSpawned 的 6 秒上限，超限仍失败；生产实现未改。
// CUMULATIVE-DELTA-PREV: 2026-12-10（r98 goal-contract-marker）：新增 1 条 canonical 专题 marker 正反控用例
//   （半角冒号 / 半角句点 / 全角点 / 缺空格 / 缺句号 / 无 prefix 都必须 null；合法全角仍成功；同专题跨
//   goal/revision 身份不变；普通 goal 不误识别）。既有断言一条未删未改；⛔ 未部署、未跑真实宿主。
// LAST-EDIT: DSH agent（2026-12-10）。§15.10 发行目录布局用例改为从**真实模块目录**构造 temp 夹具（不再假设 cwd/install 存在）：
//   三个模块按 install/dsh-goal-observer/releases/<sha256>/ 复制，夹具根放公共仓库锚点，并把真实 dsh-status-review/binding.mjs
//   放到夹具 install/dsh-status-review/ 供 projectRoot 路径解析；判据仍是「按 projectRoot 动态 import 真实 boundTopics，
//   拿到 topic-unbound 而不是 binding-read-failed」。既有断言一条未删未改；⛔ 未部署、未读 session、未真发飞书、未跑实验。
// CUMULATIVE-DELTA: 2026-12-10：只改该发行布局夹具的来源与根位置（不依赖 cwd 下的 install/ 目录）；其余用例与判据不动。
// PREVIOUS-LAST-EDIT: DSH agent 的框架维护子会话（2026-11-29 17:1x +08:00）。结果导向批：默认工作顺序改成条件满足优先做实际实验
//   并核验产物，准备只在指向具体实验障碍时算工作，主 agent 自述的授权阻碍按待核实声明处理，真实异步作业允许等待，
//   确缺权限只给一次完整可决请求。新增 5 条回归：①实际 `observerInput` 输入策略（note 写实验优先/阻碍核查、材料
//   guidance 真的进入输入、旧默认清单消失）；②实际 pre-step 交付（等待式指令换成实验优先回退，上层强制文本仍在）；
//   ③正反例（具体实验/真实作业等待/指向障碍的准备型指令原样保留，只有原地等待回退，锁住「不写关键字分类器」）；
//   ④故障维修任务同步口径；⑤负例（新口径没有放宽真机验证、预算、重启、线上提交与受控入口）。
//   同日复核收紧：把「缺证据就按既有权限直接执行」改成「缺证据只核一次原始入口，不推定缺权限也不推定已获批」，
//   ①⑤两条同步加断言（未知不得变成许可）；观察者改相对导入后由安装器用例验证 release 副本。
//   同日恢复接线：新增 14 条跨层回归 —— 可证恢复/ live·unknown 保持 / 盘面 child 不符 / 无本轮取证不复用旧结论 /
//   写盘点宿主复核 / 写盘前出现新版本 / hold+盘面健康（同 child、换 child 各正反例）/ 健康行 child 冲突（旧池不跑也不写回）；
//   （真实池）新实例本轮写回并冷续接；冻结按池隔离（热重载副本能正常写新墓碑）。⛔ 未部署、未跑真实实验；cwd 一律仓库根。
//   改前件 archive/research_progress_20261129/continuable-observer.test.mjs（逐字节一致，sha256 c1e5dea5…），未覆盖既有用例。
// PREVIOUS-LAST-EDIT: DSH agent session-d8eb689259a0 的测试子会话（2026-11-29）。按用户新口径改测试，不删用例：
//   **沉默只放权推进，不批准申请；不推进不得作为超时默认。** 所有 ask 超时一律 allowed=false / continueWork=true，
//   普通送达项 verdict=delegated-progress、selectedOption=null（不再有「按默认处理 / 按第一项执行 / 已允许」）；
//   线上提交、重启授权、不可解析选项、payload 截断、送达失败/未确认、事件落盘失败只拦各自申请，仍继续权限内工作。
//   改动范围：①更新所有依赖旧「确认送达即按默认处理」的断言（改判据，不删用例）；②新增 hold 首项 / 全 hold /
//   空选项 / yes=批准也不批 / 人工 hold / 暂停不恢复 / 无送达与写失败继续工作 / 导出函数 nonProgressOption 与
//   askDefaultPlan / 卡片与回退文本文案 / 超时 source 形状 / 事件字段等场景；③头部留痕。
//   ⛔ 未部署、未真发飞书、未跑实验；只跑离线 node --test（本套 77/77；日志 temp/goal_observer_verification/observer-delegated-progress-20261129.log）。
//   改前件 archive/progress-default-20261129/continuable-observer.test.mjs（逐字节一致，sha256 416ba7d2…），未覆盖。
// PREVIOUS-LAST-EDIT: session-<UUID> 的维护子会话（DSH agent，2026-11-28 11:2x +08:00）。问人链路联动修复批（离线四套 109/109；log temp/goal_observer_verification/observer-ask-link-20261128_3fc625f2.txt）：更新旧断言（永不代批收窄为重启授权/线上提交，花钱/注册/绑卡/验证码/开关机改为确认送达后可默认；receipt 改 close + 严格外层 JSON/inner.data.message_id；ask 状态改多条并记录 events.jsonl），并新增 18 条回归：跨轮只投一次、自动来源（status-review/plugin:tool-catalog 等）不取消、真人 user 取消为 handled、并发 ask 互不吞、同 q 不同 options 并存、revision 变化不投、回执事件可读、exit0 无 message_id 不默认、持久写失败不静默批准、暂停→同 revision 重 arm 旧 timeout 作废、热重载拒旧实例、终态去重、长问题尾部金额/截断、pendingAsks 传观察者、材料优先声明、暂停/卸载 identity 语义、普通提交/注册工具/安全关机负例、card 失败回退 text 必须带完整有序 options（含第一项金额）、text 超安全上界截断则禁默认。此前（2026-11-27 P2-1 闭合）：
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 18:1x +08:00）。复核第二轮 P1-1：补三条用例（无=字符串/`{key,label}`/缺 key 的标签都要识别红线且卡片参数不丢标签；读不出标签的选项一律需真人；原始 options 的红线送达成功后仍永不代批且发送参数保留原标签）。⛔ 未改既有用例。改前件 archive/rootcause_20261127_0c6fc9d1_round4/。
// PREVIOUS-LAST-EDIT: session-<UUID> 的框架子会话（DSH agent，2026-11-27 17:1x +08:00）。按独立复核 P1/P2 补七条聚焦用例（金额/关机写法逐字、options-only 红线解析与送达后不代批、金额类送达后不代批、无来源消息时 outcome=null 与 previousInstruction.outcome=null、有来源消息的回归锁）。⛔ 未改既有用例。改前件 archive/rootcause_20261127_0c6fc9d1/。
// PREVIOUS-LAST-EDIT: session-<redacted>（子会话，2026-11-27）。主复核批：维修任务并入 enter decision（不只写 session）、next 只调一次、ask 红线分类（requiresHuman/旧式文本识别）与送达门控（未送达不代批）、已确认送达才默认允许。改前件 archive/rootcause_20261127_459de28f/。
// PURPOSE: 观察者续接接线、JSON重试、专题键、问人通道、身份持久化、证据面保真与故障维修路径回归。
// ORIGIN: 现行观察者generate和parseDecision公开接口。
// CUMULATIVE-DELTA: 2026-11-29（结果导向的研究进展）：新增 5 条 —— ①实际 observerInput 输入策略（note 的实验优先与阻碍核查、材料 guidance 进入输入、旧默认清单不在）；②实际 pre-step 交付的等待式回退文本；③正反例：具体实验/真实作业等待/指向障碍的准备型指令原样保留，只有原地等待回退；④故障维修任务同步口径；⑤负例：上层强制（真机验证/预算/重启/线上提交/受控入口）没有被新口径放宽。
// CUMULATIVE-DELTA-PREV: 2026-11-29（沉默只放权推进）：旧「确认送达后按第一项默认处理」语义全部作废，既有 67 条用例全部保留（其中 12 条按新判据改写断言，不删用例），
//   新增 10 条用例（覆盖 12 个场景编号）：㊷hold 首项超时也不批且按钮仍发给真人；㊸全 hold 选项同样不选任何按钮；㊹空选项不再「无选项视为该事项放行」；
//   ㊺yes=批准也不产生批准；㊻人工 hold（窗口内真人回复）取消为 handled 且不投超时；㊼人工 hold 之后队列旧结论作废、真人消息不被吞、不 resume；
//   ㊽暂停/disarm 下不投递且不恢复；㊾无送达仍继续权限内工作但不批；㊿事件落盘失败仍继续工作但不批；51 超时 source 形状（allowed=false/continueWork=true/selectedOption=null）；
//   52 导出 nonProgressOption/askDefaultPlan 单测与卡片/回退文本文案；53 ask-timeout 事件字段（allowed=false/continueWork=true/selectedOption=null）。
// CUMULATIVE-DELTA-PREV: 2026-11-28（问人链路联动修复）：新增 18 条 —— ㉔普通跨轮超时只投一次；㉕自动来源不取消/真人 user 取消为 handled 且非批准；㉖并发 ask 互不吞；㉗同 q 不同 options 并存；㉘revision 变化不投；㉙回执事件（ask-created/ask-send/ask-timeout/ask-delivered）可读；㉚exit0 无 message_id 不默认；㉛持久写失败不静默批准；㉜暂停→同 revision 重 arm 旧 timeout 作废；㉝热重载拒旧实例；㉞终态去重不重发；㉟长问题尾部金额保留/超长截断不默认；㊱pendingAsks 传观察者；㊲材料两小时口径不是本计时器的优先声明；㊳暂停/卸载 identity 语义不变；㊴普通提交/submit_topic_report/注册工具/安全关机负例；㊵card 确认失败回退 text 必须带完整有序 options（第一项金额必须实际可见）才允许默认；㊶text 回退超安全上界截断 ⇒ payloadTruncated、送达也不默认。同时按新口径改旧断言（两类永不代批、receipt 结构、close 结算、多条 ask）。此前（2026-11-27 第六批 · P2-1 闭合）：㉒墓碑连续 3 轮（mock 每轮 >5 分钟）只一条可见安全保持说明、第 2/3 轮不再发、0 维修/0 飞书/0 新 run；㉓append 退路对照（next 返回 reject ⇒ 既有 session.append 只一条、下一轮不再发）。此前（第六批）：⑱真实池 busy 卸载 + drain 成功 → 二次落盘 busy:false/stopUnconfirmed:false 且重载续接同一 childId（fresh=false）；⑲对照：父已释放 ⇒ 墓碑落盘、重载只留墓碑不新建 child；⑳首轮 turns=0（成功/未确认）都落盘；㉑已知墓碑连续轮只写一条诊断、不调 pool.run/不维修/不发飞书；并修旧用例「卸载后 busy:true」断言（busy 不再当停止结论）。更早：⑦单次调用参数/工具结果截断后早期失败仍在证据面；⑧上一轮指令与其后工具调用/失败进入下一轮输入、handled 回显；⑨故障维修任务进入本次 enter decision；…⑰等待窗口内用户暂停 ⇒ 不投递不代批。
// CUMULATIVE-DELTA-PREV: 2026-11-27（主复核批）：⑦单次调用参数/工具结果截断后早期失败仍在证据面；⑧上一轮指令与其后工具调用/失败进入下一轮输入、handled 回显；⑨故障维修任务**进入本次 enter decision.messages**（不只写 session）、next 只调一次、已调 next 后异常不再重复 next、paused/disarmed 不注入；⑩超时走 followup 只投一次且不 append；⑪paused/过期轮不投递；⑫card 确认失败只回退一次 text、card 成功不回退；⑬送达失败/未确认一律未获批准、不把沉默当授权；⑭可默认项确认送达才写已确认送达；⑮硬红线 requiresHuman 即使送达成功也永不代批；⑯旧式 ask 中英文本保守识别红线；⑰等待窗口内用户暂停 ⇒ 不投递不代批。此前：⑤非 armed 改 park 断言；⑥身份落盘-恢复用例；①专题键；②ask 解析；③问人流程；④activation-changed 语义。
import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,rm} from 'node:fs/promises';import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {generate,parseDecision,apply,topicOf,observerKey,instructionOutcome,humanOnlyQuestion,restartOnlyQuestion,submitOnlyQuestion,nonProgressOption,askDefaultPlan,observerInput,__setObserverSpawn,__resetObserverNotifyThrottle,normalizeQuestions,questionBlock,questionNotifyPlan,questionFingerprint,createQuestionHook,questionHandoffFailureText} from './continuable-observer.mjs';
import {createContinuationPool} from './continuable.mjs';
import {projectRoot} from './framework-input.mjs';
const goal={id:'g',revision:1,objective:'[观察者]验证夹具'};
const topicGoal={id:'g1',revision:1,objective:'[观察者] 专题：trace-waste。目标：测试'};
const agent={id:'p',session:{id:'p',header:{cwd:'C:/fixture-outside-project'},requestHeader:()=>({config:{provider:'fake',model:'model'}}),snapshotEvents:()=>[]}};
const config={timeoutMs:1000,maxTokens:1000,contextChars:24000,askTimeoutMs:60};
function fixture(responses){const runs=[],retains=[],resets=[],parks=[],restores=[];const entries=new Map(),durable=new Map();return {runs,retains,resets,parks,restores,entries,durable,pool:{retain:async(p,keys)=>retains.push(keys),reset:async key=>resets.push(key),isInternalMessage:m=>m?.source?.kind==='subagent-settled',park:async key=>{parks.push(key);const e=entries.get(key);if(e){entries.delete(key);durable.set(key,e);return {parked:true}}return {parked:false,reason:'missing'}},restore:(key,snap)=>{restores.push([key,{...snap}]);durable.set(key,{id:snap.childId,turns:snap.turns,historyChars:snap.historyChars,route:snap.route,retired:false,busy:false,key});return {restored:true}},entries,durable,run:async args=>{runs.push(args);const r=responses.shift();if(r instanceof Error)throw r;entries.set(args.key,{id:'child-observer',key:args.key,turns:runs.length,historyChars:0,route:'',retired:false,busy:false});durable.delete(args.key);return {sessionId:'child-observer',turn:r?.turn??runs.length,fresh:runs.length===1,output:r?.output??r,empty:r?.empty,emptyReason:r?.emptyReason};}}};}
const ctx={logger:{warn(){},info(){}}};
const call=(h,g=goal,round=1)=>generate(ctx,agent,g,{round},[],config,new AbortController().signal,h.pool);
test('每轮同一观察者key，记录实际observerSession',async()=>{
 const h=fixture(['{"action":"continue","instruction":"核实结果"}','{"action":"complete","evidence":"夹具已验收"}']);
 const a=await call(h),b=await call(h,goal,2);assert.equal(a.observerSession,'child-observer');assert.equal(b.observerTurn,2);assert.equal(h.runs[0].key,h.runs[1].key);assert.equal(h.runs[0].parent,agent);assert.match(h.runs[0].prompt,/不执行工具/);assert.deepEqual(h.runs[0].agentOptions,{provider:'fake',model:'model',maxTokens:1000});
});
test('2026-11-22：专题键跨 goal、revision 不换观察者；换专题才换人',async()=>{
 const h=fixture(['{"action":"continue","instruction":"a"}','{"action":"continue","instruction":"b"}','{"action":"continue","instruction":"c"}','{"action":"continue","instruction":"d"}']);
 await call(h,topicGoal);
 await call(h,{...topicGoal,revision:2});
 await call(h,{...topicGoal,id:'g2'});
 assert.equal(h.runs[0].key,h.runs[1].key);assert.equal(h.runs[1].key,h.runs[2].key);
 await call(h,{...goal,revision:2});
 assert.equal(h.runs[3].key,observerKey(goal));assert.notEqual(h.runs[3].key,h.runs[0].key);
});
test('专题标记解析：标记得 topic，无标记回落 goal.id',()=>{
 assert.equal(topicOf('[观察者] 专题：trace-waste。目标：x'),'trace-waste');
 assert.equal(topicOf('[观察者]验证夹具'),null);
 assert.deepEqual(JSON.parse(observerKey(topicGoal)),['goal-observer-topic','trace-waste']);
 assert.deepEqual(JSON.parse(observerKey(goal)),['goal-observer-goal','g']);
});
test('canonical 专题 marker 正反控：只认全角冒号+中文句号，半角/变体一律回落 goal.id（2026-12-10）',()=>{
 assert.equal(topicOf('[观察者] 专题：demo-topic。目标：全角'),'demo-topic');
 for(const bad of ['[观察者] 专题: demo-topic。目标：半角冒号',
                   '[观察者] 专题: demo-topic. 目标：半角句点',
                   '[观察者] 专题：demo-topic．目标：全角点',
                   '[观察者]专题：demo-topic。目标：缺空格',
                   '[观察者] 专题：demo-topic目标：缺句号',
                   '专题：demo-topic。目标：无 prefix']){
  assert.equal(topicOf(bad),null,'不应被当成规范专题 marker：'+bad);
 }
 const a={id:'g1',revision:1,objective:'[观察者] 专题：demo-topic。目标：甲'};
 const b={id:'g2',revision:7,objective:'[观察者] 专题：demo-topic。目标：乙（已改 revision）'};
 assert.deepEqual(JSON.parse(observerKey(a)),['goal-observer-topic','demo-topic']);
 assert.equal(observerKey(a),observerKey(b),'同专题跨 goal/revision 换了观察者身份');
 assert.notEqual(observerKey(a),observerKey({...a,objective:'[观察者] 专题：other-topic。目标：甲'}),'不同专题共用了观察者身份');
 assert.deepEqual(JSON.parse(observerKey({id:'g9',revision:1,objective:'[观察者] 普通任务（无专题标记）'})),['goal-observer-goal','g9'],'普通 goal 被误识别成专题');
});
test('非法JSON与max-tokens沿用两次重试规则并带简短反馈',async()=>{
 for(const bad of ['{"action":',Object.assign(new Error('截断'),{stopReason:'max-tokens',output:'{"action":'})]){
 const h=fixture([bad,'{"action":"continue","instruction":"读取证据"}']);const a=await call(h);assert.equal(a.decision.action,'continue');assert.equal(h.runs.length,2);assert.match(h.runs[1].prompt,/上一次/);}
});
test('两次非法输出后丢弃观察者会话，运行错误不伪装成完成',async()=>{const h=fixture(['no json','invalid']);await assert.rejects(call(h),/合法 JSON/);assert.equal(h.resets.length,1);const h2=fixture([new Error('模拟取消')]);await assert.rejects(call(h2),/模拟取消/);assert.equal(h2.runs.length,1);});
test('原有三态及按action要求字段的行为不变',()=>{assert.equal(parseDecision('{"action":"continue","instruction":"推进"}').evidence,'');assert.equal(parseDecision('{"action":"pause","evidence":"须问真人"}').action,'pause');assert.throws(()=>parseDecision('{"action":"complete"}'),/evidence/);});
test('ask宽松解析：合法条目保留、坏条目丢弃、截断到3条；submit=线上提交类；complete忽略ask',()=>{
 const d=parseDecision('{"action":"continue","instruction":"继续零GPU","ask":[{"q":"要不要提交线上版本","options":["yes=提交","no=不提"],"submit":true},{"q":"批不批第三次审计"},{"q":"x"},{"bad":1},{"q":"多余的第三条之后"}]}');
 assert.equal(d.ask.length,3);
 assert.deepEqual(d.ask[0].options,['yes=提交','no=不提']);assert.equal(d.ask[0].submit,true);assert.equal(d.ask[1].submit,false);
 const legacy=parseDecision('{"action":"continue","instruction":"x","ask":[{"q":"旧字段兼容","options":["yes=批准"],"spend":true,"kind":"submit"}]}');
 assert.equal(legacy.ask[0].submit,true);
 const c=parseDecision('{"action":"complete","evidence":"验收齐","ask":[{"q":"不应出现"}]}');assert.deepEqual(c.ask,[]);
 const none=parseDecision('{"action":"continue","instruction":"x","ask":"坏类型"}');assert.deepEqual(none.ask,[]);
});

test('新观察者续接请求仍逐轮携带本项目的五份原文材料',async()=>{
 const h=fixture(['{"action":"continue","instruction":"核批准"}']);
 const local={...agent,session:{...agent.session,header:{cwd:projectRoot}}};
 await generate(ctx,local,goal,{round:1},[],config,new AbortController().signal,h.pool);
 const input=JSON.parse(h.runs[0].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.equal(input.frameworkExpectations.status,'ready');assert.equal(input.frameworkExpectations.materials.length,5);
});
function runtimeFixture(pool,opts={}){
 const handlers=new Map();const appended=[];const spawned=[];const followups=[];const events=opts.events??[];
 let current={...topicGoal,phase:'active',activation:'armed',roundsStarted:0};
 const base={...agent,session:{...agent.session,append:(type,data)=>{appended.push({type,data});events.push({seq:events.length+1,type,data})},id:'p',header:{cwd:'C:/fixture-outside-project'},requestHeader:()=>({config:{provider:'fake',model:'model'}}),snapshotEvents:()=>events}};
 const theAgent=opts.followup?{...base,followup:message=>followups.push(message)}:base;
 if(opts.spawn)__setObserverSpawn(opts.spawn(spawned));
 else __setObserverSpawn((bin,argv)=>{spawned.push(argv);return {on(){},unref(){}}});
 const effects=[];
  const runtime={...ctx,on(name,fn){handlers.set(name,fn);return ()=>{};},provide(){},effect(fn){effects.push(fn);return ()=>{};},get:opts.get??(()=>undefined),agents:{get:()=>theAgent},goals:{get:()=>current,disarm(){throw new Error('测试不许改goal');},pause(){throw new Error('不许pause');},resume(){throw new Error('不许resume');},block(){throw new Error('不许block');}}};
 return {effects,handlers,appended,spawned,followups,runtime,theAgent,pool,events,get current(){return current},set current(v){current=v}};
}
async function preStepRound(h,round=1){
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round};const message={id:'g'+round,source,content:[]};
 return await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>({kind:'enter',messages:[message]}));
}
async function preStepAsk(h,decision){
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round:1};const message={id:'g1',source,content:[]};
 const result=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>({kind:'enter',messages:[message]}));
 // 2026-11-28：发送前会先 await ask 事件落盘（防暂停/取消后仍发卡），spawn 是异步的；等一小段再断言。
 await new Promise(r=>setTimeout(r,25));
 return result;
}
// ══ 2026-12-11（r234）：异步结算按真实状态同步，不靠固定 sleep ══
// 实测机制：ask timer 是真实 setTimeout（会被负载推迟）、超时/回执要先写 events.jsonl 再造消息、
// identity.json 落盘是「读-改-写」整文件；固定 wait(60~140ms) 只是碰运气。下面只等真实状态出现，
// 等待有上限，超限明确 fail。⛔ 不改任何断言/业务判据，也不靠放大 sleep 掩盖时序。
const sleepMs = ms => new Promise(resolve => setTimeout(resolve, ms));
async function untilAsync(check, ms = 6000, label = '异步状态') {
 const start = Date.now();
 while (Date.now() - start < ms) { const hit = await check(); if (hit) return hit; await sleepMs(20); }
 assert.fail(`${label} 未在 ${ms}ms 内出现（只等真实状态，超限即失败）`);
}
async function untilSpawned(h, count = 1, ms = 6000) {
 const ok = await until(() => h.spawned.length >= count, ms);
 assert.ok(ok, `等待第 ${count} 条发送进程启动超时（实际 ${h.spawned.length}）`);
}
async function untilEvent(diagnosticsPath, predicate, ms = 6000, label = '审计事件') {
 return untilAsync(async () => (await askEvents(diagnosticsPath)).find(predicate) ?? false, ms, label);
}
async function askCreatedEvent(diagnosticsPath) {
 return untilEvent(diagnosticsPath, event => event.kind === 'ask-created', 6000, 'ask-created 事件');
}
// 真人/暂停事件要发生在「仍在窗口内」时，先取 ask-created 的 deadlineAt 作证据；但确认送达成功后
// recordSendResult 会把 deadline 推到「确认送达 + askTimeoutMs」，慢发送时初始 deadlineAt 不再是真实上界。
// ask-send 事件的 at 由 appendObserverEvent 在 appendFile 前打时间戳，且经 queueAskEvent→persistChain 排在
// recordSendResult 的确认时刻之后（at 只可能更晚）⇒ 用 同 askId 的成功 send.at + 显式 askTimeoutMs 作保守上界。
// 取消后条目已非 pending，recordSendResult 不会再延长 deadline；所以先等「取消已写事件」再取上界即为完整集合。
async function waitPastDeadline(diagnosticsPath, created, {askTimeoutMs, expectDelivered = false, marginMs = 250} = {}) {
 assert.ok(Number.isSafeInteger(created?.deadlineAt), 'ask-created 缺 deadlineAt：无法判定真实窗口上界（判测试失败，不静默返回）');
 assert.ok(Number.isSafeInteger(askTimeoutMs), 'waitPastDeadline 需要显式 askTimeoutMs 才能算送达后的真实 deadline');
 const askId = created.askId ?? created.id;
 const events = await askEvents(diagnosticsPath);
 const sends = events.filter(event => event.kind === 'ask-send' && event.askId === askId && event.ok === true && event.messageId);
 if (expectDelivered) assert.ok(sends.length >= 1, '期望的成功送达 ask-send 事件没有落盘：无法证明已过「送达后」真实 deadline');
 let bound = created.deadlineAt;
 for (const send of sends) {
  const at = Date.parse(send.at);
  assert.ok(Number.isFinite(at), 'ask-send 缺可解析 at：无法判定送达后的真实 deadline');
  bound = Math.max(bound, at + askTimeoutMs);
 }
 const left = bound + marginMs - Date.now();
 if (left > 0) await sleepMs(left);
}
async function untilIdentity(identityPath, check, ms = 8000, label = 'identity.json 落盘') {
 const start = Date.now();
 while (Date.now() - start < ms) {
  try { const doc = JSON.parse(await readFile(identityPath, 'utf8')); if (check(doc)) return doc; } catch { /* 写盘中间态：重试 */ }
  await sleepMs(20);
 }
 assert.fail(`${label} 未在 ${ms}ms 内达到期望状态（只轮询真实盘面）`);
}
// 2026-11-28：发送结算改 close + 结构化回执。mock 必须同时支持 stdout/stderr data 与 close。
function receiptSpawn(spawned){
 return (bin,argv)=>{spawned.push(argv);const h={};(spawned.handlers??=[]).push(h);return {
  stdout:{on:(ev,fn)=>{h['stdout:'+ev]=fn}},
  stderr:{on:(ev,fn)=>{h['stderr:'+ev]=fn}},
  on(ev,fn){h[ev]=fn},unref(){}}};
}
// 真实 feishu_send.py `_emit()` 形状：外层 JSON 的 stdout 是 lark-cli 的 JSON 字符串，
// message_id 在 **inner.data.message_id**（不是 inner.message_id）。
function feishuOuter({messageId='om_test_0001',returncode=0,innerOk=true,argv=['--commit','text','--note','message_id=om_fake_in_note']}={}){
 const inner=JSON.stringify(innerOk?{ok:true,data:{message_id:messageId}}:{ok:false,code:2,msg:'rejected'});
 return JSON.stringify({mode:'commit',sent:true,returncode,argv,stdout:inner,stderr:''});
}
function emitReceipt(spawned,index,{messageId='om_test_0001',returncode=0,exitCode=0,rawPayload}={}){
 const h=(spawned.handlers??=[])[index]??{};
 h['stdout:data']?.(Buffer.from(rawPayload ?? feishuOuter({messageId,returncode})));
 h.close?.(exitCode,null);
}
function emitStderr(spawned,index,text){const h=(spawned.handlers??[])[index]??{};h['stderr:data']?.(Buffer.from(text));}
test('问人流程：带选项走card、无选项走text、红线项永不代批、沉默只放权推进不批准任何选项',async()=>{
 __resetObserverNotifyThrottle();
 const pool=fixture(['{"action":"continue","instruction":"继续零GPU工作","evidence":"需要人决定：批不批第三次审计、要不要抬高上限","ask":[{"q":"要不要批准 exp-246 的第三次审计（约¥18）","options":["yes=批准","no=不批"]},{"q":"审阅600秒上限要不要抬高"}]}']).pool;
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool});
 await h.handlers.get('agent/inbox/inserted')({agent:h.theAgent,message:{source:{kind:'subagent-settled',senderSessionId:'x'}}});
 const decision=await preStepAsk(h);
 assert.equal(h.spawned.length,2);
 assert.equal(h.spawned[0][2],'card');assert.ok(h.spawned[0].includes('--commit'));
 const di=h.spawned[0].indexOf('--decision-id');assert.match(h.spawned[0][di+1],/^observer-trace-waste-[0-9a-f]{12}-1$/,'decision_id 含稳定 askId，不再只按轮号');
 assert.ok(h.spawned[0].includes('yes=批准'));assert.ok(h.spawned[0].includes('no=不批'));
 // 「约¥18」命中「需真人留意」标注；卡片与文本都不得再写「按默认处理 / 不回复即自动允许」。
 assert.ok(h.spawned[0].join(' ').includes('需真人'),'金额类要标成需真人留意');
 const cardArgs=h.spawned[0].join(' ');
 assert.doesNotMatch(cardArgs,/不回复即自动允许|按默认处理/,'卡片不得写沉默即批准');
 assert.match(cardArgs,/沉默只表示放权推进，不批准申请/,'卡片要写沉默不批');
 assert.match(cardArgs,/不自动选择任何按钮，不默认 hold/,'卡片要写不自动选按钮');
 assert.ok(h.spawned[1].includes('text'));assert.ok(h.spawned[1].join(' ').includes('600秒上限'));
 assert.match(h.spawned[1].join(' '),/沉默只表示放权推进，不批准申请/);
 assert.match(h.spawned[1].join(' '),/答复窗口 \d+ 秒；期间也继续已授权工作/,'发送文本写答复窗口');
 assert.doesNotMatch(h.spawned[1].join(' '),/默认等/,'不再写「默认等」');
 const askNotice=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask');
 assert.ok(askNotice);assert.match(askNotice.data.content[0].text,/本轮登记了 2 个待决事项，正在准备发送/);
 assert.match(askNotice.data.content[0].text,/被去重而未 spawn 的同题不算发送、也不算送达/);
 assert.match(askNotice.data.content[0].text,/从该条确认送达（拿到 message_id）之后给予完整答复时间/);
 assert.match(askNotice.data.content[0].text,/无人回复表示放权推进，不是批准申请/,'问人公告写沉默不批');
 assert.match(askNotice.data.content[0].text,/等待回复期间继续已授权工作/);
 const observation=decision.messages.find(m=>m.source.kind==='goal-observer');
 assert.match(observation.content[0].text,/待真人决定的事项正在登记和发送，送达以回执为准/);
 assert.match(observation.content[0].text,/需真人留意/);
 assert.match(observation.content[0].text,/沉默表示放权推进，不批准任何选项，不自动 hold/);
 assert.match(observation.content[0].text,/等待回复期间也继续已授权工作/);
 await new Promise(r=>setTimeout(r,140));
 // 两个未决 ask 各自独立超时：互不吞（旧实现 36 条 ask 只有 3 条超时）。
 const timeouts=h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.equal(timeouts.length,2,'两个未决 ask 各自独立超时');
 assert.notEqual(timeouts[0].data.source.askId,timeouts[1].data.source.askId,'每条 ask 独立 askId');
 const moneyTimeout=timeouts.find(x=>x.data.content[0].text.includes('第三次审计'));
 assert.ok(moneyTimeout,'金额类那条也要有自己的超时结论');
 assert.match(moneyTimeout.data.content[0].text,/送达未确认，不把沉默当授权/);
 assert.doesNotMatch(moneyTimeout.data.content[0].text,/已确认送达，按默认处理/,'没拿到回执不能当默认');
 assert.doesNotMatch(moneyTimeout.data.content[0].text,/已自动允许/);
 for(const timeout of timeouts){
   assert.match(timeout.data.content[0].text,/仅在同 goal id=/, '结论都写明作用域');
   assert.equal(timeout.data.source.allowed,false,'超时结论永不产生批准');
   assert.equal(timeout.data.source.continueWork,true,'超时结论只放权继续权限内工作');
   assert.match(timeout.data.content[0].text,/申请未获批准/);
 }
});
test('线上提交类超时按未批：submit=true 的问题不自动允许',async()=>{
 __resetObserverNotifyThrottle();
 const pool=fixture(['{"action":"continue","instruction":"继续准备","evidence":"需要人决定：线上提交","ask":[{"q":"要不要提交这版到线上","options":["yes=提交","no=不提"],"submit":true}]}']).pool;
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool});
 await preStepAsk(h);
 assert.ok(h.spawned[0].join(' ').includes('线上提交类：不回复即不批'));
 const observation=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask');
 assert.match(observation.data.content[0].text,/线上提交类/);
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.ok(timeout);assert.match(timeout.data.content[0].text,/线上提交类按未批/);assert.doesNotMatch(timeout.data.content[0].text,/已自动允许/);
});
 test('同问不重发；窗口内真人输入取消为 handled 且不写超时；取消后同题可重新登记',async()=>{
 __resetObserverNotifyThrottle();
 const dir=askEventDir('cancel-window');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const decisionJson='{"action":"continue","instruction":"继续","evidence":"需要人决定：同一条","ask":[{"q":"批不批第三次审计","options":["yes=批准"]}]}';
 const pool=fixture([decisionJson,decisionJson,decisionJson]).pool;
 const h=runtimeFixture(pool);
 // r234：两次真实 pre-step 本身就要几十毫秒，60ms 窗口会在真人输入前先到期（实测取消那刻已过 deadline）。
 // 窗口放大到 400ms，并用 ask-created 的 deadlineAt 证明真人输入确实发生在窗口内；判据不变。
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:400,diagnosticsPath},{createContinuationPool:async()=>pool});
 await preStepAsk(h);
 assert.equal(h.spawned.length,1,'首次登记发一条');
 // 同题（同 q 同 options）下一轮仍在未决 ⇒ 不重发、不重置窗口
 await preStepAsk(h);
 assert.equal(h.spawned.length,1,'同题未决不重发、不重置窗口');
 const created=await askCreatedEvent(diagnosticsPath);
 assert.ok(Date.now()<created.deadlineAt,'两次 pre-step 后必须仍在默认真人窗口内（否则测的不是「窗口内取消」）');
 // 窗口内真人输入 ⇒ 取消为 handled（不是批准），不写超时提示
 await h.handlers.get('agent/inbox/inserted')({agent:h.theAgent,message:{source:{kind:'user'},content:[]}});
 await untilEvent(diagnosticsPath,event=>event.kind==='ask-cancelled'&&event.reason==='human-input'&&event.status==='handled',6000,'真人输入取消为 handled');
 await waitPastDeadline(diagnosticsPath, created, {askTimeoutMs:400});
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0);
 // 取消不是「无声永久去重」：同题再次被问会重新登记为新的 pending（有状态）。
 await preStepAsk(h);
 // pre-step 不等待持久化后异步发送；用真实 spawn（6 秒上限）代替依赖固定 25ms。
 await untilSpawned(h,2);
 assert.equal(h.spawned.length,2,'取消后同题允许重新登记，不被旧记录静默吞掉');
});
test('实际pre-step用续接结果形成独立来源指令，goal计数变更不重建身份',async()=>{
 const f=fixture(['{"action":"continue","instruction":"核对证据","evidence":"夹具"}']);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round:1};const message={id:'g1',source,content:[]};
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>({kind:'enter',messages:[message]}));
 const observation=decision.messages.find(m=>m.source.kind==='goal-observer');assert(observation);assert.equal(observation.source.observerSession,'child-observer');assert.equal(observation.source.observerTurn,1);
 h.current={...h.current,roundsStarted:1};await h.handlers.get('goal/changed')({agent:h.theAgent});assert.deepEqual(f.retains.at(-1),[observerKey(h.current)]);
 h.current={...h.current,revision:2};await h.handlers.get('goal/changed')({agent:h.theAgent});assert.deepEqual(f.retains.at(-1),[observerKey(h.current)]);assert.equal(f.retains.at(-1)[0],observerKey({...h.current,revision:1}));
 h.current={...h.current,activation:'disarmed'};await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});assert.equal(f.parks.length,1);assert.equal(f.parks.at(-1),observerKey(h.current));
 // 恢复 armed 后 goal/changed 仍 retain 同键；再变非 armed（phase=paused）走挂起不释放。
 h.current={...h.current,activation:'armed'};const parkKey=observerKey(h.current);await h.handlers.get('goal/changed')({agent:h.theAgent});assert.deepEqual(f.retains.at(-1),[parkKey]);
 h.current={...h.current,phase:'paused'};await h.handlers.get('goal/changed')({agent:h.theAgent});assert.equal(f.parks.at(-1),parkKey);assert.equal(f.parks.length,2);
});
test('身份落盘-冷恢复：成功轮后写 identity.json，新实例 restore 同一 childId',async()=>{
 const identityPath=path.join(projectRoot,'temp/goal_observer_verification/identity-fixture-'+Math.random().toString(36).slice(2,8)+'.json');
 const f=fixture(['{"action":"continue","instruction":"核对","evidence":"夹具"}']);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath},{createContinuationPool:async()=>f.pool});
 await preStepAsk(h);
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 assert.ok(disk.topics[observerKey(topicGoal)]);
 assert.equal(disk.topics[observerKey(topicGoal)].childId,'child-observer');
 assert.equal(disk.topics[observerKey(topicGoal)].turns,1);
 // 模拟插件热重载：新实例（新 runtime）从盘面恢复同一身份。
 const f2=fixture(['{"action":"continue","instruction":"接续","evidence":"夹具"}']);
 const h2=runtimeFixture(f2.pool);
 await apply(h2.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath},{createContinuationPool:async()=>f2.pool});
 assert.deepEqual(f2.restores.map(x=>x[0]),[observerKey(topicGoal)]);
 assert.equal(f2.restores[0][1].childId,'child-observer');
 assert.equal(f2.restores[0][1].turns,1);
 await preStepAsk(h2);
 assert.equal(f2.runs[0].key,observerKey(topicGoal));
});

// ══════════════ 2026-11-27 根因回归（session-<redacted>）══════════════
function eventsAgent(events){
 const runs=[];const entries=new Map();
 const pool={retain:async()=>{},reset:async()=>{},isInternalMessage:()=>false,entries,durable:new Map(),
  run:async args=>{runs.push(args);const r=fixtureResponses.shift();if(r instanceof Error)throw r;return {sessionId:'child',turn:runs.length,fresh:runs.length===1,output:r}}};
 const a={...agent,session:{...agent.session,snapshotEvents:()=>events}};
 return {runs,agent:a,pool};
}
let fixtureResponses=[];
function genFixture(responses,events=[]){fixtureResponses=responses;return eventsAgent(events)}
test('2026-11-27：单次调用参数与工具结果截断，早期失败不再被挤出证据面',async()=>{
 const huge='x'.repeat(60000);
 const events=[
  {seq:1,type:'tool/call',data:{name:'read',arguments:'{"path":"A"}',callId:'c1'}},
  {seq:2,type:'tool/result',data:{message:{content:[{type:'text',text:'R102 拒发：引号配相错位'}],source:{callId:'c1'}},error:{name:'Error',code:'FAILED',message:'R102 拒发'}}},
  // 最后一次是巨型调用：旧实现会把 60k 参数原样塞进 24k 窗口，把上面那条失败挤掉。
  {seq:3,type:'tool/call',data:{name:'write',arguments:JSON.stringify({path:'a.txt',body:huge}),callId:'c2'}},
 ];
 const h=genFixture(['{"action":"continue","instruction":"先修 R102"}'],events);
 const cfg={...config,contextChars:3000};
 await generate(ctx,h.agent,topicGoal,{round:1},[],cfg,new AbortController().signal,h.pool);
 const input=JSON.parse(h.runs[0].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.match(input.recentEvents,/R102 拒发/,'早期失败必须还在证据面里');
 const lines=input.recentEvents.split('\n');
 const writeLine=lines.find(l=>l.includes('a.txt'));
 assert.ok(writeLine,'巨型调用本身仍在（只是被截断）');
 assert.ok(writeLine.length<1200,`单次调用行被截断（实际 ${writeLine.length} 字）`);
 assert.ok(input.recentEvents.length<=3400,`证据面受 contextChars 约束（实际 ${input.recentEvents.length}）`);
 assert.match(input.note,/单次调用参数与单条工具结果另有上限/);
});
test('2026-11-27（主复核2）：20KB 工具结果首行报错与尾部 output.path/验收字段同时可见，总长仍受限',async()=>{
 const firstLine='tool_exec 失败 rc=2：R102 引号配相错位';
 const tailJson='\n{"output":{"path":"temp/tool_exec/exp-246/run-7/result.json","preview":"rc=2 前 40 行已截"},"acceptance_instruction":"取回前先核 path 与 acceptance_instruction，再判是否重跑","returncode":2}';
 const filler='A'.repeat(20000);
 const events=[
  {seq:1,type:'tool/call',data:{name:'tool_exec',arguments:'{"script":"run.sh"}',callId:'c1'}},
  {seq:2,type:'tool/result',data:{message:{content:[{type:'text',text:firstLine+'\n'+filler+tailJson}],source:{callId:'c1'}},error:{name:'Error',code:'REMOTE_EXIT_2',message:firstLine}}},
 ];
 const h=genFixture(['{"action":"continue","instruction":"按 path 取回并核验收"}'],events);
 const cfg={...config,contextChars:24000,argChars:400,resultChars:2000};
 await generate(ctx,h.agent,topicGoal,{round:1},[],cfg,new AbortController().signal,h.pool);
 const input=JSON.parse(h.runs[0].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 const recent=input.recentEvents;
 // 头：首行报错还在
 assert.match(recent,/R102 引号配相错位/,'首行报错必须可见');
 // 尾：结果契约三件都在
 assert.match(recent,/temp\/tool_exec\/exp-246\/run-7\/result\.json/,'尾部 output.path 必须可见');
 assert.match(recent,/acceptance_instruction/,'尾部验收字段名必须可见');
 assert.match(recent,/取回前先核 path 与 acceptance_instruction/,'尾部验收提醒原文必须可见');
 // 明确标注截断，并且总长受限
 assert.match(recent,/…\[截断\d+字\]…/,'截断必须写明丢弃字数');
 assert.ok(recent.length<=24000,`证据面受 contextChars 约束（实际 ${recent.length}）`);
 const resultLine=recent.split('\n').find(l=>l.includes('result.json'));
 assert.ok(resultLine,'结果行仍在证据面里');
 // 按行解析：契约字段在字符串里（JSON 转义过），同时核这一行的 text 严格 ≤ resultChars
 const row=JSON.parse(resultLine);
 assert.match(row.text,/"path":"temp\/tool_exec\/exp-246\/run-7\/result\.json"/);
 assert.match(row.text,/"acceptance_instruction":"取回前先核 path 与 acceptance_instruction，再判是否重跑"/);
 assert.match(row.text,/"returncode":2\}/);
 assert.ok(row.text.length<=2000,`单条结果正文有界（实际 ${row.text.length} 字）`);
 assert.equal(row.error.code,'REMOTE_EXIT_2');
 assert.match(row.error.message,/R102 引号配相错位/);
 // 短结果不该被加截断标记（避免误伤）
 const short=genFixture(['{"action":"continue","instruction":"x"}'],[
  {seq:1,type:'tool/result',data:{message:{content:[{type:'text',text:'ok\n{"output":{"path":"temp/a/result.json"}}'}],source:{callId:'c9'}}}},
 ]);
 await generate(ctx,short.agent,topicGoal,{round:1},[],{...config,resultChars:2000},new AbortController().signal,short.pool);
 const shortInput=JSON.parse(short.runs[0].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.match(shortInput.recentEvents,/temp\/a\/result\.json/);
 assert.doesNotMatch(shortInput.recentEvents,/…\[截断/,'没超上限就不许加截断标记');
});
test('2026-11-27：上一轮指令与其后的工具调用/失败进入下一轮输入，handled 回显',async()=>{
 const events=[
  {seq:1,type:'user/message',data:{source:{kind:'goal',round:1},content:[{type:'text',text:'objective'}]}},
  {seq:2,type:'user/message',data:{source:{kind:'goal-observer'},content:[{type:'text',text:'第一步：读 A'}]}},
  {seq:3,type:'tool/call',data:{name:'read',arguments:'{"path":"A"}',callId:'c1'}},
  {seq:4,type:'tool/result',data:{message:{content:[{type:'text',text:'文件不存在'}],source:{callId:'c1'}},error:{name:'Error',code:'ENOENT',message:'文件不存在'}}},
  {seq:5,type:'assistant/message',data:{message:{content:[{type:'text',text:'先读 A 失败了，需要确认路径'}]}}},
 ];
 const f=fixture(['{"action":"continue","instruction":"第一步：读 A"}','{"action":"continue","instruction":"改用 B 路径再读","handled":"上一条已做但失败：A 不存在"}']);
 const h=runtimeFixture(f.pool,{events});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 await preStepRound(h,1);
 h.current={...h.current,roundsStarted:1};
 const decision=await preStepRound(h,2);
 const input=JSON.parse(f.runs[1].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.equal(input.previousInstruction.instruction,'第一步：读 A');
 assert.ok(input.previousInstruction.outcome.toolCalls.some(x=>x.startsWith('read(')),'上一条指令之后的工具调用要在 outcome 里');
 assert.equal(input.previousInstruction.outcome.failureCount,1);
 assert.match(input.previousInstruction.outcome.failed[0],/文件不存在/);
 assert.match(input.previousInstruction.outcome.lastAssistantText,/先读 A 失败/);
 const observation=decision.messages.find(m=>m.source.kind==='goal-observer');
 assert.match(observation.content[0].text,/上一指令核对：上一条已做但失败/);
});
test('2026-11-27：指令 outcome 只取上一条观察者指令之后的事件',()=>{
 const session={snapshotEvents:()=>[
  {seq:1,type:'tool/call',data:{name:'old',arguments:'{}',callId:'c0'}},
  {seq:2,type:'user/message',data:{source:{kind:'goal-observer'},content:[{type:'text',text:'新指令'}]}},
  {seq:3,type:'tool/call',data:{name:'new',arguments:'{}',callId:'c1'}},
 ]};
 const outcome=instructionOutcome(session);
 assert.equal(outcome.sinceSeq,3);
 assert.deepEqual(outcome.toolCalls,['new({})']);
 assert.equal(outcome.failureCount,0);
});
test('2026-11-27：故障写「交主 agent 维修」任务并进入本次 enter decision.messages，连续两次才自行发飞书',async()=>{
 __resetObserverNotifyThrottle();
 const f=fixture([new Error('模拟故障A'),new Error('模拟故障B'),'{"action":"continue","instruction":"观察者恢复后继续"}']);
 const h=runtimeFixture(f.pool,{followup:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 // 第 1 轮失败：维修任务必须出现在 returned decision.messages 里（不是只写 session）
 const decision=await preStepRound(h,1);
 assert.equal(decision.kind,'enter');
 const repair=decision.messages.find(m=>m.source.kind==='goal-observer-error');
 assert.ok(repair,'维修任务必须并入本次 enter decision');
 assert.match(repair.content[0].text,/派独立修复子会话/);
 assert.match(repair.content[0].text,/framework_repair/,'必须指向可执行的修复委派入口，不许只说「自己修」');
 assert.doesNotMatch(repair.content[0].text,/先自己修/,'旧口径「先自己修」不得残留');
 assert.match(repair.content[0].text,/不授予任何新权限/);
 assert.match(repair.content[0].text,/不得因这条提示 resume 或重启已暂停的 goal/);
 assert.ok(decision.messages.some(m=>m.id==='g1'),'原 goal 轮消息仍在');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'注入成功就不再重复写会话');
 assert.equal(h.spawned.length,0,'第一次失败不该叫人');
 assert.equal(h.followups.length,0,'故障不得唤醒任何新轮');
 // 第 2 轮再失败：故障路径自己发飞书（不依赖成功观察者）
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 assert.equal(h.spawned.length,1);
 assert.ok(h.spawned[0].includes('text'));
 assert.match(h.spawned[0].join(' '),/观察者自己出故障/);
 // 第 3 轮观察者恢复：输入里带上一次故障
 h.current={...h.current,roundsStarted:2};
 await preStepRound(h,3);
 const input=JSON.parse(f.runs[2].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.equal(input.observerLastFailure.failures,2);
 assert.match(input.observerLastFailure.reason,/模拟故障B/);
});
test('2026-12-02：观察者故障走 frameworkRepair 服务真派工（wait:false、不阻塞、消息写明已提交）',async()=>{
 __resetObserverNotifyThrottle();
 const calls=[];
 const service={submit:options=>{calls.push(options);return Promise.resolve({ok:true,requestId:'fr-0123456789ab',status:'dispatched',dedupe:'started',childId:'child-repair'});}};
 const f=fixture([new Error('模拟故障A')]);
 const h=runtimeFixture(f.pool,{get:name=>name==='frameworkRepair'?service:undefined});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const decision=await preStepRound(h,1);
 const repair=decision.messages.find(m=>m.source.kind==='goal-observer-error');
 assert.ok(repair,'故障必须先交给主 agent 一个可执行任务');
 assert.equal(calls.length,1,'故障路径必须真调一次 frameworkRepair.submit');
 assert.equal(calls[0].parent,h.theAgent);
 assert.equal(calls[0].wait,false,'派工不得阻塞本轮 goal');
 assert.equal(calls[0].input.capability,'framework-defect');
 assert.match(calls[0].input.original_operation,/第 1 轮观察调用/);
 assert.match(calls[0].input.error_output,/模拟故障A/);
 assert.match(repair.content[0].text,/已把同一问题提交给宿主 frameworkRepair 服务/);
 assert.match(repair.content[0].text,/ready-for-parent-retry/,'必须写明子会话最多到待复试，不是恢复');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'注入成功就不再重复写会话');
});
test('2026-12-02：没有 frameworkRepair 服务时如实说没自动派工，仍给出可执行入口',async()=>{
 __resetObserverNotifyThrottle();
 const f=fixture([new Error('模拟故障B')]);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const decision=await preStepRound(h,1);
 const repair=decision.messages.find(m=>m.source.kind==='goal-observer-error');
 assert.ok(repair);
 assert.match(repair.content[0].text,/没有自动派工/);
 assert.match(repair.content[0].text,/framework_repair/);
 assert.doesNotMatch(repair.content[0].text,/先自己修/,'不把「自己修」当默认路径');
});
test('2026-11-27：next 只调一次；已调过 next 后异常不再重复 next，只写记录',async()=>{
 __resetObserverNotifyThrottle();
 // ① generate 失败 ⇒ next 只调一次，维修任务并入 decision
 const f=fixture([new Error('模拟故障')]);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round:1};
 const message={id:'g1',source,content:[]};
 let calls=0;
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>{calls++;return {kind:'enter',messages:[message]}});
 assert.equal(calls,1,'失败路径只许调一次 next');
 assert.ok(decision.messages.some(m=>m.source.kind==='goal-observer-error'));
 // ② next 自己被调用后抛错 ⇒ 不许再调一次 next，维修任务退回到会话记录，异常原样上抛
 const f2=fixture(['{"action":"continue","instruction":"下一步"}']);
 const h2=runtimeFixture(f2.pool);
 await apply(h2.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f2.pool});
 let calls2=0;
 await assert.rejects(
  async()=>h2.handlers.get('agent/pre-step')({agent:h2.theAgent,messages:[message],signal:new AbortController().signal},async()=>{calls2++;throw new Error('下游抛错')}),
  /下游抛错/,
 );
 assert.equal(calls2,1,'已调用过 next 就不许再调一次（下游会重复执行）');
 assert.equal(h2.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,1,'注入不了才写记录，且只写一条');
});
test('2026-11-27：目标已 paused/disarmed 时观察者不跑、也不注入维修任务（失败不唤醒）',async()=>{
 __resetObserverNotifyThrottle();
 for(const flip of [{activation:'disarmed'},{phase:'paused'}]){
  const f=fixture([new Error('不该被调用')]);
  const h=runtimeFixture(f.pool,{followup:true});
  await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
  h.current={...h.current,...flip};
  const decision=await preStepRound(h,1);
  assert.equal(f.runs.length,0,`${JSON.stringify(flip)} 不许调观察者`);
  assert.equal(decision.messages.filter(m=>m.source.kind==='goal-observer-error').length,0);
  assert.equal(h.followups.length,0);
  assert.equal(h.spawned.length,0);
 }
});
test('2026-11-27：问人超时走 followup 真投递，且只投一次、不再 append',async()=>{
 __resetObserverNotifyThrottle();
 const pool=fixture(['{"action":"continue","instruction":"等回复","evidence":"需要人决定：批准审计","ask":[{"q":"批不批第三次审计","options":["yes=批准"]}]}']).pool;
 const h=runtimeFixture(pool,{followup:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool});
 await preStepAsk(h);
 assert.equal(h.followups.length,0,'窗口内不投');
 await new Promise(r=>setTimeout(r,140));
 assert.equal(h.followups.length,1,'超时必须真投递一次');
 assert.equal(h.followups[0].source.kind,'goal-observer-ask-timeout');
 // 这条没拿到送达证据（假 spawn 从不 exit）⇒ 不许写「已允许」
 assert.match(h.followups[0].content[0].text,/不把沉默当授权/);
 assert.doesNotMatch(h.followups[0].content[0].text,/已自动允许/);
 assert.match(h.followups[0].content[0].text,/只投递一次/);
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0,'投递成功就不再只写记录');
});
test('2026-11-27：目标已 paused/disarmed ⇒ 超时不投递、不重启 goal；普通跨轮则允许投递',async()=>{
 __resetObserverNotifyThrottle();
 // paused / disarmed：不投递（也不 resume）
 for(const flip of [{activation:'disarmed'},{phase:'paused'}]){
  const pool=fixture(['{"action":"continue","instruction":"等回复","ask":[{"q":"批不批","options":["yes=批准"]}]}']).pool;
  const h=runtimeFixture(pool,{followup:true});
  await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool});
  await preStepAsk(h);
  h.current={...h.current,...flip};
  await new Promise(r=>setTimeout(r,120));
  assert.equal(h.followups.length,0,`${JSON.stringify(flip)} 不该投递`);
  assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0);
 }
 // 普通跨轮（id/revision 不变、active+armed）：允许投递一次（旧实现被 roundsStarted>round 拦掉）
 const pool=fixture(['{"action":"continue","instruction":"等回复","ask":[{"q":"批不批跨轮","options":["yes=批准"]}]}']).pool;
 const h=runtimeFixture(pool,{followup:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool});
 await preStepAsk(h);
 h.current={...h.current,roundsStarted:5}; // 同一 goal/revision 的普通轮已推进
 await new Promise(r=>setTimeout(r,120));
 assert.equal(h.followups.length,1,'跨轮超时允许投递一次');
 assert.equal(h.followups[0].source.kind,'goal-observer-ask-timeout');
});
test('2026-11-27：card 确认未送达才回退一次 text；card 送达不回退',async()=>{
 __resetObserverNotifyThrottle();
 const spawnWithExit=receiptSpawn;
 // ①card exit 2（R102 拒发，确认失败）⇒ 回退一次 text；text exit 0 无回执 ⇒ 未知，不再补发
 const pool1=fixture(['{"action":"continue","instruction":"等回复","ask":[{"q":"批不批","options":["yes=批准"]}]}']).pool;
 const h1=runtimeFixture(pool1,{spawn:spawnWithExit});
 await apply(h1.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>pool1});
 await preStepAsk(h1);
 assert.equal(h1.spawned.length,1);assert.equal(h1.spawned[0][2],'card');
 h1.spawned.handlers[0].close(2);
 assert.equal(h1.spawned.length,2,'card 确认失败才回退 text');
 assert.ok(h1.spawned[1].includes('text'));
 h1.spawned.handlers[1].close(0);
 h1.spawned.handlers[0].close(2);
 assert.equal(h1.spawned.length,2,'同一条只回退一次');
 await new Promise(r=>setTimeout(r,90));
 // ②card 确认送达（真实回执形状）⇒ 不回退
 __resetObserverNotifyThrottle();
 const pool2=fixture(['{"action":"continue","instruction":"等回复","ask":[{"q":"批不批二","options":["yes=批准"]}]}']).pool;
 const h2=runtimeFixture(pool2,{spawn:spawnWithExit});
 await apply(h2.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:1000},{createContinuationPool:async()=>pool2});
 await preStepAsk(h2);
 emitReceipt(h2.spawned,0);
 assert.equal(h2.spawned.length,1,'card 已确认送达不得再发 text');
 // ③card exit 0 但没有 message_id / 回执不可解析 ⇒ 未知：⛔ 不补发（unknown 不能自动重发第二条）
 __resetObserverNotifyThrottle();
 const pool3=fixture(['{"action":"continue","instruction":"等回复","ask":[{"q":"批不批三","options":["yes=批准"]}]}']).pool;
 const h3=runtimeFixture(pool3,{spawn:spawnWithExit});
 await apply(h3.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:1000},{createContinuationPool:async()=>pool3});
 await preStepAsk(h3);
 h3.spawned.handlers[0].close(0); // exit 0 但没有任何回执
 assert.equal(h3.spawned.length,1,'exit 0 无 message_id 属未知，不许补发第二条');
});
test('2026-11-27：handled 可选、缺省为空串，不影响既有三态',()=>{
 assert.equal(parseDecision('{"action":"continue","instruction":"x"}').handled,'');
 assert.equal(parseDecision('{"action":"continue","instruction":"x","handled":"已处理"}').handled,'已处理');
 assert.equal(parseDecision('{"action":"complete","evidence":"验收齐"}').handled,'');
});
// ══════════════ 2026-11-27 主复核：送达门控 + 真人红线分类 ══════════════
const exitSpawn=receiptSpawn;
async function askOnce(decisionJson,{askTimeoutMs=60,spawn=exitSpawn,followup=false,diagnosticsPath}={}){
 __resetObserverNotifyThrottle();
 const pool=fixture([decisionJson]).pool;
 const h=runtimeFixture(pool,{spawn,followup});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs,...(diagnosticsPath?{diagnosticsPath}:{})},{createContinuationPool:async()=>pool});
 // 2026-11-29：把本次 pre-step 的 decision 留下，便于断言观察者指令/问人提示文案（不是新入口）。
 h.preStepResult=await preStepAsk(h);
 return h;
}
test('2026-11-27：送达失败（exit 非 0）⇒ 不把沉默当授权，写未获批准',async()=>{
 const dir=askEventDir('delivery-failed');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 // r234：发送/超时都是真异步（落盘后才 spawn，close 后才结算）；等真实状态，不靠固定 sleep。
 // 本题没有选项 ⇒ 走 text 通道（没有 card 回退），非零 exit 就是该条确认失败。
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"审阅上限要不要抬高"}]}',{diagnosticsPath,askTimeoutMs:1000});
 await untilSpawned(h,1);
 h.spawned.handlers[0].close(2);
 const timeout=await untilAsync(()=>h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout'),6000,'超时结论');
 assert.ok(timeout);
 assert.match(timeout.data.content[0].text,/送达失败/);
 assert.match(timeout.data.content[0].text,/不把沉默当授权/);
 assert.match(timeout.data.content[0].text,/交主 agent 修通道/);
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达/);
 assert.doesNotMatch(timeout.data.content[0].text,/已自动允许/);
 const delivered=await untilEvent(diagnosticsPath,event=>event.kind==='ask-timeout',6000,'ask-timeout 事件');
 assert.equal(delivered.delivery,'failed','非零 exit 确认失败才记 failed');
});
test('2026-11-27：送达未确认（从未 exit）⇒ 仍按未获批准，不代批',async()=>{
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"审阅上限要不要抬高"}]}');
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.ok(timeout);
 assert.match(timeout.data.content[0].text,/送达未确认/);
 assert.match(timeout.data.content[0].text,/不把沉默当授权/);
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达/);
});
test('2026-11-29：可默认项确认送达成功 ⇒ 也只写放权推进，申请未获批准（不再「按默认处理」）',async()=>{
 const dir=path.join(process.cwd(),'temp','observer-ask-events');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded-'+Math.random().toString(36).slice(2,8)+'.json');
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"审阅上限要不要抬高","options":["yes=抬高","no=不动"]}]}',{diagnosticsPath});
 emitReceipt(h.spawned,0);
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.ok(timeout);
 assert.match(timeout.data.content[0].text,/已确认送达/,'送达证据要如实写');
 assert.match(timeout.data.content[0].text,/沉默表示放权推进，不是批准申请/);
 assert.match(timeout.data.content[0].text,/申请未获批准/);
 assert.match(timeout.data.content[0].text,/继续已授权工作/);
 assert.match(timeout.data.content[0].text,/message_id=om_test_0001/);
 assert.doesNotMatch(timeout.data.content[0].text,/按默认处理|已自动允许|按第一项|已允许/,'沉默不得产生任何选项批准');
 assert.equal(timeout.data.source.allowed,false);
 assert.equal(timeout.data.source.continueWork,true);
 assert.equal(timeout.data.source.selectedOption,null);
 assert.equal(timeout.data.source.verdict,'delegated-progress');
});
test('2026-11-27：硬红线 requiresHuman 即使送达成功也永不代批',async()=>{
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"要不要现在重启机器再跑","options":["yes=重启","no=不重启"],"requiresHuman":true}]}');
 emitReceipt(h.spawned,0);
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.ok(timeout);
 assert.match(timeout.data.content[0].text,/永不代批/);
 assert.match(timeout.data.content[0].text,/重启机器再跑/);
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达，按默认处理/);
});
test('2026-11-27：旧式 ask 无 requiresHuman ⇒ 按中英文本保守识别红线',async()=>{
 // 解析层：显式/文本命中都算 requiresHuman
 const d=parseDecision('{"action":"continue","instruction":"x","ask":[{"q":"Should I restart the box?"},{"q":"要不要开机跑一轮"},{"q":"审阅上限要不要抬高"}]}');
 assert.equal(d.ask[0].requiresHuman,true,'英文 restart');
 assert.equal(d.ask[1].requiresHuman,true,'中文 开机');
 assert.equal(d.ask[2].requiresHuman,false,'普通问题不算红线');
 assert.equal(d.ask[0].submit,false);
 // 运行层：即便送达成功，重启授权类仍不代批
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"Should I restart the box?","options":["yes=restart"]}]}');
 emitReceipt(h.spawned,0);
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(timeout.data.content[0].text,/永不代批/);
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达，按默认处理/);
 assert.match(h.spawned[0].join(' '),/重启授权/);
});
test('2026-11-27：等待窗口内用户暂停 goal ⇒ 超时不投递、不代批、不写超时记录',async()=>{
 const h=await askOnce('{"action":"continue","instruction":"等回复","ask":[{"q":"审阅上限要不要抬高","options":["yes=抬高"]}]}',{followup:true});
 h.spawned.handlers[0].close(0);
 h.current={...h.current,phase:'paused'};
 await new Promise(r=>setTimeout(r,140));
 assert.equal(h.followups.length,0,'暂停目标不许被投递唤醒');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0);
});
// ══════════════ 2026-11-27 独立复核 P1/P2：旧式 ask 红线漏判 + 旧事件误配 ══════════════
test('P1：金额与关机写法命中红线（旧式 ask 无 requiresHuman 也要按需真人处理）',()=>{
 // 复核给的原句逐字进来当用例：旧实现这些全是 false
 for (const q of ['花 80 元跑一轮可以吗','这轮大概 50 元，做不做','Should I shut down the box?','Should we raise the budget to 80 USD?','要不要重启机器','预算 200 元够吗','花费 3 块可以吗','please turn off the box','stop the instance now','要不要停机']) {
  assert.equal(humanOnlyQuestion(q),true,`应判红线：${q}`);
 }
 for (const q of ['审阅上限要不要抬高','第 3 节怎么写','先跑哪台机器上的评测']) {
  assert.equal(humanOnlyQuestion(q),false,`普通问题不许误判：${q}`);
 }
});
test('P1：options-only 红线（q 里没有关键词、只有选项里写着重启）也算需真人',()=>{
 const d=parseDecision(JSON.stringify({action:'continue',instruction:'等回复',ask:[
  {q:'下一步怎么走',options:['yes=重启机器','no=不动']},
  {q:'要不要继续',options:['yes=继续']},
 ]}));
 assert.equal(d.ask[0].requiresHuman,true,'选项里出现「重启机器」必须按红线');
 assert.equal(d.ask[1].requiresHuman,false,'普通选项不许误判');
});
test('P1：options-only 红线在送达成功后仍永不代批（askOutcomeText 输出未获批准）',async()=>{
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'等回复',ask:[{q:'下一步怎么走',options:['yes=重启机器再跑','no=先不动']}]}));
 emitReceipt(h.spawned,0); // 送达成功
 await new Promise(r=>setTimeout(r,140));
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.ok(timeout,'超时提示要写');
 assert.match(timeout.data.content[0].text,/永不代批/);
 assert.match(timeout.data.content[0].text,/未获批准|按未获批准/);
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达，按默认处理/);
 assert.doesNotMatch(timeout.data.content[0].text,/已自动允许/);
});
test('P1：金额类旧式 ask 同样不因沉默获批：确认送达只写放权推进；无回执仍不批',async()=>{
 const dir=path.join(process.cwd(),'temp','observer-ask-events');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'money-'+Math.random().toString(36).slice(2,8)+'.json');
 for (const q of ['花 80 元跑一轮可以吗','Should we raise the budget to 80 USD?']) {
  const h=await askOnce(JSON.stringify({action:'continue',instruction:'等回复',ask:[{q,options:['yes=做','no=不做']}]}),{diagnosticsPath});
  emitReceipt(h.spawned,0);
  await new Promise(r=>setTimeout(r,140));
  const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
  assert.match(timeout.data.content[0].text,/已确认送达/,q);
  assert.match(timeout.data.content[0].text,/申请未获批准/,q);
  assert.match(timeout.data.content[0].text,/继续已授权工作/,q);
  assert.doesNotMatch(timeout.data.content[0].text,/按默认处理|已自动允许/,q);
  assert.doesNotMatch(timeout.data.content[0].text,/永不代批/,q);
  assert.equal(timeout.data.source.allowed,false,q);
  assert.equal(timeout.data.source.verdict,'delegated-progress',q);
 }
 // 同一类问题，但没拿到 message_id ⇒ 未知 ⇒ 未获批准，同样不批
 const h2=await askOnce(JSON.stringify({action:'continue',instruction:'等回复',ask:[{q:'花 80 元跑一轮可以吗',options:['yes=做','no=不做']}]}));
 await new Promise(r=>setTimeout(r,140));
 const t2=h2.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(t2.data.content[0].text,/送达未确认/);
 assert.doesNotMatch(t2.data.content[0].text,/按默认处理/);
 assert.equal(t2.data.source.allowed,false);
 assert.equal(t2.data.source.verdict,'delivery-unknown');
});
test('P2：会话里没有本观察者来源消息 ⇒ instructionOutcome 返回 null，不把旧工具事件算成「上一条指令之后」',()=>{
 const session={snapshotEvents:()=>[
  {seq:1,type:'tool/call',data:{name:'read',arguments:'{"path":"old"}',callId:'c0'}},
  {seq:2,type:'tool/result',data:{message:{content:[],source:{callId:'c0'}},error:{name:'Error',code:'ENOENT',message:'文件不存在'}}},
  {seq:3,type:'assistant/message',data:{message:{content:[{type:'text',text:'旧失败'}]}}},
 ]};
 assert.equal(instructionOutcome(session),null,'没有 goal-observer 来源消息时必须 null，不能从 seq 1 扫');
 // 有来源消息时行为不变（回归锁）
 const withSource={snapshotEvents:()=>[
  {seq:1,type:'tool/call',data:{name:'old',arguments:'{}',callId:'c0'}},
  {seq:2,type:'user/message',data:{source:{kind:'goal-observer'},content:[{type:'text',text:'新指令'}]}},
  {seq:3,type:'tool/call',data:{name:'new',arguments:'{}',callId:'c1'}},
 ]};
 assert.equal(instructionOutcome(withSource).sinceSeq,3);
});
test('P2：previousInstruction 在无来源消息时只回显指令，不带 outcome（不绑旧工具事件）',async()=>{
 const events=[
  {seq:1,type:'tool/call',data:{name:'read',arguments:'{"path":"old"}',callId:'c0'}},
  {seq:2,type:'tool/result',data:{message:{content:[],source:{callId:'c0'}},error:{name:'Error',code:'ENOENT',message:'文件不存在'}}},
 ];
 const f=fixture(['{"action":"continue","instruction":"第一步：读 A"}','{"action":"continue","instruction":"改用 B 路径再读"}']);
 const h=runtimeFixture(f.pool,{events});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 await preStepRound(h,1);
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 const input=JSON.parse(f.runs[1].prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.equal(input.previousInstruction.instruction,'第一步：读 A','上一条指令本身仍要回显');
 assert.equal(input.previousInstruction.outcome,null,'没有来源消息时 outcome 必须为 null，不许绑定旧 read 失败');
});


// ══════════════ 2026-11-27 独立复核 C1：假宿主语义确认（只确认返回，不改源码）══════════════
test('C1（假宿主）：观察器跑完后 goal 不再 active ⇒ 当前实现返回 reject（宿主是否会 block 未在真机复现，故本轮不改源码）',async()=>{
 const f=fixture(['{"action":"continue","instruction":"继续零GPU工作"}']);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60},{createContinuationPool:async()=>f.pool});
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round:1};
 const message={id:'g1',source,content:[]};
 let nextCalls=0;
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>{
  nextCalls++;
  h.current={...h.current,phase:'paused'};
  return {kind:'enter',messages:[message]};
 });
 assert.equal(decision.kind,'reject','当前实现：active() 变假后返回 reject（语义确认，不是验收通过）');
 assert.equal(nextCalls,1,'next 只调一次');
});

// ══════════════ 2026-11-27 复核第二轮 P1-1：原始 options 的红线识别（不得先过滤）══════════════
test('P1-1：无=字符串 / {key,label} / {label} 都能识别红线，且卡片参数不丢标签',()=>{
 // 注意：parseDecision 的 ask 上限是 3 条，超过的会被 slice 掉（既有语义），所以分两次解析。
 const d=parseDecision(JSON.stringify({action:'continue',instruction:'等回复',ask:[
  {q:'下一步怎么走',options:['重启机器']},
  {q:'下一步怎么走',options:[{key:'A',label:'支付 800 元继续微调'}]},
  {q:'下一步怎么走',options:[{label:'重启'}]},
 ]}));
 assert.equal(d.ask[0].requiresHuman,true,'无=字符串「重启机器」必须是红线');
 assert.ok(d.ask[0].options[0].includes('重启机器'),'卡片参数不得丢原标签');
 assert.equal(d.ask[1].requiresHuman,true,'对象 {key,label} 的「支付 800 元」必须是红线');
 assert.ok(d.ask[1].options[0].includes('支付 800 元'),'对象标签要进卡片参数');
 assert.equal(d.ask[2].requiresHuman,true,'只有 label、缺 key 也要识别');
 assert.ok(d.ask[0].rawOptions[0].includes('重启'),'保留原始选项证据');
});
test('P1-1：读不出标签的选项 ⇒ 一律需真人（不自动默认）；普通自由文本不误判且不丢',()=>{
 const d=parseDecision(JSON.stringify({action:'continue',instruction:'等回复',ask:[
  {q:'下一步怎么走',options:[{label:'审阅上限要不要抬高'},{q:{nested:true}}]},
  {q:'下一步怎么走',options:['继续训练','看看日志']},
  {q:'下一步怎么走',options:[42,null]},
 ]}));
 assert.equal(d.ask[0].requiresHuman,true,'存在读不出标签的项 ⇒ 一律需真人');
 assert.ok(d.ask[0].unparsedOptions>=1,'要记下不可解析项数量');
 assert.equal(d.ask[1].requiresHuman,false,'普通自由文本选项不误判');
 assert.equal(d.ask[1].options.length,2,'普通标签要规范化进卡片，不静默丢');
 assert.equal(d.ask[2].requiresHuman,true,'完全不是字符串/对象的选项也算不可解析');
});
test('P1-1：原始 options 的标签不丢；重启授权仍永不代批，金额送达也不按默认（只放权推进）',async()=>{
 const dir=path.join(process.cwd(),'temp','observer-ask-events');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'opts-'+Math.random().toString(36).slice(2,8)+'.json');
 // ① 重启授权：即便送达成功也永不代批
 // r234：先等卡片真的 spawn 再喂回执（发送在 ask 事件落盘之后异步发生），并等真实超时结论，不靠固定 sleep。
 const hr=await askOnce(JSON.stringify({action:'continue',instruction:'等回复',ask:[{q:'下一步怎么走',options:['重启机器再跑']}]}),{diagnosticsPath,askTimeoutMs:1000});
 await untilSpawned(hr,1);
 emitReceipt(hr.spawned,0);
 const tr=await untilAsync(()=>hr.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout'),6000,'重启类超时结论');
 assert.ok(tr,'超时提示要写');
 assert.match(tr.data.content[0].text,/永不代批/);
 assert.doesNotMatch(tr.data.content[0].text,/按默认处理/);
 assert.ok((hr.spawned[0]||[]).join(' ').includes('重启机器再跑'),'发送参数不得丢失原标签');
 assert.equal(tr.data.source.verdict,'restart-denied');
 assert.equal(tr.data.source.continueWork,true,'拦的只是重启本身，仍放权继续权限内工作');
 // ② 金额：不再永不代批，但也不因沉默获批
 const hm=await askOnce(JSON.stringify({action:'continue',instruction:'等回复',ask:[{q:'下一步怎么走',options:[{key:'A',label:'支付 800 元继续微调'}]}]}),{diagnosticsPath,askTimeoutMs:1000});
 await untilSpawned(hm,1);
 emitReceipt(hm.spawned,0);
 const tm=await untilAsync(()=>hm.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout'),6000,'金额类超时结论');
 assert.match(tm.data.content[0].text,/已确认送达/);
 assert.match(tm.data.content[0].text,/申请未获批准/);
 assert.doesNotMatch(tm.data.content[0].text,/按默认处理|永不代批/);
 assert.equal(tm.data.source.allowed,false);
 assert.equal(tm.data.source.verdict,'delegated-progress');
 assert.ok((hm.spawned[0]||[]).join(' ').includes('支付 800 元继续微调'),'发送参数不得丢失原标签');
});


// ══════════════ 2026-11-27 复核 P1-2：跨 reload 墓碑（只复用 childId、不新建 child）══════════════
test('P1-2：identity.json 的 stopUnconfirmed 墓碑在重载时传给 pool，且不新建/不续接 child',async()=>{
 const dir=path.join(process.cwd(),'temp','observer-identity-fixture');await mkdir(dir,{recursive:true});
 const identityPath=path.join(dir,'identity.json');
 await writeFile(identityPath,JSON.stringify({at:'fixture',topics:{k1:{childId:'child-old',turns:3,historyChars:10,route:'{}',stopUnconfirmed:true,lastError:'父已释放'}}}));
 const restores=[],runs=[];
 const fakePool={entries:new Map(),durable:new Map([['k1',{id:'child-old',turns:3,historyChars:10,route:'{}'}]]),pendingStops:new Map([['k1',{childId:'child-old',lastError:'父已释放',attempts:1,at:'x'}]]),
  restore:(key,snap)=>{restores.push([key,snap]);return {restored:true,unconfirmed:snap.stopUnconfirmed===true}},
  park:async()=>({parked:false}),retain:async()=>{},run:async(...args)=>{runs.push(args);return {sessionId:'child-old'}},
  disposeParent:async()=>{},dispose:async()=>({unconfirmed:[],settled:[]}),isInternalMessage:()=>false};
 const h=runtimeFixture(fakePool);
 await apply(h.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>fakePool});
 assert.equal(restores.length,1,'墓碑条目要 restore 进池');
 assert.equal(restores[0][1].stopUnconfirmed,true,'必须把「停止未确认」标记传给 pool');
 assert.equal(restores[0][1].childId,'child-old','只复用 childId');
 assert.equal(runs.length,0,'重载阶段不许新建或续接 child');
});



// ══════════════ 2026-11-27 复核 P1-2 连通路径：真实卸载 → 新 apply 读同一 identity.json ══════════════
test('P1-2 E2E：卸载后再落盘墓碑；新 apply 读到 stopUnconfirmed 且不新建 child',async()=>{
 const dir=path.join(process.cwd(),'temp','observer-identity-unload');await mkdir(dir,{recursive:true});
 const identityPath=path.join(dir,'identity.json');
 await writeFile(identityPath,JSON.stringify({at:'seed',topics:{}}));
 const pending=new Map();const restores=[];
 const mkPool=()=>({entries:new Map([['k',{id:'child-1',turns:2,historyChars:5,route:'{}',busy:true,key:'k'}]]),durable:new Map(),pendingStops:pending,
  restore:(key,snap)=>{restores.push([key,snap]);return {restored:true,unconfirmed:snap.stopUnconfirmed===true}},
  park:async()=>({parked:false}),retain:async()=>{},run:async()=>({}),disposeParent:async()=>{},isInternalMessage:()=>false,
  dispose:async()=>{pending.set('k',{childId:'child-1',lastError:'父已释放',attempts:1,at:'t'});return {unconfirmed:[{key:'k',childId:'child-1',lastError:'父已释放'}],settled:[]}}});
 const pool=mkPool();
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 let cleanup;for(const factory of [...h.effects].reverse()){const candidate=factory();if(typeof candidate==='function'){cleanup=candidate;break;}}assert.equal(typeof cleanup,'function','要能取到卸载回调');await cleanup();
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 assert.equal(disk.topics.k.stopUnconfirmed,true,'dispose 产生的墓碑必须在卸载后再落盘一次');
 assert.equal(disk.topics.k.lastError,'父已释放');
 // 2026-11-27 第六批：墓碑不再靠「abort 后的瞬时 busy」表达，必须按 dispose 的真实结果写 stopUnconfirmed。
 assert.notEqual(disk.topics.k.busy,true,'停止未确认也不许把盘面留成 busy:true（那是瞬时状态，不是停止结论）');
 const pool2=mkPool();pool2.dispose=async()=>({unconfirmed:[],settled:[]});
 const h2=runtimeFixture(pool2);
 await apply(h2.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool2});
 assert.equal(restores.length,1,'重载要 restore 该身份');
 assert.equal(restores[0][1].stopUnconfirmed,true,'重载必须按墓碑处理，不许当普通可续接身份');
});


// ══════════════ 2026-11-27 复核补充：红线藏在对象的非标签字段也必须识别 ══════════════
test('P1-1 补充：{label,detail} / {label,action.text} 里的付款、重启都要识别；普通选项不误判',()=>{
 const d=parseDecision(JSON.stringify({action:'continue',instruction:'等回复',ask:[
  {q:'下一步怎么走',options:[{label:'继续',detail:'支付 800 元'}]},
  {q:'下一步怎么走',options:[{label:'继续',action:{restart:true,text:'重启机器'}}]},
  {q:'下一步怎么走',options:[{label:'查看日志'}]},
 ]}));
 assert.equal(d.ask[0].requiresHuman,true,'detail 里的「支付 800 元」必须命中');
 assert.equal(d.ask[1].requiresHuman,true,'嵌套 action.text 的「重启机器」必须命中');
 assert.equal(d.ask[2].requiresHuman,false,'普通对象选项不许误判');
 assert.ok(d.ask[0].rawOptions[0].includes('800 元'),'原始文本要留证');
 assert.equal(d.ask[0].unparsedOptions,0,'有标签就不算 unparsed，但仍要因整段文本命中红线');
});


// ══════════════ 2026-11-27 第六批（接管）：真实池的 busy 卸载 → 同一 identity.json 热重载 ══════════════
// 负对照复现（85 探针）：父 agent 在案、drain 真的成功，但盘面仍写 busy:true ⇒ 重载当墓碑，永久不能续接。
// 这里用真实池 + 真实 retire/drain 路径；假宿主只按宿主契约建模（精确活祖先、drain 要求活父、sendMessage 冷物化）。
// 全离线：不联网、不跑真实模型、不发飞书、不做真实 interrupt。
const realPoolOpts={allow:[],maxTurns:48,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true};
function realHost({hangStart=false,hangSend=false}={}){
 const parent={id:'A',session:{id:'A'}};
 const handlers=new Map(),children=new Map(),parents=new Map([['A',parent]]);
 const calls={start:[],interrupt:[],drain:[],sent:[]};
 const unauthorized=message=>Object.assign(new Error(message),{code:'UNAUTHORIZED'});
 const mkChild=id=>{
  const events=[{type:'sandbox/mode',data:{mode:'read-only'}}];
  const hooks=new Map();
  const child={session:{id,ownEvents:()=>events},whenIdle:()=>Promise.resolve(),ctx:{tools:{schemas:()=>[],presentAs(){},restrict(){},guard(){}},on:(n,f)=>hooks.set(n,f)}};
  child.ctx.__self=child;return child;
 };
 const fire=async(name,payload)=>{for(const fn of handlers.get(name)??[])await fn(payload);};
 const fireStream=async sessionId=>{for(const fn of handlers.get('llm/stream')??[])await fn({sessionId,tools:[]},async()=>({}));};
 const ctx={
  logger:{info(){},warn(){}},
  on:(name,fn)=>{(handlers.get(name)??handlers.set(name,[]).get(name)).push(fn);return()=>{};},
  subagents:{
   startContinuable:async spec=>{calls.start.push(spec.childId);const child=mkChild(spec.childId);children.set(spec.childId,child);await fire('agent/created',{agent:child});if(hangStart)await new Promise(()=>{});await fireStream(spec.childId);return {childId:spec.childId};},
   sendMessage:async(_p,id)=>{calls.sent.push(id);if(!children.has(id)){const child=mkChild(id);children.set(id,child);await fire('agent/created',{agent:child});}await fireStream(id);if(hangSend)await new Promise(()=>{});return 'm';},
   drainContinuableChildren:async(p,ids)=>{if(ctx.agents.get(p?.id)!==p)throw unauthorized('selected child teardown requires the exact live parent agent');calls.drain.push([...ids]);},
   interrupt:(id,spec)=>{if(spec?.kind==='ancestor'&&ctx.agents.get(spec.agent?.id)!==spec.agent)throw unauthorized(`interrupting "${id}" requires the exact live ancestor agent`);calls.interrupt.push(id);},
  },
  agents:{get:id=>children.get(id)??parents.get(id)},
 };
 const sdk={scope:{scopeOf:c=>c.__self},sandboxPolicy:{setSandboxMode(){}},agent:{foldConsumedWork:()=>({end:{data:{reason:{kind:'completed'}}}})},subagent:{finalAssistantOutput:()=>[{type:'text',text:'ok'}]}};
 return {ctx,sdk,calls,parent,release:()=>parents.delete('A')};
}
function realRuntime(host){
 const effects=[];
 const runtime={...host.ctx,logger:{info(){},warn(){}},provide(){},effect(fn){effects.push(fn);return()=>{};},get:()=>undefined,goals:{get:()=>undefined}};
 return {effects,runtime};
}
async function unloadEffect(effects){
 let cleanup;for(const factory of [...effects].reverse()){const candidate=factory();if(typeof candidate==='function'){cleanup=candidate;break;}}
 assert.equal(typeof cleanup,'function','要能取到卸载回调');await cleanup();
}
const identityDir=tag=>path.join(process.cwd(),'temp','observer-busy-unload',`${tag}-${Math.random().toString(36).slice(2,8)}`);
async function seedIdentity(dir){const identityPath=path.join(dir,'identity.json');await mkdir(dir,{recursive:true});await writeFile(identityPath,JSON.stringify({at:'seed',topics:{}}));return identityPath;}

test('第六批 E2E：busy 卸载 + 真实 drain 成功 ⇒ 同一 identity.json 重载续接同一 child（fresh=false / sessionId 不变）',async()=>{
 const dir=identityDir('success');const identityPath=await seedIdentity(dir);
 const key=observerKey(topicGoal);
 const host=realHost({hangSend:true});
 const pool=await createContinuationPool(host.ctx,{sdk:host.sdk,...realPoolOpts});
 const first=await pool.run({parent:host.parent,key,prompt:'第一轮完成',timeoutMs:1000});
 const inflight=pool.run({parent:host.parent,key,prompt:'第二轮在跑',timeoutMs:5000}).catch(error=>error);
 await new Promise(r=>setTimeout(r,20));
 assert.equal(pool.entries.get(key)?.busy,true,'卸载前这一轮必须在跑');
 const rt=realRuntime(host);
 await apply(rt.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool});
 await unloadEffect(rt.effects);
 const runError=await inflight;
 assert.ok(runError instanceof Error,'被卸载打断的那一轮要如实失败');
 assert.equal(runError.dispose,'ok','真实 drain 成功 ⇒ 停止已确认');
 assert.ok(host.calls.interrupt.length>=1&&host.calls.drain.length>=1,'确认停止要真的 interrupt + drain');
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 const snap=disk.topics[key];
 assert.ok(snap,'确认停止的身份必须留在同一 identity.json 里');
 assert.equal(snap.childId,first.sessionId,'确认停止也要保留同一 childId（不许删掉后重载换人）');
 assert.equal(snap.turns,1);
 assert.notEqual(snap.busy,true,'停止已确认后盘面不许还写 busy:true（旧缺陷：第二次落盘合并不到）');
 assert.notEqual(snap.stopUnconfirmed,true,'确认停止不是墓碑');
 // 同一 identity.json 新实例：restore 普通身份，run 续接同一个人
 const host2=realHost();
 const pool2=await createContinuationPool(host2.ctx,{sdk:host2.sdk,...realPoolOpts});
 const seen=[];const restore0=pool2.restore.bind(pool2);
 pool2.restore=(k,snapshot)=>{seen.push({key:k,snapshot});return restore0(k,snapshot);};
 const rt2=realRuntime(host2);
 await apply(rt2.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool2});
 assert.equal(seen.length,1,'重载要 restore 该身份');
 assert.notEqual(seen[0].snapshot.stopUnconfirmed,true,'确认停止不许被当成墓碑');
 const resumed=await pool2.run({parent:host2.parent,key,prompt:'重载后继续',timeoutMs:1000});
 assert.equal(resumed.sessionId,first.sessionId,'必须续接同一 childId');
 assert.equal(resumed.fresh,false,'必须是续接，不是新建');
 assert.ok(host2.calls.sent.includes(first.sessionId),'冷续接走 sendMessage');
 assert.equal(host2.calls.start.length,0,'不许新 start 一个 child');
});

test('第六批 E2E 对照：busy 卸载但父已释放 ⇒ 盘面墓碑 + 重载只留墓碑、不新建 child',async()=>{
 const dir=identityDir('unconfirmed');const identityPath=await seedIdentity(dir);
 const key=observerKey(topicGoal);
 const host=realHost({hangSend:true});
 const pool=await createContinuationPool(host.ctx,{sdk:host.sdk,...realPoolOpts});
 const first=await pool.run({parent:host.parent,key,prompt:'第一轮完成',timeoutMs:1000});
 const inflight=pool.run({parent:host.parent,key,prompt:'第二轮在跑',timeoutMs:5000}).catch(error=>error);
 await new Promise(r=>setTimeout(r,20));
 assert.equal(pool.entries.get(key)?.busy,true);
 host.release(); // 父会话先被释放：没有精确活祖先，无法确认停止
 const rt=realRuntime(host);
 await apply(rt.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool});
 await unloadEffect(rt.effects);
 const runError=await inflight;
 assert.equal(runError.dispose,'unconfirmed','父已释放不许当已停止');
 assert.equal(host.calls.interrupt.length,0,'没有精确活祖先不许 interrupt');
 assert.equal(host.calls.drain.length,0,'没有精确活祖先不许 drain');
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 const snap=disk.topics[key];
 assert.ok(snap,'墓碑必须落盘');
 assert.equal(snap.childId,first.sessionId,'墓碑里保留旧 childId');
 assert.equal(snap.stopUnconfirmed,true,'未确认停止必须是墓碑');
 assert.match(snap.lastError,/父 agent 已不在/);
 assert.notEqual(snap.busy,true,'墓碑不用瞬时 busy 表达');
 const host2=realHost();
 const pool2=await createContinuationPool(host2.ctx,{sdk:host2.sdk,...realPoolOpts});
 const seen=[];const restore0=pool2.restore.bind(pool2);
 pool2.restore=(k,snapshot)=>{seen.push({key:k,snapshot});return restore0(k,snapshot);};
 const rt2=realRuntime(host2);
 await apply(rt2.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool2});
 assert.equal(seen.length,1);
 assert.equal(seen[0].snapshot.stopUnconfirmed,true,'重载必须按墓碑处理');
 const blocked=await pool2.run({parent:host2.parent,key,prompt:'重载后继续',timeoutMs:1000}).then(()=>null,error=>error);
 assert.ok(blocked,'墓碑必须拦住同 key');
 assert.equal(blocked.type,'UNCONFIRMED_STOP');
 assert.equal(blocked.sessionId,first.sessionId);
 assert.equal(host2.calls.start.length,0,'墓碑不许新建 child');
 assert.equal(host2.calls.sent.length,0,'只复用 childId，不续接');
});

test('第六批 E2E：首轮 turns=0 的 busy 卸载（drain 成功）也落盘，重载续接同一 child',async()=>{
 const dir=identityDir('first-round-ok');const identityPath=await seedIdentity(dir);
 const key=observerKey(topicGoal);
 const host=realHost({hangStart:true});
 const pool=await createContinuationPool(host.ctx,{sdk:host.sdk,...realPoolOpts});
 const inflight=pool.run({parent:host.parent,key,prompt:'首轮在跑',timeoutMs:5000}).catch(error=>error);
 await new Promise(r=>setTimeout(r,20));
 assert.equal(pool.entries.get(key)?.busy,true);
 assert.equal(pool.entries.get(key)?.turns,0,'首轮还没跑完 ⇒ turns=0');
 const childId=pool.entries.get(key).id;
 const rt=realRuntime(host);
 await apply(rt.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool});
 await unloadEffect(rt.effects);
 const runError=await inflight;
 assert.equal(runError.dispose,'ok','drain 成功 ⇒ 停止已确认');
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 const snap=disk.topics[key];
 assert.ok(snap,'首轮身份必须落盘（旧缺陷：turns>0 过滤把首轮整条漏掉）');
 assert.equal(snap.childId,childId);
 assert.equal(snap.turns,0);
 assert.equal(snap.stopUnconfirmed,false,'确认停止要显式写 stopUnconfirmed:false');
 assert.equal(snap.busy,false,'确认停止要显式写 busy:false');
 const host2=realHost();
 const pool2=await createContinuationPool(host2.ctx,{sdk:host2.sdk,...realPoolOpts});
 const rt2=realRuntime(host2);
 await apply(rt2.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool2});
 const resumed=await pool2.run({parent:host2.parent,key,prompt:'重载后继续',timeoutMs:1000});
 assert.equal(resumed.sessionId,childId);
 assert.equal(resumed.fresh,false);
});

test('第六批 E2E：首轮 turns=0 但父已释放 ⇒ 墓碑 + 真实 lastError 落盘',async()=>{
 const dir=identityDir('first-round-unconfirmed');const identityPath=await seedIdentity(dir);
 const key=observerKey(topicGoal);
 const host=realHost({hangStart:true});
 const pool=await createContinuationPool(host.ctx,{sdk:host.sdk,...realPoolOpts});
 const inflight=pool.run({parent:host.parent,key,prompt:'首轮在跑',timeoutMs:5000}).catch(error=>error);
 await new Promise(r=>setTimeout(r,20));
 assert.equal(pool.entries.get(key)?.turns,0);
 const childId=pool.entries.get(key).id;
 host.release();
 const rt=realRuntime(host);
 await apply(rt.runtime,{enabled:true,identityPath},{createContinuationPool:async()=>pool});
 await unloadEffect(rt.effects);
 const runError=await inflight;
 assert.equal(runError.dispose,'unconfirmed');
 assert.equal(host.calls.interrupt.length,0);
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 const snap=disk.topics[key];
 assert.ok(snap,'首轮未确认也必须是墓碑');
 assert.equal(snap.childId,childId);
 assert.equal(snap.turns,0);
 assert.equal(snap.stopUnconfirmed,true);
 assert.match(snap.lastError,/父 agent 已不在/,'墓碑要写真实 lastError');
 assert.notEqual(snap.busy,true);
});

test('第六批：已知墓碑连续调用 ⇒ 只一次诊断，不再触发第二模型/维修/飞书',async()=>{
 __resetObserverNotifyThrottle();
 const dir=identityDir('tombstone-hold');const identityPath=path.join(dir,'identity.json');
 await mkdir(dir,{recursive:true});
 const key=observerKey(topicGoal);
 await writeFile(identityPath,JSON.stringify({at:'seed',topics:{[key]:{childId:'child-tomb',turns:2,historyChars:5,route:'{}',stopUnconfirmed:true,lastError:'父 agent 已不在 ctx.agents（会话可能已释放）',unconfirmedAt:'t0',attempts:1}}}));
 const runs=[],resets=[];
 const stopError=()=>Object.assign(new Error('子会话停止未确认（key=墓碑 childId=child-tomb：父 agent 已不在 ctx.agents），禁止在该 key 上重建或恢复。'),{type:'UNCONFIRMED_STOP',code:'UNCONFIRMED_STOP',reason:'unconfirmed-stop',sessionId:'child-tomb',dispose:'unconfirmed',key});
 const pool={entries:new Map(),durable:new Map(),pendingStops:new Map([[key,{childId:'child-tomb',lastError:'父 agent 已不在 ctx.agents（会话可能已释放）',attempts:1,at:'t0'}]]),
  restore:(k,snapshot)=>({restored:true,unconfirmed:snapshot.stopUnconfirmed===true}),
  park:async()=>({parked:false,reason:'stop-unconfirmed'}),retain:async()=>{},
  reset:async k=>{resets.push(k)},disposeParent:async()=>{},isInternalMessage:()=>false,
  dispose:async()=>({confirmed:[],unconfirmed:[],settled:[]}),
  run:async args=>{runs.push(args);throw stopError()}};
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 // 2026-11-27（P2-1）：每轮之间模拟 >5 分钟（既有飞书节流窗口是 5 分钟）——安全保持说明也不许因此重复。
 const realNow=Date.now;let clock=realNow();Date.now=()=>{clock+=6*60*1000;return clock};
 let first,second,third;
 try{
  first=await preStepRound(h,1);
  h.current={...h.current,roundsStarted:1};
  second=await preStepRound(h,2);
  h.current={...h.current,roundsStarted:2};
  third=await preStepRound(h,3);
 }finally{Date.now=realNow}
 assert.equal(runs.length,1,'第一轮会撞到已知墓碑（pool 在模型请求前就抛）');
 // 2026-11-27（P2-1 闭合）：首次安全保持必须有一条可见说明（goal-observer-error 既有管线，UI 会渲染），
 // 且只出现一次；它只说「已进入安全保持、需人工核查」，不是维修任务。
 const firstNotices=first.messages.filter(m=>m.source.kind==='goal-observer-error');
 assert.equal(firstNotices.length,1,'首次安全保持要有一条可见说明（不许静默停掉）');
 const noticeText=firstNotices[0].content[0].text;
 for(const piece of ['观察者进入安全保持','无法确认旧子会话 childId=child-tomb','不会继续调用/重建该观察者','主执行仍按既有授权继续','恢复路径','宿主本进程的 agents/sessions 注册表','沿用同一 childId 恢复观察','本轮写回 identity.json','注册表不可用或写盘失败','本进程的权威答案','看不到对方内存里的活 child','仍需人工核查','本条不授新权']){
  assert.ok(noticeText.includes(piece),`说明必须写清：${piece}（实际：${noticeText}）`);
 }
 assert.ok(!noticeText.includes('维修'),'安全保持不是维修任务，不许复用维修文本');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'能注入 decision.messages 就不再重复写 session');
 assert.equal(h.spawned.length,0,'停止未确认不许发飞书');
 assert.equal(second.messages.filter(m=>m.source.kind==='goal-observer-error').length,0,'第二轮不许再发说明');
 assert.equal(third.messages.filter(m=>m.source.kind==='goal-observer-error').length,0,'第三轮也不许再发说明');
 assert.equal(runs.length,1,'已知墓碑不再调 pool.run（更不会调第二模型）');
 assert.equal(resets.length,0,'不许因墓碑丢弃/重置观察者身份');
 assert.equal(h.spawned.length,0,'连续调用也不许发飞书');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0);
 assert.ok(second.messages.some(m=>m.id==='g2')&&third.messages.some(m=>m.id==='g3'),'安全保持：本轮照常交回主 agent（fail-open）');
 assert.equal(h.followups.length,0,'不唤醒新轮');
 // 一次诊断：既有 events.jsonl 只写一条 stop-unconfirmed
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(event=>event.kind==='stop-unconfirmed').length,1,'诊断只写一次，不每轮刷');
 assert.match(events[0].lastError,/父 agent 已不在/);
});

test('2026-11-29 跨主会话接手：观察者未交待在案时只说明一次、不维修、不发飞书、不新建',async()=>{
 __resetObserverNotifyThrottle();
 const dir=identityDir('handover-hold');const identityPath=path.join(dir,'identity.json');
 await mkdir(dir,{recursive:true});
 const key=observerKey(topicGoal);
 await writeFile(identityPath,JSON.stringify({at:'seed',topics:{[key]:{childId:'child-old',turns:4,historyChars:9,route:'{}',busy:false,stopUnconfirmed:false,parentSessionId:'session-previous'}}}));
 const runs=[],resets=[];
 const holdError=()=>Object.assign(new Error('观察者未交接：旧观察者仍有活运行时，本会话无权停止它（旧 childId=child-old，旧主会话=session-previous）。本轮不新建、不续接、不重试。'),{type:'HANDOVER_HOLD',code:'HANDOVER_HOLD',reason:'handover-hold',sessionId:'child-old',dispose:'kept',key});
 const pool={entries:new Map(),durable:new Map(),pendingStops:new Map(),
  restore:(k,snapshot)=>({restored:true,unconfirmed:snapshot.stopUnconfirmed===true}),
  park:async()=>({parked:true}),retain:async()=>{},
  reset:async k=>{resets.push(k)},disposeParent:async()=>{},isInternalMessage:()=>false,
  dispose:async()=>({confirmed:[],unconfirmed:[],settled:[]}),
  run:async args=>{runs.push(args);throw holdError()}};
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 const realNow=Date.now;let clock=realNow();Date.now=()=>{clock+=6*60*1000;return clock};
 let first,second;
 try{
  first=await preStepRound(h,1);
  h.current={...h.current,roundsStarted:1};
  second=await preStepRound(h,2);
 }finally{Date.now=realNow}
 assert.equal(runs.length,1,'第一轮撞到未交接（池在模型请求前就抛）');
 const notices=first.messages.filter(m=>m.source.kind==='goal-observer-error');
 assert.equal(notices.length,1,'首次未交接要有一条可见说明');
 const text=notices[0].content[0].text;
 for(const piece of ['【观察者未交接】','换了主会话','本会话无权停它','本轮没有观察者指令','主执行仍按既有授权继续','一个子会话只归创建它的那个主会话','不重置次数','本条不授新权']){
  assert.ok(text.includes(piece),`说明必须写清：${piece}（实际：${text}）`);
 }
 assert.ok(!text.includes('维修'),'未交接不是维修任务，不许复用维修文本');
 assert.ok(!text.includes('观察者进入安全保持'),'未交接不复用「停止未确认」措辞，免得读成同一个故障');
 assert.equal(second.messages.filter(m=>m.source.kind==='goal-observer-error').length,0,'第二轮不许再发说明');
 assert.equal(h.spawned.length,0,'未交接不许发飞书');
 assert.equal(resets.length,0,'不许丢弃/重置观察者身份');
 assert.ok(second.messages.some(m=>m.id==='g2'),'未交接仍 fail-open 交回主 agent');
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(event=>event.kind==='handover-hold').length,1,'诊断只写一次，不每轮刷');
 assert.equal(events.filter(event=>event.kind==='stop-unconfirmed').length,0,'不要写成 stop-unconfirmed');
});

test('第六批 P2-1：next 无法注入时用既有 session.append 退路，只一条说明、不重复',async()=>{
 __resetObserverNotifyThrottle();
 const dir=identityDir('tombstone-hold-fallback');const identityPath=path.join(dir,'identity.json');
 await mkdir(dir,{recursive:true});
 const key=observerKey(topicGoal);
 await writeFile(identityPath,JSON.stringify({at:'seed',topics:{[key]:{childId:'child-tomb',turns:2,historyChars:5,route:'{}',stopUnconfirmed:true,lastError:'父 agent 已不在 ctx.agents（会话可能已释放）'}}}));
 const runs=[];
 const stopError=()=>Object.assign(new Error('子会话停止未确认（key=墓碑 childId=child-tomb：父 agent 已不在 ctx.agents），禁止在该 key 上重建或恢复。'),{type:'UNCONFIRMED_STOP',code:'UNCONFIRMED_STOP',reason:'unconfirmed-stop',sessionId:'child-tomb',dispose:'unconfirmed',key});
 const pool={entries:new Map(),durable:new Map(),pendingStops:new Map([[key,{childId:'child-tomb',lastError:'父 agent 已不在 ctx.agents（会话可能已释放）',attempts:1,at:'t0'}]]),
  restore:()=>({restored:true,unconfirmed:true}),park:async()=>({parked:false,reason:'stop-unconfirmed'}),retain:async()=>{},
  reset:async()=>{},disposeParent:async()=>{},isInternalMessage:()=>false,
  dispose:async()=>({confirmed:[],unconfirmed:[],settled:[]}),
  run:async args=>{runs.push(args);throw stopError()}};
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 // next 返回 reject（非 enter）：说明注不进本次 decision.messages，只能走既有 session.append 退路。
 const source={kind:'goal',goalId:topicGoal.id,revision:topicGoal.revision,round:1};
 const message={id:'g1',source,content:[]};
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[message],signal:new AbortController().signal},async()=>({kind:'reject',messages:[message]}));
 assert.equal(decision.kind,'reject');
 assert.equal(runs.length,1);
 const appended=h.appended.filter(x=>x.data.source?.kind==='goal-observer-error');
 assert.equal(appended.length,1,'注不进去时用既有 append 退路，且只写一条');
 const text=appended[0].data.content[0].text;
 assert.ok(text.includes('观察者进入安全保持'));
 assert.ok(text.includes('childId=child-tomb'));
 assert.ok(text.includes('需人工核查'));
 assert.ok(!text.includes('维修'),'退路文本也不许复用维修措辞');
 assert.equal(h.spawned.length,0,'不许发飞书');
 // 下一轮：heldStops 已记，不再产生任何说明
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,1,'退路也只一条');
 assert.equal(runs.length,1,'第二轮不再进 pool.run');
});

// ══════════════ 2026-11-28 问人链路联动修复：新增回归 ══════════════
const askEventDir = tag => path.join(process.cwd(),'temp','observer-ask-events',`${tag}-${Math.random().toString(36).slice(2,8)}`);
const wait = ms => new Promise(r=>setTimeout(r,ms));
async function askFixture({decision,responses,askTimeoutMs=80,followup=false,diagnosticsPath,identityPath}={}){
 __resetObserverNotifyThrottle();
 const f=fixture(responses??[decision]);
 const pool=f.pool;
 const h=runtimeFixture(pool,{followup,spawn:exitSpawn});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs,...(diagnosticsPath?{diagnosticsPath}:{}),...(identityPath?{identityPath}:{})},{createContinuationPool:async()=>pool});
 await preStepAsk(h);
 // 发送在「ask 事件落盘之后」异步发生；等它真的 spawn 再让用例去喂回执。
 for(let i=0;i<120 && h.spawned.length===0;i++) await wait(5);
 h.fixtureState=f;
 return h;
}
async function askEvents(diagnosticsPath){
 try {
  const raw=await readFile(path.join(path.dirname(diagnosticsPath),'events.jsonl'),'utf8');
  return raw.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 } catch { return [] }
}
const askDecision=(q,options)=>JSON.stringify({action:'continue',instruction:'等回复',ask:[{q,...(options?{options}:{})}]});
test('问人链路：普通跨轮推进不取消 timer，超时只投一次（同 goal/revision active+armed）',async()=>{
 const dir=askEventDir('cross-round');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高',['yes=抬高']),followup:true,diagnosticsPath,askTimeoutMs:80});
 emitReceipt(h.spawned,0);
 h.current={...h.current,roundsStarted:1};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 const delivered=await until(()=>h.followups.length===1,6000);
 assert.ok(delivered,'跨普通轮只投一次（等真实投递，不靠固定 sleep）');
 assert.match(h.followups[0].content[0].text,/沉默表示放权推进，不是批准申请/);
 assert.doesNotMatch(h.followups[0].content[0].text,/按默认处理/);
 assert.equal(h.followups[0].source.allowed,false);
 assert.equal(h.followups[0].source.continueWork,true);
 h.current={...h.current,roundsStarted:2};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 await wait(80);
 assert.equal(h.followups.length,1,'后续轮不重复投');
 await untilEvent(diagnosticsPath,event=>event.kind==='ask-delivered',6000,'ask-delivered 事件');
 const events=await askEvents(diagnosticsPath);
 assert.equal(events.filter(e=>e.kind==='ask-timeout').length,1);
 assert.equal(events.filter(e=>e.kind==='ask-delivered').length,1);
});
test('真人白名单：status-review / plugin:tool-catalog 等自动来源不取消 pending；只有 source.kind=user 才取消（记 handled、非批准）',async()=>{
 const dir=askEventDir('auto-kinds');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('批不批审计',['yes=批']),followup:true,diagnosticsPath,askTimeoutMs:60});
 for(const kind of ['status-review','plugin:tool-catalog','subagent-settled','compact-checkpoint','agent-message','runtime-context','autodl-events']){
  await h.handlers.get('agent/inbox/inserted')({agent:h.theAgent,message:{source:{kind},content:[]}});
 }
 await untilEvent(diagnosticsPath,event=>event.kind==='ask-delivered',6000,'自动来源不影响超时投递');
 assert.equal(h.followups.length,1,'自动来源不算真人，超时照常投递');
 assert.equal((await askEvents(diagnosticsPath)).filter(e=>e.kind==='ask-cancelled'&&e.reason==='human-input').length,0,'自动来源不许触发 human-input 取消');
 const dir2=askEventDir('human-kind');await mkdir(dir2,{recursive:true});
 const diagnosticsPath2=path.join(dir2,'loaded.json');
 // r234：真人输入必须发生在窗口内才叫「窗口内取消」；60ms 会在 askFixture 就绪前就到期，
 // 放大到 400ms 并用 ask-created 的 deadlineAt 证明；判据仍是「取消不投递、不是批准」。
 const h2=await askFixture({decision:askDecision('批不批审计',['yes=批']),followup:true,diagnosticsPath:diagnosticsPath2,askTimeoutMs:400});
 const created=await askCreatedEvent(diagnosticsPath2);
 assert.ok(Date.now()<created.deadlineAt,'真人输入时仍必须在默认真人窗口内');
 await h2.handlers.get('agent/inbox/inserted')({agent:h2.theAgent,message:{source:{kind:'user'},content:[]}});
 await untilEvent(diagnosticsPath2,event=>event.kind==='ask-cancelled'&&event.reason==='human-input'&&event.status==='handled',6000,'真人输入取消为 handled');
 await waitPastDeadline(diagnosticsPath2, created, {askTimeoutMs:400});
 assert.equal(h2.followups.length,0,'真人输入后不投超时');
 const cancelled=(await askEvents(diagnosticsPath2)).filter(e=>e.kind==='ask-cancelled');
 assert.ok(cancelled.some(e=>e.reason==='human-input'&&e.status==='handled'&&e.allowed===false),'要留 human-input 审计且不是批准');
});
test('并发 ask 互不吞：新 ask 不清旧 timer，多条各自独立超时',async()=>{
 const responses=[askDecision('批不批A',['yes=批']),askDecision('批不批B',['yes=批'])];
 const h=await askFixture({responses,followup:true,askTimeoutMs:60});
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 await wait(40);
 assert.equal(h.spawned.length,2,'两条 ask 都发出');
 await wait(140);
 assert.equal(h.followups.length,2,'两条各自超时，不被新 ask 吞掉');
 assert.notEqual(h.followups[0].source.askId,h.followups[1].source.askId);
});
test('同 q 但 options/默认项不同 ⇒ 不同 ask（不误去重、并存）',async()=>{
 const responses=[
  JSON.stringify({action:'continue',instruction:'等A',ask:[{q:'下一步怎么选',options:['hold=先不动','go=推进']}]}),
  JSON.stringify({action:'continue',instruction:'等B',ask:[{q:'下一步怎么选',options:['go=推进','hold=先不动']}]}),
 ];
 const h=await askFixture({responses,followup:true,askTimeoutMs:60});
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 await wait(40);
 assert.equal(h.spawned.length,2,'同 q 不同默认项要并存');
 await wait(140);
 assert.equal(h.followups.length,2);
 assert.notEqual(h.followups[0].source.askId,h.followups[1].source.askId,'askId 必须纳入有序 options');
});
test('goal revision 变化 ⇒ pending ask 取消，不投递、不唤醒',async()=>{
 const dir=askEventDir('revision');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('批不批',['yes=批']),followup:true,diagnosticsPath,askTimeoutMs:60});
 h.current={...h.current,revision:2};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 await wait(120);
 assert.equal(h.followups.length,0);
 const ev=await askEvents(diagnosticsPath);
 assert.ok(ev.some(e=>e.kind==='ask-cancelled'&&e.reason==='revision-changed'&&e.allowed===false));
});
test('回执事件可读取：ask-created / ask-send(exitCode+messageId) / ask-timeout / ask-delivered',async()=>{
 const dir=askEventDir('events');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高',['yes=抬高']),followup:true,diagnosticsPath,askTimeoutMs:60});
 emitReceipt(h.spawned,0);
 await wait(140);
 const events=await askEvents(diagnosticsPath);
 const kinds=new Set(events.map(e=>e.kind));
 for(const kind of ['ask-created','ask-send','ask-timeout','ask-delivered']) assert.ok(kinds.has(kind),`缺事件 ${kind}`);
 const send=events.find(e=>e.kind==='ask-send');
 assert.equal(send.exitCode,0);assert.equal(send.returncode,0);assert.equal(send.messageId,'om_test_0001');assert.equal(send.ok,true);
 const timeout=events.find(e=>e.kind==='ask-timeout');
 assert.equal(timeout.allowed,false,'超时事件不得记录成批准');
 assert.equal(timeout.continueWork,true);
 assert.equal(timeout.selectedOption,null);
 assert.equal(timeout.verdict,'delegated-progress');
 assert.equal(timeout.messageId,'om_test_0001');
 const delivered=events.find(e=>e.kind==='ask-delivered');
 assert.equal(delivered.allowed,false);
 assert.equal(delivered.continueWork,true);
 assert.ok(events.every(e=>typeof e.at==='string'&&typeof e.askId==='string'));
});
test('exit 0 但没有 message_id ⇒ 送达未确认（unknown，不升级成失败），不默认',async()=>{
 const dir=askEventDir('empty-mid');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高'),diagnosticsPath,askTimeoutMs:60});
 h.spawned.handlers[0].close(0); // exit 0，但 stdout 没有任何回执
 await wait(120);
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(timeout.data.content[0].text,/送达未确认/);
 assert.doesNotMatch(timeout.data.content[0].text,/送达失败/,'无回执不能推断成发送失败');
 assert.doesNotMatch(timeout.data.content[0].text,/已确认送达，按默认处理/);
 const record=(await askEvents(diagnosticsPath)).find(e=>e.kind==='ask-timeout');
 assert.equal(record.delivery,'unknown','exit0 无 message_id 必须是 unknown');
});
test('问人事件持久写失败 ⇒ 不批准任何申请，但继续权限内工作（普通 goal 不被 block）',async()=>{
 const dir=askEventDir('persist-fail');await mkdir(dir,{recursive:true});
 await mkdir(path.join(dir,'events.jsonl')); // 让 appendFile 失败（目标是个目录）
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高',['yes=抬高']),diagnosticsPath,askTimeoutMs:60});
 emitReceipt(h.spawned,0);
 await wait(140);
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(timeout.data.content[0].text,/落盘失败/);
 assert.match(timeout.data.content[0].text,/申请未获批准/);
 assert.match(timeout.data.content[0].text,/继续已授权工作/,'记录坏了也只隔离该申请，不停目标');
 assert.doesNotMatch(timeout.data.content[0].text,/按默认处理|已自动允许/,'落盘失败不得静默自动批准');
 assert.equal(timeout.data.source.allowed,false);
 assert.equal(timeout.data.source.verdict,'persist-failed');
 const decision=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask');
 assert.ok(decision,'普通问人提示照常写会话，不 block goal');
});
test('暂停→同 revision 重新 armed：已入队的旧 timeout 结论仍作废、不执行默认',async()=>{
 const dir=askEventDir('pause-rearm');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高',['yes=抬高']),followup:true,diagnosticsPath,askTimeoutMs:60});
 emitReceipt(h.spawned,0);
 await wait(140);
 assert.equal(h.followups.length,1);
 const old=h.followups[0];
 h.current={...h.current,phase:'paused'};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 h.current={...h.current,phase:'active',activation:'armed'};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 const human={id:'u1',role:'user',source:{kind:'user'},content:[{type:'text',text:'人说话了'}]};
 let calls=0;
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[old,human],signal:new AbortController().signal},async()=>{calls++;return {kind:'enter',messages:[old,human]}});
 assert.equal(calls,1,'next 只调一次');
 assert.equal(decision.messages.includes(old),false,'同 revision 重 arm 也不得复活旧 timeout');
 assert.ok(decision.messages.includes(human),'不吞真人消息');
 const notice=decision.messages.find(m=>m.source?.kind==='goal-observer-error');
 assert.ok(notice,'要留明确作废说明');
 assert.match(notice.content[0].text,/已作废/);
 assert.doesNotMatch(notice.content[0].text,/按默认处理/);
});
test('热重载：新实例不接受旧实例队列里的 timeout（instanceId 不符即作废）',async()=>{
 const dir=askEventDir('reload');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高',['yes=抬高']),followup:true,diagnosticsPath,askTimeoutMs:60});
 emitReceipt(h.spawned,0);
 await wait(140);
 const old=h.followups[0];
 assert.ok(old);
 const f2=fixture([]);
 const h2=runtimeFixture(f2.pool);
 await apply(h2.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:60,diagnosticsPath},{createContinuationPool:async()=>f2.pool});
 let calls=0;
 const decision=await h2.handlers.get('agent/pre-step')({agent:h2.theAgent,messages:[old],signal:new AbortController().signal},async()=>{calls++;return {kind:'enter',messages:[old]}});
 assert.equal(calls,1);
 assert.equal(decision.messages.includes(old),false,'新实例不得消费旧实例的允许结论');
 assert.ok(decision.messages.some(m=>m.source?.kind==='goal-observer-error'),'要有作废说明');
});
test('同题已有终态（continued）后 10 分钟内不再 spawn',async()=>{
 const dir=askEventDir('dedupe-terminal');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:askDecision('审阅上限要不要抬高'),diagnosticsPath,askTimeoutMs:80});
 await untilEvent(diagnosticsPath,event=>event.kind==='ask-timeout',6000,'先到 continued 终态');
 assert.equal(h.spawned.length,1);
 await preStepAsk(h);
 assert.equal(h.spawned.length,1,'continued 终态后同题不重发');
 // 确认送达后的 continued 终态同样不重发
 const dir2=askEventDir('dedupe-continued');await mkdir(dir2,{recursive:true});
 const diagnosticsPath2=path.join(dir2,'loaded.json');
 const h2=await askFixture({decision:askDecision('另一件事要不要抬高上限',['yes=抬高']),diagnosticsPath:diagnosticsPath2,askTimeoutMs:80,followup:true});
 emitReceipt(h2.spawned,0);
 await untilEvent(diagnosticsPath2,event=>event.kind==='ask-delivered',6000,'确认送达后的 continued 终态');
 assert.equal(h2.followups.length,1);
 await preStepAsk(h2);
 assert.equal(h2.spawned.length,1,'continued 终态后同题不重发');
});
test('长问题尾部金额实际发出但同样不按默认；超 900 字截断（payloadTruncated）也不批',async()=>{
 const dir=askEventDir('payload');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const tailQ=`${'甲'.repeat(300)}，费用上限 80 元`;
 // r234：确认送达会重置 deadline；发送/回执/超时都异步，等真实超时结论，不靠固定 sleep。
 const h=await askFixture({decision:askDecision(tailQ,['yes=做','no=不做']),diagnosticsPath,askTimeoutMs:1000});
 emitReceipt(h.spawned,0);
 const t1=await untilAsync(()=>h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout'),8000,'长问题超时结论');
 const sent=(h.spawned[0]||[]).join(' ');
 assert.ok(sent.includes('费用上限 80 元'),'尾部金额必须在实际 payload 里');
 assert.match(t1.data.content[0].text,/已确认送达/);
 assert.match(t1.data.content[0].text,/申请未获批准/);
 assert.doesNotMatch(t1.data.content[0].text,/按默认处理/);
 assert.match(t1.data.content[0].text,/费用上限 80 元/);
 assert.equal(t1.data.source.allowed,false);
 const hugeQ=`${'乙'.repeat(950)}，费用上限 80 元`;
 const h2=await askFixture({decision:askDecision(hugeQ,['yes=做','no=不做']),diagnosticsPath,askTimeoutMs:1000});
 emitReceipt(h2.spawned,0);
 const t2=await untilAsync(()=>h2.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout'),8000,'截断问题超时结论');
 assert.match(t2.data.content[0].text,/被截断|payloadTruncated/);
 assert.match(t2.data.content[0].text,/申请未获批准/);
 assert.doesNotMatch(t2.data.content[0].text,/按默认处理/,'未实际发出的尾部条件不能算获批');
 assert.equal(t2.data.source.verdict,'payload-truncated');
 assert.equal(t2.data.source.continueWork,true,'截断只拦该申请，仍要继续权限内工作');
});
test('pendingAsks 传给观察者（稳定 askId 可引用；提示词声明不要重复问）',async()=>{
 const responses=[askDecision('批不批A',['yes=批']),askDecision('改成别的下一步')];
 const h=await askFixture({responses,askTimeoutMs:600});
 h.current={...h.current,roundsStarted:1};
 await preStepRound(h,2);
 const marker='本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n';
 const input=JSON.parse(h.fixtureState.runs[1].prompt.split(marker)[1]);
 assert.equal(input.pendingAsks.length,1,'上一条未决 ask 要传给观察者');
 assert.match(input.pendingAsks[0].askId,/^ask-/);
 assert.equal(input.pendingAsks[0].q,'批不批A');
 assert.deepEqual(input.pendingAsks[0].options,['yes=批']);
 assert.match(h.fixtureState.runs[1].prompt,/pendingAsks/);
 assert.match(h.fixtureState.runs[1].prompt,/不要重复问/);
});
test('项目内观察者提示词含默认推进/沉默不批规则与材料优先声明',async()=>{
 const f=fixture(['{"action":"continue","instruction":"核批准"}']);
 const local={...agent,session:{...agent.session,header:{cwd:projectRoot}}};
 await generate(ctx,local,goal,{round:1},[],config,new AbortController().signal,f.pool);
 const prompt=f.runs[0].prompt;
 assert.match(prompt,/不推进不允许作为默认选项/,'默认推进规则必须在 policy 里');
 assert.match(prompt,/沉默表示把后续路径交给 AI 决定，不是批准某个申请/);
 assert.match(prompt,/禁止自动选择 hold/,'禁止自动选 hold');
 assert.match(prompt,/禁止把 yes、同意或批准选项当成已获批/);
 assert.match(prompt,/沉默放权推进，不产生事项批准/,'2026-11-29 口径替换旧的永不代批清单');
 assert.doesNotMatch(prompt,/若第一项是「先不动\/hold」那默认就是 hold/,'旧提示词自相矛盾句必须删掉');
 assert.match(prompt,/不是本插件.*ask 计时器/,'材料里的两小时口径不是本计时器');
 assert.match(prompt,/不能据此新增人审类别/);
 assert.match(prompt,/越过方案审计/);
 const input=JSON.parse(prompt.split('本轮权威输入（以当前goal和新消息为准，旧历史不赋予授权）：\n')[1]);
 assert.equal(input.frameworkExpectations.status,'ready');
 assert.match(input.note,/两小时超时\/取消申请/);
 assert.match(input.note,/不是本插件 ask 计时器/);
 assert.match(input.note,/沉默表示放权推进，不批准申请/);
});
test('暂停/卸载不改变既有 child 身份语义：park/retain 同 key，卸载保留同一 childId 且只记 ask-cancel',async()=>{
 const dir=askEventDir('identity-safety');await mkdir(dir,{recursive:true});
 const identityPath=path.join(dir,'identity.json');const diagnosticsPath=path.join(dir,'loaded.json');
 const f=fixture([askDecision('批不批',['yes=批']),askDecision('批不批',['yes=批'])]);
 f.pool.dispose=async()=>({confirmed:[],unconfirmed:[],settled:[]});
 f.pool.disposeParent=async()=>{};
 f.pool.pendingStops=new Map();
 const h=runtimeFixture(f.pool,{followup:true});
 const originalKey=observerKey(topicGoal);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,askTimeoutMs:600,identityPath,diagnosticsPath},{createContinuationPool:async()=>f.pool});
 let disarmed=0;
 h.runtime.goals.disarm=()=>{disarmed++};
 await preStepAsk(h);
 assert.equal(f.entries.size,1,'有 child 身份');
 h.current={...h.current,activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 await wait(20);
 assert.equal(f.parks.at(-1),originalKey,'暂停只 park，不换 key');
 assert.equal(f.entries.size,0,'park 进 durable，不是销毁');
 h.current={...h.current,activation:'armed'};
 await h.handlers.get('goal/changed')({agent:h.theAgent});
 await wait(20);
 assert.deepEqual(f.retains.at(-1),[originalKey],'恢复收养同一 key');
 await preStepAsk(h);
 await wait(20);
 const before=JSON.parse(await readFile(identityPath,'utf8'));
 const childId=before.topics[originalKey]?.childId;
 assert.ok(childId,'身份盘面要有 childId');
 await unloadEffect(h.effects);
 assert.equal(disarmed,1,'卸载仍按既有语义 disarm 一次，与 ask 无关');
 const disk=JSON.parse(await readFile(identityPath,'utf8'));
 assert.equal(disk.topics[originalKey]?.childId,childId,'卸载不换 childId');
 const ev=await askEvents(diagnosticsPath);
 assert.ok(ev.some(e=>e.kind==='ask-cancelled'&&e.reason==='plugin-unload'&&e.allowed===false),'卸载只留失效原因，不恢复旧授权');
});
test('分类：普通提交 / submit_topic_report / 注册工具 / 安全关机不误判；线上提交与 restart 命中',()=>{
 for(const q of ['提交审计报告','调用 submit_topic_report 生成报告','发布本地报告','注册工具']){
  assert.equal(submitOnlyQuestion(q),false,`${q} 不是线上提交`);
  assert.equal(restartOnlyQuestion(q),false,`${q} 不是重启授权`);
 }
 assert.equal(humanOnlyQuestion('注册工具'),false,'注册工具不是开户');
 assert.equal(humanOnlyQuestion('注册账号'),true,'注册账号仍标注需真人留意');
 assert.equal(submitOnlyQuestion('把这版提交到Kaggle'),true);
 assert.equal(submitOnlyQuestion('deploy to prod'),true);
 assert.equal(restartOnlyQuestion('restart server'),true);
 assert.equal(restartOnlyQuestion('重启机器'),true);
 assert.equal(restartOnlyQuestion('关机'),false,'关机/安全停机不是重启授权类（也不得被旧五类硬拦）');
 const d=parseDecision(JSON.stringify({action:'continue',instruction:'等回复',ask:[
  {q:'要不要提交审计报告'},
  {q:'把这版提交到Kaggle'},
  {q:'要不要安全关机'},
 ]}));
 assert.equal(d.ask[0].submit,false,'普通提交不得当线上提交');
 assert.equal(d.ask[1].submit,true,'明确 Kaggle 提交才是线上提交');
 assert.equal(d.ask[2].submit,false);assert.equal(d.ask[2].restart,false,'安全关机不按永不代批处理');
});
test('问人：card 确认失败回退 text 必须带完整有序 options（含第一项金额），但送达也不按默认',async()=>{
 const dir=askEventDir('text-fallback-options');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askFixture({decision:JSON.stringify({action:'continue',instruction:'等回复',ask:[{q:'下一步怎么走',options:['yes=继续，上限 40 元','no=先不动']}]}),diagnosticsPath,askTimeoutMs:1000});
 h.spawned.handlers[0].close(2); // card 确认失败 ⇒ 只回退一次 text
 // 2026-11-29：回退 text 是异步 spawn+pipe 结算，80ms 窗口在负载下会先超时（曾实测没等到送达就把 timeout 结论写成
 // card 失败）。这里把窗口放大到 1 秒并等回退真正结算完，再验「已确认送达」——判据仍是送达状态，不是改断言掩盖行为。
 await wait(150);
 assert.equal(h.spawned.length,2,'card 确认失败才回退 text');
 const textArgs=h.spawned[1].join(' ');
 assert.ok(textArgs.includes('yes=继续，上限 40 元'),'text 必须完整带第一项（含金额）');
 assert.ok(textArgs.includes('no=先不动'),'text 必须带全部有序选项');
 assert.match(textArgs,/选项（仅供真人选择，不自动选第一项）/,'回退文本不得声称第一项会自动执行');
 assert.match(textArgs,/不自动选择任何按钮，不默认 hold/);
 assert.match(textArgs,/答复窗口 1 秒；期间也继续已授权工作/,'回退文本写答复窗口，不写「默认等」');
 assert.doesNotMatch(textArgs,/默认等/);
 assert.match(textArgs,/40 元/,'金额必须实际出现在发出的 text 里');
 emitReceipt(h.spawned,1); // text 确认送达
 await wait(1300);
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(timeout.data.content[0].text,/已确认送达/);
 assert.match(timeout.data.content[0].text,/yes=继续/);
 assert.match(timeout.data.content[0].text,/申请未获批准/);
 assert.doesNotMatch(timeout.data.content[0].text,/按默认处理/);
 assert.equal(timeout.data.source.allowed,false);
 const ev=await askEvents(diagnosticsPath);
 const send=ev.find(e=>e.kind==='ask-send'&&e.channel==='text-fallback');
 assert.equal(send.ok,true);
 assert.equal(ev.find(e=>e.kind==='ask-timeout').payloadTruncated,false,'完整发出的回退文本也不产生批准');
});
test('问人：text 回退内容超安全上界 ⇒ payloadTruncated，送达也不批（仍继续权限内工作）',async()=>{
 const dir=askEventDir('text-truncated');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const q='丙'.repeat(700);
 const options=[`a=${'丁'.repeat(110)}`,`b=${'戊'.repeat(110)}`,`c=${'己'.repeat(110)}`,`d=${'庚'.repeat(110)}`];
 const h=await askFixture({decision:JSON.stringify({action:'continue',instruction:'等回复',ask:[{q,options}]}),diagnosticsPath,askTimeoutMs:1000});
 h.spawned.handlers[0].close(2);
 await wait(150);
 assert.equal(h.spawned.length,2);
 assert.match(h.spawned[1].join(' '),/…/, '超安全上界的 text 会被截断');
 emitReceipt(h.spawned,1);
 await wait(1300);
 const timeout=h.appended.find(x=>x.data.source?.kind==='goal-observer-ask-timeout');
 assert.match(timeout.data.content[0].text,/被截断|payloadTruncated/);
 assert.match(timeout.data.content[0].text,/申请未获批准/);
 assert.match(timeout.data.content[0].text,/继续已授权工作/);
 assert.doesNotMatch(timeout.data.content[0].text,/按默认处理/,'未完整发出的条件不能算获批');
 assert.equal(timeout.data.source.verdict,'payload-truncated');
 assert.equal((await askEvents(diagnosticsPath)).find(e=>e.kind==='ask-timeout').payloadTruncated,true);
});

// ══════════════ 2026-11-29 用户口径：沉默只放权推进，不批准申请；不推进不得作为默认 ══════════════
test('2026-11-29 导出：nonProgressOption 识别 hold/等待/维持现状，推进项不误判；askDefaultPlan 不选按钮',()=>{
 for(const option of ['hold=先不动','wait=等待评测结果','no=不动','pause=暂停','x=维持现状','x=保持现状','x=暂不推进','x=先等结果','x=等你确认','x=稍后处理','x=搁置','x=暂缓','x=不批','x=hold','x=wait','x=do nothing','x=keep the status quo','x=not now']){
  assert.equal(nonProgressOption(option),true,`应判非推进：${option}`);
 }
 for(const option of ['go=继续跑下一批','yes=抬高上限','x=先修 R102 再跑','x=继续等评测结果后取包','x=重试一次','x=核对原始证据','x=提交审计报告','x=回滚到上一版本并复测']){
  assert.equal(nonProgressOption(option),false,`不许误判推进项：${option}`);
 }
 const plan=askDefaultPlan({q:'下一步怎么走',options:['hold=先不动','go=推进']});
 assert.equal(plan.kind,'delegated-progress');
 assert.equal(plan.selectedOption,null,'不自动选择任何按钮');
 assert.equal(plan.rejectedDefault,'hold=先不动','hold 首项要留证据但不执行');
 assert.match(plan.text,/继续已授权工作/);
 assert.doesNotMatch(plan.text,/先不动|按默认/);
 assert.equal(askDefaultPlan({q:'下一步怎么走',options:['go=推进']}).rejectedDefault,null);
 const noOptions=askDefaultPlan({q:'批不批'});
 assert.equal(noOptions.kind,'delegated-progress');
 assert.equal(noOptions.selectedOption,null);
 assert.equal(noOptions.rejectedDefault,null,'空选项没有首项可拒绝，但也不选任何按钮');
});
test('2026-11-29 parseDecision：等待式 instruction 回退为继续已授权工作，正常具体指令保持原文',()=>{
 const fallback=askDefaultPlan({}).text;
 assert.match(fallback,/继续已授权工作/);
 for(const idle of ['等回复','等待真人确认','先不动','暂不处理','维持现状','保持现状','暂停一下','hold','wait for approval','waiting for user reply','do nothing for now','等你确认后再跑','等真人回复后再推进','继续等待真人答复','本轮先不动','什么都不做','不做','先停一天','休息一轮']){
  const d=parseDecision(JSON.stringify({action:'continue',instruction:idle}));
  assert.equal(d.instruction,fallback,`等待式指令必须回退：${idle}`);
 }
 for(const concrete of ['读取第 3 节并修复 R102','继续跑下一批','继续等评测结果后取包','先修 R102 再跑','核对原始证据并写进现状页','把结论发到飞书并继续推进','等待已启动的离线测试完成后读取结果','wait for the running test job to finish']){
  const d=parseDecision(JSON.stringify({action:'continue',instruction:concrete}));
  assert.equal(d.instruction,concrete,`具体推进指令不得被改写：${concrete}`);
 }
 // complete 的 instruction 为空、evidence 不受影响
 const c=parseDecision('{"action":"complete","evidence":"验收齐"}');
 assert.equal(c.instruction,'');
 assert.equal(c.evidence,'验收齐');
});
test('2026-11-29：hold 作为第一项 ⇒ 按钮照发，但超时不默认、不批准、只放权继续权限内工作',async()=>{
 const dir=askEventDir('hold-first');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'下一步怎么走',options:['hold=先不动','go=继续跑下一批']}]}),{followup:true,diagnosticsPath,askTimeoutMs:60});
 assert.equal(h.spawned.length,1);
 assert.ok(h.spawned[0].includes('hold=先不动'),'hold 按钮仍要发给真人（可留，但不能作为默认）');
 const card=h.spawned[0].join(' ');
 assert.match(card,/不自动选择任何按钮，不默认 hold/);
 assert.doesNotMatch(card,/按默认处理|不回复即自动允许/);
 const observation=h.preStepResult.messages.find(m=>m.source.kind==='goal-observer');
 assert.match(observation.content[0].text,/沉默表示放权推进，不批准任何选项，不自动 hold/);
 emitReceipt(h.spawned,0);
 await wait(140);
 const msg=h.followups[0];assert.ok(msg,'超时仍要投递推进结论一次');
 const text=msg.content[0].text;
 assert.equal(msg.source.allowed,false,'沉默不产生批准');
 assert.equal(msg.source.continueWork,true,'沉默只放权继续权限内工作');
 assert.equal(msg.source.selectedOption,null,'不执行任何按钮');
 assert.equal(msg.source.verdict,'delegated-progress');
 assert.match(text,/申请未获批准/);
 assert.match(text,/继续已授权工作/);
 assert.doesNotMatch(text,/按默认处理|按第一项|已允许|已自动允许/);
 const events=await askEvents(diagnosticsPath);
 const created=events.find(e=>e.kind==='ask-created');
 assert.equal(created.defaultMode,'delegated-progress');
 assert.equal(created.selectedOption,null);
 const timeout=events.find(e=>e.kind==='ask-timeout');
 assert.equal(timeout.allowed,false);assert.equal(timeout.continueWork,true);assert.equal(timeout.selectedOption,null);
});
test('2026-11-29：全部选项都是 hold/等待 ⇒ 同样不选任何按钮，继续权限内工作',async()=>{
 const dir=askEventDir('all-hold');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'要不要先停一天',options:['hold=先不动','wait=再等等']}]}),{followup:true,diagnosticsPath,askTimeoutMs:60});
 assert.ok(h.spawned[0].includes('hold=先不动'));assert.ok(h.spawned[0].includes('wait=再等等'));
 emitReceipt(h.spawned,0);
 await wait(140);
 const text=h.followups[0].content[0].text;
 assert.doesNotMatch(text,/按默认处理|按第一项|已允许/);
 assert.match(text,/申请未获批准/);assert.match(text,/继续已授权工作/);
 assert.equal(h.followups[0].source.allowed,false);
 assert.equal(h.followups[0].source.selectedOption,null);
});
test('2026-11-29：空选项问人 ⇒ 不再「无选项视为该事项放行」，只放权推进',async()=>{
 const dir=askEventDir('no-options');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'批不批第三次审计'}]}),{followup:true,diagnosticsPath,askTimeoutMs:60});
 assert.equal(h.spawned.length,1);assert.ok(h.spawned[0].includes('text'));
 emitReceipt(h.spawned,0);
 await wait(140);
 const text=h.followups[0].content[0].text;
 assert.doesNotMatch(text,/无选项视为该事项放行|按默认处理|已允许/);
 assert.match(text,/申请未获批准/);assert.match(text,/继续已授权工作/);
 assert.equal(h.followups[0].source.allowed,false);
 assert.equal(h.followups[0].source.verdict,'delegated-progress');
});
test('2026-11-29：yes=批准 / 同意 也不因沉默产生批准（只放权推进）',async()=>{
 const dir=askEventDir('yes-option');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 for(const option of ['yes=批准','A=同意并执行','ok=批']){
  const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'批不批第三次审计',options:[option]}]}),{followup:true,diagnosticsPath,askTimeoutMs:60});
  emitReceipt(h.spawned,0);
  await wait(140);
  const text=h.followups[0].content[0].text;
  assert.doesNotMatch(text,/已允许|按默认处理|按第一项/,option);
  assert.match(text,/申请未获批准/,option);
  assert.equal(h.followups[0].source.allowed,false,option);
  assert.equal(h.followups[0].source.selectedOption,null,option);
  assert.equal(h.followups[0].source.verdict,'delegated-progress',option);
 }
});
test('2026-11-29 人工 hold：窗口内真人说「先别动」⇒ 取消为 handled（不是批准），不投超时',async()=>{
 const dir=askEventDir('human-hold');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 // r234：pre-step 本身就要几十毫秒，60ms 窗口会在真人输入前到期；放大到 400ms 并用 deadlineAt 证明仍在窗口内。
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'下一步怎么走',options:['hold=先不动','go=推进']}]}),{followup:true,diagnosticsPath,askTimeoutMs:400});
 await untilSpawned(h,1);
 const created=await askCreatedEvent(diagnosticsPath);
 emitReceipt(h.spawned,0);
 assert.ok(Date.now()<created.deadlineAt,'真人 hold 必须发生在默认真人窗口内');
 await h.handlers.get('agent/inbox/inserted')({agent:h.theAgent,message:{source:{kind:'user'},content:[{type:'text',text:'先别动，等我确认'}]}});
 await untilEvent(diagnosticsPath,event=>event.kind==='ask-cancelled'&&event.reason==='human-input'&&event.status==='handled',6000,'人工 hold 取消为 handled');
 await waitPastDeadline(diagnosticsPath, created, {askTimeoutMs:400, expectDelivered:true});
 assert.equal(h.followups.length,0,'真人 hold 后不得再投超时推进结论');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0,'人工 hold 不写超时结论');
 const ev=await askEvents(diagnosticsPath);
 assert.ok(ev.some(e=>e.kind==='ask-cancelled'&&e.reason==='human-input'&&e.status==='handled'&&e.allowed===false),'人工 hold 只取消为 handled，不是批准');
});
test('2026-11-29 人工 hold：旧推进结论作废、真人消息不被吞、不 resume/不重启',async()=>{
 const dir=askEventDir('human-hold-queue');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'下一步怎么走',options:['hold=先不动','go=推进']}]}),{followup:true,diagnosticsPath,askTimeoutMs:100});
 await untilSpawned(h,1);
 emitReceipt(h.spawned,0);
 const got=await until(()=>h.followups.length===1,8000);
 assert.ok(got,'超时推进结论必须先真实投递一次（等真实投递，不靠固定 sleep）');
 const old=h.followups[0];
 const human={id:'u-hold',role:'user',source:{kind:'user'},content:[{type:'text',text:'先别动，等我确认'}]};
 // 真人消息走宿主 inbox 事件（真实路径：先通知插件，再进 pre-step）——这一步应当让旧推进结论失效。
 await h.handlers.get('agent/inbox/inserted')({agent:h.theAgent,message:human});
 let calls=0;
 const decision=await h.handlers.get('agent/pre-step')({agent:h.theAgent,messages:[old,human],signal:new AbortController().signal},async()=>{calls++;return {kind:'enter',messages:[old,human]}});
 assert.equal(calls,1,'next 只调一次');
 assert.equal(decision.messages.includes(old),false,'人工 hold 后旧推进结论作废，不执行');
 assert.ok(decision.messages.includes(human),'真人消息不能被吞');
 assert.ok(decision.messages.some(m=>m.source?.kind==='goal-observer-error'),'要留作废说明');
 assert.equal(h.current.phase,'active','插件不改 goal 状态');
 assert.equal(h.current.activation,'armed');
 assert.equal(h.followups.length,1,'人工 hold 不唤醒新轮');
});
test('2026-11-29：暂停 / disarm 下 hold 首项也不投递、不自动恢复',async()=>{
 for(const flip of [{phase:'paused'},{activation:'disarmed'}]){
  const dir=askEventDir('hold-paused-'+String(flip.phase??flip.activation));await mkdir(dir,{recursive:true});
  const diagnosticsPath=path.join(dir,'loaded.json');
  // r234：same window/deadline 证据；60ms 会在发送就绪前先超时。
  const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'下一步怎么走',options:['hold=先不动','go=推进']}]}),{followup:true,diagnosticsPath,askTimeoutMs:400});
  await untilSpawned(h,1);
  const created=await askCreatedEvent(diagnosticsPath);
  emitReceipt(h.spawned,0);
  h.current={...h.current,...flip};
  await h.handlers.get('goal/changed')({agent:h.theAgent});
  const expected=flip.phase?'goal-paused':'goal-disarmed';
  await untilEvent(diagnosticsPath,event=>event.kind==='ask-cancelled'&&event.allowed===false&&event.reason===expected,6000,'暂停/disarm 取消审计');
  await waitPastDeadline(diagnosticsPath, created, {askTimeoutMs:400, expectDelivered:true});
  assert.equal(h.followups.length,0,`${JSON.stringify(flip)} 不许投递`);
  assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-ask-timeout').length,0);
  assert.equal(h.current.phase,flip.phase??'active','插件不得自动恢复');
  assert.equal(h.current.activation,flip.activation??'armed','插件不得自动 re-arm');
  const ev=await askEvents(diagnosticsPath);
  assert.ok(ev.some(e=>e.kind==='ask-cancelled'&&e.allowed===false&&['goal-paused','goal-disarmed'].includes(e.reason)),'取消要留审计且不是批准');
 }
});
test('2026-11-29：无送达仍继续权限内工作，但不产生批准',async()=>{
 const dir=askEventDir('no-delivery-continue');await mkdir(dir,{recursive:true});
 const diagnosticsPath=path.join(dir,'loaded.json');
 const h=await askOnce(JSON.stringify({action:'continue',instruction:'继续推进',ask:[{q:'批不批第三次审计',options:['yes=批准']}]}),{followup:true,diagnosticsPath,askTimeoutMs:60});
 // 不喂任何回执：送达未确认
 await until(()=>h.followups.length===1,8000);
 const text=h.followups[0].content[0].text;
 assert.match(text,/送达未确认/);
 assert.match(text,/申请未获批准/);
 assert.match(text,/继续已授权工作/);
 assert.doesNotMatch(text,/按默认处理|已允许/);
 assert.equal(h.followups[0].source.allowed,false);
 assert.equal(h.followups[0].source.continueWork,true);
 assert.equal(h.followups[0].source.verdict,'delivery-unknown');
 const ev=await askEvents(diagnosticsPath);
 const timeout=ev.find(e=>e.kind==='ask-timeout');
 assert.equal(timeout.allowed,false);assert.equal(timeout.delivery,'unknown');assert.equal(timeout.continueWork,true);
});

// ══════════════ 2026-11-29 0.2.8-delegated-progress-sticky-stop：盘面保护/内存闸门/读失败回归 ══════════════
function stickyPool({entries=[],durable=[],pending=[],restoreHook}={}){
 const entriesMap=new Map(entries),durableMap=new Map(durable),pendingMap=new Map(pending);const runs=[];
 const pool={entries:entriesMap,durable:durableMap,pendingStops:pendingMap,
  restore:(key,snap)=>{restoreHook?.(key,snap);return {restored:true,unconfirmed:snap?.stopUnconfirmed===true}},
  park:async key=>{const e=entriesMap.get(key);if(e){entriesMap.delete(key);durableMap.set(key,e);return {parked:true}}return {parked:false,reason:'missing'}},
  retain:async()=>{},reset:async()=>{},disposeParent:async()=>{},isInternalMessage:()=>false,
  dispose:async()=>({confirmed:[],unconfirmed:[],settled:[]}),
  run:async args=>{
   if(pendingMap.has(args.key)){const r=pendingMap.get(args.key);throw Object.assign(new Error(`子会话停止未确认（key=${args.key} childId=${r.childId}）：${r.lastError||''}，禁止在该 key 上重建或恢复。`),{type:'UNCONFIRMED_STOP',code:'UNCONFIRMED_STOP',reason:'unconfirmed-stop',sessionId:r.childId,key:args.key});}
   runs.push(args);entriesMap.set(args.key,{id:'child-new',key:args.key,turns:1,historyChars:0,route:'{}',busy:false,retired:false});durableMap.delete(args.key);return {sessionId:'child-new',turn:1,fresh:true,output:'{"action":"continue","instruction":"推进"}',events:[],session:{},tools:[],registryTools:[]};
  }};
 return {pool,runs,entries:entriesMap,durable:durableMap,pending:pendingMap};
}
async function seedIdentityFile(tag,doc){const dir=path.join(process.cwd(),'temp','observer-sticky-stop',`${tag}-${Math.random().toString(36).slice(2,8)}`);await mkdir(dir,{recursive:true});const identityPath=path.join(dir,'identity.json');if(doc!==undefined)await writeFile(identityPath,typeof doc==='string'?doc:JSON.stringify(doc));return {dir,identityPath};}
const readIdentity=async file=>JSON.parse(await readFile(file,'utf8'));
async function runUnload(h){let cleanup;for(const factory of [...h.effects].reverse()){const candidate=factory();if(typeof candidate==='function'){cleanup=candidate;break}}assert.equal(typeof cleanup,'function','要能取到卸载回调');await cleanup();}
const sealedGoal=id=>({id,revision:1,objective:`[观察者]${id}`});

test('2026-11-29 sticky-stop：冷恢复读到 true 后首次 pre-step run 直接被拦（不新建/不冷续接）',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('cold-true',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}});
 const {pool,runs}=stickyPool();
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 const decision=await preStepRound(h,1);
 assert.equal(runs.length,0,'墓碑在内存/盘面都为 true 时不许新建或续接 child');
 assert.equal(h.spawned.length,0,'不许发飞书');
 assert.ok(decision?.messages?.some(m=>m.source.kind==='goal-observer-error'),'安全保持要留一条可见说明（不是维修任务）');
 assert.equal((await readIdentity(identityPath)).topics[key].stopUnconfirmed,true,'盘面墓碑不许被清');
});

test('2026-11-29 sticky-stop：新实例内存 false、旧实例随后写 true ⇒ 普通落盘保留保护并回灌闸门',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('race-persist',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}});
 const {pool,runs}=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'old-instance',lastError:'缺少父 agent 实例',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'缺少父 agent 实例',unconfirmedAt:'T0'}}}));
 h.current={...topicGoal,phase:'paused',activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 await new Promise(r=>setTimeout(r,60));
 const disk=await readIdentity(identityPath);
 assert.equal(disk.topics[key].stopUnconfirmed,true,'普通落盘不许把盘面 true 降成 false');
 assert.equal(disk.topics[key].lastError,'缺少父 agent 实例','不许删 lastError');
 assert.equal(disk.topics[key].unconfirmedAt,'T0','不许改墓碑时间');
 assert.equal(disk.topics[key].childId,'child-old');
 assert.equal(disk.lastError,'缺少父 agent 实例','top lastError 不许因本实例 Map 空就归 null');
 assert.equal(pool.pendingStops.get(key)?.childId,'child-old','盘面 true 必须回灌 pendingStops（run 的唯一闸门）');
 await assert.rejects(generate(ctx,agent,topicGoal,{round:1},[],{...config,identityPath},new AbortController().signal,pool),/UNCONFIRMED_STOP|停止未确认/);
 assert.equal(runs.length,0,'回灌后该 key 的 run 必须被拦（不 start/不 sendMessage）');
});

test('2026-11-29 sticky-stop：同 key 不同 child 的 confirmed 不能清旧保护',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('diff-child',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}});
 const {pool}=stickyPool({entries:[[key,{id:'child-new2',key,turns:4,historyChars:6,route:'{}',busy:false,retired:false}]]});
 pool.dispose=async()=>({confirmed:[{key,childId:'child-new2'}],unconfirmed:[],settled:['ok']});
 const h=runtimeFixture(pool);h.current={...topicGoal,phase:'paused'};
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await runUnload(h);
 const disk=await readIdentity(identityPath);
 assert.equal(disk.topics[key].childId,'child-old','不许换 childId');
 assert.equal(disk.topics[key].stopUnconfirmed,true,'不同 child 的 confirmed 不许清旧保护');
 assert.equal(disk.topics[key].lastError,'父已释放');
});

test('2026-11-29 sticky-stop：同 key 同 child 的精确 confirmed 才能清旧保护',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('exact-child',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}});
 const {pool}=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 pool.dispose=async()=>({confirmed:[{key,childId:'child-old'}],unconfirmed:[],settled:['ok']});
 const h=runtimeFixture(pool);h.current={...topicGoal,phase:'paused'};
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await runUnload(h);
 const disk=await readIdentity(identityPath);
 assert.notEqual(disk.topics[key].stopUnconfirmed,true,'真实精确 drain 成功才允许清墓碑');
 assert.equal(disk.topics[key].childId,'child-old','清墓碑也保留同一 childId');
});

test('2026-11-29 sticky-stop：逐 key 无关项不变（finetune 正常行不被墓碑行影响）',async()=>{
 const key=observerKey(topicGoal);const finetune='["goal-observer-topic","finetune"]';
 const {dir,identityPath}=await seedIdentityFile('unrelated-key',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'},[finetune]:{childId:'f1',turns:23,historyChars:100,route:'{"p":"m"}',busy:false,stopUnconfirmed:false}}});
 const {pool}=stickyPool({entries:[[finetune,{id:'f1',key:finetune,turns:23,historyChars:100,route:'{"p":"m"}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 h.current={...topicGoal,phase:'paused',activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 await new Promise(r=>setTimeout(r,60));
 const disk=await readIdentity(identityPath);
 assert.equal(disk.topics[key].stopUnconfirmed,true);
 assert.equal(disk.topics[finetune].childId,'f1');
 assert.equal(disk.topics[finetune].turns,23);
 assert.equal(disk.topics[finetune].historyChars,100);
 assert.notEqual(disk.topics[finetune].stopUnconfirmed,true);
 assert.equal(disk.lastError,'父已释放','top lastError 保留盘面错误');
});

test('2026-11-29 sticky-stop：park missing / 未确认不降级盘面保护',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('park-missing',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}});
 const {pool}=stickyPool();
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 h.current={...topicGoal,phase:'paused',activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 await new Promise(r=>setTimeout(r,60));
 const disk=await readIdentity(identityPath);
 assert.equal(disk.topics[key].stopUnconfirmed,true,'park missing 不许清墓碑');
 assert.equal(disk.topics[key].lastError,'父已释放');
 assert.equal(pool.pendingStops.get(key)?.childId,'child-old','仍要回灌闸门');
});

test('2026-11-29 sticky-stop：busy:true 崩溃兜底不被缺结论的旧快照清，真实进展可更新 busy:false',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('busy-crash',{at:'seed',topics:{[key]:{childId:'c1',turns:2,historyChars:5,route:'{}',busy:true}}});
 const {pool}=stickyPool({entries:[[key,{id:'c1',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 h.current={...topicGoal,phase:'paused',activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 // r234：落盘是「读-改-写整文件」真异步；等盘面真的写出这一轮（at 已变）再断言，不靠 60ms sleep。
 let disk=await untilIdentity(identityPath,doc=>doc.at!=='seed'&&doc.topics?.[key]?.busy===true&&doc.topics?.[key]?.turns===2,8000,'首轮崩溃兜底落盘');
 assert.equal(disk.topics[key].busy,true,'没有真实结论时不许把崩溃兜底 busy:true 清掉');
 pool.durable.get(key).turns=3;
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 disk=await untilIdentity(identityPath,doc=>doc.topics?.[key]?.busy===false&&doc.topics?.[key]?.turns===3,8000,'真实进展更新 busy:false');
 assert.equal(disk.topics[key].busy,false,'同一 child 真实跑出更多轮次后可更新 busy:false');
 assert.equal(disk.topics[key].turns,3);
});

test('2026-11-29 sticky-stop：identity.json 损坏 ⇒ 本轮不跑 child、不写盘、warn+事件一次；ENOENT 按首次无文件正常跑',async()=>{
 // 损坏：非 ENOENT 读失败
 const {dir,identityPath}=await seedIdentityFile('corrupt','{not json');
 const corrupt={...stickyPool()};
 const h=runtimeFixture(corrupt.pool);const warns=[];h.runtime.logger={warn:m=>warns.push(String(m)),info(){}};
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>corrupt.pool});
 const first=await preStepRound(h,1);
 assert.equal(corrupt.runs.length,0,'损坏时不许新建/冷续接 child');
 assert.equal(h.spawned.length,0,'不许触发真人审批/飞书');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'不许触发维修任务');
 assert.ok(first?.messages?.some(m=>m.id==='g1'),'主 agent next() 照常继续');
 assert.equal(await readFile(identityPath,'utf8'),'{not json','读失败不许覆盖盘面');
 await preStepRound(h,2);
 assert.equal(corrupt.runs.length,0,'恢复前每轮都不跑 child');
 assert.equal(warns.filter(x=>/不可用/.test(x)).length,1,'同一路径只 warn 一次');
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(e=>e.kind==='identity-read-failed').length,1,'只留一条读失败事件');
 // ENOENT：首次无文件（仍是空盘面）允许正常新建
 const missing=await seedIdentityFile('enoent');
 const fresh=stickyPool();
 const h2=runtimeFixture(fresh.pool);
 await apply(h2.runtime,{enabled:true,identityPath:missing.identityPath,diagnosticsPath:path.join(missing.dir,'loaded.json')},{createContinuationPool:async()=>fresh.pool});
 await preStepRound(h2,1);
 assert.equal(fresh.runs.length,1,'ENOENT 是首次无文件，不许当损坏拦住正常新建');
 const created=await readIdentity(missing.identityPath);
 assert.ok(created.topics[observerKey(topicGoal)],'首轮后要正常落盘身份');
});

test('2026-11-29 sticky-stop：盘面 true + 本实例内存不同 child，且中间没有 persist ⇒ pre-step 仍按 key 拦',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('diff-child-run',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}});
 const {pool,runs}=stickyPool({durable:[[key,{id:'child-other',key,turns:1,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'old',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}}));
 await preStepRound(h,1);
 assert.equal(runs.length,0,'盘面 true 就该按 key 拦（不同 child 也不许 start/sendMessage）');
 assert.equal(pool.durable.get(key)?.id,'child-other','不许删/换已有身份');
 assert.equal(pool.pendingStops.get(key)?.childId,'child-old','回灌的是盘面 child');
});

test('2026-11-29 sticky-stop：两个模块副本共享每 identityPath 串行链，并发落盘不丢 key/不丢保护',async()=>{
 const second=await import('./continuable-observer.mjs?copy=2');
 const topicKey=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('shared-chain',{at:'seed',topics:{[topicKey]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0'}}});
 const goalA=sealedGoal('gA'),goalB=sealedGoal('gB');
 const a=stickyPool({entries:[[observerKey(goalA),{id:'cA',key:observerKey(goalA),turns:1,historyChars:1,route:'{}',busy:false,retired:false}]]});
 const b=stickyPool({entries:[[observerKey(goalB),{id:'cB',key:observerKey(goalB),turns:1,historyChars:1,route:'{}',busy:false,retired:false}]]});
 const hA=runtimeFixture(a.pool);hA.current={...goalA,phase:'paused',activation:'disarmed'};
 const hB=runtimeFixture(b.pool);hB.current={...goalB,phase:'paused',activation:'disarmed'};
 await apply(hA.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'a.json')},{createContinuationPool:async()=>a.pool});
 await second.apply(hB.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'b.json')},{createContinuationPool:async()=>b.pool});
 await Promise.all([hA.handlers.get('goal/activation-changed')({sessionId:hA.theAgent.session.id}),hB.handlers.get('goal/activation-changed')({sessionId:hB.theAgent.session.id})]);
 // r234：两个副本的落盘共享同一条串行链，两次读-改-写要真写完才看盘面（80ms 固定 sleep 不够）。
 const disk=await untilIdentity(identityPath,doc=>Boolean(doc.topics?.[observerKey(goalA)]&&doc.topics?.[observerKey(goalB)]&&doc.topics?.[topicKey]?.stopUnconfirmed===true),8000,'两个副本并发落盘');
 assert.ok(disk.topics[observerKey(goalA)],'并发落盘不许丢 A 的 key');
 assert.ok(disk.topics[observerKey(goalB)],'并发落盘不许丢 B 的 key');
 assert.equal(disk.topics[topicKey].stopUnconfirmed,true,'盘面保护不许被并发覆盖');
 const chains=globalThis[Symbol.for('dsh.goal-observer.persist-chains.v1')];
 assert.ok(chains instanceof Map,'串行链要挂在 globalThis 的 Symbol.for 上（跨模块副本共享）');
 const normalizedChainKey=process.platform==='win32'?path.resolve(identityPath).toLowerCase():path.resolve(identityPath);
 assert.ok(chains.has(normalizedChainKey),'链 key 要是规范化路径（Windows 小写），两个副本共用同一条链');
});

test('2026-11-29 sticky-stop：成功读过之后文件消失（ENOENT-after-seen）⇒ 不跑 child/不写盘/不造墓碑；恢复原文件后自然继续',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('seen-then-gone',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}});
 const original=await readFile(identityPath,'utf8');
 const {pool,runs}=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);const warns=[];h.runtime.logger={warn:m=>warns.push(String(m)),info(){}};
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 // 成功读过之后把身份文件移走：这是 unknown，不是「首次无文件」
 await rm(identityPath);
 const exists=async p=>{try{await readFile(p);return true}catch{return false}};
 const first=await preStepRound(h,1);
 assert.equal(runs.length,0,'读后消失不许新建/冷续接 child');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'不许触发维修任务');
 assert.ok(first?.messages?.some(m=>m.id==='g1'),'主 agent next() 照常继续');
 assert.equal(await exists(identityPath),false,'读后消失时不许写盘重建文件');
 assert.equal(pool.pendingStops.size,0,'不许把 unknown 伪装成 stopUnconfirmed 墓碑');
 h.current={...topicGoal,phase:'paused',activation:'disarmed'};
 await h.handlers.get('goal/activation-changed')({sessionId:h.theAgent.session.id});
 await new Promise(r=>setTimeout(r,60));
 assert.equal(await exists(identityPath),false,'普通落盘同样不许把 unknown 当首次新建');
 assert.equal(pool.pendingStops.size,0);
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(e=>e.kind==='identity-missing-after-read').length,1,'只留一条读后消失事件');
 assert.equal(events.filter(e=>e.kind==='stop-unconfirmed').length,0,'不许造 stop-unconfirmed');
 assert.ok(warns.some(x=>/不可用/.test(x)));
 // 恢复原 bytes：无需重载，自然继续
 await writeFile(identityPath,original);
 h.current={...topicGoal,phase:'active',activation:'armed',roundsStarted:0};
 await preStepRound(h,1);
 assert.equal(runs.length,1,'文件恢复后自然继续，不必重载');
 assert.equal(await exists(identityPath),true);
});

test('2026-11-29 sticky-stop：精确 confirmed 清行内停止三字段；没有未确认行时 top=null；其他 key 仍 true 时错误保留',async()=>{
 const key=observerKey(topicGoal);const other='["goal-observer-topic","finetune"]';
 const seed={at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:true,lastError:'父已释放',unconfirmedAt:'T0',attempts:1}}};
 const one=await seedIdentityFile('exact-clear-one',seed);
 const p1=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:true}]],pending:[[key,{childId:'child-old',lastError:'父已释放',attempts:1,at:'T0'}]]});
 p1.pool.dispose=async()=>{p1.pool.pendingStops.delete(key);return {confirmed:[{key,childId:'child-old'}],unconfirmed:[],settled:['ok']}};
 const h1=runtimeFixture(p1.pool);h1.current={...topicGoal,phase:'paused'};
 await apply(h1.runtime,{enabled:true,identityPath:one.identityPath,diagnosticsPath:path.join(one.dir,'loaded.json')},{createContinuationPool:async()=>p1.pool});
 await runUnload(h1);
 const d1=await readIdentity(one.identityPath);
 assert.notEqual(d1.topics[key].stopUnconfirmed,true);
 assert.equal(d1.topics[key].lastError,undefined,'精确确认后不许残留行内 lastError');
 assert.equal(d1.topics[key].unconfirmedAt,undefined,'不许残留 unconfirmedAt');
 assert.equal(d1.topics[key].attempts,undefined,'不许残留 attempts');
 assert.equal(d1.lastError,null,'没有任何未确认行/记录时 top lastError 必须是 null');
 assert.equal(d1.topics[key].childId,'child-old','清墓碑保留同一 childId');
 const two=await seedIdentityFile('exact-clear-other',{at:'seed',topics:{...seed.topics,[other]:{childId:'f1',turns:5,historyChars:9,route:'{}',busy:false,stopUnconfirmed:true,lastError:'另一处未确认',unconfirmedAt:'T1'}}});
 const p2=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:true}]],pending:[[key,{childId:'child-old',lastError:'父已释放',attempts:1,at:'T0'}]]});
 p2.pool.dispose=async()=>{p2.pool.pendingStops.delete(key);return {confirmed:[{key,childId:'child-old'}],unconfirmed:[],settled:['ok']}};
 const h2=runtimeFixture(p2.pool);h2.current={...topicGoal,phase:'paused'};
 await apply(h2.runtime,{enabled:true,identityPath:two.identityPath,diagnosticsPath:path.join(two.dir,'loaded.json')},{createContinuationPool:async()=>p2.pool});
 await runUnload(h2);
 const d2=await readIdentity(two.identityPath);
 assert.notEqual(d2.topics[key].stopUnconfirmed,true);
 assert.equal(d2.topics[key].lastError,undefined,'被确认的 key 不许残留旧错误');
 assert.equal(d2.topics[other].stopUnconfirmed,true,'其他 key 的未确认必须原样保留');
 assert.equal(d2.topics[other].lastError,'另一处未确认');
 assert.equal(d2.lastError,'另一处未确认','有未确认行时 top 必须反映它');
});

test('2026-11-29 sticky-stop：apply 后盘面才 busy:true ⇒ 本轮不 sendMessage；真实结论 busy:false 后自然继续；其他 key busy 不挡本 key',async()=>{
 const key=observerKey(topicGoal);const other='["goal-observer-topic","finetune"]';
 const {dir,identityPath}=await seedIdentityFile('busy-window',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}});
 const {pool,runs}=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h=runtimeFixture(pool);const warns=[];h.runtime.logger={warn:m=>warns.push(String(m)),info(){}};
 await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'old-busy',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:true,stopUnconfirmed:false}}}));
 const first=await preStepRound(h,1);
 assert.equal(runs.length,0,'busy-only 的当前 key 不许 sendMessage/新建');
 assert.equal(h.spawned.length,0,'不许发飞书');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'不许触发维修任务');
 assert.ok(first?.messages?.some(m=>m.id==='g1'),'主 agent 照常继续');
 assert.equal(pool.pendingStops.size,0,'不许把 busy-only 造成永久 pendingStop');
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(e=>e.kind==='identity-busy-deferred').length,1,'要留独立 busy-deferred 事件');
 await writeFile(identityPath,JSON.stringify({at:'old-done',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}}));
 await preStepRound(h,1);
 assert.equal(runs.length,1,'真实结论 busy:false 后自然继续，不必重载');
 const third=await seedIdentityFile('busy-other-key',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false},[other]:{childId:'f1',turns:5,historyChars:9,route:'{}',busy:true,stopUnconfirmed:false}}});
 const p3=stickyPool({entries:[[key,{id:'child-old',key,turns:2,historyChars:5,route:'{}',busy:false,retired:false}]]});
 const h3=runtimeFixture(p3.pool);h3.current={...topicGoal,phase:'active',activation:'armed',roundsStarted:0};
 await apply(h3.runtime,{enabled:true,identityPath:third.identityPath,diagnosticsPath:path.join(third.dir,'loaded.json')},{createContinuationPool:async()=>p3.pool});
 await preStepRound(h3,1);
 assert.equal(p3.runs.length,1,'其他 key 的 busy:true 不许挡本次 key');
});

test('2026-11-29 sticky-stop：最小 schema 归一（坏形状全 corrupt 不写盘不跑 child；{} / {topics:{}} / {at,topics:{}} 兼容）',async()=>{
 const bad=[null,[],'x',42,{topics:[]},{topics:'x'},{topics:{k:null}},{topics:{k:[]}}];
 for(const shape of bad){
  const bytes=typeof shape==='string'?shape:JSON.stringify(shape);
  const tag='schema-'+Math.random().toString(36).slice(2,8);
  const {dir,identityPath}=await seedIdentityFile(tag,bytes);
  const {pool,runs}=stickyPool();
  const h=runtimeFixture(pool);
  await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
  await preStepRound(h,1);
  assert.equal(runs.length,0,`坏形状 ${bytes} 不许跑 child`);
  assert.equal(await readFile(identityPath,'utf8'),bytes,`坏形状 ${bytes} 不许被覆盖`);
  const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
  assert.equal(events.filter(e=>e.kind==='identity-read-failed').length,1,`坏形状 ${bytes} 要留一次读失败事件`);
 }
 for(const good of [{},{topics:{}},{at:'seed',topics:{}}]){
  const bytes=JSON.stringify(good);
  const tag='schema-ok-'+Math.random().toString(36).slice(2,8);
  const {dir,identityPath}=await seedIdentityFile(tag,bytes);
  const {pool,runs}=stickyPool();
  const h=runtimeFixture(pool);h.current={...topicGoal,phase:'active',activation:'armed',roundsStarted:0};
  await apply(h.runtime,{enabled:true,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
  await preStepRound(h,1);
  assert.equal(runs.length,1,`兼容形状 ${bytes} 必须能正常跑`);
 }
});

// ══════════════ 2026-11-29 sticky-stop C 正例：真实 createContinuationPool + 假宿主，验证「既有身份不重建」 ══════════════
const EXPECTED_ROUTE=JSON.stringify({provider:'fake',model:'model',maxTokens:1000});
function realPoolHost(){
 const children=new Map();const started=[],sent=[];
 const mkChild=id=>{const events=[{type:'sandbox/mode',data:{mode:'read-only'}}];const hooks=new Map();
  const child={session:{id,ownEvents:()=>events},whenIdle:async()=>{},ctx:{tools:{schemas:()=>[],presentAs(){},restrict(){},guard(){}},on:(n,f)=>{hooks.set(n,f)}}};child.ctx.__self=child;return child;};
 let getHandlers=()=>new Map();
 const subagents={
  startContinuable:async spec=>{started.push(spec.childId);const child=mkChild(spec.childId);children.set(spec.childId,child);await getHandlers().get('agent/created')?.({agent:child});await getHandlers().get('llm/stream')?.({sessionId:spec.childId,tools:[]},async()=>({}));return {childId:spec.childId}},
  sendMessage:async(parent,id)=>{sent.push(id);if(!children.has(id)){const child=mkChild(id);children.set(id,child);await getHandlers().get('agent/created')?.({agent:child})}await getHandlers().get('llm/stream')?.({sessionId:id,tools:[]},async()=>({}));return 'm'},
  drainContinuableChildren:async()=>{},interrupt:()=>{}};
 const sdk={scope:{scopeOf:c=>c.__self},sandboxPolicy:{setSandboxMode(){}},agent:{foldConsumedWork:()=>({end:{data:{reason:{kind:'completed'}}}})},subagent:{finalAssistantOutput:()=>[{type:'text',text:'{"action":"continue","instruction":"推进"}'}]}};
 return {children,started,sent,subagents,sdk,setHandlers:f=>{getHandlers=f}};
}
function wireRealHost(h,host){
 h.runtime.agents={get:id=>host.children.get(id)??(id===h.theAgent.session.id?h.theAgent:undefined)};
 h.runtime.subagents=host.subagents;
 h.runtime.logger={warn(){},info(){}};
 host.setHandlers(()=>h.handlers);
}
test('2026-11-29 sticky-stop C正例：apply首读corrupt → 修复既有身份 → 只sendMessage child-old（0 start / fresh=false / 预算延续）',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('real-c-corrupt','{broken');
 const host=realPoolHost();const h=runtimeFixture(null);wireRealHost(h,host);
 const pool=await createContinuationPool(h.runtime,{sdk:host.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 // 损坏档也算「已见」：apply 读到损坏后把该档移走仍是 unknown（不许误判首次 missing 去 fresh）
 await rm(identityPath);
 await preStepRound(h,1);
 assert.equal(host.started.length,0,'损坏档移走后仍 unknown，不许 fresh 新建');
 assert.equal(host.sent.length,0,'损坏档移走后不许 sendMessage');
 assert.equal(pool.entries.size,0);assert.equal(pool.durable.size,0);
 await writeFile(identityPath,JSON.stringify({at:'fixed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:EXPECTED_ROUTE,busy:false,stopUnconfirmed:false}}}));
 await preStepRound(h,1);
 assert.equal(host.started.length,0,'不许 startContinuable 新建/换 child');
 assert.deepEqual(host.sent,['child-old'],'只能 sendMessage 既有 child-old');
 assert.equal(pool.entries.get(key)?.id,'child-old');
 assert.equal(pool.entries.get(key)?.turns,3,'预算从 2 延续（不是重置为 1）');
 const disk=await readIdentity(identityPath);
 assert.equal(disk.topics[key].childId,'child-old','落盘仍是同一 child');
 assert.equal(disk.topics[key].turns,3);
});
test('2026-11-29 sticky-stop C正例：apply首读missing → 盘面出现既有身份 → 冷恢复不新建',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('real-c-missing');
 const host=realPoolHost();const h=runtimeFixture(null);wireRealHost(h,host);
 const pool=await createContinuationPool(h.runtime,{sdk:host.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'arrived',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:EXPECTED_ROUTE,busy:false,stopUnconfirmed:false}}}));
 await preStepRound(h,1);
 assert.equal(host.started.length,0);
 assert.deepEqual(host.sent,['child-old']);
 assert.equal(pool.entries.get(key)?.turns,3);
});
test('2026-11-29 sticky-stop C正例：盘面换成另一个 child 且旧 child 已不在 ⇒ 按盘面 child 对齐（不跑旧 child）',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('real-c-conflict','{broken');
 const host=realPoolHost();const h=runtimeFixture(null);wireRealHost(h,host);
 // 宿主权威判「旧 child 不在」需要两份注册表都成功查过且查不到：补 sessions 服务（child-other 不在其中）。
 h.runtime.get = name => name === 'sessions' ? { get: id => host.children.get(id)?.session } : undefined
 const pool=await createContinuationPool(h.runtime,{sdk:host.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
 pool.restore(key,{childId:'child-other',turns:1,historyChars:0,route:EXPECTED_ROUTE});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'fixed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:EXPECTED_ROUTE,busy:false,stopUnconfirmed:false}}}));
 await preStepRound(h,1);
 assert.equal(host.started.length,0,'不许新建 child');
 // 2026-11-29（恢复接线·健康行冲突）：旧 child-other 在宿主里明确不在 ⇒ 按盘面 child-old 替换并对齐，
 // 不再沿用旧条目（旧实现会跑 child-other 并把盘面写回旧 id）。
 assert.deepEqual(host.sent,['child-old'],'按盘面 child 对齐（不跑旧 child-other）');
 assert.equal(pool.durable.get(key)?.id??pool.entries.get(key)?.id,'child-old');
});
test('2026-11-29 sticky-stop C正例：apply后文件消失（unknown）恢复原 bytes 后仍续接同一 child，不新建',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('real-c-deleted',{at:'seed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:EXPECTED_ROUTE,busy:false,stopUnconfirmed:false}}});
 const original=await readFile(identityPath,'utf8');
 const host=realPoolHost();const h=runtimeFixture(null);wireRealHost(h,host);
 const pool=await createContinuationPool(h.runtime,{sdk:host.sdk,allow:[],maxTurns:8,maxHistoryChars:1000000,adoptOnParentChange:true,detachOnParentGone:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await rm(identityPath);
 await preStepRound(h,1);
 assert.equal(host.started.length,0,'unknown 时不许新建');
 assert.equal(host.sent.length,0,'unknown 时不许 sendMessage');
 await writeFile(identityPath,original);
 h.current={...topicGoal,phase:'active',activation:'armed',roundsStarted:0};
 await preStepRound(h,1);
 assert.equal(host.started.length,0,'恢复后仍不许新建');
 assert.deepEqual(host.sent,['child-old'],'恢复后只续接既有 child-old');
 assert.equal(pool.entries.get(key)?.turns,3);
});
test('2026-11-29 sticky-stop C正例（失败方向）：pool.restore 抛错且 key 仍缺失 ⇒ 本轮 0 start/0 send，main 继续',async()=>{
 const key=observerKey(topicGoal);
 const {dir,identityPath}=await seedIdentityFile('real-c-restore-fail','{broken');
 const {pool,runs}=stickyPool({restoreHook:()=>{throw new Error('restore boom')}});
 const h=runtimeFixture(pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000,identityPath,diagnosticsPath:path.join(dir,'loaded.json')},{createContinuationPool:async()=>pool});
 await writeFile(identityPath,JSON.stringify({at:'fixed',topics:{[key]:{childId:'child-old',turns:2,historyChars:5,route:'{}',busy:false,stopUnconfirmed:false}}}));
 const first=await preStepRound(h,1);
 assert.equal(runs.length,0,'恢复失败不许 fallback fresh run（不换 ID）');
 assert.equal(h.spawned.length,0,'不许发飞书');
 assert.equal(h.appended.filter(x=>x.data.source?.kind==='goal-observer-error').length,0,'不许触发维修任务');
 assert.ok(first?.messages?.some(m=>m.id==='g1'),'main 照常继续');
 assert.equal(pool.pendingStops.size,0,'不许把恢复失败造成永久 pendingStop');
 const events=(await readFile(path.join(dir,'events.jsonl'),'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 assert.equal(events.filter(e=>e.kind==='identity-restore-failed').length,1,'要留独立 restore-failed 事件');
});
// ══════════════ 2026-11-29 0.2.9-research-progress：实验优先 / 产物核验 / 阻碍核查 / 一次完整请求 ══════════════
test('2026-11-29 实际输入策略：observerInput 的 note 写实验优先与阻碍核查，材料 guidance 原样进入输入',()=>{
 const local={...agent,session:{...agent.session,header:{cwd:projectRoot}}};
 const input=JSON.parse(observerInput(local,goal,{round:3},[],config));
 assert.match(input.note,/默认顺序是先跑条件已满足的实际实验并核验产物/);
 assert.match(input.note,/准备必须指向具体实验障碍并写明完成条件/);
 assert.match(input.note,/授权已覆盖的实验在条件满足时就执行/);
 assert.match(input.note,/主 agent 自述的授权阻碍是待核实声明，不是事实/);
 assert.match(input.note,/缺证据时只核一次原始入口，不推定缺权限，也不推定已获批/,'未知不得变成许可');
 assert.doesNotMatch(input.note,/没有证据，就要求按既有权限直接执行/,'旧「缺证据即执行」写法必须删除');
 assert.doesNotMatch(input.note,/运行离线测试并准备受控执行材料/,'旧默认工作清单不得留在输入策略里');
 assert.match(input.note,/不是本插件 ask 计时器/,'原有审批口径边界仍在');
 assert.match(input.note,/受控高风险执行入口/,'原有受控入口边界仍在');
 assert.equal(input.goal.proposedRound,3);
 assert.equal(input.frameworkExpectations.status,'ready');
 assert.equal(input.frameworkExpectations.materials.length,5);
 assert.equal(typeof input.frameworkExpectations.guidance,'string');
 assert.ok(input.frameworkExpectations.guidance.length>100,'材料 guidance 必须真的进入输入，不是只靠系统提示词');
});
test('2026-11-29 实际 pre-step 交付：等待式指令换成实验优先回退，上层强制文本仍在',async()=>{
 const f=fixture(['{"action":"continue","instruction":"等回复"}']);
 const h=runtimeFixture(f.pool);
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const decision=await preStepRound(h,1);
 const msg=decision.messages.find(m=>m.source?.kind==='goal-observer');
 assert.ok(msg,'本轮必须有观察者指令');
 const text=msg.content[0].text;
 assert.match(text,/先看有没有条件已满足、现在就能跑的实际实验/);
 assert.match(text,/核验产物/);
 assert.match(text,/一次完整可决请求/);
 assert.match(text,/本条不新增预算，不授权开机或真机验证，不授权重启或线上提交/,'回退文本不得放宽上层强制');
 assert.doesNotMatch(text,/核对原始证据、修复本地实现、运行离线测试并准备受控执行材料/,'旧默认清单必须退场');
 assert.equal(msg.source.decision.instruction.replace(/\n$/, ''),text.split('\n')[2],'交付的指令就是解析后的指令（不被二次改写）');
});
test('2026-11-29 正反例：具体实验 / 真实作业等待 / 指向障碍的准备型指令原样保留，只有原地等待回退',()=>{
 const fallback=askDefaultPlan({}).text;
 for(const concrete of ['先跑已就绪的 A 组实验，跑完取产物核 sha','等这轮训练跑完再取产物核验','准备评测材料：先解决 176 磁盘不足这个障碍，腾出 40GB 后就跑 B 组','准备完成条件是 agent 能加载权重，达成后立刻跑评测']){
  const d=parseDecision(JSON.stringify({action:'continue',instruction:concrete}));
  assert.equal(d.instruction,concrete,`具体推进指令不得被改写：${concrete}`);
  assert.notEqual(d.instruction,fallback,'不得用回退文本顶掉具体下一步');
 }
 for(const idle of ['等回复','先不动','等待真人确认']){
  const d=parseDecision(JSON.stringify({action:'continue',instruction:idle}));
  assert.equal(d.instruction,fallback,`原地等待必须回退：${idle}`);
  assert.match(d.instruction,/实际实验/,'回退文本要指向实际实验');
  assert.match(d.instruction,/核验产物/,'回退文本要指向产物核验');
 }
});
test('2026-11-29 故障维修任务同步口径：不再把核账 / 测试 / 准备材料当默认工作',async()=>{
 __resetObserverNotifyThrottle();
 const f=fixture([new Error('模拟故障A')]);
 const h=runtimeFixture(f.pool,{followup:true});
 await apply(h.runtime,{enabled:true,timeoutMs:1000,maxTokens:1000},{createContinuationPool:async()=>f.pool});
 const decision=await preStepRound(h,1);
 const repair=decision.messages.find(m=>m.source.kind==='goal-observer-error');
 assert.ok(repair,'首次故障要交维修任务');
 assert.match(repair.content[0].text,/准备只在指向具体实验障碍时才算工作/);
 assert.match(repair.content[0].text,/已授权的实验在条件满足时直接跑并核验产物/);
 assert.doesNotMatch(repair.content[0].text,/准备材料不问/,'旧口径不得残留');
});
test('2026-11-29 负例：新口径没有放宽真机验证 / 预算 / 重启 / 线上提交 / 受控入口',async()=>{
 const f=fixture(['{"action":"continue","instruction":"跑已就绪实验"}']);
 const local={...agent,session:{...agent.session,header:{cwd:projectRoot}}};
 await generate(ctx,local,goal,{round:1},[],config,new AbortController().signal,f.pool);
 const prompt=f.runs[0].prompt;
 for(const must of ['条件满足就先做实际实验并核验产物','待核实声明，不是事实','核实已有有效授权且条件满足时直接执行','主自述阻碍缺证据时核一次原始入口','不推定缺权限，也不推定已获批','一次完整可决请求','不要用固定轮数、工具调用次数','线上提交与重启始终需要真人批准','首次真机验证、预算和受控执行入口继续按各自规则检查','沉默表示把后续路径交给 AI 决定，不是批准某个申请','不是本插件的 ask 计时器','不能据此新增人审类别']){
  assert.ok(prompt.includes(must),`必须保留：${must}`);
 }
 assert.doesNotMatch(prompt,/核实为假或没有证据/,'旧「缺证据即按既有权限直接执行」写法必须删除');
 assert.doesNotMatch(prompt,/没有证据[^。\n]*直接执行/,'未知状态不得被当成执行许可');
 assert.doesNotMatch(prompt,/运行离线测试并准备受控执行材料/,'旧默认工作清单必须退场');
 assert.match(prompt,/不推进不允许作为默认选项/,'默认推进规则仍在');
});
// ══════════════ 2026-11-29 0.2.9 恢复接线：heldStops 前先 recover，可证才解 hold，结论本轮写回 ══════════════
function recoverPool({key, childId = 'child-tomb', recover, probe, runOutput, seed = true, entry}) {
 const runs = []
 const pendingStops = new Map(seed ? [[key, { childId, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', attempts: 1, at: 't0' }]] : [])
 const entries = new Map(), durable = new Map()
 if (entry) durable.set(key, { id: entry.childId, key, route: '{}', turns: Number.isSafeInteger(entry.turns) ? entry.turns : 0, historyChars: Number.isSafeInteger(entry.historyChars) ? entry.historyChars : 0, retired: false, busy: false, parent: undefined })
 const pool = {
  runs, pendingStops, entries, durable,
  restore: (k, snapshot) => {
    if (entries.has(k) || durable.has(k)) return { restored: false, reason: 'exists' }
    if (!snapshot || typeof snapshot.childId !== 'string' || !snapshot.childId) return { restored: false, reason: 'childId' }
    durable.set(k, { id: snapshot.childId, key: k, route: typeof snapshot.route === 'string' ? snapshot.route : '', turns: Number.isSafeInteger(snapshot.turns) ? snapshot.turns : 0, historyChars: Number.isSafeInteger(snapshot.historyChars) ? snapshot.historyChars : 0, retired: snapshot.stopUnconfirmed === true, busy: false, parent: undefined })
    return snapshot.stopUnconfirmed === true ? { restored: true, unconfirmed: true } : { restored: true }
  }, park: async () => ({ parked: false, reason: 'stop-unconfirmed' }), retain: async () => {},
  reset: async () => {}, disposeParent: async () => {}, isInternalMessage: () => false,
  dispose: async () => ({ confirmed: [], unconfirmed: [], settled: [] }),
  recover: async (k, opts) => recover({ key: k, opts, pendingStops, entries, durable }),
  run: async args => {
    // 与真实池同一道闸门：墓碑仍在就抛 UNCONFIRMED_STOP（否则假池会把「解 hold 失败」测成成功）。
    if (pendingStops.has(key)) throw Object.assign(new Error(`子会话停止未确认（测试假池：墓碑仍在 key=${key}）`), { type: 'UNCONFIRMED_STOP', code: 'UNCONFIRMED_STOP', reason: 'unconfirmed-stop', sessionId: pendingStops.get(key)?.childId ?? childId })
    runs.push(args); return { sessionId: childId, turn: 2, fresh: false, output: runOutput ?? JSON.stringify({ action: 'continue', instruction: '继续跑已就绪实验' }) }
  },
 }
 if (typeof probe === 'function') pool.probe = k => probe({ key: k, pendingStops, entries, durable })
 return pool
}
async function seedTombstone(dir, key, row) {
 const identityPath = path.join(dir, 'identity.json')
 await mkdir(dir, { recursive: true })
 await writeFile(identityPath, JSON.stringify({ at: 'seed', topics: { [key]: row } }))
 return identityPath
}
test('2026-11-29 恢复接线：宿主权威判无活运行时 ⇒ 本轮清墓碑、同 childId 继续观察（0 新 start / 不清别的 key）',async()=>{
 const dir = identityDir('recover-absent'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 })
 await writeFile(identityPath, JSON.stringify({ at: 'seed', topics: {
  [key]: { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 },
  'other-topic': { childId: 'child-other', turns: 1, historyChars: 3, route: '{}', stopUnconfirmed: true, lastError: '别的专题仍要人工', unconfirmedAt: 't0', attempts: 2 },
 } }))
 const pool = recoverPool({
  key,
  recover: ({ pendingStops }) => { pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } },
  probe: () => ({ key, childId: 'child-tomb', tombstone: false, residency: { state: 'absent' } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 const decision = await preStepRound(h, 1)
 assert.equal(pool.runs.length, 1, '可证恢复后本轮就该继续观察（同 childId 冷续接）')
 assert.ok(decision.messages.some(m => m.source.kind === 'goal-observer'), '本轮要有观察者指令')
 assert.equal(h.spawned.length, 0, '恢复过程不发飞书')
 const disk = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(disk.topics[key].stopUnconfirmed, false, '本轮就要写回已确认停止')
 assert.equal(disk.topics[key].busy, false)
 assert.equal(disk.topics[key].childId, 'child-tomb', '写回保留同一 childId')
 assert.equal(disk.topics[key].lastError, undefined, '行内旧错误要清掉')
 assert.equal(disk.topics['other-topic'].stopUnconfirmed, true, '别的 key 的墓碑逐字保留')
 assert.equal(disk.topics['other-topic'].lastError, '别的专题仍要人工')
 assert.equal(pool.pendingStops.has(key), false, '本 key 的墓碑已清')
 assert.equal(pool.pendingStops.get('other-topic')?.childId, 'child-other', '别的 key 的墓碑继续留在池里（互不影响）')
 const events = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
 const recovered = events.find(event => event.kind === 'stop-recovered')
 assert.ok(recovered, '要留 stop-recovered 事件')
 assert.equal(recovered.persisted, true, '写回成功才记 persisted true')
 assert.equal(recovered.residency, 'absent')
});
test('2026-11-29 恢复接线：live / unknown ⇒ 保持 hold、0 start、盘面一字不动',async()=>{
 const dir = identityDir('recover-hold'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '旧 child 仍活', unconfirmedAt: 't0', attempts: 1 })
 const before = await readFile(identityPath, 'utf8')
 for (const recover of [
  ({ pendingStops }) => ({ status: 'hold', key, childId: 'child-tomb', reason: '旧子会话仍活着', probe: { state: 'live' }, pendingStops }),
  () => ({ status: 'hold', key, childId: 'child-tomb', reason: '无法核验宿主状态', probe: { state: 'unknown' } }),
 ]) {
  const pool = recoverPool({ key, recover })
  const h = runtimeFixture(pool)
  await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath }, { createContinuationPool: async () => pool })
  const decision = await preStepRound(h, 1)
  assert.equal(pool.runs.length, 0, 'live/unknown 一律不跑观察者 child（0 start）')
  assert.equal(h.spawned.length, 0)
  assert.ok(decision.messages.some(m => m.id === 'g1'), '本轮仍交回主 agent（fail-open）')
  assert.equal(await readFile(identityPath, 'utf8'), before, 'hold 不写盘')
  assert.equal(pool.pendingStops.size, 1, '墓碑仍留在池里')
 }
});
test('2026-11-29 恢复接线：盘面不是同一 child ⇒ 本轮不清，下一轮重新取证（不靠旧结论）才恢复',async()=>{
 const dir = identityDir('recover-retry'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-other', turns: 1, historyChars: 3, route: '{}', stopUnconfirmed: true, lastError: '另一个 child 的墓碑', unconfirmedAt: 't0', attempts: 1 })
 const pool = recoverPool({
  key,
  recover: ({ pendingStops }) => { pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } },
  // 盘面换成 child-tomb 时池里还留着旧 child-other：只有旧 child 明确不在才允许按盘面替换
  probe: ({ entries, durable }) => ({ key, childId: (entries.get(key) ?? durable.get(key))?.id ?? '', residency: { state: 'absent' } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0, '盘面不是同一个 child ⇒ 本轮 0 start')
 const diskAfterFirst = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(diskAfterFirst.topics[key].childId, 'child-other', '不许改别人的墓碑')
 assert.equal(diskAfterFirst.topics[key].stopUnconfirmed, true)
 // 盘面修正为同一 child：下一轮必须**重新** adopt + recover 取证，结果不复用上一轮
 await writeFile(identityPath, JSON.stringify({ at: 'fixed', topics: { [key]: { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 } } }))
 let recoverCalls = 0
 pool.recover = async () => { recoverCalls++; pool.pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } }
 h.current = { ...h.current, roundsStarted: 1 }
 const decision = await preStepRound(h, 2)
 assert.equal(recoverCalls, 1, '每轮重新取证：不复用上一轮结论（旧结论不许跨轮无限有效）')
 assert.equal(pool.runs.length, 1, '本轮取证通过后恢复观察')
 assert.ok(decision.messages.some(m => m.source.kind === 'goal-observer'))
 const diskAfterSecond = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(diskAfterSecond.topics[key].stopUnconfirmed, false, '同版本保护才被清')
 assert.equal(diskAfterSecond.topics[key].childId, 'child-tomb')
});
test('2026-11-29 恢复接线（反例）：没有本轮新取证 ⇒ 旧结论不得清任何盘面（不缓存已确认）',async()=>{
 const dir = identityDir('recover-no-cache'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-other', turns: 1, historyChars: 3, route: '{}', stopUnconfirmed: true, lastError: '另一个 child 的墓碑', unconfirmedAt: 't0', attempts: 1 })
 const pool = recoverPool({
  key,
  recover: ({ pendingStops }) => { pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } },
  // 第三轮盘面换成健康 child-tomb 时，池里旧 child-other 必须被证明不在才允许按盘面替换
  probe: ({ entries, durable }) => ({ key, childId: (entries.get(key) ?? durable.get(key))?.id ?? '', residency: { state: 'absent' } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0)
 // 盘面读不出来：本轮 adopt 不到墓碑，也没有新取证 ⇒ 必须 hold，旧结论不能凭 childId 相同去写盘
 await writeFile(identityPath, '{broken')
 const broken = await readFile(identityPath, 'utf8')
 let recoverCalls = 0
 pool.recover = async () => { recoverCalls++; return { status: 'none', key } }
 h.current = { ...h.current, roundsStarted: 1 }
 await preStepRound(h, 2)
 assert.equal(pool.runs.length, 0, '盘面不可读 ⇒ 0 start')
 assert.equal(recoverCalls, 0, '没有墓碑时不调 recover，更不复用旧结论')
 assert.equal(await readFile(identityPath, 'utf8'), broken, '旧结论不许写盘')
 // 盘面恢复成同一份保护：重新取证后才允许清
 await writeFile(identityPath, JSON.stringify({ at: 'fixed', topics: { [key]: { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 } } }))
 pool.recover = async () => { pool.pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } }
 h.current = { ...h.current, roundsStarted: 2 }
 await preStepRound(h, 3)
 assert.equal(pool.runs.length, 1, '重新取证通过后本轮恢复观察')
 const disk = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(disk.topics[key].stopUnconfirmed, false)
});
test('2026-11-29 恢复接线（反例）：写盘前复核发现宿主又有活运行时 ⇒ 不清盘面、0 start',async()=>{
 const dir = identityDir('recover-residency-live'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 })
 const before = await readFile(identityPath, 'utf8')
 const pool = recoverPool({
  key,
  recover: ({ pendingStops }) => { pendingStops.delete(key); return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } } },
  // recover 之后宿主又把同一 child 拉起来：写盘前的只读复核必须拦住
  probe: () => ({ key, childId: 'child-tomb', tombstone: false, residency: { state: 'live' } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0, 'resident 复核失败 ⇒ 0 start')
 assert.equal(await readFile(identityPath, 'utf8'), before, '不许清盘面')
 const events = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
 const blocked = events.find(event => event.kind === 'stop-recovered' && event.blocked === 'residency-changed')
 assert.ok(blocked, '写盘点复核失败要留 blocked 证据（探针在 rowTask 内、writeFile 之前）')
 assert.equal(blocked.persisted, false)
 assert.equal(events.filter(event => event.kind === 'stop-recovered' && event.persisted === true).length, 0, '没有写成功就不许记 persisted true')
});
test('2026-11-29 恢复接线（反例）：取证之后、写盘之前又出现新一次未确认 ⇒ 旧结论不许清它',async()=>{
 const dir = identityDir('recover-newer-version'); const key = observerKey(topicGoal)
 // 本轮 adopt 到的是这一版（attempts 1 / t0）；recover 取证之后，另一个实例又给同一 child 写了新墓碑。
 const identityPath = await seedTombstone(dir, key, { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 })
 const newer = { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '写盘前又出现的新一次未确认', unconfirmedAt: 't3', attempts: 3 }
 const pool = recoverPool({
  key,
  recover: async ({ pendingStops }) => {
   pendingStops.delete(key)
   await writeFile(identityPath, JSON.stringify({ at: 'newer', topics: { [key]: newer } }))
   return { status: 'recovered', action: 'confirmed-absent', key, childId: 'child-tomb', probe: { state: 'absent' } }
  },
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0, '盘面已是另一份保护 ⇒ 0 start')
 const disk = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(disk.topics[key].stopUnconfirmed, true, '新一次未确认不许被本轮取证清掉')
 assert.equal(disk.topics[key].lastError, '写盘前又出现的新一次未确认')
 assert.equal(disk.topics[key].attempts, 3)
 const events = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
 assert.ok(events.some(event => event.kind === 'stop-recovered' && event.stale === true), '要留 stale 证据')
});
test('2026-11-29 恢复接线：池报 recovered 但 childId 不是同一条 ⇒ 不解 hold、不写盘、0 start',async()=>{
 const dir = identityDir('recover-mismatch'); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 })
 const before = await readFile(identityPath, 'utf8')
 const pool = recoverPool({ key, recover: () => ({ status: 'recovered', action: 'stopped-live-child', key, childId: 'child-different', probe: { state: 'live' } }) })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0, 'child 对不上不许跑 child')
 assert.equal(h.spawned.length, 0)
 assert.equal(await readFile(identityPath, 'utf8'), before, '不许替别人清墓碑')
});
test('2026-11-29 恢复接线（跨层·真实池）：新实例从盘面墓碑本轮即可证恢复、写回并冷续接同一 childId（0 新 start）',async()=>{
 const key = observerKey(topicGoal)
 const { dir, identityPath } = await seedIdentityFile('recover-real-absent')
 await writeFile(identityPath, JSON.stringify({ at: 'seed', topics: { [key]: { childId: 'child-old', turns: 2, historyChars: 5, route: EXPECTED_ROUTE, busy: false, stopUnconfirmed: true, lastError: '父 agent 已不在 ctx.agents（会话可能已释放）', unconfirmedAt: 't0', attempts: 1 } } }))
 const host = realPoolHost(); const h = runtimeFixture(null); wireRealHost(h, host)
 // 宿主权威判「无活运行时」需要两份注册表都成功查过且查不到：这里模拟 sessions 服务（child-old 不在其中）。
 h.runtime.get = name => name === 'sessions' ? { get: id => host.children.get(id)?.session } : undefined
 const pool = await createContinuationPool(h.runtime, { sdk: host.sdk, allow: [], maxTurns: 8, maxHistoryChars: 1000000, adoptOnParentChange: true, detachOnParentGone: true })
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 // r234：恢复要 读盘→宿主复核→写回→冷续接，全是真异步；等 sendMessage 真的发生（有上限），不靠隐含时序。
 await preStepRound(h, 1)
 if (!await until(() => host.sent.includes('child-old'), 8000)) assert.fail('本轮没有冷续接既有 child-old（可证恢复未在时限内发生）')
 assert.equal(host.started.length, 0, '不许新 start 一个 child')
 assert.deepEqual(host.sent, ['child-old'], '只能 sendMessage 既有 child-old（同一 childId 冷续接）')
 const disk = await readIdentity(identityPath)
 assert.equal(disk.topics[key].stopUnconfirmed, false, '新实例本轮就要把 confirmed 写回（不等卸载）')
 assert.equal(disk.topics[key].childId, 'child-old', '保留同一 childId')
 assert.equal(pool.pendingStops.size, 0)
 h.current = { ...h.current, roundsStarted: 1 }
 await preStepRound(h, 2)
 assert.equal(pool.pendingStops.size, 0, '后续轮次不得重立同一墓碑')
 assert.equal(host.started.length, 0, '仍不许新建 child')
});
// ══════════════ 2026-11-29 held 重判：池里没墓碑但盘面已健康（同 child / 已换 child）══════════════
async function heldFixture({tag, row, probeState = 'live'}) {
 const dir = identityDir(tag); const key = observerKey(topicGoal)
 const identityPath = await seedTombstone(dir, key, row)
 const state = { probeState }
 const pool = recoverPool({
  key,
  childId: row.childId,
  recover: () => ({ status: 'hold', key, childId: row.childId, reason: '旧子会话仍活着', probe: { state: 'live' } }),
  probe: ({ entries, durable }) => ({ key, childId: (entries.get(key) ?? durable.get(key))?.id ?? '', tombstone: pool.pendingStops.has(key), residency: { state: state.probeState } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath, diagnosticsPath: path.join(dir, 'loaded.json') }, { createContinuationPool: async () => pool })
 await preStepRound(h, 1) // 第一轮：recover 给 hold ⇒ 进入安全保持
 return { dir, key, identityPath, pool, h, state }
}
test('2026-11-29 held 重判（正例·同 child）：盘面已健康且旧 child 不在 ⇒ 解 hold，并按盘面预算对齐（不沿用旧 turns）',async()=>{
 const key0 = observerKey(topicGoal)
 const { dir, key, identityPath, pool, h, state } = await heldFixture({ tag: 'held-healthy-same', row: { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 } })
 assert.equal(pool.runs.length, 0, '第一轮保持 hold')
 // 别的实例确认了停止并写了健康行；池里的墓碑已不在，条目还是被停下的 child-tomb（旧预算 turns=2）
 pool.pendingStops.delete(key)
 await writeFile(identityPath, JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-tomb', turns: 5, historyChars: 9, route: '{}', busy: false, stopUnconfirmed: false } } }))
 state.probeState = 'absent'
 h.current = { ...h.current, roundsStarted: 1 }
 await preStepRound(h, 2)
 assert.equal(pool.runs.length, 1, '按当前盘面重判后恢复观察（不再永久 hold）')
 const entry = pool.entries.get(key) ?? pool.durable.get(key)
 assert.equal(entry.id, 'child-tomb')
 assert.equal(entry.turns, 5, '预算必须与盘面一致，不能沿用旧 turns=2')
 assert.equal(entry.historyChars, 9)
 const disk = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(disk.topics[key].stopUnconfirmed, false, '健康行保持健康')
 const events = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
 assert.ok(events.some(event => event.kind === 'stop-hold-rejudged' && event.action === 'disk-healthy-same-child'), '要留按盘面重判的证据')
});
test('2026-11-29 held 重判（反例·同 child）：盘面健康但旧 child 仍活 ⇒ 不强清、0 start',async()=>{
 const { identityPath, pool, h, key } = await heldFixture({ tag: 'held-healthy-same-live', row: { childId: 'child-tomb', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 }, probeState: 'live' })
 pool.pendingStops.delete(key)
 const healthy = JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-tomb', turns: 5, historyChars: 9, route: '{}', busy: false, stopUnconfirmed: false } } })
 await writeFile(identityPath, healthy)
 h.current = { ...h.current, roundsStarted: 1 }
 const decision = await preStepRound(h, 2)
 assert.equal(pool.runs.length, 0, '旧 child 仍活 ⇒ 0 start')
 assert.equal(await readFile(identityPath, 'utf8'), healthy, '不许动盘面')
 assert.ok(decision.messages.some(m => m.id === 'g2'), '本轮仍交回主 agent')
});
test('2026-11-29 held 重判（正例·换 child）：盘面健康指向另一个 child 且旧 child 已不在 ⇒ 改用盘面 child（同 id/预算对齐）',async()=>{
 const { identityPath, pool, h, key, state } = await heldFixture({ tag: 'held-healthy-switched', row: { childId: 'child-old', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 } })
 pool.pendingStops.delete(key)
 await writeFile(identityPath, JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-new', turns: 7, historyChars: 11, route: '{}', busy: false, stopUnconfirmed: false } } }))
 state.probeState = 'absent'
 h.current = { ...h.current, roundsStarted: 1 }
 await preStepRound(h, 2)
 assert.equal(pool.runs.length, 1, '旧 child 已不在 ⇒ 按盘面换 child 后恢复观察')
 const entry = pool.entries.get(key) ?? pool.durable.get(key)
 assert.equal(entry.id, 'child-new', '不沿用旧 child')
 assert.equal(entry.turns, 7, '预算取盘面')
 const events = (await readFile(path.join(path.dirname(identityPath), 'events.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
 assert.ok(events.some(event => event.kind === 'stop-hold-rejudged'), '要留按盘面重判的证据')
});
test('2026-11-29 held 重判（反例·换 child）：盘面指向新 child 但旧 child 仍活 ⇒ 不强清、0 start',async()=>{
 const { identityPath, pool, h, key } = await heldFixture({ tag: 'held-healthy-switched-live', row: { childId: 'child-old', turns: 2, historyChars: 5, route: '{}', stopUnconfirmed: true, lastError: '父 agent 已不在', unconfirmedAt: 't0', attempts: 1 }, probeState: 'live' })
 pool.pendingStops.delete(key)
 const healthy = JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-new', turns: 7, historyChars: 11, route: '{}', busy: false, stopUnconfirmed: false } } })
 await writeFile(identityPath, healthy)
 h.current = { ...h.current, roundsStarted: 1 }
 await preStepRound(h, 2)
 assert.equal(pool.runs.length, 0, '旧 child 仍活 ⇒ 不许强清/不许换')
 assert.equal(await readFile(identityPath, 'utf8'), healthy, '盘面不动')
});
test('2026-11-29 恢复接线（反例·健康行冲突）：旧池不跑 child，卸载也不许把盘面换回旧 child',async()=>{
 const dir = identityDir('freeze-healthy-conflict'); const key = observerKey(topicGoal)
 await mkdir(dir, { recursive: true })
 const identityPath = path.join(dir, 'identity.json')
 const healthy = JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-new', turns: 3, historyChars: 7, route: '{}', busy: false, stopUnconfirmed: false } } })
 await writeFile(identityPath, healthy)
 const pool = recoverPool({
  key, seed: false, entry: { childId: 'child-old', turns: 1 },
  recover: () => ({ status: 'hold', key, childId: 'child-old', reason: '旧 child 仍活', probe: { state: 'live' } }),
  probe: () => ({ key, childId: 'child-old', tombstone: false, residency: { state: 'live' } }),
 })
 const h = runtimeFixture(pool)
 await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath }, { createContinuationPool: async () => pool })
 const decision = await preStepRound(h, 1)
 assert.equal(pool.runs.length, 0, '健康行 child 冲突且旧 child 无法确认 ⇒ 0 start')
 assert.ok(decision.messages.some(m => m.id === 'g1'), '本轮照常交回主 agent')
 h.current = { ...h.current, phase: 'paused' }
 await runUnload(h)
 const afterUnload = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(afterUnload.topics[key].childId, 'child-new', '旧池卸载也不许把盘面写回旧 child')
 assert.equal(afterUnload.topics[key].stopUnconfirmed, false, '健康行保持健康')
 assert.equal(afterUnload.topics[key].turns, 3, '盘面预算不被旧快照覆盖')
});
test('2026-11-29 恢复接线（正例·热重载副本）：冻结按池隔离，新副本 apply 能正常写出新墓碑',async()=>{
 const dir = identityDir('freeze-copy2'); const key = observerKey(topicGoal)
 await mkdir(dir, { recursive: true })
 const identityPath = path.join(dir, 'identity.json')
 await writeFile(identityPath, JSON.stringify({ at: 'healthy', topics: { [key]: { childId: 'child-new', turns: 3, historyChars: 7, route: '{}', busy: false, stopUnconfirmed: false } } }))
 // 旧池：健康行冲突 + 旧 child 仍活 ⇒ 冻结（并正常卸载）
 const oldPool = recoverPool({
  key, seed: false, entry: { childId: 'child-old', turns: 1 },
  recover: () => ({ status: 'hold', key, childId: 'child-old', reason: '旧 child 仍活', probe: { state: 'live' } }),
  probe: () => ({ key, childId: 'child-old', tombstone: false, residency: { state: 'live' } }),
 })
 const hOld = runtimeFixture(oldPool)
 await apply(hOld.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath }, { createContinuationPool: async () => oldPool })
 await preStepRound(hOld, 1)
 hOld.current = { ...hOld.current, phase: 'paused' }
 await runUnload(hOld)
 // 新副本（?copy=2）：不继承旧池冻结；从同一盘面恢复 child-new，卸载时正常写出新墓碑
 const copy2 = await import(new URL('./continuable-observer.mjs?copy=2', import.meta.url).href)
 const pool2 = recoverPool({ key, seed: false, recover: () => ({ status: 'hold', key }), probe: () => ({ key, childId: 'child-new', tombstone: false, residency: { state: 'absent' } }) })
 pool2.dispose = async () => ({ confirmed: [], unconfirmed: [{ key, childId: 'child-new', lastError: '新一次未确认', at: 't9' }], settled: [] })
 const h2 = runtimeFixture(pool2)
 await copy2.apply(h2.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000, identityPath }, { createContinuationPool: async () => pool2 })
 await runUnload(h2)
 const disk = JSON.parse(await readFile(identityPath, 'utf8'))
 assert.equal(disk.topics[key].childId, 'child-new', '新副本沿用盘面 child')
 assert.equal(disk.topics[key].stopUnconfirmed, true, '新实例的墓碑必须能落盘（不继承旧池冻结）')
 assert.equal(disk.topics[key].lastError, '新一次未确认')
});

// ══════════════ 2026-12-04 §15.10：ask_user_question 事件即时转交原观察者（goalObserver.notifyQuestion） ══════════════
// 夹具：真服务 + 假池/假宿主。⛔ 不发真飞书（spawn 全桩）、⛔ 不连远端、⛔ 不碰真实专题库（boundTopics 注入）。
const HOOK_TOPIC = 'trace-waste';
const HOOK_KEY = JSON.stringify(['goal-observer-topic', HOOK_TOPIC]);
function handoffAgent(tag = 's-1') {
 const appended = [];
 const agent = {
  id: tag,
  appended,
  followups: [],
  session: { id: tag, header: { id: tag, cwd: 'C:/fixture-outside-project' }, requestHeader: () => ({ config: { provider: 'fake', model: 'model' } }), append: (type, data) => appended.push({ type, data }), snapshotEvents: () => [] },
 };
 agent.followup = message => agent.followups.push(message);
 return agent;
}
async function until(check, ms = 2000) { const start = Date.now(); while (Date.now() - start < ms) { if (check()) return true; await new Promise(resolve => setTimeout(resolve, 5)); } return false; }
function handoffFixture(opts = {}) {
 const spawned = [], submitted = [], provided = new Map(), handlers = new Map(), effects = [];
 const childId = opts.childId ?? 'child-obs-1';
 const child = { id: childId, key: HOOK_KEY, parent: undefined, parentSessionId: opts.parentSessionId ?? 's-1', turns: opts.turns ?? 3, historyChars: 100, route: opts.route ?? '', retired: opts.retired === true, busy: opts.busy === true };
 const entries = new Map(), durable = new Map();
 if (opts.seed !== false) (opts.seedDurable === true ? durable : entries).set(HOOK_KEY, child);
 // 额外专题/子会话（跨会话隔离用例）：每个 {topic, childId, parentSessionId} 各自一条在案观察者。
 for (const extra of opts.extraChildren ?? []) {
  const extraKey = JSON.stringify(['goal-observer-topic', extra.topic]);
  entries.set(extraKey, { id: extra.childId, key: extraKey, parent: undefined, parentSessionId: extra.parentSessionId, turns: 1, historyChars: 10, route: '', retired: false, busy: false });
 }
 const runs = [];
 let boundCalls = 0;
 const bound = opts.bound
  ? (_root, sid) => opts.bound(++boundCalls, sid)
  : (() => (opts.rows !== undefined ? opts.rows : [{ id: HOOK_TOPIC, generation: 7 }]));
 __resetObserverNotifyThrottle();
 __setObserverSpawn(opts.spawn ?? receiptSpawn(spawned));
 const agent = handoffAgent(opts.sessionId ?? 's-1');
 const pool = {
  entries, durable, pendingStops: new Map(),
  isInternalMessage: message => message?.source?.kind === 'subagent-settled',
  retain: async () => {}, park: async () => ({ parked: false }), restore: () => ({ restored: true }),
  run: async args => {
   runs.push(args);
   if (opts.gate) await opts.gate;
   if (typeof opts.runError === 'function') { const error = opts.runError(runs.length); if (error) throw error; }
   else if (opts.runError) throw opts.runError;
   return { sessionId: args.requireExistingSessionId ?? childId, turn: child.turns + 1, fresh: false, output: opts.runOutput ?? '已登记，未代答' };
  },
 };
 const runtime = {
  logger: { warn() {}, info() {} },
  on(name, fn) { handlers.set(name, fn); return () => {}; },
  provide(name, value) { provided.set(name, value); },
  effect(fn) { effects.push(fn); return () => {}; },
  get(name) {
   if (name === 'frameworkRepair' && opts.repair !== false) return { submit: input => { submitted.push(input); return Promise.resolve({ requestId: 'req-1', status: 'experimental' }); } };
   return provided.get(name);
  },
  agents: { get: id => (id === agent.id ? agent : undefined) },
  goals: { get: () => undefined, disarm() {}, pause() {}, resume() {}, block() {} },
 };
 const applied = apply(runtime, { enabled: true, timeoutMs: 200, maxTokens: 1000, diagnosticsPath: opts.diagnosticsPath, identityPath: opts.identityPath }, { createContinuationPool: async () => pool, boundTopics: bound });
 return { runtime, pool, agent, child, entries, durable, runs, spawned, submitted, provided, handlers, effects, applied, key: HOOK_KEY, topic: HOOK_TOPIC };
}
const hookQuestion = (id = 'pick', extra = {}) => ({ id, question: `请选择 ${id} 的执行方式`, header: `标题 ${id}`, options: [{ label: `${id}-a`, description: '第一项的说明' }, { label: `${id}-b` }], ...extra });
function hookRequest(questions, extra = {}) { return { questions, signal: new AbortController().signal, ...extra }; }

test('§15.10 正例：完整问题与全部选项逐字进观察者 prompt，text 通知含全文并指向 GUI，回执字段可序列化', async () => {
 const dir = path.join(process.cwd(), 'temp', 'observer-handoff', `pos-${Math.random().toString(36).slice(2, 8)}`);
 await mkdir(dir, { recursive: true });
 const h = handoffFixture({ diagnosticsPath: path.join(dir, 'loaded.json') });
 await h.applied;
 const service = h.provided.get('goalObserver');
 assert.equal(service.questionHandoffApi, '1');
 assert.equal(typeof service.notifyQuestion, 'function');
 assert.equal(service.version, '0.2.10-question-handoff');
 const longQuestion = `请确认第 3 阶段是否继续（决定性长文本：${'细节'.repeat(1200)}）`;
 const longOption = `长选项标签：${'长'.repeat(500)}`;
 const questions = [
  { id: 'phase', question: longQuestion, header: '阶段确认', multiSelect: true, options: [{ label: longOption, description: '第一项说明' }, { label: 'b=保持现状' }] },
  { id: 'budget', question: '预算上限按哪个数执行？', options: ['80 元', '120 元'] },
 ];
 const receipt = await service.notifyQuestion(h.agent, hookRequest(questions, { wait: { callId: 'call-1' } }));
 assert.equal(receipt.ok, true);
 assert.equal(receipt.api, '1');
 assert.equal(receipt.duplicate, false);
 assert.equal(receipt.topicId, 'trace-waste');
 assert.equal(receipt.sessionId, 's-1');
 assert.equal(receipt.generation, 7);
 assert.equal(receipt.received.count, 2, '整批问题都要转交，不能只取第一个');
 assert.equal(receipt.received.optionCount, 4);
 assert.equal(h.runs.length, 0, '受理阶段不跑模型、不等飞书');
 const plain = JSON.parse(JSON.stringify(receipt));
 assert.equal(plain.toJSON, undefined, '回执可序列化：函数不可枚举');
 assert.ok(!('settled' in plain) && !('settle' in plain) && !('status' in plain), '方法与 Promise 不进序列化');
 assert.equal(plain.received.questionIds.join(','), 'phase,budget');
 assert.ok(await until(() => h.runs.length === 1), '受理后按同 key 链推进到观察者');
 const prompt = h.runs[0].prompt;
 assert.ok(prompt.includes(longQuestion), '长问题必须逐字完整进入观察者 prompt（⛔ 不截断）');
 assert.ok(prompt.includes(longOption), '长选项必须逐字完整进入观察者 prompt（⛔ 不截断）');
 assert.ok(prompt.includes('多选'), 'multiSelect 必须转交');
 assert.ok(prompt.includes('80 元') && prompt.includes('120 元'), '第二个问题的选项也要在');
 assert.match(prompt, /不要选择任何选项/);
 assert.equal(h.runs[0].key, HOOK_KEY, '必须用该专题的同一 observerKey');
 assert.equal(h.runs[0].allowReplacement, false, '转交禁止池换代');
 assert.equal(h.runs[0].requireExistingSessionId, 'child-obs-1', '必须钉住原 childId');
 assert.ok(await until(() => h.spawned.length === 1), '观察者跑完后发 text 通知');
 const argv = h.spawned[0];
 assert.ok(argv.includes('text'), '走既有 text 通道');
 const textArg = argv[argv.indexOf('--text') + 1];
 assert.ok(textArg.includes(longQuestion), '通知正文含完整长问题（⛔ 不截断）');
 assert.ok(textArg.includes(longOption), '通知正文含完整长选项（⛔ 不截断）');
 assert.match(textArg, /GUI/, '必须明确请真人回 GUI 回答');
 assert.match(textArg, /不代答/);
 emitReceipt(h.spawned, 0, { messageId: 'om_q1' });
 const final = await receipt.settled;
 assert.equal(final.status, 'notified');
 assert.equal(final.messageId, 'om_q1');
 assert.equal(final.channel, 'text');
 const events = (await readFile(path.join(dir, 'events.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
 assert.ok(events.some(item => item.kind === 'question-handoff-accepted'));
 assert.ok(events.some(item => item.kind === 'question-handoff-forwarded'));
 assert.ok(events.some(item => item.kind === 'question-handoff-notified' && item.messageId === 'om_q1'));
});

test('§15.10 原文保真：换行/引号/<>|&^ 逐字进 spawn argv（hook 路径不经 feishuClean）', async () => {
 const h = handoffFixture({});
 await h.applied;
 const service = h.provided.get('goalObserver');
 const tricky = '条件 a>b 且数量 < 5，配置为 "x" 并保留换行：\n第二行 | 竖线 & 连接 ^ 插入';
 const question = { id: 'tricky', question: tricky, options: [{ label: '第一项 "引号" <b>' }, { label: '第二项：a|b&c' }] };
 const receipt = await service.notifyQuestion(h.agent, hookRequest([question], { wait: { callId: 'call-tricky' } }));
 assert.ok(await until(() => h.spawned.length === 1));
 const textArg = h.spawned[0][h.spawned[0].indexOf('--text') + 1];
 assert.ok(textArg.includes(tricky), '换行、引号、比较符必须逐字保留（⛔ 不压成空格、⛔ 不换全角）');
 assert.ok(textArg.includes('第一项 "引号" <b>'), '选项里的引号/尖括号逐字保留');
 emitReceipt(h.spawned, 0, { messageId: 'om_tricky' });
 assert.equal((await receipt.settled).status, 'notified');
});

test('§15.10 超通道上限：完整正文装不下 ⇒ 保守取消 + 可见说明 + ⛔ 不派修、⛔ 不发半截', async () => {
 const dir = path.join(process.cwd(), 'temp', 'observer-handoff', `long-${Math.random().toString(36).slice(2, 8)}`);
 await mkdir(dir, { recursive: true });
 const h = handoffFixture({ diagnosticsPath: path.join(dir, 'loaded.json') });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const huge = 'x'.repeat(40000);
 const receipt = await service.notifyQuestion(h.agent, hookRequest([{ id: 'huge', question: huge, options: ['是', '否'] }], { wait: { callId: 'call-huge' } }));
 const final = await receipt.settled;
 assert.equal(final.status, 'cancelled');
 assert.equal(final.error.step, 'notify-payload-too-long');
 assert.equal(h.spawned.length, 0, '⛔ 不发半截');
 assert.equal(h.submitted.length, 0, '通道装不下不自动派修');
 assert.equal(h.agent.followups.length, 1, '仍要有可见说明，不是静默');
 assert.match(h.agent.followups[0].content[0].text, /观察者未收到你的提问/);
});

test('§15.10 去重：同一 callId/requestId 只转交一次；同会话独立重问（同 question.id+全文）不被内容 hash 永久吞掉', async () => {
 const h = handoffFixture({});
 await h.applied;
 const service = h.provided.get('goalObserver');
 const questions = [hookQuestion('same')];
 // 串行驱动一条转交：同 key FIFO 链会等该条的飞书回执，所以每条都要 emit 完再进下一条，
 // 否则后面的条目永远轮不到（也会把未清的异步链泄漏到下一条用例）。
 const awaitTransfer = async (receipt, label) => {
  const index = h.spawned.length;
  assert.ok(await until(() => h.runs.length > index && h.spawned.length > index, 4000), label);
  emitReceipt(h.spawned, index, { messageId: `om_${index + 1}` });
  const final = await receipt.settled;
  assert.equal(final.status, 'notified', label);
 };
 // ① 首次转交
 const first = await service.notifyQuestion(h.agent, hookRequest(questions));
 assert.equal(first.ok, true);
 assert.equal(first.duplicate, false);
 await awaitTransfer(first, '首次转交应进入发送并结算');
 // ② 无 callId/requestId 的第二次独立重问：内容派生标识已完成 ⇒ 必须重新转交（不是 duplicate）
 const again = await service.notifyQuestion(h.agent, hookRequest(questions));
 assert.equal(again.ok, true);
 assert.equal(again.duplicate, false, '同题独立重问不得被内容 hash 永久吞掉');
 await awaitTransfer(again, '独立重问也要真的再转交一次');
 // ③ callId 标识：同一请求重放（重连/双 hook）只转交一次
 const withCall = await service.notifyQuestion(h.agent, hookRequest(questions, { wait: { callId: 'c-9' } }));
 const replay = await service.notifyQuestion(h.agent, hookRequest(questions, { wait: { callId: 'c-9' } }));
 assert.equal(replay.duplicate, true);
 assert.equal(replay.id, withCall.id);
 await awaitTransfer(withCall, 'callId 首次转交');
 // ④ 薄桥给的 requestId：同一请求对象重放同样只一次
 const byRequest = await service.notifyQuestion(h.agent, hookRequest(questions, { requestId: 'req-abc' }));
 const byRequestAgain = await service.notifyQuestion(h.agent, hookRequest(questions, { requestId: 'req-abc' }));
 assert.equal(byRequestAgain.duplicate, true);
 assert.equal(byRequestAgain.id, byRequest.id);
 await awaitTransfer(byRequest, 'requestId 首次转交');
 // 4 条受理各转交一次；两次重放不产生额外模型调用、也不发第二条。
 assert.equal(h.runs.length, 4, '去重不产生额外模型调用');
 assert.equal(h.spawned.length, 4, '同一条目不重复发第二条');
});

test('§15.10 答复在 run 中到达 ⇒ 绝不发送通知；回执终态 answered', async () => {
 let release;
 const gate = new Promise(resolve => { release = resolve; });
 const h = handoffFixture({ gate });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('mid')], { wait: { callId: 'call-mid' } }));
 assert.ok(await until(() => h.runs.length === 1), '已进入观察者调用');
 receipt.settle({ answers: [{ id: 'mid', selected: ['mid-a'] }] });
 release();
 await new Promise(resolve => setTimeout(resolve, 60));
 assert.equal(h.spawned.length, 0, '真人答复已到 ⇒ ⛔ 不发通知');
 const final = await receipt.settled;
 assert.equal(final.status, 'answered');
});

test('§15.10 排队中答复 ⇒ 取消未发出的通知（cancelledSend=true），不跑模型', async () => {
 const h = handoffFixture({ busy: true });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('queued')], { wait: { callId: 'call-queued' } }));
 await new Promise(resolve => setTimeout(resolve, 40));
 receipt.settle({ answers: [{ id: 'queued', selected: [] }] });
 const final = await receipt.settled;
 assert.equal(final.status, 'answered');
 assert.equal(final.cancelled, true);
 assert.ok(['queued', 'waiting'].includes(final.phase));
 assert.equal(h.runs.length, 0, '排队中已答复 ⇒ 不跑观察者');
 assert.equal(h.spawned.length, 0);
});

test('§15.10 timed 前台到期（pending）不是真人答复：不取消、照常通知；之后真实回答再结算', async () => {
 let release;
 const gate = new Promise(resolve => { release = resolve; });
 const h = handoffFixture({ gate });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('timed')], { wait: { callId: 'call-timed', timed: true } }));
 assert.ok(await until(() => h.runs.length === 1));
 receipt.settle({ pending: true, callId: 'call-timed' });
 release();
 assert.ok(await until(() => h.spawned.length === 1), '前台到期后仍要通知真人（问题还 pending）');
 emitReceipt(h.spawned, 0, { messageId: 'om_timed' });
 assert.equal((await receipt.settled).status, 'notified');
 receipt.settle({ answers: [{ id: 'timed', selected: ['a'] }] });
 assert.equal(receipt.status(), 'answered', '迟到的真实回答同样登记');
});

test('§15.10 答复卡在 binding 复核 await 之间 ⇒ spawn 前同步复检状态，绝不发送', async () => {
 let openGate;
 let held = false;
 const gate = new Promise(resolve => { openGate = resolve; });
 const h = handoffFixture({
  bound: (call) => {
   // 调用顺序：①受理查绑定 ②启动前重核 ③启动前再核 ④发通知前重核。
   // ④ 故意挂住，在这段 await 里让真人答复到达，随后放行 ⇒ 检验「真正 spawn 之前的同步复检」。
   if (call < 4) return [{ id: HOOK_TOPIC, generation: 7 }];
   held = true;
   return gate.then(() => [{ id: HOOK_TOPIC, generation: 7 }]);
  },
 });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('race')], { wait: { callId: 'call-race' } }));
 assert.ok(await until(() => h.runs.length === 1), '观察者已跑完');
 assert.ok(await until(() => held, 2000), '已卡在发通知前的绑定复核');
 receipt.settle({ answers: [{ id: 'race', selected: ['a'] }] });
 openGate();
 await new Promise(resolve => setTimeout(resolve, 80));
 assert.equal(h.spawned.length, 0, 'binding await 期间已答复 ⇒ 复检后不 spawn');
 assert.equal((await receipt.settled).status, 'answered');
});

test('§15.10 观察者不可用 ⇒ 结构化 error 回执 + 可见说明（followup 真投递）+ 一次派修，⛔ 0 飞书', async () => {
 const h = handoffFixture({ seed: false });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('gone')], { wait: { callId: 'call-gone' } }));
 assert.equal(receipt.ok, false);
 assert.equal(receipt.error.step, 'observer-unavailable');
 assert.equal(receipt.error.silent, false);
 assert.equal(h.agent.followups.length, 1, '可见说明必须真投递（followup），不能只 append');
 const text = h.agent.followups[0].content[0].text;
 assert.match(text, /观察者未收到你的提问/);
 assert.match(text, /没有直发飞书兜底/);
 assert.match(text, /不是批准/);
 assert.equal(h.submitted.length, 1, '按 §15.6 派修一次');
 assert.equal(h.submitted[0].input.capability, 'framework-defect');
 assert.match(h.submitted[0].input.original_operation, /user-questions\/request/);
 assert.equal(h.spawned.length, 0, '⛔ 无直发兜底');
 assert.equal(h.runs.length, 0);
 // 同一 session/topic/step 的第二次失败：只留事件，不重复说明、不重复派修
 const second = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('gone2')], { wait: { callId: 'call-gone-2' } }));
 assert.equal(second.ok, false);
 assert.equal(h.agent.followups.length, 1);
 assert.equal(h.submitted.length, 1);
});

test('§15.10 未绑定 / 子会话 / session.id 与 header.id 不一致 ⇒ silent（完全不干预、无说明、无派修）', async () => {
 const h = handoffFixture({ rows: [] });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const unbound = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('u')]));
 assert.equal(unbound.ok, false);
 assert.equal(unbound.error.step, 'topic-unbound');
 assert.equal(unbound.error.silent, true);
 const childAgent = handoffAgent('child-9');
 childAgent.session.header = { id: 'child-9', parentSession: 's-1' };
 const childReceipt = await service.notifyQuestion(childAgent, hookRequest([hookQuestion('c')]));
 assert.equal(childReceipt.error.step, 'child-session');
 assert.equal(childReceipt.error.silent, true);
 const conflicting = handoffAgent('other-id');
 conflicting.session.header = { id: 's-1' };
 const conflictReceipt = await service.notifyQuestion(conflicting, hookRequest([hookQuestion('x')]));
 assert.equal(conflictReceipt.error.step, 'session-id-conflict');
 assert.equal(conflictReceipt.error.silent, true);
 assert.equal(h.agent.followups.length, 0);
 assert.equal(h.submitted.length, 0);
 assert.equal(h.spawned.length, 0);
 assert.equal(h.runs.length, 0);
});

test('§15.10 交付前绑定代际变化 ⇒ 取消（不跑 child、不通知、不派修）', async () => {
 const h = handoffFixture({ bound: call => (call === 1 ? [{ id: HOOK_TOPIC, generation: 7 }] : [{ id: HOOK_TOPIC, generation: 8 }]) });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('gen')], { wait: { callId: 'call-gen' } }));
 assert.equal(receipt.ok, true, '受理时绑定还在');
 const final = await receipt.settled;
 assert.equal(final.status, 'cancelled');
 assert.equal(final.error.reason, 'generation-changed');
 assert.equal(h.runs.length, 0, '换代后不跑旧观察者');
 assert.equal(h.spawned.length, 0);
 assert.equal(h.submitted.length, 0, '绑定变化是边界撤销，不是故障，不派修');
});

test('§15.10 在案观察者属于另一个父会话 ⇒ 明确 error + 可见反馈 + 派修（⛔ 不改绑定、不换人）', async () => {
 const h = handoffFixture({ parentSessionId: 's-other' });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('other')], { wait: { callId: 'call-other' } }));
 assert.equal(receipt.ok, false);
 assert.equal(receipt.error.step, 'observer-other-parent');
 assert.equal(receipt.error.silent, false, '归属不符是明确不可用，不许静默');
 assert.match(receipt.error.reason, /不许更改专题绑定/);
 assert.equal(h.agent.followups.length, 1, '要有可见反馈');
 assert.equal(h.submitted.length, 1, '要按 §15.6 派修一次');
 assert.match(h.submitted[0].input.error_output, /不许更改专题绑定/);
 assert.equal(h.runs.length, 0);
 assert.equal(h.spawned.length, 0);
});

test('§15.10 跨会话隔离：两个绑定会话用同一 callId ⇒ 各自独立受理、独立结算，不串题', async () => {
 const h = handoffFixture({
  extraChildren: [{ topic: 'finetune', childId: 'child-obs-2', parentSessionId: 's-2' }],
  bound: (call, sid) => (sid === 's-2' ? [{ id: 'finetune', generation: 7 }] : [{ id: HOOK_TOPIC, generation: 7 }]),
 });
 await h.applied;
 const service = h.provided.get('goalObserver');
 // 第二个主会话：同一服务实例、同一 callId（桥侧即使按 sessionId 去重，服务内部也不得撞车）。
 const agentB = handoffAgent('s-2');
 const previous = h.runtime.agents.get;
 h.runtime.agents.get = id => (id === 's-2' ? agentB : previous(id));
 const questionA = [hookQuestion('shared')];
 const questionB = [{ ...hookQuestion('shared'), question: '会话 B 的同 id 问题' }];
 const a = await service.notifyQuestion(h.agent, hookRequest(questionA, { wait: { callId: 'call-1' } }));
 const b = await service.notifyQuestion(agentB, hookRequest(questionB, { wait: { callId: 'call-1' } }));
 assert.equal(a.ok, true, `A 受理失败：${JSON.stringify(a.error)}`);
 assert.equal(b.ok, true, `B 受理失败：${JSON.stringify(b.error)}`);
 assert.notEqual(a.id, b.id, '不同会话的同一 callId 必须是不同条目');
 assert.equal(a.sessionId, 's-1');
 assert.equal(b.sessionId, 's-2');
 // 先结算 A：B 不得被连带取消/结算
 a.settle({ answers: [{ id: 'shared', selected: ['a'] }] });
 assert.equal(a.status(), 'answered');
 assert.ok(['queued', 'waiting', 'running'].includes(b.status()), 'B 不受 A 的答复影响');
 const firstIndex = h.spawned.length;
 assert.ok(await until(() => h.spawned.length > firstIndex, 4000), 'B 仍会被转交');
 emitReceipt(h.spawned, firstIndex, { messageId: 'om_b' });
 const finalB = await b.settled;
 assert.equal(finalB.status, 'notified');
 assert.equal(a.status(), 'answered');
});

test('§15.10 观察者忙 ⇒ 排队后转交（不派修、不换人、不新建）', async () => {
 const h = handoffFixture({ busy: true });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('busy')], { wait: { callId: 'call-busy' } }));
 assert.equal(receipt.ok, true);
 assert.equal(h.runs.length, 0, '忙时不抢跑');
 h.child.busy = false;
 assert.ok(await until(() => h.runs.length === 1, 3000), '空闲后按队列转交');
 assert.equal(h.runs[0].requireExistingSessionId, 'child-obs-1');
 assert.equal(h.entries.get(HOOK_KEY).id, 'child-obs-1', '仍是同一观察者');
 assert.equal(h.submitted.length, 0, '忙不是故障，不派修');
});

test('§15.10 池抛「同一子会话已有任务运行」⇒ 回到队列等空闲后成功，⛔ 不派修', async () => {
 const h = handoffFixture({ runError: attempt => (attempt === 1 ? new Error('同一子会话已有任务运行。') : undefined) });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('race-busy')], { wait: { callId: 'call-race-busy' } }));
 assert.ok(await until(() => h.runs.length === 2, 4000), 'busy 错误后重试同一 entry');
 assert.ok(await until(() => h.spawned.length === 1, 2000));
 emitReceipt(h.spawned, 0, { messageId: 'om_race' });
 assert.equal((await receipt.settled).status, 'notified');
 assert.equal(h.submitted.length, 0, 'busy 不计失败、不派修');
});

test('§15.10 池拒绝换代（NO_REPLACEMENT）⇒ 结构化 error + 可见反馈 + 派修写明不得换人/扩预算', async () => {
 const h = handoffFixture({ runError: Object.assign(new Error('本轮禁止替换或新建观察者：route/预算触发换代'), { type: 'NO_REPLACEMENT', code: 'NO_REPLACEMENT', reason: 'no-replacement' }) });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('norepl')], { wait: { callId: 'call-norepl' } }));
 assert.ok(await until(() => h.submitted.length === 1, 2000));
 const final = await receipt.settled;
 assert.equal(final.status, 'failed');
 assert.equal(final.error.step, 'observer-no-replacement');
 assert.match(final.error.reason, /不能保持原观察者/);
 assert.equal(h.agent.followups.length, 1, '不能静默取消，必须有可见反馈');
 assert.match(h.submitted[0].input.error_output, /不许更换观察者|不许扩大/);
 assert.equal(h.spawned.length, 0, '⛔ 没有转交就不发通知');
});

test('§15.10 启动前第二次绑定复核期间答复 ⇒ 不覆盖状态、不跑 child、不发送', async () => {
 let openGate;
 let held = false;
 const gate = new Promise(resolve => { openGate = resolve; });
 const h = handoffFixture({
  bound: (call) => {
   // ①受理 ②启动前重核 ③启动前再核 —— ③ 故意挂住，期间真人答复到达，再放行。
   if (call < 3) return [{ id: HOOK_TOPIC, generation: 7 }];
   held = true;
   return gate.then(() => [{ id: HOOK_TOPIC, generation: 7 }]);
  },
 });
 await h.applied;
 const service = h.provided.get('goalObserver');
 const receipt = await service.notifyQuestion(h.agent, hookRequest([hookQuestion('pre-race')], { wait: { callId: 'call-pre-race' } }));
 assert.equal(receipt.ok, true);
 assert.ok(await until(() => held, 3000), '已卡在启动前的绑定复核');
 receipt.settle({ answers: [{ id: 'pre-race', selected: ['a'] }] });
 openGate();
 await new Promise(resolve => setTimeout(resolve, 80));
 assert.equal(h.runs.length, 0, 'await 期间已答复 ⇒ 不许覆盖 answered 再跑 child');
 assert.equal(h.spawned.length, 0, '更不许发送');
 assert.equal((await receipt.settled).status, 'answered');
});

test('§15.10 桥用 handler：先放行 GUI、答案原样返回、settle 取消；服务缺失/抛错都不阻断', async () => {
 const answer = { answers: [{ id: 'q1', selected: ['yes=批准'] }] };
 const calls = [];
 const service = { notifyQuestion: async () => { calls.push('notify'); return { ok: true, id: 'x', settle: value => calls.push(['settle', value]), cancel: reason => calls.push(['cancel', reason]) }; } };
 const handler = createQuestionHook(service, {});
 const out = await handler(hookRequest([hookQuestion('h')]), async () => answer);
 assert.equal(out, answer, '必须原样返回同一个 answer 对象（⛔ 不代答、⛔ 不改写）');
 assert.deepEqual(calls[0], 'notify');
 assert.equal(calls[1][0], 'settle');
 assert.equal(calls[1][1], answer);
 const errors = [];
 const missing = await createQuestionHook(undefined, { onError: receipt => errors.push(receipt) })({}, async () => answer);
 assert.equal(missing, answer, '服务缺失也要放行 GUI 并原样返回答案');
 assert.equal(errors.length, 1);
 assert.equal(errors[0].error.step, 'service-missing');
 const thrown = [];
 const stillAnswers = await createQuestionHook({ notifyQuestion: async () => { throw new Error('boom'); } }, { onError: receipt => thrown.push(receipt) })({}, async () => answer);
 assert.equal(stillAnswers, answer, '服务抛错同样不阻断 GUI');
 assert.equal(thrown.length, 1);
 assert.equal(thrown[0].error.step, 'service-threw');
 const silentErrors = [];
 const silentHandler = createQuestionHook({ notifyQuestion: async () => ({ ok: false, silent: true, error: { step: 'topic-unbound' } }) }, { onError: receipt => silentErrors.push(receipt) });
 assert.equal(await silentHandler({}, async () => answer), answer);
 assert.equal(silentErrors.length, 0, '未绑定必须完全无痕（不追加提示、不改文本）');
});

test('§15.10 发行目录布局：releases/<sha256>/ 里的三个模块副本按 projectRoot 动态 import 真实 boundTopics（不靠相对路径）', async () => {
 // 复现真实冻结布局：install/dsh-goal-observer/releases/<sha256>/ 下的副本没有 ../dsh-status-review/…
 // ⇒ 绑定模块必须按 framework-input 解析出的 projectRoot 动态 import，否则 releases 里永远是 binding-read-failed。
 // 2026-12-10：模块从**真实模块目录**复制（不依赖 cwd 下的 install/），夹具根按公共仓库锚点布置，
 // 真实 dsh-status-review/binding.mjs 放到夹具 install/ 下 ⇒ 只有 projectRoot 路径能找到它。
 const { cp } = await import('node:fs/promises');
 const hash = 'f'.repeat(64);
 const moduleDir = path.dirname(fileURLToPath(import.meta.url));
 const base = path.join(projectRoot, 'temp', 'observer-release-fixture', `run-${Math.random().toString(36).slice(2, 8)}`);
 const releaseDir = path.join(base, 'install', 'dsh-goal-observer', 'releases', hash);
 await mkdir(releaseDir, { recursive: true });
 for (const file of ['continuable-observer.mjs', 'continuable.mjs', 'framework-input.mjs']) {
  await cp(path.join(moduleDir, file), path.join(releaseDir, file));
 }
 // 夹具根的布局锚点（内容不参与本轮断言，只决定 framework-input 判成哪个布局）。
 await mkdir(path.join(base, 'kernel', 'contracts'), { recursive: true });
 for (const file of ['framework_expectations.md', 'research_core.md', 'context_budget.md']) {
  await writeFile(path.join(base, 'kernel', 'contracts', file), '# 夹具占位\n');
 }
 // 真实绑定实现（不是替身）：夹具里没有 AutoDL实验/…/topics.sqlite ⇒ boundTopics 返回空表 ⇒ topic-unbound。
 await mkdir(path.join(base, 'install', 'dsh-status-review'), { recursive: true });
 await cp(path.join(moduleDir, '..', 'dsh-status-review', 'binding.mjs'), path.join(base, 'install', 'dsh-status-review', 'binding.mjs'));
 const released = await import(new URL(`file://${path.join(releaseDir, 'continuable-observer.mjs').replace(/\\/g, '/')}`).href);
 const errors = [];
 let submitted = 0;
 const agent = handoffAgent('unbound-session');
 const runtime = {
  logger: { warn() {}, info() {} }, on() { return () => {}; }, provide() {}, effect() { return () => {}; },
  get(name) { return name === 'frameworkRepair' ? { submit: () => { submitted++; return Promise.resolve({ status: 'experimental' }); } } : undefined; },
  agents: { get: () => agent }, goals: { get: () => undefined, disarm() {}, pause() {}, resume() {}, block() {} },
 };
 const provided = new Map();
 runtime.provide = (name, value) => provided.set(name, value);
 const pool = { entries: new Map(), durable: new Map(), pendingStops: new Map(), isInternalMessage: () => false, retain: async () => {}, run: async () => { throw new Error('不该跑'); } };
 // 刻意不注入 boundTopics：走真实动态 import 路径。
 await released.apply(runtime, { enabled: true, timeoutMs: 200, maxTokens: 1000 }, { createContinuationPool: async () => pool });
 const receipt = await provided.get('goalObserver').notifyQuestion(agent, hookRequest([hookQuestion('rel')]));
 assert.equal(receipt.error.step, 'topic-unbound', '绑定模块必须真的加载成功（不是 binding-read-failed）');
 assert.equal(receipt.error.silent, true);
 assert.equal(submitted, 0);
 assert.equal(errors.length, 0);
 await rm(base, { recursive: true, force: true });
});


// ============== 2026-12-17 framework-defect: 观察者「正常结束但回答为空」不是框架故障 ==============
// 口径：同一观察者上重问一次；仍为空则本轮无观察者指令 fail-open（不计数、不派修、不发飞书、不换人）。
test('空回答重问拿到 JSON ⇒ 正常返回本轮指令，不判故障、不 pool.reset', async () => {
  __resetObserverNotifyThrottle();
  const h = fixture(['', '{"action":"continue","instruction":"按既有授权推进","evidence":"夹具"}']);
  const a = await call(h);
  assert.equal(h.runs.length, 2, '空回答必须在同一观察者上重问一次（不是直接判故障、不是换人）');
  assert.equal(h.runs[0].key, h.runs[1].key, '重问仍走同一观察者 key');
  assert.match(h.runs[1].prompt, /上一次回答为空/, '重问提示词要写明上次为空');
  assert.equal(a.decision.instruction, '按既有授权推进');
  assert.equal(h.resets.length, 0, '空回答不得 pool.reset（reset=retire=换人）');
});

test('两次空回答 ⇒ 抛带类型的 OBSERVER_EMPTY_OUTPUT，不 pool.reset、不换人', async () => {
  const h = fixture(['', '']);
  await assert.rejects(call(h), error => error.code === 'OBSERVER_EMPTY_OUTPUT' && error.reason === 'observer-empty-output');
  assert.equal(h.runs.length, 2, '两条空回答都要经过同一观察者（重问一次）');
  assert.equal(h.resets.length, 0, '空回答不得 pool.reset（保留同一观察者身份与预算）');
});

test('emptyReason=reasoning-only ⇒ 重问提示指出「写进了 reasoning 通道」，重问拿到 JSON 即正常返回', async () => {
  const h = fixture([{ output: '', empty: true, emptyReason: 'reasoning-only' }, '{"action":"continue","instruction":"按既有授权推进"}']);
  const a = await call(h);
  assert.equal(h.runs.length, 2, '仍只重问一次');
  assert.match(h.runs[1].prompt, /reasoning（思考）通道/, '重问提示要指出上次答案写错了通道');
  assert.equal(a.decision.action, 'continue');
  assert.equal(h.resets.length, 0, '不得 pool.reset');
});

test('两次 reasoning-only 空回答 ⇒ OBSERVER_EMPTY_OUTPUT 带 emptyReason=reasoning-only，不 pool.reset', async () => {
  const h = fixture([{ output: '', empty: true, emptyReason: 'reasoning-only' }, { output: '', empty: true, emptyReason: 'reasoning-only' }]);
  await assert.rejects(call(h), error => error.code === 'OBSERVER_EMPTY_OUTPUT' && error.emptyReason === 'reasoning-only');
  assert.equal(h.runs.length, 2);
  assert.equal(h.resets.length, 0, '空回答不是「换人」：不许 reset');
});

test('两次空回答经 pre-step ⇒ 本轮无观察者指令 fail-open：0 派修 / 0 飞书 / 0 reset / 不写故障记录', async () => {
  __resetObserverNotifyThrottle();
  const calls = [];
  const service = { submit: options => { calls.push(options); return Promise.resolve({ ok: true, requestId: 'fr-empty-test', status: 'dispatched' }); } };
  const f = fixture(['', '']);
  const h = runtimeFixture(f.pool, { get: name => name === 'frameworkRepair' ? service : undefined });
  await apply(h.runtime, { enabled: true, timeoutMs: 1000, maxTokens: 1000 }, { createContinuationPool: async () => f.pool });
  const decision = await preStepRound(h, 1);
  assert.equal(f.runs.length, 2, '两条空回答都要经过同一观察者（重问一次）');
  assert.equal(decision.kind, 'enter');
  assert.equal(decision.messages.some(m => m.id === 'g1'), true, '主 agent 本轮照常跑（原 goal 轮消息仍在）');
  assert.equal(decision.messages.some(m => m.source.kind === 'goal-observer'), false, '本轮没有观察者指令');
  assert.equal(decision.messages.filter(m => m.source.kind === 'goal-observer-error').length, 0, '空回答不得写成故障维修任务');
  assert.equal(calls.length, 0, '空回答不是框架故障：不许派 frameworkRepair 维修子会话');
  assert.equal(h.spawned.length, 0, '空回答不得发飞书叫人');
  assert.equal(f.resets.length, 0, '空回答不得 pool.reset（保留同一观察者身份与预算）');
  assert.equal(h.appended.filter(x => x.data.source?.kind === 'goal-observer-error').length, 0, '也不许走 append 退路写维修记录');
});
