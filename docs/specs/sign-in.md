# Spec: Sign-in and people

Signing in and out, who added each record, and the menu under your initials. Part of [the spec](../spec.md).

## Requirements (1.11)

- **AUTH-1** Every page needs a sign-in. Signed out, any address shows the sign-in screen, and after signing in you see the page you asked for.
- **AUTH-2** People sign in with an email and a password, through Supabase Auth. There is no sign-up page, no password reset and no other way to sign in.
- **AUTH-3** People are added and removed in Supabase's dashboard. New sign-ups are turned off in the Supabase project (`Allow new users to sign up`), so nobody can make an account for themselves with the publishable key.
- **AUTH-4** Everyone who is signed in can see and change everything. There are no roles or permissions.
- **AUTH-5** The sign-in is kept in this browser and renews itself, so it survives a reload and a restart. When it can't be renewed, or the server refuses it, the sign-in screen shows with a message.
- **AUTH-6** Sign out, in the menu, ends the sign-in on this browser and shows the sign-in screen. No data from before, the Copilot conversation included, stays on screen or in memory. The theme choice stays.
- **AUTH-7** A person's name comes from their email: the part before the `@`, split at dots, each part starting with a capital. `sam.lee@example.com` shows as Sam Lee. The initials are the first letters of the first and last parts, here SL, and a name in one part has one initial.
- **AUTH-8** Each organization, contact, deal and activity records who added it and who last changed it. The server takes the person from the sign-in, never from what the request says. A system entry belongs to the person whose change made it. A stage change, ticking Done and becoming a customer are changes. A card that only changes its place in a column is not.
- **AUTH-9** Who added it shows on each record page, on every timeline entry, and on the follow-ups and recent activity on the dashboard. Sample records and entries show `Sample data`. Who last changed a record is kept but not shown.
- **AUTH-10** A button with your initials, at the right of the top bar, opens a menu. It shows your name and email, and holds the theme (Light, Dark, System) and Sign out. While the name isn't known, such as when the server can't be reached, the button shows a person icon, and the menu still holds your email, the theme and Sign out.

## API (2.3)

| Method and path | What it does |
|---|---|
| `GET /api/me` | `{ email, name, initials }` of the person signed in |

There is no sign-in route. The browser signs in with Supabase Auth itself.

## How the rules are done (2.4)

- **Checking a sign-in:** the browser sends the person's Supabase access token with every `/api` call, as `Authorization: Bearer`. The backend checks it on every request and takes the person's email from it. A token that is missing, expired, not from this Supabase project or without an email gets `401`. If the backend can't get Supabase's public keys to check a token, it answers `503`, and the person stays signed in.
- **Who did it:** `created_by` and `updated_by` hold the person's email. Empty means `Sample data`. The backend turns emails into names, so the rule lives in one place. A person removed from Supabase keeps their name on the records.

## Frontend (2.5)

- The browser holds only the Supabase address and the publishable key, which are put into the web app when it is built. No other setting reaches the browser.
- Signed out, the app calls no `/api` route. Signing out clears the data it has loaded.

## Visual design (2.6)

- **Sign-in screen:** no rail and no top bar. On the page background, one panel 400 px wide in the middle of the window, with the rail's A tile, the title `Sign in`, a line under it in Instrument Serif, the Email and Password fields and a primary button as wide as the panel. A refused sign-in shows its message above the button, on a Raspberry tint. The screen follows the theme chosen in this browser.
- **Initials button:** a round Midnight button, 40 px, with the initials in Sea Mist, semibold. It looks the same in both modes.
- **Menu:** 240 px wide with 14 px corners and the panel's shadow, no outline. Your name in semibold and your email in muted text, then `Theme` with its three choices and a tick by the chosen one, then Sign out. It opens and closes with the keyboard, Escape closes it, and focus goes back to the button.

## Wording (2.7)

| Where | Text |
|---|---|
| Sign-in screen | Sign in. Use the email and password your team set up for you. Email. Password. |
| Sign-in form | Enter your email address. Enter your password. |
| Sign-in refused | The email or password is wrong. |
| Sign-in service unreachable | Can't reach the sign-in service. Check your internet connection and try again. |
| Sign-in ended | Your sign-in has ended. Sign in again. |
| Initials button | Account menu for Sam Lee, SL. Account menu, while the name isn't known |
| User menu | Theme. Light. Dark. System. Sign out. |
| Who added it | Added 15 Jun 2026 by Sam Lee. Added 15 Jun 2026 by Sample data. |
