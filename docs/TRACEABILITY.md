# Traceability

Maps each requirement to the tests that prove it. Update in the same commit that adds the test.

| Requirement | Tier | Test file / name |
|---|---|---|
| BR-1 Unique event code (create and update) | | |
| BR-2 Ticket count validation, seats unchanged on rejection | | |
| BR-3 No booking of past events | | |
| BR-4 Booking record and price snapshot | | |
| BR-5 Cancellation rules, no double cancel | | |
| E-1.2 Atomic reserve + insert, full rollback on failure | | |
| E-1.3/E-1.4 Concurrency invariant (parallel bookings) | | |
| E-1.5 Lock order (book vs cancel vs delete races) | | |
| E-1.6 DB-clock time checks | | |
| E-1.8 RLS enabled, anon/authenticated revoked | | |
| E-2.1 General-admission inventory | | |
| E-3.1/E-3.2 Cancellation transaction, error precedence, 404 for non-owner | | |
| E-3.3 Backend-calculated totals, client price ignored | | |
| E-4.1 NUMERIC money as strings | | |
| E-4.2 DB CHECK constraints | | |
| E-4.3 Event code unique constraint mapping (23505 to 409) | | |
| E-4.4 PUT never writes seats; add-seats atomic | | |
| E-4.5 Idempotency replay, mismatch, concurrent same key | | |
| E-4.7 Soft delete policy and booking history | | |
| E-5.1 Register cannot set role; admin seed | | |
| E-5.3 Password rules, generic login error | | |
| E-5.4 JWT claims, expiry, config validation | | |
| E-5.5 Helmet/CORS/body limit/LIKE escaping | | |
| E-5.7 Cookie attributes, Bearer support | | |
| E-5.8 CSRF token and origin guard | | |
| E-5.9 Rate limits (configurable, test relaxation) | | |
| E-6.4 Test DB guard refuses non-local DB | Unit | `backend/tests/unit/guard.test.ts` (`assertSafeTestDatabaseUrl`) |
| E-7.2 Booking dialog (quantity, estimate, duplicate-submit, errors) | | |
| E-7.3/E-7.4 UI reflects but never enforces server rules | | |
| E-7.5 No token in browser storage; CSRF header sent | | |
