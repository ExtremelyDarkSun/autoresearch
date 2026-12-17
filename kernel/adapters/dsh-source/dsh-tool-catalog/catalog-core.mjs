// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-26 19:12 +08:00)
// LAST-EDIT: 2026-12-15，catalog 维护（DSH agent）
// PURPOSE: dsh-tool-catalog 的判定核心 —— 命令分类与判定、缺口计算（含只读磁盘核验）、复用/新建两条路线的文案、适配器骨架内容、台账行、轮末提示文案与登记参数。
// ORIGIN: none（对应 install/dsh-tool-catalog/DESIGN.md）
// CUMULATIVE-DELTA: 2026-12-15（catalog）：① 新增 isRoutineUnknownCommand，供 index.js 的轮末 unknown 计数豁免（纯判定，不改 classify/放行/ledger）；② turnReminderText 只在确认高风险（direct-power-on/direct-remote/topic-launch-script）时附完整登记/验收说明，unknown 与格式拒绝只给简短准确提示；③ 缺失/未识别类别不再冒充高风险或格式，已知混合分类分别计数；④ 结构/入口用法类拒绝（composite-entry/composite-substitution/script-block/redirect-unprovable）归格式拒绝，不当确认高风险。
// 2026-11-27：① 出口与缺口文案改成「先复用已有脚本（register --path / adopt），确实没有实现才 scaffold 新建」，两条路线都写明不绕过 verify 与受控入口；② 新增 local-script 类别 —— 仓库内 tool/ 与 temp/ 的本地脚本（未带启动/上传/执行口令、且不是框架已知入口）不再计成 unknown，轮末不按「没走受控入口」提醒；③ unknown 的提醒文案改成「需人工判断」，不暗示高风险；④ 新增 ACCEPTANCE_HINTS（启动≠训练成功 / 登记≠已验证 / 输出不足先取证）并放进两个工具结果与轮末提示；⑤ 新增 registerCommandArgs / resolveScaffoldMode / turnReminderText 三个纯函数供 index.js 与夹具共用。判定权限一格未放宽：ssh/paramiko、平台开机、专题自写启动脚本仍拒绝。
// round4（同日，主复核）：gapReport 不再把「登记 status=verified」当可用 —— 给 root 时只读核当前路径/sha256/证据文件，字节变了就 gap=true 并给 `tool_registry.py check --id`；新增 currentEntryState / registryCheckCommand。为了让 core 做这一条只读核验，本文件开始持有 fs/crypto（只读，不写、不执行目标脚本）。
// round8（2026-11-27，2c 验收 P1）：受控/前置/评测只认「实际被执行的 python 脚本」（executedScriptOf），
//   不再凭 payload 里出现的文件名放行；非已知入口先跑硬拒绝，已知入口跳过 payload 的危险词（`tool_exec --action power_on` 仍 controlled）。
//   前置重定向（`&> out.txt ssh root@host`）先剥重定向片段再看命令，剥不干净就 `redirect-unprovable` 拒绝；
//   gap 的登记 sha 比较前 toLowerCase（与 registry 同口径）。边界不变：不做完整 shell parser，unknown 仍不宣称安全。
// round9（2026-11-27，2c round8 P1）：PowerShell 脚本块 `{…}` quote-aware 提取，块内出现 ssh/power_on/启动词、
//   嵌套块/圆括号/命令替换/解释器 → 拒；纯过滤叶子（`$_.CPU -gt 1`、`$_.Name -like "a*"`）与空块放行，
//   其余块 fail-closed；引号里的 `{power_on}`、已知受控脚本的 JSON payload 不误杀。仍未做完整 shell parser。
// round10（2026-11-27，主会话复核）：`executedScriptOf` 不再复用泛搜索 `PY_SCRIPT` —— 首 token（可带 `&`）
//   必须是 python 可执行文件，跳过 python flags 后取第一个脚本参数；`-c`/`-m` 不算 .py 入口，绝不扫 payload；
//   非 python 首 token 只取它自己的 basename。修前红/修后绿见 `temp/.../round10_red/red.log` 与 round10 日志。
// round11（2026-11-27，主会话复核）：KNOWN_ENTRY 补开头 `^`（精确整个 basename），`evil_tool_exec.py` /
//   `evil_launch_preflight.py` 不再冒充已知入口跳过硬拒绝；plain known 字面值保持不变。
// 首版（2026-11-26）：只做判定与模板，不做任何文件或网络副作用。
//
// 判定口径（与 DESIGN.md §3.2 一致）：
//   受控执行 / 启动前置 / 评测启动 / 安全停机 / 只读查看 / 本地脚本 ⇒ 放行
//   直接开机 / 直接远端 / 专题自写启动脚本 ⇒ 拒绝，且必须附「想继续该怎么做」
//   判不了 ⇒ 放行并记为 unknown（避免误伤），由轮末提示补一次；unknown 只表示「判不了」，不表示高风险

import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

/** realpath 后是否仍在 rootReal 内（与 tool_registry._resolve_inside 同口径）。 */
function insideRealRoot(rootReal, targetReal) {
  const rel = path.relative(rootReal, targetReal)
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

/** 会被当成 shell 命令解释的工具名。其它工具（read/write/edit/grep/glob…）一律不看。 */
export const SHELL_TOOLS = new Set(['pwsh', 'bash', 'shell', 'powershell', 'cmd', 'exec', 'run_command'])

/** 只读命令前缀：命中就直接放行，避免「grep power_on 日志」这类被误拦。 */
const READ_ONLY_PREFIX = /^\s*(?:Get-Content|Get-ChildItem|Get-Item|Get-FileHash|Get-Location|Test-Path|Select-String|Select-Object|Measure-Object|Where-Object|Resolve-Path|Split-Path|Join-Path|type|cat|head|tail|less|more|dir|ls|grep|rg|findstr|wc|stat|file|find|Get-Date|Get-Process|Get-Command|python\s+-X\s+utf8\s+-B\s+\S*--help)\b/i

/** 受控入口。 */
const CONTROLLED = /\btool_exec\.py\b/i
const PREFLIGHT = /\blaunch_preflight\.py\b/i
const EVAL_LAUNCH = /\b(?:exp_launch|run_eval)\.py\b/i
const EVAL_SCOPE = /(?:--exp|--exp-id|--topic)\b/i

/** 安全停机（框架 M8：停机不等待登记）。 */
const SAFETY_STOP = /\b(?:power_off|safety-stop|safety-cancel)\b|instance\/power_off|autodl\.ps1["'\s]+power_off/i
const SAFETY_STOP_PROC = /\b(?:Stop-Process|taskkill|\/usr\/bin\/shutdown|shutdown\s+-h)\b/i

/** 三类拒绝目标。注意别把「开机」当裸词 —— 正文里说「没开机」不该触发拦截。 */
const DIRECT_POWER_ON = /\bpower_on\b|instance\/power_on|nocard_on|开机脚本|开机器/i
// 远端只在「命令位置」才算：行首，或 ; & | && || 换行之后。
// 否则「写文档时提一句 ssh」会被误杀（2026-11-26 实测踩到，当场拦了我自己的写文档命令）。
const DIRECT_REMOTE = /(?:^|[;&|\n])\s*(?:ssh|scp|sftp|plink|sshpass)\b|\bparamiko\b/i
const LAUNCH_FLAG = /(?:--machine|--min-on|--min-off|--serve-lora|--power-on|--max-wait-min)\b/i
const PY_SCRIPT = /\bpython(?:\.exe)?\b[^\n]*?([A-Za-z]:[\\/][^\s"']+\.py|[^\s"']+\.py)/i

/** 允许直接跑的仓库内 Python 入口（其余 .py 若带启动参数就算自写启动脚本）。必须匹配**整个 basename**。 */
const KNOWN_ENTRY = /^(?:tool_exec|launch_preflight|exp_launch|run_eval|status_pack|topic_cli|topic_scaffold|tool_registry|plan_audit|autodl_availability|machine_probe|autodl_events|tool_catalog_gap)\.py$/i

// ---------------------------------------------------------------- 本地脚本（只读方向）
// 只认「仓库内 tool/ 或 temp/ 下的 .py」，且命令必须以 python 开头（复合命令一律不算）。
// 目的：本地解码会话、跑统计/判读这类命令不再被计成 unknown —— 它们本来就放行，
// 变的只是「要不要在轮末被暗示成没走受控入口」。判定权限一格没放宽。
const LOCAL_SCRIPT = /^\s*python(?:\.exe)?\s+(?:(?:-X\s+\S+|-B|--\S+)\s+)*"?(?:AutoDL实验[\\/]tool[\\/]|temp[\\/])([^\s"']+\.py)"?/i
//: 这些名字带「会启动东西 / 会写到远端」的语义 ⇒ 不当成本地只读脚本，继续按 unknown 提醒。
const LOCAL_SCRIPT_RISKY_NAME = /(?:^|[_-])(?:run|launch|start|boot|remote|train|eval|submit|push|upload|fetch|collect|kill|power|install|deploy|apply)(?:[_-]|$)/i
//: 命令行里带这些开关就不是纯本地只读。
const LOCAL_SCRIPT_RISKY_FLAG = /(?:--exec(?:ute)?|--apply|--upload|--serve(?:-lora)?|--machine|--min-on|--min-off|--power-on|--max-wait-min|--force)\b/i

/**
 * 识别「仓库内本地脚本」命令。返回 `{ path, basename }` 或 `null`。
 * 只是分类用的线索，不是权限判据 —— 命中的命令本来就在 unknown 里放行。
 * @param {string} command
 */
export function localScriptOf(command) {
  const text = typeof command === 'string' ? command : ''
  if (text.includes('&&') || text.includes('||') || text.includes(';') || text.includes('|')) return null
  if (LOCAL_SCRIPT_RISKY_FLAG.test(text)) return null
  const match = LOCAL_SCRIPT.exec(text)
  if (match === null) return null
  const rel = match[1].replaceAll('\\', '/')
  const basename = rel.slice(rel.lastIndexOf('/') + 1)
  if (KNOWN_ENTRY.test(basename)) return null
  if (LOCAL_SCRIPT_RISKY_NAME.test(basename)) return null
  return { path: rel, basename }
}

/**
 * 语义验收提示：工具结果里必须带的短句，治「把登记当验证、把启动当跑通、缺证据当成功」。
 * 2026-11-27 round2：第一条改成「查产物真的更新/保存 + 回收包核完整性」，不把完成标记当验收。
 * 措辞改动要同步夹具。
 */
export const ACCEPTANCE_HINTS = [
  '启动≠训练成功：进程起来/请求返回不算跑通 —— 要查产物是否真的更新/保存（时间戳、大小；完成标记只当线索），' +
    '回收包要核下载完整性与 sha，能不能加载/可用还要另验。',
  '登记不等于已验证。experimental 或源码漂移默认拒；例外仅限已审冻结的精确动作，' +
    '真人看过完整费用/工具/参数告知并明确批准当前请求的一次性首次验证许可，经 tool_exec 执行一次。' +
    '失败/超时也不自动重试，不自动 verify，不改计划/扩大费用。' +
    'prepare/authorize/status 只本地，不是执行入口；M12 沉默通道未实现，不可替代真人批准。',
  '输出不足就继续取证或修复，别把缺证据当成功；也别说「已验证」而没有留档。',
]

/**
 * 复用 / 新建两条路线。所有拒绝、缺口与轮末提示都复用这一段，避免三处口径漂移。
 * 2026-11-27 round2：示例改成**完整可执行模板**（含必填 `--id`、带引号的路径），
 * 只写「register --path」会被漏掉必填参数。
 * @param {string} capability
 */
export function routeHint(capability = '<能力>') {
  return (
    '补工具优先复用已有脚本：仓库里已有实现就用 register --path 登记它（不改写脚本）。完整模板：' +
    'python -X utf8 -B AutoDL实验/tool/tool_registry.py register --id <工具id> ' +
    '--path "<仓库内脚本>" --purpose "<一句话用途>" --capability ' +
    `${capability}；路径含空格必须加引号，--id/--purpose/--capability 都必填。` +
    'scaffold 的 mode=adopt 就是这条（同样要 --id）。仓库里确实没有实现，才用 tool_catalog_scaffold' +
    '（默认 mode=new）新建骨架。两条路线都只到「试验中」，默认都要 verify，执行仍只能经计划动作 + tool_exec。' +
    '唯一例外：已审冻结的精确动作 + 真人当前请求的一次性首次验证许可，经 tool_exec 执行一次；' +
    '失败/超时不重试、不自动 verify、不改计划/扩大费用。'
  )
}

/** 退出提示：每条拒绝都要能继续往下走。 */
const GUIDANCE = {
  'direct-power-on':
    '直接开机不被允许。正确形态：先 python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp <exp> --print-ssh 过前置，' +
    '再用 python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp <exp> --action <动作id> --execute（动作须写进计划，工具须已验证）。' +
    '若登记表里没有能开机的工具，先调 tool_catalog_gap 看缺口；' + routeHint('power_on'),
  'direct-remote':
    '直接连远端不被允许。远端动作要先写进计划的 research.implementation.tool_actions（tool=remote-shell），' +
    '再经 python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp <exp> --action <动作id> --execute 执行。' +
    '缺口先调 tool_catalog_gap。' + routeHint('remote_execute'),
  'topic-launch-script':
    '专题自写的启动脚本不能直接跑。三条路：① 改用受控入口（launch_preflight → tool_exec）；' +
    '② 脚本已实现该能力 ⇒ 用 register --path 登记（或 tool_catalog_scaffold 的 adopt 模式），不要重写；' +
    '③ 确实没有实现 ⇒ tool_catalog_scaffold 新建骨架。后两条默认都要 verify 才能进计划动作；' +
    '唯一例外是已审冻结的精确动作 + 真人当前请求的一次性首次验证许可（经 tool_exec 执行一次，不自动 verify、失败/超时不重试）。' +
    routeHint('capability 见 tool_catalog_gap'),
  composite:
    '复合命令不能夹带受控入口或非只读子句。受控执行 / 启动前置 / 评测启动 / 安全停机都必须单独一条命令；' +
    '只读管道可以写，但每个 `|` 段都必须是只读白名单里的命令。' +
    '要连续做几件事，就分开调用；高风险动作仍走 launch_preflight → tool_exec（动作写进计划）。',
}

/** 从工具参数里取命令行文本；非 shell 工具或取不到时返回空串。 */
export function commandOf(args) {
  if (typeof args === 'string') return args
  if (args === null || typeof args !== 'object') return ''
  for (const key of ['command', 'cmd', 'script', 'input']) {
    const value = args[key]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return ''
}

/** python 命令里那个 .py 的 basename；取不到返回空串。 */
export function pythonScriptOf(command) {
  const match = PY_SCRIPT.exec(command)
  if (match === null) return ''
  const raw = match[1].replaceAll('\\', '/')
  return raw.slice(raw.lastIndexOf('/') + 1)
}

/** 按子句切分（去空白、去空段）。引号内的 `;` `|` 不切（否则 `-Pattern "ssh|power_on"` 会被误拆）。 */
export function splitClauses(text) {
  const source = String(text ?? '')
  const parts = []
  let buffer = ''
  let quote = null
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (quote !== null) {
      buffer += char
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      buffer += char
      continue
    }
    if (char === '\n' || char === ';') {
      parts.push(buffer)
      buffer = ''
      continue
    }
    if (char === '&' && source[index + 1] === '&') {
      parts.push(buffer)
      buffer = ''
      index += 1
      continue
    }
    if (char === '&') {
      // 重定向不是连接符：`2>&1` / `>&2` / `&>file` / `*>&1` 保留为原文（round7 修 P2-1）。
      const prev = source[index - 1]
      const prev2 = source[index - 2]
      const next = source[index + 1]
      const redirect = prev === '>' || (prev !== undefined && /\d|\*/.test(prev) && prev2 === '>') || next === '>'
      if (redirect) {
        buffer += char
        continue
      }
      // 其余单个 `&` 是 shell 连接符（后台执行 / PowerShell 调用运算符）：当子句分隔。
      parts.push(buffer)
      buffer = ''
      continue
    }
    if (char === '|') {
      if (source[index + 1] === '|') index += 1
      parts.push(buffer)
      buffer = ''
      continue
    }
    buffer += char
  }
  parts.push(buffer)
  return parts.map((part) => part.trim()).filter((part) => part !== '')
}

/** 硬拒绝子句：直接开机 / 直接远端 / 自写启动脚本。命中的子句返回拒绝判定。 */
function hardDenyClause(clause) {
  if (DIRECT_POWER_ON.test(clause)) {
    return { klass: 'direct-power-on', allow: false, why: '直接调平台开机接口 / 开机脚本', message: GUIDANCE['direct-power-on'] }
  }
  if (DIRECT_REMOTE.test(clause)) {
    return { klass: 'direct-remote', allow: false, why: '直接 SSH / SCP / paramiko 连远端', message: GUIDANCE['direct-remote'] }
  }
  const script = pythonScriptOf(clause)
  if (script !== '' && !KNOWN_ENTRY.test(script) && LAUNCH_FLAG.test(clause)) {
    return { klass: 'topic-launch-script', allow: false, why: `自写启动脚本 ${script} 带启动参数`, message: GUIDANCE['topic-launch-script'] }
  }
  return null
}

/**
 * 提取 PowerShell 脚本块 `{…}`（quote-aware；引号内的 `{` 不算，`grep "{power_on}"` 不误判）。
 * 返回 `{ blocks }` 或 `{ unparsable:true }`；嵌套块递归收集，但嵌套本身按「无法证明只读」处理。
 */
export function extractScriptBlocks(text) {
  const blocks = []
  const walk = (source, depth) => {
    let quote = null
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index]
      if (quote !== null) {
        if (char === quote) quote = null
        continue
      }
      if (char === '"' || char === "'") {
        quote = char
        continue
      }
      if (char !== '{') continue
      let cursor = index + 1
      let level = 1
      let innerQuote = null
      for (; cursor < source.length; cursor += 1) {
        const c = source[cursor]
        if (innerQuote !== null) {
          if (c === innerQuote) innerQuote = null
          continue
        }
        if (c === '"' || c === "'") {
          innerQuote = c
          continue
        }
        if (c === '{') level += 1
        else if (c === '}') {
          level -= 1
          if (level === 0) break
        }
      }
      if (level !== 0) return false
      const body = source.slice(index + 1, cursor)
      blocks.push({ body, depth })
      if (!walk(body, depth + 1)) return false
      index = cursor
    }
    return true
  }
  return walk(String(text ?? ''), 0) ? { blocks } : { unparsable: true }
}

/** 纯过滤叶子：属性比较（`$_.CPU -gt 1`）、属性访问（`$_.Name`）、裸字段比较（`Name -like "a*"`）。 */
const SAFE_BLOCK_FILTER =
  /^\s*(?:\$_|\$?[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)*)\s*(?:-(?:eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|notcontains|in|notin)\s+(?:"[^"]*"|'[^']*'|[\w.$*?\[\]-]+))?\s*$/i
const SAFE_BLOCK_JOINER = /^\s*(?:-and|-or)\s*$/i

/** 脚本块体判定：危险动作、嵌套/圆括号/命令替换、解释器 → 拒；纯过滤叶子/空块 → 放行；其余 fail-closed。 */
function scriptBlockBodyDeny(body) {
  const trimmed = body.trim()
  const deny = (why) => ({ klass: 'script-block', allow: false, why, message: GUIDANCE['composite'] })
  if (trimmed === '') return null
  const denied = hardDenyClause(trimmed)
  if (denied !== null) return deny(`脚本块里出现会执行的动作（${denied.why.slice(0, 60)}）`)
  if (/[{}()]/.test(trimmed) || trimmed.includes('$(') || trimmed.includes('`')) {
    return deny('脚本块里有嵌套块/圆括号/命令替换，无法证明只读')
  }
  if (INTERPRETER.test(trimmed)) return deny('脚本块里出现解释器内联执行，无法证明只读')
  const parts = trimmed.replace(/\s+(-and|-or)\s+/gi, ' || ').split(' || ')
  if (parts.every((part) => SAFE_BLOCK_FILTER.test(part.trim()))) {
    return null
  }
  return deny('脚本块内容不是可证明的只读过滤，按 fail-closed 处理')
}

/** 脚本块扫描：只读前缀不能给 `{ … }` 执行体背书；已知受控/前置脚本的 payload 不扫，避免误杀。 */
function scriptBlockDeny(text) {
  if (!text.includes('{')) return null
  const extracted = extractScriptBlocks(text)
  if (extracted.unparsable) {
    return { klass: 'script-block', allow: false, why: '脚本块括号不配平，无法判定', message: GUIDANCE['composite'] }
  }
  for (const block of extracted.blocks) {
    const denied = scriptBlockBodyDeny(block.body)
    if (denied !== null) return denied
  }
  return null
}

/**
 * 命令替换提取：括号配平扫描 `$(`…`)` 与反引号，递归到嵌套。返回 `{ bodies }` 或 `{ unparsable }`。
 * 不追求完整 shell 语法；解析不了就 fail-closed（round7 修 P1）。
 */
export function extractSubstitutions(text) {
  const bodies = []
  const walk = (source) => {
    for (let index = 0; index < source.length; index += 1) {
      if (source[index] === '$' && source[index + 1] === '(') {
        let depth = 1
        let cursor = index + 2
        for (; cursor < source.length; cursor += 1) {
          if (source[cursor] === '(') depth += 1
          else if (source[cursor] === ')') {
            depth -= 1
            if (depth === 0) break
          }
        }
        if (depth !== 0) return false
        const body = source.slice(index + 2, cursor)
        bodies.push(body)
        if (!walk(body)) return false
        index = cursor
        continue
      }
      if (source[index] === '`') {
        const end = source.indexOf('`', index + 1)
        if (end < 0) return false
        const body = source.slice(index + 1, end)
        bodies.push(body)
        if (!walk(body)) return false
        index = end
        continue
      }
    }
    return true
  }
  return walk(String(text ?? '')) ? { bodies } : { unparsable: true }
}

/** 允许出现在替换体里的纯只读叶子（无参数或简单参数、且不含 shell 元字符）。 */
const SAFE_SUBSTITUTION_LEAF = /^(?:Get-Date|Get-Location|Get-Command|pwd|whoami|hostname|date)(?:\s+[^;&|$`()<>]*)?$/i

/** 解释器内联：bash/sh/zsh/pwsh/powershell/cmd/python/node 等（有 `-c`/`-Command`/`/c`/`-e` 或任意参数都按危险处理）。 */
const INTERPRETER = /^\s*(?:bash|sh|zsh|pwsh|powershell|cmd|python[0-9.]*|node)(?:\.exe)?\b/i

/**
 * 命令替换体判据（round7）：
 *   - 任一子句命中硬拒绝 ⇒ composite-substitution；
 *   - 出现解释器内联（哪怕只看得到外层）⇒ 拒绝，不尝试解析代码；
 *   - 括号/反引号不配平 ⇒ 拒绝；
 *   - 只允许确定的白名单叶子（如 `$(Get-Date)`），其余一律 fail-closed。
 * 边界：不宣称能解析任意 shell；这里只把「看得见却证不了只读」的替换体拒掉。
 */
function substitutionDeny(text) {
  if (!text.includes('$(') && !text.includes('`')) return null
  const deny = (why) => ({ klass: 'composite-substitution', allow: false, why, message: GUIDANCE['composite'] })
  const extracted = extractSubstitutions(text)
  if (extracted.unparsable) return deny('命令替换的括号/反引号不配平，按无法解析处理（fail-closed）')
  for (const body of extracted.bodies) {
    const trimmed = body.trim()
    if (trimmed === '') return deny('命令替换体为空，按无法解析处理')
    for (const clause of splitClauses(trimmed)) {
      const denied = hardDenyClause(clause)
      if (denied !== null) {
        return { ...denied, klass: 'composite-substitution', message: GUIDANCE['composite'] }
      }
      if (INTERPRETER.test(clause)) {
        return deny('命令替换里出现解释器内联执行（无法证明只读，fail-closed）')
      }
    }
    if (!SAFE_SUBSTITUTION_LEAF.test(trimmed)) {
      return deny(`命令替换体不是允许的纯只读叶子（fail-closed）：${trimmed.slice(0, 80)}`)
    }
  }
  return null
}

/**
 * 判定一条命令。
 *
 * 2026-11-27 round5（独立复核 P1-1）：先切子句再判。复合命令里
 *   · 任一子句命中直接开机 / 直接远端 / 自写启动脚本 ⇒ 整体拒绝；
 *   · 只有**每个** `|` 段都命中只读白名单，才按 read-only 放行；
 *   · 受控 / 前置 / 评测 / 安全停机只认单子句 —— 拼上别的命令就拒绝，不能靠前缀把整串带走。
 * @param {string} command - 命令行原文。
 * @returns {{klass: string, allow: boolean, why: string, message?: string}} 判定结果；拒绝时 message 带可执行出口。
 */
export function classify(command) {
  const text = typeof command === 'string' ? command : ''
  if (text.trim() === '') return { klass: 'none', allow: true, why: '空命令' }
  // 前置重定向（`&> out.txt ssh root@host`）：先剥掉重定向片段，再看真正被执行的命令。
  // 剥不干净/剩不下命令就不猜，按无法判定拒绝（round8，b16/2c 的既有边界）。
  const unredirected = stripLeadingRedirections(text)
  if (unredirected === null) {
    return { klass: 'redirect-unprovable', allow: false, why: '重定向后面跟着无法解析的命令片段', message: GUIDANCE['composite'] }
  }
  if (unredirected !== text) return classify(unredirected)
  // 命令替换 `$(…)` / 反引号：子句切分看不见替换体里的命令，先单独把替换体喂给硬拒绝判据。
  const substituted = substitutionDeny(text)
  if (substituted !== null) return substituted
  // PowerShell 脚本块 `{…}` 会执行：只读前缀不能给它背书。已知受控/前置脚本的 payload 不扫。
  const blockHost = executedScriptOf(text)
  if (!(blockHost !== '' && KNOWN_ENTRY.test(blockHost))) {
    const blockDenied = scriptBlockDeny(text)
    if (blockDenied !== null) return blockDenied
  }
  const clauses = splitClauses(text)
  if (clauses.length > 1) {
    for (const clause of clauses) {
      const denied = hardDenyClause(clause)
      if (denied !== null) return denied
    }
    if (clauses.every((clause) => READ_ONLY_PREFIX.test(clause))) {
      return { klass: 'read-only', allow: true, why: `只读复合命令（${clauses.length} 段，每段都是只读前缀）` }
    }
    if (clauses.some((clause) => CONTROLLED.test(clause) || PREFLIGHT.test(clause) || EVAL_LAUNCH.test(clause) || SAFETY_STOP.test(clause) || SAFETY_STOP_PROC.test(clause))) {
      return { klass: 'composite-entry', allow: false, why: '受控入口 / 停机被拼进复合命令', message: GUIDANCE['composite'] }
    }
    return { klass: 'composite-unlisted', allow: false, why: '复合命令里有不是只读白名单的子句', message: GUIDANCE['composite'] }
  }
  // 只读前缀保持最前：`grep -n power_on x.log`、`Select-String … "ssh|power_on"` 是正常诊断，
  // 不能因为正文里出现词就被硬拒（2c 验收报告第 4 节的坑 1）。
  if (READ_ONLY_PREFIX.test(text)) return { klass: 'read-only', allow: true, why: '只读命令前缀' }
  // 受控/前置/评测只认「真正被执行的 python 脚本」，不认 payload 里出现的文件名（round8 P1）。
  const executed = executedScriptOf(text)
  const executedKnown = executed !== '' && KNOWN_ENTRY.test(executed)
  if (!executedKnown) {
    const denied = hardDenyClause(text)
    if (denied !== null) return denied
  }
  if (executedKnown && /^tool_exec\.py$/i.test(executed)) {
    return { klass: 'controlled', allow: true, why: `走 tool_exec 受控执行（脚本 ${executed}）` }
  }
  if (executedKnown && /^launch_preflight\.py$/i.test(executed)) {
    return { klass: 'preflight', allow: true, why: `启动前置检查（脚本 ${executed}）` }
  }
  if (executedKnown && /^(?:exp_launch|run_eval)\.py$/i.test(executed) && EVAL_SCOPE.test(text)) {
    return { klass: 'eval-launch', allow: true, why: `受控评测入口（脚本 ${executed}）` }
  }
  if (SAFETY_STOP.test(text) || SAFETY_STOP_PROC.test(text)) return { klass: 'safety-stop', allow: true, why: '安全停机不等待登记' }
  if (executedKnown) {
    return { klass: 'unknown', allow: true, why: `仓库已知入口 ${executed}（非受控/前置/评测类），按 unknown 放行` }
  }
  // 本地脚本：仓库内 tool/ 或 temp/ 的只读分析（解码会话、统计、判读）。本来就放行；
  // 单列一类只是让轮末提示别把它当成「没走受控入口」的高风险嫌疑。
  const local = localScriptOf(text)
  if (local !== null) {
    return { klass: 'local-script', allow: true, why: `本地仓库脚本 ${local.basename}（未带启动/上传/执行口令）` }
  }
  return { klass: 'unknown', allow: true, why: '判不了，先放行并记台账；unknown 只表示判不了，不是高风险判定' }
}

/** 按空白切 token，保留引号内的空白（引号本身保留，供后续判「带引号路径」）。 */
export function tokenizeCommand(text) {
  const tokens = []
  let buffer = ''
  let quote = null
  const source = String(text ?? '')
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (quote !== null) {
      buffer += char
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      buffer += char
      continue
    }
    if (/\s/.test(char)) {
      if (buffer !== '') tokens.push(buffer)
      buffer = ''
      continue
    }
    buffer += char
  }
  if (buffer !== '') tokens.push(buffer)
  return tokens
}

/** 去掉一对包裹引号（只去一层）；带引号路径因此能与其他 token 同等比较。 */
function unquote(token) {
  const text = String(token ?? '')
  if (text.length >= 2 && (text[0] === '"' || text[0] === "'") && text[text.length - 1] === text[0]) {
    return text.slice(1, -1)
  }
  return text
}

const PYTHON_EXECUTABLE = /^python(?:w|3(?:\.\d+)?)?(?:\.exe)?$/i

/**
 * 实际被执行的脚本（round10）：
 *   - 首 token（可带 PowerShell 调用运算符 `&`）必须是 python 可执行文件，才继续解析它的参数；
 *   - 跳过 python flags（`-X utf8`、`-B`、`-W …` 等），取第一个非 flag 参数作为脚本；
 *   - `-c` / `-m` 不是 .py 入口，直接返回空（不扫描 payload，`python -c "print('tool_exec.py')"` 不算受控）；
 *   - 首 token 不是 python 时只返回该 token 的 basename（例如 `ssh`），不再全句搜索 `.py`。
 */
export function executedScriptOf(text) {
  const tokens = tokenizeCommand(text)
  let index = 0
  if (tokens[index] === '&') index += 1
  if (index >= tokens.length) return ''
  const first = unquote(tokens[index]).replaceAll('\\', '/')
  const firstBase = first.split('/').pop() ?? ''
  if (!PYTHON_EXECUTABLE.test(firstBase)) return firstBase
  index += 1
  while (index < tokens.length) {
    const token = unquote(tokens[index])
    if (/^-c(?:\s|$)/i.test(token) || /^-m(?:\s|$)/i.test(token)) return ''
    if (token === '--') {
      index += 1
      break
    }
    if (/^-[XW]$/i.test(token)) {
      index += 2
      continue
    }
    if (token.startsWith('-')) {
      index += 1
      continue
    }
    return token.replaceAll('\\', '/').split('/').pop() ?? ''
  }
  return ''
}

/**
 * 剥掉命令前的重定向片段（`&> out.txt`、`> out.txt`、`2> out.txt`、`2>&1` 等）。
 * 返回剩余命令；没有前置重定向就原样返回；重定向后面还有无法解析的片段则返回 null（调用方拒）。
 */
export function stripLeadingRedirections(text) {
  let rest = String(text ?? '').trim()
  let stripped = false
  for (;;) {
    const match = /^(?:\d*>&\d*|\d*>|\*>|&>|\d*>>&?\d*)\s*([^\s;&|]+)?\s*/.exec(rest)
    if (match === null) break
    const target = match[1]
    rest = rest.slice(match[0].length)
    stripped = true
    // 目标后面紧贴的标点/引号说明这段不是干净的重定向，交给调用方拒绝。
    if (target !== undefined && /[;&|`$(){}]/.test(target)) return null
    if (rest.trim() === '') return ''
  }
  return stripped ? rest.trim() : text
}

/** 台账一行（只追加；调用方负责落盘）。 */
export function ledgerLine({ at, session, tool, verdict, command }) {
  return {
    at: typeof at === 'string' && at !== '' ? at : new Date().toISOString(),
    session: typeof session === 'string' ? session : '',
    tool: typeof tool === 'string' ? tool : '',
    class: verdict?.klass ?? 'unknown',
    verdict: verdict?.allow === false ? 'denied' : 'allowed',
    why: verdict?.why ?? '',
    command: typeof command === 'string' ? command.slice(0, 400) : '',
  }
}

/** 登记表里的高风险能力（与 tool_exec.py 的 CAPABILITIES 一致）。 */
export const CAPABILITIES = ['power_on', 'remote_execute', 'train_launch', 'eval_launch', 'runtime_change']

/** tool_registry.py check 的完整命令（只读；不执行目标脚本）。 */
export function registryCheckCommand(id) {
  return `python -X utf8 -B AutoDL实验/tool/tool_registry.py check --id ${id}`
}

/**
 * 只读核一个登记条目「现在」是否还成立：路径存在、当前字节 sha256 与登记值一致、证据文件存在。
 * 不执行目标脚本、不调 verify。
 * @param {string} root
 * @param {object} entry
 * @returns {{state: 'current_valid'|'changed'|'missing_file'|'no_path'|'no_registry', path?: string, sha256InRegistry?: string, sha256Now?: string, evidenceOk?: boolean, evidenceCount?: number}}
 */
export function currentEntryState(root, entry) {
  if (typeof root !== 'string' || root === '') return { state: 'unchecked' }
  if (!entry || typeof entry.path !== 'string' || entry.path === '') return { state: 'no_path' }
  const sha256InRegistry = typeof entry.sha256 === 'string' ? entry.sha256 : ''
  try {
    const rootReal = realpathSync(root)
    const abs = path.resolve(root, entry.path)
    let real
    try {
      real = realpathSync(abs)
    } catch (error) {
      // 目标可能不存在：用父目录 realpath + basename 判「是否仓库外」，才能区分 outside 与 missing_file。
      if (error?.code === 'ENOENT') {
        const parentReal = realpathSync(path.dirname(abs))
        real = path.join(parentReal, path.basename(abs))
      } else {
        throw error
      }
    }
    if (!insideRealRoot(rootReal, real)) return { state: 'outside', path: entry.path }
    if (!existsSync(real)) return { state: 'missing_file', path: entry.path }
    if (!statSync(real).isFile()) return { state: 'not_file', path: entry.path }
    const sha256Now = createHash('sha256').update(readFileSync(real)).digest('hex')
    const evidence = Array.isArray(entry.evidence) ? entry.evidence : []
    const evidenceStates = evidence.map((item) => {
      if (!item || typeof item.path !== 'string' || item.path.trim() === '') return 'bad_path'
      if (typeof item.scope !== 'string' || item.scope.trim() === '') return 'needs_scope'
      try {
        const evidenceAbs = path.resolve(root, item.path)
        let evidenceReal
        try {
          evidenceReal = realpathSync(evidenceAbs)
        } catch (error) {
          if (error?.code !== 'ENOENT') return 'unreadable'
          evidenceReal = path.join(realpathSync(path.dirname(evidenceAbs)), path.basename(evidenceAbs))
        }
        if (!insideRealRoot(rootReal, evidenceReal)) return 'outside'
        if (!existsSync(evidenceReal)) return 'missing'
        if (!statSync(evidenceReal).isFile()) return 'not_file'
        return 'ok'
      } catch {
        return 'unreadable'
      }
    })
    const evidenceBad = evidenceStates.find((state) => state !== 'ok')
    const evidenceOk = evidence.length > 0 && evidenceBad === undefined
    const purposeOk = typeof entry.purpose === 'string' && entry.purpose.trim() !== ''
    let state
    if (sha256InRegistry === '' || sha256Now !== sha256InRegistry.toLowerCase()) state = 'changed'
    else if (!purposeOk) state = 'needs_purpose'
    else if (evidence.length === 0) state = 'needs_evidence'
    else if (evidenceBad !== undefined) state = evidenceBad === 'needs_scope' ? 'needs_scope' : `evidence_${evidenceBad}`
    else state = 'current_valid'
    return {
      state,
      path: entry.path,
      sha256InRegistry,
      sha256Now,
      purposeOk,
      evidenceOk,
      evidenceCount: evidence.length,
      evidenceStates,
    }
  } catch (error) {
    return { state: error?.code === 'ENOENT' ? 'missing_file' : 'unreadable', path: entry.path, reason: String(error?.message ?? error) }
  }
}

/**
 * 缺口计算：某个能力在本仓库登记表里有没有**现在**可用的工具。
 *
 * 2026-11-27（round4）：登记 `status` 只是登记时的状态，不能当「当前文件可执行」。
 * 给了 `root` 就做只读磁盘核验（路径 / sha256 / 证据文件），把 `status=verified` 但字节已变的
 * 条目标成 `changed` 并让 gap=true（`usable` 只认 current_valid）。没有 root 时退回登记状态
 * （`registeredStatus`），并明确下一句是「这是登记状态、不是当前可执行」。
 * @param {object} registry - tool_registry.json 内容。
 * @param {string} capability - 见 {@link CAPABILITIES}。
 * @param {{root?: string}} [options]
 * @returns {{capability: string, registered: string[], verified: string[], registeredStatus: object[], checks: object[], usable: string|null, gap: boolean, next: string[], acceptance_hints: string[], registry_note: string}}
 */
export function gapReport(registry, capability, options = {}) {
  const entries = Array.isArray(registry?.tools) ? registry.tools : []
  const mine = entries.filter((entry) => entry && entry.capability === capability)
  const registered = mine.map((entry) => String(entry.id))
  const registeredStatus = mine.map((entry) => ({ id: entry.id, status: entry.status ?? 'unknown' }))
  const verified = mine.filter((entry) => entry.status === 'verified').map((entry) => String(entry.id))
  const root = typeof options.root === 'string' && options.root !== '' ? options.root : null
  const checks = mine.map((entry) => ({ id: entry.id, status: entry.status ?? 'unknown', current: currentEntryState(root, entry) }))
  // 无 root ⇒ 没做磁盘核验（unchecked）。信息不足就不能叫 usable：gap=true / usable=null，
  // 文案说清楚「是没核，不是已确认不可用」。给了 root 才可能 current_valid。
  const usableEntry =
    root === null
      ? null
      : checks.find((check) => check.status === 'verified' && check.current.state === 'current_valid') ?? null
  const gap = usableEntry === null
  const next = [routeHint(capability)]
  if (gap) {
    if (root === null && mine.length > 0) {
      next.push(
        `登记表有 ${mine.length} 条 ${capability}（${registeredStatus.map((item) => `${item.id}=${item.status}`).join('、')}），` +
          '但本次没给 root ⇒ 没做磁盘核验（unchecked），不能当可用；这不是「已确认不可用」。',
      )
    }
    if (mine.length === 0) {
      next.push(`登记表里还没有 ${capability} 能力的工具 ⇒ 先在仓库里找已有脚本复用；确实没有才新建骨架。`)
    } else {
      const detailOf = (current) => {
        switch (current.state) {
          case 'current_valid':
            return '字节与登记一致、purpose 与证据齐'
          case 'changed':
            return `字节已变（登记 ${String(current.sha256InRegistry).slice(0, 12)}… → 现 ${String(current.sha256Now).slice(0, 12)}…）`
          case 'missing_file':
            return '登记路径已不存在'
          case 'outside':
            return '真实路径在仓库外'
          case 'not_file':
            return '不是普通文件（目录/链接）'
          case 'unreadable':
            return `读不了（${current.reason ?? '未知'}）`
          case 'needs_purpose':
            return '缺 purpose'
          case 'needs_evidence':
            return '没有证据条目'
          case 'needs_scope':
            return '证据的 scope 为空'
          default:
            return current.state.startsWith('evidence_')
              ? `证据不可用（${current.state.slice('evidence_'.length)}）`
              : current.state === 'unchecked'
                ? '未做磁盘核验'
                : '登记缺 path/sha256'
        }
      }
      const flat = checks.map((check) => `${check.id}（${check.status}，${detailOf(check.current)}）`).join('；')
      next.push(`登记表现状：${flat}。`)
      const target = checks.find((check) => check.status === 'verified') ?? checks[0]
      next.push(
        `status=verified 只代表登记当时的字节；不能当「现在可执行」。只读核对：` +
          `${registryCheckCommand(target.id)}（不执行目标脚本）。`,
      )
      next.push('如果字节是最近才变的：要么用当前字节重新 verify（须真机证据），要么先别用它跑高风险动作；不要为了抹平差异去改登记表里的 sha256。')
    }
    next.push('② 确实没有实现才调 tool_catalog_scaffold（默认 mode=new）生成骨架与夹具。')
    next.push('③ 两条路线都只到 experimental；默认都要 verify（真机证据 + scope）。例外仅限已审冻结的精确动作 + 真人当前请求的一次性首次验证许可，经 tool_exec 执行一次；失败/超时不重试、不自动 verify、不改计划/扩大费用。')
    next.push('④ 之后把动作写进计划 research.implementation.tool_actions（过方案审计 M7），用 tool_exec 执行。')
  } else {
    next.push(
      root === null
        ? `登记状态：${registeredStatus.map((item) => `${item.id}=${item.status}`).join('、')}（这是登记状态，未做磁盘 sha256 核验）。`
        : `基础核验通过：${usableEntry.id}（verified；当前文件 sha256 与登记一致、purpose 非空、证据文件与 scope 齐）。这是与 registry 同口径的**基础核验**，不等于 executor 的完整 check，别据此宣称「当前可执行」。`,
    )
    next.push(`复核：${registryCheckCommand(usableEntry.id)}（只读）。`)
    next.push('把动作写进计划后，用 tool_exec.py --exp <exp> --action <id> --execute 执行。')
    next.push('若还想加更合适的实现：先在仓库里找已有脚本复用（register --path / scaffold adopt），不要新建重复件。')
  }
  return {
    capability,
    registered,
    verified,
    registeredStatus,
    checks,
    usable: usableEntry?.id ?? null,
    gap,
    next,
    acceptance_hints: [...ACCEPTANCE_HINTS],
    registry_note:
      'registered/registeredStatus/verified 是登记表状态；usable 只认「verified + 与 registry 同口径的基础核验（realpath inside、普通文件、sha256 一致、purpose 非空、evidence 每项普通文件且 scope 非空）」；' +
      '这只是基础核验，不等价 executor 的完整 check，也不发 verify、不执行目标脚本。',
  }
}

/**
 * scaffold 的模式解析（纯函数，便于夹具）：默认 new；给了 source 视为 adopt。
 * adopt 只登记已有脚本，不写、不覆盖任何文件；new 才生成骨架。
 * @param {{mode?: string, source?: string}} args
 * @returns {{mode: 'new'|'adopt', problems: string[]}}
 */
export function resolveScaffoldMode({ mode, source } = {}) {
  const rawMode = typeof mode === 'string' ? mode.trim().toLowerCase() : ''
  const hasSource = typeof source === 'string' && source.trim() !== ''
  const problems = []
  let resolved = 'new'
  if (rawMode === '' && !hasSource) resolved = 'new'
  else if (rawMode === '' && hasSource) resolved = 'adopt'
  else if (rawMode === 'new') {
    resolved = 'new'
    if (hasSource) problems.push('mode=new 是新建骨架，不接受 source；要登记已有脚本请用 mode=adopt。')
  } else if (rawMode === 'adopt') {
    resolved = 'adopt'
    if (!hasSource) problems.push('mode=adopt 必须给 source=<仓库内已有脚本的路径>。')
  } else {
    problems.push(`mode 只能是 new 或 adopt，收到 ${JSON.stringify(mode)}。`)
  }
  return { mode: resolved, problems }
}

/** tool_registry.py register 的参数（供 index.js 与夹具共用，路径口径只此一处）。 */
export function registerCommandArgs({ id, source, purpose, capability }) {
  return [
    '-X', 'utf8', '-B', 'AutoDL实验/tool/tool_registry.py', 'register',
    '--id', id,
    '--path', source,
    '--purpose', purpose,
    '--capability', capability,
  ]
}

/** 确认高风险的拒绝类别：只有这些才配说「高风险命令被拒」。 */
export const CONFIRMED_HIGH_RISK_CLASSES = Object.freeze([
  'direct-power-on', 'direct-remote', 'topic-launch-script',
])
/** 格式/白名单类拒绝（不是确认高风险）：复合命令结构或入口用法无法通过检查等。 */
export const FORMAT_REJECT_CLASSES = Object.freeze([
  'composite-unlisted', 'composite-entry', 'composite-substitution', 'script-block', 'redirect-unprovable',
])

// 轮末 unknown 计数豁免（纯判定，不改 classify / 放行结果）。
// 只认纯单条、无参数扩展/引号/变量/重定向/换行/复合/远端的常规只读命令。
const ROUTINE_SINGLE_UNKNOWN = Object.freeze([
  /^[ \t]*pwd[ \t]*$/,
  /^[ \t]*git[ \t]+rev-parse[ \t]+--verify[ \t]+HEAD[ \t]*$/,
])
const SIMPLE_REL_DIR = /^[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/
const ROUTINE_GIT_STATUS_PREFIX = /^[ \t]*git[ \t]+--no-optional-locks[ \t]+status[ \t]+--short[ \t]+--branch(?=$|[ \t])/

/**
 * 是否属于「不计入轮末 unknown」的常规单条只读命令。
 * 只用于提醒计数；classify 仍按原结果 unknown 放行并记台账，权限一格不变。
 * 必须传原始完整 command（不能用台账里被截断的字段）。
 * @param {string} command
 * @returns {boolean}
 */
export function isRoutineUnknownCommand(command) {
  const text = typeof command === 'string' ? command : ''
  if (text === '' || /[\r\n]/.test(text)) return false
  // 参数扩展/变量/引号/反引号一律不豁免（子串扫描比依赖正则更直观）。
  if (/[`$"'%^!]/.test(text)) return false
  if (ROUTINE_SINGLE_UNKNOWN.some((pattern) => pattern.test(text))) return true
  const prefix = ROUTINE_GIT_STATUS_PREFIX.exec(text)
  if (prefix === null) return false
  const rest = text.slice(prefix[0].length).replace(/^[ \t]+|[ \t]+$/g, '')
  if (rest === '') return true
  if (!/^--(?:[ \t]|$)/.test(rest)) return false
  const dirs = rest.slice(2).replace(/^[ \t]+|[ \t]+$/g, '')
  if (dirs === '') return true
  return dirs.split(/[ \t]+/).every((dir) => SIMPLE_REL_DIR.test(dir))
}

/**
 * 轮末提醒文案（纯函数）。`null` = 不该提醒。
 * 规则：确认高风险被拒且一次没走受控入口 ⇒ 提醒并附完整登记/验收说明；
 *       只有格式/白名单拒绝 ⇒ 简短说明这是格式问题、不是高风险；unknown ⇒ 简短提示需人工判断、放行不等于执行；
 *       缺失/未识别类别 ⇒ 只说缺少/无法识别分类，不冒充高风险或格式；已知混合分类分别计数。
 *       守卫一格没放松。
 * @param {{denied?: number, unknown?: number, controlled?: number, deniedClasses?: Record<string, number>}} counts
 * @returns {string|null}
 */
export function turnReminderText({ denied = 0, unknown = 0, controlled = 0, deniedClasses = {} } = {}) {
  if (controlled > 0) return null
  const deniedCount = Number(denied) || 0
  if (deniedCount <= 0 && unknown <= 0) return null
  const classes =
    deniedClasses !== null && typeof deniedClasses === 'object' && !Array.isArray(deniedClasses) ? deniedClasses : {}
  let confirmed = 0
  let formatOnly = 0
  let unrecognized = 0
  const unrecognizedClasses = []
  let classified = 0
  for (const [klass, count] of Object.entries(classes)) {
    const value = Number(count) || 0
    if (value <= 0) continue
    if (CONFIRMED_HIGH_RISK_CLASSES.includes(klass)) confirmed += value
    else if (FORMAT_REJECT_CLASSES.includes(klass)) formatOnly += value
    else {
      unrecognized += value
      unrecognizedClasses.push(klass)
    }
    classified += value
  }
  const missing = Math.max(0, deniedCount - classified)
  const lines = []
  if (confirmed > 0) {
    lines.push(
      `工具集提醒：本回合 ${confirmed} 条高风险命令被拒` +
        (unknown > 0 ? `、另有 ${unknown} 条判不了已放行（见下）` : '') +
        '，但没有一次走受控入口。',
      '被拒的是高风险动作：正路是 launch_preflight.py → tool_exec.py（动作写进计划）；安全停机不受限。',
    )
  }
  if (formatOnly > 0) {
    if (confirmed > 0) {
      lines.push(`另有 ${formatOnly} 条只是格式/白名单拒绝（拆成单条或改用受控入口重试），不算确认高风险。`)
    } else {
      lines.push(
        `工具集提醒：守卫因格式/白名单限制拒绝了 ${formatOnly} 条命令；仅凭拒绝原因无法确认风险。`,
        '高风险守卫没有放松；放行不等于执行。需人工判断用途：请按原命令核对，只读查询拆成单条，高风险动作仍须走受控入口。',
      )
    }
  }
  if (missing > 0) {
    lines.push(
      `另有 ${missing} 条被拒命令缺少分类信息，无法确认拒绝类别；需人工判断，请按原命令核对，不要据此补登记或计划动作。`,
    )
  }
  if (unrecognized > 0) {
    lines.push(
      `另有 ${unrecognized} 条被拒命令属于未识别类别（${unrecognizedClasses.join('、')}），不能归入已知类别；` +
        '需人工判断，请按原命令核对，不要据此补登记或计划动作。',
    )
  }
  if (unknown > 0) {
    lines.push(
      `有 ${unknown} 条命令判不了，已放行并记台账：需人工判断是否属于高风险 ——` +
        '「判不了」不等于违规，也不等于已确认高风险；放行不等于执行；本地 tool/ 与 temp/ 下的只读分析不计入这一类。',
    )
  }
  // 完整登记/验收说明只给已确认高风险，避免未知/格式拒绝被过度解读。
  if (confirmed > 0) {
    lines.push(routeHint('capability 见 tool_catalog_gap'))
    lines.push(`语义验收：${ACCEPTANCE_HINTS.join(' ')}`)
  }
  return lines.join('\n')
}

/** 工具 id 规则：小写字母开头，允许数字与横线，3–40 字符。 */
export function validToolId(id) {
  return typeof id === 'string' && /^[a-z][a-z0-9-]{2,39}$/.test(id)
}

/**
 * 生成适配器骨架源码（不是可用的开机实现，是带 TODO 的可验证骨架）。
 * @param {{id: string, capability: string, purpose: string, at: string, session: string}} spec - 生成参数。
 * @returns {string} Python 源码。
 */
export function adapterSkeleton(spec) {
  const { id, capability, purpose, at, session } = spec
  return `# -*- coding: utf-8 -*-
# GENERATED-BY: ${session} (DSH agent, ${at})
# LAST-EDIT: ${session} (DSH agent, ${at})
# PURPOSE: ${purpose}
# ORIGIN: none（tool_catalog_scaffold 生成，能力=${capability}）
# CUMULATIVE-DELTA: 首版骨架。TODO 未完成前不得登记成已验证，也不得用于高风险执行。
"""${purpose}

契约（三条缺一不可）：
  1. 默认 dry-run：不加 --execute 只打印将要做什么，不做任何副作用。
  2. 幂等：目标已经是期望状态就直接返回 0，不重复调用。
  3. 失败不静默：任何一步失败都非零退出，且不改动其它文件。

登记流程（本文件只有骨架，不能直接 verify）：
  python -X utf8 -B AutoDL实验/tool/tool_registry.py register --id ${id} \\
      --path AutoDL实验/tool/${id}.py --purpose "${purpose}" --capability ${capability}
  python -X utf8 -B AutoDL实验/tool/tool_registry.py verify --id ${id} \\
      --evidence <真机证据文件> --scope "<验证范围与未覆盖部分>"

⛔ verify 必须带真机证据；夹具通过只能证明骨架能跑，不证明对真实机器安全。
"""
from __future__ import annotations

import argparse
import json
import sys


def preflight() -> list[str]:
    """跑之前的必要条件。返回缺件说明，空列表表示齐了。TODO：按能力补实际条件。"""
    problems: list[str] = []
    problems.append("TODO：实现前置检查（凭据、目标机器、成本上界、余额）")
    return problems


def act(execute: bool) -> dict:
    """真正要做的事。TODO：实现幂等动作；dry-run 时只描述不执行。"""
    return {"ok": False, "todo": "TODO：实现 capability=${capability} 的动作", "executed": False}


def main() -> int:
    ap = argparse.ArgumentParser(description="${purpose}")
    ap.add_argument("--execute", action="store_true", help="不给就只 dry-run")
    ap.add_argument("--json", action="store_true", help="机读输出")
    a = ap.parse_args()

    problems = preflight()
    if problems:
        print(json.dumps({"ok": False, "problems": problems}, ensure_ascii=False))
        return 2
    result = act(a.execute)
    if a.json:
        print(json.dumps(result, ensure_ascii=False))
    else:
        print(result)
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
`
}

/** 生成夹具源码（无网络、无副作用）。 */
export function adapterFixture(spec) {
  const { id, at, session } = spec
  return `# -*- coding: utf-8 -*-
# GENERATED-BY: ${session} (DSH agent, ${at})
# LAST-EDIT: ${session} (DSH agent, ${at})
# PURPOSE: ${id} 的无网络夹具 —— 只验参数契约与"缺前置不执行"，不连机器、不花钱。
# ORIGIN: none（tool_catalog_scaffold 生成）
# CUMULATIVE-DELTA: 首版。
"""用法： python -X utf8 -B AutoDL实验/tool/test_${id}.py"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "${id}.py"
PY = [sys.executable, "-X", "utf8", "-B"]


def run(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(PY + [str(SCRIPT), *args], capture_output=True, text=True, encoding="utf-8", errors="replace")


def main() -> int:
    fails: list[str] = []
    help_run = run("--help")
    if help_run.returncode != 0 or "--execute" not in (help_run.stdout or ""):
        fails.append("--help 不可用或缺 --execute 说明")
    dry = run()
    if dry.returncode == 0:
        fails.append("未实现时 dry-run 不应返回 0（骨架未完成就要明确失败）")
    executed = run("--execute")
    if executed.returncode == 0:
        fails.append("骨架不得在未实现时成功执行")
    for name in fails:
        print("FAIL", name)
    print("FIXTURE=" + ("PASS" if not fails else "FAIL"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
`
}
