# Plan

1. Add the tools and their settings. `scripts/run-all.mjs` runs a list of steps to the end and reports which failed. `npm test` and `npm run check` both use it.
2. Format the whole code base once, before any other edit.
3. Run every check and list what fails.
4. Fix by folder, in parallel: the backend, organizations and contacts, deals and pipeline, and the rest of the frontend.
5. Run `npm run check` until it passes, and look at the changed screens in a browser.

## Choices

- **ESLint 10.** `eslint-plugin-jsx-a11y` declares support up to ESLint 9, which is no longer supported. The plugin calls nothing that ESLint 10 removed, so an npm `overrides` entry allows it.
- **TypeScript.** `typescript-eslint` can't read TypeScript 7. `tsc` stays on 7, and the `typescript` package name points to Microsoft's TypeScript 6 compatibility package.
- **Line endings.** `.gitattributes` keeps LF on every system, so the formatters agree on Windows.
- **gitleaks** is installed by the person, not by npm or uv.
- **gitleaks skips `test-results/`.** The end-of-turn hook can scan while the end-to-end tests run, and an open trace file then fails a test. The folder is git-ignored.
- **CI installs gitleaks from its release**, pinned by checksum, so it needs no token or license. Playwright writes an HTML report only when `CI` is set.
- **git hook: lefthook.** An npm dev dependency, set up by the `prepare` script, because npm doesn't run lefthook's own install script without approval. Lint and types cover the whole project, gitleaks only what is staged.
- **Agent hooks** are Node scripts, started without a shell, so they work the same on every system.
- **Improving the harness** is a written step, `docs/IMPROVE.md`, that `AGENTS.md` points to.
