// GENERATED-BY: session-<redacted> (2026-11-21)
// LAST-EDIT: 2026-12-10，复用 framework-input 的仓库根，发行目录固定为根下 install/，写配置前准备回执目录。
// PREVIOUS-LAST-EDIT: DSH agent 的框架维护子会话（2026-11-29）。release 打包加入 `framework-input.mjs`，3 个模块一起算指纹：
// 观察者改相对导入后，输入模块必须与它同目录同版本存在，否则宿主 ESM 会命中源目录旧 guidance、指纹也覆盖不到本轮新输入。
// 其余不变（升级连 ID 换、entry 正则可缩进、armed 默认拒绝）。改前件 archive/research_progress_20261129/install-continuable.mjs。
// PREVIOUS-LAST-EDIT: session-<redacted> 主会话（2026-11-23 09:5x +08:00）。升级模式改为连条目 ID 一起换（同 ID 只换 name 不触发宿主增量装载，2026-11-23 实测卡 2 分钟无反应、换 ID 后 2 秒生效）；其余不变。
// PURPOSE: 内容版本部署观察者续接版，定点保留配置并记录改前实际字节。
// ORIGIN: 现行goal-observer配置与status-review安装器。
// CUMULATIVE-DELTA: 2026-12-10：公开源码与 install 布局共用 projectRoot，发行模块放根下 install/dsh-goal-observer/releases，回执目录在配置改写前创建。门禁与三模块指纹不变。改前件 temp/installer-portable-round86/。
// PREVIOUS-DELTA: 2026-11-29：release 打包加入 `framework-input.mjs`（3 模块同指纹、同目录），配合观察者相对导入；旧 2 模块 release 目录保留不删。2026-11-23：升级模式连 ID 一起换成新 release 前缀（宿主增量装载只认条目 ID 增删；旧 release 目录留档）。2026-11-22：自动识别升级——已有启用的 goal-observer-continuable-<12hex> 入口时原位换 name+ID，配置块原样保留；入口行允许缩进（只锚行首会漏匹配而误走全新安装，实测踩坑）；禁用标记行不算活入口；armed 目标默认拒绝、用户明确授权后 `--allow-armed` 强制换并留档；全新安装路径保留。
// ⚠️ 2026-11-22 实测补充：本机宿主的 profile 补丁 Chokidar 监视实例已死（append 不触发装载）；刷新只能靠 home 层 ~/.dsh/cordis.patch.yml 的独立监视实例触发（touch 该空补丁）。部署后必须用它踢一次刷新，否则换模块路径不生效。
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';
import {projectRoot} from './framework-input.mjs';
const root=projectRoot;
const dir=path.dirname(fileURLToPath(import.meta.url));
const profile=process.env.DSH_PROFILE_DIR;if(!profile||!path.isAbsolute(profile))throw new Error('缺少绝对DSH_PROFILE_DIR');
const hash=b=>createHash('sha256').update(b).digest('hex');const quote=s=>"'"+s.replaceAll('\\','/').replaceAll("'","''")+"'";
const patchPath=path.join(profile,'cordis.patch.yml');const before=await fs.readFile(patchPath);const text=before.toString('utf8');
const nodeArgs=new Set(process.argv.slice(2));
const modules=['continuable-observer.mjs','continuable.mjs','framework-input.mjs'];const bytes=await Promise.all(modules.map(name=>fs.readFile(path.join(dir,name))));
const releaseHash=hash(Buffer.concat(bytes));const release=path.join(root,'install/dsh-goal-observer/releases',releaseHash);const id='goal-observer-continuable-'+releaseHash.slice(0,12);
const diagnosticsPath=path.join(root,'temp/goal_observer_runtime/loaded.json');
const auditFlag=process.argv.find(arg=>arg.startsWith('--audit='));
const auditPath=auditFlag?path.resolve(auditFlag.slice(8)):path.join(root,'temp/status_review_verification/continuable-runtime-audit-result.json');const audit=JSON.parse(await fs.readFile(auditPath,'utf8'));
const allowArmed=nodeArgs.has('--allow-armed');
if(Date.now()-Date.parse(audit.at)>120000)throw new Error('升级前只读宿主核验超过2分钟，须重新核验。');
if(!Number.isInteger(audit.pid))throw new Error('宿主核验缺 pid。');
if(audit.activeObserverGoals.some(g=>g.activation==='armed')&&!allowArmed)throw new Error('仍有armed观察者目标，不能卸载旧观察者；请等待安全维护窗口，或在用户明确授权后用 --allow-armed。');
const entryRe=/^[ \t]*- id: (goal-observer-continuable-[0-9a-f]{12})\r?$/gm;
// 找「活入口」：入口行之后到下一个 `- id:`/`- insert:` 之前必须同时有 name: 与 enabled: true。
// 禁用标记行（`- id: X\n  disabled: true`，无 name/config）不算活入口；可能存在多个历史禁用标记。
function liveEntryOf(text){
  const out=[];
  for(const m of text.matchAll(entryRe)){
    const idLineEnd=m.index+m[0].length;
    const rest=text.slice(idLineEnd);
    const nm=/^[ \t]*- (?:id:|insert:)/m.exec(rest);
    const region=rest.slice(0,nm?nm.index:rest.length);
    if(!/^\s*name:[ \t]*'/m.test(region))continue;
    if(!/^\s*enabled: true\s*$/m.test(region))continue;
    out.push({match:m,region});
  }
  return out;
}
const liveEntries=liveEntryOf(text);
let afterText;
if(liveEntries.length===1){
  // 升级模式（2026-11-23 实测修正）：宿主增量装载只认条目 ID 增删——同 ID 只换 name **不触发重载**（b6ba1459 部署实测卡 2 分钟无反应，换 ID 后 2 秒生效）。
  // 因此升级必须连 ID 一起换成新 release 前缀；配置原样保留，旧 release 目录留档不删。
  const live=liveEntries[0];const oldId=live.match[1];
  const idLineEnd=live.match.index+live.match[0].length;
  const newIdLine=live.match[0].replace(oldId,id);
  const nameOpening=text.indexOf("'",text.indexOf('name:',idLineEnd));
  if(nameOpening<0)throw new Error('未找到续接版入口的 name 值。');
  const nameClosing=text.indexOf("'",nameOpening+1);
  if(nameClosing<0)throw new Error('续接版入口 name 值未闭合。');
  // ⚠️ 切片必须成对：剥掉原开引号与闭引号、由 quote() 重新成对包裹。2026-11-22 实测踩坑：
  // slice(0,nameOpening+1)+quote(...) 会叠加成 ''path''（YAML 解析失败），夹具当时只查路径不查引号形式而漏检。
  afterText=text.slice(0,live.match.index)+newIdLine+text.slice(idLineEnd,nameOpening)+quote(path.join(release,'continuable-observer.mjs'))+text.slice(nameClosing+1);
  console.log(JSON.stringify({preview:!nodeArgs.has('--apply'),mode:'upgrade',idFrom:oldId,idTo:id,releaseHash,patchPath,auditAt:audit.at,pid:audit.pid,oldName:text.slice(nameOpening+1,nameClosing),newName:path.join(release,'continuable-observer.mjs')}));
}else if(liveEntries.length>1){
  throw new Error(`发现 ${liveEntries.length} 个启用的续接版入口，拒绝盲改；请先只保留一个。`);
}else{
  // 全新安装模式（原逻辑）：拷贝现行 goal-observer 配置块。
  const pattern=/^- id: goal-observer\r?\n  config:\r?\n((?:[ \t]+[^\r\n]*(?:\r?\n|$))+)/gm;
  const matches=[...text.matchAll(pattern)];if(matches.length!==1)throw new Error('要求唯一现行goal-observer config覆盖，不猜测配置。');
  const configLines=matches[0][1].trimEnd().split(/\r?\n/).map(line=>'    '+line).join('\n');
  if(!/^    enabled: true$/m.test(matches[0][1]))throw new Error('原观察者当前未启用，拒绝替用户开启。');
  const appended=`\n# GENERATED-BY: ${process.env.DSH_SESSION_ID??'dsh-maintenance'} (${new Date().toISOString()})\n# PURPOSE: 原生continuable观察者。保留原策略、模型与超时；旧实例禁用，不重启宿主。\n- id: goal-observer\n  disabled: true\n- insert:\n    - id: ${id}\n      name: ${quote(path.join(release,'continuable-observer.mjs'))}\n      config:\n${configLines}\n        profileDir: ${quote(profile)}\n        diagnosticsPath: ${quote(diagnosticsPath)}\n`;
  afterText=text+appended;
  console.log(JSON.stringify({preview:!nodeArgs.has('--apply'),mode:'install',id,releaseHash,patchPath,auditAt:audit.at,pid:audit.pid}));
}
if(!nodeArgs.has('--apply'))process.exit(0);
const stamp=new Date().toISOString().replaceAll(':','-').replaceAll('.','-');
const recordPath=path.join(root,'temp/status_review_verification/observer_continuable_install_'+stamp+'.json');
await fs.mkdir(path.dirname(recordPath),{recursive:true});
await fs.mkdir(release,{recursive:true});for(let i=0;i<modules.length;i++){const dest=path.join(release,modules[i]);try{await fs.writeFile(dest,bytes[i],{flag:'wx'});}catch(e){if(e.code!=='EEXIST'||hash(await fs.readFile(dest))!==hash(bytes[i]))throw e;}}
const archive=path.join(profile,'.plugin-manager','manual-backup-'+stamp+'-observer-continuable');await fs.mkdir(archive,{recursive:true});const backupPath=path.join(archive,'cordis.patch.yml');await fs.writeFile(backupPath,before,{flag:'wx'});
if(hash(await fs.readFile(backupPath))!==hash(before)||hash(await fs.readFile(patchPath))!==hash(before))throw new Error('配置备份或并发核验失败，未更新配置。');
await fs.writeFile(patchPath,afterText);
await fs.writeFile(recordPath,JSON.stringify({at:new Date().toISOString(),mode:liveEntries.length===1?'upgrade':'install',entryId:liveEntries.length===1?liveEntries[0].match[1]:id,releaseEntryId:id,releaseHash,release,modules,patchPath,backupPath,beforeHash:hash(before),afterHash:hash(Buffer.from(afterText)),auditPath,auditAt:audit.at,allowArmed,previousGoalHeads:audit.activeObserverGoals,configPreserved:true},null,2),{flag:'wx'});console.log(JSON.stringify({applied:true,recordPath,allowArmed,armedAtSwap:audit.activeObserverGoals.filter(g=>g.activation==='armed').length}));
