import { AlertTriangle, CheckCircle2, Clock, Trash2, XCircle } from 'lucide-react';

export type StatusKind =
  | 'confirmed'
  | 'cancelled'
  | 'sold_out'
  | 'started'
  | 'few_left'
  | 'not_open'
  | 'event_removed'
  | 'past_event';

const CONFIG: Record<
  StatusKind,
  { label: string; classes: string; Icon: typeof CheckCircle2 }
> = {
  confirmed: {
    label: 'Confirmed',
    classes: 'border-success-600/25 bg-success-600/10 text-success-600',
    Icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'border-ink-300 bg-ink-100 text-ink-500',
    Icon: XCircle,
  },
  sold_out: {
    label: 'Sold out',
    classes: 'border-danger-600/25 bg-danger-600/10 text-danger-600',
    Icon: XCircle,
  },
  started: {
    label: 'Event started',
    classes: 'border-ink-300 bg-ink-100 text-ink-500',
    Icon: Clock,
  },
  few_left: {
    label: 'Few left',
    classes: 'border-warning-600/30 bg-warning-600/10 text-warning-600',
    Icon: AlertTriangle,
  },
  not_open: {
    label: 'Coming soon',
    classes: 'border-brand-600/25 bg-brand-50 text-brand-600',
    Icon: Clock,
  },
  event_removed: {
    label: 'Event removed',
    classes: 'border-danger-600/25 bg-danger-600/5 text-danger-600',
    Icon: Trash2,
  },
  past_event: {
    label: 'Past event',
    classes: 'border-ink-300 bg-ink-100 text-ink-500',
    Icon: Clock,
  },
};

export function StatusBadge({ kind }: { kind: StatusKind }) {
  const { label, classes, Icon } = CONFIG[kind];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
