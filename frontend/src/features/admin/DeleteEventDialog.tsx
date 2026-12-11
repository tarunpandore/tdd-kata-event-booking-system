import { useState } from 'react';
import { eventsApi } from '../../api/endpoints';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { getErrorCopy } from '../../lib/errors';
import type { EventItem } from '../../types/api';

interface DeleteEventDialogProps {
  event: EventItem | null;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}

export function DeleteEventDialog({ event, onClose, onDeleted }: DeleteEventDialogProps) {
  if (!event) return null;
  return (
    <DeleteEventDialogInner
      key={event.id}
      event={event}
      onClose={onClose}
      onDeleted={onDeleted}
    />
  );
}

function DeleteEventDialogInner({
  event,
  onClose,
  onDeleted,
}: {
  event: EventItem;
  onClose: () => void;
  onDeleted: () => Promise<void>;
}) {
  const [typedCode, setTypedCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matches = typedCode.trim().toUpperCase() === event.eventCode;

  const handleDelete = async () => {
    if (!event || !matches || pending) return;
    setPending(true);
    setError(null);
    try {
      await eventsApi.remove(event.id);
      await onDeleted();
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
      title="Delete event?"
      description={
        event ? (
          <span>
            <strong>{event.name}</strong> (<span className="font-mono">{event.eventCode}</span>).
            This removes the event from listings. Existing booking history is kept.
          </span>
        ) : null
      }
      confirmLabel="Delete event"
      pendingLabel="Deleting…"
      variant="danger"
      pending={pending}
      confirmDisabled={!matches}
      error={error}
      onConfirm={() => void handleDelete()}
      onClose={onClose}
    >
      {event && (
        <div>
          <label htmlFor="delete-code-input" className="block text-sm font-medium text-ink-700">
            Type <span className="font-mono font-semibold">{event.eventCode}</span> to confirm
          </label>
          <input
            id="delete-code-input"
            type="text"
            disabled={pending}
            value={typedCode}
            onChange={(e) => setTypedCode(e.target.value.toUpperCase())}
            placeholder={event.eventCode}
            className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3.5 font-mono text-sm uppercase"
          />
        </div>
      )}
    </ConfirmDialog>
  );
}
