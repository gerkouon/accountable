# Spec: Contacts

The people we deal with, including leads and customers. Part of [the spec](../spec.md).

## Record (1.2)

| Record | Field | Rules |
|---|---|---|
| Contact | name* | 1 to 120 characters |
| | organization* | An existing organization |
| | job title | Optional, up to 80 characters |
| | email | Optional. Must look like an email address |
| | phone | Optional, up to 40 characters, any format |
| | status* | lead, qualified or customer. New contacts start as lead |

## Rules (1.3)

- **RUL-3** Deleting a contact deletes the activities and system entries on that contact. The dialog gives the count first. If the contact is the main contact of any deal, the delete is refused and the dialog names those deals.
- **RUL-9** A contact can't change organization while they are the main contact of a deal. A deal's main contact must always work at the deal's organization, so changing a deal's organization needs a main contact from the new one in the same edit.

## Contact page (1.5)

- **DET-2** Contact page: details, their organization, the deals where they are the main contact, and the timeline.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET/POST /api/contacts` | List, with organization name. Create |
| `GET/PATCH/DELETE /api/contacts/{id}` | One with its deals. Edit. Delete |
| `GET /api/contacts/{id}/timeline` | Entries per RUL-5, newest first |
| `GET /api/contacts/{id}/delete-impact` | `{ activities, blocking_deals: [{ id, name }] }` |

## Wording (2.7)

| Where | Text |
|---|---|
| Delete, blocked contact | Sam Lee is the main contact on 2 deals: Fleet tracking, Office fit-out. Change the main contact on those deals first. |
| Blocked organization change | Sam Lee is the main contact on 2 deals. Change the main contact on those deals first. |
