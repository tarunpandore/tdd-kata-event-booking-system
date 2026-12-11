import { Router, type RequestHandler } from 'express';
import { validateUuidParam } from '../../middleware/validate';
import type { BookingController } from './booking.controller';

export interface BookingRouterDeps {
  controller: BookingController;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createBookingRouter(deps: BookingRouterDeps): Router {
  const router = Router();
  router.use(deps.authenticate);
  router.get('/me', deps.controller.listMine);
  router.post('/:id/cancel', validateUuidParam('id'), deps.csrf, deps.controller.cancel);
  return router;
}
