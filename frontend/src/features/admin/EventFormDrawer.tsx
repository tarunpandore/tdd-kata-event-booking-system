import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { eventsApi } from '../../api/endpoints';
import { Banner } from '../../components/Banner';
import { LoadingButton } from '../../components/LoadingButton';
import { SUGGESTED_CATEGORIES } from '../../lib/categories';
import {
  combineLocalDateAndTimeToIso,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../../lib/datetime';
import { ApiClientError, getErrorCopy } from '../../lib/errors';
import { formatCount } from '../../lib/money';
import type { EventItem } from '../../types/api';

interface EventFormDrawerProps {
  open: boolean;
  editingEvent: EventItem | null;
  onClose: () => void;
  onSaved: (mode: 'create' | 'edit') => Promise<void>;
  onOpenAddCapacity?: (event: EventItem) => void;
}

const EVENT_CODE_REGEX = /^[A-Z0-9_-]{3,32}$/;
const MONEY_REGEX = /^\d+(\.\d{1,2})?$/;

export function EventFormDrawer({
  open,
  editingEvent,
  onClose,
  onSaved,
  onOpenAddCapacity,
}: EventFormDrawerProps) {
  if (!open) return null;
  return (
    <EventFormDrawerInner
      key={editingEvent?.id ?? 'new'}
      editingEvent={editingEvent}
      onClose={onClose}
      onSaved={onSaved}
      onOpenAddCapacity={onOpenAddCapacity}
    />
  );
}

function EventFormDrawerInner({
  editingEvent,
  onClose,
  onSaved,
  onOpenAddCapacity,
}: Omit<EventFormDrawerProps, 'open'>) {
  const isEdit = Boolean(editingEvent);

  const [eventCode, setEventCode] = useState(editingEvent?.eventCode ?? '');
  const [name, setName] = useState(editingEvent?.name ?? '');
  const [category, setCategory] = useState(editingEvent?.category ?? 'concert');
  const [venue, setVenue] = useState(editingEvent?.venue ?? '');
  const [date, setDate] = useState(
    editingEvent ? toLocalDateInputValue(editingEvent.startsAt) : '',
  );
  const [time, setTime] = useState(
    editingEvent ? toLocalTimeInputValue(editingEvent.startsAt) : '19:00',
  );
  const [openingMode, setOpeningMode] = useState<'immediate' | 'scheduled'>(
    editingEvent?.bookingOpensAt ? 'scheduled' : 'immediate',
  );
  const [opensDate, setOpensDate] = useState(
    editingEvent?.bookingOpensAt ? toLocalDateInputValue(editingEvent.bookingOpensAt) : '',
  );
  const [opensTime, setOpensTime] = useState(
    editingEvent?.bookingOpensAt ? toLocalTimeInputValue(editingEvent.bookingOpensAt) : '10:00',
  );
  const [ticketPrice, setTicketPrice] = useState(editingEvent?.ticketPrice ?? '');
  const [seatsAvailable, setSeatsAvailable] = useState(
    editingEvent ? String(editingEvent.seatsAvailable) : '100',
  );

  const [pending, setPending] = useState(false);
  const [lockedStarted, setLockedStarted] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, onClose]);

  const sold = editingEvent ? editingEvent.totalSeats - editingEvent.seatsAvailable : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending || lockedStarted) return;
    setBannerError(null);

    const normalizedCode = eventCode.trim().toUpperCase();
    const errs: Record<string, string> = {};

    if (!EVENT_CODE_REGEX.test(normalizedCode)) {
      errs.eventCode = 'Code must be 3–32 characters of A-Z, 0-9, -, or _.';
    }
    if (!name.trim()) errs.name = 'Event name is required.';
    if (!category.trim()) errs.category = 'Category is required.';
    if (!venue.trim()) errs.venue = 'Venue is required.';
    if (!date || !time) {
      errs.startsAt = 'Date and time are required.';
    } else {
      const iso = combineLocalDateAndTimeToIso(date, time);
      if (new Date(iso).getTime() <= Date.now()) {
        errs.startsAt = 'Start date and time must be in the future.';
      }
    }
    if (openingMode === 'scheduled') {
      if (!opensDate || !opensTime) {
        errs.bookingOpensAt = 'Booking opening date and time are required.';
      } else if (date && time) {
        const opensIso = combineLocalDateAndTimeToIso(opensDate, opensTime);
        const startsIso = combineLocalDateAndTimeToIso(date, time);
        if (new Date(opensIso).getTime() >= new Date(startsIso).getTime()) {
          errs.bookingOpensAt = 'Booking opening must be strictly before the event start time.';
        }
      }
    }
    if (!MONEY_REGEX.test(ticketPrice.trim())) {
      errs.ticketPrice = 'Enter a valid non-negative price with up to 2 decimals.';
    }
    if (!isEdit) {
      const seatsNum = Number(seatsAvailable);
      if (!Number.isInteger(seatsNum) || seatsNum < 1 || seatsNum > 10_000_000) {
        errs.seatsAvailable = 'Enter a whole number between 1 and 1,00,00,000.';
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    setPending(true);
    const startsAtIso = combineLocalDateAndTimeToIso(date, time);
    const bookingOpensAtIso =
      openingMode === 'scheduled' ? combineLocalDateAndTimeToIso(opensDate, opensTime) : null;

    try {
      if (editingEvent) {
        await eventsApi.update(editingEvent.id, {
          eventCode: normalizedCode,
          name: name.trim(),
          venue: venue.trim(),
          category: category.trim().toLowerCase(),
          startsAt: startsAtIso,
          bookingOpensAt: bookingOpensAtIso,
          ticketPrice: ticketPrice.trim(),
        });
        await onSaved('edit');
      } else {
        await eventsApi.create({
          eventCode: normalizedCode,
          name: name.trim(),
          venue: venue.trim(),
          category: category.trim().toLowerCase(),
          startsAt: startsAtIso,
          ...(bookingOpensAtIso !== null ? { bookingOpensAt: bookingOpensAtIso } : {}),
          ticketPrice: ticketPrice.trim(),
          seatsAvailable: Number(seatsAvailable),
        });
        await onSaved('create');
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'EVENT_CODE_EXISTS') {
          setFieldErrors({ eventCode: getErrorCopy(err) });
        } else if (err.code === 'EVENT_STARTED') {
          setLockedStarted(true);
          setBannerError("This event has already started and can't be edited.");
        } else if (err.code === 'NOT_FOUND') {
          setBannerError('This event no longer exists.');
        } else if (
          err.code === 'VALIDATION_ERROR' &&
          Array.isArray(err.details) &&
          err.details.length > 0
        ) {
          const mapped: Record<string, string> = {};
          for (const d of err.details) {
            if (d.path) mapped[d.path] = d.message;
          }
          if (Object.keys(mapped).length > 0) {
            setFieldErrors(mapped);
          } else {
            setBannerError(getErrorCopy(err));
          }
        } else {
          setBannerError(getErrorCopy(err));
        }
      } else {
        setBannerError(getErrorCopy(err));
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-form-title"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        className="flex h-full w-full max-w-[520px] flex-col bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="event-form-title" className="font-display text-xl font-bold text-ink-900">
            {isEdit ? 'Edit event' : 'New event'}
          </h2>
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form
          id="event-admin-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex-1 space-y-5 overflow-y-auto p-6"
        >
          {isEdit && sold > 0 && (
            <Banner variant="info">
              Existing bookings keep the price they paid. Attendees aren&apos;t notified of changes.
            </Banner>
          )}
          {bannerError && <Banner variant="error">{bannerError}</Banner>}

          <div className="space-y-4">
            <h3 className="text-xs font-bold tracking-wider uppercase text-ink-500">Basics</h3>
            <div>
              <label htmlFor="ev-code" className="block text-sm font-medium text-ink-700">
                Event code
              </label>
              <input
                id="ev-code"
                type="text"
                readOnly={pending || lockedStarted}
                value={eventCode}
                onChange={(e) => setEventCode(e.target.value.toUpperCase())}
                placeholder="CONF-2026"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 font-mono text-sm uppercase read-only:bg-paper"
              />
              {fieldErrors.eventCode && (
                <p className="mt-1 text-xs font-medium text-danger-600">{fieldErrors.eventCode}</p>
              )}
            </div>

            <div>
              <label htmlFor="ev-name" className="block text-sm font-medium text-ink-700">
                Event name
              </label>
              <input
                id="ev-name"
                type="text"
                readOnly={pending || lockedStarted}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Indie Night Live"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm read-only:bg-paper"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs font-medium text-danger-600">{fieldErrors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="ev-category" className="block text-sm font-medium text-ink-700">
                Category
              </label>
              <input
                id="ev-category"
                type="text"
                list="ev-category-suggestions"
                readOnly={pending || lockedStarted}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm read-only:bg-paper"
              />
              <datalist id="ev-category-suggestions">
                {SUGGESTED_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              {fieldErrors.category && (
                <p className="mt-1 text-xs font-medium text-danger-600">{fieldErrors.category}</p>
              )}
            </div>
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <h3 className="text-xs font-bold tracking-wider uppercase text-ink-500">
              Venue &amp; time
            </h3>
            <div>
              <label htmlFor="ev-venue" className="block text-sm font-medium text-ink-700">
                Venue
              </label>
              <input
                id="ev-venue"
                type="text"
                readOnly={pending || lockedStarted}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Phoenix Marketcity Arena"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm read-only:bg-paper"
              />
              {fieldErrors.venue && (
                <p className="mt-1 text-xs font-medium text-danger-600">{fieldErrors.venue}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ev-date" className="block text-sm font-medium text-ink-700">
                  Date
                </label>
                <input
                  id="ev-date"
                  type="date"
                  readOnly={pending || lockedStarted}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3 text-sm read-only:bg-paper"
                />
              </div>
              <div>
                <label htmlFor="ev-time" className="block text-sm font-medium text-ink-700">
                  Time (local)
                </label>
                <input
                  id="ev-time"
                  type="time"
                  readOnly={pending || lockedStarted}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3 text-sm read-only:bg-paper"
                />
              </div>
            </div>
            {fieldErrors.startsAt && (
              <p className="text-xs font-medium text-danger-600">{fieldErrors.startsAt}</p>
            )}
          </div>

          <div className="space-y-3 border-t border-line pt-5">
            <h3 className="text-xs font-bold tracking-wider uppercase text-ink-500">
              Booking opening
            </h3>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-900">
                <input
                  type="radio"
                  name="booking-opening-mode"
                  disabled={pending || lockedStarted}
                  checked={openingMode === 'immediate'}
                  onChange={() => setOpeningMode('immediate')}
                  className="h-4 w-4 accent-brand-600"
                />
                <span>Open for booking immediately</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-900">
                <input
                  type="radio"
                  name="booking-opening-mode"
                  disabled={pending || lockedStarted}
                  checked={openingMode === 'scheduled'}
                  onChange={() => setOpeningMode('scheduled')}
                  className="h-4 w-4 accent-brand-600"
                />
                <span>Schedule booking opening</span>
              </label>
            </div>

            {openingMode === 'scheduled' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="ev-opens-date" className="block text-sm font-medium text-ink-700">
                    Booking opens date
                  </label>
                  <input
                    id="ev-opens-date"
                    type="date"
                    readOnly={pending || lockedStarted}
                    value={opensDate}
                    onChange={(e) => setOpensDate(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3 text-sm read-only:bg-paper"
                  />
                </div>
                <div>
                  <label htmlFor="ev-opens-time" className="block text-sm font-medium text-ink-700">
                    Booking opens time (local)
                  </label>
                  <input
                    id="ev-opens-time"
                    type="time"
                    readOnly={pending || lockedStarted}
                    value={opensTime}
                    onChange={(e) => setOpensTime(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3 text-sm read-only:bg-paper"
                  />
                </div>
              </div>
            )}
            {fieldErrors.bookingOpensAt && (
              <p className="text-xs font-medium text-danger-600">{fieldErrors.bookingOpensAt}</p>
            )}
          </div>

          <div className="space-y-4 border-t border-line pt-5">
            <h3 className="text-xs font-bold tracking-wider uppercase text-ink-500">
              Pricing &amp; inventory
            </h3>
            <div>
              <label htmlFor="ev-price" className="block text-sm font-medium text-ink-700">
                Ticket price (₹)
              </label>
              <input
                id="ev-price"
                type="text"
                inputMode="decimal"
                readOnly={pending || lockedStarted}
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                placeholder="499.00"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm tabular-nums read-only:bg-paper"
              />
              {fieldErrors.ticketPrice && (
                <p className="mt-1 text-xs font-medium text-danger-600">{fieldErrors.ticketPrice}</p>
              )}
            </div>

            {isEdit && editingEvent ? (
              <div className="rounded-[14px] border border-line bg-paper p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink-900 tabular-nums">
                      {formatCount(editingEvent.seatsAvailable)} of{' '}
                      {formatCount(editingEvent.totalSeats)} tickets left
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      Ticket counts change through Add capacity.
                    </p>
                  </div>
                  {onOpenAddCapacity && (
                    <LoadingButton
                      variant="secondary"
                      onClick={() => {
                        onClose();
                        onOpenAddCapacity(editingEvent);
                      }}
                    >
                      Add capacity
                    </LoadingButton>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="ev-seats" className="block text-sm font-medium text-ink-700">
                  Tickets available at launch
                </label>
                <input
                  id="ev-seats"
                  type="number"
                  min={1}
                  max={10_000_000}
                  step={1}
                  readOnly={pending}
                  value={seatsAvailable}
                  onChange={(e) => setSeatsAvailable(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm tabular-nums"
                />
                {fieldErrors.seatsAvailable && (
                  <p className="mt-1 text-xs font-medium text-danger-600">
                    {fieldErrors.seatsAvailable}
                  </p>
                )}
              </div>
            )}
          </div>
        </form>

        <div className="flex gap-3 border-t border-line px-6 py-4">
          <LoadingButton
            variant="secondary"
            className="flex-1"
            disabled={pending}
            onClick={onClose}
          >
            Cancel
          </LoadingButton>
          <LoadingButton
            type="submit"
            form="event-admin-form"
            variant="primary"
            className="flex-1"
            pending={pending}
            pendingLabel={isEdit ? 'Saving…' : 'Creating…'}
            disabled={lockedStarted}
          >
            {isEdit ? 'Save changes' : 'Create event'}
          </LoadingButton>
        </div>
      </div>
    </div>
  );
}
