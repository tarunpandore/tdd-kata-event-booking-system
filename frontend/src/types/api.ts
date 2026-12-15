export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  bookingOpensAt?: string | null;
  ticketPrice: string;
  totalSeats: number;
  seatsAvailable: number;
}

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingItem {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingWithEvent extends BookingItem {
  event: {
    eventCode: string;
    name: string;
    venue: string;
    startsAt: string;
    deleted: boolean;
  };
}

export interface ApiErrorDetail {
  path?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[] | { bookingOpensAt?: string };
  };
}
