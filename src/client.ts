import type { Api, Context, Model } from "@earendil-works/pi-ai";
import type { ModelRegistry } from "@earendil-works/pi-coding-agent";
import { buildPrompt, normalizeSuggestion, SYSTEM_PROMPT } from "./prompt.ts";

export const GENERATION_TIMEOUT_MS = 20_000;
export const MAX_OUTPUT_TOKENS = 128;

export type SuggestionFailureKind = "timeout" | "model-unavailable" | "error";

export type SuggestionCallResult =
	| { ok: true; suggestion: string | null }
	| { ok: false; kind: SuggestionFailureKind; message?: string };

export interface SuggestionCallOptions {
	ctx: { modelRegistry: Pick<ModelRegistry, "complete"> };
	model: Model<Api>;
	assistantTail: string;
	signal: AbortSignal;
}

/** Ask the suggestion model for the user's likely next message. */
export async function requestSuggestion(
	options: SuggestionCallOptions,
): Promise<SuggestionCallResult> {
	const context: Context = {
		systemPrompt: SYSTEM_PROMPT,
		messages: [
			{
				role: "user",
				content: [{ type: "text", text: buildPrompt(options.assistantTail) }],
				timestamp: Date.now(),
			},
		],
	};

	try {
		const response = await options.ctx.modelRegistry.complete(options.model, context, {
			maxTokens: MAX_OUTPUT_TOKENS,
			signal: options.signal,
			cacheRetention: "none",
		});

		if (response.stopReason === "aborted") {
			return { ok: false, kind: "timeout" };
		}
		if (response.stopReason === "error") {
			return { ok: false, kind: "error", message: response.errorMessage };
		}

		const raw = response.content
			.filter((block): block is { type: "text"; text: string } => block.type === "text")
			.map((block) => block.text)
			.join("");

		return { ok: true, suggestion: normalizeSuggestion(raw) };
	} catch (error) {
		if (options.signal.aborted) return { ok: false, kind: "timeout" };
		return {
			ok: false,
			kind: "error",
			message: error instanceof Error ? error.message : String(error),
		};
	}
}
