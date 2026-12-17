# ssh_pure

**在 DeepSeek Harness（DSH）里按会话选择 SSH 执行端点。**

## 修改过程

本节按时间倒序记录每次已经落地的修改。后续每次修改都在最上方追加一条，写清改了什么、为什么改、涉及哪些文件、验证了什么，并同步版本号和 [CHANGELOG](CHANGELOG.md)；未验证的内容不要写成已验证。

| 版本与日期 | 相对上一版的修改核心 |
|---|---|
| **2.4.0** · 2026-12-17 | **远程 bash，以及 README 与仓库布局整理**：DSH 的 `pwsh` 仍是本地专用工具。`ssh_pure` 在没有同名工具时动态加载当前 DSH 自带的官方 `@deepseek-ai/dsh-tool-bash`；其 `bash` 定义标记 `host: 'bound'`，由官方执行宿主在所选端点运行，并用 `tools.guard` 拒绝本地会话调用 `bash`（本地继续使用 `pwsh`），卸载时清理。`GET /ssh-pure/status` 新增 `remoteBash`。用真实 DSH 远程会话验证了远端 bash、cwd 与远端 `workspace-write` 沙箱，本地 bash 调用被拒绝。同步修改 `index.js`、`package.json`、`README.md`、`CHANGELOG.md`；把「修改过程」移到 README 开头，将维护者发布指引移出插件仓库，并清理工作根的重复副本。 |
| **2.3.1** · 2026-12-17（在已上传 GitHub 的 2.3.0 之后） | **远程会话的上下文管理**：`billion-context` 的六个上下文工具缺少 DSH 宿主声明，远程会话调用 `compress` 等会被 `HOST_UNSUPPORTED` 拒绝并反复重试。`index.js` 通过 `tools/change` 为带 `billion-context` 代理标记的定义（包括 DSH 的 `origin` 包装链）补上内存态 `host: 'independent'`，卸载时恢复；`GET /ssh-pure/status` 新增 `contextTools.independent` / `contextTools.missing`。同步修改 `package.json`、`README.md`、`CHANGELOG.md`。验证：语法检查和 VM mock 通过；真实 DSH 远程会话中调用 `compress` 成功压缩历史，随后切回本地。 |
| **2.3.0** · 2026-12-17（首次上传 GitHub） | **首次公开版本**：重写公开 README、补充 Vibe Coding 与 MIT 声明、新增 CHANGELOG 和发布指引；清理个人默认配置、旧插件私有元数据回退逻辑和第三方命名引用。公开包汇总了 2.0–2.2 的能力，新安装默认 `servers: []`。 |
| **2.2.0** | **项目级远程路径**：新增每个会话独立的远程工作目录记忆，支持在会话标题旁查看并「修改路径」；同一服务器切换端点时保留当前 cwd，切回本地后再选该服务器会恢复该会话最近使用的远程目录。没有合法记录时回退到服务器默认目录，再回退到远端 home。 |
| **2.1.0** | **客户端加载与 SSH 标识**：修复 Web 客户端工厂缺少 `require` 形参导致的 `require is not defined`，恢复设置和标题控件；侧栏中包含 `ssh_pure` 远程会话的工作区分组增加带 SSH 字样的文件夹图标（纯展示）。 |
| **2.0.0** | **按会话显式 SSH 重写**：修复初版会接管全部会话的问题；新增设置页、按会话在标题旁选择服务器端点并显示地址/路径、多地址同会话切换、端点独立心跳，以及只中断并阻止绑定到故障端点会话的宿主守卫。加入官方 `dsh-exec-host-ssh` provider 和 V8 序列化头兼容层；不再自动把本地或其他健康会话路由到远程。 |

`ssh_pure` 是一个 DSH 0.3.x 社区插件。会话默认在本地运行；只有你在会话标题旁明确选择的会话，才交给对应的 SSH 端点执行。一个服务器可以配置多个可连接地址，切换地址时仍是同一个会话；某个地址断开时，只中断并阻止绑定到它的会话，不影响本地或其他健康端点上的会话。

> [!IMPORTANT]
> **这是一个 Vibe Coding / vibecoding 项目。** 代码、界面与文档由 AI 编程助手在真实使用反馈中反复生成、修改并验证，属于对话式编程的产物。它**不是 DeepSeek 官方项目**，没有得到 DeepSeek 的认可或背书，也没有经过正式的安全审计。用于生产或敏感环境前，请自行审查代码和 DSH 的权限边界，并先做隔离验证。项目按「现状」提供，不附带任何担保，详见 [许可证](#许可证与声明)。

**English overview:** ssh_pure is a vibe-coded, community-maintained plugin for DeepSeek Harness 0.3.x. Sessions stay local unless you explicitly bind them to a configured SSH endpoint. The session header shows and edits the endpoint and its remote project directory; one server may expose multiple switchable endpoints without changing the session; an unavailable endpoint interrupts only the sessions bound to it. Not affiliated with or endorsed by DeepSeek. MIT licensed.

## 功能

| 能力 | 行为 |
|---|---|
| 默认本地，显式绑定 | 安装后不会自动把现有或新会话改成远程。只有你从标题旁的下拉框选择远程端点，或通过选择 API 明确指定，会话才会走该路由。 |
| 同一会话切换多个地址 | 一个「服务器」可以配置多个「端点」（同一台机器在不同网络中的 SSH 地址）。切换端点不会新建或替换会话；会话 id 保持不变。同一服务器的端点间切换保留当前远程 cwd。 |
| 标题旁显示端点与路径 | 会话标题旁显示执行宿主选择器和当前远程项目目录；选项包含配置的地址（IP / 地址仅用于展示，真正的 SSH 目标由 `target` 决定）。 |
| 原地修改项目目录 | 远程会话标题旁有「修改路径」。输入以 `/` 开头的绝对 POSIX 路径并保存；由官方执行宿主确认目录真实存在且为目录。它只影响当前会话，不会修改本地路径或其他会话。 |
| 记住项目路径 | 选过的路径保存在会话的 `workspace-root/change` 事件里。同服务器切换、切回本地再选远程、或 DSH 重启后，会优先恢复该会话在这个服务器上最近使用的目录。 |
| 设置页面 | DSH 设置 → **SSH Pure**。可编辑服务器、端点、默认目录、主机公钥指纹、远端 Node 路径和心跳/超时参数；保存后插件自动重载。 |
| 端点级心跳与故障隔离 | 每个端点独立探测。心跳失败达到阈值后，只取消绑定到该端点的 agent、清空其 inbox，并在宿主端拒绝它的新消息；界面同时显示该会话的阻塞原因。本地和其他宿主/端点不受影响。 |
| 远程会话的上下文管理 | 为 `billion-context` 的六个上下文工具补齐宿主无关声明，使远程会话里也能调用 `compress` 等上下文工具。它们用当前会话 id 访问本机代理，不是在本地执行远程项目的工具。 |
| 远程 bash | 没有同名工具时动态加载当前 DSH 自带的官方 `dsh-tool-bash`。`bash` 声明 `host: 'bound'`，经所选 SSH 端点的官方执行宿主运行；本地会话调用它会被明确拒绝，请继续用本地 `pwsh`。 |
| 清晰的恢复路径 | 端点断线期间，把该死会话的下拉框切回「本地」或另一个已连接的端点即可继续；端点重新连上后，保留原绑定的会话也自动恢复可用。插件不会自动重选路由。 |
| SSH 工作区标识 | 侧栏中，包含 `ssh_pure` 远程会话的工作区分组会显示带 `SSH` 字样的文件夹图标。它是纯展示增强，不参与路由。 |

### 故障时会发生什么

1. watchdog 按 `heartbeatMs` 为每个端点发探测；一次尝试超过对应超时即计为失败。默认 `failureLimit: 1`，即连续一次失败便判定端点断开。
2. 从 `connecting` 或 `connected` 进入 `disconnected` 时，只处理 `toolExecHosts.selectionOf(session).host === 该端点 handle` 的会话：调用 `agent.cancel`、清空 `agent.inbox`，由宿主 wrapper 和 `agent/pre-step` 拒绝之后的消息，并增加 `blockedSteps`。
3. 客户端约每秒读取一次状态，在该会话的 `conversation.blocks` 写入当地语言的阻塞原因。断网导致的 UI 状态刷新失败不会新加 block；最终是否允许发送由宿主端守卫决定。
4. 不变量是「**绝不回退到本地执行**」：远程端点不可用时，该会话被阻止，而不是把文件读取或命令偷偷转到本地。其他宿主、其他端点和其他会话保持原样。
5. 端点重连成功后恢复 `connected`；原来的绑定仍然有效。删除配置里的端点或使用不存在的 `ssh-pure:...` handle 的会话会处于 `stale` 状态，需要重新选择端点或切回本地。

## 环境要求与已验证范围

| 项目 | 要求或实测范围 |
|---|---|
| DSH | 0.3.x。`package.json` 的 `engines.dsh` 为 `>=0.3.0-rc.3 <0.4.0`。实测环境是 Windows 上的 DSH Desktop 0.3.0-rc.3。 |
| 远端 | 可由非交互 SSH 访问的 Linux 主机，并按官方 `dsh-exec-host-ssh` 要求准备远端 Node。本轮实测为 Linux x86_64 + Node.js 24.22.3。 |
| 认证 | 建议使用 SSH 密钥或已配置的 SSH agent；`target` 可以是 `~/.ssh/config` 中的别名，也可以是 `user@host`。 |
| 本地依赖 | 没有构建步骤。`ssh_pure` 自身不带 npm 依赖；它运行时复用 DSH 安装里已有的官方 `@deepseek-ai/dsh-exec-host-ssh`、执行宿主和 UI 服务。 |

未逐一验证：其他 DSH 0.3.x 版本、macOS/Linux 上的本地 DSH、Windows SSH 远端、其他 CPU 架构或远端 Node 版本。DSH 0.4 不在当前兼容范围内。DSH 更新后内部接口可能变化，详见[兼容性说明](#兼容性说明)。

## 安装

### 方式 A：克隆到本地，再在 DSH 里安装目录（本轮验证的路径）

1. 把本仓库克隆到本地任意目录（路径中可以有空格，但建议用简单的本地路径）。
2. 打开 DSH 的 **插件 / Plugins** 页面，点击 **添加插件**；也可以展开它的箭头菜单，选择 **安装第三方插件**（不同版本文案可能略有差异）。
3. 在对话框中选择本地目录，填入克隆后的 `ssh_pure` 目录的**绝对路径**。DSH 会读取其中的 `package.json` 与 `cordis.patch.yml`。
4. 点击安装。若完成后出现 **立即启用**，点击它；否则在插件列表里确认 `ssh_pure` 已启用。
5. 如果页面还没出现新控件，按 `Ctrl+R` 刷新 DSH 的 Web 界面。然后进入 **设置 → SSH Pure**。

### 方式 B：在 DSH 的添加插件对话框里填写 Git 地址

DSH 的添加插件对话框支持 Git 地址。发布到 GitHub 后，也可以用它指向本仓库。这里沿用的是 DSH 对 Git 插件包的支持；本轮发布验证使用的是方式 A 的本地目录安装，未把「从 GitHub 地址直接安装」包含在同一轮实测里。如果所在 DSH 版本不支持该方式，请使用方式 A。

> 若插件没有出现在设置页，先确认插件页中的 `ssh_pure` 已启用，而不是仅「已安装」。安装、启用与卸载均应通过 DSH 的插件管理界面完成，无需手工修改 profile 文件。

## 快速上手

1. 打开 **设置 → SSH Pure**。默认配置没有服务器（`servers: []`），因此安装后不会连接或改写任何会话。
2. 点击 **添加服务器**：填写名称、默认远程工作目录，以及可选的 `hostKey` 和 `node`；在服务器下点击 **添加地址**，至少添加一个端点。`target` 是实际连接用的 SSH 别名或 `user@host`；`address` 只是显示在标题旁的 IP/地址，不用于连接。
3. 点击 **保存设置**。插件会重载，状态区从「连接中」变为「已连接」。首次注册官方执行宿主可能需要几秒到数十秒，受 `initialTimeoutMs` 和 `registrationWaitMs` 约束。
4. 打开或新建一个会话，它默认仍在本地执行。在会话标题旁的下拉框选择刚配置的端点。若端点尚未连接则不能选；连接成功后选择即可，**会话 id 不变**。
5. 标题旁会显示当前端点与远程工作目录。点击 **修改路径** 可填一个存在的绝对目录，例如 `/home/alice/project/foo`。保存只改变这个会话的远程项目目录。
6. 同一服务器的多个地址直接在下拉框间切换即可，当前项目目录会保留。切回本地时会话仍用原来的本地工作区；再次选该服务器时，会恢复该会话上次使用的项目目录（如果找不到可用目录，再尝试服务器默认目录）。推断出的目录失效时会退回默认目录，之后可手动修改。
7. 会话在远端时用 `bash` 执行 Linux 命令。该工具由插件加载的官方 `dsh-tool-bash` 提供，实际在所选 SSH 端点执行。`pwsh` 仍只用于本地；`ssh_pure` 不会把本地 `pwsh` 调用转发到远端。

如果启动时已有同名 `bash` 工具，或缺少它所需的 DSH 服务，插件不会覆盖现有工具，而会把 `remoteBash.state` 显示为 `unavailable`；端点和路由继续工作。

## 配置参考

设置由 DSH 的 `configEditor` 写进当前 profile 的插件配置。下面是完整规范化配置的示例；地址来自 RFC 5737 文档网段，主机名、路径和指纹均为虚构，**必须替换成自己的值**：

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
      "name": "My server",
      "defaultCwd": "/home/alice",
      "hostKey": "SHA256:REPLACE_WITH_YOUR_HOST_KEY_FINGERPRINT",
      "node": "/home/alice/.local/bin/node",
      "endpoints": [
        {
          "id": "lan",
          "label": "LAN",
          "target": "my-server-lan",
          "address": "192.0.2.10"
        },
        {
          "id": "wan",
          "label": "WAN",
          "target": "my-server-wan",
          "address": "198.51.100.20"
        }
      ]
    }
  ]
}
```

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
| `id` | 稳定标识，小写字母/数字开头，可含 `_`、`-`，最长 48 字符。新配置中它与 `endpoint.id` 共同生成 handle：`ssh-pure:<serverId>:<endpointId>`。 |
| `name` | 设置页和状态中的显示名称。 |
| `defaultCwd` | 必需，绝对 POSIX 路径。仅在当前和历史的项目目录都不可用时作为初始目录；不是所有会话固定到这里的强制值。 |
| `hostKey` | 可选。以 `SHA256:` 开头的固定主机公钥指纹，用于官方 SSH 执行宿主校验主机；不填则沿用 SSH/官方宿主的主机校验配置。 |
| `node` | 可选。远端 Node.js 的绝对路径。当非交互 SSH 的 `PATH` 里找不到符合官方版本要求的 Node 时填写。 |
| `endpoints` | 1–64 个端点。每个端点有 `id`、`label`、`target`、`address`。`target` 不可为空或以 `-` 开头；`address` 可填域名或 IP，仅供显示。 |

- 由界面添加服务器/端点时会生成稳定 ID；修改已保存端点的 ID 等价于创建一条新 handle，旧绑定会变成 `stale`，需要重新选择。
- 保存时会做完整校验。表单或接口的非法输入会返回错误，不会把无效配置带入运行态。保存设置后插件重新加载，现有会话绑定的 handle 和已保存的项目路径仍在会话事件里。
- 正文中的「端点 handle」对应当前运行配置的 `ssh-pure:<serverId>:<endpointId>`。

### 目录如何选取

调用 `POST /ssh-pure/select` 或从标题旁切换端点时，在不显式传入 `cwd` 的情况下，顺序是：

1. **当前选择**：若当前已在这台服务器的某个端点上，保留当前 cwd（同服务器切换地址时最常见）。
2. **会话记忆**：从该会话的 `workspace-root/change` 事件中，找到最近一次属于该服务器的合法绝对路径。这一步只读会话事件。
3. **服务器默认值**：`server.defaultCwd`；若它不可用，则尝试探测到的远端 home。
4. 若推断的目录已不存在，宿主会拒绝该选择，随后插件尝试以默认目录/远端 home 作为后备；仍失败则返回错误，原选择不变，可在标题旁显式填写存在的目录。

`修改路径` 提交的 `cwd` 是显式的第 0 优先级，必须不以空白开头、以 `/` 开头、无控制字符、长度不超过 4096；实际路径存在性与「是否为目录」由官方 `toolExecHosts.set` 在远端验证。此插件**不读取**第三方旧插件的镜像元数据、本地镜像文件或本地项目内容来猜测远程路径。文件内容、命令和其他受执行宿主路由的工具操作都在所选的远端官方 SSH 宿主上执行。

## 状态接口与排查

以下路由注册在 DSH 的同一个 Web 服务上，主要供插件 UI 自己轮询/保存，不建议当作稳定的第三方 API；它们没有独立的鉴权，**不要把 DSH Web 服务暴露给不可信网络**。所有 POST 都会校验同源 JSON，正文上限约 256 KiB。

| 路由 | 用途 |
|---|---|
| `GET /ssh-pure/status` | 返回 `ok`、`plugin`、`version`、`config`、`configError`、`endpoints`、`sessions`、`blockedSteps`、`contextTools`（六个上下文工具的宿主兼容状态）、`remoteBash`（官方 bash 工具的注册与错误状态）。`endpoints` 含 `handle`、`phase`（`connecting` / `connected` / `disconnected`）、`address`、`lastAttemptAt`、`lastProbeAt`、`lastOkAt`、`lastError`、`remoteHome`、`consecutiveFailures` 等。`sessions` 只列出选择 `ssh-pure:...`（或旧内部 handle）的已存在会话：`handle`、`cwd`、`blocked`、`reason`、`phase`、`address` 等。 |
| `POST /ssh-pure/config` | 请求体 `{ "config": { ... } }`（也接受直接配置对象）。经 `configEditor.edit` 规范化并保存到当前 profile，成功后重载插件；错误以 JSON 返回。 |
| `POST /ssh-pure/select` | 请求体 `{ "sessionId": "...", "endpoint": "<handle>" | null, "cwd": "/abs/path" }`。`endpoint: null` 切回本地；远程 handle 必须存在且 `connected`。返回实际 `selection` 及 `cwdSource`（`requested`、`current`、`remembered`、`default` 或 `default-fallback`）。 |

排查时的建议顺序：看 `endpoints[].phase` 和 `lastError`（首次拉取连接失败、SSH 认证、主机指纹或远端 Node 问题都会出现在这里）；看 `sessions` 里目标会话的 `blocked` / `reason`；再确认设置的 `target`、SSH 密钥与 `known_hosts`、`hostKey`、`node`。若保存了无效配置，`configError` 会显示错误，运行态会回退到安全默认配置并清除所有远程端点。

## 兼容性说明

### DSH 运行时兼容边界

`ssh_pure` 只使用 DSH 0.3.x 的宿主服务与客户端服务（`execHosts`、`toolExecHosts`、`agents`、`sessions`、`tools`、`configEditor`，以及 client 的 slot/projection/locale/conversation block API）。它还在运行时加载当前 DSH 安装自带的官方 `@deepseek-ai/dsh-exec-host-ssh` 与 `@deepseek-ai/dsh-tool-bash`。它**不修改 DSH 安装文件**，也不内置或拷贝 DSH 的官方源代码。其自身主机端和 Web 客户端代码都在本仓库中。DSH 的这些内部 API 不是稳定的跨版本公开契约；`package.json` 将 `engines.dsh` 限定在 `>=0.3.0-rc.3 <0.4.0`，但同一小版本序列内升级后仍建议先回归验证。

`cordis.patch.yml` 只插入三个条目：`@deepseek-ai/dsh-exec-host`（`connectTimeoutMs: 85000`）、`@deepseek-ai/dsh-tool-exec-host`（`style: switch`、`allowHostSwitch: false`，模型没有换宿主工具）和 `ssh_pure`。SSH 协议本身由 DSH 自带的官方 `dsh-exec-host-ssh` 提供；插件在运行时按配置为每个端点加载一个官方 provider 实例。SSH 登录、远端执行、远端文件访问都不由 `ssh_pure` 重新实现。它也不负责管理你的 SSH 服务器、密钥或 known_hosts。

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

## 文件

| 路径 | 作用 |
|---|---|
| `index.js` | DSH 宿主插件：配置规范化、每端点官方 provider 与 watchdog、按会话守卫、V8 wire 兼容层、官方 bash 工具加载与本地调用守卫、状态/配置/选择 HTTP 路由。 |
| `client.js` | Web 客户端：设置 section、会话标题旁选择器/修改路径、按会话阻塞提示、SSH 文件夹图标。 |
| `cordis.patch.yml` | DSH bundle 的 patch 入口，只挂载官方执行宿主栈和 `ssh_pure`。 |
| `package.json` | 插件清单、客户端注入声明、DSH engines 和入口导出。 |
| `locale/zh.json`、`locale/en.json` | 插件管理器的标题与简介。完整双语界面词典在 `client.js`。 |
| `icon.svg` | 插件图标。 |
| `CHANGELOG.md` | 版本记录。 |
| `LICENSE` | MIT 许可证。 |

## 许可证与声明

本项目以 [MIT License](LICENSE) 发布，版权所有 © 2026 ssh_pure contributors。

- `ssh_pure` 是非官方社区项目，与 DeepSeek 无隶属、合作或背书关系。DeepSeek、DeepSeek Harness、DSH 等名称仅用于说明对象；相关商标和官方软件的权利属于各自权利人。
- 本仓库不包含 DeepSeek 或其他第三方的源代码；运行时仅按要求动态使用当前 DSH 安装中已有的官方包。使用 DSH 及相关官方软件仍受其各自许可证约束。
- `ssh_pure` 是独立实现的远程执行插件：不包含其他远程插件的源代码，也不读取或依赖它们的私有元数据格式；会话目录记忆只依赖 DSH 自己的 `workspace-root/change` 会话事件与 `ssh_pure` 自身的配置。
