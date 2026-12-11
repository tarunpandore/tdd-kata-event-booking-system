import dotenv from 'dotenv';
import { createPool } from '../src/db/pool';
import { PgUserRepository } from '../src/modules/auth/auth.pg.repository';
import { seedAdmin } from '../src/modules/auth/seedAdmin';

dotenv.config();

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run seed:admin');
  }

  const pool = createPool(databaseUrl);
  try {
    const repo = new PgUserRepository(pool);
    const admin = await seedAdmin(process.env, repo);
    console.log(`Seeded admin user: ${admin.email} (${admin.id})`);
  } finally {
    await pool.end();
  }
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Admin seed failed');
  process.exit(1);
});
