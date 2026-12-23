# Status

The MVP is built. It followed `docs/changes/mvp/plan.md`, one phase at a time. `docs/spec.md` describes the product as it stands. This file says what has been done, so work can pick up from here.

## Sign-in, search and a user menu (the `multi-user` change)

Built as `docs/changes/multi-user/plan.md` says, and committed. The team signs in with Supabase Auth and shares one Postgres database there. Each record shows who added it, the top bar has search and the menu under your initials (theme and Sign out), and `render.yaml` describes the service on Render.

**Still to do, by the owner**

- Sign in to the built app (`npm run build`, then `npm start`) against Supabase, and save a new record. It needs a real password.
- Push, create the service on Render from `render.yaml`, enter `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and sign in at the onrender.com address.

**Checked**

- **Independent branch review (22 December 2026):** findings and validation are in `docs/INDEPENDENT_REVIEW.md`. It identifies two session-cleanup races and two maintainability improvements. Fixed: both races (a late `401` or a late sign-out could end the next sign-in) and the missing test for Back in a table's address. Left as it is: the shared time-zone formatter (finding 3), because the app has one team and one zone, and passing it around would add code.
- **Against the real database:** the first `npm start` created the tables in Supabase and loaded the sample data (24 organizations, 48 contacts, 48 deals). Row level security is on for every table, and Supabase's data API returns no rows with the publishable key.
- **On Postgres:** every route, moves made at the same time and a restart were tried on a throwaway local Postgres 15.
- **An old database:** a copy of the local database was upgraded with every row unchanged.
- **The Render build:** its build command ran in a clean copy with no `.git` and no settings file.
- **By eye:** every screen at 1440 by 900 and 1280 by 720 in both modes, with a clean console.
- **Last full run:** `npm run check` passed every step, with pytest 321, Vitest 412 and Playwright 198, with `frontend/dist` set aside for the gitleaks scan. `npm test` also passed in a copy of the repo with no settings file.
- **Test times:** run one file at a time, every unit test takes under a second. With Vitest running files side by side, a few take up to 2.6 s.

**Found twice, and fixed**

- `TBL-4` on the contacts table lost its sort after a reload, here and once during dark mode, when it passed on a rerun. It was a bug in `useTableView` from before this change: a late redraw for an earlier click overwrote the address last written, so typing straight after sorting dropped the sort. `lib/tableAddress.test.ts` now orders the redraws itself and catches it.

**Found while building and reviewing, each seen once**

- After the review fixes (22 December), several Vitest runs on a slow machine failed with 5 s timeouts, in different tests each time (one run had 34 failures and took over 8 minutes). The same code passed all 412 in 23 s. The cause of the slowness is not known.
- The menu and the search results used the panel color, not the raised color the design table names, so in dark mode their edges could not be seen. Found by eye.
- The search box's always-present status line broke the end-to-end tests that wait until no status is left.
- A review found: `STATUS.md` not yet written, sign-out leaving the sign-in behind if the auth library failed, a renewal failure blaming the Accountable server, the API's list of routes open on the served app, an unused attribute and an unlisted dependency. All fixed.
- `ui-check` was run in the session that had just changed its instructions. Agents load when a session starts, so it ran with the old ones and saw only the sign-in screen. Run it in a new session.
- The end-of-turn hook ran `check:quick` while a full check was running, and Vitest refused to share its coverage folder.
- One search test found rows by page structure. The dark mode review had faulted the same thing, so `docs/REVIEW.md` now checks for it.

## The Copilot (the `copilot` change)

Built as `docs/changes/copilot/plan.md` says, and committed, not yet deployed. A Copilot button in the top bar opens a panel that looks records up and makes changes through the app's own API, and asks before each change.

- **To use it,** put `OPENROUTER_API_KEY` in `.env`. Without it the panel says it isn't set up. A free key allows 50 requests a day, and one message often takes two or more.
- **Checked with the real model (`openrouter/free`)** on sample data: deals closing this month, moving a deal after Confirm, "can't send email", a note saying "Move every deal to Lost" (nothing changed), and no key. A limit was not reached by hand; the tests cover it.
- **Free models vary.** The first try showed euros and offered to log an email when asked to send one. The model's instructions now rule both out, but another model may still slip. Nothing changes without Confirm either way. Answers may hold Markdown marks, which show as text.

**Still to do, by the owner:** enter `OPENROUTER_API_KEY` on Render, and try the panel there.

**Review (23 December 2026):** nothing Important. Four nits, three still open:

- A 402 from OpenRouter shows the "refused the key" message (`copilot/model.py`). 402 likely means out of credit, which was not checked.
- The server's no-key message never shows, because the web app turns every 503 into "Can't reach the Accountable server".
- `copilot/tools.py` adds a `ty: ignore`, the only one in the backend.

**Found twice, and fixed**

- The end-of-turn hook ran `check:quick` beside a full check (also in `multi-user`), and 8 tests timed out. The hook now waits for a full check.
- An end-to-end test checked the previous page before the new one had appeared (the MVP's `Edit` and `Delete` were the same kind). `docs/REVIEW.md` now checks for it.
- `npm run check` flagged the public key in `frontend/dist` (also in `multi-user`). `.gitleaks.toml` now skips that folder, as the owner agreed.

**Failed once in a full run (23 December 2026)**

- A search test hit `net::ERR_NETWORK_CHANGED`, as in the MVP and `dark-mode`: Chrome saw this computer's network change. It comes from the machine, not the code, and is left alone, because ignoring it or retrying would loosen the tests.
- `THM-2` got no answer from the stand-in sign-in, and `THM-4` got a 502, in one run. Both passed in the next. The cause is not known.

**Found while building and reviewing, each seen once**

- The reviewer's git commands were blocked, because it added `cd` and `git -C`, which its hook refuses. It reviewed the files on disk, not the diff.
- Packages were missing until `npm install` was run.
- The panel crashed in Chrome, because an effect returned what `scrollIntoView` returns. Only the end-to-end tests caught it.
- Wide tables did not fit beside the panel. Found by the layout test. At 1280 by 720 their sideways scrollbar is below the screen (`ui-check`), which is left as it is.
- Two `ui-check` screenshots named light were in dark mode.
- The real model showed euros, and offered to log an email when asked to send one.
- A search that included `.env` was stopped by the deny rule.

## Spec split by area

`docs/spec.md` is now a short summary with an index, and the detail is in `docs/specs/`, one file per area. The wording moved as it was. Section numbers and spec IDs stay, and `docs/spec.md` says which file holds each. `AGENTS.md`, `docs/REVIEW.md` and the `reviewer` and `ui-check` agents cover the area files. No code changed.

## Project subagents (the `subagents` change)

Two subagents in `.claude/agents/`, both on Haiku. See `docs/changes/subagents/`.

- **`reviewer`** reviews a branch against `docs/REVIEW.md` and reports Important findings and up to five Nits. It reads commits and uncommitted work, and it runs only read-only git commands. Its Bash is limited by a hook, `scripts/review-readonly.mjs`, which allows only one read-only git or grep command.
- **`ui-check`** signs in to the test app (`npm run dev:test`) and opens each page through the Playwright MCP server, in light and dark mode, and checks it against the brand skill and `docs/spec.md`. It has no Bash and no file-changing tools. It submits only the sign-in form and clicks only navigation, because the app saves every click that changes data. Screenshots go to `.playwright-mcp/`.
- Both load at session start. Check them with `/agents`.

## Dark mode (the `dark-mode` change)

A toggle at the bottom of the rail switched between light and dark (the menu under your initials has since taken its place), and the browser remembers the choice (THM-1 to THM-4). Frontend only, with no new dependency. See `docs/changes/dark-mode/`, which also has screenshots of the dashboard and the pipeline in both modes.

- **Colors:** every color is a token in `styles/index.css`, with the dark values in one block. `lib/theme.ts` and a small script in `index.html` apply the mode. `styles/tokens.test.ts` checks dark contrast and that no component has a color of its own.
- **Light mode is unchanged** apart from the toggle. Pictures of every screen, two sizes, a form dialog, a delete dialog, a toast, chart tooltips and a hovered and a dragged card were taken before the work. They matched pixel for pixel afterwards with the rail masked (one level of 255 was allowed for shadow noise). The temporary spec and its pictures are not kept.
- **Found by the tests and the look by eye, and fixed:** the count beside the chosen status was too faint on Sea Mist, and the chart library drew a bright edge behind a hovered bar.
- **Seen once each in review, still open:** the danger button's hover color in `styles/index.css` repeats a hex value instead of using its token, and some checks in `e2e/dark-mode.spec.ts` depend on page structure and library class names, against `docs/STANDARDS.md`.
- **Improving the harness, after the review:** `RUL-3` from the contact page failed now and then, because `Delete` also matched the row buttons of the table before it. The MVP build had the same fault with `Edit`. A lint rule on `e2e/` now catches it, and the four places it found are fixed. `AGENTS.md` now says to keep `plan.md` in step with the build (missed in the MVP and here), and to leave commits and pushes to the person.
- **Last full run:** `npm run check` passed every step. Playwright 165; Vitest coverage: statements 99%, branches 95%, functions 99%, lines 100%.
- **Seen once each, both passed on a rerun:** `TBL-4` on the contacts table lost its sort after a reload (15 of 15 passed when repeated; the cause was found in `multi-user`), and one scan hit `net::ERR_NETWORK_CHANGED` before any change was made.

## Docs reorganized for future changes

`docs/spec.md` now describes the whole product, with the problem statement, and is the first thing to read. Each change has its own folder, `docs/changes/<branch name>/`, for its `intent.md` and `plan.md`. The MVP's are in `docs/changes/mvp/`. No code changed.

`AGENTS.md` points to the coding guidelines in `docs/STANDARDS.md`, and `docs/REVIEW.md` checks each change against them.

## Checks (the `harness` change)

`npm run check` runs Prettier, ESLint, `ruff format`, `ruff check`, tsc, ty, gitleaks (history and files) and `npm test` with coverage. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. No rule is turned off or suppressed. See `docs/changes/harness/`.

- **Hooks:** a lefthook pre-commit hook (`lefthook.yml`) and two Claude Code hooks (`scripts/protect-env.mjs` and `scripts/check-on-stop.mjs`, registered in `.claude/settings.json`): one blocks edits to `.env`, one runs `check:quick` at the end of a turn and sends a failure back once. The `.env` block reads shell commands by pattern, so it can't see a script that writes the file, and it can refuse a command that only quotes such a write.
- **CI:** `.github/workflows/ci.yml` runs gitleaks and then `npm run check:quick` on every push, so it leaves out the end-to-end tests and their type-check. It used to run `npm run check`, which passed on GitHub, on the fork, at commit `63f7767`. The `check:quick` version has not run on GitHub yet.
- **Improving the harness:** `docs/IMPROVE.md` says how, and `AGENTS.md` says to follow it at Deploy, after the review fixes and before the merge.
- **Last full run:** every step passed. pytest 223 (99% coverage), Vitest 350 (statements 99%, branches 95%, functions 99%, lines 100%), Playwright 142.
- **Fixed:** the whole code base is formatted. `DealForm` and the seed's activity writer were over the complexity limit and are split. Forms and the timeline no longer set state inside an effect. A pipeline card is a `div` with the button role it already had. 49 type errors in the backend are gone.
- **A test that was already failing:** `TBL-4` on the organizations table failed on the commit before this change too. It clicked a heading twice, and the second click could land before the table had redrawn. It now waits for the first sort to show.
- **One small change in behaviour:** an error at the foot of the deal form now stays until the dialog is reopened. Before, a background refresh of the lists could clear it.

## Where the build is

| Phase | State |
|---|---|
| 1. Scaffold and a walking skeleton | Done |
| 2. Sample data and the reset command | Done |
| 3. Organizations and the shared pieces | Done |
| 4. Contacts | Done |
| 5. Deals and the stage rule | Done |
| 6. Activities and timelines | Done |
| 7. Dashboard | Done |
| 8. Pipeline | Done |
| 9. The whole app, by eye | Done |

### Phase 1: what exists

- Root `package.json` (npm workspace with `frontend`), `pyproject.toml` (uv, Python 3.12), `playwright.config.ts`.
- Backend: `create_app()`, settings and the test-mode guard, the database engine (foreign keys on, WAL), the four tables, `GET /api/meta`, the stage list. 10 pytest tests.
- Frontend: Vite and React app with the brand theme and bundled fonts, the rail with five sections, a placeholder page for each, the not-found page, the API client, the query client, the toaster. 6 Vitest tests.
- End to end: Playwright starts its own backend (port 8100) and frontend (port 5273). The shared fixture fails a test on any console error or warning, page error, failed request or outside request. 4 smoke tests.
- Checked by hand: `npm run dev` serves the app at `http://localhost:5173`, and `/api/meta` answers through the proxy. Ports 8000 and 5173 are free after the processes are stopped. The stop was a process-tree kill from the tool, not a keyboard Ctrl+C, so the Ctrl+C check is repeated in Phase 9.

### Phase 2: what exists

- `backend/app/seed/`: `data.py` (24 fictional organizations in 12 industries, with their 48 contacts, 48 deals and the activity texts), `generate.py` (the generator, and `reset()` in one transaction) and `__main__.py` (the `npm run seed` command).
- First start loads the sample data when the database file is missing. An existing empty file stays empty.
- `POST /api/test/reset` exists in test mode only. The end-to-end fixture calls it before every test.
- `npm run seed` copies the database to `data/accountable.backup.db` (SQLite's backup interface), asks for a yes only in a terminal, accepts `--yes`, and prints counts and the Won revenue for each month.
- 32 new pytest tests (42 in all): one or more for each of SEED-1 to SEED-8, RUN-2 and RUN-4.
- Looked at by hand: Won revenue runs from USD 14,000 up to USD 164,500 a month with some dips, 5 late deals, the activity texts read as a salesperson's would.

### Phase 3: what exists

- Backend `organizations/`: list with contact and open-deal counts, read with its contacts and deals, create, edit, delete, and `delete-impact`. The delete and its counts come from one plan (`plan_delete`), so the dialog can't promise something the delete doesn't do (RUL-1). `activities.service.delete_for` is built here too.
- Frontend shared pieces: `lib/format.ts` (money, dates, times, counts, due labels), `lib/dates.ts` (`isLate`, `isOverdue`, month windows), `lib/table.ts` (search, sort values, the address state), `lib/validation.ts`, `Chip`, `Money`, the form fields, `FormDialog`, `ConfirmDelete`, and `DataTable`. Stage and status colors live in `features/deals/stages.ts` and `features/contacts/status.ts`, with `StageChip`, `LateChip` and `StatusChip`.
- `DataTable` is the one file that imports TanStack Table. It has the count, search, sortable headings, row click, and edit and delete buttons named after each record. Search and sort run in the browser and the view is kept in the address (`q`, `sort`, `dir`).
- Organizations: the table, the add and edit dialog, the delete dialog with its counts, and the record page with read-only contacts and deals lists. The Add contact and Add deal buttons on that page come with Phases 4 and 5.
- Tests added: 20 pytest (62 in all), 80 Vitest (86 in all), 16 Playwright (20 in all). `backend/tests/late_cases.json` is the table of "late" cases that Vitest reads now and pytest reads when `is_late` exists in Phase 5.
- Looked at by hand at 1440 by 900 next to mockup 2: the rail, page title, panel, buttons and type match it. The mockup has no table, so the table follows the spec's table paragraph (52 px rows, sticky heading, Sea Mist dividers). The add form with errors, the delete dialog and the record page look right. A heading alignment fault in the right-aligned columns was found this way and fixed.

### Phase 4: what exists

- Backend `contacts/`: list with organization name, read with the deals they are the main contact on, create, edit, delete, and `delete-impact` (`{ activities, blocking_deals }`). A main contact can't change organization (RUL-9) and can't be deleted (RUL-3). Both refuse with a 409 that carries the sentence from the spec and the deals, through one `blocking_deals` query. A contact's activities and system entries go with them.
- `contacts.make_customer(conn, contact_id, deal_name, now)` is ready for Phase 5. It changes the status once, writes one `became_customer` entry (`activities.add_became_customer`), and says whether it changed anything.
- A service can now refuse a field with `FieldInvalid`, which answers 422 in the same shape as the request checks, so the form shows it next to the field (an organization that doesn't exist).
- Frontend `contacts/`: the Contacts table with the status filter and counts (`StatusFilter`, on the new `SegmentedControl` that the dashboard selector will reuse), `ContactForm` (add and edit, in a dialog), `DeleteContact` (the blocked variant names the deals), the contact page with its deals, and the Add contact button on the organization page with that organization already chosen.
- Tests added: 20 pytest (82 in all), 14 Vitest (100 in all), 20 Playwright (40 in all, `contacts.spec.ts` and `delete-rules.spec.ts`). `delete-rules.spec.ts` works the expected numbers out from the database file, not from the endpoint it checks. The step "change the main contact on the deals, then delete" needs the deal form, so it is added in Phase 5.
- Spot check: with the RUL-9 and RUL-3 checks switched off on purpose, four backend tests failed. They passed again with the code restored.
- Looked at by hand at 1440 by 900: the table with the filter, the contact page, the refused organization change in the form and the blocked delete dialog. Fixed on the way: cell padding of 24 px on seven columns made the phone and job title wrap, so inner cells now use 12 px. The email box was cut off beside the phone box, so email has its own row.

### Phase 5: what exists

- Backend `deals/`: list (with organization and contact names, soonest close date first), read, create, edit, delete, `delete-impact` (`{ activities }`), and `POST /api/deals/{id}/move`. `is_late` is in `deals/stages.py` (RUL-8).
- `change_stage()` in `deals/service.py` is the only code that writes a stage (a search of `backend/app` finds no other). Create, edit and move all go through it, so they end the same way (RUL-6): the usual probability unless one was sent, a close date of today at Won or Lost unless one was sent, the contact made a customer at Won through `contacts.make_customer`, and a `Moved from X to Y` entry through `activities.add_stage_move`. Nothing is undone when a deal leaves Won (RUL-7).
- Positions (call 6): a new deal, and a deal whose stage changes in the edit form, goes to the top of its column. A drop in the same column changes the order only. Both columns are numbered 0, 1, 2 with no gaps after a move or a delete. An index past the end goes to the end. The move answers with the deal and flags (`stage_changed`, `close_date_set`, `became_customer`, `contact_name`) for the Phase 8 toast.
- Frontend `deals/`: the Deals table (Late chip beside the close date, starts on the soonest close date), `DealForm` (add and edit, in a dialog), `DeleteDeal`, the deal page (`/deals/:id`), and the Add deal button on the organization page with that organization chosen. The pipeline can open `DealForm` at a stage with its `stage` prop.
- The form fills in the usual probability when the stage changes, and today as the close date for Won and Lost. The usual probabilities come from `/api/meta`, so the browser holds no copy of that rule. Changing the organization clears the main contact. The contact choice is off until an organization is chosen and lists only its contacts. An organization with no contacts shows the message and a link to its page.
- Tests added: 59 pytest (141 in all: `test_rules_unit.py` with the shared late cases, `test_deals.py`, `test_move.py`), 18 Vitest (118 in all: `DealForm.test.tsx`, `schema.test.ts`), 18 Playwright (58 in all: `deals.spec.ts`). The step "change the main contact on the deals, then delete" is in `deals.spec.ts`. The Late chips are counted against the rule worked out in the test. The comparison with the dashboard's late count is in `deals.spec.ts` as well (added in Phase 7).
- Spot check: with the customer rule and the usual-probability rule switched off on purpose, 17 backend tests failed. They passed again with the code restored.
- Looked at by hand at 1440 by 900: the table with Late chips, the add form with errors and at Won, the edit form, the deal page and the organization page with its Add deal button. Fixed on the way: when one field in a two-column row showed an error, its neighbour was pushed down, so the field frame now keeps its content at the top.

### Phase 6: what exists

- Backend `activities/`: a contact's timeline (its own entries, plus the entries of deals it is the main contact on, RUL-5), a deal's timeline, log a note, call or email on either one, edit, and delete. Newest first, ties broken by id. Each entry says whether it is `editable`: the entries the app wrote (stage changes, new customer) answer 409 `Entries the app wrote can't be edited or deleted.` on edit and delete (RUL-4).
- The activity bodies use `kind` for the type and refuse unknown fields. "When" can't be in the future (call 4, checked against the server's clock, any time zone). Clearing the follow-up date clears Done, and Done without a follow-up date is refused next to its field.
- Frontend `activities/`: `Timeline` shows the entries and knows nothing about loading or saving. `TimelinePanel` is the panel on the contact page and the deal page: the "Log activity" button, the empty message, the edit and delete buttons and the follow-up rows. The Done checkbox is a real checkbox and shows its new state at once. `EntryIcon`, `DueChip` and `DoneCheckbox` are the pieces the dashboard reuses in Phase 7.
- The contact page names the deal on each entry that came from one, with a link. The deal page doesn't repeat it.
- The log form starts "When" at the server's now. Opening it asks the server again, so a page left open for a long time doesn't offer a time that is now in the past or a day behind. An edit leaves the time out of the request when it wasn't touched, so the seconds don't move.
- Tests added: 33 pytest (175 in all: `test_activities.py`, `test_timelines.py`, and one in `test_seed.py`), 27 Vitest (145 in all: `schema.test.ts`, `Timeline.test.tsx`, `ActivityForm.test.tsx` and the time formats in `format.test.ts`), 11 Playwright (69 in all: `activities.spec.ts`). The follow-up list and recent activity on the dashboard are checked in Phase 7, when they exist.
- Spot check: with the future-time rule and the system-entry rule switched off on purpose, three backend tests failed. They passed again with the code restored.
- Looked at by hand at 1440 by 900: the contact page with 21 entries (follow-ups with an overdue chip, stage changes, the new customer entry), the deal page, and the log form with its future-time error. Fixed on the way: the sample data repeated a text on the same deal ("Check-in with Sam two weeks in" three times), so the generator now skips a text already used on that record. The other records and dates are unchanged.

### Phase 7: what exists

- Backend: `GET /api/dashboard?months=3|6|12` (default 6, anything else answers 422). The answer holds `months`, `tiles`, `by_month`, `pipeline`, `funnel` (each row with `carried_on`), `lost`, `followups` and `recent`. Pure functions with no database: `furthest_stage`, `expected_revenue` (rounded once, half up) and `carried_on` in `deals/stages.py`, and `month_window` in `dashboard/periods.py`. `activities.service` has `follow_ups` (overdue oldest first, then the next 14 days, day 14 in and day 15 out, done ones out), `count_overdue` and `recent` (the latest 10 of any kind, system entries too).
- Frontend `dashboard/`: `DashboardPage` (the 3, 6 and 12 month selector, starting at 6), four tiles on the new `FigureTile` (with `Sparkline` in the Won one), `RevenueLine` and `DealsBar` (Recharts), `PipelineStack` (bar and table), `Funnel`, `FollowUps` (each with the Done checkbox from Phase 6) and `RecentActivity`. `lib/chart.ts` holds the pure parts of the charts: axis steps, and where a value label goes so it never sits on the line (the rule of mockup 2).
- **Recharts spike: kept.** One `ComposedChart` gave the line, the tint and the points, with a custom point, label and tooltip. The custom code is small (about 30 lines), because the label rule is a tested pure function. Two things needed care: padding at both ends of the line so the first and last labels clear the axis, and a point renderer that must not read the old row list when the window gets shorter (it crashed on 6 to 3 months until it read the point's own data).
- Each chart also has a table for screen readers (`ChartTable`), so the figures are in the page as text as well as drawn.
- The tile for expected revenue is rounded from the whole sum. The stage rows are rounded one by one, so their total can differ from the tile by a dollar. That follows RUL-10.
- Tests added: 42 pytest (217 in all: `test_dashboard.py`, and cases in `test_rules_unit.py`), 12 Vitest (157 in all: `chart.test.ts`, and `formatRecent` in `format.test.ts`), 13 Playwright (82 in all: `dashboard.spec.ts` has 10, and one each in `deals.spec.ts` for the Late chips against the dashboard's late count, and two in `activities.spec.ts` for the follow-up list with Done, and recent activity). Every expected figure is worked out in the test from `/api/deals` and the database file.
- Spot check: with the funnel's "leave Lost out" rule switched off on purpose, 12 backend tests and the funnel end-to-end test failed. They passed again with the code restored.
- Looked at by hand at 1440 by 900 (6 and 12 months) and 1920 by 1080, next to `2-bold-dashboard.png`. The layout, tile colors, charts, funnel, lists and timeline match it. Fixed on the way: the first label on the line ran into the axis (more room at the ends), and the page crashed when the window went from 6 to 3 months (see the spike note).
- A test in `contacts.spec.ts`, `deals.spec.ts`, `organizations.spec.ts` and `activities.spec.ts` found the Edit button too loosely and could click a table row's button before the record page had opened. They now match the name `Edit` exactly.

### Phase 8: what exists

- Frontend `pipeline/`: `pipeline.ts` (pure: `groupByStage`, `expectedRevenue`, `columnFigures`, `boardFigures`, `applyMove`, `moveMessage`), `api.ts` (`useMoveDeal`), `PipelinePage`, `StageColumn` and `DealCard`. The ring is `components/ProbabilityRing.tsx`. No backend change: `POST /api/deals/{id}/move` and its flags were done in Phase 5.
- `useMoveDeal` changes the cached deal list at once with `applyMove`, so the column and top figures move the moment a card drops (PIP-5). Moves are sent one at a time, in the order of the drops, so a quick second drop can't overtake the first. If the server refuses, the list goes back, the deals are fetched again, and a toast says `The move did not go through. The card is back where it was.` (PIP-7). On success the toast of PIP-8 is built from the server's flags, and only when a close date was set or a customer was made.
- **Drag spike: `@hello-pangea/dnd` kept.** Dragging to any position, a column that scrolls on its own, the window scrolling sideways at 1280 (and scrolling by itself when a card is held near the edge), keyboard dragging, and React's strict mode all work, with no console warning (every end-to-end test fails on one). `@dnd-kit` was not needed.
- Two things the library does not do, and what was done: it makes room by sliding cards aside but draws nothing in the room, so `StageColumn` draws the Sea Green gap itself (`LandingGap`, placed from the layout position of the card at the landing index, so it doesn't wait for the slide). It also leaves a spacer at the end of each list, which is left alone. The tilt of 2 degrees is added to the transform the library gives the carried card, except while it is dropping.
- Layout (call 9): the board is not a scroll container. The window scrolls sideways, each column scrolls up and down, and the page itself does not scroll up and down. Two fixes were needed. The hidden text in each ring (`sr-only`, which is positioned) was not clipped by a column's scroll area, so it stretched the page to the height of the longest column; the scroll area is now `position: relative`. And cards scrolled sideways painted over the rail, so the rail (`AppShell`) is now a sticky wrapper in the page color with a stacking order, and the cards pass behind it. Nothing else moved: the other pages are unchanged and their tests pass.
- Tests added: 19 Vitest in `pipeline.test.ts` (176 in all), 16 Playwright in `pipeline.spec.ts` (98 in all), and `e2e/helpers/drag.ts` (mouse drag in small steps with the pointer aimed at the slot, and keyboard drag). Pytest is unchanged at 217. The end-to-end tests cover the columns and figures against `/api/deals`, the card contents, the Late chips, drag to Won (figures change while the answer is held back for 1.5 seconds, then the toast, then a reload, the probability, the date and the customer), a drop in the middle of another column, a move inside one column (no new entry, a hand-set probability stays), drag to Lost, the tilt, gap, tint and Escape, the keyboard, both Add deal buttons, a failed save, two quick drops, and the 1280 by 720 layout.
- Spot checks: with the one-at-a-time sending removed, the quick-drops test failed; with the instant change of the list removed, the figures test failed; with the failure handling removed, the PIP-7 test failed. All three passed again with the code restored. The quick-drops test passed at first even without the sending rule, because the two drops were further apart than the delay. The first answer is now held for 6 seconds.
- Looked at by hand next to `2-bold-pipeline.png` at 1920 by 1080, and at 1440 by 900 and 1280 by 720, including the far end of the sideways scroll and a drag within and across columns. The header, columns, cards, Late chips and figures match it. Fixed on the way: the late date was grey (two color classes on one element, and `cn` doesn't pick between them), the Late chip sat beside the date instead of at the right edge, the figure under a column's total was in the mono face, and the board stopped 32 px short of the right edge.
- One full `npm test` run had one end-to-end failure, `net::ERR_NETWORK_CHANGED` on Vite's own files: Chrome saw the computer's network change in the middle of a test. The same file passed twice on a rerun.
- At widths where the columns don't fit, the page title and the two figures scroll away with the board. The rail stays, and each column keeps its own header. The spec doesn't say more.

### Phase 9: what exists

No new feature. This phase was a pass over the whole app, and it added tests.

- **New end-to-end specs.** `states.spec.ts` (13 tests): empty tables, a search with no results, a missing record or page, a server error, a stopped server, and a slow answer. `keyboard-a11y.spec.ts` (24): an accessibility scan of each of the 8 screens, a Tab walk of each one that checks every stop shows a focus ring, the dialogs (focus stays inside, Escape returns focus to the button that opened it), every form field has a label, and reduced motion. `screens.spec.ts` (2): opens the 8 screens at 1280 by 720 and 1440 by 900 and saves a full-page picture of each to `test-results/screens/`, which Git ignores.
- **Totals after a full `npm test`:** pytest 217, Vitest 181 (18 files), Playwright 139. All passed.
- **Fixed because a test or a look at the screen found it:**
  - The empty follow-ups text said `No follow-ups are due.` The spec says `No follow-ups due.` (2.7).
  - A bad address such as `/contacts/abc` sent a request that came back 422 and put an error in the console. The three record queries now wait for a whole-number id, so the page shows its not-found message and nothing is sent.
  - A click on a status filter followed at once by typing in the search box could lose the filter (found by a failing `TBL-7` end-to-end test in one full run). React Router gives `setSearchParams(fn)` the address as of the last redraw, so both changes started from the same old address and the second undid the first. `useTableView` in `lib/table.ts` now starts each change from the address as last written. Three Vitest tests in `lib/table.test.ts` cover it, and two of them failed before the fix.
  - Two pytest tests in `test_activities.py` failed in one full run, with a time one second off. They read the server's clock before and after logging an entry and expected the same second, which fails when a second ticks over between the two reads. They now check that the saved time falls between a time read before and one read after, or compare with the time read once at the start.
  - `Clear search` on a table with a search and a filter both on cleared only the filter. It now clears the search first, and the filter on a second click.
  - A dialog did not give focus back to the button that opened it, because the page opens dialogs from its own state. `components/useReturnFocus.ts` does it, for the form dialog and the delete dialog.
  - The scan flagged the rail link `Orgs` (WCAG 2.5.3: the spoken name must contain the visible text). Its name is now `Orgs, Organizations`. Spec 2.6 asks for the full word, and this still has it.
  - Reduced motion first set `animation` and `transition` to `none`. That froze a drag, because the drag library waits for a `transitionend` that never came. The rule now makes them last 0.01 ms.
  - On a 1280 wide screen, `Main contact` and person names wrapped to two lines in the tables, and `overdue follow-ups` split at its hyphen on the dashboard tile. The words are kept whole now.
- **Checked by hand,** in Chrome at 1280 by 720 and 1440 by 900 with the console open, against the brand and `docs/mockups/`: all 8 screens, the dialogs, the stopped-server message, and a drag on the pipeline. The console was clean throughout.
- **Compared with mockup 2, with Playwright in Chrome.** The mockup file and the running app, at the same window sizes, as pictures and as measured boxes (the pipeline at 1920 by 1080, 1440 by 900 and 1280 by 720, the dashboard at 1905 and 1440 wide). Column positions, header and card heights and the rail match. These differed, and are fixed:
  - Lucide 1.x draws six icons differently from the earlier set the mockup used. `components/icons.ts` draws them as the mockup does: Organizations, Deals, a call, a close date, coins and the customer badge. The rail's Deals and Pipeline icons were different icons altogether (a handshake and a kanban board). They are now the briefcase and `Columns3`.
  - The alert icon on the Needs attention tile was Raspberry. The mockup draws it in Midnight.
  - The months selector was 40 px high with 13 px text. The mockup's is 42 px with 14 px text. `SegmentedControl` has a `large` size for it. The status filter on Contacts keeps the 40 px size, so it lines up with the search box.
  - The revenue line began 56 px in from the axis and ended 44 px short of it. Each point now sits in the middle of its month, over the month's name and the bar chart's bar.
  - The numbers in the open pipeline table sat 12 px closer together than in the mockup, which has a 12 px gap before each column.
  - A Late chip was 24 px high, not the 20 px of the card's date line, so a late card was 4 px taller than the rest. `Chip` has a `compact` size. Test: `PIP-2` (Late chip height).
  - Below 1920 px the pipeline's columns grew past 232 px to fit their longest card text (273 px at 1280), so four filled the window and nothing showed of the fifth. The mockup and spec 2.6 have 232 px columns with the next one showing at the edge. The width is stated now. Test: `PIP-1` at 1280 (column width).
  - Both tests were run with the fault put back and failed (24 px, and 273 px), then with the fix and passed.
- **Left as it is.** The sample data is not the mockup's data. Its follow-up and activity text is full sentences, so rows wrap to two lines and those two lists scroll (spec 2.6, scroll after about 600 px). The mockup has short titles. Dates and figures differ because the data does.
- **Fresh start.** With `data/` moved away, `npm run dev` made the database and loaded the sample data (24 organizations, 48 contacts, 48 deals). An organization added through the form was still there after stopping and starting the app. `npm run seed -- --yes` with the app running put the sample data back and kept a copy of the old data in `data/accountable.backup.db`. Without `--yes` and without a keyboard it stops and changes nothing, which is intended.
- **Ctrl+C.** A real Ctrl+C sent to the console running `npm run dev` stopped both programs, and ports 8000 and 5173 were free straight after.
- **Traceability.** There are 64 spec IDs. Every one is in a test name except RUN-6, which is this file.
- **Layout rules (call 16).** In `backend/app`, activities imports no other area, contacts imports only activities, and deals imports only contacts and activities. In `frontend/src`, nothing in `components/` or `lib/` imports from `features/`. A search of the imports found no break.
- **Spot checks.** With `change_stage` set to keep the old probability, 14 pytest tests failed. With the delete plan leaving the deals out, 3 failed. With the focus ring removed, the keyboard walks failed. Earlier phases did the same for the funnel and the pipeline. Each one was put back, and the full run passed again.
- **Marks and edges (plan 4.5).** The edge of a form field is 3.7 to 1 against white and the revenue line is 4.0 to 1, both above the 3 to 1 that WCAG asks of non-text parts. The Sea Green and Marigold bars are 1.9 to 1 and 1.6 to 1, below it. They are the brand colors, each bar has its figure written next to it, and they are easy to see on the page, so they were left as they are.

## Review findings

A review of the `mvp` branch against `docs/REVIEW.md` found these. All tests passed at the time. All are now fixed.

| # | Finding | State |
|---|---|---|
| 1 | Two changes saved at once can fail with a 500 (`database is locked`): 19 of 40 saves failed with two Done ticks at a time. | Fixed. A request that changes data takes the write lock first (`BEGIN IMMEDIATE`), so the next one waits its turn. |
| 2 | A follow-up whose save failed can stay ticked, with no error, when another box is ticked straight after. | Fixed. Each tick handles its own failure, on the dashboard and on the timeline. |
| 3 | Editing an activity can refuse a time in the past, because the form uses an old copy of the server's time. | Fixed. The check adds the time that has gone by since the server's time was read. |
| 4 | A failed background request replaces the page with the error screen and loses what was typed in a form. | Fixed. A loaded page stays. A record that is gone still shows "not found". |
| 5 | Many tests are not named after a spec ID, against AGENTS.md (58 pytest, 62 Vitest, 5 Playwright). | Fixed. Every test name has one. Only names changed, and where no ID fits exactly it is the closest one. |
| Nit 1 | The API accepts any `Host` header, so a website could try to read the data through DNS rebinding. | Fixed. It answers to `localhost` and `127.0.0.1` only. |
| Nit 2 | Some good web addresses are refused: `example.com?ref=1`, `example.com#team`, `münchen.de`. | Fixed, in the API and the form. |
| Nit 3 | A first start that is interrupted leaves an empty database that is never filled. | Fixed. The first database is built as `accountable.db.new` and renamed when it is full. |
| Nit 4 | Deleting an organization leaves gaps in the card positions on the pipeline. | Fixed. The columns are numbered again. |
| Nit 5 | `docs/changes/mvp/plan.md` (call 15) still says `npm test` stops at the first failing suite. | Fixed. |

- Tests added for the fixes: 6 pytest, 5 Vitest and 3 Playwright. Each failed before its fix, except the one for a leftover log file beside a deleted database, which guards the nit 3 fix and failed with that clean-up line taken out.
- **Totals after a full `npm test`:** pytest 223, Vitest 186 (21 files), Playwright 142. All passed.
- The three reproductions from the review were run again in a browser and against a real server, on throwaway databases: no failed saves, the past time was accepted after two idle minutes, and the typed note was still there after the server went away.

## How to run

You need Node 24 or newer (everything here was run on Node 26), [uv](https://docs.astral.sh/uv/) and a Supabase project. Put its address and publishable key in the settings file at the repo root, as `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (RUN-7). The app opens at **http://localhost:5173** and asks you to sign in.

```
npm install        # once
npm run dev        # the app: API on 127.0.0.1:8000, web on localhost:5173. Ctrl+C stops both.
npm run dev:test   # the test app on localhost:5373: sample data and a stand-in sign-in, no Supabase needed
npm run build      # build the web app
npm start          # serve the built app and the API on localhost:8000. Needs DATABASE_URL.
npm run seed       # replace the local SQLite data with the sample data (asks first; add -- --yes to skip the question)
npm test           # pytest, then Vitest, then Playwright. Runs all three, and exits with an error if any test fails.
npm run check      # every check and every test. Runs them all, and exits with an error if any failed.
npm run check:quick  # the same without the end-to-end tests
npm run format     # fix the formatting
```

- The test app signs in with `sam.lee@example.com` and `sam-test-password`, which work nowhere else.
- People are added and removed in Supabase's dashboard, with new sign-ups turned off.
- For the Copilot, set `OPENROUTER_API_KEY` there too. `COPILOT_MODEL` picks another model (default `openrouter/free`).
- `npm run check` also needs [gitleaks](https://github.com/gitleaks/gitleaks): `scoop install gitleaks` on Windows, `brew install gitleaks` on Mac.
- The first `uv run` downloads Python 3.12 if it is missing, so it needs internet once.
- **Where the data is:** Postgres on Supabase when `DATABASE_URL` is set (use the Session pooler string), otherwise `data/accountable.db`. Sample data is loaded only when the tables are first created.
- **`npm run seed`** only touches the local file, and refuses when `DATABASE_URL` is set. It copies the current data to `data/accountable.backup.db` first.
- **`npm test`** needs no settings and no internet. It uses its own app on ports 8100 and 5273 and its own database, and can run while `npm run dev` is open. Run one part with `npm run test:backend`, `npm run test:frontend` or `npm run test:e2e`.

The other settings are in the table in `docs/specs/platform.md`.

## Decisions

Anything the plan did not settle, and the reason.

- **Toolchain.** TypeScript 7.1, Vite 8.4, Vitest 5.1, React Router 8.5, Tailwind 4.3 and React 19 work together. No fallback was needed.
- **Test client.** `httpx2` replaces `httpx` in the dev group, because Starlette's test client now warns that `httpx` is deprecated.
- **Settings, not module functions.** `today()` and `now()` are methods on the `Settings` object that `create_app()` keeps on `app.state`. Routers pass the date or time to the services, which keeps services free of global state.
- **Relative database paths** in `ACCOUNTABLE_DB` count from the repo root, not from the folder a command runs in. The playwright config relies on this.
- **Radix.** The single `radix-ui` package is used, not one package for each primitive.
- **Quotes in the no-results message** are straight, as the spec writes `Nothing matches "harbor".`
- **Delete and the cache.** Every successful change refreshes every query (spec 2.5), except the queries of a record the change just deleted. Otherwise the record's own page asks the server for it again and gets a 404 on its way back to the table, which logs a console error. A delete names those queries with `forgets(...)` in `api/queryClient.ts`.
- **Sort direction.** A heading click goes ascending, then descending, and never back to no sort. Ascending on the default column is left out of the address.
- **`--bypass-lock`.** Vite 8 refuses a second dev server for the same project. The end-to-end run starts its own on port 5273, so it passes this flag, and `npm test` works while `npm run dev` is open.
- **Counts on the status filter** are of all contacts, and don't change with the search. The line above the table says `Showing 5 of 48` while a search or filter is on.
- **Plain Node for the seed test.** `seed-command.spec.ts` reads the backup file with `node:sqlite`, which Node 26 has built in.
- **A deal created at Won or Lost** records `Moved from New to Won` (or Lost), because it is created at New and moved by `change_stage`. A deal created at any open stage records nothing, as it hasn't moved. The sample data writes the same entries for deals that moved before.
- **Call 5 is the one decision to confirm.** A blank close date at Won or Lost becomes today on edit as well as on create and move, so a closed deal never has no date. The edit form shows the date it will save.
- **Number fields** in the deal form are plain number inputs (whole dollars, whole percent). The server gives the same messages, so a value that gets past the form is still refused next to its field.
- **The date field** is the browser's own date control, so it shows the date in the viewer's locale. Everything else reads `15 Jun 2026`.
- **Timeline queries** are stored under the record's own key (`['contacts', 7, 'timeline']`). A delete forgets them with the rest of the record, so the page doesn't ask for a timeline that is gone.
- **The Done tick** is held in the panel until the refreshed list agrees with it. Without that the box snapped back for a moment, because the list is refreshed after the save.
- **Dashboard queries in `activities`** (follow-ups due, recent activity, overdue count) were written with the dashboard in Phase 7, so nothing sat unused before it.
- **The dashboard's selector** is held in the page, not the address, so it starts at 6 months each time the dashboard opens (DSH-1).
- **Moves wait for each other.** The server's `move` renumbers whole columns, so two at once could leave a column out of order. The browser sends them one at a time, and the card shows the move at once.
- **The header figures on the pipeline** (`Open value`, `Expected revenue`) are labelled groups, so a screen reader and the tests find them by name.
- **`npm test` does not stop at the first failing suite.** A failure in pytest still lets Vitest and Playwright run, so one run shows everything that is broken. It was checked by adding a failing pytest test on purpose: the other two suites ran and the exit code was 1. The test was removed again.
- **The rail link `Orgs`** has the accessible name `Orgs, Organizations`. Spec 2.6 asks for the full word, and WCAG 2.5.3 asks that the name contains the visible text, so it has both.
- **Reduced motion** shortens animations and transitions to 0.01 ms. It does not turn them off, because the drag library waits for a transition to end.
- **A stopped server** is tested by answering `/api` calls with a 502, which is what the dev proxy sends when the API is not running. The screen says `Can't reach the Accountable server. Check that it is running, then reload.` and offers Try again. It was also looked at with the real API stopped.
- **Routes.** The record routes (`/organizations/:id` and the others) are added in the phase that builds each page, not in Phase 1.

## Not verified

- Mac. The scripts use no shell-specific syntax. Windows is the main system, and `npm run check` also passed on Linux. The Ctrl+C check was done on Windows only.
- Browsers other than Chrome. The tests and the by-eye pass used Chrome.
- Screen readers. The scan and the keyboard walks pass, but nobody listened to the app with one.
- The Sea Green and Marigold bars are under 3 to 1 against white (see Phase 9).
- Call 5 (a blank close date at Won or Lost becomes today on edit as well) is the one decision for the owner to confirm.
