const CURRENCY_CODE = import.meta.env.VITE_CURRENCY_CODE || 'INR';

/**
 * Parses a decimal money string into integer paise (minor units) without floats.
 */
export function parseToPaise(amount: string): number {
  const trimmed = amount.trim();
  if (!trimmed) return 0;
  const [whole = '0', frac = ''] = trimmed.split('.');
  const paise = frac.padEnd(2, '0').slice(0, 2);
  return Number(whole) * 100 + Number(paise);
}

/**
 * Formats integer paise back into a 2-decimal string.
 */
export function paiseToDecimalString(paise: number): string {
  const whole = Math.floor(paise / 100);
  const frac = Math.abs(paise % 100)
    .toString()
    .padStart(2, '0');
  return `${whole}.${frac}`;
}

/**
 * Computes an estimated total in integer minor units for display only.
 */
export function estimateTotal(unitPrice: string, tickets: number): string {
  const unitPaise = parseToPaise(unitPrice);
  return paiseToDecimalString(unitPaise * tickets);
}

/**
 * Formats a money string or number in INR using Intl.NumberFormat('en-IN'),
 * omitting `.00` for whole rupees and rendering `0` as "Free".
 */
export function formatInr(amount: string | number): string {
  const paise = typeof amount === 'number' ? Math.round(amount * 100) : parseToPaise(amount);
  if (paise === 0) {
    return 'Free';
  }
  const value = paise / 100;
  const hasCents = paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: CURRENCY_CODE,
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(value);
}

export function formatCount(count: number): string {
  return new Intl.NumberFormat('en-IN').format(count);
}
