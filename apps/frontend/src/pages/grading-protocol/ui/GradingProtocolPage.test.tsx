import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
import { type GradingProtocolsResponse } from '@repo/contracts/grading-protocols';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GradingProtocolPage } from './GradingProtocolPage.js';

import { gradingEventKeys } from '@/entities/grading-event';
import { gradingProtocolKeys } from '@/entities/grading-protocol';
import i18n from '@/i18n';
import { httpClient } from '@/shared/api';

const ID = '11111111-1111-4111-8111-111111111111';

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ eventId: ID, enrolmentId: ID }),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock('@/shared/lib/feature-flags', () => ({ useFeatureFlag: () => true }));
vi.mock('@/features/auth-by-email', () => ({
  useSession: () => ({ data: { user: { id: 'me' } } }),
}));
vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

const RANK = {
  id: ID,
  systemId: ID,
  level: 5,
  nameRomaji: 'Gokyu',
  nameEn: '5th kyu',
  nameSv: '5:e kyu',
  nameFi: '5. kyu',
};
const DATA: GradingProtocolsResponse = {
  enrolmentId: ID,
  eventId: ID,
  date: '2027-03-14',
  userName: 'Aiko Tanaka',
  club: { nameEn: 'Stockholm Taido', nameSv: 'Stockholms Taido', nameFi: 'Tukholman Taido' },
  heldRank: null,
  rank: RANK,
  form: 'tai_in',
  formVersion: 'honin-2024.1',
  canRecord: true,
  canChangeForm: true,
  isHead: true,
  canApprove: false,
  approvedProtocolId: null,
  protocols: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      enrolmentId: ID,
      examinerUserId: 'other',
      examinerName: 'Kenji Sato',
      isHead: true,
      marks: [],
      score: { technical: 96, faults: 4, bySection: {} },
      notes: {},
      goodPoints: null,
      badPoints: null,
      generalComment: null,
      writtenScore: null,
      lockedAt: null,
      approvedAt: null,
      canEdit: false,
      updatedAt: '2027-03-14T10:00:00.000Z',
    },
  ],
};

function renderIt(
  data: GradingProtocolsResponse,
  enrolment: Record<string, unknown> = {},
  event: Record<string, unknown> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(gradingProtocolKeys.forEnrolment(ID), data);
  client.setQueryData(gradingEventKeys.one(ID), {
    enrolments: [{ id: ID, twoStepRank: null, ...enrolment }],
    gradingThresholds: STF_GRADING_THRESHOLDS,
    ...event,
  });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <GradingProtocolPage />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  vi.mocked(httpClient).mockReset();
});

describe('<GradingProtocolPage>', () => {
  it('shows the enrolment, the other examiners’ scores and lets an examiner start', async () => {
    vi.mocked(httpClient).mockResolvedValue({
      ...DATA,
      protocols: [
        ...DATA.protocols,
        {
          ...DATA.protocols[0]!,
          id: ID,
          examinerUserId: 'me',
          examinerName: 'Me',
          isHead: false,
          canEdit: true,
          score: { technical: 100, faults: 0, bySection: {} },
        },
      ],
    });
    renderIt(DATA);
    expect(screen.getByRole('heading', { name: 'Protocol: Aiko Tanaka' })).toBeInTheDocument();
    expect(screen.getByTestId('protocol-header')).toHaveTextContent('Stockholm Taido');
    expect(screen.getByTestId('other-protocols')).toHaveTextContent('Kenji Sato');
    expect(screen.getByTestId('other-protocols')).toHaveTextContent('96 points, 4 faults');
    await userEvent.click(screen.getByRole('button', { name: 'Start protocol' }));
    expect(await screen.findByTestId('record-protocol')).toBeInTheDocument();
    await waitFor(() =>
      expect(httpClient).toHaveBeenCalledWith(`/api/grading-enrolments/${ID}/protocols`, {
        method: 'POST',
      }),
    );
  });

  it('says so when the caller does not record', () => {
    renderIt({ ...DATA, canRecord: false });
    expect(screen.queryByRole('button', { name: 'Start protocol' })).not.toBeInTheDocument();
    expect(screen.getByText('You do not record a protocol of this grading.')).toBeInTheDocument();
  });

  it('offers the result only once the grading has the approved protocol', () => {
    const approved = {
      ...DATA.protocols[0]!,
      examinerUserId: 'me',
      approvedAt: '2027-03-14T12:00:00.000Z',
      lockedAt: '2027-03-14T12:00:00.000Z',
    };
    const data = { ...DATA, approvedProtocolId: approved.id, protocols: [approved] };
    const enrolment = { canReport: true, score: null, result: null, rank: RANK };
    // The protocols say approved, but the reloaded grading has not arrived:
    // the dialog would start without the protocol's score.
    const stale = renderIt(data, { ...enrolment, approvedProtocol: null });
    expect(screen.queryByRole('button', { name: 'Report result' })).not.toBeInTheDocument();
    stale.unmount();
    renderIt(data, {
      ...enrolment,
      approvedProtocol: { id: approved.id, technicalScore: 96, writtenScore: null },
    });
    expect(screen.getByRole('button', { name: 'Report result' })).toBeInTheDocument();
  });

  it('lets the taidoka read the approved protocol with explanations', async () => {
    const approved = {
      ...DATA.protocols[0]!,
      marks: [{ checkpointKey: 'kiso.rei.shui', points: 1, copiedFromProtocolId: null }],
      approvedAt: '2027-03-14T12:00:00.000Z',
      lockedAt: '2027-03-14T12:00:00.000Z',
      goodPoints: 'Strong kiai',
      notes: { 'kiso.rei': 'Hands drift' },
    };
    renderIt({
      ...DATA,
      canRecord: false,
      canChangeForm: false,
      isHead: false,
      approvedProtocolId: approved.id,
      protocols: [approved],
    });
    expect(screen.getByRole('heading', { name: 'Protocol by Kenji Sato' })).toBeInTheDocument();
    expect(screen.getByText('Strong kiai')).toBeInTheDocument();
    expect(screen.getByText(/Hands drift/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start protocol' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('other-protocols')).not.toBeInTheDocument();
    const fault = document.querySelector<HTMLButtonElement>('[data-checkpoint="kiso.rei.shui"]')!;
    expect(fault).toHaveAttribute('data-points', '1');
    await userEvent.click(fault);
    expect(await screen.findByTestId('explanation-sheet')).toBeInTheDocument();
  });

  describe('previous and next taidoka', () => {
    const enrolment = (id: string, userName: string, userId = id) => ({
      id,
      userId,
      userName,
      twoStepRank: null,
      approvedProtocol: null,
    });
    const A = '33333333-3333-4333-8333-333333333333';
    const B = '44444444-4444-4444-8444-444444444444';
    const MINE = '55555555-5555-4555-8555-555555555555';

    it('links the taidoka before and after, skipping the examiner’s own enrolment', () => {
      vi.mocked(httpClient).mockResolvedValue(DATA);
      renderIt(
        DATA,
        {},
        {
          id: ID,
          isExaminer: true,
          enrolments: [
            enrolment(A, 'Bo Berg'),
            enrolment(MINE, 'Me', 'me'),
            enrolment(ID, 'Aiko Tanaka'),
            enrolment(B, 'Kenji Sato'),
          ],
        },
      );
      const nav = screen.getByRole('navigation', { name: 'Taidoka at this grading' });
      expect(nav).toHaveTextContent('Previous: Bo Berg');
      expect(nav).toHaveTextContent('Next: Kenji Sato');
    });

    it('has no previous link for the first taidoka', () => {
      vi.mocked(httpClient).mockResolvedValue(DATA);
      renderIt(
        DATA,
        {},
        {
          id: ID,
          isExaminer: true,
          enrolments: [enrolment(ID, 'Aiko Tanaka'), enrolment(B, 'Kenji Sato')],
        },
      );
      const nav = screen.getByRole('navigation', { name: 'Taidoka at this grading' });
      expect(nav).not.toHaveTextContent('Previous');
      expect(nav).toHaveTextContent('Next: Kenji Sato');
    });

    it('is left out when there is no other protocol to open', () => {
      vi.mocked(httpClient).mockResolvedValue(DATA);
      renderIt(
        DATA,
        {},
        {
          id: ID,
          isExaminer: false,
          enrolments: [enrolment(ID, 'Aiko Tanaka'), enrolment(B, 'Kenji Sato')],
        },
      );
      expect(
        screen.queryByRole('navigation', { name: 'Taidoka at this grading' }),
      ).not.toBeInTheDocument();
    });
  });
});
