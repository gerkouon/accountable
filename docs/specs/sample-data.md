# Spec: Sample data

The data the app starts with. Part of [the spec](../spec.md).

## Requirements (1.8)

The sample data suits a general small business selling to clients in many industries, with no single product theme, so every screen looks alive the first time it starts. A new database gets it, in Supabase too (RUN-2).

- **SEED-1** About 24 organizations in at least 10 industries, 48 contacts and 48 deals, with fictional names.
- **SEED-2** Contacts at every status: about 14 leads, 14 qualified and 20 customers. Every main contact of a Won deal is a customer, with a `became_customer` entry dated at the close date.
- **SEED-3** Deals at every stage: about 6 New, 6 Qualified, 5 Proposal, 5 Negotiation, 20 Won and 6 Lost.
  - Each of the last 12 months has at least one Won deal, and some months have two or three, with revenue that varies and trends up.
  - At least 4 open deals are late and the rest have close dates in the coming months.
  - Open columns are ordered by close date, soonest first. Won and Lost are newest first.
- **SEED-4** About 120 activities over the last 6 months, plus a full stage-move history for each deal that matches its current stage.
- **SEED-5** At least 8 follow-ups due in the next 14 days, 5 overdue, and some done.
- **SEED-6** All dates are set relative to the day of seeding, in the team time zone. No entry is in the future.
- **SEED-7** The data includes fixed examples for tests: an organization with 3 contacts, 2 deals and many activities; a contact who is the main contact of 2 deals; a late deal; an overdue follow-up.
- **SEED-8** The same seed always produces the same records, apart from the dates.
- **SEED-9** Sample records and entries show `Sample data` as who added them.

## Seeding (2.4)

- **Seeding** runs in one transaction. It deletes every row, then inserts, so `npm run seed` also works while the app is running. It uses a fixed random seed, builds dates from today, and builds stage moves backwards from each deal's final stage so history and stage agree.
