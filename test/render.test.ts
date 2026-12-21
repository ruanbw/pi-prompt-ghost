import assert from "node:assert/strict";
import { test } from "node:test";
import { CURSOR_MARKER, Editor, visibleWidth } from "@earendil-works/pi-tui";
import { withGhostText } from "../src/render.ts";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

function editorWith(text: string, focused = true): Editor {
	const editor = new Editor(
		{ terminal: { rows: 24 }, requestRender() {} } as never,
		{ borderColor: (value: string) => value } as never,
	);
	editor.setText(text);
	editor.focused = focused;
	return editor;
}

test("appends ghost text after the cursor and keeps other lines untouched", () => {
	const lines = editorWith("").render(40);
	const original = [...lines];
	const rendered = withGhostText(lines, 40, "Commit and push");

	assert.equal(rendered.length, original.length);
	assert.equal(rendered[0], original[0]);
	assert.equal(rendered[2], original[2]);
	assert.ok(rendered[1]?.includes(CURSOR_MARKER));
	assert.ok(rendered[1]?.includes(`${DIM}Commit and push${RESET}`));
	assert.ok(visibleWidth(rendered[1] ?? "") <= 40);
});

test("returns lines unchanged without ghost text or cursor marker", () => {
	const lines = editorWith("").render(40);
	assert.deepEqual(withGhostText(lines, 40, null), lines);
	assert.deepEqual(withGhostText(lines, 40, ""), lines);

	const unfocused = editorWith("", false).render(40);
	assert.deepEqual(withGhostText(unfocused, 40, "Commit"), unfocused);
});

test("wraps a long ghost suggestion within the editor width", () => {
	const lines = editorWith("").render(24);
	const ghost = "This is a fairly long next prompt suggestion that must wrap cleanly";
	const rendered = withGhostText(lines, 24, ghost);

	for (const line of rendered) {
		assert.ok(visibleWidth(line) <= 24, `line exceeds width: ${JSON.stringify(line)}`);
	}
	assert.ok(rendered.length > lines.length);
	const joined = rendered.join("");
	assert.ok(joined.includes("fairly long"));
});

test("wide-character ghost suggestions stay within the editor width", () => {
	const lines = editorWith("").render(20);
	const rendered = withGhostText(lines, 20, "继续检查中文宽字符的预测文字是否截断正确");
	for (const line of rendered) {
		assert.ok(visibleWidth(line) <= 20, `line exceeds width: ${JSON.stringify(line)}`);
	}
});
