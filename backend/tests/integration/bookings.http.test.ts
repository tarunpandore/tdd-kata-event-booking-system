import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { AppConfig } from '../../src/config/env';
import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
import { PgBookingRepository } from '../../src/modules/bookings/booking.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

function makeConfig(): AppConfig {
  return {
    nodeEnv: 'test',
    port: 3000,
    databaseUrl: undefined,
    testDatabaseUrl: assertSafeTestDatabaseUrl(
      process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
    ),
    jwtSecret: 'integration-test-secret-at-least-32-bytes',
    jwtExpiresIn: '4h',
    cookieName: 'auth_token',
    cookieSecure: false,
    cookieSameSite: 'Strict',
    corsOrigins: ['http://localhost:5173'],
    trustProxy: false,
    rateLimitEnabled: false,
    loginRateLimitMax: 20,
    loginRateLimitWindowMs: 900_000,
    registerRateLimitMax: 20,
    registerRateLimitWindowMs: 3_600_000,
  };
}

describe('Bookings HTTP endpoints (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const userRepo = new PgUserRepository(pool);
  const eventRepo = new PgEventRepository(pool);
  const bookingRepo = new PgBookingRepository(pool);
  const app = createApp(makeConfig(), { userRepo, eventRepo, bookingRepo });

  const futureIso = (hours = 24) => new Date(Date.now() + hours * 3_600_000).toISOString();

  async function createAndLogin(role: 'user' | 'admin', email: string) {
    if (role === 'admin') {
      const passwordHash = await bcrypt.hash('password123', 4);
      await userRepo.upsertAdmin({ name: 'Admin', email, passwordHash });
    } else {
      await request(app).post('/api/auth/register').send({
        name: 'User',
        email,
        password: 'password123',
      });
    }
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email, password: 'password123' });
    return {
      agent,
      token: res.body.token as string,
      csrfToken: res.body.csrfToken as string,
    };
  }

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('requires authentication and CSRF for cookie-authenticated booking', async () => {
    const unauth = await request(app)
      .post('/api/events/11111111-1111-4111-8111-111111111111/book')
      .send({ tickets: 1 });
    expect(unauth.status).toBe(401);

    const user = await createAndLogin('user', 'u@example.com');
    const noCsrf = await user.agent
      .post('/api/events/11111111-1111-4111-8111-111111111111/book')
      .send({ tickets: 1 });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe('CSRF_INVALID');
  });

  it('validates tickets (INVALID_TICKET_COUNT) without changing seats, supports idempotency, and allows admin booking', async () => {
    const admin = await createAndLogin('admin', 'admin@example.com');
    const user = await createAndLogin('user', 'buyer@example.com');

    const evRes = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'BOOK-HTTP-1',
        name: 'HTTP Show',
        venue: 'Arena',
        category: 'concert',
        startsAt: futureIso(24),
        ticketPrice: '250.00',
        seatsAvailable: 10,
      });
    const eventId = evRes.body.id as string;

    // Invalid ticket counts -> 400 INVALID_TICKET_COUNT, seats unchanged
    for (const badBody of [{ tickets: 0 }, { tickets: -1 }, { tickets: 1.5 }, { tickets: '2' }, {}]) {
      const bad = await user.agent
        .post(`/api/events/${eventId}/book`)
        .set('X-CSRF-Token', user.csrfToken)
        .send(badBody);
      expect(bad.status).toBe(400);
      expect(bad.body.error.code).toBe('INVALID_TICKET_COUNT');
    }

    const eventsAfterBad = await user.agent.get('/api/events');
    expect(eventsAfterBad.body[0].seatsAvailable).toBe(10);

    // Valid booking with Idempotency-Key -> 201
    const book1 = await user.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', 'http-idem-key-001')
      .send({ tickets: 3 });
    expect(book1.status).toBe(201);
    expect(book1.body.unitPrice).toBe('250.00');
    expect(book1.body.totalPrice).toBe('750.00');
    expect(book1.body.status).toBe('confirmed');

    // Replay -> 200
    const replay = await user.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', 'http-idem-key-001')
      .send({ tickets: 3 });
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(book1.body.id);

    // Same key, different payload -> 422
    const mismatch = await user.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Idempotency-Key', 'http-idem-key-001')
      .send({ tickets: 4 });
    expect(mismatch.status).toBe(422);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    // Admin may also book (U-13)
    const adminBook = await admin.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ tickets: 2 });
    expect(adminBook.status).toBe(201);

    // GET /api/bookings/me returns user's bookings with embedded event
    const myBookings = await user.agent.get('/api/bookings/me');
    expect(myBookings.status).toBe(200);
    expect(myBookings.body).toHaveLength(1);
    expect(myBookings.body[0].event).toEqual(
      expect.objectContaining({
        eventCode: 'BOOK-HTTP-1',
        name: 'HTTP Show',
        deleted: false,
      }),
    );
  });

  it('POST /api/bookings/:id/cancel enforces ownership, CSRF, restores seats, and blocks double cancel', async () => {
    const admin = await createAndLogin('admin', 'admin-c@example.com');
    const owner = await createAndLogin('user', 'owner-c@example.com');
    const other = await createAndLogin('user', 'other-c@example.com');

    const evRes = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'CANCEL-HTTP-1',
        name: 'Cancel Show',
        venue: 'Arena',
        category: 'concert',
        startsAt: futureIso(24),
        ticketPrice: '300.00',
        seatsAvailable: 10,
      });
    const eventId = evRes.body.id as string;

    const bookRes = await owner.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.id as string;

    const noCsrf = await owner.agent.post(`/api/bookings/${bookingId}/cancel`);
    expect(noCsrf.status).toBe(403);

    const nonOwner = await other.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('X-CSRF-Token', other.csrfToken);
    expect(nonOwner.status).toBe(404);

    const badUuid = await owner.agent
      .post('/api/bookings/not-a-uuid/cancel')
      .set('X-CSRF-Token', owner.csrfToken);
    expect(badUuid.status).toBe(404);

    const cancelOk = await owner.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(cancelOk.status).toBe(200);
    expect(cancelOk.body.status).toBe('cancelled');
    expect(cancelOk.body.cancelledAt).not.toBeNull();

    const eventsAfter = await owner.agent.get('/api/events');
    expect(eventsAfter.body[0].seatsAvailable).toBe(10);

    const doubleCancel = await owner.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(doubleCancel.status).toBe(409);
    expect(doubleCancel.body.error.code).toBe('ALREADY_CANCELLED');
  });

  it('returns 409 BOOKING_NOT_OPEN with bookingOpensAt details when booking before opening, and 400 first for invalid tickets', async () => {
    const admin = await createAndLogin('admin', 'admin-soon@example.com');
    const user = await createAndLogin('user', 'user-soon@example.com');

    const opensAt = futureIso(24);
    const evRes = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'SOON-HTTP-1',
        name: 'Soon HTTP Show',
        venue: 'Arena',
        category: 'concert',
        startsAt: futureIso(72),
        bookingOpensAt: opensAt,
        ticketPrice: '500.00',
        seatsAvailable: 10,
      });
    const eventId = evRes.body.id as string;

    // Invalid ticket count still 400 first
    const badQty = await user.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ tickets: 0 });
    expect(badQty.status).toBe(400);
    expect(badQty.body.error.code).toBe('INVALID_TICKET_COUNT');

    // Coming-soon booking -> 409 BOOKING_NOT_OPEN
    const notOpen = await user.agent
      .post(`/api/events/${eventId}/book`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ tickets: 2 });
    expect(notOpen.status).toBe(409);
    expect(notOpen.body.error.code).toBe('BOOKING_NOT_OPEN');
    expect(notOpen.body.error.message).toBe("Bookings for this event haven't opened yet.");
    expect(notOpen.body.error.details).toEqual({ bookingOpensAt: new Date(opensAt).toISOString() });

    const listAfter = await user.agent.get('/api/events');
    expect(listAfter.body[0].seatsAvailable).toBe(10);
  });
});
