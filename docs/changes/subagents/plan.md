# Plan

1. Write `.claude/agents/reviewer.md`. Its tools are Read, Glob, Grep and Bash, with no Edit or Write. The prompt limits Bash to read-only git commands and forbids every other command.
2. Write `.claude/agents/ui-check.md`. Its tools are Read, Glob, Grep and the Playwright MCP browser tools, with no Bash, Edit or Write.
3. Add a line about the two agents to `docs/spec.md` (2.8) and a section to `docs/STATUS.md`.
4. Run `/agents` to check that both load, then run each once on a real branch.

## Choices

- **The reviewer's Bash is limited by a hook.** `scripts/review-readonly.mjs` runs before each Bash call and allows only one read-only git or grep command, with no pipes, chaining, redirects or `--output`. It is set in the reviewer's own frontmatter, so the main session is not affected.
- **ui-check has no Bash.** It reaches the app only through the browser.
- **ui-check clicks only navigation.** Its prompt forbids the buttons that change data, because the app saves every change at once.
- **ui-check checks dark mode too,** because spec 1.10 requires it.
- **The reviewer reads uncommitted changes as well as commits,** because the person commits by hand.
