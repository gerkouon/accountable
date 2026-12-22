# Spec: Search

The search box in the top bar, which finds any organization, contact or deal. Part of [the spec](../spec.md).

## Requirements (1.12)

- **SRCH-1** Every signed-in page has a search box in the top bar. It finds organizations, contacts and deals by their names.
- **SRCH-2** Search ignores case. Each word typed must match somewhere in the name, so part of a name is enough: `harb log` finds Harbour Logistics. The results are the same on SQLite and Postgres, for letters of any alphabet.
- **SRCH-3** Results show as you type, in a list under the box, grouped as Organizations, Contacts and Deals. Each group is in name order and shows up to 5, then how many more there are. Contacts and deals show their organization. A group with nothing in it is left out.
- **SRCH-4** Clicking a result, or choosing it with the arrow keys and Enter, opens the record's page and empties the box. Escape closes the list.
- **SRCH-5** While the results are loading, when nothing matches and when the search fails, the list says so.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET /api/search?q=` | `{ organizations, contacts, deals }`, each `{ total, items }` with up to 5 items. An item has `id` and `name`, and contacts and deals also `organization_name`. A blank `q` finds nothing |

## How the rules are done (2.4)

- **Matching** happens in the backend's Python code, comparing case-folded text, because SQLite and Postgres don't ignore case in the same way. With a few hundred records it can read all the names each time.

## Frontend (2.5)

- The box waits for a short pause in typing before it asks, and only shows the answer for what is in the box now. It works as a combobox, so screen readers announce the results.

## Visual design (2.6)

- **Box:** 400 px wide and 40 px high, with the input outline, 10 px corners and a magnifier icon.
- **Results:** as wide as the box, with 14 px corners and the panel's shadow, no outline. Group names are in the caption style. The chosen row is Page grey.

## Wording (2.7)

| Where | Text |
|---|---|
| Search box | Search organizations, contacts and deals |
| Result groups | Organizations. Contacts. Deals. |
| More results | 3 more. Type more to narrow it down. |
| Loading and nothing found | Searching. Nothing matches "harbor". |
| Search failed | Search isn't working. Try again. |
| How many were found, read out by screen readers and not shown | 12 results. 1 result. |
