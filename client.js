window.__ModuleLoader__.load({
  id: 'ssh_pure',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'ssh_pure'
    const STATUS_PATH = '/ssh-pure/status'
    const CONFIG_PATH = '/ssh-pure/config'
    const SELECT_PATH = '/ssh-pure/select'
    const POLL_MS = 1000
    const FETCH_TIMEOUT_MS = 5000
    const LOCAL = '__ssh_pure_local__'

    const zh = {
      'settings.nav': 'SSH Pure',
      'settings.title': 'SSH Pure 远程连接',
      'settings.description': 'ssh_pure 只为显式绑定的会话选择执行主机。本地会话和其他执行主机不会受影响。选择远程端点后，可在会话标题旁直接修改该会话的远程工作目录。',
      'settings.loading': '正在读取 ssh_pure 状态…',
      'settings.pollError': '状态刷新失败：{error}。界面保留上一次有效的状态。',
      'settings.configError': '当前 ssh_pure 配置无效，运行时已回退到默认配置：{error}',
      'settings.connection': '连接与超时',
      'settings.connectionNote': '时间单位为毫秒。连通性检查失败达到阈值后，只中断并阻止绑定了该端点的会话。',
      'settings.heartbeatMs': '心跳间隔',
      'settings.probeTimeoutMs': '心跳超时',
      'settings.failureLimit': '连续失败阈值',
      'settings.retryMs': '失败后重试间隔',
      'settings.initialTimeoutMs': '首次连接超时',
      'settings.reconnectTimeoutMs': '重连尝试超时',
      'settings.registrationWaitMs': '等待执行主机注册',
      'settings.servers': '服务器与端点',
      'settings.serversNote': '同一服务器可配置多个可连接的地址。为会话切换地址时会保留同一会话；同一服务器的端点间切换保留当前工作目录。会话标题旁的「修改路径」只修改当前会话的项目目录；这里的默认远程工作目录只是没有历史项目目录时的初始值。',
      'settings.emptyServers': '还没有配置服务器。保存时会关闭所有 ssh_pure 远程执行。',
      'settings.addServer': '添加服务器',
      'settings.removeServer': '删除服务器',
      'settings.addEndpoint': '添加地址',
      'settings.removeEndpoint': '删除此地址',
      'settings.serverName': '显示名称',
      'settings.defaultCwd': '默认远程工作目录',
      'settings.hostKey': '主机公钥指纹（SHA256，可选）',
      'settings.node': '远端 Node.js 路径（可选）',
      'settings.endpointLabel': '地址名称',
      'settings.endpointTarget': 'SSH 目标（别名或 user@host）',
      'settings.endpointAddress': 'IP / 地址（仅用于显示）',
      'settings.namePlaceholder': '例如 my-server',
      'settings.cwdPlaceholder': '/home/user/project',
      'settings.hostKeyPlaceholder': 'SHA256:...',
      'settings.nodePlaceholder': '/home/user/.local/bin/node',
      'settings.labelPlaceholder': '例如 LAN',
      'settings.targetPlaceholder': '例如 my-server 或 user@host',
      'settings.addressPlaceholder': '例如 192.0.2.10',
      'settings.unnamedServer': '未命名服务器',
      'settings.unnamedEndpoint': '未命名地址',
      'settings.lastError': '最近错误：',
      'settings.save': '保存设置',
      'settings.saving': '正在保存…',
      'settings.reset': '撤销更改',
      'settings.saved': '已保存，ssh_pure 已重新加载。',
      'settings.saveFailed': '保存失败：{error}',
      'settings.unsaved': '有未保存的更改',
      'settings.refresh': '刷新状态',
      'settings.statusHeading': '端点实时状态',
      'settings.noEndpointStatus': '尚未保存的地址在保存后才能连接。',
      'settings.id': 'ID：{id}',
      'settings.endpointTitle': '地址 {n}',
      'settings.blockedSteps': '已拒绝的远程步骤数：{count}',
      'phase.connecting': '连接中',
      'phase.connected': '已连接',
      'phase.disconnected': '已断开',
      'phase.stale': '已失效',
      'header.select': '选择此会话的 SSH 执行主机',
      'header.local': '本地',
      'header.otherHost': '其他执行主机',
      'header.stale': '已失效的 ssh_pure 端点',
      'header.unknown': '未知端点',
      'header.busy': '切换中…',
      'header.failed': '切换失败',
      'header.unavailable': '未连接',
      'header.connecting': '连接中',
      'header.editPath': '修改路径',
      'header.editPathHint': '修改此会话的远程工作目录（不影响本地路径和其他会话）',
      'header.pathLabel': '远程工作目录路径',
      'header.pathPlaceholder': '/home/user/project',
      'header.pathRequired': '请输入远程目录路径',
      'header.pathAbsolute': '路径必须是以 / 开头的绝对路径',
      'header.savePath': '保存',
      'header.cancelPath': '取消',
      'header.savingPath': '保存中…',
      'header.pathFailed': '路径保存失败',
      'block.connecting': 'ssh_pure：这个会话绑定的 SSH 端点正在连接，暂时不能发送消息。',
      'block.disconnected': 'ssh_pure：这个会话绑定的 SSH 端点已断开，仅此会话已中断；重连前不能发送消息。',
      'block.stale': 'ssh_pure：这个会话绑定的 ssh_pure 端点已失效，请重新选择端点或切回本地。',
      'block.unknown': 'ssh_pure：这个会话绑定的 SSH 端点当前不可用，暂时不能发送消息。',
    }

    const en = {
      'settings.nav': 'SSH Pure',
      'settings.title': 'SSH Pure remote connections',
      'settings.description': 'ssh_pure changes the execution host only for sessions you explicitly bind. Local sessions and other execution hosts are unaffected. After choosing a remote endpoint, edit that session’s remote working directory beside the session title.',
      'settings.loading': 'Reading ssh_pure status…',
      'settings.pollError': 'Status refresh failed: {error}. The last valid state is kept.',
      'settings.configError': 'The current ssh_pure configuration is invalid; the runtime fell back to defaults: {error}',
      'settings.connection': 'Connection and timeouts',
      'settings.connectionNote': 'Times are in milliseconds. After the failure threshold is reached, only sessions bound to that endpoint are interrupted and blocked.',
      'settings.heartbeatMs': 'Heartbeat interval',
      'settings.probeTimeoutMs': 'Heartbeat timeout',
      'settings.failureLimit': 'Failure threshold',
      'settings.retryMs': 'Retry delay after failure',
      'settings.initialTimeoutMs': 'First connection timeout',
      'settings.reconnectTimeoutMs': 'Reconnect attempt timeout',
      'settings.registrationWaitMs': 'Exec-host registration wait',
      'settings.servers': 'Servers and endpoints',
      'settings.serversNote': 'A server can have several reachable addresses. Switching an address keeps the same session; switching between endpoints of one server keeps the current working directory. “Edit path” beside the session title changes only this session’s project directory; the default remote directory here is only the initial fallback when no prior project directory is known.',
      'settings.emptyServers': 'No servers are configured. Saving with no servers disables all ssh_pure remote execution.',
      'settings.addServer': 'Add server',
      'settings.removeServer': 'Remove server',
      'settings.addEndpoint': 'Add address',
      'settings.removeEndpoint': 'Remove address',
      'settings.serverName': 'Display name',
      'settings.defaultCwd': 'Default remote working directory',
      'settings.hostKey': 'Host public-key fingerprint (SHA256, optional)',
      'settings.node': 'Remote Node.js path (optional)',
      'settings.endpointLabel': 'Address label',
      'settings.endpointTarget': 'SSH target (alias or user@host)',
      'settings.endpointAddress': 'IP / address (display only)',
      'settings.namePlaceholder': 'e.g. my-server',
      'settings.cwdPlaceholder': '/home/user/project',
      'settings.hostKeyPlaceholder': 'SHA256:...',
      'settings.nodePlaceholder': '/home/user/.local/bin/node',
      'settings.labelPlaceholder': 'e.g. LAN',
      'settings.targetPlaceholder': 'e.g. my-server or user@host',
      'settings.addressPlaceholder': 'e.g. 192.0.2.10',
      'settings.unnamedServer': 'Unnamed server',
      'settings.unnamedEndpoint': 'Unnamed address',
      'settings.lastError': 'Last error: ', 
      'settings.save': 'Save settings',
      'settings.saving': 'Saving…',
      'settings.reset': 'Discard changes',
      'settings.saved': 'Saved. ssh_pure has been reloaded.',
      'settings.saveFailed': 'Save failed: {error}',
      'settings.unsaved': 'Unsaved changes',
      'settings.refresh': 'Refresh status',
      'settings.statusHeading': 'Live endpoint status',
      'settings.noEndpointStatus': 'An address that has not been saved cannot connect yet.',
      'settings.id': 'ID: {id}',
      'settings.endpointTitle': 'Address {n}',
      'settings.blockedSteps': 'Rejected remote steps: {count}',
      'phase.connecting': 'Connecting',
      'phase.connected': 'Connected',
      'phase.disconnected': 'Disconnected',
      'phase.stale': 'Stale',
      'header.select': 'Execution host for this session',
      'header.local': 'Local',
      'header.otherHost': 'Other execution host',
      'header.stale': 'Stale ssh_pure endpoint',
      'header.unknown': 'Unknown endpoint',
      'header.busy': 'Switching…',
      'header.failed': 'Switch failed',
      'header.unavailable': 'not connected',
      'header.connecting': 'connecting',
      'header.editPath': 'Edit path',
      'header.editPathHint': 'Change this session’s remote working directory (local path and other sessions are unaffected)',
      'header.pathLabel': 'Remote working directory path',
      'header.pathPlaceholder': '/home/user/project',
      'header.pathRequired': 'Enter a remote directory path',
      'header.pathAbsolute': 'The path must be absolute and start with /',
      'header.savePath': 'Save',
      'header.cancelPath': 'Cancel',
      'header.savingPath': 'Saving…',
      'header.pathFailed': 'Could not save path',
      'block.connecting': 'ssh_pure: the SSH endpoint bound to this session is connecting. Messages cannot be sent yet.',
      'block.disconnected': 'ssh_pure: the SSH endpoint bound to this session is disconnected. Only this session was interrupted and cannot send messages until it reconnects.',
      'block.stale': 'ssh_pure: this session is bound to an ssh_pure endpoint that no longer exists. Choose another endpoint or switch back to local.',
      'block.unknown': 'ssh_pure: the SSH endpoint bound to this session is unavailable. Messages cannot be sent.',
    }

    function fmt(text, vars) {
      let out = String(text)
      for (const key of Object.keys(vars || {})) out = out.split('{' + key + '}').join(String(vars[key]))
      return out
    }

    function errorMessage(error) {
      if (!error) return 'unknown error'
      return String(error.message || error)
    }

    function configToDraft(config) {
      const source = config && typeof config === 'object' ? config : {}
      const servers = Array.isArray(source.servers) ? source.servers : []
      return {
        version: 1,
        heartbeatMs: String(source.heartbeatMs == null ? '' : source.heartbeatMs),
        probeTimeoutMs: String(source.probeTimeoutMs == null ? '' : source.probeTimeoutMs),
        failureLimit: String(source.failureLimit == null ? '' : source.failureLimit),
        retryMs: String(source.retryMs == null ? '' : source.retryMs),
        initialTimeoutMs: String(source.initialTimeoutMs == null ? '' : source.initialTimeoutMs),
        reconnectTimeoutMs: String(source.reconnectTimeoutMs == null ? '' : source.reconnectTimeoutMs),
        registrationWaitMs: String(source.registrationWaitMs == null ? '' : source.registrationWaitMs),
        servers: servers.map(function (server) {
          const endpoints = Array.isArray(server.endpoints) ? server.endpoints : []
          return {
            id: String(server.id == null ? '' : server.id),
            name: String(server.name == null ? '' : server.name),
            defaultCwd: String(server.defaultCwd == null ? '' : server.defaultCwd),
            hostKey: String(server.hostKey == null ? '' : server.hostKey),
            node: String(server.node == null ? '' : server.node),
            endpoints: endpoints.map(function (endpoint) {
              return {
                id: String(endpoint.id == null ? '' : endpoint.id),
                label: String(endpoint.label == null ? '' : endpoint.label),
                target: String(endpoint.target == null ? '' : endpoint.target),
                address: String(endpoint.address == null ? '' : endpoint.address),
              }
            }),
          }
        }),
      }
    }

    function nextId(taken, prefix) {
      let number = 1
      while (taken.has(prefix + number)) number += 1
      return prefix + number
    }

    async function postJson(path, payload) {
      const response = await fetch(path, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
      })
      let body = null
      try { body = await response.json() } catch {}
      if (!response.ok || !body || body.ok !== true) {
        throw new Error(body && body.error ? String(body.error) : 'HTTP ' + response.status)
      }
      return body
    }

    const ui = {
      page: { display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0, padding: '4px 0', color: 'var(--dsw-alias-label-primary)', fontSize: 13, lineHeight: 1.5 },
      h2: { margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.3 },
      h3: { margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.3 },
      p: { margin: 0, color: 'var(--dsw-alias-label-tertiary)', fontSize: 12 },
      card: { display: 'flex', flexDirection: 'column', gap: 12, padding: 14, minWidth: 0, border: '1px solid var(--dsw-alias-settings-card-stroke)', background: 'var(--dsw-alias-settings-card-fill)', borderRadius: 'var(--dsw-radius-xl)' },
      nestedCard: { display: 'flex', flexDirection: 'column', gap: 10, padding: 12, minWidth: 0, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)' },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 12, minWidth: 0 },
      endpointGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: 10, minWidth: 0 },
      field: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
      label: { fontSize: 12, fontWeight: 500, color: 'var(--dsw-alias-label-primary)' },
      muted: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)' },
      input: { width: '100%', boxSizing: 'border-box', minWidth: 0, padding: '6px 8px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-settings-card-fill)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 12 },
      mono: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
      button: { cursor: 'pointer', padding: '6px 10px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'transparent', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 12, lineHeight: 1.4 },
      primary: { fontWeight: 600, borderColor: 'var(--dsw-alias-state-business-primary)' },
      smallButton: { cursor: 'pointer', padding: '3px 8px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'transparent', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 11, lineHeight: 1.4 },
      row: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 },
      between: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0 },
      banner: { padding: '9px 12px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-fill-tsp-secondary)', color: 'var(--dsw-alias-label-primary)', fontSize: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
      badge: { display: 'inline-flex', alignItems: 'center', padding: '1px 7px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 999, fontSize: 11, color: 'var(--dsw-alias-label-secondary)', whiteSpace: 'nowrap' },
      errorLine: { fontSize: 11, color: 'var(--dsw-alias-label-tertiary)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
      headerRoot: { display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: 'min(560px, 52vw)', marginLeft: 4, fontSize: 12, lineHeight: 1.3 },
      headerSelect: { minWidth: 0, maxWidth: 230, height: 24, padding: '0 3px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-settings-card-fill)', color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 12 },
      headerPath: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--dsw-alias-label-tertiary)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11 },
      headerPathEditor: { display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 },
      headerPathInput: { width: 'clamp(120px, 18vw, 280px)', minWidth: 80, height: 24, boxSizing: 'border-box', padding: '0 6px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', background: 'var(--dsw-alias-settings-card-fill)', color: 'var(--dsw-alias-label-primary)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11 },
      headerError: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11 },
    }

    const numericKeys = ['heartbeatMs', 'probeTimeoutMs', 'failureLimit', 'retryMs', 'initialTimeoutMs', 'reconnectTimeoutMs', 'registrationWaitMs']

    return {
      inject: ['locale', 'sessions', 'slots'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ssh_pure: dictionaries')
        const t = ctx.locale.bind(NS)
        const phaseLabel = (phase) => {
          const key = 'phase.' + String(phase || '')
          const value = t(key)
          return value === key ? String(phase || 'unknown') : value
        }

        let statusState = { status: null, error: null, loaded: false }
        const listeners = new Set()
        const store = {
          subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
          getSnapshot() { return statusState },
        }
        const setStore = (next) => {
          if (next.status === statusState.status && next.error === statusState.error && next.loaded === statusState.loaded) return
          statusState = next
          for (const listener of Array.from(listeners)) { try { listener() } catch {} }
        }
        const useStore = () => React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)

        let stopped = false
        let inFlight = false
        let refreshQueued = false
        let timer = null
        let currentController = null
        let lastGoodStatus = null
        let lastGoodJson = ''
        const appliedBlocks = new Map()

        // The workspace sidebar exposes no slot for its folder glyph. Mark only
        // session rows currently routed through ssh_pure and point a scoped
        // style at the adjacent workspace header. The selector follows the
        // HoverCard wrapper around each tree row; if the DOM changes, styling
        // simply stops matching without affecting routing.
        const REMOTE_ROW_ATTR = 'data-ssh-pure-remote'
        const REMOTE_FOLDER_SELECTOR = 'div:has(> span > [data-row-key^="workspace:"]):has(> span > [data-row-key^="session:"][' + REMOTE_ROW_ATTR + '="true"]) > span > [data-row-key^="workspace:"] > span:first-child'
        const folderCutoutSvg = [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">',
          '<mask id="ssh"><rect width="24" height="24" fill="white"/><text x="12" y="16.8" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="7.2" font-weight="800" letter-spacing=".05" fill="black">SSH</text></mask>',
          '<path d="M2.2 7.2A2.4 2.4 0 0 1 4.6 4.8h4.1a2.4 2.4 0 0 1 1.87.9l1.15 1.4h7.68a2.4 2.4 0 0 1 2.4 2.4v7.7a2.4 2.4 0 0 1-2.4 2.4H4.6a2.4 2.4 0 0 1-2.4-2.4Z" fill="white" mask="url(#ssh)"/>',
          '</svg>'
        ].join('')
        const folderMaskUrl = 'url("data:image/svg+xml,' + encodeURIComponent(folderCutoutSvg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")'
        const remoteFolderCss = [
          REMOTE_FOLDER_SELECTOR + ' > svg { display: none !important; }',
          REMOTE_FOLDER_SELECTOR + '::after {',
          '  content: "";',
          '  display: block;',
          '  width: 16px;',
          '  height: 16px;',
          '  background-color: currentColor;',
          '  -webkit-mask-image: ' + folderMaskUrl + ';',
          '  mask-image: ' + folderMaskUrl + ';',
          '  -webkit-mask-position: center;',
          '  mask-position: center;',
          '  -webkit-mask-repeat: no-repeat;',
          '  mask-repeat: no-repeat;',
          '  -webkit-mask-size: contain;',
          '  mask-size: contain;',
          '}',
        ].join('\n')
        let folderStyle = null
        let folderSyncTimer = null

        function syncRemoteFolderRows(status) {
          if (typeof document === 'undefined' || !document.querySelectorAll) return
          const sessions = status && status.sessions && typeof status.sessions === 'object' ? status.sessions : {}
          for (const row of Array.from(document.querySelectorAll('[data-row-key^="session:"]'))) {
            const key = row.getAttribute('data-row-key') || ''
            const id = key.slice('session:'.length)
            if (Object.prototype.hasOwnProperty.call(sessions, id)) row.setAttribute(REMOTE_ROW_ATTR, 'true')
            else row.removeAttribute(REMOTE_ROW_ATTR)
          }
        }

        function scheduleRemoteFolderSync() {
          if (stopped || typeof document === 'undefined') return
          if (folderSyncTimer !== null) clearTimeout(folderSyncTimer)
          folderSyncTimer = setTimeout(() => {
            folderSyncTimer = null
            if (!stopped && lastGoodStatus) syncRemoteFolderRows(lastGoodStatus)
          }, 60)
        }

        function mountRemoteFolderStyle() {
          if (typeof document === 'undefined' || !document.head) return
          try {
            const style = document.createElement('style')
            style.setAttribute('data-ssh-pure', 'remote-folder')
            style.textContent = remoteFolderCss
            document.head.appendChild(style)
            folderStyle = style
          } catch {}
        }

        function blockText(reason) {
          if (reason === 'connecting') return t('block.connecting')
          if (reason === 'disconnected') return t('block.disconnected')
          if (reason === 'stale') return t('block.stale')
          return t('block.unknown')
        }

        function applyBlocks(status) {
          if (stopped) return
          const desired = new Map()
          const sessions = status && status.sessions && typeof status.sessions === 'object' ? status.sessions : {}
          for (const id of Object.keys(sessions)) {
            const info = sessions[id]
            if (info && info.blocked === true) desired.set(id, blockText(info.reason))
          }
          for (const entry of Array.from(desired.entries())) {
            const id = entry[0]
            const reason = entry[1]
            if (appliedBlocks.get(id) === reason) continue
            try {
              const conversation = ctx.sessions.scope(id) && ctx.sessions.scope(id).get('conversation')
              const blocks = conversation && conversation.blocks
              if (!blocks || typeof blocks.set !== 'function') continue
              blocks.set(id, { reason });
              appliedBlocks.set(id, reason)
            } catch {}
          }
          for (const id of Array.from(appliedBlocks.keys())) {
            if (desired.has(id)) continue
            try {
              const conversation = ctx.sessions.scope(id) && ctx.sessions.scope(id).get('conversation')
              const blocks = conversation && conversation.blocks
              if (!blocks || typeof blocks.set !== 'function') continue
              blocks.set(id, undefined);
              appliedBlocks.delete(id)
            } catch {}
          }
        }

        async function poll() {
          if (stopped) return
          if (inFlight) { refreshQueued = true; return }
          inFlight = true
          const controller = new AbortController()
          currentController = controller
          const killTimer = setTimeout(() => { try { controller.abort() } catch {} }, FETCH_TIMEOUT_MS)
          try {
            const response = await fetch(STATUS_PATH, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' }, signal: controller.signal })
            if (!response.ok) throw new Error('HTTP ' + response.status)
            const status = await response.json()
            if (stopped) return
            if (!status || status.ok !== true || !status.config || !Array.isArray(status.endpoints)) throw new Error('invalid ssh_pure status')
            lastGoodStatus = status
            const statusJson = JSON.stringify(status)
            if (statusJson !== lastGoodJson) { lastGoodJson = statusJson; setStore({ status, error: null, loaded: true }) }
            else if (statusState.error !== null) setStore({ status, error: null, loaded: true })
            applyBlocks(status)
            syncRemoteFolderRows(status)
            scheduleRemoteFolderSync()
          } catch (error) {
            if (stopped) return
            setStore({ status: statusState.status, error: errorMessage(error), loaded: true })
          } finally {
            clearTimeout(killTimer)
            if (currentController === controller) currentController = null
            inFlight = false
            if (!stopped && refreshQueued) { refreshQueued = false; void poll() }
          }
        }

        function schedulePoll() {
          timer = setTimeout(async () => {
            await poll()
            if (!stopped) schedulePoll()
          }, POLL_MS)
        }

        function refresh() {
          if (stopped) return
          if (inFlight) refreshQueued = true
          else void poll()
        }

        ctx.effect(() => {
          stopped = false
          mountRemoteFolderStyle()
          let offList = null
          try { offList = ctx.sessions.list.subscribe(() => { if (lastGoodStatus) applyBlocks(lastGoodStatus); scheduleRemoteFolderSync() }) } catch {}
          void poll()
          schedulePoll()
          return () => {
            stopped = true
            clearTimeout(timer)
            if (folderSyncTimer !== null) clearTimeout(folderSyncTimer)
            folderSyncTimer = null
            if (folderStyle && folderStyle.parentNode) folderStyle.parentNode.removeChild(folderStyle)
            folderStyle = null
            if (typeof document !== 'undefined' && document.querySelectorAll) {
              for (const row of Array.from(document.querySelectorAll('[' + REMOTE_ROW_ATTR + ']'))) row.removeAttribute(REMOTE_ROW_ATTR)
            }
            if (currentController) { try { currentController.abort() } catch {} }
            if (typeof offList === 'function') { try { offList() } catch {} }
            for (const id of Array.from(appliedBlocks.keys())) {
              try {
                const conversation = ctx.sessions.scope(id) && ctx.sessions.scope(id).get('conversation')
                if (conversation && conversation.blocks && typeof conversation.blocks.set === 'function') conversation.blocks.set(id, undefined)
              } catch {}
            }
            appliedBlocks.clear()
            listeners.clear()
          }
        }, 'ssh_pure: per-session status and message gate')

        function HeaderAction(props) {
          const sessionId = String(props.sessionId)
          const hostInfo = typeof props.useProjection === 'function' ? props.useProjection('workingDirectoryHost') : null
          const snap = useStore()
          const [busy, setBusy] = React.useState(false)
          const [error, setError] = React.useState('')
          const [editingPath, setEditingPath] = React.useState(false)
          const [pathDraft, setPathDraft] = React.useState('')
          const [pathBusy, setPathBusy] = React.useState(false)
          const [pathError, setPathError] = React.useState('')
          React.useEffect(() => {
            setEditingPath(false)
            setPathDraft('')
            setPathError('')
          }, [sessionId])
          const status = snap.status
          const endpoints = status && Array.isArray(status.endpoints) ? status.endpoints : []
          const sessionInfo = status && status.sessions && status.sessions[sessionId] ? status.sessions[sessionId] : null
          const selectedHandle = hostInfo && typeof hostInfo.id === 'string' ? hostInfo.id : null
          const value = selectedHandle || LOCAL
          let selectedEndpoint = null
          for (const endpoint of endpoints) { if (endpoint.handle === value) selectedEndpoint = endpoint }
          const meta = selectedEndpoint || (sessionInfo && sessionInfo.handle === value ? sessionInfo : null)
          const cwd = hostInfo && typeof hostInfo.cwd === 'string' ? hostInfo.cwd : ''
          const isSshPure = value.indexOf('ssh-pure:') === 0 || value === 'ssh-pure'
          const pathEditable = Boolean(hostInfo && isSshPure && selectedEndpoint && selectedEndpoint.connected === true)
          const options = [h('option', { key: 'local', value: LOCAL }, t('header.local'))]
          if (value !== LOCAL && !selectedEndpoint) {
            const label = isSshPure ? (!status ? t('header.unknown') : t('header.stale')) : t('header.otherHost') + ' · ' + value
            options.push(h('option', { key: 'current', value }, label))
          }
          for (const endpoint of endpoints) {
            let label = (endpoint.label || endpoint.endpointId) + ' · ' + endpoint.address
            if (endpoint.connected !== true) label += ' · ' + phaseLabel(endpoint.phase)
            options.push(h('option', { key: endpoint.handle, value: endpoint.handle, disabled: endpoint.connected !== true && endpoint.handle !== value }, label))
          }
          let selectTitle = t('header.select')
          if (meta) {
            const bits = []
            if (meta.serverName) bits.push(meta.serverName)
            if (meta.label || meta.endpointLabel) bits.push(meta.label || meta.endpointLabel)
            if (meta.address) bits.push(meta.address)
            if (meta.phase) bits.push(phaseLabel(meta.phase))
            if (bits.length) selectTitle += '\n' + bits.join(' · ')
          }
          if (error) selectTitle += '\n' + error
          const closePathEditor = () => {
            setEditingPath(false)
            setPathDraft('')
            setPathError('')
          }
          const startEditPath = () => {
            setPathDraft(cwd)
            setPathError('')
            setError('')
            setEditingPath(true)
          }
          const savePath = async () => {
            if (pathBusy || busy || !pathEditable) return
            const nextPath = pathDraft.trim()
            if (!nextPath) { setPathError(t('header.pathRequired')); return }
            if (nextPath.charAt(0) !== '/') { setPathError(t('header.pathAbsolute')); return }
            setPathBusy(true)
            setPathError('')
            try {
              await postJson(SELECT_PATH, { sessionId, endpoint: value, cwd: nextPath })
              closePathEditor()
              refresh()
            } catch (cause) {
              setPathError(errorMessage(cause))
            } finally {
              setPathBusy(false)
            }
          }
          const handleChange = async (event) => {
            const next = event.target.value
            if (next === value) return
            closePathEditor()
            setBusy(true)
            setError('')
            try {
              await postJson(SELECT_PATH, { sessionId, endpoint: next === LOCAL ? null : next })
              refresh()
            } catch (cause) {
              setError(errorMessage(cause))
            } finally {
              setBusy(false)
            }
          }
          let pathControl = null
          if (hostInfo) {
            if (editingPath && pathEditable) {
              pathControl = h('span', { style: ui.headerPathEditor, role: 'group', 'aria-label': t('header.editPathHint') },
                h('input', {
                  type: 'text', value: pathDraft, style: ui.headerPathInput, disabled: pathBusy,
                  'aria-label': t('header.pathLabel'), placeholder: t('header.pathPlaceholder'), title: t('header.editPathHint'),
                  'aria-busy': pathBusy ? 'true' : undefined,
                  onChange: (event) => setPathDraft(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Enter') { event.preventDefault(); savePath() }
                    else if (event.key === 'Escape') { event.preventDefault(); closePathEditor() }
                  },
                }),
                h('button', { type: 'button', disabled: pathBusy || busy, onClick: savePath, title: t('header.editPathHint'), style: { ...ui.smallButton, flexShrink: 0, whiteSpace: 'nowrap' } }, pathBusy ? t('header.savingPath') : t('header.savePath')),
                h('button', { type: 'button', disabled: pathBusy, onClick: closePathEditor, style: { ...ui.smallButton, flexShrink: 0, whiteSpace: 'nowrap' } }, t('header.cancelPath'))
              )
            } else {
              pathControl = h(React.Fragment, null,
                h('span', { key: 'path', style: ui.headerPath, title: cwd }, cwd),
                pathEditable ? h('button', {
                  key: 'edit', type: 'button', 'data-ssh-pure-edit-path': 'true', onClick: startEditPath,
                  disabled: busy || pathBusy, title: t('header.editPathHint'), 'aria-label': t('header.editPath') + ' · ' + t('header.editPathHint'),
                  style: { ...ui.smallButton, flexShrink: 0, whiteSpace: 'nowrap' },
                }, t('header.editPath')) : null
              )
            }
          }
          return h('div', { style: ui.headerRoot, 'data-ssh-pure-session': sessionId },
            h('select', {
              'aria-label': t('header.select'), 'aria-busy': busy ? 'true' : undefined, title: selectTitle,
              value, disabled: busy || pathBusy, onChange: handleChange, style: ui.headerSelect,
            }, options),
            pathControl,
            busy && !hostInfo ? h('span', { style: ui.muted }, t('header.busy')) : null,
            error ? h('span', { style: ui.headerError, title: error, role: 'status' }, t('header.failed') + ': ' + error) : null,
            pathError ? h('span', { style: ui.headerError, title: pathError, role: 'status' }, t('header.pathFailed') + ': ' + pathError) : null
          )
        }

        function SettingsSection(props) {
          const snap = useStore()
          const [draft, setDraft] = React.useState(null)
          const [dirty, setDirty] = React.useState(false)
          const [busy, setBusy] = React.useState(false)
          const [feedback, setFeedback] = React.useState(null)
          const dirtyRef = React.useRef(false)
          const handledKeyRef = React.useRef(null)
          const status = snap.status
          const serverKey = status ? JSON.stringify(status.config) : ''

          React.useEffect(() => {
            if (!status || !serverKey) return
            if (handledKeyRef.current === serverKey) return
            if (dirtyRef.current) return
            handledKeyRef.current = serverKey
            setDraft(configToDraft(status.config))
          }, [serverKey])

          function updateDraft(mutator) {
            setDraft((previous) => {
              if (!previous) return previous
              const next = JSON.parse(JSON.stringify(previous))
              mutator(next)
              return next
            })
            dirtyRef.current = true
            setDirty(true)
            setFeedback(null)
          }

          function addServer() {
            updateDraft((next) => {
              const ids = new Set(next.servers.map((server) => server.id))
              next.servers.push({ id: nextId(ids, 'server-'), name: '', defaultCwd: '', hostKey: '', node: '', endpoints: [{ id: 'endpoint-1', label: '', target: '', address: '' }] })
            })
          }

          function addEndpoint(serverIndex) {
            updateDraft((next) => {
              const server = next.servers[serverIndex]
              const ids = new Set(server.endpoints.map((endpoint) => endpoint.id))
              server.endpoints.push({ id: nextId(ids, 'endpoint-'), label: '', target: '', address: '' })
            })
          }

          async function handleSave(event) {
            if (event && event.preventDefault) event.preventDefault()
            if (!draft || busy) return
            setBusy(true)
            setFeedback(null)
            try {
              const data = await postJson(CONFIG_PATH, { config: draft })
              if (data && data.config) {
                handledKeyRef.current = JSON.stringify(data.config)
                dirtyRef.current = false
                setDirty(false)
                setDraft(configToDraft(data.config))
              }
              setFeedback({ kind: 'ok', text: t('settings.saved') })
              refresh()
            } catch (cause) {
              setFeedback({ kind: 'error', text: fmt(t('settings.saveFailed'), { error: errorMessage(cause) }) })
            } finally {
              setBusy(false)
            }
          }

          function handleReset() {
            if (!draft || !status || busy) return
            handledKeyRef.current = serverKey
            dirtyRef.current = false
            setDirty(false)
            setDraft(configToDraft(status.config))
            setFeedback(null)
          }

          function refreshStatus() { setFeedback(null); refresh() }

          if (!draft) {
            return h('section', { style: ui.page },
              h('div', null, h('h2', { style: ui.h2 }, t('settings.title')), h('p', { style: ui.p }, t('settings.description'))),
              snap.error ? h('div', { style: ui.banner, role: 'status' }, fmt(t('settings.pollError'), { error: snap.error })) : null,
              h('p', { style: ui.p }, t('settings.loading'))
            )
          }

          const endpoints = status && Array.isArray(status.endpoints) ? status.endpoints : [];
          const timingFields = numericKeys.map((key) => h('label', { key, style: ui.field },
            h('span', { style: ui.label }, t('settings.' + key)),
            h('input', { type: 'text', inputMode: 'numeric', value: draft[key], disabled: busy, style: ui.input, onChange: (event) => updateDraft((next) => { next[key] = event.target.value }) })
          ));

          const serverCards = draft.servers.map((server, serverIndex) => {
            const endpointCards = server.endpoints.map((endpoint, endpointIndex) => {
              const handle = 'ssh-pure:' + server.id + ':' + endpoint.id
              let live = null
              for (const candidate of endpoints) { if (candidate.handle === handle) live = candidate }
              return h('div', { key: 'endpoint:' + endpoint.id, style: ui.nestedCard },
                h('div', { style: ui.between },
                  h('div', { style: ui.row },
                    h('span', { style: ui.label }, fmt(t('settings.endpointTitle'), { n: endpointIndex + 1 })),
                    h('span', { style: ui.muted }, fmt(t('settings.id'), { id: endpoint.id })),
                    live ? h('span', { style: ui.badge }, phaseLabel(live.phase)) : null
                  ),
                  h('button', { type: 'button', style: ui.smallButton, disabled: busy || server.endpoints.length <= 1, onClick: () => updateDraft((next) => { next.servers[serverIndex].endpoints.splice(endpointIndex, 1) }) }, t('settings.removeEndpoint'))
                ),
                h('div', { style: ui.endpointGrid },
                  h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.endpointLabel')), h('input', { type: 'text', value: endpoint.label, placeholder: t('settings.labelPlaceholder'), disabled: busy, style: ui.input, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].endpoints[endpointIndex].label = event.target.value }) })),
                  h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.endpointTarget')), h('input', { type: 'text', value: endpoint.target, placeholder: t('settings.targetPlaceholder'), disabled: busy, style: ui.input, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].endpoints[endpointIndex].target = event.target.value }) })),
                  h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.endpointAddress')), h('input', { type: 'text', value: endpoint.address, placeholder: t('settings.addressPlaceholder'), disabled: busy, style: ui.input, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].endpoints[endpointIndex].address = event.target.value }) }))
                ),
                live && live.lastError ? h('div', { style: ui.errorLine }, t('settings.lastError') + live.lastError) : null,
                live && live.connected !== true && !live.lastError ? h('div', { style: ui.errorLine }, phaseLabel(live.phase)) : null
              )
            });
            return h('div', { key: 'server:' + server.id, style: ui.card },
              h('div', { style: ui.between },
                h('div', null,
                  h('div', { style: ui.h3 }, server.name.trim() ? server.name : t('settings.unnamedServer')),
                  h('div', { style: ui.muted }, fmt(t('settings.id'), { id: server.id }))
                ),
                h('button', { type: 'button', style: ui.smallButton, disabled: busy, onClick: () => updateDraft((next) => { next.servers.splice(serverIndex, 1) }) }, t('settings.removeServer'))
              ),
              h('div', { style: ui.grid },
                h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.serverName')), h('input', { type: 'text', value: server.name, placeholder: t('settings.namePlaceholder'), disabled: busy, style: ui.input, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].name = event.target.value }) })),
                h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.defaultCwd')), h('input', { type: 'text', value: server.defaultCwd, placeholder: t('settings.cwdPlaceholder'), disabled: busy, style: { ...ui.input, ...ui.mono }, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].defaultCwd = event.target.value }) })),
                h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.hostKey')), h('input', { type: 'text', value: server.hostKey, placeholder: t('settings.hostKeyPlaceholder'), disabled: busy, style: { ...ui.input, ...ui.mono }, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].hostKey = event.target.value }) })),
                h('label', { style: ui.field }, h('span', { style: ui.label }, t('settings.node')), h('input', { type: 'text', value: server.node, placeholder: t('settings.nodePlaceholder'), disabled: busy, style: { ...ui.input, ...ui.mono }, onChange: (event) => updateDraft((next) => { next.servers[serverIndex].node = event.target.value }) }))
              ),
              h('div', { style: ui.between },
                h('span', { style: ui.label }, t('settings.endpointLabel')),
                h('button', { type: 'button', style: ui.smallButton, disabled: busy || server.endpoints.length >= 64, onClick: () => addEndpoint(serverIndex) }, t('settings.addEndpoint'))
              ),
              endpointCards
            )
          });

          return h('section', { style: ui.page, 'data-ssh-pure-settings': 'true' },
            h('div', null, h('h2', { style: ui.h2 }, t('settings.title')), h('p', { style: ui.p }, t('settings.description'))),
            snap.error ? h('div', { style: ui.banner, role: 'status' }, fmt(t('settings.pollError'), { error: snap.error })) : null,
            status && status.configError ? h('div', { style: ui.banner, role: 'alert' }, fmt(t('settings.configError'), { error: status.configError })) : null,
            feedback ? h('div', { style: ui.banner, role: feedback.kind === 'error' ? 'alert' : 'status' }, feedback.text) : null,
            h('form', { noValidate: true, onSubmit: handleSave, style: { display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 } },
              h('div', { style: ui.card },
                h('div', null, h('h3', { style: ui.h3 }, t('settings.connection')), h('p', { style: ui.p }, t('settings.connectionNote'))),
                h('div', { style: ui.grid }, timingFields),
                status ? h('div', { style: ui.muted }, fmt(t('settings.blockedSteps'), { count: status.blockedSteps })) : null
              ),
              h('div', { style: ui.card },
                h('div', null, h('h3', { style: ui.h3 }, t('settings.servers')), h('p', { style: ui.p }, t('settings.serversNote'))),
                serverCards.length ? serverCards : h('p', { style: ui.p }, t('settings.emptyServers')),
                h('div', { style: ui.row }, h('button', { type: 'button', style: ui.button, disabled: busy || draft.servers.length >= 64, onClick: addServer }, t('settings.addServer')))
              ),
              h('div', { style: ui.row },
                h('button', { type: 'submit', style: { ...ui.button, ...ui.primary }, disabled: busy || !dirty }, busy ? t('settings.saving') : t('settings.save')),
                h('button', { type: 'button', style: ui.button, disabled: busy || !dirty, onClick: handleReset }, t('settings.reset')),
                dirty ? h('span', { style: ui.muted }, t('settings.unsaved')) : null,
                h('button', { type: 'button', style: ui.button, disabled: busy, onClick: refreshStatus }, t('settings.refresh'))
              )
            )
          )
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'ssh-pure', order: 80,
          label: () => t('settings.nav'), locale: NS,
        }, SettingsSection))

        ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions', id: 'ssh-pure.header', order: 20, locale: NS,
        }, HeaderAction))
      },
    }
  },
})
