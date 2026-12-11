import { ValidationError } from '../../errors/AppError';
import type {
  BookTicketsInput,
  BookTicketsResult,
  BookingRecord,
  BookingRepository,
  BookingWithEventRecord,
} from './booking.repository';

/**
 * Coordinates ticket booking and user booking history queries.
 */
export class BookingService {
  constructor(private readonly bookingRepo: BookingRepository) {}

  /**
   * Books tickets for an upcoming event atomically, snapshotting the event's
   * ticket price at booking time and supporting optional idempotency keys.
   * Throws ValidationError('INVALID_TICKET_COUNT') if tickets is not a whole number >= 1.
   */
  async bookTickets(input: BookTicketsInput): Promise<BookTicketsResult> {
    if (!Number.isInteger(input.tickets) || input.tickets < 1) {
      throw new ValidationError(
        'tickets must be a whole number >= 1',
        undefined,
        'INVALID_TICKET_COUNT',
      );
    }

    return this.bookingRepo.book(input);
  }

  /**
   * Lists all bookings made by the user (including cancelled bookings and
   * bookings for soft-deleted events).
   */
  async listMyBookings(userId: string): Promise<BookingWithEventRecord[]> {
    return this.bookingRepo.listByUser(userId);
  }

  /**
   * Cancels a confirmed booking owned by the user before the event starts
   * and restores its tickets to the event's available seats.
   * Throws NotFoundError (404), ConflictError('ALREADY_CANCELLED') (409), or
   * ConflictError('CANCELLATION_CLOSED') (409).
   */
  async cancelBooking(bookingId: string, userId: string): Promise<BookingRecord> {
    return this.bookingRepo.cancel(bookingId, userId);
  }
}
