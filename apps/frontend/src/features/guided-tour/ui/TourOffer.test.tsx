import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TourOffer } from './TourOffer.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';

const { http, start } = vi.hoisted(() => ({ http: vi.fn(), start: vi.fn() }));
vi.mock('@/shared/api', async (orig) => ({
  ...(await orig<typeof import('@/shared/api')>()),
  httpClient: http,
}));
vi.mock('../model/use-guided-tour.js', () => ({ useGuidedTour: () => ({ start }) }));

const outcome = (version: number, status: 'completed' | 'dismissed') => ({
  tourId: 'getting-started',
  version,
  status,
  updatedAt: '2026-12-11T18:00:00.000Z',
});

function renderOffer({ enabled = true, impersonating = false } = {}) {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, 'guided-tour': enabled }}>
        <I18nextProvider i18n={i18n}>
          <TourOffer impersonating={impersonating} />
        </I18nextProvider>
      </FeatureFlagsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  http.mockReset();
  start.mockReset();
});

describe('<TourOffer>', () => {
  it('offers the tour to someone who has not answered, and starts it on Yes', async () => {
    http.mockResolvedValueOnce([]);
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, show me' }));
    expect(start).toHaveBeenCalledWith('getting-started');
    expect(screen.queryByTestId('tour-offer')).not.toBeInTheDocument();
  });

  it('records "Not now" as dismissed for this version', async () => {
    http.mockResolvedValueOnce([]).mockResolvedValueOnce(outcome(1, 'dismissed'));
    renderOffer();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() =>
      expect(http).toHaveBeenCalledWith('/api/me/tours/getting-started', {
        method: 'PUT',
        body: { version: 1, status: 'dismissed' },
      }),
    );
    expect(start).not.toHaveBeenCalled();
    expect(screen.queryByTestId('tour-offer')).not.toBeInTheDocument();
  });

  it('is not offered again once answered for the current version', async () => {
    http.mockResolvedValueOnce([outcome(1, 'completed')]);
    renderOffer();
    await waitFor(() => expect(http).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('tour-offer')).not.toBeInTheDocument();
  });

  it('is not offered while impersonating, or while the flag is off', () => {
    renderOffer({ impersonating: true });
    renderOffer({ enabled: false });
    expect(http).not.toHaveBeenCalled();
    expect(screen.queryByTestId('tour-offer')).not.toBeInTheDocument();
  });
});
