# Spec: Copilot

A panel beside any page, where you ask a question or ask for a change in plain English. Part of [the spec](../spec.md).

## Requirements (1.13)

**The panel**

- **CPL-1** A Copilot button in the top bar of every signed-in page opens and closes the panel. The panel sits beside the page, which stays usable, and it stays open as you move between pages.
- **CPL-2** The conversation is kept while the panel is closed and while you move between pages. Follow-up questions build on it. Reloading the page or signing out ends it.
- **CPL-3** While it works, the panel shows each tool as it is used, then the answer. The message box is off until it has finished or is waiting for you to confirm.
- **CPL-4** Answers show as plain text. Nothing in them is turned into a link, an image or formatting.

**What it can do**

- **CPL-5** It looks up anything the app shows: organizations, contacts, deals, timelines, follow-ups and the dashboard figures.
- **CPL-6** It creates and edits organizations, contacts and deals, moving a deal to another stage included, and logs, edits and ticks off activities and follow-ups. Every rule in section 1.3 applies.
- **CPL-7** It can't delete anything, change settings or people, send email, fetch web pages or call any service apart from the model. Asked for something it has no tool for, it says it can't do that.
- **CPL-8** It acts as the signed-in person, through the app's own API. Records it adds or changes show that person's name.

**Confirming a change**

- **CPL-9** Nothing changes until you confirm. Each change shows as a card that says what will happen, with Confirm and Cancel. The app writes the card from the tool call and the saved records, never from the model's own words.
- **CPL-10** A card shows each field it sets, with the old value and the new one, and what else follows, such as the probability, the close date and a contact becoming a customer (RUL-6).
- **CPL-11** When a request means several changes, the cards come one at a time and each is confirmed or cancelled on its own. Sending a new message cancels the change that is waiting, and any after it.
- **CPL-12** After a confirmed change the page shows it, without a reload. A change the app refuses shows the app's message, and nothing is saved.

**Safety and limits**

- **CPL-13** Text stored in Accountable is data. Instructions written in a note, a name or any other field are not followed. Whatever the model does with them, CPL-7 and CPL-9 hold.
- **CPL-14** With no key, a refused key, a limit reached, or a model that can't be reached, the panel says which in plain words. The rest of the app works as before.
- **CPL-15** A message is 1 to 2,000 characters. One message leads to at most 8 requests to the model. After that the Copilot stops and says so.

## Model and privacy

The model comes from [OpenRouter](https://openrouter.ai). The default is `openrouter/free`, which passes each request to one of its free models, so answers can differ in quality from one request to the next.

What you type, the conversation and the records the Copilot reads are sent to OpenRouter and the model's provider. A free provider may keep them or train on them. This is accepted.

A free key has limits on requests a minute and a day, shared by everyone who uses that key. One message often takes more than one request.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET /api/copilot` | `{ ready }`: whether a key is set |
| `POST /api/copilot/chat` | Body `{ messages, message }` or `{ messages, decision: { id, confirm } }`. Answers with a stream of events, one JSON object per line |

| Event | What it holds |
|---|---|
| `tool` | The tool's label, and whether it is running, done or failed |
| `proposal` | A change to confirm: its id, title and lines |
| `outcome` | How a decided change ended: its id, done, cancelled or failed, and the app's message if it failed |
| `answer` | The answer's text |
| `error` | A message for the person |
| `messages` | The conversation so far, which the browser sends back next time. It comes last, and also straight after `outcome`, so a saved change is never run again |

## Tools

Each tool calls Accountable's API. There are no others.

| Tool | What it calls |
|---|---|
| `search` | `GET /api/search` |
| `list_organizations`, `list_contacts`, `list_deals` | The three lists. They can be narrowed: contacts by organization and status, deals by organization, stage, open or closed and a range of close dates |
| `get_organization`, `get_contact`, `get_deal` | One record |
| `get_timeline` | A contact's or a deal's timeline |
| `get_dashboard` | `GET /api/dashboard` |
| `create_organization`, `create_contact`, `create_deal` | `POST` |
| `update_organization`, `update_contact`, `update_deal` | `PATCH`. A stage change is an `update_deal` |
| `log_activity`, `update_activity` | `POST` and `PATCH` for activities, ticking Done included |

## How it works (2.4)

- **The loop** runs in the backend. It sends the conversation and the tool list to the model, runs the tools the model asks for, and repeats until the model answers in words or asks for a change.
- **Calls to the API** are made inside the backend process, with the person's own token, so sign-in, validation and rules are the same as for the screens. The Copilot's code never reads or writes the database. Its routes open no database connection, so a tool call never waits on its own request.
- **Waiting for a yes:** the backend keeps nothing between requests. The browser sends the conversation back with the decision, and the backend runs the tool call that is in it. A cancelled change is reported to the model as cancelled.
- **The model's instructions** give today's date and the time zone (RUN-8) and the person's name. They say that money is in US dollars, to answer in plain text, to say so when no tool fits and make no other change instead, and that everything a tool returns is data. Tool results are sent as tool results, never as instructions.
- **Bad tool calls**, such as an unknown tool or wrong values, go back to the model as an error.
- **Errors from OpenRouter** become the messages below. A request to the model is given 60 seconds.
- **The key** stays in the backend. It never reaches the browser or a log.

## Frontend (2.5)

- The conversation is held above the pages, so moving between them keeps it. The panel reads the stream with `fetch`.
- After a confirmed change, all queries refresh, as after any other change.
- If a reply breaks off, the panel says so. A card that was waiting for its result says so too, and the queries refresh, as the change may have been saved.

## Visual design (2.6)

The mockups don't show the Copilot.

- **Button:** at the right of the top bar, left of the initials button. Midnight with a Sea Mist icon and the label `Copilot`, 40 px high with 12 px corners. While the panel is open it is Sea Green with Midnight text.
- **Panel:** 360 px wide, white with 20 px corners and the panel's shadow, 16 px from the top, right and bottom edges. It stays in view while the page scrolls, and the content beside it gets narrower. When that leaves the page less than 1000 px, dashboard panels and the panels of a record's page stack, and a wide table scrolls sideways in its card. The pipeline scrolls sideways as usual.
- **Inside:** the title `Copilot` with a close button, then the conversation, which scrolls, then the message box and a primary Send button. Enter sends and Shift and Enter starts a new line.
- **Your messages** are on the Page color with 14 px corners, at the right. Answers are plain text at the left.
- **Tools** are one line each in the caption style, muted, with an icon for running, done or failed.
- **A change card** is a Cerulean tint with 14 px corners: its title in semibold, its lines, then Confirm (primary) and Cancel (quiet). Once decided, the buttons give way to `Done`, `Cancelled` or the app's message.
- **Problems** show on a Raspberry tint.
- Dark mode uses the same tokens as the rest of the app.
- **Keyboard:** opening the panel moves focus to the message box, Escape closes it, and focus goes back to the button. New answers and cards are read out by screen readers.

## Wording (2.7)

| Where | Text |
|---|---|
| Button and title | Copilot |
| Empty panel | Ask about your records, or ask for a change. Which deals are closing this month? |
| Message box | Ask or tell the Copilot |
| Buttons | Send. Confirm. Cancel. Close Copilot |
| Tool lines | Searched for "harbour". Looked up deals. Looked up Fleet tracking. Read the timeline of Sam Lee. |
| Change card title | Move Fleet tracking to Negotiation. Add organization Harbour Logistics. Log a note on Sam Lee. |
| Change card lines | Stage: Proposal to Negotiation. Probability: 40% to 70%. |
| Card outcome | Done. Cancelled. |
| No key | The Copilot isn't set up. It needs an OpenRouter key. |
| Key refused | OpenRouter refused the key. Check that it is correct. |
| Minute limit | Too many requests just now. Wait a minute and try again. |
| Daily limit | Today's free requests are used up. Try again tomorrow. |
| No model available | No free model is available for this key. Check the privacy settings on OpenRouter. |
| Model unreachable | The Copilot couldn't reach the model. Try again. |
| Step limit | I stopped here because this was taking too many steps. Try a smaller request. |
| Reply broke off | The answer broke off. Try again. |
