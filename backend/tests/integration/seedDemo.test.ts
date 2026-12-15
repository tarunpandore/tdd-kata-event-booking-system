import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { PgBookingRepository } from '../../src/modules/bookings/booking.pg.repository';
import { BookingService } from '../../src/modules/bookings/booking.service';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
import { seedDemoEvents } from '../../src/modules/events/seedDemo';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('seedDemoEvents (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const userRepo = new PgUserRepository(pool);
  const eventRepo = new PgEventRepository(pool);
  const bookingRepo = new PgBookingRepository(pool);
  const bookingService = new BookingService(bookingRepo);

  const safeEnv = {
    NODE_ENV: 'development',
    ALLOW_DEMO_SEED: 'true',
    DEMO_USER_EMAIL: 'demo.user@example.com',
    DEMO_USER_PASSWORD: 'DemoPassword123!',
  };

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('refuses to run in production, test, or without ALLOW_DEMO_SEED=true', async () => {
    const now = new Date();
    await expect(
      seedDemoEvents({ env: { ...safeEnv, NODE_ENV: 'production' }, pool, userRepo, bookingService }, now),
    ).rejects.toThrow(/production|test/i);

    await expect(
      seedDemoEvents({ env: { ...safeEnv, NODE_ENV: 'test' }, pool, userRepo, bookingService }, now),
    ).rejects.toThrow(/production|test/i);

    await expect(
      seedDemoEvents({ env: { ...safeEnv, ALLOW_DEMO_SEED: 'false' }, pool, userRepo, bookingService }, now),
    ).rejects.toThrow(/ALLOW_DEMO_SEED/i);
  });

  it('seeds coming-soon and open events, creates few-left/sold-out via bookings, preserves non-DEMO events, and is idempotent', async () => {
    const now = new Date();
    const nonDemo = await eventRepo.create({
      eventCode: 'REAL-1',
      name: 'Real Event',
      venue: 'Real Venue',
      category: 'concert',
      startsAt: new Date(now.getTime() + 10 * 86_400_000),
      bookingOpensAt: null,
      ticketPrice: '999.00',
      totalSeats: 50,
      seatsAvailable: 50,
    });

    const first = await seedDemoEvents({ env: safeEnv, pool, userRepo, bookingService }, now);
    expect(first.eventCodes).toHaveLength(8);

    const eventsAfterFirst = await eventRepo.listUpcoming();
    expect(eventsAfterFirst).toHaveLength(9); // 1 non-DEMO + 8 DEMO

    const byCode = new Map(eventsAfterFirst.map((e) => [e.eventCode, e]));
    expect(byCode.get('REAL-1')?.name).toBe('Real Event');
    expect(byCode.get('DEMO-OPEN-NULL')?.bookingOpensAt).toBeNull();
    expect(byCode.get('DEMO-OPEN-PAST')?.bookingOpensAt!.getTime()).toBeLessThan(now.getTime());
    expect(byCode.get('DEMO-SOON-3M')?.bookingOpensAt!.getTime()).toBeGreaterThan(now.getTime());
    expect(byCode.get('DEMO-OPEN-FEW')?.seatsAvailable).toBe(2);
    expect(byCode.get('DEMO-OPEN-SOLD')?.seatsAvailable).toBe(0);

    // Every DEMO row satisfies booking_opens_at < starts_at and inventory invariant
    for (const ev of eventsAfterFirst) {
      if (ev.bookingOpensAt) {
        expect(ev.bookingOpensAt.getTime()).toBeLessThan(ev.startsAt.getTime());
      }
      const invRes = await pool.query<{ booked: string }>(
        `SELECT COALESCE(SUM(tickets) FILTER (WHERE status = 'confirmed'), 0)::text AS booked
         FROM bookings WHERE event_id = $1`,
        [ev.id],
      );
      expect(ev.totalSeats - ev.seatsAvailable).toBe(Number(invRes.rows[0]?.booked ?? 0));
    }

    // Re-run with a later `now` refreshes dates without duplicating or breaking inventory
    const later = new Date(now.getTime() + 60_000);
    await seedDemoEvents({ env: safeEnv, pool, userRepo, bookingService }, later);

    const eventsAfterSecond = await eventRepo.listUpcoming();
    expect(eventsAfterSecond).toHaveLength(9);
    const byCode2 = new Map(eventsAfterSecond.map((e) => [e.eventCode, e]));
    expect(byCode2.get('DEMO-SOON-3M')?.bookingOpensAt!.getTime()).toBeGreaterThan(
      byCode.get('DEMO-SOON-3M')!.bookingOpensAt!.getTime(),
    );
    expect(byCode2.get('DEMO-OPEN-FEW')?.seatsAvailable).toBe(2);
    expect(byCode2.get('DEMO-OPEN-SOLD')?.seatsAvailable).toBe(0);
    expect(byCode2.get('REAL-1')?.id).toBe(nonDemo.id);
  });
});
