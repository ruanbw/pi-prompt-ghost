import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface PromptGhostConfig {
	/** `session` uses the active session model, `disabled` turns suggestions off, otherwise `provider/model-id`. */
	model: string;
}

export const DEFAULT_CONFIG: PromptGhostConfig = {
	model: "session",
};

export const CONFIG_FILE_NAME = "pi-prompt-ghost.json";

export function agentDir(): string {
	return process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi", "agent");
}

export function globalConfigPath(): string {
	return join(agentDir(), CONFIG_FILE_NAME);
}

export function projectConfigPath(cwd: string): string {
	return join(cwd, ".pi", CONFIG_FILE_NAME);
}

function readJsonObject(path: string): Record<string, unknown> | undefined {
	try {
		const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
		return parsed as Record<string, unknown>;
	} catch {
		return undefined;
	}
}

function applyLayer(
	base: PromptGhostConfig,
	layer: Record<string, unknown> | undefined,
): PromptGhostConfig {
	const model = layer?.model;
	if (typeof model !== "string") return base;
	const trimmed = model.trim();
	return trimmed ? { ...base, model: trimmed } : base;
}

export interface ConfigPaths {
	global?: string;
	project?: string;
}

/**
 * Resolve config as defaults <- global file <- project file.
 * The project file is ignored unless the project is trusted.
 */
export function loadConfig(
	cwd: string,
	projectTrusted: boolean,
	paths: ConfigPaths = {},
): PromptGhostConfig {
	const globalPath = paths.global ?? globalConfigPath();
	const projectPath = paths.project ?? projectConfigPath(cwd);

	let config = applyLayer(DEFAULT_CONFIG, readJsonObject(globalPath));
	if (projectTrusted) {
		config = applyLayer(config, readJsonObject(projectPath));
	}
	return config;
}

/** Persist the model choice in the global config, keeping unrelated keys. */
export function saveGlobalModel(model: string): void {
	const path = globalConfigPath();
	const existing = readJsonObject(path) ?? {};
	const trimmed = model.trim();
	const next = { ...existing, model: trimmed || DEFAULT_CONFIG.model };
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, "utf8");
}
