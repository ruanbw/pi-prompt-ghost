# pi-prompt-ghost 发版流程

> 适用仓库：<https://github.com/ruanbw/pi-prompt-ghost>
> npm 包：<https://www.npmjs.com/package/pi-prompt-ghost>
> 默认分支：`master`；提交规范见根目录 `AGENTS.md`。

本扩展没有构建步骤：`package.json` 的 `pi.extensions` 直接指向 `./src/index.ts`，Pi 运行时加载 TypeScript 源码。发布产物就是 npm tarball（`files` 字段声明的内容），因此发版的核心是：版本号、更新日志、标签、CI、npm 发布、GitHub Release。

---

## 0. 发版前准备

### 环境

- Node.js ≥ 22.19（`package.json` 的 `engines.node`，CI 使用 Node 22）
- npm 已登录：`npm whoami` 返回 `ruanbw`
- GitHub CLI 已登录：`gh auth status`
- 工作区干净、位于 `master`，且与远端同步：

```bash
cd ~/projects/pi-prompt-ghost
git checkout master
git pull --ff-only origin master
git status --short
```

### 发布前检查

```bash
npm ci
npm run typecheck
npm test
```

CI（`.github/workflows/ci.yml`）在 `master` push 和 PR 上执行同样的检查：

1. `npm ci`
2. `npm audit --omit=dev --audit-level=moderate`（只审计随包发布的内容；本包无运行时依赖）
3. `npm run typecheck`
4. `npm test`

发版提交推送后必须确认对应 CI 运行成功：

```bash
gh run list --branch master --limit 3
gh run watch <run-id>
```

### 版本号规则

遵循 SemVer：`MAJOR.MINOR.PATCH`。

- 不兼容改动 → `MAJOR`（1.0 之前若确需破坏性变更，通常升 `MINOR` 并在 CHANGELOG 写明）
- 向后兼容的新功能 → `MINOR`
- 向后兼容的修复 → `PATCH`
- 仅依赖/文档更新不单独发版，随下一个版本一起发；如确需发版按 `PATCH` 处理

---

## 1. 更新 CHANGELOG.md

在 `CHANGELOG.md` 顶部插入新版本段落，沿用现有格式：

```markdown
## vX.Y.Z：一句话标题

> 起因：为什么发这个版本（可选，但建议写清触发原因）。

### 新增

- **功能名**：说明……

### 修复

- **问题**：说明原因与修复方式……

### 依赖与工具链

- 说明依赖升级、CI 调整等……

### 文档与测试

- 说明 README/文档变化与测试数量变化……
```

要求：

- 段落标题与 `package.json` 版本号一致（`vX.Y.Z`）。
- 只写实际改动，测试数量写准确。
- 中文书写；README 保持中英双语同步（行为、配置、命令有变化时同时更新 `README.md` 与 `README.zh.md`）。

---

## 2. 升级版本号

使用 npm 自带命令同步 `package.json` 与 `package-lock.json`（不自动提交、不打标签）：

```bash
npm version X.Y.Z --no-git-tag-version
```

确认改动：

```bash
git diff package.json package-lock.json
```

检查点：

- `package.json` 的 `version` 为 `X.Y.Z`
- `package-lock.json` 根包版本与 `packages[""].version` 同步为 `X.Y.Z`
- `files` 字段包含需要发布的全部文件（`src`、`README.md`、`README.zh.md`、`CHANGELOG.md`、`LICENSE`）
- `prepublishOnly` 仍为 `npm run typecheck && npm test`（发布时自动执行）

---

## 3. 本地打包验证

```bash
npm pack --dry-run
```

核对 tarball 内容（当前为 14 个文件：`src/*`、`package.json`、`README.md`、`README.zh.md`、`CHANGELOG.md`、`LICENSE`），确认没有把 `test/`、`node_modules/`、`.agents/` 等无关文件打进去。

可再做一次实际打包与试装：

```bash
npm pack
# 产物：pi-prompt-ghost-X.Y.Z.tgz（已被 .gitignore 忽略）
```

检查 tarball 可安装（可选，本地测试后删除临时目录）：

```bash
npm publish ./pi-prompt-ghost-X.Y.Z.tgz --dry-run
```

---

## 4. 提交发版 commit 并打标签

提交信息固定为：

```text
chore(release): vX.Y.Z
```

示例：

```bash
git add CHANGELOG.md package.json package-lock.json
git commit -m "chore(release): vX.Y.Z"
git tag -a vX.Y.Z -m "Release vX.Y.Z"
```

要求（与 `AGENTS.md` 一致）：

- 直接在 `master` 提交，不新建 `develop` 或 `feature/*` 分支。
- 作者、共作者只用本人身份，不得添加任何 agent 作为贡献者（不加 `Co-Authored-By`）。
- 标签使用**附注标签**（`git tag -a`），与 `v0.1.0` 保持一致。

---

## 5. 推送代码与标签

```bash
git push origin master --follow-tags
# 或显式推送标签：
git push origin vX.Y.Z
```

验证远端：

```bash
git ls-remote --heads --tags origin | grep -E "master|vX.Y.Z"
```

然后确认 CI 通过：

```bash
gh run list --branch master --limit 3
gh run watch <run-id>
```

---

## 6. 发布到 npm

```bash
npm publish
```

说明：

- `prepublishOnly` 会自动先执行 `npm run typecheck && npm test`，失败则不会发布。
- 若提示 `EOTP: This operation requires a one-time password`，在命令后加一次性密码：

  ```bash
  npm publish --otp=<6位验证码>
  ```

  或按终端给出的 npm 验证链接在浏览器完成 2FA。

- 若走 npm staged publishing（`npm stage publish`），发布后包名会先出现占位版本 `0.0.0-stage`，真实版本处于待批准状态：

  ```bash
  npm stage list pi-prompt-ghost
  npm stage view <stage-id>
  npm stage approve <stage-id>    # 需要 2FA
  npm stage reject <stage-id>     # 需要放弃时
  ```

  批准前 `npm view pi-prompt-ghost version` 可能只显示 `0.0.0-stage`；批准后再验证真实版本。

### 发布后验证

```bash
npm view pi-prompt-ghost version dist-tags
npm view pi-prompt-ghost@X.Y.Z version
```

期望：

- `version` 为 `X.Y.Z`
- `dist-tags.latest` 为 `X.Y.Z`

---

## 7. 创建 GitHub Release

从 `CHANGELOG.md` 提取本版本段落生成 Release 说明：

```bash
awk '/^## vX\.Y\.Z/{flag=1} flag{print}' CHANGELOG.md > /tmp/pi-prompt-ghost-release-notes.md
```

创建 Release（二选一）：

```bash
# 直接发布
gh release create vX.Y.Z --title "vX.Y.Z" --notes-file /tmp/pi-prompt-ghost-release-notes.md

# 或先建草稿，确认后再公开
gh release create vX.Y.Z --draft --title "vX.Y.Z" --notes-file /tmp/pi-prompt-ghost-release-notes.md
gh release edit vX.Y.Z --draft=false
```

验证：

```bash
gh release view vX.Y.Z --json isDraft,url,tagName
gh release list
```

同时确认仓库 About 信息完整：

- Description：`Ghost-text next-prompt suggestions for the pi coding agent`
- Website（homepage）：`https://www.npmjs.com/package/pi-prompt-ghost`
- Topics：`pi`、`pi-package`、`pi-extension`、`ghost-text`、`prompt-suggestions`、`coding-agent`

检查/修复命令：

```bash
gh repo view ruanbw/pi-prompt-ghost --json description,homepageUrl,repositoryTopics
gh repo edit ruanbw/pi-prompt-ghost --homepage "https://www.npmjs.com/package/pi-prompt-ghost"
```

---

## 8. 发版后本机更新

```bash
pi update --extensions
python3 -c "import json, os;d=json.load(open(os.path.expanduser('~/.pi/agent/npm/node_modules/pi-prompt-ghost/package.json')));print(d['name'], d['version'])"
```

- 确认安装版本为 `X.Y.Z`。
- 若之前安装时正好命中了 npm 占位版本 `0.0.0-stage`，`pi update --extensions` 会在真实版本可获取后自动更新。
- 用户侧升级方式：`pi update --extensions` 或重新 `pi install npm:pi-prompt-ghost`。

---

## 9. 回滚与补救

- **npm 版本有问题**：优先发布新的 `PATCH` 修复版本；需要提醒用户时使用弃用标记：

  ```bash
  npm deprecate pi-prompt-ghost@X.Y.Z "原因，请升级到 X.Y.(Z+1)"
  ```

- **必须撤回 npm 版本**：`npm unpublish pi-prompt-ghost@X.Y.Z`（受 npm 策略限制：通常仅在发布后 72 小时内、且无其他版本依赖时可撤回；已被广泛下载的版本可能无法撤回，优先用 deprecate + 修复版）。
- **GitHub Release 有误**：`gh release edit vX.Y.Z --notes-file ...` 修改说明，或 `gh release delete vX.Y.Z` 删除后重建。
- **标签打错**：未推送时 `git tag -d vX.Y.Z`；已推送时删除远端标签 `git push origin :refs/tags/vX.Y.Z` 并重新打标，注意通知协作者。
- **占位版本 `0.0.0-stage`**：这是 npm staged publishing 的占位记录，不是真实发布版本；不要把它当作 latest 安装，批准真实版本后以 `dist-tags.latest` 为准。

---

## 10. Dependabot PR 处理

Dependabot 每周一 03:00（Asia/Shanghai）检查 npm 开发依赖，PR 提交前缀为 `chore`。

处理方式：

1. 查看 PR 与 CI 结果：`gh pr list --state open`、`gh pr checks <number>`。
2. CI 通过且为兼容升级：推荐在 `master` 本地完成升级并提交，再关闭对应 PR（提交作者与共作者只能是本人，不能保留 `dependabot[bot]` 的作者、`Co-Authored-By` 或 `Signed-off-by`）：

   ```bash
   npm install --save-dev <pkg>@<range>
   npm run typecheck && npm test
   git add package.json package-lock.json
   git commit -m "chore(deps-dev): bump <pkg> from <old> to <new>"
   git push origin master
   gh pr close <number> --comment "Superseded by direct bump on master." --delete-branch
   ```

   若已通过 GitHub squash 合并，需检查合并提交作者；若是 `dependabot[bot]` 或含 bot trailer，应改写该提交为本人身份（必要时 `git push --force-with-lease`）。

3. 多个 PR 修改同一 `package-lock.json` 导致冲突时，同样按第 2 步在 `master` 本地合并升级并关闭对应 PR。

4. 主版本升级（如 TypeScript、@types/node 的 major）先确认 CI 通过；若类型检查或测试失败，不要合并，按需在 PR 中留言 `@dependabot ignore this major version` 或关闭 PR。

---

## 11. 一页检查清单

发版时按顺序勾选：

- [ ] `master` 与远端同步，工作区干净
- [ ] `npm ci && npm run typecheck && npm test` 通过
- [ ] `CHANGELOG.md` 已添加 `vX.Y.Z` 段落
- [ ] README 中英同步（如有行为/配置/命令变化）
- [ ] `npm version X.Y.Z --no-git-tag-version` 已同步 `package.json` 与 `package-lock.json`
- [ ] `npm pack --dry-run` 文件清单正确
- [ ] 提交 `chore(release): vX.Y.Z`
- [ ] 附注标签 `git tag -a vX.Y.Z -m "Release vX.Y.Z"`
- [ ] `git push origin master --follow-tags`
- [ ] GitHub Actions CI 通过
- [ ] `npm publish`（需要时加 `--otp`；staged publish 需 `npm stage approve`）
- [ ] `npm view pi-prompt-ghost version dist-tags` 显示 `X.Y.Z` / `latest`
- [ ] GitHub Release `vX.Y.Z` 已发布且说明完整
- [ ] 仓库 About 的 Description / Website / Topics 正确
- [ ] 本机 `pi update --extensions` 后版本为 `X.Y.Z`
