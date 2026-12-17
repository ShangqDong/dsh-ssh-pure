# Changelog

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
