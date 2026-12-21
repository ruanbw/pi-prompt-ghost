# pi-prompt-ghost

pi coding agent 的 ghost-text 下一句提示扩展：agent 结束一轮后，在空输入框里用灰色文字显示用户可能发送的下一句，按 `Tab` 或 `→` 采纳，按 `Esc` 忽略。

## 行为

- 监听 `agent_settled`，仅在交互式 TUI、编辑器为空、最后一轮正常结束时生成建议。
- 只把最后一条 assistant 消息末尾 8,000 字符发给建议模型，不发送完整对话、工具输出或文件内容。
- 建议以 dim ghost text 显示在空编辑器光标后：
  - `Tab` / `→`：插入到编辑器（不直接发送），可继续编辑；
  - `Esc`：忽略；
  - 继续输入：隐藏建议；删光编辑器内容后建议会重新显示。
- 生成过程中按任意键会取消请求；20 秒超时；过期结果直接丢弃。
- 同一会话 + 模型下，失败提示只弹一次。

## 配置

配置按「默认值 ← 全局 ← 项目」合并，项目配置仅在项目受信任时读取：

- 全局：`~/.pi/agent/pi-prompt-ghost.json`（目录可用 `PI_CODING_AGENT_DIR` 覆盖）
- 项目：`<cwd>/.pi/pi-prompt-ghost.json`

```json
{
  "model": "openai/gpt-5-mini"
}
```

默认 `{ "model": "disabled" }`，即关闭。`model` 为 `provider/model-id`；找不到该模型时回退到当前会话模型。

## 命令

- `/ghost-model`：从 scoped models（未配置时为可用模型）中选择建议模型，或选 `disabled` 关闭；选择写入全局配置。

## 开发

```bash
npm install
npm run typecheck
npm test
```

本地试用：

```bash
pi -e ./src/index.ts
```

## 限制

- 仅交互式 TUI 生效；print、JSON、RPC 模式不生成建议。
- ghost 模式会替换输入框编辑器组件，可能与其他自定义编辑器扩展冲突。
- 每次建议是一次独立的模型调用，由所选模型 provider 计费。

## 参考

- Pi 扩展文档：`@earendil-works/pi-coding-agent/docs/extensions.md`
