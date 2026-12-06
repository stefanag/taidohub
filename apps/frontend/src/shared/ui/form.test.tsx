import { VALIDATION_MESSAGES } from '@repo/contracts/errors';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FormMessage } from './form.js';

import i18n from '@/i18n';

describe('FormMessage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('fi');
  });
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it("shows a contract's own validation message in the user's language", () => {
    render(<FormMessage message={VALIDATION_MESSAGES.hexColour} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Anna kuusinumeroinen heksaväri, esim. #FFD700.',
    );
  });

  it('shows any other message as it is', () => {
    render(<FormMessage message="Already translated." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Already translated.');
  });
});
