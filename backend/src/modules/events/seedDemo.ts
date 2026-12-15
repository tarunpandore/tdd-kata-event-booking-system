import bcrypt from 'bcrypt';
import type { Pool } from 'pg';
import type { UserRepository } from '../auth/auth.repository';
import type { BookingService } from '../bookings/booking.service';

export interface SeedDemoDeps {
  env: Record<string, string | undefined>;
  pool: Pool;
  userRepo: UserRepository;
  bookingService: BookingService;
}

export interface SeedDemoResult {
  eventCodes: string[];
  demoUserEmail: string | null;
}

interface DemoEventSpec {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  opensOffsetMs: number | null;
  startsOffsetMs: number;
  ticketPrice: string;
  totalSeats: number;
  seedBookTickets?: number;
}

const MINUTE = 60_000;
const DAY = 86_400_000;

const DEMO_EVENTS: DemoEventSpec[] = [
  {
    eventCode: 'DEMO-SOON-3M',
    name: 'Midnight Synth Showcase',
    venue: 'Indiranagar Loft',
    category: 'concert',
    opensOffsetMs: 3 * MINUTE,
    startsOffsetMs: 8 * DAY,
    ticketPrice: '999.00',
    totalSeats: 250,
  },
  {
    eventCode: 'DEMO-SOON-2D',
    name: 'Distributed Systems Summit',
    venue: 'NIMHANS Convention Centre',
    category: 'conference',
    opensOffsetMs: 2 * DAY,
    startsOffsetMs: 12 * DAY,
    ticketPrice: '2499.00',
    totalSeats: 180,
  },
  {
    eventCode: 'DEMO-SOON-7D',
    name: 'Premier Badminton Night',
    venue: 'Koramangala Indoor Stadium',
    category: 'sports',
    opensOffsetMs: 7 * DAY,
    startsOffsetMs: 20 * DAY,
    ticketPrice: '750.00',
    totalSeats: 400,
  },
  {
    eventCode: 'DEMO-SOON-21D',
    name: 'The Glass Stage',
    venue: 'Ranga Shankara',
    category: 'theatre',
    opensOffsetMs: 21 * DAY,
    startsOffsetMs: 35 * DAY,
    ticketPrice: '450.00',
    totalSeats: 150,
  },
  {
    eventCode: 'DEMO-OPEN-NULL',
    name: 'Indie Acoustic Evening',
    venue: 'Humming Tree Courtyard',
    category: 'concert',
    opensOffsetMs: null,
    startsOffsetMs: 5 * DAY,
    ticketPrice: '699.00',
    totalSeats: 200,
  },
  {
    eventCode: 'DEMO-OPEN-PAST',
    name: 'Frontend Craft Workshop',
    venue: '91springboard Hub',
    category: 'conference',
    opensOffsetMs: -3 * DAY,
    startsOffsetMs: 9 * DAY,
    ticketPrice: '1499.00',
    totalSeats: 120,
  },
  {
    eventCode: 'DEMO-OPEN-FEW',
    name: 'City Five-a-Side Finals',
    venue: 'Turf Park Arena',
    category: 'sports',
    opensOffsetMs: -2 * DAY,
    startsOffsetMs: 6 * DAY,
    ticketPrice: '399.00',
    totalSeats: 30,
    seedBookTickets: 28,
  },
  {
    eventCode: 'DEMO-OPEN-SOLD',
    name: 'Monologues by Candlelight',
    venue: 'Jagriti Theatre',
    category: 'theatre',
    opensOffsetMs: -5 * DAY,
    startsOffsetMs: 4 * DAY,
    ticketPrice: '599.00',
    totalSeats: 12,
    seedBookTickets: 12,
  },
];

/**
 * Idempotently seeds DEMO-* events and optional demo bookings for manual testing.
 * Refuses to run when NODE_ENV is production or test, or without ALLOW_DEMO_SEED=true.
 */
export async function seedDemoEvents(
  deps: SeedDemoDeps,
  now: Date = new Date(),
): Promise<SeedDemoResult> {
  const nodeEnv = deps.env.NODE_ENV;
  if (nodeEnv === 'production' || nodeEnv === 'test') {
    throw new Error(`Refusing to run demo seed when NODE_ENV=${nodeEnv}`);
  }
  if (deps.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('ALLOW_DEMO_SEED=true is required to run demo seed');
  }

  const idByCode = new Map<string, string>();
  for (const spec of DEMO_EVENTS) {
    const startsAt = new Date(now.getTime() + spec.startsOffsetMs);
    const bookingOpensAt =
      spec.opensOffsetMs === null ? null : new Date(now.getTime() + spec.opensOffsetMs);

    const res = await deps.pool.query<{ id: string }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, booking_opens_at, ticket_price, total_seats, seats_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
       ON CONFLICT (event_code) DO UPDATE
       SET name = EXCLUDED.name,
           venue = EXCLUDED.venue,
           category = EXCLUDED.category,
           starts_at = EXCLUDED.starts_at,
           booking_opens_at = EXCLUDED.booking_opens_at,
           ticket_price = EXCLUDED.ticket_price,
           deleted_at = NULL,
           updated_at = now()
       RETURNING id`,
      [
        spec.eventCode,
        spec.name,
        spec.venue,
        spec.category,
        startsAt,
        bookingOpensAt,
        spec.ticketPrice,
        spec.totalSeats,
      ],
    );
    const row = res.rows[0];
    if (!row) throw new Error(`Failed to upsert demo event ${spec.eventCode}`);
    idByCode.set(spec.eventCode, row.id);
  }

  const demoEmail = deps.env.DEMO_USER_EMAIL?.trim().toLowerCase();
  const demoPassword = deps.env.DEMO_USER_PASSWORD;
  let seededEmail: string | null = null;

  if (demoEmail && demoPassword) {
    let user = await deps.userRepo.findByEmail(demoEmail);
    if (!user) {
      const passwordHash = await bcrypt.hash(demoPassword, 10);
      user = await deps.userRepo.create({
        name: 'Demo User',
        email: demoEmail,
        passwordHash,
        role: 'user',
      });
    }
    seededEmail = user.email;

    for (const spec of DEMO_EVENTS) {
      if (!spec.seedBookTickets) continue;
      const eventId = idByCode.get(spec.eventCode);
      if (!eventId) continue;
      await deps.bookingService.bookTickets({
        userId: user.id,
        eventId,
        tickets: spec.seedBookTickets,
        idempotencyKey: `demo-seed-${spec.eventCode}`,
      });
    }
  }

  return {
    eventCodes: DEMO_EVENTS.map((e) => e.eventCode),
    demoUserEmail: seededEmail,
  };
}
