import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InstallAppMenuItem } from './InstallAppMenuItem.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';
import { setInstallPrompt, type InstallPromptEvent } from '@/shared/lib/pwa';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/shared/ui';

vi.mock('@tanstack/react-router', () => ({
  Link: React.forwardRef<
    HTMLAnchorElement,
    { params: { slug: string }; children: React.ReactNode }
  >(function Link({ params, children, ...rest }, ref) {
    return (
      <a ref={ref} href={`/help/${params.slug}`} {...rest}>
        {children}
      </a>
    );
  }),
}));

function standalone(installed: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: installed && query.includes('standalone'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function openMenu(help = true) {
  render(
    <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, help }}>
      <I18nextProvider i18n={i18n}>
        <DropdownMenu>
          <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <InstallAppMenuItem />
          </DropdownMenuContent>
        </DropdownMenu>
      </I18nextProvider>
    </FeatureFlagsProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }));
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  standalone(false);
});

afterEach(() => {
  act(() => setInstallPrompt(null));
  vi.unstubAllGlobals();
});

describe('<InstallAppMenuItem>', () => {
  it('opens the browser’s install prompt where there is one, once', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    act(() => setInstallPrompt({ prompt } as unknown as InstallPromptEvent));
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Install the app' }));
    expect(prompt).toHaveBeenCalledTimes(1);
  });

  it('links to the help article where the browser has no prompt', async () => {
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Install the app' })).toHaveAttribute(
      'href',
      '/help/install-app',
    );
  });

  it('is hidden with neither a prompt nor help', async () => {
    await openMenu(false);
    expect(screen.queryByRole('menuitem', { name: 'Install the app' })).toBeNull();
  });

  it('is hidden when the app already runs installed', async () => {
    standalone(true);
    act(() => setInstallPrompt({ prompt: vi.fn() } as unknown as InstallPromptEvent));
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Install the app' })).toBeNull();
  });
});
