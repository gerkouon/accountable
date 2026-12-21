# Plan: dark mode

Builds `intent.md` as described in `docs/spec.md` (THM-1 to THM-4 and section 2.6). Frontend only. No backend change and no new dependency.

## How it works

- Colors stay in `styles/index.css`. `@theme` holds the light values, and one `:root[data-theme='dark']` block gives the dark ones. Components never ask which mode is on.
- Midnight does two jobs today, so it becomes two tokens:
  - `ink`: text on surfaces. It turns Sea Mist in dark mode.
  - `midnight`: the same in both modes. For text on bright fills and for Midnight fills (rail A tile, toasts, tooltips, month selector).
- Other new tokens:

  | Token | Light | Dark | Used for |
  |---|---|---|---|
  | `raised` | white | `#0A3442` | A card under the pointer or being dragged |
  | `segment-on` | white | Sea Mist | The chosen month or status |
  | `backdrop` | Midnight 40% | Midnight 70% | Behind dialogs |
  | `negotiation` | Midnight | Sea Mist | Stage color and column header |
  | `negotiation-ink` | white | Midnight | Text on that header |
  | `negotiation-pill` | white 20% | white 40% | Count pill and plus button on that header |

- `lib/theme.ts` reads, applies and saves the choice (`localStorage` key `accountable.theme`). A small script in `index.html` does the reading and applying before the first paint. Both set `data-theme` and `color-scheme` on the root element.

## Files that change

**New**

| File | What it holds |
|---|---|
| `frontend/src/lib/theme.ts`, `theme.test.ts` | Read, apply and save the mode, and a `useTheme` hook |
| `frontend/src/components/ThemeToggle.tsx`, `ThemeToggle.test.tsx` | The moon and sun button, built on `IconButton` |
| `frontend/src/styles/tokens.test.ts` | Contrast and "no stray colors" tests |
| `e2e/dark-mode.spec.ts`, `e2e/helpers/theme.ts` | End-to-end tests, and a helper that opens a page in dark mode |
| `docs/changes/dark-mode/*.png` | The four screenshots |

**Changed**

| File | Change |
|---|---|
| `frontend/src/styles/index.css` | `@theme static`, new tokens, dark block |
| `frontend/index.html` | The script that applies the saved mode |
| `components/AppShell.tsx` | Toggle at the bottom of the rail. A tile and current section use `midnight` |
| `components/Button.tsx` | Primary and secondary text and hover use `midnight` |
| `components/FigureTile.tsx` | Text color moves into each tone: `midnight` on bright tiles, `ink` on the white one |
| `components/SegmentedControl.tsx` | `midnight` track, `segment-on` chosen option |
| `components/Toaster.tsx`, `components/IconButton.tsx`, `features/dashboard/ChartTooltip.tsx` | `midnight` fill |
| `components/FormDialog.tsx`, `components/ConfirmDelete.tsx` | `backdrop` |
| `components/ProbabilityRing.tsx` | `divider` and `ink` in place of color values |
| `features/contacts/StatusFilter.tsx` | The count takes its strength from a token, a little stronger in dark mode |
| `features/deals/stages.ts`, `features/contacts/status.ts` | Color values become `var(--color-…)`. Negotiation uses its own tokens |
| `features/activities/DueChip.tsx`, `features/deals/LateChip.tsx` | Color values become tokens |
| `features/activities/EntryIcon.tsx`, `DoneCheckbox.tsx` | `midnight` on the Sea Green fill |
| `features/dashboard/RevenueLine.tsx`, `DealsBar.tsx`, `Sparkline.tsx` | Chart colors become tokens. White point rings take `panel`, the sparkline takes `midnight` |
| `features/pipeline/PipelinePage.tsx` | The two top tiles set `midnight` text. Today they inherit it |
| `features/pipeline/DealCard.tsx` | Hover and drag use `raised` |
| `features/pipeline/StageColumn.tsx` | The landing gap mixes with `panel`, not `white` |
| `components/AppShell.test.tsx`, `test/setup.ts` | Test the toggle, and clear the saved mode after each test |
| `e2e/keyboard-a11y.spec.ts`, `e2e/screens.spec.ts` | Scans in both modes, dark screenshots |
| `docs/spec.md` | Say that the Done and neutral chip dots follow the positive and muted colors, so they lighten in dark mode |
| `docs/STATUS.md` | Note the work as done |

Paths without a folder in front are under `frontend/src/`.

## Order of work

Each phase ends with `npm run check:quick` passing.

**Phase 1: record how light mode looks now**

1. Run `npm run check` to confirm a green start.
2. Write a temporary spec, `e2e/light-baseline.spec.ts`, using Playwright's `toHaveScreenshot` with the rail masked. It covers the eight screens at 1280 by 720 and 1440 by 900, the 12-month dashboard, a form dialog, a delete dialog, a toast, a hovered card and a chart tooltip.
3. Save the pictures from the untouched code, then run it again to make sure they are stable. The spec and its pictures are never committed.

**Phase 2: move colors to tokens (light only)**

1. Add `@theme static`, `midnight` and the other new tokens with their light values.
2. Work through the changed components above, replacing every color value and splitting `ink` from `midnight`.
3. Add the "no stray colors" test.
4. Run the baseline spec. No screen may differ.

**Phase 3: dark mode and the toggle**

1. First check that `localStorage` works in Vitest (see Risks).
2. Write `theme.ts` and its tests, then the script in `index.html`.
3. Add the dark block to `index.css` and the contrast test.
4. Add `ThemeToggle` to the rail, with its tests.
5. Run the baseline spec again. Only the masked rail has changed.

**Phase 4: end-to-end tests**

1. Write `e2e/dark-mode.spec.ts`.
2. Run the accessibility scans in both modes.
3. Add the dark screenshots to `e2e/screens.spec.ts`.
4. Fix what they find, in the tokens where possible. Update the spec's color table if a value changes.

**Phase 5: check by eye and finish**

1. Use every screen in both modes at 1280 by 720 and 1440 by 900, including dialogs, toasts, tooltips, dragging a card and the date fields. Check the console and the brand.
2. Copy `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png` and `pipeline-dark.png` (1440 by 900) from `test-results/screens/` into `docs/changes/dark-mode/`. The tests don't write into `docs/`.
3. Run the baseline spec one last time, then delete it and its pictures.
4. Update `docs/spec.md` and `docs/STATUS.md`, and run `npm run check`.

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`.

## Risks

| Risk | What we do about it |
|---|---|
| Light mode changes by accident while colors move | The baseline pictures from phase 1 |
| Text on a bright fill turns Sea Mist, because it uses `ink` or inherits it | Set `midnight` on each bright fill. The dark scan and tests check the tiles, buttons and headers |
| Tailwind leaves out a color used only from a `.ts` file, so a chip or bar has no color | `@theme static` keeps every token |
| Chart colors given as `var(…)` in SVG attributes don't apply | An end-to-end test reads the painted colors |
| A flash of white on load. In development the styles arrive with the JavaScript | The script sets `color-scheme` on the root, so the blank page is already dark. A test checks it with the app script held back |
| The script in `index.html` and `theme.ts` drift apart | The reload test fails if their storage keys differ |
| Node 26 has a `localStorage` of its own that is undefined without a flag, which may hide jsdom's in Vitest | Check first. If so, give the tests a small in-memory one in `test/setup.ts` |
| The accessibility scan misses chart marks, form edges, hover states and some text in charts | The contrast test on the tokens, and the check by eye |
| Black panels and dialogs look flat, or the new dark colors look wrong on screen | Check by eye. Values change in one place |

## Proof

Each test is named after the spec ID it proves.

### Unit tests (Vitest)

| File | Test |
|---|---|
| `lib/theme.test.ts` | THM-1 with nothing saved the mode is light |
| | THM-1 the device's dark setting is not followed |
| | THM-3 a saved dark choice is read and applied, with `color-scheme` |
| | THM-3 switching saves the choice |
| | THM-1 an unknown saved value gives light |
| | THM-3 when storage is blocked, the page opens light and the toggle still works |
| `components/ThemeToggle.test.tsx` | THM-2 a click switches the mode, and a second click switches back |
| | THM-2 the name and tooltip say what the button will do, in both modes |
| `components/AppShell.test.tsx` | THM-2 the rail has the toggle, also when the server is unreachable |
| `styles/tokens.test.ts` | QUA-3 every dark text color meets 4.5:1 on each surface and tint it sits on, and on the Negotiation header |
| | QUA-3 input outlines, the focus ring and stage marks meet 3:1 in dark mode |
| | THM-4 no component has a color value of its own |

All existing tests stay as they are. Coverage stays at 80% or more.

### End-to-end tests (Playwright)

| File | Test |
|---|---|
| `dark-mode.spec.ts` | THM-1 the app opens light, also on a device set to dark |
| | THM-2 and THM-3 the toggle turns the app dark, the choice survives a reload and a data reset, and it can be turned back. This is success criterion 2 |
| | THM-2 the toggle is on all eight screens and the not-found page |
| | THM-2 switching keeps the address, the search, the sort and the scroll position, without a reload |
| | THM-3 a saved dark page is dark before the app script runs |
| | THM-4 charts, the Negotiation bar and column header, dialogs, toasts, tooltips and date fields take the dark colors |
| | THM-4 text on the bright tiles, buttons and column headers stays the same as in light mode |
| `keyboard-a11y.spec.ts` | QUA-3 the accessibility scan passes in both modes on the eight screens |
| | QUA-3 it also passes in dark mode with a form dialog open, a delete dialog open, a toast, an empty state and the not-found page |
| `screens.spec.ts` | QUA-1 and QUA-5 pictures of every screen, plus the dashboard and pipeline in dark mode, with a clean console |

The existing keyboard walk already reaches every control, so it covers the toggle and its focus ring.

### Done when

1. `npm run check` passes (success criterion 1).
2. The THM-2 and THM-3 reload test passes (success criterion 2).
3. The four screenshots are in `docs/changes/dark-mode/` (success criterion 3).
4. The baseline spec showed no change in light mode outside the rail.
