import assert from "node:assert/strict";
import { test } from "node:test";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { SuggestionCallResult } from "../src/client.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
import {
	MAX_ASSISTANT_TAIL_CHARS,
	SuggestionGenerator,
	type GeneratorContext,
	type GeneratorStatus,
} from "../src/generator.ts";

const model = { provider: "openai", id: "gpt-5-mini" } as unknown as Model<Api>;

function fakeContext(overrides: { find?: () => Model<Api> | undefined; model?: Model<Api> | undefined } = {}) {
	const ctx = {
		model: "model" in overrides ? overrides.model : model,
		modelRegistry: {
			find: overrides.find ?? (() => model),
		},
		sessionManager: { getSessionId: () => "session-1" },
	} as unknown as GeneratorContext;
	return ctx;
}

function collect() {
	const statuses: GeneratorStatus[] = [];
	return { statuses, callbacks: { onStatus: (status: GeneratorStatus) => statuses.push(status) } };
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((r) => {
		resolve = r;
	});
	return { promise, resolve };
}

test("disabled model reports idle without calling the model", () => {
	let called = false;
	const generator = new SuggestionGenerator({
		request: async () => {
			called = true;
			return { ok: true, suggestion: "Commit." };
		},
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "disabled", "Done.", callbacks);
	assert.equal(called, false);
	assert.deepEqual(statuses, [{ state: "idle" }]);
});

test("empty assistant text reports idle without calling the model", () => {
	let called = false;
	const generator = new SuggestionGenerator({
		request: async () => {
			called = true;
			return { ok: true, suggestion: "Commit." };
		},
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "   ", callbacks);
	assert.equal(called, false);
	assert.deepEqual(statuses, [{ state: "idle" }]);
});

test("successful generation reports generating then ready", async () => {
	let seenTail = "";
	const generator = new SuggestionGenerator({
		request: async (opts) => {
			seenTail = opts.assistantTail;
			return { ok: true, suggestion: "Commit and push." };
		},
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Should I commit?", callbacks);
	await flush();
	assert.equal(seenTail, "Should I commit?");
	assert.deepEqual(statuses, [
		{ state: "generating" },
		{ state: "ready", suggestion: "Commit and push." },
	]);
});

test("only the tail of a long assistant message is sent", async () => {
	let seenTail = "";
	const generator = new SuggestionGenerator({
		request: async (opts) => {
			seenTail = opts.assistantTail;
			return { ok: true, suggestion: "Next." };
		},
	});
	const long = `${"x".repeat(MAX_ASSISTANT_TAIL_CHARS + 100)}END`;
	const { callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", long, callbacks);
	await flush();
	assert.equal(seenTail.length, MAX_ASSISTANT_TAIL_CHARS);
	assert.ok(seenTail.endsWith("END"));
});

test("NO_SUGGESTION reports idle", async () => {
	const generator = new SuggestionGenerator({
		request: async () => ({ ok: true, suggestion: null }),
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "All done.", callbacks);
	await flush();
	assert.deepEqual(statuses, [{ state: "generating" }, { state: "idle" }]);
});

test("failure warnings are suppressed within the same session and model", async () => {
	const generator = new SuggestionGenerator({
		request: async () => ({ ok: false, kind: "error", message: "boom" }),
	});
	const first = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", first.callbacks);
	await flush();
	assert.deepEqual(first.statuses.at(-1), { state: "failed", kind: "error", shouldNotify: true });

	const second = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done again.", second.callbacks);
	await flush();
	assert.deepEqual(second.statuses.at(-1), { state: "failed", kind: "error", shouldNotify: false });

	const otherModel = collect();
	generator.start(fakeContext(), "anthropic/claude-haiku", "Done again.", otherModel.callbacks);
	await flush();
	assert.deepEqual(otherModel.statuses.at(-1), { state: "failed", kind: "error", shouldNotify: true });
});

test("a successful suggestion re-arms failure warnings", async () => {
	let shouldFail = true;
	const generator = new SuggestionGenerator({
		request: async () => (shouldFail ? { ok: false, kind: "error" } : { ok: true, suggestion: "Next." }),
	});
	const { callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", callbacks);
	await flush();

	shouldFail = false;
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", callbacks);
	await flush();

	shouldFail = true;
	const failed = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", failed.callbacks);
	await flush();
	assert.deepEqual(failed.statuses.at(-1), { state: "failed", kind: "error", shouldNotify: true });
});

test("dismiss aborts the request and drops the late result", async () => {
	const pending = deferred<SuggestionCallResult>();
	let seenSignal: AbortSignal | undefined;
	const generator = new SuggestionGenerator({
		request: async (opts) => {
			seenSignal = opts.signal;
			return pending.promise;
		},
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", callbacks);
	generator.dismiss();
	assert.equal(seenSignal?.aborted, true);
	pending.resolve({ ok: true, suggestion: "Late." });
	await flush();
	assert.deepEqual(statuses, [{ state: "generating" }]);
});

test("starting a new generation cancels the previous one", async () => {
	const pending = deferred<SuggestionCallResult>();
	let calls = 0;
	const generator = new SuggestionGenerator({
		request: async () => {
			calls++;
			if (calls === 1) return pending.promise;
			return { ok: true, suggestion: "Second." };
		},
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "First.", callbacks);
	generator.start(fakeContext(), "openai/gpt-5-mini", "Second.", callbacks);
	pending.resolve({ ok: true, suggestion: "First late." });
	await flush();
	assert.deepEqual(statuses, [
		{ state: "generating" },
		{ state: "generating" },
		{ state: "ready", suggestion: "Second." },
	]);
});

test("a slow request times out", async () => {
	const generator = new SuggestionGenerator({
		timeoutMs: 10,
		request: (opts) =>
			new Promise<SuggestionCallResult>((resolve) => {
				opts.signal.addEventListener("abort", () => resolve({ ok: false, kind: "timeout" }), { once: true });
			}),
	});
	const { statuses, callbacks } = collect();
	generator.start(fakeContext(), "openai/gpt-5-mini", "Done.", callbacks);
	await new Promise((resolve) => setTimeout(resolve, 40));
	assert.deepEqual(statuses.at(-1), { state: "failed", kind: "timeout", shouldNotify: true });
});

test("unresolvable model reports model-unavailable", () => {
	const generator = new SuggestionGenerator();
	const ctx = fakeContext({ model: undefined, find: () => undefined });
	const { statuses, callbacks } = collect();
	generator.start(ctx, "openai/missing", "Done.", callbacks);
	assert.deepEqual(statuses, [{ state: "failed", kind: "model-unavailable", shouldNotify: true }]);
});
