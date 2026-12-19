import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GradingGuestEnrolmentPage } from './GradingGuestEnrolmentPage.js';

import i18n from '@/i18n';
import { HttpError } from '@/shared/api';

const s = vi.hoisted(() => ({ form: vi.fn(), apply: vi.fn() }));

vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return {
    ...actual,
    getGuestForm: (...args: unknown[]) => s.form(...args),
    applyAsGuest: (args: unknown) => s.apply(args),
  };
});
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/register">{children}</a>,
}));

const RANK = (id: string, name: string, level: number) => ({
  id,
  systemId: 'sys',
  level,
  nameRomaji: name,
  nameEn: name,
  nameSv: name,
  nameFi: name,
});
const FORM = {
  event: {
    id: 'e1',
    title: 'Spring grading',
    date: '2027-03-14',
    startsAt: '10:00',
    location: 'Stockholm',
    organiser: { nameEn: 'NF', nameSv: 'NF', nameFi: 'NF' },
  },
  ranks: [RANK('r2', '2 kyu', 2)],
  ladder: [RANK('r3', '3 kyu', 3), RANK('r2', '2 kyu', 2)],
  clubs: [{ id: 'c1', nameEn: 'Club A', nameSv: 'Klubb A', nameFi: 'Seura A' }],
  enrolmentClosesOn: null,
  privacy: null,
};

function renderIt() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nextProvider i18n={i18n}>
        <GradingGuestEnrolmentPage token="tok" />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('GradingGuestEnrolmentPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    s.form.mockReset().mockResolvedValue(FORM);
    s.apply.mockReset().mockResolvedValue({ status: 'confirmation_sent' });
  });

  it('says the link is not valid when the grading takes no enrolments', async () => {
    s.form.mockRejectedValue(new HttpError(404, { code: 'GUEST_LINK_INVALID', message: 'x' }));
    renderIt();
    expect(await screen.findByRole('alert')).toHaveTextContent(/not valid/);
  });

  it('asks for every field, then sends the application and says to check the email', async () => {
    renderIt();
    await screen.findByText('Spring grading');
    fireEvent.click(screen.getByRole('button', { name: 'Enrol' }));
    expect(await screen.findByText('Fill in every field.')).toBeInTheDocument();
    expect(s.apply).not.toHaveBeenCalled();

    fill('First name', 'Aiko');
    fill('Last name', 'Tanaka');
    fill('Date of birth', '2010-05-17');
    fill('Sex', 'F');
    fill('Club', 'c1');
    fill('Rank you hold now', 'r3');
    fill('Email', 'aiko@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Enrol' }));
    await waitFor(() =>
      expect(s.apply).toHaveBeenCalledWith({
        token: 'tok',
        input: {
          firstName: 'Aiko',
          lastName: 'Tanaka',
          birthDate: '2010-05-17',
          sex: 'F',
          clubId: 'c1',
          heldRankId: 'r3',
          rankId: 'r2',
          email: 'aiko@example.com',
          locale: 'en',
          privacyVersionId: null,
        },
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('aiko@example.com');
  });

  it('refuses a taidoka under 13 before sending', async () => {
    renderIt();
    await screen.findByText('Spring grading');
    fill('First name', 'Bo');
    fill('Last name', 'Ek');
    fill('Date of birth', `${new Date().getFullYear() - 8}-01-01`);
    fill('Sex', 'M');
    fill('Club', 'c1');
    fill('Email', 'bo@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Enrol' }));
    expect(await screen.findByText(/at least 13/)).toBeInTheDocument();
    expect(s.apply).not.toHaveBeenCalled();
  });
});
