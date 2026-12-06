import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuditLogTable } from './AuditLogTable.js';

import { listAuditLog } from '@/entities/audit-log';
import i18n from '@/i18n';

// `vi.mock` has to target the *underlying* module — the
// `listAuditLogQueryOptions` factory grabs `listAuditLog` from that path
// at import time, so mocking only the barrel re-export wouldn't reach
// the captured reference. Importing the binding via the barrel still
// resolves to the same mocked module under ESM, so FSD's public-API
// rule is satisfied and the mock still applies.
vi.mock('@/entities/audit-log/api/audit-log.api.js', async (orig) => {
  const actual = await orig<typeof import('@/entities/audit-log/api/audit-log.api.js')>();
  return { ...actual, listAuditLog: vi.fn() };
});

function renderWithProviders(ui: React.ReactElement): ReturnType<typeof render> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const FIXTURE_ROW = {
  id: '00000000-0000-4000-8000-000000000001',
  entityType: 'organisation',
  entityId: 'org-1',
  action: 'update' as const,
  user: { id: 'u-admin', name: 'Ada Lovelace', email: 'ada@example.com' },
  before: { name: 'Old' },
  after: { name: 'New' },
  createdAt: '2026-05-17T08:00:00.000Z',
};

const FIXTURE_ROW_NAMELESS = {
  ...FIXTURE_ROW,
  id: '00000000-0000-4000-8000-000000000002',
  user: { id: 'u-2', name: null, email: 'no-name@example.com' },
};

const FIXTURE_ROW_DELETED_ACTOR = {
  ...FIXTURE_ROW,
  id: '00000000-0000-4000-8000-000000000003',
  user: null,
};

describe('<AuditLogTable>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the empty state when the API returns no rows', async () => {
    vi.mocked(listAuditLog).mockResolvedValue({
      data: [],
      page: 1,
      perPage: 25,
      total: 0,
    });

    renderWithProviders(<AuditLogTable query={{ page: 1, perPage: 25 }} />);

    await waitFor(() => {
      expect(screen.getByText(/no audit entries/i)).toBeInTheDocument();
    });
  });

  it('renders one row per entry with the right action label', async () => {
    vi.mocked(listAuditLog).mockResolvedValue({
      data: [FIXTURE_ROW],
      page: 1,
      perPage: 25,
      total: 1,
    });

    renderWithProviders(<AuditLogTable query={{ page: 1, perPage: 25 }} />);

    await waitFor(() => {
      expect(screen.getByText(/updated/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/organisation:org-1/i)).toBeInTheDocument();
    // "Who" column shows the actor's name, not their UUID.
    expect(screen.getByText(/Ada Lovelace/)).toBeInTheDocument();
    expect(screen.queryByText(/u-admin/)).not.toBeInTheDocument();
  });

  it('falls back to email when the actor has no name', async () => {
    vi.mocked(listAuditLog).mockResolvedValue({
      data: [FIXTURE_ROW_NAMELESS],
      page: 1,
      perPage: 25,
      total: 1,
    });

    renderWithProviders(<AuditLogTable query={{ page: 1, perPage: 25 }} />);

    await waitFor(() => {
      expect(screen.getByText(/no-name@example\.com/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/u-2/)).not.toBeInTheDocument();
  });

  it('shows an em-dash when the actor row was deleted', async () => {
    vi.mocked(listAuditLog).mockResolvedValue({
      data: [FIXTURE_ROW_DELETED_ACTOR],
      page: 1,
      perPage: 25,
      total: 1,
    });

    renderWithProviders(<AuditLogTable query={{ page: 1, perPage: 25 }} />);

    await waitFor(() => {
      expect(screen.getByText(/organisation:org-1/i)).toBeInTheDocument();
    });
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('expands a row to reveal before / after JSON, then collapses', async () => {
    vi.mocked(listAuditLog).mockResolvedValue({
      data: [FIXTURE_ROW],
      page: 1,
      perPage: 25,
      total: 1,
    });

    const user = userEvent.setup();
    renderWithProviders(<AuditLogTable query={{ page: 1, perPage: 25 }} />);

    await waitFor(() => {
      expect(screen.getByText(/organisation:org-1/i)).toBeInTheDocument();
    });

    // Initially collapsed — before/after headings shouldn't be in the doc.
    expect(screen.queryByRole('heading', { name: 'Before' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /expand/i }));

    expect(screen.getByRole('heading', { name: 'Before' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'After' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /collapse/i }));
    expect(screen.queryByRole('heading', { name: 'Before' })).not.toBeInTheDocument();
  });
});
