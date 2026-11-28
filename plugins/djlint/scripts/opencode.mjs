// The OpenCode plugin: lints the templates the agent edits and adds the findings to the result of the edit.
// OpenCode 1, from 1.18.29, and its forks such as Kilo Code call server(); OpenCode 2 calls setup().
import { lint, patchFiles } from "./lint.mjs";

/**
 * The files a tool call wrote: `filePath` of edit and write in OpenCode 1, `path` in OpenCode 2, and the patch of apply_patch, or patch in OpenCode 2.
 * @param {string} tool - The name of the tool.
 * @param {unknown} args - Its arguments.
 * @returns {string[]} Paths that are absolute or relative to the session's folder.
 */
function writtenFiles(tool, args) {
  if (typeof args !== "object" || args === null) {
    return [];
  }
  if (tool === "apply_patch" || tool === "patch") {
    return "patchText" in args && typeof args.patchText === "string"
      ? patchFiles(args.patchText)
      : [];
  }
  if (tool !== "edit" && tool !== "write") {
    return [];
  }
  const file = "filePath" in args ? args.filePath : void 0;
  if (typeof file === "string") {
    return [file];
  }
  return "path" in args && typeof args.path === "string" ? [args.path] : [];
}

/**
 * @param {string} message - What the user should know.
 * @param {{ tui: { showToast: (options: { body: { message: string, title: string, variant: "warning" } }) => Promise<unknown> } }} client - The client of OpenCode 1.
 * @returns {Promise<boolean>} Whether the user saw it, which they don't without the TUI, as in opencode run.
 */
async function toast(message, client) {
  try {
    await client.tui.showToast({ body: { message, title: "djLint", variant: "warning" } });
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {(string | undefined)[]} texts - The findings, and the warnings the user can't be shown otherwise.
 * @returns {string} What to add to the result of the tool, if anything.
 */
function forModel(texts) {
  const text = texts.filter(Boolean).join("\n\n");
  return text && `\n\n${text}`;
}

const plugin = {
  id: "djlint",

  /**
   * OpenCode 1, which awaits what this returns. Its hook runs after the calls that succeeded.
   * @param {{ client: { tui: { showToast: (options: { body: { message: string, title: string, variant: "warning" } }) => Promise<unknown> } }, directory: string }} context - The context of the plugin.
   * @returns {Record<string, (input: { args: unknown, tool: string }, output: { output: string }) => Promise<void>>} The hooks.
   */
  server({ client, directory }) {
    return {
      "tool.execute.after": async ({ args, tool }, output) => {
        const { report, warning } = await lint(writtenFiles(tool, args), directory);
        // A warning the user can't see, the model passes on.
        const shown = warning !== void 0 && (await toast(warning, client));
        output.output += forModel([report, shown ? void 0 : warning]);
      },
    };
  },

  /**
   * OpenCode 2. Its hook runs after failed calls too, and after the ones of Code Mode, whose result goes to a program and not to the model.
   * @param {{ location: { directory: string }, session: { get: (query: { sessionID: string }) => Promise<{ location: { directory: string } }> }, tool: { hook: (name: "execute.after", callback: (event: { codemode?: boolean, input: unknown, result: { content?: unknown, output?: unknown }, sessionID: string, status: string, tool: string }) => Promise<void>) => Promise<unknown> } }} context - The context of the plugin.
   * @returns {Promise<void>}
   */
  async setup(context) {
    await context.tool.hook("execute.after", async (event) => {
      const files = writtenFiles(event.tool, event.input);
      if (event.status !== "completed" || event.codemode === true || files.length === 0) {
        return;
      }
      // Paths count from the session's folder, which the cd tool can move away from the plugin's.
      const { location } = await context.session
        .get({ sessionID: event.sessionID })
        .catch(() => context);
      const { report, warning } = await lint(files, location.directory);
      // A plugin of OpenCode 2 has no way to show the user a message, so the model passes it on.
      const text = forModel([report, warning]);
      if (!text) {
        return;
      }
      // The model sees the content, or the output when there's no content.
      const { content, output } = event.result;
      if (Array.isArray(content) && content.length > 0) {
        event.result = { ...event.result, content: [...content, { text, type: "text" }] };
        return;
      }
      const seen = typeof content === "string" && content !== "" ? content : output;
      const prefix = typeof seen === "string" ? seen : JSON.stringify(seen ?? "");
      event.result = { ...event.result, content: prefix + text };
    });
  },
};

export default plugin;
