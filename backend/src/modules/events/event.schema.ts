import { z } from 'zod';

export const MAX_TOTAL_SEATS = 10_000_000;
export const MAX_ADD_SEATS_PER_CALL = 100_000;

export const addSeatsSchema = z.object({
  seats: z
    .number({ message: 'seats must be a whole number between 1 and 100000' })
    .int('seats must be a whole number between 1 and 100000')
    .min(1, 'seats must be at least 1')
    .max(MAX_ADD_SEATS_PER_CALL, `seats cannot exceed ${MAX_ADD_SEATS_PER_CALL}`),
});

const EVENT_CODE_REGEX = /^[A-Z0-9_-]{3,32}$/;
const MONEY_STRING_REGEX = /^\d+(\.\d{1,2})?$/;

function toMinorUnits(amount: string): bigint {
  const [wholePart = '0', fracPart = ''] = amount.split('.');
  const paddedFrac = fracPart.padEnd(2, '0');
  return BigInt(wholePart) * 100n + BigInt(paddedFrac);
}

const eventCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(EVENT_CODE_REGEX, 'eventCode must be 3-32 characters of A-Z, 0-9, -, or _');

const moneyStringSchema = z
  .string()
  .trim()
  .regex(MONEY_STRING_REGEX, 'Price must be a non-negative decimal string with at most 2 decimals');

function isoDateTimeWithOffsetField(fieldName: string) {
  return z
    .string({ message: `${fieldName} must be an ISO-8601 timestamp with timezone offset or Z` })
    .datetime({ offset: true, message: `${fieldName} must be an ISO-8601 timestamp with timezone offset or Z` })
    .transform((val) => new Date(val));
}

function validateBookingOpensBeforeStart(
  data: { startsAt: Date; bookingOpensAt?: Date | null },
  ctx: z.RefinementCtx,
): void {
  if (
    data.bookingOpensAt !== undefined &&
    data.bookingOpensAt !== null &&
    data.bookingOpensAt.getTime() >= data.startsAt.getTime()
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['bookingOpensAt'],
      message: 'bookingOpensAt must be strictly before startsAt',
    });
  }
}

const eventBaseFields = {
  eventCode: eventCodeSchema,
  name: z.string().trim().min(1, 'name is required').max(200),
  venue: z.string().trim().min(1, 'venue is required').max(200),
  category: z.string().trim().toLowerCase().min(1, 'category is required').max(64),
  startsAt: isoDateTimeWithOffsetField('startsAt'),
  ticketPrice: moneyStringSchema,
};

export const createEventSchema = z
  .object({
    ...eventBaseFields,
    bookingOpensAt: isoDateTimeWithOffsetField('bookingOpensAt').nullable().optional(),
    seatsAvailable: z
      .number()
      .int('seatsAvailable must be a whole number')
      .min(1, 'seatsAvailable must be at least 1')
      .max(MAX_TOTAL_SEATS, `seatsAvailable cannot exceed ${MAX_TOTAL_SEATS}`),
  })
  .superRefine(validateBookingOpensBeforeStart);

export const updateEventSchema = z
  .object({
    ...eventBaseFields,
    bookingOpensAt: isoDateTimeWithOffsetField('bookingOpensAt').nullable(),
    seatsAvailable: z.unknown().optional(),
    totalSeats: z.unknown().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.seatsAvailable !== undefined || data.totalSeats !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Seat capacity cannot be modified via PUT; use POST /api/events/:id/add-seats',
      });
    }
    validateBookingOpensBeforeStart(data, ctx);
  })
  .transform(({ seatsAvailable: _s, totalSeats: _t, ...rest }) => rest);

export const searchEventsQuerySchema = z
  .object({
    q: z.string().trim().min(1).optional(),
    venue: z.string().trim().min(1).optional(),
    category: z.string().trim().toLowerCase().min(1).optional(),
    from: z
      .string()
      .datetime({ offset: true, message: 'from must be an ISO-8601 timestamp with offset or Z' })
      .transform((v) => new Date(v))
      .optional(),
    to: z
      .string()
      .datetime({ offset: true, message: 'to must be an ISO-8601 timestamp with offset or Z' })
      .transform((v) => new Date(v))
      .optional(),
    minPrice: moneyStringSchema.optional(),
    maxPrice: moneyStringSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from.getTime() > data.to.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'from must not be after to',
      });
    }
    if (data.minPrice !== undefined && data.maxPrice !== undefined) {
      if (toMinorUnits(data.minPrice) > toMinorUnits(data.maxPrice)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['minPrice'],
          message: 'minPrice must not exceed maxPrice',
        });
      }
    }
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
