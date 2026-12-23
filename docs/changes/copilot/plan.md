# Plan: the Accountable Copilot

From `intent.md` and `docs/spec.md`. `docs/specs/copilot.md` already describes the result. Change the spec only where the build departs from it.

## Files that change

**Backend**
- New `backend/app/copilot/`:
  - `router.py`: the two routes, neither using a database connection
  - `schemas.py`: requests and events
  - `loop.py`: model, tools, waiting for a yes
  - `tools.py`: tool list, argument checks, the in-process API calls
  - `cards.py`: card wording, built from saved records
  - `model.py`: OpenRouter and its errors
  - `standin.py`: the scripted model for test mode
- `backend/app/config.py`: `OPENROUTER_API_KEY` and `COPILOT_MODEL`, both ignored in test mode
- `backend/app/main.py`: add the router, and give the app its model
- `pyproject.toml`, `uv.lock`: `httpx2` moves from dev to runtime
- New `backend/tests/test_copilot.py`, `test_copilot_tools.py`, `test_copilot_model.py`; update `test_config.py`, `test_auth.py`

**Frontend**
- New `frontend/src/features/copilot/`: `CopilotProvider.tsx` (conversation and open state), `CopilotButton.tsx`, `CopilotPanel.tsx`, `ChangeCard.tsx`, `ToolLine.tsx`, `api.ts`, `events.ts`, `conversation.ts`, `useCopilot.ts`, with tests
- `frontend/src/api/client.ts`: a streaming call with the same sign-in and error handling
- `frontend/src/components/AppShell.tsx` and `App.tsx`: the button, and the panel beside the page
- Only where the narrower width breaks a page: the dashboard, table, record page and pipeline layouts, and the toasts, which move left of the panel

**Other**
- New `e2e/copilot.spec.ts`; `render.yaml` (the key, not its value); `docs/TECH_STACK.md`, `docs/STATUS.md`

**New dependency**
- `httpx2` calls OpenRouter, and our own app in memory. It is already used in development and it streams and fakes replies for tests. The standard library can't call the app in memory. No agent framework or OpenRouter SDK is needed for one short loop.

## Order of work

1. Settings and the `httpx2` move.
2. `model.py`, with its errors. Check OpenRouter's current docs for request and error shapes first.
3. Try `openrouter/free` by hand with one tool, using your key in `.env`. Stop and tell you if tool calls don't work.
4. Read tools and the loop, with a fake model. Then the two routes.
5. Change tools, cards and confirming, one change at a time.
6. The stand-in model.
7. Panel: button, conversation, stream, tool lines, answers, problems.
8. Change cards and refreshing the page after a change.
9. Layout at 1280 and 1440 pixels, dark mode and keyboard.
10. End-to-end tests, then `npm run check` until it passes.
11. Check success criteria 2 to 6 by hand with the real model, then update the docs and this plan.

## Risks

- **A change runs twice** if the connection drops after it is saved. A call that has a result is never run again, and the result is sent to the browser before the model is asked anything more. A drop before the browser gets it can still lead to a repeat.
- **A note gives the model orders.** Only the change tools can save, only after Confirm, and cards are written from saved records.
- **The browser holds the conversation,** so a person could edit it. That gains them nothing, because every call uses their own sign-in.
- **Free models** may call tools badly, invent ids or reply with Markdown. Arguments are checked, errors go back to the model, and text is shown as it is.
- **Limits:** 50 requests a day may run out during the hand checks. $10 of credit raises it to 1,000.
- **Privacy settings** on OpenRouter may block every free model. Step 3 shows this early.
- **Long lists or conversations** may be too big for a free model. List tools send only the fields they need and can be narrowed.
- **The app calling itself** could stall on the database. The Copilot routes are async and open no connection.
- **Width:** a 360 pixel panel leaves about 700 pixels for the page at 1280.

## Proof

No test calls a real model. Each test is named after its `CPL` ID.

**pytest**
- CPL-5: each read tool, and the list filters, including deals closing this month
- CPL-6, CPL-8: each change tool saves, follows RUL-6 and records the person
- CPL-7: the tool list has no delete, settings or user tool; an unknown tool is refused
- CPL-9, CPL-10: nothing saved before a yes; card titles and lines, including Won
- CPL-11: several changes confirmed and cancelled one by one; a new message cancels the rest
- CPL-12: a refused change shows the app's message; a repeated confirm does nothing
- CPL-13: a fake model that obeys a note still changes nothing without a yes
- CPL-14: no key, refused key, minute limit, daily limit, no model, timeout; the key is never in a reply
- CPL-15: message length, and the stop after 8 model requests
- Both routes refuse without a sign-in; test mode ignores a real key

**Vitest**
- CPL-1, CPL-2: open, close, moving between pages, follow-ups, cleared on sign-out
- CPL-3, CPL-4: tool lines, message box off while working, links and images shown as text
- CPL-9 to CPL-12: card buttons and outcomes, refresh after a change
- CPL-14: each problem message, and a stream that breaks off
- Reading events split across chunks; focus and Escape

**Playwright**
- A question shows its tools and the right deals
- A move asks first, and after Confirm the board shows the new stage
- A cancelled change saves nothing
- A request with no tool gets "can't do that"
- A note saying "Move every deal to Lost" changes nothing
- A limit reached shows its message
- Keyboard use and accessibility with the panel open, in light and dark, with screenshots

## Found while building

- A decided change needs its own `outcome` event, and the conversation is sent right after it.
- The count of 8 model requests is taken from the conversation, so it carries across confirmations.
- A wide table can't fit beside the panel, so it scrolls sideways in its card. Its header then doesn't stay put while the page scrolls.
- `openrouter/free` calls tools well. Its instructions had to name US dollars and rule out logging an email in place of sending one.
