import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env';
import { errorHandler } from './errors/errorHandler';
import { authenticate } from './middleware/authenticate';
import { csrf } from './middleware/csrf';
import { originGuard } from './middleware/originGuard';
import { validateUuidParam } from './middleware/validate';
import { AuthController } from './modules/auth/auth.controller';
import type { UserRepository } from './modules/auth/auth.repository';
import { createAuthRouter } from './modules/auth/auth.routes';
import { AuthService } from './modules/auth/auth.service';
import { BookingController } from './modules/bookings/booking.controller';
import type { BookingRepository } from './modules/bookings/booking.repository';
import { createBookingRouter } from './modules/bookings/booking.routes';
import { BookingService } from './modules/bookings/booking.service';
import { EventController } from './modules/events/event.controller';
import type { EventRepository } from './modules/events/event.repository';
import { createEventRouter } from './modules/events/event.routes';
import { EventService } from './modules/events/event.service';

export interface AppDeps {
  userRepo: UserRepository;
  eventRepo?: EventRepository;
  bookingRepo?: BookingRepository;
}

/**
 * Builds and configures the Express application without binding a port.
 */
export function createApp(config: AppConfig, deps: AppDeps): Express {
  const app = express();
  const allowedOrigins = new Set(config.corsOrigins);

  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  const authService = new AuthService(deps.userRepo, {
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });
  const authController = new AuthController(authService, config);

  const authMw = authenticate({
    jwtSecret: config.jwtSecret,
    cookieName: config.cookieName,
    findUserById: async (id) => {
      const user = await deps.userRepo.findById(id);
      return user ? { id: user.id, role: user.role } : null;
    },
  });
  const csrfMw = csrf(config.jwtSecret);

  app.use('/api', originGuard(config.corsOrigins));
  app.use(
    '/api/auth',
    createAuthRouter({
      controller: authController,
      config,
      authenticate: authMw,
      csrf: csrfMw,
    }),
  );

  if (deps.eventRepo) {
    const eventService = new EventService(deps.eventRepo);
    const eventController = new EventController(eventService);
    app.use(
      '/api/events',
      createEventRouter({
        controller: eventController,
        authenticate: authMw,
        csrf: csrfMw,
      }),
    );
  }

  if (deps.bookingRepo) {
    const bookingService = new BookingService(deps.bookingRepo);
    const bookingController = new BookingController(bookingService);
    app.post(
      '/api/events/:id/book',
      authMw,
      validateUuidParam('id'),
      csrfMw,
      bookingController.book,
    );
    app.use(
      '/api/bookings',
      createBookingRouter({
        controller: bookingController,
        authenticate: authMw,
        csrf: csrfMw,
      }),
    );
  }

  app.use(errorHandler);

  return app;
}
