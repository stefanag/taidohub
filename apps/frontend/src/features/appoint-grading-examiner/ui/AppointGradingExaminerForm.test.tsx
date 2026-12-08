import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppointGradingExaminerForm } from './AppointGradingExaminerForm.js';

import type { GradingEventOrganiserOption } from '@/entities/grading-event';

import i18n from '@/i18n';

// Radix Select uses pointer-capture and scrollIntoView APIs that jsdom does not implement.
window.HTMLElement.prototype.hasPointerCapture ??= vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture ??= vi.fn();
window.HTMLElement.prototype.releasePointerCapture ??= vi.fn();
window.HTMLElement.prototype.scrollIntoView ??= vi.fn();

const appoint = vi.fn();

vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return {
    ...actual,
    appointGradingExaminer: (args: unknown) => appoint(args),
    useExaminerCandidatesQuery: () => ({
      data: [
        { userId: 'u-1', name: 'Kenji Sato', email: 'k@example.com', latestRankId: DAN },
        { userId: 'u-2', name: 'Aiko Tanaka', email: 'a@example.com', latestRankId: null },
      ],
    }),
  };
});

const SYSTEM = '22222222-2222-4222-8222-222222222222';
const KYU = '11111111-1111-4111-8111-111111111111';
const DAN = '33333333-3333-4333-8333-333333333333';
const FEDERATION: GradingEventOrganiserOption = {
  id: '44444444-4444-4444-8444-444444444444',
  type: 'national_federation',
  nameEn: 'Swedish Taido Federation',
  nameSv: 'Svenska Taidoförbundet',
  nameFi: 'Ruotsin Taidoliitto',
  ranks: [
    {
      id: KYU,
      systemId: SYSTEM,
      level: 1,
      nameRomaji: 'Ikkyu',
      nameEn: '1st kyu',
      nameSv: '1:a kyu',
      nameFi: '1. kyu',
    },
    {
      id: DAN,
      systemId: SYSTEM,
      level: 1,
      nameRomaji: 'Shodan',
      nameEn: '1st dan',
      nameSv: '1:a dan',
      nameFi: '1. dan',
    },
  ],
};

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <AppointGradingExaminerForm federation={FEDERATION} />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  appoint.mockReset().mockResolvedValue(undefined);
});

describe('<AppointGradingExaminerForm>', () => {
  it('prefills the cap with the member’s latest rank and appoints', async () => {
    const user = userEvent.setup();
    renderIt();
    expect(screen.getByRole('button', { name: 'Appoint' })).toBeDisabled();
    await user.click(screen.getByRole('combobox', { name: 'Member' }));
    await user.click(await screen.findByRole('option', { name: 'Kenji Sato' }));
    expect(screen.getByRole('combobox', { name: 'May grade up to' })).toHaveTextContent('Shodan');
    await user.click(screen.getByRole('button', { name: 'Appoint' }));
    await waitFor(() =>
      expect(appoint).toHaveBeenCalledWith({
        organisationId: FEDERATION.id,
        userId: 'u-1',
        maxRankId: DAN,
      }),
    );
  });

  it('leaves the cap to choose when the member has no grading', async () => {
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole('combobox', { name: 'Member' }));
    await user.click(await screen.findByRole('option', { name: 'Aiko Tanaka' }));
    expect(screen.getByRole('button', { name: 'Appoint' })).toBeDisabled();
  });
});
