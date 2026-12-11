import { getCategoryMeta } from '../lib/categories';
import { getPosterDateParts } from '../lib/datetime';
import { formatInr } from '../lib/money';

interface PosterBandProps {
  startsAt: string | Date;
  category: string;
  ticketPrice?: string;
  compact?: boolean;
}

export function PosterBand({ startsAt, category, ticketPrice, compact = false }: PosterBandProps) {
  const { colorHex } = getCategoryMeta(category);
  const { day, month, weekday } = getPosterDateParts(startsAt);

  return (
    <div
      style={{ backgroundColor: colorHex }}
      className={`halftone-poster relative flex items-center justify-between overflow-hidden text-white ${
        compact ? 'px-4 py-3.5' : 'px-5 py-4'
      }`}
    >
      <div className="flex items-baseline gap-3">
        <span
          className={`font-display leading-none font-extrabold tracking-tight tabular-nums ${
            compact ? 'text-4xl' : 'text-[44px]'
          }`}
        >
          {day}
        </span>
        <div className="flex flex-col leading-tight">
          <span className="text-xs font-bold tracking-widest uppercase text-white/90">
            {month}
          </span>
          <span className="text-xs font-medium tracking-wider uppercase text-white/75">
            {weekday}
          </span>
        </div>
      </div>

      {ticketPrice !== undefined && (
        <span className="rounded-full bg-marigold-400 px-3 py-1 font-display text-sm font-bold text-ink-900 shadow-xs tabular-nums">
          {formatInr(ticketPrice)}
        </span>
      )}
    </div>
  );
}
