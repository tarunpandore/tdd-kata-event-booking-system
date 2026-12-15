import { getBookingState, type BookingState } from './bookingState';

export type AvailabilityState = BookingState;

export interface EventAvailability {
  state: AvailabilityState;
  fewLeft: boolean;
}

/**
 * Single pure availability helper (AGENTS §9, SPEC E-9.11):
 * derives `{ state, fewLeft }` from `getBookingState`.
 */
export function getEventAvailability(input: {
  seatsAvailable: number;
  totalSeats: number;
  startsAt: string | Date;
  bookingOpensAt?: string | Date | null;
  now?: Date;
}): EventAvailability {
  const state = getBookingState({
    seatsAvailable: input.seatsAvailable,
    startsAt: input.startsAt,
    bookingOpensAt: input.bookingOpensAt ?? null,
    now: input.now,
  });

  if (state !== 'available') {
    return { state, fewLeft: false };
  }

  const fewLeftThreshold = Math.max(1, Math.floor(input.totalSeats * 0.1));
  return {
    state,
    fewLeft: input.seatsAvailable <= fewLeftThreshold,
  };
}
