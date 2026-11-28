// Keeps what each agent reads of the plugin in step: a version bumped in one manifest only would
// leave the users of the others without the update.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { TEMPLATE_EXTENSIONS } from "../plugins/djlint/scripts/lint.mjs";

const repo = path.join(import.meta.dirname, "..");
const plugin = path.join(repo, "plugins", "djlint");

/**
 * @param file - A path in the repository.
 * @returns The JSON in it, as an object.
 */
function read(file: string): Record<string, unknown> {
  const json: unknown = JSON.parse(readFileSync(path.join(repo, file), "utf8"));
  assert.ok(typeof json === "object" && json !== null, `${file} holds no object`);
  return { ...json };
}

const manifests = {
  claude: read("plugins/djlint/.claude-plugin/plugin.json"),
  codex: read("plugins/djlint/.codex-plugin/plugin.json"),
  copilot: read("plugins/djlint/.github/plugin/plugin.json"),
  gemini: read("gemini-extension.json"),
  // What OpenCode installs from Git.
  opencode: read("package.json"),
};

test("every manifest has the same name, version and description", () => {
  const [entry] = [read(".claude-plugin/marketplace.json")["plugins"]].flat();
  for (const [agent, manifest] of Object.entries({ ...manifests, marketplace: entry })) {
    const { claude } = manifests;
    assert.ok(typeof manifest === "object" && manifest !== null);
    assert.ok("name" in manifest && "description" in manifest);
    // OpenCode names the plugin by the id it exports.
    if (agent !== "opencode") {
      assert.equal(manifest.name, claude["name"], agent);
    }
    assert.equal(manifest.description, claude["description"], agent);
    if (agent !== "marketplace") {
      assert.ok("version" in manifest);
      assert.equal(manifest.version, claude["version"], agent);
    }
  }
});

test("the language server of Claude Code takes the templates the hooks lint", () => {
  const servers = manifests.claude["lspServers"];
  assert.ok(typeof servers === "object" && servers !== null && "djlint" in servers);
  const { djlint } = servers;
  assert.ok(typeof djlint === "object" && djlint !== null && "extensionToLanguage" in djlint);
  const { extensionToLanguage } = djlint;
  assert.ok(typeof extensionToLanguage === "object" && extensionToLanguage !== null);
  assert.deepEqual(
    Object.keys(extensionToLanguage).toSorted(),
    [...TEMPLATE_EXTENSIONS].toSorted(),
  );
});

test("every hook runs the script for its agent", () => {
  const hooks = [
    ["codex", plugin, path.join(plugin, "hooks", "codex.json")],
    ["copilot", plugin, path.join(plugin, "hooks", "copilot.json")],
    ["gemini", repo, path.join(repo, "hooks", "hooks.json")],
  ] as const;
  for (const [agent, root, file] of hooks) {
    const commands = [
      ...readFileSync(file, "utf8").matchAll(
        /"command": "node \\"(?<script>[^\\]+)\\" (?<arg>\w+)"/gu,
      ),
    ];
    assert.equal(commands.length, 1, agent);
    const { arg = "", script = "" } = commands[0]?.groups ?? {};
    assert.equal(arg, agent);
    const relative = script
      .replace(/^\$\{(?:PLUGIN_ROOT|extensionPath)\}/u, "")
      .split(/\$\{\/\}/u)
      .join("/");
    assert.ok(existsSync(path.join(root, relative)), script);
  }
  for (const agent of ["codex", "copilot"] as const) {
    assert.equal(manifests[agent]["hooks"], `./hooks/${agent}.json`);
  }
});

test("Gemini CLI gets the same skill as the plugin", () => {
  // Gemini CLI reads skills from the root of the extension, which is the repository.
  assert.equal(
    readFileSync(path.join(repo, "skills", "djlint", "SKILL.md"), "utf8"),
    readFileSync(path.join(plugin, "skills", "djlint", "SKILL.md"), "utf8"),
  );
});
