import { useState } from 'react';
import { eventsApi } from '../../api/endpoints';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { getErrorCopy } from '../../lib/errors';
import { formatCount } from '../../lib/money';
import type { EventItem } from '../../types/api';

interface AddCapacityDialogProps {
  event: EventItem | null;
  onClose: () => void;
  onAdded: () => Promise<void>;
}

export function AddCapacityDialog({ event, onClose, onAdded }: AddCapacityDialogProps) {
  if (!event) return null;
  return (
    <AddCapacityDialogInner
      key={event.id}
      event={event}
      onClose={onClose}
      onAdded={onAdded}
    />
  );
}

function AddCapacityDialogInner({
  event,
  onClose,
  onAdded,
}: {
  event: EventItem;
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const [seatsInput, setSeatsInput] = useState('50');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = Number(seatsInput);
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 100_000;

  const handleConfirm = async () => {
    if (!event || !valid || pending) return;
    setPending(true);
    setError(null);
    try {
      await eventsApi.addSeats(event.id, parsed);
      await onAdded();
      onClose();
    } catch (err) {
      setError(getErrorCopy(err, { kind: 'event' }));
    } finally {
      setPending(false);
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(event)}
      title="Add capacity"
      description={
        event ? (
          <span>
            {event.name} · currently {formatCount(event.seatsAvailable)} of{' '}
            {formatCount(event.totalSeats)} tickets left.
          </span>
        ) : null
      }
      confirmLabel="Add capacity"
      pendingLabel="Adding…"
      variant="primary"
      pending={pending}
      confirmDisabled={!valid}
      error={error}
      onConfirm={() => void handleConfirm()}
      onClose={onClose}
    >
      {event && (
        <div className="space-y-3">
          <div>
            <label htmlFor="add-seats-input" className="block text-sm font-medium text-ink-700">
              Tickets to add (1–1,00,000)
            </label>
            <input
              id="add-seats-input"
              type="number"
              min={1}
              max={100_000}
              step={1}
              disabled={pending}
              value={seatsInput}
              onChange={(e) => {
                setSeatsInput(e.target.value);
                setError(null);
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3.5 text-sm font-semibold tabular-nums"
            />
          </div>
          {valid && (
            <p className="rounded-[10px] bg-paper px-3 py-2 text-xs font-medium text-ink-700 tabular-nums">
              Tickets available: {formatCount(event.seatsAvailable)} →{' '}
              <strong>{formatCount(event.seatsAvailable + parsed)}</strong> · Total capacity:{' '}
              {formatCount(event.totalSeats)} →{' '}
              <strong>{formatCount(event.totalSeats + parsed)}</strong>
            </p>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
