import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../../src/app';
import type { AppConfig } from '../../src/config/env';
import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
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

describe('Events HTTP endpoints (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const userRepo = new PgUserRepository(pool);
  const eventRepo = new PgEventRepository(pool);
  const app = createApp(makeConfig(), { userRepo, eventRepo });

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
    await pool.query('TRUNCATE TABLE events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('requires authentication for GET /api/events and /api/events/search', async () => {
    const r1 = await request(app).get('/api/events');
    expect(r1.status).toBe(401);

    const r2 = await request(app).get('/api/events/search?q=conf');
    expect(r2.status).toBe(401);
  });

  it('forbids standard users from POST, PUT, DELETE /api/events', async () => {
    const user = await createAndLogin('user', 'user@example.com');

    const c = await user.agent
      .post('/api/events')
      .set('X-CSRF-Token', user.csrfToken)
      .send({
        eventCode: 'CONF-1',
        name: 'Conf',
        venue: 'Hall',
        category: 'conference',
        startsAt: futureIso(),
        ticketPrice: '100.00',
        seatsAvailable: 10,
      });
    expect(c.status).toBe(403);
    expect(c.body.error.code).toBe('FORBIDDEN');

    const u = await user.agent
      .put('/api/events/11111111-1111-4111-8111-111111111111')
      .set('X-CSRF-Token', user.csrfToken)
      .send({
        eventCode: 'CONF-1',
        name: 'Conf',
        venue: 'Hall',
        category: 'conference',
        startsAt: futureIso(),
        bookingOpensAt: null,
        ticketPrice: '100.00',
      });
    expect(u.status).toBe(403);

    const d = await user.agent
      .delete('/api/events/11111111-1111-4111-8111-111111111111')
      .set('X-CSRF-Token', user.csrfToken);
    expect(d.status).toBe(403);
  });

  it('allows admin to create, update, list, search, and soft-delete events, enforcing code uniqueness and UUID params', async () => {
    const admin = await createAndLogin('admin', 'admin@example.com');
    const user = await createAndLogin('user', 'buyer@example.com');

    const created = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'rock-2026',
        name: 'Rock Festival',
        venue: 'Stadium',
        category: 'Concert',
        startsAt: futureIso(24),
        ticketPrice: '999.00',
        seatsAvailable: 500,
      });

    expect(created.status).toBe(201);
    expect(created.body.eventCode).toBe('ROCK-2026');
    expect(created.body.category).toBe('concert');
    expect(created.body.ticketPrice).toBe('999.00');
    expect(created.body.totalSeats).toBe(500);

    const eventId = created.body.id as string;

    // Duplicate code -> 409
    const dup = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ROCK-2026',
        name: 'Another',
        venue: 'Other',
        category: 'concert',
        startsAt: futureIso(48),
        ticketPrice: '500.00',
        seatsAvailable: 100,
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EVENT_CODE_EXISTS');

    // User lists and searches
    const listRes = await user.agent.get('/api/events');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);

    const searchRes = await user.agent.get('/api/events/search?q=Rock&category=concert');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body).toHaveLength(1);

    const badSearch = await user.agent.get('/api/events/search?minPrice=500&maxPrice=100');
    expect(badSearch.status).toBe(400);

    // PUT rejects seatsAvailable
    const badPut = await admin.agent
      .put(`/api/events/${eventId}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ROCK-2026',
        name: 'Rock Festival',
        venue: 'Stadium',
        category: 'concert',
        startsAt: futureIso(24),
        bookingOpensAt: null,
        ticketPrice: '999.00',
        seatsAvailable: 1000,
      });
    expect(badPut.status).toBe(400);

    // Malformed UUID -> 404
    const badId = await admin.agent
      .put('/api/events/not-a-uuid')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ROCK-2026',
        name: 'Rock Festival',
        venue: 'Stadium',
        category: 'concert',
        startsAt: futureIso(24),
        bookingOpensAt: null,
        ticketPrice: '999.00',
      });
    expect(badId.status).toBe(404);

    // Valid PUT with same code
    const updated = await admin.agent
      .put(`/api/events/${eventId}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ROCK-2026',
        name: 'Rock Festival Finale',
        venue: 'Mega Stadium',
        category: 'concert',
        startsAt: futureIso(36),
        bookingOpensAt: null,
        ticketPrice: '1299.00',
      });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe('Rock Festival Finale');

    // Soft delete -> 204, code cannot be reused, no longer listed
    const delRes = await admin.agent
      .delete(`/api/events/${eventId}`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(delRes.status).toBe(204);

    const listAfterDel = await user.agent.get('/api/events');
    expect(listAfterDel.body).toHaveLength(0);

    const reuseCode = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ROCK-2026',
        name: 'New Rock',
        venue: 'Hall',
        category: 'concert',
        startsAt: futureIso(48),
        ticketPrice: '500.00',
        seatsAvailable: 50,
      });
    expect(reuseCode.status).toBe(409);
  });

  it('POST /api/events/:id/add-seats enforces admin role, validates seats, and increments capacity', async () => {
    const admin = await createAndLogin('admin', 'admin2@example.com');
    const user = await createAndLogin('user', 'user2@example.com');

    const created = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'ADD-HTTP-1',
        name: 'Add Seats Event',
        venue: 'Hall',
        category: 'conference',
        startsAt: futureIso(24),
        ticketPrice: '200.00',
        seatsAvailable: 20,
      });
    const eventId = created.body.id as string;

    const forbidden = await user.agent
      .post(`/api/events/${eventId}/add-seats`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ seats: 10 });
    expect(forbidden.status).toBe(403);

    const invalid = await admin.agent
      .post(`/api/events/${eventId}/add-seats`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ seats: 0 });
    expect(invalid.status).toBe(400);

    const ok = await admin.agent
      .post(`/api/events/${eventId}/add-seats`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ seats: 30 });
    expect(ok.status).toBe(200);
    expect(ok.body.totalSeats).toBe(50);
    expect(ok.body.seatsAvailable).toBe(50);
  });

  it('supports bookingOpensAt on POST/PUT/GET list/GET search and enforces required nullable key on PUT', async () => {
    const admin = await createAndLogin('admin', 'admin@example.com');
    const user = await createAndLogin('user', 'user@example.com');

    const opensAt = futureIso(24);
    const startsAt = futureIso(72);

    // Create coming-soon event
    const soonRes = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'SOON-1',
        name: 'Coming Soon Show',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt,
        bookingOpensAt: opensAt,
        ticketPrice: '750.00',
        seatsAvailable: 100,
      });
    expect(soonRes.status).toBe(201);
    expect(soonRes.body.bookingOpensAt).toBe(new Date(opensAt).toISOString());

    // Create open event (omitted bookingOpensAt -> null)
    const openRes = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'OPEN-1',
        name: 'Open Show',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt,
        ticketPrice: '500.00',
        seatsAvailable: 50,
      });
    expect(openRes.status).toBe(201);
    expect(openRes.body.bookingOpensAt).toBeNull();

    // Reject bookingOpensAt >= startsAt
    const badCreate = await admin.agent
      .post('/api/events')
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'BAD-OPEN',
        name: 'Bad',
        venue: 'Hall',
        category: 'concert',
        startsAt: opensAt,
        bookingOpensAt: startsAt,
        ticketPrice: '100.00',
        seatsAvailable: 10,
      });
    expect(badCreate.status).toBe(400);
    expect(badCreate.body.error.code).toBe('VALIDATION_ERROR');

    // List and search include coming-soon events and AND-combine filters
    const listRes = await user.agent.get('/api/events');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(2);
    const listedSoon = listRes.body.find((e: { eventCode: string }) => e.eventCode === 'SOON-1');
    expect(listedSoon.bookingOpensAt).toBe(new Date(opensAt).toISOString());

    const searchRes = await user.agent.get('/api/events/search?venue=Grand&minPrice=600');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.map((e: { eventCode: string }) => e.eventCode)).toEqual(['SOON-1']);

    // PUT without bookingOpensAt key -> 400 VALIDATION_ERROR
    const missingKeyPut = await admin.agent
      .put(`/api/events/${soonRes.body.id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'SOON-1',
        name: 'Coming Soon Show',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt,
        ticketPrice: '750.00',
      });
    expect(missingKeyPut.status).toBe(400);
    expect(missingKeyPut.body.error.code).toBe('VALIDATION_ERROR');

    // PUT turns scheduled event into open (null)
    const toOpenPut = await admin.agent
      .put(`/api/events/${soonRes.body.id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'SOON-1',
        name: 'Coming Soon Show',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt,
        bookingOpensAt: null,
        ticketPrice: '750.00',
      });
    expect(toOpenPut.status).toBe(200);
    expect(toOpenPut.body.bookingOpensAt).toBeNull();

    // PUT turns open event into scheduled
    const toScheduledPut = await admin.agent
      .put(`/api/events/${openRes.body.id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        eventCode: 'OPEN-1',
        name: 'Open Show',
        venue: 'Grand Hall',
        category: 'concert',
        startsAt,
        bookingOpensAt: opensAt,
        ticketPrice: '500.00',
      });
    expect(toScheduledPut.status).toBe(200);
    expect(toScheduledPut.body.bookingOpensAt).toBe(new Date(opensAt).toISOString());

    // add-seats and DELETE work on a coming-soon event (B4)
    const addRes = await admin.agent
      .post(`/api/events/${openRes.body.id}/add-seats`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ seats: 25 });
    expect(addRes.status).toBe(200);
    expect(addRes.body.seatsAvailable).toBe(75);
    expect(addRes.body.totalSeats).toBe(75);

    const delSoon = await admin.agent
      .delete(`/api/events/${openRes.body.id}`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(delSoon.status).toBe(204);
  });
});
