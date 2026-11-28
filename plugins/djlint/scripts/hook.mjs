// The hook Codex, Copilot CLI and Gemini CLI run after an edit: `node hook.mjs <agent>`, with the event as JSON on stdin.
import { text } from "node:stream/consumers";

import { lint, patchFiles } from "./lint.mjs";

/** @typedef {{ report?: string, warning?: string }} Result */

/**
 * @param {unknown} value - Anything.
 * @returns {Record<string, unknown>} The value if it's an object, or an empty one.
 */
function asRecord(value) {
  return typeof value === "object" && value !== null ? { ...value } : {};
}

/**
 * @param {unknown} value - Anything.
 * @returns {string[]} The value if it's a path, alone.
 */
function asPaths(value) {
  return typeof value === "string" && value !== "" ? [value] : [];
}

/**
 * Copilot CLI passes the patch of apply_patch as it is, and the arguments of other tools as an object, or as JSON before 1.0.115.
 * @param {Record<string, unknown>} event - The event of the hook.
 * @returns {string[]} The files the tool edited.
 */
function copilotFiles(event) {
  const { toolArgs: args, toolName } = event;
  if (toolName === "apply_patch") {
    return typeof args === "string" ? patchFiles(args) : [];
  }
  if (typeof args !== "string") {
    return asPaths(asRecord(args)["path"]);
  }
  try {
    return asPaths(asRecord(JSON.parse(args))["path"]);
  } catch {
    return [];
  }
}

/**
 * Claude Code's answer to a hook, which Codex and Gemini CLI take too, under their own event name.
 * @param {string} hookEventName - The name of the event.
 * @returns {(result: Result) => Record<string, unknown>} The answer to a result.
 */
function claudeReply(hookEventName) {
  return ({ report, warning }) => ({
    ...(report && { hookSpecificOutput: { additionalContext: report, hookEventName } }),
    ...(warning && { systemMessage: warning }),
  });
}

/**
 * How each agent describes an edit, and how it takes what the hook has to say.
 * @type {Record<string, { files: (event: Record<string, unknown>) => string[], reply: (result: Result) => Record<string, unknown> }>}
 */
const AGENTS = {
  codex: {
    files: (event) => {
      const patch = asRecord(event["tool_input"])["command"];
      return typeof patch === "string" ? patchFiles(patch) : [];
    },
    reply: claudeReply("PostToolUse"),
  },
  copilot: {
    files: copilotFiles,
    // A hook of Copilot CLI has no way to show the user a message, so the model passes it on.
    reply: ({ report, warning }) => {
      const context = [report, warning].filter(Boolean).join("\n\n");
      return context ? { additionalContext: context } : {};
    },
  },
  gemini: {
    files: (event) => {
      // The path the tool reports is absolute, unlike the one the model gave it.
      const reported = asRecord(asRecord(event["tool_response"])["returnDisplay"])["filePath"];
      return asPaths(reported ?? asRecord(event["tool_input"])["file_path"]);
    },
    reply: claudeReply("AfterTool"),
  },
};

const agent = AGENTS[process.argv[2] ?? ""];
if (agent) {
  const event = asRecord(JSON.parse(await text(process.stdin)));
  const cwd = typeof event["cwd"] === "string" ? event["cwd"] : process.cwd();
  const reply = agent.reply(await lint(agent.files(event), cwd));
  if (Object.keys(reply).length > 0) {
    process.stdout.write(JSON.stringify(reply));
  }
} else {
  process.stderr.write(`Usage: node hook.mjs ${Object.keys(AGENTS).join("|")} < event.json\n`);
  process.exitCode = 2;
}
