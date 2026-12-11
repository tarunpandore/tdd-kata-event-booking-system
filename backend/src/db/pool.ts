import { Pool } from 'pg';

export interface PoolOptions {
  max?: number;
  lockTimeoutMs?: number;
  statementTimeoutMs?: number;
}

/**
 * Creates a pg Pool configured with bounded lock and statement timeouts.
 * Uses connection-level options compatible with Supabase transaction pooling.
 */
export function createPool(connectionString: string, options: PoolOptions = {}): Pool {
  const lockTimeout = options.lockTimeoutMs ?? 5000;
  const statementTimeout = options.statementTimeoutMs ?? 15000;

  return new Pool({
    connectionString,
    max: options.max ?? 10,
    options: `-c lock_timeout=${lockTimeout} -c statement_timeout=${statementTimeout}`,
  });
}
