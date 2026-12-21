import assert from "node:assert/strict";
import { test } from "node:test";
import { GhostTextEditor, type GhostEditorCallbacks } from "../src/editor.ts";

function makeEditor(callbacks: GhostEditorCallbacks = {}) {
	const tui = {
		terminal: { rows: 24 },
		requestRender() {},
	};
	const theme = { borderColor: (value: string) => value };
	const keybindings = { matches: () => false };
	const editor = new GhostTextEditor(tui as never, theme as never, keybindings as never, { callbacks });
	editor.focused = true;
	return editor;
}

test("setSuggestion shows ghost text in an empty editor", () => {
	const editor = makeEditor();
	editor.setSuggestion("Commit and push");
	assert.equal(editor.hasSuggestion(), true);
	const rendered = editor.render(40).join("\n");
	assert.ok(rendered.includes("Commit and push"));
});

test("typing hides the ghost and clearing the editor restores it", () => {
	const editor = makeEditor();
	editor.setSuggestion("Commit and push");
	editor.handleInput("a");
	assert.equal(editor.getText(), "a");
	assert.ok(!editor.render(40).join("\n").includes("Commit and push"));

	editor.setText("");
	assert.ok(editor.render(40).join("\n").includes("Commit and push"));
});

test("Tab accepts the suggestion without submitting", () => {
	let accepted = "";
	const editor = makeEditor({ onAccept: (value: string) => (accepted = value) });
	editor.setSuggestion("Run the tests");
	editor.handleInput("\t");
	assert.equal(editor.getText(), "Run the tests");
	assert.equal(accepted, "Run the tests");
	const rendered = editor.render(40).join("\n");
	assert.equal(rendered.split("Run the tests").length - 1, 1);
});

test("Right Arrow accepts the suggestion at the end of the editor", () => {
	const editor = makeEditor();
	editor.setSuggestion("Commit");
	editor.handleInput("\x1b[C");
	assert.equal(editor.getText(), "Commit");
});

test("Escape dismisses the suggestion and keeps the draft", () => {
	let dismissed = false;
	const editor = makeEditor({ onDismiss: () => (dismissed = true) });
	editor.setSuggestion("Commit");
	editor.handleInput("\x1b");
	assert.equal(dismissed, true);
	assert.equal(editor.hasSuggestion(), false);
	assert.equal(editor.getText(), "");
});

test("typing while a generation is pending notifies onInput", () => {
	let inputs = 0;
	const editor = makeEditor({ onInput: () => inputs++ });
	editor.handleInput("x");
	assert.equal(inputs, 1);
	assert.equal(editor.getText(), "x");
});

test("clearGhost hides the suggestion", () => {
	const editor = makeEditor();
	editor.setSuggestion("Commit");
	editor.clearGhost();
	assert.equal(editor.hasSuggestion(), false);
	assert.ok(!editor.render(40).join("\n").includes("Commit"));
});
