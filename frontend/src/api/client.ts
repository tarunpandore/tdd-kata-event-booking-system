import { ApiClientError, NetworkError } from '../lib/errors';
import type { ApiErrorEnvelope } from '../types/api';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

interface ApiAuthHooks {
  getCsrfToken: () => string | null;
  onUnauthorized: () => void;
}

let authHooks: ApiAuthHooks = {
  getCsrfToken: () => null,
  onUnauthorized: () => undefined,
};

export function configureApiAuth(hooks: ApiAuthHooks): void {
  authHooks = hooks;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  skipUnauthorizedCallback?: boolean;
  signal?: AbortSignal;
}

/**
 * Typed fetch wrapper that sends HttpOnly cookies (`credentials: 'include'`),
 * attaches in-memory `X-CSRF-Token` on unsafe methods, and normalizes errors.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers();

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (UNSAFE_METHODS.has(method)) {
    const csrfToken = authHooks.getCsrfToken();
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }
  if (options.idempotencyKey) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch {
    throw new NetworkError();
  }

  if (!response.ok) {
    let code = 'UNKNOWN_ERROR';
    let message = response.statusText || 'Request failed';
    let details: ApiErrorEnvelope['error']['details'];

    try {
      const data = (await response.json()) as Partial<ApiErrorEnvelope>;
      if (data.error) {
        code = data.error.code || code;
        message = data.error.message || message;
        details = data.error.details;
      }
    } catch {
      // Non-JSON error body (e.g. proxy 502)
    }

    if (response.status === 401 && !options.skipUnauthorizedCallback) {
      authHooks.onUnauthorized();
    }

    throw new ApiClientError(response.status, code, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
