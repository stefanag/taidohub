import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Quote } from '@/entities/quote';

const quote = (over: Partial<Quote>): Quote => ({
  id: 'q-1',
  organisationId: 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e',
  lang: 'sv',
  text: 'Att hålla i är styrka.',
  originalText: '継続は力なり',
  source: 'Japanskt ordspråk',
  imageUrl: null,
  fallbackBackground: 'gradient',
  createdAt: '2026-12-16T10:00:00.000Z',
  updatedAt: '2026-12-16T10:00:00.000Z',
  ...over,
});

const api = vi.hoisted(() => ({
  getQuotes: vi.fn(),
  createQuote: vi.fn(),
  updateQuote: vi.fn(),
  deleteQuote: vi.fn().mockResolvedValue(undefined),
  setQuoteBackground: vi.fn(),
  removeQuoteBackground: vi.fn(),
  getRandomQuote: vi.fn(),
  getQuoteClubs: vi.fn(),
}));
vi.mock('@/entities/quote/api/quote.api.js', () => api);

import i18n from '@/i18n';

import { QuoteManager } from './QuoteManager.js';

const SCOPE = { organisationId: 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e' };

function renderManager() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <QuoteManager scope={SCOPE} initialLang="sv" />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('<QuoteManager>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    vi.mocked(api.getQuotes).mockResolvedValue([
      quote({ id: 'q-sv', imageUrl: 'http://api/files/f-1' }),
      quote({
        id: 'q-fi',
        lang: 'fi',
        text: 'Sinnikkyys on voimaa.',
        fallbackBackground: 'standard',
      }),
    ]);
  });

  it('shows the quotes of one language at a time, with a count per language', async () => {
    renderManager();
    expect(await screen.findByText('”Att hålla i är styrka.”')).toBeInTheDocument();
    expect(screen.getByText('Own picture')).toBeInTheDocument();
    expect(screen.queryByText('”Sinnikkyys on voimaa.”')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /Suomi/ }));
    expect(screen.getByText('”Sinnikkyys on voimaa.”')).toBeInTheDocument();
    expect(screen.getByText('Standard picture')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /English/ }));
    expect(screen.getByRole('button', { name: /English/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/No quotes in this language/)).toBeInTheDocument();
  });

  it('adds a quote in the open language, with its background picture', async () => {
    vi.mocked(api.createQuote).mockResolvedValue(quote({ id: 'q-new', lang: 'fi' }));
    vi.mocked(api.setQuoteBackground).mockResolvedValue(quote({ id: 'q-new', lang: 'fi' }));
    renderManager();
    await screen.findByText('”Att hålla i är styrka.”');
    await userEvent.click(screen.getByRole('button', { name: /Suomi/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Add quote' }));

    const editor = screen.getByRole('region', { name: 'New quote' });
    expect(within(editor).getByLabelText('Language')).toHaveValue('fi');
    // Empty quote: refused before anything is sent.
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    expect(within(editor).getByText('Write the quote.')).toBeInTheDocument();

    await userEvent.type(within(editor).getByLabelText('Quote'), 'Kaadu seitsemän kertaa.');
    const file = new File(['jpg'], 'dojo.jpg', { type: 'image/jpeg' });
    await userEvent.upload(within(editor).getByLabelText('Background picture'), file);
    // With a picture, the fallback choice is not offered.
    expect(within(editor).queryByText('Without a picture, show:')).toBeNull();
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(api.createQuote).toHaveBeenCalledWith(SCOPE, {
        lang: 'fi',
        text: 'Kaadu seitsemän kertaa.',
        originalText: '',
        source: '',
        fallbackBackground: 'standard',
      }),
    );
    expect(api.setQuoteBackground).toHaveBeenCalledWith('q-new', file);
    expect(await screen.findByRole('status')).toHaveTextContent('The quote is saved.');
  });

  it('changes a quote and removes its picture', async () => {
    vi.mocked(api.updateQuote).mockResolvedValue(
      quote({ id: 'q-sv', imageUrl: 'http://api/files/f-1' }),
    );
    vi.mocked(api.removeQuoteBackground).mockResolvedValue(quote({ id: 'q-sv' }));
    renderManager();
    await screen.findByText('”Att hålla i är styrka.”');
    await userEvent.click(screen.getByRole('button', { name: 'Change the quote' }));
    const editor = screen.getByRole('region', { name: 'Change quote' });
    expect(within(editor).getByLabelText('Quote')).toHaveValue('Att hålla i är styrka.');
    await userEvent.click(within(editor).getByRole('button', { name: 'Remove picture' }));
    // Without a picture, the fallback is chosen.
    await userEvent.click(within(editor).getByLabelText('The standard picture (an enso)'));
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.updateQuote).toHaveBeenCalledWith(
        'q-sv',
        expect.objectContaining({ fallbackBackground: 'standard' }),
      ),
    );
    expect(api.removeQuoteBackground).toHaveBeenCalledWith('q-sv');
  });

  it('deletes a quote after confirmation', async () => {
    renderManager();
    await screen.findByText('”Att hålla i är styrka.”');
    await userEvent.click(screen.getByRole('button', { name: 'Delete the quote' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete the quote?')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete the quote' }));
    await waitFor(() => expect(api.deleteQuote).toHaveBeenCalledWith('q-sv'));
  });
});
