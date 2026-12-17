import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { parseTechniqueFilterSearch, type TechniqueFilterSearch } from '@/features/technique-filters';
import { TechniquesPage } from '@/pages/techniques';
import { parseListView, type ListView } from '@/shared/lib/view-preference';


/**
 * Authenticated-but-otherwise-open technique catalogue. The `_app` parent
 * already handles the session check, so no extra `beforeLoad` is needed
 * here. Search text, filters (also by the user's own progress, `status`)
 * and the list/cards view live on the URL, as on `/admin/techniques`.
 */
type TechniquesSearch = TechniqueFilterSearch & { view?: ListView };

export const techniquesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/techniques',
  validateSearch: (search: Record<string, unknown>): TechniquesSearch => {
    const out: TechniquesSearch = parseTechniqueFilterSearch(search);
    const view = parseListView(search.view);
    if (view !== undefined) out.view = view;
    return out;
  },
  component: TechniquesPage,
});

export const Route = techniquesRoute;
