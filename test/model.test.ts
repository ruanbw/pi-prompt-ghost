import assert from "node:assert/strict";
import { test } from "node:test";
import type { Api, Model } from "@earendil-works/pi-ai";
import { parseModelRef, resolveSuggestionModel } from "../src/model.ts";

const model = { provider: "openai", id: "gpt-5-mini" } as unknown as Model<Api>;
const fallback = { provider: "anthropic", id: "claude-sonnet" } as unknown as Model<Api>;

test("parseModelRef splits provider and model id", () => {
	assert.deepEqual(parseModelRef("openai/gpt-5-mini"), { provider: "openai", modelId: "gpt-5-mini" });
	assert.deepEqual(parseModelRef(" openrouter/anthropic/claude-haiku "), {
		provider: "openrouter",
		modelId: "anthropic/claude-haiku",
	});
});

test("parseModelRef rejects session, disabled and malformed values", () => {
	assert.equal(parseModelRef("disabled"), null);
	assert.equal(parseModelRef("session"), null);
	assert.equal(parseModelRef(""), null);
	assert.equal(parseModelRef("   "), null);
	assert.equal(parseModelRef("gpt-5-mini"), null);
	assert.equal(parseModelRef("/gpt-5-mini"), null);
	assert.equal(parseModelRef("openai/"), null);
});

test("resolveSuggestionModel finds the configured model", () => {
	const ctx = {
		model: fallback,
		modelRegistry: {
			find: (provider: string, modelId: string) =>
				provider === "openai" && modelId === "gpt-5-mini" ? model : undefined,
		},
	};
	assert.equal(resolveSuggestionModel(ctx, "openai/gpt-5-mini"), model);
});

test("resolveSuggestionModel falls back to the active model", () => {
	const ctx = {
		model: fallback,
		modelRegistry: { find: () => undefined },
	};
	assert.equal(resolveSuggestionModel(ctx, "openai/missing"), fallback);
	assert.equal(resolveSuggestionModel(ctx, "session"), fallback);
	assert.equal(resolveSuggestionModel(ctx, "disabled"), fallback);
	assert.equal(resolveSuggestionModel(ctx, "malformed"), fallback);
});
