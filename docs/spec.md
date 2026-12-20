# Spec: the Accountable MVP

Status: reviewed. All 10 concerns are accepted as written for the MVP. The look of the app is mockup 2 (Bold), picked from three. Section 2.6 describes it.

Sources: `docs/intent.md` (what we build and why), `docs/TECH_STACK.md` (the stack), the `brand` skill (fonts, colors, tone) and `docs/mockups/2-bold.html`, the visual reference for the dashboard and the pipeline. Open it in a browser. A screenshot of each screen sits beside it, and the pipeline's drag and drop works in it. This spec turns them into requirements and a design. Where the intent leaves something open, the spec makes a call and says so.

## Concerns

Ordered by how much they could change the build. Each one says what this spec does about it, so work can start before you answer.

1. **`npm run seed` wipes real data.** The intent asks for one command that resets everything to the sample data. Once someone uses the app daily, that command deletes their work. The spec keeps the command and adds two safeguards: it copies the current database to `data/accountable.backup.db` first (replacing any older backup), and when run in a terminal it asks for a yes before it goes on. `npm run seed -- --yes` skips the question, and so does running with no terminal. Deleting records in the app has no undo in the MVP, so the confirmation dialog is the only protection there.

2. **"A sales funnel showing how much value reaches each stage" can be read two ways.** A deal that was lost at Proposal did reach Proposal, but no field says so. The spec reads each deal's stage-move history: a deal reaches a stage if it is there now or has been through it, and the furthest stage before Lost counts. The funnel covers all deals, not just the last 3, 6 or 12 months, because the intent puts the selector on the month-by-month charts only. Lost deals show as a separate total under the funnel. A deal created straight into Lost counts at New. If you want a snapshot of where deals are now, it is a small change to one query.

3. **The intent's linked-record rules have gaps.** The spec fills them like this:
   - Changing a contact's organization is blocked while they are the main contact of a deal, with the same wording as the delete block. Otherwise the deal's contact would no longer work at the deal's organization.
   - Changing a deal's organization needs a main contact from the new organization in the same edit.
   - A deal created straight into Won or Lost (the Add deal button in that pipeline column) follows the same rules as a move. Its close date defaults to today if left blank, and its main contact becomes a customer if it is Won.
   - In the edit form, changing the stage fills in that stage's usual probability and, for Won and Lost, today's date as the close date. The person can change both before saving, and what the form shows is what gets saved. Dragging on the pipeline always applies the usual probability.
   - Close date is optional on open deals. A deal with no close date is never late.
   - An activity's "when" can't be in the future. Future work is what the follow-up date is for.

4. **Two brand color pairings fail contrast, and three colors are too pale for charts on white.** Measured against the 4.5:1 needed for small text: white on Cerulean is 3.96:1 and white on Raspberry is 3.62:1. Sea Green, Marigold and Coral on white are 1.89, 1.62 and 2.35:1, which is under the 3:1 a chart mark needs. The brand already says to darken Sea Green and Marigold for small text. The spec goes further:
   - Any fill that carries white text uses a darkened version: Cerulean `#107EA3` and Raspberry `#CC456A` (4.6:1 and 4.5:1). The MVP uses them for the Danger button and for the Proposal and Lost column headers on the pipeline. The Negotiation header is Midnight with white text. The Marigold, Coral and Sea Green headers carry Midnight text.
   - Chips use a pale tint with Midnight text and a colored dot, so no small text sits on a bright color.
   - Marigold and Coral are never used as text.
   - Chart labels sit outside the marks, in Midnight, so color never carries meaning alone.
   - The brand colors stay as they are for fills, marks and large numbers.

5. **Six pipeline stages, five brand colors.** The brand orders its colors Sea Green, Marigold, Coral, Cerulean, Raspberry for things side by side. The pipeline has six stages. Won and Lost have clear meanings, so Won is Sea Green and Lost is Raspberry. The four open stages take Marigold, Coral, Cerulean and Midnight, in that order (section 2.6). Contact statuses reuse the same ideas: lead is Marigold, qualified is Coral, customer is Sea Green. This follows the brand's order only in part. The stage name is always written beside its color.

6. **Stage moves and "became a customer" are not one of the three activity types.** The intent lists note, call and email, and also wants system entries in the same timelines and in recent activity. The spec stores them as read-only entries in the same table, with two extra kinds. People can edit and delete only notes, calls and emails. Deleting a deal removes its stage moves with it. The "became a customer" entry stays on the contact, because it is still true.

7. **"Today" has to be controllable.** Late deals, overdue follow-ups and the month charts all depend on today's date, and the sample data must look right whenever it is loaded. The spec generates sample dates relative to the day of seeding. The backend tells the browser what today is, so both always agree. Tests set a fixed date with an environment variable, so they don't pass or fail depending on the calendar. A reset endpoint for tests exists, and only when a test-mode variable is set.

8. **The brand fonts come from Google Fonts, but the app must work offline.** The spec bundles the three fonts with the app using the Fontsource packages. Nothing loads from the internet.

9. **"Money is always shown with its currency" versus chart axes.** Every amount shows as `USD 48,000`, including tables, tooltips and chart labels. Axis ticks use compact numbers (`50K`) with `USD` in the axis title, because repeating it on every tick makes the axis hard to read. Say so if you want it on every tick.

10. **Choices left to the designer, listed so none is a surprise:**
    - The dashboard starts on 6 months.
    - The follow-ups panel shows overdue items plus those due in the next 14 days.
    - A new deal appears at the top of its column.
    - Won and Lost columns show their total value but no expected revenue, and read `Won to date` or `Lost to date` under it. Open columns show total value and expected revenue.
    - Deal values are whole US dollars, with no cents.
    - There is no logo file in the repo. `assets/accountable.jpg` is an illustration, not a logo, so the sidebar shows a placeholder: an italic A in Instrument Serif on a Midnight tile. The page titles carry the name (`Dashboard · Accountable`). Swap the tile when a logo exists.
    - The sidebar is a slim icon rail, so Organizations is written `Orgs` under its icon. The page itself says Organizations, and the link's accessible name is the full word.
    - The pipeline's top bar and the dashboard's tiles use solid Sea Green, Marigold and Coral, the brand's three side-by-side colors, with Midnight text.
    - Contact status and deal stage chips share colors, as in item 5.

## 1. Requirements

### 1.1 Running and data

- **RUN-1** `npm run dev` starts the backend and the frontend together. The app opens at `http://localhost:5173` and lands on the dashboard. It works the same on Mac, Linux and Windows and needs no internet connection.
- **RUN-2** On first start, when there is no database, the backend creates it and loads the sample data. A database that exists but is empty is left empty.
- **RUN-3** Every change is saved at once to the SQLite file `data/accountable.db`. It survives a browser refresh and a restart.
- **RUN-4** `npm run seed` replaces all data with the sample data (concern 1). It works whether the app is running or not.
- **RUN-5** `npm test` runs every test and fails if any fails. The tests use their own database and never touch `data/accountable.db`.
- **RUN-6** `docs/STATUS.md` documents these commands, with the address of the app.

### 1.2 Records

Required fields are marked with *. Text is trimmed before it is saved.

| Record | Field | Rules |
|---|---|---|
| Organization | name* | 1 to 120 characters |
| | website | Optional. A web address; `example.com` is accepted and shown as a link to `https://example.com` |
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
| | close date | Optional date. Expected while open, actual once Won or Lost |
| Activity | type* | note, call or email |
| | about* | Exactly one contact or one deal, set when it is logged and not changed afterwards |
| | description* | 1 to 2,000 characters |
| | when* | Date and time it happened. Starts as now. Can't be in the future |
| | follow-up date | Optional date. Can be in the past, which makes the follow-up overdue |
| | done | Only for activities with a follow-up date. Clearing the follow-up date clears done |
| System entry | kind | `stage_move` (on a deal) or `became_customer` (on a contact). Created by the app, read-only |

Usual probabilities by stage: New 5, Qualified 20, Proposal 40, Negotiation 70, Won 100, Lost 0.

### 1.3 Rules

These repeat the intent's "Rules for linked records" and add the decisions from concerns 3 and 6.

- **RUL-1** Deleting an organization deletes its contacts, its deals and all their activities and system entries, in one step. The dialog gives the counts first.
- **RUL-2** Deleting a deal deletes its activities and stage moves.
- **RUL-3** Deleting a contact deletes the activities and system entries on that contact. If the contact is the main contact of any deal, the delete is refused and the dialog names those deals.
- **RUL-4** Deleting an activity removes only that activity. System entries can't be deleted by hand.
- **RUL-5** A contact's timeline shows entries on the contact, plus the activities and stage moves of every deal where they are the main contact. Newest first.
- **RUL-6** When a deal's stage changes, from any screen, the app records `Moved from X to Y` on the deal, and then:
  - the probability becomes the new stage's usual one, unless a value was supplied with the change;
  - if the new stage is Won or Lost, the close date becomes today, unless a date was supplied with the change;
  - if the new stage is Won and the main contact is not yet a customer, the contact becomes a customer and a `became_customer` entry goes on the contact's timeline.
- **RUL-7** None of RUL-6 is undone when a deal later leaves Won. The status can still be edited by hand.
- **RUL-8** A deal is **late** when it is open (New, Qualified, Proposal or Negotiation), has a close date, and that date is before today.
- **RUL-9** A contact can't change organization while they are the main contact of a deal. A deal's main contact must always work at the deal's organization.
- **RUL-10** Open pipeline value is the sum of values of open deals. Expected revenue is the sum of value times probability over open deals, rounded to whole dollars once, after summing.
- **RUL-11** Won deals and revenue are counted in the calendar month of the deal's close date.

### 1.4 Tables (Organizations, Contacts, Deals)

- **TBL-1** Each table shows a count (`24 organizations`, or `Showing 5 of 24` while searching), a search box, a button to add a record, and edit and delete buttons on each row.
- **TBL-2** Search is case-insensitive. Each word typed must match somewhere in the row's text, including the organization name on contacts and deals and the contact name on deals.
- **TBL-3** Clicking a column heading sorts by it, and clicking again reverses the order. Sorting uses the real type: numbers by number, dates by date, text without regard to case. Stage sorts in pipeline order and status in the order lead, qualified, customer. Empty values go last.
- **TBL-4** Search, sort and the status filter live in the page address, so the Back button returns to the same view.
- **TBL-5** Every table loads all its rows at once, and search and sort run in the browser. There is no paging.
- **TBL-6** Clicking a row, or the name in it, opens the record's page. The edit and delete buttons don't.
- **TBL-7** Contacts have a status filter (All, Lead, Qualified, Customer) that works together with search and shows how many contacts each has.
- **TBL-8** The Deals table marks a late deal with a Late chip next to its close date.
- **TBL-9** Adding or editing uses a dialog and keeps the person on the same page. A toast confirms the change.

Columns:

| Table | Columns | Starts sorted by |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals | Name |
| Contacts | Name, Organization, Job title, Email, Phone, Status | Name |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date | Close date, soonest first |

### 1.5 Record pages and activities

- **DET-1** Organization page: details and notes, a Contacts list and a Deals list, each with a button to add one for this organization.
- **DET-2** Contact page: details, their organization, the deals where they are the main contact, and the timeline.
- **DET-3** Deal page: details, organization, main contact, stage, value, probability, close date with a Late chip when it applies, and the timeline.
- **DET-4** Each page has Edit and Delete. Deleting from a page returns to that section's table.
- **DET-5** Contact and deal pages have a Log activity button. It opens a dialog with type, description, when and an optional follow-up date.
- **DET-6** Timelines show newest first. Each entry shows an icon for its kind, the text, when it happened, and a follow-up line when there is one. Entries that came from a deal, seen on a contact's page, name the deal and link to it.
- **DET-7** Activities can be edited and deleted from any timeline that shows them. System entries show no edit or delete.
- **DET-8** A follow-up shows a Done checkbox on the timeline entry and on the dashboard. Ticking it removes it from the dashboard list.

### 1.6 Pipeline

- **PIP-1** One column per stage, in the order New, Qualified, Proposal, Negotiation, Won, Lost. Cards in a column keep their saved order.
- **PIP-2** A card shows the deal name, organization and main contact, value, probability (as a number with a small ring beside it), and close date with a Late chip when it applies. Clicking it opens the deal.
- **PIP-3** Dragging a card to another column changes the deal's stage under RUL-6. Dropping it at any position in a column puts it there, and it stays after a refresh. While a card is dragged, a gap shows where it will land and the column under it turns Sea Green tint. Escape cancels the drag.
- **PIP-4** Cards can also be moved with the keyboard (space to pick up, arrow keys to move, space to drop).
- **PIP-5** Each column header shows the stage, the number of deals and their total value. Open columns also show expected revenue. The top of the page shows two figures, the open value and the expected revenue of all open deals. All figures change as soon as a card is dropped.
- **PIP-6** Each column has a plus button in its header, and the top of the page has an Add deal button. The column button opens the deal form with that stage already chosen. The top button opens it at New.
- **PIP-7** If saving a move fails, the card goes back and a message says the move did not go through.
- **PIP-8** After a move that sets a close date or makes a customer, a toast says so, such as `Moved to Won. Close date set to 15 Jun 2026. Sam Lee is now a customer.`

### 1.7 Dashboard

- **DSH-1** A selector for 3, 6 or 12 months, starting at 6. The window is the last N calendar months, including the current month so far.
- **DSH-2** Four figures at the top:
  - open pipeline value and number of open deals;
  - expected revenue;
  - revenue won in the selected months, with the number of deals and a small line of the monthly revenue;
  - items needing attention: overdue follow-ups and late deals, each as a count.
- **DSH-3** Line chart: revenue won by month, with the total for the selected months written in the panel's header. Bar chart: deals won by month. Both follow the selector and show months with nothing as zero.
- **DSH-4** Open pipeline by stage: one bar split into the four open stages, each as wide as its share of the open value, with the stage name and percentage beneath it. The solid part of each segment is the expected revenue. Under the bar, a small table lists each stage with its deals, value and expected revenue.
- **DSH-5** Sales funnel: one horizontal bar for each of New, Qualified, Proposal, Negotiation and Won (concern 2), as long as the value that reached it. Each row shows the stage, the value, the number of deals and, from Qualified on, the percentage of the stage before's value that carried on (this stage's value divided by the previous stage's, rounded to a whole percent). A line under it gives the Lost total.
- **DSH-6** Follow-ups: overdue ones first (oldest first), then those due in the next 14 days (soonest first). Each shows what it is about, who and which organization it concerns, its due date and a Done checkbox. Overdue ones carry a chip that reads `9 days overdue`. The others show their due day, such as `Tomorrow` or `Tue 22 Dec`.
- **DSH-7** Recent activity: the latest 10 entries of any kind, newest first, drawn as a timeline with an icon for each kind. Each links to its contact or deal.
- **DSH-8** The figures always match the data. Any change anywhere in the app shows on the dashboard the next time it is open, with no manual refresh.

### 1.8 Sample data

- **SEED-1** About 24 organizations in at least 10 industries, 48 contacts and 48 deals, with fictional names and no single product theme.
- **SEED-2** Contacts at every status: about 14 leads, 14 qualified and 20 customers. Every main contact of a Won deal is a customer.
- **SEED-3** Deals at every stage: about 6 New, 6 Qualified, 5 Proposal, 5 Negotiation, 20 Won and 6 Lost.
  - Each of the last 12 months has at least one Won deal, and some months have two or three, with revenue that varies and trends up, so both month charts look real. With 12 Won deals the bar chart would be flat.
  - At least 4 open deals are late and the rest have close dates in the coming months.
- **SEED-4** About 120 activities over the last 6 months, plus a full stage-move history for each deal that matches its current stage.
- **SEED-5** At least 8 follow-ups due in the next 14 days, 5 overdue, and some done.
- **SEED-6** All dates are set relative to the day of seeding.
- **SEED-7** The data includes fixed examples for tests: an organization with 3 contacts, 2 deals and many activities; a contact who is the main contact of 2 deals; a late deal; an overdue follow-up.
- **SEED-8** The same seed always produces the same records, apart from the dates.

### 1.9 Quality

- **QUA-1** Designed for 1280 pixels wide and up, on a laptop or desktop. There is no phone layout and no dark mode.
- **QUA-2** Everything works with the keyboard, with a visible focus ring, labels on every field, and dialogs that hold focus.
- **QUA-3** Text meets 4.5:1 contrast, and form edges and chart marks meet 3:1 or are labeled (concern 4). Color is never the only signal.
- **QUA-4** Animations are short and switch off under the reduced-motion setting.
- **QUA-5** No error appears in the browser console on any screen.
- **QUA-6** A screen with no records, no search results, a loading state or a server error each has a plain message, never a blank page.

## 2. Design

### 2.1 Architecture

```
Browser (React + Vite, port 5173)
   |  /api/*  (Vite proxy in development)
FastAPI (port 8000)
   |  SQLAlchemy Core
SQLite  data/accountable.db
```

- The frontend uses relative `/api` addresses only, so serving it from the backend later, for Render, needs no code change.
- The backend owns every rule in section 1.3. The frontend never decides a probability, a close date or a customer status. It only shows what the API returns, and it works out pipeline totals from the deals it already holds so they change instantly.
- No migrations in the MVP. When the schema changes, `npm run seed` rebuilds the database.
- Auth, users and owners are not designed in. The `/api` layer and the Core tables leave room to add them with Supabase later.

Folders:

```
backend/app/        main.py, config.py, db.py, tables.py, errors.py, meta.py, seed/,
                    and one folder for each business area: organizations/, contacts/,
                    deals/, activities/, dashboard/ (each with router.py, schemas.py, service.py)
backend/tests/      pytest
frontend/src/       api/, components/, lib/, styles/,
                    and features/ with one folder for each business area
e2e/                Playwright Test, helpers, fixtures
data/               the database and its backup (ignored by git)
```

- Each business area is one folder on each side. Adding an area later, such as invoices, means adding a folder to the backend and one to the frontend, plus a router line, a route and a rail item.
- Backend services are plain functions that take a database connection. There are no base classes, repository classes or event systems. Dependencies run one way: organizations and the dashboard, then deals, then contacts, then activities.
- Code that needs no database, such as the stage list and `is_late`, sits in its own file so it is tested on its own.
- On the frontend, `components/` and `lib/` hold what has no business knowledge and never import from `features/`.
- `docs/plan.md` section 1.6 (calls 16 and 17) has the detail.

### 2.2 Data model

SQLAlchemy Core tables, foreign keys switched on for every connection. Deletes are written out in one transaction, children first, instead of relying on `ON DELETE CASCADE`, so the rules in 1.3 are in code and tested.

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `organization_id`, `name`, `job_title`, `email`, `phone`, `status`, `created_at`, `updated_at` |
| `deals` | `id`, `organization_id`, `contact_id`, `name`, `stage`, `value`, `probability`, `close_date`, `position`, `created_at`, `updated_at` |
| `activities` | `id`, `kind`, `contact_id`, `deal_id`, `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `from_stage`, `to_stage`, `created_at` |

- Stages are stored as `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`. Statuses as `lead`, `qualified`, `customer`. Kinds as `note`, `call`, `email`, `stage_move`, `became_customer`. Check constraints enforce all three, plus probability 0 to 100 and value 0 or more.
- `activities` has a check that exactly one of `contact_id` and `deal_id` is set. A `stage_move` has `deal_id` plus `from_stage` and `to_stage`. A `became_customer` has `contact_id`, and its text names the deal that was won.
- `position` orders deals within a stage, from 0.
- `occurred_at` and `created_at` are UTC timestamps, shown in local time. `close_date` and `follow_up_date` are plain dates.
- Indexes: `deals(stage, position)`, `activities(contact_id, occurred_at)`, `activities(deal_id, occurred_at)`, `activities(follow_up_date)`.
- Value is stored as whole dollars. Expected revenue is summed as value times probability, divided by 100 and rounded once.
- The database path comes from `ACCOUNTABLE_DB`, defaulting to `data/accountable.db`.

### 2.3 API

JSON under `/api`. Lists return everything, with no paging, and include the names the tables show.

| Method and path | What it does |
|---|---|
| `GET /api/meta` | `{ today, stages: [{ key, name, usual_probability, open }] }`. The browser uses `today` for late and overdue |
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
| `POST /api/deals/{id}/move` | Body `{ stage, index }`. Moves and reorders, and returns the deal and its side effects |
| `POST /api/contacts/{id}/activities`, `POST /api/deals/{id}/activities` | Log an activity |
| `PATCH/DELETE /api/activities/{id}` | Edit, delete. Refused for system entries |
| `GET /api/dashboard?months=3\|6\|12` | Every dashboard figure, worked out on the server |
| `POST /api/test/reset` | Reload the sample data. Exists only when `ACCOUNTABLE_TEST_MODE=1` |

- Errors: `422` for field problems, in FastAPI's standard shape; `409` for a broken rule, with `{ detail, deals? }`; `404` for a missing record.
- On `PATCH`, a value that is sent is saved as sent, and a value that is left out follows RUL-6. The edit form sends everything. Drag-and-drop sends only the stage and position.
- `move` removes the deal from its column, inserts it at `index` in the target column (clamped to the column's length), then renumbers both columns from 0 in one transaction. It returns `{ deal, close_date_set, contact_made_customer }` for the toast.
- `ACCOUNTABLE_TODAY=YYYY-MM-DD` fixes today's date, but only when `ACCOUNTABLE_TEST_MODE=1`.

### 2.4 How the rules are done

- **One function changes a stage.** `change_stage()` in `deals/service.py` does RUL-6 and is used by `move`, by `PATCH` and by `POST` when a deal is created at Won or Lost. Nothing else writes to the `stage` column.
- **Delete impact** counts come from the same code that does the delete, so the dialog's numbers match what is removed. Deleting an organization removes activities, then deals, then contacts, then the organization.
- **Furthest stage reached** for the funnel: for each deal, the highest rank among its current stage and every `from_stage` and `to_stage` in its stage moves, leaving out Lost. A deal with none counts at New. Then the funnel sums value for deals at or past each stage.
- **Month buckets** come from `close_date` for Won deals. Every month in the window appears, with zero when empty.
- **Follow-ups** are activities with a follow-up date and not done. Overdue means before today.
- **Seeding** runs in one transaction. It deletes every row, then inserts, so it also works while the app is running. It uses fixed random seeds, builds dates from today, and builds stage moves backwards from each deal's final stage so history and stage agree.

### 2.5 Frontend

- **Libraries** (the table, chart and drag-and-drop libraries were checked on npm and list React 19 as supported; check the rest when installing):
  - React Router for pages: `/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`.
  - TanStack Query for data. After any change it refreshes all queries, which is simple and right at this size. The pipeline also updates its cache at once on a drop, and rolls back on failure. `/api/meta` is fetched again when the browser tab regains focus, so late and overdue stay right when the app is left open overnight.
  - TanStack Table for the tables. It has no styling of its own, so the tables follow the brand fully. Version 9 is a new major, so follow its current docs and not v8 examples.
  - `@hello-pangea/dnd` for the pipeline. It supports dropping at any position in a column and moving with the keyboard out of the box, which `@dnd-kit` would need custom code for.
  - Recharts for the line chart and the bar chart. The pipeline-by-stage bar and the funnel are plain HTML and CSS bars, which is simpler and matches the design exactly. The small line in the Won tile is a tiny inline SVG.
  - React Hook Form with Zod for forms. The server stays the authority.
  - Radix UI for dialogs, tooltips, toasts and menus. Lucide for icons.
  - Tailwind CSS, with the brand set up once as theme values (2.6).
  - Fontsource packages for Instrument Sans, Instrument Serif and JetBrains Mono.
- **Shared pieces** (in `components/`, with no business knowledge): `DataTable`, `Panel`, `FigureTile`, `SegmentedControl`, `Chip`, `Money`, `PageHeader`, `FormDialog`, `ConfirmDelete`, `EmptyState`, `Toast`. The pieces that know about a business area live in its folder in `features/`: `StageChip` and `LateChip` in deals, `StatusChip` in contacts, and `Timeline` in activities. Each area's folder also holds its data hooks, its form schema, its pages and its form.
- **Formatting** lives in `lib/format.ts`, with tests:
  - `Money` uses `Intl.NumberFormat` in en-US with the currency shown as its code, so `USD 48,000`.
  - Dates read `15 Jun 2026`, never `06/15/26`.
  - Times use the 24-hour clock.
- **Select fields** (organization, contact, stage) are native selects styled to the brand. They are reliable, accessible and simple to test. The contact select lists only the chosen organization's contacts, and stays off until an organization is chosen.
- **Deal form behavior:** changing the stage fills in probability, and close date for Won and Lost. Changing the organization clears the contact. An organization with no contacts shows `This organization has no contacts yet. Add a contact first.` with a link.

### 2.6 Visual design

Follows the `brand` skill, which takes priority over any other design guidance. Light mode only, but colors are named by role so a dark mode can be added later.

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

**Colors made for this spec**, each checked for contrast:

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

**Stage and status colors**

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

**Type.** Instrument Sans for headings and body. JetBrains Mono for money, counts, percentages and ids, with tabular figures. Dates are in Instrument Sans. Instrument Serif appears once per page, in the line under the page title (the date on the dashboard, a short description elsewhere), in empty-state headings and in the sidebar's A.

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
- Secondary: Marigold fill, Midnight text. Used for Log activity.
- Quiet: Page grey fill, Midnight text. Used for Edit and Cancel.
- Danger: Raspberry fill `#CC456A`, white text. Used on delete confirmations.
- Height is 40 px with 12 px corners. Icon buttons are 32 px with a tooltip and an accessible name. The focus ring is 2 px Cerulean with a 2 px offset.
- The month selector is a segmented control: a Midnight bar with 14 px corners, options in Sea Mist, and the chosen option white with Midnight text.

**Layout.** A white rounded rail floats on the page background at the left. It is 88 px wide with 20 px corners, 16 px in from the edges, and stays in view when the page scrolls. At the top is the Midnight tile with the italic A. Under it are the five sections, each an icon over a 12 px label: Dashboard, Orgs, Contacts, Deals, Pipeline. The current section has a solid Sea Green fill and a bold label. Content sits to the right with 32 px padding. On the dashboard it is centred with a maximum width of 1440 px. On the pipeline it uses the full width.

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
- Revenue line: Cerulean, 4 px, round points with a white ring, and a flat Cerulean tint under the line. The value is shown on hover and focus, and printed beside each point when six months or fewer are shown. With 12 months only the highest month and the latest are printed. Labels are placed above, below or to the side of a point so they never sit on the line.
- Deals bar: Sea Green bars up to 40 px wide with rounded tops, count printed above each bar in JetBrains Mono. With 12 months the month labels shrink to one letter, and the tooltip gives the full month.
- Pipeline by stage: one bar, 88 px high, split into rounded segments with 4 px between them. Each segment is the stage's tint, filled from the left with the stage's color as far as its expected share. Stage name and percentage sit under each segment, in Midnight. Below the bar is a four-column table (Stage, Deals, Value, Expected), 54 px rows, with a color square beside each stage name.
- Funnel: five stacked rows. Each has the stage name with a color square at the left, the value, deal count and carried-on percentage at the right, and under them a 22 px bar in the stage's color whose width is the value's share of the first stage's. The text is outside the bar, in Midnight. A line under it reads `Lost: USD 96,000 across 6 deals`, on a Raspberry tint.
- Gridlines are Sea Mist and horizontal only. Axis text is muted, 12 px. Money axes show compact numbers with `USD` in the title. Month labels are short (`Jun`) with the year added at January and in tooltips.
- A chart with no data shows a one-line message in its panel.
- Follow-ups and recent activity are lists inside their panels, with 7 px between rows, and scroll after about 600 px. A follow-up is a Page-grey row with a round Done checkbox at the left and the due chip at the right. Recent activity is a timeline: a round icon for each entry, joined by a thin Sea Mist line. Notes, calls and emails use a Midnight tint, stage moves a Cerulean tint and `became_customer` a Sea Green fill.

**Pipeline**

```
Pipeline                          [ Open value USD 640,000 ] [ Expected USD 221,400 ] [ + Add deal ]
22 open deals, USD 640,000 in play   (Instrument Serif)

[ New       6  + ] [ Qualified 6  + ] [ Proposal 5  + ] [ Negotiation 5  + ] [ Won 20  + ] [ Lost 6  + ]
[ USD 52,000     ] [ ...                                                                            ]
[ Expected USD 2,600 ]
  [ card ]  [ card ] ...
```

- The board fills the height of the window. The six columns are white with 20 px corners and share the width, each at least 232 px wide. All six fit on a 1920 px screen. On a narrower screen the board scrolls sideways, and at 1280 px about four and a half show. Each column scrolls up and down on its own, with its header fixed.
- A column header is filled with the stage's color (the table above). It holds the stage name in 17 px semibold, a count pill, the plus button, the total in mono 20 px, and under it `Expected USD 7,045`, or `Won to date` or `Lost to date`.
- A card is Page grey with 14 px corners. It shows the name in semibold (two lines at most), then `Organization · Contact` in muted text on one line, then value in mono beside the probability, then the close date with a small calendar icon. The probability is a number with a ring beside it, filled in Midnight as far as the percentage. A late card has its date in alert text, semibold, and a Late chip. On hover a card turns white and lifts a little.
- The two figures at the top are small tiles: Open value on Sea Green and Expected revenue on Marigold, then the primary Add deal button.
- While dragging, the card follows the pointer, tilted 2 degrees and lifted with a stronger shadow. The place it will land shows as a Sea Green gap, and the column under it turns Sea Green tint. After a drop the card flashes Sea Green tint for a moment. A toast confirms moves that set a close date or make a customer (PIP-8).

**Tables and pages**

The mockup covers the dashboard and the pipeline only. The tables, record pages, forms and dialogs follow the same colors, corners and type, with these details.
- A table sits in one white panel. Header row is sticky. Rows are 52 px high, with a Sea Mist 1 px divider between rows and a Page-grey hover.
- Names are links in Midnight, bold, with an underline on hover. Money and counts are right-aligned in mono.
- Dialogs are 520 px wide, with a Midnight backdrop at 40 percent. Cancel is on the left of the footer buttons and Save is on the right.
- Toasts are Midnight with Sea Mist text and 12 px corners, bottom right, gone after 4 seconds. Errors stay until closed.
- Loading shows soft grey blocks where content will be. The page title shows `Name · Accountable`.

### 2.7 Wording

Plain business English, in sentence case, short, with no exclamation marks and no jargon.

| Where | Text |
|---|---|
| Add buttons | Add organization, Add contact, Add deal, Log activity |
| Form buttons | Save, Cancel |
| Toasts | Organization added. Deal saved. Activity deleted. |
| Delete title | Delete Harbour Logistics? |
| Delete, organization | 3 contacts, 2 deals and 11 activities will also be deleted. This can't be undone. |
| Delete, plain | This can't be undone. |
| Delete, blocked contact | Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first. |
| Blocked organization change | Sam Lee is the main contact on 2 deals. Change the main contact on those deals first. |
| Empty table | No organizations yet. Add your first one to start tracking who you work with. |
| Search found nothing | Nothing matches "harbor". Clear search |
| Empty timeline | Nothing logged yet. Log a note, call or email. |
| Empty follow-ups | No follow-ups due. |
| Dashboard tile captions | 22 open deals. Value times chance of close. 9 deals. |
| Overdue and due follow-ups | 9 days overdue. Tomorrow. Tue 22 Dec. |
| Pipeline page | 22 open deals, USD 640,000 in play. Expected USD 7,045. Won to date. Lost to date. |
| Stage move | Moved from Proposal to Negotiation |
| Customer entry | Became a customer when Fleet tracking was won |
| Validation | Enter a name. Choose an organization. Enter a valid email address. Enter a value of 0 or more. Choose a time that isn't in the future. |
| Server unreachable | Can't reach the Accountable server. Check that it is running, then reload. |
| Page not found | Page not found. Go to the dashboard. |

Counts use the right singular or plural: `1 contact`, `2 contacts`.

### 2.8 Testing

All three layers from `docs/TECH_STACK.md`, each using its own database, with the date fixed by `ACCOUNTABLE_TODAY`. The end-to-end tests start the app themselves on ports of their own, so a running `npm run dev` doesn't get in the way.

- **pytest** (backend, through FastAPI's test client):
  - RUL-6 in every path: drag, edit, and creating at Won or Lost.
  - Probability and close date kept when supplied.
  - `move` ordering, including within one column and into an empty column.
  - Every delete rule, with counts, and the blocked contact.
  - The organization-change block.
  - Funnel furthest-stage logic, including a lost deal and a deal with no history.
  - Month buckets, with zero months and month edges for 3, 6 and 12.
  - Follow-up lists.
  - Seed rules (SEED-1 to SEED-8) and that reseeding twice gives the same data.
- **Vitest** (frontend): money and date formatting, late and overdue checks, pipeline totals, the reorder helper, search and sort helpers, form checks.
- **Playwright Test** (`e2e/`), with Chrome, one worker, a reset before each test. A shared fixture fails any test that logs a console error. The drag helper moves the mouse in steps and falls back to keyboard dragging.
  1. Start on the dashboard and see all four figures and the five charts.
  2. Add, search, sort, edit and delete in each of the three tables, and see each change after a reload.
  3. Filter contacts by status.
  4. Delete an organization and see the counts. Try to delete the contact who is a main contact.
  5. Pipeline: drag to Won, see totals change, reload and see it kept. Reorder inside a column. Add a deal in a column.
  6. Log an activity with a follow-up, see it in the timeline and the dashboard, mark it done and see it leave.
  7. Change the month selector and see the charts follow. Win a deal and see the dashboard figures change.
  8. Run the seed command and see the sample data return.
- **Look at it by eye** (success criterion 8): after the tests pass, someone uses the app in a real browser as a salesperson would, at 1280 by 720 and 1440 by 900, and checks every section, every action, the console, and each screen against the brand. This is part of done.

### 2.9 Suggested build order

The dashboard's visuals are the last thing to compromise, so they get built before the end and not left to it.

1. Scaffold: the root scripts, `data/`, the schema, the seed, `/api/meta`, the app shell and the brand theme.
2. Organizations, start to finish. This builds the shared table, dialog, delete and toast pieces.
3. Contacts, then Deals, with `change_stage()` and the select fields.
4. Activities, timelines and the system entries.
5. Dashboard, with all charts and figures.
6. Pipeline, with drag-and-drop.
7. The full pass by eye, polish, and an update to `docs/STATUS.md`.

Each step ends with its tests passing.

### 2.10 Where each success criterion is covered

| Criterion | Where |
|---|---|
| 1. Start with one command, land on the dashboard with data | RUN-1, RUN-2, SEED |
| 2. Add, search, sort, edit, delete, persist, reset | 1.4, RUN-3, RUN-4, RUL-1 to RUL-4 |
| 3. Status filter, linked records on each page | TBL-7, 1.5 |
| 4. Pipeline drag, probability, close date, order, totals, late | 1.6, RUL-6, RUL-8 |
| 5. Timelines, stage entries, contact timeline, customer on Won, follow-ups | 1.5, RUL-5, RUL-6, DSH-6 |
| 6. Dashboard matches the data and the selector | 1.7, RUL-10, RUL-11 |
| 7. Sharp, modern, on brand, stunning dashboard | 2.6, QUA |
| 8. Used end to end in a real browser | 2.8 |
