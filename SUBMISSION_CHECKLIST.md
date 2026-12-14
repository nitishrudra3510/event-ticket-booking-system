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

**Deployment caveat:** the deployed frontend and public listing load, but the
deployed backend currently returns HTTP 404 for `GET /api/events/search`.
The compatible route and other changes are local/unmerged and have not been
deployed. Do not treat this local pass as a production pass.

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

- [x] Focused route, date-range, CORS, and disabled-booking regressions were
  added before their fixes; they were observed failing before the relevant
  implementation and passing afterward.
- [ ] The published commit history does not show a complete
  Red-Green-Refactor sequence; the current local regression changes are
  uncommitted. Do not fabricate retrospective commits.
- [x] Backend/frontend tests, TypeScript checks, builds, Prisma validation,
  and YAML parsing passed; no `.only` or `.skip` test markers were found.
- [x] Existing project history and descriptive commit messages were reviewed.
  No history was rewritten.
- [ ] AI trailer audit: seven published `origin/master` commits have a Copilot
  trailer; `19ead41` has established AI assistance but no trailer. AI
  involvement is unestablished for `5f372a9`, four later documentation
  commits, and six commits on the open draft PR branch; none has a trailer.
  The seven existing trailers have one blank line before them, not the
  assessment's requested two.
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
- [x] A public GitHub repository exists and is reachable read-only. The
  original local `master` remains four commits behind `origin/master`; the
  reconciled candidate's first commit was pushed to the PR branch as
  `8cdd370`.
- [x] A separate candidate worktree was created from PR #1 head `94aa770`.
  The preserved local patch was reconciled there; all 38 intended changed
  paths are included and no conflicts remain.
- [x] PR #1's title/body were updated and the draft was marked ready. Its first
  Sourcery check completed successfully but left three review threads. Two
  findings are fixed in the candidate; the idempotency limitation is
  documented for the reviewer.
- [ ] Push the verified review follow-up, complete the PR review, and merge.
  Then deploy and recheck the live API; `GET /api/events/search` returned HTTP
  404 before deployment.
- [ ] Confirm the original assessment receipt date to verify the requirement
  that the first repository commit postdate receipt; the local checkout alone
  does not establish when the PDF was received.
- [ ] The optional live app is deployed and responds, but the assessment
  search API route and full deployed booking lifecycle remain unverified.

## Final safety

- [x] Test database is a dedicated local PostgreSQL database; the integration
  suite cleaned up its own test records.
- [x] No production event or booking was changed.
- [x] No `.env` or credential file is tracked; only `.env.example` files are
  tracked.
- [x] The original `master` worktree remains preserved and unstaged; the
  verified candidate's first commit is on the PR branch and review follow-up
  changes remain isolated there.
- [ ] Update the documentation again with the actual merge, deployment, and
  live-endpoint results after those actions complete.
