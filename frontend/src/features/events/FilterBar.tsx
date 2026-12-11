import { useState } from 'react';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import { LoadingButton } from '../../components/LoadingButton';
import { SUGGESTED_CATEGORIES } from '../../lib/categories';
import {
  EMPTY_FILTERS,
  hasActiveFilters,
  validateFilterRanges,
  type EventFilters,
} from '../../lib/filters';

interface FilterBarProps {
  filters: EventFilters;
  onChange: (next: EventFilters) => void;
  availableCategories: string[];
  isSearching?: boolean;
  disabled?: boolean;
}

export function FilterBar({
  filters,
  onChange,
  availableCategories,
  isSearching = false,
  disabled = false,
}: FilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState<EventFilters>(filters);

  const rangeErrors = validateFilterRanges(filters);
  const draftErrors = validateFilterRanges(draft);
  const todayStr = new Date().toISOString().slice(0, 10);

  const categories = Array.from(
    new Set([...SUGGESTED_CATEGORIES, ...availableCategories.map((c) => c.toLowerCase())]),
  );

  const activeFilterCount = [
    filters.venue,
    filters.category,
    filters.from,
    filters.to,
    filters.minPrice,
    filters.maxPrice,
  ].filter(Boolean).length;

  const chips: { key: keyof EventFilters; label: string }[] = [];
  if (filters.venue.trim()) chips.push({ key: 'venue', label: `Venue: ${filters.venue.trim()}` });
  if (filters.category) chips.push({ key: 'category', label: `Category: ${filters.category}` });
  if (filters.from) chips.push({ key: 'from', label: `From: ${filters.from}` });
  if (filters.to) chips.push({ key: 'to', label: `To: ${filters.to}` });
  if (filters.minPrice !== '') chips.push({ key: 'minPrice', label: `Min ₹${filters.minPrice}` });
  if (filters.maxPrice !== '') chips.push({ key: 'maxPrice', label: `Max ₹${filters.maxPrice}` });

  const openMobileDrawer = () => {
    setDraft(filters);
    setDrawerOpen(true);
  };

  return (
    <div className="space-y-3">
      {/* Search row */}
      <div className="flex gap-2.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-500"
            aria-hidden="true"
          />
          <input
            type="search"
            disabled={disabled}
            value={filters.q}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
            aria-label="Search events by name"
            placeholder="Search events by name…"
            className="min-h-[44px] w-full rounded-[12px] border border-line bg-card pr-10 pl-10 text-sm text-ink-900 placeholder:text-ink-300 disabled:bg-ink-100/60"
          />
          {isSearching && (
            <Loader2
              className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-brand-600"
              aria-hidden="true"
            />
          )}
          {!isSearching && filters.q && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, q: '' })}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-ink-500 hover:bg-ink-100 hover:text-ink-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={openMobileDrawer}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-line bg-card px-4 text-sm font-semibold text-ink-900 hover:bg-paper md:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-xs text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Desktop inline filters */}
      <div className="hidden flex-wrap items-end gap-3 rounded-[16px] border border-line bg-card p-4 md:flex">
        <div className="min-w-[160px] flex-1">
          <label htmlFor="filter-venue" className="block text-xs font-semibold text-ink-500">
            Venue
          </label>
          <input
            id="filter-venue"
            type="text"
            disabled={disabled}
            value={filters.venue}
            onChange={(e) => onChange({ ...filters, venue: e.target.value })}
            placeholder="Any venue"
            className="mt-1 min-h-[40px] w-full rounded-[10px] border border-line bg-paper px-3 text-sm text-ink-900 placeholder:text-ink-300"
          />
        </div>

        <div>
          <label htmlFor="filter-from" className="block text-xs font-semibold text-ink-500">
            From date
          </label>
          <input
            id="filter-from"
            type="date"
            min={todayStr}
            disabled={disabled}
            value={filters.from}
            onChange={(e) => onChange({ ...filters, from: e.target.value })}
            className="mt-1 min-h-[40px] rounded-[10px] border border-line bg-paper px-3 text-sm text-ink-900"
          />
        </div>

        <div>
          <label htmlFor="filter-to" className="block text-xs font-semibold text-ink-500">
            To date
          </label>
          <input
            id="filter-to"
            type="date"
            min={filters.from || todayStr}
            disabled={disabled}
            value={filters.to}
            onChange={(e) => onChange({ ...filters, to: e.target.value })}
            className="mt-1 min-h-[40px] rounded-[10px] border border-line bg-paper px-3 text-sm text-ink-900"
          />
        </div>

        <div className="w-28">
          <label htmlFor="filter-min-price" className="block text-xs font-semibold text-ink-500">
            Min ₹
          </label>
          <input
            id="filter-min-price"
            type="number"
            min={0}
            step="1"
            disabled={disabled}
            value={filters.minPrice}
            onChange={(e) => onChange({ ...filters, minPrice: e.target.value })}
            placeholder="0"
            className="mt-1 min-h-[40px] w-full rounded-[10px] border border-line bg-paper px-3 text-sm text-ink-900 tabular-nums"
          />
        </div>

        <div className="w-28">
          <label htmlFor="filter-max-price" className="block text-xs font-semibold text-ink-500">
            Max ₹
          </label>
          <input
            id="filter-max-price"
            type="number"
            min={0}
            step="1"
            disabled={disabled}
            value={filters.maxPrice}
            onChange={(e) => onChange({ ...filters, maxPrice: e.target.value })}
            placeholder="Any"
            className="mt-1 min-h-[40px] w-full rounded-[10px] border border-line bg-paper px-3 text-sm text-ink-900 tabular-nums"
          />
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-ink-500">Category:</span>
          {categories.map((cat) => {
            const active = filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ ...filters, category: active ? '' : cat })}
                className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold capitalize transition-colors ${
                  active
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-line bg-paper text-ink-700 hover:bg-ink-100/60'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {(rangeErrors.dateRange || rangeErrors.priceRange) && (
          <p role="alert" className="w-full text-xs font-medium text-danger-600">
            {rangeErrors.dateRange ?? rangeErrors.priceRange}
          </p>
        )}
      </div>

      {/* Active filter chips */}
      {hasActiveFilters(filters) && chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => onChange({ ...filters, [chip.key]: '' })}
              className="inline-flex items-center gap-1.5 rounded-full border border-brand-600/25 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-600/15"
            >
              <span>{chip.label}</span>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="px-2 py-1 text-xs font-semibold text-ink-500 underline hover:text-ink-900"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Mobile bottom-sheet filter drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-ink-900/50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter events"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full overflow-y-auto rounded-t-[24px] bg-card p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink-900">Filters</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close filters"
                className="rounded-lg p-1.5 text-ink-500 hover:bg-ink-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="m-venue" className="block text-xs font-semibold text-ink-500">
                  Venue
                </label>
                <input
                  id="m-venue"
                  type="text"
                  value={draft.venue}
                  onChange={(e) => setDraft({ ...draft, venue: e.target.value })}
                  placeholder="Any venue"
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3 text-sm"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-ink-500">Category</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = draft.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDraft({ ...draft, category: active ? '' : cat })}
                        className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold capitalize ${
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-line bg-paper text-ink-700'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-from" className="block text-xs font-semibold text-ink-500">
                    From date
                  </label>
                  <input
                    id="m-from"
                    type="date"
                    min={todayStr}
                    value={draft.from}
                    onChange={(e) => setDraft({ ...draft, from: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="m-to" className="block text-xs font-semibold text-ink-500">
                    To date
                  </label>
                  <input
                    id="m-to"
                    type="date"
                    min={draft.from || todayStr}
                    value={draft.to}
                    onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-min" className="block text-xs font-semibold text-ink-500">
                    Min price (₹)
                  </label>
                  <input
                    id="m-min"
                    type="number"
                    min={0}
                    value={draft.minPrice}
                    onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="m-max" className="block text-xs font-semibold text-ink-500">
                    Max price (₹)
                  </label>
                  <input
                    id="m-max"
                    type="number"
                    min={0}
                    value={draft.maxPrice}
                    onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-line bg-paper px-3 text-sm"
                  />
                </div>
              </div>

              {(draftErrors.dateRange || draftErrors.priceRange) && (
                <p role="alert" className="text-xs font-medium text-danger-600">
                  {draftErrors.dateRange ?? draftErrors.priceRange}
                </p>
              )}
            </div>

            <div className="mt-6 flex gap-3">
              <LoadingButton
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setDraft(EMPTY_FILTERS);
                  onChange(EMPTY_FILTERS);
                  setDrawerOpen(false);
                }}
              >
                Reset
              </LoadingButton>
              <LoadingButton
                variant="primary"
                className="flex-1"
                disabled={Boolean(draftErrors.dateRange || draftErrors.priceRange)}
                onClick={() => {
                  onChange(draft);
                  setDrawerOpen(false);
                }}
              >
                Apply filters
              </LoadingButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
