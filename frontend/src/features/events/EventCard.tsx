import { CalendarClock, Clock, MapPin } from 'lucide-react';
import { AvailabilityMeter } from '../../components/AvailabilityMeter';
import { CategoryTag } from '../../components/CategoryTag';
import { LoadingButton } from '../../components/LoadingButton';
import { PosterBand } from '../../components/PosterBand';
import { StatusBadge } from '../../components/StatusBadge';
import { TicketStubCard } from '../../components/TicketStubCard';
import { getEventAvailability } from '../../lib/availability';
import { formatEventDateTime, formatShortDate } from '../../lib/datetime';
import { formatCount } from '../../lib/money';
import type { EventItem } from '../../types/api';

interface EventCardProps {
  event: EventItem;
  onSelect: (event: EventItem) => void;
}

export function EventCard({ event, onSelect }: EventCardProps) {
  const { state, fewLeft } = getEventAvailability({
    seatsAvailable: event.seatsAvailable,
    totalSeats: event.totalSeats,
    startsAt: event.startsAt,
    bookingOpensAt: event.bookingOpensAt ?? null,
  });

  const isBookable = state === 'available';
  const isComingSoon = state === 'not_open';
  const buttonLabel =
    state === 'not_open' && event.bookingOpensAt
      ? `Opens ${formatShortDate(event.bookingOpensAt)}`
      : state === 'sold_out'
        ? 'Sold out'
        : state === 'started'
          ? 'Event started'
          : 'Book tickets';

  return (
    <TicketStubCard
      muted={state === 'sold_out' || state === 'started'}
      top={
        <PosterBand
          startsAt={event.startsAt}
          category={event.category}
          ticketPrice={event.ticketPrice}
        />
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CategoryTag category={event.category} />
        {state === 'not_open' && <StatusBadge kind="not_open" />}
        {state === 'sold_out' && <StatusBadge kind="sold_out" />}
        {state === 'started' && <StatusBadge kind="started" />}
        {isBookable && fewLeft && <StatusBadge kind="few_left" />}
      </div>

      <button
        type="button"
        onClick={() => onSelect(event)}
        className="mt-3 text-left focus-visible:rounded-md"
      >
        <h3 className="line-clamp-2 font-display text-lg leading-snug font-bold text-ink-900 hover:text-brand-600">
          {event.name}
        </h3>
      </button>

      <div className="mt-2.5 space-y-1.5 text-sm text-ink-500">
        <p className="flex items-center gap-1.5 truncate" title={event.venue}>
          <MapPin className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
          <span className="truncate">{event.venue}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
          <span>{formatEventDateTime(event.startsAt)}</span>
        </p>
        {isComingSoon && event.bookingOpensAt && (
          <p className="flex items-center gap-1.5 font-medium text-brand-600">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Bookings open {formatEventDateTime(event.bookingOpensAt)}</span>
          </p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-line/70">
        {isComingSoon ? (
          <p className="text-xs font-medium text-ink-500 tabular-nums">
            {formatCount(event.totalSeats)} {event.totalSeats === 1 ? 'ticket' : 'tickets'}
          </p>
        ) : (
          <AvailabilityMeter
            seatsAvailable={event.seatsAvailable}
            totalSeats={event.totalSeats}
            fewLeft={fewLeft}
          />
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 pt-1">
        <span className="font-mono text-xs font-medium text-ink-500">{event.eventCode}</span>
        <LoadingButton
          variant={isBookable ? 'primary' : 'secondary'}
          disabled={!isBookable}
          onClick={() => onSelect(event)}
        >
          {buttonLabel}
        </LoadingButton>
      </div>
    </TicketStubCard>
  );
}
