# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: a short summary of the whole product as it stands today, with an index. Read this first.
- `docs/specs/`: the detail, one file per area. Then read only the area files the current change touches.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding guidelines. Read them before you write code.
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Changes

- Each change has a folder, `docs/changes/<branch name>/`, with its `intent.md` (what and why) and `plan.md` (how).
- Read only the folder of the change you are working on. Leave the other folders alone.
- When a change alters what the product does or how it is built, update the spec files it affects as part of it: the area files in `docs/specs/`, and `docs/spec.md` when its summary or index changes.
- When the build departs from `plan.md`, update the plan to match, in the same change.
- The person makes the commits and pushes. Leave your changes uncommitted unless they ask you to commit or push.
- At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`.

## Checks

- `npm run check` runs every check: Prettier, ESLint, ruff, tsc, ty, gitleaks and `npm test` with coverage. It runs all of them even when one fails, and exits with an error if any failed.
- Run it before you say a piece of work is done. If it fails, fix the cause and run it again until it passes. Do not turn off, skip or weaken a rule to make it pass. If a rule doesn't suit this project, ask first.
- `npm run check:quick` runs the same checks without the end-to-end tests. Use it while you work.
- `npm run format` fixes the formatting.
- gitleaks must be installed (`scoop install gitleaks` on Windows, `brew install gitleaks` on Mac).

## Hooks

- git: `lefthook.yml` formats the staged files, then runs ESLint, ruff, tsc, ty and gitleaks before each commit. No tests. `npm install` sets it up.
- Claude Code: `scripts/protect-env.mjs` blocks edits to `.env`, and `scripts/check-on-stop.mjs` runs `npm run check:quick` when a turn ends. A failure comes back once to be fixed. While `npm run check` is running, it starts nothing and says to wait.

## Tests

- `npm test` runs every test: the backend (pytest), the frontend (type-check and Vitest), and the end-to-end tests (type-check and Playwright). It runs all three even when one fails, and exits with an error if any failed.
- Do not skip, delete or loosen a test to make it pass.
- Unit tests (pytest and Vitest) must cover at least 80% of the code. `npm test` fails below that.
- To run one part: `npm run test:backend`, `npm run test:frontend` or `npm run test:e2e`.
- The tests use their own ports and database, so they can run while `npm run dev` is open and never touch `data/accountable.db`.
- Name each test after the spec ID it proves, for example `RUL-6` (pytest names write it as `rul6`).
