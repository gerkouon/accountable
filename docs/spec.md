# Spec: Accountable

What the whole product does and how it is built, as it stands today. When a change alters either, this file changes with it.

Also read `docs/TECH_STACK.md` (the stack) and the `brand` skill (fonts, colors, tone). `docs/mockups/2-bold.html` is the visual reference for the dashboard and the pipeline. Open it in a browser. A screenshot of each screen sits beside it, and the pipeline's drag and drop works in it. The other two mockups were not chosen. The mockups show light mode only, so dark mode follows section 2.6.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one salesperson, who uses it every day on their own computer. It should feel sharp, modern and professional, and be a pleasure to use. The dashboard should be visually stunning. It has a light mode and a dark mode.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with, each with its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers. A lead is a contact with the lead status, so there is no separate list of leads.
- **Deals**: the potential sales, with each one's stage, value and close date.
- **Pipeline**: the deals as cards on a board, one column per stage.

It does not have: sign-in, user accounts or several users; a record of who did what; access from another computer; a layout for phones; following the device's own dark mode setting; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

It is built for up to a few hundred records in total. No other systems are involved.

## 1. Requirements

### 1.1 Running and data

- **RUN-1** `npm run dev` starts the backend and the frontend together. The app opens at `http://localhost:5173` and lands on the dashboard. It works the same on Mac, Linux and Windows and needs no internet connection.
- **RUN-2** On first start, when there is no database file, the backend creates it and loads the sample data. A database that exists but is empty is left empty. The first database is built as `accountable.db.new` and renamed when it is full, so an interrupted start is tried again next time.
- **RUN-3** Every change is saved at once to the SQLite file `data/accountable.db`. It survives a browser refresh and a restart.
- **RUN-4** `npm run seed` replaces all data with the sample data. It works whether the app is running or not. It first copies the current database to `data/accountable.backup.db`, replacing any older copy. In a terminal it asks for a yes before it goes on. `npm run seed -- --yes` skips the question, and so does running with no terminal. It ends by printing what it loaded.
- **RUN-5** `npm test` runs every test and fails if any fails. The tests use their own database and never touch `data/accountable.db`.
- **RUN-6** `docs/STATUS.md` documents these commands, with the address of the app.

### 1.2 Records

Required fields are marked with *. Text is trimmed before it is saved.

| Record | Field | Rules |
|---|---|---|
| Organization | name* | 1 to 120 characters |
| | website | Optional. A web address. A bare domain such as `example.com` is accepted and links to `https://example.com`. A port, path, query or `#` part is accepted, and so are letters of any alphabet |
| | industry | Optional, up to 60 characters. The form suggests industries already in use |
| | notes | Optional, up to 5,000 characters |
| Contact | name* | 1 to 120 characters |
| | organization* | An existing organization |
| | job title | Optional, up to 80 characters |
| | email | Optional. Must look like an email address |
| | phone | Optional, up to 40 characters, any format |
| | status* | lead, qualified or customer. New contacts start as lead |
| Deal | name* | 1 to 140 characters |
| | organization* | An existing organization |
| | main contact* | A contact of that organization |
| | stage* | New, Qualified, Proposal, Negotiation, Won or Lost. Starts as New |
| | value* | Whole US dollars, 0 to 1,000,000,000 |
| | probability* | Whole percent, 0 to 100. Starts at the stage's usual one |
| | close date | Optional while the deal is open: the date it is expected to close. Never blank at Won or Lost: the date it closed |
| Activity | type* | note, call or email |
| | about* | Exactly one contact or one deal, set when it is logged and not changed afterwards |
| | description* | 1 to 2,000 characters |
| | when* | Date and time it happened. Starts as now. Can't be in the future, because future work is what the follow-up date is for |
| | follow-up date | Optional date. Can be in the past, which makes the follow-up overdue |
| | done | Only for activities with a follow-up date. Clearing the follow-up date clears done |
| System entry | kind | `stage_move` (on a deal) or `became_customer` (on a contact). Created by the app, read-only. Shown in timelines and recent activity beside the activities |

Usual probabilities by stage: New 5, Qualified 20, Proposal 40, Negotiation 70, Won 100, Lost 0.

The open stages are New, Qualified, Proposal and Negotiation.

### 1.3 Rules

- **RUL-1** Deleting an organization deletes its contacts, its deals and all their activities and system entries, in one step. The dialog gives the counts first.
- **RUL-2** Deleting a deal deletes its activities and stage moves. The dialog gives the count first. A `became_customer` entry stays on the contact, because it is still true.
- **RUL-3** Deleting a contact deletes the activities and system entries on that contact. The dialog gives the count first. If the contact is the main contact of any deal, the delete is refused and the dialog names those deals.
- **RUL-4** Deleting an activity removes only that activity. System entries can't be edited or deleted by hand.
- **RUL-5** A contact's timeline shows entries on the contact, plus the activities and stage moves of every deal where they are the main contact. Newest first.
- **RUL-6** When a deal's stage changes, from any screen, the app records `Moved from X to Y` on the deal, and then:
  - the probability becomes the new stage's usual one, unless a value was supplied with the change;
  - if the new stage is Won or Lost, the close date becomes today, unless a date was supplied with the change;
  - if the new stage is Won and the main contact is not yet a customer, the contact becomes a customer and a `became_customer` entry goes on the contact's timeline.

  A deal created straight into Won or Lost follows the same rules, and records `Moved from New to Won` (or Lost). A deal created at an open stage records no move. A blank close date on a Won or Lost deal becomes today, when it is created and when it is edited. Moving a card within its column is not a stage change, so a probability set by hand is kept.
- **RUL-7** None of RUL-6 is undone when a deal later leaves Won. The status can still be edited by hand.
- **RUL-8** A deal is **late** when it is open, has a close date, and that date is before today.
- **RUL-9** A contact can't change organization while they are the main contact of a deal. A deal's main contact must always work at the deal's organization, so changing a deal's organization needs a main contact from the new one in the same edit.
- **RUL-10** Open pipeline value is the sum of values of open deals. Expected revenue is the sum of value times probability over open deals, rounded to whole dollars once, after summing, with halves going up. A figure for one stage is rounded on its own, so the stage figures can differ from the total by a dollar.
- **RUL-11** Won deals and revenue are counted in the calendar month of the deal's close date.

### 1.4 Tables (Organizations, Contacts, Deals)

- **TBL-1** Each table shows a count (`24 organizations`, or `Showing 5 of 24` while searching or filtering), a search box, a button to add a record, and edit and delete buttons on each row.
- **TBL-2** Search is case-insensitive. Each word typed must match somewhere in the row's text (listed below).
- **TBL-3** Clicking a column heading sorts by it, and clicking again reverses the order. Sorting uses the real type: numbers by number, dates by date, text without regard to case. Stage sorts in pipeline order and status in the order lead, qualified, customer. Empty values go last.
- **TBL-4** Search, sort and the status filter live in the page address (`q`, `sort`, `dir`, `status`), so the Back button returns to the same view. Typing in the search box replaces the history entry, and sorting or filtering adds one.
- **TBL-5** Every table loads all its rows at once, and search and sort run in the browser. There is no paging.
- **TBL-6** Clicking a row, or the name in it, opens the record's page. The edit and delete buttons don't.
- **TBL-7** Contacts have a status filter (All, Lead, Qualified, Customer) that works together with search and shows how many contacts each has in total.
- **TBL-8** The Deals table marks a late deal with a Late chip next to its close date.
- **TBL-9** Adding or editing uses a dialog and keeps the person on the same page. A toast confirms the change.

| Table | Columns | Starts sorted by | Search looks in |
|---|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals | Name | Name, industry, website |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name | Name, organization, job title, email, phone, status |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date | Close date, soonest first | Name, organization, main contact, stage, close date |

### 1.5 Record pages and activities

- **DET-1** Organization page: details and notes, a Contacts list and a Deals list, each with a button to add one for this organization.
- **DET-2** Contact page: details, their organization, the deals where they are the main contact, and the timeline.
- **DET-3** Deal page: details, organization, main contact, stage, value, probability, close date with a Late chip when it applies, and the timeline.
- **DET-4** Each page has Edit and Delete. Deleting from a page returns to that section's table.
- **DET-5** Contact and deal pages have a Log activity button. It opens a dialog with type (starting at Note), description, when and an optional follow-up date.
- **DET-6** Timelines show newest first. Each entry shows an icon for its kind, the text, when it happened, and a follow-up line when there is one. Entries that came from a deal, seen on a contact's page, name the deal and link to it.
- **DET-7** Activities can be edited and deleted from any timeline that shows them. System entries show no edit or delete.
- **DET-8** A follow-up shows a Done checkbox on the timeline entry and on the dashboard. Ticking it shows at once and removes it from the dashboard list. If the save fails, the tick is taken back and a message says so.

The deal lists on organization and contact pages mark late deals too. Each record page also shows the date the record was added.

### 1.6 Pipeline

- **PIP-1** One column per stage, in the order New, Qualified, Proposal, Negotiation, Won, Lost. Cards in a column keep their saved order. A new deal, and a deal whose stage is changed in the edit form, goes to the top of its column.
- **PIP-2** A card shows the deal name, organization and main contact, value, probability (as a number with a small ring beside it), and close date (or `No close date`) with a Late chip when it applies. Clicking it, or pressing Enter on it, opens the deal.
- **PIP-3** Dragging a card to another column changes the deal's stage under RUL-6. Dropping it at any position in a column puts it there, and it stays after a refresh. While a card is dragged, a gap shows where it will land and the column under it turns Sea Green tint. Escape cancels the drag.
- **PIP-4** Cards can also be moved with the keyboard (space to pick up, arrow keys to move, space to drop).
- **PIP-5** Each column header shows the stage, the number of deals and their total value. Open columns also show expected revenue, and Won and Lost read `Won to date` or `Lost to date`. The top of the page shows two figures, the open value and the expected revenue of all open deals. All figures change as soon as a card is dropped.
- **PIP-6** Each column has a plus button in its header, and the top of the page has an Add deal button. The column button opens the deal form with that stage already chosen. The top button opens it at New.
- **PIP-7** If saving a move fails, the card goes back and a message says the move did not go through.
- **PIP-8** After a move that sets a close date or makes a customer, a toast says so, such as `Moved to Won. Close date set to 15 Jun 2026. Sam Lee is now a customer.`

### 1.7 Dashboard

- **DSH-1** A selector for 3, 6 or 12 months, starting at 6 each time the dashboard opens. The window is the last N calendar months, including the current month so far.
- **DSH-2** Four figures at the top:
  - open pipeline value and number of open deals;
  - expected revenue;
  - revenue won in the selected months, with the number of deals and a small line of the monthly revenue;
  - items needing attention: overdue follow-ups and late deals, each as a count.
- **DSH-3** Line chart: revenue won by month, with the total for the selected months written in the panel's header. Bar chart: deals won by month. Both follow the selector and show months with nothing as zero.
- **DSH-4** Open pipeline by stage: one bar split into the four open stages, each as wide as its share of the open value, with the stage name and percentage beneath it. The solid part of each segment is the expected revenue. Under the bar, a small table lists each stage with its deals, value and expected revenue.
- **DSH-5** Sales funnel: one horizontal bar for each of New, Qualified, Proposal, Negotiation and Won, as long as the value that reached it. A deal reaches a stage if it is there now or its stage moves show it has been there or further. The funnel covers all deals, whatever the month selector says. A deal lost at Proposal counts as far as Proposal, and a deal created straight into Lost counts at New. Each row shows the stage, the value, the number of deals and, from Qualified on, the percentage of the stage before's value that carried on (this stage's value divided by the previous stage's, rounded to a whole percent). A line under it gives the Lost total.
- **DSH-6** Follow-ups that aren't done: overdue ones first (oldest first), then those due today and in the next 14 days (soonest first). Each shows what it is about, who and which organization it concerns, its due date and a Done checkbox. Overdue ones carry a chip that reads `9 days overdue`. The others show their due day, such as `Today`, `Tomorrow` or `Tue 22 Dec`.
- **DSH-7** Recent activity: the latest 10 entries of any kind, newest first, drawn as a timeline with an icon for each kind. Each links to its contact or deal.
- **DSH-8** The figures always match the data. Any change anywhere in the app shows on the dashboard the next time it is open, with no manual refresh.

### 1.8 Sample data

The sample data suits a general small business selling to clients in many industries, with no single product theme, so every screen looks alive the first time it starts.

- **SEED-1** About 24 organizations in at least 10 industries, 48 contacts and 48 deals, with fictional names.
- **SEED-2** Contacts at every status: about 14 leads, 14 qualified and 20 customers. Every main contact of a Won deal is a customer, with a `became_customer` entry dated at the close date.
- **SEED-3** Deals at every stage: about 6 New, 6 Qualified, 5 Proposal, 5 Negotiation, 20 Won and 6 Lost.
  - Each of the last 12 months has at least one Won deal, and some months have two or three, with revenue that varies and trends up.
  - At least 4 open deals are late and the rest have close dates in the coming months.
  - Open columns are ordered by close date, soonest first. Won and Lost are newest first.
- **SEED-4** About 120 activities over the last 6 months, plus a full stage-move history for each deal that matches its current stage.
- **SEED-5** At least 8 follow-ups due in the next 14 days, 5 overdue, and some done.
- **SEED-6** All dates are set relative to the day of seeding. No entry is in the future.
- **SEED-7** The data includes fixed examples for tests: an organization with 3 contacts, 2 deals and many activities; a contact who is the main contact of 2 deals; a late deal; an overdue follow-up.
- **SEED-8** The same seed always produces the same records, apart from the dates.

### 1.9 Quality

- **QUA-1** Designed for 1280 pixels wide and up, on a laptop or desktop. There is no phone layout.
- **QUA-2** Everything works with the keyboard, with a visible focus ring, labels on every field, and dialogs that hold focus and give it back to the button that opened them.
- **QUA-3** In both light and dark mode, text meets 4.5:1 contrast, and form edges and chart marks meet 3:1 or are labeled. Color is never the only signal. Each dashboard chart also has its figures in a table for screen readers.
- **QUA-4** Animations are short, and under the reduced-motion setting they take no visible time.
- **QUA-5** No error appears in the browser console on any screen.
- **QUA-6** A screen with no records, no search results, a loading state or a server error each has a plain message, never a blank page.

### 1.10 Dark mode

- **THM-1** Light mode is the default. The device's own dark mode setting is not followed.
- **THM-2** A toggle at the bottom of the rail, on every page, switches between light and dark. The change shows at once, without a reload, and the page stays as it was, with its address, search, sort and scroll position.
- **THM-3** The choice is remembered in this browser, so it survives a reload and a restart. It is not part of the data, so `npm run seed` leaves it alone. A page opened in dark mode is dark from the start, with no flash of light.
- **THM-4** Everything follows the mode: every page, the charts, dialogs, toasts, tooltips, the loading, empty, error and not-found states, and the browser's own selects, date fields and scrollbars. The bright fills keep their colors (2.6).

## 2. Design

### 2.1 Architecture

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

### 2.2 Data model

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

### 2.3 API

JSON under `/api`, with keys in snake_case, integer ids, dates as `YYYY-MM-DD` and timestamps as ISO 8601 in UTC with a `Z`. Lists return everything, with no paging, and include the names the tables show.

| Method and path | What it does |
|---|---|
| `GET /api/meta` | `{ today, now, stages: [{ key, name, usual_probability, open }] }` |
| `GET/POST /api/organizations` | List, with counts of contacts and open deals. Create |
| `GET/PATCH/DELETE /api/organizations/{id}` | One with its contacts and deals. Edit. Delete with all it owns |
| `GET /api/organizations/{id}/delete-impact` | `{ contacts, deals, activities }` for the confirmation |
| `GET/POST /api/contacts` | List, with organization name. Create |
| `GET/PATCH/DELETE /api/contacts/{id}` | One with its deals. Edit. Delete |
| `GET /api/contacts/{id}/timeline` | Entries per RUL-5, newest first |
| `GET /api/contacts/{id}/delete-impact` | `{ activities, blocking_deals: [{ id, name }] }` |
| `GET/POST /api/deals` | List, with organization and contact names. Create |
| `GET/PATCH/DELETE /api/deals/{id}` | One. Edit. Delete |
| `GET /api/deals/{id}/timeline` | Entries on the deal, newest first |
| `GET /api/deals/{id}/delete-impact` | `{ activities }` |
| `POST /api/deals/{id}/move` | Body `{ stage, index }`. Returns `{ deal, stage_changed, close_date_set, became_customer, contact_name }` |
| `POST /api/contacts/{id}/activities`, `POST /api/deals/{id}/activities` | Log an activity. The type is sent as `kind`. Unknown fields are refused |
| `PATCH/DELETE /api/activities/{id}` | Edit, delete. Refused for system entries |
| `GET /api/dashboard?months=3\|6\|12` | Every dashboard figure. Defaults to 6, and any other number is refused |
| `POST /api/test/reset` | Reload the sample data. Exists only when `ACCOUNTABLE_TEST_MODE=1` |

- Errors: `422` for field problems, in FastAPI's standard shape; `409` for a broken rule, with `{ detail, deals? }`; `404` for a missing record.
- On `PATCH`, a value that is sent is saved as sent, and a value that is left out is not touched, or follows RUL-6 for a deal. The edit forms send every field, except that an activity's time is sent only when it was changed.

### 2.4 How the rules are done

- **One function changes a stage.** `change_stage()` in `deals/service.py` does RUL-6 and is used by `move`, by `PATCH` and by `POST`. Nothing else writes to the `stage` column.
- **`move`** takes the deal out of its column, inserts it at `index` in the target column (clamped to the column's length), and numbers both columns from 0, in one transaction.
- **Delete impact** counts come from the same code that does the delete, so the dialog's numbers match what is removed. Deleting an organization removes activities, then deals, then contacts, then the organization, and closes the gaps in the pipeline columns.
- **Funnel:** for each deal, the highest rank among its current stage and every `from_stage` and `to_stage` in its stage moves, leaving out Lost. A deal with none counts at New.
- **Month buckets** come from `close_date` for Won deals. Every month in the window appears, with zero when empty.
- **Follow-ups** are activities with a follow-up date and not done. Overdue means before today.
- **Seeding** runs in one transaction. It deletes every row, then inserts, so it also works while the app is running. It uses a fixed random seed, builds dates from today, and builds stage moves backwards from each deal's final stage so history and stage agree.

### 2.5 Frontend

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
- **Light and dark:** every color is a token named by role, defined once in `styles/index.css` with a value for each mode. An attribute on the root element picks the mode, and `color-scheme` is set with it. Components and charts use the tokens, with no color values or dark overrides of their own. The choice is kept in `localStorage`, and a small script in `index.html` applies it before the first paint. This needs no new dependency.
- **Shared pieces** live in `components/`, such as `DataTable`, `Panel`, `FigureTile`, `SegmentedControl`, `Chip`, `Money`, `PageHeader`, `FormDialog` and `ConfirmDelete`. The pieces that know about a business area live in its folder in `features/`: `StageChip` and `LateChip` in deals, `StatusChip` in contacts, and `Timeline` in activities. Each area's folder also holds its data hooks, form schema, pages and form.
- **Formatting** lives in `lib/format.ts`:
  - Every amount shows its currency code, as `USD 48,000`. Chart axes use compact numbers (`50K`) to stay readable.
  - Dates read `15 Jun 2026`, never `06/15/26`. The browser's own date fields follow the viewer's locale.
  - Times use the 24-hour clock.
- **Select fields** (organization, contact, stage) are native selects styled to the brand. The contact select lists only the chosen organization's contacts, and stays off until an organization is chosen.
- **Deal form:** changing the stage fills in the usual probability and, for Won and Lost, today as the close date. The person can change both, and what the form shows is what gets saved. Changing the organization clears the contact. An organization with no contacts shows `This organization has no contacts yet. Add a contact first.` with a link.
- **Activity form:** When starts at the server's time, not this computer's.
- **Pipeline moves** change the board at once and are sent one at a time, in the order of the drops.
- **A page that has loaded stays** when a later request fails, so nothing typed in a form is lost. A record that is gone shows not found.

### 2.6 Visual design

Follows the `brand` skill, which takes priority over any other design guidance. There is a light mode and a dark mode. Colors are named by role. The tables and descriptions below give the light mode colors, and **Dark mode**, at the end of this section, gives what changes.

**Brand colors (as given)**

| Name | Value | Use |
|---|---|---|
| Midnight | `#073B4C` | Text, ink on light |
| Sea Green | `#06D6A0` | Primary buttons, Won, charts |
| Marigold | `#FFC145` | Secondary button, New stage |
| Coral | `#F78C6B` | Qualified stage |
| Cerulean | `#118AB2` | Information, links' hue, focus ring |
| Raspberry | `#EF476F` | Lost, alerts, late |
| Sea Mist | `#CDD8DB` | Dividers, gridlines, ink on dark |
| Page | `#F0F4F5` | Page background |
| Panel | `#FFFFFF` | Panels and cards |

**Colors made for the app**, each checked for contrast:

| Role | Value | Contrast |
|---|---|---|
| Muted text | `#456C79` | 5.7:1 on white, 5.2:1 on the page |
| Input outline | `#6A8994` | 3.7:1 on white, 3.4:1 on the page |
| Link and info text | `#0E7698` | 5.2:1 on white |
| Positive text | `#07796E` | 5.3:1 on white |
| Alert text | `#B54466` | 5.3:1 on white |
| Cerulean button fill, white text | `#107EA3` | 4.6:1 |
| Raspberry button fill, white text | `#CC456A` | 4.5:1 |
| Chip tints | Sea Green `#D7F8F0`, Marigold `#FFF5E1`, Coral `#FEEDE7`, Cerulean `#D9ECF3`, Raspberry `#FCE2E8`, Midnight `#E1E7EA` | Midnight text on each is above 9:1 |
| Count pill on a column header | White at 20% on Midnight. Midnight at 30% on `#107EA3` and `#CC456A`. White at 40% on the other three | White count text is 6.7:1 on the first, 6.1:1 or better on the second. Midnight text is 7:1 or better on the third |

**Contrast rules.** Chips use a pale tint with Midnight text and a colored dot, so no small text sits on a bright color. Marigold and Coral are never used as text. Chart labels sit outside the marks, in Midnight. The brand colors stay as they are for fills, marks and large numbers. The Sea Green and Marigold bars are under 3:1 on white, which is why every bar has its figure written by it.

**Stage and status colors.** There are six stages and five brand colors, so Negotiation takes Midnight. The stage name is always written beside its color.

| Stage | Color | Contact status | Color |
|---|---|---|---|
| New | Marigold | Lead | Marigold |
| Qualified | Coral | Qualified | Coral |
| Proposal | Cerulean | Customer | Sea Green |
| Negotiation | Midnight | | |
| Won | Sea Green | | |
| Lost | Raspberry | | |

**Pipeline column headers.** A header is a fill that carries text, so it uses these:

| Stage | Header fill | Text | Contrast |
|---|---|---|---|
| New | Marigold `#FFC145` | Midnight | 7.5:1 |
| Qualified | Coral `#F78C6B` | Midnight | 5.1:1 |
| Proposal | `#107EA3` | White | 4.6:1 |
| Negotiation | Midnight `#073B4C` | White | 12.1:1 |
| Won | Sea Green `#06D6A0` | Midnight | 6.4:1 |
| Lost | `#CC456A` | White | 4.5:1 |

Everywhere else, such as chart marks, chips and the funnel, Proposal and Lost use plain Cerulean and Raspberry.

**Type.** Instrument Sans for headings and body. JetBrains Mono for money, counts, percentages and ids, with tabular figures. Dates are in Instrument Sans. Instrument Serif is for the line under the page title (the date on the dashboard, a short description elsewhere), empty-state and error headings and the sidebar's A.

| Use | Size and line | Weight |
|---|---|---|
| Page title | 34 / 40, letter spacing -0.02em | 700 |
| Line under the page title, Instrument Serif | 21 / 28 | 400 |
| Panel title | 17 / 24 | 600 |
| Body, table text | 14 / 20 | 400 |
| Field labels | 14 / 20 | 500 |
| Buttons | 14 / 20 | 600 |
| Table headings, captions | 12 / 16 | 600 / 400 |
| Dashboard figure, JetBrains Mono, with `USD` beside it at 15 / 20 | 36 / 40 | 600 |
| Total in the revenue panel's header, JetBrains Mono | 30 / 36 | 600 |
| Pipeline column total, JetBrains Mono | 20 / 26 | 600 |

**Surfaces and shape.**
- Panels are white with 20 px rounded corners and 24 px of padding, no outline and no border on any single edge. A soft shadow (`0 1px 2px` and `0 4px 16px` of Midnight at 6 and 5 percent) separates them from the page, which is only 1.1:1 lighter.
- Figure tiles and pipeline columns also have 20 px corners. Cards and small stat boxes are 14 px, buttons are 12 px and inputs are 10 px. Chips are fully round.
- Spacing runs on a 4 px grid. Gaps between panels and tiles are 20 px.
- Fills are flat. There are no gradients. The area under the revenue line is one flat tint.
- There is no line across the top of any page.
- Inputs have an outline on all four sides in the input outline color, because the field has to be visible.

**Buttons**
- Primary: Sea Green fill, Midnight text. Used for Add and Save.
- Secondary: Marigold fill, Midnight text.
- Quiet: Page grey fill, Midnight text. Used for Edit, Cancel and the buttons in a panel's header, such as Log activity.
- Danger: Raspberry fill `#CC456A`, white text. Used on delete confirmations.
- Height is 40 px with 12 px corners. Icon buttons are 32 px with a tooltip and an accessible name. The focus ring is 2 px Cerulean with a 2 px offset.
- The month selector is a segmented control: a Midnight bar with 14 px corners, options in Sea Mist, and the chosen option white with Midnight text. It is 42 px high. The status filter is the same control at 40 px.

**Layout.** A white rounded rail floats on the page background at the left. It is 88 px wide with 20 px corners, 16 px in from the edges, and stays in view when the page scrolls. At the top is a Midnight tile with an italic A in Instrument Serif, which stands in until there is a logo. Under it are the five sections, each an icon over a 12 px label: Dashboard, Orgs, Contacts, Deals, Pipeline. The current section has a solid Sea Green fill and a bold label. The Orgs link's accessible name is `Orgs, Organizations`. Content sits to the right with 32 px padding, centred with a maximum width of 1440 px. The pipeline uses the full width.

**Dashboard**

```
Dashboard                                          [ 3 months | 6 months | 12 months ]
Monday 15 June 2026   (Instrument Serif)

[ Open pipeline    ] [ Expected revenue ] [ Won, last 6 months ] [ Needs attention    ]
  Sea Green tile       Marigold tile        Coral tile             White tile
  USD 640,000          USD 221,400          USD 412,500            5  overdue follow-ups
  22 open deals        Value times chance   9 deals                3  late deals
                       of close             (small line)

[ Revenue won by month (line), USD 412,500 in 6 months   ] [ Deals won by month (bars) ]
[ Open pipeline by stage ] [ Sales funnel                                              ]
[ Follow-ups                          ] [ Recent activity                              ]
```

A 12-column grid with 20 px gaps. The four tiles are equal. The three rows below are 8 + 4, 5 + 7 and 6 + 6 columns. Each tile has its title and a round icon at the top, the figure at the bottom, and a one-line caption. The first three tiles are solid Sea Green, Marigold and Coral with Midnight text. The fourth is white, with a Raspberry dot beside each count.

**Charts**
- Revenue line: Cerulean, 4 px, round points with a white ring, each in the middle of its month, and a flat Cerulean tint under the line. The value is shown on hover and focus, and printed beside each point when six months or fewer are shown. With 12 months only the highest month and the latest are printed. Labels are placed above, below or to the side of a point so they never sit on the line.
- Deals bar: Sea Green bars up to 40 px wide with rounded tops, count printed above each bar in JetBrains Mono. With 12 months the month labels shrink to one letter, and the tooltip gives the full month.
- Pipeline by stage: one bar, 88 px high, split into rounded segments with 4 px between them. Each segment is the stage's tint, filled from the left with the stage's color as far as its expected share. Stage name and percentage sit under each segment, in Midnight. Below the bar is a four-column table (Stage, Deals, Value, Expected), 54 px rows, with a color square beside each stage name.
- Funnel: five stacked rows. Each has the stage name with a color square at the left, the value, deal count and carried-on percentage at the right, and under them a 22 px bar in the stage's color whose width is the value's share of the first stage's. The text is outside the bar, in Midnight. A line under it reads `Lost: USD 96,000 across 6 deals`, on a Raspberry tint.
- Gridlines are Sea Mist and horizontal only. Axis text is muted, 12 px. Month labels are short (`Jun`) with the year added at January, and tooltips give the month in full, with `so far` for the current one.
- A chart with no data shows a one-line message in its panel.
- Follow-ups and recent activity are lists inside their panels, with 7 px between follow-up rows, and scroll after about 600 px. A follow-up is a Page-grey row with a round Done checkbox at the left and the due chip at the right. Recent activity is a timeline: a round icon for each entry, joined by a thin Sea Mist line. Notes, calls and emails use a Midnight tint, stage moves a Cerulean tint and `became_customer` a Sea Green fill. Its times read `Today, 09:12`, `Yesterday, 16:40` or `18 Dec, 11:05`.

**Pipeline**

```
Pipeline                          [ Open value USD 640,000 ] [ Expected revenue USD 221,400 ] [ + Add deal ]
22 open deals, USD 640,000 in play   (Instrument Serif)

[ New       6  + ] [ Qualified 6  + ] [ Proposal 5  + ] [ Negotiation 5  + ] [ Won 20  + ] [ Lost 6  + ]
[ USD 52,000     ] [ ...                                                                            ]
[ Expected USD 2,600 ]
  [ card ]  [ card ] ...
```

- The board fills the height of the window. The six columns are white with 20 px corners and share the width, each at least 232 px wide. All six fit on a 1920 px screen. On a narrower screen the window scrolls sideways, and at 1280 px about four and a half show. The title and figures scroll with it and the rail stays. Each column scrolls up and down on its own, with its header fixed.
- A column header is filled with the stage's color (the table above). It holds the stage name in 17 px semibold, a count pill, the plus button, the total in mono 20 px, and under it `Expected USD 7,045`, or `Won to date` or `Lost to date`.
- A card is Page grey with 14 px corners. It shows the name in semibold (two lines at most), then `Organization · Contact` in muted text on one line, then value in mono beside the probability, then the close date with a small calendar icon. The probability is a number with a ring beside it, filled in Midnight as far as the percentage. A late card has its date in alert text, semibold, and a 20 px Late chip at the right. On hover a card turns white and lifts a little.
- The two figures at the top are small tiles: Open value on Sea Green and Expected revenue on Marigold, then the primary Add deal button.
- While dragging, the card follows the pointer, tilted 2 degrees and lifted with a stronger shadow. The place it will land shows as a Sea Green gap, and the column under it turns Sea Green tint. After a drop the card flashes Sea Green tint for a moment.

**Tables and record pages**

The mockup covers the dashboard and the pipeline only. The other screens follow the same colors, corners and type, with these details.
- A table sits in one white panel. Header row is sticky. Rows are 52 px high, with a Sea Mist 1 px divider between rows and a Page-grey hover.
- Names are links in Midnight, bold, with an underline on hover. Money is in mono and right-aligned in the tables.
- A record page has its details in a panel on the left (4 columns) and its lists and timeline on the right (8 columns).
- Dialogs are 520 px wide, with a Midnight backdrop at 40 percent. The footer buttons are at the right, Cancel before Save.
- Toasts are Midnight with Sea Mist text and 12 px corners, bottom right, gone after 4 seconds. Errors stay until closed.
- Loading shows soft grey blocks where content will be. The page title shows `Name · Accountable`.

**Dark mode**

Layout, type and shapes are the same in both modes. The surfaces and the ink on them come from the `brand` skill.

| Role | Light | Dark | Dark contrast |
|---|---|---|---|
| Page | `#F0F4F5` | `#04232E` | |
| Panel | `#FFFFFF` | `#000000` | 1.3:1 on the page |
| Raised: a card under the pointer or being dragged | `#FFFFFF` | `#0A3442` | |
| Text (ink) | Midnight `#073B4C` | Sea Mist `#CDD8DB` | 14.4:1 on panels, 9.1:1 or better on the others |
| Muted text | `#456C79` | `#8FADB7` | 8.8:1 on panels, 5.5:1 or better on the others |
| Input outline | `#6A8994` | `#6A8994` | 5.6:1 on panels, 4.3:1 on the page |
| Link and info text | `#0E7698` | `#4FBBDD` | 9.4:1 on panels |
| Positive text | `#07796E` | Sea Green `#06D6A0` | 11.1:1 on panels |
| Alert text | `#B54466` | `#F7849E` | 8.7:1 on panels |
| Dividers, gridlines, ring tracks, scrollbars | Sea Mist `#CDD8DB` | Midnight `#073B4C` | Decoration only |
| Focus ring | Cerulean `#118AB2` | Cerulean `#118AB2` | 5.3:1 on panels, 4.1:1 on the page |

The chip tints become dark ones, with Sea Mist text and the same colored dots: Sea Green `#07392E`, Marigold `#3D2F0F`, Coral `#43231A`, Cerulean `#06323F`, Raspberry `#431723`, Midnight `#123F4F`. Sea Mist on each is 7.8:1 or better, and muted and alert text are 4.7:1 or better. These tints are used wherever a light tint is, such as under the revenue line, in the column under a dragged card and on the dialog message for a refused or failed action.

**Bright fills** keep the same colors and the same text and marks on them in both modes: the Sea Green, Marigold and Coral tiles, the pipeline column headers, the primary, secondary and danger buttons, the current section in the rail and the `became_customer` icon. So the text on them stays Midnight or white, and the small line on the Coral tile stays Midnight.

**Negotiation** is the exception, because Midnight barely shows on black. In dark mode it is Sea Mist in charts, chips, color squares and its column header, with Midnight text on the header (8.3:1) and its count pill white at 40%.

**Elsewhere**
- Marks and labels that are Midnight in light mode, off the bright fills, are Sea Mist: chart labels, the probability ring and names in tables.
- The white rings around chart points take the panel color, and the white tile is a black panel.
- Quiet buttons take the page color and Sea Mist text.
- The month selector and status filter stay a Midnight bar. The chosen option is Sea Mist with Midnight text. The count beside each status is at 70 percent strength in light mode and 80 percent in dark, so it stays readable on Sea Mist.
- The dot on a Done chip follows positive text, and the dot on a chip for a later day follows muted text, so both lighten.
- The pale edge of the box behind a hovered bar is Midnight.
- The rail's A tile, toasts and tooltips stay Midnight with their light text.
- The dialog backdrop is Midnight at 70 percent, so a black dialog stands out from what is behind it.
- Shadows hardly show on a dark page, so the surface colors are what set panels and cards apart.

**Toggle.** An icon button at the bottom of the rail, with a tooltip, showing a moon in light mode and a sun in dark mode. Its name and tooltip say what it will do (2.7).

### 2.7 Wording

Plain business English, in sentence case, short, with no exclamation marks and no jargon.

| Where | Text |
|---|---|
| Mode toggle | Switch to dark mode. Switch to light mode. |
| Page subtitles | The companies we do business with. The people we talk to. The potential sales. |
| Add buttons | Add organization, Add contact, Add deal, Log activity |
| Form buttons | Save, Cancel |
| Toasts | Organization added. Deal saved. Activity logged. Activity deleted. |
| Delete title | Delete Harbour Logistics? Delete this activity? |
| Delete, organization | 3 contacts, 2 deals and 11 activities will also be deleted. This can't be undone. |
| Delete, contact or deal | 4 activities will also be deleted. This can't be undone. |
| Delete, nothing linked | This can't be undone. |
| Delete, blocked contact | Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first. |
| Blocked organization change | Sam Lee is the main contact on 2 deals. Change the main contact on those deals first. |
| Empty table | No organizations yet. Add your first one to start tracking who you work with. |
| Search found nothing | Nothing matches "harbor". Clear search |
| Filter found nothing | Nothing matches the current filter. Clear filter |
| Empty timeline | Nothing logged yet. Log a note, call or email. |
| Empty dashboard panels | No follow-ups due. Nothing logged yet. No open deals. No deals were won in these months. |
| Dashboard tile captions | 22 open deals. Value times chance of close. 9 deals. |
| Overdue and due follow-ups | 9 days overdue. Today. Tomorrow. Tue 22 Dec. |
| Pipeline page | 22 open deals, USD 640,000 in play. Expected USD 7,045. Won to date. Lost to date. |
| Failed move | The move did not go through. The card is back where it was. |
| Stage move | Moved from Proposal to Negotiation |
| Customer entry | Became a customer when Fleet tracking was won |
| Validation | Enter a name. Choose an organization. Choose a main contact. Enter a valid email address. Enter a valid web address. Enter a value of 0 or more. Enter a whole number of dollars. Enter a probability from 0 to 100. Enter a description. Choose a time that isn't in the future. Add a follow-up date before marking it done. |
| System entry change refused | Entries the app wrote can't be edited or deleted. |
| Server unreachable | Can't reach the Accountable server. Check that it is running, then reload. |
| Page or record not found | Page not found. The address may be wrong, or the record may have been deleted. Go to the dashboard. |

Counts use the right singular or plural: `1 contact`, `2 contacts`.

### 2.8 Testing

All three layers from `docs/TECH_STACK.md`, each using its own database. `npm test` runs all three, even when an earlier one fails, and exits with an error if any failed. The end-to-end tests start the app themselves on ports 8100 and 5273, with the date fixed by `ACCOUNTABLE_TODAY`, so a running `npm run dev` doesn't get in the way. Each test is named after the requirement it proves.

- **pytest** (`backend/tests/`, through FastAPI's test client): the rules in 1.3 in every path, move ordering, delete counts, the funnel and month buckets, the follow-up lists, the sample data and the seed command.
- **Vitest** (beside the code in `frontend/src/`): formatting, late and overdue, pipeline totals and reordering, search and sort, form checks and components. `backend/tests/late_cases.json` holds the late cases that pytest and Vitest share.
- **Playwright Test** (`e2e/`), with the installed Chrome, one worker, and a reset before each test. A shared fixture fails any test that logs a console error or warning, has a page error or a failed request, or calls a host other than this computer. It covers each section, the delete rules, the seed command, empty and error states, keyboard use and accessibility, and the light and dark toggle, including after a reload. The accessibility checks run in both modes. It saves screenshots of every screen, and of the dashboard and the pipeline in dark mode too.
- **Coverage:** the unit tests alone (pytest, and Vitest) cover at least 80% of the backend and of the frontend: lines and branches, and on the frontend statements and functions too. `npm test` fails below that.
- **Checks:** `npm run check` runs Prettier and ESLint (recommended TypeScript, React Hooks and accessibility rules) on the frontend, `ruff format` and `ruff check` on the backend, a cyclomatic complexity limit of 15 per function on both, one ESLint rule on the end-to-end tests (`e2e/eslint.config.mjs`: a page-wide search for an `Edit` or `Delete` button gives the exact name), tsc, ty, gitleaks on the history and the files (a local `.env` is allowed, and installed packages and `test-results/` are skipped), and `npm test`. It runs them all even when one fails. `npm run check:quick` leaves out the end-to-end tests. `npm run format` fixes the formatting.
- **Hooks:** a lefthook pre-commit hook formats the staged files, then runs ESLint, ruff, tsc, ty and gitleaks, without tests. `npm install` sets it up. For Claude Code, `.claude/settings.json` blocks edits to `.env` and runs `npm run check:quick` at the end of each turn, sending a failure back once.
- **Agents:** two project subagents in `.claude/agents/`, both on Haiku. `reviewer` reviews a branch against `docs/REVIEW.md` and reports findings as Important or Nit. It is read-only. `ui-check` opens each page of the running app through the Playwright MCP server, takes a screenshot in light and dark mode, and checks it against the brand skill and this spec. Its screenshots go to `.playwright-mcp/`, which git ignores. Neither changes code.
- **CI:** `.github/workflows/ci.yml` has one job, `check`, that runs on every push to any branch. It looks for secrets with gitleaks first, then runs `npm run check:quick`. CI doesn't run the end-to-end tests or their type-check, so run `npm run check` on your own computer for those. It uses no secrets.
- **Look at it by eye:** passing tests is necessary but not enough. After they pass, someone uses the changed screens in a real browser as a salesperson would, at 1280 by 720 and 1440 by 900, and checks the console and the brand.
