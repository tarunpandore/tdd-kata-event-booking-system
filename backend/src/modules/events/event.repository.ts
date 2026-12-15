import type { SearchEventsQuery, UpdateEventInput } from './event.schema';

export interface EventRecord {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  bookingOpensAt: Date | null;
  ticketPrice: string;
  totalSeats: number;
  seatsAvailable: number;
}

export interface CreateEventRepoInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  bookingOpensAt?: Date | null;
  ticketPrice: string;
  totalSeats: number;
  seatsAvailable: number;
}

export interface EventRepository {
  create(input: CreateEventRepoInput): Promise<EventRecord>;
  listUpcoming(): Promise<EventRecord[]>;
  searchUpcoming(query: SearchEventsQuery): Promise<EventRecord[]>;
  update(id: string, input: UpdateEventInput): Promise<EventRecord>;
  softDelete(id: string): Promise<void>;
  addSeats(id: string, seats: number): Promise<EventRecord>;
}
