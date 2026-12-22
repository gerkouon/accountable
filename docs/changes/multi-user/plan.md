# Plan: sign-in, search and a user menu

From `intent.md` and `docs/spec.md`. The spec files already describe the result. Change them only where the build departs from them.

## Files that change

Each file belongs to one part, so different agents can build the parts. A part may work in more than one phase.

**Agreed between parts before they start**
- `auth` gives routers `Person` (the email from the token), response models `AddedBy`, and tests `issue_token()`.
- `/api/me` returns `{email, name, initials}`. `/api/meta` adds `time_zone`. Records add `added_by`.
- `session.ts` gives `signOut()`. `useTheme()` gives the choice (`light`, `dark`, `system`) and a setter.

**A. Database and server**
- `pyproject.toml`, `uv.lock`
- `backend/app/`: `config.py`, `db.py`, `tables.py`, `main.py`, `meta.py`, `testing.py`, `seed/__main__.py`, `seed/generate.py`
- New: `backend/app/migrate.py`, `backend/app/serve.py` (`npm start`), `backend/migrations/` (0001 is today's four tables, 0002 adds `created_by`, `updated_by` and row level security)
- `backend/tests/`: `conftest.py`, `test_config.py`, `test_persistence.py`, `test_seed.py`, new `test_migrations.py`, `test_serving.py`

**B. Sign-in, backend**
- New `backend/app/auth/`: `tokens.py` (check the token), `person.py`, `names.py`, `router.py` (`/api/me`), `standin.py` (test mode's Supabase)
- New `backend/tests/`: `test_auth.py`, `test_names.py`

**C. Who added it, backend**
- `backend/app/{organizations,contacts,deals,activities}/`: `router.py`, `service.py`, `schemas.py`
- `backend/app/dashboard/`: `service.py`, `schemas.py`
- `backend/tests/`: `test_{organizations,contacts,deals,move,activities,timelines,dashboard,rules_unit}.py`, new `test_people.py`

**D. Web shell and sign-in screen**
- `frontend/package.json`, `package-lock.json`, `frontend/vite.config.ts`
- `frontend/src/`: `main.tsx`, `App.tsx`, `api/client.ts`, `components/AppShell.tsx` (gains a top bar slot), and their tests, new `components/LogoTile.tsx`, `env.d.ts` and `test/session.ts`
- New `frontend/src/features/auth/`: `session.ts`, `AuthGate.tsx`, `SignInScreen.tsx`, with tests

**E. Records on screen and the team time zone**
- `frontend/src/`: `lib/format.ts`, `api/meta.ts`, `test/render.tsx`, new `components/AddedBy.tsx`
- `features/{organizations,contacts,deals}/`: the `*Page.tsx` record pages and `api.ts`, plus `deals/testing.ts`
- `features/activities/`: `Timeline.tsx`, `api.ts`, `schema.ts`, `ActivityForm.tsx`
- `features/dashboard/`: `FollowUps.tsx`, `RecentActivity.tsx`, `api.ts`
- The tests beside all of these, and any other feature test whose sample records need `added_by`

**F. Search, both sides**
- New `backend/app/search/` (`router.py`, `service.py`, `schemas.py`), `backend/tests/test_search.py`
- New `frontend/src/features/search/` (`SearchBox.tsx`, `SearchResultList.tsx`, `results.ts`, `useSettled.ts`, `api.ts`, tests)
- `features/pipeline/PipelinePage.tsx`: the board's height and the title's width, to make room for the top bar
- `lib/table.ts` and new `lib/tableAddress.test.ts`: not part of this change. A `TBL-4` test failed here for the second time, and the cause was a bug in the table's address

**G. User menu and theme**
- New `frontend/src/features/auth/`: `UserMenu.tsx`, `useMe.ts`, with tests
- `frontend/index.html`, `lib/theme.ts`, `lib/theme.test.ts`. The colors needed no new token
- Delete `components/ThemeToggle.tsx` and its test

**H. End-to-end tests, tooling and docs**
- `e2e/` (all of it), `playwright.config.ts`, root `package.json` (`dev:test`, `build`, `start`), new `scripts/dev-test.mjs`, new `render.yaml`
- `.claude/agents/ui-check.md` (test app, sign-in, the menu, and the tools to type in a form)
- `docs/STATUS.md`, `docs/TECH_STACK.md`, any spec file the build departs from, this plan

**New dependencies, and why**
- `psycopg[binary]`: SQLAlchemy needs a driver for Postgres.
- `alembic`: migrations that keep data (RUN-9).
- `pyjwt[crypto]`: checks token signatures. We shouldn't write that ourselves.
- `cryptography`: test mode's stand-in makes its signing key with it. Already installed with `pyjwt[crypto]`, now listed.
- `tzdata`: Windows has no time zone list for Python.
- `python-dotenv`: reads `.env`. Already installed with `uvicorn`, now listed.
- `@supabase/auth-js`: sign-in and renewal, without the rest of `supabase-js`.
- None for the menu (Radix is there) or the search box (a small combobox of our own).

## Order of work

**Before phase 1 (you)**
- In Supabase: turn off new sign-ups, check the project uses asymmetric JWT signing keys, add the people.
- Put the three settings in `.env`, with the Session pooler string as `DATABASE_URL`. The agents can't edit `.env`.

**Phase 1: sign-in and the database** (A, B, C, D, E, H)
1. A: dependencies, settings, team time zone, migrations on SQLite, then Postgres.
2. B: token check and stand-in. A then puts a sign-in on every `/api` router, and test clients send a token by default, so old tests keep passing.
3. C: save who added and changed each record, and return `added_by`.
4. D and E together: sign-in screen, token on each call, "Added by", times in the team zone.
5. H: e2e signs in through the stand-in, `dev:test`, `build`, `start`.
6. `npm run check`. Then try `npm run build && npm start` against Supabase: first start loads the sample data, and a new record saves.

**Phase 2: search** (F, then one line each from A in `main.py` and D in `App.tsx`)
1. Backend and its tests, then the box, then e2e. `npm run check`.

**Phase 3: user menu** (G, D, H)
1. Theme with System, then the menu with Sign out. D places it, and takes the toggle off the rail.
2. Move the dark mode e2e tests to the menu. `npm run check`.

**Finish**
1. Add `render.yaml`, deploy to Render, and sign in at the onrender.com address.
2. Run `ui-check`, look by eye at 1280 and 1440, update the docs, then review and `docs/IMPROVE.md`.

## Risks

- **Postgres differs from SQLite, and tests run only on SQLite.**
  - `follow_up_done = 0` fails on Postgres. Write it as a boolean in 0001.
  - The seed sets ids itself, so the next insert would clash. Move the Postgres sequences on after seeding.
  - Name order can differ. Sort search results in Python.
  - So each database change is also tried against Supabase by hand.
- **Losing local data:** a database from before migrations is marked as 0001, then upgraded. Test it on a copy.
- **Open tables:** anyone with the publishable key can call Supabase's data API. Row level security goes on every table, `alembic_version` too. It needs a little raw SQL, against `TECH_STACK.md`.
- **Removed people** keep access until their token expires, about an hour, because the backend checks tokens itself.
- **A secret in the web app:** the build takes exactly the two Supabase values by name, never everything starting `SUPABASE_`.
- **The stand-in sign-in reaching Render:** it exists only in test mode, its key is made at each start, and `npm start` refuses test mode.
- **Time zone:** test mode's fixed date must be a Berlin date, or tests fail around midnight. Test the two clock-change days.
- **Two starts at once** on Render: take the advisory lock while migrating.
- **Render build** needs Node, uv and the dev packages. Render's Python runtime has Node and npm, and adds uv when there is a `uv.lock`. `npm ci` would run `lefthook install`, so the build passes `--ignore-scripts`.
- **Slow tests:** migrations and seeding add time to each test. If any passes one second, copy a database built once per run.

## Proof

**Unit tests, pytest**
- AUTH-1, 2: every route except the test routes refuses no token, an expired one, a wrong signature, wrong project, or no email.
- AUTH-7: names and initials for one, two and three part emails. `/api/me`.
- AUTH-8, SEED-9: who added and changed, on create, edit, stage change, move, Done and new customer. A reorder changes nothing. A name sent in the body is ignored. Sample data shows `Sample data`.
- RUN-2, 9: new database, empty database, old database upgraded with its rows, an interrupted first start, migrations match `tables.py`, the Postgres SQL has row level security and a valid done check, sequences are moved on.
- RUN-4, 5, 7: seed refuses with `DATABASE_URL`. Test mode ignores `.env`. Missing settings are named.
- RUN-8: today and month edges in Berlin.
- RUN-10, 11: built files are served, reload works, unknown `/api` stays 404, Render's host name is allowed, `start` refuses without `DATABASE_URL`.
- SRCH-1, 2, 3: every word, any case, `ß`, Greek and accents, name order, 5 and the total, blank query.

**Unit tests, Vitest**
- AUTH-1, 2, 5, 6: screen and messages, no `/api` call when signed out, token sent, 401 signs out, sign-out clears data.
- AUTH-9: "Added by" on record pages, timeline and dashboard lists.
- RUN-8: show and enter times in Berlin from another zone, including clock changes.
- SRCH-3, 4, 5: pause before asking, groups, arrows, Enter, Escape, loading, nothing found, failure, no stale answer.
- AUTH-10, THM-1 to 3: menu names and keyboard, three themes, System follows the device, saved choice.

**End-to-end, Playwright**
- AUTH-1, 2, 5: each address asks for sign-in then opens. Wrong password. Service down. Ended sign-in. Stays after reload.
- AUTH-8, 9: add, edit and log as Sam Lee, and see the name. Sample records say `Sample data`.
- SRCH-1 to 5: find an organization, contact and deal by part of a name, open each.
- AUTH-6, 10: menu by keyboard, sign out leaves no data, theme stays.
- THM-1 to 4: choose each theme, reload, change the device setting.
- QUA-2, 3, 5: accessibility and screenshots for the sign-in screen, menu and results. No console errors.
- All existing tests pass, signed in.

**By hand**
- `npm run check` passes with and without the settings in `.env` (success 1).
- The built app signed in against Supabase (success 6), then the same on Render.
- A call to Supabase's data API with the publishable key returns no rows.
- `uv run pytest --durations=10` and Vitest's timings: every unit test is under a second.
