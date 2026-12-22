/**
 * pi-prompt-ghost — ghost-text next-prompt suggestions for the pi coding agent.
 *
 * After an agent run settles in the interactive TUI, a cheap model predicts
 * the user's next message and the editor shows it as dim ghost text. Tab or
 * Right Arrow inserts it; Escape dismisses it.
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { loadConfig, saveGlobalModel } from "./config.ts";
import { GhostTextEditor, type GhostEditorCallbacks } from "./editor.ts";
import { SuggestionGenerator, type GeneratorStatus } from "./generator.ts";
import type { SuggestionFailureKind } from "./client.ts";
import { collectUserPrompts, extractLastAssistantText } from "./session.ts";

interface RuntimeState {
	lifecycleId: number;
	pending: boolean;
	ctx?: ExtensionContext;
	editor?: GhostTextEditor;
	generator: SuggestionGenerator;
}

function formatFailureWarning(kind: SuggestionFailureKind, modelRef: string): string {
	switch (kind) {
		case "timeout":
			return `Prompt suggestion timed out (${modelRef}).`;
		case "model-unavailable":
			return `Prompt suggestion model not found: ${modelRef}.`;
		default:
			return `Prompt suggestion failed (${modelRef}).`;
	}
}

function modelOptions(ctx: ExtensionContext): string[] {
	const scoped = ctx.scopedModels.map((entry) => `${entry.model.provider}/${entry.model.id}`);
	const source = scoped.length > 0
		? scoped
		: ctx.modelRegistry.getAvailable().map((model) => `${model.provider}/${model.id}`);
	return [...new Set(source)];
}

export interface ExtensionDeps {
	generator?: SuggestionGenerator;
}

export default function piPromptGhost(pi: ExtensionAPI, deps: ExtensionDeps = {}): void {
	const state: RuntimeState = {
		lifecycleId: 0,
		pending: false,
		generator: deps.generator ?? new SuggestionGenerator(),
	};

	const invalidate = (ctx: ExtensionContext) => {
		state.pending = false;
		state.generator.dismiss();
		state.editor?.clearGhost();
	};

	const callbacks: GhostEditorCallbacks = {
		onAccept: () => {
			state.pending = false;
			state.generator.dismiss();
		},
		onDismiss: () => {
			state.pending = false;
			state.generator.dismiss();
			state.editor?.clearGhost();
		},
		onInput: () => {
			if (!state.pending) return;
			state.pending = false;
			state.generator.dismiss();
		},
	};

	const handleStatus = (
		status: GeneratorStatus,
		ctx: ExtensionContext,
		lifecycleId: number,
		modelRef: string,
	): void => {
		if (lifecycleId !== state.lifecycleId) return;
		switch (status.state) {
			case "generating":
				state.pending = true;
				break;
			case "ready":
				state.pending = false;
				if (ctx.ui.getEditorText() === "" && state.editor) {
					state.editor.setSuggestion(status.suggestion);
				}
				break;
			case "failed":
				state.pending = false;
				if (status.shouldNotify) {
					ctx.ui.notify(formatFailureWarning(status.kind, modelRef), "warning");
				}
				break;
			case "idle":
				state.pending = false;
				break;
		}
	};

	const installEditor = (ctx: ExtensionContext): void => {
		let first = true;
		ctx.ui.setEditorComponent((tui, theme, keybindings) => {
			// Pi calls the factory once for the main editor, then again for forms.
			if (!first) return new GhostTextEditor(tui, theme, keybindings);
			first = false;
			const editor = new GhostTextEditor(tui, theme, keybindings, { callbacks });
			for (const prompt of collectUserPrompts(ctx.sessionManager.getBranch())) {
				editor.addToHistory(prompt);
			}
			state.editor = editor;
			return editor;
		});
	};

	pi.on("session_start", (_event, ctx) => {
		state.lifecycleId++;
		state.pending = false;
		state.editor = undefined;
		state.ctx = ctx;
		state.generator.reset();
		if (ctx.mode !== "tui") return;
		installEditor(ctx);
	});

	pi.on("agent_start", (_event, ctx) => {
		invalidate(ctx);
	});

	pi.on("agent_settled", (_event, ctx) => {
		if (ctx.mode !== "tui" || !state.editor) return;

		const config = loadConfig(ctx.cwd, ctx.isProjectTrusted());
		if (config.model === "disabled") return;
		if (ctx.ui.getEditorText() !== "") return;

		const lastAssistant = extractLastAssistantText(ctx.sessionManager.getBranch());
		if (!lastAssistant) return;

		const lifecycleId = state.lifecycleId;
		state.generator.start(ctx, config.model, lastAssistant, {
			onStatus: (status) => handleStatus(status, ctx, lifecycleId, config.model),
		});
	});

	pi.on("session_tree", (_event, ctx) => {
		invalidate(ctx);
	});

	pi.on("session_shutdown", (_event, ctx) => {
		state.lifecycleId++;
		state.pending = false;
		state.generator.reset();
		state.editor?.clearGhost();
		state.editor = undefined;
		state.ctx = undefined;
	});

	pi.registerCommand("ghost-model", {
		description: "Choose the model used for ghost-text next-prompt suggestions",
		handler: async (_args, ctx) => {
			const current = loadConfig(ctx.cwd, ctx.isProjectTrusted()).model;
			const options = ["session", "disabled", ...modelOptions(ctx)];
			if (!options.includes(current)) options.push(current);
			const choice = await ctx.ui.select(`Suggestion model (current: ${current})`, options);
			if (!choice) return;
			saveGlobalModel(choice);
			invalidate(ctx);
			ctx.ui.notify(
				choice === "disabled"
					? "Prompt suggestions disabled."
					: choice === "session"
						? "Suggestion model set to the active session model."
						: `Suggestion model set to ${choice}.`,
				"info",
			);
		},
	});
}
