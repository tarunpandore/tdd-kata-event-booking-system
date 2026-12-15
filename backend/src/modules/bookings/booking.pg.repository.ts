import type { Pool } from 'pg';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  UnprocessableEntityError,
} from '../../errors/AppError';
import type {
  BookTicketsInput,
  BookTicketsResult,
  BookingRecord,
  BookingRepository,
  BookingStatus,
  BookingWithEventRecord,
} from './booking.repository';

interface BookingRow {
  id: string;
  event_id: string;
  tickets: number;
  unit_price: string;
  total_price: string;
  status: BookingStatus;
  booked_at: Date;
  cancelled_at: Date | null;
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  event_venue: string;
  event_starts_at: Date;
  event_deleted_at: Date | null;
}

const BOOKING_COLUMNS = `id, event_id, tickets, unit_price::text AS unit_price, total_price::text AS total_price, status, booked_at, cancelled_at`;

function mapBookingRow(row: BookingRow): BookingRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    tickets: row.tickets,
    unitPrice: row.unit_price,
    totalPrice: row.total_price,
    status: row.status,
    bookedAt: row.booked_at,
    cancelledAt: row.cancelled_at,
  };
}

function getPgCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return (err as { code?: string }).code;
  }
  return undefined;
}

export class PgBookingRepository implements BookingRepository {
  constructor(private readonly pool: Pool) {}

  private async findByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<BookingRecord | null> {
    const res = await this.pool.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS}
       FROM bookings
       WHERE user_id = $1 AND idempotency_key = $2`,
      [userId, idempotencyKey],
    );
    const row = res.rows[0];
    return row ? mapBookingRow(row) : null;
  }

  private resolveIdempotentHit(
    existing: BookingRecord,
    input: BookTicketsInput,
  ): BookTicketsResult {
    if (existing.eventId === input.eventId && existing.tickets === input.tickets) {
      return { booking: existing, replayed: true };
    }
    throw new UnprocessableEntityError(
      'IDEMPOTENCY_KEY_REUSED',
      'Idempotency-Key was already used with a different booking payload',
    );
  }

  async book(input: BookTicketsInput): Promise<BookTicketsResult> {
    if (input.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(input.userId, input.idempotencyKey);
      if (existing) {
        return this.resolveIdempotentHit(existing, input);
      }
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const reserveRes = await client.query<{ ticket_price: string }>(
        `UPDATE events
         SET seats_available = seats_available - $2,
             updated_at = now()
         WHERE id = $1
           AND deleted_at IS NULL
           AND starts_at > clock_timestamp()
           AND (booking_opens_at IS NULL OR booking_opens_at <= clock_timestamp())
           AND seats_available >= $2
         RETURNING ticket_price::text AS ticket_price`,
        [input.eventId, input.tickets],
      );

      const reserved = reserveRes.rows[0];
      if (!reserved) {
        const diagRes = await client.query<{
          deleted_at: Date | null;
          started: boolean;
          booking_opens_at: Date | null;
          not_open: boolean;
          seats_available: number;
        }>(
          `SELECT deleted_at,
                  (starts_at <= clock_timestamp()) AS started,
                  booking_opens_at,
                  (booking_opens_at IS NOT NULL AND booking_opens_at > clock_timestamp()) AS not_open,
                  seats_available
           FROM events
           WHERE id = $1`,
          [input.eventId],
        );
        const diag = diagRes.rows[0];
        if (!diag || diag.deleted_at !== null) {
          throw new NotFoundError('Event not found');
        }
        if (diag.started) {
          throw new ConflictError('EVENT_STARTED', 'Cannot book an event that has already started');
        }
        if (diag.not_open && diag.booking_opens_at) {
          throw new ConflictError(
            'BOOKING_NOT_OPEN',
            "Bookings for this event haven't opened yet.",
            { bookingOpensAt: diag.booking_opens_at.toISOString() },
          );
        }
        if (diag.seats_available === 0) {
          throw new ConflictError('SOLD_OUT', 'Event is sold out');
        }
        throw new ConflictError('INSUFFICIENT_SEATS', 'Not enough seats available');
      }

      const insertRes = await client.query<BookingRow>(
        `INSERT INTO bookings (user_id, event_id, tickets, unit_price, total_price, status, idempotency_key)
         VALUES ($1, $2, $3::integer, $4::numeric, $4::numeric * $3::integer, 'confirmed', $5)
         RETURNING ${BOOKING_COLUMNS}`,
        [input.userId, input.eventId, input.tickets, reserved.ticket_price, input.idempotencyKey ?? null],
      );

      await client.query('COMMIT');
      const row = insertRes.rows[0];
      if (!row) throw new Error('Failed to insert booking');
      return { booking: mapBookingRow(row), replayed: false };
    } catch (err) {
      await client.query('ROLLBACK');
      const code = getPgCode(err);

      if (code === '23505' && input.idempotencyKey) {
        const existing = await this.findByIdempotencyKey(input.userId, input.idempotencyKey);
        if (existing) {
          return this.resolveIdempotentHit(existing, input);
        }
      }
      if (code === '55P03' || code === '57014') {
        throw new ServiceUnavailableError();
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async listByUser(userId: string): Promise<BookingWithEventRecord[]> {
    const res = await this.pool.query<BookingWithEventRow>(
      `SELECT b.id,
              b.event_id,
              b.tickets,
              b.unit_price::text AS unit_price,
              b.total_price::text AS total_price,
              b.status,
              b.booked_at,
              b.cancelled_at,
              e.event_code,
              e.name AS event_name,
              e.venue AS event_venue,
              e.starts_at AS event_starts_at,
              e.deleted_at AS event_deleted_at
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1
       ORDER BY b.booked_at DESC`,
      [userId],
    );

    return res.rows.map((row) => ({
      ...mapBookingRow(row),
      event: {
        eventCode: row.event_code,
        name: row.event_name,
        venue: row.event_venue,
        startsAt: row.event_starts_at,
        deleted: row.event_deleted_at !== null,
      },
    }));
  }

  async cancel(bookingId: string, userId: string): Promise<BookingRecord> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const bookingRes = await client.query<{ event_id: string; status: BookingStatus }>(
        `SELECT event_id, status
         FROM bookings
         WHERE id = $1 AND user_id = $2`,
        [bookingId, userId],
      );
      const found = bookingRes.rows[0];
      if (!found) {
        throw new NotFoundError('Booking not found');
      }
      if (found.status === 'cancelled') {
        throw new ConflictError('ALREADY_CANCELLED', 'Booking is already cancelled');
      }

      // Global lock order: lock events row BEFORE updating bookings.
      const eventRes = await client.query<{ open: boolean }>(
        `SELECT (starts_at > clock_timestamp()) AS open
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [found.event_id],
      );
      if (!eventRes.rows[0]?.open) {
        throw new ConflictError(
          'CANCELLATION_CLOSED',
          'Cannot cancel booking after event has started',
        );
      }

      const updateBookingRes = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'cancelled', cancelled_at = now()
         WHERE id = $1 AND user_id = $2 AND status = 'confirmed'
         RETURNING ${BOOKING_COLUMNS}`,
        [bookingId, userId],
      );
      const cancelled = updateBookingRes.rows[0];
      if (!cancelled) {
        throw new ConflictError('ALREADY_CANCELLED', 'Booking is already cancelled');
      }

      await client.query(
        `UPDATE events
         SET seats_available = seats_available + $2, updated_at = now()
         WHERE id = $1`,
        [found.event_id, cancelled.tickets],
      );

      await client.query('COMMIT');
      return mapBookingRow(cancelled);
    } catch (err) {
      await client.query('ROLLBACK');
      const code = getPgCode(err);
      if (code === '55P03' || code === '57014') {
        throw new ServiceUnavailableError();
      }
      throw err;
    } finally {
      client.release();
    }
  }
}
