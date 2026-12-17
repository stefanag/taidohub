import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { TECHNIQUE_FILTER_PARAMS } from '@/entities/technique';
import { validateCatalogueSearch, type CatalogueSearch } from '@/features/catalogue-filters';
import { TechniquesPage } from '@/pages/techniques';


/**
 * Authenticated-but-otherwise-open technique catalogue. The `_app` parent
 * already handles the session check, so no extra `beforeLoad` is needed
 * here. Search text, filters (also by the user's own progress, `status`)
 * and the list/cards view live on the URL, as on `/admin/techniques`.
 */
export const techniquesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/techniques',
  validateSearch: (search: Record<string, unknown>): CatalogueSearch =>
    validateCatalogueSearch(search, TECHNIQUE_FILTER_PARAMS),
  component: TechniquesPage,
});

export const Route = techniquesRoute;
