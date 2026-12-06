import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AuthApiError, errorMessage } from './errorMessage.js';
import { HttpError } from './httpClient.js';

import i18n from '@/i18n';

const t = i18n.t.bind(i18n);

const apiError = (status: number, code: string, params?: Record<string, string | number>) =>
  new HttpError(status, {
    code,
    message: 'English text from the server',
    ...(params ? { params } : {}),
  });

describe('errorMessage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('sv');
  });
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it("shows an API error's own text in the user's language, with its params", () => {
    expect(errorMessage(t, apiError(409, 'LEVEL_TAKEN', { level: 3 }))).toBe(
      'Nivå 3 används redan i den här gradskalan.',
    );
  });

  it('picks the plural form from a count param', () => {
    expect(errorMessage(t, apiError(409, 'HAS_CHILDREN', { count: 1 }))).toContain(
      'en underorganisation',
    );
    expect(errorMessage(t, apiError(409, 'HAS_CHILDREN', { count: 4 }))).toContain(
      '4 underorganisationer',
    );
  });

  it("falls back to the status's generic text for a code it doesn't know, never the server's English", () => {
    const text = errorMessage(t, apiError(403, 'SOMETHING_NEW'));
    expect(text).toBe('Du har inte behörighet att göra det här.');
    expect(text).not.toContain('English');
  });

  it('translates better-auth errors by their code', () => {
    const err = new AuthApiError({
      code: 'INVALID_EMAIL_OR_PASSWORD',
      message: 'Invalid email or password',
    });
    expect(errorMessage(t, err)).toBe('Fel e-postadress eller lösenord.');
  });

  it('uses the fallback for an unknown better-auth code, and the rate-limit text for 429', () => {
    expect(errorMessage(t, new AuthApiError({ code: 'SOMETHING' }), 'auth.login.failed')).toBe(
      t('auth.login.failed'),
    );
    expect(errorMessage(t, new AuthApiError({ status: 429 }))).toBe(t('errors.api.RATE_LIMITED'));
  });

  it('explains a request that never reached the server', () => {
    expect(errorMessage(t, new TypeError('Failed to fetch'))).toBe(t('errors.network'));
  });

  it('uses the fallback for anything else', () => {
    expect(errorMessage(t, new Error('boom'))).toBe('Något gick fel. Försök igen.');
  });
});
