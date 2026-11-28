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

### Claude Code

In a session:

```text
/plugin marketplace add djlint/agent-plugins
/plugin install djlint@djlint
```

Claude Code doesn't update plugins from other marketplaces by itself. Turn on auto-update for the `djlint` marketplace in `/plugin`, or run `claude plugin update djlint@djlint`.

### Codex

```bash
codex plugin marketplace add djlint/agent-plugins
codex plugin add djlint@djlint
```

Codex runs the hook only after you trust it in `/hooks`, and asks again after each update. To update, run `codex plugin marketplace upgrade djlint`, then `codex plugin add djlint@djlint`.

### GitHub Copilot CLI

```bash
copilot plugin marketplace add djlint/agent-plugins
copilot plugin install djlint@djlint
```

To update, run `copilot plugin update djlint`.

### Gemini CLI

```bash
gemini extensions install https://github.com/djlint/agent-plugins
```

To update, run `gemini extensions update djlint`.

### OpenCode

OpenCode 2:

```bash
opencode plugin add github:djlint/agent-plugins#main
```

OpenCode 1 and its forks, such as Kilo Code, take it in `opencode.json`:

```json
{ "plugin": ["github:djlint/agent-plugins#main"] }
```

It updates from the `main` branch by itself.

### Other agents

Agents that work in an editor, such as the ones of Cursor, Windsurf or Zed, or Copilot in VS Code, see the findings of the editor's djLint extension. The [djLint docs](https://djlint.com/docs/integrations/#coding-agents) show how to set up Crush and Aider, which need no plugin.

## Troubleshooting

- Run `djlint --lint` on the template from the folder you start the agent in. When that finds nothing, the plugin has nothing to report, and when it fails, the plugin fails the same way.
- Claude Code lists a language server that didn't start in the Errors tab of `/plugin`. It hands the model the findings on an edit with the result of the next tool call.

## License

[MIT](LICENSE)
