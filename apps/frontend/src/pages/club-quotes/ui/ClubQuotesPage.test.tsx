import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getQuoteClubs: vi.fn(),
  getQuotes: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/entities/quote/api/quote.api.js', () => api);

import { ClubQuotesPage } from './ClubQuotesPage.js';

import i18n from '@/i18n';

const A = {
  id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  nameEn: 'A club',
  nameSv: 'A-klubben',
  nameFi: 'A-seura',
};
const B = {
  id: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e',
  nameEn: 'B club',
  nameSv: 'B-klubben',
  nameFi: 'B-seura',
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <ClubQuotesPage />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('<ClubQuotesPage>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    vi.mocked(api.getQuotes).mockClear();
  });

  it('says so when the user manages no club', async () => {
    vi.mocked(api.getQuoteClubs).mockResolvedValue([]);
    renderPage();
    expect(
      await screen.findByText('You do not administer or teach at any club.'),
    ).toBeInTheDocument();
    expect(api.getQuotes).not.toHaveBeenCalled();
  });

  it("shows the only club's quotes without a choice", async () => {
    vi.mocked(api.getQuoteClubs).mockResolvedValue([A]);
    renderPage();
    expect(await screen.findByText('A club')).toBeInTheDocument();
    expect(screen.queryByLabelText('Club')).toBeNull();
    expect(api.getQuotes).toHaveBeenCalledWith({ organisationId: A.id });
  });

  it('lets a user with several clubs choose one', async () => {
    vi.mocked(api.getQuoteClubs).mockResolvedValue([A, B]);
    renderPage();
    await userEvent.selectOptions(await screen.findByLabelText('Club'), B.id);
    expect(api.getQuotes).toHaveBeenLastCalledWith({ organisationId: B.id });
  });
});
