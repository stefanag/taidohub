import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ViewToggle } from './view-toggle.js';

import i18n from '@/i18n';

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('<ViewToggle>', () => {
  it('marks the current view and reports a change', async () => {
    const onChange = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <ViewToggle value="grid" onChange={onChange} />
      </I18nextProvider>,
    );
    expect(screen.getByRole('group', { name: 'Show as' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(onChange).toHaveBeenCalledWith('list');
  });
});
