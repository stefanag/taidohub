import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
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
  score: null,
  resultAt: null,
  resultByName: null,
  canReport: true,
  condition: null,
  twoStepRank: null,
  twoSteps: false,
  isGuest: false,
  approvedProtocol: null,
};

function renderIt(enrolment: GradingEnrolment, thresholds = STF_GRADING_THRESHOLDS) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <ReportGradingResult
          enrolment={enrolment}
          gradingDate="2027-03-14"
          thresholds={thresholds}
        />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  report.mockReset().mockResolvedValue(undefined);
});

describe('<ReportGradingResult>', () => {
  it('starts from the approved protocol’s score', () => {
    renderIt({
      ...ENROLMENT,
      score: null,
      approvedProtocol: { id: ENROLMENT.id, technicalScore: 93, writtenScore: null },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    expect(screen.getByLabelText('Score (0–100, optional)')).toHaveValue(93);
    expect(screen.getByTestId('score-from-protocol')).toBeInTheDocument();
  });

  it('suggests the result the score gives under the federation’s thresholds', () => {
    renderIt(ENROLMENT);
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    const score = screen.getByLabelText('Score (0–100, optional)');
    fireEvent.change(score, { target: { value: '80' } });
    expect(screen.getByRole('status')).toHaveTextContent('Suggested result: Failed');
    fireEvent.change(score, { target: { value: '81' } });
    expect(screen.getByRole('status')).toHaveTextContent('Suggested result: Passed');
    // Two steps only where the taidoka may pass two steps.
    fireEvent.change(score, { target: { value: '95' } });
    expect(screen.getByRole('status')).toHaveAttribute('data-suggestion', 'pass');
    fireEvent.change(score, { target: { value: '101' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('suggests two steps and lets the examiner pass the taidoka two steps', async () => {
    renderIt(
      {
        ...ENROLMENT,
        twoStepRank: {
          id: '33333333-3333-4333-8333-333333333333',
          systemId: ENROLMENT.rank.systemId,
          level: 4,
          nameRomaji: 'Yonkyu',
          nameEn: '4th kyu',
          nameSv: '4:e kyu',
          nameFi: '4. kyu',
        },
      },
      { ...STF_GRADING_THRESHOLDS, conditionalFrom: 75 },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    const score = screen.getByLabelText('Score (0–100, optional)');
    fireEvent.change(score, { target: { value: '76' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Suggested result: Passed with conditions',
    );
    expect(screen.queryByRole('button', { name: /two steps/ })).not.toBeInTheDocument();
    fireEvent.change(score, { target: { value: '95' } });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Suggested result: Passed, two steps possible',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Passed two steps, to Yonkyu — 4th kyu' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith({
        enrolmentId: ENROLMENT.id,
        input: { result: 'pass', score: 95, twoSteps: true },
      }),
    );
  });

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
        input: { result: 'pass', score: null },
      }),
    );
  });

  it('offers to correct a reported result, to the other one only', () => {
    renderIt({ ...ENROLMENT, result: 'pass', resultByName: 'Kenji Sato' });
    fireEvent.click(screen.getByRole('button', { name: 'Correct result' }));
    expect(screen.getByRole('button', { name: 'Passed' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Failed' })).toBeEnabled();
  });

  it('reports a pass with conditions, with what to redo and a deadline', async () => {
    renderIt(ENROLMENT);
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    fireEvent.click(screen.getByRole('button', { name: 'Passed with conditions…' }));
    const submit = screen.getByRole('button', { name: 'Passed with conditions' });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('What must be shown or redone'), {
      target: { value: 'Redo kata 2' },
    });
    const deadline = screen.getByLabelText('Deadline');
    expect(deadline).toHaveAttribute('min', '2027-03-14');
    fireEvent.change(deadline, { target: { value: '2027-04-30' } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith({
        enrolmentId: ENROLMENT.id,
        input: {
          result: 'conditional_pass',
          score: null,
          condition: { description: 'Redo kata 2', deadline: '2027-04-30' },
        },
      }),
    );
  });

  it('reports a score with the result, and refuses one outside 0–100', async () => {
    renderIt(ENROLMENT);
    fireEvent.click(screen.getByRole('button', { name: 'Report result' }));
    const score = screen.getByLabelText('Score (0–100, optional)');
    fireEvent.change(score, { target: { value: '101' } });
    expect(screen.getByRole('button', { name: 'Passed' })).toBeDisabled();
    fireEvent.change(score, { target: { value: '82' } });
    fireEvent.click(screen.getByRole('button', { name: 'Passed' }));
    await waitFor(() =>
      expect(report).toHaveBeenCalledWith({
        enrolmentId: ENROLMENT.id,
        input: { result: 'pass', score: 82 },
      }),
    );
  });
});
