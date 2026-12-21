# Plan: building the Accountable MVP

Sources: `docs/intent.md` (what and why), `docs/spec.md` (requirements and design), `docs/TECH_STACK.md` (the stack) and `docs/mockups/2-bold.html` with its two screenshots (the look). Written 2026-12-20. No code exists yet.

This plan has four parts: the files that change, the order of work, the risks and the proof. The spec says what to build. Where it is silent on an engineering point, section 1.6 makes the call, and the phases refer to those calls by number.

How to use it:
- Spec IDs such as RUL-6 and PIP-3 are used throughout. Every test starts its name with the ID it proves, so searching for an ID finds both the rule and its proof.
- Work one phase at a time. A phase is finished when its "Done when" list is true, `npm test` passes, the new screens have been looked at in a real browser, and `docs/STATUS.md` has a line on it.
- The builder doesn't commit. Each phase ends in a state that is safe to commit.

## 1. Files that change

The repo has docs and course material only. Everything below is new unless it says Edit. The Phase column says when the file is first written.

### 1.1 Repo root

| File | What it is | Phase |
|---|---|---|
| `package.json` | npm workspace with `frontend`. Scripts in 1.2. Dev dependencies: `concurrently`, `typescript`, `@playwright/test`, `@axe-core/playwright` | 1 |
| `package-lock.json` | Locks npm versions | 1 |
| `pyproject.toml` | Python `>=3.12`. Dependencies: `fastapi`, `uvicorn[standard]`, `sqlalchemy`. Dev group: `pytest`, `httpx`. Build backend `uv_build` with `module-root = "backend"` and `module-name = "app"` (call 1). pytest looks in `backend/tests`. Written by hand, with no `authors` line, so the repo holds no personal email address | 1 |
| `uv.lock` | Locks Python versions | 1 |
| `.python-version` | `3.12` | 1 |
| `playwright.config.ts` | Chrome through the installed browser (`channel: 'chrome'`), 1440 by 900, `timezoneId: 'UTC'`, `locale: 'en-US'`, one worker, `forbidOnly`. Starts its own backend on port 8100 and frontend on 5273 (`npm run dev --workspace frontend -- --port 5273 --strictPort`), with `reuseExistingServer: false`. Backend environment: `ACCOUNTABLE_DB=e2e/.tmp/e2e.db`, `ACCOUNTABLE_TEST_MODE=1`, `ACCOUNTABLE_TODAY=2026-06-15`. Frontend environment: `ACCOUNTABLE_API_URL=http://127.0.0.1:8100` | 1 |
| `.gitignore` | Edit. Add `data/` and `e2e/.tmp/`. `*.db`, WAL and journal files are already ignored | 1 |
| `docs/STATUS.md` | Edit at the end of every phase. The final version holds the commands, the app address, the environment variables and what is tested | all |
| `docs/plan.md` | This file. Left as written once the build starts. Progress goes in STATUS.md | |

Not touched: `README.md`, `AGENTS.md`, `docs/intent.md`, `docs/spec.md`, `docs/TECH_STACK.md`, `docs/mockups/`. The mockups stay as the visual reference. Deleting `1-clear` and `3-dense` is the owner's decision.

### 1.2 Scripts

No script sets an environment variable inline, because that fails on Windows. Settings for tests live in `playwright.config.ts` and in the pytest fixtures.

| Script | Runs |
|---|---|
| `dev` | `concurrently --kill-others --names api,web "npm:dev:api" "npm:dev:web"` |
| `dev:api` | `uv run uvicorn --factory app.main:create_app --host 127.0.0.1 --port 8000 --reload --reload-dir backend` (the reload watches code only, never `data/`) |
| `dev:web` | `npm run dev --workspace frontend`: Vite on port 5173 |
| `seed` | `uv run python -m app.seed`. Extra arguments pass through, as in `npm run seed -- --yes` |
| `test` | `node scripts/test-all.mjs`, which runs the three suites below (call 15) |
| `test:backend` | `uv run pytest` |
| `test:frontend` | `npm run test --workspace frontend`: type check, then `vitest run` |
| `test:e2e` | `tsc --noEmit -p e2e && playwright test` (Playwright runs TypeScript without checking it, so the type check runs first) |

### 1.3 Backend (`backend/`)

One folder for each business area, each with the same three files, and an empty `__init__.py` in every folder (call 16). Services are plain functions that take a database connection first. There are no classes to subclass.

| File | What it holds | Phase |
|---|---|---|
| `app/main.py` | `create_app()`: starts the database, loads the sample data when the file didn't exist (call 13), includes the routers, turns `RuleBroken` and `NotFound` into `409` and `404` | 1 |
| `app/config.py` | Settings read from the environment when `create_app()` runs. The default database path, worked out from where the code sits and not from the working directory (call 17). `today()` and `now()` (calls 3 and 4) | 1 |
| `app/db.py` | Engine factory (foreign keys on, WAL, busy timeout) and `get_conn`, which gives each request one connection inside a transaction: commit on success, roll back on an error (call 17) | 1 |
| `app/tables.py` | The four SQLAlchemy Core tables with their check constraints and indexes (spec 2.2), and table creation | 1 |
| `app/errors.py` | `RuleBroken`, which carries the deals or counts to show, and `NotFound` | 1 |
| `app/meta.py` | `GET /api/meta` | 1 |
| `app/organizations/` | `router.py`, `schemas.py`, `service.py`: list, read, create, edit, and the delete plan with its counts and the delete itself (RUL-1) | 3 |
| `app/contacts/` | The same three files: create, edit, the organization-change block (RUL-9), the delete block and impact (RUL-3), the contact's deals, and `make_customer` | 4 |
| `app/deals/` | The same three files: create, edit, `change_stage()` (RUL-6), `move_deal()` and `POST /api/deals/{id}/move`, positions, delete and impact. `stages.py` has no database: the stage list and usual probabilities (Phase 1), `is_late` (Phase 5) and `furthest_stage` (Phase 7) | 1, 5 |
| `app/activities/` | The same three files: log, edit, delete, the follow-up and done rules, the future-time check, the system entries (`add_stage_move`, `add_became_customer`), the two timelines (RUL-5), the follow-up list, and `delete_for`, which every delete uses | 3 (`delete_for`), 6 |
| `app/dashboard/` | The same three files: every dashboard figure. `periods.py` has no database: month windows | 7 |
| `app/seed/` | `data.py` (hand-written fictional organizations, industries, people, deal names and activity texts, data only), `generate.py` (the generator, and `reset()` in one transaction), `__main__.py` (the command line: backup, confirmation, `--yes`) | 2 |
| `app/testing.py` | `POST /api/test/reset`. Included only in test mode | 2 |
| `tests/conftest.py` | Temporary database, fixed date `2026-06-15`, and a `client` fixture (Phase 1). `seeded_client` and `empty_client` are added in Phase 2, when the seed exists | 1, 2 |
| `tests/test_*.py` | Listed in 4.2. One flat folder, one file for each topic | 1 to 7 |

### 1.4 Frontend (`frontend/`)

Tests sit beside the file they test, named `*.test.ts` or `*.test.tsx`. Each business area is a folder in `features/`. `components/` and `lib/` hold what has no business knowledge, and never import from `features/` (call 16).

| Path | What it holds | Phase |
|---|---|---|
| `package.json`, `index.html`, `vite.config.ts`, `tsconfig*.json` | Workspace package. React and Tailwind plugins. `/api` proxy (call 10). Vitest with jsdom. Dependencies from spec 2.5 | 1 |
| `src/main.tsx` | Font imports (Fontsource: Instrument Sans 400 to 700, Instrument Serif 400 and italic, JetBrains Mono 400 to 600), router, query provider, toaster | 1 |
| `src/App.tsx` | The eight routes of spec 2.5 and the not-found route, inside the shell | 1 |
| `src/styles/index.css` | Tailwind import. Brand colors, radii and shadows named by role (spec 2.6). Base type, focus ring, reduced-motion rule | 1 |
| `src/api/client.ts` | `fetch` wrapper on `/api`, `ApiError`, mapping of `422` errors to form fields | 1 |
| `src/api/queryClient.ts` | The query client. Any successful change refreshes every query. This is set once here, not in each hook | 1 |
| `src/api/meta.ts` | The `/api/meta` hook: today, now and the stages. It refetches when the window regains focus | 1 |
| `src/lib/format.ts` | Money as `USD 48,000`, compact axis numbers, dates as `15 Jun 2026`, 24-hour times, plurals, the counts sentence (`3 contacts, 2 deals and 11 activities`), due labels | 3 |
| `src/lib/dates.ts` | `isLate`, `isOverdue`, day differences, month windows and labels. Every function takes `today` as an argument | 3 |
| `src/lib/table.ts` | Search, sort and address-bar state for the tables | 3 |
| `src/components/` | `AppShell` (the rail), `PageHeader`, `Panel`, `FigureTile`, `SegmentedControl`, `Chip`, `Money`, `Button`, `IconButton`, `TextField`, `TextArea`, `SelectField`, `DateField`, `DataTable`, `FormDialog`, `ConfirmDelete`, `Toaster`, `EmptyState`, `Skeleton`, `ErrorState`, `NotFoundPage`, `ProbabilityRing`. One file each | 1 to 8 |
| `src/features/organizations/` | `api.ts` (types and hooks), `schema.ts` (Zod), `OrganizationsPage`, `OrganizationPage`, `OrganizationForm` | 3 |
| `src/features/contacts/` | `api.ts`, `schema.ts`, `status.ts` (names, order, colors), `StatusChip`, `ContactsPage`, `ContactPage`, `ContactForm` | 3 (status), 4 |
| `src/features/deals/` | `api.ts`, `schema.ts`, `stages.ts` (names, order, usual probabilities, chip colors, column header fills and text colors), `StageChip`, `LateChip`, `DealsPage`, `DealPage`, `DealForm` | 3 (stages), 5 |
| `src/features/activities/` | `api.ts`, `schema.ts`, `Timeline`, `ActivityForm` | 6 |
| `src/features/dashboard/` | `api.ts`, `DashboardPage`, `RevenueLine`, `DealsBar`, `PipelineStack`, `Funnel`, `FollowUps`, `RecentActivity`, `Sparkline` | 1 (placeholder), 7 |
| `src/features/pipeline/` | `api.ts` (the optimistic move), `pipeline.ts` (grouping by stage, totals, `applyMove`), `PipelinePage`, `Board`, `Column`, `DealCard` | 1 (placeholder), 8 |
| `src/test/setup.ts` | jest-dom matchers and a `ResizeObserver` stub | 1 |

### 1.5 End-to-end tests (`e2e/`)

| File | What it holds | Phase |
|---|---|---|
| `tsconfig.json` | Type settings for the test code | 1 |
| `fixtures.ts` | The shared `test` object. Fails the test on any console error or warning, page error, failed request, or request to a host other than localhost (this proves the fonts load offline). From Phase 2, when the reset endpoint exists, it also resets the data before each test | 1, 2 |
| `helpers/api.ts` | Reads from `/api` for the tests that compute expected numbers on their own | 1 |
| `helpers/drag.ts` | Drags a card with the mouse in small steps, and by keyboard as a fallback | 8 |
| `*.spec.ts` | Listed in 4.4 | 1 to 9 |

### 1.6 Calls this plan makes where the spec is silent

1. **Python package.** `uv_build` installs `backend/app` as the editable package `app`, so `python -m app.seed` and `pytest` work from the repo root with no path tricks. Phase 1 checks it. If it misbehaves, the fallback is `pythonpath = ["backend"]` for pytest and `--app-dir backend` for uvicorn.
2. **App factory.** `create_app()` reads the environment when called, and uvicorn is started with `--factory`. Importing a module never opens a database, so a test can't create `data/accountable.db` by accident.
3. **Test mode guard.** `ACCOUNTABLE_TODAY` is honoured only with `ACCOUNTABLE_TEST_MODE=1`. In test mode the app refuses to open `data/accountable.db`, which keeps RUN-5 true even if a fixture is wrong. The refusal compares full paths, so it relies on call 17.
4. **Now.** `now()` is the real time. In test mode it is the fixed date with the real time of day. `/api/meta` returns `today` and `now`, and the activity form fills "when" from `meta.now`, never from the browser clock. Without this, a test with a fixed date in June would be rejected as "in the future" when the real clock reads December.
5. **Close date on Won and Lost.** A deal at Won or Lost never has an empty close date. If it is blank when the deal is created or edited, it becomes today. The spec says this for creating (concern 3). It is extended to editing because won deals are counted by the month of the close date, and a blank one would drop out of every chart. This is the one call that changes behavior the spec describes, so the owner should confirm it.
6. **Positions.** A new deal, and a deal whose stage changes in the edit form, lands at the top of its column (`index` 0). A drop within one column changes the order only: no stage entry, and no change to a hand-set probability. The seed orders open columns by close date, soonest first, so late deals sit at the top. It orders Won and Lost newest first.
7. **PATCH.** A field that is in the request body is saved as sent, and a field that is missing follows RUL-6. The backend tells them apart with Pydantic's `model_fields_set`, because an explicit `null` and a missing field mean different things.
8. **Late and overdue** are worked out twice, in `is_late` in `deals/stages.py` on the server and `lib/dates.ts` in the browser, as the spec requires. Both are tested against the same table of cases, and an end-to-end test checks that the Late chips on the Deals page add up to the dashboard's late count.
9. **Board scrolling.** When six columns don't fit, the window scrolls sideways and each column scrolls up and down. The board itself is not a scroll container. `@hello-pangea/dnd` supports one scroll parent per column and warns about nested ones. The left rail stays in view with `position: sticky`. The Phase 8 spike confirms this.
10. **Dev proxy.** Vite sends `/api` to `http://127.0.0.1:8000`, never `localhost`, which on Windows can resolve to an IPv6 address the server isn't listening on. `ACCOUNTABLE_API_URL` overrides the target for the end-to-end run.
11. **Table state in the address.** `q`, `sort`, `dir` and `status`. Typing in the search box replaces the history entry, and sorting or filtering adds one, so Back returns to the previous view without stepping through every keystroke.
12. **Seeded customers.** Every customer who is the main contact of a Won deal gets a `became_customer` entry dated at that deal's close date, so the sample timelines match what the app does live.
13. **First start.** "No database" means the file doesn't exist when the app starts. An existing empty file stays empty (RUN-2).
14. **JSON conventions.** Keys in snake_case, integer ids, money in whole dollars, dates as `YYYY-MM-DD`, timestamps as ISO 8601 in UTC with a `Z`.
15. **`npm test`** runs the three suites in the order backend, frontend, end-to-end, through `scripts/test-all.mjs`. It runs all three even when an earlier one fails, as `AGENTS.md` asks, and returns a failing exit code if any failed. Each suite can also be run alone.
16. **Code layout.** One folder for each business area, on both sides, and nothing more elaborate.
    - Backend: each area has `router.py` (thin: validate, call the service, return), `schemas.py` and `service.py` (plain functions that take a connection). Dependencies run one way: organizations and the dashboard, then deals, then contacts, then activities. An area may call one later in that list, such as `deals` calling `contacts.make_customer` and `activities.add_stage_move`, and never one earlier. To read another area's table, a service goes straight to `tables.py`. Code with no database sits in its own file (`deals/stages.py`, `dashboard/periods.py`), so tests need no fixtures.
    - Frontend: `features/<area>/` holds that area's hooks and types (`api.ts`), its Zod schema, its pages and its form, with tests beside them. A page may use another area's form, chip or hooks. `components/` and `lib/` never import from `features/`.
    - A new business area later means a folder on each side, one router line, one route and one rail item.
    - Not added: repository or service classes, a generic CRUD base, an event bus, `common` or `utils` folders, re-export files, and owner columns for a future sign-in.
17. **Database path and connection.** The default database path is worked out from where the code sits (the repo's `data/accountable.db`), not from the working directory, so the test-mode guard in call 3 holds wherever a command is run from. `db.get_conn` gives each request one connection inside a transaction, committed on success and rolled back on an error. A future `current_user` check from Supabase is one more dependency beside it. No router opens its own connection.

## 2. Order of work

Nine phases. The dashboard is built before the last phase on purpose, because its visuals are the last thing to compromise (intent, success criteria). Each phase ends with its own tests written and passing, plus a look at the new screens in a browser at 1440 by 900, next to the mockup where there is one.

### Phase 1. Scaffold and a walking skeleton

- **Build:** the root files of 1.1 and 1.2. Backend: `main` with `create_app()`, `config`, `db`, `tables`, `errors`, `meta` (`GET /api/meta`) and the stage list in `deals/stages.py`. Frontend: Vite app, brand theme and fonts, router, the rail with five sections, a placeholder page for each in its `features/` folder, the not-found page, the API client, the query client and toaster. Test setup for all three layers, each with one real test.
- **First, check the toolchain:** `uv run python --version` shows 3.12 (uv may download it, which needs internet once). `tsc`, `vite build`, `vitest` and Playwright with the installed Chrome all run together on Node 26. Several majors are new (TypeScript 7, Vite 8, Vitest 5, React Router 8, Tailwind 4, Zod 4, TanStack Table 9), so read each library's current docs and not older examples. If TypeScript 7 breaks a tool, use the newest 5.x or 6.x and say so in STATUS.md.
- **Done when:**
  - `npm run dev` serves the app at `http://localhost:5173` with the rail, the brand fonts and a placeholder dashboard, and `/api/meta` answers through the proxy.
  - After Ctrl+C, ports 8000 and 5173 are free (checked by hand on Windows).
  - `npm test` runs pytest, Vitest and one Playwright smoke test, and passes.

### Phase 2. Sample data and the reset command

- **Build:** the `app/seed/` folder (`data.py`, `generate.py`, `__main__.py`). The generator follows SEED-1 to SEED-8. It builds each deal's stage moves backwards from its final stage, so history and stage always agree, and it uses a fixed `random.Random` seed and dates counted from today. `reset()` deletes every row and inserts the data in one transaction, so it works while the app runs. The command line makes a backup with SQLite's backup interface (safe on a live database, and not raw SQL), asks for a yes only when a terminal is attached, and accepts `--yes`. The seed prints a summary of what it loaded. First start loads the data (call 13). `POST /api/test/reset` exists in test mode only.
- **Quality bar for the data:** names and deal titles that fit each organization's industry, activity texts that read like a real salesperson's, Won revenue that varies and trends up over the last 12 months, and no two organizations or contacts with the same name.
- **Done when:** the seed tests pass. `npm run seed` asks, backs up, reloads and prints the counts. On a fresh clone, `npm run dev` creates and fills `data/accountable.db`.

### Phase 3. Organizations, start to finish, and the shared pieces

- **Build:**
  - Backend: the `organizations` folder, `delete-impact`, and the delete plan in `organizations/service.py`, written once and used for both the counts and the delete (RUL-1). `activities.service.delete_for` is built here too, because every delete uses it.
  - Frontend: `lib/` (`format`, `dates`, `table`), the shared components, the stage and status names and colors (`deals/stages.ts`, `contacts/status.ts`) with their chips, because the organization page lists them, and the `organizations` feature: its hooks, schema, form, table page and record page with read-only Contacts and Deals lists. The add buttons on those lists are wired in Phases 4 and 5.
- **This phase sets the pattern** for every table, form, dialog and toast that follows, so `DataTable`, `FormDialog` and `ConfirmDelete` are built generally here. `DataTable` wraps TanStack Table v9 in one place, so nothing else imports the library.
- **Done when:** organizations can be added, searched, sorted, edited and deleted, with the right counts in the dialog, and the changes survive a reload and the seed command (success criterion 2 for organizations). Empty and no-result states show.

### Phase 4. Contacts

- **Build:** the `contacts` folder: the organization-change block (RUL-9), the delete block and its impact (RUL-3), `make_customer`, the contact detail with its deals. Frontend: the `contacts` feature, with `ContactForm`, the Contacts table with the status filter and counts (TBL-7), the contact page, and the Add contact button on the organization page.
- **Done when:** criterion 3 holds for contacts, the blocked delete names the deals, the blocked organization change shows the spec's wording, and the filter, search and sort all live in the address.

### Phase 5. Deals and the stage rule

- **Build:**
  - Backend: the `deals` folder: `change_stage()` in `deals/service.py` (RUL-6), used by create, edit and move, `move_deal()` and `POST /api/deals/{id}/move`, positions (call 6), deal delete and impact, the close-date rule (call 5), and `is_late` in `deals/stages.py` (RUL-8). It calls `contacts.make_customer` and `activities.add_stage_move`.
  - Frontend: the `deals` feature: the Late chip, the Deals table, `DealForm` with its dependent selects and its stage behavior (spec 2.5), the deal page, and the Add deal button on the organization page. The contact page shows its deals.
- **Nothing else may write the stage.** A search of `backend/app` for writes to the `stage` column finds `change_stage`, which `move_deal` calls, and the seed, which builds its data directly.
- **Done when:** a stage change from the edit form, from a create at Won or Lost, and from `move` all give the same result, with the contact made a customer once. The backend tests for these pass.

### Phase 6. Activities and timelines

- **Build:** the rest of the `activities` folder (log on a contact or a deal, edit, delete, refuse system entries), the follow-up and done rules, the future-time check (call 4), and the two timelines (RUL-5). Frontend: the `activities` feature, with `Timeline`, `ActivityForm`, the Log activity button and the Done checkbox, then timelines on the contact and deal pages with deal entries named and linked.
- **Done when:** DET-5 to DET-8 and RUL-5 hold, and a deal moved to Won shows in its own timeline and its contact's.

### Phase 7. Dashboard

- **First, a spike:** draw the revenue line with Recharts, with labels that never sit on the line, and match the mockup. If Recharts needs more custom code than the whole chart is worth, say so in STATUS.md before going on.
- **Build:** the `dashboard` folder and `GET /api/dashboard?months=`. The response has `months`, `tiles`, `by_month`, `pipeline`, `funnel` (with the carried-on percentage), `lost`, `followups` and `recent`. Frontend: the page grid, four tiles with the sparkline, the segmented control, line and bar charts (Recharts), the stacked pipeline bar and table, the funnel, follow-ups with Done checkboxes, and recent activity. The page compares with `2-bold-dashboard.png` at 1440 by 900 and 1920 by 1080.
- **Done when:** every figure matches independently computed numbers, the charts follow the selector, a won deal or a new follow-up shows on the dashboard the next time it opens, and the page is as polished as the mockup.

### Phase 8. Pipeline

- **First, a spike:** put `@hello-pangea/dnd` into the column layout of call 9. Confirm that dragging to any position, scrolling a column, keyboard dragging and React's strict mode all work, with no console warning. If the library can't do this, record why and use `@dnd-kit` with custom keyboard code. Don't build the rest on a guess.
- **Build:** the `pipeline` feature: `pipeline.ts` (pure, tested first), the board, columns and cards, the two header figures, Add deal at the top and in each column, the optimistic move with rollback, moves sent one at a time so a quick second drop can't overtake the first, the toast of PIP-8, and the landing flash. The page compares with `2-bold-pipeline.png`.
- **Done when:** PIP-1 to PIP-8 hold at 1280 by 720 and at 1920 by 1080, and the board's totals change the moment a card drops.

### Phase 9. The whole app, by eye

- Run everything. Fix what fails.
- Walk the app as a salesperson would (the checklist in 4.5) at 1280 by 720 and 1440 by 900, with the console open. Fix what looks wrong against the brand and the mockup, then run everything again.
- Keyboard pass on every screen, then the accessibility scan, then the reduced-motion check.
- Fresh start: delete `data/`, run `npm run dev`, check that the app loads with data. Change something, stop and start the app, check that the change is still there. Run `npm run seed` with the app running.
- Check the traceability in 4.7 against the finished code. List every spec ID from `docs/spec.md` with `grep`, then list the IDs that no test name carries (pytest names write the ID as `rul6`, the others as `RUL-6`). Only RUN-6 may be left over, because it is checked by reading `docs/STATUS.md`. Any other ID left over is a missing test.
- Check the layout rules of call 16 with a search of the imports. In `backend/app`, no area imports one earlier in the order (activities imports no other area, contacts imports only activities, deals imports only contacts and activities). In `frontend/src`, nothing in `components/` or `lib/` imports from `features/`. Fix any import that breaks a rule, and don't relax the rule.
- Spot checks that the tests do their job: break `change_stage` on purpose, then the funnel query, then a delete plan, and check that a test fails each time. Undo each one.
- Write the final `docs/STATUS.md` (RUN-6): how to run the app (`npm install` once, then `npm run dev`), the address, the environment variables, the tests, and what isn't verified.
- **Done when:** every success criterion in the intent is true (table in 4.6).

### If time runs short

Cut in this order: the accessibility scan, the component tests of forms, the screenshots test. Never cut: the rule tests, the persistence tests, the console-error check, and the dashboard's visual polish.

## 3. Risks

Ordered by how likely they are to hurt and how much.

| # | Risk | What the plan does | Phase |
|---|---|---|---|
| 1 | **Drag and drop.** Dropping at any position, saving the order, a column that scrolls, keyboard moves and strict mode all have to work together. Nested scroll areas make the library log warnings. Playwright dragging is easy to get flaky. Two quick drops can overtake each other. | A spike first (call 9). The reorder logic is a pure function with its own tests. The server's `move` is finished and tested in Phase 5, before any board exists. Moves run one at a time. The drag helper moves in steps and falls back to the keyboard. If the library fails the spike, switch to `@dnd-kit` before building more. | 8 |
| 2 | **The stage rule drifts.** Three paths change a stage: drag, edit, and create at Won or Lost. A fourth, the reorder within one column, must not change it. A copy of the rule anywhere else would behave slightly differently. | One function. A search finds no other writer. Tests cover every path, including the reorder that must leave probability alone and the contact who is a customer already. | 5, 8 |
| 3 | **The sample data is wrong or dull.** Every screen shows it, so a mistake looks like a bug somewhere else, and flat data makes the charts look unfinished. History has to agree with each deal's stage. | Tests of the invariants, such as each deal's last move ending at its stage and 12 months of Won deals. The seed prints a summary. The builder looks at the numbers before building the dashboard. | 2 |
| 4 | **New major versions.** TypeScript 7, Vite 8, Vitest 5, React Router 8, TanStack Table 9, Zod 4 and Recharts 3 are recent. Most examples online show older versions, and a pair of them may not work together, such as React Hook Form's resolvers with Zod 4. | A toolchain check in Phase 1 before anything is built on it. Read current docs. Wrap each library in one of our components. Exact versions are locked. A fallback is allowed and recorded. | 1 |
| 5 | **Dates and time.** Late, overdue, month windows and "in the future" all depend on today, and on UTC against local time. Most bugs here show up only near month edges or at midnight. | The server owns today, and the browser gets it from `/api/meta` (calls 3 and 4). Date functions take `today` as an argument, and no code reads the browser's clock for today's date or the current time. End-to-end tests run in UTC on a fixed date. Tests use the first and last day of months and the year boundary. | all |
| 6 | **The dashboard doesn't look stunning, or its numbers disagree with the data.** The intent protects the visuals above everything else. | Built in Phase 7, not at the end, with a Recharts spike first. All figures come from the server, and the end-to-end test computes the same numbers on its own from the lists. Comparison with the mockup at two sizes. | 7, 9 |
| 7 | **The reset command destroys real work.** | Backup first, a yes at the prompt, `--yes` only when typed. The tests prove the backup holds the old rows. Test mode refuses to open the real database file. | 2 |
| 8 | **Windows, Mac and Linux.** Only Windows can be tried here. Reload mode can leave a server process running after Ctrl+C. The first `uv run` downloads Python 3.12 if it is missing, so it needs internet once. | No inline environment variables, no shell-only syntax. `concurrently --kill-others`. A manual check that ports are free after Ctrl+C. STATUS.md documents `npm install` once and the one-time download, and says that Mac and Linux are not verified. | 1, 9 |
| 9 | **Linked-record rules.** The counts in a delete dialog must equal what the delete removes, and foreign keys must really be on. | One delete plan feeds both. A test deletes with the count shown and compares row totals before and after. A test proves that a foreign-key violation raises. | 3 to 6 |
| 10 | **Forms.** The deal form has dependent selects and stage-driven defaults, and server errors have to appear next to the right field. | `FormDialog` and the `422` mapping are built once, on the simplest record, in Phase 3. The deal form's behavior has component tests. | 3, 5 |
| 11 | **End-to-end flakiness.** Shared state, timing, busy ports. | One worker, a reset before every test, locators by role and label, no fixed waits, servers on ports of their own that are never reused, a fixed date. | all |
| 12 | **The build is long and may be interrupted.** | Each phase leaves a passing suite and a line in STATUS.md saying where to continue. The cut line is in section 2. | all |
| 13 | **Spec gaps.** Call 5 changes a rule. The spec's own wording may also hide a gap that only shows up when it is built. | Every call is numbered in 1.6. Anything new found while building goes in STATUS.md under "Decisions", with the reason. | all |

**Riskiest steps, in order:** Phase 8 (the board), Phase 2 (the data), Phase 1 (the toolchain), Phase 7 (the charts).

### Decided against

- **Migrations (Alembic).** The spec says none for the MVP. `npm run seed` rebuilds the database.
- **ORM models.** The stack says SQLAlchemy Core with no raw SQL.
- **Types generated from the OpenAPI file.** The API is small, and hand-written types in each area's `api.ts` are easier to follow. Worth revisiting if it grows.
- **Layers of abstraction.** Repository or service classes, a generic CRUD base, an event bus for "deal won", `common` or `utils` folders and re-export files. Plain functions in one folder for each business area do the job, and adding an area is adding a folder.
- **Owner or user columns now.** The spec says sign-in is not designed in. Adding them with Supabase is the first schema change, and that is when migrations come in, built from the table definitions in `tables.py`.
- **A state library such as Redux or Zustand.** Query cache, the address bar and component state cover every need here.
- **A ready-made component kit.** It would fight the brand. Radix primitives with Tailwind give full control.
- **Search, sort and paging on the server.** The intent says the browser does it, for up to a few hundred records.
- **Picture-comparison tests of the look.** They break on every small change. The by-eye pass and the screenshots in `test-results/` cover criterion 8.
- **Opening the browser automatically on `npm run dev`.** Not needed. The address is printed.

## 4. Proof

### 4.1 How the tests are kept honest

- Each layer uses its own database and never touches `data/accountable.db` (RUN-5, call 3). pytest uses a temporary file. Playwright uses `e2e/.tmp/e2e.db`.
- The date is fixed at `2026-06-15`, a Monday, with `ACCOUNTABLE_TEST_MODE=1`.
- The end-to-end tests start the app on ports 8100 and 5273 themselves, so `npm run dev` can stay running.
- The shared fixture fails a test on any console error or warning, page error, failed request or request to a host other than localhost.
- Test names start with the spec ID they prove.
- Expected numbers in end-to-end tests are worked out in the test from the plain lists in `/api`. They are not read back from the endpoint under test.

### 4.2 Backend tests (pytest, `backend/tests/`)

| File | What it proves | Spec | Phase |
|---|---|---|---|
| `test_config.py` | The fixed date applies only in test mode. Test mode refuses the real database path. `/api/meta` returns today, now and the six stages with usual probabilities. Foreign keys are on. The default database path is the same from any working directory. A request that fails rolls its changes back. The reset endpoint doesn't exist outside test mode (added in Phase 2). | RUN-5, calls 3, 4 and 17 | 1, 2 |
| `test_rules_unit.py` | The pure functions in `deals/stages.py` and `dashboard/periods.py`, with no database. Usual probability per stage. `is_late` for open with a past date, due today, no date, Won and Lost. Expected revenue rounds once after summing, with an example where rounding each deal would differ. Furthest stage reached, including Lost and no history. Month windows for 3, 6 and 12, across a year boundary. | RUL-8, RUL-10, DSH-1, DSH-5 | 3 to 7 |
| `test_seed.py` | Counts, industries, statuses and stages. Every month of the last 12 has a Won deal. At least 4 late deals, 8 follow-ups due within 14 days, 5 overdue, some done. Main contacts of Won deals are customers. Each deal's moves are in order and end at its stage. The fixed examples exist. Another date shifts every date. The same inputs give the same rows. First start fills a missing database and leaves an empty one empty. Reset works with a connection open. The backup holds the old rows. The command makes no prompt without a terminal. | SEED-1 to 8, RUN-2, RUN-4, concern 1 | 2 |
| `test_organizations.py` | Create, read, edit and delete. Trimming, lengths, website normalising. Counts of contacts and open deals. Delete impact equals what is removed, with row totals compared. `404` and `422` shapes. | 1.2, RUL-1 | 3 |
| `test_contacts.py` | Create, edit, delete. The organization must exist. Status starts as lead. Delete refused with `409` naming the deals. Delete removes the contact's activities. Organization change blocked while the contact is a main contact, allowed otherwise. Detail includes deals. | RUL-3, RUL-9 | 4 |
| `test_deals.py` | Validation: the contact belongs to the organization, value and probability ranges. Create at Won or Lost applies RUL-6. Edit with and without a supplied probability or close date. A blank close date at Won or Lost becomes today. The contact becomes a customer once and a second Won deal adds no second entry. None of it is undone when a deal leaves Won. The entry text. Organization change needs a contact from the new organization. Delete removes activities and stage moves. | RUL-2, RUL-6, RUL-7, RUL-8, calls 5 to 7 | 5 |
| `test_move.py` | Within a column up, down, to the top and to the bottom. An index past the end is clamped. Into an empty column. Across columns, both are renumbered from 0 with no gaps. A same-stage move adds no entry and leaves a hand-set probability alone. Returns the flags for the toast. | RUL-6, PIP-3, PIP-8 | 5 |
| `test_activities.py` | Log on a contact, on a deal, on neither and on both (refused). Lengths. A future time is refused. Clearing the follow-up date clears done. Done needs a follow-up. Edit and delete. System entries refused. | 1.2, RUL-4, DET-8 | 6 |
| `test_timelines.py` | A contact's timeline holds its own entries and its deals' entries, newest first, with ties broken by id. A deal's timeline holds its own. System entries have no edit flag. | RUL-5, DET-6 | 6 |
| `test_dashboard.py` | Tile figures against numbers worked out in the test. Month buckets for 3, 6 and 12 with empty months as zero, deals closed on the first and last day of a month, and one a day outside the window. The funnel for a deal lost at Proposal, a deal created straight into Lost, a deal with no history, and the carried-on percentage. Pipeline by stage with expected revenue. Follow-ups: overdue first and oldest first, then the next 14 days soonest first, day 14 in and day 15 out, done ones out. Recent activity holds 10 entries including system ones. A change shows in the next request. | DSH-1 to 8, RUL-10, RUL-11 | 7 |
| `test_persistence.py` | Write, close the engine, start a new app on the same file, and read the data back. | RUN-3 | 3 |

### 4.3 Frontend unit and component tests (Vitest)

| File | What it proves | Spec | Phase |
|---|---|---|---|
| `lib/format.test.ts` | `USD 48,000`, `USD 0`, large values. Compact axis numbers (`50K`, `1.2M`). Dates as `15 Jun 2026`. 24-hour times. Plurals, and the counts sentence (`3 contacts, 2 deals and 11 activities`, `1 contact and 1 deal`). Due labels: `Tomorrow`, `Tue 22 Dec`, `1 day overdue`, `9 days overdue`. | 2.5, DSH-6 | 3 |
| `lib/dates.test.ts` | `isLate` and `isOverdue` on the same table of cases as the backend. Month windows and labels, with the year shown at January. | RUL-8, DSH-1 | 3 |
| `lib/table.test.ts` | Search is case-insensitive, needs every word, and sees joined names. Sort by number, date, text, stage and status, with empty values last, and reverse. The address state reads and writes. | TBL-2 to 4 | 3 |
| `features/*/schema.test.ts` | One file for each area. Each rule gives the spec's message. | 2.7 | 3 to 6 |
| `features/pipeline/pipeline.test.ts` | Column grouping and order. Totals count open deals only. Expected revenue rounds once. `applyMove` within a column, across, into an empty one, with an index past the end, and a rollback. | PIP-1, PIP-3, PIP-5, RUL-10 | 8 |
| `components/DataTable.test.tsx` | Heading click sorts and a second click reverses. The count and `Showing 5 of 24`. The empty and no-results messages. Row click opens the record and the row buttons don't. | TBL-1, 3, 6, QUA-6 | 3 |
| `components/ConfirmDelete.test.tsx` | It shows the consequence text it is given. The blocked variant names the deals and has no delete button. | RUL-1, RUL-3 | 3, 4 |
| `features/deals/DealForm.test.tsx` | Changing the stage fills probability, and close date for Won and Lost. Changing the organization clears the contact. The contact select is off until an organization is chosen. An organization without contacts shows the message and link. A server `422` shows next to its field. | 2.5 | 5 |
| `features/activities/Timeline.test.tsx` | System entries show no edit or delete. Deal entries on a contact page name and link the deal. The empty message. | DET-6, DET-7 | 6 |

### 4.4 End-to-end tests (Playwright, `e2e/`)

Each test starts from reset data and the shared fixture.

| File | The test | Spec | Phase |
|---|---|---|---|
| `smoke.spec.ts` | Opens `/` and lands on the dashboard. All five sections open from the rail. The page titles read `Name · Accountable`. No console message and no outside request. | RUN-1, QUA-5, concern 8 | 1 |
| `seed-command.spec.ts` | Edit and delete some records, run the seed command against the running test database, reload, and find the sample data back. The backup file exists and holds the changed data. | RUN-4, concern 1 | 3 |
| `organizations.spec.ts` | Add, search, sort by clicking a heading, edit and delete, then reload and see each change kept. Each save shows a toast. A click on a row opens the record, and the row's edit and delete buttons don't. Deleting from the record's page returns to the table. Searching and sorting send no request to the server. | TBL-1 to 9, DET-4, RUN-3 | 3 |
| `contacts.spec.ts` | The same for contacts. The status filter with counts, in combination with search. The address keeps the view, and Back returns to it. Add a contact from an organization's page. A contact's page shows its organization and its deals. Deleting from the contact's page returns to the table. | TBL-4, TBL-7, DET-1, DET-2, DET-4 | 4 |
| `delete-rules.spec.ts` | Delete the organization with 3 contacts and 2 deals: the dialog counts equal the numbers read from the API, and those records are gone afterwards. Try to delete the contact who is a main contact: the dialog names both deals. Change the main contact on them, then delete. Try to move a main contact to another organization: refused. | RUL-1, RUL-3, RUL-9 | 4 |
| `deals.spec.ts` | Add, search (a word from the organization and a word from the contact), sort, edit and delete. The edit form's stage change fills probability and date. The Late chip shows on the late deals and their count equals the dashboard's. Add a deal from an organization's page. A deal's page shows its organization, main contact, stage, value, probability and close date. Deleting from the deal's page returns to the table. | TBL-8, DET-3, DET-4, RUL-6, RUL-8, call 8 | 5 |
| `activities.spec.ts` | Log a call with a follow-up on a contact. It shows first in the timeline and on the dashboard's list. Mark it done and it leaves. Edit and delete an activity. System entries have no edit or delete. Move a deal to Won in its edit form: the entry shows on the deal's timeline, on its contact's timeline with the deal named, and in recent activity, and the contact is a customer. | DET-5 to 8, RUL-5, RUL-6 | 6 |
| `dashboard.spec.ts` | The four figures equal numbers worked out in the test from `/api/deals` and the activities. The line and bar charts have one point or bar for each month, and 3, 6 and 12 change them. The pipeline bar's stages and the funnel's rows and percentages are right. Follow-ups are in the right order with the right chips. Recent activity shows 10 entries. Winning a deal changes the Won figures by that deal's value. A new overdue follow-up raises the attention count by one. | DSH-1 to 8, criteria 6 and 7 | 7 |
| `pipeline.spec.ts` | Six columns in order, with totals that match the deals. A card shows the deal name, organization, main contact, value, probability and close date, and a click opens the deal. Drag to Won: the toast text, the totals change at once, and after a reload the card is still there with probability 100 and today's date. The contact is a customer. Drop in the middle of a column and after a reload it is still there. Drag to Lost. Escape cancels a drag. Move a card with the keyboard. Add a deal in a column: it starts at that stage, at the top. The top Add deal button starts at New. Late cards have the chip. A failed save (the move request is made to fail) puts the card back and shows the message. | PIP-1 to 8, criterion 4 | 8 |
| `states.spec.ts` | Each table with no records. A search with no results. A missing record and a missing page. The server unreachable. A slow response shows the loading state. | QUA-6, 2.7 | 9 |
| `keyboard-a11y.spec.ts` | The keyboard reaches every control on each screen, with a visible focus ring. A dialog holds focus and Escape closes it. Under the reduced-motion setting, animations are off. The axe scan finds no serious or critical issues on any of the eight screens. | QUA-2 to 4 | 9 |
| `screens.spec.ts` | Opens every screen at 1280 by 720 and 1440 by 900 and saves a full-page screenshot to `test-results/screens/`, ready for the by-eye pass. It asserts nothing about the look. | QUA-1, criterion 8 | 9 |

### 4.5 Checked by eye and by hand

Done in Phase 9, in a real Chrome, at 1280 by 720 and at 1440 by 900, with the console open. Each screen is also compared with the brand and with the mockup.

- Start from a fresh `data/`. Land on the dashboard. Change the selector. Win a deal and watch the figures.
- Organizations, Contacts and Deals: add, search, sort, edit and delete one record in each. Open one of each, read its page, log an activity with a follow-up, and mark it done.
- Delete an organization and read its dialog. Try to delete a main contact.
- Pipeline: drag to another column, to a place within a column, to Won and to Lost. Add a deal in a column. Look at late cards and at the totals as a card moves.
- Resize to 1280 and scroll the board sideways.
- Check that chart marks and the edges of form fields stand out from their background. The accessibility scan measures text only (QUA-3).
- Reload, stop and start the app, and check that every change is still there. Run `npm run seed`, then check that the sample data is back.
- Press Ctrl+C and check that ports 8000 and 5173 are free.

Not verified: Mac and Linux. The scripts use no shell-specific syntax, and STATUS.md says so.

### 4.6 Where each success criterion is proved

| Criterion | Proof |
|---|---|
| 1. Start with one command, land on the dashboard with data | `smoke.spec.ts`, `test_seed.py`, the fresh-start check in 4.5 |
| 2. Add, find, sort, edit, delete, persist, reset | `organizations`, `contacts`, `deals` and `seed-command` specs, `test_persistence.py`, the delete and organization tests |
| 3. Status filter, linked records on each page | `contacts.spec.ts`, `delete-rules.spec.ts`, `test_contacts.py` |
| 4. Pipeline drag, probability, close date, order, totals, late | `pipeline.spec.ts`, `test_move.py`, `test_deals.py`, `features/pipeline/pipeline.test.ts` |
| 5. Timelines, stage entries, customer on Won, follow-ups | `activities.spec.ts`, `test_timelines.py`, `test_activities.py` |
| 6. Dashboard matches the data and the selector | `dashboard.spec.ts`, `test_dashboard.py` |
| 7. Sharp, modern, on brand, stunning dashboard | `keyboard-a11y.spec.ts` (contrast and focus), the screenshots, the by-eye pass |
| 8. Used end to end in a real browser, no console errors | The by-eye pass in 4.5, plus the console guard in every end-to-end test |

### 4.7 Where each spec ID is delivered and proved

All 64 IDs in `docs/spec.md`. "Delivered in" is the phase that builds it. Where two phases are named, the first builds the server side or the base piece and the second builds the screen or finishes it. In "Proved by", a file ending in `.spec` is an end-to-end test, `test_` is pytest and `.test` is Vitest.

| ID | What it requires | Delivered in | Proved by |
|---|---|---|---|
| RUN-1 | `npm run dev` starts both parts, the app opens on the dashboard, no internet needed | 1 | smoke.spec, fresh-start check (4.5) |
| RUN-2 | A missing database is created and filled. An empty one stays empty | 2 | test_seed |
| RUN-3 | Every change is saved to the SQLite file | 1 (database), 3 (first use) | test_persistence, organizations.spec |
| RUN-4 | `npm run seed` resets the data, with the app running or not | 2 | test_seed, seed-command.spec |
| RUN-5 | `npm test` runs everything on a separate database | 1 | test_config |
| RUN-6 | STATUS.md documents the commands and the address | 9 (a line added in every phase) | Read by hand in Phase 9 |
| RUL-1 | Deleting an organization deletes its contacts, deals and activities | 3 | test_organizations, ConfirmDelete.test, delete-rules.spec |
| RUL-2 | Deleting a deal deletes its activities and stage moves | 3 (helper), 5 | test_deals |
| RUL-3 | Deleting a contact deletes its activities, and is refused for a main contact | 4 | test_contacts, ConfirmDelete.test, delete-rules.spec |
| RUL-4 | Deleting an activity removes only it. System entries can't be deleted | 6 | test_activities, activities.spec |
| RUL-5 | A contact's timeline includes the entries of its deals | 6 | test_timelines, activities.spec |
| RUL-6 | A stage change records the move, sets probability and close date, makes a customer | 5, 8 (drag) | test_deals, test_move, deals.spec, pipeline.spec |
| RUL-7 | None of RUL-6 is undone when a deal leaves Won | 5 | test_deals |
| RUL-8 | A deal is late when open, dated and past its date | 3 (browser), 5 (server) | test_rules_unit, dates.test, deals.spec |
| RUL-9 | A contact can't change organization while it is a main contact | 4 | test_contacts, delete-rules.spec |
| RUL-10 | Open value and expected revenue, rounded once | 7 (dashboard), 8 (board) | test_rules_unit, test_dashboard, pipeline.test |
| RUL-11 | Won deals are counted in the month of their close date | 7 | test_dashboard |
| TBL-1 | Count, search box, add button, edit and delete on each row | 3, 4 and 5 (one table each) | DataTable.test, organizations.spec, contacts.spec, deals.spec |
| TBL-2 | Search is case-insensitive, needs every word, sees joined names | 3 | table.test, deals.spec |
| TBL-3 | Click a heading to sort, by the real type | 3 | table.test, DataTable.test, organizations.spec |
| TBL-4 | Search, sort and filter live in the address | 3, 4 (status filter) | table.test, contacts.spec |
| TBL-5 | All rows load at once, with search and sort in the browser | 3 | organizations.spec (no request on search or sort) |
| TBL-6 | A row click opens the record. The row buttons don't | 3 | DataTable.test, organizations.spec |
| TBL-7 | Contacts filter by status, with counts | 4 | contacts.spec |
| TBL-8 | The Deals table marks late deals | 5 | deals.spec |
| TBL-9 | Add and edit in a dialog, with a toast | 3 | organizations.spec |
| DET-1 | Organization page with Contacts and Deals lists and add buttons | 3 (lists), 4 and 5 (add buttons) | contacts.spec, deals.spec |
| DET-2 | Contact page with organization, deals and timeline | 4, 6 (timeline) | contacts.spec, activities.spec |
| DET-3 | Deal page with details, Late chip and timeline | 5, 6 (timeline) | deals.spec, activities.spec |
| DET-4 | Edit and Delete on each page. Deleting returns to the table | 3, 4, 5 | organizations.spec, contacts.spec, deals.spec |
| DET-5 | Log activity button on contact and deal pages | 6 | activities.spec |
| DET-6 | Timelines newest first, with icon, text, time and follow-up line | 6 | Timeline.test, test_timelines, activities.spec |
| DET-7 | Edit and delete activities. None on system entries | 6 | Timeline.test, activities.spec |
| DET-8 | Done checkbox on the timeline and the dashboard | 6 (timeline), 7 (dashboard) | test_activities, activities.spec, dashboard.spec |
| PIP-1 | Six columns in order, cards in saved order | 5 (positions), 8 | pipeline.test, pipeline.spec |
| PIP-2 | Card contents, with probability ring and Late chip | 8 | pipeline.spec |
| PIP-3 | Drag to a column or a place in it, kept after reload. Gap, Escape | 5 (`move`), 8 | test_move, pipeline.test, pipeline.spec |
| PIP-4 | Move cards with the keyboard | 8 | pipeline.spec |
| PIP-5 | Column and top figures change as soon as a card drops | 8 | pipeline.test, pipeline.spec |
| PIP-6 | Plus button on each column and the top Add deal button | 8 | pipeline.spec |
| PIP-7 | A failed save puts the card back and says so | 8 | pipeline.test, pipeline.spec |
| PIP-8 | A toast after a move that sets a date or makes a customer | 5 (flags), 8 | test_move, pipeline.spec |
| DSH-1 | Selector for 3, 6 or 12 months, starting at 6 | 7 | test_rules_unit, test_dashboard, dashboard.spec |
| DSH-2 | Four figures at the top | 7 | test_dashboard, dashboard.spec |
| DSH-3 | Revenue line and deals bar, following the selector | 7 | test_dashboard, dashboard.spec |
| DSH-4 | Open pipeline by stage, as a bar and a table | 7 | test_dashboard, dashboard.spec |
| DSH-5 | Sales funnel with carried-on percentages and the Lost total | 7 | test_rules_unit, test_dashboard, dashboard.spec |
| DSH-6 | Follow-ups, overdue first, then the next 14 days | 7 | format.test, test_dashboard, dashboard.spec |
| DSH-7 | Recent activity, the latest 10 entries | 7 | test_dashboard, dashboard.spec |
| DSH-8 | Figures match the data and update with no manual refresh | 7 | test_dashboard, dashboard.spec |
| SEED-1 | About 24 organizations, 48 contacts, 48 deals | 2 | test_seed |
| SEED-2 | Contacts at every status. Main contacts of Won deals are customers | 2 | test_seed |
| SEED-3 | Deals at every stage, Won deals in each of 12 months, 4 or more late | 2 | test_seed |
| SEED-4 | About 120 activities and a full stage history for each deal | 2 | test_seed |
| SEED-5 | At least 8 follow-ups due soon, 5 overdue, some done | 2 | test_seed |
| SEED-6 | All dates are relative to the day of seeding | 2 | test_seed |
| SEED-7 | Fixed examples for the tests | 2 | test_seed, delete-rules.spec |
| SEED-8 | The same seed always gives the same records | 2 | test_seed |
| QUA-1 | Built for 1280 pixels wide and up. No phone layout or dark mode | 1 (shell), checked in 9 | screens.spec, by eye (4.5) |
| QUA-2 | Keyboard use, focus ring, labels, dialogs that hold focus | 1 (focus ring), 3 (fields, dialogs), 8 (cards), checked in 9 | keyboard-a11y.spec |
| QUA-3 | Contrast of 4.5:1 for text and 3:1 for edges and marks | 1 (colors), checked in 9 | keyboard-a11y.spec (text), by eye (marks and edges) |
| QUA-4 | Short animations, off under reduced motion | 1 (rule), 8 (drag effects) | keyboard-a11y.spec |
| QUA-5 | No error in the browser console | 1 (fixture), every phase | every end-to-end test |
| QUA-6 | Plain messages for empty, no result, loading and error | 3 (components), checked in 9 | DataTable.test, states.spec |
