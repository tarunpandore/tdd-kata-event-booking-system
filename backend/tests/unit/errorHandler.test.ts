import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  ConflictError,
  CsrfInvalidError,
  ForbiddenError,
  InvalidCredentialsError,
  NotFoundError,
  OriginNotAllowedError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from '../../src/errors/AppError';
import { errorHandler } from '../../src/errors/errorHandler';

function mockResponse() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

describe('errorHandler', () => {
  const req = {} as Request;
  const next = jest.fn() as NextFunction;

  it('maps AppError subclasses to SPEC Part D error shape', () => {
    const cases = [
      { err: new ValidationError('Invalid input', { field: 'email' }), status: 400, code: 'VALIDATION_ERROR' },
      { err: new UnauthenticatedError(), status: 401, code: 'UNAUTHENTICATED' },
      { err: new InvalidCredentialsError(), status: 401, code: 'INVALID_CREDENTIALS' },
      { err: new ForbiddenError(), status: 403, code: 'FORBIDDEN' },
      { err: new OriginNotAllowedError(), status: 403, code: 'ORIGIN_NOT_ALLOWED' },
      { err: new CsrfInvalidError(), status: 403, code: 'CSRF_INVALID' },
      { err: new NotFoundError('Booking not found'), status: 404, code: 'NOT_FOUND' },
      { err: new ConflictError('EMAIL_EXISTS', 'Email already registered'), status: 409, code: 'EMAIL_EXISTS' },
      { err: new RateLimitedError(), status: 429, code: 'RATE_LIMITED' },
    ];

    for (const c of cases) {
      const res = mockResponse();
      errorHandler(c.err, req, res, next);
      expect(res.status).toHaveBeenCalledWith(c.status);
      expect(res.json).toHaveBeenCalledWith({
        error: expect.objectContaining({
          code: c.code,
          message: c.err.message,
        }),
      });
    }
  });

  it('maps ZodError to 400 VALIDATION_ERROR with details', () => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse({ email: 'bad' });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const res = mockResponse();
    errorHandler(parsed.error, req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: expect.objectContaining({
        code: 'VALIDATION_ERROR',
        details: expect.any(Array),
      }),
    });
  });

  it('maps unknown errors to 500 INTERNAL_ERROR without leaking details', () => {
    const res = mockResponse();
    errorHandler(new Error('secret db connection string'), req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    });
  });
});
