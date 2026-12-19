import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GuestGradingClaims } from './GuestGradingClaims.js';

import i18n from '@/i18n';

const s = vi.hoisted(() => ({ flag: true, claims: [] as unknown[], claim: vi.fn() }));

vi.mock('@/shared/lib/feature-flags', () => ({ useFeatureFlag: () => s.flag }));
vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return {
    ...actual,
    useGuestGradingClaimsQuery: () => ({ data: s.claims }),
    claimGuestGrading: (id: string) => s.claim(id),
  };
});

const CLAIM = {
  applicationId: 'a1',
  event: {
    id: 'e1',
    title: 'Spring grading',
    date: '2027-03-14',
    startsAt: null,
    location: null,
    organiser: { nameEn: 'NF', nameSv: 'NF', nameFi: 'NF' },
  },
  rank: {
    id: 'r2',
    systemId: 's',
    level: 2,
    nameRomaji: 'Ni-kyu',
    nameEn: '2nd kyu',
    nameSv: '2:a kyu',
    nameFi: '2. kyu',
  },
  result: 'pass',
  passed: true,
};

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <GuestGradingClaims />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('GuestGradingClaims', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    s.flag = true;
    s.claims = [];
    s.claim.mockReset().mockResolvedValue(undefined);
  });

  it('shows nothing when there is nothing to attach or the flag is off', () => {
    expect(renderIt().container).toBeEmptyDOMElement();
    s.claims = [CLAIM];
    s.flag = false;
    expect(renderIt().container).toBeEmptyDOMElement();
  });

  it('offers to attach a guest grading', async () => {
    s.claims = [CLAIM];
    renderIt();
    expect(screen.getByText('Gradings with your email address')).toBeInTheDocument();
    expect(screen.getByText(/^Passed to /)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to my account' }));
    await waitFor(() => expect(s.claim).toHaveBeenCalledWith('a1'));
  });
});
