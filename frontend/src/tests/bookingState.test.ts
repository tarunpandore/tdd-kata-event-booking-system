import { describe, expect, it } from 'vitest';
import { getBookingState, splitEventsIntoSections } from '../lib/bookingState';
import type { EventItem } from '../types/api';

const NOW = new Date('2026-12-15T10:00:00Z');

describe('getBookingState', () => {
  it.each([
    {
      name: 'started beats not_open and sold_out',
      input: {
        seatsAvailable: 0,
        startsAt: '2026-12-15T10:00:00Z',
        bookingOpensAt: '2026-12-16T10:00:00Z',
        now: NOW,
      },
      expected: 'started',
    },
    {
      name: 'not_open when bookingOpensAt is in the future',
      input: {
        seatsAvailable: 10,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: '2026-12-15T10:05:00Z',
        now: NOW,
      },
      expected: 'not_open',
    },
    {
      name: 'not_open beats sold_out when seatsAvailable is 0',
      input: {
        seatsAvailable: 0,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: '2026-12-15T10:05:00Z',
        now: NOW,
      },
      expected: 'not_open',
    },
    {
      name: 'boundary equality bookingOpensAt === now is open (available)',
      input: {
        seatsAvailable: 5,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: '2026-12-15T10:00:00Z',
        now: NOW,
      },
      expected: 'available',
    },
    {
      name: 'past bookingOpensAt is open (available)',
      input: {
        seatsAvailable: 5,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: '2026-12-14T10:00:00Z',
        now: NOW,
      },
      expected: 'available',
    },
    {
      name: 'null bookingOpensAt is open (available)',
      input: {
        seatsAvailable: 5,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: null,
        now: NOW,
      },
      expected: 'available',
    },
    {
      name: 'sold_out when open and seatsAvailable is 0',
      input: {
        seatsAvailable: 0,
        startsAt: '2026-12-20T10:00:00Z',
        bookingOpensAt: null,
        now: NOW,
      },
      expected: 'sold_out',
    },
  ])('$name', ({ input, expected }) => {
    expect(getBookingState(input)).toBe(expected);
  });
});

describe('splitEventsIntoSections', () => {
  function makeEvent(overrides: Partial<EventItem>): EventItem {
    return {
      id: 'id',
      eventCode: 'CODE',
      name: 'Event',
      venue: 'Venue',
      category: 'concert',
      startsAt: '2026-12-25T10:00:00Z',
      bookingOpensAt: null,
      ticketPrice: '100.00',
      totalSeats: 100,
      seatsAvailable: 50,
      ...overrides,
    };
  }

  it('splits coming-soon (sorted by bookingOpensAt asc) and open (sorted by startsAt asc, sold-out included) and excludes started', () => {
    const events: EventItem[] = [
      makeEvent({
        id: 'soon-later',
        startsAt: '2026-12-22T10:00:00Z',
        bookingOpensAt: '2026-12-18T10:00:00Z',
      }),
      makeEvent({
        id: 'soon-earlier',
        startsAt: '2026-12-30T10:00:00Z',
        bookingOpensAt: '2026-12-16T10:00:00Z',
      }),
      makeEvent({
        id: 'open-later',
        startsAt: '2026-12-24T10:00:00Z',
        bookingOpensAt: null,
      }),
      makeEvent({
        id: 'open-sold-out',
        startsAt: '2026-12-19T10:00:00Z',
        bookingOpensAt: '2026-12-10T10:00:00Z',
        seatsAvailable: 0,
      }),
      makeEvent({
        id: 'transient-started',
        startsAt: '2026-12-15T09:59:00Z',
        bookingOpensAt: null,
      }),
    ];

    const result = splitEventsIntoSections(events, NOW);
    expect(result.comingSoon.map((e) => e.id)).toEqual(['soon-earlier', 'soon-later']);
    expect(result.openForBooking.map((e) => e.id)).toEqual(['open-sold-out', 'open-later']);
  });
});
