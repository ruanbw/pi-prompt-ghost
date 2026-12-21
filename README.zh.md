<div align="center">

# 👻 pi-prompt-ghost

**为 [Pi](https://pi.dev) 编码代理提供 ghost-text 下一句提示。**

每轮 agent 结束后，由一个小模型预测你下一句可能输入的内容，并以灰色文字显示在空输入框中 —— 按 `Tab` 或 `→` 采纳，继续输入即可忽略。

[![npm version](https://img.shields.io/npm/v/pi-prompt-ghost.svg)](https://www.npmjs.com/package/pi-prompt-ghost)
[![npm downloads](https://img.shields.io/npm/dm/pi-prompt-ghost.svg)](https://www.npmjs.com/package/pi-prompt-ghost)
[![license](https://img.shields.io/npm/l/pi-prompt-ghost.svg)](./LICENSE)

[English](./README.md) | [中文](./README.zh.md)

</div>

---

## ✨ 为什么需要这个

Pi 的输入框本身没有“预测下一句”的能力。`pi-prompt-ghost` 通过公开扩展 API 补上这一功能：当一轮任务结束、输入框为空时，向一个便宜模型询问最可能的回复或下一条指令，并把结果显示为光标后的灰色 ghost text。

建议只是编辑器里的占位提示：在你采纳并亲自按 Enter 之前，不会发送任何内容。

## 🎯 功能特性

- **轮次结束后的 ghost 建议** —— 在交互式 TUI 中 `agent_settled` 触发、输入框为空、最后一条 assistant 消息正常结束（`stopReason === "stop"`）时生成
- **一键采纳** —— `Tab` 或 `→` 把建议插入输入框（不会直接发送）；`Esc` 忽略；继续输入隐藏建议；删光输入框内容后建议重新显示
- **取消与超时** —— 生成过程中输入任意内容会取消请求；20 秒超时；过期结果直接丢弃
- **上下文开销小** —— 只把最后一条 assistant 消息末尾 8,000 字符发给建议模型，不发送完整对话、工具输出或文件内容
- **失败提示去重** —— 同一会话 + 模型下，失败只提示一次，不会每轮刷屏
- **模型选择** —— `/ghost-model` 从 scoped models（或全部可用模型）中选择建议模型，并写入全局配置
- **分层配置** —— 默认值 ← 全局文件 ← 项目文件（项目配置仅在受信任项目中读取）

## 📦 安装

需要 [Pi](https://pi.dev) 和 Node.js ≥ 22.19。

```bash
pi install npm:pi-prompt-ghost
```

或从 Git 安装：

```bash
pi install git:github.com/ruanbw/pi-prompt-ghost
```

## 🚦 快速开始

1. 安装扩展后重启 Pi（或运行 `/reload`）。
2. 选择一个便宜、响应快的建议模型：

   ```text
   /ghost-model
   ```

   在选定模型之前建议功能保持**关闭**（默认配置为 `"model": "disabled"`）。

3. 完成一轮 agent 任务并保持输入框为空，光标后会显示灰色的下一句建议。
4. 按 `Tab` 或 `→` 插入建议，需要的话继续编辑，然后按 Enter 发送。

## 🧩 命令

| 命令           | 说明                                                                                 |
| -------------- | ------------------------------------------------------------------------------------ |
| `/ghost-model` | 从 scoped models（或可用模型）中选择建议模型，或选择 `disabled` 关闭建议功能          |

选择会写入全局配置文件；项目配置文件可以覆盖它。

## ⚙️ 配置

配置按 **默认值 ← 全局 ← 项目** 合并：

- 全局：`~/.pi/agent/pi-prompt-ghost.json`（可用 `PI_CODING_AGENT_DIR` 覆盖 agent 目录）
- 项目：`<cwd>/.pi/pi-prompt-ghost.json`（仅在项目受信任时读取）

```json
{
  "model": "openai/gpt-5-mini"
}
```

| 键      | 默认值     | 说明                                                                                     |
| ------- | ---------- | ---------------------------------------------------------------------------------------- |
| `model` | `disabled` | 用于生成建议的 `provider/model-id`，设为 `disabled` 则完全关闭建议功能                   |

如果配置的模型找不到，会回退到当前会话模型。

## 🔍 工作原理

| 阶段       | 说明                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **触发**   | TUI 模式下 `agent_settled` 触发；输入框必须为空，最后一条 assistant 消息必须 `stopReason === "stop"` 且文本非空。`agent_start`、会话树切换和会话关闭会清掉待生成或已显示的建议                                                 |
| **生成**   | 把 assistant 消息末尾 8,000 字符放进固定的预测提示词，通过 Pi 的模型注册表（`streamSimple`）发起请求，超时 20 秒；新输入或新一轮生成会中止旧请求。输出预算初始为 2,048 token，若推理模型在产出文本前就撞到 token 上限，会以 8,192 token 重试一次                                                                     |
| **清理**   | 去掉首尾空白、成对外层引号，折叠空白，拒收 `NO_SUGGESTION` 哨兵；失控输出按 2,000 grapheme 截断                                                                                                                                    |
| **渲染**   | 自定义编辑器把建议以 dim ANSI 样式追加到光标所在行，并按编辑器宽度折行。输入框有内容、未聚焦或自动补全菜单打开时不显示                                                                                                               |
| **采纳**   | `Tab` / `→` 在光标处插入建议；输入框非空时建议隐藏，删光内容后会重新出现。`Esc` 在本轮内永久移除该建议                                                                                                                             |

## 🛠️ 故障排查

- **没有出现建议** → 运行 `/ghost-model` 确认当前值不是 `disabled`，并确认所选模型的 provider 已有可用凭据。
- **仍然没有** → 建议只在交互式 TUI、输入框为空、且最后一条 assistant 消息正常结束时出现（出错或被中止的轮次会跳过）。
- **建议内容不对或语言不对** → 用 `/ghost-model` 换一个建议模型；请求只包含最后一条 assistant 消息，模型看不到更早的对话。
- **按 `Tab` 没有采纳** → 文件/命令自动补全菜单可能处于打开状态，先关闭它。
- **另一个扩展的编辑器消失了** → ghost 模式会替换输入框编辑器组件，可能与其他自定义编辑器扩展冲突。

## 🧪 测试

```bash
npm test              # 56 个测试
npm run typecheck     # TypeScript 类型检查（不产出文件）
```

## 🤝 贡献

欢迎提 Issue 和 PR。提交前请先运行 `npm run typecheck` 和 `npm test`。

## 📄 许可证

[MIT](./LICENSE) © ruanbw
