import type { Api, AssistantMessage, Context, Model } from "@earendil-works/pi-ai";
import type { ModelRegistry } from "@earendil-works/pi-coding-agent";
import { buildPrompt, normalizeSuggestion, SYSTEM_PROMPT } from "./prompt.ts";

export const GENERATION_TIMEOUT_MS = 20_000;
/** Output budget for the first attempt; reasoning models may spend part of it on thinking. */
export const MAX_OUTPUT_TOKENS = 2_048;
/** Larger budget used once when the first attempt ends at the token limit. */
export const RETRY_OUTPUT_TOKENS = 8_192;

export type SuggestionFailureKind = "timeout" | "model-unavailable" | "error";

export type SuggestionCallResult =
	| { ok: true; suggestion: string | null }
	| { ok: false; kind: SuggestionFailureKind; message?: string };

export interface SuggestionCallOptions {
	ctx: { modelRegistry: Pick<ModelRegistry, "streamSimple"> };
	model: Model<Api>;
	assistantTail: string;
	signal: AbortSignal;
}

function outputBudget(model: Model<Api>, desired: number): number {
	const limit = model.maxTokens;
	return typeof limit === "number" && limit > 0 ? Math.min(desired, limit) : desired;
}

function requestCompletion(
	options: SuggestionCallOptions,
	context: Context,
	maxTokens: number,
): Promise<AssistantMessage> {
	return options.ctx.modelRegistry
		.streamSimple(options.model, context, {
			maxTokens,
			signal: options.signal,
			cacheRetention: "none",
			disableContinuation: true,
		})
		.result();
}

function extractText(response: AssistantMessage): string {
	return response.content
		.filter((block): block is { type: "text"; text: string } => block.type === "text")
		.map((block) => block.text)
		.join("");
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
		const firstBudget = outputBudget(options.model, MAX_OUTPUT_TOKENS);
		let response = await requestCompletion(options, context, firstBudget);

		// Reasoning models can consume the whole budget on thinking and return
		// no text with stopReason "length". Retry once with more headroom.
		if (response.stopReason === "length" && !options.signal.aborted) {
			const retryBudget = outputBudget(options.model, RETRY_OUTPUT_TOKENS);
			if (retryBudget > firstBudget) {
				response = await requestCompletion(options, context, retryBudget);
			}
		}

		if (response.stopReason === "aborted") {
			return { ok: false, kind: "timeout" };
		}
		if (response.stopReason === "error") {
			return { ok: false, kind: "error", message: response.errorMessage };
		}
		if (response.stopReason === "length") {
			return { ok: false, kind: "error", message: "suggestion response reached the token limit" };
		}

		return { ok: true, suggestion: normalizeSuggestion(extractText(response)) };
	} catch (error) {
		if (options.signal.aborted) return { ok: false, kind: "timeout" };
		return {
			ok: false,
			kind: "error",
			message: error instanceof Error ? error.message : String(error),
		};
	}
}
