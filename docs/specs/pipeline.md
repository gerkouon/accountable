# Spec: Pipeline

The deals as cards on a board, one column per stage. Part of [the spec](../spec.md).

## Requirements (1.6)

- **PIP-1** One column per stage, in the order New, Qualified, Proposal, Negotiation, Won, Lost. Cards in a column keep their saved order. A new deal, and a deal whose stage is changed in the edit form, goes to the top of its column.
- **PIP-2** A card shows the deal name, organization and main contact, value, probability (as a number with a small ring beside it), and close date (or `No close date`) with a Late chip when it applies. Clicking it, or pressing Enter on it, opens the deal.
- **PIP-3** Dragging a card to another column changes the deal's stage under RUL-6. Dropping it at any position in a column puts it there, and it stays after a refresh. While a card is dragged, a gap shows where it will land and the column under it turns Sea Green tint. Escape cancels the drag.
- **PIP-4** Cards can also be moved with the keyboard (space to pick up, arrow keys to move, space to drop).
- **PIP-5** Each column header shows the stage, the number of deals and their total value. Open columns also show expected revenue, and Won and Lost read `Won to date` or `Lost to date`. The top of the page shows two figures, the open value and the expected revenue of all open deals. All figures change as soon as a card is dropped.
- **PIP-6** Each column has a plus button in its header, and the top of the page has an Add deal button. The column button opens the deal form with that stage already chosen. The top button opens it at New.
- **PIP-7** If saving a move fails, the card goes back and a message says the move did not go through.
- **PIP-8** After a move that sets a close date or makes a customer, a toast says so, such as `Moved to Won. Close date set to 15 Jun 2026. Sam Lee is now a customer.`

## API (2.3)

| Method and path | What it does |
|---|---|
| `POST /api/deals/{id}/move` | Body `{ stage, index }`. Returns `{ deal, stage_changed, close_date_set, became_customer, contact_name }` |

## How the rules are done (2.4)

- **`move`** takes the deal out of its column, inserts it at `index` in the target column (clamped to the column's length), and numbers both columns from 0, in one transaction.

## Frontend (2.5)

- **Pipeline moves** change the board at once and are sent one at a time, in the order of the drops.

## Visual design (2.6)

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

**Pipeline**

```
Pipeline                          [ Open value USD 640,000 ] [ Expected revenue USD 221,400 ] [ + Add deal ]
22 open deals, USD 640,000 in play   (Instrument Serif)

[ New       6  + ] [ Qualified 6  + ] [ Proposal 5  + ] [ Negotiation 5  + ] [ Won 20  + ] [ Lost 6  + ]
[ USD 52,000     ] [ ...                                                                            ]
[ Expected USD 2,600 ]
  [ card ]  [ card ] ...
```

- The board fills the height of the window under the top bar. The six columns are white with 20 px corners and share the width, each at least 232 px wide. All six fit on a 1920 px screen. On a narrower screen the window scrolls sideways, and at 1280 px about four and a half show. The title and figures scroll with it, and the rail and the top bar stay. Each column scrolls up and down on its own, with its header fixed.
- A column header is filled with the stage's color (the table above). It holds the stage name in 17 px semibold, a count pill, the plus button, the total in mono 20 px, and under it `Expected USD 7,045`, or `Won to date` or `Lost to date`.
- A card is Page grey with 14 px corners. It shows the name in semibold (two lines at most), then `Organization · Contact` in muted text on one line, then value in mono beside the probability, then the close date with a small calendar icon. The probability is a number with a ring beside it, filled in Midnight as far as the percentage. A late card has its date in alert text, semibold, and a 20 px Late chip at the right. On hover a card turns white and lifts a little.
- The two figures at the top are small tiles: Open value on Sea Green and Expected revenue on Marigold, then the primary Add deal button.
- While dragging, the card follows the pointer, tilted 2 degrees and lifted with a stronger shadow. The place it will land shows as a Sea Green gap, and the column under it turns Sea Green tint. After a drop the card flashes Sea Green tint for a moment.

## Wording (2.7)

| Where | Text |
|---|---|
| Pipeline page | 22 open deals, USD 640,000 in play. Expected USD 7,045. Won to date. Lost to date. |
| Failed move | The move did not go through. The card is back where it was. |
