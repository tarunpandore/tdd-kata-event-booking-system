# SPEC.md — Event Ticket Booking System

**Status:** v1.1 — decisions confirmed by the author on 2026-12-11 (initial commit)  
**Source of truth, in order:** (1) the Incubyte assessment PDF, (2) Part B decisions in this file, (3) process rules in `AGENTS.md`.  
If Part B ever conflicts with Part A, **Part A wins** and Part B must be corrected.

| Part | Contents | ID prefix |
|---|---|---|
| A | Requirements taken from the assessment PDF. Do not weaken or reinterpret. | `A-` / `BR-` |
| B | Our additional engineering decisions, each with a tier. | `E-` |
| C | Open decisions the PDF does not answer. Proposed default given; **not final until confirmed.** | `U-` |
| D | Derived API contract (our elaboration of Part A). | `D-` |

Tiers in Part B: **ESSENTIAL** (correctness/security; do not skip), **RECOMMENDED** (cheap, high value), **OPTIONAL** (only if time remains), **REJECTED** (deliberately not built).

---

## Part A — Assessment requirements (from the PDF)

### A-1 Backend
- A-1.1 RESTful API in **one** of: Node.js/TypeScript (Express/NestJS), Python (Django/FastAPI), Ruby (Rails). *Our choice: Node.js + TypeScript + Express.*
- A-1.2 Must connect to a real database. **An in-memory database is not sufficient.** *Our choice: PostgreSQL on Supabase.*
- A-1.3 Users can register and log in. Token-based authentication (e.g. JWT) secures certain endpoints.

### A-2 Endpoints (as listed in the PDF)

| Endpoint | PDF description | Access per PDF |
|---|---|---|
| `POST /api/auth/register` | Register | Public |
| `POST /api/auth/login` | Login | Public |
| `POST /api/events` | Add a new event | Protected, Admin only |
| `GET /api/events` | List all upcoming events | Protected |
| `GET /api/events/search` | Search by name, venue, category, date range, or price range | Protected |
| `PUT /api/events/:id` | Update event details | Protected, Admin only |
| `DELETE /api/events/:id` | Delete an event | Protected, Admin only |
| `POST /api/events/:id/book` | Book tickets; body e.g. `{ "tickets": 2 }`; seats available decrease by that amount | Protected |
| `POST /api/events/:id/add-seats` | Add seats; body e.g. `{ "seats": 50 }` | Protected, Admin only |
| `GET /api/bookings/me` | Logged-in user's bookings | Protected |
| `POST /api/bookings/:id/cancel` | Cancel a booking (only the user who made it) | Protected |

### A-3 Event fields
Unique ID, event code, name, venue, category (e.g. concert, conference, sports, theatre), date and time, ticket price, number of seats available.

### A-4 Business rules
- **BR-1 Unique event code.** No two events share a code. Adding **or updating** to an existing code is rejected with a clear error.
- **BR-2 Ticket count.** Whole number ≥ 1 and not exceeding seats available. Invalid requests are rejected with a clear error and **seats available must not change**.
- **BR-3 No past events.** An event whose date and time have passed cannot be booked.
- **BR-4 Booking record.** Every successful booking stores: user, event, number of tickets, total price (ticket price **at time of booking** × tickets), date/time of booking, status (`confirmed` | `cancelled`).
- **BR-5 Cancellation.** Only the user who made the booking, only before the event starts. Marks the booking `cancelled` and returns its tickets to seats available. A booking cannot be cancelled twice.

### A-5 Frontend
- A-5.1 SPA using **HTML5, CSS3, Tailwind, and React**.
- A-5.2 Registration and login forms.
- A-5.3 Dashboard/homepage listing all upcoming events.
- A-5.4 Search and filter events.
- A-5.5 "Book" button per event letting the user choose the number of tickets; **disabled if sold out or already started**.
- A-5.6 "My Bookings" page listing the user's bookings, with a "Cancel" button on bookings that can still be cancelled.
- A-5.7 Admin UI to add, update, delete events and add seats.
- A-5.8 Visually appealing, responsive, good UX.

### A-6 Process requirements
- A-6.1 **TDD:** tests written before implementation; a clear Red → Green → Refactor pattern in commit history, especially backend logic; high coverage with meaningful tests.
- A-6.2 Clean code, SOLID, documented with meaningful comments and clear naming.
- A-6.3 Git with frequent, descriptive commits.
- A-6.4 **AI policy:** use is encouraged but must be transparent. Every AI-assisted commit has a `Co-authored-by:` trailer (two empty lines then the trailer, per the PDF). README has a detailed **"My AI Usage"** section (tools used, how used, reflection). Be ready to discuss it in interview.

### A-7 Deliverables
- Public Git repo link **or** git bundle (`git bundle create <full-name>.bundle --all`, then `git bundle verify`).
- README.md: project explanation; local setup for backend and frontend; screenshots; "My AI Usage"; test report.
- `prompts/` at repo root: AI chat history **exactly as exported**, every session used, **not summarised, edited, or converted** (summarised/edited history may lead to immediate rejection). Redacting credentials, personal information, and local file paths is allowed. If a tool cannot export, paste a complete copy into a file in `prompts/` and name the tool.
- *(Optional)* link to a deployed live app.

### A-8 Submission integrity
- Fresh repository; first commit dated after receiving the assessment. No reuse of earlier Incubyte katas.
- Plagiarism (code copied from other repositories/developers) means immediate rejection.

---

## Part B — Additional engineering decisions (ours)

### E-1 Database and concurrency
| ID | Decision | Tier |
|---|---|---|
| E-1.1 | Supabase used **only as managed PostgreSQL**. Own Express auth and business logic. Backend never uses Supabase Auth, SDK, or keys. | ESSENTIAL |
| E-1.2 | Booking = one transaction: atomic conditional `UPDATE events … WHERE id=$1 AND deleted_at IS NULL AND starts_at > clock_timestamp() AND seats_available >= $n RETURNING ticket_price`, then `INSERT bookings` using the **returned** price. Any failure rolls back everything. | ESSENTIAL |
| E-1.3 | Isolation stays `READ COMMITTED`. No `SERIALIZABLE`, no Redis, no distributed locks, no version column. | ESSENTIAL |
| E-1.4 | A conditional `UPDATE`'s `WHERE` may reference **only the row being updated**. Cross-table checks (e.g. "has confirmed bookings") require locking the row in a **separate prior statement** and checking in a **new statement** (READ COMMITTED re-checks only the updated row, not other tables, after a lock wait). | ESSENTIAL |
| E-1.5 | Global lock order: **events before bookings**. | ESSENTIAL |
| E-1.6 | Time comparisons use the **database clock** (`clock_timestamp()`), never the app clock. | ESSENTIAL |
| E-1.7 | Set `lock_timeout` and `statement_timeout`. No bcrypt or network calls inside a transaction. | RECOMMENDED |
| E-1.8 | Supabase hardening: RLS enabled on every table with no policies; revoke grants from `anon`/`authenticated`; app uses pooled connection, migrations use a direct/session connection (verify against current Supabase docs). | ESSENTIAL |

### E-2 Booking model
| ID | Decision | Tier |
|---|---|---|
| E-2.1 | General-admission inventory (quantity only). | ESSENTIAL |
| E-2.2 | Seat maps, seat assignment, temporary holds, expiry jobs, SSE, WebSockets, queues. | REJECTED |

### E-3 Cancellation and pricing
| ID | Decision | Tier |
|---|---|---|
| E-3.1 | Cancel is one transaction: unlocked read of booking → lock event row → conditional `UPDATE bookings … WHERE status='confirmed' AND user_id=$u` → restore inventory. Error precedence: not found/not owner (404) → already cancelled (409) → window closed (409). | ESSENTIAL |
| E-3.2 | Non-owner and non-existent booking both return **404** (author's choice; the PDF does not prescribe the status code, so state this in the README). | ESSENTIAL (U-9 confirmed) |
| E-3.3 | Booking stores `unit_price` and `total_price`; DB `CHECK (total_price = unit_price * tickets)`. Frontend-submitted prices are never read. | ESSENTIAL |
| E-3.4 | `expectedUnitPrice` precondition (409 `PRICE_CHANGED`). Decided: skip for v1. | REJECTED (v1) |

### E-4 Data integrity
| ID | Decision | Tier |
|---|---|---|
| E-4.1 | `TIMESTAMPTZ` for all instants; `NUMERIC(10,2)` money; money never converted to JS `number` on the backend (strings end to end). | ESSENTIAL |
| E-4.2 | FKs `ON DELETE RESTRICT`; `CHECK`s: `seats_available >= 0`, `seats_available <= total_seats`, `total_seats BETWEEN 1 AND 10000000`, `tickets >= 1`, status enum, `(status='cancelled') = (cancelled_at IS NOT NULL)`. | ESSENTIAL |
| E-4.3 | Unique event code enforced by **constraint**; map SQLSTATE `23505` to 409. No check-then-insert. | ESSENTIAL |
| E-4.4 | Events carry `total_seats` (capacity) and `seats_available`. **`PUT` never writes either.** Inventory only increases through atomic `add-seats`. Reducing capacity is unsupported (U-8). `PUT` is a **full replacement** of the detail fields and rejects `seatsAvailable`/`totalSeats` with 400 pointing to `add-seats`. `POST /events` takes `seatsAvailable` (≥ 1) as the initial inventory. | ESSENTIAL |
| E-4.5 | Idempotency (lite): optional `Idempotency-Key` header on `POST …/book`; `bookings.idempotency_key` + unique partial index `(user_id, idempotency_key)`. Replay returns the original booking (200); same key with different payload returns 422. Requests without the header must still work. | RECOMMENDED |
| E-4.6 | Separate idempotency table, TTL cleanup, response caching. | REJECTED |
| E-4.7 | Event deletion is **soft delete** (`deleted_at`), blocked with 409 while confirmed bookings exist on a future event. Codes of deleted events are never reused. Booking history still shows deleted events. | ESSENTIAL (U-7 confirmed) |

### E-5 Security
| ID | Decision | Tier |
|---|---|---|
| E-5.1 | Public registration **always** creates role `user`; request schema never reads `role`. Admin provisioned by idempotent seed script from env vars; never logs or commits the password. | ESSENTIAL |
| E-5.2 | Auth middleware verifies the JWT then loads the user by id each request (no stale role claims). | RECOMMENDED (U-11 confirmed) |
| E-5.3 | bcrypt; password 8–72 bytes; login returns one generic error and runs a dummy hash compare for unknown emails; emails lower-cased. | ESSENTIAL |
| E-5.4 | JWT HS256 with claims `sub`, `jti`, `iat`, `exp`; secret ≥ 32 bytes from env; configurable expiry (default 4h). No refresh tokens. No server-side revocation: logout only clears the cookie, so a stolen token stays valid until expiry (documented limitation). | ESSENTIAL |
| E-5.5 | `helmet`, CORS allow-list, JSON body limit, rate limiting on register/login, parameterized SQL only, LIKE wildcards escaped in search. | ESSENTIAL |
| E-5.6 | Structured request logging without secrets or PII bodies. | RECOMMENDED |
| E-5.7 | **Cookie transport (U-14).** The JWT is set in an `HttpOnly` cookie (`Secure` configurable but mandatory when `NODE_ENV=production`; `SameSite=Strict` by default, configurable; `Path=/api`; `Max-Age` = JWT lifetime). `authenticate` also accepts `Authorization: Bearer` for non-browser clients. Tokens are never stored in browser storage. | ESSENTIAL |
| E-5.8 | **CSRF protection.** For unsafe methods authenticated **by cookie**: require header `X-CSRF-Token` equal to `HMAC-SHA256(JWT_SECRET, "csrf:" + jti)` (constant-time compare), and reject any request whose `Origin` header is present but not in the allow-list (also applied to login/register to stop login CSRF). Bearer-authenticated requests are exempt (browsers never attach them automatically). CORS: explicit allow-list with credentials, never `*`; allowed request headers include `X-CSRF-Token` and `Idempotency-Key`. | ESSENTIAL |
| E-5.9 | Rate limits are environment-configured (`RATE_LIMIT_ENABLED`, per-route max and window); defaults: login 20 per 15 min per IP, register 20 per hour per IP. Test environment disables them via config (no `NODE_ENV` branches in production code); one dedicated test runs the limiter with a low limit. `TRUST_PROXY` is configurable. | RECOMMENDED |

### E-6 Testing
| ID | Decision | Tier |
|---|---|---|
| E-6.1 | Unit tests: services with mocked repositories (all business rules, error precedence). | ESSENTIAL |
| E-6.2 | Integration tests: real PostgreSQL (local Docker), covering SQL, constraints, and transactions. Written test-first like everything else. | ESSENTIAL |
| E-6.3 | Concurrency tests: N parallel bookings on a small inventory; parallel double-cancel; parallel same-key bookings; book-vs-cancel; delete-vs-book. Assert the invariant in `ARCHITECTURE.md` §5. | ESSENTIAL |
| E-6.4 | Test DB guard: tests read only `TEST_DATABASE_URL`, refuse non-local hosts or databases not ending `_test`. | ESSENTIAL |
| E-6.5 | Coverage targets: ≥ 90% backend lines overall; every branch of booking/cancel/add-seats/delete rules covered. Coverage must not be gamed. | RECOMMENDED |
| E-6.6 | Frontend tests target logic and critical flows (price math, availability state, duplicate-submit guard, error display), not every component. | RECOMMENDED |

### E-7 Frontend
| ID | Decision | Tier |
|---|---|---|
| E-7.1 | React + Vite + TypeScript, Tailwind, React Router. TanStack Query for server state. | RECOMMENDED |
| E-7.2 | Booking dialog: quantity stepper bounded by availability, instant **estimated** total (display only), submit disabled while pending, new `Idempotency-Key` per intent (regenerated when quantity changes), clear errors, confirmation view. On 409, refetch and show the server's message. | ESSENTIAL |
| E-7.3 | The UI can only reflect server rules, never enforce them. Admin routes hidden by role for UX; the server enforces. | ESSENTIAL |
| E-7.4 | Backend remains sole authority on inventory and success. | ESSENTIAL |
| E-7.5 | No token in `localStorage`/`sessionStorage`/IndexedDB. Session restored through `GET /api/auth/me`; the CSRF token lives in memory only and is sent as `X-CSRF-Token` on unsafe requests; requests use `credentials: 'include'`. In dev the Vite proxy serves `/api` same-origin. Money is formatted for INR with `Intl.NumberFormat`. | ESSENTIAL |

### E-8 Out of scope
`expectedUnitPrice` precondition, payments, refunds, email notifications, waitlists, admin cancellation of others' bookings, multi-currency, venue time zones, i18n, pagination (v1), password reset, email verification, refresh tokens.

### E-9 Coming soon events
| ID | Decision | Tier |
|---|---|---|
| E-9.1 | `events.booking_opens_at TIMESTAMPTZ NULL`. `NULL` means open immediately (preserves all current behavior and PDF-style requests that omit the field). | ESSENTIAL |
| E-9.2 | DB constraint: `CHECK (booking_opens_at IS NULL OR booking_opens_at < starts_at)`. | ESSENTIAL |
| E-9.3 | Booking is allowed only when `booking_opens_at IS NULL OR booking_opens_at <= clock_timestamp()` (database clock, same transaction/statement as the existing atomic seat `UPDATE`; predicate references only the event's own row, per E-1.4). No new locks, no new transaction steps. | ESSENTIAL |
| E-9.4 | `POST /api/events`: `bookingOpensAt` optional (ISO-8601 with offset/`Z`, or `null`; omitted = `null`). `PUT /api/events/:id` (full replacement): the key `bookingOpensAt` is **required** but nullable (`null` = open immediately), so an omitted key never silently re-opens a scheduled event. | ESSENTIAL |
| E-9.5 | Validation: `bookingOpensAt` must be strictly before `startsAt`. A value in the past is allowed (edit form re-sends existing past values). Timezone-less strings are rejected (same rule as `startsAt`). | ESSENTIAL |
| E-9.6 | Moving `bookingOpensAt` into the future after bookings exist is allowed (pauses new sales; existing bookings stay valid and cancellable; cancellation never depends on `bookingOpensAt`). | RECOMMENDED |
| E-9.7 | New error: HTTP 409, code `BOOKING_NOT_OPEN`, message `"Bookings for this event haven't opened yet."`, `details: { bookingOpensAt }` (ISO UTC). Diagnosis precedence in book flow: validation 400 → not found/deleted 404 → `EVENT_STARTED` → `BOOKING_NOT_OPEN` → `SOLD_OUT` → `INSUFFICIENT_SEATS`. Idempotent replay of an existing booking is still checked before all of this. | ESSENTIAL |
| E-9.8 | `GET /api/events` and `GET /api/events/search` keep their meaning (`starts_at > now`, not deleted) and include coming-soon events with `bookingOpensAt` (`null` or ISO UTC string). No new endpoints or filter parameters. | ESSENTIAL |
| E-9.9 | `add-seats`, `PUT`, and `DELETE` behave as before and work on coming-soon events. | ESSENTIAL |
| E-9.10 | Event JSON gains only `bookingOpensAt`. No descriptions, images, notifications, "notify me", reminders, waitlists, or countdown timers. | ESSENTIAL |
| E-9.11 | Client state function: `getBookingState({ seatsAvailable, startsAt, bookingOpensAt, now })` → `started \| not_open \| sold_out \| available` in that precedence (mirrors server). `"Few left"` remains a presentation overlay on `available`. Client time is only a display hint; the server decides. | ESSENTIAL |

---

## Part C — Decisions

### C.1 Confirmed by the author (2026-12-11)
| ID | Decision |
|---|---|
| U-1 | Trailer for the Antigravity agent: `Co-authored-by: Antigravity with Gemini 4 Hydrogen <noreply@antigravity.dev>` (name as supplied by the author; it must match what the tool reports, see V-2). Any other AI tool whose output is in a commit gets its own trailer (e.g. Claude for Phase 0 documents). |
| U-2 | **Include all sessions** in `prompts/`, raw, including the analysis and spec-generation sessions. |
| U-3 | Currency **INR**. DB stores amounts only; frontend uses `VITE_CURRENCY_CODE=INR` and `Intl.NumberFormat('en-IN')`. |
| U-4 | Category: free text, trimmed, lower-cased; UI suggests concert/conference/sports/theatre. |
| U-5 | Event code: trimmed, upper-cased, 3–32 chars of `A-Z 0-9 - _`. |
| U-6 | Creating or updating an event into the past is rejected (400). Past events in tests come from SQL fixtures. |
| U-7 | Delete: 409 `EVENT_HAS_ACTIVE_BOOKINGS` for a future event with confirmed bookings; otherwise soft delete. |
| U-8 | Lowering capacity is unsupported. |
| U-9 | Non-owner cancel returns **404**. |
| U-10 | List and search return upcoming events only (sold-out included); no past-event view for admins in v1. |
| U-11 | Auth middleware loads the user per request. |
| U-12 | Resources returned directly (arrays for lists), camelCase, money as strings, errors `{ "error": { "code", "message", "details?" } }`. All API routes under `/api`; `/health` at the root. |
| U-13 | Admins may book. |
| U-14 | **Changed:** HttpOnly cookie + CSRF protection (E-5.7, E-5.8), no `localStorage`. |
| U-15 | `pg` + `node-pg-migrate`. |
| U-16 | Events with confirmed bookings may be edited; no notifications; cancellation uses current `starts_at`. |
| U-17 | Deployment deferred until the application is complete. Constraint from U-14: frontend and API must be same-site or served through a same-origin proxy/rewrite (see ARCHITECTURE §10). |
| — | `total_seats` ≥ 1 (API and DB). `add-seats`: integer 1–100000 per call; total capacity ≤ 10,000,000. |
| — | `PUT /api/events/:id`: full replacement of `eventCode, name, venue, category, startsAt, ticketPrice`. Deleted event → 404. Started event → 409 `EVENT_STARTED` (same for `add-seats`). |
| — | Search: `name` and `venue` partial, case-insensitive (`ILIKE`, wildcards escaped); `category` exact on the lower-cased value; `from`/`to` inclusive ISO-8601 timestamps; `minPrice`/`maxPrice` inclusive. All combined with AND. |
| — | Rate limits: defaults in E-5.9, configurable, relaxed via test config. |
| — | Postgres major version **17** (`17.12` verified on Supabase `event-booking-system`, V-1). |
| U-18 | **Include** `token` in `POST /api/auth/login` response body alongside `user` and `csrfToken` (SPA ignores it). |
| U-20 | Accept `GET /api/auth/me`, `POST /api/auth/logout`, and `GET /health`. |
| — | **Coming soon events (E-9):** `booking_opens_at TIMESTAMPTZ NULL` (`NULL` = open immediately), `bookingOpensAt` optional on `POST /api/events`, required-nullable on `PUT /api/events/:id`, strictly `< startsAt`, past values allowed, moving into future pauses new sales while keeping existing bookings cancellable, 409 `BOOKING_NOT_OPEN` with `{ bookingOpensAt }` between `EVENT_STARTED` and `SOLD_OUT`. |

### C.2 Still open or needing verification
| ID | Item | Default until confirmed |
|---|---|---|
| V-2 | Verify the exact name Antigravity reports for itself and update AGENTS §3 if different. | Name in U-1 |
| U-19 | Cookie `SameSite`: `Strict` by default. Deployment must keep frontend and API same-site, or use `SameSite=None; Secure` (CSRF defenses still apply). Decide at deployment time. | `Strict` |

---

## Part D — Derived API contract

All routes are under `/api` except `/health`. IDs are UUIDs (malformed ID → 404). Timestamps are ISO-8601 with explicit offset or `Z`; strings without offset are rejected. Money is a decimal string with at most 2 fraction digits.

**Authentication transport:** cookie (browser) or `Authorization: Bearer <jwt>` (non-browser). Unsafe requests authenticated by cookie must send `X-CSRF-Token`. `POST …/book` accepts optional `Idempotency-Key` (8–128 chars).

**Resources**
- Event: `id, eventCode, name, venue, category, startsAt, bookingOpensAt, ticketPrice, seatsAvailable, totalSeats`
- Create body: `eventCode, name, venue, category, startsAt, ticketPrice, seatsAvailable` (initial inventory, ≥ 1; sets both `totalSeats` and `seatsAvailable`), plus optional `bookingOpensAt` (ISO-8601 with offset/`Z` or `null`)
- Update (`PUT`) body: `eventCode, name, venue, category, startsAt, bookingOpensAt, ticketPrice`, all required (`bookingOpensAt` nullable)
- Booking: `id, eventId, tickets, unitPrice, totalPrice, status, bookedAt, cancelledAt`; `GET /bookings/me` also embeds `event: { eventCode, name, venue, startsAt, deleted }`

| Endpoint | Success | Errors (code → status) |
|---|---|---|
| `POST /api/auth/register` | 201 user (no session created) | `VALIDATION_ERROR` 400, `EMAIL_EXISTS` 409, `ORIGIN_NOT_ALLOWED` 403, `RATE_LIMITED` 429 |
| `POST /api/auth/login` | 200 `{ user, csrfToken, token }` + `Set-Cookie` | 400, `INVALID_CREDENTIALS` 401, 403 origin, 429 |
| `GET /api/auth/me` | 200 `{ user, csrfToken }` | `UNAUTHENTICATED` 401 |
| `POST /api/auth/logout` | 204, cookie cleared | 403 origin / CSRF when cookie-authenticated |
| `GET /api/events` | 200 array (upcoming, includes sold out) | 401 |
| `GET /api/events/search` | 200 array | 400 (`from > to`, `minPrice > maxPrice`, bad formats), 401 |
| `POST /api/events` | 201 event | 400, 401, `FORBIDDEN` 403, `CSRF_INVALID` 403, `EVENT_CODE_EXISTS` 409 |
| `PUT /api/events/:id` | 200 event | 400, 401, 403, `NOT_FOUND` 404, `EVENT_STARTED` 409, `EVENT_CODE_EXISTS` 409 |
| `DELETE /api/events/:id` | 204 | 401, 403, 404, `EVENT_HAS_ACTIVE_BOOKINGS` 409 |
| `POST /api/events/:id/book` | 201 booking (200 on idempotent replay) | `INVALID_TICKET_COUNT` 400, 401, `CSRF_INVALID` 403, 404, `EVENT_STARTED` / `BOOKING_NOT_OPEN` / `SOLD_OUT` / `INSUFFICIENT_SEATS` 409, `IDEMPOTENCY_KEY_REUSED` 422 |
| `POST /api/events/:id/add-seats` | 200 event | `VALIDATION_ERROR` 400 (integer 1–100000), `SEAT_LIMIT_EXCEEDED` 400, 401, 403, 404, `EVENT_STARTED` 409 |
| `GET /api/bookings/me` | 200 array (includes cancelled and deleted events) | 401 |
| `POST /api/bookings/:id/cancel` | 200 booking | 401, 403 CSRF, `NOT_FOUND` 404 (missing or not owner), `ALREADY_CANCELLED` 409, `CANCELLATION_CLOSED` 409 |
| `GET /health` | 200, no DB detail | — |

Route `/api/events/search` must be registered **before** `/api/events/:id`.

**Book error precedence (after idempotent replay check):** validation 400 (`INVALID_TICKET_COUNT`) → not found/deleted 404 → `EVENT_STARTED` 409 → `BOOKING_NOT_OPEN` 409 → `SOLD_OUT` 409 → `INSUFFICIENT_SEATS` 409.

## Traceability rule
Every `BR-*` and every ESSENTIAL `E-*` item must map to at least one named test in `docs/TRACEABILITY.md`.
