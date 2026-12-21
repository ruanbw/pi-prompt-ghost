import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import {
	DEFAULT_CONFIG,
	globalConfigPath,
	loadConfig,
	projectConfigPath,
	saveGlobalModel,
} from "../src/config.ts";

let root: string;
let globalPath: string;
let projectPath: string;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "pi-prompt-ghost-config-"));
	globalPath = join(root, "agent", "pi-prompt-ghost.json");
	projectPath = join(root, "project", ".pi", "pi-prompt-ghost.json");
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

function writeConfig(path: string, value: unknown): void {
	mkdirSync(join(path, ".."), { recursive: true });
	writeFileSync(path, typeof value === "string" ? value : JSON.stringify(value), "utf8");
}

test("returns defaults when no config files exist", () => {
	assert.deepEqual(loadConfig(root, true, { global: globalPath, project: projectPath }), DEFAULT_CONFIG);
});

test("global config overrides defaults", () => {
	writeConfig(globalPath, { model: "openai/gpt-5-mini" });
	const config = loadConfig(root, true, { global: globalPath, project: projectPath });
	assert.equal(config.model, "openai/gpt-5-mini");
});

test("trusted project config overrides global config", () => {
	writeConfig(globalPath, { model: "openai/gpt-5-mini" });
	writeConfig(projectPath, { model: "anthropic/claude-haiku-4-5" });
	const config = loadConfig(root, true, { global: globalPath, project: projectPath });
	assert.equal(config.model, "anthropic/claude-haiku-4-5");
});

test("untrusted project config is ignored", () => {
	writeConfig(projectPath, { model: "anthropic/claude-haiku-4-5" });
	const config = loadConfig(root, false, { global: globalPath, project: projectPath });
	assert.equal(config.model, "disabled");
});

test("invalid JSON and invalid model values fall back to lower layers", () => {
	writeConfig(globalPath, "{not json");
	writeConfig(projectPath, { model: "   " });
	const config = loadConfig(root, true, { global: globalPath, project: projectPath });
	assert.equal(config.model, "disabled");
});

test("saveGlobalModel creates the file and preserves other keys", () => {
	const agentDir = join(root, "custom-agent");
	const previous = process.env.PI_CODING_AGENT_DIR;
	process.env.PI_CODING_AGENT_DIR = agentDir;
	try {
		assert.equal(globalConfigPath(), join(agentDir, "pi-prompt-ghost.json"));
		writeConfig(globalConfigPath(), { other: true });
		saveGlobalModel("openai/gpt-5-mini");
		const saved = JSON.parse(readFileSync(globalConfigPath(), "utf8"));
		assert.deepEqual(saved, { other: true, model: "openai/gpt-5-mini" });

		saveGlobalModel("");
		const cleared = JSON.parse(readFileSync(globalConfigPath(), "utf8"));
		assert.equal(cleared.model, "disabled");
	} finally {
		if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
		else process.env.PI_CODING_AGENT_DIR = previous;
	}
});

test("projectConfigPath points at .pi/pi-prompt-ghost.json", () => {
	assert.equal(projectConfigPath("/work/demo"), "/work/demo/.pi/pi-prompt-ghost.json");
});
