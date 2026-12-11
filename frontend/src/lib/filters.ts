import { dateInputToRangeIso } from './datetime';
import { parseToPaise } from './money';

export interface EventFilters {
  q: string;
  venue: string;
  category: string;
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

export const EMPTY_FILTERS: EventFilters = {
  q: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

export interface FilterRangeErrors {
  dateRange?: string;
  priceRange?: string;
}

export function validateFilterRanges(filters: EventFilters): FilterRangeErrors {
  const errors: FilterRangeErrors = {};
  if (filters.from && filters.to && filters.from > filters.to) {
    errors.dateRange = 'Start date must not be after end date.';
  }
  if (filters.minPrice !== '' && filters.maxPrice !== '') {
    if (parseToPaise(filters.minPrice) > parseToPaise(filters.maxPrice)) {
      errors.priceRange = 'Min price must not exceed max price.';
    }
  }
  return errors;
}

export function hasActiveFilters(filters: EventFilters): boolean {
  return Boolean(
    filters.q.trim() ||
      filters.venue.trim() ||
      filters.category.trim() ||
      filters.from ||
      filters.to ||
      filters.minPrice !== '' ||
      filters.maxPrice !== '',
  );
}

export function filtersToSearchParams(filters: EventFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.venue.trim()) params.set('venue', filters.venue.trim());
  if (filters.category.trim()) params.set('category', filters.category.trim().toLowerCase());
  if (filters.from) params.set('from', dateInputToRangeIso(filters.from, 'start'));
  if (filters.to) params.set('to', dateInputToRangeIso(filters.to, 'end'));
  if (filters.minPrice !== '') params.set('minPrice', filters.minPrice.trim());
  if (filters.maxPrice !== '') params.set('maxPrice', filters.maxPrice.trim());
  return params;
}
