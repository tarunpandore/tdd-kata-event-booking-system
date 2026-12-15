import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { eventsApi } from '../api/endpoints';
import { AppShell } from '../components/AppShell';
import { AvailabilityMeter } from '../components/AvailabilityMeter';
import { CategoryTag } from '../components/CategoryTag';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { LoadingButton } from '../components/LoadingButton';
import { useToast } from '../components/ToastProvider';
import { AddCapacityDialog } from '../features/admin/AddCapacityDialog';
import { DeleteEventDialog } from '../features/admin/DeleteEventDialog';
import { EventFormDrawer } from '../features/admin/EventFormDrawer';
import { getBookingState } from '../lib/bookingState';
import { formatEventDateTime, formatShortDate } from '../lib/datetime';
import { getErrorCopy } from '../lib/errors';
import { formatCount, formatInr } from '../lib/money';
import type { EventItem } from '../types/api';

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const { showSuccess } = useToast();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [capacityTarget, setCapacityTarget] = useState<EventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', 'admin'],
    queryFn: () => eventsApi.list(),
  });

  const filtered = useMemo(() => {
    const list = [...(data ?? [])].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (ev) =>
        ev.name.toLowerCase().includes(q) ||
        ev.eventCode.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q),
    );
  }, [data, search]);

  const refreshEvents = async () => {
    await queryClient.invalidateQueries({ queryKey: ['events'] });
  };

  return (
    <AppShell hideBottomNav={drawerOpen}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
              Manage events
            </h1>
            <p className="mt-1 text-sm text-ink-500">
              Create upcoming events, update details, or add ticket capacity.
            </p>
          </div>
          <LoadingButton
            variant="primary"
            onClick={() => {
              setEditingEvent(null);
              setDrawerOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New event</span>
          </LoadingButton>
        </div>

        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter managed events"
            placeholder="Filter by name, code, or venue…"
            className="min-h-[44px] w-full rounded-[12px] border border-line bg-card pr-4 pl-10 text-sm text-ink-900 placeholder:text-ink-300"
          />
        </div>

        {isError ? (
          <ErrorState
            title="We couldn't load events"
            description={getErrorCopy(error)}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-[16px] border border-line bg-card"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={CalendarPlus}
            title="No upcoming events"
            description="Create your first event to start accepting bookings."
            action={
              <LoadingButton
                variant="primary"
                onClick={() => {
                  setEditingEvent(null);
                  setDrawerOpen(true);
                }}
              >
                New event
              </LoadingButton>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto rounded-[20px] border border-line bg-card shadow-xs md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-paper text-xs font-bold tracking-wider uppercase text-ink-500">
                    <th className="px-5 py-3.5">Event</th>
                    <th className="px-4 py-3.5">Date &amp; time</th>
                    <th className="px-4 py-3.5">Venue</th>
                    <th className="px-4 py-3.5">Price</th>
                    <th className="px-4 py-3.5">Capacity</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((ev) => {
                    const sold = ev.totalSeats - ev.seatsAvailable;
                    const isComingSoon =
                      getBookingState({
                        seatsAvailable: ev.seatsAvailable,
                        startsAt: ev.startsAt,
                        bookingOpensAt: ev.bookingOpensAt ?? null,
                      }) === 'not_open';
                    return (
                      <tr key={ev.id} className="hover:bg-paper/60">
                        <td className="px-5 py-4">
                          <p className="font-display font-bold text-ink-900">{ev.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-ink-500">{ev.eventCode}</span>
                            <CategoryTag category={ev.category} />
                            {isComingSoon && ev.bookingOpensAt && (
                              <span className="inline-flex items-center rounded-full border border-brand-600/25 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
                                Coming soon · opens {formatShortDate(ev.bookingOpensAt)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4 text-ink-700 whitespace-nowrap">
                          {formatEventDateTime(ev.startsAt)}
                        </td>
                        <td className="px-4 py-4 text-ink-700">{ev.venue}</td>
                        <td className="px-4 py-4 font-semibold text-ink-900 tabular-nums">
                          {formatInr(ev.ticketPrice)}
                        </td>
                        <td className="min-w-[180px] px-4 py-4">
                          <AvailabilityMeter
                            seatsAvailable={ev.seatsAvailable}
                            totalSeats={ev.totalSeats}
                          />
                          <p className="mt-0.5 text-[11px] text-ink-500 tabular-nums">
                            {formatCount(sold)} / {formatCount(ev.totalSeats)} booked
                          </p>
                        </td>
                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEvent(ev);
                                setDrawerOpen(true);
                              }}
                              title="Edit event"
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-line bg-card px-2.5 text-xs font-semibold text-ink-700 hover:bg-paper"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCapacityTarget(ev)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-line bg-card px-2.5 text-xs font-semibold text-ink-700 hover:bg-paper"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Capacity</span>
                            </button>
                            <button
                              type="button"
                              disabled={sold > 0}
                              title={
                                sold > 0
                                  ? "Events with bookings can't be deleted."
                                  : 'Delete event'
                              }
                              onClick={() => setDeleteTarget(ev)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-danger-600/25 bg-card px-2.5 text-xs font-semibold text-danger-600 hover:bg-danger-600/5 disabled:cursor-not-allowed disabled:border-line disabled:text-ink-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked cards */}
            <div className="space-y-4 md:hidden">
              {filtered.map((ev) => {
                const sold = ev.totalSeats - ev.seatsAvailable;
                const isComingSoon =
                  getBookingState({
                    seatsAvailable: ev.seatsAvailable,
                    startsAt: ev.startsAt,
                    bookingOpensAt: ev.bookingOpensAt ?? null,
                  }) === 'not_open';
                return (
                  <div
                    key={ev.id}
                    className="rounded-[20px] border border-line bg-card p-5 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-bold text-ink-900">{ev.name}</h2>
                        <p className="font-mono text-xs text-ink-500">{ev.eventCode}</p>
                      </div>
                      <span className="rounded-full bg-marigold-400 px-2.5 py-0.5 font-display text-xs font-bold text-ink-900 tabular-nums">
                        {formatInr(ev.ticketPrice)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-500">
                      <CategoryTag category={ev.category} />
                      {isComingSoon && ev.bookingOpensAt && (
                        <span className="inline-flex items-center rounded-full border border-brand-600/25 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
                          Coming soon · opens {formatShortDate(ev.bookingOpensAt)}
                        </span>
                      )}
                      <span>{ev.venue}</span>
                      <span>· {formatEventDateTime(ev.startsAt)}</span>
                    </div>

                    <AvailabilityMeter
                      seatsAvailable={ev.seatsAvailable}
                      totalSeats={ev.totalSeats}
                    />

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-line/70">
                      <LoadingButton
                        variant="secondary"
                        className="flex-1"
                        onClick={() => {
                          setEditingEvent(ev);
                          setDrawerOpen(true);
                        }}
                      >
                        Edit
                      </LoadingButton>
                      <LoadingButton
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setCapacityTarget(ev)}
                      >
                        Add capacity
                      </LoadingButton>
                      <LoadingButton
                        variant="secondary"
                        disabled={sold > 0}
                        title={
                          sold > 0 ? "Events with bookings can't be deleted." : 'Delete event'
                        }
                        className="text-danger-600"
                        onClick={() => setDeleteTarget(ev)}
                      >
                        Delete
                      </LoadingButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <EventFormDrawer
        open={drawerOpen}
        editingEvent={editingEvent}
        onClose={() => setDrawerOpen(false)}
        onSaved={async (mode) => {
          await refreshEvents();
          showSuccess(mode === 'create' ? 'Event created.' : 'Event updated.');
        }}
        onOpenAddCapacity={(ev) => setCapacityTarget(ev)}
      />

      <AddCapacityDialog
        event={capacityTarget}
        onClose={() => setCapacityTarget(null)}
        onAdded={async () => {
          await refreshEvents();
          showSuccess('Capacity added.');
        }}
      />

      <DeleteEventDialog
        event={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={async () => {
          await refreshEvents();
          showSuccess('Event deleted.');
        }}
      />
    </AppShell>
  );
}
