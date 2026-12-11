import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { CsrfInvalidError } from '../errors/AppError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Derives a session-bound CSRF token from the server secret and JWT ID (jti).
 */
export function computeCsrfToken(jwtSecret: string, jti: string): string {
  return crypto.createHmac('sha256', jwtSecret).update(`csrf:${jti}`).digest('base64url');
}

/**
 * Enforces X-CSRF-Token on unsafe requests authenticated via HttpOnly cookie.
 * Bearer-authenticated requests are exempt.
 */
export function csrf(jwtSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    if (req.auth?.transport !== 'cookie') {
      next();
      return;
    }

    const headerValue = req.headers['x-csrf-token'];
    const provided = typeof headerValue === 'string' ? headerValue : '';
    const expected = computeCsrfToken(jwtSecret, req.auth.jti);

    const providedBuf = Buffer.from(provided, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      next(new CsrfInvalidError());
      return;
    }

    next();
  };
}
