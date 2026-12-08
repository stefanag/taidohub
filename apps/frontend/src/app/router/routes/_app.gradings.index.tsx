import { createRoute } from '@tanstack/react-router';

import { gradingsRoute } from './_app.gradings.js';

import { GradingsPage } from '@/pages/gradings';

/** `/gradings`: upcoming and past gradings the user can see. */
export const gradingsIndexRoute = createRoute({
  getParentRoute: () => gradingsRoute,
  path: '/',
  component: GradingsPage,
});

export const Route = gradingsIndexRoute;
