# Spec: Tables and record pages

What the Organizations, Contacts and Deals tables, record pages and forms share. Part of [the spec](../spec.md).

## Tables (1.4)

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

## Record pages (1.5)

- **DET-4** Each page has Edit and Delete. Deleting from a page returns to that section's table.

The deal lists on organization and contact pages mark late deals too. Each record page also shows the date the record was added and who added it (AUTH-9).

## Visual design (2.6)

The mockup covers the dashboard and the pipeline only. The other screens follow the same colors, corners and type, with these details.
- A table sits in one white panel. Header row is sticky. Rows are 52 px high, with a Sea Mist 1 px divider between rows and a Page-grey hover.
- Names are links in Midnight, bold, with an underline on hover. Money is in mono and right-aligned in the tables.
- A record page has its details in a panel on the left (4 columns) and its lists and timeline on the right (8 columns).
- Dialogs are 520 px wide, with a Midnight backdrop at 40 percent. The footer buttons are at the right, Cancel before Save.
- Toasts are Midnight with Sea Mist text and 12 px corners, bottom right, gone after 4 seconds. Errors stay until closed.
- Loading shows soft grey blocks where content will be. The page title shows `Name · Accountable`.

## Wording (2.7)

| Where | Text |
|---|---|
| Page subtitles | The companies we do business with. The people we talk to. The potential sales. |
| Add buttons | Add organization, Add contact, Add deal, Log activity |
| Form buttons | Save, Cancel |
| Toasts | Organization added. Deal saved. Activity logged. Activity deleted. |
| Delete title | Delete Harbour Logistics? Delete this activity? |
| Delete, contact or deal | 4 activities will also be deleted. This can't be undone. |
| Delete, nothing linked | This can't be undone. |
| Empty table | No organizations yet. Add your first one to start tracking who you work with. |
| Search found nothing | Nothing matches "harbor". Clear search |
| Filter found nothing | Nothing matches the current filter. Clear filter |
| Validation | Enter a name. Choose an organization. Choose a main contact. Enter a valid email address. Enter a valid web address. Enter a value of 0 or more. Enter a whole number of dollars. Enter a probability from 0 to 100. Enter a description. Choose a time that isn't in the future. Add a follow-up date before marking it done. |
| Server unreachable | Can't reach the Accountable server. Check your internet connection, then reload. |
| Page or record not found | Page not found. The address may be wrong, or the record may have been deleted. Go to the dashboard. |
