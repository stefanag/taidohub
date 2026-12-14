import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
import { type GradingProtocolsResponse } from '@repo/contracts/grading-protocols';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import { RecordGradingProtocol } from './RecordGradingProtocol.js';

import {
  gradingProtocolKeys,
  registerProtocolChanges,
  useGradingProtocolsQuery,
} from '@/entities/grading-protocol';
import i18n from '@/i18n';
import { httpClient } from '@/shared/api';

const http = vi.mocked(httpClient);
const ID = '11111111-1111-4111-8111-111111111111';
const PROTOCOL_ID = '22222222-2222-4222-8222-222222222222';

function response(
  over: Partial<GradingProtocolsResponse> = {},
  protocol = {},
): GradingProtocolsResponse {
  return {
    enrolmentId: ID,
    eventId: ID,
    date: '2027-03-14',
    userName: 'Aiko',
    club: null,
    heldRank: null,
    rank: {
      id: ID,
      systemId: ID,
      level: 3,
      nameRomaji: 'Sankyu',
      nameEn: '3rd kyu',
      nameSv: '3:e kyu',
      nameFi: '3. kyu',
    },
    form: 'tai_in',
    formVersion: 'honin-2024.1',
    canRecord: true,
    canChangeForm: true,
    isHead: true,
    canApprove: false,
    approvedProtocolId: null,
    protocols: [
      {
        id: PROTOCOL_ID,
        enrolmentId: ID,
        examinerUserId: 'me',
        examinerName: 'Me',
        isHead: true,
        marks: [],
        score: { technical: 100, faults: 0, bySection: {} },
        notes: {},
        goodPoints: null,
        badPoints: null,
        generalComment: null,
        writtenScore: null,
        lockedAt: null,
        approvedAt: null,
        canEdit: true,
        updatedAt: '2027-03-14T10:00:00.000Z',
        ...protocol,
      },
    ],
    ...over,
  };
}

function Harness(): React.ReactElement | null {
  const { data } = useGradingProtocolsQuery(ID);
  if (!data) return null;
  return (
    <RecordGradingProtocol
      data={data}
      protocol={data.protocols[0]!}
      thresholds={STF_GRADING_THRESHOLDS}
      twoStepsPossible={false}
      others={data.protocols.slice(1)}
    />
  );
}

function renderIt(data: GradingProtocolsResponse) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  registerProtocolChanges(client);
  client.setQueryData(gradingProtocolKeys.forEnrolment(ID), data);
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <Harness />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const box = (key: string) =>
  document.querySelector<HTMLButtonElement>(`[data-checkpoint="${key}"]`)!;

beforeAll(() => {
  window.Element.prototype.hasPointerCapture = vi.fn() as never;
  window.Element.prototype.releasePointerCapture = vi.fn() as never;
  window.Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(async () => {
  await i18n.changeLanguage('en');
  http.mockReset().mockResolvedValue({ technical: 99, faults: 1, bySection: {} });
});

describe('<RecordGradingProtocol>', () => {
  it('marks and clears a fault, and the score follows at once', async () => {
    renderIt(response());
    expect(screen.getByTestId('protocol-score')).toHaveTextContent('100');
    await userEvent.click(box('kiso.rei.shui'));
    expect(box('kiso.rei.shui')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('protocol-score')).toHaveTextContent('99');
    expect(screen.getByText('1 fault')).toBeInTheDocument();
    await waitFor(() =>
      expect(http).toHaveBeenCalledWith(
        `/api/grading-protocols/${PROTOCOL_ID}/marks/kiso.rei.shui`,
        {
          method: 'PUT',
          body: { points: 1 },
        },
      ),
    );
    await userEvent.click(box('kiso.rei.shui'));
    expect(box('kiso.rei.shui')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('protocol-score')).toHaveTextContent('100');
    // Once nothing more waits, the protocol is fetched again; the clear went first.
    await waitFor(() =>
      expect(http).toHaveBeenCalledWith(
        `/api/grading-protocols/${PROTOCOL_ID}/marks/kiso.rei.shui`,
        { method: 'DELETE' },
      ),
    );
  });

  it('takes 1, then 2 points on a breathing method, then clears it', async () => {
    renderIt(response({ form: 'mei' }));
    const key = 'taiki.kyuho.muki_yutai';
    await userEvent.click(box(key));
    await userEvent.click(box(key));
    expect(box(key)).toHaveAttribute('data-points', '2');
    expect(screen.getByTestId('protocol-score')).toHaveTextContent('98');
    await userEvent.click(box(key));
    expect(box(key)).not.toHaveAttribute('data-points');
  });

  it('suggests the result from the live score', () => {
    const marks = [
      'kiso.rei.shui',
      'kiso.rei.sekaku',
      'kiso.rei.metsuke',
      'kiso.rei.zai',
      'kiso.rei.shosa',
    ];
    renderIt(
      response(
        {},
        {
          marks: [
            ...marks,
            ...['honte', 'soete', 'santen', 'sankatsu', 'wancho'].map((c) => `kiso.kamae.${c}`),
            ...['yoten', 'zenkei', 'kokei', 'shitsukaku', 'sokuko'].map(
              (c) => `kiso.tachikata.${c}`,
            ),
            ...['kisen', 'taigi', 'shudo', 'sokudo'].map((c) => `kiso.unsoku.${c}`),
          ].map((checkpointKey) => ({ checkpointKey, points: 1, copiedFromProtocolId: null })),
        },
      ),
    );
    expect(screen.getByTestId('protocol-score')).toHaveTextContent('81');
    expect(screen.getByTestId('protocol-suggestion')).toHaveTextContent('Suggested result: Passed');
  });

  it('saves a note on an item', async () => {
    http.mockResolvedValue(response().protocols[0]);
    renderIt(response());
    await userEvent.click(screen.getByRole('button', { name: 'Note: Reihō & shosa' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'Hands drift');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(http).toHaveBeenCalledWith(`/api/grading-protocols/${PROTOCOL_ID}`, {
        method: 'PATCH',
        body: { notes: { 'kiso.rei': 'Hands drift' } },
      }),
    );
  });

  it('shows a protocol that is done read-only', () => {
    renderIt(
      response({ canChangeForm: false }, { canEdit: false, lockedAt: '2027-03-14T11:00:00.000Z' }),
    );
    expect(box('kiso.rei.shui')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Mark protocol done' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Good points')).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Done');
  });

  it('shows the head examiner the other examiners’ faults, takes one over and approves', async () => {
    const OTHER = '33333333-3333-4333-8333-333333333333';
    const data = response({ canApprove: true });
    data.protocols.push({
      ...data.protocols[0]!,
      id: OTHER,
      examinerUserId: 'ex2',
      examinerName: 'Kenji Sato',
      isHead: false,
      canEdit: false,
      marks: [{ checkpointKey: 'kiso.rei.metsuke', points: 1, copiedFromProtocolId: null }],
      score: { technical: 99, faults: 1, bySection: {} },
      goodPoints: 'Good stances',
    });
    renderIt(data);
    expect(screen.getByTestId('examiner-legend')).toHaveTextContent('Kenji Sato');
    expect(document.querySelector('[data-overlays="kiso.rei.metsuke"]')).toHaveTextContent('KS');
    expect(screen.getByText('Good stances')).toBeInTheDocument();

    await userEvent.click(box('kiso.rei.metsuke'));
    await waitFor(() =>
      expect(http).toHaveBeenCalledWith(
        `/api/grading-protocols/${PROTOCOL_ID}/marks/kiso.rei.metsuke`,
        { method: 'PUT', body: { points: 1, copiedFrom: OTHER } },
      ),
    );
    await userEvent.click(screen.getByLabelText('Show on the checklist'));
    expect(document.querySelector('[data-overlays]')).toBeNull();

    http.mockResolvedValue({ ...data, canApprove: false, approvedProtocolId: PROTOCOL_ID });
    await userEvent.click(screen.getByRole('button', { name: 'Approve protocol' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve protocol' }),
    );
    await waitFor(() =>
      expect(http).toHaveBeenLastCalledWith(`/api/grading-protocols/${PROTOCOL_ID}/approve`, {
        method: 'POST',
      }),
    );
  });
});
