import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthenticatedError } from '../errors/AppError';
import type { UserRole } from '../types/express';

export interface AuthenticateDeps {
  jwtSecret: string;
  cookieName: string;
  findUserById: (id: string) => Promise<{ id: string; role: UserRole } | null>;
}

/**
 * Verifies the JWT from Authorization: Bearer or the HttpOnly cookie, then
 * loads the user by id so role/deletion changes take effect immediately.
 */
export function authenticate(deps: AuthenticateDeps) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    let token: string | undefined;
    let transport: 'bearer' | 'cookie' | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice('Bearer '.length).trim();
      transport = 'bearer';
    } else if (req.cookies && typeof req.cookies[deps.cookieName] === 'string') {
      token = req.cookies[deps.cookieName];
      transport = 'cookie';
    }

    if (!token || !transport) {
      next(new UnauthenticatedError());
      return;
    }

    let payload: jwt.JwtPayload;
    try {
      const decoded = jwt.verify(token, deps.jwtSecret, { algorithms: ['HS256'] });
      if (typeof decoded === 'string') {
        next(new UnauthenticatedError());
        return;
      }
      payload = decoded;
    } catch {
      next(new UnauthenticatedError());
      return;
    }

    if (typeof payload.sub !== 'string' || typeof payload.jti !== 'string') {
      next(new UnauthenticatedError());
      return;
    }

    try {
      const user = await deps.findUserById(payload.sub);
      if (!user) {
        next(new UnauthenticatedError());
        return;
      }

      req.user = { id: user.id, role: user.role };
      req.auth = { transport, jti: payload.jti };
      next();
    } catch (err) {
      next(err);
    }
  };
}
