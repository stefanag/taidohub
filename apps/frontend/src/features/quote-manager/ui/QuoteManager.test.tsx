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
  text: {
    sv: 'Att hålla i är styrka.',
    en: 'Perseverance is strength.',
    fi: 'Sinnikkyys on voimaa.',
  },
  originalText: '継続は力なり',
  source: { sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: null },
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
  getQuoteSettings: vi.fn(),
  saveQuoteSettings: vi.fn(),
  exportQuotes: vi.fn(),
  importQuotes: vi.fn(),
}));
// The network calls are mocked; the file helpers (read, download) stay real.
vi.mock('@/entities/quote/api/quote.api.js', async (orig) => ({
  ...(await orig<object>()),
  ...api,
}));

import i18n from '@/i18n';

import { QuoteManager } from './QuoteManager.js';

const SCOPE = { organisationId: 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e' };

function renderManager(scope: React.ComponentProps<typeof QuoteManager>['scope'] = SCOPE) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <QuoteManager scope={scope} lang="en" />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('<QuoteManager>', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage('en');
    vi.mocked(api.getQuotes).mockResolvedValue([
      quote({ id: 'q-1', imageUrl: 'http://api/files/f-1' }),
      quote({
        id: 'q-2',
        text: { sv: 'Fall sju gånger.', en: 'Fall seven times.', fi: 'Kaadu.' },
        source: { sv: null, en: null, fi: null },
        fallbackBackground: 'standard',
      }),
    ]);
    vi.mocked(api.getQuoteSettings).mockResolvedValue({
      organisationId: SCOPE.organisationId,
      includeSystemQuotes: true,
    });
  });

  it("lists every quote in the user's language", async () => {
    renderManager();
    expect(await screen.findByText('”Perseverance is strength.”')).toBeInTheDocument();
    expect(screen.getByText('— Japanese proverb')).toBeInTheDocument();
    expect(screen.getByText('”Fall seven times.”')).toBeInTheDocument();
    expect(screen.getByText('Own picture')).toBeInTheDocument();
    expect(screen.getByText('Standard picture')).toBeInTheDocument();
  });

  it('adds a quote in all three languages, with its background picture', async () => {
    vi.mocked(api.createQuote).mockResolvedValue(quote({ id: 'q-new' }));
    vi.mocked(api.setQuoteBackground).mockResolvedValue(quote({ id: 'q-new' }));
    renderManager();
    await screen.findByText('”Perseverance is strength.”');
    await userEvent.click(screen.getByRole('button', { name: 'Add quote' }));

    const editor = screen.getByRole('region', { name: 'New quote' });
    // A language missing: refused before anything is sent, the empty fields marked.
    await userEvent.type(within(editor).getByLabelText('Quote in English'), 'Fall seven times.');
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    expect(
      within(editor).getByText('Write the quote in Swedish, English and Finnish.'),
    ).toBeInTheDocument();
    expect(within(editor).getByLabelText('Quote in Swedish')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(within(editor).getByLabelText('Quote in English')).not.toHaveAttribute('aria-invalid');
    expect(api.createQuote).not.toHaveBeenCalled();

    await userEvent.type(within(editor).getByLabelText('Quote in Swedish'), 'Fall sju gånger.');
    await userEvent.type(within(editor).getByLabelText('Quote in Finnish'), 'Kaadu.');
    await userEvent.type(within(editor).getByLabelText(/Source in English/), 'Japanese proverb');
    const file = new File(['jpg'], 'dojo.jpg', { type: 'image/jpeg' });
    await userEvent.upload(within(editor).getByLabelText('Background picture'), file);
    // With a picture, the fallback choice is not offered.
    expect(within(editor).queryByText('Without a picture, show:')).toBeNull();
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(api.createQuote).toHaveBeenCalledWith(SCOPE, {
        text: { sv: 'Fall sju gånger.', en: 'Fall seven times.', fi: 'Kaadu.' },
        originalText: '',
        source: { sv: '', en: 'Japanese proverb', fi: '' },
        fallbackBackground: 'standard',
      }),
    );
    expect(api.setQuoteBackground).toHaveBeenCalledWith('q-new', file);
    expect(await screen.findByRole('status')).toHaveTextContent('The quote is saved.');
  });

  it("turns the standard quotes off for the club's members", async () => {
    // Like the server: what is saved is what is read back.
    vi.mocked(api.saveQuoteSettings).mockImplementation(async (organisationId, include) => {
      const saved = { organisationId, includeSystemQuotes: include };
      vi.mocked(api.getQuoteSettings).mockResolvedValue(saved);
      return saved;
    });
    renderManager();
    const toggle = await screen.findByRole('checkbox', {
      name: "Show the standard quotes to the club's members",
    });
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    // Shown at once, not a moment later when the save has started.
    expect(toggle).not.toBeChecked();
    await waitFor(() =>
      expect(api.saveQuoteSettings).toHaveBeenCalledWith(SCOPE.organisationId, false),
    );
  });

  it('keeps showing the saved choice while the settings are fetched again', async () => {
    vi.mocked(api.getQuoteSettings)
      .mockResolvedValueOnce({ organisationId: SCOPE.organisationId, includeSystemQuotes: true })
      // The refetch after saving never answers: the switch must not fall back to the old value.
      .mockReturnValue(new Promise(() => {}));
    vi.mocked(api.saveQuoteSettings).mockResolvedValue({
      organisationId: SCOPE.organisationId,
      includeSystemQuotes: false,
    });
    renderManager();
    const toggle = await screen.findByRole('checkbox', {
      name: "Show the standard quotes to the club's members",
    });
    await waitFor(() => expect(toggle).toBeEnabled());
    await userEvent.click(toggle);
    await waitFor(() => expect(api.saveQuoteSettings).toHaveBeenCalled());
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).not.toBeChecked();
  });

  it('offers no such setting for the system quotes', async () => {
    renderManager({ scope: 'system' });
    await screen.findByText('”Perseverance is strength.”');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(api.getQuoteSettings).not.toHaveBeenCalled();
  });

  it('changes a quote and removes its picture', async () => {
    vi.mocked(api.updateQuote).mockResolvedValue(
      quote({ id: 'q-1', imageUrl: 'http://api/files/f-1' }),
    );
    vi.mocked(api.removeQuoteBackground).mockResolvedValue(quote({ id: 'q-1' }));
    renderManager();
    await screen.findByText('”Perseverance is strength.”');
    await userEvent.click(screen.getAllByRole('button', { name: 'Change the quote' })[0]!);
    const editor = screen.getByRole('region', { name: 'Change quote' });
    expect(within(editor).getByLabelText('Quote in Swedish')).toHaveValue('Att hålla i är styrka.');
    expect(within(editor).getByLabelText(/Source in Finnish/)).toHaveValue('');
    await userEvent.click(within(editor).getByRole('button', { name: 'Remove picture' }));
    // Without a picture, the fallback is chosen.
    await userEvent.click(within(editor).getByLabelText('The standard picture (an enso)'));
    await userEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.updateQuote).toHaveBeenCalledWith(
        'q-1',
        expect.objectContaining({ fallbackBackground: 'standard' }),
      ),
    );
    expect(api.removeQuoteBackground).toHaveBeenCalledWith('q-1');
  });

  it('deletes a quote after confirmation', async () => {
    renderManager();
    await screen.findByText('”Perseverance is strength.”');
    await userEvent.click(screen.getAllByRole('button', { name: 'Delete the quote' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete the quote?')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete the quote' }));
    await waitFor(() => expect(api.deleteQuote).toHaveBeenCalledWith('q-1'));
  });

  const quoteFile = {
    format: 'taidohub-quotes' as const,
    version: 1 as const,
    exportedAt: '2026-12-16T20:00:00.000Z',
    quotes: [
      {
        text: { sv: 'a', en: 'b', fi: 'c' },
        originalText: null,
        source: { sv: null, en: null, fi: null },
        fallbackBackground: 'gradient' as const,
      },
    ],
  };

  it("exports the club's quotes as a JSON file", async () => {
    vi.mocked(api.exportQuotes).mockResolvedValue(quoteFile);
    const createObjectURL = vi.fn(() => 'blob:quotes');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderManager();
    await userEvent.click(await screen.findByRole('button', { name: 'Export' }));
    await waitFor(() => expect(clicked).toHaveBeenCalled());
    expect(api.exportQuotes).toHaveBeenCalledWith(SCOPE);
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(JSON.parse(await blob.text())).toEqual(quoteFile);
    clicked.mockRestore();
  });

  it('imports a chosen file and says how many were added and already here', async () => {
    vi.mocked(api.importQuotes).mockResolvedValue({ imported: 3, skipped: 1 });
    renderManager();
    await screen.findByText('”Perseverance is strength.”');
    const file = new File([JSON.stringify(quoteFile)], 'quotes.json', {
      type: 'application/json',
    });
    await userEvent.upload(screen.getByLabelText('Choose a quote file to import'), file);
    expect(await screen.findByRole('status')).toHaveTextContent(
      '3 quotes imported, 1 already here.',
    );
    expect(api.importQuotes).toHaveBeenCalledWith(SCOPE, quoteFile);
  });

  it('refuses a file that is not a quote file, sending nothing', async () => {
    renderManager();
    await screen.findByText('”Perseverance is strength.”');
    const input = screen.getByLabelText('Choose a quote file to import');
    await userEvent.upload(input, new File(['nope'], 'x.json', { type: 'application/json' }));
    expect(await screen.findByText('The file is not a JSON file.')).toBeInTheDocument();
    await userEvent.upload(
      input,
      new File([JSON.stringify({ format: 'other' })], 'y.json', { type: 'application/json' }),
    );
    expect(await screen.findByText(/is not a TaidoHub quote file/)).toBeInTheDocument();
    expect(api.importQuotes).not.toHaveBeenCalled();
  });
});
