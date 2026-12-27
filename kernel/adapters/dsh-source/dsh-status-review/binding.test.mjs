// GENERATED-BY: session-<redacted> (2026-11-21)
// LAST-EDIT: session-<redacted>（2026-11-21 11:05 +08:00）。绑定隔离与增量审阅修复。
// PURPOSE: 精确会话绑定与代际查询的真实SQLite回归。
// ORIGIN: topics.py 模式。
// CUMULATIVE-DELTA: 初版。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { boundTopics } from './binding.mjs';
async function fixture(){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'status-binding-'));
 const filename=path.join(root,'AutoDL实验/框架/state/topics.sqlite');await fs.mkdir(path.dirname(filename),{recursive:true});
 const db=new DatabaseSync(filename);db.exec(`CREATE TABLE topics(id TEXT,status TEXT,generation INTEGER,leader_session_id TEXT,leader_generation INTEGER);
 CREATE TABLE topic_sessions(topic_id TEXT,session_id TEXT,generation INTEGER,status TEXT,ended_at TEXT);
 INSERT INTO topics VALUES('a','active',2,'session-owner',2);
 INSERT INTO topic_sessions VALUES('a','owner',2,'open',NULL);`);db.close();return{root,filename};
}
test('精确ID及session前缀等价，前缀相似会话不命中',async()=>{
 const {root}=await fixture();assert.equal(boundTopics(root,'owner')[0].id,'a');assert.equal(boundTopics(root,'session-owner')[0].generation,2);
 for(const id of ['owne','owner2','other',''])assert.deepEqual(boundTopics(root,id),[]);
});
test('代际不一致、任期关闭、已交接和已完成不算绑定',async()=>{
 for(const sql of ["UPDATE topics SET generation=3","UPDATE topic_sessions SET status='handed_off'","UPDATE topic_sessions SET ended_at='now'","UPDATE topics SET status='completed'","UPDATE topics SET leader_session_id='other'"]){
 const {root,filename}=await fixture();const db=new DatabaseSync(filename);db.exec(sql);db.close();assert.deepEqual(boundTopics(root,'owner'),[]);
 }
});
test('缺库不创建文件，损坏库不猜测绑定',async()=>{
 const {root,filename}=await fixture();const missing=path.join(root,'missing');await fs.mkdir(missing);assert.deepEqual(boundTopics(missing,'owner'),[]);await assert.rejects(fs.access(path.join(missing,'AutoDL实验/框架/state/topics.sqlite')));
 await fs.writeFile(filename,'broken sqlite');assert.throws(()=>boundTopics(root,'owner'));
});
