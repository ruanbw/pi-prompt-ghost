# pi-prompt-ghost 变更日志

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
