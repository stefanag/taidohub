import { createRoute } from '@tanstack/react-router';

import { adminTechniquesRoute } from './_app.admin.techniques.js';

import {
  parseTechniqueFilterSearch,
  type TechniqueFilterSearch,
} from '@/features/technique-filters';
import { AdminTechniquesListPage } from '@/pages/admin/techniques/list';
import { parseListView, type ListView } from '@/shared/lib/view-preference';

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
type TechniquesListSearch = TechniqueFilterSearch & { view?: ListView };

export const adminTechniquesIndexRoute = createRoute({
  getParentRoute: () => adminTechniquesRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): TechniquesListSearch => {
    const out: TechniquesListSearch = parseTechniqueFilterSearch(search);
    const view = parseListView(search.view);
    if (view !== undefined) out.view = view;
    return out;
  },
  component: AdminTechniquesListPage,
});

export const Route = adminTechniquesIndexRoute;
