# Spec: Platform

Running the app, and the architecture, data, API and frontend that every area uses. Part of [the spec](../spec.md).

## Running and data (1.1)

- **RUN-1** `npm run dev` starts the backend and the frontend together. The app opens at `http://localhost:5173` and lands on the dashboard. It works the same on Mac, Linux and Windows and needs no internet connection.
- **RUN-2** On first start, when there is no database file, the backend creates it and loads the sample data. A database that exists but is empty is left empty. The first database is built as `accountable.db.new` and renamed when it is full, so an interrupted start is tried again next time.
- **RUN-3** Every change is saved at once to the SQLite file `data/accountable.db`. It survives a browser refresh and a restart.
- **RUN-4** `npm run seed` replaces all data with the sample data. It works whether the app is running or not. It first copies the current database to `data/accountable.backup.db`, replacing any older copy. In a terminal it asks for a yes before it goes on. `npm run seed -- --yes` skips the question, and so does running with no terminal. It ends by printing what it loaded.
- **RUN-5** `npm test` runs every test and fails if any fails. The tests use their own database and never touch `data/accountable.db`.
- **RUN-6** `docs/STATUS.md` documents these commands, with the address of the app.

## Architecture (2.1)

```
Browser (React + Vite, port 5173)
   |  /api/*  (Vite proxy in development, to 127.0.0.1:8000)
FastAPI (port 8000)
   |  SQLAlchemy Core
SQLite  data/accountable.db
```

- The frontend uses relative `/api` addresses only, so serving it from the backend later needs no code change.
- The backend owns every rule in section 1.3. The frontend shows what the API returns. It copies a few results so the screen can change at once: late and overdue, and on the pipeline the effect of a drop and the column totals. The server's answer then replaces them.
- The backend owns today's date and sends it to the browser, which never uses its own clock for it.
- The API answers only to the host names `localhost` and `127.0.0.1`, so a web page can't reach it through DNS rebinding.
- Each request gets one connection and one transaction. A request that changes data takes the write lock first, so two changes at once wait their turn.
- There are no migrations. When the schema changes, `npm run seed` rebuilds the database.
- Sign-in, users and owners are not designed in. The `/api` layer and the Core tables leave room to add them with Supabase later.

Folders:

```
backend/app/        main.py, config.py, db.py, tables.py, errors.py, meta.py, testing.py,
                    validation.py, timestamps.py, formatting.py, seed/,
                    and one folder for each business area: organizations/, contacts/,
                    deals/, activities/, dashboard/ (router.py, schemas.py, service.py)
backend/tests/      pytest
frontend/src/       api/, components/, lib/, styles/, test/,
                    and features/ with one folder for each business area, pipeline/ included
e2e/                Playwright Test, helpers, fixtures
scripts/            test-all.mjs, check.mjs, run-all.mjs, check-on-stop.mjs, protect-env.mjs
data/               the database and its backup (ignored by git)
```

- Each business area is one folder on each side. Adding one, such as invoices, means adding a folder to the backend and one to the frontend, plus a router line, a route and a rail item.
- Backend routers are thin: validate, call the service, return. Services are plain functions that take a database connection. There are no base classes, repository classes or event systems.
- Dependencies run one way: organizations and the dashboard, then deals, then contacts, then activities. An area may call one later in that list, never one earlier. To read another area's table, a service goes to `tables.py`.
- Code that needs no database, such as `deals/stages.py` and `dashboard/periods.py`, sits in its own file so it is tested on its own.
- On the frontend, `components/` and `lib/` hold what has no business knowledge and never import from `features/`.
- `create_app()` reads the environment when it is called, so importing a module never opens a database.

Environment variables, none needed for normal use:

| Variable | What it does |
|---|---|
| `ACCOUNTABLE_DB` | Path of the database file. A relative path counts from the repo root. Default `data/accountable.db` in the repo |
| `ACCOUNTABLE_API_URL` | Where the web server sends `/api` calls. Default `http://127.0.0.1:8000` |
| `ACCOUNTABLE_TEST_MODE` | `1` adds `POST /api/test/reset`. In test mode the app refuses to open `data/accountable.db` |
| `ACCOUNTABLE_TODAY` | A fixed date such as `2026-06-15`. Read only in test mode |

## Data model (2.2)

SQLAlchemy Core tables, foreign keys switched on for every connection, in WAL mode. Deletes are written out in one transaction, children first, instead of relying on `ON DELETE CASCADE`, so the rules in 1.3 are in code and tested.

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `organization_id`, `name`, `job_title`, `email`, `phone`, `status`, `created_at`, `updated_at` |
| `deals` | `id`, `organization_id`, `contact_id`, `name`, `stage`, `value`, `probability`, `close_date`, `position`, `created_at`, `updated_at` |
| `activities` | `id`, `kind`, `contact_id`, `deal_id`, `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `from_stage`, `to_stage`, `created_at` |

- Stages are stored as `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`. Statuses as `lead`, `qualified`, `customer`. Kinds as `note`, `call`, `email`, `stage_move`, `became_customer`. Check constraints enforce all three, plus probability 0 to 100 and value 0 or more.
- `activities` checks that exactly one of `contact_id` and `deal_id` is set, and that done has a follow-up date. A `stage_move` has `deal_id` plus `from_stage` and `to_stage`. A `became_customer` has `contact_id`, and its text names the deal that was won.
- `position` orders deals within a stage, from 0 with no gaps.
- `occurred_at` and `created_at` are UTC timestamps, shown in local time. `close_date` and `follow_up_date` are plain dates.
- Indexes: `contacts(organization_id)`, `deals(stage, position)`, `deals(organization_id)`, `deals(contact_id)`, `activities(contact_id, occurred_at)`, `activities(deal_id, occurred_at)`, `activities(follow_up_date)`.
- Value is stored as whole dollars.

## API (2.3)

JSON under `/api`, with keys in snake_case, integer ids, dates as `YYYY-MM-DD` and timestamps as ISO 8601 in UTC with a `Z`. Lists return everything, with no paging, and include the names the tables show.

| Method and path | What it does |
|---|---|
| `GET /api/meta` | `{ today, now, stages: [{ key, name, usual_probability, open }] }` |
| `POST /api/test/reset` | Reload the sample data. Exists only when `ACCOUNTABLE_TEST_MODE=1` |

- Errors: `422` for field problems, in FastAPI's standard shape; `409` for a broken rule, with `{ detail, deals? }`; `404` for a missing record.
- On `PATCH`, a value that is sent is saved as sent, and a value that is left out is not touched, or follows RUL-6 for a deal. The edit forms send every field, except that an activity's time is sent only when it was changed.

## How the rules are done (2.4)

- **Delete impact** counts come from the same code that does the delete, so the dialog's numbers match what is removed. Deleting an organization removes activities, then deals, then contacts, then the organization, and closes the gaps in the pipeline columns.

## Frontend (2.5)

- **Libraries:**
  - React Router for pages: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`, and a not-found page.
  - TanStack Query for data. A successful change refreshes all queries, except those of a record it deleted. Failed requests are not retried. `/api/meta` is fetched again when the browser tab regains focus, so late and overdue stay right when the app is left open overnight.
  - TanStack Table (version 9) for the tables. Only `DataTable` imports it.
  - `@hello-pangea/dnd` for the pipeline. It supports dropping at any position in a column and moving with the keyboard. It draws no gap, so the column draws it.
  - Recharts for the line chart and the bar chart. The pipeline-by-stage bar and the funnel are plain HTML and CSS bars. The small line in the Won tile is an inline SVG.
  - React Hook Form with Zod for forms. The server stays the authority, and its field errors show next to their field.
  - Radix UI for dialogs, tooltips and toasts. Lucide for icons, with `components/icons.ts` drawing the ones that must match the mockup.
  - Tailwind CSS, with the brand set up once as theme values (2.6).
  - Fontsource packages for Instrument Sans, Instrument Serif and JetBrains Mono. Nothing loads from the internet.

- **Shared pieces** live in `components/`, such as `DataTable`, `Panel`, `FigureTile`, `SegmentedControl`, `Chip`, `Money`, `PageHeader`, `FormDialog` and `ConfirmDelete`. The pieces that know about a business area live in its folder in `features/`: `StageChip` and `LateChip` in deals, `StatusChip` in contacts, and `Timeline` in activities. Each area's folder also holds its data hooks, form schema, pages and form.
- **Formatting** lives in `lib/format.ts`:
  - Every amount shows its currency code, as `USD 48,000`. Chart axes use compact numbers (`50K`) to stay readable.
  - Dates read `15 Jun 2026`, never `06/15/26`. The browser's own date fields follow the viewer's locale.
  - Times use the 24-hour clock.
- **Select fields** (organization, contact, stage) are native selects styled to the brand. The contact select lists only the chosen organization's contacts, and stays off until an organization is chosen.
- **A page that has loaded stays** when a later request fails, so nothing typed in a form is lost. A record that is gone shows not found.
