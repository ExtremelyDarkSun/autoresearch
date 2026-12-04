// GENERATED-BY: session-<UUID> (DSH agent, 2026-11-20 13:10 +08:00)
// LAST-EDIT: session-<UUID> (DSH agent, 2026-11-20 13:10 +08:00)
// PURPOSE: 宿主侧专题准入桥 —— 在指定 projectRoot 的精确活会话上保证一个真实的 [观察者] 原生 goal。
// ORIGIN: none（协议由主会话定义；同型接线参考 dsh-goal-observer-v013 与 dsh-host-webserver）
// CUMULATIVE-DELTA: 首版；token 由 apply 生成并留内存，descriptor 只写一次；默认轮数 20；请求字段白名单；只调 goals.get/create，绝不 resume/pause/complete/clear。

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, dirname, join, normalize } from 'node:path'

export const name = 'topic-admission'
export const inject = ['agents', 'goals', 'webServer']
export const PROTOCOL = 1
export const VERSION = '0.1.0'

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const TOPIC_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
// 宿主注册表里的会话 id 是完整 uuid；带不带 `session-` 前缀两种写法都存在，其余一律不是会话 id。
const SESSION_RE = /^(?:session-)?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/** Fail closed: any configuration the bridge cannot prove is rejected at mount time. */
export function settings(raw = {}) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('topic-admission: config 必须是对象')
  const text = (key, fallback) => {
    const value = raw[key]
    if (value === undefined) {
      if (fallback === undefined) throw new Error(`topic-admission: 缺少配置 ${key}`)
      return fallback
    }
    if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`topic-admission: ${key} 必须是非空字符串`)
    return value.trim()
  }
  const integer = (key, fallback, min, max) => {
    const value = raw[key]
    if (value === undefined) return fallback
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`topic-admission: ${key} 必须是 ${min}..${max} 的整数`)
    return value
  }
  const projectRoot = text('projectRoot')
  const descriptorPath = text('descriptorPath')
  if (!isAbsolute(projectRoot)) throw new Error('topic-admission: projectRoot 必须是绝对路径')
  if (!isAbsolute(descriptorPath)) throw new Error('topic-admission: descriptorPath 必须是绝对路径')
  return {
    projectRoot: normalize(projectRoot),
    descriptorPath: normalize(descriptorPath),
    routePrefix: text('routePrefix', '/topic-admission'),
    endpoint: raw.endpoint === undefined ? undefined : text('endpoint'),
    objectivePrefix: text('objectivePrefix', '[观察者] '),
    topicLabel: text('topicLabel', '专题：'),
    markerSuffix: text('markerSuffix', '。'),
    defaultMaxGoalRounds: integer('defaultMaxGoalRounds', 20, 1, 100000),
    maxGoalRoundsLimit: integer('maxGoalRoundsLimit', 20, 1, 100000),
    bodyLimitBytes: integer('bodyLimitBytes', 65536, 256, 1048576),
  }
}

/** Marker text the core writes for one topic; the trailing full stop is the boundary. */
export function markerOf(topic, config) {
  return `${config.objectivePrefix}${config.topicLabel}${topic}${config.markerSuffix}`
}

/** Pull the topic out of an objective that carries the canonical marker, else undefined. */
export function topicOf(objective, config) {
  if (typeof objective !== 'string') return undefined
  const head = config.objectivePrefix + config.topicLabel
  if (!objective.startsWith(head)) return undefined
  const end = objective.indexOf(config.markerSuffix, head.length)
  if (end < 0) return undefined
  const topic = objective.slice(head.length, end)
  return topic.length === 0 || !TOPIC_RE.test(topic) ? undefined : topic
}

/** Candidate registry keys for one caller-supplied session id (header ids appear both ways). */
export function sessionCandidatesOf(raw) {
  if (typeof raw !== 'string') return []
  const trimmed = raw.trim()
  if (!SESSION_RE.test(trimmed)) return []
  const bare = trimmed.startsWith('session-') ? trimmed.slice('session-'.length) : trimmed
  return [...new Set([trimmed, `session-${bare}`, bare])]
}

/** Normalize a caller-supplied session id to the registry's `session-…` form. */
export function sessionIdOf(raw) {
  const candidates = sessionCandidatesOf(raw)
  return candidates.length === 0 ? undefined : `session-${candidates[0].replace(/^session-/, '')}`
}

/** Constant-time token equality over fixed-length digests. */
function sameToken(left, right) {
  const a = createHash('sha256').update(String(left)).digest()
  const b = createHash('sha256').update(String(right)).digest()
  return timingSafeEqual(a, b)
}

function samePath(left, right) {
  const a = normalize(left).replace(/[\\/]+$/, '')
  const b = normalize(right).replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

class BridgeError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

function invalid(message) {
  return new BridgeError(400, 'invalid-request', message)
}

function goalView(view) {
  return {
    id: view.id,
    revision: view.revision,
    objective: view.objective,
    phase: view.phase,
    activation: view.activation,
    roundsStarted: view.roundsStarted,
    maxGoalRounds: view.maxGoalRounds,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  }
}

function bearerOf(req) {
  const header = req.headers?.authorization
  if (typeof header === 'string' && header.startsWith('Bearer ')) return header.slice(7).trim()
  const direct = req.headers?.['x-topic-admission-token']
  if (typeof direct === 'string' && direct.length > 0) return direct
  return undefined
}

async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > limit) throw new BridgeError(413, 'body-too-large', `请求体超过 ${limit} 字节`)
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** Validate the caller payload before touching any live state. */
function requestOf(body, config) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw invalid('请求体必须是对象')
  const allowed = new Set(['session', 'topic', 'objective', 'projectRoot'])
  const unknown = Object.keys(body).filter((key) => !allowed.has(key))
  if (unknown.length > 0) throw invalid(`请求含未声明的字段：${unknown.join(', ')}`)
  if (!Object.hasOwn(body, 'session') || !Object.hasOwn(body, 'topic') || !Object.hasOwn(body, 'objective')) {
    throw invalid('请求必须且只能包含 session/topic/objective（可选 projectRoot）')
  }
  const candidates = sessionCandidatesOf(body.session)
  if (candidates.length === 0) throw invalid('session 必须是完整会话 uuid（可带或不带 session- 前缀）')
  const topic = typeof body.topic === 'string' ? body.topic.trim() : ''
  if (!TOPIC_RE.test(topic)) throw invalid('topic 必须是 1..64 位的字母数字/点/下划线/连字符')
  const objective = typeof body.objective === 'string' ? body.objective.trim() : ''
  if (objective.length === 0 || objective.length > 20000) throw invalid('objective 长度必须是 1..20000')
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(objective)) throw invalid('objective 含控制字符')
  const marker = markerOf(topic, config)
  if (!objective.startsWith(marker)) throw invalid(`objective 必须以规范标记开头：${marker}`)
  if (body.projectRoot !== undefined && (typeof body.projectRoot !== 'string' || !samePath(body.projectRoot, config.projectRoot))) {
    throw new BridgeError(403, 'project-mismatch', '请求的 projectRoot 与插件配置不一致')
  }
  const maxGoalRounds = config.defaultMaxGoalRounds
  if (!Number.isSafeInteger(maxGoalRounds) || maxGoalRounds < 1 || maxGoalRounds > config.maxGoalRoundsLimit) {
    throw new BridgeError(500, 'config-invalid', '配置的 defaultMaxGoalRounds 超出 maxGoalRoundsLimit')
  }
  return { session: candidates[0], candidates, topic, objective, maxGoalRounds }
}

/**
 * Ensure exactly one real, armed goal for the session.
 * Reads live registry identity, never fabricates one, and never resumes.
 */
export function createAdmission(ctx, config) {
  function assertSession(payload) {
    const agent = payload.candidates.reduce((found, key) => found ?? ctx.agents.get(key), undefined)
    if (agent === undefined) throw new BridgeError(409, 'session-not-live', `session "${payload.session}" 不在宿主活注册表里`)
    const cwd = agent.session?.header?.cwd
    if (typeof cwd !== 'string' || cwd.length === 0) {
      throw new BridgeError(403, 'project-mismatch', '会话未记录 cwd，无法确认 projectRoot')
    }
    if (!samePath(cwd, config.projectRoot)) {
      throw new BridgeError(403, 'project-mismatch', `会话 cwd 是 "${cwd}"，不是配置的 projectRoot`)
    }
    return agent
  }

  function currentOf(agent) {
    try {
      return ctx.goals.get(agent)
    } catch (error) {
      throw new BridgeError(500, 'goal-state-unavailable', `读取 goal 状态失败：${error?.message ?? String(error)}`)
    }
  }

  function ensureGoal(payload) {
    const agent = assertSession(payload)
    const marker = markerOf(payload.topic, config)
    const current = currentOf(agent)
    if (current !== undefined && current.phase !== 'complete') {
      const existingTopic = topicOf(current.objective, config)
      if (existingTopic !== payload.topic) {
        throw new BridgeError(409, 'goal-conflict', `当前 goal "${current.id}" 属于专题 "${existingTopic ?? '未知'}"，不是 "${payload.topic}"`, {
          goal: goalView(current),
        })
      }
      if (current.phase === 'paused') throw new BridgeError(409, 'goal-paused', '当前 goal 已暂停，需真人 resume', { goal: goalView(current) })
      if (current.phase === 'blocked') throw new BridgeError(409, 'goal-blocked', '当前 goal 已被阻塞，需真人 resume', { goal: goalView(current) })
      if (current.phase !== 'active') {
        throw new BridgeError(409, 'goal-unusable', `当前 goal phase 是 "${current.phase}"`, { goal: goalView(current) })
      }
      if (current.activation !== 'armed') {
        throw new BridgeError(409, 'goal-disarmed', '当前 goal 处于 disarmed，需真人 resume 后才可推进', { goal: goalView(current) })
      }
      if (current.roundsStarted >= current.maxGoalRounds) {
        throw new BridgeError(409, 'goal-budget-exhausted', `当前 goal 已用尽 ${current.maxGoalRounds} 轮，需真人提高额度`, { goal: goalView(current) })
      }
      return { action: 'reused', goal: goalView(current), session: agent.id }
    }
    let created
    try {
      created = ctx.goals.create(agent, { objective: payload.objective, maxGoalRounds: payload.maxGoalRounds })
    } catch (error) {
      throw new BridgeError(409, 'goal-create-rejected', `宿主拒绝创建 goal：${error?.message ?? String(error)}`)
    }
    const readback = currentOf(agent)
    const ok = readback !== undefined
      && readback.id === created.id
      && readback.revision === created.revision
      && readback.phase === 'active'
      && readback.activation === 'armed'
      && readback.objective.startsWith(marker)
    if (!ok) {
      throw new BridgeError(500, 'readback-mismatch', 'goal 创建后的回读与预期不符', {
        created: { id: created.id, revision: created.revision },
        goal: readback === undefined ? undefined : goalView(readback),
      })
    }
    return { action: 'created', goal: goalView(readback), session: agent.id }
  }

  return { ensureGoal, config }
}

/** Minimal JSON reply with no-store and no CORS surface. */
function reply(res, status, value) {
  const body = JSON.stringify(value)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(body)
}

/** Atomic descriptor write: only the bridge that owns this token writes it. */
async function writeDescriptor(config, descriptor) {
  await mkdir(dirname(config.descriptorPath), { recursive: true })
  const temporary = join(dirname(config.descriptorPath), `${process.pid}-${randomBytes(4).toString('hex')}.tmp`)
  await writeFile(temporary, `${JSON.stringify(descriptor, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await rename(temporary, config.descriptorPath)
}

/** Remove the descriptor only when it still carries this instance's token. */
async function releaseDescriptor(config, token) {
  try {
    const value = JSON.parse(await readFile(config.descriptorPath, 'utf8'))
    if (value === null || typeof value !== 'object' || typeof value.token !== 'string') return
    if (!sameToken(value.token, token)) return
    await rm(config.descriptorPath, { force: true })
  } catch {
    /* already gone or unreadable: nothing this instance is allowed to remove */
  }
}

/** Wait briefly for the webserver to finish listening; a never-listening host fails the mount. */
async function waitForPort(ctx, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const port = ctx.webServer?.port
    if (Number.isSafeInteger(port) && port > 0) return port
    if (Date.now() >= deadline) throw new Error('topic-admission: webServer 在 10s 内没有监听端口，拒绝挂载')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

export async function apply(ctx, raw) {
  const config = settings(raw)
  const admission = createAdmission(ctx, config)
  const prefix = config.routePrefix
  const port = await waitForPort(ctx)
  const endpoint = `http://127.0.0.1:${port}${prefix}`
  if (config.endpoint !== undefined && config.endpoint !== endpoint) {
    throw new Error(`topic-admission: config.endpoint "${config.endpoint}" 与实监听 "${endpoint}" 不一致`)
  }
  const token = randomBytes(32).toString('base64url')

  function dispatch(req) {
    const pathname = new URL(req.url ?? '/', 'http://x').pathname
    if (!pathname.startsWith(prefix)) return undefined
    const rest = pathname.slice(prefix.length)
    if (rest === '/health' && req.method === 'GET') return 'health'
    if (rest === '/ensure-goal' && req.method === 'POST') return 'ensure-goal'
    if (rest === '/ensure-goal' || rest === '/health') throw new BridgeError(405, 'method-not-allowed', '方法不允许')
    return undefined
  }

  async function handle(req, res) {
    try {
      const verb = dispatch(req)
      if (verb === undefined) throw new BridgeError(404, 'not-found', '未知桥接路径')
      const remote = req.socket?.remoteAddress
      if (typeof remote !== 'string' || !LOOPBACK.has(remote)) {
        throw new BridgeError(403, 'non-loopback', '只接受本机回环连接')
      }
      if (req.headers?.origin !== undefined) throw new BridgeError(403, 'origin-forbidden', '浏览器来源不允许调用宿主桥')
      const presented = bearerOf(req)
      if (typeof presented !== 'string' || !sameToken(presented, token)) {
        throw new BridgeError(401, 'unauthorized', 'token 缺失或不匹配')
      }
      if (verb === 'health') {
        reply(res, 200, { ok: true, plugin: name, version: VERSION, protocol: PROTOCOL, pid: process.pid, endpoint })
        return
      }
      const type = req.headers?.['content-type']
      if (typeof type !== 'string' || !type.toLowerCase().startsWith('application/json')) {
        throw new BridgeError(415, 'unsupported-media-type', 'Content-Type 必须是 application/json')
      }
      const rawBody = await readBody(req, config.bodyLimitBytes)
      let body
      try {
        body = JSON.parse(rawBody)
      } catch {
        throw invalid('请求体不是合法 JSON')
      }
      const payload = requestOf(body, config)
      const result = admission.ensureGoal(payload)
      reply(res, 200, { ok: true, session: result.session, topic: payload.topic, goal: result.goal, action: result.action })
    } catch (error) {
      if (error instanceof BridgeError) {
        reply(res, error.status, { ok: false, code: error.code, message: error.message, ...error.extra })
        return
      }
      reply(res, 500, { ok: false, code: 'internal', message: error?.message ?? String(error) })
    }
  }

  ctx.provide('topicAdmission', {
    version: VERSION,
    protocol: PROTOCOL,
    endpoint,
    ensureGoal: admission.ensureGoal,
    config,
  })
  // Publish the descriptor before serving: a failed write fails the mount, so callers never see a bridge.
  await writeDescriptor(config, {
    protocol: PROTOCOL,
    endpoint,
    token,
    createdAt: new Date().toISOString(),
    projectRoot: config.projectRoot,
    pid: process.pid,
    version: VERSION,
  })
  const dispose = ctx.webServer.register({ kind: 'prefix', path: prefix, handler: handle })
  ctx.effect(() => async () => {
    dispose()
    await releaseDescriptor(config, token)
  })
  ctx.logger?.info?.(`topic-admission: 已挂载 ${endpoint}（projectRoot=${config.projectRoot}）`)
  return { endpoint, ensureGoal: admission.ensureGoal }
}
