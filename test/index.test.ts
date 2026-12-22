import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { GhostTextEditor } from "../src/editor.ts";
import { SuggestionGenerator } from "../src/generator.ts";
import piPromptGhost from "../src/index.ts";

const delay = (ms = 20) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(predicate: () => boolean, timeoutMs = 1_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (predicate()) return;
		await delay(5);
	}
}
const model = { provider: "openai", id: "gpt-5-mini" } as unknown as Model<Api>;

let root: string;
let cwd: string;
let agentDir: string;
let previousAgentDir: string | undefined;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "pi-prompt-ghost-index-"));
	cwd = join(root, "project");
	agentDir = join(root, "agent");
	mkdirSync(join(cwd, ".pi"), { recursive: true });
	mkdirSync(agentDir, { recursive: true });
	previousAgentDir = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = agentDir;
});

afterEach(() => {
	if (previousAgentDir === undefined) delete process.env.PI_CODING_AGENT_DIR;
	else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
	rmSync(root, { recursive: true, force: true });
});

function writeProjectModel(value: string): void {
	writeFileSync(join(cwd, ".pi", "pi-prompt-ghost.json"), JSON.stringify({ model: value }), "utf8");
}

type Handler = (event: unknown, ctx: ExtensionContext) => unknown;

function setup(options: { mode?: ExtensionContext["mode"]; response?: () => Promise<unknown> } = {}) {
	const handlers = new Map<string, Handler[]>();
	const commands = new Map<string, { handler: (args: string, ctx: ExtensionContext) => Promise<void> }>();
	const pi = {
		on: (event: string, handler: Handler) => {
			handlers.set(event, [...(handlers.get(event) ?? []), handler]);
			return () => {};
		},
		registerCommand: (name: string, command: { handler: (args: string, ctx: ExtensionContext) => Promise<void> }) => {
			commands.set(name, command);
		},
	} as unknown as ExtensionAPI;

	const statuses: Array<string | undefined> = [];
	const notices: Array<{ message: string; type?: string }> = [];
	let editorFactory: ((tui: never, theme: never, keybindings: never) => GhostTextEditor) | undefined;
	let editor: GhostTextEditor | undefined;
	let selectResult: string | undefined;

	const ctx = {
		mode: options.mode ?? "tui",
		cwd,
		model,
		scopedModels: [{ model }],
		isProjectTrusted: () => true,
		sessionManager: {
			getBranch: () => [
				{ type: "message", message: { role: "user", content: [{ type: "text", text: "hi" }] } },
				{
					type: "message",
					message: {
						role: "assistant",
						stopReason: "stop",
						content: [{ type: "text", text: "Done. Should I commit?" }],
					},
				},
			],
			getSessionId: () => "session-1",
		},
		modelRegistry: {
			find: (provider: string, modelId: string) =>
				provider === "openai" && modelId === "gpt-5-mini" ? model : undefined,
			getAvailable: () => [model],
			streamSimple: () => ({
				result:
					options.response ??
					(async () => ({
						stopReason: "stop",
						content: [{ type: "text", text: "Commit and push" }],
					})),
			}),
		},
		ui: {
			setStatus: (_key: string, text: string | undefined) => statuses.push(text),
			notify: (message: string, type?: string) => notices.push({ message, type }),
			getEditorText: () => editor?.getText() ?? "",
			setEditorComponent: (factory: typeof editorFactory) => {
				editorFactory = factory;
			},
			select: async () => selectResult,
		},
	} as unknown as ExtensionContext;

	const fire = async (event: string) => {
		for (const handler of handlers.get(event) ?? []) await handler({ type: event }, ctx);
	};

	const installEditor = () => {
		assert.ok(editorFactory, "editor factory should be installed");
		const created = editorFactory(
			{ terminal: { rows: 24 }, requestRender() {} } as never,
			{ borderColor: (value: string) => value } as never,
			{ matches: () => false } as never,
		);
		created.focused = true;
		editor = created;
		return created;
	};

	return {
		pi,
		ctx,
		handlers,
		commands,
		statuses,
		notices,
		fire,
		installEditor,
		getEditor: () => editor,
		setSelectResult: (value: string | undefined) => {
			selectResult = value;
		},
	};
}

test("agent_settled generates a ghost suggestion and Tab accepts it", async () => {
	writeProjectModel("openai/gpt-5-mini");
	const fake = setup();
	piPromptGhost(fake.pi);

	await fake.fire("session_start");
	const editor = fake.installEditor();

	await fake.fire("agent_settled");
	await waitFor(() => editor.hasSuggestion());

	assert.equal(editor.hasSuggestion(), true);
	assert.ok(editor.render(40).join("\n").includes("Commit and push"));
	assert.deepEqual(fake.statuses, []);

	editor.handleInput("\t");
	assert.equal(editor.getText(), "Commit and push");
	assert.equal(editor.hasSuggestion(), true);
});

test("default config uses the active session model", async () => {
	const fake = setup();
	piPromptGhost(fake.pi);

	await fake.fire("session_start");
	const editor = fake.installEditor();

	await fake.fire("agent_settled");
	await waitFor(() => editor.hasSuggestion());

	assert.equal(editor.hasSuggestion(), true);
	assert.ok(editor.render(40).join("\n").includes("Commit and push"));
});

test("no suggestion is generated when the editor already has text", async () => {
	writeProjectModel("openai/gpt-5-mini");
	let calls = 0;
	const generator = new SuggestionGenerator({
		request: async () => {
			calls++;
			return { ok: true, suggestion: "Commit." };
		},
	});
	const fake = setup();
	piPromptGhost(fake.pi, { generator });
	await fake.fire("session_start");
	const editor = fake.installEditor();
	editor.setText("my draft");

	await fake.fire("agent_settled");
	await delay(30);
	assert.equal(calls, 0);
	assert.equal(editor.hasSuggestion(), false);
});

test("non-TUI modes do not install the editor or call the model", async () => {
	writeProjectModel("openai/gpt-5-mini");
	let calls = 0;
	const generator = new SuggestionGenerator({
		request: async () => {
			calls++;
			return { ok: true, suggestion: "Commit." };
		},
	});
	const fake = setup({ mode: "print" });
	piPromptGhost(fake.pi, { generator });

	await fake.fire("session_start");
	await fake.fire("agent_settled");
	await delay(30);

	assert.equal(calls, 0);
	assert.equal(fake.handlers.has("agent_settled"), true);
});

test("agent_start clears a shown suggestion", async () => {
	writeProjectModel("openai/gpt-5-mini");
	const fake = setup();
	piPromptGhost(fake.pi);
	await fake.fire("session_start");
	const editor = fake.installEditor();
	await fake.fire("agent_settled");
	await waitFor(() => editor.hasSuggestion());
	assert.equal(editor.hasSuggestion(), true);

	await fake.fire("agent_start");
	assert.equal(editor.hasSuggestion(), false);
});

test("/ghost-model saves the choice and invalidates the current suggestion", async () => {
	writeProjectModel("openai/gpt-5-mini");
	const fake = setup();
	piPromptGhost(fake.pi);
	await fake.fire("session_start");
	const editor = fake.installEditor();
	await fake.fire("agent_settled");
	await waitFor(() => editor.hasSuggestion());
	assert.equal(editor.hasSuggestion(), true);

	const command = fake.commands.get("ghost-model");
	assert.ok(command);
	fake.setSelectResult("anthropic/claude-haiku");
	await command.handler("", fake.ctx);

	const saved = JSON.parse(readFileSync(join(agentDir, "pi-prompt-ghost.json"), "utf8"));
	assert.equal(saved.model, "anthropic/claude-haiku");
	assert.equal(editor.hasSuggestion(), false);
	assert.ok(fake.notices.some((notice) => notice.message.includes("anthropic/claude-haiku")));
});

test("/ghost-model offers session and disabled options", async () => {
	const fake = setup();
	piPromptGhost(fake.pi);
	await fake.fire("session_start");
	fake.installEditor();

	const command = fake.commands.get("ghost-model");
	assert.ok(command);
	fake.setSelectResult("session");
	await command.handler("", fake.ctx);

	const saved = JSON.parse(readFileSync(join(agentDir, "pi-prompt-ghost.json"), "utf8"));
	assert.equal(saved.model, "session");
	assert.ok(fake.notices.some((notice) => notice.message.includes("active session model")));
});
