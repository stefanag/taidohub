import * as React from 'react';

import { type CatalogueFilter } from '../lib/filter.js';
import {
  filterFromSearch,
  parseFilterSearch,
  searchFromFilter,
  type CatalogueFilterSearch,
  type FilterParams,
} from '../lib/search.js';

import {
  parseListView,
  readViewPreference,
  saveViewPreference,
  type ListView,
} from '@/shared/lib/catalogue';

export type CatalogueSearch = CatalogueFilterSearch & { view?: ListView };

/** A catalogue route's `validateSearch`: the filter's params and the view. */
export function validateCatalogueSearch(
  search: Record<string, unknown>,
  params: FilterParams,
): CatalogueSearch {
  const out: CatalogueSearch = parseFilterSearch(search, params);
  const view = parseListView(search.view);
  if (view !== undefined) out.view = view;
  return out;
}

export interface CatalogueUrlStateOptions {
  /** The route's validated search. */
  search: CatalogueSearch;
  /** Replaces the route's search with what `update` returns from the current one. */
  setSearch: (update: (prev: CatalogueSearch) => CatalogueSearch) => void;
  params: FilterParams;
  /** The page's key for the remembered view, e.g. `techniques`. */
  viewKey: string;
}

/**
 * A catalogue page's filter and list/cards view, kept in the URL. The view
 * falls back to the one last chosen on the page on this device; choosing a
 * view remembers it.
 */
export function useCatalogueUrlState({
  search,
  setSearch,
  params,
  viewKey,
}: CatalogueUrlStateOptions): {
  filter: CatalogueFilter;
  setFilter: (next: CatalogueFilter) => void;
  view: ListView;
  setView: (next: ListView) => void;
} {
  const filter = React.useMemo(() => filterFromSearch(search, params), [search, params]);
  const view = search.view ?? readViewPreference(viewKey);
  return {
    filter,
    setFilter: (next) =>
      setSearch((prev) => ({
        ...searchFromFilter(next, params),
        ...(prev.view ? { view: prev.view } : {}),
      })),
    view,
    setView: (next) => {
      saveViewPreference(viewKey, next);
      setSearch((prev) => ({ ...prev, view: next }));
    },
  };
}
