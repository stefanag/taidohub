import { createRoute, Outlet, useRouterState } from '@tanstack/react-router';
import * as React from 'react';

import { rootRoute } from './__root.js';

import { Header } from '@/widgets/header';


/**
 * Public-facing layout. Used for anonymous pages: `/`, `/login`, and any
 * future marketing route. Renders the global `Header` except on auth pages
 * (`/login`, `/signup`, `/set-password`, `/oauth/consent`, `/forgot-password`,
 * `/reset-password`, `/register`, `/verify-email`) — those carry their own chrome.
 */
function PublicLayout(): React.ReactElement {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // The start page and the sign-in pages bring their own header.
  const isAuthPage =
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/set-password' ||
    pathname === '/oauth/consent' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/register' ||
    pathname === '/verify-email';
  return (
    <>
      {isAuthPage ? null : <Header />}
      <Outlet />
    </>
  );
}

export const publicLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_public',
  component: PublicLayout,
});

export const Route = publicLayoutRoute;
