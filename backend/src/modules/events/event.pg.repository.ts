import type { Pool } from 'pg';
import { ConflictError, NotFoundError, ValidationError } from '../../errors/AppError';
import type {
  CreateEventRepoInput,
  EventRecord,
  EventRepository,
} from './event.repository';
import type { SearchEventsQuery, UpdateEventInput } from './event.schema';

interface EventRow {
  id: string;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: Date;
  booking_opens_at: Date | null;
  ticket_price: string;
  total_seats: number;
  seats_available: number;
}

const EVENT_COLUMNS = `id, event_code, name, venue, category, starts_at, booking_opens_at, ticket_price::text AS ticket_price, total_seats, seats_available`;

function mapEventRow(row: EventRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.starts_at,
    bookingOpensAt: row.booking_opens_at,
    ticketPrice: row.ticket_price,
    totalSeats: row.total_seats,
    seatsAvailable: row.seats_available,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: string }).code === '23505';
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export class PgEventRepository implements EventRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateEventRepoInput): Promise<EventRecord> {
    try {
      const res = await this.pool.query<EventRow>(
        `INSERT INTO events (event_code, name, venue, category, starts_at, booking_opens_at, ticket_price, total_seats, seats_available)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING ${EVENT_COLUMNS}`,
        [
          input.eventCode,
          input.name,
          input.venue,
          input.category,
          input.startsAt,
          input.bookingOpensAt ?? null,
          input.ticketPrice,
          input.totalSeats,
          input.seatsAvailable,
        ],
      );
      const row = res.rows[0];
      if (!row) throw new Error('Failed to insert event');
      return mapEventRow(row);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('EVENT_CODE_EXISTS', 'Event code already exists');
      }
      throw err;
    }
  }

  async listUpcoming(): Promise<EventRecord[]> {
    const res = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE deleted_at IS NULL AND starts_at > clock_timestamp()
       ORDER BY starts_at ASC`,
    );
    return res.rows.map(mapEventRow);
  }

  async searchUpcoming(query: SearchEventsQuery): Promise<EventRecord[]> {
    const conditions: string[] = ['deleted_at IS NULL', 'starts_at > clock_timestamp()'];
    const params: unknown[] = [];

    if (query.q !== undefined) {
      params.push(`%${escapeLike(query.q)}%`);
      conditions.push(`name ILIKE $${params.length} ESCAPE '\\'`);
    }
    if (query.venue !== undefined) {
      params.push(`%${escapeLike(query.venue)}%`);
      conditions.push(`venue ILIKE $${params.length} ESCAPE '\\'`);
    }
    if (query.category !== undefined) {
      params.push(query.category);
      conditions.push(`category = $${params.length}`);
    }
    if (query.from !== undefined) {
      params.push(query.from);
      conditions.push(`starts_at >= $${params.length}`);
    }
    if (query.to !== undefined) {
      params.push(query.to);
      conditions.push(`starts_at <= $${params.length}`);
    }
    if (query.minPrice !== undefined) {
      params.push(query.minPrice);
      conditions.push(`ticket_price >= $${params.length}::numeric`);
    }
    if (query.maxPrice !== undefined) {
      params.push(query.maxPrice);
      conditions.push(`ticket_price <= $${params.length}::numeric`);
    }

    const res = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS}
       FROM events
       WHERE ${conditions.join(' AND ')}
       ORDER BY starts_at ASC`,
      params,
    );
    return res.rows.map(mapEventRow);
  }

  async update(id: string, input: UpdateEventInput): Promise<EventRecord> {
    try {
      const res = await this.pool.query<EventRow>(
        `UPDATE events
         SET event_code = $2,
             name = $3,
             venue = $4,
             category = $5,
             starts_at = $6,
             booking_opens_at = $7,
             ticket_price = $8,
             updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL AND starts_at > clock_timestamp()
         RETURNING ${EVENT_COLUMNS}`,
        [
          id,
          input.eventCode,
          input.name,
          input.venue,
          input.category,
          input.startsAt,
          input.bookingOpensAt ?? null,
          input.ticketPrice,
        ],
      );
      const row = res.rows[0];
      if (row) {
        return mapEventRow(row);
      }

      const check = await this.pool.query<{ deleted_at: Date | null }>(
        `SELECT deleted_at FROM events WHERE id = $1`,
        [id],
      );
      const existing = check.rows[0];
      if (!existing || existing.deleted_at !== null) {
        throw new NotFoundError('Event not found');
      }
      throw new ConflictError('EVENT_STARTED', 'Started events cannot be updated');
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('EVENT_CODE_EXISTS', 'Event code already exists');
      }
      throw err;
    }
  }

  async softDelete(id: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const lockRes = await client.query<{ is_future: boolean }>(
        `SELECT (starts_at > clock_timestamp()) AS is_future
         FROM events
         WHERE id = $1 AND deleted_at IS NULL
         FOR UPDATE`,
        [id],
      );
      const locked = lockRes.rows[0];
      if (!locked) {
        throw new NotFoundError('Event not found');
      }

      if (locked.is_future) {
        const regCheck = await client.query<{ exists_table: string | null }>(
          `SELECT to_regclass('public.bookings')::text AS exists_table`,
        );
        if (regCheck.rows[0]?.exists_table) {
          const bookingCheck = await client.query<{ has_bookings: boolean }>(
            `SELECT EXISTS (
               SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed'
             ) AS has_bookings`,
            [id],
          );
          if (bookingCheck.rows[0]?.has_bookings) {
            throw new ConflictError(
              'EVENT_HAS_ACTIVE_BOOKINGS',
              'Cannot delete a future event with confirmed bookings',
            );
          }
        }
      }

      await client.query(
        `UPDATE events SET deleted_at = now(), updated_at = now() WHERE id = $1`,
        [id],
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async addSeats(id: string, seats: number): Promise<EventRecord> {
    try {
      const res = await this.pool.query<EventRow>(
        `UPDATE events
         SET total_seats = total_seats + $2,
             seats_available = seats_available + $2,
             updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL AND starts_at > clock_timestamp()
         RETURNING ${EVENT_COLUMNS}`,
        [id, seats],
      );
      const row = res.rows[0];
      if (row) {
        return mapEventRow(row);
      }

      const check = await this.pool.query<{ deleted_at: Date | null }>(
        `SELECT deleted_at FROM events WHERE id = $1`,
        [id],
      );
      const existing = check.rows[0];
      if (!existing || existing.deleted_at !== null) {
        throw new NotFoundError('Event not found');
      }
      throw new ConflictError('EVENT_STARTED', 'Cannot add seats to a started event');
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: string }).code === '23514'
      ) {
        throw new ValidationError(
          'Total seats cannot exceed 10,000,000',
          undefined,
          'SEAT_LIMIT_EXCEEDED',
        );
      }
      throw err;
    }
  }
}
