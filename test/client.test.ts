import assert from "node:assert/strict";
import { test } from "node:test";
import type { Api, AssistantMessage, Model } from "@earendil-works/pi-ai";
import {
	MAX_OUTPUT_TOKENS,
	requestSuggestion,
	RETRY_OUTPUT_TOKENS,
	type SuggestionCallOptions,
} from "../src/client.ts";
import { SYSTEM_PROMPT } from "../src/prompt.ts";

const model = { provider: "openai", id: "gpt-5-mini", maxTokens: 16_000 } as unknown as Model<Api>;

function assistant(overrides: Partial<AssistantMessage> & { content?: unknown }): AssistantMessage {
	return { stopReason: "stop", content: [], ...overrides } as AssistantMessage;
}

function fakeCtx(responses: AssistantMessage[]) {
	const calls: unknown[][] = [];
	let index = 0;
	const ctx = {
		modelRegistry: {
			streamSimple: (...args: unknown[]) => {
				calls.push(args);
				const response = responses[Math.min(index++, responses.length - 1)];
				return { result: async () => response };
			},
		},
	} as unknown as SuggestionCallOptions["ctx"];
	return { calls, ctx };
}

test("requestSuggestion sends the prompt and normalizes text blocks", async () => {
	const fake = fakeCtx([
		assistant({
			content: [
				{ type: "thinking", thinking: "hmm" },
				{ type: "text", text: '"Commit' },
				{ type: "text", text: ' it."' },
			],
		}),
	]);

	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Should I commit?",
		signal: new AbortController().signal,
	});

	assert.deepEqual(result, { ok: true, suggestion: "Commit it." });
	assert.equal(fake.calls.length, 1);
	const [sentModel, sentContext, sentOptions] = fake.calls[0] as [
		Model<Api>,
		{ systemPrompt: string; messages: Array<{ role: string; content: Array<{ text: string }> }> },
		{ maxTokens: number; signal: AbortSignal; cacheRetention: string; disableContinuation: boolean },
	];
	assert.equal(sentModel, model);
	assert.equal(sentContext.systemPrompt, SYSTEM_PROMPT);
	assert.ok(sentContext.messages[0]?.content[0]?.text.includes("Should I commit?"));
	assert.equal(sentOptions.maxTokens, MAX_OUTPUT_TOKENS);
	assert.equal(sentOptions.cacheRetention, "none");
	assert.equal(sentOptions.disableContinuation, true);
	assert.ok(sentOptions.signal instanceof AbortSignal);
});

test("requestSuggestion retries once when reasoning exhausts the first budget", async () => {
	const truncated = assistant({
		stopReason: "length",
		content: [{ type: "thinking", thinking: "still thinking" }],
	});
	const complete = assistant({
		stopReason: "stop",
		content: [{ type: "text", text: "Commit it." }],
	});
	const fake = fakeCtx([truncated, complete]);

	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Should I commit?",
		signal: new AbortController().signal,
	});

	assert.deepEqual(result, { ok: true, suggestion: "Commit it." });
	assert.equal(fake.calls.length, 2);
	assert.equal((fake.calls[0]?.[2] as { maxTokens: number }).maxTokens, MAX_OUTPUT_TOKENS);
	assert.equal((fake.calls[1]?.[2] as { maxTokens: number }).maxTokens, RETRY_OUTPUT_TOKENS);
});

test("requestSuggestion caps budgets at the model output limit", async () => {
	const small = { provider: "openai", id: "tiny", maxTokens: 1_000 } as unknown as Model<Api>;
	const fake = fakeCtx([
		assistant({ stopReason: "stop", content: [{ type: "text", text: "Commit." }] }),
	]);
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model: small,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: true, suggestion: "Commit." });
	assert.equal((fake.calls[0]?.[2] as { maxTokens: number }).maxTokens, 1_000);
});

test("requestSuggestion reports a token-limit failure after the retry", async () => {
	const truncated = assistant({
		stopReason: "length",
		content: [{ type: "thinking", thinking: "still thinking" }],
	});
	const fake = fakeCtx([truncated, truncated]);
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Should I commit?",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, {
		ok: false,
		kind: "error",
		message: "suggestion response reached the token limit",
	});
	assert.equal(fake.calls.length, 2);
});

test("requestSuggestion returns a null suggestion for NO_SUGGESTION", async () => {
	const fake = fakeCtx([
		assistant({ content: [{ type: "text", text: "NO_SUGGESTION" }] }),
	]);
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "All done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: true, suggestion: null });
});

test("requestSuggestion reports model errors", async () => {
	const fake = fakeCtx([assistant({ stopReason: "error", errorMessage: "rate limited" })]);
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "error", message: "rate limited" });
});

test("requestSuggestion treats aborted responses as timeouts", async () => {
	const fake = fakeCtx([assistant({ stopReason: "aborted" })]);
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "timeout" });
});

test("requestSuggestion catches thrown errors", async () => {
	const ctx = {
		modelRegistry: {
			streamSimple: () => {
				throw new Error("network down");
			},
		},
	} as unknown as SuggestionCallOptions["ctx"];
	const result = await requestSuggestion({
		ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "error", message: "network down" });
});
