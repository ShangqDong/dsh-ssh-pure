window.__ModuleLoader__.load({
  id: 'ssh_pure',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'ssh_pure'
    const STATUS_PATH = '/ssh-pure/status'
    const CONFIG_PATH = '/ssh-pure/config'
    const RETRY_PATH = '/ssh-pure/retry'
    const SELECT_PATH = '/ssh-pure/select'
    const BROWSE_PATH = '/ssh-pure/browse'
    const LOCAL_DIRECTORY_PATH = '/ssh-pure/local-directory'
    const REMOTE_WORKSPACE_PATH = '/ssh-pure/workspaces/remote'
    const WORKSPACE_DIRECTORY_PATH = '/ssh-pure/workspace-directory'
    const POLL_MS = 1000
    const FETCH_TIMEOUT_MS = 5000
    const LOCAL = '__ssh_pure_local__'

    const zh = {
      'settings.nav': 'SSH Pure',
      'settings.title': 'SSH Pure 远程连接',
      "settings.description": "为每台服务器填写 IP 地址、用户名和密码。创建或选择工作区时，再决定远程目录。",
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
      "settings.servers": "服务器",
      "settings.serversNote": "同一台机器可以添加多个 IP 地址，它们共用这里的用户名和密码。在会话标题旁可以切换地址和目录；未绑定的本地会话不受影响。",
      "settings.emptyServers": "还没有服务器。点击“添加服务器”，填写 IP、用户名和密码。",
      'settings.addServer': '添加服务器',
      'settings.removeServer': '删除服务器',
      "settings.addEndpoint": "添加 IP",
      "settings.removeEndpoint": "删除这个 IP",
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
      'header.changeDirectory': '修改目录',
      'header.changeDirectoryHint': '浏览并选择目录，或直接输入目录路径；只修改当前会话',
      'header.pathRequired': '请输入目录路径',
      'header.pathAbsolute': '远程目录必须是以 / 开头的绝对路径',
      'header.pathFailed': '目录修改失败',
      'directoryFlow.title': '新建工作区',
      'directoryFlow.subtitle': '选择本地目录，或直接连接一个 SSH 远程目录。',
      'directoryFlow.chooseLocal': '本地目录',
      'directoryFlow.chooseLocalHint': '使用这台电脑上的文件夹',
      'directoryFlow.chooseRemote': 'SSH 远程目录',
      'directoryFlow.chooseRemoteHint': '直接打开已连接服务器上的文件夹，会话只在该服务器执行',
      'directoryFlow.cancel': '取消',
      'directoryFlow.remoteTitle': '新建 SSH 远程工作区',
      'directoryFlow.remoteNote': '选择已连接的端点和远程路径。这个文件夹会记住端点和路径，下次打开时自动恢复连接。',
      'directoryFlow.endpoint': 'SSH 端点',
      'directoryFlow.noConnected': '当前没有已连接的 SSH 端点。请先在 SSH Pure 设置中配置端点并等待连接。',
      'directoryFlow.path': '远程工作目录',
      'directoryFlow.pathPlaceholder': '/home/user/project',
      'directoryFlow.pathRequired': '请输入以 / 开头的远程绝对路径',
      'directoryFlow.browse': '浏览远程目录…',
      'directoryFlow.create': '创建远程工作区',
      'directoryFlow.creating': '正在创建…',
      'directoryFlow.back': '返回选择',
      'directoryFlow.chooseEndpoint': '请选择已连接的 SSH 端点',
      'directoryFlow.failed': '创建远程工作区失败：{error}',
      'block.applying': 'ssh_pure：正在恢复这个文件夹记住的 SSH 位置，完成前不能发送消息。可在会话标题旁重新选择端点或路径。',
      "workspacePath.menuLabel": "修改路径…",
      "workspacePath.title": "修改工作区路径",
      "workspacePath.description": "修改这个工作区在 SSH 端点上的远程目录。当前正在使用该端点的工作区会话会切换到新路径；显式绑定到其他端点或本地的会话不受影响。",
      "workspacePath.workspace": "工作区：{title}",
      "workspacePath.endpoint": "SSH 端点",
      "workspacePath.newPath": "远程路径",
      "workspacePath.pathHint": "请输入服务器上已存在的绝对路径。",
      "workspacePath.browse": "浏览…",
      "workspacePath.save": "保存路径",
      "workspacePath.saving": "正在切换…",
      "workspacePath.unavailable": "这个工作区绑定的 ssh_pure 端点已失效，或对当前路径的权限已改变。请重新加载状态后重试。",
      "workspacePath.disconnected": "这个工作区的 SSH 端点尚未连接，重新连接后才能修改路径。",
      "workspacePath.pathRequired": "请输入远程目录路径。",
      "workspacePath.pathAbsolute": "远程路径必须是以 / 开头的绝对路径。",
      "workspacePath.failed": "修改路径失败：{error}",
      "workspacePath.saved": "工作区路径已更新（{count} 个会话）",
      'block.connecting': 'ssh_pure：这个会话绑定的 SSH 端点正在连接，暂时不能发送消息。',
      'block.disconnected': 'ssh_pure：这个会话绑定的 SSH 端点已断开，仅此会话已中断；重连前不能发送消息。',
      'block.stale': 'ssh_pure：这个会话绑定的 ssh_pure 端点已失效，请重新选择端点或切回本地。',
      'block.unknown': 'ssh_pure：这个会话绑定的 SSH 端点当前不可用，暂时不能发送消息。',
"settings.username": "用户名",
      "settings.password": "密码",
      "settings.usernamePlaceholder": "例如 root",
      "settings.passwordPlaceholder": "请输入密码",
      "settings.passwordSavedPlaceholder": "已保存，留空保持不变",
      "settings.passwordNote": "密码使用 Windows DPAPI 仅按当前 Windows 用户加密保存，不会回显或写入日志。",
      "settings.legacyNote": "这是旧版连接配置。请补填用户名和密码并保存；已有的 IP 地址会保留，之后改用 IP 和密码连接。",
      "settings.addressesHeading": "IP 地址",
      "settings.serverTitle": "服务器 {n}",
      "settings.endpointTitle": "IP 地址 {n}",
      "settings.advanced": "高级选项：连接检查与超时",
      "settings.connectionNote": "一般保持默认即可。时间单位为毫秒。连通性检查失败达到阈值后，只中断并阻止绑定了该端点的会话。",
      'settings.retry': '重试',
      'settings.retrying': '重试中…',
      'settings.retryTitle': '立即重试这个 IP 的连接',
      'settings.retryAll': '重试未连接的 IP',
      'settings.retryAllHint': '只立即重试当前未连接的端点；不会改变任何会话的选择。',
      'settings.retryScheduled': '已请求立即重试 {count} 个端点。',
      'settings.retryNone': '当前没有未连接且可重试的端点。',
      'settings.retryFailed': '重试请求失败：{error}',
    }

    const en = {
      'settings.nav': 'SSH Pure',
      'settings.title': 'SSH Pure remote connections',
      "settings.description": "Enter an IP address, username, and password for each machine. Choose a remote directory later when you create or select a workspace.",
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
      "settings.servers": "Servers",
      "settings.serversNote": "Add more than one IP address to a machine; they share this username and password. Switch address or directory beside a session title. Unbound local sessions are unaffected.",
      "settings.emptyServers": "No servers configured. Choose Add server and enter its IP address, username, and password.",
      'settings.addServer': 'Add server',
      'settings.removeServer': 'Remove server',
      "settings.addEndpoint": "Add IP",
      "settings.removeEndpoint": "Remove this IP",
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
      'header.changeDirectory': 'Change directory',
      'header.changeDirectoryHint': 'Browse for a folder or enter a directory path; only this session is changed',
      'header.pathRequired': 'Enter a directory path',
      'header.pathAbsolute': 'Remote directories must be absolute and start with /',
      'header.pathFailed': 'Could not change directory',
      'directoryFlow.title': 'New workspace',
      'directoryFlow.subtitle': 'Choose a local folder, or connect a folder on an SSH server directly.',
      'directoryFlow.chooseLocal': 'Local folder',
      'directoryFlow.chooseLocalHint': 'Use a folder on this computer',
      'directoryFlow.chooseRemote': 'SSH remote folder',
      'directoryFlow.chooseRemoteHint': 'Open a folder on a connected server and run this session only there',
      'directoryFlow.cancel': 'Cancel',
      'directoryFlow.remoteTitle': 'New SSH remote workspace',
      'directoryFlow.remoteNote': 'Choose a connected endpoint and remote path. The folder remembers both and reconnects automatically next time it is opened.',
      'directoryFlow.endpoint': 'SSH endpoint',
      'directoryFlow.noConnected': 'No SSH endpoint is connected. Configure one in SSH Pure settings and wait for it to connect first.',
      'directoryFlow.path': 'Remote working directory',
      'directoryFlow.pathPlaceholder': '/home/user/project',
      'directoryFlow.pathRequired': 'Enter an absolute remote path starting with /',
      'directoryFlow.browse': 'Browse remote folders…',
      'directoryFlow.create': 'Create remote workspace',
      'directoryFlow.creating': 'Creating…',
      'directoryFlow.back': 'Back',
      'directoryFlow.chooseEndpoint': 'Choose a connected SSH endpoint',
      'directoryFlow.failed': 'Could not create the remote workspace: {error}',
      'block.applying': 'ssh_pure: restoring the SSH location remembered for this folder. Messages cannot be sent until it finishes; choose another endpoint or path beside the session title if needed.',
      "workspacePath.menuLabel": "Change path…",
      "workspacePath.title": "Change workspace path",
      "workspacePath.description": "Change the remote directory of this workspace on its SSH endpoint. Workspace sessions currently using that endpoint move to the new path; sessions explicitly bound to another endpoint or to local are unaffected.",
      "workspacePath.workspace": "Workspace: {title}",
      "workspacePath.endpoint": "SSH endpoint",
      "workspacePath.newPath": "Remote path",
      "workspacePath.pathHint": "Enter an absolute path that already exists on the server.",
      "workspacePath.browse": "Browse…",
      "workspacePath.save": "Save path",
      "workspacePath.saving": "Switching…",
      "workspacePath.unavailable": "The ssh_pure endpoint remembered by this workspace is unavailable, or access to its current path has changed. Refresh the status and try again.",
      "workspacePath.disconnected": "The SSH endpoint of this workspace is not connected. Reconnect before changing its path.",
      "workspacePath.pathRequired": "Enter a remote directory path.",
      "workspacePath.pathAbsolute": "A remote path must be absolute and start with /.",
      "workspacePath.failed": "Could not change the path: {error}",
      "workspacePath.saved": "Workspace path updated ({count} session(s))",
      'block.connecting': 'ssh_pure: the SSH endpoint bound to this session is connecting. Messages cannot be sent yet.',
      'block.disconnected': 'ssh_pure: the SSH endpoint bound to this session is disconnected. Only this session was interrupted and cannot send messages until it reconnects.',
      'block.stale': 'ssh_pure: this session is bound to an ssh_pure endpoint that no longer exists. Choose another endpoint or switch back to local.',
      'block.unknown': 'ssh_pure: the SSH endpoint bound to this session is unavailable. Messages cannot be sent.',
      "settings.username": "Username",
      "settings.password": "Password",
      "settings.usernamePlaceholder": "e.g. root",
      "settings.passwordPlaceholder": "Enter password",
      "settings.passwordSavedPlaceholder": "Saved — leave blank to change",
      "settings.passwordNote": "Passwords are encrypted with Windows DPAPI for the current Windows user only. They are never displayed or written to logs.",
      "settings.legacyNote": "This is a legacy connection configuration. Enter a username and password and save; its IP addresses are kept and authentication switches to IP with password.",
      "settings.addressesHeading": "IP addresses",
      "settings.serverTitle": "Server {n}",
      "settings.endpointTitle": "IP address {n}",
      "settings.advanced": "Advanced: connectivity checks and timeouts",
      "settings.connectionNote": "The defaults usually work. Times are in milliseconds. After the failure threshold is reached, only sessions bound to that endpoint are interrupted and blocked.",
      'settings.retry': 'Retry',
      'settings.retrying': 'Retrying…',
      'settings.retryTitle': 'Retry this IP connection now',
      'settings.retryAll': 'Retry endpoints not connected',
      'settings.retryAllHint': 'Immediately retry only endpoints that are currently not connected; no session selection is changed.',
      'settings.retryScheduled': 'Immediate retry requested for {count} endpoint(s).',
      'settings.retryNone': 'There are no disconnected endpoints available to retry.',
      'settings.retryFailed': 'Retry request failed: {error}',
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
            username: String(server.username == null ? '' : server.username),
            password: '',
            passwordSet: server.passwordSet === true,
            legacy: server.legacy === true,
            endpoints: endpoints.map(function (endpoint) {
              return { id: String(endpoint.id == null ? '' : endpoint.id), address: String(endpoint.address == null ? '' : endpoint.address) }
            }),
          }
        }),
      }
    }

    function randomId(taken, prefix) {
      let id = ''
      do {
        let random = null
        try { random = globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function' ? globalThis.crypto.randomUUID() : null } catch {}
        if (!random) random = Date.now().toString(36) + Math.random().toString(36).slice(2)
        id = prefix + random.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)
      } while (!id || taken.has(id) || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(id))
      return id
    }

    async function postJson(path, payload, signal) {
      const response = await fetch(path, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal,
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
      headerError: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11 },
      dialogBackdrop: { position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent)' },
      dialogCard: { width: 'min(520px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', overflow: 'auto', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12, padding: 18, border: '1px solid var(--dsw-alias-settings-card-stroke)', borderRadius: 'var(--dsw-radius-xl)', background: 'var(--dsw-alias-settings-card-fill)', color: 'var(--dsw-alias-label-primary)' },
      choiceButton: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, padding: 12, textAlign: 'left', width: '100%', boxSizing: 'border-box' },
      dialogActions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8, minWidth: 0 },
    }

    const numericKeys = ['heartbeatMs', 'probeTimeoutMs', 'failureLimit', 'retryMs', 'initialTimeoutMs', 'reconnectTimeoutMs', 'registrationWaitMs']

    return {
      inject: ['locale', 'sessions', 'slots', 'uiWorkspace', 'contextMenus'],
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

        // The context menu closes before its action runs, so the dialog lives in
        // an overlay slot driven by this small shared snapshot store.
        let workspacePathDialog = null
        const workspacePathDialogListeners = new Set()
        const subscribeWorkspacePathDialog = (listener) => {
          workspacePathDialogListeners.add(listener)
          return () => workspacePathDialogListeners.delete(listener)
        }
        const useWorkspacePathDialog = () => React.useSyncExternalStore(
          subscribeWorkspacePathDialog,
          () => workspacePathDialog,
          () => workspacePathDialog
        )
        const setWorkspacePathDialog = (next) => {
          workspacePathDialog = next
          for (const listener of Array.from(workspacePathDialogListeners)) { try { listener() } catch {} }
        }
        const openWorkspacePathDialog = (next) => setWorkspacePathDialog(next)
        const closeWorkspacePathDialog = () => { if (workspacePathDialog !== null) setWorkspacePathDialog(null) }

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
          if (reason === 'applying') return t('block.applying')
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


        function WorkspacePathDialog(props) {
          const pending = useWorkspacePathDialog()
          const snap = useStore()
          const status = snap.status
          const bindings = status && Array.isArray(status.workspaceBindings) ? status.workspaceBindings : []
          let binding = null
          if (pending) {
            for (const item of bindings) if (item && String(item.workspaceId) === String(pending.workspaceId)) binding = item
          }
          const endpoint = binding && status && Array.isArray(status.endpoints) ? status.endpoints.find((item) => item.handle === binding.handle) : null
          const available = !!(binding && binding.connected === true && binding.phase === 'connected' && binding.workspaceExists !== false && endpoint)
          const [path, setPath] = React.useState('')
          const [busy, setBusy] = React.useState(false)
          const [browsing, setBrowsing] = React.useState(false)
          const [error, setError] = React.useState('')
          const busyRef = React.useRef(false)
          busyRef.current = busy

          React.useEffect(() => {
            if (!pending) return
            setPath(String(pending.path || ''))
            setError('')
            setBusy(false)
            busyRef.current = false
            setBrowsing(false)
          }, [pending])

          React.useEffect(() => {
            if (!pending || browsing) return undefined
            const handleKeyDown = (event) => { if (event.key === 'Escape' && !busyRef.current) closeWorkspacePathDialog() }
            window.addEventListener('keydown', handleKeyDown)
            return () => window.removeEventListener('keydown', handleKeyDown)
          }, [pending, browsing])

          const listDirectory = React.useCallback((dirPath, signal) => {
            const handle = binding && binding.handle
            if (!handle) return Promise.reject(new Error(t('workspacePath.unavailable')))
            const payload = dirPath ? { endpoint: handle, path: dirPath } : { endpoint: handle }
            return postJson(BROWSE_PATH, payload, signal).then((body) => body.listing)
          }, [binding && binding.handle])

          const applyPath = async (overridePath) => {
            if (busyRef.current) return
            const candidate = String(overridePath === undefined ? path : overridePath).trim()
            if (!candidate) { setError(t('workspacePath.pathRequired')); return }
            if (candidate.charAt(0) !== '/') { setError(t('workspacePath.pathAbsolute')); return }
            if (!binding || !available) {
              setError(t(binding && binding.connected !== true ? 'workspacePath.disconnected' : 'workspacePath.unavailable'))
              return
            }
            busyRef.current = true
            setBusy(true)
            setError('')
            try {
              const result = await postJson(WORKSPACE_DIRECTORY_PATH, { workspaceId: binding.workspaceId, path: candidate })
              const count = Array.isArray(result.updatedSessionIds) ? result.updatedSessionIds.length : 0
              setPath(String(result.path || candidate))
              setBrowsing(false)
              busyRef.current = false
              setBusy(false)
              closeWorkspacePathDialog()
              refresh()
              try { ctx.contextMenus.notify(fmt(t('workspacePath.saved'), { count }), true) } catch {}
            } catch (cause) {
              busyRef.current = false
              setBusy(false)
              setError(fmt(t('workspacePath.failed'), { error: errorMessage(cause) }))
            }
          }

          if (!pending) return null
          if (browsing && available && typeof props.renderFactorySlot === 'function') {
            return props.renderFactorySlot('directory.browser.dialog', {
              open: true, busy,
              listDirectory,
              onOpen: (pickedPath) => { setBrowsing(false); setPath(pickedPath); setError(''); void applyPath(pickedPath) },
              onClose: () => setBrowsing(false),
            })
          }
          const endpointName = binding ? Array.from(new Set([binding.serverName, binding.endpointLabel, binding.address].filter(Boolean))).join(' · ') : ''
          const missing = !binding || binding.workspaceExists === false
          const disconnected = !available && !missing
          const description = missing ? t('workspacePath.unavailable') : (disconnected ? t('workspacePath.disconnected') : '')
          const blocked = busy || !available
          return h('div', {
            style: { ...ui.dialogBackdrop, pointerEvents: 'auto' },
            role: 'dialog', 'aria-modal': 'true', 'aria-label': t('workspacePath.title'),
            onClick: (event) => { if (event.target === event.currentTarget && !busy) closeWorkspacePathDialog() },
          },
            h('div', { style: ui.dialogCard, onClick: (event) => event.stopPropagation() },
              h('div', null,
                h('h2', { style: ui.h2 }, t('workspacePath.title')),
                h('p', { style: ui.p }, t('workspacePath.description'))
              ),
              pending.title ? h('div', { style: ui.muted }, fmt(t('workspacePath.workspace'), { title: pending.title })) : null,
              binding ? h('div', { style: ui.field },
                h('span', { style: ui.label }, t('workspacePath.endpoint')),
                h('div', { style: { ...ui.input, ...ui.mono }, title: endpointName }, endpointName || binding.handle)
              ) : null,
              binding ? h('label', { style: ui.field },
                h('span', { style: ui.label }, t('workspacePath.newPath')),
                h('input', {
                  type: 'text', value: path, placeholder: t('directoryFlow.pathPlaceholder'),
                  disabled: blocked, autoFocus: true, spellCheck: false, autoComplete: 'off',
                  style: { ...ui.input, ...ui.mono },
                  onChange: (event) => { setPath(event.target.value); setError('') },
                  onKeyDown: (event) => { if (event.key === 'Enter') { event.preventDefault(); void applyPath() } },
                }),
                h('span', { style: ui.muted }, t('workspacePath.pathHint'))
              ) : null,
              description ? h('div', { style: ui.banner, role: 'status' }, description) : null,
              error ? h('div', { style: ui.errorLine, role: 'alert' }, error) : null,
              h('div', { style: ui.dialogActions },
                h('button', { type: 'button', style: ui.button, disabled: blocked || typeof props.renderFactorySlot !== 'function', onClick: () => { setError(''); setBrowsing(true) } }, t('workspacePath.browse')),
                h('button', { type: 'button', style: ui.button, disabled: busy, onClick: closeWorkspacePathDialog }, t('directoryFlow.cancel')),
                h('button', { type: 'button', style: { ...ui.button, ...ui.primary }, disabled: blocked || !path.trim(), onClick: () => { void applyPath() } }, busy ? t('workspacePath.saving') : t('workspacePath.save'))
              )
            )
          )
        }

        function HeaderAction(props) {
          const sessionId = String(props.sessionId)
          const hostInfo = typeof props.useProjection === 'function' ? props.useProjection('workingDirectoryHost') : null
          const projectedWorkingDirectory = typeof props.useProjection === 'function' ? props.useProjection('workingDirectory') : null
          const snap = useStore()
          const [busy, setBusy] = React.useState(false)
          const [error, setError] = React.useState('')
          const [pathBusy, setPathBusy] = React.useState(false)
          const [pathError, setPathError] = React.useState('')
          const [browsingPath, setBrowsingPath] = React.useState(false)
          React.useEffect(() => {
            setPathError('')
            setBrowsingPath(false)
          }, [sessionId])
          const status = snap.status
          const endpoints = status && Array.isArray(status.endpoints) ? status.endpoints : []
          const sessionInfo = status && status.sessions && status.sessions[sessionId] ? status.sessions[sessionId] : null
          const pendingInfo = !hostInfo && sessionInfo && sessionInfo.workspaceBinding === true ? sessionInfo : null
          const selectedHandle = hostInfo && typeof hostInfo.id === 'string' ? hostInfo.id : (pendingInfo && typeof pendingInfo.handle === 'string' ? pendingInfo.handle : null)
          const value = selectedHandle || LOCAL
          let selectedEndpoint = null
          for (const endpoint of endpoints) { if (endpoint.handle === value) selectedEndpoint = endpoint }
          const meta = selectedEndpoint || (sessionInfo && sessionInfo.handle === value ? sessionInfo : null)
          const cwd = hostInfo && typeof hostInfo.cwd === 'string' ? hostInfo.cwd : (pendingInfo && typeof pendingInfo.cwd === 'string' ? pendingInfo.cwd : '')
          const localCwd = typeof projectedWorkingDirectory === 'string' ? projectedWorkingDirectory : ''
          const isSshPure = value.indexOf('ssh-pure:') === 0 || value === 'ssh-pure'
          const pathEditable = Boolean(hostInfo && isSshPure && selectedEndpoint && selectedEndpoint.connected === true)
          const localEditable = !hostInfo && !pendingInfo && value === LOCAL
          const canChangeDirectory = pathEditable || localEditable
          const options = [h('option', { key: 'local', value: LOCAL }, t('header.local'))]
          if (value !== LOCAL && !selectedEndpoint) {
            const label = isSshPure ? (!status ? t('header.unknown') : t('header.stale')) : t('header.otherHost') + ' · ' + value
            options.push(h('option', { key: 'current', value }, label))
          }
          for (const endpoint of endpoints) {
            let label = [endpoint.serverName, endpoint.address || endpoint.label || endpoint.endpointId].filter((part, index, all) => part && all.indexOf(part) === index).join(' · ')
            if (endpoint.label && endpoint.label !== endpoint.address && endpoint.label !== endpoint.endpointId) label = [endpoint.serverName, endpoint.label, endpoint.address].filter((part, index, all) => part && all.indexOf(part) === index).join(' · ')
            if (endpoint.connected !== true) label += ' · ' + phaseLabel(endpoint.phase)
            options.push(h('option', { key: endpoint.handle, value: endpoint.handle, disabled: endpoint.connected !== true && endpoint.handle !== value }, label))
          }
          let selectTitle = t('header.select')
          if (meta) {
            const bits = []
            for (const part of [meta.serverName, meta.label || meta.endpointLabel, meta.address]) if (part && bits.indexOf(part) < 0) bits.push(part)
            if (meta.phase) bits.push(phaseLabel(meta.phase))
            if (bits.length) selectTitle += '\n' + bits.join(' · ')
          }
          if (error) selectTitle += '\n' + error
          const openDirectory = () => {
            setError('')
            setPathError('')
            setBrowsingPath(true)
          }
          const savePath = async (overridePath) => {
            if (pathBusy || busy || !canChangeDirectory) return
            const nextPath = String(typeof overridePath === 'string' ? overridePath : '').trim()
            if (!nextPath) { setPathError(t('header.pathRequired')); return }
            if (pathEditable && nextPath.charAt(0) !== '/') { setPathError(t('header.pathAbsolute')); return }
            setPathBusy(true)
            setPathError('')
            try {
              if (pathEditable) await postJson(SELECT_PATH, { sessionId, endpoint: value, cwd: nextPath })
              else await postJson(LOCAL_DIRECTORY_PATH, { sessionId, path: nextPath })
              setBrowsingPath(false)
              refresh()
            } catch (cause) {
              setPathError(errorMessage(cause))
            } finally {
              setPathBusy(false)
            }
          }
          const listRemoteDirectory = React.useCallback((path, signal) => {
            const payload = path ? { endpoint: value, path } : { endpoint: value }
            return postJson(BROWSE_PATH, payload, signal).then((body) => body.listing)
          }, [value])
          const handleChange = async (event) => {
            const next = event.target.value
            if (next === value) return
            setBrowsingPath(false)
            setPathError('')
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
          if (hostInfo || pendingInfo) {
            pathControl = h(React.Fragment, null,
              h('span', { key: 'path', style: ui.headerPath, title: cwd }, cwd),
              pathEditable ? h('button', {
                key: 'directory', type: 'button', 'data-ssh-pure-change-directory': 'true', onClick: openDirectory,
                disabled: busy || pathBusy, title: t('header.changeDirectoryHint'), 'aria-label': t('header.changeDirectory') + ' · ' + t('header.changeDirectoryHint'),
                style: { ...ui.smallButton, flexShrink: 0, whiteSpace: 'nowrap' },
              }, t('header.changeDirectory')) : null
            )
          } else if (localEditable) {
            pathControl = h(React.Fragment, null,
              localCwd ? h('span', { key: 'localPath', 'data-ssh-pure-local-path': 'true', style: ui.headerPath, title: localCwd }, localCwd) : null,
              h('button', {
                key: 'directory', type: 'button', 'data-ssh-pure-change-directory': 'true', onClick: openDirectory,
                disabled: busy || pathBusy, title: t('header.changeDirectoryHint'), 'aria-label': t('header.changeDirectory') + ' · ' + t('header.changeDirectoryHint'),
                style: { ...ui.smallButton, flexShrink: 0, whiteSpace: 'nowrap' },
              }, t('header.changeDirectory'))
            )
          } else if (localCwd) {
            pathControl = h('span', { key: 'localPath', 'data-ssh-pure-local-path': 'true', style: ui.headerPath, title: localCwd }, localCwd)
          }
          let directoryDialog = null
          if (browsingPath && localEditable && typeof props.renderFactorySlot === 'function') {
            // DSH 0.3.0-rc.4 picks a native chooser on a local Windows host; that backend has no listDirectory operation.
            // Let the official composed factory own the local flow. Remote SSH browsing uses our host-side browse route.
            directoryDialog = props.renderFactorySlot('directory.browser', {
              open: true, busy: busy || pathBusy,
              onPicked: (pickedPath) => { setBrowsingPath(false); void savePath(pickedPath) },
              onCancel: () => setBrowsingPath(false),
              onError: (reason) => { setBrowsingPath(false); setPathError(errorMessage(reason)) },
            })
          } else if (browsingPath && pathEditable && typeof props.renderFactorySlot === 'function') {
            directoryDialog = props.renderFactorySlot('directory.browser.dialog', {
              open: true, busy: busy || pathBusy,
              listDirectory: listRemoteDirectory,
              onOpen: (pickedPath) => { setBrowsingPath(false); void savePath(pickedPath) },
              onClose: () => setBrowsingPath(false),
            })
          }
          return h('div', { style: ui.headerRoot, 'data-ssh-pure-session': sessionId },
            h('select', {
              'aria-label': t('header.select'), 'aria-busy': busy ? 'true' : undefined, title: selectTitle,
              value, disabled: busy || pathBusy, onChange: handleChange, style: ui.headerSelect,
            }, options),
            pathControl,
            busy && !hostInfo ? h('span', { style: ui.muted }, t('header.busy')) : null,
            error ? h('span', { style: ui.headerError, title: error, role: 'status' }, t('header.failed') + ': ' + error) : null,
            pathError ? h('span', { style: ui.headerError, title: pathError, role: 'status' }, t('header.pathFailed') + ': ' + pathError) : null,
            directoryDialog
          )
        }

        function SettingsSection(props) {
          const snap = useStore()
          const [draft, setDraft] = React.useState(null)
          const [dirty, setDirty] = React.useState(false)
          const [busy, setBusy] = React.useState(false)
          const [retrying, setRetrying] = React.useState(null)
          const [feedback, setFeedback] = React.useState(null)
          const dirtyRef = React.useRef(false)
          const handledKeyRef = React.useRef(null)
          const status = snap.status
          const serverKey = status ? JSON.stringify(status.config) : ''
          const locked = busy || retrying !== null

          const compact = {
            page: { ...ui.page, gap: 10 },
            card: { ...ui.card, gap: 7, padding: '9px 11px' },
            server: { ...ui.nestedCard, gap: 5, padding: '7px 9px' },
            titleRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '3px 10px', minWidth: 0 },
            serverRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0 },
            inlineField: { display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 },
            inlineLabel: { ...ui.label, whiteSpace: 'nowrap', flexShrink: 0 },
            inlineInput: { ...ui.input, padding: '4px 7px', flex: '1 1 70px', width: 'auto' },
            endpointList: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
            endpointBlock: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 },
            endpointRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0 },
            endpointLabel: { ...ui.label, minWidth: 38, whiteSpace: 'nowrap' },
            endpointInput: { ...ui.input, ...ui.mono, padding: '4px 7px', flex: '1 1 150px', width: 'auto' },
            action: { ...ui.smallButton, flexShrink: 0 },
            errorLine: { ...ui.errorLine, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingLeft: 44 },
            advanced: { ...ui.card, gap: 6, padding: '8px 11px' },
            timingGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', gap: '5px 10px', minWidth: 0 },
            timingField: { display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 },
            timingLabel: { ...ui.label, fontSize: 11, whiteSpace: 'nowrap', flexShrink: 0 },
            timingInput: { ...ui.input, padding: '4px 7px', flex: '1 1 52px', width: 'auto', textAlign: 'right' },
            actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, minWidth: 0 },
          }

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
              next.servers.push({
                id: randomId(ids, 'server-'), username: '', password: '', passwordSet: false, legacy: false,
                endpoints: [{ id: randomId(new Set(), 'endpoint-'), address: '' }],
              })
            })
          }

          function addEndpoint(serverIndex) {
            updateDraft((next) => {
              const server = next.servers[serverIndex]
              const ids = new Set(server.endpoints.map((endpoint) => endpoint.id))
              server.endpoints.push({ id: randomId(ids, 'endpoint-'), address: '' })
            })
          }

          async function handleSave(event) {
            if (event && event.preventDefault) event.preventDefault()
            if (!draft || locked) return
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
            if (!draft || !status || locked) return
            handledKeyRef.current = serverKey
            dirtyRef.current = false
            setDirty(false)
            setDraft(configToDraft(status.config))
            setFeedback(null)
          }

          async function retryEndpoints(handle) {
            if (retrying !== null) return
            setRetrying(handle || '__all__')
            setFeedback(null)
            try {
              const data = await postJson(RETRY_PATH, handle ? { handle } : {})
              const count = Array.isArray(data.scheduled) ? data.scheduled.length : 0
              setFeedback(count > 0
                ? { kind: 'ok', text: fmt(t('settings.retryScheduled'), { count }) }
                : { kind: 'info', text: t('settings.retryNone') })
              refresh()
            } catch (cause) {
              setFeedback({ kind: 'error', text: fmt(t('settings.retryFailed'), { error: errorMessage(cause) }) })
            } finally {
              setRetrying(null)
            }
          }

          function refreshStatus() { setFeedback(null); refresh() }

          if (!draft) {
            return h('section', { style: compact.page },
              h('div', null, h('h2', { style: ui.h2 }, t('settings.title')), h('p', { style: ui.p }, t('settings.description'))),
              snap.error ? h('div', { style: ui.banner, role: 'status' }, fmt(t('settings.pollError'), { error: snap.error })) : null,
              h('p', { style: ui.p }, t('settings.loading'))
            )
          }

          const endpoints = status && Array.isArray(status.endpoints) ? status.endpoints : [];
          const retryableCount = endpoints.filter((live) => !live.connected && !live.registrationError).length
          const timingFields = numericKeys.map((key) => h('label', { key, style: compact.timingField },
            h('span', { style: compact.timingLabel }, t('settings.' + key)),
            h('input', { type: 'text', inputMode: 'numeric', value: draft[key], disabled: locked, style: compact.timingInput, onChange: (event) => updateDraft((next) => { next[key] = event.target.value }) })
          ));

          const serverCards = draft.servers.map((server, serverIndex) => {
            const endpointRows = server.endpoints.map((endpoint, endpointIndex) => {
              const handle = 'ssh-pure:' + server.id + ':' + endpoint.id
              let live = null
              for (const candidate of endpoints) { if (candidate.handle === handle) live = candidate }
              const detail = live ? String(live.lastError || live.registrationError || '') : ''
              const canRetry = Boolean(live && !live.connected && !live.registrationError)
              const pendingRetry = retrying === handle
              return h('div', { key: 'endpoint:' + endpoint.id, style: compact.endpointBlock },
                h('div', { style: compact.endpointRow },
                  h('span', { style: compact.endpointLabel }, fmt(t('settings.endpointTitle'), { n: endpointIndex + 1 })),
                  h('input', {
                    type: 'text', inputMode: 'decimal', value: endpoint.address, placeholder: t('settings.addressPlaceholder'),
                    'aria-label': fmt(t('settings.endpointTitle'), { n: endpointIndex + 1 }), spellCheck: false,
                    disabled: locked, style: compact.endpointInput,
                    onChange: (event) => updateDraft((next) => { next.servers[serverIndex].endpoints[endpointIndex].address = event.target.value }),
                  }),
                  live ? h('span', { style: ui.badge, title: detail || (live.retrying ? t('settings.retrying') : '') }, live.retrying ? t('settings.retrying') : phaseLabel(live.phase)) : null,
                  canRetry ? h('button', {
                    type: 'button', style: compact.action, disabled: locked || pendingRetry, 'aria-busy': pendingRetry ? 'true' : undefined,
                    title: t('settings.retryTitle'), onClick: () => { void retryEndpoints(handle) },
                  }, pendingRetry ? t('settings.retrying') : t('settings.retry')) : null,
                  h('button', { type: 'button', style: compact.action, disabled: locked || server.endpoints.length <= 1, onClick: () => updateDraft((next) => { next.servers[serverIndex].endpoints.splice(endpointIndex, 1) }) }, t('settings.removeEndpoint'))
                ),
                detail ? h('div', { style: compact.errorLine, title: detail }, t('settings.lastError') + detail) : null
              )
            });
            return h('div', { key: 'server:' + server.id, style: compact.server },
              h('div', { style: compact.serverRow },
                h('span', { style: { ...ui.h3, flexShrink: 0 }, title: fmt(t('settings.id'), { id: server.id }) }, fmt(t('settings.serverTitle'), { n: serverIndex + 1 })),
                h('label', { style: { ...compact.inlineField, flex: '0 1 170px' } },
                  h('span', { style: compact.inlineLabel }, t('settings.username')),
                  h('input', {
                    type: 'text', value: server.username, placeholder: t('settings.usernamePlaceholder'), disabled: locked, autoComplete: 'off', spellCheck: false,
                    style: compact.inlineInput,
                    onChange: (event) => updateDraft((next) => { next.servers[serverIndex].username = event.target.value }),
                  })
                ),
                h('label', { style: { ...compact.inlineField, flex: '1 1 190px', maxWidth: 320 } },
                  h('span', { style: compact.inlineLabel }, t('settings.password')),
                  h('input', {
                    type: 'password', value: server.password, disabled: locked, autoComplete: 'off', spellCheck: false,
                    placeholder: server.passwordSet ? t('settings.passwordSavedPlaceholder') : t('settings.passwordPlaceholder'),
                    style: compact.inlineInput,
                    onChange: (event) => updateDraft((next) => { next.servers[serverIndex].password = event.target.value }),
                  })
                ),
                h('button', { type: 'button', style: compact.action, disabled: locked || server.endpoints.length >= 64, onClick: () => addEndpoint(serverIndex) }, t('settings.addEndpoint')),
                h('button', { type: 'button', style: compact.action, disabled: locked, onClick: () => updateDraft((next) => { next.servers.splice(serverIndex, 1) }) }, t('settings.removeServer'))
              ),
              server.legacy ? h('div', { style: ui.banner, role: 'note' }, t('settings.legacyNote')) : null,
              h('div', { style: compact.endpointList }, endpointRows)
            )
          });

          return h('section', { style: compact.page, 'data-ssh-pure-settings': 'true' },
            h('div', { style: compact.titleRow }, h('h2', { style: ui.h2 }, t('settings.title')), h('p', { style: ui.p }, t('settings.description'))),
            snap.error ? h('div', { style: ui.banner, role: 'status' }, fmt(t('settings.pollError'), { error: snap.error })) : null,
            status && status.configError ? h('div', { style: ui.banner, role: 'alert' }, fmt(t('settings.configError'), { error: status.configError })) : null,
            feedback ? h('div', { style: ui.banner, role: feedback.kind === 'error' ? 'alert' : 'status' }, feedback.text) : null,
            h('form', { noValidate: true, onSubmit: handleSave, style: { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 } },
              h('div', { style: compact.card },
                h('div', { style: compact.serverRow },
                  h('div', { style: { minWidth: 0, flex: '1 1 220px' } }, h('h3', { style: ui.h3 }, t('settings.servers')), h('p', { style: ui.p }, t('settings.serversNote'))),
                  h('button', { type: 'button', style: ui.button, disabled: locked || draft.servers.length >= 64, onClick: addServer }, t('settings.addServer'))
                ),
                serverCards.length ? serverCards : h('p', { style: ui.p }, t('settings.emptyServers')),
                h('p', { style: ui.muted }, t('settings.passwordNote'))
              ),
              h('details', { style: compact.advanced },
                h('summary', { style: { cursor: 'pointer', fontSize: 12, fontWeight: 500 } }, t('settings.advanced')),
                h('p', { style: ui.p }, t('settings.connectionNote')),
                h('div', { style: compact.timingGrid }, timingFields),
                status ? h('div', { style: ui.muted }, fmt(t('settings.blockedSteps'), { count: status.blockedSteps })) : null
              ),
              h('div', { style: compact.actions },
                h('button', { type: 'submit', style: { ...ui.button, ...ui.primary }, disabled: locked || !dirty }, busy ? t('settings.saving') : t('settings.save')),
                h('button', { type: 'button', style: ui.button, disabled: locked || !dirty, onClick: handleReset }, t('settings.reset')),
                dirty ? h('span', { style: ui.muted }, t('settings.unsaved')) : null,
                h('button', { type: 'button', style: ui.button, disabled: busy, onClick: refreshStatus }, t('settings.refresh')),
                h('button', {
                  type: 'button', style: ui.button, disabled: locked || retryableCount === 0, title: t('settings.retryAllHint'),
                  onClick: () => { void retryEndpoints(null) },
                }, retrying === '__all__' ? t('settings.retrying') : t('settings.retryAll'))
              )
            )
          )
        }
        // Leave workspace.dialogs.directoryFlow to DSH. It adds a local folder to an existing workspace.
        const directoryFlowHoles = ['conversation.hero.workspace.directoryFlow', 'sidebar.workspaces.directoryFlow', 'workspace.picker.directoryFlow']

        function DirectoryFlow(props) {
          const open = props.open === true
          const busy = props.busy === true
          const snap = useStore()
          const status = snap.status
          const endpoints = status && Array.isArray(status.endpoints) ? status.endpoints : []
          const connected = endpoints.filter((endpoint) => endpoint.connected === true)
          const [mode, setMode] = React.useState('choice')
          const [endpoint, setEndpoint] = React.useState('')
          const [cwd, setCwd] = React.useState('')
          const [working, setWorking] = React.useState(false)
          const [error, setError] = React.useState('')
          // Only default an empty selection. A disconnect must not move a picked path to another host.
          const selectedEndpoint = endpoint ? endpoints.find((item) => item.handle === endpoint) : connected[0]
          const endpointReady = selectedEndpoint && selectedEndpoint.connected === true
          const wasOpenRef = React.useRef(false)
          const workingRef = React.useRef(false)
          const generationRef = React.useRef(0)
          const mountedRef = React.useRef(true)

          React.useEffect(() => {
            mountedRef.current = true
            return () => { mountedRef.current = false }
          }, [])

          React.useEffect(() => {
            if (open && !wasOpenRef.current) {
              const first = connected[0] || null
              generationRef.current += 1
              workingRef.current = false
              setWorking(false)
              setError('')
              setMode('choice')
              setEndpoint(first ? first.handle : '')
              setCwd(first ? (first.remoteHome || '') : '')
            }
            wasOpenRef.current = open
          }, [open])

          React.useEffect(() => {
            if (!open || mode !== 'remote' || !selectedEndpoint) return
            if (endpoint === selectedEndpoint.handle) return
            setEndpoint(selectedEndpoint.handle)
            setCwd(selectedEndpoint.remoteHome || '')
          }, [open, mode, endpoint, selectedEndpoint ? selectedEndpoint.handle : ''])

          // DSH resets the browser when listDirectory changes. Keep it stable across status polls.
          const listDirectory = React.useCallback((path, signal) => {
            if (!endpoint) return Promise.reject(new Error(t('directoryFlow.chooseEndpoint')))
            const payload = path ? { endpoint, path } : { endpoint }
            return postJson(BROWSE_PATH, payload, signal).then((body) => body.listing)
          }, [endpoint])

          if (!open) return null

          if (mode === 'local') {
            return props.renderFactorySlot('directory.browser', {
              open: true, busy, onPicked: props.onPicked, onCancel: props.onCancel, onError: props.onError,
            })
          }

          if (mode === 'browse') {
            return props.renderFactorySlot('directory.browser.dialog', {
              open: true, busy: busy || working,
              title: endpointReady ? undefined : t('directoryFlow.endpoint') + ' · ' + t('header.unavailable'),
              listDirectory,
              onOpen: (pickedPath) => { setCwd(pickedPath); setError(''); setMode('remote') },
              onClose: () => { setError(''); setMode('remote') },
            })
          }

          if (mode === 'choice') {
            const unavailable = busy || working
            return h('div', { style: ui.dialogBackdrop, role: 'dialog', 'aria-modal': 'true', 'aria-label': t('directoryFlow.title') },
              h('div', { style: ui.dialogCard },
                h('div', null, h('h2', { style: ui.h2 }, t('directoryFlow.title')), h('p', { style: ui.p }, t('directoryFlow.subtitle'))),
                h('button', {
                  type: 'button', disabled: unavailable, style: { ...ui.button, ...ui.choiceButton },
                  onClick: () => { setError(''); setMode('local') },
                }, h('strong', null, t('directoryFlow.chooseLocal')), h('span', { style: ui.muted }, t('directoryFlow.chooseLocalHint'))),
                h('button', {
                  type: 'button', disabled: unavailable, style: { ...ui.button, ...ui.choiceButton },
                  onClick: () => { setError(''); setMode('remote') },
                }, h('strong', null, t('directoryFlow.chooseRemote')), h('span', { style: ui.muted }, t('directoryFlow.chooseRemoteHint'))),
                error ? h('div', { style: ui.errorLine, role: 'alert' }, error) : null,
                h('div', { style: ui.dialogActions },
                  h('button', { type: 'button', style: ui.button, disabled: working, onClick: props.onCancel }, t('directoryFlow.cancel'))
                )
              )
            )
          }

          const endpointOptions = endpoints.map((item) => {
            let label = [item.serverName, item.label || item.endpointId, item.address || item.target || ''].filter((part, index, all) => part && all.indexOf(part) === index).join(' · ')
            if (item.connected !== true) label += ' · ' + phaseLabel(item.phase)
            return h('option', { key: item.handle, value: item.handle, disabled: item.connected !== true }, label)
          })
          if (!selectedEndpoint) endpointOptions.unshift(h('option', { key: '', value: '', disabled: true }, t('directoryFlow.chooseEndpoint')))

          const changeEndpoint = (event) => {
            const next = event.target.value
            let nextEndpoint = null
            for (const item of endpoints) { if (item.handle === next) nextEndpoint = item }
            setEndpoint(next)
            setCwd(nextEndpoint ? (nextEndpoint.remoteHome || '') : '')
            setError('')
          }

          const createRemoteWorkspace = async () => {
            if (workingRef.current || busy) return
            if (!endpointReady) { setError(t('directoryFlow.chooseEndpoint')); return }
            const path = cwd.trim()
            if (!path || path.charAt(0) !== '/') { setError(t('directoryFlow.pathRequired')); return }
            const requestGeneration = generationRef.current
            workingRef.current = true
            setWorking(true)
            setError('')
            try {
              const result = await postJson(REMOTE_WORKSPACE_PATH, { endpoint: selectedEndpoint.handle, cwd: path })
              if (!mountedRef.current || requestGeneration !== generationRef.current) return
              props.onPicked(result.workspace.path)
            } catch (cause) {
              if (!mountedRef.current || requestGeneration !== generationRef.current) return
              workingRef.current = false
              setWorking(false)
              setError(fmt(t('directoryFlow.failed'), { error: errorMessage(cause) }))
            }
          }

          return h('div', { style: ui.dialogBackdrop, role: 'dialog', 'aria-modal': 'true', 'aria-label': t('directoryFlow.remoteTitle') },
            h('div', { style: ui.dialogCard },
              h('div', null, h('h2', { style: ui.h2 }, t('directoryFlow.remoteTitle')), h('p', { style: ui.p }, t('directoryFlow.remoteNote'))),
              !endpointReady ? h('div', { style: ui.banner, role: 'status' }, t(connected.length ? 'directoryFlow.chooseEndpoint' : 'directoryFlow.noConnected')) : null,
              h('label', { style: ui.field },
                h('span', { style: ui.label }, t('directoryFlow.endpoint')),
                h('select', {
                  value: selectedEndpoint ? selectedEndpoint.handle : '', disabled: busy || working || connected.length === 0,
                  onChange: changeEndpoint, style: ui.input,
                }, endpointOptions)
              ),
              h('label', { style: ui.field },
                h('span', { style: ui.label }, t('directoryFlow.path')),
                h('input', {
                  type: 'text', value: cwd, placeholder: t('directoryFlow.pathPlaceholder'), disabled: busy || working,
                  spellCheck: false, autoComplete: 'off', style: { ...ui.input, ...ui.mono },
                  onChange: (event) => { setCwd(event.target.value); setError('') },
                  onKeyDown: (event) => {
                    if (event.key === 'Enter') { event.preventDefault(); void createRemoteWorkspace() }
                  },
                })
              ),
              error ? h('div', { style: ui.errorLine, role: 'alert' }, error) : null,
              h('div', { style: ui.dialogActions },
                h('button', {
                  type: 'button', style: ui.button, disabled: busy || working || !endpointReady,
                  onClick: () => { setEndpoint(selectedEndpoint.handle); setError(''); setMode('browse') },
                }, t('directoryFlow.browse')),
                h('button', {
                  type: 'button', style: ui.button, disabled: busy || working,
                  onClick: () => { setError(''); setMode('choice') },
                }, t('directoryFlow.back')),
                h('button', { type: 'button', style: { ...ui.button, ...ui.primary }, disabled: busy || working || !endpointReady || !cwd.trim(), onClick: () => { void createRemoteWorkspace() } }, working ? t('directoryFlow.creating') : t('directoryFlow.create')),
                h('button', { type: 'button', style: ui.button, disabled: busy || working, onClick: props.onCancel }, t('directoryFlow.cancel'))
              )
            )
          )
        }

        for (const hole of directoryFlowHoles) {
          ctx.slots.inject(hole, () => ctx.slots.register({ name: hole, priority: -100 }, DirectoryFlow))
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'ssh-pure', order: 80,
          label: () => t('settings.nav'), locale: NS,
        }, SettingsSection))

        ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions', id: 'ssh-pure.header', order: 20, locale: NS,
        }, HeaderAction))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'ssh-pure.workspace-path', locale: NS,
        }, WorkspacePathDialog))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'ssh-pure.workspace-path', target: 'workspace', order: 150,
          resolve(target) {
            if (!target || target.workspaceId === undefined) return []
            const workspaceId = String(target.workspaceId)
            const bindings = lastGoodStatus && Array.isArray(lastGoodStatus.workspaceBindings) ? lastGoodStatus.workspaceBindings : []
            let current = null
            for (const item of bindings) if (item && String(item.workspaceId) === workspaceId) current = item
            if (!current || current.workspaceExists === false) return []
            return [{
              id: 'change-path',
              label: t('workspacePath.menuLabel'),
              run: () => {
                openWorkspacePathDialog({
                  workspaceId,
                  path: current.cwd || '',
                  title: target.displayTitle || current.title || '',
                })
                refresh()
              },
            }]
          },
        }), 'ssh_pure: workspace context menu')
      },
    }
  },
})
