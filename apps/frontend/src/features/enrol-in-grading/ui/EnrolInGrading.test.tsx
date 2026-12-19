import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EnrolInGrading } from './EnrolInGrading.js';

import type { GradingEvent } from '@/entities/grading-event';
import i18n from '@/i18n';

const enrol = vi.fn();
const withdraw = vi.fn();

vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return {
    ...actual,
    enrolInGradingEvent: (args: unknown) => enrol(args),
    withdrawGradingEnrolment: (args: unknown) => withdraw(args),
  };
});

const RANK = {
  id: '11111111-1111-4111-8111-111111111111',
  systemId: '22222222-2222-4222-8222-222222222222',
  level: 6,
  nameRomaji: 'Go kyu',
  nameEn: '5th kyu',
  nameSv: '5:e kyu',
  nameFi: '5. kyu',
};

const EVENT: GradingEvent = {
  id: '33333333-3333-4333-8333-333333333333',
  organisation: {
    id: '44444444-4444-4444-8444-444444444444',
    type: 'club',
    nameEn: 'Stockholm',
    nameSv: 'Stockholm',
    nameFi: 'Tukholma',
  },
  date: '2027-03-14',
  startsAt: '10:00',
  location: 'Dojo',
  title: null,
  notes: null,
  enrolmentClosesOn: null,
  status: 'published',
  ranks: [RANK],
  enrolmentOpen: true,
  myEnrolment: null,
  suggestedRankId: RANK.id,
  heldRankIds: [],
  canEnrolSelf: true,
  canEnrolOthers: false,
  canManage: false,
  enrolmentCount: 0,
};

function renderIt(event: GradingEvent, compact = false) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <EnrolInGrading event={event} compact={compact} />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  enrol.mockReset().mockResolvedValue(undefined);
  withdraw.mockReset().mockResolvedValue(undefined);
});

describe('<EnrolInGrading>', () => {
  it('enrols with the suggested rank preselected', async () => {
    renderIt(EVENT);
    fireEvent.click(screen.getByRole('button', { name: 'Enrol' }));
    await waitFor(() =>
      expect(enrol).toHaveBeenCalledWith({ eventId: EVENT.id, input: { rankId: RANK.id } }),
    );
  });

  it('shows the enrolment and offers no enrolment when already enrolled', () => {
    renderIt(
      {
        ...EVENT,
        canEnrolSelf: false,
        myEnrolment: {
          id: '55555555-5555-4555-8555-555555555555',
          userId: 'u-1',
          userName: 'Me',
          club: null,
          rank: RANK,
          enrolledByUserId: 'u-1',
          enrolledAt: '2027-01-01T00:00:00.000Z',
          canWithdraw: true,
          result: null,
          score: null,
          resultAt: null,
          resultByName: null,
          canReport: false,
          condition: null,
          twoStepRank: null,
          twoSteps: false,
          isGuest: false,
          approvedProtocol: null,
        },
      },
      true,
    );
    expect(screen.getByTestId('grading-enrolled')).toHaveTextContent('Enrolled (Go kyu — 5th kyu)');
    expect(screen.queryByRole('button', { name: 'Enrol' })).not.toBeInTheDocument();
    // The compact (dashboard) variant leaves withdrawing to the grading page.
    expect(screen.queryByRole('button', { name: 'Withdraw' })).not.toBeInTheDocument();
  });

  it('says why enrolment is not possible', () => {
    const closed = renderIt({ ...EVENT, canEnrolSelf: false, enrolmentOpen: false });
    expect(screen.getByTestId('grading-cannot-enrol')).toHaveTextContent('Enrolment is closed.');
    closed.unmount();
    renderIt({ ...EVENT, canEnrolSelf: false, status: 'cancelled', enrolmentOpen: false });
    expect(screen.getByTestId('grading-cannot-enrol')).toHaveTextContent(
      'The grading is cancelled.',
    );
  });

  it('does not offer a rank the taidoka already holds', () => {
    const NEXT = { ...RANK, id: '66666666-6666-4666-8666-666666666666', nameRomaji: 'Yonkyu' };
    const { unmount } = renderIt({
      ...EVENT,
      ranks: [RANK, NEXT],
      heldRankIds: [RANK.id],
      suggestedRankId: null,
    });
    // Only the rank left is offered, so it is preselected.
    expect(screen.getByRole('combobox', { name: 'Rank to grade to' })).toHaveTextContent('Yonkyu');
    unmount();
    renderIt({ ...EVENT, heldRankIds: [RANK.id], canEnrolSelf: false, suggestedRankId: null });
    expect(screen.getByTestId('grading-cannot-enrol')).toHaveTextContent(
      'You already hold every rank this grading offers, or a higher one.',
    );
  });
});
