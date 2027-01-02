// Lints the templates a coding agent has just edited with djLint, for the hooks of hook.mjs and the OpenCode plugin.
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { text } from "node:stream/consumers";

/** The extensions of the templates to lint, the ones the Claude Code plugin gives its language server. */
export const TEMPLATE_EXTENSIONS = new Set([
  ".gohtml",
  ".gotmpl",
  ".handlebars",
  ".hbs",
  ".htm",
  ".html",
  ".j2",
  ".jinja",
  ".jinja2",
  ".liquid",
  ".mako",
  ".mustache",
  ".njk",
  ".pt",
  ".tera",
  ".twig",
  ".zpt",
]);

// Enough to go on with, while a template full of one finding doesn't flood the context of the model.
const MAX_FINDINGS = 30;
const TIMEOUT_MS = 25_000;
const NOT_FOUND =
  "djLint isn't on PATH, so the djlint plugin can't lint templates: https://djlint.com/docs/getting-started/#installation";

// The PATH and the environment of the agent, which djlint runs with.
const { env } = process;

/**
 * The files an apply_patch call adds or updates, as the patch names them.
 * @param {string} patch - A patch in the format of the apply_patch tool of Codex.
 * @returns {string[]} Paths that are absolute or relative to the session's folder, the old path of a moved file among them.
 */
export function patchFiles(patch) {
  return Array.from(
    patch.matchAll(/^\*\*\* (?:Add File|Update File|Move to): (?<file>.+)$/gmu),
    (match) => match.groups?.["file"]?.trim() ?? "",
  );
}

/**
 * @param {string} file - A path.
 * @returns {Promise<boolean>} Whether it's a file.
 */
async function isFile(file) {
  try {
    const stats = await stat(file);
    return stats.isFile();
  } catch {
    return false;
  }
}

/**
 * How to run the djlint on PATH. Node starts a command by name on Windows only if it's an .exe.
 * @param {string[]} args - The arguments for djlint.
 * @returns {Promise<{ args: string[], file: string, verbatim?: true } | undefined>} Nothing when djlint isn't on PATH.
 */
async function djlintCommand(args) {
  if (process.platform !== "win32") {
    return { args, file: "djlint" };
  }
  const extensions = (env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD")
    .toLowerCase()
    .split(";")
    .filter((extension) => extension !== "");
  const dirs = (env["PATH"] ?? "").split(path.delimiter).filter((dir) => dir !== "");
  for (const dir of dirs) {
    for (const extension of extensions) {
      const file = path.join(dir, `djlint${extension}`);
      // oxlint-disable-next-line no-await-in-loop -- The first match wins, as in a shell.
      if (!(await isFile(file))) {
        continue;
      }
      if (extension === ".exe" || extension === ".com") {
        return { args, file };
      }
      // The shim of a global npm install runs the launcher of the package, which this Node runs as well.
      const launcher = path.join(dir, "node_modules", "djlint", "djlint.mjs");
      // oxlint-disable-next-line no-await-in-loop -- The loop ends here.
      if (await isFile(launcher)) {
        return { args: [launcher, ...args], file: process.execPath };
      }
      // Other scripts, such as the shims of pyenv-win, need cmd.exe. A Windows path holds no double
      // quote, and cmd.exe takes what's between two of them as it is.
      const line = [file, ...args].map((arg) => `"${arg}"`).join(" ");
      return {
        args: ["/d", "/s", "/c", `"${line}"`],
        file: env["ComSpec"] ?? "cmd.exe",
        verbatim: true,
      };
    }
  }
  return void 0;
}

/**
 * @param {{ args: string[], file: string, verbatim?: true }} command - What to run.
 * @param {string} cwd - Where to run it.
 * @returns {Promise<{ code: number | string, stderr: string, stdout: string }>} Its exit code, or what stopped it, and its output.
 */
async function run(command, cwd) {
  // On GitHub Actions, djLint would report as annotations instead.
  const { GITHUB_ACTIONS: _, ...inherited } = env;
  const child = spawn(command.file, command.args, {
    cwd,
    // Python on Windows would write non-ASCII paths in the code page of the console.
    env: { ...inherited, PYTHONIOENCODING: "utf8" },
    stdio: ["ignore", "pipe", "pipe"],
    timeout: TIMEOUT_MS,
    windowsHide: true,
    windowsVerbatimArguments: command.verbatim ?? false,
  });
  /** @type {Promise<number | string>} */
  const exit = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => {
      resolve(code ?? signal ?? "");
    });
  });
  try {
    const [stdout, stderr, code] = await Promise.all([
      text(child.stdout),
      text(child.stderr),
      exit,
    ]);
    return { code, stderr, stdout };
  } catch (e) {
    return {
      code: e instanceof Error && "code" in e ? String(e.code) : String(e),
      stderr: "",
      stdout: "",
    };
  }
}

/**
 * Lints the templates among the given files.
 * @param {readonly string[]} files - Paths that are absolute, or relative to `cwd`.
 * @param {string} cwd - The folder the agent works in.
 * @returns {Promise<{ report?: string, warning?: string }>} The findings, for the model, or what went wrong, for the user; neither when there's nothing to say.
 */
export async function lint(files, cwd) {
  const candidates = [...new Set(files.map((file) => path.resolve(cwd, file)))].filter((file) =>
    TEMPLATE_EXTENSIONS.has(path.extname(file).toLowerCase()),
  );
  const exist = await Promise.all(candidates.map(async (file) => isFile(file)));
  const templates = candidates.filter((_, index) => exist[index]);
  if (templates.length === 0) {
    return {};
  }
  const command = await djlintCommand([
    "--lint",
    "--quiet",
    "--linter-output-format",
    "{filename}:{line}: {code} {message}",
    ...templates,
  ]);
  if (!command) {
    return { warning: NOT_FOUND };
  }
  const { code, stderr, stdout } = await run(command, cwd);
  if (code === "ENOENT") {
    return { warning: NOT_FOUND };
  }
  const findings = stdout.split(/\r?\n/u).filter((line) => line !== "");
  if (code === 0) {
    return {};
  }
  if (code !== 1 || findings.length === 0) {
    const reason = stderr.trim().split(/\r?\n/u).at(-1) ?? "";
    return { warning: `djLint failed: ${reason || String(code)}` };
  }
  const more = findings.length - MAX_FINDINGS;
  return {
    report: [
      "djLint found problems in the templates you edited (line:column, with columns from 0):",
      ...findings.slice(0, MAX_FINDINGS),
      ...(more > 0 ? [`And ${String(more)} more.`] : []),
    ].join("\n"),
  };
}
