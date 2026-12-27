// GENERATED-BY: session-<redacted> 主会话（2026-11-22 10:3x +08:00）
// LAST-EDIT: 2026-12-10，安装器和 profile 均放独立临时仓库，核发行字节、回执/备份哈希与 install 入口兼容。
// PREVIOUS-LAST-EDIT: DSH agent 的框架维护子会话（2026-11-29）。release 打包扩到 3 个模块（加 framework-input.mjs），
//   新增一条回归：真实 import release 副本，验证相对导入生效、guidance 是本轮新值、projectRoot 仍是仓库根、
//   观察者输入仍是 ready 5 份材料。既有 6 条安装器用例保留不改判据。⛔ 不部署、不碰真实 profile（夹具 profile 在 temp/）。
// PREVIOUS-LAST-EDIT: 首版（2026-11-22 实测缺陷：升级正则只锚行首漏掉 insert 块内的缩进入口，误走全新安装造成并存）。
// PURPOSE: 安装器离线回归——升级（同ID换name）/全新安装两种路径的 yml 外科与拒绝条件。
// ORIGIN: 2026-11-22 实测缺陷：升级正则只锚行首漏掉 insert 块内的缩进入口，误走全新安装造成并存。本组测试就是为堵这个洞。
// CUMULATIVE-DELTA: 2026-12-10：保留原 7 项判据并新增 install 入口兼容用例。夹具复制公开模块及三份公共契约，独立根内运行安装；核回执与备份真实哈希，preview 不创建回执目录，收尾只清理已核对的本轮夹具。改前件 temp/installer-portable-round86/。
// PREVIOUS-DELTA: 首版。夹具 yml 在 temp/ 下，audit 用新鲜夹具件；release 目录按内容指纹命中既有项（EEXIST+哈希一致即通过，不产生新目录）。
import {test,after} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
import {execFile as cb} from 'node:child_process';import {promisify} from 'node:util';import {fileURLToPath,pathToFileURL} from 'node:url';
const execFile=promisify(cb);
const sourceDir=path.dirname(fileURLToPath(import.meta.url));
const sourceRoot=path.resolve(sourceDir,'../../../..');
const fixtureParent=path.join(sourceRoot,'temp/goal_observer_verification');
await fs.mkdir(fixtureParent,{recursive:true});
const root=await fs.mkdtemp(path.join(fixtureParent,'installer-repository-'));
const dir=path.join(root,'kernel/adapters/dsh-source/dsh-goal-observer');
await fs.mkdir(dir,{recursive:true});
const installer=path.join(dir,'install-continuable.mjs');
const modules=['continuable-observer.mjs','continuable.mjs','framework-input.mjs'];
for(const name of ['install-continuable.mjs',...modules])await fs.copyFile(path.join(sourceDir,name),path.join(dir,name));
await fs.mkdir(path.join(root,'kernel/contracts'),{recursive:true});
for(const name of ['framework_expectations.md','research_core.md','context_budget.md'])await fs.copyFile(path.join(sourceRoot,'kernel/contracts',name),path.join(root,'kernel/contracts',name));
after(async()=>{
  if(path.dirname(root)!==fixtureParent||!path.basename(root).startsWith('installer-repository-'))throw new Error('拒绝清理非本轮安装夹具目录');
  await fs.rm(root,{recursive:true,force:true});
});
const quote=s=>"'"+s.replaceAll('\\','/').replaceAll("'","''")+"'";
const bytes=await Promise.all(modules.map(name=>fs.readFile(path.join(dir,name))));
const releaseHash=createHash('sha256').update(Buffer.concat(bytes)).digest('hex');
const expectedRelease=path.join(root,'install/dsh-goal-observer/releases',releaseHash);
const originalBlock=`- id: goal-observer
  config:
    enabled: true
    objectivePrefix: '[观察者]'
    timeoutMs: 240000
    contextChars: 24000
`;
const upgradeFixture=`${originalBlock}- id: goal-observer
  disabled: true
- insert:
    - id: goal-observer-continuable-8d26ab31832f
      name: 'C:/Program
        Files/agent/<WORKSPACE_NAME>/install/dsh-goal-observer/releases/8d26ab31832fccb4b4b591dd4b37d00067f32b68eb271b616e765887d3e5d9a6/continuable-observer.mjs'
      config:
        enabled: true
        objectivePrefix: '[观察者]'
        timeoutMs: 240000
        profileDir: 'C:/fixture-profile'
        diagnosticsPath: 'C:/fixture-profile/loaded.json'
`;
async function makeFixture(yml,freshAudit=true,armed=[]){
  const home=path.join(root,'temp/goal_observer_verification/installer-fixture-'+Math.random().toString(36).slice(2,8));
  await fs.mkdir(path.join(home,'.plugin-manager'),{recursive:true});
  await fs.writeFile(path.join(home,'cordis.patch.yml'),yml);
  const audit={at:new Date(Date.now()-(freshAudit?0:5*60*1000)).toISOString(),pid:19996,activeObserverGoals:armed};
  await fs.writeFile(path.join(home,'audit.json'),JSON.stringify(audit));
  return {home,ymlPath:path.join(home,'cordis.patch.yml'),auditPath:path.join(home,'audit.json')};
}
async function runInstaller(fixture,args=['--apply'],entry=installer){
  try{
    const {stdout}=await execFile(process.execPath,[entry,`--audit=${fixture.auditPath}`,...args],{env:{...process.env,DSH_PROFILE_DIR:fixture.home},cwd:root});
    return {ok:true,stdout:stdout.trim().split('\n').map(l=>{try{return JSON.parse(l)}catch{return l}})};
  }catch(error){
    return {ok:false,stderr:String(error.stderr??error.message)};
  }
}
async function assertInstallRecord(applied,fixture,before){
  const recordPath=applied.stdout.at(-1).recordPath;
  assert.equal(path.dirname(recordPath),path.join(root,'temp/status_review_verification'));
  const record=JSON.parse(await fs.readFile(recordPath,'utf8'));
  const digest=value=>createHash('sha256').update(value).digest('hex');
  assert.equal(record.patchPath,fixture.ymlPath);
  assert.equal(record.release,expectedRelease);
  assert.equal(record.releaseHash,releaseHash);
  assert.deepEqual(record.modules,modules);
  assert.equal(record.beforeHash,digest(Buffer.from(before)));
  const backup=await fs.readFile(record.backupPath);
  assert.equal(backup.toString('utf8'),before);
  assert.equal(digest(backup),record.beforeHash);
  assert.equal(record.afterHash,digest(await fs.readFile(fixture.ymlPath)));
  assert.equal(record.auditPath,fixture.auditPath);
  return record;
}
test('升级：缩进入口原位换name与ID（增量装载只认ID增删）、配置保留，不插重复入口',async()=>{
  const fixture=await makeFixture(upgradeFixture);
  const recordDir=path.join(root,'temp/status_review_verification');
  await assert.rejects(fs.stat(recordDir),{code:'ENOENT'});
  const preview=await runInstaller(fixture,[]);
  assert.equal(preview.ok,true);
  assert.match(JSON.stringify(preview.stdout),/"mode":"upgrade"/);
  assert.equal(await fs.readFile(fixture.ymlPath,'utf8'),upgradeFixture);
  await assert.rejects(fs.stat(recordDir),{code:'ENOENT'},'preview不得创建回执目录');
  const applied=await runInstaller(fixture);
  assert.equal(applied.ok,true,applied.stderr);assert.equal(applied.stdout.at(-1).applied,true);
  await assertInstallRecord(applied,fixture,upgradeFixture);
  const after=await fs.readFile(fixture.ymlPath,'utf8');
  assert.ok(after.includes('name: '+quote(path.join(expectedRelease,'continuable-observer.mjs'))));
  assert.doesNotMatch(after,/name: ''/);
  assert.doesNotMatch(after,/goal-observer-continuable-8d26ab31832f/);
  assert.match(after,new RegExp(`- id: goal-observer-continuable-${releaseHash.slice(0,12)}$`,'m'));
  assert.equal((after.match(/- id: goal-observer-continuable-/g)||[]).length,1);
  assert.match(after,/timeoutMs: 240000/);
  const backup=await fs.readFile(path.join(fixture.home,'.plugin-manager',(await fs.readdir(path.join(fixture.home,'.plugin-manager')))[0],'cordis.patch.yml'),'utf8');
  assert.equal(backup,upgradeFixture);
});
test('升级：历史禁用标记不误判为活入口',async()=>{
  const fixture=await makeFixture(upgradeFixture+`\n- id: goal-observer-continuable-000000000000\n  disabled: true\n`);
  const applied=await runInstaller(fixture);
  assert.equal(applied.ok,true,applied.stderr);assert.match(JSON.stringify(applied.stdout),/"mode":"upgrade"/);
  const after=await fs.readFile(fixture.ymlPath,'utf8');
  assert.equal((after.match(/- id: goal-observer-continuable-/g)||[]).length,2);
  assert.match(after,/- id: goal-observer-continuable-000000000000\n  disabled: true/);
  assert.match(after,new RegExp(`releases/${releaseHash}/continuable-observer\\.mjs'`));
});
test('全新安装：无续接入口时按原逻辑插入并拷贝配置',async()=>{
  const fixture=await makeFixture(`${originalBlock}- id: goal-observer\n  disabled: true\n`);
  const applied=await runInstaller(fixture);
  assert.equal(applied.ok,true,applied.stderr);assert.match(JSON.stringify(applied.stdout),/"mode":"install"/);
  const after=await fs.readFile(fixture.ymlPath,'utf8');
  assert.match(after,new RegExp(`- id: goal-observer-continuable-${releaseHash.slice(0,12)}`));
  assert.ok(after.includes('diagnosticsPath: '+quote(path.join(root,'temp/goal_observer_runtime/loaded.json'))));
  assert.match(after,/objectivePrefix: '\[观察者\]'/);
});
test('双活入口拒绝：不猜测要改哪一个',async()=>{
  const twice=upgradeFixture+`- insert:\n    - id: goal-observer-continuable-111111111111\n      name: 'C:/x/continuable-observer.mjs'\n      config:\n        enabled: true\n`;
  const fixture=await makeFixture(twice);
  const result=await runInstaller(fixture);
  assert.equal(result.ok,false);assert.match(result.stderr,/2 个启用的续接版入口/);
  assert.equal(await fs.readFile(fixture.ymlPath,'utf8'),twice);
});
test('陈旧宿主核验拒绝：超过2分钟必须重新核验',async()=>{
  const fixture=await makeFixture(upgradeFixture,false);
  const result=await runInstaller(fixture);
  assert.equal(result.ok,false);assert.match(result.stderr,/超过2分钟/);
});
test('armed 目标默认拒绝；用户授权后 --allow-armed 放行并留档',async()=>{
  const armed=[{sessionId:'s1',id:'g1',revision:1,activation:'armed',roundsStarted:3}];
  const fixture=await makeFixture(upgradeFixture,true,armed);
  const refused=await runInstaller(fixture);
  assert.equal(refused.ok,false);assert.match(refused.stderr,/armed观察者目标/);
  assert.equal(await fs.readFile(fixture.ymlPath,'utf8'),upgradeFixture);
  const allowed=await runInstaller(fixture,['--apply','--allow-armed']);
  assert.equal(allowed.ok,true);assert.equal(allowed.stdout.at(-1).allowArmed,true);assert.equal(allowed.stdout.at(-1).armedAtSwap,1);
  assert.match(await fs.readFile(fixture.ymlPath,'utf8'),new RegExp(`releases/${releaseHash}/continuable-observer\\.mjs'`));
});
test('release 打包：3 个模块同目录同字节，实际 import release 副本用本轮 guidance 且 projectRoot 仍是仓库根',async()=>{
  const fixture=await makeFixture(upgradeFixture);
  const applied=await runInstaller(fixture);
  assert.equal(applied.ok,true,applied.stderr);
  const release=expectedRelease;
  for(const name of modules){
    const packed=await fs.readFile(path.join(release,name));
    const source=await fs.readFile(path.join(dir,name));
    assert.equal(createHash('sha256').update(packed).digest('hex'),createHash('sha256').update(source).digest('hex'),`release 必须含同字节的 ${name}`);
  }
  const packedObserver=await import(pathToFileURL(path.join(release,'continuable-observer.mjs')).href+'?packed=1');
  const packedInput=await import(pathToFileURL(path.join(release,'framework-input.mjs')).href+'?packed=1');
  const sourceInput=await import(pathToFileURL(path.join(dir,'framework-input.mjs')).href+'?source=1');
  assert.equal(packedInput.projectRoot,root,'release 里的 projectRoot 要解析到仓库根，不是 releases 目录');
  assert.equal(packedInput.projectRoot,sourceInput.projectRoot);
  assert.equal(packedInput.guidance,sourceInput.guidance,'release 的 guidance 必须是本轮新值，不是宿主缓存的旧值');
  const agent={session:{header:{cwd:root},snapshotEvents:()=>[]}};
  const input=JSON.parse(packedObserver.observerInput(agent,{id:'fixture',revision:1,objective:'[观察者] 打包回归'},{kind:'goal',goalId:'fixture',revision:1,round:1},[],{contextChars:24000}));
  assert.equal(input.frameworkExpectations.status,'ready','release 副本必须能按仓库根读到材料');
  assert.equal(input.frameworkExpectations.materials.length,5);
  assert.equal(input.frameworkExpectations.guidance,packedInput.guidance);
  assert.match(input.frameworkExpectations.guidance,/条件已满足时执行已授权实验/,'guidance 不能是旧值');
});
test('兼容 install 源入口：仓库根与发行落点保持一致，回执哈希对应真实配置',async()=>{
  const installDir=path.join(root,'install/dsh-goal-observer');
  await fs.mkdir(installDir,{recursive:true});
  for(const name of ['install-continuable.mjs',...modules])await fs.copyFile(path.join(dir,name),path.join(installDir,name));
  const fixture=await makeFixture(upgradeFixture);
  const applied=await runInstaller(fixture,['--apply'],path.join(installDir,'install-continuable.mjs'));
  assert.equal(applied.ok,true,applied.stderr);
  await assertInstallRecord(applied,fixture,upgradeFixture);
  const after=await fs.readFile(fixture.ymlPath,'utf8');
  assert.ok(after.includes('name: '+quote(path.join(expectedRelease,'continuable-observer.mjs'))));
});
