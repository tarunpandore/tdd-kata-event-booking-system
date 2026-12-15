import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/AppError';
import { createPool } from '../../src/db/pool';
import { PgEventRepository } from '../../src/modules/events/event.pg.repository';
import { assertSafeTestDatabaseUrl } from '../helpers/guard';

describe('PgEventRepository & events migration (integration)', () => {
  const testDbUrl = assertSafeTestDatabaseUrl(
    process.env.TEST_DATABASE_URL ?? 'postgres://test:test@localhost:54329/ticketing_test',
  );
  const pool = createPool(testDbUrl);
  const repo = new PgEventRepository(pool);

  const future = (hours: number) => new Date(Date.now() + hours * 3_600_000);

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE events RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('enables RLS on events table', async () => {
    const res = await pool.query<{ relrowsecurity: boolean }>(
      `SELECT relrowsecurity FROM pg_class WHERE relname = 'events'`,
    );
    expect(res.rows[0]?.relrowsecurity).toBe(true);
  });

  it('creates an event with string ticketPrice and rejects duplicate eventCode', async () => {
    const created = await repo.create({
      eventCode: 'CONF-1',
      name: 'Node Conf',
      venue: 'Hall A',
      category: 'conference',
      startsAt: future(24),
      bookingOpensAt: null,
      ticketPrice: '499.50',
      totalSeats: 100,
      seatsAvailable: 100,
    });

    expect(created.ticketPrice).toBe('499.50');
    expect(created.totalSeats).toBe(100);

    await expect(
      repo.create({
        eventCode: 'CONF-1',
        name: 'Other',
        venue: 'Hall B',
        category: 'conference',
        startsAt: future(48),
        bookingOpensAt: null,
        ticketPrice: '100.00',
        totalSeats: 50,
        seatsAvailable: 50,
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('allows updating own eventCode, rejects another eventCode, and rejects started/deleted events', async () => {
    const ev1 = await repo.create({
      eventCode: 'EV-1',
      name: 'First',
      venue: 'V1',
      category: 'concert',
      startsAt: future(24),
      bookingOpensAt: null,
      ticketPrice: '200.00',
      totalSeats: 50,
      seatsAvailable: 50,
    });
    const ev2 = await repo.create({
      eventCode: 'EV-2',
      name: 'Second',
      venue: 'V2',
      category: 'concert',
      startsAt: future(48),
      bookingOpensAt: null,
      ticketPrice: '300.00',
      totalSeats: 50,
      seatsAvailable: 50,
    });

    const updatedSame = await repo.update(ev1.id, {
      eventCode: 'EV-1',
      name: 'First Updated',
      venue: 'V1',
      category: 'concert',
      startsAt: future(30),
      bookingOpensAt: null,
      ticketPrice: '250.00',
    });
    expect(updatedSame.name).toBe('First Updated');
    expect(updatedSame.ticketPrice).toBe('250.00');

    await expect(
      repo.update(ev1.id, {
        eventCode: ev2.eventCode,
        name: 'First',
        venue: 'V1',
        category: 'concert',
        startsAt: future(30),
        bookingOpensAt: null,
        ticketPrice: '250.00',
      }),
    ).rejects.toThrow(ConflictError);

    // Insert a past event via SQL fixture
    const pastRow = await pool.query<{ id: string }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, total_seats, seats_available)
       VALUES ('PAST-1', 'Past', 'V', 'sports', now() - interval '1 hour', 100.00, 10, 10)
       RETURNING id`,
    );
    await expect(
      repo.update(pastRow.rows[0]!.id, {
        eventCode: 'PAST-1',
        name: 'Past',
        venue: 'V',
        category: 'sports',
        startsAt: future(10),
        bookingOpensAt: null,
        ticketPrice: '100.00',
      }),
    ).rejects.toThrow(ConflictError);

    await repo.softDelete(ev2.id);
    await expect(
      repo.update(ev2.id, {
        eventCode: 'EV-2-NEW',
        name: 'Deleted',
        venue: 'V2',
        category: 'concert',
        startsAt: future(48),
        bookingOpensAt: null,
        ticketPrice: '300.00',
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it('lists upcoming events (including sold out) and filters search with escaped LIKE wildcards', async () => {
    await repo.create({
      eventCode: 'ROCK-1',
      name: '100% Rock_Live',
      venue: 'City Arena',
      category: 'concert',
      startsAt: future(10),
      bookingOpensAt: null,
      ticketPrice: '500.00',
      totalSeats: 100,
      seatsAvailable: 100,
    });
    await repo.create({
      eventCode: 'JAZZ-1',
      name: 'Jazz Night',
      venue: 'Blue Club',
      category: 'concert',
      startsAt: future(20),
      bookingOpensAt: null,
      ticketPrice: '1200.00',
      totalSeats: 50,
      seatsAvailable: 50,
    });
    // Sold-out upcoming event via SQL fixture
    await pool.query(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, total_seats, seats_available)
       VALUES ('SOLD-1', 'Sold Out Show', 'City Arena', 'theatre', now() + interval '5 hours', 300.00, 10, 0)`,
    );
    // Past event via SQL fixture
    await pool.query(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, total_seats, seats_available)
       VALUES ('OLD-1', 'Old Show', 'City Arena', 'concert', now() - interval '2 hours', 300.00, 10, 10)`,
    );

    const upcoming = await repo.listUpcoming();
    expect(upcoming.map((e) => e.eventCode)).toEqual(['SOLD-1', 'ROCK-1', 'JAZZ-1']);

    // Wildcard % in q should only match literal %, not all rows
    const pctMatch = await repo.searchUpcoming({ q: '100%' });
    expect(pctMatch.map((e) => e.eventCode)).toEqual(['ROCK-1']);

    const combined = await repo.searchUpcoming({
      venue: 'arena',
      category: 'concert',
      minPrice: '400.00',
      maxPrice: '600.00',
    });
    expect(combined.map((e) => e.eventCode)).toEqual(['ROCK-1']);
  });

  it('addSeats increments capacity atomically and enforces started/deleted/limit rules', async () => {
    const ev = await repo.create({
      eventCode: 'ADD-1',
      name: 'Add Seats',
      venue: 'Hall',
      category: 'conference',
      startsAt: future(24),
      bookingOpensAt: null,
      ticketPrice: '100.00',
      totalSeats: 100,
      seatsAvailable: 100,
    });

    const added = await repo.addSeats(ev.id, 50);
    expect(added.totalSeats).toBe(150);
    expect(added.seatsAvailable).toBe(150);

    // Exceeding 10,000,000 -> SEAT_LIMIT_EXCEEDED
    await repo.addSeats(ev.id, 100_000);
    await pool.query(`UPDATE events SET total_seats = 9999990, seats_available = 9999990 WHERE id = $1`, [ev.id]);
    await expect(repo.addSeats(ev.id, 20)).rejects.toThrow(ValidationError);

    // Started event -> EVENT_STARTED
    await pool.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [ev.id]);
    await expect(repo.addSeats(ev.id, 10)).rejects.toThrow(ConflictError);

    // Deleted event -> NOT_FOUND
    await repo.softDelete(ev.id);
    await expect(repo.addSeats(ev.id, 10)).rejects.toThrow(NotFoundError);
  });

  it('supports nullable booking_opens_at column and enforces booking_opens_at < starts_at', async () => {
    const colRes = await pool.query<{ is_nullable: string; data_type: string }>(
      `SELECT is_nullable, data_type
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'events' AND column_name = 'booking_opens_at'`,
    );
    expect(colRes.rows).toHaveLength(1);
    expect(colRes.rows[0]?.is_nullable).toBe('YES');
    expect(colRes.rows[0]?.data_type).toBe('timestamp with time zone');

    const nullInsert = await pool.query<{ booking_opens_at: Date | null }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, total_seats, seats_available)
       VALUES ('OPEN-NULL', 'Open Null', 'V', 'concert', now() + interval '10 days', 100.00, 10, 10)
       RETURNING booking_opens_at`,
    );
    expect(nullInsert.rows[0]?.booking_opens_at).toBeNull();

    // booking_opens_at > starts_at -> 23514 check_violation
    await expect(
      pool.query(
        `INSERT INTO events (event_code, name, venue, category, starts_at, booking_opens_at, ticket_price, total_seats, seats_available)
         VALUES ('BAD-AFTER', 'Bad', 'V', 'concert', now() + interval '5 days', now() + interval '6 days', 100.00, 10, 10)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // booking_opens_at = starts_at -> 23514 check_violation
    await expect(
      pool.query(
        `INSERT INTO events (event_code, name, venue, category, starts_at, booking_opens_at, ticket_price, total_seats, seats_available)
         VALUES ('BAD-EQUAL', 'Bad Equal', 'V', 'concert', '2030-01-10T10:00:00Z', '2030-01-10T10:00:00Z', 100.00, 10, 10)`,
      ),
    ).rejects.toMatchObject({ code: '23514' });

    // booking_opens_at < starts_at -> succeeds
    const validInsert = await pool.query<{ booking_opens_at: Date | null }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, booking_opens_at, ticket_price, total_seats, seats_available)
       VALUES ('GOOD-BEFORE', 'Good', 'V', 'concert', now() + interval '10 days', now() + interval '2 days', 100.00, 10, 10)
       RETURNING booking_opens_at`,
    );
    expect(validInsert.rows[0]?.booking_opens_at).toBeInstanceOf(Date);
  });
});
