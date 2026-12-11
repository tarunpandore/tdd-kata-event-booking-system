import { Router, type RequestHandler } from 'express';
import type { BookingController } from './booking.controller';

export interface BookingRouterDeps {
  controller: BookingController;
  authenticate: RequestHandler;
}

export function createBookingRouter(deps: BookingRouterDeps): Router {
  const router = Router();
  router.use(deps.authenticate);
  router.get('/me', deps.controller.listMine);
  return router;
}
