# Changelog

[Semantic Versioning](https://semver.org/)

## [0.3.0] - 2027-01-02

- Lint Chameleon templates, the page templates of Zope and Plone included, in `.pt` and `.zpt` files. They need djLint 1.56 and `profile = "chameleon"` in its configuration.

## [0.2.1] - 2026-11-28

- Describe the plugin better in the plugin lists of the agents: the template languages it lints, more keywords, and djLint's icon in Claude Code and Codex.

## [0.2.0] - 2026-11-28

- Add a djLint skill to the plugins of Claude Code, Codex, Copilot CLI and Gemini CLI. It tells the agent how to run djLint when no findings arrive, look a rule up, silence a finding narrowly and when to leave the formatting alone. Other agents that read Agent Skills install it with `npx skills add djlint/agent-plugins`.

## [0.1.0] - 2026-11-28

- Initial release: djLint findings on the templates the agent edits, for Claude Code, Codex, GitHub Copilot CLI, Gemini CLI and OpenCode.
