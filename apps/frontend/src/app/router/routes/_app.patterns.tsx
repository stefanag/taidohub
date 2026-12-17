import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { PATTERN_FILTER_PARAMS } from '@/entities/pattern';
import { validateCatalogueSearch, type CatalogueSearch } from '@/features/catalogue-filters';
import { PatternsPage } from '@/pages/patterns';


/**
 * Authenticated-but-otherwise-open pattern catalogue. The `_app` parent
 * already handles the session check, so no extra `beforeLoad` is needed
 * here. Search text, filters (also by the user's own progress, `status`)
 * and the list/cards view live on the URL, as on `/admin/patterns`.
 */
export const patternsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/patterns',
  validateSearch: (search: Record<string, unknown>): CatalogueSearch =>
    validateCatalogueSearch(search, PATTERN_FILTER_PARAMS),
  component: PatternsPage,
});

export const Route = patternsRoute;
