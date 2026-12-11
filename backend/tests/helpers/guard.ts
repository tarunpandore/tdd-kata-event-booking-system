const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const ALLOWED_PROTOCOLS = new Set(['postgres:', 'postgresql:']);

/**
 * Validates that TEST_DATABASE_URL points to a local PostgreSQL database
 * whose name ends with `_test`. Throws an Error otherwise so tests never
 * accidentally touch a development or production database.
 */
export function assertSafeTestDatabaseUrl(rawUrl: string | undefined): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    throw new Error('TEST_DATABASE_URL must be set to a local *_test PostgreSQL URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('TEST_DATABASE_URL is an invalid URL');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error('TEST_DATABASE_URL must use the postgres:// or postgresql:// protocol');
  }

  const normalizedHost = parsed.hostname.replace(/^\[(.*)\]$/, '$1').toLowerCase();
  if (!ALLOWED_LOCAL_HOSTS.has(normalizedHost)) {
    throw new Error(
      `Refusing non-local host "${parsed.hostname}" in TEST_DATABASE_URL; must be a local host`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (dbName.includes('/')) {
    throw new Error(
      `Refusing path "${parsed.pathname}" in TEST_DATABASE_URL; expected a single database name`,
    );
  }
  if (!dbName || !dbName.endsWith('_test')) {
    throw new Error(
      `Refusing database "${dbName}" in TEST_DATABASE_URL; database name must end with _test`,
    );
  }

  return trimmed;
}
