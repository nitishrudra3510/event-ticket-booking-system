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
  event start; cancellation status, seat restoration, and duplicate
  cancellation behavior passed local checks.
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
- [x] Screenshots in `screenshots/` show actual local application screens and
  clearly synthetic local test data; they are not production screenshots.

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
- [ ] AI trailer audit: the merged history contains 22 commits. Nine have
  Copilot trailers; only `f6ba4c1` uses two blank lines. `8cdd370` has one
  blank line; seven older trailers also have one. Thirteen commits have no
  trailer; `19ead41` is established AI-assisted, while involvement in
  `5f372a9`, four original documentation commits, and six pre-existing PR
  commits is unestablished. Published history was not rewritten.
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
- [ ] Original AI history is missing. `prompts/` contains only an inventory
  README, not complete ChatGPT/Copilot exports. Export every assessment
  conversation in original form, or provide complete copies if a tool cannot
  export it; redact only credentials/private data.
- [x] A public GitHub repository exists. The original local `master` remains
  at `350725b` with its user changes preserved; published `master` now
  contains the merged work.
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
