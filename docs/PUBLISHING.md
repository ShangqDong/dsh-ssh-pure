# GitHub 发布指引

这份清单记录了把 `ssh_pure` 发布到 GitHub 的步骤。命令里的 `<OWNER>` 换成你的 GitHub 用户名；`ssh_pure` 仓库名可按需改，但要同步所有 URL。所有示例地址和名字都是占位符。

```text
发布前：   ssh_pure 本地目录（含 package.json、README、LICENSE 等）
发布后：   https://github.com/<OWNER>/ssh_pure
```

## 1. 发布前检查

当前发布候选的版本号为 `2.3.1`（`package.json`、`index.js`、`CHANGELOG.md` 与 Git tag 应一致）。在项目目录中执行：

```bash
node --check index.js
node --check client.js
node -e "const p=require('./package.json'); console.log(p.name,p.version,p.license,p.engines.dsh)"
git --version
```

确认 `node -e` 输出 `ssh_pure 2.3.1 MIT >=0.3.0-rc.3 <0.4.0`。随仓库公开的应当只有下列 12 个文件（`.git` 除外）：

```text
.gitignore
CHANGELOG.md
LICENSE
README.md
client.js
cordis.patch.yml
docs/PUBLISHING.md
icon.svg
index.js
locale/en.json
locale/zh.json
package.json
```

然后人工确认：

- [ ] 你有权发布仓库里的全部代码、图标和文档，并接受以 `ssh_pure contributors` 作为 MIT 版权署名（要改署名，先同时改 `LICENSE` 与 `package.json` 的 `author`）。
- [ ] 公开文件没有真实主机名、SSH 别名、用户名、IP、主机指纹、远程 home/项目路径、token、cookie、日志、profile 配置或截图。README 与界面里的 `192.0.2.10` / `198.51.100.20` 是 RFC 5737 文档地址，`my-server` / `alice` 是占位符。
- [ ] 没有把旧第三方远程插件的源码、标识符或私有元数据文件/字段带入发布物；本候选已移除这些路径，修改后仍未引入。
- [ ] 只需发布 `ssh_pure` 目录；不要从 `ssh_pure` 的父目录（工作区）里 `git add .`。`.gitignore` 只用于防止日常误加，首轮发布仍请以 `git ls-files` 的清单为准。
- [ ] 本仓库没有自动化端到端测试。改动后除了上面的语法检查，至少在真实 DSH 中手工回归：插件加载、设置保存、选端点、改路径、断线只阻塞绑定会话。

若在首次 push 前发现某文件不该公开：修正文件，重新执行下面的 add/commit。还没有远端提交时，最简单的办法是删除 `.git` 后重来，而不是依赖追加一个「删除敏感文件」的 commit。

## 2. 创建本地 Git 仓库和首个提交

在 `ssh_pure` 项目目录内（不是它的父目录）执行。Git 全局配置可能为空，至少要设置本仓库的署名邮箱；建议用 GitHub 的 noreply 邮箱，避免暴露私人邮箱：

```bash
git init -b main
git config user.name "YOUR DISPLAY NAME"
git config user.email "YOUR_ID+YOUR_GITHUB_USERNAME@users.noreply.github.com"

git add .
git status --short
git ls-files
git diff --cached --stat
git commit -m "release: ssh_pure 2.3.1"
```

`git ls-files` 的输出应与上面的 12 个文件一致；`git diff --cached --stat` 不应出现 `.env`、`node_modules`、日志或其它目录。若还要给 `package.json` 加指向自己仓库的 `repository` / `homepage` 字段，现在改完再提交（这些字段是可选元数据，不影响 DSH 安装）。

## 3. 在 GitHub 建空仓库并 push

1. 登录 GitHub，打开 <https://github.com/new>。
2. Repository name 填 `ssh_pure`，Visibility 选 **Public**。
3. **不要**勾选 Add a README、.gitignore 或 license：本地已经有，勾选会制造无关的初始提交和冲突。
4. 点击 Create repository。复制 HTTPS 地址 `https://github.com/<OWNER>/ssh_pure.git`。
5. 回到原终端：

```bash
git remote add origin https://github.com/<OWNER>/ssh_pure.git
git push -u origin main
```

Git Credential Manager 通常会弹出浏览器让你授权 GitHub；也可以用已配置的 SSH remote（`git@github.com:<OWNER>/ssh_pure.git`）或 `gh auth login`。不要把他人的 token 或私钥写进命令、文件、README 或 issue。若 `origin` 已存在，改用 `git remote set-url origin <URL>`。

成功后检查：

```bash
git remote -v
git status --short
git log --oneline -1
```

在无登录的浏览器窗口打开仓库，确认 README 正常渲染、显示 **MIT license**、文件列表与 `git ls-files` 相同。可点仓库右上角 About 齿轮，把 `package.json` 的 description 作为简介，并添加 topics：`dsh`、`dsh-plugin`、`ssh`、`remote-development`、`vibecoding`。

## 4. 创建 v2.3.1 Release（可选但推荐）

```bash
git tag -a v2.3.1 -m "ssh_pure 2.3.1"
git push origin v2.3.1
```

然后到 GitHub 仓库的 **Releases → Draft a new release**，选择 tag `v2.3.1`，标题填 `ssh_pure 2.3.1`，把 [CHANGELOG](../CHANGELOG.md) 的 2.3.1 段作为发布说明，发布即可。GitHub 会自动为 tag 生成源码压缩包；不需要上传 `node_modules` 或本地构建物。只有需要二进制附件时才手工上传单文件产物。

## 5. 发布后验收安装

发布后的正常用户流程是：

1. 在干净的测试目录 `git clone https://github.com/<OWNER>/ssh_pure.git`，跑 `node --check index.js`、`node --check client.js`。
2. 在一个可回滚的 DSH 测试 profile 中，通过插件页的添加第三方插件安装：可以填刚克隆目录的绝对路径（本轮已经验证的流程），也可以填 `https://github.com/<OWNER>/ssh_pure` 的 Git 地址（DSH 插件对话框支持 Git 地址；此形式需在公开后实际安装一次确认）。
3. 安装后确认 `ssh_pure` 处于启用状态，刷新 DSH Web UI，打开 **设置 → SSH Pure**。新安装应是空 `servers: []`，不会自动连接任何人。
4. 添加一台可丢弃的测试服务器，保存后看端点从 `connecting` 到 `connected`；在测试会话的标题旁切换端点、修改项目路径；最后断开一个测试端点，确认只有绑定它的会话被 cancel / block，本地会话和其他端点仍可发送。
5. 若需要无痕验收，记得先备份 `DSH_PROFILE_DIR` 对应 profile，不把真实配置、日志或截图发到 issue。不要把 `GET /ssh-pure/status` 的原始 JSON（包含你的配置/地址）原样贴到公开 issue。

DSH 的插件文档说明：通过 Git 安装的 bundle，只有锁定完整 40 位 commit 的安装才被识别为可更新。用分支或标签地址安装之后，发新版时按 DSH 界面重新安装／按它的提示更新，或使用固定到 release commit 的地址。用本地 clone 方式安装时，`git pull` 后在 DSH 保存设置或刷新即可触发重载；如果界面没有出现，按 `Ctrl+R` 刷新 Web 页面。具体更新行为以你当前 DSH 版本的插件管理文档为准。

## 6. 后续版本

1. 同步修改：`package.json` 的 `version` → `index.js` 的 `VERSION` → `CHANGELOG.md` 的新段 → README 的兼容性说明。`engines.dsh` 范围只在验证后调整。
2. 回归 `node --check` + 真实 DSH 安装/设置/切换/断线测试。涉及 DSH 内部 API 或 `node:v8` 兼容层的升级要单独验证；不要把支持范围写成未实际测试的版本。
3. 提交后打新的注解 tag 并推送，例如 `git tag -a v2.3.1 -m "ssh_pure 2.3.1"`、`git push origin v2.3.1`，在 Releases 新建该 tag 的 release。
4. 已经公开的提交不要用 force push 重写；敏感信息一旦进入公开历史，要先撤下并轮换相应凭据，而不能只删除当前文件。

## 7. 许可证与独立性复核要点

- `LICENSE` 是 MIT 全文，`package.json` 的 `license` 为 `MIT`，`author` 为 `ssh_pure contributors`；GitHub 通常会据此识别许可证。
- README 明确标注 **Vibe Coding / vibecoding** 来源、非官方身份和安全审计限制；不要删掉这些声明来夸大成熟度。
- 版权清理的底线不是简单改名字：不要恢复旧第三方插件的源代码、私有文件名、元数据字段、目录猜测回退或引用其文档。当前实现的目录记忆只依赖本会话的 `workspace-root/change` 事件与 `ssh_pure` 配置，路径存在性由 DSH 官方 `toolExecHosts.set` 验证。
- 若以后引入其他来源的代码或图标，先确认许可证兼容性并在 `CHANGELOG` 与源码中保留必要署名；当前仓库的代码、图标和文档均随本项目 MIT 许可证发布。
