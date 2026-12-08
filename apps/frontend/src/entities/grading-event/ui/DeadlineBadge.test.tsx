import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeadlineBadge } from './DeadlineBadge.js';

import i18n from '@/i18n';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 2, 14, 12, 0));
  await i18n.changeLanguage('en');
});
afterEach(() => vi.useRealTimers());

const renderIt = (deadline: string) =>
  render(
    <I18nextProvider i18n={i18n}>
      <DeadlineBadge deadline={deadline} />
    </I18nextProvider>,
  );

describe('<DeadlineBadge>', () => {
  it('shows the days left, and today', () => {
    renderIt('2027-03-19');
    expect(screen.getByTestId('deadline')).toHaveTextContent('in 5 days');
    expect(screen.getByTestId('deadline')).not.toHaveAttribute('data-overdue');
  });

  it('says how long a passed deadline is overdue, in the error colour', () => {
    renderIt('2027-03-11');
    const badge = screen.getByTestId('deadline');
    expect(badge).toHaveTextContent('3 days overdue');
    expect(badge).toHaveAttribute('data-overdue', 'true');
    expect(badge).toHaveClass('text-error');
  });

  it('uses the singular for one day', () => {
    renderIt('2027-03-13');
    expect(screen.getByTestId('deadline')).toHaveTextContent('1 day overdue');
  });
});
