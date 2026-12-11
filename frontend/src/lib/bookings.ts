import type { BookingWithEvent } from '../types/api';

export type BookingTab = 'upcoming' | 'past' | 'cancelled';

export interface GroupedBookings {
  upcoming: BookingWithEvent[];
  past: BookingWithEvent[];
  cancelled: BookingWithEvent[];
}

export function canCancelBooking(booking: BookingWithEvent, now: Date = new Date()): boolean {
  if (booking.status !== 'confirmed') return false;
  return new Date(booking.event.startsAt).getTime() > now.getTime();
}

export function groupBookingsByTab(
  bookings: BookingWithEvent[],
  now: Date = new Date(),
): GroupedBookings {
  const nowMs = now.getTime();
  const upcoming: BookingWithEvent[] = [];
  const past: BookingWithEvent[] = [];
  const cancelled: BookingWithEvent[] = [];

  for (const b of bookings) {
    if (b.status === 'cancelled') {
      cancelled.push(b);
    } else if (new Date(b.event.startsAt).getTime() > nowMs) {
      upcoming.push(b);
    } else {
      past.push(b);
    }
  }

  upcoming.sort(
    (a, b) => new Date(a.event.startsAt).getTime() - new Date(b.event.startsAt).getTime(),
  );
  const byBookedDesc = (a: BookingWithEvent, b: BookingWithEvent) =>
    new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime();
  past.sort(byBookedDesc);
  cancelled.sort(byBookedDesc);

  return { upcoming, past, cancelled };
}
