import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GradingChecklistPage } from './GradingChecklistPage.js';

import i18n from '@/i18n';

const params = vi.hoisted(() => ({ form: 'tai_in' as string }));
const flag = vi.hoisted(() => ({ on: true }));

vi.mock('@tanstack/react-router', () => ({
  useParams: () => params,
  Link: ({
    children,
    params: p,
    onClick,
    ...rest
  }: { children: React.ReactNode; params: { form: string }; onClick?: () => void } & Record<
    string,
    unknown
  >) => (
    <a
      href={`/gradings/checklists/${p.form}`}
      onClick={onClick}
      aria-current={rest['aria-current'] as 'page' | undefined}
    >
      {children}
    </a>
  ),
}));
vi.mock('@/shared/lib/feature-flags', () => ({ useFeatureFlag: () => flag.on }));

const renderIt = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>
        <GradingChecklistPage />
      </I18nextProvider>
    </QueryClientProvider>,
  );

/** A check point's button, by key; its accessible name must match `name`. */
function checkpoint(key: string, name: RegExp): HTMLElement {
  const button = screen
    .getAllByRole('button', { name })
    .find((b) => b.getAttribute('data-checkpoint') === key);
  expect(button).toBeDefined();
  return button!;
}

beforeEach(async () => {
  params.form = 'tai_in';
  flag.on = true;
  await i18n.changeLanguage('en');
});

describe('<GradingChecklistPage>', () => {
  it('shows the form’s sections, with Sōtai gihō last on -tai/-in', () => {
    renderIt();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'I Kiso dōsa',
      'II Kihon gihō',
      'III Hōkei no shosa',
      'IV Sōtai gihō',
    ]);
    expect(screen.getByRole('link', { name: '-tai / -in hokei' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows the breathing methods and their scoring on -mei', () => {
    params.form = 'mei';
    renderIt();
    expect(screen.getByRole('heading', { name: 'VI Taiki kyūhō' })).toBeInTheDocument();
    expect(screen.getByText('1–2 points per method, at most 20 in total')).toBeInTheDocument();
  });

  it('opens the explanation of a tapped check point, with its photos', async () => {
    renderIt();
    await userEvent.click(checkpoint('kiso.rei.shui', /^Hand position ?– ?Shui$/));
    const sheet = await screen.findByTestId('explanation-sheet');
    expect(within(sheet).getByRole('heading', { name: /Shui/ })).toBeInTheDocument();
    expect(await within(sheet).findByTestId('explanation-text')).toHaveTextContent(
      'one fist length',
    );
    expect(
      within(sheet).getByRole('img', { name: 'Photo 3 – Fault – stiff shoulders' }),
    ).toHaveAttribute('src', '/checklists/i-photo-03.webp');
  });

  it('explains in Swedish, an approved translation, without a note', async () => {
    await i18n.changeLanguage('sv');
    renderIt();
    await userEvent.click(checkpoint('kiso.rei.shui', /^Handposition ?– ?Shui$/));
    const sheet = await screen.findByTestId('explanation-sheet');
    expect(await within(sheet).findByTestId('explanation-text')).toHaveTextContent(
      'en knytnäve framför höger knä',
    );
    expect(
      within(sheet).queryByText('Översättningen är inte granskad ännu.'),
    ).not.toBeInTheDocument();
    expect(within(sheet).queryByText(/visas därför på engelska/)).not.toBeInTheDocument();
    expect(
      within(sheet).getByRole('img', { name: 'Foto 3 – Fel – spända axlar' }),
    ).toBeInTheDocument();
  });

  it('explains in Finnish and says the translation is not reviewed yet', async () => {
    await i18n.changeLanguage('fi');
    renderIt();
    await userEvent.click(checkpoint('kiso.rei.shui', /Shui$/));
    const sheet = await screen.findByTestId('explanation-sheet');
    expect(
      await within(sheet).findByText('Käännöstä ei ole vielä tarkistettu.'),
    ).toBeInTheDocument();
  });

  it('says so for an unknown form, and when gradings are off', () => {
    params.form = 'nope';
    const { unmount } = renderIt();
    expect(screen.getByRole('alert')).toHaveTextContent('There is no such checklist.');
    unmount();
    flag.on = false;
    renderIt();
    expect(screen.queryByTestId('checklist-grid')).not.toBeInTheDocument();
  });
});
