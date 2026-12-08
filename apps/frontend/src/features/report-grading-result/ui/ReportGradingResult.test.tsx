import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ReportGradingResult } from './ReportGradingResult.js';

import type { GradingEnrolment } from '@/entities/grading-event';

import i18n from '@/i18n';

const report = vi.fn();

vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return { ...actual, reportGradingResult: (args: unknown) => report(args) };
});

const ENROLMENT: GradingEnrolment = {
  id: '55555555-5555-4555-8555-555555555555',
  userId: 'u-1',
  userName: 'Aiko Tanaka',
  club: null,
  rank: {
    id: '11111111-1111-4111-8111-111111111111',
    systemId: '22222222-2222-4222-8222-222222222222',
    level: 5,
    nameRomaji: 'Gokyu',
    nameEn: '5th kyu',
    nameSv: '5:e kyu',
    nameFi: '5. kyu',
  },
  enrolledByUserId: 'u-1',
  enrolledAt: '2027-01-01T00:00:00.000Z',
  canWithdraw: false,
  result: null,
  resultAt: null,
  resultByName: null,
  canReport: true,
};

function renderIt(enrolment: GradingEnrolment) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <ReportGradingResult enrolment={enrolment} />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  report.mockReset().mockResolvedValue(undefined);
});

describe('<ReportGradingResult>', () => {
  it('says what a pass does, then reports it', async () => {
    renderIt(ENROLMENT);
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'A pass registers Gokyu — 5th kyu on Aiko Tanaka at once',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Passed' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith({
        enrolmentId: ENROLMENT.id,
        input: { result: 'pass' },
      }),
    );
  });

  it('offers to correct a reported result, to the other one only', () => {
    renderIt({ ...ENROLMENT, result: 'pass', resultByName: 'Kenji Sato' });
    fireEvent.click(screen.getByRole('button', { name: 'Correct result' }));
    expect(screen.getByRole('button', { name: 'Passed' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Failed' })).toBeEnabled();
  });
});
