import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClubSbkIdSetting } from './ClubSbkIdSetting.js';
import { FederationClubsSbkIds } from './FederationClubsSbkIds.js';

import type { Organisation } from '@/entities/organisation';

import { HttpError } from '@/shared/api';

const h = vi.hoisted(() => ({
  setSbkId: vi.fn(),
  listClubsBelow: vi.fn(),
}));
vi.mock('@/entities/organisation/api/organisation.api.js', async (orig) => ({
  ...(await orig<object>()),
  setOrganisationSbkId: h.setSbkId,
  listClubsBelow: h.listClubsBelow,
}));

const CLUB: Organisation = {
  id: '22222222-2222-4222-8222-222222222222',
  parentId: '11111111-1111-4111-8111-111111111111',
  type: 'club',
  shortCode: 'STK',
  slug: null,
  country: 'SWE',
  nameEn: 'Stockholm Taido',
  nameSv: 'Stockholms Taidoklubb',
  nameFi: 'Tukholman Taido',
  nameJa: null,
  logoUrl: null,
  address: null,
  contactEmail: null,
  headInstructorId: null,
  gradingAgeBasis: null,
  gradingThresholds: null,
  sbkId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const FEDERATION: Organisation = {
  ...CLUB,
  id: CLUB.parentId!,
  parentId: null,
  type: 'national_federation',
  shortCode: 'STF',
  nameEn: 'Swedish Taido Federation',
};

function renderIt(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  h.setSbkId.mockReset().mockImplementation(async (_id: string, sbkId: string | null) => ({
    ...CLUB,
    sbkId,
  }));
  h.listClubsBelow.mockReset();
});

describe('<ClubSbkIdSetting>', () => {
  it('renders nothing for a federation or a club outside Sweden', () => {
    expect(
      renderIt(<ClubSbkIdSetting organisation={FEDERATION} />).container,
    ).toBeEmptyDOMElement();
    expect(
      renderIt(<ClubSbkIdSetting organisation={{ ...CLUB, country: 'FIN' }} />).container,
    ).toBeEmptyDOMElement();
  });

  it('saves a trimmed number and says so', async () => {
    const user = userEvent.setup();
    renderIt(<ClubSbkIdSetting organisation={CLUB} />);
    expect(screen.getByRole('heading', { name: 'SB&K ID' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'SB&K ID' }), ' 1400 ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.setSbkId).toHaveBeenCalledWith(CLUB.id, '1400'));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
  });

  it('refuses anything but 1–6 digits before sending', async () => {
    const user = userEvent.setup();
    renderIt(<ClubSbkIdSetting organisation={CLUB} />);
    await user.type(screen.getByRole('textbox', { name: 'SB&K ID' }), '12a');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('1–6 digits');
    expect(h.setSbkId).not.toHaveBeenCalled();
  });

  it('removes the number when the field is emptied', async () => {
    const user = userEvent.setup();
    renderIt(<ClubSbkIdSetting organisation={{ ...CLUB, sbkId: '27' }} />);
    await user.clear(screen.getByRole('textbox', { name: 'SB&K ID' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(h.setSbkId).toHaveBeenCalledWith(CLUB.id, null));
  });

  it('names the club that already has the number', async () => {
    h.setSbkId.mockRejectedValue(
      new HttpError(409, {
        code: 'SBK_ID_TAKEN',
        message: 'taken',
        params: { club: 'Göteborgs Taido' },
      }),
    );
    const user = userEvent.setup();
    renderIt(<ClubSbkIdSetting organisation={CLUB} />);
    await user.type(screen.getByRole('textbox', { name: 'SB&K ID' }), '748');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Göteborgs Taido already has this SB&K ID.',
    );
  });
});

describe('<FederationClubsSbkIds>', () => {
  it('lists the Swedish clubs below the federation, each editable', async () => {
    h.listClubsBelow.mockResolvedValue({
      data: [
        { ...CLUB, sbkId: '1400' },
        {
          ...CLUB,
          id: '33333333-3333-4333-8333-333333333333',
          nameEn: 'Helsinki Taido',
          country: 'FIN',
        },
      ],
    });
    renderIt(<FederationClubsSbkIds federation={FEDERATION} />);
    const field = await screen.findByLabelText('SB&K ID for Stockholm Taido');
    expect(field).toHaveValue('1400');
    expect(screen.getAllByTestId('federation-club-sbk-id')).toHaveLength(1);
    expect(h.listClubsBelow).toHaveBeenCalledWith(FEDERATION.id);
  });

  it('renders nothing for a club, or a federation without Swedish clubs', async () => {
    expect(renderIt(<FederationClubsSbkIds federation={CLUB} />).container).toBeEmptyDOMElement();
    expect(h.listClubsBelow).not.toHaveBeenCalled();
    h.listClubsBelow.mockResolvedValue({ data: [] });
    const { container } = renderIt(<FederationClubsSbkIds federation={FEDERATION} />);
    await waitFor(() => expect(h.listClubsBelow).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
