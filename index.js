/**
 * ssh_pure host plugin (v2).
 *
 * Per-session, per-endpoint SSH execution for DSH.  Every configured address is
 * an official exec-host route; the user opts a session into one route explicitly
 * from the session header.  This plugin watches every route independently.
 * Only agents whose own selection uses a failed route are interrupted.  Local
 * sessions and sessions on other healthy routes are never touched.
 */
import { createRequire, syncBuiltinESMExports } from 'node:module'
import * as nodeFs from 'node:fs/promises'
import * as nodePath from 'node:path'
import * as nodeOs from 'node:os'
import { randomUUID } from 'node:crypto'

const nodeRequire = createRequire(import.meta.url)
const V8_COMPAT_KEY = Symbol.for('ssh_pure.v8WireCompatibility.v1')
// The Node releases supported by the official DSH daemon (24.22.3 and 26.x)
// serialize their IPC envelopes with ValueSerializer header 15. Electron 44's
// Node 24 runtime reports Node 24.22.3 but embeds V8 15.2, whose serializer
// writes header 16. Only that byte differs for the DSH control messages we
// round-trip tested; see README for the narrow compatibility layer below.
const OFFICIAL_DAEMON_WIRE_VERSION = 15

export const name = 'ssh_pure'
export const inject = ['execHosts', 'toolExecHosts', 'agents', 'sessions', 'tools', 'workingDirectory', 'storageDomain', 'workspaceRegistry']

const VERSION = '2.6.0'
const PREFIX = 'ssh-pure:'
const LEGACY_HANDLE = 'ssh-pure'
const STATUS_PATH = '/ssh-pure/status'
const CONFIG_PATH = '/ssh-pure/config'
const SELECT_PATH = '/ssh-pure/select'
const BROWSE_PATH = '/ssh-pure/browse'
const LOCAL_DIRECTORY_PATH = '/ssh-pure/local-directory'
const REMOTE_WORKSPACE_PATH = '/ssh-pure/workspaces/remote'
const BINDING_DOMAIN = 'ssh_pure_workspaces'
const LIST_LIMIT = 500
const BODY_LIMIT = 262144
// billion-context's context tools call its local proxy using the owning session
// id; they do not use exec.host or exec.cwd. Its older tool definitions omit
// DSH's host marker, so the execution-host registry would reject them as
// local-only while a session is remote. These are the six tools it registers.
const CONTEXT_TOOL_NAMES = Object.freeze([
  'compress', 'decompress', 'search_context', 'acp_status', 'acp_cache', 'acp_read_original_image',
])

const DEFAULT_CONFIG = {
  version: 1,
  heartbeatMs: 2000,
  probeTimeoutMs: 8000,
  failureLimit: 1,
  retryMs: 2000,
  initialTimeoutMs: 90000,
  reconnectTimeoutMs: 30000,
  registrationWaitMs: 15000,
  // No endpoint is configured by default. Each installation starts in local mode.
  servers: [],
}

const LIMITS = {
  heartbeatMs: [250, 60000],
  probeTimeoutMs: [500, 120000],
  failureLimit: [1, 100],
  retryMs: [250, 60000],
  initialTimeoutMs: [1000, 600000],
  reconnectTimeoutMs: [500, 600000],
  registrationWaitMs: [500, 120000],
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function describeError(error) {
  if (error === null || error === undefined) return 'unknown error'
  const code = error && typeof error === 'object' && error.code ? String(error.code) + ': ' : ''
  const message = error && typeof error === 'object' && error.message ? String(error.message) : String(error)
  return (code + message).split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').slice(0, 800)
}

/** Install the narrow node:v8 wire-version bridge before the official provider loads.
 *  DSH's exec-host code imports serialize/deserialize from node:v8. Its daemon
 *  runs a standard Node release; on the Electron desktop host the two V8
 *  versions can disagree on the one-byte serialization version header.
 *  The bridge is reference-counted across plugin reloads and is fully restored
 *  on unload. It touches no other part of the protocol. */
function installV8Compatibility(log) {
  let state = globalThis[V8_COMPAT_KEY]
  if (state) {
    state.users++
    return state
  }
  const v8 = nodeRequire('node:v8')
  const originalSerialize = v8.serialize
  const originalDeserialize = v8.deserialize
  if (typeof originalSerialize !== 'function' || typeof originalDeserialize !== 'function') return null
  const marker = Buffer.from(originalSerialize(null))
  if (marker.length < 2 || marker[0] !== 0xff) return null
  const localVersion = marker[1]
  state = {
    users: 1,
    localVersion,
    wireVersion: localVersion === OFFICIAL_DAEMON_WIRE_VERSION ? localVersion : OFFICIAL_DAEMON_WIRE_VERSION,
    learnedVersion: null,
    originalSerialize,
    originalDeserialize,
    serialize(value) {
      const encoded = originalSerialize(value)
      if (state.wireVersion !== state.localVersion && encoded.length > 1 && encoded[0] === 0xff) encoded[1] = state.wireVersion
      return encoded
    },
    deserialize(bytes) {
      try {
        const value = originalDeserialize(bytes)
        if (bytes && bytes.length > 1 && bytes[0] === 0xff) state.learnedVersion = bytes[1]
        return value
      } catch (error) {
        if (!bytes || bytes.length < 2 || bytes[0] !== 0xff || bytes[1] === state.localVersion) throw error
        // A peer on a different but compatible V8 can send its own header.
        // Retry on a private copy after translating only the version byte.
        const translated = Buffer.from(bytes)
        translated[1] = state.localVersion
        try {
          const value = originalDeserialize(translated)
          state.learnedVersion = bytes[1]
          state.wireVersion = bytes[1]
          return value
        } catch { throw error }
      }
    },
  }
  v8.serialize = state.serialize
  v8.deserialize = state.deserialize
  syncBuiltinESMExports()
  globalThis[V8_COMPAT_KEY] = state
  log('info', 'V8 wire compatibility active: local header ' + localVersion + ', standard-Node header ' + state.wireVersion)
  return state
}

function removeV8Compatibility(state, log) {
  if (!state) return
  state.users--
  if (state.users > 0) return
  const v8 = nodeRequire('node:v8')
  if (v8.serialize === state.serialize) v8.serialize = state.originalSerialize
  if (v8.deserialize === state.deserialize) v8.deserialize = state.originalDeserialize
  syncBuiltinESMExports()
  if (globalThis[V8_COMPAT_KEY] === state) delete globalThis[V8_COMPAT_KEY]
  log('info', 'V8 wire compatibility restored')
}

function cleanText(value, label, maxLength, allowSpaces) {
  if (typeof value !== 'string') throw new Error(label + ' must be a string')
  const text = value.trim()
  if (!text) throw new Error(label + ' is required')
  if (text.length > maxLength) throw new Error(label + ' is too long (max ' + maxLength + ')')
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index)
    if (code < 32 || code === 127) throw new Error(label + ' contains a control character')
    if (!allowSpaces && code === 32) throw new Error(label + ' must not contain whitespace')
  }
  return text
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new Error(label + ' must be a string')
  const text = value.trim()
  if (text.length > maxLength) throw new Error(label + ' is too long (max ' + maxLength + ')')
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index)
    if (code < 32 || code === 127) throw new Error(label + ' contains a control character')
  }
  return text
}

function checkId(value, label) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(value)) {
    throw new Error(label + ' must match /^[a-z0-9][a-z0-9_-]{0,47}$/')
  }
  return value
}

/** Return a usable absolute POSIX directory, or null for a non-path value. */
function asRemoteDirectory(value) {
  if (typeof value !== 'string') return null
  const cwd = value.trim()
  if (!cwd || cwd.length > 4096 || cwd.charCodeAt(0) !== 47) return null
  for (let index = 0; index < cwd.length; index++) {
    const code = cwd.charCodeAt(index)
    if (code < 32 || code === 127) return null
  }
  return cwd
}

function sameRemoteDirectory(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const trim = (value) => value.length > 1 ? (value.replace(/\/+$/, '') || '/') : value
  return trim(left) === trim(right)
}

/** Validate and normalize the raw plugin config. Throws a readable error on bad input. */
function normalizeConfig(input) {
  if (input === undefined || input === null) input = {}
  if (!isObject(input)) throw new Error('ssh_pure config must be an object')
  if (hasOwn(input, 'version') && input.version !== undefined && Number(input.version) !== 1) {
    throw new Error('ssh_pure config version must be 1')
  }
  const out = { version: 1 }
  for (const key of Object.keys(LIMITS)) {
    const raw = hasOwn(input, key) ? input[key] : DEFAULT_CONFIG[key]
    if (typeof raw !== 'number' && typeof raw !== 'string') {
      throw new Error(key + ' must be an integer between ' + LIMITS[key][0] + ' and ' + LIMITS[key][1])
    }
    const number = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isInteger(number) || number < LIMITS[key][0] || number > LIMITS[key][1]) {
      throw new Error(key + ' must be an integer between ' + LIMITS[key][0] + ' and ' + LIMITS[key][1])
    }
    out[key] = number
  }
  const sourceServers = hasOwn(input, 'servers') ? input.servers : DEFAULT_CONFIG.servers
  if (!Array.isArray(sourceServers)) throw new Error('servers must be an array')
  if (sourceServers.length > 64) throw new Error('at most 64 servers are supported')
  const seenServerIds = new Set()
  out.servers = []
  for (let serverIndex = 0; serverIndex < sourceServers.length; serverIndex++) {
    const server = sourceServers[serverIndex]
    if (!isObject(server)) throw new Error('servers[' + serverIndex + '] must be an object')
    const id = checkId(server.id, 'servers[' + serverIndex + '].id')
    if (seenServerIds.has(id)) throw new Error('duplicate server id: ' + id)
    seenServerIds.add(id)
    const name = cleanText(server.name, 'server ' + id + ' name', 100, true)
    const defaultCwd = cleanText(server.defaultCwd, 'server ' + id + ' defaultCwd', 1000, true)
    if (!defaultCwd.startsWith('/')) throw new Error('server ' + id + ' defaultCwd must be an absolute POSIX path')
    const hostKey = optionalText(server.hostKey, 'server ' + id + ' hostKey', 500)
    if (hostKey && !hostKey.startsWith('SHA256:')) throw new Error('server ' + id + ' hostKey must start with SHA256:')
    const node = optionalText(server.node, 'server ' + id + ' node', 1000)
    if (!Array.isArray(server.endpoints) || server.endpoints.length === 0 || server.endpoints.length > 64) {
      throw new Error('server ' + id + ' must have between 1 and 64 endpoints')
    }
    const seenEndpointIds = new Set()
    const endpoints = []
    for (let endpointIndex = 0; endpointIndex < server.endpoints.length; endpointIndex++) {
      const endpoint = server.endpoints[endpointIndex]
      if (!isObject(endpoint)) throw new Error('server ' + id + ' endpoints[' + endpointIndex + '] must be an object')
      const endpointId = checkId(endpoint.id, 'server ' + id + ' endpoint id')
      if (seenEndpointIds.has(endpointId)) throw new Error('duplicate endpoint id in server ' + id + ': ' + endpointId)
      seenEndpointIds.add(endpointId)
      const label = cleanText(endpoint.label, 'endpoint ' + id + ':' + endpointId + ' label', 100, true)
      const target = cleanText(endpoint.target, 'endpoint ' + id + ':' + endpointId + ' target', 200, false)
      if (target.startsWith('-')) throw new Error('endpoint ' + id + ':' + endpointId + ' target must not start with -')
      const address = cleanText(endpoint.address, 'endpoint ' + id + ':' + endpointId + ' address', 200, false)
      endpoints.push({ id: endpointId, label, target, address })
    }
    out.servers.push({ id, name, defaultCwd, hostKey, node, endpoints })
  }
  return out
}

/** Validate a durable workspace binding read from our own storage domain. */
function normalizeStoredBinding(value) {
  if (!isObject(value)) throw new Error('ssh_pure workspace binding must be an object')
  const serverId = checkId(value.serverId, 'workspace binding serverId')
  const endpointId = checkId(value.endpointId, 'workspace binding endpointId')
  const cwd = asRemoteDirectory(value.cwd)
  if (!cwd) throw new Error('workspace binding cwd must be an absolute POSIX path')
  if (typeof value.boundAt !== 'number' || !Number.isFinite(value.boundAt) || value.boundAt < 0) throw new Error('workspace binding boundAt is invalid')
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt) || value.updatedAt < 0) throw new Error('workspace binding updatedAt is invalid')
  if (!Array.isArray(value.claimedSessionIds) || value.claimedSessionIds.length > 10000) throw new Error('workspace binding claimedSessionIds is invalid')
  const claimedSessionIds = []
  for (const id of value.claimedSessionIds) {
    if (typeof id !== 'string' || id.length === 0 || id.length > 256) throw new Error('workspace binding claimed session id is invalid')
    if (!claimedSessionIds.includes(id)) claimedSessionIds.push(id)
  }
  return { serverId, endpointId, cwd, boundAt: value.boundAt, updatedAt: value.updatedAt, claimedSessionIds }
}

export function apply(ctx, rawPluginConfig) {
  let disposed = false
  const lifetime = new AbortController()
  const activeAttempts = new Set()
  const guardRecords = new Map()
  const endpoints = []
  const byHandle = new Map()
  const contextToolPatches = new Map()
  let contextToolState = { independent: [], missing: Array.from(CONTEXT_TOOL_NAMES) }
  let contextToolSummary = ''
  let remoteBashState = { registered: false, state: 'starting', error: null }
  let bashGuardDisposer = null
  let blockedSteps = 0
  let configError = null
  let runtimeConfig
  let pluginEntry = null
  let v8Compatibility = null
  let bindingDomain = null
  let bindingTable = null
  let bindingReady = false
  let bindingError = null
  let bindingInit = null
  let bindingTimer = null
  let reconciling = false
  const bindings = new Map()
  const autoErrors = new Map()
  try { pluginEntry = ctx.fiber && ctx.fiber.entry ? ctx.fiber.entry : null } catch {}

  try {
    runtimeConfig = normalizeConfig(rawPluginConfig)
  } catch (error) {
    configError = describeError(error)
    runtimeConfig = normalizeConfig({})
  }

  function log(level, message) {
    try {
      const logger = ctx.logger
      const line = '[ssh_pure] ' + message
      if (logger && typeof logger[level] === 'function') logger[level](line)
      else if (level === 'warn' || level === 'error') console.error(line)
    } catch {}
  }

  // Compatibility for billion-context releases which omit ToolDefinition.host.
  // DSH's exec-host style has already derived copies (definition.origin -> root)
  // before tools/change reaches us. Mark every definition in that chain as
  // independent; keep the original descriptors so unloading ssh_pure leaves no
  // mutation behind. Anything with an explicit host (bound/local-only) is left
  // alone, and the execute marker keeps an unrelated same-named tool untouched.
  function syncContextTools() {
    const independent = []
    const missing = []
    for (const name of CONTEXT_TOOL_NAMES) {
      let offered
      try { offered = ctx.tools.get(name) } catch { missing.push(name); continue }
      if (!offered || typeof offered !== 'object') { missing.push(name); continue }
      if (offered.host === 'independent') { independent.push(name); continue }

      const chain = []
      const seen = new Set()
      let current = offered
      while (current !== null && typeof current === 'object' && !seen.has(current)) {
        seen.add(current)
        chain.push(current)
        try { current = current.origin } catch { break }
      }
      const root = chain[chain.length - 1]
      let isBillionContext = root.host === 'independent'
      if (!isBillionContext) {
        try {
          isBillionContext = root.host === undefined
            && root.resolveHost === undefined
            && typeof root.execute === 'function'
            && Function.prototype.toString.call(root.execute).includes('bili: proxy is down')
        } catch {}
      }
      if (!isBillionContext) { missing.push(name); continue }

      let applied = true
      for (const definition of chain) {
        if (definition.host === 'independent') continue
        if (definition.host !== undefined) { applied = false; break }
        const previous = Object.getOwnPropertyDescriptor(definition, 'host')
        try {
          Object.defineProperty(definition, 'host', {
            value: 'independent', writable: true, enumerable: true, configurable: true,
          })
          if (!contextToolPatches.has(definition)) contextToolPatches.set(definition, previous)
        } catch { applied = false; break }
      }
      if (applied && offered.host === 'independent') independent.push(name)
      else missing.push(name)
    }
    contextToolState = { independent, missing }
    const summary = independent.join(',')
    if (summary !== contextToolSummary) {
      contextToolSummary = summary
      if (independent.length > 0) log('info', 'context tools can run with a remote session: ' + summary)
    }
  }

  function restoreContextTools() {
    for (const [definition, previous] of Array.from(contextToolPatches.entries())) {
      contextToolPatches.delete(definition)
      try {
        const current = Object.getOwnPropertyDescriptor(definition, 'host')
        if (!current || current.value !== 'independent') continue
        if (previous === undefined) delete definition.host
        else Object.defineProperty(definition, 'host', previous)
      } catch (error) {
        log('warn', 'could not restore a context tool host marker: ' + describeError(error))
      }
    }
  }

  // The official bash tool declares host: 'bound' and has a real remote
  // execution path through the official exec-host API. Load it only when no
  // bash definition exists, then deny its local branch: local Windows still
  // uses pwsh, and a remote session must never fall back to a local command.
  async function startRemoteBash() {
    const existing = ctx.tools.get('bash')
    if (existing !== undefined) {
      const message = 'a bash tool is already registered'
      remoteBashState = { registered: false, state: 'unavailable', error: message }
      log('warn', 'remote bash not loaded: ' + message)
      return
    }
    const required = ['shell', 'systemPrompt', 'shellEnv', 'workingDirectory']
    const missing = required.filter((service) => ctx.get(service) === undefined)
    if (missing.length > 0) throw new Error('missing DSH services: ' + missing.join(', '))
    const bashPlugin = await ctx.loader.import('@deepseek-ai/dsh-tool-bash')
    if (disposed) return
    if (ctx.tools.get('bash') !== undefined) {
      const message = 'a bash tool was registered while ssh_pure was loading it'
      remoteBashState = { registered: false, state: 'unavailable', error: message }
      log('warn', 'remote bash not loaded: ' + message)
      return
    }
    const child = ctx.plugin(bashPlugin, {})
    await child
    if (disposed) return
    const offered = ctx.tools.get('bash')
    if (!offered || offered.host !== 'bound') throw new Error('the loaded bash tool does not declare host: bound')
    bashGuardDisposer = ctx.tools.guard((execution) => {
      if (execution.name === 'bash' && execution.host === undefined) {
        return 'ssh_pure: bash is available only in a session explicitly bound to an SSH endpoint. Use pwsh for commands on the local host, or select a connected SSH endpoint beside the session title first.'
      }
      return undefined
    })
    remoteBashState = { registered: true, state: 'ready', error: null }
    log('info', 'remote bash tool registered (host: bound; local calls denied)')
  }

  function stopRemoteBash() {
    if (bashGuardDisposer) {
      try { bashGuardDisposer() } catch {}
      bashGuardDisposer = null
    }
    remoteBashState = { registered: false, state: 'stopped', error: null }
  }

  for (const server of runtimeConfig.servers) {
    for (const endpoint of server.endpoints) {
      const record = {
        handle: PREFIX + server.id + ':' + endpoint.id,
        serverId: server.id,
        serverName: server.name,
        endpointId: endpoint.id,
        label: endpoint.label,
        target: endpoint.target,
        address: endpoint.address,
        defaultCwd: server.defaultCwd,
        hostKey: server.hostKey,
        node: server.node,
        phase: 'connecting',
        changedAt: Date.now(),
        lastAttemptAt: null,
        lastProbeAt: null,
        lastOkAt: null,
        lastError: null,
        remoteHome: null,
        consecutiveFailures: 0,
        registrationError: null,
      }
      endpoints.push(record)
      byHandle.set(record.handle, record)
    }
  }

  // workspace-root/change events keep the chosen host cwd in the session log.
  // For local -> remote round trips or endpoint switches, recover the most
  // recent directory explicitly used on this same server and session.
  async function rememberedRemoteCwd(session, serverId) {
    if (!session || typeof session.readEvents !== 'function') return null
    let events = []
    try { events = await session.readEvents(0, session.seq) } catch (error) {
      log('warn', 'could not read session history for its previous ssh_pure cwd: ' + describeError(error))
      return null
    }
    const prefix = PREFIX + serverId + ':'
    for (let index = events.length - 1; index >= 0; index--) {
      const event = events[index]
      if (!event || event.type !== 'workspace-root/change' || !event.data) continue
      const host = event.data.host
      if (!host || typeof host.id !== 'string' || !host.id.startsWith(prefix)) continue
      const cwd = asRemoteDirectory(host.cwd)
      if (cwd) return cwd
    }
    return null
  }

  async function chooseRemoteCwd(session, record, requestedCwd) {
    if (requestedCwd !== null) return { cwd: requestedCwd, source: 'requested' }
    let current = null
    try { current = ctx.toolExecHosts.selectionOf(session) } catch {}
    const currentRecord = current ? byHandle.get(current.host) : null
    if (currentRecord && currentRecord.serverId === record.serverId) {
      const currentCwd = asRemoteDirectory(current.cwd)
      if (currentCwd) return { cwd: currentCwd, source: 'current' }
    }
    const pending = pendingBindingFor(session)
    if (pending && pending.binding.serverId === record.serverId) {
      const rememberedCwd = asRemoteDirectory(pending.binding.cwd)
      if (rememberedCwd) return { cwd: rememberedCwd, source: 'workspace' }
    }
    const remembered = await rememberedRemoteCwd(session, record.serverId)
    if (remembered) return { cwd: remembered, source: 'remembered' }
    const fallback = asRemoteDirectory(record.defaultCwd) || asRemoteDirectory(record.remoteHome)
    return fallback ? { cwd: fallback, source: 'default' } : null
  }

  const probe = ctx.execHosts.define(
    async function sshPureProbe(_args) { return { at: Date.now() } },
    {
      result: {
        safeParse(value) {
          if (value !== null && typeof value === 'object' && typeof value.at === 'number' && Number.isFinite(value.at)) {
            return { success: true, data: value }
          }
          return { success: false, error: new Error('invalid ssh_pure heartbeat response') }
        },
      },
    },
  )

  // Read one directory on the selected daemon. This function is serialized and
  // sent to the Linux exec host; it cannot touch the Windows host filesystem.
  async function sshPureListDirectory(request, host) {
    if (typeof request.path !== 'string' || request.path.charAt(0) !== '/') throw new Error('remote directory must be an absolute POSIX path')
    const canonical = await host.fs.realpath(request.path)
    const info = await host.fs.stat(canonical)
    if (!info.isDirectory()) throw new Error('not a directory: ' + request.path)
    const raw = await host.fs.readdir(canonical, { withFileTypes: true })
    const names = raw.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort((a, b) => a < b ? -1 : a > b ? 1 : 0)
    const limit = Math.max(1, Math.min(2000, Number(request.limit) || 500))
    const parts = canonical.split('/').filter(Boolean)
    const crumbs = [{ name: '/', path: '/', hidden: false }]
    let current = ''
    for (const part of parts) {
      current += '/' + part
      crumbs.push({ name: part, path: current, hidden: part.startsWith('.') })
    }
    const entries = names.slice(0, limit).map((name) => ({ name, path: current === '/' ? '/' + name : current + '/' + name, hidden: name.startsWith('.') }))
    return { path: canonical, crumbs, entries, truncated: names.length > limit }
  }

  const listRemoteDirectories = ctx.execHosts.define(sshPureListDirectory, {
    result: {
      safeParse(value) {
        if (isObject(value) && typeof value.path === 'string' && Array.isArray(value.crumbs) && Array.isArray(value.entries) && typeof value.truncated === 'boolean') {
          return { success: true, data: value }
        }
        return { success: false, error: new Error('invalid ssh_pure remote directory listing') }
      },
    },
  })

  async function requestRemoteListing(record, inputPath) {
    if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + record.handle)
    const raw = inputPath === undefined || inputPath === null || inputPath === '' ? (record.remoteHome || record.defaultCwd) : inputPath
    if (typeof raw !== 'string') throw httpError(400, 'path must be a string')
    const path = asRemoteDirectory(raw)
    if (!path) throw httpError(400, 'path must be an absolute POSIX path without control characters')
    const controller = new AbortController()
    activeAttempts.add(controller)
    const onLifetime = () => controller.abort(new Error('ssh_pure plugin disposed'))
    lifetime.signal.addEventListener('abort', onLifetime, { once: true })
    const timeoutMs = Math.max(5000, Math.min(30000, runtimeConfig.probeTimeoutMs * 2))
    const timer = setTimeout(() => controller.abort(new Error('ssh_pure remote directory request timed out')), timeoutMs)
    try {
      const listing = await listRemoteDirectories(record.handle, { path, limit: LIST_LIMIT }, { signal: controller.signal })
      if (record.remoteHome) listing.home = record.remoteHome
      return listing
    } catch (error) {
      if (error && error.httpStatus) throw error
      throw httpError(502, 'could not list remote directory: ' + describeError(error))
    } finally {
      clearTimeout(timer)
      lifetime.signal.removeEventListener('abort', onLifetime)
      activeAttempts.delete(controller)
    }
  }

  function bindingHandle(binding) {
    return PREFIX + binding.serverId + ':' + binding.endpointId
  }

  function workspaceOfSession(session) {
    if (!session || session.id === undefined) return null
    let list = []
    try { list = ctx.workspaceRegistry.list() } catch { return null }
    const id = String(session.id)
    for (const workspace of list) {
      let ids = []
      try { ids = Array.from(workspace.sessionIds || []) } catch {}
      if (ids.some((candidate) => String(candidate) === id)) return workspace
    }
    return null
  }

  function bindingEligible(binding, session) {
    if (binding.claimedSessionIds.includes(String(session.id))) return true
    const created = session.header && session.header.createdAt
    return typeof created === 'number' && Number.isFinite(created) && created >= binding.boundAt
  }

  function pendingBindingFor(session) {
    if (!bindingReady) return null
    const workspace = workspaceOfSession(session)
    if (!workspace) return null
    const binding = bindings.get(String(workspace.id))
    if (!binding || !bindingEligible(binding, session)) return null
    const record = byHandle.get(bindingHandle(binding)) || null
    return { workspace, binding, record }
  }

  async function storeBinding(workspaceId, value) {
    const record = normalizeStoredBinding(value)
    if (!bindingReady || !bindingTable) throw new Error('ssh_pure workspace binding storage is unavailable: ' + (bindingError || 'not ready'))
    await bindingTable.put(workspaceId, record)
    bindings.set(workspaceId, record)
    bindingError = null
    return record
  }

  async function removeBinding(workspaceId) {
    if (!bindingReady || !bindingTable) throw new Error('ssh_pure workspace binding storage is unavailable: ' + (bindingError || 'not ready'))
    await bindingTable.delete(workspaceId)
    bindings.delete(workspaceId)
    for (const id of Array.from(autoErrors.keys())) {
      const session = ctx.sessions.get(id)
      if (!session || !pendingBindingFor(session)) autoErrors.delete(id)
    }
  }

  async function bootstrapWorkspaceBindings() {
    let workspaces = []
    try { workspaces = ctx.workspaceRegistry.list() } catch (error) { log('warn', 'could not inspect workspaces for migrated bindings: ' + describeError(error)); return }
    const now = Date.now()
    for (const workspace of workspaces) {
      if (disposed) return
      const id = String(workspace.id)
      if (bindings.has(id)) continue
      let chosen = null
      for (const sessionId of Array.from(workspace.sessionIds || [])) {
        const session = ctx.sessions.get(sessionId)
        if (!session) continue
        let selection = null
        try { selection = ctx.toolExecHosts.selectionOf(session) } catch {}
        if (!selection || !byHandle.has(selection.host)) continue
        const cwd = asRemoteDirectory(selection.cwd)
        if (cwd) chosen = { host: selection.host, cwd }
      }
      if (!chosen) continue
      const record = byHandle.get(chosen.host)
      const claimedSessionIds = []
      for (const sessionId of Array.from(workspace.sessionIds || [])) {
        const session = ctx.sessions.get(sessionId)
        if (!session) continue
        let selection = null
        try { selection = ctx.toolExecHosts.selectionOf(session) } catch {}
        if (selection && selection.host === chosen.host && sameRemoteDirectory(selection.cwd, chosen.cwd)) claimedSessionIds.push(String(session.id))
      }
      try {
        await storeBinding(id, { serverId: record.serverId, endpointId: record.endpointId, cwd: chosen.cwd, boundAt: now, updatedAt: now, claimedSessionIds })
        log('info', 'migrated remote folder binding for workspace ' + id + ' -> ' + record.handle + ' ' + chosen.cwd)
      } catch (error) { log('warn', 'could not migrate workspace binding ' + id + ': ' + describeError(error)) }
    }
  }

  async function rememberWorkspaceSelection(session, record, cwd) {
    const workspace = workspaceOfSession(session)
    if (!workspace) return null
    const id = String(workspace.id)
    const existing = bindings.get(id)
    const now = Date.now()
    const claimedSessionIds = existing ? existing.claimedSessionIds.slice() : []
    const sessionId = String(session.id)
    if (!claimedSessionIds.includes(sessionId)) claimedSessionIds.push(sessionId)
    const next = normalizeStoredBinding({
      serverId: record.serverId, endpointId: record.endpointId, cwd,
      boundAt: existing ? existing.boundAt : now, updatedAt: now, claimedSessionIds,
    })
    await storeBinding(id, next)
    autoErrors.delete(sessionId)
    log('info', 'workspace ' + id + ' remembers ' + record.handle + ' ' + cwd)
    scheduleWorkspaceReconcile(0)
    return next
  }

  async function forgetWorkspaceSelection(session) {
    const workspace = workspaceOfSession(session)
    if (!workspace) return null
    const id = String(workspace.id)
    const existed = bindings.has(id)
    await removeBinding(id)
    log('info', 'workspace ' + id + ' unbound from ssh_pure' + (existed ? '' : ' (no stored binding)'))
    return id
  }

  async function reconcileWorkspaceBindings() {
    if (disposed || !bindingReady || reconciling) return
    reconciling = true
    try {
      for (const [workspaceId, binding] of Array.from(bindings.entries())) {
        if (disposed) return
        let workspace
        try { workspace = ctx.workspaceRegistry.get(workspaceId) } catch {}
        if (!workspace) continue
        const record = byHandle.get(bindingHandle(binding)) || null
        for (const sessionId of Array.from(workspace.sessionIds || [])) {
          if (disposed) return
          const session = ctx.sessions.get(sessionId)
          if (!session) continue
          let selection = null
          try { selection = ctx.toolExecHosts.selectionOf(session) } catch { continue }
          if (selection) continue
          if (!bindingEligible(binding, session)) continue
          const sid = String(session.id)
          if (!record) {
            autoErrors.set(sid, { message: 'remembered ssh_pure endpoint is no longer configured', at: Date.now() })
            continue
          }
          if (record.phase !== 'connected') continue
          const previousError = autoErrors.get(sid)
          if (previousError && Date.now() - previousError.at < Math.max(500, runtimeConfig.retryMs)) continue
          try {
            const selected = await ctx.toolExecHosts.set(session, { host: record.handle, cwd: binding.cwd })
            if (disposed) return
            if (!selected || selected.host !== record.handle) throw new Error('the session did not retain the remembered ssh_pure endpoint')
            autoErrors.delete(sid)
            const current = bindings.get(workspaceId)
            if (current && bindingHandle(current) === record.handle && sameRemoteDirectory(current.cwd, binding.cwd) && !current.claimedSessionIds.includes(sid)) {
              try { await storeBinding(workspaceId, { ...current, claimedSessionIds: current.claimedSessionIds.concat(sid) }) }
              catch (error) { log('warn', 'could not claim auto-bound session ' + sid + ': ' + describeError(error)) }
            }
            log('info', 'auto-applied remembered workspace ' + workspaceId + ' to session ' + sid + ' -> ' + record.handle + ' ' + binding.cwd)
          } catch (error) {
            if (disposed) return
            const message = describeError(error)
            autoErrors.set(sid, { message, at: Date.now() })
            log('warn', 'remembered workspace binding could not be applied to session ' + sid + ': ' + message)
          }
        }
      }
    } finally { reconciling = false }
  }

  function scheduleWorkspaceReconcile(delay) {
    if (disposed || bindingTimer !== null) return
    bindingTimer = setTimeout(() => {
      bindingTimer = null
      if (disposed) return
      void reconcileWorkspaceBindings().catch((error) => log('warn', 'workspace binding reconciliation failed: ' + describeError(error))).finally(() => {
        scheduleWorkspaceReconcile(Math.max(250, Math.min(runtimeConfig.retryMs, 2000)))
      })
    }, typeof delay === 'number' ? delay : Math.max(250, Math.min(runtimeConfig.retryMs, 2000)))
  }

  async function initializeWorkspaceBindings() {
    if (bindingReady) return
    if (bindingInit) return bindingInit
    bindingInit = (async () => {
      const service = ctx.get('storageDomain')
      if (!service || typeof service.open !== 'function') throw new Error('storageDomain service is unavailable')
      const domain = await service.open({
        name: BINDING_DOMAIN, version: 1,
        tables: { bindings: { valueSchema: { parse(value) { return normalizeStoredBinding(value) } } } },
      })
      if (disposed) { await domain.close(); return }
      bindingDomain = domain
      bindingTable = domain.table('bindings')
      bindings.clear()
      for (const [workspaceId, record] of bindingTable.entries()) bindings.set(String(workspaceId), record)
      bindingReady = true
      bindingError = null
      log('info', 'opened workspace binding storage (' + bindings.size + ' remembered folders)')
      await bootstrapWorkspaceBindings()
      if (!disposed) scheduleWorkspaceReconcile(0)
    })()
    try { await bindingInit } catch (error) {
      bindingError = describeError(error)
      log('warn', 'workspace binding storage is unavailable: ' + bindingError)
    }
  }


  function sleep(ms) {
    return new Promise((resolve) => {
      if (disposed || lifetime.signal.aborted) { resolve(); return }
      let timer
      const finish = () => {
        clearTimeout(timer)
        lifetime.signal.removeEventListener('abort', finish)
        resolve()
      }
      timer = setTimeout(finish, ms)
      lifetime.signal.addEventListener('abort', finish, { once: true })
    })
  }

  function markConnected(record) {
    const changed = record.phase !== 'connected'
    record.phase = 'connected'
    record.lastError = null
    if (changed) {
      record.changedAt = Date.now()
      log('info', record.handle + ' connected; only sessions bound to this route may use it')
      scheduleWorkspaceReconcile(0)
    }
  }

  function cancelBoundAgents(handle) {
    let canceled = 0
    let agents = []
    try { agents = ctx.agents.list() } catch (error) {
      log('warn', 'could not enumerate agents for cancellation: ' + describeError(error))
      return 0
    }
    for (const agent of agents) {
      let selection
      try { selection = ctx.toolExecHosts.selectionOf(agent.session) } catch { continue }
      let bound = Boolean(selection && selection.host === handle)
      if (!bound) {
        const route = routeFor(agent.session)
        bound = Boolean(route.managed && route.pending && route.record && route.record.handle === handle)
      }
      if (!bound) continue
      try { agent.cancel({ kind: 'hook', reason: 'ssh_pure: SSH 连接不可用，本会话已中断。' }) } catch (error) {
        log('warn', 'agent.cancel failed for ' + String(agent.id) + ': ' + describeError(error))
      }
      try { if (agent.inbox && typeof agent.inbox.clear === 'function') agent.inbox.clear() } catch (error) {
        log('warn', 'agent.inbox.clear failed for ' + String(agent.id) + ': ' + describeError(error))
      }
      canceled++
    }
    return canceled
  }

  function markDisconnected(record, reason) {
    record.lastError = reason
    if (record.phase === 'disconnected') return
    const previous = record.phase
    record.phase = 'disconnected'
    record.changedAt = Date.now()
    log('warn', record.handle + ' disconnected (' + previous + '): ' + reason)
    const canceled = cancelBoundAgents(record.handle)
    log('warn', 'canceled ' + canceled + ' agent(s) bound to ' + record.handle + '; other sessions are unaffected')
  }

  function routeFor(session) {
    let selection
    try { selection = ctx.toolExecHosts.selectionOf(session) } catch (error) {
      return { managed: true, blocked: true, reason: 'stale', message: describeError(error) }
    }
    if (!selection) {
      const pending = pendingBindingFor(session)
      if (!pending) return { managed: false, blocked: false }
      const workspaceId = String(pending.workspace.id)
      if (!pending.record) {
        return { managed: true, blocked: true, reason: 'stale', pending: true, binding: pending.binding, workspaceId }
      }
      const record = pending.record
      const reason = record.phase === 'connected' ? 'applying' : record.phase
      const autoError = autoErrors.get(String(session.id))
      return { managed: true, blocked: true, reason, record, pending: true, binding: pending.binding, workspaceId, autoError: autoError ? autoError.message : null }
    }
    const host = selection.host
    if (typeof host !== 'string') return { managed: false, blocked: false }
    const record = byHandle.get(host)
    if (record) return { managed: true, blocked: record.phase !== 'connected', reason: record.phase, record }
    if (host === LEGACY_HANDLE || host.startsWith(PREFIX)) {
      return { managed: true, blocked: true, reason: 'stale' }
    }
    return { managed: false, blocked: false }
  }

  function blockedMessage(reason, route) {
    if (reason === 'applying') {
      if (route && route.autoError) return 'ssh_pure: 已记住该文件夹的 SSH 位置，但恢复失败：' + route.autoError + '。消息未发送；可在会话上方重新选择端点或路径。'
      return 'ssh_pure: 正在恢复该文件夹上次绑定的 SSH 位置，完成前消息未发送。请在会话上方选择其他端点或路径，或稍后重试。'
    }
    if (reason === 'connecting') return 'ssh_pure: 该会话所选 SSH 端点尚未连接，消息未发送。'
    if (reason === 'disconnected') return 'ssh_pure: 该会话所选 SSH 端点连接不可用，消息未发送。'
    if (reason === 'stale' && route && route.pending) return 'ssh_pure: 该文件夹记住的 SSH 端点已不存在，请重新选择端点或路径，消息未发送。'
    return 'ssh_pure: 该会话绑定到了已不存在的 ssh_pure 端点，请重新选择端点，消息未发送。'
  }

  function canAdmit(session) {
    const route = routeFor(session)
    if (!route.managed || !route.blocked) return null
    return blockedMessage(route.reason, route)
  }

  function installGuard(agent) {
    if (disposed || guardRecords.has(agent)) return
    const methods = {}
    for (const method of ['followup', 'steer', 'inject']) {
      const original = agent[method]
      if (typeof original !== 'function') continue
      const wrapper = function (...args) {
        const message = canAdmit(agent.session)
        if (message !== null) throw new Error(message)
        return original.apply(agent, args)
      }
      try {
        agent[method] = wrapper
        methods[method] = { original, wrapper }
      } catch (error) {
        log('error', 'could not install the ' + method + ' guard: ' + describeError(error))
      }
    }
    guardRecords.set(agent, methods)
  }

  function removeGuard(agent) {
    const methods = guardRecords.get(agent)
    if (!methods) return
    for (const method of Object.keys(methods)) {
      const entry = methods[method]
      try { if (agent[method] === entry.wrapper) agent[method] = entry.original } catch {}
    }
    guardRecords.delete(agent)
  }

  async function attempt(record, timeoutMs) {
    const controller = new AbortController()
    activeAttempts.add(controller)
    const onLifetime = () => controller.abort(new Error('ssh_pure plugin disposed'))
    lifetime.signal.addEventListener('abort', onLifetime, { once: true })
    const timer = setTimeout(() => controller.abort(new Error('ssh_pure probe timed out after ' + timeoutMs + 'ms')), timeoutMs)
    try {
      const reply = await probe(record.handle, {}, { signal: controller.signal })
      if (reply === null || typeof reply !== 'object' || typeof reply.at !== 'number' || !Number.isFinite(reply.at)) {
        throw new Error('invalid ssh_pure heartbeat response')
      }
      record.lastProbeAt = Date.now()
      if (record.remoteHome === null) {
        const capabilities = await ctx.execHosts.capabilities(record.handle, { signal: controller.signal })
        if (capabilities && typeof capabilities.home === 'string' && capabilities.home.length > 0) {
          record.remoteHome = capabilities.home
        }
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error }
    } finally {
      clearTimeout(timer)
      lifetime.signal.removeEventListener('abort', onLifetime)
      activeAttempts.delete(controller)
    }
  }

  async function watchdog(record) {
    let missingSince = null
    while (!disposed) {
      if (record.registrationError) { await sleep(1000); continue }
      let registered = false
      try {
        registered = ctx.execHosts.list().some((info) => info.handle === record.handle)
      } catch (error) {
        record.lastError = describeError(error)
      }
      if (!registered) {
        if (missingSince === null) missingSince = Date.now()
        if (record.phase === 'connected') {
          markDisconnected(record, 'ssh_pure execution host registration disappeared')
        } else if (record.phase === 'connecting' && Date.now() - missingSince > runtimeConfig.registrationWaitMs) {
          markDisconnected(record, 'ssh_pure execution host registration did not appear in time')
        }
        await sleep(250)
        continue
      }
      missingSince = null
      record.lastAttemptAt = Date.now()
      const timeout = record.phase === 'connected' ? runtimeConfig.probeTimeoutMs
        : record.phase === 'connecting' ? runtimeConfig.initialTimeoutMs : runtimeConfig.reconnectTimeoutMs
      const outcome = await attempt(record, timeout)
      if (disposed) break
      if (outcome.ok) {
        record.consecutiveFailures = 0
        record.lastOkAt = Date.now()
        markConnected(record)
        await sleep(runtimeConfig.heartbeatMs)
      } else {
        record.consecutiveFailures++
        const message = describeError(outcome.error)
        record.lastError = message
        log('warn', record.handle + ' probe failed (' + record.consecutiveFailures + '): ' + message)
        if ((record.phase === 'connected' || record.phase === 'connecting') && record.consecutiveFailures >= runtimeConfig.failureLimit) {
          markDisconnected(record, message)
        }
        await sleep(runtimeConfig.retryMs)
      }
    }
  }

  async function migrateLegacySelections() {
    let sessions = []
    try { sessions = ctx.sessions.list() } catch (error) {
      log('warn', 'could not enumerate sessions for legacy migration: ' + describeError(error))
      return
    }
    for (const session of sessions) {
      if (disposed) return
      let selection
      try { selection = ctx.toolExecHosts.selectionOf(session) } catch { continue }
      if (!selection || selection.host !== LEGACY_HANDLE) continue
      try {
        await ctx.toolExecHosts.set(session, undefined)
        log('info', 'v1 legacy selection restored to local for session ' + String(session.id))
      } catch (error) {
        log('warn', 'v1 legacy selection could not be restored for session ' + String(session.id) + ': ' + describeError(error))
      }
    }
  }

  async function startRuntime() {
    await initializeWorkspaceBindings()
    if (disposed) return
    try { v8Compatibility = installV8Compatibility(log) } catch (error) { log('warn', 'could not install V8 wire compatibility: ' + describeError(error)) }
    startRemoteBash().catch((error) => {
      const message = describeError(error)
      remoteBashState = { registered: false, state: 'unavailable', error: message }
      log('warn', 'remote bash tool is unavailable: ' + message)
    })
    let provider
    try {
      provider = await ctx.loader.import('@deepseek-ai/dsh-exec-host-ssh')
    } catch (error) {
      const message = 'could not load @deepseek-ai/dsh-exec-host-ssh: ' + describeError(error)
      for (const record of endpoints) {
        record.registrationError = message
        record.phase = 'disconnected'
        record.changedAt = Date.now()
        record.lastError = message
      }
      return
    }
    if (disposed) return
    await migrateLegacySelections()
    if (disposed) return
    const children = []
    for (const record of endpoints) {
      if (disposed) return
      try {
        const raw = { handle: record.handle, displayName: record.serverName + ' / ' + record.label, host: record.target }
        if (record.node) raw.node = record.node
        if (record.hostKey) raw.hostKeys = [record.hostKey]
        const validated = provider.Config(raw)
        const child = ctx.plugin(provider, validated)
        children.push(child)
        await child
      } catch (error) {
        const message = 'could not register SSH endpoint ' + record.handle + ': ' + describeError(error)
        record.registrationError = message
        try { markDisconnected(record, message) } catch {}
      }
    }
    if (disposed) return
    for (const record of endpoints) {
      if (record.registrationError) continue
      watchdog(record).catch((error) => {
        if (disposed) return
        const message = describeError(error)
        record.lastError = message
        log('error', record.handle + ' watchdog stopped: ' + message)
        if (record.phase === 'connected' || record.phase === 'connecting') markDisconnected(record, message)
      })
    }
  }

  function endpointSnapshot(record) {
    return {
      handle: record.handle,
      serverId: record.serverId,
      serverName: record.serverName,
      endpointId: record.endpointId,
      label: record.label,
      target: record.target,
      address: record.address,
      defaultCwd: record.defaultCwd,
      phase: record.phase,
      connected: record.phase === 'connected',
      changedAt: record.changedAt,
      lastAttemptAt: record.lastAttemptAt,
      lastProbeAt: record.lastProbeAt,
      lastOkAt: record.lastOkAt,
      lastError: record.lastError,
      remoteHome: record.remoteHome,
      consecutiveFailures: record.consecutiveFailures,
      registrationError: record.registrationError,
    }
  }

  function selectionStatus(selection) {
    if (!selection) return null
    const host = selection.host
    if (host === LEGACY_HANDLE) return { handle: host, cwd: selection.cwd, blocked: true, reason: 'stale', phase: 'stale' }
    const record = byHandle.get(host)
    if (!record) {
      if (typeof host === 'string' && host.startsWith(PREFIX)) return { handle: host, cwd: selection.cwd, blocked: true, reason: 'stale', phase: 'stale' }
      return null
    }
    return {
      handle: record.handle,
      cwd: selection.cwd,
      blocked: record.phase !== 'connected',
      reason: record.phase === 'connected' ? null : record.phase,
      phase: record.phase,
      serverId: record.serverId,
      serverName: record.serverName,
      endpointId: record.endpointId,
      endpointLabel: record.label,
      address: record.address,
      defaultCwd: record.defaultCwd,
    }
  }

  function statusSnapshot() {
    const sessions = {}
    let list = []
    try { list = ctx.sessions.list() } catch {}
    for (const session of list) {
      let selection
      try { selection = ctx.toolExecHosts.selectionOf(session) } catch { continue }
      const status = selectionStatus(selection)
      if (status !== null) sessions[String(session.id)] = status
    }
    for (const session of list) {
      const sid = String(session.id)
      if (hasOwn(sessions, sid)) continue
      let pending = null
      try { pending = pendingBindingFor(session) } catch {}
      if (!pending) continue
      const record = pending.record
      const autoError = autoErrors.get(sid)
      sessions[sid] = {
        handle: bindingHandle(pending.binding),
        cwd: pending.binding.cwd,
        blocked: true,
        reason: record ? (record.phase === 'connected' ? 'applying' : record.phase) : 'stale',
        phase: record ? record.phase : 'stale',
        serverId: record ? record.serverId : pending.binding.serverId,
        serverName: record ? record.serverName : null,
        endpointId: record ? record.endpointId : pending.binding.endpointId,
        endpointLabel: record ? record.label : null,
        address: record ? record.address : null,
        defaultCwd: record ? record.defaultCwd : null,
        workspaceBinding: true,
        workspaceId: String(pending.workspace.id),
        autoError: autoError ? autoError.message : null,
      }
    }
    const workspaceBindings = []
    for (const [workspaceId, binding] of bindings.entries()) {
      let workspace = null
      try { workspace = ctx.workspaceRegistry.get(workspaceId) } catch {}
      const record = byHandle.get(bindingHandle(binding)) || null
      workspaceBindings.push({
        workspaceId, title: workspace ? workspace.title : null, path: workspace ? workspace.path : null,
        handle: bindingHandle(binding), serverId: binding.serverId, endpointId: binding.endpointId,
        serverName: record ? record.serverName : null, endpointLabel: record ? record.label : null,
        address: record ? record.address : null,
        cwd: binding.cwd, boundAt: binding.boundAt, updatedAt: binding.updatedAt,
        claimedSessionIds: binding.claimedSessionIds.slice(),
        phase: record ? record.phase : 'missing', connected: Boolean(record && record.phase === 'connected'),
        missing: !record, workspaceExists: Boolean(workspace),
      })
    }
    return {
      ok: true,
      plugin: 'ssh_pure',
      version: VERSION,
      config: clone(runtimeConfig),
      configError,
      endpoints: endpoints.map(endpointSnapshot),
      sessions,
      contextTools: { independent: contextToolState.independent.slice(), missing: contextToolState.missing.slice() },
      remoteBash: { registered: remoteBashState.registered, state: remoteBashState.state, error: remoteBashState.error },
      bindingReady, bindingError, workspaceBindings,
      blockedSteps,
    }
  }

  function sendJson(res, statusCode, payload, method, extraHeaders) {
    if (res.writableEnded) return
    const body = JSON.stringify(payload)
    res.writeHead(statusCode, Object.assign({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(body),
    }, extraHeaders || {}))
    res.end(method === 'HEAD' ? undefined : body)
  }

  function httpError(statusCode, message) {
    const error = new Error(message)
    error.httpStatus = statusCode
    return error
  }

  function isSameOrigin(req) {
    const origin = req.headers.origin
    if (typeof origin === 'string' && origin.length > 0) {
      try { return new URL(origin).host === req.headers.host } catch { return false }
    }
    const site = req.headers['sec-fetch-site']
    if (typeof site === 'string' && site !== 'same-origin' && site !== 'none') return false
    return true
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0
      let settled = false
      const chunks = []
      const finish = (fn, value) => {
        if (settled) return
        settled = true
        req.removeListener('data', onData)
        req.removeListener('end', onEnd)
        req.removeListener('error', onError)
        fn(value)
      }
      const onData = (chunk) => {
        size += chunk.length
        if (size > BODY_LIMIT) {
          finish(reject, httpError(413, 'request body is too large'))
          if (typeof req.resume === 'function') req.resume()
          return
        }
        chunks.push(chunk)
      }
      const onEnd = () => {
        try {
          const text = Buffer.concat(chunks).toString('utf8')
          if (!text.trim()) throw httpError(400, 'request body must be JSON')
          const parsed = JSON.parse(text)
          finish(resolve, parsed)
        } catch (error) {
          finish(reject, error.httpStatus ? error : httpError(400, 'invalid JSON: ' + describeError(error)))
        }
      }
      const onError = (error) => finish(reject, error)
      req.on('data', onData)
      req.on('end', onEnd)
      req.on('error', onError)
    })
  }

  async function handleConfig(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin configuration changes are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    try {
      const body = await readJsonBody(req)
      const candidate = isObject(body) && hasOwn(body, 'config') ? body.config : body
      const normalized = normalizeConfig(candidate)
      const editor = ctx.get('configEditor')
      if (!editor || typeof editor.edit !== 'function') throw httpError(503, 'configEditor service is unavailable')
      if (!pluginEntry) throw httpError(503, 'the ssh_pure configuration entry is unavailable')
      await editor.edit(pluginEntry, () => clone(normalized))
      return sendJson(res, 200, { ok: true, config: normalized }, req.method)
    } catch (error) {
      log('warn', 'config save failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 400, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleSelect(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin selection changes are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      const sessionId = body.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw httpError(400, 'sessionId is required')
      const session = ctx.sessions.get(sessionId)
      if (!session) throw httpError(404, 'session not found: ' + sessionId)
      if (!hasOwn(body, 'endpoint')) throw httpError(400, 'endpoint is required (a handle or null for local)')
      if (body.endpoint === null) {
        await ctx.toolExecHosts.set(session, undefined)
        let workspaceUnbound = null
        let bindingWarning = null
        try { workspaceUnbound = await forgetWorkspaceSelection(session) } catch (error) {
          bindingWarning = describeError(error)
          log('warn', 'session ' + sessionId + ' was switched to local, but its remembered workspace binding was not cleared: ' + bindingWarning)
        }
        return sendJson(res, 200, { ok: true, sessionId, selection: null, workspaceUnbound, bindingWarning }, req.method)
      }
      if (typeof body.endpoint !== 'string' || !body.endpoint) throw httpError(400, 'endpoint must be a handle or null')
      const record = byHandle.get(body.endpoint)
      if (!record) throw httpError(400, 'unknown ssh_pure endpoint: ' + body.endpoint)
      if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + body.endpoint)
      if (body.cwd !== undefined && body.cwd !== null && typeof body.cwd !== 'string') throw httpError(400, 'cwd must be a string')
      const requestedText = typeof body.cwd === 'string' ? body.cwd.trim() : ''
      let requestedCwd = null
      if (requestedText) {
        requestedCwd = asRemoteDirectory(requestedText)
        if (!requestedCwd) throw httpError(400, 'cwd must be an absolute POSIX path without control characters')
      }
      const choice = await chooseRemoteCwd(session, record, requestedCwd)
      if (!choice) throw httpError(409, 'this endpoint has no default remote directory yet')
      let selected
      try {
        selected = await ctx.toolExecHosts.set(session, { host: record.handle, cwd: choice.cwd })
      } catch (error) {
        // A recorded default can point to a directory that was moved or removed.
        // For an inferred (not user-supplied) path, fall back to this server's
        // configured default so the session can still be selected and its path edited.
        if (requestedCwd !== null || choice.source === 'current') throw error
        const fallbackCandidates = [record.defaultCwd, record.remoteHome]
          .map(asRemoteDirectory)
          .filter((candidate, index, all) => candidate && !sameRemoteDirectory(candidate, choice.cwd) && all.indexOf(candidate) === index)
        let lastError = error
        let recovered = null
        for (const fallback of fallbackCandidates) {
          try {
            recovered = await ctx.toolExecHosts.set(session, { host: record.handle, cwd: fallback })
            log('warn', 'inferred directory ' + choice.cwd + ' was unusable for session ' + sessionId + '; using ' + fallback + ' instead: ' + describeError(error))
            break
          } catch (fallbackError) { lastError = fallbackError }
        }
        if (!recovered) throw lastError
        selected = recovered
        choice.source = 'default-fallback'
      }
      if (!selected || selected.host !== record.handle) throw httpError(409, 'the session did not retain the selected ssh_pure endpoint')
      log('info', 'session ' + sessionId + ' -> ' + record.handle + ' cwd ' + selected.cwd + ' (' + choice.source + ')')
      let workspaceBinding = null
      let bindingWarning = null
      try { workspaceBinding = await rememberWorkspaceSelection(session, record, selected.cwd) } catch (error) {
        bindingWarning = describeError(error)
        log('warn', 'session ' + sessionId + ' selected SSH, but its workspace binding was not saved: ' + bindingWarning)
      }
      return sendJson(res, 200, {
        ok: true,
        sessionId,
        selection: { host: selected.host, cwd: selected.cwd },
        cwdSource: choice.source,
        workspaceBinding,
        bindingWarning,
      }, req.method)
    } catch (error) {
      if (!error.httpStatus) log('warn', 'selection change failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 409, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleLocalDirectory(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin directory changes are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      const sessionId = body.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw httpError(400, 'sessionId is required')
      const session = ctx.sessions.get(sessionId)
      if (!session) throw httpError(404, 'session not found: ' + sessionId)
      if (typeof body.path !== 'string' || body.path.length === 0) throw httpError(400, 'path is required')
      let selection = null
      try { selection = ctx.toolExecHosts.selectionOf(session) } catch (error) {
        throw httpError(409, 'cannot change the local directory while the session selection is unavailable: ' + describeError(error))
      }
      if (selection) throw httpError(409, 'switch this session to local before changing its local working directory')
      if (pendingBindingFor(session)) throw httpError(409, 'this session is restoring an SSH workspace binding; switch it to local before changing its local working directory')
      const agent = ctx.agents.get(sessionId)
      if (!agent) throw httpError(409, 'session has no live agent')
      const changed = await ctx.workingDirectory.set(agent, body.path)
      log('info', 'session ' + sessionId + ' local working directory -> ' + changed)
      return sendJson(res, 200, { ok: true, sessionId, cwd: changed }, req.method)
    } catch (error) {
      if (!error.httpStatus) log('warn', 'local directory change failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 400, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleBrowse(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin directory listing is refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      if (typeof body.endpoint !== 'string' || !body.endpoint) throw httpError(400, 'endpoint is required')
      const record = byHandle.get(body.endpoint)
      if (!record) throw httpError(404, 'unknown ssh_pure endpoint: ' + body.endpoint)
      if (body.path !== undefined && body.path !== null && typeof body.path !== 'string') throw httpError(400, 'path must be a string')
      const listing = await requestRemoteListing(record, body.path === null ? undefined : body.path)
      return sendJson(res, 200, { ok: true, listing }, req.method)
    } catch (error) {
      if (!error.httpStatus) log('warn', 'remote directory listing failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 400, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleCreateRemoteWorkspace(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin workspace creation is refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    let createdWorkspace = null
    let anchor = null
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      if (typeof body.endpoint !== 'string' || !body.endpoint) throw httpError(400, 'endpoint is required')
      const record = byHandle.get(body.endpoint)
      if (!record) throw httpError(404, 'unknown ssh_pure endpoint: ' + body.endpoint)
      const requestedCwd = asRemoteDirectory(body.cwd)
      if (!requestedCwd) throw httpError(400, 'cwd must be an absolute POSIX path without control characters')
      const listing = await requestRemoteListing(record, requestedCwd)
      let title = listing.path === '/' ? 'SSH /' : (listing.path.split('/').filter(Boolean).pop() || 'SSH workspace')
      if (body.title !== undefined && body.title !== null && typeof body.title !== 'string') throw httpError(400, 'title must be a string')
      if (typeof body.title === 'string' && body.title.trim()) title = cleanText(body.title, 'workspace title', 120, true)
      for (const [workspaceId, binding] of bindings.entries()) {
        if (bindingHandle(binding) !== record.handle || !sameRemoteDirectory(binding.cwd, listing.path)) continue
        let existing = null
        try { existing = ctx.workspaceRegistry.get(workspaceId) } catch {}
        if (!existing) continue
        scheduleWorkspaceReconcile(0)
        return sendJson(res, 200, {
          ok: true, existing: true,
          workspace: { workspaceId: String(existing.id), path: existing.path, title: existing.title },
          binding,
        }, req.method)
      }
      const root = nodePath.join(process.env.DSH_HOME || nodePath.join(nodeOs.homedir(), '.dsh'), 'ssh-pure', 'workspaces')
      await nodeFs.mkdir(root, { recursive: true })
      anchor = nodePath.join(root, randomUUID())
      await nodeFs.mkdir(anchor, { recursive: false })
      createdWorkspace = await ctx.workspaceRegistry.create(anchor, title)
      const binding = await storeBinding(String(createdWorkspace.id), {
        serverId: record.serverId, endpointId: record.endpointId, cwd: listing.path,
        boundAt: Date.now(), updatedAt: Date.now(), claimedSessionIds: [],
      })
      log('info', 'created remote workspace ' + String(createdWorkspace.id) + ' from ' + record.handle + ' ' + listing.path)
      scheduleWorkspaceReconcile(0)
      return sendJson(res, 200, {
        ok: true,
        workspace: { workspaceId: String(createdWorkspace.id), path: createdWorkspace.path, title: createdWorkspace.title },
        binding,
      }, req.method)
    } catch (error) {
      if (createdWorkspace) {
        try { await ctx.workspaceRegistry.delete(createdWorkspace.id) } catch (cleanupError) { log('warn', 'could not roll back remote workspace record: ' + describeError(cleanupError)) }
      }
      if (anchor) { try { await nodeFs.rm(anchor, { recursive: true, force: true }) } catch {} }
      if (!error.httpStatus) log('warn', 'remote workspace creation failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 409, { ok: false, error: describeError(error) }, req.method)
    }
  }


  function wrapRoute(handler) {
    return (req, res) => {
      Promise.resolve(handler(req, res)).catch((error) => {
        log('error', 'HTTP handler failed: ' + describeError(error))
        try { if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'internal error' }, req.method) } catch {}
      })
    }
  }

  ctx.effect(() => {
    const offCreated = ctx.on('agent/created', (payload) => {
      if (!disposed && payload && payload.agent) {
        installGuard(payload.agent)
        if (bindingReady) scheduleWorkspaceReconcile(0)
      }
    })
    const offDisposed = ctx.on('agent/disposed', (payload) => {
      if (payload && payload.agent) removeGuard(payload.agent)
    })
    const offPreStep = ctx.on('agent/pre-step', (payload, next) => {
      if (disposed) return next()
      const message = canAdmit(payload.agent.session)
      if (message !== null) {
        blockedSteps++
        log('warn', 'rejected a model step for a session whose ssh_pure endpoint is unavailable: ' + message)
        return { kind: 'reject' }
      }
      return next()
    })
    const offToolsChange = ctx.on('tools/change', () => {
      if (disposed) return
      try { syncContextTools() } catch (error) { log('warn', 'context tool host compatibility failed: ' + describeError(error)) }
    })
    try { syncContextTools() } catch (error) { log('warn', 'context tool host compatibility failed: ' + describeError(error)) }
    for (const agent of ctx.agents.list()) installGuard(agent)

    startRuntime().catch((error) => {
      const message = describeError(error)
      log('error', 'ssh_pure runtime failed to start: ' + message)
      for (const record of endpoints) {
        if (record.phase !== 'disconnected') markDisconnected(record, message)
      }
    })

    return () => {
      disposed = true
      lifetime.abort()
      if (bindingTimer !== null) { clearTimeout(bindingTimer); bindingTimer = null }
      for (const off of [offCreated, offDisposed, offPreStep, offToolsChange]) {
        try { if (typeof off === 'function') off() } catch {}
      }
      for (const controller of Array.from(activeAttempts)) {
        try { controller.abort(new Error('ssh_pure plugin disposed')) } catch {}
      }
      for (const agent of Array.from(guardRecords.keys())) removeGuard(agent)
      stopRemoteBash()
      restoreContextTools()
      try { removeV8Compatibility(v8Compatibility, log) } catch (error) { log('warn', 'could not remove V8 wire compatibility: ' + describeError(error)) }
      return (async () => {
        if (bindingInit) { try { await bindingInit } catch {} }
        const domain = bindingDomain
        bindingDomain = null
        bindingTable = null
        bindingReady = false
        if (domain) { try { await domain.close() } catch (error) { log('warn', 'could not close workspace binding storage: ' + describeError(error)) } }
        bindings.clear()
        autoErrors.clear()
        log('info', 'stopped')
      })()
    }
  }, 'ssh_pure: per-session remote routing and fail-closed guards')

  ctx.inject(['webServer'], (webCtx) => {
    const routes = [
      [STATUS_PATH, wrapRoute(async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'GET, HEAD' })
        }
        return sendJson(res, 200, statusSnapshot(), req.method)
      })],
      [CONFIG_PATH, wrapRoute(handleConfig)],
      [SELECT_PATH, wrapRoute(handleSelect)],
      [BROWSE_PATH, wrapRoute(handleBrowse)],
      [LOCAL_DIRECTORY_PATH, wrapRoute(handleLocalDirectory)],
      [REMOTE_WORKSPACE_PATH, wrapRoute(handleCreateRemoteWorkspace)],
    ]
    for (const [path, handler] of routes) {
      try {
        const dispose = webCtx.webServer.register({ kind: 'exact', path, auth: 'anonymous', handler })
        webCtx.effect(() => dispose, 'ssh_pure HTTP route ' + path)
      } catch (error) {
        log('error', 'could not register ' + path + ': ' + describeError(error))
      }
    }
  })
}
