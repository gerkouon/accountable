# Spec: Platform

Running the app, and the architecture, data, API and frontend that every area uses. Part of [the spec](../spec.md).

## Running and data (1.1)

- **RUN-1** `npm run dev` starts the backend and the frontend together. The app opens at `http://localhost:5173` and shows the sign-in screen, then the dashboard. It works the same on Mac, Linux and Windows. It needs an internet connection, for Supabase and the Copilot. Without `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` it stops with a message that names what is missing.
- **RUN-2** The app loads the sample data only when it first creates the tables. In Supabase that is when the database has none of the app's tables: they are created and filled in one transaction, so an interrupted start is tried again next time, and tables that exist but are empty are left empty. A local SQLite database is new when there is no file. It is built as `accountable.db.new` and renamed when it is full.
- **RUN-3** Every change is saved at once to the database: Postgres on Supabase when `DATABASE_URL` is set, otherwise the SQLite file `data/accountable.db`. It survives a browser refresh and a restart.
- **RUN-4** `npm run seed` replaces all data in the local SQLite file with the sample data. It never touches Supabase: when `DATABASE_URL` is set it says so and changes nothing. It works whether the app is running or not. It first copies the current database to `data/accountable.backup.db`, replacing any older copy. In a terminal it asks for a yes before it goes on. `npm run seed -- --yes` skips the question, and so does running with no terminal. It ends by printing what it loaded.
- **RUN-5** `npm test` runs every test and fails if any fails. The tests use their own SQLite databases. They never touch `data/accountable.db` or Supabase, with or without the settings in `.env`, and they need no internet connection and no secrets.
- **RUN-6** `docs/STATUS.md` documents these commands, with the address of the app.
- **RUN-7** The settings `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and the Copilot's `OPENROUTER_API_KEY` and `COPILOT_MODEL`, are read from the environment and from `.env` at the repo root, which git ignores.
- **RUN-8** The whole team shares one time zone, `Europe/Berlin` unless the setting says otherwise. It decides what today is, so everyone sees the same late deals and overdue follow-ups. Every date and time is shown and entered in it, whatever the computer's own clock or zone.
- **RUN-9** Database migrations run when the app starts. They create the tables and bring an existing database up to date without losing data, on Postgres and SQLite alike. Records from before sign-in show `Sample data` as who added them.

## Architecture (2.1)

```
Browser (React)  ---- sign in ---->  Supabase Auth
   |  /api/*  with the person's token
   |          (in development, Vite on port 5173 passes it to 127.0.0.1:8000)
FastAPI  (also serves the built frontend)  ---- Copilot ---->  OpenRouter
   |  SQLAlchemy Core
Postgres on Supabase   (a SQLite file when DATABASE_URL is not set, and in the tests)
```

- The frontend uses relative `/api` addresses only, so the same build works behind Vite and served by FastAPI.
- The backend owns every rule in section 1.3. The frontend shows what the API returns. It copies a few results so the screen can change at once: late and overdue, and on the pipeline the effect of a drop and the column totals. The server's answer then replaces them.
- The backend owns today's date, in the team time zone, and sends it to the browser, which never uses its own clock for it.
- The app answers only to the host names `localhost` and `127.0.0.1`, and on Render its `onrender.com` name, so a web page can't reach it through DNS rebinding.
- Each request gets one connection and one transaction. A request that changes data waits for any other change to finish, so two people's changes can't mix up the order of the cards. On SQLite it takes the write lock first. On Postgres it takes an advisory lock for the transaction.
- Every `/api` route needs a sign-in ([sign-in.md](sign-in.md)). The built frontend's files are public, and they hold no data.
- The tables are closed to Supabase's own data API, which anyone with the publishable key can call: every table, the migrations' own included, has row level security on and no policies. Only the backend reads and writes them, with the connection in `DATABASE_URL`.

Folders:

```
backend/app/        main.py, serve.py, config.py, db.py, migrate.py, tables.py, errors.py,
                    meta.py, testing.py, validation.py, timestamps.py, formatting.py, seed/,
                    auth/, search/, copilot/,
                    and one folder for each business area: organizations/, contacts/,
                    deals/, activities/, dashboard/ (router.py, schemas.py, service.py)
backend/migrations/ the database migrations
backend/tests/      pytest
frontend/src/       api/, components/, lib/, styles/, test/,
                    and features/ with one folder for each business area, pipeline/, auth/,
                    search/ and copilot/ included
e2e/                Playwright Test, helpers, fixtures
scripts/            test-all.mjs, check.mjs, run-all.mjs, dev-test.mjs, check-on-stop.mjs,
                    protect-env.mjs, review-readonly.mjs
data/               the database and its backup (ignored by git)
```

- Each business area is one folder on each side. Adding one, such as invoices, means adding a folder to the backend and one to the frontend, plus a router line, a route and a rail item.
- Backend routers are thin: validate, call the service, return. Services are plain functions that take a database connection. There are no base classes, repository classes or event systems.
- Dependencies run one way: organizations, the dashboard and search, then deals, then contacts, then activities. An area may call one later in that list, never one earlier. To read another area's table, a service goes to `tables.py`. The Copilot is outside this order: it imports no area's service and reaches them only through the API ([copilot.md](copilot.md)).
- Code that needs no database, such as `deals/stages.py` and `dashboard/periods.py`, sits in its own file so it is tested on its own.
- On the frontend, `components/` and `lib/` hold what has no business knowledge and never import from `features/`.
- `create_app()` reads the environment when it is called, so importing a module never opens a database.

Environment variables. A normal run needs the two Supabase sign-in settings, and a deployed one also `DATABASE_URL`.

| Variable | What it does |
|---|---|
| `DATABASE_URL` | The Postgres database on Supabase. When it is empty, the app uses the SQLite file |
| `SUPABASE_URL` | The Supabase project, for sign-in |
| `SUPABASE_PUBLISHABLE_KEY` | The project's publishable key. It is the only key the app uses |
| `OPENROUTER_API_KEY` | The Copilot's OpenRouter key. Without it the Copilot says it isn't set up, and the rest of the app works |
| `COPILOT_MODEL` | The OpenRouter model the Copilot uses. Default `openrouter/free` |
| `ACCOUNTABLE_TIME_ZONE` | The team's time zone. Default `Europe/Berlin` |
| `ACCOUNTABLE_DB` | Path of the SQLite file. A relative path counts from the repo root. Default `data/accountable.db` in the repo |
| `ACCOUNTABLE_API_URL` | Where the web server sends `/api` calls. Default `http://127.0.0.1:8000` |
| `ACCOUNTABLE_TEST_MODE` | `1` adds the test routes and the stand-in sign-in ([testing.md](testing.md)). In test mode the app ignores `DATABASE_URL`, the Supabase settings and the OpenRouter key, uses a stand-in model, refuses to open `data/accountable.db` and answers only to `localhost` and `127.0.0.1` |
| `ACCOUNTABLE_TODAY` | A fixed date such as `2026-06-15`. Read only in test mode |

## Data model (2.2)

SQLAlchemy Core tables, the same on Postgres and SQLite. On SQLite, foreign keys are switched on for every connection, in WAL mode. Deletes are written out in one transaction, children first, instead of relying on `ON DELETE CASCADE`, so the rules in 1.3 are in code and tested.

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at`, `created_by`, `updated_by` |
| `contacts` | `id`, `organization_id`, `name`, `job_title`, `email`, `phone`, `status`, `created_at`, `updated_at`, `created_by`, `updated_by` |
| `deals` | `id`, `organization_id`, `contact_id`, `name`, `stage`, `value`, `probability`, `close_date`, `position`, `created_at`, `updated_at`, `created_by`, `updated_by` |
| `activities` | `id`, `kind`, `contact_id`, `deal_id`, `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `from_stage`, `to_stage`, `created_at`, `created_by`, `updated_by` |

- Stages are stored as `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`. Statuses as `lead`, `qualified`, `customer`. Kinds as `note`, `call`, `email`, `stage_move`, `became_customer`. Check constraints enforce all three, plus probability 0 to 100 and value 0 or more.
- `activities` checks that exactly one of `contact_id` and `deal_id` is set, and that done has a follow-up date. A `stage_move` has `deal_id` plus `from_stage` and `to_stage`. A `became_customer` has `contact_id`, and its text names the deal that was won.
- `position` orders deals within a stage, from 0 with no gaps.
- `occurred_at` and `created_at` are UTC timestamps, shown in the team time zone. `close_date` and `follow_up_date` are plain dates.
- `created_by` and `updated_by` hold an email, or nothing for sample data. There is no table of users: Supabase keeps them.
- Indexes: `contacts(organization_id)`, `deals(stage, position)`, `deals(organization_id)`, `deals(contact_id)`, `activities(contact_id, occurred_at)`, `activities(deal_id, occurred_at)`, `activities(follow_up_date)`.
- Value is stored as whole dollars.

## API (2.3)

JSON under `/api`, with keys in snake_case, integer ids, dates as `YYYY-MM-DD` and timestamps as ISO 8601 in UTC with a `Z`. Lists return everything, with no paging, and include the names the tables show. Records, timeline entries, and the dashboard's follow-ups and recent activity include `created_at` and `added_by`, a name or `Sample data`. Every route needs a sign-in, apart from the test routes, which exist only in test mode.

| Method and path | What it does |
|---|---|
| `GET /api/meta` | `{ today, now, time_zone, stages: [{ key, name, usual_probability, open }] }` |
| `POST /api/test/reset` | Reload the sample data. Exists only when `ACCOUNTABLE_TEST_MODE=1` |

- Errors: `401` without a valid sign-in; `422` for field problems, in FastAPI's standard shape; `409` for a broken rule, with `{ detail, deals? }`; `404` for a missing record.
- On `PATCH`, a value that is sent is saved as sent, and a value that is left out is not touched, or follows RUL-6 for a deal. The edit forms send every field, except that an activity's time is sent only when it was changed.

## How the rules are done (2.4)

- **Delete impact** counts come from the same code that does the delete, so the dialog's numbers match what is removed. Deleting an organization removes activities, then deals, then contacts, then the organization, and closes the gaps in the pipeline columns.

## Frontend (2.5)

- **Libraries:**
  - React Router for pages: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`, and a not-found page.
  - TanStack Query for data. A successful change refreshes all queries, except those of a record it deleted. Failed requests are not retried. Data is fetched again when a page opens and when the browser tab regains focus, so other people's changes appear then, and late and overdue stay right when the app is left open overnight.
  - TanStack Table (version 9) for the tables. Only `DataTable` imports it.
  - `@hello-pangea/dnd` for the pipeline. It supports dropping at any position in a column and moving with the keyboard. It draws no gap, so the column draws it.
  - Recharts for the line chart and the bar chart. The pipeline-by-stage bar and the funnel are plain HTML and CSS bars. The small line in the Won tile is an inline SVG.
  - React Hook Form with Zod for forms. The server stays the authority, and its field errors show next to their field.
  - Radix UI for dialogs, tooltips and toasts. Lucide for icons, with `components/icons.ts` drawing the ones that must match the mockup.
  - Tailwind CSS, with the brand set up once as theme values (2.6).
  - Fontsource packages for Instrument Sans, Instrument Serif and JetBrains Mono. Nothing loads from the internet.

- **The backend calls** OpenRouter, and its own API for the Copilot's tools, with `httpx2`.

- **Shared pieces** live in `components/`, such as `DataTable`, `Panel`, `FigureTile`, `SegmentedControl`, `Chip`, `Money`, `PageHeader`, `FormDialog` and `ConfirmDelete`. The pieces that know about a business area live in its folder in `features/`: `StageChip` and `LateChip` in deals, `StatusChip` in contacts, and `Timeline` in activities. Each area's folder also holds its data hooks, form schema, pages and form.
- **Formatting** lives in `lib/format.ts`:
  - Every amount shows its currency code, as `USD 48,000`. Chart axes use compact numbers (`50K`) to stay readable.
  - Dates read `15 Jun 2026`, never `06/15/26`. The browser's own date fields follow the viewer's locale.
  - Times use the 24-hour clock, in the team time zone.
- **Select fields** (organization, contact, stage) are native selects styled to the brand. The contact select lists only the chosen organization's contacts, and stays off until an organization is chosen.
- **A page that has loaded stays** when a later request fails, so nothing typed in a form is lost. A record that is gone shows not found.

## Deployment (2.9)

- **RUN-10** `npm run build` builds the web app, and `npm start` then serves it and the API from one address, `http://localhost:8000`, the way Render runs it. Reloading any page works. `npm start` refuses to start without `DATABASE_URL`, so a deployed app never keeps data in a file that Render would wipe.
- **RUN-11** The app runs on Render as one web service on the free plan, described by `render.yaml`, and answers at its `onrender.com` address. The build makes the web app, and the start runs the migrations and then FastAPI. `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render, not written in the file, and so is `OPENROUTER_API_KEY`, which turns the Copilot on. `COPILOT_MODEL` is set there only to change the model.
- `DATABASE_URL` is the Supabase project's Session pooler connection string, because Render can't reach Supabase's direct connection, which uses IPv6.
- On the free plans, Render puts the app to sleep when nobody is using it, so the first page after a quiet spell is slow. Supabase pauses a project that has had very little use for a week, and someone has to resume it in its dashboard.
