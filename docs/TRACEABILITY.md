# Traceability

Maps each requirement to the tests that prove it. Update in the same commit that adds the test.

| Requirement | Tier | Test file / name |
|---|---|---|
| BR-1 Unique event code (create and update) | Unit & Integration | `events.repository.test.ts`, `events.http.test.ts` (create, own-code update, deleted-code non-reuse) |
| BR-2 Ticket count validation, seats unchanged on rejection | Unit & Integration | `bookingService.test.ts`, `bookings.http.test.ts` (`INVALID_TICKET_COUNT`, seats unchanged) |
| BR-3 No booking of past events | Integration | `bookings.repository.test.ts` (`EVENT_STARTED`) |
| BR-4 Booking record and price snapshot | Integration | `bookings.repository.test.ts` (price snapshot survives price edit), `bookings.http.test.ts` |
| BR-5 Cancellation rules, no double cancel | Unit & Integration | `bookingService.test.ts`, `bookings.repository.test.ts`, `bookings.http.test.ts` |
| E-1.2 Atomic reserve + insert, full rollback on failure | Integration | `bookings.repository.test.ts`, `bookings.concurrency.test.ts` |
| E-1.3/E-1.4 Concurrency invariant (parallel bookings) | Integration | `bookings.concurrency.test.ts` (20 parallel bookings on capacity 5 -> 5 successes) |
| E-1.5 Lock order (book vs cancel vs delete races) | Integration | `bookings.concurrency.test.ts` (delete-vs-book, double-cancel, book-vs-cancel, add-seats-vs-book) |
| E-1.6 DB-clock time checks | Integration | `events.repository.test.ts`, `bookings.repository.test.ts` (`clock_timestamp()`) |
| E-1.8 RLS enabled, anon/authenticated revoked | Integration | `tests/integration/users.repository.test.ts` (`enables RLS on users table`) |
| E-2.1 General-admission inventory | Integration | `bookings.repository.test.ts`, `bookings.http.test.ts` |
| E-3.1/E-3.2 Cancellation transaction, error precedence, 404 for non-owner | Integration | `bookings.repository.test.ts`, `bookings.http.test.ts` (non-owner 404, `ALREADY_CANCELLED`, `CANCELLATION_CLOSED`) |
| E-3.3 Backend-calculated totals, client price ignored | Integration | `bookings.repository.test.ts` (`unit_price * tickets` in SQL) |
| E-4.1 NUMERIC money as strings | Unit & Integration | `eventService.test.ts` (`BigInt` paise check), `events.repository.test.ts` (`ticketPrice` string) |
| E-4.2 DB CHECK constraints | Integration | `bookings.repository.test.ts` (`total_price`, `cancelled_at` CHECKs) |
| E-4.3 Event code unique constraint mapping (23505 to 409) | Integration | `events.repository.test.ts`, `events.http.test.ts` (`EVENT_CODE_EXISTS`) |
| E-4.4 PUT never writes seats; add-seats atomic | Unit & Integration | `eventService.test.ts`, `events.repository.test.ts`, `events.http.test.ts` (`PUT` rejects seats; `add-seats` atomic + `SEAT_LIMIT_EXCEEDED`) |
| E-4.5 Idempotency replay, mismatch, concurrent same key | Integration | `bookings.repository.test.ts`, `bookings.concurrency.test.ts`, `bookings.http.test.ts` |
| E-4.7 Soft delete policy and booking history | Integration | `bookings.repository.test.ts` (`EVENT_HAS_ACTIVE_BOOKINGS`, past soft delete, history) |
| E-5.1 Register cannot set role; admin seed | Unit & Integration | `authService.test.ts`, `seedAdmin.test.ts`, `auth.http.test.ts` |
| E-5.3 Password rules, generic login error | Unit | `authService.test.ts` (byte length, dummy compare, `InvalidCredentialsError`) |
| E-5.4 JWT claims, expiry, config validation | Unit | `env.test.ts`, `authService.test.ts` (`sub` + `jti` claims) |
| E-5.5 Helmet/CORS/body limit/LIKE escaping | Integration | `auth.http.test.ts` (Helmet/CORS/Origin), `events.repository.test.ts` (`100%` LIKE wildcard escape) |
| E-5.7 Cookie attributes, Bearer support | Unit & Integration | `authMiddleware.test.ts`, `auth.http.test.ts` (`HttpOnly`, `SameSite`, `Secure`, `Path`, `Max-Age`) |
| E-5.8 CSRF token and origin guard | Unit & Integration | `authMiddleware.test.ts`, `auth.http.test.ts` (`X-CSRF-Token`, `ORIGIN_NOT_ALLOWED`) |
| E-5.9 Rate limits (configurable, test relaxation) | Unit & Integration | `env.test.ts`, `auth.http.test.ts` (`429 RATE_LIMITED`) |
| E-6.4 Test DB guard refuses non-local DB | Unit | `backend/tests/unit/guard.test.ts` (`assertSafeTestDatabaseUrl`) |
| E-7.2 Booking dialog (quantity, estimate, duplicate-submit, errors) | Frontend | `frontend/src/tests/bookingDialog.test.tsx` (stepper, estimate, in-flight disable, 409, retry) |
| E-7.3/E-7.4 UI reflects but never enforces server rules | Frontend | `frontend/src/tests/lib.test.ts` (`getEventAvailability`), `bookingDialog.test.tsx` (server total) |
| E-7.5 No token in browser storage; CSRF header sent | Frontend | `frontend/src/tests/apiClient.test.ts` (`credentials: include`, `X-CSRF-Token`, 401 handler) |
| E-9.1/E-9.2 `booking_opens_at` column + `CHECK (< starts_at)` | Integration | `events.repository.test.ts` (migration & constraint checks) |
| E-9.3/E-9.7 Booking opening enforcement, `BOOKING_NOT_OPEN` 409, precedence | Unit, Integration & Concurrency | `bookingService.test.ts`, `bookings.repository.test.ts`, `bookings.http.test.ts`, `bookings.concurrency.test.ts` |
| E-9.4/E-9.5 `bookingOpensAt` validation on create/update | Unit & Integration | `eventService.test.ts`, `events.repository.test.ts`, `events.http.test.ts` |
| E-9.6/E-9.8/E-9.9 Pause via future `bookingOpensAt`, list/search, add-seats/delete/cancel unaffected | Integration | `events.http.test.ts`, `bookings.http.test.ts`, `bookings.repository.test.ts` |
| E-9.11 Client `getBookingState`, sectioned events, coming-soon card/sheet, 409 `BOOKING_NOT_OPEN`, admin form | Frontend | `frontend/src/tests/lib.test.ts`, `frontend/src/tests/eventsComingSoon.test.tsx`, `frontend/src/tests/bookingDialog.test.tsx`, `frontend/src/tests/adminEventForm.test.tsx` |
| Demo seed script (`seedDemoEvents`) | Integration | `backend/tests/integration/seedDemo.test.ts` |
