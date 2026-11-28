// A project with templates, and stand-ins for djlint that log what they were given.
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const windows = process.platform === "win32";
export const root = mkdtempSync(path.join(tmpdir(), "djlint-hook-"));
export const project = path.join(root, "project");
mkdirSync(path.join(project, "templates"), { recursive: true });
writeFileSync(path.join(project, "templates", "a.html"), "<div><p>hi</div>\n");
writeFileSync(path.join(project, "templates", "b.jinja"), "<div><p>hi</div>\n");
writeFileSync(path.join(project, "notes.txt"), "<div>\n");
// The root djLint reports paths from.
writeFileSync(path.join(project, "pyproject.toml"), "");

// What the stand-in prints for each file it's given, and how it exits, set by FAKE_DJLINT.
const FAKE = `import { appendFileSync } from "node:fs";
const files = process.argv.slice(6);
appendFileSync(process.env.FAKE_DJLINT_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");
const mode = process.env.FAKE_DJLINT;
if (mode === "crash") {
  process.stderr.write("Traceback\\nError: boom\\n");
  process.exit(2);
}
if (mode === "findings") {
  for (const file of files) for (let line = 1; line <= Number(process.env.FAKE_DJLINT_COUNT ?? 1); line++) {
    console.log(file + ":" + line + ":5: H025 Tag seems to be an orphan.");
  }
  process.exit(1);
}
`;

/**
 * A folder that holds a stand-in for djlint, of the kind the installs on this platform give.
 * @param kind - On Windows, an npm shim or a script for cmd.exe; elsewhere, an executable script.
 * @returns The folder.
 */
export function fakeDjlint(kind: "bat" | "npm" | "unix"): string {
  // A space and a non-ASCII letter, which cmd.exe and the encoding of the output have to cope with.
  const bin = mkdtempSync(path.join(root, "bin é "));
  if (kind === "unix") {
    writeFileSync(path.join(bin, "djlint"), `#!${process.execPath}\n${FAKE}`);
    chmodSync(path.join(bin, "djlint"), 0o755);
  } else if (kind === "npm") {
    mkdirSync(path.join(bin, "node_modules", "djlint"), { recursive: true });
    writeFileSync(path.join(bin, "node_modules", "djlint", "djlint.mjs"), FAKE);
    writeFileSync(path.join(bin, "djlint.cmd"), "@exit /b 9009\r\n");
  } else {
    writeFileSync(path.join(bin, "fake.mjs"), FAKE);
    writeFileSync(path.join(bin, "djlint.bat"), `@"${process.execPath}" "%~dp0fake.mjs" %*\r\n`);
  }
  return bin;
}

/** A stand-in of the kind the installs on this platform give. */
export const fake = fakeDjlint(windows ? "npm" : "unix");
export const log = path.join(root, "args.jsonl");
writeFileSync(log, "");

/**
 * The files djlint was given in its last run since the last call.
 * @returns Their paths, or nothing when it didn't run.
 */
export function linted(): string[] | undefined {
  const line = readFileSync(log, "utf8").trim().split("\n").at(-1) ?? "";
  writeFileSync(log, "");
  if (line === "") {
    return void 0;
  }
  const args: unknown = JSON.parse(line);
  assert.ok(Array.isArray(args));
  assert.deepEqual(args.slice(0, 4), [
    "--lint",
    "--quiet",
    "--linter-output-format",
    "{filename}:{line}: {code} {message}",
  ]);
  return args.slice(4).map(String);
}

export const a = path.join(project, "templates", "a.html");
export const b = path.join(project, "templates", "b.jinja");
export const PATCH = [
  "*** Begin Patch",
  "*** Add File: templates/a.html",
  "+<div><p>hi</div>",
  "*** Update File: templates/old.html",
  "*** Move to: templates/b.jinja",
  "@@",
  "-x",
  "+y",
  "*** Update File: notes.txt",
  "*** Delete File: templates/gone.html",
  "*** End Patch",
  "",
].join("\n");
export const HEADER =
  "djLint found problems in the templates you edited (line:column, with columns from 0):";
