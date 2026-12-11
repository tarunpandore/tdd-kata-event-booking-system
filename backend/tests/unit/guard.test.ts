import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('assertSafeTestDatabaseUrl', () => {
  it('accepts a localhost postgres URL ending with _test', () => {
    const url = 'postgres://test:test@localhost:54329/ticketing_test';
    expect(assertSafeTestDatabaseUrl(url)).toBe(url);
  });

  it('accepts 127.0.0.1 and IPv6 ::1 hosts ending with _test', () => {
    expect(assertSafeTestDatabaseUrl('postgresql://u:p@127.0.0.1:5432/app_test')).toBe(
      'postgresql://u:p@127.0.0.1:5432/app_test',
    );
    expect(assertSafeTestDatabaseUrl('postgres://u:p@[::1]:5432/app_test')).toBe(
      'postgres://u:p@[::1]:5432/app_test',
    );
  });

  it('rejects missing or empty TEST_DATABASE_URL', () => {
    expect(() => assertSafeTestDatabaseUrl(undefined)).toThrow(/TEST_DATABASE_URL/);
    expect(() => assertSafeTestDatabaseUrl('')).toThrow(/TEST_DATABASE_URL/);
    expect(() => assertSafeTestDatabaseUrl('   ')).toThrow(/TEST_DATABASE_URL/);
  });

  it('rejects non-local hosts such as Supabase or remote IPs', () => {
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://postgres:pw@db.example.supabase.co:5432/postgres'),
    ).toThrow(/local host/i);
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://postgres:pw@10.0.0.5:5432/ticketing_test'),
    ).toThrow(/local host/i);
  });

  it('rejects database names not ending with _test', () => {
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://test:test@localhost:5432/ticketing'),
    ).toThrow(/_test/);
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://test:test@localhost:5432/'),
    ).toThrow(/_test/);
  });

  it('rejects database URLs with multiple path segments', () => {
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://test:test@localhost:5432/foo/bar_test'),
    ).toThrow(/single database name/i);
    expect(() =>
      assertSafeTestDatabaseUrl('postgres://test:test@localhost:5432/ticketing_test/extra'),
    ).toThrow(/single database name/i);
  });

  it('rejects malformed URLs or non-postgres protocols', () => {
    expect(() => assertSafeTestDatabaseUrl('not-a-url')).toThrow(/invalid/i);
    expect(() =>
      assertSafeTestDatabaseUrl('mysql://test:test@localhost:3306/ticketing_test'),
    ).toThrow(/postgres/i);
  });
});
