# Submission Readiness Checklist

## Assignment implementation

- [x] React + TypeScript single-page frontend.
- [x] Node.js + Express + TypeScript backend.
- [x] Persistent PostgreSQL database with Prisma schema and migrations.
- [x] User registration and JWT login.
- [x] Admin-only event creation, updating, deletion, and seat additions.
- [x] Upcoming event listing and search/filtering.
- [x] Ticket booking with quantity and inventory validation.
- [x] User-specific booking history and owner-only cancellation.
- [x] Seat inventory restoration after cancellation.
- [x] Past-event and sold-out booking restrictions.
- [x] Backend, PostgreSQL integration, and frontend automated tests.
- [x] README setup, environment, migration, API, deployment, and My AI Usage sections.

## Latest local verification

- [x] Backend unit/API tests: 187 passed across 20 suites.
- [x] PostgreSQL integration tests: 17 passed on the isolated local test database.
- [x] Frontend tests: 31 passed.
- [x] Backend/frontend type checks and production builds passed.
- [x] Prisma validation and Git diff whitespace check passed.
- [x] Local browser booking/cancellation lifecycle verified; test records cleaned up.
- [ ] Full deployed booking lifecycle: not verified against the live deployment.

See [TEST_REPORT.md](TEST_REPORT.md) for scope and limitations.

## Submission evidence still outstanding

- [x] Public GitHub repository: https://github.com/nitishrudra3510/event-ticket-booking-system
- [x] Screenshots folder exists with login, registration, and an empty public event-listing screenshot.
- [ ] Final functional screenshots: booking confirmation, My Bookings, and admin event management are not currently represented in the README screenshots.
- [ ] Original AI chat exports: not present. Add exact original exports or complete copies of the original sessions, as required by the assessment. Do not fabricate or summarize them.
- [ ] Synthetic production test account from an earlier check: deletion was not confirmed; requires authorized hosting/database access.

## Git history and TDD evidence

The public repository contains nine commits. Seven include a Copilot co-author trailer. Two do not:
- `19ead41` — initial project structure.
- `5f372a9` — health endpoint for deployment.

The existing history does not demonstrate a complete Red-Green-Refactor sequence for every feature. Do not rewrite published history or create retrospective commits that falsely imply tests were written before implementation.

## Honest status

Core application functionality and local verification are in place. The outstanding items are assignment evidence and production-access checks, not a reason to rebuild the application. Do not claim these outstanding items are complete.
