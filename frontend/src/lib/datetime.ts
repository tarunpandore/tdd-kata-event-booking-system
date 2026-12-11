export interface PosterDateParts {
  day: string;
  month: string;
  weekday: string;
}

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function getPosterDateParts(value: string | Date): PosterDateParts {
  const date = toDate(value);
  return {
    day: new Intl.DateTimeFormat('en-IN', { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date).toUpperCase(),
    weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date).toUpperCase(),
  };
}

export function formatEventDateTime(value: string | Date): string {
  const date = toDate(value);
  const datePart = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
  const timePart = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).format(date);
  return `${datePart} · ${timePart}`;
}

export function formatShortDate(value: string | Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(toDate(value));
}

export function dateInputToRangeIso(dateStr: string, boundary: 'start' | 'end'): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const local =
    boundary === 'start'
      ? new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0)
      : new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 999);
  return local.toISOString();
}

export function toLocalDateInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toLocalTimeInputValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function combineLocalDateAndTimeToIso(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0, 0, 0).toISOString();
}
