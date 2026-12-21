import { GENERATION_TIMEOUT_MS, requestSuggestion, type SuggestionCallOptions } from "./client.ts";
import type { SuggestionFailureKind } from "./client.ts";
import { resolveSuggestionModel, type ModelLookup } from "./model.ts";

/** Only the tail of the assistant message is sent to the suggestion model. */
export const MAX_ASSISTANT_TAIL_CHARS = 8_000;

export type GeneratorStatus =
	| { state: "idle" }
	| { state: "generating" }
	| { state: "ready"; suggestion: string }
	| { state: "failed"; kind: SuggestionFailureKind; shouldNotify: boolean };

export interface GeneratorCallbacks {
	onStatus(status: GeneratorStatus): void;
}

export interface GeneratorContext extends ModelLookup {
	modelRegistry: ModelLookup["modelRegistry"] & SuggestionCallOptions["ctx"]["modelRegistry"];
	sessionManager?: { getSessionId(): string };
}

export type SuggestionRequester = typeof requestSuggestion;

export interface GeneratorOptions {
	timeoutMs?: number;
	request?: SuggestionRequester;
}

interface RunOptions {
	ctx: GeneratorContext;
	modelRef: string;
	model: NonNullable<ReturnType<typeof resolveSuggestionModel>>;
	assistantTail: string;
	id: number;
	abort: AbortController;
	callbacks: GeneratorCallbacks;
}

/**
 * Runs suggestion requests one at a time, drops stale results, and suppresses
 * repeated failure warnings within the same session/model scope.
 */
export class SuggestionGenerator {
	private readonly timeoutMs: number;
	private readonly request: SuggestionRequester;
	private generation = 0;
	private activeAbort: AbortController | null = null;
	private failureScope: string | undefined;
	private failureNotified = false;

	constructor(options: GeneratorOptions = {}) {
		this.timeoutMs = options.timeoutMs ?? GENERATION_TIMEOUT_MS;
		this.request = options.request ?? requestSuggestion;
	}

	/** Start a new generation, cancelling any request already in flight. */
	start(
		ctx: GeneratorContext,
		modelRef: string,
		assistantText: string,
		callbacks: GeneratorCallbacks,
	): void {
		this.dismiss();

		const scope = `${ctx.sessionManager?.getSessionId() ?? ""}|${modelRef}`;
		if (scope !== this.failureScope) {
			this.failureScope = scope;
			this.failureNotified = false;
		}

		if (modelRef === "disabled") {
			callbacks.onStatus({ state: "idle" });
			return;
		}

		const assistantTail = assistantText.trim().slice(-MAX_ASSISTANT_TAIL_CHARS);
		if (!assistantTail) {
			callbacks.onStatus({ state: "idle" });
			return;
		}

		const model = resolveSuggestionModel(ctx, modelRef);
		if (!model) {
			this.reportFailure("model-unavailable", callbacks);
			return;
		}

		const id = ++this.generation;
		const abort = new AbortController();
		this.activeAbort = abort;
		callbacks.onStatus({ state: "generating" });
		void this.run({ ctx, modelRef, model, assistantTail, id, abort, callbacks });
	}

	/** Cancel the in-flight request and invalidate any late result. */
	dismiss(): void {
		this.activeAbort?.abort();
		this.activeAbort = null;
		this.generation++;
	}

	/** Cancel and clear failure suppression, e.g. on session restart. */
	reset(): void {
		this.dismiss();
		this.failureScope = undefined;
		this.failureNotified = false;
	}

	private async run(opts: RunOptions): Promise<void> {
		const { ctx, model, assistantTail, id, abort, callbacks } = opts;
		const requestAbort = new AbortController();
		let timedOut = false;
		let timer: ReturnType<typeof setTimeout> | undefined;

		const onAbort = () => requestAbort.abort();
		abort.signal.addEventListener("abort", onAbort, { once: true });
		if (abort.signal.aborted) onAbort();

		const timeout = new Promise<"timeout">((resolve) => {
			timer = setTimeout(() => {
				timedOut = true;
				requestAbort.abort();
				resolve("timeout");
			}, this.timeoutMs);
		});

		try {
			const call = this.request({
				ctx: { modelRegistry: ctx.modelRegistry },
				model,
				assistantTail,
				signal: requestAbort.signal,
			}).then((result) => ({ kind: "result" as const, result }));

			const outcome = await Promise.race([call, timeout.then(() => ({ kind: "timeout" as const }))]);
			if (id !== this.generation) return;

			if (outcome.kind === "timeout" || timedOut) {
				this.reportFailure("timeout", callbacks);
				return;
			}

			if (!outcome.result.ok) {
				this.reportFailure(outcome.result.kind, callbacks);
				return;
			}

			this.failureNotified = false;
			if (outcome.result.suggestion) {
				callbacks.onStatus({ state: "ready", suggestion: outcome.result.suggestion });
			} else {
				callbacks.onStatus({ state: "idle" });
			}
		} catch {
			if (id !== this.generation) return;
			this.reportFailure("error", callbacks);
		} finally {
			if (timer !== undefined) clearTimeout(timer);
			abort.signal.removeEventListener("abort", onAbort);
			if (this.activeAbort === abort) this.activeAbort = null;
		}
	}

	private reportFailure(kind: SuggestionFailureKind, callbacks: GeneratorCallbacks): void {
		const shouldNotify = !this.failureNotified;
		this.failureNotified = true;
		callbacks.onStatus({ state: "failed", kind, shouldNotify });
	}
}
