# Test Report

## Published deployment snapshot (2026-12-14; historical)

PR #1 was merged to `master` on 2026-12-14. GitHub reports merge commit
`0c64ecbef6b011d7c7961ab8730f9b18303eaf04`, with PR head
`f6ba4c1d823f17064ad0c3828c384565865ba0d1`.
Documentation PR #2 was subsequently merged as
`fbed3a8ba2d4d1c74ad0c732ffdabdf12c4bcdc2`. The current local checkout is
on `final-submission-review` at the same commit as `origin/master`; the saved
stash remains intact. Local worktree changes from the later production-readiness
audit are not published. The later audit has not staged, committed, pushed,
merged, or deployed any changes.

Post-merge live checks:

| Check | Result |
| --- | --- |
| Frontend root (`https://event-ticket-booking-frontend-0ikl.onrender.com/`) | **PASS** — latest read-only HTTP check returned 200; a prior post-deployment browser check rendered the page. |
| Frontend event list/search | **PASS** — the post-PR #1 browser check displayed two events; searching `Winter Jazz Showcase` showed one match. Latest API recheck returned zero current upcoming events; event counts change over time. |
| Event details | **PASS** — public event metadata, ticket price, availability, and sign-in-to-book control rendered. |
| Frontend bundle configuration | **PASS** — deployed JS contains the Render backend `/api` URL and `/events/search` route. |
| Backend health (`https://event-ticket-booking-system-r366.onrender.com/health`) | **PASS** — latest read-only check returned HTTP 200 and `{"status":"ok"}`. |
| `GET /api/events` | **PASS** — latest read-only check returned HTTP 200 with a valid event-list response shape and zero current upcoming events. |
| `GET /api/events/search` | **PASS** — latest read-only check returned HTTP 200 with a valid event-list response shape. |
| Combined exact-date and inclusive-range search | **PASS** — HTTP 200 with a valid empty result for `date=2026-12-14&startDate=2026-12-14&endDate=2026-12-14`. |
| Live registration/login | **NOT TESTED** — no live credentials were used or created during post-merge verification. |
| Production booking/cancellation lifecycle | **BLOCKED** — no dedicated authorized test account/event was available; no production write was made. |

No live booking or cancellation was submitted. Existing production events,
accounts, and bookings were not modified. The previously created synthetic
production account remains unlocated and not deleted because Render/database
admin access is unavailable; see the pre-merge account-cleanup evidence below.

## Current security/regression audit (local-only)

The local implementation now reserves checkout bookings as
`PENDING_PAYMENT`, expires unpaid reservations after 15 minutes, and restores
their seats atomically. Verified captures create one ticket per purchased
attendee. Signed webhooks are deduplicated; late captures for cancelled
bookings are marked `REFUND_REQUIRED` and do not issue tickets. Admins can view
refunds requiring attention and initiate eligible full refunds; provider-pending
refunds remain visible for reconciliation. The audit also made check-in
single-use under concurrent requests, escaped email-template HTML, constrained
request IDs, removed query strings from request logs, and kept failed payments
from appearing confirmed in the frontend. Verified-payment, cancellation,
payment-failure, and refund transitions now enqueue notification outbox
records inside their database transactions. Paid-booking confirmation is sent
only after payment capture verification. A separate worker retries SMTP
delivery at most five times with bounded backoff, uses deterministic event
keys to dedupe webhook retries, recovers stale processing records, and logs
redacted error types. SMTP delivery is tested with mocks only. The expiry
scheduler reports failures through structured logs without including
connection details. The final pre-commit audit also removed the cancellation
action from successfully paid bookings because the backend requires a separate
refund workflow; a frontend regression test covers this state. It also added
an admin-only provider refund reconciliation action that reads the provider
refund list and never creates a duplicate refund. Live reconciliation remains
unverified without Razorpay credentials.

The worktree is **not ready for staging**. Razorpay and SMTP integrations were
not tested with provider credentials. Partial refunds are unsupported;
ambiguous provider refund outcomes remain pending for operator reconciliation
to avoid duplicate financial refunds. SMTP delivery is at-least-once if a
process fails after the provider accepts a message but before the outbox marks
it sent. These limitations are not presented as verified production behavior.

No production endpoint or database was contacted during this audit. The
payment, expiry, refund, multi-ticket, and email-outbox migrations were applied
only to the guarded local `event_ticket_booking_test` database. The protected
`backend/tests/events.routes.test.ts` file was not modified. No files were
staged, committed, pushed, merged, or deployed; the pre-existing stash remains.

| Command/check | Result |
| --- | --- |
| `cd backend && npm test -- --runInBand --silent` | **PASS** — 25 suites, 242 tests |
| `cd backend && npm run test:integration` | **PASS** — 1 suite, 18 PostgreSQL integration tests against the guarded local test database |
| `cd frontend && npm test` | **PASS** — 2 files, 49 tests |
| `cd backend && npm run build` | **PASS** |
| `cd backend && npx tsc --noEmit -p tsconfig.test.json` | **PASS** |
| `cd frontend && npm run typecheck` | **PASS** |
| `cd frontend && VITE_API_BASE_URL=https://api.example.test/api npm run build` | **PASS** — Vite reports a 797.89 KB minified bundle advisory |
| `cd backend && npx prisma validate` | **PASS** |
| `cd backend && npx prisma migrate status` with `DATABASE_URL` overridden to the guarded local `TEST_DATABASE_URL` | **PASS** — all 10 migrations applied to `event_ticket_booking_test` |
| `git diff --check` | **PASS** |

Razorpay and SMTP credentials were not used. Mocked SMTP tests cover delivery,
failure, retry limits, stale-worker recovery, and duplicate event processing;
no real email was sent. No live payment, webhook, refund, or production
booking flow was tested. The frontend build URL above is a non-production
placeholder used only to satisfy the production-build URL validation.

## Prior conflict-resolution verification (historical snapshot 2026-12-14)

These commands were run against the earlier local worktree based on
`final-submission-review` at `fbed3a8`, matching `origin/master`. Local
changes were not deployed or published. These results predate the current
security/regression audit; they are retained as a historical snapshot.

| Command | Result |
| --- | --- |
| `npm --prefix backend test -- --runInBand` | **PASS** — 22 suites, 202 tests |
| `npm --prefix backend run test:integration -- --runInBand` | **PASS** — 1 suite, 17 PostgreSQL integration tests |
| `npm --prefix frontend test` | **PASS** — 2 files, 43 tests |
| `npm --prefix backend run build` | **PASS** |
| `cd backend && npx tsc --noEmit -p tsconfig.test.json` | **PASS** |
| `cd backend && npx prisma validate` | **PASS** |
| `npm --prefix backend test -- --runInBand tests/events.validators.test.ts tests/events.repository.test.ts` | **PASS** — 2 suites, 39 tests |
| `npm --prefix frontend test -- src/test/services/assignment-contracts.test.ts` | **PASS** — 1 file, 12 tests |
| `npm --prefix frontend run typecheck` | **PASS** |
| `VITE_API_BASE_URL=https://event-ticket-booking-system-r366.onrender.com/api npm --prefix frontend run build` | **PASS** |
| Render YAML validation with Ruby | **PASS** |
| `git diff --check` | **PASS** |

## Production-upgrade implementation verification (2026-12-14)

The following production-oriented features were implemented behind safe
configuration boundaries:

- Razorpay order creation with server-trusted amounts and HMAC signature
  verification.
- Razorpay webhook signature verification and duplicate webhook event
  idempotency.
- Prisma `Payment`, `Ticket`, `EmailNotification`, and
  `PaymentWebhookEvent` models plus a migration applied only to the dedicated
  local test database.
- QR ticket generation, admin verification/check-in, and PDF downloads
  authorized by booking ownership or the admin role.
- Nodemailer configuration and duplicate-safe notification records. SMTP
  delivery is disabled until valid SMTP credentials are supplied.
- Admin analytics for real booking counts, pending payments, successful
  payment revenue, and event-wise bookings.
- Pino structured request logging and `/ready` database readiness checks.
- Frontend payment checkout integration, QR display, PDF download controls,
  and analytics charts.

Actual verification:

| Command/check | Result |
| --- | --- |
| `npm --prefix backend test -- --runInBand` | **PASS** — 22 suites, 202 tests |
| `npm --prefix backend run test:integration -- --runInBand` | **PASS** — 1 suite, 17 PostgreSQL integration tests |
| `npm --prefix backend run build` | **PASS** |
| `cd backend && npx tsc --noEmit && npx prisma validate` | **PASS** |
| `npm --prefix frontend test` | **PASS** — 2 files, 43 tests |
| `npm --prefix frontend run typecheck` | **PASS** |
| `VITE_API_BASE_URL=https://event-ticket-booking-system-r366.onrender.com/api npm --prefix frontend run build` | **PASS**; Vite reported only a bundle-size advisory |
| Prisma migration status against `event_ticket_booking_test` | **PASS** — database schema up to date |

Razorpay and SMTP credentials are intentionally not present. The application
returns `PAYMENT_NOT_CONFIGURED` or keeps email delivery disabled until valid
test-mode credentials are supplied. No external payment, webhook, or email
transaction was run.

The integration test target was verified without displaying connection
credentials: `TEST_DATABASE_URL` points to local `event_ticket_booking_test`,
distinct from local `DATABASE_URL` database `event_ticket_booking`. After the
suite, counts were zero for temporary integration users, events, and related
bookings. The suite logs `Unhandled request error` during its expected
transaction-failure test; all 17 tests pass.

The combined exact-date/range regression was observed failing before the
implementation fix: the validator rejected a valid combination. The
repository also ignored the range whenever `date` was present. After changing
the validator to accept both and applying the intersection of their UTC day
bounds, the targeted command
`npm --prefix backend test -- --runInBand tests/events.validators.test.ts tests/events.repository.test.ts`
passed 2 suites and 39 tests.

The changed/untracked text-file scan found no live API keys, private keys,
JWTs, or production credentials. False positives were test-only generated
JWT secrets, non-routable example addresses, and the canonical public Copilot
co-author address. The transcript contained temporary test passwords,
personal email references, and local account paths; those were redacted from
the derivative. Visual review of the new screenshots found no populated
credentials or personal customer data; screenshot captures are synthetic and
several are partial.

Verification in the isolated PR candidate after resolving the first Sourcery
review findings (historical snapshot; current local-worktree checks are listed
in the current-worktree verification section above):

| Command | Result |
| --- | --- |
| `cd backend && npm test -- --runInBand` | **PASS** — 20 suites, 196 tests |
| `cd backend && npm run test:integration` | **PASS** — 1 suite, 17 PostgreSQL integration tests |
| `cd backend && npm run prisma:generate` | **PASS** — generated ignored Prisma client required by the clean worktree |
| `cd backend && npx tsc --noEmit -p tsconfig.test.json` | **PASS** |
| `cd backend && npm run build` | **PASS** |
| `cd backend && npx prisma validate` | **PASS** |
| `cd backend && npm test -- --runInBand tests/events.validators.test.ts` | **PASS** — 1 suite, 32 tests |
| `cd frontend && npm test` | **PASS** — 2 test files, 42 tests |
| `cd frontend && npm test -- src/test/services/assignment-contracts.test.ts` | **PASS** — 1 file, 11 tests |
| `cd frontend && npm run typecheck` | **PASS** |
| `cd frontend && VITE_API_BASE_URL=https://event-ticket-booking-system-r366.onrender.com/api npm run build` | **PASS** |
| `ruby -e 'require "yaml"; YAML.load_file("render.yaml"); puts "render.yaml valid"'` | **PASS** |
| `git diff --check` | **PASS** |

The candidate's first backend test/typecheck attempt could not find the
ignored generated Prisma client. Running `npm run prisma:generate` resolved
that clean-worktree setup issue. A later integration run used the guarded
local `TEST_DATABASE_URL` and `JWT_SECRET`; all 17 integration tests passed,
with cleanup verified on the dedicated test database.

## Follow-up verification (2026-12-14, pre-merge snapshot)

Before the first candidate push, these targeted regressions were run:

| Command/check | Result |
| --- | --- |
| `cd backend && npm test -- --runInBand tests/assignment-routes.test.ts tests/events.validators.test.ts tests/events.repository.test.ts tests/cors.test.ts` | **PASS** — 4 suites, 54 tests |
| Live backend `GET /health` | **PASS** — HTTP 200 |
| Live backend `GET /api/events` | **PASS** — HTTP 200 |
| Live backend `GET /api/events/search` | **FAIL at this snapshot** — HTTP 404 before deployment; post-merge check now passes above |

At the initial comparison, `origin/master` was `aaebda9` and
`origin/assignment-api-compatibility` was `94aa770`. Draft PR #1 changed five
backend files (`app.ts`, booking controller/routes, event controller/routes)
and contains no regression tests. The local worktree has equivalent route
functionality with separate authenticated event-booking routing and stricter
payload normalization, plus date-range validation/repository/frontend
changes, PUT CORS support, regression tests, UI updates, docs, and screenshots.
The changes overlap the PR's five backend files. A separate worktree was
created from the PR head, the local patch was applied with three-way context,
and seven conflicts were resolved by retaining the reviewed local
implementations and updated documentation. No conflicts remain. The original
`master` branch remains at `350725b`; its dirty changes and intended
documentation updates are preserved and unstaged.

`cd backend && npm test -- --listTests` lists the normal unit/route suites and
excludes `bookings.postgres.test.ts`. `cd backend && npm run test:integration
-- --listTests` selects only that PostgreSQL integration suite.
## Pull request review follow-up

The first pushed candidate commit, `8cdd370`, passed the Sourcery review
check, which raised three comments. Two findings were fixed in follow-up
commit `f6ba4c1`, which is included in the merged PR, and verified with
regression coverage:

- The frontend falls back to the existing event list, booking, booking
  history, PATCH update, and seat-add routes when a newer endpoint is absent.
  Date filtering is applied client-side for the legacy event list. Structured
  resource 404s and non-404 errors are propagated rather than triggering a
  fallback. The isolated PR candidate's assignment-contract suite passed 11
  tests; the current uncommitted suite has 12 tests and covers this structured
  404 regression.
- `validateEventQuery` now accepts exact-date and date-range filters together;
  the validator suite passes 32 tests.

The idempotency comment is not implemented in this assessment change. Safe
deduplication of both bookings and admin seat additions needs a persisted
idempotency-key contract and database migration, neither of which is part of
the assignment API contract. This limitation was disclosed in the PR thread
and is not represented as fixed.

Before the follow-up push, these fixes were isolated to the candidate
worktree; PR #1 was then updated and merged. The original local `master`
worktree remains preserved.

## Assessment source and first-commit date

The four-page `Event Ticket Booking System Incubyte Assessment.pdf` was read
locally and its requirements are mapped in [`SUBMISSION_CHECKLIST.md`](SUBMISSION_CHECKLIST.md).
Its PDF metadata creation date is 2026-12-10. The initial project commit
`19ead41` is dated 2026-12-11 18:34:42 +05:30. The PDF creation date is not
proof of when the assessment was received, so the requirement that the first
commit postdate receipt cannot be confirmed without the actual delivery
timestamp.

The PostgreSQL integration suite uses the guarded `TEST_DATABASE_URL`, which
must identify a dedicated local test database. It does not fall back to
`DATABASE_URL`; the safety guard rejects Render hosts and a test target that
matches the configured application database. Its cleanup uses only IDs
recorded when the tests create their temporary users, events, and bookings.
The configured application and test URLs were verified to target localhost;
the test database is `event_ticket_booking_test`, distinct from the local
development database. The suite did not contact or modify production. After
the latest integration run, cleanup verification returned **0 test users, 0
test events, and 0 related bookings** in the dedicated test database.

The integration suite intentionally exercises an unexpected persistence
failure, so its successful run includes an `Unhandled request error` log from
the application error handler.

## Live application verification (2026-12-13, pre-merge baseline)

Checks were performed against the deployed services on 2026-12-13:

| Check | Result |
| --- | --- |
| Frontend root | **PASS** — HTTP 200; the deployed app rendered. |
| Backend `/health` | **PASS** — HTTP 200 with `{"status":"ok"}` after the free service completed its cold start. |
| Upcoming events | **PASS** — `GET /api/events` returned HTTP 200 with two events; the deployed frontend rendered both. |
| Deployed event search | **PASS, frontend behavior only** — searching for “Winter Jazz Showcase” reduced the visible results to one matching event. |
| Assessment search API route | **FAIL at this pre-merge baseline** — `GET /api/events/search` returned HTTP 404. The post-merge route now returns HTTP 200; see the current-status section above. |
| Event details | **PASS** — a public detail page rendered event metadata, ticket price, availability, and the sign-in-to-book control. No booking was submitted. |
| Login and registration pages | **PASS** — both forms rendered in the deployed UI. |
| Registration submission | **PASS** — a synthetic `@example.invalid` account was submitted and the app displayed “Your account is ready. Sign in to continue.” |
| Deployed login submission | **NOT TESTED** — browser automation raised `ReferenceError: URL is not defined` after registration and before sign-in; generated credentials were not retained or emitted. A separate local test-database UI login was verified below. |
| Anonymous cancellation | **PASS** — a cancellation request for a random, nonexistent booking ID returned HTTP 401. No booking was changed. |
| Valid booking, booking history, owner cancellation, seat decrement/restoration | **BLOCKED** — no event was identified as dedicated test data, and no dedicated admin test access was available to create one. Existing production events were not booked or modified. |
| Invalid quantity and sold-out rejection | **NOT TESTED** — no authenticated test flow or dedicated sold-out test event was available. |

One synthetic test account was created during registration. Its email uses
the `copilot-live-check-*@example.invalid` pattern; its password was not
printed or recorded. It was not used for a booking. Cleanup is **BLOCKED**:
the available `backend/.env` targets localhost development/test databases,
and no Render admin session or production database connection is available.
The exact account was not looked up or deleted; no existing account, event,
or booking was changed. Do not query the local databases as a substitute for
the production record.

At the time of this pre-merge baseline, no deployment, commit, push, or
production event/booking modification had been performed. The post-merge
read-only checks now verify the deployed search API and frontend filtering,
but not a complete deployed booking journey. The live page also logged that
`frame-ancestors` is ignored in a `<meta>` CSP; the deployed response's HTTP
security headers were verified in the current read-only check to provide
`frame-ancestors 'none'` and `X-Frame-Options: DENY`.

## Local lifecycle verification

Because production test-event/admin access is unavailable, a browser-driven
frontend and API lifecycle was run against a backend explicitly pointed at
the guarded local `event_ticket_booking_test` database. The frontend used its
Vite same-origin API proxy. Only three clearly named local test events and
three synthetic local test accounts were created; the accounts, events, and
their two booking records were deleted after verification, and exact-ID/email
checks returned zero remaining test records.

The local UI and API flow verified:

- The owner account registered and logged in through the frontend; the
  authenticated session was present and matched the test account.
- The frontend displayed the valid event with two seats. Booking one ticket
  displayed the booking confirmation and the owner's booking history showed
  the confirmed one-ticket booking.
- A separately authenticated test user could not cancel the owner's
  booking. The API returned **HTTP 404 `BOOKING_NOT_FOUND`** (the endpoint
  hides another user's booking); that user's booking list remained empty and
  availability remained one.
- The owner cancelled through the frontend. The booking displayed
  **CANCELLED**, available seats returned from one to the original two, and
  the count did not exceed the event capacity. A second cancellation was
  rejected with **HTTP 409 `BOOKING_ALREADY_CANCELLED`**.
- Invalid quantity zero returned **HTTP 400 `VALIDATION_ERROR`**. Attempts
  to book the seeded past and sold-out events returned **HTTP 409
  `EVENT_STARTED`** and **HTTP 409 `INSUFFICIENT_SEATS`**, respectively.
  The sold-out detail page displayed its disabled booking control; the past
  event detail page displayed “Event not found” and no booking form.

Two one-seat booking/cancellation cycles were completed against the local
test event while correcting the browser harness; both were cancelled and
inventory was restored. The local test accounts/events/bookings were cleaned
up after the checks. No production data was involved.

All 17 PostgreSQL integration tests also passed. They cover valid booking
persistence and price, seat decrement, invalid quantities, past-event
rejection, unavailable and sold-out inventory, per-user booking listing,
another user's/admin's cancellation rejection, owner cancellation,
cancellation after event start, double cancellation, seat restoration,
concurrency, and transaction rollback. The sold-out regression test added
for this run verified zero bookings and unchanged inventory with
`availableSeats` not exceeding `totalSeats`.

The current frontend suite passed 43 tests, including client quantity
validation, disabled booking controls for sold-out and started events, and
legacy-route fallbacks only when assignment routes are absent. These local UI,
API, database, and automated checks do **not** establish a successful booking
against the deployed production service.

The pre-review local regression snapshot also verified the
assignment-compatible API contracts and inclusive UTC `startDate`/`endDate`
search filters. Backend
route/repository/validator tests cover the canonical booking `{ tickets }`,
add-seats `{ seats }`, search `/events/search`, update `PUT /events/:id`,
and booking-history `/bookings/me` contracts while retaining legacy
compatibility. Frontend contract tests cover the corresponding client routes
and payloads. A PUT CORS preflight regression test passed. The added
date-range, contract, and preflight regressions were observed failing before
their fixes and passing afterward. That earlier snapshot had 36 frontend and
195 backend tests. The later isolated PR-candidate snapshot had 42 frontend
and 196 backend tests. The production-upgrade worktree passes 43 frontend and
202 backend tests, recorded in the implementation verification section above.

The local responsive check measured a 320 CSS-pixel viewport without
horizontal overflow. This is a local browser check, not a deployed-device
matrix.

The local browser run produced seven new E2E screenshots: `login-page-e2e.png`,
`event-listing-e2e.png`, `event-details-e2e.png`,
`booking-confirmation-e2e.png`, `my-bookings-e2e.png`,
`my-bookings-cancelled-e2e.png`, and `admin-dashboard-e2e.png`. They depict
local synthetic data only and are not deployed-production evidence. Visual
review found that several captures are partial or clipped; they are
illustrative only and do not independently prove a complete flow.
A separate timestamped registration screenshot is also present; it has blank
fields, duplicates the existing registration evidence, and is not referenced
as an independent test result.

## AI conversation evidence inventory

- [`prompts/copilot-session-transcript.md`](prompts/copilot-session-transcript.md)
  is a sanitized derivative with 67 exchange sections. Local account paths,
  personal email addresses, and temporary test passwords were redacted. The
  raw source export is absent, so completeness and fidelity cannot be
  independently verified from this repository.
- [`prompts/chatgpt-context-record.md`](prompts/chatgpt-context-record.md) is
  a summary of accessible ChatGPT context, not an original transcript or
  official account export.
- `prompts/copilot-original-export.json` is absent intentionally and must not
  be restored or published. No official ChatGPT export or complete original
  ChatGPT project transcripts are included.
- See [`prompts/README.md`](prompts/README.md),
  [`AI_USAGE.md`](AI_USAGE.md), and
  [`AI_EVIDENCE_CHECKLIST.md`](AI_EVIDENCE_CHECKLIST.md) for the disclosure
  and remaining user requirements.
- The transcript derivative was scanned for secrets and personal-data
  indicators. Test credentials, personal email addresses, and local account
  paths found in the derivative were redacted. No live credentials are
  reported as included.

## Git co-author trailer audit (pre-merge snapshot)

At the time of this report, local `master` is at `350725b` and is four commits
behind `origin/master` (`aaebda9`); it has no commits ahead. The published
`origin/master` history contains 13 commits. Seven include the canonical
Copilot trailer
`Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`:

- `350725b` — `test: secure PostgreSQL integration test configuration`
- `a3df1ff` — `security: use shared Redis login rate limiting`
- `a6c963e` — `security: add frontend CSP fallback`
- `0561a74` — `security: harden authentication and production release`
- `b29dbed` — `feat: complete event history and deployment preparation`
- `118d1ec` — `feat: add secure production admin bootstrap`
- `49ab307` — `feat: complete event ticket booking system`

Six published commits have no co-author trailer:

- `19ead41` — `chore: initialize event ticket booking project structure`.
  The local conversation records the assistant creating this commit, so AI
  assistance is established; its trailer is missing.
- `5f372a9` — `fix: add health endpoint for Render deployment`. A related
  Copilot task exists, but the available commit evidence does not establish
  exactly how much of this commit was AI-assisted; attribution is therefore
  not assumed.
- `4251cf0` — `docs: update final verification report`.
- `b7949b4` — `docs: align submission checklist with verified status`.
- `6149c69` — `docs: clarify remaining assignment evidence`.
- `aaebda9` — `docs: list available application screenshots`.

AI involvement for the four listed documentation commits is not established
by the available commit evidence; no attribution is inferred from their
messages or author identity. All seven existing trailer blocks have one
blank line before the trailer, not two. No published commit was amended or
rewritten. Local-only `refs/agents/...` contain agent-host checkpoint
snapshots; these are not part of the published branch history.

At this pre-merge snapshot, the draft [PR #1](https://github.com/nitishrudra3510/event-ticket-booking-system/pull/1),
“WIP: Align REST API with Incubyte assignment routes,” remains open and
unmerged. Its head is `94aa770`; its base was `aaebda9`. The local worktree
contains additional uncommitted changes and is not synchronized to either
the draft PR head or `origin/master`. No merge, pull, commit, or push was
performed. The draft branch then added six commits, all without co-author trailers:
`e9b5d01`, `7ec7b56`, `b35d9ea`, `36a0a42`, `233ab85`, and `94aa770`.
The available commit metadata does not establish AI involvement for these
commits, so no attribution is inferred.

For future commits, add a co-author trailer only when Copilot actually
assisted, using its verified identity and two blank lines before the
trailer. Human-only commits should not receive AI attribution. The two
historical trailer gaps remain unchanged because rewriting published
history was prohibited. The PR was later merged; see the current post-merge
audit below.

Non-destructive format example (documentation only; no commit was created):

```text
chore: example change


Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
```

## Git history after PR merge (2026-12-14)

The published `master` history now contains 22 commits and points to merge
commit `0c64ecb`. Nine commits contain a Copilot co-author trailer: the
seven pre-existing trailer-bearing commits, `8cdd370`, and `f6ba4c1`.
`f6ba4c1` has the required two blank lines before the trailer; `8cdd370`
has one blank line. The seven pre-existing trailer-bearing commits also
have one blank line. These commits were not rewritten.

Thirteen commits have no trailer: `19ead41`, `5f372a9`, four documentation
commits on the original `master`, six pre-existing commits from the PR
branch, and merge commit `0c64ecb`. AI assistance is established for
`19ead41`, so its missing trailer remains a known historical gap. The
available evidence does not establish AI involvement for `5f372a9`, the
four documentation commits, or the six pre-existing PR-branch commits; no
attribution is inferred. Merge commit `0c64ecb` was generated by GitHub for
the authorized PR merge; no separate AI co-author attribution is assigned
to that integration commit.

## Git history after documentation PR #2

The published `origin/master` at `fbed3a8` contains 25 commits: 11 have a
Copilot co-author trailer and 14 do not. Three trailer-bearing commits have
two blank lines before the trailer; eight have one. The 14 without trailers
include the PR #1 merge `0c64ecb`, the PR #2 merge `fbed3a8`, six existing
PR-branch commits, four original documentation commits, `19ead41`, and
`5f372a9`. AI involvement is established for `19ead41` but not for
`5f372a9` or the previously identified documentation/PR-branch commits.
No published history was changed.

## Remaining manual requirements

- Export and review the original project ChatGPT and Copilot conversations.
- The raw Copilot JSON export is intentionally absent from the repository;
  provide original exports privately if the assessment requires them, and do
  not publish the raw file.
- Add the author's own AI-impact reflection in their own words; none is
  included or invented here.
- A trusted operator with Render admin/database access must locate the
  account matching both `name = 'Copilot Submission Verification'` and
  `email LIKE 'copilot-live-check-%@example.invalid'`, confirm it was created
  by this verification and has no bookings or other owned data, delete only
  that exact account, and verify it is absent. Do not delete based on the
  pattern alone.
- Provide access to a dedicated admin test account or create a clearly
  identified test event in an authorized staging/production test environment
  to verify the deployed booking, history, owner-cancellation, and
  seat-restoration flow. Existing customer events must not be used.
- The historical trailer omissions cannot be corrected without rewriting
  published commits; keep the history unchanged and disclose the established
  missing trailer and the commits whose AI involvement is unknown.
- Confirm the assessment receipt date from the original message or submission
  instructions before asserting that the initial commit date satisfies any
  receipt-relative history requirement.
