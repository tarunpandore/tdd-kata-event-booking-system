export type AvailabilityState = 'available' | 'sold_out' | 'started';

export interface EventAvailability {
  state: AvailabilityState;
  fewLeft: boolean;
}

/**
 * Single pure availability function (AGENTS §9): derives button/card state
 * from `{ seatsAvailable, totalSeats, startsAt, now }`.
 */
export function getEventAvailability(input: {
  seatsAvailable: number;
  totalSeats: number;
  startsAt: string | Date;
  now?: Date;
}): EventAvailability {
  const nowMs = (input.now ?? new Date()).getTime();
  const startsMs =
    input.startsAt instanceof Date ? input.startsAt.getTime() : new Date(input.startsAt).getTime();

  if (startsMs <= nowMs) {
    return { state: 'started', fewLeft: false };
  }
  if (input.seatsAvailable <= 0) {
    return { state: 'sold_out', fewLeft: false };
  }

  const fewLeftThreshold = Math.max(1, Math.floor(input.totalSeats * 0.1));
  return {
    state: 'available',
    fewLeft: input.seatsAvailable <= fewLeftThreshold,
  };
}
