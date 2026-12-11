# Traceability

Maps each requirement to the tests that prove it. Update in the same commit that adds the test.

| Requirement | Tier | Test file / name |
|---|---|---|
| BR-1 Unique event code (create and update) | Unit & Integration | `events.repository.test.ts`, `events.http.test.ts` (create, own-code update, deleted-code non-reuse) |
| BR-2 Ticket count validation, seats unchanged on rejection | | |
| BR-3 No booking of past events | | |
| BR-4 Booking record and price snapshot | | |
| BR-5 Cancellation rules, no double cancel | | |
| E-1.2 Atomic reserve + insert, full rollback on failure | | |
| E-1.3/E-1.4 Concurrency invariant (parallel bookings) | | |
| E-1.5 Lock order (book vs cancel vs delete races) | | |
| E-1.6 DB-clock time checks | | |
| E-1.8 RLS enabled, anon/authenticated revoked | Integration | `tests/integration/users.repository.test.ts` (`enables RLS on users table`) |
| E-2.1 General-admission inventory | | |
| E-3.1/E-3.2 Cancellation transaction, error precedence, 404 for non-owner | | |
| E-3.3 Backend-calculated totals, client price ignored | | |
| E-4.1 NUMERIC money as strings | Unit & Integration | `eventService.test.ts` (`BigInt` paise check), `events.repository.test.ts` (`ticketPrice` string) |
| E-4.2 DB CHECK constraints | | |
| E-4.3 Event code unique constraint mapping (23505 to 409) | Integration | `events.repository.test.ts`, `events.http.test.ts` (`EVENT_CODE_EXISTS`) |
| E-4.4 PUT never writes seats; add-seats atomic | Unit & Integration | `eventService.test.ts`, `events.http.test.ts` (`PUT` rejects `seatsAvailable`; `add-seats` in Phase 5/6) |
| E-4.5 Idempotency replay, mismatch, concurrent same key | | |
| E-4.7 Soft delete policy and booking history | Integration | `events.repository.test.ts`, `events.http.test.ts` (soft delete; booking check in Phase 5) |
| E-5.1 Register cannot set role; admin seed | Unit & Integration | `authService.test.ts`, `seedAdmin.test.ts`, `auth.http.test.ts` |
| E-5.3 Password rules, generic login error | Unit | `authService.test.ts` (byte length, dummy compare, `InvalidCredentialsError`) |
| E-5.4 JWT claims, expiry, config validation | Unit | `env.test.ts`, `authService.test.ts` (`sub` + `jti` claims) |
| E-5.5 Helmet/CORS/body limit/LIKE escaping | Integration | `auth.http.test.ts` (Helmet/CORS/Origin), `events.repository.test.ts` (`100%` LIKE wildcard escape) |
| E-5.7 Cookie attributes, Bearer support | Unit & Integration | `authMiddleware.test.ts`, `auth.http.test.ts` (`HttpOnly`, `SameSite`, `Secure`, `Path`, `Max-Age`) |
| E-5.8 CSRF token and origin guard | Unit & Integration | `authMiddleware.test.ts`, `auth.http.test.ts` (`X-CSRF-Token`, `ORIGIN_NOT_ALLOWED`) |
| E-5.9 Rate limits (configurable, test relaxation) | Unit & Integration | `env.test.ts`, `auth.http.test.ts` (`429 RATE_LIMITED`) |
| E-6.4 Test DB guard refuses non-local DB | Unit | `backend/tests/unit/guard.test.ts` (`assertSafeTestDatabaseUrl`) |
| E-7.2 Booking dialog (quantity, estimate, duplicate-submit, errors) | | |
| E-7.3/E-7.4 UI reflects but never enforces server rules | | |
| E-7.5 No token in browser storage; CSRF header sent | | |
