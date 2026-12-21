import { CustomEditor, type CustomEditorOptions } from "@earendil-works/pi-coding-agent";
import { matchesKey } from "@earendil-works/pi-tui";
import { withGhostText } from "./render.ts";

export interface GhostEditorCallbacks {
	/** Called after the ghost text was inserted into the editor. */
	onAccept?(suggestion: string): void;
	/** Called when the user dismisses the ghost text. */
	onDismiss?(): void;
	/** Called on user input while no suggestion is shown (a generation may be pending). */
	onInput?(): void;
}

export interface GhostEditorOptions extends CustomEditorOptions {
	callbacks?: GhostEditorCallbacks;
}

/**
 * Pi editor that can show a dim next-prompt suggestion after the cursor.
 * The suggestion is only visible while the editor is empty; once the user
 * types or accepts it, it stays hidden until the editor is empty again.
 */
export class GhostTextEditor extends CustomEditor {
	private suggestion: string | null = null;
	private suppressed = false;
	private readonly callbacks: GhostEditorCallbacks | undefined;

	constructor(
		tui: ConstructorParameters<typeof CustomEditor>[0],
		theme: ConstructorParameters<typeof CustomEditor>[1],
		keybindings: ConstructorParameters<typeof CustomEditor>[2],
		options: GhostEditorOptions = {},
	) {
		const { callbacks, ...editorOptions } = options;
		super(tui, theme, keybindings, editorOptions);
		this.callbacks = callbacks;
	}

	setSuggestion(suggestion: string | null): void {
		this.suggestion = suggestion;
		this.suppressed = suggestion !== null && this.getText() !== "";
		this.tui.requestRender();
	}

	hasSuggestion(): boolean {
		return this.suggestion !== null;
	}

	clearGhost(): void {
		this.suggestion = null;
		this.suppressed = false;
		this.tui.requestRender();
	}

	override handleInput(data: string): void {
		if (this.suggestion && !this.suppressed && !this.isShowingAutocomplete()) {
			if (matchesKey(data, "right") || matchesKey(data, "tab")) {
				const accepted = this.suggestion;
				this.insertTextAtCursor(accepted);
				this.callbacks?.onAccept?.(accepted);
				return;
			}
			if (matchesKey(data, "escape")) {
				this.clearGhost();
				this.callbacks?.onDismiss?.();
				return;
			}
		} else if (!this.suggestion) {
			this.callbacks?.onInput?.();
		}

		super.handleInput(data);
		this.syncSuppressed();
	}

	override setText(text: string): void {
		super.setText(text);
		this.syncSuppressed();
	}

	override insertTextAtCursor(text: string): void {
		super.insertTextAtCursor(text);
		this.syncSuppressed();
	}

	override render(width: number): string[] {
		const lines = super.render(width);
		if (!this.suggestion || this.suppressed || !this.focused || this.isShowingAutocomplete()) {
			return lines;
		}
		return withGhostText(lines, width, this.suggestion);
	}

	private syncSuppressed(): void {
		if (!this.suggestion) return;
		const suppressed = this.getText() !== "";
		if (suppressed === this.suppressed) return;
		this.suppressed = suppressed;
		this.tui.requestRender();
	}
}
