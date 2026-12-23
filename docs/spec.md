# Spec: Accountable

What the whole product does and how it is built, as it stands today. This page is the summary. The detail is in one file per area in `docs/specs/`. When a change alters either, this page and the area files it affects change with it.

Also read `docs/TECH_STACK.md` (the stack) and the `brand` skill (fonts, colors, tone). `docs/mockups/2-bold.html` is the visual reference for the dashboard and the pipeline. Open it in a browser. A screenshot of each screen sits beside it, and the pipeline's drag and drop works in it. The other two mockups were not chosen. The mockups show light mode only, so dark mode follows section 2.6. They don't show the top bar, the sign-in screen or the Copilot, which follow sections 2.6, `sign-in.md` and `copilot.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next. The team can't share one set of records, and there's no quick way to find one.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for a small team, who share one Accountable on the web. Everyone signs in and works on the same organizations, contacts and deals, and each record shows who added it. It should feel sharp, modern and professional, and be a pleasure to use. The dashboard should be visually stunning. It has a light mode and a dark mode.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance.
- **Organizations**: the companies we do business with, each with its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers. A lead is a contact with the lead status, so there is no separate list of leads.
- **Deals**: the potential sales, with each one's stage, value and close date.
- **Pipeline**: the deals as cards on a board, one column per stage.

A top bar on every page has a search box that finds any organization, contact or deal, a button that opens the Copilot, and a menu under your initials for the theme and signing out.

The Copilot is a panel beside any page. You ask a question or ask for a change in plain English. It looks things up and makes changes through the app's own API, as you, shows each tool it uses, and changes nothing until you confirm.

It does not have: roles or permissions; a sign-up page, a password reset, or signing in with Google or a magic link; a history of changes, beyond who added a record and who last changed it; live updates while a page is open; a warning when two people edit the same record, where the last save wins; a layout for phones; AI features beyond the Copilot; a Copilot that deletes, changes settings or keeps conversations after a reload; voice or attached files; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data, including moving an older local database to Supabase.

It is built for a small team and up to a few hundred records in total. It relies on three other services: Supabase, for sign-in and the database, Render, which runs it, and OpenRouter, which provides the Copilot's model. Without OpenRouter only the Copilot stops working. What the Copilot reads is sent to a free model, which may keep it or train on it.

## Every record

Required fields are marked with *. Text is trimmed before it is saved. Each organization, contact, deal and activity records who added it and who last changed it ([sign-in.md](specs/sign-in.md)).

## Index

| File | What is in it | IDs |
|---|---|---|
| [sign-in.md](specs/sign-in.md) | Signing in and out, people, who added what, the user menu | AUTH |
| [search.md](specs/search.md) | The search box in the top bar | SRCH |
| [copilot.md](specs/copilot.md) | The Copilot panel, its tools, confirming changes, limits | CPL |
| [organizations.md](specs/organizations.md) | Organization fields, delete rule, page, API, wording | RUL-1, DET-1 |
| [contacts.md](specs/contacts.md) | Contact fields, delete and move rules, page, API, wording | RUL-3, RUL-9, DET-2 |
| [deals.md](specs/deals.md) | Deal fields, stages, stage change and money rules, page, API, form | RUL-2, RUL-6 to 8, RUL-10, RUL-11, DET-3 |
| [pipeline.md](specs/pipeline.md) | The board: moving cards, columns, look and wording | PIP |
| [activities.md](specs/activities.md) | Activities, system entries, timelines and follow-ups | RUL-4, RUL-5, DET-5 to 8 |
| [dashboard.md](specs/dashboard.md) | Figures, charts, lists, layout and wording | DSH |
| [tables-and-pages.md](specs/tables-and-pages.md) | Search, sort and filter, the three tables, dialogs, shared wording | TBL, DET-4 |
| [design.md](specs/design.md) | Colors, type, layout, buttons, theme, quality | QUA, THM |
| [platform.md](specs/platform.md) | Running, settings, data model, shared API and frontend rules, deployment | RUN |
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
| 1.11 Sign-in and people | [sign-in](specs/sign-in.md) |
| 1.12 Search | [search](specs/search.md) |
| 1.13 Copilot | [copilot](specs/copilot.md) |
| 2.1 Architecture | [platform](specs/platform.md) |
| 2.2 Data model | [platform](specs/platform.md) |
| 2.3 API | [platform](specs/platform.md), [sign-in](specs/sign-in.md), [search](specs/search.md), [organizations](specs/organizations.md), [contacts](specs/contacts.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md), [copilot](specs/copilot.md) |
| 2.4 How the rules are done | [platform](specs/platform.md), [sign-in](specs/sign-in.md), [search](specs/search.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md), [sample-data](specs/sample-data.md), [copilot](specs/copilot.md) |
| 2.5 Frontend | [platform](specs/platform.md), [sign-in](specs/sign-in.md), [search](specs/search.md), [deals](specs/deals.md), [pipeline](specs/pipeline.md), [activities](specs/activities.md), [design](specs/design.md), [copilot](specs/copilot.md) |
| 2.6 Visual design | [design](specs/design.md), [sign-in](specs/sign-in.md), [search](specs/search.md), [dashboard](specs/dashboard.md), [pipeline](specs/pipeline.md), [tables-and-pages](specs/tables-and-pages.md), [copilot](specs/copilot.md) |
| 2.7 Wording | [design](specs/design.md), [sign-in](specs/sign-in.md), [search](specs/search.md), [tables-and-pages](specs/tables-and-pages.md), [organizations](specs/organizations.md), [contacts](specs/contacts.md), [activities](specs/activities.md), [dashboard](specs/dashboard.md), [pipeline](specs/pipeline.md), [copilot](specs/copilot.md) |
| 2.8 Testing | [testing](specs/testing.md) |
| 2.9 Deployment | [platform](specs/platform.md) |
