import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { bookingsApi } from '../api/endpoints';
import { AppShell } from '../components/AppShell';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { useToast } from '../components/ToastProvider';
import { BookingCard } from '../features/bookings/BookingCard';
import { groupBookingsByTab, type BookingTab } from '../lib/bookings';
import { ApiClientError, getErrorCopy } from '../lib/errors';
import type { BookingWithEvent } from '../types/api';

export function MyBookingsPage() {
  const queryClient = useQueryClient();
  const { showSuccess } = useToast();
  const [activeTab, setActiveTab] = useState<BookingTab>('upcoming');
  const [cancelTarget, setCancelTarget] = useState<BookingWithEvent | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['bookings'],
    queryFn: () => bookingsApi.listMine(),
  });

  const grouped = useMemo(() => groupBookingsByTab(data ?? []), [data]);
  const currentList = grouped[activeTab];

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelPending) return;
    setCancelPending(true);
    setCancelError(null);

    try {
      await bookingsApi.cancel(cancelTarget.id);
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['events'] });
      setCancelTarget(null);
      showSuccess('Booking cancelled.');
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.code === 'ALREADY_CANCELLED' ||
          err.code === 'CANCELLATION_CLOSED' ||
          err.code === 'NOT_FOUND')
      ) {
        await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      }
      setCancelError(getErrorCopy(err, { kind: 'booking' }));
    } finally {
      setCancelPending(false);
    }
  };

  const tabs: { key: BookingTab; label: string; count: number }[] = [
    { key: 'upcoming', label: 'Upcoming', count: grouped.upcoming.length },
    { key: 'past', label: 'Past', count: grouped.past.length },
    { key: 'cancelled', label: 'Cancelled', count: grouped.cancelled.length },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
            My bookings
          </h1>

          <div
            role="tablist"
            aria-label="Booking categories"
            className="inline-flex overflow-x-auto rounded-[14px] border border-line bg-card p-1"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-[10px] px-3.5 text-sm font-semibold transition-colors ${
                    selected
                      ? 'bg-ink-900 text-white'
                      : 'text-ink-500 hover:text-ink-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                      selected ? 'bg-white/20 text-white' : 'bg-paper text-ink-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {isError ? (
          <ErrorState
            title="We couldn't load your bookings"
            description={getErrorCopy(error)}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <div className="grid gap-5 lg:grid-cols-2" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-[20px] border border-line bg-card"
              />
            ))}
          </div>
        ) : currentList.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title={
              activeTab === 'upcoming'
                ? 'No upcoming bookings'
                : activeTab === 'past'
                  ? 'No past bookings'
                  : 'No cancelled bookings'
            }
            description={
              activeTab === 'upcoming'
                ? 'Find an upcoming event and book your tickets.'
                : undefined
            }
            action={
              activeTab === 'upcoming' ? (
                <Link
                  to="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Browse events
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {currentList.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                onRequestCancel={(b) => {
                  setCancelError(null);
                  setCancelTarget(b);
                }}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this booking?"
        description={
          cancelTarget ? (
            <>
              <p className="font-semibold text-ink-900">{cancelTarget.event.name}</p>
              <p className="mt-1">
                Your {cancelTarget.tickets}{' '}
                {cancelTarget.tickets === 1 ? 'ticket' : 'tickets'} will be released and become
                available to others. This can&apos;t be undone.
              </p>
            </>
          ) : null
        }
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        pendingLabel="Cancelling…"
        pending={cancelPending}
        error={cancelError}
        onConfirm={() => void handleConfirmCancel()}
        onClose={() => setCancelTarget(null)}
      />
    </AppShell>
  );
}
