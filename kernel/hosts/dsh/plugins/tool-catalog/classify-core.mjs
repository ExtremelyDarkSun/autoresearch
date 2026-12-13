// GENERATED-BY: r106 command-guard（DSH agent，2026-12-10）
// LAST-EDIT: r106 command-guard（DSH agent，2026-12-10）
// PURPOSE: portable 命令分类核心 —— 只回答「这一层拦不拦」：直接开机 / 直接远端 / 自写启动脚本带启动旗标 ⇒ 拒绝；
//          受控入口（仅 tool_exec/launch_preflight）、安全停机、只读、本地只读脚本 ⇒ 放行；判不了 ⇒ unknown 放行并要求人工判断。
// ORIGIN: kernel/adapters/dsh-source/dsh-tool-catalog/catalog-core.mjs @ 71b4d95d7aac6fee2fd3f9edae1075dc62aaddf4
//         （sha256 见 temp/r106-command-guard.md）—— L36–L570 逐字复制，下列函数一字未改：
//         commandOf / pythonScriptOf / splitClauses / extractScriptBlocks / extractSubstitutions /
//         executedScriptOf / stripLeadingRedirections / localScriptOf。
// CUMULATIVE-DELTA（portable delta，逐条可核）：
//   ① 只读白名单加 Format-List / Format-Table / Format-Hex（源 L40 缺；`Get-FileHash … | Format-List hash` 被误拒）。
//   ② 新增 git 只读子命令（status / log / diff / show / rev-parse / ls-files / ls-tree / cat-file /
//      show-ref / describe / blame / shortlog / worktree list）；`git worktree add` 等写方向仍按 unknown 放行，不冒充只读。
//   ③ ⛔ 删除源的 eval-launch 直接放行语义：当前授权只到 launch_preflight/tool_exec；
//      exp_launch/run_eval 不再算「受控评测入口」，带启动旗标一律按自写启动脚本拒绝（源会按 --exp 放行，等于扩大授权）。
//   ④ 硬拒绝的启动旗标只对「非当前受控入口」的脚本生效；tool_exec 的 payload（含 --action power_on）归执行器内部 gate 管。
//   ⑤ 复合命令：任一子句命中直接开机/直接远端/自写启动脚本 ⇒ 整条拒绝；每段都是只读 ⇒ read-only；
//      含安全停机 ⇒ safety-stop（M8 停机不等登记）；其余（含受控入口被拼进复合命令）⇒ unknown 放行 +
//      明确「不宣称受控执行 / 需人工判断」，不再以 composite-unlisted 格式名义拒绝（本层只拒可证明直接高风险）。
//   ⑥ 不复制 gapReport / currentEntryState / scaffold / adopt / ledgerLine / ACCEPTANCE_HINTS / routeHint：
//      注册、磁盘核验、台账与语义验收提示都不在本插件（工具基础在独立集成）。
//   ⑦ 新增精简 turnReminderText：unknown 单独计数，绝不并进「高风险命令被拒」。
// ⛔ 三条不声称：不是完整 shell parser；不是操作系统隔离；unknown 只表示「判不了」，不表示安全。
// ⛔ 分类放行 ≠ 已审/已验证/可执行：权限仍由计划动作 + tool_exec/launch_preflight 与实际审批链决定。
/** 会被当成 shell 命令解释的工具名。其它工具（read/write/edit/grep/glob…）一律不看。 */
export const SHELL_TOOLS = new Set(['pwsh', 'bash', 'shell', 'powershell', 'cmd', 'exec', 'run_command'])

/** 只读命令前缀：命中就直接放行，避免「grep power_on 日志」这类被误拦。 */
const READ_ONLY_PREFIX = /^\s*(?:Get-Content|Get-ChildItem|Get-Item|Get-FileHash|Get-Location|Test-Path|Select-String|Select-Object|Measure-Object|Where-Object|Resolve-Path|Split-Path|Join-Path|Format-List|Format-Table|Format-Hex|type|cat|head|tail|less|more|dir|ls|grep|rg|findstr|wc|stat|file|find|Get-Date|Get-Process|Get-Command|python\s+-X\s+utf8\s+-B\s+\S*--help)\b/i

/**
 * git 只读子命令（portable delta ②）：`git status` / `git worktree list` 这类本地查询不再误判成 unknown。
 * 只列只读子命令；`worktree add`、`commit`、`push` 等写方向不在白名单（仍按 unknown 放行并要求人工判断）。
 */
const GIT_READ_ONLY = /^\s*git(?:\s+(?:-C\s+(?:"[^"]*"|'[^']*'|\S+)|--no-pager|--no-optional-locks|-P))*\s+(?:status|log|diff|show|rev-parse|ls-files|ls-tree|cat-file|show-ref|describe|blame|shortlog|worktree\s+list)\b/i

/** 单段是否命中只读白名单（含 git 只读子命令）。 */
function isReadOnly(clause) {
  return READ_ONLY_PREFIX.test(clause) || GIT_READ_ONLY.test(clause)
}

/** 当前授权允许「经这一层」的受控入口（portable delta ③④）：只有 tool_exec 与 launch_preflight。 */
const CONTROLLED = /\btool_exec\.py\b/i
const PREFLIGHT = /\blaunch_preflight\.py\b/i
const AUTHORIZED_ENTRY = /^(?:tool_exec|launch_preflight)\.py$/i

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

/**
 * 框架已知脚本名：本插件只把它用于「别把已知入口误归成本地只读脚本」（localScriptOf 逐字保留源语义），
 * ⛔ **不**用它当授权名单 —— 授权只认上面的 AUTHORIZED_ENTRY（tool_exec / launch_preflight）。
 * 源 core 曾用这份名单跳过硬拒绝，那会把 exp_launch/run_eval 这类旧入口当成可直接跑；portable 版不照搬。
 */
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

/** 退出提示：每条拒绝都要能继续往下走；只给现有受控入口，⛔ 不把注册/验证说成本插件的动作。 */
const GUIDANCE = {
  'direct-power-on':
    '直接开机不被允许（命令分类守卫）。正确形态：先 python -X utf8 -B AutoDL实验/tool/launch_preflight.py --exp <exp> --print-ssh 过前置，' +
    '再用 python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp <exp> --action <动作id> --execute（动作须写进计划、工具须已验证）。' +
    '若登记表里没有能开机的工具：先查缺口，再用已有工具集基础模块（register --path / adopt）登记、默认要 verify；' +
    '⛔ 本插件不注册、不 verify、不执行任何工具。',
  'direct-remote':
    '直接连远端不被允许（命令分类守卫）。远端动作要先写进计划的 research.implementation.tool_actions（tool=remote-shell），' +
    '再经 python -X utf8 -B AutoDL实验/tool/tool_exec.py --exp <exp> --action <动作id> --execute 执行。' +
    '本插件只做分类，不代替权限/审批，也不替你执行。',
  'topic-launch-script':
    '自写启动脚本不能直接跑（命令分类守卫）。三条路：① 改用受控入口（launch_preflight.py → tool_exec.py）；' +
    '② 脚本已实现该能力 ⇒ 走已有工具集基础模块的 register --path / adopt 登记（不重写脚本）；' +
    '③ 确实没有实现 ⇒ 用基础模块 scaffold 新建骨架。后两条都只到「试验中」、默认要 verify；' +
    '⛔ 这些注册/验证工具不在本插件里，本插件不调用它们。',
  composite:
    '命令替换 / 脚本块 / 前置重定向按现行边界无法证明只读，拒绝（fail-closed）。' +
    '把它拆成单条只读命令，或改用受控入口（launch_preflight → tool_exec）；本层只做分类，不代替权限/审批。',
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

/**
 * 硬拒绝子句：直接开机 / 直接远端 / 自写启动脚本（带启动旗标）。
 * portable delta ④：当前受控入口（tool_exec / launch_preflight）的 payload 不在这里判 ——
 * `tool_exec.py --action power_on` 归执行器内部 gate 管；对其它脚本，启动旗标一律拒。
 */
function hardDenyClause(clause) {
  if (DIRECT_REMOTE.test(clause)) {
    return { klass: 'direct-remote', allow: false, why: '直接 SSH / SCP / paramiko 连远端', message: GUIDANCE['direct-remote'] }
  }
  const executed = executedScriptOf(clause)
  const authorized = executed !== '' && AUTHORIZED_ENTRY.test(executed)
  if (!authorized) {
    if (DIRECT_POWER_ON.test(clause)) {
      return { klass: 'direct-power-on', allow: false, why: '直接调平台开机接口 / 开机脚本', message: GUIDANCE['direct-power-on'] }
    }
    const script = pythonScriptOf(clause)
    if (script !== '' && !AUTHORIZED_ENTRY.test(script) && LAUNCH_FLAG.test(clause)) {
      return { klass: 'topic-launch-script', allow: false, why: `自写启动脚本 ${script} 带启动参数`, message: GUIDANCE['topic-launch-script'] }
    }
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
 * portable（r106）：先切子句再判：
 *   · 任一子句命中直接开机 / 直接远端 / 自写启动脚本 ⇒ 整体拒绝（只拒可证明的直接高风险）；
 *   · 每段都命中只读白名单 ⇒ read-only；
 *   · 含安全停机子句 ⇒ safety-stop（M8：停机不等登记）；
 *   · 其余复合命令（包括受控入口被拼进复合命令）⇒ unknown 放行 + 需人工判断（⛔ 不宣称受控执行）。
 * 单子句才认受控入口/前置/停机，且只认「实际被执行的 python 脚本」与整名 basename。
 * @param {string} command - 命令行原文。
 * @returns {{klass: string, allow: boolean, why: string, message?: string}} 判定结果；拒绝时 message 带可执行出口。
 */
export function classify(command) {
  const text = typeof command === 'string' ? command : ''
  if (text.trim() === '') return { klass: 'none', allow: true, why: '空命令' }
  // 前置重定向先剥再看（源 round8 边界，逐字保留）。
  const unredirected = stripLeadingRedirections(text)
  if (unredirected === null) {
    return { klass: 'redirect-unprovable', allow: false, why: '重定向后面跟着无法解析的命令片段', message: GUIDANCE['composite'] }
  }
  if (unredirected !== text) return classify(unredirected)
  // 命令替换：子句切分看不见替换体里的命令，先单独判（fail-closed）。
  const substituted = substitutionDeny(text)
  if (substituted !== null) return substituted
  // PowerShell 脚本块会执行：只读前缀不能给它背书；受控入口的 payload 不扫。
  const blockHost = executedScriptOf(text)
  if (!(blockHost !== '' && AUTHORIZED_ENTRY.test(blockHost))) {
    const blockDenied = scriptBlockDeny(text)
    if (blockDenied !== null) return blockDenied
  }
  const clauses = splitClauses(text)
  if (clauses.length > 1) {
    for (const clause of clauses) {
      const denied = hardDenyClause(clause)
      if (denied !== null) return denied
    }
    if (clauses.every(isReadOnly)) {
      return { klass: 'read-only', allow: true, why: `只读复合命令（${clauses.length} 段，每段都命中只读白名单）` }
    }
    if (clauses.some((clause) => SAFETY_STOP.test(clause) || SAFETY_STOP_PROC.test(clause))) {
      return { klass: 'safety-stop', allow: true, why: '复合命令含安全停机子句（M8：停机不等登记）' }
    }
    if (clauses.some((clause) => CONTROLLED.test(clause) || PREFLIGHT.test(clause))) {
      return {
        klass: 'unknown',
        allow: true,
        why: '复合命令里含受控/前置入口子句：本层不把整条命令宣称成受控执行，按 unknown 放行，需人工判断',
      }
    }
    return { klass: 'unknown', allow: true, why: '复合命令里有未识别子句，判不了；放行并需人工判断（unknown 不是高风险判定）' }
  }
  // 只读前缀保持最前：`grep -n power_on x.log` / `Select-String … "ssh|power_on"` 是正常诊断。
  if (isReadOnly(text)) return { klass: 'read-only', allow: true, why: '只读命令前缀（含 git 只读子命令）' }
  // 受控/前置只认「实际被执行的 python 脚本」与整名 basename，不认 payload 里的文件名。
  const executed = executedScriptOf(text)
  const executedAuthorized = executed !== '' && AUTHORIZED_ENTRY.test(executed)
  if (!executedAuthorized) {
    const denied = hardDenyClause(text)
    if (denied !== null) return denied
  }
  if (executedAuthorized && /^tool_exec\.py$/i.test(executed)) {
    return { klass: 'controlled', allow: true, why: `走 tool_exec 受控执行（脚本 ${executed}）` }
  }
  if (executedAuthorized && /^launch_preflight\.py$/i.test(executed)) {
    return { klass: 'preflight', allow: true, why: `启动前置检查（脚本 ${executed}）` }
  }
  if (SAFETY_STOP.test(text) || SAFETY_STOP_PROC.test(text)) return { klass: 'safety-stop', allow: true, why: '安全停机不等待登记' }
  // 本地脚本：仓库内 tool/ 或 temp/ 的只读分析。单列一类只是提醒口径，权限一格没放宽。
  const local = localScriptOf(text)
  if (local !== null) {
    return { klass: 'local-script', allow: true, why: `本地仓库脚本 ${local.basename}（未带启动/上传/执行口令）` }
  }
  if (executed !== '' && /\.py$/i.test(executed)) {
    return {
      klass: 'unknown',
      allow: true,
      why: `仓库脚本 ${executed} 不属于当前受控入口（tool_exec/launch_preflight），按 unknown 放行；这不代表已审或可执行`,
    }
  }
  return { klass: 'unknown', allow: true, why: '判不了，放行并需人工判断；unknown 只表示判不了，不是高风险判定' }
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

// ---------------------------------------------------------------- 轮末提醒（portable 新增，⑦）

/** 只有这些类别才配说「高风险被拒」；unknown 与只读/本地脚本都不在其中。 */
export const CONFIRMED_HIGH_RISK_CLASSES = Object.freeze([
  'direct-power-on',
  'direct-remote',
  'topic-launch-script',
  'composite-substitution',
  'script-block',
  'redirect-unprovable',
])

/**
 * 轮末提醒文案（纯函数；`null` = 不该提醒）。
 * unknown 单独成句、只提示「需人工判断」，⛔ 绝不并进「高风险命令被拒」的计数。
 * `controlled > 0` 时整轮不提醒（这一轮已经走过受控入口，不再制造噪音）。
 * @param {{denied?: number, unknown?: number, controlled?: number, deniedClasses?: Record<string, number>}} counts
 * @returns {string|null} 提醒文本；null 表示不提。
 */
export function turnReminderText({ denied = 0, unknown = 0, controlled = 0, deniedClasses = {} } = {}) {
  if (controlled > 0) return null
  if (denied <= 0 && unknown <= 0) return null
  const classes = deniedClasses !== null && typeof deniedClasses === 'object' ? deniedClasses : {}
  const hasClasses = Object.keys(classes).length > 0
  let confirmed = 0
  let other = 0
  for (const [klass, count] of Object.entries(classes)) {
    const value = Number(count) || 0
    if (CONFIRMED_HIGH_RISK_CLASSES.includes(klass)) confirmed += value
    else other += value
  }
  // 没有分类信息（旧调用/夹具）时按「denied 都是已确认高风险」的旧口径，不虚报 unknown。
  if (!hasClasses) confirmed = denied
  const lines = []
  if (confirmed > 0) {
    lines.push(
      `工具集命令守卫：本回合 ${confirmed} 条直接高风险命令被拒（直接 ssh/scp/paramiko、平台 power_on、自写启动脚本带启动旗标一类）。`,
      '正路仍是 launch_preflight.py → tool_exec.py（动作写进计划）；安全停机不受限。',
    )
  }
  if (other > 0) lines.push(`另有 ${other} 条被拒但不是「直接高风险」类别（按分类如实计数）。`)
  if (unknown > 0) {
    lines.push(
      `另有 ${unknown} 条命令判不了，已放行并需人工判断 ——「判不了」不等于违规，也不等于已确认高风险；` +
        '本层只做分类，不代替权限/审批。',
    )
  }
  return lines.length > 0 ? lines.join('\n') : null
}
