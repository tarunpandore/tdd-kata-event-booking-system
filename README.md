# Encore — Event Ticket Booking System

Full-stack general-admission event ticketing application built with strict **Test-Driven Development (Red → Green → Refactor)**: Node.js, TypeScript, Express, and PostgreSQL (Supabase-compatible) on the backend, with a React, Vite, Tailwind CSS, and TypeScript SPA on the frontend.

## Documents
- [`SPEC.md`](SPEC.md): assessment requirements (Part A) and engineering decisions (Parts B–D)
- [`ARCHITECTURE.md`](ARCHITECTURE.md): system design, SQL schema, concurrency model, security, and testing architecture
- [`DESIGN.md`](DESIGN.md): UI design system ("Encore" ticket-stub visual identity), screen specs, and error copy
- [`AGENTS.md`](AGENTS.md): rules for AI coding agents and Git/TDD workflow
- [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md): requirement-to-test mapping

---

## Overview

Users can register, sign in, browse upcoming events, search and filter by name, venue, category, date range, and price range, book a quantity of general-admission tickets, and view or cancel their own upcoming bookings. Administrators can create, update, soft-delete, and add ticket capacity to upcoming events.

Key engineering properties:
- **Database-authoritative inventory & pricing:** Ticket reservations, price snapshotting (`unit_price`, `total_price`), and cancellations execute inside single `READ COMMITTED` PostgreSQL transactions using atomic conditional `UPDATE`s, `clock_timestamp()` time checks, and a strict `events → bookings` lock order.
- **Idempotent booking retries:** Optional `Idempotency-Key` header on `POST /api/events/:id/book` backed by a `(user_id, idempotency_key)` partial unique index.
- **Cookie + CSRF authentication:** JWT HS256 delivered in an `HttpOnly` cookie (with `Authorization: Bearer` support for non-browser clients), paired with an `Origin` allow-list guard and a session-bound `HMAC-SHA256` `X-CSRF-Token` header for cookie-authenticated mutations. No tokens are stored in `localStorage` or `sessionStorage`.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend API | Node.js 22, TypeScript (strict), Express 5 |
| Database | PostgreSQL 17 (Supabase in dev/prod; Docker `postgres:17-alpine` for tests) |
| DB Access & Migrations | `pg` (parameterized plain SQL), `node-pg-migrate` |
| Validation & Security | `zod`, `bcrypt`, `jsonwebtoken`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit` |
| Backend Testing | Jest, `ts-jest`, Supertest |
| Frontend | React 19, Vite, TypeScript (strict), Tailwind CSS v4, React Router, TanStack Query, `lucide-react` |
| Frontend Testing | Vitest, React Testing Library, `@testing-library/jest-dom` |

---

## Setup

### Prerequisites
- Node.js 22+ and npm 10+
- Docker Desktop (for local PostgreSQL integration and concurrency tests)
- A PostgreSQL 17 database (e.g., Supabase) for development/production

### Backend

1. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Create `backend/.env` from [`backend/.env.example`](backend/.env.example) and fill in:
   - `DATABASE_URL`: pooled PostgreSQL connection string for the running app
   - `MIGRATION_DATABASE_URL`: direct/session PostgreSQL connection string for migrations
   - `JWT_SECRET`: random secret ≥ 32 bytes
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD`: credentials for the idempotent admin seed script
3. Run database migrations:
   ```bash
   npm run migrate:up
   ```
4. Seed the admin user (idempotent; refuses to run when `NODE_ENV=test`):
   ```bash
   npm run seed:admin
   ```
5. Start the development server (port `3000`):
   ```bash
   npm run dev
   ```

> **Note:** Free-tier Supabase projects may pause when idle; wake the project in the Supabase dashboard before running migrations or starting the API.

### Frontend

1. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Create `frontend/.env` from [`frontend/.env.example`](frontend/.env.example) (`VITE_API_BASE_URL=/api`, `VITE_CURRENCY_CODE=INR`).
3. Start the Vite development server (port `5173`, proxying `/api` to `http://localhost:3000`):
   ```bash
   npm run dev
   ```

### Try it yourself (demo seed for "Coming soon" events)
To populate your development database with a realistic mix of coming-soon and open events (including a 3-minute event that transitions to "Open for booking", a few-left event, and a sold-out event):
1. Ensure migrations are up to date (`npm run migrate:up` in `backend/`).
2. Set `ALLOW_DEMO_SEED=true` (and optionally `DEMO_USER_EMAIL` + `DEMO_USER_PASSWORD` to also create a demo user with real bookings for the few-left and sold-out events). The script refuses to run when `NODE_ENV` is `production` or `test`, touches only `DEMO-*` event codes, and is idempotent (re-running refreshes relative dates without duplicating events or bookings).
   ```bash
   cd backend
   ALLOW_DEMO_SEED=true npm run seed:demo
   ```
3. Removing demo data is manual (not automated) if you want to clean up `DEMO-*` events later.

**Manual check list:**
1. Log in as the demo user: top section **"Coming soon"** shows 4 events sorted by opening time with no Book buttons; **"Open for booking"** below shows 4 events (one few-left, one sold-out).
2. Open a coming-soon card: read-only sheet with the opening date.
3. Wait for the 3-minute event (`DEMO-SOON-3M`) to open, then refresh: it appears under **"Open for booking"** and can be booked.
4. Log in as the admin: create an event with **"Schedule booking opening"**, edit it to **"Open for booking immediately"**, and back; verify the badge and sections change after refetch.
5. While an event is coming soon, call `POST /api/events/:id/book` directly: expect `409 BOOKING_NOT_OPEN` and no seat change.

---

## Running tests

Start the local disposable PostgreSQL test container (`postgres:17-alpine` on port `54329`):
```bash
docker compose -f docker-compose.test.yml up -d
```

Apply migrations to the test database (`TEST_DATABASE_URL` must point to `localhost` and a database ending with `_test`, enforced by `backend/tests/helpers/guard.ts`):
```bash
cd backend
NODE_ENV=test TEST_DATABASE_URL=postgres://test:test@localhost:54329/ticketing_test npm run migrate:test
```

Run backend tests, lint, typecheck, and build:
```bash
cd backend
NODE_ENV=test TEST_DATABASE_URL=postgres://test:test@localhost:54329/ticketing_test npx jest --runInBand --coverage
npm run lint
npm run typecheck
npm run build
```

Run frontend tests, lint, typecheck, and build:
```bash
cd frontend
npm run test
npm run lint
npm run typecheck
npm run build
```

---

## Test report

### Backend (`npx jest --runInBand --coverage`)
- **Test Suites:** 16 passed, 16 total (8 unit suites, 8 integration & concurrency suites)
- **Tests:** 97 passed, 97 total
- **Coverage (`All files`):**
  - **Statements:** `93.05%`
  - **Branches:** `83.86%`
  - **Functions:** `99.2%`
  - **Lines:** `94.02%` (target ≥ 90% met)
  - Core services (`auth.service.ts`, `event.service.ts`, `booking.service.ts`, `seedDemo.ts`): `100%` line coverage

### Frontend (`npm run test`)
- **Test Files:** 6 passed, 6 total (`lib.test.ts`, `apiClient.test.ts`, `bookingDialog.test.tsx`, `bookingState.test.ts`, `eventsComingSoon.test.tsx`, `adminEventForm.test.tsx`)
- **Tests:** 32 passed, 32 total

---

## Screenshots

| Login | Register |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Register](docs/screenshots/02-register.png) |

| Upcoming Events | My Bookings |
|---|---|
| ![Upcoming Events](docs/screenshots/03-events.png) | ![My Bookings](docs/screenshots/04-bookings.png) |

| Manage Events (Admin) | Not Found |
|---|---|
| ![Manage Events](docs/screenshots/05-admin-events.png) | ![Not Found](docs/screenshots/06-not-found.png) |

| Coming Soon Event Sheet (Read-Only) | Admin Event Form (Scheduled Opening) |
|---|---|
| ![Coming Soon Event Sheet](docs/screenshots/07-coming-soon-sheet.png) | ![Admin Event Form](docs/screenshots/08-admin-event-form.png) |

---

## API summary

All application routes are mounted under `/api`; `GET /health` is at the root.

| Method & Path | Access | Description |
|---|---|---|
| `GET /health` | Public | Health check (no DB details) |
| `POST /api/auth/register` | Public | Register a `user` account |
| `POST /api/auth/login` | Public | Authenticate; sets `HttpOnly` cookie and returns `{ user, csrfToken, token }` |
| `GET /api/auth/me` | Protected | Restore session and obtain in-memory `csrfToken` |
| `POST /api/auth/logout` | Protected | Clear `HttpOnly` cookie (`204`; stateless, no server-side JWT revocation) |
| `GET /api/events` | Protected | List upcoming non-deleted events |
| `GET /api/events/search` | Protected | Combined AND search (`q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`) |
| `POST /api/events` | Admin | Create an upcoming event |
| `PUT /api/events/:id` | Admin | Full-replacement update of editable event fields |
| `DELETE /api/events/:id` | Admin | Soft-delete event (409 if future with confirmed bookings) |
| `POST /api/events/:id/add-seats` | Admin | Atomically add ticket capacity (`1–100,000`, max `10,000,000`) |
| `POST /api/events/:id/book` | Protected | Atomically book tickets (supports `Idempotency-Key`) |
| `GET /api/bookings/me` | Protected | List current user's bookings (including cancelled and soft-deleted events) |
| `POST /api/bookings/:id/cancel` | Protected | Owner-only cancel before event start (`404` for non-owner) |

---

## Design decisions and known limitations
- **Non-owner cancellation returns `404`:** Prevents booking ID probing (`SPEC.md` `E-3.2`).
- **Stateless JWT logout:** `POST /api/auth/logout` clears the session cookie, but there is no server-side token revocation list in v1 (`E-5.4`).
- **PostgreSQL `READ COMMITTED` over Redis/locks:** Conditional `UPDATE`s and `events → bookings` lock ordering enforce inventory invariants without external lock infrastructure (`ARCHITECTURE.md` §5, §11).

---

## My AI Usage

### Tools & How They Were Used
- **Claude:** Used during Phase 0 to draft [`SPEC.md`](SPEC.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), and [`AGENTS.md`](AGENTS.md).
- **Antigravity with Gemini 4 Hydrogen:** Used across Phases 0–8 to initialize the repository, verify Supabase PostgreSQL 17 (`V-1`), set up backend/frontend tooling, implement features and tests following strict Red → Green → Refactor cycles, run Jest/Vitest/ESLint/TypeScript checks, and draft documentation.
- Raw AI session exports are stored in [`prompts/`](prompts/) and indexed in [`docs/ai-sessions.md`](docs/ai-sessions.md).

### Author Reflection
Using Claude early on to draft `SPEC.md`, `ARCHITECTURE.md`, and `AGENTS.md` gave the rest of the build a clear structure, so when I moved into implementation with Antigravity (Gemini 4 Hydrogen), the agent had concrete rules and SQL invariants to follow instead of guessing. Keeping the workflow on a strict Red → Green → Refactor loop helped catch edge cases in booking concurrency, idempotency keys, and cookie/CSRF handling before they turned into bigger bugs.

AI did not handle environment and local tooling issues on its own. When I hit a `500` on `/api/auth/login`, it turned out `DATABASE_URL` was using Supabase's direct host (which failed over IPv4 on Windows) instead of the Session Pooler URL, and `MIGRATION_DATABASE_URL` still needed to be filled in before running migrations and seeding the admin user. Browser automation through Chrome remote debugging also failed with `DevToolsActivePort` 403 errors, so I switched to Playwright to capture the page screenshots. Overall, AI sped up writing the boilerplate, tests, and docs, while I still had to verify the database setup, environment variables, and live app behavior myself.

---

## Deployment (optional)
Deferred until submission (`SPEC.md` `U-17`). Because authentication uses `HttpOnly` cookies (`SameSite=Strict`), deploy the frontend and API on the same site or proxy `/api` through the frontend host.
