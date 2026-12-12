# Event Ticket Booking System

A full-stack event ticket booking application for discovering upcoming events,
managing event inventory, and booking or cancelling tickets. The project is
organized as independent React and Express applications backed by PostgreSQL.

## Features

### Attendees

- Register and sign in.
- Browse upcoming events and search by name, venue, category, event date, and
  ticket price.
- View an event and book available tickets.
- Review personal bookings and cancel an eligible booking.

### Administrators

- Create, update, and delete events.
- Add seats to an event.
- Manage event information such as its code, category, venue, schedule, price,
  and capacity.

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

### Bootstrap the first administrator

The backend has an operator-only bootstrap command; it is not a public API
endpoint. After generating Prisma and building the backend, run
`npm run admin:bootstrap` from `backend/` with `ADMIN_EMAIL` and
`ADMIN_PASSWORD` securely supplied as environment variables. The command uses
the registration password rules and bcrypt hashing, creates an `ADMIN` only
when that email is absent, and leaves any existing account unchanged. It never
prints the password. Do not put credentials directly in a command or commit
them to an environment file.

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

The backend defaults to port `5000`. Vite proxies `/api` requests to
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

## Tests, type checks, and builds

Run the frontend suite, TypeScript check, and production build:

```sh
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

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

Backend integration tests use the configured `DATABASE_URL` and create
temporary test records. Point it at a disposable development/test database,
not production, when running the suite. For the verified results, see
[`TEST_REPORT.md`](TEST_REPORT.md).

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
| `POST` | `/api/events` | Admin | Create an event |
| `PATCH` | `/api/events/:id` | Admin | Update event fields |
| `DELETE` | `/api/events/:id` | Admin | Delete an event; responds with `204` on success |
| `POST` | `/api/events/:id/seats` | Admin | Add seats using `{ "quantity": <positive integer> }` |
| `POST` | `/api/bookings` | Authenticated user | Book using `{ "eventId": "...", "quantity": <positive integer> }` |
| `GET` | `/api/bookings` | Authenticated user | List only the current user's bookings |
| `POST` | `/api/bookings/:id/cancel` | Booking owner | Cancel an eligible booking |

Event creation requires `code`, `title`, `category`, `venue`, `startsAt`,
`ticketPrice`, and `totalSeats`; `description` and `endsAt` are optional.
Dates are ISO 8601 timestamps. Ticket prices are non-negative with at most two
decimal places. Event codes are unique.

`GET /api/events` supports `name` (matches the event title), `venue`,
`category`, `date` (`YYYY-MM-DD`, interpreted in UTC), and inclusive
`minPrice`/`maxPrice` filters. It returns upcoming events only. There is no
single-event `GET /api/events/:id` endpoint; the frontend resolves event detail
pages from the public event listing.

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

- [`screenshots/event-listing-empty.png`](screenshots/event-listing-empty.png) —
  live public event listing, search/filter form, and empty-results state.

No test accounts or events were created, so the booking, My Bookings, and
admin pages are not represented in the screenshots.

## My AI Usage

AI assistance was used during development of the environment setup, database
schema and migrations, authentication, event and booking APIs, frontend, tests,
and verification. The developer provided staged requirements, including the
requested test-driven workflow; AI assistance was used to implement and check
the work. The available development record documents automated tests, builds,
type checks, Prisma validation, and a live integration run. This does not claim
that every generated suggestion was accepted unchanged or that every line
received a separate manual review.

The original exported AI conversations are not present in this repository.
This section is a disclosure, not a replacement transcript; the exact original
exports still need to be supplied by the developer.
