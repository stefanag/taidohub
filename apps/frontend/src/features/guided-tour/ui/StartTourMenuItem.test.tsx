import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NO_ROLES, type TourAudience } from '../model/tours.js';

import { StartTourMenuItem } from './StartTourMenuItem.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/shared/ui';

const { start } = vi.hoisted(() => ({ start: vi.fn() }));
vi.mock('../model/use-guided-tour.js', () => ({
  useGuidedTour: () => ({ start }),
  useTourFlags: () => ({ 'grading-events': true, help: true }),
}));

async function openMenu(audience: TourAudience, onStart = vi.fn()) {
  render(
    <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, 'guided-tour': true }}>
      <I18nextProvider i18n={i18n}>
        <DropdownMenu>
          <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <StartTourMenuItem audience={audience} onStart={onStart} />
          </DropdownMenuContent>
        </DropdownMenu>
      </I18nextProvider>
    </FeatureFlagsProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
  return onStart;
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  start.mockReset();
});

describe('<StartTourMenuItem>', () => {
  it('starts getting started directly when that is the only tour', async () => {
    const onStart = await openMenu(NO_ROLES);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Tour' }));
    expect(onStart).toHaveBeenCalled();
    expect(start).toHaveBeenCalledWith('getting-started');
  });

  it('lists the tours for the user’s roles in a submenu', async () => {
    const onStart = await openMenu({ ...NO_ROLES, isInstructor: true, isClubAdmin: true });
    await userEvent.click(screen.getByRole('menuitem', { name: 'Tour' }));
    const names = (await screen.findAllByRole('menuitem'))
      .map((item) => item.textContent)
      .filter((name) => name !== 'Tour');
    expect(names).toEqual(['Getting started', 'Instructor and examiner', 'Club']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Club' }));
    expect(onStart).toHaveBeenCalled();
    expect(start).toHaveBeenCalledWith('club');
  });
});
