import type { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { RateLimitedError } from '../errors/AppError';

export interface RateLimitOptions {
  enabled: boolean;
  windowMs: number;
  max: number;
}

/**
 * Creates an IP rate limiter configured from env, returning 429 RATE_LIMITED.
 * When disabled via config, passes requests straight through.
 */
export function createRateLimiter(options: RateLimitOptions) {
  if (!options.enabled) {
    return (_req: Request, _res: Response, next: NextFunction): void => {
      next();
    };
  }

  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new RateLimitedError());
    },
  });
}
