import type { NextFunction, Request, Response } from 'express';
import { UnauthenticatedError, ValidationError } from '../../errors/AppError';
import { bookTicketsSchema, idempotencyKeySchema } from './booking.schema';
import type { BookingService } from './booking.service';

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthenticatedError();
      }

      const parsedBody = bookTicketsSchema.safeParse(req.body);
      if (!parsedBody.success) {
        throw new ValidationError(
          'tickets must be a whole number >= 1',
          parsedBody.error.issues,
          'INVALID_TICKET_COUNT',
        );
      }

      const rawKey = req.header('Idempotency-Key');
      const idempotencyKey =
        rawKey !== undefined ? idempotencyKeySchema.parse(rawKey) : undefined;

      const eventId = req.params.id as string;
      const result = await this.bookingService.bookTickets({
        userId: req.user.id,
        eventId,
        tickets: parsedBody.data.tickets,
        idempotencyKey,
      });

      res.status(result.replayed ? 200 : 201).json(result.booking);
    } catch (err) {
      next(err);
    }
  };

  listMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthenticatedError();
      }
      const bookings = await this.bookingService.listMyBookings(req.user.id);
      res.status(200).json(bookings);
    } catch (err) {
      next(err);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthenticatedError();
      }
      const bookingId = req.params.id as string;
      const booking = await this.bookingService.cancelBooking(bookingId, req.user.id);
      res.status(200).json(booking);
    } catch (err) {
      next(err);
    }
  };
}
