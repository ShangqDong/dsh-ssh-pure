# ssh_pure

**在 DeepSeek Harness（DSH）里按会话选择 SSH 执行端点。**

## 版本概览

完整变更、实现细节与验证记录见 [CHANGELOG.md](CHANGELOG.md)。

| 版本 | 变更摘要 |
|---|---|
| **2.10.0** | 修复密码连接：原生 SSH 包装器保留参数并实时转发标准输入输出，放宽首次 Node 下载与重连等待；本地「修改目录」改用 DSH 官方目录入口。 |
| **2.9.0** | 设置页改为紧凑的行内布局：用户名、密码和各 IP 收紧排列；每个未连接的 IP 旁新增「重试」，底部可一次重试所有未连接的端点，不改变会话选择。 |
| **2.8.0** | 设置页简化为每台服务器填写用户名、密码和多个 IP；目录在会话/工作区流程中选择。密码用 Windows DPAPI 加密保存，旧版密钥配置仍可运行并可在设置页补填用户名、密码迁移。 |
| **2.7.0** | 工作区右键菜单新增「修改路径」，可修改 ssh_pure 远程工作区绑定的目录；精简 README 的版本记录。 |
| **2.6.0** | 统一会话标题旁的「修改目录」入口，支持本地与远程会话。 |
| **2.5.0** | 记住工作区绑定的端点与目录，新增目录浏览与 SSH 远程工作区。 |
| **2.4.0** | 新增经 SSH 端点执行的远程 `bash`；本地 `pwsh` 仍只在本机使用。 |
| **2.3.1** | 修复远程会话中上下文管理工具被误判为仅本地可用的问题。 |
| **2.3.0** | 首个公开版本，补充公开文档、许可证与隐私清理。 |
| **2.2.0** | 记住每个会话的远程目录，支持在会话标题旁查看和修改路径。 |
| **2.1.0** | 修复客户端加载错误，补充侧栏 SSH 文件夹标识。 |
| **2.0.0** | 按会话显式选择 SSH 端点，新增设置页、多地址切换与故障隔离。 |

`ssh_pure` 是一个 DSH 0.3.x 社区插件。会话默认在本地运行；只有你在会话标题旁明确选择的会话，才交给对应的 SSH 端点执行。一个服务器可以配置多个可连接地址，切换地址时仍是同一个会话；某个地址断开时，只中断并阻止绑定到它的会话，不影响本地或其他健康端点上的会话。

> [!IMPORTANT]
> **这是一个 Vibe Coding / vibecoding 项目。** 代码、界面与文档由 AI 编程助手在真实使用反馈中反复生成、修改并验证，属于对话式编程的产物。它**不是 DeepSeek 官方项目**，没有得到 DeepSeek 的认可或背书，也没有经过正式的安全审计。用于生产或敏感环境前，请自行审查代码和 DSH 的权限边界，并先做隔离验证。项目按「现状」提供，不附带任何担保，详见 [许可证](#许可证与声明)。

**English overview:** ssh_pure is a vibe-coded, community-maintained plugin for DeepSeek Harness 0.3.x. Sessions stay local unless you explicitly bind them to a configured SSH endpoint. The compact settings page needs only a username, password and one or more IP addresses per machine, with manual retry controls for endpoints that are not connected; passwords are encrypted at rest with Windows DPAPI, and directories are chosen in the session or workspace flow. One server may expose several switchable IP endpoints without changing the session. The session header shows the endpoint and current remote working directory; a unified Change directory dialog works for local and remote sessions, and an SSH-bound workspace can change its remote path from the context menu. A new workspace can be local or SSH. An unavailable endpoint interrupts only the sessions bound to it. Not affiliated with or endorsed by DeepSeek. MIT licensed.

## 功能

| 能力 | 行为 |
|---|---|
| 默认本地，首次显式绑定 | 安装后不会自动把已有会话改成远程。首次由你在标题旁选择端点（或明确调用选择 API）后，该文件夹会记住端点与路径；此后这个工作区里符合绑定资格且没有显式宿主的会话，会在端点连接后自动应用绑定。 |
| 工作区绑定记忆 | 绑定按工作区 id 保存在 `ssh_pure` 的 `storageDomain` 中（仅 server/endpoint 标识与 POSIX cwd，不存文件内容）。端点断开时保留绑定，重连成功后自动恢复这些会话；断线时也可在标题旁选另一个已连接端点、修改目录或切回本地（切回本地会解除该文件夹的绑定）。 |
| 同一会话切换多个地址 | 一台机器的设置是一组用户名、密码和多个 IP 地址。切换 IP 不会新建或替换会话；会话 id 保持不变，同一台服务器的地址间切换保留当前远程 cwd。 |
| 标题旁显示端点与路径 | 会话标题旁显示执行宿主选择器与当前工作目录；远程会话显示所选账号/IP 与远程 cwd，本地会话显示自己的本地工作目录。 |
| 统一「修改目录」入口（本地与远程） | 标题旁只有一个「修改目录」按钮，只影响当前会话。本地会话走 DSH 官方 `directory.browser` 组合入口，由 DSH 选择适用的目录流程（Windows 上可使用系统原生目录选择器），选定后交给 `workingDirectory.set` 校验并修改。SSH 会话仍使用带路径输入和远端浏览的对话框，经所选端点的官方执行宿主读取远端目录并校验绝对 POSIX 路径。 |
| 工作区右键「修改路径」 | 在侧栏的工作区上点击右键，选择「修改路径…」，输入或浏览 SSH 端点上的目录并保存。这是 ssh_pure 远程工作区的路径设置：同一工作区中正在使用该端点的会话会一起切换到新路径；显式绑定其他端点或本地的会话不变。没有 ssh_pure 绑定的本地工作区使用 DSH 原有路径规则，不显示此菜单项。 |
| 记住项目路径 | 选过的路径保存在会话的 `workspace-root/change` 事件里。同服务器切换、切回本地再选远程、或 DSH 重启后，会优先恢复该会话在这个服务器上最近使用的目录；没有记忆时使用远端 home。 |
| 新建工作区先选本地或远程 | 新工作区的目录流程先提供「本地」和「SSH」两个入口。选本地进入 DSH 原有本地目录浏览器；选 SSH 后可选择任一已连接端点、输入或浏览远端目录，并直接创建登记到该路径的远程工作区。 |
| 简化的设置页面 | DSH 设置 → **SSH Pure**。每台服务器填写用户名、密码和至少一个 IP 地址，可继续添加同一台机器的 IP。设置页不再要求工作目录、主机指纹、远端 Node 路径或 SSH 别名；心跳/超时参数收在折叠的高级选项中。保存后插件自动重载。 |
| 紧凑的设置布局与手动重试 | 每台服务器的用户名、密码和各 IP 尽量放在同一行，高级心跳/超时仍折叠。每个未连接的 IP 旁有「重试」，底部有「重试未连接的 IP」：立即唤醒该端点的 watchdog，正在探测时则在它结束后立即再试。重试只影响连接尝试，不改变会话的选择或绑定，也不会绕过端点断开时的拦截。 |
| 密码只保存密文 | 密码只在输入时提交给本机 DSH，使用 Windows DPAPI 按当前 Windows 用户加密后写入插件配置；状态接口、响应与普通日志不返回明文或密文。已保存后输入框留空即保留原密码。 |
| 端点级心跳与故障隔离 | 每个端点独立探测。心跳失败达到阈值后，只取消绑定到该端点的 agent、清空其 inbox，并在宿主端拒绝它的新消息；界面同时显示该会话的阻塞原因。本地和其他宿主/端点不受影响。 |
| 远程会话的上下文管理 | 为 `billion-context` 的六个上下文工具补齐宿主无关声明，使远程会话里也能调用 `compress` 等上下文工具。它们用当前会话 id 访问本机代理，不是在本地执行远程项目的工具。 |
| 远程 bash | 没有同名工具时动态加载当前 DSH 自带的官方 `dsh-tool-bash`。`bash` 声明 `host: 'bound'`，经所选 SSH 端点的官方执行宿主运行；本地会话调用它会被明确拒绝，请继续用本地 `pwsh`。 |
| 清晰的恢复路径 | 端点断线期间，把该会话的下拉框切回「本地」或另一个已连接的端点即可继续；端点重新连上后，保留原绑定的会话也自动恢复可用。插件不会自动重选路由。 |
| SSH 工作区标识 | 侧栏中，包含 `ssh_pure` 远程会话的工作区分组会显示带 `SSH` 字样的文件夹图标。它是纯展示增强，不参与路由。 |

### 故障时会发生什么

1. watchdog 按 `heartbeatMs` 为每个端点发探测；一次尝试超过对应超时即计为失败。默认 `failureLimit: 1`，即连续一次失败便判定端点断开。失败后的重试等待期内，可在设置页对该端点点「重试」立即开始探测；正在探测时则安排在当前探测结束后立即重试。
2. 从 `connecting` 或 `connected` 进入 `disconnected` 时，只处理 `toolExecHosts.selectionOf(session).host === 该端点 handle` 的会话：调用 `agent.cancel`、清空 `agent.inbox`，由宿主 wrapper 和 `agent/pre-step` 拒绝之后的消息，并增加 `blockedSteps`。
3. 客户端约每秒读取一次状态，在该会话的 `conversation.blocks` 写入当地语言的阻塞原因。断网导致的 UI 状态刷新失败不会新加 block；最终是否允许发送由宿主端守卫决定。
4. 不变量是「**绝不回退到本地执行**」：远程端点不可用时，该会话被阻止，而不是把文件读取或命令偷偷转到本地。其他宿主、其他端点和其他会话保持原样。
5. 端点重连成功后恢复 `connected`；原来的绑定仍然有效。删除配置里的端点或使用不存在的 `ssh-pure:...` handle 的会话会处于 `stale` 状态，需要重新选择端点或切回本地。

## 环境要求与已验证范围

| 项目 | 要求或实测范围 |
|---|---|
| DSH | 0.3.x。`package.json` 的 `engines.dsh` 为 `>=0.3.0-rc.3 <0.4.0`。当前 2.10.0 已在本机 Windows DSH Desktop 0.3.0-rc.4 上重载并实测远端 bash；此前版本也在 rc.3 上验证过。 |
| 本地系统 | 2.8.0 的新密码模式要求 DSH 运行在 Windows：加密使用 Windows DPAPI，密码助手使用系统自带的 .NET Framework `csc.exe` 编译。旧版密钥/别名配置此前也在 Windows 本地验证过。 |
| 远端 | 可由 SSH 访问的 Linux 主机。新密码模式由官方 `dsh-exec-host-ssh` 使用或按需下载托管 Node；实测为 Linux x86_64 + Node.js 24.22.3。新密码模式要求远端 sshd 允许该用户用密码登录。旧格式仍可显式指定已有的远端 Node。 |
| 认证 | 新设置页使用用户名 + 密码 + IP。旧版配置的 SSH 别名、`user@host`、密钥或 SSH agent 仍可加载；旧配置要在设置页补填用户名和密码后才能保存为 2.8.0 的新格式。 |
| 本地依赖 | 没有构建步骤，无 npm 依赖。运行时复用 DSH 已有的官方 `@deepseek-ai/dsh-exec-host-ssh`、执行宿主和 UI 服务。密码模式首次保存时在 `$DSH_HOME/ssh-pure/credential-helper` 生成小型 askpass 助手。 |

2.10.0 已在本机 Windows DSH Desktop 0.3.0-rc.4 上，通过配置的 IP 连接真实 Linux x86_64 端点，并在所选会话中用 `bash` 执行远端命令；同一份已保存的 DPAPI 密码经原生包装器做关闭公钥认证的独立 SSH 探针，调试输出确认使用的是 `password`。同一轮另一个 Linear 地址为外部网络连接超时。尚未逐一验证：其他 DSH 0.3.x 版本、macOS/Linux 上的本地 DSH、Windows SSH 远端、其他 CPU 架构或远端 Node 版本，也未在清空缓存后单独复测托管 Node 的冷下载耗时。DSH 0.4 不在当前兼容范围内；DSH 更新后内部接口可能变化，详见[兼容性说明](#兼容性说明)。

## 安装

### 方式 A：克隆到本地，再在 DSH 里安装目录

1. 把本仓库克隆到本地任意目录（路径中可以有空格，但建议用简单的本地路径）。
2. 打开 DSH 的 **插件 / Plugins** 页面，点击 **添加插件**；也可以展开它的箭头菜单，选择 **安装第三方插件**（不同版本文案可能略有差异）。
3. 在对话框中选择本地目录，填入克隆后的 `ssh_pure` 目录的**绝对路径**。DSH 会读取其中的 `package.json` 与 `cordis.patch.yml`。
4. 点击安装。若完成后出现 **立即启用**，点击它；否则在插件列表里确认 `ssh_pure` 已启用。
5. 如果页面还没出现新控件，按 `Ctrl+R` 刷新 DSH 的 Web 界面。然后进入 **设置 → SSH Pure**。

### 方式 B：在 DSH 的添加插件对话框里填写 Git 地址

DSH 的添加插件对话框支持 Git 地址，也可以用它指向本仓库。本项目主要按方式 A 的本地目录安装进行验证；如果当前 DSH 版本不支持 Git 地址方式，请使用方式 A。

> 若插件没有出现在设置页，先确认插件页中的 `ssh_pure` 已启用，而不是仅「已安装」。安装、启用与卸载均应通过 DSH 的插件管理界面完成，无需手工修改 profile 文件。

## 快速上手

1. 打开 **设置 → SSH Pure**。默认配置没有服务器（`servers: []`），因此安装后不会连接或改写任何会话。
2. 点击 **添加服务器**：填写 **用户名**、**密码**，在 IP 地址列表里至少填一个 IP；需要时就点击 **添加 IP**。同一台机器的所有 IP 共用这一组用户名和密码。这里没有工作目录、SSH 别名、主机指纹或 Node 路径字段。
3. 点击 **保存设置**。插件把密码加密后重载并开始连接。已保存密码的输入框会清空并提示「留空保持不变」；要更换密码时输入新密码再保存即可。首次连接需要注册官方执行宿主；密码端点没有现成托管 Node 时会先下载，官方 Node 下载超时预算从默认 12 秒提高到 60 秒，单次连接探测最长使用 `max(initialTimeoutMs, reconnectTimeoutMs)`（默认 90 秒）。连接失败后可在设置页点「重试」，`lastError` 会保留具体原因。
4. 打开或新建一个会话，它默认仍在本地执行。在会话标题旁的下拉框选择已连接的端点（显示为服务器用户名与 IP）。若端点尚未连接则不能选；连接成功后选择即可，**会话 id 不变**。
5. 标题旁会显示当前端点与远程工作目录；本地会话也显示自己的本地工作目录。第一次选择远程端点时使用该会话记住的路径；没有记忆则用远端 home。要换项目目录，点击 **修改目录**，在 DSH 的目录对话框中浏览选择或直接输入一个存在的绝对 POSIX 路径（例如 `/home/alice/project/foo`）。
6. 同一台服务器的多个 IP 直接在下拉框间切换即可，当前项目目录会保留。切回本地时会话仍用原来的本地工作区；再次选同一台服务器时，会恢复该会话上次使用的项目目录（如果已不存在，再尝试远端 home）。之后可手动修改目录。
7. 会话在远端时用 `bash` 执行 Linux 命令。该工具由插件加载的官方 `dsh-tool-bash` 提供，实际在所选 SSH 端点执行。`pwsh` 仍只用于本地；`ssh_pure` 不会把本地 `pwsh` 调用转发到远端。
8. **工作区绑定记忆**：一个工作区里的会话选过 SSH 端点后，插件记住该工作区的端点与 cwd。之后在此工作区新建、尚未显式选宿主的会话，会在端点已连接时自动应用到同一端点和路径；端点断开时保留绑定，重连成功后自动恢复。断线期间可在标题旁改选另一个已连接的端点，或切回本地（这会解除文件夹绑定）。已有且未被选中的旧会话不会被批量改动。
9. **新建工作区先选本地或远程**：新建工作区时先选择「本地」或「SSH」。本地进入 DSH 原有目录浏览器；SSH 则选择已连接的端点，输入或浏览一个**已存在**的远端目录后创建远程工作区。它不会替你 `mkdir` 远端目录；创建的是本地 DSH 工作区登记项及其空锚点目录，项目文件仍在远端。
10. **工作区右键「修改路径」**：在侧栏的工作区上点击右键并选择「修改路径…」，弹窗会带入当前远程路径；输入或点「浏览」选择远端目录后保存，路径存在性由当前离线连接的官方执行宿主验证。成功后会更新工作区绑定的 cwd，并让同一工作区里当前使用同一端点的会话一起切到新目录，**会话 id 不变**；显式绑定其他端点或本地的会话保持原样。该菜单只出现在已绑定 ssh_pure 的远程工作区上。

如果启动时已有同名 `bash` 工具，或缺少它所需的 DSH 服务，插件不会覆盖现有工具，而会把 `remoteBash.state` 显示为 `unavailable`；端点和路由继续工作。

## 配置参考

一般只需在设置页填写。设置由 DSH 的 `configEditor` 写入当前 profile 的插件配置；下面是新密码格式的规范化示例，地址来自 RFC 5737 文档网段，用户名、路径与密文均为示意：

```json
{
  "version": 1,
  "heartbeatMs": 2000,
  "probeTimeoutMs": 8000,
  "failureLimit": 1,
  "retryMs": 2000,
  "initialTimeoutMs": 90000,
  "reconnectTimeoutMs": 30000,
  "registrationWaitMs": 15000,
  "servers": [
    {
      "id": "my-server",
      "username": "alice",
      "password": "dpapi:v1:…",
      "endpoints": [
        { "id": "lan", "address": "192.0.2.10" },
        { "id": "wan", "address": "198.51.100.20" }
      ]
    }
  ]
}
```

`password` 字段在磁盘上只会是 `dpapi:v1:` 开头的 Windows DPAPI 密文，请勿手工填写或复制到其他用户/机器。设置页和 `GET /ssh-pure/status` 只返回脱敏配置：每台服务器显示 `username`、`passwordSet`、`legacy`，每个端点显示 `id`、`address`、`label`，绝不返回明文或密文。

| 顶层字段 | 默认值 | 含义 |
|---|---:|---|
| `version` | `1` | 配置结构版本，目前只接受 `1`。 |
| `heartbeatMs` | `2000` | 已连接端点的探测间隔（毫秒）。 |
| `probeTimeoutMs` | `8000` | 一次心跳探测的超时。 |
| `failureLimit` | `1` | 连续失败多少次后判定为断开。默认一次失败即快速失败。 |
| `retryMs` | `2000` | 失败后到下一次尝试的等待。 |
| `initialTimeoutMs` | `90000` | 插件启动后首次连接/注册的总超时。 |
| `reconnectTimeoutMs` | `30000` | 重连尝试的超时。 |
| `registrationWaitMs` | `15000` | 等待官方执行宿主完成注册的时限。 |
| `servers` | `[]` | 服务器数组。空数组表示禁用全部 `ssh_pure` 远程路由，本地会话照常运行。 |

| 服务器字段 | 含义 |
|---|---|
| `id` | 稳定标识，小写字母/数字开头，可含 `_`、`-`，最长 48 字符。与 `endpoint.id` 共同生成 handle：`ssh-pure:<serverId>:<endpointId>`。 |
| `username` | SSH 登录用户名，同一服务器的所有 IP 共用。 |
| `password` | 该账号密码的 Windows DPAPI 密文（`dpapi:v1:`）。只在当前 Windows 用户下可解密。 |
| `endpoints` | 1–64 个 IP 地址。每项有 `id` 与 `address`；`address` 必须是 IPv4 或 IPv6 字面地址。新格式没有 `name`、`defaultCwd`、`hostKey`、`node`、`target` 或 `label` 字段。 |

- 设置页保存密码时，非空密码先加密再交给 `configEditor`；若输入为空且此前已保存密码（`passwordSet: true`），则保留原来的密文。删除一台服务器或一个 IP 并重载后，会清理对应端点不再使用的 `.dpapi` 密文和旧版 `.cmd` 启动器。
- 新增/编辑服务器和 IP 时会生成随机稳定 ID。修改已保存端点的 ID 等价于新建一条 handle，旧绑定会变成 `stale`，需要重新选择。
- 保存时会做完整校验。表单或接口的非法输入会返回错误，不会把无效配置带入运行态。保存设置后插件重新加载，现有会话绑定的 handle 和已保存的项目路径仍在会话事件里。
- **旧格式仍可加载**：`name`、`defaultCwd`、`hostKey`、`node`、`endpoints[].label/target/address` 形式的旧配置继续按原方式运行，状态里标为 `legacy: true`。在设置页保存旧配置前，需要给每台机器补填用户名和密码；服务器 id、IP 与 endpoint id 保持不变，因此已有绑定和 handle 不会失效。迁移会去掉旧默认目录，但会话已经记住的路径仍保留；需要固定目录时用「修改目录」或工作区右键路径。

### 密码保存、SSH 认证与主机指纹

- 密码从同一来源的本地 DSH Web 页面提交到本机 `POST /ssh-pure/config`，经 Windows `ProtectedData.Protect(..., CurrentUser)` 加密后才写入 DSH 配置。明文不写入 profile、状态接口、响应或日志。加密绑定当前 Windows 用户；换用户或换机器无法解密，需要重新输入。
- 每个密码端点在 `$DSH_HOME/ssh-pure/credential-helper` 下有一个 DPAPI 密文文件；同目录共享由系统 `csc.exe` 生成的原生 `ssh-pure-ssh-wrapper-v2.exe`（带同名的 `.cs` 源码）和 `ssh-pure-askpass-v1.exe`。askpass 用 `SSH_ASKPASS` 把解密后的密码只交给本地 `ssh` 进程，不把密码放入命令行参数。
- 官方 `dsh-exec-host-ssh` 默认固定 `BatchMode=yes`，所以密码端点通过官方支持的 `ssh` 命令前缀接入包装器：只把该选项改为 `BatchMode=no` 并设置 `SSH_ASKPASS`。包装器直接按 Windows argv 规则把参数交给 `ssh`，不经 `cmd.exe`；用一个线程持续转发标准输入、另外两个线程实时转发标准输出和标准错误，因此多行探测、标准输入交互和长驻远端进程都能工作。实际 SSH、远端 Node 与 DSH daemon 仍由官方 provider 管理，不修改 DSH 安装文件。
- 新格式不再提供 `hostKey` 字段。首次连接未知主机时，watchdog 会把主机公钥指纹写入宿主日志并确认（TOFU），官方 provider 随即将它记入其 `known_hosts`。请核对日志里的指纹。若要固定指纹而非首次自动信任，可使用仍兼容的旧格式 `hostKey`。
- 远端 `sshd` 必须允许该用户用密码认证（例如 `PasswordAuthentication yes`）；密码只能用于 SSH 登录，插件不保存 sudo 密码，也不替你修改远端 sshd 配置。

### 工作区绑定、目录浏览与远程工作区

- **持久化位置**：选择远端并成功设置 cwd 后，若会话属于一个工作区，`ssh_pure` 在 DSH `storageDomain` 的 `ssh_pure_workspaces` 中以工作区 id 为键保存 `serverId`、`endpointId`、`cwd`、`boundAt`、`updatedAt` 与 `claimedSessionIds`。不保存文件内容，不写入远端项目。`bindingReady` / `bindingError` 与 `workspaceBindings` 可在状态接口查看。
- **自动重连/应用的条件**：只处理该工作区里「当前没有显式宿主选择」且 `claimedSessionIds` 包含其 id，或会话创建时间不早于 `boundAt` 的会话。仍在端点 `connecting` / `disconnected` 时保留为待应用并阻止请求；同一端点恢复 `connected` 后 watchdog 自动重新应用记录中的 cwd。已在绑定前存在、未被选中的旧会话不会被改动。显式选择其他端点或切回本地优先，自动逻辑不会覆盖。
- **解除绑定**：在标题旁切回「本地」会移除该工作区的 ssh_pure 绑定；之后新会话恢复本地默认。仅仅端点断线或插件重载不会删除绑定。远端路径不可用时该会话保持阻止而不是回退到本地，可在恢复连接后修改目录或改选其他端点。
- **修改目录**：本地会话的「修改目录」调用 DSH 官方 `directory.browser` 组合插槽，由 DSH 选择适用的后端子流程（0.3.0-rc.4 的 Windows 本地宿主使用系统原生目录选择器），选定后提交给 `POST /ssh-pure/local-directory`，由 `workingDirectory.set` 校验并修改当前会话。SSH 会话继续使用 `ssh_pure` 自己的 `directory.browser.dialog`，既可在里面浏览并选择远端目录，也可直接输入路径；列表经所选官方执行宿主在远端读取，只列目录（按名称排序，最多 500 项，超出标记 `truncated`），返回规范化 `path`、面包屑 `crumbs`、`entries` 与 `home`。它没有读取文件内容或将目录镜像到本地；远程输入的路径必须是绝对 POSIX 路径，列目录只用于选择，实际选择由 `toolExecHosts.set` 校验。
- **工作区右键「修改路径」**：菜单项只出现在已有 ssh_pure 远程绑定的工作区。弹窗带入当前绑定的 cwd；可直接输入绝对 POSIX 路径，也可点「浏览」复用远端的 `directory.browser.dialog`。保存时 `POST /ssh-pure/workspace-directory` 经已连接端点的官方执行宿主确认目录存在，然后把工作区绑定和当前使用同一端点的会话一起切到规范化后的路径（保留会话 id），返回 `updatedSessionIds`、`skippedSessionIds`、`missingSessionIds`。显式选择其他端点的会话会被跳过，不会被自动改回。校验失败不改状态；更新多个会话中途失败时会回滚已改的会话。DSH 的 `Workspace.path` 是本地锚点且有不可重写约束，这里修改的是 ssh_pure 保存的远端工作路径，不会移动锚点、复制文件或在远端创建目录。
- **新建远程工作区**：新工作区的 `directoryFlow` 先提供本地/SSH 选择；选 SSH 后可从任何已连接端点浏览并选定现有目录。创建时为该工作区在 `$DSH_HOME/ssh-pure/workspaces/<uuid>` 建一个空的本地锚点（只供 DSH 工作区注册表识别），然后写入工作区记录与上述绑定。相同的 endpoint + cwd 重复创建会返回既有工作区。文件操作和命令仍由执行宿主在远端执行。

### 目录如何选取

调用 `POST /ssh-pure/select` 或从标题旁切换端点时，在不显式传入 `cwd` 的情况下，顺序是：

1. **当前选择**：若当前已在这台服务器的某个端点上，保留当前 cwd（同服务器切换地址时最常见）。
2. **工作区记忆**：若当前工作区已有该服务器的绑定待应用，采用绑定里的 cwd。
3. **会话记忆**：从该会话的 `workspace-root/change` 事件中，找到最近一次属于该服务器的合法绝对路径。这一步只读会话事件。
4. **远端 home**：使用该端点探测到的 home。新格式没有服务器默认工作目录；旧格式的 `defaultCwd` 仍优先于 home。
5. 若推断的目录已不存在，宿主会拒绝该选择，随后插件尝试旧格式默认目录/远端 home 作为后备；仍失败则返回错误，原选择不变，可在标题旁输入存在的目录。

`POST /ssh-pure/select` 提交的 `cwd` 是显式的第 0 优先级，必须不以空白开头、以 `/` 开头、无控制字符、长度不超过 4096；实际路径存在性与「是否为目录」由官方 `toolExecHosts.set` 在远端验证。本地目录修改则只对当前未绑定远端宿主的会话可用，由 DSH 的 `workingDirectory.set` 校验后更新该会话的本地工作目录。此插件**不读取**第三方旧插件的镜像元数据、本地镜像文件或本地项目内容来猜测远程路径。文件内容、命令和其他受执行宿主路由的工具操作都在所选的远端官方 SSH 宿主上执行。

## 状态接口与排查

以下路由注册在 DSH 的同一个 Web 服务上，主要供插件 UI 自己轮询/保存，不建议当作稳定的第三方 API；它们没有独立的鉴权，**不要把 DSH Web 服务暴露给不可信网络**。所有 POST 都会校验同源 JSON，正文上限约 256 KiB。

| 路由 | 用途 |
|---|---|
| `GET /ssh-pure/status` | 返回 `ok`、`plugin`、`version`、`config`（脱敏后的配置，不含密码或密文）、`configError`、`endpoints`、`sessions`、`blockedSteps`、`contextTools`、`remoteBash`，以及 `bindingReady`、`bindingError`、`workspaceBindings`（工作区 id、标题/锚点路径、`handle`、`cwd`、`claimedSessionIds`、`phase`/`connected` 等）。`endpoints` 含 `handle`、`phase`（`connecting` / `connected` / `disconnected`）、`retrying`（当前是否正在尝试连接）、`address`、`lastAttemptAt`、`lastProbeAt`、`lastOkAt`、`lastError`、`remoteHome`、`consecutiveFailures` 等。`sessions` 列出选择 `ssh-pure:...`（或旧内部 handle）的会话及等待自动绑定的会话：`handle`、`cwd`、`blocked`、`reason`、`phase`、`address`；待应用的 `workspaceBinding` 为 `true` 并带 `workspaceId`、`autoError`。 |
| `POST /ssh-pure/config` | 请求体 `{ "config": { ... } }`（也接受直接配置对象）。请求中新填的非空 `password` 会先用 DPAPI 加密再交给 `configEditor.edit` 规范化并保存到当前 profile，成功后重载插件；空密码且 `passwordSet: true` 表示保持原密码。错误以 JSON 返回。 |
| `POST /ssh-pure/retry` | 可选请求体 `{ "handle": "ssh-pure:<serverId>:<endpointId>" }`；空对象重试所有未连接的端点。立即唤醒相应 watchdog；若该端点已有进行中的探测，则只安排在它结束后立即再试。返回 `{ ok, scheduled, skipped }`。已连接的端点跳过，provider 注册失败的单端点请求返回 409；不改变任何会话的选择、绑定或消息守卫，也不代替自动重连。 |
| `POST /ssh-pure/select` | 请求体 `{ "sessionId": "...", "endpoint": "<handle>" | null, "cwd": "/abs/path" }`。`endpoint: null` 切回本地并解除该工作区绑定；远程 handle 必须存在且 `connected`。返回实际 `selection`、`cwdSource`（`requested`、`current`、`workspace`、`remembered`、`default` 或 `default-fallback`）、`workspaceBinding` 与 `bindingWarning`。 |
| `POST /ssh-pure/workspace-directory` | 请求体 `{ "workspaceId": "...", "path": "/abs/path" }`。仅用于已有 ssh_pure 绑定的远程工作区；要求绑定端点已连接，且目标路径是存在的绝对 POSIX 目录。成功后更新绑定的 cwd，并把当前选择同一端点的会话及符合资格的待绑定会话切到新目录；返回 `workspaceId`、`path`、`previousPath`、`updatedSessionIds`、`skippedSessionIds`、`missingSessionIds`、`binding`。校验失败、端点不可用或工作区未绑定会返回错误且保留旧路径。 |
| `POST /ssh-pure/local-directory` | 仅本地会话：请求体 `{ "sessionId": "...", "path": "C:/work/project" }`。要求会话存在、当前选择为本地且无待应用的远端绑定；通过当前 DSH 的 `workingDirectory.set` 校验并修改该会话的本地工作目录，返回规范化的 `cwd`。已绑定远端的会话返回 409，需先切回本地。 |
| `POST /ssh-pure/browse` | 请求体 `{ "endpoint": "<handle>", "path": "/abs/optional/path" }`；省略 path 时从探测到的远端 home 开始（旧格式可回退到默认目录）。要求端点已连接，路径为绝对 POSIX 路径。只读返回规范路径、面包屑和目录条目，详见上节「修改目录」。 |
| `POST /ssh-pure/workspaces/remote` | 请求体 `{ "endpoint": "<handle>", "cwd": "/existing/remote/dir", "title": "可选标题" }`。登记已存在的远端目录为 DSH 工作区并保存绑定；相同 endpoint + cwd 返回既有工作区。不会在远端创建目录。 |

排查时的建议顺序：看 `endpoints[].phase` 和 `lastError`（连接超时、密码认证失败、主机指纹或远端 Node 问题都会出现在这里）；看 `sessions` 里目标会话的 `blocked` / `reason`；新格式核对 IP、用户名、已保存的密码（`passwordSet`）以及远端 sshd 是否允许密码登录；旧格式再核对 `target`、SSH 密钥与 `hostKey`、`node`。若保存了无效配置，`configError` 会显示错误，运行态会回退到安全默认配置并清除所有远程端点。

## 兼容性说明

### DSH 运行时兼容边界

`ssh_pure` 只使用 DSH 0.3.x 的宿主服务与客户端服务（`execHosts`、`toolExecHosts`、`agents`、`sessions`、`tools`、`configEditor`，以及 client 的 slot/projection/locale/conversation block API）。它还在运行时加载当前 DSH 安装自带的官方 `@deepseek-ai/dsh-exec-host-ssh` 与 `@deepseek-ai/dsh-tool-bash`。它**不修改 DSH 安装文件**，也不内置或拷贝 DSH 的官方源代码。其自身主机端和 Web 客户端代码都在本仓库中。DSH 的这些内部 API 不是稳定的跨版本公开契约；`package.json` 将 `engines.dsh` 限定在 `>=0.3.0-rc.3 <0.4.0`，但同一小版本序列内升级后仍建议先回归验证。

`cordis.patch.yml` 只插入三个条目：`@deepseek-ai/dsh-exec-host`（`connectTimeoutMs: 85000`）、`@deepseek-ai/dsh-tool-exec-host`（`style: switch`、`allowHostSwitch: false`，模型没有换宿主工具）和 `ssh_pure`。SSH 协议与连接由 DSH 自带的官方 `dsh-exec-host-ssh` 提供；插件在运行时按配置为每个端点加载一个官方 provider 实例。新密码模式下，插件只通过官方 provider 的 `ssh` 前缀提供 `SSH_ASKPASS` 包装器并处理首次主机密钥确认；不重新实现 SSH 协议，也不负责配置远端服务器。

### 远程 bash 与本地 pwsh

DSH 的 `pwsh` 是本地专用工具；在 SSH 会话里直接调用时会被 DSH 以「只在本地运行」拒绝。`ssh_pure` 不修改这个定义，也不把 PowerShell 命令转发到 Linux 远端。

在没有同名 `bash` 工具、且 `shell`、`systemPrompt`、`shellEnv`、`workingDirectory` 服务存在时，`ssh_pure` 会在启动后动态加载当前 DSH 安装自带的官方 `@deepseek-ai/dsh-tool-bash`。它的工具声明为 `host: 'bound'`，因此绑定 SSH 的会话里 `bash` 由官方执行宿主在所选端点执行；命令、cwd、超时与沙箱策略走 DSH 原生链路，不是伪装成 `pwsh`，也不存在本地回退。`ssh_pure` 另外用自己的 `tools.guard` 拒绝未绑定宿主的本地 `bash` 调用，本地会话继续使用 `pwsh`；插件卸载时会解除 guard 并释放自己加载的子插件。

`GET /ssh-pure/status` 的 `remoteBash` 为 `{ "registered": true, "state": "ready", "error": null }` 表示加载成功。若已有同名工具、缺少所需服务或加载失败，则 `state` 为 `unavailable`（`error` 给出原因）：不覆盖现有工具，也不阻断端点路由。在已测试的 Windows DSH Desktop 0.3.0-rc.3 + Linux 端点真实会话中，远端 `bash` 在所选目录执行并返回远端 Linux 信息，远端 `workspace-write` 沙箱为 `remote: true`、`enforcement: full`；本地 `bash` 调用被拒绝。官方工具属于当前 DSH 安装，升级后若无法加载请先看 `remoteBash.error`。

### billion-context 上下文工具兼容

某些 `billion-context` 版本把上下文管理工具注册为没有 `host` 字段的 DSH `ToolDefinition`。DSH 把缺省宿主解释为「仅本地」，于是会话绑定 SSH 后，模型调用 `compress` 等工具会在路由层被 `HOST_UNSUPPORTED` 拒绝（提示该工具只在本地运行）。这不是 SSH 命令失败，而是工具没有声明自己可在远程宿主下调用。

这些上下文工具只通过当前会话 id 访问本机的 `billion-context` 代理，不使用 `exec.cwd`，也不读取或执行远程项目内容，因而在执行宿主路由语义上是「独立」的。`ssh_pure` 监听 `tools/change`：当出现下列六个未声明宿主、且 `execute` 含 `billion-context` 错误标记的工具时，会在内存里为它们及 DSH 派生的 `origin` 链补上 `host: 'independent'`：`compress`、`decompress`、`search_context`、`acp_status`、`acp_cache`、`acp_read_original_image`。已有 `host` 或根定义有 `resolveHost` 的工具一律不碰；插件卸载时恢复原属性。

可通过 `GET /ssh-pure/status` 的 `contextTools.independent` 与 `contextTools.missing` 检查是否全部识别。缺少某项时，优先确认你的 `billion-context` 版本仍注册这些工具；长期方案是由它自己声明 `host: 'independent'`。`ssh_pure` 不会为了让所有工具可远程执行而绕过 DSH 的宿主路由。

### V8 序列化头兼容层（实验性）

在实测的 Windows DSH Desktop 0.3.0-rc.3 上，Electron 44 内置 Node 的 V8 序列化版本头是 16，而远端标准 Node 24.22.3 的版本头是 15。官方 `dsh-exec-host-ssh` 的 IPC 会因这个单字节差异报错：`Unable to deserialize cloned data due to invalid or unsupported version`。

`ssh_pure` 在加载官方 provider 前安装一个引用计数的 `node:v8` 窄兼容层：包装 `serialize`/`deserialize` 并同步 ESM 绑定；序列化时只把版本头字节改成远端接受的版本，反序列化失败时用另一版本头重试。它不改变应用对象，不重写 DSH，只处理这个 version header 差异；插件卸载时在安全的前提下恢复原函数，多个 reload 之间引用计数。两端 header 本来就一致时不会改变有效载荷。

这仍然是对 DSH/Electron 当前行为敏感的兼容措施。升级 DSH、Electron 或远端 Node 后，如果问题复现，请先检查 `GET /ssh-pure/status` 的 `lastError`，并尽量把两端运行时对齐到已测试的组合。它不是通用的 V8 协议层。

### 已知限制

- 目前没有自动化端到端测试套件，只有语法检查、VM 逻辑冒烟与真实环境手工验证；欢迎提交可复现的问题和测试。
- 侧栏 SSH 文件夹图标依赖当前 DSH Web 侧的列表 DOM 结构；DSH 改版后最坏情况只是图标不显示，不影响会话绑定、路径、选择器或宿主守卫。
- 端点故障时不会自动切到另一个地址或本地；这是为了避免在无感知的情况下改变执行位置和数据边界。
- 未声明宿主路由的本地专用工具仍由 DSH 拒绝在远程会话调用（例如 `pwsh`）。`ssh_pure` 只为上述六个 `billion-context` 上下文工具补宿主声明，并以官方 `dsh-tool-bash` 提供真正可路由的 `bash`；不会把其他工具伪造成可远程执行，也不绕过 DSH 的路由判断。工具/模型预设是否可远程执行仍取决于它们自己的声明。
- DSH 的本地 `Workspace.path` 锚点不可重写；工作区右键「修改路径」只修改 ssh_pure 绑定的远端 cwd 及相关会话的选择，不会移动或重命名本地锚点。未绑定 ssh_pure 的普通本地工作区不显示该菜单。
- 2.8.0 的密码加密只在本地 Windows DSH 上实现（DPAPI）。密码不会保存到 Linux 本地 DSH；旧版密钥配置在其他系统上能否运行未验证。

## 文件

| 路径 | 作用 |
|---|---|
| `index.js` | DSH 宿主插件：配置规范化与 DPAPI 密码保存、每端点官方 provider 与 watchdog、按会话守卫、V8 wire 兼容层、官方 bash 工具加载与本地调用守卫、工作区绑定持久化、远端浏览、工作区创建、本地目录修改、工作区路径更新、状态/配置/选择/工作区路径 HTTP 路由。 |
| `client.js` | Web 客户端：紧凑的设置 section（用户名、密码、多个 IP、逐端点/全部重试）、会话标题旁选择器与统一的本地/远程「修改目录」入口、工作区右键「修改路径」弹窗与目录浏览器、本地/远程新工作区目录流程、按会话阻塞提示、SSH 文件夹图标。 |
| `cordis.patch.yml` | DSH bundle 的 patch 入口，只挂载官方执行宿主栈和 `ssh_pure`。 |
| `package.json` | 插件清单、客户端注入声明、DSH engines 和入口导出。 |
| `locale/zh.json`、`locale/en.json` | 插件管理器的标题与简介。完整双语界面词典在 `client.js`。 |
| `icon.svg` | 插件图标。 |
| `CHANGELOG.md` | 详细变更、实现细节与验证记录。 |
| `LICENSE` | MIT 许可证。 |

## 许可证与声明

本项目以 [MIT License](LICENSE) 发布，版权所有 © 2026 ssh_pure contributors。

- `ssh_pure` 是非官方社区项目，与 DeepSeek 无隶属、合作或背书关系。DeepSeek、DeepSeek Harness、DSH 等名称仅用于说明对象；相关商标和官方软件的权利属于各自权利人。
- 本仓库不包含 DeepSeek 或其他第三方的源代码；运行时仅按要求动态使用当前 DSH 安装中已有的官方包。使用 DSH 及相关官方软件仍受其各自许可证约束。
- `ssh_pure` 是独立实现的远程执行插件：不包含其他远程插件的源代码，也不读取或依赖它们的私有元数据格式；会话目录记忆只依赖 DSH 自己的 `workspace-root/change` 会话事件与 `ssh_pure` 自身的配置。
