import { createRoute } from '@tanstack/react-router';

import { adminTechniquesRoute } from './_app.admin.techniques.js';

import { TECHNIQUE_FILTER_PARAMS } from '@/entities/technique';
import { validateCatalogueSearch, type CatalogueSearch } from '@/features/catalogue-filters';
import { AdminTechniquesListPage } from '@/pages/admin/techniques/list';

/**
 * Index of the `/admin/techniques` layout — the list page. Search text,
 * filters and the list/cards view live on the URL. Codes (not UUIDs) are
 * the user-stable handle, so the URL stays human-readable.
 *
 *   /admin/techniques                              no filters
 *   /admin/techniques?type=taidotechnique          one type
 *   /admin/techniques?type=taidotechnique,kamae    any of several
 *   /admin/techniques?type=…&sotai=sentai&attack=kick&q=sen&view=list
 */
export const adminTechniquesIndexRoute = createRoute({
  getParentRoute: () => adminTechniquesRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): CatalogueSearch =>
    validateCatalogueSearch(search, TECHNIQUE_FILTER_PARAMS),
  component: AdminTechniquesListPage,
});

export const Route = adminTechniquesIndexRoute;
