import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppSidebar } from './AppSidebar.js';

import { forgetRejected, recordRejected } from '@/entities/grading-protocol';
import * as authApi from '@/features/auth-by-email';
import i18n from '@/i18n';
import { AbilityProvider, defineAbilityFor } from '@/shared/lib/casl';
import { SidebarProvider } from '@/shared/ui';

// Stub the memberships query — the sidebar's Students and My organisation
// entries read it. Default to empty so both links are hidden; tests that
// need them visible override `useMyMembershipsQueryMock` per case.
type MembershipStub = { organisationId: string; role: string; organisationType: string };
const useMyMembershipsQueryMock = vi.fn<() => { data: MembershipStub[]; isPending: boolean }>(
  () => ({ data: [], isPending: false }),
);
vi.mock('@/entities/me', () => ({
  useMyMembershipsQuery: () => useMyMembershipsQueryMock(),
}));

// Mock `useSignOut` through the feature's public API. The sidebar's
// `NavUser` consumes `useSignOut()` from the barrel; mocking the hook to
// return a stable `signOutMock` lets the test assert the click-to-sign-out
// path without touching the underlying `signOut` import inside the
// feature (deep-importing `@/features/auth-by-email/api/auth.api.js`
// would trigger `fsd/no-public-api-sidestep`).
const { signOutMock } = vi.hoisted(() => ({
  signOutMock: vi.fn<() => Promise<void>>(() => Promise.resolve()),
}));
vi.mock('@/features/auth-by-email', async (orig) => {
  const actual = await orig<typeof import('@/features/auth-by-email')>();
  return { ...actual, useSignOut: () => signOutMock };
});

// jsdom doesn't implement matchMedia; shadcn's `useIsMobile` hook calls it.
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
});

// Partial-mock TanStack Router so `Link` keeps working while we control
// `useRouterState` and `useNavigate`.
const navigateMock = vi.fn();
const useRouterStateMock = vi.fn<() => string>(() => '/dashboard');

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    // `Link` normally needs a router context (RouterProvider). For unit tests
    // we don't care about real navigation — render it as a plain anchor.
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode } & Record<string, unknown>) => (
      <a href={to} {...rest}>{children}</a>
    ),
    useNavigate: () => navigateMock,
    useRouterState: (opts: { select: (s: { location: { pathname: string } }) => string }) =>
      opts.select({ location: { pathname: useRouterStateMock() } }),
  };
});

// `useSignOut` (called from `NavUser`) reads the React Query cache via
// `useQueryClient`, so the sidebar now requires a `QueryClientProvider`
// in its test harness even though no direct query work happens here.
function withProviders(node: React.ReactNode): ReturnType<typeof render> {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SidebarProvider>{node}</SidebarProvider>
    </QueryClientProvider>,
  );
}

function renderInProvider(): ReturnType<typeof render> {
  return withProviders(<AppSidebar />);
}

function renderInProviderWithAbility(
  role: 'sysadmin' | 'user',
): ReturnType<typeof render> {
  const ability = defineAbilityFor({ id: 'u1', role });
  return withProviders(
    <AbilityProvider value={ability}>
      <AppSidebar />
    </AbilityProvider>,
  );
}

describe('<AppSidebar>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    useRouterStateMock.mockReturnValue('/dashboard');
    useMyMembershipsQueryMock.mockReturnValue({ data: [], isPending: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    navigateMock.mockReset();
    useRouterStateMock.mockReset();
    useMyMembershipsQueryMock.mockReset();
    signOutMock.mockClear();
  });

  it('renders the nav entries with translated English labels', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProvider();

    expect(screen.getByRole('link', { name: /Dashboard/i })).toBeInTheDocument();
  });

  it('renders the signed-in user email in the footer', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'ada@example.com' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProvider();

    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });

  it('signs the user out and navigates to / when sign-out is clicked from the user menu', async () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'ada@example.com' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    const user = userEvent.setup();
    renderInProvider();

    // Open the user dropdown (trigger displays the user's email).
    await user.click(screen.getByRole('button', { name: /ada@example\.com/i }));
    // Then click the Log out item in the menu.
    await user.click(await screen.findByRole('menuitem', { name: /Sign out/i }));

    expect(signOutMock).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith({ to: '/' });
    });
  });

  it('asks before signing out while a protocol change is not on the server', async () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'ada@example.com' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);
    recordRejected(
      {
        kind: 'mark',
        eventId: 'e1',
        enrolmentId: 'n1',
        protocolId: 'p1',
        checkpointKey: 'kiso.rei.shui',
        points: 1,
      },
      null,
    );
    try {
      const user = userEvent.setup();
      renderInProvider();
      await user.click(screen.getByRole('button', { name: /ada@example\.com/i }));
      await user.click(await screen.findByRole('menuitem', { name: /Sign out/i }));

      const dialog = await screen.findByRole('dialog', { name: 'Changes not sent yet' });
      expect(signOutMock).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole('button', { name: 'Sign out anyway' }));
      expect(signOutMock).toHaveBeenCalledTimes(1);
    } finally {
      forgetRejected();
    }
  });

  it('renders the admin organisations link when the user is a sysadmin', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProviderWithAbility('sysadmin');

    const adminLink = screen.getByRole('link', { name: /^Organisations$/i });
    expect(adminLink).toBeInTheDocument();
    expect(adminLink).toHaveAttribute('href', '/admin/organisations');

    const auditLogLink = screen.getByRole('link', { name: /^Audit log$/i });
    expect(auditLogLink).toBeInTheDocument();
    expect(auditLogLink).toHaveAttribute('href', '/admin/audit-log');
  });

  it('hides the admin organisations link for non-admin users', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProviderWithAbility('user');

    expect(
      screen.queryByRole('link', { name: /^Organisations$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /^Audit log$/i }),
    ).not.toBeInTheDocument();
    const links = screen.queryAllByRole('link');
    expect(
      links.find((l) => l.getAttribute('href') === '/admin/organisations'),
    ).toBeUndefined();
    expect(
      links.find((l) => l.getAttribute('href') === '/admin/audit-log'),
    ).toBeUndefined();
  });

  it('renders the belt catalog link for sysadmin users', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProviderWithAbility('sysadmin');

    const beltCatalogLink = screen.getByRole('link', { name: /^Belt catalog$/i });
    expect(beltCatalogLink).toBeInTheDocument();
    expect(beltCatalogLink).toHaveAttribute('href', '/admin/belt-catalog');
  });

  it('hides the belt catalog link for non-admin users', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    renderInProviderWithAbility('user');

    expect(
      screen.queryByRole('link', { name: /^Belt catalog$/i }),
    ).not.toBeInTheDocument();
  });

  it('groups a club admin\'s pages under "Club", with "My club"', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);
    useMyMembershipsQueryMock.mockReturnValue({
      data: [{ organisationId: 'A', role: 'orgadmin', organisationType: 'club' }],
      isPending: false,
    });

    renderInProvider();

    const club = screen.getByTestId('nav-group-club');
    expect(within(club).getByText('Club')).toBeInTheDocument();
    expect(within(club).getByRole('link', { name: 'My club' })).toHaveAttribute(
      'href',
      '/my-organisation',
    );
    expect(screen.queryByTestId('nav-group-federation')).not.toBeInTheDocument();
  });

  it('groups a federation admin\'s pages under "Federation", with "My federation"', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);
    useMyMembershipsQueryMock.mockReturnValue({
      data: [{ organisationId: 'F', role: 'orgadmin', organisationType: 'national_federation' }],
      isPending: false,
    });

    renderInProvider();

    const federation = screen.getByTestId('nav-group-federation');
    expect(within(federation).getByRole('link', { name: 'My federation' })).toBeInTheDocument();
    expect(screen.queryByTestId('nav-group-club')).not.toBeInTheDocument();
  });

  it('shows a plain user only "My training", and no organisation page', () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'a@b' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);
    useMyMembershipsQueryMock.mockReturnValue({ data: [], isPending: false });

    renderInProvider();

    expect(screen.getByText('My training')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /my (club|federation|organisation)/i })).toBeNull();
    expect(screen.queryByRole('link', { name: 'My profile' })).not.toBeInTheDocument();
  });

  it('opens the profile from the user menu at the bottom', async () => {
    vi.spyOn(authApi, 'useSession').mockReturnValue({
      data: { user: { id: 'u1', email: 'ada@example.com' }, session: { id: 's1' } },
      isPending: false,
      error: null,
      refetch: () => Promise.resolve(),
    } as unknown as ReturnType<typeof authApi.useSession>);

    const user = userEvent.setup();
    renderInProvider();

    await user.click(screen.getByRole('button', { name: /ada@example\.com/i }));
    expect(await screen.findByRole('menuitem', { name: 'My profile' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
  });
});
