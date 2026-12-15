import type { ApiErrorEnvelope } from '../types/api';
import { formatEventDateTime } from './datetime';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorEnvelope['error']['details'];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorEnvelope['error']['details'],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class NetworkError extends Error {
  constructor(message = 'Check your connection and try again.') {
    super(message);
    this.name = 'NetworkError';
  }
}

const STATIC_ERROR_COPY: Record<string, string> = {
  VALIDATION_ERROR: 'Please check the highlighted fields.',
  SEAT_LIMIT_EXCEEDED: 'That would exceed the maximum capacity of 1,00,00,000 tickets.',
  UNAUTHENTICATED: 'Your session has ended. Please sign in again.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  FORBIDDEN: "You don't have permission to do that.",
  CSRF_INVALID: "We couldn't verify your session. Please sign in again.",
  ORIGIN_NOT_ALLOWED: "We couldn't verify your session. Please sign in again.",
  EMAIL_EXISTS: 'An account with this email already exists.',
  EVENT_CODE_EXISTS: 'That event code is already in use.',
  EVENT_STARTED: 'This event has already started.',
  SOLD_OUT: 'Sorry, this event just sold out.',
  ALREADY_CANCELLED: 'This booking was already cancelled.',
  CANCELLATION_CLOSED: "This event has already started, so the booking can't be cancelled.",
  EVENT_HAS_ACTIVE_BOOKINGS: "This event has confirmed bookings and can't be deleted.",
  IDEMPOTENCY_KEY_REUSED: 'Something went wrong. Please try again.',
  RATE_LIMITED: 'Too many attempts. Please wait a while and try again.',
  SERVICE_UNAVAILABLE: "We're busy right now. Please try again in a moment.",
};

export function getErrorCopy(
  err: unknown,
  context?: { available?: number; kind?: 'event' | 'booking' },
): string {
  if (err instanceof NetworkError) {
    return 'Check your connection and try again.';
  }
  if (!(err instanceof ApiClientError)) {
    return 'Something went wrong on our side.';
  }

  if (err.code === 'INVALID_TICKET_COUNT') {
    return context?.available !== undefined
      ? `Choose a whole number of tickets between 1 and ${context.available}.`
      : 'Choose a whole number of tickets of at least 1.';
  }
  if (err.code === 'INSUFFICIENT_SEATS') {
    return context?.available !== undefined
      ? `Only ${context.available} tickets are left. We've updated your selection.`
      : 'Not enough tickets are left for your selection.';
  }
  if (err.code === 'BOOKING_NOT_OPEN') {
    const opensAt =
      err.details && !Array.isArray(err.details) ? err.details.bookingOpensAt : undefined;
    return opensAt
      ? `Bookings for this event haven't opened yet. Opens ${formatEventDateTime(opensAt)}.`
      : "Bookings for this event haven't opened yet.";
  }
  if (err.code === 'NOT_FOUND') {
    return context?.kind === 'booking'
      ? "We couldn't find that booking."
      : 'This event is no longer available.';
  }

  return STATIC_ERROR_COPY[err.code] ?? (err.status >= 500 ? 'Something went wrong on our side.' : err.message);
}
