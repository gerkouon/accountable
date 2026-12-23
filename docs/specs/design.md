# Spec: Design

The look, the layout, the theme and quality, on every screen. Part of [the spec](../spec.md).

## Quality (1.9)

- **QUA-1** Designed for 1280 pixels wide and up, on a laptop or desktop. There is no phone layout.
- **QUA-2** Everything works with the keyboard, with a visible focus ring, labels on every field, menus that close with Escape, and dialogs that hold focus and give it back to the button that opened them.
- **QUA-3** In both light and dark mode, text meets 4.5:1 contrast, and form edges and chart marks meet 3:1 or are labeled. Color is never the only signal. Each dashboard chart also has its figures in a table for screen readers.
- **QUA-4** Animations are short, and under the reduced-motion setting they take no visible time.
- **QUA-5** No error appears in the browser console on any screen. The one exception is the browser's own line for a sign-in that Supabase refused.
- **QUA-6** A screen with no records, no search results, a loading state or a server error each has a plain message, never a blank page.

## Dark mode (1.10)

- **THM-1** The theme is Light, Dark or System. Light is the default. System follows the device's dark mode setting, and changes with it while the app is open. Light and Dark don't follow it.
- **THM-2** The theme is chosen in the menu under your initials. The change shows at once, without a reload, and the page stays as it was, with its address, search, sort and scroll position.
- **THM-3** The choice is remembered in this browser, so it survives a reload, a restart and signing out. It is not part of the data. A page opened in dark mode, the sign-in screen included, is dark from the start, with no flash of light.
- **THM-4** Everything follows the mode: every page, the sign-in screen, the top bar, menus and search results, the charts, dialogs, toasts, tooltips, the loading, empty, error and not-found states, and the browser's own selects, date fields and scrollbars. The bright fills keep their colors (2.6).

## Light and dark in code (2.5)

- **Light and dark:** every color is a token named by role, defined once in `styles/index.css` with a value for each mode. An attribute on the root element picks the mode, and `color-scheme` is set with it. Components and charts use the tokens, with no color values or dark overrides of their own. The choice (`light`, `dark` or `system`) is kept in `localStorage`, and a small script in `index.html` applies it before the first paint. For `system` the app asks the device and listens for changes. This needs no new dependency.

## Visual design (2.6)

Follows the `brand` skill, which takes priority over any other design guidance. There is a light mode and a dark mode. Colors are named by role. The tables and descriptions below give the light mode colors, and **Dark mode**, at the end of this section, gives what changes.

**Brand colors (as given)**

| Name | Value | Use |
|---|---|---|
| Midnight | `#073B4C` | Text, ink on light |
| Sea Green | `#06D6A0` | Primary buttons, Won, charts |
| Marigold | `#FFC145` | Secondary button, New stage |
| Coral | `#F78C6B` | Qualified stage |
| Cerulean | `#118AB2` | Information, links' hue, focus ring |
| Raspberry | `#EF476F` | Lost, alerts, late |
| Sea Mist | `#CDD8DB` | Dividers, gridlines, ink on dark |
| Page | `#F0F4F5` | Page background |
| Panel | `#FFFFFF` | Panels and cards |

**Colors made for the app**, each checked for contrast:

| Role | Value | Contrast |
|---|---|---|
| Muted text | `#456C79` | 5.7:1 on white, 5.2:1 on the page |
| Input outline | `#6A8994` | 3.7:1 on white, 3.4:1 on the page |
| Link and info text | `#0E7698` | 5.2:1 on white |
| Positive text | `#07796E` | 5.3:1 on white |
| Alert text | `#B54466` | 5.3:1 on white |
| Cerulean button fill, white text | `#107EA3` | 4.6:1 |
| Raspberry button fill, white text | `#CC456A` | 4.5:1 |
| Chip tints | Sea Green `#D7F8F0`, Marigold `#FFF5E1`, Coral `#FEEDE7`, Cerulean `#D9ECF3`, Raspberry `#FCE2E8`, Midnight `#E1E7EA` | Midnight text on each is above 9:1 |
| Count pill on a column header | White at 20% on Midnight. Midnight at 30% on `#107EA3` and `#CC456A`. White at 40% on the other three | White count text is 6.7:1 on the first, 6.1:1 or better on the second. Midnight text is 7:1 or better on the third |

**Contrast rules.** Chips use a pale tint with Midnight text and a colored dot, so no small text sits on a bright color. Marigold and Coral are never used as text. Chart labels sit outside the marks, in Midnight. The brand colors stay as they are for fills, marks and large numbers. The Sea Green and Marigold bars are under 3:1 on white, which is why every bar has its figure written by it.

**Stage and status colors.** There are six stages and five brand colors, so Negotiation takes Midnight. The stage name is always written beside its color.

| Stage | Color | Contact status | Color |
|---|---|---|---|
| New | Marigold | Lead | Marigold |
| Qualified | Coral | Qualified | Coral |
| Proposal | Cerulean | Customer | Sea Green |
| Negotiation | Midnight | | |
| Won | Sea Green | | |
| Lost | Raspberry | | |

**Type.** Instrument Sans for headings and body. JetBrains Mono for money, counts, percentages and ids, with tabular figures. Dates are in Instrument Sans. Instrument Serif is for the line under the page title (the date on the dashboard, a short description elsewhere), empty-state and error headings and the sidebar's A.

| Use | Size and line | Weight |
|---|---|---|
| Page title | 34 / 40, letter spacing -0.02em | 700 |
| Line under the page title, Instrument Serif | 21 / 28 | 400 |
| Panel title | 17 / 24 | 600 |
| Body, table text | 14 / 20 | 400 |
| Field labels | 14 / 20 | 500 |
| Buttons | 14 / 20 | 600 |
| Table headings, captions | 12 / 16 | 600 / 400 |
| Dashboard figure, JetBrains Mono, with `USD` beside it at 15 / 20 | 36 / 40 | 600 |
| Total in the revenue panel's header, JetBrains Mono | 30 / 36 | 600 |
| Pipeline column total, JetBrains Mono | 20 / 26 | 600 |

**Surfaces and shape.**
- Panels are white with 20 px rounded corners and 24 px of padding, no outline and no border on any single edge. A soft shadow (`0 1px 2px` and `0 4px 16px` of Midnight at 6 and 5 percent) separates them from the page, which is only 1.1:1 lighter.
- Figure tiles and pipeline columns also have 20 px corners. Cards and small stat boxes are 14 px, buttons are 12 px and inputs are 10 px. Chips are fully round.
- Spacing runs on a 4 px grid. Gaps between panels and tiles are 20 px.
- Fills are flat. There are no gradients. The area under the revenue line is one flat tint.
- There is no line across the top of any page.
- Inputs have an outline on all four sides in the input outline color, because the field has to be visible.

**Buttons**
- Primary: Sea Green fill, Midnight text. Used for Add and Save.
- Secondary: Marigold fill, Midnight text.
- Quiet: Page grey fill, Midnight text. Used for Edit, Cancel and the buttons in a panel's header, such as Log activity.
- Danger: Raspberry fill `#CC456A`, white text. Used on delete confirmations.
- Height is 40 px with 12 px corners. Icon buttons are 32 px with a tooltip and an accessible name. The focus ring is 2 px Cerulean with a 2 px offset.
- The month selector is a segmented control: a Midnight bar with 14 px corners, options in Sea Mist, and the chosen option white with Midnight text. It is 42 px high. The status filter is the same control at 40 px.

**Layout.** A white rounded rail floats on the page background at the left. It is 88 px wide with 20 px corners, 16 px in from the edges, and stays in view when the page scrolls. At the top is a Midnight tile with an italic A in Instrument Serif, which stands in until there is a logo. Under it are the five sections, each an icon over a 12 px label: Dashboard, Orgs, Contacts, Deals, Pipeline. The current section has a solid Sea Green fill and a bold label. The Orgs link's accessible name is `Orgs, Organizations`. Content sits to the right with 32 px padding, centred with a maximum width of 1440 px. The pipeline uses the full width. When the Copilot is open, its panel takes the right side and the content gets the width that is left ([copilot.md](copilot.md)). Where that is too narrow, dashboard panels stack and tables scroll sideways.

**Top bar.** Above the content on every signed-in page, on the page background with no fill and no line under it: the search box at the left, and the Copilot button and initials button at the right ([search.md](search.md), [copilot.md](copilot.md), [sign-in.md](sign-in.md)). It is as wide as the content, and on the pipeline as wide as the window beside the rail. It scrolls up with the page and stays put when the pipeline scrolls sideways.

**Dark mode**

Layout, type and shapes are the same in both modes. The surfaces and the ink on them come from the `brand` skill.

| Role | Light | Dark | Dark contrast |
|---|---|---|---|
| Page | `#F0F4F5` | `#04232E` | |
| Panel | `#FFFFFF` | `#000000` | 1.3:1 on the page |
| Raised: a card under the pointer or being dragged, menus and search results | `#FFFFFF` | `#0A3442` | |
| Text (ink) | Midnight `#073B4C` | Sea Mist `#CDD8DB` | 14.4:1 on panels, 9.1:1 or better on the others |
| Muted text | `#456C79` | `#8FADB7` | 8.8:1 on panels, 5.5:1 or better on the others |
| Input outline | `#6A8994` | `#6A8994` | 5.6:1 on panels, 4.3:1 on the page |
| Link and info text | `#0E7698` | `#4FBBDD` | 9.4:1 on panels |
| Positive text | `#07796E` | Sea Green `#06D6A0` | 11.1:1 on panels |
| Alert text | `#B54466` | `#F7849E` | 8.7:1 on panels |
| Dividers, gridlines, ring tracks, scrollbars | Sea Mist `#CDD8DB` | Midnight `#073B4C` | Decoration only |
| Focus ring | Cerulean `#118AB2` | Cerulean `#118AB2` | 5.3:1 on panels, 4.1:1 on the page |

The chip tints become dark ones, with Sea Mist text and the same colored dots: Sea Green `#07392E`, Marigold `#3D2F0F`, Coral `#43231A`, Cerulean `#06323F`, Raspberry `#431723`, Midnight `#123F4F`. Sea Mist on each is 7.8:1 or better, and muted and alert text are 4.7:1 or better. These tints are used wherever a light tint is, such as under the revenue line, in the column under a dragged card and on the dialog message for a refused or failed action.

**Bright fills** keep the same colors and the same text and marks on them in both modes: the Sea Green, Marigold and Coral tiles, the pipeline column headers, the primary, secondary and danger buttons, the current section in the rail and the `became_customer` icon. So the text on them stays Midnight or white, and the small line on the Coral tile stays Midnight.

**Negotiation** is the exception, because Midnight barely shows on black. In dark mode it is Sea Mist in charts, chips, color squares and its column header, with Midnight text on the header (8.3:1) and its count pill white at 40%.

**Elsewhere**
- Marks and labels that are Midnight in light mode, off the bright fills, are Sea Mist: chart labels, the probability ring and names in tables.
- The white rings around chart points take the panel color, and the white tile is a black panel.
- Quiet buttons take the page color and Sea Mist text.
- The month selector and status filter stay a Midnight bar. The chosen option is Sea Mist with Midnight text. The count beside each status is at 70 percent strength in light mode and 80 percent in dark, so it stays readable on Sea Mist.
- The dot on a Done chip follows positive text, and the dot on a chip for a later day follows muted text, so both lighten.
- The pale edge of the box behind a hovered bar is Midnight.
- The rail's A tile, the initials button, toasts and tooltips stay Midnight with their light text.
- The dialog backdrop is Midnight at 70 percent, so a black dialog stands out from what is behind it.
- Shadows hardly show on a dark page, so the surface colors are what set panels and cards apart.

## Wording (2.7)

Plain business English, in sentence case, short, with no exclamation marks and no jargon.

Counts use the right singular or plural: `1 contact`, `2 contacts`.
