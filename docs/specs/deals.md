# Spec: Deals

The potential sales, with each one's stage, value and close date. Part of [the spec](../spec.md).

## Record (1.2)

| Record | Field | Rules |
|---|---|---|
| Deal | name* | 1 to 140 characters |
| | organization* | An existing organization |
| | main contact* | A contact of that organization |
| | stage* | New, Qualified, Proposal, Negotiation, Won or Lost. Starts as New |
| | value* | Whole US dollars, 0 to 1,000,000,000 |
| | probability* | Whole percent, 0 to 100. Starts at the stage's usual one |
| | close date | Optional while the deal is open: the date it is expected to close. Never blank at Won or Lost: the date it closed |

Usual probabilities by stage: New 5, Qualified 20, Proposal 40, Negotiation 70, Won 100, Lost 0.

The open stages are New, Qualified, Proposal and Negotiation.

## Rules (1.3)

- **RUL-2** Deleting a deal deletes its activities and stage moves. The dialog gives the count first. A `became_customer` entry stays on the contact, because it is still true.
- **RUL-6** When a deal's stage changes, from any screen, the app records `Moved from X to Y` on the deal, and then:
  - the probability becomes the new stage's usual one, unless a value was supplied with the change;
  - if the new stage is Won or Lost, the close date becomes today, unless a date was supplied with the change;
  - if the new stage is Won and the main contact is not yet a customer, the contact becomes a customer and a `became_customer` entry goes on the contact's timeline.

  A deal created straight into Won or Lost follows the same rules, and records `Moved from New to Won` (or Lost). A deal created at an open stage records no move. A blank close date on a Won or Lost deal becomes today, when it is created and when it is edited. Moving a card within its column is not a stage change, so a probability set by hand is kept.
- **RUL-7** None of RUL-6 is undone when a deal later leaves Won. The status can still be edited by hand.
- **RUL-8** A deal is **late** when it is open, has a close date, and that date is before today.
- **RUL-10** Open pipeline value is the sum of values of open deals. Expected revenue is the sum of value times probability over open deals, rounded to whole dollars once, after summing, with halves going up. A figure for one stage is rounded on its own, so the stage figures can differ from the total by a dollar.
- **RUL-11** Won deals and revenue are counted in the calendar month of the deal's close date.

## Deal page (1.5)

- **DET-3** Deal page: details, organization, main contact, stage, value, probability, close date with a Late chip when it applies, and the timeline.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET/POST /api/deals` | List, with organization and contact names. Create |
| `GET/PATCH/DELETE /api/deals/{id}` | One. Edit. Delete |
| `GET /api/deals/{id}/timeline` | Entries on the deal, newest first |
| `GET /api/deals/{id}/delete-impact` | `{ activities }` |

## How the rules are done (2.4)

- **One function changes a stage.** `change_stage()` in `deals/service.py` does RUL-6 and is used by `move`, by `PATCH` and by `POST`. Nothing else writes to the `stage` column.

## Deal form (2.5)

- **Deal form:** changing the stage fills in the usual probability and, for Won and Lost, today as the close date. The person can change both, and what the form shows is what gets saved. Changing the organization clears the contact. An organization with no contacts shows `This organization has no contacts yet. Add a contact first.` with a link.
