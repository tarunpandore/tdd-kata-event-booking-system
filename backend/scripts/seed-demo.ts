import dotenv from 'dotenv';
import { createPool } from '../src/db/pool';
import { PgUserRepository } from '../src/modules/auth/auth.pg.repository';
import { PgBookingRepository } from '../src/modules/bookings/booking.pg.repository';
import { BookingService } from '../src/modules/bookings/booking.service';
import { seedDemoEvents } from '../src/modules/events/seedDemo';

dotenv.config();

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run seed:demo');
  }

  const dbHost = new URL(databaseUrl).hostname;
  console.log(`Seeding demo events on DB host: ${dbHost}`);

  const pool = createPool(databaseUrl);
  try {
    const userRepo = new PgUserRepository(pool);
    const bookingRepo = new PgBookingRepository(pool);
    const bookingService = new BookingService(bookingRepo);
    const result = await seedDemoEvents({
      env: process.env,
      pool,
      userRepo,
      bookingService,
    });
    console.log(
      `Seeded ${result.eventCodes.length} demo events${result.demoUserEmail ? ` for ${result.demoUserEmail}` : ''}.`,
    );
  } finally {
    await pool.end();
  }
}

void main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Demo seed failed');
  process.exit(1);
});
