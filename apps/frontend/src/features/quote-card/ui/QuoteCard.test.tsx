import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QuoteCard } from './QuoteCard.js';

import type { Quote } from '@repo/contracts/quotes';

import i18n from '@/i18n';

const api = vi.hoisted(() => ({ getRandomQuote: vi.fn() }));
vi.mock('@/entities/quote/api/quote.api.js', async (orig) => ({
  ...(await orig<object>()),
  ...api,
}));

function quote(overrides: Partial<Quote>): Quote {
  return {
    id: 'q1',
    organisationId: null,
    text: {
      sv: 'Fall sju gånger, res dig åtta.',
      en: 'Fall seven times, stand up eight.',
      fi: 'Kaadu seitsemän kertaa, nouse kahdeksan.',
    },
    originalText: null,
    source: { sv: null, en: 'Japanese proverb', fi: 'Japanilainen sananlasku' },
    imageUrl: null,
    fallbackBackground: 'gradient',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderCard() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nextProvider i18n={i18n}>
        <QuoteCard />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  api.getRandomQuote.mockReset();
});

describe('<QuoteCard>', () => {
  it('labels a standard quote as the quote of the day', async () => {
    api.getRandomQuote.mockResolvedValue(quote({}));
    renderCard();
    expect(await screen.findByText(/Fall seven times/)).toBeInTheDocument();
    expect(screen.getByText('Quote of the day')).toBeInTheDocument();
  });

  it("labels a club's quote as from the club", async () => {
    api.getRandomQuote.mockResolvedValue(quote({ organisationId: 'org-1' }));
    renderCard();
    expect(await screen.findByText('From your club')).toBeInTheDocument();
  });

  it('renders nothing when there is no quote', async () => {
    api.getRandomQuote.mockResolvedValue(null);
    const { container } = renderCard();
    await waitFor(() => expect(api.getRandomQuote).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('draws a new quote on request', async () => {
    api.getRandomQuote.mockResolvedValueOnce(quote({})).mockResolvedValueOnce(
      quote({
        id: 'q2',
        text: { sv: 'Spiken', en: 'The nail that sticks out gets hammered.', fi: 'Naula' },
      }),
    );
    renderCard();
    await userEvent.click(await screen.findByRole('button', { name: 'New quote' }));
    expect(await screen.findByText(/The nail that sticks out/)).toBeInTheDocument();
  });

  it('shows the same quote in the new language when the language changes', async () => {
    api.getRandomQuote.mockResolvedValue(quote({}));
    renderCard();
    expect(await screen.findByText(/Fall seven times/)).toBeInTheDocument();
    expect(screen.getByText(/Japanese proverb/)).toBeInTheDocument();
    await act(() => i18n.changeLanguage('sv'));
    expect(await screen.findByText(/Fall sju gånger/)).toBeInTheDocument();
    // No Swedish source: the English one.
    expect(screen.getByText(/Japanese proverb/)).toBeInTheDocument();
    await act(() => i18n.changeLanguage('fi'));
    expect(await screen.findByText(/Kaadu seitsemän kertaa/)).toBeInTheDocument();
    expect(screen.getByText(/Japanilainen sananlasku/)).toBeInTheDocument();
    expect(api.getRandomQuote).toHaveBeenCalledTimes(1);
  });
});
