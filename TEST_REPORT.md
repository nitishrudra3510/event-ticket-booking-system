# Test Report

This report distinguishes results rerun during Step 9 from live integration
results previously reported for Step 8.

## Step 9 verification rerun

The following commands completed successfully:

| Command | Result |
| --- | --- |
| `npm --prefix frontend test` | **PASS** — 1 test file, 20 tests |
| `npm --prefix backend test -- --runInBand` | **PASS** — 9 suites, 112 tests |
| `npm --prefix frontend run typecheck` | **PASS** |
| `npm --prefix frontend run build` | **PASS** |
| `npm --prefix backend run build` | **PASS** |
| `cd backend && npx tsc --noEmit -p tsconfig.test.json` | **PASS** |
| `cd backend && npx prisma validate` | **PASS** |
| `git diff --check` | **PASS** after the documentation edits |

After these tests completed, the configured PostgreSQL database was queried
without printing connection details. Current counts were **0 users, 0 events,
and 0 bookings**.

No focused or skipped test declarations (`.only` / `.skip`) were found in the
backend or frontend test directories.

## Previously reported Step 8 results

The Step 8 work previously reported these results, which the applicable
automated checks were rerun for Step 9 above:

- Frontend: 20 tests passed.
- Backend: 112 tests passed.
- Frontend TypeScript check and production build passed.
- Backend production build passed.
- `git diff --check` passed at the time.

The previously reported live end-to-end integration flow passed through the
frontend Vite proxy. It covered temporary registration and login, public event
listing and search/filter requests, admin event create/update/seat-add/delete,
multiple-ticket booking and server-calculated total, seat reduction and
restoration, My Bookings, repeated cancellation rejection, booking ownership,
normal-user restrictions on admin operations, and protected-route behavior.
Temporary test records were cleaned up, and the reported final database counts
were 0 users, 0 events, and 0 bookings.

That live end-to-end flow was **not rerun during Step 9**; this step changed
documentation only. The database count query above is a current read-only
check, not a rerun of the integration flow.
