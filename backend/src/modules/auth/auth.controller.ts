import type { CookieOptions, NextFunction, Request, Response } from 'express';
import type { AppConfig } from '../../config/env';
import { UnauthenticatedError } from '../../errors/AppError';
import type { LoginInput, RegisterInput } from './auth.schema';
import type { AuthService } from './auth.service';

function parseDurationMs(expr: string): number {
  const match = /^(\d+)([smhd])$/i.exec(expr.trim());
  if (!match) {
    const num = Number(expr);
    return Number.isFinite(num) && num > 0 ? num * 1000 : 4 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2]!.toLowerCase(); // regex capture group 2 is guaranteed present on match
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * (multipliers[unit] ?? 3_600_000);
}

function buildCookieOptions(config: AppConfig, includeMaxAge: boolean): CookieOptions {
  const sameSiteMap: Record<AppConfig['cookieSameSite'], CookieOptions['sameSite']> = {
    Strict: 'strict',
    Lax: 'lax',
    None: 'none',
  };

  const opts: CookieOptions = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: sameSiteMap[config.cookieSameSite],
    path: '/api',
  };

  if (includeMaxAge) {
    opts.maxAge = parseDurationMs(config.jwtExpiresIn);
  }
  return opts;
}

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: AppConfig,
  ) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.authService.register(req.body as RegisterInput);
      res.status(201).json(user);
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.login(req.body as LoginInput);
      res.cookie(this.config.cookieName, result.token, buildCookieOptions(this.config, true));
      res.status(200).json({
        user: result.user,
        csrfToken: result.csrfToken,
        token: result.token,
      });
    } catch (err) {
      next(err);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user || !req.auth) {
        throw new UnauthenticatedError();
      }
      const result = await this.authService.me(req.user.id, req.auth.jti);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  /**
   * Stateless logout (E-5.4): clears the HttpOnly session cookie with matching
   * attributes (Max-Age=0) and returns 204. Cookie-authenticated calls are
   * CSRF-protected; Bearer-authenticated calls are exempt and must discard the
   * token client-side. No server-side JWT revocation is performed in v1.
   */
  logout = (_req: Request, res: Response): void => {
    res.clearCookie(this.config.cookieName, buildCookieOptions(this.config, false));
    res.status(204).send();
  };
}
