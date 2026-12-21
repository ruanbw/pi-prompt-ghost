/** Session helpers for finding the message a suggestion should answer. */

export interface SessionEntryLike {
	type: string;
	message?: {
		role?: string;
		stopReason?: string;
		content?: string | Array<{ type?: string; text?: string }>;
	};
}

type ContentLike = string | Array<{ type?: string; text?: string }> | undefined;

function textOf(content: ContentLike): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.filter((part) => part?.type === "text")
		.map((part) => part?.text ?? "")
		.join("\n");
}

/**
 * Return the text of the last assistant message in the session branch, or
 * null when there is none or the run did not finish normally.
 */
export function extractLastAssistantText(entries: readonly SessionEntryLike[]): string | null {
	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		if (entry?.type !== "message") continue;
		const message = entry.message;
		if (message?.role !== "assistant") continue;
		if (message.stopReason !== "stop") return null;
		const text = textOf(message.content).trim();
		return text || null;
	}
	return null;
}

/** Collect user prompts from the session branch to seed editor history. */
export function collectUserPrompts(entries: readonly SessionEntryLike[]): string[] {
	const prompts: string[] = [];
	for (const entry of entries) {
		if (entry.type !== "message" || entry.message?.role !== "user") continue;
		const text = textOf(entry.message.content).trim();
		if (text) prompts.push(text);
	}
	return prompts;
}
