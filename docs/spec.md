# Spec: Accountable

What the whole product does and how it is built, as it stands today. This page is the summary. The detail is in one file per area in `docs/specs/`. When a change alters either, this page and the area files it affects change with it.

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

## Every record

Required fields are marked with *. Text is trimmed before it is saved.

## Index

| File | What is in it | IDs |
|---|---|---|
| [organizations.md](specs/organizations.md) | Organization fields, delete rule, page, API, wording | RUL-1, DET-1 |
| [contacts.md](specs/contacts.md) | Contact fields, delete and move rules, page, API, wording | RUL-3, RUL-9, DET-2 |
| [deals.md](specs/deals.md) | Deal fields, stages, stage change and money rules, page, API, form | RUL-2, RUL-6 to 8, RUL-10, RUL-11, DET-3 |
| [pipeline.md](specs/pipeline.md) | The board: moving cards, columns, look and wording | PIP |
| [activities.md](specs/activities.md) | Activities, system entries, timelines and follow-ups | RUL-4, RUL-5, DET-5 to 8 |
| [dashboard.md](specs/dashboard.md) | Figures, charts, lists, layout and wording | DSH |
| [tables-and-pages.md](specs/tables-and-pages.md) | Search, sort and filter, the three tables, dialogs, shared wording | TBL, DET-4 |
| [design.md](specs/design.md) | Colors, type, layout, buttons, dark mode, quality | QUA, THM |
| [platform.md](specs/platform.md) | Running, folders, data model, shared API and frontend rules | RUN |
| [sample-data.md](specs/sample-data.md) | What the sample data holds and how it is seeded | SEED |
| [testing.md](specs/testing.md) | Test layers, coverage, checks, hooks, agents, CI |  |

## Section numbers

Text and code refer to sections by number, such as `2.6`. Each area file keeps the number in its headings.

| Section | Where |
|---|---|
| 1.1 Running and data | [platform](specs/platform.md) |
| 1.2 Records | [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md), [activities](specs/activities.md) |
| 1.3 Rules | [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md), [activities](specs/activities.md) |
| 1.4 Tables | [tables-and-pages](specs/tables-and-pages.md) |
| 1.5 Record pages and activities | [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md), [activities](specs/activities.md), [tables-and-pages](specs/tables-and-pages.md) |
| 1.6 Pipeline | [pipeline](specs/pipeline.md) |
| 1.7 Dashboard | [dashboard](specs/dashboard.md) |
| 1.8 Sample data | [sample-data](specs/sample-data.md) |
| 1.9 Quality | [design](specs/design.md) |
| 1.10 Dark mode | [design](specs/design.md) |
| 2.1 Architecture | [platform](specs/platform.md) |
| 2.2 Data model | [platform](specs/platform.md) |
| 2.3 API | [platform](specs/platform.md), [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md) |
| 2.4 How the rules are done | [platform](specs/platform.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md), [sample-data](specs/sample-data.md) |
| 2.5 Frontend | [platform](specs/platform.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [design](specs/design.md) |
| 2.6 Visual design | [design](specs/design.md), [dashboard](specs/dashboard.md), [pipeline](specs/pipeline.md), [tables-and-pages](specs/tables-and-pages.md) |
| 2.7 Wording | [design](specs/design.md), [tables-and-pages](specs/tables-and-pages.md), [organizations](specs/organizations.md), [contacts](specs/contacts.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md), [pipeline](specs/pipeline.md) |
| 2.8 Testing | [testing](specs/testing.md) |
