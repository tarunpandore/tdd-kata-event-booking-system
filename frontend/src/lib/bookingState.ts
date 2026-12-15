export type BookingState = 'started' | 'not_open' | 'sold_out' | 'available';

function toMs(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/**
 * Single pure booking state function (SPEC E-9.11):
 * evaluates `started | not_open | sold_out | available` in strict precedence.
 */
export function getBookingState(input: {
  seatsAvailable: number;
  startsAt: string | Date;
  bookingOpensAt?: string | Date | null;
  now?: Date;
}): BookingState {
  const nowMs = (input.now ?? new Date()).getTime();
  if (toMs(input.startsAt) <= nowMs) {
    return 'started';
  }
  if (input.bookingOpensAt != null && toMs(input.bookingOpensAt) > nowMs) {
    return 'not_open';
  }
  if (input.seatsAvailable <= 0) {
    return 'sold_out';
  }
  return 'available';
}

export interface EventSections<T> {
  comingSoon: T[];
  openForBooking: T[];
}

/**
 * Splits events into "Coming soon" (sorted by bookingOpensAt asc) and
 * "Open for booking" (sorted by startsAt asc, sold-out included).
 * Transiently started events are excluded from both sections.
 */
export function splitEventsIntoSections<
  T extends {
    seatsAvailable: number;
    startsAt: string;
    bookingOpensAt?: string | null;
  },
>(events: T[], now: Date = new Date()): EventSections<T> {
  const comingSoon: T[] = [];
  const openForBooking: T[] = [];

  for (const ev of events) {
    const state = getBookingState({
      seatsAvailable: ev.seatsAvailable,
      startsAt: ev.startsAt,
      bookingOpensAt: ev.bookingOpensAt ?? null,
      now,
    });
    if (state === 'started') continue;
    if (state === 'not_open') {
      comingSoon.push(ev);
    } else {
      openForBooking.push(ev);
    }
  }

  comingSoon.sort((a, b) => {
    const aMs = a.bookingOpensAt ? toMs(a.bookingOpensAt) : 0;
    const bMs = b.bookingOpensAt ? toMs(b.bookingOpensAt) : 0;
    return aMs - bMs;
  });
  openForBooking.sort((a, b) => toMs(a.startsAt) - toMs(b.startsAt));

  return { comingSoon, openForBooking };
}
