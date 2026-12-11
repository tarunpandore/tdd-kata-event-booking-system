import { describe, expect, it, vi, beforeEach } from 'vitest';
import { apiRequest, configureApiAuth } from '../api/client';
import { ApiClientError, NetworkError } from '../lib/errors';

describe('apiRequest', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends credentials: include and X-CSRF-Token on unsafe requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    configureApiAuth({ getCsrfToken: () => 'csrf-mem-token', onUnauthorized: vi.fn() });

    await apiRequest('/events/1/book', {
      method: 'POST',
      body: { tickets: 2 },
      idempotencyKey: 'idem-12345678',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    const headers = new Headers(init.headers);
    expect(headers.get('X-CSRF-Token')).toBe('csrf-mem-token');
    expect(headers.get('Idempotency-Key')).toBe('idem-12345678');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('triggers onUnauthorized on 401 unless skipUnauthorizedCallback is set', async () => {
    const onUnauthorized = vi.fn();
    configureApiAuth({ getCsrfToken: () => null, onUnauthorized });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHENTICATED', message: 'Expired' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    await expect(apiRequest('/events')).rejects.toThrow(ApiClientError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(
      apiRequest('/auth/me', { skipUnauthorizedCallback: true }),
    ).rejects.toThrow(ApiClientError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('throws NetworkError when fetch rejects', async () => {
    configureApiAuth({ getCsrfToken: () => null, onUnauthorized: vi.fn() });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/events')).rejects.toThrow(NetworkError);
  });
});
