// Calls the OpenCode plugin as both lines of OpenCode do, against a stand-in for djlint.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import plugin from "../plugins/djlint/scripts/opencode.mjs";
import { HEADER, PATCH, a, b, fake, linted, log, project, root } from "./fixtures.ts";

process.env["PATH"] = fake;
process.env["FAKE_DJLINT"] = "findings";
process.env["FAKE_DJLINT_LOG"] = log;

const FINDING = "H025 Tag seems to be an orphan.";
const NOT_FOUND =
  "djLint isn't on PATH, so the djlint plugin can't lint templates: https://djlint.com/docs/getting-started/#installation";

type Event = Parameters<Parameters<Parameters<typeof plugin.setup>[0]["tool"]["hook"]>[1]>[0];

type ServerHook = ReturnType<typeof plugin.server>[string];

/**
 * The hook of OpenCode 1.
 * @param tui - Whether there's a TUI to show toasts in.
 * @returns The hook, with the toasts it showed.
 */
function serverHook(tui = true): { hook: NonNullable<ServerHook>; toasts: string[] } {
  const toasts: string[] = [];
  const hooks = plugin.server({
    client: {
      tui: {
        showToast: async (options) => {
          toasts.push(options.body.message);
          if (!tui) {
            throw new Error("no TUI");
          }
        },
      },
    },
    directory: project,
  });
  const hook = hooks["tool.execute.after"];
  assert.ok(hook);
  return { hook, toasts };
}

/**
 * The hook of OpenCode 2.
 * @returns The hook.
 */
async function setupHook(): Promise<(event: Event) => Promise<void>> {
  let registered: ((event: Event) => Promise<void>) | undefined;
  await plugin.setup({
    location: { directory: root },
    session: { get: async () => ({ location: { directory: project } }) },
    tool: {
      hook: async (_, listener) => {
        registered = listener;
      },
    },
  });
  assert.ok(registered);
  return registered;
}

test("OpenCode 1: adds the findings to the output of edit, write and apply_patch", async () => {
  const { hook } = serverHook();
  const output = { output: "Edit applied." };
  await hook({ args: { filePath: "templates/a.html" }, tool: "edit" }, output);
  assert.deepEqual(linted(), [a]);
  assert.equal(output.output, `Edit applied.\n\n${HEADER}\n${a}:1:5: ${FINDING}`);
  await hook({ args: { content: "", filePath: b }, tool: "write" }, { output: "" });
  assert.deepEqual(linted(), [b]);
  await hook({ args: { patchText: PATCH }, tool: "apply_patch" }, { output: "" });
  assert.deepEqual(linted(), [a, b]);
});

test("OpenCode 1: leaves other tools alone", async () => {
  const { hook } = serverHook();
  const output = { output: "<div>" };
  await hook({ args: { filePath: a }, tool: "read" }, output);
  assert.equal(linted(), void 0);
  assert.equal(output.output, "<div>");
});

test("OpenCode 1: shows a warning in the TUI, or hands it to the model without one", async () => {
  process.env["PATH"] = mkdtempSync(path.join(root, "empty-"));
  try {
    const shown = serverHook();
    const output = { output: "" };
    await shown.hook({ args: { filePath: a }, tool: "edit" }, output);
    assert.deepEqual(shown.toasts, [NOT_FOUND]);
    assert.equal(output.output, "");
    const headless = serverHook(false);
    await headless.hook({ args: { filePath: a }, tool: "edit" }, output);
    assert.equal(output.output, `\n\n${NOT_FOUND}`);
  } finally {
    process.env["PATH"] = fake;
  }
});

test("OpenCode 2: adds the findings to the content the model sees", async () => {
  const hook = await setupHook();
  const report = `\n\n${HEADER}\n${a}:1:5: ${FINDING}`;
  const event: Event = {
    input: { path: "templates/a.html" },
    result: { content: [{ text: "Edited.", type: "text" }] },
    sessionID: "s",
    status: "completed",
    tool: "edit",
  };
  await hook(event);
  assert.deepEqual(linted(), [a]);
  assert.deepEqual(event.result.content, [
    { text: "Edited.", type: "text" },
    { text: report, type: "text" },
  ]);
  const text: Event = { ...event, result: { content: "Edited." } };
  await hook(text);
  assert.equal(text.result.content, `Edited.${report}`);
  const bare: Event = { ...event, result: { output: { ok: true } } };
  await hook(bare);
  assert.equal(bare.result.content, `{"ok":true}${report}`);
  await hook({ ...event, input: { patchText: PATCH }, tool: "patch" });
  assert.deepEqual(linted(), [a, b]);
});

test("OpenCode 2: skips failed calls and the ones of Code Mode", async () => {
  const hook = await setupHook();
  const event = { input: { path: a }, result: {}, sessionID: "s", status: "error", tool: "write" };
  await hook(event);
  await hook({ ...event, codemode: true, status: "completed" });
  assert.equal(linted(), void 0);
  assert.deepEqual(event.result, {});
});
