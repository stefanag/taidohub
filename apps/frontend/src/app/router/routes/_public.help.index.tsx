import { createRoute } from '@tanstack/react-router';

import { publicLayoutRoute } from './_public.js';

import { HelpIndexPage } from '@/pages/help';

/** Public `/help`: all help articles; the page handles the `help` flag being off. */
export const helpIndexRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/help',
  component: HelpIndexPage,
});

export const Route = helpIndexRoute;
