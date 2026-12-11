import { formatCount } from '../lib/money';

interface AvailabilityMeterProps {
  seatsAvailable: number;
  totalSeats: number;
  fewLeft?: boolean;
}

export function AvailabilityMeter({
  seatsAvailable,
  totalSeats,
  fewLeft = false,
}: AvailabilityMeterProps) {
  const ratio = totalSeats > 0 ? Math.min(100, Math.max(0, (seatsAvailable / totalSeats) * 100)) : 0;
  const isSoldOut = seatsAvailable <= 0;

  const barColor = isSoldOut
    ? 'bg-ink-300'
    : fewLeft
      ? 'bg-warning-600'
      : 'bg-brand-600';

  return (
    <div className="space-y-1.5">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={totalSeats}
        aria-valuenow={seatsAvailable}
        aria-label={`${seatsAvailable} of ${totalSeats} tickets left`}
        className="h-2 w-full overflow-hidden rounded-full bg-ink-100"
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${barColor}`}
          style={{ width: `${isSoldOut ? 0 : Math.max(4, ratio)}%` }}
        />
      </div>
      <p className="text-xs font-medium text-ink-500 tabular-nums">
        {isSoldOut ? (
          <span className="text-danger-600 font-semibold">0 of {formatCount(totalSeats)} tickets left</span>
        ) : (
          <>
            <span className={fewLeft ? 'font-semibold text-warning-600' : 'font-semibold text-ink-700'}>
              {formatCount(seatsAvailable)}
            </span>{' '}
            of {formatCount(totalSeats)} tickets left
          </>
        )}
      </p>
    </div>
  );
}
