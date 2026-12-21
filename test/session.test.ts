import assert from "node:assert/strict";
import { test } from "node:test";
import { collectUserPrompts, extractLastAssistantText } from "../src/session.ts";

const assistant = (text: string, stopReason = "stop") => ({
	type: "message",
	message: { role: "assistant", stopReason, content: [{ type: "text", text }] },
});

const user = (text: string) => ({
	type: "message",
	message: { role: "user", content: [{ type: "text", text }] },
});

test("returns the last assistant text", () => {
	const entries = [user("hi"), assistant("first"), user("again"), assistant("Done. Commit?")];
	assert.equal(extractLastAssistantText(entries), "Done. Commit?");
});

test("joins text blocks and ignores non-text blocks", () => {
	const entries = [
		{
			type: "message",
			message: {
				role: "assistant",
				stopReason: "stop",
				content: [
					{ type: "thinking", text: "hidden" },
					{ type: "text", text: "line one" },
					{ type: "text", text: "line two" },
				],
			},
		},
	];
	assert.equal(extractLastAssistantText(entries), "line one\nline two");
});

test("returns null when the run was aborted or errored", () => {
	assert.equal(extractLastAssistantText([user("hi"), assistant("partial", "aborted")]), null);
	assert.equal(extractLastAssistantText([user("hi"), assistant("boom", "error")]), null);
});

test("returns null when there is no assistant message or no text", () => {
	assert.equal(extractLastAssistantText([]), null);
	assert.equal(extractLastAssistantText([user("hi")]), null);
	assert.equal(extractLastAssistantText([assistant("   ")]), null);
});

test("skips non-message entries", () => {
	const entries = [
		{ type: "custom", message: { role: "assistant", stopReason: "stop", content: "nope" } },
		assistant("real"),
	];
	assert.equal(extractLastAssistantText(entries), "real");
});

test("collectUserPrompts gathers user text in order", () => {
	const entries = [
		user("first"),
		assistant("reply"),
		user("  second  "),
		{ type: "custom" },
		user(""),
	];
	assert.deepEqual(collectUserPrompts(entries), ["first", "second"]);
});
