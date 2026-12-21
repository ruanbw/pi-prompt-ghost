import { CURSOR_MARKER, wrapTextWithAnsi } from "@earendil-works/pi-tui";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

/**
 * Append dim ghost text to the editor line that carries the cursor, wrapping
 * to `width`. Returns the input array unchanged when there is no ghost or the
 * cursor line cannot be found (e.g. the editor is not focused).
 */
export function withGhostText(lines: string[], width: number, ghost: string | null): string[] {
	if (!ghost) return lines;
	const cursorLine = lines.findIndex((line) => line.includes(CURSOR_MARKER));
	if (cursorLine === -1) return lines;

	const base = lines[cursorLine] ?? "";
	const combined = `${base.trimEnd()}${DIM}${ghost}${RESET}`;
	const wrapped = wrapTextWithAnsi(combined, width);
	return [...lines.slice(0, cursorLine), ...wrapped, ...lines.slice(cursorLine + 1)];
}
