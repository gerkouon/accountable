# Spec: Dashboard

The landing page: how sales are going at a glance. Part of [the spec](../spec.md).

## Requirements (1.7)

- **DSH-1** A selector for 3, 6 or 12 months, starting at 6 each time the dashboard opens. The window is the last N calendar months, including the current month so far.
- **DSH-2** Four figures at the top:
  - open pipeline value and number of open deals;
  - expected revenue;
  - revenue won in the selected months, with the number of deals and a small line of the monthly revenue;
  - items needing attention: overdue follow-ups and late deals, each as a count.
- **DSH-3** Line chart: revenue won by month, with the total for the selected months written in the panel's header. Bar chart: deals won by month. Both follow the selector and show months with nothing as zero.
- **DSH-4** Open pipeline by stage: one bar split into the four open stages, each as wide as its share of the open value, with the stage name and percentage beneath it. The solid part of each segment is the expected revenue. Under the bar, a small table lists each stage with its deals, value and expected revenue.
- **DSH-5** Sales funnel: one horizontal bar for each of New, Qualified, Proposal, Negotiation and Won, as long as the value that reached it. A deal reaches a stage if it is there now or its stage moves show it has been there or further. The funnel covers all deals, whatever the month selector says. A deal lost at Proposal counts as far as Proposal, and a deal created straight into Lost counts at New. Each row shows the stage, the value, the number of deals and, from Qualified on, the percentage of the stage before's value that carried on (this stage's value divided by the previous stage's, rounded to a whole percent). A line under it gives the Lost total.
- **DSH-6** Follow-ups that aren't done, whoever added them: overdue ones first (oldest first), then those due today and in the next 14 days (soonest first). Each shows what it is about, who and which organization it concerns, who added it, its due date and a Done checkbox. Overdue ones carry a chip that reads `9 days overdue`. The others show their due day, such as `Today`, `Tomorrow` or `Tue 22 Dec`.
- **DSH-7** Recent activity: the latest 10 entries of any kind, newest first, drawn as a timeline with an icon for each kind. Each shows who added it and links to its contact or deal.
- **DSH-8** The figures cover the whole team and always match the data. A change made by anyone shows on the dashboard the next time it is opened or its tab regains focus, with no manual refresh.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET /api/dashboard?months=3\|6\|12` | Every dashboard figure. Defaults to 6, and any other number is refused |

## How the figures are done (2.4)

- **Funnel:** for each deal, the highest rank among its current stage and every `from_stage` and `to_stage` in its stage moves, leaving out Lost. A deal with none counts at New.
- **Month buckets** come from `close_date` for Won deals. Every month in the window appears, with zero when empty.

## Visual design (2.6)

```
Dashboard                                          [ 3 months | 6 months | 12 months ]
Monday 15 June 2026   (Instrument Serif)

[ Open pipeline    ] [ Expected revenue ] [ Won, last 6 months ] [ Needs attention    ]
  Sea Green tile       Marigold tile        Coral tile             White tile
  USD 640,000          USD 221,400          USD 412,500            5  overdue follow-ups
  22 open deals        Value times chance   9 deals                3  late deals
                       of close             (small line)

[ Revenue won by month (line), USD 412,500 in 6 months   ] [ Deals won by month (bars) ]
[ Open pipeline by stage ] [ Sales funnel                                              ]
[ Follow-ups                          ] [ Recent activity                              ]
```

A 12-column grid with 20 px gaps. The four tiles are equal. The three rows below are 8 + 4, 5 + 7 and 6 + 6 columns. Each tile has its title and a round icon at the top, the figure at the bottom, and a one-line caption. The first three tiles are solid Sea Green, Marigold and Coral with Midnight text. The fourth is white, with a Raspberry dot beside each count.

**Charts**
- Revenue line: Cerulean, 4 px, round points with a white ring, each in the middle of its month, and a flat Cerulean tint under the line. The value is shown on hover and focus, and printed beside each point when six months or fewer are shown. With 12 months only the highest month and the latest are printed. Labels are placed above, below or to the side of a point so they never sit on the line.
- Deals bar: Sea Green bars up to 40 px wide with rounded tops, count printed above each bar in JetBrains Mono. With 12 months the month labels shrink to one letter, and the tooltip gives the full month.
- Pipeline by stage: one bar, 88 px high, split into rounded segments with 4 px between them. Each segment is the stage's tint, filled from the left with the stage's color as far as its expected share. Stage name and percentage sit under each segment, in Midnight. Below the bar is a four-column table (Stage, Deals, Value, Expected), 54 px rows, with a color square beside each stage name.
- Funnel: five stacked rows. Each has the stage name with a color square at the left, the value, deal count and carried-on percentage at the right, and under them a 22 px bar in the stage's color whose width is the value's share of the first stage's. The text is outside the bar, in Midnight. A line under it reads `Lost: USD 96,000 across 6 deals`, on a Raspberry tint.
- Gridlines are Sea Mist and horizontal only. Axis text is muted, 12 px. Month labels are short (`Jun`) with the year added at January, and tooltips give the month in full, with `so far` for the current one.
- A chart with no data shows a one-line message in its panel.
- Follow-ups and recent activity are lists inside their panels, with 7 px between follow-up rows, and scroll after about 600 px. A follow-up is a Page-grey row with a round Done checkbox at the left and the due chip at the right. Recent activity is a timeline: a round icon for each entry, joined by a thin Sea Mist line. Notes, calls and emails use a Midnight tint, stage moves a Cerulean tint and `became_customer` a Sea Green fill. Its times read `Today, 09:12`, `Yesterday, 16:40` or `18 Dec, 11:05`.

## Wording (2.7)

| Where | Text |
|---|---|
| Empty dashboard panels | No follow-ups due. Nothing logged yet. No open deals. No deals were won in these months. |
| Dashboard tile captions | 22 open deals. Value times chance of close. 9 deals. |
| Overdue and due follow-ups | 9 days overdue. Today. Tomorrow. Tue 22 Dec. |
