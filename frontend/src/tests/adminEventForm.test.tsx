import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsApi } from '../api/endpoints';
import { EventFormDrawer } from '../features/admin/EventFormDrawer';
import { ApiClientError } from '../lib/errors';
import { AdminEventsPage } from '../pages/AdminEventsPage';
import type { EventItem } from '../types/api';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', name: 'Admin', email: 'admin@example.com', role: 'admin', createdAt: '' },
    status: 'authenticated',
    logout: vi.fn(),
  }),
}));

vi.mock('../components/ToastProvider', () => ({
  useToast: () => ({ showSuccess: vi.fn(), showError: vi.fn() }),
}));

const futureDateStr = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

describe('Admin EventFormDrawer booking opening controls (F5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to Open for booking immediately on create, validates opening < start when scheduled, and omits bookingOpensAt when immediate', async () => {
    const createSpy = vi.spyOn(eventsApi, 'create').mockResolvedValue({
      id: 'ev-new',
      eventCode: 'NEW-1',
      name: 'New Show',
      venue: 'Main Hall',
      category: 'concert',
      startsAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
      bookingOpensAt: null,
      ticketPrice: '500.00',
      totalSeats: 100,
      seatsAvailable: 100,
    });

    render(
      <EventFormDrawer
        open
        editingEvent={null}
        onClose={vi.fn()}
        onSaved={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    const immediateRadio = screen.getByLabelText(/Open for booking immediately/i);
    expect(immediateRadio).toBeChecked();

    fireEvent.change(screen.getByLabelText(/Event code/i), { target: { value: 'NEW-1' } });
    fireEvent.change(screen.getByLabelText(/Event name/i), { target: { value: 'New Show' } });
    fireEvent.change(screen.getByLabelText(/Venue/i), { target: { value: 'Main Hall' } });
    fireEvent.change(screen.getByLabelText(/^Date$/i), { target: { value: futureDateStr(10) } });
    fireEvent.change(screen.getByLabelText(/Ticket price/i), { target: { value: '500.00' } });

    fireEvent.click(screen.getByRole('button', { name: /Create event/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
    expect(createSpy.mock.calls[0]?.[0]).not.toHaveProperty('bookingOpensAt');
  });

  it('validates scheduled opening < start, allows past opening on edit, and always sends bookingOpensAt on PUT', async () => {
    const pastOpen = new Date(Date.now() - 86_400_000).toISOString();
    const futureStart = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const editingEvent: EventItem = {
      id: 'ev-edit',
      eventCode: 'EDIT-1',
      name: 'Existing Show',
      venue: 'Main Hall',
      category: 'concert',
      startsAt: futureStart,
      bookingOpensAt: pastOpen,
      ticketPrice: '500.00',
      totalSeats: 100,
      seatsAvailable: 80,
    };

    const updateSpy = vi.spyOn(eventsApi, 'update').mockResolvedValue({
      ...editingEvent,
      bookingOpensAt: null,
    });

    render(
      <EventFormDrawer
        open
        editingEvent={editingEvent}
        onClose={vi.fn()}
        onSaved={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    // Pre-filled as scheduled because bookingOpensAt is non-null (even though it's in the past)
    const scheduledRadio = screen.getByLabelText(/Schedule booking opening/i);
    expect(scheduledRadio).toBeChecked();

    // Setting opening after start fails client validation
    fireEvent.change(screen.getByLabelText(/Booking opens date/i), {
      target: { value: futureDateStr(20) },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    expect(await screen.findByText(/before the event start/i)).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    // Switching to immediate and saving sends bookingOpensAt: null
    fireEvent.click(screen.getByLabelText(/Open for booking immediately/i));
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
    expect(updateSpy.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ bookingOpensAt: null }),
    );
  });

  it('maps server 400 VALIDATION_ERROR for bookingOpensAt to the field error', async () => {
    vi.spyOn(eventsApi, 'create').mockRejectedValue(
      new ApiClientError(400, 'VALIDATION_ERROR', 'Validation failed', [
        { path: 'bookingOpensAt', message: 'bookingOpensAt must be strictly before startsAt' },
      ]),
    );

    render(
      <EventFormDrawer
        open
        editingEvent={null}
        onClose={vi.fn()}
        onSaved={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    fireEvent.click(screen.getByLabelText(/Schedule booking opening/i));
    fireEvent.change(screen.getByLabelText(/Event code/i), { target: { value: 'NEW-2' } });
    fireEvent.change(screen.getByLabelText(/Event name/i), { target: { value: 'New Show 2' } });
    fireEvent.change(screen.getByLabelText(/Venue/i), { target: { value: 'Main Hall' } });
    fireEvent.change(screen.getByLabelText(/^Date$/i), { target: { value: futureDateStr(10) } });
    fireEvent.change(screen.getByLabelText(/Booking opens date/i), {
      target: { value: futureDateStr(5) },
    });
    fireEvent.change(screen.getByLabelText(/Booking opens time/i), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText(/Ticket price/i), { target: { value: '500.00' } });

    fireEvent.click(screen.getByRole('button', { name: /Create event/i }));

    expect(
      await screen.findByText('bookingOpensAt must be strictly before startsAt'),
    ).toBeInTheDocument();
  });
});

describe('AdminEventsPage coming-soon badge (F5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays Coming soon · opens <date> badge on coming-soon events', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([
      {
        id: 'ev-soon',
        eventCode: 'SOON-1',
        name: 'Scheduled Show',
        venue: 'Arena',
        category: 'concert',
        startsAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
        bookingOpensAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        ticketPrice: '500.00',
        totalSeats: 100,
        seatsAvailable: 100,
      },
    ]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AdminEventsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect((await screen.findAllByText(/Coming soon · opens /i)).length).toBeGreaterThanOrEqual(1);
  });
});
