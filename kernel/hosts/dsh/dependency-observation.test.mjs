// GENERATED-BY: independent maintenance
// LAST-EDIT: 2026-12-17 查询本地模块图及缓存边界。此前：2026-12-17
// PURPOSE: Catch dependency-only drift without a model, SDK, database, or original workspace.
// ORIGIN: dependency-observation.mjs
// CUMULATIVE-DELTA: 区分加载、解析和缓存命中。此前：Check cached exports, on-disk edits, missing evidence and hook disposal.
import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

test('a cached dependency is not the disk file',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ar-esm-'))
  const leaf='plugins/plan-author/prompt.mjs'
  const dep=path.join(dir,leaf)
  const source=path.join(dir,'dependency-observation.mjs')
  await fs.mkdir(path.dirname(dep),{recursive:true})
  await fs.copyFile(new URL('./dependency-observation.mjs',import.meta.url),source)
  await fs.writeFile(dep,'export const revision=1')
  const {captureDependencyLoads,observeDependencies}=await import(pathToFileURL(source))
  const observe=()=>observeDependencies().modules[leaf]
  assert.equal(observe().state,'unknown')
  const stop=captureDependencyLoads()
  try {
    const loaded=await import(pathToFileURL(dep))
    assert.equal(loaded.revision,1)
    const first=observe()
    assert.equal(first.state,'match')
    await fs.writeFile(dep,'export const revision=2')
    assert.equal((await import(pathToFileURL(dep))).revision,1)
    const changed=observe()
    assert.equal(changed.loader_source_sha256,first.loader_source_sha256)
    assert.notEqual(changed.disk_sha256,first.disk_sha256)
    assert.equal(changed.state,'drift')
    assert.equal(observeDependencies().complete,false)
  } finally {stop()}
  assert.equal(observe().state,'unknown')
  assert.equal(observe().loader_source_sha256,null)
})

test('cache keys, unlisted imports and preloaded source stay distinct',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ar-cache-'))
  const shell='hosts/dsh/plugins/workspace-host/index.mjs'
  const leaf='hosts/dsh/plugins/workspace-host/switches.mjs'
  const keyed=leaf+'?v=2'
  const source=path.join(dir,'hosts/dsh/dependency-observation.mjs')
  await fs.mkdir(path.dirname(path.join(dir,shell)),{recursive:true})
  await fs.copyFile(new URL('./dependency-observation.mjs',import.meta.url),source)
  await fs.writeFile(path.join(dir,'hosts/dsh/dependency-coverage.json'),JSON.stringify([shell,leaf,keyed]))
  await fs.writeFile(path.join(dir,leaf),'export const revision=1')
  await fs.writeFile(path.join(dir,shell),`import './switches.mjs'; import './switches.mjs?v=2'; import './extra.mjs'`)
  await fs.writeFile(path.join(dir,'hosts/dsh/plugins/workspace-host/extra.mjs'),'export const v=0')
  const {captureDependencyLoads,observeCoverage}=await import(pathToFileURL(source))
  await import(pathToFileURL(path.join(dir,leaf)))
  const stop=captureDependencyLoads()
  try {
    await import(pathToFileURL(path.join(dir,shell)))
    const current=observeCoverage()
    assert.equal(current.unlisted,1)
    assert.equal(current.modules[leaf].state,'unknown')
    assert.equal(current.modules[keyed].state,'match')
    await fs.writeFile(path.join(dir,leaf),'export const revision=3')
    assert.equal(observeCoverage().modules[keyed].state,'drift')
    assert.equal(observeCoverage().modules[leaf].state,'unknown')
  } finally {stop()}
  assert.equal(observeCoverage().active,false)
  assert.deepEqual(observeCoverage().edges,[])
})
