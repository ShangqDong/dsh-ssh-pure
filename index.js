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

import { execFileSync } from 'node:child_process'
import * as nodeNet from 'node:net'

// Password login helpers live below the DSH home directory. Only DPAPI
// ciphertext is persisted; askpass decrypts it into ssh's stdout pipe in memory.
const DPAPI_PREFIX = 'dpapi:v1:'
const ASKPASS_HELPER_NAME = 'ssh-pure-askpass-v1'
const SSH_WRAPPER_HELPER_NAME = 'ssh-pure-ssh-wrapper-v2'
const POWERSHELL_EXE = 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe'
const DPAPI_PROTECT_SOURCE = [
  'param([Parameter(Mandatory=$true)][ValidateSet(\'protect\',\'unprotect\')][string]$Action)',
  '$ErrorActionPreference = \'Stop\'',
  'Add-Type -AssemblyName System.Security',
  '$text = [Console]::In.ReadToEnd().Trim()',
  '$raw = [Convert]::FromBase64String($text)',
  'if ($Action -eq \'protect\') { $out = [System.Security.Cryptography.ProtectedData]::Protect($raw, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser) } else { $out = [System.Security.Cryptography.ProtectedData]::Unprotect($raw, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser) }',
  '[Console]::Out.Write([Convert]::ToBase64String($out))',
].join('\n')
const ASKPASS_SOURCE = [
  'using System;',
  'using System.IO;',
  'using System.Security.Cryptography;',
  'using System.Text;',
  'class Program {',
  '  static int Main(string[] args) {',
  '    try {',
  '      Console.OutputEncoding = new UTF8Encoding(false);',
  '      string blob = Environment.GetEnvironmentVariable("SSH_PURE_ASKPASS_BLOB");',
  '      if (String.IsNullOrEmpty(blob)) throw new Exception("missing credential blob");',
  '      string text = File.ReadAllText(blob).Trim();',
  '      byte[] encrypted = Convert.FromBase64String(text);',
  '      byte[] clear = ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser);',
  '      Console.Out.Write(Encoding.UTF8.GetString(clear));',
  '      Console.Out.Flush();',
  '      return 0;',
  '    } catch (Exception error) {',
  '      Console.Error.WriteLine("ssh_pure askpass: " + error.Message);',
  '      return 1;',
  '    }',
  '  }',
  '}',
].join('\n')
// Native C# shim compiled with csc at runtime. It passes the argv array directly
// to ssh (no cmd.exe), preserving multiline remote commands and stdio pipes.
const SSH_WRAPPER_SOURCE = [
  "using System;",
  "using System.Collections.Generic;",
  "using System.Diagnostics;",
  "using System.Text;",
  "using System.IO;",
  "using System.Threading;",
  "class Program {",
  "  static string Quote(string arg) {",
  "    var s = new StringBuilder();",
  "    s.Append('\"');",
  "    int backslashes = 0;",
  "    foreach (char c in arg) {",
  "      if (c == '\\\\') { backslashes++; }",
  "      else if (c == '\"') {",
  "        s.Append('\\\\', backslashes * 2 + 1);",
  "        s.Append('\"');",
  "        backslashes = 0;",
  "      } else {",
  "        if (backslashes > 0) { s.Append('\\\\', backslashes); backslashes = 0; }",
  "        s.Append(c);",
  "      }",
  "    }",
  "    if (backslashes > 0) s.Append('\\\\', backslashes * 2);",
  "    s.Append('\"');",
  "    return s.ToString();",
  "  }",
  "  static Thread StartPump(Stream source, Stream target) {",
  "    var thread = new Thread(delegate() {",
  "      try {",
  "        var buffer = new byte[16384];",
  "        int read;",
  "        while ((read = source.Read(buffer, 0, buffer.Length)) > 0) {",
  "          target.Write(buffer, 0, read);",
  "          target.Flush();",
  "        }",
  "      } catch (Exception) { }",
  "    });",
  "    thread.IsBackground = true;",
  "    thread.Start();",
  "    return thread;",
  "  }",
  "  static int Main(string[] args) {",
  "    try {",
  "      if (args.Length < 1) throw new Exception(\"missing credential blob path\");",
  "      string blobPath = args[0];",
  "      var forwarded = new List<string>();",
  "      for (int i = 1; i < args.Length; i++) {",
  "        forwarded.Add(string.Equals(args[i], \"BatchMode=yes\", StringComparison.OrdinalIgnoreCase) ? \"BatchMode=no\" : args[i]);",
  "      }",
  "      var start = new ProcessStartInfo();",
  "      start.FileName = \"ssh\";",
  "      var command = new StringBuilder();",
  "      foreach (var arg in forwarded) { if (command.Length > 0) command.Append(' '); command.Append(Quote(arg)); }",
  "      start.Arguments = command.ToString();",
  "      start.UseShellExecute = false;",
  "      start.CreateNoWindow = true;",
  "      start.RedirectStandardInput = true;",
  "      start.RedirectStandardOutput = true;",
  "      start.RedirectStandardError = true;",
  "      string askpass = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, \"ssh-pure-askpass-v1.exe\");",
  "      start.EnvironmentVariables[\"SSH_PURE_ASKPASS_BLOB\"] = blobPath;",
  "      start.EnvironmentVariables[\"SSH_ASKPASS\"] = askpass;",
  "      start.EnvironmentVariables[\"SSH_ASKPASS_REQUIRE\"] = \"force\";",
  "      if (string.IsNullOrEmpty(start.EnvironmentVariables[\"DISPLAY\"])) start.EnvironmentVariables[\"DISPLAY\"] = \"ssh_pure:0\";",
  "      using (var child = Process.Start(start)) {",
  "        if (child == null) throw new Exception(\"ssh did not start\");",
  "        var inputThread = new Thread(delegate() {",
  "          try {",
  "            using (var source = Console.OpenStandardInput())",
  "            using (var target = child.StandardInput.BaseStream) {",
  "              var buffer = new byte[16384];",
  "              int count;",
  "              while ((count = source.Read(buffer, 0, buffer.Length)) > 0) {",
  "                target.Write(buffer, 0, count);",
  "                target.Flush();",
  "              }",
  "            }",
  "          } catch (Exception) { }",
  "          finally { try { child.StandardInput.Close(); } catch (Exception) { } }",
  "        });",
  "        inputThread.IsBackground = true;",
  "        inputThread.Start();",
  "        var outputThread = StartPump(child.StandardOutput.BaseStream, Console.OpenStandardOutput());",
  "        var errorThread = StartPump(child.StandardError.BaseStream, Console.OpenStandardError());",
  "        child.WaitForExit();",
  "        outputThread.Join();",
  "        errorThread.Join();",
  "        return child.ExitCode;",
  "      }",
  "    } catch (Exception error) {",
  "      Console.Error.WriteLine(\"ssh_pure SSH wrapper: \" + error.Message);",
  "      return 127;",
  "    }",
  "  }",
  "}",
].join('\n')

function credentialHelperPaths() {
  const dshHome = process.env.DSH_HOME || nodePath.join(nodeOs.homedir(), '.dsh')
  const dir = nodePath.join(dshHome, 'ssh-pure', 'credential-helper')
  return {
    dir,
    dpapiScript: nodePath.join(dir, 'dpapi-protect.ps1'),
    askpassSource: nodePath.join(dir, ASKPASS_HELPER_NAME + '.cs'),
    askpassExe: nodePath.join(dir, ASKPASS_HELPER_NAME + '.exe'),
    wrapperSource: nodePath.join(dir, SSH_WRAPPER_HELPER_NAME + '.cs'),
    wrapperExe: nodePath.join(dir, SSH_WRAPPER_HELPER_NAME + '.exe'),
  }
}

function credentialHelperExists(paths) {
  const fsCore = nodeRequire('node:fs')
  return [paths.dpapiScript, paths.askpassSource, paths.askpassExe, paths.wrapperSource, paths.wrapperExe].every((file) => fsCore.existsSync(file))
}

async function ensureCredentialHelpers() {
  if (process.platform !== 'win32') throw new Error('saving SSH passwords is supported only on Windows (DPAPI)')
  const paths = credentialHelperPaths()
  await nodeFs.mkdir(paths.dir, { recursive: true })
  await nodeFs.writeFile(paths.dpapiScript, DPAPI_PROTECT_SOURCE, 'utf8')
  await nodeFs.writeFile(paths.askpassSource, ASKPASS_SOURCE, 'utf8')
  await nodeFs.writeFile(paths.wrapperSource, SSH_WRAPPER_SOURCE, 'utf8')
  const fsCore = nodeRequire('node:fs')
  if (!fsCore.existsSync(paths.askpassExe)) {
    const windir = process.env.SystemRoot || process.env.WINDIR || 'C:/Windows'
    const candidates = [
      nodePath.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
      nodePath.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    ]
    const csc = candidates.find((candidate) => fsCore.existsSync(candidate))
    if (!csc) throw new Error('Windows C# compiler csc.exe was not found; cannot prepare the SSH password helper')
    try {
      execFileSync(csc, ['/nologo', '/target:exe', '/out:' + paths.askpassExe, paths.askpassSource], { encoding: 'utf8', windowsHide: true, stdio: 'pipe' })
    } catch (error) {
      const detail = error && error.stderr ? String(error.stderr).slice(0, 500) : describeError(error)
      throw new Error('could not compile the ssh_pure password helper: ' + detail)
    }
    const compiled = await nodeFs.stat(paths.askpassExe).catch(() => null)
    if (!compiled || compiled.size === 0) throw new Error('the ssh_pure password helper was not produced')
  }
  if (!fsCore.existsSync(paths.wrapperExe)) {
    const windir = process.env.SystemRoot || process.env.WINDIR || 'C:/Windows'
    const candidates = [
      nodePath.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
      nodePath.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    ]
    const csc = candidates.find((candidate) => fsCore.existsSync(candidate))
    if (!csc) throw new Error('Windows C# compiler csc.exe was not found; cannot prepare the SSH wrapper')
    try {
      execFileSync(csc, ['/nologo', '/target:exe', '/out:' + paths.wrapperExe, paths.wrapperSource], { encoding: 'utf8', windowsHide: true, stdio: 'pipe' })
    } catch (error) {
      const detail = error && error.stderr ? String(error.stderr).slice(0, 500) : describeError(error)
      throw new Error('could not compile the ssh_pure SSH wrapper: ' + detail)
    }
    const compiledWrapper = await nodeFs.stat(paths.wrapperExe).catch(() => null)
    if (!compiledWrapper || compiledWrapper.size === 0) throw new Error('the ssh_pure SSH wrapper was not produced')
  }
  return paths
}

function validateSshPassword(value, label) {
  if (typeof value !== 'string' || value.length === 0) throw new Error(label + ' is required')
  if (value.length > 1024) throw new Error(label + ' is too long (max 1024 characters)')
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code < 32 || code === 127) throw new Error(label + ' contains a control character')
  }
  return value
}

function isDpapiToken(value) {
  if (typeof value !== 'string' || !value.startsWith(DPAPI_PREFIX)) return false
  const payload = value.slice(DPAPI_PREFIX.length)
  if (payload.length < 16 || payload.length > 16384 || !/^[A-Za-z0-9+/]+=*$/.test(payload)) return false
  try { return Buffer.from(payload, 'base64').length >= 8 } catch { return false }
}

function protectSecretWithDpapi(password, paths) {
  validateSshPassword(password, 'SSH password')
  const encoded = Buffer.from(password, 'utf8').toString('base64')
  let output
  try {
    output = execFileSync(POWERSHELL_EXE, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', paths.dpapiScript, 'protect'], { input: encoded, encoding: 'utf8', windowsHide: true, maxBuffer: 1048576 })
  } catch (error) {
    throw new Error('could not encrypt the SSH password with Windows DPAPI: ' + describeError(error))
  }
  const cipher = String(output).trim()
  if (!cipher || !/^[A-Za-z0-9+/]+=*$/.test(cipher)) throw new Error('Windows DPAPI returned an invalid encrypted password')
  return DPAPI_PREFIX + cipher
}

async function writePasswordEndpointWrapper(paths, serverId, endpointId, encryptedPassword) {
  if (!isDpapiToken(encryptedPassword)) throw new Error('stored SSH password is not DPAPI-encrypted')
  const stem = serverId + '--' + endpointId
  const blobPath = nodePath.join(paths.dir, stem + '.dpapi')
  await nodeFs.writeFile(blobPath, encryptedPassword.slice(DPAPI_PREFIX.length), 'utf8')
  return [paths.wrapperExe, blobPath]
}

/** Drop DPAPI blobs and cmd wrappers for endpoints that were removed or switched back to legacy auth. */
async function pruneStalePasswordWrappers(paths, activeStems) {
  let entries
  try { entries = await nodeFs.readdir(paths.dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const match = /^(.+)\.(dpapi|cmd)$/.exec(entry.name)
    if (!match || activeStems.has(match[1])) continue
    try { await nodeFs.rm(nodePath.join(paths.dir, entry.name), { force: true }) } catch {}
  }
}


const nodeRequire = createRequire(import.meta.url)
const V8_COMPAT_KEY = Symbol.for('ssh_pure.v8WireCompatibility.v1')
// The Node releases supported by the official DSH daemon (24.22.3 and 26.x)
// serialize their IPC envelopes with ValueSerializer header 15. Electron 44's
// Node 24 runtime reports Node 24.22.3 but embeds V8 15.2, whose serializer
// writes header 16. Only that byte differs for the DSH control messages we
// round-trip tested; see README for the narrow compatibility layer below.
const OFFICIAL_DAEMON_WIRE_VERSION = 15

export const name = 'ssh_pure'
export const inject = ['execHosts', 'execHostPolicy', 'agents', 'sessions', 'tools', 'systemPrompt', 'workingDirectory', 'storageDomain', 'workspaceRegistry']

const VERSION = '2.11.0'
const PREFIX = 'ssh-pure:'
const LEGACY_HANDLE = 'ssh-pure'
const STATUS_PATH = '/ssh-pure/status'
const CONFIG_PATH = '/ssh-pure/config'
const RETRY_PATH = '/ssh-pure/retry'
const SELECT_PATH = '/ssh-pure/select'
const BROWSE_PATH = '/ssh-pure/browse'
const LOCAL_DIRECTORY_PATH = '/ssh-pure/local-directory'
const REMOTE_WORKSPACE_PATH = '/ssh-pure/workspaces/remote'
const WORKSPACE_DIRECTORY_PATH = '/ssh-pure/workspace-directory'
const BINDING_DOMAIN = 'ssh_pure_workspaces'
const LIST_LIMIT = 500
const BODY_LIMIT = 262144
// Password endpoints let the official provider download Node on first connect.
// Its default 12 s total download budget aborts an otherwise healthy transfer.
const PASSWORD_NODE_DOWNLOAD_TIMEOUT_MS = 60000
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

function isSshHandle(id) {
  return typeof id === 'string' && (id === LEGACY_HANDLE || id.startsWith(PREFIX))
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
    // New layout: one username and DPAPI ciphertext per machine, plus any
    // number of IP addresses. The old alias/key layout remains readable until
    // the user saves the simplified form (so a plugin reload loses no routes).
    const legacy = !hasOwn(server, 'username') && !hasOwn(server, 'password') && hasOwn(server, 'defaultCwd')
    if (!legacy) {
      const username = cleanText(server.username, 'server ' + id + ' username', 128, false)
      if (username.includes('@') || username.startsWith('-')) throw new Error('server ' + id + ' username must not contain @ or start with -')
      if (!isDpapiToken(server.password)) throw new Error('server ' + id + ' password is missing or is not DPAPI-encrypted; enter a password and save again')
      if (!Array.isArray(server.endpoints) || server.endpoints.length === 0 || server.endpoints.length > 64) {
        throw new Error('server ' + id + ' must have between 1 and 64 IP addresses')
      }
      const seenEndpointIds = new Set()
      const endpoints = []
      for (let endpointIndex = 0; endpointIndex < server.endpoints.length; endpointIndex++) {
        const endpoint = server.endpoints[endpointIndex]
        if (!isObject(endpoint)) throw new Error('server ' + id + ' endpoints[' + endpointIndex + '] must be an object')
        const endpointId = checkId(endpoint.id, 'server ' + id + ' endpoint id')
        if (seenEndpointIds.has(endpointId)) throw new Error('duplicate endpoint id in server ' + id + ': ' + endpointId)
        seenEndpointIds.add(endpointId)
        if (typeof endpoint.address !== 'string') throw new Error('server ' + id + ' endpoint ' + endpointId + ' address must be a string')
        let address = endpoint.address.trim()
        if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1)
        if (!nodeNet.isIP(address)) throw new Error('server ' + id + ' endpoint ' + endpointId + ' address must be an IPv4 or IPv6 address')
        endpoints.push({ id: endpointId, address })
      }
      out.servers.push({ id, username, password: server.password, endpoints })
      continue
    }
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

/** Status/UI view of config: never includes encrypted secrets. */
function publicConfig(config) {
  const out = { version: config.version }
  for (const key of Object.keys(LIMITS)) out[key] = config[key]
  out.servers = config.servers.map((server) => ({
    id: server.id,
    username: server.username || '',
    passwordSet: Boolean(server.password),
    legacy: !server.username,
    endpoints: server.endpoints.map((endpoint) => ({
      id: endpoint.id,
      address: server.username ? endpoint.address : endpoint.address,
      label: server.username ? endpoint.address : endpoint.label,
    })),
  }))
  return out
}

function formatSshTarget(username, address) {
  return username + '@' + (address.includes(':') ? '[' + address + ']' : address)
}

function sshTargetForDisplay(record) {
  return record.username ? formatSshTarget(record.username, record.address) : record.target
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
  const selecting = new Set()
  // Workspaces whose saved remote directory is being changed. Reconciliation
  // and session selection changes skip these until the update commits or rolls back.
  const workspaceDirectoryUpdates = new Set()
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
      const legacy = typeof server.username !== 'string'
      const address = legacy ? endpoint.address : endpoint.address
      const record = {
        handle: PREFIX + server.id + ':' + endpoint.id,
        serverId: server.id,
        serverName: legacy ? server.name : server.username,
        username: legacy ? null : server.username,
        endpointId: endpoint.id,
        label: legacy ? endpoint.label : endpoint.address,
        target: legacy ? endpoint.target : formatSshTarget(server.username, endpoint.address),
        address,
        defaultCwd: legacy ? server.defaultCwd : null,
        hostKey: legacy ? server.hostKey : '',
        node: legacy ? server.node : '',
        password: legacy ? null : server.password,
        phase: 'connecting',
        changedAt: Date.now(),
        lastAttemptAt: null,
        lastProbeAt: null,
        lastOkAt: null,
        lastError: null,
        remoteHome: null,
        consecutiveFailures: 0,
        registrationError: null,
        retryRequested: false,
        retrying: false,
        wake: null,
      }
      endpoints.push(record)
      byHandle.set(record.handle, record)
    }
  }

  function selectionOf(session) {
    const current = ctx.execHostPolicy.currentHost(session)
    if (current.kind === 'local') return undefined
    return { host: current.id, cwd: current.cwd }
  }

  // DSH 0.4 persists the allowlist separately from the selected host. Older
  // sessions can already have a remote cwd but still allow only local calls.
  function restoreHostPolicy(session) {
    const policy = ctx.execHostPolicy
    const current = policy.currentHost(session)
    const ours = (host) => host.kind === 'exec-host' && isSshHandle(host.id)
    const allowed = policy.allowedHosts(session)
    const localWithSshAccess = current.kind === 'local' && allowed.some(ours) && allowed.every(host => host.kind === 'local' || ours(host))
    if (ours(current) || localWithSshAccess) {
      policy.setAllowedHosts(session, [current])
    }
  }

  // Only commit a directory already checked on its SSH host, or restore a
  // previous selection. DSH requires the target to be allowed before switching.
  async function setSelection(session, selection) {
    const agent = ctx.agents.get(session.id)
    if (!agent) throw httpError(409, 'session has no live agent')
    if (disposed) throw httpError(503, 'ssh_pure is shutting down')
    const policy = ctx.execHostPolicy
    const previous = policy.allowedHosts(session)
    const target = selection
      ? { kind: 'exec-host', id: selection.host, cwd: selection.cwd }
      : { kind: 'local' }
    policy.setAllowedHosts(session, [target])
    try {
      await policy.setCurrentHost(agent, target, lifetime.signal)
    } catch (error) {
      policy.setAllowedHosts(session, previous)
      throw error
    }
    return selectionOf(session)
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
    try { current = selectionOf(session) } catch {}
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
    // A selection needs realpath and stat only, even for a large project.
    if (request.limit === 0) return { path: canonical, crumbs: [], entries: [], truncated: false }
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

  async function requestRemoteListing(record, inputPath, limit = LIST_LIMIT) {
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
      const listing = await listRemoteDirectories(record.handle, { path, limit }, { signal: controller.signal })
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

  async function checkedRemotePath(record, cwd) {
    const { path } = await requestRemoteListing(record, cwd, 0)
    if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + record.handle)
    return path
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

  function workspaceMainDirectory(workspace) {
    if (!workspace) return null
    return ctx.workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)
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
        try { selection = selectionOf(session) } catch {}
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
        try { selection = selectionOf(session) } catch {}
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
        if (workspaceDirectoryUpdates.has(workspaceId)) continue
        let workspace
        try { workspace = ctx.workspaceRegistry.get(workspaceId) } catch {}
        if (!workspace) continue
        const record = byHandle.get(bindingHandle(binding)) || null
        for (const sessionId of Array.from(workspace.sessionIds || [])) {
          if (disposed) return
          const session = ctx.sessions.get(sessionId)
          if (!session) continue
          let selection = null
          try { selection = selectionOf(session) } catch { continue }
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
          if (selecting.has(sid) || !ctx.agents.get(session.id)) continue
          selecting.add(sid)
          try {
            const cwd = await checkedRemotePath(record, binding.cwd)
            if (bindings.get(workspaceId) !== binding || selectionOf(session)) continue
            const selected = await setSelection(session, { host: record.handle, cwd })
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
          } finally {
            selecting.delete(sid)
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

  function wakeWatchdog(record) {
    record.retryRequested = true
    const wake = record.wake
    if (typeof wake === 'function') {
      record.wake = null
      wake()
    }
  }

  function watchdogSleep(record, ms) {
    if (disposed || lifetime.signal.aborted) return Promise.resolve()
    if (record.retryRequested) { record.retryRequested = false; return Promise.resolve() }
    return new Promise((resolve) => {
      let done = false
      let timer = null
      const finish = () => {
        if (done) return
        done = true
        if (timer !== null) clearTimeout(timer)
        lifetime.signal.removeEventListener('abort', finish)
        if (record.wake === finish) record.wake = null
        resolve()
      }
      timer = setTimeout(finish, ms)
      record.wake = finish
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
      try { selection = selectionOf(agent.session) } catch { continue }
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
    try { selection = selectionOf(session) } catch (error) {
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
    if (record) return { managed: true, blocked: record.phase !== 'connected', reason: record.phase, record, cwd: selection.cwd }
    if (isSshHandle(host)) {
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

  function canAdmit(session, route = routeFor(session)) {
    if (selecting.has(String(session.id))) return 'ssh_pure: 正在切换会话执行主机，请稍后重试。'
    return route.blocked ? blockedMessage(route.reason, route) : null
  }

  // Nested calls inherit the host and cwd of the original run_code, even
  // after a switch. Reject that stale target before the tool runs.
  ctx.tools.guard(({ agent, definition, host }) => {
    if (!agent || definition?.host === 'independent' || definition?.host === 'explicit') return
    const route = routeFor(agent.session)
    const denial = canAdmit(agent.session, route)
    if (denial) return denial
    if (route.managed ? host?.id !== route.record.handle || host?.cwd !== route.cwd : isSshHandle(host?.id)) {
      return 'ssh_pure: 会话主机或工作目录已改变，请在新的工具调用中重试。'
    }
  })

  // The built-in host prompt is hidden when only one machine is allowed.
  ctx.systemPrompt.context({
    name: 'ssh_pure:remote',
    order: ctx.systemPrompt.getContextOrder('WORKING_DIRECTORY') + 1,
    required: true,
    interpolate: false,
    text: ({ agent }) => {
      if (!agent) return ''
      const selection = selectionOf(agent.session)
      if (!isSshHandle(selection?.host)) return ''
      return 'SSH host ' + JSON.stringify(selection.host) + ', remote directory ' + JSON.stringify(selection.cwd) +
        '. Use the bound file tools and bash for all project work. The run_code JavaScript process is local. Do not use local Node.js APIs or local paths for remote work.'
    },
  })

  function installGuard(agent) {
    if (disposed || guardRecords.has(agent)) return
    restoreHostPolicy(agent.session)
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
      const probeOptions = { signal: controller.signal }
      if (!record.hostKey) {
        probeOptions.confirm = async (question) => {
          let summary = 'unknown host key'
          try {
            const keys = question && Array.isArray(question.keys) ? question.keys : []
            if (keys.length) summary = keys.map((key) => String(key.type || 'key') + ' ' + String(key.fingerprint || key.sha256 || '?')).join(', ')
            else if (question && question.detail) summary = String(question.detail).slice(0, 300)
          } catch {}
          log('warn', record.handle + ' trusting new SSH host key on first connection: ' + summary)
          return true
        }
      }
      const reply = await probe(record.handle, {}, probeOptions)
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
        await watchdogSleep(record, 250)
        continue
      }
      missingSince = null
      record.lastAttemptAt = Date.now()
      record.retryRequested = false
      record.retrying = true
      const timeout = record.phase === 'connected' ? runtimeConfig.probeTimeoutMs
        : Math.max(runtimeConfig.initialTimeoutMs, runtimeConfig.reconnectTimeoutMs)
      let outcome
      try { outcome = await attempt(record, timeout) } finally { record.retrying = false }
      if (disposed) break
      if (outcome.ok) {
        record.consecutiveFailures = 0
        record.lastOkAt = Date.now()
        markConnected(record)
        await watchdogSleep(record, runtimeConfig.heartbeatMs)
      } else {
        record.consecutiveFailures++
        const message = describeError(outcome.error)
        record.lastError = message
        log('warn', record.handle + ' probe failed (' + record.consecutiveFailures + '): ' + message)
        if ((record.phase === 'connected' || record.phase === 'connecting') && record.consecutiveFailures >= runtimeConfig.failureLimit) {
          markDisconnected(record, message)
        }
        await watchdogSleep(record, runtimeConfig.retryMs)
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
        markDisconnected(record, message)
      }
      return
    }
    if (disposed) return
    try {
      const active = new Set(endpoints.filter((record) => record.password).map((record) => record.serverId + '--' + record.endpointId))
      await pruneStalePasswordWrappers(credentialHelperPaths(), active)
    } catch (error) { log('warn', 'could not prune stale password wrappers: ' + describeError(error)) }
    const children = []
    let credentialHelpers = null
    for (const record of endpoints) {
      if (disposed) return
      try {
        const raw = { handle: record.handle, displayName: record.serverName + ' / ' + record.label, host: record.target }
        if (record.password) {
          if (!credentialHelpers) credentialHelpers = await ensureCredentialHelpers()
          raw.ssh = await writePasswordEndpointWrapper(credentialHelpers, record.serverId, record.endpointId, record.password)
          // The official provider's 12 s Node-download timeout is too short for a
          // cold managed-runtime download on many links. Password-configured
          // endpoints have no manual Node field, so give first-time provisioning
          // enough time; the watchdog below allows the same bootstrap window.
          raw.bootstrap = { node: { downloadTimeoutMs: PASSWORD_NODE_DOWNLOAD_TIMEOUT_MS } }
        } else {
          if (record.node) raw.node = record.node
          if (record.hostKey) raw.hostKeys = [record.hostKey]
        }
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
      target: sshTargetForDisplay(record),
      address: record.address,
      defaultCwd: record.defaultCwd,
      phase: record.phase,
      connected: record.phase === 'connected',
      retrying: record.retrying || record.retryRequested,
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
    if (!isSshHandle(host)) return null
    const record = byHandle.get(host)
    if (!record) return { handle: host, cwd: selection.cwd, blocked: true, reason: 'stale', phase: 'stale' }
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
      try { selection = selectionOf(session) } catch { continue }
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
        workspaceId, title: workspace ? workspace.title : null, path: workspaceMainDirectory(workspace),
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
      config: publicConfig(runtimeConfig),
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

  async function prepareConfigForSave(candidate) {
    if (!isObject(candidate)) throw new Error('ssh_pure config must be an object')
    if (!Array.isArray(candidate.servers)) return candidate
    let helpers = null
    const prepared = Object.assign({}, candidate)
    prepared.servers = []
    for (let index = 0; index < candidate.servers.length; index++) {
      const input = candidate.servers[index]
      if (!isObject(input)) { prepared.servers.push(input); continue }
      // Keep the previous alias/key layout writable for backwards compatibility.
      const pureLegacy = !hasOwn(input, 'username') && !hasOwn(input, 'password') && !hasOwn(input, 'passwordSet') && !hasOwn(input, 'legacy') && hasOwn(input, 'defaultCwd')
      if (pureLegacy) { prepared.servers.push(input); continue }
      const server = Object.assign({}, input)
      delete server.passwordSet
      delete server.legacy
      const label = 'server ' + (typeof input.id === 'string' ? input.id : index) + ' password'
      if (typeof input.password === 'string' && input.password.length > 0) {
        validateSshPassword(input.password, label)
        if (!helpers) helpers = await ensureCredentialHelpers()
        server.password = protectSecretWithDpapi(input.password, helpers)
      } else {
        const previous = runtimeConfig.servers.find((entry) => entry.id === input.id && entry.username && entry.password)
        const reuse = (input.passwordSet === true || input.legacy === true) && previous && previous.password
        if (!reuse) throw new Error(label + ' is required; enter a password and save again')
        server.password = previous.password
      }
      prepared.servers.push(server)
    }
    return prepared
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
      const prepared = await prepareConfigForSave(candidate)
      const normalized = normalizeConfig(prepared)
      const editor = ctx.get('configEditor')
      if (!editor || typeof editor.edit !== 'function') throw httpError(503, 'configEditor service is unavailable')
      if (!pluginEntry) throw httpError(503, 'the ssh_pure configuration entry is unavailable')
      await editor.edit(pluginEntry, () => clone(normalized))
      return sendJson(res, 200, { ok: true, config: publicConfig(normalized) }, req.method)
    } catch (error) {
      log('warn', 'config save failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 400, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleRetry(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin retry requests are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      let targets = endpoints
      if (hasOwn(body, 'handle') && body.handle !== null) {
        if (typeof body.handle !== 'string' || body.handle.length === 0) throw httpError(400, 'handle must be a non-empty string')
        const record = byHandle.get(body.handle)
        if (!record) throw httpError(404, 'SSH endpoint not found: ' + body.handle)
        targets = [record]
      }
      const scheduled = []
      const skipped = []
      for (const record of targets) {
        if (record.phase === 'connected') { skipped.push({ handle: record.handle, reason: 'connected' }); continue }
        if (record.registrationError) { skipped.push({ handle: record.handle, reason: 'registration', error: record.registrationError }); continue }
        wakeWatchdog(record)
        scheduled.push(record.handle)
      }
      if (targets.length === 1 && scheduled.length === 0 && skipped[0] && skipped[0].reason === 'registration') {
        throw httpError(409, 'the endpoint provider failed to register; save the settings to reload ssh_pure: ' + skipped[0].error)
      }
      if (scheduled.length > 0) log('info', 'manual retry requested for ' + scheduled.length + ' SSH endpoint(s)')
      return sendJson(res, 200, { ok: true, scheduled, skipped }, req.method)
    } catch (error) {
      return sendJson(res, error.httpStatus || 400, { ok: false, error: describeError(error) }, req.method)
    }
  }

  async function handleSelect(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin selection changes are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    let changingId
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      const sessionId = body.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) throw httpError(400, 'sessionId is required')
      const session = ctx.sessions.get(sessionId)
      if (!session) throw httpError(404, 'session not found: ' + sessionId)
      const currentWorkspace = workspaceOfSession(session)
      if (currentWorkspace && workspaceDirectoryUpdates.has(String(currentWorkspace.id))) {
        throw httpError(409, 'a workspace path change is in progress for this session; try again when it finishes')
      }
      if (!hasOwn(body, 'endpoint')) throw httpError(400, 'endpoint is required (a handle or null for local)')
      if (selecting.has(sessionId)) throw httpError(409, 'this session is already switching hosts')
      selecting.add(sessionId)
      changingId = sessionId
      if (body.endpoint === null) {
        await setSelection(session, undefined)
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
      let cwd
      try {
        cwd = await checkedRemotePath(record, choice.cwd)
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
            recovered = await checkedRemotePath(record, fallback)
            log('warn', 'inferred directory ' + choice.cwd + ' was unusable for session ' + sessionId + '; using ' + fallback + ' instead: ' + describeError(error))
            break
          } catch (fallbackError) { lastError = fallbackError }
        }
        if (!recovered) throw lastError
        cwd = recovered
        choice.source = 'default-fallback'
      }
      const selected = await setSelection(session, { host: record.handle, cwd })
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
    } finally {
      if (changingId) selecting.delete(changingId)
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
      if (selecting.has(sessionId)) throw httpError(409, 'this session is switching hosts')
      let selection = null
      try { selection = selectionOf(session) } catch (error) {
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
      const remotePath = await checkedRemotePath(record, requestedCwd)
      let title = remotePath === '/' ? 'SSH /' : (remotePath.split('/').filter(Boolean).pop() || 'SSH workspace')
      if (body.title !== undefined && body.title !== null && typeof body.title !== 'string') throw httpError(400, 'title must be a string')
      if (typeof body.title === 'string' && body.title.trim()) title = cleanText(body.title, 'workspace title', 120, true)
      for (const [workspaceId, binding] of bindings.entries()) {
        if (bindingHandle(binding) !== record.handle || !sameRemoteDirectory(binding.cwd, remotePath)) continue
        let existing = null
        try { existing = ctx.workspaceRegistry.get(workspaceId) } catch {}
        if (!existing) continue
        scheduleWorkspaceReconcile(0)
        return sendJson(res, 200, {
          ok: true, existing: true,
          workspace: { workspaceId: String(existing.id), path: workspaceMainDirectory(existing), title: existing.title },
          binding,
        }, req.method)
      }
      const root = nodePath.join(process.env.DSH_HOME || nodePath.join(nodeOs.homedir(), '.dsh'), 'ssh-pure', 'workspaces')
      await nodeFs.mkdir(root, { recursive: true })
      anchor = nodePath.join(root, randomUUID())
      await nodeFs.mkdir(anchor, { recursive: false })
      createdWorkspace = await ctx.workspaceRegistry.create(anchor, title)
      const binding = await storeBinding(String(createdWorkspace.id), {
        serverId: record.serverId, endpointId: record.endpointId, cwd: remotePath,
        boundAt: Date.now(), updatedAt: Date.now(), claimedSessionIds: [],
      })
      log('info', 'created remote workspace ' + String(createdWorkspace.id) + ' from ' + record.handle + ' ' + remotePath)
      scheduleWorkspaceReconcile(0)
      return sendJson(res, 200, {
        ok: true,
        workspace: { workspaceId: String(createdWorkspace.id), path: workspaceMainDirectory(createdWorkspace), title: createdWorkspace.title },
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


  async function handleWorkspaceDirectory(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' }, req.method, { allow: 'POST' })
    if (!isSameOrigin(req)) return sendJson(res, 403, { ok: false, error: 'cross-origin workspace directory changes are refused' }, req.method)
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' }, req.method)
    }
    let lockedWorkspaceId = null
    try {
      const body = await readJsonBody(req)
      if (!isObject(body)) throw httpError(400, 'body must be a JSON object')
      if (typeof body.workspaceId !== 'string' || !body.workspaceId) throw httpError(400, 'workspaceId is required')
      const workspaceId = body.workspaceId
      const requestedPath = asRemoteDirectory(body.path)
      if (!requestedPath) throw httpError(400, 'path must be an absolute POSIX path without control characters')
      let workspace = null
      try { workspace = ctx.workspaceRegistry.get(workspaceId) } catch {}
      if (!workspace) throw httpError(404, 'workspace not found: ' + workspaceId)
      if (workspaceDirectoryUpdates.has(workspaceId)) throw httpError(409, 'a path change is already in progress for this workspace')
      let binding = bindings.get(workspaceId)
      if (!binding) throw httpError(409, 'this workspace is not bound to an ssh_pure endpoint')
      let record = byHandle.get(bindingHandle(binding))
      if (!record) throw httpError(409, 'the endpoint remembered by this workspace is no longer configured')
      if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + record.handle)

      // Serialize with reconciliation. The lock also makes selection changes for
      // this workspace return 409 until every session is committed or restored.
      workspaceDirectoryUpdates.add(workspaceId)
      lockedWorkspaceId = workspaceId
      const waitUntil = Date.now() + 15000
      while (reconciling && Date.now() < waitUntil) await new Promise((resolve) => setTimeout(resolve, 10))
      if (reconciling) throw httpError(409, 'workspace reconciliation is still running; try again')
      if (disposed || lifetime.signal.aborted) throw httpError(503, 'ssh_pure is shutting down')
      binding = bindings.get(workspaceId)
      if (!binding) throw httpError(409, 'this workspace is not bound to an ssh_pure endpoint')
      record = byHandle.get(bindingHandle(binding))
      if (!record) throw httpError(409, 'the endpoint remembered by this workspace is no longer configured')
      if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + record.handle)
      workspace = ctx.workspaceRegistry.get(workspaceId)
      if (!workspace) throw httpError(404, 'workspace not found: ' + workspaceId)
      const expectedBinding = binding
      const remotePath = await checkedRemotePath(record, requestedPath)
      if (bindings.get(workspaceId) !== expectedBinding) throw httpError(409, 'the workspace binding changed while its path was being checked; try again')
      if (disposed || lifetime.signal.aborted) throw httpError(503, 'ssh_pure is shutting down')

      // This is a workspace default for the bound endpoint. Sessions currently
      // routed to that endpoint change with it, as do eligible pending sessions.
      // Explicit selections on another host or the local host are left alone.
      const targets = []
      const skippedSessionIds = []
      const missingSessionIds = []
      for (const rawId of Array.from(workspace.sessionIds || [])) {
        const sessionId = String(rawId)
        if (selecting.has(sessionId)) throw httpError(409, 'a session in this workspace is switching hosts')
        const session = ctx.sessions.get(sessionId)
        if (!session || !ctx.agents.get(sessionId)) { missingSessionIds.push(sessionId); continue }
        let selection = null
        try { selection = selectionOf(session) } catch { skippedSessionIds.push(sessionId); continue }
        if (selection) {
          if (selection.host === record.handle) {
            targets.push({ session, previous: { host: selection.host, cwd: selection.cwd } })
          } else skippedSessionIds.push(sessionId)
        } else if (bindingEligible(expectedBinding, session)) {
          targets.push({ session, previous: null })
        } else skippedSessionIds.push(sessionId)
      }

      const applied = []
      let committed = false
      try {
        for (const target of targets) {
          const selected = await setSelection(target.session, { host: record.handle, cwd: remotePath })
          if (!selected || selected.host !== record.handle) throw new Error('a session did not retain the workspace ssh_pure endpoint')
          applied.push(target)
          if (disposed || lifetime.signal.aborted) throw httpError(503, 'ssh_pure is shutting down')
        }
        if (bindings.get(workspaceId) !== expectedBinding) throw httpError(409, 'the workspace binding changed during the path change')
        if (record.phase !== 'connected') throw httpError(409, 'endpoint is not connected: ' + record.handle)
        const claimed = new Set(expectedBinding.claimedSessionIds)
        for (const target of applied) claimed.add(String(target.session.id))
        const saved = await storeBinding(workspaceId, {
          ...expectedBinding, cwd: remotePath, updatedAt: Date.now(), claimedSessionIds: Array.from(claimed),
        })
        committed = true
        for (const target of applied) autoErrors.delete(String(target.session.id))
        log('info', 'workspace ' + workspaceId + ' directory -> ' + record.handle + ' ' + remotePath + ' (' + applied.length + ' session(s) updated)')
        return sendJson(res, 200, {
          ok: true, workspaceId, path: remotePath, previousPath: expectedBinding.cwd,
          updatedSessionIds: applied.map((target) => String(target.session.id)),
          skippedSessionIds, missingSessionIds, binding: saved,
        }, req.method)
      } catch (error) {
        if (committed) throw error
        const rollbackErrors = []
        for (const target of applied.slice().reverse()) {
          try {
            if (target.previous) {
              const restored = await setSelection(target.session, target.previous)
              if (!restored || restored.host !== target.previous.host) throw new Error('the original execution host was not restored')
            } else {
              await setSelection(target.session, undefined)
              if (selectionOf(target.session)) throw new Error('the original local selection was not restored')
            }
          } catch (rollbackError) {
            const detail = String(target.session.id) + ': ' + describeError(rollbackError)
            rollbackErrors.push(detail)
            log('error', 'workspace directory rollback failed for session ' + detail)
          }
        }
        if (rollbackErrors.length > 0) {
          throw httpError(error.httpStatus || 502, describeError(error) + '; rollback failed: ' + rollbackErrors.join('; '))
        }
        throw error
      }
    } catch (error) {
      if (!error.httpStatus) log('warn', 'workspace directory change failed: ' + describeError(error))
      return sendJson(res, error.httpStatus || 409, { ok: false, error: describeError(error) }, req.method)
    } finally {
      if (lockedWorkspaceId !== null) {
        workspaceDirectoryUpdates.delete(lockedWorkspaceId)
        if (bindingReady && !disposed) scheduleWorkspaceReconcile(0)
      }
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
      [RETRY_PATH, wrapRoute(handleRetry)],
      [SELECT_PATH, wrapRoute(handleSelect)],
      [BROWSE_PATH, wrapRoute(handleBrowse)],
      [LOCAL_DIRECTORY_PATH, wrapRoute(handleLocalDirectory)],
      [REMOTE_WORKSPACE_PATH, wrapRoute(handleCreateRemoteWorkspace)],
      [WORKSPACE_DIRECTORY_PATH, wrapRoute(handleWorkspaceDirectory)],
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
