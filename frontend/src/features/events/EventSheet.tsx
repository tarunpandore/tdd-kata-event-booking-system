import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Copy, MapPin, Minus, Plus, Ticket, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { eventsApi } from '../../api/endpoints';
import { AvailabilityMeter } from '../../components/AvailabilityMeter';
import { Banner } from '../../components/Banner';
import { CategoryTag } from '../../components/CategoryTag';
import { LoadingButton } from '../../components/LoadingButton';
import { PosterBand } from '../../components/PosterBand';
import { StatusBadge } from '../../components/StatusBadge';
import { getEventAvailability } from '../../lib/availability';
import { formatEventDateTime, formatShortDate } from '../../lib/datetime';
import { ApiClientError, NetworkError, getErrorCopy } from '../../lib/errors';
import { estimateTotal, formatCount, formatInr } from '../../lib/money';
import type { BookingItem, EventItem } from '../../types/api';

interface EventSheetProps {
  event: EventItem | null;
  onClose: () => void;
  onBookedOrRefresh: () => Promise<void>;
}

export function EventSheet({ event, onClose, onBookedOrRefresh }: EventSheetProps) {
  if (!event) return null;
  return (
    <EventSheetInner
      key={event.id}
      event={event}
      onClose={onClose}
      onBookedOrRefresh={onBookedOrRefresh}
    />
  );
}

function EventSheetInner({
  event,
  onClose,
  onBookedOrRefresh,
}: {
  event: EventItem;
  onClose: () => void;
  onBookedOrRefresh: () => Promise<void>;
}) {
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const [rawQtyInput, setRawQtyInput] = useState('1');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState(false);
  const [ambiguousFailure, setAmbiguousFailure] = useState(false);
  const [stepperLocked, setStepperLocked] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [overrideBookingOpensAt, setOverrideBookingOpensAt] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, onClose]);

  const effectiveBookingOpensAt = overrideBookingOpensAt ?? event.bookingOpensAt ?? null;
  const { state, fewLeft } = getEventAvailability({
    seatsAvailable: event.seatsAvailable,
    totalSeats: event.totalSeats,
    startsAt: event.startsAt,
    bookingOpensAt: effectiveBookingOpensAt,
  });

  const maxSeats = Math.max(0, event.seatsAvailable);
  const parsedQty = Number(rawQtyInput);
  const qtyValid =
    Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= maxSeats && maxSeats > 0;

  const updateQuantity = (next: number) => {
    if (stepperLocked || pending) return;
    const clamped = Math.max(1, Math.min(maxSeats, next));
    setQuantity(clamped);
    setRawQtyInput(String(clamped));
    setIdempotencyKey(crypto.randomUUID());
    setBannerError(null);
  };

  const handleQtyTextChange = (val: string) => {
    if (stepperLocked || pending) return;
    setRawQtyInput(val);
    setBannerError(null);
    const num = Number(val);
    if (Number.isInteger(num) && num >= 1 && num <= maxSeats) {
      setQuantity(num);
      setIdempotencyKey(crypto.randomUUID());
    }
  };

  const handleConfirm = async () => {
    if (!qtyValid || pending) return;
    setPending(true);
    setBannerError(null);
    setAmbiguousFailure(false);

    try {
      const booking = await eventsApi.book(event.id, parsedQty, idempotencyKey);
      setConfirmedBooking(booking);
      await onBookedOrRefresh();
    } catch (err) {
      if (err instanceof NetworkError || (err instanceof ApiClientError && err.status >= 500 && err.status !== 503)) {
        setAmbiguousFailure(true);
        setStepperLocked(true);
        setBannerError("We couldn't confirm whether your booking went through.");
      } else if (err instanceof ApiClientError) {
        if (err.code === 'BOOKING_NOT_OPEN') {
          const opensAt =
            err.details && !Array.isArray(err.details) ? err.details.bookingOpensAt : undefined;
          setOverrideBookingOpensAt(opensAt ?? new Date(Date.now() + 60_000).toISOString());
          setBannerError(getErrorCopy(err));
          await onBookedOrRefresh();
        } else if (err.code === 'EVENT_STARTED' || err.code === 'SOLD_OUT' || err.code === 'INSUFFICIENT_SEATS') {
          await onBookedOrRefresh();
          if (err.code === 'INSUFFICIENT_SEATS' && maxSeats > 0) {
            const clamped = Math.min(parsedQty, maxSeats);
            setQuantity(clamped);
            setRawQtyInput(String(clamped));
            setIdempotencyKey(crypto.randomUUID());
          }
          setBannerError(getErrorCopy(err, { available: event.seatsAvailable }));
        } else if (err.code === 'IDEMPOTENCY_KEY_REUSED') {
          setIdempotencyKey(crypto.randomUUID());
          setBannerError(getErrorCopy(err));
        } else if (err.code === 'NOT_FOUND') {
          await onBookedOrRefresh();
          setBannerError(getErrorCopy(err, { kind: 'event' }));
        } else {
          setBannerError(getErrorCopy(err, { available: maxSeats }));
        }
      } else {
        setBannerError('Something went wrong on our side.');
      }
    } finally {
      setPending(false);
    }
  };

  const estimatedTotalStr = estimateTotal(event.ticketPrice, qtyValid ? parsedQty : quantity);
  const formattedEstimate = formatInr(estimatedTotalStr);
  const priceChangedAfterBook =
    confirmedBooking !== null && confirmedBooking.totalPrice !== estimatedTotalStr;

  const copyRef = async () => {
    if (!confirmedBooking) return;
    try {
      await navigator.clipboard.writeText(confirmedBooking.id);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard may be unavailable in test/restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 p-0 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-sheet-title"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[880px] flex-col overflow-hidden rounded-t-[24px] border border-line bg-card shadow-2xl md:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5 md:px-6">
          <span className="font-mono text-xs font-semibold text-ink-500">{event.eventCode}</span>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900 disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 md:p-6">
          {confirmedBooking ? (
            <div className="mx-auto max-w-lg space-y-5 py-2">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-success-600/10 text-success-600">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="event-sheet-title" className="font-display text-2xl font-extrabold text-ink-900">
                    You&apos;re booked!
                  </h2>
                  <p className="text-sm text-ink-500">Your tickets are confirmed.</p>
                </div>
              </div>

              {priceChangedAfterBook && (
                <Banner variant="info">
                  The price changed since you opened this event. Your total is{' '}
                  <strong>{formatInr(confirmedBooking.totalPrice)}</strong>.
                </Banner>
              )}

              <div className="overflow-hidden rounded-[18px] border border-line bg-paper">
                <PosterBand
                  startsAt={event.startsAt}
                  category={event.category}
                  compact
                />
                <div className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-ink-900">{event.name}</h3>
                      <p className="text-sm text-ink-500">{event.venue}</p>
                      <p className="text-xs text-ink-500">{formatEventDateTime(event.startsAt)}</p>
                    </div>
                    <StatusBadge kind="confirmed" />
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-dashed border-line pt-3 text-sm">
                    <div>
                      <span className="text-xs text-ink-500">Tickets</span>
                      <p className="font-semibold text-ink-900 tabular-nums">
                        {confirmedBooking.tickets} × {formatInr(confirmedBooking.unitPrice)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-ink-500">Total</span>
                      <p className="font-display text-lg font-extrabold text-ink-900 tabular-nums">
                        {formatInr(confirmedBooking.totalPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-ink-500">
                    <span>Booked {formatShortDate(confirmedBooking.bookedAt)}</span>
                    <button
                      type="button"
                      onClick={() => void copyRef()}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-ink-700 hover:text-brand-600"
                    >
                      <span>Ref: {confirmedBooking.id.slice(0, 8)}</span>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      {copiedRef && <span className="font-sans text-success-600">Copied</span>}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <LoadingButton
                  variant="primary"
                  className="flex-1"
                  onClick={() => {
                    onClose();
                    navigate('/bookings');
                  }}
                >
                  View my bookings
                </LoadingButton>
                <LoadingButton variant="secondary" className="flex-1" onClick={onClose}>
                  Keep browsing
                </LoadingButton>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              {/* Left: Event details */}
              <div className="space-y-4">
                <div className="overflow-hidden rounded-[18px] border border-line">
                  <PosterBand
                    startsAt={event.startsAt}
                    category={event.category}
                    ticketPrice={event.ticketPrice}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <CategoryTag category={event.category} />
                  {state === 'not_open' && <StatusBadge kind="not_open" />}
                  {state === 'sold_out' && <StatusBadge kind="sold_out" />}
                  {state === 'started' && <StatusBadge kind="started" />}
                  {state === 'available' && fewLeft && <StatusBadge kind="few_left" />}
                </div>

                <h2 id="event-sheet-title" className="font-display text-2xl font-extrabold text-ink-900">
                  {event.name}
                </h2>

                <div className="space-y-2 text-sm text-ink-700">
                  <p className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
                    <span>{event.venue}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
                    <span>{formatEventDateTime(event.startsAt)}</span>
                  </p>
                  <p className="flex items-center gap-2 text-xs text-ink-500">
                    <Ticket className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
                    <span>General admission: no assigned seats</span>
                  </p>
                </div>

                {state === 'not_open' ? (
                  <p className="text-sm font-medium text-ink-500 tabular-nums">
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

              {/* Right: Ticket selection */}
              <div className="flex flex-col justify-between rounded-[18px] border border-line bg-paper p-5">
                <div className="space-y-4">
                  <h3 className="font-display text-lg font-bold text-ink-900">
                    {state === 'not_open' ? 'Booking status' : 'Select tickets'}
                  </h3>

                  {bannerError && (
                    <Banner variant={ambiguousFailure ? 'warning' : 'error'}>
                      <div className="space-y-2">
                        <p>{bannerError}</p>
                        {ambiguousFailure && (
                          <div className="flex flex-wrap gap-2">
                            <LoadingButton
                              variant="secondary"
                              onClick={() => void handleConfirm()}
                            >
                              Try again
                            </LoadingButton>
                            <LoadingButton
                              variant="ghost"
                              onClick={() => {
                                onClose();
                                navigate('/bookings');
                              }}
                            >
                              Check My bookings
                            </LoadingButton>
                          </div>
                        )}
                      </div>
                    </Banner>
                  )}

                  {state === 'not_open' ? (
                    !bannerError && (
                      <Banner variant="info">
                        {effectiveBookingOpensAt
                          ? `Bookings open on ${formatEventDateTime(effectiveBookingOpensAt)}.`
                          : "Bookings for this event haven't opened yet."}
                      </Banner>
                    )
                  ) : state !== 'available' ? (
                    <Banner variant="info">
                      {state === 'sold_out'
                        ? 'This event is sold out.'
                        : 'This event has already started.'}
                    </Banner>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="ticket-qty" className="block text-sm font-medium text-ink-700">
                          Number of tickets
                        </label>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={stepperLocked || pending || quantity <= 1}
                            onClick={() => updateQuantity(quantity - 1)}
                            aria-label="Decrease tickets"
                            className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-card text-ink-900 hover:bg-ink-100/60 disabled:opacity-40"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <input
                            id="ticket-qty"
                            type="number"
                            min={1}
                            max={maxSeats}
                            step={1}
                            disabled={stepperLocked || pending}
                            value={rawQtyInput}
                            onChange={(e) => handleQtyTextChange(e.target.value)}
                            className="h-11 w-24 rounded-[12px] border border-line bg-card text-center font-display text-lg font-bold text-ink-900 tabular-nums disabled:bg-ink-100"
                          />
                          <button
                            type="button"
                            disabled={stepperLocked || pending || quantity >= maxSeats}
                            onClick={() => updateQuantity(quantity + 1)}
                            aria-label="Increase tickets"
                            className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-line bg-card text-ink-900 hover:bg-ink-100/60 disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        {!qtyValid && (
                          <p role="alert" className="mt-1.5 text-xs font-medium text-danger-600">
                            Choose between 1 and {maxSeats} tickets.
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5 border-t border-dashed border-line pt-4">
                        <div className="flex items-center justify-between text-sm text-ink-500 tabular-nums">
                          <span>
                            {formatInr(event.ticketPrice)} × {qtyValid ? parsedQty : quantity}
                          </span>
                          <span>{formattedEstimate}</span>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-sm font-semibold text-ink-900">Estimated total</span>
                          <span className="font-display text-2xl font-extrabold text-ink-900 tabular-nums">
                            {formattedEstimate}
                          </span>
                        </div>
                        <p className="text-xs text-ink-500">
                          Final total is confirmed when you book.
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {state !== 'not_open' && (
                  <div className="mt-6 pt-2">
                    <LoadingButton
                      variant="primary"
                      className="w-full"
                      pending={pending}
                      pendingLabel="Booking…"
                      disabled={state !== 'available' || !qtyValid}
                      onClick={() => void handleConfirm()}
                    >
                      {formattedEstimate === 'Free'
                        ? 'Confirm booking'
                        : `Confirm booking · ${formattedEstimate}`}
                    </LoadingButton>
                  </div>
                )}
                {state === 'not_open' && effectiveBookingOpensAt && (
                  <div className="mt-6 pt-2">
                    <LoadingButton variant="secondary" className="w-full" disabled>
                      Opens {formatShortDate(effectiveBookingOpensAt)}
                    </LoadingButton>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
