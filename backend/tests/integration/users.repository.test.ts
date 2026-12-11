import { ConflictError } from '../../src/errors/AppError';
import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('PgUserRepository & users migration (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const repo = new PgUserRepository(pool);

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('enables RLS on users table', async () => {
    const res = await pool.query<{ relrowsecurity: boolean }>(
      `SELECT relrowsecurity FROM pg_class WHERE relname = 'users'`,
    );
    expect(res.rows[0]?.relrowsecurity).toBe(true);
  });

  it('creates a user and retrieves by id and lower-cased email', async () => {
    const created = await repo.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'hashed-pw',
      role: 'user',
    });

    expect(created.id).toBeDefined();
    expect(created.role).toBe('user');

    const byId = await repo.findById(created.id);
    expect(byId?.email).toBe('alice@example.com');

    const byEmail = await repo.findByEmail('alice@example.com');
    expect(byEmail?.id).toBe(created.id);
  });

  it('throws ConflictError EMAIL_EXISTS on duplicate email', async () => {
    await repo.create({
      name: 'Alice',
      email: 'dup@example.com',
      passwordHash: 'hashed-pw',
      role: 'user',
    });

    await expect(
      repo.create({
        name: 'Alice 2',
        email: 'dup@example.com',
        passwordHash: 'hashed-pw-2',
        role: 'user',
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('upserts admin idempotently', async () => {
    const first = await repo.upsertAdmin({
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash: 'hash-1',
    });
    const second = await repo.upsertAdmin({
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash: 'hash-2',
    });

    expect(second.id).toBe(first.id);
    expect(second.role).toBe('admin');
    expect(second.passwordHash).toBe('hash-2');
  });
});
