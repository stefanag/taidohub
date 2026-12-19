import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GuestApplicationsCard } from './GuestApplicationsCard.js';

import type { GradingGuestApplication } from '@/entities/grading-event';

import i18n from '@/i18n';

const s = vi.hoisted(() => ({
  rows: [] as unknown[],
  decide: vi.fn(),
}));

vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return {
    ...actual,
    useGuestApplicationsQuery: () => ({ isPending: false, isError: false, data: s.rows }),
    decideGuestApplication: (args: unknown) => s.decide(args),
  };
});

const RANK = {
  id: '11111111-1111-4111-8111-111111111111',
  systemId: '22222222-2222-4222-8222-222222222222',
  level: 2,
  nameRomaji: 'Ni-kyu',
  nameEn: '2nd kyu',
  nameSv: '2:a kyu',
  nameFi: '2. kyu',
};
const app = (over: Partial<GradingGuestApplication>): GradingGuestApplication => ({
  id: 'a1',
  status: 'pending',
  firstName: 'Aiko',
  lastName: 'Tanaka',
  birthDate: '2010-05-17',
  sex: 'F',
  club: { id: 'c1', nameEn: 'Club A', nameSv: 'Klubb A', nameFi: 'Seura A' },
  heldRank: null,
  rank: RANK,
  email: 'aiko@example.com',
  createdAt: '2027-03-01T10:00:00.000Z',
  confirmedAt: '2027-03-01T10:05:00.000Z',
  decidedAt: null,
  decidedByName: null,
  enrolmentId: null,
  resultMailFailed: false,
  ...over,
});

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <GuestApplicationsCard eventId="e1" />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('GuestApplicationsCard', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    s.decide.mockReset().mockResolvedValue(app({ status: 'approved' }));
  });

  it('shows nothing while no guest has applied', () => {
    s.rows = [];
    const { container } = renderIt();
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a pending guest with what the report needs, and approves', async () => {
    s.rows = [app({})];
    renderIt();
    expect(screen.getByText('Guest enrolments (1 waiting)')).toBeInTheDocument();
    expect(screen.getByText(/aiko@example\.com/)).toBeInTheDocument();
    expect(screen.getByText(/Club A/)).toBeInTheDocument();
    expect(screen.getByText(/^Holds No rank yet, grades to /)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() =>
      expect(s.decide).toHaveBeenCalledWith({
        eventId: 'e1',
        applicationId: 'a1',
        action: 'approve',
      }),
    );
  });

  it('lists decided guests and offers to resend a failed result mail', async () => {
    s.rows = [app({ status: 'approved', decidedByName: 'Ex', resultMailFailed: true })];
    renderIt();
    expect(screen.getByText('No guest enrolments wait for approval.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('1 decided'));
    fireEvent.click(screen.getByRole('button', { name: 'Send the result again' }));
    await waitFor(() =>
      expect(s.decide).toHaveBeenCalledWith({
        eventId: 'e1',
        applicationId: 'a1',
        action: 'resend-result',
      }),
    );
  });
});
