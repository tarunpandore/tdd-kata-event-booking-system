import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarX2, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { eventsApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { AppShell } from '../components/AppShell';
import { Banner } from '../components/Banner';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { LoadingButton } from '../components/LoadingButton';
import { EventCard } from '../features/events/EventCard';
import { EventSheet } from '../features/events/EventSheet';
import { FilterBar } from '../features/events/FilterBar';
import { splitEventsIntoSections } from '../lib/bookingState';
import { getErrorCopy } from '../lib/errors';
import { EVENT_SECTION_TITLES } from '../lib/sectionTitles';
import {
  EMPTY_FILTERS,
  hasActiveFilters,
  validateFilterRanges,
  type EventFilters,
} from '../lib/filters';
import type { EventItem } from '../types/api';

export function EventsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<EventFilters>(EMPTY_FILTERS);
  const [debouncedQ, setDebouncedQ] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQ(filters.q), 300);
    return () => window.clearTimeout(id);
  }, [filters.q]);

  const effectiveFilters = useMemo(
    () => ({ ...filters, q: debouncedQ }),
    [filters, debouncedQ],
  );
  const rangeErrors = validateFilterRanges(effectiveFilters);
  const rangesValid = !rangeErrors.dateRange && !rangeErrors.priceRange;

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['events', effectiveFilters],
    queryFn: () => eventsApi.list(effectiveFilters),
    enabled: rangesValid,
    placeholderData: (prev) => prev,
  });

  const { comingSoon, openForBooking } = useMemo(
    () => splitEventsIntoSections(data ?? []),
    [data],
  );
  const visibleEvents = useMemo(
    () => [...comingSoon, ...openForBooking],
    [comingSoon, openForBooking],
  );

  const availableCategories = useMemo(
    () => visibleEvents.map((e) => e.category),
    [visibleEvents],
  );

  const selectedEvent: EventItem | null = useMemo(
    () => visibleEvents.find((e) => e.id === selectedEventId) ?? null,
    [visibleEvents, selectedEventId],
  );

  const handleRefresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['events'] });
    await queryClient.invalidateQueries({ queryKey: ['bookings'] });
  };

  const activeFiltering = hasActiveFilters(effectiveFilters);

  return (
    <AppShell hideBottomNav={Boolean(selectedEvent)}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
              Upcoming events
            </h1>
            {!isLoading && data && (
              <p className="mt-1 text-sm text-ink-500">
                {visibleEvents.length} {visibleEvents.length === 1 ? 'event' : 'events'} available
              </p>
            )}
          </div>
          {isFetching && !isLoading && (
            <span className="text-xs font-medium text-brand-600" aria-live="polite">
              Refreshing…
            </span>
          )}
        </div>

        <FilterBar
          filters={filters}
          onChange={setFilters}
          availableCategories={availableCategories}
          isSearching={isFetching && !isLoading}
          disabled={isLoading}
        />

        {isError ? (
          <ErrorState
            title="We couldn't load events"
            description={getErrorCopy(error)}
            onRetry={() => void refetch()}
          />
        ) : !rangesValid ? (
          <Banner variant="error">{rangeErrors.dateRange ?? rangeErrors.priceRange}</Banner>
        ) : isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="h-80 animate-pulse rounded-[20px] border border-line bg-card"
              />
            ))}
          </div>
        ) : visibleEvents.length === 0 ? (
          activeFiltering ? (
            <EmptyState
              icon={SearchX}
              title="No events match your filters"
              description="Try adjusting your search or clearing active filters."
              action={
                <LoadingButton variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                  Clear filters
                </LoadingButton>
              }
            />
          ) : (
            <EmptyState
              icon={CalendarX2}
              title="No upcoming events yet"
              description="Check back soon for new announcements."
              action={
                user?.role === 'admin' ? (
                  <Link
                    to="/admin/events"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    Create an event
                  </Link>
                ) : undefined
              }
            />
          )
        ) : (
          <div className={`space-y-8 transition-opacity ${isFetching ? 'opacity-80' : 'opacity-100'}`}>
            {comingSoon.length > 0 && (
              <section aria-labelledby="section-coming-soon" className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id="section-coming-soon"
                    className="font-display text-xl font-bold text-ink-900"
                  >
                    {EVENT_SECTION_TITLES.comingSoon} ({comingSoon.length})
                  </h2>
                </div>
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {comingSoon.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onSelect={(ev) => setSelectedEventId(ev.id)}
                    />
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="section-open-for-booking" className="space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2
                  id="section-open-for-booking"
                  className="font-display text-xl font-bold text-ink-900"
                >
                  {EVENT_SECTION_TITLES.openForBooking} ({openForBooking.length})
                </h2>
              </div>
              {openForBooking.length === 0 ? (
                <p className="rounded-[16px] border border-line bg-card p-6 text-sm text-ink-500">
                  Nothing is on sale yet. Check back when bookings open.
                </p>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {openForBooking.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onSelect={(ev) => setSelectedEventId(ev.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      <EventSheet
        event={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onBookedOrRefresh={handleRefresh}
      />
    </AppShell>
  );
}
