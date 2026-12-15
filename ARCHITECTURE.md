# ARCHITECTURE.md

Implements `SPEC.md`. Where this file and the assessment PDF disagree, the PDF wins.  
Goal: reliable, maintainable, no unnecessary infrastructure.

## 1. Stack
| Layer | Choice |
|---|---|
| API | Node.js, TypeScript (strict), Express |
| DB | PostgreSQL on Supabase (managed Postgres only) |
| DB access | `pg` (node-postgres), plain SQL, `node-pg-migrate` (confirm: U-15) |
| Validation | Zod |
| Auth | `bcrypt`, `jsonwebtoken` (HS256), `cookie-parser`; HttpOnly cookie + CSRF token (§6) |
| Security | `helmet`, `cors`, `express-rate-limit` |
| Backend tests | Jest + Supertest |
| Frontend | React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query |
| Frontend tests | Vitest + React Testing Library |

Pin exact versions at install time and let the lockfile record them. Do not guess version numbers.

## 2. Backend layering
```
HTTP request
  → routes → middleware (auth, role, validation, rate limit)
  → controller   (HTTP only: parse, call service, shape response)
  → service      (ALL business rules; no SQL, no Express types)
  → repository   (SQL only; interface + pg implementation)
  → PostgreSQL
```
Rules:
- Dependencies point inward: controller → service → repository **interface**. Services receive repositories and a `TransactionRunner` by constructor injection (dependency inversion; this is what makes unit tests with mocks possible).
- Services never import `express` or `pg`. Repositories contain no business decisions beyond translating SQL outcomes into typed results.
- Errors are typed `AppError` subclasses with a stable `code`; one error-handling middleware maps them to HTTP. Unknown errors become 500 with no internal detail.
- Organize by feature module (vertical slice), not by layer.

## 3. Repository layout
```
.
├── README.md  SPEC.md  ARCHITECTURE.md  AGENTS.md
├── .gitignore  .editorconfig  docker-compose.test.yml
├── docs/                    TRACEABILITY.md, ai-sessions.md, screenshots/
├── prompts/                 RAW AI exports only (humans add; agents never write here)
├── backend/
│   ├── .env.example
│   ├── migrations/          timestamped SQL, written test-first
│   ├── scripts/             seed-admin.ts
│   ├── src/
│   │   ├── app.ts           builds Express app (no listen; Supertest-friendly)
│   │   ├── server.ts        listen + graceful shutdown
│   │   ├── config/          env parsing (Zod), fails fast
│   │   ├── db/              pool.ts, transaction.ts (TransactionRunner)
│   │   ├── errors/          AppError hierarchy, error middleware
│   │   ├── middleware/      originGuard, authenticate, csrf, requireRole, validate, rateLimit
│   │   └── modules/
│   │       ├── auth/        routes, controller, service, repository, schema
│   │       ├── events/      routes, controller, service, repository, schema
│   │       └── bookings/    routes, controller, service, repository, schema
│   └── tests/
│       ├── unit/            services with mocked repositories
│       ├── integration/     real Postgres: SQL, constraints, HTTP, concurrency
│       └── helpers/         db guard, fixtures, factories, global setup
└── frontend/
    ├── .env.example
    └── src/
        ├── api/             typed fetch client, error normalization
        ├── auth/            AuthContext, ProtectedRoute, AdminRoute
        ├── features/        events/, bookings/, admin/
        ├── components/      shared UI
        ├── lib/             money.ts, datetime.ts (pure, unit-tested)
        ├── pages/  routes/  styles/
        └── tests/
```
The first commit contains docs and repository hygiene only. Tooling (package.json, tsconfig, jest/vitest/eslint configs) arrive in separate `chore:` commits; application code arrives only through Red → Green → Refactor.

## 4. Data model (illustrative DDL — real DDL lives in migrations)
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code TEXT NOT NULL UNIQUE,               -- normalized; also covers soft-deleted rows
  name TEXT NOT NULL, venue TEXT NOT NULL, category TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  booking_opens_at TIMESTAMPTZ NULL,
  ticket_price NUMERIC(10,2) NOT NULL CHECK (ticket_price >= 0),
  total_seats INTEGER NOT NULL CHECK (total_seats BETWEEN 1 AND 10000000),
  seats_available INTEGER NOT NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (seats_available >= 0 AND seats_available <= total_seats),
  CHECK (booking_opens_at IS NULL OR booking_opens_at < starts_at)
);
CREATE INDEX events_upcoming_idx ON events (starts_at) WHERE deleted_at IS NULL;
CREATE INDEX events_category_idx ON events (category);

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id  UUID NOT NULL REFERENCES users(id)  ON DELETE RESTRICT,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  tickets INTEGER NOT NULL CHECK (tickets >= 1),
  unit_price  NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed','cancelled')),
  booked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ,
  idempotency_key TEXT CHECK (char_length(idempotency_key) BETWEEN 8 AND 128),
  CHECK (total_price = unit_price * tickets),
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE UNIQUE INDEX bookings_idem_uq ON bookings (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX bookings_user_idx  ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id);

-- Supabase: every table
ALTER TABLE users ENABLE ROW LEVEL SECURITY;   -- same for events, bookings; no policies
REVOKE ALL ON users, events, bookings FROM anon, authenticated;
```
Search: `name`/`venue` partial `ILIKE` with escaped wildcards; `category` exact on the lower-cased value; `from`/`to`/`minPrice`/`maxPrice` inclusive; all AND-combined; always `deleted_at IS NULL AND starts_at > now()`. At this scale no trigram index is needed.

## 5. Concurrency design

**Isolation:** `READ COMMITTED`. The conditional `UPDATE` takes the row lock itself; a competing transaction waits, then re-evaluates the predicate against the committed row.

**Invariant (asserted by concurrency tests, per event):**
`total_seats − seats_available = Σ tickets of confirmed bookings`, and `0 ≤ seats_available ≤ total_seats`.

### 5.1 Book
```sql
BEGIN;
-- (a) atomic reserve; predicates touch only this row
UPDATE events
   SET seats_available = seats_available - $2, updated_at = now()
 WHERE id = $1 AND deleted_at IS NULL
   AND starts_at > clock_timestamp()
   AND (booking_opens_at IS NULL OR booking_opens_at <= clock_timestamp())
   AND seats_available >= $2
RETURNING ticket_price;                    -- price is the one actually reserved against
-- (b) 1 row → insert using the returned price
INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status, idempotency_key)
VALUES ($3, $1, $2, $price, $price::numeric * $2, 'confirmed', $key) RETURNING *;
COMMIT;
```
- (a) returns 0 rows → diagnose in the **same** transaction with a plain `SELECT` and throw the specific error. Precedence: validation 400 → not found/deleted 404 → `EVENT_STARTED` → `BOOKING_NOT_OPEN` → `SOLD_OUT` (seats = 0) → `INSUFFICIENT_SEATS`. Diagnosis is best-effort; the refusal itself is already atomic.
- Unique violation `23505` on `bookings_idem_uq` aborts the transaction (deduction rolls back). Then, in a new transaction, load the existing booking; same event and tickets → return it (200), otherwise `IDEMPOTENCY_KEY_REUSED` 422. A cheap pre-read for the key before the transaction handles the common retry.
- Concurrent price change: admin `UPDATE`s the same row, so it serializes with (a). A booking uses either the old or new price in full, never a mix.

### 5.2 Cancel
```sql
BEGIN;
SELECT event_id, status FROM bookings WHERE id=$1 AND user_id=$2;   -- none → 404; 'cancelled' → 409 (fast path)
SELECT (starts_at > clock_timestamp()) AS open FROM events WHERE id=$event FOR UPDATE;  -- lock events FIRST
-- open = false → 409 CANCELLATION_CLOSED
UPDATE bookings SET status='cancelled', cancelled_at=now()
 WHERE id=$1 AND user_id=$2 AND status='confirmed' RETURNING tickets;  -- 0 rows → 409 ALREADY_CANCELLED
UPDATE events SET seats_available = seats_available + $tickets, updated_at=now() WHERE id=$event;
COMMIT;
```
The `seats_available <= total_seats` CHECK is the final backstop against over-restoring. Error precedence: 404 → already cancelled → window closed (re-checked after the lock).

### 5.3 Add seats
```sql
UPDATE events
   SET total_seats = total_seats + $2, seats_available = seats_available + $2, updated_at = now()
 WHERE id = $1 AND deleted_at IS NULL AND starts_at > clock_timestamp()
RETURNING *;
```
`$2` is an integer 1–100000 (validated). 0 rows → diagnose: missing/deleted → 404, started → 409 `EVENT_STARTED`. The `total_seats <= 10000000` CHECK is a backstop; map its violation (`23514`) to 400 `SEAT_LIMIT_EXCEEDED`.

### 5.4 Delete (soft)
```sql
BEGIN;
SELECT starts_at FROM events WHERE id=$1 AND deleted_at IS NULL FOR UPDATE;    -- statement 1: lock
SELECT EXISTS (SELECT 1 FROM bookings WHERE event_id=$1 AND status='confirmed'); -- statement 2: fresh snapshot sees committed bookings
-- future AND exists → 409 EVENT_HAS_ACTIVE_BOOKINGS; else:
UPDATE events SET deleted_at = now() WHERE id=$1;
COMMIT;
```
**Do not** fold the booking check into the `UPDATE`'s `WHERE` as a subquery: after a lock wait, READ COMMITTED does not re-read other tables with a new snapshot.

### 5.5 Update
`PUT` is a full replacement of `event_code, name, venue, category, starts_at, booking_opens_at, ticket_price`; it never touches `seats_available`/`total_seats` (those keys are rejected with 400 pointing to `add-seats`).
```sql
UPDATE events SET event_code=$2, name=$3, venue=$4, category=$5, starts_at=$6, booking_opens_at=$7, ticket_price=$8, updated_at=now()
 WHERE id=$1 AND deleted_at IS NULL AND starts_at > clock_timestamp()   -- predicate on the existing row
RETURNING *;
```
0 rows → diagnose 404 vs 409 `EVENT_STARTED`. Code uniqueness relies on the constraint (`23505` → 409). The **new** `starts_at` must be in the future; that validation uses the app clock as a convenience check, while the database clock remains the authority for booking and cancellation (BR-3, BR-5).

### 5.6 Operational limits
- One hot event row is a serialization point. Keep transactions short; throughput per event is bounded by transaction time, which is acceptable here and the reason Redis is rejected.
- Set `lock_timeout` (≈5 s) and `statement_timeout`; map `55P03`/`57014` to 503 with a retry hint.
- Lock order events → bookings makes deadlocks impossible between these flows. If `40P01` ever occurs, treat it as a bug.
- Pool size ≥ concurrency used in tests. Supabase pooled (transaction-mode) connections do not support session state or prepared statements across transactions; do not rely on either.

## 6. Authentication and security

**Credential transport (U-14).**
- Login verifies credentials and signs a JWT (`sub`, `jti` = random UUID, `iat`, `exp`). It is set as cookie `COOKIE_NAME` with `HttpOnly`, `Path=/api`, `Max-Age` = token lifetime, `Secure` per `COOKIE_SECURE`, `SameSite` per `COOKIE_SAMESITE` (default `Strict`). Startup fails if `NODE_ENV=production` and `COOKIE_SECURE` is false, or if `SameSite=None` without `Secure`.
- Login body: `{ user, csrfToken, token }`. `token` exists for non-browser clients (U-18); the SPA ignores it.
- `authenticate` reads `Authorization: Bearer` first, otherwise the cookie. It verifies the JWT, loads the user by id (missing → 401) and records *how* the request authenticated (`bearer` | `cookie`).
- `register` never creates a session.

**CSRF defenses (E-5.8).** Order on every request: `helmet` → CORS (explicit origins, `credentials: true`, allowed headers `Content-Type, Authorization, X-CSRF-Token, Idempotency-Key`) → `originGuard` → rate limit → `authenticate` → `csrf` → `requireRole`.
- `originGuard`: for `POST/PUT/PATCH/DELETE`, if `Origin` is present and not in `CORS_ORIGINS` → 403 `ORIGIN_NOT_ALLOWED`. Covers login/register (login CSRF). Absent `Origin` is allowed (non-browser clients) but does not bypass the token check below.
- `csrf`: for unsafe methods authenticated by **cookie**, require `X-CSRF-Token` equal to `base64url(HMAC-SHA256(JWT_SECRET, "csrf:" + jti))`, compared with `crypto.timingSafeEqual` after a length check; else 403 `CSRF_INVALID`. Bearer requests skip this check. The token is bound to the session, never stored in a readable cookie, and is delivered only in the login and `/auth/me` response bodies, which a cross-site page cannot read because credentialed CORS is allow-listed.
- `GET` handlers never change state, so `SameSite=Strict` plus the checks above cover all mutations.
- `POST /api/auth/logout` clears the cookie (`Max-Age=0`, matching `HttpOnly`, `Secure`, `SameSite`, `Path=/api` attributes) and returns `204`. Cookie-authenticated calls require `X-CSRF-Token`; Bearer-authenticated calls are exempt from CSRF and still return `204` (clearing any cookie if present), while the client is responsible for discarding its Bearer token. Because auth is stateless with no server-side JWT revocation (E-5.4), any previously issued token remains valid until `exp` (documented v1 limitation).

**Other controls**
- Register: schema has no `role`; always `user`. Email trimmed and lower-cased; duplicate → 409.
- Login: identical error and similar timing for unknown email vs wrong password (dummy hash compare). Rate-limited per E-5.9; the in-memory store is acceptable for a single instance (document it). Set `TRUST_PROXY` correctly behind a proxy.
- `requireRole('admin')` guards admin routes: unauthenticated 401, forbidden 403.
- Admin seed: `npm run seed:admin` reads `ADMIN_EMAIL`, `ADMIN_PASSWORD` from the environment, upserts one admin idempotently, never prints the password, refuses `NODE_ENV=test`.
- Config module validates all env vars at startup and exits on missing/weak values (`JWT_SECRET` ≥ 32 bytes, cookie flag rules above).
- JSON body limit small (≈100 kb). All SQL parameterized. Unknown errors → 500 with no internals.
- XSS posture: frontend never uses `dangerouslySetInnerHTML`; HttpOnly keeps the token unreadable by scripts (XSS could still issue requests as the user, so strict CSP at the static host remains important).

## 7. Time and money
- Instants: `TIMESTAMPTZ`, UTC on the wire, `Z`/offset required. Frontend formats in the browser's locale/time zone. Venue time zones are out of scope.
- Money: `NUMERIC` in DB, decimal **strings** in the API. Backend never uses floating point for money. Frontend formats with `Intl.NumberFormat('en-IN', { style: 'currency', currency: VITE_CURRENCY_CODE })` (INR) and computes the displayed estimate in integer minor units (paise), labeled as an estimate; the server's `totalPrice` is what the confirmation shows.

## 8. Testing architecture
| Tier | Scope | DB | Purpose |
|---|---|---|---|
| Unit | Services, validators, error mapping | Mocked repos | Business rules, precedence, edge inputs |
| Integration | Repositories, migrations, HTTP via Supertest | Real Postgres (Docker) | SQL correctness, constraints, auth flow |
| Concurrency | Book/cancel/delete/idempotency races | Real Postgres | Invariant holds under `Promise.all` |
| Frontend | `lib/` math, availability logic, booking dialog, auth guard | None (mock API module) | Duplicate-submit guard, error display |

- Mocks cannot prove concurrency; only the real-DB tier can. Do not claim otherwise in the README.
- Auth tests cover: cookie attributes (`HttpOnly`, `SameSite`, `Secure` under production config, `Path`, `Max-Age`), missing/wrong/foreign-session CSRF token → 403, valid token → success, Bearer path exempt from CSRF, disallowed `Origin` → 403 on login and mutations, logout clears the cookie, `/auth/me` restores a session, rate limiter engages with a low limit when enabled.
- **DB safety guard** (`tests/helpers/guard.ts`, run in global setup): the test process reads **only** `TEST_DATABASE_URL`; aborts unless host ∈ {`localhost`,`127.0.0.1`,`::1`} and database name ends with `_test`. `DATABASE_URL` is never loaded in `NODE_ENV=test`. Truncate/reset only after the guard passes.
- Local test DB: `docker compose -f docker-compose.test.yml up -d`.
- Past events in tests are inserted through SQL fixtures (the API rejects them). Pre-sale / coming-soon cases (future `booking_opens_at`, past `booking_opens_at`, `NULL` `booking_opens_at`, paused sales after existing bookings, and `BOOKING_NOT_OPEN` precedence) are covered in unit, repository/HTTP integration, and concurrency suites.
- Concurrency tests must be deterministic about outcome counts (e.g. capacity 5, 20 parallel single-ticket bookings → exactly 5 successes), not timing.

## 9. Frontend architecture
- Routes: `/login`, `/register`, `/` (events + search), `/bookings`, `/admin/events` (admin only).
- **Auth (E-7.5):** no token in any browser storage. `AuthContext` calls `GET /api/auth/me` on load to restore the session and obtain the CSRF token (kept in memory). `api/client.ts` sends `credentials: 'include'`, adds `X-CSRF-Token` to unsafe requests, normalizes the error shape, and on 401 clears auth state and redirects to `/login`. The login response's `token` field is ignored.
- Dev: Vite proxies `/api` to the backend so the browser sees one origin; `VITE_API_BASE_URL=/api`. `http://localhost:5173` must be in `CORS_ORIGINS` for the origin guard.
- Server state through TanStack Query; invalidate events and bookings after book/cancel/admin mutations.
- Event card state derived by one pure function `getBookingState({ seatsAvailable, startsAt, bookingOpensAt, now })` → `started | not_open | sold_out | available` (drives the Book button, A-5.5, E-9.11). Events page splits results into two sections: `"Coming soon"` (top, sorted by `bookingOpensAt` asc) and `"Open for booking"` (below, sorted by `startsAt` asc; sold-out stays here).
- Booking dialog: quantity bounded `1…seatsAvailable`, estimate display (INR), submit disabled in flight, `Idempotency-Key` generated per intent and regenerated on quantity change, inline server error (including 409 `BOOKING_NOT_OPEN` transitioning to read-only), success confirmation with the server's total; coming-soon events open a read-only sheet with an info banner and no stepper.
- My Bookings: Cancel shown only while `status = confirmed` and the event has not started; the server remains authoritative.
- Admin UI: forms for create, full-replacement update (including `"Open for booking immediately"` vs `"Schedule booking opening"`), delete, and add seats; shows server validation errors and `"Coming soon · opens <date>"` badge.
- Responsive from 360 px; accessible labels and focus management in dialogs; visible loading/empty/error states.

## 10. Operations
- Environments: local dev (Supabase dev project or local Postgres), local test (Docker), optional deploy.
- Never run migrations, seeds, or destructive SQL against a shared Supabase project from automated agent actions (see `AGENTS.md`).
- Free-tier Supabase projects may pause when idle; document in the README.
- Deployment is deferred until the application is complete (U-17). Cookie auth constrains it: serve frontend and API from the same site, or rewrite `/api` through the frontend host so the browser sees one origin. A cross-site split needs `SameSite=None; Secure` (U-19); the CSRF defenses in §6 still apply.
- Environment variables (names in `backend/.env.example`): `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_NAME`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `CORS_ORIGINS`, `TRUST_PROXY`, `RATE_LIMIT_ENABLED`, `LOGIN_RATE_LIMIT_MAX`, `LOGIN_RATE_LIMIT_WINDOW_MS`, `REGISTER_RATE_LIMIT_MAX`, `REGISTER_RATE_LIMIT_WINDOW_MS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- Health endpoint `GET /health` is unauthenticated and reveals nothing about the database.

## 11. Decision log (rejected alternatives)
| Alternative | Why rejected |
|---|---|
| `SERIALIZABLE` | Adds retry logic; conditional `UPDATE` already atomic for this workload |
| `SELECT … FOR UPDATE` then `UPDATE` for booking | Extra round trip; single conditional `UPDATE` is simpler and equally safe |
| Version column / optimistic locking | Failure-and-retry for a problem the atomic `UPDATE` does not have |
| Redis / distributed locks | A second system to run for no gain at this scale |
| Separate idempotency table + TTL | Column plus unique index gives the same guarantee without cleanup jobs |
| Hard delete of events | Breaks booking history; FK is `RESTRICT` |
| Supabase Auth | PDF requires our own register/login endpoints |
| Role claim only in JWT | Stale after role change; one PK lookup per request is cheap here |
| Holds / seat maps / realtime | PDF specifies quantities, not seats |
| JWT in `localStorage` | Readable and exfiltratable by any script; replaced by HttpOnly cookie + CSRF (U-14) |
| Cookie-only with no Bearer support | Harder for reviewers and non-browser clients to exercise the API; Bearer exempt from CSRF is safe |
| CSRF token in a readable cookie (double submit) | Session-bound HMAC delivered in response bodies avoids a second cookie and fixation issues |
