import { ValidationError } from '../../errors/AppError';
import type { EventRecord, EventRepository } from './event.repository';
import type { CreateEventInput, SearchEventsQuery, UpdateEventInput } from './event.schema';

/**
 * Manages event lifecycle, validation rules, search, and soft deletion.
 */
export class EventService {
  constructor(private readonly eventRepo: EventRepository) {}

  /**
   * Creates a new upcoming event with totalSeats = seatsAvailable.
   * Throws ValidationError if startsAt is in the past, or ConflictError('EVENT_CODE_EXISTS').
   */
  async createEvent(input: CreateEventInput): Promise<EventRecord> {
    if (input.startsAt.getTime() <= Date.now()) {
      throw new ValidationError('Event start time must be in the future');
    }

    return this.eventRepo.create({
      eventCode: input.eventCode,
      name: input.name,
      venue: input.venue,
      category: input.category,
      startsAt: input.startsAt,
      bookingOpensAt: input.bookingOpensAt ?? null,
      ticketPrice: input.ticketPrice,
      totalSeats: input.seatsAvailable,
      seatsAvailable: input.seatsAvailable,
    });
  }

  /**
   * Lists all non-deleted upcoming events (including sold-out events).
   */
  async listUpcoming(): Promise<EventRecord[]> {
    return this.eventRepo.listUpcoming();
  }

  /**
   * Searches upcoming non-deleted events using combined AND filters.
   */
  async searchUpcoming(query: SearchEventsQuery): Promise<EventRecord[]> {
    return this.eventRepo.searchUpcoming(query);
  }

  /**
   * Replaces editable event details. Rejects past startsAt (400),
   * missing/deleted events (404), started events (409), or duplicate codes (409).
   */
  async updateEvent(id: string, input: UpdateEventInput): Promise<EventRecord> {
    if (input.startsAt.getTime() <= Date.now()) {
      throw new ValidationError('Event start time must be in the future');
    }

    return this.eventRepo.update(id, input);
  }

  /**
   * Soft-deletes an event. Throws NotFoundError (404) if missing/already deleted,
   * or ConflictError('EVENT_HAS_ACTIVE_BOOKINGS') (409) if future with confirmed bookings.
   */
  async deleteEvent(id: string): Promise<void> {
    await this.eventRepo.softDelete(id);
  }

  /**
   * Atomically adds capacity and available seats to an upcoming non-deleted event.
   * Throws NotFoundError (404), ConflictError('EVENT_STARTED') (409), or
   * ValidationError('SEAT_LIMIT_EXCEEDED') (400).
   */
  async addSeats(id: string, seats: number): Promise<EventRecord> {
    return this.eventRepo.addSeats(id, seats);
  }
}
