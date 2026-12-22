# Spec: Activities and timelines

Notes, calls, emails, follow-ups, system entries and the timelines that show them. Part of [the spec](../spec.md).

## Records (1.2)

| Record | Field | Rules |
|---|---|---|
| Activity | type* | note, call or email |
| | about* | Exactly one contact or one deal, set when it is logged and not changed afterwards |
| | description* | 1 to 2,000 characters |
| | when* | Date and time it happened, in the team time zone. Starts as now. Can't be in the future, because future work is what the follow-up date is for |
| | follow-up date | Optional date. Can be in the past, which makes the follow-up overdue |
| | done | Only for activities with a follow-up date. Clearing the follow-up date clears done |
| System entry | kind | `stage_move` (on a deal) or `became_customer` (on a contact). Created by the app, read-only. Shown in timelines and recent activity beside the activities |

## Rules (1.3)

- **RUL-4** Deleting an activity removes only that activity. System entries can't be edited or deleted by hand.
- **RUL-5** A contact's timeline shows entries on the contact, plus the activities and stage moves of every deal where they are the main contact. Newest first.

## Logging, timelines and follow-ups (1.5)

- **DET-5** Contact and deal pages have a Log activity button. It opens a dialog with type (starting at Note), description, when and an optional follow-up date.
- **DET-6** Timelines show newest first. Each entry shows an icon for its kind, the text, when it happened, who added it, and a follow-up line when there is one. Entries that came from a deal, seen on a contact's page, name the deal and link to it.
- **DET-7** Activities can be edited and deleted from any timeline that shows them, by anyone. System entries show no edit or delete.
- **DET-8** A follow-up shows a Done checkbox on the timeline entry and on the dashboard. Ticking it shows at once and removes it from the dashboard list. If the save fails, the tick is taken back and a message says so.

## API (2.3)

| Method and path | What it does |
|---|---|
| `POST /api/contacts/{id}/activities`, `POST /api/deals/{id}/activities` | Log an activity. The type is sent as `kind`. Unknown fields are refused |
| `PATCH/DELETE /api/activities/{id}` | Edit, delete. Refused for system entries |

## How the rules are done (2.4)

- **Follow-ups** are activities with a follow-up date and not done. Overdue means before today.

## Activity form (2.5)

- **Activity form:** When starts at the server's time, not this computer's, and reads in the team time zone.

## Wording (2.7)

| Where | Text |
|---|---|
| Empty timeline | Nothing logged yet. Log a note, call or email. |
| Stage move | Moved from Proposal to Negotiation |
| Customer entry | Became a customer when Fleet tracking was won |
| System entry change refused | Entries the app wrote can't be edited or deleted. |
