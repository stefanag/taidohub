import { PROGRESS_STATUSES } from '@repo/contracts/progress';

import { STATUS_GROUP, type CatalogueFilter } from './filter.js';

/**
 * The URL search param of each filter group, e.g.
 * `{ technique_type: 'type', sotai_category: 'sotai', status: 'status' }`.
 * Each group's choices go in it as comma-separated codes; the search text
 * goes in `q`.
 */
export type FilterParams = Readonly<Record<string, string>>;

/** A catalogue filter as URL search params. */
export type CatalogueFilterSearch = Record<string, string>;

/** The filter's params from a route's raw search, keeping only non-empty strings. */
export function parseFilterSearch(
  search: Record<string, unknown>,
  params: FilterParams,
): CatalogueFilterSearch {
  const out: CatalogueFilterSearch = {};
  for (const key of ['q', ...Object.values(params)]) {
    const v = search[key];
    if (typeof v === 'string' && v.length > 0) out[key] = v;
  }
  return out;
}

export function filterFromSearch(
  search: CatalogueFilterSearch,
  params: FilterParams,
): CatalogueFilter {
  const chosen: Record<string, string[]> = {};
  for (const [group, param] of Object.entries(params)) {
    let codes = (search[param] ?? '').split(',').filter(Boolean);
    if (group === STATUS_GROUP) {
      codes = codes.filter((s) => (PROGRESS_STATUSES as readonly string[]).includes(s));
    }
    if (codes.length > 0) chosen[group] = codes;
  }
  return { q: search.q ?? '', chosen };
}

/** The filter as search params; empty groups are left out. */
export function searchFromFilter(
  filter: CatalogueFilter,
  params: FilterParams,
): CatalogueFilterSearch {
  const out: CatalogueFilterSearch = {};
  if (filter.q.length > 0) out.q = filter.q;
  for (const [group, param] of Object.entries(params)) {
    const codes = filter.chosen[group] ?? [];
    if (codes.length > 0) out[param] = codes.join(',');
  }
  return out;
}
