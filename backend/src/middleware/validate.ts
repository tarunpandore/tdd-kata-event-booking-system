import type { NextFunction, Request, Response } from 'express';
import { z, type ZodType } from 'zod';
import { NotFoundError } from '../errors/AppError';

const uuidSchema = z.string().uuid();

/**
 * Validates req.body against a Zod schema and replaces req.body with the parsed output.
 */
export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }
    req.body = parsed.data;
    next();
  };
}

/**
 * Validates a route parameter as a UUID; malformed IDs map to 404 NOT_FOUND per SPEC Part D.
 */
export function validateUuidParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const raw = req.params[paramName];
    if (!uuidSchema.safeParse(raw).success) {
      next(new NotFoundError('Resource not found'));
      return;
    }
    next();
  };
}
