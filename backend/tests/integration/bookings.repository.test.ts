import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from '../../src/errors/AppError';
import { createPool } from '../../src/db/pool';
import { PgUserRepository } from '../../src/modules/auth/auth.pg.repository';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
import { PgBookingRepository } from '../../src/modules/bookings/booking.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('PgBookingRepository & bookings migration (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const userRepo = new PgUserRepository(pool);
  const eventRepo = new PgEventRepository(pool);
  const bookingRepo = new PgBookingRepository(pool);

  const future = (hours = 24) => new Date(Date.now() + hours * 3_600_000);

  async function seedUser(email: string) {
    return userRepo.create({
      name: 'Buyer',
      email,
      passwordHash: 'hash',
      role: 'user',
    });
  }

  async function seedEvent(seats = 5, price = '499.50') {
    return eventRepo.create({
      eventCode: `EV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      name: 'Concert',
      venue: 'Arena',
      category: 'concert',
      startsAt: future(24),
      ticketPrice: price,
      totalSeats: seats,
      seatsAvailable: seats,
    });
  }

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE bookings, events, users RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('enables RLS on bookings and enforces DB CHECK constraints', async () => {
    const rls = await pool.query<{ relrowsecurity: boolean }>(
      `SELECT relrowsecurity FROM pg_class WHERE relname = 'bookings'`,
    );
    expect(rls.rows[0]?.relrowsecurity).toBe(true);

    const user = await seedUser('check@example.com');
    const ev = await seedEvent(10, '100.00');

    // Violate total_price = unit_price * tickets
    await expect(
      pool.query(
        `INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status)
         VALUES ($1, $2, 2, 100.00, 999.00, 'confirmed')`,
        [user.id, ev.id],
      ),
    ).rejects.toThrow();

    // Violate (status='cancelled') = (cancelled_at IS NOT NULL)
    await expect(
      pool.query(
        `INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status, cancelled_at)
         VALUES ($1, $2, 1, 100.00, 100.00, 'cancelled', NULL)`,
        [user.id, ev.id],
      ),
    ).rejects.toThrow();
  });

  it('snapshots price at booking time and survives later event price edits', async () => {
    const user = await seedUser('snap@example.com');
    const ev = await seedEvent(10, '250.50');

    const first = await bookingRepo.book({
      userId: user.id,
      eventId: ev.id,
      tickets: 2,
    });
    expect(first.replayed).toBe(false);
    expect(first.booking.unitPrice).toBe('250.50');
    expect(first.booking.totalPrice).toBe('501.00');

    await eventRepo.update(ev.id, {
      eventCode: ev.eventCode,
      name: ev.name,
      venue: ev.venue,
      category: ev.category,
      startsAt: ev.startsAt,
      bookingOpensAt: null,
      ticketPrice: '900.00',
    });

    const second = await bookingRepo.book({
      userId: user.id,
      eventId: ev.id,
      tickets: 1,
    });
    expect(second.booking.unitPrice).toBe('900.00');
    expect(second.booking.totalPrice).toBe('900.00');

    const history = await bookingRepo.listByUser(user.id);
    expect(history).toHaveLength(2);
    expect(history.find((b) => b.id === first.booking.id)?.totalPrice).toBe('501.00');
  });

  it('enforces exact capacity, INSUFFICIENT_SEATS, SOLD_OUT, EVENT_STARTED, and NOT_FOUND', async () => {
    const user = await seedUser('cap@example.com');
    const ev = await seedEvent(3, '100.00');

    await expect(
      bookingRepo.book({ userId: user.id, eventId: ev.id, tickets: 4 }),
    ).rejects.toThrow(ConflictError);

    // Exact capacity
    const exact = await bookingRepo.book({ userId: user.id, eventId: ev.id, tickets: 3 });
    expect(exact.booking.tickets).toBe(3);

    await expect(
      bookingRepo.book({ userId: user.id, eventId: ev.id, tickets: 1 }),
    ).rejects.toThrow(ConflictError);

    // Past event via SQL fixture
    const pastRow = await pool.query<{ id: string }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, total_seats, seats_available)
       VALUES ('PAST-B1', 'Past', 'V', 'concert', now() - interval '1 hour', 100.00, 10, 10)
       RETURNING id`,
    );
    await expect(
      bookingRepo.book({ userId: user.id, eventId: pastRow.rows[0]!.id, tickets: 1 }),
    ).rejects.toThrow(ConflictError);

    await expect(
      bookingRepo.book({
        userId: user.id,
        eventId: '11111111-1111-4111-8111-111111111111',
        tickets: 1,
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it('supports idempotent replay and rejects key reuse with different payload (422)', async () => {
    const u1 = await seedUser('idem1@example.com');
    const u2 = await seedUser('idem2@example.com');
    const ev = await seedEvent(5, '100.00');

    const first = await bookingRepo.book({
      userId: u1.id,
      eventId: ev.id,
      tickets: 2,
      idempotencyKey: 'idem-key-0001',
    });
    expect(first.replayed).toBe(false);

    const replay = await bookingRepo.book({
      userId: u1.id,
      eventId: ev.id,
      tickets: 2,
      idempotencyKey: 'idem-key-0001',
    });
    expect(replay.replayed).toBe(true);
    expect(replay.booking.id).toBe(first.booking.id);

    await expect(
      bookingRepo.book({
        userId: u1.id,
        eventId: ev.id,
        tickets: 3,
        idempotencyKey: 'idem-key-0001',
      }),
    ).rejects.toThrow(UnprocessableEntityError);

    // Same key for a different user is independent
    const otherUser = await bookingRepo.book({
      userId: u2.id,
      eventId: ev.id,
      tickets: 1,
      idempotencyKey: 'idem-key-0001',
    });
    expect(otherUser.replayed).toBe(false);
    expect(otherUser.booking.id).not.toBe(first.booking.id);
  });

  it('blocks softDelete on future event with confirmed bookings, allows on past event, and preserves booking history', async () => {
    const user = await seedUser('del@example.com');
    const ev = await seedEvent(5, '100.00');
    await bookingRepo.book({ userId: user.id, eventId: ev.id, tickets: 1 });

    await expect(eventRepo.softDelete(ev.id)).rejects.toThrow(ConflictError);

    // Move event into the past via SQL fixture and soft delete
    await pool.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [ev.id]);
    await eventRepo.softDelete(ev.id);

    const history = await bookingRepo.listByUser(user.id);
    expect(history).toHaveLength(1);
    expect(history[0]?.event.deleted).toBe(true);
  });

  it('cancels a booking, restores seats, and enforces ownership, double-cancel, and start-time rules', async () => {
    const owner = await seedUser('owner@example.com');
    const other = await seedUser('other@example.com');
    const ev = await seedEvent(10, '100.00');

    const { booking } = await bookingRepo.book({
      userId: owner.id,
      eventId: ev.id,
      tickets: 4,
    });

    // Non-owner and missing -> 404
    await expect(bookingRepo.cancel(booking.id, other.id)).rejects.toThrow(NotFoundError);
    await expect(
      bookingRepo.cancel('11111111-1111-4111-8111-111111111111', owner.id),
    ).rejects.toThrow(NotFoundError);

    // Valid cancel restores seats
    const cancelled = await bookingRepo.cancel(booking.id, owner.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelledAt).not.toBeNull();

    const evRow = await pool.query<{ seats_available: number }>(
      `SELECT seats_available FROM events WHERE id = $1`,
      [ev.id],
    );
    expect(evRow.rows[0]?.seats_available).toBe(10);

    // Double cancel -> ALREADY_CANCELLED
    await expect(bookingRepo.cancel(booking.id, owner.id)).rejects.toThrow(ConflictError);

    // Cancel after event starts -> CANCELLATION_CLOSED
    const lateBooking = await bookingRepo.book({ userId: owner.id, eventId: ev.id, tickets: 2 });
    await pool.query(`UPDATE events SET starts_at = now() - interval '1 minute' WHERE id = $1`, [ev.id]);
    await expect(bookingRepo.cancel(lateBooking.booking.id, owner.id)).rejects.toThrow(ConflictError);
  });
});
