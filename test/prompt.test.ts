import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPrompt, NO_SUGGESTION, normalizeSuggestion, SYSTEM_PROMPT } from "../src/prompt.ts";

test("buildPrompt wraps the assistant tail in a tagged block", () => {
	const prompt = buildPrompt("Done. Should I commit?");
	assert.match(prompt, /^<last_assistant_message>\n/);
	assert.match(prompt, /\n<\/last_assistant_message>\n\nUser's next message:$/);
	assert.ok(prompt.includes("Done. Should I commit?"));
});

test("buildPrompt guards @ mentions with a zero-width space", () => {
	const prompt = buildPrompt("Updated @file.ts and @README.md");
	assert.ok(prompt.includes("\u200B@file.ts"));
	assert.ok(prompt.includes("\u200B@README.md"));
	assert.equal(prompt.replaceAll("\u200B@", "").includes("@"), false);
});

test("normalizeSuggestion trims, strips outer quotes, and collapses whitespace", () => {
	assert.equal(normalizeSuggestion('  "Commit   and\tpush"  '), "Commit and push");
	assert.equal(normalizeSuggestion("'Run it yourself.'"), "Run it yourself.");
	assert.equal(normalizeSuggestion("Line one\nline two"), "Line one line two");
});

test("normalizeSuggestion drops empty output and the NO_SUGGESTION sentinel", () => {
	assert.equal(normalizeSuggestion(""), null);
	assert.equal(normalizeSuggestion("   \n "), null);
	assert.equal(normalizeSuggestion(NO_SUGGESTION), null);
	assert.equal(normalizeSuggestion('"NO_SUGGESTION"'), null);
	assert.equal(normalizeSuggestion("no suggestion"), null);
	assert.equal(normalizeSuggestion("NO_SUGGESTION\nbecause reasons"), null);
});

test("normalizeSuggestion removes the mention guard", () => {
	assert.equal(normalizeSuggestion("Check \u200B@file.ts"), "Check @file.ts");
});

test("normalizeSuggestion caps runaway output by graphemes", () => {
	const long = "a".repeat(2_500);
	assert.equal(normalizeSuggestion(long)?.length, 2_000);

	const emoji = "👍".repeat(2_100);
	const capped = normalizeSuggestion(emoji);
	assert.ok(capped);
	assert.equal(Array.from(capped).length, 2_000);
});

test("SYSTEM_PROMPT mentions the sentinel", () => {
	assert.ok(SYSTEM_PROMPT.includes(NO_SUGGESTION));
});
