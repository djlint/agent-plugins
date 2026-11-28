# Changelog

[Semantic Versioning](https://semver.org/)

## [0.2.0] - 2026-11-28

- Add a djLint skill to the plugins of Claude Code, Codex, Copilot CLI and Gemini CLI. It tells the agent how to run djLint when no findings arrive, look a rule up, silence a finding narrowly and when to leave the formatting alone. Other agents that read Agent Skills install it with `npx skills add djlint/agent-plugins`.

## [0.1.0] - 2026-11-28

- Initial release: djLint findings on the templates the agent edits, for Claude Code, Codex, GitHub Copilot CLI, Gemini CLI and OpenCode.
