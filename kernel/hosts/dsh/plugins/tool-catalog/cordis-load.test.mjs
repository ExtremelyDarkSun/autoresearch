// GENERATED-BY: r106 command-guard（DSH agent，2026-12-10）
// PURPOSE: 只用真实 @deepseek-ai/cordis 做「插件协议加载」验证：`inject=['tools']` 的属性访问不被拒、
//          `ctx.plugin(plugin, {enabled:true})` 真的挂上一个公开 tools.guard、dispose 后释放。
// ⛔ 这不是真实 Host 运行验证：fake tools 服务、fake 事件；不接真实 DSH、不读 session 库、不联网、不执行任何示例命令。
// ORIGIN: kernel/adapters/dsh-source/dsh-work-round/cordis-load.test.mjs 的加载形状（真实 Cordis + 假服务）
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** 找本机真实 Cordis；找不到返回 null（夹具随环境跳过，不联网安装）。 */
async function loadCordis() {
  const candidates = [
    process.env.CORDIS_MODULE,
    path.join(process.env.USERPROFILE ?? '', '.dsh/profiles/node_modules/@deepseek-ai/cordis/lib/index.js'),
  ].filter((value) => typeof value === 'string' && value !== '')
  for (const candidate of candidates) {
    try {
      const module = await import(pathToFileURL(candidate).href)
      if (typeof module.Context === 'function') return module
    } catch {
      /* 继续试下一个候选 */
    }
  }
  return null
}

test('真实 Cordis 仅加载验证：挂一个 tools.guard，dispose 后释放（真实 Host 运行仍未验）', async (t) => {
  const cordis = await loadCordis()
  if (!cordis) {
    t.skip('本机没有真实 @deepseek-ai/cordis（CORDIS_MODULE / ~/.dsh/profiles 都没有）')
    return
  }
  const plugin = await import('./index.js')
  const guards = []
  const ctx = new cordis.Context()
  ctx.provide('tools', {
    guard(fn) {
      guards.push(fn)
      return () => {
        const at = guards.indexOf(fn)
        if (at >= 0) guards.splice(at, 1)
      }
    },
  })
  const fiber = ctx.plugin(plugin, { enabled: true })
  for (let index = 0; index < 100 && guards.length === 0; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.equal(guards.length, 1, '真实 Cordis 下 ctx.plugin + inject=[tools] 必须挂上 guard')
  assert.equal(typeof guards[0]({ name: 'pwsh', arguments: { command: 'ssh root@host' } }), 'string')
  assert.equal(guards[0]({ name: 'read', arguments: { file_path: 'x' } }), undefined)
  await fiber.dispose()
  for (let index = 0; index < 50 && guards.length > 0; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.equal(guards.length, 0, '插件 dispose 后 guard 必须释放（ctx.effect）')
})
