---
name: djlint
description: Lints and formats HTML templates with djLint (Django, Jinja, Twig, Nunjucks, Handlebars, Mustache, Liquid, Go templates, Angular, Tera, Askama, Mako, Chameleon). Use when editing such templates, when djLint findings with codes like H025, T003, D018 or J018 come up, or when asked to run, configure or silence djLint.
---

# djLint

## Findings

The djlint plugin may already add djLint's findings to the result of each edit (Claude Code shows them with the next tool result). When none arrive, lint the templates you changed yourself:

```bash
djlint --lint templates/base.html templates/page.html
```

It exits with 1 when it finds something. If the project pins djLint, run that one: `uv run djlint`, `npx djlint`, or the `djlint` of its virtual environment.

Fix the findings in the code you changed. Leave the ones in code you didn't touch, unless asked: old templates often have many.

Each code is explained, with examples, at `https://djlint.com/docs/linter/#` followed by the code in lowercase, such as <https://djlint.com/docs/linter/#h025>. The first letter says what the rule checks: H for HTML, T for template syntax, D for Django and J for Jinja.

## Silencing a finding

Silence a finding only when it's wrong for that code, and as narrowly as you can: around the lines, naming its code, in a comment of the template's language.

<!-- oxfmt-ignore -->
```html
{# djlint:off H025 #}
<p>
{# djlint:on #}
```

`<!-- djlint:off H025 -->`, `{% comment %} djlint:off H025 {% endcomment %}`, `{{!-- djlint:off H025 --}}` and `{{/* djlint:off H025 */}}` work the same way, each closed by its `djlint:on`. Without codes, `djlint:off` hides the block from the formatter too.

## Configuration

djLint reads `[tool.djlint]` in `pyproject.toml`, or a `djlint.toml`, `.djlint.toml` or `.djlintrc`, found upward from the linted files. Its `profile` names the template language (`django`, `jinja`, `nunjucks`, `handlebars`, `golang`, `angular` and so on), and `ignore`, `include` and `extend_exclude` choose the rules and files. Change the configuration only when asked: what it ignores, it ignores on purpose.

## Formatting

`djlint --check <files>` shows what the formatter would change, and `djlint --reformat <files>` changes it. Format only when the project formats its templates with djLint, as its configuration, pre-commit hooks or CI show, and only the files you changed.

## More

The documentation as plain text: <https://djlint.com/llms-small.txt>, or all of it at <https://djlint.com/llms-full.txt>.
