<div align="center">

# 👻 pi-prompt-ghost

**Ghost-text next-prompt suggestions for the [Pi](https://pi.dev) coding agent.**

After an agent run finishes, a small model predicts what you would type next and shows it dimmed inside the empty prompt box — press `Tab` or `→` to accept, or keep typing to ignore it.

[![npm version](https://img.shields.io/npm/v/pi-prompt-ghost.svg)](https://www.npmjs.com/package/pi-prompt-ghost)
[![npm downloads](https://img.shields.io/npm/dm/pi-prompt-ghost.svg)](https://www.npmjs.com/package/pi-prompt-ghost)
[![license](https://img.shields.io/npm/l/pi-prompt-ghost.svg)](./LICENSE)

[English](./README.md) | [中文](./README.zh.md)

</div>

---

## ✨ Why this exists

Pi's prompt box has no built-in prediction of your next message. `pi-prompt-ghost` adds one through the public extension API: when a turn settles and you are staring at an empty prompt, it asks a cheap model for the most likely reply or next instruction and renders it as dim ghost text after the cursor.

Suggestions are advisory and local to the editor: nothing is sent until you accept the text and press Enter yourself.

## 🎯 Features

- **After-turn ghost suggestions** — generated when `agent_settled` fires in the interactive TUI, the editor is empty, and the last assistant message finished normally (`stopReason === "stop"`)
- **One-key accept** — `Tab` or `→` inserts the suggestion into the editor (it is not submitted); `Esc` dismisses it; typing hides it; clearing the editor restores it
- **Cancel and timeout** — typing while a request is in flight cancels it; requests time out after 20 seconds; stale results are dropped
- **Small context footprint** — only the last 8,000 characters of the final assistant message are sent to the suggestion model; no full transcript, tool output, or file contents
- **Failure dedup** — a failing model warns once per session and model instead of on every turn
- **Model picker** — `/ghost-model` selects a suggestion model from your scoped models (or all available models) and writes it to the global config
- **Scoped config** — defaults ← global file ← project file (project config is read only in trusted projects)

## 📦 Installation

Requires [Pi](https://pi.dev) and Node.js ≥ 22.19.

```bash
pi install npm:pi-prompt-ghost
```

Or install from git:

```bash
pi install git:github.com/ruanbw/pi-prompt-ghost
```

## 🚦 Quick start

1. Install the extension and restart Pi (or run `/reload`).
2. By default suggestions use the **active session model** (`"model": "session"`). To use a cheaper, faster model, or to turn suggestions off:

   ```text
   /ghost-model
   ```

3. Finish an agent turn with an empty prompt box. A dim next-prompt suggestion appears after the cursor.
4. Press `Tab` or `→` to insert it, edit if needed, then press Enter to send.

## 🧩 Commands

| Command        | Description                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| `/ghost-model` | Pick the suggestion model: `session` (active session model), a scoped/available model, or `disabled` to turn it off |

The choice is stored in the global config file. A project config file can override it.

## ⚙️ Configuration

Configuration is resolved as **defaults ← global ← project**:

- Global: `~/.pi/agent/pi-prompt-ghost.json` (override the agent directory with `PI_CODING_AGENT_DIR`)
- Project: `<cwd>/.pi/pi-prompt-ghost.json` (read only when the project is trusted)

```json
{
  "model": "openai/gpt-5-mini"
}
```

| Key     | Default    | Description                                                                                     |
| ------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `model` | `session` | `session` uses the active session model, `provider/model-id` pins a specific model, `disabled` turns suggestions off |

If the configured model cannot be found, the extension falls back to the active session model.

## 🔍 How it works

| Stage          | What happens                                                                                                                                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Trigger**    | `agent_settled` fires in TUI mode; the editor must be empty and the last assistant message must have `stopReason === "stop"` with non-empty text. `agent_start`, tree navigation, and session shutdown clear any pending or shown ghost |
| **Generation** | The last 8,000 characters of the assistant message go into a fixed prediction prompt. The request runs through Pi's model registry (`streamSimple`) with a 20-second timeout and is aborted on new input or a newer generation. The output budget starts at 2,048 tokens and retries once with 8,192 tokens if a reasoning model ends at the token limit before producing text |
| **Cleanup**    | Output is trimmed, outer quotes removed, whitespace collapsed, and `NO_SUGGESTION` sentinels rejected; runaway output is capped at 2,000 graphemes                                                                                |
| **Rendering**  | A custom editor appends the suggestion in dim ANSI style to the cursor line and wraps it to the editor width. It is hidden while the editor has text, while unfocused, or while an autocomplete menu is open                         |
| **Acceptance** | `Tab` / `→` inserts the suggestion at the cursor; the text stays hidden while the editor is non-empty and returns if the editor is cleared again. `Esc` removes it permanently for that turn                                     |

## 🛠️ Troubleshooting

- **No suggestion appears** → run `/ghost-model` and make sure the current value is not `disabled`; confirm the chosen (or active session) model's provider has working credentials.
- **Still nothing** → suggestions only appear in the interactive TUI, only when the editor is empty, and only after a normal final answer (errors and aborts are skipped).
- **Suggestion is wrong or in the wrong language** → try a different suggestion model with `/ghost-model`; only the final assistant message is sent, so the model cannot see earlier turns.
- **`Tab` does not accept** → the file/command autocomplete menu may be open; close it first.
- **Another extension's editor disappeared** → ghost mode replaces the prompt editor component, so it can conflict with other custom-editor extensions.

## 🧪 Test

```bash
npm test              # 56 tests
npm run typecheck     # TypeScript, no emit
```

## 🤝 Contributing

Issues and PRs are welcome. Please run `npm run typecheck` and `npm test` before submitting.

## 📄 License

[MIT](./LICENSE) © ruanbw
