import { useState } from 'react';
import { Clock, Copy, MapPin } from 'lucide-react';
import { LoadingButton } from '../../components/LoadingButton';
import { PosterBand } from '../../components/PosterBand';
import { StatusBadge } from '../../components/StatusBadge';
import { TicketStubCard } from '../../components/TicketStubCard';
import { canCancelBooking } from '../../lib/bookings';
import { formatEventDateTime, formatShortDate } from '../../lib/datetime';
import { formatInr } from '../../lib/money';
import type { BookingWithEvent } from '../../types/api';

interface BookingCardProps {
  booking: BookingWithEvent;
  onRequestCancel: (booking: BookingWithEvent) => void;
}

export function BookingCard({ booking, onRequestCancel }: BookingCardProps) {
  const [copied, setCopied] = useState(false);
  const cancellable = canCancelBooking(booking);
  const isCancelled = booking.status === 'cancelled';
  const isPastConfirmed = !isCancelled && !cancellable;

  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(booking.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <TicketStubCard
      muted={isCancelled || isPastConfirmed}
      top={
        <PosterBand
          startsAt={booking.event.startsAt}
          category="concert"
          compact
        />
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge kind={isCancelled ? 'cancelled' : 'confirmed'} />
          {isPastConfirmed && <StatusBadge kind="past_event" />}
          {booking.event.deleted && <StatusBadge kind="event_removed" />}
        </div>
        <span className="font-mono text-xs font-medium text-ink-500">
          {booking.event.eventCode}
        </span>
      </div>

      <h2 className="mt-3 font-display text-lg font-bold text-ink-900">
        {booking.event.name}
      </h2>

      <div className="mt-2 space-y-1 text-sm text-ink-500">
        <p className="flex items-center gap-1.5">
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{booking.event.venue}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatEventDateTime(booking.event.startsAt)}</span>
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line/70 pt-3 text-sm">
        <div>
          <span className="text-xs text-ink-500">Tickets</span>
          <p className="font-semibold text-ink-900 tabular-nums">
            {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} ·{' '}
            {formatInr(booking.unitPrice)} each
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs text-ink-500">Total</span>
          <p className="font-display text-lg font-extrabold text-ink-900 tabular-nums">
            {formatInr(booking.totalPrice)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <span>
          Booked {formatShortDate(booking.bookedAt)}
          {booking.cancelledAt && ` · Cancelled ${formatShortDate(booking.cancelledAt)}`}
        </span>
        <button
          type="button"
          onClick={() => void copyRef()}
          className="inline-flex items-center gap-1 font-mono font-semibold text-ink-700 hover:text-brand-600"
        >
          <span>Ref: {booking.id.slice(0, 8)}</span>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {copied && <span className="font-sans text-success-600">Copied</span>}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-end border-t border-line/70 pt-3">
        {cancellable ? (
          <LoadingButton
            variant="secondary"
            className="border-danger-600/30 text-danger-600 hover:bg-danger-600/5"
            onClick={() => onRequestCancel(booking)}
          >
            Cancel booking
          </LoadingButton>
        ) : isPastConfirmed ? (
          <span className="text-xs font-medium text-ink-500">
            Event started, can&apos;t be cancelled
          </span>
        ) : null}
      </div>
    </TicketStubCard>
  );
}
