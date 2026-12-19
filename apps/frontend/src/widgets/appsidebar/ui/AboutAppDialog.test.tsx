import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AboutAppDialog } from './AboutAppDialog.js';

const h = vi.hoisted(() => ({
  fetch: vi.fn(),
  web: {
    version: 'dev',
    commit: null as string | null,
    commitDate: null as string | null,
    environment: 'dev',
    deployedAt: null,
  },
}));
vi.mock('../api/server-build.api.js', async (orig) => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    ...(await orig<object>()),
    useServerBuildQuery: (enabled: boolean) =>
      useQuery({ queryKey: ['server-build'], queryFn: h.fetch, enabled, retry: false }),
  };
});
vi.mock('@/shared/config', async (orig) => ({
  ...(await orig<object>()),
  get WEB_BUILD() {
    return h.web;
  },
}));

const SERVER = {
  status: 'ok',
  database: 'ok',
  uptime: 1,
  version: '2026-12-18.3f9a1c2',
  commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
  commitDate: '2026-12-18',
  environment: 'staging',
  deployedAt: '2026-12-18T09:42:10Z',
};

function renderIt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AboutAppDialog open onOpenChange={() => {}} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.fetch.mockReset().mockResolvedValue(SERVER);
  h.web = { ...SERVER, environment: 'staging' } as unknown as typeof h.web;
});

describe('<AboutAppDialog>', () => {
  it('shows the app and server versions, the environment and the deploy', async () => {
    renderIt();
    expect(screen.getByRole('dialog', { name: 'About TaidoHub' })).toBeInTheDocument();
    expect(screen.getByTestId('about-app-version')).toHaveTextContent('2026-12-18 · 3f9a1c2');
    await waitFor(() =>
      expect(screen.getByTestId('about-server-version')).toHaveTextContent('2026-12-18 · 3f9a1c2'),
    );
    expect(screen.getByText('Staging')).toBeInTheDocument();
    expect(screen.getByText('Deployed')).toBeInTheDocument();
    expect(screen.queryByText(/older version than the server/)).not.toBeInTheDocument();
  });

  it('says when the app is older than the server and offers a reload', async () => {
    h.web = { ...h.web, commit: '0000000aaaaaaa', commitDate: '2026-12-10' };
    renderIt();
    expect(await screen.findByText(/older version than the server/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });

  it('says when the server cannot be reached', async () => {
    h.fetch.mockRejectedValue(new Error('offline'));
    renderIt();
    expect(await screen.findByText('Not available (offline?)')).toBeInTheDocument();
  });

  it('copies the versions for a bug report', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderIt();
    await screen.findByText('Deployed');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('App: 2026-12-18 · 3f9a1c2'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Server: 2026-12-18 · 3f9a1c2'));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
  });
});
