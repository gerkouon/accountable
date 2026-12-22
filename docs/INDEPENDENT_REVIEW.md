# Independent review: multi-user

Reviewed on 22 December 2026: `main` (`31c589c`) to `multi-user` (`69d5db5`), using `git diff main...HEAD`. The working tree was clean before the review. Emphasis: code quality, readability and maintainability, with behavior checked against the relevant specs, the change's intent and plan, `STANDARDS.md` and `REVIEW.md`.

The feature boundaries are generally clear. Backend routers remain thin, attribution follows the existing service calls, and migrations keep their own schema definitions. Search's Python matching is a reasonable, documented choice for the specified record count. The main concern is asynchronous session ownership: cleanup acts on whichever session exists when it completes, rather than the session that caused it.

## Important

### 1. Finishing an old sign-out can erase a new sign-in

**Location:** `frontend/src/features/auth/session.ts:71–83` (`forgetSignIn`, `signOut`).

`signOut()` immediately exposes the sign-in form, then waits for the auth library. After that wait, `forgetSignIn()` unconditionally removes `SESSION_KEY`. The installed auth library removes the local session before awaiting its logout request. A person can therefore sign in again while that request is pending; when the earlier request finishes, the fallback deletes the new session. The UI can still report `signedIn`, although its persisted session is gone. Reloading or making another API call then loses the sign-in. This breaks AUTH-5 and AUTH-6.

**Evidence:** a small in-memory reproduction executed the actual `session.ts` with a delayed auth-client stub following that ordering: sign in as A, start sign-out, sign in as B, finish A's logout. Storage changed from present to absent while `useSignIn()` still returned B as signed in. This was an isolated reproduction, not a live Supabase test.

**Recommendation:** make fallback cleanup conditional on the session or session generation being signed out. Keep that ownership check in the session module, and add a regression test that delays logout until after a new successful sign-in. Raw storage cleanup must not run against a replacement session.

### 2. A late 401 can sign out a replacement session

**Location:** `frontend/src/api/client.ts:77–79`, `frontend/src/features/auth/session.ts:87–89`.

Every 401 calls `endSession()` without identifying the session used to send the request. If two requests fail, the first can show the sign-in screen; after the person signs in again, the second, delayed 401 ends the new session. Clearing React Query's cache does not prevent this side effect: the API wrapper does not consume an abort signal, and it handles the response before the query receives the result.

**Evidence:** an isolated reproduction executed the actual API wrapper and session module with a deferred fetch and an auth-client stub. It sent a request with A, established B, then delivered A's 401. B's stored session was removed and the UI state became `signedOut`. This was not a live-server test.

**Recommendation:** capture session ownership when sending a request and expire it only if it still owns the current sign-in. Add that deferred-response scenario as a regression test and verify B remains signed in.

## Nits

### 3. Time formatting has a hidden dependency on rendering order

**Location:** `frontend/src/api/meta.ts:24–27`, `frontend/src/lib/format.ts:50–70`.

`MetaProvider` mutates a module-global formatter during render. Consequently, apparently ordinary formatting functions depend on which provider rendered most recently. The current single-team application limits the practical impact, but the coupling makes isolated tests and reuse harder to reason about; the Tokyo test already has to restore Berlin manually.

**Recommendation:** create formatters from an explicit time-zone argument, or memoize a formatter object in context. Keep formatting deterministic and provider rendering free of external writes. This is a maintainability improvement, not a demonstrated production failure.

### 4. The URL-state regression tests replace the behavior they need to verify

**Location:** `frontend/src/lib/tableAddress.test.ts:5–7`, `frontend/src/lib/table.ts:104–135`.

The new tests replace `useSearchParams` and manually deliver selected redraws. They explain the helper's bookkeeping, but do not establish that it handles actual router navigation, history and batched updates. This is particularly relevant because `useLatestAddress` decides whether a navigation is its own solely by matching a query string in a pending list.

**Recommendation:** retain focused scheduling tests if useful, but add a small real-router test covering rapid filter/sort/search changes followed by Back and another edit. Assert the visible state and URL. This would protect TBL-4 without making the implementation's queue the test's model of navigation.

## Validation

- The first `npm run check` was blocked by sandbox access to uv's cache and child-process permissions. It was rerun with approved permissions.
- The working-tree gitleaks scan flags `frontend/dist/assets/index-Bh5e6KWr.js:66` under `generic-api-key`. `STATUS.md` already documents the build's publishable-key finding. No key value is included here. This remains a check blocker; it is not evidence that a private credential was exposed.
- Approved full run: Prettier, both ESLint checks, ruff formatting/lint, tsc, ty and the gitleaks history scan passed. All 321 backend tests and 409 frontend tests passed, with coverage above the required thresholds (backend 98.71%; frontend statements 99.34%, branches 96.01%, functions 99.51%, lines 100%).
- Browser run: 197 of 198 passed. `e2e/activities.spec.ts:298` timed out after Chrome reported `net::ERR_NETWORK_CHANGED` fetching application modules, before the test could log an activity. The full command exited unsuccessfully because of this failure and the working-tree gitleaks finding.
- Targeted rerun: `npm run test:e2e -- e2e/activities.spec.ts:298` passed. This resolves the interrupted test's validation, but does not turn the original full check into a passing run. The existing gitleaks blocker still needs resolution.
- `git diff --check` passed. Only this report and the review entry in `STATUS.md` were changed; both remain uncommitted.

No application code, tests or check rules were changed. Live Supabase, Render deployment and a manual visual pass were outside this review's validation.
