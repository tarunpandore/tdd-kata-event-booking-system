import { Router, type RequestHandler } from 'express';
import type { AppConfig } from '../../config/env';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import { AuthController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schema';

export interface AuthRouterDeps {
  controller: AuthController;
  config: AppConfig;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();

  const registerLimiter = createRateLimiter({
    enabled: deps.config.rateLimitEnabled,
    windowMs: deps.config.registerRateLimitWindowMs,
    max: deps.config.registerRateLimitMax,
  });

  const loginLimiter = createRateLimiter({
    enabled: deps.config.rateLimitEnabled,
    windowMs: deps.config.loginRateLimitWindowMs,
    max: deps.config.loginRateLimitMax,
  });

  router.post('/register', registerLimiter, validateBody(registerSchema), deps.controller.register);
  router.post('/login', loginLimiter, validateBody(loginSchema), deps.controller.login);
  router.get('/me', deps.authenticate, deps.controller.me);
  router.post('/logout', deps.authenticate, deps.csrf, deps.controller.logout);

  return router;
}
