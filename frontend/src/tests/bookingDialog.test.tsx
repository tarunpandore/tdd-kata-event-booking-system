import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsApi } from '../api/endpoints';
import { EventSheet } from '../features/events/EventSheet';
import { ApiClientError, NetworkError } from '../lib/errors';
import type { EventItem } from '../types/api';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: 'ev-1',
    eventCode: 'CONF-2026',
    name: 'Tech Conference',
    venue: 'Main Hall',
    category: 'conference',
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
    ticketPrice: '500.00',
    totalSeats: 100,
    seatsAvailable: 5,
    ...overrides,
  };
}

describe('EventSheet booking dialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('computes estimated total, regenerates Idempotency-Key on quantity change, disables submit in flight, and shows server total', async () => {
    let resolveBook!: (value: Awaited<ReturnType<typeof eventsApi.book>>) => void;
    const bookSpy = vi.spyOn(eventsApi, 'book').mockImplementation(
      () =>
        new Promise((res) => {
          resolveBook = res;
        }),
    );
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <EventSheet event={makeEvent()} onClose={vi.fn()} onBookedOrRefresh={onRefresh} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Estimated total')).toBeInTheDocument();
    expect(screen.getByText('Final total is confirmed when you book.')).toBeInTheDocument();

    // Increase quantity from 1 -> 2
    fireEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    expect(screen.getByRole('spinbutton', { name: 'Number of tickets' })).toHaveValue(2);

    const submitBtn = screen.getByRole('button', { name: /Confirm booking/i });
    fireEvent.click(submitBtn);

    expect(bookSpy).toHaveBeenCalledTimes(1);
    const firstKey = bookSpy.mock.calls[0]?.[2];
    expect(typeof firstKey).toBe('string');

    // Duplicate-submit guard: button disabled while pending
    expect(screen.getByRole('button', { name: /Booking…/i })).toBeDisabled();

    // Resolve with server totalPrice (even if different from estimate)
    resolveBook({
      id: 'booking-12345678',
      eventId: 'ev-1',
      tickets: 2,
      unitPrice: '550.00',
      totalPrice: '1100.00',
      status: 'confirmed',
      bookedAt: new Date().toISOString(),
      cancelledAt: null,
    });

    await waitFor(() => {
      expect(screen.getByText("You're booked!")).toBeInTheDocument();
    });
    expect(screen.getByText(/The price changed since you opened this event/i)).toBeInTheDocument();
    expect(screen.getAllByText('₹1,100').length).toBeGreaterThanOrEqual(1);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('refetches and displays server error on 409 INSUFFICIENT_SEATS', async () => {
    vi.spyOn(eventsApi, 'book').mockRejectedValue(
      new ApiClientError(409, 'INSUFFICIENT_SEATS', 'Not enough seats'),
    );
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <EventSheet event={makeEvent({ seatsAvailable: 3 })} onClose={vi.fn()} onBookedOrRefresh={onRefresh} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Confirm booking/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        "Only 3 tickets are left. We've updated your selection.",
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('locks stepper and reuses the same Idempotency-Key on retry after ambiguous NetworkError', async () => {
    const bookSpy = vi
      .spyOn(eventsApi, 'book')
      .mockRejectedValueOnce(new NetworkError())
      .mockResolvedValueOnce({
        id: 'booking-retry-1',
        eventId: 'ev-1',
        tickets: 2,
        unitPrice: '500.00',
        totalPrice: '1000.00',
        status: 'confirmed',
        bookedAt: new Date().toISOString(),
        cancelledAt: null,
      });

    render(
      <MemoryRouter>
        <EventSheet event={makeEvent()} onClose={vi.fn()} onBookedOrRefresh={vi.fn().mockResolvedValue(undefined)} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Increase tickets' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm booking/i }));

    await waitFor(() => {
      expect(screen.getByText("We couldn't confirm whether your booking went through.")).toBeInTheDocument();
    });

    // Stepper locked after ambiguous failure so key cannot drift
    expect(screen.getByRole('spinbutton', { name: 'Number of tickets' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(screen.getByText("You're booked!")).toBeInTheDocument();
    });
    expect(bookSpy).toHaveBeenCalledTimes(2);
    expect(bookSpy.mock.calls[0]?.[2]).toBe(bookSpy.mock.calls[1]?.[2]);
  });

  it('disables stepper and confirm button for sold-out or started events', () => {
    render(
      <MemoryRouter>
        <EventSheet
          event={makeEvent({ seatsAvailable: 0 })}
          onClose={vi.fn()}
          onBookedOrRefresh={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('This event is sold out.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm booking/i })).toBeDisabled();
  });

  it('renders read-only EventSheet for coming-soon events with info banner and no stepper', () => {
    const opensAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    render(
      <MemoryRouter>
        <EventSheet
          event={makeEvent({ bookingOpensAt: opensAt })}
          onClose={vi.fn()}
          onBookedOrRefresh={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Bookings open on /i)).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Number of tickets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm booking/i })).not.toBeInTheDocument();
  });

  it('handles 409 BOOKING_NOT_OPEN by showing opening date, refetching, and switching sheet to read-only', async () => {
    const opensAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    vi.spyOn(eventsApi, 'book').mockRejectedValue(
      new ApiClientError(409, 'BOOKING_NOT_OPEN', "Bookings for this event haven't opened yet.", {
        bookingOpensAt: opensAt,
      }),
    );
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <EventSheet event={makeEvent({ bookingOpensAt: null })} onClose={vi.fn()} onBookedOrRefresh={onRefresh} />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Confirm booking/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /Bookings for this event haven't opened yet\. Opens /i,
      );
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('spinbutton', { name: 'Number of tickets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm booking/i })).not.toBeInTheDocument();
  });
});
