# pi-prompt-ghost 变更日志

## v0.2.0：默认使用主会话模型，生成时不再提示

> 起因：每轮结束后左下角弹出 `ghost: suggesting next prompt…` 状态信息干扰界面；同时默认关闭导致必须手动选模型才能使用。

### 新增

- **默认使用主会话模型**：配置 `model` 新增 `session` 取值并设为默认值，建议模型直接使用当前会话模型；`/ghost-model` 选项新增 `session`，并在提示语中区分 `session`、`disabled` 与其他模型。
- 配置的 `provider/model-id` 找不到时仍回退到当前会话模型。

### 修复

- **生成时不再占用左下角状态栏**：移除 `ctx.ui.setStatus` 的生成中提示与清理调用，建议在后台静默生成，完成后照常在输入框显示 ghost 建议；失败警告仍每次会话只提示一次。

### 文档与测试

- 中英 README 同步更新默认配置与 `/ghost-model` 选项说明。
- 新增默认会话模型生成、`/ghost-model` 保存 `session` 的测试，测试数 59 → **61**。

## v0.1.1：修复推理模型下建议始终不显示

> 起因：选中的建议模型（如 `magpie/auto/hy4flash-free`）是推理模型，只能以较高 thinking 档运行，而旧版固定 `maxTokens: 128` 会被 thinking 全部吃掉，响应以 `stopReason: "length"` 结束且没有任何文本，扩展因此静默丢弃建议。

### 修复

- **推理模型不再因输出预算不足而静默失败**：建议请求改走 Pi 的 `streamSimple`（provider-neutral），初始输出预算提高到 2,048 token；若响应仍以 `length` 结束，则以 8,192 token 重试一次（均不超过模型自身的 `maxTokens`）；重试后仍被截断则上报一次失败警告而不是静默忽略。
- 真实 TUI 端到端验证：`magpie/auto/hy4flash-free` 在提问式回复后能正常渲染 ghost text（例如 `Yes, commit them now.`），`Tab` 可采纳。

### 文档与测试

- README 中英同步更新输出预算与模型调用方式说明。
- 客户端测试新增：推理模型 `length` 后重试、模型上限截断、重试后仍超限报错，测试数 56 → **59**。

## v0.1.0：首个版本

> 在交互式 TUI 中，每轮 agent 结束后预测用户的下一句输入，并以 ghost text 显示在空输入框中。

### 新增

- **建议生成**：监听 `agent_settled`，仅在 TUI 模式、输入框为空、最后一条 assistant 消息正常结束（`stopReason === "stop"`）时触发；只发送该消息末尾 8,000 字符。
- **提示词与归一化**：固定 system prompt 预测用户下一句，支持 `NO_SUGGESTION` 哨兵；清理输出中的零宽 mention guard、成对引号与多余空白，并按 2,000 grapheme 截断。
- **模型调用**：通过 `ctx.modelRegistry.complete` 发起请求（输出上限 128 token、`cacheRetention: "none"`），20 秒超时；支持 `provider/model-id` 解析，模型缺失时回退当前会话模型。
- **请求编排**：同一时间只保留一个请求；`dismiss()` 中止并丢弃过期结果；同一会话 + 模型下失败提示只弹一次。
- **Ghost 编辑器**：`GhostTextEditor` 继承 `CustomEditor`，在光标行以 dim ANSI 样式渲染建议并按宽度折行；`Tab` / `→` 采纳（仅插入不发送），`Esc` 忽略，继续输入隐藏，删光输入框后恢复显示。
- **会话集成**：接入 `session_start`、`agent_settled`、`agent_start`、`session_tree`、`session_shutdown`；状态栏显示生成中提示；从会话分支恢复用户输入历史。
- **配置与命令**：全局 `~/.pi/agent/pi-prompt-ghost.json` 与项目 `.pi/pi-prompt-ghost.json` 按「默认值 ← 全局 ← 项目」合并（项目配置仅在受信任时读取），默认 `"model": "disabled"`；新增 `/ghost-model` 模型选择命令。

### 文档与工具链

- 双语 README（`README.md` / `README.zh.md`），包含安装、快速开始、命令、配置、工作原理、故障排查与限制说明。
- 补充 MIT `LICENSE`、`package.json` 仓库/主页/缺陷跟踪信息、npm 包字段（`main` / `exports` / `files` / `engines.node >= 22.19.0` / `prepublishOnly`）。
- 新增 GitHub Actions CI（Node 22：依赖审计、类型检查、测试）与每周 Dependabot 更新。
- 测试覆盖配置、提示词、模型解析、客户端、生成器、渲染、编辑器、会话与扩展集成，共 **56** 个测试。
