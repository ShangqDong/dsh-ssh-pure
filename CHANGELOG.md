# Changelog

## 2.11.1 — 2026-12-28 — 修复新建 SSH 工作区时的目录闪动

- 浏览远程目录时，同一 SSH 端点复用目录读取回调。连接状态刷新时保留滚动位置和已展开的子目录。
- 所选端点断线时显示未连接，保留选中的路径，暂停创建工作区。等待原端点重连或手动选择其他端点后可继续。

## 2.11.0 — 2026-12-27 — 适配 DSH 0.4.0-rc.1

### 变更

- 将已移除的 `@deepseek-ai/dsh-tool-exec-host` 和 `toolExecHosts` 替换为 `@deepseek-ai/dsh-exec-host-policy` 和 `execHostPolicy`。引擎范围调整为 `>=0.4.0-rc.1 <0.5.0`。
- 每个会话只授权当前主机。重载时恢复已有远程会话的授权，失效端点保持阻止状态。切换主机前在目标端执行 `realpath` 和 `stat`，切换失败时恢复原授权。
- 远程会话提示中列出 SSH 主机和目录。切换后拒绝仍指向原主机或原目录的工具调用。
- 通过 `workspace.defaultEnvironmentId` 和 `workspaceRegistry.environments.mainDirectory()` 获取工作区主目录，用 `workspace.sessionIds` 确定会话归属。保留三个新建工作区入口，编辑已有工作区的本地目录仍由 DSH 处理。
- 精简 README，保留功能、安装与使用、兼容性和最近三版概览。

### 验证

- 在 Windows 版 DSH `0.4.0-rc.1` 通过插件管理器重载，两个 SSH 端点均恢复连接，远端 `bash` 就绪，六个上下文工具可用。重连期间原远程会话被阻止，恢复后自动解锁。原有会话选择和工作区绑定保持一致。
- 用独立工具调用在 Linux 的 `/tmp` 执行 `bash` 并读取 `/proc/sys/kernel/ostype`。切换同一服务器的 IP 时保留目录，指定无效目录时保留原选择。

## 2.10.0 — 2026-12-21 — 密码端点连接与本地目录选择修复

### 修复

- **密码端点的 SSH 包装器改为原生 C# 进程**：2.9.0 的 Node 包装器要经 `.cmd` → `ELECTRON_RUN_AS_NODE` → `spawnSync` 启动，`cmd.exe` 转发多行探测命令时丢失内容，导致官方 provider 无法识别远端 Node 运行时。2.10.0 在首次保存密码时用系统自带的 .NET Framework `csc.exe` 编译插件生成的 `ssh-pure-ssh-wrapper-v2.exe` 与同名 `.cs` 到 `$DSH_HOME/ssh-pure/credential-helper`，每个密码端点直接以 `[wrapper.exe, <stem>.dpapi]` 作为官方支持的 `ssh` 命令前缀，不再生成逐端点 `.cmd` 或 `ssh-wrapper.cjs`。包装器按 Windows argv 规则引用参数后直接启动 `ssh`；输入、标准输出和标准错误由独立线程循环转发并在每次写入后 Flush，不再等标准输入 EOF 才把密码提示交给 ssh。它只把 `BatchMode=yes` 换成 `BatchMode=no` 并设置 `SSH_ASKPASS`；密码仍只由 DPAPI 密文经 askpass 解密后交付，不进入命令行或日志。
- **首次连接的时间预算**：密码端点没有手填 Node 路径，官方 provider 会下载托管 Node。默认 12 秒的下载超时对冷下载太短，现仅对密码端点设置 `raw.bootstrap.node.downloadTimeoutMs = 60000`；watchdog 对 `connecting` 与 `disconnected` 后重连统一使用 `max(initialTimeoutMs, reconnectTimeoutMs)`（默认 90 秒），不再在第一次失败后把下一次尝试缩到 30 秒。
- **本地「修改目录」改用 DSH 官方目录入口**：DSH 0.3.0-rc.4 的本地 Windows 后端选用原生目录选择器，不再提供 `listDirectory`，旧客户端却仍把它作为 `directory.browser.dialog` 的必需回调。`client.js` 现在仅对本地会话调用 `renderFactorySlot('directory.browser', { open, busy, onPicked, onCancel, onError })`，让 DSH 自己的组合流程打开目录选择器；选择结果仍提交 `POST /ssh-pure/local-directory`，由 `workingDirectory.set` 校验。远程会话继续用 ssh_pure 的远端浏览和输入对话框；本地不再调用 `uiWorkspace.listDirectory`。
- `index.js`、`client.js`、`package.json` 同步为 2.10.0；README 的版本概览、功能、目录选择、认证助手与兼容性说明同步更新。

### 验证

- `node --check index.js`、`node --check client.js`、JSON 解析和 `git diff --check` 通过。经 DSH 插件管理器重新启用并加载 2.10.0 后，真实宿主状态为 `version: 2.10.0`、`blockedSteps: 0`、`remoteBash.state: "ready"`、`contextTools.independent` 包含全部六项；`ssh-pure:dongubuntu:tailscale` 为 `connected`（`remoteHome: /home/dong`、`lastError: null`），同一轮 `ssh-pure:dongubuntu:linear` 为外部网络连接超时。
- **真实 DSH 远端执行**：把当前会话显式选到 Tailscale 端点后，下一轮 PTC 用 `tools.bash` 在该会话执行 `printf ...; pwd; echo ...`，退出码 0，输出包含 `remote-proof:dongUbuntu:dong:x86_64`、`/home/dong` 和确认标记，沙箱回执为 `remote: true`。随后立即通过选择接口切回本地，状态中该会话不再属于远端选择，原有会话和绑定未改。
- **密码认证独立探针**：直接以最终 `ssh-pure-ssh-wrapper-v2.exe`、已保存的 Tailscale DPAPI 密文和 `-F NUL -o PubkeyAuthentication=no -o PreferredAuthentications=password -o BatchMode=no` 执行，退出码 0，输出 `SSH_PASSWORD_AUTH_PROBE_OK`；SSH verbose 显示 `Next authentication method: password` 和 `Authenticated ... using "password"`。DSH 的 live 连接按本机 OpenSSH 配置优先协商了已有的 publickey；这里另行验证了同一份保存密码走 askpass 的路径。
- 远端 `~/.cache/dsh/daemon/node` 在较早的放宽超时尝试中已生成 Node 24.22.3 缓存，2.10.0 的连接复用了它；本轮没有清空缓存重做冷下载计时。DSH 客户端已语法检查并随重载加载，但当前环境没有浏览器自动化权限，本地原生目录选择器没有做界面目视验收。

## 2.9.0 — 2026-12-20 — 设置页重试与紧凑布局

### 新增与修改

- **设置页可手动重试连接**：每个未连接的 IP 行内新增「重试」按钮，底部新增「重试未连接的 IP」。重试会立即唤醒对应端点的 watchdog；如果该端点已经在探测中，则安排在当前探测结束后立即再试一次。成功后仍走原有的 `connected` 状态恢复，不自动改选会话。
- **重试接口**：新增同源 JSON `POST /ssh-pure/retry`，请求体可为空对象（所有未连接端点）或 `{ "handle": "ssh-pure:<serverId>:<endpointId>" }`，返回 `{ ok, scheduled, skipped }`。已连接端点跳过；provider 注册失败的单端点请求返回 409。状态中的 endpoints 新增 `retrying`。重试不改变任何会话的选择、工作区绑定或消息守卫，也不会绕过端点未连接时的拦截。
- **更紧凑的设置布局**：每台服务器的用户名、密码和「添加 IP」控制放在同一行，每个 IP 单独一行（输入框、状态、重试和删除按钮），只有放不下时才换行；服务器间距和卡片内边距收紧。心跳与超时仍在折叠的「高级」中，多列并排显示。
- `index.js`、`package.json` 版本更新为 2.9.0；README 的版本概览、功能、故障流程、状态接口与重试接口、文件说明同步更新。

### 验证

- `node --check index.js`、`node --check client.js` 和 JSON 解析通过。经现有配置接口重载真实 DSH 0.3.0-rc.4 至 2.9.0：当前为密码模式（`username: dong`、`passwordSet: true`、`legacy: false`、两个 IP），重载前后用户名和密码配置保留、未输出密码或密文，`blockedSteps: 0` 且 `remoteBash: ready`。
- 实测 `POST /ssh-pure/retry`：对未连接的 Tailscale 端点返回 200 并调度该 handle，请求后同毫秒出现新的 `lastAttemptAt`；对正在连接的 Linear 端点返回 200 并在当前探测后排队。空对象可调度所有未连接端点，返回中的会话快照和 `blockedSteps` 未变。未知 handle 404、空 handle 400、数组请求体 400、非法 JSON 400、错误 content-type 415、跨源 403、GET 405。
- 本轮测试时 SSH 端点不可达：Linear 连接超时，Tailscale 报旧式 Node 目标识别失败；原先绑定的会话仍按要求阻塞。因此本次没有验证「断开的端点经手动重试后成功恢复 connected」，也没有重新做浏览器目视验收；客户端已通过语法检查并随重载加载，可在 DSH 中刷新界面查看。

## 2.8.0 — 2026-12-20 — 简化 SSH 设置：用户名、密码与多个 IP

### 新增与修改

- **设置页只填 IP、用户名、密码**：每台服务器一组用户名/密码和 1–64 个 IP；同一台机器可添加多个 IPv4/IPv6 地址。设置页移除名称、默认目录、hostKey、远端 Node 路径、SSH 别名和显示标签输入；工作目录继续在会话「修改目录」或工作区右键「修改路径」里设置。
- **密码一次输入并加密保存**：非空密码用 Windows DPAPI（CurrentUser）加密为 `dpapi:v1:` 密文后才写入 `configEditor`；输入框留空且 `passwordSet: true` 时保留旧密文。`config` 状态、设置响应和日志只含 `passwordSet`/脱敏字段，不含明文或密文。旧的密钥/别名配置仍可加载，设置页提示补填用户名、密码后按新格式保存，保留 server id、IP 与 endpoint id，所以会话绑定与记录目录不失效。
- **密码登录接入官方 provider**：首次保存时生成 `$DSH_HOME/ssh-pure/credential-helper` 下的 DPAPI PowerShell 脚本、C# askpass 源码/编译的 exe、Node 包装脚本及每端点密文和 `.cmd` 启动器。通过官方 `dsh-exec-host-ssh` 的 `ssh` 前缀，将固定的 `BatchMode=yes` 改为 `no` 并设置 `SSH_ASKPASS_REQUIRE=force`；密码只在解密后的 askpass 内存/标准输出中交付给本地 OpenSSH，不进命令行或日志。插件不重新实现 SSH；重载时删除已移除端点的旧 `.dpapi`/`.cmd`。
- **首次主机密钥确认**：新格式不提供主机指纹栏；watchdog 探测带 `confirm`，遇到未知主机密钥时把算法和指纹写到宿主 warning 日志并确认（TOFU），由官方 provider 保存。旧配置如果给了 `hostKey` 仍按原固定指纹验证。
- `GET /ssh-pure/status` 返回脱敏 `config`（`username`、`passwordSet`、`legacy`、endpoints `id/address/label`）。`POST /ssh-pure/config` 的明文 `password` 永远在保存前加密；网络地址必须是 IPv4/IPv6 字面地址。移除新配置的默认目录回退；目录仍按当前选择、工作区绑定、会话记忆、远端 home 的顺序选取，旧格式的 `defaultCwd` 仍兼容。
- README 重写设置、认证、配置参考、目录顺序与排查为用户视角内容；新增 2.8.0 版本概览和本文件链接。`package.json`、`index.js` 版本同步为 2.8.0。

### 验证

- `node --check index.js`、`node --check client.js` 与 JSON 解析通过。隔离目录调用生成的助手：DPAPI 加密字符串不含明文；askpass 解密含中文、空格的密码与原值一致；模拟 ssh 实际验证 `.cmd`→Electron-as-Node→Node 包装器参数引用完整、`BatchMode=no`、`SSH_ASKPASS_REQUIRE=force`，以及 askpass 从密文取回原密码。
- 经真实 DSH 0.3.0-rc.4 的配置接口重载到 2.8.0：旧配置按旧格式继续加载；新增临时 `testv28` 用户 `ssh_pure_test` / `127.0.0.1` 后响应脱敏、profile 中只出现 DPAPI 密文，官方 provider 成功注册并实际进入 SSH 连接阶段（本机 22 未监听，返回 connection refused）。留空密码后密文未变；缺失密码和非法 IP 被 400 拒绝且不落盘。
- 测试后通过旧格式原配置重载恢复，仅原 `dongubuntu` 的两个端点存在；测试密文和临时工作区 scratch 文件已删除。由于本轮测试时 SSH 端点连接超时且本机无密码认证 sshd，**未完成一次到达远端 shell 的密码登录端到端验证**；首次主机指纹确认的交互流程也还待可达主机实测。旧版按会话路由、故障隔离、工作区路径等逻辑未改。

## 2.7.0 — 2026-12-19 — 工作区右键修改远程路径；精简 README 版本概览



### 新增与修改

- **工作区右键「修改路径」**：通过 `ctx.contextMenus.register` 的 `workspace` 目标，在 DSH 原生工作区右键菜单加入「修改路径…」。只对已有 `ssh_pure` 远程绑定的工作区显示；菜单打开客户端 `shell.overlay` 弹窗，带入当前绑定 cwd，可输入绝对 POSIX 路径，也可复用现有 `directory.browser.dialog` 浏览所选端点上的目录。
- **新增 `POST /ssh-pure/workspace-directory`**：同源 JSON 请求体为 `{ workspaceId, path }`。要求工作区有 ssh_pure 绑定、绑定端点已连接，并通过官方执行宿主列出目标目录以确认存在。成功后更新绑定记录的 `cwd`，对当前选择同一端点的会话以及符合绑定资格的待绑定会话应用规范化路径（会话 id 不变），返回 `path`、`previousPath`、`updatedSessionIds`、`skippedSessionIds`、`missingSessionIds` 和更新后的 `binding`。显式选择其他端点的会话被跳过；目录校验失败不改状态；多会话更新中途失败时会回滚已改会话。路径变更和自动绑定对同一工作区串行化，变更期间拒绝并发修改。
- **DSH 工作区锚点不变**：`Workspace.path` 是本地登记锚点，当前 DSH 不提供重写；此功能修改的是 `ssh_pure` 保存的远端工作目录绑定，不移动本地锚点，不复制文件，也不在远端创建目录。未绑定 `ssh_pure` 或普通本地工作区不显示此菜单。
- 客户端模块 `inject` 新增 `contextMenus`（`uiWorkspace` 为原有注入），`package.json` 的 `dsh.client.inject` 新增 `ui-context-menu`、`ui-layout` 包依赖；`package.json` 升至 2.7.0，描述同步。宿主端 `index.js` 版本与状态接口一致升至 2.7.0。
- **README 面向使用者**：在开头保留简短的「版本概览」表并链接本文件，删除给模型看的 README 撰写规则和维护流程说明，详细实现与验证记录集中到这里。同步工作区路径功能、快速上手、状态路由、已验证环境和限制说明。

### 验证

- `node --check index.js`、`node --check client.js`、`package.json` 解析和 `git diff --check` 通过；经现有配置接口重载真实 DSH 0.3.0-rc.4 至 2.7.0 后，两端点 `connected`，`blockedSteps: 0`、`remoteBash: ready`、六个上下文工具仍为 independent，原有三个会话与两个工作区绑定保持不变。
- 用临时远端目录和临时工作区实测新路由：GET 405、跨源 403、错误 content-type 415、未知工作区 404、缺失 workspaceId 与相对路径 400、不存在的远端目录 502；有效路径返回规范化 `path` 和 `previousPath`，再调用仍可成功。
- 实测会话联动：临时工作区中两个会话自动绑定到 Tailscale 后，把路径从 `two` 改到 `one` 时一个会话更新、再改到 `one/sub` 时两个会话同时更新，均保持会话 id 和端点选择；不存在的目标路径返回 502 且原 cwd 不变。
- 实测故障与改选：把 Tailscale 的 target 临时设为不可解析地址并重载后，Tailscale 为 `disconnected`、Linear 仍 `connected`；只有绑定 Tailscale 的原有会话和临时会话被阻塞，两个 Linear 原有会话不受影响；断线期间创建的新临时会话显示待绑定且 `blocked: true`，选择断开的 Tailscale 返回 409。把其中一个被阻塞临时会话改到 Linear 后接口 200，会话 id 不变，另一个待绑定会话也按新工作区绑定自动应用；恢复 Tailscale 配置后两端点自动重连、原会话恢复且原 cwd 保留。混用端点时再次修改工作区路径，只更新 Linear 的两个会话，另一个仍显式绑定 Tailscale 的会话进入 `skippedSessionIds` 并保持原 cwd。
- 测试结束后已释放临时会话、移除绑定和本地锚点、删除临时会话日志/缓存/状态文件与远端临时目录；临时测试路由移除后重载。恢复后的 `index.js` SHA-256 与测试前一致（`7ef63b5765d0f7e4881c21a317770604b45333a85a51810e45bd2b91edb8bcfe`），最终仅保留原有三个会话、两个工作区绑定。
- 本轮未进行浏览器界面的目视验收；客户端通过语法检查，菜单注册、弹窗和状态流经代码审查与真实宿主接口验证，刷新 DSH Web UI 后可确认交互呈现。

## 2.6.0 — 2026-12-17 — 统一「修改目录」，支持本地会话

### 新增与修改

- **一个按钮，同时覆盖浏览与手输**：会话标题旁原来仅用于远端的「修改路径」输入控件和「浏览路径」按钮合并为一个「修改目录」按钮。它使用 DSH 的 `directory.browser.dialog`：可以浏览目录后选中，也可在同一个对话框直接输入目录路径；选择后只修改当前会话。
- **本地会话也有修改目录**：未绑定 SSH 的本地会话同样显示「修改目录」按钮及本地工作目录。客户端使用 DSH 的 `uiWorkspace.listDirectory` 列出本地目录，提交到新路由 `POST /ssh-pure/local-directory`；宿主端经 `ctx.workingDirectory.set(agent, path)` 验证目录并修改该会话的工作目录。已绑定远程宿主、等待工作区自动绑定或没有 live agent 的会话不能走本地路径修改（409），不会影响其他会话或它们所在的宿主。
- 远端会话仍走 `POST /ssh-pure/select`，由官方 `toolExecHosts` 验证远端目录并设置 cwd；远端目录输入仍必须是绝对 POSIX 路径。本地入口不改变路由守卫、端点选择和多 IP 切换语义。
- 宿主 `inject` 增加 `workingDirectory`，客户端模块 inject 增加 `uiWorkspace`；`package.json` 版本与简介同步。

### 验证

- `node --check index.js`、`node --check client.js` 与包清单解析通过。通过现有配置接口重载真实 DSH 至 2.6.0：两端点 connected、原有三个远端会话的端点与目录未变、blockedSteps 0、remoteBash ready、六个上下文工具仍 independent。
- HTTP 实测 `/ssh-pure/local-directory`：GET 405；不存在的会话 404；空 path 400；绑定远端的会话 409；不存在的本地目录 400。对当前本地会话选择实际存在的本地目录生效（DSH 报 workspace root changed 并中止了当时正在执行的 PTC 程序）；恢复原目录后重新检查，进程 cwd、本地选择、端点连接与阻塞计数均正常。
- 本轮未进行浏览器界面的目视验收；客户端通过语法检查并已随插件重载，新增按钮使用 DSH 的 `directory.browser.dialog` 插槽。
## 2.5.0 — 2026-12-17 — 工作区绑定记忆、目录浏览与远程新建

### 新增

- **工作区绑定记忆**：显式选择的远端工作区在 DSH `storageDomain` 的 `ssh_pure_workspaces` 表中持久化 `serverId`、`endpointId`、`cwd`、`boundAt`、`updatedAt` 与 `claimedSessionIds`（按工作区 id 索引）。端点断开时保留记录；重连后保留原端点，不自动改选其他地址或本地。工作区中新开的、没有显式宿主选择且符合资格的会话会应用这份绑定；已有而未被选中的旧会话不改动。`GET /ssh-pure/status` 新增 `bindingReady`、`bindingError`、`workspaceBindings`，并标出待应用会话。
- **断联时手动改选**：在工作区绑定端点不可用时，可在当前会话明确选择另一个已连接端点或远端路径；只更新该会话，同一服务器切换会保留当前 cwd（显式传入 cwd 时使用传入值），之后绑定记录随选择更新。切回本地会解除该工作区的绑定。明确选择优先于自动应用。
- **远端目录浏览**：`POST /ssh-pure/browse` 通过所选端点的官方执行宿主只读列目录，返回规范路径、面包屑、`home` 和仅包含目录的条目（最多 500 项，可标记 `truncated`）。会话标题旁的「浏览路径」使用 DSH `directory.browser.dialog`；选择目录后仍由 `toolExecHosts.set` 在远端校验并设置 cwd。
- **新建工作区先选本地或远程**：接管 DSH 的三个 `directoryFlow` 插槽。先选择本地（进入原有 `directory.browser`）或 SSH（选择已连接端点，输入/浏览已存在的远端目录）；`POST /ssh-pure/workspaces/remote` 创建 DSH 工作区登记与 `$DSH_HOME/ssh-pure/workspaces/<uuid>` 下的空本地锚点，并保存工作区绑定。不创建远端目录；相同 endpoint + cwd 返回既有工作区。
- **本地工作路径显示**：会话标题旁读取 DSH 的 `workingDirectory` 投影，本地会话也显示自己的当前工作路径；远程会话继续显示端点地址和远端 cwd。

### 修复

- 目录流程打开时如果状态晚到，现在会同步实际已连接的默认端点，浏览请求不会带空 handle。
- 解除工作区绑定时只清理不再有待应用会话的错误记录，并移除重复的清理逻辑。

### 验证

- `node --check index.js`、`node --check client.js` 与包清单解析通过；在真实 DSH 重载 2.5.0 后两端点 `connected`，原有三个会话和两个工作区绑定保持不变，`blockedSteps: 0`，远程 `bash` 与六个上下文工具声明仍正常。
- 实测远端浏览（列目录、相对路径 400、不存在目录 502）、创建两个临时远程工作区与重复检测；新会话在 0.5 秒内自动得到绑定的端点和 cwd，初始待应用时被标记阻塞。临时把 Tailscale 的 `target` 设为不可解析地址并重载后，仅绑定它的旧会话、临时会话及新待应用会话被阻塞，Linear 会话不受影响；恢复配置后自动重新应用绑定。断联期间将其中一个临时会话切到 Linear 并改到子目录成功，会话 id 不变；切回本地后绑定解除。
- 测试用临时会话已释放，相关工作区锚点、会话日志、状态文件和远端 `/tmp` 目录均已清理；临时测试路由已移除并重载，恢复后的 `index.js` 经 SHA-256 与原版一致。

## 2.4.0 — 2026-12-17 — 远程 bash 与文档/仓库整理

### 新增与修复

- 修复 SSH 远程会话中调用 `pwsh` 被 DSH 以「只在本地运行」拒绝的问题：DSH 的 `pwsh` 仍是本地专用工具，`ssh_pure` 不修改它，也不把 PowerShell 发往远端。插件在尚无同名 `bash` 工具时动态加载当前 DSH 自带的官方 `@deepseek-ai/dsh-tool-bash`；其 `host: 'bound'` 定义让 `bash` 经官方执行宿主在所选 SSH 端点执行，并使用该会话的 cwd 与沙箱策略。
- 用 `tools.guard` 拒绝本地会话的 `bash` 调用，避免把面向 Linux 远端的命令在本机执行；本地仍使用 `pwsh`。卸载时解除 guard，并清理插件自己加载的官方 bash 子插件。
- `GET /ssh-pure/status` 新增 `remoteBash`（`registered` / `state` / `error`）。已有同名工具、缺少服务或加载失败时记为 `unavailable`，不覆盖现有工具，也不影响端点路由。
- 验证：真实 DSH 远程会话的 `bash` 在所选端点执行（cwd 和 Linux 标识正确；`workspace-write` 沙箱 `remote: true`、`enforcement: full`），本地 `bash` 调用被拒绝；原有两端点连接、两个会话绑定与 cwd 未变。

### 文档与仓库布局

- 将「修改过程」表移到 README 最前面，并加入 2.4.0 记录；同步功能、快速上手、状态字段、兼容性与限制说明。
- 把维护者发布指引移出公开仓库（改存工作根的 `docs/`，不进入 Git），同步指引为 2.4.0、11 个公开文件。清理工作根中与 `code/` 重复的旧副本；代码仓库保留 README、LICENSE、CHANGELOG 等发布所需文件。

## 2.3.1 — 2026-12-17 — 远程会话中的上下文压缩

### 修复

- 为 `billion-context` 的六个上下文管理工具（`compress`、`decompress`、`search_context`、`acp_status`、`acp_cache`、`acp_read_original_image`）补上 DSH 缺失的宿主无关声明，修复远程会话里压缩上下文被 `HOST_UNSUPPORTED` 拒绝、模型反复重试的问题。这些工具只通过本机 `billion-context` 代理操作当前会话的上下文，不依赖 `exec.cwd`，也不会在本机读取或执行远程项目的文件。
- 仅在工具未声明 `host`、根定义没有自己的 `resolveHost`，且 `execute` 带有 `billion-context` 的代理标记时生效；已有宿主声明的工具保持原样。仅修改内存中的工具定义，卸载 `ssh_pure` 时恢复原属性。
- `GET /ssh-pure/status` 新增 `contextTools.independent` 与 `contextTools.missing`，用来确认这六个工具是否已获得兼容声明。

## 2.3.0 — 2026-12-17 — 首个公开版本

这是 `ssh_pure` 整理后的首个 GitHub 公开发布候选。

### 公开文档与发布材料

- 重写 [README](README.md)：说明 **Vibe Coding / vibecoding** 来源、非官方声明、功能、安全模型、配置、安装、已验证范围与兼容性。
- 新增 MIT [LICENSE](LICENSE)、[.gitignore](.gitignore) 和本版本记录。
- 新增维护者发布指引（2.4.0 起移出公开仓库）。

### 发布前的独立性与隐私清理

- 移除对旧第三方远程插件的私有镜像元数据文件、字段与恢复回退的兼容逻辑；不再从本地元数据文件推断远程目录。
- 目录恢复只使用当前会话已持久化的 `workspace-root/change` 事件、当前选择和 `ssh_pure` 自身配置；远程目录仍由 DSH 官方 `toolExecHosts.set` 验证。
- 删除只为旧元数据读取服务的 Node 文件系统与路径导入。
- 清空公开包的默认服务器配置（`servers: []`），并移除个人主机名、地址、指纹、路径和示例项；新安装不会自动连接。
- 设置页占位符改为通用示例（文档网段地址与占位主机名）。
- 移除所有旧第三方插件的名称引用，包括文档中相关段落；`ssh_pure` 的代码与文档按独立实现说明。

### 功能（含此前 2.0–2.2 的累计能力）

- 会话默认本地，按会话显式选择 SSH 端点；同一服务器支持多个地址并在同一会话内切换。
- 设置 → SSH Pure 页面：服务器、端点、默认目录、可选 `hostKey`/`node`、心跳和超时参数，保存后自动重载。
- 会话标题旁显示端点地址与远程工作目录，并可原地修改该会话的项目目录；同一服务器多端点共用当前路径，会话事件持久化路径记忆。
- 每个端点独立 watchdog；故障达到阈值时只取消、清空并阻止绑定该端点的会话，不影响本地和其他健康端点。
- 工作区 SSH 文件夹图标；按会话的断开/连接/失效阻塞提示。
- 单字节 V8 wire-version 兼容层，修复 Electron DSH Desktop 与标准 Node 远端之间的序列化版本头差异。