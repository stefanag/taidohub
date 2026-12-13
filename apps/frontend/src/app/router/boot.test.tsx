import { act, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BootFallback } from './boot.js';

import i18n from '@/i18n';

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('<BootFallback>', () => {
  it('says the app is loading while online', () => {
    setOnline(true);
    render(
      <I18nextProvider i18n={i18n}>
        <BootFallback />
      </I18nextProvider>,
    );
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('says the app is offline, and goes back to loading when the network returns', () => {
    setOnline(false);
    render(
      <I18nextProvider i18n={i18n}>
        <BootFallback />
      </I18nextProvider>,
    );
    expect(screen.getByRole('heading', { name: "You're offline" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('heading', { name: "You're offline" })).toBeNull();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });
});
