import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { ClubQuotesPage } from '@/pages/club-quotes';


/**
 * The club's dashboard quotes, for its orgadmins and instructors. Mounts
 * under `_app` for the session check; who may manage which club's quotes is
 * the backend's call (`manage Quote`), and the page says so when the user
 * manages none.
 */
export const clubQuotesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/club/quotes',
  component: ClubQuotesPage,
});

export const Route = clubQuotesRoute;
