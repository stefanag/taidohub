import type { TFunction } from 'i18next';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { HttpError } from './httpClient.js';

/**
 * An error from better-auth (`/api/auth/*`), carrying its code. better-auth
 * answers with its own `{ code, message }`, not the API envelope, so it gets
 * its own class and its own translations (`errors.auth.<CODE>`).
 */
export class AuthApiError extends Error {
  public readonly code: string | undefined;
  public readonly status: number | undefined;

  constructor(error: {
    code?: string | undefined;
    message?: string | undefined;
    status?: number | undefined;
  }) {
    super(error.message ?? error.code ?? 'Authentication error');
    this.name = 'AuthApiError';
    this.code = error.code;
    this.status = error.status;
  }
}

/** The generic API code for an HTTP status, used when a code has no text of its own. */
function codeForStatus(status: number): string {
  if (status === 400) return 'VALIDATION_FAILED';
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 422) return 'UNPROCESSABLE';
  if (status === 429) return 'RATE_LIMITED';
  return 'INTERNAL';
}

/** `t(key)`, or `undefined` when the key has no translation. */
function translated(
  t: TFunction,
  key: string,
  params?: Record<string, string | number>,
): string | undefined {
  const text = t(key, { ...params, defaultValue: '' });
  return text === '' ? undefined : text;
}

/**
 * The text to show the user for an error, in their language. Never the
 * server's English `message`: API errors are translated by their `code`
 * (`errors.api.<CODE>`, with `params`), better-auth errors by theirs
 * (`errors.auth.<CODE>`), a failed request by `errors.network`, and
 * anything else by `fallbackKey`.
 */
export function errorMessage(t: TFunction, err: unknown, fallbackKey = 'errors.generic'): string {
  if (err instanceof HttpError) {
    return (
      translated(t, `errors.api.${err.payload.code}`, err.payload.params) ??
      t(`errors.api.${codeForStatus(err.status)}`)
    );
  }
  if (err instanceof AuthApiError) {
    return (
      (err.code ? translated(t, `errors.auth.${err.code}`) : undefined) ??
      (err.status === 429 ? t('errors.api.RATE_LIMITED') : t(fallbackKey))
    );
  }
  // `fetch` rejects with a TypeError when the request never got an answer.
  if (err instanceof TypeError) return t('errors.network');
  return t(fallbackKey);
}

/** {@link errorMessage} bound to the current language. */
export function useErrorMessage(): (err: unknown, fallbackKey?: string) => string {
  const { t } = useTranslation();
  return useCallback((err, fallbackKey) => errorMessage(t, err, fallbackKey), [t]);
}
