# Incubyte Assessment Verification Checklist

Source reviewed: `Event Ticket Booking System Incubyte Assessment.pdf`
(four pages, in the local Downloads folder). `[x]` means verified in local
code/tests or through the stated browser check; it does not imply the
uncommitted changes are deployed. See [`TEST_REPORT.md`](TEST_REPORT.md) for
commands, counts, and evidence.

## Backend API and business rules

- [x] Node.js, TypeScript, Express, and a persistent PostgreSQL database are
  used; Prisma schema and migrations are checked in.
- [x] `POST /api/auth/register` and `POST /api/auth/login` register users and
  issue token-based authentication; local route tests and UI flow passed.
- [x] `POST /api/events` is protected for administrators; creation is
  covered by route tests and local admin UI verification.
- [x] `GET /api/events` returns upcoming events; local tests and live public
  listing passed.
- [x] `GET /api/events/search` supports name, venue, category, inclusive date
  range, and price filters; local API/UI tests passed.
- [x] `PUT /api/events/:id` and `DELETE /api/events/:id` require admin
  authorization; local route tests passed.
- [x] `POST /api/events/:id/book` accepts `{ "tickets": n }`; authentication,
  validation, booking persistence, price totals, and seat decrement passed
  local route/integration/UI checks.
- [x] `POST /api/events/:id/add-seats` accepts `{ "seats": n }` and requires
  an administrator; local route and admin UI checks passed.
- [x] `GET /api/bookings/me` returns the authenticated user's bookings; local
  route and UI checks passed.
- [x] `POST /api/bookings/:id/cancel` allows only the booking owner before
  event start for eligible unpaid bookings; successfully paid bookings require
  the separate admin refund workflow. Cancellation status, seat restoration,
  and duplicate cancellation behavior passed local checks.
- [x] Events have unique IDs and event codes, name/title, venue, category,
  date/time, ticket price, and seat capacity.
- [x] Duplicate event codes are rejected on create/update; invalid ticket
  counts and insufficient seats are rejected without changing inventory.
- [x] Past events cannot be booked; concurrent booking checks preserve
  inventory/capacity; booking totals reflect the ticket price at booking.
- [x] Owner-only cancellation, cancellation before event start, no double
  cancellation, cancelled status, and exact seat restoration are covered.
- [x] Error responses and authorization are exercised in route and service
  tests. CORS preflight permits the required `PUT` method.
- [x] Razorpay order/signature/webhook primitives and idempotency records are
  implemented without live credentials. Unpaid reservations expire after
  15 minutes; late captures for cancelled bookings are flagged for refund.
- [x] Each purchased seat receives an individual ticket QR; admin
  verification/check-in and authorized PDF downloads are implemented.
  External provider and browser-download verification remains outstanding.
- [x] Verified payment, cancellation, payment failure, and refund transitions
  enqueue idempotent email records transactionally. Paid-booking confirmation
  is sent only after capture verification. A bounded retry worker is covered
  with mocked SMTP; real SMTP delivery remains unverified.
- [x] Admin analytics and frontend charts use real database aggregates;
  no fake values are used.

**Deployment evidence:** after PR #1 was merged, the live frontend and backend
both loaded successfully. `GET /api/events/search` returned HTTP 200 with the
expected event-list response, and the deployed UI search and event-details
flow were exercised read-only. Registration/login submissions and the
production booking/cancellation lifecycle remain unverified.

## Frontend

- [x] React SPA uses HTML, CSS, Tailwind, and React; registration and login
  forms are present.
- [x] Homepage displays upcoming events and provides search/filter controls.
- [x] Event details support choosing a ticket quantity and booking.
- [x] Booking is disabled for sold-out and already-started events.
- [x] “My Bookings” lists the signed-in user's bookings and offers cancellation
  only when eligible.
- [x] Admin UI supports event create, update, delete, and seat addition.
- [x] Local browser flow verified registration/login, search, booking, booking
  history, cancellation, and inventory changes. A 320 CSS-pixel viewport had
  no horizontal overflow; this is not a full device/browser matrix.
- [x] Screenshots in `screenshots/` show local application screens and
  synthetic local test data; they are not production screenshots. Visual
  review found several new captures are partial or clipped, so screenshots
  are illustrative rather than standalone verification evidence.

## TDD, code quality, and version control

- [x] The new combined-date and legacy-route fallback regressions were
  observed failing before their fixes and passing afterward. Broader
  project-wide Red-Green-Refactor evidence is incomplete.
- [ ] The published commit history does not show a complete
  Red-Green-Refactor sequence. Do not fabricate retrospective commits.
- [x] Backend/frontend tests, TypeScript checks, builds, Prisma validation,
  and YAML parsing passed; no `.only` or `.skip` test markers were found.
- [x] Existing project history and descriptive commit messages were reviewed.
  No history was rewritten.
- [ ] AI trailer audit: published `master` at `fbed3a8` contains 25 commits;
  11 have Copilot trailers and 14 do not. Three trailer blocks have two blank
  lines; eight have one. `19ead41` is established AI-assisted but lacks a
  trailer. AI involvement in `5f372a9` and the identified documentation and
  PR-branch commits is unestablished. Published history was not rewritten.
- [ ] The author must be prepared to discuss AI use in an interview.

## Required documentation and submission deliverables

- [x] `README.md` explains the project and local setup/run steps for backend
  and frontend.
- [x] `README.md` contains the required “My AI Usage” section and identifies
  ChatGPT and GitHub Copilot and their development uses.
- [ ] Add the author's own reflection on how AI affected their workflow; it
  is intentionally not fabricated here.
- [x] `README.md` links the available local screenshots and distinguishes
  them from production evidence.
- [x] `TEST_REPORT.md` records test/build results, local lifecycle evidence,
  live checks, blockers, and Git/export status.
- [x] Latest local security/regression audit verification passed: backend
  25 suites / 242 tests, PostgreSQL integration 18 tests, frontend 2 files /
  49 tests, backend/frontend builds and type checks, Prisma validation,
  test-database migrations, and `git diff --check`. Mocked SMTP tests cover
  notification retries; external SMTP/Razorpay remain unverified. See
  `TEST_REPORT.md` for exact commands and limitations.
- [x] A regression for combining exact date with a date range was observed
  failing before the fix and passed afterward.
- [x] Live read-only recheck on 2026-12-14 returned HTTP 200 for frontend,
  backend health, event listing, and event search. The current event/search
  responses contained zero upcoming matches; no production writes were made.
- [x] `prompts/` contains a sanitized Copilot transcript derivative and a
  ChatGPT context summary. Neither is an original export. The Copilot raw JSON
  is intentionally absent; do not restore or publish it.
- [ ] Official ChatGPT and complete original Copilot exports remain
  unavailable. Provide original records privately if the assessment requires
  them; do not substitute summaries for exports.
- [x] `AI_USAGE.md`, `AI_EVIDENCE_CHECKLIST.md`, and `prompts/README.md`
  accurately describe the available evidence and its limits.
- [x] The deleted `prompts/AI_CHAT_HISTORY_README.md` is replaced by
  `prompts/README.md`; current documentation references point to the
  replacement, and its useful export-search and manual-export details have
  been preserved.
- [x] The deleted `screenshots/login-page.png` was a misleading registration
  screenshot and is not used as a login image. References were corrected;
  `login-page-e2e.png` is explicitly identified as a partial sign-in capture.
- [x] The public GitHub repository contains the merged PRs; branch
  `final-submission-review` is based on `fbed3a8`, matching `origin/master`.
- [x] The prior conflict-resolution review found no remaining conflict
  markers. This audit confirms there are no staged or unmerged paths; it did
  not stage, commit, push, or merge any changes.
- [x] A separate candidate worktree was created from PR #1 head `94aa770`.
  The preserved local patch was reconciled there; the merged PR contains 39
  reviewed paths and no conflicts remain.
- [x] PR #1 was updated, marked ready, reviewed, and merged as
  `0c64ecbef6b011d7c7961ab8730f9b18303eaf04`. Sourcery's two actionable
  findings were fixed; the idempotency request was explicitly documented as
  a scoped follow-up and its thread resolved.
- [x] Render deployment completed automatically. Live frontend, backend
  health, event listing, and `GET /api/events/search` were verified after
  deployment.
- [ ] The deployed registration/login and booking/cancellation lifecycle
  still require a dedicated authorized test account and event.
- [ ] Confirm the original assessment receipt date to verify the requirement
  that the first repository commit postdate receipt; the local checkout alone
  does not establish when the PDF was received.
- [x] The live app and assessment search API route are verified. The deployed
  booking lifecycle remains unverified because safe production test access
  was unavailable.

## Final safety

- [x] Test database is a dedicated local PostgreSQL database; the integration
  suite cleaned up its own test records.
- [x] No production event or booking was changed.
- [x] The post-merge read-only checks created or modified no production
  account, event, or booking. An earlier live registration check created a
  synthetic account that remains undeleted; cleanup is blocked pending Render
  admin/database access (see `TEST_REPORT.md`).
- [x] No `.env` or credential file is tracked; only `.env.example` files are
  tracked.
- [x] The original `master` worktree remains preserved and unstaged; no
  production account, event, or booking was modified in this run.
- [x] `TEST_REPORT.md` and this checklist record post-merge deployment
  evidence and remaining blockers. The README points to the test report.

## Remaining production-readiness blockers

- [x] Pending-payment expiry and seat restoration are implemented and covered
  by unit tests. Verify the scheduled job in a deployed staging environment.
- [x] Full refunds, admin refund review, and late-capture refund-required
  tracking are implemented and locally tested. Partial refunds remain
  unsupported; ambiguous provider outcomes stay pending to prevent duplicate
  refunds. Admins can reconcile provider refund status without creating a
  second refund; live provider reconciliation remains unverified.
- [x] Separate per-attendee ticket QR generation and check-in are implemented
  and covered by tests.
- [x] Wire transactional notification outbox records into verified payment,
  cancellation, payment failure, and refund transitions; bounded retry and
  webhook deduplication have local test coverage.
- [ ] Verify Razorpay refunds, payment/webhook idempotency, and SMTP behavior
  using dedicated test credentials. No provider credentials or external
  integration test were used in this audit; ambiguous refunds need operator
  reconciliation, and SMTP delivery is at-least-once across process crashes.
- [ ] Complete staging verification after external configuration is available.
  No staging deployment is approved or claimed by the current audit.
