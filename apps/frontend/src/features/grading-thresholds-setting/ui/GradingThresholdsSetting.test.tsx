import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GradingThresholdsSetting } from './GradingThresholdsSetting.js';

import type { Organisation } from '@/entities/organisation';

import i18n from '@/i18n';

const update = vi.hoisted(() => vi.fn());
const flag = vi.hoisted(() => ({ on: true }));
vi.mock('@/entities/organisation', async (orig) => ({
  ...(await orig<typeof import('@/entities/organisation')>()),
  useUpdateOrganisation: () => ({
    isPending: false,
    isError: false,
    mutate: (vars: { id: string; input: unknown }, cb: { onSuccess: () => void }) => {
      update(vars.id, vars.input);
      cb.onSuccess();
    },
  }),
}));
vi.mock('@/shared/lib/feature-flags', () => ({ useFeatureFlag: () => flag.on }));

const ORG: Organisation = {
  id: '11111111-1111-4111-8111-111111111111',
  parentId: null,
  type: 'national_federation',
  shortCode: 'STF',
  slug: null,
  country: 'SWE',
  nameEn: 'STF',
  nameSv: 'STF',
  nameFi: 'STF',
  nameJa: null,
  logoUrl: null,
  address: null,
  contactEmail: null,
  headInstructorId: null,
  gradingAgeBasis: null,
  gradingThresholds: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const renderIt = (org: Organisation) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <GradingThresholdsSetting organisation={org} />
      </I18nextProvider>
    </QueryClientProvider>,
  );

beforeEach(async () => {
  flag.on = true;
  update.mockReset();
  await i18n.changeLanguage('en');
});

describe('<GradingThresholdsSetting>', () => {
  it('renders nothing for a club, or while gradings are off', () => {
    const { unmount } = renderIt({ ...ORG, type: 'club' });
    expect(screen.queryByTestId('grading-thresholds-setting')).not.toBeInTheDocument();
    unmount();
    flag.on = false;
    renderIt(ORG);
    expect(screen.queryByTestId('grading-thresholds-setting')).not.toBeInTheDocument();
  });

  it('starts from STF’s thresholds and saves the federation’s own', async () => {
    renderIt(ORG);
    expect(screen.getByTestId('grading-thresholds-source')).toHaveTextContent('Not set here');
    expect(screen.getByLabelText('Pass from')).toHaveValue(81);
    expect(screen.getByLabelText('Two steps from')).toHaveValue(91);
    expect(screen.getByLabelText('Pass with conditions from')).toHaveValue(null);
    expect(
      screen.queryByRole('button', { name: 'Stop using own thresholds' }),
    ).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Pass with conditions from'), '75');
    await userEvent.click(screen.getByLabelText('Two steps only for kyu grades'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(update).toHaveBeenCalledWith(ORG.id, {
      gradingThresholds: {
        conditionalFrom: 75,
        passFrom: 81,
        doubleFrom: 91,
        doubleKyuOnly: false,
      },
    });
  });

  it('refuses thresholds out of order, in the reader’s language', async () => {
    renderIt(ORG);
    await userEvent.type(screen.getByLabelText('Pass with conditions from'), '85');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Pass with conditions must start below pass.',
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('goes back to the inherited thresholds', async () => {
    renderIt({ ...ORG, gradingThresholds: { ...STF_GRADING_THRESHOLDS, passFrom: 80 } });
    expect(screen.getByTestId('grading-thresholds-source')).toHaveTextContent('own thresholds');
    expect(screen.getByLabelText('Pass from')).toHaveValue(80);
    await userEvent.click(screen.getByRole('button', { name: 'Stop using own thresholds' }));
    expect(update).toHaveBeenCalledWith(ORG.id, { gradingThresholds: null });
  });
});
