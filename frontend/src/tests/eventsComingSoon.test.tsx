import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eventsApi } from '../api/endpoints';
import { EventsPage } from '../pages/EventsPage';
import type { EventItem } from '../types/api';

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', name: 'Alice', email: 'alice@example.com', role: 'user', createdAt: '' },
    status: 'authenticated',
    logout: vi.fn(),
  }),
}));

function renderEventsPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <EventsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const SOON_EVENT: EventItem = {
  id: 'ev-soon',
  eventCode: 'SOON-1',
  name: 'Coming Soon Concert',
  venue: 'Grand Arena',
  category: 'concert',
  startsAt: future(14),
  bookingOpensAt: future(3),
  ticketPrice: '999.00',
  totalSeats: 200,
  seatsAvailable: 200,
};

const OPEN_EVENT: EventItem = {
  id: 'ev-open',
  eventCode: 'OPEN-1',
  name: 'Open Conference',
  venue: 'Main Hall',
  category: 'conference',
  startsAt: future(7),
  bookingOpensAt: null,
  ticketPrice: '499.00',
  totalSeats: 100,
  seatsAvailable: 50,
};

describe('EventsPage coming-soon sections and EventCard variants', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Coming soon above Open for booking with counts, plain ticket count on coming-soon cards, and read-only sheet', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([OPEN_EVENT, SOON_EVENT]);
    const bookSpy = vi.spyOn(eventsApi, 'book');

    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByText('Coming Soon Concert')).toBeInTheDocument();
    });

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    const soonIdx = headings.findIndex((t) => t?.includes('Coming soon'));
    const openIdx = headings.findIndex((t) => t?.includes('Open for booking'));
    expect(soonIdx).toBeGreaterThanOrEqual(0);
    expect(openIdx).toBeGreaterThan(soonIdx);

    // Coming-soon card shows plain text tickets, no meter for itself, and disabled Opens button
    expect(screen.getByText('200 tickets')).toBeInTheDocument();
    expect(screen.getByText(/Bookings open /i)).toBeInTheDocument();
    const opensBtn = screen.getByRole('button', { name: /^Opens /i });
    expect(opensBtn).toBeDisabled();

    // Only 1 progressbar (from OPEN_EVENT, not SOON_EVENT)
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);

    // Clicking the coming-soon card opens read-only EventSheet
    fireEvent.click(screen.getByText('Coming Soon Concert'));
    expect(await screen.findByText(/Bookings open on /i)).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Number of tickets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm booking/i })).not.toBeInTheDocument();
    expect(bookSpy).not.toHaveBeenCalled();
  });

  it('shows empty Open for booking message when only coming-soon events exist', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([SOON_EVENT]);

    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByText('Coming Soon Concert')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Nothing is on sale yet. Check back when bookings open.'),
    ).toBeInTheDocument();
  });

  it('hides Coming soon section when only open events exist', async () => {
    vi.spyOn(eventsApi, 'list').mockResolvedValue([OPEN_EVENT]);

    renderEventsPage();

    await waitFor(() => {
      expect(screen.getByText('Open Conference')).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: /Coming soon/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Open for booking/i })).toBeInTheDocument();
  });
});
