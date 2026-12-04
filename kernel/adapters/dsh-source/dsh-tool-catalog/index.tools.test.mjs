// GENERATED-BY: session-<UUID> 的框架子会话 (DSH agent, 2026-11-27)
// LAST-EDIT: 同上（首版）
// PURPOSE: 两个登记工具（tool_catalog_gap / tool_catalog_scaffold）的接线夹具 —— 需要 defineTool 可用，
//          所以单独一个测试文件（node --test 每个文件独立进程，避开 index.js 的 defineTool 模块级缓存）。
// ORIGIN: none（从 index.wiring.test.mjs 拆出来）
// CUMULATIVE-DELTA: 首版。覆盖：缺口结果先给复用路线、adopt 不覆盖不新建、new 遇同名拒并指向 adopt。
//   断言用假 profile（node_modules 里只导出 defineTool），登记用最小桩 python 文件，不碰真实登记表、不连远端。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { apply } from './index.js'

async function makeRoot() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tool-catalog-tools-'))
  await fs.mkdir(path.join(dir, 'temp'), { recursive: true })
  await fs.mkdir(path.join(dir, 'AutoDL实验/框架/contracts'), { recursive: true })
  await fs.mkdir(path.join(dir, 'AutoDL实验/tool'), { recursive: true })
  await fs.writeFile(
    path.join(dir, 'AutoDL实验/框架/contracts/tool_registry.json'),
    JSON.stringify({ version: 1, tools: [{ id: 'half-made', capability: 'power_on', status: 'experimental' }] }, null, 2),
  )
  return dir
}

async function makeProfile(root) {
  const dir = path.join(root, 'profile')
  const pkgDir = path.join(dir, 'node_modules/@deepseek-ai/dsh-tools')
  await fs.mkdir(pkgDir, { recursive: true })
  await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'fixture-profile', version: '0.0.0' }))
  await fs.writeFile(
    path.join(pkgDir, 'package.json'),
    JSON.stringify({ name: '@deepseek-ai/dsh-tools', version: '0.0.0', type: 'module', main: 'index.mjs' }),
  )
  await fs.writeFile(path.join(pkgDir, 'index.mjs'), 'export const defineTool = (definition) => definition\n')
  return dir
}

/**
 * 宿主 schema 契约（round13 实装错误）：parameters.<name>.required 出现时必须是 true；
 * `required:false` 会让 register 报 unsupported JSON schema。夹具照此校验。
 */
function assertHostToolSchema(tool) {
  for (const [name, prop] of Object.entries(tool?.parameters ?? {})) {
    if (prop && Object.prototype.hasOwnProperty.call(prop, 'required') && prop.required !== true) {
      throw new Error(`unsupported JSON schema: parameters.${name}.required must be true when present`)
    }
  }
}

function harness({ cwd, root, failTools = false }) {
  const handlers = new Map()
  const sections = []
  const guards = []
  const tools = []
  const steers = []
  const agent = {
    session: { id: 'session-fixture', header: { cwd } },
    steer(message) {
      steers.push(message)
    },
    ctx: {
      inject(_services, callback) {
        callback({
          systemPrompt: { section: (section) => sections.push(section) },
          tools: {
            guard: (fn) => {
              guards.push(fn)
              return () => {
                const at = guards.indexOf(fn)
                if (at >= 0) guards.splice(at, 1)
              }
            },
            register: (tool) => {
              if (failTools) throw new Error(`tool "${tool.name}" is already registered (fixture)`)
              assertHostToolSchema(tool)
              tools.push(tool)
              return () => {
                const at = tools.indexOf(tool)
                if (at >= 0) tools.splice(at, 1)
              }
            },
          },
        })
        return { dispose() {} }
      },
    },
  }
  const ctx = {
    on(event, handler) {
      const list = handlers.get(event) ?? []
      list.push(handler)
      handlers.set(event, list)
    },
    get() {
      return undefined
    },
    agents: { list: () => [agent], roots: () => [agent] },
    effect() {},
  }
  return { ctx, agent, handlers, sections, guards, tools, steers, assertHostToolSchema }
}

async function boot() {
  const root = await makeRoot()
  const profileDir = await makeProfile(root)
  const h = harness({ cwd: root, root })
  apply(h.ctx, { projectRoot: root, profileDir })
  await new Promise((resolve) => setTimeout(resolve, 150))
  return { root, profileDir, ...h }
}

function toolByName(tools, name) {
  const tool = tools.find((candidate) => candidate?.name === name)
  assert.ok(tool, `没注册工具 ${name}`)
  return tool
}

test('依赖可用：两个工具都注册上（否则下面三条没意义）', async () => {
  const { tools, root } = await boot()
  assert.deepEqual(
    tools.map((tool) => tool.name).sort(),
    ['tool_catalog_gap', 'tool_catalog_scaffold'],
  )
  await fs.rm(root, { recursive: true, force: true })
})

test('缺口结果：先给复用已有脚本的路线，并带语义验收提示', async () => {
  const { tools, root } = await boot()
  const gap = toolByName(tools, 'tool_catalog_gap')
  const report = JSON.parse(await gap.execute({ capability: 'power_on' }))
  assert.equal(report.capability, 'power_on')
  assert.equal(report.gap, true)
  assert.match(report.next[0], /register --path/)
  assert.ok(report.next.some((line) => /scaffold/.test(line)))
  assert.equal(report.acceptance_hints.length, 3)
  await fs.rm(root, { recursive: true, force: true })
})

test('scaffold adopt：只登记已有脚本，不覆盖、不新建同名文件', async () => {
  const { tools, root } = await boot()
  const legacyRel = 'AutoDL实验/tool/legacy_collect.py'
  const legacyAbs = path.join(root, legacyRel)
  const legacyBody = '# 旧脚本：只做取回\nVALUE = 1\n'
  await fs.writeFile(legacyAbs, legacyBody)
  // 登记用的最小桩：只回一个成功的 JSON，不碰真实登记表。
  await fs.writeFile(
    path.join(root, 'AutoDL实验/tool/tool_registry.py'),
    'import json\nprint(json.dumps({"ok": True, "tool": {"id": "legacy-collect"}}, ensure_ascii=False))\n',
  )
  const scaffold = toolByName(tools, 'tool_catalog_scaffold')
  const result = JSON.parse(
    await scaffold.execute({
      id: 'legacy-collect',
      capability: 'remote_execute',
      purpose: '复用旧脚本取回产物',
      mode: 'adopt',
      source: legacyRel,
    }),
  )
  assert.equal(result.mode, 'adopt')
  assert.equal(result.status, 'experimental')
  assert.equal(result.registered, true)
  assert.equal(result.wroteFiles, false)
  assert.deepEqual(result.files, [])
  assert.match(result.registerArgs, /--path AutoDL实验\/tool\/legacy_collect\.py/)
  assert.equal(await fs.readFile(legacyAbs, 'utf8'), legacyBody, 'adopt 不许改原脚本一个字节')
  assert.equal(existsSync(path.join(root, 'AutoDL实验/tool/legacy-collect.py')), false, '不许新建同名 adapter')
  assert.equal(existsSync(path.join(root, 'AutoDL实验/tool/test_legacy-collect.py')), false, '不许新建夹具')
  await fs.rm(root, { recursive: true, force: true })
})

test('scaffold new 遇到同名文件：拒绝覆盖并指向 adopt', async () => {
  const { tools, root } = await boot()
  const adapterAbs = path.join(root, 'AutoDL实验/tool/taken-name.py')
  await fs.writeFile(adapterAbs, '# 先手写的实现\n')
  const scaffold = toolByName(tools, 'tool_catalog_scaffold')
  await assert.rejects(
    scaffold.execute({ id: 'taken-name', capability: 'power_on', purpose: 'x', mode: 'new' }),
    /拒绝覆盖[\s\S]*adopt/,
  )
  assert.equal(await fs.readFile(adapterAbs, 'utf8'), '# 先手写的实现\n', '没被覆盖')
  await fs.rm(root, { recursive: true, force: true })
})

test('adopt 缺 source / new 多给 source：参数互斥要报错', async () => {
  const { tools, root } = await boot()
  const scaffold = toolByName(tools, 'tool_catalog_scaffold')
  await assert.rejects(scaffold.execute({ id: 'needs-source', capability: 'power_on', purpose: 'x', mode: 'adopt' }), /必须给 source/)
  await assert.rejects(
    scaffold.execute({ id: 'no-source', capability: 'power_on', purpose: 'x', mode: 'new', source: 'AutoDL实验/tool/x.py' }),
    /不接受 source/,
  )
  await fs.rm(root, { recursive: true, force: true })
})

test('热加载同名工具冲突：守卫仍挂上，冲突只记一笔（不中断 inject 回调）', async () => {
  const root = await makeRoot()
  const profileDir = await makeProfile(root)
  const h = harness({ cwd: root, root, failTools: true })
  apply(h.ctx, { projectRoot: root, profileDir })
  await new Promise((resolve) => setTimeout(resolve, 150))
  assert.equal(h.guards.length, 1, '工具注册失败也必须留下守卫')
  assert.equal(h.tools.length, 0)
  const events = await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/events.jsonl'), 'utf8')
  assert.match(events, /tool-register-failed/)
  // 明确证据：不是「没加载」，而是同名注册被拒
  assert.match(events, /already registered/)
  await fs.rm(root, { recursive: true, force: true })
})

test('boot 写 loaded.json：无 failed 且 registrations 反映真实注册（P1 作用域修复）', async () => {
  const { root } = await boot()
  const loaded = JSON.parse(await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/loaded.json'), 'utf8'))
  assert.equal(loaded.failed, undefined, 'loaded.json 不能是失败态（regs 越界会 ReferenceError）')
  assert.equal(loaded.version, '0.2.5')
  assert.equal(loaded.registrations.sessions, 1)
  assert.equal(loaded.registrations.guards, 1)
  assert.equal(loaded.registrations.tools, 2)
  const events = await fs.readFile(path.join(root, 'temp/tool_catalog_plugin/events.jsonl'), 'utf8')
  assert.doesNotMatch(events, /plugin-boot-failed/)
  assert.match(events, /plugin-ready/)
  await fs.rm(root, { recursive: true, force: true })
})

test('宿主 schema 契约：可选 mode/source 不得出现 required:false；required 只能 true', async () => {
  const { tools, root, assertHostToolSchema } = await boot()
  const scaffold = tools.find((tool) => tool.name === 'tool_catalog_scaffold')
  const gap = tools.find((tool) => tool.name === 'tool_catalog_gap')
  for (const optional of ['mode', 'source']) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(scaffold.parameters[optional], 'required'),
      false,
      `${optional} 是可选参数，不能写 required（宿主只接受 true）`,
    )
  }
  for (const required of ['id', 'capability', 'purpose']) {
    assert.equal(scaffold.parameters[required].required, true, `${required} 必须 required:true`)
  }
  assert.equal(gap.parameters.capability.required, true)
  // 夹具体现宿主真实规则：required:false 必须被拒（防止「全绿但实际 register 全失败」）
  assert.throws(
    () => assertHostToolSchema({ parameters: { mode: { type: 'string', required: false } } }),
    /required must be true when present/,
  )
  await fs.rm(root, { recursive: true, force: true })
})

