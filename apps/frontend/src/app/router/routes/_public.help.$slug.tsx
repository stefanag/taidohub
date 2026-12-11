import { createRoute } from '@tanstack/react-router';

import { publicLayoutRoute } from './_public.js';

import { HelpArticlePage } from '@/pages/help';

/** Public `/help/<slug>`: one help article; unknown slugs show a not-found note. */
export const helpArticleRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/help/$slug',
  component: HelpArticleRouteComponent,
});

function HelpArticleRouteComponent() {
  const { slug } = helpArticleRoute.useParams();
  return <HelpArticlePage slug={slug} />;
}

export const Route = helpArticleRoute;
