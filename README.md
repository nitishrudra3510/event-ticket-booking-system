# Event Ticket Booking System

A full-stack event ticket booking application for discovering upcoming events,
managing event inventory, and booking or cancelling tickets. The project is
organized as independent React and Express applications backed by PostgreSQL.

## Features

### Attendees

- Register and sign in.
- Browse upcoming events and search by name, venue, category, inclusive date
  range, and ticket price range.
- View an event and book available tickets.
- Review personal bookings and cancel an eligible booking.

### Administrators

- Create, update, and delete events.
- Add seats to an event.
- Manage event information such as its code, category, venue, schedule, price,
  and capacity.
- Search and filter event history, browse past and upcoming results, and page
  through matching events.
- Review refund requests requiring action and issue eligible full refunds.

### Payments and tickets

- Payment orders use backend-calculated totals and remain pending until
  provider verification. Unpaid reservations expire after 15 minutes and
  release their seats.
- Signed payment webhooks are deduplicated. A late capture for a cancelled
  booking is flagged for refund and does not issue tickets.
- Each purchased seat receives its own QR ticket; check-in is single-use, and
  ticket PDFs and QR details are restricted to the booking owner or an admin.
- Admins can initiate full refunds. Provider-pending or ambiguous refund
  results require reconciliation; partial refunds are not supported.
- The admin dashboard can reconcile a provider refund status for an existing
  refund without issuing another refund. Live provider reconciliation requires
  Razorpay test credentials and remains unverified locally.

The public registration endpoint always creates a `USER`. There is no public
admin-registration or role-management endpoint; an administrator account must
be provisioned through a trusted operator process.

## Technology

- **Backend:** Node.js, Express 5, TypeScript, Prisma 7, PostgreSQL, JWT,
  bcrypt, Jest, Supertest
- **Frontend:** React 19, Vite 8, TypeScript, Tailwind CSS 4, Axios,
  React Router, Lucide React, Vitest, Testing Library

Use a Node.js release supported by both Vite and Prisma:
`^20.19.0 || ^22.12.0 || >=24.0.0`.

## Repository layout

```text
backend/
  prisma/                 Prisma schema and checked-in migrations
  src/
    auth/                 Registration, login, and authentication
    bookings/             Booking and cancellation APIs
    db/                   Prisma client setup
    events/               Event management and search APIs
    payments/             Payment orders, webhooks, expiry, and refunds
    tickets/              Per-ticket QR, check-in, and PDF APIs
    email/                Email templates and delivery records
    analytics/            Administrator metrics
    http/                 Shared HTTP error handling
    middleware/           JWT and role authorization
  tests/                  Jest and Supertest tests
frontend/
  src/
    components/           Shared UI and route protection
    context/              Authentication state
    pages/                User and administrator pages
    services/             Backend API clients
    test/                 Vitest setup, fixtures, and tests
    types/                Frontend API types
```

## Prerequisites

- A supported Node.js and npm installation.
- PostgreSQL running locally or reachable from the backend.
- A PostgreSQL database for this application.

## PostgreSQL and environment setup

Create the development database (for example, with PostgreSQL's `createdb`
utility):

```sh
createdb event_ticket_booking
```

Alternatively, create a database named `event_ticket_booking` using your
PostgreSQL administration tool. Copy the backend example environment file and
edit the local copy:

```sh
cp backend/.env.example backend/.env
```

Set `DATABASE_URL` to the connection string for your local database and replace
the `JWT_SECRET` placeholder with a random secret of at least 32 bytes. You can
generate a value locally with Node.js:

```sh
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the command's output directly into your local `backend/.env`; do not share
it or commit that file. The checked-in `backend/.env.example` contains
placeholders only. If your database password contains reserved URL characters,
URL-encode them in `DATABASE_URL`.

Set `FRONTEND_URL` to the frontend's exact origin for backend CORS. Local
development explicitly allows `http://localhost:5173` and
`http://127.0.0.1:5173`. In production, configure the frontend's HTTPS origin;
the backend refuses to start in production if `FRONTEND_URL` is missing.
Authentication uses bearer tokens, so CORS does not enable cookie credentials.

Prisma 7 reads its schema and migration configuration from
[`backend/prisma.config.ts`](backend/prisma.config.ts). Install backend
dependencies, generate the client, validate the schema, and apply the existing
migrations:

```sh
npm --prefix backend install
npm --prefix backend run prisma:generate
cd backend
npx prisma validate
npx prisma migrate dev
cd ..
```

The checked-in migrations create and evolve the `User`, `Event`, and `Booking`
tables and their related enums and constraints. Use `migrate dev` for a local
development database; do not reset a database containing data you need.
The inventory migration reconciles existing event seat counts against
confirmed bookings. For production, use only
`npm run prisma:migrate:deploy`; the Render Blueprint configures this as the
backend pre-deploy command. Never use `migrate dev` or a reset command against
a production database.

### Bootstrap the first administrator

The backend has an operator-only bootstrap command; it is not a public API
endpoint. After generating Prisma, run `npm run admin:bootstrap` from
`backend/` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` securely supplied as
environment variables. The command builds the current TypeScript source before
executing, uses the registration password rules and bcrypt hashing, creates an
`ADMIN` only when that email is absent, and leaves any existing account
unchanged. It never prints the password. Do not put credentials directly in a
command or commit them to an environment file.

On Render, do not bootstrap an administrator from the application startup
command. A trusted operator should securely provide `ADMIN_EMAIL` and
`ADMIN_PASSWORD` only for the one-time `npm run admin:bootstrap` command from
the backend service shell, then remove those temporary values. The command
does not print them and does not change an existing account.

For a read-only PrismaPg check of the Render connection and the same
administrator lookup, run `npm run admin:diagnose` from `backend/` with
`DATABASE_URL` and `ADMIN_EMAIL` securely supplied. This diagnostic requires
the URL from the environment, does not load a local `.env`, and never prints
database role names or connection credentials.

### Promote an existing user to administrator

Promotion is a separate, operator-invoked command; it is not an API endpoint
and does not run during startup or deployment. From `backend/`, provide the
target email explicitly and confirm the normalized email in the phrase:

```sh
npm run admin:promote -- --email "<user-email>" --confirm "PROMOTE <normalized-email> TO ADMIN"
```

For example, an address entered as `User@Example.com` must be confirmed as
`PROMOTE user@example.com TO ADMIN`. The command refuses missing or mismatched
confirmation, missing accounts, and accounts whose current role is not `USER`.
It conditionally updates only the role while it remains `USER`; if that role
changes concurrently, the command stops without retrying. It never changes
account details, credentials, or bookings. Review the target and command before
running it from the trusted backend service shell.

## Install and run

Install the applications independently:

```sh
npm --prefix backend install
npm --prefix frontend install
```

Start the backend and frontend in separate terminals from the repository root:

```sh
npm --prefix backend run dev
```

```sh
npm --prefix frontend run dev
```

The backend defaults to port `5000` and binds to `127.0.0.1` in development
(`0.0.0.0` in production). Vite proxies `/api` requests to
`http://localhost:5000`. If that port is in use, configure the backend and proxy
target consistently; for example:

```sh
PORT=5100 npm --prefix backend run dev
```

```sh
API_PROXY_TARGET=http://localhost:5100 npm --prefix frontend run dev
```

The frontend also supports `VITE_API_BASE_URL` when using a non-proxied API
base URL.

Optional production integrations use backend-only environment variables:
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and
`EMAIL_FROM`. The placeholders in `backend/.env.example` must not be replaced
with real secrets in source control. Without Razorpay credentials, order
creation returns `503 PAYMENT_NOT_CONFIGURED`; payment verification is also
unavailable. The backend implements reservation expiry, signed webhook
processing, an admin refund queue, and full-refund requests, but these provider
flows have not been verified with Razorpay test credentials. Refunds that remain
pending after an ambiguous provider response need reconciliation; partial
refunds are not supported. Paid bookings are confirmed by email only after
verified capture; cancellation, payment failure, and refund transitions enqueue
notifications in their database transactions. A
separate worker delivers committed outbox records and retries failures up to
five attempts with bounded backoff; event keys prevent webhook retries from
creating duplicate notifications. SMTP delivery remains disabled until SMTP
configuration is supplied. Delivery was tested with mocked SMTP, not a real
provider. A process failure after an SMTP server accepts a message but before
the outbox records success can still result in at-least-once delivery.

## Tests, type checks, and builds

Run the frontend suite, TypeScript check, and production build:

```sh
npm --prefix frontend test
npm --prefix frontend run typecheck
VITE_API_BASE_URL=https://api.example.test/api npm --prefix frontend run build
```

The `example.test` host above is only a non-production build-validation
placeholder. Use the actual HTTPS backend `/api` URL for a deployable bundle.

Run the backend suite, production TypeScript build, and test-file type check:

```sh
npm --prefix backend test -- --runInBand
npm --prefix backend run build
cd backend
npx tsc --noEmit -p tsconfig.test.json
```

For a production backend process, build first and then start the compiled
application:

```sh
npm --prefix backend run build
npm --prefix backend run start
```

To preview the built frontend locally, run `npm --prefix frontend run preview`
after its production build.

## Render deployment

The root [`render.yaml`](render.yaml) prepares the existing backend Web Service
and frontend Static Site. Both services set `autoDeployTrigger: commit`, so
commits on their connected branch trigger automatic deployments. After a
verified merge, confirm that both deployments complete and test the live API
routes; a successful health check alone is not sufficient. See
[`TEST_REPORT.md`](TEST_REPORT.md) for deployment evidence and outstanding
verification.

The backend service uses root directory `backend`, build command
`npm install --include=dev && npm run prisma:generate && npm run build`, start
command `npm start`, and health check `/health`. Its pre-deploy command is
`npm run prisma:migrate:deploy`; Render requires a paid Web Service plan for
pre-deploy commands. If the service is on a plan without that feature, arrange
for the same migration command to run as a controlled pre-deploy step before
each release. Do not start the app with migrations in its start command.

The frontend service uses root directory `frontend`, build command
`npm install --include=dev && npm run build`, and publish directory `dist`.
The required build variable is `VITE_API_BASE_URL`, set to the HTTPS backend
origin followed by `/api`. Production builds fail when this variable is
missing, non-HTTPS, points at localhost, or is not an `/api` URL. Render
rewrites client-side routes to `/index.html`.

Configure these backend variables in Render without committing their values:

- `DATABASE_URL`: the backend's PostgreSQL connection string, preferably the
  Render database's private/internal URL.
- `JWT_SECRET`: a randomly generated secret of at least 32 bytes. The Blueprint
  asks Render to generate a secret value.
- `FRONTEND_URL`: the exact frontend HTTPS origin (no path or trailing route).
- `NODE_ENV`: `production`.
- `PORT`: supplied by Render; do not set a fixed port.

The Blueprint also pins `NODE_VERSION` to Render's current Node 24 release.
The backend listens on Render's assigned port and binds to `0.0.0.0` in
production. Do not place database credentials or admin credentials in
`render.yaml`; `DATABASE_URL` is intentionally prompted for during Blueprint
setup.

PostgreSQL integration tests require `TEST_DATABASE_URL`; they never fall back
to `DATABASE_URL`. The safety guard requires a local host (`localhost`,
`127.0.0.1`, or `::1`), a database name containing `test`, and rejects Render
hosts or a target matching the configured application database. Configure it
in the ignored `backend/.env` to point to a dedicated local test database, not
the normal development or production database. Apply migrations to that test
database only, then run `npm --prefix backend run test:integration`. The
regular `npm --prefix backend test` command excludes PostgreSQL integration
tests. For the latest verification results, see [`TEST_REPORT.md`](TEST_REPORT.md).

## API overview

All routes are prefixed with `/api`. Successful JSON responses use a `data`
envelope; errors use `{ "error": { "code": "...", "message": "..." } }`.
Protected requests send the access token as
`Authorization: Bearer <access-token>`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register with `name`, `email`, and `password`; returns a safe user, not a token |
| `POST` | `/api/auth/login` | Public | Sign in with `email` and `password`; returns a safe user and one-hour access token |
| `GET` | `/api/events` | Public | List upcoming events and apply search/filter query parameters |
| `GET` | `/api/events/search` | Public | Search upcoming events with the same validated filters |
| `GET` | `/api/events/admin/history` | Admin | Paginated event history with search/filter query parameters |
| `GET` | `/api/events/admin/:id` | Admin | Retrieve one event for administration |
| `POST` | `/api/events` | Admin | Create an event |
| `PUT` | `/api/events/:id` | Admin | Update event fields |
| `DELETE` | `/api/events/:id` | Admin | Delete an event; responds with `204` on success |
| `POST` | `/api/events/:id/add-seats` | Admin | Add seats using `{ "seats": <positive integer> }` |
| `POST` | `/api/events/:id/book` | Authenticated user | Book the event using `{ "tickets": <positive integer> }` |
| `GET` | `/api/bookings/me` | Authenticated user | List only the current user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Booking owner | Cancel an eligible booking |
| `POST` | `/api/payments/orders/:bookingId` | Booking owner | Create a server-calculated Razorpay test order |
| `POST` | `/api/payments/verify` | Booking owner | Verify the checkout signature and captured Razorpay payment |
| `POST` | `/api/payments/webhook` | Razorpay signature | Process payment webhooks idempotently |
| `GET` | `/api/tickets/:bookingId/qr` | Booking owner or admin | Return a QR image for an eligible confirmed ticket |
| `GET` | `/api/tickets/:bookingId/download` | Booking owner or admin | Download a PDF ticket |
| `POST` | `/api/tickets/verify` | Admin | Verify an opaque ticket token |
| `POST` | `/api/tickets/check-in` | Admin | Check in a valid ticket once |
| `GET` | `/api/admin/analytics` | Admin | Return real booking and successful-payment analytics |

For compatibility, the existing `PATCH /api/events/:id`,
`POST /api/events/:id/seats`, `POST /api/bookings`, and `GET /api/bookings`
routes remain available.

Login limits failed attempts to 10 per IP per 15-minute window and responds
with `429 RATE_LIMITED`. Successful logins do not count toward the limit. In
production, the backend trusts one proxy hop to derive the client IP behind
Render's web-service load balancer. Production requires a shared
Redis-compatible service configured with the backend-only `REDIS_URL`
environment variable. Configure the service's private connection URL in the
Render backend environment before deployment; this external service may incur
provider charges. If `REDIS_URL` is missing or Redis cannot be reached at
startup, the production backend does not start. If Redis becomes unavailable
while serving requests, login fails closed with `503 RATE_LIMIT_UNAVAILABLE`.
Local development can omit `REDIS_URL` and uses an in-memory limiter; this
local store is not suitable for multiple backend instances.

The backend applies Helmet response headers. The Render static-site definition
adds CSP, framing, MIME-sniffing, referrer, transport-security, and permissions
headers to frontend responses.

Event creation requires `code`, `title`, `category`, `venue`, `startsAt`,
`ticketPrice`, and `totalSeats`; `description` and `endsAt` are optional.
Dates are ISO 8601 timestamps. Ticket prices are non-negative with at most two
decimal places. Event codes are unique.

`GET /api/events/search` supports `name` (matches the event title), `venue`,
`category`, inclusive `startDate` and `endDate` (`YYYY-MM-DD`, interpreted as
UTC calendar days), and inclusive `minPrice`/`maxPrice` filters. Either date
bound may be supplied alone. The older `date` parameter remains available for
an exact UTC calendar day. The endpoint returns upcoming events only. There is
no single-event `GET /api/events/:id` endpoint; the frontend resolves event
detail pages from the public event listing.

Administrators can use `GET /api/events/admin/history` to retrieve non-deleted
events with the same filters as the public search. It accepts `page` (default
`1`), `limit` (default `10`, maximum `50`), and `timeframe` (`all`, `upcoming`,
or `past`; defaults to `all`). Search and price/date filters are applied before
the total is counted. The response retains `data.events` and adds pagination
metadata:

```json
{
  "data": {
    "events": [],
    "pagination": {
      "currentPage": 1,
      "pageSize": 10,
      "totalEvents": 0,
      "totalPages": 0,
      "hasNextPage": false,
      "hasPreviousPage": false
    }
  }
}
```

Events are shown in the dashboard as upcoming or past based on their start
time. Events do not have a cancellation status in the current data model.

## Authentication and booking rules

- Registration hashes passwords with bcrypt and assigns the `USER` role.
- Login returns a JWT access token; the frontend sends it as a bearer token for
  authenticated requests.
- Event create, update, delete, and seat-add operations require an authenticated
  `ADMIN`. Normal users cannot access these operations.
- Booking requires an authenticated user, an upcoming event, a positive integer
  quantity, and sufficient available seats.
- The backend calculates the total from the event's current ticket price; it
  does not trust a client-supplied price. The booking stores the quantity and
  total price at booking time.
- Booking creation and cancellation use database transactions and conditional
  seat updates to prevent overselling and restore seats atomically.
- A user can list and cancel only their own bookings. Cancellation is allowed
  only before the event starts and only once.

## Troubleshooting

- **Cannot connect to PostgreSQL:** Confirm PostgreSQL is running, the
  `event_ticket_booking` database exists, and `DATABASE_URL` in the local
  `backend/.env` is correct. Do not paste credentials into issue reports.
- **Prisma cannot find configuration or schema:** Run Prisma commands from
  `backend/`; check that `backend/prisma.config.ts` and the local environment
  file are present.
- **Generated Prisma client is missing:** Run
  `npm --prefix backend run prisma:generate`.
- **Port 5000 is unavailable:** Set `PORT` for the backend and
  `API_PROXY_TARGET` for Vite to the same available port, as shown above.
- **Protected request returns `401`:** Sign in again; access tokens expire
  after one hour. Confirm the request includes the bearer token.
- **Admin page is forbidden:** Registration creates `USER` accounts. Use an
  administrator account provisioned through a trusted operator process.

## Screenshots

- [`screenshots/registration-page.png`](screenshots/registration-page.png) —
  registration page.
- [`screenshots/event-listing-empty.png`](screenshots/event-listing-empty.png) —
  public event listing, search/filter form, and empty-results state.
- [`screenshots/login-page-e2e.png`](screenshots/login-page-e2e.png) —
  partial local sign-in screen capture; it is not evidence of a complete
  login flow.
- [`screenshots/event-listing-e2e.png`](screenshots/event-listing-e2e.png),
  [`screenshots/event-details-e2e.png`](screenshots/event-details-e2e.png),
  [`screenshots/booking-confirmation-e2e.png`](screenshots/booking-confirmation-e2e.png),
  [`screenshots/my-bookings-e2e.png`](screenshots/my-bookings-e2e.png), and
  [`screenshots/my-bookings-cancelled-e2e.png`](screenshots/my-bookings-cancelled-e2e.png)
  show a local synthetic event and its booking lifecycle.
- [`screenshots/admin-dashboard-e2e.png`](screenshots/admin-dashboard-e2e.png)
  shows the local administrator dashboard and synthetic event.

The `*-e2e.png` files are local screenshots, not screenshots of the deployed
production application. Some are partial captures; use the test report for
the actual verification evidence. The deleted `screenshots/login-page.png`
was not a login screen and is not referenced here.

## My AI Usage

The AI tools used were ChatGPT and GitHub Copilot in Visual Studio Code.
ChatGPT was used to clarify requirements, discuss implementation and testing
approaches, and troubleshoot issues. Copilot assisted with code and test
changes across the backend, frontend, and project documentation. The developer
provided the project requirements and directed the implementation and
verification work. The available development record documents automated
tests, builds, type checks, Prisma validation, and local integration checks.
This does not claim that every generated suggestion was accepted unchanged or
that every line received a separate manual review.

The repository includes a sanitized Copilot transcript derivative and a
ChatGPT context summary, neither of which is an original export. The raw
Copilot JSON export is intentionally absent; no official ChatGPT export or
complete original ChatGPT transcripts are included. See
[`prompts/README.md`](prompts/README.md) for the inventory. The assessment
also requires an author-written reflection on AI's impact; none is supplied
here. Add that reflection in the author's own words. This disclosure is not
a replacement transcript or reflection. The fuller disclosure and evidence
status are in [`AI_USAGE.md`](AI_USAGE.md) and
[`AI_EVIDENCE_CHECKLIST.md`](AI_EVIDENCE_CHECKLIST.md).
