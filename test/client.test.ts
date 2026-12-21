import assert from "node:assert/strict";
import { test } from "node:test";
import type { Api, Model } from "@earendil-works/pi-ai";
import { MAX_OUTPUT_TOKENS, requestSuggestion, type SuggestionCallOptions } from "../src/client.ts";
import { SYSTEM_PROMPT } from "../src/prompt.ts";

const model = { provider: "openai", id: "gpt-5-mini" } as unknown as Model<Api>;

function fakeCtx(complete: (...args: unknown[]) => Promise<unknown>) {
	const calls: unknown[][] = [];
	const ctx = {
		modelRegistry: {
			complete: (...args: unknown[]) => {
				calls.push(args);
				return complete(...args);
			},
		},
	} as unknown as SuggestionCallOptions["ctx"];
	return { calls, ctx };
}

test("requestSuggestion sends the prompt and normalizes text blocks", async () => {
	const fake = fakeCtx(async () => ({
		stopReason: "stop",
		content: [
			{ type: "thinking", thinking: "hmm" },
			{ type: "text", text: '"Commit' },
			{ type: "text", text: ' it."' },
		],
	}));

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
		{ maxTokens: number; signal: AbortSignal; cacheRetention: string },
	];
	assert.equal(sentModel, model);
	assert.equal(sentContext.systemPrompt, SYSTEM_PROMPT);
	assert.ok(sentContext.messages[0]?.content[0]?.text.includes("Should I commit?"));
	assert.equal(sentOptions.maxTokens, MAX_OUTPUT_TOKENS);
	assert.equal(sentOptions.cacheRetention, "none");
	assert.ok(sentOptions.signal instanceof AbortSignal);
});

test("requestSuggestion returns a null suggestion for NO_SUGGESTION", async () => {
	const fake = fakeCtx(async () => ({
		stopReason: "stop",
		content: [{ type: "text", text: "NO_SUGGESTION" }],
	}));
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "All done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: true, suggestion: null });
});

test("requestSuggestion reports model errors", async () => {
	const fake = fakeCtx(async () => ({ stopReason: "error", errorMessage: "rate limited" }));
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "error", message: "rate limited" });
});

test("requestSuggestion treats aborted responses as timeouts", async () => {
	const fake = fakeCtx(async () => ({ stopReason: "aborted", content: [] }));
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "timeout" });
});

test("requestSuggestion catches thrown errors", async () => {
	const fake = fakeCtx(async () => {
		throw new Error("network down");
	});
	const result = await requestSuggestion({
		ctx: fake.ctx,
		model,
		assistantTail: "Done.",
		signal: new AbortController().signal,
	});
	assert.deepEqual(result, { ok: false, kind: "error", message: "network down" });
});
