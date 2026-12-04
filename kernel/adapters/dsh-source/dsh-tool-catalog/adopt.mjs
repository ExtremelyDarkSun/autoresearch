// GENERATED-BY: session-<UUID> 的框架子会话（DSH agent, 2026-11-27）
// LAST-EDIT: 同上（round2：失败闭合 + realpath 核真实仓库内 + 拒符号链接/外部 junction）
// PURPOSE: tool_catalog_scaffold 的 adopt 模式 —— 只登记仓库内已有脚本，不写、不覆盖任何文件；新建骨架仍是默认的 new 模式。
// ORIGIN: none（起因见 REQUESTS.md R402 与用户 2026-11-27 口述：旧脚本已存在时被 scaffold 引向改名/重写）
// CUMULATIVE-DELTA: 首版。校验 source 在仓库内、是存在的 .py；调 tool_registry.py register --path 登记成 experimental；
//   登记前后各算一次源文件 sha256，字节有变即报错（证明 adopt 没动原脚本）。不 verify、不改 plan。
// 2026-11-27 round2（主复核意见 1）：① 词法检查之外，用 realpath 核真实路径在仓库内，逐段拒绝符号链接/目录联接（junction）；
//   ② 登记期间源字节变化 ⇒ **失败闭合**（ok=false / status=source-changed）：登记即使成功也仍只是 experimental、
//      只对旧字节成立，必须用新字节重新登记/复核后才可 verify。
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { ACCEPTANCE_HINTS, registerCommandArgs, routeHint } from './catalog-core.mjs'

const execFileAsync = promisify(execFile)

const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

/** realpath，取不到就退回 resolve（只用于比较，不用于放行）。 */
function realOrResolve(target) {
  try {
    return fs.realpathSync(target)
  } catch {
    return path.resolve(target)
  }
}

/** targetReal 是否在 rootReal 之内（两者都应是 realpath 结果）。 */
function insideRealRoot(rootReal, targetReal) {
  const rel = path.relative(rootReal, targetReal)
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

/**
 * 校验 adopt 的 source。返回 `{ ok, sourceRel, realRel, problems }`；不写任何文件。
 *
 * 判据（任一条不满足即拒）：
 *   ① 仓库内相对路径、不是词法越界；② 是存在的普通 `.py` 文件；
 *   ③ 从仓库根到该文件的**每一段路径都不是符号链接/目录联接**（Windows junction 的 lstat 也是 symlink）；
 *   ④ `realpath(文件)` 落在 `realpath(仓库根)` 之内（防外部 junction 绕过词法检查）。
 *
 * @param {string} root - 项目根绝对路径。
 * @param {string} source - 仓库内相对路径（也接受带反斜杠的写法）。
 */
export function validateAdoptSource(root, source) {
  const reject = (problems) => ({ ok: false, sourceRel: '', realRel: '', problems })
  if (typeof source !== 'string' || source.trim() === '') {
    return reject(['adopt 需要 source=<仓库内已有脚本的相对路径>，例如 AutoDL实验/tool/collect_run.py。'])
  }
  const abs = path.resolve(root, source)
  const rel = path.relative(root, abs)
  if (rel === '' || path.isAbsolute(rel) || rel.startsWith('..')) {
    return reject([`source 必须在项目根之内（词法检查）：${source}`])
  }
  const sourceRel = rel.replaceAll('\\', '/')
  const problems = []
  if (!sourceRel.endsWith('.py')) problems.push(`source 必须是 .py 脚本：${sourceRel}`)
  if (!fs.existsSync(abs)) problems.push(`source 不存在：${sourceRel}`)
  else if (!fs.lstatSync(abs).isFile()) problems.push(`source 不是普通文件（链接/目录都不行）：${sourceRel}`)
  if (problems.length > 0) return reject(problems)

  // 逐段拒绝符号链接 / 目录联接（junction 在 Node 的 lstat 里也是 isSymbolicLink()）。
  const linked = []
  let walk = path.resolve(root)
  for (const segment of sourceRel.split('/')) {
    walk = path.join(walk, segment)
    let stat
    try {
      stat = fs.lstatSync(walk)
    } catch (error) {
      return reject([`路径段不可读：${sourceRel}（${error?.code ?? '未知错误'}）`])
    }
    if (stat.isSymbolicLink()) linked.push(segment)
  }
  if (linked.length > 0) {
    return reject([
      `source 路径含符号链接/目录联接（${linked.join('、')}）：adopt 只接受仓库内真实文件，` +
        '链接可能指到仓库外或别的版本，登记它会绑错字节。',
    ])
  }

  // realpath 复核：词法在仓库内、真实路径也必须在内（防外部 junction / 挂载点）。
  const rootReal = realOrResolve(root)
  let real
  try {
    real = fs.realpathSync(abs)
  } catch (error) {
    return reject([`source 的真实路径解析失败：${sourceRel}（${error?.code ?? '未知错误'}）`])
  }
  if (!insideRealRoot(rootReal, real)) {
    return reject([`source 的真实路径在仓库外（可能是外部目录联接）：${sourceRel} → ${real}`])
  }
  return { ok: true, sourceRel, realRel: path.relative(rootReal, real).replaceAll('\\', '/'), problems: [] }
}

/**
 * 把仓库内已有脚本登记成 `experimental`。**只调 tool_registry.py register**：
 * 不写骨架、不写夹具、不覆盖同名文件，因此「先手写了实现」也能直接走这条。
 *
 * 失败闭合：登记前后源字节不一致 ⇒ `ok=false` / `status='source-changed'`，并在 `problems` 里说明
 * 「登记（即使成功）仍是 experimental、只对旧字节成立」。
 *
 * @param {object} args
 * @param {string} args.root - 项目根。
 * @param {string} args.id - 工具 id。
 * @param {string} args.capability - tool_exec.CAPABILITIES 之一。
 * @param {string} args.purpose - 一句话用途。
 * @param {string} args.source - 仓库内已有脚本相对路径。
 * @param {(argv: string[]) => Promise<{code: number, output: string}>} [args.runRegister] - 夹具可换掉真实子进程。
 */
export async function adoptExistingTool({ root, id, capability, purpose, source, runRegister } = {}) {
  const checked = validateAdoptSource(root, source)
  if (!checked.ok) {
    return {
      ok: false,
      mode: 'adopt',
      id,
      capability,
      status: 'source-rejected',
      problems: checked.problems,
      files: [],
      wroteFiles: false,
      acceptance_hints: [...ACCEPTANCE_HINTS],
    }
  }
  const abs = path.resolve(root, checked.sourceRel)
  const before = sha256(abs)
  const argv = registerCommandArgs({ id, source: checked.sourceRel, purpose, capability })
  const runner =
    typeof runRegister === 'function'
      ? runRegister
      : async (args) => {
          try {
            const { stdout, stderr } = await execFileAsync(process.env.PYTHON ?? 'python', args, {
              cwd: root,
              timeout: 120000,
              windowsHide: true,
            })
            return { code: 0, output: String(stdout ?? '') + String(stderr ?? '') }
          } catch (error) {
            return { code: error?.code ?? 1, output: String(error?.stdout ?? '') + String(error?.stderr ?? error?.message ?? error) }
          }
        }
  const result = await runner(argv)
  const registered = result.code === 0 && /"ok":\s*true/.test(result.output ?? '')
  let after
  try {
    after = sha256(abs)
  } catch {
    after = null
  }
  const base = {
    mode: 'adopt',
    id,
    capability,
    source: checked.sourceRel,
    sourceReal: checked.realRel,
    sourceSha256: before,
    fixture: 'skipped',
    registered,
    registerArgs: ['python'].concat(argv).join(' '),
    registerOutput: String(result.output ?? '').slice(-2000),
    files: [],
    wroteFiles: false,
    acceptance_hints: [...ACCEPTANCE_HINTS],
  }
  if (after === null || after !== before) {
    // 失败闭合：登记期间源字节变了（或被删/不可读）⇒ 这次登记不能当成功。
    return {
      ...base,
      ok: false,
      status: 'source-changed',
      sourceSha256After: after,
      sourceUnchanged: false,
      problems: [
        `登记期间源脚本字节发生变化（${before.slice(0, 12)}… → ${after === null ? '不可读' : String(after).slice(0, 12) + '…'}）：` +
          'adopt 的结论只对登记时读到的字节成立，没覆盖新版本。',
        '这次登记（若有）仍是 experimental、只绑旧字节：必须用当前字节重新登记/复核，再 verify。',
      ],
      note: '失败闭合：不写脚本、不删登记；先把文件稳定下来再重跑 adopt。',
      next: [
        '确认源脚本不再被改写（没有别的进程/会话在写它）后，重跑 adopt。',
        '重跑前可用 tool_registry.py list / check --id <id> 看这次登记留下了什么。',
        'verify 必须有真机证据；登记≠已验证。',
      ],
    }
  }
  return {
    ...base,
    ok: registered,
    status: registered ? 'experimental' : 'registered-failed',
    sourceSha256After: after,
    sourceUnchanged: true,
    next: [
      'adopt 只登记，不 verify：要用于高风险动作，须有真机证据后跑 tool_registry.py verify --id <id> --evidence <文件> --scope "<范围>"。',
      '之后把动作写进计划 research.implementation.tool_actions（需过方案审计 M7），再用 tool_exec 执行。',
      routeHint(capability ?? '<能力>'),
      '若登记失败（同 ID 已存在 / 该路径已被别的 id 登记），先 tool_registry.py list 看现有条目，不要改名重写脚本。',
    ],
  }
}
