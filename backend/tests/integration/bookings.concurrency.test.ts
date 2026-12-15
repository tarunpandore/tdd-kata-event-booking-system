import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
import { PgBookingRepository } from '../../src/modules/bookings/booking.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('Bookings concurrency invariants (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl, { max: 25 });
  const userRepo = new PgUserRepository(pool);
  const eventRepo = new PgEventRepository(pool);
  const bookingRepo = new PgBookingRepository(pool);

  const future = (hours = 24) => new Date(Date.now() + hours * 3_600_000);

  async function assertInventoryInvariant(eventId: string): Promise<void> {
    const res = await pool.query<{
      total_seats: number;
      seats_available: number;
      confirmed_tickets: string;
    }>(
      `SELECT e.total_seats,
              e.seats_available,
              COALESCE((
                SELECT SUM(b.tickets)
                FROM bookings b
                WHERE b.event_id = e.id AND b.status = 'confirmed'
              ), 0)::text AS confirmed_tickets
       FROM events e
       WHERE e.id = $1`,
      [eventId],
    );
    const row = res.rows[0]!;
    expect(row.seats_available).toBeGreaterThanOrEqual(0);
    expect(row.seats_available).toBeLessThanOrEqual(row.total_seats);
    expect(row.total_seats - row.seats_available).toBe(Number(row.confirmed_tickets));
  }

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('allows exactly 5 successes out of 20 parallel single-ticket bookings on capacity 5', async () => {
    const users = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        userRepo.create({
          name: `User ${i}`,
          email: `c${i}@example.com`,
          passwordHash: 'hash',
          role: 'user',
        }),
      ),
    );
    const ev = await eventRepo.create({
      eventCode: 'RACE-5',
      name: 'Hot Show',
      venue: 'Club',
      category: 'concert',
      startsAt: future(24),
      ticketPrice: '500.00',
      totalSeats: 5,
      seatsAvailable: 5,
    });

    const results = await Promise.allSettled(
      users.map((u) => bookingRepo.book({ userId: u.id, eventId: ev.id, tickets: 1 })),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    await assertInventoryInvariant(ev.id);
  });

  it('deduplicates 10 parallel bookings sharing the same Idempotency-Key', async () => {
    const user = await userRepo.create({
      name: 'Retry User',
      email: 'retry@example.com',
      passwordHash: 'hash',
      role: 'user',
    });
    const ev = await eventRepo.create({
      eventCode: 'IDEM-RACE',
      name: 'Idem Show',
      venue: 'Club',
      category: 'concert',
      startsAt: future(24),
      ticketPrice: '200.00',
      totalSeats: 10,
      seatsAvailable: 10,
    });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        bookingRepo.book({
          userId: user.id,
          eventId: ev.id,
          tickets: 2,
          idempotencyKey: 'same-parallel-key-123',
        }),
      ),
    );

    const uniqueIds = new Set(results.map((r) => r.booking.id));
    expect(uniqueIds.size).toBe(1);
    await assertInventoryInvariant(ev.id);
  });

  it('maintains invariant during delete-vs-book race', async () => {
    const users = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        userRepo.create({
          name: `Race ${i}`,
          email: `delrace${i}@example.com`,
          passwordHash: 'hash',
          role: 'user',
        }),
      ),
    );
    const ev = await eventRepo.create({
      eventCode: 'DEL-RACE',
      name: 'Delete Race',
      venue: 'Hall',
      category: 'theatre',
      startsAt: future(24),
      ticketPrice: '300.00',
      totalSeats: 10,
      seatsAvailable: 10,
    });

    const deletePromise = eventRepo.softDelete(ev.id).then(
      () => 'deleted' as const,
      () => 'blocked' as const,
    );
    const bookPromises = users.map((u) =>
      bookingRepo.book({ userId: u.id, eventId: ev.id, tickets: 1 }),
    );

    const [deleteOutcome] = await Promise.all([deletePromise, Promise.allSettled(bookPromises)]);
    await assertInventoryInvariant(ev.id);

    const confirmedCount = await pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [ev.id],
    );
    if (deleteOutcome === 'deleted') {
      expect(Number(confirmedCount.rows[0]?.count)).toBe(0);
    } else {
      expect(Number(confirmedCount.rows[0]?.count)).toBeGreaterThan(0);
    }
  });

  it('allows exactly 1 success out of 10 parallel double-cancel calls on the same booking', async () => {
    const user = await userRepo.create({
      name: 'Cancel User',
      email: 'dblcancel@example.com',
      passwordHash: 'hash',
      role: 'user',
    });
    const ev = await eventRepo.create({
      eventCode: 'CANCEL-RACE',
      name: 'Cancel Race',
      venue: 'Hall',
      category: 'concert',
      startsAt: future(24),
      ticketPrice: '200.00',
      totalSeats: 10,
      seatsAvailable: 10,
    });
    const { booking } = await bookingRepo.book({ userId: user.id, eventId: ev.id, tickets: 4 });

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => bookingRepo.cancel(booking.id, user.id)),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    await assertInventoryInvariant(ev.id);
  });

  it('maintains invariant during book-vs-cancel and add-seats-vs-book races', async () => {
    const users = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        userRepo.create({
          name: `Mix ${i}`,
          email: `mix${i}@example.com`,
          passwordHash: 'hash',
          role: 'user',
        }),
      ),
    );
    const ev = await eventRepo.create({
      eventCode: 'MIX-RACE',
      name: 'Mix Race',
      venue: 'Arena',
      category: 'sports',
      startsAt: future(24),
      ticketPrice: '300.00',
      totalSeats: 10,
      seatsAvailable: 10,
    });

    const initialBookings = await Promise.all(
      users.slice(0, 5).map((u) => bookingRepo.book({ userId: u.id, eventId: ev.id, tickets: 2 })),
    );

    // 5 parallel cancels + 10 parallel new bookings + 3 parallel add-seats
    const cancelOps = initialBookings.map((b, i) =>
      bookingRepo.cancel(b.booking.id, users[i]!.id),
    );
    const bookOps = users
      .slice(5)
      .map((u) => bookingRepo.book({ userId: u.id, eventId: ev.id, tickets: 1 }));
    const addOps = Array.from({ length: 3 }, () => eventRepo.addSeats(ev.id, 2));

    await Promise.allSettled([...cancelOps, ...bookOps, ...addOps]);
    await assertInventoryInvariant(ev.id);
  });

  it('allows exactly 5 successes out of 20 parallel bookings on an event with past bookingOpensAt', async () => {
    const users = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        userRepo.create({
          name: `PastOpen ${i}`,
          email: `pastopen${i}@example.com`,
          passwordHash: 'hash',
          role: 'user',
        }),
      ),
    );
    const ev = await eventRepo.create({
      eventCode: 'PAST-OPEN-RACE',
      name: 'Past Open Race',
      venue: 'Arena',
      category: 'concert',
      startsAt: future(24),
      bookingOpensAt: new Date(Date.now() - 3_600_000),
      ticketPrice: '500.00',
      totalSeats: 5,
      seatsAvailable: 5,
    });

    const results = await Promise.allSettled(
      users.map((u) => bookingRepo.book({ userId: u.id, eventId: ev.id, tickets: 1 })),
    );

    const successes = results.filter((r) => r.status === 'fulfilled');
    const failures = results.filter((r) => r.status === 'rejected');
    expect(successes).toHaveLength(5);
    expect(failures).toHaveLength(15);

    await assertInventoryInvariant(ev.id);
  });
});
