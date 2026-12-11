import request from 'supertest';
import { createApp } from '../../src/app';
import type { AppConfig } from '../../src/config/env';
import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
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
    ...overrides,
  };
}

describe('Auth & Infra HTTP endpoints (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const userRepo = new PgUserRepository(pool);
  const app = createApp(makeConfig(), { userRepo });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /health returns 200 without DB details', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/register creates role=user even if role=admin is sent, and sets no cookie', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'Bob@Example.com',
      password: 'password123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.role).toBe('user');
    expect(res.body.email).toBe('bob@example.com');
    expect(res.body.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeUndefined();

    const dup = await request(app).post('/api/auth/register').send({
      name: 'Bob 2',
      email: 'bob@example.com',
      password: 'password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('POST /api/auth/login sets HttpOnly cookie and returns user, csrfToken, and token', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('alice@example.com');
    expect(typeof loginRes.body.csrfToken).toBe('string');
    expect(typeof loginRes.body.token).toBe('string');

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    expect(cookies).toBeDefined();
    const authCookie = cookies.find((c) => c.startsWith('auth_token='));
    expect(authCookie).toContain('HttpOnly');
    expect(authCookie).toContain('SameSite=Strict');
    expect(authCookie).toContain('Path=/api');
    expect(authCookie).toContain('Max-Age=');
  });

  it('sets Secure cookie attribute when cookieSecure=true', async () => {
    const secureApp = createApp(makeConfig({ cookieSecure: true }), { userRepo });
    await request(secureApp).post('/api/auth/register').send({
      name: 'Sec',
      email: 'sec@example.com',
      password: 'password123',
    });

    const loginRes = await request(secureApp).post('/api/auth/login').send({
      email: 'sec@example.com',
      password: 'password123',
    });

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const authCookie = cookies.find((c) => c.startsWith('auth_token='));
    expect(authCookie).toContain('Secure');
  });

  it('restores session via GET /api/auth/me and enforces CSRF on cookie-authenticated POST /api/auth/logout', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Carol',
      email: 'carol@example.com',
      password: 'password123',
    });

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'carol@example.com',
      password: 'password123',
    });
    const csrfToken = loginRes.body.csrfToken as string;

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('carol@example.com');
    expect(meRes.body.csrfToken).toBe(csrfToken);

    const logoutNoCsrf = await agent.post('/api/auth/logout');
    expect(logoutNoCsrf.status).toBe(403);
    expect(logoutNoCsrf.body.error.code).toBe('CSRF_INVALID');

    const logoutBadCsrf = await agent.post('/api/auth/logout').set('X-CSRF-Token', 'wrong');
    expect(logoutBadCsrf.status).toBe(403);

    const logoutOk = await agent.post('/api/auth/logout').set('X-CSRF-Token', csrfToken);
    expect(logoutOk.status).toBe(204);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('exempts Bearer-authenticated logout from CSRF and blocks disallowed Origin on login', async () => {
    const badOrigin = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@b.com', password: 'password123' });
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe('ORIGIN_NOT_ALLOWED');

    await request(app).post('/api/auth/register').send({
      name: 'Dan',
      email: 'dan@example.com',
      password: 'password123',
    });
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'dan@example.com',
      password: 'password123',
    });

    const bearerLogout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${loginRes.body.token}`);
    expect(bearerLogout.status).toBe(204);
  });

  it('engages login rate limiter when enabled with a low limit', async () => {
    const limitedApp = createApp(
      makeConfig({ rateLimitEnabled: true, loginRateLimitMax: 2, loginRateLimitWindowMs: 60_000 }),
      { userRepo },
    );

    const r1 = await request(limitedApp).post('/api/auth/login').send({ email: 'x@y.com', password: 'password123' });
    const r2 = await request(limitedApp).post('/api/auth/login').send({ email: 'x@y.com', password: 'password123' });
    const r3 = await request(limitedApp).post('/api/auth/login').send({ email: 'x@y.com', password: 'password123' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');
  });
});
