import { z } from 'zod';

export const bookTicketsSchema = z.object({
  tickets: z
    .number({ message: 'tickets must be a whole number >= 1' })
    .int('tickets must be a whole number >= 1')
    .min(1, 'tickets must be at least 1'),
});

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency-Key must be between 8 and 128 characters')
  .max(128, 'Idempotency-Key must be between 8 and 128 characters');

export type BookTicketsBody = z.infer<typeof bookTicketsSchema>;
