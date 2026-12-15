import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
  ValidationError,
} from '../../src/errors/AppError';
import {
  bookTicketsSchema,
  idempotencyKeySchema,
} from '../../src/modules/bookings/booking.schema';
import { BookingService } from '../../src/modules/bookings/booking.service';
import type {
  BookingRecord,
  BookingRepository,
  BookingWithEventRecord,
} from '../../src/modules/bookings/booking.repository';

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id: 'b-1',
    eventId: 'e-1',
    tickets: 2,
    unitPrice: '499.00',
    totalPrice: '998.00',
    status: 'confirmed',
    bookedAt: new Date('2026-12-12T10:00:00Z'),
    cancelledAt: null,
    ...overrides,
  };
}

function makeRepo(overrides: Partial<BookingRepository> = {}): BookingRepository {
  return {
    book: jest.fn(),
    listByUser: jest.fn(),
    cancel: jest.fn(),
    ...overrides,
  };
}

describe('booking schemas', () => {
  it('accepts positive whole integer tickets and valid idempotency keys', () => {
    expect(bookTicketsSchema.parse({ tickets: 3 })).toEqual({ tickets: 3 });
    expect(idempotencyKeySchema.parse('idem-key-123456')).toBe('idem-key-123456');
  });

  it('rejects 0, negative, float, string, missing, or NaN tickets', () => {
    for (const bad of [0, -1, 1.5, '2', undefined, null, Number.NaN]) {
      expect(() => bookTicketsSchema.parse({ tickets: bad })).toThrow();
    }
  });

  it('rejects idempotency keys shorter than 8 or longer than 128 chars', () => {
    expect(() => idempotencyKeySchema.parse('short')).toThrow();
    expect(() => idempotencyKeySchema.parse('x'.repeat(129))).toThrow();
  });
});

describe('BookingService', () => {
  it('books tickets and returns replayed=false on fresh booking', async () => {
    const booking = makeBooking();
    const repo = makeRepo({
      book: jest.fn().mockResolvedValue({ booking, replayed: false }),
    });
    const service = new BookingService(repo);

    const res = await service.bookTickets({
      userId: 'u-1',
      eventId: 'e-1',
      tickets: 2,
      idempotencyKey: 'idem-key-123456',
    });

    expect(repo.book).toHaveBeenCalledWith({
      userId: 'u-1',
      eventId: 'e-1',
      tickets: 2,
      idempotencyKey: 'idem-key-123456',
    });
    expect(res).toEqual({ booking, replayed: false });
  });

  it('returns replayed=true on idempotent replay and propagates conflicts/errors', async () => {
    const booking = makeBooking();
    const repo = makeRepo({
      book: jest
        .fn()
        .mockResolvedValueOnce({ booking, replayed: true })
        .mockRejectedValueOnce(new ConflictError('SOLD_OUT', 'Event is sold out'))
        .mockRejectedValueOnce(new UnprocessableEntityError('IDEMPOTENCY_KEY_REUSED', 'Key reused'))
        .mockRejectedValueOnce(new NotFoundError('Event not found')),
    });
    const service = new BookingService(repo);

    const replay = await service.bookTickets({
      userId: 'u-1',
      eventId: 'e-1',
      tickets: 2,
      idempotencyKey: 'idem-key-123456',
    });
    expect(replay.replayed).toBe(true);

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-1', tickets: 2 }),
    ).rejects.toThrow(ConflictError);

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-1', tickets: 3, idempotencyKey: 'idem-key-123456' }),
    ).rejects.toThrow(UnprocessableEntityError);

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-missing', tickets: 1 }),
    ).rejects.toThrow(NotFoundError);
  });

  it('rejects invalid ticket counts with ValidationError INVALID_TICKET_COUNT if called directly', async () => {
    const repo = makeRepo();
    const service = new BookingService(repo);

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-1', tickets: 0 }),
    ).rejects.toThrow(ValidationError);
    expect(repo.book).not.toHaveBeenCalled();
  });

  it('lists bookings for the current user', async () => {
    const rows: BookingWithEventRecord[] = [
      {
        ...makeBooking(),
        event: {
          eventCode: 'CONF-1',
          name: 'Conf',
          venue: 'Hall',
          startsAt: new Date('2026-12-20T10:00:00Z'),
          deleted: false,
        },
      },
    ];
    const repo = makeRepo({ listByUser: jest.fn().mockResolvedValue(rows) });
    const service = new BookingService(repo);

    const res = await service.listMyBookings('u-1');
    expect(repo.listByUser).toHaveBeenCalledWith('u-1');
    expect(res).toEqual(rows);
  });

  it('cancels a booking and propagates 404/409 errors from repository', async () => {
    const cancelled = makeBooking({ status: 'cancelled', cancelledAt: new Date() });
    const repo = makeRepo({
      cancel: jest
        .fn()
        .mockResolvedValueOnce(cancelled)
        .mockRejectedValueOnce(new NotFoundError('Booking not found'))
        .mockRejectedValueOnce(new ConflictError('ALREADY_CANCELLED', 'Already cancelled')),
    });
    const service = new BookingService(repo);

    const res = await service.cancelBooking('b-1', 'u-1');
    expect(repo.cancel).toHaveBeenCalledWith('b-1', 'u-1');
    expect(res.status).toBe('cancelled');

    await expect(service.cancelBooking('b-1', 'other-user')).rejects.toThrow(NotFoundError);
    await expect(service.cancelBooking('b-1', 'u-1')).rejects.toThrow(ConflictError);
  });

  it('propagates BOOKING_NOT_OPEN with details.bookingOpensAt and checks ticket count first', async () => {
    const opensAt = '2026-12-20T10:00:00.000Z';
    const err = new ConflictError('BOOKING_NOT_OPEN', "Bookings for this event haven't opened yet.", {
      bookingOpensAt: opensAt,
    } as never);
    const repo = makeRepo({
      book: jest.fn().mockRejectedValue(err),
    });
    const service = new BookingService(repo);

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-soon', tickets: 0 }),
    ).rejects.toThrow(ValidationError);
    expect(repo.book).not.toHaveBeenCalled();

    await expect(
      service.bookTickets({ userId: 'u-1', eventId: 'e-soon', tickets: 2 }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'BOOKING_NOT_OPEN',
      details: { bookingOpensAt: opensAt },
    });
  });
});
