import { describe, expect, it } from 'vitest';
import { getEventAvailability } from '../lib/availability';
import { canCancelBooking, groupBookingsByTab } from '../lib/bookings';
import { getCategoryMeta } from '../lib/categories';
import { ApiClientError, getErrorCopy } from '../lib/errors';
import { filtersToSearchParams, hasActiveFilters, validateFilterRanges } from '../lib/filters';
import { estimateTotal, formatInr, parseToPaise } from '../lib/money';

describe('money utilities', () => {
  it('parses decimal strings to integer paise and formats INR without trailing .00', () => {
    expect(parseToPaise('1499.00')).toBe(149900);
    expect(parseToPaise('1499.5')).toBe(149950);
    expect(formatInr('0')).toBe('Free');
    expect(formatInr('0.00')).toBe('Free');
    expect(formatInr('1499.00')).toBe('₹1,499');
    expect(formatInr('1499.50')).toBe('₹1,499.50');
    expect(estimateTotal('249.50', 3)).toBe('748.50');
  });
});

describe('getEventAvailability', () => {
  const now = new Date('2026-12-11T10:00:00Z');

  it('returns started when startsAt <= now even if seats remain', () => {
    expect(
      getEventAvailability({
        seatsAvailable: 10,
        totalSeats: 100,
        startsAt: '2026-12-11T09:59:00Z',
        now,
      }),
    ).toEqual({ state: 'started', fewLeft: false });
  });

  it('returns sold_out when seatsAvailable is 0 and event is in the future', () => {
    expect(
      getEventAvailability({
        seatsAvailable: 0,
        totalSeats: 100,
        startsAt: '2026-12-12T10:00:00Z',
        now,
      }),
    ).toEqual({ state: 'sold_out', fewLeft: false });
  });

  it('returns available and marks fewLeft when <= 10% of totalSeats', () => {
    expect(
      getEventAvailability({
        seatsAvailable: 5,
        totalSeats: 100,
        startsAt: '2026-12-12T10:00:00Z',
        now,
      }),
    ).toEqual({ state: 'available', fewLeft: true });

    expect(
      getEventAvailability({
        seatsAvailable: 50,
        totalSeats: 100,
        startsAt: '2026-12-12T10:00:00Z',
        now,
      }),
    ).toEqual({ state: 'available', fewLeft: false });
  });
});

describe('getCategoryMeta', () => {
  it('returns known colors for core categories and deterministic fallback for others', () => {
    expect(getCategoryMeta('Concert').colorHex).toBe('#A3205E');
    expect(getCategoryMeta('conference').colorHex).toBe('#0B6E75');
    expect(getCategoryMeta('sports').colorHex).toBe('#B8530A');
    expect(getCategoryMeta('theatre').colorHex).toBe('#6B2E8A');
    expect(getCategoryMeta('comedy').colorHex).toBe(getCategoryMeta('COMEDY').colorHex);
  });
});

describe('filters', () => {
  it('validates date and price ranges and builds search params', () => {
    expect(
      validateFilterRanges({
        q: '',
        venue: '',
        category: '',
        from: '2026-12-20',
        to: '2026-12-10',
        minPrice: '500',
        maxPrice: '100',
      }),
    ).toEqual({
      dateRange: 'Start date must not be after end date.',
      priceRange: 'Min price must not exceed max price.',
    });

    const params = filtersToSearchParams({
      q: 'rock',
      venue: 'arena',
      category: 'concert',
      from: '',
      to: '',
      minPrice: '100',
      maxPrice: '500',
    });
    expect(params.get('q')).toBe('rock');
    expect(params.get('minPrice')).toBe('100');
    expect(hasActiveFilters({ q: 'rock', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' })).toBe(true);
    expect(hasActiveFilters({ q: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' })).toBe(false);
  });
});

describe('bookings grouping and cancellation check', () => {
  const now = new Date('2026-12-11T10:00:00Z');

  it('groups bookings into upcoming, past, and cancelled and sorts per DESIGN.md', () => {
    const bookings = [
      {
        id: 'b-cancelled',
        eventId: 'e1',
        tickets: 1,
        unitPrice: '100.00',
        totalPrice: '100.00',
        status: 'cancelled' as const,
        bookedAt: '2026-12-10T10:00:00Z',
        cancelledAt: '2026-12-10T11:00:00Z',
        event: { eventCode: 'E1', name: 'E1', venue: 'V', startsAt: '2026-12-15T10:00:00Z', deleted: false },
      },
      {
        id: 'b-upcoming-later',
        eventId: 'e2',
        tickets: 2,
        unitPrice: '100.00',
        totalPrice: '200.00',
        status: 'confirmed' as const,
        bookedAt: '2026-12-10T10:00:00Z',
        cancelledAt: null,
        event: { eventCode: 'E2', name: 'E2', venue: 'V', startsAt: '2026-12-20T10:00:00Z', deleted: false },
      },
      {
        id: 'b-upcoming-sooner',
        eventId: 'e3',
        tickets: 1,
        unitPrice: '100.00',
        totalPrice: '100.00',
        status: 'confirmed' as const,
        bookedAt: '2026-12-10T09:00:00Z',
        cancelledAt: null,
        event: { eventCode: 'E3', name: 'E3', venue: 'V', startsAt: '2026-12-12T10:00:00Z', deleted: false },
      },
      {
        id: 'b-past',
        eventId: 'e4',
        tickets: 1,
        unitPrice: '100.00',
        totalPrice: '100.00',
        status: 'confirmed' as const,
        bookedAt: '2026-12-01T10:00:00Z',
        cancelledAt: null,
        event: { eventCode: 'E4', name: 'E4', venue: 'V', startsAt: '2026-12-05T10:00:00Z', deleted: false },
      },
    ];

    const grouped = groupBookingsByTab(bookings, now);
    expect(grouped.upcoming.map((b) => b.id)).toEqual(['b-upcoming-sooner', 'b-upcoming-later']);
    expect(grouped.past.map((b) => b.id)).toEqual(['b-past']);
    expect(grouped.cancelled.map((b) => b.id)).toEqual(['b-cancelled']);
    expect(canCancelBooking(bookings[2]!, now)).toBe(true);
    expect(canCancelBooking(bookings[3]!, now)).toBe(false);
    expect(canCancelBooking(bookings[0]!, now)).toBe(false);
  });
});

describe('error copy mapping', () => {
  it('maps API error codes to designed product copy', () => {
    expect(getErrorCopy(new ApiClientError(401, 'INVALID_CREDENTIALS', 'bad'))).toBe(
      'Email or password is incorrect.',
    );
    expect(getErrorCopy(new ApiClientError(409, 'SOLD_OUT', 'sold out'))).toBe(
      'Sorry, this event just sold out.',
    );
    expect(getErrorCopy(new ApiClientError(400, 'SEAT_LIMIT_EXCEEDED', 'limit'))).toBe(
      "That would exceed the maximum capacity of 1,00,00,000 tickets.",
    );
  });
});
