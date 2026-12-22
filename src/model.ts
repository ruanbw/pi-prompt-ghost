import type { Api, Model } from "@earendil-works/pi-ai";

export interface ModelRef {
	provider: string;
	modelId: string;
}

export interface ModelLookup {
	modelRegistry: {
		find(provider: string, modelId: string): Model<Api> | undefined;
	};
	model: Model<Api> | undefined;
}

export const SESSION_MODEL = "session";
export const DISABLED_MODEL = "disabled";

/** Parse `provider/model-id`; returns null for `session`, `disabled` or malformed values. */
export function parseModelRef(value: string): ModelRef | null {
	const trimmed = value.trim();
	if (!trimmed || trimmed === DISABLED_MODEL || trimmed === SESSION_MODEL) return null;
	const slash = trimmed.indexOf("/");
	if (slash <= 0 || slash === trimmed.length - 1) return null;
	return {
		provider: trimmed.slice(0, slash),
		modelId: trimmed.slice(slash + 1),
	};
}

/**
 * Resolve the configured suggestion model. `session`, a missing/malformed
 * reference, or an unknown model falls back to the active session model.
 */
export function resolveSuggestionModel(
	ctx: ModelLookup,
	modelRef: string,
): Model<Api> | undefined {
	const ref = parseModelRef(modelRef);
	if (ref) {
		const found = ctx.modelRegistry.find(ref.provider, ref.modelId);
		if (found) return found;
	}
	return ctx.model;
}
