# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: the whole product as it stands today. Read this first.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding guidelines. Read them before you write code.
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Changes

- Each change has a folder, `docs/changes/<branch name>/`, with its `intent.md` (what and why) and `plan.md` (how).
- Read only the folder of the change you are working on. Leave the other folders alone.
- When a change alters what the product does or how it is built, update `docs/spec.md` as part of it.

## Tests

- `npm test` runs every test: the backend (pytest), the frontend (type-check and Vitest), and the end-to-end tests (type-check and Playwright). It runs all three even when one fails, and exits with an error if any failed.
- Run it before you say a piece of work is done. If it fails, fix the cause and run it again until it passes. Do not skip, delete or loosen a test to make it pass.
- To run one part: `npm run test:backend`, `npm run test:frontend` or `npm run test:e2e`.
- The tests use their own ports and database, so they can run while `npm run dev` is open and never touch `data/accountable.db`.
- Name each test after the spec ID it proves, for example `RUL-6` (pytest names write it as `rul6`).
