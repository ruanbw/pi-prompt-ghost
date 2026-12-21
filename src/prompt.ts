/** Prompt construction and output cleanup for next-message suggestions. */

export const NO_SUGGESTION = "NO_SUGGESTION";

const MAX_SUGGESTION_GRAPHEMES = 2_000;

/**
 * Zero-width space placed before `@` in the assistant text. CLI-backed
 * providers may otherwise treat `@name` as a file mention and inject their own
 * note about it, which derails the suggestion model.
 */
const MENTION_GUARD = "\u200B";

export const SYSTEM_PROMPT = `You predict the next message a user sends to their coding assistant, given only the assistant's last message.

Rules:
- Write as the user, in the same language as the assistant's message.
- Keep it short and natural, like a real developer: usually 1-8 words.
- If the assistant asked a question, answer it directly and decisively.
- If the assistant offered options, pick one of them.
- If the assistant asked the user to run or check something, tell it to do that itself.
- If the assistant finished a task, give the obvious next instruction (commit, push, run tests, ...).
- Never ask the assistant anything, never repeat its message, never explain what you will do.
- Only refer to options the assistant actually listed.
- Output only the message. If no reply is plausible, output ${NO_SUGGESTION}.`;

/** Build the single user message sent to the suggestion model. */
export function buildPrompt(assistantTail: string): string {
	const guarded = assistantTail.replaceAll("@", `${MENTION_GUARD}@`);
	return `<last_assistant_message>\n${guarded}\n</last_assistant_message>\n\nUser's next message:`;
}

/**
 * Clean up raw model output. Returns null when the model declined or produced
 * nothing usable; applies a generous grapheme cap against runaway output.
 */
export function normalizeSuggestion(raw: string): string | null {
	let text = raw.replaceAll(MENTION_GUARD, "").trim();

	if (
		(text.startsWith('"') && text.endsWith('"')) ||
		(text.startsWith("'") && text.endsWith("'"))
	) {
		text = text.slice(1, -1).trim();
	}

	const upper = text.toUpperCase();
	if (upper === NO_SUGGESTION || upper === "NO SUGGESTION" || upper.startsWith(`${NO_SUGGESTION}\n`)) {
		return null;
	}

	text = text.replace(/\s+/g, " ").trim();
	if (!text) return null;

	const graphemes = Array.from(
		new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
		(part) => part.segment,
	);
	if (graphemes.length <= MAX_SUGGESTION_GRAPHEMES) return text;
	return graphemes.slice(0, MAX_SUGGESTION_GRAPHEMES).join("").trimEnd();
}
