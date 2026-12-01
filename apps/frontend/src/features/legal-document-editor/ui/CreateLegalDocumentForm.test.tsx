import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { CreateLegalDocumentForm } from './CreateLegalDocumentForm.js';

import i18n from '@/i18n';

const CLUB = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';

function renderForm(owner: 'platform' | string) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <CreateLegalDocumentForm owner={owner} existing={[]} />
    </QueryClientProvider>,
  );
  return screen.getAllByRole('option').map((o) => o.textContent);
}

describe('CreateLegalDocumentForm', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('offers the cookie policy for the platform', () => {
    expect(renderForm('platform')).toContain('Cookie policy');
  });

  it('does not offer a cookie policy to an organisation', () => {
    expect(renderForm(CLUB)).not.toContain('Cookie policy');
  });
});
