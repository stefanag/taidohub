import { createRoute } from '@tanstack/react-router';

import { adminPatternsRoute } from './_app.admin.patterns.js';

import { PATTERN_FILTER_PARAMS } from '@/entities/pattern';
import { validateCatalogueSearch, type CatalogueSearch } from '@/features/catalogue-filters';
import { AdminPatternsListPage } from '@/pages/admin/patterns/list';

/**
 * Index of the `/admin/patterns` layout — the list page. Search text,
 * filters and the list/cards view live on the URL. Codes (not UUIDs) are
 * the user-stable handle, so the URL survives classification ID changes
 * and stays human-readable.
 *
 *   /admin/patterns                 → no filters
 *   /admin/patterns?type=hokei,kobo → hokei or kobo
 *   /admin/patterns?type=hokei&subtype=yo&q=sei&view=list
 */
export const adminPatternsIndexRoute = createRoute({
  getParentRoute: () => adminPatternsRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): CatalogueSearch =>
    validateCatalogueSearch(search, PATTERN_FILTER_PARAMS),
  component: AdminPatternsListPage,
});

export const Route = adminPatternsIndexRoute;
