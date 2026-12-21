/**
 * pi-prompt-ghost — ghost-text next-prompt suggestions for the pi coding agent.
 *
 * TODO: implement.
 *   - listen to `agent_settled` (TUI only, idle, editor empty)
 *   - generate the user's likely next message with a cheap model
 *   - render it as dim ghost text via a CustomEditor
 *   - accept with Tab / Right Arrow, dismiss with Esc or any input
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function piPromptGhost(pi: ExtensionAPI): void {
	void pi;
}
