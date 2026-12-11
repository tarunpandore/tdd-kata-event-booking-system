import type { NextFunction, Request, Response } from 'express';
import { OriginNotAllowedError } from '../errors/AppError';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Rejects unsafe requests carrying an Origin header not in the allow-list.
 * Non-browser clients omitting Origin are permitted (still gated by auth/CSRF).
 */
export function originGuard(allowedOrigins: string[]) {
  const allowed = new Set(allowedOrigins);

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!UNSAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin && !allowed.has(origin)) {
      next(new OriginNotAllowedError());
      return;
    }

    next();
  };
}
