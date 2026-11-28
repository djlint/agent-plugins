# djLint for coding agents

Plugins that hand a coding agent the findings of [djLint](https://djlint.com) on the HTML templates it edits, so that it fixes them before it moves on, without being told to run a linter.

| Agent              | How the findings reach it                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code        | The plugin runs djLint's [language server](https://djlint.com/docs/integrations/#language-server), whose findings Claude Code shows the model after each edit. |
| Codex              | A hook lints each template the agent adds or changes, and adds the findings to the result of its edit.                                                         |
| GitHub Copilot CLI | The same hook.                                                                                                                                                 |
| Gemini CLI         | The same hook, in an extension.                                                                                                                                |
| OpenCode           | A plugin that does the same in OpenCode 1 and 2, and in forks of OpenCode such as Kilo Code.                                                                   |

They lint files with these extensions: `.html`, `.htm`, `.jinja`, `.jinja2`, `.j2`, `.njk`, `.twig`, `.hbs`, `.handlebars`, `.mustache`, `.liquid`, `.gotmpl`, `.gohtml`, `.tera` and `.mako`. djLint reads the project's [configuration](https://djlint.com/docs/configuration/) as usual, so set the `profile` of your templates there.

## Installation

The plugins need djLint 1.49 or newer on PATH, such as one from `uv tool install djlint`, pipx, Homebrew or `npm i -g djlint`, or the one in the project's virtual environment if you start the agent with it active. The hooks of Codex and Copilot CLI run on the Node.js on PATH. Gemini CLI and OpenCode run theirs themselves.

Claude Code:

```text
/plugin marketplace add djlint/agent-plugins
/plugin install djlint@djlint
```

Codex, then trust the hook in `/hooks`:

```bash
codex plugin marketplace add djlint/agent-plugins
codex plugin add djlint@djlint
```

GitHub Copilot CLI:

```bash
copilot plugin marketplace add djlint/agent-plugins
copilot plugin install djlint@djlint
```

Gemini CLI:

```bash
gemini extensions install https://github.com/djlint/agent-plugins
```

OpenCode 2:

```bash
opencode plugin add github:djlint/agent-plugins#main
```

OpenCode 1, in `opencode.json`:

```json
{ "plugin": ["github:djlint/agent-plugins#main"] }
```

The [djLint docs](https://djlint.com/docs/integrations/#coding-agents) cover updating, and the other agents.

## License

[MIT](LICENSE)
