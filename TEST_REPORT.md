# Test Report

## Latest verification (13 December 2026)

The following results were reported after the final local verification run:

| Area | Result |
| --- | --- |
| Backend unit/API tests | **PASS** — 20 suites, 187 tests |
| PostgreSQL integration tests | **PASS** — 17 tests |
| Frontend tests | **PASS** — 31 tests |
| Backend test TypeScript check | **PASS** |
| Backend production build | **PASS** |
| Prisma schema validation | **PASS** |
| Frontend TypeScript check | **PASS** |
| Frontend production build | **PASS** |
| Git whitespace/diff check | **PASS** |

The PostgreSQL integration tests used a dedicated local test database named
`event_ticket_booking_test`. They did not use the production database.

## Local end-to-end booking lifecycle

A local backend and frontend were run against the isolated test database. The
following user flows and business rules were verified:

- User registration and login through the local application.
- Booking tickets from the event UI and seeing the booking in My Bookings.
- Seat inventory decreases when a booking succeeds.
- A different user cannot cancel another user's booking.
- Invalid booking quantities are rejected.
- Booking a past event is rejected.
- Booking a sold-out event is rejected, and its UI booking button is disabled.
- The booking owner can cancel an eligible booking.
- Cancellation restores the event's available seats.
- A second cancellation is rejected.
- The seat-capacity invariant is preserved.

Synthetic local test users, events, and bookings were removed after the run;
the cleanup was verified. Both local development servers were stopped.
No production records were changed during this verification.

## Deployment verification boundary

The deployed frontend and backend health endpoint had previously returned
successful HTTP responses. However, the complete registration-to-booking-to-
cancellation lifecycle was **not** rerun against the deployed services during
this final verification. A safe deployed lifecycle check requires a dedicated
staging database, test account, and test event. Real customer bookings must
not be used for testing.

A synthetic production test account from an earlier check was not confirmed
deleted. It requires an authorized review through the hosting provider or
production database administrator. No production database access was available
during the final local verification.

## Scope and evidence

These results describe the latest local automated and browser-based checks;
they do not claim that production booking has been end-to-end verified.
Historical TDD activity should be judged from the actual Git history. The
repository contains nine commits, but the history does not document a complete
Red-Green-Refactor cycle for every feature.

The repository's `screenshots/` folder contains application screenshots.
The `prompts/` folder contains an explanatory AI-usage note, not original
Copilot conversation exports. Original AI transcripts must not be fabricated
or represented by summaries.
