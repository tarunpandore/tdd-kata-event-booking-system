import { Drama, Mic, Music, Ticket, Trophy } from 'lucide-react';
import { getCategoryMeta } from '../lib/categories';

export function CategoryTag({ category }: { category: string }) {
  const meta = getCategoryMeta(category);

  const Icon =
    meta.key === 'concert'
      ? Music
      : meta.key === 'conference'
        ? Mic
        : meta.key === 'sports'
          ? Trophy
          : meta.key === 'theatre'
            ? Drama
            : Ticket;

  return (
    <span
      title={meta.label}
      className="inline-flex max-w-[160px] items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink-700"
    >
      <Icon
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: meta.colorHex }}
        aria-hidden="true"
      />
      <span className="truncate">{meta.label}</span>
    </span>
  );
}
