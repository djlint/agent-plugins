// Runs the hook as the agents do, against stand-ins for djlint, and against the real one when it's on PATH.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  HEADER,
  PATCH,
  a,
  b,
  fake,
  fakeDjlint,
  linted,
  log,
  project,
  root,
  windows,
} from "./fixtures.ts";

const hook = path.join(import.meta.dirname, "..", "plugins", "djlint", "scripts", "hook.mjs");
// Windows spells the variable Path, and would keep it over a PATH beside it.
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"),
);

/**
 * Runs the hook of an agent on an event.
 * @param agent - The argument of the hook.
 * @param event - The event, as the agent sends it.
 * @param env - What to change in the environment.
 * @returns What the hook printed, parsed, or nothing.
 */
function runHook(
  agent: string,
  event: object,
  env: Record<string, string> = {},
): Record<string, unknown> | undefined {
  writeFileSync(log, "");
  const result = spawnSync(process.execPath, [hook, agent], {
    encoding: "utf8",
    env: { ...inherited, FAKE_DJLINT: "findings", FAKE_DJLINT_LOG: log, PATH: fake, ...env },
    input: JSON.stringify(event),
  });
  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
  if (result.stdout === "") {
    return void 0;
  }
  const reply: unknown = JSON.parse(result.stdout);
  assert.ok(typeof reply === "object" && reply !== null);
  return { ...reply };
}

test("codex: lints the templates the patch adds, updates or moves", () => {
  const reply = runHook("codex", {
    cwd: project,
    hook_event_name: "PostToolUse",
    tool_input: { command: PATCH },
    tool_name: "apply_patch",
    tool_response: "Exit code: 0",
  });
  assert.deepEqual(linted(), [a, b]);
  assert.deepEqual(reply, {
    hookSpecificOutput: {
      additionalContext: [
        HEADER,
        `${a}:1:5: H025 Tag seems to be an orphan.`,
        `${b}:1:5: H025 Tag seems to be an orphan.`,
      ].join("\n"),
      hookEventName: "PostToolUse",
    },
  });
});

test("codex: says nothing when only other files changed", () => {
  const reply = runHook("codex", {
    cwd: project,
    tool_input: { command: "*** Begin Patch\n*** Update File: notes.txt\n*** End Patch" },
    tool_name: "apply_patch",
  });
  assert.equal(linted(), void 0);
  assert.equal(reply, void 0);
});

test("copilot: reads the patch of apply_patch and the path of edit and create", () => {
  runHook("copilot", { cwd: project, toolArgs: PATCH, toolName: "apply_patch" });
  assert.deepEqual(linted(), [a, b]);
  const reply = runHook("copilot", {
    cwd: project,
    toolArgs: { new_str: "", old_str: "", path: "templates/a.html" },
    toolName: "edit",
  });
  assert.deepEqual(linted(), [a]);
  assert.deepEqual(reply, {
    additionalContext: `${HEADER}\n${a}:1:5: H025 Tag seems to be an orphan.`,
  });
  // Before 1.0.115, the arguments came as JSON.
  runHook("copilot", { cwd: project, toolArgs: JSON.stringify({ path: b }), toolName: "create" });
  assert.deepEqual(linted(), [b]);
});

test("gemini: takes the absolute path the tool reports, or the one the model gave", () => {
  const reply = runHook("gemini", {
    cwd: project,
    tool_input: { file_path: "elsewhere.html" },
    tool_name: "replace",
    tool_response: { returnDisplay: { filePath: a } },
  });
  assert.deepEqual(linted(), [a]);
  assert.deepEqual(reply, {
    hookSpecificOutput: {
      additionalContext: `${HEADER}\n${a}:1:5: H025 Tag seems to be an orphan.`,
      hookEventName: "AfterTool",
    },
  });
  runHook("gemini", {
    cwd: project,
    tool_input: { file_path: "templates/b.jinja" },
    tool_name: "write_file",
  });
  assert.deepEqual(linted(), [b]);
});

test("says nothing when djLint finds nothing", () => {
  const event = { cwd: project, toolArgs: { path: a }, toolName: "edit" };
  assert.equal(runHook("copilot", event, { FAKE_DJLINT: "clean" }), void 0);
});

test("leaves out findings past the first 30", () => {
  const event = { cwd: project, toolArgs: { path: a }, toolName: "edit" };
  const reply = runHook("copilot", event, { FAKE_DJLINT_COUNT: "32" });
  const lines = String(reply?.["additionalContext"]).split("\n");
  assert.equal(lines.length, 32);
  assert.equal(lines.at(-2), `${a}:30:5: H025 Tag seems to be an orphan.`);
  assert.equal(lines.at(-1), "And 2 more.");
});

test("tells the user when djLint fails", () => {
  const event = { cwd: project, tool_input: { file_path: a }, tool_name: "write_file" };
  assert.deepEqual(runHook("gemini", event, { FAKE_DJLINT: "crash" }), {
    systemMessage: "djLint failed: Error: boom",
  });
});

test("tells the user when djLint isn't on PATH", () => {
  const event = { cwd: project, tool_input: { command: PATCH }, tool_name: "apply_patch" };
  const empty = mkdtempSync(path.join(root, "empty-"));
  assert.deepEqual(runHook("codex", event, { PATH: empty }), {
    systemMessage:
      "djLint isn't on PATH, so the djlint plugin can't lint templates: https://djlint.com/docs/getting-started/#installation",
  });
});

test("runs a djlint script through cmd.exe", { skip: !windows }, () => {
  const event = { cwd: project, toolArgs: { path: a }, toolName: "edit" };
  const reply = runHook("copilot", event, { PATH: fakeDjlint("bat") });
  assert.deepEqual(linted(), [a]);
  assert.deepEqual(reply, {
    additionalContext: `${HEADER}\n${a}:1:5: H025 Tag seems to be an orphan.`,
  });
});

test("rejects an unknown agent", () => {
  const result = spawnSync(process.execPath, [hook, "cursor"], { encoding: "utf8", input: "{}" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage: node hook\.mjs codex\|copilot\|gemini/u);
});

// CI installs djLint, so that this runs there.
const realDjlint = spawnSync("djlint --version", { shell: true }).status === 0;

test("reports the findings of the real djLint", { skip: !realDjlint }, () => {
  const event = { cwd: project, toolArgs: { path: "templates/a.html" }, toolName: "edit" };
  const reply = runHook("copilot", event, { PATH: process.env["PATH"] ?? "" });
  assert.deepEqual(reply, {
    additionalContext: `${HEADER}\n${path.join("templates", "a.html")}:1:5: H025 Tag seems to be an orphan.`,
  });
});
