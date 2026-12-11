import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthenticatedError } from '../errors/AppError';
import type { UserRole } from '../types/express';

/**
 * Restricts route access to users with the specified role.
 */
export function requireRole(role: UserRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthenticatedError());
      return;
    }
    if (req.user.role !== role) {
      next(new ForbiddenError());
      return;
    }
    next();
  };
}
