# Spec: Organizations

The companies we do business with. Part of [the spec](../spec.md).

## Record (1.2)

| Record | Field | Rules |
|---|---|---|
| Organization | name* | 1 to 120 characters |
| | website | Optional. A web address. A bare domain such as `example.com` is accepted and links to `https://example.com`. A port, path, query or `#` part is accepted, and so are letters of any alphabet |
| | industry | Optional, up to 60 characters. The form suggests industries already in use |
| | notes | Optional, up to 5,000 characters |

## Rules (1.3)

- **RUL-1** Deleting an organization deletes its contacts, its deals and all their activities and system entries, in one step. The dialog gives the counts first.

## Organization page (1.5)

- **DET-1** Organization page: details and notes, a Contacts list and a Deals list, each with a button to add one for this organization.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET/POST /api/organizations` | List, with counts of contacts and open deals. Create |
| `GET/PATCH/DELETE /api/organizations/{id}` | One with its contacts and deals. Edit. Delete with all it owns |
| `GET /api/organizations/{id}/delete-impact` | `{ contacts, deals, activities }` for the confirmation |

## Wording (2.7)

| Where | Text |
|---|---|
| Delete, organization | 3 contacts, 2 deals and 11 activities will also be deleted. This can't be undone. |
