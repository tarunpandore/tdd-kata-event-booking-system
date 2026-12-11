import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/requireRole';
import { validateBody, validateUuidParam } from '../../middleware/validate';
import type { EventController } from './event.controller';
import { createEventSchema, updateEventSchema } from './event.schema';

export interface EventRouterDeps {
  controller: EventController;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createEventRouter(deps: EventRouterDeps): Router {
  const router = Router();
  const adminOnly = requireRole('admin');
  const validId = validateUuidParam('id');

  router.use(deps.authenticate);

  // /search must be registered before /:id
  router.get('/search', deps.controller.search);
  router.get('/', deps.controller.list);

  router.post('/', deps.csrf, adminOnly, validateBody(createEventSchema), deps.controller.create);
  router.put('/:id', validId, deps.csrf, adminOnly, validateBody(updateEventSchema), deps.controller.update);
  router.delete('/:id', validId, deps.csrf, adminOnly, deps.controller.remove);
  router.post('/:id/add-seats', validId, deps.csrf, adminOnly, deps.controller.addSeats);

  return router;
}
