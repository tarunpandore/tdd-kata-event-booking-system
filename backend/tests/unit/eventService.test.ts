import { ConflictError, NotFoundError, ValidationError } from '../../src/errors/AppError';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from '../../src/modules/events/event.schema';
import { EventService } from '../../src/modules/events/event.service';
import type { EventRecord, EventRepository } from '../../src/modules/events/event.repository';

function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    eventCode: 'CONF-2026',
    name: 'Tech Conf',
    venue: 'Main Hall',
    category: 'conference',
    startsAt: new Date(Date.now() + 86_400_000),
    bookingOpensAt: null,
    ticketPrice: '499.00',
    totalSeats: 100,
    seatsAvailable: 100,
    ...overrides,
  };
}

function makeRepo(overrides: Partial<EventRepository> = {}): EventRepository {
  return {
    create: jest.fn(),
    listUpcoming: jest.fn(),
    searchUpcoming: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    addSeats: jest.fn(),
    ...overrides,
  };
}

describe('event schemas', () => {
  const futureIso = new Date(Date.now() + 86_400_000).toISOString();

  it('normalizes eventCode to uppercase and category to lowercase on create', () => {
    const parsed = createEventSchema.parse({
      eventCode: '  conf_2026-a ',
      name: '  Tech Conf  ',
      venue: '  Main Hall ',
      category: '  Conference ',
      startsAt: futureIso,
      ticketPrice: '499.50',
      seatsAvailable: 50,
    });

    expect(parsed.eventCode).toBe('CONF_2026-A');
    expect(parsed.category).toBe('conference');
    expect(parsed.name).toBe('Tech Conf');
    expect(parsed.venue).toBe('Main Hall');
    expect(parsed.ticketPrice).toBe('499.50');
    expect(parsed.seatsAvailable).toBe(50);
  });

  it('rejects invalid eventCode, missing timezone offset, negative/float seats, and bad money format', () => {
    expect(() =>
      createEventSchema.parse({
        eventCode: 'ab',
        name: 'A',
        venue: 'V',
        category: 'c',
        startsAt: futureIso,
        ticketPrice: '100',
        seatsAvailable: 10,
      }),
    ).toThrow();

    expect(() =>
      createEventSchema.parse({
        eventCode: 'ABC-123',
        name: 'A',
        venue: 'V',
        category: 'c',
        startsAt: '2026-12-20T10:00:00',
        ticketPrice: '100',
        seatsAvailable: 10,
      }),
    ).toThrow();

    expect(() =>
      createEventSchema.parse({
        eventCode: 'ABC-123',
        name: 'A',
        venue: 'V',
        category: 'c',
        startsAt: futureIso,
        ticketPrice: '100.123',
        seatsAvailable: 10,
      }),
    ).toThrow();

    expect(() =>
      createEventSchema.parse({
        eventCode: 'ABC-123',
        name: 'A',
        venue: 'V',
        category: 'c',
        startsAt: futureIso,
        ticketPrice: '100',
        seatsAvailable: 0,
      }),
    ).toThrow();
  });

  it('rejects seatsAvailable or totalSeats on PUT update schema', () => {
    expect(() =>
      updateEventSchema.parse({
        eventCode: 'CONF-2026',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: futureIso,
        bookingOpensAt: null,
        ticketPrice: '499.00',
        seatsAvailable: 200,
      }),
    ).toThrow(/add-seats/i);

    expect(() =>
      updateEventSchema.parse({
        eventCode: 'CONF-2026',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: futureIso,
        bookingOpensAt: null,
        ticketPrice: '499.00',
        totalSeats: 200,
      }),
    ).toThrow(/add-seats/i);
  });

  it('validates search range bounds (from <= to and minPrice <= maxPrice)', () => {
    expect(() =>
      searchEventsQuerySchema.parse({
        from: '2026-12-20T10:00:00Z',
        to: '2026-12-19T10:00:00Z',
      }),
    ).toThrow(/from/i);

    expect(() =>
      searchEventsQuerySchema.parse({
        minPrice: '500.00',
        maxPrice: '100.00',
      }),
    ).toThrow(/minPrice/i);

    const ok = searchEventsQuerySchema.parse({
      q: ' rock ',
      category: ' Concert ',
      minPrice: '99.99',
      maxPrice: '100.00',
    });
    expect(ok.q).toBe('rock');
    expect(ok.category).toBe('concert');
  });

  it('validates bookingOpensAt on createEventSchema (omitted, null, past, future, >= startsAt, bad format)', () => {
    const laterIso = new Date(Date.now() + 172_800_000).toISOString();
    const pastIso = new Date(Date.now() - 86_400_000).toISOString();

    const omitted = createEventSchema.parse({
      eventCode: 'OPEN-1',
      name: 'Open Event',
      venue: 'Hall',
      category: 'concert',
      startsAt: laterIso,
      ticketPrice: '100.00',
      seatsAvailable: 10,
    });
    expect(omitted.bookingOpensAt ?? null).toBeNull();

    const explicitNull = createEventSchema.parse({
      eventCode: 'OPEN-2',
      name: 'Open Event',
      venue: 'Hall',
      category: 'concert',
      startsAt: laterIso,
      bookingOpensAt: null,
      ticketPrice: '100.00',
      seatsAvailable: 10,
    });
    expect(explicitNull.bookingOpensAt).toBeNull();

    const futureOpen = createEventSchema.parse({
      eventCode: 'SOON-1',
      name: 'Soon Event',
      venue: 'Hall',
      category: 'concert',
      startsAt: laterIso,
      bookingOpensAt: futureIso,
      ticketPrice: '100.00',
      seatsAvailable: 10,
    });
    expect(futureOpen.bookingOpensAt).toBeInstanceOf(Date);

    const pastOpen = createEventSchema.parse({
      eventCode: 'PAST-OPEN',
      name: 'Past Open',
      venue: 'Hall',
      category: 'concert',
      startsAt: laterIso,
      bookingOpensAt: pastIso,
      ticketPrice: '100.00',
      seatsAvailable: 10,
    });
    expect(pastOpen.bookingOpensAt).toBeInstanceOf(Date);

    // Equal to startsAt -> rejected
    expect(() =>
      createEventSchema.parse({
        eventCode: 'BAD-EQ',
        name: 'Bad',
        venue: 'Hall',
        category: 'concert',
        startsAt: futureIso,
        bookingOpensAt: futureIso,
        ticketPrice: '100.00',
        seatsAvailable: 10,
      }),
    ).toThrow();

    // After startsAt -> rejected
    expect(() =>
      createEventSchema.parse({
        eventCode: 'BAD-AFTER',
        name: 'Bad',
        venue: 'Hall',
        category: 'concert',
        startsAt: futureIso,
        bookingOpensAt: laterIso,
        ticketPrice: '100.00',
        seatsAvailable: 10,
      }),
    ).toThrow();

    // Timezone-less string -> rejected
    expect(() =>
      createEventSchema.parse({
        eventCode: 'BAD-TZ',
        name: 'Bad',
        venue: 'Hall',
        category: 'concert',
        startsAt: laterIso,
        bookingOpensAt: '2026-12-20T10:00:00',
        ticketPrice: '100.00',
        seatsAvailable: 10,
      }),
    ).toThrow();

    // Non-string -> rejected
    expect(() =>
      createEventSchema.parse({
        eventCode: 'BAD-TYPE',
        name: 'Bad',
        venue: 'Hall',
        category: 'concert',
        startsAt: laterIso,
        bookingOpensAt: 123456,
        ticketPrice: '100.00',
        seatsAvailable: 10,
      }),
    ).toThrow();
  });

  it('requires bookingOpensAt key (nullable) on updateEventSchema and rejects >= startsAt', () => {
    const laterIso = new Date(Date.now() + 172_800_000).toISOString();

    // Missing key -> rejected
    expect(() =>
      updateEventSchema.parse({
        eventCode: 'CONF-2026',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: laterIso,
        ticketPrice: '499.00',
      }),
    ).toThrow();

    // Null accepted
    const parsedNull = updateEventSchema.parse({
      eventCode: 'CONF-2026',
      name: 'Tech Conf',
      venue: 'Main Hall',
      category: 'conference',
      startsAt: laterIso,
      bookingOpensAt: null,
      ticketPrice: '499.00',
    });
    expect(parsedNull.bookingOpensAt).toBeNull();

    // >= startsAt rejected
    expect(() =>
      updateEventSchema.parse({
        eventCode: 'CONF-2026',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: futureIso,
        bookingOpensAt: laterIso,
        ticketPrice: '499.00',
      }),
    ).toThrow();
  });
});

describe('EventService', () => {
  it('rejects creating an event in the past with ValidationError', async () => {
    const repo = makeRepo();
    const service = new EventService(repo);

    await expect(
      service.createEvent({
        eventCode: 'PAST-1',
        name: 'Old Event',
        venue: 'Hall',
        category: 'concert',
        startsAt: new Date(Date.now() - 60_000),
        ticketPrice: '100.00',
        seatsAvailable: 10,
      }),
    ).rejects.toThrow(ValidationError);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('creates an event with totalSeats = seatsAvailable', async () => {
    const created = makeEvent();
    const repo = makeRepo({ create: jest.fn().mockResolvedValue(created) });
    const service = new EventService(repo);
    const future = new Date(Date.now() + 86_400_000);

    const res = await service.createEvent({
      eventCode: 'CONF-2026',
      name: 'Tech Conf',
      venue: 'Main Hall',
      category: 'conference',
      startsAt: future,
      ticketPrice: '499.00',
      seatsAvailable: 100,
    });

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        seatsAvailable: 100,
        totalSeats: 100,
        bookingOpensAt: null,
      }),
    );
    expect(res).toEqual(created);
  });

  it('rejects updating an event into the past with ValidationError', async () => {
    const repo = makeRepo();
    const service = new EventService(repo);

    await expect(
      service.updateEvent('11111111-1111-4111-8111-111111111111', {
        eventCode: 'CONF-2026',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: new Date(Date.now() - 10_000),
        bookingOpensAt: null,
        ticketPrice: '499.00',
      }),
    ).rejects.toThrow(ValidationError);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('propagates repository conflicts and not-found on update and delete', async () => {
    const repo = makeRepo({
      update: jest.fn().mockRejectedValue(new ConflictError('EVENT_CODE_EXISTS', 'Duplicate code')),
      softDelete: jest.fn().mockRejectedValue(new NotFoundError('Event not found')),
    });
    const service = new EventService(repo);

    await expect(
      service.updateEvent('11111111-1111-4111-8111-111111111111', {
        eventCode: 'DUP-1',
        name: 'Tech Conf',
        venue: 'Main Hall',
        category: 'conference',
        startsAt: new Date(Date.now() + 86_400_000),
        bookingOpensAt: null,
        ticketPrice: '499.00',
      }),
    ).rejects.toThrow(ConflictError);

    await expect(
      service.deleteEvent('11111111-1111-4111-8111-111111111111'),
    ).rejects.toThrow(NotFoundError);
  });

  it('validates addSeatsSchema bounds (1..100000) and delegates addSeats', async () => {
    expect(addSeatsSchema.parse({ seats: 50 })).toEqual({ seats: 50 });
    for (const bad of [0, -5, 1.5, 100_001, '10', undefined]) {
      expect(() => addSeatsSchema.parse({ seats: bad })).toThrow();
    }

    const updated = makeEvent({ totalSeats: 150, seatsAvailable: 150 });
    const repo = makeRepo({ addSeats: jest.fn().mockResolvedValue(updated) });
    const service = new EventService(repo);

    const res = await service.addSeats('11111111-1111-4111-8111-111111111111', 50);
    expect(repo.addSeats).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', 50);
    expect(res).toEqual(updated);
  });
});
