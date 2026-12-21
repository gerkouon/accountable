# Intent: one command that checks everything

## What

`npm run check` runs every check and fails if any of them fails:

- Prettier and ESLint for the frontend, with the recommended TypeScript, React Hooks and accessibility rules
- `ruff format` and `ruff check` for the backend
- a cyclomatic complexity of at most 15 per function (ESLint `complexity`, ruff `C901`)
- tsc for the frontend and ty for the backend
- gitleaks across the repo, allowing the git-ignored `.env`
- `npm test`, with unit test coverage of at least 80%

`npm run check:quick` is the same without the end-to-end tests. `npm run format` fixes the formatting.

Three hooks run these checks without being asked:

- before a git commit: format the staged files, then lint, types and gitleaks, without tests
- when the coding agent finishes a turn: `check:quick`, with a failure sent back once
- before the coding agent edits a file: refuse any edit to `.env`

On GitHub, every push runs the same check, after looking for secrets first.

At Deploy, `docs/IMPROVE.md` turns a change's repeated mistakes into rules or checks.

## Why

So that a person or a coding agent can tell with one command whether the work is good enough, and the same rules apply every time.

## Limits

Fix what the checks find without weakening any rule. If a rule doesn't suit the project, ask first.
