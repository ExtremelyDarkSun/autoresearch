// GENERATED-BY: DSH agent, 2026-12-12
// PURPOSE: UTF-8 边界真实 Buffer 分块的定点正反测试；假进程，无网络。
import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createQuestionNotifier } from './question-notifier.mjs'

function receipt(messageId) {
  return Buffer.from(JSON.stringify({mode:'commit',sent:true,returncode:0,stdout:JSON.stringify({ok:true,data:{message_id:messageId}})}),'utf8')
}
function sendChunks(chunks) {
  let spawns=0
  const send=createQuestionNotifier({command:[process.execPath],spawn:()=>{
    spawns++
    const child=new EventEmitter()
    child.stdout=new EventEmitter()
    child.stderr=new EventEmitter()
    child.unref=()=>{}
    queueMicrotask(()=>{
      for(const chunk of chunks) child.stdout.emit('data',chunk)
      child.emit('close',0)
    })
    return child
  }})
  return send({text:'完整问题'}).then(result=>({result,spawns}))
}
test('无效 UTF-8 不能替换字符后当成成功回执',async()=>{
  const raw=receipt('om_MARKER')
  const marker=raw.indexOf(Buffer.from('MARKER'))
  const invalid=Buffer.concat([raw.subarray(0,marker),Buffer.from([0xff]),raw.subarray(marker+6)])
  for(const chunks of [[invalid],bytes(invalid)]) {
    const {result}=await sendChunks(chunks)
    assert.equal(result.ok,false)
    assert.equal(result.code,'QUESTION_RECEIPT_INVALID')
  }
})
const bytes=buffer=>Array.from(buffer,byte=>Buffer.from([byte]))
test('完整 Unicode 回执逐字节分块仍原样保留 message_id',async()=>{
  const id='om_中文🙂'
  const {result,spawns}=await sendChunks(bytes(receipt(id)))
  assert.equal(spawns,1)
  assert.equal(result.ok,true)
  assert.equal(result.messageId,id)
})
test('恰好 64 KiB 原始字节的 Unicode 分块回执不得误判溢出',async()=>{
  const id='om_中文🙂'
  const raw=receipt(id)
  const chunks=[Buffer.alloc(65536-raw.length,32),...bytes(raw)]
  const {result}=await sendChunks(chunks)
  assert.equal(result.ok,true,JSON.stringify(result))
  assert.equal(result.messageId,id)
})
test('超过 64 KiB 原始字节仍拒绝，不认可完整 JSON 前缀',async()=>{
  const raw=receipt('om_中文🙂')
  const {result}=await sendChunks([Buffer.alloc(65537-raw.length,32),...bytes(raw)])
  assert.equal(result.ok,false)
  assert.equal(result.code,'QUESTION_OUTPUT_OVERFLOW')
})
