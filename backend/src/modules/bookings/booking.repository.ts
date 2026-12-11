export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRecord {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
}

export interface BookingEventSummary {
  eventCode: string;
  name: string;
  venue: string;
  startsAt: Date;
  deleted: boolean;
}

export interface BookingWithEventRecord extends BookingRecord {
  event: BookingEventSummary;
}

export interface BookTicketsInput {
  userId: string;
  eventId: string;
  tickets: number;
  idempotencyKey?: string;
}

export interface BookTicketsResult {
  booking: BookingRecord;
  replayed: boolean;
}

export interface BookingRepository {
  book(input: BookTicketsInput): Promise<BookTicketsResult>;
  listByUser(userId: string): Promise<BookingWithEventRecord[]>;
  cancel(bookingId: string, userId: string): Promise<BookingRecord>;
}
