import { filtersToSearchParams, hasActiveFilters, type EventFilters } from '../lib/filters';
import type { BookingItem, BookingWithEvent, EventItem, User } from '../types/api';
import { apiRequest } from './client';

export interface SessionResponse {
  user: User;
  csrfToken: string;
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  bookingOpensAt?: string | null;
  ticketPrice: string;
  seatsAvailable: number;
}

export interface UpdateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  bookingOpensAt: string | null;
  ticketPrice: string;
}

export const authApi = {
  register: (payload: { name: string; email: string; password: string }) =>
    apiRequest<User>('/auth/register', { method: 'POST', body: payload }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<SessionResponse>('/auth/login', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true,
    }),

  me: () =>
    apiRequest<SessionResponse>('/auth/me', {
      method: 'GET',
      skipUnauthorizedCallback: true,
    }),

  logout: () =>
    apiRequest<void>('/auth/logout', {
      method: 'POST',
      skipUnauthorizedCallback: true,
    }),
};

export const eventsApi = {
  list: (filters?: EventFilters) => {
    if (filters && hasActiveFilters(filters)) {
      const qs = filtersToSearchParams(filters).toString();
      return apiRequest<EventItem[]>(`/events/search?${qs}`);
    }
    return apiRequest<EventItem[]>('/events');
  },

  create: (payload: CreateEventPayload) =>
    apiRequest<EventItem>('/events', { method: 'POST', body: payload }),

  update: (id: string, payload: UpdateEventPayload) =>
    apiRequest<EventItem>(`/events/${id}`, { method: 'PUT', body: payload }),

  remove: (id: string) => apiRequest<void>(`/events/${id}`, { method: 'DELETE' }),

  addSeats: (id: string, seats: number) =>
    apiRequest<EventItem>(`/events/${id}/add-seats`, { method: 'POST', body: { seats } }),

  book: (id: string, tickets: number, idempotencyKey: string) =>
    apiRequest<BookingItem>(`/events/${id}/book`, {
      method: 'POST',
      body: { tickets },
      idempotencyKey,
    }),
};

export const bookingsApi = {
  listMine: () => apiRequest<BookingWithEvent[]>('/bookings/me'),

  cancel: (id: string) => apiRequest<BookingItem>(`/bookings/${id}/cancel`, { method: 'POST' }),
};
